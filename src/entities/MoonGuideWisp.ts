import * as THREE from 'three';
import type { DetailTier as GraphicsQuality } from '../ui/SettingsDrawer';
import type { DynamicLightSink } from '../zones/ZoneTypes';

export type MoonAbilityKind = 'tide' | 'tidewalk' | 'glide';
export type MoonOfferingKind = 'sunmotes' | 'starlight';

export interface MoonGuideWispOptions {
    readonly onSummon?: (x: number, y: number, z: number) => void;
}

const TRAIL_MOTE_COUNT = 10;
const HEAD_SPARKLE_COUNT = 3;
const SHOWER_MOTE_COUNT = 24;
const EMERGE_MOTE_COUNT = 8;
const GLIDE_MOTE_COUNT = 16;
const OFFERING_MOTE_COUNT = 18;
const SUNMOTE_ORB_COUNT = 3;
const ACTIVE_DURATION = 6;
const FADE_START = 4.6;
const MAX_GLIDE_DISTANCE = 26;

function createGlowTexture(): THREE.CanvasTexture {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const gradient = ctx.createRadialGradient(
            size / 2,
            size / 2,
            0,
            size / 2,
            size / 2,
            size / 2,
        );
        gradient.addColorStop(0, 'rgba(255, 250, 235, 0.73)');
        gradient.addColorStop(0.2, 'rgba(255, 236, 178, 0.43)');
        gradient.addColorStop(0.5, 'rgba(215, 185, 120, 0.22)');
        gradient.addColorStop(1, 'rgba(160, 195, 255, 0)');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, size, size);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}

function createStarCrystalGeometry(outerR = 0.18, innerR = 0.05, depth = 0.04): THREE.BufferGeometry {
    const verts: number[] = [];
    const ring: [number, number][] = [];
    for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const r = i % 2 === 0 ? outerR : innerR;
        ring.push([Math.sin(a) * r, Math.cos(a) * r]);
    }
    const pushTri = (
        ax: number, ay: number, az: number,
        bx: number, by: number, bz: number,
        cx: number, cy: number, cz: number,
    ): void => {
        verts.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    };
    for (let i = 0; i < 8; i++) {
        const [x0, y0] = ring[i]!;
        const [x1, y1] = ring[(i + 1) % 8]!;
        pushTri(0, 0, depth, x1, y1, 0, x0, y0, 0);
        pushTri(0, 0, -depth, x0, y0, 0, x1, y1, 0);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.computeVertexNormals();
    return geo;
}

function createCrescentCrystalGeometry(
    outerR = 0.32,
    midRatio = 0.44,
    depth = 0.055,
    segments = 14,
): THREE.BufferGeometry {
    const phi = (7 * Math.PI) / 10;
    const xTip = -outerR * Math.cos(phi);
    const yTip = outerR * Math.sin(phi);
    const xBelly = -outerR * (1 - midRatio);
    const c = (outerR * outerR - xBelly * xBelly) / (2 * (xTip - xBelly));
    const inR = c - xBelly;
    const psiTip = Math.atan2(yTip, xTip - c);

    const verts: number[] = [];
    const pushTri = (
        ax: number, ay: number, az: number,
        bx: number, by: number, bz: number,
        cx: number, cy: number, cz: number,
    ): void => {
        verts.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    };

    const oPts: THREE.Vector2[] = [];
    const iPts: THREE.Vector2[] = [];

    for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        const aOut = -phi + t * 2 * phi;
        oPts.push(new THREE.Vector2(-outerR * Math.cos(aOut), outerR * Math.sin(aOut)));
        const aIn = -psiTip + t * 2 * psiTip;
        iPts.push(new THREE.Vector2(c - inR * Math.cos(aIn), inR * Math.sin(aIn)));
    }

    for (let i = 0; i < segments; i++) {
        const o0 = oPts[i]!;
        const o1 = oPts[i + 1]!;
        const i0 = iPts[i]!;
        const i1 = iPts[i + 1]!;

        const t0 = i / segments;
        const t1 = (i + 1) / segments;
        const d0 = depth * Math.sin(t0 * Math.PI);
        const d1 = depth * Math.sin(t1 * Math.PI);

        const m0x = (o0.x + i0.x) * 0.5;
        const m0y = (o0.y + i0.y) * 0.5;
        const m1x = (o1.x + i1.x) * 0.5;
        const m1y = (o1.y + i1.y) * 0.5;

        // Front faceted ridge
        pushTri(o0.x, o0.y, 0, m1x, m1y, d1, m0x, m0y, d0);
        pushTri(o0.x, o0.y, 0, o1.x, o1.y, 0, m1x, m1y, d1);
        pushTri(m0x, m0y, d0, m1x, m1y, d1, i1.x, i1.y, 0);
        pushTri(m0x, m0y, d0, i1.x, i1.y, 0, i0.x, i0.y, 0);

        // Back faceted ridge
        pushTri(o0.x, o0.y, 0, m0x, m0y, -d0, m1x, m1y, -d1);
        pushTri(o0.x, o0.y, 0, m1x, m1y, -d1, o1.x, o1.y, 0);
        pushTri(m0x, m0y, -d0, i1.x, i1.y, 0, m1x, m1y, -d1);
        pushTri(m0x, m0y, -d0, i0.x, i0.y, 0, i1.x, i1.y, 0);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.computeVertexNormals();
    return geo;
}

