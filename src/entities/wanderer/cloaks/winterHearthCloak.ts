import * as THREE from 'three';

export interface CloakExtrasBuildResult {
    readonly group: THREE.Group;
    dispose(): void;
}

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
    matrix?: THREE.Matrix4
): THREE.BufferGeometry {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    raw.dispose();
    if (matrix) g.applyMatrix4(matrix);
    g.computeVertexNormals();

    const pos = g.getAttribute('position');
    const col = new Float32Array(pos.count * 3);
    const c = new THREE.Color(colorHex);
    for (let i = 0; i < pos.count; i++) {
        col[i * 3] = c.r;
        col[i * 3 + 1] = c.g;
        col[i * 3 + 2] = c.b;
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
    sz = 1
): THREE.Matrix4 {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
    return new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        q,
        new THREE.Vector3(sx, sy, sz)
    );
}

function drawSnowflake(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number
): void {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = 'rgba(235, 204, 128, 0.78)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const dx = Math.cos(a) * radius;
        const dy = Math.sin(a) * radius;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(dx, dy);
        ctx.stroke();

        // Small side barbs
        const bx = dx * 0.62;
        const by = dy * 0.62;
        const barb = radius * 0.34;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(a + 0.65) * barb, by + Math.sin(a + 0.65) * barb);
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(a - 0.65) * barb, by + Math.sin(a - 0.65) * barb);
        ctx.stroke();
    }
    ctx.restore();
}

