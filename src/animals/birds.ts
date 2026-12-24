import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Skin } from '../core/bones';
import { addGrid, Sink, sweep } from '../core/builder';
import { sheet } from '../core/prims';
import { clamp, lerp, smoothstep, TAU } from '../core/math';
import { curve, Kit, v3 } from './kit';
import { cells, edge, RGB, Spot } from './paint';
import type { APose } from './pose';
import { Skel, V3, YZ } from './skel';
import type { ChannelLook } from './types';

/**
 * What all birds are made of. `species/chicken.ts` is a whole one; this is the way through:
 *
 * - `skeleton`: `bird(joints, ways, fans)`, the joints seen from its left side as it stands, about 1 unit big, the wing
 *   folded. `shapedBird` gives them other proportions by sliders. `ways` is how this kind goes about things (`BirdWays`):
 *   does the head bob, does it waddle, legs up or out behind in the air, how the stretched wing and its beat look.
 *   Bones of its own on the head: `s.bone('Comb', 'Head', at)`, and `dangle(s, { Comb: 0.8 })` has them swing in every clip.
 * - `flesh`: the trunk, neck and head as `f.tube`s and `f.ball`s in parts named `trunk`, `neck`, `head` (`trunk(k)` gives
 *   places in the trunk's own frame, whatever its stance), then `legs(k, …)`: parts `thigh`, `shank`, `toe`. A shank under
 *   0.7 of a cell is lost; `legs` makes it thicker from afar.
 * - `parts`, in this order: `k.eye` (at `k.j('LeftEye')`: the lid turns about that joint, and shuts beside an eye that is
 *   not on it); `beak`; `plumage` over the trunk, and again for the neck's hackles with a `kind` of their own; `tufts` for thighs, a head, feathered feet; `wing`; `tailFan` and long `feather`s along the Tail
 *   bones; `crest`; `claws`, `webs`; last of all `places(k)`, so that what is worn lies over the feathers.
 * - `paint`: `barb(p)` says which feather a place is on and where on it: `kind`, `i` along its row (the wing: 0 the
 *   shoulder, 0.5 the wrist, 1 the end; the tail: 0 the middle, 1 the outside), `v` from root to tip, `u` across. Bars, eyes,
 *   edges and a duck's mirror are ifs on these. `null` is bare skin or a lock: `scales` for the legs, `scallops` for
 *   feathers that are only painted. The small ones have vertices for an edge at `u` 0.65 and `v` 0.83.
 * - `channels: { ...BIRD_CHANNELS }`, which want the colours beak, beakTip, mouth, legs, claws.
 * - Clips: `plan: 'bird'` and `import '../clips/bird'` bring all of them; the words for its own are there and at the end
 *   of this file (`neckTo`, `beakTo`, `bow`), as `APose` cannot know them. Put its own through `alive({ … })`.
 * - Worn: `cloth` with a `hem`, `press` for the feathers under it, `ribbon` for a bow. The places are the usual ones with
 *   `girth` and `perch`.
 *
 * The feathers of the wing hang on five Quill bones, at the shoulder, the elbow, the wrist, half along the hand and at its
 * end, each feather between two of them: turning those opens the fan, there is nothing else to it. `long` of `wing()`
 * is their length at those five: a hen's end is short and round, a gull's long and pointed, an eagle's notched
 * (`notch: 0.5, tip: 0.3`). `fan()` does the same for a tail with its Fan bones.
 *
 * Triangles: a feather is 40 to 180, so a big bird of 90k has some 900. `gap` is what counts them. From afar (`detail`)
 * they get fewer and bigger by themselves.
 */
const DEG = Math.PI / 180;
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);

// ---- the skeleton ------------------------------------------------------------------------------------------------------------------------------
export const TOES = ['In', 'Mid', 'Out', 'Back'] as const;
export type ToeName = (typeof TOES)[number];

/** A bird's joints as it stands, seen from its left side, [y, z] each; `x` is how far out from the middle something is. */
export interface BirdJoints {
  /** The root in the middle of the trunk; the hips behind it, the chest ahead of it. The three on one line: that line is how steeply the trunk is carried. */
  body: YZ;
  hips: YZ;
  chest: YZ;
  /** From the root of the neck to just before the head: 3 for a sparrow, 6 or more for a swan. */
  neck: YZ[];
  head: YZ;
  /** The hinge of the lower beak, and the tip of the beak. */
  jaw: YZ;
  beak: YZ;
  eye: V3;
  /** From the root of the tail to its end: one bone less than points. Two points for a tail that is one stiff fan; more for a train or sickles that swing. */
  tail: YZ[];
  /** The knee is up against the belly under the feathers, what looks like a knee bent backward is the hock. */
  leg: { x: number; foot?: number; hip: YZ; knee: YZ; hock: YZ; ball: YZ };
  /** Length and turn (degrees outward from ahead) of each toe. A parrot and an owl: Out at 140. An ostrich: only Mid and Out. */
  toes?: Partial<Record<ToeName, [number, number]>>;
  /**
   * The wing folded against the side, as the animal is modelled: the elbow behind, the wrist ahead again (the bend of the
   * wing at the breast), `tip` the end of the hand. `x` of the four. `lie`: how the feathers lie folded, degrees
   * (0 down, -90 back, -180 up) at the shoulder, the elbow, the wrist, half along the hand and at its end.
   */
  wing: { x: [number, number, number, number]; shoulder: YZ; elbow: YZ; wrist: YZ; tip: YZ; lie?: Five };
}
type Five = [number, number, number, number, number];

/** How a kind of bird goes about things, over what every one of them does: read by the clips. */
export interface BirdWays {
  /** How much of a step its head stays where it was over the ground (1: a hen, a pigeon; 0: a duck, a goose). */
  bob?: number;
  /** How much it rolls from side to side as it walks (1 a hen's; 4 a duck's, a penguin's). */
  waddle?: number;
  /** In the air: legs drawn up into the feathers or stretched out behind; the neck out ahead (1) or laid back (0: a heron, an owl). */
  legs?: 'up' | 'behind';
  neck?: number;
  /**
   * The wing stretched, seen from above, degrees (0 straight out, 90 ahead, -90 straight back): the three bones, and the
   * feathers at the shoulder, the elbow, the wrist, half along the hand and at its end. A falcon's hand points back
   * (-40) and its last feathers with it; an eagle's fingers open wide.
   */
  open?: { arm?: number; fore?: number; hand?: number; quills?: Five };
  /** A wing beat: how far up and down (degrees), how much the wing folds on its way up (0 to 1), how many a second. */
  beat?: { up?: number; down?: number; fold?: number; rate?: number };
  /** The wings held a little away from the body as it stands, degrees. */
  droop?: number;
  /** The tail's fan as it flies, degrees added to each side of it. */
  fan?: number;
}
export interface BirdInfo {
  joints: BirdJoints;
  ways: Required<Omit<BirdWays, 'open' | 'beat'>> & { open: { arm: number; fore: number; hand: number; quills: Five }; beat: { up: number; down: number; fold: number; rate: number } };
  /** The tip of the beak as it stands, and how far the trunk is carried up from level, degrees. */
  beak: V3;
  slope: number;
  /** How the bones and the feathers of the wing lie at rest, degrees as `lie`. */
  rest: { arm: number; fore: number; hand: number; quills: Five };
  /** Fan bones on each side of the tail; how far its two halves are folded down like a roof, degrees (`tail` in `parts` sets it). */
  fans: number;
  tent: number;
  /** Things that shake when the head does, and how much (`dangle`). */
  loose: Record<string, number>;
}
const INFO = new WeakMap<Skel, BirdInfo>();
/** What the clips and the feathers want to know of a bird's skeleton. */
export const birdOf = (s: Skel): BirdInfo => {
  const i = INFO.get(s);
  if (!i) throw new Error('not a skeleton that bird() made');
  return i;
};
/** Bones of its own (a comb, wattles, a crest: added with `s.bone` or `s.pair`) that swing after the head by themselves in every clip; a pair without its side. */
export function dangle(s: Skel, bones: Record<string, number>): Skel {
  Object.assign(birdOf(s).loose, bones);
  return s;
}
export const QUILLS = [1, 2, 3, 4, 5].map((n) => `Quill${n}`);
const angleOf = ([y0, z0]: YZ, [y1, z1]: YZ): number => Math.atan2(z1 - z0, -(y1 - y0)) / DEG;

/**
 * The skeleton of a bird: Body, Hips, Chest, Neck1…, Head, Jaw, eyes and lids, Tail1… with `fans` pairs of Fan bones to
 * spread it by; two legs L and R (Thigh, Shin, Foot, Toe) with a bone and a tip for every toe (ToeMid, TipMid …); and
 * wings of Arm, Forearm, Hand and five Quill bones that open the feathers. About 60 bones.
 */
