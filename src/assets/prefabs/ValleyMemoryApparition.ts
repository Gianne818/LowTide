import * as THREE from 'three';
import type { DynamicLightSink } from '../../zones/ZoneTypes';
import { applyFogLightClearing } from './MistField';

export type ValleyMemoryVariant =
    | 'riceBowl'
    | 'rainCharm'
    | 'chalkSlate'
    | 'pocketWatch'
    | 'pocketConsole';

export interface ValleyMemoryApparitionOptions {
    useOwnLight?: boolean;
}

const WISP_COUNT = 16;
const DURATION = 5.8;
const FADE_IN = 0.8;
const FADE_OUT = 1.1;
const DORMANT_SCALE = 0.0001;

function makeLathe(
    pts: readonly [number, number][],
    segs = 22,
    phiStart = 0,
    phiLength = Math.PI * 2,
): THREE.LatheGeometry {
    return new THREE.LatheGeometry(
        pts.map(([r, y]) => new THREE.Vector2(Math.max(0.006, r), y)),
        segs,
        phiStart,
        phiLength,
    );
}

function makePleatedSkirt(
    pts: readonly [number, number][],
    segs = 28,
    pleatCount = 10,
    pleatAmp = 0.032,
): THREE.LatheGeometry {
    const geo = makeLathe(pts, segs);
    const maxY = pts[pts.length - 1]![1] || 1;
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const r = Math.hypot(vx, vz);
        if (r > 0.01) {
            const ang = Math.atan2(vz, vx);
            const pleat = 1 + Math.sin(ang * pleatCount) * pleatAmp * (1 - vy / (maxY + 0.04));
            pos.setXYZ(i, vx * pleat, vy, vz * pleat);
        }
    }
    geo.computeVertexNormals();
    return geo;
}

function smoothTrack(
    name: string,
    times: number[],
    values: number[],
): THREE.NumberKeyframeTrack {
    const track = new THREE.NumberKeyframeTrack(name, times, values);
    track.setInterpolation(THREE.InterpolateSmooth);
    return track;
}

interface VignetteEntry {
    readonly root: THREE.Group;
    readonly bodyPivot: THREE.Group;
    readonly clip: THREE.AnimationClip;
}

/**
 * Ethereal human spirit apparitions crafted in the exact translucent porcelain-and-jade
 * aesthetic of KitsuneShrineMaiden: pleated LatheGeometry robes & coats, slender tapered
 * torsos, shoulder-pivoted draped sleeves, serene featureless spirit heads framed by
 * open-arc layered hair, floating spirit ribbons, warm moon-gold relics, and smooth
 * Three.js AnimationMixer storytelling clips.
 *
 * Permanently mounted at visible = true (dormant via scale 0.0001 & opacity 0) so shaders
 * compile once at boot with zero runtime .visible toggles.
 */
export class ValleyMemoryApparition {
    public readonly group = new THREE.Group();

    private readonly spiritMat: THREE.MeshStandardMaterial;
    private readonly hakamaMat: THREE.MeshStandardMaterial;
    private readonly trimMat: THREE.MeshStandardMaterial;
    private readonly porcelainMat: THREE.MeshStandardMaterial;
    private readonly goldMat: THREE.MeshStandardMaterial;
    private readonly coreMat: THREE.MeshBasicMaterial;
    private readonly sealMat: THREE.MeshBasicMaterial;
    private readonly wispMat: THREE.MeshBasicMaterial;

    private readonly outerSealMesh: THREE.Mesh;
    private readonly innerSealMesh: THREE.Mesh;
    private readonly wispMesh: THREE.InstancedMesh;
    private readonly dummy = new THREE.Object3D();
    private readonly light: THREE.PointLight | null = null;

    private readonly mixer: THREE.AnimationMixer;
    private readonly entries: Record<ValleyMemoryVariant, VignetteEntry>;
    private readonly actions: Record<ValleyMemoryVariant, THREE.AnimationAction>;
    private readonly ownedGeometries: THREE.BufferGeometry[] = [];
    private readonly ownedMaterials: THREE.Material[] = [];

    private activeVariant: ValleyMemoryVariant | null = null;
    private playTime = -1;
    private currentLightIntensity = 0;

