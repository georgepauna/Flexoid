import { Color, ColorRepresentation, Material, Mesh, MeshStandardMaterial, Object3D } from 'three';

export interface HologramOptions {
  /** The light it is made of. Default a pale blue-green. */
  color?: ColorRepresentation;
  /** How much of what is behind it shows through, 0..1. Default 0.45. */
  sheer?: number;
  /** What is left of its own colours, 0..1: 0 is one light in all its shades, 1 the character as painted. Default 0.15. */
  own?: number;
  /** How bright it is. It is lit by itself, and takes no light from the scene. Default 1. */
  glow?: number;
  /** How far apart its lines are, in metres of the world. Default 0.012. */
  lines?: number;
  /** How fast the lines climb, in metres a second. Default 0.03. */
  drift?: number;
  /** How restless it is, 0..1: a bad line flickers. 0 holds still. Default 0.25. */
  flicker?: number;
  /** The moment it is drawn at, in seconds, for a picture that has to come out the same twice or a game with a clock of its own. Left out, the page's clock. */
  time?: number;
}

const PARS = /* glsl */ `
uniform vec3 uHoloColor;
uniform float uHoloSheer;
uniform float uHoloOwn;
uniform float uHoloGlow;
uniform float uHoloLines;
uniform float uHoloDrift;
uniform float uHoloFlicker;
uniform float uHoloTime;
float holoHash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
// a threshold for each pixel of a 4 by 4 square, all sixteen of them different
float holoDoor(vec2 p) {
  vec2 a = floor(mod(p, 2.0)), b = floor(mod(p * 0.5, 2.0));
  return (4.0 * mod(2.0 * a.x + 3.0 * a.y, 4.0) + mod(2.0 * b.x + 3.0 * b.y, 4.0) + 0.5) / 16.0;
}
`;
const OUT = '#include <opaque_fragment>';
const DRAW = /* glsl */ `
{
  // how high over the ground this bit of it is: the lines belong to the room, and do not turn with the figure
  float high = dot(viewMatrix[1].xyz, -vViewPosition - viewMatrix[3].xyz);
  float at = (high - uHoloTime * uHoloDrift) / uHoloLines, wide = fwidth(at);
  // (too far off for lines there is an even veil, not a pattern that crawls)
  float line = mix(smoothstep(0.0, 0.25, abs(fract(at) - 0.5) - 0.08), 0.62, smoothstep(0.3, 0.7, wide));
  // the edge of a round thing is thick with light, the middle of it thin
  float edge = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.0);
  // one brighter band climbs through it every few seconds, and a bad line loses strength for a moment
  float band = fract(high * 0.35 - uHoloTime * 0.22);
  band = smoothstep(0.93, 0.985, band) * (1.0 - smoothstep(0.985, 1.0, band));
  float shake = 1.0 - uHoloFlicker * (0.35 * step(0.86, holoHash(floor(uHoloTime * 13.0))) + 0.12 * holoHash(floor(uHoloTime * 31.0) + 7.0));
  float there = clamp((1.0 - uHoloSheer) * (0.72 + 0.56 * line) + 0.55 * edge + 0.3 * band, 0.0, 1.0);
  #ifdef OPAQUE
  if (there < holoDoor(gl_FragCoord.xy)) discard;
  #endif
  float value = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  vec3 light = uHoloColor * (0.22 + 0.95 * sqrt(value)) + totalEmissiveRadiance * 0.35;
  light = mix(light, diffuseColor.rgb + totalEmissiveRadiance, uHoloOwn);
  gl_FragColor.rgb = (light * (0.7 + 0.45 * line) + uHoloColor * (0.8 * edge + 0.7 * band)) * uHoloGlow * shake;
}
`;

/** The fragment shader of a standard material drawn as a hologram. One that is not laid out as three's is comes back as it was. */
export function hologramShader(fragment: string): string {
  if (!fragment.includes(OUT) || fragment.includes('uHoloColor')) return fragment;
  return PARS + fragment.replace(OUT, OUT + DRAW);
}

type Hooks = Pick<Material, 'onBeforeCompile' | 'customProgramCacheKey' | 'onBeforeRender'>;
interface Kept { castShadow: boolean; noInk: unknown }

/**
 * Shows a figure as a picture made of light: one colour in all its shades, in lines that climb, thick at the edges, with
 * the room to be seen through it, no shadow, and no ink round it.
 *
 *   const holo = new Hologram().add(flexoid.object);   // or a thing, or a whole table of small people
 *   holo.flicker = 1;                                  // the line is bad
 *   holo.remove();                                     // and here they are in person
 *
 * Its near side hides its far side, so that it reads as a figure and not as a heap of glass: what shows between its
 * points of light is the room. It changes how the standard materials under what is added are shaded, and nothing about
 * them that is exported or cloned.
 */
