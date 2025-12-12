'use client';

import { Room, RoomPlayer } from '@/types/multiplayer';
import { startTransition, useEffect, useRef, useState } from 'react';

interface GameSettings {
    noTypingMode: boolean;
    aiDifficulty: 'easy' | 'normal' | 'hard';
}

interface LobbyProps {
    isConnected: boolean;
    playerId: string | null;
    currentRoom: Room | null;
    availableRooms: Room[];
    onCreateRoom: (playerName: string, roomName: string, settings: GameSettings) => void;
    onJoinRoom: (roomId: string, playerName: string) => void;
    onLeaveRoom: () => void;
    onSetReady: (ready: boolean) => void;
    onAddAI: () => void;
    onRemoveAI: (aiPlayerId: string) => void;
    onStartGame: () => void;
    onRefreshRooms: () => void;
    onQuickPlay?: (settings: GameSettings) => void; // Quick play with AI - creates room, adds 3 AIs, starts
}

const SYMBOL_EMOJIS: Record<string, string> = {
    carriage: '🚗',
    bucket: '🪣',
    plow: '🚜',
    pump: '⛽',
};

// Connection status indicator - defined outside to avoid recreation
function ConnectionStatusIndicator({ isConnected }: { isConnected: boolean }) {
    return (
        <div className={`flex items-center gap-2 text-sm ${isConnected ? 'text-green-400' : 'text-red-400'}`}>
            <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-400' : 'bg-red-400'}`} />
            {isConnected ? 'Connected' : 'Connecting...'}
        </div>
    );
}

