import * as THREE from 'three';

export type ForestShrineVariant = 'Timber' | 'Mossy Stone' | 'Vermilion';

export interface ForestShrineOptions {
    readonly variant?: ForestShrineVariant;
    readonly seed?: number;
    readonly useOwnLight?: boolean;
}

const POINT_LIGHT_SCALE = 2.4;

export class ForestShrine {
    public readonly group = new THREE.Group();

    private readonly bellPivot = new THREE.Group();
    private readonly shidePivots: { readonly pivot: THREE.Group; readonly phase: number }[] = [];
    private readonly orbMat: THREE.MeshStandardMaterial;
    private readonly light: THREE.PointLight | null;
    private readonly geos: THREE.BufferGeometry[] = [];
    private readonly mats: THREE.Material[] = [];

    private readonly phase: number;
    private blessed = false;
    private pulse = 0;
    private bellSwing = 0;
    private bellVel = 0;
    private currentLightIntensity = 0.85 * POINT_LIGHT_SCALE;

    constructor(options: ForestShrineOptions = {}) {
        const variant = options.variant ?? 'Timber';
        const seed = options.seed ?? 1.0;
        this.phase = seed * 1.9;

        const isStone = variant === 'Mossy Stone';
        const isVermilion = variant === 'Vermilion';

        const stoneMat = new THREE.MeshStandardMaterial({
            color: isStone ? 0xaab0a0 : 0xcfc9ba,
            roughness: 0.92,
        });
        const stoneTrimMat = new THREE.MeshStandardMaterial({
            color: isStone ? 0x86917d : 0xb2ac9e,
            roughness: 0.94,
        });
        const bodyMat = new THREE.MeshStandardMaterial({
            color: isStone ? 0x99a08f : isVermilion ? 0xb84a39 : 0x674a35,
            roughness: isStone ? 0.92 : 0.82,
        });
        const wallMat = new THREE.MeshStandardMaterial({
            color: isStone ? 0xb5baab : 0xeee5d2,
            roughness: 0.88,
        });
        const roofMat = new THREE.MeshStandardMaterial({
            color: isStone ? 0x677568 : isVermilion ? 0x3b434a : 0x456e75,
            roughness: 0.76,
            metalness: 0.06,
        });
        const ropeMat = new THREE.MeshStandardMaterial({ color: 0xd6c08c, roughness: 0.92 });
        const paperMat = new THREE.MeshStandardMaterial({
            color: 0xfaf7ef,
            roughness: 0.8,
            side: THREE.DoubleSide,
        });
        const brassMat = new THREE.MeshStandardMaterial({
            color: 0xdcb45c,
            roughness: 0.3,
            metalness: 0.72,
        });
        const cordMat = new THREE.MeshStandardMaterial({
            color: isVermilion ? 0xe8dfd0 : 0xc65341,
            roughness: 0.82,
        });
        this.orbMat = new THREE.MeshStandardMaterial({
            color: 0xffecc2,
            emissive: 0xffb347,
            emissiveIntensity: 0.7,
            roughness: 0.25,
        });
        this.mats.push(
            stoneMat,
            stoneTrimMat,
            bodyMat,
            wallMat,
            roofMat,
            ropeMat,
            paperMat,
            brassMat,
            cordMat,
            this.orbMat,
        );

        // 1. Two-tier stepped stone foundation + front offering step
        const baseGeo = new THREE.BoxGeometry(1.52, 0.24, 1.38);
        const base = new THREE.Mesh(baseGeo, stoneTrimMat);
        base.position.y = 0.06;
        base.castShadow = true;
        base.receiveShadow = true;
        this.group.add(base);

        const plinthGeo = new THREE.BoxGeometry(1.24, 0.2, 1.12);
        const plinth = new THREE.Mesh(plinthGeo, stoneMat);
        plinth.position.y = 0.28;
        plinth.castShadow = true;
        plinth.receiveShadow = true;
        this.group.add(plinth);

        const stepGeo = new THREE.BoxGeometry(0.76, 0.12, 0.34);
        const step = new THREE.Mesh(stepGeo, stoneMat);
        step.position.set(0, 0.14, 0.74);
        step.castShadow = true;
        step.receiveShadow = true;
        this.group.add(step);
        this.geos.push(baseGeo, plinthGeo, stepGeo);

        // 2. Hokora sanctuary alcove + 4 corner pillars
        const backGeo = new THREE.BoxGeometry(0.86, 0.92, 0.62);
        const back = new THREE.Mesh(backGeo, wallMat);
        back.position.set(0, 0.84, -0.14);
        back.castShadow = true;
        back.receiveShadow = true;
        this.group.add(back);

        const frameGeo = new THREE.BoxGeometry(0.96, 0.1, 0.92);
        const floorFrame = new THREE.Mesh(frameGeo, bodyMat);
        floorFrame.position.set(0, 0.42, 0.02);
        floorFrame.castShadow = true;
        this.group.add(floorFrame);

        const postGeo = new THREE.CylinderGeometry(0.055, 0.065, 1.04, 8);
        for (const [px, pz] of [
            [-0.42, 0.4],
            [0.42, 0.4],
            [-0.42, -0.4],
            [0.42, -0.4],
        ] as const) {
            const post = new THREE.Mesh(postGeo, bodyMat);
            post.position.set(px, 0.94, pz);
            post.castShadow = true;
            post.receiveShadow = true;
            this.group.add(post);
        }

        const lintelGeo = new THREE.BoxGeometry(1.16, 0.1, 0.1);
        const lintel = new THREE.Mesh(lintelGeo, bodyMat);
        lintel.position.set(0, 1.42, 0.4);
        lintel.castShadow = true;
        this.group.add(lintel);
        this.geos.push(backGeo, frameGeo, postGeo, lintelGeo);

        // 3. Sweeping gabled shrine roof with upturned eaves & brass ridge caps
        const roofGroup = new THREE.Group();
        roofGroup.position.set(0, 1.46, 0.0);
        this.group.add(roofGroup);

        const slopeGeo = new THREE.BoxGeometry(1.12, 0.1, 1.54);
        for (const side of [-1, 1] as const) {
            const slope = new THREE.Mesh(slopeGeo, roofMat);
            slope.position.set(side * 0.46, 0.24, 0.02);
            slope.rotation.z = -side * 0.48;
            slope.castShadow = true;
            slope.receiveShadow = true;
            slope.userData.winterRoof = 'gable';
            roofGroup.add(slope);

            // Upturned eave lip
            const lipGeo = new THREE.BoxGeometry(0.24, 0.08, 1.58);
            const lip = new THREE.Mesh(lipGeo, roofMat);
            lip.position.set(side * 0.96, 0.02, 0.02);
            lip.rotation.z = -side * 0.18;
            lip.castShadow = true;
            lip.userData.winterRoof = 'gable';
            roofGroup.add(lip);
            this.geos.push(lipGeo);
        }

        const ridgeGeo = new THREE.BoxGeometry(0.18, 0.15, 1.66);
        const ridge = new THREE.Mesh(ridgeGeo, bodyMat);
        ridge.position.set(0, 0.54, 0.02);
        ridge.castShadow = true;
        ridge.userData.winterRoof = 'gable';
        roofGroup.add(ridge);

        const capGeo = new THREE.BoxGeometry(0.21, 0.17, 0.12);
        for (const rz of [-0.82, 0.86]) {
            const cap = new THREE.Mesh(capGeo, brassMat);
            cap.position.set(0, 0.56, rz);
            roofGroup.add(cap);
        }
        this.geos.push(slopeGeo, ridgeGeo, capGeo);

        // 4. Shimenawa rope & 3 fluttering paper shide streamers across front lintel
        const ropeCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(-0.46, 1.38, 0.46),
            new THREE.Vector3(0, 1.31, 0.48),
            new THREE.Vector3(0.46, 1.38, 0.46),
        ]);
        const ropeGeo = new THREE.TubeGeometry(ropeCurve, 12, 0.036, 7, false);
        const rope = new THREE.Mesh(ropeGeo, ropeMat);
        rope.castShadow = true;
        this.group.add(rope);

        const shideGeo = new THREE.PlaneGeometry(0.08, 0.22, 1, 2);
        shideGeo.translate(0, -0.11, 0);
        this.geos.push(ropeGeo, shideGeo);
        for (let i = 0; i < 3; i++) {
            const sx = (i - 1) * 0.26;
            const sy = i === 1 ? 1.3 : 1.34;
            const sp = new THREE.Group();
            sp.position.set(sx, sy, 0.48);
            const shide = new THREE.Mesh(shideGeo, paperMat);
            sp.add(shide);
            this.group.add(sp);
            this.shidePivots.push({ pivot: sp, phase: this.phase + i * 1.35 });
        }

        // 5. Hanging brass suzu bell & braided cord
        this.bellPivot.position.set(0, 1.34, 0.56);
        this.group.add(this.bellPivot);
        const bellGeo = new THREE.SphereGeometry(0.085, 10, 8);
        const bell = new THREE.Mesh(bellGeo, brassMat);
        bell.position.y = -0.12;
        bell.castShadow = true;
        this.bellPivot.add(bell);

        const cordGeo = new THREE.CylinderGeometry(0.022, 0.028, 0.42, 7);
        const cord = new THREE.Mesh(cordGeo, cordMat);
        cord.position.y = -0.38;
        this.bellPivot.add(cord);
        this.geos.push(bellGeo, cordGeo);

        // 6. Carved offering dish & warm amber spirit flame inside alcove
        const dishGeo = new THREE.CylinderGeometry(0.16, 0.11, 0.08, 10);
        const dish = new THREE.Mesh(dishGeo, stoneMat);
        dish.position.set(0, 0.51, 0.2);
        this.group.add(dish);

        const orbGeo = new THREE.SphereGeometry(0.082, 10, 8);
        const orb = new THREE.Mesh(orbGeo, this.orbMat);
        orb.position.set(0, 0.63, 0.2);
        this.group.add(orb);
        this.geos.push(dishGeo, orbGeo);

        if (options.useOwnLight !== false) {
            this.light = new THREE.PointLight(0xffbe66, 0.85 * POINT_LIGHT_SCALE, 7.0, 1.8);
            this.light.position.set(0, 0.85, 0.32);
            this.group.add(this.light);
        } else {
            this.light = null;
        }
    }

    public getLightIntensity(): number {
        return this.currentLightIntensity;
    }

    public pray(): void {
        this.blessed = true;
        this.pulse = 1.0;
        this.bellVel = 5.2;
    }

    public update(dt: number, elapsedTime: number, lanternBoost: number): void {
        if (this.pulse > 0) this.pulse = Math.max(0, this.pulse - dt * 1.1);

        // Damped bell swing
        const rest = Math.sin(elapsedTime * 1.4 + this.phase) * 0.03;
        this.bellVel += (-18.0 * (this.bellSwing - rest) - 2.6 * this.bellVel) * dt;
        this.bellSwing += this.bellVel * dt;
        this.bellPivot.rotation.z = this.bellSwing;
        this.bellPivot.rotation.x = Math.abs(this.bellSwing) * 0.35;

        // Fluttering paper shide streamers
        for (const s of this.shidePivots) {
            s.pivot.rotation.x = 0.08 + Math.sin(elapsedTime * 2.4 + s.phase) * 0.14;
            s.pivot.rotation.z = Math.cos(elapsedTime * 1.8 + s.phase) * 0.1;
        }

        const flicker = 0.92 + 0.08 * Math.sin(elapsedTime * 4.6 + this.phase);
        const baseGlow = this.blessed ? 1.35 : 0.72;
        const targetEmissive = (baseGlow + lanternBoost * 0.5 + this.pulse * 1.6) * flicker;
        const targetLight =
            (baseGlow * 0.85 + lanternBoost * 0.75 + this.pulse * 1.5) * flicker * POINT_LIGHT_SCALE;

        this.orbMat.emissiveIntensity = THREE.MathUtils.lerp(
            this.orbMat.emissiveIntensity,
            targetEmissive,
            Math.min(1, dt * 6),
        );
        this.currentLightIntensity = THREE.MathUtils.lerp(
            this.currentLightIntensity,
            targetLight,
            Math.min(1, dt * 6),
        );
        if (this.light) {
            this.light.intensity = this.currentLightIntensity;
        }
    }

    public dispose(): void {
        for (const g of this.geos) g.dispose();
        for (const m of this.mats) m.dispose();
    }
}