export class Hologram {
  color: Color;
  sheer: number;
  own: number;
  glow: number;
  lines: number;
  drift: number;
  flicker: number;
  time?: number;
  private uniforms = { uHoloColor: { value: new Color() }, uHoloSheer: { value: 0 }, uHoloOwn: { value: 0 }, uHoloGlow: { value: 1 }, uHoloLines: { value: 1 }, uHoloDrift: { value: 0 }, uHoloFlicker: { value: 0 }, uHoloTime: { value: 0 } };
  private held = new Map<Material, Hooks>();
  private shown = new Map<Object3D, Kept>();
  // a rebuilt character throws its materials away: they are let go of with it
  private gone = (e: { target: Material }) => void this.drop(e.target);

  constructor(o: HologramOptions = {}) {
    this.color = new Color(o.color ?? '#7fe8ff');
    this.sheer = o.sheer ?? 0.45;
    this.own = o.own ?? 0.15;
    this.glow = o.glow ?? 1;
    this.lines = o.lines ?? 0.012;
    this.drift = o.drift ?? 0.03;
    this.flicker = o.flicker ?? 0.25;
    this.time = o.time;
  }

  /** The materials held now. */
  get materials(): Material[] {
    return [...this.held.keys()];
  }

  /**
   * Show everything under an object as a hologram. What is held already stays as it is: after a character has changed,
   * add it again for its new materials.
   */
  add(what: Object3D): this {
    // (what a change has thrown away since)
    for (const o of this.shown.keys()) if (![(o as Mesh).material].flat().some((m) => this.held.has(m))) this.shown.delete(o);
    what.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.material) return;
      const all = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).filter((m) => (m as MeshStandardMaterial).isMeshStandardMaterial);
      if (!all.length) return;
      if (!this.shown.has(o)) {
        this.shown.set(o, { castShadow: o.castShadow, noInk: o.userData.noInk });
        o.castShadow = false;
        o.userData.noInk = true;
      }
      for (const m of all) this.hold(m);
    });
    return this;
  }

  /** Let go of what is under an object, or of everything: it is drawn as before. */
  remove(what?: Object3D): this {
    const back = (o: Object3D) => {
      const was = this.shown.get(o);
      if (!was) return;
      o.castShadow = was.castShadow;
      if (was.noInk === undefined) delete o.userData.noInk;
      else o.userData.noInk = was.noInk;
      this.shown.delete(o);
      for (const m of [(o as Mesh).material].flat()) this.drop(m);
    };
    if (what) what.traverse(back);
    else {
      [...this.shown.keys()].forEach(back);
      [...this.held.keys()].forEach((m) => this.drop(m));
    }
    return this;
  }

  /** Bring the shaders up to date with the fields. A held material does this by itself as it is drawn. */
  update(): void {
    const u = this.uniforms;
    u.uHoloColor.value.copy(this.color);
    u.uHoloSheer.value = this.sheer;
    u.uHoloOwn.value = this.own;
    u.uHoloGlow.value = this.glow;
    u.uHoloLines.value = Math.max(1e-4, this.lines);
    u.uHoloDrift.value = this.drift;
    u.uHoloFlicker.value = this.flicker;
    // (kept small: a shader has not the digits for a page that has been open all day)
    u.uHoloTime.value = (this.time ?? performance.now() / 1000) % 3600;
  }

  private hold(m: Material): void {
    if (this.held.has(m)) return;
    m.addEventListener('dispose', this.gone);
    const was: Hooks = { onBeforeCompile: m.onBeforeCompile, customProgramCacheKey: m.customProgramCacheKey, onBeforeRender: m.onBeforeRender };
    this.held.set(m, was);
    m.onBeforeCompile = (shader, renderer) => {
      was.onBeforeCompile.call(m, shader, renderer);
      const drawn = hologramShader(shader.fragmentShader);
      if (drawn === shader.fragmentShader) return;
      shader.fragmentShader = drawn;
      Object.assign(shader.uniforms, this.uniforms);
    };
    m.customProgramCacheKey = () => was.customProgramCacheKey.call(m) + '|hologram';
    m.onBeforeRender = (...all) => {
      was.onBeforeRender.call(m, ...all);
      this.update();
    };
    m.needsUpdate = true;
  }

  private drop(m: Material): void {
    const was = this.held.get(m);
    if (!was) return;
    Object.assign(m, was);
    m.removeEventListener('dispose', this.gone);
    m.needsUpdate = true;
    this.held.delete(m);
  }
}
