import * as THREE from 'three';
import type { FogClearPoint } from '../assets/prefabs/MistField';
import type { DynamicLightSink, ZoneInstance } from '../zones/ZoneTypes';

interface ActiveWisp {
    readonly id: string;
    readonly variant: number; // 0 = Soul, 1 = Ember
    x: number;
    y: number;
    z: number;
    baseX: number;
    baseY: number;
    baseZ: number;
    groundY: number;
    phase: number;
    absorbing: boolean;
    absorbT: number;
    startX: number;
    startY: number;
    startZ: number;
}

interface OfferingFlightWisp {
    startX: number;
    startY: number;
    startZ: number;
    endX: number;
    endY: number;
    endZ: number;
    delay: number;
    elapsed: number;
    duration: number;
    arc: number;
    phase: number;
}

interface WispLightState {
    x: number;
    y: number;
    z: number;
    color: number;
    intensity: number;
}

interface WispLightCandidate {
    x: number;
    y: number;
    z: number;
    variant: number;
    distSq: number;
}

interface MutableFogClearPoint {
    x: number;
    z: number;
    strength: number;
    cool: boolean;
}

const MAX_WISPS = 32;
const SPARKS_PER_WISP = 3;
const MAX_SPARKS = MAX_WISPS * SPARKS_PER_WISP;
const WISP_LIGHT_POOL = 4;
const MAGNET_RADIUS = 1.45;
const ABSORB_DURATION = 0.42;

function createSoulFlameGeometry(radiusScale = 1, heightScale = 1): THREE.BufferGeometry {
    const pts = [
        new THREE.Vector2(0.0, -0.065 * heightScale),
        new THREE.Vector2(0.034 * radiusScale, -0.055 * heightScale),
        new THREE.Vector2(0.054 * radiusScale, -0.015 * heightScale),
        new THREE.Vector2(0.048 * radiusScale, 0.035 * heightScale),
        new THREE.Vector2(0.032 * radiusScale, 0.085 * heightScale),
        new THREE.Vector2(0.016 * radiusScale, 0.135 * heightScale),
        new THREE.Vector2(0.005 * radiusScale, 0.175 * heightScale),
        new THREE.Vector2(0.0, 0.205 * heightScale),
    ];
    const geo = new THREE.LatheGeometry(pts, 14);
    geo.computeVertexNormals();
    return geo;
}

export class ForestWispSystem {
    private readonly scene: THREE.Scene;
    private readonly onCollect: (wispId: string) => void;

    private readonly coreGeo: THREE.BufferGeometry;
    private readonly coreMat: THREE.ShaderMaterial;
    private readonly coreMesh: THREE.InstancedMesh;

    private readonly mantleGeo: THREE.BufferGeometry;
    private readonly mantleMat: THREE.ShaderMaterial;
    private readonly mantleMesh: THREE.InstancedMesh;

    private readonly haloGeo: THREE.BufferGeometry;
    private readonly haloMat: THREE.ShaderMaterial;
    private readonly haloMesh: THREE.InstancedMesh;

    private readonly groundGeo: THREE.BufferGeometry;
    private readonly groundMat: THREE.ShaderMaterial;
    private readonly groundMesh: THREE.InstancedMesh;

    private readonly sparkGeo: THREE.OctahedronGeometry;
    private readonly sparkMat: THREE.MeshBasicMaterial;
    private readonly sparkMesh: THREE.InstancedMesh;

    private readonly lightStates: WispLightState[] = Array.from({ length: WISP_LIGHT_POOL }, () => ({
        x: 0,
        y: -100,
        z: 0,
        color: 0x42f5cb,
        intensity: 0,
    }));

