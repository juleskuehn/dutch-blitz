/**
 * Dutch Blitz Game Type Definitions
 * 
 * Architecture Notes for Multiplayer:
 * - GameState contains SHARED state that must be synchronized across clients
 * - PlayerState contains per-player state, some fields are private to each player
 * - UI-only state (hints, collision flash, etc.) should NOT be in GameState
 * - Consider splitting into SharedGameState vs LocalGameState for multiplayer
 */

// Card colors - Boy cards are red and blue, Girl cards are yellow and green
export type CardColor = 'red' | 'blue' | 'yellow' | 'green';
export type CardGender = 'boy' | 'girl';

// Each player has a unique symbol on their deck
export type DeckSymbol = 'carriage' | 'bucket' | 'plow' | 'pump';

/**
 * Card - the fundamental game piece
 * SHARED: Cards are visible to all players in most piles
 */
export interface Card {
    id: string;
    color: CardColor;
    number: number; // 1-10
    gender: CardGender;
    symbol: DeckSymbol; // Identifies which player's deck this belongs to
}

// The different pile types in the game
export type PileType = 'blitz' | 'post' | 'wood' | 'hand' | 'dutch';

export interface Pile {
    type: PileType;
    cards: Card[];
}

/**
 * Player State
 * 
 * SHARED (visible to all):
 * - id, name, symbol
 * - blitzPile (all can see top card and count)
 * - postPiles (fully visible)
 * - woodPile (top cards visible)
 * - cardsPlayedToDutch (for scoring)
 * 
 * PRIVATE (only visible to owner):
 * - hand (other players only see count)
 * 
 * LOCAL CLIENT ONLY (not synced):
 * - isHuman, isAI (differs per client perspective)
 */
export interface PlayerState {
    id: string;
    name: string;
    symbol: DeckSymbol;
    isHuman: boolean;  // LOCAL: true only for the local player
    isAI: boolean;     // LOCAL: whether this player is AI-controlled from this client

    // Player's piles - SHARED
    blitzPile: Card[];      // 10 cards initially, goal is to empty this
    postPiles: Card[][];    // 3 piles, can stack descending alternating gender
    woodPile: Card[];       // Cards flipped from hand
    hand: Card[];           // PRIVATE: Remaining cards to flip through

    // For scoring - SHARED
    cardsPlayedToDutch: number;
}

/**
 * Dutch Pile - center shared piles
 * SHARED: Fully visible and synchronized
 */
export interface DutchPile {
    id: string;
    letter: string;         // a-z assignment
    cards: Card[];          // Always ascending 1-10, same color
    color: CardColor | null;
    isComplete: boolean;    // True when reaches 10
}

// Game phases
export type GamePhase = 'setup' | 'playing' | 'paused' | 'roundEnd' | 'gameEnd';

/**
 * Input mode for the human player
 * LOCAL: Each client tracks their own input state
 */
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

/**
 * Game Action - represents a single game event
 * SHARED: Actions are broadcast to all clients for replay/sync
 */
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

/**
 * Main Game State
 * 
 * SHARED STATE (synchronized across all clients):
 * - id, phase, players, dutchPiles, nextDutchLetter
 * - currentRound, scores, roundScores, roundWinner
 * - actionHistory
 * 
 * LOCAL STATE (per-client, not synchronized):
 * - currentInput, currentWord, inputMode, selectedSource
 * - noTypingMode (could be per-player preference)
 * - aiDifficulty (only relevant for single-player)
 * 
 * For multiplayer, consider splitting this into:
 * - SharedGameState: synced via WebSocket/server
 * - LocalGameState: UI state, input state, preferences
 */
export interface GameState {
    id: string;
    phase: GamePhase;
    players: PlayerState[];
    dutchPiles: DutchPile[];
    noTypingMode: boolean;   // LOCAL: player preference
    nextDutchLetter: string; // SHARED: for consistent pile naming

    // Human player input state - LOCAL
    currentInput: string;
    currentWord: string | null;
    inputMode: InputMode;
    selectedSource: { pile: PileType; index: number } | null;

    // Round/game tracking - SHARED
    currentRound: number;
    scores: Record<string, number>;  // playerId -> total score
    roundScores: Record<string, number>[];  // History of round scores
    roundWinner: string | null;

    // Action history for replay/undo potential - SHARED
    actionHistory: GameAction[];

    // AI configuration - LOCAL (single-player only)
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
