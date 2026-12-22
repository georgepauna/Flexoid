import { Vector3 } from 'three';
import { BONE_COUNT, Skin } from '../core/bones';
import { LoftHole, LoftOpts, MeshBuilder, Sink, sweep } from '../core/builder';
import { clamp, lerp, TAU, hyp } from '../core/math';
import { makeRing, Tube } from '../core/tube';
import type { Cover, Ctx, MatKind, SlotId } from './types';

/**
 * Tearing. From "ragged" on, the free hems of cloth fray into teeth, and at
 * "torn" a sleeve or a trouser leg comes off short and holes open at the knees,
 * the elbows and over the ribs. A tear belongs to the garment, not to one
 * surface of it: every layer the part draws on that limb is cut the same way,
 * and whatever is sewn on top (pockets, seams, buttons, cuffs) goes with the
 * cloth that is gone, so nothing is left hanging in the air. The body under a
 * tear is drawn again, so skin shows through.
 */

/** How readily a material tears (0: it does not, it only gets scratched and stained). */
export const SOFT: Partial<Record<MatKind, number>> = { cloth: 1, camo: 1, stripe: 1, check: 1, braid: 1, denim: 0.9, knit: 1, felt: 0.85, straw: 0.8, fur: 0.6, leather: 0.45 };
/** Slots whose cloth tears without being asked. */
const AUTO = new Set<SlotId>(['top', 'bottom', 'cape']);

export type Limb = 'torso' | 'arm' | 'leg';

interface Edge {
  tube: Tube;
  end: 'start' | 'end';
  edge: (theta: number) => number;
  depth: (theta: number) => number;
  /** The deepest it goes. */
  max: number;
  /** How far off the body the torn cloth lies: at the middle of its sweep, and anywhere on it. */
  off: number;
  offAt: (theta: number, t: number) => number;
  /** The cloth's own push away from the tube (a hanging sleeve). */
  warp?: (p: Vector3, theta: number, t: number) => void;
  /** The cloth it was torn from, and the sweep of angles that cloth covers. */
  channel: string;
  sweep: [number, number];
}
interface Hole extends LoftHole {
  tube: Tube;
  theta: number;
  reach: number;
  off: number;
}

/** A ragged hem: `rag` is 0..1 of the deepest tear (`depth`, metres) at each angle; `cols` draws it finely enough. */
export interface HemRag {
  rag: (theta: number) => number;
  depth: number;
  cols: number;
}

