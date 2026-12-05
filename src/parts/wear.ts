import { DEG } from '../core/math';
import { Tube } from '../core/tube';
import { armGap, BARE, legGap, shinGap, strap } from './gear';
import { Ctx, registerPart } from './types';
import { FRONT, patch, Stroke, strokes, topEase, topLayer } from './util';

/**
 * Wear and tear: the mends a hard life leaves on an outfit. Patches sewn on
 * with thread that does not match, rips stitched shut, tape wound round
 * whatever is coming apart. Like gear, each piece measures what is worn under
 * it. Where there is no cloth the same mends go on the skin (a plaster, a
 * stitched cut, a bandage); nothing is put on plate, or where strapped gear
 * already has the place.
 */

export type Gap = (theta: number, t: number) => number;

/** Thread: a row of short stitches. */
export function ticks(c: Ctx, thread: string, tube: Tube, gap: Gap, list: Stroke[]): void {
  strokes(c, thread, tube, (th, t) => gap(th, t) + 0.0012, list, { taper: false, width: 0.0012, n: 2 });
}

/** A patch sewn on with big stitches all round. `w` is its width in radians, `h` its height in metres. */
export function sewnPatch(c: Ctx, cloth: string, thread: string, tube: Tube, t: number, theta: number, w: number, h: number, r: number, gap: Gap): void {
  const L = tube.length;
  const t0 = t - h / 2 / L, t1 = t + h / 2 / L;
  const a0 = theta - w / 2, a1 = theta + w / 2;
  patch(c, cloth, tube, t0, t1, a0, a1, (_k, th, tt) => gap(th, tt), 0.0026, 4);
  const top = (th: number, tt: number) => gap(th, tt) + 0.0022;
  const e = 0.0055 / L;
  const ea = 0.0055 / r;
  const list: Stroke[] = [];
  const nw = Math.max(3, Math.round((w * r) / 0.013));
  const nh = Math.max(3, Math.round(h / 0.013));
  // stitches straddle the edge, each a little askew
  for (let i = 0; i < nw; i++) {
    const a = a0 + ((i + 0.5) / nw) * (a1 - a0);
    const sk = (i % 2 ? 0.25 : -0.2) * ea;
    list.push([t0 - e, t0 + e * 0.7, a - sk, a + sk], [t1 - e * 0.7, t1 + e, a + sk, a - sk]);
  }
  for (let i = 0; i < nh; i++) {
    const tt = t0 + ((i + 0.5) / nh) * (t1 - t0);
    const sk = (i % 2 ? 0.25 : -0.2) * e;
    list.push([tt - sk, tt + sk, a0 - ea, a0 + ea * 0.7], [tt + sk, tt - sk, a1 - ea * 0.7, a1 + ea]);
  }
  ticks(c, thread, tube, top, list);
}

/** A rip stitched shut: the line of the tear, and cross stitches pulling it closed. It runs from (t0, a0) to (t1, a1). */
export function mend(c: Ctx, tear: string, thread: string, tube: Tube, t0: number, a0: number, t1: number, a1: number, r: number, gap: Gap): void {
  const L = tube.length;
  const len = Math.hypot((t1 - t0) * L, (a1 - a0) * r);
  strokes(c, tear, tube, (th, t) => gap(th, t) + 0.0004, [[t0, t1, a0, a1]], { taper: true, width: 0.0019 });
  const n = Math.max(3, Math.round(len / 0.012));
  // across the tear: turn its direction a quarter
  const ux = ((t1 - t0) * L) / len, ua = ((a1 - a0) * r) / len;
  const list: Stroke[] = [];
  for (let i = 0; i < n; i++) {
    const f = (i + 0.5) / n;
    const t = t0 + (t1 - t0) * f, a = a0 + (a1 - a0) * f;
    const s = 0.0062 * (i % 2 ? 1 : 0.8);
    const lean = (i % 2 ? 0.3 : -0.25) * s;
    list.push([t + (-ua * s + ux * lean) / L, t + (ua * s + ux * lean) / L, a + (ux * s) / r, a - (ux * s) / r]);
  }
  ticks(c, thread, tube, gap, list);
}

