'use client';

import { CardColor, Card as CardType, PileType } from '@/types/game';
import { DragEvent } from 'react';

interface CardProps {
    card?: CardType;
    faceDown?: boolean;
    selected?: boolean;
    hinted?: boolean;
    small?: boolean;
    stacked?: boolean;
    stackOffset?: number;
    onClick?: (e: React.MouseEvent) => void;
    label?: string;
    draggable?: boolean;
    dragData?: { pile: PileType; index: number };
    onDragStart?: (e: DragEvent, data: { pile: PileType; index: number }) => void;
}

// Touch drag helper
const useTouchDrag = (
    draggable: boolean,
    dragData: { pile: PileType; index: number } | undefined
) => {
    const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
        if (!draggable || !dragData) return;

        // Create ghost element
        const touch = e.touches[0];
        const target = e.currentTarget;
        const rect = target.getBoundingClientRect();
        const ghost = target.cloneNode(true) as HTMLElement;

        // Style ghost
        ghost.style.position = 'fixed';
        ghost.style.left = `${rect.left}px`;
        ghost.style.top = `${rect.top}px`;
        ghost.style.width = `${rect.width}px`;
        ghost.style.height = `${rect.height}px`;
        ghost.style.opacity = '0.8';
        ghost.style.pointerEvents = 'none';
        ghost.style.zIndex = '10000';
        ghost.style.transform = 'scale(1.1)';
        ghost.id = 'drag-ghost';

        // In fullscreen mode, append to fullscreen element so ghost is visible
        const fullscreenElement = document.fullscreenElement ||
            (document as Document & { webkitFullscreenElement?: Element }).webkitFullscreenElement ||
            (document as Document & { msFullscreenElement?: Element }).msFullscreenElement;
        const container = fullscreenElement || document.body;
        container.appendChild(ghost);

        // Store offset
        const offsetX = touch.clientX - rect.left;
        const offsetY = touch.clientY - rect.top;

        const handleTouchMove = (e: TouchEvent) => {
            e.preventDefault(); // Prevent scrolling
            const touch = e.touches[0];
            ghost.style.left = `${touch.clientX - offsetX}px`;
            ghost.style.top = `${touch.clientY - offsetY}px`;
        };

        const handleTouchEnd = (e: TouchEvent) => {
            const touch = e.changedTouches[0];
            ghost.remove();

            // Find drop target
            const elements = document.elementsFromPoint(touch.clientX, touch.clientY);
            const dropTarget = elements.find(el => el.hasAttribute('data-pile-type'));

            if (dropTarget) {
                const type = dropTarget.getAttribute('data-pile-type');
                const indexStr = dropTarget.getAttribute('data-pile-index');
                const index = indexStr ? parseInt(indexStr, 10) : 0;

                // Dispatch custom event for game board to handle
                const event = new CustomEvent('game-card-drop', {
                    detail: {
                        source: dragData,
                        target: { type, index }
                    }
                });
                window.dispatchEvent(event);
            }

            // Cleanup
            document.removeEventListener('touchmove', handleTouchMove);
            document.removeEventListener('touchend', handleTouchEnd);
        };

        document.addEventListener('touchmove', handleTouchMove, { passive: false });
        document.addEventListener('touchend', handleTouchEnd);
    };

    return { onTouchStart: handleTouchStart };
};

const colorClasses: Record<CardColor, string> = {
    red: 'bg-red-500 border-red-700',
    blue: 'bg-blue-500 border-blue-700',
    yellow: 'bg-yellow-400 border-yellow-600',
    green: 'bg-green-500 border-green-700',
};

const textColorClasses: Record<CardColor, string> = {
    red: 'text-white',
    blue: 'text-white',
    yellow: 'text-gray-800',
    green: 'text-white',
};

