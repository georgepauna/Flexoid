import { AnimationAction, Bone, Object3D, Vector3 } from 'three';
import type { BoneName } from '../core/bones';
import type { Rig } from '../core/rig';
import type { Hand } from '../hold';
import { CLIP_INFO, ClipName } from '../anim/clips';
import { Contact, Ladder, Ledge, ledgeWay, LedgeWay, onRung, rungHeight } from './contact';
import { armWithin, handEnd, handTo, legWithin, Side, stepEnd, stepTo } from './legs';

/** What the climbs need of a character: a `Flexoid` is one. */
export interface Climber {
  readonly object: Object3D;
  readonly rig: Rig;
  readonly grips: Record<Hand, Object3D>;
  getBone(name: BoneName): Bone;
  play(name: ClipName, opts?: { fade?: number; speed?: number; at?: number; loop?: boolean }): AnimationAction;
}
type Play = (name: ClipName, opts: { fade?: number; speed?: number; at?: number; loop?: boolean }) => AnimationAction | null;

const ease = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
const A = new Vector3(), B = new Vector3(), C = new Vector3();

/** The four that hold a ladder: a hand and the foot of the other side go up together. */
const LIMBS: { hand?: Hand; foot?: Side; phase: number; side: number }[] = [
  { hand: 'L', phase: 0, side: 1 },
  { foot: 'R', phase: 0, side: -1 },
  { hand: 'R', phase: 0.5, side: -1 },
  { foot: 'L', phase: 0.5, side: 1 },
];
/** The share of the `Climb` loop a hand or a foot is on its rung, and where in the loop it takes hold (see the clip). */
const HOLD = 0.65, TAKES = 0.25;

/**
 * Up and down a ladder with every hand and foot on a rung. The `Climb` clip gives the body; this says where the
 * character is, turns the clip by the height climbed (two rungs to a loop for a grown body, whatever the ladder's spacing) and takes
 * each hand and foot to the rung it is on, or on its way between two. Getting on is from the ground at the ladder's
 * foot, facing it; getting off at the top is a step from the last rungs onto the floor there, the hands on the rails.
 *
 *     const climb = new LadderClimb(flexoid, ladder);
 *     climb.start();
 *     // each frame:
 *     climb.update(dt, up);                       // up: 1, 0 or -1
 *     root.position.copy(climb.at); root.rotation.y = climb.yaw;
 *     flexoid.update(dt);
 *     climb.pose();
 *     if (climb.done) ...                         // 'top' or 'bottom': it stands there, and is the game's again
 */
export class LadderClimb {
  readonly at = new Vector3();
  yaw = 0;
  done: 'top' | 'bottom' | null = null;
  /** Metres a second up the ladder, at 1.75 m. */
  speed = 0.42;
  /** The hands and feet that are on a rung, as contacts. */
  readonly contacts: Contact[] = [];
  private s = 0;
  private w = 0;
  private t = 0;
  private stage: 'on' | 'climb' | 'off' | 'down' = 'on';
  private action: AnimationAction | null = null;
  private play: Play;
  private pins = LIMBS.map((l) => ({ bone: (l.hand ? (l.hand === 'L' ? 'LeftHand' : 'RightHand') : l.foot === 'L' ? 'LeftFoot' : 'RightFoot') as BoneName, part: l.hand ? 'grip' : 'ball', at: new Vector3(), holds: 'pin', weight: 1 }) as Contact);

  constructor(private f: Climber, readonly ladder: Ladder, play?: Play) {
    this.play = play ?? ((name, opts) => f.play(name, opts));
  }

  private get K(): number {
    return this.f.rig.K;
  }
  /** How far the body's own spot is from the rungs, and how high it stands when the climb is done. */
  private get gap(): number {
    return 0.27 * this.K;
  }
  /** Rungs to a loop of the clip: each hand past the other for a grown body, hand to hand on every rung for a small one. */
  private get rungs(): number {
    return Math.min(Math.max(Math.round((0.5 * this.K) / this.ladder.spacing), 1), 3);
  }
  private get high(): number {
    return this.ladder.top - this.ladder.base.y - 0.3 * this.K;
  }

