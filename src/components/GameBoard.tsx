'use client';

import { calculateRoundScores, findValidDutchPile } from '@/lib/gameLogic';
import { useGameStore } from '@/lib/gameStore';
import { soundManager } from '@/lib/sounds';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ControlsHelp } from './ControlsHelp';
import { DutchPilesArea } from './DutchPilesArea';
import { PlayerArea } from './PlayerArea';
import { RoundEndScreen } from './RoundEndScreen';
import { StartScreen } from './StartScreen';
import { TypingArea } from './TypingArea';

type Difficulty = 'easy' | 'normal' | 'hard';

const difficultyDelays: Record<Difficulty, { avg: number; stdDev: number }> = {
    easy: { avg: 6000, stdDev: 1500 },
    normal: { avg: 4000, stdDev: 1000 },
    hard: { avg: 2000, stdDev: 500 },
};

export function GameBoard() {
    const [gameStarted, setGameStarted] = useState(false);
    const [showControls, setShowControls] = useState(true);
    const [currentDifficulty, setCurrentDifficulty] = useState<Difficulty>('easy');
    const [hintedPiles, setHintedPiles] = useState<Set<string>>(new Set());
    const lastBoardStateRef = useRef<string>('');
    const hintTimerRef = useRef<NodeJS.Timeout | null>(null);

    const {
        phase,
        players,
        dutchPiles,
        currentInput,
        currentWord,
        inputMode,
        selectedSource,
        currentRound,
        scores,
        roundWinner,
        initialize,
        handleKeyPress,
        startNextRound,
        setOnSound,
        togglePause,
        stopAI,
    } = useGameStore();

    // Handle keyboard input
    const onKeyDown = useCallback(
        (e: KeyboardEvent) => {
            if (!gameStarted) return;

            // Prevent default for game keys
            if (
                e.key === 'Escape' ||
                e.key === 'Enter' ||
                e.key === 'Backspace' ||
                (e.key >= 'a' && e.key <= 'z') ||
                (e.key >= '0' && e.key <= '4')
            ) {
                e.preventDefault();
                handleKeyPress(e.key);
            }
        },
        [handleKeyPress, gameStarted]
    );

    useEffect(() => {
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [onKeyDown]);

    // Quit game handler
    const handleQuitGame = () => {
        stopAI();
        setGameStarted(false);
    };

    // Start game handler
    const handleStartGame = (playerName: string, difficulty: Difficulty) => {
        setOnSound((sound) => soundManager.play(sound));
        initialize(playerName, difficultyDelays[difficulty].avg, difficultyDelays[difficulty].stdDev);
        setCurrentDifficulty(difficulty);
        setGameStarted(true);
    };

    // Calculate which piles have valid Dutch moves (for hints)
    const availableMoves = useMemo(() => {
        const humanPlayer = players.find(p => p.isHuman);
        if (!humanPlayer || phase !== 'playing') return new Set<string>();

        const moves = new Set<string>();

        // Check blitz pile
        if (humanPlayer.blitzPile.length > 0) {
            const card = humanPlayer.blitzPile[humanPlayer.blitzPile.length - 1];
            if (findValidDutchPile(card, dutchPiles) >= -1) {
                moves.add('blitz');
            }
        }

        // Check post piles
        for (let i = 0; i < humanPlayer.postPiles.length; i++) {
            if (humanPlayer.postPiles[i].length > 0) {
                const card = humanPlayer.postPiles[i][humanPlayer.postPiles[i].length - 1];
                if (findValidDutchPile(card, dutchPiles) >= -1) {
                    moves.add(`post-${i}`);
                }
            }
        }

        // Check wood pile
        if (humanPlayer.woodPile.length > 0) {
            const card = humanPlayer.woodPile[humanPlayer.woodPile.length - 1];
            if (findValidDutchPile(card, dutchPiles) >= -1) {
                moves.add('wood');
            }
        }

        return moves;
    }, [players, dutchPiles, phase]);

    // Create a board state signature for detecting changes
    const boardStateSignature = useMemo(() => {
        const humanPlayer = players.find(p => p.isHuman);
        if (!humanPlayer) return '';
        return JSON.stringify({
            blitz: humanPlayer.blitzPile.length > 0 ? humanPlayer.blitzPile[humanPlayer.blitzPile.length - 1]?.id : null,
            posts: humanPlayer.postPiles.map(p => p.length > 0 ? p[p.length - 1]?.id : null),
            wood: humanPlayer.woodPile.length > 0 ? humanPlayer.woodPile[humanPlayer.woodPile.length - 1]?.id : null,
            dutchCount: dutchPiles.length,
            dutchTops: dutchPiles.map(p => p.cards[p.cards.length - 1]?.id),
        });
    }, [players, dutchPiles]);

    // Hint timer effect - show hints after 4 seconds of no action on easy mode
    useEffect(() => {
        // Clear existing timer
        if (hintTimerRef.current) {
            clearTimeout(hintTimerRef.current);
            hintTimerRef.current = null;
        }

        // Only show hints on easy mode during playing phase
        if (currentDifficulty !== 'easy' || phase !== 'playing' || availableMoves.size === 0) {
            // Use a microtask to avoid synchronous setState in effect
            const timeoutId = setTimeout(() => setHintedPiles(new Set()), 0);
            return () => clearTimeout(timeoutId);
        }

        // Board state changed - clear hints and start new timer
        if (boardStateSignature !== lastBoardStateRef.current) {
            lastBoardStateRef.current = boardStateSignature;
            // Clear hints immediately via microtask
            setTimeout(() => setHintedPiles(new Set()), 0);

            // Start timer to show hints after 4 seconds
            hintTimerRef.current = setTimeout(() => {
                setHintedPiles(availableMoves);
            }, 4000);
        }

        return () => {
            if (hintTimerRef.current) {
                clearTimeout(hintTimerRef.current);
            }
        };
    }, [boardStateSignature, availableMoves, currentDifficulty, phase]);

    // Show start screen if game hasn't started
    if (!gameStarted) {
        return <StartScreen onStart={handleStartGame} />;
    }

    // Find players by position
    const humanPlayer = players.find((p) => p.isHuman);
    const aiPlayers = players.filter((p) => p.isAI);

    if (!humanPlayer || phase === 'setup') {
        return (
            <div className="min-h-screen bg-gray-900 flex items-center justify-center">
                <div className="text-white text-xl">Loading game...</div>
            </div>
        );
    }

    // Calculate round scores for display
    const roundScores =
        phase === 'roundEnd'
            ? calculateRoundScores({
                players,
                dutchPiles,
                id: '',
                phase: 'roundEnd',
                nextDutchLetter: 'a',
                currentInput: '',
                currentWord: null,
                inputMode: 'idle',
                selectedSource: null,
                currentRound,
                scores,
                roundScores: [],
                roundWinner,
                actionHistory: [],
                aiDifficulty: { averageDelay: 2000, delayStdDev: 500 },
            })
            : [];

    return (
        <div className="min-h-screen bg-gradient-to-b from-gray-900 to-gray-800 p-4">
            {/* Fixed notification for selected pile - outside normal flow */}
            {selectedSource !== null && (
                <div className="fixed top-2 left-1/2 -translate-x-1/2 z-40 bg-gray-800 border border-gray-600 text-white px-4 py-2 rounded-lg shadow-lg flex items-center gap-3">
                    <span className="text-green-400 font-semibold">
                        ✓ Selected: {selectedSource.pile.toUpperCase()}
                        {selectedSource.pile === 'post' ? ` #${selectedSource.index + 1}` : ''}
                    </span>
                    <span className="text-gray-400 text-sm">
                        → <span className="text-yellow-400">a-z</span> Dutch, <span className="text-yellow-400">2-4</span> post, <span className="text-yellow-400">ESC</span> cancel
                    </span>
                    {(() => {
                        const { pile, index } = selectedSource;
                        let card = null;
                        if (pile === 'blitz' && humanPlayer.blitzPile.length > 0) {
                            card = humanPlayer.blitzPile[humanPlayer.blitzPile.length - 1];
                        } else if (pile === 'wood' && humanPlayer.woodPile.length > 0) {
                            card = humanPlayer.woodPile[humanPlayer.woodPile.length - 1];
                        } else if (pile === 'post' && humanPlayer.postPiles[index]?.length > 0) {
                            card = humanPlayer.postPiles[index][humanPlayer.postPiles[index].length - 1];
                        }
                        return card?.number === 1 ? (
                            <span className="bg-yellow-500 text-black px-2 py-0.5 rounded font-semibold text-sm">
                                Press <span className="font-mono font-bold">Enter</span> for new Dutch pile
                            </span>
                        ) : null;
                    })()}
                </div>
            )}

            {/* Pause overlay */}
            {phase === 'paused' && (
                <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
                    <div className="bg-gray-900 rounded-xl p-8 text-center border border-gray-700">
                        <h2 className="text-3xl font-bold text-yellow-400 mb-4">⏸️ PAUSED</h2>
                        <p className="text-gray-300 mb-6">Press ESC to resume</p>
                        <div className="flex gap-4 justify-center">
                            <button
                                onClick={togglePause}
                                className="px-6 py-3 bg-yellow-500 hover:bg-yellow-400 text-black font-bold rounded-lg transition-colors"
                            >
                                Resume Game
                            </button>
                            <button
                                onClick={handleQuitGame}
                                className="px-6 py-3 bg-gray-600 hover:bg-gray-500 text-white font-bold rounded-lg transition-colors"
                            >
                                Quit Game
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Round end overlay */}
            {phase === 'roundEnd' && roundWinner && (
                <RoundEndScreen
                    roundScores={roundScores}
                    totalScores={scores}
                    players={players}
                    roundNumber={currentRound}
                    winnerId={roundWinner}
                    onNextRound={startNextRound}
                    onQuit={handleQuitGame}
                />
            )}

            {/* Game layout */}
            <div className="max-w-7xl mx-auto h-[calc(100vh-2rem)] flex flex-col">
                {/* Header */}
                <div className="flex justify-between items-center mb-4">
                    <h1 className="text-2xl font-bold text-white">
                        Dutch Blitz <span className="text-yellow-400">Typing</span>
                    </h1>
                    <div className="flex items-center gap-4">
                        <div className="text-gray-400">
                            Round {currentRound} | Your Score: {scores[humanPlayer.id] || 0}
                        </div>
                        <button
                            onClick={togglePause}
                            className="px-3 py-1 bg-gray-700 hover:bg-gray-600 text-gray-300 text-sm rounded transition-colors"
                        >
                            ⏸️ Pause
                        </button>
                    </div>
                </div>

                {/* Top opponent */}
                <div className="flex justify-center mb-4">
                    {aiPlayers[0] && (
                        <PlayerArea player={aiPlayers[0]} position="top" />
                    )}
                </div>

                {/* Middle row: left opponent, dutch piles, right opponent */}
                <div className="flex-1 flex items-center justify-between gap-4 min-h-0">
                    {/* Left opponent */}
                    <div className="flex-shrink-0">
                        {aiPlayers[1] && (
                            <PlayerArea player={aiPlayers[1]} position="left" />
                        )}
                    </div>

                    {/* Center: Dutch piles */}
                    <div className="flex-1 flex items-center justify-center overflow-auto">
                        <DutchPilesArea dutchPiles={dutchPiles} />
                    </div>

                    {/* Right opponent */}
                    <div className="flex-shrink-0">
                        {aiPlayers[2] && (
                            <PlayerArea player={aiPlayers[2]} position="right" />
                        )}
                    </div>
                </div>

                {/* Bottom: Human player area */}
                <div className="mt-4 space-y-2">
                    {/* Player cards with typing area in center */}
                    <div className="flex justify-center items-end">
                        <PlayerArea
                            player={humanPlayer}
                            position="bottom"
                            isCurrentPlayer
                            selectedSource={selectedSource}
                            hintedPiles={hintedPiles}
                            typingArea={
                                <TypingArea
                                    currentWord={currentWord}
                                    currentInput={currentInput}
                                    isActive={inputMode === 'typing'}
                                />
                            }
                            onSelectSource={() => {
                                // This is handled by keyboard for consistency
                            }}
                        />
                    </div>

                    {/* Controls help - hideable */}
                    <div className="flex justify-center">
                        <div className="flex flex-col items-center gap-1">
                            <button
                                onClick={() => setShowControls(!showControls)}
                                className="text-xs text-gray-500 hover:text-gray-400 transition-colors"
                            >
                                {showControls ? '▼ Hide Controls' : '▶ Show Controls'}
                            </button>
                            {showControls && (
                                <ControlsHelp
                                    inputMode={inputMode}
                                />
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
