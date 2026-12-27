import { clamp, lerp, smoothstep } from '../../core/math';
import { stride } from '../gait';
import { APose, blinks, hold, keys, ramp, ring, wave } from '../pose';
import type { AnimalClip, ClipContext, ClipKind } from '../types';
import { carried, down, frame, lie, M } from './stance';

/**
 * What an animal on four legs has for a fight, over what it can do anyway. An attack is three clips, as `EatStart`, `Eat` and `EatEnd`
 * are: `…Ready` goes from standing into the wind-up, `…Hold` stays in it for as long as a game likes, `…Strike` is the blow and
 * what it costs. The three weights are told apart by the wind-up alone: the quick one stands high with the head drawn back, the heavy one
 * sinks between its shoulders, and each big one has a shape no other has.
 */

/** One attack: how it winds up (`k` of the way) and how it lands. `strike` begins wound up, at `t` 0. */
export interface AttackDef {
  label: string;
  weight: 'quick' | 'heavy' | 'big';
  /** Seconds into the wind-up. */
  ready: number;
  /** Seconds of the strike and what it costs, and from when it can turn and go again. */
  length: number;
  free: number;
  wind(p: APose, k: number, a: ClipContext): void;
  strike(p: APose, t: number, a: ClipContext): void;
  /** What goes on while it is held, over the breath and the tremble that all have; `u` is 0 to 1 round a loop of two seconds. */
  held?(p: APose, u: number, a: ClipContext): void;
  /** What lands and with which bone; how far ahead of its place it gets as it does (leg lengths), over how many degrees. */
  by: string;
  bone: string;
  reach: number;
  arc: number;
  /** Which way it goes, degrees to its left (0: ahead); 180 for a kick at whoever is behind it. */
  to?: number;
  marks: Record<string, number>;
  /** It goes over the ground: leg lengths a second, or as fast as a gait, for so many seconds. */
  speed?: number | string;
  travels?: number;
}
const clip = (label: string, kind: ClipKind, length: number | string, loop: boolean, fn: AnimalClip['fn'], more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn, ...more });
/** One that waits to spring does not stand still: it breathes fast and low, trembles with what it holds back, and its tail and ears go. */
function tense(p: APose, u: number): void {
  p.breathe(u * 3, 0.9);
  p.y += 0.004 * wave(u * 17);
  p.x += 0.006 * wave(u * 2 + 0.1);
  p.head({ left: 1.2 * wave(u + 0.2) });
  p.tail({ left: 5 * wave(u * 3), wave: 3, at: u * 3 });
  p.ears({ back: 3 * wave(u * 2 + 0.4) });
}
/** What a plan has under its attacks: how it stands, and what of it is not still while it waits to spring. */
export interface Stance { stand(p: APose, a: ClipContext): void; tense(p: APose, u: number): void }
/** The three clips of an attack, by its name; for a plan that is not four-legged with its own `Stance`. */
export function attack(name: string, d: AttackDef, on: Stance = { stand: carried, tense }): Record<string, AnimalClip> {
  const far = { ...(d.speed === undefined ? {} : { speed: d.speed }), ...(d.travels === undefined ? {} : { travels: d.travels }) };
  return {
    [`${name}Ready`]: clip(`${d.label}: wound up`, 'fight', d.ready, false, (p, t, _u, a) => (on.stand(p, a), d.wind(p, ramp(t, 0, d.ready), a)), { into: `${name}Hold`, tempo: false }),
    [`${name}Hold`]: clip(`${d.label}: held`, 'fight', 2, true, (p, _t, u, a) => (on.stand(p, a), d.wind(p, 1, a), on.tense(p, u), d.held?.(p, u, a)), { from: `${name}Ready`, tempo: false }),
    [`${name}Strike`]: clip(d.label, 'fight', d.length, false, (p, t, _u, a) => (on.stand(p, a), d.strike(p, t, a)), { from: `${name}Hold`, into: 'Idle', marks: d.marks, tempo: false, blow: { by: d.by, bone: d.bone, weight: d.weight, at: Object.values(d.marks)[0], free: d.free, reach: d.reach, arc: d.arc, ...(d.to === undefined ? {} : { to: d.to }) }, ...far }),
  };
}

