import { Quaternion, Vector3 } from 'three';
import type { BoneName } from '../core/bones';
import { CLIP_INFO, ClipName } from './clips';
import { GRAVITY, massCentre } from './weight';
import { hyp } from '../core/math';

/** What `clipMotion` needs of a character: a `Flexoid` is one. */
export interface Mover {
  play(name: ClipName, o?: { fade?: number }): { time: number };
  readonly mixer: { update(dt: number): unknown };
  readonly object: { updateMatrixWorld(force?: boolean): void };
  readonly bones: Record<BoneName, { getWorldPosition(v: Vector3): Vector3; quaternion: Quaternion }>;
  readonly rig: { K: number };
}

export interface MotionFrame {
  t: number;
  /** The centre of the weight, its speed and what speeds it up or slows it, in metres as for a figure of 1.75 m. */
  com: Vector3;
  v: Vector3;
  a: Vector3;
  /** Which foot is on the ground, left and right. */
  down: [boolean, boolean];
  /** How far the weight is outside what the feet stand on, seen from above (metres; 0 inside), where the body stands on its feet and is nearly still. */
  off: number;
}

export interface ClipMotion {
  frames: MotionFrame[];
  /** The body is on its feet in this clip, so `off` means something: not sat, lain, hung, swum or leant on a thing. */
  stands: boolean;
  worst: {
    /** The fastest the weight is let fall, and the hardest it is pushed up and sideways (m/s²). */
    fall: number;
    push: number;
    side: number;
    /** The longest both feet are off the ground (s), and how the weight falls meanwhile (m/s², `GRAVITY` for a thing thrown). */
    air: number;
    airFall: number;
    /** The furthest the weight is outside the feet while the body stands still (m), and when. */
    off: number;
    offAt: number;
    /** The fastest a joint turns (degrees a second), which and when. */
    turn: number;
    turnBone: BoneName;
    turnAt: number;
  };
}

/**
 * What a body can do, with a comic's licence: how fast its weight may fall and be pushed up or sideways (in `GRAVITY`s;
 * sideways more for a clip that takes a blow, which something else pushes), how it falls while no foot is down, how far
 * the weight may be outside the feet where it stands still (metres), and how fast a joint may turn (degrees a second).
 */
export const LIMITS = { fall: 1.3, push: 4, side: 2, struck: 4, air: [0.6, 1.4], off: 0.06, turn: 2400 };

const FPS = 30;
/** Frames either side over which speeding up is measured: a fifteenth of a second, so one frame's wobble of a thinned key does not count. */
const SPAN = 2;
const SOLE = 0.03;
const SLOW = 0.3;

/** Clips whose body is held by something besides its own feet on flat ground: the weight need not be over the feet. */
export const HELD_UP: Partial<Record<ClipName, string>> = {
  Sleep: 'lies', Lie: 'lies', AimProne: 'lies', FireProne: 'lies', Crawl: 'on hands and knees', Swim: 'in water', Tread: 'in water', Hang: 'hangs by the hands', Climb: 'on a ladder', Mantle: 'on a ledge', ClimbUp: 'hands on what is climbed', Vault: 'a hand on the thing vaulted',
  DownFall: 'ends on the ground', DownAim: 'sits on the ground', DownFire: 'sits on the ground', DownDrag: 'sits on the ground', DownRise: 'starts on the ground', ReviveTake: 'pulled up off the ground', ReviveGive: 'a knee down',
  Fly: 'flies', Float: 'without weight', PushOff: 'without weight', MagWalk: 'held by its boots', JetHover: 'hangs in a harness', JetDash: 'hangs in a harness', Stasis: 'held in a field', Levitate: 'in the air', Lean: 'against a wall', Push: 'leans on what it pushes', Pull: 'hangs back on what it pulls', Meditate: 'sits', Roll: 'over the ground', DodgeRoll: 'over the ground', Slide: 'on the ground',
  Die: 'ends lying', Knockdown: 'ends lying', KnockdownFront: 'ends lying', KnockdownSide: 'ends lying', Slain: 'ends lying', Fallen: 'lies', FallenFront: 'lies', FallenSide: 'lies', Dragged: 'held up by the collar', SitLap: 'sits on a lap', OnArm: 'sits on an arm', InArms: 'lies in arms', BorneByTwo: 'held up by two', GetUpSide: 'starts lying', HelpUpGive: 'both knees down', SkinReady: 'ends on both knees', Skin: 'both knees down', SkinEnd: 'starts on both knees', MendReady: 'ends on both knees', TendHold: 'both knees down', StitchHold: 'both knees down', GatherReady: 'ends on a knee', GatherEnd: 'starts on a knee', KneelArmedReady: 'ends on a knee', KneelArmedHold: 'a knee down', KneelArmedEnd: 'starts on a knee', Fainted: 'lies', FaintWalk: 'ends lying', RiseWeak: 'starts lying', LieStill: 'lies', MendHold: 'both knees down', MendEnd: 'starts on both knees', Yield: 'ends on both knees', YieldHold: 'both knees down', YieldHard: 'both knees down', YieldAfraid: 'both knees down', YieldBound: 'both knees down', YieldKept: 'both knees down', YieldRise: 'starts on both knees', StarvedEatDown: 'ends on both knees', StarvedEat: 'both knees down', StarvedEatUp: 'starts on both knees', StarvedReturn: 'both knees down', StarvedDazed: 'both knees down', KneesUp: 'starts on both knees', HandUpTake: 'pulled up off the ground', HelpUpTake: 'pulled up off the ground', HelpUpTakeFront: 'pulled up off the ground', HelpUpTakeSide: 'pulled up off the ground', GetUp: 'starts lying', GetUpFront: 'starts lying', DropProne: 'ends lying', RiseProne: 'starts lying', Kneel: 'a knee down', KneelBoth: 'both knees down', Hide: 'a knee down', SitKnees: 'sits', SitFloorCross: 'sits', SetBeacon: 'a knee down', CarriedBody: 'over a shoulder', ClimbRope: 'on a rope', Rappel: 'on a rope', ZipLine: 'hangs by the hands', Parachute: 'hangs in a harness', Dive: 'into water', Mount: 'on a mount', Dismount: 'on a mount', Faint: 'ends lying', Wake: 'starts lying', SearchBody: 'both knees down', Kowtow: 'both knees down', ScrubFloor: 'both knees down', Drag: 'hangs back on what it drags', Fall: 'falls', SitDown: 'onto a seat', StandUp: 'off a seat',
};

