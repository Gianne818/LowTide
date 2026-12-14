import * as THREE from 'three';
import { buildTerrainTexture } from '../../assets/textures/terrainPainter';
import { createMossyBoulders, createSkipPebbleCluster } from '../../assets/prefabs/Boulders';
import { GrassField, type GrassSample } from '../../assets/prefabs/GrassField';
import { createSteppingStoneCluster } from '../../assets/prefabs/SteppingStone';
import { StoneLantern } from '../../assets/prefabs/StoneLantern';
import { TeaPavilion } from '../../assets/prefabs/TeaPavilion';
import { WeepingWillowGrove } from '../../assets/prefabs/WeepingWillow';
import { WoodenPier } from '../../assets/prefabs/WoodenPier';
import type { Interactable } from '../../entities/InteractableManager';
import { Crane } from '../../entities/wildlife/Crane';
import { KoiSchool } from '../../entities/wildlife/KoiSchool';
import type { LanternProgress, ZoneBuildContext, ZoneDefinition, ZoneInstance } from '../ZoneTypes';
import {
    createTerrainHooks,
    mountPlacedProps,
    sampleTerrainDelta,
    type PlacedZoneJson,
} from '../placedProps';
import placedPropsData from './placedProps.json';
import {
    BOULDERS,
    CRANE_HOME,
    FIXED_CAMERA_TARGET,
    LANTERN_PLACEMENTS,
    SKIP_SPOT,
    SPAWN_POINT,
    TERRACE_MOMENTS,
    WILLOW_PLACEMENTS,
} from './layout';
import {
    distToSegment,
    getFoamMask,
    getPavilionShadowMask,
    getSandbarMask,
    getSandPathFactor,
    getSteppingStoneHeight,
    getSurfaceHeight,
    getTerrainHeight,
    isOnSteppingStoneCauseway,
    PAVILION_BASE_Y,
    PAVILION_POS,
    PIER_CONFIG,
    PIER_MATH,
    STEPPING_STONES,
    WORLD_SIZE,
} from './terrain';

const ALL_LANTERN_IDS = LANTERN_PLACEMENTS.map((l) => l.id);

function sampleMeadowGrass(): GrassSample[] {
    const samples: GrassSample[] = [];
    let attempts = 0;
    while (samples.length < 2450 && attempts < 16000) {
        attempts++;
        const rx = (Math.random() - 0.5) * 30.0;
        const rz = (Math.random() - 0.5) * 25.0 + 1.0;
        const h = getTerrainHeight(rx, rz);
        const dCove = distToSegment(rx, rz, -2.5, 4.1, -8.8, 7.9);
        const minGrassH = dCove < 3.0 ? 0.56 : 0.46;
        if (h < minGrassH) continue;
        if (getSandPathFactor(rx, rz) > 0.24) continue;
        if (Math.hypot(rx - PAVILION_POS.x, rz - PAVILION_POS.z) < 3.05) continue;
        samples.push({ x: rx, y: h - 0.03, z: rz });
    }
    return samples;
}

