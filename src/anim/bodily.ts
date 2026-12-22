import { Vector3 } from 'three';
import { clamp, lerp, smoothstep, TAU } from '../core/math';
import type { BoneName } from '../core/bones';
import type { ClipDef } from './gait';
import { Pose, Reach, rx, ry, rz } from './pose';

/**
 * The body behind the arms. A clip says what the hands do; a body that does it is never still from the waist down: the
 * hips go back as an arm goes out, a little before it does, the weight goes over the other leg, the shoulder of the hand
 * that reaches comes forward and the trunk after the hips, the knees give as a quick move starts and stops, and a pose
 * that is held is breathed in. This is laid under every clip as it is baked (`bodily`), as much of it as the clip leaves
 * out: one whose own hips and chest already move gets none, a clip that travels, lies or hangs neither.
 *
 * What the hands are at stays where the clip has it (`Pose.written`): the trunk moves under the arms, not with them.
 */

/** Where the hands are, about, from the chest joint and square to the world (reference metres): near enough to say what the body does about them. */
const UPPER = 0.27, FORE = 0.25;
/** From the chest joint down to the hips' and to the floor, and up to the eyes', reference metres. */
const DOWN = { hips: -0.24, world: -1.2, head: 0.3 };
const _p = new Vector3(), _f = new Vector3();

function handAbout(p: Pose, side: 'L' | 'R', out: Vector3): Vector3 {
  const s = side === 'L' ? 1 : -1, P = side === 'L' ? 'Left' : 'Right';
  const upper = p.q[`${P}UpperArm` as BoneName], lower = p.q[`${P}LowerArm` as BoneName];
  out.set(s * UPPER, 0, 0).add(_f.set(s * FORE, 0, 0).applyQuaternion(lower)).applyQuaternion(upper);
  out.add(_f.set(s * 0.19, 0.19, 0));
  const to = (r: Reach) => {
    const space = r.space ?? 'chest', mix = clamp(r.mix ?? 1, 0, 1);
    if (space === 'carry') _p.set(s * 0.18, DOWN.hips, 0.05);
    else {
      _p.set(s * r.at[0], r.at[1], r.at[2]);
      if (space === 'world') _p.y += DOWN.world - 0.88 * p.hipsOffset.y;
      else if (space === 'hips') _p.y += DOWN.hips;
      else if (space !== 'chest' && space !== 'body') _p.y += DOWN.head;
    }
    out.lerp(_p, mix);
  };
  const first = side === 'L' ? p.reachL : p.reachR;
  if (first) to(first);
  for (const r of p.over[side]) to(r);
  return out;
}

/** A row of numbers a frame, smoothed as a body follows: a bell `wide` seconds across, `lead` seconds ahead of what it follows. */
function followed(v: number[], dt: number, wide: number, lead: number, loop: boolean): number[] {
  const n = v.length, last = n - 1, span = Math.ceil((2.2 * wide) / dt), shift = lead / dt;
  const at = (x: number) => {
    if (loop) x = ((x % last) + last) % last;
    x = clamp(x, 0, last);
    const i = Math.min(Math.floor(x), last - 1);
    return lerp(v[i], v[i + 1], x - i);
  };
  return v.map((_, i) => {
    let sum = 0, w = 0;
    for (let k = -span; k <= span; k++) {
      const g = Math.exp(-0.5 * ((k * dt) / wide) ** 2);
      (sum += g * at(i + shift + k)), (w += g);
    }
    return sum / w;
  });
}
/** Straight for a small thing, and never past `most`. */
const soft = (v: number, most: number): number => most * Math.tanh(v / most);

/** The trunk's own turns, in degrees about each axis, near enough to add up. */
const turnOf = (p: Pose): [number, number, number] => {
  let x = 0, y = 0, z = 0;
  for (const b of ['Hips', 'Spine', 'Chest'] as const) (x += p.q[b].x), (y += p.q[b].y), (z += p.q[b].z);
  return [x * 114.6, y * 114.6, z * 114.6];
};
const rms = (v: number[]) => Math.sqrt(v.reduce((a, b) => a + b * b, 0) / v.length);

/**
 * The layer for one clip as it is baked: `write` poses its frame `i` of `n`, `dt` seconds apart. Null for a clip that
 * needs none; otherwise what to lay under the pose of a frame once it is written.
 */
