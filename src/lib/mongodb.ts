import { Db, MongoClient } from 'mongodb';

// MongoDB connection URI
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017';
const MONGODB_DB = process.env.MONGODB_DB || 'dutch_blitz';

// Global client promise for connection pooling
let client: MongoClient;
let clientPromise: Promise<MongoClient>;

if (process.env.NODE_ENV === 'development') {
    // In development mode, use a global variable to preserve the connection
    // across module reloads caused by HMR (Hot Module Replacement).
    const globalWithMongo = global as typeof globalThis & {
        _mongoClientPromise?: Promise<MongoClient>;
    };

    if (!globalWithMongo._mongoClientPromise) {
        client = new MongoClient(MONGODB_URI);
        globalWithMongo._mongoClientPromise = client.connect();
    }
    clientPromise = globalWithMongo._mongoClientPromise;
} else {
    // In production mode, create a new client for each request
    client = new MongoClient(MONGODB_URI);
    clientPromise = client.connect();
}

export async function getDatabase(): Promise<Db> {
    const client = await clientPromise;
    return client.db(MONGODB_DB);
}

export async function getCollection<T extends Document>(collectionName: string) {
    const db = await getDatabase();
    return db.collection<T>(collectionName);
}

// Export the client promise for use in API routes
export { clientPromise };

// Collection names
export const COLLECTIONS = {
    USERS: 'users',
    GAMES: 'games',
    SCORES: 'scores',
    LEADERBOARD: 'leaderboard',
} as const;

// Types for MongoDB documents (for Phase 2)
export interface UserDocument {
    _id?: string;
    username: string;
    email: string;
    passwordHash: string;
    createdAt: Date;
    totalGamesPlayed: number;
    totalScore: number;
    highScore: number;
}

export interface GameDocument {
    _id?: string;
    createdAt: Date;
    endedAt?: Date;
    players: {
        oderId: string | null; // null for AI
        name: string;
        isAI: boolean;
    }[];
    rounds: {
        winnerId: string;
        scores: Record<string, number>;
    }[];
    finalScores: Record<string, number>;
    winner?: string;
}

export interface LeaderboardEntry {
    _id?: string;
    oderId: string;
    username: string;
    score: number;
    gamesPlayed: number;
    updatedAt: Date;
}
