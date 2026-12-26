import type { MeshStandardMaterial } from 'three';

/**
 * How a triangle of the faceted look takes the light: all of it alike. Its normal is one (`flatShading`), and here the
 * place a lamp's light is worked out for is one as well, that of one of its corners; only what throws a shadow on it
 * may cross it. What glows says how much in the first number of `uv`, which has no picture to name a place on.
 * (A few lines put into three's own shader, as in `cel.ts`: a file has the plain material.)
 */
export function facetLit<T extends MeshStandardMaterial>(m: T): T {
  m.flatShading = true;
  m.onBeforeCompile = (s) => {
    const glow = !!m.userData.glows;
    s.vertexShader = s.vertexShader
      .replace('varying vec3 vViewPosition;', `varying vec3 vViewPosition;\nflat varying vec3 vFacet;${glow ? '\nflat varying float vGlow;' : ''}`)
      .replace('vViewPosition = - mvPosition.xyz;', `vViewPosition = - mvPosition.xyz;\n\tvFacet = mvPosition.xyz;${glow ? '\n\tvGlow = uv.x;' : ''}`);
    s.fragmentShader = s.fragmentShader
      .replace('varying vec3 vViewPosition;', `varying vec3 vViewPosition;\nflat varying vec3 vFacet;${glow ? '\nflat varying float vGlow;' : ''}`)
      .replace('#include <lights_fragment_begin>', '#define vViewPosition ( - vFacet )\n#include <lights_fragment_begin>\n#undef vViewPosition');
    if (glow) s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vGlow * diffuseColor.rgb;');
  };
  m.customProgramCacheKey = () => `flexoid facet${m.userData.glows ? ' glow' : ''}`;
  return m;
}
