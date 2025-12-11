/**
 * Multiplayer Types for Dutch Blitz
 * Room-based multiplayer with WebSocket sync
 */

import { ROOM_ID_CHARS, ROOM_ID_LENGTH } from '../lib/constants';
import { DeckSymbol, DutchPile, GamePhase, PlayerState } from './game';

// Room status
export type RoomStatus = 'waiting' | 'playing' | 'finished';

// Player in room (before game starts)
export interface RoomPlayer {
    id: string;
    name: string;
    symbol: DeckSymbol;
    isHost: boolean;
    isAI: boolean;
    isReady: boolean;
    isConnected: boolean;
}

// Room configuration
export interface Room {
    id: string;
    name: string;
    hostId: string;
    status: RoomStatus;
    players: RoomPlayer[];
    maxPlayers: number;
    createdAt: number;
    gameSettings: {
        noTypingMode: boolean;
        aiDifficulty: 'easy' | 'normal' | 'hard';
    };
}

// Shared game state for multiplayer (minimal sync state)
export interface SharedGameState {
    roomId: string;
    phase: GamePhase;
    players: PlayerState[];
    dutchPiles: DutchPile[];
    nextDutchLetter: string;
    currentRound: number;
    scores: Record<string, number>;
    roundWinner: string | null;
    lastActionTimestamp: number;
    lastProgressTimestamp: number; // Only updates on meaningful progress (not flips)
}

// Game action sent over WebSocket
export interface GameActionMessage {
    type: 'flipToWood' | 'playToDutch' | 'playToPost' | 'startDutchPile' | 'blitz';
    playerId: string;
    sourcePile?: string;
    sourceIndex?: number;
    targetIndex?: number;
    timestamp: number;
}

// WebSocket message types
export type ClientMessage =
    | { type: 'createRoom'; playerName: string; roomName: string; gameSettings?: { noTypingMode: boolean; aiDifficulty: 'easy' | 'normal' | 'hard' } }
    | { type: 'joinRoom'; roomId: string; playerName: string }
    | { type: 'leaveRoom' }
    | { type: 'setReady'; ready: boolean }
    | { type: 'startGame' }
    | { type: 'addAI' }
    | { type: 'removeAI'; playerId: string }
    | { type: 'gameAction'; action: GameActionMessage }
    | { type: 'requestSync' }
    | { type: 'nextRound' }
    | { type: 'getRooms' }
    | { type: 'shuffleHands' }
    | { type: 'pauseGame' }
    | { type: 'resumeGame' };

export type ServerMessage =
    | { type: 'roomCreated'; room: Room; playerId: string }
    | { type: 'roomJoined'; room: Room; playerId: string }
    | { type: 'roomUpdated'; room: Room }
    | { type: 'roomList'; rooms: Room[] }
    | { type: 'gameStarted'; gameState: SharedGameState }
    | { type: 'gameStateSync'; gameState: SharedGameState }
    | { type: 'gameAction'; action: GameActionMessage }
    | { type: 'playerJoined'; player: RoomPlayer }
    | { type: 'playerLeft'; playerId: string }
    | { type: 'roundEnded'; winnerId: string; scores: Record<string, number> }
    | { type: 'gamePaused'; pausedBy: string }
    | { type: 'gameResumed' }
    | { type: 'error'; message: string };

// Available deck symbols for assignment
export const DECK_SYMBOLS: DeckSymbol[] = ['carriage', 'bucket', 'plow', 'pump'];

// Generate a short room ID
export function generateRoomId(): string {
    let result = '';
    for (let i = 0; i < ROOM_ID_LENGTH; i++) {
        result += ROOM_ID_CHARS.charAt(Math.floor(Math.random() * ROOM_ID_CHARS.length));
    }
    return result;
}
