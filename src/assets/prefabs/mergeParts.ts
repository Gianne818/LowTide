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
export function mergeGeometryParts(parts: readonly MergePartSpec[]): THREE.BufferGeometry {
    const transformed: THREE.BufferGeometry[] = [];
    for (const part of parts) {
        const g = part.geo.index ? part.geo.toNonIndexed() : part.geo.clone();
        if (part.matrix) g.applyMatrix4(part.matrix);
        transformed.push(g);
        if (part.disposeSource !== false) part.geo.dispose();
    }
    const merged = mergeGeometries(transformed, false);
    for (const g of transformed) g.dispose();
    if (!merged) {
        throw new Error('Failed to merge static prefab geometries.');
    }
    return merged;
}
