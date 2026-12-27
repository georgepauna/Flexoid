import { Matrix4, Quaternion, Vector3 } from 'three';
import { clamp, lerp, smoothstep, TAU } from '../core/math';
import { LegDef, Skel, V3 } from './skel';

const DEG = Math.PI / 180;
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const ONE = new Vector3(1, 1, 1), _m = new Matrix4(), _q = new Quaternion(), _v = new Vector3(), _w = new Vector3(), _far = new Vector3();

/** What a leg does in a pose. Lengths are in leg lengths (`Solver.L`), so a pose fits a mouse and an elephant. */
export interface LegPose {
  /** Where the ball of the foot is, from where it stands at rest: to its own outside, up, ahead. */
  out: number;
  up: number;
  ahead: number;
  /** How much the foot lies on the ground (1: flat on it, whatever the leg does; 0: it hangs from the leg). */
  flat: number;
  /** The foot's own pitch on the ground, degrees: over 0 the heel (or the back of the hoof) comes up and it stands on its tip. */
  tip: number;
  /** The toe curled back under the foot while it is in the air, degrees. */
  curl: number;
  /** The last joint before the foot (the wrist, the hock) folded by so many degrees more than the leg's length asks: a foreleg brought forward with its wrist bent. */
  flex: number;
  /** How far the last long bone (the cannon bone, the heel to the ball) is laid down flat on the ground: a sitting dog's hind foot, a hare's. */
  lay: number;
  /** The knee (or the elbow) turned out, degrees. */
  splay: number;
  /** The foot turned out, degrees. */
  toe: number;
  /** The leg set by its joints and not by its foot, so much of it (0 to 1): degrees for each bone from the hip down and the toe last, over 0 swinging what is below it forward and up. */
  free: number;
  joints: number[];
}
const LEG: LegPose = { out: 0, up: 0, ahead: 0, flat: 1, tip: 0, curl: 0, flex: 0, lay: 0, splay: 0, toe: 0, free: 0, joints: [] };

/** A turn of the neck, the head, the trunk: degrees up, to its left, and tilted (its left ear down). */
export interface Turn {
  up?: number;
  left?: number;
  tilt?: number;
}

/**
 * One moment of a clip, said in an animal's own words: where the trunk is, what the legs, the neck, the tail and the
 * ears do. Everything starts at rest (standing as it is modelled) in every frame; angles are degrees, lengths leg
 * lengths. What is called twice adds up.
 */
export class APose {
  /** The trunk moved: to its left, up, ahead, in leg lengths; and turned about the root: nose up, to the left, rolled (left side up). */
  x = 0;
  y = 0;
  z = 0;
  up = 0;
  left = 0;
  roll = 0;
  /** So much (0 to 1) of the trunk's height is given by the ground: it lies on it with whatever is lowest, `sink` leg lengths into it. */
  lie = 0;
  sink = 0;
  /**
   * The muzzle brought to a height over the ground (`y`, leg lengths), `k` of the way from where the head is, the head
   * pointing `pitch` degrees up (under 0: down). The solver finds how far the neck has to bend for it, and where the
   * neck is too short, how far the forehand has to come down between spread legs. `bend` is the most the neck bends,
   * in degrees all together. For eating, drinking, sniffing.
   */
  muzzle: { k: number; y: number; pitch: number; bend?: number } | null = null;
  /** The tail may go through the ground (it is water, or air). */
  through = false;
  /** How deep it lies in the water: when all the rest is done, the whole of it is let down by so many leg lengths (`waterline`). In a clip of the kind `water` the surface is y = 0. */
  draft = 0;
  legs: Record<string, LegPose> = {};
  turns = new Map<string, Quaternion>();
  /** Bones made bigger or smaller, for a breath or a throat (use sparingly: a bone's children go with it). */
  scales = new Map<string, V3>();
  constructor(public skel: Skel) {
    for (const l of skel.legs) this.legs[l.id] = { ...LEG, joints: [] };
  }

