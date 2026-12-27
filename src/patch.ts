import { BONE_COUNT, BONE_INDEX, type BoneName, mirrorBone } from './core/bones';
import { DEG, hyp, rng, TAU } from './core/math';
import { greyed } from './facet/light';
import type { GameArrays, GameData } from './game/data';

/**
 * Wounds and bandages on a figure that is already made. Each is cut out of the figure's own surface: a small pattern is laid on the
 * triangles it falls on, and every piece of them that is under it is kept, a hair above where it was, on the same bones. So it lies on skin and
 * on cloth alike, bends as they bend, and needs no picture and no shader of its own: what is soaked is the cloth's own
 * weave, darkened. All that one figure has is one small mesh.
 */

/** Where a patch may be: one each side but for the head, the neck, the chest, the belly and the back, which take a side as well (a little to it). */
export const PATCH_SITES = ['head', 'cheek', 'neck', 'shoulder', 'chest', 'belly', 'side', 'back', 'upperArm', 'forearm', 'thigh', 'shin'] as const;
export type PatchSite = (typeof PATCH_SITES)[number];
/** `cut`: a clean one. `gash`: long and torn. `stab`: small and deep. `graze`: several shallow ones side by side. `bandage`: linen round the limb. */
export const PATCH_KINDS = ['cut', 'gash', 'stab', 'graze', 'bandage'] as const;
export type PatchKind = (typeof PATCH_KINDS)[number];
export interface Patch {
  what: PatchKind;
  where: PatchSite;
  /** Its own left or right; left unless said. */
  side?: 'L' | 'R';
  /** A wound that bleeds: red, with runs down the skin, or cloth soaked round it; a bandage that has a spot come through. Without it a wound is open, pale and dry. */
  bleeds?: boolean;
  /** How large, against the usual (1): 0.4 to 2. */
  size?: number;
  /** How far along the limb or the body from the usual place, as a share of its length, down being more: -0.3 to 0.3. */
  along?: number;
  /** How far round it from the usual place, in degrees, towards its own left. */
  round?: number;
  /** How a cut lies, in degrees: 0 across the limb, 90 along it. Its seed says, unless given. */
  turn?: number;
  /** No two seeds have the same edge. */
  seed?: number;
}

/** How a person is, by what is seen of it. */
export const HURTS = ['whole', 'hurt', 'badly'] as const;
export type Hurt = (typeof HURTS)[number];

type V = [number, number, number];
interface Site {
  /** From this joint to that one is down the limb; where there is none, `down` is. */
  bone: BoneName;
  to?: BoneName;
  /** How far along, and what is added (reference metres, for the left side). */
  at: number;
  add?: V;
  /** Which way it looks out, for the left side. */
  out: V;
  /** The bones whose surface it may lie on; and those of loose cloth, which take a wound and no bandage. */
  on: BoneName[];
  loose?: BoneName[];
  /** How far from the middle the surface may be. */
  reach: number;
}
const TRUNK: BoneName[] = ['Hips', 'Spine', 'Chest', 'Neck', 'LeftShoulder', 'RightShoulder', 'LeftDeltoid', 'RightDeltoid', 'LeftUpperLeg', 'RightUpperLeg'];
const ARM: BoneName[] = ['LeftShoulder', 'LeftDeltoid', 'LeftArmTwist', 'LeftUpperArm', 'LeftLowerArm', 'LeftHand'], LEG: BoneName[] = ['LeftUpperLeg', 'LeftBend', 'LeftLowerLeg', 'LeftFoot'];
const LAPELS: BoneName[] = ['LeftLapel', 'RightLapel'], SKIRTS: BoneName[] = ['LeftSkirt', 'LeftLap', 'LeftBendLap'], HEMS: BoneName[] = ['LeftHem', 'LeftFall', 'LeftDrape'];
const SITES: Record<PatchSite, Site> = {
  head: { bone: 'Head', at: 0, add: [0.028, 0.158, 0.01], out: [0.3, 0.12, 1], on: ['Head'], reach: 0.24 },
  cheek: { bone: 'Head', at: 0, add: [0.036, 0.055, 0.01], out: [0.62, 0, 1], on: ['Head'], reach: 0.24 },
  neck: { bone: 'Neck', at: 0, add: [0.01, 0.045, 0], out: [0.8, 0, 0.7], on: ['Neck', 'Head', 'Chest'], reach: 0.2 },
  shoulder: { bone: 'LeftUpperArm', to: 'LeftLowerArm', at: 0.08, out: [0.1, 0.8, 0.7], on: ARM, loose: LAPELS, reach: 0.25 },
  chest: { bone: 'Chest', to: 'Spine', at: -0.45, add: [0.06, 0, 0], out: [0.15, 0, 1], on: TRUNK, loose: LAPELS, reach: 0.35 },
  belly: { bone: 'Spine', to: 'Hips', at: 0.2, add: [0.03, 0, 0], out: [0.1, 0, 1], on: TRUNK, loose: LAPELS, reach: 0.4 },
  side: { bone: 'Spine', to: 'Hips', at: -0.2, out: [1, 0, 0.45], on: TRUNK, loose: LAPELS, reach: 0.35 },
  back: { bone: 'Chest', to: 'Spine', at: -0.2, add: [0.06, 0, 0], out: [0.1, 0, -1], on: TRUNK, reach: 0.35 },
  upperArm: { bone: 'LeftUpperArm', to: 'LeftLowerArm', at: 0.55, out: [0, 0.75, 0.65], on: ARM, reach: 0.2 },
  forearm: { bone: 'LeftLowerArm', to: 'LeftHand', at: 0.45, out: [0, 0.8, 0.6], on: ARM, reach: 0.18 },
  thigh: { bone: 'LeftUpperLeg', to: 'LeftLowerLeg', at: 0.5, out: [0.45, 0, 1], on: LEG, loose: SKIRTS, reach: 0.28 },
  shin: { bone: 'LeftLowerLeg', to: 'LeftFoot', at: 0.4, out: [0.3, 0, 1], on: LEG, loose: HEMS, reach: 0.24 },
};

