import { Quaternion, Vector3 } from 'three';
import type { Skin } from '../core/bones';
import { addGrid, Sink, sweep } from '../core/builder';
import { clamp, hash, lerp, smoothstep, TAU } from '../core/math';
import type { TubeKey } from './flesh';
import type { Gait } from './gait';
import { curve, Kit, v3 } from './kit';
import { cells, edge, noise, Spot } from './paint';
import type { APose } from './pose';
import { Skel, V3, YZ } from './skel';

/**
 * What everything on six, eight or ten legs is made of. `species/spider.ts`, `crab.ts` and `beetle.ts` are whole ones; this
 * is the way through:
 *
 * - `skeleton`: `crawler(joints, ways)`: joints of the left side, about 1 unit big; `onLegs` puts them on longer legs. Bones:
 *   Body (the root, which the legs hang on), Chest (a forebody of its own: a beetle's, a mantis'), Head, Abdomen, Abdomen2 …,
 *   Tail1 …; in pairs Stalk, Eye, Lid, Jaw and Fang, Palp1 …, Feeler1 …, Case, Wing and WingTip, Hind and HindTip; each leg
 *   Femur1, Tibia1, Foot1, Tip1, numbered from the front; pincers Arm, Forearm, Wrist, Claw, Finger. A leg is said as `{ hip,
 *   way, knee, ankle, foot }`: which way it goes from above, how far out and how high its joints are, knees high. The solver
 *   knows legs as L1, R1, L2 … and pincers as LA, RA; 'F' is the pincers or else the first legs, 'H' the last. `ways` is how
 *   this kind goes about things: what of a turn the head does, whether it walks sideways, how wings, cases and pincers open.
 * - `flesh`: the trunk in `f.tube`s and `f.ball`s of its own (plates by `f.crease` and `f.relief`), then `legs(k, (i) => look)`
 *   with a look of `LEGS` changed as it needs (`{ ...LEGS.insect, r: 0.03 }`), and `pincers`. `f.cell` near 0.011. **A tube
 *   has to be longer than it is wide and about as high below its line as above it**, or it comes out in steps, is slow, and
 *   legs beside it take its colour: lay a broad body across (`side: [0, 0, 1]`), or use balls.
 * - `parts`: `k.eye` for the pair that looks at you, `orb` for the others; `bristles` (12 triangles each; `k.shag` for soft fur),
 *   `feelers`, `spines`, `tips`, `wingCases` (two shells that make a dome and open; `caseSpot` in `paint`), `wing` (glass with
 *   veins, or painted: `on: 'wing'`, `wingAt` in `paint`). **Last of all `places(k)`**: it measures the trunk for the clips and
 *   puts the anchors. What is no flesh and may touch the ground (a snail's house) adds its points to `crawlerOf(skel).probes`.
 * - `paint`: `legOf(p)` says which leg and which piece of it a place is on, `gloss(p)` is the light on a hard shell, `pits` its
 *   grain, `joints` the dark of its joints. `fur: null` in the species, or the pen draws hair on the shell.
 * - `gaits: crawl(6)` (or 8) is a must: the plan's clips go by `walk`, `run` and `stalk` of it.
 * - Clips: `plan: 'crawler'`, and from `../clips/crawler` the words that `APose` does not have: `point`, `lift`, `bring` (a leg
 *   or a pincer that goes with the body, off the ground), `jaws`, `claws`, `gaze`, `squat`, `onBack`, `go`. **Put its own clips
 *   through `alive({ … })`**: that is where legs held off the ground are worked out and the trunk and the claws are kept out of
 *   the ground. Flying ones add `...FLYING` to theirs. In a clip timed by a gait with `strides`, `t` goes 0 to 1 over all of
 *   it and `u` over each stride. A `blinks` within 0.15 s of the end leaves a loop open.
 * - A thing that is there in one clip only (a web, a ball, a drop): draw it tiny, inside the body, on a bone of its own and have
 *   the clip make it big: `show(p, 'Web', 60)`. Bones named in `ways.plumb` stay upright however the body turns; what hangs on
 *   `Tow` stays with the ground.
 * - Accessories: `sleeve` for whatever goes on all the legs, `legWide` for how thick one is, `shave` for no bristles under cloth,
 *   `clawEdge` for what a claw holds. A beetle's go on its forebody (anchors `girth`, `saddle` on Chest): the rest opens.
 */
const DEG = Math.PI / 180;
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);

// ---- the skeleton ------------------------------------------------------------------------------------------------------------------------------
export interface CrawlLeg {
  /** Where the left one hangs. */
  hip: V3;
  /** Which way it goes, seen from above, degrees: 0 straight out to the side, 90 ahead, -90 back. */
  way: number;
  /** The knee and the ankle: how far out from the hip along that way, and how high over the ground. */
  knee: YZ;
  ankle: YZ;
  /** How far out the foot stands, and (degrees) how far it is turned ahead of the leg's own way. */
  foot: number;
  toe?: number;
  /** The bone it hangs on (Body). */
  on?: string;
}
export interface CrawlerJoints {
  /** The root, in the middle of what the legs hang on; [y, z] as all of these. */
  body: YZ;
  /** Where a forebody that moves by itself hangs on the body: the head, and legs that say so, go with it. */
  chest?: YZ;
  head: YZ;
  /** The hind body from where it hangs to its end: one bone less than points. */
  abdomen?: YZ[];
  /** After it, a tail that is thin: a scorpion's. The same. */
  tail?: YZ[];
  eye: V3;
  /** Eyes on stalks: the root (and the joints) of the left one; the eye sits on its end. */
  stalk?: V3[];
  /** The left jaw: its hinge, the hinge of a fang on it if it has one, and its tip. */
  jaws?: V3[];
  /** The left palp and the left antenna: their joints, and their tips last. */
  palps?: V3[];
  feelers?: V3[];
  /** Pincers: the shoulder, the elbow, the wrist, the hinge of the finger that moves, the tip. `size`: how big the left claw and the right one are. */
  arms?: { at: [V3, V3, V3, V3, V3]; on?: string; size?: [number, number] };
  legs: CrawlLeg[];
  /** The hinge of the left wing case. */
  cases?: V3;
  /** Wings: the root, where it folds (if it does), the tip. One pair or two. */
  wings?: V3[][];
  /** Where it eats (default: between the jaws, or under the front of the head). */
  mouth?: YZ;
}
/** How a kind goes about things, over what all of them do: read by the clips. */
export interface CrawlerWays {
  /** How much of a turn is done by the head itself (0: a crab, which has to turn all of itself; 1: a mantis). */
  head?: number;
  /** It walks sideways, its left side ahead. */
  sideways?: boolean;
  /** How far its body comes down to the ground when it lies (1: all the way). */
  low?: number;
  /** How restless its feelers and palps are (1). */
  fidget?: number;
  /** How far the pincers are open as they are modelled, degrees, and which way the finger that moves lies from the other one. */
  clawOpen?: number;
  clawOver?: V3;
  /** Which way a jaw opens: degrees about X, Y, Z of the left one at its widest. */
  jaw?: V3;
  /** What a wing case does to open, and each pair of wings to go from how it is modelled into flight: degrees about X, Y, Z of the left one; `tip` for the outer half of it. `beat`: how far up and down, degrees; `grow`: how much bigger they are open than folded (a beetle's lie small under its cases). */
  caseOpen?: V3;
  wings?: { open: V3; tip?: V3; beat?: [number, number]; grow?: number }[];
  /** Beats a second in flight, as they are seen (6). */
  rate?: number;
  /** How it holds itself in the air: degrees of its nose up (18). */
  air?: number;
  /** Bones that stay upright whatever the body does. */
  plumb?: string[];
}
export interface CrawlerInfo {
  joints: CrawlerJoints;
  ways: Required<CrawlerWays>;
  /** The legs it walks on, from the front, left and right; and its pincers. */
  walk: string[];
  arms: string[];
  mouth: V3;
  /** Points of the trunk, each with its bone: how low it lies. */
  probes: { at: Vector3; bone: number }[];
  /** What hangs off the head: its bones and its tip, for the ground to turn up. */
  thin: { bones: string[]; tip: Vector3; r: number }[];
  /** Its claws, left and right: from the wrist to the tip, and half as high as they are. */
  claws: { tip: Vector3; r: number }[];
}
const INFO = new WeakMap<Skel, CrawlerInfo>();
export const crawlerOf = (s: Skel): CrawlerInfo => {
  const i = INFO.get(s);
  if (!i) throw new Error('not a skeleton that crawler() made');
  return i;
};
const FOOT = 0.012, PAIRS = [['Left', 1], ['Right', -1]] as const;
/** The joints of a leg, the left one's: hip, knee, ankle, the point it stands on. */
export function legJoints(l: CrawlLeg): [V3, V3, V3, V3] {
  const at = (out: number, y: number, turn = 0): V3 => [l.hip[0] + Math.cos((l.way + turn) * DEG) * out, y, l.hip[2] + Math.sin((l.way + turn) * DEG) * out], t = l.toe ?? 0;
  return [l.hip, at(l.knee[0], l.knee[1]), at(l.ankle[0], l.ankle[1], t * 0.6), at(l.foot, FOOT, t)];
}

