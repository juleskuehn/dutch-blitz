// 3-letter words for the typing challenge
// Curated list of common, easy-to-type words
export const THREE_LETTER_WORDS = [
    'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'had',
    'her', 'was', 'one', 'our', 'out', 'day', 'get', 'has', 'him', 'his',
    'how', 'its', 'may', 'new', 'now', 'old', 'see', 'way', 'who', 'boy',
    'did', 'own', 'say', 'she', 'too', 'use', 'dad', 'mom', 'big', 'end',
    'far', 'got', 'let', 'put', 'run', 'set', 'top', 'try', 'ask', 'bad',
    'buy', 'cut', 'dog', 'eat', 'few', 'fit', 'fun', 'hot', 'job', 'key',
    'low', 'man', 'mix', 'pay', 'red', 'sit', 'sun', 'ten', 'two', 'win',
    'yes', 'yet', 'ago', 'air', 'arm', 'art', 'bag', 'bar', 'bed', 'bit',
    'box', 'bus', 'car', 'cat', 'cup', 'dry', 'due', 'egg', 'eye', 'fan',
    'fly', 'fox', 'gas', 'guy', 'hat', 'hit', 'ice', 'ill', 'ink', 'jar',
    'jet', 'joy', 'kid', 'kit', 'lab', 'lap', 'law', 'lay', 'leg', 'lie',
    'lip', 'log', 'lot', 'map', 'mat', 'mud', 'net', 'nut', 'oak', 'odd',
    'oil', 'pan', 'pen', 'pet', 'pie', 'pig', 'pin', 'pit', 'pop', 'pot',
    'raw', 'rib', 'rod', 'row', 'rub', 'rug', 'sad', 'sea', 'shy', 'sin',
    'six', 'ski', 'sky', 'son', 'spy', 'sum', 'tan', 'tap', 'tax', 'tea',
    'tie', 'tin', 'tip', 'toe', 'ton', 'toy', 'van', 'war', 'wax', 'web',
    'wet', 'wig', 'wit', 'won', 'zoo', 'act', 'add', 'age', 'aid', 'aim',
    'ant', 'any', 'ape', 'arc', 'ash', 'ate', 'awe', 'axe', 'bay', 'bee',
    'bet', 'bid', 'bin', 'bow', 'bud', 'bug', 'bun', 'cab', 'cam', 'cap',
    'cob', 'cod', 'cog', 'cop', 'cow', 'cry', 'cub', 'dam', 'den', 'dew',
];

// Fisher-Yates shuffle
function shuffleArray<T>(array: T[]): T[] {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
}

// Word cycling state - shuffles list and iterates through without repeats
let shuffledWords: string[] = [];
let currentWordIndex = 0;

function initializeWordList() {
    shuffledWords = shuffleArray(THREE_LETTER_WORDS);
    currentWordIndex = 0;
}

// Initialize on first load
initializeWordList();

// Get next word from shuffled list (cycles through all words before reshuffling)
export function getRandomWord(): string {
    // If we've gone through all words, reshuffle
    if (currentWordIndex >= shuffledWords.length) {
        initializeWordList();
    }

    const word = shuffledWords[currentWordIndex];
    currentWordIndex++;
    return word;
}

// Reset word list (useful for new games)
export function resetWordList(): void {
    initializeWordList();
}

// Check if input matches the target word
export function checkWord(input: string, target: string): boolean {
    return input.toLowerCase() === target.toLowerCase();
}

// Get partial match status for visual feedback
export function getMatchStatus(input: string, target: string): ('correct' | 'incorrect' | 'pending')[] {
    const result: ('correct' | 'incorrect' | 'pending')[] = [];

    for (let i = 0; i < target.length; i++) {
        if (i < input.length) {
            result.push(input[i].toLowerCase() === target[i].toLowerCase() ? 'correct' : 'incorrect');
        } else {
            result.push('pending');
        }
    }

    return result;
}