  /** From the ground at the foot of the ladder. */
  start(): void {
    const l = this.ladder;
    this.s = this.t = this.w = 0;
    this.stage = 'on';
    this.done = null;
    this.yaw = Math.atan2(l.facing.x, l.facing.z);
    this.action = this.play('Climb', { fade: 0.3, speed: 0 });
    this.place();
  }
  private place(): void {
    const l = this.ladder;
    this.at.set(l.base.x - l.facing.x * this.gap, l.base.y + this.s, l.base.z - l.facing.z * this.gap);
    if (this.action && (this.stage === 'on' || this.stage === 'climb')) {
      const u = this.s / (this.rungs * l.spacing);
      this.action.time = (u - Math.floor(u)) * this.action.getClip().duration;
    }
  }

  /** Before the flexoid's own `update`. `up`: 1 to climb, -1 to go down, 0 to stay where it is. */
  update(dt: number, up: number): void {
    const l = this.ladder, K = this.K;
    if (this.done) return;
    this.t += dt;
    if (this.stage === 'on') {
      this.w = ease(this.t / 0.35);
      if (this.t >= 0.35) this.stage = 'climb';
    } else if (this.stage === 'climb') {
      this.s += up * this.speed * K * dt;
      if (this.s <= 0 && up < 0) {
        this.s = 0;
        this.stage = 'down';
        this.t = 0;
        this.play('Idle', { fade: 0.3 });
      } else if (this.s >= this.high && up > 0) {
        this.s = this.high;
        this.stage = 'off';
        this.t = 0;
        this.play('Walk', { fade: 0.3, speed: 0.9 });
      }
    } else if (this.stage === 'down') {
      this.w = 1 - ease(this.t / 0.3);
      if (this.t >= 0.3) this.finish('bottom');
    } else {
      // off the top: up the last of the way and a step onto the floor there, the hands letting go of the rails
      const k = ease(this.t / 0.75), on = this.gap + 0.4 * K;
      this.w = 1 - ease(this.t / 0.45);
      this.place();
      this.at.y = l.base.y + this.high + (l.top - l.base.y - this.high) * ease(this.t / 0.5);
      this.at.x += l.facing.x * on * k;
      this.at.z += l.facing.z * on * k;
      if (this.t >= 0.75) this.finish('top');
      return;
    }
    this.place();
  }
  private finish(where: 'top' | 'bottom'): void {
    this.done = where;
    this.w = 0;
    for (const h of ['L', 'R'] as const) (handEnd(this.f, h), stepEnd(this.f, h));
    this.contacts.length = 0;
  }

  /** The rung a hand or a foot is on (or the two it is between, and how far), at the height climbed. */
  private rung(phase: number, reach: number): [from: number, to: number, k: number] {
    const l = this.ladder, n = this.rungs, u = this.s / (n * l.spacing) + phase - TAKES;
    const c = Math.floor(u), w = u - c;
    // the rung nearest where the clip has the limb as it takes hold; the other pair takes hold half a loop later
    const first = Math.round((reach - l.first) / l.spacing + n * (TAKES - phase) + 1e-6) + n * c;
    return w < HOLD ? [first, first, 0] : [first, first + n, ease((w - HOLD) / (1 - HOLD))];
  }

