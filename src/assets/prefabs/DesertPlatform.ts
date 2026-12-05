import * as THREE from 'three';
import { applyFogLightClearing } from './MistField';
import { mergeGeometryParts, type MergePartSpec } from './mergeParts';

export type DesertPlatformVariant =
    | 'CliffLedge'
    | 'StepTerrace'
    | 'TimberDeck'
    | 'CornerBalcony'
    | 'CantileverSpan';

export interface DesertPlatformOptions {
    readonly variant?: DesertPlatformVariant;
    readonly seed?: number;
}

export interface DesertPlatformBuild {
    readonly group: THREE.Group;
    readonly deckY: number;
    getClimbSurfaceHeight(worldX: number, worldZ: number): number | null;
    dispose(): void;
}

interface WalkableRect {
    readonly kind: 'rect';
    readonly cx: number;
    readonly cz: number;
    readonly halfW: number;
    readonly halfD: number;
    readonly y: number;
}

interface WalkableCircle {
    readonly kind: 'circle';
    readonly cx: number;
    readonly cz: number;
    readonly radiusSq: number;
    readonly y: number;
}

type WalkableSurface = WalkableRect | WalkableCircle;

function paintStrataGradient(
    raw: THREE.BufferGeometry,
    lowHex: number,
    midHex: number,
    highHex: number,
): THREE.BufferGeometry {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    raw.dispose();

    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
    }

    const span = Math.max(0.001, maxY - minY);
    const cLow = new THREE.Color(lowHex);
    const cMid = new THREE.Color(midHex);
    const cHigh = new THREE.Color(highHex);
    const cTmp = new THREE.Color();
    const colors = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        const t = (y - minY) / span;
        const band = 0.055 * Math.sin(y * 8.0);
        const u = THREE.MathUtils.clamp(t + band, 0, 1);

        if (u < 0.5) {
            cTmp.copy(cLow).lerp(cMid, u * 2);
        } else {
            cTmp.copy(cMid).lerp(cHigh, (u - 0.5) * 2);
        }
        colors[i * 3] = cTmp.r;
        colors[i * 3 + 1] = cTmp.g;
        colors[i * 3 + 2] = cTmp.b;
    }

    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return g;
}

function toNonIndexedOwned(raw: THREE.BufferGeometry): THREE.BufferGeometry {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    raw.dispose();
    return g;
}