    private readonly corePhases = new Float32Array(MAX_WISPS);
    private readonly coreVariants = new Float32Array(MAX_WISPS);
    private readonly corePhaseAttr: THREE.InstancedBufferAttribute;
    private readonly coreVariantAttr: THREE.InstancedBufferAttribute;
    private readonly mantlePhaseAttr: THREE.InstancedBufferAttribute;
    private readonly mantleVariantAttr: THREE.InstancedBufferAttribute;
    private readonly haloPhaseAttr: THREE.InstancedBufferAttribute;
    private readonly haloVariantAttr: THREE.InstancedBufferAttribute;
    private readonly groundPhaseAttr: THREE.InstancedBufferAttribute;
    private readonly groundVariantAttr: THREE.InstancedBufferAttribute;

    private readonly dummy = new THREE.Object3D();
    private readonly uTime = { value: 0 };

    private readonly wisps: ActiveWisp[] = [];
    private readonly flights: OfferingFlightWisp[] = [];
    private readonly fogClearPoints: MutableFogClearPoint[] = [];
    private readonly fogClearPool: MutableFogClearPoint[] = Array.from({ length: MAX_WISPS }, () => ({
        x: 0,
        z: 0,
        strength: 0.45,
        cool: true,
    }));
    private readonly activeCandidates: WispLightCandidate[] = Array.from({ length: MAX_WISPS }, () => ({
        x: 0,
        y: 0,
        z: 0,
        variant: 0,
        distSq: 0,
    }));
    private dormantCleared = true;

