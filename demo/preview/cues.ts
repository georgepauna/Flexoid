// An example of a cue sheet: what a game writes for itself to stage a scene with flexoids. None of this is the
// library's. It is a clock, a list of what to tell the cast and the camera at set times, the lines that are said, and
// a few things that take time (a door swinging). The library's part is what the cues call: `Cast`, `Performer`,
// `Flexoid` and its `expression`.
import * as THREE from 'three';
import type { Cast, Performer } from '../../src';
import type { Actor } from './actor';

/** One of the cast: its name in the sheet, the character and its body in the place. */
export interface Player {
  name: string;
  actor: Actor;
  body: Performer;
}

/** Somewhere in the scene: a point, or one worked out each frame (someone's head, the middle between two). */
export type Place = THREE.Vector3 | [number, number, number] | ((show: Show) => THREE.Vector3);
export interface Camera {
  /** Where it stands and what it looks at. */
  from: Place;
  at: Place;
  /** How wide it sees, degrees top to bottom. Default 30. */
  fov?: number;
}
export interface Shot extends Camera {
  name?: string;
  /** Where the camera has got to by the end of the move: a push in, a pan, a track. */
  to?: Partial<Camera>;
  /** Seconds the move takes. Default: the whole shot. */
  over?: number;
  /** A thing looked at that moves is followed this far behind, seconds (default 0.15). 0 pins it. */
  lag?: number;
}
export type Cue = { t: number; shot: Shot } | { t: number; run: (show: Show) => void } | { t: number; say: { who: string; text: string; for: number } };

/** A cut to a shot. */
export const shot = (t: number, s: Shot): Cue => ({ t, shot: s });
/** Something told to the cast or done to the set. */
export const at = (t: number, run: (show: Show) => void): Cue => ({ t, run });
/** A line: on the screen, and the mouth of whoever says it at work for as long. */
export const say = (t: number, who: string, text: string, seconds?: number): Cue => ({ t, say: { who, text, for: seconds ?? Math.max(1.1, 0.45 + text.length * 0.058) } });

const smooth = (u: number) => u * u * (3 - 2 * u);
const _a = new THREE.Vector3(), _b = new THREE.Vector3();

export class Show {
  time = 0;
  readonly who: Record<string, Player> = {};
  /** The line being said. */
  line: { who: string; text: string } | null = null;
  /** The camera for this frame, and the shot it is. */
  readonly view = { from: new THREE.Vector3(), at: new THREE.Vector3(), fov: 30, shot: -1, name: '' };
  readonly shots: { t: number; shot: Shot }[];
  private sheet: Cue[];
  private next = 0;
  private talking = new Map<Player, number>();
  private lineLeft = 0;
  private moves: { t: number; len: number; fn: (u: number) => void }[] = [];

  /** `begin` puts everyone and everything where the scene finds them; it is called again at every restart. */
  constructor(readonly cast: Cast, players: Player[], sheet: Cue[], readonly length: number, private begin: (show: Show) => void) {
    for (const p of players) this.who[p.name] = p;
    this.sheet = [...sheet].sort((a, b) => a.t - b.t);
    this.shots = this.sheet.filter((c): c is { t: number; shot: Shot } => 'shot' in c);
    this.restart();
  }

  restart(): void {
    this.time = 0;
    this.next = 0;
    this.line = null;
    this.lineLeft = 0;
    this.moves = [];
    for (const p of this.talking.keys()) p.actor.flex.expression.talking = false;
    this.talking.clear();
    this.view.shot = -1;
    this.begin(this);
    this.update(0);
  }

  /** The scene as it is at a time: played from the start to there without being drawn, so that it is the same every time. */
  seek(t: number): void {
    // (on from where it is, where that is before the time asked for)
    if (t < this.time) this.restart();
    while (this.time < t - 1e-6) this.update(Math.min(1 / 30, t - this.time));
  }

  /** Something that takes time: `fn` is called with 0..1, eased, until it is done. */
  move(seconds: number, fn: (u: number) => void): void {
    this.moves.push({ t: 0, len: seconds, fn });
  }
  /** The mouth of one of the cast at work for a while. */
  speak(who: string, seconds: number): void {
    const p = this.who[who];
    // (a line nobody of the cast says is words on the screen and no more)
    if (!p) return;
    p.actor.flex.expression.talking = true;
    this.talking.set(p, seconds);
  }

  update(dt: number): void {
    if (dt > 0) {
      while (this.next < this.sheet.length && this.sheet[this.next].t <= this.time + 1e-6) {
        const cue = this.sheet[this.next++];
        if ('run' in cue) cue.run(this);
        else if ('say' in cue) {
          this.line = { who: cue.say.who, text: cue.say.text };
          this.lineLeft = cue.say.for + 0.35;
          this.speak(cue.say.who, cue.say.for);
        }
      }
      for (const [p, left] of this.talking) {
        if (left - dt > 0) this.talking.set(p, left - dt);
        else (p.actor.flex.expression.talking = false), this.talking.delete(p);
      }
      if (this.line && (this.lineLeft -= dt) <= 0) this.line = null;
      for (const m of this.moves) m.fn(smooth(Math.min(1, (m.t += dt) / m.len)));
      this.moves = this.moves.filter((m) => m.t < m.len);
    }
    this.cast.update(dt);
    this.time += dt;
    this.frame(dt);
  }

  private place(p: Place, out: THREE.Vector3): THREE.Vector3 {
    return Array.isArray(p) ? out.set(p[0], p[1], p[2]) : typeof p === 'function' ? out.copy(p(this)) : out.copy(p);
  }
  /** Where the camera is at this moment of its shot. */
  private frame(dt: number): void {
    const shots = this.shots, v = this.view;
    let i = 0;
    while (i < shots.length - 1 && shots[i + 1].t <= this.time + 1e-6) i++;
    const cue = shots[i];
    if (!cue) return;
    const s = cue.shot, over = s.over ?? (shots[i + 1]?.t ?? this.length) - cue.t, u = smooth(THREE.MathUtils.clamp((this.time - cue.t) / Math.max(over, 1e-3), 0, 1));
    this.place(s.from, _a);
    if (s.to?.from) _a.lerp(this.place(s.to.from, _b), u);
    v.from.copy(_a);
    this.place(s.at, _a);
    if (s.to?.at) _a.lerp(this.place(s.to.at, _b), u);
    // a cut is there at once; within a shot what moves is followed a little behind, as an operator does
    const lag = s.lag ?? 0.15;
    if (i !== v.shot || lag <= 0 || dt <= 0) v.at.copy(_a);
    else v.at.lerp(_a, 1 - Math.exp(-dt / lag));
    v.fov = THREE.MathUtils.lerp(s.fov ?? 30, s.to?.fov ?? s.fov ?? 30, u);
    v.shot = i;
    v.name = s.name ?? `shot ${i + 1}`;
  }
}
