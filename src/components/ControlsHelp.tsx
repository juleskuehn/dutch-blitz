'use client';

interface ControlsHelpProps {
    selectedSource: { pile: string; index: number } | null;
    inputMode?: string;
}

export function ControlsHelp({ selectedSource, inputMode }: ControlsHelpProps) {
    return (
        <div className="bg-gray-800/50 rounded-lg p-3 text-xs">
            <div className="font-bold text-gray-300 mb-2">CONTROLS</div>

            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-gray-400">
                <div>
                    <span className="text-yellow-400 font-mono">Type word</span> → Flip to wood
                </div>
                <div>
                    <span className="text-yellow-400 font-mono">SPACE</span> → Pause
                </div>
                <div>
                    <span className="text-yellow-400 font-mono">0</span> → Select wood pile
                </div>
                <div>
                    <span className="text-yellow-400 font-mono">1</span> → Select blitz pile
                </div>
                <div>
                    <span className="text-yellow-400 font-mono">2,3,4</span> → Select/play to post
                </div>
                <div>
                    <span className="text-yellow-400 font-mono">ESC</span> → Cancel
                </div>
                <div>
                    <span className="text-yellow-400 font-mono">a-z</span> → Play to Dutch pile
                </div>
            </div>

            {selectedSource && (
                <div className="mt-2 pt-2 border-t border-gray-700">
                    <span className="text-green-400 font-semibold">
                        ✓ Selected: {selectedSource.pile.toUpperCase()}
                        {selectedSource.pile === 'post' ? ` #${selectedSource.index + 1}` : ''}
                    </span>
                    <span className="text-gray-400 ml-2">
                        → Press <span className="text-yellow-400">a-z</span> for Dutch pile, <span className="text-yellow-400">2-4</span> for post, or <span className="text-yellow-400">Enter</span> for new pile (1 only)
                    </span>
                </div>
            )}

            {inputMode === 'typing' && !selectedSource && (
                <div className="mt-2 pt-2 border-t border-gray-700">
                    <span className="text-blue-400 font-semibold">
                        ⌨️ Typing mode...
                    </span>
                    <span className="text-gray-400 ml-2">
                        Complete the word to flip cards
                    </span>
                </div>
            )}
        </div>
    );
}