/** The skeleton of a crawler. */
export function crawler(q: CrawlerJoints, ways: CrawlerWays = {}): Skel {
  const s = new Skel(), mid = ([y, z]: YZ): V3 => [0, y, z], fore = q.chest ? 'Chest' : 'Body';
  const chain = (names: string[], pts: V3[], on: string, pair = true) => names.forEach((n, i) => (pair ? s.pair(n, i ? names[i - 1] : on, pts[i]) : s.bone(n, i ? names[i - 1] : on, pts[i])));
  const named = (name: string, n: number, first = name) => Array.from({ length: n }, (_, i) => (i ? `${name}${i + 1}` : first));
  s.bone('Body', null, mid(q.body)).bone('Tow', 'Body', mid(q.body));
  if (q.chest) s.bone('Chest', 'Body', mid(q.chest));
  s.bone('Head', fore, mid(q.head));
  const abdomen = named('Abdomen', (q.abdomen?.length ?? 1) - 1), tail = named('Tail', (q.tail?.length ?? 1) - 1, 'Tail1');
  if (q.abdomen) chain(abdomen, q.abdomen.map(mid), 'Body', false);
  if (q.tail) chain(tail, q.tail.map(mid), abdomen[abdomen.length - 1] ?? 'Body', false);
  const stalks = named('Stalk', q.stalk?.length ?? 0);
  if (q.stalk) chain(stalks, q.stalk, 'Head');
  s.pair('Eye', stalks[stalks.length - 1] ?? 'Head', q.eye).pair('Lid', stalks[stalks.length - 1] ?? 'Head', q.eye);
  if (q.jaws) chain(['Jaw', 'Fang'].slice(0, q.jaws.length - 1), q.jaws, 'Head');
  if (q.palps) chain(named('Palp', q.palps.length - 1, 'Palp1'), q.palps, 'Head');
  if (q.feelers) chain(named('Feeler', q.feelers.length - 1, 'Feeler1'), q.feelers, 'Head');
  if (q.cases) s.pair('Case', 'Body', q.cases);
  q.wings?.forEach((w, i) => { const n = i ? 'Hind' : 'Wing'; s.pair(n, 'Body', w[0]); if (w.length > 2) s.pair(n + 'Tip', n, w[1]); });
  const walk: string[] = [], arms: string[] = [];
  if (q.arms) {
    const [a, b, c, h] = q.arms.at, on = q.arms.on ?? fore;
    s.pair('Arm', on, a).pair('Forearm', 'Arm', b).pair('Wrist', 'Forearm', c).pair('Claw', 'Wrist', c);
    for (const [side, sg, n] of [['Left', 1, 0], ['Right', -1, 1]] as const) {
      const z = q.arms.size?.[n] ?? 1;
      s.bone(side + 'Finger', side + 'Claw', [(c[0] + (h[0] - c[0]) * z) * sg, c[1] + (h[1] - c[1]) * z, c[2] + (h[2] - c[2]) * z]);
      s.legs.push({ id: side[0] + 'A', side: sg, kind: 'fore', bones: [side + 'Arm', side + 'Forearm'], toe: side + 'Wrist' });
      arms.push(side[0] + 'A');
    }
  }
  q.legs.forEach((l, i) => {
    const n = i + 1, js = legJoints(l), names = ['Femur', 'Tibia', 'Foot', 'Tip'].map((b) => b + n);
    names.forEach((b, j) => s.pair(b, j ? names[j - 1] : l.on ?? 'Body', js[j]));
    for (const [side, sg] of [['Left', 1], ['Right', -1]] as const) {
      s.legs.push({ id: side[0] + n, side: sg, kind: i === 0 && !q.arms ? 'fore' : i === q.legs.length - 1 ? 'hind' : 'mid', bones: names.slice(0, 3).map((b) => side + b), toe: side + names[3], fold: [1, 0.45] });
      walk.push(side[0] + n);
    }
  });
  s.roles = { front: q.chest ? ['Chest'] : [], back: abdomen, neck: [], head: 'Head', tail, ears: [], eye: 'Eye', lid: 'Lid', wing: q.wings ? ['Wing'] : [] };
  const thin = ([['Palp', q.palps, 0.022], ['Feeler', q.feelers, 0.012], ['Jaw', q.jaws, 0.042], ['Stalk', q.stalk && [...q.stalk, q.eye], 0.055]] as const).flatMap(([n, pts, r]) => (pts ? PAIRS.map(([side, sg]) => ({ bones: (n === 'Jaw' ? ['Jaw', 'Fang'] : n === 'Stalk' ? stalks : pts.map((_, i) => n + (i + 1))).slice(0, pts.length - 1).map((b) => side + b), tip: new Vector3(pts[pts.length - 1][0] * sg, pts[pts.length - 1][1], pts[pts.length - 1][2]), r })) : []));
  const j = q.jaws, mouth: V3 = q.mouth ? mid(q.mouth) : j ? [0, j[0][1] * 0.35 + j[j.length - 1][1] * 0.65, j[0][2] * 0.5 + j[j.length - 1][2] * 0.5] : [0, q.head[0] - 0.05, q.eye[2]];
  INFO.set(s, { joints: q, walk, arms, mouth, probes: [], thin, claws: [], ways: { head: 0.5, sideways: false, low: 1, fidget: 1, clawOpen: 16, clawOver: [0, 1, 0], jaw: [0, 34, 0], caseOpen: [24, -58, 26], rate: 6, air: 18, plumb: [], ...ways, wings: (ways.wings ?? []) } });
  return s;
}
/** The same joints on longer or shorter legs, standing wider or narrower: the body comes up with them, the feet stay on the ground. */
export function onLegs(q: CrawlerJoints, legs = 1, wide = 1): CrawlerJoints {
  const hip = q.legs.reduce((a, l) => a + l.hip[1], 0) / q.legs.length, up = (legs - 1) * hip * 0.8, yz = ([y, z]: YZ): YZ => [y + up, z], p = ([x, y, z]: V3): V3 => [x, y + up, z], ps = (a?: V3[]) => a?.map(p);
  return {
    ...q, body: yz(q.body), chest: q.chest && yz(q.chest), head: yz(q.head), abdomen: q.abdomen?.map(yz), tail: q.tail?.map(yz), eye: p(q.eye), stalk: ps(q.stalk), jaws: ps(q.jaws), palps: ps(q.palps), feelers: ps(q.feelers), cases: q.cases && p(q.cases), wings: q.wings?.map((w) => w.map(p)), mouth: q.mouth && yz(q.mouth),
    arms: q.arms && { ...q.arms, at: q.arms.at.map(p) as [V3, V3, V3, V3, V3] },
    legs: q.legs.map((l) => ({ ...l, hip: p(l.hip), knee: [l.knee[0] * legs * wide, l.hip[1] + up + (l.knee[1] - l.hip[1]) * legs], ankle: [l.ankle[0] * legs * wide, l.ankle[1] * legs], foot: l.foot * legs * wide })),
  };
}

// ---- ways of going -----------------------------------------------------------------------------------------------------------------------------
const SIX = { L1: 0, R2: 0.03, L3: 0.05, R1: 0.5, L2: 0.53, R3: 0.55 }, EIGHT = { L1: 0, R2: 0.05, L3: 0.11, R4: 0.17, R1: 0.5, L2: 0.55, R3: 0.61, L4: 0.67 };
/** `walk`, `run` and `stalk` for six legs (three and three) or eight; `tune` goes over them. */
export function crawl(legs: 6 | 8, tune: Partial<Record<'walk' | 'run' | 'stalk', Partial<Gait>>> = {}): Record<string, Gait> {
  const beats = legs === 6 ? SIX : EIGHT, none = { flex: [0, 0] as [number, number], tip: 0, sway: 0, nod: { much: 0, times: 1, at: 0 } };
  return {
    walk: { ...none, time: 2.9, stride: 1.7, down: 0.58, beats, lift: 0.5, curl: 14, bob: { much: 0.05, times: 2, at: 0.25 }, roll: 1.6, bend: 3, ...tune.walk },
    run: { ...none, time: 1.75, stride: 2.7, down: 0.46, beats, lift: 0.62, curl: 20, carry: -0.06, bob: { much: 0.08, times: 2, at: 0.3 }, roll: 2.2, bend: 4, ...tune.run },
    stalk: { ...none, time: 6.5, stride: 1.2, down: 0.76, beats, lift: 0.6, curl: 10, carry: -0.35, bob: { much: 0.02, times: 2, at: 0.25 }, roll: 1, bend: 2, ...tune.stalk },
  };
}

