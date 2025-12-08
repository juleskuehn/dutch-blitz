/**
 * Socket.io Server for Dutch Blitz Multiplayer
 * 
 * Handles room management and game state synchronization.
 * Run with: node server.js (after building)
 */

import { createServer } from 'http';
import next from 'next';
import { Server as SocketIOServer } from 'socket.io';
import { Card, CardColor, DeckSymbol, PlayerState } from './src/types/game';
import {
    ClientMessage,
    DECK_SYMBOLS,
    generateRoomId,
    Room,
    RoomPlayer,
    ServerMessage,
    SharedGameState
} from './src/types/multiplayer';

const dev = process.env.NODE_ENV !== 'production';
const hostname = 'localhost';
const port = parseInt(process.env.PORT || '3000', 10);

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

// In-memory storage (would be Redis in production)
const rooms: Map<string, Room> = new Map();
const gameStates: Map<string, SharedGameState> = new Map();
const playerSockets: Map<string, string> = new Map(); // socketId -> playerId
const playerRooms: Map<string, string> = new Map(); // playerId -> roomId

// AI names
const AI_NAMES = ['Bot Alice', 'Bot Bob', 'Bot Carol', 'Bot Dave'];

function getNextAvailableSymbol(room: Room): DeckSymbol | null {
    const usedSymbols = new Set(room.players.map(p => p.symbol));
    return DECK_SYMBOLS.find(s => !usedSymbols.has(s)) || null;
}

function createDeck(symbol: DeckSymbol): Card[] {
    const colors: CardColor[] = ['red', 'blue', 'yellow', 'green'];
    const cards: Card[] = [];

    for (const color of colors) {
        for (let num = 1; num <= 10; num++) {
            cards.push({
                id: `${symbol}-${color}-${num}`,
                color,
                number: num,
                gender: (color === 'red' || color === 'blue') ? 'boy' : 'girl',
                symbol,
            });
        }
    }

    // Shuffle
    for (let i = cards.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [cards[i], cards[j]] = [cards[j], cards[i]];
    }

    return cards;
}

function initializePlayerState(player: RoomPlayer): PlayerState {
    const deck = createDeck(player.symbol);

    return {
        id: player.id,
        name: player.name,
        symbol: player.symbol,
        isHuman: !player.isAI,
        isAI: player.isAI,
        blitzPile: deck.slice(0, 10),
        postPiles: [
            [deck[10]],
            [deck[11]],
            [deck[12]],
        ],
        woodPile: [],
        hand: deck.slice(13),
        cardsPlayedToDutch: 0,
    };
}

function initializeGameState(room: Room): SharedGameState {
    return {
        roomId: room.id,
        phase: 'playing',
        players: room.players.map(p => initializePlayerState(p)),
        dutchPiles: [],
        nextDutchLetter: 'a',
        currentRound: 1,
        scores: Object.fromEntries(room.players.map(p => [p.id, 0])),
        roundWinner: null,
        lastActionTimestamp: Date.now(),
    };
}

