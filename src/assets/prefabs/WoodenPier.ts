import * as THREE from 'three';
import { mergeGeometryParts, type MergePartSpec } from './mergeParts';

function bakeSolidPart(
    raw: THREE.BufferGeometry,
    colorHex: number,
    matrix: THREE.Matrix4,
    disposeSource: boolean,
): MergePartSpec {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (disposeSource) raw.dispose();
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    const c = new THREE.Color(colorHex);
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
        colors[i * 3] = c.r;
        colors[i * 3 + 1] = c.g;
        colors[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return { geo: g, matrix: matrix.clone(), disposeSource: true };
}

export interface PierConfig {
    readonly startX: number;
    readonly startZ: number;
    readonly angle: number;
    readonly length: number;
    readonly halfWidth: number;
    readonly startY: number;
    readonly endY: number;
    readonly archHeight: number;
}

export interface PierLocalCoord {
    readonly u: number;
    readonly v: number;
}

export interface WorldPoint2D {
    readonly x: number;
    readonly z: number;
}

export function createPierGeometryMath(config: PierConfig) {
    const dirX = Math.cos(config.angle);
    const dirZ = Math.sin(config.angle);
    const perpX = -Math.sin(config.angle);
    const perpZ = Math.cos(config.angle);

    function getLocal(x: number, z: number): PierLocalCoord {
        const dx = x - config.startX;
        const dz = z - config.startZ;
        return {
            u: dx * dirX + dz * dirZ,
            v: dx * perpX + dz * perpZ,
        };
    }

    function localToWorld(u: number, v: number): WorldPoint2D {
        return {
            x: config.startX + u * dirX + v * perpX,
            z: config.startZ + u * dirZ + v * perpZ,
        };
    }

    function getDeckY(u: number): number {
        const t = Math.max(0, Math.min(1, u / config.length));
        return (
            THREE.MathUtils.lerp(config.startY, config.endY, t) +
            config.archHeight * Math.sin(t * Math.PI)
        );
    }

    function getDeckSlope(u: number): number {
        const t = Math.max(0, Math.min(1, u / config.length));
        return (
            (config.endY - config.startY) / config.length +
            config.archHeight * (Math.PI / config.length) * Math.cos(t * Math.PI)
        );
    }

    return {
        config,
        dirX,
        dirZ,
        perpX,
        perpZ,
        getLocal,
        localToWorld,
        getDeckY,
        getDeckSlope,
    };
}

export type PierMath = ReturnType<typeof createPierGeometryMath>;

export class WoodenPier {
    public readonly group: THREE.Group;
    public readonly math: PierMath;
    public readonly benchPos: WorldPoint2D;

    private readonly geos: THREE.BufferGeometry[] = [];
    private readonly mats: THREE.Material[] = [];

    constructor(config: PierConfig) {
        this.math = createPierGeometryMath(config);
        this.group = new THREE.Group();

        const plankColors = [0xb68b5e, 0xaa8054, 0xbe9467, 0xa2784e] as const;
        const plankMats = plankColors.map(
            (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.86 }),
        );
        const structureMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.89,
        });
        const rampMat = new THREE.MeshStandardMaterial({ color: 0xa98055, roughness: 0.88 });
        const benchTopMat = new THREE.MeshStandardMaterial({ color: 0xb99064, roughness: 0.84 });

        this.mats.push(...plankMats, structureMat, rampMat, benchTopMat);

        // Grounded wooden approach ramp connecting beach sand cleanly to u = 0
        const approachPos = this.math.localToWorld(-0.22, 0);
        const approachGeo = new THREE.BoxGeometry(0.48, 0.14, config.halfWidth * 1.92);
        const approachStep = new THREE.Mesh(approachGeo, rampMat);
        approachStep.position.set(approachPos.x, config.startY - 0.07, approachPos.z);
        approachStep.rotation.order = 'YXZ';
        approachStep.rotation.y = -config.angle;
        approachStep.rotation.z = 0.22;
        approachStep.castShadow = true;
        approachStep.receiveShadow = true;
        approachStep.userData.winterPierPlank = { halfWidth: config.halfWidth * 0.96 };
        this.group.add(approachStep);
        this.geos.push(approachGeo);

        // 20 smooth arched deck planks pitched accurately along the arch ('YXZ' order -> zero sideways twist)
        // Kept individual so SeasonalZoneOverlay can read per-plank local bounds for bridge snow.
        const numPlanks = 20;
        const plankStep = config.length / numPlanks;
        const plankGeo = new THREE.BoxGeometry(plankStep * 0.86, 0.09, config.halfWidth * 2.0);
        this.geos.push(plankGeo);

        for (let i = 0; i < numPlanks; i++) {
            const u = (i + 0.5) * plankStep;
            const pos = this.math.localToWorld(u, 0);
            const y = this.math.getDeckY(u);
            const pitch = Math.atan(this.math.getDeckSlope(u));

            const plank = new THREE.Mesh(plankGeo, plankMats[i % plankMats.length]!);
            plank.position.set(pos.x, y, pos.z);
            plank.rotation.order = 'YXZ';
            plank.rotation.y = -config.angle;
            plank.rotation.z = pitch;
            plank.castShadow = true;
            plank.receiveShadow = true;
            plank.userData.winterPierPlank = { halfWidth: config.halfWidth };
            this.group.add(plank);
        }

        // Batch all static wood structure (20 stringer beams + 8 pilings + 2 bench legs) into 1 draw call
        const structureParts: MergePartSpec[] = [];
        const tmpObj = new THREE.Object3D();

        // Two curved under-deck stringer beams supporting the planks cleanly underneath
        const beamSegs = 10;
        const segLen = config.length / beamSegs;
        const beamGeo = new THREE.BoxGeometry(segLen + 0.05, 0.13, 0.11);

        tmpObj.rotation.order = 'YXZ';
        tmpObj.scale.set(1, 1, 1);
        for (const sideV of [-config.halfWidth + 0.18, config.halfWidth - 0.18]) {
            for (let i = 0; i < beamSegs; i++) {
                const u = (i + 0.5) * segLen;
                const pos = this.math.localToWorld(u, sideV);
                const y = this.math.getDeckY(u) - 0.11;
                const pitch = Math.atan(this.math.getDeckSlope(u));

                tmpObj.position.set(pos.x, y, pos.z);
                tmpObj.rotation.set(0, -config.angle, pitch);
                tmpObj.updateMatrix();
                structureParts.push(bakeSolidPart(beamGeo, 0x7d593b, tmpObj.matrix, false));
            }
        }
        beamGeo.dispose();

        // Outer support pilings positioned cleanly outside the plank edges
        const pilingUs = [0.45, 2.05, 3.85, 5.65];
        tmpObj.rotation.set(0, 0, 0);
        for (const u of pilingUs) {
            const deckY = this.math.getDeckY(u);
            for (const sideV of [-config.halfWidth - 0.06, config.halfWidth + 0.06]) {
                const pos = this.math.localToWorld(u, sideV);
                const topY = deckY + 0.16;
                const bottomY = -1.25;
                const h = topY - bottomY;
                const postGeo = new THREE.CylinderGeometry(0.085, 0.105, h, 8);
                tmpObj.position.set(pos.x, bottomY + h / 2, pos.z);
                tmpObj.updateMatrix();
                structureParts.push(bakeSolidPart(postGeo, 0x6f4d32, tmpObj.matrix, true));
            }
        }

        // Cozy wooden viewing bench resting cleanly on top of the far end of the pier
        const pierBenchU = config.length - 0.42;
        this.benchPos = this.math.localToWorld(pierBenchU, 0);
        const pierBenchDeckY = this.math.getDeckY(pierBenchU) + 0.045;

        const benchGroup = new THREE.Group();
        benchGroup.position.set(this.benchPos.x, pierBenchDeckY, this.benchPos.z);
        benchGroup.rotation.y = -config.angle;
        benchGroup.updateMatrix();

        const pBenchTopGeo = new THREE.BoxGeometry(0.42, 0.08, 1.18);
        const pBenchTop = new THREE.Mesh(pBenchTopGeo, benchTopMat);
        pBenchTop.position.y = 0.34;
        pBenchTop.castShadow = true;
        pBenchTop.receiveShadow = true;
        pBenchTop.userData.winterBenchSeat = { width: 0.42, length: 1.18 };
        benchGroup.add(pBenchTop);

        const legGeo = new THREE.BoxGeometry(0.32, 0.34, 0.09);
        const legMat4 = new THREE.Matrix4();
        tmpObj.rotation.set(0, 0, 0);
        for (const lz of [-0.42, 0.42]) {
            tmpObj.position.set(0, 0.17, lz);
            tmpObj.updateMatrix();
            legMat4.multiplyMatrices(benchGroup.matrix, tmpObj.matrix);
            structureParts.push(bakeSolidPart(legGeo, 0x6f4d32, legMat4, false));
        }
        legGeo.dispose();

        const structureGeo = mergeGeometryParts(structureParts);
        const structureMesh = new THREE.Mesh(structureGeo, structureMat);
        structureMesh.castShadow = true;
        structureMesh.receiveShadow = true;
        this.group.add(structureMesh);

        this.group.add(benchGroup);
        this.geos.push(pBenchTopGeo, structureGeo);
    }

    public dispose(): void {
        for (const g of this.geos) g.dispose();
        for (const m of this.mats) m.dispose();
    }
}