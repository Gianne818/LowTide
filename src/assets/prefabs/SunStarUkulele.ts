import * as THREE from 'three';

export interface SunStarUkuleleBuild {
    readonly group: THREE.Group;
    dispose(): void;
}

/** Procedural Sun-Star Ukulele with driftwood body, Sunmote gold rosette, and Starlight crest inlays. */
export function buildSunStarUkulele(): SunStarUkuleleBuild {
    const group = new THREE.Group();
    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];

    const woodMat = new THREE.MeshStandardMaterial({ color: 0xb97c4a, roughness: 0.74 });
    const trimWoodMat = new THREE.MeshStandardMaterial({ color: 0x8d5734, roughness: 0.8 });
    const soundHoleMat = new THREE.MeshStandardMaterial({ color: 0x241712, roughness: 0.95 });
    const sunGoldMat = new THREE.MeshStandardMaterial({
        color: 0xffd83b,
        emissive: 0xffb824,
        emissiveIntensity: 0.45,
        roughness: 0.32,
        metalness: 0.55,
    });
    const starBlueMat = new THREE.MeshStandardMaterial({
        color: 0x72b6ff,
        emissive: 0x4574ff,
        emissiveIntensity: 0.65,
        roughness: 0.25,
        metalness: 0.25,
    });
    const stringMat = new THREE.MeshBasicMaterial({ color: 0xf6eedb });
    mats.push(woodMat, trimWoodMat, soundHoleMat, sunGoldMat, starBlueMat, stringMat);

    // Figure-8 driftwood body (local origin centered between bouts, front faces +Z)
    const lowerBoutGeo = new THREE.CylinderGeometry(0.145, 0.145, 0.068, 16);
    lowerBoutGeo.rotateX(Math.PI / 2);
    const upperBoutGeo = new THREE.CylinderGeometry(0.112, 0.112, 0.068, 16);
    upperBoutGeo.rotateX(Math.PI / 2);
    const neckGeo = new THREE.BoxGeometry(0.052, 0.24, 0.03);
    const fretGeo = new THREE.BoxGeometry(0.054, 0.23, 0.012);
    const headGeo = new THREE.BoxGeometry(0.072, 0.095, 0.026);
    const holeGeo = new THREE.CircleGeometry(0.048, 16);
    const rosetteGeo = new THREE.TorusGeometry(0.054, 0.0085, 8, 22);
    const bridgeGeo = new THREE.BoxGeometry(0.092, 0.022, 0.016);
    const starRayGeo = new THREE.OctahedronGeometry(0.018, 0);
    const pegGeo = new THREE.CylinderGeometry(0.009, 0.009, 0.028, 6);
    pegGeo.rotateZ(Math.PI / 2);
    const strGeo = new THREE.CylinderGeometry(0.0022, 0.0022, 0.34, 4);
    geos.push(
        lowerBoutGeo,
        upperBoutGeo,
        neckGeo,
        fretGeo,
        headGeo,
        holeGeo,
        rosetteGeo,
        bridgeGeo,
        starRayGeo,
        pegGeo,
        strGeo,
    );

    const addPart = (
        geo: THREE.BufferGeometry,
        mat: THREE.Material,
        x: number,
        y: number,
        z: number,
        rx = 0,
        ry = 0,
        rz = 0,
        sx = 1,
        sy = 1,
        sz = 1,
    ): THREE.Mesh => {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(x, y, z);
        if (rx || ry || rz) m.rotation.set(rx, ry, rz);
        if (sx !== 1 || sy !== 1 || sz !== 1) m.scale.set(sx, sy, sz);
        m.castShadow = true;
        group.add(m);
        return m;
    };

    addPart(lowerBoutGeo, woodMat, 0, -0.07, 0, 0, 0, 0, 1.0, 0.96, 1.0);
    addPart(upperBoutGeo, woodMat, 0, 0.07, 0, 0, 0, 0, 1.0, 0.96, 1.0);
    addPart(neckGeo, woodMat, 0, 0.25, -0.002);
    addPart(fretGeo, trimWoodMat, 0, 0.25, 0.014);
    addPart(headGeo, trimWoodMat, 0, 0.405, 0.002, -0.08, 0, 0);

    // Sunmote golden ring + deep soundhole
    addPart(holeGeo, soundHoleMat, 0, 0.032, 0.035);
    addPart(rosetteGeo, sunGoldMat, 0, 0.032, 0.036);
    addPart(bridgeGeo, sunGoldMat, 0, -0.095, 0.036);

    // Starlight 4-point star inlays on body & headstock
    addPart(starRayGeo, starBlueMat, 0, 0.032, 0.037, 0, 0, 0, 0.55, 1.75, 0.45);
    addPart(starRayGeo, starBlueMat, 0, 0.032, 0.037, 0, 0, Math.PI / 2, 0.55, 1.75, 0.45);
    addPart(starRayGeo, starBlueMat, 0, 0.405, 0.017, -0.08, 0, 0, 0.48, 1.45, 0.4);
    addPart(starRayGeo, starBlueMat, 0, 0.405, 0.017, -0.08, 0, Math.PI / 2, 0.48, 1.45, 0.4);

    // 4 tuning pegs & nylon strings
    for (const sx of [-1, 1]) {
        for (const py of [0.382, 0.425]) {
            addPart(pegGeo, sunGoldMat, sx * 0.044, py, 0);
        }
    }
    for (let i = 0; i < 4; i++) {
        addPart(strGeo, stringMat, (i - 1.5) * 0.011, 0.075, 0.039);
    }

    return {
        group,
        dispose(): void {
            for (const g of geos) g.dispose();
            for (const m of mats) m.dispose();
        },
    };
}
