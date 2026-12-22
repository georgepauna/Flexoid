import { breath, shifts, shiftWith } from './living';
import { lerp, smoothstep, TAU } from '../core/math';
import { CarryId, ITEM } from '../carry';
import type { Hand } from '../hold';
import { ArmPose, curve, Pose, rx, ry, rz, ypr } from './pose';
import { ClipDef, ClipMark, MarkKind } from './gait';
import { away, heldAside, mixPose } from './handle';
import { mixArm, pulse, REST, stand, V3, weigh } from './story';

/**
 * A hand into a pocket, a pouch or a bag, and out with what was in it; and the same back. The place is a carry
 * point as a scabbard's is (`space: 'carry'`), a hand's length inside the mouth: the hand comes to the mouth, goes
 * in along the way out the point gives, closes on the thing (`reach`), and brings it out (`take`) to where a thing
 * just taken is had, at the waist with the eyes on it. Putting it away is the same run backwards (`stow`, `release`).
 */

/** The fingers under a thing that fills the hand and lies along them: a phone, a flask, a purse. */
export const ITEM_CURL = 0.3;

/** Where a thing just taken out is had, and one about to be put away: at the waist in front, the eyes on it. Every take ends here and every put starts here. */
export function heldItem(p: Pose, look = 1): void {
  stand(p);
  p.reach('R', { at: [0.09, -0.03, 0.3], elbow: [0.6, -1, -0.25], roll: 80 });
  p.fingers('R', ITEM_CURL, null, 0.5);
  p.head(24 * look, -6 * look, 0);
}

interface Stash {
  hand: Hand;
  /** Seconds into the take: the hand is at the mouth, has the thing, is out of the mouth again, and has settled where the thing is held. */
  at: number;
  has: number;
  out: number;
  held: number;
  elbow?: V3;
  /** Round a point on the way between the place and where the thing is held (from the chest joint, world axes): out past the hip, for a hand that comes from behind. `span` is seconds either side of `out`. */
  via?: { at: V3; elbow?: V3; span?: [number, number] };
  /** The trunk helps while the hand is in: the chest turned (degrees, + to the character's left) and bowed, the hips turned, the shoulder rolled forward and lifted. */
  turn?: number;
  bow?: number;
  /** And bent sideways (degrees): to the side of the hand, to let the shoulder down to a place low at the hip, or with a minus away from it, to give the elbow its room over one at the waist. */
  lean?: number;
  hips?: number;
  shoulder?: number;
  shrug?: number;
  /**
   * The body makes room for the hand before it gets there: the weight goes onto the foot of the other side (`weigh`;
   * 1 is all of it) and comes back past the middle as the thing comes out, and the knees give by `dip` leg lengths
   * while the hand is in.
   */
  weight?: number;
  dip?: number;
  /** The eyes go to it: pitch and yaw of the head. */
  look?: [number, number];
  /** The other hand holds what the thing is in, the flap of a bag or the edge of a coat: where, in the place's own axes. */
  steady?: V3;
  /** Where it holds nothing, the other arm swings against the turn of the trunk: its pose at the full lean. */
  other?: ArmPose;
}

