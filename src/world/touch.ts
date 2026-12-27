import { type Bone, Matrix4, type Object3D, Quaternion, Vector3 } from 'three';
import { BONE_COUNT, BONE_NAMES, type BoneName } from '../core/bones';
import { DEG, smoothstep } from '../core/math';
import type { Rig, TubeName } from '../core/rig';
import type { ClipName } from '../anim/clips';
import { closedHand, type Hand } from '../hold';
import { handClear, handEnd, handTo, leanTrunk } from './legs';

/**
 * A spot on somebody's body: on the skin of one of its tubes, or in the middle of one of its closed hands. It is the same spot on every body,
 * a wide one or a thin one, and goes along with it however it stands or lies.
 */
export interface BodySpot {
  on: TubeName | 'gripL' | 'gripR';
  /** How far along the tube, 0 to 1 (the torso upwards, the limbs outwards), and how far round it, in degrees from the tube's own `u`. */
  t?: number;
  round?: number;
  /** How far off the skin, metres of a body of 1.75 m: as thick as what lies there, a hand or cloth. */
  off?: number;
  /** How much the fingers of a hand laid there keep from going along the tube, 0 to 1. Default 0.85 on a limb, which a hand goes round, and 0 elsewhere. */
  across?: number;
}
/** The spots that have a name, those of a limb for the left one: `spotOf`. */
export const BODY_SPOTS = {
  hand: { on: 'gripL' },
  forearm: { on: 'armL', t: 0.68, round: 60, off: 0.02 },
  upperArm: { on: 'armL', t: 0.32, round: 60, off: 0.025 },
  shoulder: { on: 'armL', t: 0.09, round: 80, off: 0.025 },
  chest: { on: 'torso', t: 0.72, round: 70, off: 0.03 },
  belly: { on: 'torso', t: 0.42, round: 90, off: 0.03 },
  back: { on: 'torso', t: 0.72, round: -70, off: 0.03 },
  head: { on: 'head', t: 0.86, round: 90, off: 0.03 },
  forehead: { on: 'head', t: 0.81, round: 90, off: 0.028, across: 0.6 },
  cheek: { on: 'head', t: 0.42, round: 35, off: 0.02 },
  thigh: { on: 'legL', t: 0.28, round: 60, off: 0.03 },
  shin: { on: 'legL', t: 0.68, round: 80, off: 0.02 },
} as const satisfies Record<string, BodySpot>;
export type BodySpotName = keyof typeof BODY_SPOTS;

/** What `Toucher` needs of either of the two: a `Flexoid` is one. */
export interface Touchable {
  readonly object: Object3D;
  readonly grips: Record<Hand, Object3D>;
  readonly rig: Rig;
  readonly playing: ClipName | null;
  readonly clipTime: number;
  readonly clipMirrored: boolean;
  getBone(name: BoneName): Bone;
  shape(hand: Hand, fingers: Record<string, number[]> | null, weight?: number): unknown;
}

const OTHER = (on: BodySpot['on']): BodySpot['on'] => (/[LR]$/.test(on) ? ((on.slice(0, -1) + (on.endsWith('L') ? 'R' : 'L')) as BodySpot['on']) : on);
/** The same spot on the other side of the body. */
export function mirrorSpot(spot: BodySpot, rig: Rig): BodySpot {
  if (spot.on === 'gripL' || spot.on === 'gripR') return { ...spot, on: OTHER(spot.on) };
  const tube = rig.tubes[spot.on], a = spot.round ?? 0;
  return { ...spot, on: OTHER(spot.on), round: Math.abs(tube.u.x) > 0.5 ? 180 - a : Math.abs(tube.v.x) > 0.5 ? -a : a };
}
/** A spot by its name, on the left or on the right (of the chest, the belly, the back and the head as well: a little to it). */
export function spotOf(name: BodySpotName, side: Hand, rig: Rig): BodySpot {
  const spot: BodySpot | undefined = BODY_SPOTS[name];
  if (!spot) throw new Error(`there is no spot "${name}" on a body`);
  return side === 'R' ? mirrorSpot(spot, rig) : spot;
}

