import type { AudioEngine } from '../environment/AudioEngine';

export type SandSketchPhase =
    | 'lobby'
    | 'inviting'
    | 'picking'
    | 'drawing'
    | 'round_end'
    | 'match_end'
    | 'practice';

export type SandSketchRole = 'drawer' | 'guesser' | 'practice';

export interface SandSketchPeer {
    readonly userId: string;
    readonly displayName: string;
    readonly cloakColor: string;
}

export interface SandSketchGuessEntry {
    readonly sender: string;
    readonly text: string;
    readonly kind: 'guess' | 'close' | 'correct' | 'system';
}

export interface SandSketchSnapshot {
    readonly phase: SandSketchPhase;
    readonly role: SandSketchRole;
    readonly peerName: string | null;
    readonly round: number;
    readonly totalRounds: number;
    readonly timeLeftSec: number;
    readonly selfScore: number;
    readonly peerScore: number;
    readonly promptChoices: readonly string[];
    readonly activeWord: string | null;
    readonly maskedWord: string;
    readonly revealedWord: string | null;
    readonly roundBanner: string | null;
    readonly guesses: readonly SandSketchGuessEntry[];
    readonly selectedColor: string;
    readonly selectedSize: number;
}

export interface SandSketchCallbacks {
    readonly getSelfUser: () => { userId: string | null; displayName: string };
    readonly sendPeerMsg: (toUserId: string, payload: Record<string, unknown>) => void;
    readonly onSnapshot: (snap: SandSketchSnapshot) => void;
    readonly onMatchFinish: (score: number, roundsWon: number) => void;
}

export interface SandPaletteColor {
    readonly id: string;
    readonly label: string;
    readonly hex: string;
    readonly carved?: boolean;
}

export const SAND_PALETTE: readonly SandPaletteColor[] = [
    { id: 'carved', label: 'Wet Sand', hex: '#7a5d3b', carved: true },
    { id: 'ink', label: 'Driftwood', hex: '#2a221b' },
    { id: 'seafoam', label: 'Seafoam', hex: '#2e9e91' },
    { id: 'coral', label: 'Coral', hex: '#d96254' },
    { id: 'starlight', label: 'Starlight', hex: '#4b7fd6' },
    { id: 'sunmote', label: 'Sunmote', hex: '#d99a26' },
    { id: 'chalk', label: 'Shell Chalk', hex: '#faf6eb' },
] as const;

export const SAND_BRUSH_SIZES = [4, 9, 17] as const;

const PROMPT_DECK: readonly string[] = [
    // Coastal & LowTide themed
    'jellyfish',
    'lantern',
    'paper boat',
    'lighthouse',
    'crescent moon',
    'seashell',
    'starfish',
    'campfire',
    'whale',
    'anchor',
    'octopus',
    'waterfall',
    'teapot',
    'bamboo',
    'kitsune',
    'ukulele',
    'seagull',
    'crab',
    'island',
    'wave',
    'pearl',
    'compass',
    'hammock',
    'fishing rod',
    'driftwood',
    'wind chime',
    'sandcastle',
    'turtle',
    'dolphin',
    'coral',
    // Classic fun Pictionary prompts
    'umbrella',
    'bicycle',
    'cat',
    'cloud',
    'guitar',
    'pineapple',
    'rainbow',
    'castle',
    'rocket',
    'mushroom',
    'butterfly',
    'cactus',
    'coffee cup',
    'hourglass',
    'telescope',
    'hot air balloon',
    'penguin',
    'snowman',
    'kite',
    'crown',
    'key',
    'candle',
    'book',
    'mountain',
    'volcano',
    'ghost',
    'owl',
    'dragon',
    'bicycle',
    'bridge',
    'sunflower',
    'headphones',
    'pizza',
    'ice cream',
];

interface StrokePoint {
    x: number; // normalized 0..1
    y: number; // normalized 0..1
}

interface SandStroke {
    color: string;
    carved: boolean;
    size: number; // logical width on 600px reference
    points: StrokePoint[];
}

const TOTAL_ROUNDS = 4;
const PICK_DURATION_SEC = 12;
const DRAW_DURATION_SEC = 60;
const ROUND_END_PAUSE_SEC = 3;

function normalizeGuess(raw: string): string {
    return raw
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}

function editDistance(a: string, b: string): number {
    if (a === b) return 0;
    const m = a.length;
    const n = b.length;
    if (Math.abs(m - n) > 2) return 3;
    const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
        let prev = dp[0];
        dp[0] = i;
        for (let j = 1; j <= n; j++) {
            const temp = dp[j];
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
            prev = temp;
        }
    }
    return dp[n];
}

function maskWord(word: string, revealedIndices: ReadonlySet<number>): string {
    return word
        .split('')
        .map((ch, idx) => {
            if (ch === ' ') return '   ';
            return revealedIndices.has(idx) ? ch.toUpperCase() : '_';
        })
        .join(' ');
}