/** `x` is seconds into the take; `care` 0..1 is how much the eyes help. */
function stash(o: Stash): (p: Pose, x: number, care: number) => void {
  const H = o.hand;
  const O = H === 'L' ? 'R' : 'L';
  const s = H === 'L' ? -1 : 1;
  const go = curve([[0, 0], [o.at * 0.3, 0.1], [o.at * 0.85, 0.95], [o.at, 1]]);
  // the weight is over before the hand is there, and swings back a little past the middle before it settles
  const sway = curve([[0, 0], [o.at * 0.8, 1], [o.has + 0.04, 1], [o.out + 0.22, -0.2], [o.held, 0]]);
  return (p, x, care) => {
    stand(p);
    const to = mixPose(p, heldItem, smoothstep(o.out - 0.12, o.held, x));
    const ready = H === 'L' ? to.reachL : to.reachR;
    // down into it, a moment on the thing, and out again
    const deep = smoothstep(o.at - 0.05, o.has - 0.05, x) * (1 - smoothstep(o.has + 0.06, o.out, x));
    const settle = smoothstep(o.out + (o.via ? (o.via.span?.[1] ?? 0.2) - 0.1 : -0.04), o.held, x);
    // the trunk goes with the hand and comes back as the thing comes out
    const lean = pulse(x, 0, o.at * 0.8, o.out - 0.12, o.out + 0.3);
    const twist = ((o.turn ?? 0) - (o.hips ?? 0)) * 0.5 * lean;
    p.q.Hips.premultiply(ry((o.hips ?? 0) * lean));
    const bend = rx((o.bow ?? 0) * 0.5 * lean).multiply(rz(s * (o.lean ?? 0) * 0.5 * lean));
    p.q.Spine.premultiply(ry(twist)).multiply(bend);
    p.q.Chest.premultiply(ry(twist)).multiply(bend);
    p.q[H === 'L' ? 'LeftShoulder' : 'RightShoulder'].premultiply(ry(s * (o.shoulder ?? 0) * lean)).multiply(rz(-s * (o.shrug ?? 0) * lean));
    p.aside = heldAside(x, o.at * 0.15, o.at * 0.8, o.out - 0.02);
    weigh(p, s * (o.weight ?? 0) * sway(x));
    p.hipsOffset.y -= (o.dip ?? 0) * lean;
    // the arm with nothing to do goes a little after the trunk, and is the last thing to come to rest
    if (o.other && !o.steady) p.arm(O, mixArm(REST, o.other, pulse(x, 0.06, o.at, o.out - 0.04, o.out + 0.42)));
    if (o.look) {
      // the eyes are on the mouth before the hand is half way there, and leave it once the hand has the thing; putting away, they stay until it is in
      const see = pulse(x, 0, o.at * 0.5, lerp(o.has - 0.1, o.has, care), lerp(o.out, o.out + 0.15, care)) * lerp(0.6, 1, care);
      p.q.Neck.multiply(ypr(o.look[0] * 0.4 * see, o.look[1] * 0.4 * see, 0));
      p.q.Head.multiply(ypr(o.look[0] * 0.6 * see, o.look[1] * 0.6 * see, 0));
    }
    p.reach(H, { at: [0, 0, 0], space: 'carry', out: 1 - deep, mix: go(x) * (ready ? 1 : 1 - settle), elbow: o.elbow });
    p.over[H] = [];
    if (o.via) p.reachOver(H, { at: o.via.at, space: 'body', elbow: o.via.elbow, hand: 0, mix: smoothstep(o.out + (o.via.span?.[0] ?? -0.08), o.out + (o.via.span?.[1] ?? 0.2), x) });
    if (ready) p.reachOver(H, { ...ready, hand: 0, mix: settle });
    // flat to go in, or hooked where the hand lies over the mouth (`Pose.hook`), and closed on the thing from then on
    const flat = pulse(x, 0.04, o.at * 0.7, o.has - 0.1, o.has);
    const grab = smoothstep(o.has - 0.08, o.has + 0.02, x);
    p.fingers(H, lerp(lerp(0.45, 0.1, flat), to.curl[H], grab), null, lerp(lerp(0.4, 0.15, flat), to.thumb[H] ?? ITEM_CURL, grab));
    p.hook[H] = flat * (1 - grab);
    if (o.steady) {
      const there = pulse(x, 0.02, o.at * 0.9, o.out - 0.1, o.out + 0.25);
      p.reach(O, { at: o.steady, space: 'carry', hand: 0, mix: there });
      p.over[O] = [];
      p.curl[O] = lerp(p.curl[O], 0.7, there);
    }
  };
}