// ---- the flesh ---------------------------------------------------------------------------------------------------------------------------------
type Keys = [number, number][];
export interface LegLook {
  /** Half the width of the thigh at its thickest; all the rest is a share of it. */
  r: number;
  /** Along each piece (0 to 1) how thick it is, in shares of `r`. */
  femur: Keys;
  tibia: Keys;
  foot: Keys;
  /** How wide against how high: under 1 a blade that stands on its edge, as a crab's legs are. */
  flat?: number;
  /** How far the shin bows out, in its own lengths. */
  bow?: number;
  /** The piece on the trunk that the leg hangs on, in shares of `r`; 0 for none. */
  coxa?: number;
}
export const LEGS: Record<'spider' | 'insect' | 'crab', Omit<LegLook, 'r'>> = {
  spider: { femur: [[-0.1, 0.62], [0.12, 0.82], [0.4, 1], [0.8, 0.92], [1.02, 0.7]], tibia: [[0, 0.74], [0.14, 0.86], [0.26, 0.74], [0.6, 0.82], [1.02, 0.56]], foot: [[0, 0.56], [0.12, 0.6], [0.6, 0.5], [1, 0.44]], bow: 0.03, coxa: 1.05 },
  insect: { femur: [[-0.1, 0.5], [0.2, 0.8], [0.55, 1], [0.86, 0.82], [1.02, 0.55]], tibia: [[0, 0.52], [0.1, 0.55], [0.6, 0.62], [0.92, 0.84], [1.03, 0.5]], foot: [[0, 0.4], [0.5, 0.4], [1, 0.36]], bow: 0.02, coxa: 1 },
  crab: { femur: [[-0.1, 0.55], [0.15, 0.78], [0.6, 1], [0.9, 0.86], [1.02, 0.6]], tibia: [[0, 0.62], [0.2, 0.86], [0.7, 0.84], [1.02, 0.56]], foot: [[0, 0.56], [0.16, 0.6], [0.6, 0.42], [1.0, 0.22]], flat: 0.62, bow: -0.03, coxa: 0.95 },
};
/** No thinner than the mesh can show at this detail. */
export const thick = (k: Kit, r: number): number => Math.max(r, (0.72 * k.flesh.cell) / Math.min(1.2, k.detail));

/** All the legs, each in a limb of its own: parts `coxa1`, `femur1`, `tibia1`, `foot1` … (`legOf` takes them apart). */
export function legs(k: Kit, look: (i: number) => LegLook): void {
  const f = k.flesh, { joints } = crawlerOf(k.skel);
  joints.legs.forEach((l, i) => {
    const o = look(i), n = i + 1, js = legJoints(l), w = l.way * DEG, side: V3 = [-Math.sin(w), 0, Math.cos(w)], on = l.on ?? 'Body', up = k.j(on), pieces = [['femur', 'Femur', o.femur], ['tibia', 'Tibia', o.tibia], ['foot', 'Foot', o.foot]] as const;
    f.both(() => {
      const c = (o.coxa ?? 1) * o.r;
      if (c > 0) f.tube({ part: 'coxa' + n, bones: [on], k: 0.02, side, keys: [{ p: [lerp(up[0], l.hip[0], 0.55), l.hip[1] - 0.004, lerp(up[2], l.hip[2], 0.75)], r: thick(k, c * 0.95) }, { p: l.hip, r: thick(k, c * 0.8) }] });
      f.limb('leg' + n, 0.008, () => pieces.forEach(([part, bone, keys], j) => {
        const a = js[j], b = js[j + 1], long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), bow = j === 1 ? (o.bow ?? 0) * long : 0;
        // (out of the line between its joints: up and out over the shin)
        const nx = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new Vector3(...side)).normalize(), g = nx.y < 0 ? -1 : 1;
        f.tube({ part: part + n, bones: j === 2 ? [`Left${bone}${n}`, `LeftTip${n}`] : [`Left${bone}${n}`], k: 0.006, side, keys: keys.map(([v, r]): TubeKey => { const h = thick(k, o.r * r), m = bow * Math.sin(Math.PI * clamp(v, 0, 1)) * g; return { p: [lerp(a[0], b[0], v) + nx.x * m, Math.max(lerp(a[1], b[1], v) + nx.y * m, h * (j === 2 ? 0.9 : 1)), lerp(a[2], b[2], v) + nx.z * m], r: [thick(k, h * (o.flat ?? 1)), h] }; }) });
      }));
    });
  });
}

