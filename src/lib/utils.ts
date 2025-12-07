// Normal distribution random number generator using Box-Muller transform
export function normalRandom(mean: number, stdDev: number): number {
    const u1 = Math.random();
    const u2 = Math.random();
    const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    return z * stdDev + mean;
}

// Get a positive delay with normal distribution (min 100ms)
export function getAIDelay(averageDelay: number, stdDev: number): number {
    const delay = normalRandom(averageDelay, stdDev);
    return Math.max(100, delay);
}
