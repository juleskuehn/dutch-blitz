'use client';

/**
 * Multiplayer Game Board
 * Renders the game UI with real-time synchronization via WebSocket.
 * Manages local state for the current player while syncing shared state.
 */

import { useCollisionFlash, useGameHints, useStuckDetection } from '@/hooks';
import {
    calculateRoundScores,
    checkRoundWinner,
    flipToWood,
    getBlitzTopCard,
    getPostTopCard,
    getWoodTopCard,
    movePostToPost,
    playToDutchPile,
    playToPostPile,
} from '@/lib/gameLogic';
import { soundManager } from '@/lib/sounds';
import { checkWord, getRandomWord } from '@/lib/words';
import { Card, InputMode, PileType } from '@/types/game';
import { GameActionMessage, Room, SharedGameState } from '@/types/multiplayer';
import { useCallback, useEffect, useState } from 'react';
import { ControlsHelp } from './ControlsHelp';
import { DutchPilesArea } from './DutchPilesArea';
import { PlayerArea } from './PlayerArea';
import { RoundEndScreen } from './RoundEndScreen';
import { TypingArea } from './TypingArea';

interface MultiplayerGameBoardProps {
    gameState: SharedGameState;
    playerId: string;
    room: Room;
    onGameAction: (action: GameActionMessage) => void;
    onLeaveRoom: () => void;
    onNextRound: () => void;
}

