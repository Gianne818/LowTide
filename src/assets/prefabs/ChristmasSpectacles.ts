import * as THREE from 'three';
import type { ChristmasSpectacleKind } from '../../data/christmasMoments';

const SNOW_COUNT = 56;
const LIGHT_ORBIT_COUNT = 28;

export interface ChristmasSpectacleOptions {
    readonly kind: ChristmasSpectacleKind;
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

/**
 * Procedural 3D spectacle rig for the 6 synced Christmas Rare Moments.
 * Obeys all LowTide mobile GPU rules:
 * - Zero PointsMaterial (uses InstancedMesh octahedrons/spheres).
 * - Zero ConeGeometry(0, ...) (uses CylinderGeometry(0.02+, ...)).
 * - Permanent PointLight (visible = true always, intensity ramps smoothly).
 * - Zero runtime allocations inside update().
 * - Full dispose() contract.
 */
export class ChristmasSpectacle {
    public readonly group = new THREE.Group();
    public readonly kind: ChristmasSpectacleKind;

    private readonly ownedGeos: THREE.BufferGeometry[] = [];
    private readonly ownedMats: THREE.Material[] = [];

    private readonly snowMesh: THREE.InstancedMesh;
    private readonly snowMat: THREE.MeshBasicMaterial;
    private readonly snowBaseX = new Float32Array(SNOW_COUNT);
    private readonly snowBaseY = new Float32Array(SNOW_COUNT);
    private readonly snowBaseZ = new Float32Array(SNOW_COUNT);
    private readonly snowSpeed = new Float32Array(SNOW_COUNT);
    private readonly snowPhase = new Float32Array(SNOW_COUNT);

    private readonly accentMesh: THREE.InstancedMesh;
    private readonly accentMat: THREE.MeshBasicMaterial;
    private readonly accentPhase = new Float32Array(LIGHT_ORBIT_COUNT);

    private readonly heroGroup = new THREE.Group();
    private readonly heroMaterials: THREE.Material[] = [];
    private readonly auroraRibbons: THREE.Mesh[] = [];
    private readonly wreathGroups: THREE.Group[] = [];
    private readonly bellRings: THREE.Mesh[] = [];
    private readonly mainLight: THREE.PointLight;

    private readonly scratchObj = new THREE.Object3D();
    private readonly zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);

    private opacity = 0;

