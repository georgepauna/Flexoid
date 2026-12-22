import { BufferAttribute, BufferGeometry, DataTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, RepeatWrapping, ShaderChunk } from 'three';
import { HAIRS as SHEET } from './core/builder';

/**
 * How what is alive takes the light, where the style is a real one: skin, eyes and hair. A standard material has light
 * bounce off it where it falls; skin lets it in, and it comes out again a few millimetres on, red going furthest: so a
 * shadow on a face has a warm edge, small dents are softer in red than in blue, and nothing turns grey. The materials
 * stay three's standard ones, with a few lines put into their shader as they are compiled: a file has the plain
 * material, with every texture.
 */
const LIGHTS = '#include <lights_physical_pars_fragment>', BEGIN = '#include <lights_fragment_begin>', MAPS = '#include <lights_fragment_maps>', END = '#include <lights_fragment_end>';

const SKIN = /* glsl */ `
vec3 fleshSmooth; varying float vShade; varying vec3 vBind; varying vec3 vBindN; uniform sampler2D fleshPores; float fleshPit, fleshShine = 1.0;
// how far round a form light gets under the skin, and what a half shadow lets through, by colour
const vec3 fleshWrap = vec3(0.34, 0.12, 0.07);
vec3 fleshShade(float s) { return vec3(pow(s, 0.76), pow(s, 0.96), s); }
void RE_Direct_Skin(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  vec3 L = directLight.direction;
  float nl = dot(geometryNormal, L), ns = dot(fleshSmooth, L);
  // red has forgotten the pores, blue sees them
  vec3 n = mix(vec3(nl), vec3(ns), vec3(0.85, 0.5, 0.3));
  vec3 lit = saturate((n + fleshWrap) / (1.0 + fleshWrap));
  lit = lit * lit * (3.0 - 2.0 * lit) * 0.35 + lit * 0.65;
  reflectedLight.directDiffuse += lit / (1.0 + 0.5 * fleshWrap) * directLight.color * BRDF_Lambert(material.diffuseColor);
  // two shines: the skin's own, broad, and the thin film of oil on it
  PhysicalMaterial oil = material;
  oil.roughness = max(0.2, material.roughness * 0.7);
  vec3 spec = mix(BRDF_GGX(L, geometryViewDir, geometryNormal, material), BRDF_GGX(L, geometryViewDir, geometryNormal, oil), 0.2);
  reflectedLight.directSpecular += saturate(nl) * directLight.color * spec * fleshShine;
}
#undef RE_Direct
#define RE_Direct RE_Direct_Skin
`;

