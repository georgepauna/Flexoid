import { Vector3 } from 'three';
import { BONE_COUNT, BONE_INDEX, LAP_BEND, LAP_TURN, Skin } from '../core/bones';
import { LoftOpts } from '../core/builder';
import { clamp, DEG, hash, lerp, smoothstep, TAU, hyp } from '../core/math';
import { addGrid, loft, sweep } from '../core/builder';
import { ball, facing, sheet } from '../core/prims';
import { Dims, TubeName } from '../core/rig';
import { makeRing, Ring, Tube } from '../core/tube';
import { Cover, Ctx, PartDef, SlotId } from './types';
import { shoulderBlend } from '../body/shoulder';
import { across, CLOSE, COLS, down, foldAt, folds as foldsOf, FULL, stands } from './folds';
import { CAP, capped, crossings, laid, lay, runOn, under, weaveAt } from './floor';

/**
 * How far each clothing layer sits from the skin (reference metres). Keeping
 * to these means any top goes over any bottom, any jacket over any shirt, and
 * so on, without parts needing to know about each other.
 */
export const LAYER = {
  /** underwear, tights, the hand part of gloves */
  under: 0.004,
  /** trousers, shorts */
  bottom: 0.008,
  /** boot shafts and glove cuffs: over trousers, under shirt sleeves */
  boot: 0.0105,
  /** shirts */
  top: 0.0125,
  /** jackets, hoodies, robes */
  outer: 0.0165,
  /** plate armour */
  armor: 0.027,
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

/**
 * Distance from the skin of whatever top is worn, at the chest and collar.
 * Neckwear and anything else layered over "the top" should sit outside this.
 * Tops advertise their layer with the tags 'outer' and 'armor'.
 */
export function topLayer(c: Ctx): number {
  if (!c.wears('top')) return 0;
  if (c.has('top', 'armor')) return LAYER.armor + 0.008;
  // a quilted jacket stands off by its filling ('padded'), and what is worn over it lies on the tubes
  if (c.has('top', 'outer')) return LAYER.outer + (c.has('top', 'padded') ? 0.008 : 0);
  return LAYER.top;
}

/**
 * How a part lies over a bust (Bust.span): a skin-tight top goes into the hollow between the two forms and under
 * them, a vest or a dress cut close ('fitted') nearly so, a shirt half way, a jacket bridges most of it and plate
 * all of it. Whatever is worn over the top lies the way the top does.
 */
export function bustSpan(c: Ctx, slot: SlotId): number {
  const top = (tag: string) => c.has('top', tag);
  if (!c.wears('top') || (slot === 'neck' && top('lowneck'))) return slot === 'neck' ? 0 : 0.3;
  return top('armor') ? 1 : top('outer') ? 0.65 : top('skintight') ? 0.12 : top('fitted') ? 0.25 : 0.4;
}

/** Like topLayer, but down the centre front, where open jackets show the shirt. */
export function frontLayer(c: Ctx): number {
  return c.has('top', 'open') ? LAYER.top : topLayer(c);
}

/** A private copy of a tube's skin weights at t. */
export function skinAt(tube: Tube, t: number): Skin {
  return tube.skin(t, new Float32Array(BONE_COUNT));
}

// ---- tailoring -----------------------------------------------------------------

type Off = number | ((k: number, theta: number, t: number) => number);
const tubeOf = (c: Ctx, tube: Tube | TubeName): Tube => (typeof tube === 'string' ? c.t[tube] : tube);
const extent = (g: Ring, cs: number, sn: number) => g.c.x * cs + g.c.z * sn + hyp((cs >= 0 ? g.r[0] : g.r[1]) * cs, (sn >= 0 ? g.r[2] : g.r[3]) * sn);

/**
 * Wearing ease: a little extra gap that lets cloth hang between two torso
 * heights (by default hips to chest) instead of shrink-wrapping the waist,
 * while still showing the taper of the body underneath. Tops that
 * use the default carry the tag 'ease' so neckwear can lie on top of them.
 */
export function torsoEase(c: Ctx, amount = 0.28, t0 = c.t.torso.m('hips'), t1 = c.t.torso.m('chest'), max = 0.011): (theta: number, t: number) => number {
  const torso = c.t.torso;
  const a = makeRing();
  const b = makeRing();
  const g = makeRing();
  torso.ring(t0, a);
  torso.ring(t1, b);
  return (theta, t) => {
    if (t <= t0 || t >= t1) return 0;
    const cs = Math.cos(theta);
    const sn = Math.sin(theta);
    torso.ring(t, g);
    return Math.min(max, amount * Math.max(0, lerp(extent(a, cs, sn), extent(b, cs, sn), (t - t0) / (t1 - t0)) - extent(g, cs, sn)));
  };
}

/** The ease of whatever top is worn (zero for fitted tops), for things lying on it. */
export function topEase(c: Ctx): (theta: number, t: number) => number {
  return c.memo('topEase', () => (c.has('top', 'ease') ? torsoEase(c) : () => 0));
}

/** A few hard-edged folds across a tube around one spot (elbows, knees): add to a loft offset. */
export function creases(tube: Tube, at: number, side: number, depth = 0.004, spread = 0.05, pitch = 0.042): (theta: number, t: number) => number {
  const L = tube.length;
  return (theta, t) => {
    const ds = (t - at) * L;
    if (Math.abs(ds) > spread * 2.4) return 0;
    // folds wander and fade round the limb, so they never read as stacked rings
    const wander = 1.9 * Math.sin(theta * 2 + at * 37) + 0.9 * Math.sin(theta * 5 + 1.3);
    const fade = 0.55 + 0.45 * Math.sin(theta * 3 + ds * 60 + at * 11);
    // each fold swells slowly and breaks off sharply, like cloth stacked on itself
    const x = ds / pitch + wander / TAU;
    const saw = 2 * Math.pow(x - Math.floor(x), 1.7) - 0.75;
    return 0.75 * depth * Math.exp(-(ds * ds) / (spread * spread)) * saw * fade * (0.2 + 0.8 * near(theta, side, 1.9));
  };
}
/** Row density that is finer near one spot, for lofts that carry creases there. */
export const finer = (tube: Tube, at: number, base = 24, reach = 0.11) => (t: number) => (Math.abs(t - at) * tube.length < reach ? Math.max(base, 4.2 / (0.042 / tube.length)) : base);

/** A raised seam or placket running along a tube at one angle. */
export function ridge(c: Ctx, channel: string, tube: Tube | TubeName, from: number, to: number, theta: number, half: number, offset: Off, height = 0.002, rows: number | ((t: number) => number) = 26): void {
  const off = typeof offset === 'function' ? offset : () => offset as number;
  // straight to the kernel: a seam needs only three vertices across. It moves as the cloth it is sewn to, or its end
  // at a hip stands off the trouser leg where the thigh turns out
  const dense = typeof rows === 'function' ? (t: number) => rows(t) * c.detail : rows * c.detail;
  const tb = tubeOf(c, tube);
  loft(c.m(channel), tb, laid(c.floors, tb, { from, to, rows: dense, cols: 2, theta: [theta - half, theta + half], across: [theta - half * 0.82, theta + half * 0.82], offset: (k, th, t) => off(k, th, t) + (Math.abs(th - theta) < half * 0.9 ? height : -0.0025) }, c.held(tb)));
}

/** A patch sewn onto a garment: pockets, flaps, belt loops, elbow patches. */
export function patch(c: Ctx, channel: string, tube: Tube | TubeName, t0: number, t1: number, th0: number, th1: number, offset: Off, puff = 0.003, steps = 5): void {
  const off = typeof offset === 'function' ? offset : () => offset as number;
  c.loft(channel, tube, {
    from: t0,
    to: t1,
    theta: [th0, th1],
    // (its edge is where it comes up out of the cloth: rows and columns close to it, or the line of it wanders)
    ks: [0, 0.03, 0.1, ...Array.from({ length: Math.max(1, steps - 2) }, (_, i) => (i + 1) / Math.max(2, steps - 1)).filter((k) => k > 0.15 && k < 0.85), 0.9, 0.97, 1],
    cols: 6,
    across: [0.03, 0.97].map((f) => th0 + (th1 - th0) * f),
    offset: (k, th, t) => off(k, th, t) - 0.0025 + (puff + 0.0025) * Math.pow(Math.max(0, Math.sin(Math.PI * k) * Math.sin((Math.PI * (th - th0)) / (th1 - th0))), 0.3),
  });
}

/**
 * A welt, piping or stitched edge drawn along a path of (t, theta) on a tube. `facets` are the columns of the loft it
 * lies on (Ctx.facets), where that has a hollow to cross: the line then runs over the loft's flat faces instead of
 * the rounder surface they stand for, which lies under them there.
 */
export function piping(c: Ctx, channel: string, tube: Tube | TubeName, path: (f: number) => [number, number], offset: number | ((theta: number, t: number) => number), radius: number | ((f: number) => number) = 0.003, n = 8, cols = 5, facets: Ctx['facets'] = null): void {
  const tb = tubeOf(c, tube);
  const pts: Vector3[] = [];
  const skins: Skin[] = [];
  const off = typeof offset === 'function' ? offset : () => offset as number;
  // it moves as the cloth it is sewn to does, by the shoulder and the hip as well
  const held = c.held(tb);
  const at = (t: number, th: number, out: Vector3): Vector3 => {
    tb.surf(t, th, out, _n);
    return out.addScaledVector(_n, off(th, t));
  };
  const fs = crossings(c.floors, tb, path, off, n), last = fs.length - 1;
  for (const f of fs) {
    const [t, th] = path(f);
    if (facets && !c.floors.length) {
      const j = Math.floor((th - facets.from) / facets.step);
      at(t, facets.from + j * facets.step, _p).lerp(at(t, facets.from + (j + 1) * facets.step, _q), (th - facets.from) / facets.step - j);
    } else at(t, th, _p);
    pts.push(_p.clone());
    const s = skinAt(tb, t);
    held?.(s, 0, th, t, _p);
    lay(c.floors, tb, th, t, off(th, t), pts[pts.length - 1], s);
    skins.push(s);
  }
  sweep(c.m(channel), pts, typeof radius === 'number' ? radius : (f) => radius(fs[Math.round(f * last)]), (_q, f) => skins[Math.round(f * last)], { caps: true, cols });
}

// ---- shoulders -----------------------------------------------------------------

/**
 * How far the body's skin is lifted off the torso tube where the chest and the
 * back run out onto the arm (the same blend the body itself uses).
 */
export function shoulderLift(c: Ctx): (theta: number, t: number, outP?: Vector3, info?: { past: number }) => number {
  const torso = c.t.torso;
  const blend = shoulderBlend(c);
  const p = new Vector3();
  const n = new Vector3();
  return (theta, t, outP, info) => {
    torso.surf(t, theta, p, n);
    const lift = blend(p, n, info);
    if (outP) outP.copy(p).addScaledVector(n, lift);
    return lift;
  };
}

/** A point of cloth on the trunk with the shoulder's arc in it (`shoulderLift`): `off` over the skin as it runs out onto the arm. */
export function shoulderPoint(c: Ctx): (theta: number, t: number, off: number, out: Vector3) => Vector3 {
  const lift = shoulderLift(c), facing = shoulderFacing(c), torso = c.t.torso, d = c.d, e = 0.004, n = new Vector3(), a = new Vector3(), b = new Vector3(), v = new Vector3(), w = new Vector3();
  return (th, t, off, out) => {
    torso.surf(t, th, out, n);
    if (Math.abs(out.x) < d.shX - 0.11 || Math.abs(out.y - d.shoulderY) > 0.14) return out.addScaledVector(n, off);
    lift(th, t, out);
    if (facing(th, t, n)) return out.addScaledVector(n, off);
    lift(th + e, t, a), lift(th - e, t, b), lift(th, t + e, v), lift(th, t - e, w);
    return out.addScaledVector(v.sub(w).cross(a.sub(b)).normalize(), off);
  };
}

/** The body's skin by the left shoulder as the arc from the chest and the back onto the arm has it, on a grid of angles and heights of the trunk. */
export interface ShoulderGrid { W: number; H: number; th: Float64Array; t: Float64Array; pos: Vector3[]; nor: Vector3[]; past: Float64Array }
export function shoulderGrid(c: Ctx): ShoulderGrid {
  return c.memo('shoulder', () => {
    const d = c.d, torso = c.t.torso, W = 44, H = 36, n = (W + 1) * (H + 1);
    const lift = shoulderLift(c), info = { past: 0 }, a = new Vector3(), b = new Vector3();
    const t0 = torso.tOf(d.shoulderY - 0.125), t1 = torso.tOf(d.shoulderY + 0.085);
    const g: ShoulderGrid = { W, H, th: new Float64Array(n), t: new Float64Array(n), pos: [], nor: [], past: new Float64Array(n) };
    for (let v = 0; v < n; v++) {
      const p = new Vector3();
      lift((g.th[v] = -1.08 + (2.16 * (v % (W + 1))) / W), (g.t[v] = t0 + ((t1 - t0) * Math.floor(v / (W + 1))) / H), p, info);
      g.pos.push(p);
      g.past[v] = info.past;
    }
    for (let v = 0; v < n; v++) {
      const i = Math.floor(v / (W + 1)), j = v % (W + 1);
      a.copy(g.pos[j < W ? v + 1 : v]).sub(g.pos[j ? v - 1 : v]);
      b.copy(g.pos[i < H ? v + W + 1 : v]).sub(g.pos[i ? v - W - 1 : v]);
      g.nor.push(b.cross(a).normalize().clone());
    }
    return g;
  });
}

/** Which way the shoulder's cloth faces at a place on the trunk, either side, out of the grid (null past its edges, where it has to be worked out). */
export function shoulderFacing(c: Ctx): (theta: number, t: number, out: Vector3) => Vector3 | null {
  const g = shoulderGrid(c), n = g.th.length - 1, t0 = g.t[0], t1 = g.t[n], a0 = g.th[0], a1 = g.th[n];
  return (theta, t, out) => {
    const right = Math.cos(theta) < 0, a = right ? Math.PI - theta : theta, th = a - TAU * Math.round(a / TAU);
    const u = ((th - a0) / (a1 - a0)) * g.W, v = ((t - t0) / (t1 - t0)) * g.H;
    if (u < 0 || v < 0 || u > g.W || v > g.H) return null;
    const j = Math.min(g.W - 1, Math.floor(u)), i = Math.min(g.H - 1, Math.floor(v)), fu = u - j, fv = v - i, o = i * (g.W + 1) + j;
    out.set(0, 0, 0).addScaledVector(g.nor[o], (1 - fu) * (1 - fv)).addScaledVector(g.nor[o + 1], fu * (1 - fv));
    out.addScaledVector(g.nor[o + g.W + 1], (1 - fu) * fv).addScaledVector(g.nor[o + g.W + 2], fu * fv).normalize();
    if (right) out.x = -out.x;
    return out;
  };
}

/** Where the seam of an armhole runs round the left arm, by the angle round it (x): over the top further in, so that it hangs straight when the arm does. */
export const seamAt = (d: Dims, th: number): number => d.shX + 0.002 - 0.03 * Math.max(0, Math.sin(th)) - 0.008 * Math.cos(th) ** 2;

/**
 * How far from the middle of the left arm a garment's shoulder cloth is, `x` out along it and at an angle round it (0
 * where there is none): the one surface that the cap over the shoulder and the sleeve are both cut from, so that they
 * meet in the seam and nowhere go through each other. `gap`: the cloth's, by the place on the trunk and how far out.
 */
export function shoulderCloth(c: Ctx, gap: (theta: number, t: number, ax: number) => number): (x: number, theta: number) => number {
  const g = shoulderGrid(c), d = c.d, X0 = d.shX - 0.06, DX = 0.004, NX = 40, NA = 72, map = new Float64Array(NX * NA);
  const pts = g.pos.map((p, v) => {
    const x = Math.abs(p.x), k = gap(g.th[v], g.t[v], x), nr = g.nor[v];
    const y = p.y + nr.y * k - d.shoulderY, z = p.z + nr.z * k;
    return [(x + nr.x * k - X0) / DX, (Math.atan2(y, z) / TAU) * NA, hyp(y, z)];
  });
  const tri = (a: number, b: number, e: number) => {
    if (g.past[a] > 0.002 || g.past[b] > 0.002 || g.past[e] > 0.002) return;
    const [ax, aa, aq] = pts[a];
    let [bx, ba, bq] = pts[b], [ex, ea, eq] = pts[e];
    ba -= NA * Math.round((ba - aa) / NA);
    ea -= NA * Math.round((ea - aa) / NA);
    const det = (bx - ax) * (ea - aa) - (ex - ax) * (ba - aa);
    if (Math.abs(det) < 1e-9 || Math.max(aa, ba, ea) - Math.min(aa, ba, ea) > NA / 4) return;
    for (let i = Math.max(0, Math.ceil(Math.min(ax, bx, ex))); i <= Math.min(NX - 1, Math.max(ax, bx, ex)); i++)
      for (let k = Math.ceil(Math.min(aa, ba, ea)); k <= Math.max(aa, ba, ea); k++) {
        const u = ((i - ax) * (ea - aa) - (ex - ax) * (k - aa)) / det, v = ((bx - ax) * (k - aa) - (i - ax) * (ba - aa)) / det;
        if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
        const o = i * NA + (((k % NA) + NA) % NA), q = aq + u * (bq - aq) + v * (eq - aq);
        if (q > map[o]) map[o] = q;
      }
  };
  for (let i = 0; i < g.H; i++) for (let j = 0; j < g.W; j++) {
    const v = i * (g.W + 1) + j, w = v + g.W + 1;
    tri(v, v + 1, w);
    tri(v + 1, w + 1, w);
  }
  return (x, theta) => {
    const u = clamp((x - X0) / DX, 0, NX - 1.001), v = ((((theta / TAU) * NA) % NA) + NA) % NA, i = Math.floor(u), k = Math.floor(v), fu = u - i, fv = v - k;
    let sum = 0, all = 0;
    // (of the four points round it, those that have cloth)
    for (const [a, b, w] of [[i, k, (1 - fu) * (1 - fv)], [i + 1, k, fu * (1 - fv)], [i, k + 1, (1 - fu) * fv], [i + 1, k + 1, fu * fv]]) {
      const q = map[a * NA + (b % NA)];
      if (q > 0) (sum += w * q), (all += w);
    }
    return all > 0.05 ? sum / all : 0;
  };
}

/**
 * A sleeve, from the seam of the armhole to `to` on the arm, `off` its gap. Draw the cloth of the shoulder first
 * (`shoulderCaps`): the root of the sleeve is cut from the same surface, and moves as that does. `rows` as in a loft.
 */
export function sleeveTube(c: Ctx, channel: string, tube: Tube, to: number, off: (theta: number, t: number) => number, o: { rows?: number | ((t: number) => number); lip?: number; cols?: number } = {}): void {
  const d = c.d, rows = o.rows ?? 24, a = tube.tOf(d.shX - 0.01), cloth = c.shoulderCloth, ss = c.shoulders, torso = c.t.torso;
  // close rows as far as it is the shoulder's
  const b = Math.min(tube.tOf(d.shX + 0.07), a + (to - a) * 0.6), n = Math.max(3, Math.round(10 * c.detail));
  const ts = [...Array.from({ length: n }, (_, i) => a + ((b - a) * i) / n), ...tube.stations(b, to, (t) => (typeof rows === 'function' ? rows(t) : rows) * c.detail)];
  const w = new Float32Array(BONE_COUNT) as Skin;
  c.loft(channel, tube, {
    from: (th) => tube.tOf(seamAt(d, th)),
    to,
    ks: ts.map((t) => (t - a) / (to - a)),
    offset: (_k, th, t) => off(th, t),
    lipEnd: o.lip ?? 0.006,
    cols: o.cols ?? 20,
    warp: (p) => {
      const x = Math.abs(p.x);
      if (!cloth || x > d.shX + 0.095) return;
      const dy = p.y - d.shoulderY, q = hyp(dy, p.z), r = cloth(x, Math.atan2(dy, p.z));
      if (r <= q || q < 1e-5) return;
      p.y = d.shoulderY + (dy * r) / q;
      p.z *= r / q;
    },
    skin: (s, _k, _th, _t, p) => {
      const x = Math.abs(p.x), k = smoothstep(0, 0.045, x - seamAt(d, Math.atan2(p.y - d.shoulderY, p.z)));
      ss.arm(s, p);
      if (k >= 1) return;
      ss.torso(torso.skin(torso.tOf(p.y), w), p);
      for (let i = 0; i < BONE_COUNT; i++) s[i] = s[i] * k + w[i] * (1 - k);
    },
  });
}

/** The seam of the armhole, drawn in `channel` where the shoulder's cloth (`shoulderCaps`) and the sleeve meet. `off` is the sleeve's gap. */
export function armholeSeam(c: Ctx, channel: string, off: (theta: number, t: number) => number, width = 0.0018, only?: 'L' | 'R'): void {
  const d = c.d, N = 36, n = new Vector3(), p = new Vector3(), ss = c.shoulders, torso = c.t.torso;
  const far = Array.from({ length: N }, (_, k) => {
    const th = (k / N) * TAU, t = c.t.armL.tOf(seamAt(d, th));
    c.t.armL.surf(t, th, p, n);
    p.addScaledVector(n, off(th, t));
    return Math.max(hyp(p.y - d.shoulderY, p.z), c.shoulderCloth?.(seamAt(d, th), th) ?? 0) + 0.0006;
  });
  c.sides((side, sgn) => {
    if (only && side !== only) return;
    const path = far.map((r, k) => new Vector3(sgn * seamAt(d, (k / N) * TAU), d.shoulderY + r * Math.sin((k / N) * TAU), r * Math.cos((k / N) * TAU)));
    const skins = path.map((v) => { const s = torso.skin(torso.tOf(v.y), new Float32Array(BONE_COUNT) as Skin); ss.torso(s, v); return s; });
    sweep(c.m(channel), path, width, (_v, f) => skins[Math.round(f * N) % N], { closed: true, cols: 4 });
  });
}

const _a = new Vector3();
const _b = new Vector3();
const _c = new Vector3();
const _d = new Vector3();
const _e = new Vector3();

/**
 * The cloth over the point of each shoulder: it carries a garment's body round
 * onto its sleeve the way the skin runs from the chest onto the arm, so nothing
 * shows through when an arm is raised. `offset` is the sleeve's gap at the
 * shoulder, or a function of how far out along the arm the cloth is (a sleeve
 * that tightens down the arm must not let its cap show through); `top` keeps
 * it below a neckline. It ends just under the armhole's seam, where `sleeveTube` starts; `whole` runs it on under a
 * sleeve of another kind; `only` one side. Without a body in the channel it is cut from the body there is, and only the sleeve has the channel's colour.
 */
export function shoulderCaps(c: Ctx, channel: string, offset: number | ((ax: number) => number), top?: (theta: number) => number, whole = false, only?: 'L' | 'R'): void {
  const d = c.d;
  const torso = c.t.torso;
  const L = torso.length;
  const lift = shoulderLift(c);
  const t0 = torso.tOf(d.shoulderY - 0.125);
  const t1 = torso.tOf(d.shoulderY + 0.085);
  const e = 0.004;
  const info = { past: 0 }, facing = shoulderFacing(c);
  const gap = typeof offset === 'function' ? offset : () => offset;
  if (!c.bodies.has(channel)) channel = [...c.bodies.keys()].pop() ?? channel;
  const body = c.bodies.get(channel);
  const cloth = (th: number, t: number, ax: number) => Math.max(0.0025, lerp((body ? body.off(th, t) : gap(ax)) + 0.0004, gap(ax), smoothstep(d.shX - 0.04, d.shX + 0.03, ax)));
  c.shoulderCloth = shoulderCloth(c, cloth);
  // The garment's own body gives way to it, on the part of the chest and the back that an arm does not move: its wide
  // faces would bend otherwise than these do, and come through them.
  if (body) {
    const { sink, from, to } = body;
    for (let v = from; v < to; v++) {
      _a.fromArray(sink.pos, v * 3);
      const k = capped(d, _a);
      if (k > 0 && !(only && (only === 'L') !== _a.x > 0)) for (let i = 0; i < 3; i++) sink.pos[v * 3 + i] -= 0.007 * k * sink.nor[v * 3 + i];
    }
    body.to = from;
  }
  const from = body && c.floors.find((f) => f.sink === body.sink && f.grid.base - body.from < 3 * f.grid.vc && f.grid.base >= body.from);
  for (const side of only ? [only === 'L' ? 0 : Math.PI] : [0, Math.PI]) {
    const cap = c.loft(channel, 'torso', {
      from: t0,
      to: top ? (th) => Math.max(t0 + 0.01, Math.min(t1, top(th) - 0.012 / L)) : t1,
      theta: [side - CAP.sweep, side + CAP.sweep],
      steps: 30,
      cols: CAP.cols,
      warp: (p, _k, th, t) => {
        // the lifted skin, pushed out along its own normal
        const h = lift(th, t, _a, info);
        const past = info.past;
        if (!facing(th, t, _d)) {
          lift(th + e, t, _b), lift(th - e, t, _c), lift(th, t + e, _d), lift(th, t - e, _e);
          _d.sub(_e).cross(_b.sub(_c)).normalize();
        }
        // It leaves the garment's own body at the body's gap, along the same surface, so that no edge shows, and comes
        // to the sleeve's where it lands on the arm.
        p.copy(_a).addScaledVector(_d, cloth(th, t, Math.abs(_a.x)) - (body ? 0 : 0.003 * (1 - smoothstep(0, 0.003, h))));
        // past the seam it goes under the sleeve
        if (!whole && past <= 0) {
          const dy = p.y - d.shoulderY, q = hyp(dy, p.z), under = q > 1e-5 && q < 0.13 ? 0.008 * smoothstep(0.004, 0.012, Math.abs(p.x) - seamAt(d, Math.atan2(dy, p.z))) : 0;
          p.y -= (dy / (q || 1)) * under;
          p.z -= (p.z / (q || 1)) * under;
        }
        if (past > 0) {
          // past where it lands on the arm the cap goes under the sleeve for good, as the skin does under the arm's
          const dy = p.y - d.shoulderY;
          const q = hyp(dy, p.z);
          const dive = Math.min(0.012 * smoothstep(0, 0.015, past), q * 0.5);
          if (q > 1e-5) {
            p.y -= (dy / q) * dive;
            p.z -= (p.z / q) * dive;
          }
        }
      },
    });
    if (from && cap) runOn(from, c.m(channel), cap);
  }
}

// ---- drawn lines ---------------------------------------------------------------

/** The channel that carries a garment's drawn seams and fold lines. */
export const INK = { label: 'Seams & folds', color: '#1b1613', kind: 'felt' } as const;
/** Lines drawn on a garment, whatever their colour is: seams, pleats, stitches, and not the slits or holes that have the ink's black. */
export const drawnLine = (channel: string, label: string): boolean => channel === 'ink' && /^(Seams|Stitch|Pleats|Crimps)/.test(label);
/** The channel of a part whose cloth its inked lines run in: the first that is no ink. */
export const clothUnder = (def: PartDef): string | null => Object.keys(def.channels).find((k) => def.channels[k].color !== INK.color) ?? null;

export type Stroke = [t0: number, t1: number, theta0: number, theta1: number];
export interface StrokeOpts {
  /** Widest half-width of the line (metres). */
  width?: number;
  /** false = an even line (a seam); true = a pen stroke that starts full and tapers out. */
  taper?: boolean;
  /** Sideways bow of the line, in metres along the tube. */
  bow?: number;
  n?: number;
  /** The columns of the loft the lines lie on, for lines that cross a hollow in it (see piping). */
  facets?: Ctx['facets'];
}

/**
 * Lines drawn on a garment the way a comic artist inks them: seams as even
 * lines, folds as short strokes that start heavy and taper away. They are thin
 * cords lying in the cloth, so they export with the model and move with it.
 * Each stroke runs from (t0, theta0) to (t1, theta1) on the tube.
 */
export function strokes(c: Ctx, channel: string, tube: Tube | TubeName, offset: number | ((theta: number, t: number) => number), list: Stroke[], o: StrokeOpts = {}): void {
  const tb = tubeOf(c, tube);
  const w = o.width ?? 0.0026;
  const taper = o.taper ?? true;
  const bow = (o.bow ?? (taper ? 0.006 : 0)) / tb.length;
  const off = typeof offset === 'function' ? offset : () => offset as number;
  list.forEach(([t0, t1, a0, a1], i) => {
    const arc = Math.abs(a1 - a0) * 0.06 + Math.abs(t1 - t0) * tb.length;
    // (a cartoon has a crease or two where the ink has a sheaf of them)
    if (c.flat && taper && (i % 2 || arc < (Math.abs(t1 - t0) * tb.length < 0.03 ? 0.1 : 0.035))) return;
    if (c.modelled && taper) return fold(c, tb, off, [t0, t1, a0, a1], arc, bow * (i % 2 ? -1 : 1), i);
    const n = o.n ?? Math.max(4, Math.min(14, Math.round(arc / 0.012)));
    const b = bow * (i % 2 ? -1 : 1);
    piping(
      c,
      channel,
      tb,
      (f) => [lerp(t0, t1, f) + b * Math.sin(Math.PI * f), lerp(a0, a1, f)],
      (th, t) => off(th, t) - w * 0.1,
      taper ? (f) => Math.max(0.0005, w * Math.min(1, f * 7 + 0.35) * Math.pow(1 - f, 0.75)) : w,
      n,
      4,
      o.facets,
    );
  });
}

const FOLD = [-1, -0.7, -0.42, -0.16, 0.1, 0.36, 0.66, 1];
/**
 * The same stroke as a fold of the cloth itself: a low ridge with a trough along one side, wide where it starts and
 * run out at its end. It is a strip of the piece under it (its colour, its weights), and lies in it at both edges.
 */
function fold(c: Ctx, tb: Tube, off: (theta: number, t: number) => number, [t0, t1, a0, a1]: Stroke, arc: number, bow: number, i: number): void {
  const mid = under(c.floors, tb, (a0 + a1) / 2, (t0 + t1) / 2, off((a0 + a1) / 2, (t0 + t1) / 2));
  // (a build with few triangles has better use for them: the cloth's own relief shows it wrinkled)
  if (c.headDetail !== null || !mid || arc < 0.03) return;
  const sink = mid.sink, n = Math.max(5, Math.min(12, Math.round(arc / 0.011))), nc = FOLD.length, held = c.held(tb);
  const half = clamp(0.24 * arc, 0.007, 0.021), high = 0.17 * half * (0.8 + 0.4 * hash(i * 7.3 + t0 * 91)), side = i % 2 ? -1 : 1, L = Math.abs(tb.length);
  const P = new Float32Array((n + 1) * nc * 3), H = new Float32Array(P.length), skins: Skin[] = [], tone: number[] = [], at: number[] = [];
  for (let r = 0; r <= n; r++) {
    const f = r / n, t = lerp(t0, t1, f) + bow * Math.sin(Math.PI * f), th = lerp(a0, a1, f);
    // across the way it runs, on the cloth: metres along the tube and round it
    tb.surf(t, th, _p, _n);
    tb.surf(t, th + 0.02, _q, _e);
    const R = Math.max(0.01, _q.distanceTo(_p) / 0.02), dt = (t1 - t0) * L + bow * L * Math.PI * Math.cos(Math.PI * f), da = (a1 - a0) * R, len = hyp(dt, da) || 1;
    const grow = smoothstep(0, 0.3, f) * Math.pow(1 - f, 0.8) * 1.25, w = half * (0.35 + 0.65 * grow);
    for (let j = 0; j < nc; j++) {
      const u = FOLD[j], tt = t - ((da / len) * u * w) / L, aa = th + ((dt / len) * u * w) / R, o = off(aa, tt), v = r * nc + j;
      tb.surf(tt, aa, _p, _n);
      const s = skinAt(tb, tt);
      _q.copy(_p).addScaledVector(_n, o);
      held?.(s, 0, aa, tt, _q);
      lay(c.floors, tb, aa, tt, o, _q, s);
      // (it falls off steeply on one side, and runs out into the cloth on the other)
      const lean = u * side, x = lean < -0.2 ? (lean + 0.2) / 0.8 : (lean + 0.2) / 1.2, c2 = Math.pow(Math.cos((Math.PI / 2) * x), 2);
      _q.addScaledVector(_n, high * grow * c2 - (r === 0 || r === n || Math.abs(u) > 0.9 ? 0.0003 : 0));
      _q.toArray(P, v * 3);
      _n.toArray(H, v * 3);
      skins.push(s);
      at.push(aa, tt);
      tone.push(1 - 0.13 * grow * Math.exp(-Math.pow((lean + 0.72) / 0.22, 2)) + 0.03 * grow * c2);
    }
  }
  const base = sink.count, idx = sink.idx.length;
  addGrid(sink, n + 1, nc, P, (r, j) => skins[r * nc + j], { hint: H });
  // it is shaded as the cloth is there, turned by as much as the fold turns it: nothing at its edges
  for (let v = 0; v < tone.length; v++) {
    sink.tones[base + v] = tone[v];
    const o = (base + v) * 3, r = Math.floor(v / nc), j = v % nc, f = r / n;
    _n.fromArray(H, v * 3);
    weaveAt(mid, at[v * 2], at[v * 2 + 1], sink, base + v, _n);
    const share = Math.min(1, 5 * f) * Math.min(1, 5 * (1 - f)) * (j === 0 || j === nc - 1 ? 0 : 1);
    for (let k = 0; k < 3; k++) sink.nor[o + k] = lerp(_n.getComponent(k), sink.nor[o + k], share);
    _n.fromArray(sink.nor, o).normalize().toArray(sink.nor, o);
  }
  c.tears.exempt(sink, idx, sink.idx.length);
}

/** Strokes on the torso, mirrored left and right; angles are measured away from `centre`. */
export function torsoStrokes(c: Ctx, channel: string, offset: number | ((theta: number, t: number) => number), list: Stroke[], o: StrokeOpts = {}, centre = FRONT): void {
  const both: Stroke[] = [];
  for (const [t0, t1, a0, a1] of list) both.push([t0, t1, centre + a0, centre + a1], [t0, t1, centre - a0, centre - a1]);
  strokes(c, channel, 'torso', offset, both, o);
}

/**
 * Fold lines fanning out of the crook of a joint: bunched together on the
 * inside of the bend, spreading as they run round the limb.
 */
export function joint(c: Ctx, channel: string, tube: Tube | TubeName, at: number, side: number, offset: number | ((theta: number, t: number) => number), o: { count?: number; reach?: number; arc?: number; width?: number } = {}): void {
  const tb = tubeOf(c, tube);
  const count = o.count ?? 4;
  const reach = (o.reach ?? 0.05) / tb.length;
  const arc = o.arc ?? 1.5;
  const list: Stroke[] = [];
  for (let i = 0; i < count; i++) {
    const u = count === 1 ? 0 : (i / (count - 1)) * 2 - 1;
    const dir = i % 2 ? 1 : -1;
    const len = arc * (0.7 + 0.3 * Math.cos(i * 2.4));
    list.push([at + u * reach * 0.3, at + u * reach, side + dir * 0.12, side + dir * (0.12 + len)]);
  }
  strokes(c, channel, tb, offset, list, { width: o.width });
}

/** Teeth along an edge: 0 and 1 by turns, one to a column of a loft of `cols` over `span`, so a cut fringe keeps its points. */
export const zig = (th: number, th0: number, span: number, cols: number) => Math.abs(Math.round(((th - th0) / span) * cols)) % 2;

// ---- trousers ----------------------------------------------------------------

/** Pelvis shell from the crotch up to the waistband; returns the waist t. */
export function seat(c: Ctx, channel: string, offset: number, rise = 0.035): number {
  const top = c.t.torso.m('belt', rise);
  c.loft(channel, 'torso', { from: 0, to: top, offset, lipEnd: 0.006, rows: 60 });
  return top;
}

/** Both trouser legs from inside the hip down to a point on the leg tube. */
export function trouserLegs(c: Ctx, channel: string, to: number | ((sgn: number) => number), offset: number | ((k: number, theta: number, t: number, sgn: number) => number), lip = 0.006, rows: number | ((t: number) => number) = 26, tear?: boolean): void {
  c.sides((side, sgn) =>
    c.loft(channel, c.tube('leg', side), {
      from: 0,
      to: typeof to === 'function' ? to(sgn) : to,
      offset: typeof offset === 'function' ? (k, th, t) => offset(k, th, t, sgn) : offset,
      lipEnd: lip,
      rows,
      tear,
    }),
  );
}

export const seatCover = (c: Ctx, top: number): Cover => ({ tube: 'torso', from: 0, to: top - 0.012 });
export const legCover = (to: number): Cover[] => [
  { tube: 'legL', from: 0, to: to - 0.02 },
  { tube: 'legR', from: 0, to: to - 0.02 },
];

// every bottom covers the hip and the top of the thigh itself, and slip shorts under it would lie in the same place as it does
const slips = (c: Ctx) => c.part?.slot !== 'top' || !c.has('bottom');
/** Slip shorts in the skirt's own cloth, for wearing under skirts, dresses and robes: a stride can never show skin at the hip. A top draws them only where no bottom is worn. */
export function underBriefs(c: Ctx, channel: string): void {
  if (!slips(c)) return;
  seat(c, channel, LAYER.under, 0);
  trouserLegs(c, channel, c.t.legL.m('hip', TRUNK), LAYER.under, 0.004, 26, false);
}
/** How far below the hip joint the legs of briefs reach: clear of the crease where the thigh leaves the body. */
export const TRUNK = 0.15;
export const underBriefsCovers = (c: Ctx): Cover[] => (slips(c) ? [seatCover(c, c.t.torso.m('belt')), ...legCover(c.t.legL.m('hip', TRUNK))] : []);

// ---- skirts --------------------------------------------------------------------

/** A place on the cloth of a skirt: by angle, by how far down (0 the waist, 1 the hem) and how far off it, with the weights of the cloth there. */
export type Sewn = (theta: number, v: number, lift?: number) => { p: Vector3; n: Vector3; s: Skin };

/** How far cloth stands out where a fold is at its lightest: the fold itself is in the tones. */
const OUT = 0.011;
/** The rows and columns a skirt was drawn with, and how many folds it has room for, if it hangs in any (the faceted look). */
export interface SkirtLines { rows: number; cols: number; theta?: [number, number]; folds?: number }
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
  /** Knife pleats: each fold swells slowly and breaks off in a hard edge (default: soft waves). */
  sharp?: boolean;
  /** Open sweep, e.g. coat tails that leave the front open. */
  theta?: [number, number];
  /** Extra hem length by angle (tattered edges, high-low hems). */
  hemFn?: (theta: number) => number;
  rows?: number;
  cols?: number;
  /** 0 = follows the legs fully, 1 = hangs from the hips only. From 0.3 it also keeps all of its `clear` from the hip joints down: it cannot go with a leg. */
  stiff?: number;
  /** Draw only part of the length (0 = waist, 1 = hem): trims and borders in another channel. */
  range?: [number, number];
  /** Added to the gap everywhere (a trim drawn just outside its skirt). */
  extra?: number;
  /** Fold the hem inward so the cloth looks solid (default 0.008; 0 for none). */
  lip?: number;
  /** Extra gap that opens up just below the waist seam (a belted tunic blousing out over trousers). */
  bloom?: number;
  /**
   * A strip of another skirt's shape, lying on it (an apron's panel): the rows and columns that skirt was drawn
   * with, the `lines` of its entry in `c.skirts`. The strip then has its points on the skirt's own lines and moves
   * with the cloth under it, so the two do not cut through each other however coarse they are; `rows` and `cols`
   * are not used.
   */
  on?: SkirtLines;
  /** The cloth before its folds and `extra` is at least this far from the body, by angle and height: what lies on a skirt and on the shirt tail hanging over it. */
  over?: (theta: number, y: number) => number;
  /** Heights relative to the hip joint between which the cloth passes from the hips to the legs (default [0.05, -0.1]). */
  blend?: [number, number];
  /** Room kept around the bare thighs from 25 cm under the hip joints down, less the nearer the joints (default: most of `offset`). Garments worn over trousers want about 0.03. */
  clear?: number;
  /** false = keep `clear` as given, whatever trousers are worn underneath. */
  room?: boolean;
  /** How much further down the back stays with the hips before it passes to the legs (metres): coat tails that drape over the seat in a bow. */
  seat?: number;
  /**
   * Half the width of the strip between the legs across which the cloth passes from one leg to the other (default
   * 0.13: a wide skirt swings as one piece and needs its flare or `clear` for the stride). Cloth that hangs close to
   * the legs wants about 0.06, so that what lies on a thigh goes with that thigh.
   */
  split?: number;
  /**
   * More room at the top of the thighs, from 4 cm higher up and gone by 13 cm below the hip joint. A thigh that is
   * lifted or turned out comes through the cloth at the crease of the hip first, and thick trousers sooner; a skirt
   * that hangs close needs its room there and not at its hem.
   */
  crease?: number;
  /** Keep the hem whole however worn the part is. */
  whole?: boolean;
  /**
   * What is sewn to it (a mirror, a shell, a nail): called when the cloth has been drawn, with a way to find a place on
   * it by angle and by how far down it is (0 the waist, 1 the hem), `lift` off it. It gives the weights of the cloth
   * there: with those of the hips or a leg a small thing low on a skirt parts from it at the first step.
   */
  sewn?: (at: Sewn) => void;
  /** Draws nothing: only `sewn` is called (`overCloth`). */
  unseen?: boolean;
  /**
   * An open skirt whose fronts a hand can sweep back: 0..1, how much of what the legs carry of the cloth, from a little
   * behind each side seam forward, goes to that side's skirt bone instead (`LeftSkirt`, `RightSkirt`: on the thigh,
   * turning about its axis). The part says so with the tag `swept`, and a clip that goes to a place under the front
   * turns the bone (`underTails` in carry.ts).
   */
  sweep?: number;
}

