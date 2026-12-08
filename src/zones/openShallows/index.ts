import * as THREE from 'three';
import { buildTerrainTexture } from '../../assets/textures/terrainPainter';
import { createMossyBoulders, type BoulderSpec } from '../../assets/prefabs/Boulders';
import type { WalkableCollider } from '../../entities/Wanderer';
import { BellJellyfish } from '../../entities/wildlife/BellJellyfish';
import { CurrentMinnows } from '../../entities/wildlife/CurrentMinnows';
import { HIGH_TIDE_Y } from '../../environment/TideSystem';
import { PIER_CONFIG, PIER_MATH } from '../terraceMeadow/terrain';
import type { SpawnPoint, ZoneBuildContext, ZoneDefinition, ZoneInstance } from '../ZoneTypes';
import { createTerrainHooks, mountPlacedProps, type PlacedZoneJson } from '../placedProps';
import placedPropsData from './placedProps.json';

const WORLD_SIZE = 44;
const SEABED_Y = -1.2;

// Anchors boulders deep underwater while rising cleanly above HIGH_TIDE_Y (0.36)
const BOULDER_ANCHOR_Y = HIGH_TIDE_Y - 0.72;

interface SeaBoulderSpec extends BoulderSpec {
    readonly climbable?: boolean;
}

const SEA_BOULDERS: readonly SeaBoulderSpec[] = [
    { x: -4.2, z: -2.4, r: 1.45, sy: 0.8 },
    { x: 0.6, z: -0.8, r: 1.95, sy: 0.92, climbable: true }, // Tallest central perch
    { x: 2.35, z: -2.6, r: 1.25, sy: 0.74 },
    { x: -1.8, z: -6.8, r: 1.55, sy: 0.84, climbable: true }, // North lookout boulder
    { x: 6.4, z: 1.6, r: 1.75, sy: 0.78, climbable: true }, // East lookout boulder
    { x: -2.6, z: 4.9, r: 1.35, sy: 0.76 },
    { x: 4.5, z: 6.2, r: 1.6, sy: 0.85 },
];

function getBoulderTopY(b: BoulderSpec): number {
    return BOULDER_ANCHOR_Y + b.r * b.sy * 1.38;
}

const BOULDER_COLLIDERS: readonly WalkableCollider[] = SEA_BOULDERS.map((b) => ({
    x: b.x,
    z: b.z,
    r: b.r * 0.96 + 0.32,
    topY: b.climbable ? getBoulderTopY(b) : undefined,
}));

// Scenic closed current loop weaving cleanly around all 7 sea boulders
const CURRENT_WAYPOINTS: readonly (readonly [number, number])[] = [
    [-7.2, -5.0],
    [-5.2, -6.2],
    [-0.4, -4.1],
    [4.8, -3.5],
    [9.2, 0.2],
    [7.6, 5.2],
    [1.6, 8.2],
    [-5.2, 7.1],
    [-7.6, 1.8],
];

const ENTRY_SPAWN: SpawnPoint = {
    x: -9.5,
    z: -7.5,
    facing: Math.atan2(PIER_MATH.dirX, PIER_MATH.dirZ),
};

const pierReturnPos = PIER_MATH.localToWorld(PIER_CONFIG.length - 0.95, 0);
const RETURN_TO_TERRACE_SPAWN: SpawnPoint = {
    x: pierReturnPos.x,
    z: pierReturnPos.z,
    facing: Math.atan2(-PIER_MATH.dirX, -PIER_MATH.dirZ),
    onPier: true,
};

function smoothstep(edge0: number, edge1: number, x: number): number {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
}

function getTerrainHeight(): number {
    return SEABED_Y;
}

function getSurfaceHeight(x: number, z: number): number {
    for (let i = 0; i < SEA_BOULDERS.length; i++) {
        const b = SEA_BOULDERS[i]!;
        if (!b.climbable) continue;
        if (Math.hypot(x - b.x, z - b.z) <= b.r * 0.84) {
            return getBoulderTopY(b);
        }
    }
    return SEABED_Y;
}

function getBoulderFoamMask(wx: number, wz: number): number {
    let best = 0;
    for (let i = 0; i < SEA_BOULDERS.length; i++) {
        const b = SEA_BOULDERS[i]!;
        const dist = Math.hypot(wx - b.x, wz - b.z);
        const norm = dist / (b.r * 0.94);
        const rim = 1.0 - smoothstep(0.88, 1.48, norm);
        if (rim > best) best = rim;
    }
    return best;
}

