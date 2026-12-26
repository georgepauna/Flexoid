import { type Material, type MeshStandardMaterial, ShaderChunk } from 'three';
import { netTexture, PAINT_FRAGMENT, PAINT_VERTEX } from './paint';

/**
 * Colours lie nearer each other here than as they are chosen, as paint on one canvas does: each has so much of its own
 * grey in it, and none is as dark as nothing.
 */
export const GREY = 0.16, LEAST = 0.014;
/** How light a colour is, by its three shares of light. */
export const LIGHT: [number, number, number] = [0.2126, 0.7152, 0.0722];
/** A colour as it is drawn. */
export const greyed = (r: number, g: number, b: number): [number, number, number] => {
  const l = GREY * (r * LIGHT[0] + g * LIGHT[1] + b * LIGHT[2]) + LEAST;
  return [r * (1 - GREY) + l, g * (1 - GREY) + l, b * (1 - GREY) + l];
};
/** And back. */
export const ungreyed = (r: number, g: number, b: number): [number, number, number] => {
  const l = (r * LIGHT[0] + g * LIGHT[1] + b * LIGHT[2] - LEAST) * GREY + LEAST;
  return [(r - l) / (1 - GREY), (g - l) / (1 - GREY), (b - l) / (1 - GREY)];
};

/**
 * What is given back of lamps, as paint would: past so much of what the picture can show it grows with this power only.
 * White hair by a lamp is white then and has its triangles still, and does not shine by itself.
 */
export const HELD = 0.5, SLOW = 0.3;
const float = (x: number) => x.toFixed(3);
/**
 * A sash throws a shadow on the robe it lies on, and by a light from the side a thumb's breadth of cloth throws one of a
 * hand's breadth: too fine for any shadow map, so it comes out as a torn dark mark on a flat triangle. What stands off less than this (metres) throws none here.
 */
const CLEAR = 0.025;
const SHADOWS = ShaderChunk.shadowmap_vertex.replaceAll('.shadowNormalBias', `.shadowNormalBias + ${CLEAR.toFixed(3)}`).replace(/shadowWorldNormal \* (\w+\[ \w+ \]\.shadowNormalBias \+ [\d.]+)/g, 'shadowWorldNormal * ( $1 )');
/** three's own sum over the lights, held where the lamps are in it and the sun is not yet. */
const LAMPS = ShaderChunk.lights_fragment_begin.replace(/#if \( NUM_(SUN|DIR)_LIGHTS > 0 \) && /, (sun) => `#if defined( RE_Direct ) && defined( TONE_MAPPING )
	{ vec3 back = reflectedLight.directDiffuse; float much = max( back.r, max( back.g, back.b ) ) * toneMappingExposure / ${float(HELD)}; if ( much > 1.0 ) reflectedLight.directDiffuse = back * pow( much, ${float(SLOW - 1)} ); }
#endif
${sun}`);

/**
 * How a triangle of the faceted look takes the light: all of it alike. Its normal is one (what the mesh says, see `facing` in
 * index.ts), and here the
 * place a lamp's light is worked out for is one as well, that of one of its corners; only what throws a shadow on it
 * may cross it, and the paint it is painted in (`paint.ts`). The paint's numbers are in `uv`, which
 * has no picture to name a place on; what has no paint and glows says how much in the first of them.
 * (A few lines put into three's own shader, as in `cel.ts`: a file has the plain material.) `told`: the mesh is that of
 * a game build, whose colours are as they are drawn and stand on one corner of each triangle.
 */
/** Which materials take the light so: `told` on the mesh of a game build, and `own` on one whose triangles have corners of their own. */
export const facetLitOf = new WeakMap<Material, 'told' | 'own'>();
export function facetLit<T extends MeshStandardMaterial>(m: T, told = false): T {
  m.flatShading = true;
  facetLitOf.set(m, told ? 'told' : 'own');
  m.onBeforeCompile = (s) => {
    // (what a face shape moves is lit by the flat side it has just then, unless the mesh says how that turns)
    const { morphTargets, morphNormals } = s as unknown as { morphTargets?: boolean; morphNormals?: boolean }, ways = !morphTargets || !!morphNormals;
    if (ways) {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nflat varying vec3 vFaces;').replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\nvFaces = transformedNormal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nflat varying vec3 vFaces;').replace('#include <normal_fragment_begin>', 'float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;\nvec3 normal = normalize( vFaces ) * faceDirection, nonPerturbedNormal = normal;');
    }
    const flat = (code: string, chunk: 'color_pars_vertex' | 'color_pars_fragment') => (told ? code.replace(`#include <${chunk}>`, ShaderChunk[chunk].replaceAll('varying', 'flat varying')) : code);
    s.vertexShader = flat(s.vertexShader, 'color_pars_vertex'), s.fragmentShader = flat(s.fragmentShader, 'color_pars_fragment');
    const glow = !!m.userData.glows;
    s.uniforms.uNet = { value: netTexture() };
    s.vertexShader = s.vertexShader
      .replace('#include <shadowmap_vertex>', SHADOWS)
      .replace('varying vec3 vViewPosition;', `varying vec3 vViewPosition;\nflat varying vec3 vFacet;${glow ? '\nflat varying float vGlow;' : ''}${PAINT_VERTEX}`)
      .replace('vViewPosition = - mvPosition.xyz;', `vViewPosition = - mvPosition.xyz;\n\tvFacet = mvPosition.xyz;\n\tpainted( uv, position, normal );${glow ? '\n\tvGlow = uv.y > 0.0 ? 0.0 : uv.x;' : ''}`);
    s.fragmentShader = s.fragmentShader
      .replace('varying vec3 vViewPosition;', `varying vec3 vViewPosition;\nflat varying vec3 vFacet;${glow ? '\nflat varying float vGlow;' : ''}${PAINT_FRAGMENT}`)
      .replace('#include <lights_fragment_begin>', `#define vViewPosition ( - vFacet )\n${LAMPS}\n#undef vViewPosition`);
    if (!told) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb = mix( diffuseColor.rgb, vec3( dot( diffuseColor.rgb, vec3( ${LIGHT.join(', ')} ) ) ), ${GREY} ) + ${LEAST};`);
    s.fragmentShader = s.fragmentShader.replace('#include <alphamap_fragment>', 'diffuseColor.rgb *= paint( diffuseColor.rgb );\n#include <alphamap_fragment>');
    if (glow) s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vGlow * diffuseColor.rgb;');
  };
  m.customProgramCacheKey = () => `flexoid facet${m.userData.glows ? ' glow' : ''}${told ? ' told' : ''}`;
  return m;
}
