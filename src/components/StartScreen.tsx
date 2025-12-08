'use client';

import { useState } from 'react';

type Difficulty = 'easy' | 'normal' | 'hard';

interface StartScreenProps {
    onStart: (playerName: string, difficulty: Difficulty, noTypingMode: boolean) => void;
}

const difficultySettings: Record<Difficulty, { label: string; description: string }> = {
    easy: { label: 'Easy', description: 'More relaxed - AI is slow' },
    normal: { label: 'Normal', description: 'Moderate pace' },
    hard: { label: 'Hard', description: 'Fast pace - good luck!' },
};

export function StartScreen({ onStart }: StartScreenProps) {
    const [difficulty, setDifficulty] = useState<Difficulty>('easy');
    const [noTypingMode, setNoTypingMode] = useState(false);

    const handleStart = () => {
        onStart('You', difficulty, noTypingMode);
    };

    return (
        <div className="min-h-screen bg-gradient-to-b from-gray-900 to-gray-800 flex items-center justify-center p-4">
            <div className="text-center max-w-3xl mx-auto">
                {/* Title */}
                <h1 className="text-4xl font-bold mb-1">
                    <span className="text-white">Dutch Blitz</span>{' '}
                    <span className="text-yellow-400">{noTypingMode ? 'Classic' : 'Typing'}</span>
                </h1>
                <p className="text-gray-400 mb-4">
                    {noTypingMode ? 'A fast-paced card game' : 'A fast-paced typing card game'}
                </p>

                {/* Card preview */}
                <div className="flex justify-center gap-2 mb-4">
                    {['red', 'blue', 'yellow', 'green'].map((color, i) => (
                        <div
                            key={color}
                            className={`w-10 h-14 rounded-lg flex items-center justify-center text-lg font-bold shadow-lg ${color === 'red'
                                ? 'bg-red-500 text-white'
                                : color === 'blue'
                                    ? 'bg-blue-500 text-white'
                                    : color === 'yellow'
                                        ? 'bg-yellow-400 text-gray-800'
                                        : 'bg-green-500 text-white'
                                }`}
                        >
                            {i + 1}
                        </div>
                    ))}
                </div>

                {/* How to play + Controls in 2 columns */}
                <div className="grid md:grid-cols-2 gap-4 mb-4">
                    {/* How to play */}
                    <div className="bg-gray-800/50 rounded-xl p-4 text-left">
                        <h2 className="text-lg font-bold text-white mb-2">How to Play</h2>
                        <ul className="space-y-1 text-gray-300 text-sm">
                            <li className="flex items-start gap-2">
                                <span className="text-yellow-400">🎯</span>
                                <span>Empty your <strong className="text-red-400">Blitz pile</strong> first to win</span>
                            </li>
                            <li className="flex items-start gap-2">
                                <span className="text-yellow-400">{noTypingMode ? '␣' : '⌨️'}</span>
                                <span>
                                    {noTypingMode
                                        ? <><strong>Spacebar</strong> to flip cards to wood pile</>
                                        : <><strong>Type words</strong> to flip cards to wood pile</>
                                    }
                                </span>
                            </li>
                            <li className="flex items-start gap-2">
                                <span className="text-yellow-400">🖱️</span>
                                <span><strong>Drag & drop</strong> or <strong className="text-yellow-400">0-4</strong> + <strong className="text-yellow-400">a-z</strong></span>
                            </li>
                            <li className="flex items-start gap-2">
                                <span className="text-yellow-400">📚</span>
                                <span>Post piles: descending, alternating +/−</span>
                            </li>
                        </ul>
                    </div>

                    {/* Controls reference */}
                    <div className="bg-gray-800/30 rounded-xl p-4">
                        <h2 className="text-lg font-bold text-white mb-2">Controls</h2>
                        <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm text-gray-400">
                            <div><span className="text-yellow-400 font-mono">0</span> Wood</div>
                            <div><span className="text-yellow-400 font-mono">1</span> Blitz</div>
                            <div><span className="text-yellow-400 font-mono">2,3,4</span> Post</div>
                            <div><span className="text-yellow-400 font-mono">a-z</span> Dutch</div>
                            <div><span className="text-yellow-400 font-mono">Enter</span> New pile</div>
                            <div><span className="text-yellow-400 font-mono">ESC</span> Cancel</div>
                            <div><span className="text-yellow-400 font-mono">{noTypingMode ? 'SPACE' : 'Type'}</span> Flip</div>
                            <div><span className="text-yellow-400 font-mono">🖱️</span> Drag card</div>
                        </div>
                    </div>
                </div>

                {/* Game mode toggle */}
                <div className="flex items-center justify-center gap-4 mb-3">
                    <span className="text-gray-400 text-sm">Mode:</span>
                    <button
                        onClick={() => setNoTypingMode(false)}
                        className={`px-4 py-2 rounded-lg font-semibold text-sm transition-colors flex items-center gap-2 ${!noTypingMode
                                ? 'bg-yellow-500 text-black'
                                : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                            }`}
                    >
                        <span>⌨️</span> Typing Mode
                    </button>
                    <button
                        onClick={() => setNoTypingMode(true)}
                        className={`px-4 py-2 rounded-lg font-semibold text-sm transition-colors flex items-center gap-2 ${noTypingMode
                                ? 'bg-yellow-500 text-black'
                                : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                            }`}
                    >
                        <span>␣</span> Spacebar Mode
                    </button>
                </div>

                {/* Difficulty selector - inline */}
                <div className="flex items-center justify-center gap-4 mb-4">
                    <span className="text-gray-400 text-sm">Difficulty:</span>
                    <div className="flex gap-2">
                        {(Object.keys(difficultySettings) as Difficulty[]).map((d) => (
                            <button
                                key={d}
                                onClick={() => setDifficulty(d)}
                                className={`px-3 py-1 rounded-lg font-semibold text-sm transition-colors ${difficulty === d
                                    ? 'bg-yellow-500 text-black'
                                    : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                                    }`}
                            >
                                {difficultySettings[d].label}
                            </button>
                        ))}
                    </div>
                    <span className="text-gray-500 text-xs">
                        {difficultySettings[difficulty].description}
                    </span>
                </div>

                {/* Start button */}
                <button
                    onClick={handleStart}
                    className="px-8 py-3 bg-yellow-500 hover:bg-yellow-400 text-black font-bold text-xl rounded-xl transition-colors transform hover:scale-105 shadow-lg"
                >
                    Start Game
                </button>

                <p className="mt-2 text-gray-500 text-sm">
                    Play against 3 AI opponents
                </p>
            </div>
        </div>
    );
}
