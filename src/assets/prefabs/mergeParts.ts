import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface MergePartSpec {
    readonly geo: THREE.BufferGeometry;
    readonly matrix?: THREE.Matrix4;
    /** Set false when reusing a shared geometry template that must stay alive. */
    readonly disposeSource?: boolean;
}

/**
 * Merges static BufferGeometries into a single draw call and disposes owned sources.
 */
export function mergeGeometryParts(
    parts: readonly (MergePartSpec | THREE.BufferGeometry)[],
): THREE.BufferGeometry {
    const transformed: THREE.BufferGeometry[] = [];
    for (const entry of parts) {
        const isRaw = entry instanceof THREE.BufferGeometry;
        const geo = isRaw ? entry : entry.geo;
        const g = geo.index ? geo.toNonIndexed() : geo.clone();
        if (!isRaw && entry.matrix) g.applyMatrix4(entry.matrix);
        transformed.push(g);
        if (isRaw || entry.disposeSource !== false) geo.dispose();
    }
    const merged = mergeGeometries(transformed, false);
    for (const g of transformed) g.dispose();
    if (!merged) {
        throw new Error('Failed to merge static prefab geometries.');
    }
    return merged;
}