export function buildWinterHearthCloakTexture(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    if (ctx) {
        // Cozy cranberry-red wool vertical gradient
        const grad = ctx.createLinearGradient(0, 0, 0, size);
        grad.addColorStop(0, '#b83a3a');
        grad.addColorStop(0.55, '#a32f33');
        grad.addColorStop(1, '#8c262b');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, size, size);

        // Subtle woven wool crosshatch grain
        ctx.fillStyle = 'rgba(255, 238, 224, 0.045)';
        for (let y = 0; y < size; y += 4) {
            ctx.fillRect(0, y, size, 1);
        }
        ctx.fillStyle = 'rgba(42, 10, 14, 0.06)';
        for (let x = 0; x < size; x += 4) {
            ctx.fillRect(x, 0, 1, size);
        }

        // Embroidered golden snowflakes & tiny stars across mid-body
        const motifs: ReadonlyArray<readonly [number, number, number]> = [
            [36, 78, 9],
            [102, 118, 10],
            [170, 82, 9],
            [224, 128, 10],
            [64, 166, 9],
            [144, 174, 10],
            [210, 176, 8],
        ];
        for (const [mx, my, mr] of motifs) {
            drawSnowflake(ctx, mx, my, mr);
        }
        ctx.fillStyle = 'rgba(244, 226, 176, 0.62)';
        for (let i = 0; i < 18; i++) {
            const sx = (i * 47 + 19) % size;
            const sy = 44 + ((i * 29) % 150);
            ctx.fillRect(sx, sy, 2, 2);
        }

        // Cream-white & gold geometric Nordic/winter band along lower border (y = 215..245)
        ctx.fillStyle = '#e6c36f';
        ctx.fillRect(0, 214, size, 3);
        ctx.fillRect(0, 243, size, 3);

        ctx.fillStyle = 'rgba(116, 28, 34, 0.65)';
        ctx.fillRect(0, 217, size, 26);

        // Cream diamond & chevron Nordic frieze
        ctx.strokeStyle = '#f4efe6';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let x = 0; x <= size; x += 16) {
            ctx.moveTo(x, 230);
            ctx.lineTo(x + 8, 221);
            ctx.lineTo(x + 16, 230);
            ctx.lineTo(x + 8, 239);
            ctx.closePath();
        }
        ctx.stroke();

        // Warm gold center dots inside each diamond
        ctx.fillStyle = '#e6c36f';
        for (let x = 8; x < size; x += 16) {
            ctx.beginPath();
            ctx.arc(x, 230, 2.2, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    return texture;
}

export function buildWinterHearthCloakExtras(): CloakExtrasBuildResult {
    const group = new THREE.Group();
    group.name = 'WinterHearthCloakExtras';

    const ownedGeometries: THREE.BufferGeometry[] = [];
    const ownedMaterials: THREE.Material[] = [];

    // 1. Plush White Fur Collar + Scalloped Hem Trim (Merged Draw Call 1)
    const furParts: THREE.BufferGeometry[] = [];

    // Collar puffs (14 overlapping spheres hugging r ~ 0.205 at y ~ -0.015)
    const collarCount = 14;
    for (let i = 0; i < collarCount; i++) {
        const angle = (i / collarCount) * Math.PI * 2;
        const r = 0.204 + (i % 2 === 0 ? 0.006 : -0.004);
        const cx = Math.sin(angle) * r;
        const cz = Math.cos(angle) * r - 0.012;
        const cy = -0.016 + (i % 2 === 0 ? 0.005 : -0.004);
        const puffScale = 1.0 + (i % 3 === 0 ? 0.08 : 0);
        furParts.push(
            bakeSolidPart(
                new THREE.SphereGeometry(0.056, 8, 7),
                i % 2 === 0 ? 0xf5f0e6 : 0xebe3d5,
                makeTransform(cx, cy, cz, 0, angle, 0, puffScale * 1.12, puffScale * 0.88, puffScale)
            )
        );
    }

    // Scalloped hem trim hugging outer lower cape arc (y ~ -0.68, r ~ 0.378, rear arc rotated y = Math.PI)
    const hemCount = 17;
    const arcMin = -Math.PI * 0.58;
    const arcMax = Math.PI * 0.58;
    for (let i = 0; i < hemCount; i++) {
        const t = i / (hemCount - 1);
        const a = arcMin + t * (arcMax - arcMin);
        // Rotated y = Math.PI around cape center (0, -0.35, -0.025)
        const hx = -Math.sin(a) * 0.378;
        const hz = -0.025 - Math.cos(a) * 0.378;
        const hy = -0.682 + (i % 2 === 0 ? 0.006 : -0.006);
        const endTaper = 0.82 + 0.18 * Math.sin(t * Math.PI);

        furParts.push(
            bakeSolidPart(
                new THREE.SphereGeometry(0.048, 8, 6),
                i % 2 === 0 ? 0xf5f0e6 : 0xeee7da,
                makeTransform(hx, hy, hz, 0, -a, 0, 1.15 * endTaper, 0.82 * endTaper, 0.95 * endTaper)
            )
        );
    }

    const furGeo = mergeNonIndexedParts(furParts);
    for (const p of furParts) p.dispose();
    const furMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.94,
        metalness: 0.0,
    });
    const furMesh = new THREE.Mesh(furGeo, furMat);
    furMesh.castShadow = true;
    furMesh.receiveShadow = true;
    group.add(furMesh);
    ownedGeometries.push(furGeo);
    ownedMaterials.push(furMat);

    // 2. Front Holly Leaves & Crimson Berries at (0, -0.02, +0.208) (Merged Draw Call 2)
    const hollyParts: THREE.BufferGeometry[] = [
        // Left & right sculpted dark-pine holly leaves
        bakeSolidPart(
            new THREE.OctahedronGeometry(0.036, 0),
            0x2f5a46,
            makeTransform(-0.034, -0.018, 0.214, 0.18, -0.25, 0.52, 1.45, 0.72, 0.32)
        ),
        bakeSolidPart(
            new THREE.OctahedronGeometry(0.036, 0),
            0x396952,
            makeTransform(0.034, -0.018, 0.214, 0.18, 0.25, -0.52, 1.45, 0.72, 0.32)
        ),
        // Three crimson holly berries clustered at clasp center
        bakeSolidPart(
            new THREE.SphereGeometry(0.0145, 7, 6),
            0xc43131,
            makeTransform(-0.012, -0.008, 0.224)
        ),
        bakeSolidPart(
            new THREE.SphereGeometry(0.0145, 7, 6),
            0xc93b3b,
            makeTransform(0.012, -0.008, 0.224)
        ),
        bakeSolidPart(
            new THREE.SphereGeometry(0.015, 7, 6),
            0xb82b2b,
            makeTransform(0, 0.004, 0.227)
        ),
    ];

    const hollyGeo = mergeNonIndexedParts(hollyParts);
    for (const p of hollyParts) p.dispose();
    const hollyMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.55,
        metalness: 0.05,
    });
    const hollyMesh = new THREE.Mesh(hollyGeo, hollyMat);
    hollyMesh.castShadow = true;
    group.add(hollyMesh);
    ownedGeometries.push(hollyGeo);
    ownedMaterials.push(hollyMat);

    // 3. Miniature Brushed-Gold Jingle Bell Clasp (Draw Call 3)
    const bellParts: THREE.BufferGeometry[] = [
        bakeSolidPart(
            new THREE.SphereGeometry(0.024, 10, 8),
            0xe6c36f,
            makeTransform(0, -0.036, 0.226)
        ),
        bakeSolidPart(
            new THREE.TorusGeometry(0.01, 0.0035, 5, 10),
            0xd9b35b,
            makeTransform(0, -0.014, 0.223)
        ),
        bakeSolidPart(
            new THREE.BoxGeometry(0.032, 0.005, 0.032),
            0x9e7d34,
            makeTransform(0, -0.044, 0.228)
        ),
    ];

    const bellGeo = mergeNonIndexedParts(bellParts);
    for (const p of bellParts) p.dispose();
    const bellMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.32,
        metalness: 0.65,
    });
    const bellMesh = new THREE.Mesh(bellGeo, bellMat);
    bellMesh.castShadow = true;
    group.add(bellMesh);
    ownedGeometries.push(bellGeo);
    ownedMaterials.push(bellMat);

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