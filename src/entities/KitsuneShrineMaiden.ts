import * as THREE from 'three';

/**
 * A self-contained, spectral greenish-blue Shrine Maiden wearing a sculpted Kitsune mask.
 * She materializes beside a Forest Shrine to bless the Moon during the Level 2 ascension.
 *
 * The PointLight stays permanently `visible = true` at intensity 0 when inactive so the
 * renderer's light count never changes mid-frame (which would trigger shader recompiles).
 */
export class KitsuneShrineMaiden {
    public readonly group = new THREE.Group();

    private readonly scene: THREE.Scene;
    private readonly bodyPivot = new THREE.Group();
    private readonly headPivot = new THREE.Group();
    private readonly leftArmPivot = new THREE.Group();
    private readonly rightArmPivot = new THREE.Group();
    private readonly ribbonL = new THREE.Group();
    private readonly ribbonR = new THREE.Group();
    private readonly auraLight: THREE.PointLight;

    private readonly spiritMat: THREE.MeshStandardMaterial;
    private readonly hakamaMat: THREE.MeshStandardMaterial;
    private readonly maskMat: THREE.MeshStandardMaterial;
    private readonly markMat: THREE.MeshBasicMaterial;
    private readonly geos: THREE.BufferGeometry[] = [];
    private readonly mats: THREE.Material[] = [];

    private active = false;

