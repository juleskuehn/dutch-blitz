'use client';

import { PlayerPosition, PlayerState } from '@/types/game';
import { Card, CardBack } from './Card';

interface PlayerAreaProps {
    player: PlayerState;
    position: PlayerPosition;
    isCurrentPlayer?: boolean;
    selectedSource?: { pile: string; index: number } | null;
    onSelectSource?: (pile: string, index: number) => void;
}

export function PlayerArea({
    player,
    position,
    isCurrentPlayer = false,
    selectedSource,
    onSelectSource,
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

    const handleClick = (pile: string, index: number) => {
        if (isCurrentPlayer && onSelectSource) {
            onSelectSource(pile, index);
        }
    };

    // For opponent areas (small cards, rotated if needed)
    if (!isCurrentPlayer) {
        const rotationClass = isRotated ? 'rotate-180' : '';
        const containerClass = isVertical
            ? 'flex flex-col items-center gap-2'
            : 'flex items-center gap-2';

        return (
            <div className={`${containerClass} ${rotationClass} p-2 bg-gray-800/50 rounded-lg`}>
                {/* Player name */}
                <div className={`text-xs font-bold text-gray-300 ${isRotated ? 'rotate-180' : ''}`}>
                    {player.name}
                </div>

                {/* Blitz pile with count */}
                <div className="relative">
                    {blitzTopCard ? (
                        <Card card={blitzTopCard} small />
                    ) : (
                        <Card small label="Empty" />
                    )}
                    <div className="absolute -bottom-1 -right-1 bg-red-600 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center font-bold">
                        {player.blitzPile.length}
                    </div>
                </div>

                {/* Post piles */}
                <div className={isVertical ? 'flex flex-col gap-1' : 'flex gap-1'}>
                    {postTopCards.map((card, i) => (
                        <Card key={i} card={card || undefined} small label={`P${i + 1}`} />
                    ))}
                </div>
            </div>
        );
    }

    // Main player area (bottom of screen)
    return (
        <div className="flex items-center gap-4 p-4 bg-gray-800/70 rounded-xl">
            {/* Blitz pile (with depth visualization) */}
            <div className="flex flex-col items-center">
                <span className="text-xs text-gray-400 mb-1">BLITZ (1)</span>
                <div className="relative">
                    {/* Stack depth indicators */}
                    {player.blitzPile.length > 1 && (
                        <>
                            <div className="absolute -bottom-1 -right-1 w-16 h-24 bg-gray-700 rounded-lg -z-10" />
                            {player.blitzPile.length > 3 && (
                                <div className="absolute -bottom-2 -right-2 w-16 h-24 bg-gray-600 rounded-lg -z-20" />
                            )}
                        </>
                    )}
                    <Card
                        card={blitzTopCard || undefined}
                        selected={isSelected('blitz', 0)}
                        onClick={() => handleClick('blitz', 0)}
                        label="Empty!"
                    />
                    <div className="absolute -top-2 -right-2 bg-red-600 text-white text-sm rounded-full w-6 h-6 flex items-center justify-center font-bold">
                        {player.blitzPile.length}
                    </div>
                </div>
            </div>

            {/* Divider */}
            <div className="w-px h-24 bg-gray-600" />

            {/* Post piles */}
            <div className="flex gap-2">
                {postTopCards.map((card, i) => (
                    <div key={i} className="flex flex-col items-center">
                        <span className="text-xs text-gray-400 mb-1">POST ({i + 2})</span>
                        <div className="relative">
                            {/* Stack depth for post piles */}
                            {player.postPiles[i].length > 1 && (
                                <div className="absolute -bottom-1 -right-1 w-16 h-24 bg-gray-700 rounded-lg -z-10" />
                            )}
                            <Card
                                card={card || undefined}
                                selected={isSelected('post', i)}
                                onClick={() => handleClick('post', i)}
                                label="Empty"
                            />
                            {player.postPiles[i].length > 1 && (
                                <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 text-xs text-gray-400">
                                    +{player.postPiles[i].length - 1}
                                </div>
                            )}
                        </div>
                    </div>
                ))}
            </div>

            {/* Divider */}
            <div className="w-px h-24 bg-gray-600" />

            {/* Wood pile (fanned) */}
            <div className="flex flex-col items-center">
                <span className="text-xs text-gray-400 mb-1">WOOD (0)</span>
                <div className="flex -space-x-10">
                    {woodPileVisible.length === 0 ? (
                        <Card label="Empty" />
                    ) : (
                        woodPileVisible.map((card, i) => (
                            <div
                                key={card.id}
                                className={i === woodPileVisible.length - 1 ? '' : 'opacity-70'}
                                style={{ transform: `translateX(${i * 8}px)` }}
                            >
                                <Card
                                    card={card}
                                    selected={i === woodPileVisible.length - 1 && isSelected('wood', 0)}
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
                <div className="relative">
                    {player.hand.length > 0 ? (
                        <>
                            <CardBack />
                            <div className="absolute -top-2 -right-2 bg-blue-600 text-white text-sm rounded-full w-6 h-6 flex items-center justify-center font-bold">
                                {player.hand.length}
                            </div>
                        </>
                    ) : (
                        <Card label="Empty" />
                    )}
                </div>
            </div>
        </div>
    );
}
