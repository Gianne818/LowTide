import * as THREE from 'three';
import { getSharedWillowTextures } from '../textures/foliageTextures';
import { mergeGeometryParts, type MergePartSpec } from './mergeParts';

function smoothstep(edge0: number, edge1: number, x: number): number {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
}

function paintSolidColor(raw: THREE.BufferGeometry, colorHex: number): THREE.BufferGeometry {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    raw.dispose();
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    const c = new THREE.Color(colorHex);
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
        colors[i * 3] = c.r;
        colors[i * 3 + 1] = c.g;
        colors[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return g;
}

export interface WillowTendril {
    readonly pivot: THREE.Group;
    readonly baseRotX: number;
    readonly baseRotZ: number;
    readonly phase: number;
    readonly amp: number;
}

export interface CircleCollider {
    readonly x: number;
    readonly z: number;
    readonly r: number;
}

export interface WillowPlacement {
    readonly x: number;
    readonly z: number;
    readonly scale?: number;
    readonly seed?: number;
    readonly fullness?: number;
}

interface SharedWillowAssets {
    barkMat: THREE.MeshStandardMaterial;
    domeMat: THREE.MeshStandardMaterial;
    domeDepthMat: THREE.MeshDepthMaterial;
    lockMat: THREE.MeshStandardMaterial;
    lockDepthMat: THREE.MeshDepthMaterial;
    lockGeos: THREE.BufferGeometry[];
}

const willowWindUniform = { uTime: { value: 0 } };
let sharedAssets: SharedWillowAssets | null = null;

function createCascadeDomeGeometry(
    radius: number,
    dropHeight: number,
    lobes: number,
    seed: number,
): THREE.BufferGeometry {
    const uSegs = 28;
    const vSegs = 12;
    const positions: number[] = [];
    const uvs: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];

    const cTopSun = new THREE.Color(0xf6fbe6);
    const cMidTone = new THREE.Color(0xd2e0c4);
    const cLowTip = new THREE.Color(0x9fb392);
    const tmpC = new THREE.Color();
    const sunDir = new THREE.Vector3(0.45, 0.8, 0.38).normalize();
    const outDir = new THREE.Vector3();

    for (let iv = 0; iv <= vSegs; iv++) {
        const v = iv / vSegs;
        const shoulder = Math.sin(Math.min(1, v * 1.75) * Math.PI * 0.5);
        const flare = 1.0 + 0.1 * smoothstep(0.45, 1.0, v);

        for (let iu = 0; iu <= uSegs; iu++) {
            const uFrac = iu / uSegs;
            const u = uFrac * Math.PI * 2;

            const fluteWave = Math.sin(u * lobes + seed);
            const flute = 1.0 + 0.1 * fluteWave * smoothstep(0.12, 0.85, v);
            const r = radius * shoulder * flare * flute;

            const hemVar =
                1.0 +
                0.14 * Math.sin(u * lobes + seed) +
                0.08 * Math.cos(u * (lobes - 2) - seed * 1.4);
            const domeRise = 0.28 * dropHeight * Math.cos(Math.min(1, v * 1.35) * Math.PI * 0.5);
            const drop = dropHeight * Math.pow(v, 1.48) * hemVar;
            const y = domeRise - drop;

            positions.push(Math.cos(u) * r, y, Math.sin(u) * r);
            uvs.push(uFrac * 2.0, 1.0 - v);

            outDir.set(Math.cos(u) * 0.7, 0.75 - v * 0.65, Math.sin(u) * 0.7).normalize();
            const sunDot = Math.max(0, Math.min(1, outDir.dot(sunDir) * 0.5 + 0.5));
            const ridgeBoost = 0.93 + 0.09 * fluteWave;

            if (v < 0.45) {
                tmpC.copy(cTopSun).lerp(cMidTone, v / 0.45);
            } else {
                tmpC.copy(cMidTone).lerp(cLowTip, (v - 0.45) / 0.55);
            }
            tmpC.multiplyScalar((0.84 + 0.22 * sunDot) * ridgeBoost);
            tmpC.convertSRGBToLinear();
            colors.push(tmpC.r, tmpC.g, tmpC.b);
        }
    }

    const stride = uSegs + 1;
    for (let iv = 0; iv < vSegs; iv++) {
        for (let iu = 0; iu < uSegs; iu++) {
            const a = iv * stride + iu;
            const b = iv * stride + (iu + 1);
            const c = (iv + 1) * stride + iu;
            const d = (iv + 1) * stride + (iu + 1);
            indices.push(a, b, c);
            indices.push(b, d, c);
        }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const nAttr = geo.attributes.normal as THREE.BufferAttribute;
    const nv = new THREE.Vector3();
    for (let i = 0; i < nAttr.count; i++) {
        nv.set(nAttr.getX(i), nAttr.getY(i) + 0.34, nAttr.getZ(i)).normalize();
        nAttr.setXYZ(i, nv.x, nv.y, nv.z);
    }
    return geo;
}

function createSculptedLockGeometry(
    width: number,
    length: number,
    archOut: number,
): THREE.BufferGeometry {
    const xSegs = 2;
    const ySegs = 8;
    const positions: number[] = [];
    const uvs: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];

    const cTop = new THREE.Color(0xf6fbe6);
    const cBot = new THREE.Color(0xa7bd99);
    const tmpC = new THREE.Color();

    for (let iy = 0; iy <= ySegs; iy++) {
        const t = iy / ySegs;
        const archZ =
            archOut * Math.sin(Math.min(1, t * 1.45) * Math.PI * 0.5) + 0.08 * Math.sin(t * Math.PI);
        const dropY = 0.14 * Math.sin(t * Math.PI * 0.5) - length * Math.pow(t, 1.32);
        const widthTaper = 0.65 + 0.45 * Math.sin(t * Math.PI * 0.75);

        tmpC.copy(cTop).lerp(cBot, t);
        tmpC.convertSRGBToLinear();

        for (let ix = 0; ix <= xSegs; ix++) {
            const u = ix / xSegs;
            const sx = (u - 0.5) * width * widthTaper;
            const cupZ = -Math.abs(u - 0.5) * 0.16 * width;
            positions.push(sx, dropY, archZ + cupZ);
            uvs.push(u, 1.0 - t);
            colors.push(tmpC.r, tmpC.g, tmpC.b);
        }
    }

    const stride = xSegs + 1;
    for (let iy = 0; iy < ySegs; iy++) {
        for (let ix = 0; ix < xSegs; ix++) {
            const a = iy * stride + ix;
            const b = iy * stride + (ix + 1);
            const c = (iy + 1) * stride + ix;
            const d = (iy + 1) * stride + (ix + 1);
            indices.push(a, c, b);
            indices.push(b, c, d);
        }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
}

function getSharedWillowAssets(): SharedWillowAssets {
    if (sharedAssets) return sharedAssets;

    const textures = getSharedWillowTextures();

    const barkMat = new THREE.MeshStandardMaterial({
        map: textures.bark,
        color: 0xffffff,
        vertexColors: true,
        roughness: 0.92,
    });

    const domeMat = new THREE.MeshStandardMaterial({
        map: textures.cascade,
        color: 0xffffff,
        vertexColors: true,
        alphaTest: 0.44,
        side: THREE.DoubleSide,
        roughness: 0.84,
        metalness: 0.0,
    });

    domeMat.customProgramCacheKey = () => 'lt_willow_dome_wind_v1';
    domeMat.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = willowWindUniform.uTime;
        shader.vertexShader = `uniform float uTime;\n` + shader.vertexShader;
        shader.vertexShader = shader.vertexShader.replace(
            '#include <begin_vertex>',
            `
      #include <begin_vertex>
      float hang = clamp(1.0 - uv.y, 0.0, 1.0);
      float swayAmt = hang * hang * 0.11;
      vec4 wPos = modelMatrix * vec4(transformed, 1.0);
      transformed.x += sin(uTime * 1.45 + wPos.x * 0.7 + wPos.z * 0.5) * swayAmt;
      transformed.z += cos(uTime * 1.20 + wPos.z * 0.75) * swayAmt * 0.75;
      `,
        );
    };

    const domeDepthMat = new THREE.MeshDepthMaterial({
        depthPacking: THREE.RGBADepthPacking,
        map: textures.cascade,
        alphaTest: 0.44,
        side: THREE.DoubleSide,
    });

    const lockMat = new THREE.MeshStandardMaterial({
        map: textures.lock,
        color: 0xffffff,
        vertexColors: true,
        alphaTest: 0.46,
        side: THREE.DoubleSide,
        roughness: 0.84,
        metalness: 0.0,
    });

    lockMat.customProgramCacheKey = () => 'lt_willow_lock_wind_v1';
    lockMat.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = willowWindUniform.uTime;
        shader.vertexShader = `uniform float uTime;\n` + shader.vertexShader;
        shader.vertexShader = shader.vertexShader.replace(
            '#include <begin_vertex>',
            `
      #include <begin_vertex>
      float hang = clamp(1.0 - uv.y, 0.0, 1.0);
      float swayAmt = hang * (0.35 + 0.65 * hang) * 0.125;
      vec4 wPos = modelMatrix * vec4(transformed, 1.0);
      transformed.x += sin(uTime * 1.45 + wPos.x * 1.1 + wPos.z * 0.9) * swayAmt;
      transformed.z += cos(uTime * 1.15 + wPos.z * 1.1 - wPos.x * 0.7) * swayAmt * 0.85;
      `,
        );
    };

    const lockDepthMat = new THREE.MeshDepthMaterial({
        depthPacking: THREE.RGBADepthPacking,
        map: textures.lock,
        alphaTest: 0.46,
        side: THREE.DoubleSide,
    });

    const lockGeos = [
        createSculptedLockGeometry(0.54, 1.42, 0.34),
        createSculptedLockGeometry(0.46, 1.18, 0.28),
        createSculptedLockGeometry(0.6, 1.6, 0.38),
    ];

    sharedAssets = {
        barkMat,
        domeMat,
        domeDepthMat,
        lockMat,
        lockDepthMat,
        lockGeos,
    };
    return sharedAssets;
}