/**
 * For a closed skirt worn over trousers: each side goes with its own thigh soon below the hip, where the default is a
 * wide strip between the legs that both thighs share and a slow hand-over from the hips, as suits a full skirt that
 * swings as one piece. A robe over trousers lets them through in a sit, a crouch and a kneel without it.
 */
export const OWN_THIGH = { split: 0.045, blend: [0.04, -0.06] as [number, number] };

/**
 * For a skirt that ends between the hips and the knee (a tunic, a gambeson, a hauberk): it hangs straight down from
 * the hips and the seat, close to the legs. That only holds in a stride if each side goes with its own thigh soon
 * below the hip, the back stays with the hips over the seat, and there is room at the crease of the hip, so these go
 * together. Give such a skirt a `flare` of 0.03 to 0.05; with more, or with the wide `clear` of a full skirt, the hem
 * stands off the thighs like a lampshade.
 */
export const HIP_LENGTH = { clear: 0.02, crease: 0.01, seat: 0.06, ...OWN_THIGH };

/**
 * The flare of a long skirt worn as a slip: `flare` under a tunic, that ends above it; less than the gown's own under
 * a closed gown that ends near its hem; and null under one that comes down past it, where nothing of it is seen, so
 * it is not drawn: two skirts of one length show through each other, on the lap most of all. Tops are built before
 * bottoms, so `c.skirts` has the gown.
 */