export function MultiplayerGameBoard({
    gameState: initialGameState,
    playerId,
    room,
    onGameAction,
    onLeaveRoom,
    onNextRound,
}: MultiplayerGameBoardProps) {
    // Local game state (optimistic updates)
    const [localState, setLocalState] = useState(initialGameState);

    // Input state (local only)
    const [currentInput, setCurrentInput] = useState('');
    const [currentWord, setCurrentWord] = useState<string | null>(() => getRandomWord());
    const [inputMode, setInputMode] = useState<InputMode>('idle');
    const [selectedSource, setSelectedSource] = useState<{ pile: PileType; index: number } | null>(null);
    const [showControls, setShowControls] = useState(true);
    const [noTypingMode] = useState(false); // Could be room setting

    // Sync with incoming game state
    useEffect(() => {
        setLocalState(initialGameState);
    }, [initialGameState]);

    // Get current player
    const humanPlayer = localState.players.find(p => p.id === playerId);
    const otherPlayers = localState.players.filter(p => p.id !== playerId);

    // Custom hooks
    const { collisionFlash, triggerCollisionFlash } = useCollisionFlash();
    const { hintedPiles } = useGameHints({
        players: localState.players,
        dutchPiles: localState.dutchPiles,
        phase: localState.phase,
        difficulty: 'normal',
    });
    const { showStuckPopup, dismissStuckPopup } = useStuckDetection({
        phase: localState.phase,
        lastMoveTime: localState.lastActionTimestamp,
    });

    // Convert shared state to GameState for game logic functions
    const toGameState = useCallback(() => ({
        id: localState.roomId,
        phase: localState.phase,
        players: localState.players,
        dutchPiles: localState.dutchPiles,
        nextDutchLetter: localState.nextDutchLetter,
        currentRound: localState.currentRound,
        scores: localState.scores,
        roundScores: [],
        roundWinner: localState.roundWinner,
        noTypingMode,
        currentInput: '',
        currentWord: null,
        inputMode: 'idle' as InputMode,
        selectedSource: null,
        actionHistory: [],
        aiDifficulty: { averageDelay: 2000, delayStdDev: 500 },
    }), [localState, noTypingMode]);

    // Play to target (Dutch pile or post pile)
    const playToTarget = useCallback((targetType: 'dutch' | 'post', targetIndex: number) => {
        if (!humanPlayer || !selectedSource) return;

        const state = toGameState();
        const { pile: sourcePile, index: sourceIndex } = selectedSource;
        let newState = null;

        // Get selected card for collision detection
        let selectedCard: Card | null = null;
        if (sourcePile === 'blitz') selectedCard = getBlitzTopCard(humanPlayer);
        else if (sourcePile === 'post') selectedCard = getPostTopCard(humanPlayer, sourceIndex);
        else if (sourcePile === 'wood') selectedCard = getWoodTopCard(humanPlayer);

        if (targetType === 'dutch') {
            if (sourcePile === 'hand') {
                // Hand pile can't play to dutch in this version
                soundManager.play('invalidMove');
                setSelectedSource(null);
                setInputMode('idle');
                return;
            }
            newState = playToDutchPile(state, playerId, sourcePile as 'blitz' | 'post' | 'wood', sourceIndex, targetIndex, true);
        } else if (targetType === 'post') {
            if (sourcePile === 'post' && sourceIndex !== targetIndex) {
                newState = movePostToPost(state, playerId, sourceIndex, targetIndex, true);
            } else if (sourcePile === 'blitz' || sourcePile === 'wood') {
                newState = playToPostPile(state, playerId, sourcePile, sourceIndex, targetIndex);
            }
        }

        if (newState) {
            // Update local state optimistically
            setLocalState(prev => ({
                ...prev,
                players: newState!.players,
                dutchPiles: newState!.dutchPiles,
                nextDutchLetter: newState!.nextDutchLetter,
                lastActionTimestamp: Date.now(),
            }));

            // Send action to server
            onGameAction({
                type: targetType === 'dutch' ? (targetIndex === -1 ? 'startDutchPile' : 'playToDutch') : 'playToPost',
                playerId,
                sourcePile,
                sourceIndex,
                targetIndex,
                timestamp: Date.now(),
            });

            soundManager.play('cardPlay');

            // Check for blitz (round win)
            const updatedPlayer = newState.players.find(p => p.id === playerId);
            if (updatedPlayer && updatedPlayer.blitzPile.length === 0) {
                setCurrentWord('BLITZ');
                setCurrentInput('');
            }

            // Check for round winner
            const winnerId = checkRoundWinner(newState, false);
            if (winnerId) {
                setLocalState(prev => ({
                    ...prev,
                    phase: 'roundEnd',
                    roundWinner: winnerId,
                }));
            }
        } else {
            // Check for collision
            if (targetType === 'dutch' && targetIndex >= 0 && selectedCard) {
                const targetPile = localState.dutchPiles[targetIndex];
                if (targetPile && targetPile.cards.length > 0) {
                    const topCard = targetPile.cards[targetPile.cards.length - 1];
                    if (topCard.number === selectedCard.number) {
                        soundManager.play('collision');
                        triggerCollisionFlash();
                    }
                }
            }
            soundManager.play('invalidMove');
        }

        setSelectedSource(null);
        setInputMode('idle');
    }, [humanPlayer, selectedSource, toGameState, playerId, onGameAction, localState.dutchPiles, triggerCollisionFlash]);

    // Handle keyboard input
    const handleKeyPress = useCallback((key: string) => {
        if (!humanPlayer || localState.phase !== 'playing') return;

        // Escape - cancel or pause
        if (key === 'Escape') {
            if (currentInput || selectedSource || inputMode === 'typing') {
                setCurrentInput('');
                setInputMode('idle');
                setSelectedSource(null);
            }
            return;
        }

        // Number keys for pile selection
        if (key >= '0' && key <= '4') {
            const num = parseInt(key);
            let pile: PileType;
            let index = 0;

            if (num === 0) {
                pile = 'wood';
                if (humanPlayer.woodPile.length === 0) {
                    soundManager.play('invalidMove');
                    return;
                }
            } else if (num === 1) {
                pile = 'blitz';
                if (humanPlayer.blitzPile.length === 0) {
                    soundManager.play('invalidMove');
                    return;
                }
            } else {
                pile = 'post';
                index = num - 2;
                if (humanPlayer.postPiles[index].length === 0) {
                    soundManager.play('invalidMove');
                    return;
                }
            }

            // If already have source, try to play to post
            if (selectedSource && num >= 2 && num <= 4) {
                playToTarget('post', num - 2);
                return;
            }

            setSelectedSource({ pile, index });
            setInputMode('selectingTarget');
            setCurrentInput('');
            soundManager.play('select');
            return;
        }

        // Target selection mode
        if (inputMode === 'selectingTarget' && selectedSource) {
            if (key >= 'a' && key <= 'z') {
                const dutchIndex = localState.dutchPiles.findIndex(p => p.letter === key);
                playToTarget('dutch', dutchIndex);
                return;
            }
            if (key === 'Enter') {
                playToTarget('dutch', -1);
                return;
            }
        }

        // Typing mode for flip
        if ((inputMode === 'idle' || inputMode === 'typing') && !selectedSource) {
            // No-typing mode: spacebar flips
            if (noTypingMode && key === ' ') {
                if (humanPlayer.blitzPile.length === 0) {
                    soundManager.play('blitz');
                    onGameAction({ type: 'blitz', playerId, timestamp: Date.now() });
                    return;
                }
                const state = toGameState();
                const newState = flipToWood(state, playerId);
                if (newState) {
                    setLocalState(prev => ({
                        ...prev,
                        players: newState!.players,
                        lastActionTimestamp: Date.now(),
                    }));
                    onGameAction({ type: 'flipToWood', playerId, timestamp: Date.now() });
                    soundManager.play('flip');
                }
                return;
            }

            // Backspace
            if (key === 'Backspace') {
                if (currentInput.length > 0) {
                    setCurrentInput(prev => prev.slice(0, -1));
                    setInputMode(currentInput.length === 1 ? 'idle' : 'typing');
                }
                return;
            }

            // Letter keys for typing
            if (key.length === 1 && key >= 'a' && key <= 'z' && !noTypingMode) {
                const newInput = currentInput + key;
                setCurrentInput(newInput);
                setInputMode('typing');
                soundManager.play('type');

                // Check word completion
                if (currentWord && checkWord(newInput, currentWord)) {
                    if (currentWord.toUpperCase() === 'BLITZ' && humanPlayer.blitzPile.length === 0) {
                        setCurrentInput('');
                        setInputMode('idle');
                        soundManager.play('blitz');
                        onGameAction({ type: 'blitz', playerId, timestamp: Date.now() });
                        setLocalState(prev => ({
                            ...prev,
                            phase: 'roundEnd',
                            roundWinner: playerId,
                        }));
                    } else {
                        const state = toGameState();
                        const newState = flipToWood(state, playerId);
                        if (newState) {
                            setLocalState(prev => ({
                                ...prev,
                                players: newState!.players,
                                lastActionTimestamp: Date.now(),
                            }));
                            onGameAction({ type: 'flipToWood', playerId, timestamp: Date.now() });
                            setCurrentInput('');
                            setCurrentWord(getRandomWord());
                            setInputMode('idle');
                            soundManager.play('flip');
                        }
                    }
                }
            }
        }
    }, [humanPlayer, localState, currentInput, currentWord, inputMode, selectedSource, noTypingMode, playerId, toGameState, onGameAction, playToTarget]);

    // Keyboard event listener
    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (
                e.key === 'Escape' ||
                e.key === 'Enter' ||
                e.key === 'Backspace' ||
                e.key === ' ' ||
                (e.key >= 'a' && e.key <= 'z') ||
                (e.key >= '0' && e.key <= '4')
            ) {
                e.preventDefault();
                handleKeyPress(e.key);
            }
        };

        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [handleKeyPress]);

    // Handle drag and drop
    const handleDragDrop = useCallback((sourcePile: PileType, sourceIndex: number, targetType: 'dutch' | 'post', targetIndex: number) => {
        setSelectedSource({ pile: sourcePile, index: sourceIndex });
        setInputMode('selectingTarget');
        // Use setTimeout to ensure state is set before playToTarget reads it
        setTimeout(() => {
            playToTarget(targetType, targetIndex);
        }, 0);
    }, [playToTarget]);

    if (!humanPlayer) {
        return (
            <div className="min-h-screen bg-gray-900 flex items-center justify-center">
                <div className="text-white text-xl">Loading...</div>
            </div>
        );
    }

    // Calculate round scores
    const roundScores = localState.phase === 'roundEnd'
        ? calculateRoundScores({ players: localState.players, dutchPiles: localState.dutchPiles })
        : [];

    const isHost = room.players.find(p => p.id === playerId)?.isHost ?? false;

    return (
        <div className="min-h-screen bg-gradient-to-b from-gray-900 to-gray-800 p-4 select-none">
            {/* Collision flash */}
            {collisionFlash && (
                <div className="fixed inset-0 bg-red-500/30 pointer-events-none z-50 animate-pulse" />
            )}

            {/* Selected source notification */}
            {selectedSource && (
                <div className="fixed top-1 left-1/2 -translate-x-1/2 z-40 bg-gray-800/90 border border-gray-700 text-white px-3 py-1 rounded text-sm flex items-center gap-2">
                    <span className="text-green-400">
                        {selectedSource.pile.toUpperCase()}
                        {selectedSource.pile === 'post' ? `${selectedSource.index + 1}` : ''}
                    </span>
                    <span className="text-gray-500 text-xs">
                        <span className="text-yellow-400">a-z</span> Dutch · <span className="text-yellow-400">2-4</span> post · <span className="text-yellow-400">ESC</span> cancel
                    </span>
                </div>
            )}

            {/* Stuck popup */}
            {showStuckPopup && localState.phase === 'playing' && (
                <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 bg-orange-900/95 border border-orange-600 rounded-lg p-4 shadow-lg max-w-sm">
                    <p className="text-orange-200 text-sm mb-3">🤔 It looks like everyone is stuck!</p>
                    <button
                        onClick={dismissStuckPopup}
                        className="px-4 py-2 bg-gray-600 hover:bg-gray-500 text-white rounded transition-colors text-sm"
                    >
                        Dismiss
                    </button>
                </div>
            )}

            {/* Round end screen */}
            {localState.phase === 'roundEnd' && localState.roundWinner && (
                <RoundEndScreen
                    roundScores={roundScores}
                    totalScores={localState.scores}
                    players={localState.players}
                    roundNumber={localState.currentRound}
                    winnerId={localState.roundWinner}
                    onNextRound={isHost ? onNextRound : undefined}
                    onQuit={onLeaveRoom}
                />
            )}

            {/* Game layout */}
            <div className="max-w-7xl mx-auto h-[calc(100vh-2rem)] flex flex-col">
                {/* Header */}
                <div className="flex justify-between items-center mb-4">
                    <div>
                        <h1 className="text-2xl font-bold text-white">
                            Dutch Blitz <span className="text-yellow-400">Typing</span>
                        </h1>
                        <p className="text-sm text-gray-400">
                            Room: <span className="font-mono text-yellow-400">{room.id}</span>
                        </p>
                    </div>
                    <div className="flex items-center gap-4">
                        <div className="text-gray-400">
                            Round {localState.currentRound} | Your Score: {localState.scores[playerId] || 0}
                        </div>
                        <button
                            onClick={onLeaveRoom}
                            className="px-3 py-1 bg-red-600/50 hover:bg-red-600 text-white text-sm rounded transition-colors"
                        >
                            Leave
                        </button>
                    </div>
                </div>

                {/* Opponents at top */}
                <div className="flex justify-center gap-4 mb-4">
                    {otherPlayers.slice(0, 3).map((player, idx) => (
                        <PlayerArea
                            key={player.id}
                            player={player}
                            position={idx === 0 ? 'top' : idx === 1 ? 'left' : 'right'}
                        />
                    ))}
                </div>

                {/* Center: Dutch piles */}
                <div className="flex-1 flex items-center justify-center overflow-auto">
                    <DutchPilesArea
                        dutchPiles={localState.dutchPiles}
                        onDropOnDutch={(targetIndex, sourcePile, sourceIndex) => {
                            handleDragDrop(sourcePile, sourceIndex, 'dutch', targetIndex);
                        }}
                    />
                </div>

                {/* Human player area */}
                <div className="mt-4 space-y-2">
                    <div className="flex justify-center items-end">
                        <PlayerArea
                            player={humanPlayer}
                            position="bottom"
                            isCurrentPlayer
                            selectedSource={selectedSource}
                            hintedPiles={hintedPiles}
                            onDropOnPost={(targetIndex, sourcePile, sourceIndex) => {
                                handleDragDrop(sourcePile, sourceIndex, 'post', targetIndex);
                            }}
                            onFlipToWood={() => handleKeyPress(' ')}
                            typingArea={
                                <TypingArea
                                    currentWord={currentWord}
                                    currentInput={currentInput}
                                    isActive={inputMode === 'typing'}
                                    blitzMode={humanPlayer.blitzPile.length === 0}
                                    noTypingMode={noTypingMode}
                                    onSpacebarClick={() => handleKeyPress(' ')}
                                />
                            }
                        />
                    </div>

                    <div className="flex justify-center">
                        <ControlsHelp
                            inputMode={inputMode}
                            showControls={showControls}
                            onToggleControls={() => setShowControls(!showControls)}
                        />
                    </div>
                </div>
            </div>
        </div>
    );
}
