import { createClient, type Session, type SupabaseClient, type User } from '@supabase/supabase-js';

export interface PlayerProfile {
    readonly id: string;
    readonly displayName: string;
    readonly friendCode: string;
    readonly cloakColor: string;
    readonly hairStyle: string;
    readonly wearHat: boolean;
}

export interface CloudSaveRecord {
    readonly userId: string;
    readonly sunmotes: number;
    readonly starlight: number;
    readonly saveData: Record<string, unknown>;
    readonly updatedAt: string;
}

export interface FriendSummary {
    readonly userId: string;
    readonly displayName: string;
    readonly friendCode: string;
    readonly unlockedNodes: string[];
}

export interface PlayerMailRecord {
    readonly id: string;
    readonly senderId: string;
    readonly senderName: string;
    readonly subject: string;
    readonly body: string;
    readonly isRead: boolean;
    readonly createdAt: string;
}

export interface MinigameLeaderboardEntry {
    readonly userId: string;
    readonly displayName: string;
    readonly cloakColor: string;
    readonly highScore: number;
    readonly bestDistance: number;
    readonly bestSunmotes: number;
    readonly updatedAt: string | null;
    readonly isSelf: boolean;
}

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

let client: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
    return SUPABASE_URL.length > 0 && SUPABASE_ANON_KEY.length > 0;
}

export function getSupabase(): SupabaseClient | null {
    if (!isSupabaseConfigured()) return null;
    if (!client) {
        client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
            auth: {
                persistSession: true,
                autoRefreshToken: true,
                detectSessionInUrl: true,
            },
        });
    }
    return client;
}

export async function getCurrentSession(): Promise<Session | null> {
    const sb = getSupabase();
    if (!sb) return null;
    const { data, error } = await sb.auth.getSession();
    if (error) return null;
    return data.session ?? null;
}

export async function signInWithEmail(
    email: string,
    password: string,
): Promise<{ session: Session | null; error: string | null }> {
    const sb = getSupabase();
    if (!sb) return { session: null, error: 'Supabase is not configured in .env.' };
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) return { session: null, error: error.message };
    return { session: data.session ?? null, error: null };
}

export async function signUpWithEmail(
    email: string,
    password: string,
    displayName: string,
): Promise<{
    session: Session | null;
    needsEmailConfirmation: boolean;
    error: string | null;
}> {
    const sb = getSupabase();
    if (!sb) {
        return {
            session: null,
            needsEmailConfirmation: false,
            error: 'Supabase is not configured in .env.',
        };
    }
    const cleanName = displayName.trim().slice(0, 24) || 'Wanderer';
    const { data, error } = await sb.auth.signUp({
        email,
        password,
        options: {
            data: { display_name: cleanName },
        },
    });
    if (error) {
        return { session: null, needsEmailConfirmation: false, error: error.message };
    }
    return {
        session: data.session ?? null,
        needsEmailConfirmation: Boolean(data.user && !data.session),
        error: null,
    };
}

export async function signInAsGuest(
    displayName = 'Wanderer',
): Promise<{ session: Session | null; error: string | null }> {
    const sb = getSupabase();
    if (!sb) return { session: null, error: 'Supabase is not configured in .env.' };
    const cleanName = displayName.trim().slice(0, 24) || 'Wanderer';
    const { data, error } = await sb.auth.signInAnonymously({
        options: { data: { display_name: cleanName } },
    });
    if (error) return { session: null, error: error.message };
    return { session: data.session ?? null, error: null };
}

export async function signOutAccount(): Promise<void> {
    const sb = getSupabase();
    if (!sb) return;
    await sb.auth.signOut();
}

export async function fetchOrCreateProfile(user: User): Promise<PlayerProfile | null> {
    const sb = getSupabase();
    if (!sb) return null;
    const fallbackName =
        typeof user.user_metadata?.display_name === 'string' && user.user_metadata.display_name.trim()
            ? user.user_metadata.display_name.trim().slice(0, 24)
            : 'Wanderer';

    try {
        const { data: existing, error: readErr } = await sb
            .from('profiles')
            .select('id, display_name, friend_code, cloak_color, hair_style, wear_hat')
            .eq('id', user.id)
            .maybeSingle();

        if (readErr) {
            console.warn('Profile read failed:', readErr.message);
        }

        if (existing) {
            return {
                id: existing.id,
                displayName: existing.display_name,
                friendCode: existing.friend_code,
                cloakColor: existing.cloak_color,
                hairStyle: existing.hair_style,
                wearHat: existing.wear_hat,
            };
        }

        const { data: created, error: upsertErr } = await sb
            .from('profiles')
            .upsert({ id: user.id, display_name: fallbackName }, { onConflict: 'id' })
            .select('id, display_name, friend_code, cloak_color, hair_style, wear_hat')
            .maybeSingle();

        if (upsertErr) {
            console.warn('Profile upsert failed:', upsertErr.message);
        }

        if (!created) return null;
        return {
            id: created.id,
            displayName: created.display_name,
            friendCode: created.friend_code,
            cloakColor: created.cloak_color,
            hairStyle: created.hair_style,
            wearHat: created.wear_hat,
        };
    } catch (err) {
        console.warn('Profile sync error:', err);
        return null;
    }
}