export function Card({
    card,
    faceDown = false,
    selected = false,
    hinted = false,
    small = false,
    stacked = false,
    stackOffset = 0,
    onClick,
    label,
    draggable = false,
    dragData,
    onDragStart,
}: CardProps) {
    const baseSize = small ? 'w-12 h-16' : 'w-16 h-24';
    const fontSize = small ? 'text-sm' : 'text-2xl';

    const { onTouchStart } = useTouchDrag(draggable, dragData);

    const handleDragStart = (e: DragEvent<HTMLDivElement>) => {
        if (draggable && dragData) {
            e.dataTransfer.setData('text/plain', JSON.stringify(dragData));
            e.dataTransfer.effectAllowed = 'move';
            onDragStart?.(e, dragData);
        }
    };

    if (faceDown) {
        return (
            <div
                className={`${baseSize} rounded-lg border-2 bg-gradient-to-br from-gray-700 to-gray-900 border-gray-600 shadow-md flex items-center justify-center cursor-default`}
                style={stacked ? { marginLeft: `-${stackOffset}px` } : undefined}
            >
                <div className="w-8 h-10 border border-gray-500 rounded flex items-center justify-center">
                    <span className="text-gray-500 text-xs">🎴</span>
                </div>
            </div>
        );
    }

    if (!card) {
        return (
            <div
                className={`${baseSize} rounded-lg border-2 border-dashed border-gray-500 bg-gray-800/50 shadow-inner flex items-center justify-center`}
                onClick={onClick}
            >
                {label && (
                    <span className="text-gray-500 text-xs text-center leading-tight px-1 w-full">
                        {label}
                    </span>
                )}
            </div>
        );
    }

    const colorClass = colorClasses[card.color];
    const textColor = textColorClasses[card.color];
    const genderSymbol = card.gender === 'boy' ? '+' : '−';
    const selectedClass = selected
        ? 'ring-4 ring-white ring-opacity-80 scale-105'
        : '';
    // Slow, gentle hint glow - uses custom animation duration
    const hintedClass = hinted && !selected
        ? 'ring-4 ring-green-400/60'
        : '';
    const hintedStyle = hinted && !selected
        ? { animation: 'pulse 2.5s cubic-bezier(0.4, 0, 0.6, 1) infinite' }
        : {};
    const centerSize = small ? 'text-lg' : 'text-3xl';

    return (
        <div
            className={`${baseSize} rounded-lg border-2 ${colorClass} ${textColor} shadow-md flex flex-col items-center justify-between p-1 cursor-pointer hover:scale-105 transition-transform ${selectedClass} ${hintedClass} ${draggable ? 'cursor-grab active:cursor-grabbing touch-none' : ''}`}
            style={{ ...(stacked ? { marginLeft: `-${stackOffset}px` } : {}), ...hintedStyle }}
            onClick={onClick}
            draggable={draggable}
            onDragStart={handleDragStart}
            onTouchStart={onTouchStart}
        >
            {/* Top row: number left, symbol right */}
            <div className="w-full flex justify-between items-start">
                <span className={`${fontSize} font-bold leading-none`}>{card.number}</span>
                <span className={`${small ? 'text-xs' : 'text-lg'} font-bold leading-none opacity-80`}>{genderSymbol}</span>
            </div>

            {/* Center - gender symbol */}
            <div className="flex-1 flex items-center justify-center">
                <span className={`${centerSize} font-black drop-shadow-lg`} style={{ textShadow: '0 0 4px rgba(0,0,0,0.5)' }}>{genderSymbol}</span>
            </div>

            {/* Bottom row (rotated): number left, symbol right */}
            <div className="w-full flex justify-between items-end rotate-180">
                <span className={`${fontSize} font-bold leading-none`}>{card.number}</span>
                <span className={`${small ? 'text-xs' : 'text-lg'} font-bold leading-none opacity-80`}>{genderSymbol}</span>
            </div>
        </div>
    );
}

// Card back for deck/hand visualization
interface CardBackProps {
    small?: boolean;
    draggable?: boolean;
    onClick?: (e: React.MouseEvent) => void;
    onDragStart?: (e: DragEvent<HTMLDivElement>) => void;
}

export function CardBack({ small = false, draggable = false, onClick, onDragStart }: CardBackProps) {
    const baseSize = small ? 'w-12 h-16' : 'w-16 h-24';
    const { onTouchStart } = useTouchDrag(draggable, { pile: 'hand', index: 0 });

    return (
        <div
            className={`${baseSize} rounded-lg border-2 bg-gradient-to-br from-amber-700 to-amber-900 border-amber-600 shadow-md flex items-center justify-center ${draggable ? 'cursor-grab active:cursor-grabbing' : ''} ${onClick ? 'cursor-pointer hover:scale-105 transition-transform' : ''}`}
            draggable={draggable}
            onClick={onClick}
            onDragStart={onDragStart}
            onTouchStart={onTouchStart}
        >
            <div className="w-10 h-14 border border-amber-500 rounded flex items-center justify-center bg-amber-800/50">
                <span className="text-amber-400 text-2xl">🎴</span>
            </div>
        </div>
    );
}

// Messy pile depth component - shows randomly rotated card edges based on count
interface PileDepthProps {
    count: number;
    children: React.ReactNode;
    maxDepth?: number;
    small?: boolean;
    seed?: number; // For stable random rotations
    clean?: boolean; // If true, no random rotation/offset
}

// Generate stable random values based on index and seed
const getMessyTransform = (index: number, seed: number, depthFromTop: number, clean: boolean) => {
    if (clean) {
        return { rotation: 0, offsetX: 0, offsetY: 0 };
    }
    // Use simple hash for stable randomness
    const hash1 = ((index * 7 + seed * 13) % 17) / 17; // 0-1
    const hash2 = ((index * 11 + seed * 19) % 23) / 23; // 0-1
    const hash3 = ((index * 5 + seed * 17) % 13) / 13; // 0-1

    // Further back = more chaos! Max rotation and offset increase with depth
    const maxRotation = 3 + depthFromTop * 2.5; // 3° for top layer, up to 15.5° for 5th layer
    const maxOffset = 1 + depthFromTop * 1.5; // 1px for top layer, up to 8.5px for 5th layer

    const rotation = (hash1 - 0.5) * 2 * maxRotation; // -maxRotation to +maxRotation
    const offsetX = (hash2 - 0.5) * 2 * maxOffset; // -maxOffset to +maxOffset
    const offsetY = (hash3 - 0.5) * 2 * maxOffset; // -maxOffset to +maxOffset

    return { rotation, offsetX, offsetY };
};