  /** Any bone turned about the animal's own axes, degrees: over 0 about X the front goes down, about Y to the left, about Z the left side up. A bone that is not there is no error. */
  turn(bone: string, x: number, y = 0, z = 0): this {
    if (!this.skel.has(bone) || (!x && !y && !z)) return this;
    let q = this.turns.get(bone);
    if (!q) this.turns.set(bone, (q = new Quaternion()));
    q.multiply(_q.setFromAxisAngle(Y, y * DEG)).multiply(_q.setFromAxisAngle(X, x * DEG)).multiply(_q.setFromAxisAngle(Z, z * DEG));
    return this;
  }
  /** Both of a pair, the right one as the left one's mirror image. */
  both(name: string, x: number, y = 0, z = 0): this {
    return this.turn('Left' + name, x, y, z).turn('Right' + name, x, -y, -z);
  }
  private spread(bones: string[], t: Turn, sign = 1, weight?: (i: number) => number): this {
    const w = bones.map((_, i) => weight?.(i) ?? 1), sum = w.reduce((a, b) => a + b, 0) || 1;
    bones.forEach((b, i) => this.turn(b, (-(t.up ?? 0) * sign * w[i]) / sum, ((t.left ?? 0) * sign * w[i]) / sum, (-(t.tilt ?? 0) * w[i]) / sum));
    return this;
  }
  /** The neck, all of its bones together. */
  neck(t: Turn): this {
    return this.spread(this.skel.roles.neck, t);
  }
  head(t: Turn): this {
    return this.spread([this.skel.roles.head], t);
  }
  /** The head kept looking as it did (`much` of it) whatever neck and trunk have done up and down: call it after them. */
  level(much = 1): this {
    let up = this.up;
    for (const b of [...this.skel.roles.front, ...this.skel.roles.neck]) {
      const q = this.turns.get(b);
      if (q) up -= (2 * Math.atan2(q.x, q.w)) / DEG;
    }
    return this.head({ up: -up * much });
  }
  /** The back: `arch` over 0 rounds it up as a cat does, under 0 lets it sag; `left` bends the whole trunk into a curve; `twist` turns the shoulders against the hips. */
  spine(o: { arch?: number; left?: number; twist?: number }): this {
    const { front, back } = this.skel.roles, a = (o.arch ?? 0) / 2, l = (o.left ?? 0) / 2, t = (o.twist ?? 0) / 2;
    front.forEach((b) => this.turn(b, a / front.length, l / front.length, t / front.length));
    back.forEach((b) => this.turn(b, -a / back.length, -l / back.length, -t / back.length));
    return this;
  }
  /** The hips tucked under (over 0) or tipped up behind, and turned. */
  hips(tuck: number, left = 0, roll = 0): this {
    return this.turn(this.skel.roles.back[this.skel.roles.back.length - 1], -tuck, -left, roll);
  }
  /**
   * The tail: `up` and `left` move all of it as one stiff piece from its root, `curl` bends it up along its length and
   * `sweep` to the left; `wave` is a wave that runs down it (degrees a bone), `at` where in its round it is (0 to 1), `turns` how much of a round lies on the tail.
   */
  tail(o: { up?: number; left?: number; curl?: number; sweep?: number; wave?: number; at?: number; turns?: number; dip?: number }): this {
    const t = this.skel.roles.tail, n = t.length;
    t.forEach((b, i) => {
      const root = i === 0 ? 1 : 0, s = Math.sin(TAU * ((o.at ?? 0) - ((o.turns ?? 0.5) * i) / Math.max(1, n))) * (o.wave ?? 0) * (0.5 + 0.5 * (i / Math.max(1, n - 1)));
      this.turn(b, (o.up ?? 0) * root + (o.curl ?? 0) / n + Math.sin(TAU * ((o.at ?? 0) - ((o.turns ?? 0.5) * i) / Math.max(1, n))) * (o.dip ?? 0), -((o.left ?? 0) * root + (o.sweep ?? 0) / n + s), 0);
    });
    return this;
  }
  /** The jaw open, degrees from shut. */
  jaw(open: number): this {
    if (this.skel.roles.jaw) this.gape += open;
    return this;
  }
  /** What `jaw` has come to: the solver takes off it what the mouth is open by as it is modelled. */
  gape = 0;
  /** The eyes shut, 0 to 1. */
  blink(shut: number): this {
    this.shut = Math.max(this.shut, shut);
    return this;
  }
  shut = 0;
  /** Where the eyes look, degrees. */
  look(left: number, up = 0): this {
    if (this.skel.roles.eye) for (const s of ['Left', 'Right']) this.turn(s + this.skel.roles.eye, -up, left);
    return this;
  }
  /** The ears: `back` laid back (under 0: pricked forward), `out` let down to the sides, `turn` their openings turned outward. One `side`, or both. */
  ears(o: { back?: number; out?: number; turn?: number }, side?: 'L' | 'R'): this {
    const e = this.skel.roles.ears[0];
    if (e) for (const [s, g] of [['L', 1], ['R', -1]] as const) if (!side || side === s) this.turn((s === 'L' ? 'Left' : 'Right') + e, -(o.back ?? 0), (o.turn ?? 0) * g, -(o.out ?? 0) * g);
    return this;
  }
  /** Some of a leg's pose set: `p.leg('FL', { up: 0.2 })`; several legs: `p.leg('F', …)` (both fore), `'H'`, `'*'`. */
  leg(id: string, o: Partial<LegPose>): this {
    for (const k in this.legs) if (id === '*' || k === id || (id.length === 1 && this.skel.legs.find((l) => l.id === k)?.kind === (id === 'F' ? 'fore' : id === 'H' ? 'hind' : 'mid'))) Object.assign(this.legs[k], o);
    return this;
  }
  /** The same, added to what is there. */
  shift(id: string, o: Partial<Record<'out' | 'up' | 'ahead' | 'tip' | 'flex' | 'splay' | 'toe', number>>): this {
    for (const k in this.legs) if (id === '*' || k === id || (id.length === 1 && this.skel.legs.find((l) => l.id === k)?.kind === (id === 'F' ? 'fore' : id === 'H' ? 'hind' : 'mid'))) for (const c in o) this.legs[k][c as 'out'] += o[c as 'out']!;
    return this;
  }
  /** So much of the way (0 to 1) from this pose to another. */
  toward(o: APose, k: number): this {
    if (k <= 0) return this;
    for (const c of ['x', 'y', 'z', 'up', 'left', 'roll', 'lie', 'sink', 'draft', 'gape', 'shut'] as const) this[c] = lerp(this[c], o[c], k);
    for (const id in this.legs) {
      const l = this.legs[id], m = o.legs[id], n = Math.max(l.joints.length, m.joints.length);
      for (const c of ['out', 'up', 'ahead', 'flat', 'tip', 'curl', 'flex', 'lay', 'splay', 'toe', 'free'] as const) l[c] = lerp(l[c], m[c], k);
      l.joints = Array.from({ length: n }, (_, i) => lerp(l.joints[i] ?? 0, m.joints[i] ?? 0, k));
    }
    for (const b of new Set([...this.turns.keys(), ...o.turns.keys()])) this.turns.set(b, (this.turns.get(b) ?? new Quaternion()).slerp(o.turns.get(b) ?? new Quaternion(), k));
    for (const b of new Set([...this.scales.keys(), ...o.scales.keys()])) { const s = this.scales.get(b) ?? [1, 1, 1], t = o.scales.get(b) ?? [1, 1, 1]; this.scales.set(b, [lerp(s[0], t[0], k), lerp(s[1], t[1], k), lerp(s[2], t[2], k)]); }
    const m = this.muzzle, n = o.muzzle;
    if (m || n) this.muzzle = { ...(m ?? n!), k: lerp(m?.k ?? 0, n?.k ?? 0, k) };
    return this;
  }
  /** Breathing: the chest and the neck a little up and down, `at` in rounds. */
  breathe(at: number, much = 1): this {
    const s = Math.sin(TAU * at) * much;
    this.y += 0.004 * s;
    this.spine({ arch: 1.1 * s });
    this.neck({ up: 1.4 * s });
    return this;
  }
}

