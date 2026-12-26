#version 450
#extension GL_GOOGLE_include_directive : require
#define FLEX_FRAGMENT
#include "../flex/flex_frame.glsl"
layout(push_constant) uniform Ground { vec4 color; vec4 land; } ground;
layout(location = 0) in vec3 inAt;
layout(location = 1) in vec3 inNormal;
layout(location = 0) out vec4 outColor;
#ifdef INK
layout(location = 1) out vec4 outInk;
#endif
float hash(vec2 p) { p = fract(p * vec2(0.3183099, 0.3678794) + 0.1); p *= 17.0; return fract(p.x * p.y * (p.x + p.y)); }
float noise(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float far = length(inAt - flex.eye.xyz), fine = noise(inAt.xz * 14.0) * smoothstep(40.0, 8.0, far) + 0.5 * smoothstep(8.0, 40.0, far);
  float l = noise(inAt.xz * 0.11) + 0.6 * noise(inAt.xz * 0.53);
  vec3 c = ground.color.rgb * (0.62 + 0.36 * l) * (0.82 + 0.36 * fine);
  vec3 n = inNormal, lit = c * (flex.sun.rgb * flexClouds(inAt) * flexSunlit(inAt, n) * max(dot(flex.sunTo.xyz, n), 0.0) / 3.14159265 + flexSky(n));
  for (int i = 0; i < int(flex.count.y); i++) {
    FlexLamp k = flexLamps.lamp[i];
    vec3 to = k.at.xyz - inAt;
    float d = length(to), q = min(d / abs(k.at.w), 1.0);
    q = 1.0 - q * q, lit += c * k.light.rgb * max(dot(to, n) / d, 0.0) / (0.32 + d * d * 0.55) * q * q;
  }
  outColor = flexOut(flexAir(lit, inAt), 1.0);
#ifdef INK
  outInk = flexInk(n, 0u);
#endif
}
