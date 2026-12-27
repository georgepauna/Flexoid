import { clamp, lerp, smoothstep, TAU } from '../core/math';
import type { ClipMark } from './clips';
import { unit } from './chores';
import { COMBAT } from './combat';
import type { BlowInfo, ClipDef } from './gait';
import { mixPose } from './handle';
import { breath } from './living';
import { curve, type Pose, rx, ry, rz } from './pose';
import { mix3, mixArm, pulse, REST, stand, stepped, STORY } from './story';

/**
 * Big blows, shots and spells in three parts, for a game that warns of them: `…Ready` winds up, `…Hold` stays wound up, alive, for
 * as long as the rules say, `…Strike` (a spell's `…Release`) lets go and recovers. All three meet in one pose, the one that is held,
 * and that pose is what somebody reads from across a field: no two of them are alike. What the blow does is in `ClipInfo.blow`.
 */
type V3 = [number, number, number];
type Fn = (p: Pose, t: number) => void;
const SIDES = ['L', 'R'] as const;
const HELD = 2;

/** What goes on in a body that holds a blow back: a breath through the mouth, the weight let onto one leg and the other, a shake that comes and goes. Nothing of it at the ends of the loop. */
const leans = curve([[0, 0], [0.5, 1], [1.05, -0.7], [1.5, -0.5], [HELD, 0]]);
export function tense(p: Pose, t: number, much = 1): void {
  const u = t / HELD, b = 0.5 + 0.5 * breath(u, 1), s = leans(t), shake = Math.sin(TAU * 6 * t) * pulse(t, 0.3, 0.8, 1.2, 1.8);
  p.hipsOffset.x += 0.012 * much * s;
  p.hipsOffset.y -= 0.012 * much * b;
  p.q.Hips.premultiply(rz(0.8 * much * s));
  p.q.Spine.multiply(rx(-1.6 * much * b)).multiply(ry(1.4 * much * s));
  p.q.Chest.multiply(rx(-1.6 * much * b)).multiply(rz(-0.9 * much * s + 0.35 * shake)).multiply(ry(0.3 * shake));
  p.q.Head.multiply(rx(2.4 * much * b)).multiply(ry(-1.2 * much * s));
}

interface Cut {
  label: string;
  /** The whole blow. */
  of: ClipDef;
  /** The pose that is held. Its feet are where the whole has them at `from`. */
  wound: (p: Pose) => void;
  /** Seconds of the winding up, and where in the whole that is meanwhile. */
  ready: number;
  at: (t: number) => number;
  /** Where in the whole the strike goes on, for how long, and how long the held pose takes to go over into it. */
  from: number;
  blend: number;
  blow: BlowInfo;
}
/** From one pose to the one that is held, `k`, and the thing in the fists with it: turned the short way from where the one has it to where the other does. (`mixPose` alone lets it hang between the two.) */
function goesOver(p: Pose, to: (p: Pose) => void, k: number): void {
  const had = { ...p.grips }, o = mixPose(p, to, k);
  for (const side of SIDES) {
    const a = had[side], b = o.grips[side];
    if (!a || !b) continue;
    const from = (1 - k) * (a.mix ?? 1), on = from + k * (b.mix ?? 1), w = on > 0 ? 1 - from / on : 1;
    const way = <T,>(x: T, y: T): T => (Array.isArray(x) && Array.isArray(y) ? (unit(mix3(x as unknown as V3, y as unknown as V3, w)) as unknown as T) : y);
    p.grip(side, { ...b, up: way(a.up, b.up), fwd: way(a.fwd, b.fwd), mix: on });
  }
}
export function inThree(name: string, c: Cut): Record<string, ClipDef> {
  const { group } = c.of, whole = c.of.fn as Fn;
  return {
    [`${name}Ready`]: { label: `${c.label}: wound up`, group, duration: c.ready, loop: false, holds: true, body: 0, fn: (p, t) => {
      whole(p, c.at(t));
      // (there a little before the end: an elbow that has to swing round comes after)
      goesOver(p, c.wound, smoothstep(0.15 * c.ready, 0.85 * c.ready, t));
    } },
    [`${name}Hold`]: { label: `${c.label}: held back`, group, duration: HELD, loop: true, body: 0, fn: (p, t) => {
      c.wound(p);
      tense(p, t);
    } },
    [`${name}Strike`]: { label: `${c.label}: let go`, group, duration: c.of.duration - c.from, loop: false, body: 0, blow: c.blow, fn: (p, t) => {
      whole(p, c.from + t);
      if (t < c.blend) goesOver(p, c.wound, 1 - smoothstep(0, c.blend, t));
    } },
  };
}
const whole = (name: string): ClipDef => COMBAT[name] ?? STORY[name];
const show = (name: string, t: number) => (p: Pose): void => (whole(name).fn as Fn)(p, t);
/** From 0 to `to` in `over` seconds, slowing down at the end. */
const until = (to: number, over: number) => (t: number): number => to * (1 - (1 - clamp(t / over, 0, 1)) ** 1.6);

