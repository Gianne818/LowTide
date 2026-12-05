---
name: lowtide-threejs-perf
description: >-
  Three.js rendering, mobile GPU optimization, camera blending, lighting pools, and fog/water shader conventions for LowTide.
  Use when adding or debugging 3D meshes, foliage, lighting, fog/mist, water, camera transitions, or mobile FPS drops.
---

# LowTide Three.js & Mobile Performance

## Camera Blending (`src/main.ts`)
- **Ortho <-> Perspective transitions**: Never use exponential `lerp` + `smoothstep` easing toward `ISO_MATCH_FOV` (`18°`) when exiting bench/pavilion/shrine views — it stalls at `18°` and visibly snaps into `OrthographicCamera`. Drive a clean linear blend to `0` so the perspective-to-ortho handoff is seamless.
- **Tea Pavilion lock**: Inside a pavilion, lock camera focus to `lastPavilionAnchor` instead of following player walking; keep `activePavilion` intact while sitting/standing on the pavilion bench so exiting the bench blends back smoothly instead of snapping to sky view.
- **Tide-shift overview**: Wait for the camera to zoom out to `fixedCamTarget` (`computeMinZoom`) before launching the pale wind shockwave ring (`TeaPavilion.ts`).
- **Follow-camera bounds**: Clamp `followTarget` using `zone.worldSize`, viewport aspect, pitch, and `cameraZoom` so unfinished map edges stay off-screen.
- **Landing screen throttle**: Boot `EntryPortal` at `'low'` quality and `30` FPS (except `?editor=1`), restoring saved `graphicsQuality` and `fpsCap` on enter without overwriting user preferences.

## Mobile GPU & Shader Rules
- **Never toggle `.visible` on any `PointLight` at runtime**: Keep both pooled (`StoneLantern.ts`, `ResourceSystem.ts`, `warmLightPool` and ground-glow pool in `main.ts`) and standalone (`MoonGuideWisp.ts`, `CurrentMinnows.ts`, torii `absorbLight` in `placedProps.ts`) `PointLight` instances permanently in `scene` with `visible = true` and `intensity = 0` when dormant; modulate only `intensity`. Changing active light count mutates `NUM_POINT_LIGHTS` and triggers a synchronous scene-wide WebGL shader recompile stall.
- **Conditional `useOwnLight` on multi-instance/runtime props**: Prefabs with local lights (`PrismPad`, `TidepoolMirror`, `ZenithAltar`, `MirageBridge`, `ScryingCrystal`, `SaltShrine`, `TeaPavilion`, `MirrorGate`) must accept `{ useOwnLight?: boolean }`, omitting `PointLight` when batched on mobile (`batchStaticFoliage()`) or when dynamically placed by players mid-session (`placeOwnScryProp()`).
- **Use emissive/ground-glow meshes over per-player lights**: For subtle tree visibility around local/remote wanderers (`Wanderer.ts`, `RemoteWanderers.ts`), use lightweight pooled/attached ground glow discs or emissive accents rather than allocating a `PointLight` per player.
- **Never toggle `.visible` on deferred VFX meshes**: Keep glow rings, `InstancedMesh` particle bursts, and additive or fog-hooked meshes `visible = true` from init with `opacity = 0`, `uIntensity = 0`, or zero-scale instance matrices (or pre-warm with `renderer.compile()` / `compileAsync()` during zone load) so the first trigger never compiles shaders mid-gameplay.
- **Texture stability (`ScryingCrystal`)**: Keep a `1x1` `DataTexture` bound on `screenMat.map` from construction when swapping to/from live WebRTC `VideoTexture` or YouTube `CanvasTexture`, preserving `USE_MAP` without recompiling shaders.
- **No runtime shader-define mutations or `material.needsUpdate = true` in callbacks**: Fix `transparent`, `blending` (`AdditiveBlending` vs `NormalBlending`), `depthWrite`, `side`, `vertexColors`, `flatShading`, and `wireframe` at construction. Animate only uniforms, `opacity`, `color`, or `emissiveIntensity`. In `applyGraphicsQuality()`, set `mat.needsUpdate = true` only when shadow or light-slot flags actually change.
- **Pre-allocate VFX geometry & buffers at mount**: Build `BufferGeometry`, `InstancedMesh`, and `Float32Array` arrays once when mounting a prop/prefab; never allocate geometries or upload new buffers inside `update()` or interaction callbacks.
- **Keep trigger frames non-blocking**: Avoid synchronous large-state serialization spikes on VFX-start frames and use `AudioEngine`'s pre-baked buffers or live oscillator synthesis instead of on-the-fly `decodeAudioData`.
- **No `PointsMaterial` under `OrthographicCamera`**: Perspective size attenuation collapses `PointsMaterial` to sub-pixel specks in ortho view. Use `InstancedMesh` batches (`WeatherParticles.ts`, `ResourceSystem.ts`) or camera-facing billboards (`MistField.ts`).
- **Batch foliage & static parts**: Use `mergeGeometryParts()` (`src/assets/prefabs/mergeParts.ts`) and `InstancedMesh` (`GrassField`, `CoastalPine`, `StorybookOak`) instead of dozens of un-instanced shadow-casting tree draw calls.
- **Three.js r169 `ConeGeometry` pitfall**: `radiusTop = 0` skips half the ring triangles; always pass a tiny non-zero `radiusTop` (e.g. `0.025`).
- **Tone mapping & glowing pickups**: Under `ACESFilmicToneMapping`, bright additive cores bleach flat white. Pair an opaque saturated core (`MeshBasicMaterial`) with a separate translucent additive outer/star aura (`ResourceSystem.ts`).
- **Zone disposal**: Every prefab and `ZoneInstance` must dispose all created geometries, materials, and textures in `dispose()` so `ZoneManager.loadZone()` never leaks GPU memory.

## Fog Clearing & Weather Shaders (`src/assets/prefabs/MistField.ts`)
- `onBeforeCompile` hooks must replace `#include <fog_fragment>` directly (not expanded GLSL) and set `customProgramCacheKey`.
- Register active warm/collectible light sources in `updateFogClearLights` (`uClearLights[16]`) and apply `applyFogClearingToObject(obj, 0.42)` across zones, `Wanderer`, `RemoteWanderers`, and `?editor=true` prop builds.
- For transparent weather streaks (`WeatherParticles.ts` rain), attenuate alpha in heavy fog (`fadeAlphaScale`) instead of relying on default `fog: true` tinting.

## Verification
- Run `npm run build` and test `low` / `medium` / `high` presets without console WebGL warnings or shader stalls.
