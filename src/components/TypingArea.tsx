'use client';

interface TypingAreaProps {
    currentWord: string | null;
    currentInput: string;
    isActive: boolean;
}

export function TypingArea({ currentWord, currentInput, isActive }: TypingAreaProps) {
    if (!currentWord) return null;

    return (
        <div className="flex flex-col items-center gap-2 p-4 bg-gray-800/50 rounded-lg">
            <div className="text-xs text-gray-400 uppercase tracking-wider">
                Type to flip cards to wood pile
            </div>

            <div className="flex gap-1">
                {currentWord.split('').map((targetChar, i) => {
                    const typedChar = currentInput[i];
                    const isTyped = i < currentInput.length;
                    const isCorrect = isTyped && typedChar?.toLowerCase() === targetChar.toLowerCase();
                    const isIncorrect = isTyped && !isCorrect;
                    const isCursor = i === currentInput.length;

                    let bgColor = 'bg-gray-700';
                    let textColor = 'text-gray-400';
                    let borderColor = 'border-transparent';

                    if (isCorrect) {
                        bgColor = 'bg-green-600';
                        textColor = 'text-white';
                    } else if (isIncorrect) {
                        bgColor = 'bg-red-600';
                        textColor = 'text-white';
                    } else if (isCursor && isActive) {
                        bgColor = 'bg-gray-600';
                        textColor = 'text-white';
                        borderColor = 'border-yellow-400';
                    }

                    return (
                        <div
                            key={i}
                            className={`w-10 h-12 ${bgColor} ${textColor} border-2 ${borderColor} rounded flex items-center justify-center text-2xl font-mono font-bold uppercase transition-all duration-100`}
                        >
                            {isTyped ? typedChar : targetChar}
                        </div>
                    );
                })}
            </div>

            <div className="text-xs text-gray-500">
                {isActive ? (
                    <span className="text-yellow-400">Typing... (Backspace to correct)</span>
                ) : (
                    'Press any letter to start typing'
                )}
            </div>
        </div>
    );
}