const BLOWS: Record<string, ClipDef> = {
  // the maul behind the head in both fists, the elbows high, the legs loaded
  ...inThree('Smash', {
    label: 'Smash', of: whole('Smash'), ready: 0.5, at: until(0.3, 0.5), from: 0.3, blend: 0.24, blow: { free: 1.22, reach: 1.3, arc: 20, by: 'weight' },
    wound: (p) => {
      show('Smash', 0.46)(p);
      p.hips(0, -0.1, 0.01, -10, 0, 0);
      p.spine(-20, 0, 0);
      p.head(16, 0, 0);
      p.foot('L', { x: 0.1, z: 0.08, yaw: 14 }).foot('R', { x: -0.1, z: -0.06, yaw: 22 });
    },
  }),
  // turned away with the blade out behind the right shoulder, sunk over the right leg
  ...inThree('GreatSlash', {
    label: 'Great slash', of: whole('GreatSlash'), ready: 0.5, at: until(0.46, 0.5), from: 0.46, blend: 0.27, blow: { free: 1.04, reach: 1.75, arc: 120, by: 'edge' },
    wound: (p) => {
      show('GreatSlash', 0.52)(p);
      // (the blade laid out level behind, as far as the arms have it: a bar across the back)
      p.hipsOffset.y -= 0.09;
      p.q.Hips.multiply(ry(-10)), p.q.Spine.multiply(ry(-12)).multiply(rx(10)), p.q.Chest.multiply(ry(-8)), p.q.Head.multiply(ry(26)).multiply(rx(-6));
      p.grip('R', { up: [-0.92, 0.12, -0.38], fwd: [0.1, 1, 0] });
    },
  }),
  // low and side-on, the fist drawn back by the ear with the point at the target, the other hand out before it
  ...inThree('Lunge', {
    label: 'Lunge', of: whole('Lunge'), ready: 0.5, at: until(0.05, 0.5), from: 0.18, blend: 0.22, blow: { free: 1.1, reach: 1.8, arc: 10, by: 'point' },
    wound: (p) => {
      stand(p);
      p.hips(0, -0.15, -0.05, 6, -34, 0);
      p.spine(8, -22, 0);
      p.head(-4, 50, 0);
      p.arm('R', { ...REST, shrug: 10 }).arm('L', { ...REST, shrug: 4 });
      p.reach('R', { at: [0.34, 0.24, -0.06], space: 'body', elbow: [1, 0.7, -0.8], roll: -20 });
      p.grip('R', { up: [0.04, 0.02, 1], fwd: [0, -1, 0] });
      p.reach('L', { at: [0.12, 0.2, 0.56], space: 'body', elbow: [0.8, -1, 0], roll: -60 });
      p.fingers('R', 1).fingers('L', 0.1);
      p.foot('R', { x: -0.06, z: -0.02, yaw: 4 }).foot('L', { x: 0.07, z: 0.02, yaw: 18 });
    },
  }),
  // the shaft drawn back along its own line, the body wound up behind it
  ...inThree('SpearThrust', {
    label: 'Thrust a spear', of: whole('SpearThrust'), ready: 0.4, at: until(0.14, 0.4), from: 0.14, blend: 0.16, blow: { free: 0.88, reach: 1.8, arc: 10, by: 'point' },
    wound: (p) => {
      show('SpearThrust', 0.24)(p);
      p.hipsOffset.z -= 0.01, p.hipsOffset.y -= 0.06;
      p.q.Spine.multiply(ry(-6)).multiply(rx(6)), p.q.Chest.multiply(ry(-6)), p.q.Head.multiply(ry(10)).multiply(rx(-5));
    },
  }),
  // small behind the board, all of the body drawn up under it
  ...inThree('ShieldBash', {
    label: 'Bash with a shield', of: whole('ShieldBash'), ready: 0.35, at: until(0.11, 0.35), from: 0.11, blend: 0.29, blow: { free: 0.78, reach: 1.1, arc: 40, by: 'weight' },
    wound: (p) => {
      show('ShieldBash', 0.21)(p);
      p.hipsOffset.y -= 0.1, p.hipsOffset.z -= 0.01;
      p.q.Spine.multiply(rx(9)).multiply(ry(8)), p.q.Chest.multiply(rx(5)), p.q.Head.multiply(rx(-12));
    },
  }),
  // down over the back foot with the arms thrown wide, about to run somebody over
  ...inThree('Tackle', {
    label: 'Tackle', of: whole('Tackle'), ready: 0.4, at: until(0.17, 0.4), from: 0.17, blend: 0.26, blow: { free: 1.35, reach: 0.9, arc: 40, by: 'body' },
    wound: (p) => {
      show('Tackle', 0.22)(p);
      p.hipsOffset.y -= 0.1;
      p.q.Spine.multiply(rx(8)), p.q.Head.multiply(rx(-12));
      for (const side of SIDES) p.reach(side, { at: [side === 'L' ? 0.56 : 0.53, -0.1, 0.2], space: 'body', elbow: [0.6, 0.2, -1], roll: -30 });
      p.fingers('both', 0.15);
    },
  }),
  // the arm cocked behind the ear, the other one pointing where it goes
  ...inThree('Throw', {
    label: 'Throw', of: whole('Throw'), ready: 0.4, at: until(0.26, 0.4), from: 0.26, blend: 0.16, blow: { free: 0.94, reach: 0, arc: 0, by: 'thrown' },
    wound: (p) => {
      show('Throw', 0.37)(p);
      p.hipsOffset.y -= 0.03, p.hipsOffset.z += 0.02;
    },
  }),
  // side-on with the bow at full draw. (The string comes back quicker than when there is time.)
  ...inThree('Shoot', {
    label: 'Shoot', of: whole('Shoot'), ready: 1.1, at: (t) => (t < 0.5 ? t : 0.5 + 1.1 * smoothstep(0.42, 1.1, t)), from: 1.58, blend: 0.05, blow: { free: 0.74, reach: 0, arc: 0, by: 'thrown' },
    wound: show('Shoot', 1.6),
  }),
};

