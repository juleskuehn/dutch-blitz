'use client';

/**
 * Socket.io Client Hook
 * Manages WebSocket connection for multiplayer
 */

import { ClientMessage, GameActionMessage, Room, ServerMessage, SharedGameState } from '@/types/multiplayer';
import { useCallback, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';

interface UseSocketOptions {
    onRoomCreated?: (room: Room, playerId: string) => void;
    onRoomJoined?: (room: Room, playerId: string) => void;
    onRoomUpdated?: (room: Room) => void;
    onRoomList?: (rooms: Room[]) => void;
    onGameStarted?: (gameState: SharedGameState) => void;
    onGameStateSync?: (gameState: SharedGameState) => void;
    onGameAction?: (action: GameActionMessage) => void;
    onGamePaused?: (pausedBy: string) => void;
    onGameResumed?: () => void;
    onError?: (message: string) => void;
}

export function useSocket(options: UseSocketOptions = {}) {
    const socketRef = useRef<Socket | null>(null);
    const [isConnected, setIsConnected] = useState(false);
    const [playerId, setPlayerId] = useState<string | null>(null);
    const [currentRoom, setCurrentRoom] = useState<Room | null>(null);
    const optionsRef = useRef(options);

    // Update options ref
    useEffect(() => {
        optionsRef.current = options;
    }, [options]);

    useEffect(() => {
        // Connect to WebSocket server
        const socket = io({
            transports: ['websocket', 'polling'],
        });

        socketRef.current = socket;

        socket.on('connect', () => {
            console.log('Socket connected');
            setIsConnected(true);
        });

        socket.on('disconnect', () => {
            console.log('Socket disconnected');
            setIsConnected(false);
        });

        socket.on('message', (msg: ServerMessage) => {
            console.log('Received message:', msg.type);

            switch (msg.type) {
                case 'roomCreated':
                    setPlayerId(msg.playerId);
                    setCurrentRoom(msg.room);
                    optionsRef.current.onRoomCreated?.(msg.room, msg.playerId);
                    break;

                case 'roomJoined':
                    setPlayerId(msg.playerId);
                    setCurrentRoom(msg.room);
                    optionsRef.current.onRoomJoined?.(msg.room, msg.playerId);
                    break;

                case 'roomUpdated':
                    setCurrentRoom(msg.room);
                    optionsRef.current.onRoomUpdated?.(msg.room);
                    break;

                case 'roomList':
                    optionsRef.current.onRoomList?.(msg.rooms);
                    break;

                case 'gameStarted':
                    optionsRef.current.onGameStarted?.(msg.gameState);
                    break;

                case 'gameStateSync':
                    optionsRef.current.onGameStateSync?.(msg.gameState);
                    break;

                case 'gameAction':
                    optionsRef.current.onGameAction?.(msg.action);
                    break;

                case 'gamePaused':
                    optionsRef.current.onGamePaused?.(msg.pausedBy);
                    break;

                case 'gameResumed':
                    optionsRef.current.onGameResumed?.();
                    break;

                case 'error':
                    console.error('Server error:', msg.message);
                    optionsRef.current.onError?.(msg.message);
                    break;
            }
        });

        return () => {
            socket.disconnect();
        };
    }, []);

    const send = useCallback((msg: ClientMessage) => {
        if (socketRef.current?.connected) {
            socketRef.current.emit('message', msg);
        }
    }, []);

    const createRoom = useCallback((playerName: string, roomName: string, gameSettings?: { noTypingMode: boolean; aiDifficulty: 'easy' | 'normal' | 'hard' }) => {
        send({ type: 'createRoom', playerName, roomName, gameSettings });
    }, [send]);

    const joinRoom = useCallback((roomId: string, playerName: string) => {
        send({ type: 'joinRoom', roomId, playerName });
    }, [send]);

    const leaveRoom = useCallback(() => {
        send({ type: 'leaveRoom' });
        setCurrentRoom(null);
        setPlayerId(null);
    }, [send]);

    const setReady = useCallback((ready: boolean) => {
        send({ type: 'setReady', ready });
    }, [send]);

    const addAI = useCallback(() => {
        send({ type: 'addAI' });
    }, [send]);

    const removeAI = useCallback((aiPlayerId: string) => {
        send({ type: 'removeAI', playerId: aiPlayerId });
    }, [send]);

    const startGame = useCallback(() => {
        send({ type: 'startGame' });
    }, [send]);

    const sendGameAction = useCallback((action: GameActionMessage) => {
        send({ type: 'gameAction', action });
    }, [send]);

    const requestSync = useCallback(() => {
        send({ type: 'requestSync' });
    }, [send]);

    const nextRound = useCallback(() => {
        send({ type: 'nextRound' });
    }, [send]);

    const getRooms = useCallback(() => {
        send({ type: 'getRooms' });
    }, [send]);

    const shuffleHands = useCallback(() => {
        send({ type: 'shuffleHands' });
    }, [send]);

    const pauseGame = useCallback(() => {
        send({ type: 'pauseGame' });
    }, [send]);

    const resumeGame = useCallback(() => {
        send({ type: 'resumeGame' });
    }, [send]);

    return {
        isConnected,
        playerId,
        currentRoom,
        createRoom,
        joinRoom,
        leaveRoom,
        setReady,
        addAI,
        removeAI,
        startGame,
        sendGameAction,
        requestSync,
        nextRound,
        getRooms,
        shuffleHands,
        pauseGame,
        resumeGame,
    };
}