/** The quick one: the head is drawn back over the forelegs with the mouth open, and is there. */
export const BITE: AttackDef = {
  label: 'Snap', weight: 'quick', ready: 0.4, length: 0.8, free: 0.45, by: 'teeth', bone: 'Head', reach: 1.75, arc: 50, marks: { bite: 0.12 },
  wind(p, k, a) {
    p.z -= 0.2 * k;
    p.up += 8 * k;
    p.spine({ arch: 6 * k });
    p.neck({ up: 36 * k }).head({ up: (-34 - 0.4 * M(a).head) * k });
    p.jaw(30 * k);
    p.ears({ back: 34 * k });
    p.tail({ up: 12 * k });
    p.shift('F', { out: 0.05 * k });
  },
  strike(p, t, a) {
    BITE.wind(p, 1 - ramp(t, 0, 0.1), a);
    const s = hold(t, 0.02, 0.13, 0.2, 0.7);
    p.z += 0.36 * s;
    p.y -= 0.05 * s;
    p.up -= 5 * s;
    p.spine({ arch: -10 * s });
    p.neck({ up: -(20 + 0.7 * M(a).neck) * s }).head({ up: 20 * s, tilt: 14 * s });
    p.jaw(34 * hold(t, 0.02, 0.06, 0.09, 0.13) + 7 * hold(t, 0.14, 0.24, 0.4, 0.7));
    p.shift('FL', { ahead: 0.34 * s, up: 0.1 * hold(t, 0.02, 0.08, 0.08, 0.15) });
    p.shift('H', { tip: 24 * s });
    p.ears({ back: 30 * hold(t, 0, 0.05, 0.3, 0.7) });
  },
};
/** The heavy one: sunk on all four legs between its shoulders, the head level; two bounds and the teeth, and it overshoots. */
export const LUNGE: AttackDef = {
  label: 'Lunge and bite', weight: 'heavy', ready: 0.5, length: 1.9, free: 1.45, by: 'teeth', bone: 'Head', reach: 1.9, arc: 40, marks: { bite: 0.44, land: 0.4 }, speed: 7.5, travels: 0.44,
  wind(p, k, a) {
    p.y -= 0.3 * k * frame(p).room;
    p.z -= 0.16 * k;
    p.up += 1 * k;
    p.spine({ arch: 10 * k });
    p.neck({ up: (-44 * M(a).bow - M(a).neck) * k }).head({ up: (38 + 0.5 * M(a).head) * k });
    p.jaw(6 * k);
    p.ears({ back: 26 * k });
    p.tail({ up: (-6 - 0.5 * M(a).tail) * k });
    p.shift('F', { ahead: 0.08 * k, out: 0.05 * k, splay: 8 * k });
    p.shift('H', { ahead: 0.08 * k });
  },
  strike(p, t, a) {
    LUNGE.wind(p, 1 - ramp(t, 0, 0.16), a);
    // off the hind legs, down on the forelegs with the teeth in it; too fast to stop, the rump comes round under it, and it gets its feet together
    const air = hold(t, 0.06, 0.16, 0.28, 0.4), on = hold(t, 0.34, 0.46, 0.62, 1.25), back = hold(t, 0.6, 0.85, 1.05, 1.8);
    p.y += 0.26 * air - 0.2 * M(a).bow * on - 0.1 * back;
    p.z += 0.2 * hold(t, 0.1, 0.3, 0.6, 1.2);
    p.up += keys(t, [[0.04, 0], [0.18, 12], [0.4, -8 * M(a).bow], [0.6, -13 * M(a).bow], [1, 3], [1.9, 0]]);
    p.spine({ arch: -16 * air + 18 * on, left: 9 * back });
    p.neck({ up: -10 * hold(t, 0.1, 0.3, 0.55, 1) }).head({ up: 14 * hold(t, 0.1, 0.36, 0.5, 0.9), tilt: 14 * hold(t, 0.36, 0.48, 0.6, 1) });
    p.jaw(36 * lerp(0.4, 1, M(a).bow) * hold(t, 0.14, 0.34, 0.41, 0.46) + 10 * hold(t, 0.5, 0.7, 1.2, 1.7));
    for (const [id, d] of [['FL', 0], ['FR', 0.03]] as const) p.shift(id, { ahead: keys(t - d, [[0.04, 0], [0.22, 0.56], [0.42, 0.42], [0.7, 0.28], [1.3, 0]]), up: 0.46 * hold(t - d, 0.05, 0.16, 0.27, 0.4) + 0.07 * hold(t - d, 0.9, 1.05, 1.1, 1.25), flex: 50 * hold(t - d, 0.05, 0.14, 0.18, 0.32), out: 0.05 * on });
    for (const [id, d] of [['HL', 0], ['HR', 0.07]] as const) p.shift(id, { ahead: keys(t - d, [[0.02, 0], [0.16, -0.32], [0.34, -0.2], [0.5, 0.3], [0.95, 0.24], [1.35, 0]]), up: 0.34 * hold(t - d, 0.1, 0.22, 0.36, 0.5) + 0.06 * hold(t - d, 1.05, 1.18, 1.22, 1.35), tip: 40 * hold(t - d, 0.04, 0.12, 0.14, 0.24) });
    p.leg('F', { flat: 1 - hold(t, 0.06, 0.14, 0.3, 0.38) }).leg('H', { flat: 1 - hold(t, 0.14, 0.24, 0.38, 0.48) });
    p.ears({ back: 34 * hold(t, 0, 0.1, 0.7, 1.4) });
    p.tail({ up: 16 * hold(t, 0.05, 0.3, 0.7, 1.2), left: 14 * back });
    p.x += 0.05 * back * ring(t - 0.6, 1.1, 1.2);
    p.roll += 5 * back * ring(t - 0.6, 1.1, 1.2);
  },
};
/** A big one: down on the hind legs with the head up at the place it means to land on, and through the air onto it. */
export const LEAP: AttackDef = {
  label: 'Leap at somebody', weight: 'big', ready: 0.5, length: 2.4, free: 1.75, by: 'claws', bone: 'LeftHand', reach: 1.2, arc: 360, marks: { slam: 0.66, leap: 0.12 }, speed: 12, travels: 0.66,
  wind(p, k, a) {
    p.y -= 0.24 * k;
    p.z -= 0.34 * k;
    p.up += 17 * k;
    p.spine({ arch: 20 * k });
    p.hips(12 * k);
    p.neck({ up: (8 - 0.4 * M(a).neck) * k }).head({ up: -10 * k });
    p.jaw(8 * k);
    p.ears({ back: -10 * k });
    p.tail({ up: 16 * k, curl: 10 * k });
    p.shift('H', { ahead: 0.16 * k, out: 0.06 * k, splay: 10 * k });
    p.shift('F', { ahead: -0.06 * k });
  },
  strike(p, t, a) {
    LEAP.wind(p, 1 - ramp(t, 0, 0.2), a);
    const v = clamp((t - 0.12) / 0.54, 0, 1), rise = 4 * v * (1 - v), air = hold(t, 0.1, 0.2, 0.56, 0.66), land = hold(t, 0.62, 0.76, 0.95, 1.6), weary = hold(t, 0.95, 1.25, 1.4, 2.3);
    p.y += 0.85 * rise - 0.3 * land - 0.1 * weary;
    p.up += keys(t, [[0.04, 0], [0.2, 26], [0.4, 4], [0.64, -24], [0.8, -13], [1.15, 4], [1.7, 0]]);
    p.spine({ arch: -18 * hold(t, 0.12, 0.24, 0.4, 0.58) + 22 * land });
    p.neck({ up: 6 * hold(t, 0.3, 0.6, 0.9, 1.5) - 10 * weary }).head({ up: 12 * hold(t, 0.3, 0.6, 0.9, 1.5) + 4 * weary });
    p.jaw(24 * hold(t, 0.14, 0.3, 0.7, 1) + 12 * weary);
    for (const [id, d] of [['FL', 0], ['FR', 0.03]] as const) p.shift(id, { up: 0.85 * rise + 0.26 * hold(t - d, 0.08, 0.2, 0.4, 0.62), ahead: keys(t - d, [[0.06, 0], [0.3, 0.26], [0.62, 0.38], [0.9, 0.24], [1.4, 0]]), flex: 70 * hold(t - d, 0.1, 0.22, 0.26, 0.42), out: 0.06 * land, splay: 10 * land });
    for (const [id, d] of [['HL', 0], ['HR', 0.05]] as const) p.shift(id, { up: 0.85 * rise + 0.16 * hold(t - d, 0.3, 0.5, 0.64, 0.8), ahead: keys(t - d, [[0, 0], [0.2, -0.42], [0.5, -0.12], [0.8, 0.3], [1.1, 0.22], [1.6, 0]]), tip: 40 * hold(t - d, 0.02, 0.12, 0.13, 0.22) });
    p.leg('F', { flat: 1 - hold(t, 0.1, 0.2, 0.56, 0.66), curl: 40 * air }).leg('H', { flat: 1 - hold(t, 0.12, 0.22, 0.68, 0.8), curl: 40 * air });
    p.ears({ back: 34 * hold(t, 0.1, 0.24, 0.8, 1.4) });
    p.tail({ up: 26 * hold(t, 0.2, 0.4, 0.6, 1) });
    p.breathe(t * 2.2, 1.6 * weary);
  },
};
/** A big one: chest and head down, the hind legs dug in, a forefoot that tears at the ground; then straight on, as fast as it can, and no way to turn. `far`: for so many seconds. */
export const charge = (far = 1.4): AttackDef => ({
  label: 'Charge', weight: 'big', ready: 0.5, length: 2 + far, free: 1.8 + far, by: 'body', bone: 'Head', reach: 1.6, arc: 60, marks: { hit: far }, speed: 'Run', travels: far,
  wind(p, k, a) {
    p.y -= 0.1 * k;
    p.z -= 0.1 * k;
    p.up -= 13 * k;
    p.spine({ arch: 8 * k });
    p.neck({ up: (-26 - M(a).neck) * k }).head({ up: (-4 - 0.5 * M(a).head) * k });
    p.jaw(5 * k);
    p.ears({ back: 30 * k });
    p.tail({ up: 60 * k });
    p.shift('H', { ahead: -0.14 * k, out: 0.15 * k, tip: 16 * k });
    p.shift('F', { ahead: 0.1 * k, out: 0.06 * k });
  },
  held(p, u) {
    // a forefoot scrapes the ground back under it, twice, and the weight goes over to the other
    const s = (u * 2) % 1, lift = hold(s, 0.05, 0.3, 0.36, 0.52), pull = keys(s, [[0, 0], [0.34, 0.22], [0.52, 0.16], [0.82, -0.26], [1, 0]]);
    p.shift('FR', { ahead: pull, up: 0.2 * lift + 0.04 * hold(s, 0.8, 0.9, 0.92, 1), flex: 50 * lift, tip: 26 * hold(s, 0.5, 0.62, 0.8, 0.96) });
    p.x += 0.05;
    p.roll -= 2;
    p.head({ up: -4 * hold(s, 0.5, 0.65, 0.75, 0.95), tilt: 4 * wave(u) });
  },
  strike(p, T, a) {
    // (it runs for `far` seconds: what comes after is told from there)
    const t = Math.min(T, Math.max(1.3, T - (far - 1.4))), on = ramp(t, 0.02, 0.3) * (1 - smoothstep(1.34, 1.5, t)), skid = hold(t, 1.36, 1.52, 1.85, 2.5), turn = hold(t, 2, 2.35, 2.7, 3.35);
    running(p, a, 0.9 + T / a.lasts('Run'), on);
    this.wind(p, 1 - ramp(t, 0, 0.25), a);
    p.up -= 5 * on;
    p.neck({ up: (-18 - M(a).neck) * hold(t, 0, 0.2, 1.5, 2.1) }).head({ up: (-2 - 0.5 * M(a).head) * hold(t, 0, 0.2, 1.36, 1.6) + 12 * hold(t, 1.4, 1.52, 1.7, 2.1) });
    // all four feet against the way it goes; then it stands there, blown, and has to look for whoever it was after
    p.y -= 0.24 * skid;
    p.z -= 0.16 * skid;
    p.up += 9 * skid;
    p.spine({ arch: 14 * skid, left: 8 * turn });
    p.shift('F', { ahead: 0.3 * skid, out: 0.08 * skid }).shift('H', { ahead: 0.26 * skid, out: 0.08 * skid });
    p.neck({ left: 16 * turn }).head({ left: 12 * turn });
    p.jaw(9 * on + 15 * hold(t, 1.4, 1.8, 2.6, 3.3));
    p.ears({ back: 34 * hold(t, 0, 0.1, 1.7, 2.3) });
    p.tail({ up: 14 * on });
    p.breathe(t * 2.4, 1.8 * hold(t, 1.7, 2, 2.9, 3.4));
  },
});
export const CHARGE = charge();
/** At a full run with the head down and everything behind it: over the pose of `Run`. */
function rushing(p: APose, a: ClipContext): void {
  p.up -= 2;
  p.y += 0.02;
  p.neck({ up: -18 - M(a).neck }).head({ up: -2 - 0.5 * M(a).head });
  p.jaw(9);
  p.ears({ back: 34 });
  p.tail({ up: 14 });
}
/**
 * A charge of any length, for a game that knows only as it happens how far the run went: after `ChargeHold` comes `ChargeRun` for as long as it
 * wishes, and out of any moment of that `ChargeEnd`, where it has run past, or `ChargeWall`, where something hard stood in the way.
 */
