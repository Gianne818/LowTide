# Stage 2 Remaining 3D Assets — External AI Build Brief

**Updated:** 2026-12-04 · [Glass Flats Design](features/glass-flats/design.md) · [3D Modeling Style Guide](3D_MODELING_STYLE_GUIDE.md)

Use this brief to build the remaining procedural Three.js (`^0.169.0`, TypeScript `strict: true`) 3D assets for **Stage 2 (Glass Flats + Moon Lv3)** and **Screen-Sharing**.

Already completed (do **not** recreate):
- `src/assets/prefabs/MirrorLantern.ts`
- `src/assets/prefabs/TidepoolMirror.ts`
- `src/assets/prefabs/MirageBridge.ts`
- `src/assets/prefabs/CrystalSpire.ts`
- `src/assets/prefabs/ZenithAltar.ts`
- `src/assets/prefabs/GlassKalimba.ts` *(includes `buildHeldGlassKalimba()`)*
- `src/assets/prefabs/ScryingCrystal.ts`
- `src/assets/prefabs/MirrorGate.ts`
- `src/assets/prefabs/SaltFlora.ts`
- `src/assets/prefabs/PrismPad.ts`
- `src/entities/wanderer/hair/crescentCrownHair.ts`

Remaining from this brief: **Asset 7 only** (`MoonGuideWisp.ts` Lv3 halo + `'glide'` burst, and `WandererEffects.ts` Lunar Glide trail).

---

## Mandatory Engine & Style Invariants

Follow [3D Modeling Style Guide](3D_MODELING_STYLE_GUIDE.md) strictly on every file:
1. **Orthographic diorama readability (`1 unit = 1 m`):** Chunky silhouettes, forward `+Z`, local origin `y = 0` with `-0.04` to `-0.05 m` grounding burial on stone bases.
2. **Never toggle `.visible` on any `PointLight` or deferred VFX mesh at runtime:** Keep `visible = true` forever; modulate only `light.intensity`, `material.opacity`, `material.emissiveIntensity`, or zero-scale instance matrices (`scale.setScalar(0)`).
3. **Never set `material.needsUpdate = true` or allocate geometries/buffers inside `update()` or callbacks.**
4. **Use `mergeGeometryParts()`** (`src/assets/prefabs/mergeParts.ts`) for static multi-part meshes sharing a material. Note: `mergeGeometryParts` disposes input geometries automatically when `disposeSource !== false`.
5. **Three.js `r169` `ConeGeometry` pitfall:** Always pass `radiusTop >= 0.025` (or use `CylinderGeometry(0.03, rBottom, h, segs)`).
6. **Fog clearing & tone mapping:** Call `applyFogLightClearing(mat, strength)` (`src/assets/prefabs/MistField.ts`) on standard materials. Under `ACESFilmicToneMapping`, keep opaque saturated cores paired with translucent additive auras rather than over-bright additive cores.
7. **Complete `dispose()`:** Dispose every owned `BufferGeometry`, `Material`, and `Texture`.

---

## Asset 1 — Screen-Sharing Crystal (`src/assets/prefabs/ScryingCrystal.ts`)

A tall, framed salt-crystal / beveled mirror monolith where multiplayer room participants can share and watch a live screen stream in 3D (and expand to a UI modal).

### Visual & Structural Spec
* **Dimensions:** `~2.4 m` tall, `~2.5 m` wide, facing `+Z`.
* **Base & Frame (merged):**
  * Stepped octagonal/beveled salt-stone plinth (`-0.05 m` burial) with brass trim collar.
  * Left & right faceted salt-crystal pillars flanking a `16:9` screen recess (`~2.2 m × 1.24 m`), topped by a brass lunar crescent finial.
* **Dual-Layer Screen Surface (no runtime shader recompiles!):**
  * **Idle Mirror Backing (`PlaneGeometry(2.16, 1.22)`):** `MeshStandardMaterial` (`color: 0xaadbe8`, `emissive: 0x3ba8c4`, `roughness: 0.14`, `metalness: 0.65`) always `visible = true`.
  * **Live Stream Overlay (`PlaneGeometry(2.16, 1.22)` at `+0.006 m` in front):** `MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 })` always `visible = true`.
    * When a `THREE.VideoTexture` is attached via `setScreenTexture(tex: THREE.VideoTexture | null)`, assign `screenMat.map = tex` (or keep a `1×1` placeholder `DataTexture` at boot so `USE_MAP` shader define never mutates mid-frame!) and fade `opacity` to `1` while active, back to `0` when stopped.
