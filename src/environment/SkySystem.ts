import * as THREE from 'three';
import type { TimeConfig } from '../assets/palettes/timePalettes';

const SKY_VERT = /* glsl */ `
varying vec2 vNdc;

void main() {
    vNdc = position.xy;
    gl_Position = vec4(position.xy, 0.9999, 1.0);
}
`;

const SKY_FRAG = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uIsOrtho;
uniform mat4 uInvViewProj;
uniform vec3 uCamPos;
uniform vec3 uCamForward;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform vec3 uHorizonColor;
uniform vec3 uZenithColor;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uSunVisibility;
uniform float uStarStrength;
uniform float uNightBoost;
uniform float uLowQuality;

varying vec2 vNdc;

float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
}

vec2 hash22(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
}

float hash13(vec3 p3) {
    p3 = fract(p3 * 0.1031);
    p3 += dot(p3, p3.zyx + 31.32);
    return fract((p3.x + p3.y) * p3.z);
}

float noise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);

    float n000 = hash13(i + vec3(0.0, 0.0, 0.0));
    float n100 = hash13(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash13(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash13(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash13(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash13(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash13(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash13(i + vec3(1.0, 1.0, 1.0));

    float nx00 = mix(n000, n100, f.x);
    float nx10 = mix(n010, n110, f.x);
    float nx01 = mix(n001, n101, f.x);
    float nx11 = mix(n011, n111, f.x);
    float nxy0 = mix(nx00, nx10, f.y);
    float nxy1 = mix(nx01, nx11, f.y);
    return mix(nxy0, nxy1, f.z);
}

float fbm3(vec3 p) {
    if (uLowQuality > 0.5) {
        float v = 0.64 * noise3(p);
        p = p * 2.08 + vec3(13.7, -9.2, 5.4);
        v += 0.307 * noise3(p);
        return v;
    }
    float v = 0.0;
    float a = 0.52;
    for (int i = 0; i < 4; i++) {
        v += a * noise3(p);
        p = p * 2.08 + vec3(13.7, -9.2, 5.4);
        a *= 0.48;
    }
    return v;
}

float ridgedFbm3(vec3 p) {
    if (uLowQuality > 0.5) {
        float n0 = 1.0 - abs(noise3(p) * 2.0 - 1.0);
        p = p * 2.15 + vec3(-7.3, 11.1, 4.8);
        float n1 = 1.0 - abs(noise3(p) * 2.0 - 1.0);
        return 0.635 * n0 * n0 + 0.305 * n1 * n1;
    }
    float v = 0.0;
    float a = 0.55;
    for (int i = 0; i < 3; i++) {
        float n = 1.0 - abs(noise3(p) * 2.0 - 1.0);
        v += a * n * n;
        p = p * 2.15 + vec3(-7.3, 11.1, 4.8);
        a *= 0.48;
    }
    return v;
}

vec3 dirToCubeUv(vec3 d) {
    vec3 a = abs(d);
    if (a.x >= a.y && a.x >= a.z) {
        return vec3(d.yz / max(0.0001, a.x), d.x > 0.0 ? 0.0 : 1.0);
    } else if (a.y >= a.x && a.y >= a.z) {
        return vec3(d.xz / max(0.0001, a.y), d.y > 0.0 ? 2.0 : 3.0);
    } else {
        return vec3(d.xy / max(0.0001, a.z), d.z > 0.0 ? 4.0 : 5.0);
    }
}

vec3 starBlackbodyColor(float t) {
    if (t < 0.28) return mix(vec3(0.62, 0.80, 1.0), vec3(0.92, 0.96, 1.0), t / 0.28);
    if (t < 0.70) return mix(vec3(0.92, 0.96, 1.0), vec3(1.0, 0.95, 0.86), (t - 0.28) / 0.42);
    return mix(vec3(1.0, 0.95, 0.86), vec3(1.0, 0.72, 0.50), (t - 0.70) / 0.30);
}

vec3 pinpointStars(
    vec2 uv,
    float faceId,
    float scale,
    float threshold,
    float maxRadius,
    float twinkleSpeed,
    float addSpikes
) {
    vec2 p = uv * scale;
    vec2 id = floor(p);
    vec2 gv = fract(p) - 0.5;
    vec2 cellSeed = id + faceId * 137.0;
    float rnd = hash12(cellSeed);
    if (rnd < threshold) return vec3(0.0);

    vec2 jitter = (hash22(cellSeed + 19.3) - 0.5) * 0.78;
    vec2 delta = gv - jitter;
    float d = length(delta);

    float mag = pow((rnd - threshold) / max(0.0001, 1.0 - threshold), 2.1);
    float rad = mix(maxRadius * 0.36, maxRadius, mag);
    float core = exp(-(d * d) / max(0.000008, rad * rad));
    // Soft luminous aureole around the very brightest stars
    float halo = mag > 0.55 ? exp(-(d * d) / max(0.0001, (rad * 3.4) * (rad * 3.4))) * (mag - 0.55) * 0.45 : 0.0;

    float spikes = 0.0;
    if (addSpikes > 0.5 && mag > 0.50) {
        float sx = exp(-abs(delta.y) * 105.0) * exp(-abs(delta.x) * 14.0);
        float sy = exp(-abs(delta.x) * 105.0) * exp(-abs(delta.y) * 14.0);
        spikes = (sx + sy) * (mag - 0.50) * 0.9;
    }

    float twinkle = 0.78 + 0.22 * sin(uTime * twinkleSpeed + rnd * 125.66);
    float lum = (core + halo + spikes) * mix(0.32, 1.85, mag) * twinkle;
    vec3 tint = starBlackbodyColor(hash12(cellSeed + 71.7));
    return tint * lum;
}

void main() {
    vec3 rayDir;
    if (uIsOrtho > 0.5) {
        // Wide sky-dome fan in ortho so the arching Milky Way & sun are clearly framed above the horizon
        rayDir = normalize(
            uCamForward
            + uCamRight * (vNdc.x * 0.72)
            + uCamUp * (vNdc.y * 0.56 + 0.32)
        );
    } else {
        vec4 worldFar = uInvViewProj * vec4(vNdc, 1.0, 1.0);
        worldFar.xyz /= max(0.0001, worldFar.w);
        rayDir = normalize(worldFar.xyz - uCamPos);
    }

    float elev = clamp(rayDir.y, -0.25, 1.0);
    float skyT = smoothstep(-0.04, 0.55, elev);
    vec3 col = mix(uHorizonColor, uZenithColor, pow(skyT, 0.65));

    // --- Visible Sun (Morning / Golden Hour / Dusk; sets cleanly at night) ---
    if (uSunVisibility > 0.002) {
        float sunDot = max(0.0, dot(rayDir, normalize(uSunDir)));
        float disc = smoothstep(0.9972, 0.9988, sunDot);
        float innerGlow = pow(sunDot, 96.0) * 0.65;
        float outerHalo = pow(sunDot, 10.0) * 0.24;
        vec3 discCol = mix(uSunColor, vec3(1.0, 0.99, 0.94), 0.7);
        col += (discCol * disc * 1.45 + uSunColor * (innerGlow + outerHalo)) * uSunVisibility;
    }

    // --- Real Bortle-1 Zero-Light-Pollution Night Sky with Milky Way (No Moon) ---
    if (uStarStrength > 0.002 && elev > -0.04) {
        float horizonMask = smoothstep(-0.04, mix(0.18, 0.03, uNightBoost), elev);

        // True dark-sky backdrop (restrained outside Salt Flats/Desert; deep Bortle-1 inside)
        vec3 darkSpace = mix(vec3(0.028, 0.044, 0.092), vec3(0.006, 0.011, 0.028), uNightBoost);
        col = mix(col, darkSpace, uStarStrength * horizonMask * mix(0.32, 0.94, uNightBoost));

        // Subtle natural atmospheric airglow right above the horizon
        float airglowBand = exp(-pow((elev - 0.03) * 11.0, 2.0));
        col += vec3(0.012, 0.024, 0.038) * airglowBand * uStarStrength * uNightBoost * 0.5;

        // --- Natural Milky Way Galaxy (delicate, velvety Bortle-1 dust clouds & dark rifts) ---
        vec3 galNormal = normalize(vec3(0.62, 0.44, -0.65));
        float galLat = dot(rayDir, galNormal);

        vec3 galCoreDir = normalize(vec3(-0.46, 0.46, -0.76));
        float coreDot = max(0.0, dot(rayDir, galCoreDir));
        float coreBulge = pow(coreDot, 3.6);
        float armVisibility = smoothstep(-0.25, 0.85, dot(rayDir, galCoreDir));

        float galacticMass = 0.0;
        float brightSpine = 0.0;
        float coreGlow = 0.0;
        float dustRift = 0.0;

        if (abs(galLat) < 0.62) {
            vec3 pWarp = rayDir * 2.8 + vec3(1.7, -0.9, 2.3);
            float warp = (fbm3(pWarp) - 0.5) * 0.24;
            float latW = galLat + warp;

            float wideHalo = exp(-pow(latW * 2.8, 2.0));
            brightSpine = exp(-pow(latW * 5.8, 2.0));
            coreGlow = exp(-pow(latW * 3.4, 2.0)) * coreBulge;

            float cloudLarge = fbm3(rayDir * 5.4 + vec3(-3.1, 4.2, 1.5));
            float cloudFine = fbm3(rayDir * 14.0 + vec3(6.4, -4.8, 9.2));
            float filaments = ridgedFbm3(rayDir * 8.5 + vec3(2.1, 7.3, -4.4));

            // Dark cosmic dust lanes (Great Rift) carving crisp dark veins through the galaxy
            float riftNoise = fbm3(rayDir * 7.8 + vec3(9.4, 2.2, -5.8));
            float riftDetail = fbm3(rayDir * 18.0 + vec3(-4.1, 8.7, 3.3));
            dustRift = smoothstep(0.36, 0.64, riftNoise * 0.72 + riftDetail * 0.28)
                * exp(-pow((galLat + warp * 0.45) * 9.0, 2.0));

            float starCloud = (wideHalo * 0.28 + brightSpine * 0.65) * smoothstep(0.28, 0.82, cloudLarge * 0.65 + cloudFine * 0.35);
            starCloud += brightSpine * filaments * 0.26;
            starCloud *= mix(0.28, 1.0, armVisibility);
            galacticMass = (starCloud + coreGlow * 0.62) * (1.0 - dustRift * 0.88);

            // Restrained, natural astrophotography palette (never blown out)
            vec3 deepBlueArm = vec3(0.08, 0.13, 0.28);
            vec3 dustySilver = vec3(0.24, 0.28, 0.42);
            vec3 warmCoreGold = vec3(0.46, 0.38, 0.30);
            vec3 mwCol = mix(deepBlueArm, dustySilver, smoothstep(0.30, 0.78, cloudLarge));
            mwCol = mix(mwCol, warmCoreGold, clamp(coreBulge * 0.72 + smoothstep(0.58, 0.88, cloudFine) * 0.18 * armVisibility, 0.0, 0.78));

            // Very faint warm-dust nebula knots tucked deep in the core
            float nebKnot = smoothstep(0.68, 0.88, fbm3(rayDir * 12.0 + vec3(-8.2, 1.9, 6.4)))
                * brightSpine * (0.25 + 0.75 * coreBulge) * (1.0 - dustRift * 0.8);
            vec3 nebulaCol = vec3(0.36, 0.16, 0.26) * nebKnot * 0.32;

            float mwStrength = mix(0.07, 0.60, uNightBoost);
            col += (mwCol * galacticMass + nebulaCol) * mwStrength * uStarStrength * horizonMask;
        }

        // --- 4 Natural Pinpoint Star Layers on Uniform Cube-Face UV ---
        vec3 cUv = dirToCubeUv(rayDir);
        vec2 uv = cUv.xy;
        float fid = cUv.z;

        // Layer 1: Crisp bright constellation stars
        vec3 stars = pinpointStars(uv, fid, 17.0, mix(0.95, 0.88, uNightBoost), 0.042, 1.6, 1.0) * 0.82;
        // Layer 2: Medium field stars
        stars += pinpointStars(uv + vec2(0.31, 0.17), fid + 6.0, 36.0, mix(0.92, 0.79, uNightBoost), 0.036, 2.2, 0.0) * 0.55;
        if (uLowQuality < 0.5) {
            // Layer 3: Dense fine Bortle-1 pinpoint stars
            stars += pinpointStars(uv + vec2(0.63, 0.41), fid + 12.0, 74.0, mix(0.90, 0.68, uNightBoost), 0.044, 2.8, 0.0) * 0.38;
            // Layer 4: Delicate shimmering Milky Way star dust inside the galactic band
            float mwStarMask = clamp((brightSpine + coreGlow * 0.65) * (1.0 - dustRift * 0.8), 0.0, 1.0);
            if (mwStarMask > 0.04) {
                stars += pinpointStars(uv + vec2(0.19, 0.83), fid + 18.0, 126.0, mix(0.86, 0.52, uNightBoost), 0.056, 2.0, 0.0)
                    * mwStarMask * mix(0.15, 0.68, uNightBoost);
            }
        }

        float starGain = mix(0.46, 1.02, uNightBoost);
        col += stars * starGain * uStarStrength * horizonMask;
    }

    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
}
`;

export class SkySystem {
    public readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
    private readonly uniforms: {
        uTime: THREE.IUniform<number>;
        uIsOrtho: THREE.IUniform<number>;
        uInvViewProj: THREE.IUniform<THREE.Matrix4>;
        uCamPos: THREE.IUniform<THREE.Vector3>;
        uCamForward: THREE.IUniform<THREE.Vector3>;
        uCamRight: THREE.IUniform<THREE.Vector3>;
        uCamUp: THREE.IUniform<THREE.Vector3>;
        uHorizonColor: THREE.IUniform<THREE.Color>;
        uZenithColor: THREE.IUniform<THREE.Color>;
        uSunDir: THREE.IUniform<THREE.Vector3>;
        uSunColor: THREE.IUniform<THREE.Color>;
        uSunVisibility: THREE.IUniform<number>;
        uStarStrength: THREE.IUniform<number>;
        uNightBoost: THREE.IUniform<number>;
        uLowQuality: THREE.IUniform<number>;
    };

    private readonly invViewProj = new THREE.Matrix4();
    private readonly tmpViewProj = new THREE.Matrix4();
    private readonly tmpHorizon = new THREE.Color();
    private readonly tmpZenith = new THREE.Color();
    private readonly nightDeepZenith = new THREE.Color(0x060b18);
    private readonly bortleNightZenith = new THREE.Color(0x02040b);
    private readonly bortleNightHorizon = new THREE.Color(0x091020);
    private readonly dayZenithTint = new THREE.Color(0x4c7394);
    private readonly tmpRight = new THREE.Vector3();
    private readonly tmpUp = new THREE.Vector3();
    private readonly tmpFwd = new THREE.Vector3();
    private currentNightBoost = 0;

    constructor(scene: THREE.Scene) {
        this.uniforms = {
            uTime: { value: 0 },
            uIsOrtho: { value: 1 },
            uInvViewProj: { value: new THREE.Matrix4() },
            uCamPos: { value: new THREE.Vector3() },
            uCamForward: { value: new THREE.Vector3(0, 0, -1) },
            uCamRight: { value: new THREE.Vector3(1, 0, 0) },
            uCamUp: { value: new THREE.Vector3(0, 1, 0) },
            uHorizonColor: { value: new THREE.Color(0x8aa39c) },
            uZenithColor: { value: new THREE.Color(0x5f7f82) },
            uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.3).normalize() },
            uSunColor: { value: new THREE.Color(0xfff3d6) },
            uSunVisibility: { value: 1 },
            uStarStrength: { value: 0 },
            uNightBoost: { value: 0 },
            uLowQuality: { value: 0 },
        };

        const geo = new THREE.PlaneGeometry(2, 2);
        const mat = new THREE.ShaderMaterial({
            uniforms: this.uniforms,
            vertexShader: SKY_VERT,
            fragmentShader: SKY_FRAG,
            depthTest: true,
            depthWrite: false,
            fog: false,
        });

        this.mesh = new THREE.Mesh(geo, mat);
        this.mesh.frustumCulled = false;
        this.mesh.renderOrder = 999;
        scene.add(this.mesh);
    }

    public setQuality(tier: 'low' | 'medium' | 'high'): void {
        this.uniforms.uLowQuality.value = tier === 'low' ? 1 : 0;
    }

    public update(
        cam: THREE.Camera,
        dt: number,
        elapsedTime: number,
        cfg: TimeConfig,
        fogColor: THREE.Color,
        sunLightPos: THREE.Vector3,
        rainFactor: number,
        targetNightBoost: number,
    ): void {
        this.currentNightBoost = THREE.MathUtils.lerp(
            this.currentNightBoost,
            targetNightBoost,
            Math.min(1, dt * 2.5),
        );

        const isOrtho = (cam as THREE.OrthographicCamera).isOrthographicCamera === true;
        this.uniforms.uTime.value = elapsedTime;
        this.uniforms.uIsOrtho.value = isOrtho ? 1 : 0;
        this.uniforms.uCamPos.value.copy(cam.position);

        cam.matrixWorld.extractBasis(this.tmpRight, this.tmpUp, this.tmpFwd);
        this.tmpFwd.negate().normalize();
        this.uniforms.uCamForward.value.copy(this.tmpFwd);
        this.uniforms.uCamRight.value.copy(this.tmpRight.normalize());
        this.uniforms.uCamUp.value.copy(this.tmpUp.normalize());

        if (!isOrtho) {
            this.tmpViewProj.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
            this.invViewProj.copy(this.tmpViewProj).invert();
            this.uniforms.uInvViewProj.value.copy(this.invViewProj);
        }

        const starFactor = THREE.MathUtils.clamp(cfg.stars, 0, 1);
        const clearNight = starFactor * (1 - rainFactor * 0.85);

        // Horizon blends with scene fog, deepening cleanly in Salt Flats / Desert dark skies
        this.tmpHorizon.copy(fogColor).lerp(
            this.bortleNightHorizon,
            clearNight * this.currentNightBoost * 0.72,
        );
        this.uniforms.uHorizonColor.value.copy(this.tmpHorizon);

        // Zenith deepens into true Bortle-1 dark obsidian-indigo at night
        this.tmpZenith.copy(fogColor).lerp(this.dayZenithTint, 0.28);
        const nightZenithTarget = this.currentNightBoost > 0.5 ? this.bortleNightZenith : this.nightDeepZenith;
        this.tmpZenith.lerp(nightZenithTarget, Math.min(1, clearNight * 0.98));
        this.uniforms.uZenithColor.value.copy(this.tmpZenith);

        // Sun direction & visibility (visible in morning/golden/dusk; sets cleanly at night — no moon)
        this.uniforms.uSunDir.value.copy(sunLightPos).normalize();
        this.uniforms.uSunColor.value.setHex(cfg.sunColor);
        const sunVis = THREE.MathUtils.clamp(1 - starFactor * 1.35, 0, 1) * (1 - rainFactor * 0.85);
        this.uniforms.uSunVisibility.value = sunVis;

        // Night sky star strength (zero light pollution in Salt Flats + Initial Desert)
        this.uniforms.uStarStrength.value = clearNight;
        this.uniforms.uNightBoost.value = this.currentNightBoost;
    }

    public dispose(scene: THREE.Scene): void {
        scene.remove(this.mesh);
        this.mesh.geometry.dispose();
        this.mesh.material.dispose();
    }
}
