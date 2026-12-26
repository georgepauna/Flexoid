import { clamp, lerp, smoothstep } from '../core/math';
import type { ClipMark } from './clips';
import { track } from './combat';
import type { ClipDef } from './gait';
import { footMix, legFrom, turned } from './moves';
import { type ArmPose, curve, type FootPose, type Pose } from './pose';
import { GUARD_L, GUARD_R, guardArmed, hopOver, mixArm, pulse, REST } from './story';
import { flight, GRAVITY, LEG } from './weight';

const { cos, sin, PI } = Math, DEG = PI / 180;

/**
 * Out of the way of a blow, from the guard and back into it, the face to whoever strikes: five metres in half a second, one
 * push and one landing. A body cannot do that. It is drawn as a long low leap whose feet are on the ground no longer than a
 * sprinter's are and go back with it; the ground goes by for the first half second (`ClipInfo.travels`), and then the figure is
 * where it is going to be and gets its weight back.
 */
export const DODGED = {
  speed: 10, travels: 0.5, ends: 64 / 60,
  /** Off the ground, first with the foot that leads; on it again with that foot, then with the other; and the first one's step back in under the body. (On frames of the clip: a foot is on the ground or off it.) */
  lifts: 1 / 60, leaps: 3 / 60, lands: 28 / 60, joins: 32 / 60, home: [47 / 60, 56 / 60],
};
const D = DODGED;
/** The ground, in leg lengths a second. */
const GROUND = D.speed / LEG;
/** Under 1 a leap hangs a little (`flight`). */
const HANG = 0.75;
/** How the feet stand in the guard (`guard`). */
const STANCE = { L: { x: 0.04, z: 0.22, yaw: 0, pitch: 0 }, R: { x: -0.06, z: -0.24, yaw: 50, pitch: 16 } };
const SIDES = ['L', 'R'] as const;

/** How far beyond its place in the guard the leading foot comes down: the body is stopped over it. */
const BEYOND = 0.2;

