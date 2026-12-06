import * as THREE from 'three';
import { applyFogLightClearing } from './MistField';
import { mergeGeometryParts, type MergePartSpec } from './mergeParts';

export type PaperBoatVariant = 'Parchment' | 'Starlight' | 'Blush';

export interface PaperBoatOptions {
    readonly variant?: PaperBoatVariant;
    readonly special?: boolean;
}

const MOTE_COUNT = 8;

const VARIANT_PALETTES: Record<
    PaperBoatVariant,
    { hullBot: number; hullTop: number; sailBot: number; sailTop: number; seal: number; glow: number }
> = {
    Parchment: {
        hullBot: 0xd9cdb8,
        hullTop: 0xfff8ea,
        sailBot: 0xf4ead4,
        sailTop: 0xffffff,
        seal: 0xe6b85c,
        glow: 0xffe5a8,
    },
    Starlight: {
        hullBot: 0xb7cde6,
        hullTop: 0xf0f7ff,
        sailBot: 0xd8ebff,
        sailTop: 0xffffff,
        seal: 0x72b6ff,
        glow: 0x9bd4ff,
    },
    Blush: {
        hullBot: 0xdfc2c4,
        hullTop: 0xfff2f0,
        sailBot: 0xf8dede,
        sailTop: 0xffffff,
        seal: 0xe58a8a,
        glow: 0xffc6c6,
    },
};