app.prepare().then(() => {
    const httpServer = createServer((req, res) => {
        handle(req, res);
    });

    const io = new SocketIOServer(httpServer, {
        cors: {
            origin: '*',
            methods: ['GET', 'POST'],
        },
    });

    io.on('connection', (socket) => {
        console.log('Client connected:', socket.id);
        let currentPlayerId: string | null = null;
        let currentRoomId: string | null = null;

        socket.on('message', (msg: ClientMessage) => {
            try {
                handleMessage(socket, msg);
            } catch (error) {
                console.error('Error handling message:', error);
                socket.emit('message', { type: 'error', message: 'Internal server error' } as ServerMessage);
            }
        });

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        function handleMessage(socket: any, msg: ClientMessage) {
            switch (msg.type) {
                case 'getRooms': {
                    const availableRooms = Array.from(rooms.values())
                        .filter(r => r.status === 'waiting')
                        .slice(0, 20);
                    socket.emit('message', { type: 'roomList', rooms: availableRooms } as ServerMessage);
                    break;
                }

                case 'createRoom': {
                    // If already in a room, leave it first
                    if (currentRoomId && currentPlayerId) {
                        const oldRoom = rooms.get(currentRoomId);
                        if (oldRoom) {
                            oldRoom.players = oldRoom.players.filter(p => p.id !== currentPlayerId);
                            if (oldRoom.players.length === 0) {
                                rooms.delete(currentRoomId);
                                gameStates.delete(currentRoomId);
                            }
                            socket.leave(currentRoomId);
                        }
                        playerSockets.delete(socket.id);
                        playerRooms.delete(currentPlayerId);
                    }

                    const roomId = generateRoomId();
                    const playerId = `player-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
                    const symbol = DECK_SYMBOLS[0];

                    const player: RoomPlayer = {
                        id: playerId,
                        name: msg.playerName,
                        symbol,
                        isHost: true,
                        isAI: false,
                        isReady: true,
                        isConnected: true,
                    };

                    const room: Room = {
                        id: roomId,
                        name: msg.roomName || `${msg.playerName}'s Game`,
                        hostId: playerId,
                        status: 'waiting',
                        players: [player],
                        maxPlayers: 4,
                        createdAt: Date.now(),
                        gameSettings: {
                            noTypingMode: false,
                            aiDifficulty: 'normal',
                        },
                    };

                    rooms.set(roomId, room);
                    currentPlayerId = playerId;
                    currentRoomId = roomId;
                    playerSockets.set(socket.id, playerId);
                    playerRooms.set(playerId, roomId);

                    socket.join(roomId);
                    socket.emit('message', { type: 'roomCreated', room, playerId } as ServerMessage);

                    // Broadcast updated room list
                    io.emit('message', {
                        type: 'roomList',
                        rooms: Array.from(rooms.values()).filter(r => r.status === 'waiting')
                    } as ServerMessage);
                    break;
                }

                case 'joinRoom': {
                    const room = rooms.get(msg.roomId);
                    if (!room) {
                        socket.emit('message', { type: 'error', message: 'Room not found' } as ServerMessage);
                        return;
                    }

                    // Check if this is a reconnection (player already in room with same name)
                    const existingPlayer = room.players.find(p => p.name === msg.playerName && !p.isAI);
                    if (existingPlayer) {
                        // Reconnection - update the player's connection status and socket
                        existingPlayer.isConnected = true;
                        currentPlayerId = existingPlayer.id;
                        currentRoomId = msg.roomId;
                        playerSockets.set(socket.id, existingPlayer.id);
                        playerRooms.set(existingPlayer.id, msg.roomId);

                        socket.join(msg.roomId);
                        socket.emit('message', { type: 'roomJoined', room, playerId: existingPlayer.id } as ServerMessage);
                        io.to(msg.roomId).emit('message', { type: 'roomUpdated', room } as ServerMessage);
                        return;
                    }

                    if (room.status !== 'waiting') {
                        socket.emit('message', { type: 'error', message: 'Game already started' } as ServerMessage);
                        return;
                    }
                    if (room.players.length >= room.maxPlayers) {
                        socket.emit('message', { type: 'error', message: 'Room is full' } as ServerMessage);
                        return;
                    }

                    const symbol = getNextAvailableSymbol(room);
                    if (!symbol) {
                        socket.emit('message', { type: 'error', message: 'No available slots' } as ServerMessage);
                        return;
                    }

                    const playerId = `player-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
                    const player: RoomPlayer = {
                        id: playerId,
                        name: msg.playerName,
                        symbol,
                        isHost: false,
                        isAI: false,
                        isReady: false,
                        isConnected: true,
                    };

                    room.players.push(player);
                    currentPlayerId = playerId;
                    currentRoomId = msg.roomId;
                    playerSockets.set(socket.id, playerId);
                    playerRooms.set(playerId, msg.roomId);

                    socket.join(msg.roomId);
                    socket.emit('message', { type: 'roomJoined', room, playerId } as ServerMessage);
                    io.to(msg.roomId).emit('message', { type: 'roomUpdated', room } as ServerMessage);

                    // Broadcast updated room list
                    io.emit('message', {
                        type: 'roomList',
                        rooms: Array.from(rooms.values()).filter(r => r.status === 'waiting')
                    } as ServerMessage);
                    break;
                }

                case 'leaveRoom': {
                    if (!currentRoomId || !currentPlayerId) return;

                    const room = rooms.get(currentRoomId);
                    if (!room) return;

                    room.players = room.players.filter(p => p.id !== currentPlayerId);

                    if (room.players.length === 0) {
                        rooms.delete(currentRoomId);
                        gameStates.delete(currentRoomId);
                    } else {
                        // Assign new host if needed
                        if (room.hostId === currentPlayerId) {
                            const newHost = room.players.find(p => !p.isAI);
                            if (newHost) {
                                newHost.isHost = true;
                                room.hostId = newHost.id;
                            }
                        }
                        io.to(currentRoomId).emit('message', { type: 'roomUpdated', room } as ServerMessage);
                    }

                    socket.leave(currentRoomId);
                    playerSockets.delete(socket.id);
                    playerRooms.delete(currentPlayerId);
                    currentRoomId = null;
                    currentPlayerId = null;

                    // Broadcast updated room list
                    io.emit('message', {
                        type: 'roomList',
                        rooms: Array.from(rooms.values()).filter(r => r.status === 'waiting')
                    } as ServerMessage);
                    break;
                }

                case 'setReady': {
                    if (!currentRoomId || !currentPlayerId) return;

                    const room = rooms.get(currentRoomId);
                    if (!room) return;

                    const player = room.players.find(p => p.id === currentPlayerId);
                    if (player) {
                        player.isReady = msg.ready;
                        io.to(currentRoomId).emit('message', { type: 'roomUpdated', room } as ServerMessage);
                    }
                    break;
                }

                case 'addAI': {
                    if (!currentRoomId || !currentPlayerId) return;

                    const room = rooms.get(currentRoomId);
                    if (!room || room.hostId !== currentPlayerId) return;
                    if (room.players.length >= room.maxPlayers) return;

                    const symbol = getNextAvailableSymbol(room);
                    if (!symbol) return;

                    const aiCount = room.players.filter(p => p.isAI).length;
                    const aiPlayer: RoomPlayer = {
                        id: `ai-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
                        name: AI_NAMES[aiCount] || `Bot ${aiCount + 1}`,
                        symbol,
                        isHost: false,
                        isAI: true,
                        isReady: true,
                        isConnected: true,
                    };

                    room.players.push(aiPlayer);
                    io.to(currentRoomId).emit('message', { type: 'roomUpdated', room } as ServerMessage);
                    break;
                }

                case 'removeAI': {
                    if (!currentRoomId || !currentPlayerId) return;

                    const room = rooms.get(currentRoomId);
                    if (!room || room.hostId !== currentPlayerId) return;

                    const aiPlayer = room.players.find(p => p.id === msg.playerId && p.isAI);
                    if (aiPlayer) {
                        room.players = room.players.filter(p => p.id !== msg.playerId);
                        io.to(currentRoomId).emit('message', { type: 'roomUpdated', room } as ServerMessage);
                    }
                    break;
                }

                case 'startGame': {
                    if (!currentRoomId || !currentPlayerId) return;

                    const room = rooms.get(currentRoomId);
                    if (!room || room.hostId !== currentPlayerId) return;
                    if (room.players.length < 2) {
                        socket.emit('message', { type: 'error', message: 'Need at least 2 players' } as ServerMessage);
                        return;
                    }

                    const allReady = room.players.every(p => p.isReady || p.isAI);
                    if (!allReady) {
                        socket.emit('message', { type: 'error', message: 'Not all players are ready' } as ServerMessage);
                        return;
                    }

                    room.status = 'playing';
                    const gameState = initializeGameState(room);
                    gameStates.set(currentRoomId, gameState);

                    io.to(currentRoomId).emit('message', { type: 'gameStarted', gameState } as ServerMessage);

                    // Broadcast updated room list
                    io.emit('message', {
                        type: 'roomList',
                        rooms: Array.from(rooms.values()).filter(r => r.status === 'waiting')
                    } as ServerMessage);
                    break;
                }

                case 'gameAction': {
                    if (!currentRoomId) return;

                    // Broadcast action to all players in room
                    io.to(currentRoomId).emit('message', { type: 'gameAction', action: msg.action } as ServerMessage);
                    break;
                }

                case 'requestSync': {
                    if (!currentRoomId) return;

                    const gameState = gameStates.get(currentRoomId);
                    if (gameState) {
                        socket.emit('message', { type: 'gameStateSync', gameState } as ServerMessage);
                    }
                    break;
                }

                case 'nextRound': {
                    if (!currentRoomId || !currentPlayerId) return;

                    const room = rooms.get(currentRoomId);
                    if (!room || room.hostId !== currentPlayerId) return;

                    const gameState = gameStates.get(currentRoomId);
                    if (!gameState) return;

                    // Reinitialize for next round
                    const newGameState: SharedGameState = {
                        ...gameState,
                        phase: 'playing',
                        players: room.players.map(p => initializePlayerState(p)),
                        dutchPiles: [],
                        nextDutchLetter: 'a',
                        currentRound: gameState.currentRound + 1,
                        roundWinner: null,
                        lastActionTimestamp: Date.now(),
                    };

                    gameStates.set(currentRoomId, newGameState);
                    io.to(currentRoomId).emit('message', { type: 'gameStarted', gameState: newGameState } as ServerMessage);
                    break;
                }
            }
        }

        socket.on('disconnect', () => {
            console.log('Client disconnected:', socket.id);
            const playerId = playerSockets.get(socket.id);
            if (playerId) {
                const roomId = playerRooms.get(playerId);
                if (roomId) {
                    const room = rooms.get(roomId);
                    if (room) {
                        const player = room.players.find(p => p.id === playerId);
                        if (player) {
                            player.isConnected = false;
                            io.to(roomId).emit('message', { type: 'roomUpdated', room } as ServerMessage);

                            // After 30 seconds, remove disconnected player
                            setTimeout(() => {
                                const currentRoom = rooms.get(roomId);
                                if (currentRoom) {
                                    const disconnectedPlayer = currentRoom.players.find(p => p.id === playerId && !p.isConnected);
                                    if (disconnectedPlayer) {
                                        currentRoom.players = currentRoom.players.filter(p => p.id !== playerId);
                                        if (currentRoom.players.length === 0) {
                                            rooms.delete(roomId);
                                            gameStates.delete(roomId);
                                        } else {
                                            io.to(roomId).emit('message', { type: 'roomUpdated', room: currentRoom } as ServerMessage);
                                        }
                                    }
                                }
                                playerRooms.delete(playerId);
                            }, 30000);
                        }
                    }
                }
                playerSockets.delete(socket.id);
            }
        });
    });

    httpServer.listen(port, () => {
        console.log(`> Ready on http://${hostname}:${port}`);
    });
});
