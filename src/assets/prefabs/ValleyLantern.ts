import * as THREE from 'three';
import { mergeGeometryParts } from './mergeParts';
import { applyFogLightClearing } from './MistField';

export interface ValleyLanternOptions {
    useOwnLight?: boolean;
}

function bakeColoredPart(
    raw: THREE.BufferGeometry,
    colorBottom: number,
    colorTop: number,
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
    const cBot = new THREE.Color(colorBottom);
    const cTop = new THREE.Color(colorTop);
    const cTmp = new THREE.Color();
    const span = Math.max(0.001, yMax - yMin);

    for (let i = 0; i < pos.count; i++) {
        const t = THREE.MathUtils.clamp((pos.getY(i) - yMin) / span, 0, 1);
        cTmp.copy(cBot).lerp(cTop, t);
        colors[i * 3] = cTmp.r;
        colors[i * 3 + 1] = cTmp.g;
        colors[i * 3 + 2] = cTmp.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return g;
}

function makeMatrix(
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
): THREE.Matrix4 {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
    return new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        q,
        new THREE.Vector3(1, 1, 1),
    );
}

export class ValleyLantern {
    public readonly group = new THREE.Group();

    private readonly coreMesh: THREE.Mesh;
    private readonly coreMat: THREE.MeshStandardMaterial;
    private readonly auraMat: THREE.MeshBasicMaterial;
    private readonly light: THREE.PointLight | null = null;

    private readonly ownedGeometries: THREE.BufferGeometry[] = [];
    private readonly ownedMaterials: THREE.Material[] = [];

    private litFactor = 0;