function easeInOutCubic(t: number): number {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export class MoonGuideWisp {
    public readonly group = new THREE.Group();
    private readonly vessel = new THREE.Group();

    private readonly coreStar: THREE.Mesh;
    private readonly innerOcta: THREE.Mesh;
    private readonly crescent: THREE.Mesh;
    private readonly crescentAura: THREE.Mesh;
    private readonly halo: THREE.Sprite;
    private lightX = 0;
    private lightY = 0.1;
    private lightZ = 0;
    private lightIntensity = 0;
    private readonly lv2Ring: THREE.Mesh;
    private readonly lv3Ring: THREE.Mesh;
    private readonly lv4Ring: THREE.Mesh;
    private readonly lv4RingMat: THREE.MeshBasicMaterial;
    private readonly lv4MoonletMat: THREE.MeshBasicMaterial;

    private readonly headSparkleMat: THREE.MeshBasicMaterial;
    private readonly headSparkleInst: THREE.InstancedMesh;
    private readonly trailMat: THREE.MeshBasicMaterial;
    private readonly trailInst: THREE.InstancedMesh;

    private readonly glowTexture: THREE.CanvasTexture;
    private readonly geometries: THREE.BufferGeometry[] = [];
    private readonly materials: THREE.Material[] = [];
    private readonly abilityMaterials: THREE.Material[] = [];
    private readonly instancedMeshes: THREE.InstancedMesh[] = [];

    private readonly abilityWaveMat: THREE.MeshBasicMaterial;
    private readonly abilityWaveMesh: THREE.Mesh;
    private readonly showerGroup = new THREE.Group();
    private readonly showerMat: THREE.MeshBasicMaterial;
    private readonly showerInst: THREE.InstancedMesh;
    private readonly showerSeeds: Array<{ angle: number; radius: number; delay: number; speed: number }> = [];
    private readonly emergeGroup = new THREE.Group();
    private readonly emergeMat: THREE.MeshBasicMaterial;
    private readonly emergeInst: THREE.InstancedMesh;
    private readonly emergeRing: THREE.Mesh;
    private readonly glideGroup = new THREE.Group();
    private readonly glideRing: THREE.Mesh;
    private readonly glideRingMat: THREE.MeshBasicMaterial;
    private readonly glideMotes: THREE.InstancedMesh;
    private readonly glideMoteMat: THREE.MeshBasicMaterial;
    private readonly offeringGroup = new THREE.Group();
    private readonly offeringSunOrbMat: THREE.MeshBasicMaterial;
    private readonly offeringSunOrbs: THREE.InstancedMesh;
    private readonly offeringSunMoteMat: THREE.MeshBasicMaterial;
    private readonly offeringSunMotes: THREE.InstancedMesh;
    private readonly offeringSunRingMat: THREE.MeshBasicMaterial;
    private readonly offeringSunRing: THREE.Mesh;
    private readonly offeringStarCoreMat: THREE.MeshBasicMaterial;
    private readonly offeringStarCore: THREE.Mesh;
    private readonly offeringStarMoteMat: THREE.MeshBasicMaterial;
    private readonly offeringStarMotes: THREE.InstancedMesh;
    private readonly offeringStarRingMat: THREE.MeshBasicMaterial;
    private readonly offeringStarRingOuter: THREE.Mesh;
    private readonly offeringStarRingInner: THREE.Mesh;
    private readonly offeringSeeds: Array<{ angle: number; radius: number; speed: number; orbIdx: number }> = [];
    private offeringAge = -1;
    private offeringKind: MoonOfferingKind = 'sunmotes';
    private offeringImpactFired = false;
    private offeringTempMoon = false;
    private readonly offeringOrigin = new THREE.Vector3();
    private readonly offeringTarget = new THREE.Vector3();
    private readonly dummy = new THREE.Object3D();
    private readonly glideSeeds: Array<{ angle: number; radius: number; speed: number }> = [];
    private emergeAge = -1;
    private abilityWaveAge = -1;
    private abilityWaveStartY = 0;
    private abilityWaveDeep = false;
    private showerAge = -1;
    private glideAge = -1;
    private readonly abilityOrigin = new THREE.Vector3();
    private readonly showerOrigin = new THREE.Vector3();
    private readonly showerTarget = new THREE.Vector3();

    private readonly start = new THREE.Vector3();
    private readonly end = new THREE.Vector3();
    private readonly control = new THREE.Vector3();
    private readonly scratch = new THREE.Vector3();
    private readonly tangent = new THREE.Vector3();
    private readonly currentPos = new THREE.Vector3();
    private readonly options: MoonGuideWispOptions;

    private active = false;
    private elapsed = 0;
    private mode: 'hidden' | 'guide' | 'companion' | 'cinematic' | 'ability' = 'hidden';
    private companionEnabled = false;
    private moonLevel: 1 | 2 | 3 | 4 = 1;
    private quality: GraphicsQuality = 'high';
    private vanishTimer = -1;
    private vanishBaseScale = 0.78;
    private skipGuideScaleIn = false;
    private abilityCastTimer = -1;
    private abilityWaveFired = false;
    private readonly abilityCastOrigin = new THREE.Vector3();

    constructor(scene: THREE.Scene, options: MoonGuideWispOptions = {}) {
        this.options = options;
        this.group.visible = false;
        this.group.renderOrder = 8;
        this.group.add(this.vessel);
        scene.add(this.group);

        // Core 8-point crystal star
        const starGeo = createStarCrystalGeometry(0.19, 0.052, 0.045);
        const starMat = new THREE.MeshBasicMaterial({
            color: 0xfffce8,
            transparent: true,
            opacity: 1,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.coreStar = new THREE.Mesh(starGeo, starMat);
        this.coreStar.renderOrder = 10;
        this.vessel.add(this.coreStar);
        this.geometries.push(starGeo);
        this.materials.push(starMat);

        // Inner glowing octahedron
        const octaGeo = new THREE.OctahedronGeometry(0.09, 0);
        const octaMat = new THREE.MeshBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 1,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.innerOcta = new THREE.Mesh(octaGeo, octaMat);
        this.innerOcta.renderOrder = 11;
        this.vessel.add(this.innerOcta);
        this.geometries.push(octaGeo);
        this.materials.push(octaMat);

        // Faceted crescent crystal
        const crescentGeo = createCrescentCrystalGeometry(0.32, 0.46, 0.055);
        const crescentMat = new THREE.MeshBasicMaterial({
            color: 0xf5df9e,
            transparent: true,
            opacity: 0.95,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.crescent = new THREE.Mesh(crescentGeo, crescentMat);
        this.crescent.renderOrder = 9;
        this.vessel.add(this.crescent);
        this.geometries.push(crescentGeo);
        this.materials.push(crescentMat);

        // Additive crescent aura shell
        const crescentAuraGeo = createCrescentCrystalGeometry(0.42, 0.52, 0.09);
        const crescentAuraMat = new THREE.MeshBasicMaterial({
            color: 0xe8bf69,
            transparent: true,
            opacity: 0.38,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.crescentAura = new THREE.Mesh(crescentAuraGeo, crescentAuraMat);
        this.crescentAura.renderOrder = 8;
        this.vessel.add(this.crescentAura);
        this.geometries.push(crescentAuraGeo);
        this.materials.push(crescentAuraMat);

        // Radial glow sprite
        this.glowTexture = createGlowTexture();
        const haloMat = new THREE.SpriteMaterial({
            map: this.glowTexture,
            color: 0xffeab3,
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.halo = new THREE.Sprite(haloMat);
        this.halo.scale.setScalar(1.85);
        this.halo.renderOrder = 7;
        this.vessel.add(this.halo);
        this.materials.push(haloMat);

        // Delicate Level 2 Lunar Halo Ring
        const lv2Geo = new THREE.TorusGeometry(0.46, 0.012, 8, 36);
        const lv2Mat = new THREE.MeshBasicMaterial({
            color: 0x7cf7e4,
            transparent: true,
            opacity: 0.72,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.lv2Ring = new THREE.Mesh(lv2Geo, lv2Mat);
        this.lv2Ring.rotation.set(0.65, 0.3, 0);
        // Keep visible = true at scale 0.0001 / opacity 0 so ascending to Lv2 never stalls to compile.
        this.lv2Ring.visible = true;
        this.lv2Ring.scale.setScalar(0.0001);
        lv2Mat.opacity = 0;
        this.vessel.add(this.lv2Ring);
        this.geometries.push(lv2Geo);
        this.materials.push(lv2Mat);

        // Level 3 outer celestial halo ring + twin orbital prism shards (always visible = true)
        const lv3Geo = new THREE.TorusGeometry(0.62, 0.011, 8, 42);
        const lv3Mat = new THREE.MeshBasicMaterial({
            color: 0xb6e8ff,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.lv3Ring = new THREE.Mesh(lv3Geo, lv3Mat);
        this.lv3Ring.rotation.set(-0.52, -0.35, 0);
        this.lv3Ring.visible = true;
        this.lv3Ring.scale.setScalar(0.0001);

        const lv3ShardGeo = new THREE.OctahedronGeometry(0.042, 0);
        for (const sx of [-0.62, 0.62] as const) {
            const shard = new THREE.Mesh(lv3ShardGeo, lv3Mat);
            shard.position.set(sx, 0, 0);
            shard.scale.set(0.75, 1.35, 0.75);
            this.lv3Ring.add(shard);
        }
        this.vessel.add(this.lv3Ring);
        this.geometries.push(lv3Geo, lv3ShardGeo);
        this.materials.push(lv3Mat);

        // Level 4 outer jade-teal halo ring + 3 delicate orbiting pearl moonlets
        const lv4RingGeo = new THREE.TorusGeometry(0.75, 0.014, 8, 44);
        this.lv4RingMat = new THREE.MeshBasicMaterial({
            color: 0x4effdc,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.lv4Ring = new THREE.Mesh(lv4RingGeo, this.lv4RingMat);
        this.lv4Ring.rotation.set(0.35, 0.22, 0);
        this.lv4Ring.visible = true;
        this.lv4Ring.scale.setScalar(0.0001);
        this.lv4Ring.renderOrder = 9;

        const lv4MoonletGeo = new THREE.OctahedronGeometry(0.044, 1);
        this.lv4MoonletMat = new THREE.MeshBasicMaterial({
            color: 0xfff2c6,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        for (let i = 0; i < 3; i++) {
            const a = (i * Math.PI * 2) / 3;
            const moonlet = new THREE.Mesh(lv4MoonletGeo, this.lv4MoonletMat);
            moonlet.position.set(Math.cos(a) * 0.75, Math.sin(a) * 0.75, 0);
            this.lv4Ring.add(moonlet);
        }
        this.vessel.add(this.lv4Ring);

        this.geometries.push(lv4RingGeo, lv4MoonletGeo);
        this.materials.push(this.lv4RingMat, this.lv4MoonletMat);

        // Shared unit octahedron geometry for all instanced mote/sparkle pools
        const moteOctaGeo = new THREE.OctahedronGeometry(1, 0);
        this.geometries.push(moteOctaGeo);

        const createInstancedPool = (
            maxCount: number,
            material: THREE.MeshBasicMaterial,
            parent: THREE.Object3D,
            renderOrder: number,
            colorFn?: (index: number) => number,
        ): THREE.InstancedMesh => {
            const inst = new THREE.InstancedMesh(moteOctaGeo, material, maxCount);
            inst.visible = true;
            inst.frustumCulled = false;
            inst.renderOrder = renderOrder;
            this.dummy.position.set(0, 0, 0);
            this.dummy.rotation.set(0, 0, 0);
            this.dummy.scale.setScalar(0);
            this.dummy.updateMatrix();
            const color = colorFn ? new THREE.Color() : null;
            for (let i = 0; i < maxCount; i++) {
                inst.setMatrixAt(i, this.dummy.matrix);
                if (color && colorFn) {
                    color.setHex(colorFn(i));
                    inst.setColorAt(i, color);
                }
            }
            inst.instanceMatrix.needsUpdate = true;
            if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
            inst.count = 0;
            parent.add(inst);
            this.instancedMeshes.push(inst);
            return inst;
        };

        // Orbiting head diamond sparkles (pooled InstancedMesh)
        this.headSparkleMat = new THREE.MeshBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.95,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.materials.push(this.headSparkleMat);
        this.headSparkleInst = createInstancedPool(
            HEAD_SPARKLE_COUNT,
            this.headSparkleMat,
            this.vessel,
            10,
            (i) => (i === 1 ? 0xc8e0ff : 0xfff6cf),
        );

        // Diamond trail motes (pooled InstancedMesh)
        this.trailMat = new THREE.MeshBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.65,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.materials.push(this.trailMat);
        this.trailInst = createInstancedPool(
            TRAIL_MOTE_COUNT,
            this.trailMat,
            this.group,
            6,
            (i) => (i % 2 === 0 ? 0xffea9f : 0xbedaff),
        );

        // Emits into the shared scene dynamic light pool rather than holding its own PointLight.

        // Pre-allocated Moon-originated ability VFX (kept mounted with 0 opacity/scale when dormant)
        const waveGeo = new THREE.RingGeometry(0.988, 1.0, 96);
        waveGeo.rotateX(-Math.PI / 2);
        this.abilityWaveMat = new THREE.MeshBasicMaterial({
            color: 0x7cf7e4,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
            forceSinglePass: true,
        });
        this.abilityWaveMesh = new THREE.Mesh(waveGeo, this.abilityWaveMat);
        this.abilityWaveMesh.scale.setScalar(0.001);
        this.abilityWaveMesh.renderOrder = 7;
        scene.add(this.abilityWaveMesh);
        this.geometries.push(waveGeo);
        this.abilityMaterials.push(this.abilityWaveMat);

        this.showerMat = new THREE.MeshBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.abilityMaterials.push(this.showerMat);
        this.showerInst = createInstancedPool(
            SHOWER_MOTE_COUNT,
            this.showerMat,
            this.showerGroup,
            9,
            (i) => (i % 2 === 0 ? 0x9efcf0 : 0xf5e2a8),
        );
        for (let i = 0; i < SHOWER_MOTE_COUNT; i++) {
            this.showerSeeds.push({
                angle: (i / SHOWER_MOTE_COUNT) * Math.PI * 2 + (i % 3) * 0.4,
                radius: 0.42 + ((i * 7) % 10) * 0.08,
                delay: (i / SHOWER_MOTE_COUNT) * 0.45,
                speed: 2.4 + (i % 4) * 0.55,
            });
        }
        scene.add(this.showerGroup);

        // Pre-allocated emerge sparkle burst + thin halo ring
        this.emergeMat = new THREE.MeshBasicMaterial({
            color: 0xfff0c2,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
            forceSinglePass: true,
        });
        this.abilityMaterials.push(this.emergeMat);
        const emergeRingGeo = new THREE.RingGeometry(0.28, 0.34, 32);
        emergeRingGeo.rotateX(-Math.PI / 2);
        this.geometries.push(emergeRingGeo);
        this.emergeInst = createInstancedPool(EMERGE_MOTE_COUNT, this.emergeMat, this.emergeGroup, 9);
        this.emergeRing = new THREE.Mesh(emergeRingGeo, this.emergeMat);
        this.emergeRing.scale.setScalar(0.0001);
        this.emergeRing.renderOrder = 8;
        this.emergeGroup.add(this.emergeRing);
        scene.add(this.emergeGroup);

        // Pre-allocated Lunar Glide upward crescent-wind burst & 16 rising feather-motes
        const glideRingGeo = new THREE.RingGeometry(0.42, 0.56, 48);
        glideRingGeo.rotateX(-Math.PI / 2);
        this.glideRingMat = new THREE.MeshBasicMaterial({
            color: 0xa6ecff,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
            forceSinglePass: true,
        });
        this.glideRing = new THREE.Mesh(glideRingGeo, this.glideRingMat);
        this.glideRing.visible = true;
        this.glideRing.scale.setScalar(0.001);
        this.glideRing.renderOrder = 8;
        this.glideGroup.add(this.glideRing);

        this.glideMoteMat = new THREE.MeshBasicMaterial({
            color: 0xd6f7ff,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.glideMotes = createInstancedPool(GLIDE_MOTE_COUNT, this.glideMoteMat, this.glideGroup, 0);
        for (let i = 0; i < GLIDE_MOTE_COUNT; i++) {
            this.glideSeeds.push({
                angle: (i / GLIDE_MOTE_COUNT) * Math.PI * 2,
                radius: 0.35 + (i % 4) * 0.14,
                speed: 2.2 + (i % 3) * 0.65,
            });
        }
        scene.add(this.glideGroup);
        this.geometries.push(glideRingGeo);
        this.abilityMaterials.push(this.glideRingMat, this.glideMoteMat);

        // Pre-allocated Sunmote & Starlight sacrifice offering animations (fly from player to Moon)
        const sunOrbGeo = new THREE.OctahedronGeometry(0.11, 0);
        this.offeringSunOrbMat = new THREE.MeshBasicMaterial({
            color: 0xffe14d,
            transparent: true,
            opacity: 0,
            depthWrite: false,
        });
        this.offeringSunOrbs = new THREE.InstancedMesh(sunOrbGeo, this.offeringSunOrbMat, SUNMOTE_ORB_COUNT);
        this.offeringSunOrbs.count = 0;
        this.offeringSunOrbs.frustumCulled = false;
        this.offeringSunOrbs.renderOrder = 10;
        this.offeringGroup.add(this.offeringSunOrbs);

        this.offeringSunMoteMat = new THREE.MeshBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.offeringSunMotes = createInstancedPool(
            OFFERING_MOTE_COUNT,
            this.offeringSunMoteMat,
            this.offeringGroup,
            9,
            (i) => (i % 2 === 0 ? 0xffdf6b : 0xffb347),
        );

        const sunRingGeo = new THREE.RingGeometry(0.32, 0.44, 40);
        sunRingGeo.rotateX(-Math.PI / 2);
        this.offeringSunRingMat = new THREE.MeshBasicMaterial({
            color: 0xffe46b,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
            forceSinglePass: true,
        });
        this.offeringSunRing = new THREE.Mesh(sunRingGeo, this.offeringSunRingMat);
        this.offeringSunRing.scale.setScalar(0.0001);
        this.offeringSunRing.renderOrder = 9;
        this.offeringGroup.add(this.offeringSunRing);

        const starCoreGeo = createStarCrystalGeometry(0.17, 0.048, 0.04);
        this.offeringStarCoreMat = new THREE.MeshBasicMaterial({
            color: 0x89b8ff,
            transparent: true,
            opacity: 0,
            depthWrite: false,
        });
        this.offeringStarCore = new THREE.Mesh(starCoreGeo, this.offeringStarCoreMat);
        this.offeringStarCore.scale.setScalar(0.0001);
        this.offeringStarCore.renderOrder = 10;
        this.offeringGroup.add(this.offeringStarCore);

        this.offeringStarMoteMat = new THREE.MeshBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.offeringStarMotes = createInstancedPool(
            OFFERING_MOTE_COUNT,
            this.offeringStarMoteMat,
            this.offeringGroup,
            9,
            (i) => (i % 2 === 0 ? 0x6ea2ff : 0xdbf0ff),
        );

        const starRingGeo = new THREE.RingGeometry(0.28, 0.36, 48);
        this.offeringStarRingMat = new THREE.MeshBasicMaterial({
            color: 0x9bc4ff,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
            forceSinglePass: true,
        });
        this.offeringStarRingOuter = new THREE.Mesh(starRingGeo, this.offeringStarRingMat);
        this.offeringStarRingOuter.scale.setScalar(0.0001);
        this.offeringStarRingOuter.renderOrder = 9;
        this.offeringGroup.add(this.offeringStarRingOuter);

        this.offeringStarRingInner = new THREE.Mesh(starRingGeo, this.offeringStarRingMat);
        this.offeringStarRingInner.scale.setScalar(0.0001);
        this.offeringStarRingInner.renderOrder = 9;
        this.offeringGroup.add(this.offeringStarRingInner);

        for (let i = 0; i < OFFERING_MOTE_COUNT; i++) {
            this.offeringSeeds.push({
                angle: (i / OFFERING_MOTE_COUNT) * Math.PI * 2 + (i % 3) * 0.5,
                radius: 0.25 + (i % 5) * 0.14,
                speed: 2.0 + (i % 4) * 0.55,
                orbIdx: i % SUNMOTE_ORB_COUNT,
            });
        }
        scene.add(this.offeringGroup);
        this.geometries.push(sunOrbGeo, sunRingGeo, starCoreGeo, starRingGeo);
        this.abilityMaterials.push(
            this.offeringSunOrbMat,
            this.offeringSunMoteMat,
            this.offeringSunRingMat,
            this.offeringStarCoreMat,
            this.offeringStarMoteMat,
            this.offeringStarRingMat,
        );
        this.instancedMeshes.push(this.offeringSunOrbs);
    }

    private syncLightPosition(): void {
        this.lightX = this.group.position.x;
        this.lightY = this.group.position.y + 0.1;
        this.lightZ = this.group.position.z;
    }

    private setLightIntensity(intensity: number): void {
        this.lightIntensity = intensity;
    }

    public setQuality(quality: GraphicsQuality): void {
        this.quality = quality;
    }

    public emitDynamicLights(sink: DynamicLightSink): void {
        if (this.lightIntensity > 0.01) {
            sink(this.lightX, this.lightY, this.lightZ, 0xffdf8d, 6.2, this.lightIntensity, false, 25);
        }
    }

    private hasActiveVfx(): boolean {
        return (
            this.emergeAge >= 0 ||
            this.abilityWaveAge >= 0 ||
            this.showerAge >= 0 ||
            this.glideAge >= 0 ||
            this.offeringAge >= 0
        );
    }

    private getActiveTrailCount(): number {
        return this.quality === 'low' ? Math.ceil(TRAIL_MOTE_COUNT * 0.5) : TRAIL_MOTE_COUNT;
    }

    public isActive(): boolean {
        return this.active;
    }

    public isCinematic(): boolean {
        return this.mode === 'cinematic';
    }

    public setMoonLevel(level: 1 | 2 | 3 | 4): void {
        this.moonLevel = level;
        this.lv2Ring.scale.setScalar(level >= 2 ? 1 : 0.0001);
        (this.lv2Ring.material as THREE.MeshBasicMaterial).opacity = level >= 2 ? 0.72 : 0;
        this.lv3Ring.scale.setScalar(level >= 3 ? 1 : 0.0001);
        (this.lv3Ring.material as THREE.MeshBasicMaterial).opacity = level >= 3 ? 0.68 : 0;

        const isLv4 = level >= 4;
        this.lv4Ring.scale.setScalar(isLv4 ? 1 : 0.0001);
        this.lv4RingMat.opacity = isLv4 ? 0.74 : 0;
        this.lv4MoonletMat.opacity = isLv4 ? 0.9 : 0;

        // Subtle jade-tinted aura shift at Moon Level 4
        (this.crescentAura.material as THREE.MeshBasicMaterial).color.setHex(
            isLv4 ? 0x56f5d4 : 0xe8bf69,
        );
        (this.crescentAura.material as THREE.MeshBasicMaterial).opacity = isLv4 ? 0.44 : 0.38;
        (this.halo.material as THREE.SpriteMaterial).color.setHex(
            isLv4 ? 0xcfffe8 : 0xffeab3,
        );
    }

    private isCurrentlyVisible(): boolean {
        return this.group.visible && this.mode !== 'hidden' && this.vanishTimer < 0;
    }

    private triggerEmergeEffect(origin: THREE.Vector3): void {
        this.emergeAge = 0;
        this.emergeGroup.position.copy(origin);
    }

    public setCompanionActive(active: boolean, level?: 1 | 2 | 3 | 4): void {
        if (level) this.setMoonLevel(level);
        this.companionEnabled = active;
        if (active && this.mode === 'hidden') {
            this.mode = 'companion';
            this.group.visible = true;
            this.vanishTimer = -1;
            this.vanishBaseScale = 0.78;
            this.group.scale.setScalar(0.001);
            this.applyFullOpacity();
            if (this.group.position.lengthSq() > 0.001) {
                this.triggerEmergeEffect(this.group.position);
            }
        } else if (!active && this.mode === 'companion') {
            this.vanish();
        }
    }

    /** Positions the Moon directly during scripted sequences, or releases it back to its normal mode. */
    public setCinematicTarget(pos: THREE.Vector3 | null, scale = 1, glowBoost = 1): void {
        if (!pos) {
            if (this.mode !== 'cinematic') return;
            if (this.companionEnabled) {
                this.mode = 'companion';
                this.group.visible = true;
                this.vanishTimer = -1;
                this.vanishBaseScale = 0.78;
                this.applyFullOpacity();
            } else {
                this.cancel();
            }
            return;
        }
        this.mode = 'cinematic';
        this.active = false;
        this.vanishTimer = -1;
        this.trailInst.count = 0;
        this.group.visible = true;
        this.group.position.copy(pos);
        this.syncLightPosition();
        this.vanishBaseScale = scale;
        this.group.scale.setScalar(scale);
        this.setLightIntensity(2.8 * glowBoost);
        this.applyFullOpacity();
    }

    public vanish(): void {
        this.companionEnabled = false;
        this.active = false;
        if (!this.group.visible) {
            this.mode = 'hidden';
            return;
        }
        this.vanishBaseScale = this.group.scale.x;
        this.vanishTimer = 0.45;
    }

    public getWorldPosition(out: THREE.Vector3): THREE.Vector3 | null {
        if (!this.group.visible) return null;
        return out.copy(this.group.position);
    }

    private applyOpacity(scale = 1): void {
        for (const mat of this.materials) {
            if (mat instanceof THREE.MeshBasicMaterial || mat instanceof THREE.SpriteMaterial) {
                const isMote = mat === this.trailMat;
                const isAura = mat === this.crescentAura.material;
                const isRing = mat === this.lv2Ring.material;
                const isLv3Ring = mat === this.lv3Ring.material;
                const isLv4Ring = mat === this.lv4RingMat;
                const isLv4Moonlet = mat === this.lv4MoonletMat;
                const base = isLv4Ring
                    ? this.moonLevel >= 4
                        ? 0.74
                        : 0
                    : isLv4Moonlet
                      ? this.moonLevel >= 4
                          ? 0.9
                          : 0
                      : isLv3Ring
                        ? this.moonLevel >= 3
                            ? 0.68
                            : 0
                        : isRing
                          ? this.moonLevel >= 2
                              ? 0.72
                              : 0
                          : isAura
                            ? this.moonLevel >= 4
                                ? 0.44
                                : 0.38
                            : isMote
                              ? 0.65
                              : 0.95;
                mat.opacity = base * scale;
            }
        }
    }

    private applyFullOpacity(): void {
        this.applyOpacity(1);
    }

    private animateCore(t: number): void {
        const spin = t * 1.6;
        this.coreStar.rotation.set(spin * 0.7, spin * 1.2, 0);
        this.innerOcta.rotation.set(-spin * 1.4, 0, spin * 0.9);
        this.crescent.rotation.set(
            Math.sin(t * 2.1) * 0.18,
            0,
            Math.PI * 0.5 + Math.cos(t * 1.7) * 0.22,
        );
        this.crescentAura.rotation.copy(this.crescent.rotation);
        this.headSparkleInst.count = HEAD_SPARKLE_COUNT;
        for (let i = 0; i < HEAD_SPARKLE_COUNT; i++) {
            const ang = t * (2.4 + i * 0.4) + (i * Math.PI * 2) / HEAD_SPARKLE_COUNT;
            const rad = 0.36 + Math.sin(t * 3.5 + i) * 0.04;
            const tilt = (i - 1) * 0.6;
            this.dummy.position.set(
                Math.cos(ang) * rad,
                Math.sin(ang + tilt) * rad * 0.5,
                Math.sin(ang) * rad,
            );
            this.dummy.rotation.set(ang, ang * 1.5, 0);
            this.dummy.scale.setScalar((0.85 + 0.3 * Math.sin(t * 5.5 + i * 2)) * 0.042);
            this.dummy.updateMatrix();
            this.headSparkleInst.setMatrixAt(i, this.dummy.matrix);
        }
        this.headSparkleInst.instanceMatrix.needsUpdate = true;
        this.halo.scale.setScalar(
            (this.moonLevel >= 4 ? 1.92 : 1.75) + Math.sin(t * 2.6) * 0.2,
        );
        if (this.moonLevel >= 2) {
            this.lv2Ring.rotation.z = t * 0.9;
            this.lv2Ring.rotation.x = 0.65 + Math.sin(t * 1.1) * 0.2;
        }
        if (this.moonLevel >= 3) {
            this.lv3Ring.rotation.z = -t * 0.7;
            this.lv3Ring.rotation.y = -0.35 + Math.cos(t * 0.9) * 0.25;
        }
        if (this.moonLevel >= 4) {
            this.lv4Ring.rotation.z = t * 0.52;
            this.lv4Ring.rotation.x = 0.35 + Math.sin(t * 0.85) * 0.22;
        }
    }

    public summon(from: THREE.Vector3, target: { x: number; y?: number; z: number }): void {
        const alreadyOut = this.isCurrentlyVisible();
        if (alreadyOut) {
            this.start.copy(this.group.position);
            this.skipGuideScaleIn = true;
        } else {
            this.start.copy(from);
            this.skipGuideScaleIn = false;
        }
        this.end.set(
            target.x,
            target.y ?? from.y + 1.1,
            target.z,
        );

        this.scratch.subVectors(this.end, this.start);
        this.scratch.y = 0;
        const horizontalDist = this.scratch.length();
        if (horizontalDist > MAX_GLIDE_DISTANCE) {
            this.scratch.normalize().multiplyScalar(MAX_GLIDE_DISTANCE);
            this.end.set(
                this.start.x + this.scratch.x,
                Math.max(target.y ?? from.y + 1.1, from.y + 0.4),
                this.start.z + this.scratch.z,
            );
        }

        const distance = this.start.distanceTo(this.end);
        this.control.copy(this.start).lerp(this.end, 0.5);
        this.control.y += Math.min(6, 1.6 + distance * 0.12) + 0.6;

        this.elapsed = 0;
        this.active = true;
        this.mode = 'guide';
        this.vanishTimer = -1;
        this.vessel.rotation.set(0, 0, 0);
        this.group.visible = true;
        this.group.position.copy(this.start);
        this.syncLightPosition();
        if (!alreadyOut) {
            this.group.scale.setScalar(0.001);
            this.setLightIntensity(0);
            this.triggerEmergeEffect(this.start);
        }
        this.options.onSummon?.(this.start.x, this.start.y, this.start.z);
    }

    public cancel(): void {
        this.active = false;
        this.elapsed = 0;
        this.mode = 'hidden';
        this.vanishTimer = -1;
        this.abilityCastTimer = -1;
        this.abilityWaveFired = false;
        this.vessel.rotation.set(0, 0, 0);
        this.group.visible = false;
        this.headSparkleInst.count = 0;
        this.trailInst.count = 0;
        this.setLightIntensity(0);
    }

    private updateCompanion(dt: number, t: number, playerPos?: THREE.Vector3): void {
        if (playerPos) {
            this.scratch.set(
                playerPos.x + Math.cos(t * 0.95) * 0.95,
                playerPos.y + 1.42 + Math.sin(t * 2.1) * 0.14,
                playerPos.z + Math.sin(t * 0.95) * 0.95,
            );
            this.group.position.lerp(this.scratch, Math.min(1, dt * 4.5));
        }
        const scale = THREE.MathUtils.lerp(this.group.scale.x, 0.78, Math.min(1, dt * 5));
        this.group.scale.setScalar(Math.max(0.001, scale));
        this.setLightIntensity(1.9 + Math.sin(t * 3.8) * 0.15);
        this.applyFullOpacity();
        this.animateCore(t);
        const activeTrailCount = this.getActiveTrailCount();
        this.trailInst.count = activeTrailCount;
        for (let i = 0; i < activeTrailCount; i++) {
            const ang = t * 2.6 + i * 0.7;
            const rad = 0.18 + (i / TRAIL_MOTE_COUNT) * 0.34;
            const baseScale = 0.05 * (1 - (i / TRAIL_MOTE_COUNT) * 0.55);
            const moteScale = Math.max(0.01, 0.7 - (i / TRAIL_MOTE_COUNT) * 0.45);
            this.dummy.position.set(
                Math.cos(ang) * rad,
                Math.sin(t * 2 + i) * 0.12,
                Math.sin(ang) * rad,
            );
            this.dummy.rotation.set(ang, ang * 1.3, 0);
            this.dummy.scale.setScalar(baseScale * moteScale);
            this.dummy.updateMatrix();
            this.trailInst.setMatrixAt(i, this.dummy.matrix);
        }
        this.trailInst.instanceMatrix.needsUpdate = true;
    }

    public triggerOfferingEffect(kind: MoonOfferingKind, fromPos: THREE.Vector3): void {
        this.offeringKind = kind;
        this.offeringAge = 0;
        this.offeringImpactFired = false;
        this.offeringOrigin.set(fromPos.x, fromPos.y + 1.05, fromPos.z);

        // Reset both variants so rapid re-triggers never leave stale meshes visible
        this.offeringSunOrbs.count = 0;
        this.offeringSunMotes.count = 0;
        this.offeringSunOrbMat.opacity = 0;
        this.offeringSunMoteMat.opacity = 0;
        this.offeringSunRingMat.opacity = 0;
        this.offeringSunRing.scale.setScalar(0.0001);
        this.offeringStarCoreMat.opacity = 0;
        this.offeringStarCore.scale.setScalar(0.0001);
        this.offeringStarMotes.count = 0;
        this.offeringStarMoteMat.opacity = 0;
        this.offeringStarRingMat.opacity = 0;
        this.offeringStarRingOuter.scale.setScalar(0.0001);
        this.offeringStarRingInner.scale.setScalar(0.0001);

        const visibleNow =
            this.isCurrentlyVisible() &&
            this.group.position.distanceToSquared(fromPos) <= 100;
        if (visibleNow) {
            this.offeringTempMoon = false;
            this.offeringTarget.copy(this.group.position);
        } else {
            // Materialize the Moon above the player to receive the offering
            this.offeringTempMoon = true;
            this.offeringTarget.set(fromPos.x, fromPos.y + 2.35, fromPos.z);
            this.group.visible = true;
            this.group.position.copy(this.offeringTarget);
            this.group.scale.setScalar(0.001);
            this.vessel.rotation.set(0, 0, 0);
            this.applyFullOpacity();
            this.syncLightPosition();
            this.triggerEmergeEffect(this.offeringTarget);
        }
    }

    public triggerAbilityEffect(
        kind: MoonAbilityKind,
        targetPos: THREE.Vector3,
        options?: { readonly deep?: boolean },
    ): void {
        if (
            !this.getWorldPosition(this.abilityOrigin) ||
            this.abilityOrigin.distanceToSquared(targetPos) > 100
        ) {
            this.abilityOrigin.set(targetPos.x, targetPos.y + 2.15, targetPos.z);
        }
        if (kind === 'tide') {
            const alreadyOut = this.isCurrentlyVisible();
            this.abilityWaveDeep = Boolean(options?.deep);
            this.abilityWaveMat.color.setHex(this.abilityWaveDeep ? 0x3ce6cc : 0x7cf7e4);
            this.abilityCastOrigin.copy(this.abilityOrigin);
            this.mode = 'ability';
            this.active = false;
            this.vanishTimer = -1;
            this.trailInst.count = 0;
            this.abilityCastTimer = alreadyOut ? 0.35 : 0;
            this.abilityWaveFired = false;
            this.vessel.rotation.set(0, 0, 0);
            this.group.visible = true;
            this.group.position.copy(this.abilityCastOrigin);
            if (!alreadyOut) {
                this.group.scale.setScalar(0.001);
                this.triggerEmergeEffect(this.abilityCastOrigin);
            }
            this.applyFullOpacity();
            this.syncLightPosition();
            return;
        }
        if (kind === 'tidewalk') {
            this.showerAge = 0;
            this.showerOrigin.copy(this.abilityOrigin);
            this.showerTarget.copy(targetPos);
        } else if (kind === 'glide') {
            this.glideAge = 0;
            this.glideGroup.position.copy(targetPos);
        }
    }

    private updateAbilityEffects(dt: number, elapsedTime: number, playerPos?: THREE.Vector3): void {
        if (this.emergeAge >= 0) {
            this.emergeAge += dt;
            const duration = 0.55;
            const t = this.emergeAge / duration;
            if (t >= 1) {
                this.emergeAge = -1;
                this.emergeMat.opacity = 0;
                this.emergeRing.scale.setScalar(0.0001);
                this.emergeInst.count = 0;
            } else {
                const ease = easeInOutCubic(t);
                this.emergeMat.opacity = Math.sin(t * Math.PI) * 0.85;
                this.emergeRing.scale.setScalar(THREE.MathUtils.lerp(0.3, 2.1, ease));
                const r = THREE.MathUtils.lerp(0.1, 0.85, ease);
                const activeCount = this.quality === 'low' ? EMERGE_MOTE_COUNT >> 1 : EMERGE_MOTE_COUNT;
                this.emergeInst.count = activeCount;
                const moteScale = Math.max(0.0001, Math.sin(t * Math.PI) * 0.95) * 0.045;
                for (let i = 0; i < activeCount; i++) {
                    const ang = (i / activeCount) * Math.PI * 2 + t * 1.8;
                    this.dummy.position.set(
                        Math.cos(ang) * r,
                        Math.sin(t * Math.PI + i) * 0.14,
                        Math.sin(ang) * r,
                    );
                    this.dummy.rotation.set(ang, ang * 1.3, 0);
                    this.dummy.scale.setScalar(moteScale);
                    this.dummy.updateMatrix();
                    this.emergeInst.setMatrixAt(i, this.dummy.matrix);
                }
                this.emergeInst.instanceMatrix.needsUpdate = true;
            }
        }

        if (this.abilityWaveAge >= 0) {
            this.abilityWaveAge += dt;
            const duration = 1.85;
            const t = this.abilityWaveAge / duration;
            if (t >= 1) {
                this.abilityWaveAge = -1;
                this.abilityWaveMat.opacity = 0;
                this.abilityWaveMesh.scale.setScalar(0.001);
            } else {
                const ease = 1 - Math.pow(1 - t, 2.4);
                const maxRadius = this.abilityWaveDeep ? 31.0 : 24.0;
                this.abilityWaveMesh.scale.setScalar(0.25 + ease * maxRadius);
                this.abilityWaveMesh.position.y = THREE.MathUtils.lerp(
                    this.abilityWaveStartY,
                    Math.max(this.abilityWaveDeep ? -0.45 : 0.55, this.abilityWaveStartY - 1.6),
                    ease,
                );
                const peakAlpha = this.abilityWaveDeep ? 0.46 : 0.36;
                this.abilityWaveMat.opacity = Math.sin(t * Math.PI) * peakAlpha * (1 - t * 0.35);
            }
        }

        if (this.showerAge >= 0) {
            this.showerAge += dt;
            const duration = 1.75;
            const dst = playerPos ?? this.showerTarget;
            if (this.showerAge >= duration) {
                this.showerAge = -1;
                this.showerMat.opacity = 0;
                this.showerInst.count = 0;
            } else {
                const masterOpacity = Math.sin(Math.min(1, this.showerAge / duration) * Math.PI) * 0.92;
                this.showerMat.opacity = masterOpacity;
                const activeCount = this.quality === 'low' ? SHOWER_MOTE_COUNT >> 1 : SHOWER_MOTE_COUNT;
                this.showerInst.count = activeCount;
                for (let i = 0; i < activeCount; i++) {
                    const seedIdx = this.quality === 'low' ? i * 2 + (i & 1) : i;
                    const seed = this.showerSeeds[seedIdx]!;
                    const localT = (this.showerAge - seed.delay) / 1.25;
                    if (localT <= 0 || localT >= 1) {
                        this.dummy.scale.setScalar(0);
                        this.dummy.updateMatrix();
                        this.showerInst.setMatrixAt(i, this.dummy.matrix);
                        continue;
                    }
                    const ease = easeInOutCubic(localT);
                    const ang = seed.angle + elapsedTime * seed.speed + localT * 2.2;
                    const rad = seed.radius * (0.35 + 0.65 * ease);
                    const tx = dst.x + Math.cos(ang) * rad;
                    const tz = dst.z + Math.sin(ang) * rad;
                    const ty = dst.y + 0.15 + (1 - ease) * 0.95;
                    this.dummy.position.set(
                        THREE.MathUtils.lerp(this.showerOrigin.x, tx, ease),
                        THREE.MathUtils.lerp(this.showerOrigin.y, ty, ease) + Math.sin(localT * Math.PI) * 0.42,
                        THREE.MathUtils.lerp(this.showerOrigin.z, tz, ease),
                    );
                    this.dummy.rotation.set(ang, ang * 1.4, 0);
                    this.dummy.scale.setScalar(Math.max(0.0001, Math.sin(localT * Math.PI) * 1.15) * 0.052);
                    this.dummy.updateMatrix();
                    this.showerInst.setMatrixAt(i, this.dummy.matrix);
                }
                this.showerInst.instanceMatrix.needsUpdate = true;
            }
        }

        if (this.glideAge >= 0) {
            this.glideAge += dt;
            const duration = 1.25;
            const t = this.glideAge / duration;
            if (playerPos) this.glideGroup.position.set(playerPos.x, playerPos.y, playerPos.z);
            if (t >= 1) {
                this.glideAge = -1;
                this.glideRingMat.opacity = 0;
                this.glideRing.scale.setScalar(0.001);
                this.glideMoteMat.opacity = 0;
                this.glideMotes.count = 0;
            } else {
                const ease = 1 - Math.pow(1 - t, 2.2);
                this.glideRing.position.y = 0.08 + ease * 1.45;
                this.glideRing.scale.setScalar(0.55 + ease * 2.6);
                this.glideRingMat.opacity = Math.sin(t * Math.PI) * 0.72;
                this.glideMoteMat.opacity = Math.sin(t * Math.PI) * 0.9;
                const activeCount = this.quality === 'low' ? GLIDE_MOTE_COUNT >> 1 : GLIDE_MOTE_COUNT;
                this.glideMotes.count = activeCount;
                const moteScale = Math.max(0.0001, Math.sin(t * Math.PI) * 1.1) * 0.048;
                for (let i = 0; i < activeCount; i++) {
                    const seedIdx = this.quality === 'low' ? i * 2 : i;
                    const seed = this.glideSeeds[seedIdx]!;
                    const ang = seed.angle + t * seed.speed * 1.6;
                    const r = seed.radius + ease * 0.85;
                    const y = 0.1 + ease * (1.8 + (seedIdx % 3) * 0.35);
                    this.dummy.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
                    this.dummy.rotation.set(ang, t * 4, seedIdx);
                    this.dummy.scale.setScalar(moteScale);
                    this.dummy.updateMatrix();
                    this.glideMotes.setMatrixAt(i, this.dummy.matrix);
                }
                this.glideMotes.instanceMatrix.needsUpdate = true;
            }
        }

        if (this.offeringAge >= 0) {
            this.offeringAge += dt;
            if (!this.offeringTempMoon && this.isCurrentlyVisible()) {
                this.offeringTarget.copy(this.group.position);
            } else if (this.offeringTempMoon && playerPos) {
                this.offeringTarget.set(
                    playerPos.x,
                    playerPos.y + 2.35 + Math.sin(elapsedTime * 2.2) * 0.1,
                    playerPos.z,
                );
                this.group.position.lerp(this.offeringTarget, Math.min(1, dt * 6));
                this.animateCore(elapsedTime);
                this.syncLightPosition();
            }

            const duration = this.offeringKind === 'sunmotes' ? 1.45 : 1.35;
            if (this.offeringAge >= duration) {
                this.offeringAge = -1;
                this.offeringSunOrbs.count = 0;
                this.offeringSunMotes.count = 0;
                this.offeringSunOrbMat.opacity = 0;
                this.offeringSunMoteMat.opacity = 0;
                this.offeringSunRingMat.opacity = 0;
                this.offeringSunRing.scale.setScalar(0.0001);
                this.offeringStarCoreMat.opacity = 0;
                this.offeringStarCore.scale.setScalar(0.0001);
                this.offeringStarMotes.count = 0;
                this.offeringStarMoteMat.opacity = 0;
                this.offeringStarRingMat.opacity = 0;
                this.offeringStarRingOuter.scale.setScalar(0.0001);
                this.offeringStarRingInner.scale.setScalar(0.0001);
                if (this.offeringTempMoon && !this.companionEnabled && this.mode === 'hidden') {
                    this.group.visible = false;
                    this.headSparkleInst.count = 0;
                    this.trailInst.count = 0;
                    this.setLightIntensity(0);
                }
                this.offeringTempMoon = false;
            } else if (this.offeringKind === 'sunmotes') {
                // Sunmotes sacrifice: 3 golden diamond orbs spiral up into the Moon + warm solar bloom
                const impactTime = 0.88;
                const activeMotes = this.quality === 'low' ? OFFERING_MOTE_COUNT >> 1 : OFFERING_MOTE_COUNT;
                this.offeringSunOrbMat.opacity = 0.96;
                this.offeringSunOrbs.count = SUNMOTE_ORB_COUNT;
                for (let i = 0; i < SUNMOTE_ORB_COUNT; i++) {
                    const startAt = i * 0.12;
                    const flightT = (this.offeringAge - startAt) / 0.64;
                    if (flightT <= 0 || flightT >= 1) {
                        this.dummy.scale.setScalar(0);
                        this.dummy.updateMatrix();
                        this.offeringSunOrbs.setMatrixAt(i, this.dummy.matrix);
                        continue;
                    }
                    const ease = easeInOutCubic(flightT);
                    const helixAngle = i * ((Math.PI * 2) / SUNMOTE_ORB_COUNT) + flightT * Math.PI * 2.6;
                    const helixRad = Math.sin(flightT * Math.PI) * 0.68;
                    this.dummy.position.set(
                        THREE.MathUtils.lerp(this.offeringOrigin.x, this.offeringTarget.x, ease) +
                            Math.cos(helixAngle) * helixRad,
                        THREE.MathUtils.lerp(this.offeringOrigin.y, this.offeringTarget.y, ease) +
                            Math.sin(flightT * Math.PI) * 0.32,
                        THREE.MathUtils.lerp(this.offeringOrigin.z, this.offeringTarget.z, ease) +
                            Math.sin(helixAngle) * helixRad,
                    );
                    this.dummy.rotation.set(flightT * 5.2, helixAngle, flightT * 3.1);
                    const s = Math.max(0.0001, Math.sin(flightT * Math.PI) * 1.15);
                    this.dummy.scale.set(s * 0.85, s * 1.25, s * 0.85);
                    this.dummy.updateMatrix();
                    this.offeringSunOrbs.setMatrixAt(i, this.dummy.matrix);
                }
                this.offeringSunOrbs.instanceMatrix.needsUpdate = true;

                const burstT = (this.offeringAge - impactTime) / (duration - impactTime);
                if (burstT >= 0) {
                    if (!this.offeringImpactFired) {
                        this.offeringImpactFired = true;
                        this.setLightIntensity(3.6);
                    }
                    const bEase = 1 - Math.pow(1 - Math.min(1, burstT), 2.2);
                    this.offeringSunRing.position.copy(this.offeringTarget);
                    this.offeringSunRing.scale.setScalar(0.35 + bEase * 2.6);
                    this.offeringSunRingMat.opacity = Math.sin(Math.min(1, burstT) * Math.PI) * 0.82;
                    this.offeringSunMoteMat.opacity = (1 - Math.min(1, burstT)) * 0.92;
                    this.offeringSunMotes.count = activeMotes;
                    for (let i = 0; i < activeMotes; i++) {
                        const seed = this.offeringSeeds[i]!;
                        const ang = seed.angle + burstT * seed.speed;
                        const rad = 0.15 + bEase * (0.65 + seed.radius);
                        const lift = Math.sin(burstT * Math.PI) * 0.45 * (i % 2 === 0 ? 1 : -0.6);
                        this.dummy.position.set(
                            this.offeringTarget.x + Math.cos(ang) * rad,
                            this.offeringTarget.y + lift,
                            this.offeringTarget.z + Math.sin(ang) * rad,
                        );
                        this.dummy.rotation.set(ang, ang * 1.4, 0);
                        this.dummy.scale.setScalar(Math.max(0.0001, (1 - burstT) * 0.055));
                        this.dummy.updateMatrix();
                        this.offeringSunMotes.setMatrixAt(i, this.dummy.matrix);
                    }
                    this.offeringSunMotes.instanceMatrix.needsUpdate = true;
                } else {
                    // Golden ember trail following the 3 orbs
                    this.offeringSunRingMat.opacity = 0;
                    this.offeringSunRing.scale.setScalar(0.0001);
                    this.offeringSunMoteMat.opacity = 0.85;
                    this.offeringSunMotes.count = activeMotes;
                    for (let i = 0; i < activeMotes; i++) {
                        const seed = this.offeringSeeds[i]!;
                        const orbStart = seed.orbIdx * 0.12;
                        const lag = 0.04 + (i / activeMotes) * 0.16;
                        const trailT = (this.offeringAge - orbStart - lag) / 0.64;
                        if (trailT <= 0 || trailT >= 1) {
                            this.dummy.scale.setScalar(0);
                            this.dummy.updateMatrix();
                            this.offeringSunMotes.setMatrixAt(i, this.dummy.matrix);
                            continue;
                        }
                        const ease = easeInOutCubic(trailT);
                        const helixAngle =
                            seed.orbIdx * ((Math.PI * 2) / SUNMOTE_ORB_COUNT) + trailT * Math.PI * 2.6;
                        const helixRad = Math.sin(trailT * Math.PI) * 0.68;
                        this.dummy.position.set(
                            THREE.MathUtils.lerp(this.offeringOrigin.x, this.offeringTarget.x, ease) +
                                Math.cos(helixAngle) * helixRad +
                                Math.cos(seed.angle) * 0.08,
                            THREE.MathUtils.lerp(this.offeringOrigin.y, this.offeringTarget.y, ease) +
                                Math.sin(trailT * Math.PI) * 0.32,
                            THREE.MathUtils.lerp(this.offeringOrigin.z, this.offeringTarget.z, ease) +
                                Math.sin(helixAngle) * helixRad +
                                Math.sin(seed.angle) * 0.08,
                        );
                        this.dummy.rotation.set(trailT * 4, seed.angle, 0);
                        this.dummy.scale.setScalar(Math.max(0.0001, Math.sin(trailT * Math.PI) * 0.042));
                        this.dummy.updateMatrix();
                        this.offeringSunMotes.setMatrixAt(i, this.dummy.matrix);
                    }
                    this.offeringSunMotes.instanceMatrix.needsUpdate = true;
                }

                if (this.offeringTempMoon) {
                    const appear = Math.min(1, this.offeringAge / 0.24);
                    const fade = Math.max(0, 1 - Math.max(0, (this.offeringAge - (duration - 0.3)) / 0.3));
                    const pulse = burstT >= 0 ? 1 + Math.exp(-burstT * 4.5) * 0.24 : 1;
                    this.group.scale.setScalar(Math.max(0.001, 0.82 * appear * fade * pulse));
                    this.setLightIntensity(2.2 * appear * fade * pulse);
                }
            } else {
                // Starlight sacrifice: single 8-point prism rises, snaps into the Moon, bursts twin celestial rings
                const hoverEnd = 0.28;
                const impactTime = 0.66;
                const activeMotes = this.quality === 'low' ? OFFERING_MOTE_COUNT >> 1 : OFFERING_MOTE_COUNT;

                if (this.offeringAge < impactTime) {
                    this.offeringStarCoreMat.opacity = 0.98;
                    if (this.offeringAge < hoverEnd) {
                        const ht = easeInOutCubic(this.offeringAge / hoverEnd);
                        this.offeringStarCore.position.set(
                            this.offeringOrigin.x,
                            this.offeringOrigin.y + 0.1 + ht * 0.55,
                            this.offeringOrigin.z,
                        );
                        this.offeringStarCore.scale.setScalar(0.35 + ht * 0.85);
                    } else {
                        const st = (this.offeringAge - hoverEnd) / (impactTime - hoverEnd);
                        const accel = st * st * (2 - st);
                        const startY = this.offeringOrigin.y + 0.65;
                        this.offeringStarCore.position.set(
                            THREE.MathUtils.lerp(this.offeringOrigin.x, this.offeringTarget.x, accel),
                            THREE.MathUtils.lerp(startY, this.offeringTarget.y, accel),
                            THREE.MathUtils.lerp(this.offeringOrigin.z, this.offeringTarget.z, accel),
                        );
                        const stretch = 1 + Math.sin(st * Math.PI) * 0.45;
                        this.offeringStarCore.scale.set(1.15, 1.15 * stretch, 1.15);
                    }
                    this.offeringStarCore.rotation.set(
                        this.offeringAge * 4.5,
                        this.offeringAge * 9.5,
                        this.offeringAge * 2.4,
                    );

                    // Comet wake shards trailing the starlight crystal
                    this.offeringStarMoteMat.opacity = 0.88;
                    this.offeringStarMotes.count = activeMotes;
                    const wakeStart = this.offeringOrigin.y + 0.65;
                    for (let i = 0; i < activeMotes; i++) {
                        const seed = this.offeringSeeds[i]!;
                        const frac = i / activeMotes;
                        if (this.offeringAge < hoverEnd) {
                            const ht = this.offeringAge / hoverEnd;
                            const ang = seed.angle + this.offeringAge * 4.2;
                            const rad = (1 - ht * 0.55) * (0.28 + seed.radius * 0.55);
                            this.dummy.position.set(
                                this.offeringStarCore.position.x + Math.cos(ang) * rad,
                                this.offeringStarCore.position.y + (frac - 0.5) * 0.26,
                                this.offeringStarCore.position.z + Math.sin(ang) * rad,
                            );
                            this.dummy.scale.setScalar(Math.max(0.0001, ht * 0.036));
                        } else {
                            const st = (this.offeringAge - hoverEnd) / (impactTime - hoverEnd);
                            const trail = Math.max(0, st - frac * 0.32);
                            const accel = trail * trail * (2 - trail);
                            const jitter = (1 - trail) * 0.14;
                            this.dummy.position.set(
                                THREE.MathUtils.lerp(this.offeringOrigin.x, this.offeringTarget.x, accel) +
                                    Math.cos(seed.angle) * jitter,
                                THREE.MathUtils.lerp(wakeStart, this.offeringTarget.y, accel) +
                                    Math.sin(seed.angle * 2) * jitter,
                                THREE.MathUtils.lerp(this.offeringOrigin.z, this.offeringTarget.z, accel) +
                                    Math.sin(seed.angle) * jitter,
                            );
                            this.dummy.scale.setScalar(Math.max(0.0001, (1 - frac * 0.65) * 0.044));
                        }
                        this.dummy.rotation.set(this.offeringAge * 6, seed.angle, 0);
                        this.dummy.updateMatrix();
                        this.offeringStarMotes.setMatrixAt(i, this.dummy.matrix);
                    }
                    this.offeringStarMotes.instanceMatrix.needsUpdate = true;
                    this.offeringStarRingMat.opacity = 0;
                    this.offeringStarRingOuter.scale.setScalar(0.0001);
                    this.offeringStarRingInner.scale.setScalar(0.0001);
                } else {
                    // Celestial impact: twin tilted prism rings + radial starlight starburst
                    if (!this.offeringImpactFired) {
                        this.offeringImpactFired = true;
                        this.setLightIntensity(4.0);
                    }
                    this.offeringStarCoreMat.opacity = 0;
                    this.offeringStarCore.scale.setScalar(0.0001);

                    const burstT = Math.min(1, (this.offeringAge - impactTime) / (duration - impactTime));
                    const bEase = 1 - Math.pow(1 - burstT, 2.5);
                    this.offeringStarRingMat.opacity = Math.sin(burstT * Math.PI) * 0.88;
                    this.offeringStarRingOuter.position.copy(this.offeringTarget);
                    this.offeringStarRingOuter.rotation.set(
                        Math.PI * 0.36 + burstT * 0.5,
                        burstT * 1.4,
                        0.3,
                    );
                    this.offeringStarRingOuter.scale.setScalar(0.4 + bEase * 3.1);

                    this.offeringStarRingInner.position.copy(this.offeringTarget);
                    this.offeringStarRingInner.rotation.set(
                        -Math.PI * 0.32 - burstT * 0.4,
                        -burstT * 1.8,
                        -0.45,
                    );
                    this.offeringStarRingInner.scale.setScalar(0.3 + bEase * 2.15);

                    this.offeringStarMoteMat.opacity = (1 - burstT) * 0.95;
                    this.offeringStarMotes.count = activeMotes;
                    for (let i = 0; i < activeMotes; i++) {
                        const seed = this.offeringSeeds[i]!;
                        const elev = ((i % 5) - 2) * 0.34;
                        const dist = 0.12 + bEase * (0.85 + seed.radius * 0.9);
                        this.dummy.position.set(
                            this.offeringTarget.x + Math.cos(seed.angle) * Math.cos(elev) * dist,
                            this.offeringTarget.y + Math.sin(elev) * dist,
                            this.offeringTarget.z + Math.sin(seed.angle) * Math.cos(elev) * dist,
                        );
                        this.dummy.rotation.set(seed.angle, burstT * 5, elev);
                        this.dummy.scale.setScalar(Math.max(0.0001, (1 - burstT) * 0.056));
                        this.dummy.updateMatrix();
                        this.offeringStarMotes.setMatrixAt(i, this.dummy.matrix);
                    }
                    this.offeringStarMotes.instanceMatrix.needsUpdate = true;
                }

                if (this.offeringTempMoon) {
                    const appear = Math.min(1, this.offeringAge / 0.22);
                    const fade = Math.max(0, 1 - Math.max(0, (this.offeringAge - (duration - 0.3)) / 0.3));
                    const postImpact = Math.max(0, this.offeringAge - impactTime);
                    const pulse = this.offeringImpactFired ? 1 + Math.exp(-postImpact * 5.0) * 0.3 : 1;
                    this.group.scale.setScalar(Math.max(0.001, 0.84 * appear * fade * pulse));
                    this.setLightIntensity(2.3 * appear * fade * pulse);
                }
            }
        }
    }

    public update(dt: number, elapsedTime = this.elapsed + dt, playerPos?: THREE.Vector3): void {
        const hasVfx = this.hasActiveVfx();
        if (!this.active && this.mode === 'hidden' && this.vanishTimer < 0 && !hasVfx) {
            return;
        }

        this.elapsed += dt;
        const t = elapsedTime;
        if (hasVfx) {
            this.updateAbilityEffects(dt, t, playerPos);
        }

        if (this.vanishTimer >= 0) {
            this.vanishTimer -= dt;
            const k = Math.max(0, this.vanishTimer / 0.45);
            this.group.scale.setScalar(Math.max(0.001, this.vanishBaseScale * k));
            this.setLightIntensity(1.9 * k);
            this.syncLightPosition();
            if (this.vanishTimer <= 0) {
                this.vanishTimer = -1;
                this.mode = 'hidden';
                this.active = false;
                this.group.visible = false;
                this.headSparkleInst.count = 0;
                this.trailInst.count = 0;
                this.setLightIntensity(0);
            }
            return;
        }

        if (this.mode === 'ability') {
            this.abilityCastTimer += dt;
            this.animateCore(t);

            if (this.abilityCastTimer < 0.35) {
                const ease = easeInOutCubic(this.abilityCastTimer / 0.35);
                this.group.scale.setScalar(THREE.MathUtils.lerp(0.001, 0.92, ease));
                this.group.position.y = this.abilityCastOrigin.y - 0.25 + ease * 0.25;
                this.setLightIntensity(2.4 * ease);
            } else {
                if (!this.abilityWaveFired) {
                    this.abilityWaveFired = true;
                    this.abilityWaveAge = 0;
                    this.abilityWaveStartY = this.group.position.y;
                    this.abilityWaveMesh.position.copy(this.group.position);
                    this.abilityWaveMesh.scale.setScalar(0.25);
                    this.abilityWaveMat.opacity = 0;
                }
                const ringT = this.abilityCastTimer - 0.35;
                const swing = Math.sin(ringT * 14) * Math.exp(-ringT * 2.5) * 0.55;
                this.vessel.rotation.z = swing;
                this.vessel.rotation.x = swing * 0.45;
                this.setLightIntensity(2.4 + Math.exp(-ringT * 3.0) * 2.4);
                this.group.scale.setScalar(0.92 + Math.exp(-ringT * 4.0) * 0.16);

                if (this.abilityCastTimer >= 1.65) {
                    if (this.companionEnabled) {
                        this.abilityCastTimer = -1;
                        this.vessel.rotation.set(0, 0, 0);
                        this.mode = 'companion';
                        this.applyFullOpacity();
                    } else {
                        const fade = Math.min(1, (this.abilityCastTimer - 1.65) / 0.5);
                        this.group.scale.setScalar(THREE.MathUtils.lerp(0.92, 0.001, fade));
                        this.setLightIntensity(2.4 * (1 - fade));
                        if (this.abilityCastTimer >= 2.15) {
                            this.cancel();
                        }
                    }
                }
            }

            this.syncLightPosition();
            return;
        }

        if (this.mode === 'cinematic') {
            this.animateCore(t);
            return;
        }

        if (this.mode === 'companion') {
            this.updateCompanion(dt, t, playerPos);
            this.syncLightPosition();
            return;
        }

        if (!this.active) return;

        const travel = Math.min(1, this.elapsed / (ACTIVE_DURATION * 0.72));
        const eased = easeInOutCubic(travel);

        const inv = 1 - eased;
        const x = inv * inv * this.start.x + 2 * inv * eased * this.control.x + eased * eased * this.end.x;
        const y = inv * inv * this.start.y + 2 * inv * eased * this.control.y + eased * eased * this.end.y;
        const z = inv * inv * this.start.z + 2 * inv * eased * this.control.z + eased * eased * this.end.z;

        const bob = Math.sin(this.elapsed * 2.8) * 0.12;
        this.currentPos.set(x, y + bob, z);
        this.group.position.copy(this.currentPos);
        this.syncLightPosition();

        // Curve tangent vector for directional orienting
        const dtTravel = Math.min(0.999, eased);
        const tInv = 1 - dtTravel;
        this.tangent.set(
            2 * tInv * (this.control.x - this.start.x) + 2 * dtTravel * (this.end.x - this.control.x),
            2 * tInv * (this.control.y - this.start.y) + 2 * dtTravel * (this.end.y - this.control.y),
            2 * tInv * (this.control.z - this.start.z) + 2 * dtTravel * (this.end.z - this.control.z),
        ).normalize();

        if (this.tangent.lengthSq() > 0.001) {
            this.scratch.copy(this.currentPos).add(this.tangent);
            this.vessel.lookAt(this.scratch);
        }

        this.animateCore(this.elapsed);

        // Scale in & fade out transitions
        const fadeT = THREE.MathUtils.clamp(
            (this.elapsed - FADE_START) / (ACTIVE_DURATION - FADE_START),
            0,
            1,
        );
        const opacity = 1 - fadeT;
        const scaleIn = this.skipGuideScaleIn ? 1 : THREE.MathUtils.clamp(this.elapsed / 0.4, 0, 1);
        const pulse = 1 + Math.sin(this.elapsed * 3.4) * 0.08;
        this.group.scale.setScalar(
            THREE.MathUtils.lerp(0.001, 1, easeInOutCubic(scaleIn)) * (0.85 + 0.15 * opacity) * pulse,
        );

        this.setLightIntensity((2.8 + Math.sin(this.elapsed * 4.2) * 0.35) * opacity);
        this.applyOpacity(opacity);

        // Trailing wake motes
        const activeTrailCount = this.getActiveTrailCount();
        this.trailInst.count = activeTrailCount;
        for (let i = 0; i < activeTrailCount; i++) {
            const lag = (i + 1) * 0.024;
            const trailTravel = easeInOutCubic(Math.max(0, travel - lag));
            const trailInv = 1 - trailTravel;

            const tx = trailInv * trailInv * this.start.x + 2 * trailInv * trailTravel * this.control.x + trailTravel * trailTravel * this.end.x;
            const ty = trailInv * trailInv * this.start.y + 2 * trailInv * trailTravel * this.control.y + trailTravel * trailTravel * this.end.y;
            const tz = trailInv * trailInv * this.start.z + 2 * trailInv * trailTravel * this.control.z + trailTravel * trailTravel * this.end.z;

            // Spiral dispersion away from center path
            const spiralAngle = this.elapsed * 3.2 + i * 0.75;
            const spiralRadius = 0.08 + (i / TRAIL_MOTE_COUNT) * 0.14;
            const ox = Math.cos(spiralAngle) * spiralRadius;
            const oz = Math.sin(spiralAngle) * spiralRadius;

            const baseScale = 0.05 * (1 - (i / TRAIL_MOTE_COUNT) * 0.55);
            const moteScale = (1 - (i / TRAIL_MOTE_COUNT) * 0.6) * (0.8 + 0.3 * Math.sin(this.elapsed * 4 + i));

            this.dummy.position.set(tx - x + ox, ty - y + Math.sin(this.elapsed * 2.5 + i) * 0.06, tz - z + oz);
            this.dummy.rotation.set(spiralAngle, spiralAngle * 1.3, 0);
            this.dummy.scale.setScalar(baseScale * Math.max(0.01, moteScale));
            this.dummy.updateMatrix();
            this.trailInst.setMatrixAt(i, this.dummy.matrix);
        }
        this.trailInst.instanceMatrix.needsUpdate = true;

        if (this.elapsed >= ACTIVE_DURATION) {
            if (this.companionEnabled) {
                this.active = false;
                this.mode = 'companion';
                this.vanishTimer = -1;
                this.applyFullOpacity();
            } else {
                this.cancel();
            }
        }
    }

    public dispose(): void {
        this.cancel();
        this.group.removeFromParent();
        this.abilityWaveMesh.removeFromParent();
        this.showerGroup.removeFromParent();
        this.emergeGroup.removeFromParent();
        this.glideGroup.removeFromParent();
        this.offeringGroup.removeFromParent();
        for (const inst of this.instancedMeshes) {
            inst.count = 0;
            inst.dispose();
        }
        for (const geometry of this.geometries) geometry.dispose();
        for (const material of this.materials) material.dispose();
        for (const material of this.abilityMaterials) material.dispose();
        this.glowTexture.dispose();
    }
}