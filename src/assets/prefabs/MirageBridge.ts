import * as THREE from 'three';
import { applyFogLightClearing } from './MistField';
import { mergeGeometryParts, type MergePartSpec } from './mergeParts';

export type RequiredTideState = 'high' | 'low';

export interface MirageBridgeOptions {
    readonly length?: number;
    readonly width?: number;
    readonly deckY?: number;
    readonly requiredTide?: RequiredTideState;
}

function paintVerticalGradient(
    raw: THREE.BufferGeometry,
    bottomHex: number,
    topHex: number,
): THREE.BufferGeometry {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    raw.dispose();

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

function toNonIndexedOwned(raw: THREE.BufferGeometry): THREE.BufferGeometry {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    raw.dispose();
    return g;
}

export class MirageBridge {
    public readonly group = new THREE.Group();
    public readonly requiredTide: RequiredTideState;

    private readonly length: number;
    private readonly width: number;
    private readonly deckY: number;

    private readonly deckMat: THREE.MeshStandardMaterial;
    private readonly railMat: THREE.MeshStandardMaterial;
    private readonly auraMat: THREE.MeshBasicMaterial;
    private readonly tracerMesh: THREE.InstancedMesh;
    private readonly tracerCount: number;
    private readonly dummy = new THREE.Object3D();

    private readonly geos: THREE.BufferGeometry[] = [];
    private readonly mats: THREE.Material[] = [];

    private solidity = 0;

    constructor(options: MirageBridgeOptions = {}) {
        this.length = options.length ?? 8.0;
        this.width = options.width ?? 2.2;
        this.deckY = options.deckY ?? 0.22;
        this.requiredTide = options.requiredTide ?? 'high';

        const halfL = this.length * 0.5;
        const halfW = this.width * 0.5;

        const pierMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.82,
            metalness: 0.06,
        });
        applyFogLightClearing(pierMat, 0.48);

        this.deckMat = new THREE.MeshStandardMaterial({
            color: 0xbef5ff,
            emissive: 0x5ed8f2,
            emissiveIntensity: 0.08,
            roughness: 0.18,
            metalness: 0.22,
            transparent: true,
            opacity: 0.14,
            depthWrite: false,
        });
        applyFogLightClearing(this.deckMat, 0.72);

        this.railMat = new THREE.MeshStandardMaterial({
            color: 0xe6f8ff,
            emissive: 0x7ef2ea,
            emissiveIntensity: 0.1,
            roughness: 0.25,
            metalness: 0.45,
            transparent: true,
            opacity: 0.18,
            depthWrite: false,
        });
        applyFogLightClearing(this.railMat, 0.75);

        this.auraMat = new THREE.MeshBasicMaterial({
            color: 0x8ef9f2,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
            forceSinglePass: true,
        });

        const tracerMat = new THREE.MeshBasicMaterial({
            color: 0xc8fff9,
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });

        this.mats.push(pierMat, this.deckMat, this.railMat, this.auraMat, tracerMat);

        // --- Permanent salt-stone anchor piers at both ends ---
        const pierParts: MergePartSpec[] = [];
        const m = new THREE.Matrix4();

        for (const endSign of [-1, 1] as const) {
            const zAnchor = endSign * (halfL + 0.28);
            const step = paintVerticalGradient(
                new THREE.BoxGeometry(this.width + 0.36, this.deckY + 0.12, 0.56),
                0x93a9bd,
                0xe6eff6,
            );
            m.makeTranslation(0, (this.deckY + 0.12) * 0.5 - 0.05, zAnchor);
            pierParts.push({ geo: step, matrix: m.clone() });

            // Twin miniature salt obelisks framing each threshold
            for (const sideSign of [-1, 1] as const) {
                const post = paintVerticalGradient(
                    new THREE.CylinderGeometry(0.06, 0.14, 0.68, 6),
                    0x9fb6ca,
                    0xf2f8fd,
                );
                m.makeTranslation(sideSign * (halfW + 0.12), 0.29, zAnchor);
                pierParts.push({ geo: post, matrix: m.clone() });
            }
        }

        const mergedPierGeo = mergeGeometryParts(pierParts);
        for (const p of pierParts) p.geo.dispose();
        const pierMesh = new THREE.Mesh(mergedPierGeo, pierMat);
        pierMesh.castShadow = true;
        pierMesh.receiveShadow = true;
        this.group.add(pierMesh);
        this.geos.push(mergedPierGeo);

        // --- Merged segmented glass-slab deck ---
        const slabCount = Math.max(3, Math.round(this.length / 1.1));
        const slabStep = this.length / slabCount;
        const deckParts: MergePartSpec[] = [];

        for (let i = 0; i < slabCount; i++) {
            const zPos = -halfL + (i + 0.5) * slabStep;
            const slab = toNonIndexedOwned(
                new THREE.BoxGeometry(this.width - 0.12, 0.09, slabStep - 0.1),
            );
            m.makeTranslation(0, this.deckY - 0.045, zPos);
            deckParts.push({ geo: slab, matrix: m.clone() });
        }

        const mergedDeckGeo = mergeGeometryParts(deckParts);
        for (const p of deckParts) p.geo.dispose();
        const deckMesh = new THREE.Mesh(mergedDeckGeo, this.deckMat);
        deckMesh.visible = true;
        this.group.add(deckMesh);
        this.geos.push(mergedDeckGeo);

        // --- Merged crystalline edge rails ---
        const railParts: MergePartSpec[] = [];
        for (const sideSign of [-1, 1] as const) {
            const rail = toNonIndexedOwned(new THREE.BoxGeometry(0.08, 0.06, this.length));
            m.makeTranslation(sideSign * (halfW - 0.04), this.deckY + 0.015, 0);
            railParts.push({ geo: rail, matrix: m.clone() });
        }
        const mergedRailGeo = mergeGeometryParts(railParts);
        for (const p of railParts) p.geo.dispose();
        const railMesh = new THREE.Mesh(mergedRailGeo, this.railMat);
        railMesh.visible = true;
        this.group.add(railMesh);
        this.geos.push(mergedRailGeo);

        // --- Translucent under-glow aura plane ---
        const auraGeo = new THREE.PlaneGeometry(this.width * 1.08, this.length);
        auraGeo.rotateX(-Math.PI / 2);
        const auraMesh = new THREE.Mesh(auraGeo, this.auraMat);
        auraMesh.position.y = this.deckY - 0.02;
        auraMesh.visible = true;
        this.group.add(auraMesh);
        this.geos.push(auraGeo);

        // --- Pre-allocated starlight guide-tracer motes (Still Mirror / Active) ---
        this.tracerCount = Math.max(8, slabCount * 2);
        const tracerGeo = new THREE.OctahedronGeometry(0.055, 0);
        this.geos.push(tracerGeo);
        this.tracerMesh = new THREE.InstancedMesh(tracerGeo, tracerMat, this.tracerCount);
        this.tracerMesh.visible = true;
        this.tracerMesh.frustumCulled = false;

        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        for (let i = 0; i < this.tracerCount; i++) {
            this.tracerMesh.setMatrixAt(i, this.dummy.matrix);
        }
        this.tracerMesh.instanceMatrix.needsUpdate = true;
        this.group.add(this.tracerMesh);
    }

    public get isWalkable(): boolean {
        return this.solidity >= 0.65;
    }

    public getClimbSurfaceHeight(worldX: number, worldZ: number): number | null {
        if (!this.isWalkable) return null;

        const scale = this.group.scale.x || 1;
        const dx = (worldX - this.group.position.x) / scale;
        const dz = (worldZ - this.group.position.z) / scale;

        const rotY = this.group.rotation.y;
        const cosR = Math.cos(rotY);
        const sinR = Math.sin(rotY);

        const localX = dx * cosR - dz * sinR;
        const localZ = dx * sinR + dz * cosR;

        const halfW = this.width * 0.5;
        const halfL = this.length * 0.5 + 0.15;

        if (Math.abs(localX) <= halfW && Math.abs(localZ) <= halfL) {
            return this.group.position.y + this.deckY * scale;
        }
        return null;
    }

    public update(
        dt: number,
        elapsedTime: number,
        isAligned: boolean,
        stillMirrorActive = false,
    ): void {
        const target = isAligned ? 1 : 0;
        this.solidity = THREE.MathUtils.lerp(this.solidity, target, Math.min(1, dt * 4.5));
        if (!isAligned && this.solidity < 0.005) this.solidity = 0;

        const shimmer = 0.9 + 0.1 * Math.sin(elapsedTime * 2.8);

        // Dormant mirage hint stays faint; materialized bridge becomes crisp glass
        const dormantHint = stillMirrorActive ? 0.24 : 0.1;
        this.deckMat.opacity = THREE.MathUtils.lerp(dormantHint, 0.78, this.solidity);
        this.deckMat.emissiveIntensity = THREE.MathUtils.lerp(
            stillMirrorActive ? 0.22 : 0.06,
            0.72 * shimmer,
            this.solidity,
        );

        this.railMat.opacity = THREE.MathUtils.lerp(
            stillMirrorActive ? 0.36 : 0.14,
            0.92,
            this.solidity,
        );
        this.railMat.emissiveIntensity = THREE.MathUtils.lerp(
            stillMirrorActive ? 0.35 : 0.08,
            1.05 * shimmer,
            this.solidity,
        );

        this.auraMat.opacity = this.solidity * 0.24 * shimmer;

        // Guide-tracers along bridge length (visible when solid OR under Still Mirror blessing)
        const showTracers = this.solidity > 0.04 || stillMirrorActive;
        const halfL = this.length * 0.5 - 0.25;
        const edgeX = this.width * 0.36;

        for (let i = 0; i < this.tracerCount; i++) {
            if (!showTracers) {
                this.dummy.scale.setScalar(0);
                this.dummy.updateMatrix();
                this.tracerMesh.setMatrixAt(i, this.dummy.matrix);
                continue;
            }

            const frac = ((i / this.tracerCount) + elapsedTime * 0.14) % 1;
            const zPos = THREE.MathUtils.lerp(-halfL, halfL, frac);
            const side = i % 2 === 0 ? -1 : 1;
            const edgeFade = Math.sin(frac * Math.PI);
            const strength = Math.max(this.solidity * 0.9, stillMirrorActive ? 0.65 : 0);

            this.dummy.position.set(
                side * edgeX,
                this.deckY + 0.14 + Math.sin(elapsedTime * 3.2 + i) * 0.05,
                zPos,
            );
            this.dummy.rotation.set(elapsedTime * 1.4, elapsedTime * 1.8 + i, 0);
            this.dummy.scale.setScalar(edgeFade * strength);
            this.dummy.updateMatrix();
            this.tracerMesh.setMatrixAt(i, this.dummy.matrix);
        }
        this.tracerMesh.instanceMatrix.needsUpdate = true;
    }

    public dispose(): void {
        for (const geo of this.geos) geo.dispose();
        for (const mat of this.mats) mat.dispose();
    }
}