export async function fetchPlayerSave(userId: string): Promise<CloudSaveRecord | null> {
    const sb = getSupabase();
    if (!sb) return null;
    try {
        const { data, error } = await sb
            .from('player_saves')
            .select('user_id, sunmotes, starlight, save_data, updated_at')
            .eq('user_id', userId)
            .maybeSingle();

        if (error) {
            console.warn('Cloud save read failed:', error.message);
            return null;
        }
        if (!data) return null;
        return {
            userId: data.user_id,
            sunmotes: data.sunmotes ?? 0,
            starlight: data.starlight ?? 0,
            saveData:
                data.save_data && typeof data.save_data === 'object' && !Array.isArray(data.save_data)
                    ? (data.save_data as Record<string, unknown>)
                    : {},
            updatedAt: data.updated_at,
        };
    } catch (err) {
        console.warn('Cloud save fetch error:', err);
        return null;
    }
}

export async function upsertPlayerSave(
    userId: string,
    sunmotes: number,
    starlight: number,
    saveData: Record<string, unknown>,
): Promise<{ error: string | null }> {
    const sb = getSupabase();
    if (!sb) return { error: 'Supabase not configured' };
    try {
        const { error } = await sb.from('player_saves').upsert(
            {
                user_id: userId,
                sunmotes,
                starlight,
                save_data: saveData,
                updated_at: new Date().toISOString(),
            },
            { onConflict: 'user_id' },
        );
        if (error) {
            console.warn('Cloud save write failed:', error.message);
            return { error: error.message };
        }
        return { error: null };
    } catch (err) {
        console.warn('Cloud save upsert error:', err);
        return { error: err instanceof Error ? err.message : 'Cloud save failed' };
    }
}

function canonicalPair(a: string, b: string): readonly [string, string] {
    return a < b ? [a, b] : [b, a];
}

export async function fetchFriendshipUnlocks(
    selfUserId: string,
    targetUserId: string,
): Promise<string[]> {
    const sb = getSupabase();
    if (!sb || selfUserId === targetUserId) return [];
    const [userA, userB] = canonicalPair(selfUserId, targetUserId);
    try {
        const { data, error } = await sb
            .from('friendship_unlocks')
            .select('node_id')
            .eq('user_a', userA)
            .eq('user_b', userB);
        if (error || !data) return [];
        return data.map((r) => r.node_id).filter((id): id is string => typeof id === 'string');
    } catch {
        return [];
    }
}

export async function fetchFriendsList(selfUserId: string): Promise<FriendSummary[]> {
    const sb = getSupabase();
    if (!sb) return [];
    try {
        const { data: pairs, error: pairErr } = await sb
            .from('friendships')
            .select('user_a, user_b')
            .or(`user_a.eq.${selfUserId},user_b.eq.${selfUserId}`);
        if (pairErr || !pairs || pairs.length === 0) return [];

        const friendIds = pairs.map((p) => (p.user_a === selfUserId ? p.user_b : p.user_a));
        const [{ data: profs }, { data: unlocks }] = await Promise.all([
            sb.from('profiles').select('id, display_name, friend_code').in('id', friendIds),
            sb
                .from('friendship_unlocks')
                .select('user_a, user_b, node_id')
                .or(`user_a.eq.${selfUserId},user_b.eq.${selfUserId}`),
        ]);

        const profMap = new Map<string, { displayName: string; friendCode: string }>();
        for (const p of profs ?? []) {
            profMap.set(p.id, {
                displayName: p.display_name ?? 'Wanderer',
                friendCode: p.friend_code ?? '',
            });
        }

        const unlockMap = new Map<string, string[]>();
        for (const u of unlocks ?? []) {
            const otherId = u.user_a === selfUserId ? u.user_b : u.user_a;
            const list = unlockMap.get(otherId) ?? [];
            if (typeof u.node_id === 'string') list.push(u.node_id);
            unlockMap.set(otherId, list);
        }

        return friendIds.map((fid) => {
            const info = profMap.get(fid);
            return {
                userId: fid,
                displayName: info?.displayName ?? 'Wanderer',
                friendCode: info?.friendCode ?? '',
                unlockedNodes: unlockMap.get(fid) ?? [],
            };
        });
    } catch {
        return [];
    }
}