    constructor(scene: THREE.Scene) {
        this.scene = scene;
        // Keep visible = true at scale 0.0001 / opacity 0 so all 4 materials compile at boot.
        this.group.visible = true;
        this.group.scale.setScalar(0.0001);
        this.group.add(this.bodyPivot);

        // Translucent wisp-colored spectral robe (haori) & flowing hakama
        this.spiritMat = new THREE.MeshStandardMaterial({
            color: 0x9efcf0,
            emissive: 0x3ce6cc,
            emissiveIntensity: 0.72,
            transparent: true,
            opacity: 0.0,
            roughness: 0.35,
            depthWrite: false,
            side: THREE.DoubleSide,
        });
        this.hakamaMat = new THREE.MeshStandardMaterial({
            color: 0x52c7be,
            emissive: 0x269c99,
            emissiveIntensity: 0.6,
            transparent: true,
            opacity: 0.0,
            roughness: 0.4,
            depthWrite: false,
            side: THREE.DoubleSide,
        });
        // Luminous porcelain-white Kitsune mask with vermilion spirit markings
        this.maskMat = new THREE.MeshStandardMaterial({
            color: 0xf4fffd,
            emissive: 0x9cf7eb,
            emissiveIntensity: 0.38,
            transparent: true,
            opacity: 0.0,
            roughness: 0.28,
        });
        this.markMat = new THREE.MeshBasicMaterial({
            color: 0xff6e5a,
            transparent: true,
            opacity: 0.0,
        });
        this.mats.push(this.spiritMat, this.hakamaMat, this.maskMat, this.markMat);

        // 1. Flowing Hakama skirt (lathe silhouette tapering into spectral mist at the hem)
        const hakamaProfile = [
            new THREE.Vector2(0.42, 0.0),
            new THREE.Vector2(0.36, 0.28),
            new THREE.Vector2(0.28, 0.62),
            new THREE.Vector2(0.2, 0.88),
        ];
        const hakamaGeo = new THREE.LatheGeometry(hakamaProfile, 22);
        const hakama = new THREE.Mesh(hakamaGeo, this.hakamaMat);
        this.bodyPivot.add(hakama);

        // 2. Upper Shrine Maiden Haori torso + Obi sash
        const torsoGeo = new THREE.CylinderGeometry(0.145, 0.21, 0.46, 16, 1, true);
        const torso = new THREE.Mesh(torsoGeo, this.spiritMat);
        torso.position.y = 1.09;
        this.bodyPivot.add(torso);

        const obiGeo = new THREE.CylinderGeometry(0.205, 0.215, 0.12, 16);
        const obi = new THREE.Mesh(obiGeo, this.hakamaMat);
        obi.position.y = 0.88;
        this.bodyPivot.add(obi);

        // 3. Wide Draped Miko Sleeves (furisode)
        const sleeveGeo = new THREE.BoxGeometry(0.14, 0.42, 0.26);
        sleeveGeo.translate(0, -0.18, 0.03);
        const buildArm = (side: -1 | 1, pivot: THREE.Group): void => {
            pivot.position.set(side * 0.22, 1.24, 0.02);
            pivot.rotation.z = side * 0.24;
            const mesh = new THREE.Mesh(sleeveGeo, this.spiritMat);
            pivot.add(mesh);
            this.bodyPivot.add(pivot);
        };
        buildArm(-1, this.leftArmPivot);
        buildArm(1, this.rightArmPivot);

        // 4. Floating spectral celestial ribbons behind shoulders
        const ribbonGeo = new THREE.PlaneGeometry(0.09, 0.88, 1, 6);
        ribbonGeo.translate(0, -0.44, 0);
        this.ribbonL.position.set(-0.26, 1.26, -0.14);
        this.ribbonL.add(new THREE.Mesh(ribbonGeo, this.spiritMat));
        this.ribbonR.position.set(0.26, 1.26, -0.14);
        this.ribbonR.add(new THREE.Mesh(ribbonGeo, this.spiritMat));
        this.bodyPivot.add(this.ribbonL, this.ribbonR);

        // 5. Head + Long Spectral Hair + Sculpted Kitsune Mask
        this.headPivot.position.set(0, 1.46, 0.02);
        this.bodyPivot.add(this.headPivot);

        const headGeo = new THREE.SphereGeometry(0.165, 18, 16);
        const head = new THREE.Mesh(headGeo, this.spiritMat);
        head.scale.set(0.96, 1.02, 0.96);
        this.headPivot.add(head);

        const hairGeo = new THREE.ConeGeometry(0.21, 0.72, 14, 1, true);
        const hair = new THREE.Mesh(hairGeo, this.hakamaMat);
        hair.position.set(0, -0.24, -0.09);
        hair.rotation.x = 0.14;
        this.headPivot.add(hair);

        // Kitsune Mask faceplate (pointed fox snout + tall ears + vermilion eye slits)
        const maskGroup = new THREE.Group();
        maskGroup.position.set(0, 0.01, 0.135);
        this.headPivot.add(maskGroup);

        const maskBaseGeo = new THREE.SphereGeometry(
            0.145,
            16,
            12,
            -Math.PI * 0.5,
            Math.PI,
            0,
            Math.PI,
        );
        const maskBase = new THREE.Mesh(maskBaseGeo, this.maskMat);
        maskBase.scale.set(1.0, 1.08, 0.55);
        maskGroup.add(maskBase);

        const snoutGeo = new THREE.ConeGeometry(0.068, 0.14, 4);
        snoutGeo.rotateX(Math.PI / 2);
        snoutGeo.rotateZ(Math.PI / 4);
        const snout = new THREE.Mesh(snoutGeo, this.maskMat);
        snout.position.set(0, -0.035, 0.085);
        maskGroup.add(snout);

        const earGeo = new THREE.ConeGeometry(0.052, 0.16, 4);
        const earInnerGeo = new THREE.ConeGeometry(0.028, 0.11, 4);
        for (const side of [-1, 1] as const) {
            const ear = new THREE.Mesh(earGeo, this.maskMat);
            ear.position.set(side * 0.085, 0.165, 0.01);
            ear.rotation.z = -side * 0.18;
            maskGroup.add(ear);

            const inner = new THREE.Mesh(earInnerGeo, this.markMat);
            inner.position.set(side * 0.085, 0.16, 0.026);
            inner.rotation.z = -side * 0.18;
            maskGroup.add(inner);

            // Slanted vermilion kitsune eye markings
            const eyeGeo = new THREE.BoxGeometry(0.048, 0.012, 0.012);
            const eye = new THREE.Mesh(eyeGeo, this.markMat);
            eye.position.set(side * 0.052, 0.015, 0.072);
            eye.rotation.z = side * 0.24;
            maskGroup.add(eye);
            this.geos.push(eyeGeo);
        }

        // Forehead crimson diamond mark
        const browGeo = new THREE.OctahedronGeometry(0.018, 0);
        const brow = new THREE.Mesh(browGeo, this.markMat);
        brow.scale.set(0.7, 1.3, 0.4);
        brow.position.set(0, 0.075, 0.075);
        maskGroup.add(brow);

        // Kept on the scene root (not inside the toggled group) so the renderer's
        // point-light count never changes when she appears or dissolves.
        this.auraLight = new THREE.PointLight(0x6cf7e2, 0, 7.5, 1.7);
        this.auraLight.position.set(0, 1.25, 0.35);
        scene.add(this.auraLight);

        this.geos.push(
            hakamaGeo,
            torsoGeo,
            obiGeo,
            sleeveGeo,
            ribbonGeo,
            headGeo,
            hairGeo,
            maskBaseGeo,
            snoutGeo,
            earGeo,
            earInnerGeo,
            browGeo,
        );
        scene.add(this.group);
    }