    constructor(options: ChristmasSpectacleOptions) {
        this.kind = options.kind;
        this.group.name = `ChristmasSpectacle_${options.kind}`;
        this.group.position.set(options.x, options.y, options.z);

        // 1. Snow / Shimmer Particle Field (InstancedMesh, zero PointsMaterial)
        const snowGeo = new THREE.OctahedronGeometry(0.048, 0);
        const snowTint =
            options.kind === 'hearthGlowPine'
                ? 0xffeec2
                : options.kind === 'winterStarAurora'
                  ? 0xd6f4ff
                  : 0xf7fbff;
        this.snowMat = new THREE.MeshBasicMaterial({
            color: snowTint,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.snowMesh = new THREE.InstancedMesh(snowGeo, this.snowMat, SNOW_COUNT);
        this.snowMesh.frustumCulled = false;

        for (let i = 0; i < SNOW_COUNT; i++) {
            const a = ((i * 2.39996) % (Math.PI * 2));
            const r = 0.8 + ((i * 19) % 100) * 0.068;
            this.snowBaseX[i] = Math.cos(a) * r;
            this.snowBaseY[i] = 0.4 + ((i * 37) % 100) * 0.068;
            this.snowBaseZ[i] = Math.sin(a) * r;
            this.snowSpeed[i] = 0.45 + (i % 5) * 0.14;
            this.snowPhase[i] = i * 0.71;
            this.snowMesh.setMatrixAt(i, this.zeroMat);
        }
        this.snowMesh.instanceMatrix.needsUpdate = true;
        this.group.add(this.snowMesh);
        this.ownedGeos.push(snowGeo);
        this.ownedMats.push(this.snowMat);

        // 2. Orbiting Fairy-Lights / Mote Spiral (InstancedMesh)
        const accentGeo = new THREE.SphereGeometry(0.055, 7, 6);
        const accentColor =
            options.kind === 'winterStarAurora'
                ? 0x8ef2ff
                : options.kind === 'forestSnowfall'
                  ? 0xdff5ff
                  : 0xffdf9a;
        this.accentMat = new THREE.MeshBasicMaterial({
            color: accentColor,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.accentMesh = new THREE.InstancedMesh(accentGeo, this.accentMat, LIGHT_ORBIT_COUNT);
        this.accentMesh.frustumCulled = false;
        for (let i = 0; i < LIGHT_ORBIT_COUNT; i++) {
            this.accentPhase[i] = (i / LIGHT_ORBIT_COUNT) * Math.PI * 2;
            this.accentMesh.setMatrixAt(i, this.zeroMat);
        }
        this.accentMesh.instanceMatrix.needsUpdate = true;
        this.group.add(this.accentMesh);
        this.ownedGeos.push(accentGeo);
        this.ownedMats.push(this.accentMat);

        // 3. Kind-Specific Hero Centerpiece
        this.group.add(this.heroGroup);
        this.buildHeroForKind(options.kind);

        // 4. Permanent PointLight (visible = true always; intensity ramps with spectacle)
        const lightHex =
            options.kind === 'winterStarAurora'
                ? 0x8cecff
                : options.kind === 'forestSnowfall'
                  ? 0xcce8ff
                  : 0xffdfa2;
        this.mainLight = new THREE.PointLight(lightHex, 0, 14, 1.6);
        this.mainLight.position.set(0, 3.2, 0);
        this.group.add(this.mainLight);
    }

    private buildHeroForKind(kind: ChristmasSpectacleKind): void {
        if (kind === 'starOverShore' || kind === 'winterStarAurora') {
            // Luminous 8-point Winter Star rising overhead
            const starCoreMat = new THREE.MeshBasicMaterial({
                color: 0xfff8e6,
                transparent: true,
                opacity: 0,
                depthWrite: false,
            });
            const starHaloMat = new THREE.MeshBasicMaterial({
                color: kind === 'winterStarAurora' ? 0x9ceeff : 0xffe49e,
                transparent: true,
                opacity: 0,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
            });
            this.ownedMats.push(starCoreMat, starHaloMat);
            this.heroMaterials.push(starCoreMat, starHaloMat);

            const spikeGeo = new THREE.OctahedronGeometry(0.28, 0);
            this.ownedGeos.push(spikeGeo);

            const vSpike = new THREE.Mesh(spikeGeo, starCoreMat);
            vSpike.scale.set(0.32, 2.35, 0.32);
            const hSpike = new THREE.Mesh(spikeGeo, starCoreMat);
            hSpike.scale.set(1.85, 0.32, 0.32);
            const d1 = new THREE.Mesh(spikeGeo, starCoreMat);
            d1.scale.set(0.24, 1.35, 0.24);
            d1.rotation.z = Math.PI / 4;
            const d2 = new THREE.Mesh(spikeGeo, starCoreMat);
            d2.scale.set(0.24, 1.35, 0.24);
            d2.rotation.z = -Math.PI / 4;

            const haloGeo = new THREE.SphereGeometry(0.95, 16, 12);
            this.ownedGeos.push(haloGeo);
            const halo = new THREE.Mesh(haloGeo, starHaloMat);

            this.heroGroup.add(vSpike, hSpike, d1, d2, halo);
            this.heroGroup.position.set(0, 4.8, 0);
        }

        if (kind === 'winterStarAurora') {
            // 3 sweeping translucent aurora curtains overhead
            const colors = [0x6ee7f7, 0xa8f5d4, 0xf7df9c];
            for (let i = 0; i < 3; i++) {
                const ribbonGeo = new THREE.PlaneGeometry(11.5, 2.4, 20, 2);
                const pos = ribbonGeo.getAttribute('position');
                for (let v = 0; v < pos.count; v++) {
                    const x = pos.getX(v);
                    const wave = Math.sin(x * 0.45 + i * 1.4) * 1.1;
                    pos.setZ(v, wave);
                }
                ribbonGeo.computeVertexNormals();
                const mat = new THREE.MeshBasicMaterial({
                    color: colors[i]!,
                    transparent: true,
                    opacity: 0,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                    side: THREE.DoubleSide,
                });
                const mesh = new THREE.Mesh(ribbonGeo, mat);
                mesh.position.set((i - 1) * 1.6, 5.2 + i * 0.55, -2.5 - i * 0.9);
                mesh.rotation.y = (i - 1) * 0.28;
                this.group.add(mesh);
                this.auroraRibbons.push(mesh);
                this.ownedGeos.push(ribbonGeo);
                this.ownedMats.push(mat);
                this.heroMaterials.push(mat);
            }
        }

        if (kind === 'yuletideWreaths') {
            // 5 floating evergreen candlelit wreaths drifting on the water
            const wreathGeo = new THREE.TorusGeometry(0.38, 0.095, 8, 18);
            wreathGeo.rotateX(Math.PI / 2);
            const candleGeo = new THREE.CylinderGeometry(0.032, 0.036, 0.22, 8);
            const flameGeo = new THREE.OctahedronGeometry(0.055, 0);
            const glowGeo = new THREE.SphereGeometry(0.22, 10, 8);
            this.ownedGeos.push(wreathGeo, candleGeo, flameGeo, glowGeo);

            const pineMat = new THREE.MeshStandardMaterial({
                color: 0x2f5a46,
                roughness: 0.86,
                transparent: true,
                opacity: 0,
            });
            const candleMat = new THREE.MeshStandardMaterial({
                color: 0xf4efe6,
                roughness: 0.65,
                transparent: true,
                opacity: 0,
            });
            const flameMat = new THREE.MeshBasicMaterial({
                color: 0xffe49a,
                transparent: true,
                opacity: 0,
            });
            const glowMat = new THREE.MeshBasicMaterial({
                color: 0xffcf70,
                transparent: true,
                opacity: 0,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
            });
            this.ownedMats.push(pineMat, candleMat, flameMat, glowMat);
            this.heroMaterials.push(pineMat, candleMat, flameMat, glowMat);

            for (let i = 0; i < 5; i++) {
                const wg = new THREE.Group();
                const ring = new THREE.Mesh(wreathGeo, pineMat);
                const candle = new THREE.Mesh(candleGeo, candleMat);
                candle.position.y = 0.11;
                const flame = new THREE.Mesh(flameGeo, flameMat);
                flame.position.y = 0.26;
                flame.scale.set(0.75, 1.4, 0.75);
                const glow = new THREE.Mesh(glowGeo, glowMat);
                glow.position.y = 0.26;
                wg.add(ring, candle, flame, glow);
                this.group.add(wg);
                this.wreathGroups.push(wg);
            }
        }

        if (kind === 'silentNightBells' || kind === 'forestSnowfall' || kind === 'hearthGlowPine') {
            // Expanding luminous winter chime/halo rings
            const ringGeo = new THREE.RingGeometry(0.85, 1.05, 36);
            ringGeo.rotateX(-Math.PI / 2);
            this.ownedGeos.push(ringGeo);

            const ringColor =
                kind === 'forestSnowfall'
                    ? 0xc4eaff
                    : kind === 'hearthGlowPine'
                      ? 0xffd98a
                      : 0xffe8ad;
            for (let i = 0; i < 3; i++) {
                const mat = new THREE.MeshBasicMaterial({
                    color: ringColor,
                    transparent: true,
                    opacity: 0,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                    side: THREE.DoubleSide,
                });
                const mesh = new THREE.Mesh(ringGeo, mat);
                mesh.position.y = 0.14 + i * 0.45;
                this.group.add(mesh);
                this.bellRings.push(mesh);
                this.ownedMats.push(mat);
                this.heroMaterials.push(mat);
            }
        }
    }

    /**
     * @param dt Frame delta in seconds
     * @param elapsedTime Global elapsed time in seconds
     * @param intensity Envelope [0..1] controlling smooth fade-in and fade-out
     */
    public update(dt: number, elapsedTime: number, intensity: number): void {
        this.opacity = THREE.MathUtils.lerp(this.opacity, intensity, Math.min(1, dt * 3.5));
        const vis = this.opacity;

        this.snowMat.opacity = vis * 0.88;
        this.accentMat.opacity = vis * 0.85;
        this.mainLight.intensity = vis * 3.2;

        // Snowfall drift
        for (let i = 0; i < SNOW_COUNT; i++) {
            if (vis <= 0.005) {
                this.snowMesh.setMatrixAt(i, this.zeroMat);
                continue;
            }
            const phase = this.snowPhase[i]!;
            const speed = this.snowSpeed[i]!;
            const rawY = (this.snowBaseY[i]! - elapsedTime * speed) % 7.2;
            const y = rawY < 0 ? rawY + 7.2 : rawY;
            const swayX = Math.sin(elapsedTime * 0.9 + phase) * 0.45;
            const swayZ = Math.cos(elapsedTime * 0.8 + phase) * 0.45;
            const s = (0.65 + 0.35 * Math.sin(elapsedTime * 3.2 + phase)) * vis;
            this.scratchObj.position.set(this.snowBaseX[i]! + swayX, y + 0.15, this.snowBaseZ[i]! + swayZ);
            this.scratchObj.rotation.set(elapsedTime * 1.4 + phase, elapsedTime * 1.1, phase);
            this.scratchObj.scale.setScalar(Math.max(0.0001, s));
            this.scratchObj.updateMatrix();
            this.snowMesh.setMatrixAt(i, this.scratchObj.matrix);
        }
        this.snowMesh.instanceMatrix.needsUpdate = true;

        // Spiral fairy-lights / rising motes
        for (let i = 0; i < LIGHT_ORBIT_COUNT; i++) {
            if (vis <= 0.005) {
                this.accentMesh.setMatrixAt(i, this.zeroMat);
                continue;
            }
            const frac = i / LIGHT_ORBIT_COUNT;
            const ang = this.accentPhase[i]! + elapsedTime * 0.65 + frac * Math.PI * 2;
            const radius =
                this.kind === 'hearthGlowPine'
                    ? 1.1 + (1 - frac) * 2.1
                    : 1.6 + Math.sin(frac * Math.PI) * 2.6;
            const y = 0.55 + frac * 4.4 + Math.sin(elapsedTime * 1.8 + i) * 0.25;
            const twinkle = 0.55 + 0.45 * Math.sin(elapsedTime * 5.2 + i * 1.3);
            this.scratchObj.position.set(Math.cos(ang) * radius, y, Math.sin(ang) * radius);
            this.scratchObj.rotation.set(0, elapsedTime + i, 0);
            this.scratchObj.scale.setScalar(Math.max(0.0001, twinkle * vis));
            this.scratchObj.updateMatrix();
            this.accentMesh.setMatrixAt(i, this.scratchObj.matrix);
        }
        this.accentMesh.instanceMatrix.needsUpdate = true;

        // Centerpiece animations
        if (this.kind === 'starOverShore' || this.kind === 'winterStarAurora') {
            this.heroGroup.rotation.y = elapsedTime * 0.45;
            this.heroGroup.position.y = 4.6 + Math.sin(elapsedTime * 1.1) * 0.25;
            const pulse = 0.92 + 0.08 * Math.sin(elapsedTime * 3.0);
            this.heroGroup.scale.setScalar(Math.max(0.001, pulse * (0.4 + 0.6 * vis)));
            for (let i = 0; i < this.heroMaterials.length; i++) {
                const m = this.heroMaterials[i] as THREE.MeshBasicMaterial;
                m.opacity = i === 1 ? vis * 0.36 : vis * 0.96;
            }
        }

        if (this.auroraRibbons.length > 0) {
            for (let i = 0; i < this.auroraRibbons.length; i++) {
                const rib = this.auroraRibbons[i]!;
                rib.position.x = (i - 1) * 1.6 + Math.sin(elapsedTime * 0.45 + i * 1.2) * 0.8;
                rib.rotation.z = Math.sin(elapsedTime * 0.35 + i) * 0.06;
                const mat = rib.material as THREE.MeshBasicMaterial;
                mat.opacity = vis * (0.24 + 0.08 * Math.sin(elapsedTime * 1.4 + i * 1.7));
            }
        }

        if (this.wreathGroups.length > 0) {
            for (let i = 0; i < this.wreathGroups.length; i++) {
                const wg = this.wreathGroups[i]!;
                const ang = (i / this.wreathGroups.length) * Math.PI * 2 + elapsedTime * 0.24;
                const r = 2.4 + Math.sin(elapsedTime * 0.5 + i) * 0.35;
                wg.position.set(
                    Math.cos(ang) * r,
                    0.06 + Math.sin(elapsedTime * 2.1 + i * 1.3) * 0.04,
                    Math.sin(ang) * r,
                );
                wg.rotation.y = -ang;
            }
            for (let i = 0; i < this.heroMaterials.length; i++) {
                const m = this.heroMaterials[i] as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
                m.opacity = i === 3 ? vis * 0.38 : vis * 0.95;
            }
        }

        if (this.bellRings.length > 0) {
            for (let i = 0; i < this.bellRings.length; i++) {
                const ring = this.bellRings[i]!;
                const cycle = ((elapsedTime * 0.35 + i / this.bellRings.length) % 1);
                ring.scale.setScalar(0.8 + cycle * 3.6);
                ring.position.y = 0.25 + cycle * 2.2;
                const mat = ring.material as THREE.MeshBasicMaterial;
                mat.opacity = vis * (1 - cycle) * 0.42;
            }
        }
    }

    public dispose(): void {
        for (const g of this.ownedGeos) g.dispose();
        for (const m of this.ownedMats) m.dispose();
        this.ownedGeos.length = 0;
        this.ownedMats.length = 0;
    }
}