const P = new Vector3(), N = new Vector3(), B = new Vector3(), skin = new Float32Array(BONE_COUNT);
/** Where a spot of somebody's body is in the scene, as they are this moment (their matrices up to date); `off`: the way straight off the skin there, which a hand has not. */
export function bodySpot(f: Touchable, spot: BodySpot, out = new Vector3(), off?: Vector3): Vector3 {
  if (spot.on === 'gripL' || spot.on === 'gripR') return f.grips[spot.on === 'gripL' ? 'L' : 'R'].getWorldPosition(out);
  const tube = f.rig.tubes[spot.on], t = spot.t ?? 0.5;
  tube.surf(t, (spot.round ?? 0) * DEG, P, N);
  P.addScaledVector(N, spot.off ?? 0);
  tube.skinAt(tube.sOf(t), skin);
  out.set(0, 0, 0), off?.set(0, 0, 0);
  for (let i = 0; i < BONE_COUNT; i++) {
    if (!skin[i]) continue;
    const { matrixWorld } = f.getBone(BONE_NAMES[i]);
    out.addScaledVector(B.copy(P).sub(f.rig.joints[BONE_NAMES[i]]).multiplyScalar(f.rig.K).applyMatrix4(matrixWorld), skin[i]);
    off?.addScaledVector(B.copy(N).transformDirection(matrixWorld), skin[i]);
  }
  off?.normalize();
  return out;
}

/** A hand of one clip on the body of whoever is in the other clip. */
export interface Touch {
  hand: Hand;
  spot: BodySpot;
  /** From when it is there to when it leaves, in seconds of the clip; the whole of it where that is not said. */
  from?: number;
  to?: number;
  /** How long it takes to come and to go. Default 0.25. */
  ease?: number;
  /** Where that spot is when both are 1.75 m tall, in metres from the place of the one whose hand it is: the hand then goes on doing there what the clip has it do (wiping, pressing). Left out: it stays right on the spot. */
  was?: [number, number, number];
  /** Not on the spot but so far from it, metres to the left of the one whose hand it is, up and ahead: the other end of what two hands have between them. */
  by?: [number, number, number];
  /** Hand in hand, both halfway to each other and palm to palm, the fingers closed so far (0 to 1). */
  clasp?: number;
}
/** The hands of whoever helps somebody up, laid on them for as long as that goes on: the left one lower on the body than the right. */
const tending = (low: BodySpot, high: BodySpot): Touch[] => [
  { hand: 'L', spot: { off: 0.05, ...low }, from: 0.8, to: 2.2, was: [-0.25, 0.25, 0.47] },
  { hand: 'R', spot: { off: 0.05, ...high }, from: 0.8, to: 2.2, was: [-0.45, 0.205, 0.49] },
];
/** Whose hand is where in the clips for two: by the clip, and by the one that the other is in. Of a hand in a hand only one goes to the other (`npx tsx scripts/dev/touch.ts` measures them). */
export const TOUCHES: Partial<Record<ClipName, Partial<Record<ClipName, Touch[]>>>> = {
  HelpUpGive: {
    HelpUpTake: [...tending({ on: 'torso', t: 0.14, round: 60 }, { on: 'torso', t: 0.5, round: 60 }), { hand: 'L', spot: { on: 'gripL' }, from: 2.6, to: 3.85 }],
    HelpUpTakeFront: [...tending({ on: 'torso', t: 0.1, round: 228 }, { on: 'torso', t: 0.44, round: 232 }), { hand: 'L', spot: { on: 'gripR' }, from: 2.6, to: 3.85 }],
    HelpUpTakeSide: [...tending({ on: 'torso', t: 0.08, round: 160 }, { on: 'torso', t: 0.4, round: 160 }), { hand: 'L', spot: { on: 'gripR' }, from: 2.6, to: 3.85 }],
  },
  ReviveGive: {
    ReviveTake: [
      { hand: 'L', spot: { on: 'torso', t: 0.54, round: 38, off: 0.05 }, from: 0.75, to: 2.3, was: [-0.2, 0.41, 0.48] },
      { hand: 'R', spot: { on: 'torso', t: 0.72, round: 70, off: 0.065 }, from: 1.35, to: 1.95 },
      { hand: 'L', spot: { on: 'gripL' }, from: 2.75, to: 4.3 },
    ],
  },
  // (the collar, a fist either side of the neck)
  Drag: {
    Dragged: [
      { hand: 'L', spot: { on: 'torso', t: 0.87, round: 306, off: 0.025 } },
      { hand: 'R', spot: { on: 'torso', t: 0.87, round: 234, off: 0.025 } },
    ],
  },
  // (what the cord goes round: the wrists, one from either side, and the right hand on its way about them)
  BindHands: {
    YieldBound: [
      { hand: 'L', spot: { on: 'armR', t: 0.95, round: 150, off: 0.04 }, from: 1.45, to: 3.3, was: [-0.033, 0.588, 0.327] },
      { hand: 'R', spot: { on: 'armL', t: 0.95, round: 150, off: 0.04 }, from: 1.45, to: 3.3, was: [0.014, 0.554, 0.382] },
    ],
  },
  // (the near forearm held; a ring on the one wrist, and on the other)
  // (a loaf is between the two: the hand comes under the other end of it)
  Take: { Give: [{ hand: 'R', spot: { on: 'gripR' }, from: 0.5, to: 0.75, ease: 0.3, by: [0.11, 0, 0.03] }] },
  Handshake: { Handshake: [{ hand: 'R', spot: { on: 'gripR' }, from: 0.5, to: 1.8, ease: 0.35, clasp: 0.5 }] },
  HighFive: { HighFive: [{ hand: 'R', spot: { on: 'gripR' }, from: 0.56, to: 0.7, ease: 0.16, clasp: 0.05 }] },
  Cuff: {
    Cuffed: [
      { hand: 'L', spot: { on: 'armR', t: 0.88, round: 160, off: 0.045 }, from: 0.6, to: 2.3 },
      { hand: 'R', spot: { on: 'armL', t: 0.94, round: 90, off: 0.05 }, from: 0.98, to: 1.25, was: [-0.077, 0.962, 0.589] },
      { hand: 'R', spot: { on: 'armR', t: 0.94, round: 90, off: 0.05 }, from: 1.6, to: 1.9, was: [0.026, 0.94, 0.589] },
    ],
  },
};

