'use client';

import { RoundScore } from '@/types/game';

interface RoundEndScreenProps {
    roundScores: RoundScore[];
    totalScores: Record<string, number>;
    players: { id: string; name: string; isHuman: boolean }[];
    roundNumber: number;
    winnerId: string;
    onNextRound: () => void;
    onQuit: () => void;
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

    // Sort players by total score (descending)
    const sortedPlayers = [...players].sort(
        (a, b) => (totalScores[b.id] || 0) - (totalScores[a.id] || 0)
    );

    return (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50">
            <div className="bg-gray-900 rounded-xl p-8 max-w-lg w-full mx-4 shadow-2xl border border-gray-700">
                {/* Header */}
                <div className="text-center mb-6">
                    <h2 className="text-3xl font-bold text-yellow-400 mb-2">
                        🎉 BLITZ! 🎉
                    </h2>
                    <p className="text-gray-300">
                        Round {roundNumber} won by{' '}
                        <span className={winner?.isHuman ? 'text-green-400' : 'text-blue-400'}>
                            {winner?.name}
                        </span>
                    </p>
                </div>

                {/* Score table */}
                <div className="bg-gray-800 rounded-lg overflow-hidden mb-6">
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

                                return (
                                    <tr
                                        key={player.id}
                                        className={`border-t border-gray-700 ${player.isHuman ? 'bg-gray-750' : ''
                                            }`}
                                    >
                                        <td className="px-4 py-3">
                                            <div className="flex items-center gap-2">
                                                {isWinner && <span>🏆</span>}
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
                                        <td className="px-4 py-3 text-center text-red-400">
                                            {roundScore?.blitzPenalty || 0}
                                        </td>
                                        <td className="px-4 py-3 text-center text-green-400">
                                            +{roundScore?.dutchPoints || 0}
                                        </td>
                                        <td
                                            className={`px-4 py-3 text-center font-semibold ${(roundScore?.totalRoundScore || 0) >= 0
                                                ? 'text-green-400'
                                                : 'text-red-400'
                                                }`}
                                        >
                                            {(roundScore?.totalRoundScore || 0) >= 0 ? '+' : ''}
                                            {roundScore?.totalRoundScore || 0}
                                        </td>
                                        <td className="px-4 py-3 text-center font-bold text-white">
                                            {totalScores[player.id] || 0}
                                        </td>
                                    </tr>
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
                <div className="flex gap-3">
                    <button
                        onClick={onQuit}
                        className="flex-1 py-3 bg-gray-600 hover:bg-gray-500 text-white font-bold rounded-lg transition-colors"
                    >
                        Quit Game
                    </button>
                    <button
                        onClick={onNextRound}
                        className="flex-1 py-3 bg-yellow-500 hover:bg-yellow-400 text-black font-bold rounded-lg transition-colors"
                    >
                        Start Round {roundNumber + 1}
                    </button>
                </div>
            </div>
        </div>
    );
}
