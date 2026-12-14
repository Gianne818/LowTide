#define MAX_RIPPLES 10

uniform float uTime;
uniform float uTideY;
uniform float uWorldSize;
uniform sampler2D uHeightMap;
uniform sampler2D uNoiseTex;
uniform float uHasRipples;
uniform vec3 uDeepColor;
uniform vec3 uShallowColor;
uniform vec3 uDappleColor;
uniform vec3 uFoamColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uNightReflect;
uniform float uLowQuality;
uniform vec4 uRipples[MAX_RIPPLES];

varying vec3 vWorldPos;
varying float vFogDepth;

float vnoise(vec2 p) {
  return texture2D(uNoiseTex, p * 0.0078125).r;
}

float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec3 reflectedStarColor(float t) {
  if (t < 0.35) return mix(vec3(0.70, 0.84, 1.0), vec3(0.94, 0.97, 1.0), t / 0.35);
  if (t < 0.75) return mix(vec3(0.94, 0.97, 1.0), vec3(1.0, 0.95, 0.86), (t - 0.35) / 0.40);
  return mix(vec3(1.0, 0.95, 0.86), vec3(1.0, 0.80, 0.62), (t - 0.75) / 0.25);
}

vec3 reflectedStarLayer(vec2 uv, float scale, float density, float maxRad, float timeScale) {
  vec2 gv = fract(uv * scale) - 0.5;
  vec2 id = floor(uv * scale);
  float rnd = hash21(id);
  if (rnd < density) return vec3(0.0);
  vec2 offset = vec2(fract(rnd * 31.7) - 0.5, fract(rnd * 67.3) - 0.5) * 0.72;
  float d = length(gv - offset);
  float mag = pow((rnd - density) / max(0.0001, 1.0 - density), 2.2);
  float rad = mix(maxRad * 0.42, maxRad, mag);
  float core = exp(-(d * d) / max(0.00001, rad * rad));
  float twinkle = 0.72 + 0.28 * sin(uTime * timeScale + rnd * 94.24);
  return reflectedStarColor(hash21(id + 41.3)) * core * mix(0.30, 1.35, mag) * twinkle;
}