* **VFX & Light:**
  * Permanent `THREE.PointLight(0x88f2ff, 0, 8.5, 1.8)` (`visible = true`, `intensity` ramps up when active).
  * Pre-allocated `InstancedMesh` (`12` drifting shimmer motes around the frame, scale `0` when idle).

### Required Exports
```ts
export interface ScryingCrystalOptions {
    readonly useOwnLight?: boolean;
}
export class ScryingCrystal {
    public readonly group: THREE.Group;
    public setScreenTexture(tex: THREE.Texture | null): void;
    public update(dt: number, elapsedTime: number, active: boolean): void;
    public dispose(): void; // Does NOT dispose external VideoTexture
}
export function buildScryingCrystal(options?: ScryingCrystalOptions): ScryingCrystal;
```

---

## Asset 2 — Hand-Held Glass Kalimba (`src/assets/prefabs/GlassKalimba.ts`)

`GlassKalimba.ts` currently builds the world pickup pedestal. `WandererRig.ts` also needs a bare **hand-held** instrument build (matching `buildSunStarUkulele()` in `src/assets/prefabs/SunStarUkulele.ts` and `buildCoastalOcarina()` in `src/assets/prefabs/CoastalOcarina.ts`) mounted onto `torsoGroup`.

### Visual & Structural Spec
* **Export inside `src/assets/prefabs/GlassKalimba.ts`:**
  ```ts
  export interface HeldGlassKalimbaBuild {
      readonly group: THREE.Group;
      dispose(): void;
  }
  export function buildHeldGlassKalimba(): HeldGlassKalimbaBuild;
  ```
* **Proportions:** Centered around `(0, 0, 0)`, facing `+Z`, total height `~0.34 m`, width `~0.26 m`, thickness `~0.045 m` (matches `SunStarUkulele` scale `~0.92` in `WandererRig`).
* **Parts (no plinth, no `PointLight`, no `InstancedMesh` sparkles, no aura sphere):**
  * Octagonal translucent ice-glass soundboard (`MeshStandardMaterial`, `opacity: 0.88`)
  * Brass sound-hole bezel (`TorusGeometry`), bridge bar, and `7` V-fanned staggered metallic tines (`mergeGeometryParts`).

---

## Asset 3 — Shrine Headpiece: Crescent Crown (`src/entities/wanderer/hair/crescentCrownHair.ts`)

Drop-in `HairStyleDefinition` auto-discovered by `src/entities/wanderer/hair/HairStyle.ts` and sold at Forest/Mirror Shrines for Stage 2.

### Technical Constraints (from `arrowHair.ts` & `lowtide-world-prefabs`)
* Match `WandererRig` head ellipsoid constants exactly so nothing clips:
  ```ts
  const HEAD_RX = 0.18236;
  const HEAD_RY = 0.1786;
  const HEAD_RZ = 0.1974;
  ```
* Supply linear grayscale `color` vertex attributes (`convertSRGBToLinear()`) or clean pale-brass/starlight materials; export:
  ```ts
  export const hairStyle: HairStyleDefinition = {
      id: 'crescentCrown',
      label: 'Crescent Crown',
      build: buildCrescentCrownHair,
  };
  ```
* **Silhouette:** A delicate sweeping brass/silver circlet hugging the brow & temples with an upturned crescent moon crest + floating tiny star-prism above the forehead, plus subtle hair strands framing the temples (`createAhogeGeometry` from `./HairStyle`).

---

## Asset 4 — Capstone Mirror Gate (`src/assets/prefabs/MirrorGate.ts`)

Landmark portal guarding the inner sanctuary in `glass_flats_zenith` (unlocks once all `12` Glass Flats Mirror Lanterns are lit).

### Visual & Structural Spec
* **Dimensions:** `~4.4 m` clear arch span along `X`, `~4.2 m` tall, facing `+Z`.
* **Structure:**
  * Twin stepped salt-stone & crystal pylon piers (`mergeGeometryParts` with vertex gradients) bridged by a sweeping crescent lintel with brass celestial inlays.
  * **Seal Veil (`PlaneGeometry` / octagonal energy sheet):** `MeshBasicMaterial` (`color: 0x7ef2ff`, `transparent: true`, `blending: THREE.AdditiveBlending`, `depthWrite: false`, `side: THREE.DoubleSide`), `visible = true` forever. When `unlocked === false`, pulses gently at `opacity ~0.28`; when `unlocked === true`, fades smoothly to `opacity = 0`.
  * **Pre-allocated `InstancedMesh` ward motes (`16`):** Orbit in the archway while locked, burst outward and shrink to scale `0` on unlock.
  * Permanent `PointLight` (`intensity` shifts from dim cool `0.4` locked to warm-cyan surge on unlock).