const hash = (i: number, seed: number): number => {
  let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(seed + 1, 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
};
const turn = (theta: number): number => {
  const x = (theta / TAU) % 1;
  return x < 0 ? x + 1 : x;
};
/** n teeth per turn, each a V of its own depth: 0..1. */
const teeth = (theta: number, n: number, seed: number): number => {
  const x = turn(theta) * n;
  const i = Math.floor(x);
  return hash(i % n, seed) * (1 - Math.abs(2 * (x - i) - 1));
};
const wrap = (d: number): number => {
  d = ((d % TAU) + TAU) % TAU;
  return d > Math.PI ? d - TAU : d;
};

/**
 * A ragged edge around a loop, 0..1: big bites with small teeth on them, and
 * with `rips` a few deep narrow ones. `cols` is how finely the edge can be drawn.
 */
export function ragged(seed: number, cols: number, rips = 0): (theta: number) => number {
  const coarse = Math.max(2, Math.round(cols / 9));
  const fine = Math.max(3, Math.round(cols / 3.2));
  const at: number[] = [];
  for (let i = 0; i < rips; i++) at.push(TAU * hash(i, seed + 31));
  const w = Math.max(0.2, (TAU / cols) * 2.2);
  return (theta) => {
    let v = 0.1 + 0.5 * Math.pow(teeth(theta, coarse, seed), 1.2) + 0.4 * teeth(theta + 0.37, fine, seed + 7);
    for (const a of at) v = Math.max(v, 1.15 * Math.max(0, 1 - Math.abs(wrap(theta - a)) / w));
    return v;
  };
}

const _ring = makeRing();
const _p = new Vector3();
const _q = new Vector3();
const spow = (a: number, q: number) => Math.sign(a) * Math.pow(Math.abs(a), q);

export class Tears {
  private edges: Edge[] = [];
  private holes: Hole[] = [];
  private holed = new Set<Tube>();
  private kept = new Set<Limb>();
  private done: { sink: Sink; from: number; to: number; edges: Edge[] | null }[] = [];
  /** The part hung a skirt from the body, and tore the hem the skirt hangs from. */
  private skirt = false;
  private hem = false;
  private rags = new Map<number, HemRag | null>();
  /** The part asked to stay in one piece. */
  off = false;

  constructor(private c: Ctx) {}

  /** Leave the hems of this limb whole (a bodice whose hem is a waist seam, a sleeve that ends in a glove). */
  keep(limb: Limb): void {
    this.kept.add(limb);
  }
  /** These triangles hang free (a skirt, a tail): no tear of the body under them cuts them. */
  exempt(sink: Sink, from: number, to: number): void {
    if (to > from) this.done.push({ sink, from, to, edges: null });
  }
  noteSkirt(): void {
    this.skirt = true;
  }
  get conflict(): boolean {
    return this.skirt && this.hem && !this.kept.has('torso');
  }
  /** Only the hem at this height on the body tears (set for the second go at a layered garment). */
  hemAt: number | null = null;
  /** How low the part's cloth reaches on the body. */
  private floor = Infinity;
  /**
   * A layered garment tore a hem it should not have: a shirt front under a jacket has a hem of its own, and tearing
   * that cuts the jacket in two. Says how to build the part again: with only the lowest hem torn (`at`), or, when
   * even that one has cloth hanging below it, with the body hems left whole (`keep`).
   */
  get layered(): { at: number | null; keep: boolean } | null {
    const torso = this.c.t.torso;
    const L = torso.length;
    const hems = this.edges.filter((e) => e.tube === torso && e.end === 'start').map((e) => e.edge((e.sweep[0] + e.sweep[1]) / 2));
    if (this.hemAt !== null || !hems.length) return null;
    const real = hems.filter((h) => (h - this.floor) * L <= 0.02);
    if (real.length === hems.length && (Math.max(...hems) - Math.min(...hems)) * L <= 0.02) return null;
    return real.length ? { at: Math.min(...real), keep: false } : { at: null, keep: true };
  }

  private limb(tube: Tube): Limb | null {
    const t = this.c.t;
    return tube === t.torso ? 'torso' : tube === t.armL || tube === t.armR ? 'arm' : tube === t.legL || tube === t.legR ? 'leg' : null;
  }
  private seed(tube: Tube, n: number): number {
    const t = this.c.t;
    return [t.torso, t.armL, t.armR, t.legL, t.legR].indexOf(tube) * 100 + n;
  }

  /** Draw a loft the way the part's condition leaves it. `run` does the drawing. */
  draw(channel: string, tube: Tube, o: LoftOpts, sink: Sink, run: (o: LoftOpts) => void): void {
    const c = this.c;
    const part = c.part;
    const limb = this.limb(tube);
    const soft = part ? (SOFT[part.channels[channel]?.kind ?? 'cloth'] ?? 0) : 0;
    const L = tube.length;
    const mid = o.theta ? (o.theta[0] + o.theta[1]) / 2 : 1.5 * Math.PI;
    const fromAt = (th: number) => (typeof o.from === 'function' ? o.from(th) : (o.from ?? 0));
    const toAt = (th: number) => (typeof o.to === 'function' ? o.to(th) : (o.to ?? 1));
    const span = (toAt(mid) - fromAt(mid)) * L;
    if (part && limb === 'torso' && soft && span > 0.12) this.floor = Math.min(this.floor, fromAt(mid));
    if (!part || this.off || c.condition < 2 || !limb || !soft || o.tear === false || (!AUTO.has(part.slot) && o.tear !== true)) return run(o);
    const torn = c.condition >= 3;
    const cols = Math.round((o.cols ?? 16) * (o.theta ? 1.25 : 1.4));
    const offAt = (th: number, t: number) => (typeof o.offset === 'function' ? o.offset((t - fromAt(th)) / (toAt(th) - fromAt(th) || 1), th, t) : (o.offset ?? 0));
    const out: LoftOpts = { ...o };
    let changed = false;

    // the free hem: the lower edge on the body, the far end on a limb
    const end = limb === 'torso' ? 'start' : 'end';
    const lip = end === 'start' ? o.lipStart : o.lipEnd;
    const mine = end === 'start' ? fromAt : toAt;
    const other = limb === 'torso' && this.hemAt !== null && Math.abs(mine(mid) - this.hemAt) * L > 0.006;
    if (lip && !other && span > (limb === 'torso' ? 0.12 : 0.07) && !this.kept.has(limb) && !this.edges.some((x) => x.tube === tube && Math.abs(x.edge(mid) - mine(mid)) * L < 0.006)) {
      const s = Math.floor(c.rand(this.seed(tube, 1)) * 1e6);
      const jag = (torn ? (limb === 'arm' ? 0.05 : limb === 'leg' ? 0.065 : 0.05) : limb === 'leg' ? 0.036 : 0.03) * soft;
      // one sleeve, one trouser leg comes off short
      const side = c.rand(limb === 'arm' ? 41 : 43) < 0.5 ? 'L' : 'R';
      const off = torn && limb !== 'torso' && tube.name.endsWith(side) && span > (limb === 'arm' ? 0.2 : 0.45) ? span * lerp(limb === 'arm' ? 0.28 : 0.2, limb === 'arm' ? 0.5 : 0.4, c.rand(limb === 'arm' ? 42 : 44)) * Math.min(1, soft * 1.4) : 0;
      const rag = ragged(s, cols, torn && limb === 'torso' ? 2 : torn ? 1 : 0);
      const most = Math.max(0, span * 0.6 - off);
      this.edges.push({ tube, end, edge: mine, depth: (th) => (off + Math.min(most, jag * rag(th))) / L, max: (off + Math.min(most, jag * 1.15)) / L, off: offAt(mid, mine(mid)), offAt, warp: o.warp && ((p, th, t) => o.warp!(p, (t - fromAt(th)) / (toAt(th) - fromAt(th) || 1), th, t)), channel, sweep: o.theta ?? [0, TAU] });
      if (limb === 'torso') this.hem = true;
    }
    // every layer and trim that reaches into a torn hem ends at the same ragged line
    const m = 0.035 / L;
    const used = this.edges.filter((e) => e.tube === tube && (e.end === 'start' ? fromAt(mid) > e.edge(mid) - m && fromAt(mid) < e.edge(mid) + e.max : toAt(mid) < e.edge(mid) + m && toAt(mid) > e.edge(mid) - e.max));
    const starts = used.filter((e) => e.end === 'start');
    const ends = used.filter((e) => e.end === 'end');
    if (starts.length) out.tearStart = (th) => Math.max(0, ...starts.map((e) => e.edge(th) + e.depth(th) - fromAt(th)));
    if (ends.length) out.tearEnd = (th) => Math.max(0, ...ends.map((e) => toAt(th) - (e.edge(th) - e.depth(th))));
    if (used.length) changed = true;

    // holes: decided by the first long piece on this limb, cut through every layer after it
    if (span > 0.2 && !this.holed.has(tube)) {
      this.holed.add(tube);
      this.punch(tube, limb, fromAt(mid), toAt(mid), soft, torn, offAt);
    }
    const holes = this.holes.filter((h) => h.tube === tube);
    if (holes.length) {
      out.holes = [...(o.holes ?? []), ...holes];
      changed = true;
      // enough rows that a hole has an edge to be cut along
      if (o.ks) {
        /* explicit rows: leave them */
      } else if (typeof o.from === 'function' || typeof o.to === 'function' || o.steps) {
        if (o.steps) out.steps = Math.round(o.steps * 1.5);
        else out.rows = Math.round((typeof o.rows === 'number' ? o.rows : 12) * 1.6);
      } else {
        const r = o.rows ?? 16;
        const base = typeof r === 'function' ? r : () => r;
        out.rows = (t) => base(t) * (holes.some((h) => Math.abs(t - h.t) < h.reach * 1.6) ? 3.2 : 1);
      }
    }
    if (!changed) return run(o);
    out.cols = cols;
    const i0 = sink.idx.length;
    run(out);
    this.done.push({ sink, from: i0, to: sink.idx.length, edges: used });
  }

  private punch(tube: Tube, limb: Limb, from: number, to: number, soft: number, torn: boolean, offAt: (theta: number, t: number) => number): void {
    const c = this.c;
    const L = tube.length;
    const r = (n: number) => c.rand(this.seed(tube, n));
    const add = (t: number, theta: number, h: number, w: number, n: number) => {
      // well inside the piece, or the hole would run into its hem
      if (t - (h * 1.5) / L < from + 0.03 / L || t + (h * 1.5) / L > to - 0.03 / L) return;
      const s = Math.floor(r(n) * 1e6);
      const hh = (h * (0.8 + 0.4 * soft)) / L;
      const half = (th: number) => {
        const d = Math.abs(wrap(th - theta)) / w;
        return d >= 1 ? 0 : hh * Math.pow(1 - d * d, 0.6) * (0.62 + 0.76 * teeth(th * 3 + 0.9, 11, s));
      };
      this.holes.push({ tube, t, theta, half, reach: hh * 1.4, off: offAt(theta, t) });
    };
    if (limb === 'leg') {
      const first = c.rand(45) < 0.5 ? 'L' : 'R';
      const here = tube.name.endsWith(first);
      const knee = tube.m('knee', 0.012);
      if (torn || here) add(knee, 90 * (Math.PI / 180) + (r(2) - 0.5) * 0.3, torn && here ? 0.05 : 0.032, torn && here ? 0.85 : 0.6, 3);
      if (torn && !here) add(tube.m('hip', lerp(0.13, 0.2, r(4))), (r(5) < 0.5 ? 60 : 125) * (Math.PI / 180), 0.03, 0.42, 6);
    } else if (limb === 'arm') {
      const first = c.rand(46) < 0.5 ? 'L' : 'R';
      if (torn && tube.name.endsWith(first)) add(tube.m('elbow', 0.004), Math.PI + (r(2) - 0.5) * 0.3, 0.034, 0.75, 3);
    } else {
      const lo = Math.max(from, tube.m('belt', 0.03));
      const hi = Math.min(to, tube.m('chest', -0.02));
      if (hi - lo < 0.08 / L) return;
      // off the centre front, where the fastenings are
      const sideOf = (n: number) => (r(n) < 0.5 ? 1 : -1);
      add(lerp(lo, hi, lerp(0.12, 0.4, r(2))), 90 * (Math.PI / 180) + sideOf(3) * lerp(0.55, 1.0, r(4)), torn ? 0.034 : 0.022, torn ? 0.34 : 0.24, 5);
      if (!torn) return;
      add(lerp(lo, hi, lerp(0.5, 0.85, r(6))), 270 * (Math.PI / 180) + sideOf(7) * lerp(0.3, 0.9, r(8)), 0.03, 0.3, 9);
      add(lerp(lo, hi, lerp(0.55, 0.95, r(10))), 90 * (Math.PI / 180) + sideOf(3) * -lerp(0.7, 1.25, r(11)), 0.024, 0.26, 12);
    }
  }

  /**
   * The ragged hem of hanging cloth (skirts, coat tails, cloaks), or null while
   * the part is whole. The first piece drawn decides; its trims and linings,
   * drawn after it with the same `n`, are cut the same way.
   */
  hemRag(channel: string, cols: number, n = 0): HemRag | null {
    const c = this.c;
    const part = c.part;
    if (!part || this.off || c.condition < 2) return null;
    let r = this.rags.get(n);
    if (r !== undefined) return r;
    const soft = SOFT[part.channels[channel]?.kind ?? 'cloth'] ?? 0;
    const more = Math.round(cols * 1.5);
    r = soft ? { rag: ragged(Math.floor(c.rand(700 + n) * 1e6), more, c.torn ? 3 : 1), depth: (c.torn ? 0.13 : 0.04) * soft, cols: more } : null;
    this.rags.set(n, r);
    return r;
  }

  /** Where a point lies on a tube: t, theta, and how far outside the surface. */
  private locate(tube: Tube, limb: Limb, p: Vector3): [number, number, number] | null {
    if (limb !== 'torso' && (tube.name.endsWith('L') ? p.x < 0 : p.x > 0)) return null;
    const s = limb === 'leg' ? this.c.d.hipY - p.y : p.dot(tube.axis);
    const t = tube.tOf(s);
    if (t < -0.02 || t > 1.02) return null;
    const ring = tube.ring(clamp(t, 0, 1), _ring);
    _q.copy(p).sub(ring.c);
    const x = _q.dot(tube.u);
    const y = _q.dot(tube.v);
    const rx = (x >= 0 ? ring.r[0] : ring.r[1]) || 1e-6;
    const ry = (y >= 0 ? ring.r[2] : ring.r[3]) || 1e-6;
    const e = y >= 0 ? ring.e : ring.eb;
    let theta = Math.atan2(spow(y / ry, e / 2), spow(x / rx, e / 2));
    if (theta < 0) theta += TAU;
    tube.point(ring, theta, _q).sub(ring.c);
    return [t, theta, hyp(x, y) - hyp(_q.dot(tube.u), _q.dot(tube.v))];
  }

  /**
   * Is the cloth of this part gone at a point? `cut`: a piece already cut along
   * these edges and every hole. `hard`: a buckle or a plate, which goes only if
   * it sat on the cloth that tore, not if it is armour standing over it.
   */
  gone(p: Vector3, cut?: Edge[], hard = false): boolean {
    const tubes = new Set<Tube>();
    for (const e of this.edges) tubes.add(e.tube);
    for (const h of this.holes) tubes.add(h.tube);
    for (const tube of tubes) {
      const limb = this.limb(tube)!;
      const at = this.locate(tube, limb, p);
      if (!at || at[2] > (limb === 'leg' ? 0.06 : 0.12)) continue;
      const [t, theta, out] = at;
      const m = 0.035 / tube.length;
      for (const e of this.edges) {
        if (e.tube !== tube || cut?.includes(e) || (hard && out > e.off + 0.011)) continue;
        const edge = e.edge(theta);
        const d = e.depth(theta);
        if (e.end === 'end' ? t > edge - d && t < edge + m : t < edge + d && t > edge - m) return true;
      }
      if (!cut) for (const h of this.holes) if (h.tube === tube && !(hard && out > h.off + 0.011) && Math.abs(t - h.t) < h.half(theta)) return true;
    }
    return false;
  }

  /** Loose threads hanging from the torn hems. */
  fray(b: MeshBuilder): void {
    const c = this.c;
    const n = new Vector3();
    const dir = new Vector3();
    this.edges.forEach((e, k) => {
      const sink = b.sink(e.channel);
      const i0 = sink.idx.length;
      const sgn = e.end === 'end' ? 1 : -1;
      const count = c.torn ? 8 : 4;
      for (let i = 0; i < count; i++) {
        const r = (j: number) => c.rand(900 + k * 97 + i * 7 + j);
        const theta = lerp(e.sweep[0], e.sweep[1], (i + 0.15 + 0.7 * r(0)) / count);
        const t = e.edge(theta) - sgn * e.depth(theta);
        if (t < 0.02 || t > 0.98) continue;
        e.tube.surf(t, theta, _p, n);
        e.tube.surf(t + sgn * 0.02, theta, _q, dir);
        dir.copy(_q).sub(_p).normalize();
        const at = _p.clone().addScaledVector(n, e.offAt(theta, t) + 0.001);
        // a sleeve that hangs wide takes its threads with it
        e.warp?.(at, theta, t);
        at.addScaledVector(dir, -0.004);
        const len = lerp(0.018, 0.05, r(1)) * (c.torn ? 1.25 : 1);
        // across the hem, so a thread can lean either way
        const side = new Vector3().crossVectors(n, dir).multiplyScalar((r(2) - 0.5) * 0.9);
        const pts = [0, 0.35, 0.7, 1].map((f) => at.clone().addScaledVector(dir, len * f).addScaledVector(side, len * f * f).addScaledVector(n, 0.004 * Math.sin(Math.PI * f) - 0.003 * f));
        const skin = new Float32Array(BONE_COUNT) as Skin;
        e.tube.skin(t, skin);
        sweep(sink, pts, (f) => 0.0016 * (1 - 0.6 * f), skin, { cols: 4 });
      }
      this.exempt(sink, i0, sink.idx.length);
    });
  }

  /** Take away whatever the part drew on cloth that is no longer there. */
  clip(b: MeshBuilder): void {
    if (!this.edges.length && !this.holes.length) return;
    for (const [channel, sink] of b.sinks) {
      const hard = !SOFT[this.c.part?.channels[channel]?.kind ?? 'cloth'];
      const safe = this.done.filter((d) => d.sink === sink);
      const idx = sink.idx;
      const pos = sink.pos;
      const out: number[] = [];
      for (let i = 0; i < idx.length; i += 3) {
        const mine = safe.find((d) => i >= d.from && i < d.to);
        if (mine && !mine.edges) {
          out.push(idx[i], idx[i + 1], idx[i + 2]);
          continue;
        }
        const a = idx[i] * 3, b2 = idx[i + 1] * 3, c2 = idx[i + 2] * 3;
        _p.set((pos[a] + pos[b2] + pos[c2]) / 3, (pos[a + 1] + pos[b2 + 1] + pos[c2 + 1]) / 3, (pos[a + 2] + pos[b2 + 2] + pos[c2 + 2]) / 3);
        if (!this.gone(_p, mine?.edges ?? undefined, hard)) out.push(idx[i], idx[i + 1], idx[i + 2]);
      }
      sink.idx = out;
    }
  }

  /** Stretches of the body that show through the tears, so the skin there is drawn. */
  exposed(): Cover[] {
    const out: Cover[] = [];
    for (const e of this.edges) {
      const L = e.tube.length;
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < 24; i++) {
        const th = (i / 24) * TAU;
        const edge = e.edge(th);
        const far = e.end === 'end' ? edge - e.depth(th) : edge + e.depth(th);
        lo = Math.min(lo, edge, far);
        hi = Math.max(hi, edge, far);
      }
      out.push({ tube: e.tube.name as Cover['tube'], from: lo - 0.015 / L, to: hi + 0.015 / L });
    }
    for (const h of this.holes) out.push({ tube: h.tube.name as Cover['tube'], from: h.t - h.reach - 0.012 / h.tube.length, to: h.t + h.reach + 0.012 / h.tube.length });
    return out;
  }
}

/** What is left of the covers a part claims once its tears are open. */
export function uncover(covers: Cover[], open: Cover[]): Cover[] {
  let out = covers;
  for (const o of open) {
    const next: Cover[] = [];
    for (const c of out) {
      if (c.tube !== o.tube || o.to <= c.from || o.from >= c.to) {
        next.push(c);
        continue;
      }
      if (o.from > c.from) next.push({ tube: c.tube, from: c.from, to: o.from });
      if (o.to < c.to) next.push({ tube: c.tube, from: o.to, to: c.to });
    }
    out = next;
  }
  return out;
}

