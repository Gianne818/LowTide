import type { AudioEngine } from '../environment/AudioEngine';
import { CLOAK_IDS, CLOAK_PALETTES, isCloakId } from '../assets/palettes/cosmetics';
import {
    TACTILE_PALETTE,
    drawMinimalBackdrop,
    drawTactileTray,
    studioRoundRect,
} from './studioCraft';
import type {
    BotDifficulty,
    MultiplayerCanvasGame,
    MultiplayerGameCallbacks,
    MultiplayerHudSnapshot,
    MultiplayerPeer,
    MultiplayerPhase,
} from './multiplayerTypes';

type PlayerSlot = 1 | 2;
type RoundPhase = 'pick' | 'guess' | 'reveal';
type PickMode = 'quick' | 'custom';

interface WordEntry {
    readonly word: string;
    readonly hint: string;
    readonly tier: 1 | 2 | 3;
}

interface HitRect {
    readonly x: number;
    readonly y: number;
    readonly w: number;
    readonly h: number;
}

interface Particle {
    x: number;
    y: number;
    vx: number;
    vy: number;
    life: number;
    maxLife: number;
    r: number;
    color: string;
}

const TOTAL_ROUNDS = 4;
const MAX_MISTAKES = 6;
const REVEAL_DURATION_SEC = 3.2;
const TOP_HUD_HEADROOM = 54;
const MIN_WORD_LEN = 3;
const MAX_WORD_LEN = 12;

const FALLBACK_P1_HEX = '#7cf7e4';
const FALLBACK_P2_HEX = '#f5c84c';

const QWERTY_ROWS: readonly (readonly string[])[] = [
    ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
    ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
    ['Z', 'X', 'C', 'V', 'B', 'N', 'M'],
];

const CUSTOM_HINT_CHIPS: readonly string[] = [
    'Coast',
    'Nature',
    'Animal',
    'Food',
    'Object',
    'Mystery',
];

const ENGLISH_FREQ_ORDER = 'ETAOINSHRDLCUMWFGYPBVKJXQZ';

const WORD_BANK: readonly WordEntry[] = [
    // Coast (tier 1-3)
    { word: 'TIDE', hint: 'Coast', tier: 1 },
    { word: 'PIER', hint: 'Coast', tier: 1 },
    { word: 'SAND', hint: 'Coast', tier: 1 },
    { word: 'WAVE', hint: 'Coast', tier: 1 },
    { word: 'COVE', hint: 'Coast', tier: 1 },
    { word: 'DUNE', hint: 'Coast', tier: 1 },
    { word: 'SHORE', hint: 'Coast', tier: 1 },
    { word: 'HARBOR', hint: 'Coast', tier: 2 },
    { word: 'BEACON', hint: 'Coast', tier: 2 },
    { word: 'DRIFTWOOD', hint: 'Coast', tier: 3 },
    { word: 'LIGHTHOUSE', hint: 'Coast', tier: 3 },
    { word: 'BOARDWALK', hint: 'Coast', tier: 3 },
    // Sea
    { word: 'KELP', hint: 'Sea', tier: 1 },
    { word: 'FOAM', hint: 'Sea', tier: 1 },
    { word: 'REEF', hint: 'Sea', tier: 1 },
    { word: 'SHELL', hint: 'Sea', tier: 1 },
    { word: 'PEARL', hint: 'Sea', tier: 1 },
    { word: 'CORAL', hint: 'Sea', tier: 2 },
    { word: 'LAGOON', hint: 'Sea', tier: 2 },
    { word: 'ANCHOR', hint: 'Sea', tier: 2 },
    { word: 'CURRENT', hint: 'Sea', tier: 2 },
    { word: 'SEAGLASS', hint: 'Sea', tier: 3 },
    { word: 'BARNACLE', hint: 'Sea', tier: 3 },
    // Sky
    { word: 'MOON', hint: 'Sky', tier: 1 },
    { word: 'STAR', hint: 'Sky', tier: 1 },
    { word: 'MIST', hint: 'Sky', tier: 1 },
    { word: 'DUSK', hint: 'Sky', tier: 1 },
    { word: 'CLOUD', hint: 'Sky', tier: 1 },
    { word: 'AURORA', hint: 'Sky', tier: 2 },
    { word: 'COMET', hint: 'Sky', tier: 2 },
    { word: 'BREEZE', hint: 'Sky', tier: 2 },
    { word: 'HORIZON', hint: 'Sky', tier: 3 },
    { word: 'TWILIGHT', hint: 'Sky', tier: 3 },
    { word: 'STARLIGHT', hint: 'Sky', tier: 3 },
    // Nature
    { word: 'MOSS', hint: 'Nature', tier: 1 },
    { word: 'PINE', hint: 'Nature', tier: 1 },
    { word: 'FERN', hint: 'Nature', tier: 1 },
    { word: 'CEDAR', hint: 'Nature', tier: 2 },
    { word: 'BAMBOO', hint: 'Nature', tier: 2 },
    { word: 'WILLOW', hint: 'Nature', tier: 2 },
    { word: 'BLOSSOM', hint: 'Nature', tier: 2 },
    { word: 'MEADOW', hint: 'Nature', tier: 2 },
    { word: 'FIREFLY', hint: 'Nature', tier: 3 },
    // Music
    { word: 'SONG', hint: 'Music', tier: 1 },
    { word: 'HARP', hint: 'Music', tier: 1 },
    { word: 'FLUTE', hint: 'Music', tier: 1 },
    { word: 'CHIME', hint: 'Music', tier: 2 },
    { word: 'MELODY', hint: 'Music', tier: 2 },
    { word: 'KALIMBA', hint: 'Music', tier: 3 },
    { word: 'OCARINA', hint: 'Music', tier: 3 },
    { word: 'UKULELE', hint: 'Music', tier: 3 },
    // Craft
    { word: 'BOAT', hint: 'Craft', tier: 1 },
    { word: 'ROPE', hint: 'Craft', tier: 1 },
    { word: 'SAIL', hint: 'Craft', tier: 1 },
    { word: 'CLOAK', hint: 'Craft', tier: 1 },
    { word: 'LANTERN', hint: 'Craft', tier: 2 },
    { word: 'COMPASS', hint: 'Craft', tier: 2 },
    { word: 'ORIGAMI', hint: 'Craft', tier: 3 },
    // Food
    { word: 'KELP', hint: 'Food', tier: 1 },
    { word: 'COCOA', hint: 'Food', tier: 2 },
    { word: 'HONEY', hint: 'Food', tier: 2 },
    { word: 'MANGO', hint: 'Food', tier: 2 },
    { word: 'RAMEN', hint: 'Food', tier: 2 },
    { word: 'BISCUIT', hint: 'Food', tier: 3 },
    // Animal
    { word: 'CRAB', hint: 'Animal', tier: 1 },
    { word: 'SEAL', hint: 'Animal', tier: 1 },
    { word: 'GULL', hint: 'Animal', tier: 1 },
    { word: 'OTTER', hint: 'Animal', tier: 2 },
    { word: 'WHALE', hint: 'Animal', tier: 2 },
    { word: 'JELLYFISH', hint: 'Animal', tier: 3 },
];

function resolveCloakHex(raw?: string | null): string {
    if (raw && isCloakId(raw)) {
        return CLOAK_PALETTES[raw].swatchHex;
    }
    if (typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.trim())) {
        return raw.trim().toLowerCase();
    }
    return CLOAK_PALETTES.terracotta.swatchHex;
}

