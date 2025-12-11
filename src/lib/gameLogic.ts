import {
    Card,
    CardColor,
    DeckSymbol,
    DutchPile,
    GameState,
    PlayerState,
    RoundScore,
    areOppositeGenders,
    getGenderFromColor,
} from '@/types/game';
import {
    BLITZ_PENALTY_PER_CARD,
    BLITZ_PILE_SIZE,
    CARDS_TO_FLIP,
    MAX_INITIAL_DEAL_SUM,
    POST_PILE_COUNT,
} from './constants';

// Generate a unique ID
export function generateId(): string {
    return Math.random().toString(36).substring(2, 15);
}

// Create a full deck of 40 cards for a player
export function createDeck(symbol: DeckSymbol): Card[] {
    const colors: CardColor[] = ['red', 'blue', 'yellow', 'green'];
    const cards: Card[] = [];

    for (const color of colors) {
        for (let number = 1; number <= 10; number++) {
            cards.push({
                id: generateId(),
                color,
                number,
                gender: getGenderFromColor(color),
                symbol,
            });
        }
    }

    return cards;
}

// Fisher-Yates shuffle - generic version
export function shuffleArray<T>(items: T[]): T[] {
    const shuffled = [...items];
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
}

// Convenience alias for card decks
export const shuffleDeck = shuffleArray<Card>;

// Check if the initial deal is valid (face-up cards sum <= MAX_INITIAL_DEAL_SUM)
export function isValidInitialDeal(blitzTop: Card, postCards: Card[]): boolean {
    const sum = blitzTop.number + postCards.reduce((acc, card) => acc + card.number, 0);
    return sum <= MAX_INITIAL_DEAL_SUM;
}

// Deal cards to a player, returns the player state
export function dealToPlayer(symbol: DeckSymbol, name: string, isHuman: boolean): PlayerState {
    let deck: Card[];
    let blitzPile: Card[];
    let postPiles: Card[][];
    let blitzTop: Card;
    let postCards: Card[];

    // Keep reshuffling until we get a valid deal
    do {
        deck = shuffleDeck(createDeck(symbol));

        // Blitz pile: BLITZ_PILE_SIZE cards (face down except top)
        blitzPile = deck.slice(0, BLITZ_PILE_SIZE);

        // Post piles: POST_PILE_COUNT cards face up
        postPiles = [];
        postCards = [];
        for (let i = 0; i < POST_PILE_COUNT; i++) {
            postPiles.push([deck[BLITZ_PILE_SIZE + i]]);
            postCards.push(deck[BLITZ_PILE_SIZE + i]);
        }

        blitzTop = blitzPile[blitzPile.length - 1];
    } while (!isValidInitialDeal(blitzTop, postCards));

    // Hand: remaining cards
    const hand = deck.slice(BLITZ_PILE_SIZE + POST_PILE_COUNT);

    return {
        id: generateId(),
        name,
        symbol,
        isHuman,
        isAI: !isHuman,
        blitzPile,
        postPiles,
        woodPile: [],
        hand,
        cardsPlayedToDutch: 0,
    };
}

// Initialize a new game
export function initializeGame(playerName: string = 'Player'): GameState {
    const symbols: DeckSymbol[] = ['carriage', 'bucket', 'plow', 'pump'];
    const aiNames = ['Alice', 'Bob', 'Charlie'];

    const players: PlayerState[] = [
        dealToPlayer(symbols[0], playerName, true),
        dealToPlayer(symbols[1], aiNames[0], false),
        dealToPlayer(symbols[2], aiNames[1], false),
        dealToPlayer(symbols[3], aiNames[2], false),
    ];

    return {
        id: generateId(),
        phase: 'playing',
        players,
        dutchPiles: [],
        noTypingMode: false,
        nextDutchLetter: 'a',
        currentInput: '',
        currentWord: null,
        inputMode: 'idle',
        selectedSource: null,
        currentRound: 1,
        scores: Object.fromEntries(players.map(p => [p.id, 0])),
        roundScores: [],
        roundWinner: null,
        actionHistory: [],
        aiDifficulty: {
            averageDelay: 2000,
            delayStdDev: 500,
        },
    };
}

