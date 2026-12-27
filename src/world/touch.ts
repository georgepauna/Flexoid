import { type Bone, type Object3D, Vector3 } from 'three';
import { BONE_COUNT, BONE_NAMES, type BoneName } from '../core/bones';
import { DEG, smoothstep } from '../core/math';
import type { Rig, TubeName } from '../core/rig';
import type { ClipName } from '../anim/clips';
import type { Hand } from '../hold';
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
/** Where a spot of somebody's body is in the scene, as they are this moment (their matrices up to date). */
export function bodySpot(f: Touchable, spot: BodySpot, out = new Vector3()): Vector3 {
  if (spot.on === 'gripL' || spot.on === 'gripR') return f.grips[spot.on === 'gripL' ? 'L' : 'R'].getWorldPosition(out);
  const tube = f.rig.tubes[spot.on], t = spot.t ?? 0.5;
  tube.surf(t, (spot.round ?? 0) * DEG, P, N);
  P.addScaledVector(N, spot.off ?? 0);
  tube.skinAt(tube.sOf(t), skin);
  out.set(0, 0, 0);
  for (let i = 0; i < BONE_COUNT; i++) if (skin[i]) out.addScaledVector(B.copy(P).sub(f.rig.joints[BONE_NAMES[i]]).multiplyScalar(f.rig.K).applyMatrix4(f.getBone(BONE_NAMES[i]).matrixWorld), skin[i]);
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
  private held: Partial<Record<Hand, { spot: BodySpot; weight: number; of: Touchable; meet: number }>> = {};
  /** The hands that came to meet these. */
  private met: Partial<Record<Hand, { of: Touchable; hand: Hand }>> = {};
  private on: Record<Hand, boolean> = { L: false, R: false };
  private to: Record<Hand, { at: Vector3; weight: number }> = { L: { at: new Vector3(), weight: 0 }, R: { at: new Vector3(), weight: 0 } };
  private leant = false;
  constructor(readonly who: Touchable, public other: Touchable | null = null) {}

  /** Keeps a hand on a spot of the other's body, whatever the clip has it do; `weight` is how much of the way it goes, which is how it is eased in and out. `of`: on the body of somebody else. `meet`: how far a hand that is held comes to meet this one where the arm is too short, metres (0: it lies still, and the trunk goes there). */
  hold(hand: Hand, spot: BodySpot, weight = 1, of = this.other, meet = MEET): this {
    if (of) this.held[hand] = { spot, weight, of, meet };
    return this;
  }
  /** Lets go: at the next `update` the hand is the clip's again. */
  letGo(hand: Hand): this {
    delete this.held[hand];
    return this;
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
        this.on[hand] = false;
        continue;
      }
      const to = this.to[hand];
      if (held) bodySpot(held.of, held.spot, to.at);
      else {
        const { spot, was: usual } = row!.touch;
        bodySpot(other!, flip ? mirrorSpot(spot, other!.rig) : spot, to.at);
        handClear(who, hand);
        who.grips[hand].getWorldPosition(own);
        weight *= 1 - smoothstep(NEAR, FAR, own.distanceTo(to.at));
        if (usual) to.at.add(own.sub(who.object.localToWorld(was.set(flip ? -usual[0] : usual[0], usual[1], usual[2]))).clampLength(0, ABOUT));
      }
      to.weight = weight, any = this.on[hand] = true;
    }
    if (!any) return;
    // the arms first, and where they are too short the trunk goes along, towards what is out of reach
    let ahead = 0, left = 0, last = Infinity, wasAhead = 0, wasLeft = 0;
    for (let pass = 0; ; pass++) {
      own.set(0, 0, 0);
      for (const hand of ['L', 'R'] as const) {
        if (!this.on[hand]) continue;
        const { at, weight } = this.to[hand];
        this.short[hand] = handTo(who, hand, at, weight);
        // (what a held hand comes to meet it by, the trunk has not to go)
        const short = this.meets(hand) ? Math.max(0, this.short[hand] - this.held[hand]!.meet) : this.short[hand];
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
      const theirs = this.meets(hand), short = this.short[hand];
      if (!theirs || short < 1e-4) continue;
      // by as much as is missing, towards the hand that is held out
      const { of, weight, meet } = this.held[hand]!;
      who.grips[hand].getWorldPosition(own), of.grips[theirs].getWorldPosition(was);
      const far = own.distanceTo(was), by = Math.min(short, meet);
      if (far < 1e-6 || by <= 0) continue;
      handTo(of, theirs, own.sub(was).multiplyScalar(Math.min(1, by / far)).add(was)), (this.met[hand] = { of, hand: theirs });
      if (weight >= 1) this.short[hand] = who.grips[hand].getWorldPosition(own).distanceTo(of.grips[theirs].getWorldPosition(was));
      else this.short[hand] = short - by;
    }
  }
  /** The hand of the other's that this one is on, if it is on one. */
  private meets(hand: Hand): Hand | null {
    const on = this.held[hand]?.spot.on;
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
    if (this.leant) leanTrunk(this.who, this.who.object, this.back, this.aside), (this.leant = false);
  }
}