export interface PincerLook {
  /** Half widths: the upper arm, the forearm; the palm to its side and up. */
  arm: number;
  fore: number;
  palm: [number, number];
  /** How thick the fingers are at their root, in shares of the palm's height (0.5), and how far they bow apart (0.2). */
  finger?: number;
  bow?: number;
  /** Teeth along the fingers: how many, and how big against the palm. */
  teeth?: number;
}
/** Both pincers, parts `arm`, `forearm`, `palm`, `finger`; each side by itself, for claws that are not alike (the skeleton's `size` is laid over the look). */
export function pincers(k: Kit, look: (side: 'Left' | 'Right') => PincerLook): void {
  const f = k.flesh, { joints, ways } = crawlerOf(k.skel), { arms } = joints;
  if (!arms) return;
  k.sides((s, side) => {
    const o = look(side), z = arms.size?.[s > 0 ? 0 : 1] ?? 1, at = arms.at.map(([x, y, w]) => new Vector3(x * s, y, w)), [a, b, c] = at, h = k.skel.at[k.skel.index[side + 'Finger']].clone(), t = c.clone().lerp(at[4], z), over = new Vector3(ways.clawOver[0] * s, ways.clawOver[1], ways.clawOver[2]).normalize(), way = t.clone().sub(c).normalize(), across = new Vector3().crossVectors(way, over).normalize(), P = (v: Vector3): V3 => [v.x, v.y, v.z], sd = P(across);
    over.crossVectors(across, way).normalize();
    crawlerOf(k.skel).claws[s > 0 ? 0 : 1] = { tip: t.clone().sub(c), r: o.palm[Math.abs(ways.clawOver[0]) > 0.7 ? 0 : 1] * z };
    const w = o.palm[0] * z, hi = o.palm[1] * z, fr = (o.finger ?? 0.5) * hi, bow = (o.bow ?? 0.2) * t.distanceTo(h);
    f.limb('arm' + side, 0.012, () => {
      f.tube({ part: 'arm', bones: [side + 'Arm'], k: 0.01, keys: [[-0.12, 0.7], [0.3, 0.85], [0.8, 1.05], [1.02, 0.8]].map(([v, r]) => ({ p: P(a.clone().lerp(b, v)), r: thick(k, o.arm * r) })) });
      f.tube({ part: 'forearm', bones: [side + 'Forearm'], k: 0.01, keys: [[0, 0.75], [0.4, 1.12], [0.75, 1.05], [1.02, 0.66]].map(([v, r]) => ({ p: P(b.clone().lerp(c, v)), r: thick(k, o.fore * r) })) });
      const palmEnd = h.clone().sub(c).dot(way), at2 = (v: number, u: number) => P(c.clone().addScaledVector(way, palmEnd * v).addScaledVector(over, u * hi));
      f.tube({ part: 'palm', bones: [side + 'Claw'], k: 0.012, side: sd, keys: [{ p: at2(-0.02, 0), r: [w * 0.5, hi * 0.42] }, { p: at2(0.26, 0), r: [w * 0.92, hi * 0.86] }, { p: at2(0.66, 0), r: [w, hi] }, { p: at2(1.0, -0.08), r: [w * 0.84, hi * 0.84] }, { p: at2(1.2, -0.2), r: [w * 0.5, hi * 0.56] }] });
      // the finger that is one with the palm: out of its lower half, bowed away from the other
      const r0 = c.clone().addScaledVector(way, palmEnd * 0.98).addScaledVector(over, -hi * 0.36), m = r0.clone().lerp(t, 0.5).addScaledVector(over, -bow);
      f.tube({ part: 'palm', bones: [side + 'Claw'], k: 0.014, side: sd, keys: [{ p: P(r0), r: [w * 0.66, fr] }, { p: P(r0.clone().lerp(m, 0.6)), r: [w * 0.52, fr * 0.8] }, { p: P(m.clone().lerp(t, 0.35)), r: [w * 0.34, fr * 0.55] }, { p: P(t.clone().addScaledVector(over, hi * 0.06)), r: thick(k, fr * 0.2) }] });
    });
    f.limb('finger' + side, 0.006, () => {
      const turn = new Quaternion().setFromAxisAngle(across, ways.clawOpen * DEG), end = t.clone().addScaledVector(over, hi * 0.16).sub(h).applyQuaternion(turn).add(h), mid = h.clone().lerp(end, 0.45).addScaledVector(over, bow * 1.1);
      f.tube({ part: 'finger', bones: [side + 'Finger'], k: 0.01, side: sd, keys: [{ p: P(h.clone().addScaledVector(way, -hi * 0.12)), r: [w * 0.5, fr * 0.8] }, { p: P(h.clone().lerp(mid, 0.5).addScaledVector(over, bow * 0.3)), r: [w * 0.5, fr * 0.84] }, { p: P(mid.clone().lerp(end, 0.4)), r: [w * 0.33, fr * 0.56] }, { p: P(end), r: thick(k, fr * 0.2) }] });
    });
  });
}
/** Half as thick as a leg is there: `piece` 0 the thigh, 1 the shin, 2 the foot; `v` along it. The left leg `i` (from 0) is measured. */
export function legWide(k: Kit, i: number, piece: number, v: number): { at: Vector3; r: number; way: Vector3 } {
  const l = crawlerOf(k.skel).joints.legs[i], js = legJoints(l).map(v3), at = js[piece].clone().lerp(js[piece + 1], v), way = js[piece + 1].clone().sub(js[piece]).normalize(), side = new Vector3(-Math.sin(l.way * DEG), 0, Math.cos(l.way * DEG)), p = k.flesh.hit(at, side, 0.2);
  return { at, r: p ? p.distanceTo(at) : 0.02, way };
}
/** A sleeve over a piece of every leg: a sock, a boot, a guard. `from` and `to` along the piece; `rim` the channel of its hem; `other` a second channel for stripes, `n` of them. */
export function sleeve(k: Kit, channel: string, o: { piece?: number; from: number; to: number; off: number; rim?: string; other?: string; n?: number; toe?: boolean; legs?: number[] }): void {
  const piece = o.piece ?? 2;
  crawlerOf(k.skel).joints.legs.forEach((_, i) => {
    if (o.legs && !o.legs.includes(i)) return;
    const n = o.other ? (o.n ?? 6) : 1, end = o.toe ? 1.06 : 1, name = ['Femur', 'Tibia', 'Foot'][piece] + (i + 1), at = (v: number) => legWide(k, i, piece, v), a = at(o.from), b = at(o.to), way = b.at.clone().sub(a.at), long = way.length();
    way.normalize();
    shave(k, (r) => { const d = new Vector3(Math.abs(r.x), r.y, r.z).sub(a.at), v = d.dot(way); return v > 0 && v < long + 0.05 && d.addScaledVector(way, -v).length() < Math.max(a.r, b.r) + 0.02; });
    k.sides((s, side) => {
      const m = (p: Vector3) => new Vector3(p.x * s, p.y, p.z), skin = (v: number) => (piece === 2 && v > 0.94 ? k.on(`${side}Tip${i + 1}`) : k.on(side + name)), p = (v: number) => m(a.at.clone().lerp(b.at, (v - o.from) / (o.to - o.from)));
      for (let j = 0; j < n; j++) {
        const v0 = lerp(o.from, o.to, j / n), v1 = lerp(o.from, o.to, (j + 1) / n), last = j === n - 1, vs = last && o.toe ? [v0, lerp(v0, v1, 0.5), v1, end] : [v0, lerp(v0, v1, 0.5), v1];
        const pts = vs.map(p).map((q) => ((q.y = Math.max(q.y, 0.01)), q));
        sweep(k.sink(j % 2 && o.other ? o.other : channel), pts, (f) => { const v = lerp(v0, last && o.toe ? end : v1, f); return (lerp(a.r, b.r, clamp((v - o.from) / (o.to - o.from), 0, 1)) + o.off) * (v > 1.02 ? 0.55 : 1); }, (_q, f) => skin(lerp(v0, v1, f)), { cols: k.n(9), caps: last });
      }
      const top = p(o.from), d = p(o.from + 0.02).sub(top).normalize();
      k.cord(o.rim ?? channel, Array.from({ length: 10 }, (_v, j) => { const x = new Vector3(0, 1, 0).cross(d).normalize(), y = new Vector3().crossVectors(d, x), q = (j / 10) * TAU; return top.clone().addScaledVector(x, Math.cos(q) * (a.r + o.off)).addScaledVector(y, Math.sin(q) * (a.r + o.off)); }), o.off * 0.9, skin(o.from), { closed: true, cols: 6, caps: false });
    });
  });
}
/** The cutting edge of a claw's fixed finger, for teeth and for what is held in it: `v` 0 at the hinge, 1 at the tip. */
export function clawEdge(k: Kit, side: 'Left' | 'Right', v: number): Vector3 {
  const { joints, ways } = crawlerOf(k.skel), s = side === 'Left' ? 1 : -1, z = joints.arms!.size?.[s > 0 ? 0 : 1] ?? 1, [, , c, , t] = joints.arms!.at.map(([x, y, w]) => new Vector3(x * s, y, w)), h = k.skel.at[k.skel.index[side + 'Finger']];
  return k.flesh.onto(h.clone().addScaledVector(new Vector3(ways.clawOver[0] * s, ways.clawOver[1], ways.clawOver[2]).normalize(), -0.026 * z).lerp(c.lerp(t, z), v)).p;
}

