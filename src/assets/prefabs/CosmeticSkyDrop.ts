import * as THREE from 'three';
import type { DynamicLightSink } from '../../zones/ZoneTypes';

export interface CosmeticSkyDropOptions {
    readonly x: number;
    readonly groundY: number;
    readonly z: number;
    readonly startHeight?: number;
    readonly hoverHeight?: number;
    readonly descentDuration?: number;
}

const GLITTER_COUNT = 32;
const COLLECT_DURATION = 0.72;

function mergeNonIndexedGeometries(parts: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
    let totalVerts = 0;
    for (const part of parts) {
        totalVerts += part.getAttribute('position').count;
    }

    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    let offset = 0;

    for (const part of parts) {
        const pos = part.getAttribute('position');
        let norm = part.getAttribute('normal');
        if (!norm) {
            part.computeVertexNormals();
            norm = part.getAttribute('normal');
        }
        for (let i = 0; i < pos.count; i++) {
            const dst = (offset + i) * 3;
            positions[dst] = pos.getX(i);
            positions[dst + 1] = pos.getY(i);
            positions[dst + 2] = pos.getZ(i);
            normals[dst] = norm.getX(i);
            normals[dst + 1] = norm.getY(i);
            normals[dst + 2] = norm.getZ(i);
        }
        offset += pos.count;
    }

    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    return merged;
}

function buildStarCrystalGeometry(): THREE.BufferGeometry {
    const parts: THREE.BufferGeometry[] = [];
    const spikeAxes: ReadonlyArray<readonly [number, number, number, number, number]> = [
        // [rx, ry, rz, radius, height] — 8-point faceted star crystal
        [0, 0, 0, 0.085, 0.34],
        [Math.PI / 2, 0, 0, 0.068, 0.24],
        [0, 0, Math.PI / 2, 0.068, 0.24],
        [Math.PI / 4, Math.PI / 4, 0, 0.048, 0.19],
        [-Math.PI / 4, Math.PI / 4, 0, 0.048, 0.19],
        [Math.PI / 4, -Math.PI / 4, 0, 0.048, 0.19],
        [-Math.PI / 4, -Math.PI / 4, 0, 0.048, 0.19],
    ];

    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const zero = new THREE.Vector3(0, 0, 0);
    const one = new THREE.Vector3(1, 1, 1);

    for (const [rx, ry, rz, r, h] of spikeAxes) {
        const oct = new THREE.OctahedronGeometry(1, 0);
        const raw = oct.index ? oct.toNonIndexed() : oct.clone();
        oct.dispose();
        raw.scale(r, h * 0.5, r);
        q.setFromEuler(e.set(rx, ry, rz));
        m.compose(zero, q, one);
        raw.applyMatrix4(m);
        raw.computeVertexNormals();
        parts.push(raw);
    }

    const merged = mergeNonIndexedGeometries(parts);
    for (const p of parts) p.dispose();
    return merged;
}

export class CosmeticSkyDrop {
    public readonly group: THREE.Group;
    public readonly x: number;
    public readonly z: number;
    public landed: boolean;

    private readonly startHeight: number;
    private readonly hoverHeight: number;
    private readonly descentDuration: number;

    private readonly starGroup = new THREE.Group();
    private readonly coreMat: THREE.MeshStandardMaterial;
    private readonly innerFacetMat: THREE.MeshStandardMaterial;
    private readonly haloMat: THREE.MeshBasicMaterial;
    private readonly ringMesh: THREE.Mesh;
    private readonly ringMat: THREE.MeshBasicMaterial;
    private readonly glitterMesh: THREE.InstancedMesh;
    private readonly glitterMat: THREE.MeshBasicMaterial;
    private lightLocalX = 0;
    private lightLocalY = 0;
    private lightLocalZ = 0;
    private lightIntensity = 0;

    private readonly glitterAngles = new Float32Array(GLITTER_COUNT);
    private readonly glitterRadii = new Float32Array(GLITTER_COUNT);
    private readonly glitterHeights = new Float32Array(GLITTER_COUNT);
    private readonly glitterSpeeds = new Float32Array(GLITTER_COUNT);
    private readonly burstVelX = new Float32Array(GLITTER_COUNT);
    private readonly burstVelY = new Float32Array(GLITTER_COUNT);
    private readonly burstVelZ = new Float32Array(GLITTER_COUNT);

