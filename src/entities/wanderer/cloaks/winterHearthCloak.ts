import * as THREE from 'three';
import type { CloakExtrasBuildResult } from './CloakStyle';

function mergeNonIndexedParts(parts: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
    let totalVerts = 0;
    for (const part of parts) {
        totalVerts += part.getAttribute('position').count;
    }

    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    const colors = new Float32Array(totalVerts * 3);
    let offset = 0;

    for (const part of parts) {
        const pos = part.getAttribute('position');
        let norm = part.getAttribute('normal');
        if (!norm) {
            part.computeVertexNormals();
            norm = part.getAttribute('normal');
        }
        const col = part.getAttribute('color');
        for (let i = 0; i < pos.count; i++) {
            const dst = (offset + i) * 3;
            positions[dst] = pos.getX(i);
            positions[dst + 1] = pos.getY(i);
            positions[dst + 2] = pos.getZ(i);
            normals[dst] = norm.getX(i);
            normals[dst + 1] = norm.getY(i);
            normals[dst + 2] = norm.getZ(i);
            if (col) {
                colors[dst] = col.getX(i);
                colors[dst + 1] = col.getY(i);
                colors[dst + 2] = col.getZ(i);
            } else {
                colors[dst] = 1;
                colors[dst + 1] = 1;
                colors[dst + 2] = 1;
            }
        }
        offset += pos.count;
    }

    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return merged;
}

function bakeSolidPart(
    raw: THREE.BufferGeometry,
    colorHex: number,
    matrix?: THREE.Matrix4,
    topTintHex?: number,
): THREE.BufferGeometry {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    raw.dispose();
    if (matrix) g.applyMatrix4(matrix);
    g.computeVertexNormals();

    const pos = g.getAttribute('position');
    const col = new Float32Array(pos.count * 3);
    const cBase = new THREE.Color(colorHex);
    const cTop = topTintHex !== undefined ? new THREE.Color(topTintHex) : cBase;
    const cTmp = new THREE.Color();

    let minY = Infinity;
    let maxY = -Infinity;
    if (topTintHex !== undefined) {
        for (let i = 0; i < pos.count; i++) {
            const y = pos.getY(i);
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
        }
    }
    const span = Math.max(0.001, maxY - minY);

    for (let i = 0; i < pos.count; i++) {
        if (topTintHex !== undefined) {
            const t = Math.max(0, Math.min(1, (pos.getY(i) - minY) / span));
            cTmp.copy(cBase).lerp(cTop, t * 0.7);
        } else {
            cTmp.copy(cBase);
        }
        col[i * 3] = cTmp.r;
        col[i * 3 + 1] = cTmp.g;
        col[i * 3 + 2] = cTmp.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
}

function makeTransform(
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    sx = 1,
    sy = 1,
    sz = 1,
): THREE.Matrix4 {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
    return new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        q,
        new THREE.Vector3(sx, sy, sz),
    );
}

function drawSelbuStar(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    color: string,
): void {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1.8;

    // 8-point Nordic Selbu winter star
    for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const len = i % 2 === 0 ? r : r * 0.72;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
        ctx.stroke();

        // Tiny diamond petals on cardinal tips
        if (i % 2 === 0) {
            const tx = Math.cos(a) * (len * 0.72);
            const ty = Math.sin(a) * (len * 0.72);
            const px = -Math.sin(a) * (r * 0.18);
            const py = Math.cos(a) * (r * 0.18);
            ctx.beginPath();
            ctx.moveTo(tx + px, ty + py);
            ctx.lineTo(Math.cos(a) * (len + 2.5), Math.sin(a) * (len + 2.5));
            ctx.lineTo(tx - px, ty - py);
            ctx.closePath();
            ctx.fill();
        }
    }
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

/**
 * Rich heirloom Nordic Winter Solstice tapestry texture (512x512):
 * Deep mulberry-crimson wool fading into dark pine-burgundy, woven herringbone grain,
 * Selbu winter stars, evergreen pine frieze, and antique gold brocade border piping.
 */
