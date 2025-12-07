'use client';

import { CardColor, Card as CardType } from '@/types/game';

interface CardProps {
    card?: CardType;
    faceDown?: boolean;
    selected?: boolean;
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
    small = false,
    stacked = false,
    stackOffset = 0,
    onClick,
    label,
}: CardProps) {
    const baseSize = small ? 'w-12 h-16' : 'w-16 h-24';
    const fontSize = small ? 'text-lg' : 'text-2xl';
    const genderSize = small ? 'text-xs' : 'text-sm';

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
    const genderSymbol = card.gender === 'boy' ? '♂' : '♀';
    const selectedClass = selected
        ? 'ring-4 ring-white ring-opacity-80 scale-105'
        : '';

    return (
        <div
            className={`${baseSize} rounded-lg border-2 ${colorClass} ${textColor} shadow-md flex flex-col items-center justify-between p-1 cursor-pointer hover:scale-105 transition-transform ${selectedClass}`}
            style={stacked ? { marginLeft: `-${stackOffset}px` } : undefined}
            onClick={onClick}
        >
            {/* Top left number */}
            <div className="w-full flex justify-between items-start">
                <span className={`${fontSize} font-bold leading-none`}>{card.number}</span>
                <span className={genderSize}>{genderSymbol}</span>
            </div>

            {/* Center symbol */}
            <div className="flex-1 flex items-center justify-center">
                <div className="w-6 h-6 rounded-full bg-white/30 flex items-center justify-center">
                    <span className="text-xs">✤</span>
                </div>
            </div>

            {/* Bottom right number (rotated) */}
            <div className="w-full flex justify-between items-end rotate-180">
                <span className={`${fontSize} font-bold leading-none`}>{card.number}</span>
                <span className={genderSize}>{genderSymbol}</span>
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
