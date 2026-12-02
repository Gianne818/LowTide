import * as THREE from 'three';
import {
    addAhogeStrands,
    type AhogeSpec,
    type HairStyleBuildResult,
    type HairStyleDefinition,
} from './HairStyle';

// Anchored inside the bare spirit head crown (top y = 0.1786)
const LONE_AHOGE_SPECS: readonly AhogeSpec[] = [
    {
        points: [
            [0.004, 0.164, 0.006],
            [0.012, 0.200, 0.012],
            [0.048, 0.254, 0.022],
            [0.092, 0.264, 0.024],
            [0.122, 0.236, 0.016],
        ],
        width: 0.028,
        thickness: 0.015,
    },
    {
        points: [
            [-0.008, 0.164, 0.002],
            [-0.020, 0.198, 0.006],
            [-0.050, 0.230, -0.002],
            [-0.074, 0.220, -0.010],
        ],
        width: 0.018,
        thickness: 0.010,
    },
];

export function buildLoneAhogeHair(material: THREE.Material): HairStyleBuildResult {
    const group = new THREE.Group();
    const ahogeGeos = addAhogeStrands(group, material, LONE_AHOGE_SPECS);

    return {
        group,
        dispose() {
            for (const g of ahogeGeos) g.dispose();
        },
    };
}

export const hairStyle: HairStyleDefinition = {
    id: 'loneAhoge',
    label: 'Ahoge',
    description: 'Single spirited crown ahoge sprout with a tiny companion tuft',
    order: 5,
    build: buildLoneAhogeHair,
};
