import * as THREE from 'three';
import {
    CLOAK_PALETTES,
    DEFAULT_OUTFIT_ID,
    OUTFIT_PALETTES,
    type CloakId,
    type HairId,
    type HeadAccessoryId,
    type InstrumentId,
    type OutfitId,
} from '../../assets/palettes/cosmetics';
import { buildCoastalOcarina, type CoastalOcarinaBuild } from '../../assets/prefabs/CoastalOcarina';
import { buildHeldGlassKalimba, type HeldGlassKalimbaBuild } from '../../assets/prefabs/GlassKalimba';
import {
    buildHollowBambooFlute,
    type HollowBambooFluteBuild,
} from '../../assets/prefabs/HollowBambooFlute';
import { buildSunStarUkulele, type SunStarUkuleleBuild } from '../../assets/prefabs/SunStarUkulele';
import {
    buildCloakFabricTexture,
    buildSpiritFaceTexture,
    createPleatedCloakGeometry,
} from './wandererAssets';
import { getCustomCloakStyle, type CloakExtrasBuildResult } from './cloaks/CloakStyle';
import { getCustomOutfitStyle, type OutfitExtrasBuildResult } from './outfits/OutfitStyle';
import { buildHeadAccessory, type HeadAccessoryBuildResult } from './accessories/HeadAccessory';
import { buildHairStyle, type HairStyleBuildResult } from './hair/HairStyle';