export function bird(q: BirdJoints, ways: BirdWays = {}, fans = 1): Skel {
  const s = new Skel(), mid = ([y, z]: YZ): V3 => [0, y, z];
  s.bone('Body', null, mid(q.body)).bone('Hips', 'Body', mid(q.hips)).bone('Chest', 'Body', mid(q.chest));
  const neck = q.neck.map((_, i) => `Neck${i + 1}`);
  neck.forEach((n, i) => s.bone(n, i ? neck[i - 1] : 'Chest', mid(q.neck[i])));
  s.bone('Head', neck[neck.length - 1] ?? 'Chest', mid(q.head)).bone('Jaw', 'Head', mid(q.jaw)).pair('Eye', 'Head', q.eye).pair('Lid', 'Head', q.eye);
  const tail = q.tail.slice(0, -1).map((_, i) => `Tail${i + 1}`);
  tail.forEach((n, i) => s.bone(n, i ? tail[i - 1] : 'Hips', mid(q.tail[i])));
  for (let i = 1; i <= fans; i++) s.pair(`Fan${i}`, 'Tail1', mid(q.tail[0]));
  const { leg: l, wing: w } = q, lx = (p: YZ) => lerp(l.x, l.foot ?? l.x, clamp((l.hip[0] - p[0]) / (l.hip[0] - l.ball[0]), 0, 1));
  for (const [n, up, p] of [['Thigh', 'Hips', l.hip], ['Shin', 'Thigh', l.knee], ['Foot', 'Shin', l.hock], ['Toe', 'Foot', l.ball]] as const) s.pair(n, up, [lx(p), ...p]);
  const [bx, by, bz] = s.j('LeftToe');
  for (const t of TOES) {
    const d = toesOf(q)[t];
    if (!d) continue;
    const at = (f: number, h: number): V3 => [bx + Math.sin(d[1] * DEG) * d[0] * f, by * h, bz + Math.cos(d[1] * DEG) * d[0] * f];
    s.pair(`Toe${t}`, 'Toe', at(0.12, 0.95)).pair(`Tip${t}`, `Toe${t}`, at(0.55, 0.85));
  }
  for (const [side, sg, id] of [['Left', 1, 'L'], ['Right', -1, 'R']] as const) s.legs.push({ id, side: sg, kind: 'hind', bones: ['Thigh', 'Shin', 'Foot'].map((n) => side + n), toe: side + 'Toe', fold: [0.85, 1], axis: [1, 0, 0] });
  const at = (n: number): V3 => { const p = [w.shoulder, w.elbow, w.wrist, w.tip][n]; return [w.x[n], ...p]; }, half: V3 = [(w.x[2] + w.x[3]) / 2, (w.wrist[0] + w.tip[0]) / 2, (w.wrist[1] + w.tip[1]) / 2];
  s.pair('Arm', 'Chest', at(0)).pair('Forearm', 'Arm', at(1)).pair('Hand', 'Forearm', at(2));
  s.pair('Quill1', 'Arm', at(0)).pair('Quill2', 'Forearm', at(1)).pair('Quill3', 'Hand', at(2)).pair('Quill4', 'Hand', half).pair('Quill5', 'Hand', at(3));
  s.roles = { front: ['Chest'], back: ['Hips'], neck, head: 'Head', jaw: 'Jaw', tail, ears: [], eye: 'Eye', lid: 'Lid', wing: ['Arm', 'Forearm', 'Hand'] };
  const slope = Math.atan2(q.chest[0] - q.hips[0], q.chest[1] - q.hips[1]) / DEG, back = -90 + slope, o = ways.open ?? {}, b = ways.beat ?? {};
  INFO.set(s, {
    joints: q, beak: mid(q.beak), slope, fans, tent: 0, loose: {},
    rest: { arm: angleOf(w.shoulder, w.elbow), fore: angleOf(w.elbow, w.wrist), hand: angleOf(w.wrist, w.tip), quills: w.lie ?? [back - 2, back + 3, back + 9, back + 12, back + 15] },
    ways: {
      bob: 1, waddle: 1, legs: 'up', neck: 1, droop: 0, fan: 30, ...ways,
      open: { arm: -24, fore: 24, hand: -14, quills: [-98, -94, -80, -52, -22], ...o },
      beat: { up: 58, down: 38, fold: 0.7, rate: 4, ...b },
    },
  });
  return s;
}
const toesOf = (q: BirdJoints): Partial<Record<ToeName, [number, number]>> => q.toes ?? { In: [0.095, -36], Mid: [0.125, -2], Out: [0.1, 34], Back: [0.055, 168] };

/**
 * The same joints with other proportions, as `shaped()` for four legs: `legs`, `trunk`, `neck`, `tail`, `wing`, `toes` on
 * lengths, `head` on its size with all that sits on it, `wide` on how far out the legs and the wings are, `stance` tips
 * the trunk up (degrees; a game cock, a penguin) with its neck, tail and wings on it.
 */
export function shapedBird(q: BirdJoints, k: { legs?: number; trunk?: number; neck?: number; tail?: number; wing?: number; toes?: number; head?: number; wide?: number; stance?: number }): BirdJoints {
  const { legs = 1, trunk = 1, neck = 1, tail = 1, wing = 1, toes = 1, head = 1, wide = 1, stance = 0 } = k, l = q.leg, up = (legs - 1) * (l.hip[0] - l.ball[0]), c = Math.cos(stance * DEG), s = Math.sin(stance * DEG);
  // about the hip, where the trunk is balanced
  const T = ([y, z]: YZ): YZ => { const a = y - l.hip[0], b = (z - l.hip[1]) * trunk; return [l.hip[0] + up + a * c + b * s, l.hip[1] + b * c - a * s]; };
  const grow = (p: YZ, from: YZ, to: YZ, by: number, turn = 0): YZ => { const a = (p[0] - from[0]) * by, b = (p[1] - from[1]) * by, C = Math.cos(turn), S = Math.sin(turn); return [to[0] + a * C + b * S, to[1] + b * C - a * S]; };
  const n0 = q.neck[0] ?? q.head, n1 = T(n0), N = (p: YZ) => grow(p, n0, n1, neck, stance * 0.45 * DEG), h1 = N(q.head), H = (p: YZ) => grow(p, q.head, h1, head), t1 = T(q.tail[0]), s1 = T(q.wing.shoulder), W = (p: YZ) => grow(p, q.wing.shoulder, s1, wing, stance * DEG);
  const L = ([y, z]: YZ): YZ => [l.ball[0] + (y - l.ball[0]) * legs, z];
  return {
    body: T(q.body), hips: T(q.hips), chest: T(q.chest), neck: q.neck.map(N), head: h1, jaw: H(q.jaw), beak: H(q.beak), eye: [q.eye[0] * head, ...H([q.eye[1], q.eye[2]])],
    tail: q.tail.map((p) => grow(p, q.tail[0], t1, tail, stance * DEG)),
    leg: { x: l.x * wide, foot: l.foot === undefined ? undefined : l.foot * wide, hip: L(l.hip), knee: L(l.knee), hock: L(l.hock), ball: l.ball },
    toes: Object.fromEntries(Object.entries(toesOf(q)).map(([n, d]) => [n, [d![0] * toes, d![1]]])),
    wing: { x: q.wing.x.map((x) => x * wide) as [number, number, number, number], shoulder: s1, elbow: W(q.wing.elbow), wrist: W(q.wing.wrist), tip: W(q.wing.tip), lie: q.wing.lie?.map((a) => a + stance) as Five | undefined },
  };
}
/** Points of the trunk in its own frame, whatever its stance: `x` to the side, `y` up from its axis, `z` along it from the root bone (ahead over 0), all times `scale`. */
export function trunk(k: Kit, scale = 1): (x: number, y: number, z: number) => V3 {
  const [, by, bz] = k.j('Body'), a = birdOf(k.skel).slope * DEG, c = Math.cos(a), s = Math.sin(a);
  return (x, y, z) => [x * scale, by + (y * c + z * s) * scale, bz + (z * c - y * s) * scale];
}

// ---- feathers ----------------------------------------------------------------------------------------------------------------------------------
/** One feather's place on the paint's table: which kind it is, how far along its row it is (0 to 1), how far along itself (0 the root, 1 the tip) and across (-1 to 1). */
export interface Barb {
  kind: string;
  i: number;
  v: number;
  u: number;
}
const BARBS = new Map<string, Barb>();
/** In `paint`: the feather a place is on, or null on the bare skin, a lid, a lock. The kinds are those given to `feather`: primary, secondary, tertial, covert, wing (the arm itself), tail, body, hackle, and a species' own. */
export function barb(p: Spot): Barb | null {
  if (!p.on || p.on[0] !== '~') return null;
  let b = BARBS.get(p.on);
  if (!b) {
    const [, kind, i, v, u] = p.on.split('~');
    BARBS.set(p.on, (b = { kind, i: +i, v: +v, u: +u }));
  }
  return b;
}
export interface FeatherOptions {
  /** From its root to its tip: two points for a straight one, more for a sickle or a train. */
  line: (V3 | Vector3)[];
  /** The way its upper side looks. */
  out: V3 | Vector3;
  /** Half its width. */
  wide: number;
  /** 0 a round end, 1 a long point. */
  tip?: number;
  /** How far its edges bend down from the shaft (share of its width), and how far it bends down along itself (share of its length). */
  cup?: number;
  droop?: number;
  /** From here on (0 to 1) it is only `slim` as wide: the fingers of an eagle's wing. */
  notch?: number;
  slim?: number;
  /** Bare up to its end, where it has its width: this share of it. */
  stalk?: number;
  /** How fine: 0 a covert, 1 a quill, 2 a long one of the tail with room for bars and an eye, 3 one that is bent (a sickle), 4 a narrow one there are many of (a hackle). */
  fine?: 0 | 1 | 2 | 3 | 4;
  skin: Skin | ((v: number) => Skin);
  i?: number;
  /** So much of the light comes from the skin under it (0.66 for what lies on the body: rows of them then read as one coat). */
  flat?: number;
}
const FINE = [
  { v: [0, 0.38, 0.66, 0.8, 0.86, 0.96, 1], u: [-1, -0.7, -0.6, 0.6, 0.7, 1] },
  { v: [0, 0.16, 0.3, 0.42, 0.54, 0.66, 0.78, 0.88, 0.95, 0.985, 1], u: [-1, -0.8, -0.13, 0, 0.13, 0.8, 1] },
  { v: [0, 0.09, 0.17, 0.25, 0.33, 0.41, 0.49, 0.57, 0.65, 0.73, 0.8, 0.87, 0.92, 0.96, 0.985, 1], u: [-1, -0.8, -0.13, 0, 0.13, 0.8, 1] },
  { v: Array.from({ length: 29 }, (_, i) => Math.sin(((i / 28) * Math.PI) / 2) * 0.4 + (i / 28) * 0.6), u: [-1, -0.8, -0.13, 0, 0.13, 0.8, 1] },
  { v: [0, 0.2, 0.32, 0.44, 0.56, 0.68, 0.8, 0.92, 1], u: [-1, -0.4, 0.4, 1] },
];
/** The same from afar (`detail` under 0.65): there are fewer of them then, and each is bigger. */
const COARSE = [
  { v: [0, 0.5, 0.8, 0.88, 1], u: [-1, -0.65, 0.65, 1] },
  { v: [0, 0.25, 0.5, 0.75, 0.93, 1], u: [-1, -0.7, 0, 0.7, 1] },
  { v: [0, 0.14, 0.28, 0.42, 0.56, 0.7, 0.84, 0.95, 1], u: [-1, -0.7, 0, 0.7, 1] },
  { v: Array.from({ length: 12 }, (_, i) => Math.sin(((i / 11) * Math.PI) / 2) * 0.4 + (i / 11) * 0.6), u: [-1, -0.7, 0, 0.7, 1] },
  { v: [0, 0.35, 0.65, 0.88, 1], u: [-1, 0, 1] },
];
/** How much further apart, and wider, feathers are at a kit's detail. */
const sparse = (k: Kit): number => 1 / Math.sqrt(clamp(k.detail, 0.3, 1));
/** One feather: a thin blade with a shaft, in the coat's colours, that `paint` is told all about (`barb`). */
export function feather(k: Kit, kind: string, o: FeatherOptions): void {
  const { v: vs, u: us } = (k.detail < 0.65 ? COARSE : FINE)[o.fine ?? 1], pts = o.line.map(v3), c = curve(pts), out0 = v3(o.out).normalize(), long = pts.reduce((a, p, i) => (i ? a + p.distanceTo(pts[i - 1]) : 0), 0), tip = o.tip ?? 0.2, nr = vs.length, nc = us.length;
  const P = new Float32Array(nr * nc * 3), H = new Float32Array(P.length), t = new Vector3(), side = new Vector3(), out = new Vector3(), p = new Vector3(), from = clamp(1 - (o.wide / long) * lerp(1.1, 5, tip), 0.12, 0.92), skins: Skin[] = [];
  vs.forEach((v, r) => {
    const q = c(v);
    t.copy(c(Math.min(1, v + 0.04))).sub(c(Math.max(0, v - 0.04))).normalize();
    side.crossVectors(out0, t).normalize();
    out.crossVectors(t, side);
    const e = clamp((v - from) / (1 - from), 0, 1), end = lerp(Math.sqrt(Math.max(0, 1 - e * e)), 1 - Math.pow(e, 1.35), tip), w = o.wide * lerp(0.5, 1, smoothstep(0, 0.3, v)) * Math.max(end, 0.02) * (o.notch !== undefined ? lerp(1, o.slim ?? 0.5, smoothstep(o.notch - 0.08, o.notch + 0.08, v)) : 1) * (o.stalk !== undefined ? lerp(o.stalk, 1, smoothstep(0.55, 0.75, v)) : 1);
    us.forEach((u, j) => {
      // (the edges of a round tip come back from it, or the end is cut square)
      p.copy(q).addScaledVector(side, u * w).addScaledVector(out, -(o.cup ?? 0.18) * w * u * u - (o.droop ?? 0) * long * v * v + (Math.abs(u) < 0.05 ? 0.05 * w : 0));
      const n = (r * nc + j) * 3;
      P.set([p.x, p.y, p.z], n);
      H.set([out.x, out.y, out.z], n);
    });
    skins.push(typeof o.skin === 'function' ? o.skin(v) : o.skin);
  });
  const s = k.sink('coat'), base = s.count;
  addGrid(s, nr, nc, P, (i) => skins[i], { hint: H });
  const flat = o.flat ?? 0;
  if (flat) for (let i = base; i < s.count; i++) { p.set(s.nor[i * 3], s.nor[i * 3 + 1], s.nor[i * 3 + 2]).multiplyScalar(1 - flat).addScaledVector(out0, flat).normalize(); s.nor[i * 3] = p.x; s.nor[i * 3 + 1] = p.y; s.nor[i * 3 + 2] = p.z; }
  const row = (o.i ?? 0).toFixed(3);
  for (let r = 0; r < nr; r++) for (let j = 0; j < nc; j++) k.tags.push({ sink: 'coat', from: base + r * nc + j, to: base + r * nc + j + 1, on: `~${kind}~${row}~${vs[r]}~${us[j]}`, at: null, tip: 1 });
}