// The skin's own small relief, laid on where the skin is and not where its paint is, so it is as fine on a lip as on a
// cheek. How open its pores are comes with the paint (the red of the roughness).
const PORES = /* glsl */ `
{
  float open = 0.4;
  #ifdef USE_ROUGHNESSMAP
    open = texture2D(roughnessMap, vRoughnessMapUv).r;
  #endif
  vec3 w = pow(abs(normalize(vBindN)), vec3(5.0)), g = vec3(0.0); w /= w.x + w.y + w.z;
  fleshPit = 0.0;
  for (int i = 0; i < 2; i++) {
    float size = i == 0 ? 0.019 : 0.0113, much = i == 0 ? 0.75 : 0.4;
    vec3 p = (i == 0 ? vBind : vBind.yzx * vec3(1.0, -1.0, 1.0) + 0.37) / size, q = i == 0 ? w : w.yzx;
    vec3 a = texture2D(fleshPores, p.zy).rgb - 0.5, b = texture2D(fleshPores, p.xz + 0.31).rgb - 0.5, c = texture2D(fleshPores, p.xy + 0.67).rgb - 0.5;
    vec3 s = q.x * vec3(0.0, a.y, a.x) + q.y * vec3(b.x, 0.0, b.y) + q.z * vec3(c.xy, 0.0);
    g += much * (i == 0 ? s : (s * vec3(1.0, -1.0, 1.0)).zxy);
    fleshPit += much * dot(q, vec3(a.z, b.z, c.z));
  }
  // (the dark at the back of a mouth and up a nose is a hole, not a black thing that shines)
  fleshShine = max(smoothstep(0.03, 0.1, diffuseColor.r), smoothstep(0.02, 0.1, open));
  g *= 2.0 * (0.2 + 0.9 * open);
  fleshPit *= open;
  vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px);
  float det = dot(px, r1);
  normal = normalize(abs(det) * normal - sign(det) * (dot(g, dFdx(vBind)) * r1 + dot(g, dFdy(vBind)) * r2));
  // (a skin mixed on a palette is too orange: the darker, the less colour it has)
  float luma = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  diffuseColor.rgb = mix(vec3(luma), diffuseColor.rgb, mix(0.7, 0.94, smoothstep(0.06, 0.45, luma)));
  diffuseColor.rgb *= 1.0 - fleshPit * vec3(0.35, 0.55, 0.6);
}
`;
let pores: DataTexture | null = null;
/** 19 mm of skin that goes on over its edges: the two slopes of it and how deep it is there. Small plates with fine lines between them, and pores. */
function poreTile(): DataTexture {
  if (pores) return pores;
  const S = 512, h = new Float32Array(S * S), pit = new Float32Array(S * S), hit = (x: number, y: number, k: number) => {
    const v = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453;
    return v - Math.floor(v);
  };
  // the nearest and the next nearest of one jittered point to each of n × n cells
  const near = (u: number, v: number, n: number, k: number): [number, number, number] => {
    const x = u * n, y = v * n, ix = Math.floor(x), iy = Math.floor(y);
    let a = 9, b = 9, id = 0;
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const cx = (ix + i + n) % n, cy = (iy + j + n) % n, dx = ix + i + 0.15 + 0.7 * hit(cx, cy, k) - x, dy = iy + j + 0.15 + 0.7 * hit(cx, cy, k + 1) - y, d = Math.sqrt(dx * dx + dy * dy);
        if (d < a) (b = a), (a = d), (id = hit(cx, cy, k + 2));
        else if (d < b) b = d;
      }
    return [a, b, id];
  };
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const u = x / S, v = y / S, [a1, b1, i1] = near(u, v, 34, 1), [a2, b2] = near(u, v, 15, 5), [p, , ip] = near(u, v, 17, 9);
      const line = Math.max(0, 1 - (b1 - a1) / 0.24), deep = Math.max(0, 1 - (b2 - a2) / 0.13), r = p / (0.1 + 0.13 * ip), hole = r < 1 ? (1 - r * r) ** 2 : 0;
      h[y * S + x] = 0.3 * i1 - 0.45 * line - 0.6 * deep - (0.9 + 1.3 * ip) * hole;
      pit[y * S + x] = Math.min(1, 0.16 * line + 0.2 * deep + 0.85 * hole);
    }
  const d = new Uint8Array(S * S * 4), at = (x: number, y: number) => h[((y + S) % S) * S + ((x + S) % S)], byte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  let mean = 0;
  for (const v of pit) mean += v / pit.length;
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const o = (y * S + x) * 4;
      d[o] = byte(127.5 + 150 * (at(x + 1, y) - at(x - 1, y)));
      d[o + 1] = byte(127.5 + 150 * (at(x, y + 1) - at(x, y - 1)));
      d[o + 2] = byte(127.5 + 255 * (pit[y * S + x] - mean));
      d[o + 3] = 255;
    }
  pores = new DataTexture(d, S, S);
  pores.wrapS = pores.wrapT = RepeatWrapping;
  pores.magFilter = LinearFilter;
  pores.minFilter = LinearMipmapLinearFilter;
  pores.generateMipmaps = true;
  pores.anisotropy = 4;
  pores.needsUpdate = true;
  return pores;
}

