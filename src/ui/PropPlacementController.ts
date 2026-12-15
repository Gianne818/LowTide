import * as THREE from 'three';
import { ChristmasTreeProp, type TreeDecorationState as ChristmasTreeDecorationState } from '../assets/prefabs/ChristmasTreeProp';
import { DoubleBenchProp } from '../assets/prefabs/DoubleBenchProp';
import { PaperBoat, type PaperBoatVariant } from '../assets/prefabs/PaperBoat';
import { ScryingCrystal } from '../assets/prefabs/ScryingCrystal';

export type PlaceablePropKind = 'scrying' | 'bench' | 'tree' | 'boat';

export interface PropPlacementPose {
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly yaw: number;
}

export interface PropPlacementSessionOptions {
    readonly kind: PlaceablePropKind;
    readonly label: string;
    readonly initialPose: PropPlacementPose;
    readonly boatVariant?: PaperBoatVariant;
    readonly treeState?: ChristmasTreeDecorationState;
    readonly evaluatePose: (x: number, z: number, yaw: number) => {
        readonly x: number;
        readonly y: number;
        readonly z: number;
        readonly valid: boolean;
        readonly invalidHint?: string;
    };
    readonly onConfirm: (pose: PropPlacementPose) => void;
    readonly onCancel?: () => void;
}

const VALID_RING_COLOR = 0xe9c983;
const INVALID_RING_COLOR = 0xff7a6b;
const VALID_EMISSIVE = 0x5c7c72;
const INVALID_EMISSIVE = 0x8f2820;

const PROP_RING_RADII: Readonly<Record<PlaceablePropKind, number>> = {
    scrying: 0.92,
    bench: 1.18,
    tree: 1.22,
    boat: 0.62,
};

export class PropPlacementController {
    private readonly scene: THREE.Scene;
    private readonly elBar = document.getElementById('prop-placement-bar');
    private readonly elLabel = document.getElementById('prop-placement-label');
    private readonly elHint = document.getElementById('prop-placement-hint');
    private readonly btnRotL = document.getElementById('btn-prop-rot-left') as HTMLButtonElement | null;
    private readonly btnRotR = document.getElementById('btn-prop-rot-right') as HTMLButtonElement | null;
    private readonly btnConfirm = document.getElementById('btn-prop-confirm') as HTMLButtonElement | null;
    private readonly btnCancel = document.getElementById('btn-prop-cancel') as HTMLButtonElement | null;

    private session: PropPlacementSessionOptions | null = null;
    private root: THREE.Group | null = null;
    private ghostGroup: THREE.Group | null = null;
    private ghostPrefab: { dispose(): void } | null = null;
    private ringMesh: THREE.Mesh | null = null;
    private arrowMesh: THREE.Mesh | null = null;
    private ringMat: THREE.MeshBasicMaterial | null = null;
    private ghostMaterials: THREE.Material[] = [];

    private targetX = 0;
    private targetY = 0;
    private targetZ = 0;
    private currentX = 0;
    private currentY = 0;
    private currentZ = 0;
    private targetYaw = 0;
    private currentYaw = 0;
    private isValid = true;
    private invalidHint: string | null = null;

    constructor(scene: THREE.Scene) {
        this.scene = scene;

        const stop = (e: Event): void => e.stopPropagation();
        this.elBar?.addEventListener('pointerdown', stop);
        this.elBar?.addEventListener('mousedown', stop);
        this.elBar?.addEventListener('touchstart', stop, { passive: true });
        this.elBar?.addEventListener('click', stop);

        this.btnRotL?.addEventListener('click', () => this.rotateBy(Math.PI / 8));
        this.btnRotR?.addEventListener('click', () => this.rotateBy(-Math.PI / 8));
        this.btnConfirm?.addEventListener('click', () => this.confirm());
        this.btnCancel?.addEventListener('click', () => this.cancel());
    }

    public get isActive(): boolean {
        return this.session !== null;
    }

    public start(options: PropPlacementSessionOptions): void {
        this.teardown(false);
        this.session = options;

        const evaluated = options.evaluatePose(
            options.initialPose.x,
            options.initialPose.z,
            options.initialPose.yaw,
        );
        this.targetX = this.currentX = evaluated.x;
        this.targetY = this.currentY = evaluated.y;
        this.targetZ = this.currentZ = evaluated.z;
        this.targetYaw = this.currentYaw = options.initialPose.yaw;
        this.isValid = evaluated.valid;
        this.invalidHint = evaluated.invalidHint ?? null;

        this.buildGhost(options);
        this.syncValidityVisuals();

        if (this.elLabel) this.elLabel.textContent = options.label;
        this.elBar?.classList.remove('hidden');
        this.elBar?.classList.add('flex');
    }