// ---- parts -------------------------------------------------------------------------------------------------------------------------------------
/** A small eye without a lid, as a spider has six of: a black bead with a light on it, both sides, set into the skin where the way `dir` from a point inside the head comes out. */
export function orb(k: Kit, from: V3, r: number, dir: V3, bone = 'Head', channel = 'pupil'): void {
  k.sides((s) => {
    const d = new Vector3(dir[0] * s, dir[1], dir[2]).normalize(), o = new Vector3(from[0] * s, from[1], from[2]), c = (k.flesh.hit(o, d) ?? o).addScaledVector(d, -r * 0.42), skin = k.on(bone);
    k.bead(channel, c, r, skin, { rows: 6, cols: 10 });
    k.bead('glint', c.clone().addScaledVector(new Vector3(d.x - 0.35, d.y + 0.45, d.z + 0.35).normalize(), r * 0.92), r * 0.24, skin, { rows: 4, cols: 6 });
  });
}
export interface BristleOptions {
  len: number;
  wide: number;
  gap: number;
  /** How steeply they stand (0 along the skin, 1 straight out: 0.55), how unlike each other they are, how light their ends are (1). */
  rise?: number;
  vary?: number;
  tip?: number;
  droop?: number;
  seed?: number;
  on?: string;
  /** A channel of its own in place of the coat's colours. */
  sink?: string;
  way?: (p: Vector3, n: Vector3) => Vector3;
}
/** Bristles strewn over the skin where `where` says (0 to 1), 12 triangles each: the hairs of a spider's legs, a crab's fringe. */
export function bristles(k: Kit, where: (p: { x: number; y: number; z: number; part: string; s: number; round: number; n: Vector3 }) => number, o: BristleOptions): void {
  const m = k.skinMesh!, nv = m.pos.length / 3, gap = o.gap / Math.sqrt(clamp(k.detail, 0.3, 1.5)), near = new Map<string, Vector3[]>(), key = (v: number) => Math.floor(v / gap), seed = o.seed ?? 0, step = 7919, rise = o.rise ?? 0.55;
  for (let q = 0; q < nv; q++) {
    // (all of them once, in no order)
    const i = (q * step + seed * 101) % nv;
    if (m.dug[i]) continue;
    const p = new Vector3(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]), n = new Vector3(m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2]), at = k.flesh.place(m.form[i], p.x, p.y, p.z), w = where({ x: p.x, y: p.y, z: p.z, part: at.part, s: at.s, round: at.round, n });
    if (w <= 0 || hash(i * 3.7 + seed) > w) continue;
    let free = true;
    for (let a = -1; a <= 1 && free; a++) for (let b = -1; b <= 1 && free; b++) for (let c = -1; c <= 1 && free; c++) for (const r of near.get(`${key(p.x) + a},${key(p.y) + b},${key(p.z) + c}`) ?? []) if (r.distanceTo(p) < gap) { free = false; break; }
    if (!free) continue;
    const cell = `${key(p.x)},${key(p.y)},${key(p.z)}`;
    near.set(cell, [...(near.get(cell) ?? []), p]);
    const d = o.way ? o.way(p, n) : k.flow(m.form[i], p, n), v = 1 + (hash(i * 1.3 + seed) - 0.5) * (o.vary ?? 0.7), len = o.len * v;
    d.addScaledVector(n, -d.dot(n)).normalize().multiplyScalar(1 - rise).addScaledVector(n, rise).normalize();
    const pts = [0, 0.5, 1].map((t) => p.clone().addScaledVector(n, -o.wide * 0.4).addScaledVector(d, len * t).add(new Vector3(0, -(o.droop ?? 0.12) * len * t * t, 0))), skin = k.skinAt(p);
    const draw = (sink: Parameters<typeof sweep>[0]) => sweep(sink, pts, (t) => o.wide * v * (t > 0.9 ? 0.06 : 1 - t * 0.62), skin, { cols: 3 });
    if (o.sink) draw(k.sink(o.sink));
    else HAIR.set(k, k.sink('coat')), k.coat(o.on ?? 'bristle', draw, p, o.tip ?? 1);
  }
}
// (once things are being worn, `k.sink` gives their own meshes)
const HAIR = new WeakMap<Kit, ReturnType<Kit['sink']>>();
/** No bristle grows where `where` is true: there is cloth over it. For the `build` of what is worn. */
export function shave(k: Kit, where: (root: Vector3) => boolean): void {
  const s = HAIR.get(k);
  if (s) for (const t of k.tags) if (t.at && t.sink === 'coat' && t.on !== 'lid' && where(t.at)) for (let i = t.from; i < t.to; i++) (s.pos[i * 3] = t.at.x * 0.96), (s.pos[i * 3 + 1] = t.at.y * 0.96), (s.pos[i * 3 + 2] = t.at.z);
}
/** Thorns in a row on both sides: each where the skin is, out from `from` along `way`; `len` may differ along the row. */
export function spines(k: Kit, channel: string, row: { from: V3; way: V3; len: number; r?: number; bend?: V3 }[], o: { bone?: string; mirrored?: boolean; cols?: number; sink?: number } = {}): void {
  for (const s of o.mirrored === false ? [1] : [1, -1]) for (const q of row) {
    const d = new Vector3(q.way[0] * s, q.way[1], q.way[2]).normalize(), p = k.flesh.hit([q.from[0] * s, q.from[1], q.from[2]], d);
    if (!p) continue;
    const a = p.clone().addScaledVector(d, -q.len * (o.sink ?? 0.25)), b = v3(q.bend ?? [0, 0, 0]).multiplyScalar(q.len), r = q.r ?? q.len * 0.3;
    b.x *= s;
    k.spike(channel, [a, a.clone().addScaledVector(d, q.len * 0.6).addScaledVector(b, 0.3), a.clone().addScaledVector(d, q.len * 1.2).add(b)], r, o.bone ? k.on(o.bone) : k.skinAt(p), { cols: o.cols ?? 6, steps: 3 });
  }
}
/** Both antennae along their bones, piece by piece: `r` half the width at the root and at the tip; `pieces` with a knob where two meet; `other` a second channel for every other piece; `club` a knob at the end. */
export function feelers(k: Kit, channel: string, r: [number, number], o: { pieces?: number; other?: string; knob?: number; club?: V3 } = {}): void {
  const { joints } = crawlerOf(k.skel), pts = joints.feelers;
  if (!pts) return;
  const n = o.pieces ?? 8, names = Array.from({ length: pts.length - 1 }, (_, i) => `Feeler${i + 1}`);
  k.sides((s, side) => {
    const c = curve(pts.map(([x, y, z]) => new Vector3(x * s, y, z))), skin = k.chain(names.map((b) => side + b));
    for (let i = 0; i < n; i++) {
      const a = i / n, b = (i + 1) / n, w = lerp(r[0], r[1], a), e = lerp(r[0], r[1], b), sink = k.sink(o.other && i % 2 ? o.other : channel);
      sweep(sink, [0, 0.12, 0.5, 0.88, 1].map((v) => c(lerp(a, b, v))), (v) => (v < 0.05 ? w * 0.7 : v > 0.95 ? e * 0.8 : lerp(w, e, v) * (1 + (o.knob ?? 0.25) * smoothstep(0.5, 0.88, v))), (p) => skin(p), { cols: k.n(7), caps: true });
    }
    if (o.club) k.bead(channel, c(1), o.club, skin(c(1)), { rows: 6, cols: 10 });
  });
}

export interface WingShape {
  /** Its root, the way it goes to its tip, the way across it to its front edge (the left one's). */
  root: V3;
  along: V3;
  ahead: V3;
  long: number;
  /** Half of it ahead of the line from root to tip and half behind, along it (0 to 1): in units. */
  front: (v: number) => number;
  back: (v: number) => number;
  /** How far it is bowed up in the middle. */
  camber?: number;
}
/** Where on a wing a place is: `v` 0 the root to 1 the tip, `u` -1 the back edge to 1 the front one. For the paint of one drawn as `on: 'wing'`. */
export function wingAt(w: WingShape, p: { x: number; y: number; z: number }): { u: number; v: number } {
  const a = v3(w.along).normalize(), b = v3(w.ahead), d = new Vector3(Math.abs(p.x) - w.root[0], p.y - w.root[1], p.z - w.root[2]);
  b.addScaledVector(a, -b.dot(a)).normalize();
  const v = clamp(d.dot(a) / w.long, 0, 1), c = d.dot(b);
  return { v, u: clamp(c > 0 ? c / Math.max(1e-4, w.front(v)) : c / Math.max(1e-4, w.back(v)), -1, 1) };
}
/**
 * One pair of wings, a sheet each. With `channel` it is that (glass for a fly's); without it has the coat's paint, both its
 * sides, asked for with `on`. `veins`: lines from root to rim, [u at the root, v and u at the end], in the channel `vein`.
 */
export function wing(k: Kit, w: WingShape, o: { bone: string; tip?: string; fold?: number; channel?: string; on?: string; rows?: number; cols?: number; vein?: string; veins?: [number, number, number][]; r?: number }): void {
  const rows = o.rows ?? (o.channel ? 14 : 40), cols = o.cols ?? (o.channel ? 10 : 30), a = v3(w.along).normalize(), b = v3(w.ahead);
  b.addScaledVector(a, -b.dot(a)).normalize();
  const n = new Vector3().crossVectors(b, a).normalize();
  if (n.y < 0) n.negate();
  k.sides((s, side) => {
    const m = (p: Vector3) => new Vector3(p.x * s, p.y, p.z), at = (u: number, v: number, lift = 0) => m(v3(w.root).addScaledVector(a, w.long * v).addScaledVector(b, u > 0 ? u * w.front(v) : u * w.back(v)).addScaledVector(n, (w.camber ?? 0) * (1 - u * u) * Math.sin(Math.PI * v) + lift));
    const skin = (v: number): Skin => { const t = o.tip ? smoothstep((o.fold ?? 0.5) - 0.08, (o.fold ?? 0.5) + 0.08, v) : 0; return k.skel.skin(t > 0 ? { [side + o.bone]: 1 - t, [side + o.tip]: t } : { [side + o.bone]: 1 }); }, skins = Array.from({ length: rows + 1 }, (_, i) => skin(i / rows)), out = m(n.clone());
    const face = (sink: Parameters<typeof addGrid>[0], lift: number, way: number) => {
      const P = new Float32Array((rows + 1) * (cols + 1) * 3), H = new Float32Array(P.length);
      for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) { const p = at((j / cols) * 2 - 1, i / rows, lift), q = (i * (cols + 1) + j) * 3; P.set([p.x, p.y, p.z], q); H.set([out.x * way, out.y * way, out.z * way], q); }
      addGrid(sink, rows + 1, cols + 1, P, (i) => skins[i], { hint: H });
    };
    if (o.channel) face(k.sink(o.channel), 0, 1);
    else for (const g of [1, -1]) k.coat(o.on ?? 'wing', (sink) => face(sink, 0.002 * g, g));
    const r = o.r ?? 0.004;
    if (o.vein) {
      // its rim, thicker in front, and the lines through it
      for (const g of [1, -1]) k.cord(o.vein, Array.from({ length: 13 }, (_, i) => at(g, i / 12)), r * (g > 0 ? 1.5 : 0.9), (p) => skin(wingAt(w, p).v), { cols: 5 });
      for (const [u0, v1, u1] of o.veins ?? []) k.cord(o.vein, Array.from({ length: 6 }, (_, i) => { const f = i / 5; return at(lerp(u0, u1, f), lerp(0.02, v1, f)); }), r, (p) => skin(wingAt(w, p).v), { cols: 4 });
    }
  });
}
export interface CaseLook {
  /** The dome both halves make, from the front backward: [z, half its width, how high it is over its rim]. */
  keys: [number, number, number][];
  /** How high the rim lies over the ground, at the front and at the back. */
  rim: [number, number];
  /** How thick the shell is (0.014), the slit between its halves (0.004), how far its lower edge is turned out (0.006). */
  thick?: number;
  slit?: number;
  edge?: number;
  /** Ridges and grooves: how far it stands out at a place, `v` from the front backward and `a` from the rim (0) to the seam (1). */
  relief?: (v: number, a: number) => number;
}
/**
 * Two wing cases that make one dome over the hind body, each a shell with an inside, on the Case bones. A part, not a form
 * of the flesh: a thin hollow half dome is what that does worst. The paint is asked for them with `p.on` 'case' (and
 * 'caseIn' for the inside); `caseSpot` says where on them it is.
 */
