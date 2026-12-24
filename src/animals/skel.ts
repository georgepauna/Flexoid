import { Vector3 } from 'three';
import { BONE_COUNT, Skin } from '../core/bones';

export type V3 = [number, number, number];
/** A place in the side view, for what lies on the middle line: [y, z]. */
export type YZ = [number, number];

/** A leg as the solver has it: its joints from where it hangs on the trunk to the ball of the foot, and the toe. */
export interface LegDef {
  /** FL, FR, HL, HR on four legs; L and R on two; L1, R1, L2 … on more. */
  id: string;
  side: 1 | -1;
  /** 'fore' legs hang on the chest, 'hind' legs on the hips; a leg of six or eight is 'mid'. */
  kind: 'fore' | 'hind' | 'mid';
  /** From the hip (or the shoulder) down: every bone but the toe. The first two at least. */
  bones: string[];
  /** The bone whose joint is the ball of the foot: what is put on the ground. */
  toe: string;
  /** The shoulder blade, which goes with a foreleg's swing. */
  blade?: string;
  /** How much of a leg's folding each joint after the first takes. Default 1 each. */
  fold?: number[];
  /** Which way a joint bends that is (nearly) straight at rest: the axis its lower bone turns about to fold. */
  axis?: V3;
}

/** What the pose language calls by name: chains of bones from the trunk outward. */
export interface Roles {
  /** The trunk ahead of the root bone, and behind it, from the root outward. */
  front: string[];
  back: string[];
  neck: string[];
  head: string;
  jaw?: string;
  tail: string[];
  /** Pairs, named without their side: ears from the root outward, eyes, upper lids. */
  ears: string[];
  eye?: string;
  lid?: string;
  /** A wing from the shoulder outward, without its side. */
  wing: string[];
}

export const otherSide = (n: string): string => (n.startsWith('Left') ? 'Right' + n.slice(4) : n.startsWith('Right') ? 'Left' + n.slice(5) : n);

/**
 * An animal's skeleton as it stands: joints by name, in reference units (an animal about 1 long or high, whatever its
 * real size), +Y up, facing +Z, its left at +X. Every bone lies unturned at rest. The first is the root.
 */
export class Skel {
  names: string[] = [];
  parent: number[] = [];
  at: Vector3[] = [];
  index: Record<string, number> = {};
  legs: LegDef[] = [];
  /** The line the left eye's upper lid turns about to shut (the right one's is its mirror image): `Kit.eye` sets it by the way the eye looks. */
  lidAxis: V3 = [1, 0, 0];
  /** It hangs in the water and has no ground to stand on: a fish, a squid. */
  afloat = false;
  /** It lives on the bed of the water, which is its ground, y = 0: an octopus, a sea slug. (For all others y = 0 is the surface in a clip of the kind `water`.) */
  bed = false;
  roles: Roles = { front: [], back: [], neck: [], head: '', tail: [], ears: [], wing: [] };

  bone(name: string, parent: string | null, at: V3): this {
    if (name in this.index) throw new Error(`bone ${name} is there twice`);
    if (parent !== null && !(parent in this.index)) throw new Error(`bone ${name}: no parent ${parent}`);
    if (this.names.length >= BONE_COUNT) throw new Error(`more than ${BONE_COUNT} bones`);
    this.index[name] = this.names.length;
    this.names.push(name);
    this.parent.push(parent === null ? -1 : this.index[parent]);
    this.at.push(new Vector3(...at));
    return this;
  }
  /** The bone on both sides: `at` is the left one's place. A parent that is itself a pair is named without its side. */
  pair(name: string, parent: string, at: V3): this {
    for (const [side, s] of [['Left', 1], ['Right', -1]] as const) this.bone(side + name, side + parent in this.index ? side + parent : parent, [at[0] * s, at[1], at[2]]);
    return this;
  }
  has(name: string): boolean {
    return name in this.index;
  }
  /** Where a joint is, as numbers. */
  j(name: string): V3 {
    const i = this.index[name];
    if (i === undefined) throw new Error(`no bone ${name}`);
    const v = this.at[i];
    return [v.x, v.y, v.z];
  }
  /** Bone weights by name. */
  skin(w: Record<string, number>): Skin {
    const s = new Float32Array(BONE_COUNT);
    for (const k in w) {
      if (!(k in this.index)) throw new Error(`no bone ${k}`);
      s[this.index[k]] = w[k];
    }
    return s;
  }
  isUnder(name: string, above: string): boolean {
    for (let i = this.index[name]; i >= 0; i = this.parent[i]) if (this.names[i] === above) return true;
    return false;
  }
}