* **Required API:**
  ```ts
  export class MirrorGate {
      public readonly group: THREE.Group;
      public update(dt: number, elapsedTime: number, unlocked: boolean): void;
      public dispose(): void;
  }
  export function buildMirrorGate(options?: { readonly useOwnLight?: boolean }): MirrorGate;
  ```

---

## Asset 5 — Salt-Flats Ground Dressing (`src/assets/prefabs/SaltFlora.ts`)

Replaces green meadow foliage on the pale `saltflats` terrain theme so `glass_flats_shoal`, `glass_flats_basin`, and `glass_flats_zenith` look cohesive.

### Variants & Spec
* `export type SaltFloraVariant = 'CrystalReeds' | 'SaltTuft' | 'SeaGlass';`
* **`CrystalReeds`:** `7–11` slender, gently curved translucent pale-cyan/frosted stalks fanned out of a tiny salt-crust mound (merged into 1–2 draw calls).
* **`SaltTuft`:** Low rosette of crisp silvery-white/ice-blue crystalline blades (`~0.35 m` tall) for scattering along shore rims.
* **`SeaGlass`:** Cluster of `4–6` tumbled, low-poly rounded sea-glass pebbles (`IcosahedronGeometry` scaled/flattened, `roughness: 0.22`, frosted pastel aqua/lavender/pearl vertex colors).
* Zero `PointLight`s; `applyFogLightClearing(mat, 0.42)`; optional gentle wind sway on root `group` or pivot.
* **Required API:**
  ```ts
  export interface SaltFloraOptions {
      readonly variant?: SaltFloraVariant;
      readonly seed?: number;
  }
  export interface SaltFloraBuild {
      readonly group: THREE.Group;
      update?(dt: number, elapsedTime: number): void;
      dispose(): void;
  }
  export function buildSaltFlora(options?: SaltFloraOptions): SaltFloraBuild;
  ```

---

## Asset 6 — Prism Bounce Pad (`src/assets/prefabs/PrismPad.ts`) *(Optional / Stage 2 Jump Pad)*

Glass Flats counterpart to `BellJellyfish.ts` for launching the Wanderer up onto elevated crystal ledges or into **Lunar Glide**.

* **Visuals:** Floating faceted lotus-prism dish (`~1.2 m` diameter) hovering above a shallow brass/salt ring, with a translucent aqua core and `3` orbiting crystal petals.
* **Interface compatibility:** Expose `checkTrigger(px, py, pz, facing, tideY): JumpPadTrigger | null` (importing `JumpPadTrigger` from `../entities/wildlife/BellJellyfish`), `triggerBounce()`, `update(dt, elapsedTime, tideY)`, and `dispose()` — matching `BellJellyfish` squish/flash recoil and pre-allocated pulse ring.

---

## Asset 7 — Moon Level 3 & Lunar Glide VFX Hooks

Updates to existing entity classes (do **not** break existing `Lv1`/`Lv2` visuals):

1. **`src/entities/MoonGuideWisp.ts`:**
   * Widen `MoonAbilityKind` to `'tide' | 'tidewalk' | 'glide'` and `moonLevel` to `1 | 2 | 3`.
   * Add a Level 3 visual tier on `vessel` (e.g., an outer slender tilted starlight halo ring + twin tiny orbital prism shards kept `visible = true` and hidden via scale `0.0001` / `opacity = 0` below `moonLevel === 3`).
   * Handle `kind === 'glide'` in `triggerAbilityEffect()` using a pre-allocated upward crescent-wind burst ring + `16` rising feather-mote `InstancedMesh` particles (all `visible = true` at boot, dormant at scale `0`).
2. **`src/entities/wanderer/WandererEffects.ts`:**
   * Add `setLunarGlideActive(active: boolean, dt: number, elapsedTime: number): void`: pre-allocated under-foot buoyant moon-ring + trailing star-motes (`InstancedMesh`, scale `0` when inactive) that shimmer softly beneath the Wanderer during `Lunar Glide`.

---

## Verification Checklist for Completing Agent

After adding or wiring these files:
1. `npm run build` (`tsc && vite build`) passes with exit code `0`.
2. Production editor-exclusion check passes:
   ```bash
   ! grep -rnE "lt-editor|SceneEditor|EditorViewport|TransformControls|OrbitControls|__editor/|lowtide_editor_resume" dist/
   ```
3. `python3 ~/.gemini/config/skills/game-docs/scripts/check_docs.py docs` reports `0` errors.
