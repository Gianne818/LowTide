import * as THREE from 'three';

export interface WillowTextureSet {
    readonly bark: THREE.CanvasTexture;
    readonly cascade: THREE.CanvasTexture;
    readonly lock: THREE.CanvasTexture;
}

let cachedWillowTextures: WillowTextureSet | null = null;

export function buildWillowBarkTexture(): THREE.CanvasTexture {
    const w = 128;
    const h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#5e4532';
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 22; i++) {
        const x0 = (i / 22) * w;
        ctx.lineWidth = 3.2 + (i % 3) * 1.4;
        ctx.strokeStyle = i % 2 === 0 ? '#3f2b1d' : '#7a5e44';
        ctx.beginPath();
        for (let y = 0; y <= h; y += 16) {
            const x = x0 + Math.sin((y / h) * Math.PI * 2 + i * 0.9) * 7.5;
            if (y === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}

export function buildWillowCascadeTexture(): THREE.CanvasTexture {
    const w = 256;
    const h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, w, h);

    const baseGrad = ctx.createLinearGradient(0, 0, 0, h * 0.8);
    baseGrad.addColorStop(0.0, '#a6ca58');
    baseGrad.addColorStop(0.35, '#78a740');
    baseGrad.addColorStop(0.75, '#4e7e30');
    baseGrad.addColorStop(1.0, '#3d6926');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, w, h * 0.72);

    const lockCount = 10;
    const lockW = w / lockCount;
    for (let i = 0; i < lockCount; i++) {
        const cx = (i + 0.5) * lockW;
        const tipY = h * (0.84 + 0.13 * Math.sin(i * 1.9 + 0.6));

        const grooveGrad = ctx.createLinearGradient(cx - lockW * 0.5, 0, cx + lockW * 0.5, 0);
        grooveGrad.addColorStop(0.0, 'rgba(34, 58, 22, 0.52)');
        grooveGrad.addColorStop(0.24, 'rgba(34, 58, 22, 0.0)');
        grooveGrad.addColorStop(0.76, 'rgba(34, 58, 22, 0.0)');
        grooveGrad.addColorStop(1.0, 'rgba(34, 58, 22, 0.52)');
        ctx.fillStyle = grooveGrad;
        ctx.fillRect(i * lockW, 0, lockW, h * 0.74);

        const lockGrad = ctx.createLinearGradient(cx, 0, cx, tipY);
        lockGrad.addColorStop(0.0, '#bddb6d');
        lockGrad.addColorStop(0.32, '#8cb84a');
        lockGrad.addColorStop(0.72, '#5e8f37');
        lockGrad.addColorStop(1.0, '#44702a');
        ctx.fillStyle = lockGrad;

        const halfW = lockW * 0.52;
        ctx.beginPath();
        ctx.moveTo(cx - halfW, h * 0.04);
        ctx.quadraticCurveTo(cx - halfW * 1.05, tipY * 0.62, cx, tipY);
        ctx.quadraticCurveTo(cx + halfW * 1.05, tipY * 0.62, cx + halfW, h * 0.04);
        ctx.closePath();
        ctx.fill();

        for (let j = 0; j < 4; j++) {
            const ly = h * (0.12 + j * 0.19);
            const ox = (j % 2 === 0 ? -1 : 1) * lockW * 0.22;
            const lLen = h * (0.2 + (j === 3 ? 0.05 : 0));
            const lWid = lockW * 0.22;
            ctx.fillStyle = j === 0 ? '#cbe37f' : j === 1 ? '#9ec653' : j === 2 ? '#73a341' : '#538232';
            ctx.beginPath();
            ctx.moveTo(cx + ox, ly);
            ctx.quadraticCurveTo(cx + ox - lWid, ly + lLen * 0.48, cx + ox * 0.5, ly + lLen);
            ctx.quadraticCurveTo(cx + ox + lWid, ly + lLen * 0.48, cx + ox, ly);
            ctx.closePath();
            ctx.fill();
        }

        if (i % 2 === 0) {
            ctx.strokeStyle = 'rgba(225, 236, 186, 0.42)';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(cx, 0);
            ctx.quadraticCurveTo(cx + 2.5, tipY * 0.42, cx - 1.0, tipY * 0.78);
            ctx.stroke();
        }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}

export function buildWillowLockTexture(): THREE.CanvasTexture {
    const w = 128;
    const h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, w, h);

    const blades = [
        { x0: 64, x1: 30, y0: 14, y1: 186, w: 19, cTop: '#9ac252', cBot: '#4c792d' },
        { x0: 64, x1: 98, y0: 16, y1: 194, w: 19, cTop: '#a4cb58', cBot: '#4f7d2f' },
        { x0: 64, x1: 48, y0: 8, y1: 230, w: 22, cTop: '#b4d665', cBot: '#598a35' },
        { x0: 64, x1: 82, y0: 10, y1: 222, w: 21, cTop: '#bede6f', cBot: '#5e8e38' },
        { x0: 64, x1: 64, y0: 4, y1: 248, w: 24, cTop: '#cde57e', cBot: '#6a9b3f' },
    ];

    blades.forEach((b) => {
        const grad = ctx.createLinearGradient(b.x0, b.y0, b.x1, b.y1);
        grad.addColorStop(0.0, b.cTop);
        grad.addColorStop(0.65, '#6e9e3e');
        grad.addColorStop(1.0, b.cBot);
        ctx.fillStyle = grad;

        const mx = (b.x0 + b.x1) * 0.5;
        const my = b.y0 + (b.y1 - b.y0) * 0.44;
        ctx.beginPath();
        ctx.moveTo(b.x0, b.y0);
        ctx.quadraticCurveTo(mx - b.w, my, b.x1, b.y1);
        ctx.quadraticCurveTo(mx + b.w, my, b.x0, b.y0);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(232, 244, 188, 0.34)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(b.x0, b.y0 + 10);
        ctx.quadraticCurveTo(mx, my, b.x1, b.y1 - 14);
        ctx.stroke();
    });

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}

