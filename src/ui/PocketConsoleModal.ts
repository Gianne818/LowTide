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

    // Swipe gesture tracking
    private pointerStartX = 0;
    private pointerStartY = 0;
    private pointerTracking = false;
    private swipeConsumed = false;

    private readonly handleResizeBound = (): void => {
        if (this.open && this.currentScreen() === 'play') {
            this.game?.resize();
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

        this.elBoardGames = document.getElementById('console-board-games');
        this.elBoardList = document.getElementById('console-leaderboard-list');
        this.elBoardStatus = document.getElementById('console-leaderboard-status');
        this.btnBoardRefresh = document.getElementById('btn-console-board-refresh') as HTMLButtonElement | null;
        this.btnSortBest = document.getElementById('btn-board-sort-best') as HTMLButtonElement | null;
        this.btnSortRecent = document.getElementById('btn-board-sort-recent') as HTMLButtonElement | null;

        this.iconFsExpand = document.getElementById('icon-fs-expand');
        this.iconFsCompress = document.getElementById('icon-fs-compress');

        this.bindEvents();
    }

    public isOpen(): boolean {
        return this.open;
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
            this.game?.setActive(false);
            window.removeEventListener('resize', this.handleResizeBound);
        }
    }

    public setFullscreen(next: boolean): void {
        if (!this.modal) return;
        this.fullscreen = next;
        this.modal.classList.toggle('console-fullscreen', next);
        this.iconFsExpand?.classList.toggle('hidden', next);
        this.iconFsCompress?.classList.toggle('hidden', !next);
        if (this.open && this.currentScreen() === 'play') {
            requestAnimationFrame(() => {
                this.game?.resize();
                window.setTimeout(() => {
                    if (this.open && this.currentScreen() === 'play') {
                        this.game?.resize();
                    }
                }, 60);
            });
        }
    }

    public handleKeyDown(e: KeyboardEvent): boolean {
        if (!this.open) return false;
        const screen = this.currentScreen();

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

        if (screen !== 'play' || !this.game) {
            return true;
        }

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

    public dispose(): void {
        this.disposed = true;
        window.removeEventListener('resize', this.handleResizeBound);
        window.clearTimeout(this.milestoneHideTimer);
        window.clearTimeout(this.scorePopTimer);
        this.game?.dispose();
        this.game = null;
        this.gameLoadPromise = null;
    }

    private launchGame(gameId: ConsoleGameId): void {
        this.activeGameId = gameId;
        this.boardGameId = gameId;
        this.syncBestDisplays();

        this.pushScreen('play');
        this.setFullscreen(true);

        void this.ensureGameInitialized().then((game) => {
            if (!game || this.disposed) return;
            const { cloakId, hairId } = this.callbacks.getAppearance();
            game.setAppearance(cloakId, hairId);
            if (!this.open || this.currentScreen() !== 'play') {
                game.setActive(false);
                return;
            }
            requestAnimationFrame(() => {
                if (this.disposed) return;
                game.resize();
                game.setActive(this.open && this.currentScreen() === 'play');
            });
        });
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
            this.game?.setActive(false);
        }
        if (top === 'home') {
            this.renderHomeLibrary();
        }
        this.applyScreenVisibility();
        if (top === 'home') this.springReveal(this.screenHome);
        if (top === 'play') {
            this.setFullscreen(true);
            this.game?.setActive(true);
            requestAnimationFrame(() => this.game?.resize());
        }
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
            this.game?.setActive(false);
        }
    }

    private renderHomeLibrary(): void {
        if (!this.elGameGrid) return;
        this.elGameGrid.innerHTML = CONSOLE_GAMES.map((g) => {
            const rec = this.callbacks.getGameRecord(g.id);
            const bestText = rec.bestScore > 0 ? rec.bestScore.toLocaleString() : '—';
            const recentText = rec.recentScore > 0 ? rec.recentScore.toLocaleString() : '—';
            return `
                <div class="rounded-2xl p-4 border border-white/10 bg-white/[0.05] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition hover:bg-white/[0.075]">
                    <div class="flex items-center justify-between gap-3">
                        <div class="flex items-center gap-3.5 min-w-0">
                            <div class="w-11 h-11 rounded-2xl bg-white/[0.09] border border-white/10 text-[#f5f5f7] flex items-center justify-center shrink-0">
                                <span class="w-5 h-5 block">${CONSOLE_ICONS.wave}</span>
                            </div>
                            <div class="min-w-0">
                                <h3 class="serif-title text-[22px] font-medium text-[#f5f5f7] leading-none tracking-[-0.02em] truncate">
                                    ${escapeHtml(g.title)}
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
            return `
                <button type="button" data-select-board-game="${g.id}"
                    class="console-tab-btn ${active ? 'is-active' : ''} h-9 px-3.5 rounded-full text-[12px] font-medium shrink-0 inline-flex items-center gap-1.5 leading-none cursor-pointer">
                    <span class="w-3.5 h-3.5 block opacity-80">${CONSOLE_ICONS.wave}</span>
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
            this.openLeaderboard(this.activeGameId);
        });
        document.getElementById('btn-tide-runner-view-board')?.addEventListener('click', () => {
            this.openLeaderboard(this.activeGameId);
        });
        document.getElementById('btn-tide-runner-fullscreen')?.addEventListener('click', () => {
            this.setFullscreen(!this.fullscreen);
        });
        document.getElementById('btn-tide-runner-exit-game')?.addEventListener('click', () => {
            this.screenStack = ['home'];
            this.setFullscreen(false);
            this.game?.setActive(false);
            this.renderHomeLibrary();
            this.applyScreenVisibility();
            this.springReveal(this.screenHome);
        });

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

        // Continuous swipe recognition directly on the 3D viewport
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

    private syncBestDisplays(): void {
        const rec = this.callbacks.getGameRecord(this.activeGameId);
        if (!this.elReadyStats) return;
        const bestText = rec.bestScore > 0 ? rec.bestScore.toLocaleString() : '—';
        const recentText = rec.recentScore > 0 ? rec.recentScore.toLocaleString() : '—';
        this.elReadyStats.innerHTML = `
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
        const prev = this.callbacks.getGameRecord(this.activeGameId);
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
        this.callbacks.onGameRecordUpdated(this.activeGameId, updatedRecord);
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
            this.activeGameId,
            result.score,
            result.distance,
            result.sunmotes,
        );
        if (res.error) {
            if (this.elOverSyncNote) this.elOverSyncNote.textContent = `Saved locally (${res.error})`;
            return;
        }
        if (typeof res.highScore === 'number' && res.highScore > updatedRecord.bestScore) {
            this.callbacks.onGameRecordUpdated(this.activeGameId, {
                ...updatedRecord,
                bestScore: res.highScore,
            });
            this.syncBestDisplays();
        }
        if (this.elOverSyncNote) {
            this.elOverSyncNote.textContent = res.isNewBest ? 'Record synced' : 'Synced';
        }
    }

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