export function slipFlare(c: Ctx, hem: number, flare: number): number | null {
  const gowns = c.skirts.filter((h) => h.slot === 'top' && !h.shape.theta && h.shape.hem < hem + 0.25);
  if (gowns.some((h) => h.shape.hem < hem)) return null;
  return gowns.reduce((f, h) => Math.max(0, Math.min(f, h.shape.flare * 0.6 - 0.04)), flare);
}

/**
 * How much of their fullness wide trousers keep where a skirt hangs over them (1 where none does): less between the
 * legs, and least behind the knee, where the cloth of the skirt goes round in a wide bend and what is under it in a
 * narrow one. Whoever walked in a long robe and full trousers had a calf through the back of it.
 */
export function hemmedIn(c: Ctx): (sgn: number, theta: number, t: number) => number {
  if (!c.has('top', 'skirted')) return () => 1;
  const leg = c.t.legL, a = leg.m('knee', -0.24), b = leg.m('knee', -0.07), e = leg.m('knee', 0.13), f = leg.m('knee', 0.27);
  return (sgn, th, t) => (1 - 0.5 * near(th, sgn > 0 ? Math.PI : 0, 1.3) * (1 - smoothstep(e, f, t))) * (1 - near(th, BACK, 1.9) * smoothstep(a, b, t) * (1 - smoothstep(e, f, t)));
}

