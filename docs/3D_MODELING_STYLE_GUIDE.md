# LowTide — 3D Modeling & Prefab Style Guide

**Updated:** 2026-12-04 · [Architecture](ARCHITECTURE.md) · [GDD](GDD.md)

Reference for authoring procedural 3D props, landmarks, collectibles, and architectural assets in `src/assets/prefabs/` and wiring them into `src/zones/placedProps.ts`. All assets in LowTide are generated procedurally in Three.js (`^0.169.0`, TypeScript `strict: true`) with zero external `.glb`/texture files.

---

## 1. Visual & Artistic Style

* **Cozy Miniature Diorama:** LowTide renders primarily through an `OrthographicCamera` (`~18°` pitch / isometric diorama view), switching to `PerspectiveCamera` only when seated or during cinematics. Assets must read clearly from above at medium distance.
* **Silhouette First:**
  * Favor chunky, layered, tactile silhouettes (stepped bases, upturned eaves, faceted 6–8 sided stone shafts, rounded organic canopies, distinct rim shapes) over tiny high-frequency surface noise.
  * Scale reference: the Wanderer stands roughly `~1.35 m` tall (`1` Three.js unit `= 1 m`). Small ground props (`seashell`, `pebbles`) are `0.15–0.4 m`; interactive shrines/lanterns are `1.2–2.2 m`; trees and landmarks are `2.8–6.0 m`.
* **Color & Material Language:**
  * Use `THREE.MeshStandardMaterial` with muted, sun-washed coastal tones and matte-to-satin roughness (`0.72–0.94` for stone, timber, foliage, salt-crust; `0.25–0.45` with `metalness: 0.25–0.72` for brass/gold accents, water bowls, and crystals).
  * **Tone Mapping (`ACESFilmicToneMapping`):** Bright additive colors bleach to flat white. For glowing cores or pickups, pair a saturated opaque core (`MeshStandardMaterial` with controlled `emissiveIntensity`, or `MeshBasicMaterial`) with a separate translucent outer aura (`transparent: true`).
  * **Vertex Colors for Organic Depth:** Trees, rocks, and stepping stones use `vertexColors: true` with vertical/radial gradients (darker base/underside, lighter sunlit crown/top) instead of flat single-color primitives (see `CoastalPine.ts`, `SteppingStone.ts`).
* **Grounding & Origin Convention:**
  * Place the prefab's local origin `(0, 0, 0)` at ground contact (`y = 0`), with slight `-0.03` to `-0.05 m` burial where stone bases meet sloped terrain so props never appear to float.
  * Orient forward-facing props (shrines, benches, gates, instruments) facing **`+Z`**.

---

## 2. Mandatory Engine & Mobile GPU Rules

Breaking any of the rules below causes frame hitches, shader recompilation stalls, or memory leaks on mobile Safari/Android:

1. **Never toggle `.visible` on any `PointLight` at runtime.**
   Changing active light count mutates Three.js's `NUM_POINT_LIGHTS` define and triggers a synchronous scene-wide WebGL shader recompile stall. Keep every `PointLight` permanently `visible = true` inside `scene` with `intensity = 0` when dormant; animate only `light.intensity`.
2. **Never toggle `.visible` on deferred VFX meshes.**
   Keep glow rings, `InstancedMesh` particle bursts, and additive or fog-hooked meshes `visible = true` from construction, hidden via `opacity = 0`, `uIntensity = 0`, or zero-scale instance matrices (`matrix.makeScale(0, 0, 0)`).
3. **Never mutate shader defines or set `material.needsUpdate = true` in `update()` or interaction callbacks.**
   Fix `transparent`, `blending`, `depthWrite`, `side`, `vertexColors`, and `flatShading` at construction time.
4. **Pre-allocate all VFX geometries and typed arrays at mount.**
   Never construct `BufferGeometry`, `Material`, or `Float32Array` inside `update()`, `onInteract()`, or `trigger()` callbacks.
5. **Merge static sub-meshes when parts share a material.**
   Use `mergeGeometryParts()` (`src/assets/prefabs/mergeParts.ts`) to collapse multi-part static geometry (e.g., 15 stone blocks or tree branches) into 1 draw call, or `THREE.InstancedMesh` for repeated elements.