// ---- spells --------------------------------------------------------------------------------------------------------------------

/** The left foot out ahead for a spell and home again: how far it is, and how high. */
export const stance = (p: Pose, k: number, y: number, far = 0.2): void => {
  p.foot('L', { x: 0.07, z: 0.02 + far * k, y, yaw: 14 }).foot('R', { x: -0.08, z: -0.04, yaw: 30 });
};
/** Both hands up to the sky, `g`; brought down before the breast with the palms to the target, `th`. */
function high(p: Pose, g: number, th: number): void {
  const up = clamp(g, 0, 1), out = clamp(th, 0, 1);
  stand(p);
  p.hips(0, -0.03 - 0.03 * up - 0.07 * out, 0.02 * up + 0.07 * th, -5 * up + 9 * th, 0, 0);
  p.spine(-13 * g + 13 * th, 0, 0);
  p.head(-10 * g - 8 * th, 0, 0);
  for (const side of SIDES) {
    // (the left a little behind and not as high: two arms are never one)
    const L = side === 'L';
    p.arm(side, { ...REST, wrist: [-50 * out, 0, 0], shrug: 10 * up });
    p.reach(side, { at: [L ? 0.46 : 0.43, L ? 0.52 : 0.56, 0.02], space: 'body', elbow: [1, -0.6, -0.3], roll: -60, mix: up });
    p.reachOver(side, { at: [L ? 0.17 : 0.14, L ? 0.13 : 0.17, 0.52], space: 'body', elbow: [1, -0.6, 0], roll: -84, mix: out });
  }
  p.fingers('both', lerp(lerp(0.45, 0.12, up), 0, out));
}
/** How high the fist has a planted staff: its foot is so far under it. */
const STAFF = 0.935;
/** The staff in the ground at the right with the other hand raised to it, `g`; its head tipped at the target, `th`; `lift` metres off the ground. */
function staffed(p: Pose, g: number, th: number, lift: number): void {
  const up = clamp(g, 0, 1), out = clamp(th, 0, 1), on = Math.max(up, out);
  stand(p);
  p.hips(0, -0.03 - 0.03 * up - 0.06 * out, 0.02 * up + 0.07 * th, -3 * up + 8 * th, -10 * up + 14 * out, 0);
  p.spine(-7 * g + 11 * th, -10 * up + 16 * out, 0);
  p.head(-3 * up - 5 * th, 18 * up - 26 * out, 0);
  p.arm('R', { ...REST, shrug: 5 * up }).arm('L', { ...REST, wrist: [-35 * up, 0, 0], shrug: 6 * up });
  p.reach('R', { at: [lerp(0.36, 0.24, out), (STAFF + lift + 0.24 * out) / p.size, lerp(0.3, 0.56, out)], space: 'world', point: 'grip', elbow: [0.8, -1, -0.4], mix: on });
  p.grip('R', { up: [0, lerp(1, 0.72, out), 0.69 * out], fwd: [0, -0.69 * out, lerp(1, 0.72, out)], mix: on });
  p.reach('L', { at: [0.36, 0.34, 0.24], space: 'body', elbow: [1, -0.8, 0], roll: -70, mix: up * (1 - out) });
  p.fingers('R', lerp(0.45, 1, on)).fingers('L', lerp(0.45, 0.05, up));
}

