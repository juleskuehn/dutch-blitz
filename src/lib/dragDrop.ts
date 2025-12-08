/**
 * Drag and Drop Utilities for Dutch Blitz
 * 
 * Consolidated handlers and utilities for drag/drop operations.
 * This abstraction layer prepares for future touch support,
 * which will use the same data format but different events.
 */

import { PileType } from '@/types/game';

/**
 * Data structure for drag operations
 */
export interface DragData {
    pile: PileType;
    index: number;
}

/**
 * MIME type used for drag/drop data transfer
 * Using text/plain for maximum browser compatibility
 */
export const DRAG_MIME_TYPE = 'text/plain';

/**
 * Serialize drag data for dataTransfer
 */
export function serializeDragData(data: DragData): string {
    return JSON.stringify(data);
}

/**
 * Deserialize drag data from dataTransfer
 * Returns null if data is invalid
 */
export function deserializeDragData(raw: string): DragData | null {
    try {
        const data = JSON.parse(raw);
        // Validate the data structure
        if (
            typeof data === 'object' &&
            data !== null &&
            typeof data.pile === 'string' &&
            typeof data.index === 'number'
        ) {
            return data as DragData;
        }
        return null;
    } catch {
        return null;
    }
}

/**
 * Extract drag data from a drop event
 */
export function extractDragData(e: React.DragEvent): DragData | null {
    const raw = e.dataTransfer.getData(DRAG_MIME_TYPE);
    return deserializeDragData(raw);
}

/**
 * Set up drag start event
 */
export function handleDragStart(
    e: React.DragEvent,
    data: DragData
): void {
    e.dataTransfer.setData(DRAG_MIME_TYPE, serializeDragData(data));
    e.dataTransfer.effectAllowed = 'move';
}

/**
 * Standard drag over handler - allows drop
 */
export function handleDragOver(e: React.DragEvent): void {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
}

/**
 * Create a drop handler with automatic data extraction
 */
export function createDropHandler(
    onDrop: (data: DragData, e: React.DragEvent) => void
): (e: React.DragEvent) => void {
    return (e: React.DragEvent) => {
        e.preventDefault();
        const data = extractDragData(e);
        if (data) {
            onDrop(data, e);
        }
    };
}

/**
 * Common validation: check if source pile allows dropping to target
 * This helps maintain game rules at the drag/drop layer
 */
export function isValidDropTarget(
    sourcePile: PileType,
    targetType: 'dutch' | 'post' | 'wood'
): boolean {
    // Rules for what can drop where:
    // - blitz, post, wood can all go to dutch piles
    // - blitz, wood can go to post piles  
    // - post can go to other post piles (not same index)
    // - hand can only go to wood (flip action)

    switch (targetType) {
        case 'dutch':
            return sourcePile === 'blitz' || sourcePile === 'post' || sourcePile === 'wood';
        case 'post':
            return sourcePile === 'blitz' || sourcePile === 'post' || sourcePile === 'wood';
        case 'wood':
            return sourcePile === 'hand';
        default:
            return false;
    }
}

/**
 * Touch support utilities (for future mobile implementation)
 * These use the same DragData format for consistency
 */

export interface TouchDragState {
    isDragging: boolean;
    data: DragData | null;
    startPosition: { x: number; y: number } | null;
    currentPosition: { x: number; y: number } | null;
}

export const initialTouchDragState: TouchDragState = {
    isDragging: false,
    data: null,
    startPosition: null,
    currentPosition: null,
};

/**
 * Create touch drag handlers (placeholder for future implementation)
 * Will be implemented when adding mobile support
 */
export function createTouchDragHandlers(
    onDragStart: (data: DragData) => void,
    onDragMove: (position: { x: number; y: number }) => void,
    onDragEnd: (data: DragData, dropTarget: Element | null) => void
) {
    // Placeholder - will be implemented for mobile
    // The callbacks are defined for API documentation
    void onDragStart;
    void onDragMove;
    void onDragEnd;

    return {
        onTouchStart: () => { },
        onTouchMove: () => { },
        onTouchEnd: () => { },
    };
}
