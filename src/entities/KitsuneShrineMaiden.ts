import * as THREE from 'three';
import type { DetailTier as GraphicsQuality } from '../ui/SettingsDrawer';

const ORBIT_WISP_COUNT = 14;

/**
 * Spectral greenish-blue Shrine Maiden wearing a sculpted porcelain Kitsune mask,
 * flowing furisode sleeves, three articulated fox tails, a celestial hagoromo shawl,
 * a Kagura Suzu bell wand, a rotating ground spirit seal, and orbiting spirit wisps.
 *
 * All meshes stay `visible = true` (scaled to 0.0001 at opacity 0 when dormant) and
 * `auraLight` stays permanently on `scene` at intensity 0 so shader programs compile
 * once at boot with zero mid-frame hitching.
 */
export class KitsuneShrineMaiden {
    public readonly group = new THREE.Group();

    private readonly scene: THREE.Scene;
    private readonly bodyPivot = new THREE.Group();
    private readonly torsoPivot = new THREE.Group();
    private readonly headPivot = new THREE.Group();
    private readonly leftArmPivot = new THREE.Group();
    private readonly rightArmPivot = new THREE.Group();
    private readonly suzuPivot = new THREE.Group();
    private readonly hagoromoGroup = new THREE.Group();
    private readonly ribbonL = new THREE.Group();
    private readonly ribbonR = new THREE.Group();
    private readonly tailPivots: THREE.Group[] = [];
    private readonly tailTipPivots: THREE.Group[] = [];
    private readonly sealGroup = new THREE.Group();
    private readonly sealOuter: THREE.Mesh;
    private readonly sealInner: THREE.Mesh;
    private readonly wispMesh: THREE.InstancedMesh;
    private readonly wispDummy = new THREE.Object3D();
    private readonly auraLight: THREE.PointLight;

    private readonly spiritMat: THREE.MeshStandardMaterial;
    private readonly hakamaMat: THREE.MeshStandardMaterial;
    private readonly trimMat: THREE.MeshStandardMaterial;
    private readonly tailMat: THREE.MeshStandardMaterial;
    private readonly tailTipMat: THREE.MeshBasicMaterial;
    private readonly maskMat: THREE.MeshStandardMaterial;
    private readonly markMat: THREE.MeshBasicMaterial;
    private readonly goldMat: THREE.MeshStandardMaterial;
    private readonly sealMat: THREE.MeshBasicMaterial;
    private readonly wispMat: THREE.MeshBasicMaterial;
    private readonly geos: THREE.BufferGeometry[] = [];
    private readonly mats: THREE.Material[] = [];

    private active = false;

