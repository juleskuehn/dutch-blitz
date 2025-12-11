'use client';

import { STUCK_DETECTION_TIMEOUT_MS } from '@/lib/constants';
import { GamePhase } from '@/types/game';
import { useEffect, useState } from 'react';

interface UseStuckDetectionOptions {
    phase: GamePhase;
    lastMoveTime: number;
    timeoutMs?: number;
    isPaused?: boolean;
}

interface UseStuckDetectionResult {
    showStuckPopup: boolean;
    dismissStuckPopup: () => void;
    timeSinceLastMove: number;
}

/**
 * Hook that detects when no moves have been made for a specified time.
 * Used to show a "stuck" popup offering to shuffle hands.
 * Time spent paused does not count towards the timeout.
 */
export function useStuckDetection({
    phase,
    lastMoveTime,
    timeoutMs = STUCK_DETECTION_TIMEOUT_MS,
    isPaused = false,
}: UseStuckDetectionOptions): UseStuckDetectionResult {
    const [currentTime, setCurrentTime] = useState(() => Date.now());
    const [dismissedAtMoveTime, setDismissedAtMoveTime] = useState<number | null>(null);
    const [pausedTime, setPausedTime] = useState(0); // Accumulated paused time since last move
    const [pauseStartTime, setPauseStartTime] = useState<number | null>(null);

    // Reset paused time when a new move happens
    useEffect(() => {
        setPausedTime(0);
        setPauseStartTime(null);
    }, [lastMoveTime]);

    // Track pause start/end to accumulate paused time
    useEffect(() => {
        if (isPaused) {
            // Started pausing
            setPauseStartTime(Date.now());
        } else if (pauseStartTime !== null) {
            // Ended pausing - add the paused duration
            const pausedDuration = Date.now() - pauseStartTime;
            setPausedTime(prev => prev + pausedDuration);
            setPauseStartTime(null);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isPaused]);

    // Update current time every second during play (when not paused)
    useEffect(() => {
        if (phase !== 'playing' || isPaused) return;

        const interval = setInterval(() => {
            setCurrentTime(Date.now());
        }, 1000);
        return () => clearInterval(interval);
    }, [phase, isPaused]);

    // Calculate effective time since last move (excluding paused time)
    const rawTimeSinceLastMove = currentTime - lastMoveTime;
    const currentPausedTime = isPaused && pauseStartTime
        ? pausedTime + (currentTime - pauseStartTime)
        : pausedTime;
    const timeSinceLastMove = Math.max(0, rawTimeSinceLastMove - currentPausedTime);

    const stuckPopupDismissed = dismissedAtMoveTime === lastMoveTime;
    const showStuckPopup = phase === 'playing' &&
        !isPaused &&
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
