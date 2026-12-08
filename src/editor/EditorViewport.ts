import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { HIGH_TIDE_Y } from '../environment/TideSystem';
import { TERRAIN_GRID_N } from '../zones/placedProps';
import type { PlacedMomentSpec, ZoneInstance } from '../zones/ZoneTypes';
import type { GridLayer } from './EditorHistory';

export type ToolMode =
    | 'select'
    | 'raise'
    | 'lower'
    | 'flatten'
    | 'grassTex'
    | 'sandTex'
    | 'saltTex'
    | 'saltSandTex'
    | 'valleyMossTex'
    | 'valleyClayTex'
    | 'paddyStoneTex'
    | 'lakebedTealTex'
    | 'grass3d'
    | 'fog'
    | 'exit'
    | 'block'
    | 'resource'
    | 'minnowStream'
    | 'questTarget';

const RESOURCE_OVERLAY_COLORS: Record<number, readonly [number, number, number]> = {
    1: [255, 214, 65],   // Sunmote (yellow)
    2: [140, 220, 255],  // Starlight (cyan)
    3: [165, 240, 145],  // Both (warm mint)
};

const EXIT_COLORS: readonly (readonly [number, number, number])[] = [
    [64, 214, 230],
    [186, 130, 255],
    [255, 196, 86],
    [255, 120, 150],
    [110, 232, 160],
];

function disposeGroupMeshes(group: THREE.Group): void {
    group.traverse((c) => {
        if (c instanceof THREE.Mesh) {
            c.geometry.dispose();
            (c.material as THREE.Material).dispose();
        }
    });
}

function createBeacon(color: number, radius = 0.45, withArrow = true): THREE.Group {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.045, 8, 28), mat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.08;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.2, 8), mat);
    pole.position.y = 0.65;
    g.add(ring, pole);
    if (withArrow) {
        const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.35, 8), mat);
        arrow.rotation.x = Math.PI / 2;
        arrow.position.set(0, 0.45, 0.45);
        g.add(arrow);
    }
    return g;
}

export class EditorViewport {
    public readonly controls: TransformControls;
    public readonly orbit: OrbitControls;
    public readonly helper: THREE.Object3D;
    public readonly brushRing: THREE.Mesh;
    public readonly spawnGroup = new THREE.Group();
    public readonly momentGroup = new THREE.Group();
    public readonly minnowOverlayGroup = new THREE.Group();
    public readonly questMarkerGroup = new THREE.Group();
    public readonly spawnMarkers = new Map<string, THREE.Group>();
    public readonly momentMarkers = new Map<string, THREE.Group>();

