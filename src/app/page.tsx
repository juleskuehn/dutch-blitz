'use client';

import { GameBoard } from '@/components/GameBoard';
import { Lobby } from '@/components/Lobby';
import { useSocket } from '@/hooks/useSocket';
import { Room } from '@/types/multiplayer';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

export default function Home() {
  const router = useRouter();
  const [mode, setMode] = useState<'menu' | 'singleplayer' | 'multiplayer'>('menu');
  const [availableRooms, setAvailableRooms] = useState<Room[]>([]);

  const socket = useSocket({
    onRoomList: (rooms) => setAvailableRooms(rooms),
    onRoomCreated: (room) => {
      // Navigate to room page
      router.push(`/room/${room.id}`);
    },
    onRoomJoined: (room) => {
      router.push(`/room/${room.id}`);
    },
  });

  // Fetch rooms on mount when in menu
  useEffect(() => {
    if (mode === 'menu' && socket.isConnected) {
      socket.getRooms();
    }
  }, [mode, socket.isConnected, socket]);

  // Single player mode
  if (mode === 'singleplayer') {
    return <GameBoard />;
  }

  // Multiplayer lobby
  if (mode === 'multiplayer') {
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
          setMode('menu');
        }}
        onSetReady={socket.setReady}
        onAddAI={socket.addAI}
        onRemoveAI={socket.removeAI}
        onStartGame={socket.startGame}
        onRefreshRooms={socket.getRooms}
        onPlaySinglePlayer={() => setMode('singleplayer')}
      />
    );
  }

  // Main menu
  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-900 to-gray-800 flex items-center justify-center p-4">
      <div className="bg-gray-800 rounded-xl p-8 max-w-md w-full shadow-2xl border border-gray-700">
        <h1 className="text-4xl font-bold text-white mb-2 text-center">
          Dutch Blitz <span className="text-yellow-400">Typing</span>
        </h1>
        <p className="text-gray-400 text-center mb-8">A fast-paced card game</p>

        <div className="space-y-4">
          <button
            onClick={() => setMode('multiplayer')}
            className="w-full py-4 bg-yellow-500 hover:bg-yellow-400 text-black font-bold rounded-lg transition-colors text-lg"
          >
            🎮 Multiplayer
          </button>

          <button
            onClick={() => setMode('singleplayer')}
            className="w-full py-4 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg transition-colors text-lg"
          >
            🤖 Single Player (vs AI)
          </button>
        </div>

        {/* Connection status */}
        <div className="mt-6 flex justify-center">
          <div className={`flex items-center gap-2 text-sm ${socket.isConnected ? 'text-green-400' : 'text-yellow-400'}`}>
            <div className={`w-2 h-2 rounded-full ${socket.isConnected ? 'bg-green-400' : 'bg-yellow-400 animate-pulse'}`} />
            {socket.isConnected ? 'Online' : 'Connecting...'}
          </div>
        </div>

        {/* Available rooms preview */}
        {availableRooms.length > 0 && (
          <div className="mt-6 pt-6 border-t border-gray-700">
            <p className="text-gray-400 text-sm mb-3 text-center">
              {availableRooms.length} room{availableRooms.length > 1 ? 's' : ''} waiting for players
            </p>
            <button
              onClick={() => setMode('multiplayer')}
              className="w-full py-2 bg-gray-700 hover:bg-gray-600 text-gray-300 text-sm rounded-lg transition-colors"
            >
              Browse Rooms →
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
