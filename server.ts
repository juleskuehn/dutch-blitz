/**
 * Socket.io Server for Dutch Blitz Multiplayer
 * 
 * Handles room management and game state synchronization.
 * Run with: node server.js (after building)
 */

import { createServer } from 'http';
import next from 'next';
import { Server as SocketIOServer } from 'socket.io';
import {
    AI_DIFFICULTY_SETTINGS,
    AI_FLIP_DELAY_MULTIPLIER,
    AI_MIN_DELAY_MS,
    AI_MISS_OPPORTUNITY_CHANCE,
    AI_NAMES,
    AI_PRIORITY_CARD_DELAY_MULTIPLIER,
    AI_REACTION_TIME_SETTINGS,
    DISCONNECTED_PLAYER_TIMEOUT_MS,
    MAX_DUTCH_PILES,
    MIN_PLAYERS_TO_START,
} from './src/lib/constants';
import { computeFlipToWood } from './src/lib/shared';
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
const pausedRooms: Set<string> = new Set(); // Rooms that are currently paused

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
        lastProgressTimestamp: Date.now(),
    };
}

// ========== AI Logic for Server-Side Bot Players ==========

// Store AI intervals per room
const aiIntervals: Map<string, NodeJS.Timeout[]> = new Map();

// Track game state version each AI has "seen" (to add reaction time when state changes)
// Key format: `${roomId}:${playerId}`
const aiLastSeenStateVersion: Map<string, number> = new Map();
// Track the current state version per room (increments whenever game state changes)
const roomStateVersions: Map<string, number> = new Map();

function getAIDelay(baseDelay: number, stdDev: number): number {
    // Box-Muller transform for normal distribution
    const u1 = Math.random();
    const u2 = Math.random();
    const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    return Math.max(AI_MIN_DELAY_MS, Math.round(baseDelay + z * stdDev));
}

function getReactionDelay(difficultyKey: keyof typeof AI_REACTION_TIME_SETTINGS): number {
    const settings = AI_REACTION_TIME_SETTINGS[difficultyKey];
    return getAIDelay(settings.baseReactionTime, settings.reactionStdDev);
}

// Increment room state version (call this whenever game state changes from non-AI actions)
function incrementRoomStateVersion(roomId: string): void {
    const current = roomStateVersions.get(roomId) || 0;
    roomStateVersions.set(roomId, current + 1);
}

// Get valid moves for an AI player
interface ValidMove {
    sourcePile: 'blitz' | 'post' | 'wood';
    sourceIndex: number;
    targetType: 'dutch' | 'post';
    targetIndex: number;
    priority: number;
    card: Card;
}

function getTopCard(player: PlayerState, pile: 'blitz' | 'post' | 'wood', index: number): Card | null {
    if (pile === 'blitz') {
        return player.blitzPile.length > 0 ? player.blitzPile[player.blitzPile.length - 1] : null;
    } else if (pile === 'wood') {
        return player.woodPile.length > 0 ? player.woodPile[player.woodPile.length - 1] : null;
    } else {
        const postPile = player.postPiles[index];
        return postPile && postPile.length > 0 ? postPile[postPile.length - 1] : null;
    }
}

function canPlayToDutch(card: Card, dutchPiles: SharedGameState['dutchPiles'], targetIndex: number): boolean {
    if (targetIndex === -1) {
        // Starting new pile - must be a 1
        return card.number === 1;
    }
    const pile = dutchPiles[targetIndex];
    if (!pile || pile.cards.length === 0) return false;
    const topCard = pile.cards[pile.cards.length - 1];
    return topCard.color === card.color && topCard.number === card.number - 1;
}

function canPlayToPost(card: Card, player: PlayerState, targetIndex: number): boolean {
    const targetPile = player.postPiles[targetIndex];
    if (!targetPile || targetPile.length === 0) return true; // Empty pile, any card goes
    const topCard = targetPile[targetPile.length - 1];
    // Must be opposite gender and one lower
    const cardGender = (card.color === 'red' || card.color === 'blue') ? 'boy' : 'girl';
    const topGender = (topCard.color === 'red' || topCard.color === 'blue') ? 'boy' : 'girl';
    return cardGender !== topGender && card.number === topCard.number - 1;
}