/** Feathers laid in rows over the body, each over the next like tiles, tip to the tail. */
export interface PlumageOptions {
  /** A line inside the body the rows go round, from the head's end to the tail's. */
  line: V3[];
  /** From one row to the next, and from one feather to the next in a row. */
  gap: number;
  len: number;
  wide: number;
  kind?: string;
  tip?: number;
  /** How far the tips stand off (share of the length, 0.2). */
  rise?: number;
  /** How big a feather is at a place (1), 0 for none: under the wing, on the head. `s` is along the line. */
  where?: (q: { p: Vector3; n: Vector3; s: number; part: string }) => number;
  /** The way they lie (default: back along the trunk, and down over the breast). */
  way?: (p: Vector3, n: Vector3) => Vector3 | V3;
  fine?: 0 | 1 | 4;
  droop?: number;
  /** How far all of it is lifted off the skin: a cape that lies over the feathers of the breast. */
  lift?: number;
  /** The forms where a place that no row has come to gets a feather too (`trunk`, unless they have a `kind` of their own). */
  fill?: string[];
}
export function plumage(k: Kit, o: PlumageOptions): void {
  const c = curve(o.line.map(v3)), long = o.line.reduce((a, p, i) => (i ? a + v3(p).distanceTo(v3(o.line[i - 1])) : 0), 0), far = sparse(k), gap = o.gap * far, rows = Math.max(2, Math.round(long / gap)), slope = birdOf(k.skel).slope * DEG, back = new Vector3(0, -Math.sin(slope), -Math.cos(slope)).multiplyScalar(0.92).add(new Vector3(0, -0.42, 0));
  const near = new Map<string, Vector3[]>(), key = (x: number, y: number, z: number) => `${x},${y},${z}`, box = (p: Vector3) => [Math.floor(p.x / gap), Math.floor(p.y / gap), Math.floor(p.z / gap)] as const;
  let n = 0;
  const put = (p: Vector3, s: number, own?: string) => {
    const nn = k.flesh.normal(p.x, p.y, p.z, new Vector3(), undefined, true), { skin, form } = k.flesh.weigh(p.x, p.y, p.z, undefined, undefined, true), part = own ?? form?.part ?? '', much = o.where ? o.where({ p, n: nn, s, part }) : 1, b = key(...box(p));
    if (much <= 0) return;
    near.set(b, [...(near.get(b) ?? []), p]);
    const w = o.way ? v3(o.way(p, nn)) : back.clone().lerp(new Vector3(0, -1, 0), smoothstep(-0.1, 0.45, -nn.dot(back)));
    w.addScaledVector(nn, -w.dot(nn));
    if (w.lengthSq() < 1e-4) w.copy(Y).negate().addScaledVector(nn, nn.y);
    // (no two alike: a little shorter, a little askew)
    const v = 0.92 + 0.16 * wild(n), len = o.len * much * v * lerp(1, far, 0.5), dir = w.normalize().applyAxisAngle(nn, (wild(n + 0.5) - 0.5) * 0.2);
    feather(k, o.kind ?? 'body', { line: lies(k, p, nn, dir, len, len * (o.rise ?? 0.2), true, o.lift), out: nn, wide: o.wide * much * v * far, tip: o.tip ?? 0.1, cup: 0.12, droop: o.droop ?? 0, fine: o.fine ?? 0, skin: skin.slice(), i: s, flat: 0.62 });
    n++;
  };
  for (let r = 0; r <= rows; r++) {
    const s = r / rows, m = c(s), z = c(Math.min(1, s + 0.03)).sub(c(Math.max(0, s - 0.03))).normalize(), first = k.ring(m, z, 12), round = first.reduce((a, q, i) => a + q.p.distanceTo(first[(i + 1) % 12].p), 0), num = Math.max(5, Math.round(round / (gap * 1.05)));
    const up = new Vector3(0, 1, 0).addScaledVector(z, -z.y);
    if (up.lengthSq() < 1e-3) up.set(0, 0, 1).addScaledVector(z, -z.z);
    up.normalize();
    const x = new Vector3().crossVectors(up, z).normalize();
    for (let i = 0; i < num; i++) {
      const a = ((i + (r % 2 ? 0.5 : 0)) / num) * TAU, p = k.flesh.hit(m, up.clone().multiplyScalar(Math.cos(a)).addScaledVector(x, Math.sin(a)), 0.8, true);
      if (p) put(p, s);
    }
  }
  // what the rows have left bare: the front of the breast, a bulge between two of them
  const m = k.skinMesh!, fill = o.fill ?? (o.kind ? [] : ['trunk']), nv = m.pos.length / 3, line = Array.from({ length: 21 }, (_, i) => c(i / 20));
  if (fill.length) for (const i of Array.from({ length: nv }, (_, i) => i).sort((a, b) => wild(a) - wild(b))) {
    const f = k.flesh.forms[m.form[i]];
    if (f.group || !fill.includes(f.part) || m.dug[i]) continue;
    const p = new Vector3(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]), [a, b, d] = box(p);
    let free = true;
    for (let x = -1; x <= 1 && free; x++) for (let y = -1; y <= 1 && free; y++) for (let z = -1; z <= 1 && free; z++) if (near.get(key(a + x, b + y, d + z))?.some((q) => q.distanceTo(p) < gap * 0.86)) free = false;
    if (free) put(p, line.reduce((best, q, j) => (q.distanceTo(p) < line[best].distanceTo(p) ? j : best), 0) / 20, f.part);
  }
}
/** Feathers strewn over any of the skin, limbs too, as `Kit.shag` strews fur: thighs in their trousers, a feathered foot, a head. `where` says how big one is at a place (0: none). */
export function tufts(k: Kit, kind: string, where: (q: { x: number; y: number; z: number; part: string; s: number; round: number; n: Vector3 }) => number, o: { gap: number; len: number; wide: number; tip?: number; rise?: number; way: (p: Vector3, n: Vector3) => Vector3 | V3; fine?: 0 | 1 | 4; seed?: number }): void {
  const m = k.skinMesh!, nv = m.pos.length / 3, near = new Map<string, Vector3[]>(), far = sparse(k), gap = o.gap * far, key = (a: number, b: number, c: number) => `${a},${b},${c}`, order = Array.from({ length: nv }, (_, i) => i).sort((a, b) => wild(a + 13 * (o.seed ?? 0)) - wild(b + 13 * (o.seed ?? 0)));
  for (const i of order) {
    if (m.dug[i]) continue;
    const p = new Vector3(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]), n = new Vector3(m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2]), at = k.flesh.place(m.form[i], p.x, p.y, p.z), big = where({ x: p.x, y: p.y, z: p.z, part: at.part, s: at.s, round: at.round, n });
    if (big <= 0) continue;
    const [a, b, c] = [p.x, p.y, p.z].map((v) => Math.floor(v / gap));
    let free = true;
    for (let x = -1; x <= 1 && free; x++) for (let y = -1; y <= 1 && free; y++) for (let z = -1; z <= 1 && free; z++) if (near.get(key(a + x, b + y, c + z))?.some((q) => q.distanceTo(p) < gap)) free = false;
    if (!free) continue;
    near.set(key(a, b, c), [...(near.get(key(a, b, c)) ?? []), p]);
    const d = v3(o.way(p, n));
    d.addScaledVector(n, -d.dot(n));
    if (d.lengthSq() < 1e-5) continue;
    const v = big * (0.85 + 0.3 * wild(i)), len = o.len * v * lerp(1, far, 0.5), rise = o.rise ?? 0.2;
    feather(k, kind, { line: lies(k, p, n, d.normalize(), len, len * rise, false), out: n, wide: o.wide * v * far, tip: o.tip ?? 0.2, cup: 0.12, fine: o.fine ?? 0, skin: k.skinAt(p), i: at.s, flat: 0.62 });
  }
}
/** The line of a feather that lies on the body from `root` on, however that bends under it, its tip `rise` over it. */
function lies(k: Kit, root: Vector3, n: Vector3, dir: Vector3, len: number, rise: number, trunkOnly: boolean, lift = 0): Vector3[] {
  const out = [root.clone().addScaledVector(n, -0.004)], p = root.clone(), d = dir.clone(), m = n.clone();
  for (let i = 1; i <= 3; i++) {
    p.addScaledVector(d, len / 3);
    const off = k.flesh.at(p.x, p.y, p.z, undefined, trunkOnly);
    if (Math.abs(off) < len * 0.35) {
      k.flesh.normal(p.x, p.y, p.z, m, undefined, trunkOnly);
      p.addScaledVector(m, -off);
      d.addScaledVector(m, -d.dot(m)).normalize();
    }
    out.push(p.clone().addScaledVector(m, 0.006 + lift + rise * Math.pow(i / 3, 1.3)));
  }
  return out;
}
const wild = (n: number): number => { const s = Math.sin(n * 91.7 + 3.1) * 43758.5; return s - Math.floor(s); };

