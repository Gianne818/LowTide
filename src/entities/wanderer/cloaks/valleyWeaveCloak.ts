import * as THREE from 'three';
import { createPleatedCloakGeometry } from '../wandererAssets';
import type { CloakExtrasBuildResult } from './CloakStyle';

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

    // Subtle canal-ripple embroidered arcs across the lower third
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

/**
 * Unique Sunken Valley Reed-Weave Rain Cloak 3D mantle, cedar clasp & glowing lantern charm.
 */
export function buildValleyWeaveCloakExtras(): CloakExtrasBuildResult {
    const group = new THREE.Group();
    group.name = 'ValleyWeaveCloakExtras';

    const ownedGeos: THREE.BufferGeometry[] = [];
    const ownedMats: THREE.Material[] = [];

    const reedUpperMat = new THREE.MeshStandardMaterial({
        color: 0xc8aa6d,
        roughness: 0.86,
        side: THREE.DoubleSide,
    });
    const reedLowerMat = new THREE.MeshStandardMaterial({
        color: 0xab8b52,
        roughness: 0.88,
        side: THREE.DoubleSide,
    });
    const valleyCordMat = new THREE.MeshStandardMaterial({
        color: 0x4b382c,
        roughness: 0.88,
    });
    const valleyTasselMat = new THREE.MeshStandardMaterial({
        color: 0xc9523d,
        roughness: 0.78,
    });
    const valleyLanternMat = new THREE.MeshStandardMaterial({
        color: 0xffe4a0,
        emissive: 0xffa838,
        emissiveIntensity: 1.05,
        roughness: 0.24,
    });
    const brassMat = new THREE.MeshStandardMaterial({
        color: 0xe6c36f,
        roughness: 0.34,
        metalness: 0.64,
    });
    ownedMats.push(
        reedUpperMat,
        reedLowerMat,
        valleyCordMat,
        valleyTasselMat,
        valleyLanternMat,
        brassMat,
    );

    const reedTierUpperGeo = createPleatedCloakGeometry(
        0.242,
        0.286,
        0.145,
        -Math.PI * 0.56,
        Math.PI * 1.12,
        0.016,
    );
    const reedTierLowerGeo = createPleatedCloakGeometry(
        0.268,
        0.314,
        0.14,
        -Math.PI * 0.56,
        Math.PI * 1.12,
        0.018,
    );
    const reedCollarGeo = new THREE.TorusGeometry(0.198, 0.016, 8, 22);
    const claspPinGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.085, 8);
    claspPinGeo.rotateZ(Math.PI / 2);
    const charmBeadGeo = new THREE.OctahedronGeometry(0.024, 1);
    const charmTasselGeo = new THREE.CylinderGeometry(0.005, 0.014, 0.075, 8);
    ownedGeos.push(
        reedTierUpperGeo,
        reedTierLowerGeo,
        reedCollarGeo,
        claspPinGeo,
        charmBeadGeo,
        charmTasselGeo,
    );

    const reedUpper = new THREE.Mesh(reedTierUpperGeo, reedUpperMat);
    reedUpper.position.set(0, -0.078, -0.025);
    reedUpper.rotation.y = Math.PI;
    reedUpper.castShadow = true;
    group.add(reedUpper);

    const reedLower = new THREE.Mesh(reedTierLowerGeo, reedLowerMat);
    reedLower.position.set(0, -0.158, -0.025);
    reedLower.rotation.y = Math.PI;
    reedLower.castShadow = true;
    group.add(reedLower);

    const reedCollar = new THREE.Mesh(reedCollarGeo, valleyCordMat);
    reedCollar.rotation.x = Math.PI / 2;
    reedCollar.position.set(0, -0.008, -0.004);
    group.add(reedCollar);

    const claspPin = new THREE.Mesh(claspPinGeo, brassMat);
    claspPin.position.set(0, -0.018, 0.205);
    group.add(claspPin);

    // Dangling glowing amber lantern-charm & vermilion tassel cleanly outside back-right cloak pleats
    const charmBead = new THREE.Mesh(charmBeadGeo, valleyLanternMat);
    charmBead.position.set(0.218, -0.242, -0.298);
    charmBead.scale.set(0.95, 1.22, 0.95);
    const charmTassel = new THREE.Mesh(charmTasselGeo, valleyTasselMat);
    charmTassel.position.set(0.222, -0.304, -0.305);
    group.add(charmBead, charmTassel);

    return {
        group,
        dispose(): void {
            for (const g of ownedGeos) g.dispose();
            for (const m of ownedMats) m.dispose();
            ownedGeos.length = 0;
            ownedMats.length = 0;
        },
    };
}