export function disposeSharedWillowAssets(): void {
    if (!sharedAssets) return;
    sharedAssets.barkMat.dispose();
    sharedAssets.domeMat.dispose();
    sharedAssets.domeDepthMat.dispose();
    sharedAssets.lockMat.dispose();
    sharedAssets.lockDepthMat.dispose();
    for (const g of sharedAssets.lockGeos) g.dispose();
    sharedAssets = null;
}

export class WeepingWillowGrove {
    public readonly group = new THREE.Group();
    public readonly colliders: CircleCollider[] = [];
    private readonly uniqueGeos: THREE.BufferGeometry[] = [];

    public addWillow(
        placement: WillowPlacement,
        getTerrainHeight: (x: number, z: number) => number,
    ): void {
        const { x, z, scale = 1.0, seed = 1.0, fullness = 1.0 } = placement;
        const assets = getSharedWillowAssets();

        const tree = new THREE.Group();
        const groundY = getTerrainHeight(x, z);
        tree.position.set(x, groundY - 0.12, z);
        tree.scale.setScalar(scale);

        const barkParts: THREE.BufferGeometry[] = [];

        // 1. Gnarled, gently twisted curved trunk with fluted bark ridges
        const leanX = Math.sin(seed * 2.9) * 0.34;
        const leanZ = Math.cos(seed * 2.3) * 0.28;
        const trunkCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(0, -0.18, 0),
            new THREE.Vector3(-leanX * 0.25, 0.65, -leanZ * 0.2),
            new THREE.Vector3(leanX * 0.55, 1.42, leanZ * 0.5),
            new THREE.Vector3(leanX, 2.15, leanZ),
        ]);
        const trunkGeo = new THREE.TubeGeometry(trunkCurve, 14, 0.23, 12, false);
        const tPosAttr = trunkGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < tPosAttr.count; i++) {
            const vx = tPosAttr.getX(i);
            const vy = tPosAttr.getY(i);
            const vz = tPosAttr.getZ(i);
            const t = Math.max(0, Math.min(1, (vy + 0.18) / 2.35));
            const center = trunkCurve.getPoint(t);
            const dx = vx - center.x;
            const dz = vz - center.z;
            const ang = Math.atan2(dz, dx);
            const flare = THREE.MathUtils.lerp(1.54, 0.64, Math.pow(t, 0.72));
            const twistFlute = 1.0 + 0.14 * Math.sin(ang * 5.0 + t * 4.5 + seed);
            tPosAttr.setXYZ(
                i,
                center.x + dx * flare * twistFlute,
                vy,
                center.z + dz * flare * twistFlute,
            );
        }
        trunkGeo.computeVertexNormals();
        barkParts.push(paintSolidColor(trunkGeo, 0xd4c3b0));

        // 4 sculpted spreading root buttresses hugging the hillside
        for (let r = 0; r < 4; r++) {
            const rAng = (r / 4) * Math.PI * 2 + seed * 0.9;
            const rootCurve = new THREE.CatmullRomCurve3([
                new THREE.Vector3(Math.cos(rAng) * 0.14, 0.4, Math.sin(rAng) * 0.14),
                new THREE.Vector3(Math.cos(rAng) * 0.4, 0.13, Math.sin(rAng) * 0.4),
                new THREE.Vector3(Math.cos(rAng) * 0.7, -0.14, Math.sin(rAng) * 0.7),
            ]);
            const rootGeo = new THREE.TubeGeometry(rootCurve, 6, 0.075, 6, false);
            barkParts.push(paintSolidColor(rootGeo, 0xd4c3b0));
        }

        // 2. Gracefully arching primary boughs
        const boughCount = fullness < 0.85 ? 3 : 4;
        interface DomeSpec {
            x: number;
            y: number;
            z: number;
            r: number;
            drop: number;
            ang: number;
            isOuter: boolean;
        }
        const domeSpecs: DomeSpec[] = [];

        for (let b = 0; b < boughCount; b++) {
            const ang = (b / boughCount) * Math.PI * 2 + seed * 1.15;
            const reach = (0.96 + 0.2 * Math.sin(seed + b * 2.1)) * (0.86 + 0.14 * fullness);
            const apexY = 2.6 + 0.2 * Math.cos(b * 1.7 + seed);

            const bCurve = new THREE.CatmullRomCurve3([
                new THREE.Vector3(leanX, 1.88, leanZ),
                new THREE.Vector3(
                    leanX + Math.cos(ang) * reach * 0.52,
                    apexY + 0.16,
                    leanZ + Math.sin(ang) * reach * 0.52,
                ),
                new THREE.Vector3(leanX + Math.cos(ang) * reach, apexY - 0.16, leanZ + Math.sin(ang) * reach),
            ]);
            const boughGeo = new THREE.TubeGeometry(bCurve, 7, 0.072, 6, false);
            barkParts.push(paintSolidColor(boughGeo, 0xd4c3b0));

            const dx = leanX + Math.cos(ang) * (reach * 0.94);
            const dz = leanZ + Math.sin(ang) * (reach * 0.94);
            const domeR = (0.76 + 0.1 * Math.sin(b * 2.3 + seed)) * (0.82 + 0.18 * fullness);
            const domeDrop = (1.38 + 0.18 * Math.cos(b * 1.9 + seed)) * (0.88 + 0.12 * fullness);

            domeSpecs.push({
                x: dx,
                y: apexY - 0.04,
                z: dz,
                r: domeR,
                drop: domeDrop,
                ang,
                isOuter: true,
            });

            if (b % 2 === 0) {
                const twigCurve = new THREE.CatmullRomCurve3([
                    new THREE.Vector3(
                        leanX + Math.cos(ang) * (reach * 0.45),
                        apexY + 0.2,
                        leanZ + Math.sin(ang) * (reach * 0.45),
                    ),
                    new THREE.Vector3(dx + Math.cos(ang) * 0.18, apexY + 0.38, dz + Math.sin(ang) * 0.18),
                    new THREE.Vector3(
                        dx + Math.cos(ang) * (domeR * 0.84),
                        apexY - 0.3,
                        dz + Math.sin(ang) * (domeR * 0.84),
                    ),
                ]);
                const twigGeo = new THREE.TubeGeometry(twigCurve, 8, 0.022, 5, false);
                barkParts.push(paintSolidColor(twigGeo, 0xaab592));
            }
        }

        // Merge trunk + roots + boughs + twigs into 1 single bark draw call
        const mergedBarkGeo = mergeGeometryParts(barkParts);
        this.uniqueGeos.push(mergedBarkGeo);
        const barkMesh = new THREE.Mesh(mergedBarkGeo, assets.barkMat);
        barkMesh.castShadow = true;
        barkMesh.receiveShadow = true;
        tree.add(barkMesh);

        // Trimmer central upper crown cascade unifying the boughs
        domeSpecs.push({
            x: leanX,
            y: 3.04,
            z: leanZ,
            r: 0.92 * (0.84 + 0.16 * fullness),
            drop: 1.28 * (0.88 + 0.12 * fullness),
            ang: 0,
            isOuter: false,
        });

        // Batch all sculpted cascade domes into 1 mesh (preserving winterFoliage)
        // and all outer 3D hanging willow lock ribbons into 1 GPU-swaying mesh!
        const domeParts: MergePartSpec[] = [];
        const lockParts: MergePartSpec[] = [];
        const tmpObj = new THREE.Object3D();

        domeSpecs.forEach((ds, dIdx) => {
            const domeGeo = createCascadeDomeGeometry(
                ds.r,
                ds.drop,
                ds.isOuter ? 6 : 7,
                seed * 2.1 + dIdx * 1.7,
            );
            domeParts.push({
                geo: domeGeo,
                matrix: new THREE.Matrix4().makeTranslation(ds.x, ds.y, ds.z),
                disposeSource: true,
            });

            const lockCount = ds.isOuter ? (fullness < 0.85 ? 2 : 3) : 4;
            for (let l = 0; l < lockCount; l++) {
                const spreadOffset = lockCount === 2 ? (l - 0.5) * 0.85 : (l - 1.0) * 0.72;
                const lAng = ds.isOuter
                    ? ds.ang + spreadOffset
                    : (l / lockCount) * Math.PI * 2 + seed * 0.8;

                const attachR = ds.r * (ds.isOuter ? 0.56 : 0.62);
                const lx = ds.x + Math.cos(lAng) * attachR;
                const lz = ds.z + Math.sin(lAng) * attachR;
                const ly = ds.y + (ds.isOuter ? 0.06 : 0.12);

                const baseRotX = -0.05;
                const baseRotZ = Math.sin(l * 2.1 + seed) * 0.04;
                const sc =
                    ((ds.isOuter ? 0.84 : 0.78) + ((l * 13 + dIdx * 7) % 5) * 0.04) *
                    (0.86 + 0.14 * fullness);

                tmpObj.position.set(lx, ly, lz);
                tmpObj.rotation.set(baseRotX, Math.atan2(Math.cos(lAng), Math.sin(lAng)), baseRotZ);
                tmpObj.scale.set(sc, sc * (0.94 + (l % 2) * 0.1), sc);
                tmpObj.updateMatrix();

                const lockGeo = assets.lockGeos[(dIdx + l) % assets.lockGeos.length]!;
                lockParts.push({
                    geo: lockGeo,
                    matrix: tmpObj.matrix.clone(),
                    disposeSource: false,
                });
            }
        });

        const mergedDomeGeo = mergeGeometryParts(domeParts);
        this.uniqueGeos.push(mergedDomeGeo);
        const domeMesh = new THREE.Mesh(mergedDomeGeo, assets.domeMat);
        domeMesh.userData.winterFoliage = true;
        domeMesh.castShadow = true;
        domeMesh.receiveShadow = true;
        domeMesh.customDepthMaterial = assets.domeDepthMat;
        tree.add(domeMesh);

        const mergedLockGeo = mergeGeometryParts(lockParts);
        this.uniqueGeos.push(mergedLockGeo);
        const lockMesh = new THREE.Mesh(mergedLockGeo, assets.lockMat);
        lockMesh.castShadow = true;
        lockMesh.receiveShadow = true;
        lockMesh.customDepthMaterial = assets.lockDepthMat;
        tree.add(lockMesh);

        this.group.add(tree);
        this.colliders.push({ x, z, r: 0.62 * scale });
    }

    public update(elapsedTime: number): void {
        willowWindUniform.uTime.value = elapsedTime;
    }

    public dispose(): void {
        for (const g of this.uniqueGeos) g.dispose();
    }
}