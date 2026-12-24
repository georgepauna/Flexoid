import { ACESFilmicToneMapping, Material, Matrix3, Mesh, MeshStandardMaterial, Object3D, Vector3 } from 'three';

export interface PaintHoldOptions {
  /** How far the paint holds against light stronger than `level`, 0..1: 0 is lit as any material, 1 gets no brighter than at `level`. Default 0.6. */
  hold?: number;
  /** The same against light weaker than `level`: the side away from the sun, and night. 0 leaves the dark as dark as the light makes it. Default 0.5. */
  shade?: number;
  /**
   * The light the paint is pulled towards: 1 is the light in which a white surface sends back its own colour.
   * Default 2, the light over the page's turntable on the side that faces its lamp, which is what the paint was made for.
   */
  level?: number;
  /** What is left of the shine of what is matte, 0..1. Metal, glass and whatever is polished keep theirs. Default 0.3. */
  shine?: number;
  /** Undo what the renderer's tone mapping does to the colours, where that can be undone (ACES Filmic). 'aces' when the renderer does not say so itself. Default true. */
  tone?: boolean | 'aces';
  /** The exposure that tone mapping is done at. Default: the renderer's `toneMappingExposure`. */
  exposure?: number;
}

type V3 = [number, number, number];
// three's ACESFilmicToneMapping: into its working space and out of it, in rows, and its curve `(v (v + a) - b) / (v (c v + d) + e)`
const ACES_IN: V3[] = [[0.59719, 0.35458, 0.04823], [0.076, 0.90834, 0.01566], [0.0284, 0.13383, 0.83777]];
const ACES_OUT: V3[] = [[1.60475, -0.53108, -0.07367], [-0.10208, 1.10813, -0.00605], [-0.00327, -0.07276, 1.07602]];
const FIT = { a: 0.0245786, b: 0.000090537, c: 0.983729, d: 0.432951, e: 0.238081 };
const rows = (m: V3[]): Matrix3 => new Matrix3().set(...m[0], ...m[1], ...m[2]);
const IN_BACK = rows(ACES_IN).invert();
const OUT_BACK = rows(ACES_OUT).invert();
const _v = new Vector3();

/**
 * What three's ACES Filmic tone mapping has to be given, at exposure 1, for `[r, g, b]` (each 0..1, linear) to come
 * out of it. For a pure colour, one with nothing of the other two in it, that is a little less than nothing of them:
 * it is what the mapping needs, and a float target keeps it.
 */
export function unAces(rgb: V3): V3 {
  const back = (y: number): number => {
    const A = 1 - FIT.c * y;
    const B = FIT.a - FIT.d * y;
    return (-B + Math.sqrt(B * B + 4 * A * (FIT.b + FIT.e * y))) / (2 * A);
  };
  _v.set(...rgb).applyMatrix3(OUT_BACK).clampScalar(0, 0.999);
  _v.set(back(_v.x), back(_v.y), back(_v.z)).applyMatrix3(IN_BACK).multiplyScalar(0.6);
  return [_v.x, _v.y, _v.z];
}

const f = (x: number): string => (Number.isInteger(x) ? x.toFixed(1) : String(x));
// a Matrix3's elements are in columns, as a GLSL mat3 takes them
const mat3 = (m: Matrix3): string => `mat3(${m.elements.map(f).join(', ')})`;

const PARS = /* glsl */ `
uniform float uPaintHold;
uniform float uPaintShade;
uniform float uPaintLevel;
uniform float uPaintShine;
uniform float uPaintTone;
uniform float uPaintExposure;
// three's NeutralToneMapping, which a program has only if it is itself tone mapped that way
vec3 paintNeutral(vec3 color) {
  float x = min(color.r, min(color.g, color.b));
  color -= x < 0.08 ? x - 6.25 * x * x : 0.04;
  float peak = max(color.r, max(color.g, color.b));
  if (peak < 0.76) return color;
  float newPeak = 1.0 - 0.0576 / (peak - 0.52);
  color *= newPeak / peak;
  return mix(color, vec3(newPeak), 1.0 - 1.0 / (0.15 * (peak - newPeak) + 1.0));
}
// what ACESFilmicToneMapping has to be given, at exposure 1, for this to come out of it
vec3 paintUnAces(vec3 c) {
  c = clamp(${mat3(OUT_BACK)} * c, 0.0, 0.999);
  vec3 A = 1.0 - ${f(FIT.c)} * c;
  vec3 B = ${f(FIT.a)} - ${f(FIT.d)} * c;
  c = (-B + sqrt(B * B + 4.0 * A * (${f(FIT.b)} + ${f(FIT.e)} * c))) / (2.0 * A);
  return ${mat3(IN_BACK)} * c * 0.6;
}
`;

const LIT = '#include <lights_fragment_end>';
const HOLD = /* glsl */ `
{
  // the light on the paint, against the level it is pulled towards
  float paint = dot(diffuseColor.rgb * (1.0 - metalnessFactor), vec3(0.2126, 0.7152, 0.0722));
  float lit = dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3(0.2126, 0.7152, 0.0722)) / (max(paint, 1e-4) * uPaintLevel);
  float k = pow(max(lit, 1e-3), -(lit > 1.0 ? uPaintHold : uPaintShade));
  reflectedLight.directDiffuse *= k;
  reflectedLight.indirectDiffuse *= k;
  float keep = mix(uPaintShine, 1.0, max(smoothstep(0.0, 0.4, metalnessFactor), smoothstep(0.35, 0.15, roughnessFactor)));
  reflectedLight.directSpecular *= keep;
  reflectedLight.indirectSpecular *= keep;
}
`;
const OUT = '#include <opaque_fragment>';
const TONE = /* glsl */ `
if (uPaintTone > 0.5) gl_FragColor.rgb = paintUnAces(paintNeutral(gl_FragColor.rgb * uPaintExposure)) / uPaintExposure;
`;