const SPELLS: Record<string, ClipDef> = (() => {
  const cast = inThree('Cast', { label: 'Cast', of: whole('Cast'), ready: 0.45, at: until(0.58, 0.45), from: 0.57, blend: 0.17, blow: { free: 1.14, reach: 0, arc: 0, by: 'thrown' }, wound: (p) => {
    show('Cast', 0.58)(p);
    // (coiled over it, both elbows out: a knot, where the others are lines)
    p.hipsOffset.y -= 0.07;
    p.q.Spine.multiply(ry(-10)).multiply(rx(8)), p.q.Chest.multiply(ry(-6)).multiply(rx(6)), p.q.Head.multiply(ry(16)).multiply(rx(-10));
    p.reach('R', { at: [0.17, -0.06, 0.2], space: 'body', elbow: [1, 0.25, -0.7], roll: -10 });
    p.reach('L', { at: [-0.05, -0.2, 0.26], space: 'body', elbow: [1, 0.1, 0.2], roll: 30 });
  } });
  const { CastStrike, ...rest } = cast;
  // out of the held pose and into the thrust, over at once; held; and back
  const g = curve([[0, 1], [0.05, 1.03], [0.24, 0], [1.2, 0]]), th = curve([[0, 0], [0.04, -0.03], [0.26, 1.05], [0.38, 1], [0.66, 0.96], [1.2, 0]]);
  const rises = curve([[0, 0], [0.46, 1.04], [0.55, 1]]), lifts = curve([[0, 0], [0.24, 0.09], [0.34, 0.09], [0.44, 0], [0.55, 0]]);
  const home = (p: Pose, t: number): void => { const [k, y] = stepped(t, 0.74, 0.98, 0.04); stance(p, 1 - k, y); p.hipsOffset.x -= 0.16 * pulse(t, 0.48, 0.72, 0.88, 1.1), p.hipsOffset.z -= 0.09 * pulse(t, 0.46, 0.72, 0.84, 1.05); };
  // (the weight over the right foot before the left one leaves the ground)
  const over = (p: Pose, t: number): void => void (p.hipsOffset.x -= 0.12 * pulse(t, 0, 0.12, 0.26, 0.44));
  const away = (p: Pose, t: number): void => { const [k, y] = stepped(t, 0.12, 0.34, 0.05); stance(p, k, y); };
  const spell = (label: string, duration: number, more: Partial<ClipDef>, fn: ClipDef['fn']): ClipDef => ({ label, group: 'Ranged', duration, loop: false, body: 0, ...more, fn });
  const thrown: BlowInfo = { free: 0.98, reach: 0, arc: 0, by: 'thrown' };
  return {
    ...rest,
    CastRelease: CastStrike,
    CastHighReady: spell('Cast from on high: gathered', 0.55, { holds: true }, (p, t) => (high(p, rises(t), 0), over(p, t), away(p, t))),
    CastHighHold: spell('Cast from on high: held', HELD, { loop: true }, (p, t) => (high(p, 1, 0), stance(p, 1, 0), tense(p, t))),
    CastHighRelease: spell('Cast from on high: let go', 1.2, { blow: thrown }, (p, t) => (high(p, g(t), th(t)), home(p, t))),
    CastStaffReady: spell('Cast with a staff: planted', 0.55, { holds: true, sized: true }, (p, t) => (staffed(p, rises(t), 0, lifts(t)), over(p, t), away(p, t))),
    CastStaffHold: spell('Cast with a staff: held', HELD, { loop: true, sized: true }, (p, t) => (staffed(p, 1, 0, 0), stance(p, 1, 0), tense(p, t, 0.7))),
    CastStaffRelease: spell('Cast with a staff: let go', 1.2, { sized: true, blow: thrown }, (p, t) => (staffed(p, g(t), th(t), 0), home(p, t))),
    // what was gathered goes off in the hands: thrown back over two steps, and a look at what is left of them
    CastBroken: spell('A spell that is stopped', 1.7, {}, (p, t) => {
      (STORY.Stagger.fn as Fn)(p, Math.min(t, 1.4));
      const look = pulse(t, 0.62, 0.95, 1.3, 1.66), shake = Math.sin(TAU * 7 * t) * look;
      if (t < 0.24) mixPose(p, (q) => (cast.CastHold.fn as Fn)(q, 0), 1 - smoothstep(0, 0.24, t));
      p.q.Neck.multiply(rx(10 * look)), p.q.Head.multiply(rx(13 * look));
      for (const side of SIDES) p.reachOver(side, { at: [side === 'L' ? 0.15 : 0.12, (side === 'L' ? -0.1 : -0.07) + 0.006 * shake, 0.31], space: 'body', elbow: [0.6, -1, -0.2], roll: 80, mix: look });
      p.fingers('both', lerp(0.12, 0.35 + 0.1 * shake, smoothstep(0.5, 0.95, t)) + 0.1 * smoothstep(1.3, 1.7, t));
    }),
  };
})();