/** So far from where the clip has it a hand still goes for the other's body, and so far it no longer does: the two then do not stand as the clips are drawn for. */
const NEAR = 0.4, FAR = 0.65;
/** What the clip's hand does about its spot, at most. */
const ABOUT = 0.12;
/** The trunk goes along by so many degrees at most, found in so many goes; from the waist to the shoulders it is so long. */
const MOST = 25, LEANS = 3, TRUNK = 0.42;
/** A hand that is held comes so far to meet the one that holds it and does not reach it, metres: a tall one's arm ends above where a small one's hangs. */
const MEET = 0.35;
const own = new Vector3(), was = new Vector3();

/** The grip point of a hand is so far out of its palm, metres of a body of 1.75 m: a palm that lies on a spot has it that much in the skin. */
const PALM = 0.034;
/** An arm from the shoulder to the grip point when it is straight, metres of the same body. */
const ARM = 0.635;
/** Two flat hands palm to palm have their grip points so far past each other, each on the other's side, and nearer to each other the more the fingers are closed, which are between the two; a palm on the back of a hand has its own so far off that one's. */
const PALMS = (curl: number): number => 0.03 - 0.08 * curl, OVER = 0.032;
/** How far the fingers are closed that lie on a head or a trunk, and round an arm, a leg or a hand; and the thumb. */
const FLAT = 0.16, ROUND = 0.42, CLASP = 0.5, THUMB = 0.25;
const shapes = new WeakMap<Rig, Map<string, Record<string, number[]>>>();
/** The fingers of a hand that lies on something. */
function laidHand(rig: Rig, hand: Hand, curl: number): Record<string, number[]> {
  let all = shapes.get(rig);
  if (!all) shapes.set(rig, (all = new Map()));
  const key = `${hand} ${curl}`;
  let shape = all.get(key);
  if (!shape) all.set(key, (shape = closedHand(rig, hand, curl, THUMB)));
  return shape;
}
const X = new Vector3(), Z = new Vector3(), M = new Matrix4(), UP = new Vector3(0, 1, 0);
/** The turn of a hand whose back faces `back` and whose fingers go `along`, as nearly as that is square to it. */
function handTurn(hand: Hand, back: Vector3, along: Vector3, out: Quaternion): Quaternion {
  X.copy(along).addScaledVector(back, -along.dot(back)).normalize().multiplyScalar(hand === 'L' ? 1 : -1);
  return out.setFromRotationMatrix(M.makeBasis(X, back, Z.crossVectors(X, back)));
}
/** Which way the back of a hand, its fingers and its thumb are, as the hand is turned. */
const backOf = (q: Quaternion, out: Vector3): Vector3 => out.set(0, 1, 0).applyQuaternion(q);
const fingersOf = (q: Quaternion, hand: Hand, out: Vector3): Vector3 => out.set(hand === 'L' ? 1 : -1, 0, 0).applyQuaternion(q);
/** Which way somebody faces. */
const aheadOf = (f: Touchable, out: Vector3): Vector3 => out.set(0, 0, 1).transformDirection(f.object.matrixWorld);
const wristOf = (f: Touchable, hand: Hand): Bone => f.getBone(hand === 'L' ? 'LeftHand' : 'RightHand');
const pole = new Vector3();
/** Where the elbow of an arm is that holds a hand: behind it, and below one that is raised. Left to the solver it goes over from side to side as the arm swings by the body. */
const elbowAt = (f: Touchable, out: Vector3): Vector3 => out.set(0, -1, -1.5).transformDirection(f.object.matrixWorld);
const chestOf = (f: Touchable, out: Vector3): Vector3 => out.setFromMatrixPosition(f.getBone('Chest').matrixWorld);
const shoulderOf = (f: Touchable, hand: Hand, out: Vector3): Vector3 => out.setFromMatrixPosition(f.getBone(hand === 'L' ? 'LeftUpperArm' : 'RightUpperArm').matrixWorld);
const off = new Vector3(), way = new Vector3(), axis = new Vector3(), side = new Vector3(), a = new Vector3(), b = new Vector3(), qa = new Quaternion(), qb = new Quaternion();

