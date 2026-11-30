import * as THREE from 'three';

interface KoiFish {
    readonly group: THREE.Group;
    readonly tail: THREE.Mesh;
    angle: number;
    readonly radius: number;
    readonly speed: number;
    excited: number;
}

export interface KoiSchoolOptions {
    readonly centerX: number;
    readonly centerZ: number;
    readonly count?: number;
    readonly colors?: readonly number[];
}

export class KoiSchool {
    public readonly group = new THREE.Group();
    public readonly centerX: number;
    public readonly centerZ: number;

    private readonly koiList: KoiFish[] = [];
    private readonly bodyGeo: THREE.SphereGeometry;
    private readonly tailGeo: THREE.ConeGeometry;
    private readonly mats: THREE.Material[] = [];

    constructor(options: KoiSchoolOptions) {
        this.centerX = options.centerX;
        this.centerZ = options.centerZ;

        const colors = options.colors ?? [0xe86e3c, 0xf2ede4, 0xeb983b, 0xde5638];
        const count = options.count ?? 4;

        this.bodyGeo = new THREE.SphereGeometry(0.11, 8, 6);
        this.tailGeo = new THREE.ConeGeometry(0.08, 0.18, 4);

        for (let k = 0; k < count; k++) {
            const kg = new THREE.Group();
            const hex = colors[k % colors.length]!;
            const kMat = new THREE.MeshStandardMaterial({
                color: hex,
                emissive: hex,
                emissiveIntensity: 0.38,
                roughness: 0.42,
            });
            this.mats.push(kMat);

            const body = new THREE.Mesh(this.bodyGeo, kMat);
            body.scale.set(0.88, 0.72, 2.25);
            kg.add(body);

            const tail = new THREE.Mesh(this.tailGeo, kMat);
            tail.rotation.x = -Math.PI / 2;
            tail.position.z = -0.26;
            tail.scale.setScalar(1.15);
            kg.add(tail);

            this.group.add(kg);
            this.koiList.push({
                group: kg,
                tail,
                angle: (k / count) * Math.PI * 2,
                radius: 1.05 + (k % 2) * 0.55,
                speed: 0.42 + k * 0.06,
                excited: 0,
            });
        }
    }

    public excite(duration = 3.2): void {
        for (const k of this.koiList) {
            k.excited = duration;
        }
    }

    public update(dt: number, elapsedTime: number, tideY: number): void {
        for (const k of this.koiList) {
            const speedBoost = k.excited > 0 ? 2.1 : 1.0;
            if (k.excited > 0) k.excited = Math.max(0, k.excited - dt);
            k.angle += k.speed * speedBoost * dt;
            const kx = this.centerX + Math.cos(k.angle) * k.radius;
            const kz = this.centerZ + Math.sin(k.angle) * k.radius;
            const bob = Math.sin(elapsedTime * 1.8 + k.angle * 2.0) * 0.012;
            k.group.position.set(kx, tideY - 0.045 + bob, kz);
            k.group.rotation.y = -k.angle;
            k.tail.rotation.y = Math.sin(elapsedTime * 9 * speedBoost + k.angle) * 0.42;
        }
    }

    public dispose(): void {
        this.bodyGeo.dispose();
        this.tailGeo.dispose();
        for (const m of this.mats) m.dispose();
    }
}