/** A convex outline round points on the floor (x, z), anticlockwise. */
function hull(points: [number, number][]): [number, number][] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: [number, number][]) => {
    const h: [number, number][] = [];
    for (const q of list) {
      while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop();
      h.push(q);
    }
    h.pop();
    return h;
  };
  return [...half(p), ...half(p.reverse())];
}

/** How far a point is outside a convex outline (0 inside). */
function outside(x: number, z: number, h: [number, number][]): number {
  let far = -Infinity, near = Infinity;
  for (let i = 0; i < h.length; i++) {
    const a = h[i], b = h[(i + 1) % h.length];
    const ex = b[0] - a[0], ez = b[1] - a[1], len = hyp(ex, ez) || 1;
    // anticlockwise: outside is to the right of each edge
    far = Math.max(far, ((x - a[0]) * ez - (z - a[1]) * ex) / len);
    const k = Math.min(Math.max(((x - a[0]) * ex + (z - a[1]) * ez) / (len * len), 0), 1);
    near = Math.min(near, hyp(x - a[0] - k * ex, z - a[1] - k * ez));
  }
  return far <= 0 ? 0 : near;
}

/**
 * Plays a clip on a character and measures what it asks of a body with weight: see `ClipMotion`. Lengths are divided
 * by the character's scale, so the figures are those of the reference body whoever is measured.
 */