/** Where a hand goes and how much of the way; with `turn` it is turned `as` that and its fingers closed by `curl`, and with `theirs` the hand it takes is turned as `other` and brought to `stays`, by as much as this one is (and `meet` further at most), if this one gets there. */
interface Sent { at: Vector3; weight: number; turn: boolean; as: Quaternion; theirs: boolean; other: Quaternion; stays: Vector3; meet: number; curl: number }
const sent = (): Sent => ({ at: new Vector3(), weight: 0, turn: false, as: new Quaternion(), theirs: false, other: new Quaternion(), stays: new Vector3(), meet: 0, curl: 0 });
/** What a hand is kept on. */
interface Held { spot: BodySpot; weight: number; of: Touchable; meet: number; palm: boolean; over: boolean }

/**
 * The hands of one figure on another. In a clip for two they go where the other's body really is, however tall and broad either is
 * (`TOUCHES`); and any hand can be sent to any spot of the other's (`hold`), or of a third one's, and let go again. A hand on a
 * hand that does not get there is met by it.
 *
 *     const t = new Toucher(helper, fallen);
 *     // each frame, once both have been updated and put in their places; of two that touch each other the one who is led goes first
 *     fallen.update(dt), helper.update(dt), t.update();
 */
export class Toucher {
  /** How much of the way the hands go for the clips' own touches, 0 to 1. */
  weight = 1;
  /** How the trunk leans already, for whoever leans it as well (`leanTrunk`: degrees back, and to its left): what an arm needs comes on top of it. */
  back = 0;
  aside = 0;
  /** How far each hand still was from its spot in the last `update`, metres; 0 for one that goes to none. */
  readonly short: Record<Hand, number> = { L: 0, R: 0 };
  private held: Partial<Record<Hand, Held>> = {};
  /** What each hand is on in this `update`: that, or a hand it clasps in its clip. */
  private now: Partial<Record<Hand, Held>> = {};
  /** The hands that came to meet these. */
  private met: Partial<Record<Hand, { of: Touchable; hand: Hand }>> = {};
  /** The hands whose fingers are shaped, these and those that came to meet them. */
  private shaped: { of: Touchable; hand: Hand }[] = [];
  private on: Record<Hand, boolean> = { L: false, R: false };
  private to: Record<Hand, Sent> = { L: sent(), R: sent() };
  private leant = false;
  constructor(readonly who: Touchable, public other: Touchable | null = null) {}