/** The joints of an animal on four legs as they are seen from its left side, [y, z] each; `x` is how far out a leg stands. */
export interface QuadJoints {
  /** The root, in the middle of the back; the loin and the hips behind it, the chest ahead of it. */
  body: YZ;
  loin: YZ;
  hips: YZ;
  chest: YZ;
  /** From the root of the neck to just before the head. */
  neck: YZ[];
  head: YZ;
  /** The jaw's hinge. */
  jaw: YZ;
  /** From the root of the tail to its end: one bone less than points. */
  tail: YZ[];
  /** `x` where the leg hangs, `foot` where it stands (default: the same). */
  fore: { x: number; foot?: number; blade: YZ; shoulder: YZ; elbow: YZ; wrist: YZ; ball: YZ };
  hind: { x: number; foot?: number; hip: YZ; knee: YZ; hock: YZ; ball: YZ };
  eye?: V3;
  /** The root of the ear, its middle and (not a bone, only where it points) its tip. */
  ear?: V3[];
}

/** The skeleton of an animal on four legs. */
export function quadruped(q: QuadJoints): Skel {
  const s = new Skel(), mid = ([y, z]: YZ): V3 => [0, y, z];
  s.bone('Body', null, mid(q.body)).bone('Loin', 'Body', mid(q.loin)).bone('Hips', 'Loin', mid(q.hips)).bone('Chest', 'Body', mid(q.chest));
  const neck = q.neck.map((_, i) => `Neck${i + 1}`);
  neck.forEach((n, i) => s.bone(n, i ? neck[i - 1] : 'Chest', mid(q.neck[i])));
  s.bone('Head', neck[neck.length - 1] ?? 'Chest', mid(q.head)).bone('Jaw', 'Head', mid(q.jaw));
  if (q.eye) s.pair('Eye', 'Head', q.eye).pair('Lid', 'Head', q.eye);
  const ears = q.ear ? q.ear.slice(0, -1).map((_, i) => (i ? `Ear${i + 1}` : 'Ear')) : [];
  ears.forEach((n, i) => s.pair(n, i ? ears[i - 1] : 'Head', q.ear![i]));
  const tail = q.tail.slice(0, -1).map((_, i) => `Tail${i + 1}`);
  tail.forEach((n, i) => s.bone(n, i ? tail[i - 1] : 'Hips', mid(q.tail[i])));
  const { fore: f, hind: h } = q, along = (a: number, b: number | undefined, y: number, top: number, low: number) => a + ((b ?? a) - a) * Math.min(1, Math.max(0, (top - y) / (top - low)));
  const fx = (p: YZ) => along(f.x, f.foot, p[0], f.shoulder[0], f.ball[0]), hx = (p: YZ) => along(h.x, h.foot, p[0], h.hip[0], h.ball[0]);
  s.pair('Blade', 'Chest', [f.x * 0.8, ...f.blade]);
  for (const [n, up, p] of [['UpperArm', 'Blade', f.shoulder], ['Forearm', 'UpperArm', f.elbow], ['Hand', 'Forearm', f.wrist], ['Paw', 'Hand', f.ball]] as const) s.pair(n, up, [fx(p), ...p]);
  for (const [n, up, p] of [['Thigh', 'Hips', h.hip], ['Shin', 'Thigh', h.knee], ['Foot', 'Shin', h.hock], ['Toe', 'Foot', h.ball]] as const) s.pair(n, up, [hx(p), ...p]);
  for (const [side, sg, c] of [['Left', 1, 'L'], ['Right', -1, 'R']] as const) {
    s.legs.push({ id: 'F' + c, side: sg, kind: 'fore', bones: ['UpperArm', 'Forearm', 'Hand'].map((n) => side + n), toe: side + 'Paw', blade: side + 'Blade', fold: [1, 0.12], axis: [-1, 0, 0] });
    s.legs.push({ id: 'H' + c, side: sg, kind: 'hind', bones: ['Thigh', 'Shin', 'Foot'].map((n) => side + n), toe: side + 'Toe', fold: [1, 0.85], axis: [1, 0, 0] });
  }
  s.roles = { front: ['Chest'], back: ['Loin', 'Hips'], neck, head: 'Head', jaw: 'Jaw', tail, ears, eye: q.eye ? 'Eye' : undefined, lid: q.eye ? 'Lid' : undefined, wing: [] };
  return s;
}