const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V): V => { const l = hyp(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const less = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const more = (a: V, b: V, t: number): V => [a[0] + b[0] * t, a[1] + b[1] * t, a[2] + b[2] * t];

/** What a triangle of a pattern is painted: the colour of what is under it times `times`, and `plus` that; one that has nothing of what is under it is of its own (`times` 0). */
interface Look { times: V; plus: V; own: boolean; ink: boolean }
/** A piece of a pattern, of three or four corners: where each is (across and down, or round and down for a bandage) and how high it stands. */
interface Cell { at: V[]; look: Look }

const of = (r: number, g: number, b: number): Look => ({ times: [0, 0, 0], plus: [r, g, b], own: true, ink: false });
const over = (times: V, plus: V = [0, 0, 0]): Look => ({ times, plus, own: false, ink: false });
const DEEP = of(0.085, 0.004, 0.006), FLESH = of(0.34, 0.018, 0.018), BLOOD = of(0.24, 0.008, 0.008), SOAKED = over([0.5, 0.07, 0.07], [0.085, 0.003, 0.003]), SORE = over([1, 0.6, 0.54]);
const HOLLOW = of(0.13, 0.06, 0.055), PALE = of(0.55, 0.31, 0.24), DULL = over([0.84, 0.77, 0.75]);
const TORN = over([0.3, 0.28, 0.27]), TORN_WET = over([0.22, 0.03, 0.03], [0.05, 0.002, 0.002]);
const LINEN: Look = { ...of(0.6, 0.53, 0.42), ink: true }, SEAM: Look = { ...of(0.34, 0.29, 0.22), ink: true }, SPOT = of(0.27, 0.02, 0.016);

/** An outline round the middle of a wound: half as long and half as wide as it is, how high it stands and how ragged it is. */
interface Ring { long: number; wide: number; high: number; rag: number; look: Look; until: number }

/** So many corners has an outline at each level, and so many steps a bandage round a limb. */
const CORNERS = [14, 10, 8, 6], STEPS = [12, 8, 8, 6];
/** How much further from the surface it all is at each level: further off a card tells depths less well apart. */
const CLEAR = [1, 1.4, 2.6, 4.5];

/** A wound's pattern, in metres of a body of 1.75 m: x across the limb and y down it. */
function woundCells(p: Patch, cloth: boolean, skin: Look, lod: number, random: () => number): Cell[] {
  const cells: Cell[] = [], n = CORNERS[lod], size = p.size ?? 1, wet = !!p.bleeds;
  const smeared: Look = { ...skin, plus: [skin.plus[0] * 0.62, skin.plus[1] * 0.16, skin.plus[2] * 0.16] };
  const slit = (x0: number, y0: number, turn: number, long: number, wide: number, rag: number, soak: number, shallow: boolean) => {
    const cos = Math.cos(turn), sin = Math.sin(turn), rings: Ring[] = [];
    if (!shallow) rings.push({ long: 0.88, wide: 0.66, high: 0.0009, rag, look: wet ? DEEP : HOLLOW, until: 1 });
    rings.push({ long: 1, wide: 1, high: 0.0013, rag, look: wet ? FLESH : PALE, until: 3 });
    if (cloth) rings.push({ long: 1.12, wide: 1.5, high: 0.0012, rag: rag + 0.12, look: wet ? smeared : skin, until: 1 }, { long: 1.3, wide: 2.05, high: 0.0021, rag: rag + 0.3, look: wet ? TORN_WET : TORN, until: 2 });
    else rings.push({ long: 1.14, wide: shallow ? 1.8 : 2, high: 0.0007, rag: rag * 0.6, look: wet ? SORE : DULL, until: shallow ? 1 : 2 });
    if (cloth && wet) rings.push({ long: 1.5 + soak * 0.4, wide: 4 + soak * 3, high: 0.0006, rag: 0.3, look: SOAKED, until: 3 });
    // (one end is where it went in, wide, and it runs out to the other in a bow: two ends alike are a mouth)
    const bend = shallow ? 0 : (random() < 0.5 ? -1 : 1) * (0.5 + 0.7 * random());
    let last: [number, number][] = [], was = rings[0].high;
    for (const r of rings) {
      // (its numbers are drawn at every level, so that a wound has the same edge wherever it is seen from)
      const edge: number[] = [];
      for (let i = 0; i < CORNERS[0]; i++) edge.push(1 + (random() - 0.5) * 2 * r.rag);
      // (what soaks into cloth has no corners)
      if (r.look === SOAKED) for (let i = 0, one = edge[0], was = edge[CORNERS[0] - 1]; i < CORNERS[0]; i++) { const now = edge[i], next = i + 1 < CORNERS[0] ? edge[i + 1] : one; (edge[i] = 0.25 * was + 0.5 * now + 0.25 * next), (was = now); }
      if (r.until < lod) continue;
      const now: [number, number][] = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU, k = edge[Math.floor((i * CORNERS[0]) / n)], c = Math.cos(a), s = Math.sin(a);
        // (soaked cloth is round and hangs lower; an edge comes to a point at its two ends)
        const drop = r.look === SOAKED ? soak * wide * 1.6 : 0, u = c * long * r.long * (i % (n / 2) ? k : 1), w = r.look === SOAKED ? s * wide * r.wide * k : (s * (0.45 + 0.55 * Math.abs(s)) * (1 + 0.45 * c) * r.wide * k + bend * (1 - c * c)) * wide;
        now.push([x0 + u * cos - w * sin, y0 + u * sin + w * cos + drop]);
      }
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, a = now[i], b = now[j];
        if (!last.length) { if (i % 2 === 0) { const c = now[(i + 2) % n]; cells.push({ at: [[x0, y0, r.high * 0.6], [a[0], a[1], r.high], [b[0], b[1], r.high], [c[0], c[1], r.high]], look: r.look }); } }
        else {
          const c = last[i], d = last[j];
          cells.push({ at: [[c[0], c[1], was], [a[0], a[1], r.high], [b[0], b[1], r.high], [d[0], d[1], was]], look: r.look });
        }
      }
      (last = now), (was = r.high);
    }
  };
  /** Blood that has run down from (x, y). */
  const run = (x: number, y: number, long: number, wide: number) => {
    const bend = (random() - 0.5) * 0.012, list: [number, number, number][] = [[x, y, wide * 0.9], [x + bend * 0.5, y + long * 0.45, wide * 0.6], [x + bend, y + long * 0.86, wide * 0.8], [x + bend, y + long, wide * 0.2]];
    for (let i = 0; i < 3; i++) {
      const [ax, ay, aw] = list[i], [bx, by, bw] = list[i + 1], h = 0.0005;
      cells.push({ at: [[ax - aw, ay, h], [ax + aw, ay, h], [bx + bw, by, h], [bx - bw, by, h]], look: BLOOD });
    }
  };
  const turn = (p.turn ?? [-25, 35, -40, 20][Math.floor(random() * 4)] + (random() - 0.5) * 20) * DEG;
  const runs = (many: number, long: number, spread: number) => {
    for (let i = 0; i < many; i++) {
      const x = ((i + 0.5) / many - 0.5) * spread + (random() - 0.5) * 0.004, l = long * (0.55 + 0.75 * random()), w = 0.0022 + 0.0014 * random();
      if (wet && !cloth && (lod < 2 || i === 0)) run(x * size, x * size * Math.tan(turn) * 0.9, l * size, w * size * (lod > 1 ? 1.6 : 1));
    }
  };
  /** A second tear beside a long one, by how long it is and how far from it. */
  const beside = (long: number, off: number) => { const s = random() < 0.5 ? -1 : 1, x = 0.012 * (random() - 0.5) * size, y = s * off * 0.0092 * size; if (lod < 3) slit(x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn), turn + 0.12 * (random() - 0.5), 0.058 * long * size, 0.0046 * size, 0.25, 0, false); };
  if (p.what === 'cut') runs(2, 0.05, 0.05), slit(0, 0, turn, 0.036 * size, 0.0052 * size, 0.14, 0.5, false);
  else if (p.what === 'gash') runs(4, 0.075, 0.09), slit(0, 0, turn, 0.058 * size, 0.0092 * size, 0.3, 0.7, false), beside(0.62, 2.9);
  else if (p.what === 'stab') runs(2, 0.07, 0.014), slit(0, 0, turn, 0.0155 * size, 0.0072 * size, 0.12, 1, false);
  else for (let i = 0; i < 4; i++) {
    const off = (i - 1.5) * 0.0145 + (random() - 0.5) * 0.004, slide = (random() - 0.5) * 0.026, l = 0.018 + 0.016 * random();
    if (lod < 3 || i % 2) slit((slide * Math.cos(turn) - off * Math.sin(turn)) * size, (slide * Math.sin(turn) + off * Math.cos(turn)) * size, turn, l * size, 0.0026 * size, 0.2, 0.1, true);
  }
  return cells;
}

