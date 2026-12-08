import * as THREE from 'three';
import type { DynamicLightSink } from '../../zones/ZoneTypes';

const WAKE_NODE_COUNT = 10;
const FORWARD_NODE_COUNT = 6;
const WAKE_LIFETIME = 2.4;

const activeMinnowInstances = new Set<CurrentMinnows>();
let sharedRibbonTex: THREE.CanvasTexture | null = null;
let sharedMinnowGeo: THREE.BufferGeometry | null = null;

function getSharedRibbonTexture(): THREE.CanvasTexture {
    if (!sharedRibbonTex) sharedRibbonTex = buildStreamRibbonTexture();
    return sharedRibbonTex;
}

function getSharedMinnowGeometry(): THREE.BufferGeometry {
    if (!sharedMinnowGeo) sharedMinnowGeo = createMinnowGeometry();
    return sharedMinnowGeo;
}

function smoothOpenWaypoints(
    raw: readonly (readonly [number, number])[],
): THREE.Vector3[] {
    const clean: [number, number][] = [];
    for (const pt of raw) {
        if (
            clean.length === 0 ||
            Math.hypot(pt[0] - clean[clean.length - 1]![0], pt[1] - clean[clean.length - 1]![1]) >= 0.35
        ) {
            clean.push([pt[0], pt[1]]);
        }
    }
    if (clean.length < 2) return raw.map(([x, z]) => new THREE.Vector3(x, 0, z));
    if (clean.length === 2) return clean.map(([x, z]) => new THREE.Vector3(x, 0, z));

    const out: THREE.Vector3[] = [new THREE.Vector3(clean[0]![0], 0, clean[0]![1])];
    for (let i = 0; i < clean.length - 1; i++) {
        const [x0, z0] = clean[i]!;
        const [x1, z1] = clean[i + 1]!;
        if (i > 0) out.push(new THREE.Vector3(x0 * 0.75 + x1 * 0.25, 0, z0 * 0.75 + z1 * 0.25));
        if (i < clean.length - 2) {
            out.push(new THREE.Vector3(x0 * 0.25 + x1 * 0.75, 0, z0 * 0.25 + z1 * 0.75));
        }
    }
    const last = clean[clean.length - 1]!;
    out.push(new THREE.Vector3(last[0], 0, last[1]));
    return out;
}

export interface CurrentSample {
    readonly tangentX: number;
    readonly tangentZ: number;
    readonly strength: number;
    readonly entered: boolean;
}

export interface CurrentMinnowsOptions {
    readonly waypoints: readonly (readonly [x: number, z: number])[];
    readonly count?: number;
    readonly streamWidth?: number;
    readonly speed?: number;
    readonly closed?: boolean;
}

interface MinnowState {
    t: number;
    readonly speedMult: number;
    readonly lateralOffset: number;
    readonly depthOffset: number;
    readonly phase: number;
    readonly scale: number;
}

interface WakeNode {
    x: number;
    z: number;
    age: number;
    intensity: number;
}