    constructor(scene: THREE.Scene, onCollect: (wispId: string) => void) {
        this.scene = scene;
        this.onCollect = onCollect;

        // 1. Inner core
        this.coreGeo = createSoulFlameGeometry(0.85, 0.85);
        this.corePhaseAttr = new THREE.InstancedBufferAttribute(this.corePhases, 1);
        this.coreVariantAttr = new THREE.InstancedBufferAttribute(this.coreVariants, 1);
        this.coreGeo.setAttribute('aPhase', this.corePhaseAttr);
        this.coreGeo.setAttribute('aVariant', this.coreVariantAttr);

        this.coreMat = new THREE.ShaderMaterial({
            uniforms: { uTime: this.uTime },
            vertexShader: `
                attribute float aPhase;
                attribute float aVariant;
                uniform float uTime;
                varying float vHeight;
                varying float vVariant;
                varying float vPhase;

                void main() {
                    float h = clamp((position.y + 0.065) / 0.27, 0.0, 1.0);
                    vHeight = h;
                    vVariant = aVariant;
                    vPhase = aPhase;

                    vec3 pos = position;
                    // Ember dances rapidly; Soul sways calmly
                    float speed = mix(2.6, 7.8, aVariant);
                    float curl = h * h;
                    pos.x += sin(uTime * speed + aPhase - h * 4.2) * mix(0.025, 0.055, aVariant) * curl;
                    pos.z += cos(uTime * (speed * 0.9) + aPhase * 1.3 - h * 3.6) * mix(0.025, 0.055, aVariant) * curl;
                    float stretch = 1.0 + sin(uTime * (speed * 1.4) + aPhase) * mix(0.05, 0.16, aVariant) * h;
                    pos.y *= stretch;

                    vec4 wp = vec4(pos, 1.0);
                    #ifdef USE_INSTANCING
                        wp = instanceMatrix * wp;
                    #endif
                    gl_Position = projectionMatrix * modelViewMatrix * wp;
                }
            `,
            fragmentShader: `
                uniform float uTime;
                varying float vHeight;
                varying float vVariant;
                varying float vPhase;

                void main() {
                    // Soul: Pale pearl into mystical jade mint
                    vec3 soulHeart = vec3(0.86, 1.0, 0.93);
                    vec3 soulTip = vec3(0.18, 0.92, 0.68);

                    // Ember: Incandescent pale core into energetic electric cyan
                    vec3 emberHeart = vec3(1.0, 0.98, 0.90);
                    vec3 emberTip = vec3(0.05, 0.74, 1.0);

                    vec3 heart = mix(soulHeart, emberHeart, vVariant);
                    vec3 tip = mix(soulTip, emberTip, vVariant);
                    vec3 col = mix(heart, tip, pow(vHeight, 0.68));

                    float flickerSpeed = mix(5.5, 14.0, vVariant);
                    float flicker = 0.93 + 0.07 * sin(uTime * flickerSpeed + vPhase * 2.5);
                    float alpha = smoothstep(1.0, 0.82, vHeight) * 0.98;
                    gl_FragColor = vec4(col * flicker, alpha);
                }
            `,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
        });
        this.coreMesh = new THREE.InstancedMesh(this.coreGeo, this.coreMat, MAX_WISPS);
        this.coreMesh.frustumCulled = false;
        this.coreMesh.renderOrder = 7;

        // 2. Translucent outer flame mantle
        this.mantleGeo = createSoulFlameGeometry(1.42, 1.25);
        this.mantlePhaseAttr = new THREE.InstancedBufferAttribute(this.corePhases, 1);
        this.mantleVariantAttr = new THREE.InstancedBufferAttribute(this.coreVariants, 1);
        this.mantleGeo.setAttribute('aPhase', this.mantlePhaseAttr);
        this.mantleGeo.setAttribute('aVariant', this.mantleVariantAttr);

        this.mantleMat = new THREE.ShaderMaterial({
            uniforms: { uTime: this.uTime },
            vertexShader: `
                attribute float aPhase;
                attribute float aVariant;
                uniform float uTime;
                varying float vHeight;
                varying float vVariant;
                varying float vFresnel;
                varying float vPhase;

                void main() {
                    float h = clamp((position.y + 0.08) / 0.35, 0.0, 1.0);
                    vHeight = h;
                    vVariant = aVariant;
                    vPhase = aPhase;

                    vec3 pos = position;
                    float speed = mix(2.4, 7.2, aVariant);
                    float curl = h * h;
                    pos.x += sin(uTime * speed + aPhase * 1.15 - h * 4.6) * mix(0.045, 0.085, aVariant) * curl;
                    pos.z += cos(uTime * (speed * 0.85) + aPhase * 0.85 - h * 3.8) * mix(0.045, 0.085, aVariant) * curl;
                    float breathe = 1.0 + sin(uTime * mix(3.5, 8.0, aVariant) + aPhase + h * 2.8) * mix(0.06, 0.14, aVariant);
                    pos.xz *= breathe;

                    vec4 localPos = vec4(pos, 1.0);
                    vec3 worldNormal = normal;
                    #ifdef USE_INSTANCING
                        localPos = instanceMatrix * localPos;
                        worldNormal = mat3(instanceMatrix) * worldNormal;
                    #endif
                    vec4 mvPos = modelViewMatrix * localPos;
                    vec3 viewN = normalize(normalMatrix * worldNormal);
                    vec3 viewDir = normalize(-mvPos.xyz);
                    vFresnel = pow(1.0 - abs(dot(viewN, viewDir)), 1.55);

                    gl_Position = projectionMatrix * mvPos;
                }
            `,
            fragmentShader: `
                uniform float uTime;
                varying float vHeight;
                varying float vVariant;
                varying float vFresnel;
                varying float vPhase;

                void main() {
                    // Soul: Luminous sea-green fading into deep aquatic emerald
                    vec3 soulCol = mix(vec3(0.18, 0.94, 0.72), vec3(0.03, 0.52, 0.54), vHeight);

                    // Ember: Electric azure flame fading into violet-indigo edge
                    vec3 emberCol = mix(vec3(0.20, 0.84, 1.0), vec3(0.25, 0.28, 0.96), vHeight);

                    vec3 col = mix(soulCol, emberCol, vVariant);

                    float waveFreq = mix(5.0, 12.0, vVariant);
                    float wispWave = 0.84 + 0.16 * sin(uTime * waveFreq - vHeight * 7.5 + vPhase);
                    float bodyMask = smoothstep(1.0, 0.15, vHeight);
                    float alpha = (0.24 + vFresnel * 0.58) * bodyMask * wispWave;
                    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.82));
                }
            `,
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            forceSinglePass: true,
            blending: THREE.AdditiveBlending,
        });
        this.mantleMesh = new THREE.InstancedMesh(this.mantleGeo, this.mantleMat, MAX_WISPS);
        this.mantleMesh.frustumCulled = false;
        this.mantleMesh.renderOrder = 6;

        // 3. Compact radial bloom halo billboard
        this.haloGeo = new THREE.PlaneGeometry(1, 1);
        this.haloPhaseAttr = new THREE.InstancedBufferAttribute(this.corePhases, 1);
        this.haloVariantAttr = new THREE.InstancedBufferAttribute(this.coreVariants, 1);
        this.haloGeo.setAttribute('aPhase', this.haloPhaseAttr);
        this.haloGeo.setAttribute('aVariant', this.haloVariantAttr);

        this.haloMat = new THREE.ShaderMaterial({
            uniforms: { uTime: this.uTime },
            vertexShader: `
                attribute float aPhase;
                attribute float aVariant;
                uniform float uTime;
                varying vec2 vUv;
                varying float vVariant;
                varying float vPulse;

                void main() {
                    vUv = uv;
                    vVariant = aVariant;
                    float pSpeed = mix(2.8, 7.5, aVariant);
                    vPulse = 0.86 + 0.14 * sin(uTime * pSpeed + aPhase);

                    vec4 center = vec4(0.0, 0.04, 0.0, 1.0);
                    float instScale = 1.0;
                    #ifdef USE_INSTANCING
                        center = instanceMatrix * center;
                        instScale = length((instanceMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
                    #endif
                    vec3 worldCenter = (modelMatrix * center).xyz;
                    vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
                    vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
                    float size = 0.44 * instScale * vPulse;
                    vec3 wp = worldCenter + camRight * (position.x * size) + camUp * (position.y * size);
                    gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
                }
            `,
            fragmentShader: `
                varying vec2 vUv;
                varying float vVariant;
                varying float vPulse;

                void main() {
                    float d = length((vUv - vec2(0.5)) * 2.0);
                    if (d >= 1.0) discard;
                    float falloff = pow(1.0 - d, 2.5);
                    vec3 col = mix(vec3(0.18, 0.92, 0.72), vec3(0.24, 0.85, 1.0), vVariant);
                    gl_FragColor = vec4(col, falloff * 0.46 * vPulse);
                }
            `,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
        });
        this.haloMesh = new THREE.InstancedMesh(this.haloGeo, this.haloMat, MAX_WISPS);
        this.haloMesh.frustumCulled = false;
        this.haloMesh.renderOrder = 5;

        // 4. Ground-glow illumination puddle (illuminates terrain under each wisp)
        this.groundGeo = new THREE.PlaneGeometry(1, 1);
        this.groundGeo.rotateX(-Math.PI / 2);
        this.groundPhaseAttr = new THREE.InstancedBufferAttribute(this.corePhases, 1);
        this.groundVariantAttr = new THREE.InstancedBufferAttribute(this.coreVariants, 1);
        this.groundGeo.setAttribute('aPhase', this.groundPhaseAttr);
        this.groundGeo.setAttribute('aVariant', this.groundVariantAttr);

        this.groundMat = new THREE.ShaderMaterial({
            uniforms: { uTime: this.uTime },
            vertexShader: `
                attribute float aPhase;
                attribute float aVariant;
                uniform float uTime;
                varying vec2 vUv;
                varying float vVariant;
                varying float vGlow;

                void main() {
                    vUv = uv;
                    vVariant = aVariant;
                    float pSpeed = mix(2.6, 6.5, aVariant);
                    vGlow = 0.84 + 0.16 * sin(uTime * pSpeed + aPhase);

                    vec4 wp = vec4(position, 1.0);
                    #ifdef USE_INSTANCING
                        wp = instanceMatrix * wp;
                    #endif
                    gl_Position = projectionMatrix * modelViewMatrix * wp;
                }
            `,
            fragmentShader: `
                varying vec2 vUv;
                varying float vVariant;
                varying float vGlow;

                void main() {
                    float d = length((vUv - vec2(0.5)) * 2.0);
                    if (d >= 1.0) discard;
                    float falloff = pow(1.0 - d, 2.8);
                    vec3 col = mix(vec3(0.16, 0.88, 0.68), vec3(0.18, 0.76, 1.0), vVariant);
                    gl_FragColor = vec4(col, falloff * 0.38 * vGlow);
                }
            `,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
        });
        this.groundMesh = new THREE.InstancedMesh(this.groundGeo, this.groundMat, MAX_WISPS);
        this.groundMesh.frustumCulled = false;
        this.groundMesh.renderOrder = 4;

        // 5. Rising micro-spark embers
        this.sparkGeo = new THREE.OctahedronGeometry(0.016, 0);
        this.sparkMat = new THREE.MeshBasicMaterial({
            color: 0xaefef0,
            transparent: true,
            opacity: 0.85,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
        });
        this.sparkMesh = new THREE.InstancedMesh(this.sparkGeo, this.sparkMat, MAX_SPARKS);
        this.sparkMesh.frustumCulled = false;
        this.sparkMesh.renderOrder = 7;

        this.scene.add(this.groundMesh, this.haloMesh, this.mantleMesh, this.coreMesh, this.sparkMesh);
        this.resetInstances();
    }