/** A bandage's pattern: x round the limb (radians, the middle of its outside at 0) and y down it (metres). */
function bandageCells(p: Patch, lod: number, random: () => number): Cell[] {
  // (narrower round a head, over the brows and under the crown)
  const cells: Cell[] = [], n = STEPS[lod], size = (p.size ?? 1) * (p.where === 'head' ? 0.8 : 1), turns = [3, 3, 2, 1][lod], tall = 0.072 * size;
  /** So far down at an angle, and so high, from one edge to the next: the strips lie side by side, and nothing under another. */
  const strips: { y: number; high: number; look: Look }[][] = [], leans = Array.from({ length: turns + 1 }, () => [(random() - 0.5) * (turns > 1 ? 0.012 : 0.004) * size, random() * TAU]);
  for (let t = 0; t < turns; t++) {
    // (each turn covers the upper edge of the one under it; its own lower edge is folded and dark, and by that they are told apart)
    const y = (k: number) => (k / turns - 0.5) * tall, lift = 0.0036 + (turns - 1 - t) * 0.0007;
    strips.push([...(t ? [] : [{ y: y(t), high: 0.0005, look: LINEN }]), { y: y(t) + (t ? 0 : tall * 0.045), high: lift, look: LINEN }, { y: y(t + 1) - tall * 0.04, high: lift, look: SEAM }, { y: y(t + 1), high: t + 1 < turns ? lift - 0.0012 : 0.0005, look: SEAM }]);
  }
  strips.forEach((turn, t) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU - Math.PI, b = ((i + 1) / n) * TAU - Math.PI;
      // (an edge between two turns leans as one)
      const at = (k: number, x: number) => { const [much, from] = leans[k > turn.length - 3 ? t + 1 : t]; return turn[k].y + much * Math.sin(x + from); };
      for (let k = 0; k + 1 < turn.length; k++) cells.push({ at: [[a, at(k, a), turn[k].high], [b, at(k, b), turn[k].high], [b, at(k + 1, b), turn[k + 1].high], [a, at(k + 1, a), turn[k + 1].high]], look: turn[k].look });
    }
  });
  if (p.bleeds) {
    const m = CORNERS[lod], round: [number, number][] = [];
    for (let i = 0; i < m; i++) { const a = (i / m) * TAU, k = 1 + (random() - 0.5) * 0.4; round.push([Math.cos(a) * 0.36 * k, (Math.sin(a) * 0.017 * k + 0.002) * size]); }
    for (let i = 0; i < m; i++) { const a = round[i], b = round[(i + 1) % m]; if (i % 2 === 0) { const c = round[(i + 2) % m]; cells.push({ at: [[0, 0, 0.0062], [a[0], a[1], 0.0058], [b[0], b[1], 0.0058], [c[0], c[1], 0.0058]], look: SPOT }); } }
  }
  return cells;
}

