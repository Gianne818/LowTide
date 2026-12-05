import * as THREE from 'three';

export interface BellJellyfishOptions {
    readonly id: string;
    readonly x: number;
    readonly y?: number;
    readonly z: number;
    readonly jumpDistance?: number;
    readonly peakHeight?: number;
    readonly radius?: number;
    readonly color?: number;
    readonly emissive?: number;
}

export interface JumpPadTrigger {
    readonly targetX: number;
    readonly targetZ: number;
    readonly peakHeight: number;
    readonly duration: number;
}

export class BellJellyfish {
    public readonly id: string;
    public readonly x: number;
    public readonly z: number;
    public readonly triggerRadius: number;
    public readonly group = new THREE.Group();

    private readonly jumpDistance: number;
    private readonly peakHeight: number;

    private readonly bellGroup = new THREE.Group();
    private readonly bellMat: THREE.MeshStandardMaterial;
    private readonly coreMat: THREE.MeshStandardMaterial;
    private readonly haloMat: THREE.MeshBasicMaterial;
    private readonly tentacles: { mesh: THREE.Mesh; phase: number; baseRotZ: number }[] = [];

    private readonly phase = Math.random() * Math.PI * 2;
    private squish = 0;
    private squishVel = 0;
    private flash = 0;
    private cooldown = 0;
    private customY: number | null;
    private lastTideY: number | null = null;

    private readonly geos: THREE.BufferGeometry[] = [];
    private readonly mats: THREE.Material[] = [];

    constructor(options: BellJellyfishOptions) {
        this.id = options.id;
        this.x = options.x;
        this.z = options.z;
        this.customY = options.y ?? null;
        this.jumpDistance = options.jumpDistance ?? 2.95;
        this.peakHeight = options.peakHeight ?? 2.3;
        this.triggerRadius = options.radius ?? 1.05;

        this.group.position.set(options.x, options.y ?? 0, options.z);
        this.group.add(this.bellGroup);

        // Sculpted scalloped translucent bell dome
        const bellGeo = new THREE.SphereGeometry(0.68, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.56);
        const pos = bellGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
            const vx = pos.getX(i);
            const vy = pos.getY(i);
            const vz = pos.getZ(i);
            const ang = Math.atan2(vz, vx);
            const rimFactor = 1.0 - Math.max(0, Math.min(1, vy / 0.68));
            const scallop = 1.0 + 0.08 * Math.sin(ang * 8.0) * rimFactor * rimFactor;
            pos.setXYZ(i, vx * scallop, vy * 0.78, vz * scallop);
        }
        bellGeo.computeVertexNormals();

        this.bellMat = new THREE.MeshStandardMaterial({
            color: options.color ?? 0xd8f4f5,
            emissive: options.emissive ?? 0x6ec9d6,
            emissiveIntensity: 0.45,
            transparent: true,
            opacity: 0.78,
            roughness: 0.22,
            side: THREE.DoubleSide,
        });
        const bellMesh = new THREE.Mesh(bellGeo, this.bellMat);
        bellMesh.castShadow = true;
        this.bellGroup.add(bellMesh);

        // Warm inner glowing lantern core
        const coreGeo = new THREE.SphereGeometry(0.28, 12, 10);
        this.coreMat = new THREE.MeshStandardMaterial({
            color: 0xfff1c9,
            emissive: 0xffd27d,
            emissiveIntensity: 0.9,
            roughness: 0.3,
        });
        const coreMesh = new THREE.Mesh(coreGeo, this.coreMat);
        coreMesh.scale.set(1.0, 0.75, 1.0);
        coreMesh.position.y = 0.14;
        this.bellGroup.add(coreMesh);

        // Delicate rim ring
        const rimGeo = new THREE.TorusGeometry(0.66, 0.032, 8, 24);
        const rimMesh = new THREE.Mesh(rimGeo, this.coreMat);
        rimMesh.rotation.x = Math.PI / 2;
        rimMesh.position.y = -0.04;
        this.bellGroup.add(rimMesh);

        // 6 gently trailing underwater tentacles
        const tentGeo = new THREE.CylinderGeometry(0.022, 0.008, 0.72, 6);
        tentGeo.translate(0, -0.36, 0);
        const tentMat = new THREE.MeshStandardMaterial({
            color: 0xbdebe8,
            emissive: 0x5ab8c4,
            emissiveIntensity: 0.35,
            transparent: true,
            opacity: 0.72,
            roughness: 0.35,
        });