/** One solved frame: where the root is (reference units), every bone's own turn, and what the legs could not do. */
export interface AFrame {
  root: Vector3;
  q: Quaternion[];
  scale: (V3 | null)[];
  /** By leg: how far its foot is from where it was asked for, in leg lengths (0 where it reaches). */
  short: Record<string, number>;
}

/** Points of the skin with their bones, for the solver to know how low a body lies. */
export interface Probes {
  at: Float32Array;
  si: Uint16Array;
  sw: Float32Array;
}

interface LegRest {
  def: LegDef;
  bones: number[];
  toe: number;
  hang: number;
  /** From joint to joint, as it stands; the axes it folds about, and how far each joint is bent. */
  v: Vector3[];
  axis: Vector3[];
  bent: number[];
  ball: Vector3;
  fold: number[];
  length: number;
}

/**
 * Turns poses into bones: the trunk first, then each leg brought to where its foot is asked for. A leg folds and
 * stretches in all its joints at once, each by its share (`LegDef.fold`), as the tendons of a real one have it do.
 */
export class Solver {
  /** The leg length poses are measured in: from the ground to the hip, the mean of the legs. */
  L: number;
  /** Half as thick as the tail is at each of its joints: how high they lie on the ground (reference units). */
  tailThick: number[] = [];
  /** The end of the muzzle: its bone and where it is from that bone's joint. */
  nose: { bone: number; at: Vector3 } | null = null;
  private legs: LegRest[];
  private off: Vector3[];
  /** Where each bone is and how it is turned; `m` as well where it or one before it is scaled, which goes down the whole chain. */
  private world: { p: Vector3; q: Quaternion; m: Matrix4 | null }[];
  constructor(public skel: Skel, private jawOpen = 0, private lidShut = 80, private probes: Probes | null = null) {
    const { at, parent } = skel;
    this.off = at.map((p, i) => (parent[i] < 0 ? p.clone() : p.clone().sub(at[parent[i]])));
    this.world = at.map(() => ({ p: new Vector3(), q: new Quaternion(), m: null }));
    this.legs = skel.legs.map((def) => {
      const bones = def.bones.map((b) => skel.index[b]), toe = skel.index[def.toe], js = [...bones, toe].map((i) => at[i]), v = bones.map((_, i) => js[i + 1].clone().sub(js[i]));
      const axis: Vector3[] = [], bent: number[] = [];
      for (let i = 1; i < v.length; i++) {
        const n = new Vector3().crossVectors(v[i - 1], v[i]), s = n.length() / (v[i - 1].length() * v[i].length()), own = def.axis ? new Vector3(...def.axis) : null;
        // (joints down a leg bend one way and the other in turn; one that is all but straight goes by its neighbour, or by what the leg says)
        if (own) (own.multiplyScalar(i % 2 ? 1 : -1)), axis.push(s > 0.05 && Math.abs(n.dot(own)) > 0.5 * n.length() ? n.normalize().multiplyScalar(Math.sign(n.dot(own))) : own);
        else axis.push(s > 0.02 ? n.normalize() : axis.length ? axis[axis.length - 1].clone().negate() : new Vector3(1, 0, 0));
        const d = new Vector3().crossVectors(v[i - 1], v[i]).dot(axis[i - 1]);
        bent.push(Math.atan2(d, v[i - 1].dot(v[i])));
      }
      return { def, bones, toe, hang: parent[bones[0]], v, axis, bent, ball: at[toe].clone(), fold: v.slice(1).map((_, i) => def.fold?.[i] ?? 1), length: v.reduce((a, b) => a + b.length(), 0) };
    });
    this.L = this.legs.length ? this.legs.reduce((a, l) => a + (at[l.bones[0]].y - l.ball.y), 0) / this.legs.length : skel.at[0].y || 1;
  }