/** Where on another body than a person's a patch may be, each side by itself; metres, in the figure as it was made. */
export interface PatchPlace {
  where: PatchSite;
  side: 'L' | 'R';
  /** Inside, behind the middle of it; which way the blood runs there, as long as `along` counts; and which way it looks out. */
  mid: V;
  down: V;
  out: V;
  /** What a bandage goes round, where that is not `down`. */
  round?: V;
  /** The bones whose surface it may lie on, by their numbers; and how far from the middle that may be. */
  on: number[];
  reach: number;
}
/** What a patch is laid on: one level of a figure as it was made, with what a build says of itself. */
export interface Ground extends Pick<GameData, 'K' | 'faceted' | 'white' | 'tone'> {
  /** The figure, and its face where that moves. */
  meshes: GameArrays[];
  /** Which of their vertices are skin (`bareOf`): a wound in anything else is a tear in it as well. */
  bare: Uint8Array[];
  /** Where each bone turns, three numbers a bone, in metres. */
  joints: ArrayLike<number>;
  /** Of an animal: its own places, in place of a person's joints. */
  places?: PatchPlace[];
  lod: number;
}

/** Which vertices of a mesh of a build are skin. */
export function bareOf(a: GameArrays, skin: number | undefined): Uint8Array {
  const out = new Uint8Array(a.position.length / 3);
  if (a.inkId && skin !== undefined) for (let v = 0; v < out.length; v++) out[v] = a.inkId[v] % 128 === skin ? 1 : 0;
  for (let k = 0; k < (a.bare?.length ?? 0); k += 2) out.fill(1, a.bare![k], a.bare![k] + a.bare![k + 1]);
  return out;
}

/** What is made of some patches: a mesh for each of the ground's, null where nothing lies on it, and which of the patches found nothing to lie on: a limb that is missing. */
export interface Patched { meshes: (GameArrays | null)[]; missed: number[] }

type Out = { pos: number[]; nor: number[]; uv: number[]; ink: number[]; col: number[]; si: number[]; sw: number[]; idx: number[]; at: Map<string, number>; laid: Record<'shapes' | 'turns' | 'tints', Map<string, number[]>> };

