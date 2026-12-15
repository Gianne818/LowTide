import type { TimeMode } from '../assets/palettes/timePalettes';
import type { InstrumentId, ResourceKind } from '../assets/palettes/cosmetics';

export interface SoundscapeMix {
    music: number;
    waves: number;
    breeze: number;
    chimes: number;
    nature: number;
    sfx: number;
    scryVideo: number;
    scryDuck: number;
    voiceChat: number;
}

export const DEFAULT_SOUNDSCAPE_MIX: Readonly<SoundscapeMix> = {
    music: 0.75,
    waves: 0.7,
    breeze: 0.55,
    chimes: 0.6,
    nature: 0.65,
    sfx: 0.75,
    scryVideo: 0.85,
    scryDuck: 0.65,
    voiceChat: 1.0,
};

export type FootstepSurface = 'water' | 'wood' | 'stone' | 'sand' | 'grass';
export type AudioQuality = 'low' | 'medium' | 'high';

interface ActiveUkuleleVoice {
    readonly osc: OscillatorNode;
    readonly extraOsc?: OscillatorNode;
    readonly env: GainNode;
    endTime: number;
}

const AUDIO_QUALITY_BUDGET: Record<
    AudioQuality,
    { maxVoices: number; maxOneShots: number; useConvolver: boolean; pluckNoiseCutoff: number }
> = {
    low: { maxVoices: 6, maxOneShots: 10, useConvolver: false, pluckNoiseCutoff: 0 },
    medium: { maxVoices: 10, maxOneShots: 16, useConvolver: false, pluckNoiseCutoff: 5 },
    high: { maxVoices: 14, maxOneShots: 22, useConvolver: true, pluckNoiseCutoff: 10 },
};

export interface AudioListenerFrame {
    readonly x: number;
    readonly z: number;
    readonly rightX: number;
    readonly rightZ: number;
    readonly nearestLitLantern?: { readonly x: number; readonly z: number; readonly distSq: number } | null;
    readonly nearestWave?: {
        readonly proximity: number;
        readonly x: number;
        readonly z: number;
        readonly isBoulder: boolean;
    } | null;
}

/** Dynamic world-driven ambience scaling per TimeMode (never mutates user sliders). */
const AMBIENCE_PROFILES: Record<
    TimeMode,
    { waves: number; waveCutoff: number; breeze: number; breezeCutoff: number; chimeRate: number }
> = {
    morning: { waves: 0.9, waveCutoff: 355, breeze: 0.72, breezeCutoff: 1050, chimeRate: 0.78 },
    golden: { waves: 1.0, waveCutoff: 380, breeze: 1.05, breezeCutoff: 960, chimeRate: 1.15 },
    dusk: { waves: 0.85, waveCutoff: 310, breeze: 0.8, breezeCutoff: 820, chimeRate: 0.95 },
    night: { waves: 0.72, waveCutoff: 250, breeze: 0.55, breezeCutoff: 700, chimeRate: 0.55 },
    drizzle: { waves: 1.08, waveCutoff: 410, breeze: 1.12, breezeCutoff: 1120, chimeRate: 0.65 },
};

/** Perceptual slider curve: squared amplitude with true mute at 0. */
function sliderGain(value01: number): number {
    const c = Math.max(0, Math.min(1, value01));
    return c <= 0.001 ? 0 : c * c;
}

export class AudioEngine {
    private ctx: AudioContext | null = null;
    private master: GainNode | null = null;
    private limiter: DynamicsCompressorNode | null = null;
    private reverb: ConvolverNode | null = null;
    private convolverGate: GainNode | null = null;
    private delayGate: GainNode | null = null;
    private reverbBus: GainNode | null = null;
    private reverbReturn: GainNode | null = null;

    private buses: {
        ambience: GainNode;
        chimes: GainNode;
        sfx: GainNode;
        instrument: GainNode;
        instrumentRev: GainNode;
        instrumentIn: GainNode;
        ocarinaIn: GainNode;
        instEchoSend: GainNode;
        instEchoRevSend: GainNode;
    } | null = null;

    private gains: {
        waves: GainNode;
        breeze: GainNode;
        rain: GainNode;
        lanternCrackle: GainNode;
    } | null = null;

    private filters: {
        waves: BiquadFilterNode;
        breeze: BiquadFilterNode;
    } | null = null;

    private cracklePan: StereoPannerNode | null = null;
    private ukuleleWave: PeriodicWave | null = null;
    private ocarinaWave: PeriodicWave | null = null;
    private bambooFluteWave: PeriodicWave | null = null;

    // Shared pre-allocated noise/impulse buffers (zero per-shot allocation)
    private pinkBuf: AudioBuffer | null = null;
    private whiteBuf: AudioBuffer | null = null;
    private crackleBuf: AudioBuffer | null = null;

    private started = false;
    private enabled = true;
    private quality: AudioQuality = 'high';
    private mix: SoundscapeMix = { ...DEFAULT_SOUNDSCAPE_MIX };
    private instrumentEcho = 0;
    private chimeTimer = 3.5;
    private cricketTimer = 1.2;
    private waveTimer = 1.4;
    private lapTimer = 0.8;
    private listener: AudioListenerFrame = { x: 0, z: 0, rightX: 1, rightZ: 0 };
    private readonly activeVoiceEnds: number[] = [];
    private readonly ukuleleVoices: ActiveUkuleleVoice[] = [];
    private paramSyncCooldown = 0;
    private muteGen = 0;
    private suspendTimer: ReturnType<typeof setTimeout> | null = null;

    public get isStarted(): boolean {
        return this.started;
    }

    public setQuality(quality: AudioQuality): void {
        if (this.quality === quality) return;
        this.quality = quality;
        this.syncReverbMode();
    }

    public setEnabled(enabled: boolean): void {
        this.enabled = enabled;
        this.muteGen++;
        const gen = this.muteGen;
        if (this.suspendTimer !== null) {
            clearTimeout(this.suspendTimer);
            this.suspendTimer = null;
        }
        const ctx = this.ctx;
        const master = this.master;
        if (!ctx) return;

        if (enabled) {
            if (ctx.state === 'suspended') {
                void ctx.resume().catch(() => {});
            }
            if (master) {
                const now = ctx.currentTime;
                master.gain.cancelScheduledValues(now);
                master.gain.setTargetAtTime(0.62, now, 0.045);
            }
        } else {
            if (master) {
                const now = ctx.currentTime;
                master.gain.cancelScheduledValues(now);
                master.gain.setTargetAtTime(0.0, now, 0.03);
            }
            this.suspendTimer = setTimeout(() => {
                this.suspendTimer = null;
                if (this.muteGen !== gen || this.enabled || !this.ctx) return;
                if (this.ctx.state === 'running') {
                    void this.ctx.suspend().catch(() => {});
                }
            }, 120);
        }
    }

    public setMix(mix: Partial<SoundscapeMix>): void {
        this.mix = { ...this.mix, ...mix };
        this.applyBusTargets(0.08);
    }

