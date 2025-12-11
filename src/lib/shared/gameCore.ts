/**
 * Shared Game Core Logic
 * 
 * This module contains pure game logic functions that are shared between
 * the client (gameLogic.ts) and server (server.ts).
 * 
 * IMPORTANT: This module must:
 * - Have no dependencies on client-specific code (React, Next.js, etc.)
 * - Have no dependencies on server-specific code (socket.io, etc.)
 * - Use only relative imports or imports from types that both can resolve
 * - Be pure functions with no side effects
 */

import type { Card, CardColor, DeckSymbol, DutchPile, PlayerState } from '@/types/game';

// ==================== Constants ====================
// Duplicated here to avoid circular dependencies - these should match constants.ts
export const CARDS_TO_FLIP = 3;

// ==================== ID Generation ====================

export function generateId(): string {
    return Math.random().toString(36).substring(2, 15);
}

// ==================== Deck Creation ====================

export function getGenderFromColor(color: CardColor): 'boy' | 'girl' {
    return (color === 'red' || color === 'blue') ? 'boy' : 'girl';
}

export function createDeck(symbol: DeckSymbol): Card[] {
    const colors: CardColor[] = ['red', 'blue', 'yellow', 'green'];
    const cards: Card[] = [];

    for (const color of colors) {
        for (let num = 1; num <= 10; num++) {
            cards.push({
                id: `${symbol}-${color}-${num}-${generateId()}`,
                color,
                number: num,
                gender: getGenderFromColor(color),
                symbol,
            });
        }
    }

    return cards;
}

export function shuffleArray<T>(items: T[]): T[] {
    const shuffled = [...items];
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
}

// ==================== Card Retrieval ====================

export function getBlitzTopCard(player: PlayerState): Card | null {
    return player.blitzPile.length > 0
        ? player.blitzPile[player.blitzPile.length - 1]
        : null;
}

export function getPostTopCard(player: PlayerState, pileIndex: number): Card | null {
    const pile = player.postPiles[pileIndex];
    return pile && pile.length > 0 ? pile[pile.length - 1] : null;
}

export function getWoodTopCard(player: PlayerState): Card | null {
    return player.woodPile.length > 0
        ? player.woodPile[player.woodPile.length - 1]
        : null;
}

/**
 * Generic top card getter - useful when pile type is dynamic
 */
export function getTopCard(
    player: PlayerState,
    pile: 'blitz' | 'post' | 'wood',
    index: number
): Card | null {
    if (pile === 'blitz') return getBlitzTopCard(player);
    if (pile === 'wood') return getWoodTopCard(player);
    return getPostTopCard(player, index);
}

// ==================== Move Validation ====================

export function canPlayToDutchPile(card: Card, dutchPile: DutchPile): boolean {
    if (dutchPile.cards.length === 0) {
        return card.number === 1;
    }
    const topCard = dutchPile.cards[dutchPile.cards.length - 1];
    return card.color === topCard.color && card.number === topCard.number + 1;
}

export function canStartDutchPile(card: Card): boolean {
    return card.number === 1;
}

export function areOppositeGenders(color1: CardColor, color2: CardColor): boolean {
    return getGenderFromColor(color1) !== getGenderFromColor(color2);
}

export function canPlayToPostPile(card: Card, postPile: Card[]): boolean {
    if (postPile.length === 0) {
        return true; // Can play any card to empty post pile
    }
    const topCard = postPile[postPile.length - 1];
    return (
        card.number === topCard.number - 1 &&
        areOppositeGenders(card.color, topCard.color)
    );
}

// ==================== Flip to Wood Logic ====================

/**
 * Flip cards from hand to wood pile.
 * 
 * Array conventions:
 * - Hand: index 0 = TOP of deck (face down, what you grab first)
 * - Wood pile: index (length-1) = TOP of pile (face up, what's visible/playable)
 * 
 * When hand has < 3 cards:
 * 1. Pick up wood pile and turn face down (becomes bottom of new hand)
 * 2. Remaining hand cards stay on top
 * 3. Then flip 3 cards from top
 * 
 * @returns New hand and wood arrays, or null if nothing to flip
 */
export function computeFlipToWood(
    hand: Card[],
    woodPile: Card[],
    cardsToFlipCount: number = CARDS_TO_FLIP
): { newHand: Card[]; newWoodPile: Card[] } | null {
    let currentHand = [...hand];
    let currentWood = [...woodPile];

    // If hand has fewer than required cards, recycle wood pile first
    if (currentHand.length < cardsToFlipCount) {
        if (currentWood.length === 0 && currentHand.length === 0) {
            return null; // Nothing to flip
        }

        // Pick up wood pile and turn face down into hand.
        // Wood's bottom (index 0) stays at bottom; remaining hand cards are on top.
        // This simulates: pick up wood, flip it face-down, put remaining hand on top
        currentHand = [...currentHand, ...currentWood];
        currentWood = [];

        if (currentHand.length === 0) {
            return null;
        }
    }

    // Flip cards from TOP of hand (start of array)
    const flipCount = Math.min(cardsToFlipCount, currentHand.length);
    const flippedCards = currentHand.slice(0, flipCount);

    return {
        newHand: currentHand.slice(flipCount),
        newWoodPile: [...currentWood, ...flippedCards],
    };
}

// ==================== Scoring ====================

export interface RoundScoreResult {
    playerId: string;
    blitzPenalty: number;
    dutchPoints: number;
    totalRoundScore: number;
}

export function calculateRoundScoresCore(
    players: PlayerState[],
    dutchPiles: DutchPile[],
    blitzPenaltyPerCard: number = -2
): RoundScoreResult[] {
    // Count cards in Dutch piles by symbol
    const dutchCardCounts: Record<DeckSymbol, number> = {
        carriage: 0,
        bucket: 0,
        plow: 0,
        pump: 0,
    };

    for (const pile of dutchPiles) {
        for (const card of pile.cards) {
            dutchCardCounts[card.symbol]++;
        }
    }

    return players.map(player => {
        const blitzPenalty = player.blitzPile.length * blitzPenaltyPerCard;
        const dutchPoints = dutchCardCounts[player.symbol];

        return {
            playerId: player.id,
            blitzPenalty,
            dutchPoints,
            totalRoundScore: blitzPenalty + dutchPoints,
        };
    });
}

// ==================== Shuffle Hands ====================

/**
 * Shuffle all players' hand and wood pile cards together.
 * Used when everyone is stuck and can't make progress.
 */
export function shufflePlayerHands<T extends PlayerState>(players: T[]): T[] {
    return players.map(player => {
        const allHandCards = [...player.hand, ...player.woodPile];
        const shuffledCards = shuffleArray(allHandCards);

        return {
            ...player,
            hand: shuffledCards,
            woodPile: [],
        };
    });
}