void main() {
  vec2 wp = vWorldPos.xz;
  vec2 hUv = wp / uWorldSize + 0.5;
  float terrainH = -4.0;
  float foamMask = 0.0;

  if (hUv.x >= 0.0 && hUv.x <= 1.0 && hUv.y >= 0.0 && hUv.y <= 1.0) {
    vec4 hm = texture2D(uHeightMap, hUv);
    terrainH = hm.r * 8.0 - 4.0;
    foamMask = hm.g;
  }

  float depth = max(0.0, uTideY - terrainH);

  // Base shallow-to-deep tranquil seafoam palette
  float shallowFactor = 1.0 - smoothstep(0.0, 0.95, depth);
  vec3 col = mix(uDeepColor, uShallowColor, shallowFactor * 0.85);

  // Soft painterly drifting light dapples across the open ocean (calmed on glassy night salt flats)
  vec2 dUv = wp * 0.21 + vec2(uTime * 0.045, uTime * 0.028);
  float n1 = vnoise(dUv);
  float n2 = vnoise(wp * 0.14 - vec2(uTime * 0.03, -uTime * 0.025) + 3.1);
  float dapple = smoothstep(0.54, 0.78, (n1 * 0.6 + n2 * 0.4));
  col = mix(col, uDappleColor, dapple * 0.28 * (1.0 - uNightReflect * 0.78));

  // Subtle shimmer glint waves
  float glint = sin(wp.x * 1.15 + wp.y * 0.75 + uTime * 1.25) * 0.5 + 0.5;
  col += uFoamColor * smoothstep(0.92, 1.0, glint * n1) * 0.07;

  // Soft animated shoreline foam ribbon hugging coastlines, stepping stones & deep sea boulders
  float foamWave = sin(depth * 26.0 - uTime * 2.1 + vnoise(wp * 0.7) * 3.0);
  float shoreBand = smoothstep(0.14, 0.01, depth);
  float outerLine = smoothstep(0.16, 0.07, abs(depth - 0.14)) * smoothstep(0.20, 0.78, foamWave) * 0.36;
  float stoneTideFade = mix(smoothstep(0.32, 0.04, uTideY), 1.0, smoothstep(-0.4, -0.8, terrainH));
  float stoneRim = smoothstep(0.12, 0.65, foamMask) * stoneTideFade * (0.28 + 0.14 * sin(uTime * 2.0 + wp.x));
  float foamAmt = clamp(shoreBand * 0.42 + outerLine + stoneRim, 0.0, 0.68);
  col = mix(col, uFoamColor, foamAmt);

  // Expanding interactive water ripple rings (wading, skipping stones, koi, rain)
  if (uHasRipples > 0.5) {
    float rippleSum = 0.0;
    for (int i = 0; i < MAX_RIPPLES; i++) {
      vec4 rp = uRipples[i];
      float age = uTime - rp.z;
      if (age > 0.0 && age < 2.6 && rp.w > 0.0) {
        float rad = age * 1.35 + 0.12;
        float dist = length(wp - rp.xy);
        float ring = smoothstep(0.13, 0.0, abs(dist - rad));
        float fade = (1.0 - age / 2.6);
        rippleSum += ring * fade * fade * rp.w;
      }
    }
    col = mix(col, uFoamColor, clamp(rippleSum * 0.62, 0.0, 0.72));
  }

  // Night sky water reflection (full dark mirror in Salt Flats; very subtle starlight shimmer elsewhere; off in desert)
  if (uNightReflect > 0.01) {
    float calmMask = (1.0 - foamAmt * 0.9) * smoothstep(0.015, 0.12, depth);
    float refl = uNightReflect * calmMask;
    if (refl > 0.005) {
      vec2 waveDistort = vec2(n1 - 0.5, n2 - 0.5) * 0.18;
      vec2 rUv = (wp + waveDistort) * 0.085;
      float mirrorStrength = smoothstep(0.24, 0.85, uNightReflect);

      // Dark obsidian-indigo mirror surface only in Salt Flats (regular waters stay natural coastal night)
      vec3 nightMirrorTint = vec3(0.010, 0.020, 0.052);
      col = mix(col, nightMirrorTint, refl * 0.72 * mirrorStrength);

      // Whisper-soft reflected Milky Way sheen (strongest in Salt Flats, barely a hint elsewhere)
      float cloudA = vnoise((wp + waveDistort) * 0.10 + vec2(4.2, -3.1));
      float cloudB = vnoise((wp + waveDistort) * 0.24 + vec2(-7.5, 5.4));
      float band = (wp.x * 0.026 + wp.y * 0.020) + (cloudA - 0.5) * 0.55;
      float mwSpine = exp(-band * band * 6.0);
      float rift = smoothstep(0.40, 0.68, cloudB * 0.7 + cloudA * 0.3) * exp(-band * band * 14.0);
      float mw = mwSpine * smoothstep(0.32, 0.82, cloudA * 0.65 + cloudB * 0.35) * (1.0 - rift * 0.85);
      vec3 mwTint = mix(vec3(0.10, 0.17, 0.36), vec3(0.32, 0.30, 0.42), cloudA);
      col += mwTint * mw * refl * (0.06 + 0.18 * mirrorStrength);

      // Crisp pinpoint reflected stars (full mirror on Salt Flats; skipped outside Salt Flats where uNightReflect <= 0.22)
      if (uNightReflect > 0.22) {
        vec3 rStars = reflectedStarLayer(rUv, 6.8, 0.88, 0.036, 1.9) * 0.85;
        if (uLowQuality < 0.5) {
          rStars += reflectedStarLayer(rUv + vec2(0.37, 0.19), 15.0, 0.82, 0.038, 2.6) * 0.52;
          rStars += reflectedStarLayer(rUv + vec2(0.71, 0.53), 30.0, 0.78, 0.044, 3.2) * 0.30 * mirrorStrength;
        }
        col += rStars * refl;
      }
    }
  }

  // Exponential distance fog matching scene fog seamlessly + gentle far-horizon fade
  float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
  col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

  // Clearer glaze over ultra-shallow tidal sandbars while keeping swimming koi visible,
  // while smoothly hiding the outer seabed-mesh border in deep off-shore water
  float edgeMask = smoothstep(0.41, 0.495, max(abs(hUv.x - 0.5), abs(hUv.y - 0.5)));
  float horizonFade = 1.0 - smoothstep(125.0, 175.0, length(wp));
  float baseAlpha = mix(0.18, 0.78, smoothstep(0.01, 0.55, depth));
  float alpha = mix(baseAlpha, 0.98, edgeMask) * horizonFade;
  gl_FragColor = vec4(col, alpha);

  #include <colorspace_fragment>
}