import { type Material, type MeshStandardMaterial, ShaderChunk } from 'three';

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
/** three's own sum over the lights, held where the lamps are in it and the sun is not yet. */
const LAMPS = ShaderChunk.lights_fragment_begin.replace(/#if \( NUM_(SUN|DIR)_LIGHTS > 0 \) && /, (sun) => `#if defined( RE_Direct ) && defined( TONE_MAPPING )
	{ vec3 back = reflectedLight.directDiffuse; float much = max( back.r, max( back.g, back.b ) ) * toneMappingExposure / ${float(HELD)}; if ( much > 1.0 ) reflectedLight.directDiffuse = back * pow( much, ${float(SLOW - 1)} ); }
#endif
${sun}`);

/**
 * How a triangle of the faceted look takes the light: all of it alike. Its normal is one (`flatShading`), and here the
 * place a lamp's light is worked out for is one as well, that of one of its corners; only what throws a shadow on it
 * may cross it. What glows says how much in the first number of `uv`, which has no picture to name a place on.
 * (A few lines put into three's own shader, as in `cel.ts`: a file has the plain material.) `told`: the mesh is that of
 * a game build, whose colours are as they are drawn and stand on one corner of each triangle.
 */
/** Which materials take the light so: `told` on the mesh of a game build, and `own` on one whose triangles have corners of their own. */
export const facetLitOf = new WeakMap<Material, 'told' | 'own'>();
export function facetLit<T extends MeshStandardMaterial>(m: T, told = false): T {
  m.flatShading = true;
  facetLitOf.set(m, told ? 'told' : 'own');
  m.onBeforeCompile = (s) => {
    const flat = (code: string, chunk: 'color_pars_vertex' | 'color_pars_fragment') => (told ? code.replace(`#include <${chunk}>`, ShaderChunk[chunk].replaceAll('varying', 'flat varying')) : code);
    s.vertexShader = flat(s.vertexShader, 'color_pars_vertex'), s.fragmentShader = flat(s.fragmentShader, 'color_pars_fragment');
    const glow = !!m.userData.glows;
    s.vertexShader = s.vertexShader
      .replace('varying vec3 vViewPosition;', `varying vec3 vViewPosition;\nflat varying vec3 vFacet;${glow ? '\nflat varying float vGlow;' : ''}`)
      .replace('vViewPosition = - mvPosition.xyz;', `vViewPosition = - mvPosition.xyz;\n\tvFacet = mvPosition.xyz;${glow ? '\n\tvGlow = uv.x;' : ''}`);
    s.fragmentShader = s.fragmentShader
      .replace('varying vec3 vViewPosition;', `varying vec3 vViewPosition;\nflat varying vec3 vFacet;${glow ? '\nflat varying float vGlow;' : ''}`)
      .replace('#include <lights_fragment_begin>', `#define vViewPosition ( - vFacet )\n${LAMPS}\n#undef vViewPosition`);
    if (!told) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb = mix( diffuseColor.rgb, vec3( dot( diffuseColor.rgb, vec3( ${LIGHT.join(', ')} ) ) ), ${GREY} ) + ${LEAST};`);
    if (glow) s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vGlow * diffuseColor.rgb;');
  };
  m.customProgramCacheKey = () => `flexoid facet${m.userData.glows ? ' glow' : ''}${told ? ' told' : ''}`;
  return m;
}