  /** Keeps a hand on a spot of the other's body, whatever the clip has it do; `weight` is how much of the way it goes, which is how it is eased in and out. `of`: on the body of somebody else. `meet`: how far a hand that is held comes to meet this one where the arm is too short, metres (0: it lies still, and the trunk goes there). `palm`: the hand is turned to lie on the skin with its palm, its fingers round what is there, and a hand that is held is turned to it as well; without it the hand stays as its clip has it. */
  hold(hand: Hand, spot: BodySpot, weight = 1, of = this.other, meet = MEET, palm = true): this {
    const last = this.held[hand];
    if (of) this.held[hand] = { spot, weight, of, meet, palm, over: last?.of === of && last.spot.on === spot.on ? last.over : true };
    return this;
  }
  /** Lets go: at the next `update` the hand is the clip's again. */
  letGo(hand: Hand): this {
    delete this.held[hand];
    return this;
  }

  /** Gives the arms and the trunk back to the clips until the next `update`, for whoever wants to know how the figure is by itself. */
  clear(): void {
    if (this.leant) leanTrunk(this.who, this.who.object, this.back, this.aside), (this.leant = false);
    this.part();
    for (const hand of ['L', 'R'] as const) if (this.on[hand]) handClear(this.who, hand);
  }

  /** The clips' own touches at this moment, with how much of each there is. */
  private touches(): { touch: Touch; weight: number }[] {
    const { who, other } = this, mine = who.playing && TOUCHES[who.playing], rows = mine && other?.playing ? mine[other.playing] : undefined, t = who.clipTime;
    return (rows ?? []).map((touch) => {
      const ease = touch.ease ?? 0.25, come = touch.from === undefined ? 1 : smoothstep(touch.from - ease, touch.from, t), go = touch.to === undefined ? 0 : smoothstep(touch.to, touch.to + ease, t);
      return { touch, weight: come * (1 - go) };
    });
  }

