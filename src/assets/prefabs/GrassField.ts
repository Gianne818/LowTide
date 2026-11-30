import * as THREE from 'three';

export interface GrassSample {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}

export interface GrassFieldOptions {
    readonly samples: readonly GrassSample[];
    readonly flowerCount?: number;
    readonly grassPalette?: readonly number[];
    readonly flowerColors?: readonly number[];
}

export class GrassField {
    public readonly group = new THREE.Group();

    private readonly bladeGeo: THREE.BufferGeometry;
    private readonly grassMat: THREE.MeshStandardMaterial;
    private readonly grassInst: THREE.InstancedMesh;

    private readonly flowerGeo: THREE.BufferGeometry;
    private readonly flowerMat: THREE.MeshStandardMaterial;
    private readonly flowerInst: THREE.InstancedMesh | null = null;

    private readonly uTime = { value: 0 };
    private readonly uPlayerPos = { value: new THREE.Vector3(0, 0, 0) };

    constructor(options: GrassFieldOptions) {
        const {
            samples,
            flowerCount = 135,
            grassPalette = [0x6f9849, 0x82ab55, 0x97bb62, 0x769f50],
            flowerColors = [0xf7f2e4, 0xf2c6cc, 0xc7d9ee, 0xf4e095],
        } = options;

        this.bladeGeo = new THREE.BufferGeometry();
        const bVerts = new Float32Array([-0.042, 0.0, 0.0, 0.042, 0.0, 0.0, 0.0, 0.38, 0.0]);
        this.bladeGeo.setAttribute('position', new THREE.BufferAttribute(bVerts, 3));
        this.bladeGeo.computeVertexNormals();

        this.grassMat = new THREE.MeshStandardMaterial({
            color: 0x89b15c,
            roughness: 0.86,
            side: THREE.DoubleSide,
        });

        this.grassMat.onBeforeCompile = (shader) => {
            shader.uniforms.uTime = this.uTime;
            shader.uniforms.uPlayerPos = this.uPlayerPos;
            shader.vertexShader =
                `
        uniform float uTime;
        uniform vec3 uPlayerPos;
      ` + shader.vertexShader;
            shader.vertexShader = shader.vertexShader.replace(
                '#include <begin_vertex>',
                `
        #include <begin_vertex>
        vec4 instWorld = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float tipFactor = clamp(position.y / 0.38, 0.0, 1.0);
        float sway = sin(uTime * 1.7 + instWorld.x * 0.65 + instWorld.z * 0.55) * 0.10;
        transformed.x += sway * tipFactor * tipFactor;

        // Gently part grass outward around the Wanderer's footsteps
        vec2 toGrass = instWorld.xz - uPlayerPos.xz;
        float pDist = length(toGrass);
        if (pDist < 0.95 && pDist > 0.001) {
          float push = (1.0 - pDist / 0.95) * 0.26 * tipFactor;
          vec2 dir = toGrass / pDist;
          transformed.x += dir.x * push;
          transformed.z += dir.y * push;
          transformed.y -= push * 0.35;
        }
        `,
            );
        };

        const dummy = new THREE.Object3D();
        const tmpColor = new THREE.Color();

        this.grassInst = new THREE.InstancedMesh(this.bladeGeo, this.grassMat, samples.length);
        for (let i = 0; i < samples.length; i++) {
            const s = samples[i]!;
            dummy.position.set(s.x, s.y, s.z);
            dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
            const sc = 0.72 + Math.random() * 0.75;
            dummy.scale.set(sc, sc * (0.85 + Math.random() * 0.45), sc);
            dummy.updateMatrix();
            this.grassInst.setMatrixAt(i, dummy.matrix);
            tmpColor.setHex(grassPalette[i % grassPalette.length]!);
            this.grassInst.setColorAt(i, tmpColor);
        }
        this.grassInst.instanceMatrix.needsUpdate = true;
        if (this.grassInst.instanceColor) this.grassInst.instanceColor.needsUpdate = true;
        this.group.add(this.grassInst);

        // Tiny pastel wildflowers scattered among the tall grass
        this.flowerGeo = new THREE.SphereGeometry(0.055, 6, 5);
        this.flowerMat = new THREE.MeshStandardMaterial({ roughness: 0.75 });

        if (samples.length > 0 && flowerCount > 0) {
            this.flowerInst = new THREE.InstancedMesh(this.flowerGeo, this.flowerMat, flowerCount);
            for (let i = 0; i < flowerCount; i++) {
                const s = samples[Math.floor((i * 17) % samples.length)]!;
                dummy.position.set(s.x, s.y + 0.3 + Math.random() * 0.12, s.z);
                dummy.rotation.set(0, 0, 0);
                dummy.scale.set(1.0, 0.7, 1.0);
                dummy.updateMatrix();
                this.flowerInst.setMatrixAt(i, dummy.matrix);
                tmpColor.setHex(flowerColors[i % flowerColors.length]!);
                this.flowerInst.setColorAt(i, tmpColor);
            }
            this.flowerInst.instanceMatrix.needsUpdate = true;
            if (this.flowerInst.instanceColor) this.flowerInst.instanceColor.needsUpdate = true;
            this.group.add(this.flowerInst);
        }
    }

    public update(elapsedTime: number, playerPos: THREE.Vector3): void {
        this.uTime.value = elapsedTime;
        this.uPlayerPos.value.copy(playerPos);
    }

    public dispose(): void {
        this.grassInst.dispose();
        this.flowerInst?.dispose();
        this.bladeGeo.dispose();
        this.grassMat.dispose();
        this.flowerGeo.dispose();
        this.flowerMat.dispose();
    }
}