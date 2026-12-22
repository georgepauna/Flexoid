import { MeshStandardMaterial, ShaderChunk } from 'three';

/**
 * How paint takes the light, where the style is a drawn one of its own: a cartoon's flat colour has light and shadow with
 * one hard edge between them, a storybook's paint two soft steps with a warm edge. The materials stay three's standard
 * ones, with a few lines put into their shader as they are compiled (as in `flesh.ts`): a file has the plain material.
 */
const LIGHTS = '#include <lights_physical_pars_fragment>', MAPS = '#include <lights_fragment_maps>', END = '#include <lights_fragment_end>';
const STEP = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution );';
/** From the light on a surface (`x`, the cosine to the lamp) to how much of it is painted, by colour. */
const RAMP = {
  flat: 'vec3 celRamp(float x) { float w = max(0.012, 0.7 * fwidth(x)); return vec3(0.92 * smoothstep(0.24 - w, 0.24 + w, x)); }',
  painted: `vec3 celRamp(float x) {
  float a = smoothstep(-0.12, 0.3, x), b = smoothstep(0.42, 0.82, x), lit = 0.62 * a + 0.4 * b;
  // where the light ends the colour is warmer and fuller, not greyer
  float turn = a * (1.0 - a) * 4.0;
  return vec3(lit + 0.1 * turn, lit + 0.02 * turn, lit - 0.03 * turn);
}`,
};
/** What shines keeps its shine: in a cartoon as a patch with an edge. */
const SHINE = { flat: 'spec = 0.5 * smoothstep(0.25, 0.32, spec);', painted: 'spec = min(spec, vec3(0.12) + 0.25 * material.diffuseColor);' };

export function celled<T extends MeshStandardMaterial>(m: T, how: keyof typeof RAMP): T {
  m.onBeforeCompile = (s) => {
    const DOT = /float dotNL = saturate\( dot\( geometryNormal, directLight\.direction \) \);\s*vec3 irradiance = dotNL \* directLight\.color;/;
    let pars = ShaderChunk.lights_physical_pars_fragment;
    if (!DOT.test(pars) || !s.fragmentShader.includes(LIGHTS)) return;
    pars = pars.replace(DOT, 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );\nvec3 irradiance = celRamp( dot( geometryNormal, directLight.direction ) ) * directLight.color;');
    s.fragmentShader = s.fragmentShader
      .replace(LIGHTS, RAMP[how] + '\n' + pars)
      // (the light from all round is told by one place a little over the figure, more than by where each face looks)
      .replace(MAPS, `${MAPS}\n#if defined( USE_ENVMAP )\n  iblIrradiance = mix(iblIrradiance, getIBLIrradiance(normalize((viewMatrix * vec4(0.0, 0.25, 0.0, 0.0)).xyz + vec3(0.0, 0.0, 1.0))), ${how === 'flat' ? '0.9' : '0.45'});\n#endif\n`)
      .replace(END, `${END}\n{\n  vec3 spec = reflectedLight.directSpecular;\n  ${SHINE[how]}\n  reflectedLight.directSpecular = spec;\n}\n`);
  };
  m.customProgramCacheKey = () => 'flexoid cel ' + how;
  return m;
}
