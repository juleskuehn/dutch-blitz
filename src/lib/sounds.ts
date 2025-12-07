'use client';

import { SoundType } from '@/types/game';

// Web Audio API sound manager
class SoundManager {
    private audioContext: AudioContext | null = null;
    private enabled: boolean = true;

    private getContext(): AudioContext {
        if (!this.audioContext) {
            this.audioContext = new AudioContext();
        }
        return this.audioContext;
    }

    setEnabled(enabled: boolean) {
        this.enabled = enabled;
    }

    // Generate a simple tone
    private playTone(
        frequency: number,
        duration: number,
        type: OscillatorType = 'sine',
        volume: number = 0.3
    ) {
        if (!this.enabled) return;

        try {
            const ctx = this.getContext();
            const oscillator = ctx.createOscillator();
            const gainNode = ctx.createGain();

            oscillator.connect(gainNode);
            gainNode.connect(ctx.destination);

            oscillator.type = type;
            oscillator.frequency.setValueAtTime(frequency, ctx.currentTime);

            gainNode.gain.setValueAtTime(volume, ctx.currentTime);
            gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + duration);

            oscillator.start(ctx.currentTime);
            oscillator.stop(ctx.currentTime + duration);
        } catch {
            // Ignore audio errors
        }
    }

    // Play a sequence of tones
    private playSequence(
        notes: { freq: number; dur: number }[],
        type: OscillatorType = 'sine',
        volume: number = 0.3
    ) {
        if (!this.enabled) return;

        try {
            const ctx = this.getContext();
            let time = ctx.currentTime;

            for (const note of notes) {
                const oscillator = ctx.createOscillator();
                const gainNode = ctx.createGain();

                oscillator.connect(gainNode);
                gainNode.connect(ctx.destination);

                oscillator.type = type;
                oscillator.frequency.setValueAtTime(note.freq, time);

                gainNode.gain.setValueAtTime(volume, time);
                gainNode.gain.exponentialRampToValueAtTime(0.01, time + note.dur);

                oscillator.start(time);
                oscillator.stop(time + note.dur);

                time += note.dur;
            }
        } catch {
            // Ignore audio errors
        }
    }

    play(sound: SoundType) {
        switch (sound) {
            case 'flip':
                // Quick whoosh-like sound
                this.playTone(200, 0.1, 'triangle', 0.2);
                break;

            case 'cardPlay':
                // Satisfying click
                this.playTone(600, 0.08, 'square', 0.15);
                break;

            case 'invalidMove':
                // Error buzz
                this.playSequence([
                    { freq: 200, dur: 0.1 },
                    { freq: 150, dur: 0.15 },
                ], 'sawtooth', 0.2);
                break;

            case 'collision':
                // Dramatic collision sound - someone took your spot!
                this.playSequence([
                    { freq: 300, dur: 0.08 },
                    { freq: 200, dur: 0.08 },
                    { freq: 150, dur: 0.15 },
                ], 'sawtooth', 0.35);
                break;

            case 'pileComplete':
                // Victory fanfare
                this.playSequence([
                    { freq: 523, dur: 0.1 },  // C5
                    { freq: 659, dur: 0.1 },  // E5
                    { freq: 784, dur: 0.2 },  // G5
                ], 'triangle', 0.3);
                break;

            case 'blitz':
                // Big win sound
                this.playSequence([
                    { freq: 523, dur: 0.1 },  // C5
                    { freq: 659, dur: 0.1 },  // E5
                    { freq: 784, dur: 0.1 },  // G5
                    { freq: 1047, dur: 0.3 }, // C6
                ], 'triangle', 0.4);
                break;

            case 'select':
                // Soft click
                this.playTone(800, 0.05, 'sine', 0.1);
                break;

            case 'type':
                // Keyboard click
                this.playTone(1000, 0.03, 'square', 0.05);
                break;

            case 'wordComplete':
                // Ding
                this.playTone(880, 0.15, 'sine', 0.25);
                break;
        }
    }
}

// Singleton instance
export const soundManager = new SoundManager();
