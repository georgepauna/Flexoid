// A person on a turntable: the picture's half of it. What is chosen, step by step, is in steps.ts.
import * as THREE from 'three';
import { ClipName, CLIP_INFO, ClipGroup, Hologram, Locomotion, modelled, SlotId, surfaceKind, resolveStyle } from '../../src';
import { forest, Forest } from '../forest';
import type { Actor } from './actor';
import { App, Ground, GROUNDS, View } from './app';
import { randomise } from './filter';
import { CLIP_LIST, stepClip, stepPreset } from './lists';
import { Past } from './past';
import { SKY, turntable } from './stage';
import { page } from './steps';
import { castAgain, castKept, castOpen, castShown, takePerson } from './take';
import type { Action, Block, Page, Section, Tool } from './ui';

/** What of a figure the picture is of: its middle and how much of it is seen, in its own height; and from which side. */
const LOOKS = { whole: [0.5, 1.1, 0], head: [0.94, 0.27, 0], top: [0.685, 0.6, 0], arms: [0.62, 0.62, 0], waist: [0.53, 0.48, 0], legs: [0.27, 0.6, 0], feet: [0.1, 0.36, 0], behind: [0.66, 0.74, 1] } as const;
type Look = keyof typeof LOOKS;
const AT: Partial<Record<SlotId, Look>> = {
  hair: 'head', beard: 'head', hat: 'head', glasses: 'head', mask: 'head', ears: 'head', neck: 'top', top: 'top', harness: 'top', shoulders: 'top', gloves: 'arms', arms: 'arms', falsehand: 'arms',
  belt: 'waist', hip: 'waist', bottom: 'legs', legs: 'legs', falseleg: 'legs', boots: 'feet', back: 'behind', cape: 'behind',
};
const LAMPS = /^(hurricane|oillamp|lantern|torch|candle)_glow$/;

export class People implements View {
  name = 'people';
  label = 'People';
  icon = 'people' as const;
  place = 'people' as const;
  sections: Section[] = [
    { id: 'who', label: 'Who', icon: 'who' },
    { id: 'body', label: 'Body', icon: 'body' },
    { id: 'face', label: 'Face', icon: 'face' },
    { id: 'wear', label: 'Wear', icon: 'wear' },
    { id: 'move', label: 'Move', icon: 'move' },
  ];
  /** Which part of a step is open, which slot, which adjustment of what is worn there, which clips, which hand. */
  readonly open = { body: 'kind', face: 'hair', wear: 'outfit' as SlotId | 'outfit', move: 'clips', adjust: null as string | null, group: 'Basics' as ClipGroup, mood: '', hand: 'R' as 'L' | 'R', kind: '' };
  /** The legs at any speed, in place of one clip. */
  going: Locomotion | null = null;
  readonly gait = { speed: 1.3, height: 0.5, top: 'leaps' as 'leaps' | 'sprint' };
  private table = new THREE.Group();
  private disc: THREE.Mesh;
  private spin = false;
  /** All of the figure, whatever is changed. */
  private wide = false;
  private look: Look = 'whole';
  private lift = 0;
  private queue = new Map<string, () => void>();
  private picture = new Hologram();
  private wood: Forest | null = null;
  private woodOf = '';
  private clock = 0;
  private lampBox = new THREE.Box3();
  private lampAt = new THREE.Vector3();
  private pasts: Past[] = [];

  constructor(readonly app: App) {
    this.disc = turntable();
    this.table.add(this.disc);
    Object.assign(this.open, app.kept<{ open?: object }>('people')?.open, { adjust: null });
  }

  get actor(): Actor {
    return this.app.actor();
  }

  // ---- on and off ---------------------------------------------------------------------