export function wingCases(k: Kit, o: CaseLook): void {
  const K = o.keys, z0 = K[0][0], z1 = K[K.length - 1][0], thick = o.thick ?? 0.014, gap = (o.slit ?? 0.004) / 2, lip = o.edge ?? 0.006;
  const prof = (z: number, c: 1 | 2): number => {
    let i = 0;
    while (i < K.length - 2 && z < K[i + 1][0]) i++;
    const h = K[i + 1][0] - K[i][0], u = clamp((z - K[i][0]) / h, 0, 1), m = (j: number) => { const a = K[Math.max(0, j - 1)], b = K[Math.min(K.length - 1, j + 1)], up = (K[j][c] - a[c]) * (b[c] - K[j][c]); return up <= 0 && j > 0 && j < K.length - 1 ? 0 : (b[c] - a[c]) / (b[0] - a[0]); }, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * K[i][c] + (u3 - 2 * u2 + u) * h * m(i) + (3 * u2 - 2 * u3) * K[i + 1][c] + (u3 - u2) * h * m(i + 1);
  };
  const at = (v: number, a: number, deep: number): Vector3 => {
    const z = lerp(z0, z1, v), q = (a * Math.PI) / 2, out = deep ? -thick * deep : (o.relief?.(v, a) ?? 0) + lip * Math.exp(-Math.pow(a / 0.045, 2)) - 0.005 * smoothstep(0.95, 1, a), w = Math.max(0.004, prof(z, 1) - gap + out), h = Math.max(0.003, prof(z, 2) + out);
    return new Vector3(gap + w * Math.cos(q), lerp(o.rim[0], o.rim[1], v) + h * Math.sin(q), z + (deep ? thick * 0.6 * deep * (1 - 2 * v) * -1 : 0));
  };
  k.sides((s, side) => {
    const skin = k.on(side + 'Case'), grid = (sink: Sink, rows: number, cols: number, p: (i: number, j: number) => Vector3, way: (i: number, j: number) => V3, closed = false) => {
      const P = new Float32Array(rows * cols * 3), H = new Float32Array(P.length);
      for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const q = p(i, j), w = way(i, j), n = (i * cols + j) * 3; P.set([q.x * s, q.y, q.z], n); H.set([w[0] * s, w[1], w[2]], n); }
      addGrid(sink, rows, cols, P, () => skin, { hint: H, closed });
    };
    const face = (sink: Sink, R: number, C: number, deep: number) => { const g = deep ? -1 : 1; grid(sink, R + 1, C + 1, (i, j) => at(i / R, j / C, deep), (_i, j) => [Math.cos((j / C) * 1.57) * g, Math.sin((j / C) * 1.57) * g, 0]); };
    // (one place of the coat's texture for all of it: that has the strokes of hair)
    const bare = (on: string, draw: (sink: Sink) => void) => k.coat(on, (sink) => { const from = sink.uv.length; draw(sink); for (let i = from; i < sink.uv.length; i++) sink.uv[i] = 0.03; });
    bare('case', (sink) => {
      face(sink, k.n(110), k.n(56), 0);
      // its edge, all the way round: along the rim, up behind, along the seam, down in front
      const R = k.n(48), C = k.n(18), loop: [number, number, V3][] = [];
      for (let i = 0; i < R; i++) loop.push([i / R, 0, [0, -1, 0]]);
      for (let i = 0; i < C; i++) loop.push([1, i / C, [0, 0, -1]]);
      for (let i = 0; i < R; i++) loop.push([1 - i / R, 1, [-1, 0, 0]]);
      for (let i = 0; i < C; i++) loop.push([0, 1 - i / C, [0, 0, 1]]);
      grid(sink, 2, loop.length, (i, j) => at(loop[j][0], loop[j][1], i), (_i, j) => loop[j][2], true);
    });
    bare('caseIn', (sink) => face(sink, k.n(22), k.n(12), 1));
    // (it lies on them when it is on its back)
    for (const v of [0.05, 0.25, 0.45, 0.65, 0.85]) for (const a of [0, 0.35, 0.7, 1]) { const q = at(v, a, 0); crawlerOf(k.skel).probes.push({ at: q.setX(q.x * s), bone: k.skel.index[side + 'Case'] }); }
  });
}
/** Where on a wing case a spot of the paint is, for the same `keys` and `rim`: `v` from the front backward, `a` from the rim (0) to the seam (1). */
export function caseSpot(p: Spot, o: Pick<CaseLook, 'keys' | 'rim'>): { v: number; a: number } {
  const K = o.keys, v = clamp((p.z - K[0][0]) / (K[K.length - 1][0] - K[0][0]), 0, 1);
  let i = 0;
  while (i < K.length - 2 && p.z < K[i + 1][0]) i++;
  const u = clamp((p.z - K[i][0]) / (K[i + 1][0] - K[i][0]), 0, 1);
  return { v, a: Math.atan2(Math.max(0, p.y - lerp(o.rim[0], o.rim[1], v)) / lerp(K[i][2], K[i + 1][2], u), Math.abs(p.x) / lerp(K[i][1], K[i + 1][1], u)) / (Math.PI / 2) };
}

/** A pair of claws on each foot, small: `r` half as thick as they are. */
export function tips(k: Kit, len: number, r: number, channel = 'claw'): void {
  crawlerOf(k.skel).joints.legs.forEach((l, i) => {
    const w = (l.way + (l.toe ?? 0)) * DEG, j = legJoints(l)[3];
    for (const g of [-1, 1]) k.claws('Tip' + (i + 1), [[j[0], j[1] + r * 0.6, j[2]]], len, r, { channel, drop: 0.5, ahead: [Math.cos(w + g * 0.4), 0, Math.sin(w + g * 0.4)] });
  });
}

/**
 * The places of things and the measures of the trunk, once everything is drawn: the last line of `parts`. It puts `hat`, `neck`
 * (round the back of the head, or where `neck` says: [y, z] and the way through it), `girth`, `saddle`, `mouth`, `nose`
 * and `rear` (the end of the hind body), unless they are there.
 */
