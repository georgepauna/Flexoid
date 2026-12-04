import { Vector3 } from 'three';
import { BONE_INDEX, Skin } from '../core/bones';
import { LoftOpts } from '../core/builder';
import { DEG, smoothstep, TAU } from '../core/math';
import { sheet } from '../core/prims';
import { TubeName } from '../core/rig';
import { Tube } from '../core/tube';
import { Ctx } from './types';

/**
 * How far each clothing layer sits from the skin (reference metres). Keeping
 * to these means any top goes over any bottom, any jacket over any shirt, and
 * so on, without parts needing to know about each other.
 */
export const LAYER = {
  /** underwear, tights, the hand part of gloves */
  under: 0.006,
  /** trousers, shorts */
  bottom: 0.011,
  /** boot shafts and glove cuffs (over trousers and sleeves? no: over skin, under loose sleeves) */
  boot: 0.015,
  /** shirts */
  top: 0.017,
  /** jackets, hoodies, robes */
  outer: 0.027,
  /** plate armour */
  armor: 0.034,
};

/** A raised, rounded band around a tube: cuffs, hems, belts, straps. */
export function band(c: Ctx, channel: string, tube: Tube | TubeName, t0: number, t1: number, base: number, height: number, extra: Partial<LoftOpts> = {}): void {
  c.loft(channel, tube, {
    from: Math.min(t0, t1),
    to: Math.max(t0, t1),
    steps: 5,
    offset: (k) => base + height * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))),
    ...extra,
  });
}

/** 1 near a given angle, falling smoothly to 0 `width` radians away. */
export function near(theta: number, centre: number, width: number): number {
  let d = Math.abs(((theta - centre) % TAU) + TAU) % TAU;
  if (d > Math.PI) d = TAU - d;
  return 1 - smoothstep(0, width, d);
}

/** Torso angles: the character's left is 0°, front 90°, right 180°, back 270°. */
export const FRONT = 90 * DEG;
export const BACK = 270 * DEG;

export interface SkirtOpts {
  /** Heights (reference metres above the floor) of the waist seam and hem. */
  top: number;
  hem: number;
  /** Gap from the body at the waist. */
  offset: number;
  /** How much wider the hem is than the hips (0.2 = 20%). */
  flare: number;
  pleats?: number;
  pleatDepth?: number;
  /** Open sweep, e.g. coat tails that leave the front open. */
  theta?: [number, number];
  /** Extra hem length by angle and a 0..1 column position (tattered edges, high-low hems). */
  hemFn?: (theta: number) => number;
  rows?: number;
  cols?: number;
  /** 0 = follows the legs fully, 1 = hangs from the hips only. */
  stiff?: number;
}

const _p = new Vector3();
const _n = new Vector3();
const _s = new Float32Array(BONE_INDEX.Cape4 + 1);

/**
 * A skirt hanging from the torso: skirts, dresses, robes, coat tails, tassets.
 * It is weighted to the hips and both legs so it swings with a stride.
 */
export function skirt(c: Ctx, channel: string, o: SkirtOpts): void {
  const torso = c.t.torso;
  const d = c.d;
  const rows = Math.round((o.rows ?? Math.max(6, (o.top - o.hem) * 28)) * c.detail);
  const cols = c.n(o.cols ?? 32);
  const th0 = o.theta ? o.theta[0] : 0;
  const th1 = o.theta ? o.theta[1] : TAU;
  const kneeY = d.hipY - d.legU;
  const stiff = o.stiff ?? 0;
  const widest = torso.m('hips');
  sheet(
    c.m(channel),
    rows,
    cols,
    (u, v, out) => {
      const theta = th0 + (th1 - th0) * u;
      const hem = o.hem - (o.hemFn ? o.hemFn(theta) : 0);
      const y = o.top + (hem - o.top) * v;
      // follow the torso down to the hips, then keep the hip outline and flare
      const t = Math.max(torso.tOf(y), widest);
      torso.surf(t, theta, _p, _n);
      const below = smoothstep(o.top, hem, y);
      const drop = Math.max(0, torso.sOf(widest) - y);
      const grow = 1 + o.flare * below + drop * 0.12;
      let gap = o.offset;
      if (o.pleats) gap += (o.pleatDepth ?? 0.012) * below * (0.5 + 0.5 * Math.cos(theta * o.pleats));
      out.set(_p.x * grow + _n.x * gap, y, _p.z * grow + _n.z * gap);
    },
    (p) => {
      // hips at the waist; further down each side follows its own leg
      const leg = smoothstep(d.hipY + 0.03, d.hipY - 0.16, p.y) * (0.92 - 0.6 * stiff);
      const left = smoothstep(-0.05, 0.05, p.x);
      const shin = smoothstep(kneeY + 0.04, kneeY - 0.2, p.y) * 0.75;
      _s.fill(0);
      _s[BONE_INDEX.Hips] = 1 - leg;
      _s[BONE_INDEX.LeftUpperLeg] = leg * left * (1 - shin);
      _s[BONE_INDEX.RightUpperLeg] = leg * (1 - left) * (1 - shin);
      _s[BONE_INDEX.LeftLowerLeg] = leg * left * shin;
      _s[BONE_INDEX.RightLowerLeg] = leg * (1 - left) * shin;
      return _s as Skin;
    },
    (p) => _n.set(p.x, 0, p.z),
    !o.theta,
  );
}
