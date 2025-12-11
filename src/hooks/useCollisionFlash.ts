'use client';

import { COLLISION_FLASH_DURATION_MS } from '@/lib/constants';
import { useCallback, useState } from 'react';

interface UseCollisionFlashResult {
    collisionFlash: boolean;
    triggerCollisionFlash: () => void;
}

/**
 * Hook that manages the collision flash effect when an opponent
 * takes your spot on a Dutch pile.
 */
export function useCollisionFlash(flashDurationMs = COLLISION_FLASH_DURATION_MS): UseCollisionFlashResult {
    const [collisionFlash, setCollisionFlash] = useState(false);

    const triggerCollisionFlash = useCallback(() => {
        setCollisionFlash(true);
        setTimeout(() => setCollisionFlash(false), flashDurationMs);
    }, [flashDurationMs]);

    return {
        collisionFlash,
        triggerCollisionFlash,
    };
}
