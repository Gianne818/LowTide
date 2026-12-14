import * as THREE from 'three';

export interface CoastalOcarinaBuild {
    readonly group: THREE.Group;
    dispose(): void;
}

/** Procedural glazed turquoise ceramic ocarina with a terracotta collar and Starlight crest. */
export function buildCoastalOcarina(): CoastalOcarinaBuild {
    const group = new THREE.Group();
    const geos: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];

    const ceramicMat = new THREE.MeshStandardMaterial({
        color: 0x5c9ea6,
        roughness: 0.28,
        metalness: 0.08,
    });
    const collarMat = new THREE.MeshStandardMaterial({
        color: 0xd96f49,
        roughness: 0.45,
        metalness: 0.06,
    });
    const holeMat = new THREE.MeshStandardMaterial({ color: 0x1e272b, roughness: 0.9 });
    const starGoldMat = new THREE.MeshStandardMaterial({
        color: 0xffe498,
        emissive: 0xffc852,
        emissiveIntensity: 0.35,
        roughness: 0.3,
        metalness: 0.55,
    });
    mats.push(ceramicMat, collarMat, holeMat, starGoldMat);

    const chamberGeo = new THREE.SphereGeometry(0.082, 18, 14);
    const tailGeo = new THREE.ConeGeometry(0.062, 0.145, 16);
    const mouthGeo = new THREE.BoxGeometry(0.038, 0.036, 0.085);
    const bandGeo = new THREE.TorusGeometry(0.062, 0.0085, 8, 20);
    const holeGeo = new THREE.CylinderGeometry(0.0085, 0.0085, 0.012, 10);
    const crestGeo = new THREE.OctahedronGeometry(0.014, 0);
    geos.push(chamberGeo, tailGeo, mouthGeo, bandGeo, holeGeo, crestGeo);

    // Egg/teardrop resonance body held sideways across mouth
    const chamber = new THREE.Mesh(chamberGeo, ceramicMat);
    chamber.scale.set(1.22, 0.72, 0.88);
    chamber.castShadow = false;
    group.add(chamber);

    const tail = new THREE.Mesh(tailGeo, ceramicMat);
    tail.rotation.z = -Math.PI / 2;
    tail.position.set(0.11, -0.005, 0);
    tail.scale.set(0.75, 1, 0.85);
    tail.castShadow = false;
    group.add(tail);

    const mouthpiece = new THREE.Mesh(mouthGeo, ceramicMat);
    mouthpiece.position.set(-0.025, 0.004, -0.075);
    mouthpiece.rotation.y = 0.28;
    mouthpiece.castShadow = false;
    group.add(mouthpiece);

    const collar = new THREE.Mesh(bandGeo, collarMat);
    collar.rotation.y = Math.PI / 2;
    collar.position.set(0.045, 0, 0);
    collar.scale.set(0.95, 0.72, 1);
    group.add(collar);

    const crestA = new THREE.Mesh(crestGeo, starGoldMat);
    crestA.position.set(-0.02, 0.056, 0.012);
    crestA.scale.set(0.55, 0.35, 1.55);
    const crestB = new THREE.Mesh(crestGeo, starGoldMat);
    crestB.position.set(-0.02, 0.056, 0.012);
    crestB.rotation.y = Math.PI / 2;
    crestB.scale.set(0.55, 0.35, 1.55);
    group.add(crestA, crestB);

    const holeOffsets: ReadonlyArray<[number, number]> = [
        [-0.045, 0.026],
        [-0.012, 0.036],
        [0.022, 0.028],
        [0.052, 0.016],
        [0.006, -0.018],
        [0.036, -0.014],
    ];
    for (const [hx, hz] of holeOffsets) {
        const hole = new THREE.Mesh(holeGeo, holeMat);
        hole.position.set(hx, 0.052, hz);
        group.add(hole);
    }

    return {
        group,
        dispose(): void {
            for (const g of geos) g.dispose();
            for (const m of mats) m.dispose();
        },
    };
}