    public init(): void {
        if (this.started) {
            if (this.ctx && this.ctx.state === 'suspended' && this.enabled) {
                this.ctx.resume().catch(() => {});
            }
            return;
        }

        try {
            const AudioCtx =
                window.AudioContext ||
                (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
            if (!AudioCtx) return;

            const ctx = new AudioCtx();
            this.ctx = ctx;

            // Master bus -> gentle safety limiter -> destination
            const master = ctx.createGain();
            master.gain.value = this.enabled ? 0.62 : 0.0;

            const limiter = ctx.createDynamicsCompressor();
            limiter.threshold.value = -6.0;
            limiter.knee.value = 6.0;
            limiter.ratio.value = 10.0;
            limiter.attack.value = 0.002;
            limiter.release.value = 0.14;

            master.connect(limiter);
            limiter.connect(ctx.destination);
            this.master = master;
            this.limiter = limiter;

            // Category buses
            const ambience = ctx.createGain();
            const chimes = ctx.createGain();
            const sfx = ctx.createGain();
            const instrument = ctx.createGain();

            ambience.connect(master);
            chimes.connect(master);
            sfx.connect(master);
            instrument.connect(master);

            // Shared coastal reverb bus (Convolver on high quality; lightweight Delay on low/medium)
            const reverbBus = ctx.createGain();
            const reverbReturn = ctx.createGain();
            reverbReturn.gain.value = 0.24;
            reverbReturn.connect(master);

            const delayGate = ctx.createGain();
            delayGate.gain.value = 0;
            const liteDelay = ctx.createDelay(0.4);
            liteDelay.delayTime.value = 0.14;
            const liteLP = ctx.createBiquadFilter();
            liteLP.type = 'lowpass';
            liteLP.frequency.value = 1450;
            const liteFeedback = ctx.createGain();
            liteFeedback.gain.value = 0.28;
            reverbBus.connect(delayGate);
            delayGate.connect(liteDelay);
            liteDelay.connect(liteLP);
            liteLP.connect(liteFeedback);
            liteFeedback.connect(liteDelay);
            liteLP.connect(reverbReturn);

            this.reverbBus = reverbBus;
            this.delayGate = delayGate;
            this.reverbReturn = reverbReturn;
            this.syncReverbMode();

            // Shared ukulele wooden body resonance + reverb send on instrument bus
            const instrumentRev = ctx.createGain();
            instrumentRev.connect(reverbBus);

            const instBodyRes = ctx.createBiquadFilter();
            instBodyRes.type = 'peaking';
            instBodyRes.frequency.value = 450;
            instBodyRes.Q.value = 1.6;
            instBodyRes.gain.value = 3.5;
            const instRevSend = ctx.createGain();
            instRevSend.gain.value = 0.22;
            instBodyRes.connect(instrument);
            instBodyRes.connect(instRevSend);
            instRevSend.connect(instrumentRev);

            const ocarinaIn = ctx.createGain();
            const ocarinaRevSend = ctx.createGain();
            ocarinaRevSend.gain.value = 0.28;
            ocarinaIn.connect(instrument);
            ocarinaIn.connect(ocarinaRevSend);
            ocarinaRevSend.connect(instrumentRev);

            // Zone-driven stereo echo & reverb sustain send shared by all instruments (zero per-note nodes)
            const instEchoSend = ctx.createGain();
            instEchoSend.gain.value = this.instrumentEcho * 0.36;
            const instEchoRevSend = ctx.createGain();
            instEchoRevSend.gain.value = this.instrumentEcho * 0.42;

            instBodyRes.connect(instEchoSend);
            ocarinaIn.connect(instEchoSend);
            instBodyRes.connect(instEchoRevSend);
            ocarinaIn.connect(instEchoRevSend);
            instEchoRevSend.connect(instrumentRev);

            const echoDelayL = ctx.createDelay(0.6);
            echoDelayL.delayTime.value = 0.27;
            const echoLpL = ctx.createBiquadFilter();
            echoLpL.type = 'lowpass';
            echoLpL.frequency.value = 2600;
            const echoFbL = ctx.createGain();
            echoFbL.gain.value = 0.42;
            const echoPanL = ctx.createStereoPanner();
            echoPanL.pan.value = -0.38;

            instEchoSend.connect(echoDelayL);
            echoDelayL.connect(echoLpL);
            echoLpL.connect(echoFbL);
            echoFbL.connect(echoDelayL);
            echoLpL.connect(echoPanL);
            echoPanL.connect(instrument);

            const echoDelayR = ctx.createDelay(0.75);
            echoDelayR.delayTime.value = 0.41;
            const echoLpR = ctx.createBiquadFilter();
            echoLpR.type = 'lowpass';
            echoLpR.frequency.value = 2150;
            const echoFbR = ctx.createGain();
            echoFbR.gain.value = 0.38;
            const echoPanR = ctx.createStereoPanner();
            echoPanR.pan.value = 0.38;

            instEchoSend.connect(echoDelayR);
            echoDelayR.connect(echoLpR);
            echoLpR.connect(echoFbR);
            echoFbR.connect(echoDelayR);
            echoLpR.connect(echoPanR);
            echoPanR.connect(instrument);

            const echoToRev = ctx.createGain();
            echoToRev.gain.value = 0.32;
            echoLpL.connect(echoToRev);
            echoLpR.connect(echoToRev);
            echoToRev.connect(instrumentRev);

            this.buses = {
                ambience,
                chimes,
                sfx,
                instrument,
                instrumentRev,
                instrumentIn: instBodyRes,
                ocarinaIn,
                instEchoSend,
                instEchoRevSend,
            };
            this.ukuleleWave = this.buildUkuleleWave(ctx);
            this.ocarinaWave = this.buildOcarinaWave(ctx);
            this.bambooFluteWave = this.buildBambooFluteWave(ctx);

            // Pre-allocate shared noise buffers once
            this.pinkBuf = this.buildPinkNoiseBuffer(ctx, 4.0);
            this.whiteBuf = this.buildWhiteNoiseBuffer(ctx, 1.5);
            this.crackleBuf = this.buildEmberCrackleBuffer(ctx, 3.0);

            // Channel 1: Deep Ocean Undertow Bed (rolling surf crests are scheduled organically in update())
            const waveSrc = ctx.createBufferSource();
            waveSrc.buffer = this.pinkBuf;
            waveSrc.loop = true;
            const waveFilter = ctx.createBiquadFilter();
            waveFilter.type = 'lowpass';
            waveFilter.frequency.value = 165;
            waveFilter.Q.value = 0.55;

            const waveSwellMod = ctx.createGain();
            waveSwellMod.gain.value = 1.0;
            const waveGain = ctx.createGain();
            waveGain.gain.value = 0.13 * sliderGain(this.mix.waves);

            const waveLfo = ctx.createOscillator();
            waveLfo.frequency.value = 0.095;
            const waveLfoFreq = ctx.createGain();
            waveLfoFreq.gain.value = 38;
            const waveLfoAmp = ctx.createGain();
            waveLfoAmp.gain.value = 0.24;
            waveLfo.connect(waveLfoFreq);
            waveLfoFreq.connect(waveFilter.frequency);
            waveLfo.connect(waveLfoAmp);
            waveLfoAmp.connect(waveSwellMod.gain);
            waveLfo.start();

            waveSrc.connect(waveFilter);
            waveFilter.connect(waveSwellMod);
            waveSwellMod.connect(waveGain);
            waveGain.connect(ambience);
            waveSrc.start();

            // Channel 2: Breeze & Willow Leaves
            const breezeSrc = ctx.createBufferSource();
            breezeSrc.buffer = this.pinkBuf;
            breezeSrc.loop = true;
            const breezeFilter = ctx.createBiquadFilter();
            breezeFilter.type = 'bandpass';
            breezeFilter.frequency.value = 950;
            breezeFilter.Q.value = 0.85;

            const breezeGain = ctx.createGain();
            breezeGain.gain.value = 0.105 * sliderGain(this.mix.breeze);

            const breezeLfo = ctx.createOscillator();
            breezeLfo.frequency.value = 0.075;
            const breezeLfoAmp = ctx.createGain();
            breezeLfoAmp.gain.value = 320;
            breezeLfo.connect(breezeLfoAmp);
            breezeLfoAmp.connect(breezeFilter.frequency);
            breezeLfo.start();

            breezeSrc.connect(breezeFilter);
            breezeFilter.connect(breezeGain);
            breezeGain.connect(ambience);
            breezeSrc.start();

            // Channel 3: Drizzle Rain Layer
            const rainSrc = ctx.createBufferSource();
            rainSrc.buffer = this.pinkBuf;
            rainSrc.loop = true;
            const rainFilter = ctx.createBiquadFilter();
            rainFilter.type = 'highpass';
            rainFilter.frequency.value = 1400;
            const rainGain = ctx.createGain();
            rainGain.gain.value = 0.0;

            rainSrc.connect(rainFilter);
            rainFilter.connect(rainGain);
            rainGain.connect(ambience);
            rainSrc.start();

            // Channel 4: Pooled Nearest-Lantern Proximity Ember Crackle
            const crackleSrc = ctx.createBufferSource();
            crackleSrc.buffer = this.crackleBuf;
            crackleSrc.loop = true;

            const crackleFilter = ctx.createBiquadFilter();
            crackleFilter.type = 'bandpass';
            crackleFilter.frequency.value = 1650;
            crackleFilter.Q.value = 0.85;

            const crackleWarmthSrc = ctx.createBufferSource();
            crackleWarmthSrc.buffer = this.pinkBuf;
            crackleWarmthSrc.loop = true;
            const warmthFilter = ctx.createBiquadFilter();
            warmthFilter.type = 'lowpass';
            warmthFilter.frequency.value = 280;
            const warmthGain = ctx.createGain();
            warmthGain.gain.value = 0.35;

            const lanternCrackle = ctx.createGain();
            lanternCrackle.gain.value = 0.0;
            const cracklePan = ctx.createStereoPanner();
            cracklePan.pan.value = 0;

            crackleSrc.connect(crackleFilter);
            crackleFilter.connect(lanternCrackle);
            crackleWarmthSrc.connect(warmthFilter);
            warmthFilter.connect(warmthGain);
            warmthGain.connect(lanternCrackle);

            lanternCrackle.connect(cracklePan);
            cracklePan.connect(sfx);
            if (this.reverbBus) {
                cracklePan.connect(this.reverbBus);
            }

            crackleSrc.start();
            crackleWarmthSrc.start();

            this.cracklePan = cracklePan;
            this.filters = { waves: waveFilter, breeze: breezeFilter };
            this.gains = { waves: waveGain, breeze: breezeGain, rain: rainGain, lanternCrackle };
            this.started = true;
            this.applyBusTargets(0.02);
            if (!this.enabled && ctx.state === 'running') {
                void ctx.suspend().catch(() => {});
            }
        } catch {
            // Stay silent gracefully when AudioContext is blocked
        }
    }

    public update(
        dt: number,
        timeMode: TimeMode,
        highTide: boolean,
        rainFactor = 0,
        listener?: AudioListenerFrame,
    ): void {
        if (listener) {
            this.listener = listener;
        }
        if (!this.started || !this.ctx || !this.master || !this.gains || !this.buses) return;
        if (!this.enabled) return;
        const now = this.ctx.currentTime;

        const profile = AMBIENCE_PROFILES[timeMode];
        const rainMix = Math.max(timeMode === 'drizzle' ? 1 : 0, rainFactor);
        const waveInfo = this.listener.nearestWave;
        const shoreProx = waveInfo ? Math.max(0, Math.min(1, waveInfo.proximity)) : 0;

        // Throttle continuous AudioParam automation to ~12 Hz to avoid per-frame param queues
        this.paramSyncCooldown -= dt;
        if (this.paramSyncCooldown <= 0) {
            this.paramSyncCooldown = 0.08;
            this.master.gain.setTargetAtTime(0.62, now, 0.2);

            const tideBoost = highTide ? 1.24 : 1.0;
            const waveBedGain =
                0.24 *
                sliderGain(this.mix.waves) *
                profile.waves *
                tideBoost *
                (0.7 + shoreProx * 0.65) *
                (1 + rainMix * 0.12);
            const breezeGain = 0.11 * sliderGain(this.mix.breeze) * (profile.breeze + rainMix * 0.2);
            const waveCutoff = 195 + shoreProx * 85 + (highTide ? 28 : 0) + rainMix * 30;
            const breezeCutoff = profile.breezeCutoff + rainMix * 180;

            this.gains.waves.gain.setTargetAtTime(waveBedGain, now, 0.45);
            this.gains.breeze.gain.setTargetAtTime(breezeGain, now, 0.8);
            this.filters?.waves.frequency.setTargetAtTime(waveCutoff, now, 0.75);
            this.filters?.breeze.frequency.setTargetAtTime(breezeCutoff, now, 1.2);

            const rainLevel = rainMix * 0.36 * sliderGain(this.mix.nature);
            this.gains.rain.gain.setTargetAtTime(rainLevel, now, 0.6);

            // Nearest lit stone lantern proximity fire crackle (max hearing radius = 6.5m)
            const nearest = this.listener.nearestLitLantern;
            if (nearest && nearest.distSq < 42.25) {
                const dist = Math.sqrt(nearest.distSq);
                const falloff = Math.pow(Math.max(0, 1 - dist / 6.5), 1.65);
                const pan = this.computePan(nearest.x, nearest.z);
                this.gains.lanternCrackle.gain.setTargetAtTime(0.22 * falloff, now, 0.14);
                this.cracklePan?.pan.setTargetAtTime(pan, now, 0.12);
            } else {
                this.gains.lanternCrackle.gain.setTargetAtTime(0.0, now, 0.18);
            }
        }

        // Organic rolling ocean wave swells & foamy surf crests
        if (this.mix.waves > 0.04) {
            this.waveTimer -= dt;
            if (this.waveTimer <= 0) {
                const cadence = highTide ? 0.88 : 1.0;
                this.waveTimer = (3.2 + Math.random() * 2.6) * cadence;
                const waveIntensity = profile.waves * (highTide ? 1.18 : 0.96) * (1 + rainMix * 0.1);
                const pan =
                    waveInfo && shoreProx > 0.08
                        ? this.computePan(waveInfo.x, waveInfo.z) * (0.45 + shoreProx * 0.45)
                        : (Math.random() - 0.5) * 0.6;
                this.playOceanWave(waveIntensity, shoreProx, pan);
            }

            // Gentle shoreline & water-boulder lapping when close to water's edge
            if (shoreProx > 0.14) {
                this.lapTimer -= dt;
                if (this.lapTimer <= 0) {
                    this.lapTimer = 0.95 + Math.random() * 1.25 - shoreProx * 0.28;
                    const pan = waveInfo ? this.computePan(waveInfo.x, waveInfo.z) * 0.85 : 0;
                    this.playShoreLap(shoreProx, pan, Boolean(waveInfo?.isBoulder));
                }
            } else {
                this.lapTimer = Math.min(this.lapTimer, 0.5);
            }
        }

        // Chimes tuck softly under rain and respond to diurnal breeze energy
        const chimeDensity = Math.max(0.45, profile.chimeRate * (1 - rainMix * 0.35));
        this.chimeTimer -= dt * chimeDensity;
        if (this.chimeTimer <= 0) {
            this.chimeTimer = 5.5 + Math.random() * 8.5;
            if (this.mix.chimes > 0.05) {
                const offsetX = this.listener.x + (Math.random() - 0.5) * 14;
                const offsetZ = this.listener.z + (Math.random() - 0.5) * 14;
                const chimeVol = 0.22 * (1 - rainMix * 0.28);
                this.playWindChime(chimeVol, 1, offsetX, offsetZ);
            }
        }

        this.cricketTimer -= dt;
        if (this.cricketTimer <= 0) {
            this.cricketTimer = 3.2 + Math.random() * 5.0;
            if (this.mix.nature > 0.05 && rainMix < 0.5) {
                const offsetX = this.listener.x + (Math.random() - 0.5) * 18;
                const offsetZ = this.listener.z + (Math.random() - 0.5) * 18;
                if (timeMode === 'dusk' || timeMode === 'night') {
                    this.playCricketChirp(0.055 * sliderGain(this.mix.nature), offsetX, offsetZ);
                } else if (timeMode === 'morning' || timeMode === 'golden') {
                    this.playDistantBird(0.055 * sliderGain(this.mix.nature), offsetX, offsetZ);
                }
            }
        }
    }

    /**
     * Synthesizes one asymmetric coastal wave cycle: deep rolling swell -> foamy surf crest -> receding wash.
     * Scales volume and foam brightness smoothly with shoreline / water-boulder proximity.
     */
    private playOceanWave(intensity: number, shoreProx: number, pan: number): void {
        if (!this.ctx || !this.buses || !this.pinkBuf || !this.whiteBuf) return;
        const ctx = this.ctx;
        const now = ctx.currentTime;
        const waveSlider = sliderGain(this.mix.waves);
        if (waveSlider <= 0.001) return;

        const buildT = 1.85 + Math.random() * 0.95;
        const recedeT = 3.1 + Math.random() * 1.55;
        const totalT = buildT + recedeT;

        const panner = ctx.createStereoPanner();
        panner.pan.value = Math.max(-0.85, Math.min(0.85, pan));
        panner.connect(this.buses.ambience);
        const track = this.createCleanupGroup([panner]);

        // 1. Warm rolling ocean swell body ("woosh" roll)
        const swellSrc = ctx.createBufferSource();
        swellSrc.buffer = this.pinkBuf;
        swellSrc.loop = true;

        const swellFilter = ctx.createBiquadFilter();
        swellFilter.type = 'lowpass';
        swellFilter.Q.value = 0.65;
        const peakCutoff = 420 + shoreProx * 480 + Math.random() * 75;
        swellFilter.frequency.setValueAtTime(135, now);
        swellFilter.frequency.exponentialRampToValueAtTime(peakCutoff, now + buildT);
        swellFilter.frequency.exponentialRampToValueAtTime(160, now + totalT);

        const swellGain = ctx.createGain();
        const swellPeak = Math.min(0.62, 0.36 * waveSlider * intensity * (0.55 + shoreProx * 0.95));
        swellGain.gain.setValueAtTime(0.0005, now);
        swellGain.gain.exponentialRampToValueAtTime(Math.max(0.001, swellPeak), now + buildT);
        swellGain.gain.exponentialRampToValueAtTime(0.0004, now + totalT);

        swellSrc.connect(swellFilter);
        swellFilter.connect(swellGain);
        swellGain.connect(panner);
        track(swellSrc, [swellSrc, swellFilter, swellGain]);
        swellSrc.start(now, Math.random() * 2.5, totalT + 0.06);

        // 2. Soft surf wash crest (pink noise mid-band for warm ocean wash without harsh static hiss)
        const foamStart = now + buildT * 0.52;
        const foamRise = buildT * 0.48 + 0.12;
        const foamTail = recedeT * 0.9;
        const foamDur = foamRise + foamTail;

        const foamSrc = ctx.createBufferSource();
        foamSrc.buffer = this.pinkBuf;
        foamSrc.loop = true;

        const foamFilter = ctx.createBiquadFilter();
        foamFilter.type = 'bandpass';
        foamFilter.Q.value = 0.7;
        const foamCrestHz = 780 + shoreProx * 480 + Math.random() * 140;
        foamFilter.frequency.setValueAtTime(420, foamStart);
        foamFilter.frequency.exponentialRampToValueAtTime(foamCrestHz, foamStart + foamRise);
        foamFilter.frequency.exponentialRampToValueAtTime(340, foamStart + foamDur);

        const foamGain = ctx.createGain();
        const foamPeak = Math.min(0.34, 0.16 * waveSlider * intensity * (0.28 + shoreProx * 1.15));
        foamGain.gain.setValueAtTime(0.0004, foamStart);
        foamGain.gain.exponentialRampToValueAtTime(Math.max(0.001, foamPeak), foamStart + foamRise);
        foamGain.gain.exponentialRampToValueAtTime(0.0003, foamStart + foamDur);

        foamSrc.connect(foamFilter);
        foamFilter.connect(foamGain);
        foamGain.connect(panner);
        track(foamSrc, [foamSrc, foamFilter, foamGain]);
        foamSrc.start(foamStart, Math.random() * 2.5, foamDur + 0.06);
    }

    /**
     * Soft localized water-edge lapping against the shoreline or a boulder standing in the water.
     */
    private playShoreLap(shoreProx: number, pan: number, isBoulder: boolean): void {
        if (!this.ctx || !this.buses || !this.pinkBuf) return;
        const ctx = this.ctx;
        const now = ctx.currentTime;
        const waveSlider = sliderGain(this.mix.waves);
        if (waveSlider <= 0.001) return;

        const panner = ctx.createStereoPanner();
        panner.pan.value = Math.max(-0.9, Math.min(0.9, pan));
        panner.connect(this.buses.ambience);
        const track = this.createCleanupGroup([panner]);

        const dur = 0.48 + Math.random() * 0.38;
        const rise = dur * 0.36;
        const boulderBoost = isBoulder ? 1.32 : 1.0;

        // Warm water lap wash (pink noise mid-low band)
        const src = ctx.createBufferSource();
        src.buffer = this.pinkBuf;
        src.loop = true;

        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.Q.value = isBoulder ? 0.95 : 0.78;
        const peakHz = (isBoulder ? 840 : 680) + Math.random() * 180;
        filter.frequency.setValueAtTime(320, now);
        filter.frequency.exponentialRampToValueAtTime(peakHz, now + rise);
        filter.frequency.exponentialRampToValueAtTime(250, now + dur);

        const gain = ctx.createGain();
        const peak = Math.min(0.24, 0.095 * waveSlider * shoreProx * boulderBoost);
        gain.gain.setValueAtTime(0.0004, now);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.001, peak), now + rise);
        gain.gain.exponentialRampToValueAtTime(0.0003, now + dur);

