import { Quaternion, Vector3 } from 'three';
import { BONE_INDEX, BoneName, HANG_BONES, HangBone } from '../core/bones';
import { clamp, DEG, lerp } from '../core/math';
import type { Rig } from '../core/rig';
import type { Frame } from './pose';

// What hangs on a body (HANG_BONES): each a weight on a string of its own length, that falls, swings on when the body
// stops, and is kept off the body it hangs on. The clips have it baked in (`swingAll`); a `Cloth` works the same out as
// the scene goes (`Swing.step`).

const G = 9.81;
/** Steps a second the weights are moved by. */
export const RATE = 60;

/** The fastest anything turns on what it hangs from, radians a second: in a somersault a weight is thrown round, not from one side to the other. */
const QUICK = 26;
/** What is closer than this to how it hung a round ago has come round with its loop: the cosine of half of 12 degrees. */
const ROUND = Math.cos(6 * DEG);

/** The parts of the body something hangs from. */
export const ON = ['Chest', 'Head', 'Hips'] as const;
type On = (typeof ON)[number];

/** Where the body is, for what hangs on it: metres, in the scene or in the character's space. */
export interface Stand {
  /** The joints of the chest, the head and the hips, and how they are turned. */
  at: Record<On, Vector3>;
  q: Record<On, Quaternion>;
  /** Hip joint and knee, left and right. */
  legs: [Vector3, Vector3, Vector3, Vector3];
}
export const newStand = (): Stand => ({
  at: { Chest: new Vector3(), Head: new Vector3(), Hips: new Vector3() },
  q: { Chest: new Quaternion(), Head: new Quaternion(), Hips: new Quaternion() },
  legs: [new Vector3(), new Vector3(), new Vector3(), new Vector3()],
});

interface Weight {
  still?: boolean;
  bone: HangBone;
  on: On;
  /** The bone above it, where it hangs on another of these. */
  over: number;
  /** Its joint from that of the part it is on (or of the bone above it), and the way it hangs at rest; metres. */
  from: Vector3;
  rest: Vector3;
  /** How long the string is, how fast a swing dies away (1/s), how much of the air's speed it takes on (1/s), and how far off its rest it may ever be. */
  long: number;
  /** What hair has of a stiffness of its own, towards its rest: 1/s². */
  stiff: number;
  damp: number;
  /** What a loop takes out of its swing besides (1/s), where it would not come round (`Swing.calm`). */
  slow?: number;
  air: number;
  most: number;
  /** Which way is off the body, and how much of the string has to lie that way: a wall it does not go behind. */
  off: Vector3;
  least: number;
  /** Lies on the chest or the back (`outline`), with that much room at rest; the other end of the trunk counts as well for what is long. */
  lies?: { side: 1 | -1; room: number };
  /** Is pushed out by the thighs, with that much room at rest. */
  lap?: [number, number];
  /** Lies before one thigh and stays before it: which, the way off that thigh there, and how far its middle is from the thigh's at least. */
  before?: { leg: 0 | 1; n: Vector3; r: number };
}

const v = new Vector3(), a = new Vector3(), b = new Vector3(), d = new Vector3(), at = new Vector3(), was = new Vector3(), qi = new Quaternion(), qc = new Quaternion(), qw = new Quaternion(), turn = new Quaternion();

/** How far the trunk stands out in front (1) or behind (-1), by height and distance from its middle, reference metres: a table made once a body. */
function outline(rig: Rig): (side: 1 | -1, x: number, y: number) => number {
  const t = rig.tubes.torso, NX = 6, NY = 40, DX = 0.03, y0 = rig.dims.hipY - 0.06, DY = (rig.dims.neckY - y0) / (NY - 1), p = new Vector3(), bust = rig.bust, span = bust?.span ?? 0;
  if (bust) bust.span = 0.3;
  const table = ([1, -1] as const).map((side) => {
    const z = new Float32Array(NX * NY);
    for (let j = 0; j < NY; j++) {
      // (points of the ring from the middle out to the side, and the depth between them at even steps)
      let k = 0, px = 0, pz = 0;
      for (let i = 0; i <= 18 && k < NX; i++) {
        t.pos(t.tOf(y0 + j * DY), side * (Math.PI / 2) - side * (i / 18) * (Math.PI / 2), p);
        const pzz = side * p.z;
        while (k < NX && (p.x >= k * DX - 1e-6 || i === 18)) (z[j * NX + k] = p.x > px + 1e-6 ? lerp(pz, pzz, clamp((k * DX - px) / (p.x - px), 0, 1)) : pzz), k++;
        (px = p.x), (pz = pzz);
      }
    }
    return z;
  });
  if (bust) bust.span = span;
  return (side, x, y) => {
    const z = table[side > 0 ? 0 : 1], f = clamp(Math.abs(x) / DX, 0, NX - 1.001), g = (y - y0) / DY;
    if (g < 0 || g > NY - 1) return -1;
    const i = Math.floor(f), j = Math.min(NY - 2, Math.floor(g)), u = f - i, w = g - j;
    return lerp(lerp(z[j * NX + i], z[j * NX + i + 1], u), lerp(z[(j + 1) * NX + i], z[(j + 1) * NX + i + 1], u), w);
  };
}