export class SandSketchGame {
    private readonly canvas: HTMLCanvasElement;
    private readonly ctx: CanvasRenderingContext2D;
    private readonly audio: AudioEngine;
    private readonly callbacks: SandSketchCallbacks;

    private sandPatternCanvas: HTMLCanvasElement | null = null;
    private cssW = 560;
    private cssH = 380;
    private active = false;
    private disposed = false;

    private phase: SandSketchPhase = 'lobby';
    private role: SandSketchRole = 'practice';
    private peerUserId: string | null = null;
    private peerName: string | null = null;
    private sessionId: string | null = null;
    private isHost = false;

    private round = 1;
    private selfScore = 0;
    private peerScore = 0;
    private roundsWon = 0;
    private timeLeftSec = 0;

    private promptChoices: string[] = [];
    private usedPrompts = new Set<string>();
    private activeWord: string | null = null;
    private revealedWord: string | null = null;
    private revealedIndices = new Set<number>();
    private roundBanner: string | null = null;
    private guesses: SandSketchGuessEntry[] = [];

    private strokes: SandStroke[] = [];
    private activeStroke: SandStroke | null = null;
    private pendingNetPoints: StrokePoint[] = [];
    private lastNetFlushMs = 0;

    private selectedColor: string = SAND_PALETTE[0].hex;
    private selectedCarved = true;
    private selectedSize: number = SAND_BRUSH_SIZES[1];

    private timerHandle = 0;
    private roundEndTimeout = 0;

    private readonly onPointerDownBound = (e: PointerEvent): void => this.handlePointerDown(e);
    private readonly onPointerMoveBound = (e: PointerEvent): void => this.handlePointerMove(e);
    private readonly onPointerUpBound = (): void => this.handlePointerUp();

    constructor(
        canvas: HTMLCanvasElement,
        audio: AudioEngine,
        callbacks: SandSketchCallbacks,
    ) {
        this.canvas = canvas;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
            throw new Error('SandSketchGame requires 2D canvas context');
        }
        this.ctx = ctx;
        this.audio = audio;
        this.callbacks = callbacks;

        this.canvas.addEventListener('pointerdown', this.onPointerDownBound);
        window.addEventListener('pointermove', this.onPointerMoveBound);
        window.addEventListener('pointerup', this.onPointerUpBound);
        window.addEventListener('pointercancel', this.onPointerUpBound);