/** A leap that way (degrees to the left of straight ahead), off the foot on the other side. */
function leapt(label: string, heading: number): ClipDef {
  const dx = sin(heading * DEG), dz = cos(heading * DEG), lead = dx > 0.1 ? 'L' : 'R';
  // the hips turn out of the line of the target in the guard: what is a lean that way is so much to the side and so much ahead of them
  const bx = sin((heading + 28) * DEG), bz = cos((heading + 28) * DEG);
  const { lifts, leaps, lands, joins, travels, home } = D, y0 = -0.04, y1 = -0.12, air = lands - leaps, up = (0.5 * GRAVITY * HANG * air) / LEG, drift = (y1 - y0) / air;
  const ground = track([[0, -0.1, 0], [leaps, y0, up + drift], [lands, y1, drift - up], [0.575, -0.27, 0], [0.68, -0.25, 0.4], [0.95, -0.1, 0]]);
  // where the hips are on the ground that is covered: left behind by the push, ahead as they come down, and over the foot that stops them
  const hips = curve([[0, 0], [0.08, -0.05], [0.26, 0], [0.45, 0.05], [0.58, 0.14], [0.84, -0.09], [1.02, 0], [D.ends, 0]]);
  // the chest goes first and is held back as the feet come under it
  const lean = curve([[0, 0], [0.06, 15], [0.2, 10], [0.42, -9], [0.57, -20], [0.74, -8], [0.95, 0], [D.ends, 0]]);
  const squat = curve([[0, 0], [0.4, 0.1], [0.58, 1], [0.72, 0.8], [0.98, 0], [D.ends, 0]]);
  const fists = curve([[0, 0], [0.09, -1], [0.26, -0.5], [0.46, 0.4], [0.61, 1], [0.78, 0.2], [1.0, 0], [D.ends, 0]]);
  const reach = curve([[lifts, -GROUND * lifts], [0.08, 0.1], [0.2, 0.5], [0.36, 0.78], [lands, BEYOND + GROUND * (travels - lands)]]);
  const high = track([[lifts, 0, 3.2], [0.2, 0.25, 0.3], [0.36, 0.17, -0.8], [lands, 0, -2.4]]);
  const drawn = curve([[leaps, -GROUND * leaps], [0.12, -0.78], [0.22, -0.66], [0.36, -0.28], [travels, 0]]);
  const drawnUp = track([[leaps, 0, 3.4], [0.14, 0.2, 1.4], [0.26, 0.28, 0], [0.42, 0.17, -1.2], [joins, 0, -1.6]]);
  return {
    label, group: 'Traverse', duration: D.ends, loop: false, speed: D.speed, heading, travels, fine: true,
    fn: (p: Pose, t: number) => {
      guardArmed(p);
      const h = hips(t), a = lean(t), c = squat(t), f = 0.08 * fists(t), open = pulse(t, 0.03, 0.18, 0.36, 0.6);
      p.hips(h * dx, t > leaps && t < lands ? flight(t, leaps, lands, y0, y1, HANG) : ground(t), h * dz, 6 + 0.4 * a * bz + 7 * c, -28, -0.4 * a * bx);
      p.spine(10 + 0.6 * a * bz + 9 * c, -10, -0.6 * a * bx);
      p.head(4 - 0.5 * a * bz - 9 * c, 34, 0.55 * a * bx);
      // the fists stay up; they are late for where the body goes, and go on when it stops
      p.reach('L', { at: [GUARD_L[0] + f * dx + 0.09 * open, GUARD_L[1] + 0.03 * open - 0.05 * c, GUARD_L[2] + f * dz], space: 'body', elbow: [0.3, -1, 0] });
      p.reach('R', { at: [GUARD_R[0] - f * dx + 0.15 * open, GUARD_R[1] - 0.09 * open - 0.05 * c, GUARD_R[2] + f * dz], space: 'body', elbow: [0.4, -1, 0] });
      for (const side of SIDES) {
        const at = STANCE[side];
        let way: number, y: number, pitch: number;
        if (side === lead) {
          way = t < lifts ? -GROUND * t : t < lands ? reach(t) : t < travels ? BEYOND + GROUND * (travels - t) : BEYOND * (1 - smoothstep(home[0] + 1 / 60, home[1] - 1 / 60, t));
          y = t < lifts ? 0 : t < lands ? high(t) : hopOver((t - home[0]) / (home[1] - home[0]), 0.05);
          pitch = lerp(at.pitch, 4, pulse(t, 0, 0.1, home[0], home[1])) + 20 * pulse(t, 0.02, 0.12, 0.3, lands);
        } else {
          way = t < leaps ? -GROUND * t : t < travels ? drawn(t) : 0;
          y = t < leaps ? 0 : t < joins ? drawnUp(t) : 0;
          pitch = at.pitch + (56 - at.pitch) * pulse(t, 0, leaps, 0.2, 0.4);
        }
        p.foot(side, { x: at.x + way * dx, y, z: at.z + way * dz, pitch, yaw: at.yaw });
      }
    },
  };
}

const REACHED: ArmPose = { raise: -60, swing: 76, elbow: 26, twist: 0 };
const HUGGED: ArmPose = { raise: -55, swing: 62, elbow: 112, twist: 10 };
const GUARDED: ArmPose = { ...REST, shrug: 6 };