function getValidMovesForAI(state: SharedGameState, playerId: string): ValidMove[] {
    const player = state.players.find(p => p.id === playerId);
    if (!player) return [];

    const moves: ValidMove[] = [];
    const sourcePiles: Array<{ pile: 'blitz' | 'post' | 'wood'; index: number }> = [
        { pile: 'blitz', index: 0 },
        { pile: 'wood', index: 0 },
        { pile: 'post', index: 0 },
        { pile: 'post', index: 1 },
        { pile: 'post', index: 2 },
    ];

    for (const { pile, index } of sourcePiles) {
        const card = getTopCard(player, pile, index);
        if (!card) continue;

        // Can play to existing Dutch piles?
        for (let i = 0; i < state.dutchPiles.length; i++) {
            if (canPlayToDutch(card, state.dutchPiles, i)) {
                const priority = pile === 'blitz' ? 100 : pile === 'wood' ? 50 : 30;
                moves.push({ sourcePile: pile, sourceIndex: index, targetType: 'dutch', targetIndex: i, priority, card });
            }
        }

        // Can start new Dutch pile at a random empty position?
        if (card.number === 1 && state.dutchPiles.length < MAX_DUTCH_PILES) {
            // Find all empty positions
            const usedPositions = new Set(state.dutchPiles.map(p => p.letter.charCodeAt(0) - 'a'.charCodeAt(0)));
            const emptyPositions: number[] = [];
            for (let pos = 0; pos < MAX_DUTCH_PILES; pos++) {
                if (!usedPositions.has(pos)) {
                    emptyPositions.push(pos);
                }
            }
            if (emptyPositions.length > 0) {
                // Pick a random empty position for the bot
                const randomPosition = emptyPositions[Math.floor(Math.random() * emptyPositions.length)];
                const priority = pile === 'blitz' ? 110 : pile === 'wood' ? 60 : 40;
                // Use -(position + 1) encoding for specific position
                moves.push({ sourcePile: pile, sourceIndex: index, targetType: 'dutch', targetIndex: -(randomPosition + 1), priority, card });
            }
        }

        // Can play to post piles? (only from blitz/wood)
        if (pile !== 'post') {
            for (let i = 0; i < 3; i++) {
                if (canPlayToPost(card, player, i)) {
                    const priority = pile === 'blitz' ? 20 : 10;
                    moves.push({ sourcePile: pile, sourceIndex: index, targetType: 'post', targetIndex: i, priority, card });
                }
            }
        }
    }

    // Sort by priority descending
    moves.sort((a, b) => b.priority - a.priority);
    return moves;
}

