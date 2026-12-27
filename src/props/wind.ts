import type { Object3D, Vector3 } from 'three';
import { clamp } from '../core/math';
import type { PropMove } from './base';

/**
 * Cloth in the wind. A banner has three shapes beside the one it is made in: `blown`, how far the wind has it out of the
 * plumb, and the two halves of a ripple that runs down it, a quarter of a wave apart: turning from the one to the other the
 * ripple travels, and there is no joint and no thread to be worked out. How much there is of each is a rule of the wind, the
 * time and how the thing is held (`flown`), and one figure's banner or one that stands by itself costs three numbers.
 */
export interface Wind {
  /** Metres a second: 1 is a day without wind, 5 a breeze, 12 a hard wind. */
  speed: number;
  /** The way it blows to, degrees to the left of straight ahead (0) in the space the thing is in. */
  heading?: number;
}
/** What there is where nobody says. */
export const CALM: Wind = { speed: 1 };
export const CLOTH = ['blown', 'ripple', 'ripple2'] as const;

/** The ripple: how long a wave of it is (metres) and how high at the free end. */
const LONG = 0.62, HIGH = 0.05;
/** The shapes of a cloth that hangs `drop` metres from a bar at the height `top`, before what it hangs on (+Z), in the channels named. */
export function hanging(channels: readonly string[], top: number, drop: number): Record<(typeof CLOTH)[number], PropMove> {
  const move = (about: string, to: (down: number, x: number) => [number, number]): PropMove => ({
    about, at: [0, top, 0],
    shift: (channel: string, p: Vector3, out: Vector3) => {
      const down = Math.max(0, top - p.y);
      if (!channels.includes(channel) || !down) return;
      const [y, z] = to(down, p.x);
      out.set(0, y, z);
    },
  });
  const wave = (f: (a: number) => number) => (down: number, x: number): [number, number] => [0, HIGH * Math.min(1, (1.25 * down) / drop) * f((2 * Math.PI * down) / LONG + 3 * x)];
  return {
    blown: move('the cloth, as a hard wind from behind has it', (down) => [(0.3 * down * down) / drop, down * (0.42 + (0.3 * down) / drop)]),
    ripple: move('half of a ripple that runs down the cloth', wave(Math.sin)),
    ripple2: move('and the other half', wave(Math.cos)),
  };
}

/**
 * How much there is of the three shapes `t` seconds on: `ahead` is how much of the wind goes the way the cloth faces (1 to -1), `lies`
 * how far that way is turned up (1: the cloth lies on its back, -1: on its face). What it hangs on is behind it: it is blown off that
 * and never through it.
 */
export function flown(wind: number, ahead: number, lies: number, t: number): [number, number, number] {
  const w = Math.max(0, wind), s = w / (w + 6), gust = Math.sin(0.9 * t) + 0.6 * Math.sin(1.7 * t + 1);
  // (two ripples, a slow one that is always there and a quick one that comes with the wind: how fast they go does not change with it, or
  // they would leap when it does)
  const slow = 0.38 + 0.4 * s, quick = 1.1 * s * s, a = 2.4 * t, b = 9.5 * t;
  const off = 0.16 * (slow + quick);
  return [clamp(1.5 * s * ahead * (1 + 0.14 * gust) - 1.5 * lies + off, off, 1.3), slow * Math.cos(a) + quick * Math.cos(b), -slow * Math.sin(a) - quick * Math.sin(b)];
}
/** The same of a thing that is somewhere: the way its +Z goes in the space the wind is told in. */
export function flownAt(f: ArrayLike<number>, wind: Wind, t: number): [number, number, number] {
  const long = Math.hypot(f[0], f[1], f[2]) || 1, h = ((wind.heading ?? 0) * Math.PI) / 180;
  return flown(wind.speed, (Math.sin(h) * f[0] + Math.cos(h) * f[2]) / long, f[1] / long, t);
}

/**
 * Let the wind into a prop's cloth, `t` seconds on: once a frame, for one in a hand as for one that stands by itself. The wind is told in
 * the world. Whether it has cloth that moves.
 *
 *     blow(banner, { speed: 5, heading: 90 }, clock.elapsedTime);
 */
export function blow(prop: Object3D, wind: Wind, t: number): boolean {
  if (!(prop.userData.bends as string[] | undefined)?.includes(CLOTH[0])) return false;
  prop.updateWorldMatrix(true, false);
  const much = flownAt(prop.matrixWorld.elements.slice(8, 11), wind, t);
  prop.traverse((o) => {
    const { morphTargetDictionary: names, morphTargetInfluences: of } = o as Object3D & { morphTargetDictionary?: Record<string, number>; morphTargetInfluences?: number[] };
    if (names && of) CLOTH.forEach((name, i) => { if (names[name] !== undefined) of[names[name]] = much[i]; });
  });
  return true;
}