// Get the top card of the blitz pile (face up)
export function getBlitzTopCard(player: PlayerState): Card | null {
    return player.blitzPile.length > 0
        ? player.blitzPile[player.blitzPile.length - 1]
        : null;
}

// Get the top card of a post pile
export function getPostTopCard(player: PlayerState, pileIndex: number): Card | null {
    const pile = player.postPiles[pileIndex];
    return pile && pile.length > 0 ? pile[pile.length - 1] : null;
}

// Get the top card of the wood pile
export function getWoodTopCard(player: PlayerState): Card | null {
    return player.woodPile.length > 0
        ? player.woodPile[player.woodPile.length - 1]
        : null;
}

// Check if a card can be played to a Dutch pile
export function canPlayToDutch(card: Card, dutchPile: DutchPile): boolean {
    if (dutchPile.cards.length === 0) {
        // Starting a new pile requires a 1
        return card.number === 1;
    }

    const topCard = dutchPile.cards[dutchPile.cards.length - 1];
    return card.color === topCard.color && card.number === topCard.number + 1;
}

// Check if a card can start a new Dutch pile
export function canStartDutchPile(card: Card): boolean {
    return card.number === 1;
}

// Check if a card can be played onto a post pile (descending, alternating gender)
export function canPlayToPost(card: Card, postPile: Card[]): boolean {
    if (postPile.length === 0) {
        // Can play any card to an empty post pile
        return true;
    }

    const topCard = postPile[postPile.length - 1];
    return (
        card.number === topCard.number - 1 &&
        areOppositeGenders(card.color, topCard.color)
    );
}

// Play a card to a Dutch pile
export function playToDutchPile(
    state: GameState,
    playerId: string,
    sourcePile: 'blitz' | 'post' | 'wood',
    sourceIndex: number,
    dutchPileIndex: number,
    isHuman: boolean = false
): GameState | null {
    const playerIndex = state.players.findIndex(p => p.id === playerId);
    if (playerIndex === -1) return null;

    const player = { ...state.players[playerIndex] };
    let card: Card | null = null;

    // Get the card from the source
    if (sourcePile === 'blitz') {
        card = getBlitzTopCard(player);
    } else if (sourcePile === 'post') {
        card = getPostTopCard(player, sourceIndex);
    } else if (sourcePile === 'wood') {
        card = getWoodTopCard(player);
    }

    if (!card) return null;

    // Check if it's starting a new pile or playing to existing
    const dutchPiles = [...state.dutchPiles];
    let nextDutchLetter = state.nextDutchLetter;

    if (dutchPileIndex === -1) {
        // Starting a new Dutch pile
        if (!canStartDutchPile(card)) return null;

        dutchPiles.push({
            id: generateId(),
            letter: nextDutchLetter,
            cards: [card],
            color: card.color,
            isComplete: false,
        });
        // Move to next letter, skipping 'i' (looks too much like lowercase L)
        nextDutchLetter = String.fromCharCode(nextDutchLetter.charCodeAt(0) + 1);
        if (nextDutchLetter === 'i') {
            nextDutchLetter = 'j';
        }
    } else {
        // Playing to existing pile
        const dutchPile = dutchPiles[dutchPileIndex];
        if (!canPlayToDutch(card, dutchPile)) return null;

        dutchPiles[dutchPileIndex] = {
            ...dutchPile,
            cards: [...dutchPile.cards, card],
            isComplete: card.number === 10,
        };
    }

    // Remove the card from source pile
    if (sourcePile === 'blitz') {
        player.blitzPile = player.blitzPile.slice(0, -1);
    } else if (sourcePile === 'post') {
        const newPostPiles = [...player.postPiles];
        newPostPiles[sourceIndex] = newPostPiles[sourceIndex].slice(0, -1);

        // If post pile is empty and blitz has cards, auto-fill immediately
        // Per rules: "If a player uses a card from the Post Piles, the empty space 
        // is filled with the top card of his Blitz Pile."
        if (newPostPiles[sourceIndex].length === 0 && player.blitzPile.length > 0) {
            const blitzTop = player.blitzPile[player.blitzPile.length - 1];
            newPostPiles[sourceIndex] = [blitzTop];
            player.blitzPile = player.blitzPile.slice(0, -1);
        }

        player.postPiles = newPostPiles;
    } else if (sourcePile === 'wood') {
        player.woodPile = player.woodPile.slice(0, -1);
    }

    player.cardsPlayedToDutch++;

    const newPlayers = [...state.players];
    newPlayers[playerIndex] = player;

    return {
        ...state,
        players: newPlayers,
        dutchPiles,
        nextDutchLetter,
    };
}