const EYE = /* glsl */ `
uniform float fleshIris;
vec3 fleshIn; float fleshIrisHere;
void RE_Direct_Eye(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  vec3 L = directLight.direction;
  // the iris is a dish behind a lens: light from one side falls on its far side; the white lets some in, as skin does
  float iris = saturate(dot(fleshIn, L) * 0.85 + 0.15), nl = dot(fleshIn, L);
  vec3 white = saturate((vec3(nl) + vec3(0.42, 0.24, 0.18)) / vec3(1.42, 1.24, 1.18));
  reflectedLight.directDiffuse += mix(white, vec3(iris) * 1.25, fleshIrisHere) * directLight.color * BRDF_Lambert(material.diffuseColor);
  reflectedLight.directSpecular += saturate(dot(geometryNormal, L)) * directLight.color * BRDF_GGX(L, geometryViewDir, geometryNormal, material);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Eye
`;
// where a place on the eye is: how far from the middle of the iris, and which way out from it that is on the ball
const EYE_AT = /* glsl */ `
vec2 eyeD = vMapUv - 0.5; float eyeK = length(eyeD) / fleshIris;
vec3 eyeN = normalize(vNormal), eyeV = normalize(vViewPosition), eyePx = dFdx(-vViewPosition), eyePy = dFdy(-vViewPosition);
vec2 eyeUx = dFdx(vMapUv), eyeUy = dFdy(vMapUv);
float eyeDet = eyeUx.x * eyeUy.y - eyeUy.x * eyeUx.y; eyeDet = abs(eyeDet) < 1e-12 ? 1e-12 : eyeDet;
vec3 eyeT = (eyePx * eyeUy.y - eyePy * eyeUx.y) / eyeDet, eyeB = (eyePy * eyeUx.x - eyePx * eyeUy.x) / eyeDet;
float eyeS = max(length(eyeT), 1e-6); eyeT /= eyeS; eyeB /= max(length(eyeB), 1e-6);
fleshIrisHere = 1.0 - smoothstep(0.92, 1.06, eyeK);
// the lens bends the line of sight, and the iris lies a third of its own width behind it
vec3 eyeR = refract(-eyeV, eyeN, 0.75);
float eyeDeep = 0.62 * fleshIris * (1.0 - smoothstep(0.55, 1.0, eyeK)) ;
vec2 eyeUv = vMapUv + vec2(dot(eyeR, eyeT), dot(eyeR, eyeB)) / max(0.35, -dot(eyeR, eyeN)) * eyeDeep;
vec4 sampledDiffuseColor = texture2D(map, eyeUv);
diffuseColor *= sampledDiffuseColor;
`;
const EYE_N = /* glsl */ `
{
  vec3 out1 = (eyeT * eyeD.x + eyeB * eyeD.y) / fleshIris;
  fleshIn = normalize(eyeN - out1 * 0.75 * fleshIrisHere);
  // (the lens stands out of the ball: steep at its rim, where it runs into the white)
  normal = normalize(eyeN + out1 * 0.42 * (1.0 - smoothstep(0.85, 1.25, eyeK)));
}
`;

