import * as THREE from 'three';
import { applyFogLightClearing } from './MistField';
import { mergeGeometryParts } from './mergeParts';

// Matches r128 point-light warmth under modern Three.js physical lighting
const POINT_LIGHT_SCALE = 2.6;

let sharedLanternGlowTex: THREE.CanvasTexture | null = null;
export function getLanternGlowTexture(): THREE.CanvasTexture {
    if (sharedLanternGlowTex) return sharedLanternGlowTex;
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,0.9)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.4)');
    grad.addColorStop(0.68, 'rgba(255,255,255,0.12)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    sharedLanternGlowTex = new THREE.CanvasTexture(canvas);
    return sharedLanternGlowTex;
}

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
    private readonly groundGlowMat: THREE.MeshBasicMaterial;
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

        // Merge static stone base, shaft, tray, and top finial knob into 1 draw call;
        // keep roof cap separate so SeasonalZoneOverlay can attach winterLanternCap accurately.
        const bodyGeo = mergeGeometryParts([
            {
                geo: new THREE.CylinderGeometry(0.24, 0.3, 0.22, 6),
                matrix: new THREE.Matrix4().makeTranslation(0, 0.11, 0),
            },
            {
                geo: new THREE.CylinderGeometry(0.11, 0.14, 0.62, 6),
                matrix: new THREE.Matrix4().makeTranslation(0, 0.5, 0),
            },
            {
                geo: new THREE.CylinderGeometry(0.26, 0.16, 0.14, 6),
                matrix: new THREE.Matrix4().makeTranslation(0, 0.86, 0),
            },
            {
                geo: new THREE.SphereGeometry(0.065, 8, 8),
                matrix: new THREE.Matrix4().makeTranslation(0, 1.4, 0),
            },
        ]);
        const body = new THREE.Mesh(bodyGeo, stoneMat);
        body.castShadow = true;
        body.receiveShadow = true;
        this.group.add(body);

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
        roof.userData.winterLanternCap = { y: 0.03, r: 0.39, h: 0.23, sides: 6, rotY: 0 };
        this.group.add(roof);

        const initIntensity = options.initialLit ? 1.5 * POINT_LIGHT_SCALE : 0;
        this.currentLightIntensity = initIntensity;

        const groundGlowGeo = new THREE.PlaneGeometry(3.4, 3.4);
        groundGlowGeo.rotateX(-Math.PI / 2);
        this.groundGlowMat = new THREE.MeshBasicMaterial({
            map: getLanternGlowTexture(),
            color: 0xffc66e,
            transparent: true,
            opacity: options.initialLit ? 0.34 : 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });
        const groundGlow = new THREE.Mesh(groundGlowGeo, this.groundGlowMat);
        groundGlow.position.y = 0.09;
        groundGlow.renderOrder = 2;
        this.group.add(groundGlow);

        if (options.useOwnLight !== false) {
            this.light = new THREE.PointLight(0xffbb66, initIntensity, 7.5, 1.8);
            this.light.position.set(0, 1.05, 0);
            this.group.add(this.light);
        } else {
            this.light = null;
        }

        this.disposables.push(bodyGeo, coreGeo, roofGeo, groundGlowGeo);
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
        this.groundGlowMat.opacity =
            this.currentLightIntensity > 0
                ? Math.min(0.42, (this.currentLightIntensity / (1.5 * POINT_LIGHT_SCALE)) * 0.34)
                : 0;
        if (this.light) {
            this.light.intensity = this.currentLightIntensity;
        }
    }

    public dispose(): void {
        for (const geo of this.disposables) geo.dispose();
        this.glowMat.dispose();
        this.groundGlowMat.dispose();
        (this.group.userData.stoneMat as THREE.Material | undefined)?.dispose();
    }
}