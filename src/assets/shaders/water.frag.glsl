#define MAX_RIPPLES 10

uniform float uTime;
uniform float uTideY;
uniform float uWorldSize;
uniform sampler2D uHeightMap;
uniform vec3 uDeepColor;
uniform vec3 uShallowColor;
uniform vec3 uDappleColor;
uniform vec3 uFoamColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec4 uRipples[MAX_RIPPLES];

varying vec3 vWorldPos;
varying float vFogDepth;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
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
  vec2 wp = vWorldPos.xz;
  vec2 hUv = wp / uWorldSize + 0.5;
  float terrainH = -1.05;
  float foamMask = 0.0;

  if (hUv.x >= 0.0 && hUv.x <= 1.0 && hUv.y >= 0.0 && hUv.y <= 1.0) {
    vec4 hm = texture2D(uHeightMap, hUv);
    terrainH = hm.r * 5.0 - 1.2;
    foamMask = hm.g;
  }

  float depth = max(0.0, uTideY - terrainH);

  // Base shallow-to-deep tranquil seafoam palette
  float shallowFactor = 1.0 - smoothstep(0.0, 0.95, depth);
  vec3 col = mix(uDeepColor, uShallowColor, shallowFactor * 0.85);

  // Soft painterly drifting light dapples across the open ocean
  vec2 dUv = wp * 0.21 + vec2(uTime * 0.045, uTime * 0.028);
  float n1 = vnoise(dUv);
  float n2 = vnoise(wp * 0.14 - vec2(uTime * 0.03, -uTime * 0.025) + 3.1);
  float dapple = smoothstep(0.54, 0.78, (n1 * 0.6 + n2 * 0.4));
  col = mix(col, uDappleColor, dapple * 0.28);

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