  enter(): void {
    const { stage } = this.app;
    stage.scene.add(this.table);
    stage.inset = { top: 44, bottom: 52 };
    stage.lamp = 4.2;
    stage.scaleTo(1);
    stage.minDist = 0.4;
    stage.maxDist = 14;
    this.seat();
    this.relit();
    this.frame(true);
    this.past().note();
    if (!this.back) (this.back = true), castAgain(this.app, this.app.kept<{ cast?: never }>('people')?.cast);
  }
  private back = false;
  state(): unknown {
    return { open: this.open, cast: castKept(this.app) };
  }
  /** The cast that is open (for a script that looks at it). */
  get cast(): unknown {
    return castOpen();
  }
  leave(): void {
    const { stage } = this.app, a = this.actor;
    this.halt();
    this.picture.remove();
    this.fell();
    stage.inset = { top: 0, bottom: 0 };
    stage.lamp = 6;
    stage.scene.background = new THREE.Color(SKY);
    stage.scene.fog = null;
    stage.aim();
    stage.scene.remove(this.table);
    this.table.remove(a.root);
    a.root.rotation.set(0, 0, 0);
    a.furnished = false;
    a.replay();
  }
  private seat(turn = 0): void {
    const a = this.actor;
    a.rest = 'Idle';
    a.furnished = true;
    a.root.position.set(0, 0, 0);
    a.root.rotation.set(0, turn, 0);
    this.table.add(a.root);
    a.replay();
  }
  /** The other of the two characters onto the turntable. */
  other(): void {
    const was = this.actor;
    this.halt();
    this.table.remove(was.root);
    was.furnished = false;
    this.app.active = 1 - this.app.active;
    this.seat(was.root.rotation.y);
    this.frame();
    this.past().note();
    this.app.changed();
  }

  // ---- what was, to go back to -----------------------------------------------------------

  private past(): Past {
    const i = this.app.active;
    return (this.pasts[i] ??= new Past(
      () => JSON.stringify({ config: this.app.actor(i).config, preset: this.app.actor(i).preset }),
      (json) => {
        const { config, preset } = JSON.parse(json);
        this.app.actor(i).setConfig(config, preset);
      },
      () => this.app.changed(),
    ));
  }
  undo(d: -1 | 1): void {
    this.past().go(d);
  }
  remade(a: Actor): void {
    if (this.app.view !== this || a !== this.actor) return;
    this.past().note();
    castShown(this.app);
    if (this.going && this.goingOf !== a.flex) this.halt();
  }
  private goingOf: unknown = null;

  // ---- the camera ------------------------------------------------------------------------

  /** The camera on the whole figure, or on what is being changed. */
  private frame(snap = false): void {
    const { stage } = this.app, h = this.actor.height, look = this.wide ? 'whole' : this.look, [mid, seen, back] = LOOKS[look];
    // turned to its back for what is worn there, and to its front again; left where it was put otherwise
    const turned = Math.cos(stage.goal.yaw) < -0.2, yaw = snap && !back ? 0.42 : back && !turned ? Math.PI - 0.45 : !back && turned && this.wasBack ? 0.42 : stage.goal.yaw;
    this.wasBack = !!back;
    stage.place(yaw, look === 'feet' ? 0.3 : look === 'whole' ? 0.13 : 0.06, stage.fit(h * (look === 'whole' ? 0.62 : seen * 0.7), h * seen), new THREE.Vector3(0, h * mid, 0), snap);
    this.lift = 0;
  }
  private wasBack = false;
  /** What is open now says what the camera looks at. */
  aimAt(slot: SlotId | Look | null): void {
    const next = (slot && (slot in LOOKS ? (slot as Look) : AT[slot as SlotId])) || 'whole';
    if (next === this.look || !this.app.settings.follow) return;
    this.look = next;
    this.frame();
  }
  went(section: string): void {
    const o = this.open;
    this.aimAt(section === 'face' ? 'head' : section === 'wear' && o.wear !== 'outfit' ? o.wear : 'whole');
  }
  resized(): void {
    this.frame();
  }

  // ---- motion ------------------------------------------------------------------------------

