import * as THREE from 'three';
import { mergeGeometryParts } from './mergeParts';
import { applyFogLightClearing } from './MistField';

export interface ValleyBasinOptions {
    readonly useOwnLight?: boolean;
}

const DROP_COUNT = 8;

function bakeColored(
    raw: THREE.BufferGeometry,
    botHex: number,
    topHex: number,
    yMin: number,
    yMax: number,
    matrix?: THREE.Matrix4,
): THREE.BufferGeometry {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    raw.dispose();
    if (matrix) g.applyMatrix4(matrix);
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const pos = g.getAttribute('position');
    const colors = new Float32Array(pos.count * 3);
    const cBot = new THREE.Color(botHex);
    const cTop = new THREE.Color(topHex);
    const tmp = new THREE.Color();
    const span = Math.max(0.001, yMax - yMin);
    for (let i = 0; i < pos.count; i++) {
        const t = THREE.MathUtils.clamp((pos.getY(i) - yMin) / span, 0, 1);
        tmp.copy(cBot).lerp(cTop, t);
        colors[i * 3] = tmp.r;
        colors[i * 3 + 1] = tmp.g;
        colors[i * 3 + 2] = tmp.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return g;
}

function mat4(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Matrix4 {
    return new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
        new THREE.Vector3(1, 1, 1),
    );
}

/**
 * Rural mossy carved stone spring basin with a bamboo water spout and gentle moonlit jade pool.
 * Replaces crystalline TidepoolMirror in The Sunken Valley to recharge Moon ability cooldowns.
 */
export class ValleyBasin {
    public readonly group = new THREE.Group();
    private readonly waterMat: THREE.MeshStandardMaterial;
    private readonly rippleMat: THREE.MeshBasicMaterial;
    private readonly rippleMesh: THREE.Mesh;
    private readonly dropInst: THREE.InstancedMesh;
    private readonly dropDummy = new THREE.Object3D();
    private readonly light: THREE.PointLight | null;
    private readonly geos: THREE.BufferGeometry[] = [];
    private readonly mats: THREE.Material[] = [];
    private rechargeFlash = 0;
    private currentIntensity = 1.25;

    constructor(options: ValleyBasinOptions = {}) {
        this.group.name = 'ValleyBasin';

        // 1. Carved mossy river-stone basin + flanking river stones
        const stoneParts: THREE.BufferGeometry[] = [
            bakeColored(
                new THREE.CylinderGeometry(0.68, 0.78, 0.24, 9),
                0x3e4b3c,
                0x677265,
                -0.05,
                0.22,
                mat4(0, 0.08, 0),
            ),
            bakeColored(
                new THREE.CylinderGeometry(0.56, 0.48, 0.56, 9),
                0x465445,
                0x747e72,
                0.18,
                0.76,
                mat4(0, 0.46, 0),
            ),
            // Thick stone rim torus
            bakeColored(
                new THREE.TorusGeometry(0.48, 0.095, 7, 14),
                0x52614f,
                0x818c7d,
                0.64,
                0.84,
                mat4(0, 0.73, 0, Math.PI / 2, 0, 0),
            ),
            // Small mossy side river rocks
            bakeColored(
                new THREE.DodecahedronGeometry(0.24, 0),
                0x3e4b3d,
                0x697466,
                -0.05,
                0.28,
                mat4(-0.62, 0.08, 0.34, 0.2, 0.7, 0),
            ),
            bakeColored(
                new THREE.DodecahedronGeometry(0.18, 0),
                0x425040,
                0x6f7a6c,
                -0.05,
                0.22,
                mat4(0.58, 0.06, 0.42, 0, 1.1, 0.2),
            ),
        ];
        const stoneGeo = mergeGeometryParts(stoneParts);
        const stoneMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.9,
            metalness: 0.03,
        });
        applyFogLightClearing(stoneMat, 0.48);
        const stoneMesh = new THREE.Mesh(stoneGeo, stoneMat);
        stoneMesh.castShadow = true;
        stoneMesh.receiveShadow = true;
        this.group.add(stoneMesh);
        this.geos.push(stoneGeo);
        this.mats.push(stoneMat);

        // 2. Bamboo vertical feed post + angled spout + rattan lashing
        const bambooParts: THREE.BufferGeometry[] = [
            bakeColored(
                new THREE.CylinderGeometry(0.062, 0.072, 1.28, 7),
                0x3f6936,
                0x78a85e,
                -0.04,
                1.24,
                mat4(0, 0.6, -0.58),
            ),
            // Bamboo node rings
            bakeColored(
                new THREE.TorusGeometry(0.068, 0.012, 5, 10),
                0x8db870,
                0xa7cc88,
                0.42,
                0.46,
                mat4(0, 0.44, -0.58, Math.PI / 2, 0, 0),
            ),
            bakeColored(
                new THREE.TorusGeometry(0.064, 0.012, 5, 10),
                0x8db870,
                0xa7cc88,
                0.88,
                0.92,
                mat4(0, 0.9, -0.58, Math.PI / 2, 0, 0),
            ),
            // Angled spout feeding center of basin
            bakeColored(
                new THREE.CylinderGeometry(0.038, 0.048, 0.68, 7),
                0x4d7840,
                0x84b366,
                0.86,
                1.14,
                mat4(0, 1.0, -0.3, Math.PI / 2 + 0.26, 0, 0),
            ),
            // Twin cedar ladle rest sticks across back rim
            bakeColored(
                new THREE.CylinderGeometry(0.018, 0.018, 0.88, 6),
                0x5a4534,
                0x7a604a,
                0.78,
                0.82,
                mat4(0.14, 0.81, -0.22, 0, 0.2, Math.PI / 2),
            ),
        ];
        const bambooGeo = mergeGeometryParts(bambooParts);
        const bambooMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.72,
            metalness: 0.04,
        });
        applyFogLightClearing(bambooMat, 0.48);
        const bambooMesh = new THREE.Mesh(bambooGeo, bambooMat);
        bambooMesh.castShadow = true;
        this.group.add(bambooMesh);
        this.geos.push(bambooGeo);
        this.mats.push(bambooMat);

        // 3. Moonlit jade water surface + gentle expanding ripple ring
        const waterGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.04, 16);
        this.waterMat = new THREE.MeshStandardMaterial({
            color: 0x62d4c2,
            emissive: 0x2aa896,
            emissiveIntensity: 0.65,
            roughness: 0.18,
            metalness: 0.22,
        });
        applyFogLightClearing(this.waterMat, 0.72);
        const waterMesh = new THREE.Mesh(waterGeo, this.waterMat);
        waterMesh.position.y = 0.71;
        this.group.add(waterMesh);
        this.geos.push(waterGeo);
        this.mats.push(this.waterMat);

        const rippleGeo = new THREE.RingGeometry(0.12, 0.16, 20);
        rippleGeo.rotateX(-Math.PI / 2);
        this.rippleMat = new THREE.MeshBasicMaterial({
            color: 0xb6fff6,
            transparent: true,
            opacity: 0.45,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
        });
        this.rippleMesh = new THREE.Mesh(rippleGeo, this.rippleMat);
        this.rippleMesh.position.y = 0.745;
        this.group.add(this.rippleMesh);
        this.geos.push(rippleGeo);
        this.mats.push(this.rippleMat);

        // 4. Pre-allocated InstancedMesh water stream & mist droplets (zero .visible toggles)
        const dropGeo = new THREE.OctahedronGeometry(0.026, 0);
        const dropMat = new THREE.MeshBasicMaterial({
            color: 0xc2fff8,
            transparent: true,
            opacity: 0.72,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.dropInst = new THREE.InstancedMesh(dropGeo, dropMat, DROP_COUNT);
        this.dropInst.frustumCulled = false;
        this.group.add(this.dropInst);
        this.geos.push(dropGeo);
        this.mats.push(dropMat);

        // Permanent PointLight (visible = true always)
        if (options.useOwnLight !== false) {
            this.light = new THREE.PointLight(0x6eead8, 1.35, 5.5, 1.8);
            this.light.position.set(0, 0.92, 0);
            this.group.add(this.light);
        } else {
            this.light = null;
        }
    }

    public triggerRecharge(): void {
        this.rechargeFlash = 1.0;
    }

    public getLightIntensity(): number {
        return this.currentIntensity;
    }

    public update(elapsed: number, dt = 0.016): void {
        this.rechargeFlash = Math.max(0, this.rechargeFlash - dt * 1.45);
        const pulse = 0.88 + 0.12 * Math.sin(elapsed * 2.4);
        const boost = this.rechargeFlash * this.rechargeFlash;
        this.waterMat.emissiveIntensity = 0.65 * pulse + boost * 1.35;
        this.currentIntensity = 1.35 * pulse + boost * 2.2;
        if (this.light) this.light.intensity = this.currentIntensity;

        const rPhase = (elapsed * 0.75) % 1;
        this.rippleMesh.scale.setScalar(0.5 + rPhase * 2.1);
        this.rippleMat.opacity = Math.sin(rPhase * Math.PI) * 0.48;

        for (let i = 0; i < DROP_COUNT; i++) {
            const u = (elapsed * 1.65 + i / DROP_COUNT) % 1;
            const y = THREE.MathUtils.lerp(0.92, 0.73, u * u);
            const z = THREE.MathUtils.lerp(-0.02, 0.04, u);
            const sc = Math.sin(u * Math.PI) * 0.95;
            this.dropDummy.position.set(Math.sin(elapsed * 3 + i) * 0.012, y, z);
            this.dropDummy.scale.setScalar(Math.max(0.0001, sc));
            this.dropDummy.updateMatrix();
            this.dropInst.setMatrixAt(i, this.dropDummy.matrix);
        }
        this.dropInst.instanceMatrix.needsUpdate = true;
    }

    public dispose(): void {
        for (const g of this.geos) g.dispose();
        for (const m of this.mats) m.dispose();
    }
}
