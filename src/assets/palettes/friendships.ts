export type FriendshipNodeKind = 'level' | 'interaction';

export type FriendshipNodeId =
    | 'friend_chat'
    | 'emote_fistbump'
    | 'emote_high_five'
    | 'friend_voice'
    | 'friend_scry'
    | 'emote_hug';

export interface FriendshipNodeSpec {
    readonly id: FriendshipNodeId;
    /** Prerequisite node ID, or null for the root unlock (Level 1 friendship). */
    readonly parentId: FriendshipNodeId | null;
    readonly kind: FriendshipNodeKind;
    /** Major tier number shown in the UI when kind === 'level'. */
    readonly level?: number;
    readonly label: string;
    readonly description: string;
    readonly costSunmotes: number;
    readonly costStarlight: number;
}

/**
 * Extensible friendship progression tree shared by the Friendship UI and backend schema.
 * Add new interactions by appending entries referencing any prerequisite `parentId`.
 */
export const FRIENDSHIP_TREE: readonly FriendshipNodeSpec[] = [
    {
        id: 'friend_chat',
        parentId: null,
        kind: 'level',
        level: 1,
        label: 'Level 1 · Befriend & Chat',
        description: 'Become friends and unlock private chat.',
        costSunmotes: 0,
        costStarlight: 3,
    },
    {
        id: 'emote_fistbump',
        parentId: 'friend_chat',
        kind: 'interaction',
        label: 'Fistbump',
        description: 'Share a friendly fistbump.',
        costSunmotes: 5,
        costStarlight: 0,
    },
    {
        id: 'emote_high_five',
        parentId: 'friend_chat',
        kind: 'interaction',
        label: 'High Five',
        description: 'Celebrate with a high five.',
        costSunmotes: 5,
        costStarlight: 0,
    },
    {
        id: 'friend_voice',
        parentId: 'friend_chat',
        kind: 'level',
        level: 2,
        label: 'Level 2 · Voice Chat',
        description: 'Talk together while wandering.',
        costSunmotes: 0,
        costStarlight: 5,
    },
    {
        id: 'friend_scry',
        parentId: 'friend_voice',
        kind: 'level',
        level: 3,
        label: 'Level 3 · Moon Link',
        description: 'Link via the Moon so either player can lead the other.',
        costSunmotes: 0,
        costStarlight: 10,
    },
    {
        id: 'emote_hug',
        parentId: 'friend_scry',
        kind: 'interaction',
        label: 'Hug',
        description: 'Share a warm hug together.',
        costSunmotes: 20,
        costStarlight: 0,
    },
];

export const FRIENDSHIP_NODES_BY_ID: Readonly<Record<string, FriendshipNodeSpec>> =
    Object.fromEntries(FRIENDSHIP_TREE.map((node) => [node.id, node]));

export function canUnlockFriendshipNode(
    nodeId: FriendshipNodeId,
    unlocked: ReadonlySet<string>,
    sunmotes: number,
    starlight: number,
): boolean {
    const spec = FRIENDSHIP_NODES_BY_ID[nodeId];
    if (!spec || unlocked.has(nodeId)) return false;
    if (spec.parentId !== null && !unlocked.has(spec.parentId)) return false;
    return sunmotes >= spec.costSunmotes && starlight >= spec.costStarlight;
}

export function getFriendshipLevel(unlocked: ReadonlySet<string>): number {
    let highest = 0;
    for (const node of FRIENDSHIP_TREE) {
        if (node.kind === 'level' && node.level !== undefined && unlocked.has(node.id)) {
            highest = Math.max(highest, node.level);
        }
    }
    return highest;
}
