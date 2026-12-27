import { clamp, lerp } from '../../core/math';
import { aboard, legIds, point } from '../crawlers';
import { APose, hold, keys, ramp, ring, wave } from '../pose';
import type { AnimalClip, ClipContext, ClipKind } from '../types';
import { alive, breathe, feel, go, jaws, palps, squat, tail } from './crawler';
import { attack, AttackDef } from './fight';

/**
 * What something on six or eight legs has for a fight in which there are many of it: `clips: alive({ ...SWARMING, … })`. One
 * bite, quick to see coming and quickly over; a run that starts and stops at once and goes over low things; and a death
 * that is done in under half a second and leaves it flat on the ground, where nobody trips over it.
 */
const clip = (label: string, kind: ClipKind, length: number | string, loop: boolean, fn: AnimalClip['fn'], more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn, ...more });

/** Reared up on its hind legs with the first pair raised and the jaws wide; then all of it at once, forward and down, and back where it was. */
export const SNAP: AttackDef = {
  label: 'Snap', weight: 'quick', ready: 0.24, length: 0.66, free: 0.44, by: 'teeth', bone: 'Head', reach: 3, arc: 50, marks: { bite: 0.13 },
  wind(p, k) {
    p.z -= 0.3 * k;
    p.y += 0.12 * k;
    p.up += 24 * k;
    for (const [s, d] of [['L', 0], ['R', 5]] as const) point(p, s + 1, k, { way: 56 - d, up: 40 + d, far: 0.86 });
    jaws(p, k);
    feel(p, { up: 14 * k, out: 20 * k, curl: -12 * k });
    palps(p, { up: 26 * k, out: 10 * k });
    tail(p, { up: -9 * k });
  },
  strike(p, t, a) {
    SNAP.wind(p, 1 - ramp(t, 0, 0.11), a);
    const s = hold(t, 0, 0.12, 0.17, 0.52), v = clamp(t / 0.15, 0, 1), hit = hold(t, 0.1, 0.17, 0.2, 0.42), far = 1.02 * keys(t, [[0, 0], [0.15, 1], [0.23, 1], [0.6, 0]]);
    p.z += far;
    p.y += 2 * v * (1 - v) - 0.24 * hit;
    p.shift('W', { ahead: far, up: 1.6 * v * (1 - v) });
    // (back in small steps, three legs and three)
    for (const id of legIds(p, 'W')) p.shift(id, { up: 0.34 * Math.max(0, wave(t * 7 + ((+id.slice(1) + (id[0] === 'L' ? 0 : 1)) % 2) / 2)) * hold(t, 0.22, 0.28, 0.5, 0.58) });
    p.up -= 9 * hit;
    // the first legs come down on it, the hind ones have thrown it
    for (const [i, d] of [['L', 0], ['R', 6]] as const) point(p, i + 1, hold(t, 0.03, 0.1, 0.26, 0.45), { way: 76 - d, up: -12 + d, far: 0.94 });
    p.shift('H', { tip: 26 * hold(t, 0, 0.05, 0.08, 0.15), ahead: 0.3 * hit });
    jaws(p, hold(t, 0, 0.02, 0.1, 0.135) + 0.28 * hold(t, 0.2, 0.27, 0.3, 0.42));
    feel(p, { up: 6 * s, out: -8 * s, curl: -14 * s });
    tail(p, { up: 12 * hit });
  },
  held(p, u) {
    p.x += 0.07 * wave(u * 2);
    p.roll += 2.5 * wave(u * 2 + 0.2);
    jaws(p, -0.32 * Math.max(0, wave(u * 5)));
  },
};
/** How it lies when it is dead, `k` of the way: on its belly with its legs gone from under it, stretched out flat; `back` 1 has them behind it. */
function flat(p: APose, a: ClipContext, k: number, back = 0): void {
  p.roll += 4 * k;
  p.left += 9 * k;
  p.up -= 3 * k;
  squat(p, a, k, true);
  const root = p.skel.at[0];
  for (const id of legIds(p, 'W')) {
    const l = p.skel.legs.find((x) => x.id === id)!, h = p.skel.at[p.skel.index[l.bones[0]]], n = +id.slice(1), way = Math.atan2(h.z - root.z, 0.07) * (180 / Math.PI);
    point(p, id, k, { way: lerp(way + (l.side > 0 ? 9 : -7) * (n % 2 ? 1 : -1), -58 - 6 * n, back), up: -7, far: l.side > 0 && n === 2 ? 0.8 : 0.95 });
  }
  jaws(p, 0.45 * k);
  feel(p, { up: -16 * k, out: 18 * k });
  palps(p, { up: -8 * k });
}
const slip = (p: APose, u: number, a: ClipContext, g: 1 | -1): void => { go(p, a, 'run', u, { much: 0.55, side: g }); p.roll -= 4 * g; feel(p, { up: 8, wave: 6, at: u }); jaws(p, 0.35 + 0.2 * wave(u * 2)); };

