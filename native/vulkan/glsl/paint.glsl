// What is inside a triangle of the faceted look, from its two numbers (native/src/facet/paint.h): a slow change of lightness
// from one side to the other, soft blots with fine short dabs in them, along one side a thin line, as of a crease in paper, and on
// cloth a net of smaller triangles. The numbers and the sums are those of src/facet/paint.ts.
/** What is given back of lamps, as paint would: past half of what the picture can show it grows ever more slowly (`HELD` in src/facet/light.ts), so that white hair by a lamp is white and has its triangles still, and does not shine by itself. */
vec3 held(vec3 c) { float l = max(c.r, max(c.g, c.b)) * flex.tone.x / 0.5; return l > 1.0 ? c * pow(l, -0.7) : c; }
#ifndef FLEX_FRAGMENT
layout(location = 4) out vec3 outOn;
layout(location = 5) flat out vec4 outAlong;
layout(location = 6) flat out vec4 outAcross;
/** How big, how much of the paint shows, and how many pixels of the picture go to a metre. */
layout(location = 7) flat out vec3 outBrush;
layout(location = 8) flat out vec3 outSlope;
/** How a place in the triangle is one in the picture: turned and stretched so, and put there; and in which of its four numbers. */
layout(location = 9) flat out vec4 outNet;
layout(location = 10) flat out vec3 outLaid;
/** `p` and `n`: where a corner is on the figure as it was modelled, and which way its triangle faces there. */
void painted(vec2 said, vec3 p, vec3 n) {
  float w = floor(said.y * 65535.0 + 0.5), much = floor(w / 16384.0), size = floor(w / 512.0) - much * 32.0, a = mod(w, 512.0) * (6.2831853 / 512.0);
  vec3 t = normalize(abs(n.y) > 0.9 ? vec3(0.0, -n.z, n.y) : vec3(n.z, 0.0, -n.x)), r = fract(w * vec3(0.61803, 0.41421, 0.73205));
  t = cos(a) * t + sin(a) * cross(n, t);
  vec3 b = cross(n, t);
  size = 0.004 * pow(1.17, size + 0.5);
  outOn = p, outAlong = vec4(t, -dot(t, p)), outAcross = vec4(b, -dot(b, p));
  outSlope = vec3(vec2(cos(r.y * 6.2832), sin(r.y * 6.2832)) * (0.6 + 0.8 * r.z) * 0.44, (r.z < 0.4 ? 1.0 : r.z < 0.62 ? -1.0 : 0.0) * 0.7);
  much = much < 0.5 ? 0.0 : much < 1.5 ? 0.5 : much < 2.5 ? 0.75 : 1.0;
  float form = floor(said.x * 65535.0 + 0.5), k = floor(r.x * 4.0);
  if (much > 0.9 && form > 0.5) {
    float far = floor(form / 2048.0), along = floor(form / 32.0) - far * 64.0, off = mod(form, 32.0);
    vec3 at = vec3(far * 1.8 / 31.0, along * 2.8 / 63.0 - 1.0, off * 1.55 / 31.0) * size;
    outNet = vec4(1.0 / at.x, -at.y / (at.x * at.z), 0.0, 1.0 / at.z) * 120.0;
    outLaid = vec3(vec2(mod(k, 2.0), floor(k / 2.0)) * 128.0 + 4.0, size < 0.049 ? 0.0 : size < 0.064 ? 1.0 : size < 0.085 ? 2.0 : 3.0);
  } else {
    vec2 c = vec2(cos(r.x * 6.2832), sin(r.x * 6.2832)) * 3.0 / max(0.0017, size * 0.025);
    outNet = vec4(c.x, c.y, -c.y, c.x);
    outLaid = vec3(358.4 + 51.2 * r.y - size * dot(outNet.xy, vec2(0.5, 0.29)), 102.4 + 51.2 * r.z - size * dot(outNet.zw, vec2(0.5, 0.29)), k);
  }
  outBrush = vec3(size, much, max(length(outNet.xz), length(outNet.yw)));
}
#else
layout(location = 4) in vec3 inOn;
layout(location = 5) flat in vec4 inAlong;
layout(location = 6) flat in vec4 inAcross;
layout(location = 7) flat in vec3 inBrush;
layout(location = 8) flat in vec3 inSlope;
layout(location = 9) flat in vec4 inNet;
layout(location = 10) flat in vec3 inLaid;
/** The one picture of the look (`netPicture`), with every smaller size of it. */
layout(set = 2, binding = 0) uniform sampler2D net;
/** What the light a pixel gives back is multiplied by. The dabs go as they get finer than pixels; a triangle twenty pixels broad has half of the paint, and one of less than sixteen none. */
float paint() {
  vec2 q = vec2(dot(inAlong, vec4(inOn, 1.0)), dot(inAcross, vec4(inOn, 1.0)));
  float pixel = max(length(dFdx(q)), length(dFdy(q))), size = inBrush.x, much = inBrush.y * (1.0 - smoothstep(0.036, 0.064, pixel / size));
  if (much <= 0.0) return 1.0;
  vec4 four = textureLod(net, (inLaid.xy + vec2(dot(inNet.xy, q), dot(inNet.zw, q))) / vec2(512.0, 256.0), log2(pixel * inBrush.z));
  float got = 2.0 * dot(four, vec4(equal(vec4(0.0, 1.0, 2.0, 3.0), vec4(inLaid.z)))) - 1.0;
  float line = inSlope.z * (1.0 - smoothstep(0.0, max(0.0022, 1.6 * pixel), q.y));
  // (what is dark by several of them at once is a dark of the colour still, and not black)
  float all = much * (dot(q / size - vec2(0.5, 0.29), inSlope.xy) + got + line);
  return all < 0.0 ? 1.0 / (1.0 - all) : 1.0 + all;
}
#endif