// ---- the wing ----------------------------------------------------------------------------------------------------------------------------------
export interface WingOptions {
  /** How many feathers on the hand, the forearm and the arm. */
  primaries?: number;
  secondaries?: number;
  tertials?: number;
  /** How long they are at the shoulder, the elbow, the wrist, half along the hand and at its end. The last one short is a round wing (a hen's), long a pointed one (a gull's). */
  long: Five;
  /** Half the width of a secondary; the primaries get narrower outward. */
  wide: number;
  /** The ends of the hand's feathers: 0 round, 1 pointed; and from where on they are fingers (an eagle: 0.45). */
  tip?: number;
  notch?: number;
  /** Rows of small feathers over their roots, and half as thick as the arm is. */
  coverts?: number;
  thick?: number;
  /** How far the feathers bend down towards their tips (0.08); how far over the joints' own `x` the wing lies. */
  camber?: number;
  off?: number;
}
/**
 * Both wings, folded against the body as the skeleton has them: feathers in rows on the bones, that open like a fan when
 * the clips stretch the arm (`wings()` in clips/bird.ts). Drawn as `primary`, `secondary`, `tertial`, `covert`,
 * `lesser`, `under` and `wing` (the arm itself).
 */
export function wing(k: Kit, o: WingOptions): void {
  const { rest } = birdOf(k.skel), far = sparse(k), few = (n: number) => Math.max(2, Math.round(n / far)), W = o.wide * far, np = few(o.primaries ?? 10), ns = few(o.secondaries ?? 11), nt = few(o.tertials ?? 4), thick = o.thick ?? 0.02, off = o.off ?? 0, camber = o.camber ?? 0.08, five = (a: number[], w: number) => { const i = Math.min(3, Math.floor(w)); return lerp(a[i], a[i + 1], w - i); };
  k.sides((s, side) => {
    const J = ['Arm', 'Forearm', 'Hand', 'Quill4', 'Quill5'].map((n) => v3(k.j(side + n)).add(new Vector3(off * s, 0, 0))), at = (w: number) => { const i = Math.min(3, Math.floor(w)); return J[i].clone().lerp(J[i + 1], w - i); };
    const skin = (w: number) => { const i = Math.min(3, Math.floor(w)), t = w - i; return k.skel.skin({ [side + QUILLS[i]]: 1 - t, ...(t ? { [side + QUILLS[i + 1]]: t } : {}) }); };
    // `w` is how far along the wing: 0 the shoulder, 1 the elbow, 2 the wrist, 4 the end of the hand; `lead` how far ahead of the bones the root is
    const put = (kind: string, w: number, len: number, wide: number, layer: number, lead: number, more: Partial<FeatherOptions> = {}, turn = 0) => {
      const a = (five(rest.quills, w) + turn) * DEG, d = new Vector3(0, -Math.cos(a), Math.sin(a)), r = at(w).add(new Vector3(layer * s, 0, 0)).addScaledVector(d, -lead);
      feather(k, kind, { line: [r, r.clone().addScaledVector(d, len)], out: [s, 0, 0], wide, droop: camber, i: w / 4, skin: skin(w), cup: 0.12, ...more });
    };
    const e = thick * 0.075;
    for (let i = 0; i < np; i++) { const t = i / (np - 1), w = 2.03 + 1.97 * t; put('primary', w, five(o.long, w), W * lerp(0.95, 0.72, t), (np - 1 - i) * e - thick * 0.6, thick * 0.3, { tip: (o.tip ?? 0.2) * lerp(0.4, 1, t), notch: o.notch !== undefined && t > 0.35 ? lerp(o.notch + 0.2, o.notch, t) : undefined, slim: 0.52 }); }
    for (let i = 0; i < ns; i++) { const t = i / (ns - 1), w = lerp(1.98, 1.04, t); put('secondary', w, five(o.long, w), W, (np + i) * e - thick * 0.6, thick * 0.3, { tip: 0.05 }); }
    for (let i = 0; i < nt; i++) { const t = (i + 0.6) / nt, w = 1 - 0.8 * t; put('tertial', w, five(o.long, w), W * 1.1, (np + ns + i) * e - thick * 0.6, thick * 0.2, { tip: 0.1 }); }
    // over their roots: a long row, a middle one, and small ones up to the edge; and one row under
    const rows = o.coverts ?? 3, top = (w: number) => (w < 2 ? (np + (2 - w) * ns) * e : ((4 - w) / 2) * np * e) - thick * 0.6;
    for (let r = 0; r < rows; r++) {
      const f = 0.52 * Math.pow(0.66, r), n = Math.round((np + ns + nt) * lerp(0.62, 0.8, r / Math.max(1, rows - 1)));
      for (let i = 0; i < n; i++) { const w = lerp(3.85, 0.12, (i + (r % 2) * 0.5) / n); put('covert', w, Math.min(five(o.long, w), o.long[2]) * f, W * (0.92 - 0.12 * r), top(w) + thick * (0.45 + 0.32 * r), thick * (0.5 + 0.75 * r), { tip: 0.05, fine: 0, droop: camber * 0.6 }); }
    }
    for (let i = 0, n = np + 4; i < n; i++) { const w = lerp(3.8, 0.3, i / (n - 1)); put('under', w, Math.min(five(o.long, w), o.long[2]) * 0.5, W * 0.95, -thick * 0.95, thick * 0.4, { tip: 0.05, fine: 0, droop: -camber * 0.5 }); }
    // the arm itself, flat, one piece to a bone, each round at its ends so that they turn on each other
    const S = k.sink('coat'), limb = (a: Vector3, b: Vector3, r0: number, r1: number, bone: string) => {
      const from = S.count, n = 8, cols = k.n(10), d = b.clone().sub(a), l = d.length(), y = d.clone().multiplyScalar(1 / l), z = new Vector3(s, 0, 0).addScaledVector(y, -y.x * s).normalize(), x = new Vector3().crossVectors(y, z), P = new Float32Array((n + 1) * cols * 3), H = new Float32Array(P.length), sk = k.on(side + bone);
      for (let i = 0; i <= n; i++) {
        const v = i / n, q = lerp(-r0, l + r1, 0.5 - 0.5 * Math.cos(Math.PI * v)), t = clamp(q / l, 0, 1), r = lerp(r0, r1, t), over = q < 0 ? -q / r0 : q > l ? (q - l) / r1 : 0, w = r * Math.sqrt(Math.max(0, 1 - over * over));
        for (let j = 0; j < cols; j++) { const g = (j / cols) * TAU, m = (i * cols + j) * 3, p = a.clone().addScaledVector(y, q).addScaledVector(x, Math.cos(g) * w).addScaledVector(z, Math.sin(g) * w * 0.62); P.set([p.x, p.y, p.z], m); H.set([x.x * Math.cos(g) + z.x * Math.sin(g), x.y * Math.cos(g) + z.y * Math.sin(g), x.z * Math.cos(g) + z.z * Math.sin(g)], m); }
      }
      addGrid(S, n + 1, cols, P, () => sk, { closed: true, hint: H });
      k.tags.push({ sink: 'coat', from, to: S.count, on: '~wing~0~0.3~0.4', at: null, tip: 1 });
    };
    limb(J[0], J[1], thick * 1.5, thick * 1.2, 'Arm');
    limb(J[1], J[2], thick * 1.2, thick * 1.1, 'Forearm');
    limb(J[2], J[4], thick * 1.1, thick * 0.7, 'Hand');
    // the skin between the arm and the forearm, with its own small feathers: it is the wing's leading edge when it is stretched
    const n = 6, m = 5, P = new Float32Array((n + 1) * (m + 1) * 3), H = new Float32Array(P.length), web = (f: number, t: number) => J[0].clone().lerp(J[1], f).lerp(J[2].clone().lerp(J[1], f), t), ws = (t: number) => k.skel.skin({ [side + 'Arm']: 1 - t, [side + 'Forearm']: t }), from = S.count;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const p = web((i / n) * 0.96, j / m); p.x += s * thick * 0.35; P.set([p.x, p.y, p.z], (i * (m + 1) + j) * 3); H.set([s, 0, 0], (i * (m + 1) + j) * 3); }
    addGrid(S, n + 1, m + 1, P, (_i, j) => ws(j / m), { hint: H });
    k.tags.push({ sink: 'coat', from, to: S.count, on: '~wing~0~0.3~0.4', at: null, tip: 1 });
    const small = o.long[2] * 0.24;
    for (let i = 0; i < 5; i++) for (const t of [0.06, 0.24, 0.42, 0.6, 0.78, 0.95]) {
      const p = web(i / 5.2 + (t * 10) % 2 * 0.04, t), a = rest.quills[1] * DEG, d = new Vector3(0, -Math.cos(a), Math.sin(a));
      p.x += s * (thick * 0.7 + top(1.5) * 0.7 + (5 - i) * e);
      const b = t < 0.5 ? smoothstep(0, 0.5, t) * 0.5 : 0.5 + 0.5 * smoothstep(0.5, 1, t);
      feather(k, 'lesser', { line: [p, p.clone().addScaledVector(d, small)], out: [s, 0, 0], wide: W * 0.72, tip: 0.05, fine: 0, droop: camber, cup: 0.2, i: t, skin: k.skel.skin({ [side + 'Arm']: 1 - b, [side + 'Forearm']: b }) });
    }
  });
}