export function PileDepth({ count, children, maxDepth = 5, small = false, seed = 42, clean = false }: PileDepthProps) {
    // Calculate depth layers (max 5 visible layers)
    const depthCount = Math.min(Math.max(count - 1, 0), maxDepth);
    const cardSize = small ? { w: 48, h: 64 } : { w: 64, h: 96 };

    // Fixed padding to prevent layout shifts - always reserve space for max depth
    const messyPadding = clean ? 0 : 8;
    const maxDepthOffset = clean ? 0 : maxDepth * 2;

    return (
        <div
            className="relative"
            style={{
                // Always use consistent sizing based on maxDepth to prevent layout shifts
                width: cardSize.w + maxDepthOffset + messyPadding * 2,
                height: cardSize.h + maxDepthOffset + messyPadding * 2,
            }}
        >
            {/* Depth layers - messy card edges behind the main card */}
            {Array.from({ length: depthCount }).map((_, i) => {
                const depthFromTop = depthCount - i; // How far from top (1 = closest to top card)
                const { rotation, offsetX, offsetY } = getMessyTransform(i, seed, depthFromTop, clean);

                return (
                    <div
                        key={`depth-${i}`}
                        className="absolute rounded-lg bg-gray-600 border-2 border-gray-500 shadow-sm"
                        style={{
                            width: cardSize.w,
                            height: cardSize.h,
                            top: `${messyPadding + (clean ? i * 2 : (depthCount - i) * 2 + offsetY)}px`,
                            left: `${messyPadding + (clean ? i * 2 : (depthCount - i) * 2 + offsetX)}px`,
                            zIndex: i,
                            transform: `rotate(${rotation}deg)`,
                        }}
                    />
                );
            })}
            {/* Main card on top - always straight */}
            <div className="relative" style={{ zIndex: depthCount + 1, top: messyPadding + (clean ? depthCount * 2 : 0), left: messyPadding + (clean ? depthCount * 2 : 0) }}>
                {children}
            </div>
        </div>
    );
}

// Generate random but stable rotations for stack depth visualization
const getStackRotation = (index: number, seed: number) => {
    const hash = (index * 7 + seed * 13) % 11;
    return (hash - 5) * 1.5; // -7.5 to +7.5 degrees for messier look
};

// Messy stacked pile component - shows randomly rotated cards underneath
interface MessyStackedPileProps {
    count: number;
    seed: number;
    children: React.ReactNode;
    maxVisible?: number;
    small?: boolean;
    badge?: {
        value: number | string;
        color: 'red' | 'blue' | 'green';
        position?: 'top-right' | 'top-left' | 'bottom-right';
        counterRotate?: boolean;
    };
}

export function MessyStackedPile({ count, seed, children, maxVisible = 4, small = false, badge }: MessyStackedPileProps) {
    const stackCount = Math.min(count - 1, maxVisible);
    const badgeColors = {
        red: 'bg-red-600',
        blue: 'bg-blue-600',
        green: 'bg-green-600',
    };
    const badgePosition = badge?.position === 'bottom-right'
        ? '-bottom-1 -right-1'
        : badge?.position === 'top-left'
            ? '-top-2 -left-2'
            : '-top-2 -right-2';
    const badgeSize = badge?.position === 'bottom-right'
        ? 'w-5 h-5 text-xs'
        : 'w-6 h-6 text-sm';
    const cardSize = small ? 'w-12 h-16' : 'w-16 h-24';

    return (
        <div className="relative">
            {/* Stack depth - facedown cards underneath with random rotation */}
            {Array.from({ length: stackCount }).map((_, i) => (
                <div
                    key={`stack-${i}`}
                    className={`absolute ${cardSize} -z-10`}
                    style={{
                        transform: `rotate(${getStackRotation(i, seed)}deg)`,
                        bottom: `${-2 - i * 1}px`,
                        right: `${-2 - i * 1}px`,
                    }}
                >
                    <CardBack small={small} />
                </div>
            ))}
            {children}
            {badge && (
                <div className={`absolute ${badgePosition} ${badgeColors[badge.color]} text-white ${badgeSize} rounded-full flex items-center justify-center font-bold ${badge.counterRotate ? 'rotate-180' : ''}`}>
                    {badge.value}
                </div>
            )}
        </div>
    );
}

// Alias for backward compatibility
export const StackedPile = MessyStackedPile;
