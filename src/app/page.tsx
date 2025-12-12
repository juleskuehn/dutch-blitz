'use client';

import { Lobby } from '@/components/Lobby';
import { useSocket } from '@/hooks/useSocket';
import { Room } from '@/types/multiplayer';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

export default function Home() {
  const router = useRouter();
  const [availableRooms, setAvailableRooms] = useState<Room[]>([]);

  const socket = useSocket({
    onRoomList: (rooms) => setAvailableRooms(rooms),
    onRoomCreated: (room) => {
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
    />
  );
}