    constructor(scene: THREE.Scene) {
        this.scene = scene;
        // Keep visible = true at scale 0.0001 / opacity 0 so all materials compile at boot.
        this.group.visible = true;
        this.group.scale.setScalar(0.0001);
        this.group.add(this.bodyPivot, this.sealGroup);

        // --- Materials ---
        this.spiritMat = new THREE.MeshStandardMaterial({
            color: 0xb6fff6,
            emissive: 0x3ce6cc,
            emissiveIntensity: 0.72,
            transparent: true,
            opacity: 0.0,
            roughness: 0.32,
            depthWrite: false,
            side: THREE.DoubleSide,
            forceSinglePass: true,
        });
        this.hakamaMat = new THREE.MeshStandardMaterial({
            color: 0x45c8be,
            emissive: 0x1e8f8d,
            emissiveIntensity: 0.62,
            transparent: true,
            opacity: 0.0,
            roughness: 0.38,
            depthWrite: false,
            side: THREE.DoubleSide,
            forceSinglePass: true,
        });
        this.trimMat = new THREE.MeshStandardMaterial({
            color: 0xff7b6b,
            emissive: 0xe64b3c,
            emissiveIntensity: 0.55,
            transparent: true,
            opacity: 0.0,
            roughness: 0.35,
            depthWrite: false,
            side: THREE.DoubleSide,
            forceSinglePass: true,
        });
        this.tailMat = new THREE.MeshStandardMaterial({
            color: 0x8efcf0,
            emissive: 0x35d9c6,
            emissiveIntensity: 0.78,
            transparent: true,
            opacity: 0.0,
            roughness: 0.3,
            depthWrite: false,
        });
        this.tailTipMat = new THREE.MeshBasicMaterial({
            color: 0xeafffd,
            transparent: true,
            opacity: 0.0,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
        });
        this.maskMat = new THREE.MeshStandardMaterial({
            color: 0xf7fffe,
            emissive: 0xaefaf0,
            emissiveIntensity: 0.42,
            transparent: true,
            opacity: 0.0,
            roughness: 0.24,
        });
        this.markMat = new THREE.MeshBasicMaterial({
            color: 0xff5a4a,
            transparent: true,
            opacity: 0.0,
        });
        this.goldMat = new THREE.MeshStandardMaterial({
            color: 0xffe49c,
            emissive: 0xf0ba54,
            emissiveIntensity: 0.65,
            transparent: true,
            opacity: 0.0,
            roughness: 0.25,
            metalness: 0.35,
        });
        this.sealMat = new THREE.MeshBasicMaterial({
            color: 0x7cf7e4,
            transparent: true,
            opacity: 0.0,
            depthWrite: false,
            side: THREE.DoubleSide,
            forceSinglePass: true,
            blending: THREE.AdditiveBlending,
        });
        this.wispMat = new THREE.MeshBasicMaterial({
            color: 0xb0fff4,
            transparent: true,
            opacity: 0.0,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
        });
        this.mats.push(
            this.spiritMat,
            this.hakamaMat,
            this.trimMat,
            this.tailMat,
            this.tailTipMat,
            this.maskMat,
            this.markMat,
            this.goldMat,
            this.sealMat,
            this.wispMat,
        );

        // --- 1. Flowing Pleated Hakama Skirt ---
        const hakamaProfile = [
            new THREE.Vector2(0.46, 0.0),
            new THREE.Vector2(0.42, 0.16),
            new THREE.Vector2(0.36, 0.36),
            new THREE.Vector2(0.28, 0.62),
            new THREE.Vector2(0.20, 0.86),
            new THREE.Vector2(0.18, 0.90),
        ];
        const hakamaGeo = new THREE.LatheGeometry(hakamaProfile, 28);
        const hPos = hakamaGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < hPos.count; i++) {
            const vx = hPos.getX(i);
            const vy = hPos.getY(i);
            const vz = hPos.getZ(i);
            const r = Math.hypot(vx, vz);
            if (r > 0.01) {
                const ang = Math.atan2(vz, vx);
                const pleat = 1 + Math.sin(ang * 10) * 0.032 * (1 - vy / 0.92);
                hPos.setXYZ(i, vx * pleat, vy, vz * pleat);
            }
        }
        hakamaGeo.computeVertexNormals();
        this.bodyPivot.add(new THREE.Mesh(hakamaGeo, this.hakamaMat));

        // Inner ethereal mist under-veil
        const veilProfile = [
            new THREE.Vector2(0.32, -0.06),
            new THREE.Vector2(0.24, 0.25),
            new THREE.Vector2(0.17, 0.68),
        ];
        const veilGeo = new THREE.LatheGeometry(veilProfile, 16);
        this.bodyPivot.add(new THREE.Mesh(veilGeo, this.spiritMat));

        // --- 2. Upper Miko Kosode Torso, Eri Collar & Obi Bow ---
        this.torsoPivot.position.set(0, 0.88, 0);
        this.bodyPivot.add(this.torsoPivot);

        const torsoProfile = [
            new THREE.Vector2(0.19, 0.0),
            new THREE.Vector2(0.20, 0.14),
            new THREE.Vector2(0.165, 0.34),
            new THREE.Vector2(0.14, 0.46),
            new THREE.Vector2(0.10, 0.50),
        ];
        const torsoGeo = new THREE.LatheGeometry(torsoProfile, 18);
        this.torsoPivot.add(new THREE.Mesh(torsoGeo, this.spiritMat));

        // Vermilion V-neck collar (eri)
        const collarGeo = new THREE.TorusGeometry(0.115, 0.016, 8, 20, Math.PI * 1.15);
        const collar = new THREE.Mesh(collarGeo, this.trimMat);
        collar.position.set(0, 0.45, 0.055);
        collar.rotation.set(Math.PI * 0.36, 0, Math.PI * 0.92);
        this.torsoPivot.add(collar);