const FRONT = { at: 0.42, has: 0.74, out: 1.04, held: 1.5 };
const SEAT = { at: 0.46, has: 0.8, out: 1.12, held: 1.62 };
const BREAST = { at: 0.4, has: 0.66, out: 0.9, held: 1.32 };
const COAT = { at: 0.44, has: 0.76, out: 1.06, held: 1.5 };
const PACK = { at: 0.5, has: 0.84, out: 1.16, held: 1.7 };

const front = stash({
  hand: 'R',
  ...FRONT,
  elbow: [1, 0, -0.35],
  turn: -6,
  bow: 8,
  lean: 5,
  shoulder: 10,
  shrug: 8,
  weight: 0.7,
  dip: 0.006,
  look: [34, -24],
  other: { raise: -66, swing: 6, elbow: 36, twist: -8 },
});

// behind the hip: the elbow goes back and out, the chest turns a little to let the hand round
const seat = stash({
  hand: 'R',
  ...SEAT,
  elbow: [0.8, 0.1, -1],
  via: { at: [0.3, -0.26, 0.02], elbow: [1, -0.3, -0.5] },
  turn: -12,
  hips: 4,
  bow: -3,
  shoulder: -14,
  shrug: 6,
  weight: 0.9,
  dip: 0.004,
  look: [14, -34],
  other: { raise: -65, swing: 14, elbow: 46, twist: -4 },
});

// across the chest: the elbow stays low, the hand turns palm down over the mouth and its fingers hook in
const breast = stash({
  hand: 'R',
  ...BREAST,
  elbow: [0.8, -1, 0.3],
  turn: 5,
  bow: 3,
  shoulder: 12,
  shrug: 2,
  weight: 0.25,
  look: [38, 16],
  other: { raise: -64, swing: -12, elbow: 38, twist: -8 },
});

// flat under the coat front, the other hand holding its edge away
const coat = stash({
  hand: 'R',
  ...COAT,
  elbow: [1, -0.1, 0.2],
  turn: 4,
  shoulder: 14,
  weight: 0.3,
  look: [30, 10],
  steady: [-0.09, 0.12, -0.1],
});

const pouch = stash({
  hand: 'R',
  ...FRONT,
  elbow: [1, 0, -0.4],
  turn: -5,
  bow: 8,
  lean: 3,
  shoulder: 8,
  shrug: 8,
  weight: 0.5,
  dip: 0.006,
  look: [36, -28],
  other: { raise: -66, swing: 4, elbow: 34, twist: -8 },
});

// a bag hangs at the hip, its mouth at the waist: the elbow goes back and out to bring the hand over it, and the trunk leans away to give the arm its room
const bag = stash({
  hand: 'R',
  ...SEAT,
  elbow: [0.8, -0.5, -0.6],
  turn: -14,
  hips: 4,
  bow: 3,
  lean: -7,
  shoulder: -10,
  shrug: 12,
  weight: 0.8,
  dip: 0.004,
  look: [46, -56],
  other: { raise: -64, swing: 12, elbow: 44, twist: -4 },
});

// the side pocket of a pack: the elbow out and up, the hand back past the ribs
const pack = stash({
  hand: 'R',
  ...PACK,
  elbow: [1, 0.5, -0.3],
  via: { at: [0.34, -0.08, 0.06], elbow: [1, -0.2, -0.3] },
  turn: -10,
  shoulder: -16,
  shrug: 12,
  weight: 0.6,
  look: [6, -38],
  other: { raise: -64, swing: 16, elbow: 50, twist: -4 },
});

type Times = { at: number; has: number; out: number; held: number };

/** [seconds, seconds into the take] keys of a put-away: back to the mouth, in, a moment to let go, and the hand home. */
const back = (d: Times, len: number): [number, number][] => [[0, d.held], [0.5, d.out], [0.5 + (d.out - d.has) * 1.3, d.has], [0.66 + (d.out - d.has) * 1.3, d.has - 0.12], [len, 0]];

