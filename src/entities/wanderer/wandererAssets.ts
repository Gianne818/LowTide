import * as THREE from 'three';

export function buildWaterHaloTexture(): THREE.CanvasTexture {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const half = size / 2;

    ctx.clearRect(0, 0, size, size);

    const grad = ctx.createRadialGradient(half, half, half * 0.2, half, half, half);
    grad.addColorStop(0.0, 'rgba(244, 236, 206, 0.0)');
    grad.addColorStop(0.46, 'rgba(232, 244, 236, 0.14)');
    grad.addColorStop(0.64, 'rgba(250, 241, 204, 0.85)');
    grad.addColorStop(0.74, 'rgba(222, 244, 238, 0.48)');
    grad.addColorStop(0.92, 'rgba(216, 238, 234, 0.08)');
    grad.addColorStop(1.0, 'rgba(216, 238, 234, 0.0)');

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

export function buildCloakFabricTexture(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0.0, '#ffffff');
    grad.addColorStop(0.65, '#f2eef2');
    grad.addColorStop(1.0, '#d8d2d8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.fillStyle = 'rgba(60, 52, 68, 0.05)';
    for (let y = 0; y < size; y += 6) ctx.fillRect(0, y, size, 1.5);
    for (let x = 0; x < size; x += 8) ctx.fillRect(x, 0, 1.5, size);

    const stars: readonly (readonly [number, number, number])[] = [
        [28, 42, 2.2],
        [72, 24, 1.4],
        [118, 56, 2.5],
        [168, 34, 1.6],
        [218, 52, 2.1],
        [44, 102, 1.5],
        [96, 118, 2.3],
        [148, 94, 1.3],
        [198, 114, 2.4],
        [240, 88, 1.5],
        [22, 162, 2.0],
        [82, 178, 1.4],
        [136, 152, 2.2],
        [184, 176, 1.6],
        [226, 164, 2.0],
        [58, 208, 1.8],
        [162, 212, 1.5],
    ];

    for (const [sx, sy, sr] of stars) {
        const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr * 2.4);
        glow.addColorStop(0.0, 'rgba(255, 250, 232, 0.92)');
        glow.addColorStop(0.45, 'rgba(255, 244, 212, 0.42)');
        glow.addColorStop(1.0, 'rgba(255, 244, 212, 0.0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(sx, sy, sr * 2.4, 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.fillStyle = '#f2d99b';
    ctx.fillRect(0, size - 16, size, 6);
    ctx.fillStyle = 'rgba(255, 248, 224, 0.72)';
    ctx.fillRect(0, size - 22, size, 2.5);

    ctx.fillStyle = '#f2d99b';
    ctx.fillRect(0, 0, 7, size);
    ctx.fillRect(size - 7, 0, 7, size);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}

/**
 * Custom woven-reed & canal-wave tapestry texture for the Sunken Valley
 * Reed-Weave Rain Cloak: woven reed grain, scalloped canal-wave hem embroidery,
 * cedar-gold border piping, and subtle glowing lantern-firefly motes.
 */
export function buildValleyWeaveCloakTexture(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    // Rich vertical gradient from sunlit moss-pine down to deep canal teal
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0.0, '#d8e3d6');
    grad.addColorStop(0.45, '#b6cbbd');
    grad.addColorStop(0.82, '#8da89d');
    grad.addColorStop(1.0, '#6a837b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Basket-weave reed grain (alternating horizontal & vertical thatch ticks)
    for (let y = 0; y < size; y += 8) {
        ctx.fillStyle = 'rgba(38, 48, 42, 0.08)';
        ctx.fillRect(0, y, size, 2);
        const offset = (y / 8) % 2 === 0 ? 0 : 8;
        ctx.fillStyle = 'rgba(255, 244, 212, 0.08)';
        for (let x = offset; x < size; x += 16) {
            ctx.fillRect(x, y + 2, 7, 4);
        }
    }

    // Subtle seigaiha / canal-ripple embroidered arcs across the lower third
    ctx.strokeStyle = 'rgba(245, 224, 168, 0.52)';
    ctx.lineWidth = 1.8;
    const waveRows = [size - 62, size - 44, size - 28];
    for (let r = 0; r < waveRows.length; r++) {
        const wy = waveRows[r]!;
        const xShift = r % 2 === 0 ? 0 : 16;
        for (let x = -16 + xShift; x <= size + 16; x += 32) {
            ctx.beginPath();
            ctx.arc(x, wy, 14, Math.PI, Math.PI * 2);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(x, wy, 8, Math.PI, Math.PI * 2);
            ctx.stroke();
        }
    }

    // Warm lantern-amber firefly specks & pale wisp dots drifting across upper body
    const motes: readonly (readonly [number, number, number, string])[] = [
        [36, 46, 2.4, 'rgba(255, 222, 138, 0.92)'],
        [98, 34, 1.8, 'rgba(196, 246, 248, 0.82)'],
        [154, 58, 2.5, 'rgba(255, 222, 138, 0.92)'],
        [214, 42, 2.0, 'rgba(255, 222, 138, 0.85)'],
        [64, 108, 2.2, 'rgba(196, 246, 248, 0.82)'],
        [132, 96, 2.6, 'rgba(255, 222, 138, 0.94)'],
        [192, 118, 1.9, 'rgba(255, 222, 138, 0.88)'],
        [48, 152, 1.7, 'rgba(196, 246, 248, 0.78)'],
        [172, 158, 2.3, 'rgba(255, 222, 138, 0.9)'],
    ];
    for (const [mx, my, mr, col] of motes) {
        const glow = ctx.createRadialGradient(mx, my, 0, mx, my, mr * 2.8);
        glow.addColorStop(0.0, col);
        glow.addColorStop(0.5, 'rgba(255, 214, 132, 0.28)');
        glow.addColorStop(1.0, 'rgba(255, 214, 132, 0.0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(mx, my, mr * 2.8, 0, Math.PI * 2);
        ctx.fill();
    }

    // Woven cedar-gold & terracotta hem border piping
    ctx.fillStyle = '#c95b42';
    ctx.fillRect(0, size - 20, size, 5);
    ctx.fillStyle = '#f2d99b';
    ctx.fillRect(0, size - 13, size, 5);
    ctx.fillStyle = 'rgba(255, 248, 224, 0.72)';
    ctx.fillRect(0, size - 23, size, 2);

    // Side cedar-gold trim
    ctx.fillStyle = '#f2d99b';
    ctx.fillRect(0, 0, 7, size);
    ctx.fillRect(size - 7, 0, 7, size);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}

export function buildSpiritFaceTexture(): THREE.CanvasTexture {
    const w = 512;
    const h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#c5a584';
    ctx.fillRect(0, 0, w, h);

    const faceGlow = ctx.createRadialGradient(
        w * 0.5,
        h * 0.58,
        h * 0.05,
        w * 0.5,
        h * 0.56,
        h * 0.42,
    );
    faceGlow.addColorStop(0.0, '#f0d8b6');
    faceGlow.addColorStop(0.52, '#dcbda0');
    faceGlow.addColorStop(1.0, '#b99878');
    ctx.fillStyle = faceGlow;
    ctx.fillRect(0, 0, w, h);

    const cheekUOffset = 0.088;
    const cheekY = h * 0.588;

    for (const side of [-1, 1]) {
        const cx = w * (0.5 + side * cheekUOffset);

        ctx.save();
        ctx.translate(cx, cheekY);
        ctx.scale(1.45, 0.82);
        const blushGrad = ctx.createRadialGradient(0, 0, 1, 0, 0, 16);
        blushGrad.addColorStop(0.0, 'rgba(218, 122, 102, 0.58)');
        blushGrad.addColorStop(0.55, 'rgba(218, 122, 102, 0.24)');
        blushGrad.addColorStop(1.0, 'rgba(218, 122, 102, 0.0)');
        ctx.fillStyle = blushGrad;
        ctx.beginPath();
        ctx.arc(0, 0, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.strokeStyle = 'rgba(182, 92, 74, 0.42)';
        ctx.lineWidth = 2.0;
        ctx.lineCap = 'round';
        for (const ox of [-3.5, 3.5]) {
            ctx.beginPath();
            ctx.moveTo(cx + ox - 2, cheekY + 3.5);
            ctx.lineTo(cx + ox + 2.5, cheekY - 3.0);
            ctx.stroke();
        }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}

export function createPleatedCloakGeometry(
    topR: number,
    botR: number,
    height: number,
    thetaStart: number,
    thetaLength: number,
    pleatAmp: number,
): THREE.CylinderGeometry {
    const geo = new THREE.CylinderGeometry(topR, botR, height, 32, 10, true, thetaStart, thetaLength);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const dropT = Math.max(0, Math.min(1, (height * 0.5 - vy) / height));
        const ang = Math.atan2(vx, vz);
        const flute = 1.0 + pleatAmp * Math.sin(ang * 6.0) * dropT * dropT;
        const bell = 1.0 + 0.06 * Math.sin(dropT * Math.PI * 0.9);
        pos.setXYZ(i, vx * flute * bell, vy, vz * flute * bell);
    }
    geo.computeVertexNormals();
    return geo;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
}

/**
 * Cohesive sculpted two-block hair hood:
 * - Smooth, unbroken plush crown dome (no center split/cleft on top)
 * - Soft inverted-V center part opening in front so forehead & brows peek through
 * - Scalloped, eyebrow-skimming curtain bang hem with rounded tucked rim
 * - Wide airy two-block temple volume curving softly inward at the cheeks & nape
 */
export function createTwoBlockHairHoodGeometry(): THREE.BufferGeometry {
    const radialSegs = 56;
    const ringSegs = 28; // t = 0 at crown apex -> t = 1 at bottom hairline hem

    const positions: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];

    const crownWhite = new THREE.Color(0xfcfdff);
    const midSilver = new THREE.Color(0xeef3f9);
    const shadeCool = new THREE.Color(0xcbd7e4);
    const tmpColor = new THREE.Color();

    const crownApexY = 0.228;

    for (let ir = 0; ir <= ringSegs; ir++) {
        const t = ir / ringSegs; // 0 = top crown apex, 1 = bottom hair hem

        for (let ia = 0; ia <= radialSegs; ia++) {
            const u = ia / radialSegs;
            // azim = 0 at front (+Z), +/-PI/2 at sides (+/-X), +/-PI at back (-Z)
            const azim = (u - 0.5) * Math.PI * 2;
            const absAzim = Math.abs(azim);

            // 1. Bottom hairline elevation around the head
            // Center-part inverted-V at front (azim ≈ 0)
            const centerPartGap = Math.exp(-Math.pow(absAzim / 0.26, 2));
            // Brow-skimming curtain bangs across front forehead
            const frontMask = 1.0 - smoothstep(0.65, 1.25, absAzim);
            // Sideburn & back nape drape
            const backMask = smoothstep(1.35, 2.35, absAzim);

            // Soft rounded bang lock scallops along the front/side hem
            const bangScallop =
                frontMask *
                (1.0 - centerPartGap * 0.7) *
                (0.011 * Math.cos(azim * 8.0) + 0.006 * Math.sin(azim * 13.0));
            const backScallop =
                backMask * (0.007 * Math.cos(azim * 7.0) + 0.004 * Math.sin(azim * 11.0));

            let hemY = THREE.MathUtils.lerp(0.016, -0.088, smoothstep(0.55, 1.55, absAzim));
            hemY = THREE.MathUtils.lerp(hemY, -0.108, backMask);
            hemY += centerPartGap * 0.056; // Soft inverted-V part opening above brows
            hemY += bangScallop + backScallop;

            // 2. Smooth vertical dome profile from crown apex (t = 0) down to hemY (t = 1)
            const domeAngle = t * Math.PI * 0.5;
            const y = hemY + (crownApexY - hemY) * Math.pow(Math.cos(domeAngle), 0.76);

            // 3. Bare head ellipsoid radius at height y (head is rX=0.197, rY=0.179, rZ=0.182)
            const normHeadY = Math.max(-0.98, Math.min(0.98, y / 0.182));
            const headCross = Math.sqrt(Math.max(0.02, 1.0 - normHeadY * normHeadY));
            const headRx = 0.197 * headCross;
            const headRz = 0.182 * headCross;

            // 4. Plush two-block hair loft outside the head surface
            // Swells smoothly in the mid-upper crown/temples, then tucks gently in at the hem
            const loftEnvelope = Math.sin(Math.pow(t, 0.68) * Math.PI);
            // Extra airy two-block bounce on left/right sides (absAzim around PI/2)
            const sideTemple = Math.sin(Math.min(Math.PI, absAzim));
            const sideBounce = sideTemple * sideTemple * Math.sin(t * Math.PI * 0.85);

            // Soft vertical strand grooves (subtle, organic, never spiky)
            const strandGroove =
                0.0045 * Math.cos(azim * 12.0 + 0.4) * smoothstep(0.18, 0.85, t);

            // Tuck the very bottom 5% of the rim inward so bangs & nape have a thick rounded edge
            const rimTuck = smoothstep(0.92, 1.0, t) * 0.012;

            const baseLoftX =
                0.016 + 0.036 * loftEnvelope + 0.024 * sideBounce + strandGroove - rimTuck;
            const baseLoftZ =
                0.015 + 0.032 * loftEnvelope + 0.01 * sideBounce + strandGroove - rimTuck;

            const rx = headRx + baseLoftX;
            const rz = headRz + baseLoftZ;

            const px = Math.sin(azim) * rx;
            const pz = Math.cos(azim) * rz - 0.008 * (1.0 - frontMask * 0.5);

            positions.push(px, y, pz);

            // Soft luminous silver-white crown shading into cool mist at lower hem/grooves
            const topT = Math.max(0, Math.min(1, 1.0 - Math.pow(t, 1.25)));
            if (topT < 0.42) {
                tmpColor.copy(shadeCool).lerp(midSilver, topT / 0.42);
            } else {
                tmpColor.copy(midSilver).lerp(crownWhite, (topT - 0.42) / 0.58);
            }
            // Subtle shadow inside the center part & strand grooves
            const partShadow = centerPartGap * smoothstep(0.35, 0.95, t) * 0.07;
            tmpColor.multiplyScalar(1.0 - partShadow);
            tmpColor.convertSRGBToLinear();
            colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
        }
    }

    const stride = radialSegs + 1;
    for (let ir = 0; ir < ringSegs; ir++) {
        for (let ia = 0; ia < radialSegs; ia++) {
            const a = ir * stride + ia;
            const b = ir * stride + (ia + 1);
            const c = (ir + 1) * stride + ia;
            const d = (ir + 1) * stride + (ia + 1);
            indices.push(a, c, b);
            indices.push(b, c, d);
        }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    // Blend normals partially outward so the hair shades as a soft, fluffy cloud mass
    const norm = geo.attributes.normal as THREE.BufferAttribute;
    const nv = new THREE.Vector3();
    const out = new THREE.Vector3();
    for (let i = 0; i < norm.count; i++) {
        nv.set(norm.getX(i), norm.getY(i), norm.getZ(i));
        out.set(positions[i * 3]!, positions[i * 3 + 1]! + 0.02, positions[i * 3 + 2]!).normalize();
        nv.lerp(out, 0.48).normalize();
        norm.setXYZ(i, nv.x, nv.y, nv.z);
    }

    return geo;
}

export interface CommaLockOptions {
    readonly points: readonly (readonly [number, number, number])[];
    readonly maxWidth: number;
    readonly maxThickness: number;
    readonly tipRadius?: number;
}

/**
 * Smooth, plump comma-shaped 3D lock with a rounded blunt tip (never needle-sharp).
 * Used sparingly over the front curtain bangs and cheeks for layered 3D depth.
 */
export function createCommaLockGeometry(options: CommaLockOptions): THREE.BufferGeometry {
    const { points, maxWidth, maxThickness, tipRadius = 0.011 } = options;

    const curve = new THREE.CatmullRomCurve3(
        points.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
    );

    const lengthSegs = 14;
    const radialSegs = 12;

    const positions: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];

    const topWhite = new THREE.Color(0xfcfdff);
    const midSilver = new THREE.Color(0xf0f4fa);
    const tipCool = new THREE.Color(0xd5e0eb);
    const tmpColor = new THREE.Color();

    const center = new THREE.Vector3();
    const tangent = new THREE.Vector3();
    const right = new THREE.Vector3();
    const normal = new THREE.Vector3();
    const outward = new THREE.Vector3();

    for (let it = 0; it <= lengthSegs; it++) {
        const t = it / lengthSegs;
        curve.getPoint(t, center);
        curve.getTangent(t, tangent).normalize();

        outward.set(center.x, center.y * 0.4, center.z).normalize();
        if (Math.abs(tangent.dot(outward)) > 0.94) {
            outward.set(0, 0, 1);
        }
        right.crossVectors(tangent, outward).normalize();
        normal.crossVectors(right, tangent).normalize();

        // Smooth rounded capsule-like taper (blunt rounded end, no sharp spike)
        let rx: number;
        let ry: number;
        if (t >= 0.999) {
            rx = 0.002;
            ry = 0.002;
        } else {
            const body = Math.sin(Math.pow(t, 0.65) * Math.PI);
            const blunt = Math.sqrt(Math.max(0, 1.0 - Math.pow(Math.max(0, (t - 0.72) / 0.28), 2)));
            rx = Math.max(tipRadius * blunt, maxWidth * 0.5 * body);
            ry = Math.max(tipRadius * 0.75 * blunt, maxThickness * 0.5 * body);
        }

        if (t < 0.55) {
            tmpColor.copy(topWhite).lerp(midSilver, t / 0.55);
        } else {
            tmpColor.copy(midSilver).lerp(tipCool, (t - 0.55) / 0.45);
        }
        tmpColor.convertSRGBToLinear();

        for (let ir = 0; ir <= radialSegs; ir++) {
            const theta = (ir / radialSegs) * Math.PI * 2;
            const c = Math.cos(theta);
            const s = Math.sin(theta);

            const px = center.x + right.x * c * rx + normal.x * s * ry;
            const py = center.y + right.y * c * rx + normal.y * s * ry;
            const pz = center.z + right.z * c * rx + normal.z * s * ry;

            positions.push(px, py, pz);
            colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
        }
    }

    const stride = radialSegs + 1;
    for (let it = 0; it < lengthSegs; it++) {
        for (let ir = 0; ir < radialSegs; ir++) {
            const a = it * stride + ir;
            const b = it * stride + (ir + 1);
            const c = (it + 1) * stride + ir;
            const d = (it + 1) * stride + (ir + 1);
            indices.push(a, b, c);
            indices.push(b, d, c);
        }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const norm = geo.attributes.normal as THREE.BufferAttribute;
    const nv = new THREE.Vector3();
    const out = new THREE.Vector3();
    for (let i = 0; i < norm.count; i++) {
        nv.set(norm.getX(i), norm.getY(i), norm.getZ(i));
        out.set(positions[i * 3]!, positions[i * 3 + 1]! + 0.04, positions[i * 3 + 2]!).normalize();
        nv.lerp(out, 0.45).normalize();
        norm.setXYZ(i, nv.x, nv.y, nv.z);
    }

    return geo;
}
