import { Quaternion, Vector3 } from 'three';
import { DEG } from '../core/math';
import type { ClipName } from '../anim/clips';
import { bodySpot, type BodySpot, mirrorSpot, type Touchable, Toucher } from './touch';
import type { Hand } from '../hold';

/**
 * Somebody carried by somebody else: on a lap, on an arm, in both arms, over a shoulder, by two, or going on another's shoulder.
 * The clips have how each of them holds themselves (`src/anim/borne.ts`); here the one who is carried is put where the other's body
 * has room for them, whatever the size of either, and the hands of both are laid on each other.
 */
export type BorneWay = 'lap' | 'arm' | 'arms' | 'shoulder' | 'two' | 'beside';

interface Laid { hand: Hand; spot: BodySpot }
interface Way {
  /** The clip of the one who is carried, and what whoever carries them plays: a clip of the whole body, or a gesture over their steps. */
  clip: ClipName;
  by: ClipName;
  /** How far the one who is carried is turned to the bearer's left, degrees. */
  yaw: number;
  /** What of the one carried lies on what of the bearer: its places averaged, by height and across. */
  on: { mine: BodySpot; theirs: BodySpot }[];
  /** And what of them comes up against what of the bearer: the one of `theirs` that is furthest out to where they are, `out` metres (of the smaller one) between. */
  mine: BodySpot[];
  theirs: BodySpot[];
  /** Which way that is from the bearer, to the left and ahead. */
  out: [number, number];
  gap: number;
  /** The hands of the one who is carried on the bearer, and the bearer's on them. */
  holds: Laid[];
  held: Laid[];
  /** The hands of a second bearer on them. */
  also?: Laid[];
}
const top = (t: number, on: 'legL' | 'legR' = 'legR', off = 0): BodySpot => ({ on, t, round: 90, off });
const under = (t: number, on: 'legL' | 'legR'): BodySpot => ({ on, t, round: -90, off: 0 });
const torso = (t: number, round: number, off = 0): BodySpot => ({ on: 'torso', t, round, off });
const FRONT = [torso(0.3, 90), torso(0.5, 90), torso(0.7, 80)];
/** The ways to be carried, those of one side for the usual one: a lap's right thigh, the left arm, the right shoulder. */
export const BORNE_WAYS: Record<BorneWay, Way> = {
  lap: {
    clip: 'SitLap', by: 'Sit', yaw: 62, on: [{ mine: under(0.12, 'legL'), theirs: top(0.24) }, { mine: under(0.12, 'legR'), theirs: top(0.24) }],
    mine: [torso(0.3, 0), torso(0.6, 0), torso(0.76, 0)], theirs: FRONT, out: [0, 1], gap: 0.03,
    holds: [], held: [{ hand: 'R', spot: { on: 'torso', t: 0.3, round: 170, off: 0.03 } }, { hand: 'L', spot: { on: 'legR', t: 0.36, round: 90, off: 0.03 } }],
  },
  arm: {
    clip: 'OnArm', by: 'HoldChild', yaw: -52, on: [{ mine: under(0.16, 'legL'), theirs: { on: 'armL', t: 0.74, round: 0 } }, { mine: under(0.16, 'legR'), theirs: { on: 'armL', t: 0.74, round: 0 } }],
    mine: [torso(0.3, 180), torso(0.6, 180), torso(0.76, 180)], theirs: FRONT, out: [0, 1], gap: 0.03,
    holds: [{ hand: 'R', spot: torso(0.88, -60, 0.03) }], held: [{ hand: 'L', spot: { on: 'legL', t: 0.3, round: 20, off: 0.03 } }],
  },
  arms: {
    clip: 'InArms', by: 'BearInArms', yaw: 90, on: [{ mine: torso(0.66, -90), theirs: { on: 'armR', t: 0.72, round: 90 } }, { mine: under(0.42, 'legL'), theirs: { on: 'armL', t: 0.72, round: 90 } }],
    mine: [torso(0.4, 0), torso(0.6, 0)], theirs: FRONT, out: [0, 1], gap: 0.02,
    holds: [], held: [{ hand: 'R', spot: { on: 'armR', t: 0.2, round: 180, off: 0.025 } }, { hand: 'L', spot: { on: 'legR', t: 0.44, round: 180, off: 0.03 } }],
  },
  shoulder: {
    clip: 'CarriedBody', by: 'CarryBody', yaw: 180, on: [{ mine: torso(0.5, 90), theirs: { on: 'armR', t: 0.03, round: 90 } }],
    mine: [], theirs: [], out: [0, 1], gap: 0, holds: [], held: [],
  },
  two: {
    clip: 'BorneByTwo', by: 'BearShoulders', yaw: 0, on: [{ mine: { on: 'armL', t: 0.02, round: -90 }, theirs: { on: 'armL', t: 0.6, round: 90 } }, { mine: { on: 'armR', t: 0.02, round: -90 }, theirs: { on: 'armR', t: 0.6, round: 90 } }],
    mine: [torso(0.8, -90), { on: 'head', t: 0.55, round: -90 }], theirs: FRONT, out: [0, 1], gap: 0.03,
    holds: [], held: [{ hand: 'R', spot: torso(0.7, 100, 0.035) }, { hand: 'L', spot: torso(0.62, 76, 0.035) }],
    also: [{ hand: 'L', spot: { on: 'legL', t: 0.56, round: -90, off: 0.03 } }, { hand: 'R', spot: { on: 'legR', t: 0.56, round: -90, off: 0.03 } }],
  },
  beside: {
    clip: 'LeanOn', by: 'PropUp', yaw: 0, on: [], mine: [torso(0.3, 0), torso(0.62, 0), torso(0.72, -30), torso(0.75, 0)], theirs: [torso(0.3, 180), torso(0.62, 180), torso(0.75, 180)], out: [-1, 0], gap: 0.02,
    holds: [{ hand: 'L', spot: { on: 'armL', t: 0.1, round: 70, off: 0.03 } }], held: [{ hand: 'R', spot: torso(0.4, 190, 0.03) }, { hand: 'L', spot: { on: 'armL', t: 0.92, round: 90, off: 0.02 } }],
  },
};

