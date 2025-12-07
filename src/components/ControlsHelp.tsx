'use client';

interface ControlsHelpProps {
    inputMode?: string;
    showControls: boolean;
    onToggleControls: () => void;
}

export function ControlsHelp({ inputMode, showControls, onToggleControls }: ControlsHelpProps) {
    return (
        <div className="bg-gray-800/50 rounded-lg px-4 py-2 text-xs">
            {showControls ? (
                <>
                    <div className="flex items-center justify-between mb-1">
                        <span className="font-bold text-gray-400 text-xs">CONTROLS</span>
                        <button
                            onClick={onToggleControls}
                            className="text-gray-500 hover:text-gray-400 transition-colors text-xs outline-none focus:outline-none"
                        >
                            Hide ▼
                        </button>
                    </div>
                    <div className="grid grid-cols-3 gap-x-6 gap-y-0.5 text-gray-400">
                        <div><span className="text-yellow-400 font-mono">Type</span> → Flip</div>
                        <div><span className="text-yellow-400 font-mono">0-4</span> → Select pile</div>
                        <div><span className="text-yellow-400 font-mono">a-z</span> → Play to Dutch</div>
                        <div><span className="text-yellow-400 font-mono">2-4</span> → Play to post</div>
                        <div><span className="text-yellow-400 font-mono">Enter</span> → New Dutch</div>
                        <div><span className="text-yellow-400 font-mono">ESC</span> → Cancel/Pause</div>
                    </div>
                </>
            ) : (
                <button
                    onClick={onToggleControls}
                    className="text-gray-500 hover:text-gray-400 transition-colors text-xs w-full text-center outline-none focus:outline-none"
                >
                    Show controls ▲
                </button>
            )}
        </div>
    );
}
