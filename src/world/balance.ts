import { Vector3 } from 'three';
import type { BoneName } from '../core/bones';
import type { ClipName } from '../anim/clips';
import type { Balance, Contact } from './contact';

/** What a body does about a blow or a landing, for the game to act on. */
export type Upset =
  /** Taken standing: nothing to play, the trunk gives and comes back (`tilt`). */
  | { kind: 'lean' }
  /** A step or two to catch it: `clip` is the flinch that suits where it landed and where it came from (`mirror`: played the other way round); the body is carried along by `push` meanwhile. */
  | { kind: 'step'; clip: ClipName; mirror?: boolean; dir: Vector3 }
  /** Off its feet: hand the body to a rag doll with this speed. `out`: seconds it lies before it tries to rise. */
  | { kind: 'fall'; velocity: Vector3; bone: BoneName; out: number };

/** How a drop is landed. */
export type Landing = 'none' | 'knees' | 'roll' | 'down';

export interface BalancerOptions {
  /** The body's height in metres, and its mass in kilograms (default: 70 kg at 1.75 m, going with the square of the height). */
  height: number;
  mass?: number;
}

/** How much of a blow on a bone reaches the weight: the head and the chest are far from the feet, a hand gives. */
const LEVER: Partial<Record<BoneName, number>> = { Head: 1, Neck: 1, Chest: 0.9, Spine: 0.8, Hips: 0.7, LeftUpperLeg: 0.6, RightUpperLeg: 0.6, LeftLowerLeg: 0.55, RightLowerLeg: 0.55, LeftFoot: 0.5, RightFoot: 0.5 };
const G = 9.81;

/**
 * A body keeping its feet, or not. Every blow (`hit`, a `Contact` with a `blow`) and every steady shove (`shove`: wind)
 * adds to `push`, the speed the weight has been given and has not yet caught. A little is taken standing: the trunk
 * goes with it and comes back (`tilt`). More than the ankles hold takes steps: the body is carried along by `push`
 * while it dies away, and the game plays a flinch. More than steps can catch, or the legs taken from under it, and it
 * is down: a rag doll's business, with `rise` when it has lain long enough. A landing is the same question asked of a
 * drop (`land`). It moves nothing and plays nothing itself: it says what happens and the game does it.
 */
export class Balancer implements Balance {
  state: Balance['state'] = 'steady';
  readonly push = new Vector3();
  readonly off = new Vector3();
  /** Seconds it still lies before it can try to get up. */
  out = 0;
  readonly height: number;
  readonly mass: number;
  private k: number;

  constructor(o: BalancerOptions) {
    this.height = o.height;
    this.mass = o.mass ?? 70 * (o.height / 1.75) ** 2;
    // a smaller body is put off its feet by less
    this.k = Math.sqrt(o.height / 1.75);
  }

  /** The speeds (m/s of the weight) up to which a push is taken standing, and up to which steps catch it. */
  get limits(): { stand: number; step: number } {
    return { stand: 0.55 * this.k, step: 2.1 * this.k };
  }

  /**
   * A blow. `braced`: 0..1, how set the body was for it (standing square and still 1; in the air or mid-stride 0),
   * which is worth a third on both limits. `facing`: the body's turn about Y (radians, +Z at 0), so that the steps go
   * the way it is thrown: back (`Stagger`), forward (`Stumble`) or aside (`StaggerSide`). Null while it is already down.
   */
  hit(c: Contact, braced = 0.5, facing?: number): Upset | null {
    const b = c.blow;
    if (!b || this.state === 'limp' || this.state === 'falling') return null;
    const dir = new Vector3(b.dir.x, 0, b.dir.z);
    if (dir.lengthSq() < 1e-8) return null;
    dir.normalize();
    // what the thing gives of its speed: all of it if it is the world, its share if it has a weight of its own
    const share = isFinite(b.mass) ? (1.5 * b.mass) / (b.mass + this.mass) : 1;
    const got = Math.min(b.speed * share, 9) * (LEVER[c.bone] ?? 0.3);
    this.push.addScaledVector(dir, got);
    const p = this.push.length(), { stand, step } = this.limits, set = 0.8 + 0.4 * braced;
    const legs = /Leg|Foot/.test(c.bone), head = c.bone === 'Head' || c.bone === 'Neck';
    // swept off its feet by less than it takes to push it over, and out cold from a hard one on the head
    if (p > step * set || (legs && got > 0.75 * this.k) || (head && got > 3.4)) {
      this.state = 'falling';
      this.out = head ? Math.min(0.8 + 0.5 * got, 3.5) : Math.min(0.3 + 0.2 * p, 1.6);
      // it goes over as well as along: up a little, so it comes down on its length and not its feet
      return { kind: 'fall', velocity: this.push.clone().setY(0.6 + 0.12 * p), bone: c.bone, out: this.out };
    }
    if (p > stand * set) {
      this.state = 'stepping';
      if (p > 1.3 * this.k || (facing !== undefined && p > 0.9 * this.k)) {
        // thrown which way, as the body sees it: ahead of it, or to its left
        const to = this.push, ahead = facing === undefined ? -1 : (to.x * Math.sin(facing) + to.z * Math.cos(facing)) / p, aside = facing === undefined ? 0 : (to.x * Math.cos(facing) - to.z * Math.sin(facing)) / p;
        if (Math.abs(aside) > 0.7) return { kind: 'step', clip: 'StaggerSide', mirror: aside < 0, dir };
        return { kind: 'step', clip: ahead > 0 ? 'Stumble' : 'Stagger', dir };
      }
      const clip: ClipName = head ? 'HitHead' : c.bone === 'Hips' || c.bone === 'Spine' ? 'HitGut' : 'Hit';
      return { kind: 'step', clip, dir };
    }
    return { kind: 'lean' };
  }

