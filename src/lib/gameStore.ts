import {
    ActionType,
    GameAction,
    GameState,
    PileType,
    SoundType,
} from '@/types/game';
import { create } from 'zustand';
import {
    checkRoundWinner,
    endRound,
    flipToWood,
    getBlitzTopCard,
    getPostTopCard,
    getValidMoves,
    getWoodTopCard,
    initializeGame,
    movePostToPost,
    playToDutchPile,
    playToPostPile,
    shuffleAllHands,
    startNewRound,
} from './gameLogic';
import { getAIDelay } from './utils';
import { checkWord, getRandomWord } from './words';

interface GameStore extends GameState {
    // Actions
    initialize: (playerName?: string, avgDelay?: number, stdDevDelay?: number, noTypingMode?: boolean) => void;

    // Human player input
    setCurrentWord: () => void;
    handleKeyPress: (key: string) => void;
    selectSource: (pile: PileType, index: number) => void;
    playToTarget: (targetType: 'dutch' | 'post', targetIndex: number) => void;
    cancelSelection: () => void;

    // Drag and drop
    handleDragDrop: (sourcePile: PileType, sourceIndex: number, targetType: 'dutch' | 'post', targetIndex: number) => void;

    // Game flow
    checkWinner: (humanTypedBlitz?: boolean) => boolean;
    startNextRound: () => void;
    togglePause: () => void;
    shuffleHands: () => void;

    // AI
    runAI: () => void;
    stopAI: () => void;

    // Sound callback
    onSound: ((sound: SoundType) => void) | null;
    setOnSound: (callback: (sound: SoundType) => void) => void;

    // Collision callback (when opponent took your spot)
    onCollision: (() => void) | null;
    setOnCollision: (callback: () => void) => void;

    // Internal
    aiIntervals: NodeJS.Timeout[];
    lastMoveTime: number;
    addAction: (action: Omit<GameAction, 'timestamp'>) => void;
}

