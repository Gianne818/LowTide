uniform float uTime;

varying vec3 vWorldPos;
varying float vFogDepth;

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float swell = sin(wp.x * 0.25 + uTime * 0.75) * cos(wp.z * 0.22 - uTime * 0.55) * 0.022;
  wp.y += swell;
  vWorldPos = wp.xyz;
  vec4 mvPosition = viewMatrix * wp;
  vFogDepth = -mvPosition.z;
  gl_Position = projectionMatrix * mvPosition;
}