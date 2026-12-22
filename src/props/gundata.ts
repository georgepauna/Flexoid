import type { GunId, PropMove } from './base';

/** Where everything is on the guns of `guns.ts`, as numbers alone: the clips that work them read it too (`anim/view.ts`), and must not load what draws them. */
export type V = [number, number, number];
export interface Gun {
  long: boolean;
  muzzle: V;
  port: V;
  magazine: V;
  well: V;
  out: V;
  fore: V;
  handle: V;
  eye: V;
  butt: V;
  moves: Record<string, PropMove>;
}
/** How high the bore is over the grip, on the long guns. */
export const Y = 0.07;
const trigger = (z = 0.07, y = 0.034): PropMove => ({ about: 'the trigger, pulled', at: [0, y, z], turn: [22, 0, 0] });
const bolt = (z: number, back: number, y = Y): PropMove => ({ about: 'the bolt behind the ejection port, back', at: [0, y, z], slide: [0, 0, -back] });
const magazine = (at: V, out: V, about = 'the magazine, down out of its well'): PropMove => ({ about, at, slide: [out[0] * 0.2, out[1] * 0.2, out[2] * 0.2] });

export const GUNS: Record<GunId, Gun> = {
  carbine: {
    long: true, muzzle: [0, Y, 0.62], port: [-0.021, Y + 0.004, 0.115], magazine: [0, -0.075, 0.176], well: [0, 0.01, 0.15], out: [0, -0.985, 0.17], fore: [0, 0.04, 0.35], handle: [0, 0.098, -0.06], eye: [0, 0.146, -0.11], butt: [0, 0.05, -0.3],
    moves: { magazine: magazine([0, -0.05, 0.165], [0, -0.985, 0.17]), bolt: bolt(0.115, 0.07), handle: { about: 'the charging handle over the stock, back', at: [0, 0.098, -0.055], slide: [0, 0, -0.07] }, trigger: trigger() },
  },
  compactsmg: {
    long: true, muzzle: [0, Y, 0.43], port: [-0.021, Y + 0.004, 0.12], magazine: [0, -0.1, 0.165], well: [0, 0, 0.165], out: [0, -1, 0], fore: [0, 0.036, 0.3], handle: [0.036, 0.098, 0.25], eye: [0, 0.146, -0.11], butt: [0, 0.055, -0.27],
    moves: { magazine: magazine([0, -0.07, 0.165], [0, -1, 0]), bolt: bolt(0.12, 0.06), handle: { about: 'the cocking knob on the left over the fore-end, back', at: [0.02, 0.098, 0.25], slide: [0, 0, -0.07] }, trigger: trigger() },
  },
  lmg: {
    long: true, muzzle: [0, Y + 0.004, 0.78], port: [-0.026, 0.05, 0.13], magazine: [-0.01, -0.124, 0.17], well: [0, 0.012, 0.17], out: [-0.1, -0.995, 0], fore: [0, 0.036, 0.38], handle: [0.05, 0.068, 0.235], eye: [0, 0.166, -0.11], butt: [0, 0.05, -0.33],
    moves: { magazine: magazine([-0.01, -0.05, 0.17], [-0.1, -0.995, 0], 'the box of the belt, down off the gun'), bolt: bolt(0.13, 0.07, 0.05), handle: { about: 'the cocking handle on the left, back', at: [0.036, 0.068, 0.235], slide: [0, 0, -0.1] }, trigger: trigger() },
  },
  pumpgun: {
    long: true, muzzle: [0, Y + 0.004, 0.72], port: [-0.021, Y + 0.002, 0.11], magazine: [0, 0.018, 0.13], well: [0, 0.03, 0.14], out: [0, -0.7, -0.71], fore: [0, 0.036, 0.36], handle: [0, 0.036, 0.36], eye: [0, 0.118, -0.12], butt: [0, 0.03, -0.32],
    moves: { bolt: bolt(0.11, 0.08), handle: { about: 'the pump, back along the tube', at: [0, 0.04, 0.36], slide: [0, 0, -0.09] }, trigger: trigger(), shell: { about: 'one cartridge at the loading gate, up into the tube', at: [0, 0.018, 0.13], slide: [0, 0.018, 0.07], loose: true } },
  },
  marksman: {
    long: true, muzzle: [0, Y, 0.78], port: [-0.022, Y + 0.004, 0.125], magazine: [0, -0.06, 0.17], well: [0, 0.006, 0.165], out: [0, -0.995, 0.1], fore: [0, 0.038, 0.38], handle: [0, 0.098, -0.05], eye: [0, 0.148, -0.11], butt: [0, 0.045, -0.33],
    moves: { magazine: magazine([0, -0.04, 0.168], [0, -0.995, 0.1]), bolt: bolt(0.125, 0.08), handle: { about: 'the charging handle over the stock, back', at: [0, 0.098, -0.045], slide: [0, 0, -0.08] }, trigger: trigger() },
  },
  sidearm: {
    long: false, muzzle: [0, 0.062, 0.166], port: [-0.013, 0.07, 0.07], magazine: [0, -0.068, -0.016], well: [0, -0.062, -0.015], out: [0, -0.978, -0.208], fore: [0, -0.012, 0.03], handle: [0, 0.068, -0.02], eye: [0, 0.0865, -0.34], butt: [0, -0.06, -0.02],
    moves: { magazine: magazine([0, -0.066, -0.016], [0, -0.978, -0.208], 'the magazine, down out of the grip'), bolt: { about: 'the slide, back over the fist', at: [0, 0.064, 0.058], slide: [0, 0, -0.036] }, trigger: trigger(0.05, 0.032) },
  },
};
export const GUN_IDS = Object.keys(GUNS) as GunId[];

/** Where the face of a breaching charge is from the fist on its handle, metres: against the door. */
export const CHARGE_FACE = 0.072;