export const useGameStore = create<GameStore>((set, get) => ({
    // Initial empty state
    id: '',
    phase: 'setup',
    players: [],
    dutchPiles: [],
    noTypingMode: false,
    nextDutchLetter: 'a',
    currentInput: '',
    currentWord: null,
    inputMode: 'idle',
    selectedSource: null,
    currentRound: 1,
    scores: {},
    roundScores: [],
    roundWinner: null,
    actionHistory: [],
    aiDifficulty: {
        averageDelay: 2000,
        delayStdDev: 500,
    },
    aiIntervals: [],
    onSound: null,
    onCollision: null,
    lastMoveTime: Date.now(),

    setOnSound: (callback) => set({ onSound: callback }),
    setOnCollision: (callback) => set({ onCollision: callback }),

    addAction: (action) => {
        const fullAction: GameAction = {
            ...action,
            timestamp: Date.now(),
        };
        set((state) => ({
            actionHistory: [...state.actionHistory, fullAction],
            lastMoveTime: Date.now(), // Update last move time on every action
        }));
    },

    initialize: (playerName = 'Player', avgDelay = 4000, stdDevDelay = 1000, noTypingMode = false) => {
        const state = initializeGame(playerName);
        set({
            ...state,
            currentWord: noTypingMode ? null : getRandomWord(),
            noTypingMode,
            aiIntervals: [],
            lastMoveTime: Date.now(),
            aiDifficulty: {
                averageDelay: avgDelay,
                delayStdDev: stdDevDelay,
            },
        });
        // Start AI after initialization
        setTimeout(() => get().runAI(), 100);
    },

    setCurrentWord: () => {
        set({ currentWord: getRandomWord() });
    },

    handleKeyPress: (key: string) => {
        const state = get();

        // Handle Escape - cancel typing/selection first, then pause if nothing to cancel
        if (key === 'Escape') {
            if (state.phase === 'paused') {
                // Resume from pause
                get().togglePause();
                return;
            }
            if (state.phase === 'playing') {
                // If typing or has selection, cancel/clear those first
                if (state.currentInput || state.selectedSource || state.inputMode === 'typing') {
                    set({
                        currentInput: '', // Clear ALL typed input
                        inputMode: 'idle',
                        selectedSource: null,
                    });
                } else {
                    // Nothing to cancel, so pause
                    get().togglePause();
                }
            }
            return;
        }

        // Only process other keys when playing
        if (state.phase !== 'playing') return;

        const humanPlayer = state.players.find(p => p.isHuman);
        if (!humanPlayer) return;

        // Number keys 0-4 ALWAYS select source piles (interrupts typing)
        if (key >= '0' && key <= '4') {
            const num = parseInt(key);
            let pile: PileType;
            let index = 0;

            if (num === 0) {
                pile = 'wood';
                if (humanPlayer.woodPile.length === 0) {
                    state.onSound?.('invalidMove');
                    return;
                }
            } else if (num === 1) {
                pile = 'blitz';
                if (humanPlayer.blitzPile.length === 0) {
                    state.onSound?.('invalidMove');
                    return;
                }
            } else {
                pile = 'post';
                index = num - 2; // 2,3,4 -> 0,1,2
                if (humanPlayer.postPiles[index].length === 0) {
                    state.onSound?.('invalidMove');
                    return;
                }
            }

            // If already have a source selected and pressing a post number,
            // try to play to that post pile
            if (state.selectedSource && num >= 2 && num <= 4) {
                const targetPostIndex = num - 2;
                get().playToTarget('post', targetPostIndex);
                return;
            }

            // Clear any typing state and select the pile
            set({
                selectedSource: { pile, index },
                inputMode: 'selectingTarget',
                currentInput: '', // Clear typing when selecting pile
            });
            state.onSound?.('select');
            return;
        }

        // Handle source selection and target selection
        if (state.inputMode === 'selectingTarget' && state.selectedSource) {
            // Letter keys a-z play to Dutch piles (when source is selected)
            if (key.length === 1 && key >= 'a' && key <= 'z') {
                const dutchIndex = state.dutchPiles.findIndex(p => p.letter === key);

                // If pile exists with this letter, play to it
                // If no pile exists, try to create a new one (will work if card is a 1)
                get().playToTarget('dutch', dutchIndex);
                return;
            }

            // Enter key starts a new Dutch pile when a "1" card is selected
            if (key === 'Enter') {
                // Try to start a new pile (will only work if selected card is a 1)
                get().playToTarget('dutch', -1);
                return;
            }
        }

        // Handle typing mode for flipping cards
        // Only allow typing when not selecting a target
        if ((state.inputMode === 'idle' || state.inputMode === 'typing') && !state.selectedSource) {
            // No-typing mode: Spacebar flips cards OR ends round if blitz pile empty
            if (state.noTypingMode && key === ' ') {
                // If blitz pile is empty, spacebar ends the round
                if (humanPlayer.blitzPile.length === 0) {
                    state.onSound?.('blitz');
                    get().addAction({
                        type: 'blitz',
                        playerId: humanPlayer.id,
                    });
                    get().checkWinner(true);
                    return;
                }
                // Normal flip to wood pile
                const newState = flipToWood(get(), humanPlayer.id);
                if (newState) {
                    set({
                        ...newState,
                        currentInput: '',
                        inputMode: 'idle',
                    });
                    state.onSound?.('flip');
                    get().addAction({
                        type: 'flipToWood',
                        playerId: humanPlayer.id,
                    });
                }
                return;
            }

            // Handle backspace
            if (key === 'Backspace') {
                if (state.currentInput.length > 0) {
                    set({
                        currentInput: state.currentInput.slice(0, -1),
                        inputMode: state.currentInput.length === 1 ? 'idle' : 'typing'
                    });
                }
                return;
            }

            // Only process letter keys for typing (skip in no-typing mode for flipping)
            if (key.length === 1 && key >= 'a' && key <= 'z' && !state.noTypingMode) {
                const newInput = state.currentInput + key;
                set({ currentInput: newInput, inputMode: 'typing' });
                state.onSound?.('type');

                // Check if word is complete
                if (state.currentWord && checkWord(newInput, state.currentWord)) {
                    // Check if this is the BLITZ word (player winning)
                    if (state.currentWord.toUpperCase() === 'BLITZ' && humanPlayer.blitzPile.length === 0) {
                        // Player wins by typing BLITZ!
                        set({
                            currentInput: '',
                            inputMode: 'idle',
                        });
                        state.onSound?.('blitz');
                        get().addAction({
                            type: 'blitz',
                            playerId: humanPlayer.id,
                        });
                        // Trigger win check - pass true since human typed BLITZ
                        get().checkWinner(true);
                    } else {
                        // Normal flip to wood pile
                        const newState = flipToWood(get(), humanPlayer.id);
                        if (newState) {
                            set({
                                ...newState,
                                currentInput: '',
                                currentWord: getRandomWord(),
                                inputMode: 'idle',
                            });
                            state.onSound?.('flip');
                            get().addAction({
                                type: 'flipToWood',
                                playerId: humanPlayer.id,
                            });
                        }
                    }
                }
            }
        }
    },

    selectSource: (pile: PileType, index: number) => {
        set({
            selectedSource: { pile, index },
            inputMode: 'selectingTarget',
        });
        get().onSound?.('select');
    },

    playToTarget: (targetType: 'dutch' | 'post', targetIndex: number) => {
        const state = get();
        const humanPlayer = state.players.find(p => p.isHuman);
        if (!humanPlayer || !state.selectedSource) return;

        const { pile: sourcePile, index: sourceIndex } = state.selectedSource;
        let newState: GameState | null = null;
        let actionType: ActionType = 'playToDutch';

        // Get the card the player is trying to play
        let selectedCard = null;
        if (sourcePile === 'blitz') {
            selectedCard = getBlitzTopCard(humanPlayer);
        } else if (sourcePile === 'post') {
            selectedCard = getPostTopCard(humanPlayer, sourceIndex);
        } else if (sourcePile === 'wood') {
            selectedCard = getWoodTopCard(humanPlayer);
        }

        if (targetType === 'dutch') {
            if (sourcePile === 'blitz' || sourcePile === 'post' || sourcePile === 'wood') {
                newState = playToDutchPile(
                    state,
                    humanPlayer.id,
                    sourcePile,
                    sourceIndex,
                    targetIndex,
                    true // isHuman - don't auto-fill empty post piles
                );
                actionType = targetIndex === -1 ? 'startDutchPile' : 'playToDutch';
            }
        } else if (targetType === 'post') {
            if (sourcePile === 'post' && sourceIndex !== targetIndex) {
                // Moving from one post to another
                newState = movePostToPost(state, humanPlayer.id, sourceIndex, targetIndex, true);
                actionType = 'playToPost';
            } else if (sourcePile === 'blitz' || sourcePile === 'wood') {
                newState = playToPostPile(state, humanPlayer.id, sourcePile, sourceIndex, targetIndex);
                actionType = 'playToPost';
            }
        }

        if (newState) {
            // Check if blitz pile just became empty - switch to BLITZ word
            const updatedPlayer = newState.players.find(p => p.id === humanPlayer.id);
            const blitzJustEmptied = humanPlayer.blitzPile.length > 0 && updatedPlayer?.blitzPile.length === 0;

            set({
                ...newState,
                selectedSource: null,
                inputMode: 'idle',
                // If blitz pile just emptied, set word to BLITZ
                currentWord: blitzJustEmptied ? 'BLITZ' : state.currentWord,
                currentInput: blitzJustEmptied ? '' : state.currentInput,
            });

            // Check if a dutch pile was completed
            const completedPile = newState.dutchPiles.find(
                (p, i) => p.isComplete && (!state.dutchPiles[i] || !state.dutchPiles[i].isComplete)
            );
            if (completedPile) {
                state.onSound?.('pileComplete');
            } else {
                state.onSound?.('cardPlay');
            }

            get().addAction({
                type: actionType,
                playerId: humanPlayer.id,
                sourcePile,
                sourceIndex,
                targetPile: targetType,
                targetIndex,
            });

            // Don't check for winner automatically - player must type BLITZ
            // But still check if blitz pile was already empty (shouldn't happen but safety)
            if (!blitzJustEmptied) {
                get().checkWinner();
            }
        } else {
            // Check if this was a collision (opponent took your spot on Dutch pile)
            // Collision = trying to play to Dutch pile, the pile exists, and top card has same number as our card
            if (targetType === 'dutch' && targetIndex >= 0 && selectedCard) {
                const targetPile = state.dutchPiles[targetIndex];
                if (targetPile && targetPile.cards.length > 0) {
                    const topCard = targetPile.cards[targetPile.cards.length - 1];
                    if (topCard.number === selectedCard.number) {
                        // Collision! Someone took your spot
                        state.onSound?.('collision');
                        get().onCollision?.();
                        set({
                            selectedSource: null,
                            inputMode: 'idle',
                        });
                        return;
                    }
                }
            }

            state.onSound?.('invalidMove');
            set({
                selectedSource: null,
                inputMode: 'idle',
            });
        }
    },

    cancelSelection: () => {
        set({
            currentInput: '',
            inputMode: 'idle',
            selectedSource: null,
        });
    },

    // Drag and drop handler - combines selectSource and playToTarget in one action
    handleDragDrop: (sourcePile: PileType, sourceIndex: number, targetType: 'dutch' | 'post', targetIndex: number) => {
        const state = get();
        const humanPlayer = state.players.find(p => p.isHuman);
        if (!humanPlayer) return;

        // Temporarily set the source, then play to target
        set({
            selectedSource: { pile: sourcePile, index: sourceIndex },
            inputMode: 'selectingTarget',
        });

        // Now play to target
        get().playToTarget(targetType, targetIndex);
    },

    checkWinner: (humanTypedBlitz = false) => {
        const state = get();
        const winnerId = checkRoundWinner(state, humanTypedBlitz);

        if (winnerId) {
            const winner = state.players.find(p => p.id === winnerId);
            const newState = endRound(state, winnerId);

            // Stop AI
            get().stopAI();

            set(newState);

            if (winner?.isHuman) {
                state.onSound?.('blitz');
            }

            get().addAction({
                type: 'blitz',
                playerId: winnerId,
            });

            return true;
        }

        return false;
    },

    startNextRound: () => {
        const state = get();
        const newState = startNewRound(state);
        set({
            ...newState,
            currentWord: getRandomWord(),
            lastMoveTime: Date.now(), // Reset timer for new round
        });
        // Restart AI
        setTimeout(() => get().runAI(), 100);
    },

    togglePause: () => {
        const state = get();
        if (state.phase === 'playing') {
            // Pause the game
            get().stopAI();
            set({ phase: 'paused' });
        } else if (state.phase === 'paused') {
            // Resume the game - reset lastMoveTime to avoid stuck popup
            set({ phase: 'playing', lastMoveTime: Date.now() });
            get().runAI();
        }
    },

    shuffleHands: () => {
        const state = get();
        const newState = shuffleAllHands(state);
        set({
            ...newState,
            lastMoveTime: Date.now(), // Reset timer after shuffle
        });
        state.onSound?.('flip');
    },

    runAI: () => {
        const state = get();
        const aiPlayers = state.players.filter(p => p.isAI);
        const intervals: NodeJS.Timeout[] = [];

        for (const aiPlayer of aiPlayers) {
            const runAITurn = () => {
                const currentState = get();
                if (currentState.phase !== 'playing') return;

                const moves = getValidMoves(currentState, aiPlayer.id);

                // Always play a move if available (stacking is good!)
                // Only flip if no moves available
                if (moves.length === 0) {
                    // Flip cards
                    const newState = flipToWood(currentState, aiPlayer.id);
                    if (newState) {
                        set(newState);
                        currentState.onSound?.('flip');
                        get().addAction({
                            type: 'flipToWood',
                            playerId: aiPlayer.id,
                        });
                    }
                } else if (moves.length > 0) {
                    // Pick a move (favor higher priority)
                    const move = moves[0];
                    let newState: GameState | null = null;

                    if (move.targetType === 'dutch') {
                        newState = playToDutchPile(
                            currentState,
                            aiPlayer.id,
                            move.sourcePile,
                            move.sourceIndex,
                            move.targetIndex
                        );
                    } else {
                        if (move.sourcePile === 'post') {
                            newState = movePostToPost(
                                currentState,
                                aiPlayer.id,
                                move.sourceIndex,
                                move.targetIndex
                            );
                        } else {
                            newState = playToPostPile(
                                currentState,
                                aiPlayer.id,
                                move.sourcePile,
                                move.sourceIndex,
                                move.targetIndex
                            );
                        }
                    }

                    if (newState) {
                        set(newState);
                        currentState.onSound?.('cardPlay');
                        get().addAction({
                            type: move.targetType === 'dutch' ? 'playToDutch' : 'playToPost',
                            playerId: aiPlayer.id,
                            card: move.card,
                        });

                        // Check for winner
                        if (get().checkWinner()) {
                            return;
                        }
                    }
                }

                // Schedule next action with random delay
                // Use shorter delay for flips (no moves) so wood piles update faster
                // Use MUCH shorter delay for 1 cards to Dutch piles - they're high priority!
                const topMove = moves[0];
                const is1CardToDutch = topMove?.card?.number === 1 && topMove?.targetType === 'dutch';
                let baseDelay: number;
                if (moves.length === 0) {
                    baseDelay = currentState.aiDifficulty.averageDelay * 0.4;  // Flip faster
                } else if (is1CardToDutch) {
                    baseDelay = Math.min(2000, currentState.aiDifficulty.averageDelay * 0.2);  // 1 cards very fast, max 2 sec
                } else {
                    baseDelay = currentState.aiDifficulty.averageDelay;
                }
                const delay = getAIDelay(baseDelay, currentState.aiDifficulty.delayStdDev * 0.5);

                const timeout = setTimeout(runAITurn, delay);
                // Replace the interval for this AI player, don't accumulate
                set((s) => {
                    // Find and clear old timeout for this player slot
                    const playerIndex = aiPlayers.findIndex(p => p.id === aiPlayer.id);
                    const newIntervals = [...s.aiIntervals];
                    if (newIntervals[playerIndex]) {
                        clearTimeout(newIntervals[playerIndex]);
                    }
                    newIntervals[playerIndex] = timeout;
                    return { aiIntervals: newIntervals };
                });
            };

            // Start with initial delay
            const initialDelay = getAIDelay(
                state.aiDifficulty.averageDelay,
                state.aiDifficulty.delayStdDev
            );
            const timeout = setTimeout(runAITurn, initialDelay);
            intervals.push(timeout);
        }

        set({ aiIntervals: intervals });
    },

    stopAI: () => {
        const { aiIntervals } = get();
        for (const interval of aiIntervals) {
            clearTimeout(interval);
        }
        set({ aiIntervals: [] });
    },
}));