function parseHexRgb(hex: string): [number, number, number] {
    const clean = hex.replace('#', '');
    const n = parseInt(clean, 16);
    if (Number.isNaN(n)) return [124, 247, 228];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function colorDistanceSq(hexA: string, hexB: string): number {
    const [r1, g1, b1] = parseHexRgb(hexA);
    const [r2, g2, b2] = parseHexRgb(hexB);
    return (r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2;
}

function pickBotCloakHex(selfHex: string): string {
    const normalizedSelf = selfHex.toLowerCase();
    for (const id of CLOAK_IDS) {
        const candidate = CLOAK_PALETTES[id].swatchHex.toLowerCase();
        if (candidate !== normalizedSelf && colorDistanceSq(candidate, normalizedSelf) > 12000) {
            return candidate;
        }
    }
    return normalizedSelf === FALLBACK_P2_HEX ? FALLBACK_P1_HEX : FALLBACK_P2_HEX;
}

function sanitizeWord(raw: unknown): string {
    if (typeof raw !== 'string') return '';
    return raw.toUpperCase().replace(/[^A-Z]/g, '').slice(0, MAX_WORD_LEN);
}

function sanitizeHint(raw: unknown): string {
    if (typeof raw !== 'string') return 'Mystery';
    const trimmed = raw.trim().slice(0, 18);
    return trimmed.length > 0 ? trimmed : 'Mystery';
}

function generateSessionId(): string {
    return `rg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function measureTrackedText(
    ctx: CanvasRenderingContext2D,
    text: string,
    tracking: number,
): number {
    if (text.length === 0) return 0;
    let total = 0;
    for (let i = 0; i < text.length; i++) {
        total += ctx.measureText(text[i]).width;
        if (i < text.length - 1) total += tracking;
    }
    return total;
}

function drawTrackedText(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    tracking: number,
): void {
    const prevAlign = ctx.textAlign;
    ctx.textAlign = 'left';
    let cursor = x;
    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        ctx.fillText(ch, cursor, y);
        cursor += ctx.measureText(ch).width + tracking;
    }
    ctx.textAlign = prevAlign;
}

export class RuneGuessGame implements MultiplayerCanvasGame {
    private readonly canvas: HTMLCanvasElement;
    private readonly ctx: CanvasRenderingContext2D;
    private readonly audio: AudioEngine;
    private readonly callbacks: MultiplayerGameCallbacks;

    private active = false;
    private disposed = false;
    private rafId: number | null = null;
    private lastFrameTime = 0;
    private elapsedSec = 0;

    private width = 640;
    private height = 480;
    private dpr = 1;

    private phase: MultiplayerPhase = 'lobby';
    private isBotMatch = false;
    private botDifficulty: BotDifficulty = 'medium';
    private sessionId: string | null = null;
    private peerUserId: string | null = null;
    private peerName: string | null = null;

    private selfPlayer: PlayerSlot = 1;
    private opponentPlayer: PlayerSlot = 2;
    private p1Color = FALLBACK_P1_HEX;
    private p2Color = FALLBACK_P2_HEX;
    private noticeText: string | null = null;

    // Match & round state
    private round = 1;
    private roundPhase: RoundPhase = 'pick';
    private pickMode: PickMode = 'quick';
    private scores: [number, number] = [0, 0];
    private usedWords = new Set<string>();
    private quickChoices: WordEntry[] = [];
    private customWord = '';
    private customHint = 'Coast';

    private secretWord = '';
    private secretHint = 'Coast';
    private guessedLetters = new Set<string>();
    private mistakes = 0;
    private tideVisual = 0;
    private waveRipple = 0;
    private roundSolved = false;
    private roundPointsAwarded = 0;
    private roundPointsTo: PlayerSlot = 1;
    private revealTimer = 0;
    private tilePopTimes = new Map<string, number>();

    // Interaction hitboxes refreshed every render
    private tabQuickRect: HitRect | null = null;
    private tabCustomRect: HitRect | null = null;
    private choiceRects: { rect: HitRect; entry: WordEntry }[] = [];
    private hintChipRects: { rect: HitRect; hint: string }[] = [];
    private keyRects: { rect: HitRect; key: string }[] = [];
    private hoverKey: string | null = null;
    private hoverChoiceIdx = -1;

    private botTimer: number | null = null;
    private particles: Particle[] = [];

    private readonly onPointerDown = (e: PointerEvent) => this.handlePointerDown(e);
    private readonly onPointerMove = (e: PointerEvent) => this.handlePointerMove(e);
    private readonly onPointerLeave = () => {
        this.hoverKey = null;
        this.hoverChoiceIdx = -1;
    };
    private readonly onKeyDown = (e: KeyboardEvent) => this.handleKeyDown(e);

    constructor(
        canvas: HTMLCanvasElement,
        audio: AudioEngine,
        callbacks: MultiplayerGameCallbacks,
    ) {
        this.canvas = canvas;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('RuneGuessGame requires 2D canvas context');
        this.ctx = ctx;
        this.audio = audio;
        this.callbacks = callbacks;

        this.dealQuickChoices();
        this.canvas.addEventListener('pointerdown', this.onPointerDown);
        this.canvas.addEventListener('pointermove', this.onPointerMove);
        this.canvas.addEventListener('pointerleave', this.onPointerLeave);
        window.addEventListener('keydown', this.onKeyDown);
        this.resize();
        this.emitSnapshot();
    }

    public setActive(next: boolean): void {
        if (this.disposed) return;
        this.active = next;
        if (next) {
            this.resize();
            this.startLoop();
            if (this.phase === 'playing') {
                this.maybeScheduleBot();
            }
        } else {
            this.stopLoop();
            this.clearBotTimer();
        }
    }

    public resize(): void {
        if (this.disposed) return;
        const parent = this.canvas.parentElement;
        const rect = parent ? parent.getBoundingClientRect() : this.canvas.getBoundingClientRect();
        const w = Math.max(280, Math.floor(rect.width || 640));
        const h = Math.max(300, Math.floor(rect.height || 480));
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        if (this.width !== w || this.height !== h || this.dpr !== dpr) {
            this.width = w;
            this.height = h;
            this.dpr = dpr;
            this.canvas.width = Math.floor(w * dpr);
            this.canvas.height = Math.floor(h * dpr);
            this.canvas.style.width = `${w}px`;
            this.canvas.style.height = `${h}px`;
        }
    }

    public startBotMatch(difficulty: BotDifficulty = 'medium'): void {
        this.clearBotTimer();
        this.botDifficulty = difficulty;
        const self = this.callbacks.getSelfUser();
        this.p1Color = resolveCloakHex(self.cloakColor);
        this.p2Color = pickBotCloakHex(this.p1Color);
        this.isBotMatch = true;
        this.selfPlayer = 1;
        this.opponentPlayer = 2;
        this.sessionId = generateSessionId();
        this.peerUserId = null;
        this.peerName =
            difficulty === 'easy' ? 'Chill Bot' : difficulty === 'hard' ? 'Clever Bot' : 'Tide Bot';
        this.beginMatch();
    }

    public invitePeer(peer: MultiplayerPeer): void {
        this.clearBotTimer();
        const self = this.callbacks.getSelfUser();
        this.p1Color = resolveCloakHex(self.cloakColor);
        this.p2Color = resolveCloakHex(peer.cloakColor);
        this.isBotMatch = false;
        this.selfPlayer = 1;
        this.opponentPlayer = 2;
        this.sessionId = generateSessionId();
        this.peerUserId = peer.userId;
        this.peerName = peer.displayName;
        this.phase = 'inviting';
        this.noticeText = null;
        this.callbacks.sendPeerMsg(peer.userId, {
            kind: 'invite',
            sessionId: this.sessionId,
            cloakColor: self.cloakColor,
        });
        this.emitSnapshot();
    }

    public acceptInvite(
        fromUserId: string,
        fromName: string,
        sessionId: string,
        peerCloakColor?: string,
    ): void {
        this.clearBotTimer();
        const self = this.callbacks.getSelfUser();
        this.p2Color = resolveCloakHex(self.cloakColor);
        this.p1Color = resolveCloakHex(peerCloakColor);
        this.isBotMatch = false;
        this.selfPlayer = 2;
        this.opponentPlayer = 1;
        this.sessionId = sessionId;
        this.peerUserId = fromUserId;
        this.peerName = fromName;
        this.callbacks.sendPeerMsg(fromUserId, {
            kind: 'invite_accept',
            sessionId,
            cloakColor: self.cloakColor,
        });
        this.beginMatch();
    }

    public declineInvite(fromUserId: string, sessionId: string): void {
        this.callbacks.sendPeerMsg(fromUserId, { kind: 'invite_decline', sessionId });
        if (this.sessionId === sessionId) this.resetToLobby(null);
    }

    public leaveMatch(notifyPeer = true): void {
        this.clearBotTimer();
        if (notifyPeer && !this.isBotMatch && this.peerUserId && this.sessionId) {
            this.callbacks.sendPeerMsg(this.peerUserId, {
                kind: 'leave',
                sessionId: this.sessionId,
            });
        }
        this.resetToLobby(null);
    }

    public requestRematch(): void {
        if (this.phase !== 'ended') return;
        this.clearBotTimer();
        if (!this.isBotMatch && this.peerUserId && this.sessionId) {
            this.callbacks.sendPeerMsg(this.peerUserId, {
                kind: 'rematch',
                sessionId: this.sessionId,
            });
        }
        this.beginMatch();
    }

    public handlePrimaryAction(): void {
        if (this.phase !== 'playing' || this.roundPhase !== 'pick' || !this.isSelfKeeper()) return;
        if (this.pickMode === 'custom' && this.customWord.length >= MIN_WORD_LEN) {
            this.submitKeeperWord(this.customWord, this.customHint);
        }
    }

    public handleSecondaryAction(): void {
        if (this.phase !== 'playing' || this.roundPhase !== 'pick' || !this.isSelfKeeper()) return;
        if (this.pickMode === 'quick') {
            this.dealQuickChoices();
            this.audio.init();
            this.audio.playGlassKalimbaNote(72);
        } else {
            this.customWord = '';
        }
        this.emitSnapshot();
    }

    public handlePeerMsg(
        fromUserId: string,
        fromName: string,
        payload: Record<string, unknown>,
    ): void {
        const kind = typeof payload.kind === 'string' ? payload.kind : '';
        const msgSession = typeof payload.sessionId === 'string' ? payload.sessionId : null;

        if (kind === 'invite_accept') {
            if (this.phase === 'inviting' && this.peerUserId === fromUserId && msgSession === this.sessionId) {
                if (typeof payload.cloakColor === 'string') {
                    this.p2Color = resolveCloakHex(payload.cloakColor);
                }
                this.peerName = fromName || this.peerName;
                this.beginMatch();
            }
            return;
        }
        if (kind === 'invite_decline') {
            if (this.phase === 'inviting' && this.peerUserId === fromUserId && (!msgSession || msgSession === this.sessionId)) {
                this.resetToLobby(`${fromName || 'Friend'} declined the invite.`);
            }
            return;
        }
        if (kind === 'leave') {
            if (this.peerUserId === fromUserId && (!msgSession || msgSession === this.sessionId)) {
                this.resetToLobby(`${fromName || 'Friend'} left the match.`);
            }
            return;
        }
        if (kind === 'rematch') {
            if (this.peerUserId === fromUserId && msgSession === this.sessionId && this.phase === 'ended') {
                this.beginMatch();
            }
            return;
        }

        if (this.phase !== 'playing' || this.isBotMatch || this.peerUserId !== fromUserId || msgSession !== this.sessionId) {
            return;
        }

        if (kind === 'round_word') {
            const msgRound = typeof payload.round === 'number' ? Math.floor(payload.round) : -1;
            if (msgRound !== this.round || this.roundPhase !== 'pick' || this.isSelfKeeper()) return;
            const word = sanitizeWord(payload.word);
            if (word.length < MIN_WORD_LEN) return;
            const hint = sanitizeHint(payload.hint);
            this.enterGuessPhase(word, hint);
            return;
        }

        if (kind === 'guess_letter') {
            const msgRound = typeof payload.round === 'number' ? Math.floor(payload.round) : -1;
            if (msgRound !== this.round || this.roundPhase !== 'guess' || !this.isSelfKeeper()) return;
            const rawLetter = typeof payload.letter === 'string' ? payload.letter.toUpperCase() : '';
            if (!/^[A-Z]$/.test(rawLetter)) return;
            this.applyGuess(rawLetter);
            return;
        }

        if (kind === 'next_round') {
            const msgRound = typeof payload.round === 'number' ? Math.floor(payload.round) : -1;
            if (msgRound === this.round + 1 && this.roundPhase === 'reveal') {
                this.advanceToNextRound();
            }
        }
    }

    public dispose(): void {
        this.disposed = true;
        this.active = false;
        this.stopLoop();
        this.clearBotTimer();
        this.canvas.removeEventListener('pointerdown', this.onPointerDown);
        this.canvas.removeEventListener('pointermove', this.onPointerMove);
        this.canvas.removeEventListener('pointerleave', this.onPointerLeave);
        window.removeEventListener('keydown', this.onKeyDown);
    }

    // --- Role & round helpers ---

    private keeperForRound(round: number): PlayerSlot {
        if (this.isBotMatch) {
            // Player guesses on odd rounds so play begins immediately, keeps on even rounds
            return round % 2 === 1 ? this.opponentPlayer : this.selfPlayer;
        }
        // PvP: Host (1) keeps on odd rounds 1 & 3, Guest (2) keeps on even rounds 2 & 4
        return round % 2 === 1 ? 1 : 2;
    }

    private isSelfKeeper(): boolean {
        return this.keeperForRound(this.round) === this.selfPlayer;
    }

    private getSelfScore(): number {
        return this.scores[this.selfPlayer - 1];
    }

    private getPeerScore(): number {
        return this.scores[this.opponentPlayer - 1];
    }

    private beginMatch(): void {
        this.phase = 'playing';
        this.noticeText = null;
        this.round = 1;
        this.scores = [0, 0];
        this.usedWords.clear();
        this.particles = [];
        this.startRound(1);
    }

    private startRound(roundNum: number): void {
        this.clearBotTimer();
        this.round = roundNum;
        this.roundPhase = 'pick';
        this.pickMode = 'quick';
        this.customWord = '';
        this.secretWord = '';
        this.secretHint = 'Coast';
        this.guessedLetters.clear();
        this.mistakes = 0;
        this.tideVisual = 0;
        this.waveRipple = 0;
        this.roundSolved = false;
        this.roundPointsAwarded = 0;
        this.revealTimer = 0;
        this.tilePopTimes.clear();
        this.dealQuickChoices();
        this.emitSnapshot();
        this.maybeScheduleBot();
    }

    private dealQuickChoices(): void {
        const available = WORD_BANK.filter((entry) => !this.usedWords.has(entry.word));
        const pool = available.length >= 6 ? available : WORD_BANK;
        const uniqueWords = new Map<string, WordEntry>();
        for (const e of pool) {
            if (!uniqueWords.has(e.word)) uniqueWords.set(e.word, e);
        }
        const list = Array.from(uniqueWords.values());
        for (let i = list.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            const tmp = list[i];
            list[i] = list[j];
            list[j] = tmp;
        }
        // Pick up to 3 varied categories if possible
        const chosen: WordEntry[] = [];
        const usedCats = new Set<string>();
        for (const item of list) {
            if (chosen.length >= 3) break;
            if (!usedCats.has(item.hint)) {
                chosen.push(item);
                usedCats.add(item.hint);
            }
        }
        for (const item of list) {
            if (chosen.length >= 3) break;
            if (!chosen.includes(item)) chosen.push(item);
        }
        this.quickChoices = chosen;
    }

    private submitKeeperWord(rawWord: string, rawHint: string): void {
        const word = sanitizeWord(rawWord);
        if (word.length < MIN_WORD_LEN) return;
        const hint = sanitizeHint(rawHint);
        this.usedWords.add(word);
        if (!this.isBotMatch && this.peerUserId && this.sessionId) {
            this.callbacks.sendPeerMsg(this.peerUserId, {
                kind: 'round_word',
                sessionId: this.sessionId,
                round: this.round,
                word,
                hint,
            });
        }
        this.audio.init();
        this.audio.playGlassKalimbaNote(76);
        this.enterGuessPhase(word, hint);
    }

    private enterGuessPhase(word: string, hint: string): void {
        this.secretWord = word;
        this.secretHint = hint;
        this.usedWords.add(word);
        this.guessedLetters.clear();
        this.mistakes = 0;
        this.tideVisual = 0;
        this.waveRipple = 0;
        this.roundPhase = 'guess';
        this.tilePopTimes.clear();
        this.emitSnapshot();
        this.maybeScheduleBot();
    }

    private submitGuess(letter: string): void {
        if (this.phase !== 'playing' || this.roundPhase !== 'guess' || this.isSelfKeeper()) return;
        const ch = letter.toUpperCase();
        if (!/^[A-Z]$/.test(ch) || this.guessedLetters.has(ch)) return;
        if (!this.isBotMatch && this.peerUserId && this.sessionId) {
            this.callbacks.sendPeerMsg(this.peerUserId, {
                kind: 'guess_letter',
                sessionId: this.sessionId,
                round: this.round,
                letter: ch,
            });
        }
        this.applyGuess(ch);
    }

    private applyGuess(letter: string): void {
        if (this.guessedLetters.has(letter)) return;
        this.guessedLetters.add(letter);

        const isHit = this.secretWord.includes(letter);
        this.audio.init();
        if (isHit) {
            const count = this.secretWord.split('').filter((c) => c === letter).length;
            this.tilePopTimes.set(letter, this.elapsedSec);
            this.audio.playGlassKalimbaNote(67 + Math.min(12, this.guessedLetters.size));
            this.spawnBurst(this.width * 0.52, this.height * 0.44, count >= 2 ? '#F4C14E' : '#4DB5A6', 10 + count * 4);
        } else {
            this.mistakes = Math.min(MAX_MISTAKES, this.mistakes + 1);
            this.waveRipple = 1.0;
            this.audio.playWaterPlop(0.95 - this.mistakes * 0.05, 0.22);
            this.spawnBurst(this.width * 0.24, this.height * 0.42, '#9AD6D2', 10);
        }

        const allRevealed = this.secretWord
            .split('')
            .every((ch) => this.guessedLetters.has(ch));

        if (allRevealed) {
            this.finishRound(true);
            return;
        }
        if (this.mistakes >= MAX_MISTAKES) {
            this.finishRound(false);
            return;
        }
        this.emitSnapshot();
        this.maybeScheduleBot();
    }

    private finishRound(solved: boolean): void {
        this.clearBotTimer();
        this.roundPhase = 'reveal';
        this.roundSolved = solved;
        this.revealTimer = REVEAL_DURATION_SEC;
        const keeper = this.keeperForRound(this.round);
        const guesser: PlayerSlot = keeper === 1 ? 2 : 1;

        if (solved) {
            const pts = 100 + (MAX_MISTAKES - this.mistakes) * 20;
            this.scores[guesser - 1] += pts;
            this.roundPointsAwarded = pts;
            this.roundPointsTo = guesser;
            this.audio.playMilestoneCue();
            this.spawnBurst(this.width * 0.5, this.height * 0.42, '#F4C14E', 24);
        } else {
            const pts = 120;
            this.scores[keeper - 1] += pts;
            this.roundPointsAwarded = pts;
            this.roundPointsTo = keeper;
            this.audio.playWaterPlop(0.7, 0.28);
            this.spawnBurst(this.width * 0.5, this.height * 0.48, '#9AD6D2', 20);
        }
        this.emitSnapshot();
    }

    private advanceToNextRound(): void {
        if (this.round >= TOTAL_ROUNDS) {
            this.phase = 'ended';
            const selfScore = this.getSelfScore();
            const peerScore = this.getPeerScore();
            this.callbacks.onMatchFinish(selfScore, selfScore >= peerScore);
            this.emitSnapshot();
            return;
        }
        this.startRound(this.round + 1);
    }

    private resetToLobby(notice: string | null): void {
        this.clearBotTimer();
        this.phase = 'lobby';
        this.noticeText = notice;
        this.sessionId = null;
        this.peerUserId = null;
        this.peerName = null;
        this.round = 1;
        this.roundPhase = 'pick';
        this.scores = [0, 0];
        this.secretWord = '';
        this.guessedLetters.clear();
        this.mistakes = 0;
        this.particles = [];
        this.emitSnapshot();
    }

    // --- Bot logic ---

    private clearBotTimer(): void {
        if (this.botTimer !== null) {
            window.clearTimeout(this.botTimer);
            this.botTimer = null;
        }
    }

    private maybeScheduleBot(): void {
        this.clearBotTimer();
        if (!this.active || this.disposed || !this.isBotMatch || this.phase !== 'playing') return;

        if (this.roundPhase === 'pick' && !this.isSelfKeeper()) {
            this.botTimer = window.setTimeout(() => {
                this.botTimer = null;
                if (!this.active || this.disposed || this.phase !== 'playing' || this.roundPhase !== 'pick') return;
                const entry = this.pickBotWord();
                this.enterGuessPhase(entry.word, entry.hint);
            }, 950);
            return;
        }

        if (this.roundPhase === 'guess' && this.isSelfKeeper()) {
            const delay =
                this.botDifficulty === 'easy'
                    ? 1180
                    : this.botDifficulty === 'hard'
                      ? 960
                      : 1060;
            this.botTimer = window.setTimeout(() => {
                this.botTimer = null;
                if (!this.active || this.disposed || this.phase !== 'playing' || this.roundPhase !== 'guess') return;
                const letter = this.pickBotGuessLetter();
                if (letter) this.applyGuess(letter);
            }, delay);
        }
    }

    private pickBotWord(): WordEntry {
        const targetTier =
            this.botDifficulty === 'easy' ? 1 : this.botDifficulty === 'hard' ? 3 : 2;
        const fresh = WORD_BANK.filter((e) => !this.usedWords.has(e.word));
        const tierMatches = fresh.filter((e) => e.tier === targetTier);
        const pool = tierMatches.length > 0 ? tierMatches : fresh.length > 0 ? fresh : WORD_BANK;
        return pool[Math.floor(Math.random() * pool.length)];
    }

    private pickBotGuessLetter(): string | null {
        const remaining: string[] = [];
        for (let i = 0; i < ENGLISH_FREQ_ORDER.length; i++) {
            const ch = ENGLISH_FREQ_ORDER[i];
            if (!this.guessedLetters.has(ch)) remaining.push(ch);
        }
        if (remaining.length === 0) return null;

        if (this.botDifficulty === 'easy') {
            if (Math.random() < 0.72) {
                return remaining[Math.floor(Math.random() * remaining.length)];
            }
            return remaining[0];
        }

        if (this.botDifficulty === 'medium') {
            // Bias toward common letters while keeping some playful randomness
            const windowSize = Math.min(remaining.length, 6);
            return remaining[Math.floor(Math.random() * windowSize)];
        }

        // Hard: filter dictionary by revealed pattern & misses, pick highest-frequency letter
        const len = this.secretWord.length;
        const misses = new Set<string>();
        const hits = new Set<string>();
        for (const g of this.guessedLetters) {
            if (this.secretWord.includes(g)) hits.add(g);
            else misses.add(g);
        }

        const candidates = WORD_BANK.filter((entry) => {
            if (entry.word.length !== len) return false;
            for (let i = 0; i < len; i++) {
                const secretCh = this.secretWord[i];
                const candCh = entry.word[i];
                if (this.guessedLetters.has(secretCh)) {
                    if (candCh !== secretCh) return false;
                } else {
                    if (misses.has(candCh) || hits.has(candCh)) return false;
                }
            }
            return true;
        });

        if (candidates.length > 0) {
            const counts = new Map<string, number>();
            const seen = new Set<string>();
            for (const c of candidates) {
                seen.clear();
                for (let i = 0; i < c.word.length; i++) {
                    const ch = c.word[i];
                    if (!this.guessedLetters.has(ch) && !seen.has(ch)) {
                        seen.add(ch);
                        counts.set(ch, (counts.get(ch) ?? 0) + 1);
                    }
                }
            }
            let best = remaining[0];
            let bestCount = -1;
            for (const ch of remaining) {
                const cnt = counts.get(ch) ?? 0;
                if (cnt > bestCount) {
                    bestCount = cnt;
                    best = ch;
                }
            }
            if (bestCount > 0) return best;
        }

        // Fallback to English letter frequency (great for custom words)
        return remaining[0];
    }

    // --- Input handling ---

    private toCanvasCoords(e: PointerEvent): { x: number; y: number } {
        const rect = this.canvas.getBoundingClientRect();
        return {
            x: (e.clientX - rect.left) * (this.width / Math.max(1, rect.width)),
            y: (e.clientY - rect.top) * (this.height / Math.max(1, rect.height)),
        };
    }

    private hitRect(x: number, y: number, r: HitRect | null): boolean {
        if (!r) return false;
        return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
    }

    private handlePointerMove(e: PointerEvent): void {
        if (!this.active || this.disposed || this.phase !== 'playing') return;
        const { x, y } = this.toCanvasCoords(e);
        this.hoverKey = null;
        this.hoverChoiceIdx = -1;

        if (this.roundPhase === 'pick' && this.isSelfKeeper()) {
            if (this.pickMode === 'quick') {
                for (let i = 0; i < this.choiceRects.length; i++) {
                    if (this.hitRect(x, y, this.choiceRects[i].rect)) {
                        this.hoverChoiceIdx = i;
                        break;
                    }
                }
            } else {
                for (const item of this.keyRects) {
                    if (this.hitRect(x, y, item.rect)) {
                        this.hoverKey = item.key;
                        break;
                    }
                }
            }
        } else if (this.roundPhase === 'guess' && !this.isSelfKeeper()) {
            for (const item of this.keyRects) {
                if (this.hitRect(x, y, item.rect) && !this.guessedLetters.has(item.key)) {
                    this.hoverKey = item.key;
                    break;
                }
            }
        }
    }

    private handlePointerDown(e: PointerEvent): void {
        if (!this.active || this.disposed || this.phase !== 'playing') return;
        const { x, y } = this.toCanvasCoords(e);

        if (this.roundPhase === 'pick' && this.isSelfKeeper()) {
            if (this.hitRect(x, y, this.tabQuickRect)) {
                if (this.pickMode !== 'quick') {
                    this.pickMode = 'quick';
                    this.audio.init();
                    this.audio.playGlassKalimbaNote(72);
                    this.emitSnapshot();
                }
                return;
            }
            if (this.hitRect(x, y, this.tabCustomRect)) {
                if (this.pickMode !== 'custom') {
                    this.pickMode = 'custom';
                    this.audio.init();
                    this.audio.playGlassKalimbaNote(74);
                    this.emitSnapshot();
                }
                return;
            }

            if (this.pickMode === 'quick') {
                for (const item of this.choiceRects) {
                    if (this.hitRect(x, y, item.rect)) {
                        this.submitKeeperWord(item.entry.word, item.entry.hint);
                        return;
                    }
                }
            } else {
                for (const chip of this.hintChipRects) {
                    if (this.hitRect(x, y, chip.rect)) {
                        this.customHint = chip.hint;
                        this.audio.init();
                        this.audio.playGlassKalimbaNote(70);
                        return;
                    }
                }
                for (const item of this.keyRects) {
                    if (this.hitRect(x, y, item.rect)) {
                        this.handleVirtualKeyForCustom(item.key);
                        return;
                    }
                }
            }
            return;
        }

        if (this.roundPhase === 'guess' && !this.isSelfKeeper()) {
            for (const item of this.keyRects) {
                if (this.hitRect(x, y, item.rect)) {
                    this.submitGuess(item.key);
                    return;
                }
            }
        }
    }

    private handleVirtualKeyForCustom(key: string): void {
        if (key === 'BACK') {
            if (this.customWord.length > 0) {
                this.customWord = this.customWord.slice(0, -1);
                this.emitSnapshot();
            }
            return;
        }
        if (/^[A-Z]$/.test(key) && this.customWord.length < MAX_WORD_LEN) {
            this.customWord += key;
            this.audio.init();
            this.audio.playGlassKalimbaNote(68 + (this.customWord.length % 7));
            this.emitSnapshot();
        }
    }

    private handleKeyDown(e: KeyboardEvent): void {
        if (!this.active || this.disposed || this.phase !== 'playing') return;
        const target = e.target as HTMLElement | null;
        if (
            target &&
            (target.tagName === 'INPUT' ||
                target.tagName === 'TEXTAREA' ||
                target.isContentEditable)
        ) {
            return;
        }
        if (e.metaKey || e.ctrlKey || e.altKey) return;

        const key = e.key;
        if (this.roundPhase === 'pick' && this.isSelfKeeper() && this.pickMode === 'custom') {
            if (/^[a-zA-Z]$/.test(key)) {
                e.preventDefault();
                e.stopPropagation();
                this.handleVirtualKeyForCustom(key.toUpperCase());
            } else if (key === 'Backspace') {
                e.preventDefault();
                e.stopPropagation();
                this.handleVirtualKeyForCustom('BACK');
            } else if (key === 'Enter' && this.customWord.length >= MIN_WORD_LEN) {
                e.preventDefault();
                e.stopPropagation();
                this.submitKeeperWord(this.customWord, this.customHint);
            }
            return;
        }

        if (this.roundPhase === 'guess' && !this.isSelfKeeper()) {
            if (/^[a-zA-Z]$/.test(key)) {
                e.preventDefault();
                e.stopPropagation();
                this.submitGuess(key.toUpperCase());
            }
        }
    }

    // --- Snapshot ---

    private emitSnapshot(): void {
        const selfScore = this.getSelfScore();
        const peerScore = this.getPeerScore();
        const scoreText = `${selfScore} – ${peerScore}`;

        let statusText = 'Rune Guess';
        let bannerTitle: string | null = null;
        let bannerSub: string | null = null;
        let actionLabel: string | null = null;
        let secondaryActionLabel: string | null = null;

        if (this.phase === 'lobby') {
            statusText = 'Ready';
            bannerSub = this.noticeText;
        } else if (this.phase === 'inviting') {
            statusText = `Inviting ${this.peerName ?? 'friend'}…`;
        } else if (this.phase === 'playing') {
            if (this.roundPhase === 'pick') {
                if (this.isSelfKeeper()) {
                    statusText = `R${this.round}/${TOTAL_ROUNDS} · Pick a word`;
                    if (this.pickMode === 'quick') {
                        secondaryActionLabel = 'Shuffle';
                    } else {
                        secondaryActionLabel = this.customWord.length > 0 ? 'Clear' : null;
                        if (this.customWord.length >= MIN_WORD_LEN) {
                            actionLabel = 'Send Word';
                        }
                    }
                } else {
                    statusText = `R${this.round}/${TOTAL_ROUNDS} · Waiting`;
                }
            } else if (this.roundPhase === 'guess') {
                const left = MAX_MISTAKES - this.mistakes;
                statusText = this.isSelfKeeper()
                    ? `R${this.round}/${TOTAL_ROUNDS} · Tide ${this.mistakes}/${MAX_MISTAKES}`
                    : `R${this.round}/${TOTAL_ROUNDS} · ${left} tide${left === 1 ? '' : 's'} left`;
            } else {
                statusText = `R${this.round}/${TOTAL_ROUNDS} · ${this.roundSolved ? 'Solved!' : 'Tide Rose'}`;
            }
        } else if (this.phase === 'ended') {
            statusText = 'Match Over';
            if (selfScore > peerScore) {
                bannerTitle = 'You Won!';
            } else if (selfScore < peerScore) {
                bannerTitle = `${this.peerName ?? 'Rival'} Won`;
            } else {
                bannerTitle = 'Tied Tide!';
            }
            bannerSub = `Final score: ${selfScore} to ${peerScore}`;
        }

        const snap: MultiplayerHudSnapshot = {
            phase: this.phase,
            statusText,
            scoreText,
            peerName: this.peerName,
            bannerTitle,
            bannerSub,
            canRematch: this.phase === 'ended',
            isBotMatch: this.isBotMatch,
            actionLabel,
            secondaryActionLabel,
        };
        this.callbacks.onSnapshot(snap);
    }

    // --- Loop & VFX ---

    private spawnBurst(x: number, y: number, color: string, count: number): void {
        for (let i = 0; i < count; i++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 45 + Math.random() * 120;
            this.particles.push({
                x,
                y,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd - 20,
                life: 0,
                maxLife: 0.45 + Math.random() * 0.35,
                r: 2 + Math.random() * 3,
                color,
            });
        }
    }

    private startLoop(): void {
        if (this.rafId !== null) return;
        this.lastFrameTime = performance.now();
        const tick = (now: number) => {
            if (this.disposed || !this.active) {
                this.rafId = null;
                return;
            }
            const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
            this.lastFrameTime = now;
            this.update(dt);
            this.render();
            this.rafId = requestAnimationFrame(tick);
        };
        this.rafId = requestAnimationFrame(tick);
    }

    private stopLoop(): void {
        if (this.rafId !== null) {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
    }

    private update(dt: number): void {
        this.elapsedSec += dt;

        // Smooth tide rise interpolation
        const targetTide = this.mistakes / MAX_MISTAKES;
        this.tideVisual += (targetTide - this.tideVisual) * Math.min(1, dt * 4.5);
        this.waveRipple = Math.max(0, this.waveRipple - dt * 1.6);

        // Reveal timer
        if (this.phase === 'playing' && this.roundPhase === 'reveal') {
            this.revealTimer -= dt;
            if (this.revealTimer <= 0) {
                // Host or bot mode triggers next_round transition
                if (this.isBotMatch || this.selfPlayer === 1) {
                    if (!this.isBotMatch && this.peerUserId && this.sessionId) {
                        this.callbacks.sendPeerMsg(this.peerUserId, {
                            kind: 'next_round',
                            sessionId: this.sessionId,
                            round: this.round + 1,
                        });
                    }
                    this.advanceToNextRound();
                } else if (this.revealTimer < -1.5) {
                    // Safety fallback if peer packet was dropped
                    this.advanceToNextRound();
                }
            }
        }

        // Particles
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.life += dt;
            if (p.life >= p.maxLife) {
                this.particles.splice(i, 1);
                continue;
            }
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vy += 120 * dt;
        }
    }

    // --- Rendering ---

    private render(): void {
        const ctx = this.ctx;
        const w = this.width;
        const h = this.height;
        ctx.save();
        ctx.scale(this.dpr, this.dpr);

        this.tabQuickRect = null;
        this.tabCustomRect = null;
        this.choiceRects = [];
        this.hintChipRects = [];
        this.keyRects = [];

        this.drawBackdrop(ctx, w, h);

        if (this.phase === 'playing') {
            if (this.roundPhase === 'pick') {
                if (this.isSelfKeeper()) {
                    this.drawPickerView(ctx, w, h);
                } else {
                    this.drawWaitingForWordView(ctx, w, h);
                }
            } else {
                this.drawGuessOrRevealView(ctx, w, h);
            }
        } else {
            this.drawAmbientTowerPreview(ctx, w, h);
        }

        // Draw particles
        for (const p of this.particles) {
            const alpha = Math.max(0, 1 - p.life / p.maxLife);
            ctx.globalAlpha = alpha;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;

        ctx.restore();
    }

    private drawBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number): void {
        drawMinimalBackdrop(ctx, w, h, 'alabaster');
    }

    private drawAmbientTowerPreview(ctx: CanvasRenderingContext2D, w: number, h: number): void {
        const towerW = Math.min(w * 0.36, 170);
        const towerH = Math.min(h * 0.56, 230);
        this.drawLanternTower(ctx, (w - towerW) * 0.5, (h - towerH) * 0.54, towerW, towerH, 0.32 + Math.sin(this.elapsedSec * 0.7) * 0.05, 2);
    }

    private drawWaitingForWordView(ctx: CanvasRenderingContext2D, w: number, h: number): void {
        const centerX = w * 0.5;
        const top = TOP_HUD_HEADROOM + 18;
        const towerW = Math.min(w * 0.34, 150);
        const towerH = Math.min(h - top - 110, 200);
        this.drawLanternTower(
            ctx,
            centerX - towerW * 0.5,
            top + 10,
            towerW,
            Math.max(110, towerH),
            0.18 + Math.sin(this.elapsedSec * 1.1) * 0.03,
            0,
        );

        const textY = Math.min(h - 60, top + Math.max(110, towerH) + 38);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '600 16px system-ui, -apple-system, sans-serif';
        ctx.fillStyle = TACTILE_PALETTE.inkPrimary;
        ctx.fillText(`${this.peerName ?? 'Rival'} is carving a secret word…`, centerX, textY);

        ctx.font = '500 12px system-ui, -apple-system, sans-serif';
        ctx.fillStyle = TACTILE_PALETTE.inkSecondary;
        ctx.fillText('Get ready to guess letters before high tide', centerX, textY + 24);
    }

    private drawPickerView(ctx: CanvasRenderingContext2D, w: number, h: number): void {
        const isNarrow = w < 500;
        const top = TOP_HUD_HEADROOM + 10;
        const padX = isNarrow ? 14 : 24;
        const availW = w - padX * 2;
        const centerX = w * 0.5;

        // Compact header
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `600 ${isNarrow ? 14 : 15.5}px system-ui, -apple-system, sans-serif`;
        ctx.fillStyle = TACTILE_PALETTE.inkPrimary;
        ctx.fillText('Set the secret word', centerX, top + 12);

        // Segmented tabs: Quick Pick | Custom Word (borderless soft light track)
        const tabW = Math.min(272, availW);
        const tabH = 36;
        const tabX = centerX - tabW * 0.5;
        const tabY = top + 28;
        studioRoundRect(ctx, tabX, tabY, tabW, tabH, 18);
        ctx.fillStyle = 'rgba(42, 54, 62, 0.06)';
        ctx.fill();

        const inset = 3;
        const halfW = (tabW - inset * 2) * 0.5;
        this.tabQuickRect = { x: tabX + inset, y: tabY + inset, w: halfW, h: tabH - inset * 2 };
        this.tabCustomRect = { x: tabX + inset + halfW, y: tabY + inset, w: halfW, h: tabH - inset * 2 };

        const activeTab = this.pickMode === 'quick' ? this.tabQuickRect : this.tabCustomRect;
        // Whisper-light contact shadow beneath active white pill
        studioRoundRect(ctx, activeTab.x, activeTab.y + 1.5, activeTab.w, activeTab.h, 15);
        ctx.fillStyle = 'rgba(42, 54, 62, 0.075)';
        ctx.fill();
        studioRoundRect(ctx, activeTab.x, activeTab.y, activeTab.w, activeTab.h, 15);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();

        ctx.font = `${this.pickMode === 'quick' ? 600 : 500} 12px system-ui, -apple-system, sans-serif`;
        ctx.fillStyle = this.pickMode === 'quick' ? TACTILE_PALETTE.inkPrimary : TACTILE_PALETTE.inkSecondary;
        ctx.fillText('Quick Pick', this.tabQuickRect.x + this.tabQuickRect.w * 0.5, tabY + tabH * 0.5 + 0.5);
        ctx.font = `${this.pickMode === 'custom' ? 600 : 500} 12px system-ui, -apple-system, sans-serif`;
        ctx.fillStyle = this.pickMode === 'custom' ? TACTILE_PALETTE.inkPrimary : TACTILE_PALETTE.inkSecondary;
        ctx.fillText('Custom Word', this.tabCustomRect.x + this.tabCustomRect.w * 0.5, tabY + tabH * 0.5 + 0.5);

        const bodyTop = tabY + tabH + 14;
        const bodyH = h - bodyTop - 14;

        if (this.pickMode === 'quick') {
            const vertical = isNarrow || availW < 430;
            const gap = 10;
            const cardW = vertical ? Math.min(310, availW) : Math.min(180, (availW - gap * 2) / 3);
            const cardH = vertical ? Math.min(72, Math.max(54, (bodyH - gap * 2 - 28) / 3)) : Math.min(116, Math.max(82, bodyH * 0.62));
            const totalW = vertical ? cardW : cardW * 3 + gap * 2;
            const totalH = vertical ? cardH * 3 + gap * 2 : cardH;
            const startX = centerX - totalW * 0.5;
            const startY = bodyTop + Math.max(4, (bodyH - totalH - 22) * 0.42);

            for (let i = 0; i < this.quickChoices.length; i++) {
                const entry = this.quickChoices[i];
                const rx = vertical ? startX : startX + i * (cardW + gap);
                const ry = vertical ? startY + i * (cardH + gap) : startY;
                const rect: HitRect = { x: rx, y: ry, w: cardW, h: cardH };
                this.choiceRects.push({ rect, entry });

                const hovered = this.hoverChoiceIdx === i;
                const liftY = hovered ? ry - 1.5 : ry;
                drawTactileTray(ctx, rx, liftY, cardW, cardH, 14, {
                    fill: '#FFFFFF',
                    lipColor: hovered ? '#D6CFC1' : '#E4DFD4',
                    borderColor: 'rgba(42, 54, 62, 0.05)',
                    lipDepth: 2,
                    shadowOffsetY: hovered ? 6 : 4,
                });

                ctx.textAlign = 'center';
                ctx.font = `700 ${vertical ? 17 : 18}px system-ui, -apple-system, sans-serif`;
                ctx.fillStyle = TACTILE_PALETTE.inkPrimary;
                ctx.fillText(entry.word, rx + cardW * 0.5, liftY + cardH * (vertical ? 0.39 : 0.43));

                ctx.font = '500 11.5px system-ui, -apple-system, sans-serif';
                ctx.fillStyle = TACTILE_PALETTE.inkSecondary;
                ctx.fillText(`${entry.hint} · ${entry.word.length} letters`, rx + cardW * 0.5, liftY + cardH * (vertical ? 0.72 : 0.71));
            }

            ctx.font = '500 11.5px system-ui, -apple-system, sans-serif';
            ctx.fillStyle = TACTILE_PALETTE.inkMuted;
            ctx.fillText('Tap a card to send it to your rival', centerX, startY + totalH + 22);
        } else {
            // Custom word input preview — crisp matte white tiles
            const slotCount = Math.max(MIN_WORD_LEN, Math.min(MAX_WORD_LEN, this.customWord.length + (this.customWord.length < MAX_WORD_LEN ? 1 : 0)));
            const slotGap = 5;
            const slotSize = Math.min(34, (availW - slotGap * (slotCount - 1)) / Math.max(6, slotCount));
            const slotH = slotSize + 4;
            const rowW = slotCount * slotSize + (slotCount - 1) * slotGap;
            const slotX = centerX - rowW * 0.5;
            const slotY = bodyTop + 4;

            for (let i = 0; i < slotCount; i++) {
                const x = slotX + i * (slotSize + slotGap);
                const ch = this.customWord[i] ?? '';
                const isCursor = i === this.customWord.length;

                // Subtle contact shadow
                studioRoundRect(ctx, x, slotY + 2, slotSize, slotH, 8);
                ctx.fillStyle = 'rgba(42, 54, 62, 0.05)';
                ctx.fill();

                // 2px bottom lip
                studioRoundRect(ctx, x, slotY + 2, slotSize, slotH - 1, 8);
                ctx.fillStyle = '#E2DCD0';
                ctx.fill();

                // Crisp matte white face
                studioRoundRect(ctx, x, slotY, slotSize, slotH - 1, 8);
                ctx.fillStyle = '#FFFFFF';
                ctx.fill();

                if (ch) {
                    ctx.font = `700 ${Math.round(slotSize * 0.54)}px system-ui, -apple-system, sans-serif`;
                    ctx.fillStyle = TACTILE_PALETTE.inkPrimary;
                    ctx.fillText(ch, x + slotSize * 0.5, slotY + (slotH - 1) * 0.5 + 1);
                } else {
                    ctx.fillStyle = isCursor ? '#4DB5A6' : '#C8C0B2';
                    ctx.fillRect(
                        x + slotSize * 0.24,
                        slotY + slotH - 8,
                        slotSize * 0.52,
                        isCursor ? 2.5 : 2,
                    );
                }
            }

            // Hint category chips — clean borderless tactile selectors
            const chipY = slotY + slotSize + 16;
            const chipGap = 6;
            const cols = isNarrow ? 3 : 6;
            const chipW = Math.min(82, (availW - chipGap * (cols - 1)) / cols);
            const chipH = 26;
            const rows = Math.ceil(CUSTOM_HINT_CHIPS.length / cols);
            for (let i = 0; i < CUSTOM_HINT_CHIPS.length; i++) {
                const hint = CUSTOM_HINT_CHIPS[i];
                const r = Math.floor(i / cols);
                const c = i % cols;
                const rowCount = Math.min(cols, CUSTOM_HINT_CHIPS.length - r * cols);
                const totalRowW = rowCount * chipW + (rowCount - 1) * chipGap;
                const x = centerX - totalRowW * 0.5 + c * (chipW + chipGap);
                const y = chipY + r * (chipH + 6);
                this.hintChipRects.push({ rect: { x, y, w: chipW, h: chipH }, hint });

                const selected = this.customHint === hint;
                if (selected) {
                    studioRoundRect(ctx, x, y + 1.5, chipW, chipH, 13);
                    ctx.fillStyle = '#3C998B';
                    ctx.fill();
                    studioRoundRect(ctx, x, y, chipW, chipH, 13);
                    ctx.fillStyle = '#4DB5A6';
                    ctx.fill();
                } else {
                    studioRoundRect(ctx, x, y, chipW, chipH, 13);
                    ctx.fillStyle = 'rgba(42, 54, 62, 0.055)';
                    ctx.fill();
                }

                ctx.font = `${selected ? 600 : 500} 10.5px system-ui, -apple-system, sans-serif`;
                ctx.fillStyle = selected ? '#FFFFFF' : TACTILE_PALETTE.inkSecondary;
                ctx.fillText(hint, x + chipW * 0.5, y + chipH * 0.5 + 0.5);
            }

            const kbTop = chipY + rows * (chipH + 6) + 8;
            const kbH = h - kbTop - 8;
            this.drawKeyboard(ctx, padX, kbTop, availW, Math.max(88, kbH), true);
        }
    }

    private drawGuessOrRevealView(ctx: CanvasRenderingContext2D, w: number, h: number): void {
        const isNarrow = w < 520;
        const isKeeper = this.isSelfKeeper();
        const top = TOP_HUD_HEADROOM + 8;

        const kbReserve = isKeeper && this.roundPhase === 'guess'
            ? (isNarrow ? 90 : 88)
            : this.roundPhase === 'reveal'
              ? 68
              : Math.min(138, Math.max(106, h * 0.34));
        const stageH = Math.max(140, h - top - kbReserve - 16);

        // Tower & Word area split
        const towerW = isNarrow ? Math.min(w * 0.38, 124) : Math.min(w * 0.26, 155);
        const towerH = isNarrow ? Math.min(stageH * 0.54, 145) : Math.min(stageH * 0.92, 210);
        const towerX = isNarrow ? (w - towerW) * 0.5 : Math.max(18, w * 0.08);
        const towerY = isNarrow ? top + 2 : top + (stageH - towerH) * 0.5;

        this.drawLanternTower(ctx, towerX, towerY, towerW, towerH, this.tideVisual, this.mistakes);

        // Word & Hint zone
        const wordAreaX = isNarrow ? 16 : towerX + towerW + 20;
        const wordAreaW = isNarrow ? w - 32 : w - wordAreaX - 20;
        const wordCenterX = wordAreaX + wordAreaW * 0.5;
        const wordAreaY = isNarrow ? towerY + towerH + 14 : top + 12;
        const wordAreaH = isNarrow ? Math.max(70, stageH - towerH - 16) : stageH - 20;

        // Hint label — clean borderless uppercase tracked typography (zero capsule/border)
        const hintY = wordAreaY + (isNarrow ? 14 : Math.max(18, wordAreaH * 0.16));
        const prefixText = 'HINT';
        const sepText = '·';
        const valueText = this.secretHint.toUpperCase();

        ctx.textBaseline = 'middle';
        ctx.font = '600 10.5px system-ui, -apple-system, sans-serif';
        const prefixW = measureTrackedText(ctx, prefixText, 1.8);
        ctx.font = '600 11px system-ui, -apple-system, sans-serif';
        const sepW = ctx.measureText(sepText).width;
        ctx.font = '700 11px system-ui, -apple-system, sans-serif';
        const valueW = measureTrackedText(ctx, valueText, 1.4);
        const spaceGap = 8;
        const totalHintW = prefixW + spaceGap + sepW + spaceGap + valueW;
        let hintX = wordCenterX - totalHintW * 0.5;

        ctx.font = '600 10.5px system-ui, -apple-system, sans-serif';
        ctx.fillStyle = TACTILE_PALETTE.inkSecondary;
        drawTrackedText(ctx, prefixText, hintX, hintY, 1.8);
        hintX += prefixW + spaceGap;

        ctx.textAlign = 'left';
        ctx.font = '600 11px system-ui, -apple-system, sans-serif';
        ctx.fillStyle = '#B8B2A6';
        ctx.fillText(sepText, hintX, hintY);
        hintX += sepW + spaceGap;

        ctx.font = '700 11px system-ui, -apple-system, sans-serif';
        ctx.fillStyle = TACTILE_PALETTE.inkPrimary;
        drawTrackedText(ctx, valueText, hintX, hintY, 1.4);
        ctx.textAlign = 'center';

        // Word tiles — clean white matte letter slot tiles with 2px lip
        const len = Math.max(1, this.secretWord.length);
        const tileGap = len >= 9 ? 4 : 6;
        const maxTileW = (wordAreaW - tileGap * (len - 1)) / len;
        const tileW = Math.min(isNarrow ? 34 : 42, Math.max(20, maxTileW));
        const tileH = Math.min(isNarrow ? 42 : 52, Math.max(28, tileW * 1.24));
        const totalWordW = len * tileW + (len - 1) * tileGap;
        const startX = wordCenterX - totalWordW * 0.5;
        const tilesY = hintY + 24 + (isNarrow ? 0 : Math.max(0, (wordAreaH - 110) * 0.3));

        for (let i = 0; i < len; i++) {
            const ch = this.secretWord[i];
            const guessed = this.guessedLetters.has(ch);
            const showLetter = guessed || isKeeper || this.roundPhase === 'reveal';
            const popAge = this.tilePopTimes.has(ch) ? this.elapsedSec - (this.tilePopTimes.get(ch) ?? 0) : 99;
            const popScale = popAge < 0.25 ? 1 + Math.sin((popAge / 0.25) * Math.PI) * 0.14 : 1;

            const tx = startX + i * (tileW + tileGap);
            ctx.save();
            ctx.translate(tx + tileW * 0.5, tilesY + tileH * 0.5);
            ctx.scale(popScale, popScale);

            let faceColor = '#FFFFFF';
            let lipColor = '#E2DCD0';
            let letterColor: string = TACTILE_PALETTE.inkPrimary;

            if (this.roundPhase === 'reveal' && !guessed) {
                if (this.roundSolved) {
                    faceColor = '#F1FAF8';
                    lipColor = '#C4E4DF';
                    letterColor = '#2F8F81';
                } else {
                    faceColor = '#FFF3F1';
                    lipColor = '#E8C5C0';
                    letterColor = '#C45547';
                }
            } else if (!guessed && showLetter) {
                // Keeper peeking at unguessed letter
                letterColor = TACTILE_PALETTE.inkMuted;
            }

            // Whisper-light contact shadow
            studioRoundRect(ctx, -tileW * 0.5, -tileH * 0.5 + 3.5, tileW, tileH, 9);
            ctx.fillStyle = 'rgba(42, 54, 62, 0.055)';
            ctx.fill();

            // 2px bottom tactile lip
            studioRoundRect(ctx, -tileW * 0.5, -tileH * 0.5 + 2, tileW, tileH, 9);
            ctx.fillStyle = lipColor;
            ctx.fill();

            // Crisp matte tile face
            studioRoundRect(ctx, -tileW * 0.5, -tileH * 0.5, tileW, tileH, 9);
            ctx.fillStyle = faceColor;
            ctx.fill();

            // Subtle hairline edge
            ctx.strokeStyle = 'rgba(42, 54, 62, 0.045)';
            ctx.lineWidth = 1;
            studioRoundRect(ctx, -tileW * 0.5 + 0.5, -tileH * 0.5 + 0.5, tileW - 1, tileH - 1, 9);
            ctx.stroke();

            if (showLetter) {
                ctx.font = `700 ${Math.max(13, Math.round(tileW * 0.54))}px system-ui, -apple-system, sans-serif`;
                ctx.fillStyle = letterColor;
                ctx.fillText(ch, 0, 1);
            } else {
                // Subtle #C8C0B2 rounded underline when blank
                ctx.fillStyle = '#C8C0B2';
                studioRoundRect(ctx, -tileW * 0.25, tileH * 0.25, tileW * 0.5, 2, 1);
                ctx.fill();
            }
            ctx.restore();
        }

        // Sub-caption under word
        const subY = tilesY + tileH + 20;
        ctx.font = '500 12px system-ui, -apple-system, sans-serif';
        if (this.roundPhase === 'guess') {
            ctx.fillStyle = TACTILE_PALETTE.inkSecondary;
            ctx.fillText(
                isKeeper
                    ? `Watching ${this.peerName ?? 'rival'} guess…`
                    : `${MAX_MISTAKES - this.mistakes} wrong guess${MAX_MISTAKES - this.mistakes === 1 ? '' : 'es'} before high tide`,
                wordCenterX,
                subY,
            );
        }

        // Bottom area: keyboard for Guesser, letter history for Keeper, or reveal banner
        const bottomTop = h - kbReserve - 8;
        if (this.roundPhase === 'reveal') {
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            const cardW = Math.min(w - 32, 340);
            const cardH = 54;
            const cx = w * 0.5 - cardW * 0.5;
            const cy = bottomTop + (kbReserve - cardH) * 0.4;
            drawTactileTray(ctx, cx, cy, cardW, cardH, 14, {
                fill: '#FFFFFF',
                lipColor: this.roundSolved ? '#C4E4DF' : '#E8C5C0',
                borderColor: 'rgba(42, 54, 62, 0.05)',
                lipDepth: 2,
                shadowOffsetY: 4,
            });

            ctx.font = '700 14.5px system-ui, -apple-system, sans-serif';
            ctx.fillStyle = TACTILE_PALETTE.inkPrimary;
            ctx.fillText(
                this.roundSolved ? 'Solved before high tide!' : 'Washed away by the tide',
                w * 0.5,
                cy + 20,
            );

            const winnerLabel =
                this.roundPointsTo === this.selfPlayer ? 'You' : this.peerName ?? 'Rival';
            ctx.font = '600 11.5px system-ui, -apple-system, sans-serif';
            ctx.fillStyle = this.roundSolved ? '#369688' : '#C45547';
            ctx.fillText(
                `${winnerLabel} +${this.roundPointsAwarded} pts · Next round in ${Math.max(1, Math.ceil(this.revealTimer))}s`,
                w * 0.5,
                cy + 39,
            );
        } else if (isKeeper) {
            this.drawKeeperLetterStrip(ctx, 18, bottomTop, w - 36, kbReserve);
        } else {
            this.drawKeyboard(ctx, isNarrow ? 8 : 20, bottomTop, w - (isNarrow ? 16 : 40), kbReserve, false);
        }
    }

    private drawLanternTower(
        ctx: CanvasRenderingContext2D,
        x: number,
        y: number,
        w: number,
        h: number,
        tideLevel: number,
        mistakes: number,
    ): void {
        ctx.save();

        // Ambient card housing shadow + 2px lip (zero shadowBlur)
        studioRoundRect(ctx, x, y + 6, w, h + 2, 18);
        ctx.fillStyle = 'rgba(42, 54, 62, 0.06)';
        ctx.fill();
        studioRoundRect(ctx, x, y + 2, w, h, 18);
        ctx.fillStyle = '#E0DAD0';
        ctx.fill();

        // Airy sunlit backdrop inside the tower window
        studioRoundRect(ctx, x, y, w, h, 18);
        const skyGrad = ctx.createLinearGradient(0, y, 0, y + h);
        skyGrad.addColorStop(0, '#FBF9F4');
        skyGrad.addColorStop(1, '#EFEBE1');
        ctx.fillStyle = skyGrad;
        ctx.fill();

        // Hairline frame edge
        ctx.strokeStyle = 'rgba(42, 54, 62, 0.06)';
        ctx.lineWidth = 1;
        studioRoundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 18);
        ctx.stroke();

        // Clip interior scenery
        studioRoundRect(ctx, x, y, w, h, 18);
        ctx.clip();

        // Soft sunlit distant horizon hills
        ctx.fillStyle = '#E9E3D7';
        ctx.beginPath();
        ctx.ellipse(x + w * 0.25, y + h * 0.94, w * 0.65, h * 0.22, 0, Math.PI, Math.PI * 2);
        ctx.fill();

        // Warm sand shoal base
        ctx.fillStyle = '#DFD5C2';
        ctx.beginPath();
        ctx.ellipse(x + w * 0.5, y + h * 0.99, w * 0.62, h * 0.13, 0, Math.PI, Math.PI * 2);
        ctx.fill();

        // Clean architectural birch / ivory lantern tower
        const cx = x + w * 0.5;
        const towerTop = y + h * 0.15;
        const towerBot = y + h * 0.93;
        const topHalfW = Math.max(8, w * 0.095);
        const botHalfW = Math.max(13, w * 0.155);

        // Soft tower contact shadow on shoal
        ctx.fillStyle = 'rgba(42, 54, 62, 0.07)';
        ctx.beginPath();
        ctx.ellipse(cx + 3, towerBot + 1, botHalfW * 1.28, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Tower left sunlit ivory facet
        ctx.fillStyle = '#F7F3EA';
        ctx.beginPath();
        ctx.moveTo(cx - topHalfW, towerTop);
        ctx.lineTo(cx, towerTop);
        ctx.lineTo(cx, towerBot);
        ctx.lineTo(cx - botHalfW, towerBot);
        ctx.closePath();
        ctx.fill();

        // Tower right warm-stone shadow facet (Monument Valley two-tone)
        ctx.fillStyle = '#E8E1D3';
        ctx.beginPath();
        ctx.moveTo(cx, towerTop);
        ctx.lineTo(cx + topHalfW, towerTop);
        ctx.lineTo(cx + botHalfW, towerBot);
        ctx.lineTo(cx, towerBot);
        ctx.closePath();
        ctx.fill();

        // Subtle architectural plinth trim
        ctx.fillStyle = '#D5C9B3';
        studioRoundRect(ctx, cx - botHalfW - 3, towerBot - 6, (botHalfW + 3) * 2, 7, 3);
        ctx.fill();

        // Recessed arched doorway at base
        const doorW = Math.max(6, botHalfW * 0.52);
        const doorH = Math.max(10, h * 0.085);
        ctx.fillStyle = '#CFC6B6';
        ctx.beginPath();
        ctx.arc(cx, towerBot - 6 - doorH + doorW * 0.5, doorW * 0.5, Math.PI, 0);
        ctx.lineTo(cx + doorW * 0.5, towerBot - 6);
        ctx.lineTo(cx - doorW * 0.5, towerBot - 6);
        ctx.closePath();
        ctx.fill();

        // Birch roof gallery cornice & pitched cap
        const capW = topHalfW * 2 + 12;
        ctx.fillStyle = '#D5C7AE';
        studioRoundRect(ctx, cx - capW * 0.5, towerTop - 4, capW, 6, 3);
        ctx.fill();

        // Minimalist pitched roof cap
        ctx.fillStyle = '#C9B99F';
        ctx.beginPath();
        ctx.moveTo(cx, towerTop - 16);
        ctx.lineTo(cx + topHalfW + 4, towerTop - 4);
        ctx.lineTo(cx - topHalfW - 4, towerTop - 4);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#DBCDAE';
        ctx.beginPath();
        ctx.moveTo(cx, towerTop - 16);
        ctx.lineTo(cx, towerTop - 4);
        ctx.lineTo(cx - topHalfW - 4, towerTop - 4);
        ctx.closePath();
        ctx.fill();

        // Tiny finial sphere
        ctx.fillStyle = '#C9B99F';
        ctx.beginPath();
        ctx.arc(cx, towerTop - 18, 2.2, 0, Math.PI * 2);
        ctx.fill();

        // 6 tactile lantern pips (bottom dims first as tide rises, zero neon glow)
        const lanternSpan = towerBot - towerTop - h * 0.14;
        const pipR = Math.max(4.5, Math.min(7.2, w * 0.05));
        for (let i = 0; i < MAX_MISTAKES; i++) {
            const frac = (i + 0.5) / MAX_MISTAKES;
            const ly = towerBot - h * 0.11 - frac * lanternSpan;
            const side = i % 2 === 0 ? -1 : 1;
            const anchorT = (ly - towerTop) / (towerBot - towerTop);
            const shaftHalf = topHalfW + (botHalfW - topHalfW) * anchorT;
            const lx = cx + side * (shaftHalf + w * 0.115);
            const lit = i >= mistakes;

            // Clean horizontal birch bracket arm
            ctx.strokeStyle = '#CFC1A8';
            ctx.lineWidth = 2;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(cx + side * (shaftHalf - 1), ly - 2);
            ctx.lineTo(lx, ly - 2);
            ctx.stroke();

            // Slender hanger cord
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(lx, ly - 2);
            ctx.lineTo(lx, ly + 2);
            ctx.stroke();

            // Subtle tactile bottom contact lip beneath pip
            ctx.fillStyle = lit ? '#D7A32F' : '#C8C1B2';
            ctx.beginPath();
            ctx.arc(lx, ly + 4.5, pipR, 0, Math.PI * 2);
            ctx.fill();

            // Main lantern pip sphere (warm gold when lit, cool stone when dimmed)
            ctx.fillStyle = lit ? '#F4C14E' : '#DCD6C8';
            ctx.beginPath();
            ctx.arc(lx, ly + 3, pipR, 0, Math.PI * 2);
            ctx.fill();

            // Subtle studio specular dot on lit pips
            if (lit) {
                ctx.fillStyle = 'rgba(255, 252, 236, 0.72)';
                ctx.beginPath();
                ctx.arc(lx - pipR * 0.3, ly + 3 - pipR * 0.32, Math.max(1.2, pipR * 0.28), 0, Math.PI * 2);
                ctx.fill();
            }
        }

        // Rising animated pastel aqua tide waves (#CBECE9 back / #9AD6D2 front)
        const clampedTide = Math.max(0.06, Math.min(0.95, tideLevel * 0.85 + 0.08));
        const waterY = y + h * (1 - clampedTide);
        const amp = 3 + this.waveRipple * 5;

        // Back wave layer (lighter #CBECE9)
        ctx.fillStyle = '#CBECE9';
        ctx.beginPath();
        ctx.moveTo(x, y + h);
        for (let px = 0; px <= w + 6; px += 6) {
            const wy = waterY - 3.5 + Math.sin(px * 0.065 + this.elapsedSec * 2.1 + 1.4) * (amp * 0.9);
            ctx.lineTo(x + px, wy);
        }
        ctx.lineTo(x + w, y + h);
        ctx.closePath();
        ctx.fill();

        // Front wave layer (#9AD6D2 gently deepened at base)
        const wGrad = ctx.createLinearGradient(0, waterY - 4, 0, y + h);
        wGrad.addColorStop(0, '#9AD6D2');
        wGrad.addColorStop(1, '#7FC2BE');
        ctx.fillStyle = wGrad;
        ctx.beginPath();
        ctx.moveTo(x, y + h);
        for (let px = 0; px <= w + 6; px += 6) {
            const wy = waterY + Math.sin(px * 0.075 + this.elapsedSec * 2.7) * amp;
            ctx.lineTo(x + px, wy);
        }
        ctx.lineTo(x + w, y + h);
        ctx.closePath();
        ctx.fill();

        // Delicate white sunlit crest line
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let px = 0; px <= w + 6; px += 6) {
            const wy = waterY + Math.sin(px * 0.075 + this.elapsedSec * 2.7) * amp;
            if (px === 0) ctx.moveTo(x + px, wy);
            else ctx.lineTo(x + px, wy);
        }
        ctx.stroke();

        ctx.restore();
    }

    private drawKeeperLetterStrip(
        ctx: CanvasRenderingContext2D,
        x: number,
        y: number,
        w: number,
        h: number,
    ): void {
        const hits: string[] = [];
        const misses: string[] = [];
        for (const ch of this.guessedLetters) {
            if (this.secretWord.includes(ch)) hits.push(ch);
            else misses.push(ch);
        }
        hits.sort();
        misses.sort();

        const boxW = Math.min(w, 420);
        const bx = x + (w - boxW) * 0.5;
        const by = y + (h - 68) * 0.5;
        drawTactileTray(ctx, bx, by, boxW, 68, 12, {
            fill: '#FFFFFF',
            lipColor: '#E4DFD4',
            borderColor: 'rgba(42, 54, 62, 0.05)',
            lipDepth: 2,
            shadowOffsetY: 3,
        });

        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';

        ctx.font = '600 10.5px system-ui, -apple-system, sans-serif';
        ctx.fillStyle = TACTILE_PALETTE.inkSecondary;
        drawTrackedText(ctx, 'HITS', bx + 16, by + 23, 1.2);
        ctx.font = '700 12.5px system-ui, -apple-system, sans-serif';
        ctx.fillStyle = hits.length ? '#369688' : TACTILE_PALETTE.inkMuted;
        ctx.fillText(hits.length ? hits.join('  ') : '—', bx + 84, by + 23);

        ctx.font = '600 10.5px system-ui, -apple-system, sans-serif';
        ctx.fillStyle = TACTILE_PALETTE.inkSecondary;
        drawTrackedText(ctx, 'MISSES', bx + 16, by + 46, 1.2);
        ctx.font = '700 12.5px system-ui, -apple-system, sans-serif';
        ctx.fillStyle = misses.length ? '#C45547' : TACTILE_PALETTE.inkMuted;
        ctx.fillText(misses.length ? misses.join('  ') : '—', bx + 84, by + 46);
    }

    private drawKeyboard(
        ctx: CanvasRenderingContext2D,
        x: number,
        y: number,
        w: number,
        h: number,
        isCustomEntry: boolean,
    ): void {
        const gap = w < 420 ? 3.5 : 5;
        const rowCount = QWERTY_ROWS.length;
        const keyH = Math.min(38, Math.max(24, (h - gap * (rowCount - 1)) / rowCount));
        const maxCols = 10;
        const baseKeyW = Math.min(44, (w - gap * (maxCols - 1)) / maxCols);
        const totalKbH = keyH * rowCount + gap * (rowCount - 1);
        const startY = y + Math.max(0, (h - totalKbH) * 0.5);

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        for (let r = 0; r < rowCount; r++) {
            const row = QWERTY_ROWS[r];
            const includeBack = isCustomEntry && r === 2;
            const colUnits = includeBack ? row.length + 1.55 : row.length;
            const rowW = colUnits * baseKeyW + (row.length - (includeBack ? 0 : 1)) * gap;
            let cursorX = x + (w - rowW) * 0.5;
            const ky = startY + r * (keyH + gap);

            for (const ch of row) {
                const rect: HitRect = { x: cursorX, y: ky, w: baseKeyW, h: keyH };
                this.keyRects.push({ rect, key: ch });

                const guessed = !isCustomEntry && this.guessedLetters.has(ch);
                const isHit = guessed && this.secretWord.includes(ch);
                const isMiss = guessed && !isHit;
                const hovered = this.hoverKey === ch;

                const pressY = isMiss ? rect.y + 1 : hovered ? rect.y - 1 : rect.y;

                if (isHit) {
                    // Teal #4DB5A6 correct guess keycap
                    studioRoundRect(ctx, rect.x, pressY + 2, rect.w, rect.h - 1, 7);
                    ctx.fillStyle = '#3C998B';
                    ctx.fill();
                    studioRoundRect(ctx, rect.x, pressY, rect.w, rect.h - 1, 7);
                    ctx.fillStyle = '#4DB5A6';
                    ctx.fill();
                } else if (isMiss) {
                    // Muted stone #E4DFD4 wrong guess keycap
                    studioRoundRect(ctx, rect.x, pressY, rect.w, rect.h - 1, 7);
                    ctx.fillStyle = '#E4DFD4';
                    ctx.fill();
                } else {
                    // Tactile light matte white keycap (#FFFFFF, #DDD6C8 lip)
                    studioRoundRect(ctx, rect.x, pressY + 3, rect.w, rect.h - 1, 7);
                    ctx.fillStyle = 'rgba(42, 54, 62, 0.05)';
                    ctx.fill();
                    studioRoundRect(ctx, rect.x, pressY + 2, rect.w, rect.h - 1, 7);
                    ctx.fillStyle = hovered ? '#D1C9BA' : '#DDD6C8';
                    ctx.fill();
                    studioRoundRect(ctx, rect.x, pressY, rect.w, rect.h - 1, 7);
                    ctx.fillStyle = hovered ? '#FCFBF8' : '#FFFFFF';
                    ctx.fill();
                }

                ctx.font = `${isHit ? 700 : 600} ${baseKeyW < 30 ? 11.5 : 13}px system-ui, -apple-system, sans-serif`;
                ctx.fillStyle = isMiss
                    ? '#8A949A'
                    : isHit
                      ? '#FFFFFF'
                      : TACTILE_PALETTE.inkPrimary;
                ctx.fillText(ch, rect.x + rect.w * 0.5, pressY + (rect.h - 1) * 0.5 + 0.5);

                cursorX += baseKeyW + gap;
            }

            if (includeBack) {
                const bw = baseKeyW * 1.55;
                const rect: HitRect = { x: cursorX, y: ky, w: bw, h: keyH };
                this.keyRects.push({ rect, key: 'BACK' });
                const hovered = this.hoverKey === 'BACK';
                const pressY = hovered ? rect.y - 1 : rect.y;

                studioRoundRect(ctx, rect.x, pressY + 3, rect.w, rect.h - 1, 7);
                ctx.fillStyle = 'rgba(42, 54, 62, 0.05)';
                ctx.fill();
                studioRoundRect(ctx, rect.x, pressY + 2, rect.w, rect.h - 1, 7);
                ctx.fillStyle = hovered ? '#CFC7B7' : '#DDD6C8';
                ctx.fill();
                studioRoundRect(ctx, rect.x, pressY, rect.w, rect.h - 1, 7);
                ctx.fillStyle = hovered ? '#EDE9DF' : '#F3EFE6';
                ctx.fill();

                ctx.font = '600 13px system-ui, -apple-system, sans-serif';
                ctx.fillStyle = TACTILE_PALETTE.inkPrimary;
                ctx.fillText('⌫', rect.x + rect.w * 0.5, pressY + (rect.h - 1) * 0.5 + 0.5);
            }
        }
    }
}
