// Clips played on a tree of bones, one over the other: three.js's AnimationMixer and AnimationAction (r187), for tracks
// of a bone's `position`, `quaternion` and `scale`, with the same arithmetic in the same order: which action comes
// first, how a fade is worked out, what a bone goes back to when nothing moves it. See LICENSE for whose it is.
import type { AnimationClip, KeyframeTrack, Object3D } from './index';
import { Quaternion } from './math';

export const LoopOnce = 2200, LoopRepeat = 2201;
type Room = Float32Array | Float64Array;

/** The values of a track between its keys. */
class Interpolant {
  private cached = 0;
  constructor(readonly times: Float32Array, readonly values: Float32Array, readonly size: number, public result: Room, private readonly turns: boolean) {}
  private copy(index: number): Room {
    for (let i = 0; i !== this.size; ++i) this.result[i] = this.values[index * this.size + i];
    return this.result;
  }
  evaluate(t: number): Room {
    const pp = this.times, n = pp.length;
    let i = this.cached;
    // (the key after `t`: most often that of the last time or the next one, or else it is searched for)
    if (!(i > 0 && i < n && t >= pp[i - 1] && t < pp[i])) {
      if (i > 0 && i + 1 < n && t >= pp[i] && t < pp[i + 1]) i++;
      else {
        let from = 0, to = n;
        while (from < to) {
          const mid = (from + to) >>> 1;
          if (t < pp[mid]) to = mid;
          else from = mid + 1;
        }
        i = from;
      }
      this.cached = i;
    }
    if (i === 0) return this.copy(0);
    if (i === n) return this.copy(n - 1);
    const t0 = pp[i - 1], t1 = pp[i], at = i * this.size, out = this.result;
    if (this.turns) Quaternion.slerpFlat(out, 0, this.values, at - this.size, this.values, at, (t - t0) / (t1 - t0));
    else {
      const w1 = (t - t0) / (t1 - t0), w0 = 1 - w1;
      for (let k = 0; k !== this.size; ++k) out[k] = this.values[at - this.size + k] * w0 + this.values[at + k] * w1;
    }
    return out;
  }
}

/** What moves one property of one bone: the values of every clip on it, by their weights. */
class Binding {
  /** The value that comes in, two that are gathered in turn (this frame's and the last's), and what was there before. */
  readonly buffer: Float64Array;
  private weight = 0;
  users = 0;
  references = 0;
  constructor(private readonly node: Object3D | null, private readonly property: string, readonly size: number) { this.buffer = new Float64Array(size * 6); }
  private get(at: number): void {
    const n = this.node;
    if (n === null) return;
    if (this.property === 'quaternion') n.quaternion.toArray(this.buffer, at);
    else if (this.property === 'position') n.position.toArray(this.buffer, at);
    else if (this.property === 'scale') n.scale.toArray(this.buffer, at);
  }
  private set(at: number): void {
    const n = this.node;
    if (n === null) return;
    if (this.property === 'quaternion') n.quaternion.fromArray(this.buffer, at);
    else if (this.property === 'position') n.position.fromArray(this.buffer, at);
    else if (this.property === 'scale') n.scale.fromArray(this.buffer, at);
  }
  private mix(to: number, from: number, t: number): void {
    const b = this.buffer;
    if (this.property === 'quaternion') { Quaternion.slerpFlat(b, to, b, to, b, from, t); return; }
    const s = 1 - t;
    for (let i = 0; i !== this.size; ++i) b[to + i] = b[to + i] * s + b[from + i] * t;
  }
  accumulate(turn: number, weight: number): void {
    const n = this.size, to = turn * n + n;
    if (this.weight === 0) {
      for (let i = 0; i !== n; ++i) this.buffer[to + i] = this.buffer[i];
      this.weight = weight;
    } else {
      this.weight += weight;
      this.mix(to, 0, weight / this.weight);
    }
  }
  apply(turn: number): void {
    const n = this.size, at = turn * n + n, weight = this.weight;
    this.weight = 0;
    if (weight < 1) this.mix(at, n * 3, 1 - weight);
    for (let i = n; i !== n + n; ++i) if (this.buffer[i] !== this.buffer[i + n]) { this.set(at); break; }
  }
  save(): void {
    const n = this.size;
    this.get(n * 3);
    for (let i = n; i !== n * 3; ++i) this.buffer[i] = this.buffer[n * 3 + (i % n)];
    this.weight = 0;
  }
  restore(): void { this.set(this.size * 3); }
}

/** One number on its way to another. */
class Ramp {
  constructor(readonly from: number, readonly to: number, readonly start: number, readonly end: number) {}
}
/** (as three.js has it, with the times and the values as 32-bit floats) */
const ramp = new Interpolant(new Float32Array(2), new Float32Array(2), 1, new Float32Array(1), false);
const along = (r: Ramp, time: number): number => {
  ramp.times[0] = r.start, ramp.times[1] = r.end, ramp.values[0] = r.from, ramp.values[1] = r.to;
  return ramp.evaluate(time)[0];
};