  play(name: ClipName): void {
    const a = this.actor;
    this.halt();
    if (a.over && !CLIP_INFO[name].speed) a.gesture(null);
    a.play(name);
    if (a.over) a.gesture(a.over);
    this.open.group = CLIP_INFO[name].group;
    this.app.pause(false);
  }
  /** Arms over the legs: a walk, if nothing walks. */
  over(name: ClipName | null): void {
    const a = this.actor;
    if (name && !this.going && !CLIP_INFO[a.clip].speed) a.play('Walk');
    a.gesture(a.over === name ? null : name);
    this.app.pause(false);
  }
  /** The legs at any speed there is, as a game has them. */
  go(change: Partial<People['gait']> = {}): void {
    const a = this.actor;
    Object.assign(this.gait, change);
    if (!this.going) {
      a.play('Walk');
      this.going = new Locomotion(a.flex, { play: (n, o) => a.play(n, o) });
      this.goingOf = a.flex;
    }
    this.app.pause(false);
  }
  jump(): void {
    this.go();
    this.going!.update(0, this.gait.speed);
    this.going!.jump(this.gait.height);
  }
  halt(): void {
    if (!this.going) return;
    this.going.reset();
    this.going = null;
    this.actor.root.position.y = 0;
  }

  /** Coalesces what a dragged slider asks for into one change a frame. */
  later(key: string, fn: () => void): void {
    this.queue.set(key, fn);
  }

  // ---- the frame -------------------------------------------------------------------------------

  update(dt: number, sim: number): void {
    const { input, stage, settings } = this.app, a = this.actor, h = a.height;
    for (const fn of this.queue.values()) fn();
    this.queue.clear();
    a.root.rotation.y += input.lx * 2.6 * dt + (this.spin ? 0.6 * dt : 0);
    this.lift = THREE.MathUtils.clamp(this.lift - input.ly * 0.9 * dt + input.lift * 0.004, -0.6, 0.7);
    if (this.going && sim > 0) {
      this.going.top = this.gait.top;
      this.going.update(sim, this.gait.speed);
      a.root.position.y = this.going.rise;
    }
    a.update(sim);
    const look = this.wide ? 'whole' : this.look, t = stage.goal.target;
    // the face wherever the pose has it; the whole of one who lies down, too
    if (look === 'head') a.bone('Head', t).add(new THREE.Vector3(0, (0.055 + this.lift * 0.2) * h, 0));
    else t.set(0, h * (LOOKS[look][0] + this.lift), 0);
    if (look === 'whole') {
      const hips = a.bone('Hips', this.lampAt);
      (t.x = hips.x), (t.z = hips.z);
    }
    if (this.wood) {
      let lamp: THREE.Object3D | null = null;
      this.table.traverseVisible((o) => void (LAMPS.test(o.name) && (lamp = o)));
      this.wood.light(lamp && this.lampBox.setFromObject(lamp).getCenter(this.lampAt));
      this.wood.update((this.clock += sim));
    }
    // (what has been drawn anew since is taken in as well; what is held is passed over)
    if (settings.holo) this.picture.add(a.root);
  }

  // ---- the ground behind ------------------------------------------------------------------------

  private fell(): void {
    if (!this.wood) return;
    this.app.stage.scene.remove(this.wood.group);
    this.wood.dispose();
    this.wood = null;
  }
  relit(): void {
    const { stage, settings: s } = this.app, style = resolveStyle(s.style), wooded = s.ground === 'wood';
    // the wood is grown for a way of being drawn, and again only for another
    const kind = wooded ? surfaceKind(style.surface) + (surfaceKind(style.surface) === 'real' ? style.surface : '') : '';
    if (kind !== this.woodOf) this.fell();
    this.woodOf = kind;
    stage.key.color.set(0xfff4e8);
    stage.rim.color.set(0xdfe8ff);
    stage.scene.fog = null;
    stage.scene.background = new THREE.Color(GROUNDS[wooded ? 'night' : (s.ground as keyof typeof GROUNDS)]);
    if (wooded) {
      if (!this.wood) stage.scene.add((this.wood = forest(style)).group);
      this.wood.dress(stage.scene, stage.key, stage.rim);
    }
    this.disc.visible = !wooded;
    if (!s.holo) this.picture.remove();
    // a face in a realistic style wants its shadows fine
    stage.scaleTo(modelled(style) && this.look === 'head' && !this.wide ? 0.4 : 1);
  }
  display(): Block[] {
    const s = this.app.settings, grounds: [Ground, string][] = [['sky', 'Sky'], ['paper', 'Paper'], ['grey', 'Grey'], ['night', 'Night'], ['wood', 'A wood at dusk']];
    return [
      { kind: 'chips', label: 'Behind them', options: grounds.map(([g, label]) => ({ label, current: s.ground === g, note: g === 'wood' ? 'A lantern in the hand lights it' : undefined, swatch: g === 'wood' ? '#3b4a3a' : GROUNDS[g], pick: () => ((s.ground = g), this.app.relight(), this.app.changed()) })) },
      { kind: 'toggle', label: 'Hologram', note: 'A picture made of light, with the room to be seen through it', on: s.holo, flip: () => ((s.holo = !s.holo), this.app.relight(), this.app.changed()) },
    ];
  }

