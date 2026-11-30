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
import type { ZoneBuildContext, ZoneDefinition, ZoneInstance } from '../ZoneTypes';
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
        const terrainGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, 132, 132);
        terrainGeo.rotateX(-Math.PI / 2);
        const tPos = terrainGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < tPos.count; i++) {
            tPos.setY(i, getTerrainHeight(tPos.getX(i), tPos.getZ(i)));
        }
        terrainGeo.computeVertexNormals();

        const terrainTex = buildTerrainTexture({
            worldSize: WORLD_SIZE,
            getTerrainHeight,
            getPathFactor: getSandPathFactor,
            getShadowMask: getPavilionShadowMask,
            getSandbarMask,
        });
        const terrainMat = new THREE.MeshStandardMaterial({
            map: terrainTex,
            roughness: 0.94,
            metalness: 0.02,
        });
        const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
        terrainMesh.receiveShadow = true;
        root.add(terrainMesh);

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

        const skipPebbles = createSkipPebbleCluster(SKIP_SPOT.x, SKIP_SPOT.z, getTerrainHeight);
        root.add(skipPebbles.group);

        const boulders = createMossyBoulders(BOULDERS, getTerrainHeight);
        root.add(boulders.group);

        // 3. Persistent Stone Lanterns
        const lanterns = LANTERN_PLACEMENTS.map((lp) => {
            const lantern = new StoneLantern({
                id: lp.id,
                name: lp.name,
                x: lp.x,
                z: lp.z,
                groundY: getTerrainHeight(lp.x, lp.z),
                initialLit: ctx.isLanternLit('terraceMeadow', lp.id),
            });
            root.add(lantern.group);
            return lantern;
        });

        // 4. Weeping Willows & Swaying Meadow Grass
        const willowGrove = new WeepingWillowGrove();
        for (const w of WILLOW_PLACEMENTS) {
            willowGrove.addWillow(w, getTerrainHeight);
        }
        root.add(willowGrove.group);

        const grassField = new GrassField({ samples: sampleMeadowGrass(), flowerCount: 135 });
        root.add(grassField.group);

        // 5. Wildlife
        const crane = new Crane({
            x: CRANE_HOME.x,
            z: CRANE_HOME.z,
            groundY: getTerrainHeight(CRANE_HOME.x, CRANE_HOME.z),
            rotationY: CRANE_HOME.rotationY,
        });
        root.add(crane.group);

        const koiCenter = PIER_MATH.localToWorld(PIER_CONFIG.length + 0.35, -1.65);
        const koiSchool = new KoiSchool({ centerX: koiCenter.x, centerZ: koiCenter.z });
        root.add(koiSchool.group);

        // 6. Contextual Interactables
        const interactables: Interactable[] = [];

        for (const l of lanterns) {
            interactables.push({
                id: `lantern_${l.id}`,
                x: l.x,
                z: l.z,
                radius: 2.05,
                getLabel: () =>
                    ctx.isLanternLit('terraceMeadow', l.id) ? 'Dim stone lantern' : 'Light stone lantern',
                action: () => {
                    const isNowLit = ctx.toggleLantern('terraceMeadow', l.id);
                    ctx.playLanternTone(isNowLit);
                    if (isNowLit) {
                        ctx.unlockMoment('lantern');
                        if (ctx.areAllLanternsLit('terraceMeadow', ALL_LANTERN_IDS) && !ctx.hasWaterWalk()) {
                            ctx.showToast('All lanterns lit — ring the pavilion wind bell');
                        }
                    }
                },
            });
        }

        interactables.push({
            id: 'wind_bell',
            x: pavilion.bellWorldPos.x,
            z: pavilion.bellWorldPos.z,
            radius: 2.15,
            getLabel: () => {
                if (ctx.areAllLanternsLit('terraceMeadow', ALL_LANTERN_IDS) && !ctx.hasWaterWalk()) {
                    return 'Ring bell to walk on water';
                }
                return ctx.isHighTide() ? 'Ring wind bell (Lower tide)' : 'Ring wind bell (Raise tide)';
            },
            action: () => {
                pavilion.ringBell(4.2);
                ctx.playWindChime(0.32, 3);
                ctx.unlockMoment('pavilion');

                if (ctx.areAllLanternsLit('terraceMeadow', ALL_LANTERN_IDS) && !ctx.hasWaterWalk()) {
                    ctx.unlockWaterWalk();
                } else {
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
            radius: 1.75,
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
            id: 'sit_pier',
            x: pier.benchPos.x,
            z: pier.benchPos.z,
            radius: 1.65,
            requirePier: true,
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
            getLabel: () => 'Skip flat stone',
            action: () => {
                ctx.launchSkippedStone(SKIP_SPOT.x, SKIP_SPOT.z);
                ctx.unlockMoment('water');
            },
        });

        interactables.push({
            id: 'greet_crane',
            x: CRANE_HOME.x,
            z: CRANE_HOME.z,
            radius: 2.35,
            getLabel: () => 'Greet white crane',
            action: () => {
                crane.greet(2.6);
                ctx.playDistantBird(0.14);
                ctx.unlockMoment('islet');
            },
        });

        return {
            id: 'terraceMeadow',
            root,
            worldSize: WORLD_SIZE,
            spawnPoint: SPAWN_POINT,
            fixedCameraTarget: new THREE.Vector3(
                FIXED_CAMERA_TARGET.x,
                FIXED_CAMERA_TARGET.y,
                FIXED_CAMERA_TARGET.z,
            ),
            raycastTargets: [terrainMesh, pier.group, pavilion.group],
            interactables,
            moments: TERRACE_MOMENTS,
            navigation: {
                worldSize: WORLD_SIZE,
                getTerrainHeight,
                getSurfaceHeight,
                getSteppingStoneHeight,
                isOnSteppingStoneCauseway,
                pier: PIER_MATH,
                colliders: willowGrove.colliders,
            },
            getFoamMask,

            update(dt, elapsedTime, tideY, timeCfg, playerPos) {
                for (const l of lanterns) {
                    l.update(dt, elapsedTime, ctx.isLanternLit('terraceMeadow', l.id), timeCfg.lanternBoost);
                }
                pavilion.update(dt, elapsedTime);
                willowGrove.update(elapsedTime);
                grassField.update(elapsedTime, playerPos);
                crane.update(dt, elapsedTime);
                koiSchool.update(dt, elapsedTime, tideY);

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
                terrainTex.dispose();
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
            },
        };
    },
};