        for (let i = 0; i < 6; i++) {
            const ang = (i / 6) * Math.PI * 2;
            const r = 0.34;
            const mesh = new THREE.Mesh(tentGeo, tentMat);
            mesh.position.set(Math.cos(ang) * r, 0.0, Math.sin(ang) * r);
            const baseRotZ = Math.cos(ang) * 0.12;
            mesh.rotation.z = baseRotZ;
            this.bellGroup.add(mesh);
            this.tentacles.push({ mesh, phase: i * 1.1 + this.phase, baseRotZ });
        }

        // Subtle luminous ripple ring on water surface framing the jump pad
        const haloGeo = new THREE.RingGeometry(0.68, 0.84, 28);
        this.haloMat = new THREE.MeshBasicMaterial({
            color: 0xdffaf6,
            transparent: true,
            opacity: 0.42,
            side: THREE.DoubleSide,
            forceSinglePass: true,
            depthWrite: false,
        });
        const haloMesh = new THREE.Mesh(haloGeo, this.haloMat);
        haloMesh.rotation.x = -Math.PI / 2;
        haloMesh.position.y = 0.025;
        haloMesh.renderOrder = 3;
        this.group.add(haloMesh);

        this.geos.push(bellGeo, coreGeo, rimGeo, tentGeo, haloGeo);
        this.mats.push(this.bellMat, this.coreMat, tentMat, this.haloMat);
    }

    public tryTrigger(
        playerX: number,
        playerY: number,
        playerZ: number,
        facing: number,
        tideY: number,
    ): JumpPadTrigger | null {
        if (this.cooldown > 0) return null;
        const padX = this.group.position.x;
        const padZ = this.group.position.z;
        const padY = this.customY ?? tideY;
        const sy = this.group.scale.y || 1;
        // Only trigger near this pad's elevation (don't catch players far above on boulders or far below elevated pads)
        if (playerY > padY + 0.9 * sy) return null;
        if (this.customY !== null && this.customY > tideY + 0.5 && playerY < padY - 0.65 * sy) {
            return null;
        }

        const dist = Math.hypot(playerX - padX, playerZ - padZ);
        if (dist > this.triggerRadius) return null;

        this.cooldown = 0.45;
        this.squish = 1.0;
        this.squishVel = -4.5;
        this.flash = 1.0;

        return {
            targetX: playerX,
            targetZ: playerZ,
            peakHeight: this.peakHeight,
            duration: 1.05,
        };
    }

    public update(dt: number, elapsedTime: number, tideY: number): void {
        if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - dt);
        if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 2.2);

        // Damped spring squish-and-rebound animation
        this.squishVel += (-42.0 * this.squish - 6.5 * this.squishVel) * dt;
        this.squish += this.squishVel * dt;

        const idlePulse = Math.sin(elapsedTime * 2.2 + this.phase);
        const bob = Math.sin(elapsedTime * 1.6 + this.phase) * 0.055;

        if (this.customY === null) {
            if (this.lastTideY !== null && Math.abs(this.group.position.y - this.lastTideY) > 0.02) {
                this.customY = this.group.position.y;
            } else {
                this.group.position.y = tideY;
                this.lastTideY = tideY;
            }
        } else {
            this.customY = this.group.position.y;
        }
        this.bellGroup.position.y = 0.16 + bob;

        const sxz = 1.0 + idlePulse * 0.045 + this.squish * 0.34;
        const sy = 1.0 - idlePulse * 0.055 - this.squish * 0.42;
        this.bellGroup.scale.set(sxz, Math.max(0.42, sy), sxz);

        this.bellMat.emissiveIntensity = 0.45 + idlePulse * 0.1 + this.flash * 1.1;
        this.coreMat.emissiveIntensity = 0.9 + idlePulse * 0.18 + this.flash * 1.4;
        this.haloMat.opacity = 0.34 + idlePulse * 0.1 + this.flash * 0.4;

        for (const t of this.tentacles) {
            t.mesh.rotation.z = t.baseRotZ + Math.sin(elapsedTime * 2.4 + t.phase) * 0.18;
            t.mesh.rotation.x = Math.cos(elapsedTime * 2.0 + t.phase) * 0.14;
        }
    }

    public dispose(): void {
        for (const g of this.geos) g.dispose();
        for (const m of this.mats) m.dispose();
    }
}