// ---- the tail ----------------------------------------------------------------------------------------------------------------------------------
export interface TailOptions {
  /** How many feathers (12). */
  n?: number;
  /** How long: a number, or by how far out a feather is (0 the middle, 1 the outermost): a wedge, a fork, a square. */
  len: number | ((t: number) => number);
  wide: number;
  /** Degrees from the middle to the outermost as it is carried, and how far the two halves are folded down like a roof (0 flat, 80 a hen's). */
  open?: number;
  tent?: number;
  tip?: number;
  /** How far it bends down (over 0) or up along itself. */
  droop?: number;
  kind?: string;
  /** Rows of coverts over its root. */
  coverts?: number;
  fine?: 1 | 2;
  /** How far apart the roots are. */
  root?: number;
}
/** The tail: a fan of feathers on Tail1 and its Fan bones, which `fan()` in clips/bird.ts opens. A train is the same with long feathers; sickles are `feather`s of their own along the Tail bones. */
export function tailFan(k: Kit, o: TailOptions): void {
  const info = birdOf(k.skel), far = sparse(k), n = Math.max(3, Math.round((o.n ?? 12) / far)), tent = o.tent ?? 0, open = o.open ?? 14, a = v3(k.j('Tail1')), axis = v3(k.skel.roles.tail.length > 1 ? k.j('Tail2') : [0, ...info.joints.tail[1]]).sub(a).normalize(), N = new Vector3(0, -axis.z, axis.y), B = tent * DEG, root = o.root ?? o.wide * 1.2, W = o.wide * far;
  if ((o.kind ?? 'tail') === 'tail') info.tent = tent;
  const put = (kind: string, t: number, len: number, wide: number, lift: number, fine: 0 | 1 | 2, tip: number, droop: number) => {
    const s = t < 0 ? -1 : 1, m = Math.abs(t), b = B * smoothstep(0, 0.35, m), g = m * open * DEG, lat = new Vector3(s * Math.cos(b), 0, 0).addScaledVector(N, -Math.sin(b)), d = axis.clone().multiplyScalar(Math.cos(g)).addScaledVector(lat, Math.sin(g)), out = N.clone().multiplyScalar(Math.cos(b)).add(new Vector3(s * Math.sin(b), 0, 0));
    const p = a.clone().addScaledVector(axis, -0.02).addScaledVector(lat, m * root).addScaledVector(out, lift);
    const f = m * info.fans, i = Math.min(info.fans - 1, Math.floor(f)), w = f - i, side = s > 0 ? 'Left' : 'Right', skin = info.fans ? k.skel.skin({ [i ? `${side}Fan${i}` : 'Tail1']: 1 - w, [`${side}Fan${i + 1}`]: w }) : k.on('Tail1');
    feather(k, kind, { line: [p, p.clone().addScaledVector(d, len)], out, wide, tip, droop, fine, i: m, skin });
  };
  const len = (m: number) => (typeof o.len === 'number' ? o.len : o.len(m)), step = W * 0.05;
  for (let i = 0; i < n; i++) { const t = n > 1 ? (i / (n - 1)) * 2 - 1 : 0; put(o.kind ?? 'tail', t, len(Math.abs(t)), W, -Math.abs(t) * n * step * 0.5 + (i % 2) * 0.0004, o.fine ?? 1, o.tip ?? 0.1, o.droop ?? 0); }
  for (let r = 0; r < (o.coverts ?? 2); r++) for (const under of [0, 1]) { const c = Math.max(3, Math.round(n * 0.7) - r); for (let i = 0; i < c; i++) { const t = ((i + (r % 2) * 0.5) / (c - 0.5)) * 1.9 - 0.95; put(under ? 'undertail' : 'uppertail', t, len(Math.abs(t)) * (0.44 - 0.14 * r), W * 0.95, (under ? -1 : 1) * (0.006 + 0.005 * r) - Math.abs(t) * n * step * 0.5, 0, 0.1, under ? -0.05 : 0.05); } }
}

// ---- the crest ---------------------------------------------------------------------------------------------------------------------------------
export interface CrestOptions {
  /** Where it grows: from the front of the crown to the nape, places on or in the head. */
  from: V3;
  to: V3;
  len: number | ((t: number) => number);
  wide: number;
  n?: number;
  /** Which way the first and the last feather point, degrees: 0 ahead, 90 up, 180 back. A cockatoo's fan 50 to 150, a cardinal's peak 120 to 150, a heron's plumes 175 to 185. */
  lean?: [number, number];
  /** How far they stand out to the sides, degrees. */
  spread?: number;
  tip?: number;
  /** Bends down (over 0) or up and ahead on its way: a cockatoo's -0.25, a quail's 0.4. */
  droop?: number;
  /** Only so wide until its end, where it is all of it: a crane's, a peacock's little crown (0.2). */
  stalk?: number;
  kind?: string;
  /** The bone that moves it (`Crest`, if there is one, or the head): the front of the crest follows it more than the back, so that `p.turn('Crest', -40)` opens it. */
  bone?: string;
}
/** A crest in a row over the crown: a peak, a fan, a few long plumes (each half turned to a side, so that it reads from there as well as from the front). `globe` below is the round kind. Painted as `crest`. */
export function crest(k: Kit, o: CrestOptions): void {
  const n = o.n ?? 9, a = v3(o.from), b = v3(o.to), [l0, l1] = o.lean ?? [70, 150], bone = o.bone ?? (k.skel.has('Crest') ? 'Crest' : 'Head');
  for (let i = 0; i < n; i++) {
    const t = n > 1 ? i / (n - 1) : 0.5, side = ((i % 3) - 1) * (o.spread ?? 8) * DEG, up = lerp(l0, l1, t) * DEG, d = new Vector3(Math.sin(side), Math.sin(up) * Math.cos(side), Math.cos(up) * Math.cos(side)), out = new Vector3((i % 2 ? -1 : 1) * 0.8, -Math.cos(up) * 0.6, Math.sin(up) * 0.6), len = typeof o.len === 'number' ? o.len : o.len(t), root = a.clone().lerp(b, t).addScaledVector(d, -0.004), bend = o.droop ?? 0;
    const at = (v: number) => root.clone().addScaledVector(d, len * v).add(new Vector3(0, -bend * len * v * v * Math.max(0.3, -Math.cos(up)), -bend * len * v * v * Math.max(0, Math.sin(up)) * -0.6));
    const w = bone === 'Head' ? 0 : lerp(1, 0.35, t), skin = k.skel.skin({ Head: 1 - w, ...(w ? { [bone]: w } : {}) });
    feather(k, o.kind ?? 'crest', { line: [0, 0.25, 0.5, 0.75, 1].map(at), out, wide: o.wide, tip: o.tip ?? 0.3, fine: 1, cup: 0.3, skin, i: t, ...(o.stalk !== undefined ? { stalk: o.stalk } : {}) });
  }
}
/** A round crest: feathers from the crown out over the head on all sides, that leaves the face free. `at` its middle, `r` its size. */
export function globe(k: Kit, at: V3, r: number, wide: number, o: { n?: number; bone?: string; face?: number } = {}): void {
  const c = v3(at), skin = k.on(o.bone ?? (k.skel.has('Crest') ? 'Crest' : 'Head')), far = sparse(k), n = Math.round((o.n ?? 110) / (far * far));
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / n) * 1.45, a = i * 2.39996, q = Math.sqrt(Math.max(0, 1 - y * y)), d = new Vector3(Math.cos(a) * q, y, Math.sin(a) * q);
    // (the eyes see out from under it)
    if (d.z > 0.15 && d.y < (o.face ?? 0.3)) continue;
    const root = c.clone().addScaledVector(d, r * 0.62), way = d.clone().add(new Vector3(0, 0.05 - 0.5 * q, d.z > 0 ? 0 : -0.12)).normalize();
    feather(k, 'crest', { line: [root, root.clone().addScaledVector(d, r * 0.52).addScaledVector(way, r * 0.16), root.clone().addScaledVector(d, r * 0.7).addScaledVector(way, r * 0.62)], out: d, wide: wide * far, tip: 0.15, fine: 0, skin, i: i / n, flat: 0.55 });
  }
}