    public moveToWorldXZ(x: number, z: number): void {
        if (!this.session) return;
        const evaluated = this.session.evaluatePose(x, z, this.targetYaw);
        this.targetX = evaluated.x;
        this.targetY = evaluated.y;
        this.targetZ = evaluated.z;
        this.isValid = evaluated.valid;
        this.invalidHint = evaluated.invalidHint ?? null;
        this.syncValidityVisuals();
    }

    public rotateBy(deltaRad: number): void {
        if (!this.session) return;
        this.targetYaw += deltaRad;
        const evaluated = this.session.evaluatePose(this.targetX, this.targetZ, this.targetYaw);
        this.targetX = evaluated.x;
        this.targetY = evaluated.y;
        this.targetZ = evaluated.z;
        this.isValid = evaluated.valid;
        this.invalidHint = evaluated.invalidHint ?? null;
        this.syncValidityVisuals();
    }

    public confirm(): boolean {
        if (!this.session) return false;
        const evaluated = this.session.evaluatePose(this.targetX, this.targetZ, this.targetYaw);
        this.isValid = evaluated.valid;
        this.invalidHint = evaluated.invalidHint ?? null;
        this.syncValidityVisuals();
        if (!this.isValid) return false;

        const onConfirm = this.session.onConfirm;
        const pose: PropPlacementPose = {
            x: evaluated.x,
            y: evaluated.y,
            z: evaluated.z,
            yaw: this.targetYaw,
        };
        this.teardown(false);
        onConfirm(pose);
        return true;
    }

    public cancel(): void {
        if (!this.session) return;
        this.teardown(true);
    }

    public update(dt: number, elapsed: number): void {
        if (!this.session || !this.root) return;
        const smooth = 1 - Math.exp(-Math.min(0.1, dt) * 18);
        this.currentX += (this.targetX - this.currentX) * smooth;
        this.currentY += (this.targetY - this.currentY) * smooth;
        this.currentZ += (this.targetZ - this.currentZ) * smooth;

        let dyaw = this.targetYaw - this.currentYaw;
        while (dyaw > Math.PI) dyaw -= Math.PI * 2;
        while (dyaw < -Math.PI) dyaw += Math.PI * 2;
        this.currentYaw += dyaw * smooth;

        this.root.position.set(this.currentX, this.currentY, this.currentZ);
        if (this.ghostGroup) {
            this.ghostGroup.rotation.y = this.currentYaw;
            this.ghostGroup.position.y = Math.sin(elapsed * 3.0) * 0.035 + 0.02;
        }
        if (this.ringMesh) {
            this.ringMesh.rotation.y = this.currentYaw;
        }
        if (this.ringMat) {
            this.ringMat.opacity = 0.56 + Math.sin(elapsed * 3.8) * 0.14;
        }
    }

