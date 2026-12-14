import * as THREE from 'three';

export type SaltShrineVariant = 'Alabaster' | 'Starlight';

export interface SaltShrineOptions {
    readonly variant?: SaltShrineVariant;
    readonly seed?: number;
    readonly useOwnLight?: boolean;
}

/**
 * Procedural Glass Flats Salt Shrine: terraced alabaster-salt dais,
 * twin faceted crystal pillars + lunar lintel arch, floating lunar mirror ring,
 * and a luminous starlight prism core (distinct from the timber ForestShrine).
 */
export class SaltShrine {
    public readonly group = new THREE.Group();
    private readonly light: THREE.PointLight | null = null;
    private readonly corePrism: THREE.Mesh;
    private readonly coreMat: THREE.MeshBasicMaterial;
    private readonly moonRing: THREE.Mesh;
    private readonly moonRingMat: THREE.MeshBasicMaterial;
    private readonly haloRing: THREE.Mesh;
    private readonly haloMat: THREE.MeshBasicMaterial;
    private readonly geos: THREE.BufferGeometry[] = [];
    private readonly mats: THREE.Material[] = [];
    private readonly seed: number;
    private blessed = false;
    private pulse = 0;
    private lightIntensity = 0;

    constructor(opts: SaltShrineOptions = {}) {
        const variant = opts.variant ?? 'Alabaster';
        this.seed = opts.seed ?? 1.0;
        const isStarlight = variant === 'Starlight';

        const stoneMat = new THREE.MeshStandardMaterial({
            color: isStarlight ? 0xdde7f4 : 0xefe9dc,
            roughness: 0.72,
            metalness: 0.08,
        });
        const trimMat = new THREE.MeshStandardMaterial({
            color: isStarlight ? 0x99b8dc : 0xd9c7a4,
            roughness: 0.45,
            metalness: 0.35,
        });
        const crystalMat = new THREE.MeshStandardMaterial({
            color: isStarlight ? 0xaad4ff : 0xd4eef5,
            emissive: isStarlight ? 0x264878 : 0x2a4f59,
            emissiveIntensity: 0.42,
            roughness: 0.18,
            metalness: 0.25,
            transparent: true,
            opacity: 0.9,
        });
        this.coreMat = new THREE.MeshBasicMaterial({
            color: isStarlight ? 0xc2e2ff : 0xfff0c4,
            transparent: true,
            opacity: 0.94,
        });
        this.moonRingMat = new THREE.MeshBasicMaterial({
            color: isStarlight ? 0x9ecaff : 0xf4dca4,
            transparent: true,
            opacity: 0.78,
            side: THREE.DoubleSide,
        });
        this.haloMat = new THREE.MeshBasicMaterial({
            color: isStarlight ? 0x8cc2ff : 0x9ef5e8,
            transparent: true,
            opacity: 0.28,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
            forceSinglePass: true,
        });
        this.mats.push(stoneMat, trimMat, crystalMat, this.coreMat, this.moonRingMat, this.haloMat);

        // Two-tier hexagonal salt-alabaster dais
        const baseGeo = new THREE.CylinderGeometry(1.18, 1.36, 0.22, 6);
        const baseMesh = new THREE.Mesh(baseGeo, stoneMat);
        baseMesh.position.y = 0.11;
        baseMesh.receiveShadow = true;
        baseMesh.castShadow = true;
        this.group.add(baseMesh);

        const stepGeo = new THREE.CylinderGeometry(0.84, 0.96, 0.18, 6);
        const stepMesh = new THREE.Mesh(stepGeo, stoneMat);
        stepMesh.position.y = 0.31;
        stepMesh.receiveShadow = true;
        stepMesh.castShadow = true;
        this.group.add(stepMesh);

        // Central sculpted offering pedestal
        const altarGeo = new THREE.CylinderGeometry(0.32, 0.42, 0.56, 6);
        const altarMesh = new THREE.Mesh(altarGeo, trimMat);
        altarMesh.position.y = 0.68;
        altarMesh.castShadow = true;
        altarMesh.receiveShadow = true;
        this.group.add(altarMesh);

        // Twin faceted crystal pillars + lunar lintel arch
        const pillarGeo = new THREE.CylinderGeometry(0.11, 0.16, 1.95, 6);
        for (const side of [-1, 1]) {
            const pillar = new THREE.Mesh(pillarGeo, crystalMat);
            pillar.position.set(side * 0.78, 1.32, -0.06);
            pillar.rotation.z = side * 0.06;
            pillar.castShadow = true;
            this.group.add(pillar);
        }

        const archGeo = new THREE.TorusGeometry(0.76, 0.075, 8, 28, Math.PI);
        const archMesh = new THREE.Mesh(archGeo, trimMat);
        archMesh.userData.winterRoof = 'gable';
        archMesh.position.set(0, 2.22, -0.06);
        archMesh.castShadow = true;
        this.group.add(archMesh);

        // Small flanking salt-crystal clusters at dais corners
        const shardGeo = new THREE.ConeGeometry(0.12, 0.48, 5);
        for (const [sx, sz, rotZ] of [
            [-0.96, 0.48, 0.22],
            [0.96, 0.48, -0.22],
            [-0.86, -0.58, 0.18],
            [0.86, -0.58, -0.18],
        ] as const) {
            const shard = new THREE.Mesh(shardGeo, crystalMat);
            shard.position.set(sx, 0.42, sz);
            shard.rotation.z = rotZ;
            this.group.add(shard);
        }

        // Floating lunar mirror ring & luminous starlight prism core
        const moonRingGeo = new THREE.TorusGeometry(0.34, 0.028, 8, 32);
        this.moonRing = new THREE.Mesh(moonRingGeo, this.moonRingMat);
        this.moonRing.position.set(0, 1.48, 0);
        this.group.add(this.moonRing);

        const coreGeo = new THREE.OctahedronGeometry(0.16, 0);
        this.corePrism = new THREE.Mesh(coreGeo, this.coreMat);
        this.corePrism.position.set(0, 1.48, 0);
        this.group.add(this.corePrism);

        const haloGeo = new THREE.RingGeometry(0.56, 0.72, 32);
        haloGeo.rotateX(-Math.PI / 2);
        this.haloRing = new THREE.Mesh(haloGeo, this.haloMat);
        this.haloRing.position.y = 0.41;
        this.haloRing.renderOrder = 3;
        this.group.add(this.haloRing);

        this.geos.push(baseGeo, stepGeo, altarGeo, pillarGeo, archGeo, shardGeo, moonRingGeo, coreGeo, haloGeo);

        if (opts.useOwnLight !== false) {
            this.light = new THREE.PointLight(isStarlight ? 0x9ecaff : 0xffe4aa, 1.2, 7.5, 1.6);
            this.light.position.set(0, 1.52, 0.25);
            this.group.add(this.light);
        }
    }