const HAIR = /* glsl */ `
varying vec2 vHair; varying vec3 vFlow; varying float vShade;
vec3 hairT; float hairSheet; float hairTone;
float hairHash(float n) { n = fract(n * 0.1031); n *= n + 33.33; n *= n + n; return fract(n); }
void RE_Direct_Hair(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  vec3 L = directLight.direction, H = normalize(L + geometryViewDir);
  // a hair is a thread: lit all round it, dark where the light comes along it; and the mass of them is a form
  float tl = dot(hairT, L), form = saturate(dot(geometryNormal, L) * 0.7 + 0.3);
  reflectedLight.directDiffuse += sqrt(max(0.0, 1.0 - tl * tl)) * form * directLight.color * BRDF_Lambert(material.diffuseColor) * 1.15;
  // two shines across it: a white one off its scales, nearer the root, and one that has been through it and has its colour
  float shift = 0.09 * (hairTone - 0.5);
  vec3 n1 = normalize(hairT + (shift + 0.055) * geometryNormal), n2 = normalize(hairT + (shift - 0.11) * geometryNormal);
  float a1 = dot(n1, H), a2 = dot(n2, H), s1 = pow(max(0.0, 1.0 - a1 * a1), 70.0), s2 = pow(max(0.0, 1.0 - a2 * a2), 16.0);
  reflectedLight.directSpecular += form * directLight.color * (0.04 * s1 + 0.32 * s2 * sqrt(material.diffuseColor) * (0.4 + 0.6 * hairTone) * 0.35);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Hair
`;
const HAIR_CUT = /* glsl */ `
hairSheet = step(${SHEET - 3}.0, vHair.x);
hairTone = 0.5;
hairT = normalize(vFlow + vec3(1e-9));
diffuseColor.rgb = min(diffuseColor.rgb, vec3(0.62));
float hairPx = max(fwidth(vHair.x), 1e-4);
if (hairSheet > 0.5) {
  diffuseColor.rgb = min(diffuse, vec3(0.62));
  if (vHair.x > ${SHEET - 1}.0) {
    // Which hair, how far from its middle, how long it is: strands first, a millimetre of hairs that lie together, and
    // the single hairs in them by their tone. From afar they are too fine to tell apart, and the sheet is one.
    float at = vHair.x - ${SHEET}.0, v = vHair.y, px = hairPx;
    float id = floor(at), f = fract(at) - 0.5, r1 = hairHash(id), r2 = hairHash(id + 71.3), r3 = hairHash(id + 13.7);
    float fine = hairHash(floor(at * 4.0 + 1.3 * sin(v * 4.0 + 6.28 * r1)) + 31.0);
    f += (0.3 * (r3 - 0.5) + 0.14 * sin(v * (2.0 + 4.0 * r2) + 6.28 * r1)) * v;
    float ends = 0.7 + 0.32 * r2, wide = 0.56 * pow(max(0.0, 1.0 - v / ends), 0.45) * smoothstep(-0.03 + 0.16 * r3 * r3, 0.04 + 0.16 * r3 * r3, v);
    wide = mix(wide, 0.56, 0.75 * (1.0 - smoothstep(0.1, 0.55, v)) * smoothstep(0.0, 0.05 + 0.16 * r3 * r3, v));
    float soft = max(px, 0.06), cover = smoothstep(wide + 0.5 * soft, wide - 0.5 * soft, abs(f));
    cover = mix(cover, step(v, 0.86), smoothstep(0.35, 0.95, px));
    if (cover < 0.12) discard;
    diffuseColor.a = cover;
    float near = 1.0 - smoothstep(0.12, 0.35, px);
    hairTone = mix(r1, 0.5 * r1 + 0.5 * fine, near);
    diffuseColor.rgb *= (0.62 + 0.5 * r1 + 0.34 * (fine - 0.5) * near) * (1.0 - 0.4 * smoothstep(0.15, 0.5, abs(f)) * (1.0 - smoothstep(0.5, 1.2, px)));
  }
}
`;

type Shader = { fragmentShader: string; vertexShader: string; uniforms: Record<string, { value: unknown }> };
const chunk = (s: Shader, from: string, to: string) => {
  if (!s.fragmentShader.includes(from)) return false;
  s.fragmentShader = s.fragmentShader.replace(from, to);
  return true;
};

