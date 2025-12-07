'use client';

import { DutchPile as DutchPileType } from '@/types/game';
import { useEffect, useRef, useState } from 'react';
import { Card, MessyStackedPile } from './Card';

interface DutchPilesAreaProps {
    dutchPiles: DutchPileType[];
    onSelectPile?: (index: number) => void;
    selectedTarget?: number | null;
}

// Track which piles just changed for animation
function usePoofAnimation(dutchPiles: DutchPileType[]) {
    const [poofingPiles, setPoofingPiles] = useState<Set<string>>(new Set());
    const prevPilesRef = useRef<Map<string, number>>(new Map());

    useEffect(() => {
        const newPoofs = new Set<string>();

        // Check for new piles or piles that gained cards
        dutchPiles.forEach(pile => {
            const prevCount = prevPilesRef.current.get(pile.id);
            if (prevCount === undefined || pile.cards.length > prevCount) {
                newPoofs.add(pile.id);
            }
        });

        // Update ref for next comparison
        const newMap = new Map<string, number>();
        dutchPiles.forEach(pile => {
            newMap.set(pile.id, pile.cards.length);
        });
        prevPilesRef.current = newMap;

        // Trigger poof animation via microtask to avoid lint warning
        if (newPoofs.size > 0) {
            const startTimeout = setTimeout(() => setPoofingPiles(newPoofs), 0);
            // Clear animation after it completes
            const clearTimeout_ = setTimeout(() => {
                setPoofingPiles(new Set());
            }, 400);
            return () => {
                clearTimeout(startTimeout);
                clearTimeout(clearTimeout_);
            };
        }
    }, [dutchPiles]);

    return poofingPiles;
}

export function DutchPilesArea({
    dutchPiles,
    onSelectPile,
    selectedTarget,
}: DutchPilesAreaProps) {
    const poofingPiles = usePoofAnimation(dutchPiles);
    return (
        <div className="flex flex-col items-center gap-4 p-4">
            {/* Only show label when no piles exist */}
            {dutchPiles.length === 0 && (
                <h3 className="text-lg font-bold text-gray-300">DUTCH PILES</h3>
            )}

            {dutchPiles.length === 0 ? (
                <div className="text-gray-500 italic">
                    Play a 1 to start a Dutch pile (auto-assigned letter)
                </div>
            ) : (
                <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-3 justify-items-center">
                    {dutchPiles.map((pile, index) => {
                        const topCard = pile.cards[pile.cards.length - 1];
                        const isSelected = selectedTarget === index;
                        const isComplete = pile.isComplete;
                        const isPoofing = poofingPiles.has(pile.id);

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

                                {/* Card stack visualization with messy depth and subtle glow effect */}
                                <div className="relative">
                                    {/* Subtle glow animation */}
                                    {isPoofing && (
                                        <div 
                                            className="absolute inset-0 -m-1 rounded-lg bg-yellow-400/30 pointer-events-none z-10"
                                            style={{ 
                                                animation: 'fadeOut 400ms ease-out forwards'
                                            }} 
                                        />
                                    )}
                                    <MessyStackedPile count={pile.cards.length} seed={index + 100}>
                                        <Card
                                            card={topCard}
                                            selected={isSelected}
                                        />
                                    </MessyStackedPile>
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
