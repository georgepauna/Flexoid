// One character on the stage: a Flexoid, where it stands, what it plays, and what goes into its hands.
import * as THREE from 'three';
import { BoneName, BuildWorker, CarryId, ClipMark, ClipName, ClipProp, CLIP_INFO, FaceName, Flexoid, FlexoidConfig, ITEM, itemHand, localWorker, StyleName } from '../../src';
import { PROPS } from '../props';

let builder: BuildWorker | null = null;
/** One worker for every game build the page asks for. */
export function shared(): BuildWorker {
  if (builder) return builder;
  try {
    const w = new Worker(new URL('../../src/worker.ts', import.meta.url), { type: 'module' });
    // where the page may not start a worker, the builds are made on this thread
    w.addEventListener('error', () => (builder = localWorker()), { once: true });
    return (builder = w);
  } catch {
    return (builder = localWorker());
  }
}

export type Level = null | 0 | 1 | 2 | 3;

export class Actor {
  /** Where it stands and which way it faces; the Flexoid is inside. */
  readonly root = new THREE.Group();
  flex!: Flexoid;
  /** The preset it was last given, while it is still that. */
  preset: string | null = null;
  clip: ClipName = 'Idle';
  /** A clip whose arms are laid over the one that plays. */
  over: ClipName | null = null;
  /** The face: it wears what the clips ask for, blinks, and the eyes move about (`alive`); the mouth at words; one expression held whatever plays. */
  readonly face = { alive: true, talking: false, held: null as FaceName | null, body: true };
  /** What the eyes keep to where the clip leaves them free: a point of the scene. */
  eyesOn: THREE.Vector3 | null = null;
  props: { L?: string; R?: string } = {};
  /** With the things its clips were drawn with (a broom, a pen, an open book) in its hands while they play, where the hand is free. */
  furnished = false;
  private things: ClipProp[] = [];
  /** What is played when a one-shot has ended; null: it stays in its last pose. */
  rest: ClipName | null = 'Idle';
  onMark: ((mark: ClipMark, clip: ClipName, actor: Actor) => void) | null = null;
  onEnd: ((clip: ClipName, actor: Actor) => void) | null = null;
  onChange: (() => void) | null = null;
  buildMs = 0;
  private action: THREE.AnimationAction | null = null;
  private wait: { left: number; next: ClipName } | null = null;
  /** The clip last asked for, as against the one it has gone on to by itself (back to its rest, into what follows): what a list should show as picked. */
  chosen: ClipName = 'Idle';
  private refine = 0;
  private slab = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.07, 0.145).translate(0, 0, 0.02), new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.45 }));
  private held: { L?: THREE.Object3D; R?: THREE.Object3D } = {};
  private finished = (e: { action: THREE.AnimationAction }) => {
    if (e.action !== this.action) return;
    const done = this.clip, info = CLIP_INFO[done];
    this.onEnd?.(done, this);
    if (info.loop || this.clip !== done || this.action !== e.action) return;
    if (info.into && CLIP_INFO[info.into as ClipName]) this.goOn(info.into as ClipName);
    else if (this.rest) this.wait = { left: info.holds ? 1.8 : 0.3, next: this.rest };
  };

  /** `polished` false: its face is not painted fine by itself once it stops changing; whoever made it says when (`fine`). */
  constructor(config: FlexoidConfig, public level: Level = null, readonly tag = 'A', private polished = true) {
    this.make(config);
  }

  /** The style every character is drawn in, whatever its configuration says. */
  static style: StyleName | number = 'inked';
  restyle(): void {
    this.change((f) => f.setStyle(Actor.style), true);
  }

  private make(own: FlexoidConfig): void {
    const config = { ...own, style: Actor.style };
    const old = this.flex as Flexoid | undefined;
    const t0 = performance.now();
    const f = (this.flex = this.level === null ? new Flexoid(config, { faceResolution: 384 }) : new Flexoid(config, { game: { lod: this.level, face: true }, worker: shared() }));
    this.setFace();
    f.onMark = (mark, clip) => this.onMark?.(mark, clip, this);
    f.mixer.addEventListener('finished', this.finished as any);
    // the old build stands until the new one is in
    f.ready.then(
      () => {
        if (this.flex !== f) return;
        this.buildMs = performance.now() - t0;
        if (old) {
          this.root.remove(old.object);
          old.dispose();
        }
        this.root.add(f.object);
        this.onChange?.();
      },
      (e) => console.error('build failed', e),
    );
    this.held = {};
    this.things = [];
    this.setProps(this.props);
    this.replay();
    this.polish();
  }

  /** The face is painted coarse while things change and fine once they settle. */
  private polish(): void {
    clearTimeout(this.refine);
    if (this.level === null && this.polished) this.refine = window.setTimeout(() => void this.flex.refineFace(1024), 400);
  }
  /** The face painted fine now, so many milliseconds at a time between frames: done when it is in (at once, for a game build). */
  fine(px = 1024, budget = 8): Promise<boolean> {
    clearTimeout(this.refine);
    return this.flex.refineFace(px, budget);
  }

  get config(): FlexoidConfig {
    return this.flex.toJSON();
  }
  get height(): number {
    return this.flex.rig.params.height;
  }

  /** Any change to the character goes through here: `change((f) => f.setPart('hat', 'cap'))`. */
  change(fn: (f: Flexoid) => void, keepPreset = false): void {
    const t0 = performance.now();
    fn(this.flex);
    if (!keepPreset) this.preset = null;
    if (this.level === null) this.buildMs = performance.now() - t0;
    else void this.flex.ready.then(() => ((this.buildMs = performance.now() - t0), this.onChange?.()), () => {});
    this.polish();
    this.onChange?.();
  }
  setConfig(config: FlexoidConfig, preset: string | null = null): void {
    this.change((f) => f.setConfig({ ...config, style: Actor.style }), true);
    this.preset = preset;
    this.onChange?.();
  }
  /** The full build (null) or a level of the game build: another Flexoid of the same configuration. */
  setLevel(level: Level): void {
    if (level === this.level) return;
    const config = this.config;
    this.level = level;
    this.make(config);
  }

  // ---- clips ---------------------------------------------------------------------

  /** Before a clip plays: a thing in the pocket for a take, in the hand for a put or a hold, and out of the way of everything else. */
  private ready(name: ClipName): void {
    const f = this.flex, thing = this.slab;
    const hand = (['L', 'R'] as const).find((h) => f.holding(h) === thing);
    const use = f.getClip(name).userData.carry as { hand: 'L' | 'R'; point: CarryId; holds: string; given: boolean } | undefined;
    if (use?.holds === ITEM && use.given && f.carry[use.point]) {
      if (CLIP_INFO[name].into) f.stow(thing, use.point);
      else if (!hand) f.hold(thing, use.hand, { fingers: false });
    } else if (itemHand(name) && !CLIP_INFO[name].carry) {
      if (!hand && name === 'HoldItem') f.hold(thing, f.isLeftHanded ? 'L' : 'R', { fingers: false });
    } else {
      if (hand) f.release(hand);
      thing.removeFromParent();
    }
    this.furnish(name);
  }
  /** The clip's own things made for this body, and those of the clip before thrown away. */
  private furnish(name: ClipName | null): void {
    const f = this.flex;
    for (const p of this.things) {
      if (f.holding(p.hand) === p.object) f.release(p.hand);
      p.object.removeFromParent();
      p.object.traverse((o) => (o as THREE.Mesh).isMesh && ((o as THREE.Mesh).geometry.dispose(), ((o as THREE.Mesh).material as THREE.Material).dispose()));
    }
    this.things = name && this.furnished ? f.propsFor(name).filter((p) => p.world || p.borne || !this.held[p.hand]) : [];
    for (const p of this.things) f.propAt(p);
  }

  play(name: ClipName, opts: { fade?: number; speed?: number; loop?: boolean; mirror?: boolean; at?: number } = {}): THREE.AnimationAction | null {
    this.wait = null;
    this.clip = this.chosen = name;
    if (name === 'TPose') {
      this.furnish(null);
      this.flex.stop();
      return (this.action = null);
    }
    this.ready(name);
    return (this.action = this.flex.play(name, opts));
  }
  /** On to a clip by itself: what was chosen stays chosen. */
  private goOn(name: ClipName): void {
    const chosen = this.chosen;
    this.play(name);
    this.chosen = chosen;
  }
  /** The same clip from its start, and the gesture over it. */
  replay(fade = 0): void {
    this.play(this.clip, { fade });
    if (this.over) this.flex.gesture(this.over, { fade });
  }
  gesture(name: ClipName | null): void {
    this.over = name;
    if (name) this.ready(name);
    this.flex.gesture(name);
  }

  get time(): number {
    return this.action?.time ?? 0;
  }
  get duration(): number {
    return CLIP_INFO[this.clip].duration;
  }
  get playing(): THREE.AnimationAction | null {
    return this.action;
  }
  /** Puts the clip at a time and shows it, for a clip that stands still. */
  seek(t: number): void {
    const a = this.action;
    if (!a) return;
    const d = a.getClip().duration;
    a.paused = false;
    a.enabled = true;
    a.time = CLIP_INFO[this.clip].loop ? ((t % d) + d) % d : Math.min(Math.max(t, 0), d);
    this.wait = null;
    this.flex.update(0);
  }

  /** Change what the face does, and tell the character. */
  setFace(change: Partial<Actor['face']> = {}): void {
    Object.assign(this.face, change);
    const e = this.flex.expression;
    e.acting = e.blinking = e.wandering = this.face.alive;
    e.talking = this.face.talking;
    e.face = this.face.held;
    this.flex.bearing.follow = this.face.body;
  }
  /** Where its eyes are, in the scene. */
  eyes(out = new THREE.Vector3()): THREE.Vector3 {
    return this.flex.getBone('Head').localToWorld(out.copy(this.flex.expression.eyeAt));
  }

  update(dt: number): void {
    this.flex.expression.lookAt(this.eyesOn);
    this.flex.update(dt);
    // (what a clip takes up or leaves is in the hand or stands, as the clip has it now)
    for (const p of this.things) if (p.from !== undefined || p.to !== undefined || p.strung || p.cords || p.whirl || p.works || p.tossed) this.flex.propAt(p, this.flex.clipTime);
    if (this.wait && dt > 0 && (this.wait.left -= dt) <= 0) this.goOn(this.wait.next);
  }

  // ---- things --------------------------------------------------------------------

  setProps(props: { L?: string; R?: string }): void {
    for (const hand of ['L', 'R'] as const) {
      const was = this.held[hand];
      if (was) {
        if (this.flex.holding(hand) === was) this.flex.release(hand);
        was.removeFromParent();
        delete this.held[hand];
      }
      const make = PROPS[props[hand] ?? ''];
      if (make) this.flex.hold((this.held[hand] = make()), hand);
    }
    this.props = { ...props };
  }

  /** A bone's place in the scene. */
  bone(name: BoneName, out = new THREE.Vector3()): THREE.Vector3 {
    return this.flex.getBone(name).getWorldPosition(out);
  }
  /** A hand's grip point in the scene: the middle of the fist. */
  grip(hand: 'L' | 'R', out = new THREE.Vector3()): THREE.Vector3 {
    return this.flex.grips[hand].getWorldPosition(out);
  }

  dispose(): void {
    clearTimeout(this.refine);
    this.root.removeFromParent();
    this.flex.dispose();
  }
}
