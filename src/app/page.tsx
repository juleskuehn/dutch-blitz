'use client';

import { Lobby } from '@/components/Lobby';
import { useSocket } from '@/hooks/useSocket';
import { Room } from '@/types/multiplayer';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

interface GameSettings {
  noTypingMode: boolean;
  aiDifficulty: 'easy' | 'normal' | 'hard';
}

export default function Home() {
  const router = useRouter();
  const [availableRooms, setAvailableRooms] = useState<Room[]>([]);
  const quickPlaySettingsRef = useRef<GameSettings | null>(null);

  const socket = useSocket({
    onRoomList: (rooms) => setAvailableRooms(rooms),
    onRoomCreated: (room) => {
      // If this was a quick play, add AIs and start
      if (quickPlaySettingsRef.current) {
        // Add 3 AI players
        socket.addAI();
        socket.addAI();
        socket.addAI();
        // Small delay to ensure AIs are added before starting
        setTimeout(() => {
          socket.startGame();
          quickPlaySettingsRef.current = null;
        }, 100);
      }
      // Navigate to room page
      router.push(`/room/${room.id}`);
    },
    onRoomJoined: (room) => {
      router.push(`/room/${room.id}`);
    },
  });

  // Fetch rooms on mount
  useEffect(() => {
    if (socket.isConnected) {
      socket.getRooms();
    }
  }, [socket.isConnected, socket]);

  // Handle quick play - creates room with 3 AIs and auto-starts
  const handleQuickPlay = (settings: GameSettings) => {
    const savedName = typeof window !== 'undefined'
      ? localStorage.getItem('dutchBlitzPlayerName') || 'Player'
      : 'Player';

    quickPlaySettingsRef.current = settings;
    socket.createRoom(savedName, 'Quick Play', settings);
  };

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
      }}
      onSetReady={socket.setReady}
      onAddAI={socket.addAI}
      onRemoveAI={socket.removeAI}
      onStartGame={socket.startGame}
      onRefreshRooms={socket.getRooms}
      onQuickPlay={handleQuickPlay}
    />
  );
}