const A = new Vector3(), B = new Vector3(), V = new Vector3(), ahead = new Vector3(), left = new Vector3(), to = new Vector3(), Q = new Quaternion(), UP = new Vector3(0, 1, 0);

export class Borne {
  /** Where the one who is carried is, as long as they are, and turned how far (degrees to the left of +Z). */
  readonly at = new Vector3();
  yaw = 0;
  private mine: Toucher;
  private theirs: Toucher | null = null;
  private second: Toucher | null = null;
  private way: Way | null = null;
  weight = 1;
  constructor(readonly who: Touchable) { this.mine = new Toucher(who); }
  get by(): Touchable | null { return this.theirs?.who ?? null; }
  /** How far each hand was from its place in the last `update`, metres: the one's that is carried, left and right, and the bearer's. */
  get short(): [number, number, number, number] {
    const a = this.mine.short, b = this.theirs?.short;
    return [a.L, a.R, b?.L ?? 0, b?.R ?? 0];
  }
  /** Be carried from now on, `weight` 0 to 1 so much of the way from where one stands; `also`: the second of two bearers ("two"), who goes ahead. */
  on(by: Touchable, how: BorneWay, weight = 1, also: Touchable | null = null): this {
    if (this.second && this.second.who !== also) this.second.release(), (this.second = null);
    if (also) this.second ??= new Toucher(also);
    if (this.theirs?.who !== by) this.theirs?.release(), (this.theirs = new Toucher(by));
    (this.way = BORNE_WAYS[how]), (this.weight = weight);
    return this;
  }
  off(): this {
    this.theirs?.release(), this.mine.release(), this.second?.release(), (this.theirs = this.second = null), (this.way = null);
    return this;
  }
  update(): void {
    const { who, way, theirs } = this;
    if (!way || !theirs) return;
    const by = theirs.who, flip = who.clipMirrored, g = flip ? -1 : 1;
    // (as the clips have the two: what their hands and arms were made to do for the last picture is no measure for this one)
    for (const t of [this.mine, theirs, this.second]) t?.clear();
    by.object.updateWorldMatrix(true, true);
    const mine = (s: BodySpot) => (flip ? mirrorSpot(s, who.rig) : s), other = (s: BodySpot) => (flip ? mirrorSpot(s, by.rig) : s);
    ahead.set(0, 0, 1).transformDirection(by.object.matrixWorld).setY(0).normalize(), left.crossVectors(UP, ahead);
    const root = who.object, from = V.copy(root.position), yaw0 = Q.copy(root.quaternion);
    root.quaternion.setFromAxisAngle(UP, Math.atan2(ahead.x, ahead.z) + g * way.yaw * DEG);
    by.object.getWorldPosition(root.position);
    root.updateWorldMatrix(true, true);
    to.set(0, 0, 0);
    for (const { mine: m, theirs: t } of way.on) to.add(bodySpot(by, other(t), A)).sub(bodySpot(who, mine(m), B));
    if (way.on.length) to.multiplyScalar(1 / way.on.length);
    if (way.mine.length) {
      // (across what is between them: as near as the two bodies let each other)
      const out = B.copy(left).multiplyScalar(g * way.out[0]).addScaledVector(ahead, way.out[1]).clone();
      const theirsOut = Math.max(...way.theirs.map((s) => bodySpot(by, other(s), A).dot(out))), mineIn = Math.min(...way.mine.map((s) => bodySpot(who, mine(s), A).dot(out)));
      to.addScaledVector(out, theirsOut + way.gap * who.rig.K - mineIn - to.dot(out));
    }
    root.position.add(to);
    if (this.weight < 1) root.position.lerpVectors(from, root.position, this.weight), root.quaternion.slerpQuaternions(yaw0, root.quaternion.clone(), this.weight);
    root.updateWorldMatrix(true, true);
    this.at.copy(root.position), (this.yaw = 2 * Math.atan2(root.quaternion.y, root.quaternion.w) / DEG);
    const H = (h: Hand): Hand => (flip ? (h === 'L' ? 'R' : 'L') : h);
    for (const l of way.held) theirs.hold(H(l.hand), mine(l.spot), this.weight, who);
    for (const l of way.holds) this.mine.hold(H(l.hand), other(l.spot), this.weight, by);
    // (a hand may lie on the arm that lies on it: the one who is carried first)
    this.mine.update(), theirs.update();
    if (this.second) {
      for (const l of way.also ?? []) this.second.hold(H(l.hand), mine(l.spot), this.weight, who);
      this.second.update();
    }
  }
}
