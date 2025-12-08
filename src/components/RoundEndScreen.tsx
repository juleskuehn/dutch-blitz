'use client';

import { RoundScore } from '@/types/game';
import { useEffect, useMemo, useState } from 'react';

interface RoundEndScreenProps {
    roundScores: RoundScore[];
    totalScores: Record<string, number>;
    players: { id: string; name: string; isHuman: boolean }[];
    roundNumber: number;
    winnerId: string;
    onNextRound?: () => void;  // Optional for non-host players in multiplayer
    onQuit: () => void;
}

// Animated number counter hook
function useAnimatedNumber(target: number, duration: number = 1000, delay: number = 0) {
    const [value, setValue] = useState(0);
    const [started, setStarted] = useState(false);

    useEffect(() => {
        const delayTimer = setTimeout(() => {
            setStarted(true);
        }, delay);
        return () => clearTimeout(delayTimer);
    }, [delay]);

    useEffect(() => {
        if (!started) return;

        const startTime = Date.now();
        const startValue = 0;

        const animate = () => {
            const elapsed = Date.now() - startTime;
            const progress = Math.min(elapsed / duration, 1);
            // Ease out cubic for smooth deceleration
            const eased = 1 - Math.pow(1 - progress, 3);
            const current = Math.round(startValue + (target - startValue) * eased);
            setValue(current);

            if (progress < 1) {
                requestAnimationFrame(animate);
            }
        };

        requestAnimationFrame(animate);
    }, [target, duration, started]);

    return value;
}

// Individual score row with animation
function AnimatedScoreRow({
    player,
    roundScore,
    totalScore,
    isWinner,
    isLeader,
    delay,
}: {
    player: { id: string; name: string; isHuman: boolean };
    roundScore: RoundScore | undefined;
    totalScore: number;
    isWinner: boolean;
    isLeader: boolean;
    delay: number;
}) {
    const [showRow, setShowRow] = useState(false);
    const blitz = useAnimatedNumber(roundScore?.blitzPenalty || 0, 600, delay + 200);
    const dutch = useAnimatedNumber(roundScore?.dutchPoints || 0, 600, delay + 400);
    const round = useAnimatedNumber(roundScore?.totalRoundScore || 0, 600, delay + 600);
    const total = useAnimatedNumber(totalScore, 800, delay + 800);

    useEffect(() => {
        const timer = setTimeout(() => setShowRow(true), delay);
        return () => clearTimeout(timer);
    }, [delay]);

    return (
        <tr
            className={`border-t border-gray-700 transition-all duration-300 ${showRow ? 'opacity-100' : 'opacity-0 translate-y-2'
                } ${player.isHuman ? 'bg-gray-750' : ''}`}
        >
            <td className="px-4 py-3">
                <div className="flex items-center gap-2">
                    {isWinner && <span className="animate-bounce">🏆</span>}
                    {isLeader && !isWinner && <span>👑</span>}
                    <span
                        className={
                            player.isHuman
                                ? 'text-green-400 font-semibold'
                                : 'text-gray-300'
                        }
                    >
                        {player.name}
                    </span>
                </div>
            </td>
            <td className="px-4 py-3 text-center text-red-400 font-mono">
                {blitz}
            </td>
            <td className="px-4 py-3 text-center text-green-400 font-mono">
                +{dutch}
            </td>
            <td
                className={`px-4 py-3 text-center font-semibold font-mono ${round >= 0 ? 'text-green-400' : 'text-red-400'
                    }`}
            >
                {round >= 0 ? '+' : ''}{round}
            </td>
            <td className="px-4 py-3 text-center font-bold text-white text-lg font-mono">
                {total}
            </td>
        </tr>
    );
}