/** Everything that hangs on one body, and how it hangs now. */
export class Swing {
  private weights: Weight[] = [];
  private p: Vector3[] = [];
  private v: Vector3[] = [];
  private touch: boolean[] = [];
  /** How each of `HANG_BONES` is turned, from the bone it hangs on. */
  readonly q: Quaternion[] = HANG_BONES.map(() => new Quaternion());
  private K: number;
  private line: ReturnType<typeof outline>;
  private legR: number;
  private spots: Record<On, Vector3>;

  constructor(rig: Rig) {
    const J = rig.joints, K = (this.K = rig.K), D = rig.dims, line = (this.line = outline(rig));
    this.spots = { Chest: J.Chest.clone(), Head: J.Head.clone(), Hips: J.Hips.clone() };
    this.legR = rig.tubes.legL.ring(rig.tubes.legL.tOf(0.12)).r[2] + 0.012;
    const add = (bone: HangBone, on: On, over: number, to: Vector3, o: { damp: number; air: number; most: number; off: Vector3; stiff?: number; least?: number; lies?: 1 | -1; lap?: boolean; before?: 0 | 1 }) => {
      const root = over < 0 ? J[on] : J[this.weights[over].bone], rest = to.clone().sub(J[bone]), long = rest.length();
      rest.divideScalar(long);
      const w: Weight = { bone, on, over, from: J[bone].clone().sub(root).multiplyScalar(K), rest, long: long * K, stiff: o.stiff ?? 0, damp: o.damp, air: o.air, most: Math.cos(o.most * DEG), off: o.off, least: o.least ?? rest.dot(o.off) - 1e-4 };
      if (o.lies) w.lies = { side: o.lies, room: o.lies * to.z - line(o.lies, to.x, to.y) };
      if (o.lap) {
        const gap = (s: number) => Math.hypot(to.x - s * D.hipX, to.z) - this.legR;
        w.lap = [Math.min(0, gap(1)), Math.min(0, gap(-1))];
      }
      if (o.before !== undefined) {
        const n = new Vector3(to.x - (o.before ? -1 : 1) * D.hipX, 0, to.z), r = n.length();
        w.before = { leg: o.before, n: n.divideScalar(r), r: (Math.min(r, this.legR + 0.01) - 0.014) * K };
      }
      this.weights.push(w);
      this.p.push(new Vector3());
      this.v.push(new Vector3());
      this.touch.push(false);
    };
    const Z = new Vector3(0, 0, 1), N = new Vector3(0, 0, -1);
    const chest = D.shoulderY - 0.12;
    add('Pendant', 'Chest', -1, new Vector3(0, chest, line(1, 0, chest) + 0.014), { damp: 1.6, air: 0.05, most: 95, off: Z });
    const low = J.PendantTip.y - 0.2;
    add('PendantTip', 'Chest', 0, new Vector3(0, low, Math.max(J.PendantTip.z, line(1, 0, low) + 0.012)), { damp: 2, air: 0.7, most: 100, off: Z, least: -0.5, lies: 1 });
    add('BeltFront', 'Hips', -1, J.BeltFront.clone().add(new Vector3(0, -0.12, 0)), { damp: 3.2, air: 0.05, most: 82, off: Z, lap: true });
    for (const s of [1, -1]) {
      const S = s > 0 ? 'Left' : 'Right', j = J[`${S}Belt`];
      add(`${S}Belt`, 'Hips', -1, j.clone().add(new Vector3(0, -0.12, 0)), { damp: 3.2, air: 0.05, most: 82, off: new Vector3(j.x, 0, j.z).normalize(), before: s > 0 ? 0 : 1 });
    }
    for (const s of [1, -1]) {
      const S = s > 0 ? 'Left' : 'Right';
      add(`${S}Earring`, 'Head', -1, J[`${S}Earring`].clone().add(new Vector3(0, -0.026, 0)), { damp: 6, air: 0.05, most: 80, off: new Vector3(s, 0, 0), least: -0.12 });
    }
    add('Tail', 'Head', -1, J.TailTip, { damp: 2.6, air: 1.6, most: 100, stiff: 6, off: N, lies: -1 });
    add('TailTip', 'Head', this.weights.length - 1, J.TailTip.clone().add(new Vector3(0, -0.14, 0)), { damp: 3, air: 2.2, most: 110, stiff: 6, off: N, least: -0.6, lies: -1 });
    for (const s of [1, -1]) {
      const S = s > 0 ? 'Left' : 'Right';
      add(`${S}Tail`, 'Head', -1, J[`${S}Tail`].clone().add(new Vector3(s * 0.012, -0.12, -0.01)), { damp: 3, air: 1.4, most: 92, stiff: 6, off: new Vector3(s, 0, 0) });
    }
  }

