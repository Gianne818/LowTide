import type { TimeMode } from '../assets/palettes/timePalettes';
import type { ResourceKind } from '../assets/palettes/cosmetics';

export interface SoundscapeMix {
    waves: number;
    breeze: number;
    chimes: number;
    nature: number;
}

export const DEFAULT_SOUNDSCAPE_MIX: Readonly<SoundscapeMix> = {
    waves: 0.7,
    breeze: 0.55,
    chimes: 0.6,
    nature: 0.65,
};

export class AudioEngine {
    private ctx: AudioContext | null = null;
    private master: GainNode | null = null;
    private gains: { waves: GainNode; breeze: GainNode; rain: GainNode } | null = null;
    private started = false;
    private enabled = true;
    private mix: SoundscapeMix = { ...DEFAULT_SOUNDSCAPE_MIX };
    private chimeTimer = 3.5;
    private cricketTimer = 1.2;

    public get isStarted(): boolean {
        return this.started;
    }

    public setEnabled(enabled: boolean): void {
        this.enabled = enabled;
        if (enabled && this.ctx?.state === 'suspended') {
            void this.ctx.resume();
        }
    }

    public setMix(mix: Partial<SoundscapeMix>): void {
        this.mix = { ...this.mix, ...mix };
    }

    public init(): void {
        if (this.started) {
            if (this.ctx && this.ctx.state === 'suspended' && this.enabled) {
                this.ctx.resume().catch(() => { });
            }
            return;
        }

        try {
            const AudioCtx =
                window.AudioContext ||
                (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
            if (!AudioCtx) return;

            this.ctx = new AudioCtx();
            this.master = this.ctx.createGain();
            this.master.gain.value = this.enabled ? 0.52 : 0.0;
            this.master.connect(this.ctx.destination);

            const bufferSize = this.ctx.sampleRate * 4;
            const pinkBuf = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
            const data = pinkBuf.getChannelData(0);
            let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;

            for (let i = 0; i < bufferSize; i++) {
                const white = Math.random() * 2 - 1;
                b0 = 0.99886 * b0 + white * 0.0555179;
                b1 = 0.99332 * b1 + white * 0.0750759;
                b2 = 0.969 * b2 + white * 0.153852;
                b3 = 0.8665 * b3 + white * 0.3104856;
                b4 = 0.55 * b4 + white * 0.5329522;
                b5 = -0.7616 * b5 - white * 0.016898;
                data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
                b6 = white * 0.115926;
            }

            // Channel 1: Ocean Tide Waves
            const waveSrc = this.ctx.createBufferSource();
            waveSrc.buffer = pinkBuf;
            waveSrc.loop = true;
            const waveFilter = this.ctx.createBiquadFilter();
            waveFilter.type = 'lowpass';
            waveFilter.frequency.value = 340;
            waveFilter.Q.value = 0.7;

            const waveGain = this.ctx.createGain();
            waveGain.gain.value = 0.32 * this.mix.waves;

            const waveLfo = this.ctx.createOscillator();
            waveLfo.frequency.value = 0.11;
            const waveLfoAmp = this.ctx.createGain();
            waveLfoAmp.gain.value = 140;
            waveLfo.connect(waveLfoAmp);
            waveLfoAmp.connect(waveFilter.frequency);
            waveLfo.start();

            waveSrc.connect(waveFilter);
            waveFilter.connect(waveGain);
            waveGain.connect(this.master);
            waveSrc.start();

            // Channel 2: Breeze & Willow Leaves
            const breezeSrc = this.ctx.createBufferSource();
            breezeSrc.buffer = pinkBuf;
            breezeSrc.loop = true;
            const breezeFilter = this.ctx.createBiquadFilter();
            breezeFilter.type = 'bandpass';
            breezeFilter.frequency.value = 950;
            breezeFilter.Q.value = 1.1;

            const breezeGain = this.ctx.createGain();
            breezeGain.gain.value = 0.13 * this.mix.breeze;

            const breezeLfo = this.ctx.createOscillator();
            breezeLfo.frequency.value = 0.075;
            const breezeLfoAmp = this.ctx.createGain();
            breezeLfoAmp.gain.value = 320;
            breezeLfo.connect(breezeLfoAmp);
            breezeLfoAmp.connect(breezeFilter.frequency);
            breezeLfo.start();

            breezeSrc.connect(breezeFilter);
            breezeFilter.connect(breezeGain);
            breezeGain.connect(this.master);
            breezeSrc.start();

            // Channel 3: Drizzle Rain Layer
            const rainSrc = this.ctx.createBufferSource();
            rainSrc.buffer = pinkBuf;
            rainSrc.loop = true;
            const rainFilter = this.ctx.createBiquadFilter();
            rainFilter.type = 'highpass';
            rainFilter.frequency.value = 1400;
            const rainGain = this.ctx.createGain();
            rainGain.gain.value = 0.0;

            rainSrc.connect(rainFilter);
            rainFilter.connect(rainGain);
            rainGain.connect(this.master);
            rainSrc.start();

            this.gains = { waves: waveGain, breeze: breezeGain, rain: rainGain };
            this.started = true;
        } catch {
            // Stay silent gracefully when AudioContext is blocked
        }
    }

    public update(dt: number, timeMode: TimeMode, highTide: boolean, rainFactor = 0): void {
        if (!this.started || !this.ctx || !this.master || !this.gains) return;
        const now = this.ctx.currentTime;

        const masterTarget = this.enabled ? 0.52 : 0.0;
        this.master.gain.setTargetAtTime(masterTarget, now, 0.25);

        const tideBoost = highTide ? 1.28 : 1.0;
        this.gains.waves.gain.setTargetAtTime(0.32 * this.mix.waves * tideBoost, now, 0.4);
        this.gains.breeze.gain.setTargetAtTime(0.14 * this.mix.breeze, now, 0.4);

        const rainMix = Math.max(timeMode === 'drizzle' ? 1 : 0, rainFactor);
        const rainLevel = rainMix * 0.34 * this.mix.nature;
        this.gains.rain.gain.setTargetAtTime(rainLevel, now, 0.6);

        if (!this.enabled) return;

        this.chimeTimer -= dt;
        if (this.chimeTimer <= 0) {
            this.chimeTimer = 5.5 + Math.random() * 8.5;
            if (this.mix.chimes > 0.05) {
                this.playWindChime(0.24 * this.mix.chimes, 1);
            }
        }

        this.cricketTimer -= dt;
        if (this.cricketTimer <= 0) {
            this.cricketTimer = 3.2 + Math.random() * 5.0;
            if (this.mix.nature > 0.05 && rainMix < 0.5) {
                if (timeMode === 'dusk' || timeMode === 'night') {
                    this.playCricketChirp(0.055 * this.mix.nature);
                } else if (timeMode === 'morning' || timeMode === 'golden') {
                    this.playDistantBird(0.05 * this.mix.nature);
                }
            }
        }
    }

    public playWindChime(volume = 0.22, count = 3): void {
        if (!this.started || !this.ctx || !this.master || !this.enabled) return;
        const scale = [587.33, 659.25, 783.99, 880.0, 987.77, 1174.66, 1318.51];
        const now = this.ctx.currentTime;

        for (let i = 0; i < count; i++) {
            const start = now + i * (0.14 + Math.random() * 0.12);
            const freq = scale[Math.floor(Math.random() * scale.length)]!;
            const osc = this.ctx.createOscillator();
            const overtone = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sine';
            overtone.type = 'triangle';
            osc.frequency.setValueAtTime(freq, start);
            overtone.frequency.setValueAtTime(freq * 2.756, start);

            const overGain = this.ctx.createGain();
            overGain.gain.value = 0.14;

            gain.gain.setValueAtTime(0.0001, start);
            gain.gain.exponentialRampToValueAtTime(Math.max(0.001, volume), start + 0.015);
            gain.gain.exponentialRampToValueAtTime(0.0001, start + 2.3);

            osc.connect(gain);
            overtone.connect(overGain);
            overGain.connect(gain);
            gain.connect(this.master);

            osc.start(start);
            overtone.start(start);
            osc.stop(start + 2.4);
            overtone.stop(start + 2.4);
        }
    }

    public playLanternTone(lit: boolean): void {
        if (!this.started || !this.ctx || !this.master || !this.enabled) return;
        const now = this.ctx.currentTime;
        const freqs = lit ? [392.0, 587.33] : [392.0, 293.66];

        freqs.forEach((f, idx) => {
            const t = now + idx * 0.08;
            const osc = this.ctx!.createOscillator();
            const g = this.ctx!.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(f, t);
            g.gain.setValueAtTime(0.001, t);
            g.gain.exponentialRampToValueAtTime(0.14, t + 0.02);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
            osc.connect(g);
            g.connect(this.master!);
            osc.start(t);
            osc.stop(t + 0.95);
        });
    }

    public playWaterPlop(pitchMult = 1.0, vol = 0.15): void {
        if (!this.started || !this.ctx || !this.master || !this.enabled) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(320 * pitchMult, now);
        osc.frequency.exponentialRampToValueAtTime(640 * pitchMult, now + 0.075);
        g.gain.setValueAtTime(0.001, now);
        g.gain.exponentialRampToValueAtTime(vol, now + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now);
        osc.stop(now + 0.18);
    }

    public playFootstep(inWater: boolean): void {
        if (!this.started || !this.ctx || !this.master || !this.enabled) return;
        if (inWater) {
            this.playWaterPlop(0.65 + Math.random() * 0.25, 0.065);
            return;
        }
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(115 + Math.random() * 28, now);
        osc.frequency.exponentialRampToValueAtTime(55, now + 0.05);
        g.gain.setValueAtTime(0.032, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now);
        osc.stop(now + 0.07);
    }

    public playDistantBird(vol: number): void {
        if (!this.started || !this.ctx || !this.master || !this.enabled) return;
        const now = this.ctx.currentTime;
        const base = 1850 + Math.random() * 550;

        [0, 0.16].forEach((offset, i) => {
            const t = now + offset;
            const osc = this.ctx!.createOscillator();
            const g = this.ctx!.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(base, t);
            osc.frequency.exponentialRampToValueAtTime(base * (i === 0 ? 1.24 : 0.92), t + 0.11);
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(vol, t + 0.03);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
            osc.connect(g);
            g.connect(this.master!);
            osc.start(t);
            osc.stop(t + 0.16);
        });
    }

    public playCricketChirp(vol: number): void {
        if (!this.started || !this.ctx || !this.master || !this.enabled) return;
        const now = this.ctx.currentTime;

        for (let i = 0; i < 3; i++) {
            const t = now + i * 0.075;
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(4150 + Math.random() * 140, t);
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
            osc.connect(g);
            g.connect(this.master);
            osc.start(t);
            osc.stop(t + 0.065);
        }
    }

    public playMomentChime(): void {
        if (!this.started || !this.ctx || !this.master || !this.enabled) return;
        const notes = [587.33, 783.99, 987.77, 1174.66];
        const now = this.ctx.currentTime;

        notes.forEach((f, idx) => {
            const t = now + idx * 0.11;
            const osc = this.ctx!.createOscillator();
            const g = this.ctx!.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(f, t);
            g.gain.setValueAtTime(0.001, t);
            g.gain.exponentialRampToValueAtTime(0.12, t + 0.025);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
            osc.connect(g);
            g.connect(this.master!);
            osc.start(t);
            osc.stop(t + 1.65);
        });
    }

    public playResourceChime(kind: ResourceKind): void {
        if (!this.started || !this.ctx || !this.master || !this.enabled) return;
        const now = this.ctx.currentTime;
        const freqs = kind === 'starlight' ? [1046.5, 1567.98] : [783.99, 1174.66];
        const peak = kind === 'starlight' ? 0.085 : 0.07;
        const tail = kind === 'starlight' ? 0.95 : 0.55;

        freqs.forEach((f, idx) => {
            const t = now + idx * 0.055;
            const osc = this.ctx!.createOscillator();
            const g = this.ctx!.createGain();
            osc.type = idx === 0 && kind === 'sunmotes' ? 'triangle' : 'sine';
            osc.frequency.setValueAtTime(f, t);
            g.gain.setValueAtTime(0.001, t);
            g.gain.exponentialRampToValueAtTime(peak, t + 0.015);
            g.gain.exponentialRampToValueAtTime(0.0001, t + tail);
            osc.connect(g);
            g.connect(this.master!);
            osc.start(t);
            osc.stop(t + tail + 0.05);
        });
    }

    public playUkuleleNote(midiNote: number): void {
        if (!this.started || !this.ctx || !this.master || !this.enabled) return;
        const ctx = this.ctx;
        const now = ctx.currentTime;
        const freq = 440 * Math.pow(2, (midiNote - 69) / 12);
        const decay = Math.max(0.72, Math.min(1.35, 1.32 - (midiNote - 55) * 0.014));

        // Plucked string brightness sweep into warm wooden body resonance
        const pluckFilter = ctx.createBiquadFilter();
        pluckFilter.type = 'lowpass';
        pluckFilter.Q.value = 1.1;
        pluckFilter.frequency.setValueAtTime(Math.min(7200, freq * 6.5), now);
        pluckFilter.frequency.exponentialRampToValueAtTime(Math.min(3200, freq * 2.0), now + 0.17);

        const bodyRes = ctx.createBiquadFilter();
        bodyRes.type = 'peaking';
        bodyRes.frequency.value = 460;
        bodyRes.Q.value = 1.6;
        bodyRes.gain.value = 3.2;

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, now);
        env.gain.exponentialRampToValueAtTime(0.24, now + 0.004);
        env.gain.exponentialRampToValueAtTime(0.095, now + 0.085);
        env.gain.exponentialRampToValueAtTime(0.0001, now + decay);

        pluckFilter.connect(bodyRes);
        bodyRes.connect(env);
        env.connect(this.master);

        const partials: Array<[type: OscillatorType, mult: number, gain: number, dur: number]> = [
            ['triangle', 1, 0.85, decay],
            ['sine', 2, 0.28, decay * 0.72],
            ['sine', 3, 0.09, 0.07],
        ];
        for (const [type, mult, level, dur] of partials) {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq * mult, now);
            g.gain.setValueAtTime(level, now);
            if (dur < decay) g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
            osc.connect(g);
            g.connect(pluckFilter);
            osc.start(now);
            osc.stop(now + dur + 0.04);
        }
    }

    public dispose(): void {
        if (this.ctx) {
            void this.ctx.close();
            this.ctx = null;
            this.master = null;
            this.gains = null;
            this.started = false;
        }
    }
}