/** How much more room a skirt keeps over what is worn under it than over bare legs: bottoms say with a tag. */
export function trouserRoom(c: Ctx, o: SkirtOpts): number {
  return o.room === false ? 0 : c.has('bottom', 'bulky') || c.has('bottom', 'full') ? 0.02 : c.has('bottom', 'trousers') ? 0.01 : 0;
}

// directions either side of one, to find how far out a shape reaches along it from how wide it is across each
const FAN = Array.from({ length: 21 }, (_, k) => [Math.cos((k - 10) * 0.08), Math.sin((k - 10) * 0.08)]);

/**
 * How far out a skirt has to be, in a direction from the body's axis and at a height, to stay outside both thighs (0
 * where the thighs do not come into it): the two thighs there as one shape, with the skirt's `clear`, the room the
 * bottom under it asks for with a tag, and its `crease`.
 *
 * The room comes with the depth under the hip joints. A thigh turns about its joint, so in a stride it goes as far
 * as it is deep under it, and what cloth does not follow it has to be that far off: next to nothing at the joint,
 * where the cloth has only to be outside the trousers, and all of `clear` from 25 cm down. All of it from the joint
 * down was a shelf right round under the belt of every coat and robe.
 */
export function outsideThighs(c: Ctx, o: SkirtOpts): (cx: number, cz: number, y: number) => number {
  const d = c.d;
  const leg = c.t.legL;
  const room = trouserRoom(c, o);
  const flat = (o.clear ?? Math.max(0.014, o.offset * 0.7)) + room;
  // a stiff skirt cannot go with a leg: it keeps its room from the top, and stands as far off as the thighs are wide
  // across its direction, which is where a thigh swings to
  const hard = smoothstep(0.1, 0.3, o.stiff ?? 0);
  const close = lerp(Math.min(flat, 0.004 + room), flat, hard);
  const crease = o.crease ?? 0;
  // a thigh that is lifted brings its front up past the hip joint: with a crease, the room for it starts 4 cm higher
  const from = d.hipY + (crease ? 0.08 : 0.04);
  const full = d.hipY + (crease ? 0.02 : -0.02);
  return (cx, cz, y) => {
    if (y >= from) return 0;
    leg.ring(leg.tOf(Math.max(0.02, d.hipY - y)), _ring);
    const rx = _ring.r[0], zf = _ring.r[2], zb = _ring.r[3]; // the outer radius, whichever leg is on this side
    const clear = lerp(close, flat, smoothstep(0, 0.25, d.hipY - y)) + crease * smoothstep(d.hipY - 0.13, d.hipY - 0.03, y);
    // The thighs are |ax| hipX + |(rx ax, rz az)| wide across a direction (ax, az). Along one they reach as far as the
    // nearest of the lines that touch them does, which is less wherever it does not go through the middle of a thigh:
    // 2 cm at the front corners, where a coat's fronts hang
    const ux = Math.abs(cx);
    const across = ux * d.hipX + hyp(rx * ux, (cz >= 0 ? zf : zb) * cz) + clear;
    let need = across;
    if (hard < 1) {
      for (const [fc, fs] of FAN) {
        const ax = ux * fc - cz * fs, az = cz * fc + ux * fs;
        need = Math.min(need, (Math.abs(ax) * d.hipX + hyp(rx * ax, (az >= 0 ? zf : zb) * az) + clear) / fc);
      }
      need = lerp(need, across, hard);
    }
    return need * smoothstep(from, full, y);
  };
}