export const PARTS: Record<string, ClipDef> = { ...BLOWS, ...SPELLS };
/** Where the whole blows are cut: what they do, and have in hand, is their parts' so many seconds later. */
export const CUT_AT = { Smash: 0.3, GreatSlash: 0.46, Lunge: 0.18, SpearThrust: 0.14, ShieldBash: 0.11, Tackle: 0.17, Throw: 0.26, Shoot: 1.58, Cast: 0.57 };

const m = (kind: ClipMark['kind'], bone: ClipMark['bone']) => (t: number): ClipMark => ({ t, kind, bone });
const L = m('step', 'LeftFoot'), R = m('step', 'RightFoot'), hit = m('strike', 'RightHand'), off = m('launch', 'RightHand');
export const PARTS_MARKS: Record<string, ClipMark[]> = {
  SmashStrike: [L(0.4), R(0.4), hit(0.62)],
  GreatSlashStrike: [L(0.22), hit(0.27), L(1.04)],
  LungeStrike: [hit(0.26), R(0.32), R(1.08)],
  SpearThrustStrike: [L(0.3), hit(0.33), L(0.86)],
  ShieldBashStrike: [m('strike', 'LeftHand')(0.27), L(0.27), L(0.75)],
  TackleStrike: [m('strike', 'RightShoulder')(0.29), L(0.33), L(1.33)],
  ThrowStrike: [L(0.31), off(0.32), L(0.94)],
  ShootReady: [L(0.3), R(0.3), m('reach', 'RightHand')(0.5)],
  ShootStrike: [off(0.07), L(0.7), R(0.7)],
  CastRelease: [off(0.23), L(0.25), L(1.13)],
  CastHighReady: [L(0.34)], CastHighRelease: [off(0.24), L(0.98)],
  CastStaffReady: [L(0.34)], CastStaffRelease: [off(0.24), L(0.98)],
  CastBroken: [m('struck', 'Chest')(0), R(0.2), L(0.44), L(0.96), R(1.28)],
};
