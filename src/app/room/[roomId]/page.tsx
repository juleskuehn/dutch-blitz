'use client';

import { Lobby, MultiplayerGameBoard } from '@/components';
import { useSocket } from '@/hooks/useSocket';
import { Room, SharedGameState } from '@/types/multiplayer';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';

export default function RoomPage() {
    const params = useParams();
    const router = useRouter();
    const roomId = params.roomId as string;

    const [availableRooms, setAvailableRooms] = useState<Room[]>([]);
    const [gameState, setGameState] = useState<SharedGameState | null>(null);
    const [error, setError] = useState<string | null>(null);
    const hasJoinedRef = useRef(false);

    // Initialize player name from localStorage (only runs once on client)
    const initialPlayerName = useMemo(() => {
        if (typeof window === 'undefined') return '';
        return localStorage.getItem('dutchBlitzPlayerName') || '';
    }, []);
    const [playerName, setPlayerName] = useState(initialPlayerName);

    const socket = useSocket({
        onRoomList: (rooms) => setAvailableRooms(rooms),
        onGameStarted: (state) => setGameState(state),
        onGameStateSync: (state) => setGameState(state),
        onError: (msg) => setError(msg),
    });

    // Auto-join room from URL (only once)
    useEffect(() => {
        if (socket.isConnected && roomId && !socket.currentRoom && playerName && !hasJoinedRef.current) {
            hasJoinedRef.current = true;
            socket.joinRoom(roomId, playerName);
        }
    }, [socket.isConnected, roomId, socket.currentRoom, playerName, socket.joinRoom]);

    // If game started, show game board
    if (gameState && socket.currentRoom?.status === 'playing') {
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
            />
        );
    }

    // If no name yet, prompt for it
    if (!playerName) {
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
                                onChange={(e) => {
                                    const name = e.target.value;
                                    setPlayerName(name);
                                    localStorage.setItem('dutchBlitzPlayerName', name);
                                }}
                                placeholder="Enter your name..."
                                maxLength={20}
                                className="w-full px-4 py-3 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-yellow-500"
                                autoFocus
                            />
                        </div>
                        {error && <p className="text-red-400 text-sm">{error}</p>}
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
            onPlaySinglePlayer={() => router.push('/')}
        />
    );
}