export function clipMotion(f: Mover, name: ClipName): ClipMotion {
  const info = CLIP_INFO[name];
  const action = f.play(name, { fade: 0 });
  const n = Math.round(info.duration * FPS);
  const K = f.rig.K;
  const at = new Vector3();
  const names = Object.keys(f.bones) as BoneName[];
  // (the shoulder's own bones are no joints: they are set from the upper arm, and where the arm points can turn faster than the arm does)
  const turning = names.filter((b) => !/Thumb|Index|Middle|Ring|Little|Gear|Cape|Root|Grip|Tail|Skirt|Coat|Deltoid|ArmTwist/.test(b));
  const sample = (i: number) => {
    action.time = info.loop ? (((i % n) + n) % n) / FPS : Math.min(Math.max(i, 0) / FPS, info.duration - 1e-4);
    f.mixer.update(0);
    f.object.updateMatrixWorld(true);
    const com = massCentre((b) => f.bones[b].getWorldPosition(at)).multiplyScalar(1 / K);
    const feet = (['Left', 'Right'] as const).map((s) => {
      const ankle = f.bones[`${s}Foot`].getWorldPosition(new Vector3()).multiplyScalar(1 / K);
      const toes = f.bones[`${s}Toes`].getWorldPosition(new Vector3()).multiplyScalar(1 / K);
      return { ankle, toes, sole: Math.min(ankle.y - 0.085, toes.y - 0.03) };
    });
    const low = Math.min(...(['LeftHand', 'RightHand', 'LeftLowerLeg', 'RightLowerLeg', 'Hips'] as const).map((b) => f.bones[b].getWorldPosition(at).y / K));
    return { com, feet, low, q: turning.map((b) => f.bones[b].quaternion.clone()) };
  };
  const raw = Array.from({ length: n + 1 + 2 * SPAN }, (_, i) => sample(i - SPAN));
  const floor = Math.min(0, ...raw.flatMap((r) => r.feet.map((ft) => ft.sole)));
  // a gait is a fall caught at every step: its weight is not over its feet
  const stands = !info.seat && !HELD_UP[name] && (!info.speed || info.travels !== undefined);
  const h = SPAN / FPS;
  const worst: ClipMotion['worst'] = { fall: 0, push: 0, side: 0, air: 0, airFall: 0, off: 0, offAt: 0, turn: 0, turnBone: 'Hips', turnAt: 0 };
  const frames: MotionFrame[] = [];
  for (let i = 0; i <= n; i++) {
    const r = raw[i + SPAN], a = raw[i], b = raw[i + 2 * SPAN];
    const edge = !info.loop && (i < SPAN || i > n - SPAN);
    const v = b.com.clone().sub(a.com).multiplyScalar(1 / (2 * h));
    const acc = edge ? new Vector3() : b.com.clone().add(a.com).addScaledVector(r.com, -2).multiplyScalar(1 / (h * h));
    const down = r.feet.map((ft) => ft.sole - floor < SOLE) as [boolean, boolean];
    let off = 0;
    // on its feet, nothing else near the ground, and nearly still: the weight is over what the feet cover
    if (stands && (!info.speed || i / FPS > info.travels!) && (down[0] || down[1]) && r.low > 0.2 && v.length() < SLOW) {
      const points: [number, number][] = [];
      r.feet.forEach((ft, s) => {
        if (!down[s]) return;
        const dx = ft.toes.x - ft.ankle.x, dz = ft.toes.z - ft.ankle.z, len = hyp(dx, dz) || 1;
        const ux = dx / len, uz = dz / len;
        // heel to toe tips, the width of a sole
        for (const [along, wide] of [[-0.07, 0.04], [-0.07, -0.04], [len + 0.08, 0.05], [len + 0.08, -0.05]]) points.push([ft.ankle.x + ux * along + uz * wide, ft.ankle.z + uz * along - ux * wide]);
      });
      off = outside(r.com.x, r.com.z, hull(points));
    }
    frames.push({ t: i / FPS, com: r.com, v, a: acc, down, off });
    if (-acc.y > worst.fall) worst.fall = -acc.y;
    if (acc.y > worst.push) worst.push = acc.y;
    worst.side = Math.max(worst.side, hyp(acc.x, acc.z));
    if (off > worst.off) (worst.off = off), (worst.offAt = i / FPS);
    if (i > 0) {
      const was = raw[i + SPAN - 1];
      turning.forEach((bone, k) => {
        const turn = (2 * Math.acos(Math.min(1, Math.abs(r.q[k].dot(was.q[k])))) * FPS * 180) / Math.PI;
        if (turn > worst.turn) (worst.turn = turn), (worst.turnBone = bone), (worst.turnAt = i / FPS);
      });
    }
  }
  // the longest spell with no foot down, and how the weight falls through the middle of it
  for (let i = 0, from = -1; i <= n + 1; i++) {
    const up = i <= n && !frames[i].down[0] && !frames[i].down[1];
    if (up && from < 0) from = i;
    if (!up && from >= 0) {
      const len = (i - from) / FPS;
      if (len > worst.air) {
        worst.air = len;
        const mid = frames.slice(from + 1, Math.max(from + 2, i - 1));
        worst.airFall = -mid.reduce((s, fr) => s + fr.a.y, 0) / mid.length;
      }
      from = -1;
    }
  }
  return { frames, stands, worst };
}

/** Where a clip asks more of a body than `LIMITS` allows, in words; nothing for a clip that moves as a body can. */
export function weightFaults(f: Mover, name: ClipName): string[] {
  const { worst: w, stands } = clipMotion(f, name);
  const g = (v: number) => `${(v / GRAVITY).toFixed(2)} g`;
  const out: string[] = [];
  const water = name === 'Swim' || name === 'Tread' || name === 'Fly' || !!CLIP_INFO[name].seat;
  if (w.fall > LIMITS.fall * GRAVITY) out.push(`its weight drops at ${g(w.fall)}: nothing falls faster than 1 g`);
  if (!HELD_UP[name] && w.push > LIMITS.push * GRAVITY) out.push(`its weight is pushed up at ${g(w.push)}: legs manage about ${LIMITS.push} g`);
  const side = CLIP_INFO[name].marks?.some((m) => m.kind === 'struck') ? LIMITS.struck : LIMITS.side;
  if (w.side > side * GRAVITY) out.push(`its weight is thrown sideways at ${g(w.side)}: more than ${side} g`);
  if (!water && !HELD_UP[name] && w.air >= 0.1 && w.airFall > LIMITS.air[1] * GRAVITY) out.push(`in the air for ${w.air.toFixed(2)} s it falls at ${g(w.airFall)}`);
  if (!water && !HELD_UP[name] && w.air >= 0.25 && w.airFall < LIMITS.air[0] * GRAVITY) out.push(`in the air for ${w.air.toFixed(2)} s it falls at only ${g(w.airFall)}: it hangs there`);
  if (stands && w.off > LIMITS.off) out.push(`standing still at ${w.offAt.toFixed(2)} s its weight is ${(w.off * 100).toFixed(0)} cm outside its feet`);
  if (w.turn > LIMITS.turn) out.push(`${w.turnBone} turns at ${w.turn.toFixed(0)} degrees a second at ${w.turnAt.toFixed(2)} s`);
  return out;
}