export function buildWinterHearthCloakTexture(): THREE.CanvasTexture {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    if (ctx) {
        // 1. Deep mulberry-crimson -> burgundy-pine gradient (cozy heirloom wool, not bright Santa red)
        const grad = ctx.createLinearGradient(0, 0, 0, size);
        grad.addColorStop(0.0, '#9e3038');
        grad.addColorStop(0.42, '#822430');
        grad.addColorStop(0.78, '#5a1b28');
        grad.addColorStop(1.0, '#361622');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, size, size);

        // 2. Subtle herringbone wool weave grain
        ctx.strokeStyle = 'rgba(255, 240, 220, 0.045)';
        ctx.lineWidth = 1.2;
        for (let y = 0; y < size; y += 10) {
            ctx.beginPath();
            for (let x = 0; x < size; x += 12) {
                ctx.moveTo(x, y);
                ctx.lineTo(x + 6, y + 5);
                ctx.lineTo(x + 12, y);
            }
            ctx.stroke();
        }

        // 3. Delicate embroidered golden Selbu stars & constellation dots across the cloak body
        const starSpots: ReadonlyArray<readonly [number, number, number]> = [
            [72, 148, 17],
            [188, 198, 20],
            [324, 152, 18],
            [436, 204, 19],
            [128, 294, 18],
            [262, 266, 22],
            [396, 300, 17],
        ];
        for (const [sx, sy, sr] of starSpots) {
            drawSelbuStar(ctx, sx, sy, sr, 'rgba(238, 206, 134, 0.76)');
        }

        // Tiny stitched frost-gold sparks
        for (let i = 0; i < 36; i++) {
            const px = (i * 73 + 29) % size;
            const py = 78 + ((i * 53) % 270);
            ctx.fillStyle = i % 3 === 0 ? 'rgba(205, 240, 255, 0.65)' : 'rgba(246, 224, 168, 0.62)';
            ctx.beginPath();
            ctx.arc(px, py, i % 4 === 0 ? 2.4 : 1.6, 0, Math.PI * 2);
            ctx.fill();
        }

        // 4. Lower Nordic Fair-Isle Tapestry Band (y = 374..486)
        // Deep forest-spruce jacquard band framed by antique gold trim
        ctx.fillStyle = '#1e3d32';
        ctx.fillRect(0, 382, size, 94);

        // Double gold brocade rules top & bottom of tapestry band
        ctx.fillStyle = '#e6c36f';
        ctx.fillRect(0, 376, size, 5);
        ctx.fillRect(0, 476, size, 6);
        ctx.fillStyle = '#f4ece0';
        ctx.fillRect(0, 385, size, 2.5);
        ctx.fillRect(0, 470, size, 2.5);

        // Alternating cream-ivory Selbu stars & stylized evergreen pines inside the band
        for (let x = 32; x < size; x += 64) {
            drawSelbuStar(ctx, x, 428, 18, '#f3ebd8');
            // Stylized miniature pine motif between stars
            const px = x + 32;
            ctx.fillStyle = '#3b6e56';
            ctx.beginPath();
            ctx.moveTo(px, 398);
            ctx.lineTo(px - 14, 422);
            ctx.lineTo(px + 14, 422);
            ctx.closePath();
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(px, 412);
            ctx.lineTo(px - 18, 444);
            ctx.lineTo(px + 18, 444);
            ctx.closePath();
            ctx.fill();
            // Gold trunk & star tip
            ctx.fillStyle = '#e6c36f';
            ctx.fillRect(px - 2.5, 444, 5, 11);
            ctx.beginPath();
            ctx.arc(px, 396, 2.8, 0, Math.PI * 2);
            ctx.fill();
        }

        // Scalloped cream-gold diamond border along the very bottom hem
        ctx.strokeStyle = 'rgba(244, 236, 220, 0.78)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        for (let x = 0; x <= size; x += 24) {
            ctx.moveTo(x, 494);
            ctx.lineTo(x + 12, 484);
            ctx.lineTo(x + 24, 494);
            ctx.lineTo(x + 12, 504);
            ctx.closePath();
        }
        ctx.stroke();

        // 5. Gold brocade vertical edge piping along left & right cloak openings
        ctx.fillStyle = '#e6c36f';
        ctx.fillRect(0, 0, 12, size);
        ctx.fillRect(size - 12, 0, 12, size);
        ctx.fillStyle = '#f4ece0';
        ctx.fillRect(14, 0, 3, size);
        ctx.fillRect(size - 17, 0, 3, size);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
    return texture;
}