export function places(k: Kit, o: { neck?: { at: YZ; way: YZ } | null; saddle?: YZ; girth?: YZ } = {}): void {
  const info = crawlerOf(k.skel), { joints: q } = info, f = k.flesh, m = k.skinMesh!, has = (n: string) => n in k.anchors, mean = (at: Vector3, way: Vector3) => { const ring = k.ring(at, way, 12), c = ring.reduce((a, r) => a.add(r.p), new Vector3()).multiplyScalar(1 / 12); return { c, r: ring.reduce((a, r) => a + r.p.distanceTo(c), 0) / 12 }; };
  // points of the trunk with the bone that has most of them
  const own: number[] = [], off = new Set(k.skel.legs.flatMap((l) => [...l.bones, l.toe]).map((n) => k.skel.index[n]));
  for (let v = 0; v < m.form.length; v++) { const g = f.forms[m.form[v]]; if (!g.group && !off.has(m.si[v * 4])) own.push(v); }
  const step = Math.max(1, Math.floor(own.length / 260));
  info.probes.push(...own.filter((_, i) => i % step === 0).map((v) => ({ at: new Vector3(m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]), bone: m.si[v * 4] })));
  const head: V3 = [0, q.stalk ? q.head[0] : lerp(q.head[0], q.eye[1], 0.4), lerp(q.head[1], q.stalk ? q.stalk[0][2] : q.eye[2], 0.5)];
  if (!has('hat')) { const p = f.hit(head, [0, 1, 0]), w = f.hit(head, [1, 0, 0], 2, true); if (p) k.anchor('hat', { bone: 'Head', at: p, r: Math.min(0.2, w ? w.x : 0.1) }); }
  if (!has('nose')) { const p = f.hit(head, [0, -0.15, 1]); if (p) k.anchor('nose', { bone: 'Head', at: p, up: [0, 0.3, 1] }); }
  if (!has('mouth')) k.anchor('mouth', { bone: 'Head', at: info.mouth });
  if (!has('neck') && o.neck !== null) { const n = o.neck ?? { at: q.head, way: [0, 1] as YZ }, at = new Vector3(0, n.at[0], n.at[1]), d = new Vector3(0, n.way[0], n.way[1]).normalize(), { c, r } = mean(at, d); k.anchor('neck', { bone: 'Head', at: c, up: [0, d.z, -d.y], ahead: d, r }); }
  if (!has('girth')) { const g = o.girth ?? q.body, at: V3 = [0, g[0], g[1]], w = f.hit(at, [1, 0, 0], 2, true); k.anchor('girth', { bone: 'Body', at, r: w ? w.x : 0.15 }); }
  if (!has('saddle')) { const g = o.saddle ?? q.body, p = f.hit([0, g[0], g[1]], [0, 1, 0]), w = f.hit([0, g[0], g[1]], [1, 0, 0], 2, true); if (p) { const n = f.normal(p.x, p.y, p.z, new Vector3()); k.anchor('saddle', { bone: 'Body', at: p, up: [0, n.y, n.z], r: w ? w.x : 0.15 }); } }
  if (!has('rear') && q.abdomen) { const e = q.abdomen[q.abdomen.length - 1], b = k.skel.roles.back, p = f.hit([0, e[0], e[1]], [0, 0, -1]); k.anchor('rear', { bone: b[b.length - 1], at: p ?? [0, e[0], e[1]], ahead: [0, 0, -1] }); }
}

// ---- the paint ---------------------------------------------------------------------------------------------------------------------------------
const LEG_PARTS = new Map<string, { n: number; piece: 'coxa' | 'femur' | 'tibia' | 'foot' } | null>();
/** Which leg a place is on (1 the first) and which piece of it, or null. */
export function legOf(p: Spot): { n: number; piece: 'coxa' | 'femur' | 'tibia' | 'foot' } | null {
  let l = LEG_PARTS.get(p.part);
  if (l === undefined) { const m = /^(coxa|femur|tibia|foot)(\d+)$/.exec(p.part); LEG_PARTS.set(p.part, (l = m ? { n: +m[2], piece: m[1] as 'femur' } : null)); }
  return l;
}
/** The light on a hard shell as the pen leaves it white, 0 to 1: a hard-edged patch where it faces up and to the left, with a gap in it. `wide` in degrees (22). */
export function gloss(p: Spot, wide = 22, from: V3 = [0.42, 0.82, 0.38], rough = 0.7): number {
  const l = Math.hypot(...from), d = (p.nx * from[0] + p.ny * from[1] + p.nz * from[2]) / l, a = Math.acos(clamp(d, -1, 1)) / DEG + (noise(p.x, p.y, p.z, 0.07, 5) - 0.5) * wide * rough;
  return 1 - edge(a, wide, 2.5) + (edge(a, wide * 1.18, 2) - edge(a, wide * 1.4, 2)) * edge(noise(p.x, p.y, p.z, 0.05, 9), 0.5, 0.1);
}
/** Dark at the ends of the pieces of a leg, 0 to 1, where two of them meet: `much` of its length at each end (0.07). */
export const joints = (p: Spot, much = 0.07): number => 1 - edge(Math.min(p.s, 1 - p.s), much, 0.03);
/** The grain of a shell: small dents, 0 to 1, `size` apart. */
export const pits = (p: Spot, size = 0.03, fill = 0.22, seed = 0): number => 1 - edge(cells(p.x, p.y, p.z, size, seed, 0.9).d, fill, 0.1);
/** Rings round a limb or a body, 0 to 1: `n` of them along it, `fill` of each dark. */
export const rings = (p: Spot, n: number, fill = 0.4, at = 0): number => { const v = p.s * n + at, f = v - Math.floor(v); return edge(f, 0.02, 0.04) * (1 - edge(f, fill, 0.05)); };

