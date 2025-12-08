'use client';

interface TypingAreaProps {
    currentWord: string | null;
    currentInput: string;
    isActive: boolean;
    blitzMode?: boolean; // True when player needs to type BLITZ to win
    noTypingMode?: boolean; // True when using spacebar mode
    onSpacebarClick?: () => void; // Click handler for spacebar area
}

export function TypingArea({ currentWord, currentInput, isActive, blitzMode = false, noTypingMode = false, onSpacebarClick }: TypingAreaProps) {
    // No-typing mode: show spacebar prompt
    if (noTypingMode) {
        return (
            <div className={`flex flex-col items-center gap-2 p-4 rounded-lg ${blitzMode ? 'bg-purple-900/70 border-2 border-purple-400' : 'bg-gray-800/50'}`}>
                <div className={`text-xs uppercase tracking-wider ${blitzMode ? 'text-purple-300 font-bold' : 'text-gray-400'}`}>
                    {blitzMode ? '🎉 CLICK OR PRESS SPACE TO END! 🎉' : 'Click or press spacebar to flip'}
                </div>

                {/* Spacebar icon - clickable */}
                <button
                    onClick={onSpacebarClick}
                    className={`flex items-center justify-center px-6 py-3 rounded-lg border-2 ${blitzMode
                        ? 'bg-purple-700 border-purple-400 text-purple-200 hover:bg-purple-600'
                        : 'bg-gray-700 border-gray-500 text-gray-300 hover:bg-gray-600'
                        } shadow-md hover:scale-105 active:scale-95 transition-transform cursor-pointer select-none`}
                >
                    <span className="text-lg">
                        ▔▔▔▔▔▔▔▔▔▔
                    </span>
                </button>

                <div className={`text-xs ${blitzMode ? 'text-purple-400' : 'text-gray-500'}`}>
                    {blitzMode ? 'BLITZ!' : 'Flip cards'}
                </div>
            </div>
        );
    }

    if (!currentWord) return null;

    return (
        <div className={`flex flex-col items-center gap-2 p-4 rounded-lg ${blitzMode ? 'bg-purple-900/70 border-2 border-purple-400' : 'bg-gray-800/50'}`}>
            <div className={`text-xs uppercase tracking-wider ${blitzMode ? 'text-purple-300 font-bold' : 'text-gray-400'}`}>
                {blitzMode ? '🎉 TYPE TO END THE ROUND! 🎉' : 'Type to flip cards to wood pile'}
            </div>

            <div className="flex gap-1">
                {currentWord.split('').map((targetChar, i) => {
                    const typedChar = currentInput[i];
                    const isTyped = i < currentInput.length;
                    const isCorrect = isTyped && typedChar?.toLowerCase() === targetChar.toLowerCase();
                    const isIncorrect = isTyped && !isCorrect;
                    const isCursor = i === currentInput.length;

                    let bgColor = blitzMode ? 'bg-purple-800' : 'bg-gray-700';
                    let textColor = blitzMode ? 'text-purple-300' : 'text-gray-400';
                    let borderColor = 'border-transparent';

                    if (isCorrect) {
                        bgColor = blitzMode ? 'bg-purple-500' : 'bg-green-600';
                        textColor = 'text-white';
                    } else if (isIncorrect) {
                        bgColor = 'bg-red-600';
                        textColor = 'text-white';
                    } else if (isCursor && isActive) {
                        bgColor = blitzMode ? 'bg-purple-700' : 'bg-gray-600';
                        textColor = 'text-white';
                        borderColor = blitzMode ? 'border-purple-300' : 'border-yellow-400';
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
