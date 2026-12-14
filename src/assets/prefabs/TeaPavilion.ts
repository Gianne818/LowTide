import * as THREE from 'three';
import { mergeGeometryParts, type MergePartSpec } from './mergeParts';

function bakeColoredGeoPart(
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

export const PAVILION_RADIUS = 2.65;

export interface TeaPavilionOptions {
    readonly x: number;
    readonly z: number;
    readonly baseY: number;
}

export class TeaPavilion {
    public readonly group: THREE.Group;
    public readonly x: number;
    public readonly z: number;
    public readonly baseY: number;
    public readonly bellWorldPos: { readonly x: number; readonly z: number };

    private readonly windBellPivot: THREE.Group;
    private readonly bellWaveMesh: THREE.Mesh;
    private readonly bellWaveMat: THREE.MeshBasicMaterial;
    private readonly mapPinMat: THREE.MeshStandardMaterial;
    private readonly bellStartY = 2.42 - 0.56;
    private windBellSwing = 0;
    private windBellVel = 0;
    private bellWaveAge = -1;

    private readonly geos: THREE.BufferGeometry[] = [];
    private readonly mats: THREE.Material[] = [];

    constructor(options: TeaPavilionOptions) {
        this.x = options.x;
        this.z = options.z;
        this.baseY = options.baseY;
        this.bellWorldPos = { x: options.x + 1.85, z: options.z + 1.65 };

        this.group = new THREE.Group();
        this.group.position.set(options.x, options.baseY, options.z);

        const stonePlinthMat = new THREE.MeshStandardMaterial({ color: 0xd9d4c7, roughness: 0.88 });
        const stoneBatchMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
        const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x5c3e2b, roughness: 0.84 });
        const roofSlateMat = new THREE.MeshStandardMaterial({
            color: 0x456e75,
            roughness: 0.72,
            metalness: 0.08,
            side: THREE.DoubleSide,
        });
        const roofTrimBatchMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
        const brassMat = new THREE.MeshStandardMaterial({
            color: 0xd8b15f,
            roughness: 0.32,
            metalness: 0.72,
        });
        const benchMat = new THREE.MeshStandardMaterial({ color: 0x9c7450, roughness: 0.85 });
        const teapotMat = new THREE.MeshStandardMaterial({ color: 0x526b6e, roughness: 0.4 });
        const cordMat = new THREE.MeshStandardMaterial({ color: 0xd9cdb2 });
        const tagMat = new THREE.MeshStandardMaterial({ color: 0xe38866, roughness: 0.75 });
        const mapSurfaceMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
        this.mapPinMat = new THREE.MeshStandardMaterial({
            color: 0xffdf7a,
            emissive: 0xffb84d,
            emissiveIntensity: 0.35,
            roughness: 0.3,
            metalness: 0.5,
        });

        this.mats.push(
            stonePlinthMat,
            stoneBatchMat,
            darkWoodMat,
            roofSlateMat,
            roofTrimBatchMat,
            brassMat,
            benchMat,
            teapotMat,
            cordMat,
            tagMat,
            mapSurfaceMat,
            this.mapPinMat,
        );

        const tmpObj = new THREE.Object3D();
        const tmpMat4 = new THREE.Matrix4();
        const stoneParts: MergePartSpec[] = [];
        const woodStructParts: MergePartSpec[] = [];

        // Upper stone plinth kept individual so SeasonalZoneOverlay can conform snow to its rim
        const upperPlinthGeo = new THREE.CylinderGeometry(
            PAVILION_RADIUS,
            PAVILION_RADIUS + 0.1,
            0.24,
            28,
        );
        const upperPlinth = new THREE.Mesh(upperPlinthGeo, stonePlinthMat);
        upperPlinth.position.y = -0.09;
        upperPlinth.receiveShadow = true;
        upperPlinth.castShadow = true;
        upperPlinth.userData.winterPlinth = true;
        this.group.add(upperPlinth);
        this.geos.push(upperPlinthGeo);

        // Lower stone foundation + front step batched into static stone mesh
        const lowerPlinthGeo = new THREE.CylinderGeometry(
            PAVILION_RADIUS + 0.25,
            PAVILION_RADIUS + 0.45,
            0.75,
            28,
        );
        tmpObj.position.set(0, -0.45, 0);
        tmpObj.rotation.set(0, 0, 0);
        tmpObj.scale.set(1, 1, 1);
        tmpObj.updateMatrix();
        stoneParts.push(bakeColoredGeoPart(lowerPlinthGeo, 0xbcb7aa, tmpObj.matrix, true));

        const frontStepGeo = new THREE.CylinderGeometry(0.95, 1.05, 0.16, 16);
        tmpObj.position.set(0.62, -0.14, 2.55);
        tmpObj.scale.set(1.15, 1, 0.65);
        tmpObj.updateMatrix();
        stoneParts.push(bakeColoredGeoPart(frontStepGeo, 0xd9d4c7, tmpObj.matrix, true));

        // 6 slender dark timber columns + stone base pads around the perimeter
        const colRadius = 2.02;
        const colHeight = 2.42;
        const colAngles = [0.35, 1.38, 2.42, 3.46, 4.5, 5.54];
        const postGeo = new THREE.CylinderGeometry(0.085, 0.105, colHeight, 10);
        const padGeo = new THREE.CylinderGeometry(0.15, 0.17, 0.12, 10);

        tmpObj.rotation.set(0, 0, 0);
        tmpObj.scale.set(1, 1, 1);
        for (const ang of colAngles) {
            const cx = Math.cos(ang) * colRadius;
            const cz = Math.sin(ang) * colRadius;
            tmpObj.position.set(cx, colHeight / 2, cz);
            tmpObj.updateMatrix();
            woodStructParts.push({ geo: postGeo, matrix: tmpObj.matrix.clone(), disposeSource: false });

            tmpObj.position.set(cx, 0.06, cz);
            tmpObj.updateMatrix();
            stoneParts.push(bakeColoredGeoPart(padGeo, 0xbcb7aa, tmpObj.matrix, false));
        }
        postGeo.dispose();
        padGeo.dispose();

        // Curved conical octagonal umbrella-like Tea House Roof
        const roofGroup = new THREE.Group();
        roofGroup.position.y = colHeight - 0.05;
        this.group.add(roofGroup);

        const roofRimRadius = 3.15;
        const roofPeakH = 1.48;
        // Use a tiny non-zero radiusTop (0.02) instead of ConeGeometry (radiusTop=0)
        // because Three.js r169 CylinderGeometry omits half the triangles on all rings when radiusTop === 0.
        const roofGeo = new THREE.CylinderGeometry(0.02, roofRimRadius, roofPeakH, 8, 5, true);
        const rPos = roofGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < rPos.count; i++) {
            const rx = rPos.getX(i);
            const ry = rPos.getY(i);
            const rz = rPos.getZ(i);
            const rad = Math.hypot(rx, rz) / roofRimRadius;
            const sag = -0.22 * Math.sin(rad * Math.PI) + 0.08 * rad * rad;
            rPos.setY(i, ry + sag);
        }
        roofGeo.computeVertexNormals();

        const roofMesh = new THREE.Mesh(roofGeo, roofSlateMat);
        roofMesh.position.y = roofPeakH / 2;
        roofMesh.castShadow = true;
        roofMesh.receiveShadow = true;
        roofMesh.userData.winterRoof = 'pavilion';
        roofGroup.add(roofMesh);

        // Under-roof inner rim + 8 ribs merged into 1 non-shadow-casting trim mesh
        const roofTrimParts: MergePartSpec[] = [];
        const innerRimGeo = new THREE.TorusGeometry(colRadius, 0.075, 8, 24);
        tmpObj.position.set(0, 0.06, 0);
        tmpObj.rotation.set(Math.PI / 2, 0, 0);
        tmpObj.scale.set(1, 1, 1);
        tmpObj.updateMatrix();
        roofTrimParts.push(bakeColoredGeoPart(innerRimGeo, 0x5c3e2b, tmpObj.matrix, true));

        const ribLen = Math.hypot(roofRimRadius + 0.04, roofPeakH);
        const ribGeo = new THREE.CylinderGeometry(0.032, 0.042, ribLen, 6);
        const upVec = new THREE.Vector3(0, 1, 0);
        const dirVec = new THREE.Vector3();

        for (let i = 0; i < 8; i++) {
            const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
            tmpObj.position.set(
                Math.cos(ang) * (roofRimRadius * 0.5),
                roofPeakH * 0.46,
                Math.sin(ang) * (roofRimRadius * 0.5),
            );
            dirVec
                .set(-Math.cos(ang) * roofRimRadius, roofPeakH, -Math.sin(ang) * roofRimRadius)
                .normalize();
            tmpObj.quaternion.setFromUnitVectors(upVec, dirVec);
            tmpObj.scale.set(1, 1, 1);
            tmpObj.updateMatrix();
            roofTrimParts.push(bakeColoredGeoPart(ribGeo, 0x7b5c3e, tmpObj.matrix, false));
        }
        ribGeo.dispose();

        const roofTrimGeo = mergeGeometryParts(roofTrimParts);
        const roofTrimMesh = new THREE.Mesh(roofTrimGeo, roofTrimBatchMat);
        roofTrimMesh.castShadow = false;
        roofTrimMesh.receiveShadow = false;
        roofGroup.add(roofTrimMesh);

        // Brass finial base + orb merged into 1 draw call
        const finialBaseGeo = new THREE.CylinderGeometry(0.24, 0.34, 0.14, 12);
        const finialOrbGeo = new THREE.SphereGeometry(0.18, 14, 12);
        const finialGeo = mergeGeometryParts([
            { geo: finialBaseGeo, matrix: new THREE.Matrix4().makeTranslation(0, roofPeakH + 0.02, 0) },
            { geo: finialOrbGeo, matrix: new THREE.Matrix4().makeTranslation(0, roofPeakH + 0.2, 0) },
        ]);
        const finialMesh = new THREE.Mesh(finialGeo, brassMat);
        finialMesh.castShadow = true;
        roofGroup.add(finialMesh);

        this.geos.push(roofGeo, roofTrimGeo, finialGeo);

        // Cozy low tea-house bench inside the pavilion (seat kept intact; legs merged into wood structure)
        const pavBenchGroup = new THREE.Group();
        pavBenchGroup.position.set(-0.75, 0, -0.55);
        pavBenchGroup.rotation.y = 0.55;
        pavBenchGroup.updateMatrix();

        const benchSeatGeo = new THREE.BoxGeometry(1.55, 0.1, 0.52);
        const benchSeat = new THREE.Mesh(benchSeatGeo, benchMat);
        benchSeat.position.y = 0.38;
        benchSeat.castShadow = true;
        benchSeat.receiveShadow = true;
        pavBenchGroup.add(benchSeat);

        const benchLegGeo = new THREE.BoxGeometry(0.1, 0.38, 0.44);
        tmpObj.rotation.set(0, 0, 0);
        tmpObj.scale.set(1, 1, 1);
        for (const lx of [-0.55, 0.55]) {
            tmpObj.position.set(lx, 0.19, 0);
            tmpObj.updateMatrix();
            tmpMat4.multiplyMatrices(pavBenchGroup.matrix, tmpObj.matrix);
            woodStructParts.push({ geo: benchLegGeo, matrix: tmpMat4.clone(), disposeSource: false });
        }
        benchLegGeo.dispose();

        const teapotGeo = new THREE.SphereGeometry(0.11, 10, 8);
        const teapot = new THREE.Mesh(teapotGeo, teapotMat);
        teapot.scale.set(1.1, 0.85, 1.1);
        teapot.position.set(-0.55, 0.51, 0);
        pavBenchGroup.add(teapot);
        this.group.add(pavBenchGroup);

        // Wayfinder Map Pedestal on the opposite interior quadrant (for island fast travel)
        const mapTableGroup = new THREE.Group();
        mapTableGroup.position.set(0.88, 0, -0.52);
        mapTableGroup.rotation.y = -0.52;
        mapTableGroup.updateMatrix();

        const pedBaseGeo = new THREE.CylinderGeometry(0.24, 0.3, 0.1, 8);
        tmpObj.position.set(0, 0.05, 0);
        tmpObj.rotation.set(0, 0, 0);
        tmpObj.scale.set(1, 1, 1);
        tmpObj.updateMatrix();
        tmpMat4.multiplyMatrices(mapTableGroup.matrix, tmpObj.matrix);
        stoneParts.push(bakeColoredGeoPart(pedBaseGeo, 0xbcb7aa, tmpMat4, true));

        const pedStemGeo = new THREE.CylinderGeometry(0.11, 0.14, 0.56, 8);
        tmpObj.position.set(0, 0.36, 0);
        tmpObj.updateMatrix();
        tmpMat4.multiplyMatrices(mapTableGroup.matrix, tmpObj.matrix);
        woodStructParts.push({ geo: pedStemGeo, matrix: tmpMat4.clone() });

        const mapFrameGeo = new THREE.BoxGeometry(0.76, 0.07, 0.58);
        tmpObj.position.set(0, 0.67, 0);
        tmpObj.rotation.set(0.18, 0, 0);
        tmpObj.updateMatrix();
        tmpMat4.multiplyMatrices(mapTableGroup.matrix, tmpObj.matrix);
        woodStructParts.push({ geo: mapFrameGeo, matrix: tmpMat4.clone() });

        const mapFramePivot = new THREE.Group();
        mapFramePivot.position.y = 0.67;
        mapFramePivot.rotation.x = 0.18;
        mapTableGroup.add(mapFramePivot);

        const mapSurfaceParts: MergePartSpec[] = [];
        const chartGeo = new THREE.BoxGeometry(0.66, 0.02, 0.48);
        tmpObj.position.set(0, 0.04, 0);
        tmpObj.rotation.set(0, 0, 0);
        tmpObj.scale.set(1, 1, 1);
        tmpObj.updateMatrix();
        mapSurfaceParts.push(bakeColoredGeoPart(chartGeo, 0xe6dcc4, tmpObj.matrix, true));

        const seaGeo = new THREE.BoxGeometry(0.58, 0.015, 0.4);
        tmpObj.position.set(0, 0.052, 0);
        tmpObj.updateMatrix();
        mapSurfaceParts.push(bakeColoredGeoPart(seaGeo, 0x678f8c, tmpObj.matrix, true));

        const isleGeo = new THREE.CylinderGeometry(0.08, 0.12, 0.03, 7);
        tmpObj.position.set(-0.12, 0.065, 0.04);
        tmpObj.scale.set(1, 1, 1);
        tmpObj.updateMatrix();
        mapSurfaceParts.push(bakeColoredGeoPart(isleGeo, 0x7ca269, tmpObj.matrix, false));

        tmpObj.position.set(0.11, 0.07, -0.04);
        tmpObj.scale.set(1.25, 1.35, 1.15);
        tmpObj.updateMatrix();
        mapSurfaceParts.push(bakeColoredGeoPart(isleGeo, 0x7ca269, tmpObj.matrix, true));

        const mapSurfaceGeo = mergeGeometryParts(mapSurfaceParts);
        const mapSurfaceMesh = new THREE.Mesh(mapSurfaceGeo, mapSurfaceMat);
        mapSurfaceMesh.castShadow = false;
        mapSurfaceMesh.receiveShadow = false;
        mapFramePivot.add(mapSurfaceMesh);

        const pinGeo = new THREE.OctahedronGeometry(0.055, 0);
        const pin = new THREE.Mesh(pinGeo, this.mapPinMat);
        pin.position.set(0.11, 0.15, -0.04);
        mapFramePivot.add(pin);

        this.group.add(mapTableGroup);

        // Finalize batched static stone & timber structures
        const stoneBatchGeo = mergeGeometryParts(stoneParts);
        const stoneBatchMesh = new THREE.Mesh(stoneBatchGeo, stoneBatchMat);
        stoneBatchMesh.castShadow = true;
        stoneBatchMesh.receiveShadow = true;
        this.group.add(stoneBatchMesh);

        const woodStructGeo = mergeGeometryParts(woodStructParts);
        const woodStructMesh = new THREE.Mesh(woodStructGeo, darkWoodMat);
        woodStructMesh.castShadow = true;
        woodStructMesh.receiveShadow = true;
        this.group.add(woodStructMesh);

        this.geos.push(stoneBatchGeo, woodStructGeo, mapSurfaceGeo, pinGeo);

        // Hanging Brass Wind Bell (Fūrin) on front-right eave
        this.windBellPivot = new THREE.Group();
        this.windBellPivot.position.set(1.85, colHeight - 0.08, 1.65);
        this.group.add(this.windBellPivot);

        const bellCordGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.42, 6);
        const bellCord = new THREE.Mesh(bellCordGeo, cordMat);
        bellCord.position.y = -0.21;
        this.windBellPivot.add(bellCord);

        const bellCupGeo = new THREE.ConeGeometry(0.13, 0.22, 12, 1, true);
        const bellCup = new THREE.Mesh(bellCupGeo, brassMat);
        bellCup.position.y = -0.48;
        bellCup.castShadow = false;
        this.windBellPivot.add(bellCup);

        const bellTagGeo = new THREE.BoxGeometry(0.08, 0.28, 0.012);
        const bellTag = new THREE.Mesh(bellTagGeo, tagMat);
        bellTag.position.y = -0.78;
        this.windBellPivot.add(bellTag);

        const bellWaveGeo = new THREE.RingGeometry(0.988, 1.0, 96);
        bellWaveGeo.rotateX(-Math.PI / 2);
        this.bellWaveMat = new THREE.MeshBasicMaterial({
            color: 0xf2f8f4,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
            forceSinglePass: true,
        });
        this.bellWaveMesh = new THREE.Mesh(bellWaveGeo, this.bellWaveMat);
        this.bellWaveMesh.position.set(1.85, colHeight - 0.56, 1.65);
        this.bellWaveMesh.visible = false;
        this.group.add(this.bellWaveMesh);
        this.mats.push(this.bellWaveMat);

        this.geos.push(benchSeatGeo, teapotGeo, bellCordGeo, bellCupGeo, bellTagGeo, bellWaveGeo);
    }

    public ringBell(impulse = 4.2, emitWave = false): void {
        this.windBellVel = impulse;
        if (emitWave) {
            this.bellWaveAge = 0;
            this.bellWaveMesh.visible = true;
            this.bellWaveMesh.position.y = this.bellStartY;
            this.bellWaveMesh.scale.setScalar(0.25);
            this.bellWaveMat.opacity = 0;
        }
    }

    public update(dt: number, elapsedTime: number, mapAwakened = false): void {
        const bellRest = Math.sin(elapsedTime * 1.3) * 0.04;
        this.windBellVel += (-12.0 * (this.windBellSwing - bellRest) - 2.2 * this.windBellVel) * dt;
        this.windBellSwing += this.windBellVel * dt;
        this.windBellPivot.rotation.z = this.windBellSwing;
        this.windBellPivot.rotation.x = this.windBellSwing * 0.45;

        if (this.bellWaveAge >= 0) {
            this.bellWaveAge += dt;
            const duration = 1.85;
            const t = this.bellWaveAge / duration;
            if (t >= 1) {
                this.bellWaveAge = -1;
                this.bellWaveMesh.visible = false;
                this.bellWaveMat.opacity = 0;
            } else {
                const ease = 1 - Math.pow(1 - t, 2.4);
                this.bellWaveMesh.scale.setScalar(0.25 + ease * 24.0);
                this.bellWaveMesh.position.y = THREE.MathUtils.lerp(this.bellStartY, 0.55, ease);
                this.bellWaveMat.opacity = Math.sin(t * Math.PI) * 0.34 * (1 - t * 0.35);
            }
        }

        const targetGlow = mapAwakened ? 1.15 + Math.sin(elapsedTime * 2.4) * 0.25 : 0.22;
        this.mapPinMat.emissiveIntensity = THREE.MathUtils.lerp(
            this.mapPinMat.emissiveIntensity,
            targetGlow,
            Math.min(1, dt * 4),
        );
    }

    public dispose(): void {
        for (const g of this.geos) g.dispose();
        for (const m of this.mats) m.dispose();
    }
}