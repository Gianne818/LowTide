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
    BotDifficulty,
    MultiplayerCanvasGame,
    MultiplayerHudSnapshot,
} from '../minigames/multiplayerTypes';
import type {
    SoloCanvasGame,
    SoloGameOverResult,
    SoloHudSnapshot,
} from '../minigames/soloTypes';
import type {
    PierStackGame,
    PierStackState,
    PierStackStats,
} from '../minigames/PierStackGame';
import type {
    SandSketchGame,
    SandSketchPeer,
    SandSketchSnapshot,
} from '../minigames/SandSketchGame';
import type {
    TideFloodGame,
    TideFloodState,
    TideFloodStats,
} from '../minigames/TideFloodGame';
import type {
    TideRunnerGame,
    TideRunnerMilestone,
    TideRunnerState,
    TideRunnerStats,
} from '../minigames/TideRunnerGame';
import type {
    TideSortGame,
    TideSortState,
    TideSortStats,
} from '../minigames/TideSortGame';
import {
    fetchFriendsMinigameLeaderboard,
    submitMinigameScore,
    type MinigameLeaderboardEntry,
} from '../net/supabaseClient';
import {
    enqueueOfflineScore,
    flushOfflineScores,
    getPendingCount,
    getPendingCountForGame,
    loadCachedLeaderboard,
    saveCachedLeaderboard,
    subscribeQueue,
} from '../net/offlineLeaderboardQueue';
import { formatBytes, offlineManager } from '../net/offlineManager';
import { animatePanelReveal, syncSlidingThumb } from './segMotion';
import { ConsoleGuideOverlay, hasInteractiveGuide } from './ConsoleGuideOverlay';
import { CONSOLE_CARTRIDGE_EMBLEMS, CONSOLE_ICONS, getTimeIconSvg } from './consoleIcons';

export interface PocketConsoleCallbacks {
    readonly onClose: () => void;
    readonly getAppearance: () => { cloakId: CloakId; hairId: HairId };
    readonly getSessionUser: () => { userId: string | null; displayName: string };
    readonly getCachedUserId?: () => string | null;
    readonly getGameRecord: (gameId: ConsoleGameId) => LocalMinigameRecord;
    readonly onGameRecordUpdated: (gameId: ConsoleGameId, record: LocalMinigameRecord) => void;
    readonly getOnlinePeers?: () => readonly SandSketchPeer[];
    readonly sendMinigameMsg?: (
        toUserId: string,
        gameId: ConsoleGameId,
        payload: Record<string, unknown>,
    ) => void;
    readonly onSandSketchInviteHandled?: () => void;
    readonly onPlayStateChange?: (playing: boolean) => void;
    readonly onRequestSignIn?: () => void;
    readonly onToast?: (message: string) => void;
    readonly onScoresUploaded?: (
        count: number,
        updatedHighScores: Partial<Record<ConsoleGameId, number>>,
    ) => void;
}

export interface PendingSandSketchInvite {
    readonly gameId?: ConsoleGameId;
    readonly fromUserId: string;
    readonly fromName: string;
    readonly sessionId: string;
    readonly cloakColor?: string;
}

type ArenaGameId =
    | 'shell_smash'
    | 'tide_flip'
    | 'pearl_four'
    | 'tide_fleet'
    | 'rune_guess'
    | 'drift_dots'
    | 'drift_checkers';

function isArenaGameId(id: ConsoleGameId): id is ArenaGameId {
    return (
        id === 'shell_smash' ||
        id === 'tide_flip' ||
        id === 'pearl_four' ||
        id === 'tide_fleet' ||
        id === 'rune_guess' ||
        id === 'drift_dots' ||
        id === 'drift_checkers'
    );
}

type SoloArcadeGameId = 'tide_slide' | 'drift_break' | 'drift_fit';

