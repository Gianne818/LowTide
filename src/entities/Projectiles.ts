import * as THREE from 'three';

interface ActiveSkippedStone {
    readonly mesh: THREE.Mesh;
    x: number;
    z: number;
    vx: number;
    vz: number;
    age: number;
    bounces: number;
    nextBounce: number;
}

export interface ProjectileCallbacks {
    readonly onRipple: (x: number, z: number, strength: number) => void;
    readonly onPlop: (pitchMult: number, volume: number) => void;
}

export class ProjectileSystem {
    private readonly scene: THREE.Scene;
    private readonly stoneGeo: THREE.CylinderGeometry;
    private readonly stoneMat: THREE.MeshStandardMaterial;
    private readonly stones: ActiveSkippedStone[] = [];

    constructor(scene: THREE.Scene) {
        this.scene = scene;
        this.stoneGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.03, 8);
        this.stoneMat = new THREE.MeshStandardMaterial({ color: 0xb7b3a8, roughness: 0.86 });
    }

    public launchSkippedStone(
        originX: number,
        originZ: number,
        tideY: number,
        callbacks: ProjectileCallbacks,
        baseAngle = 1.95,
    ): void {
        const mesh = new THREE.Mesh(this.stoneGeo, this.stoneMat);
        const startX = originX - 0.2;
        const startZ = originZ + 0.15;
        mesh.position.set(startX, tideY + 0.45, startZ);
        this.scene.add(mesh);

        const dirAng = baseAngle + (Math.random() - 0.5) * 0.45;
        this.stones.push({
            mesh,
            x: startX,
            z: startZ,
            vx: Math.cos(dirAng) * 4.4,
            vz: Math.sin(dirAng) * 4.4,
            age: 0,
            bounces: 0,
            nextBounce: 0.28,
        });

        callbacks.onPlop(1.25, 0.14);
    }

    public update(dt: number, tideY: number, callbacks: ProjectileCallbacks): void {
        for (let i = this.stones.length - 1; i >= 0; i--) {
            const s = this.stones[i]!;
            s.age += dt;
            s.x += s.vx * dt;
            s.z += s.vz * dt;
            s.vx *= 0.992;
            s.vz *= 0.992;

            const hopPhase = Math.max(0, Math.sin((s.age / 0.3) * Math.PI));
            s.mesh.position.set(
                s.x,
                tideY + 0.04 + hopPhase * (0.34 / (1 + s.bounces * 0.65)),
                s.z,
            );
            s.mesh.rotation.y += dt * 12;

            if (s.age >= s.nextBounce) {
                s.bounces++;
                s.nextBounce += 0.3;
                callbacks.onRipple(s.x, s.z, 0.95 / s.bounces);
                callbacks.onPlop(1.1 + s.bounces * 0.16, 0.1 / s.bounces);
            }

            if (s.bounces >= 4 || s.age > 1.45) {
                this.scene.remove(s.mesh);
                this.stones.splice(i, 1);
            }
        }
    }

    public clear(): void {
        for (const s of this.stones) {
            this.scene.remove(s.mesh);
        }
        this.stones.length = 0;
    }

    public dispose(): void {
        this.clear();
        this.stoneGeo.dispose();
        this.stoneMat.dispose();
    }
}