    private buildGhost(options: PropPlacementSessionOptions): void {
        const root = new THREE.Group();
        root.position.set(this.currentX, this.currentY, this.currentZ);

        let propGroup: THREE.Group;
        let prefab: { dispose(): void };
        if (options.kind === 'scrying') {
            const inst = new ScryingCrystal({ useOwnLight: false });
            propGroup = inst.group;
            prefab = inst;
        } else if (options.kind === 'bench') {
            const inst = new DoubleBenchProp();
            propGroup = inst.group;
            prefab = inst;
        } else if (options.kind === 'tree') {
            const inst = new ChristmasTreeProp(options.treeState, { useOwnLight: false });
            propGroup = inst.group;
            prefab = inst;
        } else {
            const inst = new PaperBoat({ variant: options.boatVariant ?? 'Parchment', special: false });
            propGroup = inst.group;
            prefab = inst;
        }
        this.ghostPrefab = prefab;

        const clonedMats: THREE.Material[] = [];
        propGroup.traverse((obj) => {
            if (!(obj instanceof THREE.Mesh)) return;
            obj.castShadow = false;
            obj.receiveShadow = false;
            const applyGhostMat = (src: THREE.Material): THREE.Material => {
                const clone = src.clone();
                clone.transparent = true;
                clone.opacity = Math.min(clone.opacity ?? 1, 0.62);
                clone.depthWrite = false;
                if ('emissive' in clone && clone.emissive instanceof THREE.Color) {
                    clone.emissive.setHex(VALID_EMISSIVE);
                    if ('emissiveIntensity' in clone) {
                        (clone as THREE.MeshStandardMaterial).emissiveIntensity = 0.42;
                    }
                }
                clonedMats.push(clone);
                return clone;
            };
            if (Array.isArray(obj.material)) {
                obj.material = obj.material.map(applyGhostMat);
            } else if (obj.material) {
                obj.material = applyGhostMat(obj.material);
            }
        });

        propGroup.rotation.y = this.currentYaw;
        root.add(propGroup);

        const radius = PROP_RING_RADII[options.kind];
        const ringMat = new THREE.MeshBasicMaterial({
            color: VALID_RING_COLOR,
            transparent: true,
            opacity: 0.65,
            side: THREE.DoubleSide,
            depthWrite: false,
        });
        const ringGeo = new THREE.RingGeometry(radius - 0.08, radius, 40);
        ringGeo.rotateX(-Math.PI / 2);
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.position.y = 0.06;
        ringMesh.rotation.y = this.currentYaw;

        // Subtle forward-facing chevron on the ring so orientation is clear at a glance
        const arrowShape = new THREE.Shape();
        arrowShape.moveTo(0, 0.24);
        arrowShape.lineTo(0.16, 0);
        arrowShape.lineTo(-0.16, 0);
        arrowShape.closePath();
        const arrowGeo = new THREE.ShapeGeometry(arrowShape);
        arrowGeo.rotateX(-Math.PI / 2);
        const arrowMesh = new THREE.Mesh(arrowGeo, ringMat);
        arrowMesh.position.set(0, 0.005, radius + 0.14);
        ringMesh.add(arrowMesh);

        root.add(ringMesh);
        this.scene.add(root);

        this.root = root;
        this.ghostGroup = propGroup;
        this.ringMesh = ringMesh;
        this.arrowMesh = arrowMesh;
        this.ringMat = ringMat;
        this.ghostMaterials = clonedMats;
    }

    private syncValidityVisuals(): void {
        if (this.ringMat) {
            this.ringMat.color.setHex(this.isValid ? VALID_RING_COLOR : INVALID_RING_COLOR);
        }
        const emissiveHex = this.isValid ? VALID_EMISSIVE : INVALID_EMISSIVE;
        for (const mat of this.ghostMaterials) {
            if ('emissive' in mat && mat.emissive instanceof THREE.Color) {
                mat.emissive.setHex(emissiveHex);
            }
        }
        if (this.btnConfirm) {
            this.btnConfirm.disabled = !this.isValid;
            this.btnConfirm.classList.toggle('opacity-40', !this.isValid);
            this.btnConfirm.classList.toggle('cursor-not-allowed', !this.isValid);
        }
        if (this.elHint) {
            if (!this.isValid && this.invalidHint) {
                this.elHint.textContent = this.invalidHint;
                this.elHint.classList.add('text-[#ffb4a2]');
                this.elHint.classList.remove('text-white/65');
            } else {
                this.elHint.textContent = 'Tap or drag to move · Q / E to rotate';
                this.elHint.classList.remove('text-[#ffb4a2]');
                this.elHint.classList.add('text-white/65');
            }
        }
    }

    private teardown(notifyCancel: boolean): void {
        const onCancel = notifyCancel ? this.session?.onCancel : undefined;
        this.session = null;

        if (this.root) {
            this.scene.remove(this.root);
        }
        this.ghostPrefab?.dispose();
        this.ringMesh?.geometry.dispose();
        this.arrowMesh?.geometry.dispose();
        for (const mat of this.ghostMaterials) {
            mat.dispose();
        }
        this.ringMat?.dispose();

        this.root = null;
        this.ghostGroup = null;
        this.ghostPrefab = null;
        this.ringMesh = null;
        this.arrowMesh = null;
        this.ringMat = null;
        this.ghostMaterials = [];

        this.elBar?.classList.add('hidden');
        this.elBar?.classList.remove('flex');

        onCancel?.();
    }
}