    public showAt(x: number, y: number, z: number, facing: number): void {
        this.active = true;
        this.group.visible = true;
        this.group.scale.setScalar(1);
        this.group.position.set(x, y, z);
        this.group.rotation.y = facing;
        this.auraLight.position.set(x, y + 1.25, z + 0.35);
    }

    public hide(): void {
        this.active = false;
        this.group.scale.setScalar(0.0001);
        this.auraLight.intensity = 0;
        this.spiritMat.opacity = 0;
        this.hakamaMat.opacity = 0;
        this.maskMat.opacity = 0;
        this.markMat.opacity = 0;
    }

    /**
     * Drives the full 0..1 level-up blessing choreography:
     * 0.00 - 0.22: Spectral materialization & hover rise
     * 0.22 - 0.58: Raises both sleeves gracefully toward the Moon
     * 0.58 - 0.78: Peak lunar resonance flare & gentle bow
     * 0.78 - 1.00: Dissolves smoothly back into forest mist
     */
    public updateAnimation(elapsedTime: number, progress: number): void {
        if (!this.active) return;
        const p = THREE.MathUtils.clamp(progress, 0, 1);

        const fadeIn = THREE.MathUtils.smoothstep(p, 0.0, 0.2);
        const fadeOut = 1.0 - THREE.MathUtils.smoothstep(p, 0.78, 1.0);
        const alpha = fadeIn * fadeOut;

        const peakPulse = Math.exp(-Math.pow((p - 0.58) / 0.14, 2));
        this.spiritMat.opacity = alpha * 0.58;
        this.hakamaMat.opacity = alpha * 0.52;
        this.maskMat.opacity = alpha * 0.92;
        this.markMat.opacity = alpha * 0.95;
        this.spiritMat.emissiveIntensity = 0.72 + peakPulse * 0.95;
        this.auraLight.intensity = alpha * (2.2 + peakPulse * 2.6);

        // Ethereal hover + gentle ascension at peak
        this.bodyPivot.position.y = 0.22 + Math.sin(elapsedTime * 2.0) * 0.06 + peakPulse * 0.18;

        // Graceful sleeve-raising blessing gesture
        const raise =
            THREE.MathUtils.smoothstep(p, 0.18, 0.52) *
            (1 - THREE.MathUtils.smoothstep(p, 0.7, 0.92));
        this.leftArmPivot.rotation.x = -raise * 1.15;
        this.rightArmPivot.rotation.x = -raise * 1.15;
        this.leftArmPivot.rotation.z = -0.24 - raise * 0.32;
        this.rightArmPivot.rotation.z = 0.24 + raise * 0.32;

        // Serene head tilt toward the Moon
        this.headPivot.rotation.x =
            -raise * 0.14 + THREE.MathUtils.smoothstep(p, 0.62, 0.78) * 0.18;
        this.headPivot.rotation.z = Math.sin(elapsedTime * 1.4) * 0.04;

        // Flowing spectral ribbons
        this.ribbonL.rotation.x = 0.22 + Math.sin(elapsedTime * 2.8) * 0.16;
        this.ribbonR.rotation.x = 0.22 + Math.cos(elapsedTime * 2.6 + 0.7) * 0.16;
    }

    public dispose(): void {
        this.scene.remove(this.group);
        this.auraLight.removeFromParent();
        for (const g of this.geos) g.dispose();
        for (const m of this.mats) m.dispose();
    }
}
