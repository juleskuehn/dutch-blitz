'use client';

import { getMatchStatus } from '@/lib/words';

interface TypingAreaProps {
    currentWord: string | null;
    currentInput: string;
    isActive: boolean;
}

export function TypingArea({ currentWord, currentInput, isActive }: TypingAreaProps) {
    if (!currentWord) return null;

    const matchStatus = getMatchStatus(currentInput, currentWord);

    return (
        <div className="flex flex-col items-center gap-2 p-4 bg-gray-800/50 rounded-lg">
            <div className="text-xs text-gray-400 uppercase tracking-wider">
                Type to flip cards to wood pile
            </div>

            <div className="flex gap-1">
                {currentWord.split('').map((char, i) => {
                    const status = matchStatus[i];
                    let bgColor = 'bg-gray-700';
                    let textColor = 'text-gray-400';

                    if (status === 'correct') {
                        bgColor = 'bg-green-600';
                        textColor = 'text-white';
                    } else if (status === 'incorrect') {
                        bgColor = 'bg-red-600';
                        textColor = 'text-white';
                    } else if (isActive && i === currentInput.length) {
                        bgColor = 'bg-gray-600';
                        textColor = 'text-white';
                    }

                    return (
                        <div
                            key={i}
                            className={`w-10 h-12 ${bgColor} ${textColor} rounded flex items-center justify-center text-2xl font-mono font-bold uppercase transition-colors`}
                        >
                            {status !== 'pending' ? currentInput[i] : char}
                        </div>
                    );
                })}
            </div>

            <div className="text-xs text-gray-500">
                {isActive ? (
                    <span className="text-yellow-400">Typing...</span>
                ) : (
                    'Press any letter to start typing'
                )}
            </div>
        </div>
    );
}