function buildStreamRibbonTexture(): THREE.CanvasTexture {
    const w = 256;
    const h = 64;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, w, h);

    // Soft lateral fade so edges melt seamlessly into the water
    const edgeGrad = ctx.createLinearGradient(0, 0, 0, h);
    edgeGrad.addColorStop(0.0, 'rgba(130, 218, 255, 0.0)');
    edgeGrad.addColorStop(0.28, 'rgba(145, 225, 255, 0.22)');
    edgeGrad.addColorStop(0.5, 'rgba(185, 240, 255, 0.36)');
    edgeGrad.addColorStop(0.72, 'rgba(145, 225, 255, 0.22)');
    edgeGrad.addColorStop(1.0, 'rgba(130, 218, 255, 0.0)');
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(0, 0, w, h);

    // Painterly flowing current streaks
    const streaks = [
        { x: 18, y: 20, len: 74, thick: 3.5, alpha: 0.55 },
        { x: 132, y: 40, len: 86, thick: 4.0, alpha: 0.6 },
        { x: 66, y: 32, len: 94, thick: 4.5, alpha: 0.68 },
        { x: 196, y: 24, len: 52, thick: 3.0, alpha: 0.48 },
    ];
    for (const s of streaks) {
        const g = ctx.createLinearGradient(s.x, 0, s.x + s.len, 0);
        g.addColorStop(0.0, 'rgba(210, 246, 255, 0.0)');
        g.addColorStop(0.45, `rgba(210, 246, 255, ${s.alpha})`);
        g.addColorStop(1.0, 'rgba(210, 246, 255, 0.0)');
        ctx.strokeStyle = g;
        ctx.lineWidth = s.thick;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.quadraticCurveTo(s.x + s.len * 0.5, s.y + 4, s.x + s.len, s.y);
        ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.repeat.set(9, 1);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

function createMinnowGeometry(): THREE.BufferGeometry {
    // Slender stylized fish silhouette oriented along +Z
    const positions = new Float32Array([
        // Left flank
        0, 0, 0.17, -0.042, 0.015, 0.03, 0, -0.02, 0.03,
        0, 0, 0.17, 0, 0.032, 0.03, -0.042, 0.015, 0.03,
        -0.042, 0.015, 0.03, 0, 0, -0.14, 0, -0.02, 0.03,
        0, 0.032, 0.03, 0, 0, -0.14, -0.042, 0.015, 0.03,
        // Right flank
        0, 0, 0.17, 0, -0.02, 0.03, 0.042, 0.015, 0.03,
        0, 0, 0.17, 0.042, 0.015, 0.03, 0, 0.032, 0.03,
        0.042, 0.015, 0.03, 0, -0.02, 0.03, 0, 0, -0.14,
        0, 0.032, 0.03, 0.042, 0.015, 0.03, 0, 0, -0.14,
        // Delicate forked tail fin
        0, 0, -0.12, 0, 0.055, -0.24, 0, -0.045, -0.24,
    ]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.computeVertexNormals();
    return geo;
}

export class CurrentMinnows {
    public readonly group = new THREE.Group();

    private readonly curve: THREE.CatmullRomCurve3;
    private readonly curveLength: number;
    private readonly samples: { x: number; z: number; tx: number; tz: number }[] = [];
    private hadReactiveColors = false;
    private readonly streamWidth: number;
    private readonly baseSpeed: number;
    private readonly isClosed: boolean;

    private readonly minnows: MinnowState[] = [];
    private readonly minnowGeo: THREE.BufferGeometry;
    private readonly minnowMat: THREE.MeshStandardMaterial;
    private readonly minnowInst: THREE.InstancedMesh;

    private readonly ribbonGeo: THREE.BufferGeometry;
    private readonly ribbonTex: THREE.CanvasTexture;
    private readonly ribbonMat: THREE.ShaderMaterial;
    private readonly ribbonMesh: THREE.Mesh;

    private playerLightX = 0;
    private playerLightY = 0;
    private playerLightZ = 0;
    private playerLightIntensity = 0;
    private pathLightX = 0;
    private pathLightY = 0;
    private pathLightZ = 0;
    private pathLightIntensity = 0;

    private playerInStream = false;
    private surgeFactor = 0;
    private playerGlow = 0;
    private moveEnergy = 0;
    private forwardGlow = 0;
    private movingAgainstCurrent = false;
    private playerU = 0;
    private texOffset = 0;

    private hasPrevPlayer = false;
    private prevPlayerX = 0;
    private prevPlayerZ = 0;
    private lastWakeX = 0;
    private lastWakeZ = 0;
    private wakeEmitTimer = 0;
    private nextWakeIdx = 0;
    private readonly wakeNodes: WakeNode[] = [];
    private readonly wakeUniforms: THREE.Vector4[] = [];
    private readonly forwardUniforms: THREE.Vector3[] = [];

    // Scratch objects to avoid per-frame allocations
    private readonly dummy = new THREE.Object3D();
    private readonly tmpPos = new THREE.Vector3();
    private readonly tmpTan = new THREE.Vector3();
    private readonly tmpColor = new THREE.Color();
    private readonly baseColors: THREE.Color[] = [];

    constructor(options: CurrentMinnowsOptions) {
        this.streamWidth = options.streamWidth ?? 1.85;
        this.baseSpeed = options.speed ?? 0.045;
        this.isClosed = options.closed ?? true;
        const count = options.count ?? 64;

        const pts = this.isClosed
            ? options.waypoints.map(([x, z]) => new THREE.Vector3(x, 0, z))
            : smoothOpenWaypoints(options.waypoints);
        this.curve = new THREE.CatmullRomCurve3(
            pts,
            this.isClosed,
            this.isClosed ? 'catmullrom' : 'centripetal',
            0.5,
        );
        this.curveLength = Math.max(1, this.curve.getLength());

        // Pre-sample lookup table for fast O(1) minnow & proximity queries
        const sampleCount = this.isClosed
            ? 96
            : Math.max(32, Math.min(84, Math.round(this.curveLength * 2.0)));
        for (let i = 0; i < sampleCount; i++) {
            const u = this.isClosed ? i / sampleCount : i / (sampleCount - 1);
            this.curve.getPointAt(u, this.tmpPos);
            this.curve.getTangentAt(u, this.tmpTan).normalize();
            this.samples.push({
                x: this.tmpPos.x,
                z: this.tmpPos.z,
                tx: this.tmpTan.x,
                tz: this.tmpTan.z,
            });
        }

        for (let i = 0; i < WAKE_NODE_COUNT; i++) {
            this.wakeNodes.push({ x: 0, z: 0, age: 99, intensity: 0 });
            this.wakeUniforms.push(new THREE.Vector4(0, 0, 99, 0));
        }
        for (let i = 0; i < FORWARD_NODE_COUNT; i++) {
            this.forwardUniforms.push(new THREE.Vector3(0, 0, 0));
        }

        // 1. Shimmering reactive bioluminescent surface current shader
        this.ribbonTex = getSharedRibbonTexture();
        const texRepeat = this.isClosed ? 9.0 : Math.max(2.0, this.curveLength / 6.0);
        const ribbonSegments = this.isClosed
            ? 120
            : Math.max(24, Math.min(76, Math.round(this.curveLength * 1.6)));
        const ribbonHalfWidth = this.isClosed ? this.streamWidth * 0.92 : this.streamWidth * 0.55;
        this.ribbonGeo = this.buildRibbonGeometry(ribbonSegments, ribbonHalfWidth);
        this.ribbonMat = new THREE.ShaderMaterial({
            uniforms: {
                uTime: { value: 0 },
                uTexOffset: { value: 0 },
                uTexRepeat: { value: texRepeat },
                uOpenEnds: { value: this.isClosed ? 0.0 : 1.0 },
                uHasWake: { value: 0 },
                uRibbonTex: { value: this.ribbonTex },
                uBaseOpacity: { value: 0.36 },
                uSurge: { value: 0 },
                uPlayerPos: { value: new THREE.Vector2(0, 0) },
                uPlayerGlow: { value: 0 },
                uMoveEnergy: { value: 0 },
                uForwardGlow: { value: 0 },
                uFlowSign: { value: 1 },
                uWake: { value: this.wakeUniforms },
                uForward: { value: this.forwardUniforms },
            },
            vertexShader: `
                varying vec2 vUv;
                varying vec3 vLocalPos;
                void main() {
                    vUv = uv;
                    vLocalPos = position;
                    vec4 worldPos = modelMatrix * vec4(position, 1.0);
                    gl_Position = projectionMatrix * viewMatrix * worldPos;
                }
            `,
            fragmentShader: `
                #define WAKE_COUNT ${WAKE_NODE_COUNT}
                #define FWD_COUNT ${FORWARD_NODE_COUNT}

                uniform float uTime;
                uniform float uTexOffset;
                uniform float uTexRepeat;
                uniform float uOpenEnds;
                uniform float uHasWake;
                uniform sampler2D uRibbonTex;
                uniform float uBaseOpacity;
                uniform float uSurge;
                uniform vec2 uPlayerPos;
                uniform float uPlayerGlow;
                uniform float uMoveEnergy;
                uniform float uForwardGlow;
                uniform float uFlowSign;
                uniform vec4 uWake[WAKE_COUNT];
                uniform vec3 uForward[FWD_COUNT];

                varying vec2 vUv;
                varying vec3 vLocalPos;

                float hash21(vec2 p) {
                    p = fract(p * vec2(127.1, 311.7));
                    p += dot(p, p + 34.23);
                    return fract(p.x * p.y);
                }

                float vnoise(vec2 p) {
                    vec2 i = floor(p);
                    vec2 f = fract(p);
                    vec2 u = f * f * (3.0 - 2.0 * f);
                    return mix(
                        mix(hash21(i + vec2(0.0, 0.0)), hash21(i + vec2(1.0, 0.0)), u.x),
                        mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
                        u.y
                    );
                }

                void main() {
                    vec2 wp = vLocalPos.xz;
                    vec2 texUv = vec2(vUv.x * uTexRepeat + uTexOffset, vUv.y);
                    vec4 texCol = texture2D(uRibbonTex, texUv);

                    // Soft edge mask across ribbon width (and ends for open streams) so glow blends seamlessly
                    float endMask = mix(1.0, smoothstep(0.0, 0.1, vUv.x) * smoothstep(1.0, 0.9, vUv.x), uOpenEnds);
                    float edgeMask = smoothstep(0.0, 0.24, vUv.y) * smoothstep(1.0, 0.76, vUv.y) * endMask;

                    float standingGlow = 0.0;
                    float trailGlow = 0.0;
                    float pathGlow = 0.0;
                    float uneven = 0.5;

                    // Fast path: skip expensive noise & 16-node wake/forward loops when player isn't interacting
                    if (uPlayerGlow > 0.005 || uHasWake > 0.5 || uForwardGlow > 0.005) {
                        float n1 = vnoise(wp * 1.65 + vec2(uTime * 0.45, -uTime * 0.32));
                        float n2 = vnoise(wp * 3.8 - vec2(uTime * 0.72, uTime * 0.55) + 5.7);
                        uneven = n1 * 0.65 + n2 * 0.35;

                        if (uPlayerGlow > 0.005) {
                            float dPlayer = length(wp - uPlayerPos);
                            float warpedDist = dPlayer + (uneven - 0.5) * (0.95 + uMoveEnergy * 0.45);
                            float footPool = smoothstep(2.05, 0.15, warpedDist) * uPlayerGlow;
                            float liveRipple = (0.5 + 0.5 * sin(dPlayer * 7.5 - uTime * (4.2 + uMoveEnergy * 3.5) + n1 * 3.5))
                                * smoothstep(2.3, 0.1, dPlayer) * uPlayerGlow * (0.35 + uMoveEnergy * 0.85);
                            standingGlow = clamp(footPool * (0.58 + uneven * 0.55) + liveRipple * 0.42, 0.0, 1.05);
                        }

                        if (uHasWake > 0.5) {
                            for (int i = 0; i < WAKE_COUNT; i++) {
                                vec4 wk = uWake[i];
                                if (wk.w > 0.001 && wk.z < ${WAKE_LIFETIME.toFixed(1)}) {
                                    float life = 1.0 - wk.z / ${WAKE_LIFETIME.toFixed(1)};
                                    float dW = length(wp - wk.xy) + (uneven - 0.5) * 0.72;
                                    float bloom = smoothstep(1.55, 0.05, dW) * life * life * wk.w;
                                    trailGlow += bloom * (0.48 + uneven * 0.52);
                                }
                            }
                            trailGlow = clamp(trailGlow, 0.0, 0.9);
                        }

                        if (uForwardGlow > 0.005) {
                            for (int i = 0; i < FWD_COUNT; i++) {
                                vec3 fw = uForward[i];
                                if (fw.z > 0.001) {
                                    float dF = length(wp - fw.xy) + (uneven - 0.5) * 0.62;
                                    float nodeGlow = smoothstep(2.15, 0.15, dF) * fw.z;
                                    pathGlow = max(pathGlow, nodeGlow);
                                }
                            }
                            float flowWave = 0.68 + 0.32 * sin(vUv.x * 56.0 - uTime * 4.8 * uFlowSign + n2 * 2.2);
                            pathGlow *= uForwardGlow * flowWave * (0.52 + uneven * 0.45);
                        }
                    }

                    float reactive = clamp(standingGlow + trailGlow * 0.88 + pathGlow * 0.85, 0.0, 1.15);

                    vec3 baseCol = vec3(0.42, 0.85, 0.96);
                    vec3 glowCol = mix(vec3(0.36, 0.82, 0.98), vec3(0.74, 0.95, 1.0), clamp(standingGlow * 0.58 + uneven * 0.32, 0.0, 1.0));
                    vec3 finalCol = mix(baseCol, glowCol, clamp(reactive * 0.88, 0.0, 1.0));

                    float baseAlpha = texCol.a * (uBaseOpacity + uSurge * 0.12) * endMask;
                    float reactiveAlpha = reactive * edgeMask * (0.20 + texCol.a * 0.24);
                    float alpha = clamp(baseAlpha + reactiveAlpha, 0.0, 0.44);

                    gl_FragColor = vec4(finalCol, alpha);
                    #include <colorspace_fragment>
                }
            `,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.FrontSide,
            forceSinglePass: true,
        });
        this.ribbonMesh = new THREE.Mesh(this.ribbonGeo, this.ribbonMat);
        this.ribbonMesh.renderOrder = 3;
        this.group.add(this.ribbonMesh);

        // 2. Bioluminescent minnow school (InstancedMesh)
        this.minnowGeo = getSharedMinnowGeometry();
        this.minnowMat = new THREE.MeshStandardMaterial({
            color: 0xb3ecff,
            emissive: 0x45b4e8,
            emissiveIntensity: 0.58,
            roughness: 0.3,
            side: THREE.DoubleSide,
        });

        this.minnowInst = new THREE.InstancedMesh(this.minnowGeo, this.minnowMat, count);
        const palette = [0xa8e8ff, 0x7fd4fa, 0xd4f4ff, 0x6ec6f5];
        const c = new THREE.Color();

        for (let i = 0; i < count; i++) {
            this.minnows.push({
                t: i / count + (Math.random() - 0.5) * 0.015,
                speedMult: 0.88 + Math.random() * 0.28,
                lateralOffset: (Math.random() - 0.5) * this.streamWidth * 0.85,
                depthOffset: -0.09 - Math.random() * 0.14,
                phase: Math.random() * Math.PI * 2,
                scale: 0.82 + Math.random() * 0.5,
            });
            c.setHex(palette[i % palette.length]!);
            this.baseColors.push(c.clone());
            this.minnowInst.setColorAt(i, c);
        }
        if (this.minnowInst.instanceColor) this.minnowInst.instanceColor.needsUpdate = true;
        this.group.add(this.minnowInst);

        activeMinnowInstances.add(this);
    }

    public static emitDynamicLights(sink: DynamicLightSink): void {
        for (const inst of activeMinnowInstances) {
            if (inst.playerLightIntensity > 0.01) {
                sink(
                    inst.playerLightX,
                    inst.playerLightY,
                    inst.playerLightZ,
                    0x6bc7ff,
                    8.5,
                    inst.playerLightIntensity,
                    false,
                    16,
                );
            }
            if (inst.pathLightIntensity > 0.01) {
                sink(
                    inst.pathLightX,
                    inst.pathLightY,
                    inst.pathLightZ,
                    0x5bb8f5,
                    7.5,
                    inst.pathLightIntensity,
                    false,
                    8,
                );
            }
        }
    }

    private findNearestSample(x: number, z: number): { idx: number; distSq: number } {
        let bestDistSq = Infinity;
        let bestIdx = -1;
        for (let i = 0; i < this.samples.length; i++) {
            const s = this.samples[i]!;
            const dx = x - s.x;
            const dz = z - s.z;
            const dSq = dx * dx + dz * dz;
            if (dSq < bestDistSq) {
                bestDistSq = dSq;
                bestIdx = i;
            }
        }
        return { idx: bestIdx, distSq: bestDistSq };
    }

    private pushWakeNode(x: number, z: number, intensity: number): void {
        const node = this.wakeNodes[this.nextWakeIdx]!;
        this.nextWakeIdx = (this.nextWakeIdx + 1) % WAKE_NODE_COUNT;
        node.x = x;
        node.z = z;
        node.age = 0;
        node.intensity = intensity;
        this.lastWakeX = x;
        this.lastWakeZ = z;
    }

    private sampleCurveFast(u: number, outPos: THREE.Vector3, outTan: THREE.Vector3): void {
        const n = this.samples.length;
        if (n === 0) return;
        const f = this.isClosed ? (((u % 1) + 1) % 1) * n : Math.max(0, Math.min(1, u)) * (n - 1);
        const i0 = Math.floor(f);
        const i1 = this.isClosed ? (i0 + 1) % n : Math.min(n - 1, i0 + 1);
        const frac = f - i0;
        const a = this.samples[i0]!;
        const b = this.samples[i1]!;
        outPos.set(a.x + (b.x - a.x) * frac, 0, a.z + (b.z - a.z) * frac);
        outTan.set(a.tx + (b.tx - a.tx) * frac, 0, a.tz + (b.tz - a.tz) * frac).normalize();
    }

    private buildRibbonGeometry(segments: number, halfWidth: number): THREE.BufferGeometry {
        const positions: number[] = [];
        const uvs: number[] = [];
        const indices: number[] = [];

        const centers: THREE.Vector3[] = [];
        for (let i = 0; i <= segments; i++) {
            const u = i / segments;
            const sampleU = this.isClosed ? (i === segments ? 0 : u) : Math.min(1, u);
            centers.push(this.curve.getPointAt(sampleU, new THREE.Vector3()));
        }

        const tangents: Array<{ tx: number; tz: number }> = [];
        for (let i = 0; i <= segments; i++) {
            const prev =
                i === 0
                    ? this.isClosed
                        ? centers[segments - 1]!
                        : centers[0]!
                    : centers[i - 1]!;
            const next =
                i === segments
                    ? this.isClosed
                        ? centers[1]!
                        : centers[segments]!
                    : centers[i + 1]!;
            const dx = next.x - prev.x;
            const dz = next.z - prev.z;
            const len = Math.hypot(dx, dz) || 1;
            tangents.push({ tx: dx / len, tz: dz / len });
        }

        for (let i = 0; i <= segments; i++) {
            const u = i / segments;
            const c = centers[i]!;
            const t = tangents[i]!;
            const nx = t.tz;
            const nz = -t.tx;

            let leftW = halfWidth;
            let rightW = halfWidth;
            if (i > 0 && i < segments) {
                const tPrev = tangents[i - 1]!;
                const tNext = tangents[i + 1]!;
                const dtx = tNext.tx - tPrev.tx;
                const dtz = tNext.tz - tPrev.tz;
                const segDist = Math.hypot(
                    centers[i + 1]!.x - centers[i - 1]!.x,
                    centers[i + 1]!.z - centers[i - 1]!.z,
                );
                const turnDot = dtx * nx + dtz * nz;
                const absTurn = Math.abs(turnDot);
                if (absTurn > 0.001 && segDist > 0.01) {
                    const maxInner = Math.max(0.18, (segDist / absTurn) * 0.72);
                    if (turnDot > 0) leftW = Math.min(halfWidth, maxInner);
                    else rightW = Math.min(halfWidth, maxInner);
                }
            }

            positions.push(c.x - nx * rightW, 0, c.z - nz * rightW);
            positions.push(c.x + nx * leftW, 0, c.z + nz * leftW);
            uvs.push(u, 0);
            uvs.push(u, 1);

            if (i < segments) {
                const base = i * 2;
                indices.push(base, base + 2, base + 1);
                indices.push(base + 1, base + 2, base + 3);
            }
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        return geo;
    }

    public sampleCurrent(x: number, z: number): CurrentSample | null {
        const { idx: bestIdx, distSq: bestDistSq } = this.findNearestSample(x, z);

        const radius = this.streamWidth * 0.95;
        if (bestIdx === -1 || bestDistSq > radius * radius) {
            this.playerInStream = false;
            return null;
        }

        const dist = Math.sqrt(bestDistSq);
        const strength = 1.0 - Math.max(0, Math.min(1, (dist - radius * 0.35) / (radius * 0.65)));
        const wasIn = this.playerInStream;
        this.playerInStream = true;
        this.playerU = bestIdx / this.samples.length;

        const best = this.samples[bestIdx]!;
        return {
            tangentX: best.tx,
            tangentZ: best.tz,
            strength: Math.max(0.35, strength),
            entered: !wasIn,
        };
    }

    public update(dt: number, elapsedTime: number, tideY: number, playerPos?: THREE.Vector3): void {
        // 1. Track live player position, movement energy, wake trail, & forward path
        let inStreamNow = false;
        let moveSpeed = 0;
        let playerX = 0;
        let playerZ = 0;

        if (playerPos) {
            playerX = playerPos.x;
            playerZ = playerPos.z;
            const { idx, distSq } = this.findNearestSample(playerX, playerZ);
            const reactRadius = this.streamWidth * 1.1;
            const atWaterLevel = playerPos.y < tideY + 0.45;
            inStreamNow = atWaterLevel && idx !== -1 && distSq <= reactRadius * reactRadius;

            if (this.hasPrevPlayer && dt > 0.0001) {
                const dx = playerX - this.prevPlayerX;
                const dz = playerZ - this.prevPlayerZ;
                const step = Math.hypot(dx, dz);
                moveSpeed = step / dt;

                if (inStreamNow && idx !== -1 && step > 0.003) {
                    const s = this.samples[idx]!;
                    const dirDot = (dx / step) * s.tx + (dz / step) * s.tz;
                    if (dirDot < -0.15) {
                        this.movingAgainstCurrent = true;
                    } else if (dirDot > 0.15) {
                        this.movingAgainstCurrent = false;
                    }
                } else if (moveSpeed <= 0.2) {
                    this.movingAgainstCurrent = false;
                }
            }
            this.prevPlayerX = playerX;
            this.prevPlayerZ = playerZ;
            this.hasPrevPlayer = true;

            if (inStreamNow && idx !== -1) {
                this.playerU = idx / this.samples.length;
                (this.ribbonMat.uniforms.uPlayerPos.value as THREE.Vector2).set(playerX, playerZ);

                const distFromLastWake = Math.hypot(playerX - this.lastWakeX, playerZ - this.lastWakeZ);
                this.wakeEmitTimer -= dt;
                if (distFromLastWake >= 0.42 || (moveSpeed > 0.45 && this.wakeEmitTimer <= 0)) {
                    this.wakeEmitTimer = 0.16;
                    const wakeIntensity = Math.min(1.2, 0.68 + moveSpeed * 0.12);
                    this.pushWakeNode(playerX, playerZ, wakeIntensity);
                }
            }
        }

        // Age & upload wake trail nodes
        let hasActiveWake = false;
        for (let i = 0; i < WAKE_NODE_COUNT; i++) {
            const node = this.wakeNodes[i]!;
            if (node.age < WAKE_LIFETIME) {
                node.age += dt;
                if (node.age < WAKE_LIFETIME && node.intensity > 0.01) hasActiveWake = true;
            }
            this.wakeUniforms[i]!.set(node.x, node.z, node.age, node.intensity);
        }
        this.ribbonMat.uniforms.uHasWake.value = hasActiveWake ? 1.0 : 0.0;

        // Compute forward path illumination nodes extending downstream ONLY when not pushing against current
        const forwardTarget =
            inStreamNow && !this.movingAgainstCurrent
                ? moveSpeed > 0.35
                    ? Math.min(1.0, 0.52 + moveSpeed * 0.14)
                    : 0.38
                : 0.0;
        this.forwardGlow = THREE.MathUtils.lerp(
            this.forwardGlow,
            forwardTarget,
            Math.min(1, dt * (forwardTarget > 0 ? 4.5 : 5.5)),
        );

        if (this.forwardGlow > 0.01) {
            const reachMeters = 1.4 + this.forwardGlow * 6.8;
            for (let i = 0; i < FORWARD_NODE_COUNT; i++) {
                const frac = (i + 1) / FORWARD_NODE_COUNT;
                const distMeters = 1.2 + frac * reachMeters;
                const u = (this.playerU + distMeters / this.curveLength) % 1;
                this.curve.getPointAt(u, this.tmpPos);
                const weight = Math.pow(1.0 - frac * 0.72, 1.15);
                this.forwardUniforms[i]!.set(this.tmpPos.x, this.tmpPos.z, weight);
            }
        } else {
            for (let i = 0; i < FORWARD_NODE_COUNT; i++) {
                this.forwardUniforms[i]!.set(0, 0, 0);
            }
        }

        this.playerGlow = THREE.MathUtils.lerp(
            this.playerGlow,
            inStreamNow ? 1.0 : 0.0,
            Math.min(1, dt * (inStreamNow ? 7.5 : 3.2)),
        );
        this.moveEnergy = THREE.MathUtils.lerp(
            this.moveEnergy,
            inStreamNow ? Math.min(1.1, moveSpeed / 3.0) : 0.0,
            Math.min(1, dt * 7.0),
        );

        // Surge brightness and flow speed when the Wanderer steps into the current
        this.surgeFactor = THREE.MathUtils.lerp(
            this.surgeFactor,
            this.playerInStream || inStreamNow ? 1.0 : 0.0,
            Math.min(1, dt * 4.5),
        );

        const flowRate = 1.0 + this.surgeFactor * 0.65;
        this.texOffset = (this.texOffset - dt * 0.42 * flowRate) % 1;

        this.ribbonMesh.position.y = tideY + 0.015;
        this.ribbonMat.uniforms.uTime.value = elapsedTime;
        this.ribbonMat.uniforms.uTexOffset.value = this.texOffset;
        this.ribbonMat.uniforms.uBaseOpacity.value = 0.18 + Math.sin(elapsedTime * 2.2) * 0.02;
        this.ribbonMat.uniforms.uSurge.value = this.surgeFactor;
        this.ribbonMat.uniforms.uPlayerGlow.value = this.playerGlow;
        this.ribbonMat.uniforms.uMoveEnergy.value = this.moveEnergy;
        this.ribbonMat.uniforms.uForwardGlow.value = this.forwardGlow;
        this.ribbonMat.uniforms.uFlowSign.value = 1.0;

        this.minnowMat.emissiveIntensity = 0.56 + this.surgeFactor * 0.48;

        // Update virtual cyan-blue bioluminescent light state for shared pool
        if (inStreamNow && playerPos) {
            this.playerLightX = playerX;
            this.playerLightY = tideY + 0.55;
            this.playerLightZ = playerZ;
        }
        const targetPlayerLight = this.playerGlow * (2.6 + this.moveEnergy * 1.4);
        this.playerLightIntensity = THREE.MathUtils.lerp(
            this.playerLightIntensity,
            targetPlayerLight,
            Math.min(1, dt * 6.5),
        );

        if (this.forwardGlow > 0.02) {
            const lead = this.forwardUniforms[1]!;
            this.pathLightX = lead.x;
            this.pathLightY = tideY + 0.5;
            this.pathLightZ = lead.z;
        }
        const targetPathLight = this.forwardGlow * 2.1;
        this.pathLightIntensity = THREE.MathUtils.lerp(
            this.pathLightIntensity,
            targetPathLight,
            Math.min(1, dt * 5.0),
        );

        const forwardUSpan = (1.4 + this.forwardGlow * 6.8) / this.curveLength;
        const needsColorUpdate = this.playerGlow > 0.01 || hasActiveWake || this.forwardGlow > 0.01;

        for (let i = 0; i < this.minnows.length; i++) {
            const m = this.minnows[i]!;
            m.t = (m.t + dt * this.baseSpeed * m.speedMult * flowRate) % 1;
            if (m.t < 0) m.t += 1;

            this.sampleCurveFast(m.t, this.tmpPos, this.tmpTan);

            const weave = Math.sin(elapsedTime * 3.4 + m.phase) * 0.16;
            const lat = m.lateralOffset + weave;
            const px = -this.tmpTan.z;
            const pz = this.tmpTan.x;
            const mx = this.tmpPos.x + px * lat;
            const mz = this.tmpPos.z + pz * lat;

            let fishBoost = 0;
            if (needsColorUpdate) {
                if (this.playerGlow > 0.02) {
                    const dp = Math.hypot(mx - playerX, mz - playerZ);
                    if (dp < 2.6) {
                        fishBoost = Math.max(fishBoost, (1.0 - dp / 2.6) * (0.9 + this.moveEnergy * 0.6) * this.playerGlow);
                    }
                }
                if (hasActiveWake) {
                    for (let w = 0; w < WAKE_NODE_COUNT; w++) {
                        const wk = this.wakeNodes[w]!;
                        if (wk.age < WAKE_LIFETIME && wk.intensity > 0.01) {
                            const dw = Math.hypot(mx - wk.x, mz - wk.z);
                            if (dw < 1.8) {
                                const life = 1.0 - wk.age / WAKE_LIFETIME;
                                fishBoost = Math.max(fishBoost, (1.0 - dw / 1.8) * life * wk.intensity * 0.85);
                            }
                        }
                    }
                }
                if (this.forwardGlow > 0.02 && forwardUSpan > 0.001) {
                    let du = m.t - this.playerU;
                    du = ((du % 1) + 1) % 1;
                    if (du > 0.005 && du < forwardUSpan) {
                        const pathFade = 1.0 - du / forwardUSpan;
                        fishBoost = Math.max(fishBoost, pathFade * this.forwardGlow * 0.55);
                    }
                }
                const shimmer = 0.88 + 0.18 * Math.sin(elapsedTime * 7.5 + m.phase);
                this.tmpColor
                    .copy(this.baseColors[i]!)
                    .multiplyScalar(1.0 + fishBoost * 0.78 * shimmer);
                this.minnowInst.setColorAt(i, this.tmpColor);
            } else if (this.hadReactiveColors) {
                this.minnowInst.setColorAt(i, this.baseColors[i]!);
            }

            this.dummy.position.set(
                mx,
                tideY + m.depthOffset + Math.sin(elapsedTime * 2.6 + m.phase) * 0.025,
                mz,
            );

            const heading = Math.atan2(this.tmpTan.x, this.tmpTan.z);
            const wiggle =
                Math.sin(elapsedTime * (11.0 * flowRate + fishBoost * 4.5) + m.phase) *
                (0.14 + fishBoost * 0.06);
            const endScale = this.isClosed
                ? 1.0
                : THREE.MathUtils.smoothstep(m.t, 0.0, 0.08) *
                  THREE.MathUtils.smoothstep(1.0 - m.t, 0.0, 0.08);
            this.dummy.rotation.set(0, heading + wiggle, 0);
            this.dummy.scale.setScalar(m.scale * (1.0 + fishBoost * 0.14) * endScale);
            this.dummy.updateMatrix();
            this.minnowInst.setMatrixAt(i, this.dummy.matrix);
        }

        this.minnowInst.instanceMatrix.needsUpdate = true;
        if (needsColorUpdate || this.hadReactiveColors) {
            if (this.minnowInst.instanceColor) this.minnowInst.instanceColor.needsUpdate = true;
            this.hadReactiveColors = needsColorUpdate;
        }
    }

    public dispose(): void {
        activeMinnowInstances.delete(this);
        this.minnowInst.dispose();
        this.minnowMat.dispose();
        this.ribbonGeo.dispose();
        this.ribbonMat.dispose();
    }
}