// Play a card to a post pile
export function playToPostPile(
    state: GameState,
    playerId: string,
    sourcePile: 'blitz' | 'wood',
    sourceIndex: number,
    targetPostIndex: number
): GameState | null {
    const playerIndex = state.players.findIndex(p => p.id === playerId);
    if (playerIndex === -1) return null;

    const player = { ...state.players[playerIndex] };
    let card: Card | null = null;

    // Get the card from the source
    if (sourcePile === 'blitz') {
        card = getBlitzTopCard(player);
    } else if (sourcePile === 'wood') {
        card = getWoodTopCard(player);
    }

    if (!card) return null;

    // Check if the play is valid
    const targetPile = player.postPiles[targetPostIndex];
    if (!canPlayToPost(card, targetPile)) return null;

    // Add card to target post pile
    const newPostPiles = [...player.postPiles];
    newPostPiles[targetPostIndex] = [...newPostPiles[targetPostIndex], card];

    // Remove the card from source pile
    if (sourcePile === 'blitz') {
        player.blitzPile = player.blitzPile.slice(0, -1);
    } else if (sourcePile === 'wood') {
        player.woodPile = player.woodPile.slice(0, -1);
    }

    player.postPiles = newPostPiles;

    const newPlayers = [...state.players];
    newPlayers[playerIndex] = player;

    return {
        ...state,
        players: newPlayers,
    };
}

// Move cards from one post pile to another (can move entire stack if bottom card can stack)
export function movePostToPost(
    state: GameState,
    playerId: string,
    sourcePostIndex: number,
    targetPostIndex: number,
    isHuman: boolean = false
): GameState | null {
    if (sourcePostIndex === targetPostIndex) return null;

    const playerIndex = state.players.findIndex(p => p.id === playerId);
    if (playerIndex === -1) return null;

    const player = { ...state.players[playerIndex] };
    const sourcePile = player.postPiles[sourcePostIndex];
    const targetPile = player.postPiles[targetPostIndex];

    if (!sourcePile || sourcePile.length === 0) return null;

    // Find how many cards from the source pile can be moved
    // We try to move the entire pile first, then progressively fewer cards
    let cardsToMove: Card[] | null = null;

    for (let i = 0; i < sourcePile.length; i++) {
        const bottomCardToMove = sourcePile[i];
        if (canPlayToPost(bottomCardToMove, targetPile)) {
            // Can move cards from index i to end
            cardsToMove = sourcePile.slice(i);
            break;
        }
    }

    if (!cardsToMove) return null;

    const newPostPiles = [...player.postPiles];

    // Remove moved cards from source
    newPostPiles[sourcePostIndex] = sourcePile.slice(0, sourcePile.length - cardsToMove.length);

    // Add to target
    newPostPiles[targetPostIndex] = [...targetPile, ...cardsToMove];

    // If source post pile is empty and blitz has cards, auto-fill immediately
    // Per rules: "If a player uses a card from the Post Piles, the empty space 
    // is filled with the top card of his Blitz Pile."
    if (newPostPiles[sourcePostIndex].length === 0 && player.blitzPile.length > 0) {
        const blitzTop = player.blitzPile[player.blitzPile.length - 1];
        newPostPiles[sourcePostIndex] = [blitzTop];
        player.blitzPile = player.blitzPile.slice(0, -1);
    }

    player.postPiles = newPostPiles;

    const newPlayers = [...state.players];
    newPlayers[playerIndex] = player;

    return {
        ...state,
        players: newPlayers,
    };
}

