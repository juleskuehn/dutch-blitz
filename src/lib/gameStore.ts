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
    getValidMoves,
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
    initialize: (playerName?: string, avgDelay?: number, stdDevDelay?: number) => void;

    // Human player input
    setCurrentWord: () => void;
    handleKeyPress: (key: string) => void;
    selectSource: (pile: PileType, index: number) => void;
    playToTarget: (targetType: 'dutch' | 'post', targetIndex: number) => void;
    cancelSelection: () => void;

    // Game flow
    checkWinner: () => boolean;
    startNextRound: () => void;
    togglePause: () => void;
    shuffleHands: () => void;

    // AI
    runAI: () => void;
    stopAI: () => void;

    // Sound callback
    onSound: ((sound: SoundType) => void) | null;
    setOnSound: (callback: (sound: SoundType) => void) => void;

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
    lastMoveTime: Date.now(),

    setOnSound: (callback) => set({ onSound: callback }),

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

    initialize: (playerName = 'Player', avgDelay = 4000, stdDevDelay = 1000) => {
        const state = initializeGame(playerName);
        set({
            ...state,
            currentWord: getRandomWord(),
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

            // Only process letter keys for typing
            if (key.length === 1 && key >= 'a' && key <= 'z') {
                const newInput = state.currentInput + key;
                set({ currentInput: newInput, inputMode: 'typing' });
                state.onSound?.('type');

                // Check if word is complete
                if (state.currentWord && checkWord(newInput, state.currentWord)) {
                    // Flip cards to wood pile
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

        if (targetType === 'dutch') {
            if (sourcePile === 'blitz' || sourcePile === 'post' || sourcePile === 'wood') {
                newState = playToDutchPile(
                    state,
                    humanPlayer.id,
                    sourcePile,
                    sourceIndex,
                    targetIndex
                );
                actionType = targetIndex === -1 ? 'startDutchPile' : 'playToDutch';
            }
        } else if (targetType === 'post') {
            if (sourcePile === 'post' && sourceIndex !== targetIndex) {
                // Moving from one post to another
                newState = movePostToPost(state, humanPlayer.id, sourceIndex, targetIndex);
                actionType = 'playToPost';
            } else if (sourcePile === 'blitz' || sourcePile === 'wood') {
                newState = playToPostPile(state, humanPlayer.id, sourcePile, sourceIndex, targetIndex);
                actionType = 'playToPost';
            }
        }

        if (newState) {
            set({
                ...newState,
                selectedSource: null,
                inputMode: 'idle',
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

            // Check for winner
            get().checkWinner();
        } else {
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

    checkWinner: () => {
        const state = get();
        const winnerId = checkRoundWinner(state);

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
            // Resume the game
            set({ phase: 'playing' });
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
                const delay = getAIDelay(
                    currentState.aiDifficulty.averageDelay,
                    currentState.aiDifficulty.delayStdDev
                );

                const timeout = setTimeout(runAITurn, delay);
                set((s) => ({
                    aiIntervals: [...s.aiIntervals, timeout],
                }));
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
