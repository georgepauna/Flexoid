// Scenes played by a cast, filmed by a camera that is told its shots: the bench for what flexoids do when they act.
// The scenes are listed in scenes.ts; each has its sheet and its place in files of its own, and cues.ts runs them.
import * as THREE from 'three';
import { Cast, solidWorld } from '../../src';
import { Actor } from './actor';
import type { App, View } from './app';
import { Player, Show } from './cues';
import { SceneDef, SCENES } from './scenes';
import type { StageSet } from './set';
import { SKY } from './stage';
import { Action, Block, el, Page, Tool } from './ui';

/** One scene as it stands in the view: its place, its cast as far as it is made, and the show once all are there. */
interface Playing {
  def: SceneDef;
  set: StageSet;
  cast: Cast;
  players: Player[];
  /** How many of their faces are painted fine, and whether one is being painted. */
  faces: number;
  painting: boolean;
}
/** The side of a face painted for a scene, pixels: fine enough for a head that fills the picture, and a second and a half each on a handheld. */
const FACE = 768;

/** Who is in it, for whoever chooses a scene (a crowd has no names). */
const cast = (d: SceneDef) => Object.values(d.names).filter((n) => n.trim()).join(', ');

export class Scene implements View {
  name = 'scene';
  label = 'Scenes';
  icon = 'scene' as const;
  place = 'play' as const;
  film = true;
  private now: Playing | null = null;
  /** Which of the scenes is played. */
  picked = 0;
  show: Show | null = null;
  /** The pad's own camera in place of the shots. */
  private free = false;
  /** A camera put somewhere by hand, for a look at a moment from where no shot of the scene stands (`scripts/dev/scene-shot.cjs`). */
  look: { from: THREE.Vector3; at: THREE.Vector3; fov: number } | null = null;
  private loop = true;
  private held = 0;
  private line = el('div', 'said');
  /** What a scene lays over its picture: black for a cut to black, and the bars of a picture wider than the screen. */
  private black = el('div', 'black');
  private mattes = [el('div', 'matte top'), el('div', 'matte low')];
  private wide = { from: new THREE.Vector3(), at: new THREE.Vector3(), fov: 30 };
  private said = '';
  private shotShown = -1;
  private shown = false;
  private light: { key: number; env: number; rim: number } | null = null;

  constructor(private app: App) {
    this.line.hidden = true;
  }

  /** Another of the scenes, by its place in the list or its name: its place is built, and its cast after it. */
  pick(which: number | string): void {
    const i = typeof which === 'number' ? ((which % SCENES.length) + SCENES.length) % SCENES.length : Math.max(0, SCENES.findIndex((d) => d.name === which));
    if (this.now && i === this.picked) return;
    this.strike();
    this.picked = i;
    if (this.shown) this.raise();
    this.app.changed();
  }
  /** The scene that was played is taken down: its people, its place. */
  private strike(): void {
    const n = this.now;
    if (!n) return;
    for (const p of n.players) n.cast.remove(p.body), p.actor.dispose();
    n.set.root.removeFromParent();
    n.set.dispose();
    this.now = this.show = null;
  }
  /** The place of the picked scene is put up, and lit as it asks. */
  private raise(): void {
    const { stage } = this.app, def = SCENES[this.picked];
    if (!this.now) {
      const set = def.set();
      this.now = { def, set, cast: new Cast({ terrain: solidWorld(set.solids, set.ground) }), players: [], faces: 0, painting: false };
    }
    const set = this.now.set;
    stage.scene.add(set.root);
    stage.scene.background = new THREE.Color(set.sky);
    this.light ??= { key: stage.key.intensity, env: stage.scene.environmentIntensity, rim: stage.rim.intensity };
    this.lit(set);
    this.bars();
    this.black.style.opacity = '0';
  }
  relit(): void {
    const { stage } = this.app;
    if (this.light) this.light = { key: stage.key.intensity, env: stage.scene.environmentIntensity, rim: stage.rim.intensity };
  }
  /** The place lit as it asks at this moment: a set may dim its lamps as the scene goes. */
  private lit(set: StageSet): void {
    const { stage } = this.app, l = this.light!;
    stage.key.intensity = l.key * set.light;
    stage.scene.environmentIntensity = l.env * set.light;
    stage.rim.intensity = l.rim * set.rim;
    (stage.scene.background as THREE.Color).set(set.sky);
  }
  /** The bars of a picture wider than the screen, and how much taller than the picture the screen is. */
  private bars(): number {
    const cv = this.app.stage.canvas, w = cv.clientWidth || 1, h = cv.clientHeight || 1, aspect = SCENES[this.picked].aspect, band = aspect ? Math.min(h, w / aspect) : h;
    for (const m of this.mattes) m.style.height = `${(h - band) / 2}px`;
    this.line.style.bottom = band < h - 60 ? '1.5%' : '';
    return h / band;
  }
  /** The cast is made one a frame, so that the page does not stand still for all of them. */
  private build(): void {
    const n = this.now;
    if (!n) return;
    const names = Object.keys(n.def.casting), i = n.players.length;
    if (i < names.length) {
      const name = names[i], actor = new Actor(n.def.casting[name], this.app.settings.level, n.def.names[name], false);
      actor.rest = null;
      // (not to be seen before all are there and stand where the scene has them)
      actor.root.visible = false;
      n.set.root.add(actor.root);
      n.players.push({ name, actor, body: n.cast.add(actor.flex, { root: actor.root, play: (clip, opts) => actor.play(clip, opts) }) });
      this.app.hud.toast(`${n.def.names[name]} (${i + 1}/${names.length})`);
      return;
    }
    // Their faces are painted fine before the scene begins, one after another. Left to each actor they are all painted
    // at once while it plays, each taking its slice between two frames: a cast of seven starts at ten frames a second.
    if (n.faces < names.length) {
      if (n.painting) return;
      const p = n.players[n.faces], done = () => void (this.now === n && ((n.painting = false), n.faces++));
      n.painting = true;
      this.app.hud.toast(`${n.def.names[p.name]}'s face (${n.faces + 1}/${names.length})`);
      return void p.actor.fine(FACE, 40).then(done, done);
    }
    for (const p of n.players) p.actor.root.visible = true;
    const staged = n.def.stage(n.set);
    staged.furnish?.(Object.fromEntries(n.players.map((p) => [p.name, p])));
    this.show = new Show(n.cast, n.players, staged.sheet, staged.length, staged.begin);
    this.app.changed();
  }
  get ready(): boolean {
    return !!this.show;
  }