/** Tape wound round a limb: a few turns, none quite on top of the last. */
export function taped(c: Ctx, channel: string, tube: Tube, t: number, gap: number, turns = 2, width = 0.024): void {
  const L = tube.length;
  for (let i = 0; i < turns; i++) {
    const tc = t + ((i - (turns - 1) / 2) * width * 0.8) / L;
    strap(c, channel, tube, tc - width / 2 / L, tc + width / 2 / L, gap + i * 0.0009, 0.0022);
  }
}

export function free(c: Ctx): { armsFree: boolean; kneesFree: boolean; thighsFree: boolean } {
  const legs = c.worn.legs?.id;
  return { armsFree: !c.worn.arms, kneesFree: !legs || legs === 'thighrig', thighsFree: !legs || !['thighrig', 'scavenger'].includes(legs) };
}

/** Where a mend can go: gaps over the worn clothes or the bare skin, or null where plate or strapped gear has the place. */
export function cloth(c: Ctx): { torso: Gap | null; thigh: Gap | null; shin: Gap | null; upper: Gap | null; fore: Gap | null } {
  const top = c.worn.top;
  const bottom = c.worn.bottom;
  const armour = c.has('top', 'armor');
  const plate = bottom?.id === 'plate';
  const ease = topEase(c);
  const tl = topLayer(c);
  const skirted = c.has('top', 'skirted');
  const k = (g: number): Gap => () => g;
  // gear already strapped to a limb has the place
  const { armsFree, kneesFree, thighsFree } = free(c);
  // sewn flat into cloth; on bare skin it has to clear the muscle
  const lie = (g: number) => (g > BARE ? g - 0.0012 : g);
  return {
    torso: armour ? null : top && top.id !== 'crop' ? (th, t) => tl + ease(th, t) + 0.0035 : k(BARE + 0.001),
    thigh: plate || skirted || !thighsFree ? null : k(lie(legGap(c))),
    shin: plate || !kneesFree ? null : k(lie(legGap(c, true))),
    upper: armour || !armsFree ? null : k(lie(armGap(c))),
    fore: armour || !armsFree ? null : k(lie(armGap(c, true))),
  };
}

export const PATCH_A = { label: 'Patches', color: '#8a6b47', kind: 'cloth' } as const;
export const PATCH_B = { label: 'Odd patch', color: '#58707c', kind: 'denim' } as const;
export const THREAD = { label: 'Thread', color: '#b4502c', kind: 'cloth' } as const;
export const TEAR = { label: 'Tears', color: '#1b1613', kind: 'felt' } as const;
export const TAPE = { label: 'Tape', color: '#a9adb0', kind: 'plastic' } as const;

export function patches(c: Ctx, few = false): void {
  const g = cloth(c);
  const leg = c.t.legL;
  const arm = c.t.armL;
  const torso = c.t.torso;
  if (g.shin || g.thigh) {
    // the left knee went first
    if (g.shin) sewnPatch(c, 'main', 'thread', c.tube('leg', 'L'), leg.m('knee', 0.012), 90 * DEG, 1.5, 0.105, 0.058, g.shin);
    if (g.thigh) sewnPatch(c, 'odd', 'thread', c.tube('leg', 'R'), leg.m('hip', 0.2), 132 * DEG, 0.85, 0.075, 0.08, g.thigh);
    if (g.shin && !few && shinGap(c) <= legGap(c, true)) sewnPatch(c, 'main', 'thread', c.tube('leg', 'R'), leg.m('knee', 0.19), 60 * DEG, 1.0, 0.06, 0.05, g.shin);
  }
  // the right elbow, from the back
  if (g.fore) sewnPatch(c, 'main', 'thread', c.tube('arm', 'R'), arm.m('elbow', 0.004), 180 * DEG, 1.7, 0.092, 0.042, g.fore);
  if (g.upper && !few) sewnPatch(c, 'odd', 'thread', c.tube('arm', 'L'), arm.m('shoulder', 0.115), 60 * DEG, 1.25, 0.058, 0.05, g.upper);
  if (g.torso) sewnPatch(c, few ? 'main' : 'odd', 'thread', torso, torso.m('waist', 0.03), FRONT + 0.78, 0.5, 0.072, 0.14, g.torso);
}