6. **Fog-clearing shader hook.**
   Props that glow or sit inside misted zones should call `applyFogLightClearing(mat, strength)` (from `src/assets/prefabs/MistField.ts`) on their materials, and `placedProps.ts` applies `applyFogClearingToObject(group, 0.42)`.
7. **Three.js `r169` `ConeGeometry` pitfall:**
   Passing `radiusTop = 0` to `THREE.ConeGeometry` skips half the ring triangles; always pass a tiny non-zero top radius (e.g. `0.025`), or use `THREE.CylinderGeometry(0.025, rBottom, height, segs)`.
8. **No `PointsMaterial` under `OrthographicCamera`:**
   Use `InstancedMesh` (octahedrons, spheres, quads) for particles; `PointsMaterial` collapses to sub-pixel specks in ortho view.
9. **Complete `dispose()` contract:**
   Every prefab must track and dispose **all** created `BufferGeometry`, `Material`, and `Texture` instances in `dispose()`. (If using module-level shared materials like `CoastalPine.ts`, do not dispose shared materials inside per-instance `dispose()`.)

---

## 3. Sample Code Patterns

### Pattern A: Interactive Glowing Prop with Permanent `PointLight` & Fog Clearing

Based on `src/assets/prefabs/StoneLantern.ts`. Notice how `light.visible` stays `true` (only `intensity` lerps to `0`), `glowMat.emissiveIntensity` animates smoothly, and every geometry/material is disposed.

```ts
import * as THREE from 'three';
import { applyFogLightClearing } from './MistField';

// Matches physical Three.js light falloff warmth
const POINT_LIGHT_SCALE = 2.6;

export interface MirrorLanternOptions {
    readonly id: string;
    readonly x: number;
    readonly z: number;
    readonly groundY: number;
    readonly initialLit?: boolean;
    readonly useOwnLight?: boolean;
}

export class MirrorLantern {
    public readonly id: string;
    public readonly group = new THREE.Group();

    private readonly glowMat: THREE.MeshStandardMaterial;
    private readonly light: THREE.PointLight | null;
    private readonly phase: number;
    private readonly geos: THREE.BufferGeometry[] = [];
    private readonly mats: THREE.Material[] = [];
    private currentIntensity: number;

    constructor(options: MirrorLanternOptions) {
        this.id = options.id;
        this.phase = (options.x * 1.37 + options.z * 2.11) % (Math.PI * 2);

        // Sink -0.05m so base sits cleanly on uneven terrain
        this.group.position.set(options.x, options.groundY - 0.05, options.z);

        const saltStoneMat = new THREE.MeshStandardMaterial({
            color: 0xe6ecf2,
            roughness: 0.78,
            metalness: 0.08,
        });
        applyFogLightClearing(saltStoneMat, 0.52);

        this.glowMat = new THREE.MeshStandardMaterial({
            color: 0xcffaf4,
            emissive: 0x62e8d8,
            emissiveIntensity: options.initialLit ? 1.35 : 0.0,
            roughness: 0.28,
            metalness: 0.15,
        });
        applyFogLightClearing(this.glowMat, 0.75);
        this.mats.push(saltStoneMat, this.glowMat);

        // Faceted 6-sided silhouette reads crisply in OrthographicCamera
        const baseGeo = new THREE.CylinderGeometry(0.24, 0.32, 0.2, 6);
        const base = new THREE.Mesh(baseGeo, saltStoneMat);
        base.position.y = 0.1;
        base.castShadow = true;
        base.receiveShadow = true;

        const shaftGeo = new THREE.CylinderGeometry(0.11, 0.15, 0.64, 6);
        const shaft = new THREE.Mesh(shaftGeo, saltStoneMat);
        shaft.position.y = 0.52;
        shaft.castShadow = true;

        const prismGeo = new THREE.OctahedronGeometry(0.18, 0);
        const prism = new THREE.Mesh(prismGeo, this.glowMat);
        prism.position.y = 1.02;

        // Avoid radiusTop = 0 ConeGeometry bug in r169 by using CylinderGeometry(0.025, ...)
        const capGeo = new THREE.CylinderGeometry(0.025, 0.34, 0.24, 6);
        const cap = new THREE.Mesh(capGeo, saltStoneMat);
        cap.position.y = 1.3;
        cap.castShadow = true;

        this.group.add(base, shaft, prism, cap);
        this.geos.push(baseGeo, shaftGeo, prismGeo, capGeo);

        // Keep light visible = true at all times; modulate intensity only
        this.currentIntensity = options.initialLit ? 1.4 * POINT_LIGHT_SCALE : 0;
        if (options.useOwnLight !== false) {
            this.light = new THREE.PointLight(0x88f5e8, this.currentIntensity, 7.5, 1.8);
            this.light.position.set(0, 1.04, 0);
            this.group.add(this.light);
        } else {
            this.light = null;
        }
    }

    public update(dt: number, elapsedTime: number, isLit: boolean): void {
        const shimmer = 0.92 + 0.08 * Math.sin(elapsedTime * 3.8 + this.phase);
        const targetEmissive = isLit ? 1.35 * shimmer : 0.0;
        const targetLight = isLit ? 1.4 * shimmer * POINT_LIGHT_SCALE : 0.0;

        this.glowMat.emissiveIntensity = THREE.MathUtils.lerp(
            this.glowMat.emissiveIntensity,
            targetEmissive,
            Math.min(1, dt * 6),
        );
        this.currentIntensity = THREE.MathUtils.lerp(
            this.currentIntensity,
            targetLight,
            Math.min(1, dt * 6),
        );
        if (!isLit && this.currentIntensity <= 0.015) this.currentIntensity = 0;
        if (this.light) this.light.intensity = this.currentIntensity;
    }

    public dispose(): void {
        for (const geo of this.geos) geo.dispose();
        for (const mat of this.mats) mat.dispose();
    }
}
```