export function getSharedWillowTextures(): WillowTextureSet {
    if (!cachedWillowTextures) {
        cachedWillowTextures = {
            bark: buildWillowBarkTexture(),
            cascade: buildWillowCascadeTexture(),
            lock: buildWillowLockTexture(),
        };
    }
    return cachedWillowTextures;
}

export function disposeSharedWillowTextures(): void {
    if (!cachedWillowTextures) return;
    cachedWillowTextures.bark.dispose();
    cachedWillowTextures.cascade.dispose();
    cachedWillowTextures.lock.dispose();
    cachedWillowTextures = null;
}

let cachedOakLeafTex: THREE.CanvasTexture | null = null;

/**
 * Soft scalloped oak leaf-cluster alpha texture.
 * Kept low-contrast and near-neutral so per-instance canopy height & sun shading
 * create one cohesive sunlit-top to shadowed-bottom crown instead of noisy spots.
 */
export function buildOakLeafClusterTexture(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, size, size);

    const cx = size * 0.5;
    const cy = size * 0.5;

    const drawLeaf = (x: number, y: number, rx: number, ry: number, rot: number, fill: string): void => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    };

    // Soft solid leafy core so cards never leave pinholes
    ctx.fillStyle = '#dce8cf';
    ctx.beginPath();
    ctx.arc(cx, cy, 62, 0, Math.PI * 2);
    ctx.fill();

    // Outer scalloped leaf lobes (gentle subtle tonal step, no harsh dark ring)
    const outerCount = 10;
    for (let i = 0; i < outerCount; i++) {
        const ang = (i / outerCount) * Math.PI * 2 + 0.2;
        const dist = 60 + (i % 2) * 8;
        const lx = cx + Math.cos(ang) * dist;
        const ly = cy + Math.sin(ang) * dist;
        const shade = Math.sin(ang) > 0.2 ? '#c5d6b6' : '#e0ecd4';
        drawLeaf(lx, ly, 36, 26, ang, shade);
    }

    // Gentle painterly inner leaf dabs for subtle texture character
    const innerCount = 8;
    for (let i = 0; i < innerCount; i++) {
        const ang = (i / innerCount) * Math.PI * 2 + 0.5;
        const dist = 28 + (i % 2) * 10;
        const lx = cx + Math.cos(ang) * dist;
        const ly = cy + Math.sin(ang) * dist;
        drawLeaf(lx, ly, 30, 22, ang + 0.3, i % 2 === 0 ? '#ecf5e1' : '#d5e3c6');
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}

export function getSharedOakLeafTexture(): THREE.CanvasTexture {
    if (!cachedOakLeafTex) {
        cachedOakLeafTex = buildOakLeafClusterTexture();
    }
    return cachedOakLeafTex;
}