export const SWARMING: Record<string, AnimalClip> = alive({
  ...attack('Bite', SNAP, { stand: () => {}, tense: (p, u) => { breathe(p, u * 5, 0.7); p.y += 0.008 * wave(u * 19); feel(p, { wave: 4, at: u * 4 }); } }),
  StepLeft: clip('Step aside, left', 'move', 'run', true, (p, _t, u, a) => slip(p, u, a, 1), { heading: 90, speed: 0.55 }),
  StepRight: clip('Step aside, right', 'move', 'run', true, (p, _t, u, a) => slip(p, u, a, -1), { heading: -90, speed: 0.55 }),
  Flee: clip('Run away', 'move', 'run', true, (p, t, u, a) => {
    // flat to the ground, everything that sticks out laid back, and never quite straight on
    go(p, a, 'run', u);
    p.y -= 0.14;
    p.up -= 4;
    p.left += 8 * wave(t);
    p.roll -= 5 * wave(t + 0.1);
    tail(p, { left: -9 * wave(t - 0.1), up: 5 });
    feel(p, { up: 16, out: 30, curl: -20 });
    palps(p, { up: 20 });
  }, { strides: 4, like: 'Run' }),
  Halt: clip('Stop dead out of a run', 'move', 0.42, false, (p, t, _u, a) => {
    // its legs thrown out ahead of it, the body runs up on them and back
    const k = hold(t, 0, 0.07, 0.1, 0.36), run = 1 - ramp(t, 0, 0.07);
    go(p, a, 'run', (t * 2.5) % 1, { much: run });
    p.z += 0.3 * k;
    p.y -= 0.2 * k;
    p.up -= 9 * k - 4 * hold(t, 0.2, 0.3, 0.32, 0.42);
    p.shift('W', { ahead: 0.3 * hold(t, 0.02, 0.07, 0.12, 0.34) });
    tail(p, { up: 12 * k });
    feel(p, { up: 10 * k, curl: 16 * k, wave: 5 * k, at: t * 6 });
  }, { from: 'Run', into: 'Idle', tempo: false }),
  Scramble: clip('Over a low thing', 'move', 0.6, false, (p, t, _u, a) => {
    // its feet go on as in a run, on whatever is under them; it does not leap
    const k = hold(t, 0, 0.17, 0.35, 0.56), u = (t / 0.6) * 3;
    go(p, a, 'run', u - Math.floor(u), { much: lerp(1, 0.7, k) });
    aboard(p, 'W', hold(t, 0.02, 0.1, 0.44, 0.56));
    p.y += 1.15 * k;
    p.up += keys(t, [[0, 0], [0.1, 34], [0.26, 6], [0.42, -30], [0.54, -8], [0.6, 0]]);
    p.roll += 5 * wave(t / 0.6) * k;
    tail(p, { up: keys(t, [[0, 0], [0.12, -12], [0.3, -4], [0.44, 14], [0.6, 0]]) });
    feel(p, { up: 10 * k, wave: 6, at: t * 4 });
  }, { from: 'Run', into: 'Run', marks: { up: 0.1, over: 0.26, down: 0.54 }, speed: 'Run', tempo: false }),
  Die: clip('Drop dead', 'fight', 0.45, false, (p, t, _u, a) => {
    // struck down: its legs go out from under it all at once and it is flat before anybody has looked
    const k = keys(t, [[0, 0], [0.16, 1], [0.24, 0.93], [0.33, 1], [0.45, 1]]);
    flat(p, a, k);
    p.roll += 9 * hold(t, 0, 0.07, 0.1, 0.26);
    tail(p, { up: 11 * hold(t, 0.02, 0.1, 0.14, 0.3) });
    p.blink(ramp(t, 0.1, 0.3));
  }, { into: 'Dead', marks: { fall: 0.16 }, tempo: false }),
  DieRunning: clip('Drop dead out of a run', 'fight', 0.48, false, (p, t, _u, a) => {
    // the legs stay behind, it goes on without them on its belly
    const k = keys(t, [[0, 0], [0.13, 1], [0.21, 0.95], [0.3, 1], [0.48, 1]]);
    go(p, a, 'run', (t * 3) % 1, { much: 1 - ramp(t, 0, 0.1) });
    flat(p, a, k, 1 - ramp(t, 0.24, 0.48));
    p.up -= 13 * hold(t, 0.04, 0.12, 0.16, 0.32);
    p.left += 16 * ring(t - 0.12, 2, 0.12) * ramp(t, 0.12, 0.16) * (1 - ramp(t, 0.36, 0.48));
    p.blink(ramp(t, 0.1, 0.3));
  }, { into: 'Dead', marks: { fall: 0.13 }, speed: 'Run', travels: 0.34, tempo: false }),
  Dead: clip('Lie dead', 'fight', 1, true, (p, _t, _u, a) => { flat(p, a, 1); p.blink(1); }),
});