        this.buildSandTexture();
        this.resize();
        this.emitSnapshot();
    }

    public setActive(next: boolean): void {
        this.active = next;
        if (next) {
            this.resize();
            this.redraw();
        } else {
            this.activeStroke = null;
        }
    }

    public resize(): void {
        const rect = this.canvas.getBoundingClientRect();
        const w = Math.max(1, Math.floor(rect.width));
        const h = Math.max(1, Math.floor(rect.height));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.cssW = w;
        this.cssH = h;
        const targetW = Math.floor(w * dpr);
        const targetH = Math.floor(h * dpr);
        if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
            this.canvas.width = targetW;
            this.canvas.height = targetH;
        }
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.redraw();
    }

    public getPhase(): SandSketchPhase {
        return this.phase;
    }

    public setColor(hex: string): void {
        const found = SAND_PALETTE.find((c) => c.hex === hex);
        this.selectedColor = found ? found.hex : hex;
        this.selectedCarved = Boolean(found?.carved);
        this.emitSnapshot();
    }

    public setBrushSize(size: number): void {
        this.selectedSize = size;
        this.emitSnapshot();
    }

    public startPractice(): void {
        this.leaveMatch(false);
        this.phase = 'practice';
        this.role = 'practice';
        this.peerUserId = null;
        this.peerName = null;
        this.strokes = [];
        this.guesses = [];
        this.promptChoices = this.drawPrompts(3);
        this.activeWord = this.promptChoices[0] ?? 'jellyfish';
        this.revealedWord = this.activeWord;
        this.roundBanner = null;
        this.redraw();
        this.emitSnapshot();
    }

    public pickPracticePrompt(word: string): void {
        if (this.phase !== 'practice') return;
        this.activeWord = word;
        this.revealedWord = word;
        this.strokes = [];
        this.redraw();
        this.emitSnapshot();
    }

    public rerollPracticePrompts(): void {
        if (this.phase !== 'practice') return;
        this.promptChoices = this.drawPrompts(3);
        this.activeWord = this.promptChoices[0] ?? 'lantern';
        this.revealedWord = this.activeWord;
        this.strokes = [];
        this.redraw();
        this.emitSnapshot();
    }

    public invitePeer(peer: SandSketchPeer): void {
        this.leaveMatch(false);
        this.peerUserId = peer.userId;
        this.peerName = peer.displayName;
        this.sessionId = `ss_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        this.isHost = true;
        this.phase = 'inviting';
        this.role = 'drawer';
        this.roundBanner = `Waiting for ${peer.displayName}…`;
        this.callbacks.sendPeerMsg(peer.userId, {
            kind: 'invite',
            sessionId: this.sessionId,
        });
        this.emitSnapshot();
    }

    public acceptInvite(fromUserId: string, fromName: string, sessionId: string): void {
        this.leaveMatch(false);
        this.peerUserId = fromUserId;
        this.peerName = fromName;
        this.sessionId = sessionId;
        this.isHost = false;
        this.round = 1;
        this.selfScore = 0;
        this.peerScore = 0;
        this.roundsWon = 0;
        this.strokes = [];
        this.guesses = [];
        this.phase = 'picking';
        this.role = 'guesser';
        this.roundBanner = `${fromName} is choosing a word…`;
        this.callbacks.sendPeerMsg(fromUserId, {
            kind: 'invite_accept',
            sessionId,
        });
        this.redraw();
        this.emitSnapshot();
    }

    public declineInvite(fromUserId: string, sessionId: string): void {
        this.callbacks.sendPeerMsg(fromUserId, {
            kind: 'invite_decline',
            sessionId,
        });
    }

    public leaveMatch(notifyPeer = true): void {
        this.clearTimers();
        if (notifyPeer && this.peerUserId && this.sessionId) {
            this.callbacks.sendPeerMsg(this.peerUserId, {
                kind: 'leave',
                sessionId: this.sessionId,
            });
        }
        this.peerUserId = null;
        this.peerName = null;
        this.sessionId = null;
        this.isHost = false;
        this.phase = 'lobby';
        this.role = 'practice';
        this.activeWord = null;
        this.revealedWord = null;
        this.revealedIndices.clear();
        this.roundBanner = null;
        this.guesses = [];
        this.strokes = [];
        this.activeStroke = null;
        this.redraw();
        this.emitSnapshot();
    }

    public requestRematch(): void {
        if (!this.peerUserId || !this.sessionId) {
            this.leaveMatch(false);
            return;
        }
        this.round = 1;
        this.selfScore = 0;
        this.peerScore = 0;
        this.roundsWon = 0;
        this.usedPrompts.clear();
        this.callbacks.sendPeerMsg(this.peerUserId, {
            kind: 'rematch',
            sessionId: this.sessionId,
        });
        this.beginRound(1, true);
    }

    public pickWord(word: string): void {
        if (this.phase !== 'picking' || this.role !== 'drawer') return;
        this.clearTimers();
        this.activeWord = word;
        this.revealedWord = null;
        this.revealedIndices.clear();
        this.strokes = [];
        this.guesses = [];
        this.phase = 'drawing';
        this.timeLeftSec = DRAW_DURATION_SEC;
        this.roundBanner = null;
        this.redraw();

        if (this.peerUserId && this.sessionId) {
            this.callbacks.sendPeerMsg(this.peerUserId, {
                kind: 'round_start',
                sessionId: this.sessionId,
                round: this.round,
                wordLengthMask: maskWord(word, this.revealedIndices),
                durationSec: DRAW_DURATION_SEC,
            });
        }

        this.startDrawTimer();
        this.emitSnapshot();
    }

    public submitGuess(rawText: string): void {
        const text = rawText.trim().slice(0, 48);
        if (!text || this.phase !== 'drawing' || this.role !== 'guesser') return;
        if (!this.peerUserId || !this.sessionId) return;

        const { displayName } = this.callbacks.getSelfUser();
        this.pushGuess({ sender: displayName || 'You', text, kind: 'guess' });
        this.callbacks.sendPeerMsg(this.peerUserId, {
            kind: 'guess',
            sessionId: this.sessionId,
            text,
        });
        this.emitSnapshot();
    }

    public undoStroke(): void {
        if (!this.canDraw() || this.strokes.length === 0) return;
        this.strokes.pop();
        this.redraw();
        if (this.phase === 'drawing' && this.peerUserId && this.sessionId) {
            this.callbacks.sendPeerMsg(this.peerUserId, {
                kind: 'undo',
                sessionId: this.sessionId,
            });
        }
    }

    public clearCanvas(): void {
        if (!this.canDraw()) return;
        this.strokes = [];
        this.activeStroke = null;
        this.redraw();
        if (this.phase === 'drawing' && this.peerUserId && this.sessionId) {
            this.callbacks.sendPeerMsg(this.peerUserId, {
                kind: 'clear',
                sessionId: this.sessionId,
            });
        }
    }

    public handlePeerMsg(
        fromUserId: string,
        fromName: string,
        payload: Record<string, unknown>,
    ): void {
        const kind = typeof payload.kind === 'string' ? payload.kind : '';
        const sid = typeof payload.sessionId === 'string' ? payload.sessionId : '';
        if (!kind) return;

        if (kind === 'invite_accept') {
            if (this.phase === 'inviting' && fromUserId === this.peerUserId && sid === this.sessionId) {
                this.peerName = fromName;
                this.round = 1;
                this.selfScore = 0;
                this.peerScore = 0;
                this.roundsWon = 0;
                this.usedPrompts.clear();
                this.audio.playWindChime(0.2, 3);
                this.beginRound(1, true);
            }
            return;
        }

        if (kind === 'invite_decline') {
            if (this.phase === 'inviting' && fromUserId === this.peerUserId && sid === this.sessionId) {
                this.leaveMatch(false);
                this.roundBanner = `${fromName} declined the invite`;
                this.emitSnapshot();
            }
            return;
        }

        // Remaining messages belong to the active match session
        if (!this.peerUserId || fromUserId !== this.peerUserId || sid !== this.sessionId) {
            return;
        }

        switch (kind) {
            case 'leave': {
                this.leaveMatch(false);
                this.roundBanner = `${fromName} left Sand Sketch`;
                this.emitSnapshot();
                break;
            }

            case 'rematch': {
                this.round = 1;
                this.selfScore = 0;
                this.peerScore = 0;
                this.roundsWon = 0;
                this.usedPrompts.clear();
                this.beginRound(1, false);
                break;
            }

            case 'round_picking': {
                const round = typeof payload.round === 'number' ? payload.round : this.round;
                this.beginRound(round, false);
                break;
            }

            case 'round_start': {
                if (this.role !== 'guesser') return;
                this.clearTimers();
                const mask = typeof payload.wordLengthMask === 'string' ? payload.wordLengthMask : '_ _ _';
                const dur = typeof payload.durationSec === 'number' ? payload.durationSec : DRAW_DURATION_SEC;
                this.phase = 'drawing';
                this.strokes = [];
                this.guesses = [];
                this.activeWord = null;
                this.revealedWord = null;
                this.roundBanner = null;
                this.timeLeftSec = dur;
                this.guesserMaskedWord = mask;
                this.redraw();
                this.startGuesserCountdown();
                this.emitSnapshot();
                break;
            }

            case 'hint': {
                if (this.role !== 'guesser' || this.phase !== 'drawing') return;
                if (typeof payload.mask === 'string') {
                    this.guesserMaskedWord = payload.mask;
                    this.emitSnapshot();
                }
                break;
            }

            case 'stroke_new': {
                if (this.role !== 'guesser') return;
                const color = typeof payload.color === 'string' ? payload.color : SAND_PALETTE[0].hex;
                const carved = Boolean(payload.carved);
                const size = typeof payload.size === 'number' ? payload.size : 9;
                const pts = this.parsePoints(payload.pts);
                if (pts.length > 0) {
                    this.strokes.push({ color, carved, size, points: pts });
                    this.redraw();
                }
                break;
            }

            case 'stroke_seg': {
                if (this.role !== 'guesser') return;
                const pts = this.parsePoints(payload.pts);
                const last = this.strokes[this.strokes.length - 1];
                if (last && pts.length > 0) {
                    last.points.push(...pts);
                    this.redraw();
                }
                break;
            }

            case 'undo': {
                if (this.role !== 'guesser') return;
                this.strokes.pop();
                this.redraw();
                break;
            }

            case 'clear': {
                if (this.role !== 'guesser') return;
                this.strokes = [];
                this.redraw();
                break;
            }

            case 'guess': {
                if (this.role !== 'drawer' || this.phase !== 'drawing' || !this.activeWord) return;
                const text = typeof payload.text === 'string' ? payload.text.trim().slice(0, 48) : '';
                if (!text) return;
                const targetNorm = normalizeGuess(this.activeWord);
                const guessNorm = normalizeGuess(text);

                if (guessNorm === targetNorm) {
                    const guesserPts = 100 + Math.round(this.timeLeftSec * 3);
                    const drawerPts = 60 + Math.round(this.timeLeftSec * 2);
                    this.selfScore += drawerPts;
                    this.peerScore += guesserPts;
                    this.roundsWon += 1;
                    this.pushGuess({
                        sender: this.peerName ?? 'Friend',
                        text: `Guessed "${this.activeWord}"! (+${guesserPts})`,
                        kind: 'correct',
                    });
                    this.audio.playMilestoneCue();
                    this.callbacks.sendPeerMsg(this.peerUserId, {
                        kind: 'round_result',
                        sessionId: this.sessionId,
                        guessed: true,
                        word: this.activeWord,
                        guesserPts,
                        drawerPts,
                        drawerTotal: this.selfScore,
                        guesserTotal: this.peerScore,
                    });
                    this.enterRoundEnd(this.activeWord, `${this.peerName ?? 'Friend'} got it!`);
                } else {
                    const dist = targetNorm.length >= 4 ? editDistance(guessNorm, targetNorm) : 3;
                    const isClose = dist > 0 && dist <= 2;
                    this.pushGuess({
                        sender: this.peerName ?? 'Friend',
                        text,
                        kind: isClose ? 'close' : 'guess',
                    });
                    if (isClose) {
                        this.callbacks.sendPeerMsg(this.peerUserId, {
                            kind: 'guess_close',
                            sessionId: this.sessionId,
                            text,
                        });
                    }
                    this.emitSnapshot();
                }
                break;
            }

            case 'guess_close': {
                if (this.role !== 'guesser') return;
                this.pushGuess({
                    sender: 'Hint',
                    text: 'So close!',
                    kind: 'close',
                });
                this.audio.playWaterPlop(1.2, 0.1);
                this.emitSnapshot();
                break;
            }

            case 'round_result': {
                if (this.role !== 'guesser') return;
                const guessed = Boolean(payload.guessed);
                const word = typeof payload.word === 'string' ? payload.word : '';
                const guesserPts = typeof payload.guesserPts === 'number' ? payload.guesserPts : 0;
                if (typeof payload.guesserTotal === 'number') this.selfScore = payload.guesserTotal;
                if (typeof payload.drawerTotal === 'number') this.peerScore = payload.drawerTotal;
                if (guessed) {
                    this.roundsWon += 1;
                    this.audio.playMilestoneCue();
                    this.pushGuess({
                        sender: 'Correct',
                        text: `"${word}" (+${guesserPts})`,
                        kind: 'correct',
                    });
                    this.enterRoundEnd(word, `You guessed "${word}"!`);
                } else {
                    this.audio.playWaterPlop(0.75, 0.14);
                    this.enterRoundEnd(word, `Time's up! Word was "${word}"`);
                }
                break;
            }
        }
    }

    public dispose(): void {
        this.disposed = true;
        this.clearTimers();
        this.canvas.removeEventListener('pointerdown', this.onPointerDownBound);
        window.removeEventListener('pointermove', this.onPointerMoveBound);
        window.removeEventListener('pointerup', this.onPointerUpBound);
        window.removeEventListener('pointercancel', this.onPointerUpBound);
    }

    private guesserMaskedWord = '';

    private canDraw(): boolean {
        return (
            this.phase === 'practice' ||
            (this.phase === 'drawing' && this.role === 'drawer')
        );
    }

    private beginRound(roundNum: number, amDrawer: boolean): void {
        this.clearTimers();
        this.round = roundNum;
        this.role = amDrawer ? 'drawer' : 'guesser';
        this.phase = 'picking';
        this.strokes = [];
        this.guesses = [];
        this.activeWord = null;
        this.revealedWord = null;
        this.revealedIndices.clear();
        this.guesserMaskedWord = '';
        this.redraw();

        if (amDrawer) {
            this.promptChoices = this.drawPrompts(3);
            this.timeLeftSec = PICK_DURATION_SEC;
            this.roundBanner = 'Pick a word to sketch';
            if (this.peerUserId && this.sessionId) {
                this.callbacks.sendPeerMsg(this.peerUserId, {
                    kind: 'round_picking',
                    sessionId: this.sessionId,
                    round: roundNum,
                });
            }
            this.timerHandle = window.setInterval(() => {
                if (this.disposed || this.phase !== 'picking') return;
                this.timeLeftSec = Math.max(0, this.timeLeftSec - 1);
                if (this.timeLeftSec <= 0) {
                    const fallback = this.promptChoices[0] ?? 'lantern';
                    this.pickWord(fallback);
                    return;
                }
                this.emitSnapshot();
            }, 1000);
        } else {
            this.promptChoices = [];
            this.timeLeftSec = PICK_DURATION_SEC;
            this.roundBanner = `${this.peerName ?? 'Friend'} is picking a word…`;
        }
        this.emitSnapshot();
    }

    private startDrawTimer(): void {
        this.clearTimers();
        this.timerHandle = window.setInterval(() => {
            if (this.disposed || this.phase !== 'drawing') return;
            this.timeLeftSec = Math.max(0, this.timeLeftSec - 1);

            // Reveal 1 helpful letter at 32s and 16s
            if ((this.timeLeftSec === 32 || this.timeLeftSec === 16) && this.activeWord) {
                this.revealRandomLetter();
                if (this.peerUserId && this.sessionId) {
                    this.callbacks.sendPeerMsg(this.peerUserId, {
                        kind: 'hint',
                        sessionId: this.sessionId,
                        mask: maskWord(this.activeWord, this.revealedIndices),
                    });
                }
            }

            if (this.timeLeftSec <= 0) {
                const word = this.activeWord ?? '';
                if (this.peerUserId && this.sessionId) {
                    this.callbacks.sendPeerMsg(this.peerUserId, {
                        kind: 'round_result',
                        sessionId: this.sessionId,
                        guessed: false,
                        word,
                        guesserPts: 0,
                        drawerPts: 0,
                        drawerTotal: this.selfScore,
                        guesserTotal: this.peerScore,
                    });
                }
                this.enterRoundEnd(word, `Time's up! Word was "${word}"`);
                return;
            }
            this.emitSnapshot();
        }, 1000);
    }

    private startGuesserCountdown(): void {
        this.clearTimers();
        this.timerHandle = window.setInterval(() => {
            if (this.disposed || this.phase !== 'drawing') return;
            this.timeLeftSec = Math.max(0, this.timeLeftSec - 1);
            this.emitSnapshot();
        }, 1000);
    }

    private revealRandomLetter(): void {
        if (!this.activeWord) return;
        const candidates: number[] = [];
        for (let i = 0; i < this.activeWord.length; i++) {
            if (this.activeWord[i] !== ' ' && !this.revealedIndices.has(i)) {
                candidates.push(i);
            }
        }
        if (candidates.length > 1) {
            const pick = candidates[Math.floor(Math.random() * candidates.length)];
            this.revealedIndices.add(pick);
        }
    }

    private enterRoundEnd(word: string, banner: string): void {
        this.clearTimers();
        this.phase = 'round_end';
        this.revealedWord = word;
        this.roundBanner = banner;
        this.emitSnapshot();

        this.roundEndTimeout = window.setTimeout(() => {
            if (this.disposed || this.phase !== 'round_end') return;
            if (this.round >= TOTAL_ROUNDS) {
                this.phase = 'match_end';
                this.roundBanner =
                    this.selfScore > this.peerScore
                        ? 'You won!'
                        : this.selfScore < this.peerScore
                          ? `${this.peerName ?? 'Friend'} won!`
                          : 'Tied match!';
                this.emitSnapshot();
                this.callbacks.onMatchFinish(this.selfScore, this.roundsWon);
                return;
            }
            const nextRound = this.round + 1;
            const nextAmDrawer = this.role === 'guesser';
            this.beginRound(nextRound, nextAmDrawer);
        }, ROUND_END_PAUSE_SEC * 1000);
    }

    private drawPrompts(count: number): string[] {
        const pool = PROMPT_DECK.filter((w) => !this.usedPrompts.has(w));
        const source = pool.length >= count ? pool : [...PROMPT_DECK];
        const out: string[] = [];
        const copy = [...source];
        while (out.length < count && copy.length > 0) {
            const idx = Math.floor(Math.random() * copy.length);
            const [picked] = copy.splice(idx, 1);
            out.push(picked);
            this.usedPrompts.add(picked);
        }
        return out;
    }

    private pushGuess(entry: SandSketchGuessEntry): void {
        this.guesses = [...this.guesses.slice(-18), entry];
    }

    private clearTimers(): void {
        if (this.timerHandle) {
            window.clearInterval(this.timerHandle);
            this.timerHandle = 0;
        }
        if (this.roundEndTimeout) {
            window.clearTimeout(this.roundEndTimeout);
            this.roundEndTimeout = 0;
        }
    }

    private emitSnapshot(): void {
        const masked =
            this.role === 'guesser' && this.phase === 'drawing'
                ? this.guesserMaskedWord
                : this.activeWord
                  ? this.activeWord.toUpperCase()
                  : '';
        this.callbacks.onSnapshot({
            phase: this.phase,
            role: this.role,
            peerName: this.peerName,
            round: this.round,
            totalRounds: TOTAL_ROUNDS,
            timeLeftSec: this.timeLeftSec,
            selfScore: this.selfScore,
            peerScore: this.peerScore,
            promptChoices: this.promptChoices,
            activeWord: this.activeWord,
            maskedWord: masked,
            revealedWord: this.revealedWord,
            roundBanner: this.roundBanner,
            guesses: this.guesses,
            selectedColor: this.selectedColor,
            selectedSize: this.selectedSize,
        });
    }

    private clientToNorm(clientX: number, clientY: number): StrokePoint {
        const rect = this.canvas.getBoundingClientRect();
        const x = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
        const y = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
        return { x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000 };
    }

    private handlePointerDown(e: PointerEvent): void {
        if (!this.active || !this.canDraw()) return;
        if ((e.target as HTMLElement | null)?.closest('button, input')) return;
        e.preventDefault();
        this.audio.init();
        const pt = this.clientToNorm(e.clientX, e.clientY);
        const stroke: SandStroke = {
            color: this.selectedColor,
            carved: this.selectedCarved,
            size: this.selectedSize,
            points: [pt],
        };
        this.strokes.push(stroke);
        this.activeStroke = stroke;
        this.pendingNetPoints = [];
        this.lastNetFlushMs = performance.now();
        this.redraw();

        if (this.phase === 'drawing' && this.peerUserId && this.sessionId) {
            this.callbacks.sendPeerMsg(this.peerUserId, {
                kind: 'stroke_new',
                sessionId: this.sessionId,
                color: stroke.color,
                carved: stroke.carved,
                size: stroke.size,
                pts: [pt.x, pt.y],
            });
        }
    }

    private handlePointerMove(e: PointerEvent): void {
        if (!this.activeStroke || !this.canDraw()) return;
        const pt = this.clientToNorm(e.clientX, e.clientY);
        const pts = this.activeStroke.points;
        const prev = pts[pts.length - 1];
        const dx = pt.x - prev.x;
        const dy = pt.y - prev.y;
        if (dx * dx + dy * dy < 0.000018) return;

        pts.push(pt);
        this.redraw();

        if (this.phase === 'drawing' && this.peerUserId && this.sessionId) {
            this.pendingNetPoints.push(pt);
            const now = performance.now();
            if (this.pendingNetPoints.length >= 6 || now - this.lastNetFlushMs >= 45) {
                this.flushNetPoints();
            }
        }
    }

    private handlePointerUp(): void {
        if (!this.activeStroke) return;
        this.flushNetPoints();
        this.activeStroke = null;
    }

    private flushNetPoints(): void {
        if (
            this.pendingNetPoints.length === 0 ||
            this.phase !== 'drawing' ||
            !this.peerUserId ||
            !this.sessionId
        ) {
            this.pendingNetPoints = [];
            return;
        }
        const flat: number[] = [];
        for (const p of this.pendingNetPoints) {
            flat.push(p.x, p.y);
        }
        this.pendingNetPoints = [];
        this.lastNetFlushMs = performance.now();
        this.callbacks.sendPeerMsg(this.peerUserId, {
            kind: 'stroke_seg',
            sessionId: this.sessionId,
            pts: flat,
        });
    }

    private parsePoints(raw: unknown): StrokePoint[] {
        if (!Array.isArray(raw)) return [];
        const pts: StrokePoint[] = [];
        for (let i = 0; i + 1 < raw.length; i += 2) {
            const x = raw[i];
            const y = raw[i + 1];
            if (typeof x === 'number' && typeof y === 'number') {
                pts.push({
                    x: Math.max(0, Math.min(1, x)),
                    y: Math.max(0, Math.min(1, y)),
                });
            }
        }
        return pts;
    }

    private buildSandTexture(): void {
        const size = 256;
        const off = document.createElement('canvas');
        off.width = size;
        off.height = size;
        const octx = off.getContext('2d');
        if (!octx) return;

        // Clean, airy sunlit coastal sand base
        octx.fillStyle = '#F4EBDC';
        octx.fillRect(0, 0, size, size);

        // Seamless soft-dune tonal bands (#F8F2E7 sunlit crests & #EFE4D0 gentle troughs)
        const drawDuneBand = (
            centerY: number,
            halfHeight: number,
            amp: number,
            phase: number,
            color: string,
        ): void => {
            const steps = 64;
            octx.fillStyle = color;
            octx.beginPath();
            for (let i = 0; i <= steps; i++) {
                const x = (i / steps) * size;
                const y = centerY + Math.sin((i / steps) * Math.PI * 2 + phase) * amp - halfHeight;
                if (i === 0) octx.moveTo(x, y);
                else octx.lineTo(x, y);
            }
            for (let i = steps; i >= 0; i--) {
                const x = (i / steps) * size;
                const y = centerY + Math.sin((i / steps) * Math.PI * 2 + phase) * amp + halfHeight;
                octx.lineTo(x, y);
            }
            octx.closePath();
            octx.fill();
        };

        drawDuneBand(40, 14, 5.5, 0.2, '#F8F2E7');
        drawDuneBand(56, 11, 5.5, 0.2, '#EFE4D0');

        drawDuneBand(126, 16, 6.0, 2.3, '#F8F2E7');
        drawDuneBand(144, 12, 6.0, 2.3, '#EFE4D0');

        drawDuneBand(206, 13, 5.0, 4.1, '#F8F2E7');
        drawDuneBand(221, 10, 5.0, 4.1, '#EFE4D0');

        // Delicate fine sunlit grain (deterministic, zero coarse dark speckles)
        let seed = 0x51a7c3;
        const rand = (): number => {
            seed = (seed * 1664525 + 1013904223) >>> 0;
            return seed / 0x100000000;
        };

        for (let i = 0; i < 650; i++) {
            const x = rand() * size;
            const y = rand() * size;
            const r = rand() > 0.7 ? 0.55 : 0.4;
            const light = rand() > 0.42;
            octx.fillStyle = light
                ? 'rgba(255, 252, 246, 0.42)'
                : 'rgba(220, 203, 178, 0.22)';
            octx.beginPath();
            octx.arc(x, y, r, 0, Math.PI * 2);
            octx.fill();
        }

        this.sandPatternCanvas = off;
    }

    private redraw(): void {
        const ctx = this.ctx;
        const w = this.cssW;
        const h = this.cssH;

        // Clean, airy sunlit coastal sand base
        if (this.sandPatternCanvas) {
            const pat = ctx.createPattern(this.sandPatternCanvas, 'repeat');
            if (pat) {
                ctx.fillStyle = pat;
                ctx.fillRect(0, 0, w, h);
            }
        } else {
            ctx.fillStyle = '#F4EBDC';
            ctx.fillRect(0, 0, w, h);
        }

        // Bright pastel turquoise shoreline tide wash with smooth scalloped white foam edge
        ctx.save();
        const shoreBaseY = Math.min(44, Math.max(26, h * 0.115));
        const scallopCount = Math.max(5, Math.round(w / 52));
        const scallopW = w / scallopCount;
        const cuspY = (idx: number, offsetY: number): number =>
            shoreBaseY + offsetY + Math.sin(idx * 1.15) * 1.6;

        const traceScallopEdge = (offsetY: number, droop: number): void => {
            ctx.moveTo(0, cuspY(0, offsetY));
            for (let i = 0; i < scallopCount; i++) {
                const x0 = i * scallopW;
                const x1 = x0 + scallopW;
                const mx = x0 + scallopW * 0.5;
                const ctrlY = shoreBaseY + offsetY + droop + Math.sin(i * 1.35 + 0.4) * 1.8;
                ctx.quadraticCurveTo(mx, ctrlY, x1, cuspY(i + 1, offsetY));
            }
        };

        // Soft translucent shallow water lip just past the foam edge
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(w, 0);
        ctx.lineTo(w, cuspY(scallopCount, 5.5));
        for (let i = scallopCount - 1; i >= 0; i--) {
            const x0 = i * scallopW;
            const mx = x0 + scallopW * 0.5;
            const ctrlY = shoreBaseY + 5.5 + 8.5 + Math.sin(i * 1.35 + 0.4) * 1.8;
            ctx.quadraticCurveTo(mx, ctrlY, x0, cuspY(i, 5.5));
        }
        ctx.closePath();
        ctx.fillStyle = 'rgba(154, 219, 213, 0.28)';
        ctx.fill();

        // Main pastel turquoise shoreline wash
        const shoreGrad = ctx.createLinearGradient(0, 0, 0, shoreBaseY + 10);
        shoreGrad.addColorStop(0, '#8FD7D1');
        shoreGrad.addColorStop(0.62, '#9ADBD5');
        shoreGrad.addColorStop(1, '#BCEAE5');
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(w, 0);
        ctx.lineTo(w, cuspY(scallopCount, 0));
        for (let i = scallopCount - 1; i >= 0; i--) {
            const x0 = i * scallopW;
            const mx = x0 + scallopW * 0.5;
            const ctrlY = shoreBaseY + 7.5 + Math.sin(i * 1.35 + 0.4) * 1.8;
            ctx.quadraticCurveTo(mx, ctrlY, x0, cuspY(i, 0));
        }
        ctx.closePath();
        ctx.fillStyle = shoreGrad;
        ctx.fill();

        // Subtle inner water ripple highlight
        ctx.beginPath();
        traceScallopEdge(-10, 4.5);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
        ctx.lineWidth = 1.4;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();

        // Crisp smooth white scalloped foam edge
        ctx.beginPath();
        traceScallopEdge(0, 7.5);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
        ctx.restore();

        const scaleFactor = Math.min(w, h) / 420;

        // Render all strokes
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (const s of this.strokes) {
            if (s.points.length === 0) continue;
            const lw = Math.max(2, s.size * scaleFactor);

            if (s.carved) {
                // Carved-into-sand bevel: warm sunlit lower ridge + damp inner groove
                this.traceStroke(ctx, s.points, w, h, 0, lw * 0.22);
                ctx.strokeStyle = 'rgba(255, 249, 232, 0.58)';
                ctx.lineWidth = lw + 2;
                ctx.stroke();

                this.traceStroke(ctx, s.points, w, h, 0, 0);
                ctx.strokeStyle = 'rgba(116, 86, 52, 0.72)';
                ctx.lineWidth = lw;
                ctx.stroke();
            } else {
                this.traceStroke(ctx, s.points, w, h, 0, 0);
                ctx.strokeStyle = s.color;
                ctx.lineWidth = lw;
                ctx.stroke();
            }
        }
    }

    private traceStroke(
        ctx: CanvasRenderingContext2D,
        pts: readonly StrokePoint[],
        w: number,
        h: number,
        ox: number,
        oy: number,
    ): void {
        ctx.beginPath();
        const p0 = pts[0];
        ctx.moveTo(p0.x * w + ox, p0.y * h + oy);
        if (pts.length === 1) {
            ctx.lineTo(p0.x * w + ox + 0.1, p0.y * h + oy + 0.1);
            return;
        }
        for (let i = 1; i < pts.length; i++) {
            const prev = pts[i - 1];
            const curr = pts[i];
            const mx = ((prev.x + curr.x) * 0.5) * w + ox;
            const my = ((prev.y + curr.y) * 0.5) * h + oy;
            ctx.quadraticCurveTo(prev.x * w + ox, prev.y * h + oy, mx, my);
        }
        const last = pts[pts.length - 1];
        ctx.lineTo(last.x * w + ox, last.y * h + oy);
    }
}
