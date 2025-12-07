'use client';

import { calculateRoundScores } from '@/lib/gameLogic';
import { useGameStore } from '@/lib/gameStore';
import { soundManager } from '@/lib/sounds';
import { useCallback, useEffect, useState } from 'react';
import { ControlsHelp } from './ControlsHelp';
import { DutchPilesArea } from './DutchPilesArea';
import { PlayerArea } from './PlayerArea';
import { RoundEndScreen } from './RoundEndScreen';
import { StartScreen } from './StartScreen';
import { TypingArea } from './TypingArea';

export function GameBoard() {
    const [gameStarted, setGameStarted] = useState(false);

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
    } = useGameStore();

    // Handle keyboard input
    const onKeyDown = useCallback(
        (e: KeyboardEvent) => {
            if (!gameStarted) return;

            // Prevent default for game keys
            if (
                e.key === 'Escape' ||
                e.key === ' ' ||
                e.key === 'Enter' ||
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

    // Start game handler
    const handleStartGame = (playerName: string) => {
        setOnSound((sound) => soundManager.play(sound));
        initialize(playerName);
        setGameStarted(true);
    };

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
            {/* Pause overlay */}
            {phase === 'paused' && (
                <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
                    <div className="bg-gray-900 rounded-xl p-8 text-center border border-gray-700">
                        <h2 className="text-3xl font-bold text-yellow-400 mb-4">⏸️ PAUSED</h2>
                        <p className="text-gray-300 mb-6">Press SPACE to resume</p>
                        <button
                            onClick={togglePause}
                            className="px-6 py-3 bg-yellow-500 hover:bg-yellow-400 text-black font-bold rounded-lg transition-colors"
                        >
                            Resume Game
                        </button>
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
                <div className="mt-4 space-y-4">
                    {/* Typing area */}
                    <div className="flex justify-center">
                        <TypingArea
                            currentWord={currentWord}
                            currentInput={currentInput}
                            isActive={inputMode === 'typing'}
                        />
                    </div>

                    {/* Player cards and controls */}
                    <div className="flex justify-center gap-4">
                        <PlayerArea
                            player={humanPlayer}
                            position="bottom"
                            isCurrentPlayer
                            selectedSource={selectedSource}
                            onSelectSource={() => {
                                // This is handled by keyboard for consistency
                            }}
                        />
                    </div>

                    {/* Controls help */}
                    <div className="flex justify-center">
                        <ControlsHelp selectedSource={selectedSource} inputMode={inputMode} />
                    </div>
                </div>
            </div>
        </div>
    );
}
