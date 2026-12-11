// An example of a cue sheet: what a game writes for itself to stage a scene with flexoids. None of this is the
// library's. It is a clock, a list of what to tell the cast and the camera at set times, the lines that are said, and
// a few things that take time (a door swinging). The library's part is what the cues call: `Cast`, `Performer`,
// `Flexoid` and its `expression`, and the framings of `closeUp`, `overShoulder` and `twoShot`.
// A cue says when a thing begins; what follows from it (the hand has the cup, so now it is drunk from) is the
// `then` of the call itself, not a second cue at a guessed time.
import * as THREE from 'three';
import type { Cast, CastEvent, Framing, Performer } from '../../src';
import { SPEECH_PACE, speechOf } from '../../src';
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
export interface Shot extends Partial<Camera> {
  name?: string;
  /** In place of `from` and `at`: a framing worked out every frame from where the cast is, so that it holds one who sits down, gets up or leans. */
  frame?: (show: Show, out: Framing) => Framing;
  /** Where the camera has got to by the end of the move: a push in, a pan, a track. */
  to?: Partial<Camera>;
  /** Seconds the move takes. Default: the whole shot. */
  over?: number;
  /** A thing looked at that moves is followed this far behind, seconds (default 0.15). 0 pins it. */
  lag?: number;
  /** A camera in somebody's hands: it wanders about what it is aimed at by this much, metres there (0.02 breathes, 0.1 is in the thick of it). */
  shake?: number;
}
export type Cue = { t: number; shot: Shot } | { t: number; run: (show: Show) => void } | { t: number; say: { who: string; text: string; for?: number } };

/** A cut to a shot. */
export const shot = (t: number, s: Shot): Cue => ({ t, shot: s });
/** Something told to the cast or done to the set. */
export const at = (t: number, run: (show: Show) => void): Cue => ({ t, run });
/** A line: on the screen, and said by the mouth of whoever has it, as long as its words take (or the `seconds` given). */
export const say = (t: number, who: string, text: string, seconds?: number): Cue => ({ t, say: { who, text, for: seconds } });

/**
 * Someone's face, for a camera to be aimed at (and `up` metres over it): where the head is carried, not where it is
 * in the middle of a nod (`Performer.head`). Aimed at the eyes themselves, a shot shakes with every shake of the head.
 */
export const faceOf = (who: string, up = 0): Place => ((o) => (s: Show) => s.who[who].body.head(o).setY(o.y + up))(new THREE.Vector3());

const smooth = (u: number) => u * u * (3 - 2 * u);
/** The room a shot leaves what it is aimed at before it follows: as far as a body sways where it stands, metres, and where the picture holds more, that share of how high it is there. */
const SWAY = [0.05, 0.05];
const _a = new THREE.Vector3(), _b = new THREE.Vector3();

export class Show {
  time = 0;
  readonly who: Record<string, Player> = {};
  /** The line being said. */
  line: { who: string; text: string } | null = null;
  /** The camera for this frame, and the shot it is. */
  readonly view = { from: new THREE.Vector3(), at: new THREE.Vector3(), fov: 30, shot: -1, name: '' };
  /** How far the picture is gone to black: 1 is a cut to black (whoever draws the scene lays it over the picture). */
  black = 0;
  /** The cuts so far: those of the sheet, and those made as the scene went (`cut`). */
  shots: { t: number; shot: Shot }[];
  private fixed: { t: number; shot: Shot }[];
  /** The lines said so far, and when: for whoever tunes a sheet. */
  readonly said: { t: number; who: string; text: string }[] = [];
  /** The hands that could not get where they were sent, and by how much: what a sheet has to stage differently. */
  readonly short: { t: number; who: string; hand: string; by: number }[] = [];
  private sheet: Cue[];
  private next = 0;
  private lineLeft = 0;
  private moves: { t: number; len: number; fn: (u: number) => void; then?: () => void }[] = [];
  private heard: ((e: CastEvent, who: string) => void)[] = [];
  private framed: Framing = { from: new THREE.Vector3(), at: new THREE.Vector3(), fov: 30 };
  private aim = new THREE.Vector3();
  /** The camera as its shot has it, before a hand shakes it. */
  private steady = { from: new THREE.Vector3(), at: new THREE.Vector3() };
  private rate = 1;
  private slowLeft = 0;

  /** `begin` puts everyone and everything where the scene finds them; it is called again at every restart. */
  constructor(readonly cast: Cast, players: Player[], sheet: Cue[], readonly length: number, private begin: (show: Show) => void) {
    for (const p of players) this.who[p.name] = p;
    this.sheet = [...sheet].sort((a, b) => a.t - b.t);
    this.shots = this.fixed = this.sheet.filter((c): c is { t: number; shot: Shot } => 'shot' in c);
    cast.on((e) => {
      const who = players.find((p) => p.body === e.who)?.name ?? '?';
      if (e.kind === 'short') this.short.push({ t: this.time, who, hand: e.hand ?? '?', by: e.by });
      for (const fn of [...this.heard]) fn(e, who);
    });
    this.restart();
  }