  /** Put everything where it hangs at rest on the body as it stands, still. */
  reset(s: Stand): void {
    this.weights.forEach((w, i) => {
      this.root(i, s);
      this.p[i].copy(at).addScaledVector(d.copy(w.rest).applyQuaternion(qw), w.long);
      this.v[i].set(0, 0, 0);
      w.slow = 0;
      this.q[HANG_BONES.indexOf(w.bone)].identity();
    });
  }
  /** Which of `HANG_BONES` are moved: all of them, or what is named (and what that hangs on). */
  only(names: Iterable<string> | null): void {
    const want = names && new Set(names);
    if (want?.has('PendantTip')) want.add('Pendant');
    if (want?.has('TailTip')) want.add('Tail');
    this.weights.forEach((w) => (w.still = !!want && !want.has(w.bone)));
  }
  /** Holds back what does not hang as it did a round of a loop ago (`was`, in the order of `HANG_BONES`), each time more; tells whether anything had to be. */
  calm(was: Quaternion[]): boolean {
    let any = false;
    for (const w of this.weights) {
      const i = HANG_BONES.indexOf(w.bone);
      if (Math.abs(this.q[i].dot(was[i])) >= ROUND) continue;
      w.slow = w.slow ? w.slow * 2 : 6;
      any = true;
    }
    return any;
  }
  /** Take everything along by as much as the character was moved. */
  shift(by: Vector3): void {
    for (const p of this.p) p.add(by);
  }

  /** Where the `i`th hangs from (`at`), and how what it hangs on is turned (`qw`). */
  private root(i: number, s: Stand): void {
    const w = this.weights[i];
    if (w.over < 0) {
      qw.copy(s.q[w.on]);
      at.copy(w.from).applyQuaternion(qw).add(s.at[w.on]);
      return;
    }
    this.root(w.over, s);
    qw.multiply(this.q[HANG_BONES.indexOf(this.weights[w.over].bone)]);
    at.add(v.copy(w.from).applyQuaternion(qw));
  }

  /** One step of `h` seconds: `air`, how the air goes; `floor`, how high the ground is. */
  step(h: number, s: Stand, air: Vector3, floor: (x: number, z: number, y: number) => number): void {
    const K = this.K;
    for (let i = 0; i < this.weights.length; i++) {
      const w = this.weights[i], p = this.p[i], vel = this.v[i];
      if (w.still) continue;
      this.root(i, s);
      was.copy(p);
      // the air holds it, its string's own stiffness and what it rubs on take the swing out of it
      const k = Math.exp(-(w.damp + (w.slow ?? 0) + (this.touch[i] ? 14 : 0)) * h), u = w.air * h;
      vel.multiplyScalar(k).addScaledVector(air, u);
      vel.y -= G * h;
      if (w.stiff) vel.addScaledVector(v.copy(w.rest).applyQuaternion(qw).multiplyScalar(w.long).add(at).sub(p), w.stiff * h);
      p.addScaledVector(vel, h);
      d.copy(p).sub(at).normalize();
      this.touch[i] = this.keep(w, s, floor, K);
      p.copy(at).addScaledVector(d, w.long);
      vel.copy(p).sub(was).divideScalar(h);
      // (how it is turned from its rest: the least turn that lays the one along the other)
      d.applyQuaternion(qi.copy(qw).invert());
      this.q[HANG_BONES.indexOf(w.bone)].rotateTowards(turn.setFromUnitVectors(w.rest, d), QUICK * h);
    }
  }