export class AnimationAction {
  loop = LoopRepeat;
  time = 0;
  timeScale = 1;
  weight = 1;
  repetitions = Infinity;
  paused = false;
  enabled = true;
  clampWhenFinished = false;
  bindings: Binding[] = [];
  /** Whether the mixer knows it: one that was forgotten is made known again when it is played. */
  known = false;
  active = false;
  private interpolants: Interpolant[] = [];
  private loops = -1;
  private startTime: number | null = null;
  private fading: Ramp | null = null;
  private warping: Ramp | null = null;
  private restoreTimeScale: number | null = null;
  private effectiveWeight = 1;
  private effectiveTimeScale = 1;
  constructor(private readonly mixer: AnimationMixer, private readonly clip: AnimationClip) {}
  bind(of: (t: KeyframeTrack) => Binding): void {
    this.bindings = this.clip.tracks.map(of);
    this.interpolants = this.clip.tracks.map((t, i) => new Interpolant(t.times, t.values, this.bindings[i].size, this.bindings[i].buffer, t.name.endsWith('.quaternion')));
    this.known = true;
  }
  play(): this { this.mixer.activate(this); return this; }
  stop(): this { this.mixer.deactivate(this); return this.reset(); }
  reset(): this {
    this.paused = false, this.enabled = true, this.time = 0, this.loops = -1, this.startTime = null;
    return this.stopFading().stopWarping();
  }
  isRunning(): boolean { return this.enabled && !this.paused && this.timeScale !== 0 && this.startTime === null && this.active; }
  isScheduled(): boolean { return this.active; }
  startAt(time: number): this { this.startTime = time; return this; }
  setLoop(mode: number, repetitions: number): this { this.loop = mode, this.repetitions = repetitions; return this; }
  setEffectiveWeight(weight: number): this { this.weight = weight, this.effectiveWeight = this.enabled ? weight : 0; return this.stopFading(); }
  getEffectiveWeight(): number { return this.effectiveWeight; }
  fadeIn(duration: number): this { return this.fade(duration, 0, 1); }
  fadeOut(duration: number): this { return this.fade(duration, 1, 0); }
  crossFadeFrom(out: AnimationAction, duration: number, warp = false): this {
    out.fadeOut(duration);
    this.fadeIn(duration);
    if (warp) {
      const here = this.clip.duration, there = out.clip.duration;
      out.restoreTimeScale = out.timeScale;
      this.restoreTimeScale = this.timeScale;
      out.warp(1, there / here, duration);
      this.warp(here / there, 1, duration);
    }
    return this;
  }
  crossFadeTo(next: AnimationAction, duration: number, warp = false): AnimationAction { return next.crossFadeFrom(this, duration, warp); }
  stopFading(): this { this.fading = null; return this; }
  setEffectiveTimeScale(scale: number): this { this.timeScale = scale, this.effectiveTimeScale = this.paused ? 0 : scale; return this.stopWarping(); }
  getEffectiveTimeScale(): number { return this.effectiveTimeScale; }
  setDuration(duration: number): this { this.timeScale = this.clip.duration / duration; return this.stopWarping(); }
  syncWith(a: AnimationAction): this { this.time = a.time, this.timeScale = a.timeScale; return this.stopWarping(); }
  halt(duration: number): this { return this.warp(this.effectiveTimeScale, 0, duration); }
  warp(from: number, to: number, duration: number): this { this.warping = new Ramp(from / this.timeScale, to / this.timeScale, this.mixer.time, this.mixer.time + duration); return this; }
  stopWarping(): this { this.warping = null, this.restoreTimeScale = null; return this; }
  getMixer(): AnimationMixer { return this.mixer; }
  getClip(): AnimationClip { return this.clip; }
  private fade(duration: number, from: number, to: number): this { this.fading = new Ramp(from, to, this.mixer.time, this.mixer.time + duration); return this; }