// ---- beaks -------------------------------------------------------------------------------------------------------------------------------------
/** The looks a bird's own channels have; spread them into the species' `channels`. The colours are its `colors` beak, legs, mouth … by name. */
export const BIRD_CHANNELS: Record<string, ChannelLook> = {
  beak: { kind: 'leather', color: 'beak' }, beakTip: { kind: 'leather', color: 'beakTip' }, mouth: { kind: 'skin', color: 'mouth' }, nostril: { kind: 'rubber', color: '#2b211c' }, web: { kind: 'leather', color: 'legs' }, claw: { kind: 'leather', color: 'claws' },
};
export interface BeakOptions {
  /** The middle of the line between its corners, on the middle line of the head. */
  at: V3;
  len: number;
  /** Half its width at the root; how high it is over the line of the lips there, and how deep under it. */
  wide: number;
  high: number;
  low: number;
  /** How the upper beak runs out: 1 a cone, 0.5 full to near its end and then round (a parrot, a duck). */
  full?: number;
  /** How far its end comes down over the lower one, in its own lengths (a hen 0.08, an eagle 0.35), and how far the whole of it bends down (a flamingo, a curlew) or up. */
  hook?: number;
  bend?: number;
  /** Wider towards the end: 0 no, 0.5 a duck, 2 a spoonbill. */
  spoon?: number;
  /** How long the lower one is (0.9), and from where on the ends have a colour of their own (`beakTip`). */
  lower?: number;
  tip?: number;
  nostril?: number;
}
/** The beak, shut as it stands (leave `jawOpen` out: `p.jaw(20)` opens it by 20 degrees): the upper half on the head, the lower on the Jaw, with a tongue. Give the skeleton's `beak` joint the place of its end. */
export function beak(k: Kit, o: BeakOptions): void {
  const { at: [, y0, z0], len, wide } = o, full = o.full ?? 0.8, hook = o.hook ?? 0.06, bend = o.bend ?? 0, spoon = o.spoon ?? 0, rows = 14, cols = 10;
  const W = (f: number) => wide * Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, f), 1 / full + 0.4)), full) * (1 + spoon * smoothstep(0.25, 0.8, f)), mid = (f: number) => y0 - len * bend * f * f;
  const half = (bone: 'Head' | 'Jaw', L: number, H: number, s: 1 | -1) => {
    const skin = k.on(bone), row = (f: number) => { const g = Math.max(0, f), h = H * Math.pow(Math.max(0, 1 - Math.pow(g, 1 / full + 0.5)), full * 0.9), drop = s > 0 ? hook * len * Math.pow(g, 4) : 0; return { z: z0 + L * f, y: mid(g * (L / len)) - drop, w: W(f) * (s > 0 ? 1 : 0.9), h: Math.max(h, 0.0004) + (s > 0 ? drop * 0.35 : 0) }; };
    const shell = (channel: string, a: number, b: number, n: number) => {
      const P = new Float32Array((n + 1) * (cols + 1) * 3), Hn = new Float32Array(P.length);
      for (let i = 0; i <= n; i++) { const f = lerp(a, b, Math.pow(i / n, 0.85)), r = row(f); for (let j = 0; j <= cols; j++) { const q = (j / cols) * Math.PI, m = (i * (cols + 1) + j) * 3, c = Math.cos(q); P.set([Math.sign(c) * Math.pow(Math.abs(c), 0.8) * r.w, r.y + s * Math.pow(Math.sin(q), 1.1) * r.h, r.z], m); Hn.set([c, s * Math.sin(q) + 0.001, 0.1], m); } }
      addGrid(k.sink(channel), n + 1, cols + 1, P, () => skin, { hint: Hn });
    };
    const tip = o.tip ?? 1;
    if (tip < 1) shell('beak', -0.25, tip, 9), shell('beakTip', tip, 1, 7);
    else shell('beak', -0.25, 1, rows);
    // what is seen when it opens
    const P = new Float32Array((rows + 1) * 5 * 3), Hn = new Float32Array(P.length);
    for (let i = 0; i <= rows; i++) { const r = row(lerp(-0.2, 0.97, i / rows)); for (let j = 0; j < 5; j++) { const u = j / 2 - 1; P.set([u * r.w * 0.94, r.y + s * (0.12 + 0.3 * (1 - u * u)) * r.h, r.z], (i * 5 + j) * 3); Hn.set([0, -s, 0], (i * 5 + j) * 3); } }
    addGrid(k.sink('mouth'), rows + 1, 5, P, () => skin, { hint: Hn });
  };
  half('Head', len, o.high, 1);
  half('Jaw', len * (o.lower ?? 0.9), o.low, -1);
  k.cord('tongue', [[0, y0 - o.low * 0.2, z0], [0, mid(0.35) - o.low * 0.1, z0 + len * 0.35], [0, mid(0.65) - o.low * 0.05, z0 + len * 0.65]], [o.low * 0.18, wide * 0.42], k.on('Jaw'));
  const ns = o.nostril ?? 0.26;
  if (ns > 0) k.sides((s) => k.bead('nostril', [s * W(ns) * 0.62, mid(ns) + o.high * 0.56 * (1 - ns * 0.6), z0 + len * ns], [wide * 0.12, o.high * 0.12, len * 0.075], k.on('Head'), { rows: 4, cols: 6 }));
}

// ---- legs and feet -----------------------------------------------------------------------------------------------------------------------------
export interface LegOptions {
  /** Half widths [side, fore and aft] of the thigh in its feathers where it leaves the body, and of its lower end. */
  thigh: [number, number];
  drum?: [number, number];
  /** Half widths of the scaly leg and of a toe. */
  shank: number;
  toe?: number;
  /** How far down feathers go: 0 to the hock, 1 to the toes (a silkie, a snowy owl). */
  boots?: number;
}
/** In `flesh`: both legs, from the thighs in their feathers (`thigh`) down the scaly leg (`shank`) to the toes (`toe`). */
export function legs(k: Kit, o: LegOptions): void {
  // (from afar the cells of the skin would be too big for a thing as thin as this: they grow more slowly, and the leg with them)
  k.flesh.cell *= Math.pow(clamp(k.detail, 0.2, 1), 0.3);
  const f = k.flesh, least = (0.66 * f.cell) / Math.min(1, k.detail), shank = Math.max(o.shank, least), toe = Math.max(o.toe ?? o.shank * 0.85, least * 0.62), drum = o.drum ?? [shank * 1.7, shank * 2], q = birdOf(k.skel).joints;
  f.both(() => f.limb('leg', 0.045, () => {
    const [h, n, c, b] = ['Thigh', 'Shin', 'Foot', 'Toe'].map((j) => v3(k.j('Left' + j))), m = n.clone().lerp(c, 0.55), low = n.clone().lerp(c, 0.86);
    f.tube({ part: 'thigh', bones: ['LeftThigh', 'LeftShin'], side: [1, 0, 0], k: 0.018, keys: [
      { p: [h.x, h.y - 0.02, h.z], r: o.thigh }, { p: [n.x, n.y + 0.02, n.z - 0.03], r: [o.thigh[0] * 0.92, o.thigh[1] * 0.86] }, { p: [m.x, m.y, m.z], r: [lerp(o.thigh[0], drum[0], 0.55), lerp(o.thigh[1], drum[1], 0.6)] }, { p: [low.x, low.y, low.z], r: drum },
    ] });
    // dry and scaly, thick at the joints
    f.tube({ part: 'shank', bones: ['LeftShin', 'LeftFoot', 'LeftToe'], side: [1, 0, 0], k: 0.01, keys: [
      { p: [low.x, low.y, low.z], r: shank * 1.02 }, { p: [c.x, c.y, c.z], r: [shank * 1.12, shank * 1.35] }, { p: [lerp(c.x, b.x, 0.3), lerp(c.y, b.y, 0.3), lerp(c.z, b.z, 0.3)], r: [shank * 0.9, shank * 1.05] },
      { p: [lerp(c.x, b.x, 0.75), lerp(c.y, b.y, 0.75), lerp(c.z, b.z, 0.75)], r: [shank * 0.92, shank * 1.05] }, { p: [b.x, Math.max(b.y, toe * 1.1) + toe * 0.3, b.z], r: [shank * 1.15, shank * 1.1] },
    ] });
    for (const t of TOES) {
      const d = toesOf(q)[t];
      if (!d) continue;
      const a = d[1] * DEG, on = (v: number, y: number): V3 => [b.x + Math.sin(a) * d[0] * v, y * toe, b.z + Math.cos(a) * d[0] * v];
      // (knuckles: a toe is a row of pads)
      f.tube({ part: 'toe', bones: ['LeftToe', `LeftToe${t}`, `LeftTip${t}`], side: [Math.cos(a), 0, -Math.sin(a)], k: 0.006, keys: [
        { p: on(0, 1.25), r: toe * 1.05 }, { p: on(0.28, 1.15), r: [toe * 1.02, toe * 1.08] }, { p: on(0.46, 1.0), r: [toe * 0.84, toe * 0.88] }, { p: on(0.64, 1.02), r: [toe * 0.95, toe * 0.98] }, { p: on(0.8, 0.86), r: [toe * 0.74, toe * 0.76] }, { p: on(0.93, 0.86), r: [toe * 0.78, toe * 0.8] },
      ] });
    }
  }));
  f.finer('y', 0, toe * 3.2, 2);
}
/** In `parts`: a claw on every toe, `len` long; `hook` 0.3 is a hen's, 1 an eagle's. */
export function claws(k: Kit, len: number, r: number, hook = 0.35): void {
  const q = birdOf(k.skel).joints;
  k.sides((s, side) => {
    const b = v3(k.j(side + 'Toe'));
    for (const t of TOES) {
      const d = toesOf(q)[t];
      if (!d) continue;
      const a = d[1] * DEG, w = new Vector3(Math.sin(a) * s, 0, Math.cos(a)), p = b.clone().addScaledVector(w, d[0] * 0.95).setY(r * 1.5);
      k.spike('claw', [p, p.clone().addScaledVector(w, len * 0.55).add(new Vector3(0, len * 0.2 * hook + r * 0.4, 0)), p.clone().addScaledVector(w, len).add(new Vector3(0, -len * 0.55 * hook, 0))], r, k.on(`${side}Tip${t}`), { steps: 6, cols: 7 });
    }
  });
}
/** In `parts`: the skin between the front toes of a swimmer, `deep` of the way to their ends (0.85), in the channel `web`. */
export function webs(k: Kit, deep = 0.85, thick = 0.004): void {
  const q = toesOf(birdOf(k.skel).joints);
  k.sides((s, side) => {
    const b = v3(k.j(side + 'Toe')), on = (t: ToeName, v: number): Vector3 => { const [l, a] = q[t]!; return new Vector3(b.x + s * Math.sin(a * DEG) * l * v, 0, b.z + Math.cos(a * DEG) * l * v); };
    const skin = (t: ToeName, v: number): Record<string, number> => { const w = smoothstep(0.05, 0.2, v), e = smoothstep(0.45, 0.65, v); return { [side + 'Toe']: 1 - w, [`${side}Toe${t}`]: w * (1 - e), [`${side}Tip${t}`]: w * e }; };
    for (const [A, B] of [['In', 'Mid'], ['Mid', 'Out']] as const) if (q[A] && q[B]) for (const top of [1, 0]) {
      const n = 8, m = 6, P = new Float32Array((n + 1) * (m + 1) * 3), H = new Float32Array(P.length), sk: Skin[] = [];
      for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
        // (its edge hangs in between two toes)
        const u = j / m, v = (i / n) * deep * (1 - 0.2 * 4 * u * (1 - u)), p = on(A, v).lerp(on(B, v), u), o = (i * (m + 1) + j) * 3, W: Record<string, number> = {};
        for (const [t, w] of [[A, 1 - u], [B, u]] as const) for (const [bone, x] of Object.entries(skin(t, v))) W[bone] = (W[bone] ?? 0) + x * w;
        P.set([p.x, 0.006 + top * thick + 0.004 * (1 - v), p.z], o);
        H.set([0, top ? 1 : -1, 0], o);
        sk.push(k.skel.skin(W));
      }
      addGrid(k.sink('web'), n + 1, m + 1, P, (i, j) => sk[i * (m + 1) + j], { hint: H });
    }
  });
}

