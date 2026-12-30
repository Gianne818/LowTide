import type { ConsoleGameId } from '../minigames/consoleGames';
import {
    ensureFreshSession,
    submitMinigameScore,
    type MinigameLeaderboardEntry,
} from './supabaseClient';

const PENDING_SCORES_KEY = 'lowtide_pending_leaderboard_scores_v1';
const CACHED_BOARDS_KEY = 'lowtide_cached_leaderboards_v1';
const CACHED_ACCOUNT_KEY = 'lowtide_cached_account_v1';
const OFFLINE_SAVE_DIRTY_KEY = 'lowtide_offline_save_dirty_v1';

export interface QueuedLeaderboardScore {
    readonly id: string;
    readonly gameId: ConsoleGameId;
    readonly score: number;
    readonly distance: number;
    readonly sunmotes: number;
    readonly playedAt: string;
    readonly userId: string | null;
}

export interface CachedOfflineAccount {
    readonly userId: string;
    readonly displayName: string;
    readonly friendCode: string | null;
    readonly email: string | null;
}

export interface FlushScoresResult {
    readonly uploaded: number;
    readonly remaining: number;
    readonly updatedHighScores: Partial<Record<ConsoleGameId, number>>;
    readonly error: string | null;
}

type QueueListener = () => void;

const queueListeners = new Set<QueueListener>();
let inFlightFlush: Promise<FlushScoresResult> | null = null;

function notifyQueueListeners(): void {
    for (const listener of queueListeners) {
        try {
            listener();
        } catch {
            // keep notifying other subscribers
        }
    }
}

export function subscribeQueue(listener: QueueListener): () => void {
    queueListeners.add(listener);
    return () => {
        queueListeners.delete(listener);
    };
}