  /** The bones carried on from the root by their own turns. */
  private walk(f: AFrame): void {
    const { parent } = this.skel;
    for (let i = 0; i < parent.length; i++) {
      const w = this.world[i], up = parent[i];
      const s = f.scale[i], size = s ? _v.set(s[0], s[1], s[2]) : ONE;
      w.m = null;
      if (up < 0) {
        w.p.copy(f.root);
        w.q.copy(f.q[i]);
        if (s) w.m = new Matrix4().compose(w.p, w.q, size);
        continue;
      }
      const u = this.world[up];
      if (s || u.m) w.m = new Matrix4().compose(this.off[i], f.q[i], size).premultiply(u.m ?? _m.compose(u.p, u.q, ONE));
      if (u.m) w.p.copy(this.off[i]).applyMatrix4(u.m);
      else w.p.copy(this.off[i]).applyQuaternion(u.q).add(u.p);
      w.q.copy(u.q).multiply(f.q[i]);
    }
  }
  /** What is at `v` from a bone's joint as modelled, moved as that bone is after the last `solve`. */
  carry(bone: number, v: Vector3): Vector3 {
    const w = this.world[bone];
    return w.m ? v.applyMatrix4(w.m) : v.applyQuaternion(w.q).add(w.p);
  }
  /** Where a bone is after the last `solve`: its joint and its turn in the animal's space (reference units). */
  bone(name: string): { p: Vector3; q: Quaternion } {
    return this.world[this.skel.index[name]];
  }
  /** The lowest the trunk comes, by its probes. */
  private lowest(): number {
    const pr = this.probes;
    if (!pr) return this.world[0].p.y - this.L * 0.3;
    let low = Infinity;
    for (let i = 0; i < pr.at.length / 3; i++) {
      let y = 0;
      for (let k = 0; k < 4; k++) {
        const w = pr.sw[i * 4 + k];
        if (!w) continue;
        const b = pr.si[i * 4 + k], r = this.skel.at[b];
        y += w * this.carry(b, _v.set(pr.at[i * 3] - r.x, pr.at[i * 3 + 1] - r.y, pr.at[i * 3 + 2] - r.z)).y;
      }
      if (y < low) low = y;
    }
    return low;
  }