// ---- words for a pose that `APose` cannot know -----------------------------------------------------------------------------------------------------------
/** Where the bones of the trunk are in a pose: their joints and turns, in the animal's space. `L` is the clip's `a.L`. */
export function frames(p: APose, L: number): (bone: number) => { p: Vector3; q: Quaternion } {
  const s = p.skel, memo = new Map<number, { p: Vector3; q: Quaternion }>(), of = (i: number): { p: Vector3; q: Quaternion } => {
    let m = memo.get(i);
    if (m) return m;
    const own = p.turns.get(s.names[i]), up = s.parent[i];
    if (up < 0) {
      m = { p: s.at[i].clone().add(new Vector3(p.x, p.y, p.z).multiplyScalar(L)), q: new Quaternion().setFromAxisAngle(Y, p.left * DEG).multiply(new Quaternion().setFromAxisAngle(X, -p.up * DEG)).multiply(new Quaternion().setFromAxisAngle(Z, p.roll * DEG)) };
    } else { const u = of(up); m = { p: s.at[i].clone().sub(s.at[up]).applyQuaternion(u.q).add(u.p), q: u.q.clone() }; }
    if (own) m.q.multiply(own);
    memo.set(i, m);
    return m;
  };
  return of;
}
interface Held { k: number; at: Vector3 | null }
const HELD = new WeakMap<APose, Map<string, Held[]>>();
export const heldOf = (p: APose): Map<string, Held[]> => { let h = HELD.get(p); if (!h) HELD.set(p, (h = new Map())); return h; };
/** The legs meant by an id: one, `'F'`, `'M'`, `'H'` (as `APose.leg` has them), `'W'` all it walks on, `'A'` its pincers, `'*'` all. */
export const legIds = (p: APose, id: string): string[] => p.skel.legs.filter((l) => id === '*' || l.id === id || (id === 'W' ? !l.id.endsWith('A') : id === 'A' ? l.id.endsWith('A') : id.length === 1 && l.kind === (id === 'F' ? 'fore' : id === 'H' ? 'hind' : 'mid'))).map((l) => l.id);
const hold = (p: APose, id: string, k: number, at: Vector3 | null): void => { if (k <= 0) return; const h = heldOf(p); h.set(id, [...(h.get(id) ?? []), { k: Math.min(1, k), at }]); };
/** A leg or a pincer (or several: `legIds`) that goes with the body, `k` of the way (0 to 1): its foot so far to its own outside, up and ahead of where it stands at rest, in leg lengths. 'F' without numbers: taken off the ground as they are. */
export function lift(p: APose, L: number, id: string, k: number, o: { out?: number; up?: number; ahead?: number } = {}): APose {
  for (const i of legIds(p, id)) { const l = p.skel.legs.find((x) => x.id === i)!; hold(p, i, k, p.skel.at[p.skel.index[l.toe]].clone().add(new Vector3((o.out ?? 0) * l.side, o.up ?? 0, o.ahead ?? 0).multiplyScalar(L))); }
  return p;
}
/** What `go` and `p.leg` say of these legs is said in the body's own space, `k` of the way: walking up a wall, round a web, in the air. */
export function aboard(p: APose, id: string, k = 1): APose {
  for (const i of legIds(p, id)) hold(p, i, k, null);
  return p;
}
/** How long a leg is, stretched out. */
export const longOf = (s: Skel, id: string): number => { const l = s.legs.find((x) => x.id === id)!, js = [...l.bones, l.toe].map((b) => s.at[s.index[b]]); return js.slice(1).reduce((a, j, i) => a + j.distanceTo(js[i]), 0); };
/** The same said by which way it points from where it hangs, whatever the breed: `way` degrees from straight out (90 ahead), `up` degrees over level, `far` how much of its length it is stretched. */
export function point(p: APose, id: string, k: number, o: { way: number; up: number; far?: number }): APose {
  for (const i of legIds(p, id)) { const l = p.skel.legs.find((x) => x.id === i)!, r = longOf(p.skel, i) * (o.far ?? 0.85), c = Math.cos(o.up * DEG); hold(p, i, k, p.skel.at[p.skel.index[l.bones[0]]].clone().add(new Vector3(Math.cos(o.way * DEG) * c * l.side, Math.sin(o.up * DEG), Math.sin(o.way * DEG) * c).multiplyScalar(r))); }
  return p;
}
/** The same to a place of the body as it is modelled: `bring(p, 'L1', k, crawlerOf(p.skel).mouth)`; x is to the leg's own side. */
export function bring(p: APose, id: string, k: number, at: V3): APose {
  for (const i of legIds(p, id)) { const l = p.skel.legs.find((x) => x.id === i)!; hold(p, i, k, new Vector3(at[0] * l.side, at[1], at[2])); }
  return p;
}
/** How low the lowest place of the trunk is in this pose, over the ground. */
export function lowest(p: APose, L: number): number {
  const at = frames(p, L), v = new Vector3(), { probes } = crawlerOf(p.skel);
  let low = Infinity;
  for (const q of probes) { const b = at(q.bone); low = Math.min(low, v.copy(q.at).sub(p.skel.at[q.bone]).applyQuaternion(b.q).y + b.p.y); }
  return isFinite(low) ? low : 0;
}
/** What is worked out when a clip has said all of its pose (`alive` in clips/crawler.ts calls it): pincers and lifted legs, the trunk out of the ground, bones that hang upright. */
export function settle(p: APose, L: number): void {
  const s = p.skel, info = crawlerOf(s), held = heldOf(p);
  // a hind body that would go into the ground is turned up where it hangs, before all of it has to rise
  const hind = s.roles.back.map((b) => s.index[b]);
  for (let n = 0; n < 3 && hind.length; n++) {
    const go = frames(p, L), v = new Vector3(), t = new Vector3(0, 0, 0);
    for (const q of info.probes) if (hind.includes(q.bone)) { const b = go(q.bone); v.copy(q.at).sub(s.at[q.bone]).applyQuaternion(b.q).add(b.p); if (v.y < t.y) t.copy(v); }
    if (t.y > -1e-4) break;
    const root = go(hind[0]).p, d = t.clone().sub(root), l = d.length() || 1, ax = d.clone().cross(Y);
    if (ax.lengthSq() < 1e-10) break;
    const u = go(s.parent[hind[0]]).q, turn = new Quaternion().setFromAxisAngle(ax.normalize(), Math.min(0.5, Math.asin(clamp(-root.y / l, -1, 0.95)) - Math.asin(clamp(d.y / l, -1, 1)))), name = s.names[hind[0]];
    p.turns.set(name, u.clone().invert().multiply(turn).multiply(u).multiply(p.turns.get(name) ?? new Quaternion()));
  }
  const low = lowest(p, L) + p.sink * L;
  if (low < 0) p.y -= low / L;
  const at = frames(p, L), yaw = new Quaternion().setFromAxisAngle(Y, p.left * DEG);
  for (const b of ['Tow', ...info.ways.plumb]) if (s.has(b)) { const q = at(s.parent[s.index[b]]).q.clone().invert().multiply(yaw).multiply(p.turns.get(b) ?? new Quaternion()); p.turns.set(b, q); }
  // jaws, palps and feelers that would go into the ground are turned up at their root
  for (const c of info.thin) for (let n = 0; n < 3; n++) {
    const go = frames(p, L), is = c.bones.map((b) => s.index[b]), last = go(is[is.length - 1]), pts = [...is.slice(1).map((i) => go(i).p), c.tip.clone().sub(s.at[is[is.length - 1]]).applyQuaternion(last.q).add(last.p)], t = pts.reduce((a, b) => (b.y < a.y ? b : a));
    if (t.y > c.r - 1e-4) break;
    const root = go(is[0]).p, d = t.clone().sub(root), l = d.length() || 1, ax = d.clone().cross(Y);
    if (ax.lengthSq() < 1e-10) ax.set(-1, 0, 0);
    const u = go(s.parent[is[0]]).q, turn = new Quaternion().setFromAxisAngle(ax.normalize(), Math.asin(clamp((c.r - root.y) / l, -1, 0.95)) - Math.asin(clamp(d.y / l, -1, 1)));
    p.turns.set(c.bones[0], u.clone().invert().multiply(turn).multiply(u).multiply(p.turns.get(c.bones[0]) ?? new Quaternion()));
  }
  for (const l of s.legs) {
    const list = held.get(l.id) ?? [], arm = info.arms.includes(l.id), ball = s.at[s.index[l.toe]], g = p.legs[l.id];
    if (arm) list.unshift({ k: 1, at: ball.clone().add(new Vector3(g.out * l.side, g.up, g.ahead).multiplyScalar(L)) });
    if (!list.length) continue;
    const hi = s.index[l.bones[0]], on = at(s.parent[hi]), rest = s.at[s.parent[hi]], hip = s.at[hi].clone().sub(rest).applyQuaternion(on.q).add(on.p), long = longOf(s, l.id), w = ball.clone().add(new Vector3(g.out * l.side, g.up, g.ahead).multiplyScalar(L)), own = w.clone();
    let ground = 1;
    for (const h of list) {
      const t = (h.at ?? own).clone().sub(rest).applyQuaternion(on.q).add(on.p), d = t.sub(hip), r = d.length() || 1;
      w.lerp(d.multiplyScalar(clamp(r, 0.3 * long, 0.965 * long) / r).add(hip), h.k);
      ground *= 1 - h.k;
    }
    // (a foot that goes with the body does not go into the ground either, and is not asked further than it reaches)
    if (!arm) w.y = Math.max(w.y, ball.y);
    else {
      // a claw goes some of the way its arm does, and over the ground
      const own = info.claws[l.side > 0 ? 0 : 1], a = ball.clone().sub(s.at[hi]).normalize(), b = w.clone().sub(hip).normalize().applyQuaternion(on.q.clone().invert()), name = (l.side > 0 ? 'Left' : 'Right') + 'Claw', q = on.q.clone().multiply(new Quaternion().slerp(new Quaternion().setFromUnitVectors(a, b), 0.62)).multiply(p.turns.get(name) ?? new Quaternion());
      if (own) {
        w.y = Math.max(w.y, own.r * 1.05);
        const t = own.tip.clone().applyQuaternion(q), l2 = t.length(), want = (own.r * 0.45 - w.y) / l2;
        if (t.y / l2 < want) q.premultiply(new Quaternion().setFromAxisAngle(t.clone().cross(Y).normalize(), Math.asin(clamp(want, -1, 1)) - Math.asin(clamp(t.y / l2, -1, 1)))), t.copy(own.tip).applyQuaternion(q);
        w.y = Math.max(w.y, own.r * 1.05 - 0.45 * t.y);
      }
      p.turns.set(name, q);
    }
    const d = w.clone().sub(hip), r = d.length();
    if (r > 0.98 * long && ground < 0.98) w.copy(hip).addScaledVector(d, (0.98 * long) / r);
    g.out = ((w.x - ball.x) * l.side) / L;
    g.up = (w.y - ball.y) / L;
    g.ahead = (w.z - ball.z) / L;
    if (arm) (g.flat = 1), (g.toe = 0), (g.tip = 0);
    else g.flat *= ground;
  }
  held.clear();
}
/** A thing modelled tiny on a bone of its own, made `big` times as big: there in this clip only. */
export function show(p: APose, bone: string, big: number): APose {
  if (p.skel.has(bone)) p.scales.set(bone, [big, big, big]), p.turn(bone, 0.3);
  return p;
}
/** The way a bone turns about any axis, degrees. */
export function spin(p: APose, bone: string, axis: V3, deg: number): APose {
  if (!p.skel.has(bone) || !deg) return p;
  let q = p.turns.get(bone);
  if (!q) p.turns.set(bone, (q = new Quaternion()));
  q.multiply(new Quaternion().setFromAxisAngle(v3(axis).normalize(), deg * DEG));
  return p;
}
export { TAU };