---

### Pattern B: Multi-Part Merged Geometry with Vertex Colors (`mergeGeometryParts`)

Use `mergeGeometryParts()` (`src/assets/prefabs/mergeParts.ts`) whenever building multi-piece rocks, crystal clusters, shrines, or trees so all static pieces sharing a material merge into a single draw call. Always keep attribute sets identical across merged parts (e.g., all parts have `position`, `normal`, `uv`, and `color` if using `vertexColors: true`).

```ts
import * as THREE from 'three';
import { mergeGeometryParts, type MergePartSpec } from './mergeParts';

export interface CrystalSpireBuild {
    readonly group: THREE.Group;
    dispose(): void;
}

function paintVerticalGradient(
    geo: THREE.BufferGeometry,
    bottomHex: number,
    topHex: number,
): THREE.BufferGeometry {
    // Convert to non-indexed before mergeGeometryParts if computing per-vertex attributes
    const g = geo.index ? geo.toNonIndexed() : geo;
    const pos = g.attributes.position as THREE.BufferAttribute;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
    }
    const span = Math.max(0.001, maxY - minY);
    const cBot = new THREE.Color(bottomHex);
    const cTop = new THREE.Color(topHex);
    const cTmp = new THREE.Color();
    const colors = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i++) {
        const t = (pos.getY(i) - minY) / span;
        cTmp.copy(cBot).lerp(cTop, t);
        colors[i * 3] = cTmp.r;
        colors[i * 3 + 1] = cTmp.g;
        colors[i * 3 + 2] = cTmp.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return g;
}

export function buildCrystalSpireCluster(seed = 1): CrystalSpireBuild {
    const group = new THREE.Group();
    const parts: MergePartSpec[] = [];
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();

    const specs = [
        { x: 0, z: 0, h: 2.2, r: 0.34, rx: 0.06, rz: -0.08 },
        { x: 0.34, z: 0.18, h: 1.45, r: 0.24, rx: 0.18, rz: 0.22 },
        { x: -0.28, z: -0.2, h: 1.15, r: 0.22, rx: -0.15, rz: -0.24 },
    ];

    for (let i = 0; i < specs.length; i++) {
        const sp = specs[i]!;
        const raw = new THREE.CylinderGeometry(0.03, sp.r, sp.h, 6);
        raw.translate(0, sp.h * 0.5 - 0.06, 0);
        const colored = paintVerticalGradient(raw, 0x8ea7bf, 0xe8f6ff);
        if (colored !== raw) raw.dispose();

        e.set(sp.rx, seed * 0.7 + i * 1.1, sp.rz);
        q.setFromEuler(e);
        p.set(sp.x, 0, sp.z);
        s.set(1, 1, 1);
        m.compose(p, q, s);

        parts.push({ geo: colored, matrix: m.clone() });
    }

    const mergedGeo = mergeGeometryParts(parts);
    const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.24,
        metalness: 0.12,
    });

    const mesh = new THREE.Mesh(mergedGeo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    return {
        group,
        dispose(): void {
            mergedGeo.dispose();
            mat.dispose();
        },
    };
}
```