/** What `skyShade` found, on its way to the pixels. */
const shaded = (s: Shader) => (s.vertexShader = 'attribute float shade; varying float vShade;\n' + s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvShade = shade;'));

/** Skin: light goes in and comes out red. */
export function skinned<T extends MeshStandardMaterial>(m: T): T {
  m.onBeforeCompile = (shader) => {
    const s = shader as unknown as Shader;
    if (![LIGHTS, BEGIN, MAPS, END].every((c) => s.fragmentShader.includes(c))) return;
    chunk(s, LIGHTS, LIGHTS + SKIN);
    // a shadow on skin: its edge glows
    chunk(s, BEGIN, 'fleshSmooth = nonPerturbedNormal;\n' + ShaderChunk.lights_fragment_begin.replace(/directLight\.color \*= (\( directLight\.visible && receiveShadow \) \? [^;]+);/g, 'directLight.color *= fleshShade($1);'));
    shaded(s);
    s.uniforms.fleshPores = { value: poreTile() };
    s.vertexShader = 'varying vec3 vBind; varying vec3 vBindN;\n' + s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvBind = position; vBindN = normal;');
    chunk(s, '#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + PORES);
    chunk(s, MAPS, MAPS + '\n#ifdef USE_ENVMAP\n  iblIrradiance = vec3(mix(iblIrradiance.r, getIBLIrradiance(fleshSmooth).r, 0.85), iblIrradiance.gb);\n  float open = 1.0 - vShade;\n  iblIrradiance *= vec3(pow(open, 0.92), pow(open, 1.08), pow(open, 1.14));\n  radiance *= open * open * fleshShine;\n#endif\n');
  };
  // (a chin is no box: light that came in under it would be on the neck)
  m.shadowSide = DoubleSide;
  m.customProgramCacheKey = () => 'flexoid skin';
  return m;
}

/** An eye: a white that light goes into, an iris behind a wet lens. `iris` is how far out its rim lies in the texture. */
export function eyed<T extends MeshStandardMaterial>(m: T, iris: number): T {
  m.onBeforeCompile = (shader) => {
    const s = shader as unknown as Shader, MAP = '#include <map_fragment>', NORMAL = '#include <normal_fragment_maps>';
    if (![LIGHTS, MAP, NORMAL].every((c) => s.fragmentShader.includes(c))) return;
    s.uniforms.fleshIris = { value: iris };
    chunk(s, LIGHTS, LIGHTS + EYE);
    chunk(s, MAP, EYE_AT);
    chunk(s, NORMAL, EYE_N);
  };
  m.customProgramCacheKey = () => 'flexoid eye';
  return m;
}

/** Hair: light runs across it in two bands, and the sheets a lock is made of (`SHEET`) are cut into single hairs. */
export function haired<T extends MeshStandardMaterial>(m: T): T {
  m.onBeforeCompile = (shader) => {
    const s = shader as unknown as Shader, MAP = '#include <map_fragment>', UV = '#include <uv_vertex>', BENT = '#include <skinnormal_vertex>';
    if (![LIGHTS, MAP].every((c) => s.fragmentShader.includes(c)) || !s.vertexShader.includes(UV)) return;
    s.vertexShader = 'attribute vec3 flow; varying vec3 vFlow; varying vec2 vHair;\n' + s.vertexShader.replace(UV, UV + '\nvHair = uv; vFlow = flow;').replace(BENT, BENT + '\n#ifdef USE_SKINNING\n  vFlow = (skinMatrix * vec4(vFlow, 0.0)).xyz;\n#endif\nvFlow = (modelViewMatrix * vec4(vFlow, 0.0)).xyz;');
    chunk(s, LIGHTS, LIGHTS + HAIR);
    chunk(s, MAP, MAP + HAIR_CUT);
    // (a sheet has no place on the tiles)
    chunk(s, '#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif (hairSheet > 0.5) roughnessFactor = 0.5;\nmetalnessFactor = 0.0;');
    chunk(s, '#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (hairSheet > 0.5) normal = nonPerturbedNormal;');
    shaded(s);
    chunk(s, MAPS, MAPS + '\niblIrradiance *= 1.0 - 0.85 * vShade;\nradiance *= (1.0 - vShade) * 0.3 * (0.4 + 1.2 * hairTone) * mix(vec3(1.0), sqrt(material.diffuseColor) * 1.6, 0.7);');
  };
  m.alphaToCoverage = true;
  m.customProgramCacheKey = () => 'flexoid hair';
  return m;
}

/** Which way the hair of a mesh runs at each vertex, along the second of its texture's ways: an attribute (`flow`) of its own. */
export function flowing(geometry: BufferGeometry): void {
  const P = geometry.getAttribute('position').array, T = geometry.getAttribute('uv').array, I = geometry.index!.array, out = new Float32Array(P.length);
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2], u1 = T[b * 2] - T[a * 2], v1 = T[b * 2 + 1] - T[a * 2 + 1], u2 = T[c * 2] - T[a * 2], v2 = T[c * 2 + 1] - T[a * 2 + 1], d = u1 * v2 - u2 * v1;
    if (Math.abs(d) < 1e-12) continue;
    const f = [0, 1, 2].map((k) => ((P[c * 3 + k] - P[a * 3 + k]) * u1 - (P[b * 3 + k] - P[a * 3 + k]) * u2) / d), l = Math.hypot(...f) || 1;
    for (const v of [a, b, c]) for (let k = 0; k < 3; k++) out[v * 3 + k] += f[k] / l;
  }
  geometry.setAttribute('flow', new BufferAttribute(out, 3));
}
