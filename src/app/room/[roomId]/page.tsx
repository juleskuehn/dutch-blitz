'use client';

import { Lobby, MultiplayerGameBoard } from '@/components';
import { useSocket } from '@/hooks/useSocket';
import { Room, SharedGameState } from '@/types/multiplayer';
import { useParams, useRouter } from 'next/navigation';
import { startTransition, useEffect, useRef, useState } from 'react';

export default function RoomPage() {
    const params = useParams();
    const router = useRouter();
    const roomId = params.roomId as string;

    const [availableRooms, setAvailableRooms] = useState<Room[]>([]);
    const [gameState, setGameState] = useState<SharedGameState | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [mounted, setMounted] = useState(false);
    const [isPaused, setIsPaused] = useState(false);
    const hasJoinedRef = useRef(false);

    // Player name - empty on server, load from localStorage on client
    const [playerName, setPlayerName] = useState('');
    const [nameInput, setNameInput] = useState('');

    // Mark as mounted on client
    useEffect(() => {
        startTransition(() => {
            setMounted(true);
        });
    }, []);

    // Load player name on mount (client only)
    useEffect(() => {
        if (mounted) {
            const saved = localStorage.getItem('dutchBlitzPlayerName');
            if (saved) {
                startTransition(() => {
                    setPlayerName(saved);
                    setNameInput(saved);
                });
            }
        }
    }, [mounted]);

    const socket = useSocket({
        onRoomList: (rooms) => setAvailableRooms(rooms),
        onGameStarted: (state) => setGameState(state),
        onGameStateSync: (state) => setGameState(state),
        onError: (msg) => {
            setError(msg);
            // If room not found, we'll show an error screen
        },
        onGamePaused: () => setIsPaused(true),
        onGameResumed: () => setIsPaused(false),
    });

    // Auto-join room from URL (only once)
    useEffect(() => {
        if (socket.isConnected && roomId && !socket.currentRoom && playerName && !hasJoinedRef.current) {
            hasJoinedRef.current = true;
            socket.joinRoom(roomId, playerName);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [socket.isConnected, roomId, socket.currentRoom, playerName, socket.joinRoom]);

    // Request game state if room is playing but we don't have state yet
    useEffect(() => {
        if (socket.currentRoom?.status === 'playing' && !gameState) {
            socket.requestSync();
        }
    }, [socket.currentRoom, gameState, socket]);

    // Handle "Room not found" error - show error screen with option to go home
    if (error === 'Room not found') {
        return (
            <div className="min-h-screen bg-gradient-to-b from-gray-900 to-gray-800 flex items-center justify-center p-4">
                <div className="bg-gray-800 rounded-xl p-8 max-w-md w-full shadow-2xl border border-gray-700 text-center">
                    <div className="text-6xl mb-4">🔍</div>
                    <h2 className="text-2xl font-bold text-white mb-4">
                        Room Not Found
                    </h2>
                    <p className="text-gray-400 mb-6">
                        The room <span className="font-mono text-yellow-400">{roomId}</span> doesn&apos;t exist or has been closed.
                    </p>
                    <div className="space-y-3">
                        <button
                            onClick={() => router.push('/')}
                            className="w-full py-3 bg-yellow-500 hover:bg-yellow-400 text-black font-bold rounded-lg transition-colors"
                        >
                            Go to Home
                        </button>
                        <button
                            onClick={() => {
                                setError(null);
                                hasJoinedRef.current = false;
                            }}
                            className="w-full py-3 bg-gray-600 hover:bg-gray-500 text-white font-bold rounded-lg transition-colors"
                        >
                            Try Again
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    // Show loading until mounted to prevent hydration mismatch
    if (!mounted) {
        return (
            <div className="min-h-screen bg-gradient-to-b from-gray-900 to-gray-800 flex items-center justify-center">
                <div className="text-white text-xl">Loading...</div>
            </div>
        );
    }

    // If game started, show game board
    if (gameState && socket.currentRoom && (socket.currentRoom.status === 'playing' || gameState.phase === 'playing' || gameState.phase === 'roundEnd')) {
        return (
            <MultiplayerGameBoard
                gameState={gameState}
                playerId={socket.playerId!}
                room={socket.currentRoom}
                onGameAction={socket.sendGameAction}
                onLeaveRoom={() => {
                    socket.leaveRoom();
                    router.push('/');
                }}
                onNextRound={socket.nextRound}
                onShuffleHands={socket.shuffleHands}
                onPauseGame={socket.pauseGame}
                onResumeGame={socket.resumeGame}
                isPaused={isPaused}
                onSetPaused={setIsPaused}
            />
        );
    }

    // If no name yet, prompt for it
    if (!playerName) {
        const handleJoinSubmit = () => {
            if (nameInput.trim()) {
                const name = nameInput.trim();
                setPlayerName(name);
                localStorage.setItem('dutchBlitzPlayerName', name);
            }
        };

        return (
            <div className="min-h-screen bg-gradient-to-b from-gray-900 to-gray-800 flex items-center justify-center p-4">
                <div className="bg-gray-800 rounded-xl p-8 max-w-md w-full shadow-2xl border border-gray-700">
                    <h2 className="text-2xl font-bold text-white mb-6 text-center">
                        Join Room {roomId}
                    </h2>
                    <div className="space-y-4">
                        <div>
                            <label className="block text-sm font-medium text-gray-300 mb-2">
                                Your Name
                            </label>
                            <input
                                type="text"
                                value={nameInput}
                                onChange={(e) => setNameInput(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        handleJoinSubmit();
                                    }
                                }}
                                placeholder="Enter your name..."
                                maxLength={20}
                                className="w-full px-4 py-3 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-yellow-500"
                                autoFocus
                            />
                        </div>
                        {error && <p className="text-red-400 text-sm">{error}</p>}
                        <button
                            onClick={handleJoinSubmit}
                            disabled={!nameInput.trim()}
                            className="w-full py-3 bg-yellow-500 hover:bg-yellow-400 disabled:bg-gray-600 disabled:text-gray-400 text-black font-bold rounded-lg transition-colors"
                        >
                            Join Room
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    // Show lobby/waiting room
    return (
        <Lobby
            isConnected={socket.isConnected}
            playerId={socket.playerId}
            currentRoom={socket.currentRoom}
            availableRooms={availableRooms}
            onCreateRoom={socket.createRoom}
            onJoinRoom={socket.joinRoom}
            onLeaveRoom={() => {
                socket.leaveRoom();
                router.push('/');
            }}
            onSetReady={socket.setReady}
            onAddAI={socket.addAI}
            onRemoveAI={socket.removeAI}
            onStartGame={socket.startGame}
            onRefreshRooms={socket.getRooms}
        />
    );
}