function isSoloArcadeGameId(id: ConsoleGameId): id is SoloArcadeGameId {
    return id === 'tide_slide' || id === 'drift_break' || id === 'drift_fit';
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
    private readonly elHomeFilters: HTMLElement | null;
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

    // Pier Stack DOM
    private readonly psViewport: HTMLElement | null;
    private readonly psCanvas: HTMLCanvasElement | null;
    private readonly psHud: HTMLElement | null;
    private readonly psScore: HTMLElement | null;
    private readonly psHeight: HTMLElement | null;
    private readonly psStreakPill: HTMLElement | null;
    private readonly psReadyOverlay: HTMLElement | null;
    private readonly psReadyStats: HTMLElement | null;
    private readonly psGameOverOverlay: HTMLElement | null;
    private readonly psOverBestBadge: HTMLElement | null;
    private readonly psOverScore: HTMLElement | null;
    private readonly psOverHeight: HTMLElement | null;
    private readonly psOverPerfects: HTMLElement | null;
    private readonly psOverSyncNote: HTMLElement | null;

    // Tide Sort DOM
    private readonly tsViewport: HTMLElement | null;
    private readonly tsCanvas: HTMLCanvasElement | null;
    private readonly tsLevel: HTMLElement | null;
    private readonly tsMoves: HTMLElement | null;
    private readonly tsScore: HTMLElement | null;
    private readonly btnTsUndo: HTMLButtonElement | null;
    private readonly tsClearOverlay: HTMLElement | null;
    private readonly tsClearTitle: HTMLElement | null;
    private readonly tsClearSub: HTMLElement | null;
    private readonly tsLevelsOverlay: HTMLElement | null;
    private readonly tsLevelsGrid: HTMLElement | null;

    // Tide Flood DOM
    private readonly tfViewport: HTMLElement | null;
    private readonly tfCanvas: HTMLCanvasElement | null;
    private readonly tfBoard: HTMLElement | null;
    private readonly tfMoves: HTMLElement | null;
    private readonly tfScore: HTMLElement | null;
    private readonly tfSwatches: HTMLElement | null;
    private readonly tfEndOverlay: HTMLElement | null;
    private readonly tfEndKicker: HTMLElement | null;
    private readonly tfEndTitle: HTMLElement | null;
    private readonly tfEndSub: HTMLElement | null;
    private readonly btnTfAction: HTMLButtonElement | null;
    private readonly tfLevelsOverlay: HTMLElement | null;
    private readonly tfLevelsGrid: HTMLElement | null;

    // Shared Solo Arcade DOM (Tide Slide, Drift Break, Drift Fit)
    private readonly soloViewport: HTMLElement | null;
    private readonly soloCanvas: HTMLCanvasElement | null;
    private readonly soloHud: HTMLElement | null;
    private readonly soloScore: HTMLElement | null;
    private readonly soloStatASep: HTMLElement | null;
    private readonly soloStatA: HTMLElement | null;
    private readonly soloStatBSep: HTMLElement | null;
    private readonly soloStatB: HTMLElement | null;
    private readonly btnSoloAction: HTMLButtonElement | null;
    private readonly btnSoloGuide: HTMLButtonElement | null;
    private readonly soloReadyOverlay: HTMLElement | null;
    private readonly soloReadyIcon: HTMLElement | null;
    private readonly soloReadyTitle: HTMLElement | null;
    private readonly soloReadySub: HTMLElement | null;
    private readonly soloReadyStats: HTMLElement | null;
    private readonly soloOverOverlay: HTMLElement | null;
    private readonly soloOverBestBadge: HTMLElement | null;
    private readonly soloOverScore: HTMLElement | null;
    private readonly soloOverALabel: HTMLElement | null;
    private readonly soloOverAVal: HTMLElement | null;
    private readonly soloOverBLabel: HTMLElement | null;
    private readonly soloOverBVal: HTMLElement | null;
    private readonly soloOverSyncNote: HTMLElement | null;

    // Shared 2P Arena DOM
    private readonly mpViewport: HTMLElement | null;
    private readonly mpCanvas: HTMLCanvasElement | null;
    private readonly mpStatus: HTMLElement | null;
    private readonly mpScoreSep: HTMLElement | null;
    private readonly mpScore: HTMLElement | null;
    private readonly btnMpPrimary: HTMLButtonElement | null;
    private readonly btnMpSecondary: HTMLButtonElement | null;
    private readonly mpLobbyOverlay: HTMLElement | null;
    private readonly mpLobbyIcon: HTMLElement | null;
    private readonly mpLobbyTitle: HTMLElement | null;
    private readonly mpLobbyNote: HTMLElement | null;
    private readonly mpIncomingBox: HTMLElement | null;
    private readonly mpIncomingText: HTMLElement | null;
    private readonly mpPeerList: HTMLElement | null;
    private readonly mpStateOverlay: HTMLElement | null;
    private readonly mpStateTitle: HTMLElement | null;
    private readonly mpStateSub: HTMLElement | null;
    private readonly mpStateActions: HTMLElement | null;
    private readonly btnMpGuide: HTMLButtonElement | null;

    // Leaderboard DOM
    private readonly elBoardGames: HTMLElement | null;
    private readonly elBoardActiveIcon: HTMLElement | null;
    private readonly elBoardActiveTitle: HTMLElement | null;
    private readonly elBoardPickerBtn: HTMLButtonElement | null;
    private readonly elBoardPickerIcon: HTMLElement | null;
    private readonly elBoardPickerTitle: HTMLElement | null;
    private readonly elBoardMobileMenu: HTMLElement | null;
    private readonly elBoardList: HTMLElement | null;
    private readonly elBoardStatus: HTMLElement | null;
    private readonly btnBoardPlay: HTMLButtonElement | null;
    private readonly btnBoardRefresh: HTMLButtonElement | null;
    private boardMobileMenuOpen = false;
    private readonly btnSortBest: HTMLButtonElement | null;
    private readonly btnSortRecent: HTMLButtonElement | null;

    // Offline & Queue DOM
    private readonly elOfflineDot: HTMLElement | null;
    private readonly elOfflineSummary: HTMLElement | null;
    private readonly btnHomeUpload: HTMLButtonElement | null;
    private readonly btnDownloadAll: HTMLButtonElement | null;
    private readonly btnClearAll: HTMLButtonElement | null;
    private readonly elOfflineNotice: HTMLElement | null;
    private readonly elBoardPendingBadge: HTMLElement | null;
    private readonly elBoardSyncBanner: HTMLElement | null;
    private readonly elBoardSyncText: HTMLElement | null;
    private readonly btnBoardUpload: HTMLButtonElement | null;

    private readonly iconFsExpand: HTMLElement | null;
    private readonly iconFsCompress: HTMLElement | null;
    private readonly exitConfirmOverlay: HTMLElement | null;
    private readonly exitConfirmSub: HTMLElement | null;

    private readonly audio: AudioEngine;
    private readonly callbacks: PocketConsoleCallbacks;
    private readonly prefersReducedMotion: boolean;
    private readonly guideOverlay: ConsoleGuideOverlay;
    private pendingExitAction: 'home' | 'back' | 'close' | null = null;
    private pausedForExitConfirm = false;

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
        '#7FD9D1',
        '#F8CC5C',
        '#69CAB7',
        '#F29182',
        '#EE995F',
        '#8AB5F0',
        '#FAF7F0',
        '#4A8EB8',
        '#F4B547',
        '#FFF8E2',
    ];

    private sandSketchGame: SandSketchGame | null = null;
    private sandSketchLoadPromise: Promise<SandSketchGame | null> | null = null;
    private pendingSandInvite: PendingSandSketchInvite | null = null;

    private pierStackGame: PierStackGame | null = null;
    private pierStackLoadPromise: Promise<PierStackGame | null> | null = null;

    private tideSortGame: TideSortGame | null = null;
    private tideSortLoadPromise: Promise<TideSortGame | null> | null = null;

    private tideFloodGame: TideFloodGame | null = null;
    private tideFloodLoadPromise: Promise<TideFloodGame | null> | null = null;
    private tideFloodLastState: TideFloodState = 'playing';

    private readonly soloGames = new Map<SoloArcadeGameId, SoloCanvasGame>();
    private readonly soloLoadPromises = new Map<SoloArcadeGameId, Promise<SoloCanvasGame | null>>();
    private activeSoloGameId: SoloArcadeGameId | null = null;

    private readonly mpGames = new Map<ArenaGameId, MultiplayerCanvasGame>();
    private readonly mpLoadPromises = new Map<ArenaGameId, Promise<MultiplayerCanvasGame | null>>();
    private activeArenaGameId: ArenaGameId | null = null;
    private readonly pendingArenaInvites = new Map<ArenaGameId, PendingSandSketchInvite>();
    private botDifficulty: BotDifficulty = 'medium';

    private disposed = false;
    private screenStack: ConsoleScreen[] = ['home'];
    private activeGameId: ConsoleGameId = 'tide_runner';
    private boardGameId: ConsoleGameId = 'tide_runner';
    private boardSort: BoardSortMode = 'best';
    private homeFilter: 'all' | 'solo' | 'multi' | 'saved' = 'all';

    private open = false;
    private lastReportedPlaying = false;
    private fullscreen = false;
    private loadingBoard = false;
    private uploadingScores = false;
    private offlineNoticeTimer = 0;
    private unsubscribeOffline: (() => void) | null = null;
    private unsubscribeQueue: (() => void) | null = null;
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
        } else if (isSoloArcadeGameId(this.activeGameId)) {
            this.soloGames.get(this.activeGameId)?.handleKeyUp?.(e.code);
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
        this.elHomeFilters = document.getElementById('console-home-filters');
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

        // Pier Stack
        this.psViewport = document.getElementById('pier-stack-viewport');
        this.psCanvas = document.getElementById('pier-stack-canvas') as HTMLCanvasElement | null;
        this.psHud = document.getElementById('pier-stack-hud');
        this.psScore = document.getElementById('pier-stack-score');
        this.psHeight = document.getElementById('pier-stack-height');
        this.psStreakPill = document.getElementById('pier-stack-streak-pill');
        this.psReadyOverlay = document.getElementById('pier-stack-ready-overlay');
        this.psReadyStats = document.getElementById('pier-stack-ready-stats');
        this.psGameOverOverlay = document.getElementById('pier-stack-gameover-overlay');
        this.psOverBestBadge = document.getElementById('pier-stack-over-best-badge');
        this.psOverScore = document.getElementById('pier-stack-over-score');
        this.psOverHeight = document.getElementById('pier-stack-over-height');
        this.psOverPerfects = document.getElementById('pier-stack-over-perfects');
        this.psOverSyncNote = document.getElementById('pier-stack-over-sync-note');

        // Tide Sort
        this.tsViewport = document.getElementById('tide-sort-viewport');
        this.tsCanvas = document.getElementById('tide-sort-canvas') as HTMLCanvasElement | null;
        this.tsLevel = document.getElementById('tide-sort-level');
        this.tsMoves = document.getElementById('tide-sort-moves');
        this.tsScore = document.getElementById('tide-sort-score');
        this.btnTsUndo = document.getElementById('btn-tide-sort-undo') as HTMLButtonElement | null;
        this.tsClearOverlay = document.getElementById('tide-sort-clear-overlay');
        this.tsClearTitle = document.getElementById('tide-sort-clear-title');
        this.tsClearSub = document.getElementById('tide-sort-clear-sub');
        this.tsLevelsOverlay = document.getElementById('tide-sort-levels-overlay');
        this.tsLevelsGrid = document.getElementById('tide-sort-levels-grid');

        // Tide Flood
        this.tfViewport = document.getElementById('tide-flood-viewport');
        this.tfCanvas = document.getElementById('tide-flood-canvas') as HTMLCanvasElement | null;
        this.tfBoard = document.getElementById('tide-flood-board');
        this.tfMoves = document.getElementById('tide-flood-moves');
        this.tfScore = document.getElementById('tide-flood-score');
        this.tfSwatches = document.getElementById('tide-flood-swatches');
        this.tfEndOverlay = document.getElementById('tide-flood-end-overlay');
        this.tfEndKicker = document.getElementById('tide-flood-end-kicker');
        this.tfEndTitle = document.getElementById('tide-flood-end-title');
        this.tfEndSub = document.getElementById('tide-flood-end-sub');
        this.btnTfAction = document.getElementById('btn-tide-flood-action') as HTMLButtonElement | null;
        this.tfLevelsOverlay = document.getElementById('tide-flood-levels-overlay');
        this.tfLevelsGrid = document.getElementById('tide-flood-levels-grid');

        // Shared Solo Arcade
        this.soloViewport = document.getElementById('solo-arcade-viewport');
        this.soloCanvas = document.getElementById('solo-arcade-canvas') as HTMLCanvasElement | null;
        this.soloHud = document.getElementById('solo-arcade-hud');
        this.soloScore = document.getElementById('solo-arcade-score');
        this.soloStatASep = document.getElementById('solo-arcade-stat-a-sep');
        this.soloStatA = document.getElementById('solo-arcade-stat-a');
        this.soloStatBSep = document.getElementById('solo-arcade-stat-b-sep');
        this.soloStatB = document.getElementById('solo-arcade-stat-b');
        this.btnSoloAction = document.getElementById('btn-solo-arcade-action') as HTMLButtonElement | null;
        this.btnSoloGuide = document.getElementById('btn-solo-arcade-guide') as HTMLButtonElement | null;
        this.soloReadyOverlay = document.getElementById('solo-arcade-ready-overlay');
        this.soloReadyIcon = document.getElementById('solo-arcade-ready-icon');
        this.soloReadyTitle = document.getElementById('solo-arcade-ready-title');
        this.soloReadySub = document.getElementById('solo-arcade-ready-sub');
        this.soloReadyStats = document.getElementById('solo-arcade-ready-stats');
        this.soloOverOverlay = document.getElementById('solo-arcade-gameover-overlay');
        this.soloOverBestBadge = document.getElementById('solo-arcade-over-best-badge');
        this.soloOverScore = document.getElementById('solo-arcade-over-score');
        this.soloOverALabel = document.getElementById('solo-arcade-over-a-label');
        this.soloOverAVal = document.getElementById('solo-arcade-over-a-val');
        this.soloOverBLabel = document.getElementById('solo-arcade-over-b-label');
        this.soloOverBVal = document.getElementById('solo-arcade-over-b-val');
        this.soloOverSyncNote = document.getElementById('solo-arcade-over-sync-note');

        // Shared 2P Arena
        this.mpViewport = document.getElementById('mp-arena-viewport');
        this.mpCanvas = document.getElementById('mp-arena-canvas') as HTMLCanvasElement | null;
        this.mpStatus = document.getElementById('mp-arena-status');
        this.mpScoreSep = document.getElementById('mp-arena-score-sep');
        this.mpScore = document.getElementById('mp-arena-score');
        this.btnMpPrimary = document.getElementById('btn-mp-arena-primary') as HTMLButtonElement | null;
        this.btnMpSecondary = document.getElementById('btn-mp-arena-secondary') as HTMLButtonElement | null;
        this.mpLobbyOverlay = document.getElementById('mp-arena-lobby-overlay');
        this.mpLobbyIcon = document.getElementById('mp-arena-lobby-icon');
        this.mpLobbyTitle = document.getElementById('mp-arena-lobby-title');
        this.mpLobbyNote = document.getElementById('mp-arena-lobby-note');
        this.mpIncomingBox = document.getElementById('mp-arena-incoming-box');
        this.mpIncomingText = document.getElementById('mp-arena-incoming-text');
        this.mpPeerList = document.getElementById('mp-arena-peer-list');
        this.mpStateOverlay = document.getElementById('mp-arena-state-overlay');
        this.mpStateTitle = document.getElementById('mp-arena-state-title');
        this.mpStateSub = document.getElementById('mp-arena-state-sub');
        this.mpStateActions = document.getElementById('mp-arena-state-actions');
        this.btnMpGuide = document.getElementById('btn-mp-arena-guide') as HTMLButtonElement | null;

        // Leaderboard
        this.elBoardGames = document.getElementById('console-board-games');
        this.elBoardActiveIcon = document.getElementById('console-board-active-icon');
        this.elBoardActiveTitle = document.getElementById('console-board-active-title');
        this.elBoardPickerBtn = document.getElementById('btn-board-mobile-picker') as HTMLButtonElement | null;
        this.elBoardPickerIcon = document.getElementById('console-board-picker-icon');
        this.elBoardPickerTitle = document.getElementById('console-board-picker-title');
        this.elBoardMobileMenu = document.getElementById('console-board-mobile-menu');
        this.elBoardList = document.getElementById('console-leaderboard-list');
        this.elBoardStatus = document.getElementById('console-leaderboard-status');
        this.btnBoardPlay = document.getElementById('btn-console-board-play') as HTMLButtonElement | null;
        this.btnBoardRefresh = document.getElementById('btn-console-board-refresh') as HTMLButtonElement | null;
        this.btnSortBest = document.getElementById('btn-board-sort-best') as HTMLButtonElement | null;
        this.btnSortRecent = document.getElementById('btn-board-sort-recent') as HTMLButtonElement | null;

        // Offline & Queue
        this.elOfflineDot = document.getElementById('console-offline-dot');
        this.elOfflineSummary = document.getElementById('console-offline-summary');
        this.btnHomeUpload = document.getElementById('btn-console-home-upload') as HTMLButtonElement | null;
        this.btnDownloadAll = document.getElementById('btn-console-download-all') as HTMLButtonElement | null;
        this.btnClearAll = document.getElementById('btn-console-clear-all') as HTMLButtonElement | null;
        this.elOfflineNotice = document.getElementById('console-offline-notice');
        this.elBoardPendingBadge = document.getElementById('console-board-pending-badge');
        this.elBoardSyncBanner = document.getElementById('console-board-sync-banner');
        this.elBoardSyncText = document.getElementById('console-board-sync-text');
        this.btnBoardUpload = document.getElementById('btn-console-board-upload') as HTMLButtonElement | null;

        this.iconFsExpand = document.getElementById('icon-fs-expand');
        this.iconFsCompress = document.getElementById('icon-fs-compress');
        this.exitConfirmOverlay = document.getElementById('console-exit-confirm-overlay');
        this.exitConfirmSub = document.getElementById('console-exit-confirm-sub');

        this.guideOverlay = new ConsoleGuideOverlay(audio);
        this.bindEvents();
        this.loadSavedBotDifficulty();
        this.unsubscribeOffline = offlineManager.subscribe(() => {
            if (!this.open || this.disposed) return;
            const screen = this.currentScreen();
            if (screen === 'home') {
                this.renderHomeLibrary();
            } else if (screen === 'board') {
                this.renderOfflineUi();
                this.renderBoardSyncBanner();
            }
            if (screen === 'play' && this.activeGameId === 'sand_sketch') {
                this.renderSandSketchPeers();
            } else if (screen === 'play' && isArenaGameId(this.activeGameId)) {
                this.renderArenaPeers();
            }
        });
        this.unsubscribeQueue = subscribeQueue(() => {
            if (!this.open || this.disposed) return;
            this.renderOfflineUi();
            if (this.currentScreen() === 'board') {
                this.renderBoardSyncBanner();
            }
        });
        window.addEventListener('keyup', this.handleKeyUpBound);
    }

    public notifySyncStateChanged(): void {
        if (this.disposed || !this.open) return;
        this.renderOfflineUi();
        const screen = this.currentScreen();
        if (screen === 'home') {
            this.renderHomeLibrary();
        } else if (screen === 'board') {
            this.renderBoardSyncBanner();
            void this.refreshLeaderboard();
        }
    }

    public isOpen(): boolean {
        return this.open;
    }

    public isPlayingGame(): boolean {
        return this.open && this.currentScreen() === 'play';
    }

    private syncPlayState(): void {
        const playing = this.isPlayingGame();
        if (playing === this.lastReportedPlaying) return;
        this.lastReportedPlaying = playing;
        this.callbacks.onPlayStateChange?.(playing);
    }

    public requestClose(): void {
        this.requestExit('close');
    }

    public setPendingSandSketchInvite(invite: PendingSandSketchInvite | null): void {
        if (!invite) {
            this.pendingSandInvite = null;
            this.pendingArenaInvites.clear();
            this.renderSandSketchIncomingInvite();
            this.renderArenaIncomingInvite();
            return;
        }
        const gid = invite.gameId ?? 'sand_sketch';
        if (isArenaGameId(gid)) {
            this.pendingArenaInvites.set(gid, invite);
            this.renderArenaIncomingInvite();
            return;
        }
        this.pendingSandInvite = invite;
        this.renderSandSketchIncomingInvite();
    }

    public acceptSandSketchInvite(fromUserId: string, fromName: string, sessionId: string): void {
        this.acceptMultiplayerInvite('sand_sketch', fromUserId, fromName, sessionId);
    }

    public acceptMultiplayerInvite(
        gameId: ConsoleGameId,
        fromUserId: string,
        fromName: string,
        sessionId: string,
        peerCloakColor?: string,
    ): void {
        if (isArenaGameId(gameId)) {
            this.pendingArenaInvites.delete(gameId);
            this.renderArenaIncomingInvite();
            this.setOpen(true);
            this.launchGame(gameId);
            void this.ensureArenaGameInitialized(gameId).then((game) => {
                if (!game || this.disposed) return;
                game.acceptInvite(fromUserId, fromName, sessionId, peerCloakColor);
            });
            return;
        }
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
        const kind = typeof payload.kind === 'string' ? payload.kind : '';
        if (gameId === 'sand_sketch') {
            if (kind === 'invite' && typeof payload.sessionId === 'string') {
                this.pendingSandInvite = {
                    gameId: 'sand_sketch',
                    fromUserId,
                    fromName,
                    sessionId: payload.sessionId,
                };
                this.renderSandSketchIncomingInvite();
                return;
            }
            this.sandSketchGame?.handlePeerMsg(fromUserId, fromName, payload);
            return;
        }
        if (isArenaGameId(gameId as ConsoleGameId)) {
            const gid = gameId as ArenaGameId;
            if (kind === 'invite' && typeof payload.sessionId === 'string') {
                this.pendingArenaInvites.set(gid, {
                    gameId: gid,
                    fromUserId,
                    fromName,
                    sessionId: payload.sessionId,
                    cloakColor: typeof payload.cloakColor === 'string' ? payload.cloakColor : undefined,
                });
                this.renderArenaIncomingInvite();
                return;
            }
            this.mpGames.get(gid)?.handlePeerMsg(fromUserId, fromName, payload);
        }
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
            this.exitConfirmOverlay?.classList.add('hidden');
            this.pendingExitAction = null;
            this.pausedForExitConfirm = false;
            this.guideOverlay.close();
            this.setFullscreen(false);
            this.pauseAllGames();
            this.syncPlayState();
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
            if (this.boardMobileMenuOpen) {
                e.preventDefault();
                this.setBoardMobileMenuOpen(false);
                return true;
            }
            if (this.pendingExitAction !== null) {
                e.preventDefault();
                this.cancelExitConfirm();
                return true;
            }
            if (this.guideOverlay.isOpen()) {
                e.preventDefault();
                this.guideOverlay.close();
                return true;
            }
            if (screen === 'play' && this.fullscreen) {
                e.preventDefault();
                this.setFullscreen(false);
                return true;
            }
            if (this.screenStack.length > 1) {
                e.preventDefault();
                this.requestExit('back');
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

        if (this.activeGameId === 'pier_stack' && this.pierStackGame) {
            if (this.pierStackGame.handleKeyDown(e.code)) {
                e.preventDefault();
            }
            return true;
        }

        if (this.activeGameId === 'tide_flood' && this.tideFloodGame) {
            if (this.tideFloodGame.handleKeyDown(e.code)) {
                e.preventDefault();
            }
            return true;
        }

        if (isSoloArcadeGameId(this.activeGameId)) {
            const g = this.soloGames.get(this.activeGameId);
            if (g?.handleKeyDown?.(e.code)) {
                e.preventDefault();
            }
            return true;
        }

        return true;
    }

    public dispose(): void {
        this.disposed = true;
        this.unsubscribeOffline?.();
        this.unsubscribeOffline = null;
        this.unsubscribeQueue?.();
        this.unsubscribeQueue = null;
        window.removeEventListener('resize', this.handleResizeBound);
        window.removeEventListener('keyup', this.handleKeyUpBound);
        window.clearTimeout(this.milestoneHideTimer);
        window.clearTimeout(this.scorePopTimer);
        window.clearTimeout(this.offlineNoticeTimer);
        this.game?.dispose();
        this.game = null;
        this.gameLoadPromise = null;
        this.lanternDropGame?.dispose();
        this.lanternDropGame = null;
        this.lanternDropLoadPromise = null;
        this.sandSketchGame?.dispose();
        this.sandSketchGame = null;
        this.sandSketchLoadPromise = null;
        this.pierStackGame?.dispose();
        this.pierStackGame = null;
        this.pierStackLoadPromise = null;
        this.tideSortGame?.dispose();
        this.tideSortGame = null;
        this.tideSortLoadPromise = null;
        this.tideFloodGame?.dispose();
        this.tideFloodGame = null;
        this.tideFloodLoadPromise = null;
        for (const g of this.soloGames.values()) g.dispose();
        this.soloGames.clear();
        this.soloLoadPromises.clear();
        for (const g of this.mpGames.values()) g.dispose();
        this.mpGames.clear();
        this.mpLoadPromises.clear();
    }

    private pauseAllGames(): void {
        this.game?.setActive(false);
        this.lanternDropGame?.setActive(false);
        this.sandSketchGame?.setActive(false);
        this.pierStackGame?.setActive(false);
        this.tideSortGame?.setActive(false);
        this.tideFloodGame?.setActive(false);
        for (const g of this.soloGames.values()) g.setActive(false);
        for (const g of this.mpGames.values()) g.setActive(false);
    }

    private resizeActiveGame(): void {
        if (this.activeGameId === 'tide_runner') this.game?.resize();
        else if (this.activeGameId === 'lantern_drop') this.lanternDropGame?.resize();
        else if (this.activeGameId === 'sand_sketch') this.sandSketchGame?.resize();
        else if (this.activeGameId === 'pier_stack') this.pierStackGame?.resize();
        else if (this.activeGameId === 'tide_sort') this.tideSortGame?.resize();
        else if (this.activeGameId === 'tide_flood') this.tideFloodGame?.resize();
        else if (isSoloArcadeGameId(this.activeGameId)) this.soloGames.get(this.activeGameId)?.resize();
        else if (isArenaGameId(this.activeGameId)) this.mpGames.get(this.activeGameId)?.resize();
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
        } else if (this.activeGameId === 'pier_stack') {
            this.pierStackGame?.setActive(true);
            this.pierStackGame?.resize();
        } else if (this.activeGameId === 'tide_sort') {
            this.tideSortGame?.setActive(true);
            this.tideSortGame?.resize();
        } else if (this.activeGameId === 'tide_flood') {
            this.tideFloodGame?.setActive(true);
            this.tideFloodGame?.resize();
        } else if (isSoloArcadeGameId(this.activeGameId)) {
            const g = this.soloGames.get(this.activeGameId);
            g?.setActive(true);
            g?.resize();
        } else if (isArenaGameId(this.activeGameId)) {
            const g = this.mpGames.get(this.activeGameId);
            g?.setActive(true);
            g?.resize();
            this.renderArenaPeers();
            this.renderArenaIncomingInvite();
        }
    }

    private applyPlayViewportVisibility(): void {
        this.viewport?.classList.toggle('hidden', this.activeGameId !== 'tide_runner');
        this.ldViewport?.classList.toggle('hidden', this.activeGameId !== 'lantern_drop');
        this.ssViewport?.classList.toggle('hidden', this.activeGameId !== 'sand_sketch');
        this.psViewport?.classList.toggle('hidden', this.activeGameId !== 'pier_stack');
        this.tsViewport?.classList.toggle('hidden', this.activeGameId !== 'tide_sort');
        this.tfViewport?.classList.toggle('hidden', this.activeGameId !== 'tide_flood');
        this.soloViewport?.classList.toggle('hidden', !isSoloArcadeGameId(this.activeGameId));
        this.mpViewport?.classList.toggle('hidden', !isArenaGameId(this.activeGameId));
    }

    private handleGameLoadFailed(gameId: ConsoleGameId): void {
        if (this.disposed) return;
        const title = CONSOLE_GAMES.find((g) => g.id === gameId)?.title ?? 'This game';
        void offlineManager.verifyCachedState();
        if (this.open && this.currentScreen() === 'play' && this.activeGameId === gameId) {
            this.screenStack = ['home'];
            this.setFullscreen(false);
            this.pauseAllGames();
            this.renderHomeLibrary();
            this.applyScreenVisibility();
            this.springReveal(this.screenHome);
        }
        this.showOfflineNotice(`Couldn't load ${title} offline. Connect to download it.`);
    }

    private launchGame(gameId: ConsoleGameId): void {
        if (!offlineManager.isOnline() && !offlineManager.isGameCached(gameId)) {
            const title = CONSOLE_GAMES.find((g) => g.id === gameId)?.title ?? 'This game';
            this.showOfflineNotice(`Download ${title} while online to play offline.`);
            return;
        }
        this.activeGameId = gameId;
        this.boardGameId = gameId;
        this.pauseAllGames();
        this.applyPlayViewportVisibility();
        this.syncBestDisplays();

        this.pushScreen('play');
        this.setFullscreen(true);

        if (gameId === 'tide_runner') {
            void this.ensureGameInitialized().then((game) => {
                if (!game) {
                    this.handleGameLoadFailed(gameId);
                    return;
                }
                if (this.disposed) return;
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
                if (!game) {
                    this.handleGameLoadFailed(gameId);
                    return;
                }
                if (this.disposed) return;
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
                if (!game) {
                    this.handleGameLoadFailed(gameId);
                    return;
                }
                if (this.disposed) return;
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
            return;
        }

        if (gameId === 'pier_stack') {
            void this.ensurePierStackInitialized().then((game) => {
                if (!game) {
                    this.handleGameLoadFailed(gameId);
                    return;
                }
                if (this.disposed) return;
                if (!this.open || this.currentScreen() !== 'play' || this.activeGameId !== 'pier_stack') {
                    game.setActive(false);
                    return;
                }
                requestAnimationFrame(() => {
                    if (this.disposed) return;
                    game.resize();
                    game.setActive(true);
                });
            });
            return;
        }

        if (gameId === 'tide_sort') {
            void this.ensureTideSortInitialized().then((game) => {
                if (!game) {
                    this.handleGameLoadFailed(gameId);
                    return;
                }
                if (this.disposed) return;
                if (!this.open || this.currentScreen() !== 'play' || this.activeGameId !== 'tide_sort') {
                    game.setActive(false);
                    return;
                }
                requestAnimationFrame(() => {
                    if (this.disposed) return;
                    game.resize();
                    game.setActive(true);
                });
            });
            return;
        }

        if (gameId === 'tide_flood') {
            void this.ensureTideFloodInitialized().then((game) => {
                if (!game) {
                    this.handleGameLoadFailed(gameId);
                    return;
                }
                if (this.disposed) return;
                if (!this.open || this.currentScreen() !== 'play' || this.activeGameId !== 'tide_flood') {
                    game.setActive(false);
                    return;
                }
                requestAnimationFrame(() => {
                    if (this.disposed) return;
                    game.resize();
                    game.setActive(true);
                });
            });
            return;
        }

        if (isSoloArcadeGameId(gameId)) {
            this.activeSoloGameId = gameId;
            this.prepareSoloArcadeHeader(gameId);
            void this.ensureSoloArcadeInitialized(gameId).then((game) => {
                if (!game) {
                    this.handleGameLoadFailed(gameId);
                    return;
                }
                if (this.disposed) return;
                if (!this.open || this.currentScreen() !== 'play' || this.activeGameId !== gameId) {
                    game.setActive(false);
                    return;
                }
                requestAnimationFrame(() => {
                    if (this.disposed) return;
                    game.resize();
                    game.setActive(true);
                });
            });
            return;
        }

        if (isArenaGameId(gameId)) {
            this.activeArenaGameId = gameId;
            this.prepareArenaLobbyHeader(gameId);
            this.renderArenaPeers();
            this.renderArenaIncomingInvite();
            void this.ensureArenaGameInitialized(gameId).then((game) => {
                if (!game) {
                    this.handleGameLoadFailed(gameId);
                    return;
                }
                if (this.disposed) return;
                if (!this.open || this.currentScreen() !== 'play' || this.activeGameId !== gameId) {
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
        this.guideOverlay.close();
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

    private isActiveGameInProgress(): boolean {
        if (this.currentScreen() !== 'play') return false;
        const id = this.activeGameId;
        if (id === 'tide_runner') return this.game?.getState() === 'playing';
        if (id === 'lantern_drop') return this.lanternDropGame?.getState() === 'playing';
        if (id === 'pier_stack') return this.pierStackGame?.getState() === 'playing';
        if (id === 'sand_sketch') {
            const p = this.sandSketchGame?.getPhase();
            return Boolean(p && p !== 'lobby' && p !== 'match_end');
        }
        if (id === 'tide_sort') return Boolean(this.tsClearOverlay?.classList.contains('hidden'));
        if (id === 'tide_flood') return Boolean(this.tfEndOverlay?.classList.contains('hidden'));
        if (isSoloArcadeGameId(id)) return this.soloGames.get(id)?.getState() === 'playing';
        if (isArenaGameId(id)) {
            return Boolean(
                this.mpLobbyOverlay?.classList.contains('hidden') &&
                    this.mpStateOverlay?.classList.contains('hidden'),
            );
        }
        return false;
    }

    private runExitAction(action: 'home' | 'back' | 'close'): void {
        if (action === 'home') this.exitToHome();
        else if (action === 'back') this.popScreen();
        else this.callbacks.onClose();
    }

    private requestExit(action: 'home' | 'back' | 'close'): void {
        if (!this.isActiveGameInProgress() || !this.exitConfirmOverlay) {
            this.runExitAction(action);
            return;
        }
        this.pendingExitAction = action;
        if (this.exitConfirmSub) {
            if (this.activeGameId === 'tide_sort' || this.activeGameId === 'tide_flood') {
                this.exitConfirmSub.textContent = "Your level is saved, but this board's moves will reset.";
            } else if (this.activeGameId === 'sand_sketch' || isArenaGameId(this.activeGameId)) {
                this.exitConfirmSub.textContent = 'Your current match will end.';
            } else {
                this.exitConfirmSub.textContent = 'Your current run will end.';
            }
        }
        if (this.activeGameId === 'tide_runner') {
            this.game?.setActive(false);
            this.pausedForExitConfirm = true;
        } else if (this.activeGameId === 'lantern_drop') {
            this.lanternDropGame?.setActive(false);
            this.pausedForExitConfirm = true;
        } else if (this.activeGameId === 'pier_stack') {
            this.pierStackGame?.setActive(false);
            this.pausedForExitConfirm = true;
        } else if (isSoloArcadeGameId(this.activeGameId)) {
            this.soloGames.get(this.activeGameId)?.setActive(false);
            this.pausedForExitConfirm = true;
        }
        this.exitConfirmOverlay.classList.remove('hidden');
        this.springReveal(this.exitConfirmOverlay);
    }

    private cancelExitConfirm(): void {
        this.exitConfirmOverlay?.classList.add('hidden');
        this.pendingExitAction = null;
        if (this.pausedForExitConfirm) {
            this.pausedForExitConfirm = false;
            if (this.activeGameId === 'tide_runner') this.game?.setActive(true);
            else if (this.activeGameId === 'lantern_drop') this.lanternDropGame?.setActive(true);
            else if (this.activeGameId === 'pier_stack') this.pierStackGame?.setActive(true);
            else if (isSoloArcadeGameId(this.activeGameId)) this.soloGames.get(this.activeGameId)?.setActive(true);
        }
    }

    private confirmExit(): void {
        const action = this.pendingExitAction;
        this.exitConfirmOverlay?.classList.add('hidden');
        this.pendingExitAction = null;
        this.pausedForExitConfirm = false;
        this.tsLevelsOverlay?.classList.add('hidden');
        this.tfLevelsOverlay?.classList.add('hidden');
        if (action) this.runExitAction(action);
    }

    private exitToHome(): void {
        this.guideOverlay.close();
        if (this.activeGameId === 'sand_sketch') {
            this.sandSketchGame?.leaveMatch(true);
        } else if (isArenaGameId(this.activeGameId)) {
            this.mpGames.get(this.activeGameId)?.leaveMatch(true);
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
        this.elHomeFilters?.classList.toggle('hidden', !isHome);
        this.elHomeFilters?.classList.toggle('flex', isHome);

        if (this.elTitle) {
            this.elTitle.textContent = isBoard ? 'Leaderboards' : 'Pocket Console';
        }

        if (!isPlay) {
            this.pauseAllGames();
        }
        if (!isBoard) {
            this.setBoardMobileMenuOpen(false);
        }
        if (isHome) {
            const activeFilter = this.elHomeFilters?.querySelector<HTMLButtonElement>('.console-filter-pill.is-active');
            syncSlidingThumb(this.elHomeFilters, activeFilter, false);
            requestAnimationFrame(() => {
                syncSlidingThumb(this.elHomeFilters, activeFilter, false);
            });
        } else if (isBoard) {
            const activeSort = this.boardSort === 'recent' ? this.btnSortRecent : this.btnSortBest;
            syncSlidingThumb(activeSort?.parentElement, activeSort, false);
            requestAnimationFrame(() => {
                syncSlidingThumb(activeSort?.parentElement, activeSort, false);
            });
        }
        this.syncPlayState();
    }

    private getEffectiveUserId(): string | null {
        const { userId } = this.callbacks.getSessionUser();
        return userId ?? this.callbacks.getCachedUserId?.() ?? null;
    }

    private showOfflineNotice(message: string, durationMs = 4200): void {
        if (!this.elOfflineNotice) {
            this.callbacks.onToast?.(message);
            return;
        }
        this.elOfflineNotice.textContent = message;
        this.elOfflineNotice.classList.remove('hidden');
        window.clearTimeout(this.offlineNoticeTimer);
        this.offlineNoticeTimer = window.setTimeout(() => {
            this.elOfflineNotice?.classList.add('hidden');
        }, durationMs);
    }

    private renderOfflineUi(): void {
        const snap = offlineManager.getSnapshot();
        const savedCount = snap.cachedGameIds.size;
        const totalGames = CONSOLE_GAMES.length;
        const { userId } = this.callbacks.getSessionUser();
        const pendingCount = getPendingCount(this.getEffectiveUserId());

        // Trophy badge for pending uploads
        if (this.elBoardPendingBadge) {
            this.elBoardPendingBadge.textContent = pendingCount > 9 ? '9+' : String(pendingCount);
            this.elBoardPendingBadge.classList.toggle('hidden', pendingCount === 0);
        }

        // Status dot & summary text
        if (this.elOfflineDot) {
            this.elOfflineDot.classList.toggle('bg-[#7cf7e4]', snap.online && savedCount > 0);
            this.elOfflineDot.classList.toggle('bg-[#fcf8ee]/35', snap.online && savedCount === 0);
            this.elOfflineDot.classList.toggle('bg-[#e9c983]', !snap.online);
        }
        if (this.elOfflineSummary) {
            if (snap.downloadingAll && snap.downloadAllProgress) {
                this.elOfflineSummary.textContent = `Saving ${snap.downloadAllProgress.done}/${snap.downloadAllProgress.total}…`;
            } else if (!snap.online) {
                this.elOfflineSummary.textContent =
                    pendingCount > 0
                        ? `Offline · ${savedCount}/${totalGames} saved · ${pendingCount} queued`
                        : `Offline · ${savedCount}/${totalGames} saved`;
            } else {
                const sizeText = snap.cachedBytes > 0 ? ` · ${formatBytes(snap.cachedBytes)}` : '';
                this.elOfflineSummary.textContent = `${savedCount}/${totalGames} saved offline${sizeText}`;
            }
        }

        // Home upload button (shown when online with queued scores)
        if (this.btnHomeUpload) {
            const showUpload = pendingCount > 0 && snap.online;
            this.btnHomeUpload.classList.toggle('hidden', !showUpload);
            if (showUpload) {
                this.btnHomeUpload.disabled = this.uploadingScores;
                this.btnHomeUpload.textContent = this.uploadingScores
                    ? 'Uploading…'
                    : userId
                      ? `Upload (${pendingCount})`
                      : `Sign in (${pendingCount})`;
            }
        }

        // Save All / All Saved button
        if (this.btnDownloadAll) {
            const allSaved = savedCount >= totalGames;
            if (snap.downloadingAll && snap.downloadAllProgress) {
                this.btnDownloadAll.textContent = `${snap.downloadAllProgress.done}/${snap.downloadAllProgress.total}`;
                this.btnDownloadAll.disabled = true;
                this.btnDownloadAll.classList.remove('hidden');
            } else if (allSaved) {
                this.btnDownloadAll.classList.add('hidden');
            } else {
                this.btnDownloadAll.classList.remove('hidden');
                this.btnDownloadAll.disabled = !snap.online;
                const estBytes = Math.max(0, snap.totalGamesBytes - snap.cachedBytes);
                this.btnDownloadAll.textContent =
                    snap.online && estBytes > 0 ? `Save All (${formatBytes(estBytes)})` : 'Save All';
            }
        }

        // Clear All link (shown online when at least 1 game is saved)
        if (this.btnClearAll) {
            this.btnClearAll.classList.toggle(
                'hidden',
                !(snap.online && savedCount > 0 && !snap.downloadingAll),
            );
        }
    }

    private renderBoardSyncBanner(): void {
        if (!this.elBoardSyncBanner || !this.elBoardSyncText || !this.btnBoardUpload) return;
        const { userId } = this.callbacks.getSessionUser();
        const online = offlineManager.isOnline();
        const pendingCount = getPendingCount(this.getEffectiveUserId());
        if (pendingCount === 0) {
            this.elBoardSyncBanner.classList.add('hidden');
            return;
        }
        this.elBoardSyncBanner.classList.remove('hidden');
        const scoreWord = pendingCount === 1 ? 'score' : 'scores';
        if (!online) {
            this.elBoardSyncText.textContent = `${pendingCount} offline ${scoreWord} waiting · Uploads when online`;
            this.btnBoardUpload.textContent = 'Offline';
            this.btnBoardUpload.disabled = true;
        } else if (!userId) {
            this.elBoardSyncText.textContent = `${pendingCount} local ${scoreWord} ready to upload`;
            this.btnBoardUpload.textContent = 'Sign In';
            this.btnBoardUpload.disabled = false;
        } else {
            this.elBoardSyncText.textContent = `${pendingCount} offline ${scoreWord} ready to upload`;
            this.btnBoardUpload.textContent = this.uploadingScores ? 'Uploading…' : 'Upload';
            this.btnBoardUpload.disabled = this.uploadingScores;
        }
    }

    private async handleUploadPendingScores(): Promise<void> {
        if (this.uploadingScores) return;
        if (!offlineManager.isOnline()) {
            this.showOfflineNotice('Connect to the internet to upload queued scores.');
            return;
        }
        const { userId } = this.callbacks.getSessionUser();
        if (!userId) {
            this.callbacks.onRequestSignIn?.();
            return;
        }
        this.uploadingScores = true;
        this.renderOfflineUi();
        this.renderBoardSyncBanner();
        const res = await flushOfflineScores(userId);
        this.uploadingScores = false;
        this.renderOfflineUi();
        this.renderBoardSyncBanner();

        if (res.uploaded > 0) {
            this.callbacks.onScoresUploaded?.(res.uploaded, res.updatedHighScores);
            const word = res.uploaded === 1 ? 'score' : 'scores';
            this.callbacks.onToast?.(`Uploaded ${res.uploaded} offline ${word} to leaderboards`);
        } else if (res.error) {
            this.showOfflineNotice(res.error);
        }
        if (this.currentScreen() === 'board') {
            void this.refreshLeaderboard();
        }
    }

    private async submitOrQueueScore(
        gameId: ConsoleGameId,
        score: number,
        metricA: number,
        metricB: number,
    ): Promise<'synced' | 'record_synced' | 'queued' | 'local_guest' | 'skipped'> {
        if (score <= 0) return 'skipped';
        const { userId } = this.callbacks.getSessionUser();
        const cachedUserId = this.callbacks.getCachedUserId?.() ?? null;
        const targetUserId = userId ?? cachedUserId;

        if (!offlineManager.isOnline() || !userId) {
            enqueueOfflineScore({
                gameId,
                score,
                distance: metricA,
                sunmotes: metricB,
                userId: targetUserId,
            });
            return targetUserId ? 'queued' : 'local_guest';
        }

        const res = await submitMinigameScore(gameId, score, metricA, metricB);
        if (res.error) {
            enqueueOfflineScore({
                gameId,
                score,
                distance: metricA,
                sunmotes: metricB,
                userId,
            });
            return 'queued';
        }

        if (typeof res.highScore === 'number') {
            const cur = this.callbacks.getGameRecord(gameId);
            if (res.highScore > cur.bestScore) {
                this.callbacks.onGameRecordUpdated(gameId, { ...cur, bestScore: res.highScore });
                this.syncBestDisplays();
            }
        }
        return res.isNewBest ? 'record_synced' : 'synced';
    }

    private formatSyncNote(
        status: 'synced' | 'record_synced' | 'queued' | 'local_guest' | 'skipped',
    ): string {
        if (status === 'record_synced') return 'Record synced';
        if (status === 'synced') return 'Synced';
        if (status === 'queued') {
            return offlineManager.isOnline()
                ? 'Saved locally · Upload ready'
                : 'Saved offline · Uploads when online';
        }
        if (status === 'local_guest') return 'Saved locally · Sign in to upload';
        return 'Saved locally';
    }

    private renderHomeLibrary(): void {
        if (!this.elGameGrid) return;
        this.renderOfflineUi();
        const snap = offlineManager.getSnapshot();
        const effectiveUserId = this.getEffectiveUserId();
        const filtered = CONSOLE_GAMES.filter((g) => {
            if (this.homeFilter === 'solo') return !g.multiplayer;
            if (this.homeFilter === 'multi') return Boolean(g.multiplayer);
            if (this.homeFilter === 'saved') return snap.cachedGameIds.has(g.id);
            return true;
        });

        if (filtered.length === 0 && this.homeFilter === 'saved') {
            this.elGameGrid.innerHTML = `
                <div class="col-span-full py-10 px-4 text-center rounded-2xl bg-[#0c1a21]/35 border border-[#fff6e0]/12">
                    <div class="w-8 h-8 mx-auto mb-2.5 text-[#fcf8ee]/45">${CONSOLE_ICONS.download}</div>
                    <p class="serif-title text-[19px] text-[#fcf8ee]">No games saved offline yet</p>
                    <p class="text-[11.5px] text-[#fcf8ee]/52 mt-1 mb-3">
                        ${snap.online ? 'Tap the download icon on any cartridge to save it for offline play.' : 'Connect to the internet to download console games.'}
                    </p>
                    ${
                        snap.online
                            ? `<button type="button" data-empty-save-all class="console-mini-pill is-gold">Save All Games</button>`
                            : ''
                    }
                </div>
            `;
            this.elGameGrid
                .querySelector<HTMLButtonElement>('[data-empty-save-all]')
                ?.addEventListener('click', () => {
                    void offlineManager.downloadAllGames();
                });
            return;
        }

        this.elGameGrid.innerHTML = filtered
            .map((g) => {
                const rec = this.callbacks.getGameRecord(g.id);
                const isSaved = snap.cachedGameIds.has(g.id);
                const isDownloading = snap.downloadingGames.has(g.id);
                const offlineLocked = !snap.online && !isSaved;
                const sizeBytes = offlineManager.getGameBytes(g.id);
                const sizeLabel = sizeBytes > 0 ? formatBytes(sizeBytes) : '';
                const pendingForGame = getPendingCountForGame(g.id, effectiveUserId);
                const emblemSvg =
                    CONSOLE_CARTRIDGE_EMBLEMS[g.iconKey] ?? CONSOLE_ICONS[g.iconKey] ?? CONSOLE_ICONS.wave;
                const mpTag = g.multiplayer
                    ? `<span class="inline-flex items-center justify-center w-[15px] h-[15px] text-[#89b8ff]/85" title="Multiplayer"><span class="w-3.5 h-3.5 block">${CONSOLE_ICONS.users}</span></span>`
                    : '';

                let subStatHtml = '';
                if (pendingForGame > 0) {
                    subStatHtml = `<span class="inline-flex items-center gap-1 text-[#e9c983]">
                        <span class="w-3 h-3 block">${CONSOLE_ICONS.upload}</span>
                        <span>Queued</span>
                    </span>`;
                } else if ((g.id === 'tide_sort' || g.id === 'tide_flood') && (rec.currentLevel ?? 1) > 1) {
                    const lbl = g.id === 'tide_sort' ? `Lv ${rec.currentLevel}` : `Board ${rec.currentLevel}`;
                    subStatHtml = `<span class="text-[#e9c983]/90 font-medium">${lbl}</span>`;
                } else if (rec.bestScore > 0) {
                    subStatHtml = `
                        <span class="inline-flex items-center gap-1 text-[#fcf8ee]/75">
                            <span class="w-3 h-3 block opacity-75">${CONSOLE_ICONS.trophy}</span>
                            <span>${rec.bestScore.toLocaleString()}</span>
                        </span>
                    `;
                } else {
                    subStatHtml = `<span class="text-[#fcf8ee]/42">${escapeHtml(g.badge.replace('2P · ', ''))}</span>`;
                }

                const dlBtnClass = isDownloading
                    ? 'is-downloading'
                    : isSaved
                      ? 'is-downloaded'
                      : offlineLocked
                        ? 'is-offline-unavailable'
                        : '';
                const dlIcon = isDownloading
                    ? CONSOLE_ICONS.refresh
                    : isSaved
                      ? CONSOLE_ICONS.check
                      : offlineLocked
                        ? CONSOLE_ICONS.wifiOff
                        : CONSOLE_ICONS.download;
                const dlTitle = isDownloading
                    ? `Downloading ${g.title}…`
                    : isSaved
                      ? snap.online
                          ? `Saved offline${sizeLabel ? ` (${sizeLabel})` : ''} · Tap to remove`
                          : 'Saved for offline play'
                      : snap.online
                        ? `Download ${g.title} for offline play${sizeLabel ? ` (${sizeLabel})` : ''}`
                        : 'Connect to download';
                const dlDisabled = isDownloading || (isSaved && !snap.online);

                return `
                    <div class="console-cart-wrap">
                        <button type="button" data-launch-game="${g.id}" aria-label="Play ${escapeHtml(g.title)}"
                            class="console-cart-tile ${offlineLocked ? 'is-offline-locked' : ''}">
                            <div class="flex items-center gap-1.5 w-full min-h-[20px] pr-8">
                                <span class="font-sans text-[10px] font-medium tabular-nums tracking-[0.06em] text-[#fcf8ee]/42">${g.cartridgeNo}</span>
                                ${mpTag}
                            </div>
                            <span class="console-cart-emblem">${emblemSvg}</span>
                            <div class="w-full min-w-0">
                                <div class="console-cart-title truncate">
                                    ${escapeHtml(g.title)}
                                </div>
                                <div class="mt-0.5 text-[11px] tabular-nums leading-snug truncate">
                                    ${subStatHtml}
                                </div>
                            </div>
                        </button>
                        <button type="button" data-download-game="${g.id}"
                            title="${escapeHtml(dlTitle)}" aria-label="${escapeHtml(dlTitle)}"
                            ${dlDisabled ? 'disabled' : ''}
                            class="console-cart-dl-btn ${dlBtnClass}">
                            <span class="w-3.5 h-3.5 block">${dlIcon}</span>
                        </button>
                    </div>
                `;
            })
            .join('');

        this.elGameGrid.querySelectorAll<HTMLButtonElement>('[data-launch-game]').forEach((btn) => {
            btn.addEventListener('click', () => {
                navigator.vibrate?.(6);
                this.audio.init();
                const id = btn.dataset.launchGame as ConsoleGameId;
                this.launchGame(id);
            });
        });

        this.elGameGrid.querySelectorAll<HTMLButtonElement>('[data-download-game]').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                navigator.vibrate?.(5);
                const id = btn.dataset.downloadGame as ConsoleGameId;
                const title = CONSOLE_GAMES.find((g) => g.id === id)?.title ?? 'Game';
                if (!offlineManager.isOnline()) {
                    this.showOfflineNotice(`Connect to the internet to download ${title}.`);
                    return;
                }
                if (offlineManager.isGameCached(id)) {
                    void offlineManager.removeGame(id).then((res) => {
                        if (res.ok) this.showOfflineNotice(`Removed ${title} from offline storage.`, 2600);
                        else if (res.error) this.showOfflineNotice(res.error);
                    });
                    return;
                }
                void offlineManager.downloadGame(id).then((res) => {
                    if (res.ok) this.showOfflineNotice(`${title} saved for offline play.`, 2600);
                    else if (res.error) this.showOfflineNotice(res.error);
                });
            });
        });
    }

    private setBoardMobileMenuOpen(open: boolean): void {
        this.boardMobileMenuOpen = open;
        this.elBoardMobileMenu?.classList.toggle('hidden', !open);
        this.elBoardPickerBtn?.setAttribute('aria-expanded', open ? 'true' : 'false');
    }

    private renderBoardGamePills(): void {
        const activeDef = CONSOLE_GAMES.find((g) => g.id === this.boardGameId) ?? CONSOLE_GAMES[0];
        const activeEmblem = CONSOLE_CARTRIDGE_EMBLEMS[activeDef.iconKey] ?? CONSOLE_ICONS[activeDef.iconKey] ?? CONSOLE_ICONS.wave;

        if (this.elBoardActiveIcon) {
            this.elBoardActiveIcon.innerHTML = `<span class="w-[22px] h-[22px] block">${activeEmblem}</span>`;
        }
        if (this.elBoardActiveTitle) this.elBoardActiveTitle.textContent = activeDef.title;
        if (this.elBoardPickerIcon) this.elBoardPickerIcon.innerHTML = activeEmblem;
        if (this.elBoardPickerTitle) this.elBoardPickerTitle.textContent = activeDef.title;
        if (this.btnBoardPlay) {
            this.btnBoardPlay.title = `Play ${activeDef.title}`;
            this.btnBoardPlay.setAttribute('aria-label', `Play ${activeDef.title}`);
        }

        const soloGames = CONSOLE_GAMES.filter((g) => !g.multiplayer);
        const multiGames = CONSOLE_GAMES.filter((g) => Boolean(g.multiplayer));
        const renderGroup = (label: string, games: typeof CONSOLE_GAMES[number][]): string => `
            <div class="console-board-group-label">${label}</div>
            ${games
                .map((g) => {
                    const active = g.id === this.boardGameId;
                    const rec = this.callbacks.getGameRecord(g.id);
                    const emblemSvg = CONSOLE_CARTRIDGE_EMBLEMS[g.iconKey] ?? CONSOLE_ICONS[g.iconKey] ?? CONSOLE_ICONS.wave;
                    const bestTag =
                        rec.bestScore > 0
                            ? `<span class="text-[10.5px] tabular-nums text-[#fcf8ee]/42 shrink-0">${rec.bestScore.toLocaleString()}</span>`
                            : '';
                    return `
                        <button type="button" data-select-board-game="${g.id}" role="option" aria-selected="${active ? 'true' : 'false'}"
                            class="console-board-nav-item ${active ? 'is-active' : ''}">
                            <span class="console-board-nav-icon">${emblemSvg}</span>
                            <span class="min-w-0 flex-1 truncate">${escapeHtml(g.title)}</span>
                            ${bestTag}
                        </button>
                    `;
                })
                .join('')}
        `;
        const markup = `${renderGroup('Solo', soloGames)}${renderGroup('Multiplayer', multiGames)}`;

        const bindContainer = (el: HTMLElement | null): void => {
            if (!el) return;
            el.innerHTML = markup;
            el.querySelectorAll<HTMLButtonElement>('[data-select-board-game]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const id = btn.dataset.selectBoardGame as ConsoleGameId;
                    this.setBoardMobileMenuOpen(false);
                    if (id !== this.boardGameId) {
                        this.boardGameId = id;
                        if (this.elBoardList) this.elBoardList.scrollTop = 0;
                        this.renderBoardGamePills();
                        void this.refreshLeaderboard();
                    }
                });
            });
        };

        bindContainer(this.elBoardGames);
        bindContainer(this.elBoardMobileMenu);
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

    private ensurePierStackInitialized(): Promise<PierStackGame | null> {
        if (this.pierStackGame) return Promise.resolve(this.pierStackGame);
        if (!this.psCanvas || this.disposed) return Promise.resolve(null);
        if (this.pierStackLoadPromise) return this.pierStackLoadPromise;

        this.pierStackLoadPromise = import('../minigames/PierStackGame')
            .then(({ PierStackGame: GameCtor }) => {
                if (this.disposed || !this.psCanvas) return null;
                if (!this.pierStackGame) {
                    this.pierStackGame = new GameCtor(this.psCanvas, this.audio, {
                        onStats: (stats) => this.renderPierStackStats(stats),
                        onStateChange: (state) => this.renderPierStackState(state),
                        onGameOver: (stats) => void this.handlePierStackGameOver(stats),
                    });
                }
                return this.pierStackGame;
            })
            .catch(() => {
                this.pierStackLoadPromise = null;
                return null;
            });
        return this.pierStackLoadPromise;
    }

    private ensureTideSortInitialized(): Promise<TideSortGame | null> {
        if (this.tideSortGame) return Promise.resolve(this.tideSortGame);
        if (!this.tsCanvas || this.disposed) return Promise.resolve(null);
        if (this.tideSortLoadPromise) return this.tideSortLoadPromise;

        this.tideSortLoadPromise = import('../minigames/TideSortGame')
            .then(({ TideSortGame: GameCtor }) => {
                if (this.disposed || !this.tsCanvas) return null;
                if (!this.tideSortGame) {
                    const savedLevel = this.callbacks.getGameRecord('tide_sort').currentLevel ?? 1;
                    this.tideSortGame = new GameCtor(
                        this.tsCanvas,
                        this.audio,
                        {
                            onStats: (stats) => this.renderTideSortStats(stats),
                            onStateChange: (state) => this.renderTideSortState(state),
                            onScoreUpdated: (score, level, moves) => {
                                void this.syncSimpleMinigameScore('tide_sort', score, level, moves);
                            },
                            onLevelChange: (curLvl, unlockedLvl) => {
                                this.saveLevelProgress('tide_sort', curLvl, unlockedLvl);
                            },
                        },
                        savedLevel,
                    );
                }
                return this.tideSortGame;
            })
            .catch(() => {
                this.tideSortLoadPromise = null;
                return null;
            });
        return this.tideSortLoadPromise;
    }

    private ensureTideFloodInitialized(): Promise<TideFloodGame | null> {
        if (this.tideFloodGame) return Promise.resolve(this.tideFloodGame);
        if (!this.tfCanvas || this.disposed) return Promise.resolve(null);
        if (this.tideFloodLoadPromise) return this.tideFloodLoadPromise;

        this.tideFloodLoadPromise = import('../minigames/TideFloodGame')
            .then(({ TideFloodGame: GameCtor, FLOOD_PALETTE }) => {
                if (this.disposed || !this.tfCanvas) return null;
                this.buildTideFloodSwatches(FLOOD_PALETTE);
                if (!this.tideFloodGame) {
                    const savedBoard = this.callbacks.getGameRecord('tide_flood').currentLevel ?? 1;
                    this.tideFloodGame = new GameCtor(
                        this.tfCanvas,
                        this.audio,
                        {
                            onStats: (stats) => this.renderTideFloodStats(stats),
                            onStateChange: (state) => this.renderTideFloodState(state),
                            onScoreUpdated: (score, boardNum, movesLeft) => {
                                void this.syncSimpleMinigameScore('tide_flood', score, boardNum, movesLeft);
                            },
                            onBoardChange: (curBoard, unlockedBoard) => {
                                this.saveLevelProgress('tide_flood', curBoard, unlockedBoard);
                            },
                        },
                        savedBoard,
                    );
                }
                return this.tideFloodGame;
            })
            .catch(() => {
                this.tideFloodLoadPromise = null;
                return null;
            });
        return this.tideFloodLoadPromise;
    }

    private buildTideFloodSwatches(
        palette: readonly { readonly name: string; readonly hex: string }[],
    ): void {
        if (!this.tfSwatches) return;
        this.tfSwatches.innerHTML = palette
            .map(
                (c, idx) => `
                <button type="button" data-tf-color="${idx}" title="${escapeHtml(c.name)} (${idx + 1})" aria-label="${escapeHtml(c.name)}"
                    class="w-10 h-10 sm:w-11 sm:h-11 rounded-full cursor-pointer transition-transform ring-1 ring-[#2A363E]/15 shadow-sm hover:scale-105 active:scale-95"
                    style="background:${c.hex}"></button>
            `,
            )
            .join('');
        this.tfSwatches.querySelectorAll<HTMLButtonElement>('[data-tf-color]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const idx = Number(btn.dataset.tfColor);
                if (Number.isFinite(idx)) {
                    this.audio.init();
                    this.tideFloodGame?.pickColor(idx);
                }
            });
        });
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
                        class="w-6 h-6 rounded-full cursor-pointer transition-transform ${idx === 0 ? 'ring-2 ring-[#2A363E] scale-110' : 'ring-1 ring-[#2A363E]/18 hover:scale-105'}"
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
            this.requestExit('close');
        });
        this.btnNavBoard?.addEventListener('click', () => {
            this.openLeaderboard(this.activeGameId);
        });
        this.btnBack?.addEventListener('click', () => {
            this.requestExit('back');
        });
        document.getElementById('btn-console-exit-cancel')?.addEventListener('click', () => {
            this.cancelExitConfirm();
        });
        document.getElementById('btn-console-exit-confirm')?.addEventListener('click', () => {
            this.confirmExit();
        });
        this.elHomeFilters?.querySelectorAll<HTMLButtonElement>('[data-console-filter]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const f = btn.dataset.consoleFilter;
                if (f !== 'all' && f !== 'solo' && f !== 'multi' && f !== 'saved') return;
                if (f === this.homeFilter) return;
                this.homeFilter = f;
                this.elHomeFilters?.querySelectorAll<HTMLButtonElement>('[data-console-filter]').forEach((b) => {
                    b.classList.toggle('is-active', b.dataset.consoleFilter === f);
                });
                syncSlidingThumb(this.elHomeFilters, btn, true);
                this.renderHomeLibrary();
                animatePanelReveal(this.elGameGrid);
            });
        });

        this.btnHomeUpload?.addEventListener('click', () => {
            navigator.vibrate?.(5);
            void this.handleUploadPendingScores();
        });
        this.btnBoardUpload?.addEventListener('click', () => {
            navigator.vibrate?.(5);
            void this.handleUploadPendingScores();
        });
        this.btnDownloadAll?.addEventListener('click', () => {
            navigator.vibrate?.(6);
            if (!offlineManager.isOnline()) {
                this.showOfflineNotice('Connect to the internet to download games.');
                return;
            }
            void offlineManager.downloadAllGames().then((res) => {
                if (res.downloaded > 0 && res.failed === 0) {
                    this.showOfflineNotice(`Saved ${res.downloaded} games for offline play.`, 3200);
                } else if (res.failed > 0) {
                    this.showOfflineNotice(
                        `Saved ${res.downloaded} games (${res.failed} failed — try again).`,
                    );
                }
            });
        });
        this.btnClearAll?.addEventListener('click', () => {
            navigator.vibrate?.(5);
            if (!offlineManager.isOnline()) {
                this.showOfflineNotice('Reconnect before removing offline games.');
                return;
            }
            void offlineManager.removeAllGames().then((res) => {
                if (res.ok) this.showOfflineNotice('Cleared saved console games.', 2600);
                else if (res.error) this.showOfflineNotice(res.error);
            });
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
            this.requestExit('home');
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
            this.requestExit('home');
        });

        // Sand Sketch controls
        document.getElementById('btn-sand-sketch-fullscreen')?.addEventListener('click', () => {
            this.setFullscreen(!this.fullscreen);
        });
        document.getElementById('btn-sand-sketch-exit-game')?.addEventListener('click', () => {
            this.requestExit('home');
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

        // Pier Stack controls
        document.getElementById('btn-pier-stack-start')?.addEventListener('click', () => {
            navigator.vibrate?.(6);
            this.audio.init();
            void this.ensurePierStackInitialized().then((game) => {
                if (!game || this.disposed || !this.open || this.currentScreen() !== 'play') return;
                game.startRun();
            });
        });
        document.getElementById('btn-pier-stack-retry')?.addEventListener('click', () => {
            navigator.vibrate?.(6);
            this.audio.init();
            this.pierStackGame?.startRun();
        });
        document.getElementById('btn-pier-stack-ready-board')?.addEventListener('click', () => {
            this.openLeaderboard('pier_stack');
        });
        document.getElementById('btn-pier-stack-view-board')?.addEventListener('click', () => {
            this.openLeaderboard('pier_stack');
        });
        document.getElementById('btn-pier-stack-fullscreen')?.addEventListener('click', () => {
            this.setFullscreen(!this.fullscreen);
        });
        document.getElementById('btn-pier-stack-exit-game')?.addEventListener('click', () => {
            this.requestExit('home');
        });

        // Tide Sort controls
        this.btnTsUndo?.addEventListener('click', () => {
            this.tideSortGame?.undo();
        });
        document.getElementById('btn-tide-sort-restart')?.addEventListener('click', () => {
            navigator.vibrate?.(5);
            this.tideSortGame?.restartLevel();
        });
        document.getElementById('btn-tide-sort-next')?.addEventListener('click', () => {
            navigator.vibrate?.(6);
            this.audio.init();
            this.tideSortGame?.nextLevel();
        });
        document.getElementById('btn-tide-sort-board')?.addEventListener('click', () => {
            this.openLeaderboard('tide_sort');
        });
        document.getElementById('btn-tide-sort-fullscreen')?.addEventListener('click', () => {
            this.setFullscreen(!this.fullscreen);
        });
        document.getElementById('btn-tide-sort-exit-game')?.addEventListener('click', () => {
            this.requestExit('home');
        });
        document.getElementById('btn-tide-sort-levels')?.addEventListener('click', () => {
            this.openLevelSelector('tide_sort');
        });
        document.getElementById('btn-tide-sort-levels-close')?.addEventListener('click', () => {
            this.tsLevelsOverlay?.classList.add('hidden');
        });
        document.getElementById('btn-tide-sort-reset-lv1')?.addEventListener('click', () => {
            this.tsLevelsOverlay?.classList.add('hidden');
            this.saveLevelProgress('tide_sort', 1, 1);
            this.tideSortGame?.startLevel(1, true);
        });

        // Tide Flood controls
        document.getElementById('btn-tide-flood-restart')?.addEventListener('click', () => {
            navigator.vibrate?.(5);
            this.tideFloodGame?.restartCurrentBoard();
        });
        this.btnTfAction?.addEventListener('click', () => {
            navigator.vibrate?.(6);
            this.audio.init();
            if (this.tideFloodLastState === 'won') this.tideFloodGame?.nextBoard();
            else this.tideFloodGame?.restartCurrentBoard();
        });
        document.getElementById('btn-tide-flood-board')?.addEventListener('click', () => {
            this.openLeaderboard('tide_flood');
        });
        document.getElementById('btn-tide-flood-fullscreen')?.addEventListener('click', () => {
            this.setFullscreen(!this.fullscreen);
        });
        document.getElementById('btn-tide-flood-exit-game')?.addEventListener('click', () => {
            this.requestExit('home');
        });
        document.getElementById('btn-tide-flood-levels')?.addEventListener('click', () => {
            this.openLevelSelector('tide_flood');
        });
        document.getElementById('btn-tide-flood-levels-close')?.addEventListener('click', () => {
            this.tfLevelsOverlay?.classList.add('hidden');
        });
        document.getElementById('btn-tide-flood-reset-b1')?.addEventListener('click', () => {
            this.tfLevelsOverlay?.classList.add('hidden');
            this.saveLevelProgress('tide_flood', 1, 1);
            this.tideFloodGame?.startBoard(1, true);
        });

        // Shared interactive guide buttons
        this.modal?.querySelectorAll<HTMLButtonElement>('[data-open-guide]').forEach((btn) => {
            btn.addEventListener('click', () => {
                navigator.vibrate?.(5);
                this.audio.init();
                this.guideOverlay.open(this.activeGameId);
            });
        });

        // Shared Solo Arcade controls
        document.getElementById('btn-solo-arcade-start')?.addEventListener('click', () => {
            const gid = this.activeSoloGameId;
            if (!gid) return;
            navigator.vibrate?.(6);
            this.audio.init();
            void this.ensureSoloArcadeInitialized(gid).then((game) => {
                if (!game || this.disposed || !this.open || this.currentScreen() !== 'play') return;
                game.startRun();
            });
        });
        document.getElementById('btn-solo-arcade-retry')?.addEventListener('click', () => {
            const gid = this.activeSoloGameId;
            if (!gid) return;
            navigator.vibrate?.(6);
            this.audio.init();
            this.soloGames.get(gid)?.startRun();
        });
        document.getElementById('btn-solo-arcade-ready-board')?.addEventListener('click', () => {
            if (this.activeSoloGameId) this.openLeaderboard(this.activeSoloGameId);
        });
        document.getElementById('btn-solo-arcade-view-board')?.addEventListener('click', () => {
            if (this.activeSoloGameId) this.openLeaderboard(this.activeSoloGameId);
        });
        document.getElementById('btn-solo-arcade-fullscreen')?.addEventListener('click', () => {
            this.setFullscreen(!this.fullscreen);
        });
        document.getElementById('btn-solo-arcade-exit-game')?.addEventListener('click', () => {
            this.requestExit('home');
        });
        this.btnSoloAction?.addEventListener('click', () => {
            if (!this.activeSoloGameId) return;
            this.audio.init();
            this.soloGames.get(this.activeSoloGameId)?.handlePrimaryAction?.();
        });

        // Shared 2P Arena controls
        document.getElementById('btn-mp-arena-fullscreen')?.addEventListener('click', () => {
            this.setFullscreen(!this.fullscreen);
        });
        document.getElementById('btn-mp-arena-exit-game')?.addEventListener('click', () => {
            this.requestExit('home');
        });
        document.getElementById('btn-mp-arena-solo-bot')?.addEventListener('click', () => {
            const gid = this.activeArenaGameId;
            if (!gid) return;
            navigator.vibrate?.(6);
            this.audio.init();
            const diff = this.botDifficulty;
            void this.ensureArenaGameInitialized(gid).then((game) => {
                game?.startBotMatch(diff);
            });
        });
        document.querySelectorAll<HTMLButtonElement>('#mp-arena-bot-diff [data-bot-diff]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const raw = btn.dataset.botDiff;
                if (raw === 'easy' || raw === 'medium' || raw === 'hard') {
                    this.setBotDifficulty(raw);
                }
            });
        });
        document.getElementById('btn-mp-arena-lobby-board')?.addEventListener('click', () => {
            if (this.activeArenaGameId) this.openLeaderboard(this.activeArenaGameId);
        });
        document.getElementById('btn-mp-arena-refresh-peers')?.addEventListener('click', () => {
            this.renderArenaPeers();
        });
        document.getElementById('btn-mp-arena-accept-inv')?.addEventListener('click', () => {
            const gid = this.activeArenaGameId;
            if (!gid) return;
            const inv = this.pendingArenaInvites.get(gid);
            if (!inv) return;
            this.pendingArenaInvites.delete(gid);
            this.renderArenaIncomingInvite();
            this.callbacks.onSandSketchInviteHandled?.();
            void this.ensureArenaGameInitialized(gid).then((game) => {
                game?.acceptInvite(inv.fromUserId, inv.fromName, inv.sessionId, inv.cloakColor);
            });
        });
        document.getElementById('btn-mp-arena-decline-inv')?.addEventListener('click', () => {
            const gid = this.activeArenaGameId;
            if (!gid) return;
            const inv = this.pendingArenaInvites.get(gid);
            if (!inv) return;
            this.pendingArenaInvites.delete(gid);
            this.renderArenaIncomingInvite();
            this.callbacks.onSandSketchInviteHandled?.();
            this.callbacks.sendMinigameMsg?.(inv.fromUserId, gid, {
                kind: 'invite_decline',
                sessionId: inv.sessionId,
            });
        });
        this.btnMpPrimary?.addEventListener('click', () => {
            if (!this.activeArenaGameId) return;
            this.audio.init();
            this.mpGames.get(this.activeArenaGameId)?.handlePrimaryAction?.();
        });
        this.btnMpSecondary?.addEventListener('click', () => {
            if (!this.activeArenaGameId) return;
            this.audio.init();
            this.mpGames.get(this.activeArenaGameId)?.handleSecondaryAction?.();
        });

        // Leaderboard controls
        this.elBoardPickerBtn?.addEventListener('click', (e) => {
            e.stopPropagation();
            this.setBoardMobileMenuOpen(!this.boardMobileMenuOpen);
        });
        this.screenBoard?.addEventListener('click', (e) => {
            if (!this.boardMobileMenuOpen) return;
            const target = e.target as HTMLElement | null;
            if (!target?.closest('#btn-board-mobile-picker') && !target?.closest('#console-board-mobile-menu')) {
                this.setBoardMobileMenuOpen(false);
            }
        });
        this.btnBoardPlay?.addEventListener('click', () => {
            navigator.vibrate?.(6);
            this.audio.init();
            this.setBoardMobileMenuOpen(false);
            this.launchGame(this.boardGameId);
        });
        this.btnBoardRefresh?.addEventListener('click', () => {
            void this.refreshLeaderboard();
        });
        this.btnSortBest?.addEventListener('click', () => {
            if (this.boardSort !== 'best') {
                this.boardSort = 'best';
                this.btnSortBest?.classList.add('is-active');
                this.btnSortRecent?.classList.remove('is-active');
                syncSlidingThumb(this.btnSortBest?.parentElement, this.btnSortBest, true);
                animatePanelReveal(this.elBoardList);
                void this.refreshLeaderboard();
            }
        });
        this.btnSortRecent?.addEventListener('click', () => {
            if (this.boardSort !== 'recent') {
                this.boardSort = 'recent';
                this.btnSortRecent?.classList.add('is-active');
                this.btnSortBest?.classList.remove('is-active');
                syncSlidingThumb(this.btnSortRecent?.parentElement, this.btnSortRecent, true);
                animatePanelReveal(this.elBoardList);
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
        const fill = this.lanternTierFills[stats.nextTier] ?? '#F8CC5C';
        const name = this.lanternTierNames[stats.nextTier] ?? 'Sunmote';
        if (this.ldNextSwatch) {
            this.ldNextSwatch.style.background = fill;
        }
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

        if (this.ldOverSyncNote) this.ldOverSyncNote.textContent = 'Syncing…';
        const status = await this.submitOrQueueScore(
            'lantern_drop',
            stats.score,
            stats.merges,
            stats.maxTier,
        );
        if (this.ldOverSyncNote) {
            this.ldOverSyncNote.textContent = this.formatSyncNote(status);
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
            const msg = offlineManager.isOnline()
                ? 'No one else in your room'
                : 'Offline · Sketch solo below';
            this.ssPeerList.innerHTML = `
                <div class="text-[11.5px] text-[#fcf8ee]/42 py-1">
                    ${msg}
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

        if (score > 0) {
            await this.submitOrQueueScore('sand_sketch', score, roundsWon, 0);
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
        if (this.psReadyStats) {
            this.psReadyStats.innerHTML = this.buildReadyStatsHtml('pier_stack');
        }
        if (this.soloReadyStats && this.activeSoloGameId) {
            this.soloReadyStats.innerHTML = this.buildReadyStatsHtml(this.activeSoloGameId);
        }
    }

    // -------------------------------------------------------------------------
    // Shared Solo Arcade (Tide Slide, Drift Break, Drift Fit)
    // -------------------------------------------------------------------------

    private prepareSoloArcadeHeader(gameId: SoloArcadeGameId): void {
        const def = CONSOLE_GAMES.find((g) => g.id === gameId);
        if (!def) return;
        if (this.soloReadyTitle) this.soloReadyTitle.textContent = def.title;
        if (this.soloReadySub) this.soloReadySub.textContent = def.subtitle;
        if (this.soloViewport) {
            this.soloViewport.dataset.activeGame = gameId;
            this.soloViewport.style.backgroundColor =
                gameId === 'drift_break' ? '#EFF5F7' : '#F6F4EE';
        }
        if (this.soloReadyIcon) {
            const emblem = CONSOLE_CARTRIDGE_EMBLEMS[def.iconKey];
            this.soloReadyIcon.className = 'w-14 h-14 rounded-2xl bg-[#fcf8ee]/[0.07] border border-[#e9c983]/32 flex items-center justify-center mb-3.5';
            this.soloReadyIcon.style.color = '';
            this.soloReadyIcon.innerHTML = `<span class="w-11 h-11 block">${emblem ?? CONSOLE_ICONS[def.iconKey]}</span>`;
        }
        if (this.soloReadyStats) {
            this.soloReadyStats.innerHTML = this.buildReadyStatsHtml(gameId);
        }
        this.soloHud?.classList.add('hidden');
        this.soloOverOverlay?.classList.add('hidden');
        this.soloReadyOverlay?.classList.remove('hidden');
        this.btnSoloGuide?.classList.toggle('hidden', !hasInteractiveGuide(gameId));
    }

    private ensureSoloArcadeInitialized(gameId: SoloArcadeGameId): Promise<SoloCanvasGame | null> {
        const existing = this.soloGames.get(gameId);
        if (existing) return Promise.resolve(existing);
        if (!this.soloCanvas || this.disposed) return Promise.resolve(null);
        const pending = this.soloLoadPromises.get(gameId);
        if (pending) return pending;

        const cbs = {
            onSnapshot: (snap: SoloHudSnapshot) => {
                if (this.activeSoloGameId === gameId) {
                    this.renderSoloArcadeSnapshot(snap);
                }
            },
            onGameOver: (res: SoloGameOverResult) => {
                void this.handleSoloArcadeGameOver(gameId, res);
            },
        };

        const loader = (async (): Promise<SoloCanvasGame | null> => {
            if (!this.soloCanvas || this.disposed) return null;
            let instance: SoloCanvasGame;
            if (gameId === 'tide_slide') {
                const { TideSlideGame } = await import('../minigames/TideSlideGame');
                instance = new TideSlideGame(this.soloCanvas, this.audio, cbs);
            } else if (gameId === 'drift_break') {
                const { DriftBreakGame } = await import('../minigames/DriftBreakGame');
                instance = new DriftBreakGame(this.soloCanvas, this.audio, cbs);
            } else {
                const { DriftFitGame } = await import('../minigames/DriftFitGame');
                instance = new DriftFitGame(this.soloCanvas, this.audio, cbs);
            }
            if (this.disposed) {
                instance.dispose();
                return null;
            }
            this.soloGames.set(gameId, instance);
            return instance;
        })().catch(() => {
            this.soloLoadPromises.delete(gameId);
            return null;
        });

        this.soloLoadPromises.set(gameId, loader);
        return loader;
    }

    private renderSoloArcadeSnapshot(snap: SoloHudSnapshot): void {
        if (this.soloScore) this.soloScore.textContent = snap.score.toLocaleString();
        const hasA = Boolean(snap.primaryStatValue);
        this.soloStatASep?.classList.toggle('hidden', !hasA);
        this.soloStatA?.classList.toggle('hidden', !hasA);
        if (this.soloStatA && hasA) {
            this.soloStatA.textContent = snap.primaryStatLabel
                ? `${snap.primaryStatLabel} ${snap.primaryStatValue}`
                : snap.primaryStatValue!;
        }
        const hasB = Boolean(snap.secondaryStatValue);
        this.soloStatBSep?.classList.toggle('hidden', !hasB);
        this.soloStatB?.classList.toggle('hidden', !hasB);
        if (this.soloStatB && hasB) {
            this.soloStatB.textContent = snap.secondaryStatLabel
                ? `${snap.secondaryStatLabel} ${snap.secondaryStatValue}`
                : snap.secondaryStatValue!;
        }
        const showAct = Boolean(snap.actionLabel) && snap.state === 'playing';
        this.btnSoloAction?.classList.toggle('hidden', !showAct);
        if (this.btnSoloAction && snap.actionLabel) {
            this.btnSoloAction.textContent = snap.actionLabel;
            this.btnSoloAction.disabled = Boolean(snap.actionDisabled);
        }

        this.soloReadyOverlay?.classList.toggle('hidden', snap.state !== 'ready');
        this.soloOverOverlay?.classList.toggle('hidden', snap.state !== 'gameover');
        this.soloHud?.classList.toggle('hidden', snap.state === 'ready');
        this.soloHud?.classList.toggle('flex', snap.state !== 'ready');
        if (snap.state === 'gameover') {
            this.springReveal(this.soloOverOverlay);
        }
    }

    private async handleSoloArcadeGameOver(
        gameId: SoloArcadeGameId,
        res: SoloGameOverResult,
    ): Promise<void> {
        const prev = this.callbacks.getGameRecord(gameId);
        const isNewLocalBest = res.score > prev.bestScore && res.score > 0;
        if (isNewLocalBest) this.audio.playMilestoneCue();

        if (this.soloOverScore) this.soloOverScore.textContent = res.score.toLocaleString();
        if (this.soloOverALabel) this.soloOverALabel.textContent = res.overMetricALabel;
        if (this.soloOverAVal) this.soloOverAVal.textContent = res.overMetricAValue;
        if (this.soloOverBLabel) this.soloOverBLabel.textContent = res.overMetricBLabel;
        if (this.soloOverBVal) this.soloOverBVal.textContent = res.overMetricBValue;
        this.soloOverBestBadge?.classList.toggle('hidden', !isNewLocalBest);
        this.soloOverBestBadge?.classList.toggle('inline-flex', isNewLocalBest);
        if (this.soloOverSyncNote) this.soloOverSyncNote.textContent = 'Syncing…';

        const status = await this.syncSimpleMinigameScore(gameId, res.score, res.metricA, res.metricB);
        if (this.soloOverSyncNote) {
            this.soloOverSyncNote.textContent = this.formatSyncNote(status);
        }
    }

    // -------------------------------------------------------------------------
    // Pier Stack, Tide Sort & Tide Flood UI Sync
    // -------------------------------------------------------------------------

    private renderPierStackStats(stats: PierStackStats): void {
        if (this.psScore) this.psScore.textContent = stats.score.toLocaleString();
        if (this.psHeight) this.psHeight.textContent = String(stats.height);
        if (this.psStreakPill) {
            const show = stats.streak >= 2;
            this.psStreakPill.classList.toggle('hidden', !show);
            this.psStreakPill.classList.toggle('inline-flex', show);
            if (show) this.psStreakPill.textContent = `Perfect ×${stats.streak}`;
        }
    }

    private renderPierStackState(state: PierStackState): void {
        this.psReadyOverlay?.classList.toggle('hidden', state !== 'ready');
        this.psGameOverOverlay?.classList.toggle('hidden', state !== 'gameover');
        this.psHud?.classList.toggle('hidden', state === 'ready');
        this.psHud?.classList.toggle('flex', state !== 'ready');
        if (state === 'gameover') {
            this.springReveal(this.psGameOverOverlay);
        }
    }

    private async handlePierStackGameOver(stats: PierStackStats): Promise<void> {
        const prev = this.callbacks.getGameRecord('pier_stack');
        const isNewLocalBest = stats.score > prev.bestScore && stats.score > 0;
        if (isNewLocalBest) this.audio.playMilestoneCue();

        if (this.psOverScore) this.psOverScore.textContent = stats.score.toLocaleString();
        if (this.psOverHeight) this.psOverHeight.textContent = String(stats.height);
        if (this.psOverPerfects) this.psOverPerfects.textContent = String(stats.perfects);
        this.psOverBestBadge?.classList.toggle('hidden', !isNewLocalBest);
        this.psOverBestBadge?.classList.toggle('inline-flex', isNewLocalBest);
        if (this.psOverSyncNote) this.psOverSyncNote.textContent = 'Syncing…';

        const status = await this.syncSimpleMinigameScore(
            'pier_stack',
            stats.score,
            stats.height,
            stats.perfects,
        );
        if (this.psOverSyncNote) {
            this.psOverSyncNote.textContent = this.formatSyncNote(status);
        }
    }

    private renderTideSortStats(stats: TideSortStats): void {
        if (this.tsLevel) this.tsLevel.textContent = String(stats.level);
        if (this.tsMoves) this.tsMoves.textContent = String(stats.moves);
        if (this.tsScore) this.tsScore.textContent = stats.score.toLocaleString();
        if (this.btnTsUndo) this.btnTsUndo.disabled = !stats.canUndo;
        if (this.tsClearTitle) this.tsClearTitle.textContent = `Level ${stats.level} Clear`;
        if (this.tsClearSub) {
            this.tsClearSub.textContent = `${stats.moves} moves · Total ${stats.score.toLocaleString()} pts`;
        }
    }

    private renderTideSortState(state: TideSortState): void {
        const showClear = state === 'level_clear';
        this.tsClearOverlay?.classList.toggle('hidden', !showClear);
        if (showClear) this.springReveal(this.tsClearOverlay);
    }

    private renderTideFloodStats(stats: TideFloodStats): void {
        if (this.tfBoard) this.tfBoard.textContent = String(stats.boardNum);
        if (this.tfMoves) this.tfMoves.textContent = `${stats.movesUsed}/${stats.maxMoves}`;
        if (this.tfScore) this.tfScore.textContent = stats.score.toLocaleString();
        this.tfSwatches?.querySelectorAll<HTMLButtonElement>('[data-tf-color]').forEach((btn) => {
            const isCurrent = Number(btn.dataset.tfColor) === stats.activeColor;
            btn.classList.toggle('ring-2', isCurrent);
            btn.classList.toggle('ring-white', isCurrent);
            btn.classList.toggle('opacity-45', isCurrent);
            btn.classList.toggle('ring-1', !isCurrent);
            btn.classList.toggle('ring-white/25', !isCurrent);
        });
        if (this.tfEndSub) {
            this.tfEndSub.textContent = `Board ${stats.boardNum} · ${stats.movesUsed}/${stats.maxMoves} moves · ${stats.score.toLocaleString()} pts`;
        }
    }

    private renderTideFloodState(state: TideFloodState): void {
        this.tideFloodLastState = state;
        const showEnd = state === 'won' || state === 'lost';
        this.tfEndOverlay?.classList.toggle('hidden', !showEnd);
        if (showEnd) {
            if (this.tfEndKicker) this.tfEndKicker.textContent = state === 'won' ? 'Unified' : 'Tide Receded';
            if (this.tfEndTitle) this.tfEndTitle.textContent = state === 'won' ? 'Board Cleared' : 'Out of Moves';
            if (this.btnTfAction) this.btnTfAction.textContent = state === 'won' ? 'Next Board' : 'Try Again';
            this.springReveal(this.tfEndOverlay);
        }
    }

    // -------------------------------------------------------------------------
    // Shared 2P Arena (Shell Smash, Tide Flip, Pearl Four, Tide Fleet)
    // -------------------------------------------------------------------------

    private loadSavedBotDifficulty(): void {
        try {
            const raw = localStorage.getItem('lowtide_bot_difficulty_v1');
            if (raw === 'easy' || raw === 'medium' || raw === 'hard') {
                this.botDifficulty = raw;
            }
        } catch {
            // ignore storage errors
        }
        this.syncBotDifficultyButtons();
    }

    private setBotDifficulty(next: BotDifficulty): void {
        this.botDifficulty = next;
        try {
            localStorage.setItem('lowtide_bot_difficulty_v1', next);
        } catch {
            // ignore storage errors
        }
        this.syncBotDifficultyButtons();
    }

    private syncBotDifficultyButtons(): void {
        document
            .querySelectorAll<HTMLButtonElement>('#mp-arena-bot-diff [data-bot-diff]')
            .forEach((btn) => {
                const active = btn.dataset.botDiff === this.botDifficulty;
                btn.classList.toggle('bg-white/16', active);
                btn.classList.toggle('text-[#f5f5f7]', active);
                btn.classList.toggle('font-semibold', active);
                btn.classList.toggle('text-white/70', !active);
                btn.classList.toggle('font-medium', !active);
            });
    }

    private prepareArenaLobbyHeader(gameId: ArenaGameId): void {
        const def = CONSOLE_GAMES.find((g) => g.id === gameId);
        if (!def) return;
        if (this.mpLobbyTitle) this.mpLobbyTitle.textContent = def.title;
        if (this.mpLobbyNote) this.mpLobbyNote.textContent = def.subtitle;
        if (this.mpViewport) {
            this.mpViewport.dataset.activeGame = gameId;
            this.mpViewport.style.backgroundColor =
                gameId === 'shell_smash'
                    ? '#EFF5F7'
                    : gameId === 'pearl_four' || gameId === 'rune_guess' || gameId === 'drift_dots'
                      ? '#F6F4EE'
                      : '#F5F1E8';
        }
        if (this.mpLobbyIcon) {
            const emblem = CONSOLE_CARTRIDGE_EMBLEMS[def.iconKey];
            this.mpLobbyIcon.className = 'w-12 h-12 rounded-xl bg-[#fcf8ee]/[0.07] border border-[#e9c983]/30 flex items-center justify-center shrink-0';
            this.mpLobbyIcon.style.color = '';
            this.mpLobbyIcon.innerHTML = `<span class="w-10 h-10 block">${emblem ?? CONSOLE_ICONS[def.iconKey]}</span>`;
        }
        if (this.mpStatus) this.mpStatus.textContent = def.title;
        this.mpScoreSep?.classList.add('hidden');
        this.mpScore?.classList.add('hidden');
        this.btnMpPrimary?.classList.add('hidden');
        this.btnMpSecondary?.classList.add('hidden');
        this.mpStateOverlay?.classList.add('hidden');
        this.mpLobbyOverlay?.classList.remove('hidden');
        this.btnMpGuide?.classList.toggle('hidden', !hasInteractiveGuide(gameId));
    }

    private ensureArenaGameInitialized(gameId: ArenaGameId): Promise<MultiplayerCanvasGame | null> {
        const existing = this.mpGames.get(gameId);
        if (existing) return Promise.resolve(existing);
        if (!this.mpCanvas || this.disposed) return Promise.resolve(null);
        const pending = this.mpLoadPromises.get(gameId);
        if (pending) return pending;

        const cbs = {
            getSelfUser: () => {
                const u = this.callbacks.getSessionUser();
                const { cloakId } = this.callbacks.getAppearance();
                return { userId: u.userId, displayName: u.displayName, cloakColor: cloakId };
            },
            sendPeerMsg: (toUserId: string, payload: Record<string, unknown>) => {
                this.callbacks.sendMinigameMsg?.(toUserId, gameId, payload);
            },
            onSnapshot: (snap: MultiplayerHudSnapshot) => {
                if (this.activeArenaGameId === gameId) {
                    this.renderArenaSnapshot(gameId, snap);
                }
            },
            onMatchFinish: (score: number, won: boolean) => {
                void this.syncSimpleMinigameScore(gameId, score, won ? 1 : 0, 0);
            },
        };

        const loader = (async (): Promise<MultiplayerCanvasGame | null> => {
            if (!this.mpCanvas || this.disposed) return null;
            let instance: MultiplayerCanvasGame;
            if (gameId === 'shell_smash') {
                const { ShellSmashGame } = await import('../minigames/ShellSmashGame');
                instance = new ShellSmashGame(this.mpCanvas, this.audio, cbs);
            } else if (gameId === 'tide_flip') {
                const { TideFlipGame } = await import('../minigames/TideFlipGame');
                instance = new TideFlipGame(this.mpCanvas, this.audio, cbs);
            } else if (gameId === 'pearl_four') {
                const { PearlFourGame } = await import('../minigames/PearlFourGame');
                instance = new PearlFourGame(this.mpCanvas, this.audio, cbs);
            } else if (gameId === 'tide_fleet') {
                const { TideFleetGame } = await import('../minigames/TideFleetGame');
                instance = new TideFleetGame(this.mpCanvas, this.audio, cbs);
            } else if (gameId === 'rune_guess') {
                const { RuneGuessGame } = await import('../minigames/RuneGuessGame');
                instance = new RuneGuessGame(this.mpCanvas, this.audio, cbs);
            } else if (gameId === 'drift_dots') {
                const { DriftDotsGame } = await import('../minigames/DriftDotsGame');
                instance = new DriftDotsGame(this.mpCanvas, this.audio, cbs);
            } else {
                const { DriftCheckersGame } = await import('../minigames/DriftCheckersGame');
                instance = new DriftCheckersGame(this.mpCanvas, this.audio, cbs);
            }
            if (this.disposed) {
                instance.dispose();
                return null;
            }
            this.mpGames.set(gameId, instance);
            return instance;
        })().catch(() => {
            this.mpLoadPromises.delete(gameId);
            return null;
        });

        this.mpLoadPromises.set(gameId, loader);
        return loader;
    }

    private renderArenaIncomingInvite(): void {
        if (!this.mpIncomingBox || !this.mpIncomingText) return;
        const gid = this.activeArenaGameId;
        const inv = gid ? this.pendingArenaInvites.get(gid) : null;
        if (!inv) {
            this.mpIncomingBox.classList.add('hidden');
            return;
        }
        const title = CONSOLE_GAMES.find((g) => g.id === gid)?.title ?? 'a match';
        this.mpIncomingText.textContent = `${inv.fromName} invited you to ${title}`;
        this.mpIncomingBox.classList.remove('hidden');
    }

    private renderArenaPeers(): void {
        if (!this.mpPeerList) return;
        const gid = this.activeArenaGameId;
        const peers = this.callbacks.getOnlinePeers?.() ?? [];
        if (peers.length === 0) {
            const msg = offlineManager.isOnline()
                ? 'No one else in your room'
                : 'Offline · Play vs Bot below';
            this.mpPeerList.innerHTML = `
                <div class="text-[11.5px] text-[#fcf8ee]/42 py-1">
                    ${msg}
                </div>
            `;
            return;
        }
        this.mpPeerList.innerHTML = peers
            .map((p) => {
                const swatch = getCloakSwatchHex(p.cloakColor);
                return `
                    <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/[0.06] border border-white/10">
                        <div class="flex items-center gap-2 min-w-0">
                            <span class="w-2.5 h-2.5 rounded-full shrink-0 ring-1 ring-white/25" style="background:${swatch}"></span>
                            <span class="text-[12.5px] font-medium text-[#f5f5f7] truncate">${escapeHtml(p.displayName)}</span>
                        </div>
                        <button type="button" data-arena-invite="${escapeHtml(p.userId)}"
                            class="h-7 px-3 rounded-full bg-[#f5f5f7] text-[#111318] text-[11.5px] font-semibold cursor-pointer shrink-0">
                            Invite
                        </button>
                    </div>
                `;
            })
            .join('');

        this.mpPeerList.querySelectorAll<HTMLButtonElement>('[data-arena-invite]').forEach((btn) => {
            btn.addEventListener('click', () => {
                if (!gid) return;
                const uid = btn.dataset.arenaInvite;
                const peer = peers.find((p) => p.userId === uid);
                if (!peer) return;
                navigator.vibrate?.(6);
                this.audio.init();
                void this.ensureArenaGameInitialized(gid).then((game) => {
                    game?.invitePeer(peer);
                });
            });
        });
    }

    private renderArenaSnapshot(gameId: ArenaGameId, snap: MultiplayerHudSnapshot): void {
        const isLobby = snap.phase === 'lobby';
        const isOverlay = snap.phase === 'inviting' || snap.phase === 'ended';

        this.mpLobbyOverlay?.classList.toggle('hidden', !isLobby);
        this.mpStateOverlay?.classList.toggle('hidden', !isOverlay);

        if (isLobby) {
            this.prepareArenaLobbyHeader(gameId);
            this.renderArenaPeers();
            this.renderArenaIncomingInvite();
            if (snap.bannerSub && this.mpLobbyNote) {
                this.mpLobbyNote.textContent = snap.bannerSub;
            }
        }

        if (this.mpStatus) this.mpStatus.textContent = snap.statusText;
        const hasScore = Boolean(snap.scoreText);
        this.mpScoreSep?.classList.toggle('hidden', !hasScore);
        this.mpScore?.classList.toggle('hidden', !hasScore);
        if (this.mpScore && hasScore) this.mpScore.textContent = snap.scoreText;

        const showPrimary = Boolean(snap.actionLabel) && snap.phase === 'playing';
        this.btnMpPrimary?.classList.toggle('hidden', !showPrimary);
        if (this.btnMpPrimary && snap.actionLabel) {
            this.btnMpPrimary.textContent = snap.actionLabel;
        }
        const showSecondary = Boolean(snap.secondaryActionLabel) && snap.phase === 'playing';
        this.btnMpSecondary?.classList.toggle('hidden', !showSecondary);
        if (this.btnMpSecondary && snap.secondaryActionLabel) {
            this.btnMpSecondary.textContent = snap.secondaryActionLabel;
        }

        if (isOverlay && this.mpStateTitle && this.mpStateSub && this.mpStateActions) {
            this.mpStateTitle.textContent =
                snap.bannerTitle ?? (snap.phase === 'inviting' ? 'Invite Sent' : 'Match Complete');
            this.mpStateSub.textContent = snap.bannerSub ?? '';
            if (snap.phase === 'inviting') {
                this.mpStateActions.innerHTML = `
                    <button type="button" data-mp-act="cancel" class="h-9 px-5 rounded-full bg-white/12 text-[#f5f5f7] text-[12.5px] font-medium cursor-pointer">
                        Cancel
                    </button>
                `;
            } else {
                this.mpStateActions.innerHTML = `
                    ${
                        snap.canRematch
                            ? `<button type="button" data-mp-act="rematch" class="console-primary-pill h-10 px-5 text-[12.5px] font-semibold cursor-pointer">Play Again</button>`
                            : ''
                    }
                    <button type="button" data-mp-act="lobby" class="h-10 px-4 rounded-full bg-white/12 text-[#f5f5f7] text-[12.5px] font-medium cursor-pointer">
                        Lobby
                    </button>
                `;
            }
            this.mpStateActions.querySelector<HTMLButtonElement>('[data-mp-act="cancel"]')?.addEventListener('click', () => {
                this.mpGames.get(gameId)?.leaveMatch(true);
            });
            this.mpStateActions.querySelector<HTMLButtonElement>('[data-mp-act="rematch"]')?.addEventListener('click', () => {
                this.mpGames.get(gameId)?.requestRematch();
            });
            this.mpStateActions.querySelector<HTMLButtonElement>('[data-mp-act="lobby"]')?.addEventListener('click', () => {
                this.mpGames.get(gameId)?.leaveMatch(true);
            });
        }
    }

    private saveLevelProgress(
        gameId: ConsoleGameId,
        currentLevel: number,
        unlockedLevel: number,
    ): void {
        const prev = this.callbacks.getGameRecord(gameId);
        const cur = Math.max(1, Math.floor(currentLevel));
        const maxU = Math.max(prev.maxUnlockedLevel ?? 1, Math.floor(unlockedLevel), cur);
        this.callbacks.onGameRecordUpdated(gameId, {
            ...prev,
            currentLevel: cur,
            maxUnlockedLevel: maxU,
        });
    }

    private openLevelSelector(gameId: 'tide_sort' | 'tide_flood'): void {
        const rec = this.callbacks.getGameRecord(gameId);
        const cur = rec.currentLevel ?? 1;
        const maxUnlocked = Math.max(rec.maxUnlockedLevel ?? 1, cur);
        const totalShown = Math.max(15, maxUnlocked + 3);
        const overlay = gameId === 'tide_sort' ? this.tsLevelsOverlay : this.tfLevelsOverlay;
        const grid = gameId === 'tide_sort' ? this.tsLevelsGrid : this.tfLevelsGrid;
        if (!overlay || !grid) return;

        grid.innerHTML = Array.from({ length: totalShown }, (_, i) => {
            const lvl = i + 1;
            const isCurrent = lvl === cur;
            const isCleared = lvl < maxUnlocked;
            const cls = isCurrent
                ? 'bg-[#f5f5f7] text-[#111318] font-semibold border-white'
                : isCleared
                  ? 'bg-white/14 text-[#f5f5f7] border-white/20 hover:bg-white/22'
                  : 'bg-white/[0.06] text-white/75 border-white/10 hover:bg-white/14';
            return `
                <button type="button" data-pick-level="${lvl}"
                    class="h-9 rounded-xl border text-[12.5px] tabular-nums cursor-pointer transition ${cls}">
                    ${lvl}
                </button>
            `;
        }).join('');

        grid.querySelectorAll<HTMLButtonElement>('[data-pick-level]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const lvl = Number(btn.dataset.pickLevel);
                if (!Number.isFinite(lvl) || lvl < 1) return;
                overlay.classList.add('hidden');
                navigator.vibrate?.(5);
                this.audio.init();
                if (gameId === 'tide_sort') {
                    this.tideSortGame?.startLevel(lvl, false);
                } else {
                    this.tideFloodGame?.startBoard(lvl, false);
                }
            });
        });

        overlay.classList.remove('hidden');
        this.springReveal(overlay);
    }

    private async syncSimpleMinigameScore(
        gameId: ConsoleGameId,
        score: number,
        metricA: number,
        metricB: number,
    ): Promise<'synced' | 'record_synced' | 'queued' | 'local_guest' | 'skipped'> {
        const prev = this.callbacks.getGameRecord(gameId);
        const nowIso = new Date().toISOString();
        const updatedRecord: LocalMinigameRecord = {
            bestScore: Math.max(prev.bestScore, score),
            bestDistance: score >= prev.bestScore ? Math.max(prev.bestDistance, metricA) : prev.bestDistance,
            bestSunmotes: score >= prev.bestScore ? Math.max(prev.bestSunmotes, metricB) : prev.bestSunmotes,
            recentScore: score,
            recentDistance: metricA,
            recentSunmotes: metricB,
            recentPlayedAt: nowIso,
            currentLevel: prev.currentLevel ?? 1,
            maxUnlockedLevel: prev.maxUnlockedLevel ?? 1,
        };
        this.callbacks.onGameRecordUpdated(gameId, updatedRecord);
        this.syncBestDisplays();

        return this.submitOrQueueScore(gameId, score, metricA, metricB);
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

        if (this.elOverSyncNote) this.elOverSyncNote.textContent = 'Syncing…';
        const status = await this.submitOrQueueScore(
            'tide_runner',
            result.score,
            result.distance,
            result.sunmotes,
        );
        if (this.elOverSyncNote) {
            this.elOverSyncNote.textContent = this.formatSyncNote(status);
        }
    }

    // -------------------------------------------------------------------------
    // Friends Leaderboard
    // -------------------------------------------------------------------------

    private async refreshLeaderboard(): Promise<void> {
        if (!this.elBoardList || this.loadingBoard) return;
        this.renderBoardSyncBanner();
        const { userId, displayName } = this.callbacks.getSessionUser();
        const cachedUserId = this.callbacks.getCachedUserId?.() ?? null;
        const effectiveUserId = userId ?? cachedUserId;
        const localRec = this.callbacks.getGameRecord(this.boardGameId);
        const { cloakId } = this.callbacks.getAppearance();

        const buildOfflineEntries = (fallbackUid: string): MinigameLeaderboardEntry[] => {
            const cached = loadCachedLeaderboard(effectiveUserId, this.boardGameId);
            if (!cached || cached.length === 0) {
                return [
                    {
                        userId: fallbackUid,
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
                ];
            }
            const merged = cached.map((e) => {
                if (!e.isSelf) return e;
                const localTime = localRec.recentPlayedAt ? Date.parse(localRec.recentPlayedAt) : 0;
                const cachedTime = e.recentPlayedAt ? Date.parse(e.recentPlayedAt) : 0;
                const useLocalRecent = localTime >= cachedTime;
                return {
                    ...e,
                    highScore: Math.max(e.highScore, localRec.bestScore),
                    bestDistance:
                        localRec.bestScore >= e.highScore
                            ? Math.max(e.bestDistance, localRec.bestDistance)
                            : e.bestDistance,
                    bestSunmotes:
                        localRec.bestScore >= e.highScore
                            ? Math.max(e.bestSunmotes, localRec.bestSunmotes)
                            : e.bestSunmotes,
                    recentScore: useLocalRecent ? localRec.recentScore : e.recentScore,
                    recentDistance: useLocalRecent ? localRec.recentDistance : e.recentDistance,
                    recentSunmotes: useLocalRecent ? localRec.recentSunmotes : e.recentSunmotes,
                    recentPlayedAt: useLocalRecent ? localRec.recentPlayedAt : e.recentPlayedAt,
                };
            });
            merged.sort((a, b) => {
                if (this.boardSort === 'recent') {
                    const tA = a.recentPlayedAt ? Date.parse(a.recentPlayedAt) : 0;
                    const tB = b.recentPlayedAt ? Date.parse(b.recentPlayedAt) : 0;
                    if (tB !== tA) return tB - tA;
                    if (b.recentScore !== a.recentScore) return b.recentScore - a.recentScore;
                }
                if (b.highScore !== a.highScore) return b.highScore - a.highScore;
                if (b.bestDistance !== a.bestDistance) return b.bestDistance - a.bestDistance;
                if (a.isSelf !== b.isSelf) return a.isSelf ? -1 : 1;
                return a.displayName.localeCompare(b.displayName);
            });
            return merged;
        };

        if (!offlineManager.isOnline()) {
            const entries = buildOfflineEntries(effectiveUserId ?? 'local');
            const hasCachedFriends = entries.length > 1 || Boolean(loadCachedLeaderboard(effectiveUserId, this.boardGameId));
            if (this.elBoardStatus) {
                this.elBoardStatus.textContent = hasCachedFriends
                    ? 'Offline · Cached'
                    : 'Offline · Local';
            }
            this.renderLeaderboardRows(entries);
            return;
        }

        if (!userId) {
            const entries = buildOfflineEntries('local');
            if (this.elBoardStatus) {
                this.elBoardStatus.textContent = 'Sign in to compare';
            }
            this.renderLeaderboardRows(entries);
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
            const fallbackEntries = buildOfflineEntries(userId);
            const hasCachedFriends = Boolean(loadCachedLeaderboard(userId, this.boardGameId));
            if (this.elBoardStatus) {
                this.elBoardStatus.textContent = hasCachedFriends
                    ? 'Offline · Cached'
                    : error;
            }
            this.renderLeaderboardRows(fallbackEntries);
            return;
        }

        saveCachedLeaderboard(userId, this.boardGameId, entries);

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
        if (this.elBoardList) this.elBoardList.scrollTop = 0;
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
                const rankClass = rank === 1 && hasScore ? 'is-first' : '';
                const rowClass = entry.isSelf ? 'is-self' : '';
                const swatch = getCloakSwatchHex(entry.cloakColor);

                const recentAgo = formatRelativeTime(entry.recentPlayedAt);
                const recentScoreStr =
                    entry.recentScore > 0
                        ? `${entry.recentScore.toLocaleString()}${recentAgo ? ` · ${recentAgo}` : ''}`
                        : '—';

                return `
                    <div class="console-board-row flex items-center gap-3 px-3 py-2.5 ${rowClass}">
                        <div class="console-board-rank ${rankClass} w-7 h-7 rounded-full text-[11px] font-medium flex items-center justify-center shrink-0 tabular-nums leading-none">
                            ${rank}
                        </div>
                        <span class="w-2.5 h-2.5 rounded-full shrink-0 ring-1 ring-white/20" style="background:${swatch}"></span>
                        <div class="min-w-0 flex-1">
                            <div class="flex items-center gap-1.5 min-w-0">
                                <span class="text-[13.5px] font-medium text-[#fcf8ee] leading-tight truncate">${escapeHtml(entry.displayName)}</span>
                                ${entry.isSelf ? '<span class="w-1.5 h-1.5 rounded-full bg-[#e9c983]/85 shrink-0" title="You"></span>' : ''}
                            </div>
                            <div class="flex items-center gap-1 text-[11px] text-[#fcf8ee]/48 tabular-nums leading-none mt-1" title="Most Recent Run">
                                <span class="w-3 h-3 block opacity-70 shrink-0">${CONSOLE_ICONS.clock}</span>
                                <span class="truncate">${escapeHtml(recentScoreStr)}</span>
                            </div>
                        </div>
                        <div class="flex items-center gap-1.5 shrink-0 tabular-nums leading-none ${hasScore ? 'text-[#fcf8ee]' : 'text-[#fcf8ee]/30'}" title="Best Score">
                            <span class="w-3.5 h-3.5 block opacity-70 shrink-0">${CONSOLE_ICONS.trophy}</span>
                            <span class="text-[14px] font-semibold">${hasScore ? entry.highScore.toLocaleString() : '—'}</span>
                        </div>
                    </div>
                `;
            })
            .join('');
    }
}
