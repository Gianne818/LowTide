import { CLOAK_PALETTES, type CloakId, type HairId } from '../assets/palettes/cosmetics';
import type { AudioEngine } from '../environment/AudioEngine';
import {
    TIDE_RUNNER_GAME_ID,
    TideRunnerGame,
    type TideRunnerState,
    type TideRunnerStats,
} from '../minigames/TideRunnerGame';
import {
    fetchFriendsMinigameLeaderboard,
    submitMinigameScore,
    type MinigameLeaderboardEntry,
} from '../net/supabaseClient';

export interface PocketConsoleCallbacks {
    readonly onClose: () => void;
    readonly getAppearance: () => { cloakId: CloakId; hairId: HairId };
    readonly getSessionUser: () => { userId: string | null; displayName: string };
    readonly getLocalBestScore: () => number;
    readonly onLocalBestUpdated: (newBest: number) => void;
}

type ConsoleTab = 'play' | 'leaderboard';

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

export class PocketConsoleModal {
    private readonly modal: HTMLElement | null;
    private readonly tabPlayBtn: HTMLButtonElement | null;
    private readonly tabBoardBtn: HTMLButtonElement | null;
    private readonly panelPlay: HTMLElement | null;
    private readonly panelBoard: HTMLElement | null;

    private readonly canvas: HTMLCanvasElement | null;
    private readonly viewport: HTMLElement | null;
    private readonly overlayReady: HTMLElement | null;
    private readonly overlayGameOver: HTMLElement | null;
    private readonly hudBar: HTMLElement | null;

    private readonly elScore: HTMLElement | null;
    private readonly elDistance: HTMLElement | null;
    private readonly elSunmotes: HTMLElement | null;
    private readonly elSpeed: HTMLElement | null;
    private readonly elReadyBest: HTMLElement | null;

    private readonly elOverScore: HTMLElement | null;
    private readonly elOverDistance: HTMLElement | null;
    private readonly elOverSunmotes: HTMLElement | null;
    private readonly elOverBestBadge: HTMLElement | null;
    private readonly elOverSyncNote: HTMLElement | null;

    private readonly elBoardList: HTMLElement | null;
    private readonly elBoardStatus: HTMLElement | null;
    private readonly btnBoardRefresh: HTMLButtonElement | null;
    private readonly iconFsExpand: HTMLElement | null;
    private readonly iconFsCompress: HTMLElement | null;
    private readonly labelFs: HTMLElement | null;

    private readonly audio: AudioEngine;
    private readonly callbacks: PocketConsoleCallbacks;

    private game: TideRunnerGame | null = null;
    private activeTab: ConsoleTab = 'play';
    private open = false;
    private fullscreen = false;
    private loadingBoard = false;

    // Swipe gesture tracking
    private pointerStartX = 0;
    private pointerStartY = 0;
    private pointerTracking = false;
    private swipeConsumed = false;

    private readonly handleResizeBound = (): void => {
        if (this.open && this.activeTab === 'play') {
            this.game?.resize();
        }
    };

    constructor(audio: AudioEngine, callbacks: PocketConsoleCallbacks) {
        this.audio = audio;
        this.callbacks = callbacks;

        this.modal = document.getElementById('pocket-console-modal');
        this.tabPlayBtn = document.getElementById('btn-console-tab-play') as HTMLButtonElement | null;
        this.tabBoardBtn = document.getElementById('btn-console-tab-board') as HTMLButtonElement | null;
        this.panelPlay = document.getElementById('console-panel-play');
        this.panelBoard = document.getElementById('console-panel-board');

        this.canvas = document.getElementById('tide-runner-canvas') as HTMLCanvasElement | null;
        this.viewport = document.getElementById('tide-runner-viewport');
        this.overlayReady = document.getElementById('tide-runner-ready-overlay');
        this.overlayGameOver = document.getElementById('tide-runner-gameover-overlay');
        this.hudBar = document.getElementById('tide-runner-hud');

        this.elScore = document.getElementById('tide-runner-score');
        this.elDistance = document.getElementById('tide-runner-distance');
        this.elSunmotes = document.getElementById('tide-runner-sunmotes');
        this.elSpeed = document.getElementById('tide-runner-speed');
        this.elReadyBest = document.getElementById('tide-runner-ready-best');

        this.elOverScore = document.getElementById('tide-runner-over-score');
        this.elOverDistance = document.getElementById('tide-runner-over-distance');
        this.elOverSunmotes = document.getElementById('tide-runner-over-sunmotes');
        this.elOverBestBadge = document.getElementById('tide-runner-over-best-badge');
        this.elOverSyncNote = document.getElementById('tide-runner-over-sync-note');

        this.elBoardList = document.getElementById('console-leaderboard-list');
        this.elBoardStatus = document.getElementById('console-leaderboard-status');
        this.btnBoardRefresh = document.getElementById('btn-console-board-refresh') as HTMLButtonElement | null;
        this.iconFsExpand = document.getElementById('icon-fs-expand');
        this.iconFsCompress = document.getElementById('icon-fs-compress');
        this.labelFs = document.getElementById('label-tide-runner-fs');

        this.bindEvents();
    }