  solve(p: APose): AFrame {
    const { skel, L } = this, f: AFrame = { root: skel.at[0].clone().add(_v.set(p.x * L, p.y * L, p.z * L)), q: skel.names.map(() => new Quaternion()), scale: skel.names.map(() => null), short: {} };
    p.turns.forEach((q, b) => f.q[skel.index[b]].copy(q));
    p.scales.forEach((s, b) => skel.has(b) && (f.scale[skel.index[b]] = s));
    f.q[0].premultiply(_q.setFromAxisAngle(Z, p.roll * DEG)).premultiply(_q.setFromAxisAngle(X, -p.up * DEG)).premultiply(_q.setFromAxisAngle(Y, p.left * DEG));
    const { jaw, lid } = skel.roles;
    if (jaw) f.q[skel.index[jaw]].multiply(_q.setFromAxisAngle(X, (p.gape - this.jawOpen) * DEG));
    if (lid && p.shut) for (const s of ['Left', 'Right']) { const [x, y, z] = skel.lidAxis, g = s === 'Left' ? 1 : -1; f.q[skel.index[s + lid]].multiply(_q.setFromAxisAngle(_v.set(x, y * g, z * g), p.shut * this.lidShut * DEG)); }
    // the shoulder blades go with the forelegs
    for (const l of this.legs) {
      const b = l.def.blade, g = p.legs[l.def.id];
      if (b) f.q[skel.index[b]].multiply(_q.setFromAxisAngle(X, -clamp(g.ahead * 26 * (1 - g.free), -18, 18) * DEG));
    }
    this.walk(f);
    if (p.lie > 0) {
      const y = f.root.y - this.lowest() - p.sink * L;
      f.root.y = lerp(f.root.y, y, clamp(p.lie, 0, 1));
      this.walk(f);
    }
    if (p.muzzle && p.muzzle.k > 0) this.stoop(f, p, p.muzzle);
    for (const l of this.legs) this.leg(l, p.legs[l.def.id], f, p.through);
    this.walk(f);
    if (!p.through) this.lay(f);
    if (p.draft) (f.root.y -= p.draft * L), this.walk(f);
    return f;
  }

