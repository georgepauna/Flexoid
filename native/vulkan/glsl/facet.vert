#version 450
#extension GL_GOOGLE_include_directive : require
#include "../flex/flex_frame.glsl"
#include "figures.glsl"
#include "paint.glsl"
// A corner of a figure of flat triangles (`Level::faceted`). A triangle is what its first corner says, all over: it is lit here,
// once for all the pixels it has, and all that is left to do for each of them is to ask whether the sun gets there.
layout(location = 0) in uvec4 inAt;
layout(location = 1) in uvec4 inBones;
layout(location = 2) in vec4 inHung;
layout(location = 3) in vec4 inFacing;
layout(location = 4) in vec4 inTint;
layout(location = 0) out vec3 outAt;
layout(location = 1) flat out vec3 outNormal;
/** What it gives back of the sun, where that comes to it; and of everything else, with what it gives by itself. */
layout(location = 2) flat out vec4 outSun;
layout(location = 3) flat out vec3 outRound;
#ifdef SURFACE
// (a game may change the colour of each pixel: the light comes without it then, and the colour, with how much it glows, and the lamps by themselves)
layout(location = 11) out vec4 outMade;
layout(location = 12) flat out uvec2 outWorn;
layout(location = 13) flat out vec4 outOwn;
layout(location = 14) flat out vec3 outLamps;
invariant gl_Position;
#endif

/** The lamps of the frame that reach the figure, as figure.frag has them. */
vec3 lampsNear(vec3 at, vec3 n, uint which) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    uint k = which >> i * 8 & 255u;
    if (k == 255u) break;
    FlexLamp l = flexLamps.lamp[k];
    vec3 to = l.at.xyz - at;
    float d = length(to), reach = abs(l.at.w), q = min(d / reach, 1.0), ph = dot(l.at.xyz, vec3(3.1, 5.7, 4.3)), t = flex.eye.w;
    float waver = 1.0 - l.light.w * (0.5 + 0.28 * sin(t * 7.3 + ph) + 0.2 * sin(t * 13.1 + ph * 2.3) + 0.14 * sin(t * 3.7 + ph * 0.7));
    q = 1.0 - q * q;
    sum += l.light.rgb * waver * max(dot(n, to / max(d, 0.001)) * 0.86 + 0.14, 0.0) / (0.32 + d * d * 0.55) * q * q;
  }
  return sum;
}
vec3 unfolded(vec2 e) { e = e * 2.0 - 1.0; vec3 n = vec3(e, 1.0 - abs(e.x) - abs(e.y)); if (n.z < 0.0) n.xy = (1.0 - abs(n.yx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0); return normalize(n); }
void main() {
  One o = ones.of[gl_InstanceIndex];
  vec3 p = o.box.xyz + vec3(inAt.xyz) * o.box.w, n = unfolded(inFacing.xy), c = inTint.rgb;
  vec2 said = o.laid.xy + inFacing.zw * 65535.0 * o.laid.zw;
  painted(said, p, n);
#ifdef SURFACE
  outMade = vec4(p, timeOf(o.more.w, inBones, inHung, p)), outWorn = o.more.yz;
#endif
  // (more of the paint shows on what is dark: `DARK` in src/facet/paint.ts)
  outBrush.y *= 0.42 / (0.21 + sqrt(dot(max(c, vec3(0.0)), vec3(0.2126, 0.7152, 0.0722))));
  uint first = o.what.y & 0xffffffu, many = o.what.y >> 24, own = uint(gl_VertexIndex) - o.what.z;
  for (uint i = first; i < first + many; i++) {
    Move m = moves.of[i];
    p += offset(m.at + own) * (o.steps.x * m.much);
    if (m.turn != ~0u) n += offset(m.turn + own) * (o.steps.y * m.much);
    if (m.tint != ~0u) c += offset(m.tint + own) * (o.steps.z * m.much);
  }
  vec4 x, y, z, q = vec4(p, 1.0);
  hung(o.what.x, inBones, inHung, x, y, z);
  outAt = vec3(dot(x, q), dot(y, q), dot(z, q));
  n = normalize(vec3(dot(x.xyz, n), dot(y.xyz, n), dot(z.xyz, n)));
  // (a triangle that is seen from behind, the lining of a sleeve, looks the other way; one that is seen from its edge is not taken for that: its normal is nearer the smooth form than its flat side is, and a bend may have turned it)
  if (dot(n, normalize(flex.eye.xyz - outAt)) < -0.3) n = -n;
  outNormal = n, c = max(c, vec3(0.0));
#ifdef SURFACE
  outOwn = vec4(c, said.y > 0.0 ? 0.0 : said.x), outLamps = lampsNear(outAt, n, o.more.x);
  outSun = vec4(flex.sun.rgb * (max(dot(n, flex.sunTo.xyz), 0.0) / 3.14159265 * flexClouds(outAt)), inTint.a);
  outRound = flexSky(n) * o.steps.w + flexSecond(n);
#else
  outSun = vec4(c * flex.sun.rgb * (max(dot(n, flex.sunTo.xyz), 0.0) / 3.14159265 * flexClouds(outAt)), inTint.a);
  outRound = c * (flexSky(n) * o.steps.w + flexSecond(n) + (said.y > 0.0 ? 0.0 : said.x)) + held(c * lampsNear(outAt, n, o.more.x));
#endif
  gl_Position = flex.clip * vec4(outAt, 1.0);
}