    public isOpen(): boolean {
        return this.open;
    }

    public setOpen(nextOpen: boolean): void {
        if (!this.modal) return;
        this.open = nextOpen;
        this.modal.classList.toggle('panel-visible', nextOpen);
        this.modal.classList.toggle('panel-hidden', !nextOpen);

        if (nextOpen) {
            this.ensureGameInitialized();
            const { cloakId, hairId } = this.callbacks.getAppearance();
            this.game?.setAppearance(cloakId, hairId);
            this.syncBestDisplays();
            this.setTab('play');
            requestAnimationFrame(() => {
                this.game?.resize();
                this.game?.setActive(this.open && this.activeTab === 'play');
            });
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
        if (this.labelFs) {
            this.labelFs.textContent = next ? 'Exit Full' : 'Full';
        }
        if (next && this.activeTab !== 'play') {
            this.setTab('play');
        }
        requestAnimationFrame(() => {
            this.game?.resize();
            window.setTimeout(() => {
                if (this.open && this.activeTab === 'play') {
                    this.game?.resize();
                }
            }, 60);
        });
    }

    public handleKeyDown(e: KeyboardEvent): boolean {
        if (!this.open) return false;
        if (e.key === 'Escape') {
            if (this.fullscreen) {
                e.preventDefault();
                this.setFullscreen(false);
                return true;
            }
            return false; // Let main.ts closeAllDrawers() handle Escape
        }
        if (this.activeTab !== 'play' || !this.game) {
            return true; // Block main world movement while console is open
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
        window.removeEventListener('resize', this.handleResizeBound);
        this.game?.dispose();
        this.game = null;
    }

    private ensureGameInitialized(): void {
        if (this.game || !this.canvas) return;
        const { cloakId, hairId } = this.callbacks.getAppearance();
        this.game = new TideRunnerGame(
            this.canvas,
            this.audio,
            {
                onStats: (stats) => this.renderStats(stats),
                onStateChange: (state) => this.renderState(state),
                onGameOver: (result) => void this.handleGameOver(result),
            },
            cloakId,
            hairId,
        );
    }

    private bindEvents(): void {
        document.getElementById('btn-close-pocket-console')?.addEventListener('click', () => {
            this.callbacks.onClose();
        });
        document.getElementById('btn-done-pocket-console')?.addEventListener('click', () => {
            this.callbacks.onClose();
        });

        this.tabPlayBtn?.addEventListener('click', () => this.setTab('play'));
        this.tabBoardBtn?.addEventListener('click', () => this.setTab('leaderboard'));

        document.getElementById('btn-tide-runner-start')?.addEventListener('click', () => {
            this.audio.init();
            this.ensureGameInitialized();
            this.game?.startRun();
        });
        document.getElementById('btn-tide-runner-retry')?.addEventListener('click', () => {
            this.audio.init();
            this.game?.startRun();
        });
        document.getElementById('btn-tide-runner-view-board')?.addEventListener('click', () => {
            this.setFullscreen(false);
            this.setTab('leaderboard');
        });
        document.getElementById('btn-console-fullscreen')?.addEventListener('click', () => {
            this.setFullscreen(!this.fullscreen);
        });
        document.getElementById('btn-tide-runner-fullscreen')?.addEventListener('click', () => {
            this.setFullscreen(!this.fullscreen);
        });
        this.btnBoardRefresh?.addEventListener('click', () => {
            void this.refreshLeaderboard();
        });

        // Console bezel D-pad & action buttons (pointerdown for crisp arcade response)
        const bindControl = (id: string, fn: () => void): void => {
            const btn = document.getElementById(id);
            btn?.addEventListener('pointerdown', (ev) => {
                ev.preventDefault();
                this.audio.init();
                this.ensureGameInitialized();
                fn();
            });
        };
        bindControl('btn-console-left', () => this.game?.moveLeft());
        bindControl('btn-console-right', () => this.game?.moveRight());
        bindControl('btn-console-up', () => this.game?.jump());
        bindControl('btn-console-down', () => this.game?.slide());
        bindControl('btn-console-a', () => this.game?.jump());
        bindControl('btn-console-b', () => this.game?.slide());

        // Swipe controls directly on the game viewport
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
                if (Math.max(absX, absY) < 24) return;

                this.swipeConsumed = true;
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

    private setTab(tab: ConsoleTab): void {
        this.activeTab = tab;
        const isPlay = tab === 'play';

        this.tabPlayBtn?.classList.toggle('is-active', isPlay);
        this.tabBoardBtn?.classList.toggle('is-active', !isPlay);
        this.tabPlayBtn?.setAttribute('aria-selected', String(isPlay));
        this.tabBoardBtn?.setAttribute('aria-selected', String(!isPlay));

        this.panelPlay?.classList.toggle('hidden', !isPlay);
        this.panelBoard?.classList.toggle('hidden', isPlay);

        if (isPlay) {
            this.game?.setActive(this.open);
            requestAnimationFrame(() => this.game?.resize());
        } else {
            if (this.fullscreen) this.setFullscreen(false);
            this.game?.setActive(false);
            void this.refreshLeaderboard();
        }
    }

    private syncBestDisplays(): void {
        const best = this.callbacks.getLocalBestScore();
        if (this.elReadyBest) {
            this.elReadyBest.textContent = best > 0 ? `Best: ${best.toLocaleString()}` : 'No record yet';
        }
    }

    private renderStats(stats: TideRunnerStats): void {
        if (this.elScore) this.elScore.textContent = stats.score.toLocaleString();
        if (this.elDistance) this.elDistance.textContent = `${stats.distance}m`;
        if (this.elSunmotes) this.elSunmotes.textContent = String(stats.sunmotes);
        if (this.elSpeed) this.elSpeed.textContent = `${stats.speedMultiplier.toFixed(1)}×`;
    }

    private renderState(state: TideRunnerState): void {
        this.overlayReady?.classList.toggle('hidden', state !== 'ready');
        this.overlayGameOver?.classList.toggle('hidden', state !== 'gameover');
        this.hudBar?.classList.toggle('hidden', state === 'ready');
    }

    private async handleGameOver(result: TideRunnerStats): Promise<void> {
        const prevBest = this.callbacks.getLocalBestScore();
        const isNewLocalBest = result.score > prevBest && result.score > 0;
        if (isNewLocalBest) {
            this.callbacks.onLocalBestUpdated(result.score);
            this.audio.playMilestoneCue();
        }
        this.syncBestDisplays();

        if (this.elOverScore) this.elOverScore.textContent = result.score.toLocaleString();
        if (this.elOverDistance) this.elOverDistance.textContent = `${result.distance}m`;
        if (this.elOverSunmotes) this.elOverSunmotes.textContent = String(result.sunmotes);
        this.elOverBestBadge?.classList.toggle('hidden', !isNewLocalBest);

        const { userId } = this.callbacks.getSessionUser();
        if (!userId) {
            if (this.elOverSyncNote) {
                this.elOverSyncNote.textContent = 'Saved locally · Sign in online to post to Friends Leaderboard';
            }
            return;
        }

        if (this.elOverSyncNote) {
            this.elOverSyncNote.textContent = 'Syncing score to Friends Leaderboard…';
        }
        const res = await submitMinigameScore(
            TIDE_RUNNER_GAME_ID,
            result.score,
            result.distance,
            result.sunmotes,
        );
        if (res.error) {
            if (this.elOverSyncNote) {
                this.elOverSyncNote.textContent = `Saved locally (${res.error})`;
            }
            return;
        }
        if (typeof res.highScore === 'number' && res.highScore > this.callbacks.getLocalBestScore()) {
            this.callbacks.onLocalBestUpdated(res.highScore);
            this.syncBestDisplays();
        }
        if (this.elOverSyncNote) {
            this.elOverSyncNote.textContent = res.isNewBest
                ? 'New top score synced with friends!'
                : 'Synced with Friends Leaderboard';
        }
    }

    private async refreshLeaderboard(): Promise<void> {
        if (!this.elBoardList || this.loadingBoard) return;
        const { userId, displayName } = this.callbacks.getSessionUser();
        const localBest = this.callbacks.getLocalBestScore();

        if (!userId) {
            const { cloakId } = this.callbacks.getAppearance();
            if (this.elBoardStatus) {
                this.elBoardStatus.textContent = 'Offline mode — sign in to compare top scores with your friends.';
            }
            this.renderLeaderboardRows([
                {
                    userId: 'local',
                    displayName: displayName || 'You',
                    cloakColor: cloakId,
                    highScore: localBest,
                    bestDistance: 0,
                    bestSunmotes: 0,
                    updatedAt: null,
                    isSelf: true,
                },
            ]);
            return;
        }

        this.loadingBoard = true;
        if (this.btnBoardRefresh) this.btnBoardRefresh.disabled = true;
        if (this.elBoardStatus) this.elBoardStatus.textContent = 'Loading friends’ top scores…';

        // If player has a local high score not yet synced, ensure it's submitted first
        if (localBest > 0) {
            await submitMinigameScore(TIDE_RUNNER_GAME_ID, localBest, 0, 0);
        }

        const { entries, error } = await fetchFriendsMinigameLeaderboard(userId, TIDE_RUNNER_GAME_ID);
        this.loadingBoard = false;
        if (this.btnBoardRefresh) this.btnBoardRefresh.disabled = false;

        if (error) {
            if (this.elBoardStatus) {
                this.elBoardStatus.textContent = `Could not load leaderboard: ${error}`;
            }
            const { cloakId } = this.callbacks.getAppearance();
            this.renderLeaderboardRows([
                {
                    userId,
                    displayName: displayName || 'You',
                    cloakColor: cloakId,
                    highScore: localBest,
                    bestDistance: 0,
                    bestSunmotes: 0,
                    updatedAt: null,
                    isSelf: true,
                },
            ]);
            return;
        }

        // Sync local best up if cloud has a higher score
        const selfRow = entries.find((e) => e.isSelf);
        if (selfRow && selfRow.highScore > localBest) {
            this.callbacks.onLocalBestUpdated(selfRow.highScore);
            this.syncBestDisplays();
        }

        const friendCount = entries.filter((e) => !e.isSelf).length;
        if (this.elBoardStatus) {
            this.elBoardStatus.textContent =
                friendCount === 0
                    ? 'Make friends in LowTide to compare top Tide Runner scores here.'
                    : `Showing top scores across you and ${friendCount} ${friendCount === 1 ? 'friend' : 'friends'}.`;
        }

        this.renderLeaderboardRows(entries);
    }

    private renderLeaderboardRows(entries: readonly MinigameLeaderboardEntry[]): void {
        if (!this.elBoardList) return;
        if (entries.length === 0) {
            this.elBoardList.innerHTML = `
                <div class="text-center py-8 text-[12.5px] text-white/50">
                    No scores recorded yet. Play a run to claim #1!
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
                        ? 'text-[#ffd83b] border-[#ffd83b]/35 bg-[#ffd83b]/12'
                        : rank === 2 && hasScore
                            ? 'text-[#d9e5f5] border-white/25 bg-white/10'
                            : rank === 3 && hasScore
                                ? 'text-[#e5a87a] border-[#e5a87a]/30 bg-[#e5a87a]/10'
                                : 'text-white/55 border-white/10 bg-white/5';
                const rowHighlight = entry.isSelf
                    ? 'border-[#7cf7e4]/35 bg-[#7cf7e4]/10'
                    : 'border-white/8 bg-white/[0.03]';
                const swatch = getCloakSwatchHex(entry.cloakColor);
                const subMeta =
                    hasScore && (entry.bestDistance > 0 || entry.bestSunmotes > 0)
                        ? `${entry.bestDistance}m · ${entry.bestSunmotes} sunmotes`
                        : hasScore
                            ? 'Top record'
                            : 'No runs yet';

                return `
                    <div class="flex items-center gap-3 px-3 py-2.5 rounded-xl border ${rowHighlight}">
                        <div class="w-7 h-7 rounded-lg border text-[11px] font-semibold flex items-center justify-center shrink-0 ${rankClass}">
                            #${rank}
                        </div>
                        <span class="w-2.5 h-2.5 rounded-full shrink-0 ring-2 ring-white/15" style="background:${swatch}"></span>
                        <div class="min-w-0 flex-1">
                            <div class="flex items-center gap-1.5 min-w-0">
                                <span class="text-[13px] font-medium text-[#fcfaf5] truncate">${escapeHtml(entry.displayName)}</span>
                                ${entry.isSelf ? '<span class="text-[9.5px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#7cf7e4]/18 text-[#7cf7e4] font-semibold shrink-0">You</span>' : ''}
                            </div>
                            <div class="text-[11px] text-white/50 truncate">${escapeHtml(subMeta)}</div>
                        </div>
                        <div class="text-right shrink-0">
                            <div class="text-[14px] font-semibold tabular-nums ${hasScore ? 'text-[#ffd83b]' : 'text-white/35'}">
                                ${hasScore ? entry.highScore.toLocaleString() : '—'}
                            </div>
                        </div>
                    </div>
                `;
            })
            .join('');
    }
}