export function bodily(def: ClipDef, n: number, dt: number, write: (i: number) => Pose): ((p: Pose, i: number) => void) | null {
  if (def.speed || def.turn || def.ends || def.body === 0) return null;
  const loop = !!def.loop, T = (n - 1) * dt, more = def.body ?? (def.carry ? 0.35 : def.world ? 0.6 : 1); // (a hand that has to find a place gets a quieter body under it)
  const hands = { L: [] as Vector3[], R: [] as Vector3[] }, low: number[] = [], lain: number[] = [], own: number[][] = [];
  for (let i = 0; i < n; i++) {
    const p = write(i);
    for (const side of ['L', 'R'] as const) hands[side].push(handAbout(p, side, new Vector3()));
    // on its feet, and upright: a body that sits, kneels or squats has its hips where they are, one that lies has nothing to carry
    low.push(def.seat ? 0 : (1 - smoothstep(0.14, 0.3, -p.hipsOffset.y)) * (1 - smoothstep(0.05, 0.2, p.hipsOffset.y)) * (1 - Math.max(p.footL.free, p.footR.free)));
    lain.push(1 - smoothstep(0.22, 0.42, Math.abs(p.q.Hips.x)));
    own.push([...turnOf(p), p.hipsOffset.x, p.hipsOffset.z, p.hipsOffset.y]);
  }
  const span = (k: number) => Math.max(...own.map((o) => o[k])) - Math.min(...own.map((o) => o[k]));
  // as much as the clip leaves out
  const trunk = more * (1 - smoothstep(12, 34, Math.hypot(span(0), span(1), span(2)))), hips = more * (1 - smoothstep(0.05, 0.13, Math.hypot(span(3), span(4), span(5))));
  if (trunk <= 0 && hips <= 0) return null;
  // what a thing does against where the clip has it by itself: from its first place to its last, or about the middle of a loop
  const off = (v: number[]) => {
    const mean = v.slice(1).reduce((a, b) => a + b, 0) / (n - 1);
    return v.map((x, i) => x - (loop ? mean : lerp(v[0], v[n - 1], i / (n - 1))));
  };
  const hand = (side: 'L' | 'R') => ({ x: off(hands[side].map((h) => h.x)), y: off(hands[side].map((h) => h.y)), z: off(hands[side].map((h) => h.z)) });
  const L = hand('L'), R = hand('R'), after = (v: number[], wide: number, lead: number) => followed(v, dt, wide, lead, loop);
  const of = (f: (i: number) => number, wide: number, lead: number) => after(L.x.map((_, i) => f(i)), wide, lead);
  const reach = (i: number, S: typeof L) => Math.hypot(S.x[i], S.y[i], S.z[i]);
  /**
   * What one part of the body adds, from what the arms ask of it (`ask`) and what the clip has it do already (`has`):
   * where the clip moves it, more of the same, and what the arms ask only as far as that goes the same way.
   */
  const part = (ask: number[], has: number[], full: number) => {
    const a = rms(ask), h = rms(has), alike = a > 0 && h > 0 ? ask.reduce((s, x, i) => s + x * has[i], 0) / (n * a * h) : 1;
    const agree = lerp(1, smoothstep(-0.1, 0.5, alike), smoothstep(0.08, 0.3, h / full)), grown = 0.6 * (1 - smoothstep(0.4, 1.1, h / full));
    return ask.map((x, i) => agree * x + grown * has[i]);
  };
  // the hips are first, the trunk after them, the hand (as written) last
  const twist = (i: number) => R.z[i] - L.z[i], out = (i: number) => R.z[i] + L.z[i], up = (i: number) => R.y[i] + L.y[i];
  const led = (k: number) => after(off(own.map((o) => o[k])), 0.05, 0.06);
  const turn = part(of(twist, 0.09, 0.05).map((v) => soft(20 * v, 10)), led(1), 9);
  const lean = part(of((i) => 9 * out(i) - 4 * Math.max(0, up(i) - 0.3), 0.1, 0.04).map((v) => soft(v, 5)), led(0), 7);
  const over = part(of((i) => reach(i, R) - reach(i, L), 0.15, 0.12).map((v) => soft(0.055 * v, 0.036)), led(3), 0.03);
  const back = part(of((i) => -0.05 * out(i), 0.12, 0.09).map((v) => soft(v, 0.03)), led(4), 0.03);
  // how fast the hands go: the knees give under a quick start and a quick stop
  const quick = after(hands.L.map((_, i) => {
    const a = Math.max(i - 1, 0), b = Math.min(i + 1, n - 1);
    return Math.max(hands.L[a].distanceTo(hands.L[b]), hands.R[a].distanceTo(hands.R[b])) / ((b - a) * dt);
  }), 0.08, 0.08);
  const breaths = loop ? 0 : Math.max(1, Math.round(T / 3.2));
  return (p, i) => {
    const t = i * dt, edge = loop ? 1 : smoothstep(0, 0.2, t) * (1 - smoothstep(T - 0.3, T, t));
    const a = trunk * edge * lain[i], b = hips * edge * low[i] * lain[i];
    if (a <= 0 && b <= 0) return;
    p.keep();
    const x = over[i] * b, k = x / 0.036, yaw = turn[i] * a, hipYaw = clamp(0.4 * yaw, -4.5, 4.5) * (b > 0 ? b / hips : 0);
    const pitch = lean[i] * a + (breaths ? 1.1 * a * Math.sin((TAU * breaths * t) / T) : 0);
    // the weight over the leg on the other side of the hand that works, the pelvis dropped where it is let go and the back curved over it
    p.hipsOffset.x += x;
    p.hipsOffset.y -= 0.008 * Math.abs(k) + 0.022 * b * soft(quick[i] / 1.8, 1);
    p.hipsOffset.z += back[i] * b;
    p.q.Hips.premultiply(rz(4 * k)).multiply(ry(hipYaw));
    p.q.Spine.multiply(rx(0.4 * pitch)).multiply(ry(0.45 * (yaw - hipYaw))).multiply(rz(-3 * k));
    p.q.Chest.multiply(rx(0.6 * pitch)).multiply(ry(0.55 * (yaw - hipYaw))).multiply(rz(-2.6 * k));
    // and the heel of the leg that is let go comes up a little
    const light = k > 0 ? p.footR : p.footL;
    if (light.y === 0 && light.pitch === 0) light.pitch = 13 * smoothstep(0.35, 1, Math.abs(k));
    p.settleOver();
  };
}
