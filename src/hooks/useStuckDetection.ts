'use client';

import { GamePhase } from '@/types/game';
import { useEffect, useState } from 'react';

interface UseStuckDetectionOptions {
    phase: GamePhase;
    lastMoveTime: number;
    timeoutMs?: number;
}

interface UseStuckDetectionResult {
    showStuckPopup: boolean;
    dismissStuckPopup: () => void;
    timeSinceLastMove: number;
}

/**
 * Hook that detects when no moves have been made for a specified time.
 * Used to show a "stuck" popup offering to shuffle hands.
 */
export function useStuckDetection({
    phase,
    lastMoveTime,
    timeoutMs = 30000, // Default 30 seconds
}: UseStuckDetectionOptions): UseStuckDetectionResult {
    const [currentTime, setCurrentTime] = useState(() => Date.now());
    const [dismissedAtMoveTime, setDismissedAtMoveTime] = useState<number | null>(null);

    // Update current time every second during play
    useEffect(() => {
        if (phase !== 'playing') return;

        const interval = setInterval(() => {
            setCurrentTime(Date.now());
        }, 1000);
        return () => clearInterval(interval);
    }, [phase]);

    const timeSinceLastMove = currentTime - lastMoveTime;
    const stuckPopupDismissed = dismissedAtMoveTime === lastMoveTime;
    const showStuckPopup = phase === 'playing' &&
        timeSinceLastMove >= timeoutMs &&
        !stuckPopupDismissed;

    const dismissStuckPopup = () => {
        setDismissedAtMoveTime(lastMoveTime);
    };

    return {
        showStuckPopup,
        dismissStuckPopup,
        timeSinceLastMove,
    };
}