export async function unlockFriendshipNode(
    targetUserId: string,
    nodeId: string,
): Promise<{
    sunmotes?: number;
    starlight?: number;
    unlockedNodes?: string[];
    error: string | null;
}> {
    const sb = getSupabase();
    if (!sb) return { error: 'Sign in online to unlock friendships.' };
    try {
        const { data, error } = await sb.rpc('unlock_friendship_node', {
            p_target_user_id: targetUserId,
            p_node_id: nodeId,
        });
        if (error) return { error: error.message };
        const res = data as {
            sunmotes?: number;
            starlight?: number;
            unlocked_nodes?: string[];
        } | null;
        return {
            sunmotes: res?.sunmotes,
            starlight: res?.starlight,
            unlockedNodes: Array.isArray(res?.unlocked_nodes) ? res.unlocked_nodes : [],
            error: null,
        };
    } catch (err) {
        return { error: err instanceof Error ? err.message : 'Unlock failed' };
    }
}

export async function fetchPlayerMail(selfUserId: string): Promise<PlayerMailRecord[]> {
    const sb = getSupabase();
    if (!sb || !selfUserId) return [];
    try {
        const { data, error } = await sb
            .from('player_mail')
            .select('id, sender_id, subject, body, is_read, created_at')
            .eq('recipient_id', selfUserId)
            .order('created_at', { ascending: false })
            .limit(50);

        if (error || !data || data.length === 0) return [];

        const senderIds = Array.from(
            new Set(
                data
                    .map((row) => row.sender_id)
                    .filter((id): id is string => typeof id === 'string' && id.length > 0),
            ),
        );
        const nameMap = new Map<string, string>();
        if (senderIds.length > 0) {
            const { data: profs } = await sb
                .from('profiles')
                .select('id, display_name')
                .in('id', senderIds);
            for (const p of profs ?? []) {
                if (typeof p.id === 'string') {
                    nameMap.set(p.id, typeof p.display_name === 'string' && p.display_name ? p.display_name : 'Friend');
                }
            }
        }

        return data.map((row) => ({
            id: String(row.id),
            senderId: String(row.sender_id),
            senderName: nameMap.get(String(row.sender_id)) ?? 'Friend',
            subject: typeof row.subject === 'string' ? row.subject : 'Letter',
            body: typeof row.body === 'string' ? row.body : '',
            isRead: Boolean(row.is_read),
            createdAt: typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
        }));
    } catch {
        return [];
    }
}

export async function sendPlayerMail(
    recipientId: string,
    subject: string,
    body: string,
): Promise<{ error: string | null }> {
    const sb = getSupabase();
    if (!sb) return { error: 'Sign in online to send mail.' };
    const cleanSubject = subject.trim().slice(0, 80);
    const cleanBody = body.trim().slice(0, 500);
    if (!cleanSubject || !cleanBody) {
        return { error: 'Please include both a title and a note.' };
    }
    try {
        const { data: authData, error: authErr } = await sb.auth.getUser();
        const senderId = authData.user?.id;
        if (authErr || !senderId) {
            return { error: 'Sign in online to send mail.' };
        }
        const { error } = await sb.from('player_mail').insert({
            sender_id: senderId,
            recipient_id: recipientId,
            subject: cleanSubject,
            body: cleanBody,
        });
        if (error) {
            return { error: error.message };
        }
        return { error: null };
    } catch (err) {
        return { error: err instanceof Error ? err.message : 'Failed to send mail.' };
    }
}

export async function markPlayerMailRead(mailIds: readonly string[]): Promise<{ error: string | null }> {
    const sb = getSupabase();
    if (!sb || mailIds.length === 0) return { error: null };
    try {
        const { error } = await sb
            .from('player_mail')
            .update({ is_read: true })
            .in('id', [...mailIds]);
        if (error) return { error: error.message };
        return { error: null };
    } catch (err) {
        return { error: err instanceof Error ? err.message : 'Failed to mark mail read.' };
    }
}

export async function deletePlayerMail(mailId: string): Promise<{ error: string | null }> {
    const sb = getSupabase();
    if (!sb || !mailId) return { error: 'Supabase not configured' };
    try {
        const { error } = await sb.from('player_mail').delete().eq('id', mailId);
        if (error) return { error: error.message };
        return { error: null };
    } catch (err) {
        return { error: err instanceof Error ? err.message : 'Failed to delete mail.' };
    }
}