const CHARGES: Record<string, AnimalClip> = {
  ChargeRun: clip('Charge: on its way', 'fight', 'gallop', true, (p, t, _u, a) => (a.own('Run', p, t), rushing(p, a)), { like: 'Run', from: 'ChargeHold', speed: 1 }),
  ChargeEnd: clip('Charge: run past', 'fight', 2.05, false, (p, t, _u, a) => (carried(p, a), CHARGE.strike(p, 1.35 + t, a)), { from: 'ChargeRun', into: 'Idle', tempo: false, speed: 'Run', travels: 0.3 }),
  ChargeWall: clip('Charge: into something hard', 'fight', 1.7, false, (p, t, _u, a) => {
    // the skull stops and the rest does not: neck and back pushed together, the rump up over it; it is thrown back onto its haunches,
    // gets one foot after the other out under it, and stands there as `Dazed` does
    const run = 1 - ramp(t, 0, 0.05), jam = hold(t, 0, 0.06, 0.1, 0.34), sit = hold(t, 0.14, 0.42, 0.56, 1.05), f = frame(p);
    carried(p, a);
    if (run > 0) running(p, a, 0.25, run), rushing(p, a);
    p.y -= (0.06 * jam + 0.24 * sit) * f.room;
    p.z += 0.16 * jam - 0.3 * sit;
    p.up += -13 * jam + 13 * sit;
    p.spine({ arch: 26 * jam + 8 * sit, left: -8 * sit });
    p.neck({ up: (-26 - M(a).neck) * jam + 14 * sit, left: 14 * jam - 10 * sit }).head({ up: 16 * jam + 8 * sit, tilt: 24 * jam - 14 * sit, left: 7 * wave(t * 3) * hold(t, 0.4, 0.6, 0.9, 1.3) });
    p.jaw(6 * jam + 26 * hold(t, 0.05, 0.14, 0.5, 1));
    p.shift('H', { up: 0.34 * hold(t, 0.02, 0.09, 0.12, 0.26), ahead: 0.1 * jam + 0.24 * sit, out: 0.1 * sit, flex: 26 * jam }).shift('F', { ahead: 0.2 * jam + 0.12 * sit, out: 0.1 * Math.max(jam, sit) });
    p.leg('H', { flat: 1 - hold(t, 0.02, 0.09, 0.12, 0.26) });
    p.roll += 7 * sit;
    p.ears({ back: 40 * hold(t, 0, 0.04, 0.4, 1) });
    p.tail({ up: 40 * jam - 20 * sit });
    p.blink(hold(t, 0, 0.04, 0.4, 0.8));
    const on = ramp(t, 0.62, 1.55);
    if (on > 0) { const q = new APose(p.skel); dazed(q, 0, a), p.toward(q, on); }
    // (the feet go out to where they stand then, one by one)
    for (const [id, at] of [['FR', 0.62], ['HL', 0.8], ['FL', 0.98], ['HR', 1.16]] as const) p.shift(id, { up: 0.09 * hold(t, at, at + 0.1, at + 0.12, at + 0.24), flex: 16 * hold(t, at, at + 0.1, at + 0.12, at + 0.24) });
  }, { from: 'ChargeRun', into: 'Dazed', tempo: false, marks: { struck: 0.03 } }),
};
/** It has been hit on the head by a wall: on its feet, and no more than that. All of it goes round slowly over feet set wide, the head hangs and comes after, and the eyes are on nobody. `u` round the loop. */
function dazed(p: APose, u: number, a: ClipContext): void {
  const f = frame(p), s = wave(u), c = wave(u + 0.25), catches = [['FL', 0.2], ['HR', 0.45], ['FR', 0.7], ['HL', 0.95]] as const;
  carried(p, a);
  p.y -= (0.12 + 0.03 * c * c) * f.room;
  p.x += 0.13 * s;
  p.z += 0.05 * c;
  p.roll += 7 * s;
  p.up -= 3 + 2 * c;
  p.shift('*', { out: 0.17, splay: 12 }).shift('F', { ahead: 0.05 }).shift('H', { ahead: -0.04 });
  // (a foot is set down again under it, each time it has gone too far that way)
  for (const [id, at] of catches) { const k = hold((u - at + 1.5) % 1, 0.42, 0.48, 0.5, 0.58); p.shift(id, { up: 0.07 * k, out: 0.04 * k, flex: 12 * k }); }
  p.spine({ arch: 7, left: 7 * wave(u - 0.06) });
  p.neck({ up: -M(a).neck - 38 * M(a).bow + 5 * wave(u * 2), left: 17 * wave(u - 0.13) }).head({ up: 9, left: 9 * wave(u - 0.2), tilt: 15 * wave(u - 0.22) });
  p.jaw(15 + 4 * wave(u * 2 + 0.1));
  p.ears({ back: 6 + 5 * c, out: 26 });
  p.tail({ up: -20 * M(a).bow - 0.6 * M(a).tail, left: 9 * wave(u - 0.2) });
  p.look(-22 * wave(u + 0.1), 6 * c);
  p.blink(0.5 + 0.2 * wave(u * 2 + 0.3));
  p.breathe(u * 3, 1.5);
}
/** The heavy one of an animal with horns or tusks, or of one that has none and goes in with the skull: the brow to the ground, and up through whoever is there. */
export const BUTT: AttackDef = {
  label: 'Butt', weight: 'heavy', ready: 0.5, length: 1.7, free: 1.25, by: 'horn', bone: 'Head', reach: 1.75, arc: 60, marks: { hit: 0.3 }, speed: 3.2, travels: 0.3,
  wind(p, k, a) {
    p.y -= 0.2 * k;
    p.z -= 0.2 * k;
    p.up += 3 * k;
    p.spine({ arch: 14 * k });
    p.neck({ up: (-20 * M(a).bow - 0.7 * M(a).neck) * k }).head({ up: (-38 * M(a).bow - 0.5 * M(a).head) * k });
    p.ears({ back: 24 * k });
    p.tail({ up: -10 * k });
    p.shift('H', { ahead: 0.12 * k, out: 0.12 * k }).shift('F', { ahead: -0.05 * k, out: 0.04 * k });
  },
  strike(p, t, a) {
    BUTT.wind(p, 1 - ramp(t, 0.16, 0.36), a);
    const go = hold(t, 0.02, 0.26, 0.34, 0.95), up = hold(t, 0.22, 0.4, 0.5, 1.05), off = hold(t, 0.55, 0.8, 0.95, 1.6);
    p.z += 0.32 * go;
    p.y -= 0.08 * go + 0.03 * up + 0.08 * off;
    p.up += -5 * hold(t, 0.02, 0.2, 0.24, 0.36) + 7 * up;
    p.spine({ arch: -12 * up, twist: 6 * up });
    p.neck({ up: 26 * up, left: 8 * up }).head({ up: 20 * up, tilt: 16 * up });
    p.jaw(8 * hold(t, 0.3, 0.45, 0.8, 1.4));
    p.shift('FL', { ahead: 0.34 * go, up: 0.16 * hold(t, 0.03, 0.12, 0.13, 0.24), flex: 30 * hold(t, 0.03, 0.12, 0.13, 0.24) });
    p.shift('FR', { ahead: 0.18 * go, up: 0.12 * hold(t, 0.14, 0.2, 0.21, 0.32) + 0.05 * hold(t, 0.9, 1, 1.04, 1.16) });
    p.shift('H', { tip: 26 * hold(t, 0.06, 0.24, 0.4, 0.8) });
    p.x -= 0.06 * off;
    p.roll += 4 * off;
    p.ears({ back: 30 * hold(t, 0, 0.1, 0.8, 1.4) });
  },
};
/** The quick one of the same: a jab upward with the head turned. */
export const JAB: AttackDef = {
  label: 'Jab', weight: 'quick', ready: 0.4, length: 0.8, free: 0.45, by: 'horn', bone: 'Head', reach: 1.65, arc: 70, marks: { hit: 0.13 },
  wind(p, k, a) {
    p.z -= 0.08 * k;
    p.y += 0.03 * k;
    p.spine({ left: -13 * k });
    p.neck({ up: (-4 - 0.3 * M(a).neck) * k, left: -30 * k }).head({ up: -26 * k, left: -18 * k, tilt: -14 * k });
    p.ears({ back: 24 * k });
    p.tail({ up: 10 * k });
    p.shift('F', { out: 0.05 * k });
  },
  strike(p, t, a) {
    JAB.wind(p, 1 - ramp(t, 0, 0.13), a);
    const s = hold(t, 0.03, 0.15, 0.22, 0.72);
    p.z += 0.14 * s;
    p.up += 4 * s;
    p.spine({ left: 7 * s });
    p.neck({ up: 14 * s, left: 16 * s }).head({ up: 12 * s, left: 8 * s, tilt: 14 * s });
    p.shift('FL', { ahead: 0.14 * s, up: 0.08 * hold(t, 0.03, 0.09, 0.09, 0.16) });
    p.ears({ back: 26 * hold(t, 0, 0.05, 0.3, 0.7) });
  },
};
/** The heavy one of an animal with paws like shovels: up on the hind legs with one of them out to the side, and across. */
export const SWIPE: AttackDef = {
  label: 'Swipe with a paw', weight: 'heavy', ready: 0.55, length: 1.8, free: 1.35, by: 'claws', bone: 'LeftHand', reach: 1.7, arc: 150, marks: { hit: 0.2 },
  wind(p, k, a) {
    p.up += 20 * k;
    p.y -= 0.1 * k;
    p.z -= 0.18 * k;
    p.hips(6 * k);
    p.spine({ left: 14 * k, twist: 10 * k });
    p.neck({ up: (-10 - 0.5 * M(a).neck) * k, left: -8 * k }).head({ up: -6 * k });
    p.jaw(12 * k);
    p.ears({ back: 26 * k });
    p.shift('FL', { up: 0.75 * k, out: 0.42 * k, ahead: 0.12 * k, flex: 24 * k, splay: 30 * k });
    p.leg('FL', { flat: 1 - k });
    p.shift('H', { ahead: 0.06 * k, out: 0.05 * k });
  },
  strike(p, t, a) {
    const w = 1 - ramp(t, 0.04, 0.24), s = hold(t, 0.06, 0.24, 0.36, 1.05), off = hold(t, 0.4, 0.65, 0.85, 1.6);
    SWIPE.wind(p, w, a);
    p.leg('FL', { flat: ramp(t, 0.3, 0.5) });
    p.up += 5 * s;
    p.y -= 0.16 * off;
    p.z += 0.14 * s;
    p.spine({ left: -18 * s, twist: -14 * s });
    p.roll += 7 * s;
    p.neck({ left: 12 * s }).head({ left: 8 * s });
    p.shift('FL', { out: -0.42 * s, ahead: 0.36 * hold(t, 0.04, 0.18, 0.3, 0.9), up: 0.42 * hold(t, 0.02, 0.14, 0.24, 0.46) });
    p.x -= 0.1 * off;
    p.jaw(20 * hold(t, 0.02, 0.12, 0.3, 0.9));
    p.ears({ back: 26 * hold(t, 0, 0.1, 0.6, 1.3) });
  },
};
/** A big one: reared up as high as it goes, and down on both forefeet with all it weighs; the ground shakes round it. */
export const STAMP: AttackDef = {
  label: 'Rear up and stamp', weight: 'big', ready: 0.7, length: 2.3, free: 1.8, by: 'body', bone: 'LeftHand', reach: 2.2, arc: 360, marks: { slam: 0.3 },
  wind(p, k, a) {
    const f = frame(p), high = lerp(50, 62, f.leggy);
    p.up += high * k;
    p.y -= 0.02 * k;
    p.z -= 0.42 * k;
    p.hips(10 * k);
    p.spine({ arch: 6 * k });
    p.neck({ up: -0.35 * high * k }).head({ up: -0.5 * high * k });
    p.jaw(20 * k);
    p.ears({ back: 28 * k });
    p.tail({ up: -0.6 * high * k });
    p.shift('H', { ahead: 0.1 * k, out: 0.12 * k, splay: 12 * k });
    for (const id of ['FL', 'FR']) if (p.legs[id]) p.leg(id, { flat: 1 - k }), p.shift(id, { up: 1.25 * k, ahead: 0.12 * k, flex: 40 * k, out: 0.12 * k });
  },
  held(p, u) {
    for (const [id, s] of [['FL', 1], ['FR', -1]] as const) p.shift(id, { up: 0.09 * s * wave(u * 2), ahead: 0.05 * s * wave(u * 2 + 0.2) });
    p.x += 0.03 * wave(u);
    p.roll += 2 * wave(u);
  },
  strike(p, t, a) {
    STAMP.wind(p, keys(t, [[0, 1], [0.08, 1.06], [0.3, 0], [2.3, 0]]), a);
    const s = hold(t, 0.24, 0.36, 0.5, 1.2), off = hold(t, 0.6, 0.9, 1.1, 2.1);
    p.y -= 0.2 * s + 0.08 * off;
    p.up -= 9 * s;
    p.spine({ arch: 12 * s });
    p.shift('F', { out: 0.1 * s, ahead: 0.1 * s, splay: 14 * s });
    p.neck({ up: -16 * s - 8 * off }).head({ up: 10 * s });
    p.jaw(26 * hold(t, 0.1, 0.3, 0.6, 1.2) + 10 * off);
    p.ears({ back: 30 * hold(t, 0, 0.1, 0.8, 1.6) });
    p.y += 0.03 * ring(t - 0.32, 5, 0.4) * ramp(t, 0.32, 0.36);
    p.breathe(t * 2, 1.4 * off);
  },
};
/** The heavy one for whoever stands behind it: it looks round at them over its shoulder, its weight goes onto the forelegs, and both hind feet are there. */
export const KICK: AttackDef = {
  label: 'Kick out behind', weight: 'heavy', ready: 0.6, length: 1.9, free: 1.4, by: 'hoof', bone: 'LeftToe', reach: 1.7, arc: 70, to: 180, marks: { hit: 0.24, land: 0.6 },
  wind(p, k, a) {
    p.z += 0.14 * k;
    p.y -= 0.07 * k * frame(p).room;
    p.up -= 3 * k;
    p.spine({ left: 18 * k, arch: 8 * k });
    p.neck({ left: 48 * k, up: -0.4 * M(a).neck * k }).head({ left: 32 * k, up: 4 * k, tilt: -8 * k });
    p.jaw(5 * k);
    p.ears({ back: 34 * k });
    p.tail({ up: 26 * k, left: -14 * k });
    p.shift('F', { ahead: 0.06 * k, out: 0.09 * k, splay: 8 * k }).shift('H', { ahead: 0.16 * k });
  },
  held(p, u) {
    // (one hind foot and then the other: it feels for its distance)
    const l = hold(u, 0.1, 0.18, 0.2, 0.3), r = hold(u, 0.55, 0.63, 0.65, 0.75);
    p.shift('HL', { up: 0.09 * l, flex: 22 * l, tip: 14 * l }).shift('HR', { up: 0.09 * r, flex: 22 * r, tip: 14 * r });
    p.x += 0.03 * (r - l);
    p.roll += 1.5 * (l - r);
  },
  strike(p, t, a) {
    this.wind(p, 1 - ramp(t, 0.02, 0.3), a);
    const up = hold(t, 0.03, 0.22, 0.3, 0.6), out = hold(t, 0.1, 0.24, 0.31, 0.5), sit = hold(t, 0.55, 0.68, 0.85, 1.7);
    p.up -= 17 * up - 3 * sit;
    p.y += 0.05 * up - 0.13 * sit * frame(p).room;
    p.z += 0.06 * up;
    p.spine({ arch: -12 * up + 12 * sit });
    p.neck({ up: 14 * up - 12 * sit }).head({ up: 6 * up + 4 * sit });
    for (const [id, d] of [['HL', 0], ['HR', 0.025]] as const) {
      const o = hold(t - d, 0.1, 0.24, 0.31, 0.5), l = hold(t - d, 0.04, 0.16, 0.36, 0.6);
      p.shift(id, { ahead: -0.92 * o + 0.1 * l * (1 - o), up: 0.62 * l, tip: 46 * o, flex: 20 * l * (1 - o) }).leg(id, { flat: 1 - l });
    }
    p.jaw(16 * hold(t, 0.08, 0.2, 0.4, 0.9) + 8 * sit);
    p.ears({ back: 36 * hold(t, 0, 0.05, 0.6, 1.3) });
    p.tail({ up: 30 * out });
    p.breathe(t * 2, 1.2 * sit);
  },
};
/** A big one: the head turned as far to one side as it goes, and swung across everything before it. */
export const SWEEP: AttackDef = {
  label: 'Sweep with the head', weight: 'big', ready: 0.7, length: 2.3, free: 1.75, by: 'horn', bone: 'Head', reach: 1.9, arc: 160, marks: { hit: 0.26 },
  wind(p, k, a) {
    p.x += 0.1 * k;
    p.z -= 0.1 * k;
    p.y -= 0.1 * k * frame(p).room;
    p.up -= 4 * k;
    p.roll += 5 * k;
    p.spine({ left: 26 * k, twist: 6 * k });
    p.neck({ left: 54 * k, up: (-10 * M(a).bow - 0.6 * M(a).neck) * k }).head({ left: 34 * k, tilt: 16 * k, up: -0.4 * M(a).head * k });
    p.jaw(8 * k);
    p.ears({ back: 30 * k });
    p.tail({ up: 10 * k, left: -30 * k });
    p.shift('FR', { out: 0.2 * k, ahead: 0.16 * k, splay: 10 * k }).shift('FL', { out: 0.1 * k, ahead: -0.04 * k }).shift('H', { out: 0.08 * k });
  },
  strike(p, t, a) {
    const s = keys(t, [[0, 1], [0.08, 1.05], [0.42, -0.92], [0.6, -0.78], [1.05, -0.62], [1.9, 0], [2.3, 0]]), low = hold(t, 0.1, 0.24, 0.34, 0.7), off = hold(t, 0.4, 0.75, 1, 2);
    this.wind(p, Math.max(0, s), a);
    const o = Math.max(0, -s);
    p.x -= 0.13 * o;
    p.z += 0.12 * low;
    p.y -= (0.08 * low + 0.1 * off) * frame(p).room;
    p.roll -= 7 * o;
    p.spine({ left: -24 * o, twist: -8 * o });
    p.neck({ left: -50 * o, up: -14 * M(a).bow * low - 8 * off }).head({ left: -30 * o, tilt: -18 * o, up: 8 * low });
    p.shift('FL', { out: 0.24 * o, ahead: 0.12 * o, up: 0.12 * hold(t, 0.24, 0.34, 0.36, 0.48) + 0.08 * hold(t, 1.5, 1.65, 1.67, 1.85), splay: 10 * o });
    p.jaw(18 * low + 10 * off);
    p.ears({ back: 30 * hold(t, 0, 0.1, 0.8, 1.6) });
    p.tail({ left: 26 * o });
    p.breathe(t * 2, 1.4 * off);
  },
};
/** Something sent out of the mouth: the head goes up and back with the throat full, and is thrown at whoever it is for. */
export const SPIT: AttackDef = {
  label: 'Spit', weight: 'heavy', ready: 0.5, length: 1.3, free: 0.9, by: 'thrown', bone: 'Head', reach: 0, arc: 0, marks: { launch: 0.14 },
  wind(p, k) {
    p.z -= 0.18 * k;
    p.up += 9 * k;
    p.spine({ arch: 10 * k });
    p.neck({ up: 34 * k }).head({ up: 8 * k });
    p.ears({ back: 22 * k });
    p.tail({ up: 8 * k });
    p.shift('F', { out: 0.05 * k });
  },
  held(p, u) {
    // (it works in its throat)
    p.head({ up: 5 * wave(u * 3) }).neck({ up: 2 * wave(u * 3 + 0.2) });
    p.jaw(4 + 4 * wave(u * 3 + 0.4));
  },
  strike(p, t, a) {
    SPIT.wind(p, 1 - ramp(t, 0, 0.13), a);
    const s = hold(t, 0.03, 0.15, 0.28, 1);
    p.z += 0.18 * s;
    p.up -= 5 * s;
    p.neck({ up: -(18 + 0.5 * M(a).neck) * s }).head({ up: 16 * s });
    p.jaw(38 * hold(t, 0.05, 0.12, 0.26, 0.5));
    p.shift('FL', { ahead: 0.14 * s, up: 0.07 * hold(t, 0.03, 0.09, 0.09, 0.16) });
    p.ears({ back: 24 * hold(t, 0, 0.05, 0.4, 1) });
    p.blink(hold(t, 0.06, 0.12, 0.2, 0.32));
  },
};

