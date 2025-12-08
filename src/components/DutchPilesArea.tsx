'use client';

import { DutchPile as DutchPileType, PileType } from '@/types/game';
import { useEffect, useRef, useState } from 'react';
import { Card, PileDepth } from './Card';

interface DutchPilesAreaProps {
    dutchPiles: DutchPileType[];
    onSelectPile?: (index: number) => void;
    selectedTarget?: number | null;
    onDropOnDutch?: (targetIndex: number, sourcePile: PileType, sourceIndex: number) => void;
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
            }, 800);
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
    onDropOnDutch,
}: DutchPilesAreaProps) {
    const poofingPiles = usePoofAnimation(dutchPiles);
    const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
    const [dragOverNew, setDragOverNew] = useState(false);

    const handleDrop = (e: React.DragEvent, targetIndex: number) => {
        e.preventDefault();
        e.stopPropagation(); // Prevent parent from also handling
        setDragOverIndex(null);
        if (!onDropOnDutch) return;
        try {
            const rawData = e.dataTransfer.getData('text/plain');
            const data = JSON.parse(rawData);
            onDropOnDutch(targetIndex, data.pile, data.index);
        } catch {
            // Invalid drop data - silently ignore
        }
    };

    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
    };

    const handlePileDragEnter = (index: number) => {
        setDragOverIndex(index);
    };

    const handlePileDragLeave = () => {
        setDragOverIndex(null);
    };

    // Handler for dropping on empty area to start new pile
    const handleNewPileDrop = (e: React.DragEvent) => {
        e.preventDefault();
        setDragOverNew(false);
        if (!onDropOnDutch) return;
        try {
            const rawData = e.dataTransfer.getData('text/plain');
            const data = JSON.parse(rawData);
            onDropOnDutch(-1, data.pile, data.index); // -1 = new pile
        } catch {
            // Invalid drop data - silently ignore
        }
    };

    return (
        <div
            className="flex flex-col items-center gap-4 p-4 min-h-[200px]"
            onDrop={handleNewPileDrop}
            onDragOver={handleDragOver}
        >
            {/* Only show label when no piles exist */}
            {dutchPiles.length === 0 && (
                <h3 className="text-lg font-bold text-gray-300">DUTCH PILES</h3>
            )}

            {dutchPiles.length === 0 ? (
                <div
                    className={`text-gray-500 italic p-12 border-2 border-dashed rounded-lg transition-colors ${dragOverNew
                        ? 'border-yellow-400 bg-yellow-500/20 text-yellow-300'
                        : 'border-gray-600 hover:border-yellow-500 hover:bg-yellow-500/10'
                        }`}
                    onDrop={handleNewPileDrop}
                    onDragOver={handleDragOver}
                    onDragEnter={() => setDragOverNew(true)}
                    onDragLeave={() => setDragOverNew(false)}
                >
                    Drag a 1 here to start a Dutch pile
                </div>
            ) : (
                <>
                    <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-4 justify-items-center p-2">
                        {dutchPiles.map((pile, index) => {
                            const topCard = pile.cards[pile.cards.length - 1];
                            const isSelected = selectedTarget === index;
                            const isComplete = pile.isComplete;
                            const isPoofing = poofingPiles.has(pile.id);

                            return (
                                <div
                                    key={pile.id}
                                    className={`flex flex-col items-center p-2 rounded-lg ${isComplete ? 'opacity-50' : ''} ${dragOverIndex === index ? 'scale-110 bg-yellow-500/20' : 'hover:bg-gray-700/30'
                                        } transition-all cursor-pointer`}
                                    onClick={() => onSelectPile?.(index)}
                                    onDrop={(e) => handleDrop(e, index)}
                                    onDragOver={handleDragOver}
                                    onDragEnter={() => handlePileDragEnter(index)}
                                    onDragLeave={handlePileDragLeave}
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
                                                className="absolute inset-0 -m-1 rounded-lg bg-yellow-400/40 pointer-events-none z-10"
                                                style={{
                                                    animation: 'fadeOut 800ms ease-out forwards'
                                                }}
                                            />
                                        )}
                                        <PileDepth count={pile.cards.length} seed={pile.letter.charCodeAt(0)}>
                                            <Card
                                                card={topCard}
                                                selected={isSelected}
                                            />
                                        </PileDepth>
                                    </div>
                                </div>
                            );
                        })}
                        {/* Drop zone for new pile */}
                        <div
                            className={`flex flex-col items-center justify-center p-2 rounded-lg border-2 border-dashed min-h-[100px] min-w-[70px] transition-all cursor-pointer ${dragOverNew
                                    ? 'border-yellow-400 bg-yellow-500/20'
                                    : 'border-gray-600 hover:border-yellow-500 hover:bg-yellow-500/10'
                                }`}
                            onDrop={handleNewPileDrop}
                            onDragOver={handleDragOver}
                            onDragEnter={() => setDragOverNew(true)}
                            onDragLeave={() => setDragOverNew(false)}
                        >
                            <span className="text-gray-500 text-xs text-center">Drop 1<br />here</span>
                        </div>
                    </div>
                </>
            )}

            {/* Instructions */}
            <div className="text-xs text-gray-500 mt-2">
                {dutchPiles.length > 0
                    ? 'Drag card to a pile or press its letter key · Drag 1 anywhere here to start new pile'
                    : 'Drag a 1 card here to start a Dutch pile'
                }
            </div>
        </div>
    );
}
