'use client';

import { PileType, PlayerPosition, PlayerState } from '@/types/game';
import { useEffect, useRef, useState } from 'react';
import { Card, CardBack, PileDepth } from './Card';


interface PlayerAreaProps {
    player: PlayerState;
    position: PlayerPosition;
    isCurrentPlayer?: boolean;
    selectedSource?: { pile: string; index: number } | null;
    onSelectSource?: (pile: string, index: number) => void;
    typingArea?: React.ReactNode;
    hintedPiles?: Set<string>; // 'blitz', 'post-0', 'post-1', 'post-2', 'wood'
    onDragStart?: (pile: PileType, index: number) => void;
    onDropOnPost?: (targetIndex: number, sourcePile: PileType, sourceIndex: number) => void;
    onFlipToWood?: () => void; // Called when dragging from hand to wood pile
}

export function PlayerArea({
    player,
    position,
    isCurrentPlayer = false,
    selectedSource,
    onSelectSource,
    typingArea,
    hintedPiles,
    onDragStart,
    onDropOnPost,
    onFlipToWood,
}: PlayerAreaProps) {
    const isRotated = position === 'top';
    const isVertical = position === 'left' || position === 'right';

    // Get the top card of blitz pile
    const blitzTopCard = player.blitzPile.length > 0
        ? player.blitzPile[player.blitzPile.length - 1]
        : null;

    // Get top cards of post piles
    const postTopCards = player.postPiles.map(pile =>
        pile.length > 0 ? pile[pile.length - 1] : null
    );

    // Get visible wood pile cards (last 3)
    const woodPileVisible = player.woodPile.slice(-3);

    const isSelected = (pile: string, index: number) => {
        return selectedSource?.pile === pile && selectedSource?.index === index;
    };

    const isHinted = (pile: string, index: number = 0) => {
        if (!hintedPiles) return false;
        if (pile === 'post') return hintedPiles.has(`post-${index}`);
        return hintedPiles.has(pile);
    };

    const handleClick = (pile: string, index: number) => {
        if (isCurrentPlayer && onSelectSource) {
            onSelectSource(pile, index);
        }
    };

    const handleDragStart = (pile: PileType, index: number) => {
        if (isCurrentPlayer && onDragStart) {
            onDragStart(pile, index);
        }
    };

    const [dragOverPostIndex, setDragOverPostIndex] = useState<number | null>(null);

    const handlePostDrop = (e: React.DragEvent, targetIndex: number) => {
        e.preventDefault();
        setDragOverPostIndex(null);
        console.log('PlayerArea handlePostDrop called, targetIndex:', targetIndex);
        if (!isCurrentPlayer || !onDropOnPost) {
            console.log('Not current player or no handler', { isCurrentPlayer, hasHandler: !!onDropOnPost });
            return;
        }
        try {
            const rawData = e.dataTransfer.getData('text/plain');
            console.log('Raw post drop data:', rawData);
            const data = JSON.parse(rawData);
            console.log('Parsed post drop data:', data);
            onDropOnPost(targetIndex, data.pile, data.index);
        } catch (err) {
            console.error('Post drop error:', err);
        }
    };

    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
    };

    const [dragOverWood, setDragOverWood] = useState(false);

    const handleWoodDrop = (e: React.DragEvent) => {
        e.preventDefault();
        setDragOverWood(false);
        if (!isCurrentPlayer || !onFlipToWood) return;
        try {
            const rawData = e.dataTransfer.getData('text/plain');
            const data = JSON.parse(rawData);
            // Only accept drops from hand pile
            if (data.pile === 'hand') {
                onFlipToWood();
            }
        } catch (err) {
            console.error('Wood drop error:', err);
        }
    };

    // Track blitz pile changes for animation (opponents only)
    const [blitzAnimating, setBlitzAnimating] = useState(false);
    const prevBlitzCountRef = useRef(player.blitzPile.length);

    useEffect(() => {
        if (!isCurrentPlayer && player.blitzPile.length < prevBlitzCountRef.current) {
            // Card was removed from blitz pile - animate!
            const startTimeout = setTimeout(() => setBlitzAnimating(true), 0);
            const clearTimeout_ = setTimeout(() => setBlitzAnimating(false), 800);
            prevBlitzCountRef.current = player.blitzPile.length;
            return () => {
                clearTimeout(startTimeout);
                clearTimeout(clearTimeout_);
            };
        }
        prevBlitzCountRef.current = player.blitzPile.length;
    }, [player.blitzPile.length, isCurrentPlayer]);

    // Get visible wood pile cards for opponents (last 3)
    const opponentWoodVisible = player.woodPile.slice(-3);

    // For opponent areas (use CSS zoom for scaling)
    // TOP player: no rotation, just reverse element order so it appears mirrored
    // Cards are rotationally symmetrical so they don't need rotation
    if (!isCurrentPlayer) {
        const containerClass = isVertical
            ? 'flex flex-col items-center gap-2'
            : 'flex items-center gap-2';

        // Build elements in order, then reverse for top player
        const playerName = (
            <div key="name" className="text-sm font-bold text-gray-300">
                {player.name}
            </div>
        );

        const blitzPile = (
            <div key="blitz" className="relative">
                {/* Glow animation when card is removed from blitz */}
                {blitzAnimating && (
                    <div
                        className="absolute inset-0 -m-1 rounded-lg bg-green-400/50 pointer-events-none z-10"
                        style={{
                            animation: 'fadeOut 800ms ease-out forwards'
                        }}
                    />
                )}
                <div className="relative">
                    {/* Badge */}
                    <div className="absolute -top-1 -left-1 z-10 bg-red-600 text-white text-xs font-bold rounded-full w-5 h-5 flex items-center justify-center">
                        {player.blitzPile.length}
                    </div>
                    <PileDepth count={player.blitzPile.length} maxDepth={3} seed={player.name.charCodeAt(0)}>
                        {blitzTopCard ? (
                            <Card card={blitzTopCard} />
                        ) : (
                            <Card label="Empty" />
                        )}
                    </PileDepth>
                </div>
            </div>
        );

        const postPiles = (
            <div key="post" className={isVertical ? 'flex flex-col gap-1' : 'flex gap-1'}>
                {postTopCards.map((card, i) => (
                    <Card key={i} card={card || undefined} label={`P${i + 1}`} />
                ))}
            </div>
        );

        const woodPile = (
            <div key="wood" className="relative w-20 h-24">
                {opponentWoodVisible.length === 0 ? (
                    <div className="opacity-50">
                        <Card label="W" />
                    </div>
                ) : (
                    opponentWoodVisible.map((card, i) => (
                        <div
                            key={card.id}
                            className={`absolute ${i === opponentWoodVisible.length - 1 ? '' : 'opacity-60'}`}
                            style={{ left: `${i * 8}px`, top: `${i * 4}px` }}
                        >
                            <Card card={card} />
                        </div>
                    ))
                )}
            </div>
        );

        // For top player, reverse the order so wood is on left, name on right
        // This mirrors the appearance without needing rotation
        const elements = isRotated
            ? [woodPile, postPiles, blitzPile, playerName]
            : [playerName, blitzPile, postPiles, woodPile];

        return (
            <div
                className={`${containerClass} p-2 bg-gray-800/50 rounded-lg`}
                style={{ zoom: 0.75 }}
            >
                {elements}
            </div>
        );
    }

    // Main player area (bottom of screen)
    return (
        <div className="flex items-start gap-4 p-4 bg-gray-800/70 rounded-xl">
            {/* Blitz pile (with depth visualization) */}
            <div className="flex flex-col items-center">
                <span className="text-xs text-gray-400 mb-1">BLITZ (1)</span>
                <div className="relative">
                    {/* Badge */}
                    <div className="absolute -top-2 -right-2 z-10 bg-red-600 text-white text-sm font-bold rounded-full w-6 h-6 flex items-center justify-center">
                        {player.blitzPile.length}
                    </div>
                    <PileDepth count={player.blitzPile.length} seed={1}>
                        <Card
                            card={blitzTopCard || undefined}
                            selected={isSelected('blitz', 0)}
                            hinted={isHinted('blitz')}
                            onClick={() => handleClick('blitz', 0)}
                            label="Empty!"
                            draggable={!!blitzTopCard}
                            dragData={{ pile: 'blitz', index: 0 }}
                            onDragStart={() => handleDragStart('blitz', 0)}
                        />
                    </PileDepth>
                </div>
            </div>

            {/* Divider */}
            <div className="w-px h-32 bg-gray-600" />

            {/* Post piles - fan out vertically to show stacking */}
            <div className="flex gap-2 items-start">
                {player.postPiles.map((pile, i) => {
                    // Show up to 3 cards fanned out vertically
                    const visibleCards = pile.slice(-3);
                    return (
                        <div key={i} className="flex flex-col items-center">
                            <span className="text-xs text-gray-400 mb-1">POST ({i + 2})</span>
                            {/* Fixed height container for 3 fanned cards: base card (96px) + 2 offsets (40px) = 136px */}
                            <div
                                className={`relative h-36 w-16 transition-transform ${dragOverPostIndex === i ? 'scale-110 ring-2 ring-yellow-400 rounded-lg' : ''
                                    }`}
                                onDrop={(e) => handlePostDrop(e, i)}
                                onDragOver={handleDragOver}
                                onDragEnter={() => setDragOverPostIndex(i)}
                                onDragLeave={() => setDragOverPostIndex(null)}
                            >
                                {visibleCards.length === 0 ? (
                                    <div className="absolute top-0">
                                        <Card label="Empty" />
                                    </div>
                                ) : (
                                    visibleCards.map((card, j) => (
                                        <div
                                            key={card.id}
                                            className={`absolute ${j === visibleCards.length - 1 ? '' : 'opacity-70'}`}
                                            style={{ top: `${j * 20}px` }}
                                        >
                                            <Card
                                                card={card}
                                                selected={j === visibleCards.length - 1 && isSelected('post', i)}
                                                hinted={j === visibleCards.length - 1 && isHinted('post', i)}
                                                onClick={j === visibleCards.length - 1 ? () => handleClick('post', i) : undefined}
                                                draggable={j === visibleCards.length - 1}
                                                dragData={{ pile: 'post', index: i }}
                                                onDragStart={() => handleDragStart('post', i)}
                                            />
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Divider */}
            <div className="w-px h-32 bg-gray-600" />

            {/* Typing area - centered between post and wood */}
            {typingArea && (
                <>
                    <div className="flex flex-col items-center">
                        {typingArea}
                    </div>
                    <div className="w-px h-32 bg-gray-600" />
                </>
            )}

            {/* Wood pile (fanned) - fixed width container with 50% more spacing (24px) */}
            <div className="flex flex-col items-center">
                <span className="text-xs text-gray-400 mb-1">WOOD (0)</span>
                {/* Fixed width container for 3 fanned cards: base card (64px) + 2 offsets (48px) = 112px */}
                <div
                    className={`relative w-32 h-24 rounded-lg transition-colors ${dragOverWood ? 'bg-yellow-500/20 ring-2 ring-yellow-400' : ''
                        }`}
                    onDrop={handleWoodDrop}
                    onDragOver={handleDragOver}
                    onDragEnter={() => setDragOverWood(true)}
                    onDragLeave={() => setDragOverWood(false)}
                >
                    {woodPileVisible.length === 0 ? (
                        /* Empty placeholder - same position as first card would be */
                        <div className="absolute left-0">
                            <Card label="Empty" />
                        </div>
                    ) : (
                        woodPileVisible.map((card, i) => (
                            <div
                                key={card.id}
                                className={`absolute ${i === woodPileVisible.length - 1 ? '' : 'opacity-70'}`}
                                style={{ left: `${i * 24}px` }}
                            >
                                <Card
                                    card={card}
                                    selected={i === woodPileVisible.length - 1 && isSelected('wood', 0)}
                                    hinted={i === woodPileVisible.length - 1 && isHinted('wood')}
                                    onClick={i === woodPileVisible.length - 1 ? () => handleClick('wood', 0) : undefined}
                                    draggable={i === woodPileVisible.length - 1}
                                    dragData={{ pile: 'wood', index: 0 }}
                                    onDragStart={() => handleDragStart('wood', 0)}
                                />
                            </div>
                        ))
                    )}
                </div>
            </div>

            {/* Hand (face down) - draggable to wood pile */}
            <div className="flex flex-col items-center">
                <span className="text-xs text-gray-400 mb-1">HAND</span>
                <div className="relative">
                    {/* Badge */}
                    {player.hand.length > 0 && (
                        <div className="absolute -top-2 -right-2 z-10 bg-blue-600 text-white text-sm font-bold rounded-full w-6 h-6 flex items-center justify-center">
                            {player.hand.length}
                        </div>
                    )}
                    <PileDepth count={player.hand.length} seed={99}>
                        {player.hand.length > 0 ? (
                            <CardBack
                                draggable={isCurrentPlayer}
                                onDragStart={(e) => {
                                    e.dataTransfer.setData('text/plain', JSON.stringify({ pile: 'hand', index: 0 }));
                                    e.dataTransfer.effectAllowed = 'move';
                                }}
                            />
                        ) : (
                            <Card label="Empty" />
                        )}
                    </PileDepth>
                </div>
            </div>
        </div>
    );
}