export function buildDesertPlatform(options: DesertPlatformOptions = {}): DesertPlatformBuild {
    const variant: DesertPlatformVariant = options.variant ?? 'CliffLedge';
    const group = new THREE.Group();
    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];
    const surfaces: WalkableSurface[] = [];

    const stoneParts: MergePartSpec[] = [];
    const woodParts: MergePartSpec[] = [];
    const brassParts: MergePartSpec[] = [];
    const accentParts: MergePartSpec[] = [];

    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const p = new THREE.Vector3();
    const s = new THREE.Vector3(1, 1, 1);

    // Warm terracotta/sandstone palette matching desert dunes
    const LOW_HEX = 0x6f4d41;
    const MID_HEX = 0xa97a63;
    const HIGH_HEX = 0xdeb89a;
    const TOP_HEX = 0xebd0b5;

    // Sun-bleached cedar timber palette
    const WOOD_LOW = 0x5c4234;
    const WOOD_MID = 0x8f6b53;
    const WOOD_HIGH = 0xc7a384;

    let primaryDeckY = 0.72;

    if (variant === 'CliffLedge') {
        primaryDeckY = 0.72;
        // Main deck + rear slope transition coverage (+0.08m edge forgiveness)
        surfaces.push({ kind: 'rect', cx: 0, cz: 0.48, halfW: 1.48, halfD: 1.3, y: 0.72 });

        // Deep rear cliff anchor wedge burying back (-Z) & down (-Y) into dune slope
        const anchor = paintStrataGradient(
            new THREE.BoxGeometry(2.65, 1.45, 1.5),
            LOW_HEX,
            MID_HEX,
            HIGH_HEX,
        );
        m.makeTranslation(0, -0.02, -0.58);
        stoneParts.push({ geo: anchor, matrix: m.clone() });

        // Primary cantilevered sandstone deck (top at y = 0.72, z in [-0.40, +1.70])
        const mainSlab = paintStrataGradient(
            new THREE.BoxGeometry(2.8, 0.34, 2.1),
            MID_HEX,
            HIGH_HEX,
            TOP_HEX,
        );
        m.makeTranslation(0, 0.55, 0.65);
        stoneParts.push({ geo: mainSlab, matrix: m.clone() });

        // Tapered eroded under-strata shelf
        const underSlab = paintStrataGradient(
            new THREE.BoxGeometry(2.42, 0.28, 1.62),
            LOW_HEX,
            MID_HEX,
            HIGH_HEX,
        );
        m.makeTranslation(0, 0.26, 0.44);
        stoneParts.push({ geo: underSlab, matrix: m.clone() });

        // 3 diagonal rock corbel ribs bracing underside into the slope
        for (const xPos of [-0.82, 0, 0.82] as const) {
            const rib = paintStrataGradient(
                new THREE.BoxGeometry(0.42, 0.62, 1.5),
                LOW_HEX,
                MID_HEX,
                HIGH_HEX,
            );
            e.set(0.32, 0, 0);
            q.setFromEuler(e);
            p.set(xPos, -0.06, 0.16);
            m.compose(p, q, s);
            stoneParts.push({ geo: rib, matrix: m.clone() });
        }

        // Flanking low sandstone lip blocks at rear corners
        for (const side of [-1, 1] as const) {
            const curb = paintStrataGradient(
                new THREE.BoxGeometry(0.44, 0.18, 0.48),
                MID_HEX,
                HIGH_HEX,
                TOP_HEX,
            );
            m.makeTranslation(side * 1.15, 0.81, -0.14);
            stoneParts.push({ geo: curb, matrix: m.clone() });
        }
    } else if (variant === 'StepTerrace') {
        // Two-tier staggered sandstone step-ledge for vertical climbs
        primaryDeckY = 1.18;
        // Lower front landing step (z: +0.55 .. +2.10, y = 0.52)
        surfaces.push({ kind: 'rect', cx: 0, cz: 1.32, halfW: 1.4, halfD: 0.78, y: 0.52 });
        // Upper rear resting step + slope transition (z: -1.10 .. +0.76, y = 1.18)
        surfaces.push({ kind: 'rect', cx: 0, cz: -0.17, halfW: 1.62, halfD: 0.93, y: 1.18 });

        // Deep cliff backing block behind upper tier
        const backAnchor = paintStrataGradient(
            new THREE.BoxGeometry(2.96, 1.85, 1.4),
            LOW_HEX,
            MID_HEX,
            HIGH_HEX,
        );
        m.makeTranslation(0, 0.24, -0.78);
        stoneParts.push({ geo: backAnchor, matrix: m.clone() });

        // Upper step slab (top strictly at y = 1.18)
        const upperSlab = paintStrataGradient(
            new THREE.BoxGeometry(3.12, 0.36, 1.28),
            MID_HEX,
            HIGH_HEX,
            TOP_HEX,
        );
        m.makeTranslation(0, 1.0, 0.08);
        stoneParts.push({ geo: upperSlab, matrix: m.clone() });

        // Upper step support riser
        const upperRiser = paintStrataGradient(
            new THREE.BoxGeometry(2.74, 0.72, 1.1),
            LOW_HEX,
            MID_HEX,
            HIGH_HEX,
        );
        m.makeTranslation(0, 0.48, 0.02);
        stoneParts.push({ geo: upperRiser, matrix: m.clone() });

        // Lower front step slab (top strictly at y = 0.52)
        const lowerSlab = paintStrataGradient(
            new THREE.BoxGeometry(2.64, 0.32, 1.44),
            MID_HEX,
            HIGH_HEX,
            TOP_HEX,
        );
        m.makeTranslation(0, 0.36, 1.3);
        stoneParts.push({ geo: lowerSlab, matrix: m.clone() });

        // Lower front corbel belly tapering back into slope
        const lowerUnder = paintStrataGradient(
            new THREE.BoxGeometry(2.26, 0.52, 1.25),
            LOW_HEX,
            MID_HEX,
            MID_HEX,
        );
        e.set(0.26, 0, 0);
        q.setFromEuler(e);
        p.set(0, -0.04, 1.02);
        m.compose(p, q, s);
        stoneParts.push({ geo: lowerUnder, matrix: m.clone() });

        // Thin brass step-edge nosing bar on upper lip
        const nosing = toNonIndexedOwned(new THREE.BoxGeometry(2.85, 0.035, 0.06));
        m.makeTranslation(0, 1.185, 0.7);
        brassParts.push({ geo: nosing, matrix: m.clone() });
    } else if (variant === 'TimberDeck') {
        // Handcrafted desert-cedar balcony braced into sandstone cliff piers
        primaryDeckY = 0.78;
        surfaces.push({ kind: 'rect', cx: 0, cz: 0.58, halfW: 1.56, halfD: 1.22, y: 0.78 });

        // Twin sandstone anchor abutments buried into the rear dune slope
        for (const side of [-1, 1] as const) {
            const pier = paintStrataGradient(
                new THREE.BoxGeometry(0.76, 1.48, 1.25),
                LOW_HEX,
                MID_HEX,
                HIGH_HEX,
            );
            m.makeTranslation(side * 1.12, 0.02, -0.45);
            stoneParts.push({ geo: pier, matrix: m.clone() });
        }

        // 7 chunky sun-bleached planks (top surface at y = 0.78, spanning z in [-0.28, +1.72])
        const plankCount = 7;
        const deckDepth = 2.0;
        const plankStep = deckDepth / plankCount;
        for (let i = 0; i < plankCount; i++) {
            const zPos = -0.28 + (i + 0.5) * plankStep;
            const widthJitter = i % 2 === 0 ? 3.0 : 2.92;
            const plank = paintStrataGradient(
                new THREE.BoxGeometry(widthJitter, 0.1, plankStep - 0.035),
                WOOD_MID,
                WOOD_HIGH,
                0xd8b899,
            );
            m.makeTranslation(0, 0.73, zPos);
            woodParts.push({ geo: plank, matrix: m.clone() });
        }

        // Longitudinal cross-beams under planks
        for (const xBeam of [-1.12, 0, 1.12] as const) {
            const beam = paintStrataGradient(
                new THREE.BoxGeometry(0.18, 0.18, 2.35),
                WOOD_LOW,
                WOOD_MID,
                WOOD_HIGH,
            );
            m.makeTranslation(xBeam, 0.59, 0.52);
            woodParts.push({ geo: beam, matrix: m.clone() });
        }

        // 3 diagonal timber knee-braces angling down and back into the slope
        for (const xBrace of [-1.12, 0, 1.12] as const) {
            const brace = paintStrataGradient(
                new THREE.BoxGeometry(0.16, 0.16, 2.05),
                WOOD_LOW,
                WOOD_MID,
                WOOD_MID,
            );
            e.set(0.62, 0, 0);
            q.setFromEuler(e);
            p.set(xBrace, 0.02, 0.48);
            m.compose(p, q, s);
            woodParts.push({ geo: brace, matrix: m.clone() });
        }

        // Rear corner posts & brass brackets
        for (const side of [-1, 1] as const) {
            const backPost = paintStrataGradient(
                new THREE.CylinderGeometry(0.08, 0.095, 0.62, 6),
                WOOD_LOW,
                WOOD_MID,
                WOOD_HIGH,
            );
            m.makeTranslation(side * 1.42, 0.96, -0.2);
            woodParts.push({ geo: backPost, matrix: m.clone() });

            const postCap = toNonIndexedOwned(new THREE.CylinderGeometry(0.09, 0.09, 0.04, 6));
            m.makeTranslation(side * 1.42, 1.28, -0.2);
            brassParts.push({ geo: postCap, matrix: m.clone() });

            const bracket = toNonIndexedOwned(new THREE.BoxGeometry(0.24, 0.14, 0.24));
            m.makeTranslation(side * 1.42, 0.72, 1.64);
            brassParts.push({ geo: bracket, matrix: m.clone() });
        }

        // Rear horizontal rail connecting back posts
        const backRail = paintStrataGradient(
            new THREE.CylinderGeometry(0.045, 0.045, 2.84, 6),
            WOOD_MID,
            WOOD_HIGH,
            WOOD_HIGH,
        );
        e.set(0, 0, Math.PI / 2);
        q.setFromEuler(e);
        p.set(0, 1.18, -0.2);
        m.compose(p, q, s);
        woodParts.push({ geo: backRail, matrix: m.clone() });
    } else if (variant === 'CornerBalcony') {
        // Curved wrap-around sandstone overhang for rounded dune ridges
        primaryDeckY = 0.68;
        // Full walkable disc covering the entire topFan (+0.08m forgiveness) + rear anchor transition
        surfaces.push({
            kind: 'circle',
            cx: 0,
            cz: 0.28,
            radiusSq: 1.94 * 1.94,
            y: 0.68,
        });
        surfaces.push({
            kind: 'circle',
            cx: 0,
            cz: -0.35,
            radiusSq: 1.48 * 1.48,
            y: 0.65,
        });

        // Deep rear core drum anchored into curved ridge
        const coreAnchor = paintStrataGradient(
            new THREE.CylinderGeometry(1.45, 1.25, 1.45, 8),
            LOW_HEX,
            MID_HEX,
            HIGH_HEX,
        );
        m.makeTranslation(0, -0.08, -0.35);
        stoneParts.push({ geo: coreAnchor, matrix: m.clone() });

        // Top rounded 10-sided overhanging sandstone deck (top strictly at y = 0.68)
        const topFan = paintStrataGradient(
            new THREE.CylinderGeometry(1.86, 1.72, 0.34, 10),
            MID_HEX,
            HIGH_HEX,
            TOP_HEX,
        );
        m.makeTranslation(0, 0.51, 0.28);
        stoneParts.push({ geo: topFan, matrix: m.clone() });

        // Stepped narrower under-strata tier
        const midFan = paintStrataGradient(
            new THREE.CylinderGeometry(1.58, 1.24, 0.38, 10),
            LOW_HEX,
            MID_HEX,
            HIGH_HEX,
        );
        m.makeTranslation(0, 0.16, 0.18);
        stoneParts.push({ geo: midFan, matrix: m.clone() });

        // Tapered rocky keel underneath (r169-safe non-zero bottom radius)
        const keel = paintStrataGradient(
            new THREE.CylinderGeometry(1.12, 0.32, 0.62, 8),
            LOW_HEX,
            LOW_HEX,
            MID_HEX,
        );
        m.makeTranslation(0, -0.32, 0.04);
        stoneParts.push({ geo: keel, matrix: m.clone() });

        // Curved brass arc inlay tracing the outer jump edge
        const arc = toNonIndexedOwned(
            new THREE.TorusGeometry(1.62, 0.032, 6, 20, Math.PI * 0.92),
        );
        arc.rotateX(Math.PI / 2);
        arc.rotateY(Math.PI * 0.04);
        m.makeTranslation(0, 0.69, 0.28);
        brassParts.push({ geo: arc, matrix: m.clone() });
    } else {
        // CantileverSpan: broad 3.8m wide sandstone-and-brass landing runway
        primaryDeckY = 0.74;
        surfaces.push({ kind: 'rect', cx: 0, cz: 0.34, halfW: 1.98, halfD: 1.1, y: 0.74 });

        // Twin massive rear sandstone anchor buttresses
        for (const side of [-1, 1] as const) {
            const buttress = paintStrataGradient(
                new THREE.BoxGeometry(0.92, 1.56, 1.55),
                LOW_HEX,
                MID_HEX,
                HIGH_HEX,
            );
            m.makeTranslation(side * 1.38, 0.02, -0.45);
            stoneParts.push({ geo: buttress, matrix: m.clone() });

            // Angled corbel bracket reaching under the span
            const bracket = paintStrataGradient(
                new THREE.BoxGeometry(0.56, 0.65, 1.48),
                LOW_HEX,
                MID_HEX,
                HIGH_HEX,
            );
            e.set(0.34, 0, 0);
            q.setFromEuler(e);
            p.set(side * 1.38, -0.02, 0.24);
            m.compose(p, q, s);
            stoneParts.push({ geo: bracket, matrix: m.clone() });
        }

        // Wide bridge-ledge slab (3.8m wide x 1.68m deep, top strictly at y = 0.74)
        const spanSlab = paintStrataGradient(
            new THREE.BoxGeometry(3.8, 0.32, 1.68),
            MID_HEX,
            HIGH_HEX,
            TOP_HEX,
        );
        m.makeTranslation(0, 0.58, 0.52);
        stoneParts.push({ geo: spanSlab, matrix: m.clone() });

        // Beveled front lip underside beam
        const underBeam = paintStrataGradient(
            new THREE.BoxGeometry(3.48, 0.22, 1.18),
            LOW_HEX,
            MID_HEX,
            HIGH_HEX,
        );
        m.makeTranslation(0, 0.32, 0.42);
        stoneParts.push({ geo: underBeam, matrix: m.clone() });

        // Brass trim rails along front edge & twin corner finials
        const frontTrim = toNonIndexedOwned(new THREE.BoxGeometry(3.64, 0.04, 0.07));
        m.makeTranslation(0, 0.745, 1.3);
        brassParts.push({ geo: frontTrim, matrix: m.clone() });

        for (const side of [-1, 1] as const) {
            const finialBase = toNonIndexedOwned(new THREE.CylinderGeometry(0.11, 0.14, 0.14, 6));
            m.makeTranslation(side * 1.76, 0.81, 1.24);
            brassParts.push({ geo: finialBase, matrix: m.clone() });

            // Hanging desert-teal cloth pennant beneath each end
            const pennant = toNonIndexedOwned(new THREE.BoxGeometry(0.32, 0.58, 0.04));
            e.set(0.08, 0, 0);
            q.setFromEuler(e);
            p.set(side * 1.38, 0.28, 1.36);
            m.compose(p, q, s);
            accentParts.push({ geo: pennant, matrix: m.clone() });
        }
    }

    // --- Assemble merged meshes per material ---
    if (stoneParts.length > 0) {
        const stoneGeo = mergeGeometryParts(stoneParts);
        const stoneMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.88,
            metalness: 0.04,
        });
        applyFogLightClearing(stoneMat, 0.42);
        const stoneMesh = new THREE.Mesh(stoneGeo, stoneMat);
        stoneMesh.castShadow = true;
        stoneMesh.receiveShadow = true;
        group.add(stoneMesh);
        geos.push(stoneGeo);
        mats.push(stoneMat);
    }

    if (woodParts.length > 0) {
        const woodGeo = mergeGeometryParts(woodParts);
        const woodMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.84,
            metalness: 0.03,
        });
        applyFogLightClearing(woodMat, 0.42);
        const woodMesh = new THREE.Mesh(woodGeo, woodMat);
        woodMesh.castShadow = true;
        woodMesh.receiveShadow = true;
        group.add(woodMesh);
        geos.push(woodGeo);
        mats.push(woodMat);
    }

    if (brassParts.length > 0) {
        const brassGeo = mergeGeometryParts(brassParts);
        const brassMat = new THREE.MeshStandardMaterial({
            color: 0xdcc084,
            roughness: 0.34,
            metalness: 0.68,
        });
        applyFogLightClearing(brassMat, 0.48);
        const brassMesh = new THREE.Mesh(brassGeo, brassMat);
        brassMesh.castShadow = true;
        brassMesh.receiveShadow = true;
        group.add(brassMesh);
        geos.push(brassGeo);
        mats.push(brassMat);
    }

    if (accentParts.length > 0) {
        const accentGeo = mergeGeometryParts(accentParts);
        const accentMat = new THREE.MeshStandardMaterial({
            color: 0x6ba6a8,
            emissive: 0x224b50,
            emissiveIntensity: 0.25,
            roughness: 0.78,
            metalness: 0.05,
        });
        applyFogLightClearing(accentMat, 0.5);
        const accentMesh = new THREE.Mesh(accentGeo, accentMat);
        accentMesh.castShadow = true;
        group.add(accentMesh);
        geos.push(accentGeo);
        mats.push(accentMat);
    }

    return {
        group,
        deckY: primaryDeckY,
        getClimbSurfaceHeight(worldX: number, worldZ: number): number | null {
            const scale = group.scale.x || 1;
            const dx = (worldX - group.position.x) / scale;
            const dz = (worldZ - group.position.z) / scale;

            const rotY = group.rotation.y;
            const cosR = Math.cos(rotY);
            const sinR = Math.sin(rotY);
            const localX = dx * cosR - dz * sinR;
            const localZ = dx * sinR + dz * cosR;

            let bestY: number | null = null;
            for (let i = 0; i < surfaces.length; i++) {
                const sf = surfaces[i]!;
                let hit = false;
                if (sf.kind === 'rect') {
                    hit =
                        Math.abs(localX - sf.cx) <= sf.halfW &&
                        Math.abs(localZ - sf.cz) <= sf.halfD;
                } else {
                    const rx = localX - sf.cx;
                    const rz = localZ - sf.cz;
                    hit = rx * rx + rz * rz <= sf.radiusSq;
                }

                if (hit) {
                    const worldY = group.position.y + sf.y * scale;
                    if (bestY === null || worldY > bestY) {
                        bestY = worldY;
                    }
                }
            }
            return bestY;
        },
        dispose(): void {
            for (const g of geos) g.dispose();
            for (const mt of mats) mt.dispose();
        },
    };
}