/** Every attack there is on four legs, by its name. */
export const ATTACKS = { Bite: BITE, Lunge: LUNGE, Leap: LEAP, Charge: CHARGE, Butt: BUTT, Jab: JAB, Swipe: SWIPE, Stamp: STAMP, Spit: SPIT, Kick: KICK, Sweep: SWEEP } as const satisfies Record<string, AttackDef>;
export type AttackName = keyof typeof ATTACKS;
/** What an animal fights with, in place of `Bite` and `Lunge`, which all of the plan have; `by` is what lands of one that has horns (`horn`), if it is something else. */
export function fights(names: AttackName[], by?: string): Record<string, AnimalClip | null> {
  const out: Record<string, AnimalClip | null> = {};
  for (const n of ['Bite', 'Lunge'] as const) if (!names.includes(n)) for (const part of ['Ready', 'Hold', 'Strike']) out[n + part] = null;
  for (const n of names) { const d: AttackDef = ATTACKS[n]; Object.assign(out, attack(n, by && d.by === 'horn' ? { ...d, by } : d), n === 'Charge' ? CHARGES : {}); }
  return out;
}

/** The leg that is hurt: the right foreleg, or on two legs the right one. */
const LAME = (p: APose): string => (p.legs.FR ? 'FR' : p.legs.R ? 'R' : 'HR');
/** It does not carry: `k` of the way off the ground, folded under it. */
const spared = (p: APose, k: number): void => { const id = LAME(p); if (p.legs[id]) p.leg(id, { flat: 1 - k }), p.shift(id, { up: 0.3 * k, ahead: 0.06 * k, flex: 46 * k }); };
/** Its steps made so much shorter and lower. */
const shorter = (p: APose, much: number): void => { for (const id in p.legs) { const l = p.legs[id]; (l.ahead *= much), (l.up *= 0.35 + 0.65 * much), (l.tip *= much * much); } };
/** The run it comes out of, or goes into, `k` of the way over how it is now. */
const running = (p: APose, a: ClipContext, u: number, k: number): void => { if (k > 0) { const q = new APose(p.skel); a.own('Run', q, u), p.toward(q, k); } };