export function mends(c: Ctx, few = false): void {
  const g = cloth(c);
  const leg = c.t.legL;
  const arm = c.t.armL;
  const torso = c.t.torso;
  if (g.torso) {
    mend(c, 'tear', 'thread', torso, torso.m('chest', -0.035), FRONT - 0.95, torso.m('chest', 0.035), FRONT - 0.55, 0.14, g.torso);
    if (!few) mend(c, 'tear', 'thread', torso, torso.m('waist', 0.0), FRONT + 0.5, torso.m('waist', 0.075), FRONT + 0.72, 0.13, g.torso);
  }
  if (g.thigh) mend(c, 'tear', 'thread', c.tube('leg', 'L'), leg.m('hip', 0.15), 60 * DEG, leg.m('hip', 0.25), 82 * DEG, 0.08, g.thigh);
  if (g.shin && shinGap(c) <= legGap(c, true) && !few) mend(c, 'tear', 'thread', c.tube('leg', 'R'), leg.m('knee', 0.1), 110 * DEG, leg.m('knee', 0.19), 96 * DEG, 0.052, g.shin);
  if (g.upper) mend(c, 'tear', 'thread', c.tube('arm', 'R'), arm.m('shoulder', 0.07), 40 * DEG, arm.m('shoulder', 0.15), 70 * DEG, 0.05, g.upper);
  if (g.fore && !few) mend(c, 'tear', 'thread', c.tube('arm', 'L'), arm.m('elbow', 0.07), 95 * DEG, arm.m('elbow', 0.16), 80 * DEG, 0.04, g.fore);
}

export function tapes(c: Ctx, few = false): void {
  const leg = c.t.legL;
  const arm = c.t.armL;
  const skirted = c.has('top', 'skirted');
  const { armsFree, kneesFree, thighsFree } = free(c);
  if (!skirted && thighsFree && c.worn.bottom?.id !== 'shorts') taped(c, 'tape', c.tube('leg', 'L'), leg.m('hip', 0.27), legGap(c), 3);
  if (kneesFree && shinGap(c) <= legGap(c, true)) taped(c, 'tape', c.tube('leg', 'R'), leg.m('knee', 0.15), legGap(c, true), 2);
  if (armsFree) taped(c, 'tape', c.tube('arm', 'R'), arm.m('shoulder', 0.16), armGap(c), 2, 0.022);
  if (!few && armsFree && !(c.worn.gloves && ['long', 'gauntlets', 'bracers'].includes(c.worn.gloves.id))) taped(c, 'tape', c.tube('arm', 'L'), arm.m('elbow', 0.11), armGap(c, true), 3, 0.02);
}

registerPart({
  id: 'patched',
  slot: 'wear',
  label: 'Patches',
  channels: { main: PATCH_A, odd: PATCH_B, thread: THREAD },
  build: (c) => patches(c),
});

registerPart({
  id: 'stitched',
  slot: 'wear',
  label: 'Stitched tears',
  channels: { tear: TEAR, thread: THREAD },
  build: (c) => mends(c),
});

registerPart({
  id: 'taped',
  slot: 'wear',
  label: 'Tape',
  channels: { tape: TAPE },
  build: (c) => tapes(c),
});

registerPart({
  id: 'battered',
  slot: 'wear',
  label: 'Battered: all of it',
  channels: { main: PATCH_A, odd: PATCH_B, tear: TEAR, thread: THREAD, tape: TAPE },
  build(c) {
    patches(c, true);
    mends(c, true);
    tapes(c, true);
  },
});