const _p = new Vector3();
const _n = new Vector3();
const _q = new Vector3();
const _s = new Float32Array(BONE_COUNT);
const _sb = new Float32Array(BONE_COUNT);
const _ring = makeRing();

/**
 * A skirt hanging from the torso: skirts, dresses, robes, coat tails, tassets.
 * It always clears both thighs, whatever the body sliders say, and it is
 * weighted to the hips and both legs so it swings with a stride.
 */
export function skirt(c: Ctx, channel: string, o: SkirtOpts): void {
  const torso = c.t.torso;
  const leg = c.t.legL;
  const d = c.d;
  const [v0, v1] = o.range ?? [0, 1];
  const slot = c.part?.slot;
  // a trim lies on the lines of the skirt it trims, like anything laid on a skirt: two grids of one cut show through each other
  const cut = o.on ? undefined : c.cut.find((h) => h.shape.top === o.top && h.shape.hem === o.hem && h.shape.offset === o.offset && h.shape.flare === o.flare && h.shape.pleats === o.pleats && h.shape.hemFn === o.hemFn);
  const on = o.on ?? cut?.lines;
  const lip = o.range && v1 < 1 ? 0 : (o.lip ?? 0.008);
  const th0 = o.theta ? o.theta[0] : 0;
  const th1 = o.theta ? o.theta[1] : TAU;
  // the other skirt's lines between two edges; one that all but falls on an edge is left to the edge
  const lines = (a: number, b: number, step: number, from: number): number[] => {
    const out = [a];
    for (let k = Math.ceil((a - from) / step + 0.12); from + k * step < b - step * 0.12; k++) out.push(from + k * step);
    out.push(b);
    return out;
  };
  const vs = on ? lines(v0, v1, 1 / on.rows, 0) : null;
  const rows = vs ? vs.length - 1 : Math.max(2, Math.round((o.rows ?? Math.max(6, (o.top - o.hem) * 26)) * c.detail * (v1 - v0)));
  const total = rows + (lip ? 2 : 0);
  // a worn hem: the whole skirt and every trim on it share one ragged edge
  if (!o.unseen && (!o.range || o.range[1] >= 1 || o.range[0] <= 0)) c.tears.noteSkirt();
  const rag = o.whole ? null : c.tears.hemRag(channel, o.cols ?? (o.pleats ? o.pleats * 4 : 32));
  const own = c.n(rag && !(o.cols && o.cols <= 4) ? rag.cols : (o.cols ?? (o.pleats ? o.pleats * 4 : 32)));
  let ths: number[] | null = null;
  const a0 = on?.theta ? on.theta[0] : 0;
  const step = on ? ((on.theta ? on.theta[1] : TAU) - a0) / on.cols : 0;
  // a ragged edge needs columns of its own as well, for the teeth
  const teeth = !!rag && !(o.cols && o.cols <= 4);
  if (on) {
    ths = lines(th0, th1, step, a0);
    if (teeth) {
      for (let j = 1; j < own; j++) {
        const th = th0 + ((th1 - th0) * j) / own;
        if (ths.every((x) => Math.abs(x - th) > step * 0.12)) ths.push(th);
      }
      ths.sort((a, b) => a - b);
    }
  }
  // (what lies on a skirt lies in its folds. The many knife pleats of a kilt stay what they are, those of a long gown are too fine for its triangles, and what is stiff has none)
  const falls = c.facet && !(o.sharp && o.pleats! > 12 && o.top - o.hem < 0.6) && (o.stiff ?? 0) <= 0.2 && !/metal|plastic/.test(c.part?.channels[channel]?.kind ?? '');
  const folds = on ? on.folds : falls ? ([...c.skirts, ...c.hung, ...c.cut].find((h) => h.lines.folds)?.lines.folds ?? (o.flare + 0.12 * (o.top - o.hem) > 0.36 ? FULL : CLOSE)) : undefined;
  if (folds && !on) ths = lines(th0, th1, TAU / (folds * COLS), 0);
  const cols = ths ? ths.length - 1 : own;
  const drawn = folds && !on ? { rows, cols: folds * COLS, folds } : { rows, cols, theta: o.theta };
  // Where a thigh is lifted under it the cloth comes down on the leg (LAP_BONES), as near as its own layer over what
  // is worn on the leg: what lies on another skirt as near as that one and its own `extra`, what is worn over the
  // skirts of the top and the bottom (an apron on its own) clear of those, and a coarse grid by what its facets cut off
  const laid = on && (c.hung.find((h) => h.lines === on) ?? c.cut.find((h) => h.lines === on));
  const under = laid || slot === 'top' || slot === 'bottom' ? 0 : c.skirts.reduce((m, h) => (h.shape.hem < o.top - 0.02 ? Math.max(m, h.keep ?? 0) : m), 0);
  // (a top's or a bottom's offset is its own layer; an apron's is what is stacked under its waist, and none of that is on the thigh)
  // Over full trousers it lies on their fullest, which is more than the room a skirt keeps from them at rest: they came through the lap of whoever sat.
  const layer = slot === 'top' || slot === 'bottom' ? Math.max(o.offset, 0.006) : 0.006;
  const keep = laid?.keep ?? Math.max(layer + trouserRoom(c, o) + (o.room !== false && c.has('bottom', 'full') ? 0.018 : 0.003), under && under + 0.006) + 0.002 / (c.detail * c.detail);
  if (!o.range && !on && !o.unseen) c.cut.push({ shape: o, lines: drawn, keep });
  if (!o.range && !o.unseen && (slot === 'top' || slot === 'bottom')) c.hung.push({ slot, shape: o, lines: on ?? drawn, keep });
  const ragDepth = rag ? Math.min(rag.depth, (o.top - o.hem) * 0.45) : 0;
  const kneeY = d.hipY - d.legU;
  const stiff = o.stiff ?? 0;
  const split = o.split ?? 0.13;
  const widest = torso.m('hips');
  const hipsY = torso.sOf(widest);
  const extra = o.extra ?? 0;
  // over trousers the cloth needs more room than over bare legs: bottoms say how much with a tag
  const thighs = outsideThighs(c, o);
  const seatRoom = 0.8 * trouserRoom(c, o);
  const bloom = o.bloom ?? 0;
  const belt = torso.sOf(torso.m('waist', -0.02));
  const sink = c.m(channel);
  const i0 = sink.idx.length;
  const first = sink.count;
  // how far out the seat is in a direction, at its fullest between a height (0 where the torso ends between the legs, 1 at the hips) and the hips
  const SEAT_ROWS = 10;
  const seats = new Map<number, Float32Array>();
  const seatOut = (theta: number, k: number): number => {
    let m = seats.get(theta);
    if (!m) {
      seats.set(theta, (m = new Float32Array(SEAT_ROWS + 1)));
      for (let i = SEAT_ROWS; i >= 0; i--) {
        torso.surf((widest * i) / SEAT_ROWS, theta, _q, _n);
        m[i] = Math.max(i === 0 ? 0 : hyp(_q.x, _q.z), i < SEAT_ROWS ? m[i + 1] : 0);
      }
    }
    const u = k * SEAT_ROWS, i = Math.min(SEAT_ROWS - 1, Math.floor(u));
    return lerp(m[i], m[i + 1], u - i);
  };
  // `bare`: where the cloth itself is, without what this strip adds to it (`shift`: what the last point had added)
  let shift = 0;
  const point = (theta: number, v: number, inLip: boolean, out: Vector3, bare = false): Vector3 => {
    const more = bare ? 0 : extra - (inLip ? lip : 0);
    shift = more;
    const hem = o.hem - (o.hemFn ? o.hemFn(theta) : 0);
    let y = o.top + (hem - o.top) * v;
    if (rag) {
      // what hangs below the tear is gathered into its edge; a band drawn higher up stays where it was
      const torn = hem + ragDepth * rag.rag(theta);
      if (y < torn) y = torn - (0.002 * (torn - y)) / (torn - hem);
    }
    // follow the torso down to the hips, then keep the hip outline and flare
    const t = Math.max(torso.tOf(y), widest);
    torso.surf(t, theta, _p, _n);
    const below = smoothstep(o.top, hem, y);
    const drop = Math.max(0, hipsY - y);
    const grow = 1 + o.flare * below + drop * 0.12;
    let gap = o.offset + more + bloom * smoothstep(0, 0.07, o.top - y);
    const fold = folds ? OUT * Math.min(1, 5 * down(belt, y)) * stands(foldAt(foldsOf(folds), across(folds, theta), down(belt, y))) : 0;
    if (folds) gap += fold;
    else if (o.pleats) {
      const ph = (theta * o.pleats) / TAU;
      gap += (o.pleatDepth ?? 0.012) * below * (o.sharp ? Math.pow(Math.max(0, ph - Math.floor(ph + 1e-6)), 1.3) : 0.5 + 0.5 * Math.cos(theta * o.pleats));
    }
    // lifted as a whole, folds and all: flattening them where it is lifted would twist the row of cells below
    if (o.over && !bare) gap += Math.max(0, o.over(theta, y) - o.offset - bloom * smoothstep(0, 0.07, o.top - y));
    let x = _p.x * grow + _n.x * gap;
    let z = _p.z * grow + _n.z * gap;
    // outside the seat as well: under the hips it stands out behind a little further than the line of the hips does,
    // and what is worn under a skirt lies on it, thick trousers further out over the cheeks than thin ones. From where
    // the seat is fullest the cloth hangs: it does not go in under it
    if (y < hipsY + 0.03) {
      const now = hyp(x, z), cheeks = seatRoom * smoothstep(hipsY + 0.03, hipsY - 0.03, y) * smoothstep(0, -0.6, z / now);
      const rs = y < hipsY ? seatOut(theta, Math.max(0, torso.tOf(y)) / widest) + gap + cheeks : now + cheeks;
      if (rs > now) (x *= rs / now), (z *= rs / now);
    }
    // never let a thigh show through: stay outside both legs at this height
    const r = hyp(x, z) || 1e-6;
    const cx = x / r;
    const cz = z / r;
    const need = thighs(cx, cz, y);
    if (need && need + more + fold > r) {
      x = cx * (need + more + fold);
      z = cz * (need + more + fold);
    }
    return out.set(x, y, z);
  };
  // where a line is, and the lines either side of it with how far between them
  const cell = (x: number, by: number, from: number): [number, number, number] => {
    const f = (x - from) / by;
    if (Math.abs(f - Math.round(f)) < 1e-6) return [x, x, 0];
    return [from + Math.floor(f) * by, from + (Math.floor(f) + 1) * by, f - Math.floor(f)];
  };
  // The front of the leg under a point of cloth, as far forward as the cloth comes down to: the thigh at its height,
  // the knee from there down (what hangs from a knee hangs plumb, it does not follow the shin in), a hollow between
  // the two legs and nothing beside them. A little more room round the knee, where the cloth goes round in facets.
  const lapOf = (x: number, y: number): number => {
    leg.ring(leg.tOf(clamp(d.hipY - y, 0.02, d.legU)), _ring);
    const dx = Math.abs(x) - _ring.c.x, k = dx / (1.5 * _ring.r[dx > 0 ? 0 : 1]);
    return _ring.c.z + _ring.r[2] * Math.max(0, 1 - k * k) + keep + (0.008 / c.detail) * smoothstep(0.12, 0.05, Math.abs(y - kneeY));
  };
  const lapness = 1 - smoothstep(0.08, 0.3, stiff);
  const sinA = Math.sin(LAP_TURN), cosA = 1 - Math.cos(LAP_TURN);
  const LEGS = (['Left', 'Right'] as const).map((S) => (['UpperLeg', 'Bend', 'Fall', 'Lap', 'BendLap', 'Drape', 'Hem'] as const).map((n) => BONE_INDEX[`${S}${n}`]));
  // `at`: the height that says which piece of the front a point is of, where that is not its own (a point between two rows of the skirt it lies on)
  const skinOf = (p: Vector3, at = p.y): Skin => {
    // hips at the waist; further down each side follows its own leg
    const low = (o.seat ?? 0) * smoothstep(0.02, -0.05, p.z);
    const left = smoothstep(-split, split, p.x);
    // Behind, and wherever the cloth is stiff or a hand sweeps it back, the cloth passes from the thigh to the hem's bone
    // (the shin in every clip that does not lift the thigh, a hanging cloth where a `Cloth` runs) over a hand's width
    // below the knee. In front it is three stiff pieces, the thigh's, the knee's (`Bend`, which turns half as far) and
    // the hem's: each point is of one of them, and shares its weight with that piece's lap bone by how far it stands
    // off the leg, so that it comes down on a lifted thigh and hangs from the knee. Passing from one piece to the next
    // by degrees as well would be eight bones to a point between the legs, where a mesh has four.
    const soft = smoothstep(kneeY + 0.03, kneeY - 0.16, p.y);
    const r = hyp(p.x, p.z) || 1, bx = p.x - (shift * p.x) / r, bz = p.z - (shift * p.z) / r;
    const front = o.sweep ? o.sweep * smoothstep(-0.5, -0.08, Math.atan2(p.z, Math.abs(p.x) - d.hipX)) : 0;
    const hard = lapness * (1 - front) * smoothstep(-0.04, 0.01, bz);
    // (what lies on a leg is the leg's alone: a twenty-fifth of it left with the hips is a centimetre into a thigh that is level)
    const w = smoothstep(d.hipY + (o.blend ? o.blend[0] : 0.05) - low, d.hipY + (o.blend ? o.blend[1] : -0.1) - low * 1.6, p.y) * lerp(0.96 - 0.6 * stiff, 1, hard);
    const part = at > kneeY + LAP_BEND ? 0 : at < kneeY - LAP_BEND ? 2 : 1;
    const fall = hard > 0 ? bz - lapOf(bx, p.y) : 0;
    const lap = fall > 0 ? Math.min(1, fall / (Math.max(0.06, d.hipY - p.y) * sinA + bz * cosA)) * smoothstep(0.03, 0.09, d.hipY - p.y) : 0;
    // above the hips the cloth moves exactly like the torso under it
    torso.skin(torso.tOf(p.y), _s);
    for (let i = 0; i < BONE_COUNT; i++) _s[i] *= 1 - w;
    _s[BONE_INDEX.LeftLowerLeg] = _s[BONE_INDEX.RightLowerLeg] = 0;
    for (let side = 0; side < 2; side++) {
      const ws = w * (side ? 1 - left : left), B = LEGS[side];
      for (let k = 0; k < 3; k++) {
        const mine = part === k ? ws * hard : 0;
        _s[B[k]] = (k === 0 ? ws * (1 - hard) * (1 - soft) : 0) + mine * (1 - lap);
        _s[B[k + 3]] = mine * lap;
      }
      _s[B[6]] = ws * (1 - hard) * soft;
    }
    // behind, the cloth lies on the seat down to the fold under it and moves as the seat does: each cheek a little way
    // with its own thigh, the rest with the hips. Hung from both legs there, it stays behind where the hips tip or a
    // leg swings, and the seat comes through it. From the fold down it hangs free
    const lies = smoothstep(0.03, -0.05, p.z) * smoothstep(d.hipY - 0.2, d.hipY - 0.1, p.y);
    if (lies > 0) {
      torso.skin(torso.tOf(p.y), _sb as Skin);
      c.hip.torso(_sb as Skin, p);
      for (let i = 0; i < BONE_COUNT; i++) _s[i] = lerp(_s[i], _sb[i], lies);
    }
    if (o.sweep) {
      // what the thighs had of the front goes to the bone on this side's thigh, by the angle round that thigh: all of
      // it from just behind the side seam forward, so it slides round as one piece, and a narrow strip behind that
      // to stretch. At rest the bone is the thigh, so the front follows its own leg; near the waist the hips keep
      // what they had. What hangs below the knee stays on the hem's bone: a front that reaches the calf is on the
      // shin there like the rest of the cloth, and hangs from the knee of a leg that is bent; on the thigh's bone it
      // stood out ahead of a seated knee as a board.
      let legs = 0;
      for (const n of ['LeftUpperLeg', 'RightUpperLeg'] as const) {
        legs += _s[BONE_INDEX[n]];
        _s[BONE_INDEX[n]] *= 1 - front;
      }
      _s[p.x >= 0 ? BONE_INDEX.LeftSkirt : BONE_INDEX.RightSkirt] = front * legs;
    }
    return _s as Skin;
  };
  // What lies on another skirt moves as the cloth under it does: a point on its lines with the weights of the cloth
  // there, a point between them with those of the points round it. Weights of its own, a few millimetres further out,
  // would carry it through the cloth as the legs part.
  const held = new Float32Array(BONE_COUNT);
  let piece = 0;
  const corner = (theta: number, v: number, inLip: boolean, out: Vector3, share: number): Vector3 => {
    const sk = skinOf(point(theta, v, false, out, true), piece);
    for (let i = 0; i < BONE_COUNT; i++) held[i] += sk[i] * share;
    return point(theta, v, inLip, out);
  };
  const qa = new Vector3();
  const qb = new Vector3();
  // A cell of the other skirt is two triangles, and where it is twisted (cloth pushed out over a thigh beside cloth that
  // is not) their shared edge is a ridge standing above the flat between the four corners: how far, outward along (nx, nz).
  const ridge = (tl: number, vu: number, inLip: boolean, nx: number, nz: number): number => {
    const dv = 1 / on!.rows;
    point(tl + step, vu, inLip, qa).add(point(tl, vu + dv, inLip, qb)).sub(point(tl, vu, inLip, qb)).sub(point(tl + step, vu + dv, inLip, qb));
    return qa.x * nx + qa.z * nz;
  };
  /** Where a point of the cloth is as it is drawn; on another skirt's lines `held` has its weights. */
  const lie = (theta: number, v: number, inLip: boolean, out: Vector3): void => {
    if (!on) {
      point(theta, v, inLip, out);
      return;
    }
    // an edge between the other skirt's lines lies on the flat of its cells, not on the shape they were cut from
    const [va, vb, fv] = cell(v, 1 / on.rows, 0);
    const [ta, tb, ft] = teeth ? [theta, theta, 0] : cell(theta, step, a0);
    held.fill(0);
    // (the piece of the front its nearest row is of: corners of two pieces would be eight bones)
    piece = point(ft < 0.5 ? ta : tb, fv < 0.5 ? va : vb, false, qa, true).y;
    corner(ta, va, inLip, out, (1 - ft) * (1 - fv));
    if (ft) out.lerp(corner(tb, va, inLip, qa, ft * (1 - fv)), ft);
    if (fv) {
      corner(ta, vb, inLip, qb, (1 - ft) * fv);
      if (ft) qb.lerp(corner(tb, vb, inLip, qa, ft * fv), ft);
      out.lerp(qb, fv);
    }
    if (!ft && !fv) return;
    // an edge that crosses cells has to clear their ridges
    const r = hyp(out.x, out.z) || 1;
    const nx = out.x / r;
    const nz = out.z / r;
    const dv = 1 / on.rows;
    const lift = !ft ? Math.max(ridge(ta - step, va, inLip, nx, nz), ridge(ta, va, inLip, nx, nz)) * fv * (1 - fv) : !fv ? Math.max(ridge(ta, va - dv, inLip, nx, nz), ridge(ta, va, inLip, nx, nz)) * ft * (1 - ft) : ridge(ta, va, inLip, nx, nz) * Math.max(fv * (1 - fv), ft * (1 - ft));
    if (lift > 0) {
      out.x += nx * lift;
      out.z += nz * lift;
    }
  };
  const place: Sewn = (theta, v, lift = 0) => {
    const e = 0.03, p = new Vector3(), n = point(theta - e, v, false, new Vector3()).sub(point(theta + e, v, false, p)), up = point(theta, Math.max(0, v - 0.02), false, new Vector3()).sub(point(theta, Math.min(1, v + 0.02), false, p));
    n.crossVectors(up, n).normalize();
    lie(theta, v, false, p);
    if (n.x * p.x + n.z * p.z < 0) n.negate();
    const s = Float32Array.from(on ? held : skinOf(p)) as unknown as Skin;
    return { p: p.addScaledVector(n, lift), n, s };
  };
  if (o.unseen) return void o.sewn?.(place);
  sheet(
    sink,
    total,
    cols,
    (u, vv, out) => {
      // the last two rows fold back inside the hem
      const i = Math.round(vv * total);
      const inLip = i > rows;
      const v = vs && i <= rows ? vs[i] : v0 + (v1 - v0) * (i <= rows ? i / rows : i === rows + 1 ? 1 : 0.97);
      const theta = ths ? ths[Math.round(u * cols)] : th0 + (th1 - th0) * u;
      lie(theta, v, inLip, out);
    },
    (p) => (on ? held : skinOf(p)),
    (p) => _n.set(p.x, 0, p.z),
    !o.theta,
  );
  // hanging cloth is not cut by the tears of what it hangs over
  c.tears.exempt(sink, i0, sink.idx.length);
  sink.loose.push(first, sink.count);
  // (by its columns: the first and the last of what goes all the way round are in one place)
  if (folds) sink.hang(first, folds, true, (v) => { const j = (v - first) % (cols + 1); return [across(folds, ths ? ths[j] : th0 + ((th1 - th0) * j) / cols), down(belt, sink.pos[v * 3 + 1]), 1]; });
  // (a trim made of the options of the skirt it lies on does not sew everything on again)
  if (!o.sewn || o.range) return;
  // on the cloth as it was drawn, flat between its lines: on the shape it was cut from, what is sewn on sinks where a leg bends it
  if (on) o.sewn(place);
  else skirt(c, channel, { ...o, on: drawn, unseen: true });
}

