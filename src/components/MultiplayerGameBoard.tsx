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
import { useCallback, useEffect, useRef, useState } from 'react';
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
    isPaused?: boolean;
    onSetPaused?: (paused: boolean) => void;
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
    isPaused = false,
    onSetPaused,
}: MultiplayerGameBoardProps) {
    // Local game state (optimistic updates)
    const [localState, setLocalState] = useState(initialGameState);

    // Fullscreen state
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [supportsFullscreen, setSupportsFullscreen] = useState(true);
    const rootRef = useRef<HTMLDivElement>(null);

    // Check if fullscreen is supported (not on iOS Safari)
    useEffect(() => {
        const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
            (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        const hasFullscreenAPI = !!(document.documentElement.requestFullscreen ||
            (document.documentElement as unknown as { webkitRequestFullscreen?: () => void }).webkitRequestFullscreen);
        setSupportsFullscreen(hasFullscreenAPI && !isIOS);
    }, []);

    // Fullscreen API helpers

    const enterFullscreen = () => {
        const el = rootRef.current;
        if (!el) return;
        if (el.requestFullscreen) el.requestFullscreen();
        else if ((el as unknown as { webkitRequestFullscreen?: () => void }).webkitRequestFullscreen) {
            (el as unknown as { webkitRequestFullscreen: () => void }).webkitRequestFullscreen();
        } else if ((el as unknown as { msRequestFullscreen?: () => void }).msRequestFullscreen) {
            (el as unknown as { msRequestFullscreen: () => void }).msRequestFullscreen();
        }
    };

    const exitFullscreen = () => {
        if (document.exitFullscreen) document.exitFullscreen();
        else if ((document as Document & { webkitExitFullscreen?: () => void }).webkitExitFullscreen) {
            (document as Document & { webkitExitFullscreen: () => void }).webkitExitFullscreen();
        } else if ((document as Document & { msExitFullscreen?: () => void }).msExitFullscreen) {
            (document as Document & { msExitFullscreen: () => void }).msExitFullscreen();
        }
    };

    const toggleFullscreen = useCallback(() => {
        if (!isFullscreen) enterFullscreen();
        else exitFullscreen();
    }, [isFullscreen]);

    // Listen for fullscreen change events
    useEffect(() => {
        const handleChange = () => {
            const isFs = !!(
                document.fullscreenElement ||
                (document as Document & { webkitFullscreenElement?: Element }).webkitFullscreenElement ||
                (document as Document & { msFullscreenElement?: Element }).msFullscreenElement
            );
            setIsFullscreen(isFs);
        };
        document.addEventListener('fullscreenchange', handleChange);
        document.addEventListener('webkitfullscreenchange', handleChange);
        document.addEventListener('msfullscreenchange', handleChange);
        return () => {
            document.removeEventListener('fullscreenchange', handleChange);
            document.removeEventListener('webkitfullscreenchange', handleChange);
            document.removeEventListener('msfullscreenchange', handleChange);
        };
    }, []);

    // Input state (local only)
    const [currentInput, setCurrentInput] = useState('');
    const [currentWord, setCurrentWord] = useState<string | null>(() => getRandomWord());
    const [inputMode, setInputMode] = useState<InputMode>('idle');
    const [selectedSource, setSelectedSource] = useState<{ pile: PileType; index: number } | null>(null);
    const noTypingMode = room.gameSettings?.noTypingMode ?? false;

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
                type: targetType === 'dutch' ? (targetIndex < 0 ? 'startDutchPile' : 'playToDutch') : 'playToPost',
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
        // Escape - always cancel selection first, then toggle pause only if nothing selected
        if (key === 'escape') {
            if (currentInput || selectedSource || inputMode === 'typing' || inputMode === 'selectingTarget') {
                setCurrentInput('');
                setInputMode('idle');
                setSelectedSource(null);
                return;
            }
            // Only toggle pause if nothing was selected
            const newPaused = !isPaused;
            onSetPaused?.(newPaused);
            if (newPaused) {
                onPauseGame?.();
            } else {
                onResumeGame?.();
            }
            return;
        }

        // Don't process other keys when paused
        if (isPaused) return;

        if (!humanPlayer || localState.phase !== 'playing') return;

        // Space or H always flips hand to wood (deselect first if needed)
        if (noTypingMode && (key === ' ' || key === 'h')) {
            // Deselect any selected card first
            if (selectedSource) {
                setSelectedSource(null);
                setInputMode('idle');
            }
            // Send flip action to server
            onGameAction({ type: 'flipToWood', playerId, timestamp: Date.now() });
            soundManager.play('flip');
            return;
        }

        // QWERTY-based source pile selection:
        // Post piles: A, S, D (indices 0, 1, 2)
        // Blitz: F
        // Wood: J
        const sourceKeyMap: Record<string, { pile: PileType; index: number }> = {
            'a': { pile: 'post', index: 0 },
            's': { pile: 'post', index: 1 },
            'd': { pile: 'post', index: 2 },
            'f': { pile: 'blitz', index: 0 },
            'j': { pile: 'wood', index: 0 },
        };

        // Enter key - auto-place a selected 1 card to a random open Dutch slot
        if (key === 'enter' && selectedSource) {
            // Get the selected card
            let selectedCard: Card | null = null;
            if (selectedSource.pile === 'blitz') selectedCard = getBlitzTopCard(humanPlayer);
            else if (selectedSource.pile === 'post') selectedCard = getPostTopCard(humanPlayer, selectedSource.index);
            else if (selectedSource.pile === 'wood') selectedCard = getWoodTopCard(humanPlayer);

            // Only works with 1 cards
            if (!selectedCard || selectedCard.number !== 1) {
                soundManager.play('invalidMove');
                return;
            }

            // Find all empty positions (positions 0-15 that don't have a pile)
            const usedPositions = new Set<number>();
            localState.dutchPiles.forEach(pile => {
                const pos = pile.letter.charCodeAt(0) - 'a'.charCodeAt(0);
                usedPositions.add(pos);
            });

            const emptyPositions: number[] = [];
            for (let i = 0; i < 16; i++) {
                if (!usedPositions.has(i)) {
                    emptyPositions.push(i);
                }
            }

            if (emptyPositions.length === 0) {
                soundManager.play('invalidMove');
                return;
            }

            // Pick a random empty position
            const randomPosition = emptyPositions[Math.floor(Math.random() * emptyPositions.length)];
            playToTarget('dutch', -(randomPosition + 1));
            return;
        }

        // Check if it's a source selection key
        if (sourceKeyMap[key]) {
            const { pile, index } = sourceKeyMap[key];

            // Validate the pile has cards
            if (pile === 'wood' && humanPlayer.woodPile.length === 0) {
                soundManager.play('invalidMove');
                return;
            }
            if (pile === 'blitz' && humanPlayer.blitzPile.length === 0) {
                soundManager.play('invalidMove');
                return;
            }
            if (pile === 'post' && humanPlayer.postPiles[index].length === 0) {
                soundManager.play('invalidMove');
                return;
            }

            // If already have source selected and pressing A/S/D, try to play to that post pile
            if (selectedSource && pile === 'post') {
                const targetPostIndex = index;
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

        // Target selection mode - QWERTY layout for Dutch piles
        // Top row: 1,2,3,4,7,8,9,0 -> positions 0-7 (letters a-h)
        // Bottom row: Q,W,E,R,U,I,O,P -> positions 8-15 (letters i-p)
        if (inputMode === 'selectingTarget' && selectedSource) {
            const dutchKeyMap: Record<string, number> = {
                // Top row: 1,2,3,4,7,8,9,0 -> positions 0-7
                '1': 0, '2': 1, '3': 2, '4': 3,
                '7': 4, '8': 5, '9': 6, '0': 7,
                // Bottom row: Q,W,E,R,U,I,O,P -> positions 8-15
                'q': 8, 'w': 9, 'e': 10, 'r': 11,
                'u': 12, 'i': 13, 'o': 14, 'p': 15,
            };

            if (dutchKeyMap[key] !== undefined) {
                const position = dutchKeyMap[key];
                const positionLetter = String.fromCharCode('a'.charCodeAt(0) + position);

                // Check if there's an existing pile at this position
                const existingPile = localState.dutchPiles.find(p => p.letter === positionLetter);
                if (existingPile) {
                    // Play to existing pile
                    const pileIndex = localState.dutchPiles.findIndex(p => p.id === existingPile.id);
                    playToTarget('dutch', pileIndex);
                } else {
                    // Start new pile at this position using -(position + 1) encoding
                    playToTarget('dutch', -(position + 1));
                }
                return;
            }
        }

        // Typing mode for flip
        if ((inputMode === 'idle' || inputMode === 'typing') && !selectedSource) {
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
                    // Send flip action to server - server will update state
                    onGameAction({ type: 'flipToWood', playerId, timestamp: Date.now() });
                    setCurrentInput('');
                    setCurrentWord(getRandomWord());
                    setInputMode('idle');
                    soundManager.play('flip');
                }
            }
        }
    }, [humanPlayer, localState, currentInput, currentWord, inputMode, selectedSource, noTypingMode, playerId, onGameAction, playToTarget, isPaused, onPauseGame, onResumeGame, onSetPaused]);

    // Keyboard event listener
    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            const key = e.key.toLowerCase();
            // Fullscreen shortcuts
            const isMac = navigator.platform.toLowerCase().includes('mac');
            if (
                e.key === 'F11' ||
                (isMac ? (e.metaKey && key === 'f') : (e.ctrlKey && key === 'f'))
            ) {
                e.preventDefault();
                toggleFullscreen();
                return;
            }
            if (
                e.key === 'Escape' ||
                e.key === 'Enter' ||
                e.key === 'Backspace' ||
                e.key === ' ' ||
                (key >= 'a' && key <= 'z') ||
                (e.key >= '0' && e.key <= '9')
            ) {
                e.preventDefault();
                handleKeyPress(key);
            }
        };

        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [handleKeyPress, toggleFullscreen]);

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
                type: targetType === 'dutch' ? (targetIndex < 0 ? 'startDutchPile' : 'playToDutch') : 'playToPost',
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

    // Listen for custom touch drop events
    useEffect(() => {
        const handleTouchDrop = (e: Event) => {
            const customEvent = e as CustomEvent;
            const { source, target } = customEvent.detail;
            if (source && target) {
                handleDragDrop(source.pile, source.index, target.type, target.index);
            }
        };
        window.addEventListener('game-card-drop', handleTouchDrop);
        return () => window.removeEventListener('game-card-drop', handleTouchDrop);
    }, [handleDragDrop]);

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
        <div ref={rootRef} className="h-dvh w-full bg-gradient-to-b from-gray-900 to-gray-800 select-none overflow-hidden flex flex-col md:block md:p-4 md:h-screen">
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
                        <span className="text-yellow-400">1234/7890</span> or <span className="text-yellow-400">QWER/UIOP</span> Dutch · <span className="text-yellow-400">ASD</span> post · <span className="text-yellow-400">ENTER</span> auto · <span className="text-yellow-400">ESC</span> cancel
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
                                onClick={() => {
                                    onSetPaused?.(false);
                                    onResumeGame?.();
                                }}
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

            {/* Mobile Header (Row 1) */}
            <div className="flex md:hidden justify-between items-center p-2 bg-gray-800/80 border-b border-gray-700 z-20 shrink-0">
                <div className="flex items-center gap-2">
                    <span className="font-bold text-white">Dutch Blitz</span>
                    {supportsFullscreen && (
                        <button
                            onClick={toggleFullscreen}
                            className="p-1.5 bg-gray-700 text-white rounded border border-gray-600"
                        >
                            {isFullscreen ? '⛶' : '⛶'}
                        </button>
                    )}
                </div>
                <div className="flex items-center gap-3">
                    <div className="flex flex-col items-end leading-tight">
                        <span className="text-[10px] text-gray-400 uppercase">Score</span>
                        <span className="text-lg font-bold text-yellow-400">{localState.scores[playerId] || 0}</span>
                    </div>
                    <button
                        onClick={() => {
                            onSetPaused?.(true);
                            onPauseGame?.();
                        }}
                        className="p-2 bg-gray-700 hover:bg-gray-600 text-white rounded-lg border border-gray-600"
                    >
                        ⏸️
                    </button>
                </div>
            </div>

            {/* Mobile Opponents (Row 2) - HIDDEN as requested */}
            {/* <div className="flex md:hidden justify-center gap-1 p-1 bg-black/20 overflow-x-auto min-h-[80px] shrink-0 items-start">
                {otherPlayers.map(p => (
                    <div key={p.id} className="scale-[0.6] origin-top -mb-8">
                        <PlayerArea player={p} position="top" />
                    </div>
                ))}
            </div> */}

            {/* Mobile Dutch Piles (Row 3-6) - scales to fit available space */}
            <div className="flex-1 relative flex items-center justify-center overflow-hidden md:hidden w-full min-h-0">
                <div className="w-full h-full flex items-center justify-center p-1" style={{ maxHeight: '100%' }}>
                    <DutchPilesArea
                        dutchPiles={localState.dutchPiles}
                        onDropOnDutch={(targetIndex, sourcePile, sourceIndex) => {
                            handleDragDrop(sourcePile, sourceIndex, 'dutch', targetIndex);
                        }}
                        isMobile={true}
                    />
                </div>
            </div>

            {/* Mobile Player Area (Row 7) */}
            <div className="md:hidden bg-gray-900/90 border-t border-gray-700 shrink-0 w-full overflow-hidden">
                <div className="w-full flex justify-center">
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
                        isMobile={true}
                    />
                </div>
            </div>

            {/* Desktop Game layout - CSS Grid for better space distribution */}
            <div className="hidden md:grid max-w-7xl mx-auto h-[calc(100vh-2rem)] relative grid-cols-[auto_1fr_auto] grid-rows-[1fr_auto] gap-2">
                {/* Minimal header - overlaid, doesn't take grid space */}
                <div className="absolute bottom-0 left-0 right-0 flex justify-between items-center px-1 z-10 pointer-events-none">
                    <div className="flex items-center gap-2 pointer-events-auto">
                        <span className="text-sm font-bold text-white/40">Dutch Blitz</span>
                        <button
                            onClick={toggleFullscreen}
                            title={isFullscreen ? 'Exit Full Screen (F11 or Ctrl+F/⌘F)' : 'Full Screen (F11 or Ctrl+F/⌘F)'}
                            className="ml-2 px-2 py-1 bg-gray-700 hover:bg-gray-600 text-white text-xs rounded transition-colors border border-gray-600 focus:outline-none focus:ring-2 focus:ring-yellow-400"
                            style={{ minWidth: 32 }}
                        >
                            {isFullscreen ? '⛶' : '⛶'}
                        </button>
                    </div>
                    <div className="flex items-center gap-3 pointer-events-auto">
                        <span className="text-xs text-gray-400">
                            Score: <span className="text-yellow-400 font-semibold">{localState.scores[playerId] || 0}</span>
                        </span>
                        <button
                            onClick={onLeaveRoom}
                            className="px-2 py-1 bg-red-600/30 hover:bg-red-600 text-white text-xs rounded transition-colors"
                        >
                            Leave
                        </button>
                    </div>
                </div>

                {/* Left opponent - spans main row */}
                <div className="row-start-1 flex items-center justify-center">
                    {otherPlayers.length >= 2 ? (
                        <PlayerArea
                            key={otherPlayers[1].id}
                            player={otherPlayers[1]}
                            position="left"
                        />
                    ) : (
                        <div className="w-24" />
                    )}
                </div>

                {/* Center column: Top opponent + Dutch piles */}
                <div className="row-start-1 flex flex-col items-center gap-2 min-h-0">
                    {/* Top opponent */}
                    {otherPlayers.length >= 1 && (
                        <PlayerArea
                            key={otherPlayers[0].id}
                            player={otherPlayers[0]}
                            position="top"
                        />
                    )}

                    {/* Dutch piles - centered vertically within remaining space */}
                    <div className="flex-1 min-h-0 w-full flex items-center justify-center">
                        <DutchPilesArea
                            dutchPiles={localState.dutchPiles}
                            onDropOnDutch={(targetIndex, sourcePile, sourceIndex) => {
                                handleDragDrop(sourcePile, sourceIndex, 'dutch', targetIndex);
                            }}
                        />
                    </div>
                </div>

                {/* Right opponent - spans main row */}
                <div className="row-start-1 flex items-center justify-center">
                    {otherPlayers.length >= 3 ? (
                        <PlayerArea
                            key={otherPlayers[2].id}
                            player={otherPlayers[2]}
                            position="right"
                        />
                    ) : (
                        <div className="w-24" />
                    )}
                </div>

                {/* Human player area - spans full width at bottom */}
                <div className="col-span-3 flex justify-center items-end">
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
                                noTypingMode={noTypingMode}
                                onSpacebarClick={() => handleKeyPress(' ')}
                            />
                        }
                    />
                </div>
            </div>
        </div>
    );
}