        src.connect(filter);
        filter.connect(gain);
        gain.connect(panner);
        track(src, [src, filter, gain]);
        src.start(now, Math.random() * 2.5, dur + 0.04);

        // Subtle watery rock-slosh resonance (skipped on low audio quality)
        if (this.quality !== 'low') {
            const osc = ctx.createOscillator();
            const oscGain = ctx.createGain();
            osc.type = 'sine';
            const f0 = (isBoulder ? 290 : 230) + Math.random() * 85;
            osc.frequency.setValueAtTime(f0, now);
            osc.frequency.exponentialRampToValueAtTime(f0 * 0.48, now + 0.24);

            const oscPeak = Math.min(0.06, 0.022 * waveSlider * shoreProx * (isBoulder ? 1.45 : 0.85));
            oscGain.gain.setValueAtTime(0.0003, now);
            oscGain.gain.exponentialRampToValueAtTime(Math.max(0.0006, oscPeak), now + 0.045);
            oscGain.gain.exponentialRampToValueAtTime(0.0002, now + 0.24);

            osc.connect(oscGain);
            oscGain.connect(panner);
            track(osc, [osc, oscGain]);
            osc.start(now);
            osc.stop(now + 0.26);
        }
    }

    /**
     * Elastic gelatinous "bwoppp" bounce for Bell Jellyfish jump pads.
     * Combines a warm sub-bass membrane thump, upward-then-wobbling resonant pitch bend,
     * and a gentle wet shimmer tail.
     */
    public playJellyfishBounce(x?: number, z?: number): void {
        if (!this.canPlayOneShot() || !this.ctx || !this.buses) return;
        const ctx = this.ctx;
        const now = ctx.currentTime;
        const pitchVar = 0.94 + Math.random() * 0.12;
        const spatialNodes: AudioNode[] = [];
        const out = this.createSpatialSend(this.buses.sfx, x, z, 22, 0.22, spatialNodes);
        const track = this.createCleanupGroup(spatialNodes);

        // 1. Sub-membrane "bw-" thump & upward elastic scoop -> "-oppp" settle wobble
        const bodyOsc = ctx.createOscillator();
        const bodyFilter = ctx.createBiquadFilter();
        const bodyGain = ctx.createGain();

        bodyOsc.type = 'triangle';
        const fStart = 92 * pitchVar;
        const fPeak = 258 * pitchVar;
        const fSettle = 164 * pitchVar;
        bodyOsc.frequency.setValueAtTime(fStart, now);
        bodyOsc.frequency.exponentialRampToValueAtTime(fPeak, now + 0.072);
        bodyOsc.frequency.exponentialRampToValueAtTime(fSettle, now + 0.24);
        bodyOsc.frequency.exponentialRampToValueAtTime(118 * pitchVar, now + 0.42);

        // Gelatinous pitch wobble LFO during the "-oppp" tail
        const wobbleLfo = ctx.createOscillator();
        const wobbleDepth = ctx.createGain();
        wobbleLfo.frequency.value = 17.5;
        wobbleDepth.gain.setValueAtTime(0, now);
        wobbleDepth.gain.linearRampToValueAtTime(14 * pitchVar, now + 0.09);
        wobbleDepth.gain.exponentialRampToValueAtTime(0.5, now + 0.4);
        wobbleLfo.connect(wobbleDepth);
        wobbleDepth.connect(bodyOsc.frequency);

        bodyFilter.type = 'lowpass';
        bodyFilter.Q.value = 3.4;
        bodyFilter.frequency.setValueAtTime(340 * pitchVar, now);
        bodyFilter.frequency.exponentialRampToValueAtTime(1150 * pitchVar, now + 0.08);
        bodyFilter.frequency.exponentialRampToValueAtTime(420 * pitchVar, now + 0.4);

        bodyGain.gain.setValueAtTime(0.001, now);
        bodyGain.gain.exponentialRampToValueAtTime(0.36, now + 0.018);
        bodyGain.gain.exponentialRampToValueAtTime(0.16, now + 0.16);
        bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.44);

        bodyOsc.connect(bodyFilter);
        bodyFilter.connect(bodyGain);
        bodyGain.connect(out);

        track(bodyOsc, [bodyOsc, bodyFilter, bodyGain]);
        track(wobbleLfo, [wobbleLfo, wobbleDepth]);
        bodyOsc.start(now);
        wobbleLfo.start(now);
        bodyOsc.stop(now + 0.46);
        wobbleLfo.stop(now + 0.46);

        // 2. Soft harmonic sine reinforcement ("bwop" roundness)
        const subOsc = ctx.createOscillator();
        const subGain = ctx.createGain();
        subOsc.type = 'sine';
        subOsc.frequency.setValueAtTime(76 * pitchVar, now);
        subOsc.frequency.exponentialRampToValueAtTime(185 * pitchVar, now + 0.065);
        subOsc.frequency.exponentialRampToValueAtTime(102 * pitchVar, now + 0.34);

        subGain.gain.setValueAtTime(0.001, now);
        subGain.gain.exponentialRampToValueAtTime(0.28, now + 0.015);
        subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);

        subOsc.connect(subGain);
        subGain.connect(out);
        track(subOsc, [subOsc, subGain]);
        subOsc.start(now);
        subOsc.stop(now + 0.38);

        // 3. Subtle wet jellyfish membrane shimmer
        if (this.whiteBuf) {
            const wet = ctx.createBufferSource();
            wet.buffer = this.whiteBuf;
            const wetFilter = ctx.createBiquadFilter();
            wetFilter.type = 'bandpass';
            wetFilter.frequency.setValueAtTime(950, now);
            wetFilter.frequency.exponentialRampToValueAtTime(2100, now + 0.14);
            wetFilter.Q.value = 2.4;

            const wetGain = ctx.createGain();
            wetGain.gain.setValueAtTime(0.0005, now);
            wetGain.gain.exponentialRampToValueAtTime(0.055, now + 0.025);
            wetGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);

            wet.connect(wetFilter);
            wetFilter.connect(wetGain);
            wetGain.connect(out);
            track(wet, [wet, wetFilter, wetGain]);
            wet.start(now, Math.random() * 0.6, 0.22);
        }

        this.trackOneShot(0.46);
    }

    /**
     * Fiery ignition / ember extinguish sound for stone lanterns.
     */
    public playLanternTone(lit: boolean, x?: number, z?: number): void {
        if (!this.canPlayOneShot() || !this.ctx || !this.buses) return;
        const ctx = this.ctx;
        const now = ctx.currentTime;
        const spatialNodes: AudioNode[] = [];
        const out = this.createSpatialSend(this.buses.sfx, x, z, 20, 0.18, spatialNodes);
        const track = this.createCleanupGroup(spatialNodes);

        if (lit) {
            // 1. Soft stone-spark click
            if (this.whiteBuf) {
                const spark = ctx.createBufferSource();
                spark.buffer = this.whiteBuf;
                const sparkFilter = ctx.createBiquadFilter();
                sparkFilter.type = 'bandpass';
                sparkFilter.frequency.value = 3400 + Math.random() * 700;
                sparkFilter.Q.value = 2.8;
                const sparkGain = ctx.createGain();
                sparkGain.gain.setValueAtTime(0.001, now);
                sparkGain.gain.exponentialRampToValueAtTime(0.14, now + 0.004);
                sparkGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
                spark.connect(sparkFilter);
                sparkFilter.connect(sparkGain);
                sparkGain.connect(out);
                track(spark, [spark, sparkFilter, sparkGain]);
                spark.start(now, Math.random() * 0.5, 0.04);
            }

            // 2. Warm flame whoosh bloom
            if (this.pinkBuf) {
                const flame = ctx.createBufferSource();
                flame.buffer = this.pinkBuf;
                const flameFilter = ctx.createBiquadFilter();
                flameFilter.type = 'bandpass';
                flameFilter.Q.value = 0.9;
                flameFilter.frequency.setValueAtTime(220, now + 0.015);
                flameFilter.frequency.exponentialRampToValueAtTime(860, now + 0.14);
                flameFilter.frequency.exponentialRampToValueAtTime(340, now + 0.52);

                const flameGain = ctx.createGain();
                flameGain.gain.setValueAtTime(0.0005, now + 0.01);
                flameGain.gain.exponentialRampToValueAtTime(0.32, now + 0.09);
                flameGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.56);

                flame.connect(flameFilter);
                flameFilter.connect(flameGain);
                flameGain.connect(out);
                track(flame, [flame, flameFilter, flameGain]);
                flame.start(now + 0.01, Math.random() * 2.0, 0.58);
            }

            // 3. Settling ember pops
            this.spawnEmberPops(out, now + 0.11, 4, 0.095, track);
            this.trackOneShot(0.65);
        } else {
            // Extinguishing: soft airy puff + brief ember hiss + dying ember tick
            if (this.pinkBuf) {
                const puff = ctx.createBufferSource();
                puff.buffer = this.pinkBuf;
                const puffFilter = ctx.createBiquadFilter();
                puffFilter.type = 'lowpass';
                puffFilter.frequency.setValueAtTime(980, now);
                puffFilter.frequency.exponentialRampToValueAtTime(190, now + 0.28);

                const puffGain = ctx.createGain();
                puffGain.gain.setValueAtTime(0.0005, now);
                puffGain.gain.exponentialRampToValueAtTime(0.24, now + 0.025);
                puffGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);

                puff.connect(puffFilter);
                puffFilter.connect(puffGain);
                puffGain.connect(out);
                track(puff, [puff, puffFilter, puffGain]);
                puff.start(now, Math.random() * 2.0, 0.34);
            }

            if (this.whiteBuf) {
                const hiss = ctx.createBufferSource();
                hiss.buffer = this.whiteBuf;
                const hissFilter = ctx.createBiquadFilter();
                hissFilter.type = 'highpass';
                hissFilter.frequency.value = 2600;
                const hissGain = ctx.createGain();
                hissGain.gain.setValueAtTime(0.0005, now + 0.02);
                hissGain.gain.exponentialRampToValueAtTime(0.06, now + 0.05);
                hissGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
                hiss.connect(hissFilter);
                hissFilter.connect(hissGain);
                hissGain.connect(out);
                track(hiss, [hiss, hissFilter, hissGain]);
                hiss.start(now + 0.02, Math.random() * 0.6, 0.26);
            }

            this.spawnEmberPops(out, now + 0.08, 2, 0.05, track);
            this.trackOneShot(0.36);
        }
    }

    public playWindChime(volume = 0.22, count = 3, x?: number, z?: number): void {
        if (!this.canPlayOneShot() || !this.ctx || !this.buses) return;
        const ctx = this.ctx;
        const scale = [587.33, 659.25, 783.99, 880.0, 987.77, 1174.66, 1318.51];
        const now = ctx.currentTime;
        const spatialNodes: AudioNode[] = [];
        const out = this.createSpatialSend(this.buses.chimes, x, z, 28, 0.35, spatialNodes);
        const track = this.createCleanupGroup(spatialNodes);

        for (let i = 0; i < count; i++) {
            const start = now + i * (0.14 + Math.random() * 0.12);
            const freq = scale[Math.floor(Math.random() * scale.length)]! * (0.996 + Math.random() * 0.008);
            const osc = ctx.createOscillator();
            const overtone = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            overtone.type = 'triangle';
            osc.frequency.setValueAtTime(freq, start);
            overtone.frequency.setValueAtTime(freq * 2.756, start);

            const overGain = ctx.createGain();
            overGain.gain.value = 0.14;

            gain.gain.setValueAtTime(0.0001, start);
            gain.gain.exponentialRampToValueAtTime(Math.max(0.001, volume), start + 0.015);
            gain.gain.exponentialRampToValueAtTime(0.0001, start + 2.3);

            osc.connect(gain);
            overtone.connect(overGain);
            overGain.connect(gain);
            gain.connect(out);

            track(osc, [osc, gain]);
            track(overtone, [overtone, overGain]);
            osc.start(start);
            overtone.start(start);
            osc.stop(start + 2.4);
            overtone.stop(start + 2.4);
        }
        this.trackOneShot(2.5);
    }

    public playWaterPlop(pitchMult = 1.0, vol = 0.15, x?: number, z?: number): void {
        if (!this.canPlayOneShot() || !this.ctx || !this.buses) return;
        const ctx = this.ctx;
        const now = ctx.currentTime;
        const jitter = 0.93 + Math.random() * 0.14;
        const p = pitchMult * jitter;
        const spatialNodes: AudioNode[] = [];
        const out = this.createSpatialSend(this.buses.sfx, x, z, 22, 0.16, spatialNodes);
        const track = this.createCleanupGroup(spatialNodes);

        // Resonant bubble pitch chirp
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(300 * p, now);
        osc.frequency.exponentialRampToValueAtTime(670 * p, now + 0.075);
        g.gain.setValueAtTime(0.001, now);
        g.gain.exponentialRampToValueAtTime(vol, now + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
        osc.connect(g);
        g.connect(out);
        track(osc, [osc, g]);
        osc.start(now);
        osc.stop(now + 0.19);

        // Soft water splash noise micro-transient
        if (this.whiteBuf) {
            const splash = ctx.createBufferSource();
            splash.buffer = this.whiteBuf;
            const filter = ctx.createBiquadFilter();
            filter.type = 'bandpass';
            filter.frequency.setValueAtTime(1250 * p, now);
            filter.frequency.exponentialRampToValueAtTime(520 * p, now + 0.11);
            filter.Q.value = 1.4;
            const sg = ctx.createGain();
            sg.gain.setValueAtTime(0.0005, now);
            sg.gain.exponentialRampToValueAtTime(vol * 0.45, now + 0.008);
            sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
            splash.connect(filter);
            filter.connect(sg);
            sg.connect(out);
            track(splash, [splash, filter, sg]);
            splash.start(now, Math.random() * 0.8, 0.13);
        }

        this.trackOneShot(0.2);
    }

    public playFootstep(surface: FootstepSurface | boolean): void {
        if (!this.canPlayOneShot() || !this.ctx || !this.buses) return;
        const resolved: FootstepSurface =
            typeof surface === 'boolean' ? (surface ? 'water' : 'grass') : surface;

        if (resolved === 'water') {
            this.playWaterPlop(0.68 + Math.random() * 0.24, 0.075);
            return;
        }

        const ctx = this.ctx;
        const now = ctx.currentTime;
        const out = this.buses.sfx;
        const jitter = 0.9 + Math.random() * 0.2;

        // 1. Soft heel/sole body thud (varies by surface weight)
        const thud = ctx.createOscillator();
        const thudGain = ctx.createGain();

        if (resolved === 'wood') {
            // Hollow wooden pier plank knock
            thud.type = 'triangle';
            thud.frequency.setValueAtTime(155 * jitter, now);
            thud.frequency.exponentialRampToValueAtTime(72 * jitter, now + 0.065);
            thudGain.gain.setValueAtTime(0.075, now);
            thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
        } else if (resolved === 'stone') {
            // Crisp dry stone tap
            thud.type = 'triangle';
            thud.frequency.setValueAtTime(210 * jitter, now);
            thud.frequency.exponentialRampToValueAtTime(95 * jitter, now + 0.045);
            thudGain.gain.setValueAtTime(0.055, now);
            thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.052);
        } else if (resolved === 'sand') {
            // Muted soft sink
            thud.type = 'sine';
            thud.frequency.setValueAtTime(92 * jitter, now);
            thud.frequency.exponentialRampToValueAtTime(48, now + 0.055);
            thudGain.gain.setValueAtTime(0.028, now);
            thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
        } else {
            // Grass / soft earth
            thud.type = 'sine';
            thud.frequency.setValueAtTime(108 * jitter, now);
            thud.frequency.exponentialRampToValueAtTime(52, now + 0.05);
            thudGain.gain.setValueAtTime(0.032, now);
            thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
        }

        thud.connect(thudGain);
        thudGain.connect(out);
        this.cleanupOnEnded(thud, [thud, thudGain]);
        thud.start(now);
        thud.stop(now + 0.085);

        // 2. Surface grit / brush texture from pre-allocated noise
        if (this.pinkBuf) {
            const grit = ctx.createBufferSource();
            grit.buffer = this.pinkBuf;
            const filter = ctx.createBiquadFilter();
            const g = ctx.createGain();

            if (resolved === 'sand') {
                filter.type = 'bandpass';
                filter.frequency.value = 1750 * jitter;
                filter.Q.value = 0.8;
                g.gain.setValueAtTime(0.0005, now);
                g.gain.exponentialRampToValueAtTime(0.058, now + 0.018);
                g.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
            } else if (resolved === 'grass') {
                filter.type = 'bandpass';
                filter.frequency.value = 2600 * jitter;
                filter.Q.value = 1.1;
                g.gain.setValueAtTime(0.0005, now);
                g.gain.exponentialRampToValueAtTime(0.038, now + 0.012);
                g.gain.exponentialRampToValueAtTime(0.0001, now + 0.078);
            } else if (resolved === 'stone') {
                filter.type = 'highpass';
                filter.frequency.value = 2100;
                g.gain.setValueAtTime(0.0005, now);
                g.gain.exponentialRampToValueAtTime(0.025, now + 0.004);
                g.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
            } else {
                // wood
                filter.type = 'bandpass';
                filter.frequency.value = 620 * jitter;
                filter.Q.value = 1.6;
                g.gain.setValueAtTime(0.0005, now);
                g.gain.exponentialRampToValueAtTime(0.028, now + 0.006);
                g.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);
            }

            grit.connect(filter);
            filter.connect(g);
            g.connect(out);
            this.cleanupOnEnded(grit, [grit, filter, g]);
            grit.start(now, Math.random() * 2.5, 0.11);
        }

        this.trackOneShot(0.11);
    }

    public playDistantBird(vol: number, x?: number, z?: number): void {
        if (!this.canPlayOneShot() || !this.ctx || !this.buses) return;
        const ctx = this.ctx;
        const now = ctx.currentTime;
        const base = 1850 + Math.random() * 550;
        const spatialNodes: AudioNode[] = [];
        const out = this.createSpatialSend(this.buses.ambience, x, z, 32, 0.35, spatialNodes);
        const track = this.createCleanupGroup(spatialNodes);

        [0, 0.16].forEach((offset, i) => {
            const t = now + offset;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(base, t);
            osc.frequency.exponentialRampToValueAtTime(base * (i === 0 ? 1.24 : 0.92), t + 0.11);
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(vol, t + 0.03);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
            osc.connect(g);
            g.connect(out);
            track(osc, [osc, g]);
            osc.start(t);
            osc.stop(t + 0.16);
        });
        this.trackOneShot(0.32);
    }

    public playCricketChirp(vol: number, x?: number, z?: number): void {
        if (!this.canPlayOneShot() || !this.ctx || !this.buses) return;
        const ctx = this.ctx;
        const now = ctx.currentTime;
        const spatialNodes: AudioNode[] = [];
        const out = this.createSpatialSend(this.buses.ambience, x, z, 28, 0.25, spatialNodes);
        const track = this.createCleanupGroup(spatialNodes);

        for (let i = 0; i < 3; i++) {
            const t = now + i * 0.075;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(4150 + Math.random() * 140, t);
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
            osc.connect(g);
            g.connect(out);
            track(osc, [osc, g]);
            osc.start(t);
            osc.stop(t + 0.065);
        }
        this.trackOneShot(0.25);
    }

    /** Reserved for major progression milestones (Blessing Awakened, finding the Ukulele). */
    public playMilestoneCue(): void {
        if (!this.canPlayOneShot() || !this.ctx || !this.buses) return;
        const ctx = this.ctx;
        const notes = [587.33, 783.99, 987.77, 1174.66];
        const now = ctx.currentTime;
        const spatialNodes: AudioNode[] = [];
        const out = this.createSpatialSend(this.buses.chimes, undefined, undefined, 30, 0.42, spatialNodes);
        const track = this.createCleanupGroup(spatialNodes);

        notes.forEach((f, idx) => {
            const t = now + idx * 0.11;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(f, t);
            g.gain.setValueAtTime(0.001, t);
            g.gain.exponentialRampToValueAtTime(0.11, t + 0.025);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
            osc.connect(g);
            g.connect(out);
            track(osc, [osc, g]);
            osc.start(t);
            osc.stop(t + 1.65);
        });
        this.trackOneShot(2.0);
    }

    /** Delicate winter celesta & bell arpeggio for synced Christmas Rare Moment cutscenes. */
    public playChristmasMomentChime(x?: number, z?: number): void {
        if (!this.canPlayOneShot() || !this.ctx || !this.buses) return;
        const ctx = this.ctx;
        const notes = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51];
        const now = ctx.currentTime;
        const spatialNodes: AudioNode[] = [];
        const out = this.createSpatialSend(this.buses.chimes, x, z, 32, 0.55, spatialNodes);
        const track = this.createCleanupGroup(spatialNodes);

        notes.forEach((f, idx) => {
            const t = now + idx * 0.16;
            const osc = ctx.createOscillator();
            const overtone = ctx.createOscillator();
            const g = ctx.createGain();
            const og = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(f, t);
            overtone.type = 'triangle';
            overtone.frequency.setValueAtTime(f * 2.0, t);

            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(0.095, t + 0.018);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 2.1);

            og.gain.setValueAtTime(0.0001, t);
            og.gain.exponentialRampToValueAtTime(0.028, t + 0.01);
            og.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);

            osc.connect(g);
            g.connect(out);
            overtone.connect(og);
            og.connect(out);

            track(osc, [osc, g]);
            track(overtone, [overtone, og]);
            osc.start(t);
            osc.stop(t + 2.15);
            overtone.start(t);
            overtone.stop(t + 0.6);
        });
        this.trackOneShot(3.2);
    }

    /** Sparkling descending celesta cascade when a white glittering sky-drop falls or is collected. */
    public playSkyDropChime(collected = false, x?: number, z?: number): void {
        if (!this.canPlayOneShot() || !this.ctx || !this.buses) return;
        const ctx = this.ctx;
        const notes = collected
            ? [783.99, 1046.5, 1318.51, 1567.98]
            : [1567.98, 1318.51, 1174.66, 987.77, 1318.51];
        const now = ctx.currentTime;
        const spatialNodes: AudioNode[] = [];
        const out = this.createSpatialSend(this.buses.chimes, x, z, 28, 0.48, spatialNodes);
        const track = this.createCleanupGroup(spatialNodes);

        notes.forEach((f, idx) => {
            const t = now + idx * (collected ? 0.075 : 0.12);
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(f, t);
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(collected ? 0.11 : 0.075, t + 0.012);
            g.gain.exponentialRampToValueAtTime(0.0001, t + (collected ? 1.4 : 1.15));
            osc.connect(g);
            g.connect(out);
            track(osc, [osc, g]);
            osc.start(t);
            osc.stop(t + 1.5);
        });
        this.trackOneShot(2.1);
    }

    /** Crisp glass-bauble clink when placing an ornament or changing a Christmas Tree topper/lights. */
    public playOrnamentClink(x?: number, z?: number): void {
        if (!this.canPlayOneShot() || !this.ctx || !this.buses) return;
        const ctx = this.ctx;
        const now = ctx.currentTime;
        const spatialNodes: AudioNode[] = [];
        const out = this.createSpatialSend(this.buses.chimes, x, z, 22, 0.35, spatialNodes);
        const track = this.createCleanupGroup(spatialNodes);
        const freqs = [1174.66, 1760.0];
        freqs.forEach((f, i) => {
            const t = now + i * 0.038;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(f, t);
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(i === 0 ? 0.08 : 0.05, t + 0.006);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
            osc.connect(g);
            g.connect(out);
            track(osc, [osc, g]);
            osc.start(t);
            osc.stop(t + 0.45);
        });
        this.trackOneShot(0.6);
    }

    /** Backwards-compatible alias kept for any external callers; uses milestone cue. */
    public playMomentChime(): void {
        this.playMilestoneCue();
    }

    /** Serene warm harmonic swell + gentle breath when praying at a Forest Shrine. */
    public playShrinePrayer(x?: number, z?: number): void {
        if (!this.canPlayOneShot() || !this.ctx || !this.buses) return;
        const ctx = this.ctx;
        const now = ctx.currentTime;
        const spatialNodes: AudioNode[] = [];
        const out = this.createSpatialSend(this.buses.chimes, x, z, 24, 0.48, spatialNodes);
        const track = this.createCleanupGroup(spatialNodes);

        [293.66, 440.0, 587.33].forEach((freq, idx) => {
            const t = now + idx * 0.09;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = idx === 0 ? 'triangle' : 'sine';
            osc.frequency.setValueAtTime(freq, t);
            g.gain.setValueAtTime(0.0005, t);
            g.gain.exponentialRampToValueAtTime(0.085 / (idx * 0.35 + 1), t + 0.14);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 1.75);
            osc.connect(g);
            g.connect(out);
            track(osc, [osc, g]);
            osc.start(t);
            osc.stop(t + 1.8);
        });
        this.trackOneShot(1.9);
    }

    /** Airy spirit wind swell + mystical In-sen pentatonic pluck cascade when the Kitsune Maiden appears. */
    public playKitsuneAppear(x?: number, z?: number): void {
        if (!this.canPlayOneShot() || !this.ctx || !this.buses) return;
        const ctx = this.ctx;
        const now = ctx.currentTime;
        const spatialNodes: AudioNode[] = [];
        const sfxOut = this.createSpatialSend(this.buses.sfx, x, z, 28, 0.42, spatialNodes);
        const chimeOut = this.createSpatialSend(this.buses.chimes, x, z, 28, 0.52, spatialNodes);
        const track = this.createCleanupGroup(spatialNodes);

        if (this.pinkBuf) {
            const breeze = ctx.createBufferSource();
            breeze.buffer = this.pinkBuf;
            const bp = ctx.createBiquadFilter();
            bp.type = 'bandpass';
            bp.Q.value = 1.6;
            bp.frequency.setValueAtTime(260, now);
            bp.frequency.exponentialRampToValueAtTime(980, now + 0.65);
            bp.frequency.exponentialRampToValueAtTime(420, now + 1.45);
            const g = ctx.createGain();
            g.gain.setValueAtTime(0.0005, now);
            g.gain.exponentialRampToValueAtTime(0.22, now + 0.35);
            g.gain.exponentialRampToValueAtTime(0.0001, now + 1.5);
            breeze.connect(bp);
            bp.connect(g);
            g.connect(sfxOut);
            track(breeze, [breeze, bp, g]);
            breeze.start(now, Math.random() * 1.5, 1.55);
        }

        // In-sen pentatonic cascade (D4, Eb4, G4, A4, C5, D5)
        [293.66, 311.13, 392.0, 440.0, 523.25, 587.33].forEach((freq, idx) => {
            const t = now + 0.14 + idx * 0.11;
            const osc = ctx.createOscillator();
            const harm = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'triangle';
            harm.type = 'sine';
            osc.frequency.setValueAtTime(freq, t);
            harm.frequency.setValueAtTime(freq * 2, t);
            const harmGain = ctx.createGain();
            harmGain.gain.value = 0.25;
            g.gain.setValueAtTime(0.0005, t);
            g.gain.exponentialRampToValueAtTime(0.075, t + 0.025);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 1.25);
            osc.connect(g);
            harm.connect(harmGain);
            harmGain.connect(g);
            g.connect(chimeOut);
            track(osc, [osc, g]);
            track(harm, [harm, harmGain]);
            osc.start(t);
            harm.start(t);
            osc.stop(t + 1.3);
            harm.stop(t + 1.3);
        });
        this.trackOneShot(2.0);
    }

    /** Delicate 3-shake shrine maiden Kagura Suzu bell cluster. */
    public playKaguraBells(x?: number, z?: number): void {
        if (!this.canPlayOneShot() || !this.ctx || !this.buses) return;
        const ctx = this.ctx;
        const now = ctx.currentTime;
        const spatialNodes: AudioNode[] = [];
        const out = this.createSpatialSend(this.buses.chimes, x, z, 28, 0.48, spatialNodes);
        const track = this.createCleanupGroup(spatialNodes);
        const partials = [2349.32, 2959.96, 3729.31, 4698.64];

        for (let shake = 0; shake < 3; shake++) {
            const t = now + shake * 0.14;
            const amp = shake === 1 ? 0.042 : 0.032;
            for (const baseFreq of partials) {
                const osc = ctx.createOscillator();
                const g = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(baseFreq * (0.985 + Math.random() * 0.03), t);
                g.gain.setValueAtTime(0.0005, t);
                g.gain.exponentialRampToValueAtTime(amp, t + 0.006);
                g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
                osc.connect(g);
                g.connect(out);
                track(osc, [osc, g]);
                osc.start(t);
                osc.stop(t + 0.36);
            }
            if (this.whiteBuf) {
                const shimmer = ctx.createBufferSource();
                shimmer.buffer = this.whiteBuf;
                const hp = ctx.createBiquadFilter();
                hp.type = 'highpass';
                hp.frequency.value = 6500;
                const sg = ctx.createGain();
                sg.gain.setValueAtTime(0.001, t);
                sg.gain.exponentialRampToValueAtTime(0.045, t + 0.008);
                sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
                shimmer.connect(hp);
                hp.connect(sg);
                sg.connect(out);
                track(shimmer, [shimmer, hp, sg]);
                shimmer.start(t, Math.random() * 0.4, 0.13);
            }
        }
        this.trackOneShot(0.8);
    }

    /** Deep shrine bell + radiant celestial chord swell at Moon Level 2 ascension peak. */
    public playMoonAscensionPeak(x?: number, z?: number): void {
        if (!this.canPlayOneShot() || !this.ctx || !this.buses) return;
        const ctx = this.ctx;
        const now = ctx.currentTime;
        const spatialNodes: AudioNode[] = [];
        const out = this.createSpatialSend(this.buses.chimes, x, z, 34, 0.56, spatialNodes);
        const track = this.createCleanupGroup(spatialNodes);

        // Deep resonant temple bell / singing-bowl fundamental (D3 + D4)
        [146.83, 293.66].forEach((freq, idx) => {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = idx === 0 ? 'triangle' : 'sine';
            osc.frequency.setValueAtTime(freq, now);
            g.gain.setValueAtTime(0.0008, now);
            g.gain.exponentialRampToValueAtTime(idx === 0 ? 0.14 : 0.095, now + 0.045);
            g.gain.exponentialRampToValueAtTime(0.0001, now + 2.8);
            osc.connect(g);
            g.connect(out);
            track(osc, [osc, g]);
            osc.start(now);
            osc.stop(now + 2.85);
        });

        // Radiant ascending D-major/open-fifth shimmer (D5, A5, D6, F#6, A6)
        [587.33, 880.0, 1174.66, 1479.98, 1760.0].forEach((freq, idx) => {
            const t = now + 0.04 + idx * 0.08;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, t);
            g.gain.setValueAtTime(0.0005, t);
            g.gain.exponentialRampToValueAtTime(0.085 / (1 + idx * 0.14), t + 0.03);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
            osc.connect(g);
            g.connect(out);
            track(osc, [osc, g]);
            osc.start(t);
            osc.stop(t + 2.25);
        });

        if (this.pinkBuf) {
            const bloom = ctx.createBufferSource();
            bloom.buffer = this.pinkBuf;
            const bp = ctx.createBiquadFilter();
            bp.type = 'bandpass';
            bp.Q.value = 1.2;
            bp.frequency.setValueAtTime(700, now);
            bp.frequency.exponentialRampToValueAtTime(1800, now + 0.55);
            const bg = ctx.createGain();
            bg.gain.setValueAtTime(0.0005, now);
            bg.gain.exponentialRampToValueAtTime(0.14, now + 0.18);
            bg.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);
            bloom.connect(bp);
            bp.connect(bg);
            bg.connect(out);
            track(bloom, [bloom, bp, bg]);
            bloom.start(now, Math.random() * 1.2, 1.5);
        }
        this.trackOneShot(2.9);
    }

    /** Soft descending chime whisper & fading breeze as the Kitsune Maiden dissolves into wisps. */
    public playKitsuneDissolve(x?: number, z?: number): void {
        if (!this.canPlayOneShot() || !this.ctx || !this.buses) return;
        const ctx = this.ctx;
        const now = ctx.currentTime;
        const spatialNodes: AudioNode[] = [];
        const out = this.createSpatialSend(this.buses.chimes, x, z, 28, 0.45, spatialNodes);
        const track = this.createCleanupGroup(spatialNodes);

        [880.0, 783.99, 587.33].forEach((freq, idx) => {
            const t = now + idx * 0.14;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, t);
            g.gain.setValueAtTime(0.0005, t);
            g.gain.exponentialRampToValueAtTime(0.065, t + 0.03);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 1.3);
            osc.connect(g);
            g.connect(out);
            track(osc, [osc, g]);
            osc.start(t);
            osc.stop(t + 1.35);
        });

        if (this.pinkBuf) {
            const fadeBreeze = ctx.createBufferSource();
            fadeBreeze.buffer = this.pinkBuf;
            const bp = ctx.createBiquadFilter();
            bp.type = 'bandpass';
            bp.Q.value = 1.8;
            bp.frequency.setValueAtTime(900, now);
            bp.frequency.exponentialRampToValueAtTime(360, now + 1.2);
            const bg = ctx.createGain();
            bg.gain.setValueAtTime(0.0005, now);
            bg.gain.exponentialRampToValueAtTime(0.12, now + 0.15);
            bg.gain.exponentialRampToValueAtTime(0.0001, now + 1.25);
            fadeBreeze.connect(bp);
            bp.connect(bg);
            bg.connect(out);
            track(fadeBreeze, [fadeBreeze, bp, bg]);
            fadeBreeze.start(now, Math.random() * 1.2, 1.3);
        }
        this.trackOneShot(1.5);
    }

    /** Hollow descending wind/resonance when the dark torii absorbs the water-walking blessing. */
    public playToriiAbsorb(x?: number, z?: number): void {
        if (!this.canPlayOneShot() || !this.ctx || !this.buses) return;
        const ctx = this.ctx;
        const now = ctx.currentTime;
        const spatialNodes: AudioNode[] = [];
        const out = this.createSpatialSend(this.buses.sfx, x, z, 24, 0.35, spatialNodes);
        const track = this.createCleanupGroup(spatialNodes);

        [392.0, 261.63].forEach((freq, idx) => {
            const t = now + idx * 0.12;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, t);
            osc.frequency.exponentialRampToValueAtTime(freq * 0.86, t + 0.75);
            g.gain.setValueAtTime(0.001, t);
            g.gain.exponentialRampToValueAtTime(0.11, t + 0.05);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
            osc.connect(g);
            g.connect(out);
            track(osc, [osc, g]);
            osc.start(t);
            osc.stop(t + 0.9);
        });
        this.trackOneShot(1.0);
    }

    /** Airy ascending lunar breeze & shimmer chimes when activating Lunar Glide. */
    public playLunarGlideCast(x?: number, z?: number): void {
        if (!this.canPlayOneShot() || !this.ctx || !this.buses) return;
        const ctx = this.ctx;
        const now = ctx.currentTime;
        const spatialNodes: AudioNode[] = [];
        const out = this.createSpatialSend(this.buses.chimes, x, z, 28, 0.45, spatialNodes);
        const track = this.createCleanupGroup(spatialNodes);

        [659.25, 880.0, 1174.66].forEach((freq, idx) => {
            const t = now + idx * 0.075;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, t);
            g.gain.setValueAtTime(0.0005, t);
            g.gain.exponentialRampToValueAtTime(0.07, t + 0.025);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
            osc.connect(g);
            g.connect(out);
            track(osc, [osc, g]);
            osc.start(t);
            osc.stop(t + 1.0);
        });
        this.trackOneShot(1.1);
    }

    /** Crystalline water-mirror chime when a Tidepool Mirror resets Moon cooldowns. */
    public playTidepoolMirrorRecharge(x?: number, z?: number): void {
        if (!this.canPlayOneShot() || !this.ctx || !this.buses) return;
        const ctx = this.ctx;
        const now = ctx.currentTime;
        const spatialNodes: AudioNode[] = [];
        const out = this.createSpatialSend(this.buses.chimes, x, z, 24, 0.4, spatialNodes);
        const track = this.createCleanupGroup(spatialNodes);

        [587.33, 880.0, 1318.51].forEach((freq, idx) => {
            const t = now + idx * 0.065;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, t);
            g.gain.setValueAtTime(0.0005, t);
            g.gain.exponentialRampToValueAtTime(0.065, t + 0.006);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
            osc.connect(g);
            g.connect(out);
            track(osc, [osc, g]);
            osc.start(t);
            osc.stop(t + 0.9);
        });
        this.trackOneShot(1.0);
    }

    /** Deep hollow-bronze Watchtower Bell warning chime (deeper and more resonant than Tea Pavilion bell). */
    public playWatchtowerBell(x?: number, z?: number): void {
        if (!this.canPlayOneShot() || !this.ctx || !this.buses) return;
        const ctx = this.ctx;
        const now = ctx.currentTime;
        const spatialNodes: AudioNode[] = [];
        const out = this.createSpatialSend(this.buses.chimes, x, z, 34, 0.56, spatialNodes);
        const track = this.createCleanupGroup(spatialNodes);

        // Fundamental (G3 = 196 Hz) + bronze bell inharmonic partials
        const partials: ReadonlyArray<readonly [number, number, number]> = [
            [196.0, 0.24, 3.1],
            [395.9, 0.13, 2.4],
            [541.0, 0.085, 1.85],
            [780.1, 0.045, 1.2],
        ];
        for (const [freq, peak, decay] of partials) {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = freq < 260 ? 'sine' : 'triangle';
            osc.frequency.setValueAtTime(freq, now);
            osc.frequency.exponentialRampToValueAtTime(freq * 0.996, now + decay);
            g.gain.setValueAtTime(0.0005, now);
            g.gain.exponentialRampToValueAtTime(peak, now + 0.012);
            g.gain.exponentialRampToValueAtTime(0.0001, now + decay);
            osc.connect(g);
            g.connect(out);
            track(osc, [osc, g]);
            osc.start(now);
            osc.stop(now + decay + 0.05);
        }

        // Warm wooden clapper strike transient
        if (this.pinkBuf) {
            const strike = ctx.createBufferSource();
            strike.buffer = this.pinkBuf;
            const bp = ctx.createBiquadFilter();
            bp.type = 'bandpass';
            bp.frequency.value = 620;
            bp.Q.value = 2.8;
            const sg = ctx.createGain();
            sg.gain.setValueAtTime(0.18, now);
            sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
            strike.connect(bp);
            bp.connect(sg);
            sg.connect(out);
            track(strike, [strike, bp, sg]);
            strike.start(now, Math.random() * 1.2, 0.1);
        }
        this.trackOneShot(3.2);
    }

    /** Woody flexible hollow-bamboo spring launch ("thwock-twang") + light upward air rush. */
    public playBambooSpring(x?: number, z?: number): void {
        if (!this.canPlayOneShot() || !this.ctx || !this.buses) return;
        const ctx = this.ctx;
        const now = ctx.currentTime;
        const pitchVar = 0.95 + Math.random() * 0.1;
        const spatialNodes: AudioNode[] = [];
        const out = this.createSpatialSend(this.buses.sfx, x, z, 24, 0.34, spatialNodes);
        const track = this.createCleanupGroup(spatialNodes);

        const body = ctx.createOscillator();
        const bodyFilter = ctx.createBiquadFilter();
        const bodyGain = ctx.createGain();
        body.type = 'triangle';
        body.frequency.setValueAtTime(142 * pitchVar, now);
        body.frequency.exponentialRampToValueAtTime(318 * pitchVar, now + 0.065);
        body.frequency.exponentialRampToValueAtTime(210 * pitchVar, now + 0.28);

        bodyFilter.type = 'bandpass';
        bodyFilter.frequency.setValueAtTime(520 * pitchVar, now);
        bodyFilter.Q.value = 2.2;

        bodyGain.gain.setValueAtTime(0.001, now);
        bodyGain.gain.exponentialRampToValueAtTime(0.32, now + 0.014);
        bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);

        body.connect(bodyFilter);
        bodyFilter.connect(bodyGain);
        bodyGain.connect(out);
        track(body, [body, bodyFilter, bodyGain]);
        body.start(now);
        body.stop(now + 0.34);

        if (this.pinkBuf) {
            const rush = ctx.createBufferSource();
            rush.buffer = this.pinkBuf;
            const hp = ctx.createBiquadFilter();
            hp.type = 'bandpass';
            hp.Q.value = 1.4;
            hp.frequency.setValueAtTime(480, now);
            hp.frequency.exponentialRampToValueAtTime(1450, now + 0.24);
            const rg = ctx.createGain();
            rg.gain.setValueAtTime(0.001, now);
            rg.gain.exponentialRampToValueAtTime(0.14, now + 0.045);
            rg.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
            rush.connect(hp);
            hp.connect(rg);
            rg.connect(out);
            track(rush, [rush, hp, rg]);
            rush.start(now, Math.random() * 1.4, 0.36);
        }
        this.trackOneShot(0.45);
    }

    /** Deep rushing water recession swell when a Watchtower Bell or Moon Lv4 draws the Deep Tide away. */
    public playDeepTideDrain(): void {
        if (!this.canPlayOneShot() || !this.ctx || !this.buses) return;
        const ctx = this.ctx;
        const now = ctx.currentTime;
        const out = this.buses.sfx;

        if (this.pinkBuf) {
            const wash = ctx.createBufferSource();
            wash.buffer = this.pinkBuf;
            const lp = ctx.createBiquadFilter();
            lp.type = 'lowpass';
            lp.Q.value = 1.2;
            lp.frequency.setValueAtTime(540, now);
            lp.frequency.exponentialRampToValueAtTime(145, now + 2.5);
            const wg = ctx.createGain();
            wg.gain.setValueAtTime(0.0008, now);
            wg.gain.exponentialRampToValueAtTime(0.24, now + 0.45);
            wg.gain.exponentialRampToValueAtTime(0.0001, now + 2.65);
            wash.connect(lp);
            lp.connect(wg);
            wg.connect(out);
            this.cleanupOnEnded(wash, [wash, lp, wg]);
            wash.start(now, Math.random() * 1.0, 2.7);
        }

        const sub = ctx.createOscillator();
        const sg = ctx.createGain();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(72, now);
        sub.frequency.exponentialRampToValueAtTime(48, now + 2.2);
        sg.gain.setValueAtTime(0.0008, now);
        sg.gain.exponentialRampToValueAtTime(0.14, now + 0.35);
        sg.gain.exponentialRampToValueAtTime(0.0001, now + 2.35);
        sub.connect(sg);
        sg.connect(out);
        this.cleanupOnEnded(sub, [sub, sg]);
        sub.start(now);
        sub.stop(now + 2.4);
        this.trackOneShot(2.75);
    }

    /** Gentle spectral memory shimmer when inspecting a Sunken Valley artifact apparition. */
    public playMemoryApparition(x?: number, z?: number): void {
        if (!this.canPlayOneShot() || !this.ctx || !this.buses) return;
        const ctx = this.ctx;
        const now = ctx.currentTime;
        const spatialNodes: AudioNode[] = [];
        const sfxOut = this.createSpatialSend(this.buses.sfx, x, z, 26, 0.34, spatialNodes);
        const chimeOut = this.createSpatialSend(this.buses.chimes, x, z, 26, 0.44, spatialNodes);
        const track = this.createCleanupGroup(spatialNodes);

        if (this.pinkBuf) {
            const veil = ctx.createBufferSource();
            veil.buffer = this.pinkBuf;
            const bp = ctx.createBiquadFilter();
            bp.type = 'bandpass';
            bp.Q.value = 1.8;
            bp.frequency.setValueAtTime(320, now);
            bp.frequency.exponentialRampToValueAtTime(860, now + 0.55);
            bp.frequency.exponentialRampToValueAtTime(380, now + 1.25);
            const g = ctx.createGain();
            g.gain.setValueAtTime(0.0005, now);
            g.gain.exponentialRampToValueAtTime(0.16, now + 0.28);
            g.gain.exponentialRampToValueAtTime(0.0001, now + 1.3);
            veil.connect(bp);
            bp.connect(g);
            g.connect(sfxOut);
            track(veil, [veil, bp, g]);
            veil.start(now, Math.random() * 1.4, 1.35);
        }

        [392.0, 493.88, 587.33, 783.99].forEach((freq, idx) => {
            const t = now + 0.1 + idx * 0.13;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, t);
            g.gain.setValueAtTime(0.0005, t);
            g.gain.exponentialRampToValueAtTime(0.06, t + 0.03);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
            osc.connect(g);
            g.connect(chimeOut);
            track(osc, [osc, g]);
            osc.start(t);
            osc.stop(t + 1.25);
        });
        this.trackOneShot(1.8);
    }

    public playResourceChime(kind: ResourceKind, x?: number, z?: number): void {
        if (!this.canPlayOneShot() || !this.ctx || !this.buses) return;
        const ctx = this.ctx;
        const now = ctx.currentTime;
        const jitter = 0.97 + Math.random() * 0.06;
        const freqs = kind === 'starlight' ? [1046.5 * jitter, 1567.98 * jitter] : [783.99 * jitter, 1174.66 * jitter];
        const peak = kind === 'starlight' ? 0.075 : 0.065;
        const tail = kind === 'starlight' ? 0.9 : 0.55;
        const spatialNodes: AudioNode[] = [];
        const out = this.createSpatialSend(this.buses.sfx, x, z, 20, 0.28, spatialNodes);
        const track = this.createCleanupGroup(spatialNodes);

        freqs.forEach((f, idx) => {
            const t = now + idx * 0.055;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = idx === 0 && kind === 'sunmotes' ? 'triangle' : 'sine';
            osc.frequency.setValueAtTime(f, t);
            g.gain.setValueAtTime(0.001, t);
            g.gain.exponentialRampToValueAtTime(peak, t + 0.015);
            g.gain.exponentialRampToValueAtTime(0.0001, t + tail);
            osc.connect(g);
            g.connect(out);
            track(osc, [osc, g]);
            osc.start(t);
            osc.stop(t + tail + 0.05);
        });
        this.trackOneShot(tail + 0.12);
    }

    /** Enable or disable zone-based spatial echo and note sustain for playable instruments (0 = dry, 1 = lush echo). */
    public setInstrumentEcho(amount01: number): void {
        const clamped = Math.max(0, Math.min(1, amount01));
        this.instrumentEcho = clamped;
        if (!this.ctx || !this.buses) return;
        const now = this.ctx.currentTime;
        this.buses.instEchoSend.gain.setTargetAtTime(clamped * 0.36, now, 0.25);
        this.buses.instEchoRevSend.gain.setTargetAtTime(clamped * 0.42, now, 0.25);
    }

    public playInstrumentNote(id: InstrumentId, midiNote: number, x?: number, z?: number): void {
        if (id === 'ocarina') {
            this.playOcarinaNote(midiNote, x, z);
        } else if (id === 'glassKalimba') {
            this.playGlassKalimbaNote(midiNote, x, z);
        } else if (id === 'bambooFlute') {
            this.playBambooFluteNote(midiNote, x, z);
        } else {
            this.playUkuleleNote(midiNote, x, z);
        }
    }

    private prepareInstrumentVoice(now: number, maxVoices: number): void {
        for (let i = this.ukuleleVoices.length - 1; i >= 0; i--) {
            if (this.ukuleleVoices[i]!.endTime <= now) {
                this.ukuleleVoices.splice(i, 1);
            }
        }
        while (this.ukuleleVoices.length >= maxVoices) {
            const oldest = this.ukuleleVoices.shift()!;
            try {
                oldest.env.gain.cancelScheduledValues(now);
                oldest.env.gain.setTargetAtTime(0, now, 0.005);
                oldest.osc.stop(now + 0.028);
                oldest.extraOsc?.stop(now + 0.028);
            } catch {
                // Ignore already-stopped oscillator
            }
        }
    }

    private connectInstrumentOutput(
        env: GainNode,
        targetBus: GainNode,
        x?: number,
        z?: number,
        ownedNodes?: AudioNode[],
    ): void {
        if (!this.ctx) return;
        if (x !== undefined && z !== undefined) {
            const dx = x - this.listener.x;
            const dz = z - this.listener.z;
            const distSq = dx * dx + dz * dz;
            if (distSq >= 0.25) {
                const dist = Math.sqrt(distSq);
                const atten =
                    dist <= 1.5 ? 1.0 : Math.pow(Math.max(0.06, 1 - (dist - 1.5) / 30), 1.35);
                const gain = this.ctx.createGain();
                gain.gain.value = atten;
                const panner = this.ctx.createStereoPanner();
                panner.pan.value = this.computePan(x, z);
                env.connect(gain);
                gain.connect(panner);
                panner.connect(targetBus);
                ownedNodes?.push(gain, panner);
                return;
            }
        }
        env.connect(targetBus);
    }

    public playUkuleleNote(midiNote: number, x?: number, z?: number): void {
        if (!this.started || !this.ctx || !this.buses || !this.enabled) return;
        const ctx = this.ctx;
        const now = ctx.currentTime;
        const budget = AUDIO_QUALITY_BUDGET[this.quality];
        this.prepareInstrumentVoice(now, budget.maxVoices);

        const freq = 440 * Math.pow(2, (midiNote - 69) / 12);
        const sustainMult = 1 + this.instrumentEcho * 0.55;
        const decay = Math.max(0.72, Math.min(1.35, 1.3 - (midiNote - 55) * 0.014)) * sustainMult;

        // Plucked string brightness sweep into shared wooden body resonance & reverb bus
        const pluckFilter = ctx.createBiquadFilter();
        pluckFilter.type = 'lowpass';
        pluckFilter.Q.value = 1.1;
        pluckFilter.frequency.setValueAtTime(Math.min(7200, freq * 6.8), now);
        pluckFilter.frequency.exponentialRampToValueAtTime(Math.min(2600, freq * 1.9), now + 0.19);

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, now);
        env.gain.exponentialRampToValueAtTime(0.22, now + 0.004);
        env.gain.exponentialRampToValueAtTime(0.09, now + 0.085);
        env.gain.exponentialRampToValueAtTime(0.0001, now + decay);

        const osc = ctx.createOscillator();
        if (this.ukuleleWave) {
            osc.setPeriodicWave(this.ukuleleWave);
        } else {
            osc.type = 'triangle';
        }
        osc.frequency.setValueAtTime(freq, now);

        const sharedNodes: AudioNode[] = [];
        osc.connect(pluckFilter);
        pluckFilter.connect(env);
        this.connectInstrumentOutput(env, this.buses.instrumentIn, x, z, sharedNodes);
        const track = this.createCleanupGroup(sharedNodes);

        const endTime = now + decay + 0.04;
        track(osc, [osc, pluckFilter, env]);
        osc.start(now);
        osc.stop(endTime);
        this.ukuleleVoices.push({ osc, env, endTime });

        // Finger/nylon attack transient only on medium/high quality under light load
        if (this.whiteBuf && this.ukuleleVoices.length <= budget.pluckNoiseCutoff) {
            const pluckNoise = ctx.createBufferSource();
            pluckNoise.buffer = this.whiteBuf;
            const pFilter = ctx.createBiquadFilter();
            pFilter.type = 'bandpass';
            pFilter.frequency.value = Math.min(4600, freq * 4.2);
            pFilter.Q.value = 1.4;
            const pg = ctx.createGain();
            pg.gain.setValueAtTime(0.001, now);
            pg.gain.exponentialRampToValueAtTime(0.075, now + 0.002);
            pg.gain.exponentialRampToValueAtTime(0.0001, now + 0.02);
            pluckNoise.connect(pFilter);
            pFilter.connect(pg);
            pg.connect(pluckFilter);
            track(pluckNoise, [pluckNoise, pFilter, pg]);
            pluckNoise.start(now, Math.random() * 0.5, 0.024);
        }
    }

    public playOcarinaNote(midiNote: number, x?: number, z?: number): void {
        if (!this.started || !this.ctx || !this.buses || !this.enabled) return;
        const ctx = this.ctx;
        const now = ctx.currentTime;
        const budget = AUDIO_QUALITY_BUDGET[this.quality];
        this.prepareInstrumentVoice(now, budget.maxVoices);

        const freq = 440 * Math.pow(2, (midiNote - 69) / 12);
        const sustainMult = 1 + this.instrumentEcho * 0.55;
        const decay = 1.05 * sustainMult;

        const osc = ctx.createOscillator();
        if (this.ocarinaWave) {
            osc.setPeriodicWave(this.ocarinaWave);
        } else {
            osc.type = 'sine';
        }
        // Subtle pitch scoop on breath onset for natural ceramic vessel warmth
        osc.frequency.setValueAtTime(freq * 0.985, now);
        osc.frequency.exponentialRampToValueAtTime(freq, now + 0.032);

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, now);
        env.gain.exponentialRampToValueAtTime(0.21, now + 0.034);
        env.gain.exponentialRampToValueAtTime(0.14, now + 0.24);
        env.gain.exponentialRampToValueAtTime(0.0001, now + decay);

        const sharedNodes: AudioNode[] = [];
        osc.connect(env);
        this.connectInstrumentOutput(env, this.buses.ocarinaIn, x, z, sharedNodes);
        const track = this.createCleanupGroup(sharedNodes);

        const endTime = now + decay + 0.04;
        track(osc, [osc, env]);
        osc.start(now);
        osc.stop(endTime);
        this.ukuleleVoices.push({ osc, env, endTime });

        // Soft airy breath chiff only under light load
        if (this.whiteBuf && this.ukuleleVoices.length <= budget.pluckNoiseCutoff) {
            const breath = ctx.createBufferSource();
            breath.buffer = this.whiteBuf;
            const bFilter = ctx.createBiquadFilter();
            bFilter.type = 'bandpass';
            bFilter.frequency.value = Math.min(3400, Math.max(700, freq * 1.15));
            bFilter.Q.value = 3.2;
            const bg = ctx.createGain();
            bg.gain.setValueAtTime(0.0005, now);
            bg.gain.exponentialRampToValueAtTime(0.028, now + 0.014);
            bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
            breath.connect(bFilter);
            bFilter.connect(bg);
            bg.connect(env);
            track(breath, [breath, bFilter, bg]);
            breath.start(now, Math.random() * 0.5, 0.1);
        }
    }

    public playBambooFluteNote(midiNote: number, x?: number, z?: number): void {
        if (!this.started || !this.ctx || !this.buses || !this.enabled) return;
        const ctx = this.ctx;
        const now = ctx.currentTime;
        const budget = AUDIO_QUALITY_BUDGET[this.quality];
        this.prepareInstrumentVoice(now, budget.maxVoices);

        const freq = 440 * Math.pow(2, (midiNote - 69) / 12);
        const sustainMult = 1 + this.instrumentEcho * 0.6;
        const decay = 1.32 * sustainMult;

        // Woody hollow bamboo body carrier with gentle pitch-bend breath onset
        const osc = ctx.createOscillator();
        if (this.bambooFluteWave) {
            osc.setPeriodicWave(this.bambooFluteWave);
        } else {
            osc.type = 'triangle';
        }
        osc.frequency.setValueAtTime(freq * 0.968, now);
        osc.frequency.exponentialRampToValueAtTime(freq, now + 0.052);

        // Gentle delayed expressive vibrato (shinobue / shakuhachi shimmer)
        const vibOsc = ctx.createOscillator();
        vibOsc.type = 'sine';
        vibOsc.frequency.value = 5.1;
        const vibGain = ctx.createGain();
        vibGain.gain.setValueAtTime(0.0001, now);
        vibGain.gain.linearRampToValueAtTime(freq * 0.0085, now + 0.28);
        vibGain.gain.exponentialRampToValueAtTime(0.0001, now + decay);
        vibOsc.connect(vibGain);
        vibGain.connect(osc.frequency);

        // Warm woody formant shaping
        const bodyFilter = ctx.createBiquadFilter();
        bodyFilter.type = 'lowpass';
        bodyFilter.Q.value = 1.35;
        bodyFilter.frequency.setValueAtTime(Math.min(5400, freq * 4.4), now);
        bodyFilter.frequency.exponentialRampToValueAtTime(Math.min(2600, freq * 2.15), now + 0.32);

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, now);
        env.gain.exponentialRampToValueAtTime(0.19, now + 0.048);
        env.gain.exponentialRampToValueAtTime(0.14, now + 0.34);
        env.gain.exponentialRampToValueAtTime(0.0001, now + decay);

        const sharedNodes: AudioNode[] = [];
        osc.connect(bodyFilter);
        bodyFilter.connect(env);
        this.connectInstrumentOutput(env, this.buses.ocarinaIn, x, z, sharedNodes);
        const track = this.createCleanupGroup(sharedNodes);

        const endTime = now + decay + 0.05;
        track(osc, [osc, bodyFilter, env]);
        track(vibOsc, [vibOsc, vibGain]);
        osc.start(now);
        osc.stop(endTime);
        vibOsc.start(now);
        vibOsc.stop(endTime);
        this.ukuleleVoices.push({ osc, extraOsc: vibOsc, env, endTime });

        // Prominent woody breath-edge chiff (distinct from ceramic ocarina)
        if (this.whiteBuf && this.ukuleleVoices.length <= budget.pluckNoiseCutoff) {
            const breath = ctx.createBufferSource();
            breath.buffer = this.whiteBuf;
            const bFilter = ctx.createBiquadFilter();
            bFilter.type = 'bandpass';
            bFilter.frequency.value = Math.min(4200, Math.max(1100, freq * 1.95));
            bFilter.Q.value = 2.4;
            const bg = ctx.createGain();
            bg.gain.setValueAtTime(0.0005, now);
            bg.gain.exponentialRampToValueAtTime(0.062, now + 0.022);
            bg.gain.exponentialRampToValueAtTime(0.012, now + 0.14);
            bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
            breath.connect(bFilter);
            bFilter.connect(bg);
            bg.connect(env);
            track(breath, [breath, bFilter, bg]);
            breath.start(now, Math.random() * 0.5, 0.42);
        }
    }

    public playGlassKalimbaNote(midiNote: number, x?: number, z?: number): void {
        if (!this.started || !this.ctx || !this.buses || !this.enabled) return;
        const ctx = this.ctx;
        const now = ctx.currentTime;
        const budget = AUDIO_QUALITY_BUDGET[this.quality];
        this.prepareInstrumentVoice(now, budget.maxVoices);

        const freq = 440 * Math.pow(2, (midiNote - 69) / 12);
        const sustainMult = 1 + this.instrumentEcho * 0.55;
        const decay = Math.max(1.25, Math.min(2.15, 1.95 - (midiNote - 55) * 0.016)) * sustainMult;

        // 1. Singing glass-kalimba fundamental carrier with brief FM tine-strike modulation
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);

        // Short FM tine-strike modulator (~2.756x cantilevered bar ratio): creates the crisp glassy thumb-piano "plink"
        const fmMod = ctx.createOscillator();
        fmMod.type = 'sine';
        fmMod.frequency.setValueAtTime(Math.min(9800, freq * 2.756), now);
        const fmDepth = ctx.createGain();
        fmDepth.gain.setValueAtTime(Math.min(1800, freq * 1.35), now);
        fmDepth.gain.exponentialRampToValueAtTime(0.01, now + 0.044);
        fmMod.connect(fmDepth);
        fmDepth.connect(osc.frequency);

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, now);
        env.gain.exponentialRampToValueAtTime(0.26, now + 0.004);
        env.gain.exponentialRampToValueAtTime(0.0001, now + decay);

        // 2. Lingering inharmonic tine overtone (~2.756x) for hollow thumb-piano bell resonance
        const tineFreq = Math.min(10800, freq * 2.756);
        const tineOsc = ctx.createOscillator();
        tineOsc.type = 'sine';
        tineOsc.frequency.setValueAtTime(tineFreq, now);

        const tineDecay = Math.min(0.38, 0.24 * sustainMult);
        const tineGain = ctx.createGain();
        tineGain.gain.setValueAtTime(0.0001, now);
        tineGain.gain.exponentialRampToValueAtTime(0.068, now + 0.002);
        tineGain.gain.exponentialRampToValueAtTime(0.0001, now + tineDecay);

        const voiceOut = ctx.createGain();
        const sharedNodes: AudioNode[] = [voiceOut];
        osc.connect(env);
        env.connect(voiceOut);
        tineOsc.connect(tineGain);
        tineGain.connect(voiceOut);
        this.connectInstrumentOutput(voiceOut, this.buses.ocarinaIn, x, z, sharedNodes);
        const track = this.createCleanupGroup(sharedNodes);

        // 3. Under light load: add celesta-like octave shimmer (+0.6 Hz gentle beating) + high crystal tine mode (~5.404x)
        if (this.ukuleleVoices.length <= budget.pluckNoiseCutoff) {
            const shimmerOsc = ctx.createOscillator();
            shimmerOsc.type = 'sine';
            shimmerOsc.frequency.setValueAtTime(Math.min(11500, freq * 2.0 + 0.6), now);
            const shimmerGain = ctx.createGain();
            shimmerGain.gain.setValueAtTime(0.0001, now);
            shimmerGain.gain.exponentialRampToValueAtTime(0.045, now + 0.006);
            shimmerGain.gain.exponentialRampToValueAtTime(0.0001, now + Math.min(0.65, decay * 0.45));
            shimmerOsc.connect(shimmerGain);
            shimmerGain.connect(voiceOut);
            track(shimmerOsc, [shimmerOsc, shimmerGain]);
            shimmerOsc.start(now);
            shimmerOsc.stop(now + Math.min(0.7, decay * 0.48));

            const crystalFreq = Math.min(11800, freq * 5.404);
            const crystalOsc = ctx.createOscillator();
            crystalOsc.type = 'sine';
            crystalOsc.frequency.setValueAtTime(crystalFreq, now);
            const crystalGain = ctx.createGain();
            crystalGain.gain.setValueAtTime(0.0001, now);
            crystalGain.gain.exponentialRampToValueAtTime(0.052, now + 0.0015);
            crystalGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
            crystalOsc.connect(crystalGain);
            crystalGain.connect(voiceOut);
            track(crystalOsc, [crystalOsc, crystalGain]);
            crystalOsc.start(now);
            crystalOsc.stop(now + 0.085);
        }

        const endTime = now + decay + 0.04;
        track(osc, [osc, env]);
        track(fmMod, [fmMod, fmDepth]);
        track(tineOsc, [tineOsc, tineGain]);
        osc.start(now);
        osc.stop(endTime);
        fmMod.start(now);
        fmMod.stop(now + 0.055);
        tineOsc.start(now);
        tineOsc.stop(now + tineDecay + 0.03);
        this.ukuleleVoices.push({ osc, extraOsc: tineOsc, env: voiceOut, endTime });
    }

    public dispose(): void {
        this.muteGen++;
        if (this.suspendTimer !== null) {
            clearTimeout(this.suspendTimer);
            this.suspendTimer = null;
        }
        if (this.ctx) {
            void this.ctx.close();
            this.ctx = null;
            this.master = null;
            this.limiter = null;
            this.reverb = null;
            this.convolverGate = null;
            this.delayGate = null;
            this.reverbBus = null;
            this.reverbReturn = null;
            this.buses = null;
            this.filters = null;
            this.gains = null;
            this.cracklePan = null;
            this.ukuleleWave = null;
            this.ocarinaWave = null;
            this.bambooFluteWave = null;
            this.pinkBuf = null;
            this.whiteBuf = null;
            this.crackleBuf = null;
            this.started = false;
            this.activeVoiceEnds.length = 0;
            this.ukuleleVoices.length = 0;
        }
    }

    private syncReverbMode(): void {
        if (!this.ctx || !this.reverbBus || !this.reverbReturn || !this.delayGate) return;
        const wantConvolver = AUDIO_QUALITY_BUDGET[this.quality].useConvolver;
        if (wantConvolver && !this.reverb) {
            const convolver = this.ctx.createConvolver();
            convolver.buffer = this.buildCoastalImpulse(this.ctx, 1.45);
            const convolverGate = this.ctx.createGain();
            convolverGate.gain.value = 0;
            this.reverbBus.connect(convolver);
            convolver.connect(convolverGate);
            convolverGate.connect(this.reverbReturn);
            this.reverb = convolver;
            this.convolverGate = convolverGate;
        }
        const now = this.ctx.currentTime;
        this.delayGate.gain.setTargetAtTime(wantConvolver ? 0 : 1, now, 0.03);
        if (this.convolverGate) {
            this.convolverGate.gain.setTargetAtTime(wantConvolver ? 1 : 0, now, 0.03);
        }
    }

    private buildUkuleleWave(ctx: AudioContext): PeriodicWave {
        const harmonics = 10;
        const real = new Float32Array(harmonics);
        const imag = new Float32Array(harmonics);
        for (let k = 1; k < harmonics; k += 2) {
            const tri = (8 / (Math.PI * Math.PI)) * (Math.pow(-1, (k - 1) / 2) / (k * k));
            imag[k] = tri * 0.85;
        }
        imag[2] += 0.28;
        imag[3] += 0.09;
        imag[4] += 0.04;
        return ctx.createPeriodicWave(real, imag);
    }

    private buildOcarinaWave(ctx: AudioContext): PeriodicWave {
        const real = new Float32Array(4);
        const imag = new Float32Array(4);
        imag[1] = 1.0;
        imag[2] = 0.08;
        imag[3] = 0.025;
        return ctx.createPeriodicWave(real, imag);
    }

    private buildBambooFluteWave(ctx: AudioContext): PeriodicWave {
        // Hollow transverse bamboo flute: rich 2nd & 3rd harmonics with gentle odd-harmonic edge
        const real = new Float32Array(7);
        const imag = new Float32Array(7);
        imag[1] = 1.0;
        imag[2] = 0.34;
        imag[3] = 0.19;
        imag[4] = 0.06;
        imag[5] = 0.045;
        imag[6] = 0.015;
        return ctx.createPeriodicWave(real, imag);
    }

    private applyBusTargets(tau: number): void {
        if (!this.ctx || !this.buses) return;
        const now = this.ctx.currentTime;
        const musicGain = sliderGain(this.mix.music);
        this.buses.chimes.gain.setTargetAtTime(sliderGain(this.mix.chimes), now, tau);
        this.buses.sfx.gain.setTargetAtTime(sliderGain(this.mix.sfx), now, tau);
        this.buses.instrument.gain.setTargetAtTime(musicGain, now, tau);
        this.buses.instrumentRev.gain.setTargetAtTime(musicGain, now, tau);
    }

    private canPlayOneShot(): boolean {
        if (!this.started || !this.ctx || !this.buses || !this.enabled) return false;
        const now = this.ctx.currentTime;
        for (let i = this.activeVoiceEnds.length - 1; i >= 0; i--) {
            if (this.activeVoiceEnds[i]! <= now) {
                this.activeVoiceEnds.splice(i, 1);
            }
        }
        const maxOneShots = AUDIO_QUALITY_BUDGET[this.quality].maxOneShots;
        return this.activeVoiceEnds.length + this.ukuleleVoices.length < maxOneShots;
    }

    private trackOneShot(durationSec: number): void {
        if (!this.ctx) return;
        this.activeVoiceEnds.push(this.ctx.currentTime + durationSec);
    }

    private computePan(worldX: number, worldZ: number): number {
        const dx = worldX - this.listener.x;
        const dz = worldZ - this.listener.z;
        const dot = dx * this.listener.rightX + dz * this.listener.rightZ;
        return Math.max(-0.82, Math.min(0.82, dot / 9.0));
    }

    private disconnectNodes(nodes: readonly AudioNode[]): void {
        for (let i = 0; i < nodes.length; i++) {
            try {
                nodes[i]!.disconnect();
            } catch {
                // Node may already be disconnected
            }
        }
    }

    private cleanupOnEnded(source: AudioScheduledSourceNode, nodes: readonly AudioNode[]): void {
        source.onended = () => {
            source.onended = null;
            this.disconnectNodes(nodes);
        };
    }

    private createCleanupGroup(
        sharedNodes: readonly AudioNode[],
    ): (source: AudioScheduledSourceNode, nodes: readonly AudioNode[]) => void {
        let remaining = 0;
        return (source, nodes) => {
            remaining++;
            source.onended = () => {
                source.onended = null;
                this.disconnectNodes(nodes);
                remaining--;
                if (remaining <= 0) {
                    this.disconnectNodes(sharedNodes);
                }
            };
        };
    }

    private createSpatialSend(
        bus: GainNode,
        x: number | undefined,
        z: number | undefined,
        maxDist: number,
        reverbSendAmount: number,
        ownedNodes?: AudioNode[],
    ): AudioNode {
        const ctx = this.ctx!;
        const target = bus;

        if (x === undefined || z === undefined) {
            if (this.reverbBus && reverbSendAmount > 0) {
                const split = ctx.createGain();
                split.connect(target);
                const rev = ctx.createGain();
                rev.gain.value = reverbSendAmount;
                split.connect(rev);
                rev.connect(this.reverbBus);
                ownedNodes?.push(split, rev);
                return split;
            }
            return target;
        }

        const dx = x - this.listener.x;
        const dz = z - this.listener.z;
        const dist = Math.hypot(dx, dz);
        const atten = dist <= 1.5 ? 1.0 : Math.pow(Math.max(0.06, 1 - (dist - 1.5) / maxDist), 1.35);

        const gain = ctx.createGain();
        gain.gain.value = atten;

        const panner = ctx.createStereoPanner();
        panner.pan.value = this.computePan(x, z);

        gain.connect(panner);
        panner.connect(target);
        ownedNodes?.push(gain, panner);
        if (this.reverbBus && reverbSendAmount > 0) {
            const rev = ctx.createGain();
            rev.gain.value = reverbSendAmount;
            panner.connect(rev);
            rev.connect(this.reverbBus);
            ownedNodes?.push(rev);
        }
        return gain;
    }

    private spawnEmberPops(
        out: AudioNode,
        startTime: number,
        count: number,
        peakGain: number,
        track?: (source: AudioScheduledSourceNode, nodes: readonly AudioNode[]) => void,
    ): void {
        if (!this.ctx || !this.whiteBuf) return;
        const ctx = this.ctx;
        for (let i = 0; i < count; i++) {
            const t = startTime + i * (0.06 + Math.random() * 0.08);
            const pop = ctx.createBufferSource();
            pop.buffer = this.whiteBuf;
            const filter = ctx.createBiquadFilter();
            filter.type = 'bandpass';
            filter.frequency.value = 1800 + Math.random() * 2600;
            filter.Q.value = 4.5;

            const g = ctx.createGain();
            const level = peakGain * (0.55 + Math.random() * 0.55);
            g.gain.setValueAtTime(0.0005, t);
            g.gain.exponentialRampToValueAtTime(level, t + 0.003);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 0.022);

            pop.connect(filter);
            filter.connect(g);
            g.connect(out);
            if (track) {
                track(pop, [pop, filter, g]);
            } else {
                this.cleanupOnEnded(pop, [pop, filter, g]);
            }
            pop.start(t, Math.random() * 0.7, 0.028);
        }
    }

    private buildPinkNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
        const len = Math.floor(ctx.sampleRate * seconds);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < len; i++) {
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
        return buf;
    }

    private buildWhiteNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
        const len = Math.floor(ctx.sampleRate * seconds);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
            data[i] = Math.random() * 2 - 1;
        }
        return buf;
    }

    private buildEmberCrackleBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
        const len = Math.floor(ctx.sampleRate * seconds);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        let env = 0;
        for (let i = 0; i < len; i++) {
            // Sparse random micro-pops over very faint whisper
            if (Math.random() < 0.0022) {
                env = 0.45 + Math.random() * 0.55;
            } else {
                env *= 0.975;
            }
            const noise = Math.random() * 2 - 1;
            data[i] = noise * (0.04 + env * 0.72);
        }
        return buf;
    }

    private buildCoastalImpulse(ctx: AudioContext, seconds: number): AudioBuffer {
        const len = Math.floor(ctx.sampleRate * seconds);
        const buf = ctx.createBuffer(2, len, ctx.sampleRate);
        for (let ch = 0; ch < 2; ch++) {
            const data = buf.getChannelData(ch);
            let lp = 0;
            for (let i = 0; i < len; i++) {
                const t = i / len;
                const decay = Math.pow(1 - t, 2.8);
                // Gentle low-passed early air reflection
                lp = lp * 0.68 + (Math.random() * 2 - 1) * 0.32;
                data[i] = lp * decay * 0.42;
            }
        }
        return buf;
    }
}