    public constructor(options: ValleyLanternOptions = {}) {
        const useOwnLight = options.useOwnLight ?? true;
        this.group.name = 'ValleyLantern';

        // 1. Mossy Valley Stone Body (Merged Draw Call 1)
        const stoneParts: THREE.BufferGeometry[] = [];

        // Square-chamfered mossy pedestal (-0.05 to 0.25 m)
        stoneParts.push(
            bakeColoredPart(
                new THREE.CylinderGeometry(0.32, 0.39, 0.18, 4),
                0x4b5748,
                0x5e6b5b,
                -0.05,
                0.13,
                makeMatrix(0, 0.04, 0, 0, Math.PI / 4, 0),
            ),
            bakeColoredPart(
                new THREE.CylinderGeometry(0.24, 0.31, 0.13, 4),
                0x556353,
                0x687266,
                0.12,
                0.25,
                makeMatrix(0, 0.185, 0, 0, Math.PI / 4, 0),
            ),
        );

        // Slightly tapered octagonal shaft (0.25 to 0.80 m)
        stoneParts.push(
            bakeColoredPart(
                new THREE.CylinderGeometry(0.115, 0.15, 0.56, 8),
                0x546151,
                0x6f776e,
                0.25,
                0.81,
                makeMatrix(0, 0.53, 0),
            ),
        );

        // Carved firebox lower plinth & upper collar
        stoneParts.push(
            bakeColoredPart(
                new THREE.BoxGeometry(0.42, 0.08, 0.42),
                0x5c675b,
                0x6f776e,
                0.79,
                0.87,
                makeMatrix(0, 0.83, 0),
            ),
            bakeColoredPart(
                new THREE.BoxGeometry(0.4, 0.07, 0.4),
                0x5f6b5d,
                0x6f776e,
                1.14,
                1.21,
                makeMatrix(0, 1.175, 0),
            ),
        );

        // 4 open corner pillars framing the firebox
        for (const sx of [-0.155, 0.155]) {
            for (const sz of [-0.155, 0.155]) {
                stoneParts.push(
                    bakeColoredPart(
                        new THREE.BoxGeometry(0.06, 0.29, 0.06),
                        0x5d685c,
                        0x6f776e,
                        0.86,
                        1.15,
                        makeMatrix(sx, 1.005, sz),
                    ),
                );
            }
        }

        // Wide 4-sided stone cap (radiusTop >= 0.025 per r169 rule) + finial knob
        stoneParts.push(
            bakeColoredPart(
                new THREE.CylinderGeometry(0.03, 0.42, 0.26, 4),
                0x4e684c,
                0x6f776e,
                1.2,
                1.46,
                makeMatrix(0, 1.33, 0, 0, Math.PI / 4, 0),
            ),
            bakeColoredPart(
                new THREE.CylinderGeometry(0.028, 0.065, 0.07, 6),
                0x5c6859,
                0x727a70,
                1.41,
                1.48,
                makeMatrix(0, 1.445, 0),
            ),
        );

        const stoneGeo = mergeGeometryParts(stoneParts);
        for (const p of stoneParts) p.dispose();
        const stoneMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.9,
            metalness: 0.03,
        });
        const stoneMesh = new THREE.Mesh(stoneGeo, stoneMat);
        stoneMesh.castShadow = true;
        stoneMesh.receiveShadow = true;
        stoneMesh.userData.winterLanternCap = { y: 1.36, r: 0.42, h: 0.24, sides: 4, rotY: Math.PI / 4 };
        this.group.add(stoneMesh);
        this.ownedGeometries.push(stoneGeo);
        this.ownedMaterials.push(stoneMat);

        // 2. Inner Glowing Warm Amber Core (Draw Call 2)
        const coreGeo = new THREE.OctahedronGeometry(0.095, 0);
        coreGeo.scale(0.85, 1.25, 0.85);
        this.coreMat = new THREE.MeshStandardMaterial({
            color: 0xffe08a,
            emissive: 0xffaa3b,
            emissiveIntensity: 0,
            roughness: 0.28,
            metalness: 0.1,
        });
        applyFogLightClearing(this.coreMat, 0.6);
        this.coreMesh = new THREE.Mesh(coreGeo, this.coreMat);
        this.coreMesh.position.set(0, 1.0, 0);
        this.group.add(this.coreMesh);
        this.ownedGeometries.push(coreGeo);
        this.ownedMaterials.push(this.coreMat);

        // 3. Separate Translucent Outer Aura (prevents ACESFilmic white-out)
        const auraGeo = new THREE.SphereGeometry(0.185, 10, 8);
        this.auraMat = new THREE.MeshBasicMaterial({
            color: 0xffbe55,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        applyFogLightClearing(this.auraMat, 0.6);
        const auraMesh = new THREE.Mesh(auraGeo, this.auraMat);
        auraMesh.position.set(0, 1.0, 0);
        this.group.add(auraMesh);
        this.ownedGeometries.push(auraGeo);
        this.ownedMaterials.push(this.auraMat);

        // 4. Permanent Dormant PointLight (visible = true always)
        if (useOwnLight) {
            this.light = new THREE.PointLight(0xffb84d, 0, 6.2, 1.9);
            this.light.position.set(0, 1.06, 0);
            this.group.add(this.light);
        }
    }

    public update(dt: number, elapsed: number, isLit: boolean): void {
        const target = isLit ? 1 : 0;
        this.litFactor += (target - this.litFactor) * Math.min(1, dt * 6.0);

        const flicker =
            0.92 +
            0.06 * Math.sin(elapsed * 7.3) +
            0.04 * Math.sin(elapsed * 13.7);

        this.coreMesh.rotation.y = elapsed * 0.7;
        this.coreMesh.position.y = 1.0 + Math.sin(elapsed * 2.4) * 0.012 * this.litFactor;

        this.coreMat.emissiveIntensity = this.litFactor * 1.35 * flicker;
        this.auraMat.opacity = this.litFactor * 0.36 * flicker;

        if (this.light) {
            this.light.intensity = this.litFactor * 1.95 * flicker;
        }
    }

    public dispose(): void {
        for (const geo of this.ownedGeometries) geo.dispose();
        for (const mat of this.ownedMaterials) mat.dispose();
        this.ownedGeometries.length = 0;
        this.ownedMaterials.length = 0;
    }
}