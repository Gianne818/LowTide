import * as THREE from 'three';

export interface CraneOptions {
    readonly x: number;
    readonly z: number;
    readonly groundY: number;
    readonly rotationY?: number;
}

export class Crane {
    public readonly group: THREE.Group;
    public readonly x: number;
    public readonly z: number;

    private readonly baseY: number;
    private readonly neckPivot: THREE.Group;
    private greetTimer = 0;

    private readonly geos: THREE.BufferGeometry[] = [];
    private readonly mats: THREE.Material[] = [];

    constructor(options: CraneOptions) {
        this.x = options.x;
        this.z = options.z;
        this.baseY = options.groundY;

        this.group = new THREE.Group();
        this.group.position.set(options.x, options.groundY, options.z);
        this.group.rotation.y = options.rotationY ?? 0.75;

        const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf6f4ee, roughness: 0.78 });
        const darkMat = new THREE.MeshStandardMaterial({ color: 0x2b3136, roughness: 0.8 });
        const redMat = new THREE.MeshStandardMaterial({ color: 0xc94f3d, roughness: 0.7 });
        const beakMat = new THREE.MeshStandardMaterial({ color: 0x736b54 });
        this.mats.push(whiteMat, darkMat, redMat, beakMat);

        const legGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.44, 6);
        for (const lx of [-0.05, 0.05]) {
            const leg = new THREE.Mesh(legGeo, darkMat);
            leg.position.set(lx, 0.22, 0);
            this.group.add(leg);
        }

        const bodyGeo = new THREE.SphereGeometry(0.19, 10, 8);
        const body = new THREE.Mesh(bodyGeo, whiteMat);
        body.scale.set(0.85, 0.85, 1.45);
        body.position.set(0, 0.48, 0);
        body.castShadow = true;
        this.group.add(body);

        const tailGeo = new THREE.ConeGeometry(0.11, 0.26, 6);
        const tail = new THREE.Mesh(tailGeo, darkMat);
        tail.rotation.x = -Math.PI * 0.62;
        tail.position.set(0, 0.48, -0.26);
        this.group.add(tail);

        this.neckPivot = new THREE.Group();
        this.neckPivot.position.set(0, 0.56, 0.18);
        this.group.add(this.neckPivot);

        const neckGeo = new THREE.CylinderGeometry(0.032, 0.055, 0.36, 7);
        const neck = new THREE.Mesh(neckGeo, whiteMat);
        neck.position.set(0, 0.18, 0.03);
        neck.rotation.x = 0.15;
        this.neckPivot.add(neck);

        const headGeo = new THREE.SphereGeometry(0.068, 8, 8);
        const head = new THREE.Mesh(headGeo, whiteMat);
        head.position.set(0, 0.36, 0.06);
        this.neckPivot.add(head);

        const crownGeo = new THREE.SphereGeometry(0.038, 6, 6);
        const crown = new THREE.Mesh(crownGeo, redMat);
        crown.position.set(0, 0.41, 0.06);
        this.neckPivot.add(crown);

        const beakGeo = new THREE.ConeGeometry(0.022, 0.16, 6);
        const beak = new THREE.Mesh(beakGeo, beakMat);
        beak.rotation.x = Math.PI / 2;
        beak.position.set(0, 0.35, 0.17);
        this.neckPivot.add(beak);

        this.geos.push(legGeo, bodyGeo, tailGeo, neckGeo, headGeo, crownGeo, beakGeo);
    }

    public greet(duration = 2.6): void {
        this.greetTimer = duration;
    }

    public update(dt: number, elapsedTime: number): void {
        if (this.greetTimer > 0) {
            this.greetTimer = Math.max(0, this.greetTimer - dt);
            this.neckPivot.rotation.x = 0.25 + Math.sin(elapsedTime * 7.5) * 0.32;
            this.group.position.y = this.baseY + Math.abs(Math.sin(elapsedTime * 6.0)) * 0.08;
        } else {
            this.neckPivot.rotation.x = Math.sin(elapsedTime * 1.1) * 0.14;
            this.group.position.y = this.baseY;
        }
    }

    public dispose(): void {
        for (const g of this.geos) g.dispose();
        for (const m of this.mats) m.dispose();
    }
}