// ---- paint -------------------------------------------------------------------------------------------------------------------------------------
/** Rows of feathers painted on the skin, for what has none of its own (a penguin, the head, a chick) and under those that have: [the dark rim of each, a number of its own 0 to 1, how far along it 0 to 1]. `lanes` is how many lie side by side from the back to the belly. */
export function scallops(p: Spot, size: number, lanes = 8, seed = 0): [number, number, number] {
  let best = 0, id = 0, v = 0;
  const y = p.along / (size * 0.8), a = ((90 - p.round) / 180) * lanes;
  // the row nearest the head lies over the next: the first whose tip comes this far
  for (let r = Math.floor(y) - 1; r <= Math.floor(y) + 1; r++) {
    const f = (y - r) / 1.6, x = a + (r & 1 ? 0.5 : 0), c = Math.round(x), u = Math.abs(x - c) * 2;
    if (f < 0 || f > 1) continue;
    const tip = 0.62 + 0.38 * Math.sqrt(Math.max(0, 1 - u * u));
    if (f > tip) continue;
    best = edge(f, tip - 0.13, 0.08);
    id = wild(r * 31.7 + c * 7.3 + seed + (p.side > 0 ? 0 : 0.37));
    v = f / tip;
    break;
  }
  return [best, id, v];
}
/** A scaly leg: broad plates across the front, small scales behind, a dark line between them. */
export function scales(p: Spot, skin: RGB, line: RGB, size = 0.018): void {
  p.set(skin);
  const front = p.part === 'toe' ? p.round > 5 : p.round > -15, f = p.along / size, d = Math.abs(f - Math.floor(f) - 0.5) * 2;
  if (front) p.mix(line, 0.75 * edge(d, 0.8, 0.14));
  else { const c = cells(p.x, p.y, p.z, size * 0.75, 3, 0.5); p.mix(line, 0.55 * (1 - edge(c.d2 - c.d, 0.12, 0.1))); }
}

// ---- places ------------------------------------------------------------------------------------------------------------------------------------
/**
 * Last of all in `parts`: what is worn from now on is laid over the feathers and not under them (`thick` how high they
 * lie on the trunk and on the neck), and the places `usual()` cannot find on two legs: `girth` (round the trunk behind
 * the breast, under the wings) and `perch` (between its feet).
 */
export function places(k: Kit, thick: [number, number] = [0.014, 0.014]): void {
  COATS.set(k, k.sink('coat'));
  const neck = k.skel.roles.neck, y1 = k.j('LeftShin')[1], a = v3(k.j(neck[0] ?? 'Chest')), b = v3(k.j('Head')), d = b.clone().sub(a), l = d.length() || 1;
  if (thick[0] || thick[1]) k.flesh.relief((x, y, z) => { const v = ((x * d.x + (y - a.y) * d.y + (z - a.z) * d.z) - 0) / (l * l); return smoothstep(y1 - 0.06, y1 + 0.02, y) * lerp(thick[0], thick[1], smoothstep(0, 0.3, v)) * (1 - smoothstep(0.62, 0.8, v)); }, Math.max(...thick));
  const c = v3(k.j('Body')), e = v3(k.j('Chest')), p = c.clone().lerp(e, 0.35), top = k.flesh.hit(p, Y, 1, true), low = k.flesh.hit(p, Y.clone().negate(), 1, true);
  if (top && low) p.y = (top.y + low.y) / 2;
  k.anchor('girth', { bone: 'Body', at: p, ahead: e.sub(c), r: (k.flesh.hit(p, X, 1, true) ?? p).x || 0.1 });
  k.anchor('perch', { bone: 'Body', at: [0, 0, k.j('LeftToe')[2]], r: 0.05 });
}

// ---- what is worn over feathers ----------------------------------------------------------------------------------------------------------------
const COATS = new WeakMap<Kit, Sink>();
export interface Seam {
  p: Vector3;
  skin: Skin;
}
/**
 * Cloth that is the skin itself, `off` out from what lies on it, wherever `where` is over 0 (in reference units, about how
 * far inside its edge a place is): it bends as the body does. Returns its edges, each a closed line, for `hem`. Holes for
 * the wings are a matter of `where`, as those for the legs.
 */
export function cloth(k: Kit, channel: string, off: number, where: (p: Vector3, part: string) => number): Seam[][] {
  const m = k.skinMesh!, nv = m.pos.length / 3, s = k.sink(channel), P = (i: number) => new Vector3(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]), N = (i: number) => new Vector3(m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2]);
  const f = Float32Array.from({ length: nv }, (_, i) => where(P(i), k.flesh.forms[m.form[i]].part) || 1e-7), made = new Map<number, number>(), out: Seam[] = [], next = new Map<number, number>();
  const put = (a: number, b: number): number => {
    const key = Math.min(a, b) * nv + Math.max(a, b);
    let i = made.get(key);
    if (i !== undefined) return i;
    const t = a === b ? 0 : f[a] / (f[a] - f[b]), p = P(a).lerp(P(b), t), n = N(a).lerp(N(b), t).normalize(), skin = k.on('Body').fill(0);
    for (let e = 0; e < 4; e++) (skin[m.si[a * 4 + e]] += (1 - t) * m.sw[a * 4 + e]), (skin[m.si[b * 4 + e]] += t * m.sw[b * 4 + e]);
    p.addScaledVector(n, off + Math.max(0, -k.flesh.at(p.x, p.y, p.z)));
    i = s.vertex(p, n, (Math.abs(n.x) > 0.55 ? p.y : p.x) * 5, p.z * 5, skin);
    made.set(key, i);
    out[i] = { p, skin };
    return i;
  };
  for (let t = 0; t < m.idx.length; t += 3) {
    const v = [m.idx[t], m.idx[t + 1], m.idx[t + 2]], poly: number[] = [], cut: number[] = [];
    for (let e = 0; e < 3; e++) {
      const a = v[e], b = v[(e + 1) % 3];
      if (f[a] > 0) poly.push(put(a, a));
      if (f[a] > 0 !== f[b] > 0) { const c = f[a] > 0 ? put(a, b) : put(b, a); poly.push(c); cut.push(f[a] > 0 ? c : -c - 1); }
    }
    for (let e = 1; e + 1 < poly.length; e++) s.idx.push(poly[0], poly[e], poly[e + 1]);
    if (cut.length === 2) next.set(cut.find((c) => c >= 0)!, -cut.find((c) => c < 0)! - 1);
  }
  const lines: Seam[][] = [];
  while (next.size) {
    const line: number[] = [];
    let i = next.keys().next().value as number;
    while (next.has(i)) { line.push(i); const n = next.get(i)!; next.delete(i); i = n; }
    if (line.length > 8) lines.push(line.map((l) => out[l]));
  }
  return lines;
}
/** The feathers of the body lie down flat wherever `where` is over 0, so that none comes through the cloth. */
export function press(k: Kit, where: (p: Vector3, part: string) => number, kinds = ['body', 'fluff', 'hackle', 'saddle']): void {
  const s = COATS.get(k), p = new Vector3(), n = new Vector3(), as = new Sink();
  if (s) for (const t of k.tags) if (t.sink === 'coat' && (t.on === 'lock' || kinds.includes(t.on.split('~')[1]))) for (let i = t.from; i < t.to; i++) {
    p.set(s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]);
    const d = k.flesh.at(p.x, p.y, p.z);
    if (where(p, k.flesh.weigh(p.x, p.y, p.z).form?.part ?? '') <= 0) continue;
    k.flesh.normal(p.x, p.y, p.z, n);
    p.addScaledVector(n, Math.min(0, -0.009 - d));
    s.pos[i * 3] = p.x; s.pos[i * 3 + 1] = p.y; s.pos[i * 3 + 2] = p.z;
    // (from here on it moves as the cloth over it does, not as its own root)
    const j = as.vertex(p, n, 0, 0, k.skinAt(p));
    for (let e = 0; e < 4; e++) (s.si[i * 4 + e] = as.si[j * 4 + e]), (s.sw[i * 4 + e] = as.sw[j * 4 + e]);
  }
}
/** A hem along an edge of `cloth`, evened out, `r` thick. */
export function hem(k: Kit, channel: string, line: Seam[], r: number | [number, number]): void {
  const n = line.length, w = Math.max(2, Math.round(n / 40)), pts = line.map((_, i) => { const m = new Vector3(); for (let d = -w; d <= w; d++) m.add(line[(i + d + n) % n].p); return m.multiplyScalar(1 / (2 * w + 1)); }), step = Math.max(1, Math.floor(n / 48)), pick = pts.map((_, i) => i).filter((i) => i % step === 0 && n - i >= step);
  sweep(k.sink(channel), pick.map((i) => pts[i]), typeof r === 'number' ? r : () => r, (_p, f) => line[pick[Math.round(f * pick.length) % pick.length]].skin, { closed: true, cols: 8 });
}
/** A bow of ribbon standing out along `n`: two loops, two ends and a knot, `size` from its middle to a loop's end. */
export function ribbon(k: Kit, channel: string, at: Vector3, n: Vector3, size: number, skin: Skin, ends = 0.9): void {
  const x = new Vector3(0, 1, 0).cross(n).normalize(), y = new Vector3().crossVectors(n, x).normalize();
  for (const s of [1, -1]) {
    for (const side of [1, -1]) sheet(k.sink(channel), 8, 8, (u, v, out) => {
      const a = u * 2 - 1, w = 0.2 + 0.42 * Math.pow(v, 0.7) - 0.1 * Math.pow(v, 6), deep = Math.sin(Math.PI * Math.min(1, v * 0.96 + 0.04)) * 0.17 * (1 - a * a * 0.7) + 0.035 * (v < 0.98 ? 1 : 0), fold = 0.035 * Math.cos(a * 7) * (1 - v * 0.6) * v * 2;
      out.copy(at).addScaledVector(x, s * size * (0.04 + v * (1 - 0.07 * a * a))).addScaledVector(y, (a * w + 0.12 * v) * size).addScaledVector(n, size * (0.12 + side * deep + fold));
    }, () => skin, n.clone().multiplyScalar(side));
    // (its ends are cut on the slant)
    if (ends) for (const side of [1, -1]) sheet(k.sink(channel), 8, 4, (u, v, out) => { const a = u * 2 - 1; out.copy(at).addScaledVector(x, s * size * (0.1 + 0.42 * v + a * (0.1 + 0.08 * v))).addScaledVector(y, -size * ends * (v * 1.05 + 0.14 * a * s * v)).addScaledVector(n, size * (0.07 + 0.06 * Math.sin(v * 5) + side * 0.012)); }, () => skin, n.clone().multiplyScalar(side));
  }
  k.bead(channel, at.clone().addScaledVector(n, size * 0.16), [size * 0.2, size * 0.23, size * 0.17], skin, { rows: 7, cols: 10, warp: (p) => { p.x *= 1 - 0.18 * Math.cos(p.y * 6); } });
}