function executeAIMoveOnState(state: SharedGameState, playerId: string, move: ValidMove): SharedGameState | null {
    const playerIndex = state.players.findIndex(p => p.id === playerId);
    if (playerIndex === -1) return null;

    const player = { ...state.players[playerIndex] };
    const newPlayers = [...state.players];
    newPlayers[playerIndex] = player;

    // Copy mutable arrays
    player.blitzPile = [...player.blitzPile];
    player.woodPile = [...player.woodPile];
    player.postPiles = player.postPiles.map(p => [...p]);

    // Remove card from source
    let card: Card | undefined;
    if (move.sourcePile === 'blitz') {
        card = player.blitzPile.pop();
    } else if (move.sourcePile === 'wood') {
        card = player.woodPile.pop();
    } else {
        card = player.postPiles[move.sourceIndex].pop();
    }

    if (!card) return null;

    let newDutchPiles = state.dutchPiles;
    let newNextDutchLetter = state.nextDutchLetter;

    if (move.targetType === 'dutch') {
        if (move.targetIndex < 0) {
            // Start new Dutch pile at a specific position
            // targetIndex encoding: -1 means position 0, -2 means position 1, etc.
            // Formula: position = -(targetIndex + 1)
            if (card.number !== 1) return null;

            const position = -(move.targetIndex + 1);

            // Ensure position is valid and not already taken
            const letter = String.fromCharCode('a'.charCodeAt(0) + position);
            const positionTaken = state.dutchPiles.some(p => p.letter === letter);
            if (positionTaken || position >= MAX_DUTCH_PILES || position < 0) return null;

            newDutchPiles = [...state.dutchPiles, {
                id: `dutch-${letter}`,
                letter: letter,
                cards: [card],
                color: card.color,
                isComplete: false,
            }];
            // Update nextDutchLetter to be the first unused letter
            let nextLetter = 'a';
            const usedLetters = new Set(newDutchPiles.map(p => p.letter));
            while (usedLetters.has(nextLetter) && nextLetter <= 'p') {
                nextLetter = String.fromCharCode(nextLetter.charCodeAt(0) + 1);
            }
            newNextDutchLetter = nextLetter;
        } else {
            // Add to existing pile - validate it's the right color and next number
            const targetPile = state.dutchPiles[move.targetIndex];
            if (!targetPile || targetPile.cards.length === 0) return null;
            const topCard = targetPile.cards[targetPile.cards.length - 1];
            if (topCard.color !== card.color || topCard.number !== card.number - 1) return null;

            newDutchPiles = state.dutchPiles.map((pile, i) => {
                if (i === move.targetIndex) {
                    const newCards = [...pile.cards, card!];
                    return { ...pile, cards: newCards, isComplete: newCards.length >= 10 };
                }
                return pile;
            });
        }
        player.cardsPlayedToDutch = (player.cardsPlayedToDutch || 0) + 1;
    } else {
        // Play to post pile
        player.postPiles[move.targetIndex].push(card);
    }

    // Auto-fill any empty post piles from blitz
    // Per rules: "If a player uses a card from the Post Piles, the empty space 
    // is filled with the top card of his Blitz Pile."
    // This should happen immediately after ANY move that could leave a post pile empty
    for (let i = 0; i < player.postPiles.length; i++) {
        if (player.postPiles[i].length === 0 && player.blitzPile.length > 0) {
            const blitzTop = player.blitzPile.pop();
            if (blitzTop) {
                player.postPiles[i] = [blitzTop];
            }
        }
    }

    return {
        ...state,
        players: newPlayers,
        dutchPiles: newDutchPiles,
        nextDutchLetter: newNextDutchLetter,
        lastActionTimestamp: Date.now(),
        lastProgressTimestamp: Date.now(), // This is meaningful progress
    };
}

function flipToWoodForAI(state: SharedGameState, playerId: string): SharedGameState | null {
    const playerIndex = state.players.findIndex(p => p.id === playerId);
    if (playerIndex === -1) return null;

    const player = state.players[playerIndex];

    // Use shared flip logic
    const result = computeFlipToWood(player.hand, player.woodPile, 3);
    if (!result) return null;

    const newPlayer = {
        ...player,
        hand: result.newHand,
        woodPile: result.newWoodPile,
    };

    const newPlayers = [...state.players];
    newPlayers[playerIndex] = newPlayer;

    return {
        ...state,
        players: newPlayers,
        lastActionTimestamp: Date.now(),
        // Note: Do NOT update lastProgressTimestamp - flipping cards is not meaningful progress
    };
}

// Shuffle all hands for stuck situations
function shuffleAllHandsOnState(state: SharedGameState): SharedGameState {
    const newPlayers = state.players.map(player => {
        const newPlayer = { ...player };
        // Combine hand and wood pile
        const allCards = [...player.hand, ...player.woodPile];
        // Shuffle
        for (let i = allCards.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [allCards[i], allCards[j]] = [allCards[j], allCards[i]];
        }
        newPlayer.hand = allCards;
        newPlayer.woodPile = [];
        return newPlayer;
    });

    return {
        ...state,
        players: newPlayers,
        lastActionTimestamp: Date.now(),
        lastProgressTimestamp: Date.now(), // Reset progress timer after shuffle
    };
}

// Calculate and update scores when a round ends
function endRoundWithScores(state: SharedGameState, winnerId: string): SharedGameState {
    // Count cards in Dutch piles by symbol
    const dutchCardCounts: Record<DeckSymbol, number> = {
        carriage: 0,
        bucket: 0,
        plow: 0,
        pump: 0,
    };

    for (const pile of state.dutchPiles) {
        for (const card of pile.cards) {
            dutchCardCounts[card.symbol]++;
        }
    }

    // Calculate new scores (accumulate from previous)
    const newScores = { ...state.scores };
    for (const player of state.players) {
        const blitzPenalty = player.blitzPile.length * -2;
        const dutchPoints = dutchCardCounts[player.symbol];
        const roundScore = blitzPenalty + dutchPoints;
        newScores[player.id] = (newScores[player.id] || 0) + roundScore;
    }

    return {
        ...state,
        phase: 'roundEnd',
        roundWinner: winnerId,
        scores: newScores,
        lastActionTimestamp: Date.now(),
    };
}

