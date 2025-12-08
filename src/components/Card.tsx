'use client';

import { CardColor, Card as CardType } from '@/types/game';

interface CardProps {
    card?: CardType;
    faceDown?: boolean;
    selected?: boolean;
    hinted?: boolean;
    small?: boolean;
    stacked?: boolean;
    stackOffset?: number;
    onClick?: () => void;
    label?: string;
}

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
}: CardProps) {
    const baseSize = small ? 'w-12 h-16' : 'w-16 h-24';
    const fontSize = small ? 'text-lg' : 'text-2xl';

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
                {label && <span className="text-gray-500 text-xs">{label}</span>}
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
    const centerSize = small ? 'text-xl' : 'text-3xl';

    return (
        <div
            className={`${baseSize} rounded-lg border-2 ${colorClass} ${textColor} shadow-md flex flex-col items-center justify-between p-1 cursor-pointer hover:scale-105 transition-transform ${selectedClass} ${hintedClass}`}
            style={{ ...(stacked ? { marginLeft: `-${stackOffset}px` } : {}), ...hintedStyle }}
            onClick={onClick}
        >
            {/* Top left number */}
            <div className="w-full flex justify-start items-start">
                <span className={`${fontSize} font-bold leading-none`}>{card.number}</span>
            </div>

            {/* Center - gender symbol */}
            <div className="flex-1 flex items-center justify-center">
                <span className={`${centerSize} font-black drop-shadow-lg`} style={{ textShadow: '0 0 4px rgba(0,0,0,0.5)' }}>{genderSymbol}</span>
            </div>

            {/* Bottom right number (rotated) */}
            <div className="w-full flex justify-start items-end rotate-180">
                <span className={`${fontSize} font-bold leading-none`}>{card.number}</span>
            </div>
        </div>
    );
}

// Card back for deck/hand visualization
export function CardBack({ small = false }: { small?: boolean }) {
    const baseSize = small ? 'w-12 h-16' : 'w-16 h-24';

    return (
        <div
            className={`${baseSize} rounded-lg border-2 bg-gradient-to-br from-amber-700 to-amber-900 border-amber-600 shadow-md flex items-center justify-center`}
        >
            <div className="w-10 h-14 border border-amber-500 rounded flex items-center justify-center bg-amber-800/50">
                <span className="text-amber-400 text-2xl">🎴</span>
            </div>
        </div>
    );
}

// Clean pile depth component - shows subtle card edge depth based on count
interface PileDepthProps {
    count: number;
    children: React.ReactNode;
    maxDepth?: number;
    small?: boolean;
}

export function PileDepth({ count, children, maxDepth = 5, small = false }: PileDepthProps) {
    // Calculate depth layers (max 5 visible layers)
    const depthCount = Math.min(Math.max(count - 1, 0), maxDepth);
    const cardSize = small ? { w: 48, h: 64 } : { w: 64, h: 96 };

    if (depthCount === 0) {
        return <>{children}</>;
    }

    return (
        <div
            className="relative"
            style={{
                paddingBottom: `${depthCount * 2}px`,
                paddingRight: `${depthCount * 2}px`,
            }}
        >
            {/* Depth layers - subtle card edges behind the main card */}
            {Array.from({ length: depthCount }).map((_, i) => (
                <div
                    key={`depth-${i}`}
                    className="absolute rounded-lg bg-gray-600 border border-gray-500 shadow-sm"
                    style={{
                        width: cardSize.w,
                        height: cardSize.h,
                        top: `${(depthCount - i) * 2}px`,
                        left: `${(depthCount - i) * 2}px`,
                        zIndex: i,
                    }}
                />
            ))}
            {/* Main card on top */}
            <div className="relative" style={{ zIndex: depthCount + 1 }}>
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