  /** The neck, and the forehand if it must, brought down until the muzzle is where it is asked. */
  private stoop(f: AFrame, p: APose, m: NonNullable<APose['muzzle']>): void {
    const { nose, skel, L } = this;
    if (!nose) return;
    const neck = skel.roles.neck.map((n) => skel.index[n]), head = skel.index[skel.roles.head], was = { root: f.root.clone(), q: f.q.map((q) => q.clone()) }, tail = new Vector3();
    const put = (bend: number, bow: number, k: number): number => {
      f.root.copy(was.root);
      f.root.y -= 0.24 * bow * L * k;
      f.root.z -= 0.05 * bow * L * k;
      f.q[0].copy(was.q[0]).multiply(_q.setFromAxisAngle(X, 20 * bow * k * DEG));
      // (most of it at the root of the neck, where it hangs on the shoulders)
      const w = neck.map((_, i) => 1.5 - i / Math.max(1, neck.length)), sum = w.reduce((a, b) => a + b, 0) || 1;
      neck.forEach((b, i) => f.q[b].copy(was.q[b]).multiply(_q.setFromAxisAngle(X, ((bend * w[i]) / sum) * k * DEG)));
      f.q[head].copy(was.q[head]);
      this.walk(f);
      const up = this.world[skel.parent[head]].q, want = up.clone().invert().multiply(_q.setFromAxisAngle(X, -m.pitch * DEG)).multiply(was.q[head]);
      f.q[head].slerp(want, k);
      this.walk(f);
      return this.carry(nose.bone, tail.copy(nose.at)).y;
    };
    const goal = m.y * L, most = m.bend ?? 45 + 35 * neck.length, find = (fn: (v: number) => number, hi: number): number => {
      let a = 0, b = hi;
      for (let i = 0; i < 12; i++) { const c = (a + b) / 2; if (fn(c) > goal) a = c; else b = c; }
      return (a + b) / 2;
    };
    let bow = 0, bend = 0, low = Infinity, hit = -1;
    // (the first bend that gets there: a long neck curled on past its lowest point comes up again)
    for (let i = 0; i <= 18 && hit < 0; i++) { const v = (most * i) / 18, y = put(v, 0, 1); if (y <= goal) hit = i; if (y < low) (low = y), (bend = v); }
    if (hit > 0) { let a = (most * (hit - 1)) / 18, b = (most * hit) / 18; for (let i = 0; i < 8; i++) { const c = (a + b) / 2; if (put(c, 0, 1) > goal) a = c; else b = c; } bend = (a + b) / 2; }
    else if (hit < 0) { const at = bend; bow = find((v) => put(at, v, 1), 1); }
    put(bend, bow, clamp(m.k, 0, 1));
    const wide = bow * clamp(m.k, 0, 1);
    for (const l of this.legs) if (l.def.kind === 'fore') p.legs[l.def.id].out += 0.2 * wide;
  }

  /** A tail does not go into the ground: each bone of it that would is turned up until its end lies on it. */
  private lay(f: AFrame): void {
    const t = this.skel.roles.tail.map((n) => this.skel.index[n]), n = t.length;
    if (!n || this.world[t[0]].p.y > 3 * this.L) return;
    for (let i = 0; i < n; i++) {
      const w = this.world[t[i]], long = i < n - 1 ? this.off[t[i + 1]] : n > 1 ? _far.copy(this.off[t[n - 1]]) : null;
      if (!long) break;
      const l = long.length() || 1e-6, d = _v.copy(long).applyQuaternion(w.q), low = i < n - 1 ? this.tailThick[i + 1] ?? 0.02 : 0.5 * (this.tailThick[i] ?? 0.02), want = Math.min(0.96, (low - w.p.y) / l), y = d.y / l;
      if (y >= want) continue;
      // (one that hangs nearly straight down is laid out behind, or it would change sides in a moment as it swings)
      const flat = Math.hypot(d.x, d.z) / l, to = _w.set(0, 0, -0.5 * (1 - smoothstep(0, 0.5, flat))).applyQuaternion(this.world[this.skel.parent[t[0]]].q).setY(0);
      to.x += d.x / l;
      to.z += d.z / l;
      if (to.lengthSq() < 1e-8) to.set(0, 0, -1);
      to.normalize().multiplyScalar(Math.sqrt(Math.max(0, 1 - want * want))).setY(want);
      const turn = new Quaternion().setFromUnitVectors(d.multiplyScalar(1 / l), to), up = this.world[this.skel.parent[t[i]]].q;
      f.q[t[i]].premultiply(up.clone().invert().multiply(turn).multiply(up));
      this.walk(f);
    }
  }