    private resetInstances(): void {
        this.dummy.position.set(0, 0, 0);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        for (let i = 0; i < MAX_WISPS; i++) {
            this.coreMesh.setMatrixAt(i, this.dummy.matrix);
            this.mantleMesh.setMatrixAt(i, this.dummy.matrix);
            this.haloMesh.setMatrixAt(i, this.dummy.matrix);
            this.groundMesh.setMatrixAt(i, this.dummy.matrix);
        }
        for (let i = 0; i < MAX_SPARKS; i++) {
            this.sparkMesh.setMatrixAt(i, this.dummy.matrix);
        }
        this.coreMesh.instanceMatrix.needsUpdate = true;
        this.mantleMesh.instanceMatrix.needsUpdate = true;
        this.haloMesh.instanceMatrix.needsUpdate = true;
        this.groundMesh.instanceMatrix.needsUpdate = true;
        this.sparkMesh.instanceMatrix.needsUpdate = true;
        for (const l of this.lightStates) l.intensity = 0;
    }

    public loadForZone(
        zone: ZoneInstance,
        collectedIds: ReadonlySet<string>,
        enabled = true,
    ): void {
        this.wisps.length = 0;
        this.flights.length = 0;
        this.fogClearPoints.length = 0;
        this.resetInstances();
        this.dormantCleared = true;

        if (!enabled) return;
        // Spawner prefabs placed via Scene Editor
        if (!zone.wispSpots || zone.wispSpots.length === 0) return;
        for (let i = 0; i < zone.wispSpots.length; i++) {
            const spot = zone.wispSpots[i]!;
            const persistentId = `${zone.id}:${spot.id}`;
            if (collectedIds.has(persistentId)) continue;
            const groundY = zone.navigation.getTerrainHeight(spot.x, spot.z);
            this.wisps.push({
                id: persistentId,
                variant: spot.variant === 'Ember' ? 1 : 0,
                x: spot.x,
                y: spot.y,
                z: spot.z,
                baseX: spot.x,
                baseY: spot.y,
                baseZ: spot.z,
                groundY,
                phase: i * 1.7 + 0.5,
                absorbing: false,
                absorbT: 0,
                startX: spot.x,
                startY: spot.y,
                startZ: spot.z,
            });
        }
        if (this.wisps.length > 0) {
            this.dormantCleared = false;
        }
    }

