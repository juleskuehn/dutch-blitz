'use client';

import { DutchPile as DutchPileType } from '@/types/game';
import { Card } from './Card';

interface DutchPilesAreaProps {
    dutchPiles: DutchPileType[];
    onSelectPile?: (index: number) => void;
    selectedTarget?: number | null;
}

export function DutchPilesArea({
    dutchPiles,
    onSelectPile,
    selectedTarget,
}: DutchPilesAreaProps) {
    return (
        <div className="flex flex-col items-center gap-4 p-4">
            <h3 className="text-lg font-bold text-gray-300">DUTCH PILES</h3>

            {dutchPiles.length === 0 ? (
                <div className="text-gray-500 italic">
                    Play a 1 to start a Dutch pile (auto-assigned letter)
                </div>
            ) : (
                <div className="flex flex-wrap justify-center gap-3 max-w-3xl">
                    {dutchPiles.map((pile, index) => {
                        const topCard = pile.cards[pile.cards.length - 1];
                        const isSelected = selectedTarget === index;
                        const isComplete = pile.isComplete;

                        return (
                            <div
                                key={pile.id}
                                className={`flex flex-col items-center ${isComplete ? 'opacity-50' : ''}`}
                                onClick={() => onSelectPile?.(index)}
                            >
                                {/* Letter label */}
                                <span
                                    className={`text-sm font-bold mb-1 ${isSelected ? 'text-yellow-400' : 'text-gray-400'
                                        }`}
                                >
                                    [{pile.letter.toUpperCase()}]
                                </span>

                                {/* Card stack visualization */}
                                <div className="relative">
                                    {pile.cards.length > 1 && (
                                        <div className="absolute -bottom-1 -right-1 w-16 h-24 bg-gray-700 rounded-lg -z-10" />
                                    )}
                                    <Card
                                        card={topCard}
                                        selected={isSelected}
                                    />
                                    {/* Card count */}
                                    <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 text-xs text-gray-400">
                                        {pile.cards.length}/10
                                    </div>
                                </div>

                                {isComplete && (
                                    <span className="text-xs text-green-400 mt-1">✓ Complete</span>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Instructions */}
            <div className="text-xs text-gray-500 mt-2">
                Press letter key (a-z) to play to corresponding pile
            </div>
        </div>
    );
}