  private leg(l: LegRest, g: LegPose, f: AFrame, through = false): void {
    const { L } = this, up = this.world[l.hang], at = this.world[l.bones[0]].p, m = l.v.length, side = l.def.side;
    const back = up.q.clone().invert(), target = _w.set(l.ball.x + g.out * side * L, l.ball.y + g.up * L, l.ball.z + g.ahead * L);
    // everything in the space of the bone the leg hangs on
    const to = target.clone().sub(at).applyQuaternion(back), v = l.v, q: Quaternion[] = v.map(() => new Quaternion());
    const lay = clamp(g.lay, 0, 1), last = v[m - 1], n = lay > 0 && m > 2 ? m - 1 : m;
    const flat = new Vector3(Math.sin(g.toe * DEG * side), 0, Math.cos(g.toe * DEG)).applyQuaternion(back).multiplyScalar(last.length());
    const chain = (end: Vector3, count: number): Vector3 => {
      // folded by `k` in every joint, how far is the end?
      const bend = (k: number): number[] => l.fold.slice(0, count - 1).map((w, i) => {
        const more = w * k + (i === count - 2 && count === m ? g.flex * DEG : 0);
        return clamp(more, -l.bent[i] + 0.04, Math.PI * 0.94 - l.bent[i]);
      });
      const reach = (b: number[]): Vector3 => {
        const e = v[count - 1].clone();
        for (let i = count - 2; i >= 0; i--) e.applyAxisAngle(l.axis[i], b[i]).add(v[i]);
        return e;
      };
      const far = end.length();
      let a = -2, b = 3.2;
      for (let i = 0; i < 26; i++) { const k = (a + b) / 2; if (reach(bend(k)).length() > far) a = k; else b = k; }
      const bends = bend((a + b) / 2), e = reach(bends);
      q[0].setFromUnitVectors(e.clone().normalize(), end.clone().normalize());
      if (g.splay) q[0].premultiply(_q.setFromAxisAngle(_v.copy(end).normalize(), -g.splay * side * DEG));
      bends.forEach((x, i) => q[i + 1].setFromAxisAngle(l.axis[i], x));
      return e.applyQuaternion(q[0]);
    };
    let end = chain(to, m);
    if (n < m) {
      // the last long bone lies on the ground, and the leg is brought to its upper end instead
      const whole = q.reduce((a, b) => a.multiply(b), new Quaternion()), own = last.clone().applyQuaternion(whole), way = own.clone().normalize().lerp(flat.clone().normalize(), lay).normalize().multiplyScalar(last.length());
      const e = chain(to.clone().sub(way), n), above = q.slice(0, n).reduce((a, b) => a.multiply(b), new Quaternion());
      q[m - 1].copy(above.clone().invert()).multiply(new Quaternion().setFromUnitVectors(last.clone().applyQuaternion(above).normalize(), way.clone().normalize())).multiply(above);
      end = e.add(way);
    }
    f.short[l.def.id] = g.free >= 1 ? 0 : (end.distanceTo(to) / L) * (1 - g.free);
    const free = clamp(g.free, 0, 1);
    if (free > 0) for (let i = 0; i < m; i++) q[i].slerp(new Quaternion().setFromAxisAngle(X, -(g.joints[i] ?? 0) * DEG).premultiply(i ? _q.identity() : _q.setFromAxisAngle(Z, g.splay * side * DEG)), free);
    if (free > 0 && !through) {
      // (a leg that is only swung does not go into the ground either: all of it is turned up at the hip until its foot lies there)
      const e = v[m - 1].clone();
      for (let i = m - 2; i >= 0; i--) e.applyQuaternion(q[i + 1]).add(v[i]);
      e.applyQuaternion(q[0]).applyQuaternion(up.q);
      const far = e.length() || 1, low = clamp((l.ball.y * 0.8 - at.y) / far, -1, 0.9);
      if (e.y / far < low) {
        const to2 = new Vector3(e.x, 0, e.z);
        if (to2.lengthSq() < 1e-6) to2.set(side, 0, 0).applyQuaternion(up.q).setY(0);
        to2.normalize().multiplyScalar(Math.sqrt(1 - low * low)).setY(low);
        q[0].premultiply(back.clone().multiply(new Quaternion().setFromUnitVectors(e.multiplyScalar(1 / far), to2)).multiply(up.q));
      }
    }
    l.bones.forEach((b, i) => f.q[b].copy(q[i]));
    // the foot: as the ground has it, or hanging from the leg
    const world = up.q.clone();
    for (const x of q) world.multiply(x);
    const level = new Quaternion().setFromAxisAngle(Y, g.toe * side * DEG).multiply(_q.setFromAxisAngle(X, g.tip * DEG));
    const hang = new Quaternion().setFromAxisAngle(X, lerp(g.curl, -(g.joints[m] ?? 0), free) * DEG), on = clamp(g.flat, 0, 1) * (1 - free);
    f.q[l.toe].copy(hang).slerp(world.invert().multiply(level), on);
  }
}