  restart(): void {
    this.time = 0;
    this.next = 0;
    this.line = null;
    this.lineLeft = 0;
    this.moves = [];
    this.heard = [];
    this.black = 0;
    this.rate = 1;
    this.slowLeft = 0;
    this.shots = [...this.fixed];
    this.said.length = this.short.length = 0;
    for (const p of Object.values(this.who)) p.actor.flex.expression.say('');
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

  /**
   * What the cast tells of is heard, with the name of whoever it is about: a thing taken or let go, a hand that fell
   * short, one who fell or leapt or came down. For this playing of the scene: a restart forgets who listened.
   */
  hear(fn: (e: CastEvent, who: string) => void): void {
    this.heard.push(fn);
  }

  /**
   * A cut made now: for a scene that goes by what its cast does (`then`), where the moment of a cut is not known
   * beforehand. It is the same every time the scene is played, so the list of shots fills up as the scene goes.
   */
  cut(shot: Shot): void {
    this.shots = this.shots.filter((c) => Math.abs(c.t - this.time) > 1e-6);
    this.shots.push({ t: this.time, shot });
    this.shots.sort((a, b) => a.t - b.t);
  }
  /** Something that takes time: `fn` is called with 0..1, eased, until it is done, and `then` once it is. */
  move(seconds: number, fn: (u: number) => void, then?: () => void): void {
    this.moves.push({ t: 0, len: seconds, fn, then });
  }
  /** Slow motion: the scene goes at `rate` of its pace for the next `seconds` of its own time (a sheet's times are the scene's, so nothing else has to know). */
  slow(rate: number, seconds = Infinity): void {
    this.rate = rate;
    this.slowLeft = seconds;
  }
  /** Something done a moment later. */
  wait(seconds: number, then: () => void): void {
    this.move(seconds, () => {}, then);
  }
  /** A line said: the mouth makes its words, and it is on the screen a little longer than they take. Returns the seconds. */
  speak(who: string, text: string, seconds?: number): number {
    // (a line nobody of the cast says is words on the screen and no more)
    const len = this.who[who]?.actor.flex.expression.say(text, seconds) ?? seconds ?? speechOf(text).length * SPEECH_PACE;
    this.line = { who, text };
    this.said.push({ t: this.time, who, text });
    this.lineLeft = Math.max(1.2, len + 0.45);
    return len;
  }

  update(dt: number): void {
    if (this.rate !== 1 && dt > 0) {
      dt *= this.rate;
      if ((this.slowLeft -= dt) <= 0) this.rate = 1;
    }
    if (dt > 0) {
      while (this.next < this.sheet.length && this.sheet[this.next].t <= this.time + 1e-6) {
        const cue = this.sheet[this.next++];
        if ('run' in cue) cue.run(this);
        else if ('say' in cue) this.speak(cue.say.who, cue.say.text, cue.say.for);
      }
      if (this.line && (this.lineLeft -= dt) <= 0) this.line = null;
      for (const m of this.moves) m.fn(smooth(Math.min(1, (m.t += dt) / m.len)));
      const done = this.moves.filter((m) => m.t >= m.len);
      this.moves = this.moves.filter((m) => m.t < m.len);
      for (const m of done) m.then?.();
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
    // a cut is there at once; within a shot what moves is followed a little behind, as an operator does (and in a
    // frame of no time, a scene that is paused, the camera stays where it has got to)
    const cut = i !== v.shot, lag = s.lag ?? 0.15, k = cut || lag <= 0 ? 1 : dt <= 0 ? 0 : 1 - Math.exp(-dt / lag);
    if (cut) this.framed.side = this.framed.yaw = this.framed.held = undefined;
    const f = s.frame?.(this, this.framed), fov = f ? f.fov : s.fov ?? 30, h = this.steady;
    if (f) h.from.lerp(f.from, k);
    else {
      this.place(s.from!, _a);
      if (s.to?.from) _a.lerp(this.place(s.to.from, _b), u);
      h.from.copy(_a);
    }
    if (f) _a.copy(f.at);
    else {
      this.place(s.at!, _a);
      if (s.to?.at) _a.lerp(this.place(s.to.at, _b), u);
      // a thing looked at that moves (someone's face) is left the room a body sways in where it stands, and followed
      // only once it is out of that: the picture does not tremble with whoever it is on (the framings do the same)
      const far = typeof s.at === 'function' && !cut ? this.aim.distanceTo(_a) : 0, room = Math.max(SWAY[0], SWAY[1] * 2 * h.from.distanceTo(_a) * Math.tan((fov * Math.PI) / 360));
      if (typeof s.at === 'function') _a.copy(far > room ? this.aim.lerp(_a, 1 - room / far) : cut ? this.aim.copy(_a) : this.aim);
    }
    h.at.lerp(_a, k);
    v.from.copy(h.from);
    v.at.copy(h.at);
    // a camera in the hand: a slow drift and a quicker tremble, the same at the same moment of every playing
    if (s.shake) {
      const t = this.time, w = s.shake, n = (a: number, b: number) => 0.6 * Math.sin(t * a + b) + 0.4 * Math.sin(t * a * 2.7 + b * 3.1);
      v.at.x += w * n(3.1, 0.4); v.at.y += w * n(3.9, 2.2); v.at.z += w * n(2.7, 4.1);
      v.from.x += 0.4 * w * n(2.3, 1.3); v.from.y += 0.4 * w * n(2.9, 3.7); v.from.z += 0.4 * w * n(1.9, 5.2);
    }
    v.fov = THREE.MathUtils.lerp(fov, s.to?.fov ?? fov, u);
    v.shot = i;
    v.name = s.name ?? `shot ${i + 1}`;
  }
}