  // ---- what is offered ---------------------------------------------------------------------------

  page(section: string): Page {
    return page(this, section);
  }
  take(): Page {
    return takePerson(this);
  }
  deck(): { label: string; at: number | null } {
    const a = this.actor;
    if (this.going) return { label: `${this.gait.speed.toFixed(1)} m/s · ${this.going.clip ? CLIP_INFO[this.going.clip].label : ''}`, at: null };
    return { label: CLIP_INFO[a.clip].label + (a.over ? ` + ${CLIP_INFO[a.over].label}` : ''), at: a.duration ? Math.min(1, a.time / a.duration) : 0 };
  }
  scrub(u: number): void {
    const a = this.actor;
    a.seek(u * a.duration);
  }
  tools(): Tool[] {
    const app = this.app, p = this.past();
    return [
      { icon: 'undo', label: 'Undo', left: true, off: !p.can(-1), run: () => p.go(-1) },
      { icon: 'redo', label: 'Redo', left: true, off: !p.can(1), run: () => p.go(1) },
      { icon: 'dice', label: 'Surprise me', run: () => randomise(this.actor) },
      { icon: this.wide || this.look === 'whole' ? 'near' : 'whole', label: this.wide || this.look === 'whole' ? 'Closer' : 'Whole figure', run: () => this.closer() },
      { icon: 'spin', label: 'Turn the table', on: this.spin, run: () => ((this.spin = !this.spin), app.changed()) },
    ];
  }
  private closer(): void {
    if (this.wide || this.look === 'whole') (this.wide = false), this.look === 'whole' && (this.look = 'head');
    else this.look === 'head' && this.app.section !== 'face' ? (this.look = 'whole') : (this.wide = true);
    this.frame();
    this.app.relight();
    this.app.changed();
  }
  actions(): Action[] {
    const app = this.app, a = this.actor, shut = app.fold === 'shut';
    return [
      ...(shut ? ([{ keys: ['left', 'right'], label: 'Who', repeat: true, run: (d) => stepPreset(a, d) }, { keys: ['up', 'down'], label: 'Clip', repeat: true, run: (d) => (this.halt(), stepClip(a, d)) }] as Action[]) : []),
      { keys: ['x'], label: 'Surprise me', run: () => randomise(a) },
      { keys: ['y'], label: app.paused ? 'Play' : 'Pause', run: () => app.pause(), on: app.paused },
      { keys: ['r3'], label: 'Closer, whole', run: () => this.closer() },
      { keys: ['l3'], label: 'Undo', run: () => this.undo(-1) },
      { pad: 'L stick', label: 'Turn, raise' },
      { pad: 'R stick', label: 'Camera' },
      { pad: 'L2 R2', label: 'Zoom' },
    ];
  }
  who(): string {
    return '';
  }
  hears(): boolean {
    return this.app.section === 'move';
  }
  /** Which clip after this one, for a list that is gone through. */
  static readonly clips = CLIP_LIST;
}