function paintVerticalGradient(
    raw: THREE.BufferGeometry,
    bottomHex: number,
    topHex: number,
): THREE.BufferGeometry {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    raw.dispose();
    if (g.hasAttribute('uv')) g.deleteAttribute('uv');
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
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

/**
 * Builds an origami hull wedge prism tapered toward bow (+Z) and stern (-Z).
 */
function createOrigamiHullGeometry(): THREE.BufferGeometry {
    // 6-vertex tapered hull: keel line along Z, flared port/starboard gunwales, pointed bow & stern
    const positions = new Float32Array([
        // Port outer flank (2 triangles)
        -0.16, 0.14, 0.12,   0.0, 0.02, 0.34,    0.0, 0.0, 0.16,
        -0.16, 0.14, 0.12,   0.0, 0.0, 0.16,     0.0, 0.0, -0.16,
        -0.16, 0.14, 0.12,   0.0, 0.0, -0.16,   -0.16, 0.14, -0.12,
        -0.16, 0.14, -0.12,  0.0, 0.0, -0.16,    0.0, 0.02, -0.34,
        // Starboard outer flank
        0.16, 0.14, 0.12,    0.0, 0.0, 0.16,     0.0, 0.02, 0.34,
        0.16, 0.14, 0.12,    0.0, 0.0, -0.16,    0.0, 0.0, 0.16,
        0.16, 0.14, 0.12,    0.16, 0.14, -0.12,  0.0, 0.0, -0.16,
        0.16, 0.14, -0.12,   0.0, 0.02, -0.34,   0.0, 0.0, -0.16,
        // Bow upper prow
        -0.16, 0.14, 0.12,   0.0, 0.18, 0.38,    0.0, 0.02, 0.34,
        0.16, 0.14, 0.12,    0.0, 0.02, 0.34,    0.0, 0.18, 0.38,
        // Stern upper prow
        -0.16, 0.14, -0.12,  0.0, 0.02, -0.34,   0.0, 0.18, -0.38,
        0.16, 0.14, -0.12,   0.0, 0.18, -0.38,   0.0, 0.02, -0.34,
        // Top rim / deck closing triangles
        -0.16, 0.14, 0.12,   0.0, 0.09, 0.14,    0.0, 0.18, 0.38,
        0.16, 0.14, 0.12,    0.0, 0.18, 0.38,    0.0, 0.09, 0.14,
        -0.16, 0.14, -0.12,  0.0, 0.18, -0.38,   0.0, 0.09, -0.14,
        0.16, 0.14, -0.12,   0.0, 0.09, -0.14,   0.0, 0.18, -0.38,
        // Inner trough floor
        -0.16, 0.14, 0.12,  -0.16, 0.14, -0.12,  0.0, 0.07, 0.0,
        0.16, 0.14, 0.12,    0.0, 0.07, 0.0,     0.16, 0.14, -0.12,
    ]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.computeVertexNormals();
    return g;
}

/**
 * Builds the central triangular origami sail / cabin peak.
 */
function createOrigamiSailGeometry(): THREE.BufferGeometry {
    const positions = new Float32Array([
        // Port face
        0.0, 0.42, 0.0,    -0.085, 0.12, 0.0,     0.0, 0.10, 0.19,
        0.0, 0.42, 0.0,     0.0, 0.10, -0.19,    -0.085, 0.12, 0.0,
        // Starboard face
        0.0, 0.42, 0.0,     0.0, 0.10, 0.19,      0.085, 0.12, 0.0,
        0.0, 0.42, 0.0,     0.085, 0.12, 0.0,     0.0, 0.10, -0.19,
    ]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.computeVertexNormals();
    return g;
}

export class PaperBoat {
    public readonly group = new THREE.Group();
    private readonly boatRoot = new THREE.Group();

    private readonly geos: THREE.BufferGeometry[] = [];
    private readonly mats: THREE.Material[] = [];

    private readonly auraMat: THREE.MeshBasicMaterial;
    private readonly rippleRing: THREE.Mesh;
    private readonly rippleMat: THREE.MeshBasicMaterial;
    private readonly motes: THREE.InstancedMesh;
    private readonly moteMat: THREE.MeshBasicMaterial;
    private readonly moteAngle = new Float32Array(MOTE_COUNT);
    private readonly moteHeight = new Float32Array(MOTE_COUNT);
    private readonly moteSpeed = new Float32Array(MOTE_COUNT);
    private readonly dummy = new THREE.Object3D();

    private readonly phase: number;
    private readonly isSpecial: boolean;
    private placeAnimT = 1; // 1 = settled, < 1 = playing drop-in animation

    constructor(options: PaperBoatOptions = {}) {
        const variant: PaperBoatVariant = options.variant ?? 'Parchment';
        const pal = VARIANT_PALETTES[variant] ?? VARIANT_PALETTES.Parchment;
        this.isSpecial = Boolean(options.special);
        this.phase = Math.random() * Math.PI * 2;

        this.group.add(this.boatRoot);

        // Merged paper hull + sail + tiny folded note seal
        const hullGeo = paintVerticalGradient(createOrigamiHullGeometry(), pal.hullBot, pal.hullTop);
        const sailGeo = paintVerticalGradient(createOrigamiSailGeometry(), pal.sailBot, pal.sailTop);
        const sealRaw = new THREE.OctahedronGeometry(0.036, 0);
        const sealGeo = paintVerticalGradient(sealRaw, pal.seal, pal.glow);

        const sealMatFront = new THREE.Matrix4().compose(
            new THREE.Vector3(0, 0.24, 0.075),
            new THREE.Quaternion(),
            new THREE.Vector3(0.85, 1.0, 0.55),
        );
        const sealMatBack = new THREE.Matrix4().compose(
            new THREE.Vector3(0, 0.24, -0.075),
            new THREE.Quaternion(),
            new THREE.Vector3(0.85, 1.0, 0.55),
        );
        const parts: MergePartSpec[] = [
            { geo: hullGeo },
            { geo: sailGeo },
            { geo: sealGeo, matrix: sealMatFront, disposeSource: false },
            { geo: sealGeo, matrix: sealMatBack },
        ];
        const mergedGeo = mergeGeometryParts(parts);
        this.geos.push(mergedGeo);

        const paperMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.72,
            metalness: 0.04,
            emissive: new THREE.Color(pal.glow),
            emissiveIntensity: this.isSpecial ? 0.26 : 0.14,
            side: THREE.DoubleSide,
        });
        applyFogLightClearing(paperMat, 0.65);
        this.mats.push(paperMat);

        const boatMesh = new THREE.Mesh(mergedGeo, paperMat);
        boatMesh.castShadow = true;
        boatMesh.receiveShadow = true;
        this.boatRoot.add(boatMesh);

        // Soft glowing water halo beneath boat (always visible=true; intensity via opacity)
        const auraGeo = new THREE.RingGeometry(0.16, 0.42, 24);
        auraGeo.rotateX(-Math.PI / 2);
        this.geos.push(auraGeo);
        this.auraMat = new THREE.MeshBasicMaterial({
            color: pal.glow,
            transparent: true,
            opacity: this.isSpecial ? 0.32 : 0.18,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
        });
        this.mats.push(this.auraMat);
        const auraMesh = new THREE.Mesh(auraGeo, this.auraMat);
        auraMesh.position.y = 0.025;
        this.group.add(auraMesh);

        // Pre-allocated expanding placement ripple ring (dormant at opacity 0)
        const rippleGeo = new THREE.RingGeometry(0.28, 0.36, 28);
        rippleGeo.rotateX(-Math.PI / 2);
        this.geos.push(rippleGeo);
        this.rippleMat = new THREE.MeshBasicMaterial({
            color: pal.glow,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
        });
        this.mats.push(this.rippleMat);
        this.rippleRing = new THREE.Mesh(rippleGeo, this.rippleMat);
        this.rippleRing.position.y = 0.03;
        this.group.add(this.rippleRing);

        // Pre-allocated gentle drifting shimmer motes
        const moteGeo = new THREE.OctahedronGeometry(0.018, 0);
        this.geos.push(moteGeo);
        this.moteMat = new THREE.MeshBasicMaterial({
            color: pal.glow,
            transparent: true,
            opacity: this.isSpecial ? 0.72 : 0.42,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.mats.push(this.moteMat);
        this.motes = new THREE.InstancedMesh(moteGeo, this.moteMat, MOTE_COUNT);
        this.motes.frustumCulled = false;
        for (let i = 0; i < MOTE_COUNT; i++) {
            this.moteAngle[i] = (i / MOTE_COUNT) * Math.PI * 2 + Math.random() * 0.4;
            this.moteHeight[i] = Math.random();
            this.moteSpeed[i] = 0.26 + Math.random() * 0.22;
        }
        this.group.add(this.motes);
    }

    /** Triggers the drop-in placement animation + expanding water ripple. */
    public playPlaceAnimation(): void {
        this.placeAnimT = 0;
    }

    public update(dt: number, elapsedTime: number, waterY?: number): void {
        const clampedDt = Math.min(0.08, Math.max(0, dt));
        const t = elapsedTime + this.phase;

        // Float on water surface if waterY is supplied and above base y
        if (typeof waterY === 'number') {
            const targetY = Math.max(this.group.userData.baseY ?? waterY, waterY - 0.02);
            this.group.position.y = THREE.MathUtils.lerp(this.group.position.y, targetY, Math.min(1, clampedDt * 5));
        }

        // Gentle bobbing and rocking on water
        let bobY = Math.sin(t * 1.85) * 0.028;
        let scaleXZ = 1;
        let scaleY = 1;

        if (this.placeAnimT < 1) {
            this.placeAnimT = Math.min(1, this.placeAnimT + clampedDt / 1.15);
            const p = this.placeAnimT;
            // Smooth spring-like drop into water
            const drop = Math.pow(1 - p, 2.4) * 0.65;
            const settleBounce = Math.sin(p * Math.PI * 2.5) * Math.exp(-p * 4.2) * 0.09;
            bobY += drop + settleBounce;
            scaleXZ = 1 + Math.sin(p * Math.PI) * 0.14 * (1 - p);
            scaleY = 1 - Math.sin(p * Math.PI) * 0.12 * (1 - p);

            // Expanding water glow ring
            const ringScale = 0.65 + p * 3.1;
            this.rippleRing.scale.set(ringScale, 1, ringScale);
            this.rippleMat.opacity = Math.sin(p * Math.PI) * 0.68;
        } else {
            this.rippleMat.opacity = 0;
        }

        this.boatRoot.position.y = bobY;
        this.boatRoot.rotation.z = Math.sin(t * 1.45) * 0.075;
        this.boatRoot.rotation.x = Math.cos(t * 1.18) * 0.055;
        this.boatRoot.scale.set(scaleXZ, scaleY, scaleXZ);

        // Subtle aura pulse
        const baseAura = this.isSpecial ? 0.30 : 0.16;
        this.auraMat.opacity = baseAura + Math.sin(t * 2.2) * 0.07;

        // Rising shimmer motes
        const burstBoost = this.placeAnimT < 1 ? 1.8 : 1.0;
        for (let i = 0; i < MOTE_COUNT; i++) {
            let h = this.moteHeight[i]! + clampedDt * this.moteSpeed[i]! * burstBoost;
            if (h > 1) h -= 1;
            this.moteHeight[i] = h;
            const ang = this.moteAngle[i]! + t * 0.45;
            const radius = 0.16 + Math.sin(h * Math.PI) * 0.18 * burstBoost;
            const s = Math.sin(h * Math.PI) * (this.isSpecial ? 1.05 : 0.72) * burstBoost;
            this.dummy.position.set(
                Math.cos(ang) * radius,
                0.08 + h * 0.58,
                Math.sin(ang) * radius,
            );
            this.dummy.rotation.set(t * 0.8 + i, t * 1.1, 0);
            this.dummy.scale.setScalar(Math.max(0.001, s));
            this.dummy.updateMatrix();
            this.motes.setMatrixAt(i, this.dummy.matrix);
        }
        this.motes.instanceMatrix.needsUpdate = true;
    }

    public dispose(): void {
        for (const g of this.geos) g.dispose();
        for (const m of this.mats) m.dispose();
    }
}