export const terraceMeadowZone: ZoneDefinition = {
    id: 'terraceMeadow',
    name: 'Terrace Meadow',
    moments: TERRACE_MOMENTS,

    build(ctx: ZoneBuildContext): ZoneInstance {
        const root = new THREE.Group();
        const pendingTimeouts: number[] = [];

        // 1. Sculpted terrain mesh
        const terrainGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, 96, 96);
        terrainGeo.rotateX(-Math.PI / 2);

        const terrainMat = new THREE.MeshLambertMaterial();
        const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
        terrainMesh.receiveShadow = true;
        root.add(terrainMesh);

        let terrainTex: THREE.CanvasTexture | null = null;
        const zoneData = placedPropsData as PlacedZoneJson;
        const paintTerrain = (): void => {
            const nextTex = buildTerrainTexture({
                worldSize: WORLD_SIZE,
                getTerrainHeight: terrain.getHeight,
                getPathFactor: getSandPathFactor,
                getShadowMask: getPavilionShadowMask,
                getSandbarMask,
                getSurfacePaint: terrain.sampleSurfacePaint,
                getSaltPaint: terrain.sampleSaltPaint,
                getValleyPaint: terrain.sampleValleyPaint,
                getPaddyPaint: terrain.samplePaddyPaint,
            });
            terrainTex?.dispose();
            terrainTex = nextTex;
            terrainMat.map = nextTex;
            terrainMat.needsUpdate = true;
        };
        const lowQuality = Boolean(ctx.isLowQuality?.());
        const effectsTier = ctx.getEffectsQuality?.() ?? (lowQuality ? 'low' : 'high');
        const useOwnLight = !ctx.batchStaticFoliage?.();
        const terrain = createTerrainHooks(
            root,
            terrainMesh,
            WORLD_SIZE,
            getTerrainHeight,
            SPAWN_POINT,
            zoneData,
            paintTerrain,
            { lowQuality, effectsTier, useSimpleMaterials: true },
        );
        terrain.syncVertices();
        paintTerrain();

        // 2. Landmarks & Props
        const pavilion = new TeaPavilion({
            x: PAVILION_POS.x,
            z: PAVILION_POS.z,
            baseY: PAVILION_BASE_Y,
        });
        root.add(pavilion.group);

        const pier = new WoodenPier(PIER_CONFIG);
        root.add(pier.group);

        const steppingStones = createSteppingStoneCluster(STEPPING_STONES);
        root.add(steppingStones.group);

        const skipPebbles = createSkipPebbleCluster(SKIP_SPOT.x, SKIP_SPOT.z, terrain.getHeight);
        root.add(skipPebbles.group);

        const boulders = createMossyBoulders(BOULDERS, terrain.getHeight);
        root.add(boulders.group);

        // 3. Persistent Stone Lanterns
        const lanterns = LANTERN_PLACEMENTS.map((lp) => {
            const lantern = new StoneLantern({
                id: lp.id,
                name: lp.name,
                x: lp.x,
                z: lp.z,
                groundY: terrain.getHeight(lp.x, lp.z),
                initialLit: ctx.isLanternLit('terraceMeadow', lp.id),
                useOwnLight,
            });
            root.add(lantern.group);
            return lantern;
        });

        // 4. Weeping Willows & Swaying Meadow Grass
        const willowGrove = new WeepingWillowGrove();
        for (const w of WILLOW_PLACEMENTS) {
            willowGrove.addWillow(w, terrain.getHeight);
        }
        root.add(willowGrove.group);

        const grassField = new GrassField({
            samples: sampleMeadowGrass(),
            flowerCount: lowQuality ? 65 : 135,
            lowQuality,
        });
        root.add(grassField.group);

        // 5. Wildlife
        const crane = new Crane({
            x: CRANE_HOME.x,
            z: CRANE_HOME.z,
            groundY: terrain.getHeight(CRANE_HOME.x, CRANE_HOME.z),
            rotationY: CRANE_HOME.rotationY,
        });
        root.add(crane.group);

        const koiCenter = PIER_MATH.localToWorld(PIER_CONFIG.length + 0.35, -1.65);
        const koiSchool = new KoiSchool({ centerX: koiCenter.x, centerZ: koiCenter.z });
        root.add(koiSchool.group);

        const lanternIds: string[] = [...ALL_LANTERN_IDS];
        const getLanternProgress = (): LanternProgress => {
            let lit = 0;
            for (const id of lanternIds) {
                if (ctx.isLanternLit('terraceMeadow', id)) lit++;
            }
            return { lit, total: lanternIds.length };
        };
        const onLanternChanged = (isNowLit: boolean): void => {
            if (isNowLit) {
                ctx.unlockMoment('lantern');
            }
        };

        const placedProps = mountPlacedProps(root, zoneData, terrain.getHeight, ctx, {
            lanternZoneId: 'terraceMeadow',
            onLanternToggled: (_id, isNowLit) => onLanternChanged(isNowLit),
        });
        lanternIds.push(...placedProps.lanternIds);

        // 6. Contextual Interactables
        const interactables: Interactable[] = [];

        for (const l of lanterns) {
            interactables.push({
                id: `lantern_${l.id}`,
                x: l.x,
                z: l.z,
                radius: 2.05,
                cooldown: 0.8,
                getLabel: () =>
                    ctx.isLanternLit('terraceMeadow', l.id) ? 'Dim stone lantern' : 'Light stone lantern',
                action: () => {
                    const isNowLit = ctx.toggleLantern('terraceMeadow', l.id);
                    ctx.playLanternTone(isNowLit, l.x, l.z);
                    onLanternChanged(isNowLit);
                },
            });
        }

        interactables.push({
            id: 'wind_bell',
            x: pavilion.bellWorldPos.x,
            z: pavilion.bellWorldPos.z,
            radius: 2.15,
            cooldown: 3.0,
            getLabel: () => {
                if (ctx.areAllLanternsLit('terraceMeadow', lanternIds) && !ctx.hasWaterWalk()) {
                    return 'Ring bell to walk on water';
                }
                return ctx.isHighTide() ? 'Ring wind bell (Lower tide)' : 'Ring wind bell (Raise tide)';
            },
            action: () => {
                ctx.unlockMoment('pavilion');

                if (ctx.areAllLanternsLit('terraceMeadow', lanternIds) && !ctx.hasWaterWalk()) {
                    pavilion.ringBell(5.2, false);
                    ctx.playWindChime(0.32, 3, pavilion.bellWorldPos.x, pavilion.bellWorldPos.z);
                    ctx.playCinematic({
                        duration: 4.2,
                        peakTime: 0.52,
                        playerPose: 'blessing',
                        camera: {
                            distance: 4.1,
                            startAngle: 0.72,
                            orbitDelta: 0.65,
                            startHeight: 1.5,
                            peakHeight: 1.92,
                            lookAtOffsetY: 1.05,
                            fov: 42,
                            blendIn: 0.95,
                            blendOut: 1.05,
                        },
                        onPeak: () => {
                            ctx.playWindChime(0.4, 5, pavilion.bellWorldPos.x, pavilion.bellWorldPos.z);
                            ctx.unlockWaterWalk();
                        },
                    });
                } else {
                    pavilion.ringBell(4.6, true);
                    ctx.playWindChime(0.32, 3, pavilion.bellWorldPos.x, pavilion.bellWorldPos.z);
                    const nowHigh = ctx.toggleTide();
                    ctx.showToast(
                        nowHigh
                            ? 'The tide rises across the valley'
                            : 'The tide recedes, revealing the stepping stones',
                    );
                }
            },
        });

        interactables.push({
            id: 'sit_pavilion',
            x: PAVILION_POS.x - 0.55,
            z: PAVILION_POS.z - 0.25,
            radius: 1.55,
            cooldown: 0.6,
            getLabel: () => (ctx.isPlayerSitting() ? 'Stand up' : 'Sit in tea pavilion'),
            action: () => {
                ctx.toggleSit({
                    x: PAVILION_POS.x - 0.72,
                    y: PAVILION_BASE_Y + 0.16,
                    z: PAVILION_POS.z - 0.45,
                    facing: 0.65,
                    onPier: false,
                });
                ctx.unlockMoment('pavilion');
            },
        });

        interactables.push({
            id: 'pavilion_map',
            x: PAVILION_POS.x + 0.72,
            z: PAVILION_POS.z - 0.22,
            radius: 1.55,
            cooldown: 0.6,
            getLabel: () =>
                ctx.hasCoralTeleport?.() || ctx.hasGlassTeleport?.()
                    ? 'Open Wayfinder Map'
                    : 'Inspect Wayfinder Map',
            action: () => {
                if (ctx.hasCoralTeleport?.() || ctx.hasGlassTeleport?.()) {
                    ctx.openTeleportMap?.();
                } else {
                    const prog = ctx.getCoralLanternProgress?.();
                    const hint = prog ? ` (${prog.lit}/${prog.total})` : '';
                    ctx.showToast(
                        `Light all Coral Isle lanterns${hint} and awaken its Pavilion Wayfinder`,
                    );
                }
            },
        });

        interactables.push({
            id: 'sit_pier',
            x: pier.benchPos.x,
            z: pier.benchPos.z,
            radius: 1.65,
            requirePier: true,
            cooldown: 0.6,
            getLabel: () => (ctx.isPlayerSitting() ? 'Stand up' : 'Sit on pier bench'),
            action: () => {
                const seatWorld = PIER_MATH.localToWorld(PIER_CONFIG.length - 0.52, 0);
                ctx.toggleSit({
                    x: seatWorld.x,
                    y: PIER_MATH.getDeckY(PIER_CONFIG.length - 0.52) + 0.18,
                    z: seatWorld.z,
                    facing: -PIER_CONFIG.angle + Math.PI / 2,
                    onPier: true,
                });
            },
        });

        const koiInteractPos = PIER_MATH.localToWorld(PIER_CONFIG.length - 1.15, -0.35);
        interactables.push({
            id: 'feed_koi',
            x: koiInteractPos.x,
            z: koiInteractPos.z,
            radius: 1.95,
            requirePier: true,
            cooldown: 3.5,
            getLabel: () => 'Feed drifting koi',
            action: () => {
                koiSchool.excite(3.2);
                for (let i = 0; i < 3; i++) {
                    const timerId = window.setTimeout(() => {
                        ctx.spawnRipple(
                            koiCenter.x + (Math.random() - 0.5) * 1.1,
                            koiCenter.z + (Math.random() - 0.5) * 1.1,
                            0.85,
                        );
                        ctx.playWaterPlop(0.95 + i * 0.15, 0.11);
                    }, i * 160);
                    pendingTimeouts.push(timerId);
                }
                ctx.unlockMoment('water');
            },
        });

        interactables.push({
            id: 'skip_stone',
            x: SKIP_SPOT.x,
            z: SKIP_SPOT.z,
            radius: 1.95,
            cooldown: 2.2,
            isAvailable: () => ctx.canSkipStoneAt?.(SKIP_SPOT.x, SKIP_SPOT.z) ?? true,
            getLabel: () => 'Skip flat stone',
            action: () => {
                if (ctx.launchSkippedStone(SKIP_SPOT.x, SKIP_SPOT.z)) {
                    ctx.unlockMoment('water');
                }
            },
        });

        interactables.push({
            id: 'greet_crane',
            x: CRANE_HOME.x,
            z: CRANE_HOME.z,
            radius: 2.35,
            cooldown: 3.0,
            getLabel: () => 'Greet white crane',
            action: () => {
                crane.greet(2.6);
                ctx.playDistantBird(0.14);
                ctx.unlockMoment('islet');
            },
        });

        const warmLights = [
            ...lanterns.map((l) => ({
                getX: () => l.group.position.x,
                getY: () => l.group.position.y + 1.05,
                getZ: () => l.group.position.z,
                color: 0xffbb66,
                distance: 7.5,
                getIntensity: () => l.getLightIntensity(),
            })),
            ...placedProps.warmLights,
        ];

        const lanternPoints = [
            ...lanterns.map((l) => ({ id: l.id, x: l.x, z: l.z })),
            ...placedProps.lanternPoints,
        ];

        return {
            id: 'terraceMeadow',
            root,
            worldSize: WORLD_SIZE,
            spawnPoint: terrain.spawnPoint,
            fixedCameraTarget: new THREE.Vector3(
                FIXED_CAMERA_TARGET.x,
                FIXED_CAMERA_TARGET.y,
                FIXED_CAMERA_TARGET.z,
            ),
            raycastTargets: [terrainMesh, pier.group, pavilion.group, ...placedProps.raycastTargets],
            interactables: [...interactables, ...placedProps.interactables],
            moments: [...TERRACE_MOMENTS, ...terrain.moments],
            resourceSpots: placedProps.resourceSpots,
            wispSpots: placedProps.wispSpots,
            waterBoulders: [
                ...BOULDERS.map((b) => {
                    const gy = terrain.getHeight(b.x, b.z);
                    return {
                        x: b.x,
                        z: b.z,
                        r: b.r * 0.92 + 0.25,
                        groundY: gy,
                        topY: gy + b.r * b.sy * 1.38,
                    };
                }),
                ...placedProps.boulders,
            ],
            terrain,
            warmLights,
            lanternPoints,
            bellPoint: {
                x: pavilion.bellWorldPos.x,
                y: PAVILION_BASE_Y + 2.42,
                z: pavilion.bellWorldPos.z,
            },
            getLanternProgress,
            getPavilionAnchor(px: number, pz: number) {
                if (Math.hypot(px - PAVILION_POS.x, pz - PAVILION_POS.z) <= 2.65) {
                    return { x: PAVILION_POS.x, y: PAVILION_BASE_Y, z: PAVILION_POS.z, yaw: 0 };
                }
                return placedProps.getPavilionAnchor(px, pz);
            },
            getNearestLitLantern(px: number, pz: number) {
                let best = placedProps.getNearestLitLantern(px, pz);
                for (const l of lanterns) {
                    if (!ctx.isLanternLit('terraceMeadow', l.id)) continue;
                    const dx = l.x - px;
                    const dz = l.z - pz;
                    const distSq = dx * dx + dz * dz;
                    if (!best || distSq < best.distSq) {
                        best = { x: l.x, z: l.z, distSq };
                    }
                }
                return best;
            },
            navigation: {
                worldSize: WORLD_SIZE,
                getTerrainHeight: terrain.getHeight,
                getSurfaceHeight: (x, z, onPier, currentY) => {
                    if (onPier) {
                        const extraY = placedProps.getPierSurfaceHeight(x, z);
                        if (extraY !== null) {
                            const mainLoc = PIER_MATH.getLocal(x, z);
                            const onMain =
                                mainLoc.u >= -0.45 &&
                                mainLoc.u <= PIER_CONFIG.length + 0.15 &&
                                Math.abs(mainLoc.v) <= PIER_CONFIG.halfWidth + 0.15;
                            if (!onMain) return extraY;
                        }
                    }
                    const base = getSurfaceHeight(x, z, onPier);
                    if (onPier) return base;
                    const d = sampleTerrainDelta(terrain.delta, WORLD_SIZE, x, z);
                    let h = d === 0 ? base : Math.max(-1.05, base + d);
                    const climbY = placedProps.getClimbSurfaceHeight(x, z, currentY);
                    if (climbY !== null) h = Math.max(h, climbY);
                    const stoneY = placedProps.getSteppingStoneHeight(x, z);
                    if (stoneY !== null) h = Math.max(h, stoneY);
                    return h;
                },
                getSteppingStoneHeight: (x, z) =>
                    getSteppingStoneHeight(x, z) ?? placedProps.getSteppingStoneHeight(x, z),
                isOnSteppingStoneCauseway: (x, z) =>
                    isOnSteppingStoneCauseway(x, z) || placedProps.isOnSteppingStoneCauseway(x, z),
                pier: PIER_MATH,
                extraPiers: placedProps.piers,
                colliders: [
                    ...willowGrove.colliders,
                    ...BOULDERS.map((b) => ({ x: b.x, z: b.z, r: b.r * 0.92 + 0.25 })),
                    ...LANTERN_PLACEMENTS.map((l) => ({ x: l.x, z: l.z, r: 0.42 })),
                    ...placedProps.colliders,
                ],
                isBlocked: terrain.isBlocked,
                sampleCurrent: (x, z) =>
                    terrain.sampleMinnowStreams(x, z) ?? placedProps.sampleCurrent(x, z),
                checkJumpPad: (x, y, z, facing, tideY) =>
                    placedProps.checkJumpPad(x, y, z, facing, tideY),
            },
            getFoamMask,

            update(dt, elapsedTime, tideY, timeCfg, playerPos) {
                for (const l of lanterns) {
                    l.update(dt, elapsedTime, ctx.isLanternLit('terraceMeadow', l.id), timeCfg.lanternBoost);
                }
                pavilion.update(dt, elapsedTime, Boolean(ctx.hasCoralTeleport?.()));
                willowGrove.update(elapsedTime);
                grassField.update(elapsedTime, playerPos);
                crane.update(dt, elapsedTime);
                koiSchool.update(dt, elapsedTime, tideY);
                placedProps.update(dt, elapsedTime, tideY, timeCfg, playerPos);
                terrain.update(elapsedTime, playerPos, ctx, dt, tideY);

                // Pier-to-Open-Shallows transition trigger once water-walking is unlocked
                if (ctx.hasWaterWalk()) {
                    const loc = PIER_MATH.getLocal(playerPos.x, playerPos.z);
                    if (loc.u > PIER_CONFIG.length + 1.5 && Math.abs(loc.v) < 3.5) {
                        ctx.requestZoneTransition('openShallows');
                    }
                }
            },

            dispose() {
                for (const id of pendingTimeouts) window.clearTimeout(id);
                terrainGeo.dispose();
                terrainMat.dispose();
                terrainTex?.dispose();
                pavilion.dispose();
                pier.dispose();
                steppingStones.dispose();
                skipPebbles.dispose();
                boulders.dispose();
                for (const l of lanterns) l.dispose();
                willowGrove.dispose();
                grassField.dispose();
                crane.dispose();
                koiSchool.dispose();
                placedProps.dispose();
                terrain.dispose();
            },
        };
    },
};