    public constructor(options: ValleyMemoryApparitionOptions = {}) {
        const useOwnLight = options.useOwnLight ?? true;
        this.group.name = 'ValleyMemoryApparition';
        this.group.scale.setScalar(DORMANT_SCALE);

        // Exact KitsuneShrineMaiden translucent spirit material palette
        this.spiritMat = new THREE.MeshStandardMaterial({
            color: 0xb6fff6,
            emissive: 0x3ce6cc,
            emissiveIntensity: 0.72,
            transparent: true,
            opacity: 0,
            roughness: 0.32,
            depthWrite: false,
            side: THREE.DoubleSide,
            forceSinglePass: true,
        });
        applyFogLightClearing(this.spiritMat, 0.72);

        this.hakamaMat = new THREE.MeshStandardMaterial({
            color: 0x45c8be,
            emissive: 0x1e8f8d,
            emissiveIntensity: 0.62,
            transparent: true,
            opacity: 0,
            roughness: 0.38,
            depthWrite: false,
            side: THREE.DoubleSide,
            forceSinglePass: true,
        });
        applyFogLightClearing(this.hakamaMat, 0.72);

        this.trimMat = new THREE.MeshStandardMaterial({
            color: 0xff7b6b,
            emissive: 0xe64b3c,
            emissiveIntensity: 0.55,
            transparent: true,
            opacity: 0,
            roughness: 0.35,
            depthWrite: false,
            side: THREE.DoubleSide,
            forceSinglePass: true,
        });
        applyFogLightClearing(this.trimMat, 0.74);

        this.porcelainMat = new THREE.MeshStandardMaterial({
            color: 0xf7fffe,
            emissive: 0xaefaf0,
            emissiveIntensity: 0.42,
            transparent: true,
            opacity: 0,
            roughness: 0.24,
            depthWrite: false,
        });
        applyFogLightClearing(this.porcelainMat, 0.75);

        this.goldMat = new THREE.MeshStandardMaterial({
            color: 0xffe49c,
            emissive: 0xf0ba54,
            emissiveIntensity: 0.75,
            transparent: true,
            opacity: 0,
            roughness: 0.25,
            metalness: 0.35,
            depthWrite: false,
        });
        applyFogLightClearing(this.goldMat, 0.82);

        this.coreMat = new THREE.MeshBasicMaterial({
            color: 0xeafffd,
            transparent: true,
            opacity: 0,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
        });

        this.sealMat = new THREE.MeshBasicMaterial({
            color: 0x7cf7e4,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
            forceSinglePass: true,
        });
        applyFogLightClearing(this.sealMat, 0.7);

        this.wispMat = new THREE.MeshBasicMaterial({
            color: 0xb0fff4,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });

        this.ownedMaterials.push(
            this.spiritMat,
            this.hakamaMat,
            this.trimMat,
            this.porcelainMat,
            this.goldMat,
            this.coreMat,
            this.sealMat,
            this.wispMat,
        );

        // Rotating concentric ground spirit seals
        const outerRingGeo = this.trackGeo(new THREE.RingGeometry(0.78, 0.9, 32));
        outerRingGeo.rotateX(-Math.PI / 2);
        this.outerSealMesh = new THREE.Mesh(outerRingGeo, this.sealMat);
        this.outerSealMesh.position.y = 0.035;
        this.group.add(this.outerSealMesh);

        const innerRingGeo = this.trackGeo(new THREE.RingGeometry(0.44, 0.52, 24));
        innerRingGeo.rotateX(-Math.PI / 2);
        this.innerSealMesh = new THREE.Mesh(innerRingGeo, this.sealMat);
        this.innerSealMesh.position.y = 0.048;
        this.group.add(this.innerSealMesh);

        // Orbiting spirit wisps
        const wispGeo = this.trackGeo(new THREE.OctahedronGeometry(0.038, 0));
        this.wispMesh = new THREE.InstancedMesh(wispGeo, this.wispMat, WISP_COUNT);
        this.wispMesh.frustumCulled = false;
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        for (let i = 0; i < WISP_COUNT; i++) {
            this.wispMesh.setMatrixAt(i, this.dummy.matrix);
        }
        this.wispMesh.instanceMatrix.needsUpdate = true;
        this.group.add(this.wispMesh);

        if (useOwnLight) {
            this.light = new THREE.PointLight(0x62f2dd, 0, 7.5, 1.7);
            this.light.position.set(0, 1.15, 0.4);
            this.group.add(this.light);
        }

        // Build all 5 ethereal human spirit vignettes
        this.entries = {
            riceBowl: this.buildRiceBowlVignette(),
            rainCharm: this.buildRainCharmVignette(),
            chalkSlate: this.buildChalkSlateVignette(),
            pocketWatch: this.buildPocketWatchVignette(),
            pocketConsole: this.buildPocketConsoleVignette(),
        };
        for (const entry of Object.values(this.entries)) {
            entry.root.scale.setScalar(DORMANT_SCALE);
            this.group.add(entry.root);
        }

        this.mixer = new THREE.AnimationMixer(this.group);
        this.actions = {
            riceBowl: this.mixer.clipAction(this.entries.riceBowl.clip, this.entries.riceBowl.root),
            rainCharm: this.mixer.clipAction(this.entries.rainCharm.clip, this.entries.rainCharm.root),
            chalkSlate: this.mixer.clipAction(this.entries.chalkSlate.clip, this.entries.chalkSlate.root),
            pocketWatch: this.mixer.clipAction(this.entries.pocketWatch.clip, this.entries.pocketWatch.root),
            pocketConsole: this.mixer.clipAction(this.entries.pocketConsole.clip, this.entries.pocketConsole.root),
        };
        for (const action of Object.values(this.actions)) {
            action.setLoop(THREE.LoopOnce, 1);
            action.clampWhenFinished = true;
        }
    }