        // Obi sash + front cord + rear decorative bow
        const obiGeo = new THREE.CylinderGeometry(0.195, 0.208, 0.14, 20);
        const obi = new THREE.Mesh(obiGeo, this.trimMat);
        obi.position.y = 0.03;
        this.torsoPivot.add(obi);

        const obijimeGeo = new THREE.TorusGeometry(0.203, 0.012, 8, 24);
        obijimeGeo.rotateX(Math.PI / 2);
        const obijime = new THREE.Mesh(obijimeGeo, this.goldMat);
        obijime.position.y = 0.03;
        this.torsoPivot.add(obijime);

        const bowLoopGeo = new THREE.TorusGeometry(0.085, 0.026, 8, 16);
        for (const side of [-1, 1] as const) {
            const loop = new THREE.Mesh(bowLoopGeo, this.trimMat);
            loop.position.set(side * 0.075, 0.04, -0.21);
            loop.rotation.set(0.22, side * 0.38, side * 0.25);
            loop.scale.set(1.15, 0.72, 0.6);
            this.torsoPivot.add(loop);
        }

        // --- 3. Sculpted Draped Furisode Sleeves + Kagura Suzu Bell Wand ---
        const sleeveProfile = [
            new THREE.Vector2(0.055, 0.0),
            new THREE.Vector2(0.085, -0.10),
            new THREE.Vector2(0.125, -0.28),
            new THREE.Vector2(0.145, -0.46),
            new THREE.Vector2(0.11, -0.52),
        ];
        const sleeveGeo = new THREE.LatheGeometry(sleeveProfile, 14);
        sleeveGeo.scale(0.68, 1.0, 1.38);

        const handGeo = new THREE.SphereGeometry(0.042, 10, 8);
        const cuffTrimGeo = new THREE.TorusGeometry(0.068, 0.01, 6, 16);
        cuffTrimGeo.rotateX(Math.PI / 2);

        const buildArm = (side: -1 | 1, pivot: THREE.Group): void => {
            pivot.position.set(side * 0.195, 0.38, 0.01);
            pivot.rotation.z = side * 0.22;
            const sleeve = new THREE.Mesh(sleeveGeo, this.spiritMat);
            sleeve.position.set(side * 0.02, 0, 0.02);
            const cuff = new THREE.Mesh(cuffTrimGeo, this.trimMat);
            cuff.position.set(side * 0.03, -0.34, 0.08);
            const hand = new THREE.Mesh(handGeo, this.maskMat);
            hand.position.set(side * 0.03, -0.36, 0.09);
            pivot.add(sleeve, cuff, hand);
            this.torsoPivot.add(pivot);
        };
        buildArm(-1, this.leftArmPivot);
        buildArm(1, this.rightArmPivot);

        // Sacred Kagura Suzu (Shrine Maiden Bell Wand) in right hand
        this.suzuPivot.position.set(0.03, -0.36, 0.11);
        this.suzuPivot.rotation.set(0.55, 0, -0.12);
        this.rightArmPivot.add(this.suzuPivot);

        const handleGeo = new THREE.CylinderGeometry(0.012, 0.014, 0.34, 8);
        const handle = new THREE.Mesh(handleGeo, this.trimMat);
        handle.position.y = 0.06;
        this.suzuPivot.add(handle);

        const bellGeo = new THREE.SphereGeometry(0.026, 8, 8);
        const tierOffsets = [
            { y: 0.20, r: 0.062, count: 5 },
            { y: 0.255, r: 0.044, count: 4 },
            { y: 0.30, r: 0.022, count: 3 },
        ];
        for (const tier of tierOffsets) {
            for (let i = 0; i < tier.count; i++) {
                const a = (i / tier.count) * Math.PI * 2;
                const bell = new THREE.Mesh(bellGeo, this.goldMat);
                bell.position.set(Math.cos(a) * tier.r, tier.y, Math.sin(a) * tier.r);
                this.suzuPivot.add(bell);
            }
        }
        const streamerGeo = new THREE.PlaneGeometry(0.036, 0.32, 1, 4);
        streamerGeo.translate(0, -0.16, 0);
        const stA = new THREE.Mesh(streamerGeo, this.trimMat);
        stA.position.set(-0.012, -0.1, 0);
        stA.rotation.z = 0.08;
        const stB = new THREE.Mesh(streamerGeo, this.spiritMat);
        stB.position.set(0.012, -0.1, -0.01);
        stB.rotation.z = -0.08;
        this.suzuPivot.add(stA, stB);