export function RoundEndScreen({
    roundScores,
    totalScores,
    players,
    roundNumber,
    winnerId,
    onNextRound,
    onQuit,
}: RoundEndScreenProps) {
    const winner = players.find(p => p.id === winnerId);
    const [showConfetti, setShowConfetti] = useState(true);

    // Pre-generate confetti data to avoid Math.random during render
    const confettiData = useMemo(() =>
        Array.from({ length: 50 }).map((_, i) => ({
            left: ((i * 17 + 7) % 100),  // Pseudo-random distribution
            duration: 2 + (i % 5) * 0.4,
            delay: (i % 10) * 0.05,
            color: ['#fbbf24', '#ef4444', '#22c55e', '#3b82f6', '#a855f7'][i % 5],
        })), []);

    // Sort players by total score including this round (descending)
    const sortedPlayers = useMemo(() => {
        return [...players].sort((a, b) => {
            const aRoundScore = roundScores.find(s => s.playerId === a.id)?.totalRoundScore || 0;
            const bRoundScore = roundScores.find(s => s.playerId === b.id)?.totalRoundScore || 0;
            const aTotal = (totalScores[a.id] || 0) + aRoundScore;
            const bTotal = (totalScores[b.id] || 0) + bRoundScore;
            return bTotal - aTotal;
        });
    }, [players, totalScores, roundScores]);

    // Hide confetti after a while
    useEffect(() => {
        const timer = setTimeout(() => setShowConfetti(false), 3000);
        return () => clearTimeout(timer);
    }, []);

    return (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50">
            {/* Confetti particles */}
            {showConfetti && (
                <div className="absolute inset-0 overflow-hidden pointer-events-none">
                    {confettiData.map((conf, i) => (
                        <div
                            key={i}
                            className="absolute w-3 h-3 rounded-sm"
                            style={{
                                left: `${conf.left}%`,
                                top: '-20px',
                                backgroundColor: conf.color,
                                animation: `confetti-fall ${conf.duration}s ease-out forwards`,
                                animationDelay: `${conf.delay}s`,
                            }}
                        />
                    ))}
                </div>
            )}

            <div className="bg-gray-900 rounded-xl p-8 max-w-lg w-full mx-4 shadow-2xl border border-gray-700 relative overflow-hidden">
                {/* Celebration glow effect */}
                <div className="absolute inset-0 bg-gradient-to-b from-yellow-500/10 to-transparent pointer-events-none" />

                {/* Header */}
                <div className="text-center mb-6 relative">
                    <h2 className="text-4xl font-bold text-yellow-400 mb-2 animate-pulse">
                        🎉 BLITZ! 🎉
                    </h2>
                    <p className="text-gray-300">
                        Round {roundNumber} ended by{' '}
                        <span className={`font-bold ${winner?.isHuman ? 'text-green-400' : 'text-blue-400'}`}>
                            {winner?.name}
                        </span>
                    </p>
                </div>

                {/* Score table */}
                <div className="bg-gray-800 rounded-lg overflow-hidden mb-6 relative">
                    <table className="w-full">
                        <thead>
                            <tr className="bg-gray-700">
                                <th className="px-4 py-2 text-left text-gray-300">Player</th>
                                <th className="px-4 py-2 text-center text-gray-300">Blitz</th>
                                <th className="px-4 py-2 text-center text-gray-300">Dutch</th>
                                <th className="px-4 py-2 text-center text-gray-300">Round</th>
                                <th className="px-4 py-2 text-center text-gray-300 font-bold">Total</th>
                            </tr>
                        </thead>
                        <tbody>
                            {sortedPlayers.map((player, index) => {
                                const roundScore = roundScores.find(s => s.playerId === player.id);
                                const isWinner = player.id === winnerId;
                                const isLeader = index === 0;
                                // Total includes previous scores plus this round
                                const newTotal = (totalScores[player.id] || 0) + (roundScore?.totalRoundScore || 0);

                                return (
                                    <AnimatedScoreRow
                                        key={player.id}
                                        player={player}
                                        roundScore={roundScore}
                                        totalScore={newTotal}
                                        isWinner={isWinner}
                                        isLeader={isLeader}
                                        delay={index * 150}
                                    />
                                );
                            })}
                        </tbody>
                    </table>
                </div>

                {/* Scoring explanation */}
                <div className="text-xs text-gray-500 mb-6 text-center">
                    Blitz: -2 per card remaining | Dutch: +1 per card played
                </div>

                {/* Action buttons */}
                <div className="flex gap-3 relative">
                    <button
                        onClick={onQuit}
                        className="flex-1 py-3 bg-gray-600 hover:bg-gray-500 text-white font-bold rounded-lg transition-colors"
                    >
                        Quit Game
                    </button>
                    {onNextRound ? (
                        <button
                            onClick={onNextRound}
                            className="flex-1 py-3 bg-yellow-500 hover:bg-yellow-400 text-black font-bold rounded-lg transition-colors"
                        >
                            Start Round {roundNumber + 1}
                        </button>
                    ) : (
                        <div className="flex-1 py-3 bg-gray-700 text-gray-400 font-bold rounded-lg text-center">
                            Waiting for host...
                        </div>
                    )}
                </div>
            </div>

            {/* CSS for confetti animation */}
            <style jsx>{`
                @keyframes confetti-fall {
                    0% {
                        transform: translateY(0) rotate(0deg);
                        opacity: 1;
                    }
                    100% {
                        transform: translateY(100vh) rotate(720deg);
                        opacity: 0;
                    }
                }
            `}</style>
        </div>
    );
}