    private readonly scene: THREE.Scene;
    private readonly domElement: HTMLElement;
    private readonly getCamera: () => THREE.Camera;
    private readonly raycaster = new THREE.Raycaster();
    private readonly pointer = new THREE.Vector2();
    private readonly waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -HIGH_TIDE_Y);
    private readonly waterHit = new THREE.Vector3();

    private overlayMesh: THREE.Mesh | null = null;
    private overlayTex: THREE.DataTexture | null = null;
    private overlayWorldSize = 0;
    private overlayTool: ToolMode = 'select';

    constructor(scene: THREE.Scene, domElement: HTMLElement, getCamera: () => THREE.Camera) {
        this.scene = scene;
        this.domElement = domElement;
        this.getCamera = getCamera;

        this.orbit = new OrbitControls(getCamera(), domElement);
        this.orbit.enableDamping = true;
        this.orbit.dampingFactor = 0.08;
        this.orbit.screenSpacePanning = true;
        this.orbit.enabled = false;

        this.controls = new TransformControls(getCamera(), domElement);
        this.controls.setSize(0.85);
        this.helper = this.controls.getHelper();
        this.helper.visible = false;
        scene.add(this.helper);

        const ringGeo = new THREE.RingGeometry(0.92, 1.0, 32);
        ringGeo.rotateX(-Math.PI / 2);
        this.brushRing = new THREE.Mesh(
            ringGeo,
            new THREE.MeshBasicMaterial({
                color: 0xe9c983,
                side: THREE.DoubleSide,
                depthTest: false,
                transparent: true,
                opacity: 0.85,
            }),
        );
        this.brushRing.visible = false;
        this.brushRing.renderOrder = 999;
        scene.add(this.brushRing);

        this.spawnGroup.visible = false;
        this.momentGroup.visible = false;
        this.minnowOverlayGroup.visible = false;
        this.questMarkerGroup.visible = false;
        scene.add(this.spawnGroup, this.momentGroup, this.minnowOverlayGroup, this.questMarkerGroup);
    }

    public setVisible(
        active: boolean,
        isSelectMode: boolean,
        hasSelection: boolean,
        tool: ToolMode = 'select',
        showSpawns = false,
        showMoments = false,
    ): void {
        this.helper.visible = active && isSelectMode && hasSelection;
        this.brushRing.visible = false;
        this.spawnGroup.visible = active && showSpawns;
        this.momentGroup.visible = active && showMoments;
        this.minnowOverlayGroup.visible = active && tool === 'minnowStream';
        this.questMarkerGroup.visible = active && tool === 'questTarget';
        if (this.overlayMesh) {
            this.overlayMesh.visible =
                active && (tool === 'exit' || tool === 'block' || tool === 'resource');
        }
        this.controls.enabled = active && isSelectMode;
        this.orbit.enabled = active;
    }

    public setMouseButtons(isBrush: boolean): void {
        this.orbit.mouseButtons = isBrush
            ? { LEFT: null, MIDDLE: THREE.MOUSE.ROTATE, RIGHT: THREE.MOUSE.PAN }
            : { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    }

    public syncCamera(camera: THREE.Camera): void {
        if (this.controls.camera !== camera) this.controls.camera = camera;
        if (this.orbit.object !== camera) this.orbit.object = camera;
        this.orbit.update();
    }

    public syncSpawnMarkers(zone: ZoneInstance | null, active: boolean): void {
        for (const m of this.spawnMarkers.values()) {
            this.spawnGroup.remove(m);
            disposeGroupMeshes(m);
        }
        this.spawnMarkers.clear();

        if (!zone?.terrain) {
            this.spawnGroup.visible = false;
            return;
        }

        const add = (key: string, sp: { x: number; y?: number; z: number; facing: number }): void => {
            const m = createBeacon(key ? 0x6ad8ff : 0x56f09e, 0.45, true);
            m.userData.spawnKey = key;
            const groundY = zone.navigation.getSurfaceHeight(sp.x, sp.z, false);
            const y =
                typeof sp.y === 'number'
                    ? sp.y
                    : zone.theme === 'shallows'
                      ? Math.max(groundY, HIGH_TIDE_Y)
                      : groundY;
            m.position.set(sp.x, y, sp.z);
            m.rotation.set(0, sp.facing, 0);
            this.spawnGroup.add(m);
            this.spawnMarkers.set(key, m);
        };

        add('', zone.terrain.spawnPoint);
        for (const [fromId, sp] of Object.entries(zone.terrain.entrySpawns)) {
            add(fromId, sp);
        }
        this.spawnGroup.visible = active;
    }

    public syncMomentMarkers(zone: ZoneInstance | null, active: boolean): void {
        for (const m of this.momentMarkers.values()) {
            this.momentGroup.remove(m);
            disposeGroupMeshes(m);
        }
        this.momentMarkers.clear();

        if (!zone?.terrain) {
            this.momentGroup.visible = false;
            return;
        }

        for (const spec of zone.terrain.moments) {
            this.addMomentMarkerMesh(zone, spec);
        }
        this.momentGroup.visible = active;
    }

    private addMomentMarkerMesh(zone: ZoneInstance, spec: PlacedMomentSpec): void {
        const m = createBeacon(0xe9c983, Math.max(0.5, spec.radius), false);
        m.userData.momentId = spec.id;
        const y = Math.max(zone.navigation.getTerrainHeight(spec.x, spec.z), HIGH_TIDE_Y);
        m.position.set(spec.x, y, spec.z);
        this.momentGroup.add(m);
        this.momentMarkers.set(spec.id, m);
    }

    public syncGridOverlay(zone: ZoneInstance | null, active: boolean, tool: ToolMode = this.overlayTool): void {
        this.overlayTool = tool;
        const showOverlay =
            active && (tool === 'exit' || tool === 'block' || tool === 'resource' || tool === 'fog');
        const terrain = zone?.terrain;
        if (!zone || !terrain || !showOverlay) {
            if (this.overlayMesh) this.overlayMesh.visible = false;
            return;
        }

        const n = TERRAIN_GRID_N;
        if (!this.overlayMesh || this.overlayWorldSize !== zone.worldSize) {
            if (this.overlayMesh) {
                this.scene.remove(this.overlayMesh);
                this.overlayMesh.geometry.dispose();
                (this.overlayMesh.material as THREE.Material).dispose();
                this.overlayTex?.dispose();
            }
            const geo = new THREE.PlaneGeometry(zone.worldSize, zone.worldSize, n - 1, n - 1);
            geo.rotateX(-Math.PI / 2);
            this.overlayTex = new THREE.DataTexture(new Uint8Array(n * n * 4), n, n, THREE.RGBAFormat);
            this.overlayTex.magFilter = THREE.NearestFilter;
            this.overlayTex.minFilter = THREE.NearestFilter;
            this.overlayTex.flipY = false;
            const mat = new THREE.MeshBasicMaterial({
                map: this.overlayTex,
                transparent: true,
                depthWrite: false,
                side: THREE.DoubleSide,
            });
            this.overlayMesh = new THREE.Mesh(geo, mat);
            this.overlayMesh.renderOrder = 50;
            this.overlayWorldSize = zone.worldSize;
            this.scene.add(this.overlayMesh);
        }

        const pos = this.overlayMesh.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
            const y = Math.max(zone.navigation.getTerrainHeight(pos.getX(i), pos.getZ(i)), HIGH_TIDE_Y);
            pos.setY(i, y + 0.06);
        }
        pos.needsUpdate = true;

        const rgba = this.overlayTex!.image.data as Uint8Array;
        for (let texY = 0; texY < n; texY++) {
            const iz = n - 1 - texY;
            for (let ix = 0; ix < n; ix++) {
                const gridIdx = iz * n + ix;
                const o = (texY * n + ix) * 4;
                if (tool === 'block') {
                    const blocked = terrain.blockedCells[gridIdx]! > 0;
                    if (blocked) {
                        rgba[o] = 240;
                        rgba[o + 1] = 82;
                        rgba[o + 2] = 82;
                        rgba[o + 3] = 135;
                    } else {
                        rgba[o + 3] = 0;
                    }
                } else if (tool === 'fog') {
                    const fv = terrain.fogMask[gridIdx]!;
                    if (fv > 0.01) {
                        rgba[o] = 85;
                        rgba[o + 1] = 165;
                        rgba[o + 2] = 225;
                        rgba[o + 3] = Math.min(165, Math.round(40 + fv * 125));
                    } else {
                        rgba[o + 3] = 0;
                    }
                } else if (tool === 'exit') {
                    const cell = terrain.transitionCells[gridIdx]!;
                    if (cell === 0) {
                        rgba[o + 3] = 0;
                    } else {
                        const col = EXIT_COLORS[(cell - 1) % EXIT_COLORS.length]!;
                        rgba[o] = col[0];
                        rgba[o + 1] = col[1];
                        rgba[o + 2] = col[2];
                        rgba[o + 3] = 128;
                    }
                } else if (tool === 'resource') {
                    const rc = terrain.resourceCells[gridIdx]!;
                    const col = RESOURCE_OVERLAY_COLORS[rc];
                    if (col) {
                        rgba[o] = col[0];
                        rgba[o + 1] = col[1];
                        rgba[o + 2] = col[2];
                        rgba[o + 3] = 140;
                    } else {
                        rgba[o + 3] = 0;
                    }
                }
            }
        }
        this.overlayTex!.needsUpdate = true;
        this.overlayMesh.visible = true;
    }

    public setRayFromClient(clientX: number, clientY: number): void {
        const rect = this.domElement.getBoundingClientRect();
        this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
        this.raycaster.setFromCamera(this.pointer, this.getCamera());
    }

    public raycastTerrain(zone: ZoneInstance | null, tool: ToolMode, clientX: number, clientY: number): THREE.Vector3 | null {
        if (!zone?.terrain) return null;
        this.setRayFromClient(clientX, clientY);
        const hits = this.raycaster.intersectObject(zone.terrain.mesh, false);
        const terrainHit = hits.length ? hits[0]! : null;

        if (
            (tool === 'exit' || tool === 'block' || tool === 'resource' || tool === 'minnowStream' || tool === 'questTarget') &&
            this.raycaster.ray.intersectPlane(this.waterPlane, this.waterHit)
        ) {
            const waterDist = this.raycaster.ray.origin.distanceTo(this.waterHit);
            if (!terrainHit || waterDist < terrainHit.distance) {
                return this.waterHit.clone();
            }
        }
        return terrainHit ? terrainHit.point : null;
    }

    public pickMarkerOrProp(
        zone: ZoneInstance,
        clientX: number,
        clientY: number,
        hasTracked: (obj: THREE.Object3D) => boolean,
    ): THREE.Object3D | null {
        this.setRayFromClient(clientX, clientY);

        for (const group of [this.spawnGroup, this.momentGroup]) {
            if (!group.visible) continue;
            const hits = this.raycaster.intersectObjects(group.children, true);
            if (hits.length > 0) {
                let node: THREE.Object3D = hits[0]!.object;
                while (node.parent && node.parent !== group) node = node.parent;
                return node;
            }
        }

        const terrainObj = zone.raycastTargets[0];
        const pickables = zone.root.children.filter(
            (child) =>
                child !== terrainObj &&
                !child.children.some((c) => c instanceof THREE.InstancedMesh && c.count > 500),
        );
        const hits = this.raycaster.intersectObjects(pickables, true);
        if (!hits.length) return null;

        let node: THREE.Object3D = hits[0]!.object;
        let childUnderTop: THREE.Object3D = node;
        while (node.parent && node.parent !== zone.root) {
            childUnderTop = node;
            node = node.parent;
        }
        if (
            !hasTracked(node) &&
            !node.userData.minnowStreamId &&
            node.position.lengthSq() < 1e-4 &&
            node.children.length > 1 &&
            childUnderTop.position.lengthSq() > 1e-4
        ) {
            return childUnderTop;
        }
        return node;
    }

    public applyBrush(params: {
        zone: ZoneInstance;
        tool: ToolMode;
        layer: GridLayer;
        buffer: Float32Array | Uint8Array;
        point: THREE.Vector3;
        radius: number;
        strength: number;
        erase: boolean;
        flattenTargetY: number;
        exitTargetId: string;
        resourcePaintValue?: number;
        strokeBefore: Map<number, number> | null;
        extraBuffers?: readonly {
            readonly buffer: Float32Array;
            readonly before: Map<number, number>;
        }[];
    }): void {
        const {
            zone,
            tool,
            layer,
            buffer,
            point,
            radius,
            strength,
            erase,
            flattenTargetY,
            exitTargetId,
            resourcePaintValue = 1,
            strokeBefore,
            extraBuffers,
        } = params;
        const terrain = zone.terrain;
        if (!terrain) return;

        const n = TERRAIN_GRID_N;
        const worldSize = zone.worldSize;
        const cellStep = worldSize / (n - 1);
        const minIx = Math.max(0, Math.floor(((point.x - radius) / worldSize + 0.5) * (n - 1)));
        const maxIx = Math.min(n - 1, Math.ceil(((point.x + radius) / worldSize + 0.5) * (n - 1)));
        const minIz = Math.max(0, Math.floor(((point.z - radius) / worldSize + 0.5) * (n - 1)));
        const maxIz = Math.min(n - 1, Math.ceil(((point.z + radius) / worldSize + 0.5) * (n - 1)));

        let exitCode = 0;
        if (tool === 'exit' && !erase) {
            if (!exitTargetId) return;
            let idx = terrain.transitionTargets.indexOf(exitTargetId);
            if (idx === -1) {
                terrain.transitionTargets.push(exitTargetId);
                idx = terrain.transitionTargets.length - 1;
            }
            exitCode = idx + 1;
        }

        let paintedRegionCell = false;
        for (let iz = minIz; iz <= maxIz; iz++) {
            const wz = (iz / (n - 1) - 0.5) * worldSize;
            for (let ix = minIx; ix <= maxIx; ix++) {
                const wx = (ix / (n - 1) - 0.5) * worldSize;
                const d = Math.hypot(wx - point.x, wz - point.z);
                if (d >= radius) continue;
                const falloff = 0.5 * (1 + Math.cos((Math.PI * d) / radius));
                const idx = iz * n + ix;
                if (strokeBefore && !strokeBefore.has(idx)) {
                    strokeBefore.set(idx, buffer[idx]!);
                }
                const recordExtras = (): void => {
                    if (!extraBuffers) return;
                    for (const eb of extraBuffers) {
                        if (!eb.before.has(idx)) eb.before.set(idx, eb.buffer[idx]!);
                    }
                };
                const fadeTowardZero = (arr: Float32Array, step: number): void => {
                    const cur = arr[idx]!;
                    if (Math.abs(cur) <= 1e-5) return;
                    const next = cur > 0 ? Math.max(0, cur - step) : Math.min(0, cur + step);
                    arr[idx] = Math.abs(next) < 0.04 ? 0 : next;
                };
                const fadeOtherSurfaceLayers = (step: number): void => {
                    recordExtras();
                    if (!extraBuffers) return;
                    for (const eb of extraBuffers) fadeTowardZero(eb.buffer, step);
                };

                if (tool === 'raise') {
                    terrain.delta[idx] = terrain.delta[idx]! + falloff * strength * cellStep;
                } else if (tool === 'lower') {
                    terrain.delta[idx] = terrain.delta[idx]! - falloff * strength * cellStep;
                } else if (tool === 'flatten') {
                    const curH = zone.navigation.getTerrainHeight(wx, wz);
                    terrain.delta[idx] =
                        terrain.delta[idx]! + (flattenTargetY - curH) * falloff * Math.min(1, strength * 1.5);
                } else if (tool === 'grassTex' || tool === 'sandTex') {
                    const step = falloff * strength * 2.2;
                    fadeOtherSurfaceLayers(step * 1.5);
                    if (erase) {
                        fadeTowardZero(terrain.surfacePaint, step);
                    } else if (tool === 'grassTex') {
                        terrain.surfacePaint[idx] = Math.max(-1, terrain.surfacePaint[idx]! - step);
                    } else {
                        terrain.surfacePaint[idx] = Math.min(1, terrain.surfacePaint[idx]! + step);
                    }
                } else if (tool === 'saltTex' || tool === 'saltSandTex') {
                    const step = falloff * strength * 2.2;
                    fadeOtherSurfaceLayers(step * 1.5);
                    if (erase) {
                        fadeTowardZero(terrain.saltPaint, step);
                    } else if (tool === 'saltTex') {
                        terrain.saltPaint[idx] = Math.min(1, terrain.saltPaint[idx]! + step);
                    } else {
                        terrain.saltPaint[idx] = Math.max(-1, terrain.saltPaint[idx]! - step);
                    }
                } else if (tool === 'valleyMossTex' || tool === 'valleyClayTex') {
                    const step = falloff * strength * 2.2;
                    fadeOtherSurfaceLayers(step * 1.5);
                    if (erase) {
                        fadeTowardZero(terrain.valleyPaint, step);
                    } else if (tool === 'valleyClayTex') {
                        terrain.valleyPaint[idx] = Math.min(1, terrain.valleyPaint[idx]! + step);
                    } else {
                        terrain.valleyPaint[idx] = Math.max(-1, terrain.valleyPaint[idx]! - step);
                    }
                } else if (tool === 'paddyStoneTex' || tool === 'lakebedTealTex') {
                    const step = falloff * strength * 2.2;
                    fadeOtherSurfaceLayers(step * 1.5);
                    if (erase) {
                        fadeTowardZero(terrain.paddyPaint, step);
                    } else if (tool === 'paddyStoneTex') {
                        terrain.paddyPaint[idx] = Math.min(1, terrain.paddyPaint[idx]! + step);
                    } else {
                        terrain.paddyPaint[idx] = Math.max(-1, terrain.paddyPaint[idx]! - step);
                    }
                } else if (tool === 'grass3d') {
                    const dir = erase ? -1 : 1;
                    terrain.grassMask[idx] = Math.max(0, Math.min(1, terrain.grassMask[idx]! + dir * falloff * strength * 2.2));
                } else if (tool === 'fog') {
                    const dir = erase ? -1 : 1;
                    let next = Math.max(0, Math.min(1, terrain.fogMask[idx]! + dir * falloff * strength * 2.2));
                    if (erase && next < 0.04) next = 0;
                    terrain.fogMask[idx] = next;
                } else if (tool === 'exit') {
                    terrain.transitionCells[idx] = erase ? 0 : exitCode;
                    paintedRegionCell = true;
                } else if (tool === 'block') {
                    terrain.blockedCells[idx] = erase ? 0 : 1;
                    paintedRegionCell = true;
                } else if (tool === 'resource') {
                    terrain.resourceCells[idx] = erase ? 0 : resourcePaintValue;
                    paintedRegionCell = true;
                }
            }
        }

        // At sub-cell brush sizes (< ~0.7m), ensure the closest cell under the cursor still paints.
        if (!paintedRegionCell && (tool === 'exit' || tool === 'block' || tool === 'resource')) {
            const ix = Math.max(0, Math.min(n - 1, Math.round((point.x / worldSize + 0.5) * (n - 1))));
            const iz = Math.max(0, Math.min(n - 1, Math.round((point.z / worldSize + 0.5) * (n - 1))));
            const idx = iz * n + ix;
            if (strokeBefore && !strokeBefore.has(idx)) {
                strokeBefore.set(idx, buffer[idx]!);
            }
            if (tool === 'exit') terrain.transitionCells[idx] = erase ? 0 : exitCode;
            else if (tool === 'block') terrain.blockedCells[idx] = erase ? 0 : 1;
            else terrain.resourceCells[idx] = erase ? 0 : resourcePaintValue;
        }

        if (layer === 'delta') terrain.syncVertices();
        else if (layer === 'grassMask') terrain.syncGrass();
        else if (layer === 'fogMask') {
            terrain.syncFog();
            this.syncGridOverlay(zone, true, tool);
        } else if (layer === 'transition' || layer === 'blocked' || layer === 'resource') {
            this.syncGridOverlay(zone, true, tool);
        }
    }

    public syncMinnowOverlay(
        zone: ZoneInstance | null,
        visible: boolean,
        livePoints?: readonly (readonly [number, number])[],
    ): void {
        while (this.minnowOverlayGroup.children.length > 0) {
            const child = this.minnowOverlayGroup.children[0]!;
            this.minnowOverlayGroup.remove(child);
            if (child instanceof THREE.Group) {
                disposeGroupMeshes(child);
            } else if (child instanceof THREE.Line) {
                child.geometry.dispose();
                (child.material as THREE.Material).dispose();
            }
        }
        this.minnowOverlayGroup.visible = visible;
        if (!visible || !zone?.terrain) return;

        const addPathVisual = (
            pts: readonly (readonly number[])[],
            color: number,
            y: number,
        ): void => {
            if (pts.length < 2) return;
            const vecs = pts.map((pt) => new THREE.Vector3(pt[0] ?? 0, y, pt[1] ?? 0));
            const geo = new THREE.BufferGeometry().setFromPoints(vecs);
            const mat = new THREE.LineBasicMaterial({
                color,
                transparent: true,
                opacity: 0.92,
                depthTest: false,
            });
            const line = new THREE.Line(geo, mat);
            line.renderOrder = 998;
            this.minnowOverlayGroup.add(line);

            const g = new THREE.Group();
            const coneGeo = new THREE.ConeGeometry(0.22, 0.55, 8);
            coneGeo.rotateX(Math.PI / 2);
            const coneMat = new THREE.MeshBasicMaterial({
                color,
                transparent: true,
                opacity: 0.9,
                depthTest: false,
            });
            const step = Math.max(1, Math.floor(pts.length / 4));
            for (let i = 1; i < pts.length; i += step) {
                const [x0, z0] = pts[i - 1]!;
                const [x1, z1] = pts[i]!;
                const dx = x1 - x0;
                const dz = z1 - z0;
                if (dx * dx + dz * dz < 1e-4) continue;
                const cone = new THREE.Mesh(coneGeo, coneMat);
                cone.position.set((x0 + x1) * 0.5, y + 0.05, (z0 + z1) * 0.5);
                cone.rotation.y = Math.atan2(dx, dz);
                cone.renderOrder = 999;
                g.add(cone);
            }
            this.minnowOverlayGroup.add(g);
        };

        const y = HIGH_TIDE_Y + 0.16;
        for (const stream of zone.terrain.minnowStreams) {
            addPathVisual(stream.waypoints, 0x62e2ff, y);
        }
        if (livePoints && livePoints.length >= 2) {
            addPathVisual(livePoints, 0xfff08a, y + 0.08);
        }
    }

    public syncQuestMarker(
        pos: { readonly x: number; readonly y?: number; readonly z: number } | null,
        visible: boolean,
    ): void {
        while (this.questMarkerGroup.children.length > 0) {
            const child = this.questMarkerGroup.children[0]!;
            this.questMarkerGroup.remove(child);
            if (child instanceof THREE.Group) disposeGroupMeshes(child);
        }
        this.questMarkerGroup.visible = visible && pos !== null;
        if (!visible || !pos) return;
        const marker = createBeacon(0xf6d878, 0.55, false);
        marker.position.set(pos.x, pos.y ?? 0, pos.z);
        this.questMarkerGroup.add(marker);
    }
}
