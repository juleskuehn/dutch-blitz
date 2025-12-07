'use client';

import { PlayerPosition, PlayerState } from '@/types/game';
import { useEffect, useRef, useState } from 'react';
import { Card, CardBack, MessyStackedPile } from './Card';


interface PlayerAreaProps {
    player: PlayerState;
    position: PlayerPosition;
    isCurrentPlayer?: boolean;
    selectedSource?: { pile: string; index: number } | null;
    onSelectSource?: (pile: string, index: number) => void;
    typingArea?: React.ReactNode;
    hintedPiles?: Set<string>; // 'blitz', 'post-0', 'post-1', 'post-2', 'wood'
}

export function PlayerArea({
    player,
    position,
    isCurrentPlayer = false,
    selectedSource,
    onSelectSource,
    typingArea,
    hintedPiles,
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

    // For opponent areas (use CSS zoom for scaling, fix badge rotation)
    if (!isCurrentPlayer) {
        const rotationClass = isRotated ? 'rotate-180' : '';
        const containerClass = isVertical
            ? 'flex flex-col items-center gap-2'
            : 'flex items-center gap-2';

        return (
            <div
                className={`${containerClass} ${rotationClass} p-2 bg-gray-800/50 rounded-lg`}
                style={{ zoom: 0.75 }}
            >
                {/* Player name */}
                <div className={`text-sm font-bold text-gray-300 ${isRotated ? 'rotate-180' : ''}`}>
                    {player.name}
                </div>

                {/* Blitz pile with count, depth, and animation */}
                <div className="relative">
                    {/* Glow animation when card is removed from blitz */}
                    {blitzAnimating && (
                        <div
                            className="absolute inset-0 -m-1 rounded-lg bg-green-400/50 pointer-events-none z-10"
                            style={{
                                animation: 'fadeOut 800ms ease-out forwards'
                            }}
                        />
                    )}
                    <MessyStackedPile
                        count={player.blitzPile.length}
                        seed={player.id.charCodeAt(0)}
                        badge={{ value: player.blitzPile.length, color: 'red', position: 'top-left', counterRotate: isRotated }}
                    >
                        {blitzTopCard ? (
                            <Card card={blitzTopCard} />
                        ) : (
                            <Card label="Empty" />
                        )}
                    </MessyStackedPile>
                </div>

                {/* Post piles */}
                <div className={isVertical ? 'flex flex-col gap-1' : 'flex gap-1'}>
                    {postTopCards.map((card, i) => (
                        <Card key={i} card={card || undefined} label={`P${i + 1}`} />
                    ))}
                </div>

                {/* Wood pile - fanned display */}
                <div className="relative w-16 h-16">
                    {opponentWoodVisible.length === 0 ? (
                        <div className="absolute left-0 top-0 opacity-50">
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
            </div>
        );
    }

    // Main player area (bottom of screen)
    return (
        <div className="flex items-start gap-4 p-4 bg-gray-800/70 rounded-xl">
            {/* Blitz pile (with depth visualization) */}
            <div className="flex flex-col items-center">
                <span className="text-xs text-gray-400 mb-1">BLITZ (1)</span>
                <MessyStackedPile
                    count={player.blitzPile.length}
                    seed={1}
                    badge={{ value: player.blitzPile.length, color: 'red' }}
                >
                    <Card
                        card={blitzTopCard || undefined}
                        selected={isSelected('blitz', 0)}
                        hinted={isHinted('blitz')}
                        onClick={() => handleClick('blitz', 0)}
                        label="Empty!"
                    />
                </MessyStackedPile>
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
                            <div className="relative h-36 w-16">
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
                <div className="relative w-32 h-24">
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
                                />
                            </div>
                        ))
                    )}
                </div>
            </div>

            {/* Hand (face down) */}
            <div className="flex flex-col items-center">
                <span className="text-xs text-gray-400 mb-1">HAND</span>
                <MessyStackedPile
                    count={player.hand.length}
                    seed={99}
                    badge={player.hand.length > 0 ? { value: player.hand.length, color: 'blue' } : undefined}
                >
                    {player.hand.length > 0 ? (
                        <CardBack />
                    ) : (
                        <Card label="Empty" />
                    )}
                </MessyStackedPile>
            </div>
        </div>
    );
}