  update(time: number, dt: number, way: number, turn: number): void {
    if (!this.enabled) { this.weigh(time); return; }
    if (this.startTime !== null) {
      const running = (time - this.startTime) * way;
      if (running < 0 || way === 0) dt = 0;
      else this.startTime = null, dt = way * running;
    }
    dt *= this.pace(time);
    const at = this.advance(dt), weight = this.weigh(time);
    if (weight > 0) for (let j = 0; j !== this.interpolants.length; ++j) {
      this.interpolants[j].evaluate(at);
      this.bindings[j].accumulate(turn, weight);
    }
  }
  private weigh(time: number): number {
    let weight = 0;
    if (this.enabled) {
      weight = this.weight;
      const f = this.fading;
      if (f !== null) {
        const v = along(f, time);
        weight *= v;
        if (time > Math.fround(f.end)) {
          this.stopFading();
          if (v === 0) this.enabled = false;
        }
      }
    }
    this.effectiveWeight = weight;
    return weight;
  }
  private pace(time: number): number {
    let scale = 0;
    if (!this.paused) {
      scale = this.timeScale;
      const w = this.warping;
      if (w !== null) {
        scale *= along(w, time);
        if (time > Math.fround(w.end)) {
          if (scale === 0) this.paused = true;
          else {
            if (this.restoreTimeScale !== null) scale = this.restoreTimeScale;
            this.timeScale = scale;
          }
          this.stopWarping();
        }
      }
    }
    this.effectiveTimeScale = scale;
    return scale;
  }
  private advance(dt: number): number {
    const duration = this.clip.duration;
    let time = this.time + dt, loops = this.loops;
    if (dt === 0) return time;
    if (this.loop === LoopOnce) {
      if (loops === -1) this.loops = 0;
      if (time >= duration) time = duration;
      else if (time < 0) time = 0;
      else { this.time = time; return time; }
      this.finish(time, dt < 0 ? -1 : 1);
      return time;
    }
    if (loops === -1 && dt >= 0) loops = 0;
    if (time >= duration || time < 0) {
      const passed = Math.floor(time / duration);
      time -= duration * passed;
      loops += Math.abs(passed);
      if (this.repetitions - loops <= 0) {
        time = dt > 0 ? duration : 0;
        this.finish(time, dt > 0 ? 1 : -1);
      } else {
        this.loops = loops, this.time = time;
        this.mixer.tell({ type: 'loop', action: this, direction: 0, loopDelta: passed });
      }
    } else this.loops = loops, this.time = time;
    return time;
  }
  private finish(time: number, direction: number): void {
    if (this.clampWhenFinished) this.paused = true;
    else this.enabled = false;
    this.time = time;
    this.mixer.tell({ type: 'finished', action: this, direction, loopDelta: 0 });
  }
}

export interface MixerEvent { type: 'finished' | 'loop'; action: AnimationAction; direction: number; loopDelta: number }

export class AnimationMixer {
  time = 0;
  timeScale = 1;
  private turn = 0;
  /** Every action there is, those that play first: the order they are worked out in, which is that of three.js. */
  private actions: AnimationAction[] = [];
  private playing = 0;
  private byClip = new Map<AnimationClip, AnimationAction>();
  private bindings = new Map<string, Binding>();
  private listeners: { type: string; hear: (e: MixerEvent) => void }[] = [];
  constructor(private readonly root: Object3D) {}

  addEventListener(type: 'finished' | 'loop', hear: (e: MixerEvent) => void): void { if (!this.listeners.some((l) => l.type === type && l.hear === hear)) this.listeners.push({ type, hear }); }
  removeEventListener(type: 'finished' | 'loop', hear: (e: MixerEvent) => void): void { this.listeners = this.listeners.filter((l) => l.type !== type || l.hear !== hear); }
  tell(e: MixerEvent): void { for (const l of this.listeners.slice()) if (l.type === e.type) l.hear(e); }
  getRoot(): Object3D { return this.root; }

  clipAction(clip: AnimationClip): AnimationAction {
    const there = this.byClip.get(clip);
    if (there) return there;
    const a = new AnimationAction(this, clip);
    this.know(a);
    return a;
  }
  existingAction(clip: AnimationClip): AnimationAction | null { return this.byClip.get(clip) ?? null; }
  private know(a: AnimationAction): void {
    a.bind((t) => {
      let b = this.bindings.get(t.name);
      if (!b) {
        const dot = t.name.lastIndexOf('.');
        this.bindings.set(t.name, (b = new Binding(this.root.getObjectByName(t.name.slice(0, dot)) ?? null, t.name.slice(dot + 1), t.getValueSize())));
      }
      b.references++;
      return b;
    });
    this.byClip.set(a.getClip(), a);
    this.actions.push(a);
  }
  /** An action changes places with another in the list. */
  private swap(a: AnimationAction, to: number): void {
    const from = this.actions.indexOf(a);
    this.actions[from] = this.actions[to];
    this.actions[to] = a;
  }
  activate(a: AnimationAction): void {
    if (a.active) return;
    if (!a.known) this.know(a);
    for (const b of a.bindings) if (b.users++ === 0) b.save();
    this.swap(a, this.playing++);
    a.active = true;
  }
  deactivate(a: AnimationAction): void {
    if (!a.active) return;
    for (const b of a.bindings) if (--b.users === 0) b.restore();
    this.swap(a, --this.playing);
    a.active = false;
  }
  stopAllAction(): this {
    for (let i = this.playing - 1; i >= 0; --i) this.actions[i].stop();
    return this;
  }
  update(dt: number): this {
    dt *= this.timeScale;
    const n = this.playing, time = (this.time += dt), way = Math.sign(dt), turn = (this.turn ^= 1);
    for (let i = 0; i !== n; ++i) this.actions[i].update(time, dt, way, turn);
    for (const b of this.bindings.values()) if (b.users > 0) b.apply(turn);
    return this;
  }
  setTime(time: number): this {
    this.time = 0;
    for (const a of this.actions) a.time = 0;
    return this.update(time);
  }
  uncacheClip(clip: AnimationClip): void {
    const a = this.byClip.get(clip);
    if (!a) return;
    this.deactivate(a);
    this.swap(a, this.actions.length - 1);
    this.actions.pop();
    this.byClip.delete(clip);
    a.known = false;
    const names = clip.tracks.map((t) => t.name);
    a.bindings.forEach((b, i) => { if (--b.references === 0) this.bindings.delete(names[i]); });
  }
}