/**
 * Builds a custom sculpted resting down-hood draped cleanly OUTSIDE the Wanderer's back cloak pleats.
 * Base cloak back surface slopes from z ~ -0.304 (y = 0) to z ~ -0.364 (y = -0.30),
 * so the hood follows an outward slope to z ~ -0.39..-0.43 with zero clipping or z-fighting.
 */
function buildRestingHoodGeometry(): THREE.BufferGeometry {
    const uSegs = 22; // around hood arch (left shoulder -> back spine -> right shoulder)
    const vSegs = 14; // from neck cowl rim (v=0) down to pointed hood tail (v=1)
    const rowStride = uSegs + 1;
    const vertCount = (vSegs + 1) * rowStride;

    const positions = new Float32Array(vertCount * 3);
    const colors = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices: number[] = [];

    const cMulberry = new THREE.Color(0x8d2934);
    const cDeepBurgundy = new THREE.Color(0x5c1a25);
    const cFleece = new THREE.Color(0xf4ece0);
    const cTmp = new THREE.Color();

    for (let iv = 0; iv <= vSegs; iv++) {
        const v = iv / vSegs;
        // Seat the hood's upper opening directly into the cloak collar/shoulders, draping smoothly down the back
        const archWidth = 0.214 * (1 - Math.pow(v, 1.3)) + 0.018;
        const dropY = -0.016 - v * 0.268;
        const cloakClearZ = -0.205 - v * 0.175;
        const pillowOut = Math.sin(v * Math.PI) * 0.062;

        for (let iu = 0; iu <= uSegs; iu++) {
            const u = iu / uSegs;
            const a = (u - 0.5) * Math.PI; // -PI/2 .. +PI/2
            const sinA = Math.sin(a);
            const cosA = Math.cos(a); // 1 at back center spine, 0 at left/right shoulder edges

            const x = sinA * archWidth;
            // Shoulder edges tuck seamlessly into the upper cloak collar; spine drapes cleanly out back
            const edgeForward = (1 - cosA) * (1 - v * 0.65) * 0.155;
            const z = cloakClearZ - cosA * (0.042 + pillowOut) + edgeForward;
            const y = dropY + cosA * Math.sin(v * Math.PI) * 0.032;

            const idx = iv * rowStride + iu;
            positions[idx * 3] = x;
            positions[idx * 3 + 1] = y;
            positions[idx * 3 + 2] = z;
            uvs[idx * 2] = u;
            uvs[idx * 2 + 1] = v;

            // Subtle vertical shading with soft cream-fleece tint at the very top folded rim
            cTmp.copy(cMulberry).lerp(cDeepBurgundy, v * 0.65);
            if (v < 0.14) {
                cTmp.lerp(cFleece, (1 - v / 0.14) * 0.55);
            }
            colors[idx * 3] = cTmp.r;
            colors[idx * 3 + 1] = cTmp.g;
            colors[idx * 3 + 2] = cTmp.b;
        }
    }

    for (let iv = 0; iv < vSegs; iv++) {
        for (let iu = 0; iu < uSegs; iu++) {
            const a = iv * rowStride + iu;
            const b = (iv + 1) * rowStride + iu;
            const c = (iv + 1) * rowStride + (iu + 1);
            const d = iv * rowStride + (iu + 1);
            indices.push(a, b, d, b, c, d);
        }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
}

/**
 * Builds a single sculpted pointed shawl lapel draping over the front shoulder (side: -1 | 1).
 */
function buildPointedLapelGeometry(side: -1 | 1): THREE.BufferGeometry {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.quadraticCurveTo(0.065 * side, -0.025, 0.085 * side, -0.115);
    shape.quadraticCurveTo(0.055 * side, -0.195, 0.018 * side, -0.235);
    shape.quadraticCurveTo(-0.018 * side, -0.155, -0.012 * side, -0.04);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.018,
        bevelEnabled: true,
        bevelThickness: 0.006,
        bevelSize: 0.005,
        bevelSegments: 2,
    });
    // Gently curve the lapel to hug the Wanderer's chest & shoulder contour
    const pos = geo.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const curveZ = -Math.abs(x) * 0.42 - Math.max(0, -y) * 0.14;
        pos.setZ(i, z + curveZ);
    }
    geo.computeVertexNormals();
    return geo;
}

