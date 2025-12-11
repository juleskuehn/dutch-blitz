'use client';

/**
 * Multiplayer Game Board
 * Renders the game UI with real-time synchronization via WebSocket.
 * Manages local state for the current player while syncing shared state.
 */

import { useCollisionFlash, useGameHints, useStuckDetection } from '@/hooks';
import {
    calculateRoundScores,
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
    onShuffleHands?: () => void;
    onPauseGame?: () => void;
    onResumeGame?: () => void;
}

export function MultiplayerGameBoard({
    gameState: initialGameState,
    playerId,
    room,
    onGameAction,
    onLeaveRoom,
    onNextRound,
    onShuffleHands,
    onPauseGame,
    onResumeGame,
}: MultiplayerGameBoardProps) {
    // Local game state (optimistic updates)
    const [localState, setLocalState] = useState(initialGameState);

    // Input state (local only)
    const [currentInput, setCurrentInput] = useState('');
    const [currentWord, setCurrentWord] = useState<string | null>(() => getRandomWord());
    const [inputMode, setInputMode] = useState<InputMode>('idle');
    const [selectedSource, setSelectedSource] = useState<{ pile: PileType; index: number } | null>(null);
    const [showControls, setShowControls] = useState(true);
    const noTypingMode = room.gameSettings?.noTypingMode ?? false;
    const [isPaused, setIsPaused] = useState(false);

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
        isPaused,
    });
    const { showStuckPopup, dismissStuckPopup } = useStuckDetection({
        phase: localState.phase,
        lastMoveTime: localState.lastProgressTimestamp ?? localState.lastActionTimestamp,
        isPaused,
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

        // Get selected card for collision detection and validation
        let selectedCard: Card | null = null;
        if (sourcePile === 'blitz') selectedCard = getBlitzTopCard(humanPlayer);
        else if (sourcePile === 'post') selectedCard = getPostTopCard(humanPlayer, sourceIndex);
        else if (sourcePile === 'wood') selectedCard = getWoodTopCard(humanPlayer);

        if (!selectedCard) {
            soundManager.play('invalidMove');
            setSelectedSource(null);
            setInputMode('idle');
            return;
        }

        // Validate the move locally before sending
        let isValid = false;
        if (targetType === 'dutch') {
            if (sourcePile === 'hand') {
                soundManager.play('invalidMove');
                setSelectedSource(null);
                setInputMode('idle');
                return;
            }
            // Check if move would be valid
            const testState = playToDutchPile(state, playerId, sourcePile as 'blitz' | 'post' | 'wood', sourceIndex, targetIndex, true);
            isValid = testState !== null;
        } else if (targetType === 'post') {
            if (sourcePile === 'post' && sourceIndex !== targetIndex) {
                const testState = movePostToPost(state, playerId, sourceIndex, targetIndex, true);
                isValid = testState !== null;
            } else if (sourcePile === 'blitz' || sourcePile === 'wood') {
                const testState = playToPostPile(state, playerId, sourcePile, sourceIndex, targetIndex);
                isValid = testState !== null;
            }
        }

        if (isValid) {
            // Send action to server - server will update state and broadcast
            onGameAction({
                type: targetType === 'dutch' ? (targetIndex === -1 ? 'startDutchPile' : 'playToDutch') : 'playToPost',
                playerId,
                sourcePile,
                sourceIndex,
                targetIndex,
                timestamp: Date.now(),
            });

            soundManager.play('cardPlay');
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
        // Escape - toggle pause or cancel selection
        if (key === 'Escape') {
            if (currentInput || selectedSource || inputMode === 'typing') {
                setCurrentInput('');
                setInputMode('idle');
                setSelectedSource(null);
            } else {
                // Toggle pause and notify server
                setIsPaused(prev => {
                    const newPaused = !prev;
                    if (newPaused) {
                        onPauseGame?.();
                    } else {
                        onResumeGame?.();
                    }
                    return newPaused;
                });
            }
            return;
        }

        // Don't process other keys when paused
        if (isPaused) return;

        if (!humanPlayer || localState.phase !== 'playing') return;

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

            // If already have source selected and pressing 2-4, try to play to that post pile
            if (selectedSource && num >= 2 && num <= 4) {
                // Can move from blitz/wood to post, or post to different post
                const targetPostIndex = num - 2;
                if (selectedSource.pile === 'blitz' || selectedSource.pile === 'wood' ||
                    (selectedSource.pile === 'post' && selectedSource.index !== targetPostIndex)) {
                    playToTarget('post', targetPostIndex);
                    return;
                }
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
                // Send flip action to server - server will update state
                onGameAction({ type: 'flipToWood', playerId, timestamp: Date.now() });
                soundManager.play('flip');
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
                        // Server will update phase to roundEnd
                    } else {
                        // Send flip action to server - server will update state
                        onGameAction({ type: 'flipToWood', playerId, timestamp: Date.now() });
                        setCurrentInput('');
                        setCurrentWord(getRandomWord());
                        setInputMode('idle');
                        soundManager.play('flip');
                    }
                }
            }
        }
    }, [humanPlayer, localState, currentInput, currentWord, inputMode, selectedSource, noTypingMode, playerId, onGameAction, playToTarget, isPaused, onPauseGame, onResumeGame]);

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

    // Handle drag and drop - directly execute the move
    const handleDragDrop = useCallback((sourcePile: PileType, sourceIndex: number, targetType: 'dutch' | 'post', targetIndex: number) => {
        if (!humanPlayer) return;

        const state = toGameState();

        // Get selected card for collision detection and validation
        let selectedCard: Card | null = null;
        if (sourcePile === 'blitz') selectedCard = getBlitzTopCard(humanPlayer);
        else if (sourcePile === 'post') selectedCard = getPostTopCard(humanPlayer, sourceIndex);
        else if (sourcePile === 'wood') selectedCard = getWoodTopCard(humanPlayer);

        if (!selectedCard) {
            soundManager.play('invalidMove');
            return;
        }

        // Validate the move locally before sending
        let isValid = false;
        if (targetType === 'dutch') {
            if (sourcePile === 'hand') {
                soundManager.play('invalidMove');
                return;
            }
            const testState = playToDutchPile(state, playerId, sourcePile as 'blitz' | 'post' | 'wood', sourceIndex, targetIndex, true);
            isValid = testState !== null;
        } else if (targetType === 'post') {
            if (sourcePile === 'post' && sourceIndex !== targetIndex) {
                const testState = movePostToPost(state, playerId, sourceIndex, targetIndex, true);
                isValid = testState !== null;
            } else if (sourcePile === 'blitz' || sourcePile === 'wood') {
                const testState = playToPostPile(state, playerId, sourcePile, sourceIndex, targetIndex);
                isValid = testState !== null;
            }
        }

        if (isValid) {
            onGameAction({
                type: targetType === 'dutch' ? (targetIndex === -1 ? 'startDutchPile' : 'playToDutch') : 'playToPost',
                playerId,
                sourcePile,
                sourceIndex,
                targetIndex,
                timestamp: Date.now(),
            });
            soundManager.play('cardPlay');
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
    }, [humanPlayer, toGameState, playerId, onGameAction, localState.dutchPiles, triggerCollisionFlash]);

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

            {/* Stuck popup - prominent modal */}
            {showStuckPopup && localState.phase === 'playing' && !isPaused && (
                <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center">
                    <div className="bg-gradient-to-br from-orange-900 to-orange-950 border-2 border-orange-500 rounded-xl p-8 shadow-2xl max-w-md w-full mx-4 animate-pulse-slow">
                        <div className="text-center">
                            <div className="text-6xl mb-4">🤔</div>
                            <h2 className="text-2xl font-bold text-orange-200 mb-2">Everyone is Stuck!</h2>
                            <p className="text-orange-300/80 mb-6">No one has made progress in the last 30 seconds. Shuffle all hands to continue?</p>
                        </div>
                        <div className="flex gap-3 justify-center">
                            {onShuffleHands && (
                                <button
                                    onClick={() => {
                                        onShuffleHands();
                                        dismissStuckPopup();
                                    }}
                                    className="px-6 py-3 bg-yellow-500 hover:bg-yellow-400 text-black font-bold rounded-lg transition-colors text-lg shadow-lg"
                                >
                                    🔀 Shuffle All Hands
                                </button>
                            )}
                            <button
                                onClick={dismissStuckPopup}
                                className="px-6 py-3 bg-gray-700 hover:bg-gray-600 text-white rounded-lg transition-colors"
                            >
                                Dismiss
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Pause overlay */}
            {isPaused && localState.phase === 'playing' && (
                <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center">
                    <div className="bg-gray-800 rounded-xl p-8 max-w-md w-full shadow-2xl border border-gray-700 text-center">
                        <h2 className="text-3xl font-bold text-white mb-4">⏸️ Paused</h2>
                        <p className="text-gray-400 mb-6">Press ESC to resume</p>
                        <div className="space-y-3">
                            <button
                                onClick={() => setIsPaused(false)}
                                className="w-full py-3 bg-yellow-500 hover:bg-yellow-400 text-black font-bold rounded-lg transition-colors"
                            >
                                Resume Game
                            </button>
                            <button
                                onClick={onLeaveRoom}
                                className="w-full py-3 bg-red-600/50 hover:bg-red-600 text-white font-bold rounded-lg transition-colors"
                            >
                                Leave Game
                            </button>
                        </div>
                    </div>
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

                {/* Top opponent */}
                {otherPlayers.length >= 1 && (
                    <div className="flex justify-center mb-4">
                        <PlayerArea
                            key={otherPlayers[0].id}
                            player={otherPlayers[0]}
                            position="top"
                        />
                    </div>
                )}

                {/* Middle row: Left opponent, Dutch piles, Right opponent */}
                <div className="flex-1 flex items-center justify-between gap-4 overflow-auto">
                    {/* Left opponent */}
                    {otherPlayers.length >= 2 ? (
                        <div className="flex-shrink-0">
                            <PlayerArea
                                key={otherPlayers[1].id}
                                player={otherPlayers[1]}
                                position="left"
                            />
                        </div>
                    ) : (
                        <div className="w-32" /> // Spacer when no left opponent
                    )}

                    {/* Center: Dutch piles */}
                    <div className="flex-1 flex items-center justify-center">
                        <DutchPilesArea
                            dutchPiles={localState.dutchPiles}
                            onDropOnDutch={(targetIndex, sourcePile, sourceIndex) => {
                                handleDragDrop(sourcePile, sourceIndex, 'dutch', targetIndex);
                            }}
                        />
                    </div>

                    {/* Right opponent */}
                    {otherPlayers.length >= 3 ? (
                        <div className="flex-shrink-0">
                            <PlayerArea
                                key={otherPlayers[2].id}
                                player={otherPlayers[2]}
                                position="right"
                            />
                        </div>
                    ) : (
                        <div className="w-32" /> // Spacer when no right opponent
                    )}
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
                            showControls={showControls}
                            onToggleControls={() => setShowControls(!showControls)}
                        />
                    </div>
                </div>
            </div>
        </div>
    );
}