export function Lobby({
    isConnected,
    playerId,
    currentRoom,
    availableRooms,
    onCreateRoom,
    onJoinRoom,
    onLeaveRoom,
    onSetReady,
    onAddAI,
    onRemoveAI,
    onStartGame,
    onRefreshRooms,
    onQuickPlay,
}: LobbyProps) {
    const [playerName, setPlayerName] = useState('');
    const [roomName, setRoomName] = useState('');
    const [view, setView] = useState<'main' | 'create' | 'join' | 'room' | 'quickplay'>('main');
    const [error, setError] = useState<string | null>(null);
    const [noTypingMode, setNoTypingMode] = useState(true);
    const [aiDifficulty, setAiDifficulty] = useState<'easy' | 'normal' | 'hard'>('easy');
    const [copyToast, setCopyToast] = useState(false);
    const initializedRef = useRef(false);

    // Load saved player name - use ref to only run once
    useEffect(() => {
        if (!initializedRef.current) {
            initializedRef.current = true;
            const saved = localStorage.getItem('dutchBlitzPlayerName');
            if (saved) {
                startTransition(() => {
                    setPlayerName(saved);
                });
            }
        }
    }, []);

    // Save player name
    useEffect(() => {
        if (playerName) {
            localStorage.setItem('dutchBlitzPlayerName', playerName);
        }
    }, [playerName]);

    // Switch to room view when joining a room
    useEffect(() => {
        if (currentRoom) {
            startTransition(() => {
                setView('room');
                setError(null);
            });
        }
    }, [currentRoom]);

    const handleCreateRoom = () => {
        if (!playerName.trim()) {
            setError('Please enter your name');
            return;
        }
        onCreateRoom(playerName.trim(), roomName.trim() || `${playerName}'s Game`, {
            noTypingMode,
            aiDifficulty,
        });
    };

    const handleJoinRoom = (roomId: string) => {
        if (!playerName.trim()) {
            setError('Please enter your name');
            return;
        }
        onJoinRoom(roomId, playerName.trim());
    };

    const currentPlayer = currentRoom?.players.find(p => p.id === playerId);
    const isHost = currentPlayer?.isHost ?? false;
    const allReady = currentRoom?.players.every(p => p.isReady || p.isAI) ?? false;
    const canStart = isHost && currentRoom && currentRoom.players.length >= 2 && allReady;

    // Main menu
    if (view === 'main') {
        return (
            <div className="min-h-screen bg-gradient-to-b from-gray-900 to-gray-800 flex items-center justify-center p-4">
                <div className="bg-gray-800 rounded-xl p-8 max-w-md w-full shadow-2xl border border-gray-700">
                    <h1 className="text-3xl font-bold text-white mb-2 text-center">
                        Dutch Blitz <span className="text-yellow-400">Typing</span>
                    </h1>
                    <p className="text-gray-400 text-center mb-8">Real-time card game</p>

                    <div className="space-y-4">
                        {/* Player Name Input */}
                        <div>
                            <label className="block text-sm font-medium text-gray-300 mb-2">
                                Your Name
                            </label>
                            <input
                                type="text"
                                value={playerName}
                                onChange={(e) => setPlayerName(e.target.value)}
                                placeholder="Enter your name..."
                                maxLength={20}
                                className="w-full px-4 py-3 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-yellow-500"
                            />
                        </div>

                        {error && (
                            <p className="text-red-400 text-sm">{error}</p>
                        )}

                        {/* Action Buttons */}
                        <button
                            onClick={() => setView('create')}
                            className="w-full py-3 bg-yellow-500 hover:bg-yellow-400 text-black font-bold rounded-lg transition-colors"
                        >
                            🎮 Create Room
                        </button>

                        <button
                            onClick={() => {
                                onRefreshRooms();
                                setView('join');
                            }}
                            className="w-full py-3 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg transition-colors"
                        >
                            🚪 Join Room
                        </button>

                        <div className="relative">
                            <div className="absolute inset-0 flex items-center">
                                <div className="w-full border-t border-gray-600"></div>
                            </div>
                            <div className="relative flex justify-center text-sm">
                                <span className="px-2 bg-gray-800 text-gray-400">or</span>
                            </div>
                        </div>

                        <button
                            onClick={() => setView('quickplay')}
                            className="w-full py-3 bg-gray-700 hover:bg-gray-600 text-gray-200 font-bold rounded-lg transition-colors"
                        >
                            🤖 Quick Play vs AI
                        </button>
                    </div>

                    <div className="mt-6 flex justify-center">
                        <ConnectionStatusIndicator isConnected={isConnected} />
                    </div>
                </div>
            </div>
        );
    }

    // Quick play view - settings for single player vs AI
    if (view === 'quickplay') {
        const handleQuickPlay = () => {
            if (!playerName.trim()) {
                setError('Please enter your name');
                return;
            }
            if (onQuickPlay) {
                onQuickPlay({ noTypingMode, aiDifficulty });
            }
        };

        return (
            <div className="min-h-screen bg-gradient-to-b from-gray-900 to-gray-800 flex items-center justify-center p-4">
                <div className="bg-gray-800 rounded-xl p-8 max-w-md w-full shadow-2xl border border-gray-700">
                    <button
                        onClick={() => setView('main')}
                        className="text-gray-400 hover:text-white mb-4 flex items-center gap-2"
                    >
                        ← Back
                    </button>

                    <h2 className="text-2xl font-bold text-white mb-2">Quick Play vs AI</h2>
                    <p className="text-gray-400 text-sm mb-6">Play against 3 AI opponents</p>

                    <div className="space-y-4">
                        {/* Game Settings */}
                        <div>
                            <h3 className="text-sm font-semibold text-gray-300 mb-3">Game Settings</h3>

                            {/* Typing Mode Toggle */}
                            <div className="flex items-center justify-between mb-4">
                                <div>
                                    <label className="text-sm text-gray-300">Spacebar Mode</label>
                                    <p className="text-xs text-gray-500">Press spacebar instead of typing</p>
                                </div>
                                <button
                                    onClick={() => setNoTypingMode(!noTypingMode)}
                                    className={`relative w-12 h-6 rounded-full transition-colors ${noTypingMode ? 'bg-yellow-500' : 'bg-gray-600'
                                        }`}
                                >
                                    <div
                                        className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-transform ${noTypingMode ? 'translate-x-7' : 'translate-x-1'
                                            }`}
                                    />
                                </button>
                            </div>

                            {/* AI Difficulty */}
                            <div>
                                <label className="block text-sm text-gray-300 mb-2">AI Difficulty</label>
                                <div className="flex gap-2">
                                    {(['easy', 'normal', 'hard'] as const).map((diff) => (
                                        <button
                                            key={diff}
                                            onClick={() => setAiDifficulty(diff)}
                                            className={`flex-1 py-2 px-3 rounded-lg text-sm font-medium transition-colors ${aiDifficulty === diff
                                                ? diff === 'easy'
                                                    ? 'bg-green-600 text-white'
                                                    : diff === 'normal'
                                                        ? 'bg-yellow-500 text-black'
                                                        : 'bg-red-600 text-white'
                                                : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                                                }`}
                                        >
                                            {diff.charAt(0).toUpperCase() + diff.slice(1)}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {error && (
                            <p className="text-red-400 text-sm">{error}</p>
                        )}

                        <button
                            onClick={handleQuickPlay}
                            disabled={!isConnected}
                            className="w-full py-3 bg-yellow-500 hover:bg-yellow-400 disabled:bg-gray-600 disabled:text-gray-400 text-black font-bold rounded-lg transition-colors"
                        >
                            🚀 Start Game
                        </button>
                    </div>

                    <div className="mt-6 flex justify-center">
                        <ConnectionStatusIndicator isConnected={isConnected} />
                    </div>
                </div>
            </div>
        );
    }

    // Create room view
    if (view === 'create') {
        return (
            <div className="min-h-screen bg-gradient-to-b from-gray-900 to-gray-800 flex items-center justify-center p-4">
                <div className="bg-gray-800 rounded-xl p-8 max-w-md w-full shadow-2xl border border-gray-700">
                    <button
                        onClick={() => setView('main')}
                        className="text-gray-400 hover:text-white mb-4 flex items-center gap-2"
                    >
                        ← Back
                    </button>

                    <h2 className="text-2xl font-bold text-white mb-6">Create Room</h2>

                    <div className="space-y-4">
                        <div>
                            <label className="block text-sm font-medium text-gray-300 mb-2">
                                Room Name (optional)
                            </label>
                            <input
                                type="text"
                                value={roomName}
                                onChange={(e) => setRoomName(e.target.value)}
                                placeholder={`${playerName || 'Your'}'s Game`}
                                maxLength={30}
                                className="w-full px-4 py-3 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-yellow-500"
                            />
                        </div>

                        {/* Game Settings */}
                        <div className="border-t border-gray-600 pt-4">
                            <h3 className="text-sm font-semibold text-gray-300 mb-3">Game Settings</h3>

                            {/* Typing Mode Toggle */}
                            <div className="flex items-center justify-between mb-4">
                                <div>
                                    <label className="text-sm text-gray-300">Spacebar Mode</label>
                                    <p className="text-xs text-gray-500">Press spacebar instead of typing</p>
                                </div>
                                <button
                                    onClick={() => setNoTypingMode(!noTypingMode)}
                                    className={`relative w-12 h-6 rounded-full transition-colors ${noTypingMode ? 'bg-yellow-500' : 'bg-gray-600'
                                        }`}
                                >
                                    <div
                                        className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-transform ${noTypingMode ? 'translate-x-7' : 'translate-x-1'
                                            }`}
                                    />
                                </button>
                            </div>

                            {/* AI Difficulty */}
                            <div>
                                <label className="block text-sm text-gray-300 mb-2">AI Difficulty</label>
                                <div className="flex gap-2">
                                    {(['easy', 'normal', 'hard'] as const).map((diff) => (
                                        <button
                                            key={diff}
                                            onClick={() => setAiDifficulty(diff)}
                                            className={`flex-1 py-2 px-3 rounded-lg text-sm font-medium transition-colors ${aiDifficulty === diff
                                                ? diff === 'easy'
                                                    ? 'bg-green-600 text-white'
                                                    : diff === 'normal'
                                                        ? 'bg-yellow-500 text-black'
                                                        : 'bg-red-600 text-white'
                                                : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                                                }`}
                                        >
                                            {diff.charAt(0).toUpperCase() + diff.slice(1)}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {error && (
                            <p className="text-red-400 text-sm">{error}</p>
                        )}

                        <button
                            onClick={handleCreateRoom}
                            disabled={!isConnected}
                            className="w-full py-3 bg-yellow-500 hover:bg-yellow-400 disabled:bg-gray-600 disabled:text-gray-400 text-black font-bold rounded-lg transition-colors"
                        >
                            Create Room
                        </button>
                    </div>

                    <div className="mt-6 flex justify-center">
                        <ConnectionStatusIndicator isConnected={isConnected} />
                    </div>
                </div>
            </div>
        );
    }

    // Join room view
    if (view === 'join') {
        return (
            <div className="min-h-screen bg-gradient-to-b from-gray-900 to-gray-800 flex items-center justify-center p-4">
                <div className="bg-gray-800 rounded-xl p-8 max-w-lg w-full shadow-2xl border border-gray-700">
                    <button
                        onClick={() => setView('main')}
                        className="text-gray-400 hover:text-white mb-4 flex items-center gap-2"
                    >
                        ← Back
                    </button>

                    <div className="flex justify-between items-center mb-6">
                        <h2 className="text-2xl font-bold text-white">Join Room</h2>
                        <button
                            onClick={onRefreshRooms}
                            className="text-sm text-blue-400 hover:text-blue-300"
                        >
                            🔄 Refresh
                        </button>
                    </div>

                    {error && (
                        <p className="text-red-400 text-sm mb-4">{error}</p>
                    )}

                    {availableRooms.length === 0 ? (
                        <div className="text-center py-8 text-gray-400">
                            <p className="text-4xl mb-4">🏠</p>
                            <p>No rooms available</p>
                            <p className="text-sm mt-2">Create one or wait for others</p>
                        </div>
                    ) : (
                        <div className="space-y-3 max-h-80 overflow-y-auto">
                            {availableRooms.map(room => (
                                <div
                                    key={room.id}
                                    className="bg-gray-700 rounded-lg p-4 flex justify-between items-center"
                                >
                                    <div>
                                        <h3 className="font-semibold text-white">{room.name}</h3>
                                        <p className="text-sm text-gray-400">
                                            {room.players.length}/{room.maxPlayers} players • Code: {room.id}
                                        </p>
                                    </div>
                                    <button
                                        onClick={() => handleJoinRoom(room.id)}
                                        disabled={!isConnected}
                                        className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:bg-gray-600 text-white font-semibold rounded-lg transition-colors"
                                    >
                                        Join
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Direct join by code */}
                    <div className="mt-6 pt-6 border-t border-gray-600">
                        <JoinByCode onJoin={handleJoinRoom} />
                    </div>

                    <div className="mt-6 flex justify-center">
                        <ConnectionStatusIndicator isConnected={isConnected} />
                    </div>
                </div>
            </div>
        );
    }

    // Room view (waiting room)
    if (view === 'room' && currentRoom) {
        return (
            <div className="min-h-screen bg-gradient-to-b from-gray-900 to-gray-800 flex items-center justify-center p-4">
                <div className="bg-gray-800 rounded-xl p-8 max-w-lg w-full shadow-2xl border border-gray-700">
                    <div className="flex justify-between items-start mb-6">
                        <div>
                            <h2 className="text-2xl font-bold text-white">{currentRoom.name}</h2>
                            <p className="text-gray-400 text-sm">
                                Room Code: <span className="font-mono text-yellow-400">{currentRoom.id}</span>
                            </p>
                        </div>
                        <button
                            onClick={() => {
                                onLeaveRoom();
                                setView('main');
                            }}
                            className="text-gray-400 hover:text-red-400 text-sm"
                        >
                            Leave
                        </button>
                    </div>

                    {/* Game settings display */}
                    {currentRoom.gameSettings && (
                        <div className="bg-gray-700/50 rounded-lg p-3 mb-4 text-sm">
                            <div className="flex gap-4 text-gray-300">
                                <span>Mode: {currentRoom.gameSettings.noTypingMode ? '⌨️ Spacebar' : '⌨️ Typing'}</span>
                                <span>AI: {currentRoom.gameSettings.aiDifficulty}</span>
                            </div>
                        </div>
                    )}

                    {/* Share link */}
                    <div className="bg-gray-700 rounded-lg p-3 mb-6">
                        <p className="text-xs text-gray-400 mb-1">Share this link:</p>
                        <div className="flex gap-2">
                            <input
                                type="text"
                                readOnly
                                value={`${typeof window !== 'undefined' ? window.location.origin : ''}/room/${currentRoom.id}`}
                                className="flex-1 px-2 py-1 bg-gray-800 rounded text-sm text-gray-300 font-mono"
                            />
                            <button
                                onClick={() => {
                                    navigator.clipboard.writeText(
                                        `${window.location.origin}/room/${currentRoom.id}`
                                    );
                                    setCopyToast(true);
                                    setTimeout(() => setCopyToast(false), 2000);
                                }}
                                className="px-3 py-1 bg-gray-600 hover:bg-gray-500 text-white text-sm rounded transition-colors"
                            >
                                {copyToast ? '✓ Copied!' : 'Copy'}
                            </button>
                        </div>
                    </div>

                    {/* Players list */}
                    <div className="mb-6">
                        <h3 className="text-sm font-semibold text-gray-300 mb-3">
                            Players ({currentRoom.players.length}/4)
                        </h3>
                        <div className="space-y-2">
                            {currentRoom.players.map((player) => (
                                <PlayerRow
                                    key={player.id}
                                    player={player}
                                    isCurrentPlayer={player.id === playerId}
                                    isHost={isHost}
                                    onRemove={player.isAI ? () => onRemoveAI(player.id) : undefined}
                                />
                            ))}

                            {/* Add AI button */}
                            {isHost && currentRoom.players.length < 4 && (
                                <button
                                    onClick={onAddAI}
                                    className="w-full py-2 border-2 border-dashed border-gray-600 hover:border-gray-500 text-gray-400 hover:text-gray-300 rounded-lg transition-colors"
                                >
                                    + Add AI Player
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Ready / Start buttons */}
                    <div className="space-y-3">
                        {!isHost && currentPlayer && (
                            <button
                                onClick={() => onSetReady(!currentPlayer.isReady)}
                                className={`w-full py-3 font-bold rounded-lg transition-colors ${currentPlayer.isReady
                                    ? 'bg-green-600 hover:bg-green-500 text-white'
                                    : 'bg-gray-600 hover:bg-gray-500 text-white'
                                    }`}
                            >
                                {currentPlayer.isReady ? '✓ Ready!' : 'Click when Ready'}
                            </button>
                        )}

                        {isHost && (
                            <button
                                onClick={onStartGame}
                                disabled={!canStart}
                                className="w-full py-3 bg-yellow-500 hover:bg-yellow-400 disabled:bg-gray-600 disabled:text-gray-400 text-black font-bold rounded-lg transition-colors"
                            >
                                {currentRoom.players.length < 2
                                    ? 'Need 2+ players'
                                    : !allReady
                                        ? 'Waiting for players...'
                                        : '🚀 Start Game'}
                            </button>
                        )}
                    </div>

                    <div className="mt-6 flex justify-center">
                        <ConnectionStatusIndicator isConnected={isConnected} />
                    </div>
                </div>
            </div>
        );
    }

    return null;
}

// Player row component
function PlayerRow({
    player,
    isCurrentPlayer,
    isHost,
    onRemove,
}: {
    player: RoomPlayer;
    isCurrentPlayer: boolean;
    isHost: boolean;
    onRemove?: () => void;
}) {
    return (
        <div
            className={`flex items-center justify-between p-3 rounded-lg ${isCurrentPlayer ? 'bg-blue-900/30 border border-blue-700' : 'bg-gray-700'
                }`}
        >
            <div className="flex items-center gap-3">
                <span className="text-2xl">{SYMBOL_EMOJIS[player.symbol]}</span>
                <div>
                    <span className="text-white font-medium">
                        {player.name}
                        {isCurrentPlayer && <span className="text-blue-400 text-sm ml-2">(You)</span>}
                        {player.isHost && <span className="text-yellow-400 text-sm ml-2">👑</span>}
                    </span>
                    {player.isAI && (
                        <span className="block text-xs text-gray-400">AI Player</span>
                    )}
                </div>
            </div>
            <div className="flex items-center gap-2">
                {!player.isConnected && (
                    <span className="text-xs text-yellow-400">Reconnecting...</span>
                )}
                {player.isReady && (
                    <span className="text-green-400 text-sm">✓ Ready</span>
                )}
                {isHost && player.isAI && onRemove && (
                    <button
                        onClick={onRemove}
                        className="text-red-400 hover:text-red-300 text-sm"
                    >
                        ✕
                    </button>
                )}
            </div>
        </div>
    );
}

// Join by code component
function JoinByCode({ onJoin }: { onJoin: (roomId: string) => void }) {
    const [code, setCode] = useState('');

    return (
        <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">
                Or join by room code:
            </label>
            <div className="flex gap-2">
                <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder="ABCD12"
                    maxLength={6}
                    className="flex-1 px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono uppercase"
                />
                <button
                    onClick={() => code.length === 6 && onJoin(code)}
                    disabled={code.length !== 6}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:bg-gray-600 text-white font-semibold rounded-lg transition-colors"
                >
                    Join
                </button>
            </div>
        </div>
    );
}