  /** After the flexoid's own `update`: the hands and feet onto their rungs. */
  pose(): void {
    if (this.done || this.w <= 0) return;
    const f = this.f, l = this.ladder, K = this.K, last = Math.floor((l.top - l.base.y - l.first) / l.spacing + 1e-6);
    f.object.updateWorldMatrix(true, false);
    f.getBone('Hips').updateWorldMatrix(true, true);
    this.contacts.length = 0;
    LIMBS.forEach((limb, i) => {
      const hand = limb.hand, [from, to, k] = this.rung(limb.phase, (hand ? 1.62 : 0.33) * K);
      const side = limb.side * (hand ? Math.min(l.width / 2 - 0.05 * K, 0.17 * K) : Math.min(l.width / 2 - 0.06 * K, 0.1 * K));
      const at = (n: number, out: Vector3): Vector3 => {
        // a foot below the first rung is on the ground; a hand above the last is on the rail, which goes on up
        if (!hand && n < 0) return out.set(this.at.x + l.facing.z * side, l.base.y, this.at.z - l.facing.x * side).addScaledVector(l.facing, 0.1 * K);
        if (hand && n > last) return onRung(l, 0, Math.sign(side) * (l.width / 2), out).setY(Math.min(rungHeight(l, n), l.top + (l.over ?? 0)));
        return onRung(l, Math.min(n, last), side, out);
      };
      at(from, A);
      if (to !== from) {
        // off the rung towards the body, up, and onto the next
        A.lerp(at(to, B), k).addScaledVector(l.facing, -0.07 * K * Math.sin(Math.PI * k));
      }
      const pin = this.pins[i];
      if (hand) {
        handTo(f, hand, A, this.w);
        (pin.at as Vector3).copy(A);
      } else {
        // the ball of the foot on the rung (or on the ground): the ankle goes where that leaves it, the foot turned as the clip has it
        const foot = f.getBone(limb.foot === 'L' ? 'LeftFoot' : 'RightFoot'), toes = f.getBone(limb.foot === 'L' ? 'LeftToes' : 'RightToes');
        (pin.at as Vector3).copy(A);
        foot.getWorldPosition(B);
        A.add(B).sub(toes.getWorldPosition(C)).y += f.rig.joints.LeftToes.y * K;
        stepTo(f, limb.foot!, A.lerp(B, 1 - this.w));
      }
      if (k === 0 && this.w > 0.99) this.contacts.push(pin);
    });
  }
}

/**
 * Onto a ledge, by its height against the body's: stepped onto (nothing to do here: walk, and a `Planter` puts the
 * feet on it), hopped onto off both hands (`ClimbUp`), pulled up onto (`Mantle`, from where the clip's feet are at the
 * ground), or jumped for, caught and pulled up onto. The clips are drawn for one height; the character is put where
 * the clip's ledge is the real one, so hands and feet end on it.
 *
 *     const way = climb.start(ledge, root.position);   // null: out of reach; 'step': walk on
 *     // each frame while climb.way and not climb.done: update(dt), place the root, flexoid.update(dt), pose()
 */
export class LedgeClimb {
  readonly at = new Vector3();
  yaw = 0;
  done = false;
  way: LedgeWay | null = null;
  private t = 0;
  private from = new Vector3();
  private foot = new Vector3();
  private edge = new Vector3();
  private in = new Vector3();
  private h = 0;
  private t0 = 0;
  private hung = false;
  private action: AnimationAction | null = null;
  private play: Play;

  constructor(private f: Climber, play?: Play) {
    this.play = play ?? ((name, opts) => f.play(name, opts));
  }

  /** `from`: where the character stands, in front of the ledge. Gives how it will get up, or null if it is too high. */
  start(ledge: Ledge, from: Vector3): LedgeWay | null {
    const K = this.f.rig.K, body = this.f.rig.params.height;
    this.h = ledge.a.y - from.y;
    this.way = this.h > 0.05 * K ? ledgeWay(this.h, body) : null;
    this.done = false;
    if (!this.way || this.way === 'step') return this.way;
    // the place on the edge in front of it, clear of the ends
    const ab = A.copy(ledge.b).sub(ledge.a), len = ab.length(), keep = Math.min(0.3 * K, len / 2);
    const along = Math.min(Math.max(B.copy(from).sub(ledge.a).dot(ab) / (len * len), keep / len), 1 - keep / len);
    this.edge.copy(ledge.a).addScaledVector(ab, along);
    this.in.copy(ledge.inward);
    this.yaw = Math.atan2(this.in.x, this.in.z);
    this.from.copy(from);
    this.at.copy(from);
    this.t = 0;
    this.hung = false;
    if (this.way === 'vault') {
      // where `ClimbUp` stands: its hands come down a hand's breadth past an edge 0.37 m ahead
      this.foot.copy(this.edge).addScaledVector(this.in, -0.37 * K).setY(from.y);
      this.action = this.play('ClimbUp', { fade: 0.2 });
    } else {
      // where `Mantle` hangs from: its ledge is 2.2 m up and 0.1 m ahead; it is joined where its feet are at the ground
      this.foot.copy(this.edge).addScaledVector(this.in, -0.1 * K).setY(ledge.a.y - 2.2 * K);
      const need = (2.2 * K - this.h) / (0.88 * K);
      this.t0 = Math.min(Math.max((0.68 * (need - 0.3)) / 1.15, 0), 0.62);
      if (this.way === 'hang') this.action = this.play('Jump', { fade: 0.15, at: 0.3 });
      else (this.action = this.play('Mantle', { fade: 0.25, at: this.t0 })), (this.hung = true);
    }
    return this.way;
  }