        // --- 4. Celestial Hagoromo Ribbon Halo & Shoulder Streamers ---
        const hagoromoCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(-0.34, 0.18, 0.06),
            new THREE.Vector3(-0.42, 0.42, -0.10),
            new THREE.Vector3(-0.24, 0.68, -0.22),
            new THREE.Vector3(0.0, 0.78, -0.25),
            new THREE.Vector3(0.24, 0.68, -0.22),
            new THREE.Vector3(0.42, 0.42, -0.10),
            new THREE.Vector3(0.34, 0.18, 0.06),
        ]);
        const hagoromoGeo = new THREE.TubeGeometry(hagoromoCurve, 32, 0.022, 6, false);
        this.hagoromoGroup.add(new THREE.Mesh(hagoromoGeo, this.spiritMat));
        this.torsoPivot.add(this.hagoromoGroup);

        const ribbonGeo = new THREE.PlaneGeometry(0.085, 0.96, 1, 8);
        ribbonGeo.translate(0, -0.48, 0);
        this.ribbonL.position.set(-0.33, 0.22, 0.02);
        this.ribbonL.add(new THREE.Mesh(ribbonGeo, this.spiritMat));
        this.ribbonR.position.set(0.33, 0.22, 0.02);
        this.ribbonR.add(new THREE.Mesh(ribbonGeo, this.spiritMat));
        this.torsoPivot.add(this.ribbonL, this.ribbonR);

        // --- 5. Three Articulated Spectral Fox Tails ---
        const tailBaseProfile = [
            new THREE.Vector2(0.032, 0.0),
            new THREE.Vector2(0.085, 0.18),
            new THREE.Vector2(0.115, 0.42),
            new THREE.Vector2(0.085, 0.64),
        ];
        const tailBaseGeo = new THREE.LatheGeometry(tailBaseProfile, 12);
        const tailTipProfile = [
            new THREE.Vector2(0.082, 0.0),
            new THREE.Vector2(0.065, 0.14),
            new THREE.Vector2(0.03, 0.28),
            new THREE.Vector2(0.008, 0.36),
        ];
        const tailTipGeo = new THREE.LatheGeometry(tailTipProfile, 12);

        const tailAngles = [-0.52, 0, 0.52];
        for (let i = 0; i < 3; i++) {
            const pivot = new THREE.Group();
            pivot.position.set(tailAngles[i]! * 0.14, 0.78, -0.22);
            pivot.rotation.set(-0.92, tailAngles[i]!, tailAngles[i]! * 0.35);
            const baseMesh = new THREE.Mesh(tailBaseGeo, this.tailMat);
            pivot.add(baseMesh);

            const tipPivot = new THREE.Group();
            tipPivot.position.set(0, 0.62, 0);
            tipPivot.rotation.x = 0.32;
            const tipMesh = new THREE.Mesh(tailTipGeo, this.tailTipMat);
            tipPivot.add(tipMesh);
            pivot.add(tipPivot);

            this.bodyPivot.add(pivot);
            this.tailPivots.push(pivot);
            this.tailTipPivots.push(tipPivot);
        }

        // --- 6. Head, Layered Flowing Hair & Sculpted Kitsune Mask ---
        this.headPivot.position.set(0, 0.58, 0.02);
        this.torsoPivot.add(this.headPivot);

        const headGeo = new THREE.SphereGeometry(0.155, 18, 16);
        const head = new THREE.Mesh(headGeo, this.spiritMat);
        head.scale.set(0.96, 1.02, 0.96);
        this.headPivot.add(head);

        // Long layered spectral hair (back drape + twin side locks + mizuhiki tie)
        const hairProfile = [
            new THREE.Vector2(0.23, -0.62),
            new THREE.Vector2(0.21, -0.34),
            new THREE.Vector2(0.18, -0.08),
            new THREE.Vector2(0.16, 0.08),
            new THREE.Vector2(0.025, 0.16),
        ];
        const hairGeo = new THREE.LatheGeometry(hairProfile, 18, Math.PI * 0.22, Math.PI * 1.56);
        const hair = new THREE.Mesh(hairGeo, this.hakamaMat);
        hair.position.set(0, 0.02, -0.02);
        hair.rotation.y = Math.PI;
        this.headPivot.add(hair);

        const sideLockGeo = new THREE.CylinderGeometry(0.032, 0.012, 0.38, 8);
        for (const side of [-1, 1] as const) {
            const lock = new THREE.Mesh(sideLockGeo, this.hakamaMat);
            lock.position.set(side * 0.135, -0.14, 0.045);
            lock.rotation.z = side * 0.12;
            this.headPivot.add(lock);
        }

        const hairTieGeo = new THREE.TorusGeometry(0.068, 0.014, 8, 16);
        const hairTie = new THREE.Mesh(hairTieGeo, this.trimMat);
        hairTie.position.set(0, -0.16, -0.18);
        hairTie.rotation.x = 0.3;
        this.headPivot.add(hairTie);

        // Sculpted Porcelain Kitsune Mask
        const maskGroup = new THREE.Group();
        maskGroup.position.set(0, 0.01, 0.132);
        this.headPivot.add(maskGroup);

        const maskBaseGeo = new THREE.SphereGeometry(
            0.145,
            18,
            14,
            -Math.PI * 0.5,
            Math.PI,
            0,
            Math.PI,
        );
        const maskBase = new THREE.Mesh(maskBaseGeo, this.maskMat);
        maskBase.scale.set(1.02, 1.12, 0.54);
        maskGroup.add(maskBase);

        // Tapered fox muzzle (non-zero radiusTop for r169 ConeGeometry rule)
        const snoutGeo = new THREE.CylinderGeometry(0.014, 0.068, 0.15, 6);
        snoutGeo.rotateX(Math.PI / 2);
        const snout = new THREE.Mesh(snoutGeo, this.maskMat);
        snout.position.set(0, -0.038, 0.088);
        snout.scale.set(1.0, 0.85, 1.0);
        maskGroup.add(snout);

        const noseTipGeo = new THREE.SphereGeometry(0.016, 8, 8);
        const noseTip = new THREE.Mesh(noseTipGeo, this.markMat);
        noseTip.position.set(0, -0.038, 0.165);
        maskGroup.add(noseTip);

        // Tall fox ears with vermilion inner hollows & golden ear tassels
        const earGeo = new THREE.CylinderGeometry(0.01, 0.056, 0.19, 5);
        const earInnerGeo = new THREE.CylinderGeometry(0.008, 0.032, 0.13, 5);
        const tasselGeo = new THREE.CylinderGeometry(0.008, 0.016, 0.09, 6);
        const eyeGeo = new THREE.BoxGeometry(0.052, 0.011, 0.012);
        const cheekMarkGeo = new THREE.BoxGeometry(0.038, 0.008, 0.008);

        for (const side of [-1, 1] as const) {
            const ear = new THREE.Mesh(earGeo, this.maskMat);
            ear.position.set(side * 0.088, 0.175, 0.008);
            ear.rotation.z = -side * 0.2;
            maskGroup.add(ear);

            const inner = new THREE.Mesh(earInnerGeo, this.markMat);
            inner.position.set(side * 0.088, 0.168, 0.025);
            inner.rotation.z = -side * 0.2;
            maskGroup.add(inner);

            const tassel = new THREE.Mesh(tasselGeo, this.goldMat);
            tassel.position.set(side * 0.145, 0.04, 0.01);
            tassel.rotation.z = side * 0.15;
            maskGroup.add(tassel);

            // Slanted vermilion kitsune eye slits
            const eye = new THREE.Mesh(eyeGeo, this.markMat);
            eye.position.set(side * 0.054, 0.016, 0.074);
            eye.rotation.z = side * 0.28;
            maskGroup.add(eye);

            // Traditional cheek markings
            const cheekA = new THREE.Mesh(cheekMarkGeo, this.markMat);
            cheekA.position.set(side * 0.088, -0.025, 0.055);
            cheekA.rotation.set(0, side * 0.45, -side * 0.18);
            maskGroup.add(cheekA);

            const cheekB = new THREE.Mesh(cheekMarkGeo, this.markMat);
            cheekB.position.set(side * 0.084, -0.048, 0.052);
            cheekB.rotation.set(0, side * 0.45, -side * 0.28);
            maskGroup.add(cheekB);
        }

        // Forehead crimson crest
        const browGeo = new THREE.OctahedronGeometry(0.02, 0);
        const brow = new THREE.Mesh(browGeo, this.markMat);
        brow.scale.set(0.68, 1.35, 0.4);
        brow.position.set(0, 0.078, 0.076);
        maskGroup.add(brow);

        // --- 7. Rotating Ground Spirit Seal ---
        const sealOuterGeo = new THREE.RingGeometry(0.62, 0.72, 36);
        sealOuterGeo.rotateX(-Math.PI / 2);
        this.sealOuter = new THREE.Mesh(sealOuterGeo, this.sealMat);
        this.sealOuter.position.y = 0.04;

        const sealInnerGeo = new THREE.RingGeometry(0.32, 0.36, 6);
        sealInnerGeo.rotateX(-Math.PI / 2);
        this.sealInner = new THREE.Mesh(sealInnerGeo, this.sealMat);
        this.sealInner.position.y = 0.045;
        this.sealGroup.add(this.sealOuter, this.sealInner);

        // --- 8. Orbiting Spirit Wisps (InstancedMesh) ---
        const wispGeo = new THREE.OctahedronGeometry(0.042, 1);
        this.wispMesh = new THREE.InstancedMesh(wispGeo, this.wispMat, ORBIT_WISP_COUNT);
        this.wispMesh.frustumCulled = false;
        this.wispMesh.renderOrder = 6;
        this.wispDummy.scale.set(0, 0, 0);
        this.wispDummy.updateMatrix();
        for (let i = 0; i < ORBIT_WISP_COUNT; i++) {
            this.wispMesh.setMatrixAt(i, this.wispDummy.matrix);
        }
        this.wispMesh.instanceMatrix.needsUpdate = true;
        this.group.add(this.wispMesh);

        // Kept permanently on scene root at intensity 0 so NUM_POINT_LIGHTS never changes mid-frame.
        this.auraLight = new THREE.PointLight(0x6cf7e2, 0, 8.5, 1.65);
        this.auraLight.position.set(0, 1.25, 0.35);
        scene.add(this.auraLight);

        this.geos.push(
            hakamaGeo,
            veilGeo,
            torsoGeo,
            collarGeo,
            obiGeo,
            obijimeGeo,
            bowLoopGeo,
            sleeveGeo,
            handGeo,
            cuffTrimGeo,
            handleGeo,
            bellGeo,
            streamerGeo,
            hagoromoGeo,
            ribbonGeo,
            tailBaseGeo,
            tailTipGeo,
            headGeo,
            hairGeo,
            sideLockGeo,
            hairTieGeo,
            maskBaseGeo,
            snoutGeo,
            noseTipGeo,
            earGeo,
            earInnerGeo,
            tasselGeo,
            eyeGeo,
            cheekMarkGeo,
            browGeo,
            sealOuterGeo,
            sealInnerGeo,
            wispGeo,
        );
        scene.add(this.group);
    }

    public showAt(x: number, y: number, z: number, facing: number): void {
        this.active = true;
        this.group.visible = true;
        this.group.scale.setScalar(1);
        this.group.position.set(x, y, z);
        this.group.rotation.y = facing;
        this.auraLight.position.set(x, y + 1.35, z + 0.25);
    }

    public hide(): void {
        this.active = false;
        this.group.scale.setScalar(0.0001);
        this.auraLight.intensity = 0;
        this.spiritMat.opacity = 0;
        this.hakamaMat.opacity = 0;
        this.trimMat.opacity = 0;
        this.tailMat.opacity = 0;
        this.tailTipMat.opacity = 0;
        this.maskMat.opacity = 0;
        this.markMat.opacity = 0;
        this.goldMat.opacity = 0;
        this.sealMat.opacity = 0;
        this.wispMat.opacity = 0;
    }

    public setQuality(quality: GraphicsQuality): boolean {
        const nextVisible = quality !== 'low';
        if (this.auraLight.visible === nextVisible) return false;
        this.auraLight.visible = nextVisible;
        if (!nextVisible) {
            this.auraLight.intensity = 0;
        }
        return true;
    }

    /**
     * 5-Act Moon Ascension Choreography (0..1):
     * 0.00 - 0.18: Spectral materialization & rising from ground spirit seal
     * 0.18 - 0.44: Kagura Suzu invocation — raises bell wand and shakes it rhythmically
     * 0.44 - 0.62: Lunar offering — both sleeves extend toward the Moon, tails fan wide, peak flare at 0.58
     * 0.62 - 0.80: Serene shrine-maiden bow toward the Wanderer
     * 0.80 - 1.00: Dissolves smoothly back into rising forest wisps
     */
    public updateAnimation(elapsedTime: number, progress: number): void {
        if (!this.active) return;
        const p = THREE.MathUtils.clamp(progress, 0, 1);

        const fadeIn = THREE.MathUtils.smoothstep(p, 0.0, 0.18);
        const fadeOut = 1.0 - THREE.MathUtils.smoothstep(p, 0.80, 1.0);
        const alpha = fadeIn * fadeOut;

        const peakPulse = Math.exp(-Math.pow((p - 0.58) / 0.11, 2));
        const suzuShakeEnv =
            THREE.MathUtils.smoothstep(p, 0.20, 0.27) *
            (1 - THREE.MathUtils.smoothstep(p, 0.46, 0.54));
        const offerEnv =
            THREE.MathUtils.smoothstep(p, 0.40, 0.55) *
            (1 - THREE.MathUtils.smoothstep(p, 0.64, 0.76));
        const bowEnv =
            THREE.MathUtils.smoothstep(p, 0.64, 0.73) *
            (1 - THREE.MathUtils.smoothstep(p, 0.78, 0.90));

        // Materials & light
        this.spiritMat.opacity = alpha * (0.62 + peakPulse * 0.22);
        this.hakamaMat.opacity = alpha * 0.56;
        this.trimMat.opacity = alpha * 0.82;
        this.tailMat.opacity = alpha * (0.58 + peakPulse * 0.25);
        this.tailTipMat.opacity = alpha * (0.68 + peakPulse * 0.30);
        this.maskMat.opacity = alpha * 0.95;
        this.markMat.opacity = alpha * 0.96;
        this.goldMat.opacity = alpha * 0.92;
        this.sealMat.opacity = alpha * (0.34 + peakPulse * 0.42);
        this.wispMat.opacity = alpha * (0.78 + peakPulse * 0.22);

        this.spiritMat.emissiveIntensity = 0.72 + peakPulse * 1.15;
        this.tailMat.emissiveIntensity = 0.78 + peakPulse * 1.1;
        this.goldMat.emissiveIntensity = 0.65 + suzuShakeEnv * 0.55 + peakPulse * 0.8;
        if (this.auraLight.visible) {
            this.auraLight.intensity = alpha * (2.4 + peakPulse * 3.2);
        }

        // Ethereal hover + rise from seal + peak ascension
        const riseOffset = THREE.MathUtils.lerp(-0.18, 0.24, fadeIn);
        this.bodyPivot.position.y =
            riseOffset + Math.sin(elapsedTime * 2.1) * 0.055 + peakPulse * 0.24;

        // Torso gentle lean back at peak, graceful bow afterward
        this.torsoPivot.rotation.x = -peakPulse * 0.08 + bowEnv * 0.28;

        // Right arm: raises Kagura Suzu and shakes it during invocation, then offers forward
        const suzuShake = Math.sin(elapsedTime * 22.0) * 0.22 * suzuShakeEnv;
        this.rightArmPivot.rotation.x =
            -(suzuShakeEnv * 1.15 + offerEnv * 1.28) + bowEnv * 0.22 + suzuShake * 0.45;
        this.rightArmPivot.rotation.z =
            0.22 + suzuShakeEnv * 0.18 + offerEnv * 0.34 + suzuShake * 0.5;
        this.suzuPivot.rotation.z = -0.12 + suzuShake * 1.65;
        this.suzuPivot.rotation.x =
            0.55 - suzuShakeEnv * 0.35 + Math.cos(elapsedTime * 22.0) * 0.14 * suzuShakeEnv;

        // Left arm: graceful sleeve sweep during invocation & offering, folded at bow
        this.leftArmPivot.rotation.x = -(suzuShakeEnv * 0.45 + offerEnv * 1.22) + bowEnv * 0.28;
        this.leftArmPivot.rotation.z =
            -0.22 - suzuShakeEnv * 0.35 - offerEnv * 0.34 + bowEnv * 0.26;

        // Head: gazes up at Moon during offering, dips serenely during bow
        this.headPivot.rotation.x = -offerEnv * 0.18 - peakPulse * 0.1 + bowEnv * 0.34;
        this.headPivot.rotation.z = Math.sin(elapsedTime * 1.5) * 0.045;

        // Hagoromo shawl & shoulder streamers billow
        this.hagoromoGroup.position.y = Math.sin(elapsedTime * 2.4) * 0.03 + peakPulse * 0.06;
        this.ribbonL.rotation.x = 0.2 + Math.sin(elapsedTime * 3.1) * 0.18 + peakPulse * 0.22;
        this.ribbonR.rotation.x = 0.2 + Math.cos(elapsedTime * 2.9 + 0.7) * 0.18 + peakPulse * 0.22;

        // 3 Articulated Fox Tails fan wide at peak & sway independently
        const fanSpread = 0.85 + offerEnv * 0.45 + peakPulse * 0.35;
        for (let i = 0; i < this.tailPivots.length; i++) {
            const side = i - 1;
            const pivot = this.tailPivots[i]!;
            const tip = this.tailTipPivots[i]!;
            const sway = Math.sin(elapsedTime * (2.2 + i * 0.35) + i * 1.6);
            pivot.rotation.y = side * 0.52 * fanSpread + sway * 0.14;
            pivot.rotation.x = -0.92 + Math.cos(elapsedTime * 2.0 + i) * 0.12 - peakPulse * 0.18;
            pivot.rotation.z = side * 0.28 * fanSpread + sway * 0.08;
            tip.rotation.x = 0.32 + Math.sin(elapsedTime * 3.4 + i * 1.4) * 0.22;
            tip.rotation.z = Math.cos(elapsedTime * 3.0 + i) * 0.14;
        }

        // Rotating ground spirit seal (RingGeometry lies in XZ after rotateX(-PI/2), so rotate Y)
        const sealScale = fadeIn * (0.95 + peakPulse * 0.28);
        this.sealOuter.scale.setScalar(Math.max(0.001, sealScale));
        this.sealInner.scale.setScalar(Math.max(0.001, sealScale));
        this.sealOuter.rotation.y = elapsedTime * 0.55;
        this.sealInner.rotation.y = -elapsedTime * 0.9;

        // Orbiting spirit wisps spiral up during materialize, tighten at peak, scatter at dissolve
        const dissolveOut = THREE.MathUtils.smoothstep(p, 0.78, 1.0);
        for (let i = 0; i < ORBIT_WISP_COUNT; i++) {
            const t = i / ORBIT_WISP_COUNT;
            const ang = elapsedTime * (1.35 + (i % 3) * 0.35) + t * Math.PI * 2;
            const rad =
                THREE.MathUtils.lerp(0.88, 0.54, peakPulse) +
                dissolveOut * 1.15 +
                Math.sin(elapsedTime * 2.5 + i) * 0.08;
            const wy =
                0.25 +
                ((t + elapsedTime * 0.18) % 1) * 1.75 +
                peakPulse * 0.25 +
                dissolveOut * 0.85;
            const ws =
                alpha *
                (0.7 + 0.35 * Math.sin(elapsedTime * 5.0 + i * 2.1)) *
                (1 + peakPulse * 0.45);
            this.wispDummy.position.set(Math.cos(ang) * rad, wy, Math.sin(ang) * rad);
            this.wispDummy.rotation.set(ang, ang * 1.4, 0);
            this.wispDummy.scale.setScalar(Math.max(0.001, ws));
            this.wispDummy.updateMatrix();
            this.wispMesh.setMatrixAt(i, this.wispDummy.matrix);
        }
        this.wispMesh.instanceMatrix.needsUpdate = true;
    }

    public dispose(): void {
        this.scene.remove(this.group);
        this.auraLight.removeFromParent();
        for (const g of this.geos) g.dispose();
        for (const m of this.mats) m.dispose();
    }
}
