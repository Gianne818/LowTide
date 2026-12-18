import { animate } from 'motion';
import { CLOAK_PALETTES, type CloakId, type HairId } from '../assets/palettes/cosmetics';
import type { AudioEngine } from '../environment/AudioEngine';
import {
    CONSOLE_GAMES,
    createEmptyMinigameRecord,
    type ConsoleGameId,
    type LocalMinigameRecord,
} from '../minigames/consoleGames';
import type {
    LanternDropGame,
    LanternDropState,
    LanternDropStats,
} from '../minigames/LanternDropGame';
import type {
    SandSketchGame,
    SandSketchPeer,
    SandSketchSnapshot,
} from '../minigames/SandSketchGame';
import type {
    TideRunnerGame,
    TideRunnerMilestone,
    TideRunnerState,
    TideRunnerStats,
} from '../minigames/TideRunnerGame';
import {
    fetchFriendsMinigameLeaderboard,
    submitMinigameScore,
    type MinigameLeaderboardEntry,
} from '../net/supabaseClient';
import { CONSOLE_ICONS, getTimeIconSvg } from './consoleIcons';

export interface PocketConsoleCallbacks {
    readonly onClose: () => void;
    readonly getAppearance: () => { cloakId: CloakId; hairId: HairId };
    readonly getSessionUser: () => { userId: string | null; displayName: string };
    readonly getGameRecord: (gameId: ConsoleGameId) => LocalMinigameRecord;
    readonly onGameRecordUpdated: (gameId: ConsoleGameId, record: LocalMinigameRecord) => void;
    readonly getOnlinePeers?: () => readonly SandSketchPeer[];
    readonly sendMinigameMsg?: (
        toUserId: string,
        gameId: ConsoleGameId,
        payload: Record<string, unknown>,
    ) => void;
    readonly onSandSketchInviteHandled?: () => void;
}

export interface PendingSandSketchInvite {
    readonly fromUserId: string;
    readonly fromName: string;
    readonly sessionId: string;
}

type ConsoleScreen = 'home' | 'play' | 'board';
type BoardSortMode = 'best' | 'recent';