/** All else a fight needs. */
export const FIGHTING: Record<string, AnimalClip> = {
  ...attack('Bite', BITE),
  ...attack('Lunge', LUNGE),
  ThreatenHold: clip('Threaten, for as long as it takes', 'fight', 4.2, true, (p, t, u, a) => {
    // stiff on its legs, the head low before the shoulders; now and then a foot is set down harder than it need be
    const step = hold(t, 2.3, 2.5, 2.52, 2.62), after = ramp(t, 2.3, 2.6) * (1 - ramp(t, 3.4, 4));
    carried(p, a);
    p.y += 0.015;
    p.up -= 5;
    p.z += 0.03 * after;
    p.spine({ arch: 12, left: 4 * wave(u) });
    p.neck({ up: -M(a).neck - 46 * M(a).bow, left: 9 * wave(u) }).head({ up: 40 + 0.9 * wave(t * 10), left: 5 * wave(u + 0.06) });
    p.jaw(15 + 6 * wave(u * 3) + 2 * wave(t * 10));
    p.shift('F', { out: 0.05 }).shift('FL', { ahead: 0.1 * after, up: 0.12 * step, flex: 24 * step });
    p.ears({ back: 38 });
    p.tail({ up: 24, wave: 4, left: 7 * wave(u * 3), at: u * 3 });
    p.blink(0.22);
    p.breathe(u * 6, 1.2);
  }),
  Guard: clip('Stand over something', 'fight', 4, true, (p, t, u, a) => {
    // broad and low, the weight between all four, and the head from one side to the other: nobody gets by
    carried(p, a);
    p.y -= 0.26 * frame(p).room;
    p.shift('*', { out: 0.19, splay: 12 }).shift('F', { ahead: 0.1 }).shift('H', { ahead: -0.1 });
    p.x += 0.05 * wave(u);
    p.roll -= 2 * wave(u);
    p.spine({ arch: 5, left: 7 * wave(u + 0.04) });
    p.neck({ up: -M(a).neck - 20, left: 17 * wave(u + 0.04) }).head({ up: 18, left: 12 * wave(u + 0.08) });
    p.jaw(7 + 5 * hold(t, 1.2, 1.4, 1.9, 2.2));
    p.ears({ back: 14 + 10 * hold(t, 1.1, 1.3, 2, 2.3) });
    p.tail({ up: 6, left: 8 * wave(u * 2), at: u * 2, wave: 3 });
    p.breathe(u * 5);
    p.blink(blinks(t, 0.7, 3));
  }),
  StepLeft: clip('Step aside, left', 'move', 'walk', true, (p, _t, u, a) => aside(p, u, a, 1), { heading: 90, speed: 0.62 }),
  StepRight: clip('Step aside, right', 'move', 'walk', true, (p, _t, u, a) => aside(p, u, a, -1), { heading: -90, speed: 0.62 }),
  Flee: clip('Run away', 'move', 'gallop', true, (p, t, u, a) => {
    // flat to the ground, the tail between its legs; and once in six strides a look at who is behind
    const see = hold(t, 0.34, 0.46, 0.56, 0.7);
    a.own('Run', p, 6 * t);
    p.y -= 0.1 * frame(p).room;
    p.up -= 3;
    p.neck({ up: -M(a).neck - 26 + 12 * see, left: 46 * see }).head({ up: 16 - 6 * see, left: 34 * see });
    p.spine({ left: 7 * see });
    p.level(0.6);
    p.tail({ up: -46 * M(a).bow - M(a).tailRun, curl: -34 * M(a).bow, dip: 5, at: u });
    p.ears({ back: 48, out: 10 });
    p.look(18 * see);
    p.jaw(12);
  }, { strides: 6, like: 'Run' }),

  SpringBack: clip('Spring back out of reach', 'fight', 0.95, false, (p, t, _u, a) => {
    // down over its forelegs, off them and away, and onto the hind legs first; whatever the trunk does, the face stays on whoever it bit
    const v = clamp((t - 0.12) / 0.3, 0, 1), rise = 4 * v * (1 - v), sink = hold(t, 0, 0.09, 0.11, 0.2), air = hold(t, 0.11, 0.19, 0.34, 0.43), land = hold(t, 0.38, 0.52, 0.58, 0.92), f = frame(p);
    carried(p, a);
    p.y += 0.16 * rise - (0.2 * sink + 0.24 * land) * f.room;
    p.z += 0.12 * sink - 0.16 * air - 0.14 * land;
    p.up += keys(t, [[0, 0], [0.09, -9], [0.22, 17], [0.4, 11], [0.55, -3], [0.95, 0]]);
    p.spine({ arch: 14 * sink + 12 * air + 14 * land });
    p.neck({ up: -(24 * M(a).bow + 0.5 * M(a).neck) * Math.max(air, 0.8 * land) }).level(1);
    p.jaw(12 * hold(t, 0, 0.1, 0.5, 0.9));
    for (const [id, d] of [['FL', 0], ['FR', 0.025]] as const) p.shift(id, { up: 0.16 * rise + 0.34 * hold(t - d, 0.11, 0.24, 0.32, 0.47), ahead: 0.34 * hold(t - d, 0.08, 0.17, 0.21, 0.36) + 0.2 * hold(t - d, 0.3, 0.46, 0.56, 0.9), flex: 46 * hold(t - d, 0.15, 0.26, 0.32, 0.46), out: 0.07 * land });
    for (const [id, d] of [['HL', 0], ['HR', 0.03]] as const) p.shift(id, { up: 0.16 * rise + 0.13 * hold(t - d, 0.12, 0.2, 0.27, 0.4), ahead: 0.24 * sink - 0.36 * hold(t - d, 0.14, 0.3, 0.42, 0.85), out: 0.08 * land, flex: 22 * hold(t - d, 0.12, 0.2, 0.26, 0.38) });
    p.leg('*', { flat: 1 - hold(t, 0.1, 0.16, 0.36, 0.44) });
    p.ears({ back: 24 * hold(t, 0, 0.08, 0.6, 0.95) });
    p.tail({ up: 14 * air - 8 * land });
  }, { into: 'Idle', marks: { leap: 0.12, land: 0.42 }, tempo: false, speed: 8.5, heading: 180, travels: 0.42 }),
  Dazed: clip('Stand dazed', 'fight', 3.4, true, (p, _t, u, a) => dazed(p, u, a), { tempo: false }),
  Stagger: clip('Reel from a blow', 'fight', 1.15, false, (p, t, _u, a) => {
    carried(p, a);
    // thrown back over its hind legs, a foot out to catch it, the other after; the head comes last
    const k = keys(t, [[0, 0], [0.1, 1], [0.32, 0.8], [0.62, 0.25], [0.85, -0.08], [1.15, 0]]), b = keys(t, [[0, 0], [0.3, 0], [0.52, 1], [0.9, 0.1], [1.15, 0]]);
    p.x -= 0.16 * k - 0.08 * b;
    p.z -= 0.2 * k;
    p.y -= (0.14 * k + 0.1 * b) * frame(p).room;
    p.up += 6 * k;
    p.roll += 12 * k - 7 * b;
    p.spine({ left: 16 * k - 8 * b, arch: 10 * k });
    p.neck({ up: 16 * k - 14 * b, left: 20 * k - 12 * b }).head({ up: 6 * k, tilt: 18 * k - 12 * b, left: 8 * wave(t * 3.2) * hold(t, 0.4, 0.55, 0.8, 1.1) });
    p.jaw(22 * hold(t, 0, 0.08, 0.4, 0.8));
    p.shift('FR', { out: 0.24 * hold(t, 0.04, 0.2, 0.6, 1.05), ahead: -0.1 * hold(t, 0.04, 0.2, 0.6, 1.05), up: 0.14 * hold(t, 0.04, 0.11, 0.12, 0.2) + 0.07 * hold(t, 0.78, 0.88, 0.9, 1.04) });
    p.shift('HR', { out: 0.2 * hold(t, 0.12, 0.28, 0.6, 1.05), ahead: -0.2 * hold(t, 0.12, 0.28, 0.6, 1.05), up: 0.12 * hold(t, 0.12, 0.19, 0.2, 0.29) + 0.06 * hold(t, 0.8, 0.9, 0.92, 1.05) });
    p.shift('FL', { ahead: -0.12 * hold(t, 0.3, 0.44, 0.6, 1), up: 0.1 * hold(t, 0.3, 0.36, 0.37, 0.45) });
    p.shift('HL', { ahead: -0.14 * hold(t, 0.38, 0.52, 0.6, 1), up: 0.1 * hold(t, 0.38, 0.44, 0.45, 0.53) });
    p.ears({ back: 36 * hold(t, 0, 0.08, 0.6, 1.1) });
    p.tail({ up: -26 * k, left: 16 * b });
    p.blink(hold(t, 0, 0.05, 0.22, 0.4));
  }, { into: 'Idle', marks: { struck: 0 } }),
  KnockedDown: clip('Knocked off its feet', 'fight', 2, false, (p, t, _u, a) => {
    carried(p, a);
    // on its side in under half a second, the legs thrown up; it slides, kicks itself round and has its belly under it: as `Lie`, and `GetUp` from there
    const k = keys(t, [[0, 0], [0.12, 0.2], [0.44, 1.03], [0.54, 0.98], [0.8, 1]]), up = 4 * clamp(t / 0.44, 0, 1) * (1 - clamp(t / 0.44, 0, 1)), l = ramp(t, 0.75, 1.45), kick = hold(t, 0.4, 0.5, 0.95, 1.2);
    p.y += 0.14 * up * frame(p).leggy;
    p.x -= 0.2 * ramp(t, 0, 0.35) * (1 - ramp(t, 0.9, 1.6));
    down(p, Math.max(0, k));
    // (on the ground from when it comes down, on its side, its back or its belly)
    p.lie = t < 0.46 ? smoothstep(0.06, 0.46, t) : 1;
    // (a leg that is under it holds it off the ground a little as it rolls over)
    p.sink = 0.02 - (0.18 / M(a).bow) * ramp(t, 0.05, 0.34);
    for (const [id, d] of [['FL', 0], ['FR', 0.2], ['HL', 0.45], ['HR', 0.7]] as const) {
      const leg = p.legs[id];
      if (leg?.joints) leg.joints = leg.joints.map((j, i) => j + (i < 2 ? 24 : -12) * wave(t * 2.6 + d) * kick);
    }
    // (the rest is how it lies down anyway, come upon from its side)
    if (l > 0) {
      const q = new APose(p.skel);
      a.own('LieDown', q, lerp(0.92, 0.9999, ramp(t, 0.8, 2)));
      p.toward(q, l);
      p.sink -= lerp(0.04, 0.2, frame(p).leggy) * hold(t, 0.75, 1, 1.15, 1.5);
      // (the legs drawn in under it as it comes over)
      for (const [id, js] of [['FL', [40, 60, -70, -40]], ['FR', [40, 60, -70, -40]], ['HL', [40, -80, 60, -30]], ['HR', [40, -80, 60, -30]]] as const) {
        const g = p.legs[id], o = q.legs[id], k = ramp(t, 0.72, 0.98), on = ramp(t, 1.05, 1.45);
        if (g) (g.free = lerp(1, o.free, on)), (g.joints = js.map((j, i) => lerp(lerp(g.joints[i] ?? 0, j, k), o.free > 0 ? o.joints[i] ?? 0 : j, on)));
      }
    }
    p.spine({ left: -12 * hold(t, 0, 0.15, 0.3, 0.8), arch: 10 * hold(t, 0.7, 1, 1.2, 1.6) });
    p.neck({ up: 18 * hold(t, 0, 0.12, 0.2, 0.4) - 20 * hold(t, 0.28, 0.42, 0.7, 1), left: 26 * hold(t, 0.6, 0.9, 1.1, 1.5) }).head({ tilt: 16 * hold(t, 0.05, 0.2, 0.3, 0.6) });
    p.jaw(20 * hold(t, 0, 0.1, 0.5, 1));
    p.ears({ back: 34 * hold(t, 0, 0.1, 1, 1.6) });
    p.blink(hold(t, 0.26, 0.34, 0.5, 0.75));
  }, { into: 'Lie', marks: { struck: 0, fall: 0.42 } }),
  Held: clip('Held fast, and pulling', 'fight', 2.2, true, (p, t, u, a) => {
    carried(p, a);
    // back on its haunches against what holds it, a jerk to one side and to the other
    const j = hold(t, 0.1, 0.26, 0.4, 0.7) - hold(t, 1.15, 1.31, 1.45, 1.75), pull = Math.abs(j);
    p.y -= (0.18 + 0.05 * pull) * frame(p).room;
    p.z -= (0.2 + 0.1 * pull) * frame(p).room;
    p.up += (7 - 3 * pull) * frame(p).room;
    p.x += 0.05 * j;
    p.roll -= 5 * j;
    p.spine({ arch: 10, left: 13 * j });
    p.neck({ up: -M(a).neck - 6 + 8 * pull, left: 26 * j }).head({ up: 8 - 6 * pull, tilt: -20 * j, left: 10 * j });
    p.jaw(12 + 14 * pull);
    p.shift('F', { ahead: 0.24, out: 0.08 }).shift('H', { ahead: 0.14, out: 0.07 });
    p.shift('FL', { up: 0.07 * hold(t, 0.55, 0.68, 0.7, 0.84) }).shift('FR', { up: 0.07 * hold(t, 1.6, 1.73, 1.75, 1.89) });
    p.ears({ back: 36 });
    p.tail({ up: -14, left: -18 * j });
    p.breathe(u * 4, 1.4);
  }),
  DieRunning: clip('Fall dead out of a run', 'fight', 2, false, (p, t, _u, a) => {
    // the forelegs go from under it at full stretch: the chest on the ground, the hind end over and round, and it slides until it lies
    const run = 1 - ramp(t, 0.1, 0.26), k = keys(t, [[0.26, 0], [0.62, 1.05], [0.8, 0.97], [1, 1]]), chest = hold(t, 0.12, 0.32, 0.38, 0.72);
    carried(p, a);
    running(p, a, t / a.lasts('Run'), run);
    p.y -= 0.42 * chest;
    p.up -= 26 * lerp(0.6, 1, M(a).bow) * chest;
    p.shift('F', { ahead: -0.6 * chest, up: 0.05 * chest, flex: 40 * chest });
    p.leg('F', { flat: 1 - 0.3 * chest });
    p.shift('H', { up: lerp(0.62, 0.42, frame(p).leggy) * hold(t, 0.12, 0.3, 0.42, 0.62), ahead: -0.2 * chest });
    down(p, Math.max(0, k));
    // (the chest slides on the ground from when it comes down on it)
    p.lie = smoothstep(0.14, 0.4, t);
    p.sink = 0.02 - (0.22 * hold(t, 0.2, 0.42, 0.6, 0.85) + 0.05 * hold(t, 0.7, 0.9, 1.5, 1.8)) / M(a).bow;
    p.spine({ arch: 16 * chest, left: -14 * hold(t, 0.4, 0.6, 0.8, 1.3) });
    p.neck({ up: 30 * chest - (M(a).neck + 16) * ramp(t, 0.45, 1), left: 18 * hold(t, 0.35, 0.55, 0.7, 1.2) }).head({ up: 6 * chest - 10 * ramp(t, 0.6, 1.1), tilt: 7 * ring(t - 0.75, 2.2, 0.6) * ramp(t, 0.72, 0.78) });
    p.jaw(8 * run + 12 * ramp(t, 0.1, 0.4) * (1 - run));
    p.tail({ up: 22 * chest - M(a).tail * ramp(t, 0.6, 1.2) });
    p.ears({ back: 26 * run + 16 * ramp(t, 0.6, 1.2) });
    p.blink(ramp(t, 0.8, 1.3));
    // (and lies at last as it lies whenever it is dead)
    if (t > 0.7) {
      const q = new APose(p.skel), d = ramp(t, 0.7, 1.3);
      a.own('Dead', q, 0);
      // (where its legs go another way for that, they go over the ground and not through it)
      let far = 0;
      for (const id of ['HL', 'HR']) p.legs[id]?.joints.forEach((j, i) => (far = Math.max(far, Math.abs(j - (q.legs[id].joints[i] ?? 0)))));
      p.toward(q, d);
      p.sink -= 0.28 * Math.min(1, far / 30) * 4 * d * (1 - d);
    }
  }, { into: 'Dead', marks: { fall: 0.32 }, speed: 'Run', travels: 0.75, tempo: false }),

  // how it goes about when it is hurt: played by themselves in place of `Idle`, `Walk` and `Run` once a game says so
  IdleHurt: clip('Stand, and breathe hard', 'stand', 6, true, (p, t, u, a) => {
    const n = Math.max(2, Math.round(a.length / 0.75));
    a.own('Idle', p, u);
    p.y -= 0.03;
    p.breathe(u * n, 2.6);
    p.shift('F', { out: 0.05 });
    p.neck({ up: -10 - 0.3 * M(a).neck + 2.5 * wave(u * n) }).head({ up: 4 - 1.5 * wave(u * n) });
    p.jaw(11 + 4 * wave(u * n + 0.1));
    p.ears({ back: 18 });
    p.tail({ up: -12 });
  }, { like: 'Idle' }),
  IdleBadly: clip('Stand, badly hurt', 'stand', 6, true, (p, t, u, a) => {
    // on three legs, low, and not quite steady on them
    const n = Math.max(2, Math.round(a.length / 0.7)), s = u * 6, slip = hold(s, 3.1, 3.3, 3.45, 4), low = frame(p).room;
    a.own('Idle', p, u);
    p.y -= (0.13 + 0.05 * slip) * low;
    p.up -= 3 + 3 * slip;
    p.x += 0.05 + 0.02 * wave(u);
    p.roll -= 3 + 1.4 * wave(u) - 3 * slip;
    p.breathe(u * n, 2.4);
    spared(p, 0.75);
    p.shift('FL', { out: 0.04 }).shift('H', { ahead: 0.1 * low, out: 0.06 });
    p.spine({ arch: 9 });
    p.neck({ up: -24 * M(a).bow - 0.7 * M(a).neck - 8 * slip + 2 * wave(u * n) }).head({ up: 8, tilt: 3 * wave(u) });
    p.jaw(13 + 4 * wave(u * n + 0.1));
    p.ears({ back: 26, out: 12 });
    p.tail({ up: -26 * M(a).bow - 0.6 * M(a).tail });
    p.blink(0.25);
  }, { like: 'Idle' }),
  WalkBadly: clip('Limp', 'move', 'walk', true, (p, t, u, a) => {
    // the bad foot is down for a moment only, and the head goes up to take the weight off it, and down again with the good one
    const id = LAME(p), at = (u - (a.gaits.walk.beats[id] ?? 0.75) + 2) % 1, bad = hold(at, 0, 0.1, 0.22, 0.4) + hold(at - 1, -0.02, 0, 0, 0.1);
    a.own('Walk', p, t);
    shorter(p, 0.62);
    p.shift(id, { up: 0.13 * (1 - hold(at, -0.02, 0.06, 0.26, 0.42)), flex: 34 * (1 - hold(at, -0.02, 0.08, 0.26, 0.44)), tip: 18 });
    p.y -= (0.1 + 0.035 * (1 - bad)) * frame(p).room;
    p.up += 5 * bad - 4;
    p.x += 0.035;
    p.roll -= 3 * (1 - bad);
    p.spine({ arch: 9 });
    p.neck({ up: -22 * M(a).bow - 0.7 * M(a).neck + 15 * bad }).head({ up: 8 - 4 * bad });
    p.jaw(10);
    p.ears({ back: 24, out: 10 });
    p.tail({ up: -26 - 0.6 * M(a).tail, wave: 3, at: u });
    p.blink(0.2);
  }, { speed: 0.62, like: 'Walk' }),
  RunBadly: clip('Run on three legs', 'move', 'gallop', true, (p, t, u, a) => {
    // (the leg that is hurt is carried, and goes with the shoulder)
    a.own('Run', p, t);
    shorter(p, 0.75);
    const l = p.legs[LAME(p)];
    if (p.legs.FR) (l.ahead *= 0.3), (l.up = Math.max(l.up, 0.34 + 0.05 * wave(u))), (l.flat = 0), (l.tip = 0), (l.flex = 62), (l.curl = 30);
    p.y -= 0.08 * frame(p).room;
    p.x += 0.05;
    p.roll -= 4;
    p.neck({ up: -8 - 0.5 * M(a).neck + 12 * wave(u - (a.gaits.gallop.beats.FL ?? 0.24) + 0.3) }).head({ up: 6 });
    p.level(0.4);
    p.jaw(12);
    p.ears({ back: 32 });
    p.tail({ up: -6 - 0.5 * M(a).tailRun, dip: 4, at: u });
  }, { speed: 0.75, like: 'Run' }),
};
/** Sideways with the chest and the eyes on whoever it circles: the feet pass each other, and the trunk is bent round that one. */
function aside(p: APose, u: number, a: ClipContext, way: 1 | -1): void {
  carried(p, a);
  stride(p, { ...a.gaits.walk, bend: 1.5 }, u, { much: 0.62, side: way });
  p.y -= 0.07;
  p.spine({ left: -6 * way });
  p.neck({ up: -10 - 0.5 * M(a).neck, left: -8 * way }).head({ up: 6, left: -4 * way });
  p.level(0.6);
  p.ears({ back: 12 });
  p.tail({ up: 6, wave: 4, at: u });
}