/** Ahead, under a blow and past it: a dive off the front foot, over the hands and the shoulders in a ball, and out of it onto the feet with what is left of the way. */
function rolled(): ClipDef {
  const { travels } = D, OFF = { L: 3 / 60, R: 1 / 60 }, ON = { L: 28 / 60, R: 31 / 60 }, OVER = 0.28;
  const pitch = curve([[0, 6], [0.06, 26], [0.16, 92], [OVER, 186], [0.38, 266], [0.47, 330], [0.56, 360], [0.68, 377], [0.94, 366], [D.ends, 366]]);
  // let fall from the first moment and no faster than things fall, caught by the arms and the round of the back
  const G = (1.06 * GRAVITY) / LEG, fall = (t: number) => -0.1 - 0.5 * G * t * t;
  const low = track([[OVER, fall(OVER), -G * OVER], [0.375, -0.69, 0], [0.45, -0.64, 1.3], [0.6, -0.37, 1.7], [0.78, -0.15, 0.7], [0.96, -0.1, 0]]);
  return {
    label: 'Dodge with a roll', group: 'Traverse', duration: D.ends, loop: false, speed: D.speed, travels, fine: true,
    fn: (p: Pose, t: number) => {
      guardArmed(p);
      const th = pitch(t), tuck = smoothstep(0.17, 0.3, t) * (1 - smoothstep(0.42, 0.56, t)), up = 1 - smoothstep(0, 0.08, t) + smoothstep(0.52, 0.92, t);
      const hips = turned(t < OVER ? fall(t) : low(t), th, pulse(t, 0.03, 0.24, 0.44, 0.7));
      p.hips(0, hips.y, hips.z, th, -28 * up, 0);
      p.spine(lerp(46 * tuck + 14 * (1 - tuck), 10, up), -10 * up, 0);
      p.head(lerp(40 * smoothstep(0.12, 0.24, t) * (1 - smoothstep(0.42, 0.56, t)), 4, up), 34 * up, 0);
      const arm = mixArm(mixArm(REACHED, HUGGED, tuck), GUARDED, up); // (the arms of the guard)
      p.arm('L', arm).arm('R', { ...arm, swing: arm.swing! - 8 * tuck, elbow: arm.elbow! - 10 * tuck });
      p.reach('L', { at: [...GUARD_L], space: 'body', elbow: [0.3, -1, 0], mix: up }).reach('R', { at: [...GUARD_R], space: 'body', elbow: [0.4, -1, 0], mix: up });
      p.fingers('both', lerp(0.5, 1, up));
      // past the top the feet are counted from the turn they are coming up to
      const over = t >= OVER;
      for (const side of SIDES) {
        const at = STANCE[side], off = OFF[side], on = ON[side], leg = legFrom(side, hips, { down: 0.55, fwd: 0.25, out: 0.07, pitch: 10 });
        const down: FootPose = over ? { ...at, z: at.z + GROUND * Math.max(0, travels - Math.max(t, on)) } : { ...at, z: at.z - GROUND * Math.min(t, off), pitch: lerp(at.pitch, 60, clamp(t / off, 0, 1)) };
        const foot = footMix(down, { ...leg, pitch: leg.pitch - (over ? 360 : 0) }, over ? 1 - smoothstep(on - 0.13, on, t) : smoothstep(off, OVER - 0.02, t));
        // (off the ground at once and on it at once: at ten metres a second a foot that is let trail is dragged)
        p.foot(side, { ...foot, y: foot.y! + (over ? 0.12 * smoothstep(on - 0.12, on - 0.05, t) * clamp((on - t) * 30, 0, 1) : 0.11 * clamp((t - off) * 30, 0, 1) * (1 - smoothstep(0.12, 0.24, t))) });
      }
    },
  };
}

export const DODGES: Record<string, ClipDef> = {
  DodgeBack: leapt('Dodge back', 180),
  DodgeLeft: leapt('Dodge to the left', 90),
  DodgeRight: leapt('Dodge to the right', -90),
  DodgeBackLeft: leapt('Dodge back and to the left', 135),
  DodgeBackRight: leapt('Dodge back and to the right', -135),
  DodgeAheadLeft: leapt('Dodge ahead and to the left', 45),
  DodgeAheadRight: leapt('Dodge ahead and to the right', -45),
  DodgeRoll: rolled(),
};

const leaping = (lead: 'LeftFoot' | 'RightFoot'): ClipMark[] => [{ t: D.leaps, kind: 'leap', bone: 'Hips' }, { t: D.lands, kind: 'land', bone: 'Hips' }, { t: D.home[1], kind: 'step', bone: lead }];
export const DODGE_MARKS: Record<string, ClipMark[]> = {
  DodgeBack: leaping('RightFoot'), DodgeLeft: leaping('LeftFoot'), DodgeRight: leaping('RightFoot'),
  DodgeBackLeft: leaping('LeftFoot'), DodgeBackRight: leaping('RightFoot'), DodgeAheadLeft: leaping('LeftFoot'), DodgeAheadRight: leaping('RightFoot'),
  DodgeRoll: [{ t: D.leaps, kind: 'leap', bone: 'Hips' }, { t: D.lands, kind: 'step', bone: 'LeftFoot' }, { t: 31 / 60, kind: 'step', bone: 'RightFoot' }],
};
