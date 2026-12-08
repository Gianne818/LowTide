import * as THREE from 'three';
import {
    type HairStyleBuildResult,
    type HairStyleDefinition,
} from './HairStyle';

const HEAD_RX = 0.18236;
const HEAD_RY = 0.1786;
const HEAD_RZ = 0.1974;

function smoothstep(e0: number, e1: number, x: number): number {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
}

function gauss(x: number, center: number, width: number): number {
    const d = (x - center) / width;
    return Math.exp(-(d * d));
}

function buildHimeCapAndVeil(): THREE.BufferGeometry {
    const rings = 28;
    const segs = 40;
    const stride = segs + 1;
    const vertCount = (rings + 1) * stride;
    const positions = new Float32Array(vertCount * 3);
    const colors = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices: number[] = [];

    for (let ir = 0; ir <= rings; ir++) {
        const v = ir / rings;
        for (let is = 0; is <= segs; is++) {
            const u = is / segs;
            const theta = u * Math.PI * 2;
            const signedT = Math.atan2(Math.sin(theta), Math.cos(theta));
            const absT = Math.abs(signedT);

            // Blunt straight bangs across front (absT < 0.72), long straight veil behind
            const isFrontBangs = 1 - smoothstep(0.62, 0.85, absT);
            const isBackVeil = smoothstep(1.22, 1.55, absT);

            let x = 0;
            let y = 0;
            let z = 0;

            if (v <= 0.56) {
                // Upper dome wrapping skull cleanly
                const dv = v / 0.56;
                const maxDomePhi = THREE.MathUtils.lerp(1.42, 1.24, isFrontBangs);
                const phi = dv * maxDomePhi;
                const sinP = Math.sin(phi);
                const cosP = Math.cos(phi);
                const shell = 1.095 + 0.025 * smoothstep(0.2, 1.0, dv);
                x = Math.sin(theta) * sinP * HEAD_RX * shell;
                y = cosP * HEAD_RY * shell + 0.012;
                z = Math.cos(theta) * sinP * HEAD_RZ * shell;
            } else {
                // Skirt drop: short blunt brow bangs in front, long straight veil in back
                const sv = (v - 0.56) / 0.44;
                const basePhi = THREE.MathUtils.lerp(1.42, 1.24, isFrontBangs);
                const sinP = Math.sin(basePhi);
                const cosP = Math.cos(basePhi);
                const baseShell = 1.12;

                const baseX = Math.sin(theta) * sinP * HEAD_RX * baseShell;
                const baseY = cosP * HEAD_RY * baseShell + 0.012;
                const baseZ = Math.cos(theta) * sinP * HEAD_RZ * baseShell;

                // Front bangs drop just to brow; side cheeks drop mid-jaw; back veil sweeps long down the back
                const dropLen =
                    0.048 * isFrontBangs +
                    0.26 * (1 - isFrontBangs) * (1 - isBackVeil) +
                    0.44 * isBackVeil;

                // Subtle outward flare on the long back veil so it clears the cloak collar cleanly
                const backFlare = isBackVeil * sv * 0.095;
                const sideTuck = (1 - isFrontBangs) * (1 - isBackVeil) * sv * 0.02;

                x = baseX * (1 + sv * 0.06 * isBackVeil - sideTuck);
                y = baseY - sv * dropLen;
                z = baseZ - backFlare + isFrontBangs * sv * 0.015;
            }

            // Crisp micro-fluting for sleek straight hime strands
            const strandRipple =
                0.004 * Math.sin(theta * 14) * smoothstep(0.25, 0.9, v) * (1 - 0.5 * isFrontBangs);
            x += Math.sin(theta) * strandRipple;
            z += Math.cos(theta) * strandRipple;

            const idx = ir * stride + is;
            positions[idx * 3] = x;
            positions[idx * 3 + 1] = y;
            positions[idx * 3 + 2] = z;

            const bangNotch = 0.03 * gauss(absT, 0.35, 0.08) * isFrontBangs;
            const shade = THREE.MathUtils.lerp(0.99, 0.81, smoothstep(0.18, 1.0, v)) - bangNotch;
            colors[idx * 3] = shade;
            colors[idx * 3 + 1] = shade;
            colors[idx * 3 + 2] = shade;

            uvs[idx * 2] = u;
            uvs[idx * 2 + 1] = v;
        }
    }

    for (let ir = 0; ir < rings; ir++) {
        for (let is = 0; is < segs; is++) {
            const a = ir * stride + is;
            const b = a + 1;
            const c = a + stride;
            const d = c + 1;
            indices.push(a, c, b, b, c, d);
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

function buildHimeSidelock(side: -1 | 1): THREE.BufferGeometry {
    // Crisp flat-ended cheek-framing hime lock
    const geo = new THREE.BoxGeometry(0.054, 0.24, 0.072, 2, 6, 2);
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i++) {
        let px = pos.getX(i);
        const py = pos.getY(i);
        let pz = pos.getZ(i);
        const t = (0.12 - py) / 0.24; // 0 at top, 1 at bottom blunt cut

        // Gentle hug along the cheek curving slightly inward near the chin
        px += side * (-0.014 * t * t);
        pz += 0.018 * Math.sin(t * Math.PI * 0.7);
        pos.setXYZ(i, px, py, pz);

        const shade = THREE.MathUtils.lerp(0.96, 0.82, t);
        colors[i * 3] = shade;
        colors[i * 3 + 1] = shade;
        colors[i * 3 + 2] = shade;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
}

function buildOrchardHime(material: THREE.Material): HairStyleBuildResult {
    const group = new THREE.Group();
    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];

    const capGeo = buildHimeCapAndVeil();
    geos.push(capGeo);
    const capMesh = new THREE.Mesh(capGeo, material);
    capMesh.castShadow = true;
    capMesh.receiveShadow = true;
    group.add(capMesh);

    for (const side of [-1, 1] as const) {
        const lockGeo = buildHimeSidelock(side);
        geos.push(lockGeo);
        const lock = new THREE.Mesh(lockGeo, material);
        lock.position.set(side * HEAD_RX * 1.04, -0.055, HEAD_RZ * 0.42);
        lock.rotation.y = side * -0.18;
        lock.castShadow = true;
        lock.receiveShadow = true;
        group.add(lock);
    }

    // Subtle blossom hair clip tucked over the right temple
    const petalMat = new THREE.MeshStandardMaterial({
        color: 0xf6c9d2,
        emissive: 0x6e3b48,
        emissiveIntensity: 0.16,
        roughness: 0.55,
    });
    const centerMat = new THREE.MeshStandardMaterial({
        color: 0xf4cf6b,
        emissive: 0xd99b2a,
        emissiveIntensity: 0.35,
        roughness: 0.38,
    });
    mats.push(petalMat, centerMat);

    const blossom = new THREE.Group();
    blossom.position.set(HEAD_RX * 1.01, 0.072, HEAD_RZ * 0.54);
    blossom.rotation.set(0.15, 0.88, -0.2);
    group.add(blossom);

    const petalGeo = new THREE.SphereGeometry(0.017, 8, 6);
    const centerGeo = new THREE.SphereGeometry(0.009, 8, 6);
    geos.push(petalGeo, centerGeo);

    for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const p = new THREE.Mesh(petalGeo, petalMat);
        p.position.set(Math.cos(a) * 0.017, Math.sin(a) * 0.017, 0);
        p.scale.set(1.0, 1.0, 0.42);
        blossom.add(p);
    }
    const core = new THREE.Mesh(centerGeo, centerMat);
    core.position.z = 0.006;
    blossom.add(core);

    return {
        group,
        dispose(): void {
            for (const g of geos) g.dispose();
            for (const m of mats) m.dispose();
        },
    };
}

export const hairStyle: HairStyleDefinition = {
    id: 'orchardHime',
    label: 'Orchard Hime',
    description: 'Blunt brow bangs, sculpted cheek sidelocks, and a long straight veil with a blossom clip',
    order: 28,
    build: buildOrchardHime,
};