    public launchShrineOffering(
        playerPos: THREE.Vector3,
        shrinePos: THREE.Vector3,
        count: number,
    ): void {
        const clamped = Math.min(8, Math.max(1, count));
        for (let i = 0; i < clamped; i++) {
            this.flights.push({
                startX: playerPos.x + (Math.random() - 0.5) * 0.4,
                startY: playerPos.y + 0.75,
                startZ: playerPos.z + (Math.random() - 0.5) * 0.4,
                endX: shrinePos.x,
                endY: shrinePos.y + 0.72,
                endZ: shrinePos.z + 0.2,
                delay: i * 0.14,
                elapsed: 0,
                duration: 0.95,
                arc: (i % 2 === 0 ? 1 : -1) * (0.35 + Math.random() * 0.35),
                phase: i * 1.9,
            });
        }
        if (this.flights.length > 0) {
            this.dormantCleared = false;
        }
    }

    public getFogClearPoints(): readonly FogClearPoint[] {
        return this.fogClearPoints;
    }

    public emitDynamicLights(sink: DynamicLightSink): void {
        for (let i = 0; i < this.lightStates.length; i++) {
            const l = this.lightStates[i]!;
            if (l.intensity > 0.01) {
                sink(l.x, l.y, l.z, l.color, 4.2, l.intensity, false, 0);
            }
        }
    }

