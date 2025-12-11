'use client';

import { HINT_DELAY_MS } from '@/lib/constants';
import { findValidDutchPile } from '@/lib/gameLogic';
import { DutchPile, GamePhase, PlayerState } from '@/types/game';
import { useEffect, useMemo, useRef, useState } from 'react';

type Difficulty = 'easy' | 'normal' | 'hard';

interface UseGameHintsOptions {
    players: PlayerState[];
    dutchPiles: DutchPile[];
    phase: GamePhase;
    difficulty: Difficulty;
    hintDelayMs?: number;
    isPaused?: boolean;
}

interface UseGameHintsResult {
    hintedPiles: Set<string>;
    availableMoves: Set<string>;
}

/**
 * Hook that calculates available moves and shows hints after inactivity.
 * Hints are shown on easy/normal difficulty after the specified delay.
 */
export function useGameHints({
    players,
    dutchPiles,
    phase,
    difficulty,
    hintDelayMs = HINT_DELAY_MS,
    isPaused = false,
}: UseGameHintsOptions): UseGameHintsResult {
    const [hintedPiles, setHintedPiles] = useState<Set<string>>(new Set());
    const lastBoardStateRef = useRef<string>('');
    const hintTimerRef = useRef<NodeJS.Timeout | null>(null);

    // Calculate which piles have valid Dutch moves
    const availableMoves = useMemo(() => {
        const humanPlayer = players.find(p => p.isHuman);
        if (!humanPlayer || phase !== 'playing') return new Set<string>();

        const moves = new Set<string>();

        // Check blitz pile
        if (humanPlayer.blitzPile.length > 0) {
            const card = humanPlayer.blitzPile[humanPlayer.blitzPile.length - 1];
            if (findValidDutchPile(card, dutchPiles) >= -1) {
                moves.add('blitz');
            }
        }

        // Check post piles
        for (let i = 0; i < humanPlayer.postPiles.length; i++) {
            if (humanPlayer.postPiles[i].length > 0) {
                const card = humanPlayer.postPiles[i][humanPlayer.postPiles[i].length - 1];
                if (findValidDutchPile(card, dutchPiles) >= -1) {
                    moves.add(`post-${i}`);
                }
            }
        }

        // Check wood pile
        if (humanPlayer.woodPile.length > 0) {
            const card = humanPlayer.woodPile[humanPlayer.woodPile.length - 1];
            if (findValidDutchPile(card, dutchPiles) >= -1) {
                moves.add('wood');
            }
        }

        return moves;
    }, [players, dutchPiles, phase]);

    // Create a board state signature for detecting changes
    const boardStateSignature = useMemo(() => {
        const humanPlayer = players.find(p => p.isHuman);
        if (!humanPlayer) return '';
        return JSON.stringify({
            blitz: humanPlayer.blitzPile.length > 0 ? humanPlayer.blitzPile[humanPlayer.blitzPile.length - 1]?.id : null,
            posts: humanPlayer.postPiles.map(p => p.length > 0 ? p[p.length - 1]?.id : null),
            wood: humanPlayer.woodPile.length > 0 ? humanPlayer.woodPile[humanPlayer.woodPile.length - 1]?.id : null,
            dutchCount: dutchPiles.length,
            dutchTops: dutchPiles.map(p => p.cards[p.cards.length - 1]?.id),
        });
    }, [players, dutchPiles]);

    // Hint timer effect - show hints after delay on easy/normal mode
    useEffect(() => {
        // Clear existing timer
        if (hintTimerRef.current) {
            clearTimeout(hintTimerRef.current);
            hintTimerRef.current = null;
        }

        // Only show hints on easy/normal mode during playing phase when not paused
        if (difficulty === 'hard' || phase !== 'playing' || availableMoves.size === 0 || isPaused) {
            const timeoutId = setTimeout(() => setHintedPiles(new Set()), 0);
            return () => clearTimeout(timeoutId);
        }

        // Board state changed - clear hints and start new timer
        if (boardStateSignature !== lastBoardStateRef.current) {
            lastBoardStateRef.current = boardStateSignature;
            setTimeout(() => setHintedPiles(new Set()), 0);

            hintTimerRef.current = setTimeout(() => {
                setHintedPiles(availableMoves);
            }, hintDelayMs);
        }

        return () => {
            if (hintTimerRef.current) {
                clearTimeout(hintTimerRef.current);
            }
        };
    }, [boardStateSignature, availableMoves, difficulty, phase, hintDelayMs, isPaused]);

    return { hintedPiles, availableMoves };
}