const hand = (t: number, kind: MarkKind): ClipMark => ({ t: Math.round(t * 100) / 100, kind, bone: 'RightHand' });

/**
 * The take and the put of one kind of place, with what the hand has and when: the thing is in it from `take` and
 * out of it at `stow`. `care` is how much the eyes help with each, `len` how long each lasts.
 */
function pair(name: string, place: string, labels: [string, string], point: CarryId, run: (p: Pose, x: number, care: number) => void, d: Times, care: [number, number], len: [number, number]): Record<string, ClipDef> {
  const carry = { hand: 'R' as const, points: [point], holds: [ITEM] };
  const keys = back(d, len[1]);
  const stowed = keys[2][0];
  return {
    [`${name}Take`]: {
      label: labels[0],
      group: 'Act',
      duration: len[0],
      loop: false,
      carry,
      into: 'HoldItem',
      hands: { R: { thing: `what is in the ${place}`, grip: 'item', from: d.has } },
      marks: [hand(d.has - 0.04, 'reach'), hand(d.has, 'take')],
      fn: (p, t) => run(p, t, care[0]),
    },
    [`${name}Put`]: {
      label: labels[1],
      group: 'Act',
      duration: len[1],
      loop: false,
      carry,
      from: 'HoldItem',
      hands: { R: { thing: `what goes in the ${place}`, grip: 'item', from: 0, to: Math.round(stowed * 100) / 100 } },
      marks: [hand(stowed, 'stow'), hand(stowed + 0.1, 'release')],
      fn: away(run, keys, care[1]),
    },
  };
}

export const POCKETS: Record<string, ClipDef> = {
  HoldItem: {
    label: 'Thing in hand',
    group: 'Act',
    duration: 4,
    loop: true,
    body: 0, // (every take ends in the start of it)
    hands: { R: { thing: 'what was taken out, or is to be put away: phone, flask, purse, tool', grip: 'item' } },
    fn: (() => {
      const weight = shifts(4, [0.7, 0.25], [2.5, 0]);
      return (p: Pose, _t: number, u: number) => {
      const a = -0.8 * (1 + breath(u, 1));
      heldItem(p, 1 - 0.25 * Math.max(0, Math.sin(u * TAU * 2)) * (u > 0.5 ? 1 : 0));
      p.q.Spine.multiply(rx(0.8 * a));
      p.q.Chest.multiply(rx(0.8 * a));
      shiftWith(p, weight(u), 0.006);
      };
    })(),
  },
  ...pair('Pocket', 'trouser pocket', ['Take from pocket', 'Put in pocket'], 'pocketR', front, FRONT, [0.3, 1], [1.6, 1.8]),
  ...pair('BackPocket', 'back pocket', ['Take from back pocket', 'Put in back pocket'], 'seatR', seat, SEAT, [0.2, 0.5], [1.75, 1.95]),
  ...pair('BreastPocket', 'breast pocket', ['Take from breast pocket', 'Put in breast pocket'], 'breastL', breast, BREAST, [0.6, 1], [1.45, 1.7]),
  ...pair('CoatPocket', 'pocket inside the coat', ['Take from inside coat', 'Put inside coat'], 'insideL', coat, COAT, [0.5, 1], [1.6, 1.9]),
  ...pair('Pouch', 'belt pouch', ['Take from belt pouch', 'Put in belt pouch'], 'pouchR', pouch, FRONT, [0.6, 1], [1.6, 1.8]),
  ...pair('Bag', 'bag at the side', ['Take from bag', 'Put in bag'], 'sideR', bag, SEAT, [0.7, 1], [1.75, 1.95]),
  ...pair('Pack', 'side pocket of the pack', ['Take from pack pocket', 'Put in pack pocket'], 'packR', pack, PACK, [0.1, 0.3], [1.85, 2.05]),
};
