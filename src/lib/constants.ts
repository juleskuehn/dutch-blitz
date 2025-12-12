/**
 * Game Constants for Dutch Blitz
 * Centralized configuration values to avoid magic numbers
 */

// Card and Deck Configuration
export const CARDS_PER_COLOR = 10;
export const COLORS_PER_DECK = 4;
export const DECK_SIZE = CARDS_PER_COLOR * COLORS_PER_DECK; // 40 cards

// Pile Configuration
export const BLITZ_PILE_SIZE = 10;
export const POST_PILE_COUNT = 3;
export const CARDS_TO_FLIP = 3;

// Scoring
export const BLITZ_PENALTY_PER_CARD = -2;
export const DUTCH_POINTS_PER_CARD = 1;

// Game Rules
export const MAX_PLAYERS = 4;
export const MIN_PLAYERS_TO_START = 2;
export const MAX_DUTCH_PILES = 16; // Fixed 16 positions (2 rows of 8)

// Dutch pile grid configuration
export const DUTCH_PILE_COLUMNS = 8;
export const DUTCH_PILE_ROWS = 2;

// Initial Deal Validation
export const MAX_INITIAL_DEAL_SUM = 30;

// AI Configuration
// These settings control how long a bot waits between their own actions
export const AI_DIFFICULTY_SETTINGS = {
    easy: { averageDelay: 6000, delayStdDev: 1500 },
    normal: { averageDelay: 4000, delayStdDev: 1000 },
    hard: { averageDelay: 3000, delayStdDev: 500 },
} as const;

export const AI_MIN_DELAY_MS = 200;
export const AI_FLIP_DELAY_MULTIPLIER = 0.6;
export const AI_PRIORITY_CARD_DELAY_MULTIPLIER = 0.5;

// AI Reaction Time Settings
// These simulate the time humans need to notice changes and scan for moves
// When the game state changes (someone else plays), bots need "reaction time" to notice
export const AI_REACTION_TIME_SETTINGS = {
    easy: { baseReactionTime: 6000, reactionStdDev: 1500 },
    normal: { baseReactionTime: 4000, reactionStdDev: 1000 },
    hard: { baseReactionTime: 3000, reactionStdDev: 500 },
} as const;

// Chance (0-1) that a bot "misses" a newly available move due to scanning elsewhere
// They'll catch it on their next check cycle
export const AI_MISS_OPPORTUNITY_CHANCE = {
    easy: 0.4,    // 40% chance to miss a reactive play
    normal: 0.25, // 25% chance to miss
    hard: 0.1,    // 10% chance to miss
} as const;

// Timing
export const STUCK_DETECTION_TIMEOUT_MS = 30000;
export const HINT_DELAY_MS = 4000;
export const COLLISION_FLASH_DURATION_MS = 300;
export const DISCONNECTED_PLAYER_TIMEOUT_MS = 300000; // 5 minutes - allows time to switch apps and share links

// UI
export const WOOD_PILE_VISIBLE_CARDS = 3;
export const POST_PILE_VISIBLE_CARDS = 3;
export const PILE_DEPTH_MAX_VISIBLE = 5;

// Room Configuration
export const ROOM_ID_LENGTH = 6;
export const ROOM_ID_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Avoid confusing chars

// AI Names
export const AI_NAMES = ['Bot Alice', 'Bot Bob', 'Bot Carol', 'Bot Dave'];