// Start AI for all bot players in a room
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function startAIForRoom(roomId: string, room: Room, io: any): void {
    // Stop any existing AI for this room
    stopAIForRoom(roomId);

    const aiPlayers = room.players.filter(p => p.isAI);
    if (aiPlayers.length === 0) return;

    const difficultyKey = (room.gameSettings?.aiDifficulty || 'normal') as keyof typeof AI_DIFFICULTY_SETTINGS;
    const difficulty = AI_DIFFICULTY_SETTINGS[difficultyKey];
    const missChance = AI_MISS_OPPORTUNITY_CHANCE[difficultyKey];
    const intervals: NodeJS.Timeout[] = [];

    // Initialize state version tracking for this room
    roomStateVersions.set(roomId, 0);

    for (const aiPlayer of aiPlayers) {
        // Initialize the "seen" state version for this AI
        const aiKey = `${roomId}:${aiPlayer.id}`;
        aiLastSeenStateVersion.set(aiKey, 0);

        // Track what moves were available last time this AI checked
        // This helps us detect "new" opportunities that require reaction time
        let lastKnownMoveSignature = '';

        const runAITurn = () => {
            const gameState = gameStates.get(roomId);
            if (!gameState || gameState.phase !== 'playing') {
                stopAIForRoom(roomId);
                return;
            }

            // Skip AI action if room is paused
            if (pausedRooms.has(roomId)) {
                // Reschedule for later
                const delay = 500;
                const timeout = setTimeout(runAITurn, delay);
                const roomIntervals = aiIntervals.get(roomId) || [];
                const playerIdx = aiPlayers.indexOf(aiPlayer);
                roomIntervals[playerIdx] = timeout;
                aiIntervals.set(roomId, roomIntervals);
                return;
            }

            const moves = getValidMovesForAI(gameState, aiPlayer.id);

            // Create a signature of currently available Dutch pile moves
            // This lets us detect when a NEW opportunity appeared (someone else played)
            const currentDutchMoveSignature = moves
                .filter(m => m.targetType === 'dutch')
                .map(m => `${m.sourcePile}${m.sourceIndex}->${m.targetIndex}:${m.card.color}${m.card.number}`)
                .join('|');

            // Check if there are new Dutch pile opportunities we haven't seen before
            const hasNewDutchOpportunity = currentDutchMoveSignature !== lastKnownMoveSignature
                && moves.some(m => m.targetType === 'dutch');

            // Update the signature after checking
            lastKnownMoveSignature = currentDutchMoveSignature;

            // Check if the game state has changed since we last acted (someone else played)
            const currentStateVersion = roomStateVersions.get(roomId) || 0;
            const lastSeenVersion = aiLastSeenStateVersion.get(aiKey) || 0;
            const stateChangedByOthers = currentStateVersion > lastSeenVersion;

            // If there's a new Dutch opportunity AND the state changed by others,
            // this is a "reactive" play - add reaction time delay
            if (hasNewDutchOpportunity && stateChangedByOthers) {
                // Update our seen version
                aiLastSeenStateVersion.set(aiKey, currentStateVersion);

                // Simulate chance of "missing" the opportunity while scanning elsewhere
                if (Math.random() < missChance) {
                    // Missed it! Just reschedule as normal, will catch it next cycle
                    const delay = getAIDelay(difficulty.averageDelay, difficulty.delayStdDev);
                    const timeout = setTimeout(runAITurn, delay);
                    const roomIntervals = aiIntervals.get(roomId) || [];
                    const playerIdx = aiPlayers.indexOf(aiPlayer);
                    roomIntervals[playerIdx] = timeout;
                    aiIntervals.set(roomId, roomIntervals);
                    return;
                }

                // Add reaction time before we can act on the new opportunity
                const reactionDelay = getReactionDelay(difficultyKey);
                const timeout = setTimeout(runAITurn, reactionDelay);
                const roomIntervals = aiIntervals.get(roomId) || [];
                const playerIdx = aiPlayers.indexOf(aiPlayer);
                roomIntervals[playerIdx] = timeout;
                aiIntervals.set(roomId, roomIntervals);
                return;
            }

            // Update seen version even if no new opportunity
            aiLastSeenStateVersion.set(aiKey, currentStateVersion);

            let newState: SharedGameState | null = null;
            let actionType: string = 'flipToWood';

            if (moves.length > 0) {
                // Execute best move
                const move = moves[0];
                newState = executeAIMoveOnState(gameState, aiPlayer.id, move);
                actionType = move.targetType === 'dutch' ? 'playToDutch' : 'playToPost';
            } else {
                // No moves available, flip cards
                newState = flipToWoodForAI(gameState, aiPlayer.id);
            }

            if (newState) {
                gameStates.set(roomId, newState);

                // Broadcast state update
                io.to(roomId).emit('message', { type: 'gameStateSync', gameState: newState } as ServerMessage);

                // Broadcast the action
                io.to(roomId).emit('message', {
                    type: 'gameAction',
                    action: {
                        type: actionType,
                        playerId: aiPlayer.id,
                        timestamp: Date.now(),
                    }
                } as ServerMessage);

                // Check for blitz (round win)
                const updatedPlayer = newState.players.find(p => p.id === aiPlayer.id);
                if (updatedPlayer && updatedPlayer.blitzPile.length === 0) {
                    // AI won the round - calculate and accumulate scores
                    const finalState = endRoundWithScores(newState, aiPlayer.id);
                    gameStates.set(roomId, finalState);
                    io.to(roomId).emit('message', { type: 'gameStateSync', gameState: finalState } as ServerMessage);
                    stopAIForRoom(roomId);
                    return;
                }
            }

            // Schedule next action
            const is1Card = moves.length > 0 && moves[0].card.number === 1 && moves[0].targetType === 'dutch';
            let baseDelay: number;
            if (moves.length === 0) {
                // Flip faster, but scale with difficulty
                baseDelay = difficulty.averageDelay * AI_FLIP_DELAY_MULTIPLIER;
            } else if (is1Card) {
                // 1 cards faster, but still respect difficulty - use 50% of base delay
                baseDelay = difficulty.averageDelay * AI_PRIORITY_CARD_DELAY_MULTIPLIER;
            } else {
                baseDelay = difficulty.averageDelay;
            }
            const delay = getAIDelay(baseDelay, difficulty.delayStdDev);

            const timeout = setTimeout(runAITurn, delay);
            // Update the interval for this AI player
            const roomIntervals = aiIntervals.get(roomId) || [];
            const playerIdx = aiPlayers.indexOf(aiPlayer);
            roomIntervals[playerIdx] = timeout;
            aiIntervals.set(roomId, roomIntervals);
        };

        // Start with initial delay
        const initialDelay = getAIDelay(difficulty.averageDelay, difficulty.delayStdDev);
        const timeout = setTimeout(runAITurn, initialDelay);
        intervals.push(timeout);
    }

    aiIntervals.set(roomId, intervals);
}