/**
 * What hangs over the skirts that are worn and moves with them (the panel of a belt, a long chain): a place by angle and
 * height, `lift` off the outermost cloth there, with the weights of that cloth. Null where no skirt is worn. (On a bone
 * of the belt it stays behind as soon as a leg comes forward, which in `Idle` is 7 cm already.)
 */
export function overCloth(c: Ctx): ((theta: number, y: number, lift?: number) => ReturnType<Sewn>) | null {
  const all: { at: Sewn; shape: SkirtOpts }[] = [];
  for (const slot of ['top', 'bottom'] as const) {
    const h = c.hung.find((x) => x.slot === slot && !x.shape.theta);
    if (h) skirt(c, 'main', { ...h.shape, on: h.lines, whole: true, unseen: true, sewn: (at) => all.push({ at, shape: h.shape }) });
  }
  if (!all.length) return null;
  const hem = (o: SkirtOpts, th: number) => o.hem - (o.hemFn ? o.hemFn(th) : 0);
  return (th, y, lift = 0) => {
    const h = all.find((x) => y >= hem(x.shape, th)) ?? all.reduce((a, b) => (hem(b.shape, th) < hem(a.shape, th) ? b : a)), low = hem(h.shape, th), q = h.at(th, clamp((h.shape.top - y) / (h.shape.top - low), 0, 1), lift);
    if (y < low) q.p.y += y - low;
    return q;
  };
}