// ---- what two legs need that four do not -------------------------------------------------------------------------------------------------------
const _a = new Quaternion(), _b = new Quaternion();
const turnTo = (up: number, left: number, tilt: number): Quaternion => new Quaternion().setFromAxisAngle(Y, left * DEG).multiply(_a.setFromAxisAngle(X, -up * DEG)).multiply(_b.setFromAxisAngle(Z, -tilt * DEG));
/** Where the chest is in a pose, before the ground has its say: the place and the turn of the bone the neck hangs on. */
export function chestOf(p: APose, L: number): { at: Vector3; q: Quaternion; root: Vector3; rootQ: Quaternion } {
  const s = p.skel, root = s.at[0].clone().add(new Vector3(p.x, p.y, p.z).multiplyScalar(L)), rootQ = turnTo(p.up, p.left, -p.roll).multiply(p.turns.get(s.names[0]) ?? new Quaternion());
  return { root, rootQ, at: s.at[s.index.Chest].clone().sub(s.at[0]).applyQuaternion(rootQ).add(root), q: rootQ.clone().multiply(p.turns.get('Chest') ?? new Quaternion()) };
}
export interface Gaze {
  up?: number;
  left?: number;
  tilt?: number;
}
/**
 * The head brought to a place by the neck, however long it is and whatever the trunk does: `to` is where the Head joint is
 * to be (reference units, the animal's own space: what is still in it is still over the ground), `look` how the head is
 * turned there against how it stands (degrees), `k` how much of all this. It takes the place of `p.neck` and `p.head`
 * said before it; what is said after adds to it. A neck that has more length than it needs lies in an S; `arch` 1 bends
 * it all downward (a grazing goose), -1 all backward (over the back). Left out, it goes by where the head looks.
 */
export function neckTo(p: APose, L: number, to: Vector3, look: Gaze & { arch?: number } = {}, k = 1): void {
  if (k <= 0) return;
  const s = p.skel, names = [...s.roles.neck, 'Head'], n = names.length - 1, { at, q } = chestOf(p, L), off = names.map((b, i) => s.at[s.index[b]].clone().sub(s.at[s.index[i ? names[i - 1] : 'Chest']]));
  const was = names.map((b) => p.turns.get(b)?.clone() ?? new Quaternion()), P0 = off[0].clone().applyQuaternion(q).add(at), head = P0.clone(), Q = q.clone();
  names.forEach((_, i) => { if (i) head.add(off[i].clone().applyQuaternion(Q)); Q.multiply(was[i]); });
  const face = Q.slerp(turnTo(look.up ?? 0, look.left ?? 0, look.tilt ?? 0), k), D = head.lerp(to, k).sub(P0), own = names.map(() => new Quaternion());
  if (!n) { p.turns.set('Head', q.clone().invert().multiply(face)); return; }
  // (one of two pieces bends to one side only, the one it is bent to as it stands, or it would go from one side to the other in a moment)
  // in the plane of the neck: how each piece lies at rest (0 up, 90 ahead) and how much each joint bends, `g` from straight (-1) over as it stands (0) to all it can (1)
  const long = off.slice(1).map((o) => Math.hypot(o.y, o.z)), rest = off.slice(1).map((o) => Math.atan2(o.z, o.y)), t = look.arch ?? (n === 2 ? Math.sign(rest[1] - rest[0]) || 1 : smoothstep(12, 60, -(look.up ?? 0)) - smoothstep(75, 140, Math.abs(look.left ?? 0))), m = n - 1, most = Math.min(118, lerp(400, 270, Math.abs(t)) / Math.max(1, m)) * DEG, wavy = Math.cos((Math.PI * 0.5) / Math.max(1, m)) || 1;
  const bent = (g: number): { y: number; z: number; a: number[] } => {
    let a = 0, y = 0, z = 0;
    const all = long.map((l, i) => {
      if (i) a += (rest[i] - rest[i - 1]) * (1 - Math.abs(t)) * (1 + Math.min(g, 0)) + Math.max(g, 0) * most * lerp((-Math.cos((Math.PI * (i - 0.5)) / m) / wavy) * (m > 1 ? 1 : -1), Math.sign(t), Math.abs(t));
      y += Math.cos(a) * l;
      z += Math.sin(a) * l;
      return a;
    });
    return { y, z, a: all };
  };
  let lo = -1, hi = 1;
  for (let i = 0; i < 22; i++) { const g = (lo + hi) / 2, c = bent(g); if (Math.hypot(c.y, c.z) > D.length()) lo = g; else hi = g; }
  const c = bent((lo + hi) / 2), end = Math.atan2(c.z, c.y), e = D.clone().normalize(), x = X.clone().applyQuaternion(q), F = new Quaternion();
  x.addScaledVector(e, -x.dot(e));
  if (x.lengthSq() < 1e-6) x.set(0, 0, -1).applyQuaternion(q);
  F.setFromRotationMatrix(new Matrix4().makeBasis(x.normalize(), e, new Vector3().crossVectors(x, e)));
  const W = c.a.map((a, i) => F.clone().multiply(new Quaternion().setFromAxisAngle(X, a - end - rest[i]))), axis = off.slice(1).map((o) => o.clone().setX(0).normalize());
  // the head's turn about the neck is shared out along it
  const r = W[n - 1].clone().invert().multiply(face), w0 = 2 * Math.atan2(r.x * axis[n - 1].x + r.y * axis[n - 1].y + r.z * axis[n - 1].z, r.w), w = w0 - TAU * Math.round(w0 / TAU), screw = w * (1 - smoothstep(2.5, 3.1, Math.abs(w)));
  W.forEach((v, i) => v.multiply(new Quaternion().setFromAxisAngle(axis[i], (screw * (i + 1)) / (n + 1))));
  const mix = smoothstep(0, 0.35, k);
  names.forEach((b, i) => { own[i].copy(i ? W[i - 1] : q).invert().multiply(i < n ? W[i] : face); p.turns.set(b, was[i].slerp(own[i], mix).normalize()); });
}
/** Where the Head joint is when the trunk stands as modelled, moved: up, ahead and to the left, in neck lengths. */
export function headAt(p: APose, o: { up?: number; ahead?: number; left?: number } = {}): Vector3 {
  const s = p.skel, N = neckLength(s);
  return s.at[s.index.Head].clone().add(new Vector3((o.left ?? 0) * N, (o.up ?? 0) * N, (o.ahead ?? 0) * N));
}
export const neckLength = (s: Skel): number => { const l = [...s.roles.neck, 'Head'].map((b) => s.at[s.index[b]]); return l.reduce((a, q, i) => (i ? a + q.distanceTo(l[i - 1]) : 0), 0); };
/** The trunk tipped down (degrees) about the hips and let down (leg lengths), its weight kept over the feet. */
export function bow(p: APose, L: number, down: number, sink = 0): void {
  const s = p.skel, hip = s.at[s.index.LeftThigh], y = (hip.y - s.at[0].y) / L, z = (hip.z - s.at[0].z) / L, c = Math.cos(down * DEG), n = Math.sin(down * DEG);
  p.up -= down;
  p.y += y - (y * c - z * n) - sink;
  p.z += z - (z * c + y * n) - 0.34 * n;
}
/**
 * The end of the beak brought down to `over` leg lengths above the ground, `k` of the way, the beak pointing `pitch`
 * degrees down: the neck does what it can, and where it is too short the trunk is tipped forward on its hips and then
 * let down between the legs. `ahead` is how far before its neck it eats (0 to 1), `left` to which side (leg lengths).
 */
export function beakTo(p: APose, L: number, k: number, over = 0, pitch = 62, o: { ahead?: number; left?: number; look?: number } = {}): void {
  if (k <= 0) return;
  const s = p.skel, { beak } = birdOf(s), tip = new Vector3(...beak).sub(s.at[s.index.Head]), look = turnTo(-pitch, o.look ?? 0, 0), hang = tip.applyQuaternion(look), N = neckLength(s) * 0.93, first = s.index[s.roles.neck[0] ?? 'Head'];
  const saved = { y: p.y, z: p.z, up: p.up }, y = over * L - hang.y, reach = (d: number, sink: number) => {
    Object.assign(p, saved);
    bow(p, L, d, sink);
    const c = chestOf(p, L), a = s.at[first].clone().sub(s.at[s.index.Chest]).applyQuaternion(c.q).add(c.at);
    return { a, dy: a.y - y };
  };
  let d = 0, sink = 0, r = reach(0, 0);
  while (r.dy > N * 0.94 && d < 62) r = reach((d += 3), 0);
  while (r.dy > N * 0.94 && sink < 0.45) r = reach(d, (sink += 0.03));
  const dz = Math.sqrt(Math.max(0, N * N - r.dy * r.dy)) * (o.ahead ?? 0.8), to = new Vector3(r.a.x + (o.left ?? 0) * L, y, r.a.z + Math.max(dz, N * 0.12));
  reach(d * k, sink * k);
  neckTo(p, L, to, { up: -pitch, left: o.look ?? 0 }, k);
}