/** Triangles in a plane, each corner with how high it is: which of them lie under others. */
class Grid {
  private static readonly N = 12;
  private bins: number[][] = Array.from({ length: Grid.N * Grid.N }, () => []);
  constructor(private all: V[][], private x0: number, private x1: number, private y0: number, private y1: number) {
    all.forEach((t, i) => {
      const [ax, bx] = this.span(t, 0), [ay, by] = this.span(t, 1);
      for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) this.bins[y * Grid.N + x].push(i);
    });
  }
  private bin(v: number, k: number): number {
    const lo = k ? this.y0 : this.x0, hi = k ? this.y1 : this.x1;
    return Math.max(0, Math.min(Grid.N - 1, Math.floor(((v - lo) / (hi - lo)) * Grid.N)));
  }
  private span(t: V[], k: number): [number, number] {
    return [this.bin(Math.min(t[0][k], t[1][k], t[2][k]), k), this.bin(Math.max(t[0][k], t[1][k], t[2][k]), k)];
  }
  /** Whether this one is under others all over: at its middle, near each corner and where the pattern is, by more than two millimetres. */
  covered(i: number): boolean {
    const [a, b, c] = this.all[i], under = (x: number, y: number, z: number): boolean => this.bins[this.bin(y, 1) * Grid.N + this.bin(x, 0)].some((k) => k !== i && above(this.all[k], x, y, z + 0.002));
    let asked = 0;
    for (const [r, s, t] of [[1 / 3, 1 / 3, 1 / 3], [0.9, 0.05, 0.05], [0.05, 0.9, 0.05], [0.05, 0.05, 0.9]]) {
      const x = a[0] * r + b[0] * s + c[0] * t, y = a[1] * r + b[1] * s + c[1] * t, z = a[2] * r + b[2] * s + c[2] * t;
      // (what of it is past the pattern need not be hidden)
      if (x < this.x0 || x > this.x1 || y < this.y0 || y > this.y1) continue;
      if (!under(x, y, z)) return false;
      asked++;
    }
    // (one that is larger than the pattern has it between its corners)
    for (let k = 0; k < 9; k++) {
      const x = this.x0 + ((this.x1 - this.x0) * ((k % 3) + 0.5)) / 3, y = this.y0 + ((this.y1 - this.y0) * (Math.floor(k / 3) + 0.5)) / 3, z = heightOf(this.all[i], x, y);
      if (z === undefined) continue;
      if (!under(x, y, z)) return false;
      asked++;
    }
    return asked > 0;
  }
}
/** How high a triangle is over a point of the plane, if it is there. */
function heightOf([a, b, c]: V[], x: number, y: number): number | undefined {
  const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
  if (Math.abs(area) < 1e-12) return undefined;
  const s = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / area, t = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / area;
  return s >= 0 && t >= 0 && s + t <= 1 ? a[2] + (b[2] - a[2]) * s + (c[2] - a[2]) * t : undefined;
}
function above(at: V[], x: number, y: number, z: number): boolean {
  const h = heightOf(at, x, y);
  return h !== undefined && h > z;
}