---

### Pattern C: Pre-Allocated Animated VFX (`InstancedMesh` kept dormant at scale 0)

When a prop emits particles or pulse rings (like the weathered Torii orbs in `placedProps.ts` or `MoonGuideWisp.ts`), pre-allocate the `InstancedMesh` and `Float32Array` state once at creation, keep `visible = true`, and hide inactive instances with a zero-scale matrix.

```ts
const MAX_SPARKS = 18;
const sparkGeo = new THREE.OctahedronGeometry(0.045, 0);
const sparkMat = new THREE.MeshBasicMaterial({
    color: 0x9efcf0,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
});
const sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, MAX_SPARKS);
sparkMesh.visible = true; // Never toggle visible at runtime
sparkMesh.frustumCulled = false;

const dummy = new THREE.Object3D();
dummy.scale.setScalar(0);
dummy.updateMatrix();
for (let i = 0; i < MAX_SPARKS; i++) {
    sparkMesh.setMatrixAt(i, dummy.matrix);
}
sparkMesh.instanceMatrix.needsUpdate = true;
```

---

## 4. Wiring a New Prefab into `src/zones/placedProps.ts`

Every placed prop follows this 4-step registration in `src/zones/placedProps.ts` (and automatically appears in the dev `SceneEditor`):

```ts
// 1. Add to PrefabKind union:
export type PrefabKind =
    | /* ...existing kinds... */
    | 'mirrorLantern'
    | 'tidepoolMirror'
    | 'mirageBridge'
    | 'crystalSpire'
    | 'zenithAltar';

// 2. Add to PREFAB_CATALOG (SceneEditor reads this directly):
export const PREFAB_CATALOG: Record<PrefabKind, PrefabDef> = {
    /* ... */
    tidepoolMirror: { label: 'Tidepool Mirror' },
    crystalSpire: { label: 'Crystal Spire', variants: ['Cluster', 'Arch'] },
};

// 3. Handle in createPlacedProp(...) switch:
case 'tidepoolMirror': {
    const mirror = buildTidepoolMirror();
    mirror.group.position.set(prop.x, groundY, prop.z);
    mirror.group.rotation.y = rotY;
    mirror.group.scale.setScalar(scale);
    root.add(mirror.group);

    // Optional collider if solid pedestal:
    colliders.push({ x: prop.x, z: prop.z, radius: 0.72 * scale });

    // Optional interaction prompt:
    interactables.push({
        id: `tidepool-mirror-${index}`,
        label: 'Touch Tidepool Mirror',
        x: prop.x,
        z: prop.z,
        radius: 1.9,
        onInteract: () => ctx.resetTidewalkCooldown?.(prop.x, prop.z),
    });

    // Optional per-frame update & mandatory disposal:
    updaters.push((dt, elapsedTime) => mirror.update(dt, elapsedTime));
    disposers.push(() => mirror.dispose());
    break;
}
```

### Checklist Before Finishing Any Prefab
- [ ] Local origin at `y = 0`, forward facing `+Z`, slight `-0.03` to `-0.05 m` grounding skirt.
- [ ] `PointLight` and deferred VFX meshes stay `visible = true` permanently (modulated via `intensity` / `opacity` / scale-`0` matrices).
- [ ] No `material.needsUpdate = true` or geometry/buffer allocations inside `update()` or `onInteract()`.
- [ ] `applyFogLightClearing` / `applyFogClearingToObject` wired where appropriate.
- [ ] `dispose()` frees every `BufferGeometry`, `Material`, and `Texture` created by the instance.
- [ ] Run `npm run build` (`tsc && vite build`) and the production editor-exclusion `grep` check after wiring into `placedProps.ts`.