/**
 * The same joints with other proportions: `legs`, `trunk`, `neck`, `tail` as factors on lengths, `head` on the head's
 * own size (what sits on it goes with it), `wide` on how far apart the legs stand. The feet stay on the ground.
 */
export function shaped(q: QuadJoints, k: { legs?: number; trunk?: number; neck?: number; tail?: number; head?: number; wide?: number }): QuadJoints {
  const { legs = 1, trunk = 1, neck = 1, tail = 1, head = 1, wide = 1 } = k;
  const mz = q.body[1], hipY = q.hind.hip[0] - q.hind.ball[0], shY = q.fore.shoulder[0] - q.fore.ball[0];
  // what is under a joint shrinks towards the ground, and what is over it comes down with it: by the hind leg behind, by the foreleg ahead
  const drop = (z: number) => { const t = Math.min(1, Math.max(0, (z - q.hind.hip[1]) / (q.fore.shoulder[1] - q.hind.hip[1]))); return (legs - 1) * (hipY + (shY - hipY) * t); };
  const long = (z: number) => mz + (z - mz) * trunk;
  const T = ([y, z]: YZ): YZ => [y + drop(z), long(z)];
  // a leg goes with the joint it hangs on, its own points along it only
  // (the foot keeps its height: a short leg has no flatter paw)
  const leg = (from: YZ, foot: number) => ([y, z]: YZ): YZ => (y >= from[0] ? [y + (legs - 1) * (from[0] - foot), z + long(from[1]) - from[1]] : [foot + (y - foot) * legs, z + long(from[1]) - from[1]]);
  const n0 = q.neck[0] ?? q.head, n1 = T(n0), N = ([y, z]: YZ): YZ => [n1[0] + (y - n0[0]) * neck, n1[1] + (z - n0[1]) * neck];
  const h1 = N(q.head), H = ([y, z]: YZ): YZ => [h1[0] + (y - q.head[0]) * head, h1[1] + (z - q.head[1]) * head], H3 = ([x, y, z]: V3): V3 => [x * head, ...H([y, z])];
  const t0 = q.tail[0], t1 = T(t0), W = <L extends { x: number; foot?: number }>(l: L) => ({ x: l.x * wide, foot: l.foot === undefined ? undefined : l.foot * wide });
  const F = leg(q.fore.shoulder, q.fore.ball[0]), B = leg(q.hind.hip, q.hind.ball[0]);
  return {
    body: T(q.body), loin: T(q.loin), hips: T(q.hips), chest: T(q.chest), neck: q.neck.map(N), head: h1, jaw: H(q.jaw),
    tail: q.tail.map(([y, z]) => [t1[0] + (y - t0[0]) * tail, t1[1] + (z - t0[1]) * tail] as YZ),
    fore: { ...W(q.fore), blade: F(q.fore.blade), shoulder: F(q.fore.shoulder), elbow: F(q.fore.elbow), wrist: F(q.fore.wrist), ball: F(q.fore.ball) },
    hind: { ...W(q.hind), hip: B(q.hind.hip), knee: B(q.hind.knee), hock: B(q.hind.hock), ball: B(q.hind.ball) },
    eye: q.eye && H3(q.eye), ear: q.ear?.map(H3),
  };
}