/**
 * Completely original 3D Winter Solstice Hooded Cloak extras (mounted on cloakPivot):
 * - Sculpted resting down-hood draped across the upper back with ivory fleece lining & gold tip tassel
 * - Asymmetric deep-pine velvet pointed shawl lapels over the front shoulders
 * - Ornate brushed-brass shoulder medallions joined by a draped catenary gold chest chain
 *   and a glowing frost-crystal star pendant
 */
export function buildWinterHearthCloakExtras(
    options?: { readonly compactHood?: boolean },
): CloakExtrasBuildResult {
    const compactHood = Boolean(options?.compactHood);
    const group = new THREE.Group();
    group.name = 'WinterHearthCloakExtras';

    const ownedGeometries: THREE.BufferGeometry[] = [];
    const ownedMaterials: THREE.Material[] = [];

    const fleeceMat = new THREE.MeshStandardMaterial({
        color: 0xf4ece0,
        roughness: 0.94,
        metalness: 0.0,
    });
    ownedMaterials.push(fleeceMat);

    if (compactHood) {
        // Sleek, flat ivory-fleece shawl collar hugging the neck so long hairstyles drape cleanly over the back
        const collarGeo = new THREE.TorusGeometry(0.215, 0.02, 8, 24);
        const collar = new THREE.Mesh(collarGeo, fleeceMat);
        collar.rotation.x = Math.PI / 2;
        collar.position.set(0, 0.015, 0);
        collar.scale.set(1.0, 1.0, 0.85);
        collar.castShadow = true;
        collar.receiveShadow = true;
        group.add(collar);
        ownedGeometries.push(collarGeo);
    } else {
        // 1. Draped Resting Winter Hood cleanly outside back cloak pleats (single mesh, zero z-fighting)
        const hoodOuterGeo = buildRestingHoodGeometry();
        const hoodOuterMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.86,
            metalness: 0.03,
            side: THREE.DoubleSide,
        });
        const hoodOuter = new THREE.Mesh(hoodOuterGeo, hoodOuterMat);
        hoodOuter.castShadow = true;
        hoodOuter.receiveShadow = true;
        group.add(hoodOuter);
        ownedGeometries.push(hoodOuterGeo);
        ownedMaterials.push(hoodOuterMat);

        // Folded ivory fleece trim hugging the hood's upper opening rim (matches v = 0 curve exactly)
        const hoodRimPts: THREE.Vector3[] = [];
        for (let i = 0; i <= 16; i++) {
            const t = i / 16;
            const a = (t - 0.5) * Math.PI;
            const cosA = Math.cos(a);
            const edgeForward = (1 - cosA) * 0.155;
            hoodRimPts.push(
                new THREE.Vector3(
                    Math.sin(a) * 0.218,
                    -0.012 + cosA * 0.008,
                    -0.205 - cosA * 0.044 + edgeForward,
                ),
            );
        }
        const hoodRimGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hoodRimPts), 24, 0.022, 8, false);
        const hoodRim = new THREE.Mesh(hoodRimGeo, fleeceMat);
        hoodRim.castShadow = true;
        group.add(hoodRim);
        ownedGeometries.push(hoodRimGeo);
    }

    // 2. Sculpted Deep-Pine Velvet Pointed Shawl Lapels framing the front chest
    const velvetMat = new THREE.MeshStandardMaterial({
        color: 0x204436,
        roughness: 0.84,
        metalness: 0.04,
    });
    ownedMaterials.push(velvetMat);

    for (const side of [-1, 1] as const) {
        const lapelGeo = buildPointedLapelGeometry(side);
        const lapel = new THREE.Mesh(lapelGeo, velvetMat);
        lapel.position.set(side * 0.125, -0.018, 0.195);
        lapel.rotation.set(0.08, side * 0.42, side * 0.06);
        lapel.castShadow = true;
        group.add(lapel);
        ownedGeometries.push(lapelGeo);
    }

    // 3. Brushed-Brass Shoulder Medallions + Draped Catenary Gold Chest Chain
    const brassParts: THREE.BufferGeometry[] = [
        // Left & right octagonal brass cloak brooches
        bakeSolidPart(
            new THREE.CylinderGeometry(0.024, 0.026, 0.012, 8),
            0xe6c36f,
            makeTransform(-0.118, -0.028, 0.204, Math.PI / 2 - 0.1, -0.38, 0),
        ),
        bakeSolidPart(
            new THREE.CylinderGeometry(0.024, 0.026, 0.012, 8),
            0xe6c36f,
            makeTransform(0.118, -0.028, 0.204, Math.PI / 2 - 0.1, 0.38, 0),
        ),
    ];

    if (!compactHood) {
        // Tiny gold tassel finial at the tip of the resting back hood
        brassParts.push(
            bakeSolidPart(
                new THREE.CylinderGeometry(0.008, 0.018, 0.055, 8),
                0xe6c36f,
                makeTransform(0, -0.305, -0.405, 0.28, 0, 0),
            ),
        );
    }

    // Gracefully sagging catenary gold chain connecting left & right shoulder medallions
    const chainCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.112, -0.032, 0.208),
        new THREE.Vector3(-0.055, -0.062, 0.224),
        new THREE.Vector3(0.0, -0.074, 0.228),
        new THREE.Vector3(0.055, -0.062, 0.224),
        new THREE.Vector3(0.112, -0.032, 0.208),
    ]);
    brassParts.push(
        bakeSolidPart(new THREE.TubeGeometry(chainCurve, 18, 0.0065, 6, false), 0xe6c36f),
    );

    const brassGeo = mergeNonIndexedParts(brassParts);
    for (const p of brassParts) p.dispose();
    const brassMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.32,
        metalness: 0.68,
    });
    const brassMesh = new THREE.Mesh(brassGeo, brassMat);
    brassMesh.castShadow = true;
    group.add(brassMesh);
    ownedGeometries.push(brassGeo);
    ownedMaterials.push(brassMat);

    // 4. Luminous Frost-Crystal Star Pendant hanging from the center of the chest chain
    const crystalMat = new THREE.MeshStandardMaterial({
        color: 0xdcf6ff,
        emissive: 0x8ad8ff,
        emissiveIntensity: 0.95,
        roughness: 0.2,
        metalness: 0.15,
    });
    const pendantGeo = new THREE.OctahedronGeometry(0.019, 0);
    const pendant = new THREE.Mesh(pendantGeo, crystalMat);
    pendant.position.set(0, -0.095, 0.232);
    pendant.scale.set(0.85, 1.35, 0.65);
    group.add(pendant);
    ownedGeometries.push(pendantGeo);
    ownedMaterials.push(crystalMat);

    return {
        group,
        dispose(): void {
            for (const g of ownedGeometries) g.dispose();
            for (const m of ownedMaterials) m.dispose();
            ownedGeometries.length = 0;
            ownedMaterials.length = 0;
        },
    };
}