  /** `d` no further off its rest than it goes. */
  private within(w: Weight): void {
    d.applyQuaternion(qi);
    const c = d.dot(w.rest);
    if (c < w.most) {
      v.copy(d).addScaledVector(w.rest, -c);
      const l = v.length();
      if (l > 1e-6) d.copy(w.rest).multiplyScalar(w.most).addScaledVector(v, Math.sqrt(1 - w.most * w.most) / l);
      else d.copy(w.rest);
    }
    d.applyQuaternion(qw);
  }

  /** Keeps `d`, the way a string goes from `at`, off the body and the ground; tells whether it touches. */
  private keep(w: Weight, s: Stand, floor: (x: number, z: number, y: number) => number, K: number): boolean {
    let hit = false;
    qi.copy(qw).invert();
    for (let n = 0; n < 4; n++) {
      let more = false;
      // in the frame of what it hangs on: not behind its wall, and not further than it goes
      this.within(w);
      a.copy(w.off).applyQuaternion(s.q[w.on]);
      const o = d.dot(a);
      if (o < w.least) {
        d.addScaledVector(a, w.least - o).normalize();
        hit = true;
      }
      if (w.lies) {
        // the trunk is one piece from the hips up as far as this goes, and another from the chest down: off the both of them
        for (const on of w.over < 0 ? (['Chest'] as const) : (['Chest', 'Hips'] as const)) {
          qc.copy(s.q[on]);
          b.copy(at).addScaledVector(d, w.long).sub(s.at[on]).applyQuaternion(turn.copy(qc).invert()).divideScalar(K).add(this.spots[on]);
          const side = w.lies.side, z = this.line(side, b.x, b.y);
          const need = z + Math.min(w.lies.room, 0.012) - side * b.z;
          if (z > -1 && need > 0 && Math.abs(b.x) < 0.17) {
            d.multiplyScalar(w.long).addScaledVector(v.set(0, 0, side).applyQuaternion(qc), need * K).normalize();
            more = hit = true;
          }
        }
      }
      if (w.lap)
        for (let l = 0; l < 2; l++) {
          // the nearest point of the thigh, and out from it
          const hip = s.legs[l * 2], knee = s.legs[l * 2 + 1], R = (this.legR + w.lap[l]) * K;
          b.copy(knee).sub(hip);
          v.copy(at).addScaledVector(d, w.long);
          const t = clamp(a.copy(v).sub(hip).dot(b) / b.lengthSq(), 0, 1);
          v.sub(a.copy(hip).addScaledVector(b, t));
          const l1 = v.length();
          if (l1 < R && l1 > 1e-6) {
            d.multiplyScalar(w.long).addScaledVector(v, (R - l1) / l1).normalize();
            more = hit = true;
          }
        }
      if (w.before) {
        // it goes up with the front of a thigh that is lifted, and ends on top of it
        const hip = s.legs[w.before.leg * 2], q = s.q.Hips;
        b.copy(s.legs[w.before.leg * 2 + 1]).sub(hip).normalize();
        turn.setFromUnitVectors(v.set(0, -1, 0).applyQuaternion(q), b);
        a.copy(w.before.n).applyQuaternion(q).applyQuaternion(turn);
        const need = w.before.r - v.copy(at).addScaledVector(d, w.long).sub(hip).dot(a);
        if (need > 0) {
          // (along the thigh, from the hip on: not up against the belly)
          const o1 = d.dot(a), o2 = Math.min(0.62, o1 + need / w.long);
          d.addScaledVector(a, -o1).addScaledVector(b, 0.6).normalize().multiplyScalar(Math.sqrt(1 - o2 * o2)).addScaledVector(a, o2);
          more = hit = true;
        }
      }
      // (of who lies on it, it lies on the ground as well, the way it goes at rest where nothing else says which)
      const y = at.y + d.y * w.long, g = Math.min(floor(at.x, at.z, at.y) + 0.012 * K, at.y);
      if (y < g - 1e-6) {
        const dy = (g - at.y) / w.long;
        if (Math.hypot(d.x, d.z) < 0.2) d.add(v.copy(w.rest).applyQuaternion(qw).setY(0).multiplyScalar(0.3));
        const r = Math.hypot(d.x, d.z) || 1, k = Math.sqrt(1 - dy * dy) / r;
        d.set(d.x * k, dy, d.z * k);
        hit = true;
      }
      if (!more) break;
    }
    this.within(w);
    return hit;
  }
}

