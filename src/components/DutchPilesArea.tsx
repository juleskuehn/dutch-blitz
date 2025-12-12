
'use client';

import { DUTCH_PILE_COLUMNS, MAX_DUTCH_PILES } from '@/lib/constants';
import { DutchPile as DutchPileType, PileType } from '@/types/game';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Card, PileDepth } from './Card';

interface DutchPilesAreaProps {
    dutchPiles: DutchPileType[];
    onSelectPile?: (index: number) => void;
    selectedTarget?: number | null;
    onDropOnDutch?: (targetIndex: number, sourcePile: PileType, sourceIndex: number) => void;
    isMobile?: boolean;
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

// Generate stable position labels with QWERTY keyboard mapping
// Top row (positions 0-7): 1,2,3,4,7,8,9,0
// Bottom row (positions 8-15): Q,W,E,R,U,I,O,P
const POSITION_LABELS = [
    '1', '2', '3', '4', '7', '8', '9', '0',  // Top row
    'Q', 'W', 'E', 'R', 'U', 'I', 'O', 'P',  // Bottom row
];

export function DutchPilesArea({
    dutchPiles,
    onSelectPile,
    selectedTarget,
    onDropOnDutch,
    isMobile = false,
}: DutchPilesAreaProps) {
    const poofingPiles = usePoofAnimation(dutchPiles);
    const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

    // Mobile: scale the entire grid to fit whatever space it's given.
    const fitContainerRef = useRef<HTMLDivElement>(null);
    const fitContentRef = useRef<HTMLDivElement>(null);
    const [mobileScale, setMobileScale] = useState(1);

    useEffect(() => {
        if (!isMobile) return;
        const container = fitContainerRef.current;
        const content = fitContentRef.current;
        if (!container || !content) return;

        const computeScale = () => {
            const availableW = container.clientWidth;
            const availableH = container.clientHeight;
            // Use scroll sizes so the measurement is not affected by CSS transforms.
            const contentW = content.scrollWidth;
            const contentH = content.scrollHeight;

            if (!availableW || !availableH || !contentW || !contentH) return;
            // Allow scaling up to fill space (mobile often has extra room), but cap it
            // to avoid overly large cards on tablets / landscape.
            const maxScale = 1.5;
            const nextScale = Math.min(availableW / contentW, availableH / contentH, maxScale);
            setMobileScale(prev => (Math.abs(prev - nextScale) < 0.01 ? prev : nextScale));
        };

        computeScale();
        const ro = new ResizeObserver(() => computeScale());
        ro.observe(container);
        ro.observe(content);

        window.addEventListener('orientationchange', computeScale);
        return () => {
            window.removeEventListener('orientationchange', computeScale);
            ro.disconnect();
        };
    }, [isMobile]);

    // Create a map of position -> pile for quick lookup
    const pilesByPosition = useMemo(() => {
        const map = new Map<number, DutchPileType>();
        dutchPiles.forEach(pile => {
            // Find position by letter
            const position = pile.letter.charCodeAt(0) - 'a'.charCodeAt(0);
            if (position >= 0 && position < MAX_DUTCH_PILES) {
                map.set(position, pile);
            }
        });
        return map;
    }, [dutchPiles]);

    const handleDrop = (e: React.DragEvent, positionIndex: number) => {
        e.preventDefault();
        e.stopPropagation();
        setDragOverIndex(null);
        if (!onDropOnDutch) return;
        try {
            const rawData = e.dataTransfer.getData('text/plain');
            const data = JSON.parse(rawData);

            // Check if there's an existing pile at this position
            const existingPile = pilesByPosition.get(positionIndex);
            if (existingPile) {
                // Find the actual index of this pile in dutchPiles array
                const pileIndex = dutchPiles.findIndex(p => p.id === existingPile.id);
                onDropOnDutch(pileIndex, data.pile, data.index);
            } else {
                // No pile here - this is starting a new pile at this position
                // Use negative index to indicate new pile at specific position
                // -1 = position 0, -2 = position 1, etc.
                onDropOnDutch(-(positionIndex + 1), data.pile, data.index);
            }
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

    const desktopGridStyle = {
        gridTemplateColumns: `repeat(${DUTCH_PILE_COLUMNS}, minmax(0, 1fr))`,
    } as const;

    // These sizes should match the sizing logic in `PileDepth` for `small=true`.
    // PileDepth uses a fixed layout box: card(48x64) + maxDepthOffset(10) + messyPadding(16) = 74x90.
    const mobileEmptySlotSize = { width: 74, height: 90 } as const;

    const grid = (
        <div
            ref={fitContentRef}
            className={`grid ${isMobile ? 'gap-0.5 grid-cols-4' : 'gap-1'}`}
            style={!isMobile ? desktopGridStyle : undefined}
        >
            {Array.from({ length: MAX_DUTCH_PILES }).map((_, positionIndex) => {
                const pile = pilesByPosition.get(positionIndex);
                const keyLabel = POSITION_LABELS[positionIndex];
                const isSelected = pile ? selectedTarget === dutchPiles.findIndex(p => p.id === pile.id) : false;
                const isComplete = pile?.isComplete ?? false;
                const isPoofing = pile ? poofingPiles.has(pile.id) : false;
                const isDragOver = dragOverIndex === positionIndex;

                if (pile) {
                    // Render existing pile
                    const topCard = pile.cards[pile.cards.length - 1];
                    return (
                        <div
                            key={positionIndex}
                            className={`flex flex-col items-center p-1 rounded-lg ${isComplete ? 'opacity-50' : ''} ${isDragOver ? 'scale-105 bg-yellow-500/30 ring-2 ring-yellow-400' : 'hover:bg-gray-700/30'
                                } transition-all cursor-pointer relative`}
                            onClick={() => {
                                const pileIndex = dutchPiles.findIndex(p => p.id === pile.id);
                                onSelectPile?.(pileIndex);
                            }}
                            onDrop={(e) => handleDrop(e, positionIndex)}
                            onDragOver={handleDragOver}
                            onDragEnter={() => handlePileDragEnter(positionIndex)}
                            onDragLeave={handlePileDragLeave}
                            data-pile-type="dutch"
                            data-pile-index={dutchPiles.findIndex(p => p.id === pile.id)}
                            data-position-index={positionIndex}
                        >
                            {/* Key label */}
                            {!isMobile && (
                                <span
                                    className={`text-xs font-bold mb-0.5 ${isSelected ? 'text-yellow-400' : 'text-gray-400'
                                        }`}
                                >
                                    [{keyLabel}]
                                </span>
                            )}

                            {/* Card stack visualization */}
                            <div className="relative flex items-center justify-center">
                                {isPoofing && (
                                    <div
                                        className="absolute inset-0 -m-1 rounded-lg bg-yellow-400/40 pointer-events-none z-10"
                                        style={{
                                            animation: 'fadeOut 800ms ease-out forwards'
                                        }}
                                    />
                                )}
                                <PileDepth count={pile.cards.length} seed={positionIndex} small={isMobile}>
                                    <Card
                                        card={topCard}
                                        selected={isSelected}
                                        small={isMobile}
                                    />
                                </PileDepth>
                            </div>
                        </div>
                    );
                } else {
                    // Render empty slot - use same dimensions as PileDepth for consistency
                    // PileDepth uses: width = 64 + maxDepth*2 + 8*2 = 64 + 10 + 16 = 90
                    //                 height = 96 + 10 + 16 = 122
                    return (
                        <div
                            key={positionIndex}
                            className={`flex flex-col items-center p-1 rounded-lg transition-all ${isDragOver
                                ? 'bg-yellow-500/20 scale-105'
                                : 'hover:bg-gray-700/20'
                                }`}
                            onDrop={(e) => handleDrop(e, positionIndex)}
                            onDragOver={handleDragOver}
                            onDragEnter={() => handlePileDragEnter(positionIndex)}
                            onDragLeave={handlePileDragLeave}
                            data-pile-type="dutch"
                            data-pile-index={-(positionIndex + 1)} // Special encoding for new pile
                            data-position-index={positionIndex}
                        >
                            {/* Key label */}
                            {!isMobile && (
                                <span className="text-xs font-bold mb-0.5 text-gray-500">
                                    [{keyLabel}]
                                </span>
                            )}

                            {/* Empty slot placeholder - same size as PileDepth */}
                            <div
                                className={`relative flex items-center justify-center rounded-lg border-2 border-dashed transition-colors ${isDragOver ? 'border-yellow-400 bg-yellow-500/10' : 'border-gray-600/50'
                                    }`}
                                style={isMobile ? mobileEmptySlotSize : { width: 90, height: 122 }}
                            >
                                <span className={`text-2xl ${isDragOver ? 'text-yellow-400' : 'text-gray-600'}`}>
                                    {isDragOver ? '1' : '·'}
                                </span>
                            </div>
                        </div>
                    );
                }
            })}
        </div>
    );

    return (
        <div className={`flex flex-col items-center gap-2 ${isMobile ? 'p-0 w-full h-full' : 'p-4'}`}>
            {/* Grid - 4x4 on mobile, 2x8 on desktop */}
            {isMobile ? (
                <div ref={fitContainerRef} className="w-full h-full min-h-0 flex items-center justify-center overflow-hidden">
                    <div
                        style={{
                            transform: `scale(${mobileScale})`,
                            transformOrigin: 'center center',
                            willChange: 'transform',
                        }}
                    >
                        {grid}
                    </div>
                </div>
            ) : (
                grid
            )}

            {/* Instructions */}
            {!isMobile && (
                <div className="text-xs text-gray-500 mt-1">
                    Select source (F=Blitz, J=Wood, ASD=Posts) then target · ENTER auto-places 1s
                </div>
            )}
        </div>
    );
}