    private readonly scratchObj = new THREE.Object3D();
    private readonly zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);

    private readonly ownedGeometries: THREE.BufferGeometry[] = [];
    private readonly ownedMaterials: THREE.Material[] = [];

    private descentElapsed = 0;
    private landingPulse = 0;
    private collecting = false;
    private collectElapsed = 0;
    private done = false;

    public constructor(options: CosmeticSkyDropOptions) {
        this.x = options.x;
        this.z = options.z;
        this.startHeight = options.startHeight ?? 9.0;
        this.hoverHeight = options.hoverHeight ?? 0.58;
        this.descentDuration = Math.max(0.2, options.descentDuration ?? 2.6);
        this.landed = false;

        this.group = new THREE.Group();
        this.group.name = 'CosmeticSkyDrop';
        this.group.position.set(options.x, options.groundY, options.z);

        // 1. Faceted 8-point white-ivory star core
        const starGeo = buildStarCrystalGeometry();
        this.coreMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            emissive: 0xfff5e0,
            emissiveIntensity: 1.05,
            roughness: 0.22,
            metalness: 0.12,
            transparent: true,
            opacity: 1,
        });
        const coreMesh = new THREE.Mesh(starGeo, this.coreMat);
        this.starGroup.add(coreMesh);
        this.ownedGeometries.push(starGeo);
        this.ownedMaterials.push(this.coreMat);

        // Soft warm-white inner facet diamond
        const innerGeo = new THREE.OctahedronGeometry(0.115, 0);
        this.innerFacetMat = new THREE.MeshStandardMaterial({
            color: 0xfff6e5,
            emissive: 0xffe4ad,
            emissiveIntensity: 0.85,
            roughness: 0.28,
            metalness: 0.2,
            transparent: true,
            opacity: 0.92,
        });
        const innerMesh = new THREE.Mesh(innerGeo, this.innerFacetMat);
        innerMesh.rotation.y = Math.PI / 4;
        this.starGroup.add(innerMesh);
        this.ownedGeometries.push(innerGeo);
        this.ownedMaterials.push(this.innerFacetMat);

        // Translucent outer starlight aura halo (prevents ACESFilmic white-out)
        const haloGeo = new THREE.SphereGeometry(0.27, 14, 10);
        this.haloMat = new THREE.MeshBasicMaterial({
            color: 0xfff7e6,
            transparent: true,
            opacity: 0.34,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        const haloMesh = new THREE.Mesh(haloGeo, this.haloMat);
        this.starGroup.add(haloMesh);
        this.ownedGeometries.push(haloGeo);
        this.ownedMaterials.push(this.haloMat);

        this.starGroup.position.set(0, this.startHeight, 0);
        this.group.add(this.starGroup);

        // 2. Ground Landing Ring (permanently visible = true, dormant at opacity = 0)
        const ringGeo = new THREE.RingGeometry(0.32, 0.56, 28);
        ringGeo.rotateX(-Math.PI / 2);
        this.ringMat = new THREE.MeshBasicMaterial({
            color: 0xfff6e0,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
        });
        this.ringMesh = new THREE.Mesh(ringGeo, this.ringMat);
        this.ringMesh.position.set(0, 0.04, 0);
        this.ringMesh.scale.setScalar(0.25);
        this.group.add(this.ringMesh);
        this.ownedGeometries.push(ringGeo);
        this.ownedMaterials.push(this.ringMat);

        // 3. Pre-allocated Glitter InstancedMesh Pool (32 white/gold octahedrons)
        const glitterGeo = new THREE.OctahedronGeometry(0.032, 0);
        this.glitterMat = new THREE.MeshBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.95,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.glitterMesh = new THREE.InstancedMesh(glitterGeo, this.glitterMat, GLITTER_COUNT);
        this.glitterMesh.frustumCulled = false;

        const cWhite = new THREE.Color(0xffffff);
        const cWarmGold = new THREE.Color(0xffe8b0);
        const cMix = new THREE.Color();

        for (let i = 0; i < GLITTER_COUNT; i++) {
            const frac = i / GLITTER_COUNT;
            this.glitterAngles[i] = frac * Math.PI * 2 * 3;
            this.glitterRadii[i] = 0.24 + (i % 5) * 0.085;
            this.glitterHeights[i] = (i % 7) * 0.11 - 0.3;
            this.glitterSpeeds[i] = 0.8 + (i % 4) * 0.35;

            const burstAngle = frac * Math.PI * 2;
            const radialSpeed = 0.65 + (i % 5) * 0.32;
            this.burstVelX[i] = Math.cos(burstAngle) * radialSpeed;
            this.burstVelY[i] = 1.8 + (i % 6) * 0.45;
            this.burstVelZ[i] = Math.sin(burstAngle) * radialSpeed;

            cMix.copy(cWhite).lerp(cWarmGold, (i % 3) * 0.45);
            this.glitterMesh.setColorAt(i, cMix);
            this.glitterMesh.setMatrixAt(i, this.zeroMatrix);
        }
        if (this.glitterMesh.instanceColor) {
            this.glitterMesh.instanceColor.needsUpdate = true;
        }
        this.glitterMesh.instanceMatrix.needsUpdate = true;
        this.group.add(this.glitterMesh);
        this.ownedGeometries.push(glitterGeo);
        this.ownedMaterials.push(this.glitterMat);

        // 4. Pooled dynamic light (emitted into warmLightPool — zero PointLight add/remove shader recompile stalls!)
        this.lightLocalY = this.startHeight;
    }

    public emitDynamicLights(sink: DynamicLightSink): void {
        if (this.done || this.lightIntensity <= 0.01) return;
        sink(
            this.group.position.x + this.lightLocalX,
            this.group.position.y + this.lightLocalY,
            this.group.position.z + this.lightLocalZ,
            0xfff4dc,
            5.5,
            this.lightIntensity,
            false,
            40,
        );
    }

    public update(dt: number, elapsedTime: number): void {
        if (this.done) return;

        if (this.collecting) {
            this.collectElapsed += dt;
            const t = Math.min(1, this.collectElapsed / COLLECT_DURATION);
            const inv = 1 - t;
            const fade = inv * inv;

            this.starGroup.position.y += dt * 2.4;
            this.starGroup.rotation.y += dt * 7.5;
            const starScale = Math.max(0.0001, (1 + t * 0.35) * fade);
            this.starGroup.scale.setScalar(starScale);

            this.coreMat.opacity = fade;
            this.innerFacetMat.opacity = fade * 0.92;
            this.haloMat.opacity = fade * 0.34;
            this.ringMat.opacity = fade * 0.42;
            this.ringMesh.scale.setScalar(1.0 + t * 1.15);
            this.glitterMat.opacity = fade * 0.95;
            this.lightIntensity = fade * 2.2;
            this.lightLocalX = this.starGroup.position.x;
            this.lightLocalY = this.starGroup.position.y;
            this.lightLocalZ = this.starGroup.position.z;

            const baseY = this.hoverHeight;
            for (let i = 0; i < GLITTER_COUNT; i++) {
                const vx = this.burstVelX[i] ?? 0;
                const vy = this.burstVelY[i] ?? 2;
                const vz = this.burstVelZ[i] ?? 0;
                const s = Math.max(0.0001, fade * (0.7 + 0.5 * Math.sin(elapsedTime * 12 + i)));
                this.scratchObj.position.set(
                    vx * this.collectElapsed,
                    baseY + vy * this.collectElapsed - 1.1 * this.collectElapsed * this.collectElapsed,
                    vz * this.collectElapsed
                );
                this.scratchObj.rotation.set(elapsedTime * 6 + i, elapsedTime * 4, i);
                this.scratchObj.scale.setScalar(s);
                this.scratchObj.updateMatrix();
                this.glitterMesh.setMatrixAt(i, this.scratchObj.matrix);
            }
            this.glitterMesh.instanceMatrix.needsUpdate = true;

            if (t >= 1) {
                this.done = true;
                this.lightIntensity = 0;
                for (let i = 0; i < GLITTER_COUNT; i++) {
                    this.glitterMesh.setMatrixAt(i, this.zeroMatrix);
                }
                this.glitterMesh.instanceMatrix.needsUpdate = true;
            }
            return;
        }

        if (!this.landed) {
            this.descentElapsed += dt;
            const progress = Math.min(1, this.descentElapsed / this.descentDuration);
            // Smooth ease-out cubic descent
            const eased = 1 - Math.pow(1 - progress, 3);
            const curY = THREE.MathUtils.lerp(this.startHeight, this.hoverHeight, eased);

            // Gentle narrowing spiral during descent
            const spiralRadius = (1 - eased) * 0.42;
            const spiralAngle = progress * Math.PI * 3.5;
            const curX = Math.cos(spiralAngle) * spiralRadius;
            const curZ = Math.sin(spiralAngle) * spiralRadius;

            this.starGroup.position.set(curX, curY, curZ);
            this.starGroup.rotation.y = elapsedTime * 2.2;
            this.starGroup.rotation.z = Math.sin(elapsedTime * 2.4) * 0.14;

            this.lightLocalX = curX;
            this.lightLocalY = curY;
            this.lightLocalZ = curZ;
            this.lightIntensity = eased * 2.2;

            // Ground ring begins subtly foreshadowing landing in the last 30% of fall
            const preLand = THREE.MathUtils.clamp((progress - 0.7) / 0.3, 0, 1);
            this.ringMat.opacity = preLand * 0.25;
            this.ringMesh.scale.setScalar(0.35 + preLand * 0.55);

            // Helix glitter trail behind the falling star
            for (let i = 0; i < GLITTER_COUNT; i++) {
                const frac = i / GLITTER_COUNT;
                const trailY = curY + frac * 2.85;
                const trailAngle = spiralAngle - frac * Math.PI * 4.5 + elapsedTime * 1.4;
                const trailRad = 0.08 + frac * 0.28;
                const twinkle = 0.55 + 0.45 * Math.sin(elapsedTime * 9.0 + i * 1.7);
                const tailScale = (1 - frac * 0.78) * twinkle;

                this.scratchObj.position.set(
                    curX + Math.cos(trailAngle) * trailRad,
                    trailY,
                    curZ + Math.sin(trailAngle) * trailRad
                );
                this.scratchObj.rotation.set(elapsedTime * 3 + i, elapsedTime * 4 + i, 0);
                this.scratchObj.scale.setScalar(Math.max(0.0001, tailScale));
                this.scratchObj.updateMatrix();
                this.glitterMesh.setMatrixAt(i, this.scratchObj.matrix);
            }
            this.glitterMesh.instanceMatrix.needsUpdate = true;

            if (progress >= 1) {
                this.landed = true;
                this.landingPulse = 1.0;
                this.starGroup.position.set(0, this.hoverHeight, 0);
                this.lightLocalX = 0;
                this.lightLocalY = this.hoverHeight;
                this.lightLocalZ = 0;
            }
            return;
        }

        // Idle hover & glitter after landing
        if (this.landingPulse > 0) {
            this.landingPulse = Math.max(0, this.landingPulse - dt * 1.6);
        }

        const bobY = this.hoverHeight + Math.sin(elapsedTime * 2.1) * 0.065;
        this.starGroup.position.set(0, bobY, 0);
        this.starGroup.rotation.y = elapsedTime * 1.15;
        this.starGroup.rotation.z = Math.sin(elapsedTime * 1.6) * 0.08;

        const breath = 0.9 + 0.1 * Math.sin(elapsedTime * 2.6);
        this.haloMat.opacity = 0.34 * breath;
        this.lightLocalX = 0;
        this.lightLocalY = bobY;
        this.lightLocalZ = 0;
        this.lightIntensity = 2.2 * breath;

        // Settling landing ring -> gentle breathing halo
        const expand = this.landingPulse > 0 ? 1.0 + (1 - this.landingPulse) * 0.28 : 1.0 + Math.sin(elapsedTime * 2.0) * 0.07;
        this.ringMesh.scale.setScalar(expand);
        this.ringMat.opacity = 0.38 * breath + this.landingPulse * 0.22;

        // Orbiting & twinkling glitter pool
        for (let i = 0; i < GLITTER_COUNT; i++) {
            const baseAngle = this.glitterAngles[i] ?? 0;
            const radius = this.glitterRadii[i] ?? 0.35;
            const heightOff = this.glitterHeights[i] ?? 0;
            const speed = this.glitterSpeeds[i] ?? 1;

            const angle = baseAngle + elapsedTime * speed * 0.65;
            const y = bobY + heightOff + Math.sin(elapsedTime * 1.8 + i) * 0.09;
            const twinkle = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(elapsedTime * 5.2 + i * 2.1), 2);

            this.scratchObj.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
            this.scratchObj.rotation.set(elapsedTime * 2 + i, elapsedTime * 2.5, i);
            this.scratchObj.scale.setScalar(Math.max(0.0001, twinkle * 0.95));
            this.scratchObj.updateMatrix();
            this.glitterMesh.setMatrixAt(i, this.scratchObj.matrix);
        }
        this.glitterMesh.instanceMatrix.needsUpdate = true;
    }

    public triggerCollect(): void {
        if (this.collecting || this.done) return;
        this.collecting = true;
        this.collectElapsed = 0;
    }

    public isDone(): boolean {
        return this.done;
    }

    public dispose(): void {
        for (const geo of this.ownedGeometries) geo.dispose();
        for (const mat of this.ownedMaterials) mat.dispose();
        this.ownedGeometries.length = 0;
        this.ownedMaterials.length = 0;
    }
}