// Flip cards from hand to wood pile (3 at a time)
// Per rules: "Turning over cards other than in groups of threes is not permitted."
// When hand has < 3 cards: pick up wood pile (face down), put remaining hand cards on top,
// then continue flipping 3 at a time.
//
// Array conventions:
// - Hand: index 0 = TOP of deck (face down, what you grab first)
// - Wood pile: index (length-1) = TOP of pile (face up, what's visible/playable)
export function flipToWood(state: GameState, playerId: string): GameState | null {
    const playerIndex = state.players.findIndex(p => p.id === playerId);
    if (playerIndex === -1) return null;

    const player = { ...state.players[playerIndex] };

    // If hand has fewer than 3 cards, we need to recycle the wood pile first
    if (player.hand.length < CARDS_TO_FLIP) {
        if (player.woodPile.length === 0 && player.hand.length === 0) {
            return null; // Nothing to flip at all
        }

        // Pick up wood pile and turn it face down into hand.
        // Wood pile: bottom at index 0, top at end.
        // Hand: top at index 0, bottom at end.
        // When flipping wood pile over, wood's bottom (index 0) becomes hand's top (index 0).
        // Then remaining hand cards go ON TOP (prepended).
        // Per rules: "Without shuffling, he will turn them face down in his hand"
        player.hand = [...player.hand, ...player.woodPile];
        player.woodPile = [];

        // If still not enough cards to flip, nothing more to do
        if (player.hand.length === 0) {
            return null;
        }
    }

    // Flip cards from TOP of hand (start of array)
    // When you flip 3 face-down cards, the last one ends up face-up on top of wood pile
    const cardsToFlip = Math.min(CARDS_TO_FLIP, player.hand.length);
    const flippedCards = player.hand.slice(0, cardsToFlip);

    player.woodPile = [...player.woodPile, ...flippedCards];
    player.hand = player.hand.slice(cardsToFlip);

    const newPlayers = [...state.players];
    newPlayers[playerIndex] = player;

    return {
        ...state,
        players: newPlayers,
    };
}

// Check if a player has won the round (empty blitz pile)
// For human players, they must type "BLITZ" to win (handled separately in game store)
// This function only returns a winner for AI players
export function checkRoundWinner(state: GameState, humanTypedBlitz = false): string | null {
    for (const player of state.players) {
        if (player.blitzPile.length === 0) {
            // Human players must type BLITZ to actually win
            if (player.isHuman && !humanTypedBlitz) {
                continue; // Skip - human hasn't typed BLITZ yet
            }
            return player.id;
        }
    }
    return null;
}

// Minimal interface for calculating round scores
interface RoundScoreInput {
    players: PlayerState[];
    dutchPiles: DutchPile[];
}

// Calculate scores for the round
export function calculateRoundScores(state: RoundScoreInput): RoundScore[] {
    // Count cards in Dutch piles by symbol
    const dutchCardCounts: Record<DeckSymbol, number> = {
        carriage: 0,
        bucket: 0,
        plow: 0,
        pump: 0,
    };

    for (const pile of state.dutchPiles) {
        for (const card of pile.cards) {
            dutchCardCounts[card.symbol]++;
        }
    }

    return state.players.map(player => {
        const blitzPenalty = player.blitzPile.length * BLITZ_PENALTY_PER_CARD;
        const dutchPoints = dutchCardCounts[player.symbol];

        return {
            playerId: player.id,
            blitzPenalty,
            dutchPoints,
            totalRoundScore: blitzPenalty + dutchPoints,
        };
    });
}

// End the current round and update scores
export function endRound(state: GameState, winnerId: string): GameState {
    const roundScores = calculateRoundScores(state);

    const newScores = { ...state.scores };
    for (const score of roundScores) {
        newScores[score.playerId] = (newScores[score.playerId] || 0) + score.totalRoundScore;
    }

    const roundScoreMap: Record<string, number> = {};
    for (const score of roundScores) {
        roundScoreMap[score.playerId] = score.totalRoundScore;
    }

    return {
        ...state,
        phase: 'roundEnd',
        roundWinner: winnerId,
        scores: newScores,
        roundScores: [...state.roundScores, roundScoreMap],
    };
}

