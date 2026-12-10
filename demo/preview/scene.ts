// A scene played by a cast, filmed by a camera that is told its shots: the bench for what flexoids do when they act.
// The scene itself is in breakfast.ts, the sheet that runs it in cues.ts, the place in flat.ts.
import * as THREE from 'three';
import { Cast, solidWorld } from '../../src';
import { Actor } from './actor';
import type { App, View } from './app';
import { breakfast, CASTING, NAMES } from './breakfast';
import { Player, Show } from './cues';
import { Flat } from './flat';
import { SKY } from './stage';
import { Action, el, Menu } from './ui';

export class Scene implements View {
  name = 'scene';
  label = 'Scene';
  private flat = new Flat();
  private cast = new Cast({ terrain: solidWorld(this.flat.solids) });
  private players: Player[] = [];
  show: Show | null = null;
  /** The pad's own camera in place of the shots. */
  private free = false;
  /** A camera put somewhere by hand, for a look at a moment from where no shot of the scene stands (`scripts/dev/scene-shot.cjs`). */
  look: { from: THREE.Vector3; at: THREE.Vector3; fov: number } | null = null;
  private loop = true;
  private held = 0;
  private line = el('div', 'line');
  private said = '';
  private dark = new THREE.Color('#1b1d21');

  constructor(private app: App) {
    this.line.hidden = true;
  }

  /** The cast is made one a frame the first time the view is shown, so that the page does not stand still for all five. */
  private build(): void {
    const names = Object.keys(CASTING), i = this.players.length;
    if (i < names.length) {
      const name = names[i], actor = new Actor(CASTING[name], this.app.settings.level, NAMES[name]);
      actor.rest = null;
      this.flat.root.add(actor.root);
      this.players.push({ name, actor, body: this.cast.add(actor.flex, { root: actor.root, play: (clip, opts) => actor.play(clip, opts) }) });
      this.app.hud.toast(`${NAMES[name]} (${i + 1}/${names.length})`);
      return;
    }
    const scene = breakfast(this.flat);
    scene.furnish(Object.fromEntries(this.players.map((p) => [p.name, p])));
    this.show = new Show(this.cast, this.players, scene.sheet, scene.length, scene.begin);
    this.app.changed();
  }
  get ready(): boolean {
    return !!this.show;
  }

  enter(): void {
    const { stage, hud } = this.app;
    stage.scene.add(this.flat.root);
    stage.scene.background = this.dark;
    hud.overlay.append(this.line);
    stage.minDist = 0.6;
    stage.maxDist = 14;
    stage.place(0.5, 0.25, 8, new THREE.Vector3(0, 1, 0), true);
    this.show?.restart();
  }
  leave(): void {
    const { stage } = this.app;
    stage.scene.remove(this.flat.root);
    stage.scene.background = new THREE.Color(SKY);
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
    stage.shot = this.free ? null : this.look ?? s.view;
    const line = s.line ? `${NAMES[s.line.who] ? NAMES[s.line.who] + ':  ' : ''}${s.line.text}` : '';
    if (line !== this.said) {
      this.said = line;
      this.line.textContent = line;
      this.line.hidden = !line;
    }
  }

  who(): string {
    const s = this.show;
    return s ? `${s.view.name}  ·  ${s.time.toFixed(1)} / ${s.length} s` : 'building the cast…';
  }

  actions(): Action[] {
    return [
      { keys: ['a'], label: this.app.paused ? 'Play' : 'Pause', run: () => this.app.pause() },
      { keys: ['x'], label: 'From the top', run: () => this.seek(0) },
      { keys: ['l1', 'r1'], label: 'Shot', run: (d) => this.cut(d) },
      { keys: ['y'], label: 'Own camera', on: this.free, run: () => ((this.free = !this.free), this.app.changed()) },
    ];
  }

  menu(): Menu {
    const s = this.show;
    return {
      title: 'Scene',
      items: [
        { kind: 'do', label: 'From the top', run: () => this.seek(0) },
        { kind: 'pick', label: 'Shot', value: s ? s.view.name : '…', step: (d) => this.cut(d), list: () => (s ? s.shots.map((c, i) => ({ label: `${c.t.toFixed(1)}  ${c.shot.name ?? `shot ${i + 1}`}`, current: i === s.view.shot, pick: () => this.seek(c.t + 0.02) })) : []) },
        { kind: 'toggle', label: 'Own camera', on: this.free, flip: () => ((this.free = !this.free), this.app.changed()) },
        { kind: 'toggle', label: 'Again when it ends', on: this.loop, flip: () => ((this.loop = !this.loop), this.app.changed()) },
        this.app.displayMenu(),
      ],
    };
  }
}