    public getLightIntensity(): number {
        return this.lightIntensity;
    }

    public pray(): void {
        this.blessed = true;
        this.pulse = 1.0;
    }

    public update(dt: number, elapsedTime: number, lanternBoost: number): void {
        if (this.pulse > 0) this.pulse = Math.max(0, this.pulse - dt * 1.1);
        const pulse = 0.9 + 0.1 * Math.sin(elapsedTime * 2.1 + this.seed);
        const bob = Math.sin(elapsedTime * 1.6 + this.seed) * 0.055;
        this.corePrism.position.y = 1.48 + bob;
        this.corePrism.rotation.y = elapsedTime * (0.95 + this.pulse * 2.4);
        this.corePrism.rotation.x = Math.sin(elapsedTime * 0.7) * 0.18;

        this.moonRing.position.y = 1.48 + bob * 0.65;
        this.moonRing.rotation.y = -elapsedTime * (0.45 + this.pulse * 1.6);
        this.moonRing.rotation.x = Math.sin(elapsedTime * 0.6 + this.seed) * 0.14;

        const blessMult = (this.blessed ? 1.35 : 1.0) + this.pulse * 0.85;
        this.haloMat.opacity = Math.min(0.85, (0.18 + lanternBoost * 0.26 + this.pulse * 0.35) * pulse);
        this.haloRing.rotation.y = elapsedTime * 0.35;

        this.lightIntensity = (0.65 + lanternBoost * 1.35) * blessMult * pulse;
        if (this.light) {
            this.light.intensity = this.lightIntensity;
        }
    }

    public dispose(): void {
        for (const g of this.geos) g.dispose();
        for (const m of this.mats) m.dispose();
    }
}