// ---- shapes of time ---------------------------------------------------------------------------------------------------------------------------
/** The draft of one that swims with its head up: the water comes to the root of its neck, or `at` of the way from there down to the root of its body. */
export function waterline(skel: Skel, L: number, at = 0): number {
  const n = skel.at[skel.index[skel.roles.neck[0] ?? skel.roles.head]];
  return lerp(n.y, skel.at[0].y, at) / L;
}
/** The draft of one that is under water with all of it. */
export const submerged = (skel: Skel, L: number): number => (1.4 * Math.max(...skel.at.map((v) => v.y))) / L;
/** A value through keys [time, value], eased from one to the next with no jump in speed; held before the first and after the last. */
export function keys(t: number, k: [number, number][]): number {
  if (t <= k[0][0]) return k[0][1];
  const n = k.length;
  if (t >= k[n - 1][0]) return k[n - 1][1];
  let i = 0;
  while (t > k[i + 1][0]) i++;
  const h = k[i + 1][0] - k[i][0], u = (t - k[i][0]) / h, slope = (j: number): number => {
    if (j <= 0 || j >= n - 1) return 0;
    const a = (k[j][1] - k[j - 1][1]) / (k[j][0] - k[j - 1][0]), b = (k[j + 1][1] - k[j][1]) / (k[j + 1][0] - k[j][0]);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  const u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * k[i][1] + (u3 - 2 * u2 + u) * h * slope(i) + (-2 * u3 + 3 * u2) * k[i + 1][1] + (u3 - u2) * h * slope(i + 1);
}
/** 0 before `a`, 1 after `b`, eased. */
export const ramp = (t: number, a: number, b: number): number => smoothstep(a, b, t);
/** Up from `a` to `b`, held, and down from `c` to `d`. */
export const hold = (t: number, a: number, b: number, c: number, d: number): number => smoothstep(a, b, t) * (1 - smoothstep(c, d, t));
/** A wave: `at` in rounds. */
export const wave = (at: number): number => Math.sin(TAU * at);
/** Eyes that blink at these seconds: how far shut they are. */
export const blinks = (t: number, ...at: number[]): number => at.reduce((m, a) => Math.max(m, hold(t, a - 0.07, a, a + 0.04, a + 0.15)), 0);
/** What swings on after a stop: from 1, `hz` times a second, dying out over about `last` seconds. */
export const ring = (t: number, hz: number, last: number): number => (t <= 0 ? 0 : Math.exp((-3 * t) / last) * Math.cos(TAU * hz * t));