export const openShallowsZone: ZoneDefinition = {
    id: 'openShallows',
    name: 'Open Shallows',
    moments: [],

    build(ctx: ZoneBuildContext): ZoneInstance {
        const root = new THREE.Group();

        // 1. Sculptable submerged seabed beneath WaterSystem
        const seabedGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, 96, 96);
        seabedGeo.rotateX(-Math.PI / 2);
        const seabedMat = new THREE.MeshStandardMaterial({
            color: 0x5c7570,
            roughness: 0.96,
            metalness: 0.02,
        });
        const seabedMesh = new THREE.Mesh(seabedGeo, seabedMat);
        seabedMesh.receiveShadow = true;
        root.add(seabedMesh);

        let seabedTex: THREE.CanvasTexture | null = null;
        const zoneData = placedPropsData as PlacedZoneJson;
        const paintSeabed = (): void => {
            if (
                !terrain.exportSurfacePaint() &&
                !terrain.exportSaltPaint() &&
                !terrain.exportValleyPaint() &&
                !terrain.exportPaddyPaint()
            ) {
                seabedTex?.dispose();
                seabedTex = null;
                seabedMat.map = null;
                seabedMat.color.setHex(0x5c7570);
                seabedMat.needsUpdate = true;
                return;
            }
            const nextTex = buildTerrainTexture({
                worldSize: WORLD_SIZE,
                getTerrainHeight: terrain.getHeight,
                getPathFactor: () => 0,
                getSurfacePaint: terrain.sampleSurfacePaint,
                getSaltPaint: terrain.sampleSaltPaint,
                getValleyPaint: terrain.sampleValleyPaint,
                getPaddyPaint: terrain.samplePaddyPaint,
            });
            seabedTex?.dispose();
            seabedTex = nextTex;
            seabedMat.map = nextTex;
            seabedMat.color.setHex(0xffffff);
            seabedMat.needsUpdate = true;
        };
        const terrain = createTerrainHooks(
            root,
            seabedMesh,
            WORLD_SIZE,
            getTerrainHeight,
            ENTRY_SPAWN,
            zoneData,
            paintSeabed,
            { lowQuality: Boolean(ctx.isLowQuality?.()) },
        );
        terrain.syncVertices();
        paintSeabed();

        // 2. Seven mossy sea boulders rising cleanly above High Tide
        const seaBoulders = createMossyBoulders(SEA_BOULDERS, () => BOULDER_ANCHOR_Y);
        seaBoulders.group.name = 'seaBoulders';
        seaBoulders.group.children.forEach((c, i) => (c.name = `seaBoulder:${i}`));
        root.add(seaBoulders.group);

        // 3. Current Minnows guided speed lane
        const currentMinnows = new CurrentMinnows({
            waypoints: CURRENT_WAYPOINTS,
            count: 64,
            streamWidth: 1.85,
            speed: 0.045,
        });
        currentMinnows.group.name = 'currentMinnows';
        root.add(currentMinnows.group);

        // 4. Three Bell Jellyfish floating beside the 3 tallest climbable boulders
        const jellyfishes = [
            new BellJellyfish({
                id: 'jelly_center',
                x: -1.6,
                z: 0.7,
                jumpDistance: 3.0,
                peakHeight: 2.4,
            }),
            new BellJellyfish({
                id: 'jelly_north',
                x: -3.55,
                z: -5.6,
                jumpDistance: 2.75,
                peakHeight: 2.0,
                color: 0xe6e0f8,
                emissive: 0x9b8ee0,
            }),
            new BellJellyfish({
                id: 'jelly_east',
                x: 4.25,
                z: 2.35,
                jumpDistance: 2.85,
                peakHeight: 2.15,
                color: 0xf7e3dc,
                emissive: 0xe09682,
            }),
        ];
        for (const j of jellyfishes) {
            j.group.name = `jelly:${j.id}`;
            root.add(j.group);
        }

        const placedProps = mountPlacedProps(root, zoneData, terrain.getHeight, ctx, {
            lanternZoneId: 'openShallows',
        });

        let currentChimeCooldown = 0;

        return {
            id: 'openShallows',
            root,
            worldSize: WORLD_SIZE,
            spawnPoint: terrain.spawnPoint,
            fixedCameraTarget: new THREE.Vector3(0.2, 0.35, 0.4),
            raycastTargets: [seabedMesh, seaBoulders.group, ...jellyfishes.map((j) => j.group), ...placedProps.raycastTargets],
            interactables: [...placedProps.interactables],
            moments: [...terrain.moments],
            resourceSpots: placedProps.resourceSpots,
            wispSpots: placedProps.wispSpots,
            waterBoulders: [
                ...SEA_BOULDERS.map((b) => ({
                    x: b.x,
                    z: b.z,
                    r: b.r * 0.92 + 0.25,
                    groundY: BOULDER_ANCHOR_Y,
                    topY: BOULDER_ANCHOR_Y + b.r * b.sy * 1.38,
                })),
                ...placedProps.boulders,
            ],
            terrain,
            warmLights: placedProps.warmLights,
            getNearestLitLantern: (px, pz) => placedProps.getNearestLitLantern(px, pz),
            navigation: {
                worldSize: WORLD_SIZE,
                getTerrainHeight: terrain.getHeight,
                getSurfaceHeight: (x, z, onPier, currentY) => {
                    if (onPier) {
                        const pierY = placedProps.getPierSurfaceHeight(x, z);
                        if (pierY !== null) return pierY;
                    }
                    const base = getSurfaceHeight(x, z);
                    let h = base > SEABED_Y ? base : terrain.getHeight(x, z);
                    const climbY = placedProps.getClimbSurfaceHeight(x, z, currentY);
                    if (climbY !== null) h = Math.max(h, climbY);
                    const stoneY = placedProps.getSteppingStoneHeight(x, z);
                    if (stoneY !== null) h = Math.max(h, stoneY);
                    return h;
                },
                getSteppingStoneHeight: (x, z) => placedProps.getSteppingStoneHeight(x, z),
                isOnSteppingStoneCauseway: (x, z) => placedProps.isOnSteppingStoneCauseway(x, z),
                extraPiers: placedProps.piers,
                colliders: [...BOULDER_COLLIDERS, ...placedProps.colliders],
                isBlocked: terrain.isBlocked,

                sampleCurrent: (x, z) => {
                    const sample = currentMinnows.sampleCurrent(x, z);
                    if (sample?.entered && currentChimeCooldown <= 0) {
                        currentChimeCooldown = 1.4;
                        ctx.playWindChime(0.14, 2, x, z);
                        ctx.playWaterPlop(1.35, 0.1, x, z);
                        ctx.spawnRipple(x, z, 1.0);
                    }
                    return sample ?? terrain.sampleMinnowStreams(x, z) ?? placedProps.sampleCurrent(x, z);
                },

                checkJumpPad: (x, y, z, facing, tideY) => {
                    for (const j of jellyfishes) {
                        const trigger = j.tryTrigger(x, y, z, facing, tideY);
                        if (trigger) {
                            ctx.spawnRipple(j.x, j.z, 1.2);
                            ctx.playJellyfishBounce?.(j.x, j.z);
                            return trigger;
                        }
                    }
                    return placedProps.checkJumpPad(x, y, z, facing, tideY);
                },
            },
            getFoamMask: getBoulderFoamMask,

            update(dt, elapsedTime, tideY, _timeCfg, playerPos) {
                if (currentChimeCooldown > 0) {
                    currentChimeCooldown = Math.max(0, currentChimeCooldown - dt);
                }

                currentMinnows.update(dt, elapsedTime, tideY, playerPos);
                for (const j of jellyfishes) {
                    j.update(dt, elapsedTime, tideY);
                }
                placedProps.update(dt, elapsedTime, tideY, _timeCfg, playerPos);
                terrain.update(elapsedTime, playerPos, ctx, dt, tideY);

                // Walking back past the entry edge returns smoothly to Terrace Meadow's pier
                const behindEntry =
                    (playerPos.x - ENTRY_SPAWN.x) * -PIER_MATH.dirX +
                    (playerPos.z - ENTRY_SPAWN.z) * -PIER_MATH.dirZ;

                if ((playerPos.x < -11.5 && playerPos.z < -8.5) || behindEntry > 2.4) {
                    ctx.requestZoneTransition('terraceMeadow', RETURN_TO_TERRACE_SPAWN);
                }
            },

            dispose() {
                seabedGeo.dispose();
                seabedMat.dispose();
                seabedTex?.dispose();
                seaBoulders.dispose();
                currentMinnows.dispose();
                for (const j of jellyfishes) j.dispose();
                placedProps.dispose();
                terrain.dispose();
            },
        };
    },
};