let sharedPlayerGlowTex: THREE.CanvasTexture | null = null;
function getPlayerGlowTexture(): THREE.CanvasTexture {
    if (sharedPlayerGlowTex) return sharedPlayerGlowTex;
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
        g.addColorStop(0, 'rgba(255, 240, 200, 0.95)');
        g.addColorStop(0.35, 'rgba(255, 224, 165, 0.42)');
        g.addColorStop(0.7, 'rgba(200, 228, 255, 0.12)');
        g.addColorStop(1, 'rgba(200, 228, 255, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, size, size);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    sharedPlayerGlowTex = tex;
    return tex;
}

let sharedCloakFabricTex: THREE.CanvasTexture | null = null;
function getSharedCloakFabricTexture(): THREE.CanvasTexture {
    if (!sharedCloakFabricTex) {
        sharedCloakFabricTex = buildCloakFabricTexture();
    }
    return sharedCloakFabricTex;
}

let sharedSpiritFaceTex: THREE.CanvasTexture | null = null;
function getSharedSpiritFaceTexture(): THREE.CanvasTexture {
    if (!sharedSpiritFaceTex) {
        sharedSpiritFaceTex = buildSpiritFaceTexture();
    }
    return sharedSpiritFaceTex;
}

const LONG_BACK_HAIR_IDS: ReadonlySet<string> = new Set([
    'highPonytail',
    'orchardHime',
    'willowBraids',
    'rainCharmCrown',
    'wolfCut',
    'crescentCrown',
    'sluiceTopknot',
]);

export class WandererRig {
    public readonly root = new THREE.Group();

    private readonly bodyGroup = new THREE.Group();
    private readonly torsoGroup = new THREE.Group();
    private readonly headPivot = new THREE.Group();
    private readonly hairGroup = new THREE.Group();
    private readonly headAccessoryGroup = new THREE.Group();

    // Articulated limbs
    private readonly leftHipPivot = new THREE.Group();
    private readonly rightHipPivot = new THREE.Group();
    private readonly leftKneePivot = new THREE.Group();
    private readonly rightKneePivot = new THREE.Group();
    private readonly leftArmPivot = new THREE.Group();
    private readonly rightArmPivot = new THREE.Group();

    // Expressive luminous eyes + blink & bench-nap state
    private readonly leftEyeGroup = new THREE.Group();
    private readonly rightEyeGroup = new THREE.Group();
    private readonly eyeGlowMat: THREE.MeshStandardMaterial;
    private readonly eyeGlintMat: THREE.MeshBasicMaterial;
    private readonly eyeOutlineMat: THREE.MeshStandardMaterial;

    private eyeCloseBlend = 0;
    private blinkTimer = 2.8;
    private blinkRemaining = 0;
    private benchNapCooldown = 4.2;
    private benchNapRemaining = 0;

    // Cloth & keepsakes
    private readonly cloakPivot = new THREE.Group();
    private readonly cloakExtrasMount = new THREE.Group();
    private activeCloakExtras: CloakExtrasBuildResult | null = null;
    private activeCustomCloakTex: THREE.CanvasTexture | null = null;
    private currentCloakId: CloakId | null = null;
    private currentCloakCompactHood = false;
    private readonly cloakMat: THREE.MeshStandardMaterial;
    private readonly cloakLiningMat: THREE.MeshStandardMaterial;
    private readonly tunicMat: THREE.MeshStandardMaterial;
    private readonly sleeveMat: THREE.MeshStandardMaterial;
    private readonly tunicTrimMat: THREE.MeshStandardMaterial;
    private readonly cowlMat: THREE.MeshStandardMaterial;
    private readonly cowlDarkMat: THREE.MeshStandardMaterial;
    private readonly outfitTorsoMount = new THREE.Group();
    private readonly outfitLeftArmMount = new THREE.Group();
    private readonly outfitRightArmMount = new THREE.Group();
    private activeOutfitExtras: OutfitExtrasBuildResult | null = null;
    private activeCustomOutfitTex: THREE.CanvasTexture | null = null;
    private currentOutfitId: OutfitId | null = null;
    private readonly hairMat: THREE.MeshStandardMaterial;
    private activeHair: HairStyleBuildResult | null = null;
    private currentHairId: HairId | null = null;
    private activeHeadAccessory: HeadAccessoryBuildResult | null = null;
    private currentHeadAccessoryId: HeadAccessoryId = null;
    private readonly scarfTailL = new THREE.Group();
    private readonly scarfTailR = new THREE.Group();
    private heldUkulele: SunStarUkuleleBuild | null = null;
    private heldOcarina: CoastalOcarinaBuild | null = null;
    private heldKalimba: HeldGlassKalimbaBuild | null = null;
    private heldBambooFlute: HollowBambooFluteBuild | null = null;
    private heldInstrumentId: InstrumentId | null = null;
    private readonly heldStarlight = new THREE.Group();

    private readonly fabricTex: THREE.CanvasTexture;
    private readonly faceTex: THREE.CanvasTexture;

    private readonly geos: THREE.BufferGeometry[] = [];
    private readonly mats: THREE.Material[] = [];

    constructor(
        initialCloak: CloakId = 'terracotta',
        _wearHat = false,
        initialHair: HairId = 'sweptCrop',
        initialHeadAccessory: HeadAccessoryId = null,
        initialOutfit: OutfitId = DEFAULT_OUTFIT_ID,
    ) {
        this.root.add(this.bodyGroup);

        // Contact shadow disc
        const shadowGeo = new THREE.CircleGeometry(0.36, 18);
        const shadowMat = new THREE.MeshBasicMaterial({
            color: 0x1a2622,
            transparent: true,
            opacity: 0.28,
            depthWrite: false,
        });
        const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
        shadowDisc.rotation.x = -Math.PI / 2;
        shadowDisc.position.y = 0.03;
        this.root.add(shadowDisc);

        // Mobile-friendly subtle ground glow pool (1 quad, no PointLight)
        const groundGlowGeo = new THREE.PlaneGeometry(2.1, 2.1);
        groundGlowGeo.rotateX(-Math.PI / 2);
        const groundGlowMat = new THREE.MeshBasicMaterial({
            map: getPlayerGlowTexture(),
            color: 0xffe4aa,
            transparent: true,
            opacity: 0.16,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        const groundGlow = new THREE.Mesh(groundGlowGeo, groundGlowMat);
        groundGlow.position.y = 0.04;
        groundGlow.renderOrder = 2;
        this.root.add(groundGlow);
        this.geos.push(groundGlowGeo);
        this.mats.push(groundGlowMat);

        // Shared cached textures & per-rig materials
        this.fabricTex = getSharedCloakFabricTexture();
        this.faceTex = getSharedSpiritFaceTexture();

        const spiritLimbMat = new THREE.MeshStandardMaterial({ color: 0x2c282e, roughness: 0.92 });
        const bootMat = new THREE.MeshStandardMaterial({ color: 0x3b333a, roughness: 0.88 });
        this.tunicMat = new THREE.MeshStandardMaterial({ color: 0xe6e1dc, roughness: 0.9 });
        this.sleeveMat = new THREE.MeshStandardMaterial({ color: 0xe6e1dc, roughness: 0.9 });
        this.tunicTrimMat = new THREE.MeshStandardMaterial({ color: 0xd8c6a8, roughness: 0.85 });
        this.cowlMat = new THREE.MeshStandardMaterial({ color: 0xd1a896, roughness: 0.9 });
        this.cowlDarkMat = new THREE.MeshStandardMaterial({ color: 0xb78e7c, roughness: 0.92 });
        const tunicMat = this.tunicMat;
        const sleeveMat = this.sleeveMat;
        const tunicTrimMat = this.tunicTrimMat;
        const cowlMat = this.cowlMat;
        const cowlDarkMat = this.cowlDarkMat;
        const satchelMat = new THREE.MeshStandardMaterial({ color: 0x82593e, roughness: 0.84 });
        const brassMat = new THREE.MeshStandardMaterial({
            color: 0xe6c36f,
            roughness: 0.34,
            metalness: 0.64,
        });
        const faceMat = new THREE.MeshStandardMaterial({
            map: this.faceTex,
            color: 0xffffff,
            roughness: 0.82,
        });
        const browMat = new THREE.MeshStandardMaterial({
            color: 0xf6efdc,
            emissive: 0x5c4f3a,
            emissiveIntensity: 0.18,
            roughness: 0.8,
        });
        this.eyeOutlineMat = new THREE.MeshStandardMaterial({ color: 0x422d22, roughness: 0.52 });
        this.eyeGlowMat = new THREE.MeshStandardMaterial({
            color: 0xfff5d4,
            emissive: 0xffe498,
            emissiveIntensity: 0.95,
            roughness: 0.22,
            transparent: true,
            opacity: 1.0,
        });
        this.eyeGlintMat = new THREE.MeshBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.95,
        });

        this.hairMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            vertexColors: true,
            emissive: 0x3b4452,
            emissiveIntensity: 0.26,
            roughness: 0.88,
            metalness: 0.0,
        });

        const pal = CLOAK_PALETTES[initialCloak];
        this.cloakMat = new THREE.MeshStandardMaterial({
            map: this.fabricTex,
            color: pal.main,
            roughness: 0.84,
            side: THREE.DoubleSide,
        });
        this.cloakLiningMat = new THREE.MeshStandardMaterial({
            color: pal.lining,
            roughness: 0.88,
            side: THREE.DoubleSide,
        });

        this.mats.push(
            shadowMat,
            spiritLimbMat,
            bootMat,
            tunicMat,
            sleeveMat,
            tunicTrimMat,
            cowlMat,
            cowlDarkMat,
            satchelMat,
            brassMat,
            faceMat,
            browMat,
            this.eyeOutlineMat,
            this.eyeGlowMat,
            this.eyeGlintMat,
            this.hairMat,
            this.cloakMat,
            this.cloakLiningMat,
        );

        // -----------------------------------------------------------------------
        // 1. Slim Tapered Spirit-Child Legs & Soft Rounded Boots
        // -----------------------------------------------------------------------
        const thighGeo = new THREE.CylinderGeometry(0.056, 0.048, 0.17, 10);
        const kneeCapGeo = new THREE.SphereGeometry(0.046, 8, 8);
        const shinGeo = new THREE.CylinderGeometry(0.046, 0.038, 0.14, 10);
        const bootFootGeo = new THREE.SphereGeometry(0.048, 10, 8);

        const buildLeg = (sideX: number, hipPivot: THREE.Group, kneePivot: THREE.Group): void => {
            hipPivot.position.set(sideX, 0.34, 0);
            this.bodyGroup.add(hipPivot);

            const thigh = new THREE.Mesh(thighGeo, spiritLimbMat);
            thigh.position.y = -0.085;
            thigh.castShadow = true;
            hipPivot.add(thigh);

            kneePivot.position.set(0, -0.16, 0);
            hipPivot.add(kneePivot);

            const kneeCap = new THREE.Mesh(kneeCapGeo, spiritLimbMat);
            kneePivot.add(kneeCap);

            const shin = new THREE.Mesh(shinGeo, spiritLimbMat);
            shin.position.y = -0.075;
            shin.castShadow = true;
            kneePivot.add(shin);

            const bootFoot = new THREE.Mesh(bootFootGeo, bootMat);
            bootFoot.scale.set(0.95, 0.68, 1.32);
            bootFoot.position.set(0, -0.155, 0.025);
            bootFoot.castShadow = true;
            kneePivot.add(bootFoot);
        };

        buildLeg(-0.078, this.leftHipPivot, this.leftKneePivot);
        buildLeg(0.078, this.rightHipPivot, this.rightKneePivot);

        // -----------------------------------------------------------------------
        // 2. Soft Pale Robe Tunic, Belt & Field-Journal Satchel
        // -----------------------------------------------------------------------
        this.bodyGroup.add(this.torsoGroup);

        const tunicProfile = [
            new THREE.Vector2(0.0, 0.25),
            new THREE.Vector2(0.245, 0.25),
            new THREE.Vector2(0.22, 0.42),
            new THREE.Vector2(0.178, 0.56),
            new THREE.Vector2(0.188, 0.74),
            new THREE.Vector2(0.162, 0.87),
            new THREE.Vector2(0.095, 0.9),
            new THREE.Vector2(0.0, 0.9),
        ];
        const tunicGeo = new THREE.LatheGeometry(tunicProfile, 18);
        const tunic = new THREE.Mesh(tunicGeo, tunicMat);
        tunic.castShadow = true;
        tunic.receiveShadow = true;
        this.torsoGroup.add(tunic);

        const beltGeo = new THREE.CylinderGeometry(0.182, 0.192, 0.068, 16);
        const belt = new THREE.Mesh(beltGeo, cowlDarkMat);
        belt.position.y = 0.55;
        this.torsoGroup.add(belt);

        const hemTrimGeo = new THREE.TorusGeometry(0.242, 0.012, 6, 20);
        const hemTrim = new THREE.Mesh(hemTrimGeo, tunicTrimMat);
        hemTrim.rotation.x = Math.PI / 2;
        hemTrim.position.y = 0.258;
        this.torsoGroup.add(hemTrim);

        const satchelGroup = new THREE.Group();
        satchelGroup.position.set(0.2, 0.46, 0.02);
        satchelGroup.rotation.z = -0.18;
        satchelGroup.rotation.y = 0.22;

        const pouchGeo = new THREE.BoxGeometry(0.078, 0.135, 0.128);
        const pouch = new THREE.Mesh(pouchGeo, satchelMat);
        pouch.castShadow = true;
        satchelGroup.add(pouch);

        const flapGeo = new THREE.BoxGeometry(0.086, 0.06, 0.134);
        const flap = new THREE.Mesh(flapGeo, cowlDarkMat);
        flap.position.y = 0.04;
        satchelGroup.add(flap);

        const buckleGeo = new THREE.BoxGeometry(0.018, 0.024, 0.028);
        const buckle = new THREE.Mesh(buckleGeo, brassMat);
        buckle.position.set(0.04, 0.012, 0);
        satchelGroup.add(buckle);
        this.torsoGroup.add(satchelGroup);

        // -----------------------------------------------------------------------
        // 3. Soft Sleeves & Tapered Spirit Hands
        // -----------------------------------------------------------------------
        const sleeveGeo = new THREE.CylinderGeometry(0.052, 0.076, 0.3, 10);
        const handGeo = new THREE.SphereGeometry(0.038, 10, 8);

        const buildArm = (side: -1 | 1, armPivot: THREE.Group): void => {
            armPivot.position.set(side * 0.185, 0.81, 0.02);
            armPivot.rotation.z = side * 0.18;
            this.torsoGroup.add(armPivot);

            const sleeve = new THREE.Mesh(sleeveGeo, sleeveMat);
            sleeve.position.y = -0.14;
            sleeve.castShadow = true;
            armPivot.add(sleeve);

            const hand = new THREE.Mesh(handGeo, spiritLimbMat);
            hand.scale.set(0.88, 1.08, 0.88);
            hand.position.y = -0.305;
            hand.castShadow = true;
            armPivot.add(hand);
        };

        buildArm(-1, this.leftArmPivot);
        buildArm(1, this.rightArmPivot);
        this.torsoGroup.add(this.outfitTorsoMount);
        this.leftArmPivot.add(this.outfitLeftArmMount);
        this.rightArmPivot.add(this.outfitRightArmMount);
        this.setOutfit(initialOutfit);

        const buildStarlightCrystalGeometry = (
            outerR: number,
            innerR: number,
            depth: number,
        ): THREE.BufferGeometry => {
            const verts: number[] = [];
            const ring: [number, number][] = [];
            for (let i = 0; i < 8; i++) {
                const a = (i / 8) * Math.PI * 2;
                const r = i % 2 === 0 ? outerR : innerR;
                ring.push([Math.sin(a) * r, Math.cos(a) * r]);
            }
            const pushTri = (
                ax: number,
                ay: number,
                az: number,
                bx: number,
                by: number,
                bz: number,
                cx: number,
                cy: number,
                cz: number,
            ): void => {
                verts.push(ax, ay, az, bx, by, bz, cx, cy, cz);
            };
            for (let i = 0; i < 8; i++) {
                const [x0, y0] = ring[i]!;
                const [x1, y1] = ring[(i + 1) % 8]!;
                pushTri(0, 0, depth, x1, y1, 0, x0, y0, 0);
                pushTri(0, 0, -depth, x0, y0, 0, x1, y1, 0);
            }
            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
            geo.computeVertexNormals();
            return geo;
        };

        const starGeo = buildStarlightCrystalGeometry(0.165, 0.044, 0.036);
        const starMat = new THREE.MeshBasicMaterial({ color: 0x547eff });
        const starInnerGeo = buildStarlightCrystalGeometry(0.10, 0.028, 0.024);
        const starInnerMat = new THREE.MeshBasicMaterial({ color: 0xd4e8ff });
        const starCoreGeo = new THREE.OctahedronGeometry(0.028, 0);
        const starCoreMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        const starGlowGeo = buildStarlightCrystalGeometry(0.23, 0.065, 0.048);
        const starGlowMat = new THREE.MeshBasicMaterial({
            color: 0x89b8ff,
            transparent: true,
            opacity: 0.34,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
        });
        this.geos.push(starGeo, starInnerGeo, starCoreGeo, starGlowGeo);
        this.mats.push(starMat, starInnerMat, starCoreMat, starGlowMat);
        const innerStarMesh = new THREE.Mesh(starInnerGeo, starInnerMat);
        innerStarMesh.rotation.z = Math.PI / 4;
        this.heldStarlight.add(
            new THREE.Mesh(starGeo, starMat),
            innerStarMesh,
            new THREE.Mesh(starCoreGeo, starCoreMat),
            new THREE.Mesh(starGlowGeo, starGlowMat),
        );
        this.heldStarlight.position.set(0, -0.35, 0.04);
        this.heldStarlight.visible = false;
        this.rightArmPivot.add(this.heldStarlight);

        this.heldUkulele = buildSunStarUkulele();
        this.heldUkulele.group.position.set(0.02, 0.58, 0.245);
        this.heldUkulele.group.rotation.set(-0.18, 0.08, -1.16);
        this.heldUkulele.group.scale.setScalar(0.92);
        this.heldUkulele.group.visible = false;
        this.torsoGroup.add(this.heldUkulele.group);

        this.heldOcarina = buildCoastalOcarina();
        this.heldOcarina.group.position.set(0.015, 0.91, 0.245);
        this.heldOcarina.group.rotation.set(0.24, -0.06, -0.08);
        this.heldOcarina.group.scale.setScalar(0.95);
        this.heldOcarina.group.visible = false;
        this.torsoGroup.add(this.heldOcarina.group);

        this.heldKalimba = buildHeldGlassKalimba();
        this.heldKalimba.group.position.set(0.0, 0.63, 0.27);
        this.heldKalimba.group.rotation.set(-0.55, 0, 0);
        this.heldKalimba.group.scale.setScalar(0.88);
        this.heldKalimba.group.visible = false;
        this.torsoGroup.add(this.heldKalimba.group);

        this.heldBambooFlute = buildHollowBambooFlute();
        this.heldBambooFlute.group.position.set(0.115, 0.945, 0.225);
        this.heldBambooFlute.group.rotation.set(0.08, -0.06, -0.1);
        this.heldBambooFlute.group.scale.setScalar(0.96);
        this.heldBambooFlute.group.visible = false;
        this.torsoGroup.add(this.heldBambooFlute.group);

        // -----------------------------------------------------------------------
        // 4. Star-Speckled Gold-Trimmed Cape & Soft Draped Cowl Scarf
        // -----------------------------------------------------------------------
        this.cloakPivot.position.set(0, 0.87, 0);
        this.torsoGroup.add(this.cloakPivot);

        const cloakGeo = createPleatedCloakGeometry(
            0.235,
            0.375,
            0.7,
            -Math.PI * 0.58,
            Math.PI * 1.16,
            0.042,
        );
        const cloakMesh = new THREE.Mesh(cloakGeo, this.cloakMat);
        cloakMesh.position.set(0, -0.35, -0.025);
        cloakMesh.rotation.y = Math.PI;
        cloakMesh.castShadow = true;
        cloakMesh.receiveShadow = true;
        this.cloakPivot.add(cloakMesh);

        const cloakLiningGeo = createPleatedCloakGeometry(
            0.226,
            0.362,
            0.685,
            -Math.PI * 0.57,
            Math.PI * 1.14,
            0.036,
        );
        const cloakLiningMesh = new THREE.Mesh(cloakLiningGeo, this.cloakLiningMat);
        cloakLiningMesh.position.set(0, -0.35, -0.025);
        cloakLiningMesh.rotation.y = Math.PI;
        this.cloakPivot.add(cloakLiningMesh);

        const mantleGeo = new THREE.SphereGeometry(
            0.255,
            20,
            10,
            0,
            Math.PI * 2,
            0,
            Math.PI * 0.44,
        );
        const mantle = new THREE.Mesh(mantleGeo, this.cloakMat);
        mantle.scale.set(1.06, 0.62, 1.02);
        mantle.position.y = -0.095;
        mantle.castShadow = true;
        this.cloakPivot.add(mantle);

        const shoulderTrimGeo = new THREE.TorusGeometry(0.195, 0.013, 8, 22);
        const shoulderTrim = new THREE.Mesh(shoulderTrimGeo, brassMat);
        shoulderTrim.rotation.x = Math.PI / 2;
        shoulderTrim.position.y = -0.015;
        this.cloakPivot.add(shoulderTrim);

        // Custom 3D cloak extras mount (valleyWeave, winterHearth, etc. via cloaks/CloakStyle.ts)
        this.cloakPivot.add(this.cloakExtrasMount);
        this.setCloak(initialCloak);

        const cowlDrapeProfile = [
            new THREE.Vector2(0.195, -0.055),
            new THREE.Vector2(0.205, -0.015),
            new THREE.Vector2(0.182, 0.025),
            new THREE.Vector2(0.168, 0.068),
            new THREE.Vector2(0.145, 0.088),
        ];
        const cowlDrapeGeo = new THREE.LatheGeometry(cowlDrapeProfile, 24);
        const cowlDrape = new THREE.Mesh(cowlDrapeGeo, cowlMat);
        cowlDrape.position.set(0, 0.855, 0.006);
        cowlDrape.scale.set(1.02, 1.0, 0.96);
        cowlDrape.castShadow = true;
        cowlDrape.receiveShadow = true;
        this.torsoGroup.add(cowlDrape);

        const foldGeo = new THREE.TorusGeometry(0.165, 0.032, 10, 24);
        const fold = new THREE.Mesh(foldGeo, cowlDarkMat);
        fold.rotation.set(Math.PI / 2 + 0.14, 0.06, -0.1);
        fold.position.set(0, 0.878, 0.012);
        fold.scale.set(1.02, 0.96, 0.85);
        this.torsoGroup.add(fold);

        const scarfTailGeo = new THREE.BoxGeometry(0.085, 0.3, 0.024);
        scarfTailGeo.translate(0, -0.15, 0);

        this.scarfTailL.position.set(-0.072, 0.86, -0.155);
        this.scarfTailL.rotation.set(0.18, 0.12, -0.12);
        const tailMeshL = new THREE.Mesh(scarfTailGeo, cowlMat);
        tailMeshL.castShadow = true;
        this.scarfTailL.add(tailMeshL);
        this.torsoGroup.add(this.scarfTailL);

        this.scarfTailR.position.set(0.052, 0.86, -0.162);
        this.scarfTailR.rotation.set(0.24, -0.1, 0.1);
        const tailMeshR = new THREE.Mesh(scarfTailGeo, cowlDarkMat);
        tailMeshR.scale.set(0.88, 0.82, 1);
        tailMeshR.castShadow = true;
        this.scarfTailR.add(tailMeshR);
        this.torsoGroup.add(this.scarfTailR);

        // -----------------------------------------------------------------------
        // 5. Round Spirit Head, Mouthless Painted-Blush Face & Glowing Eyes
        // -----------------------------------------------------------------------
        this.headPivot.position.set(0, 1.075, 0.01);
        this.torsoGroup.add(this.headPivot);

        const headGeo = new THREE.SphereGeometry(0.188, 24, 20);
        const head = new THREE.Mesh(headGeo, faceMat);
        head.scale.set(1.05, 0.95, 0.97);
        head.rotation.y = -Math.PI / 2;
        head.castShadow = true;
        head.receiveShadow = true;
        this.headPivot.add(head);

        const eyeOutlineGeo = new THREE.SphereGeometry(0.031, 14, 10);
        const eyeGlowGeo = new THREE.SphereGeometry(0.024, 14, 10);
        const glintGeo = new THREE.SphereGeometry(0.008, 6, 6);
        const browGeo = new THREE.CapsuleGeometry(0.01, 0.022, 6, 8);

        const buildEye = (side: -1 | 1, eyeGroup: THREE.Group): void => {
            eyeGroup.position.set(side * 0.068, -0.02, 0.169);
            eyeGroup.rotation.y = side * 0.2;
            this.headPivot.add(eyeGroup);

            const outline = new THREE.Mesh(eyeOutlineGeo, this.eyeOutlineMat);
            outline.scale.set(1.0, 1.12, 0.42);
            eyeGroup.add(outline);

            const glow = new THREE.Mesh(eyeGlowGeo, this.eyeGlowMat);
            glow.scale.set(0.92, 1.06, 0.48);
            glow.position.z = 0.005;
            eyeGroup.add(glow);

            const glint = new THREE.Mesh(glintGeo, this.eyeGlintMat);
            glint.position.set(side * 0.006, 0.008, 0.016);
            eyeGroup.add(glint);

            const brow = new THREE.Mesh(browGeo, browMat);
            brow.scale.set(1.0, 1.0, 0.55);
            brow.position.set(side * 0.068, 0.032, 0.171);
            brow.rotation.set(-0.18, side * 0.22, Math.PI / 2 - side * 0.14);
            this.headPivot.add(brow);
        };

        buildEye(-1, this.leftEyeGroup);
        buildEye(1, this.rightEyeGroup);

        // -----------------------------------------------------------------------
        // 6. Customizable Hair & Head Accessory Mounts
        // -----------------------------------------------------------------------
        this.headPivot.add(this.hairGroup);
        this.headPivot.add(this.headAccessoryGroup);
        this.setHairStyle(initialHair);
        this.setHeadAccessory(initialHeadAccessory);

        this.geos.push(
            shadowGeo,
            thighGeo,
            kneeCapGeo,
            shinGeo,
            bootFootGeo,
            tunicGeo,
            beltGeo,
            hemTrimGeo,
            pouchGeo,
            flapGeo,
            buckleGeo,
            sleeveGeo,
            handGeo,
            cloakGeo,
            cloakLiningGeo,
            mantleGeo,
            shoulderTrimGeo,
            cowlDrapeGeo,
            foldGeo,
            scarfTailGeo,
            headGeo,
            eyeOutlineGeo,
            eyeGlowGeo,
            glintGeo,
            browGeo,
        );
    }

    public setHairStyle(hairId: HairId): void {
        if (this.currentHairId === hairId && this.activeHair) return;
        if (this.activeHair) {
            this.hairGroup.remove(this.activeHair.group);
            this.activeHair.dispose();
            this.activeHair = null;
        }
        const nextHair = buildHairStyle(hairId, this.hairMat);
        this.hairGroup.add(nextHair.group);
        this.activeHair = nextHair;
        this.currentHairId = hairId;

        if (this.currentCloakId) {
            const wantsCompact = LONG_BACK_HAIR_IDS.has(this.currentHairId);
            if (wantsCompact !== this.currentCloakCompactHood) {
                this.setCloak(this.currentCloakId);
            }
        }
    }

    public setHeadAccessory(accessoryId: HeadAccessoryId): void {
        const normalized: HeadAccessoryId = accessoryId ?? null;
        if (this.currentHeadAccessoryId === normalized) return;
        if (this.activeHeadAccessory) {
            this.headAccessoryGroup.remove(this.activeHeadAccessory.group);
            this.activeHeadAccessory.dispose();
            this.activeHeadAccessory = null;
        }
        this.currentHeadAccessoryId = normalized;
        if (!normalized) return;
        const nextAccessory = buildHeadAccessory(normalized);
        if (nextAccessory) {
            this.headAccessoryGroup.add(nextAccessory.group);
            this.activeHeadAccessory = nextAccessory;
        }
    }

    public setCloak(cloakId: CloakId): void {
        const pal = CLOAK_PALETTES[cloakId];
        this.cloakMat.color.setHex(pal.main);
        this.cloakLiningMat.color.setHex(pal.lining);

        const wantsCompact = LONG_BACK_HAIR_IDS.has(this.currentHairId ?? '');
        const cloakChanged = this.currentCloakId !== cloakId;
        const hoodModeChanged = wantsCompact !== this.currentCloakCompactHood;
        if (!cloakChanged && !hoodModeChanged) return;

        this.currentCloakId = cloakId;
        this.currentCloakCompactHood = wantsCompact;

        // Clean up previous custom cloak extras
        if (this.activeCloakExtras) {
            this.cloakExtrasMount.remove(this.activeCloakExtras.group);
            this.activeCloakExtras.dispose();
            this.activeCloakExtras = null;
        }

        const customStyle = getCustomCloakStyle(cloakId);

        if (cloakChanged) {
            if (this.activeCustomCloakTex) {
                this.activeCustomCloakTex.dispose();
                this.activeCustomCloakTex = null;
            }
            let nextMap: THREE.CanvasTexture = this.fabricTex;
            if (customStyle?.buildTexture) {
                this.activeCustomCloakTex = customStyle.buildTexture();
                nextMap = this.activeCustomCloakTex;
            }
            if (this.cloakMat.map !== nextMap) {
                this.cloakMat.map = nextMap;
                this.cloakMat.needsUpdate = true;
            }
        }

        if (customStyle?.buildExtras) {
            this.activeCloakExtras = customStyle.buildExtras({ compactHood: wantsCompact });
            this.cloakExtrasMount.add(this.activeCloakExtras.group);
        }
    }

    public setOutfit(outfitId: OutfitId): void {
        const pal = OUTFIT_PALETTES[outfitId];
        this.tunicMat.color.setHex(pal.tunic);
        // For patterned outfits (e.g. hearthKnit), keep sleeves in warm oatmeal knit matching the bodice
        this.sleeveMat.color.setHex(outfitId === 'hearthKnit' ? 0xefe7d6 : pal.tunic);
        this.tunicTrimMat.color.setHex(pal.trim);
        this.cowlMat.color.setHex(pal.cowl);
        this.cowlDarkMat.color.setHex(pal.cowlDark);

        if (this.currentOutfitId === outfitId) return;
        this.currentOutfitId = outfitId;

        if (this.activeOutfitExtras) {
            this.outfitTorsoMount.remove(this.activeOutfitExtras.torsoGroup);
            if (this.activeOutfitExtras.leftArmGroup) {
                this.outfitLeftArmMount.remove(this.activeOutfitExtras.leftArmGroup);
            }
            if (this.activeOutfitExtras.rightArmGroup) {
                this.outfitRightArmMount.remove(this.activeOutfitExtras.rightArmGroup);
            }
            this.activeOutfitExtras.dispose();
            this.activeOutfitExtras = null;
        }
        if (this.activeCustomOutfitTex) {
            this.activeCustomOutfitTex.dispose();
            this.activeCustomOutfitTex = null;
        }

        const customStyle = getCustomOutfitStyle(outfitId);
        let nextMap: THREE.CanvasTexture | null = null;
        if (customStyle?.buildTexture) {
            this.activeCustomOutfitTex = customStyle.buildTexture();
            nextMap = this.activeCustomOutfitTex;
        }
        if (this.tunicMat.map !== nextMap) {
            this.tunicMat.map = nextMap;
            this.tunicMat.needsUpdate = true;
        }
        if (customStyle?.buildExtras) {
            this.activeOutfitExtras = customStyle.buildExtras();
            this.outfitTorsoMount.add(this.activeOutfitExtras.torsoGroup);
            if (this.activeOutfitExtras.leftArmGroup) {
                this.outfitLeftArmMount.add(this.activeOutfitExtras.leftArmGroup);
            }
            if (this.activeOutfitExtras.rightArmGroup) {
                this.outfitRightArmMount.add(this.activeOutfitExtras.rightArmGroup);
            }
        }
    }

    public setWearHat(_wearHat: boolean): void { }

    private updateEyes(dt: number, isSitting: boolean): void {
        let desiredClosed = 0.0;

        if (isSitting) {
            if (this.benchNapRemaining > 0) {
                this.benchNapRemaining = Math.max(0, this.benchNapRemaining - dt);
                desiredClosed = 1.0;
                if (this.benchNapRemaining === 0) {
                    this.benchNapCooldown = 4.5 + Math.random() * 5.0;
                    this.blinkTimer = 2.5 + Math.random() * 2.5;
                }
            } else {
                this.benchNapCooldown -= dt;
                if (this.benchNapCooldown <= 0) {
                    this.benchNapRemaining = 2.5 + Math.random() * 2.3;
                    desiredClosed = 1.0;
                }
            }
        } else {
            this.benchNapRemaining = 0;
            this.benchNapCooldown = 3.5 + Math.random() * 3.5;
        }

        if (desiredClosed < 0.5) {
            if (this.blinkRemaining > 0) {
                this.blinkRemaining = Math.max(0, this.blinkRemaining - dt);
                desiredClosed = 1.0;
            } else {
                this.blinkTimer -= dt;
                if (this.blinkTimer <= 0) {
                    this.blinkRemaining = 0.13;
                    this.blinkTimer = 2.6 + Math.random() * 3.4;
                    desiredClosed = 1.0;
                }
            }
        }

        const lerpSpeed = this.blinkRemaining > 0 ? 28.0 : isSitting ? 5.5 : 16.0;
        this.eyeCloseBlend = THREE.MathUtils.lerp(
            this.eyeCloseBlend,
            desiredClosed,
            Math.min(1, dt * lerpSpeed),
        );

        const scaleX = THREE.MathUtils.lerp(1.0, 1.18, this.eyeCloseBlend);
        const scaleY = THREE.MathUtils.lerp(1.0, 0.24, this.eyeCloseBlend);
        this.leftEyeGroup.scale.set(scaleX, scaleY, 1.0);
        this.rightEyeGroup.scale.set(scaleX, scaleY, 1.0);

        const awakeGlow = 1.0 - this.eyeCloseBlend;
        this.eyeGlowMat.opacity = Math.max(0.04, awakeGlow);
        this.eyeGlowMat.emissiveIntensity = 0.95 * awakeGlow;
        this.eyeGlintMat.opacity = 0.95 * awakeGlow * awakeGlow;
    }

    public updateBlinkAndScarf(dt: number, elapsedTime: number, windStrength: number): void {
        this.updateEyes(dt, false);

        this.hairGroup.rotation.z = Math.sin(elapsedTime * 2.1) * (0.01 + windStrength * 0.015);

        const flutterSpeed = 2.6 + windStrength * 5.2;
        const lift = 0.16 + windStrength * 0.55;
        this.scarfTailL.rotation.x = THREE.MathUtils.lerp(
            this.scarfTailL.rotation.x,
            lift + Math.sin(elapsedTime * flutterSpeed) * (0.08 + windStrength * 0.14),
            Math.min(1, dt * 8),
        );
        this.scarfTailR.rotation.x = THREE.MathUtils.lerp(
            this.scarfTailR.rotation.x,
            lift +
            0.06 +
            Math.cos(elapsedTime * flutterSpeed * 0.92 + 0.8) * (0.09 + windStrength * 0.15),
            Math.min(1, dt * 8),
        );
        this.scarfTailL.rotation.z = -0.12 + Math.sin(elapsedTime * 1.9) * 0.06;
        this.scarfTailR.rotation.z = 0.1 + Math.cos(elapsedTime * 1.7 + 0.5) * 0.06;
    }

    public updateJumpPose(dt: number, elapsedTime: number): void {
        this.bodyGroup.position.y = THREE.MathUtils.lerp(this.bodyGroup.position.y, 0.04, dt * 8);
        this.bodyGroup.position.z = THREE.MathUtils.lerp(this.bodyGroup.position.z, 0, dt * 8);
        this.torsoGroup.rotation.x = THREE.MathUtils.lerp(this.torsoGroup.rotation.x, 0.08, dt * 8);
        this.leftHipPivot.rotation.x = THREE.MathUtils.lerp(this.leftHipPivot.rotation.x, -0.58, dt * 10);
        this.rightHipPivot.rotation.x = THREE.MathUtils.lerp(this.rightHipPivot.rotation.x, 0.18, dt * 10);
        this.leftKneePivot.rotation.x = THREE.MathUtils.lerp(this.leftKneePivot.rotation.x, 0.72, dt * 10);
        this.rightKneePivot.rotation.x = THREE.MathUtils.lerp(this.rightKneePivot.rotation.x, 0.42, dt * 10);
        this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, -0.35, dt * 8);
        this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, -0.35, dt * 8);
        this.leftArmPivot.rotation.z = THREE.MathUtils.lerp(this.leftArmPivot.rotation.z, -0.52, dt * 8);
        this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(this.rightArmPivot.rotation.z, 0.52, dt * 8);
        this.cloakPivot.rotation.x = THREE.MathUtils.lerp(this.cloakPivot.rotation.x, 0.48, dt * 8);
        this.cloakPivot.scale.y = THREE.MathUtils.lerp(this.cloakPivot.scale.y, 1.0, dt * 8);
        this.headPivot.rotation.y = THREE.MathUtils.lerp(this.headPivot.rotation.y, 0, dt * 8);
        this.headPivot.rotation.x = THREE.MathUtils.lerp(this.headPivot.rotation.x, -0.1, dt * 8);
        this.updateBlinkAndScarf(dt, elapsedTime, 0.9);
    }

    public updateGlideJumpPose(
        dt: number,
        elapsedTime: number,
        velY: number,
        moving: boolean,
    ): void {
        const rate = Math.min(1, dt * 8);
        const rising = THREE.MathUtils.clamp(velY / 3.8, -1, 1); // +1 rising, -1 descending
        const flutter = Math.sin(elapsedTime * 3.6);

        // Keep bodyGroup smoothly elevated so jumping from/to floating idle has zero snap
        this.bodyGroup.position.y = THREE.MathUtils.lerp(
            this.bodyGroup.position.y,
            0.36 + Math.max(0, rising) * 0.06,
            rate,
        );
        this.bodyGroup.position.z = THREE.MathUtils.lerp(this.bodyGroup.position.z, 0, rate);

        const targetTorsoX = moving
            ? 0.22 + (1 - Math.max(0, rising)) * 0.22
            : -0.12 * Math.max(0, rising) - 0.03;
        this.torsoGroup.rotation.x = THREE.MathUtils.lerp(this.torsoGroup.rotation.x, targetTorsoX, rate);

        this.headPivot.rotation.y = THREE.MathUtils.lerp(this.headPivot.rotation.y, 0, rate);
        this.headPivot.rotation.x = THREE.MathUtils.lerp(
            this.headPivot.rotation.x,
            moving ? -0.24 : -0.1 - Math.max(0, rising) * 0.08,
            rate,
        );

        // Graceful soaring legs (gently tucked on rise, trailing smoothly on glide descent)
        const targetLeftHip = moving ? 0.36 + flutter * 0.06 : -0.18 + Math.max(0, rising) * -0.14;
        const targetRightHip = moving ? 0.2 - flutter * 0.06 : 0.16 + flutter * 0.05;
        const targetLeftKnee = moving ? 0.38 : 0.48 + Math.max(0, rising) * 0.16;
        const targetRightKnee = moving ? 0.5 : 0.26;
        this.leftHipPivot.rotation.x = THREE.MathUtils.lerp(this.leftHipPivot.rotation.x, targetLeftHip, rate);
        this.rightHipPivot.rotation.x = THREE.MathUtils.lerp(this.rightHipPivot.rotation.x, targetRightHip, rate);
        this.leftKneePivot.rotation.x = THREE.MathUtils.lerp(this.leftKneePivot.rotation.x, targetLeftKnee, rate);
        this.rightKneePivot.rotation.x = THREE.MathUtils.lerp(this.rightKneePivot.rotation.x, targetRightKnee, rate);

        // Buoyant soaring arms: lifted on ascent, spread wide/swept back on descent
        const targetArmX = moving ? 0.32 - Math.max(0, rising) * 0.28 : -0.22 * Math.max(0, rising) + 0.06;
        const targetArmZ = 0.72 + Math.max(0, rising) * 0.14 + flutter * 0.04;
        this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, targetArmX, rate);
        this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, targetArmX, rate);
        this.leftArmPivot.rotation.z = THREE.MathUtils.lerp(this.leftArmPivot.rotation.z, -targetArmZ, rate);
        this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(this.rightArmPivot.rotation.z, targetArmZ, rate);

        this.cloakPivot.rotation.x = THREE.MathUtils.lerp(
            this.cloakPivot.rotation.x,
            (moving ? 0.24 : 0.2) + Math.sin(elapsedTime * 6.0) * 0.07,
            rate,
        );
        this.cloakPivot.rotation.z = THREE.MathUtils.lerp(
            this.cloakPivot.rotation.z,
            Math.sin(elapsedTime * 3.8) * 0.045,
            rate,
        );
        this.cloakPivot.scale.y = THREE.MathUtils.lerp(this.cloakPivot.scale.y, 1.0, rate);
        this.updateBlinkAndScarf(dt, elapsedTime, moving ? 1.15 : 0.75);
    }

    public updateSitPose(dt: number, elapsedTime: number): void {
        const breathe = Math.sin(elapsedTime * 1.7) * 0.01;
        this.bodyGroup.position.y = THREE.MathUtils.lerp(this.bodyGroup.position.y, -0.03 + breathe, dt * 8);
        this.bodyGroup.position.z = THREE.MathUtils.lerp(this.bodyGroup.position.z, 0.05, dt * 8);
        this.torsoGroup.rotation.x = THREE.MathUtils.lerp(this.torsoGroup.rotation.x, -0.04, dt * 6);

        this.leftHipPivot.rotation.x = THREE.MathUtils.lerp(this.leftHipPivot.rotation.x, -1.42, dt * 8);
        this.rightHipPivot.rotation.x = THREE.MathUtils.lerp(this.rightHipPivot.rotation.x, -1.42, dt * 8);
        this.leftKneePivot.rotation.x = THREE.MathUtils.lerp(
            this.leftKneePivot.rotation.x,
            1.32 + Math.sin(elapsedTime * 1.1) * 0.05,
            dt * 8,
        );
        this.rightKneePivot.rotation.x = THREE.MathUtils.lerp(
            this.rightKneePivot.rotation.x,
            1.32 + Math.cos(elapsedTime * 1.1) * 0.05,
            dt * 8,
        );

        this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, -0.68, dt * 8);
        this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, -0.68, dt * 8);
        this.leftArmPivot.rotation.z = THREE.MathUtils.lerp(this.leftArmPivot.rotation.z, 0.16, dt * 8);
        this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(this.rightArmPivot.rotation.z, -0.16, dt * 8);

        this.cloakPivot.rotation.x = THREE.MathUtils.lerp(this.cloakPivot.rotation.x, 0.34, dt * 6);
        this.cloakPivot.scale.y = THREE.MathUtils.lerp(this.cloakPivot.scale.y, 0.84, dt * 6);

        this.headPivot.rotation.y = THREE.MathUtils.lerp(
            this.headPivot.rotation.y,
            Math.sin(elapsedTime * 0.42) * 0.22,
            dt * 2.5,
        );
        this.headPivot.rotation.x = THREE.MathUtils.lerp(
            this.headPivot.rotation.x,
            0.04 + Math.sin(elapsedTime * 0.68) * 0.04,
            dt * 2.5,
        );

        this.updateEyes(dt, true);
        this.hairGroup.rotation.z = Math.sin(elapsedTime * 1.6) * 0.008;
        this.scarfTailL.rotation.x = THREE.MathUtils.lerp(
            this.scarfTailL.rotation.x,
            0.22 + Math.sin(elapsedTime * 2.2) * 0.05,
            Math.min(1, dt * 6),
        );
        this.scarfTailR.rotation.x = THREE.MathUtils.lerp(
            this.scarfTailR.rotation.x,
            0.28 + Math.cos(elapsedTime * 2.0 + 0.7) * 0.05,
            Math.min(1, dt * 6),
        );
    }

    public updatePrayPose(dt: number, elapsedTime: number): void {
        const breathe = Math.sin(elapsedTime * 1.5) * 0.008;
        const rate = Math.min(1, dt * 7);

        // Serene kneel with slightly bowed torso and head
        this.bodyGroup.position.y = THREE.MathUtils.lerp(this.bodyGroup.position.y, -0.13 + breathe, rate);
        this.bodyGroup.position.z = THREE.MathUtils.lerp(this.bodyGroup.position.z, 0.02, rate);
        this.torsoGroup.rotation.x = THREE.MathUtils.lerp(this.torsoGroup.rotation.x, 0.2, rate);

        this.leftHipPivot.rotation.x = THREE.MathUtils.lerp(this.leftHipPivot.rotation.x, -0.14, rate);
        this.rightHipPivot.rotation.x = THREE.MathUtils.lerp(this.rightHipPivot.rotation.x, -0.14, rate);
        this.leftKneePivot.rotation.x = THREE.MathUtils.lerp(this.leftKneePivot.rotation.x, 1.52, rate);
        this.rightKneePivot.rotation.x = THREE.MathUtils.lerp(this.rightKneePivot.rotation.x, 1.52, rate);

        // Arms raised forward and inward with hands pressed together in front of chest
        this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, -0.98, rate);
        this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, -0.98, rate);
        this.leftArmPivot.rotation.z = THREE.MathUtils.lerp(this.leftArmPivot.rotation.z, 0.56, rate);
        this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(this.rightArmPivot.rotation.z, -0.56, rate);

        this.cloakPivot.rotation.x = THREE.MathUtils.lerp(
            this.cloakPivot.rotation.x,
            0.26 + Math.sin(elapsedTime * 1.9) * 0.025,
            rate,
        );
        this.cloakPivot.scale.y = THREE.MathUtils.lerp(this.cloakPivot.scale.y, 0.88, rate);

        this.headPivot.rotation.y = THREE.MathUtils.lerp(this.headPivot.rotation.y, 0, rate);
        this.headPivot.rotation.x = THREE.MathUtils.lerp(
            this.headPivot.rotation.x,
            0.24 + Math.sin(elapsedTime * 1.4) * 0.02,
            rate,
        );

        this.updateEyes(dt, true);
        this.hairGroup.rotation.z = Math.sin(elapsedTime * 1.5) * 0.006;
        this.scarfTailL.rotation.x = THREE.MathUtils.lerp(
            this.scarfTailL.rotation.x,
            0.22 + Math.sin(elapsedTime * 2.1) * 0.04,
            rate,
        );
        this.scarfTailR.rotation.x = THREE.MathUtils.lerp(
            this.scarfTailR.rotation.x,
            0.26 + Math.cos(elapsedTime * 1.9 + 0.6) * 0.04,
            rate,
        );
    }

    public resetStandingNeutral(dt: number): void {
        this.bodyGroup.position.z = THREE.MathUtils.lerp(this.bodyGroup.position.z, 0, dt * 8);
        this.torsoGroup.rotation.z = THREE.MathUtils.lerp(this.torsoGroup.rotation.z, 0, dt * 8);
        this.cloakPivot.rotation.z = THREE.MathUtils.lerp(this.cloakPivot.rotation.z, 0, dt * 8);
        this.cloakPivot.scale.y = THREE.MathUtils.lerp(this.cloakPivot.scale.y, 1.0, dt * 8);
        this.headPivot.rotation.y = THREE.MathUtils.lerp(this.headPivot.rotation.y, 0, dt * 6);
        this.headPivot.rotation.x = THREE.MathUtils.lerp(this.headPivot.rotation.x, 0, dt * 6);
        this.headPivot.rotation.z = THREE.MathUtils.lerp(this.headPivot.rotation.z, 0, dt * 6);
    }

    public updateDrownPose(dt: number, elapsedTime: number, sinkProgress: number): void {
        const p = THREE.MathUtils.clamp(sinkProgress, 0, 1);
        const sink = p * p * (3 - 2 * p);
        const flailAmp = Math.sin(p * Math.PI * 0.85) * 0.65 + 0.35;
        const rate = Math.min(1, dt * 10);
        const bob = Math.sin(elapsedTime * (4.5 + flailAmp * 3.5)) * (0.025 + flailAmp * 0.025);

        this.bodyGroup.position.y = THREE.MathUtils.lerp(
            this.bodyGroup.position.y,
            -0.44 * sink + bob,
            rate,
        );
        this.bodyGroup.position.z = THREE.MathUtils.lerp(
            this.bodyGroup.position.z,
            -0.04 * sink,
            rate,
        );
        this.torsoGroup.rotation.x = THREE.MathUtils.lerp(
            this.torsoGroup.rotation.x,
            -0.18 * sink + Math.sin(elapsedTime * 5.2) * 0.07 * flailAmp,
            rate,
        );

        const armWave = Math.sin(elapsedTime * (5.0 + flailAmp * 5.0));
        this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(
            this.leftArmPivot.rotation.x,
            -1.65 + armWave * 0.55 * flailAmp,
            rate,
        );
        this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(
            this.rightArmPivot.rotation.x,
            -1.65 - armWave * 0.55 * flailAmp,
            rate,
        );
        this.leftArmPivot.rotation.z = THREE.MathUtils.lerp(
            this.leftArmPivot.rotation.z,
            -0.48 - Math.abs(armWave) * 0.25 * flailAmp,
            rate,
        );
        this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(
            this.rightArmPivot.rotation.z,
            0.48 + Math.abs(armWave) * 0.25 * flailAmp,
            rate,
        );

        const kick = Math.sin(elapsedTime * 7.5);
        this.leftHipPivot.rotation.x = THREE.MathUtils.lerp(
            this.leftHipPivot.rotation.x,
            kick * 0.42 * flailAmp - 0.18,
            rate,
        );
        this.rightHipPivot.rotation.x = THREE.MathUtils.lerp(
            this.rightHipPivot.rotation.x,
            -kick * 0.42 * flailAmp - 0.18,
            rate,
        );
        this.leftKneePivot.rotation.x = THREE.MathUtils.lerp(
            this.leftKneePivot.rotation.x,
            0.55 + Math.max(0, -kick) * 0.45,
            rate,
        );
        this.rightKneePivot.rotation.x = THREE.MathUtils.lerp(
            this.rightKneePivot.rotation.x,
            0.55 + Math.max(0, kick) * 0.45,
            rate,
        );

        this.headPivot.rotation.x = THREE.MathUtils.lerp(
            this.headPivot.rotation.x,
            -0.32 * sink + Math.sin(elapsedTime * 6.0) * 0.06,
            rate,
        );
        this.headPivot.rotation.y = THREE.MathUtils.lerp(
            this.headPivot.rotation.y,
            Math.sin(elapsedTime * 4.2) * 0.18 * flailAmp,
            rate,
        );
        this.headPivot.rotation.z = THREE.MathUtils.lerp(
            this.headPivot.rotation.z,
            Math.cos(elapsedTime * 4.6) * 0.1 * flailAmp,
            rate,
        );

        this.cloakPivot.rotation.x = THREE.MathUtils.lerp(
            this.cloakPivot.rotation.x,
            0.52 * sink,
            rate,
        );
        this.cloakPivot.scale.y = THREE.MathUtils.lerp(this.cloakPivot.scale.y, 0.9, rate);

        this.updateEyes(dt, true);
        this.hairGroup.rotation.z = Math.sin(elapsedTime * 4.8) * 0.018;
        this.scarfTailL.rotation.x = THREE.MathUtils.lerp(
            this.scarfTailL.rotation.x,
            0.35 + Math.sin(elapsedTime * 5.2) * 0.12,
            rate,
        );
        this.scarfTailR.rotation.x = THREE.MathUtils.lerp(
            this.scarfTailR.rotation.x,
            0.35 + Math.cos(elapsedTime * 4.9 + 0.6) * 0.12,
            rate,
        );
    }

    public updateWalkPose(
        dt: number,
        walkPhase: number,
        currentBoost: number,
        currentResistance: number,
    ): void {
        const swing = Math.sin(walkPhase);
        this.leftHipPivot.rotation.x = swing * 0.52;
        this.rightHipPivot.rotation.x = -swing * 0.52;
        this.leftKneePivot.rotation.x = Math.max(0, swing) * 0.48;
        this.rightKneePivot.rotation.x = Math.max(0, -swing) * 0.48;

        this.leftArmPivot.rotation.x = -swing * 0.36;
        this.rightArmPivot.rotation.x = swing * 0.36;
        this.leftArmPivot.rotation.z = THREE.MathUtils.lerp(this.leftArmPivot.rotation.z, -0.18, dt * 10);
        this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(this.rightArmPivot.rotation.z, 0.18, dt * 10);

        this.torsoGroup.rotation.x = THREE.MathUtils.lerp(
            this.torsoGroup.rotation.x,
            0.05 + currentBoost * 0.08 + currentResistance * 0.08,
            dt * 8,
        );
        this.bodyGroup.position.y = Math.abs(swing) * 0.052;
        this.cloakPivot.rotation.x =
            0.16 + currentBoost * 0.3 + Math.sin(walkPhase * 2) * 0.04;
    }

    public updateBlessingPose(dt: number, elapsedTime: number, progress: number): void {
        const lift = Math.sin(Math.max(0, Math.min(1, progress)) * Math.PI);
        const hover = lift * 0.36 + Math.sin(elapsedTime * 3.2) * 0.025 * lift;
        const rate = Math.min(1, dt * 7);

        this.bodyGroup.position.y = THREE.MathUtils.lerp(this.bodyGroup.position.y, hover, rate);
        this.bodyGroup.position.z = THREE.MathUtils.lerp(this.bodyGroup.position.z, 0, rate);
        this.torsoGroup.rotation.x = THREE.MathUtils.lerp(this.torsoGroup.rotation.x, -0.1 * lift, rate);

        this.leftHipPivot.rotation.x = THREE.MathUtils.lerp(this.leftHipPivot.rotation.x, -0.22 * lift, rate);
        this.rightHipPivot.rotation.x = THREE.MathUtils.lerp(this.rightHipPivot.rotation.x, 0.14 * lift, rate);
        this.leftKneePivot.rotation.x = THREE.MathUtils.lerp(this.leftKneePivot.rotation.x, 0.34 * lift, rate);
        this.rightKneePivot.rotation.x = THREE.MathUtils.lerp(this.rightKneePivot.rotation.x, 0.24 * lift, rate);

        this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, -0.32 * lift, rate);
        this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, -0.32 * lift, rate);
        this.leftArmPivot.rotation.z = THREE.MathUtils.lerp(
            this.leftArmPivot.rotation.z,
            -(0.18 + 0.72 * lift),
            rate,
        );
        this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(
            this.rightArmPivot.rotation.z,
            0.18 + 0.72 * lift,
            rate,
        );

        this.cloakPivot.rotation.x = THREE.MathUtils.lerp(
            this.cloakPivot.rotation.x,
            0.12 + 0.34 * lift + Math.sin(elapsedTime * 4.5) * 0.06 * lift,
            rate,
        );
        this.cloakPivot.scale.y = THREE.MathUtils.lerp(this.cloakPivot.scale.y, 1.0, rate);
        this.headPivot.rotation.y = THREE.MathUtils.lerp(this.headPivot.rotation.y, 0, rate);
        this.headPivot.rotation.x = THREE.MathUtils.lerp(this.headPivot.rotation.x, -0.28 * lift, rate);
        this.updateBlinkAndScarf(dt, elapsedTime, 0.35 + lift * 1.15);
    }

    public setHeldInstrument(id: InstrumentId | null): void {
        this.heldInstrumentId = id;
        if (this.heldUkulele) {
            this.heldUkulele.group.visible = id === 'ukulele';
        }
        if (this.heldOcarina) {
            this.heldOcarina.group.visible = id === 'ocarina';
        }
        if (this.heldKalimba) {
            this.heldKalimba.group.visible = id === 'glassKalimba';
        }
        if (this.heldBambooFlute) {
            this.heldBambooFlute.group.visible = id === 'bambooFlute';
        }
    }

    public updateInstrumentPose(
        dt: number,
        elapsedTime: number,
        strumImpulse: number,
        seated: boolean,
    ): void {
        const rate = Math.min(1, dt * 10);
        const sway = Math.sin(elapsedTime * 2.2) * 0.025;
        const strumKick = Math.sin(strumImpulse * Math.PI) * 0.22;

        if (!seated) {
            this.leftHipPivot.rotation.x = THREE.MathUtils.lerp(this.leftHipPivot.rotation.x, 0, rate);
            this.rightHipPivot.rotation.x = THREE.MathUtils.lerp(this.rightHipPivot.rotation.x, 0, rate);
            this.leftKneePivot.rotation.x = THREE.MathUtils.lerp(this.leftKneePivot.rotation.x, 0, rate);
            this.rightKneePivot.rotation.x = THREE.MathUtils.lerp(this.rightKneePivot.rotation.x, 0, rate);
            this.bodyGroup.position.y = THREE.MathUtils.lerp(
                this.bodyGroup.position.y,
                Math.sin(elapsedTime * 2.0) * 0.012,
                rate,
            );
            this.torsoGroup.rotation.x = THREE.MathUtils.lerp(this.torsoGroup.rotation.x, 0.04, rate);
        }

        if (this.heldInstrumentId === 'ocarina') {
            // Both hands cradle ocarina gently up toward the mouth
            const breathBob = strumKick * 0.16;
            this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, -1.28 - breathBob, rate);
            this.leftArmPivot.rotation.z = THREE.MathUtils.lerp(this.leftArmPivot.rotation.z, 0.42, rate);
            this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, -1.28 - breathBob, rate);
            this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(this.rightArmPivot.rotation.z, -0.42, rate);
            this.headPivot.rotation.x = THREE.MathUtils.lerp(this.headPivot.rotation.x, 0.12 + breathBob * 0.4, dt * 6);
            this.headPivot.rotation.z = THREE.MathUtils.lerp(this.headPivot.rotation.z, sway * 1.1, dt * 4);
            return;
        }

        if (this.heldInstrumentId === 'bambooFlute') {
            // Transverse flute pose: left hand crosses near embouchure, right hand extends out along bamboo tube
            const breathBob = strumKick * 0.18;
            this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, -1.32 - breathBob * 0.6, rate);
            this.leftArmPivot.rotation.z = THREE.MathUtils.lerp(this.leftArmPivot.rotation.z, 0.54, rate);
            this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, -1.26 - breathBob, rate);
            this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(this.rightArmPivot.rotation.z, 0.16 + sway * 0.8, rate);
            this.headPivot.rotation.x = THREE.MathUtils.lerp(this.headPivot.rotation.x, 0.08 + breathBob * 0.35, dt * 6);
            this.headPivot.rotation.z = THREE.MathUtils.lerp(this.headPivot.rotation.z, -0.09 + sway * 1.2, dt * 4);
            return;
        }

        if (this.heldInstrumentId === 'glassKalimba') {
            // Both hands cradle kalimba in front of torso with alternating thumb-pluck bounce
            const pluck = strumKick * 0.24;
            this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, -0.84 - pluck * 0.5, Math.min(1, dt * 14));
            this.leftArmPivot.rotation.z = THREE.MathUtils.lerp(this.leftArmPivot.rotation.z, 0.34, rate);
            this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, -0.84 - pluck, Math.min(1, dt * 14));
            this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(this.rightArmPivot.rotation.z, -0.34, rate);
            this.headPivot.rotation.x = THREE.MathUtils.lerp(this.headPivot.rotation.x, 0.18, dt * 5);
            this.headPivot.rotation.z = THREE.MathUtils.lerp(this.headPivot.rotation.z, sway * 1.2, dt * 4);
            return;
        }

        // Left hand supports ukulele neck; right hand strums over soundhole
        this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, -0.78, rate);
        this.leftArmPivot.rotation.z = THREE.MathUtils.lerp(this.leftArmPivot.rotation.z, 0.24, rate);
        this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(
            this.rightArmPivot.rotation.x,
            -0.88 - strumKick * 0.65,
            Math.min(1, dt * 16),
        );
        this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(
            this.rightArmPivot.rotation.z,
            -0.36 - strumKick + sway,
            Math.min(1, dt * 16),
        );
        this.headPivot.rotation.z = THREE.MathUtils.lerp(this.headPivot.rotation.z, sway * 1.4, dt * 4);
    }

    public updateIdlePose(dt: number, elapsedTime: number): void {
        this.leftHipPivot.rotation.x = THREE.MathUtils.lerp(this.leftHipPivot.rotation.x, 0, dt * 10);
        this.rightHipPivot.rotation.x = THREE.MathUtils.lerp(this.rightHipPivot.rotation.x, 0, dt * 10);
        this.leftKneePivot.rotation.x = THREE.MathUtils.lerp(this.leftKneePivot.rotation.x, 0, dt * 10);
        this.rightKneePivot.rotation.x = THREE.MathUtils.lerp(this.rightKneePivot.rotation.x, 0, dt * 10);
        this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, 0, dt * 8);
        this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, 0, dt * 8);
        this.leftArmPivot.rotation.z = THREE.MathUtils.lerp(this.leftArmPivot.rotation.z, -0.18, dt * 8);
        this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(this.rightArmPivot.rotation.z, 0.18, dt * 8);
        this.torsoGroup.rotation.x = THREE.MathUtils.lerp(this.torsoGroup.rotation.x, 0, dt * 8);

        this.bodyGroup.position.y = THREE.MathUtils.lerp(
            this.bodyGroup.position.y,
            Math.sin(elapsedTime * 2.0) * 0.014,
            dt * 8,
        );
        this.cloakPivot.rotation.x = THREE.MathUtils.lerp(
            this.cloakPivot.rotation.x,
            0.04 + Math.sin(elapsedTime * 1.6) * 0.02,
            dt * 6,
        );
    }

    public updateFloatIdlePose(dt: number, elapsedTime: number): void {
        const rate = Math.min(1, dt * 8);
        const bob = Math.sin(elapsedTime * 2.3) * 0.08;
        const sway = Math.sin(elapsedTime * 1.7);
        const drift = Math.cos(elapsedTime * 1.5);

        this.bodyGroup.position.y = THREE.MathUtils.lerp(
            this.bodyGroup.position.y,
            0.38 + bob,
            rate,
        );
        this.torsoGroup.rotation.x = THREE.MathUtils.lerp(
            this.torsoGroup.rotation.x,
            -0.06 + sway * 0.045,
            rate,
        );
        this.torsoGroup.rotation.z = THREE.MathUtils.lerp(
            this.torsoGroup.rotation.z,
            drift * 0.035,
            rate,
        );
        this.headPivot.rotation.x = THREE.MathUtils.lerp(
            this.headPivot.rotation.x,
            -0.04 + drift * 0.035,
            rate,
        );

        // Weightless suspended legs (one gently tucked, one relaxed)
        this.leftHipPivot.rotation.x = THREE.MathUtils.lerp(
            this.leftHipPivot.rotation.x,
            -0.24 + sway * 0.09,
            rate,
        );
        this.leftKneePivot.rotation.x = THREE.MathUtils.lerp(
            this.leftKneePivot.rotation.x,
            0.42 + drift * 0.09,
            rate,
        );
        this.rightHipPivot.rotation.x = THREE.MathUtils.lerp(
            this.rightHipPivot.rotation.x,
            0.14 - sway * 0.08,
            rate,
        );
        this.rightKneePivot.rotation.x = THREE.MathUtils.lerp(
            this.rightKneePivot.rotation.x,
            0.2 + sway * 0.08,
            rate,
        );

        // Softly lifted buoyant arms
        this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(
            this.leftArmPivot.rotation.x,
            0.08 + drift * 0.09,
            rate,
        );
        this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(
            this.rightArmPivot.rotation.x,
            0.08 - drift * 0.09,
            rate,
        );
        this.leftArmPivot.rotation.z = THREE.MathUtils.lerp(
            this.leftArmPivot.rotation.z,
            -0.46 - sway * 0.09,
            rate,
        );
        this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(
            this.rightArmPivot.rotation.z,
            0.46 + sway * 0.09,
            rate,
        );

        this.cloakPivot.rotation.x = THREE.MathUtils.lerp(
            this.cloakPivot.rotation.x,
            0.14 + Math.sin(elapsedTime * 2.8) * 0.06,
            rate,
        );
        this.cloakPivot.rotation.z = THREE.MathUtils.lerp(
            this.cloakPivot.rotation.z,
            sway * 0.035,
            rate,
        );
    }

    public updateFloatMovePose(dt: number, elapsedTime: number, speedFactor: number): void {
        const rate = Math.min(1, dt * 9);
        const s = THREE.MathUtils.clamp(speedFactor, 0, 1);
        const bob = Math.sin(elapsedTime * 3.4) * 0.065;
        const flutter = Math.sin(elapsedTime * 3.6);
        const wave = Math.cos(elapsedTime * 2.4);

        this.bodyGroup.position.y = THREE.MathUtils.lerp(
            this.bodyGroup.position.y,
            0.36 + bob,
            rate,
        );
        // Lean forward into the direction of travel like soaring/floating
        this.torsoGroup.rotation.x = THREE.MathUtils.lerp(
            this.torsoGroup.rotation.x,
            0.36 + s * 0.24 + wave * 0.035,
            rate,
        );
        this.torsoGroup.rotation.z = THREE.MathUtils.lerp(
            this.torsoGroup.rotation.z,
            Math.sin(elapsedTime * 2.1) * 0.045,
            rate,
        );
        // Keep head lifted to look forward along the glide path
        this.headPivot.rotation.x = THREE.MathUtils.lerp(
            this.headPivot.rotation.x,
            -0.26 - s * 0.14 - wave * 0.03,
            rate,
        );

        // Legs swept gracefully behind with gentle air-tread motion
        this.leftHipPivot.rotation.x = THREE.MathUtils.lerp(
            this.leftHipPivot.rotation.x,
            0.4 + s * 0.2 + flutter * 0.14,
            rate,
        );
        this.leftKneePivot.rotation.x = THREE.MathUtils.lerp(
            this.leftKneePivot.rotation.x,
            0.36 + s * 0.1 + wave * 0.12,
            rate,
        );
        this.rightHipPivot.rotation.x = THREE.MathUtils.lerp(
            this.rightHipPivot.rotation.x,
            0.26 + s * 0.16 - flutter * 0.14,
            rate,
        );
        this.rightKneePivot.rotation.x = THREE.MathUtils.lerp(
            this.rightKneePivot.rotation.x,
            0.46 + s * 0.1 - wave * 0.12,
            rate,
        );

        // Arms swept back & outward with buoyant air-current balance
        this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(
            this.leftArmPivot.rotation.x,
            0.46 + s * 0.24 + wave * 0.08,
            rate,
        );
        this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(
            this.rightArmPivot.rotation.x,
            0.46 + s * 0.24 - wave * 0.08,
            rate,
        );
        this.leftArmPivot.rotation.z = THREE.MathUtils.lerp(
            this.leftArmPivot.rotation.z,
            -0.52 - s * 0.14 - flutter * 0.09,
            rate,
        );
        this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(
            this.rightArmPivot.rotation.z,
            0.52 + s * 0.14 + flutter * 0.09,
            rate,
        );

        this.cloakPivot.rotation.x = THREE.MathUtils.lerp(
            this.cloakPivot.rotation.x,
            0.18 + s * 0.14 + Math.sin(elapsedTime * 5.8) * 0.065 + Math.cos(elapsedTime * 9.1) * 0.025,
            rate,
        );
        this.cloakPivot.rotation.z = THREE.MathUtils.lerp(
            this.cloakPivot.rotation.z,
            Math.sin(elapsedTime * 4.2) * 0.05,
            rate,
        );
    }

    public setHeldStarlight(visible: boolean): void {
        this.heldStarlight.visible = visible;
    }

    public updateMoonAbilityPose(
        dt: number,
        progress: number,
        kind: 'tide' | 'tidewalk' | 'glide',
    ): void {
        const rate = Math.min(1, dt * 14);
        const env = Math.sin(Math.max(0, Math.min(1, progress)) * Math.PI);
        if (kind === 'tide' || kind === 'glide') {
            this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, -1.5 * env, rate);
            this.leftArmPivot.rotation.z = THREE.MathUtils.lerp(this.leftArmPivot.rotation.z, -0.65 * env, rate);
            this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, -1.5 * env, rate);
            this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(this.rightArmPivot.rotation.z, 0.65 * env, rate);
            this.headPivot.rotation.x = THREE.MathUtils.lerp(this.headPivot.rotation.x, -0.18 * env, rate);
        } else {
            this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, -2.1 * env, rate);
            this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(this.rightArmPivot.rotation.z, -0.25 * env, rate);
            this.bodyGroup.position.y += 0.14 * env;
        }
    }

    public updateEmoteOfferPose(dt: number, elapsedTime: number, interactionId: string): void {
        const rate = Math.min(1, dt * 9);
        const sway = Math.sin(elapsedTime * 2.8) * 0.04;
        const isUnlock = interactionId.startsWith('unlock:');
        const isHighFive = interactionId === 'emote_high_five';
        const isHug = interactionId === 'emote_hug';
        const isMoonLink = interactionId === 'moon_link';
        const armX = isUnlock || isMoonLink ? -2.35 : isHighFive ? -2.28 : isHug ? -1.15 : -1.28;
        const armZ = isUnlock || isMoonLink ? -0.15 : isHighFive ? -0.22 : isHug ? -0.58 : -0.26;
        if (isUnlock || isMoonLink) {
            this.heldStarlight.rotation.y = elapsedTime * 2.2;
            const pulse = 1 + Math.sin(elapsedTime * 4.5) * 0.06;
            this.heldStarlight.scale.setScalar(pulse);
            this.heldStarlight.position.y = -0.36 + Math.sin(elapsedTime * 3.2) * 0.015;
        } else {
            this.heldStarlight.scale.setScalar(1);
            this.heldStarlight.position.y = -0.35;
        }

        this.leftHipPivot.rotation.x = THREE.MathUtils.lerp(this.leftHipPivot.rotation.x, 0, rate);
        this.rightHipPivot.rotation.x = THREE.MathUtils.lerp(this.rightHipPivot.rotation.x, 0, rate);
        this.leftKneePivot.rotation.x = THREE.MathUtils.lerp(this.leftKneePivot.rotation.x, 0, rate);
        this.rightKneePivot.rotation.x = THREE.MathUtils.lerp(this.rightKneePivot.rotation.x, 0, rate);

        this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(
            this.leftArmPivot.rotation.x,
            isHug ? -1.15 : 0.08,
            rate,
        );
        this.leftArmPivot.rotation.z = THREE.MathUtils.lerp(
            this.leftArmPivot.rotation.z,
            isHug ? 0.58 : -0.22,
            rate,
        );
        this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, armX + sway, rate);
        this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(this.rightArmPivot.rotation.z, armZ, rate);

        this.torsoGroup.rotation.x = THREE.MathUtils.lerp(this.torsoGroup.rotation.x, 0.05, rate);
        this.bodyGroup.position.y = THREE.MathUtils.lerp(
            this.bodyGroup.position.y,
            Math.sin(elapsedTime * 2.2) * 0.015,
            rate,
        );
        this.headPivot.rotation.x = THREE.MathUtils.lerp(this.headPivot.rotation.x, isUnlock ? -0.14 : -0.04, rate);
    }

    public updateCoopEmotePose(
        dt: number,
        elapsedTime: number,
        interactionId: string,
        progress: number,
    ): void {
        const p = Math.max(0, Math.min(1, progress));
        const rate = Math.min(1, dt * 16);
        const isHighFive = interactionId === 'emote_high_five';
        const isHug = interactionId === 'emote_hug';

        let leftArmX = isHighFive ? -0.45 * (1 - p) : 0.12;
        let leftArmZ = -0.28;
        let armX = 0;
        let armZ = 0.18;
        let hop = 0;
        let lean = 0;

        if (isHug) {
            if (p < 0.28) {
                const k = p / 0.28;
                armX = THREE.MathUtils.lerp(-0.2, -1.25, k);
                leftArmX = THREE.MathUtils.lerp(-0.2, -1.25, k);
                armZ = THREE.MathUtils.lerp(-0.2, -0.62, k);
                leftArmZ = THREE.MathUtils.lerp(0.2, 0.62, k);
                lean = 0.06 * k;
            } else if (p < 0.72) {
                const k = (p - 0.28) / 0.44;
                const squeeze = Math.sin(k * Math.PI);
                armX = THREE.MathUtils.lerp(-1.25, -1.55, squeeze);
                leftArmX = THREE.MathUtils.lerp(-1.25, -1.55, squeeze);
                armZ = THREE.MathUtils.lerp(-0.62, 0.22, Math.min(1, k * 1.4));
                leftArmZ = THREE.MathUtils.lerp(0.62, -0.22, Math.min(1, k * 1.4));
                lean = THREE.MathUtils.lerp(0.06, 0.16, squeeze);
                hop = Math.sin(k * Math.PI) * 0.04;
            } else {
                const k = (p - 0.72) / 0.28;
                const relax = k * k * (3 - 2 * k);
                armX = THREE.MathUtils.lerp(-1.25, 0, relax);
                leftArmX = THREE.MathUtils.lerp(-1.25, 0, relax);
                armZ = THREE.MathUtils.lerp(0.22, 0.18, relax);
                leftArmZ = THREE.MathUtils.lerp(-0.22, -0.28, relax);
                lean = THREE.MathUtils.lerp(0.16, 0, relax);
            }
        } else if (p < 0.34) {
            const k = p / 0.34;
            armX = THREE.MathUtils.lerp(-0.4, isHighFive ? -1.45 : -0.78, k);
            armZ = isHighFive ? -0.35 : -0.22;
            lean = -0.06 * k;
        } else if (p < 0.56) {
            const k = (p - 0.34) / 0.22;
            const impact = Math.sin(Math.min(1, k) * Math.PI * 0.5);
            armX = THREE.MathUtils.lerp(isHighFive ? -1.45 : -0.78, isHighFive ? -2.42 : -1.52, impact);
            armZ = isHighFive ? -0.28 : -0.26;
            lean = THREE.MathUtils.lerp(-0.06, 0.12, impact);
            hop = isHighFive ? Math.sin(k * Math.PI) * 0.14 : Math.sin(k * Math.PI) * 0.06;
        } else {
            const k = (p - 0.56) / 0.44;
            const relax = k * k * (3 - 2 * k);
            armX = THREE.MathUtils.lerp(isHighFive ? -2.42 : -1.52, 0, relax);
            armZ = THREE.MathUtils.lerp(isHighFive ? -0.28 : -0.26, 0.18, relax);
            lean = THREE.MathUtils.lerp(0.12, 0, relax);
            hop = (1 - relax) * 0.03 * Math.sin(elapsedTime * 8);
        }

        this.leftHipPivot.rotation.x = THREE.MathUtils.lerp(this.leftHipPivot.rotation.x, -hop * 1.4, rate);
        this.rightHipPivot.rotation.x = THREE.MathUtils.lerp(this.rightHipPivot.rotation.x, -hop * 1.4, rate);
        this.leftKneePivot.rotation.x = THREE.MathUtils.lerp(this.leftKneePivot.rotation.x, hop * 2.2, rate);
        this.rightKneePivot.rotation.x = THREE.MathUtils.lerp(this.rightKneePivot.rotation.x, hop * 2.2, rate);

        this.leftArmPivot.rotation.x = THREE.MathUtils.lerp(this.leftArmPivot.rotation.x, leftArmX, rate);
        this.leftArmPivot.rotation.z = THREE.MathUtils.lerp(this.leftArmPivot.rotation.z, leftArmZ, rate);
        this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, armX, rate);
        this.rightArmPivot.rotation.z = THREE.MathUtils.lerp(this.rightArmPivot.rotation.z, armZ, rate);

        this.torsoGroup.rotation.x = THREE.MathUtils.lerp(this.torsoGroup.rotation.x, lean, rate);
        this.bodyGroup.position.y = THREE.MathUtils.lerp(this.bodyGroup.position.y, hop, rate);
        this.headPivot.rotation.x = THREE.MathUtils.lerp(this.headPivot.rotation.x, lean * 0.5 - 0.04, rate);
        this.cloakPivot.rotation.x = THREE.MathUtils.lerp(
            this.cloakPivot.rotation.x,
            0.08 + hop * 1.2,
            rate,
        );
        this.updateBlinkAndScarf(dt, elapsedTime, 0.35 + hop * 3.0);
    }

    public dispose(): void {
        this.heldUkulele?.dispose();
        this.heldUkulele = null;
        this.heldOcarina?.dispose();
        this.heldOcarina = null;
        this.heldKalimba?.dispose();
        this.heldKalimba = null;
        this.heldBambooFlute?.dispose();
        this.heldBambooFlute = null;
        this.activeHair?.dispose();
        this.activeHair = null;
        this.activeHeadAccessory?.dispose();
        this.activeHeadAccessory = null;
        this.activeCloakExtras?.dispose();
        this.activeCloakExtras = null;
        this.activeCustomCloakTex?.dispose();
        this.activeCustomCloakTex = null;
        this.activeOutfitExtras?.dispose();
        this.activeOutfitExtras = null;
        this.activeCustomOutfitTex?.dispose();
        this.activeCustomOutfitTex = null;
        // fabricTex & faceTex are shared module-level textures reused across local & remote wanderers
        for (const g of this.geos) g.dispose();
        for (const m of this.mats) m.dispose();
    }
}
