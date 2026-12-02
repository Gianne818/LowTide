import * as THREE from 'three';
import { applyFogLightClearing } from './MistField';

// Matches r128 point-light warmth under modern Three.js physical lighting
const POINT_LIGHT_SCALE = 2.6;

export interface StoneLanternOptions {
    readonly id: string;
    readonly name: string;
    readonly x: number;
    readonly z: number;
    readonly groundY: number;
    readonly initialLit?: boolean;
    readonly useOwnLight?: boolean;
}

export class StoneLantern {
    public readonly id: string;
    public readonly name: string;
    public readonly x: number;
    public readonly z: number;
    public readonly group: THREE.Group;

    private readonly glowMat: THREE.MeshStandardMaterial;
    private readonly light: THREE.PointLight | null;
    private readonly phase: number;
    private readonly disposables: THREE.BufferGeometry[] = [];
    private currentLightIntensity: number;

    constructor(options: StoneLanternOptions) {
        this.id = options.id;
        this.name = options.name;
        this.x = options.x;
        this.z = options.z;
        this.phase = Math.random() * Math.PI * 2;

        this.group = new THREE.Group();
        this.group.position.set(options.x, options.groundY - 0.05, options.z);

        const stoneMat = new THREE.MeshStandardMaterial({ color: 0xbcb7aa, roughness: 0.9 });
        applyFogLightClearing(stoneMat, 0.52);

        const baseGeo = new THREE.CylinderGeometry(0.24, 0.3, 0.22, 6);
        const base = new THREE.Mesh(baseGeo, stoneMat);
        base.position.y = 0.11;
        base.castShadow = true;
        base.receiveShadow = true;
        this.group.add(base);

        const shaftGeo = new THREE.CylinderGeometry(0.11, 0.14, 0.62, 6);
        const shaft = new THREE.Mesh(shaftGeo, stoneMat);
        shaft.position.y = 0.5;
        shaft.castShadow = true;
        this.group.add(shaft);

        const trayGeo = new THREE.CylinderGeometry(0.26, 0.16, 0.14, 6);
        const tray = new THREE.Mesh(trayGeo, stoneMat);
        tray.position.y = 0.86;
        tray.castShadow = true;
        this.group.add(tray);

        this.glowMat = new THREE.MeshStandardMaterial({
            color: 0xffe6a6,
            emissive: 0xffb14a,
            emissiveIntensity: options.initialLit ? 1.45 : 0.0,
            roughness: 0.4,
        });
        applyFogLightClearing(this.glowMat, 0.75);
        const coreGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.24, 6);
        const core = new THREE.Mesh(coreGeo, this.glowMat);
        core.position.y = 1.03;
        this.group.add(core);

        const roofGeo = new THREE.ConeGeometry(0.38, 0.26, 6);
        const roof = new THREE.Mesh(roofGeo, stoneMat);
        roof.position.y = 1.26;
        roof.castShadow = true;
        this.group.add(roof);

        const knobGeo = new THREE.SphereGeometry(0.065, 8, 8);
        const knob = new THREE.Mesh(knobGeo, stoneMat);
        knob.position.y = 1.4;
        this.group.add(knob);

        const initIntensity = options.initialLit ? 1.5 * POINT_LIGHT_SCALE : 0;
        this.currentLightIntensity = initIntensity;
        if (options.useOwnLight !== false) {
            this.light = new THREE.PointLight(0xffbb66, initIntensity, 7.5, 1.8);
            this.light.position.set(0, 1.05, 0);
            this.group.add(this.light);
        } else {
            this.light = null;
        }

        this.disposables.push(baseGeo, shaftGeo, trayGeo, coreGeo, roofGeo, knobGeo);
        // Attach shared stoneMat reference for cleanup
        this.group.userData.stoneMat = stoneMat;
    }

    public getLightIntensity(): number {
        return this.currentLightIntensity;
    }

    public update(dt: number, elapsedTime: number, isLit: boolean, lanternBoost: number): void {
        const flicker =
            0.9 + 0.1 * Math.sin(elapsedTime * 5.2 + this.phase) * Math.cos(elapsedTime * 3.1);
        const targetEmissive = isLit ? (1.1 + lanternBoost * 0.55) * flicker : 0.0;
        const targetLight = isLit ? (0.95 + lanternBoost * 0.95) * flicker * POINT_LIGHT_SCALE : 0.0;

        this.glowMat.emissiveIntensity = THREE.MathUtils.lerp(
            this.glowMat.emissiveIntensity,
            targetEmissive,
            dt * 6,
        );
        this.currentLightIntensity = THREE.MathUtils.lerp(
            this.currentLightIntensity,
            targetLight,
            dt * 6,
        );
        if (!isLit && this.currentLightIntensity <= 0.015) {
            this.currentLightIntensity = 0;
        }
        if (this.light) {
            this.light.intensity = this.currentLightIntensity;
        }
    }

    public dispose(): void {
        for (const geo of this.disposables) geo.dispose();
        this.glowMat.dispose();
        (this.group.userData.stoneMat as THREE.Material | undefined)?.dispose();
    }
}