  /** Before the flexoid's own `update`. */
  update(dt: number): void {
    if (this.done || !this.way || this.way === 'step') return;
    const K = this.f.rig.K, a = this.action;
    this.t += dt;
    if (this.way === 'vault') {
      // up to the thing while the hands go down on it; in the air, as much higher or lower as the thing is than the clip's
      const t = a ? a.time : 0;
      this.at.lerpVectors(this.from, this.foot, ease(this.t / 0.25));
      this.at.y = this.from.y + (this.h - 0.8 * K) * ease((t - 0.42) / 0.42);
      if (a && t >= a.getClip().duration - 1e-3) this.end(this.foot, this.h, 0.42 * K);
      return;
    }
    if (!this.hung) {
      // the jump for it: under the edge by the time the feet leave, and the hands on it at the top
      this.at.lerpVectors(this.from, C.copy(this.foot).setY(this.from.y), ease(this.t / 0.4));
      if (a && a.time >= (CLIP_INFO.Jump.marks?.find((m) => m.kind === 'leap')?.t ?? 0.7) + 0.14) {
        this.from.copy(this.at);
        this.action = this.play('Mantle', { fade: 0.2, at: this.t0 });
        this.hung = true;
        this.t = 0;
      }
      return;
    }
    // the body is where the two clips have it between them while one fades into the other
    this.at.lerpVectors(this.from, this.foot, Math.min(1, this.t / (this.way === 'hang' ? 0.2 : 0.25)));
    if (a && a.time >= a.getClip().duration - 1e-3) this.end(this.foot, 2.2 * K, 0.32 * K);
  }
  private end(foot: Vector3, up: number, ahead: number): void {
    this.at.copy(foot).addScaledVector(this.in, ahead).y += up;
    this.done = true;
    handEnd(this.f, 'L');
    handEnd(this.f, 'R');
    this.play('Idle', { fade: 0 });
  }

  /** After the flexoid's own `update`: on a thing higher or lower than `ClimbUp` was drawn for, the hands onto its real edge. */
  pose(): void {
    if (this.done || !this.action) return;
    (legWithin(this.f, 'L'), legWithin(this.f, 'R'));
    const t = this.action.time, K = this.f.rig.K, w = this.way !== 'vault' ? 0 : ease((t - 0.08) / 0.22) * (1 - ease((t - 0.95) / 0.3));
    // (the clips are faded into each other, and in from whatever the body was doing: the limbs between two are still limbs)
    if (w <= 0) return void (armWithin(this.f, 'L'), armWithin(this.f, 'R'));
    this.f.object.updateWorldMatrix(true, true);
    for (const hand of ['L', 'R'] as const) {
      const s = hand === 'L' ? 1 : -1;
      A.copy(this.edge).addScaledVector(this.in, 0.07 * K);
      A.x += this.in.z * s * 0.24 * K;
      A.z -= this.in.x * s * 0.24 * K;
      A.y += 0.03 * K;
      handTo(this.f, hand, A, w);
    }
  }
}