    private writeWispInstance(
        idx: number,
        sparkStart: number,
        x: number,
        y: number,
        z: number,
        groundY: number,
        scale: number,
        phase: number,
        variant: number,
        elapsedTime: number,
    ): void {
        this.corePhases[idx] = phase;
        this.coreVariants[idx] = variant;

        this.dummy.position.set(x, y, z);
        this.dummy.rotation.set(0, elapsedTime * (variant > 0.5 ? 1.2 : 0.5) + phase, 0);
        this.dummy.scale.setScalar(scale);
        this.dummy.updateMatrix();
        this.coreMesh.setMatrixAt(idx, this.dummy.matrix);
        this.mantleMesh.setMatrixAt(idx, this.dummy.matrix);
        this.haloMesh.setMatrixAt(idx, this.dummy.matrix);

        // Ground illumination puddle
        const heightAboveGround = Math.max(0.1, y - groundY);
        const groundRadius = Math.max(0.3, Math.min(1.8, (0.85 + heightAboveGround * 0.5) * scale));
        this.dummy.position.set(x, groundY + 0.035, z);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(groundRadius, groundRadius, groundRadius);
        this.dummy.updateMatrix();
        this.groundMesh.setMatrixAt(idx, this.dummy.matrix);

        // Rising spiral embers
        const riseSpeed = variant > 0.5 ? 1.2 : 0.65;
        for (let s = 0; s < SPARKS_PER_WISP; s++) {
            const spIdx = sparkStart + s;
            if (spIdx >= MAX_SPARKS) break;
            const cycle = (elapsedTime * riseSpeed + phase * 0.35 + s / SPARKS_PER_WISP) % 1;
            const ang = phase + s * 2.094 + cycle * (variant > 0.5 ? 6.2 : 3.8);
            const rad = (0.025 + cycle * 0.09) * scale;
            const sy = y + (0.02 + cycle * 0.35) * scale;
            const spScale = Math.sin(cycle * Math.PI) * scale * (0.65 + 0.35 * (s % 2));
            this.dummy.position.set(x + Math.cos(ang) * rad, sy, z + Math.sin(ang) * rad);
            this.dummy.rotation.set(ang, ang * 1.4, 0);
            this.dummy.scale.setScalar(Math.max(0.001, spScale));
            this.dummy.updateMatrix();
            this.sparkMesh.setMatrixAt(spIdx, this.dummy.matrix);
        }
    }