/** Lay these on a level of a figure. */
export function layPatches(ground: Ground, patches: Patch[]): Patched {
  const { K, joints, lod, faceted = false } = ground, missed: number[] = [];
  const outs = ground.meshes.map((): Out => ({ pos: [], nor: [], uv: [], ink: [], col: [], si: [], sw: [], idx: [], at: new Map(), laid: { shapes: new Map(), turns: new Map(), tints: new Map() } }));
  // which bone each corner hangs on most
  const mostly = ground.meshes.map((m) => Uint8Array.from({ length: m.position.length / 3 }, (_, v) => { let b = 0; for (let k = 1; k < 4; k++) if (m.skinWeight[v * 4 + k] > m.skinWeight[v * 4 + b]) b = k; return m.skinIndex[v * 4 + b]; }));
  const skin = ground.tone ? of(ground.tone[0] * 0.85, ground.tone[1] * 0.85, ground.tone[2] * 0.85) : of(0.4, 0.22, 0.15);
  // linen is a surface of its own, and has a line round it
  let linen = 0;
  for (const m of ground.meshes) if (m.inkId) for (const x of m.inkId) linen = Math.max(linen, (x & 127) + 1);
  patches.forEach((p, number) => {
    const own = ground.places?.find((s) => s.where === p.where && s.side === (p.side ?? 'L'));
    if (ground.places && !own) return void missed.push(number);
    const site = SITES[p.where], right = p.side === 'R', way = right ? -1 : 1, random = rng((p.seed ?? 1) * 7919 + PATCH_SITES.indexOf(p.where) * 131 + (right ? 17 : 0));
    const name = (b: BoneName) => BONE_INDEX[right ? mirrorBone(b) : b], joint = (b: BoneName): V => { const i = name(b) * 3; return [joints[i], joints[i + 1], joints[i + 2]]; };
    const ring = p.what === 'bandage', from: V = own ? own.mid : joint(site.bone), to = !own && site.to ? joint(site.to) : null, long: V = own ? ((ring && own.round) || own.down) : to ? less(to, from) : [0, -0.2 * K, 0], down = unit(long), reach = own ? own.reach : site.reach * K;
    const add = site.add ?? [0, 0, 0], mid = own ? more(from, long, p.along ?? 0) : more([from[0] + (ring ? 0 : add[0] * way * K), from[1] + (add[1] + (ring && p.where === 'head' ? 0.014 : 0)) * K, from[2] + add[2] * K], long, site.at + (p.along ?? 0));
    const allowed = new Uint8Array(BONE_COUNT);
    if (own) for (const b of own.on) allowed[b] = 1;
    else for (const b of [...site.on, ...(ring ? [] : (site.loose ?? []))]) allowed[name(b)] = 1;
    // (a skirt has corners that go with the thigh as well as those that hang: what goes round the leg goes round it under the whole of that)
    const hangs = new Set<number>();
    if (!own && ring && site.loose === SKIRTS) ground.meshes.forEach((m, i) => m.inkId?.forEach((x, v) => { if (SKIRTS.some((b) => mostly[i][v] === BONE_INDEX[b] || mostly[i][v] === BONE_INDEX[mirrorBone(b)])) hangs.add(x & 127); }));
    // which way out: across the limb, turned about it
    const asked = unit(own ? own.out : [site.out[0] * way, site.out[1], site.out[2]]), flat = unit(more(asked, down, -dot(asked, down))), side = cross(down, flat), a = (p.round ?? 0) * DEG;
    const out = unit(more([flat[0] * Math.cos(a), flat[1] * Math.cos(a), flat[2] * Math.cos(a)], side, Math.sin(a) * (dot(side, [1, 0, 0]) < 0 ? -1 : 1)));

    const corner = (m: GameArrays, v: number): V => [m.position[v * 3], m.position[v * 3 + 1], m.position[v * 3 + 2]];
    const each = (visit: (m: GameArrays, i: number, t: number, a: V, b: V, c: V, n: V) => void) =>
      ground.meshes.forEach((m, i) => {
        for (let t = 0; t < m.index.length; t += 3) {
          const x = m.index[t], y = m.index[t + 1], z = m.index[t + 2];
          if (!allowed[mostly[i][x]] || !allowed[mostly[i][y]] || !allowed[mostly[i][z]] || (hangs.size && hangs.has(m.inkId![x] & 127))) continue;
          const a = corner(m, x), b = corner(m, y), c = corner(m, z), n = cross(less(b, a), less(c, a)), l = hyp(n[0], n[1], n[2]);
          if (l > 1e-12) visit(m, i, t, a, b, c, [n[0] / l, n[1] / l, n[2] / l]);
        }
      });
    // the outermost of the surface the way out goes through
    let far = -1, facing = out, cloth = false;
    // (a wound of the head is in the skin where there is any, and not in the brim of a hat that stands out before it)
    const onSkin = !ring && (p.where === 'head' || p.where === 'cheek');
    const find = (bare: boolean) => each((m, i, t, a, b, c, n) => {
      if (bare && !ground.bare[i][m.index[t]]) return;
      const d = dot(n, out);
      if (d < 0.05) return;
      const s = dot(n, less(a, mid)) / d;
      if (s <= far || s > reach) return;
      const q = more(mid, out, s);
      if (dot(cross(less(b, a), less(q, a)), n) < 0 || dot(cross(less(c, b), less(q, b)), n) < 0 || dot(cross(less(a, c), less(q, c)), n) < 0) return;
      (far = s), (facing = n), (cloth = !ground.bare[i][m.index[t]]);
    });
    if (onSkin) find(true);
    const bareOnly = far >= 0;
    if (!bareOnly) find(false);
    if (far < 0) return void missed.push(number);
    const cells = ring ? bandageCells(p, lod, random) : woundCells(p, cloth, skin, lod, random);
    const boxes = cells.map(({ at }) => [Math.min(...at.map((c) => c[0])), Math.max(...at.map((c) => c[0])), Math.min(...at.map((c) => c[1])), Math.max(...at.map((c) => c[1]))]);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const b of boxes) (x0 = Math.min(x0, b[0])), (x1 = Math.max(x1, b[1])), (y0 = Math.min(y0, b[2])), (y1 = Math.max(y1, b[3]));

    // a frame on the surface; or, for what goes round, one about the limb
    const hit = more(mid, out, far), up = unit(more(out, facing, 1)), across = unit(cross(up, down)), along = cross(across, up), about = cross(down, out);
    const place = (q: V): V => {
      if (!ring) { const d = less(q, hit); return [dot(d, across) / K, dot(d, along) / K, dot(d, up) / K]; }
      const d = less(q, mid), x = dot(d, out), y = dot(d, about);
      return [Math.atan2(y, x), dot(d, down) / K, hyp(x, y) / K];
    };
    /** What of the figure is under the pattern: its corners there, and how far out each is. */
    const under: { m: GameArrays; i: number; t: number; at: V[]; n: V }[] = [];
    each((m, i, t, a, b, c, n) => {
      const pa = place(a), pb = place(b), pc = place(c);
      if (Math.max(pa[1], pb[1], pc[1]) < y0 || Math.min(pa[1], pb[1], pc[1]) > y1) return;
      if (ring) {
        // (only what looks out from the limb; and one that lies over where the round begins is taken as it goes on past it)
        const r = less(more(more(a, b, 1), c, 1), [mid[0] * 3, mid[1] * 3, mid[2] * 3]), o = unit(more(r, down, -dot(r, down)));
        if (dot(n, o) < 0.1 || Math.min(pa[2], pb[2], pc[2]) * K > reach) return;
        for (const q of [pb, pc]) q[0] += q[0] - pa[0] > Math.PI ? -TAU : q[0] - pa[0] < -Math.PI ? TAU : 0;
        for (const turn of [-TAU, 0, TAU]) if (Math.max(pa[0], pb[0], pc[0]) + turn > x0 && Math.min(pa[0], pb[0], pc[0]) + turn < x1) under.push({ m, i, t, at: [pa, pb, pc].map((q): V => [q[0] + turn, q[1], q[2]]), n });
        return;
      }
      if (dot(n, up) < 0.15 || Math.max(pa[2], pb[2], pc[2]) < -0.06 || Math.min(pa[2], pb[2], pc[2]) > 0.05) return;
      if (Math.max(pa[0], pb[0], pc[0]) > x0 && Math.min(pa[0], pb[0], pc[0]) < x1) under.push({ m, i, t, at: [pa, pb, pc], n });
    });
    // what lies under another layer all over is not seen, and has nothing of it
    const hides = new Grid(under.map((u) => u.at), x0, x1, y0, y1);
    under.forEach((u, k) => { if (!(bareOnly && !ground.bare[u.i][u.m.index[u.t]]) && !hides.covered(k)) lay(u.m, u.i, u.t, u.at.flatMap((q) => [q[0], q[1]]), u.n); });

    /** What of the pattern is on this triangle of the figure, whose corners are at `w` in it. */
    function lay(m: GameArrays, i: number, t: number, w: number[], n: V) {
      const area = (w[2] - w[0]) * (w[5] - w[1]) - (w[4] - w[0]) * (w[3] - w[1]), o = outs[i], v = [m.index[t], m.index[t + 1], m.index[t + 2]];
      if (Math.abs(area) < 1e-12) return;
      const lx = Math.min(w[0], w[2], w[4]), hx = Math.max(w[0], w[2], w[4]), ly = Math.min(w[1], w[3], w[5]), hy = Math.max(w[1], w[3], w[5]);
      cells.forEach((cell, which) => {
        const box = boxes[which];
        if (box[0] >= hx || box[1] <= lx || box[2] >= hy || box[3] <= ly) return;
        // the cell's corners with how high each is, cut by the three sides of the figure's triangle
        let poly = cell.at;
        for (let e = 0; e < 6 && poly.length > 2; e += 2) {
          const ax = w[e], ay = w[e + 1], bx = w[(e + 2) % 6], by = w[(e + 3) % 6], from = poly;
          const inside = (p: V) => ((bx - ax) * (p[1] - ay) - (by - ay) * (p[0] - ax)) * (area < 0 ? -1 : 1);
          poly = [];
          for (let k = 0; k < from.length; k++) {
            const p0 = from[k], p1 = from[(k + 1) % from.length], d0 = inside(p0), d1 = inside(p1);
            if (d0 >= 0) poly.push(p0);
            if (d0 < 0 !== d1 < 0) { const s = d0 / (d0 - d1); poly.push([p0[0] + (p1[0] - p0[0]) * s, p0[1] + (p1[1] - p0[1]) * s, p0[2] + (p1[2] - p0[2]) * s]); }
          }
        }
        let room = 0;
        for (let k = 1; k + 1 < poly.length; k++) room += (poly[k][0] - poly[0][0]) * (poly[k + 1][1] - poly[0][1]) - (poly[k + 1][0] - poly[0][0]) * (poly[k][1] - poly[0][1]);
        if (poly.length < 3 || Math.abs(room) < 1e-9) return;
        // the same way round as the triangle it lies on
        if (room < 0 !== area < 0) poly.reverse();
        // (flat triangles that meet would part if each lifted what is on it its own way)
        const lift = (p: V): V | null => (!faceted ? null : !ring ? up : [0, 1, 2].map((k) => out[k] * Math.cos(p[0]) + about[k] * Math.sin(p[0])) as V);
        const at = poly.map((p) => {
          const s = ((p[0] - w[0]) * (w[5] - w[1]) - (w[4] - w[0]) * (p[1] - w[1])) / area, r = ((w[2] - w[0]) * (p[1] - w[1]) - (p[0] - w[0]) * (w[3] - w[1])) / area;
          return point(o, m, v, [1 - s - r, s, r], p[2] * CLEAR[lod] * K, cell.look, faceted ? -1 : which, lift(p), n);
        });
        if (faceted) for (let k = 1; k + 1 < at.length; k++) o.idx.push(facet(o, at[0], cell.look, m, v[0], n), at[k], at[k + 1]);
        else for (let k = 1; k + 1 < at.length; k++) if (at[0] !== at[k] && at[k] !== at[k + 1] && at[0] !== at[k + 1]) o.idx.push(at[0], at[k], at[k + 1]);
      });
    }
  });

  /** A corner on a triangle of the figure: so much of each of its three, and so high above it. */
  function point(o: Out, m: GameArrays, v: number[], s: V, high: number, look: Look, cell: number, lift: V | null, face: V): number {
    const mix = (from: ArrayLike<number>, per: number, k: number) => from[v[0] * per + k] * s[0] + from[v[1] * per + k] * s[1] + from[v[2] * per + k] * s[2];
    const nor = faceted ? face : unit([mix(m.normal, 3, 0), mix(m.normal, 3, 1), mix(m.normal, 3, 2)]);
    const pos = [0, 1, 2].map((k) => mix(m.position, 3, k) + (lift ?? nor)[k] * high);
    const u = look.own && ground.white ? ground.white[0] : m.uv ? mix(m.uv, 2, 0) : 0, w = look.own && ground.white ? ground.white[1] : m.uv ? mix(m.uv, 2, 1) : 0;
    // (one that is there already: of the same piece of the pattern, in the same place, and on the same spot of the picture)
    const key = [cell, ...pos.map((x) => Math.round(x * 20000)), Math.round(u * 8192), Math.round(w * 8192)].join(), had = o.at.get(key);
    if (had !== undefined) return had;
    const n = o.pos.length / 3;
    o.at.set(key, n), o.pos.push(...pos), o.nor.push(...nor);
    const per = m.color.length / (m.position.length / 3);
    for (let k = 0; k < 3; k++) o.col.push((mix(m.color, per, k) / 65535) * look.times[k] + look.plus[k]);
    o.uv.push(u, w);
    // (a wound is one with what it is in, and what is in it is no crease)
    const on = m.inkId ? m.inkId[v[0]] : 0;
    o.ink.push((look.ink ? Math.min(linen, 125) : on) | 128);
    // what it hangs on: the four that count for most of all that its three corners hang on
    const hangs: [number, number][] = [];
    for (let c = 0; c < 3; c++) for (let k = 0; k < 4; k++) {
      const much = m.skinWeight[v[c] * 4 + k] * s[c], b = m.skinIndex[v[c] * 4 + k], had = hangs.find((h) => h[0] === b);
      if (much > 0) had ? (had[1] += much) : hangs.push([b, much]);
    }
    hangs.sort((a, b) => b[1] - a[1] || a[0] - b[0]);
    const four = hangs.slice(0, 4), all = four.reduce((x, h) => x + h[1], 0), whole = four.map((h) => Math.round((h[1] / all) * 255));
    whole[0] += 255 - whole.reduce((x, y) => x + y, 0);
    for (let k = 0; k < 4; k++) o.si.push(four[k]?.[0] ?? 0), o.sw.push(whole[k] ?? 0);
    for (const what of ['shapes', 'turns', 'tints'] as const)
      for (const [name, by] of Object.entries(m[what] ?? {})) {
        const list = o.laid[what].get(name) ?? o.laid[what].set(name, []).get(name)!;
        for (let k = 0; k < 3; k++) list.push(mix(by, 3, k) * (what === 'tints' ? look.times[k] : 1));
      }
    return n;
  }
  /** Of flat triangles the first corner says what each is: one of its own, beside the first of the piece. */
  function facet(o: Out, like: number, look: Look, m: GameArrays, says: number, n: V): number {
    const at = o.pos.length / 3, own = look.own ? greyed(look.plus[0], look.plus[1], look.plus[2]) : ([0, 1, 2].map((k) => (m.color[says * 3 + k] / 65535) * look.times[k] + look.plus[k]) as V);
    for (let k = 0; k < 3; k++) o.pos.push(o.pos[like * 3 + k]), o.nor.push(n[k]), o.col.push(own[k]);
    for (let k = 0; k < 4; k++) o.si.push(o.si[like * 4 + k]), o.sw.push(o.sw[like * 4 + k]);
    o.uv.push(0, 0), o.ink.push(0);
    for (const what of ['shapes', 'turns', 'tints'] as const) for (const list of o.laid[what].values()) for (let k = 0; k < 3; k++) list.push(what === 'shapes' ? list[like * 3 + k] : 0);
    return at;
  }
  return {
    missed,
    meshes: outs.map((o, i): GameArrays | null => {
      if (!o.idx.length) return null;
      const by = (what: 'shapes' | 'turns' | 'tints') => { const list = [...o.laid[what]].map(([name, m]) => [name, new Float32Array(m)] as const).filter(([, m]) => m.some((x) => x !== 0)); return list.length ? Object.fromEntries(list) : null; };
      return {
        position: new Float32Array(o.pos), normal: new Float32Array(o.nor), uv: ground.meshes[i].uv ? new Float32Array(o.uv) : null, inkId: !faceted && ground.meshes[i].inkId ? new Uint8Array(o.ink) : null,
        color: Uint16Array.from(o.col, (c) => Math.max(0, Math.min(65535, Math.round(c * 65535)))), skinIndex: new Uint8Array(o.si), skinWeight: new Uint8Array(o.sw), index: o.pos.length / 3 > 65535 ? new Uint32Array(o.idx) : new Uint16Array(o.idx),
        shapes: by('shapes'), turns: by('turns'), tints: by('tints'),
      };
    }),
  };
}

