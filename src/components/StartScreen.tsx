'use client';

interface StartScreenProps {
    onStart: (playerName: string) => void;
}

export function StartScreen({ onStart }: StartScreenProps) {
    const handleStart = () => {
        onStart('You');
    };

    return (
        <div className="min-h-screen bg-gradient-to-b from-gray-900 to-gray-800 flex items-center justify-center">
            <div className="text-center max-w-2xl mx-auto p-8">
                {/* Title */}
                <h1 className="text-5xl font-bold mb-2">
                    <span className="text-white">Dutch Blitz</span>{' '}
                    <span className="text-yellow-400">Typing</span>
                </h1>
                <p className="text-gray-400 text-lg mb-8">
                    A fast-paced typing card game
                </p>

                {/* Card preview */}
                <div className="flex justify-center gap-2 mb-8">
                    {['red', 'blue', 'yellow', 'green'].map((color, i) => (
                        <div
                            key={color}
                            className={`w-12 h-16 rounded-lg flex items-center justify-center text-xl font-bold shadow-lg transform hover:scale-110 transition-transform ${color === 'red'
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

                {/* How to play */}
                <div className="bg-gray-800/50 rounded-xl p-6 mb-8 text-left">
                    <h2 className="text-xl font-bold text-white mb-4">How to Play</h2>
                    <ul className="space-y-2 text-gray-300">
                        <li className="flex items-start gap-2">
                            <span className="text-yellow-400 font-bold">🎯</span>
                            <span>Be the first to empty your <strong className="text-red-400">Blitz pile</strong> (10 cards)</span>
                        </li>
                        <li className="flex items-start gap-2">
                            <span className="text-yellow-400 font-bold">⌨️</span>
                            <span><strong>Type the word</strong> to flip cards from your hand to the wood pile</span>
                        </li>
                        <li className="flex items-start gap-2">
                            <span className="text-yellow-400 font-bold">🔢</span>
                            <span>Press <strong className="text-yellow-400">0-4</strong> to select a card pile, then play it</span>
                        </li>
                        <li className="flex items-start gap-2">
                            <span className="text-yellow-400 font-bold">🅰️</span>
                            <span>Press <strong className="text-yellow-400">a-z</strong> to play to Dutch piles (ascending, same color)</span>
                        </li>
                        <li className="flex items-start gap-2">
                            <span className="text-yellow-400 font-bold">📚</span>
                            <span>Stack on Post piles (descending, alternating boy♂/girl♀)</span>
                        </li>
                    </ul>
                </div>

                {/* Controls reference */}
                <div className="bg-gray-800/30 rounded-lg p-4 mb-8">
                    <div className="grid grid-cols-2 gap-4 text-sm text-gray-400">
                        <div>
                            <span className="text-yellow-400 font-mono">0</span> Wood pile
                        </div>
                        <div>
                            <span className="text-yellow-400 font-mono">1</span> Blitz pile
                        </div>
                        <div>
                            <span className="text-yellow-400 font-mono">2,3,4</span> Post piles
                        </div>
                        <div>
                            <span className="text-yellow-400 font-mono">SPACE</span> Pause
                        </div>
                        <div>
                            <span className="text-yellow-400 font-mono">a-z</span> Dutch piles
                        </div>
                        <div>
                            <span className="text-yellow-400 font-mono">ESC</span> Cancel
                        </div>
                    </div>
                </div>

                {/* Start button */}
                <button
                    onClick={handleStart}
                    className="px-8 py-4 bg-yellow-500 hover:bg-yellow-400 text-black font-bold text-xl rounded-xl transition-colors transform hover:scale-105 shadow-lg"
                >
                    Start Game
                </button>

                <p className="mt-4 text-gray-500 text-sm">
                    Play against 3 AI opponents
                </p>
            </div>
        </div>
    );
}
