/**
 * AI Player Logic for Dutch Blitz
 * 
 * This module handles AI decision making and scheduling.
 * Separated from the main game store for better organization
 * and to prepare for future multiplayer where AI may run server-side.
 */

import { GameState, PileType, PlayerState } from '@/types/game';
import {
    flipToWood,
    getValidMoves,
    movePostToPost,
    playToDutchPile,
    playToPostPile,
} from './gameLogic';
import { getAIDelay } from './utils';

export interface AIConfig {
    averageDelay: number;
    delayStdDev: number;
}

export interface AIMove {
    type: 'flip' | 'play';
    sourcePile?: PileType;
    sourceIndex?: number;
    targetType?: 'dutch' | 'post';
    targetIndex?: number;
}

/**
 * Execute an AI move and return the new game state
 */
export function executeAIMove(
    state: GameState,
    playerId: string
): { newState: GameState | null; moveType: 'flip' | 'play' | 'none' } {
    const moves = getValidMoves(state, playerId);

    // Always play a move if available (stacking is good!)
    // Only flip if no moves available
    if (moves.length === 0) {
        // Flip cards
        const newState = flipToWood(state, playerId);
        return { newState, moveType: newState ? 'flip' : 'none' };
    }

    // Pick the best move (first one, already prioritized)
    const move = moves[0];
    let newState: GameState | null = null;

    if (move.targetType === 'dutch') {
        newState = playToDutchPile(
            state,
            playerId,
            move.sourcePile,
            move.sourceIndex,
            move.targetIndex
        );
    } else {
        if (move.sourcePile === 'post') {
            newState = movePostToPost(
                state,
                playerId,
                move.sourceIndex,
                move.targetIndex
            );
        } else {
            newState = playToPostPile(
                state,
                playerId,
                move.sourcePile,
                move.sourceIndex,
                move.targetIndex
            );
        }
    }

    return { newState, moveType: newState ? 'play' : 'none' };
}

/**
 * Calculate the delay for the next AI action
 * Different move types get different delays
 */
export function calculateNextDelay(
    config: AIConfig,
    hadMoves: boolean,
    is1CardToDutch: boolean
): number {
    let baseDelay: number;

    if (!hadMoves) {
        // Flip faster when no moves available
        baseDelay = config.averageDelay * 0.4;
    } else if (is1CardToDutch) {
        // 1 cards to Dutch piles are high priority - act fast!
        baseDelay = Math.min(2000, config.averageDelay * 0.2);
    } else {
        baseDelay = config.averageDelay;
    }

    return getAIDelay(baseDelay, config.delayStdDev * 0.5);
}

/**
 * Check if the top available move is a 1 card going to a Dutch pile
 */
export function isHighPriorityMove(state: GameState, playerId: string): boolean {
    const moves = getValidMoves(state, playerId);
    if (moves.length === 0) return false;
    const topMove = moves[0];
    return topMove?.card?.number === 1 && topMove?.targetType === 'dutch';
}

/**
 * AI Controller class for managing AI player scheduling
 * Can be used to control multiple AI players independently
 */
export class AIController {
    private timeouts: Map<string, NodeJS.Timeout> = new Map();
    private config: AIConfig;

    constructor(config: AIConfig) {
        this.config = config;
    }

    /**
     * Start AI for a player
     */
    start(
        player: PlayerState,
        getState: () => GameState,
        onStateChange: (newState: GameState) => void,
        onAction: (action: { type: string; playerId: string; card?: unknown }) => void,
        onSound: (sound: 'flip' | 'cardPlay') => void,
        checkWinner: () => boolean
    ): void {
        const runTurn = () => {
            const currentState = getState();
            if (currentState.phase !== 'playing') return;

            const { newState, moveType } = executeAIMove(currentState, player.id);

            if (newState && moveType !== 'none') {
                onStateChange(newState);

                if (moveType === 'flip') {
                    onSound('flip');
                    onAction({ type: 'flipToWood', playerId: player.id });
                } else {
                    onSound('cardPlay');
                    onAction({ type: 'playToDutch', playerId: player.id });

                    // Check for winner after playing
                    if (checkWinner()) return;
                }
            }

            // Schedule next action
            const moves = getValidMoves(currentState, player.id);
            const is1Card = isHighPriorityMove(currentState, player.id);
            const delay = calculateNextDelay(this.config, moves.length > 0, is1Card);

            const timeout = setTimeout(runTurn, delay);
            this.timeouts.set(player.id, timeout);
        };

        // Start with initial delay
        const initialDelay = getAIDelay(this.config.averageDelay, this.config.delayStdDev);
        const timeout = setTimeout(runTurn, initialDelay);
        this.timeouts.set(player.id, timeout);
    }

    /**
     * Stop AI for a specific player
     */
    stopPlayer(playerId: string): void {
        const timeout = this.timeouts.get(playerId);
        if (timeout) {
            clearTimeout(timeout);
            this.timeouts.delete(playerId);
        }
    }

    /**
     * Stop all AI players
     */
    stopAll(): void {
        for (const timeout of this.timeouts.values()) {
            clearTimeout(timeout);
        }
        this.timeouts.clear();
    }

    /**
     * Update configuration (e.g., when difficulty changes)
     */
    updateConfig(config: AIConfig): void {
        this.config = config;
    }
}
