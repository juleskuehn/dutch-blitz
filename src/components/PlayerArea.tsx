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
    isMobile?: boolean;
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
    isMobile = false,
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

    // Get the top card of wood pile (only top card visible per rules)
    const woodTopCard = player.woodPile.length > 0
        ? player.woodPile[player.woodPile.length - 1]
        : null;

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
        if (!isCurrentPlayer || !onDropOnPost) return;
        try {
            const rawData = e.dataTransfer.getData('text/plain');
            const data = JSON.parse(rawData);
            onDropOnPost(targetIndex, data.pile, data.index);
        } catch {
            // Invalid drop data - silently ignore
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
        } catch {
            // Invalid drop data - silently ignore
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

        // Get the top card of opponent's wood pile
        const opponentWoodTopCard = player.woodPile.length > 0
            ? player.woodPile[player.woodPile.length - 1]
            : null;

        const woodPile = (
            <div key="wood" className="relative">
                <PileDepth count={player.woodPile.length} maxDepth={3} seed={player.name.charCodeAt(0) + 42}>
                    {opponentWoodTopCard ? (
                        <Card card={opponentWoodTopCard} />
                    ) : (
                        <div className="opacity-50">
                            <Card label="W" />
                        </div>
                    )}
                </PileDepth>
            </div>
        );

        // Layout order per rules: Post piles (LEFT) - Blitz pile - Wood pile (RIGHT)
        // For top player, reverse the order so it appears mirrored from their perspective
        const elements = isRotated
            ? [woodPile, blitzPile, postPiles, playerName]
            : [playerName, postPiles, blitzPile, woodPile];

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
    // Layout order per rules: Post piles (LEFT) - Blitz pile - Wood pile - Hand (RIGHT)
    return (
        <div
            className={`flex items-start ${isMobile ? 'gap-2 px-2 pt-3 justify-start w-full' : 'gap-4 p-4 bg-gray-800/70 rounded-xl'}`}
        >
            {/* Post piles - fan out vertically to show stacking */}
            <div className={`flex ${isMobile ? 'gap-1' : 'gap-2'} items-start`}>
                {player.postPiles.map((pile, i) => {
                    // Show up to 3 cards fanned out vertically
                    const visibleCards = pile.slice(-3);
                    const keyLabels = ['A', 'S', 'D'];
                    return (
                        <div key={i} className="flex flex-col items-center">
                            {!isMobile && <span className="text-xs text-gray-400 mb-1">POST ({keyLabels[i]})</span>}
                            {/* Fixed height container for 3 fanned cards: desktop (96px + 40px = 136px), mobile (64px + 40px = 104px) */}
                            <div
                                className={`relative ${isMobile ? 'h-[104px] w-12' : 'h-36 w-16'} transition-transform ${dragOverPostIndex === i ? 'scale-110 ring-2 ring-yellow-400 rounded-lg' : ''
                                    }`}
                                onDrop={(e) => handlePostDrop(e, i)}
                                onDragOver={handleDragOver}
                                onDragEnter={() => setDragOverPostIndex(i)}
                                onDragLeave={() => setDragOverPostIndex(null)}
                                data-pile-type="post"
                                data-pile-index={i}
                            >
                                {visibleCards.length === 0 ? (
                                    <div className="absolute top-0">
                                        <Card label="Empty" small={isMobile} />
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
                                                small={isMobile}
                                            />
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Mobile Blitz - immediately right of posts */}
            {isMobile && (
                <div className="flex flex-col items-center">
                    <div className="relative">
                        <div className="absolute -top-2 -right-2 z-10 bg-red-600 text-white text-sm font-bold rounded-full w-6 h-6 flex items-center justify-center">
                            {player.blitzPile.length}
                        </div>
                        <PileDepth count={player.blitzPile.length} seed={1} small={true} clean={true}>
                            <Card
                                card={blitzTopCard || undefined}
                                selected={isSelected('blitz', 0)}
                                hinted={isHinted('blitz')}
                                onClick={() => handleClick('blitz', 0)}
                                label="Empty!"
                                draggable={!!blitzTopCard}
                                dragData={{ pile: 'blitz', index: 0 }}
                                onDragStart={() => handleDragStart('blitz', 0)}
                                small={true}
                            />
                        </PileDepth>
                    </div>
                </div>
            )}

            {/* Blitz pile (with depth visualization) - immediately right of post piles */}
            {!isMobile && (
                <div className="flex flex-col items-center">
                    <span className="text-xs text-gray-400 mb-1">BLITZ (F)</span>
                    <div className="relative">
                        {/* Badge */}
                        <div className="absolute -top-2 -right-2 z-10 bg-red-600 text-white text-sm font-bold rounded-full w-6 h-6 flex items-center justify-center">
                            {player.blitzPile.length}
                        </div>
                        <PileDepth count={player.blitzPile.length} seed={1} small={false} clean={false}>
                            <Card
                                card={blitzTopCard || undefined}
                                selected={isSelected('blitz', 0)}
                                hinted={isHinted('blitz')}
                                onClick={() => handleClick('blitz', 0)}
                                label="Empty!"
                                draggable={!!blitzTopCard}
                                dragData={{ pile: 'blitz', index: 0 }}
                                onDragStart={() => handleDragStart('blitz', 0)}
                                small={false}
                            />
                        </PileDepth>
                    </div>
                </div>
            )}

            {/* Typing area - centered between blitz and wood */}
            {!isMobile && typingArea && (
                <>
                    <div className="flex flex-col items-center">
                        {typingArea}
                    </div>
                </>
            )}

            {/* Wood pile: right-aligned on mobile */}
            {isMobile ? (
                <div className="flex flex-col items-center ml-auto">
                    <div
                        className={`relative rounded-lg transition-colors ${dragOverWood ? 'bg-yellow-500/20 ring-2 ring-yellow-400' : ''}`}
                        onDrop={handleWoodDrop}
                        onDragOver={handleDragOver}
                        onDragEnter={() => setDragOverWood(true)}
                        onDragLeave={() => setDragOverWood(false)}
                        data-pile-type="wood"
                        onClick={onFlipToWood ? onFlipToWood : undefined}
                    >
                        <PileDepth count={player.woodPile.length} seed={42} small={true}>
                            {woodTopCard ? (
                                <Card
                                    card={woodTopCard}
                                    selected={isSelected('wood', 0)}
                                    hinted={isHinted('wood')}
                                    onClick={onFlipToWood ? (e) => { e.stopPropagation(); onFlipToWood(); } : () => handleClick('wood', 0)}
                                    draggable={true}
                                    dragData={{ pile: 'wood', index: 0 }}
                                    onDragStart={() => handleDragStart('wood', 0)}
                                    small={true}
                                />
                            ) : (
                                <Card
                                    label="FLIP HAND"
                                    small={true}
                                    onClick={onFlipToWood ? (e) => { e.stopPropagation(); onFlipToWood(); } : undefined}
                                />
                            )}
                        </PileDepth>
                    </div>
                </div>
            ) : (
                <>
                    {/* Wood pile (stack) - only top card visible per rules */}
                    <div className="flex flex-col items-center">
                        {!isMobile && <span className="text-xs text-gray-400 mb-1">WOOD (J)</span>}
                        <div
                            className={`relative rounded-lg transition-colors ${dragOverWood ? 'bg-yellow-500/20 ring-2 ring-yellow-400' : ''
                                }`}
                            onDrop={handleWoodDrop}
                            onDragOver={handleDragOver}
                            onDragEnter={() => setDragOverWood(true)}
                            onDragLeave={() => setDragOverWood(false)}
                            data-pile-type="wood"
                        >
                            <PileDepth count={player.woodPile.length} seed={42} small={isMobile}>
                                {woodTopCard ? (
                                    <Card
                                        card={woodTopCard}
                                        selected={isSelected('wood', 0)}
                                        hinted={isHinted('wood')}
                                        onClick={() => handleClick('wood', 0)}
                                        draggable={true}
                                        dragData={{ pile: 'wood', index: 0 }}
                                        onDragStart={() => handleDragStart('wood', 0)}
                                        small={isMobile}
                                    />
                                ) : (
                                    <Card label="FLIP HAND" small={isMobile} />
                                )}
                            </PileDepth>
                        </div>
                    </div>
                </>
            )}

            {/* Hand (face down) - draggable to wood pile, clickable to flip */}
            {!isMobile && (
                <div className="flex flex-col items-center">
                    <span className="text-xs text-gray-400 mb-1">HAND (H)</span>
                    <div
                        className="relative cursor-pointer"
                        onClick={isCurrentPlayer && onFlipToWood ? onFlipToWood : undefined}
                    >
                        {/* Badge */}
                        {player.hand.length > 0 && (
                            <div className="absolute -top-2 -right-2 z-10 bg-blue-600 text-white text-sm font-bold rounded-full w-6 h-6 flex items-center justify-center">
                                {player.hand.length}
                            </div>
                        )}
                        <PileDepth count={player.hand.length} seed={99} small={isMobile}>
                            {player.hand.length > 0 ? (
                                <CardBack
                                    draggable={isCurrentPlayer}
                                    onDragStart={(e) => {
                                        e.dataTransfer.setData('text/plain', JSON.stringify({ pile: 'hand', index: 0 }));
                                        e.dataTransfer.effectAllowed = 'move';
                                    }}
                                    small={isMobile}
                                />
                            ) : (
                                <Card label="Empty" small={isMobile} />
                            )}
                        </PileDepth>
                    </div>
                </div>
            )}
        </div>
    );
}