function stopAIForRoom(roomId: string): void {
    const intervals = aiIntervals.get(roomId);
    if (intervals) {
        for (const timeout of intervals) {
            clearTimeout(timeout);
        }
        aiIntervals.delete(roomId);
    }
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
                        gameSettings: msg.gameSettings || {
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
                    if (room.players.length < MIN_PLAYERS_TO_START) {
                        socket.emit('message', { type: 'error', message: `Need at least ${MIN_PLAYERS_TO_START} players` } as ServerMessage);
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

                    // Start AI players
                    startAIForRoom(currentRoomId, room, io);

                    // Broadcast updated room list
                    io.emit('message', {
                        type: 'roomList',
                        rooms: Array.from(rooms.values()).filter(r => r.status === 'waiting')
                    } as ServerMessage);
                    break;
                }

                case 'gameAction': {
                    if (!currentRoomId || !currentPlayerId) return;

                    const gameState = gameStates.get(currentRoomId);
                    if (!gameState || gameState.phase !== 'playing') return;

                    const action = msg.action;
                    let newState: SharedGameState | null = null;

                    // Check if this action is from a human player
                    const isHumanAction = !action.playerId.startsWith('ai-');

                    // Apply the action to server state
                    if (action.type === 'flipToWood') {
                        newState = flipToWoodForAI(gameState, action.playerId);
                    } else if (action.type === 'playToDutch' || action.type === 'startDutchPile') {
                        // Find valid move and execute it
                        const player = gameState.players.find(p => p.id === action.playerId);
                        if (player && action.sourcePile && action.targetIndex !== undefined) {
                            const move: ValidMove = {
                                sourcePile: action.sourcePile as 'blitz' | 'post' | 'wood',
                                sourceIndex: action.sourceIndex || 0,
                                targetType: 'dutch',
                                targetIndex: action.targetIndex,
                                priority: 0,
                                card: getTopCard(player, action.sourcePile as 'blitz' | 'post' | 'wood', action.sourceIndex || 0)!,
                            };
                            newState = executeAIMoveOnState(gameState, action.playerId, move);

                            // Human playing to Dutch pile - increment state version so bots need reaction time
                            if (isHumanAction && newState) {
                                incrementRoomStateVersion(currentRoomId);
                            }
                        }
                    } else if (action.type === 'playToPost') {
                        const player = gameState.players.find(p => p.id === action.playerId);
                        if (player && action.sourcePile && action.targetIndex !== undefined) {
                            const move: ValidMove = {
                                sourcePile: action.sourcePile as 'blitz' | 'post' | 'wood',
                                sourceIndex: action.sourceIndex || 0,
                                targetType: 'post',
                                targetIndex: action.targetIndex,
                                priority: 0,
                                card: getTopCard(player, action.sourcePile as 'blitz' | 'post' | 'wood', action.sourceIndex || 0)!,
                            };
                            newState = executeAIMoveOnState(gameState, action.playerId, move);
                        }
                    } else if (action.type === 'blitz') {
                        // Player called blitz - they won!
                        newState = endRoundWithScores(gameState, action.playerId);
                    }

                    if (newState) {
                        // Check for blitz (round win)
                        const updatedPlayer = newState.players.find(p => p.id === action.playerId);
                        if (updatedPlayer && updatedPlayer.blitzPile.length === 0 && newState.phase !== 'roundEnd') {
                            newState = endRoundWithScores(newState, action.playerId);
                            stopAIForRoom(currentRoomId);
                        }

                        gameStates.set(currentRoomId, newState);
                        // Broadcast updated state to all players
                        io.to(currentRoomId).emit('message', { type: 'gameStateSync', gameState: newState } as ServerMessage);
                    }

                    // Also broadcast the action for any listeners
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
                        lastProgressTimestamp: Date.now(),
                    };

                    gameStates.set(currentRoomId, newGameState);
                    io.to(currentRoomId).emit('message', { type: 'gameStarted', gameState: newGameState } as ServerMessage);

                    // Start AI players for the new round
                    startAIForRoom(currentRoomId, room, io);
                    break;
                }

                case 'shuffleHands': {
                    if (!currentRoomId) return;

                    const gameState = gameStates.get(currentRoomId);
                    if (!gameState || gameState.phase !== 'playing') return;

                    const newGameState = shuffleAllHandsOnState(gameState);
                    gameStates.set(currentRoomId, newGameState);

                    io.to(currentRoomId).emit('message', { type: 'gameStateSync', gameState: newGameState } as ServerMessage);
                    break;
                }

                case 'pauseGame': {
                    if (!currentRoomId) return;
                    pausedRooms.add(currentRoomId);
                    io.to(currentRoomId).emit('message', { type: 'gamePaused', pausedBy: currentPlayerId } as ServerMessage);
                    break;
                }

                case 'resumeGame': {
                    if (!currentRoomId) return;
                    pausedRooms.delete(currentRoomId);
                    io.to(currentRoomId).emit('message', { type: 'gameResumed' } as ServerMessage);
                    break;
                }
            }
        }

        socket.on('disconnect', () => {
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

                            // After timeout, remove disconnected player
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
                            }, DISCONNECTED_PLAYER_TIMEOUT_MS);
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