/**
 * The fragment shader of a standard material with the paint held in it. One that is not laid out as three's is
 * (the place where the lights have been added up is not found) comes back as it was.
 */
export function heldShader(fragment: string): string {
  if (!fragment.includes(LIT) || fragment.includes('uPaintHold')) return fragment;
  return PARS + fragment.replace(LIT, LIT + HOLD).replace(OUT, OUT + TONE);
}

type Hooks = Pick<Material, 'onBeforeCompile' | 'customProgramCacheKey' | 'onBeforeRender'>;
type Renders = { toneMapping: number; toneMappingExposure: number };
// a material is held by one PaintHold at a time
const holder = new WeakMap<Material, PaintHold>();

/**
 * Holds a figure's painted colours in a game that lights it hard: under a strong sun the lit side washes out, every
 * matte surface gets a pale sheen, and a filmic tone mapping greys what is left.
 *
 *   const paint = new PaintHold().add(flexoid.object);   // or a loaded GLB's scene, or a whole crowd's group
 *   paint.level = 0.3;                                   // at dusk: the light that now counts as full
 *
 * It changes how the standard materials under what is added are shaded, and nothing about them that is exported or
 * cloned. What is not added is not touched: by itself, no character is drawn any differently.
 */
export class PaintHold {
  hold: number;
  shade: number;
  level: number;
  shine: number;
  tone: boolean | 'aces';
  exposure?: number;
  private uniforms = { uPaintHold: { value: 0 }, uPaintShade: { value: 0 }, uPaintLevel: { value: 1 }, uPaintShine: { value: 1 }, uPaintTone: { value: 0 }, uPaintExposure: { value: 1 } };
  private held = new Map<Material, Hooks>();
  // a rebuilt character throws its materials away: they are let go of with it
  private gone = (e: { target: Material }) => void this.remove(e.target);

  constructor(o: PaintHoldOptions = {}) {
    this.hold = o.hold ?? 0.6;
    this.shade = o.shade ?? 0.5;
    this.level = o.level ?? 2;
    this.shine = o.shine ?? 0.3;
    this.tone = o.tone ?? true;
    this.exposure = o.exposure;
  }

  /** The materials held now. */
  get materials(): Material[] {
    return [...this.held.keys()];
  }

  /**
   * Hold every standard material under an object, or one material. What is held already stays as it is, and a
   * material that is disposed of is let go: after a character has been rebuilt, add it again for its new ones.
   */
  add(what: Object3D | Material): this {
    this.each(what, (m) => {
      if (!(m as MeshStandardMaterial).isMeshStandardMaterial || this.held.has(m)) return;
      holder.get(m)?.remove(m);
      holder.set(m, this);
      m.addEventListener('dispose', this.gone);
      const was: Hooks = { onBeforeCompile: m.onBeforeCompile, customProgramCacheKey: m.customProgramCacheKey, onBeforeRender: m.onBeforeRender };
      this.held.set(m, was);
      m.onBeforeCompile = (shader, renderer) => {
        was.onBeforeCompile.call(m, shader, renderer);
        const held = heldShader(shader.fragmentShader);
        if (held === shader.fragmentShader) return;
        shader.fragmentShader = held;
        Object.assign(shader.uniforms, this.uniforms);
      };
      m.customProgramCacheKey = () => was.customProgramCacheKey.call(m) + '|paint';
      m.onBeforeRender = (renderer, ...rest) => {
        was.onBeforeRender.call(m, renderer, ...rest);
        this.update(renderer);
      };
      m.needsUpdate = true;
    });
    return this;
  }

  /** Let go of what is under an object, of one material, or of everything: it is shaded as before. */
  remove(what?: Object3D | Material): this {
    const drop = (m: Material) => {
      const was = this.held.get(m);
      if (!was) return;
      Object.assign(m, was);
      m.removeEventListener('dispose', this.gone);
      m.needsUpdate = true;
      this.held.delete(m);
      holder.delete(m);
    };
    if (what) this.each(what, drop);
    else [...this.held.keys()].forEach(drop);
    return this;
  }

  /** The light a held surface is shown in, for the light that falls on it: both as levels, 1 being the light in which white sends back its own colour. */
  shown(light: number): number {
    const level = Math.max(1e-4, this.level);
    const lit = Math.max(1e-3, light / level);
    return level * lit ** (1 - (lit > 1 ? this.hold : this.shade));
  }

  /** Bring the shaders up to date with the fields and with a renderer's tone mapping. A held material does this by itself as it is drawn. */
  update(renderer?: Renders): void {
    const u = this.uniforms;
    u.uPaintHold.value = this.hold;
    u.uPaintShade.value = this.shade;
    u.uPaintLevel.value = Math.max(1e-4, this.level);
    u.uPaintShine.value = this.shine;
    u.uPaintTone.value = this.tone === 'aces' || (this.tone && renderer?.toneMapping === ACESFilmicToneMapping) ? 1 : 0;
    u.uPaintExposure.value = Math.max(1e-4, this.exposure ?? renderer?.toneMappingExposure ?? 1);
  }

  private each(what: Object3D | Material, fn: (m: Material) => void): void {
    if ((what as Material).isMaterial) return fn(what as Material);
    (what as Object3D).traverse((o) => {
      const m = (o as Mesh).material;
      if (m) for (const one of Array.isArray(m) ? m : [m]) fn(one);
    });
  }
}
