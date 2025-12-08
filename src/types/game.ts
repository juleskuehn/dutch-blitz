// Card colors - Boy cards are red and blue, Girl cards are yellow and green
export type CardColor = 'red' | 'blue' | 'yellow' | 'green';
export type CardGender = 'boy' | 'girl';

// Each player has a unique symbol on their deck
export type DeckSymbol = 'carriage' | 'bucket' | 'plow' | 'pump';

export interface Card {
    id: string;
    color: CardColor;
    number: number; // 1-10
    gender: CardGender;
    symbol: DeckSymbol;
}

// The different pile types in the game
export type PileType = 'blitz' | 'post' | 'wood' | 'hand' | 'dutch';

export interface Pile {
    type: PileType;
    cards: Card[];
}

// Player state includes all their piles
export interface PlayerState {
    id: string;
    name: string;
    symbol: DeckSymbol;
    isHuman: boolean;
    isAI: boolean;

    // Player's piles
    blitzPile: Card[];      // 10 cards initially, goal is to empty this
    postPiles: Card[][];    // 3 piles, can stack descending alternating gender
    woodPile: Card[];       // Cards flipped from hand
    hand: Card[];           // Remaining cards to flip through

    // For scoring
    cardsPlayedToDutch: number;
}

// Dutch pile in the center - shared by all players
export interface DutchPile {
    id: string;
    letter: string;         // a-z assignment
    cards: Card[];          // Always ascending 1-10, same color
    color: CardColor | null;
    isComplete: boolean;    // True when reaches 10
}

// Game phases
export type GamePhase = 'setup' | 'playing' | 'paused' | 'roundEnd' | 'gameEnd';

// Input mode for the human player
export type InputMode = 'idle' | 'typing' | 'selectingSource' | 'selectingTarget';

// Action types for game events (useful for sounds and animations)
export type ActionType =
    | 'flipToWood'
    | 'playToDutch'
    | 'playToPost'
    | 'startDutchPile'
    | 'completeDutchPile'
    | 'blitz'
    | 'invalidMove'
    | 'cardSelect';

export interface GameAction {
    type: ActionType;
    playerId: string;
    card?: Card;
    sourcePile?: PileType;
    sourceIndex?: number;
    targetPile?: PileType;
    targetIndex?: number;
    timestamp: number;
}

// Main game state
export interface GameState {
    id: string;
    phase: GamePhase;
    players: PlayerState[];
    dutchPiles: DutchPile[];
    noTypingMode: boolean;
    nextDutchLetter: string;

    // Human player input state
    currentInput: string;
    currentWord: string | null;
    inputMode: InputMode;
    selectedSource: { pile: PileType; index: number } | null;

    // Round/game tracking
    currentRound: number;
    scores: Record<string, number>;  // playerId -> total score
    roundScores: Record<string, number>[];  // History of round scores

    // Winner of current round (if any)
    roundWinner: string | null;

    // Action history for replay/undo potential
    actionHistory: GameAction[];

    // AI configuration
    aiDifficulty: {
        averageDelay: number;  // milliseconds
        delayStdDev: number;   // standard deviation for normal distribution
    };
}

// Score calculation for a round
export interface RoundScore {
    playerId: string;
    blitzPenalty: number;     // -2 per card remaining in blitz
    dutchPoints: number;      // +1 per card played to dutch piles
    totalRoundScore: number;
}

// For the word typing mechanic
export interface WordChallenge {
    word: string;
    startTime: number;
    completed: boolean;
}

// Sound effect types
export type SoundType =
    | 'flip'
    | 'cardPlay'
    | 'invalidMove'
    | 'collision'
    | 'pileComplete'
    | 'blitz'
    | 'select'
    | 'type'
    | 'wordComplete';

// Utility function to get gender from color
export function getGenderFromColor(color: CardColor): CardGender {
    return (color === 'red' || color === 'blue') ? 'boy' : 'girl';
}

// Utility function to check if colors have opposite genders
export function areOppositeGenders(color1: CardColor, color2: CardColor): boolean {
    return getGenderFromColor(color1) !== getGenderFromColor(color2);
}

// Player position on the board
export type PlayerPosition = 'bottom' | 'top' | 'left' | 'right';

export interface PlayerPositionConfig {
    position: PlayerPosition;
    rotation: number;  // degrees
}
