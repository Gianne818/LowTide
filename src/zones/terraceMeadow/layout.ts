import type { BoulderSpec } from '../../assets/prefabs/Boulders';
import type { WillowPlacement } from '../../assets/prefabs/WeepingWillow';
import type { MomentEntry } from '../ZoneTypes';

export const SPAWN_POINT = { x: 0.1, z: -1.5, facing: 0.45 } as const;
export const FIXED_CAMERA_TARGET = { x: -1.35, y: 0.55, z: 1.55 } as const;
export const SKIP_SPOT = { x: -3.4, z: 4.55 } as const;
export const CRANE_HOME = { x: -10.05, z: 9.75, rotationY: 0.75 } as const;

export const BOULDERS: readonly BoulderSpec[] = [
    { x: -5.3, z: 2.35, r: 0.92, sy: 0.78 },
    { x: 6.45, z: 1.55, r: 0.88, sy: 0.76 },
    { x: -12.35, z: 10.15, r: 0.96, sy: 0.82 },
    { x: 4.9, z: -2.4, r: 0.74, sy: 0.7 },
];

export interface LanternPlacement {
    readonly id: string;
    readonly name: string;
    readonly x: number;
    readonly z: number;
    readonly defaultLit: boolean;
}

export const LANTERN_PLACEMENTS: readonly LanternPlacement[] = [
    { id: 'hilltop', name: 'Hilltop Lantern', x: 0.85, z: -2.45, defaultLit: true },
    { id: 'meadow', name: 'Meadow Lantern', x: 2.65, z: 1.3, defaultLit: false },
    { id: 'pier', name: 'Pier Lantern', x: 4.55, z: 2.85, defaultLit: false },
    { id: 'islet', name: 'Islet Lantern', x: -9.55, z: 8.65, defaultLit: false },
];

export const WILLOW_PLACEMENTS: readonly WillowPlacement[] = [
    { x: -4.2, z: -3.5, scale: 0.94, seed: 1.2, fullness: 0.94 },
    { x: -5.4, z: 0.1, scale: 0.78, seed: 2.7, fullness: 0.76 },
    { x: 0.6, z: -7.2, scale: 0.8, seed: 4.1, fullness: 0.78 },
    { x: 2.8, z: -4.6, scale: 0.88, seed: 5.4, fullness: 0.86 },
    { x: 5.6, z: -0.8, scale: 0.96, seed: 6.8, fullness: 0.95 },
    { x: -10.8, z: 8.2, scale: 0.72, seed: 8.3, fullness: 0.76 },

];



export const TERRACE_MOMENTS: readonly MomentEntry[] = [
    {
        id: 'lantern',
        zoneId: 'terraceMeadow',
        title: 'Lantern Keeper',
        poem: 'Warm amber light awakens carved stone along the damp path, patiently waiting for dusk.',
        hint: 'Light any roadside stone lantern.',
    },
    {
        id: 'pavilion',
        zoneId: 'terraceMeadow',
        title: 'Tea House Stillness',
        poem: 'Under the slate-teal eaves, brass chimes catch the salt breeze while the valley breathes below.',
        hint: 'Sit at the hilltop pavilion or ring its wind bell.',
    },
    {
        id: 'islet',
        zoneId: 'terraceMeadow',
        title: 'Across the Shallows',
        poem: 'Stepping stones lead to a quiet willow islet where a solitary white crane watches the tide.',
        hint: 'Cross the stepping stones and greet the crane.',
    },
    {
        id: 'water',
        zoneId: 'terraceMeadow',
        title: 'Ripples on Glass',
        poem: 'Skimming a flat pebble across the shallows or feeding the drifting koi, every ring slowly returns to calm.',
        hint: 'Skip a flat stone from the shore or feed the koi from the pier.',
    },
];