    private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
        this.ownedGeometries.push(geo);
        return geo;
    }

    private mesh(geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh {
        this.ownedGeometries.push(geo);
        const m = new THREE.Mesh(geo, mat);
        m.renderOrder = 4;
        return m;
    }

    /** Serene luminous spirit head + open-arc draped hair (matching KitsuneShrineMaiden's style). */
    private buildSpiritHead(
        hairStyle: 'long' | 'bob' | 'short' | 'hat',
        scale = 1.0,
    ): THREE.Group {
        const headPivot = new THREE.Group();

        // Smooth neck + serene luminous oval head (no cartoon dot-eyes)
        const neck = this.mesh(new THREE.CylinderGeometry(0.044 * scale, 0.056 * scale, 0.1 * scale, 12), this.spiritMat);
        neck.position.y = -0.09 * scale;
        headPivot.add(neck);

        const headMesh = this.mesh(new THREE.SphereGeometry(0.145 * scale, 20, 16), this.porcelainMat);
        headMesh.scale.set(0.94, 1.04, 0.96);
        headPivot.add(headMesh);

        if (hairStyle === 'long' || hairStyle === 'bob' || hairStyle === 'short') {
            const bottomY = hairStyle === 'long' ? -0.46 : hairStyle === 'bob' ? -0.22 : -0.08;
            const bottomR = hairStyle === 'long' ? 0.21 : hairStyle === 'bob' ? 0.19 : 0.16;
            const hairGeo = makeLathe(
                [
                    [bottomR * scale, bottomY * scale],
                    [0.185 * scale, (bottomY * 0.45) * scale],
                    [0.165 * scale, 0.04 * scale],
                    [0.15 * scale, 0.11 * scale],
                    [0.025 * scale, 0.165 * scale],
                ],
                20,
                Math.PI * 0.2,
                Math.PI * 1.6,
            );
            const hair = this.mesh(hairGeo, this.hakamaMat);
            hair.position.set(0, 0.015 * scale, -0.015 * scale);
            hair.rotation.y = Math.PI;
            headPivot.add(hair);

            if (hairStyle !== 'short') {
                const lockLen = hairStyle === 'long' ? 0.34 * scale : 0.22 * scale;
                const lockGeo = this.trackGeo(new THREE.CylinderGeometry(0.026 * scale, 0.009 * scale, lockLen, 8));
                for (const side of [-1, 1] as const) {
                    const lock = new THREE.Mesh(lockGeo, this.hakamaMat);
                    lock.renderOrder = 4;
                    lock.position.set(side * 0.125 * scale, -lockLen * 0.35, 0.045 * scale);
                    lock.rotation.z = side * 0.12;
                    headPivot.add(lock);
                }
            }
        }
        return headPivot;
    }

    /** Shoulder-pivoted draped sleeve with cuff trim and delicate porcelain hand. */
    private buildDrapedSleeve(
        side: -1 | 1,
        length = 0.44,
        mat: THREE.Material = this.spiritMat,
        trimMat: THREE.Material = this.trimMat,
    ): THREE.Group {
        const pivot = new THREE.Group();
        const k = length / 0.44;
        const sleeveGeo = makeLathe(
            [
                [0.052, 0.0],
                [0.072, -0.1 * k],
                [0.095, -0.26 * k],
                [0.108, -0.4 * k],
                [0.082, -0.44 * k],
            ],
            16,
        );
        sleeveGeo.scale(0.76, 1.0, 1.18);
        const sleeve = this.mesh(sleeveGeo, mat);
        sleeve.position.set(side * 0.015, 0, 0.01);

        const cuffGeo = new THREE.TorusGeometry(0.056, 0.009, 6, 16);
        cuffGeo.rotateX(Math.PI / 2);
        const cuff = this.mesh(cuffGeo, trimMat);
        cuff.position.set(side * 0.018, -0.36 * k, 0.03);

        const hand = this.mesh(new THREE.SphereGeometry(0.038, 12, 10), this.porcelainMat);
        hand.position.set(side * 0.018, -0.41 * k, 0.04);

        pivot.add(sleeve, cuff, hand);
        return pivot;
    }

    /** Subtle ethereal floating spirit shawl ribbon arching softly behind shoulders. */
    private buildSpiritRibbon(width = 0.34, archY = 0.56): THREE.Mesh {
        const curve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(-width, 0.08, 0.04),
            new THREE.Vector3(-width * 1.18, archY * 0.58, -0.1),
            new THREE.Vector3(-width * 0.65, archY * 0.92, -0.2),
            new THREE.Vector3(0, archY, -0.23),
            new THREE.Vector3(width * 0.65, archY * 0.92, -0.2),
            new THREE.Vector3(width * 1.18, archY * 0.58, -0.1),
            new THREE.Vector3(width, 0.08, 0.04),
        ]);
        return this.mesh(new THREE.TubeGeometry(curve, 28, 0.016, 6, false), this.spiritMat);
    }

    /** 1. Seated Harvester at Dusk: pleated robe, wide woven bamboo hat, cradling a warm golden tea bowl. */
    private buildRiceBowlVignette(): VignetteEntry {
        const root = new THREE.Group();
        root.name = 'rig_riceBowl';
        const bodyPivot = new THREE.Group();
        root.add(bodyPivot);

        // Pleated seated hakama base + ethereal inner veil
        bodyPivot.add(
            this.mesh(
                makePleatedSkirt(
                    [
                        [0.44, 0.0],
                        [0.4, 0.14],
                        [0.32, 0.3],
                        [0.21, 0.44],
                    ],
                    26,
                    10,
                    0.028,
                ),
                this.hakamaMat,
            ),
            this.mesh(
                makeLathe(
                    [
                        [0.32, -0.04],
                        [0.24, 0.16],
                        [0.16, 0.38],
                    ],
                    16,
                ),
                this.spiritMat,
            ),
        );

        const torso = new THREE.Group();
        torso.name = 'torso';
        torso.position.set(0, 0.42, 0);
        bodyPivot.add(torso);

        torso.add(
            this.mesh(
                makeLathe(
                    [
                        [0.2, 0.0],
                        [0.205, 0.16],
                        [0.175, 0.36],
                        [0.145, 0.48],
                        [0.1, 0.52],
                    ],
                    20,
                ),
                this.spiritMat,
            ),
            // Layered harvest shoulder mantle
            this.mesh(
                makeLathe(
                    [
                        [0.32, 0.24],
                        [0.26, 0.4],
                        [0.14, 0.51],
                    ],
                    22,
                ),
                this.hakamaMat,
            ),
            // Coral waist obi + golden obijime cord
            this.mesh(new THREE.CylinderGeometry(0.202, 0.214, 0.11, 20), this.trimMat),
            this.buildSpiritRibbon(0.32, 0.52),
        );
        const cordGeo = new THREE.TorusGeometry(0.209, 0.011, 6, 22);
        cordGeo.rotateX(Math.PI / 2);
        torso.add(this.mesh(cordGeo, this.goldMat));

        const head = this.buildSpiritHead('hat', 0.96);
        head.name = 'head';
        head.position.set(0, 0.62, 0.02);
        // Sculpted wide curved woven straw hat + coral band
        const hat = this.mesh(
            makeLathe(
                [
                    [0.48, 0.0],
                    [0.36, 0.09],
                    [0.2, 0.18],
                    [0.04, 0.24],
                ],
                28,
            ),
            this.hakamaMat,
        );
        hat.position.set(0, 0.06, -0.01);
        hat.rotation.x = -0.08;
        const hatBandGeo = new THREE.TorusGeometry(0.18, 0.015, 6, 22);
        hatBandGeo.rotateX(Math.PI / 2 - 0.08);
        const hatBand = this.mesh(hatBandGeo, this.trimMat);
        hatBand.position.set(0, 0.22, -0.01);
        head.add(hat, hatBand);
        torso.add(head);

        // Both draped sleeves cradling the golden tea bowl
        const arms = new THREE.Group();
        arms.name = 'arms';
        arms.position.set(0, 0.4, 0.04);
        const armL = this.buildDrapedSleeve(-1, 0.36);
        armL.position.set(-0.18, 0, 0);
        armL.rotation.set(-0.95, 0, 0.32);
        const armR = this.buildDrapedSleeve(1, 0.36);
        armR.position.set(0.18, 0, 0);
        armR.rotation.set(-0.95, 0, -0.32);
        arms.add(armL, armR);

        const bowl = new THREE.Group();
        bowl.name = 'bowl';
        bowl.position.set(0, -0.18, 0.34);
        bowl.add(
            this.mesh(
                makeLathe(
                    [
                        [0.052, 0.0],
                        [0.058, 0.02],
                        [0.115, 0.065],
                        [0.125, 0.115],
                    ],
                    20,
                ),
                this.goldMat,
            ),
            // Rising curled ethereal steam ribbon
            this.mesh(
                new THREE.TubeGeometry(
                    new THREE.CatmullRomCurve3([
                        new THREE.Vector3(0, 0.12, 0),
                        new THREE.Vector3(-0.03, 0.2, 0.01),
                        new THREE.Vector3(0.03, 0.29, -0.01),
                        new THREE.Vector3(0, 0.38, 0),
                    ]),
                    16,
                    0.012,
                    6,
                    false,
                ),
                this.coreMat,
            ),
        );
        arms.add(bowl);
        torso.add(arms);

        const clip = new THREE.AnimationClip('riceBowl', DURATION, [
            smoothTrack('torso.rotation[x]', [0, 1.3, 2.6, 4.0, 5.8], [0.04, -0.04, -0.07, 0.05, 0.04]),
            smoothTrack('head.rotation[x]', [0, 1.3, 2.5, 3.8, 5.0, 5.8], [0.12, 0.04, 0.2, 0.02, 0.1, 0.12]),
            smoothTrack('arms.rotation[x]', [0, 1.2, 2.4, 3.7, 5.0, 5.8], [0.08, -0.36, -0.42, -0.08, 0.06, 0.08]),
        ]);
        return { root, bodyPivot, clip };
    }

    /** 2. The Rain-Watcher: slender spirit in pleated rain dress holding a ribbed paper umbrella & swaying charm. */
    private buildRainCharmVignette(): VignetteEntry {
        const root = new THREE.Group();
        root.name = 'rig_rainCharm';
        const bodyPivot = new THREE.Group();
        root.add(bodyPivot);

        // Flowing pleated skirt
        bodyPivot.add(
            this.mesh(
                makePleatedSkirt(
                    [
                        [0.4, 0.0],
                        [0.36, 0.18],
                        [0.3, 0.42],
                        [0.22, 0.66],
                        [0.17, 0.78],
                    ],
                    26,
                    10,
                    0.03,
                ),
                this.hakamaMat,
            ),
            this.mesh(
                makeLathe(
                    [
                        [0.28, -0.05],
                        [0.21, 0.24],
                        [0.15, 0.6],
                    ],
                    16,
                ),
                this.spiritMat,
            ),
        );

        const torso = new THREE.Group();
        torso.name = 'torso';
        torso.position.set(0, 0.76, 0);
        bodyPivot.add(torso);

        torso.add(
            this.mesh(
                makeLathe(
                    [
                        [0.175, 0.0],
                        [0.185, 0.14],
                        [0.155, 0.34],
                        [0.125, 0.44],
                        [0.09, 0.48],
                    ],
                    20,
                ),
                this.spiritMat,
            ),
            // Coral collar & obi sash
            this.mesh(new THREE.CylinderGeometry(0.18, 0.19, 0.11, 20), this.trimMat),
            this.buildSpiritRibbon(0.3, 0.56),
        );
        const collarGeo = new THREE.TorusGeometry(0.105, 0.015, 8, 20, Math.PI * 1.15);
        const collar = this.mesh(collarGeo, this.trimMat);
        collar.position.set(0, 0.43, 0.048);
        collar.rotation.set(Math.PI * 0.36, 0, Math.PI * 0.92);
        torso.add(collar);

        const head = this.buildSpiritHead('bob', 0.94);
        head.name = 'head';
        head.position.set(0, 0.57, 0.02);
        torso.add(head);

        // Left gentle resting sleeve
        const armL = this.buildDrapedSleeve(-1, 0.4);
        armL.name = 'armL';
        armL.position.set(-0.175, 0.36, 0.01);
        armL.rotation.set(-0.18, 0, -0.18);
        torso.add(armL);

        // Right sleeve holding curved ribbed paper umbrella
        const armR = this.buildDrapedSleeve(1, 0.4);
        armR.name = 'armR';
        armR.position.set(0.175, 0.36, 0.01);
        armR.rotation.set(-0.82, 0, 0.14);

        const umbrella = new THREE.Group();
        umbrella.position.set(0.02, -0.36, 0.06);
        umbrella.rotation.x = 0.78;
        umbrella.add(
            this.mesh(new THREE.CylinderGeometry(0.012, 0.014, 1.05, 8), this.trimMat),
            this.mesh(
                makeLathe(
                    [
                        [0.62, 0.0],
                        [0.49, 0.1],
                        [0.28, 0.18],
                        [0.03, 0.22],
                    ],
                    28,
                ),
                this.spiritMat,
            ),
        );
        umbrella.children[0]!.position.y = 0.36;
        umbrella.children[1]!.position.y = 0.74;
        const rimGeo = new THREE.TorusGeometry(0.615, 0.014, 6, 28);
        rimGeo.rotateX(Math.PI / 2);
        const rim = this.mesh(rimGeo, this.trimMat);
        rim.position.y = 0.74;
        const finial = this.mesh(new THREE.SphereGeometry(0.028, 10, 10), this.goldMat);
        finial.position.y = 0.97;
        umbrella.add(rim, finial);
        armR.add(umbrella);
        torso.add(armR);

        // Swaying golden rain-charm doll hanging at the front umbrella rim
        const charm = new THREE.Group();
        charm.name = 'charm';
        charm.position.set(-0.18, 1.48, 0.44);
        const thread = this.mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.16, 6), this.trimMat);
        thread.position.y = -0.07;
        const dollHead = this.mesh(new THREE.SphereGeometry(0.064, 12, 10), this.goldMat);
        dollHead.position.y = -0.17;
        const dollSkirt = this.mesh(
            makeLathe(
                [
                    [0.095, 0.0],
                    [0.06, 0.11],
                    [0.028, 0.18],
                ],
                14,
            ),
            this.goldMat,
        );
        dollSkirt.position.y = -0.39;
        const dollTieGeo = new THREE.TorusGeometry(0.048, 0.01, 6, 14);
        dollTieGeo.rotateX(Math.PI / 2);
        const dollTie = this.mesh(dollTieGeo, this.trimMat);
        dollTie.position.y = -0.22;
        charm.add(thread, dollHead, dollSkirt, dollTie);
        bodyPivot.add(charm);

        const clip = new THREE.AnimationClip('rainCharm', DURATION, [
            smoothTrack('torso.rotation[z]', [0, 1.5, 3.0, 4.5, 5.8], [0, 0.04, -0.04, 0.03, 0]),
            smoothTrack('head.rotation[x]', [0, 1.3, 2.8, 4.4, 5.8], [-0.14, -0.26, -0.16, -0.24, -0.14]),
            smoothTrack('head.rotation[y]', [0, 1.6, 3.2, 4.8, 5.8], [-0.12, 0.22, -0.16, 0.16, -0.12]),
            smoothTrack('armR.rotation[z]', [0, 1.5, 3.1, 4.6, 5.8], [0.14, 0.08, 0.18, 0.1, 0.14]),
            smoothTrack('charm.rotation[z]', [0, 0.9, 1.9, 2.9, 3.9, 4.9, 5.8], [0.16, -0.22, 0.2, -0.18, 0.16, -0.14, 0.1]),
        ]);
        return { root, bodyPivot, clip };
    }

    /** 3. The Young Scholar: poised kneeling spirit sketching glowing golden constellations on a floating slate. */
    private buildChalkSlateVignette(): VignetteEntry {
        const root = new THREE.Group();
        root.name = 'rig_chalkSlate';
        const bodyPivot = new THREE.Group();
        root.add(bodyPivot);

        // Kneeling pleated skirt
        bodyPivot.add(
            this.mesh(
                makePleatedSkirt(
                    [
                        [0.42, 0.0],
                        [0.37, 0.14],
                        [0.28, 0.3],
                        [0.19, 0.42],
                    ],
                    24,
                    10,
                    0.026,
                ),
                this.hakamaMat,
            ),
        );

        const torso = new THREE.Group();
        torso.name = 'torso';
        torso.position.set(0, 0.4, -0.02);
        torso.rotation.x = 0.24;
        bodyPivot.add(torso);

        torso.add(
            this.mesh(
                makeLathe(
                    [
                        [0.18, 0.0],
                        [0.185, 0.15],
                        [0.155, 0.34],
                        [0.125, 0.44],
                        [0.09, 0.48],
                    ],
                    20,
                ),
                this.spiritMat,
            ),
            this.mesh(new THREE.CylinderGeometry(0.182, 0.192, 0.1, 20), this.trimMat),
            this.buildSpiritRibbon(0.28, 0.5),
        );
        const collarGeo = new THREE.TorusGeometry(0.105, 0.014, 8, 20, Math.PI * 1.15);
        const collar = this.mesh(collarGeo, this.trimMat);
        collar.position.set(0, 0.43, 0.048);
        collar.rotation.set(Math.PI * 0.36, 0, Math.PI * 0.92);
        torso.add(collar);

        const head = this.buildSpiritHead('bob', 0.92);
        head.name = 'head';
        head.position.set(0, 0.56, 0.02);
        torso.add(head);

        // Left sleeve steadying slate
        const armL = this.buildDrapedSleeve(-1, 0.38);
        armL.position.set(-0.17, 0.35, 0.02);
        armL.rotation.set(-0.85, 0, 0.22);
        torso.add(armL);

        // Right sleeve sketching with glowing golden chalk
        const armR = this.buildDrapedSleeve(1, 0.38);
        armR.name = 'armR';
        armR.position.set(0.17, 0.35, 0.02);
        armR.rotation.set(-0.92, 0, -0.18);
        const chalk = this.mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.09, 8), this.goldMat);
        chalk.position.set(0.02, -0.4, 0.08);
        chalk.rotation.x = 0.6;
        armR.add(chalk);
        torso.add(armR);

        // Floating angled wooden school slate with glowing golden writing face
        const slate = new THREE.Group();
        slate.name = 'slate';
        slate.position.set(0, 0.28, 0.46);
        slate.rotation.x = 0.42;
        const frame = this.mesh(new THREE.BoxGeometry(0.46, 0.036, 0.34), this.hakamaMat);
        const surface = this.mesh(new THREE.BoxGeometry(0.38, 0.02, 0.26), this.goldMat);
        surface.position.y = 0.015;
        slate.add(frame, surface);
        bodyPivot.add(slate);

        const clip = new THREE.AnimationClip('chalkSlate', DURATION, [
            smoothTrack('torso.rotation[x]', [0, 1.5, 3.0, 4.4, 5.8], [0.24, 0.3, 0.14, 0.28, 0.24]),
            smoothTrack('head.rotation[x]', [0, 1.5, 3.0, 4.2, 5.8], [0.22, 0.28, 0.06, 0.26, 0.22]),
            smoothTrack('head.rotation[z]', [0, 2.1, 3.4, 5.8], [0, 0.12, -0.1, 0]),
            smoothTrack('armR.rotation[y]', [0, 0.7, 1.4, 2.1, 3.0, 3.8, 4.7, 5.8], [-0.18, 0.24, -0.2, 0.22, 0.04, -0.2, 0.24, -0.18]),
            smoothTrack('armR.rotation[x]', [0, 1.0, 2.0, 3.1, 4.2, 5.8], [-0.92, -1.08, -0.86, -1.12, -0.88, -0.92]),
        ]);
        return { root, bodyPivot, clip };
    }

    /** 4. The Sluice Keeper: tall dignified spirit in pleated long coat, trailing coral scarf, and hinged golden pocket watch. */
    private buildPocketWatchVignette(): VignetteEntry {
        const root = new THREE.Group();
        root.name = 'rig_pocketWatch';
        const bodyPivot = new THREE.Group();
        root.add(bodyPivot);

        // Tall flowing pleated long coat lower skirt
        bodyPivot.add(
            this.mesh(
                makePleatedSkirt(
                    [
                        [0.42, 0.0],
                        [0.37, 0.2],
                        [0.31, 0.48],
                        [0.24, 0.74],
                        [0.19, 0.88],
                    ],
                    28,
                    8,
                    0.025,
                ),
                this.hakamaMat,
            ),
            this.mesh(
                makeLathe(
                    [
                        [0.3, -0.05],
                        [0.22, 0.28],
                        [0.16, 0.72],
                    ],
                    16,
                ),
                this.spiritMat,
            ),
        );

        const torso = new THREE.Group();
        torso.name = 'torso';
        torso.position.set(0, 0.86, 0);
        bodyPivot.add(torso);

        torso.add(
            this.mesh(
                makeLathe(
                    [
                        [0.195, 0.0],
                        [0.21, 0.16],
                        [0.195, 0.36],
                        [0.165, 0.48],
                        [0.11, 0.52],
                    ],
                    22,
                ),
                this.spiritMat,
            ),
            // Coat belt + golden buckle
            this.mesh(new THREE.CylinderGeometry(0.198, 0.206, 0.1, 20), this.trimMat),
            this.buildSpiritRibbon(0.35, 0.6),
        );
        const buckle = this.mesh(new THREE.BoxGeometry(0.075, 0.06, 0.025), this.goldMat);
        buckle.position.set(0, 0, 0.205);
        // Coral scarf wrap + graceful trailing end
        const scarfGeo = new THREE.TorusGeometry(0.135, 0.028, 8, 20);
        scarfGeo.rotateX(Math.PI / 2);
        const scarf = this.mesh(scarfGeo, this.trimMat);
        scarf.position.set(0, 0.48, 0.01);
        const scarfTail = this.mesh(new THREE.PlaneGeometry(0.085, 0.42, 1, 4), this.trimMat);
        scarfTail.position.set(-0.09, 0.28, 0.18);
        scarfTail.rotation.set(-0.08, 0.12, 0.1);
        torso.add(buckle, scarf, scarfTail);

        const head = this.buildSpiritHead('short', 0.98);
        head.name = 'head';
        head.position.set(0, 0.62, 0.02);
        // Peaked keeper cap with golden band
        const capCrown = this.mesh(new THREE.CylinderGeometry(0.14, 0.165, 0.095, 18), this.hakamaMat);
        capCrown.position.y = 0.105;
        const capBrim = this.mesh(new THREE.BoxGeometry(0.24, 0.024, 0.17), this.hakamaMat);
        capBrim.position.set(0, 0.068, 0.13);
        capBrim.rotation.x = 0.14;
        const capBandGeo = new THREE.TorusGeometry(0.158, 0.012, 6, 18);
        capBandGeo.rotateX(Math.PI / 2);
        const capBand = this.mesh(capBandGeo, this.goldMat);
        capBand.position.y = 0.07;
        head.add(capCrown, capBrim, capBand);
        torso.add(head);

        // Left sleeve poised gently
        const armL = this.buildDrapedSleeve(-1, 0.44);
        armL.position.set(-0.2, 0.39, 0.01);
        armL.rotation.set(-0.14, 0, -0.18);
        torso.add(armL);

        // Right sleeve raising the open hinged golden pocket watch
        const armR = this.buildDrapedSleeve(1, 0.44);
        armR.name = 'armR';
        armR.position.set(0.2, 0.39, 0.01);
        armR.rotation.set(-0.98, 0, 0.14);

        const watch = new THREE.Group();
        watch.name = 'watch';
        watch.position.set(0.02, -0.42, 0.07);
        const watchBody = this.mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.024, 18), this.goldMat);
        watchBody.rotation.x = 0.55;
        const watchRim = this.mesh(new THREE.TorusGeometry(0.088, 0.014, 6, 18), this.goldMat);
        watchRim.rotation.x = 0.55;
        const watchDial = this.mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.01, 16), this.coreMat);
        watchDial.position.set(0, 0.012, 0.008);
        watchDial.rotation.x = 0.55;
        const watchLid = this.mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.014, 16), this.goldMat);
        watchLid.position.set(0, 0.08, -0.05);
        watchLid.rotation.x = -0.45;
        watch.add(watchBody, watchRim, watchDial, watchLid);
        armR.add(watch);
        torso.add(armR);

        const clip = new THREE.AnimationClip('pocketWatch', DURATION, [
            smoothTrack('torso.rotation[y]', [0, 1.8, 3.6, 5.0, 5.8], [0, -0.06, 0.14, 0.1, 0]),
            smoothTrack('head.rotation[x]', [0, 1.4, 2.5, 3.8, 5.0, 5.8], [0.2, 0.32, 0.26, -0.1, -0.08, 0.14]),
            smoothTrack('head.rotation[y]', [0, 1.6, 3.2, 4.6, 5.8], [-0.08, -0.12, 0.26, 0.32, 0.04]),
            smoothTrack('armR.rotation[x]', [0, 1.3, 2.5, 3.9, 5.8], [-0.82, -1.2, -1.16, -0.84, -0.82]),
        ]);
        return { root, bodyPivot, clip };
    }

    /** 5. Two Quiet Friends: harmonious seated spirits leaning together over a glowing golden pocket console. */
    private buildPocketConsoleVignette(): VignetteEntry {
        const root = new THREE.Group();
        root.name = 'rig_pocketConsole';
        const bodyPivot = new THREE.Group();
        root.add(bodyPivot);

        const buildFriend = (
            name: string,
            side: -1 | 1,
            hairStyle: 'short' | 'bob',
        ): THREE.Group => {
            const fig = new THREE.Group();
            fig.name = name;
            fig.position.set(side * 0.34, 0, -0.02);

            fig.add(
                this.mesh(
                    makePleatedSkirt(
                        [
                            [0.32, 0.0],
                            [0.28, 0.14],
                            [0.21, 0.28],
                            [0.16, 0.38],
                        ],
                        22,
                        8,
                        0.022,
                    ),
                    side === -1 ? this.hakamaMat : this.spiritMat,
                ),
            );

            const t = new THREE.Group();
            t.position.set(0, 0.36, 0);
            t.rotation.set(0.14, -side * 0.22, -side * 0.08);
            t.add(
                this.mesh(
                    makeLathe(
                        [
                            [0.16, 0.0],
                            [0.165, 0.14],
                            [0.14, 0.32],
                            [0.11, 0.42],
                            [0.08, 0.46],
                        ],
                        18,
                    ),
                    side === -1 ? this.spiritMat : this.hakamaMat,
                ),
                this.mesh(new THREE.CylinderGeometry(0.162, 0.17, 0.085, 18), this.trimMat),
            );

            const h = this.buildSpiritHead(hairStyle, 0.88);
            h.name = `${name}Head`;
            h.position.set(0, 0.54, 0.02);
            t.add(h);

            // Inner arm cradling console toward center + outer arm braced warmly at their side
            const innerArm = this.buildDrapedSleeve(-side as -1 | 1, 0.34);
            innerArm.position.set(-side * 0.15, 0.33, 0.02);
            innerArm.rotation.set(-0.92, 0, -side * 0.22);
            const outerArm = this.buildDrapedSleeve(side, 0.34);
            outerArm.position.set(side * 0.15, 0.33, 0.01);
            outerArm.rotation.set(-0.28, 0, side * 0.22);
            t.add(innerArm, outerArm);

            fig.add(t);
            return fig;
        };

        const left = buildFriend('left', -1, 'short');
        const right = buildFriend('right', 1, 'bob');
        bodyPivot.add(left, right);

        // Shared floating spirit ribbon arching behind both friends
        const ribbon = this.buildSpiritRibbon(0.56, 0.72);
        ribbon.position.set(0, 0.38, -0.06);
        bodyPivot.add(ribbon);

        // Glowing golden handheld pocket console between them + tiny glowing lantern
        const consoleProp = new THREE.Group();
        consoleProp.name = 'consoleProp';
        consoleProp.position.set(0, 0.52, 0.28);
        const body = this.mesh(new THREE.BoxGeometry(0.26, 0.042, 0.16), this.hakamaMat);
        body.rotation.x = 0.48;
        const screen = this.mesh(new THREE.BoxGeometry(0.16, 0.018, 0.11), this.goldMat);
        screen.position.set(0, 0.02, 0.01);
        screen.rotation.x = 0.48;
        consoleProp.add(body, screen);

        const lantern = this.mesh(new THREE.CylinderGeometry(0.068, 0.086, 0.2, 8), this.goldMat);
        lantern.position.set(-0.7, 0.1, 0.22);
        const lanternCap = this.mesh(new THREE.CylinderGeometry(0.018, 0.1, 0.065, 8), this.trimMat);
        lanternCap.position.set(-0.7, 0.23, 0.22);
        bodyPivot.add(consoleProp, lantern, lanternCap);

        const clip = new THREE.AnimationClip('pocketConsole', DURATION, [
            smoothTrack('left.rotation[z]', [0, 1.3, 2.6, 3.9, 5.8], [0, -0.06, 0.02, -0.05, 0]),
            smoothTrack('right.rotation[z]', [0, 1.4, 2.8, 4.1, 5.8], [0, 0.06, -0.02, 0.05, 0]),
            smoothTrack('leftHead.rotation[x]', [0, 1.4, 2.7, 4.0, 5.8], [0.18, 0.26, 0.1, 0.24, 0.18]),
            smoothTrack('rightHead.rotation[x]', [0, 1.5, 2.9, 4.2, 5.8], [0.2, 0.12, 0.26, 0.14, 0.2]),
            smoothTrack('consoleProp.position[y]', [0, 1.4, 2.8, 4.2, 5.8], [0.52, 0.55, 0.51, 0.56, 0.52]),
            smoothTrack('consoleProp.rotation[y]', [0, 1.5, 3.0, 4.5, 5.8], [0, -0.14, 0.14, -0.1, 0]),
        ]);
        return { root, bodyPivot, clip };
    }

    public isActive(): boolean {
        return this.activeVariant !== null && this.playTime >= 0;
    }

    public playAt(
        variant: ValleyMemoryVariant,
        x: number,
        y: number,
        z: number,
        yaw = 0,
    ): void {
        this.mixer.stopAllAction();
        for (const key of Object.keys(this.entries) as ValleyMemoryVariant[]) {
            this.entries[key].root.scale.setScalar(DORMANT_SCALE);
        }

        this.activeVariant = variant;
        this.playTime = 0;

        this.group.position.set(x, y, z);
        this.group.rotation.y = yaw;
        this.group.scale.setScalar(1);
        this.entries[variant].root.scale.setScalar(1);

        const action = this.actions[variant];
        action.reset();
        action.play();
    }

    public emitDynamicLights(sink: DynamicLightSink): void {
        if (this.currentLightIntensity <= 0.01) return;
        sink(
            this.group.position.x,
            this.group.position.y + 1.15,
            this.group.position.z + 0.4,
            0x62f2dd,
            7.5,
            this.currentLightIntensity,
            false,
            18,
        );
    }

    public update(dt: number, elapsed: number): void {
        if (this.activeVariant === null || this.playTime < 0) return;

        this.playTime += dt;
        if (this.playTime >= DURATION) {
            this.playTime = -1;
            const finished = this.activeVariant;
            this.activeVariant = null;
            this.mixer.stopAllAction();

            this.entries[finished].root.scale.setScalar(DORMANT_SCALE);
            this.group.scale.setScalar(DORMANT_SCALE);
            this.spiritMat.opacity = 0;
            this.hakamaMat.opacity = 0;
            this.trimMat.opacity = 0;
            this.porcelainMat.opacity = 0;
            this.goldMat.opacity = 0;
            this.coreMat.opacity = 0;
            this.sealMat.opacity = 0;
            this.wispMat.opacity = 0;
            if (this.light) this.light.intensity = 0;
            this.currentLightIntensity = 0;

            this.dummy.scale.set(0, 0, 0);
            this.dummy.updateMatrix();
            for (let i = 0; i < WISP_COUNT; i++) {
                this.wispMesh.setMatrixAt(i, this.dummy.matrix);
            }
            this.wispMesh.instanceMatrix.needsUpdate = true;
            return;
        }

        this.mixer.update(dt);

        // Smooth fade-in -> hold -> fade-out envelope
        let env = 1;
        if (this.playTime < FADE_IN) {
            const t = this.playTime / FADE_IN;
            env = t * t * (3 - 2 * t);
        } else if (this.playTime > DURATION - FADE_OUT) {
            const t = (DURATION - this.playTime) / FADE_OUT;
            env = t * t * (3 - 2 * t);
        }

        // Gentle ethereal levitation bob (matching KitsuneShrineMaiden)
        const entry = this.entries[this.activeVariant];
        entry.bodyPivot.position.y = 0.08 + Math.sin(elapsed * 1.9) * 0.045;

        const shimmer = 0.94 + 0.06 * Math.sin(elapsed * 4.0);
        this.spiritMat.opacity = env * 0.72 * shimmer;
        this.hakamaMat.opacity = env * 0.78 * shimmer;
        this.trimMat.opacity = env * 0.85 * shimmer;
        this.porcelainMat.opacity = env * 0.9 * shimmer;
        this.goldMat.opacity = env * 0.94 * shimmer;
        this.coreMat.opacity = env * 0.92;
        this.sealMat.opacity = env * 0.54 * shimmer;
        this.wispMat.opacity = env * 0.82;
        const lightInt = env * 2.2 * shimmer;
        this.currentLightIntensity = lightInt;
        if (this.light) {
            this.light.intensity = lightInt;
        }

        // Counter-rotating ground spirit seals
        this.outerSealMesh.rotation.y = elapsed * 0.38;
        this.innerSealMesh.rotation.y = -elapsed * 0.72;

        // Soft spiral orbiting spirit wisps
        for (let i = 0; i < WISP_COUNT; i++) {
            const angle = elapsed * 0.9 + (i / WISP_COUNT) * Math.PI * 2;
            const radius = 0.62 + (i % 3) * 0.18;
            const height = 0.18 + ((elapsed * 0.32 + i * 0.19) % 1.45);
            const scale = env * (0.62 + 0.38 * Math.sin(elapsed * 3.0 + i));

            this.dummy.position.set(Math.cos(angle) * radius, height, Math.sin(angle) * radius);
            this.dummy.rotation.set(elapsed * 1.6 + i, elapsed * 1.3, 0);
            this.dummy.scale.setScalar(Math.max(0.0001, scale));
            this.dummy.updateMatrix();
            this.wispMesh.setMatrixAt(i, this.dummy.matrix);
        }
        this.wispMesh.instanceMatrix.needsUpdate = true;
    }

    public dispose(): void {
        this.mixer.stopAllAction();
        this.mixer.uncacheRoot(this.group);
        for (const g of this.ownedGeometries) g.dispose();
        for (const m of this.ownedMaterials) m.dispose();
        this.ownedGeometries.length = 0;
        this.ownedMaterials.length = 0;
    }
}