export async function submitMinigameScore(
    gameId: string,
    score: number,
    distance: number,
    sunmotes: number,
): Promise<{ highScore?: number; isNewBest?: boolean; error: string | null }> {
    const sb = getSupabase();
    if (!sb) return { error: 'Sign in online to sync leaderboard scores.' };
    const cleanScore = Math.max(0, Math.min(10_000_000, Math.round(score)));
    const cleanDist = Math.max(0, Math.min(1_000_000, Math.round(distance)));
    const cleanMotes = Math.max(0, Math.min(1_000_000, Math.round(sunmotes)));
    try {
        const { data, error } = await sb.rpc('submit_minigame_score', {
            p_game_id: gameId,
            p_score: cleanScore,
            p_distance: cleanDist,
            p_sunmotes: cleanMotes,
        });
        if (error) {
            return { error: error.message };
        }
        const res = data as {
            high_score?: number;
            is_new_best?: boolean;
        } | null;
        return {
            highScore: typeof res?.high_score === 'number' ? res.high_score : cleanScore,
            isNewBest: Boolean(res?.is_new_best),
            error: null,
        };
    } catch (err) {
        return { error: err instanceof Error ? err.message : 'Failed to submit score.' };
    }
}

export async function fetchFriendsMinigameLeaderboard(
    selfUserId: string,
    gameId: string,
): Promise<{ entries: MinigameLeaderboardEntry[]; error: string | null }> {
    const sb = getSupabase();
    if (!sb || !selfUserId) {
        return { entries: [], error: 'Sign in online to view friends leaderboards.' };
    }
    try {
        const { data: pairs, error: pairErr } = await sb
            .from('friendships')
            .select('user_a, user_b')
            .or(`user_a.eq.${selfUserId},user_b.eq.${selfUserId}`);
        if (pairErr) {
            return { entries: [], error: pairErr.message };
        }

        const friendIds = (pairs ?? []).map((p) => (p.user_a === selfUserId ? p.user_b : p.user_a));
        const allUserIds = Array.from(new Set([selfUserId, ...friendIds]));

        const [{ data: profs, error: profErr }, { data: scores, error: scoreErr }] = await Promise.all([
            sb
                .from('profiles')
                .select('id, display_name, cloak_color')
                .in('id', allUserIds),
            sb
                .from('minigame_scores')
                .select('user_id, high_score, best_distance, best_sunmotes, updated_at')
                .eq('game_id', gameId)
                .in('user_id', allUserIds),
        ]);

        if (scoreErr) {
            return { entries: [], error: scoreErr.message };
        }
        if (profErr) {
            return { entries: [], error: profErr.message };
        }

        const profMap = new Map<string, { displayName: string; cloakColor: string }>();
        for (const p of profs ?? []) {
            if (typeof p.id === 'string') {
                profMap.set(p.id, {
                    displayName:
                        typeof p.display_name === 'string' && p.display_name.trim()
                            ? p.display_name.trim()
                            : 'Wanderer',
                    cloakColor: typeof p.cloak_color === 'string' ? p.cloak_color : 'terracotta',
                });
            }
        }

        const scoreMap = new Map<
            string,
            { highScore: number; bestDistance: number; bestSunmotes: number; updatedAt: string | null }
        >();
        for (const s of scores ?? []) {
            if (typeof s.user_id === 'string') {
                scoreMap.set(s.user_id, {
                    highScore: typeof s.high_score === 'number' ? s.high_score : 0,
                    bestDistance: typeof s.best_distance === 'number' ? s.best_distance : 0,
                    bestSunmotes: typeof s.best_sunmotes === 'number' ? s.best_sunmotes : 0,
                    updatedAt: typeof s.updated_at === 'string' ? s.updated_at : null,
                });
            }
        }

        const entries: MinigameLeaderboardEntry[] = [];
        for (const uid of allUserIds) {
            const prof = profMap.get(uid);
            const sc = scoreMap.get(uid);
            const isSelf = uid === selfUserId;
            // Always include self; include friends even with 0 so you can see all friends, sorted by score desc.
            entries.push({
                userId: uid,
                displayName: prof?.displayName ?? (isSelf ? 'You' : 'Wanderer'),
                cloakColor: prof?.cloakColor ?? 'terracotta',
                highScore: sc?.highScore ?? 0,
                bestDistance: sc?.bestDistance ?? 0,
                bestSunmotes: sc?.bestSunmotes ?? 0,
                updatedAt: sc?.updatedAt ?? null,
                isSelf,
            });
        }

        entries.sort((a, b) => {
            if (b.highScore !== a.highScore) return b.highScore - a.highScore;
            if (b.bestDistance !== a.bestDistance) return b.bestDistance - a.bestDistance;
            if (a.isSelf !== b.isSelf) return a.isSelf ? -1 : 1;
            return a.displayName.localeCompare(b.displayName);
        });

        return { entries, error: null };
    } catch (err) {
        return {
            entries: [],
            error: err instanceof Error ? err.message : 'Failed to load leaderboard.',
        };
    }
}