function readAllPending(): QueuedLeaderboardScore[] {
    try {
        const raw = localStorage.getItem(PENDING_SCORES_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        const out: QueuedLeaderboardScore[] = [];
        for (const item of parsed) {
            if (!item || typeof item !== 'object') continue;
            const rec = item as Partial<QueuedLeaderboardScore>;
            if (
                typeof rec.id === 'string' &&
                typeof rec.gameId === 'string' &&
                typeof rec.score === 'number' &&
                Number.isFinite(rec.score) &&
                rec.score > 0
            ) {
                out.push({
                    id: rec.id,
                    gameId: rec.gameId as ConsoleGameId,
                    score: Math.max(0, Math.min(10_000_000, Math.round(rec.score))),
                    distance: Math.max(0, Math.min(1_000_000, Math.round(Number(rec.distance) || 0))),
                    sunmotes: Math.max(0, Math.min(1_000_000, Math.round(Number(rec.sunmotes) || 0))),
                    playedAt: typeof rec.playedAt === 'string' ? rec.playedAt : new Date().toISOString(),
                    userId: typeof rec.userId === 'string' && rec.userId ? rec.userId : null,
                });
            }
        }
        return out;
    } catch {
        return [];
    }
}

function writeAllPending(entries: readonly QueuedLeaderboardScore[]): void {
    try {
        if (entries.length === 0) {
            localStorage.removeItem(PENDING_SCORES_KEY);
        } else {
            localStorage.setItem(PENDING_SCORES_KEY, JSON.stringify(entries));
        }
    } catch {
        // ignore storage errors
    }
    notifyQueueListeners();
}

function compactPendingEntries(entries: readonly QueuedLeaderboardScore[]): QueuedLeaderboardScore[] {
    const groups = new Map<string, QueuedLeaderboardScore[]>();
    for (const entry of entries) {
        const key = `${entry.userId ?? '__anon__'}::${entry.gameId}`;
        const list = groups.get(key) ?? [];
        list.push(entry);
        groups.set(key, list);
    }

    const out: QueuedLeaderboardScore[] = [];
    for (const list of groups.values()) {
        if (list.length <= 1) {
            out.push(...list);
            continue;
        }
        // Keep best entry first, latest entry second so submit_minigame_score preserves both high_score and recent_score.
        let best = list[0];
        let latest = list[0];
        for (const item of list) {
            if (
                item.score > best.score ||
                (item.score === best.score && item.distance > best.distance) ||
                (item.score === best.score && item.distance === best.distance && item.sunmotes > best.sunmotes)
            ) {
                best = item;
            }
            if (Date.parse(item.playedAt) >= Date.parse(latest.playedAt)) {
                latest = item;
            }
        }

        const sameRun =
            best.id === latest.id ||
            (best.score === latest.score &&
                best.distance === latest.distance &&
                best.sunmotes === latest.sunmotes);

        out.push(best);
        if (!sameRun) {
            out.push(latest);
        }
    }
    return out;
}

export function enqueueOfflineScore(input: {
    readonly gameId: ConsoleGameId;
    readonly score: number;
    readonly distance: number;
    readonly sunmotes: number;
    readonly playedAt?: string;
    readonly userId: string | null;
}): void {
    const cleanScore = Math.max(0, Math.min(10_000_000, Math.round(input.score)));
    if (!Number.isFinite(cleanScore) || cleanScore <= 0) return;

    const entry: QueuedLeaderboardScore = {
        id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
        gameId: input.gameId,
        score: cleanScore,
        distance: Math.max(0, Math.min(1_000_000, Math.round(input.distance || 0))),
        sunmotes: Math.max(0, Math.min(1_000_000, Math.round(input.sunmotes || 0))),
        playedAt: input.playedAt ?? new Date().toISOString(),
        userId: input.userId && input.userId.length > 0 ? input.userId : null,
    };

    const next = compactPendingEntries([...readAllPending(), entry]);
    writeAllPending(next);
}

export function getPendingScores(forUserId?: string | null): QueuedLeaderboardScore[] {
    const all = readAllPending();
    if (forUserId === undefined) return all;
    return all.filter((e) => e.userId === null || (forUserId !== null && e.userId === forUserId));
}

export function getPendingCount(forUserId?: string | null): number {
    return getPendingScores(forUserId).length;
}

export function getPendingCountForGame(gameId: ConsoleGameId, forUserId?: string | null): number {
    return getPendingScores(forUserId).filter((e) => e.gameId === gameId).length;
}

export function clearPendingScores(forUserId?: string | null): void {
    if (forUserId === undefined) {
        writeAllPending([]);
        return;
    }
    const remaining = readAllPending().filter(
        (e) => e.userId !== null && (forUserId === null || e.userId !== forUserId),
    );
    writeAllPending(remaining);
}

export function flushOfflineScores(currentUserId: string): Promise<FlushScoresResult> {
    if (inFlightFlush) return inFlightFlush;
    if (!currentUserId || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        return Promise.resolve({
            uploaded: 0,
            remaining: getPendingCount(currentUserId),
            updatedHighScores: {},
            error: typeof navigator !== 'undefined' && !navigator.onLine ? 'Offline' : 'Not signed in',
        });
    }

    inFlightFlush = (async (): Promise<FlushScoresResult> => {
        const session = await ensureFreshSession();
        if (!session || session.user.id !== currentUserId) {
            return {
                uploaded: 0,
                remaining: getPendingCount(currentUserId),
                updatedHighScores: {},
                error: 'Sign in online to upload scores.',
            };
        }

        const eligible = compactPendingEntries(getPendingScores(currentUserId));
        if (eligible.length === 0) {
            return {
                uploaded: 0,
                remaining: 0,
                updatedHighScores: {},
                error: null,
            };
        }

        let uploaded = 0;
        let lastError: string | null = null;
        const updatedHighScores: Partial<Record<ConsoleGameId, number>> = {};

        for (const entry of eligible) {
            if (typeof navigator !== 'undefined' && !navigator.onLine) {
                lastError = 'Offline';
                break;
            }
            const res = await submitMinigameScore(
                entry.gameId,
                entry.score,
                entry.distance,
                entry.sunmotes,
            );
            if (res.error) {
                lastError = res.error;
                break;
            }
            uploaded += 1;
            if (typeof res.highScore === 'number') {
                const prev = updatedHighScores[entry.gameId] ?? 0;
                if (res.highScore > prev) {
                    updatedHighScores[entry.gameId] = res.highScore;
                }
            }
            // Remove each uploaded entry right away so partial progress survives drops
            const currentAll = readAllPending();
            const filtered = currentAll.filter((item) => item.id !== entry.id);
            writeAllPending(filtered);
        }

        return {
            uploaded,
            remaining: getPendingCount(currentUserId),
            updatedHighScores,
            error: lastError,
        };
    })().finally(() => {
        inFlightFlush = null;
    });

    return inFlightFlush;
}

// -----------------------------------------------------------------------------
// Cached Friends Leaderboards
// -----------------------------------------------------------------------------

type CachedBoardsMap = Record<string, Record<string, MinigameLeaderboardEntry[]>>;

function readCachedBoards(): CachedBoardsMap {
    try {
        const raw = localStorage.getItem(CACHED_BOARDS_KEY);
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
        return parsed as CachedBoardsMap;
    } catch {
        return {};
    }
}

export function saveCachedLeaderboard(
    userId: string,
    gameId: ConsoleGameId,
    entries: readonly MinigameLeaderboardEntry[],
): void {
    if (!userId || entries.length === 0) return;
    try {
        const map = readCachedBoards();
        if (!map[userId]) map[userId] = {};
        map[userId][gameId] = entries.slice(0, 50);
        localStorage.setItem(CACHED_BOARDS_KEY, JSON.stringify(map));
    } catch {
        // ignore storage errors
    }
}

export function loadCachedLeaderboard(
    userId: string | null,
    gameId: ConsoleGameId,
): MinigameLeaderboardEntry[] | null {
    if (!userId) return null;
    const map = readCachedBoards();
    const list = map[userId]?.[gameId];
    return Array.isArray(list) && list.length > 0 ? list : null;
}

export function clearCachedLeaderboards(userId?: string): void {
    try {
        if (!userId) {
            localStorage.removeItem(CACHED_BOARDS_KEY);
            return;
        }
        const map = readCachedBoards();
        delete map[userId];
        localStorage.setItem(CACHED_BOARDS_KEY, JSON.stringify(map));
    } catch {
        // ignore
    }
}

// -----------------------------------------------------------------------------
// Cached Offline Account Metadata & Dirty Cloud Save Flag
// -----------------------------------------------------------------------------

export function loadCachedAccount(): CachedOfflineAccount | null {
    try {
        const raw = localStorage.getItem(CACHED_ACCOUNT_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<CachedOfflineAccount>;
        if (typeof parsed.userId !== 'string' || !parsed.userId) return null;
        if (typeof parsed.displayName !== 'string' || !parsed.displayName) return null;
        return {
            userId: parsed.userId,
            displayName: parsed.displayName,
            friendCode: typeof parsed.friendCode === 'string' ? parsed.friendCode : null,
            email: typeof parsed.email === 'string' ? parsed.email : null,
        };
    } catch {
        return null;
    }
}

export function saveCachedAccount(account: CachedOfflineAccount): void {
    try {
        localStorage.setItem(CACHED_ACCOUNT_KEY, JSON.stringify(account));
    } catch {
        // ignore
    }
}

export function clearCachedAccount(): void {
    try {
        localStorage.removeItem(CACHED_ACCOUNT_KEY);
    } catch {
        // ignore
    }
}

export function isOfflineSaveDirty(): boolean {
    try {
        return localStorage.getItem(OFFLINE_SAVE_DIRTY_KEY) === '1';
    } catch {
        return false;
    }
}

export function setOfflineSaveDirty(dirty: boolean): void {
    try {
        if (dirty) localStorage.setItem(OFFLINE_SAVE_DIRTY_KEY, '1');
        else localStorage.removeItem(OFFLINE_SAVE_DIRTY_KEY);
    } catch {
        // ignore
    }
}
