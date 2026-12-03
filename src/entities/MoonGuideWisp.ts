import * as THREE from 'three';

export interface MoonGuideWispOptions {
    readonly onSummon?: (x: number, y: number, z: number) => void;
}

const TRAIL_MOTE_COUNT = 9;
const ACTIVE_DURATION = 6;
const FADE_START = 4.6;
const MAX_GLIDE_DISTANCE = 26;

function createGlowTexture(): THREE.CanvasTexture {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const gradient = ctx.createRadialGradient(
            size / 2,
            size / 2,
            0,
            size / 2,
            size / 2,
            size / 2,
        );
        gradient.addColorStop(0, 'rgba(255, 248, 220, 0.95)');
        gradient.addColorStop(0.22, 'rgba(255, 238, 184, 0.55)');
        gradient.addColorStop(0.55, 'rgba(233, 201, 131, 0.18)');
        gradient.addColorStop(1, 'rgba(233, 201, 131, 0)');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, size, size);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}

function easeInOutCubic(t: number): number {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export class MoonGuideWisp {
    public readonly group = new THREE.Group();

    private readonly core: THREE.Mesh;
    private readonly innerCore: THREE.Mesh;
    private readonly crescent: THREE.Mesh;
    private readonly halo: THREE.Sprite;
    private readonly light: THREE.PointLight;
    private readonly motes: THREE.Mesh[] = [];
    private readonly glowTexture: THREE.CanvasTexture;
    private readonly geometries: THREE.BufferGeometry[] = [];
    private readonly materials: THREE.Material[] = [];
    private readonly start = new THREE.Vector3();
    private readonly end = new THREE.Vector3();
    private readonly control = new THREE.Vector3();
    private readonly scratch = new THREE.Vector3();
    private readonly options: MoonGuideWispOptions;

    private active = false;
    private elapsed = 0;

    constructor(scene: THREE.Scene, options: MoonGuideWispOptions = {}) {
        this.options = options;
        this.group.visible = false;
        this.group.renderOrder = 8;
        scene.add(this.group);

        const coreGeo = new THREE.SphereGeometry(0.17, 18, 14);
        const coreMat = new THREE.MeshBasicMaterial({
            color: 0xfff3cf,
            transparent: true,
            opacity: 1,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.core = new THREE.Mesh(coreGeo, coreMat);
        this.core.renderOrder = 10;
        this.group.add(this.core);
        this.geometries.push(coreGeo);
        this.materials.push(coreMat);

        const innerGeo = new THREE.SphereGeometry(0.085, 14, 10);
        const innerMat = new THREE.MeshBasicMaterial({
            color: 0xfffbe8,
            transparent: true,
            opacity: 1,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.innerCore = new THREE.Mesh(innerGeo, innerMat);
        this.innerCore.renderOrder = 11;
        this.group.add(this.innerCore);
        this.geometries.push(innerGeo);
        this.materials.push(innerMat);

        const crescentGeo = new THREE.TorusGeometry(0.26, 0.018, 8, 28, Math.PI * 1.32);
        const crescentMat = new THREE.MeshBasicMaterial({
            color: 0xe9c983,
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.crescent = new THREE.Mesh(crescentGeo, crescentMat);
        this.crescent.rotation.set(Math.PI * 0.5, 0, Math.PI * 0.18);
        this.crescent.renderOrder = 9;
        this.group.add(this.crescent);
        this.geometries.push(crescentGeo);
        this.materials.push(crescentMat);

        this.glowTexture = createGlowTexture();
        const haloMat = new THREE.SpriteMaterial({
            map: this.glowTexture,
            color: 0xffe7ab,
            transparent: true,
            opacity: 0.9,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        this.halo = new THREE.Sprite(haloMat);
        this.halo.scale.setScalar(1.7);
        this.halo.renderOrder = 8;
        this.group.add(this.halo);
        this.materials.push(haloMat);

        for (let i = 0; i < TRAIL_MOTE_COUNT; i++) {
            const moteGeo = new THREE.SphereGeometry(0.035 + (1 - i / TRAIL_MOTE_COUNT) * 0.022, 6, 5);
            const moteMat = new THREE.MeshBasicMaterial({
                color: i % 3 === 0 ? 0xe9c983 : 0xfff1c9,
                transparent: true,
                opacity: 0.7,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
            });
            const mote = new THREE.Mesh(moteGeo, moteMat);
            mote.renderOrder = 7;
            this.group.add(mote);
            this.motes.push(mote);
            this.geometries.push(moteGeo);
            this.materials.push(moteMat);
        }

        this.light = new THREE.PointLight(0xffe3a3, 0, 5.5, 2);
        this.group.add(this.light);
    }

    public isActive(): boolean {
        return this.active;
    }

    public summon(from: THREE.Vector3, target: { x: number; y?: number; z: number }): void {
        this.start.copy(from);
        this.end.set(
            target.x,
            target.y ?? from.y + 1.1,
            target.z,
        );

        this.scratch.subVectors(this.end, this.start);
        this.scratch.y = 0;
        const horizontalDist = this.scratch.length();
        if (horizontalDist > MAX_GLIDE_DISTANCE) {
            this.scratch.normalize().multiplyScalar(MAX_GLIDE_DISTANCE);
            this.end.set(
                this.start.x + this.scratch.x,
                Math.max(target.y ?? from.y + 1.1, from.y + 0.4),
                this.start.z + this.scratch.z,
            );
        }

        const distance = this.start.distanceTo(this.end);
        this.control.copy(this.start).lerp(this.end, 0.5);
        this.control.y += Math.min(6, 1.6 + distance * 0.12) + 0.6;

        this.elapsed = 0;
        this.active = true;
        this.group.visible = true;
        this.group.position.copy(this.start);
        this.group.scale.setScalar(0.001);
        this.light.intensity = 0;
        this.options.onSummon?.(this.start.x, this.start.y, this.start.z);
    }

    public cancel(): void {
        this.active = false;
        this.elapsed = 0;
        this.group.visible = false;
        this.light.intensity = 0;
    }

    public update(dt: number): void {
        if (!this.active) return;

        this.elapsed += dt;
        const travel = Math.min(1, this.elapsed / (ACTIVE_DURATION * 0.72));
        const eased = easeInOutCubic(travel);

        const inv = 1 - eased;
        const x =
            inv * inv * this.start.x +
            2 * inv * eased * this.control.x +
            eased * eased * this.end.x;
        const y =
            inv * inv * this.start.y +
            2 * inv * eased * this.control.y +
            eased * eased * this.end.y;
        const z =
            inv * inv * this.start.z +
            2 * inv * eased * this.control.z +
            eased * eased * this.end.z;

        const bob = Math.sin(this.elapsed * 2.6) * 0.11;
        this.group.position.set(x, y + bob, z);

        const fadeT = THREE.MathUtils.clamp(
            (this.elapsed - FADE_START) / (ACTIVE_DURATION - FADE_START),
            0,
            1,
        );
        const opacity = 1 - fadeT;
        const scaleIn = THREE.MathUtils.clamp(this.elapsed / 0.45, 0, 1);
        const pulse = 1 + Math.sin(this.elapsed * 3.1) * 0.06;
        this.group.scale.setScalar(THREE.MathUtils.lerp(0.001, 1, easeInOutCubic(scaleIn)) * (0.8 + 0.2 * opacity) * pulse);

        this.halo.scale.setScalar(1.55 + Math.sin(this.elapsed * 2.4) * 0.18);
        this.crescent.rotation.z = Math.PI * 0.18 + this.elapsed * 0.4;
        this.light.intensity = 0.85 * opacity;

        for (const material of this.materials) {
            if (material instanceof THREE.MeshBasicMaterial || material instanceof THREE.SpriteMaterial) {
                const isMote = this.motes.some((m) => m.material === material);
                material.opacity = (isMote ? 0.62 : 1) * opacity;
            }
        }

        for (let i = 0; i < this.motes.length; i++) {
            const mote = this.motes[i]!;
            const trailT = easeInOutCubic(Math.max(0, travel - (i + 1) * 0.028));
            const tInv = 1 - trailT;
            mote.position.set(
                tInv * tInv * this.start.x +
                    2 * tInv * trailT * this.control.x +
                    trailT * trailT * this.end.x - x,
                tInv * tInv * this.start.y +
                    2 * tInv * trailT * this.control.y +
                    trailT * trailT * this.end.y -
                    y +
                    Math.sin(this.elapsed * 2.2 + i * 0.8) * 0.05,
                tInv * tInv * this.start.z +
                    2 * tInv * trailT * this.control.z +
                    trailT * trailT * this.end.z - z,
            );
        }

        if (this.elapsed >= ACTIVE_DURATION) {
            this.cancel();
        }
    }

    public dispose(): void {
        this.cancel();
        this.group.removeFromParent();
        for (const geometry of this.geometries) geometry.dispose();
        for (const material of this.materials) material.dispose();
        this.glowTexture.dispose();
    }
}