/**
 * What somebody who is hurt, or badly hurt, has: patches for `layPatches`, the same for the same seed. Who is badly hurt has all
 * they had when they were hurt, and more: a game goes from the one to the other and nothing heals or moves.
 */
export function woundsOf(how: Hurt, options: { bleeds?: boolean; seed?: number } = {}): Patch[] {
  if (how === 'whole') return [];
  const { bleeds = false, seed = 1 } = options, random = rng(seed * 104729 + 11), side = (): 'L' | 'R' => (random() < 0.5 ? 'L' : 'R'), a = side(), b = side(), c = a === 'L' ? 'R' : 'L';
  const near = () => ({ along: (random() - 0.5) * 0.16, round: (random() - 0.5) * 24, size: 0.9 + random() * 0.3, seed: Math.floor(random() * 1000) + 1, bleeds });
  const hurt: Patch[] = [{ what: 'cut', where: 'upperArm', side: a, ...near() }, { what: random() < 0.5 ? 'cut' : 'graze', where: 'cheek', side: b, ...near(), size: 0.62 }, { what: 'cut', where: 'thigh', side: c, ...near() }, { what: 'graze', where: 'forearm', side: c, ...near() }];
  if (how === 'hurt') return hurt;
  return [...hurt, { what: 'gash', where: random() < 0.5 ? 'chest' : 'belly', side: c, ...near(), size: 1.2 }, { what: 'gash', where: 'side', side: a, ...near() }, { what: 'stab', where: 'shoulder', side: c, ...near(), size: 1.25 }, { what: 'gash', where: 'shin', side: a, ...near(), size: 0.85 }, { what: 'cut', where: 'head', side: a, ...near(), size: 0.75 }, { what: 'gash', where: 'back', side: b, ...near(), size: 1.1 }];
}