const HEAD = (['Neck', 'Head'] as const).map((n) => BONE_INDEX[n]);
const LEG = (['LeftUpperLeg', 'RightUpperLeg'] as const).map((n) => BONE_INDEX[n]);
const swinging = new WeakMap<Rig, Swing>();

/**
 * How everything that hangs on the body hangs in each frame of a clip, on its bones: what is let go of swings on, what
 * is long comes after, and in a loop the last frame leads into the first. `speed`: how fast the clip goes, `heading`
 * which way (degrees from ahead to the left), so that hair is left behind in a run; `travels`: for how long from its
 * beginning, where it stands before and after that.
 */
export function swingAll(frames: Frame[], rig: Rig, dt: number, loop: boolean, speed = 0, heading = 0, travels?: number): void {
  let swing = swinging.get(rig);
  if (!swing) swinging.set(rig, (swing = new Swing(rig)));
  const J = rig.joints, K = rig.K, n = frames.length, sub = Math.max(1, Math.round(dt * RATE)), h = dt / sub;
  const air = new Vector3(-Math.sin(heading * DEG), 0, -Math.cos(heading * DEG)).multiplyScalar(speed), still = new Vector3();
  const off = (to: BoneName, from: BoneName) => J[to].clone().sub(J[from]).multiplyScalar(K);
  const neck = off('Neck', 'Chest'), head = off('Head', 'Neck'), hip = [off('LeftUpperLeg', 'Hips'), off('RightUpperLeg', 'Hips')], thigh = [off('LeftLowerLeg', 'LeftUpperLeg'), off('RightLowerLeg', 'RightUpperLeg')];
  const stands = frames.map((f) => {
    const s = newStand(), hq = f.q[BONE_INDEX.Hips];
    s.at.Chest.copy(f.chestP);
    s.q.Chest.copy(f.chestQ);
    s.at.Hips.copy(f.hips);
    s.q.Hips.copy(hq);
    qc.copy(f.chestQ).multiply(f.q[HEAD[0]]);
    s.at.Head.copy(neck).applyQuaternion(f.chestQ).add(f.chestP).add(v.copy(head).applyQuaternion(qc));
    s.q.Head.copy(qc).multiply(f.q[HEAD[1]]);
    for (const l of [0, 1]) {
      s.legs[l * 2].copy(hip[l]).applyQuaternion(hq).add(f.hips);
      s.legs[l * 2 + 1].copy(thigh[l]).applyQuaternion(qc.copy(hq).multiply(f.q[LEG[l]])).add(s.legs[l * 2]);
    }
    return s;
  });
  const ground = () => 0, now = newStand();
  const between = (p: Stand, q: Stand, t: number): Stand => {
    for (const on of ON) (now.at[on].lerpVectors(p.at[on], q.at[on], t), now.q[on].slerpQuaternions(p.q[on], q.q[on], t));
    for (let l = 0; l < 4; l++) now.legs[l].lerpVectors(p.legs[l], q.legs[l], t);
    return now;
  };
  // it hangs still on the body as that begins; a loop goes round until it swings as it did the time before
  swing.reset(stands[0]);
  for (let i = 0; i < 70; i++) swing.step(h * 1.2, stands[0], travels === undefined ? air : still, ground);
  const rounds = loop ? Math.max(1, Math.ceil(3 / ((n - 1) * dt))) : 0;
  const keep = (f: Frame) => HANG_BONES.forEach((b, i) => (f.q[BONE_INDEX[b]] = swing.q[i].clone()));
  // (some never do: thrown to one side on one round and to the other on the next. Those are held back until they come round)
  for (let tries = 0; tries < 6; tries++) {
    for (let r = 0; r <= rounds; r++) {
      if (r === rounds) keep(frames[0]);
      for (let f = 1; f < n; f++) {
        for (let k = 1; k <= sub; k++) swing.step(h, between(stands[f - 1], stands[f], k / sub), travels === undefined || (f - 1) * dt + k * h <= travels ? air : still, ground);
        if (r === rounds) keep(frames[f]);
      }
    }
    if (!loop || !swing.calm(HANG_BONES.map((b) => frames[0].q[BONE_INDEX[b]]))) break;
  }
  if (loop) HANG_BONES.forEach((b) => (frames[n - 1].q[BONE_INDEX[b]] = frames[0].q[BONE_INDEX[b]].clone()));
}