  enter(): void {
    const { stage, hud } = this.app;
    this.shown = true;
    this.raise();
    hud.overlay.append(...this.mattes, this.black, this.line);
    stage.scaleTo(1);
    stage.minDist = 0.6;
    stage.maxDist = 14;
    stage.place(0.5, 0.25, 8, new THREE.Vector3(0, 1, 0), true);
    this.show?.restart();
  }
  leave(): void {
    const { stage } = this.app;
    this.shown = false;
    this.now?.set.root.removeFromParent();
    stage.scene.background = new THREE.Color(SKY);
    if (this.light) (stage.key.intensity = this.light.key), (stage.scene.environmentIntensity = this.light.env), (stage.rim.intensity = this.light.rim);
    stage.shot = null;
    this.line.remove();
  }

  /** The scene as it is at a time, for a look at it. */
  seek(t: number): void {
    if (t <= 0) this.show?.restart();
    else this.show?.seek(t);
    this.held = 0;
  }
  private cut(d: 1 | -1): void {
    const s = this.show;
    if (!s) return;
    const now = s.view.shot, to = THREE.MathUtils.clamp(d < 0 && s.time - s.shots[now].t > 1.5 ? now : now + d, 0, s.shots.length - 1);
    this.seek(s.shots[to].t + 0.02);
  }

  update(_dt: number, sim: number): void {
    const s = this.show, stage = this.app.stage;
    if (!s) return void this.build();
    if (s.time < s.length) s.update(sim);
    else if (this.loop && (this.held += sim) > 1.5) (this.held = 0), s.restart();
    // a wide picture is the middle of the screen: the camera sees as much more as the bars cover
    const over = this.bars(), seen = this.look ?? s.view;
    this.wide.from.copy(seen.from);
    this.wide.at.copy(seen.at);
    this.wide.fov = over > 1 ? 2 * Math.atan(Math.tan((seen.fov * Math.PI) / 360) * over) * (180 / Math.PI) : seen.fov;
    if (s.view.shot !== this.shotShown) (this.shotShown = s.view.shot), this.app.changed();
    stage.shot = this.free ? null : this.wide;
    this.lit(this.now!.set);
    this.black.style.opacity = String(this.free ? 0 : s.black);
    const names = this.now!.def.names, line = s.line ? `${names[s.line.who] ? names[s.line.who] + ':  ' : ''}${s.line.text}` : '';
    if (line !== this.said) {
      this.said = line;
      this.line.textContent = line;
      this.line.hidden = !line;
    }
  }

  who(): string {
    return '';
  }
  deck(): { label: string; at: number | null } {
    const s = this.show, title = SCENES[this.picked].title;
    return s ? { label: `${title}: ${s.view.name}`, at: Math.min(1, s.time / s.length) } : { label: `${title}: the cast is coming`, at: null };
  }
  scrub(u: number): void {
    if (this.show) this.seek(u * this.show.length);
  }
  tools(): Tool[] {
    return [
      { icon: 'again', label: 'From the top', run: () => this.seek(0) },
      { icon: 'near', label: 'Your own camera', on: this.free, run: () => ((this.free = !this.free), this.app.changed()) },
    ];
  }

  actions(): Action[] {
    return [
      { keys: ['a'], label: this.app.paused ? 'Play' : 'Pause', run: () => this.app.pause() },
      { keys: ['x'], label: 'From the top', run: () => this.seek(0) },
      { keys: ['l1', 'r1'], label: 'Shot', run: (d) => this.cut(d) },
      { keys: ['y'], label: 'Own camera', on: this.free, run: () => ((this.free = !this.free), this.app.changed()) },
      { keys: ['left', 'right'], label: `Scene: ${SCENES[this.picked].title}`, run: (d) => this.pick(this.picked + d) },
    ];
  }

  page(): Page {
    const s = this.show, def = SCENES[this.picked];
    const blocks: Block[] = [
      { kind: 'chips', label: 'Scene', options: SCENES.map((d, i) => ({ label: d.title, note: cast(d), current: i === this.picked, pick: () => this.pick(i) })) },
      { kind: 'head', label: def.title, note: `With ${cast(def)}.` },
      ...(s ? [{ kind: 'chips', label: 'Shots', options: s.shots.map((c, i) => ({ label: `${c.t.toFixed(0)} s  ${c.shot.name ?? `shot ${i + 1}`}`, current: i === s.view.shot, pick: () => this.seek(c.t + 0.02) })) } as Block] : [{ kind: 'note', label: 'The cast is being dressed, one after another.' } as Block]),
      { kind: 'toggle', label: 'Your own camera', note: 'Go round the scene while it plays', on: this.free, flip: () => ((this.free = !this.free), this.app.changed()) },
      { kind: 'toggle', label: 'Again when it ends', on: this.loop, flip: () => ((this.loop = !this.loop), this.app.changed()) },
    ];
    return { title: 'Scenes', blocks };
  }
}
