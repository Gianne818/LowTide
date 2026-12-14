import * as THREE from 'three';

export interface HollowBambooFluteBuild {
    readonly group: THREE.Group;
    dispose(): void;
}

/**
 * Procedural segmented Sunken Valley bamboo transverse flute (shinobue-inspired)
 * bound with dark twine rings, brass end-ferrules, and a dangling rain-charm tassel.
 * Local X runs along the length of the flute (mouth embouchure toward -X, tail toward +X).
 */
export function buildHollowBambooFlute(): HollowBambooFluteBuild {
    const group = new THREE.Group();
    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];

    const bambooMat = new THREE.MeshStandardMaterial({
        color: 0xc8a463,
        roughness: 0.52,
        metalness: 0.04,
    });
    const nodeMat = new THREE.MeshStandardMaterial({
        color: 0x9b7a43,
        roughness: 0.62,
        metalness: 0.04,
    });
    const twineMat = new THREE.MeshStandardMaterial({
        color: 0x3b2c26,
        roughness: 0.88,
    });
    const brassMat = new THREE.MeshStandardMaterial({
        color: 0xe6c36f,
        roughness: 0.3,
        metalness: 0.72,
    });
    const holeMat = new THREE.MeshStandardMaterial({
        color: 0x1c1816,
        roughness: 0.92,
    });
    const tasselMat = new THREE.MeshStandardMaterial({
        color: 0xc9523d,
        roughness: 0.76,
    });
    const charmGlowMat = new THREE.MeshStandardMaterial({
        color: 0xdff8ff,
        emissive: 0x7ee0e8,
        emissiveIntensity: 0.95,
        roughness: 0.25,
    });
    mats.push(bambooMat, nodeMat, twineMat, brassMat, holeMat, tasselMat, charmGlowMat);

    // Main hollow bamboo shaft along X axis (~0.48 m long so it reads cleanly in orthographic view)
    const tubeGeo = new THREE.CylinderGeometry(0.017, 0.019, 0.48, 12);
    tubeGeo.rotateZ(Math.PI / 2);
    geos.push(tubeGeo);
    const tube = new THREE.Mesh(tubeGeo, bambooMat);
    tube.castShadow = false;
    group.add(tube);

    // Slightly raised bamboo growth nodes
    const nodeGeo = new THREE.TorusGeometry(0.0195, 0.0042, 6, 14);
    nodeGeo.rotateY(Math.PI / 2);
    geos.push(nodeGeo);
    for (const nx of [-0.155, -0.025, 0.115]) {
        const node = new THREE.Mesh(nodeGeo, nodeMat);
        node.position.x = nx;
        group.add(node);
    }

    // Dark twine binding wraps near embouchure and tail
    const twineGeo = new THREE.CylinderGeometry(0.0205, 0.0205, 0.026, 12);
    twineGeo.rotateZ(Math.PI / 2);
    geos.push(twineGeo);
    for (const tx of [-0.195, -0.075, 0.185]) {
        const wrap = new THREE.Mesh(twineGeo, twineMat);
        wrap.position.x = tx;
        group.add(wrap);
    }

    // Brass end ferrules (open-ended look on right, sealed cap on left)
    const ferruleGeo = new THREE.CylinderGeometry(0.0205, 0.0205, 0.022, 12);
    ferruleGeo.rotateZ(Math.PI / 2);
    geos.push(ferruleGeo);
    const leftCap = new THREE.Mesh(ferruleGeo, brassMat);
    leftCap.position.x = -0.232;
    const rightCap = new THREE.Mesh(ferruleGeo, brassMat);
    rightCap.position.x = 0.232;
    group.add(leftCap, rightCap);

    // Embouchure hole + 6 finger holes along upper/front edge
    const embouchureGeo = new THREE.CylinderGeometry(0.0072, 0.0072, 0.01, 10);
    const holeGeo = new THREE.CylinderGeometry(0.0055, 0.0055, 0.01, 8);
    geos.push(embouchureGeo, holeGeo);

    const embouchure = new THREE.Mesh(embouchureGeo, holeMat);
    embouchure.position.set(-0.125, 0.016, 0.004);
    embouchure.rotation.x = 0.22;
    group.add(embouchure);

    const fingerXs = [-0.045, -0.005, 0.032, 0.074, 0.11, 0.146];
    for (const fx of fingerXs) {
        const hole = new THREE.Mesh(holeGeo, holeMat);
        hole.position.set(fx, 0.0155, 0.005);
        hole.rotation.x = 0.26;
        group.add(hole);
    }

    // Dangling vermilion cord & glowing soul-wisp rain-charm bead at the tail end
    const cordGeo = new THREE.CylinderGeometry(0.0032, 0.0032, 0.048, 6);
    const beadGeo = new THREE.OctahedronGeometry(0.014, 0);
    const tasselGeo = new THREE.CylinderGeometry(0.004, 0.012, 0.062, 8);
    geos.push(cordGeo, beadGeo, tasselGeo);

    const charmGroup = new THREE.Group();
    charmGroup.position.set(0.21, -0.018, 0);
    group.add(charmGroup);

    const cord = new THREE.Mesh(cordGeo, twineMat);
    cord.position.y = -0.024;
    charmGroup.add(cord);

    const bead = new THREE.Mesh(beadGeo, charmGlowMat);
    bead.position.y = -0.052;
    bead.scale.set(0.95, 1.2, 0.95);
    charmGroup.add(bead);

    const tassel = new THREE.Mesh(tasselGeo, tasselMat);
    tassel.position.y = -0.092;
    charmGroup.add(tassel);

    return {
        group,
        dispose(): void {
            for (const g of geos) g.dispose();
            for (const m of mats) m.dispose();
        },
    };
}