  /** A steady shove (a wind), metres a second squared, over `dt`: leaned against until it is too much. */
  shove(accel: Vector3, dt: number): void {
    if (this.state === 'steady' || this.state === 'stepping') this.push.addScaledVector(accel, dt).setY(0);
  }

  /**
   * A drop of `drop` metres met at `speed` over the ground: nothing to speak of, taken in the knees, rolled out of, or
   * too much (down, with `out` set). A roll takes a harder landing than standing legs do.
   */
  land(drop: number, speed: number): Landing {
    const h = drop / this.height, rolling = speed > 2.2 * this.k;
    if (h < 0.34) return 'none';
    if (h < (rolling ? 1.75 : 1.05)) return rolling ? 'roll' : 'knees';
    this.state = 'falling';
    this.out = Math.min(0.4 + 0.6 * (h - 1), 3);
    return 'down';
  }
  /** How hard a drop is met, metres a second. */
  static impact = (drop: number): number => Math.sqrt(2 * G * Math.max(drop, 0));

  /** It is on the ground and limp; `rise` once `out` has run down and it lies still; `up` when it stands again. */
  down(): void {
    this.state = 'limp';
    this.push.set(0, 0, 0);
    this.off.set(0, 0, 0);
  }
  get canRise(): boolean {
    return this.state === 'limp' && this.out <= 0;
  }
  rise(): void {
    this.state = 'rising';
  }
  up(): void {
    this.state = 'steady';
    this.push.set(0, 0, 0);
    this.off.set(0, 0, 0);
  }

  /**
   * Each frame. Gives the speed the body is carried at by what it has not caught (add it to the root's own), and
   * whether the push has just grown past standing (true: play a catch step, as after a `step`).
   */
  update(dt: number, out = new Vector3()): { carry: Vector3; stepped: boolean } {
    let stepped = false;
    out.set(0, 0, 0);
    if (this.state === 'limp') this.out = Math.max(0, this.out - dt);
    if (this.state !== 'steady' && this.state !== 'stepping') return { carry: out, stepped };
    const { stand } = this.limits, p = this.push.length();
    if (this.state === 'steady') {
      // taken in the ankles and the hips: the weight goes off the feet with it and is brought back
      this.off.addScaledVector(this.push, dt);
      this.push.multiplyScalar(Math.exp(-7 * dt));
      this.off.multiplyScalar(Math.exp(-4.5 * dt));
      // a shove that goes on (a gale) is more than leaning holds
      if (p > stand * 1.25 || this.off.length() > 0.16 * this.k) (this.state = 'stepping'), (stepped = true);
    } else {
      // steps under it: carried along while they catch up
      out.copy(this.push);
      this.push.multiplyScalar(Math.exp(-3.2 * dt));
      this.off.copy(this.push).multiplyScalar(0.07);
      if (p < 0.2) this.state = 'steady';
    }
    return { carry: out, stepped };
  }

  /** How the trunk shows it, degrees, for a body facing `yaw` (radians, +Z at 0): backwards, and to its left. */
  tilt(yaw: number): { back: number; aside: number } {
    const fx = Math.sin(yaw), fz = Math.cos(yaw), v = this.off, lim = (a: number) => Math.min(Math.max(a, -16), 16);
    return { back: lim(-(v.x * fx + v.z * fz) * 110), aside: lim((v.x * fz - v.z * fx) * 110) };
  }
}