function escapeHtml(text: string): string {
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function getCloakSwatchHex(cloakId: string): string {
    const palette = CLOAK_PALETTES[cloakId as CloakId] ?? CLOAK_PALETTES.terracotta;
    return palette.swatchHex;
}

function formatRelativeTime(iso: string | null): string {
    if (!iso) return '';
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return '';
    const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
    if (diffSec < 60) return 'now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h`;
    return `${Math.floor(diffSec / 86400)}d`;
}

export class PocketConsoleModal {
    private readonly modal: HTMLElement | null;
    private readonly elTitle: HTMLElement | null;
    private readonly screenHome: HTMLElement | null;
    private readonly screenPlay: HTMLElement | null;
    private readonly screenBoard: HTMLElement | null;

    private readonly elGameGrid: HTMLElement | null;
    private readonly btnNavBoard: HTMLButtonElement | null;
    private readonly btnBack: HTMLButtonElement | null;

    // Tide Runner DOM
    private readonly canvas: HTMLCanvasElement | null;
    private readonly viewport: HTMLElement | null;
    private readonly overlayReady: HTMLElement | null;
    private readonly overlayGameOver: HTMLElement | null;
    private readonly hudBar: HTMLElement | null;
    private readonly elScorePill: HTMLElement | null;
    private readonly elScore: HTMLElement | null;
    private readonly elDistance: HTMLElement | null;
    private readonly elSunmotes: HTMLElement | null;
    private readonly elSpeed: HTMLElement | null;
    private readonly elTimeIcon: HTMLElement | null;
    private readonly elBiomeLabel: HTMLElement | null;
    private readonly elReadyStats: HTMLElement | null;
    private readonly elMilestoneToast: HTMLElement | null;
    private readonly elMilestoneIcon: HTMLElement | null;
    private readonly elMilestoneTitle: HTMLElement | null;
    private readonly elOverScore: HTMLElement | null;
    private readonly elOverDistance: HTMLElement | null;
    private readonly elOverSunmotes: HTMLElement | null;
    private readonly elOverBestBadge: HTMLElement | null;
    private readonly elOverSyncNote: HTMLElement | null;

    // Lantern Drop DOM
    private readonly ldViewport: HTMLElement | null;
    private readonly ldCanvas: HTMLCanvasElement | null;
    private readonly ldHud: HTMLElement | null;
    private readonly ldScore: HTMLElement | null;
    private readonly ldNextSwatch: HTMLElement | null;
    private readonly ldNextName: HTMLElement | null;
    private readonly ldComboPill: HTMLElement | null;
    private readonly ldReadyOverlay: HTMLElement | null;
    private readonly ldReadyStats: HTMLElement | null;
    private readonly ldGameOverOverlay: HTMLElement | null;
    private readonly ldOverBestBadge: HTMLElement | null;
    private readonly ldOverScore: HTMLElement | null;
    private readonly ldOverMerges: HTMLElement | null;
    private readonly ldOverTier: HTMLElement | null;
    private readonly ldOverSyncNote: HTMLElement | null;

    // Sand Sketch DOM
    private readonly ssViewport: HTMLElement | null;
    private readonly ssCanvas: HTMLCanvasElement | null;
    private readonly ssRoundBadge: HTMLElement | null;
    private readonly ssWordDisplay: HTMLElement | null;
    private readonly ssTimerWrap: HTMLElement | null;
    private readonly ssTimer: HTMLElement | null;
    private readonly ssScorePill: HTMLElement | null;
    private readonly ssScores: HTMLElement | null;
    private readonly ssGuessFeed: HTMLElement | null;
    private readonly ssPracticeBar: HTMLElement | null;
    private readonly ssPracticeChips: HTMLElement | null;
    private readonly ssLobbyOverlay: HTMLElement | null;
    private readonly ssLobbyNote: HTMLElement | null;
    private readonly ssIncomingBox: HTMLElement | null;
    private readonly ssIncomingText: HTMLElement | null;
    private readonly ssPeerList: HTMLElement | null;
    private readonly ssStateOverlay: HTMLElement | null;
    private readonly ssStateTitle: HTMLElement | null;
    private readonly ssStateSub: HTMLElement | null;
    private readonly ssPromptPicks: HTMLElement | null;
    private readonly ssStateActions: HTMLElement | null;
    private readonly ssDrawTools: HTMLElement | null;
    private readonly ssPaletteEl: HTMLElement | null;
    private readonly ssSizesEl: HTMLElement | null;
    private readonly ssGuessForm: HTMLFormElement | null;
    private readonly ssGuessInput: HTMLInputElement | null;

    // Leaderboard DOM
    private readonly elBoardGames: HTMLElement | null;
    private readonly elBoardList: HTMLElement | null;
    private readonly elBoardStatus: HTMLElement | null;
    private readonly btnBoardRefresh: HTMLButtonElement | null;
    private readonly btnSortBest: HTMLButtonElement | null;
    private readonly btnSortRecent: HTMLButtonElement | null;

    private readonly iconFsExpand: HTMLElement | null;
    private readonly iconFsCompress: HTMLElement | null;

    private readonly audio: AudioEngine;
    private readonly callbacks: PocketConsoleCallbacks;
    private readonly prefersReducedMotion: boolean;

    private game: TideRunnerGame | null = null;
    private gameLoadPromise: Promise<TideRunnerGame | null> | null = null;

    private lanternDropGame: LanternDropGame | null = null;
    private lanternDropLoadPromise: Promise<LanternDropGame | null> | null = null;
    private lanternTierNames: readonly string[] = [
        'Dewdrop',
        'Sunmote',
        'Sea Glass',
        'Star Shell',
        'Spiral Conch',
        'Bell Jelly',
        'Paper Boat',
        'Tide Orb',
        'Starlight Lantern',
        'Moon Lantern',
    ];
    private lanternTierFills: readonly string[] = [
        '#b7f5ef',
        '#ffe285',
        '#7ce3d2',
        '#f7a69c',
        '#e89566',
        '#9bc4ff',
        '#f4ecd8',
        '#4c82a8',
        '#f6c065',
        '#fff4cf',
    ];

    private sandSketchGame: SandSketchGame | null = null;
    private sandSketchLoadPromise: Promise<SandSketchGame | null> | null = null;
    private pendingSandInvite: PendingSandSketchInvite | null = null;

    private disposed = false;
    private screenStack: ConsoleScreen[] = ['home'];
    private activeGameId: ConsoleGameId = 'tide_runner';
    private boardGameId: ConsoleGameId = 'tide_runner';
    private boardSort: BoardSortMode = 'best';

    private open = false;
    private fullscreen = false;
    private loadingBoard = false;
    private lastTimeLabel = '';
    private milestoneHideTimer = 0;
    private scorePopTimer = 0;

    // Swipe gesture tracking (Tide Runner)
    private pointerStartX = 0;
    private pointerStartY = 0;
    private pointerTracking = false;
    private swipeConsumed = false;

    private readonly handleResizeBound = (): void => {
        if (this.open && this.currentScreen() === 'play') {
            this.resizeActiveGame();
        }
    };

    private readonly handleKeyUpBound = (e: KeyboardEvent): void => {
        if (!this.open || this.currentScreen() !== 'play') return;
        if (this.activeGameId === 'lantern_drop') {
            this.lanternDropGame?.handleKeyUp(e.code);
        }
    };

    constructor(audio: AudioEngine, callbacks: PocketConsoleCallbacks) {
        this.audio = audio;
        this.callbacks = callbacks;
        this.prefersReducedMotion =
            window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

        this.modal = document.getElementById('pocket-console-modal');
        this.elTitle = document.getElementById('pocket-console-title');
        this.screenHome = document.getElementById('console-screen-home');
        this.screenPlay = document.getElementById('console-screen-play');
        this.screenBoard = document.getElementById('console-screen-board');

        this.elGameGrid = document.getElementById('console-game-grid');
        this.btnNavBoard = document.getElementById('btn-console-nav-board') as HTMLButtonElement | null;
        this.btnBack = document.getElementById('btn-console-back') as HTMLButtonElement | null;

        // Tide Runner
        this.canvas = document.getElementById('tide-runner-canvas') as HTMLCanvasElement | null;
        this.viewport = document.getElementById('tide-runner-viewport');
        this.overlayReady = document.getElementById('tide-runner-ready-overlay');
        this.overlayGameOver = document.getElementById('tide-runner-gameover-overlay');
        this.hudBar = document.getElementById('tide-runner-hud');
        this.elScorePill = document.getElementById('tide-runner-score-pill');
        this.elScore = document.getElementById('tide-runner-score');
        this.elDistance = document.getElementById('tide-runner-distance');
        this.elSunmotes = document.getElementById('tide-runner-sunmotes');
        this.elSpeed = document.getElementById('tide-runner-speed');
        this.elTimeIcon = document.getElementById('tide-runner-time-icon');
        this.elBiomeLabel = document.getElementById('tide-runner-biome-label');
        this.elReadyStats = document.getElementById('tide-runner-ready-stats');
        this.elMilestoneToast = document.getElementById('tide-runner-milestone-toast');
        this.elMilestoneIcon = document.getElementById('tide-runner-milestone-icon');
        this.elMilestoneTitle = document.getElementById('tide-runner-milestone-title');
        this.elOverScore = document.getElementById('tide-runner-over-score');
        this.elOverDistance = document.getElementById('tide-runner-over-distance');
        this.elOverSunmotes = document.getElementById('tide-runner-over-sunmotes');
        this.elOverBestBadge = document.getElementById('tide-runner-over-best-badge');
        this.elOverSyncNote = document.getElementById('tide-runner-over-sync-note');

        // Lantern Drop
        this.ldViewport = document.getElementById('lantern-drop-viewport');
        this.ldCanvas = document.getElementById('lantern-drop-canvas') as HTMLCanvasElement | null;
        this.ldHud = document.getElementById('lantern-drop-hud');
        this.ldScore = document.getElementById('lantern-drop-score');
        this.ldNextSwatch = document.getElementById('lantern-drop-next-swatch');
        this.ldNextName = document.getElementById('lantern-drop-next-name');
        this.ldComboPill = document.getElementById('lantern-drop-combo-pill');
        this.ldReadyOverlay = document.getElementById('lantern-drop-ready-overlay');
        this.ldReadyStats = document.getElementById('lantern-drop-ready-stats');
        this.ldGameOverOverlay = document.getElementById('lantern-drop-gameover-overlay');
        this.ldOverBestBadge = document.getElementById('lantern-drop-over-best-badge');
        this.ldOverScore = document.getElementById('lantern-drop-over-score');
        this.ldOverMerges = document.getElementById('lantern-drop-over-merges');
        this.ldOverTier = document.getElementById('lantern-drop-over-tier');
        this.ldOverSyncNote = document.getElementById('lantern-drop-over-sync-note');

        // Sand Sketch
        this.ssViewport = document.getElementById('sand-sketch-viewport');
        this.ssCanvas = document.getElementById('sand-sketch-canvas') as HTMLCanvasElement | null;
        this.ssRoundBadge = document.getElementById('sand-sketch-round-badge');
        this.ssWordDisplay = document.getElementById('sand-sketch-word-display');
        this.ssTimerWrap = document.getElementById('sand-sketch-timer-wrap');
        this.ssTimer = document.getElementById('sand-sketch-timer');
        this.ssScorePill = document.getElementById('sand-sketch-score-pill');
        this.ssScores = document.getElementById('sand-sketch-scores');
        this.ssGuessFeed = document.getElementById('sand-sketch-guess-feed');
        this.ssPracticeBar = document.getElementById('sand-sketch-practice-bar');
        this.ssPracticeChips = document.getElementById('sand-sketch-practice-chips');
        this.ssLobbyOverlay = document.getElementById('sand-sketch-lobby-overlay');
        this.ssLobbyNote = document.getElementById('sand-sketch-lobby-note');
        this.ssIncomingBox = document.getElementById('sand-sketch-incoming-box');
        this.ssIncomingText = document.getElementById('sand-sketch-incoming-text');
        this.ssPeerList = document.getElementById('sand-sketch-peer-list');
        this.ssStateOverlay = document.getElementById('sand-sketch-state-overlay');
        this.ssStateTitle = document.getElementById('sand-sketch-state-title');
        this.ssStateSub = document.getElementById('sand-sketch-state-sub');
        this.ssPromptPicks = document.getElementById('sand-sketch-prompt-picks');
        this.ssStateActions = document.getElementById('sand-sketch-state-actions');
        this.ssDrawTools = document.getElementById('sand-sketch-draw-tools');
        this.ssPaletteEl = document.getElementById('sand-sketch-palette');
        this.ssSizesEl = document.getElementById('sand-sketch-sizes');
        this.ssGuessForm = document.getElementById('sand-sketch-guess-form') as HTMLFormElement | null;
        this.ssGuessInput = document.getElementById('sand-sketch-guess-input') as HTMLInputElement | null;

        // Leaderboard
        this.elBoardGames = document.getElementById('console-board-games');
        this.elBoardList = document.getElementById('console-leaderboard-list');
        this.elBoardStatus = document.getElementById('console-leaderboard-status');
        this.btnBoardRefresh = document.getElementById('btn-console-board-refresh') as HTMLButtonElement | null;
        this.btnSortBest = document.getElementById('btn-board-sort-best') as HTMLButtonElement | null;
        this.btnSortRecent = document.getElementById('btn-board-sort-recent') as HTMLButtonElement | null;

        this.iconFsExpand = document.getElementById('icon-fs-expand');
        this.iconFsCompress = document.getElementById('icon-fs-compress');

        this.bindEvents();
        window.addEventListener('keyup', this.handleKeyUpBound);
    }

    public isOpen(): boolean {
        return this.open;
    }

    public setPendingSandSketchInvite(invite: PendingSandSketchInvite | null): void {
        this.pendingSandInvite = invite;
        this.renderSandSketchIncomingInvite();
    }

    public acceptSandSketchInvite(fromUserId: string, fromName: string, sessionId: string): void {
        this.pendingSandInvite = null;
        this.renderSandSketchIncomingInvite();
        this.setOpen(true);
        this.launchGame('sand_sketch');
        void this.ensureSandSketchInitialized().then((game) => {
            if (!game || this.disposed) return;
            game.acceptInvite(fromUserId, fromName, sessionId);
        });
    }

    public handleMinigameMsg(
        fromUserId: string,
        fromName: string,
        gameId: string,
        payload: Record<string, unknown>,
    ): void {
        if (gameId !== 'sand_sketch') return;
        const kind = typeof payload.kind === 'string' ? payload.kind : '';
        if (kind === 'invite' && typeof payload.sessionId === 'string') {
            this.pendingSandInvite = {
                fromUserId,
                fromName,
                sessionId: payload.sessionId,
            };
            this.renderSandSketchIncomingInvite();
            return;
        }
        this.sandSketchGame?.handlePeerMsg(fromUserId, fromName, payload);
    }

    private currentScreen(): ConsoleScreen {
        return this.screenStack[this.screenStack.length - 1] ?? 'home';
    }

    private springReveal(el: HTMLElement | null): void {
        if (!el) return;
        if (this.prefersReducedMotion) {
            animate(el, { opacity: [0, 1] }, { duration: 0.16 });
            return;
        }
        animate(
            el,
            { opacity: [0, 1], transform: ['scale(0.97)', 'scale(1)'] },
            { type: 'spring', bounce: 0, duration: 0.34 },
        );
    }

    public setOpen(nextOpen: boolean): void {
        if (!this.modal) return;
        this.open = nextOpen;
        this.modal.classList.toggle('panel-visible', nextOpen);
        this.modal.classList.toggle('panel-hidden', !nextOpen);

        if (nextOpen) {
            this.screenStack = ['home'];
            this.setFullscreen(false);
            this.renderHomeLibrary();
            this.applyScreenVisibility();
            this.springReveal(this.screenHome);
            window.addEventListener('resize', this.handleResizeBound);
        } else {
            this.setFullscreen(false);
            this.pauseAllGames();
            window.removeEventListener('resize', this.handleResizeBound);
        }
    }

    public setFullscreen(next: boolean): void {
        if (!this.modal) return;
        this.fullscreen = next;
        this.modal.classList.toggle('console-fullscreen', next);
        this.iconFsExpand?.classList.toggle('hidden', next);
        this.iconFsCompress?.classList.toggle('hidden', !next);
        this.modal.querySelectorAll<HTMLElement>('.console-fs-expand').forEach((el) => {
            el.classList.toggle('hidden', next);
        });
        this.modal.querySelectorAll<HTMLElement>('.console-fs-compress').forEach((el) => {
            el.classList.toggle('hidden', !next);
        });

        if (this.open && this.currentScreen() === 'play') {
            requestAnimationFrame(() => {
                this.resizeActiveGame();
                window.setTimeout(() => {
                    if (this.open && this.currentScreen() === 'play') {
                        this.resizeActiveGame();
                    }
                }, 60);
            });
        }
    }

    public handleKeyDown(e: KeyboardEvent): boolean {
        if (!this.open) return false;
        const screen = this.currentScreen();

        // Allow typing naturally in Sand Sketch guess input
        const target = e.target as HTMLElement | null;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
            if (e.key === 'Escape') {
                target.blur();
                return true;
            }
            return false;
        }

        if (e.key === 'Escape') {
            if (screen === 'play' && this.fullscreen) {
                e.preventDefault();
                this.setFullscreen(false);
                return true;
            }
            if (this.screenStack.length > 1) {
                e.preventDefault();
                this.popScreen();
                return true;
            }
            return false;
        }

        if (screen !== 'play') {
            return true;
        }

        if (this.activeGameId === 'tide_runner' && this.game) {
            const code = e.code;
            if (code === 'ArrowLeft' || code === 'KeyA') {
                e.preventDefault();
                this.game.moveLeft();
                return true;
            }
            if (code === 'ArrowRight' || code === 'KeyD') {
                e.preventDefault();
                this.game.moveRight();
                return true;
            }
            if (code === 'ArrowUp' || code === 'KeyW' || code === 'Space') {
                e.preventDefault();
                this.game.jump();
                return true;
            }
            if (code === 'ArrowDown' || code === 'KeyS') {
                e.preventDefault();
                this.game.slide();
                return true;
            }
            if (code === 'Enter' && this.game.getState() !== 'playing') {
                e.preventDefault();
                this.game.startRun();
                return true;
            }
            return true;
        }

        if (this.activeGameId === 'lantern_drop' && this.lanternDropGame) {
            if (this.lanternDropGame.handleKeyDown(e.code)) {
                e.preventDefault();
            }
            return true;
        }

        return true;
    }

    public dispose(): void {
        this.disposed = true;
        window.removeEventListener('resize', this.handleResizeBound);
        window.removeEventListener('keyup', this.handleKeyUpBound);
        window.clearTimeout(this.milestoneHideTimer);
        window.clearTimeout(this.scorePopTimer);
        this.game?.dispose();
        this.game = null;
        this.gameLoadPromise = null;
        this.lanternDropGame?.dispose();
        this.lanternDropGame = null;
        this.lanternDropLoadPromise = null;
        this.sandSketchGame?.dispose();
        this.sandSketchGame = null;
        this.sandSketchLoadPromise = null;
    }

    private pauseAllGames(): void {
        this.game?.setActive(false);
        this.lanternDropGame?.setActive(false);
        this.sandSketchGame?.setActive(false);
    }

    private resizeActiveGame(): void {
        if (this.activeGameId === 'tide_runner') this.game?.resize();
        else if (this.activeGameId === 'lantern_drop') this.lanternDropGame?.resize();
        else if (this.activeGameId === 'sand_sketch') this.sandSketchGame?.resize();
    }

    private activateActiveGame(): void {
        this.pauseAllGames();
        if (this.activeGameId === 'tide_runner') {
            this.game?.setActive(true);
            this.game?.resize();
        } else if (this.activeGameId === 'lantern_drop') {
            this.lanternDropGame?.setActive(true);
            this.lanternDropGame?.resize();
        } else if (this.activeGameId === 'sand_sketch') {
            this.sandSketchGame?.setActive(true);
            this.sandSketchGame?.resize();
            this.renderSandSketchPeers();
            this.renderSandSketchIncomingInvite();
        }
    }

    private applyPlayViewportVisibility(): void {
        this.viewport?.classList.toggle('hidden', this.activeGameId !== 'tide_runner');
        this.ldViewport?.classList.toggle('hidden', this.activeGameId !== 'lantern_drop');
        this.ssViewport?.classList.toggle('hidden', this.activeGameId !== 'sand_sketch');
    }

    private launchGame(gameId: ConsoleGameId): void {
        this.activeGameId = gameId;
        this.boardGameId = gameId;
        this.pauseAllGames();
        this.applyPlayViewportVisibility();
        this.syncBestDisplays();

        this.pushScreen('play');
        this.setFullscreen(true);

        if (gameId === 'tide_runner') {
            void this.ensureGameInitialized().then((game) => {
                if (!game || this.disposed) return;
                const { cloakId, hairId } = this.callbacks.getAppearance();
                game.setAppearance(cloakId, hairId);
                if (!this.open || this.currentScreen() !== 'play' || this.activeGameId !== 'tide_runner') {
                    game.setActive(false);
                    return;
                }
                requestAnimationFrame(() => {
                    if (this.disposed) return;
                    game.resize();
                    game.setActive(this.open && this.currentScreen() === 'play' && this.activeGameId === 'tide_runner');
                });
            });
            return;
        }

        if (gameId === 'lantern_drop') {
            void this.ensureLanternDropInitialized().then((game) => {
                if (!game || this.disposed) return;
                if (!this.open || this.currentScreen() !== 'play' || this.activeGameId !== 'lantern_drop') {
                    game.setActive(false);
                    return;
                }
                requestAnimationFrame(() => {
                    if (this.disposed) return;
                    game.resize();
                    game.setActive(this.open && this.currentScreen() === 'play' && this.activeGameId === 'lantern_drop');
                });
            });
            return;
        }

        if (gameId === 'sand_sketch') {
            this.renderSandSketchPeers();
            this.renderSandSketchIncomingInvite();
            void this.ensureSandSketchInitialized().then((game) => {
                if (!game || this.disposed) return;
                if (!this.open || this.currentScreen() !== 'play' || this.activeGameId !== 'sand_sketch') {
                    game.setActive(false);
                    return;
                }
                requestAnimationFrame(() => {
                    if (this.disposed) return;
                    game.resize();
                    game.setActive(true);
                });
            });
        }
    }

    private openLeaderboard(gameId?: ConsoleGameId): void {
        if (gameId) this.boardGameId = gameId;
        this.setFullscreen(false);
        this.pushScreen('board');
        this.springReveal(this.screenBoard);
        this.renderBoardGamePills();
        void this.refreshLeaderboard();
    }

    private pushScreen(next: ConsoleScreen): void {
        if (this.currentScreen() !== next) {
            this.screenStack.push(next);
        }
        this.applyScreenVisibility();
    }

    private popScreen(): void {
        if (this.screenStack.length > 1) {
            this.screenStack.pop();
        }
        const top = this.currentScreen();
        if (top !== 'play') {
            this.setFullscreen(false);
            this.pauseAllGames();
        }
        if (top === 'home') {
            this.renderHomeLibrary();
        }
        this.applyScreenVisibility();
        if (top === 'home') this.springReveal(this.screenHome);
        if (top === 'play') {
            this.setFullscreen(true);
            this.applyPlayViewportVisibility();
            requestAnimationFrame(() => this.activateActiveGame());
        }
    }

    private exitToHome(): void {
        if (this.activeGameId === 'sand_sketch') {
            this.sandSketchGame?.leaveMatch(true);
        }
        this.screenStack = ['home'];
        this.setFullscreen(false);
        this.pauseAllGames();
        this.renderHomeLibrary();
        this.applyScreenVisibility();
        this.springReveal(this.screenHome);
    }

    private applyScreenVisibility(): void {
        const screen = this.currentScreen();
        const isHome = screen === 'home';
        const isPlay = screen === 'play';
        const isBoard = screen === 'board';

        this.screenHome?.classList.toggle('hidden', !isHome);
        this.screenPlay?.classList.toggle('hidden', !isPlay);
        this.screenBoard?.classList.toggle('hidden', !isBoard);

        this.btnNavBoard?.classList.toggle('hidden', isBoard);
        this.btnBack?.classList.toggle('hidden', isHome);

        if (this.elTitle) {
            this.elTitle.textContent = isBoard ? 'Leaderboards' : 'Pocket Console';
        }

        if (!isPlay) {
            this.pauseAllGames();
        }
    }

    private renderHomeLibrary(): void {
        if (!this.elGameGrid) return;
        this.elGameGrid.innerHTML = CONSOLE_GAMES.map((g) => {
            const rec = this.callbacks.getGameRecord(g.id);
            const bestText = rec.bestScore > 0 ? rec.bestScore.toLocaleString() : '—';
            const recentText = rec.recentScore > 0 ? rec.recentScore.toLocaleString() : '—';
            const iconSvg = CONSOLE_ICONS[g.iconKey] ?? CONSOLE_ICONS.wave;
            const mpBadge = g.multiplayer
                ? `<span class="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded-full bg-[#89b8ff]/18 border border-[#89b8ff]/30 text-[10px] font-medium text-[#cfe2ff] align-middle">2P</span>`
                : '';
            return `
                <div class="rounded-2xl p-4 border border-white/10 bg-white/[0.05] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition hover:bg-white/[0.075]">
                    <div class="flex items-center justify-between gap-3">
                        <div class="flex items-center gap-3.5 min-w-0">
                            <div class="w-11 h-11 rounded-2xl bg-white/[0.09] border border-white/10 flex items-center justify-center shrink-0" style="color:${g.accentHex}">
                                <span class="w-5 h-5 block">${iconSvg}</span>
                            </div>
                            <div class="min-w-0">
                                <h3 class="serif-title text-[22px] font-medium text-[#f5f5f7] leading-none tracking-[-0.02em] truncate">
                                    ${escapeHtml(g.title)}${mpBadge}
                                </h3>
                                <div class="flex items-center gap-3 mt-2 text-[12px] tabular-nums leading-none">
                                    <span class="inline-flex items-center gap-1.5 text-white/85" title="Best Score">
                                        <span class="w-3.5 h-3.5 block opacity-75">${CONSOLE_ICONS.trophy}</span>
                                        <span class="font-medium">${bestText}</span>
                                    </span>
                                    <span class="inline-flex items-center gap-1.5 text-white/50" title="Most Recent Run">
                                        <span class="w-3.5 h-3.5 block opacity-70">${CONSOLE_ICONS.clock}</span>
                                        <span>${recentText}</span>
                                    </span>
                                </div>
                            </div>
                        </div>
                        <div class="flex items-center gap-2 shrink-0">
                            <button type="button" data-board-game="${g.id}" aria-label="Leaderboard" title="Leaderboard"
                                class="console-icon-btn w-10 h-10">
                                <span class="w-[17px] h-[17px] block">${CONSOLE_ICONS.trophy}</span>
                            </button>
                            <button type="button" data-launch-game="${g.id}" aria-label="Play ${escapeHtml(g.title)}" title="Play ${escapeHtml(g.title)}"
                                class="console-primary-pill w-10 h-10 flex items-center justify-center cursor-pointer">
                                <span class="w-[17px] h-[17px] block">${CONSOLE_ICONS.play}</span>
                            </button>
                        </div>
                    </div>
                </div>
            `;
        }).join('');

        this.elGameGrid.querySelectorAll<HTMLButtonElement>('[data-launch-game]').forEach((btn) => {
            btn.addEventListener('click', () => {
                navigator.vibrate?.(6);
                this.audio.init();
                const id = btn.dataset.launchGame as ConsoleGameId;
                this.launchGame(id);
            });
        });
        this.elGameGrid.querySelectorAll<HTMLButtonElement>('[data-board-game]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const id = btn.dataset.boardGame as ConsoleGameId;
                this.openLeaderboard(id);
            });
        });
    }

    private renderBoardGamePills(): void {
        if (!this.elBoardGames) return;
        this.elBoardGames.innerHTML = CONSOLE_GAMES.map((g) => {
            const active = g.id === this.boardGameId;
            const iconSvg = CONSOLE_ICONS[g.iconKey] ?? CONSOLE_ICONS.wave;
            return `
                <button type="button" data-select-board-game="${g.id}"
                    class="console-tab-btn ${active ? 'is-active' : ''} h-9 px-3.5 rounded-full text-[12px] font-medium shrink-0 inline-flex items-center gap-1.5 leading-none cursor-pointer">
                    <span class="w-3.5 h-3.5 block opacity-80">${iconSvg}</span>
                    <span>${escapeHtml(g.title)}</span>
                </button>
            `;
        }).join('');

        this.elBoardGames.querySelectorAll<HTMLButtonElement>('[data-select-board-game]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const id = btn.dataset.selectBoardGame as ConsoleGameId;
                if (id !== this.boardGameId) {
                    this.boardGameId = id;
                    this.renderBoardGamePills();
                    void this.refreshLeaderboard();
                }
            });
        });
    }

    private ensureGameInitialized(): Promise<TideRunnerGame | null> {
        if (this.game) return Promise.resolve(this.game);
        if (!this.canvas || this.disposed) return Promise.resolve(null);
        if (this.gameLoadPromise) return this.gameLoadPromise;

        this.gameLoadPromise = import('../minigames/TideRunnerGame')
            .then(({ TideRunnerGame: GameCtor }) => {
                if (this.disposed || !this.canvas) return null;
                if (!this.game) {
                    const { cloakId, hairId } = this.callbacks.getAppearance();
                    this.game = new GameCtor(
                        this.canvas,
                        this.audio,
                        {
                            onStats: (stats) => this.renderStats(stats),
                            onStateChange: (state) => this.renderState(state),
                            onGameOver: (result) => void this.handleGameOver(result),
                            onMilestone: (m) => this.showMilestoneToast(m),
                            onPickup: (kind) => this.pulseScorePill(kind),
                        },
                        cloakId,
                        hairId,
                    );
                }
                return this.game;
            })
            .catch(() => {
                this.gameLoadPromise = null;
                return null;
            });
        return this.gameLoadPromise;
    }

    private ensureLanternDropInitialized(): Promise<LanternDropGame | null> {
        if (this.lanternDropGame) return Promise.resolve(this.lanternDropGame);
        if (!this.ldCanvas || this.disposed) return Promise.resolve(null);
        if (this.lanternDropLoadPromise) return this.lanternDropLoadPromise;

        this.lanternDropLoadPromise = import('../minigames/LanternDropGame')
            .then(({ LanternDropGame: GameCtor, LANTERN_TIERS }) => {
                if (this.disposed || !this.ldCanvas) return null;
                this.lanternTierNames = LANTERN_TIERS.map((t) => t.name);
                this.lanternTierFills = LANTERN_TIERS.map((t) => t.fill);
                if (!this.lanternDropGame) {
                    this.lanternDropGame = new GameCtor(this.ldCanvas, this.audio, {
                        onStats: (stats) => this.renderLanternDropStats(stats),
                        onStateChange: (state) => this.renderLanternDropState(state),
                        onGameOver: (stats) => void this.handleLanternDropGameOver(stats),
                    });
                }
                return this.lanternDropGame;
            })
            .catch(() => {
                this.lanternDropLoadPromise = null;
                return null;
            });
        return this.lanternDropLoadPromise;
    }

    private ensureSandSketchInitialized(): Promise<SandSketchGame | null> {
        if (this.sandSketchGame) return Promise.resolve(this.sandSketchGame);
        if (!this.ssCanvas || this.disposed) return Promise.resolve(null);
        if (this.sandSketchLoadPromise) return this.sandSketchLoadPromise;

        this.sandSketchLoadPromise = import('../minigames/SandSketchGame')
            .then(({ SandSketchGame: GameCtor, SAND_PALETTE, SAND_BRUSH_SIZES }) => {
                if (this.disposed || !this.ssCanvas) return null;
                this.buildSandSketchPaletteUi(SAND_PALETTE, SAND_BRUSH_SIZES);
                if (!this.sandSketchGame) {
                    this.sandSketchGame = new GameCtor(this.ssCanvas, this.audio, {
                        getSelfUser: () => this.callbacks.getSessionUser(),
                        sendPeerMsg: (toUserId, payload) => {
                            this.callbacks.sendMinigameMsg?.(toUserId, 'sand_sketch', payload);
                        },
                        onSnapshot: (snap) => this.renderSandSketchSnapshot(snap),
                        onMatchFinish: (score, roundsWon) => {
                            void this.handleSandSketchFinish(score, roundsWon);
                        },
                    });
                }
                return this.sandSketchGame;
            })
            .catch(() => {
                this.sandSketchLoadPromise = null;
                return null;
            });
        return this.sandSketchLoadPromise;
    }

    private buildSandSketchPaletteUi(
        palette: readonly { readonly id: string; readonly label: string; readonly hex: string }[],
        sizes: readonly number[],
    ): void {
        if (this.ssPaletteEl) {
            this.ssPaletteEl.innerHTML = palette
                .map(
                    (c, idx) => `
                    <button type="button" data-ss-color="${c.hex}" title="${escapeHtml(c.label)}" aria-label="${escapeHtml(c.label)}"
                        class="w-6 h-6 rounded-full cursor-pointer transition-transform ${idx === 0 ? 'ring-2 ring-white scale-110' : 'ring-1 ring-white/25 hover:scale-105'}"
                        style="background:${c.hex}"></button>
                `,
                )
                .join('');
            this.ssPaletteEl.querySelectorAll<HTMLButtonElement>('[data-ss-color]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const hex = btn.dataset.ssColor;
                    if (hex) this.sandSketchGame?.setColor(hex);
                });
            });
        }
        if (this.ssSizesEl) {
            this.ssSizesEl.innerHTML = sizes
                .map((sz, idx) => {
                    const dotPx = idx === 0 ? 5 : idx === 1 ? 8 : 12;
                    return `
                        <button type="button" data-ss-size="${sz}" title="Brush ${idx + 1}" aria-label="Brush size ${idx + 1}"
                            class="w-7 h-7 rounded-full flex items-center justify-center cursor-pointer ${idx === 1 ? 'bg-white/20' : 'hover:bg-white/10'}">
                            <span class="rounded-full bg-[#f5f5f7] block" style="width:${dotPx}px;height:${dotPx}px"></span>
                        </button>
                    `;
                })
                .join('');
            this.ssSizesEl.querySelectorAll<HTMLButtonElement>('[data-ss-size]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const sz = Number(btn.dataset.ssSize);
                    if (Number.isFinite(sz)) this.sandSketchGame?.setBrushSize(sz);
                });
            });
        }
    }

    private bindEvents(): void {
        document.getElementById('btn-close-pocket-console')?.addEventListener('click', () => {
            this.callbacks.onClose();
        });
        this.btnNavBoard?.addEventListener('click', () => {
            this.openLeaderboard(this.activeGameId);
        });
        this.btnBack?.addEventListener('click', () => {
            this.popScreen();
        });

        // Tide Runner controls
        document.getElementById('btn-tide-runner-start')?.addEventListener('click', () => {
            navigator.vibrate?.(6);
            this.audio.init();
            void this.ensureGameInitialized().then((game) => {
                if (!game || this.disposed || !this.open || this.currentScreen() !== 'play') return;
                game.startRun();
            });
        });
        document.getElementById('btn-tide-runner-retry')?.addEventListener('click', () => {
            navigator.vibrate?.(6);
            this.audio.init();
            this.game?.startRun();
        });
        document.getElementById('btn-tide-runner-ready-board')?.addEventListener('click', () => {
            this.openLeaderboard('tide_runner');
        });
        document.getElementById('btn-tide-runner-view-board')?.addEventListener('click', () => {
            this.openLeaderboard('tide_runner');
        });
        document.getElementById('btn-tide-runner-fullscreen')?.addEventListener('click', () => {
            this.setFullscreen(!this.fullscreen);
        });
        document.getElementById('btn-tide-runner-exit-game')?.addEventListener('click', () => {
            this.exitToHome();
        });

        // Lantern Drop controls
        document.getElementById('btn-lantern-drop-start')?.addEventListener('click', () => {
            navigator.vibrate?.(6);
            this.audio.init();
            void this.ensureLanternDropInitialized().then((game) => {
                if (!game || this.disposed || !this.open || this.currentScreen() !== 'play') return;
                game.startRun();
            });
        });
        document.getElementById('btn-lantern-drop-retry')?.addEventListener('click', () => {
            navigator.vibrate?.(6);
            this.audio.init();
            this.lanternDropGame?.startRun();
        });
        document.getElementById('btn-lantern-drop-restart')?.addEventListener('click', () => {
            navigator.vibrate?.(6);
            this.audio.init();
            this.lanternDropGame?.startRun();
        });
        document.getElementById('btn-lantern-drop-ready-board')?.addEventListener('click', () => {
            this.openLeaderboard('lantern_drop');
        });
        document.getElementById('btn-lantern-drop-view-board')?.addEventListener('click', () => {
            this.openLeaderboard('lantern_drop');
        });
        document.getElementById('btn-lantern-drop-fullscreen')?.addEventListener('click', () => {
            this.setFullscreen(!this.fullscreen);
        });
        document.getElementById('btn-lantern-drop-exit-game')?.addEventListener('click', () => {
            this.exitToHome();
        });

        // Sand Sketch controls
        document.getElementById('btn-sand-sketch-fullscreen')?.addEventListener('click', () => {
            this.setFullscreen(!this.fullscreen);
        });
        document.getElementById('btn-sand-sketch-exit-game')?.addEventListener('click', () => {
            this.exitToHome();
        });
        document.getElementById('btn-sand-sketch-practice')?.addEventListener('click', () => {
            navigator.vibrate?.(6);
            this.audio.init();
            void this.ensureSandSketchInitialized().then((game) => {
                if (!game || this.disposed) return;
                game.startPractice();
            });
        });
        document.getElementById('btn-sand-sketch-refresh-peers')?.addEventListener('click', () => {
            this.renderSandSketchPeers();
        });
        document.getElementById('btn-sand-sketch-accept-inv')?.addEventListener('click', () => {
            const inv = this.pendingSandInvite;
            if (!inv) return;
            this.pendingSandInvite = null;
            this.renderSandSketchIncomingInvite();
            this.callbacks.onSandSketchInviteHandled?.();
            void this.ensureSandSketchInitialized().then((game) => {
                game?.acceptInvite(inv.fromUserId, inv.fromName, inv.sessionId);
            });
        });
        document.getElementById('btn-sand-sketch-decline-inv')?.addEventListener('click', () => {
            const inv = this.pendingSandInvite;
            if (!inv) return;
            this.pendingSandInvite = null;
            this.renderSandSketchIncomingInvite();
            this.callbacks.onSandSketchInviteHandled?.();
            this.callbacks.sendMinigameMsg?.(inv.fromUserId, 'sand_sketch', {
                kind: 'invite_decline',
                sessionId: inv.sessionId,
            });
        });
        document.getElementById('btn-sand-sketch-undo')?.addEventListener('click', () => {
            this.sandSketchGame?.undoStroke();
        });
        document.getElementById('btn-sand-sketch-clear')?.addEventListener('click', () => {
            this.sandSketchGame?.clearCanvas();
        });
        document.getElementById('btn-sand-sketch-reroll')?.addEventListener('click', () => {
            this.sandSketchGame?.rerollPracticePrompts();
        });
        this.ssGuessForm?.addEventListener('submit', (e) => {
            e.preventDefault();
            if (!this.ssGuessInput) return;
            const val = this.ssGuessInput.value.trim();
            if (!val) return;
            this.ssGuessInput.value = '';
            this.sandSketchGame?.submitGuess(val);
        });

        // Leaderboard controls
        this.btnBoardRefresh?.addEventListener('click', () => {
            void this.refreshLeaderboard();
        });
        this.btnSortBest?.addEventListener('click', () => {
            if (this.boardSort !== 'best') {
                this.boardSort = 'best';
                this.btnSortBest?.classList.add('is-active');
                this.btnSortRecent?.classList.remove('is-active');
                void this.refreshLeaderboard();
            }
        });
        this.btnSortRecent?.addEventListener('click', () => {
            if (this.boardSort !== 'recent') {
                this.boardSort = 'recent';
                this.btnSortRecent?.classList.add('is-active');
                this.btnSortBest?.classList.remove('is-active');
                void this.refreshLeaderboard();
            }
        });

        // Continuous swipe recognition directly on Tide Runner's 3D viewport
        if (this.viewport) {
            this.viewport.addEventListener('pointerdown', (e) => {
                if ((e.target as HTMLElement | null)?.closest('button')) return;
                this.pointerStartX = e.clientX;
                this.pointerStartY = e.clientY;
                this.pointerTracking = true;
                this.swipeConsumed = false;
            });
            this.viewport.addEventListener('pointermove', (e) => {
                if (!this.pointerTracking || this.swipeConsumed) return;
                const dx = e.clientX - this.pointerStartX;
                const dy = e.clientY - this.pointerStartY;
                const absX = Math.abs(dx);
                const absY = Math.abs(dy);
                if (Math.max(absX, absY) < 20) return;

                this.swipeConsumed = true;
                navigator.vibrate?.(5);
                this.audio.init();
                if (absX > absY) {
                    if (dx < 0) this.game?.moveLeft();
                    else this.game?.moveRight();
                } else {
                    if (dy < 0) this.game?.jump();
                    else this.game?.slide();
                }
            });
            const endSwipe = (): void => {
                this.pointerTracking = false;
                this.swipeConsumed = false;
            };
            this.viewport.addEventListener('pointerup', endSwipe);
            this.viewport.addEventListener('pointercancel', endSwipe);
        }
    }

    // -------------------------------------------------------------------------
    // Lantern Drop UI Sync
    // -------------------------------------------------------------------------

    private renderLanternDropStats(stats: LanternDropStats): void {
        if (this.ldScore) this.ldScore.textContent = stats.score.toLocaleString();
        const fill = this.lanternTierFills[stats.nextTier] ?? '#ffe285';
        const name = this.lanternTierNames[stats.nextTier] ?? 'Sunmote';
        if (this.ldNextSwatch) this.ldNextSwatch.style.background = fill;
        if (this.ldNextName) this.ldNextName.textContent = name;
        if (this.ldComboPill) {
            const showCombo = stats.combo > 1;
            this.ldComboPill.classList.toggle('hidden', !showCombo);
            this.ldComboPill.classList.toggle('inline-flex', showCombo);
            if (showCombo) this.ldComboPill.textContent = `${stats.combo}×`;
        }
    }

    private renderLanternDropState(state: LanternDropState): void {
        this.ldReadyOverlay?.classList.toggle('hidden', state !== 'ready');
        this.ldGameOverOverlay?.classList.toggle('hidden', state !== 'gameover');
        this.ldHud?.classList.toggle('hidden', state === 'ready');
        this.ldHud?.classList.toggle('flex', state !== 'ready');
        if (state === 'gameover') {
            this.springReveal(this.ldGameOverOverlay);
        }
    }

    private async handleLanternDropGameOver(stats: LanternDropStats): Promise<void> {
        const prev = this.callbacks.getGameRecord('lantern_drop');
        const isNewLocalBest = stats.score > prev.bestScore && stats.score > 0;
        const nowIso = new Date().toISOString();
        const updatedRecord: LocalMinigameRecord = {
            bestScore: Math.max(prev.bestScore, stats.score),
            bestDistance:
                stats.score >= prev.bestScore
                    ? Math.max(prev.bestDistance, stats.merges)
                    : prev.bestDistance,
            bestSunmotes:
                stats.score >= prev.bestScore
                    ? Math.max(prev.bestSunmotes, stats.maxTier)
                    : prev.bestSunmotes,
            recentScore: stats.score,
            recentDistance: stats.merges,
            recentSunmotes: stats.maxTier,
            recentPlayedAt: nowIso,
        };
        this.callbacks.onGameRecordUpdated('lantern_drop', updatedRecord);
        if (isNewLocalBest) {
            this.audio.playMilestoneCue();
        }
        this.syncBestDisplays();

        if (this.ldOverScore) this.ldOverScore.textContent = stats.score.toLocaleString();
        if (this.ldOverMerges) this.ldOverMerges.textContent = String(stats.merges);
        if (this.ldOverTier) {
            this.ldOverTier.textContent = this.lanternTierNames[stats.maxTier] ?? 'Dewdrop';
        }
        this.ldOverBestBadge?.classList.toggle('hidden', !isNewLocalBest);
        this.ldOverBestBadge?.classList.toggle('inline-flex', isNewLocalBest);

        const { userId } = this.callbacks.getSessionUser();
        if (!userId) {
            if (this.ldOverSyncNote) this.ldOverSyncNote.textContent = 'Saved locally';
            return;
        }

        if (this.ldOverSyncNote) this.ldOverSyncNote.textContent = 'Syncing…';
        const res = await submitMinigameScore(
            'lantern_drop',
            stats.score,
            stats.merges,
            stats.maxTier,
        );
        if (res.error) {
            if (this.ldOverSyncNote) this.ldOverSyncNote.textContent = `Saved locally (${res.error})`;
            return;
        }
        if (this.ldOverSyncNote) {
            this.ldOverSyncNote.textContent = res.isNewBest ? 'Record synced' : 'Synced';
        }
    }

    // -------------------------------------------------------------------------
    // Sand Sketch UI Sync
    // -------------------------------------------------------------------------

    private renderSandSketchIncomingInvite(): void {
        if (!this.ssIncomingBox || !this.ssIncomingText) return;
        if (!this.pendingSandInvite) {
            this.ssIncomingBox.classList.add('hidden');
            return;
        }
        this.ssIncomingText.textContent = `${this.pendingSandInvite.fromName} invited you to Sand Sketch`;
        this.ssIncomingBox.classList.remove('hidden');
    }

    private renderSandSketchPeers(): void {
        if (!this.ssPeerList) return;
        const peers = this.callbacks.getOnlinePeers?.() ?? [];
        if (peers.length === 0) {
            this.ssPeerList.innerHTML = `
                <div class="rounded-xl px-3 py-2.5 bg-white/[0.04] border border-white/8 text-[12px] text-white/45 text-center">
                    No other wanderers in your room yet
                </div>
            `;
            return;
        }
        this.ssPeerList.innerHTML = peers
            .map((p) => {
                const swatch = getCloakSwatchHex(p.cloakColor);
                return `
                    <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/[0.06] border border-white/10">
                        <div class="flex items-center gap-2 min-w-0">
                            <span class="w-2.5 h-2.5 rounded-full shrink-0 ring-1 ring-white/25" style="background:${swatch}"></span>
                            <span class="text-[12.5px] font-medium text-[#f5f5f7] truncate">${escapeHtml(p.displayName)}</span>
                        </div>
                        <button type="button" data-invite-peer="${escapeHtml(p.userId)}"
                            class="h-7 px-3 rounded-full bg-[#f5f5f7] text-[#111318] text-[11.5px] font-semibold cursor-pointer shrink-0">
                            Invite
                        </button>
                    </div>
                `;
            })
            .join('');

        this.ssPeerList.querySelectorAll<HTMLButtonElement>('[data-invite-peer]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const uid = btn.dataset.invitePeer;
                const peer = peers.find((p) => p.userId === uid);
                if (!peer) return;
                navigator.vibrate?.(6);
                this.audio.init();
                void this.ensureSandSketchInitialized().then((game) => {
                    game?.invitePeer(peer);
                });
            });
        });
    }

    private renderSandSketchSnapshot(snap: SandSketchSnapshot): void {
        const isLobby = snap.phase === 'lobby';
        const isPractice = snap.phase === 'practice';
        const isStateOverlay =
            snap.phase === 'inviting' ||
            snap.phase === 'picking' ||
            snap.phase === 'round_end' ||
            snap.phase === 'match_end';

        this.ssLobbyOverlay?.classList.toggle('hidden', !isLobby);
        this.ssStateOverlay?.classList.toggle('hidden', !isStateOverlay);
        this.ssPracticeBar?.classList.toggle('hidden', !isPractice);
        this.ssPracticeBar?.classList.toggle('flex', isPractice);

        if (isLobby) {
            this.renderSandSketchPeers();
            this.renderSandSketchIncomingInvite();
            if (this.ssLobbyNote) {
                this.ssLobbyNote.textContent =
                    snap.roundBanner ?? 'Invite someone in your room to draw & guess, or sketch solo.';
            }
        }

        // Top HUD bar
        if (this.ssRoundBadge) {
            this.ssRoundBadge.textContent = isPractice
                ? 'Practice'
                : isLobby
                  ? 'Lobby'
                  : `R${snap.round}/${snap.totalRounds}`;
        }
        if (this.ssWordDisplay) {
            if (isPractice) {
                this.ssWordDisplay.textContent = (snap.activeWord ?? 'Free Sketch').toUpperCase();
            } else if (snap.phase === 'drawing') {
                this.ssWordDisplay.textContent = snap.maskedWord || '_ _ _';
            } else if (snap.revealedWord) {
                this.ssWordDisplay.textContent = snap.revealedWord.toUpperCase();
            } else {
                this.ssWordDisplay.textContent = 'SAND SKETCH';
            }
        }

        const showTimer = snap.phase === 'drawing' || (snap.phase === 'picking' && snap.role === 'drawer');
        this.ssTimerWrap?.classList.toggle('hidden', !showTimer);
        this.ssTimerWrap?.classList.toggle('inline-flex', showTimer);
        if (this.ssTimer && showTimer) {
            this.ssTimer.textContent = `${snap.timeLeftSec}s`;
        }

        const showScores = !isLobby && !isPractice;
        this.ssScorePill?.classList.toggle('hidden', !showScores);
        this.ssScorePill?.classList.toggle('sm:inline-flex', showScores);
        if (this.ssScores && showScores) {
            this.ssScores.textContent = `You ${snap.selfScore} · ${snap.peerName ?? 'Friend'} ${snap.peerScore}`;
        }

        // Practice prompt chips
        if (isPractice && this.ssPracticeChips) {
            this.ssPracticeChips.innerHTML = snap.promptChoices
                .map((w) => {
                    const selected = w === snap.activeWord;
                    return `
                        <button type="button" data-practice-word="${escapeHtml(w)}"
                            class="px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer transition ${selected ? 'bg-[#f5f5f7] text-[#111318]' : 'text-white/75 hover:bg-white/10'}">
                            ${escapeHtml(w)}
                        </button>
                    `;
                })
                .join('');
            this.ssPracticeChips
                .querySelectorAll<HTMLButtonElement>('[data-practice-word]')
                .forEach((btn) => {
                    btn.addEventListener('click', () => {
                        const w = btn.dataset.practiceWord;
                        if (w) this.sandSketchGame?.pickPracticePrompt(w);
                    });
                });
        }

        // Bottom dock: Draw tools vs Guesser input
        const showDrawTools = isPractice || (snap.phase === 'drawing' && snap.role === 'drawer');
        const showGuessForm = snap.phase === 'drawing' && snap.role === 'guesser';
        this.ssDrawTools?.classList.toggle('hidden', !showDrawTools);
        this.ssDrawTools?.classList.toggle('flex', showDrawTools);
        this.ssGuessForm?.classList.toggle('hidden', !showGuessForm);
        this.ssGuessForm?.classList.toggle('flex', showGuessForm);

        // Highlight selected color & brush size
        this.ssPaletteEl?.querySelectorAll<HTMLButtonElement>('[data-ss-color]').forEach((btn) => {
            const active = btn.dataset.ssColor === snap.selectedColor;
            btn.classList.toggle('ring-2', active);
            btn.classList.toggle('ring-white', active);
            btn.classList.toggle('scale-110', active);
            btn.classList.toggle('ring-1', !active);
            btn.classList.toggle('ring-white/25', !active);
        });
        this.ssSizesEl?.querySelectorAll<HTMLButtonElement>('[data-ss-size]').forEach((btn) => {
            const active = Number(btn.dataset.ssSize) === snap.selectedSize;
            btn.classList.toggle('bg-white/20', active);
        });

        // Floating guess feed
        if (this.ssGuessFeed) {
            const recent = snap.guesses.slice(-5);
            this.ssGuessFeed.innerHTML = recent
                .map((g) => {
                    const cls =
                        g.kind === 'correct'
                            ? 'bg-[#2e9e91]/90 text-white'
                            : g.kind === 'close'
                              ? 'bg-[#d99a26]/90 text-[#111318] font-semibold'
                              : 'bg-[#131820]/75 text-[#f5f5f7]';
                    return `
                        <div class="px-2.5 py-1 rounded-lg text-[11.5px] leading-snug backdrop-blur-sm ${cls}">
                            <span class="opacity-70 mr-1">${escapeHtml(g.sender)}:</span>${escapeHtml(g.text)}
                        </div>
                    `;
                })
                .join('');
        }

        // State overlay (Inviting / Picking / Round End / Match End)
        if (isStateOverlay && this.ssStateTitle && this.ssStateSub && this.ssPromptPicks && this.ssStateActions) {
            this.ssPromptPicks.innerHTML = '';
            this.ssPromptPicks.classList.add('hidden');
            this.ssStateActions.innerHTML = '';

            if (snap.phase === 'inviting') {
                this.ssStateTitle.textContent = 'Invite Sent';
                this.ssStateSub.textContent = snap.roundBanner ?? `Waiting for ${snap.peerName ?? 'Friend'}…`;
                this.ssStateActions.innerHTML = `
                    <button type="button" data-ss-action="cancel" class="h-9 px-5 rounded-full bg-white/12 text-[#f5f5f7] text-[12.5px] font-medium cursor-pointer">
                        Cancel
                    </button>
                `;
            } else if (snap.phase === 'picking') {
                if (snap.role === 'drawer') {
                    this.ssStateTitle.textContent = `Round ${snap.round} · Your Turn`;
                    this.ssStateSub.textContent = `Pick a prompt to sketch (${snap.timeLeftSec}s)`;
                    this.ssPromptPicks.classList.remove('hidden');
                    this.ssPromptPicks.innerHTML = snap.promptChoices
                        .map(
                            (w) => `
                            <button type="button" data-ss-pick="${escapeHtml(w)}"
                                class="w-full h-10 rounded-xl bg-white/10 hover:bg-white/18 border border-white/15 text-[13.5px] font-medium text-[#f5f5f7] capitalize cursor-pointer">
                                ${escapeHtml(w)}
                            </button>
                        `,
                        )
                        .join('');
                    this.ssPromptPicks
                        .querySelectorAll<HTMLButtonElement>('[data-ss-pick]')
                        .forEach((btn) => {
                            btn.addEventListener('click', () => {
                                const w = btn.dataset.ssPick;
                                if (w) this.sandSketchGame?.pickWord(w);
                            });
                        });
                } else {
                    this.ssStateTitle.textContent = `Round ${snap.round} · Get Ready`;
                    this.ssStateSub.textContent = snap.roundBanner ?? `${snap.peerName ?? 'Friend'} is picking a word…`;
                }
            } else if (snap.phase === 'round_end') {
                this.ssStateTitle.textContent = (snap.revealedWord ?? '').toUpperCase() || 'Round Over';
                this.ssStateSub.textContent = snap.roundBanner ?? '';
            } else if (snap.phase === 'match_end') {
                this.ssStateTitle.textContent = snap.roundBanner ?? 'Match Complete';
                this.ssStateSub.textContent = `You ${snap.selfScore} · ${snap.peerName ?? 'Friend'} ${snap.peerScore}`;
                this.ssStateActions.innerHTML = `
                    <button type="button" data-ss-action="rematch" class="console-primary-pill h-10 px-5 text-[12.5px] font-semibold cursor-pointer">
                        Play Again
                    </button>
                    <button type="button" data-ss-action="lobby" class="h-10 px-4 rounded-full bg-white/12 text-[#f5f5f7] text-[12.5px] font-medium cursor-pointer">
                        Lobby
                    </button>
                `;
            }

            this.ssStateActions.querySelector<HTMLButtonElement>('[data-ss-action="cancel"]')?.addEventListener('click', () => {
                this.sandSketchGame?.leaveMatch(true);
            });
            this.ssStateActions.querySelector<HTMLButtonElement>('[data-ss-action="rematch"]')?.addEventListener('click', () => {
                this.sandSketchGame?.requestRematch();
            });
            this.ssStateActions.querySelector<HTMLButtonElement>('[data-ss-action="lobby"]')?.addEventListener('click', () => {
                this.sandSketchGame?.leaveMatch(true);
            });
        }
    }

    private async handleSandSketchFinish(score: number, roundsWon: number): Promise<void> {
        const prev = this.callbacks.getGameRecord('sand_sketch');
        const nowIso = new Date().toISOString();
        const updatedRecord: LocalMinigameRecord = {
            bestScore: Math.max(prev.bestScore, score),
            bestDistance: score >= prev.bestScore ? Math.max(prev.bestDistance, roundsWon) : prev.bestDistance,
            bestSunmotes: prev.bestSunmotes,
            recentScore: score,
            recentDistance: roundsWon,
            recentSunmotes: 0,
            recentPlayedAt: nowIso,
        };
        this.callbacks.onGameRecordUpdated('sand_sketch', updatedRecord);

        const { userId } = this.callbacks.getSessionUser();
        if (userId && score > 0) {
            await submitMinigameScore('sand_sketch', score, roundsWon, 0);
        }
    }

    // -------------------------------------------------------------------------
    // Tide Runner UI Sync
    // -------------------------------------------------------------------------

    private pulseScorePill(kind: 'sunmote' | 'starlight'): void {
        if (!this.elScorePill || this.prefersReducedMotion) return;
        this.elScorePill.style.transform = kind === 'starlight' ? 'scale(1.13)' : 'scale(1.06)';
        window.clearTimeout(this.scorePopTimer);
        this.scorePopTimer = window.setTimeout(() => {
            if (this.elScorePill) this.elScorePill.style.transform = 'scale(1)';
        }, 120);
    }

    private showMilestoneToast(m: TideRunnerMilestone): void {
        if (!this.elMilestoneToast || !this.elMilestoneTitle) return;
        if (this.elMilestoneIcon) {
            this.elMilestoneIcon.innerHTML = getTimeIconSvg(m.timeLabel);
        }
        this.elMilestoneTitle.textContent = `${m.km}.0 km · ${m.biomeLabel}`;
        this.elMilestoneToast.classList.remove('opacity-0', 'scale-95');
        this.elMilestoneToast.classList.add('opacity-100', 'scale-100');

        window.clearTimeout(this.milestoneHideTimer);
        this.milestoneHideTimer = window.setTimeout(() => {
            this.elMilestoneToast?.classList.add('opacity-0', 'scale-95');
            this.elMilestoneToast?.classList.remove('opacity-100', 'scale-100');
        }, 2600);
    }

    private buildReadyStatsHtml(gameId: ConsoleGameId): string {
        const rec = this.callbacks.getGameRecord(gameId);
        const bestText = rec.bestScore > 0 ? rec.bestScore.toLocaleString() : '—';
        const recentText = rec.recentScore > 0 ? rec.recentScore.toLocaleString() : '—';
        return `
            <span class="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-white/[0.08] border border-white/10 text-[#f5f5f7] leading-none" title="Best Score">
                <span class="w-3.5 h-3.5 block opacity-80">${CONSOLE_ICONS.trophy}</span>
                <span class="text-[12.5px] font-medium tabular-nums">${bestText}</span>
            </span>
            <span class="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-white/[0.06] border border-white/10 text-white/65 leading-none" title="Most Recent Run">
                <span class="w-3.5 h-3.5 block opacity-75">${CONSOLE_ICONS.clock}</span>
                <span class="text-[12.5px] font-normal tabular-nums">${recentText}</span>
            </span>
        `;
    }

    private syncBestDisplays(): void {
        if (this.elReadyStats) {
            this.elReadyStats.innerHTML = this.buildReadyStatsHtml('tide_runner');
        }
        if (this.ldReadyStats) {
            this.ldReadyStats.innerHTML = this.buildReadyStatsHtml('lantern_drop');
        }
    }

    private renderStats(stats: TideRunnerStats): void {
        if (this.elScore) this.elScore.textContent = stats.score.toLocaleString();
        if (this.elDistance) this.elDistance.textContent = `${stats.distance}m`;
        if (this.elSunmotes) this.elSunmotes.textContent = String(stats.sunmotes);
        if (this.elSpeed) this.elSpeed.textContent = `${stats.speedMultiplier.toFixed(1)}×`;
        if (this.elBiomeLabel) this.elBiomeLabel.textContent = stats.biomeLabel;
        if (this.elTimeIcon && stats.timeLabel !== this.lastTimeLabel) {
            this.lastTimeLabel = stats.timeLabel;
            this.elTimeIcon.innerHTML = getTimeIconSvg(stats.timeLabel);
        }
    }

    private renderState(state: TideRunnerState): void {
        this.overlayReady?.classList.toggle('hidden', state !== 'ready');
        this.overlayGameOver?.classList.toggle('hidden', state !== 'gameover');
        this.hudBar?.classList.toggle('hidden', state === 'ready');
        this.hudBar?.classList.toggle('flex', state !== 'ready');
        if (state === 'gameover') {
            this.springReveal(this.overlayGameOver);
        }
    }

    private async handleGameOver(result: TideRunnerStats): Promise<void> {
        const prev = this.callbacks.getGameRecord('tide_runner');
        const isNewLocalBest = result.score > prev.bestScore && result.score > 0;
        const nowIso = new Date().toISOString();
        const updatedRecord: LocalMinigameRecord = {
            bestScore: Math.max(prev.bestScore, result.score),
            bestDistance:
                result.score >= prev.bestScore
                    ? Math.max(prev.bestDistance, result.distance)
                    : prev.bestDistance,
            bestSunmotes:
                result.score >= prev.bestScore
                    ? Math.max(prev.bestSunmotes, result.sunmotes)
                    : prev.bestSunmotes,
            recentScore: result.score,
            recentDistance: result.distance,
            recentSunmotes: result.sunmotes,
            recentPlayedAt: nowIso,
        };
        this.callbacks.onGameRecordUpdated('tide_runner', updatedRecord);
        if (isNewLocalBest) {
            this.audio.playMilestoneCue();
        }
        this.syncBestDisplays();

        if (this.elOverScore) this.elOverScore.textContent = result.score.toLocaleString();
        if (this.elOverDistance) this.elOverDistance.textContent = `${result.distance}m`;
        if (this.elOverSunmotes) this.elOverSunmotes.textContent = String(result.sunmotes);
        this.elOverBestBadge?.classList.toggle('hidden', !isNewLocalBest);
        this.elOverBestBadge?.classList.toggle('inline-flex', isNewLocalBest);

        const { userId } = this.callbacks.getSessionUser();
        if (!userId) {
            if (this.elOverSyncNote) this.elOverSyncNote.textContent = 'Saved locally';
            return;
        }

        if (this.elOverSyncNote) this.elOverSyncNote.textContent = 'Syncing…';
        const res = await submitMinigameScore(
            'tide_runner',
            result.score,
            result.distance,
            result.sunmotes,
        );
        if (res.error) {
            if (this.elOverSyncNote) this.elOverSyncNote.textContent = `Saved locally (${res.error})`;
            return;
        }
        if (typeof res.highScore === 'number' && res.highScore > updatedRecord.bestScore) {
            this.callbacks.onGameRecordUpdated('tide_runner', {
                ...updatedRecord,
                bestScore: res.highScore,
            });
            this.syncBestDisplays();
        }
        if (this.elOverSyncNote) {
            this.elOverSyncNote.textContent = res.isNewBest ? 'Record synced' : 'Synced';
        }
    }

    // -------------------------------------------------------------------------
    // Friends Leaderboard
    // -------------------------------------------------------------------------

    private async refreshLeaderboard(): Promise<void> {
        if (!this.elBoardList || this.loadingBoard) return;
        const { userId, displayName } = this.callbacks.getSessionUser();
        const localRec = this.callbacks.getGameRecord(this.boardGameId);

        if (!userId) {
            const { cloakId } = this.callbacks.getAppearance();
            if (this.elBoardStatus) {
                this.elBoardStatus.textContent = 'Offline · Sign in to compare with friends';
            }
            this.renderLeaderboardRows([
                {
                    userId: 'local',
                    gameId: this.boardGameId,
                    displayName: displayName || 'You',
                    cloakColor: cloakId,
                    highScore: localRec.bestScore,
                    bestDistance: localRec.bestDistance,
                    bestSunmotes: localRec.bestSunmotes,
                    recentScore: localRec.recentScore,
                    recentDistance: localRec.recentDistance,
                    recentSunmotes: localRec.recentSunmotes,
                    recentPlayedAt: localRec.recentPlayedAt,
                    updatedAt: localRec.recentPlayedAt,
                    isSelf: true,
                },
            ]);
            return;
        }

        this.loadingBoard = true;
        if (this.btnBoardRefresh) this.btnBoardRefresh.disabled = true;
        if (this.elBoardStatus) this.elBoardStatus.textContent = 'Syncing…';

        const { entries, error } = await fetchFriendsMinigameLeaderboard(
            userId,
            this.boardGameId,
            this.boardSort,
        );
        this.loadingBoard = false;
        if (this.btnBoardRefresh) this.btnBoardRefresh.disabled = false;

        if (error) {
            if (this.elBoardStatus) this.elBoardStatus.textContent = error;
            const { cloakId } = this.callbacks.getAppearance();
            this.renderLeaderboardRows([
                {
                    userId,
                    gameId: this.boardGameId,
                    displayName: displayName || 'You',
                    cloakColor: cloakId,
                    highScore: localRec.bestScore,
                    bestDistance: localRec.bestDistance,
                    bestSunmotes: localRec.bestSunmotes,
                    recentScore: localRec.recentScore,
                    recentDistance: localRec.recentDistance,
                    recentSunmotes: localRec.recentSunmotes,
                    recentPlayedAt: localRec.recentPlayedAt,
                    updatedAt: localRec.recentPlayedAt,
                    isSelf: true,
                },
            ]);
            return;
        }

        const selfRow = entries.find((e) => e.isSelf);
        if (selfRow && selfRow.highScore > localRec.bestScore) {
            const merged = createEmptyMinigameRecord();
            Object.assign(merged, localRec, {
                bestScore: Math.max(localRec.bestScore, selfRow.highScore),
                bestDistance: Math.max(localRec.bestDistance, selfRow.bestDistance),
                bestSunmotes: Math.max(localRec.bestSunmotes, selfRow.bestSunmotes),
                recentScore: localRec.recentPlayedAt ? localRec.recentScore : selfRow.recentScore,
                recentDistance: localRec.recentPlayedAt ? localRec.recentDistance : selfRow.recentDistance,
                recentSunmotes: localRec.recentPlayedAt ? localRec.recentSunmotes : selfRow.recentSunmotes,
                recentPlayedAt: localRec.recentPlayedAt ?? selfRow.recentPlayedAt,
            });
            this.callbacks.onGameRecordUpdated(this.boardGameId, merged);
            this.syncBestDisplays();
        }

        if (this.elBoardStatus) {
            this.elBoardStatus.textContent = this.boardSort === 'recent' ? 'Recent runs' : 'Top scores';
        }

        this.renderLeaderboardRows(entries);
    }

    private renderLeaderboardRows(entries: readonly MinigameLeaderboardEntry[]): void {
        if (!this.elBoardList) return;
        if (entries.length === 0) {
            this.elBoardList.innerHTML = `
                <div class="text-center py-8 text-[12.5px] text-white/45">
                    —
                </div>
            `;
            return;
        }

        this.elBoardList.innerHTML = entries
            .map((entry, idx) => {
                const rank = idx + 1;
                const hasScore = entry.highScore > 0;
                const rankClass =
                    rank === 1 && hasScore
                        ? 'text-[#f5f5f7] bg-white/18 border-white/20'
                        : 'text-white/55 bg-white/[0.05] border-white/10';
                const rowHighlight = entry.isSelf
                    ? 'border-white/18 bg-white/[0.08]'
                    : 'border-white/8 bg-white/[0.03]';
                const swatch = getCloakSwatchHex(entry.cloakColor);

                const recentAgo = formatRelativeTime(entry.recentPlayedAt);
                const recentScoreStr =
                    entry.recentScore > 0
                        ? `${entry.recentScore.toLocaleString()}${recentAgo ? ` · ${recentAgo}` : ''}`
                        : '—';

                return `
                    <div class="flex items-center gap-3 px-3 py-2.5 rounded-2xl border ${rowHighlight}">
                        <div class="w-7 h-7 rounded-full border text-[11px] font-medium flex items-center justify-center shrink-0 tabular-nums leading-none ${rankClass}">
                            ${rank}
                        </div>
                        <span class="w-2.5 h-2.5 rounded-full shrink-0 ring-1 ring-white/20" style="background:${swatch}"></span>
                        <div class="min-w-0 flex-1">
                            <div class="flex items-center gap-1.5 min-w-0">
                                <span class="text-[13.5px] font-medium text-[#f5f5f7] leading-tight truncate">${escapeHtml(entry.displayName)}</span>
                                ${entry.isSelf ? '<span class="w-1.5 h-1.5 rounded-full bg-white/75 shrink-0" title="You"></span>' : ''}
                            </div>
                            <div class="flex items-center gap-1 text-[11px] text-white/50 tabular-nums leading-none mt-1" title="Most Recent Run">
                                <span class="w-3 h-3 block opacity-70 shrink-0">${CONSOLE_ICONS.clock}</span>
                                <span class="truncate">${escapeHtml(recentScoreStr)}</span>
                            </div>
                        </div>
                        <div class="flex items-center gap-1.5 shrink-0 tabular-nums leading-none ${hasScore ? 'text-[#f5f5f7]' : 'text-white/30'}" title="Best Score">
                            <span class="w-3.5 h-3.5 block opacity-70 shrink-0">${CONSOLE_ICONS.trophy}</span>
                            <span class="text-[14px] font-semibold">${hasScore ? entry.highScore.toLocaleString() : '—'}</span>
                        </div>
                    </div>
                `;
            })
            .join('');
    }
}