  /** Sends the hands. Every frame, after both figures' `update` and once both are where they stand. */
  update(): void {
    const { who, other } = this, rows = this.weight > 0 ? this.touches() : [], flip = who.clipMirrored;
    who.object.updateWorldMatrix(true, false);
    for (const o of new Set([rows.length ? other : null, this.held.L?.of, this.held.R?.of])) o?.object.updateWorldMatrix(true, true);
    if (this.leant) leanTrunk(who, who.object, this.back, this.aside), (this.leant = false);
    this.part();
    let any = false;
    for (const hand of ['L', 'R'] as const) {
      this.short[hand] = 0;
      const held = this.held[hand], row = held ? undefined : rows.filter((r) => (flip ? r.touch.hand !== hand : r.touch.hand === hand)).reduce<(typeof rows)[number] | undefined>((a, r) => (r.weight > (a?.weight ?? 0) ? r : a), undefined);
      let weight = held ? held.weight : (row?.weight ?? 0) * this.weight;
      if (weight <= 0) {
        if (this.on[hand]) handEnd(who, hand);
        this.on[hand] = this.to[hand].turn = false;
        continue;
      }
      const to = this.to[hand];
      to.turn = to.theirs = false;
      this.now[hand] = held;
      if (held?.palm) handClear(who, hand), this.lay(hand, held);
      else if (held) bodySpot(held.of, held.spot, to.at);
      else {
        const { spot, was: usual, by, clasp } = row!.touch;
        bodySpot(other!, flip ? mirrorSpot(spot, other!.rig) : spot, to.at);
        handClear(who, hand);
        who.grips[hand].getWorldPosition(own);
        if (clasp !== undefined) {
          weight *= 1 - smoothstep(2 * NEAR, 2 * FAR, own.distanceTo(to.at));
          this.lay(hand, (this.now[hand] = { spot: flip ? mirrorSpot(spot, other!.rig) : spot, weight, of: other!, meet: MEET, palm: true, over: true }), clasp);
          to.weight = weight, any = this.on[hand] = true;
          continue;
        }
        weight *= 1 - smoothstep(NEAR, FAR, own.distanceTo(to.at));
        if (by) to.at.add(was.set(flip ? -by[0] : by[0], by[1], by[2]).multiplyScalar(who.rig.K).applyQuaternion(who.object.getWorldQuaternion(qa)));
        if (usual) to.at.add(own.sub(who.object.localToWorld(was.set(flip ? -usual[0] : usual[0], usual[1], usual[2]))).clampLength(0, ABOUT));
      }
      to.weight = weight, any = this.on[hand] = true;
    }
    if (!any) return this.fingers();
    // the arms first, and where they are too short the trunk goes along, towards what is out of reach
    let ahead = 0, left = 0, last = Infinity, wasAhead = 0, wasLeft = 0;
    for (let pass = 0; ; pass++) {
      own.set(0, 0, 0);
      for (const hand of ['L', 'R'] as const) {
        if (!this.on[hand]) continue;
        const { at, weight, turn, as } = this.to[hand];
        this.short[hand] = turn ? handTo(who, hand, at, weight, { turn: as, firm: false, pole: this.to[hand].theirs ? elbowAt(who, pole) : undefined }) : handTo(who, hand, at, weight);
        // (what a held hand comes to meet it by, the trunk has not to go)
        const short = this.meets(hand) ? Math.max(0, this.short[hand] - (this.to[hand].theirs ? this.to[hand].meet : this.now[hand]!.meet)) : this.short[hand];
        // (which way it is short: from the shoulder to the spot, along the floor)
        was.setFromMatrixPosition(who.getBone(hand === 'L' ? 'LeftUpperArm' : 'RightUpperArm').matrixWorld);
        who.object.worldToLocal(was), who.object.worldToLocal(P.copy(at)).sub(was).setY(0);
        if (P.lengthSq() > 1e-8) own.addScaledVector(P.normalize(), short);
      }
      const much = own.length();
      if (much >= last) {
        // (a trunk that is as low as it goes takes the arms no nearer: as it was before)
        if (ahead === wasAhead && left === wasLeft) break;
        (ahead = wasAhead), (left = wasLeft), (last = Infinity), (pass = LEANS - 1);
        leanTrunk(who, who.object, this.back - ahead, this.aside + left);
        continue;
      }
      if (pass >= LEANS || much < 0.004) break;
      (last = much), (wasAhead = ahead), (wasLeft = left);
      const more = much / (TRUNK * who.rig.K) / DEG;
      (ahead += (own.z / much) * more), (left += (own.x / much) * more);
      const all = Math.hypot(ahead, left);
      if (all > MOST) (ahead *= MOST / all), (left *= MOST / all);
      leanTrunk(who, who.object, this.back - ahead, this.aside + left), (this.leant = true);
    }
    for (const hand of ['L', 'R'] as const) {
      const theirs = this.meets(hand), short = this.short[hand], to = this.to[hand];
      if (!theirs || (short < 1e-4 && !to.theirs)) continue;
      // by as much as is missing, towards the hand that is held out
      const { of, weight, meet } = this.now[hand]!;
      if (to.theirs) {
        // (and turned to it: this one's place is a palm's thickness and its own from theirs)
        who.grips[hand].getWorldPosition(own).sub(to.at).clampLength(0, Math.min(short, to.meet)).add(to.stays);
        own.sub(of.grips[theirs].getWorldPosition(was)).multiplyScalar(weight).add(was);
        wristOf(of, theirs).getWorldQuaternion(qa).slerp(to.other, weight);
        b.copy(to.at).sub(to.stays);
        handTo(of, theirs, own, 1, { turn: qa, firm: false, pole: elbowAt(of, pole) }), (this.met[hand] = { of, hand: theirs });
        // (what that arm cannot do of it, for its length or its wrist, this one makes up for: the two hands keep their hold)
        wristOf(of, theirs).getWorldQuaternion(qb).multiply(qa.invert()), b.applyQuaternion(qb);
        if (of.grips[theirs].getWorldPosition(was).distanceTo(own) > 0.002 || Math.abs(qb.w) < 0.9999) handTo(who, hand, was.add(b), weight, { turn: to.as.premultiply(qb), firm: false, pole: elbowAt(who, pole) });
        // (and once more with its hand as its wrist lets it be, where that has cost it some of the way)
        if (weight >= 1 && who.grips[hand].getWorldPosition(own).distanceTo(was.copy(of.grips[theirs].getWorldPosition(P)).add(b)) > 0.004) handTo(who, hand, was, 1, { turn: wristOf(who, hand).getWorldQuaternion(qa), firm: false, pole: elbowAt(who, pole) });
        this.short[hand] = weight >= 1 ? own.copy(who.grips[hand].getWorldPosition(own)).sub(b).distanceTo(of.grips[theirs].getWorldPosition(was)) : Math.max(0, short - to.meet);
        continue;
      }
      who.grips[hand].getWorldPosition(own), of.grips[theirs].getWorldPosition(was);
      const far = own.distanceTo(was), by = Math.min(short, meet);
      if (far < 1e-6 || by <= 0) continue;
      handTo(of, theirs, own.sub(was).multiplyScalar(Math.min(1, by / far)).add(was)), (this.met[hand] = { of, hand: theirs });
      if (weight >= 1) this.short[hand] = who.grips[hand].getWorldPosition(own).distanceTo(of.grips[theirs].getWorldPosition(was));
      else this.short[hand] = short - by;
    }
    this.fingers();
  }
  /** Where a hand goes that is laid down with its palm, and how it is turned there. */
  private lay(hand: Hand, held: Held, clasp?: number): void {
    const { who } = this, to = this.to[hand], { of, spot } = held, theirs = this.meets(hand), K = who.rig.K;
    to.turn = true;
    shoulderOf(who, hand, own);
    if (!theirs) {
      bodySpot(of, spot, to.at, off);
      way.copy(to.at).sub(own).normalize().addScaledVector(UP, 0.3);
      way.addScaledVector(off, -way.dot(off));
      const limb = spot.on !== 'torso' && spot.on !== 'head', across = spot.across ?? (limb ? 0.85 : 0);
      if (across) {
        // (round an arm or a leg, not along it)
        const t = spot.t ?? 0.5;
        bodySpot(of, { ...spot, t: t + 0.04 }, axis).sub(bodySpot(of, { ...spot, t: t - 0.04 }, was)).normalize();
        way.addScaledVector(axis, -across * way.dot(axis));
      }
      if (way.lengthSq() < 1e-4) fingersOf(wristOf(who, hand).getWorldQuaternion(qa), hand, way);
      handTurn(hand, off, way, to.as), (to.curl = limb ? ROUND : FLAT);
      to.at.addScaledVector(off, -PALM * K);
      return;
    }
    const grip = of.grips[theirs].getWorldPosition(to.at);
    wristOf(who, hand).getWorldQuaternion(qa), wristOf(of, theirs).getWorldQuaternion(qb);
    if (clasp !== undefined) grip.lerp(who.grips[hand].getWorldPosition(a), 0.5);
    if (held.meet > 0) {
      // Palm to palm, each hand turned about as far as the other. `off` is where this palm faces: as the clips have the two, but for what
      // would have them reach past each other; where that says nothing (both palms face home) and side by side the taller one's faces back,
      // which a raised arm's cannot, and stays so however the two swing
      side.copy(chestOf(of, a)).sub(chestOf(who, b)).setY(0).normalize();
      off.copy(backOf(qb, a)).sub(backOf(qa, b));
      off.addScaledVector(side, -Math.min(0, off.dot(side)));
      // Held hands swing little: where theirs hangs from its shoulder, the hold is nearer under it than the hand of one who walks alone
      const beside = 1 - smoothstep(0.3, 0.8, Math.max(Math.abs(aheadOf(who, a).dot(side)), Math.abs(aheadOf(of, b).dot(side))));
      const none = 1 - Math.min(1, off.length() / 2) * (1 - beside);
      off.multiplyScalar(1 - beside);
      shoulderOf(of, theirs, b), aheadOf(of, a);
      const hangs = beside * smoothstep(0.84, 0.93, grip.distanceTo(b) / (ARM * of.rig.K));
      P.copy(grip);
      grip.addScaledVector(a, -0.85 * hangs * was.copy(grip).sub(b).dot(a));
      // and it is where both arms get to: no further off than this one is long, and no nearer to their shoulder than an arm folds with ease
      grip.sub(own).clampLength(0, 0.97 * ARM * K).add(own).sub(b);
      const most = 0.5 * ARM * of.rig.K, on = grip.dot(a), less = most * most - grip.lengthSq();
      if (less > 0) grip.addScaledVector(a, Math.sqrt(on * on + less) - on).add(b).sub(own).clampLength(0, 0.97 * ARM * K).add(own);
      else grip.add(b);
      to.meet = held.meet - grip.sub(P).clampLength(0, held.meet).length(), grip.add(P);
      way.copy(grip).sub(own).normalize();
      const back = of.rig.K > who.rig.K ? -none : none;
      off.addScaledVector(aheadOf(who, a).add(aheadOf(of, b)), -0.5 * back).addScaledVector(UP, -0.35 * back).normalize();
      axis.copy(grip).sub(shoulderOf(of, theirs, b)).normalize();
      // (two that hang side by side lie along each other: the fingers are between them, and would come out at the other's back)
      const along = Math.max(0, way.dot(axis));
      to.curl = clasp ?? CLASP;
      handTurn(hand, a.copy(off).negate(), way.addScaledVector(side, 0.8 - 0.5 * beside), to.as), handTurn(theirs, off, axis.addScaledVector(side, 0.5 * beside - 0.8), to.other);
      (to.theirs = true), to.stays.copy(grip);
      grip.addScaledVector(off, (PALMS(to.curl) - 0.024 * along) * K);
      return;
    }
    way.copy(grip).sub(own).normalize();
    // a hand that lies still is taken from the side that faces the one who takes it, the fingers across it: the back of it, or the palm
    backOf(qb, off);
    const faces = -way.dot(off);
    held.over = held.over ? faces > -0.25 : faces > 0.25;
    grip.addScaledVector(off, (held.over ? OVER : PALMS(CLASP)) * of.rig.K);
    if (!held.over) off.negate();
    fingersOf(qb, theirs, axis);
    way.addScaledVector(off, -way.dot(off)), way.addScaledVector(axis, -0.85 * way.dot(axis));
    if (way.lengthSq() < 1e-4) fingersOf(qa, hand, way);
    handTurn(hand, off, way, to.as), (to.curl = CLASP);
  }
  /** Shapes the fingers of the hands that lie on something, and gives those back that no longer do. */
  private fingers(): void {
    const now: { of: Touchable; hand: Hand }[] = [];
    const lay = (of: Touchable, hand: Hand, curl: number, weight: number) => (of.shape(hand, laidHand(of.rig, hand, curl), weight), now.push({ of, hand }));
    for (const hand of ['L', 'R'] as const) {
      const to = this.to[hand], met = this.met[hand];
      if (!this.on[hand] || !to.turn) continue;
      lay(this.who, hand, to.curl, to.weight);
      if (to.theirs && met) lay(met.of, met.hand, to.curl, to.weight);
    }
    for (const s of this.shaped) if (!now.some((n) => n.of === s.of && n.hand === s.hand)) s.of.shape(s.hand, null);
    this.shaped = now;
  }
  /** The hand of the other's that this one is on, if it is on one. */
  private meets(hand: Hand): Hand | null {
    const on = this.now[hand]?.spot.on;
    return on === 'gripL' ? 'L' : on === 'gripR' ? 'R' : null;
  }
  /** The hands that came to meet these are their own clips' again. */
  private part(): void {
    for (const m of [this.met.L, this.met.R]) if (m) handEnd(m.of, m.hand);
    this.met = {};
  }

  /** Gives both hands back to the clip. */
  release(): void {
    this.held = {};
    this.part();
    for (const hand of ['L', 'R'] as const) if (this.on[hand]) handEnd(this.who, hand), (this.on[hand] = false);
    this.fingers();
    if (this.leant) leanTrunk(this.who, this.who.object, this.back, this.aside), (this.leant = false);
  }
}
