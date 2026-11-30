import * as THREE from 'three';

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
    private windBellSwing = 0;
    private windBellVel = 0;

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
        const stoneTrimMat = new THREE.MeshStandardMaterial({ color: 0xbcb7aa, roughness: 0.92 });
        const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x5c3e2b, roughness: 0.84 });
        const roofSlateMat = new THREE.MeshStandardMaterial({
            color: 0x456e75,
            roughness: 0.72,
            metalness: 0.08,
            side: THREE.DoubleSide,
        });
        const roofRibMat = new THREE.MeshStandardMaterial({ color: 0x7b5c3e, roughness: 0.78 });
        const brassMat = new THREE.MeshStandardMaterial({
            color: 0xd8b15f,
            roughness: 0.32,
            metalness: 0.72,
        });
        const benchMat = new THREE.MeshStandardMaterial({ color: 0x9c7450, roughness: 0.85 });
        const teapotMat = new THREE.MeshStandardMaterial({ color: 0x526b6e, roughness: 0.4 });
        const cordMat = new THREE.MeshStandardMaterial({ color: 0xd9cdb2 });
        const tagMat = new THREE.MeshStandardMaterial({ color: 0xe38866, roughness: 0.75 });

        this.mats.push(
            stonePlinthMat,
            stoneTrimMat,
            darkWoodMat,
            roofSlateMat,
            roofRibMat,
            brassMat,
            benchMat,
            teapotMat,
            cordMat,
            tagMat,
        );

        // Two-tiered circular stone foundation embedded cleanly into hilltop
        const lowerPlinthGeo = new THREE.CylinderGeometry(
            PAVILION_RADIUS + 0.25,
            PAVILION_RADIUS + 0.45,
            0.75,
            28,
        );
        const lowerPlinth = new THREE.Mesh(lowerPlinthGeo, stoneTrimMat);
        lowerPlinth.position.y = -0.45;
        lowerPlinth.receiveShadow = true;
        lowerPlinth.castShadow = true;
        this.group.add(lowerPlinth);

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
        this.group.add(upperPlinth);

        // Stone front step facing the winding downhill path
        const frontStepGeo = new THREE.CylinderGeometry(0.95, 1.05, 0.16, 16);
        const frontStep = new THREE.Mesh(frontStepGeo, stonePlinthMat);
        frontStep.position.set(0.62, -0.14, 2.55);
        frontStep.scale.set(1.15, 1, 0.65);
        frontStep.receiveShadow = true;
        this.group.add(frontStep);

        this.geos.push(lowerPlinthGeo, upperPlinthGeo, frontStepGeo);

        // 6 slender dark timber columns around the perimeter
        const colRadius = 2.02;
        const colHeight = 2.42;
        const colAngles = [0.35, 1.38, 2.42, 3.46, 4.5, 5.54];
        const postGeo = new THREE.CylinderGeometry(0.085, 0.105, colHeight, 10);
        const padGeo = new THREE.CylinderGeometry(0.15, 0.17, 0.12, 10);
        this.geos.push(postGeo, padGeo);

        for (const ang of colAngles) {
            const post = new THREE.Mesh(postGeo, darkWoodMat);
            post.position.set(Math.cos(ang) * colRadius, colHeight / 2, Math.sin(ang) * colRadius);
            post.castShadow = true;
            post.receiveShadow = true;
            this.group.add(post);

            const basePad = new THREE.Mesh(padGeo, stoneTrimMat);
            basePad.position.set(Math.cos(ang) * colRadius, 0.06, Math.sin(ang) * colRadius);
            this.group.add(basePad);
        }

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
        roofGroup.add(roofMesh);

        const innerRimGeo = new THREE.TorusGeometry(colRadius, 0.075, 8, 24);
        const innerRim = new THREE.Mesh(innerRimGeo, darkWoodMat);
        innerRim.rotation.x = Math.PI / 2;
        innerRim.position.y = 0.06;
        roofGroup.add(innerRim);

        const ribLen = Math.hypot(roofRimRadius + 0.04, roofPeakH);
        const ribGeo = new THREE.CylinderGeometry(0.032, 0.042, ribLen, 6);
        const upVec = new THREE.Vector3(0, 1, 0);
        const dirVec = new THREE.Vector3();

        for (let i = 0; i < 8; i++) {
            const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
            const rib = new THREE.Mesh(ribGeo, roofRibMat);
            rib.position.set(
                Math.cos(ang) * (roofRimRadius * 0.5),
                roofPeakH * 0.46,
                Math.sin(ang) * (roofRimRadius * 0.5),
            );
            dirVec
                .set(-Math.cos(ang) * roofRimRadius, roofPeakH, -Math.sin(ang) * roofRimRadius)
                .normalize();
            rib.quaternion.setFromUnitVectors(upVec, dirVec);
            rib.castShadow = true;
            roofGroup.add(rib);
        }

        const finialBaseGeo = new THREE.CylinderGeometry(0.24, 0.34, 0.14, 12);
        const finialBase = new THREE.Mesh(finialBaseGeo, brassMat);
        finialBase.position.y = roofPeakH + 0.02;
        roofGroup.add(finialBase);

        const finialOrbGeo = new THREE.SphereGeometry(0.18, 14, 12);
        const finialOrb = new THREE.Mesh(finialOrbGeo, brassMat);
        finialOrb.position.y = roofPeakH + 0.2;
        finialOrb.castShadow = true;
        roofGroup.add(finialOrb);

        this.geos.push(roofGeo, innerRimGeo, ribGeo, finialBaseGeo, finialOrbGeo);

        // Cozy low tea-house bench inside the pavilion
        const pavBenchGroup = new THREE.Group();
        pavBenchGroup.position.set(-0.75, 0, -0.55);
        pavBenchGroup.rotation.y = 0.55;

        const benchSeatGeo = new THREE.BoxGeometry(1.55, 0.1, 0.52);
        const benchSeat = new THREE.Mesh(benchSeatGeo, benchMat);
        benchSeat.position.y = 0.38;
        benchSeat.castShadow = true;
        benchSeat.receiveShadow = true;
        pavBenchGroup.add(benchSeat);

        const benchLegGeo = new THREE.BoxGeometry(0.1, 0.38, 0.44);
        for (const lx of [-0.55, 0.55]) {
            const leg = new THREE.Mesh(benchLegGeo, darkWoodMat);
            leg.position.set(lx, 0.19, 0);
            leg.castShadow = true;
            pavBenchGroup.add(leg);
        }

        const teapotGeo = new THREE.SphereGeometry(0.11, 10, 8);
        const teapot = new THREE.Mesh(teapotGeo, teapotMat);
        teapot.scale.set(1.1, 0.85, 1.1);
        teapot.position.set(-0.55, 0.51, 0);
        pavBenchGroup.add(teapot);
        this.group.add(pavBenchGroup);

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
        bellCup.castShadow = true;
        this.windBellPivot.add(bellCup);

        const bellTagGeo = new THREE.BoxGeometry(0.08, 0.28, 0.012);
        const bellTag = new THREE.Mesh(bellTagGeo, tagMat);
        bellTag.position.y = -0.78;
        this.windBellPivot.add(bellTag);

        this.geos.push(benchSeatGeo, benchLegGeo, teapotGeo, bellCordGeo, bellCupGeo, bellTagGeo);
    }

    public ringBell(impulse = 4.2): void {
        this.windBellVel = impulse;
    }

    public update(dt: number, elapsedTime: number): void {
        const bellRest = Math.sin(elapsedTime * 1.3) * 0.04;
        this.windBellVel += (-12.0 * (this.windBellSwing - bellRest) - 2.2 * this.windBellVel) * dt;
        this.windBellSwing += this.windBellVel * dt;
        this.windBellPivot.rotation.z = this.windBellSwing;
        this.windBellPivot.rotation.x = this.windBellSwing * 0.45;
    }

    public dispose(): void {
        for (const g of this.geos) g.dispose();
        for (const m of this.mats) m.dispose();
    }
}