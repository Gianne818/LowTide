import * as THREE from 'three';
import type { OutfitExtrasBuildResult } from './OutfitStyle';

/**
 * Procedural 512x512 Fair-Isle Knit Sweater & Deep-Pine Wool Tunic texture for `hearthKnit`.
 * Maps onto WandererRig's LatheGeometry tunic (v = 0 at hem, v = 1 at neckline).
 */
export function buildHearthKnitOutfitTexture(): THREE.CanvasTexture {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    if (ctx) {
        // Canvas Y=0 is top (neck, v=1), Y=512 is bottom (hem, v=0)
        // 1. Upper Knit Sweater Bodice (Y = 0..248): warm oatmeal-cream cable-knit wool
        const bodiceGrad = ctx.createLinearGradient(0, 0, 0, 248);
        bodiceGrad.addColorStop(0.0, '#f3ecde');
        bodiceGrad.addColorStop(1.0, '#e5dac6');
        ctx.fillStyle = bodiceGrad;
        ctx.fillRect(0, 0, size, 248);

        // 2. Lower Wool Skirt / Tunic (Y = 248..512): cozy deep forest-pine green
        const skirtGrad = ctx.createLinearGradient(0, 248, 0, size);
        skirtGrad.addColorStop(0.0, '#2c5442');
        skirtGrad.addColorStop(0.65, '#234436');
        skirtGrad.addColorStop(1.0, '#1a342a');
        ctx.fillStyle = skirtGrad;
        ctx.fillRect(0, 248, size, size - 248);

        // 3. Subtle vertical cable-knit rib texture across entire tunic
        for (let x = 0; x < size; x += 12) {
            ctx.fillStyle = 'rgba(255, 250, 240, 0.065)';
            ctx.fillRect(x, 0, 4, size);
            ctx.fillStyle = 'rgba(24, 30, 26, 0.06)';
            ctx.fillRect(x + 6, 0, 3, size);
        }

        // 4. Fair-Isle Chest Yoke Band (Y = 82..176) in pine-green, cranberry & antique gold
        ctx.fillStyle = '#264b3b';
        ctx.fillRect(0, 88, size, 80);

        // Cranberry & gold border stripes framing the Fair-Isle band
        ctx.fillStyle = '#a8343c';
        ctx.fillRect(0, 80, size, 8);
        ctx.fillRect(0, 168, size, 8);
        ctx.fillStyle = '#e6c36f';
        ctx.fillRect(0, 90, size, 3);
        ctx.fillRect(0, 163, size, 3);

        // Cream Fair-Isle diamond & snowflake stitches across the chest yoke
        ctx.strokeStyle = '#f4ede0';
        ctx.lineWidth = 2.4;
        for (let x = 16; x < size; x += 32) {
            // Outer diamond
            ctx.beginPath();
            ctx.moveTo(x, 102);
            ctx.lineTo(x + 14, 128);
            ctx.lineTo(x, 154);
            ctx.lineTo(x - 14, 128);
            ctx.closePath();
            ctx.stroke();

            // Cranberry & gold center star dot
            ctx.fillStyle = '#c43d44';
            ctx.beginPath();
            ctx.arc(x, 128, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#e6c36f';
            ctx.beginPath();
            ctx.arc(x, 128, 2.2, 0, Math.PI * 2);
            ctx.fill();
        }

        // 5. Lower Skirt Nordic Hem Border (Y = 432..492)
        ctx.fillStyle = '#8c2832';
        ctx.fillRect(0, 444, size, 40);
        ctx.fillStyle = '#e6c36f';
        ctx.fillRect(0, 440, size, 4);
        ctx.fillRect(0, 484, size, 4);

        // Cream chevron stitch along the lower hem band
        ctx.strokeStyle = '#f3ebdc';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        for (let x = 0; x <= size; x += 20) {
            ctx.moveTo(x, 474);
            ctx.lineTo(x + 10, 454);
            ctx.lineTo(x + 20, 474);
        }
        ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
}

/**
 * 3D accessories for `hearthKnit`:
 * - Cranberry woven waist sash bow with brass clasp on front-left waist (torsoGroup)
 * - Soft knitted cream & cranberry wrist cuffs mounted on left & right sleeves (arm pivots)
 */
export function buildHearthKnitOutfitExtras(): OutfitExtrasBuildResult {
    const torsoGroup = new THREE.Group();
    torsoGroup.name = 'HearthKnitTorsoExtras';
    const leftArmGroup = new THREE.Group();
    leftArmGroup.name = 'HearthKnitLeftCuff';
    const rightArmGroup = new THREE.Group();
    rightArmGroup.name = 'HearthKnitRightCuff';

    const ownedGeos: THREE.BufferGeometry[] = [];
    const ownedMats: THREE.Material[] = [];

    const sashMat = new THREE.MeshStandardMaterial({
        color: 0xa6323a,
        roughness: 0.84,
        metalness: 0.02,
    });
    const creamKnitMat = new THREE.MeshStandardMaterial({
        color: 0xf2eadb,
        roughness: 0.92,
        metalness: 0.0,
    });
    const brassMat = new THREE.MeshStandardMaterial({
        color: 0xe6c36f,
        roughness: 0.34,
        metalness: 0.65,
    });
    ownedMats.push(sashMat, creamKnitMat, brassMat);

    // 1. Cozy Cranberry Waist Sash Bow + Draped Tails at front-left waist
    const bowGroup = new THREE.Group();
    bowGroup.position.set(-0.085, 0.545, 0.184);
    bowGroup.rotation.set(0.06, -0.38, -0.05);

    const knotGeo = new THREE.SphereGeometry(0.026, 8, 6);
    const knot = new THREE.Mesh(knotGeo, sashMat);
    knot.scale.set(1.1, 0.85, 0.78);
    bowGroup.add(knot);

    const loopGeo = new THREE.TorusGeometry(0.036, 0.013, 7, 12);
    for (const side of [-1, 1]) {
        const loop = new THREE.Mesh(loopGeo, sashMat);
        loop.position.set(side * 0.04, 0.004, 0.004);
        loop.rotation.set(0.12, side * 0.25, side * 0.18);
        loop.scale.set(1.15, 0.82, 0.65);
        bowGroup.add(loop);
    }

    const tailGeo = new THREE.BoxGeometry(0.026, 0.115, 0.009);
    for (const side of [-1, 1]) {
        const tail = new THREE.Mesh(tailGeo, sashMat);
        tail.position.set(side * 0.024, -0.065, 0.006);
        tail.rotation.set(0.14, 0, side * -0.22);
        bowGroup.add(tail);
    }

    const buckleGeo = new THREE.BoxGeometry(0.022, 0.022, 0.014);
    const buckle = new THREE.Mesh(buckleGeo, brassMat);
    buckle.position.set(0, 0, 0.018);
    buckle.rotation.z = Math.PI / 4;
    bowGroup.add(buckle);

    torsoGroup.add(bowGroup);
    ownedGeos.push(knotGeo, loopGeo, tailGeo, buckleGeo);

    // 2. Knitted Cream & Cranberry Sleeve Cuffs (move naturally with leftArmPivot & rightArmPivot)
    const cuffGeo = new THREE.TorusGeometry(0.075, 0.018, 8, 16);
    cuffGeo.rotateX(Math.PI / 2);
    const cuffStripeGeo = new THREE.TorusGeometry(0.077, 0.007, 6, 16);
    cuffStripeGeo.rotateX(Math.PI / 2);
    ownedGeos.push(cuffGeo, cuffStripeGeo);

    for (const armGrp of [leftArmGroup, rightArmGroup]) {
        const cuff = new THREE.Mesh(cuffGeo, creamKnitMat);
        cuff.position.set(0, -0.275, 0);
        cuff.castShadow = true;
        const stripe = new THREE.Mesh(cuffStripeGeo, sashMat);
        stripe.position.set(0, -0.258, 0);
        armGrp.add(cuff, stripe);
    }

    return {
        torsoGroup,
        leftArmGroup,
        rightArmGroup,
        dispose(): void {
            for (const g of ownedGeos) g.dispose();
            for (const m of ownedMats) m.dispose();
            ownedGeos.length = 0;
            ownedMats.length = 0;
        },
    };
}