/**
 * Fold lines drawn down a skirt: thin strips lying just outside the cloth at
 * the given angles, so the pleats stay visible in an export. With knife pleats,
 * `pleatLines` puts one on the crest of every `every`-th fold.
 */
export function skirtLines(c: Ctx, channel: string, o: SkirtOpts, angles: number[], range: [number, number] = [0.14, 0.9], width = 0.011): void {
  for (const a of angles) skirt(c, channel, { ...o, theta: [a - width, a + width], range, extra: (o.extra ?? 0) + 0.0012, lip: 0, cols: 2, rows: (o.rows ?? Math.max(6, (o.top - o.hem) * 26)) });
}
export function pleatLines(o: SkirtOpts, every = 1, shift = 0): number[] {
  const n = o.pleats ?? 0;
  const out: number[] = [];
  for (let i = shift; i < n; i += every) out.push(((i + 1) * TAU) / n - 0.034);
  return out;
}

/** A row of rivets or studs round a tube at one height. */
export function rivets(c: Ctx, channel: string, tube: Tube | TubeName, t: number, angles: number[], offset: number | ((theta: number, t: number) => number), size = 0.0045): void {
  const tb = tubeOf(c, tube);
  const skin = skinAt(tb, t);
  for (const th of angles) {
    tb.surf(t, th, _p, _n);
    const off = typeof offset === 'function' ? offset(th, t) : offset, at = _p.clone().addScaledVector(_n, off), n = _n.clone(), own = skin.slice() as Skin;
    lay(c.floors, tb, th, t, off, at, own);
    ball(c.m(channel), facing(at, n, [size, size, size * 0.6]), own, { rows: 3, cols: 6 });
  }
}
/** Evenly spaced angles between two (inclusive). */
export const spread = (a0: number, a1: number, n: number): number[] => Array.from({ length: n }, (_, i) => (n === 1 ? (a0 + a1) / 2 : a0 + ((a1 - a0) * i) / (n - 1)));