// Start a new round
export function startNewRound(state: GameState): GameState {
    const symbols: DeckSymbol[] = ['carriage', 'bucket', 'plow', 'pump'];

    const newPlayers = state.players.map((player, index) =>
        dealToPlayer(symbols[index], player.name, player.isHuman)
    );

    // Preserve player IDs for score tracking
    for (let i = 0; i < newPlayers.length; i++) {
        newPlayers[i].id = state.players[i].id;
    }

    return {
        ...state,
        phase: 'playing',
        players: newPlayers,
        dutchPiles: [],
        nextDutchLetter: 'a',
        currentInput: '',
        currentWord: null,
        inputMode: 'idle',
        selectedSource: null,
        currentRound: state.currentRound + 1,
        roundWinner: null,
        actionHistory: [],
    };
}

// Find which Dutch pile a card can be played to (returns index or -1 for new pile)
export function findValidDutchPile(card: Card, dutchPiles: DutchPile[]): number {
    // First check existing piles
    for (let i = 0; i < dutchPiles.length; i++) {
        if (canPlayToDutch(card, dutchPiles[i])) {
            return i;
        }
    }

    // If card is a 1, it can start a new pile
    if (card.number === 1) {
        return -1; // -1 indicates new pile
    }

    return -2; // -2 indicates no valid play
}

// Get all valid moves for a player (useful for AI)
export interface ValidMove {
    sourcePile: 'blitz' | 'post' | 'wood';
    sourceIndex: number;
    targetType: 'dutch' | 'post';
    targetIndex: number; // -1 for new dutch pile
    card: Card;
    priority: number; // Higher = better move
}

export function getValidMoves(state: GameState, playerId: string): ValidMove[] {
    const player = state.players.find(p => p.id === playerId);
    if (!player) return [];

    const moves: ValidMove[] = [];

    // Helper to add Dutch pile moves
    const checkDutchMoves = (card: Card, sourcePile: 'blitz' | 'post' | 'wood', sourceIndex: number) => {
        const dutchIndex = findValidDutchPile(card, state.dutchPiles);
        if (dutchIndex >= -1) {
            // Prioritize: blitz > post > wood, and completing piles
            let priority = sourcePile === 'blitz' ? 100 : sourcePile === 'post' ? 50 : 10;
            if (card.number === 10) priority += 20; // Completing a pile is good
            if (card.number === 1) priority += 10; // Starting a pile is good

            moves.push({
                sourcePile,
                sourceIndex,
                targetType: 'dutch',
                targetIndex: dutchIndex,
                card,
                priority,
            });
        }
    };

    // Check blitz pile
    const blitzCard = getBlitzTopCard(player);
    if (blitzCard) {
        checkDutchMoves(blitzCard, 'blitz', 0);

        // Check post pile moves from blitz
        for (let i = 0; i < player.postPiles.length; i++) {
            if (canPlayToPost(blitzCard, player.postPiles[i])) {
                moves.push({
                    sourcePile: 'blitz',
                    sourceIndex: 0,
                    targetType: 'post',
                    targetIndex: i,
                    card: blitzCard,
                    priority: 30, // Moving blitz to post is moderately good
                });
            }
        }
    }

    // Check post piles
    for (let i = 0; i < player.postPiles.length; i++) {
        const postCard = getPostTopCard(player, i);
        if (postCard) {
            checkDutchMoves(postCard, 'post', i);
        }
    }

    // Check wood pile
    const woodCard = getWoodTopCard(player);
    if (woodCard) {
        checkDutchMoves(woodCard, 'wood', 0);

        // Check post pile moves from wood
        for (let i = 0; i < player.postPiles.length; i++) {
            if (canPlayToPost(woodCard, player.postPiles[i])) {
                moves.push({
                    sourcePile: 'wood',
                    sourceIndex: 0,
                    targetType: 'post',
                    targetIndex: i,
                    card: woodCard,
                    priority: 5, // Moving wood to post is low priority
                });
            }
        }
    }

    // Sort by priority (highest first)
    moves.sort((a, b) => b.priority - a.priority);

    return moves;
}

// Shuffle all players' hand and wood pile cards (used when everyone is stuck)
export function shuffleAllHands(state: GameState): GameState {
    const newPlayers = state.players.map(player => {
        // Combine hand and wood pile, shuffle them, redistribute
        const allHandCards = [...player.hand, ...player.woodPile];
        const shuffledCards = shuffleDeck(allHandCards);

        return {
            ...player,
            hand: shuffledCards,
            woodPile: [],
        };
    });

    return {
        ...state,
        players: newPlayers,
    };
}