    public update(
        dt: number,
        elapsedTime: number,
        playerPos: THREE.Vector3,
        canCollect: boolean,
    ): void {
        if (this.wisps.length === 0 && this.flights.length === 0) {
            if (!this.dormantCleared) {
                this.fogClearPoints.length = 0;
                this.resetInstances();
                this.dormantCleared = true;
            }
            return;
        }
        this.dormantCleared = false;

        this.uTime.value = elapsedTime;
        let idx = 0;
        let sparkIdx = 0;
        let candidateCount = 0;
        this.fogClearPoints.length = 0;

        for (let i = this.wisps.length - 1; i >= 0; i--) {
            const w = this.wisps[i]!;
            if (!w.absorbing && canCollect) {
                if (Math.hypot(playerPos.x - w.x, playerPos.z - w.z) <= MAGNET_RADIUS) {
                    w.absorbing = true;
                    w.absorbT = 0;
                    w.startX = w.x;
                    w.startY = w.y;
                    w.startZ = w.z;
                }
            }
            if (w.absorbing) {
                w.absorbT += dt / ABSORB_DURATION;
                if (w.absorbT >= 1) {
                    this.wisps.splice(i, 1);
                    this.onCollect(w.id);
                    continue;
                }
                const ease = w.absorbT * w.absorbT;
                w.x = THREE.MathUtils.lerp(w.startX, playerPos.x, ease);
                w.y =
                    THREE.MathUtils.lerp(w.startY, playerPos.y + 0.85, ease) +
                    Math.sin(w.absorbT * Math.PI) * 0.25;
                w.z = THREE.MathUtils.lerp(w.startZ, playerPos.z, ease);
            } else {
                const hoverSpeed = w.variant > 0.5 ? 2.2 : 1.35;
                w.x = w.baseX + Math.sin(elapsedTime * hoverSpeed + w.phase) * (w.variant > 0.5 ? 0.22 : 0.16);
                w.y = w.baseY + Math.sin(elapsedTime * (hoverSpeed * 1.5) + w.phase) * 0.09;
                w.z = w.baseZ + Math.cos(elapsedTime * (hoverSpeed * 0.9) + w.phase) * (w.variant > 0.5 ? 0.22 : 0.16);
            }

            if (idx < MAX_WISPS) {
                const scale = w.absorbing
                    ? Math.max(0.05, (1 - w.absorbT * 0.85) * 0.68)
                    : 0.68 + 0.08 * Math.sin(elapsedTime * 3.2 + w.phase);

                this.writeWispInstance(
                    idx,
                    sparkIdx,
                    w.x,
                    w.y,
                    w.z,
                    w.groundY,
                    scale,
                    w.phase,
                    w.variant,
                    elapsedTime,
                );
                const fc = this.fogClearPool[idx]!;
                fc.x = w.x;
                fc.z = w.z;
                fc.strength = 0.45;
                fc.cool = true;
                this.fogClearPoints.push(fc);

                const dx = w.x - playerPos.x;
                const dz = w.z - playerPos.z;
                const cand = this.activeCandidates[candidateCount++]!;
                cand.x = w.x;
                cand.y = w.y;
                cand.z = w.z;
                cand.variant = w.variant;
                cand.distSq = dx * dx + dz * dz;

                idx++;
                sparkIdx += SPARKS_PER_WISP;
            }
        }

        // Offering flight animations to shrine
        for (let i = this.flights.length - 1; i >= 0; i--) {
            const f = this.flights[i]!;
            f.elapsed += dt;
            if (f.elapsed < f.delay) continue;
            const p = (f.elapsed - f.delay) / f.duration;
            if (p >= 1) {
                this.flights.splice(i, 1);
                continue;
            }
            const e = p * p * (3 - 2 * p);
            const fx = THREE.MathUtils.lerp(f.startX, f.endX, e) + Math.sin(p * Math.PI) * f.arc;
            const fy = THREE.MathUtils.lerp(f.startY, f.endY, e) + Math.sin(p * Math.PI) * 0.45;
            const fz = THREE.MathUtils.lerp(f.startZ, f.endZ, e) + Math.cos(p * Math.PI) * f.arc * 0.35;
            if (idx < MAX_WISPS) {
                const s = Math.max(0.05, Math.sin(p * Math.PI) * 0.75);
                this.writeWispInstance(idx, sparkIdx, fx, fy, fz, fy - 0.5, s, f.phase, 1, elapsedTime);
                idx++;
                sparkIdx += SPARKS_PER_WISP;
            }
        }

        // Assign virtual wisp light slots to nearest wisps (zero-alloc partial selection)
        const poolCount = Math.min(this.lightStates.length, candidateCount);
        for (let l = 0; l < poolCount; l++) {
            let minIdx = l;
            let minDist = this.activeCandidates[l]!.distSq;
            for (let j = l + 1; j < candidateCount; j++) {
                const d = this.activeCandidates[j]!.distSq;
                if (d < minDist) {
                    minDist = d;
                    minIdx = j;
                }
            }
            if (minIdx !== l) {
                const tmp = this.activeCandidates[l]!;
                this.activeCandidates[l] = this.activeCandidates[minIdx]!;
                this.activeCandidates[minIdx] = tmp;
            }
        }
        for (let l = 0; l < this.lightStates.length; l++) {
            const state = this.lightStates[l]!;
            const c = l < candidateCount ? this.activeCandidates[l] : undefined;
            if (c && c.distSq < 400) {
                state.x = c.x;
                state.y = c.y;
                state.z = c.z;
                state.color = c.variant > 0.5 ? 0x22c55e : 0x38bdf8;
                state.intensity = THREE.MathUtils.lerp(state.intensity, 1.85, dt * 6.0);
            } else {
                state.intensity = THREE.MathUtils.lerp(state.intensity, 0, dt * 6.0);
            }
        }

        // Hide unused instanced slots
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        while (idx < MAX_WISPS) {
            this.coreMesh.setMatrixAt(idx, this.dummy.matrix);
            this.mantleMesh.setMatrixAt(idx, this.dummy.matrix);
            this.haloMesh.setMatrixAt(idx, this.dummy.matrix);
            this.groundMesh.setMatrixAt(idx, this.dummy.matrix);
            idx++;
        }
        while (sparkIdx < MAX_SPARKS) {
            this.sparkMesh.setMatrixAt(sparkIdx, this.dummy.matrix);
            sparkIdx++;
        }

        this.coreMesh.instanceMatrix.needsUpdate = true;
        this.mantleMesh.instanceMatrix.needsUpdate = true;
        this.haloMesh.instanceMatrix.needsUpdate = true;
        this.groundMesh.instanceMatrix.needsUpdate = true;
        this.sparkMesh.instanceMatrix.needsUpdate = true;
        this.corePhaseAttr.needsUpdate = true;
        this.coreVariantAttr.needsUpdate = true;
        this.mantlePhaseAttr.needsUpdate = true;
        this.mantleVariantAttr.needsUpdate = true;
        this.haloPhaseAttr.needsUpdate = true;
        this.haloVariantAttr.needsUpdate = true;
        this.groundPhaseAttr.needsUpdate = true;
        this.groundVariantAttr.needsUpdate = true;
    }

    public dispose(): void {
        this.scene.remove(
            this.groundMesh,
            this.haloMesh,
            this.mantleMesh,
            this.coreMesh,
            this.sparkMesh,
        );
        this.coreGeo.dispose();
        this.coreMat.dispose();
        this.mantleGeo.dispose();
        this.mantleMat.dispose();
        this.haloGeo.dispose();
        this.haloMat.dispose();
        this.groundGeo.dispose();
        this.groundMat.dispose();
        this.sparkGeo.dispose();
        this.sparkMat.dispose();
    }
}