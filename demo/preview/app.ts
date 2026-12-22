// What the views share: the stage, the input, the two characters, time, the menu and what is kept between runs.
import { ClipMark, ClipName, CLIP_INFO, FlexoidConfig, PRESETS, STYLE_NAMES, StyleName, styleScene } from '../../src';
import { Actor, Level } from './actor';
import { Button, Input } from './input';
import { Stage } from './stage';
import { Act, Action, Hud, Item, Menu, MenuHost, renderMenu, Snap } from './ui';

declare const __VERSION__: string | undefined;
declare const __BUILT__: string | undefined;

export interface View {
  name: string;
  label: string;
  enter(): void;
  leave(): void;
  /** `dt` is the frame's own time, `sim` the time that passes for the characters and the world (none while paused). */
  update(dt: number, sim: number): void;
  menu(): Menu;
  actions(): Action[];
  /** A flexoid was changed: its outfit, its body, anything of it. */
  remade?(actor: Actor): void;
  /** The light was set anew, for another style. */
  relit?(): void;
  /** One line for the bar. */
  who(): string;
  onMark?(mark: ClipMark, clip: ClipName, actor: Actor): void;
  /** False for a moment that is not worth a line on the screen. */
  hears?(mark: ClipMark): boolean;
}

interface Saved {
  configs?: (FlexoidConfig | null)[];
  presets?: (string | null)[];
  clips?: ClipName[];
  view?: string;
  settings?: Partial<App['settings']>;
}
const STORE = 'flexoid-preview-1';
export const SPEEDS = [1, 0.5, 0.25, 0.1];
const LEVELS: [Level, string][] = [[null, 'Full'], [0, 'Game 0'], [1, 'Game 1'], [2, 'Game 2'], [3, 'Game 3']];
const START = ['Outlaw', 'Scrapper'];
/** Seconds a button is down before it is held and no longer a tap. */
const HOLD = 0.3;

/** What the Android shell offers the page (android/…/MainActivity.kt); absent in a browser. */
interface Host {
  info(): string;
  up(): void;
  hasPanel(): boolean;
  panel(on: boolean): void;
}
export const host: Host | undefined = (window as any).FlexoidHost;
export const CHANNEL = 'flexoid-preview';

export class App {
  readonly stage: Stage;
  readonly input: Input;
  readonly hud: Hud;
  readonly menu = new MenuHost();
  readonly actors: Actor[] = [];
  /** Which of the two the pad and the wardrobe have. */
  active = 0;
  speed = 1;
  paused = false;
  settings = { style: 'inked' as StyleName, ink: true, scale: 1, stats: true, hints: true, level: null as Level, panel: true };
  views: View[] = [];
  view!: View;
  readonly version = typeof __VERSION__ === 'string' ? __VERSION__ : 'dev';
  private saved: Saved;
  private dirty = true;
  private holding: Button | null = null;
  private saveTimer = 0;
  private frames = 0;
  private last = performance.now();
  private up = false;
  private channel = new BroadcastChannel(CHANNEL);
  private paneled = false;

  constructor() {
    this.saved = load();
    Object.assign(this.settings, this.saved.settings);
    this.stage = new Stage(document.getElementById('view') as HTMLCanvasElement);
    this.stage.scale = this.settings.scale;
    this.restyle();
    this.stage.resize();
    this.input = new Input(this.stage.canvas);
    this.hud = new Hud(() => this.menu.toggle());
    this.hud.choose = (act) => act.hold && this.menu.choose(act.hold().title, act.hold().list);
    this.menu.onChange = () => (this.dirty = true);
    const where = host ? JSON.parse(host.info()) : { source: 'browser' };
    this.hud.ver.textContent = `${this.version} · ${where.source}`;
    this.hud.ver.title = typeof __BUILT__ === 'string' ? __BUILT__ : '';
    this.channel.onmessage = (e) => this.heard(e.data);
    if (host?.hasPanel() && this.settings.panel) host.panel(true);
  }

  /** Everyone drawn in a style, and the scene lit for it. */
  restyle(name = this.settings.style): void {
    const { stage, settings: s } = this;
    s.style = STYLE_NAMES.includes(name) ? name : 'inked';
    Actor.style = s.style;
    for (const a of this.actors) a?.restyle();
    stage.ink.enabled = styleScene(s.style, { renderer: stage.renderer, scene: stage.scene, key: stage.key, rim: stage.rim, ink: stage.ink }).ink && s.ink;
    this.view?.relit?.();
    this.changed();
  }

  // ---- characters -----------------------------------------------------------------

  /** The first is there from the start, the second is made when a view first asks for it. */
  actor(i = this.active): Actor {
    if (!this.actors[i]) {
      const preset = this.saved.configs?.[i] ? (this.saved.presets?.[i] ?? null) : START[i];
      const a = (this.actors[i] = new Actor(this.saved.configs?.[i] ?? PRESETS[START[i]], this.settings.level, 'AB'[i]));
      a.preset = preset;
      const clip = this.saved.clips?.[i];
      if (clip && CLIP_INFO[clip]) a.play(clip);
      a.onChange = () => (this.changed(), this.view.remade?.(a));
      a.onMark = (mark, clip, who) => {
        if (this.view.hears?.(mark) !== false) this.hud.tick(`${who.tag}  ${mark.kind} · ${mark.bone.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()}  ${mark.t.toFixed(2)}s`, mark.kind);
        this.view.onMark?.(mark, clip, who);
      };
    }
    return this.actors[i];
  }

  // ---- time ------------------------------------------------------------------------

  pause(on = !this.paused): void {
    this.paused = on;
    this.changed();
  }
  slower(): void {
    this.speed = SPEEDS[(SPEEDS.indexOf(this.speed) + 1) % SPEEDS.length];
    this.changed();
  }

  // ---- views -----------------------------------------------------------------------

  show(name: string): void {
    const next = this.views.find((v) => v.name === name) ?? this.views[0];
    if (next === this.view) return;
    this.view?.leave();
    this.view = next;
    this.hud.dock.replaceChildren();
    this.hud.side.replaceChildren();
    this.hud.overlay.replaceChildren();
    next.enter();
    this.menu.setRoot(() => next.menu());
    this.hud.setTabs(this.views, next.name, (n) => this.show(n));
    document.body.dataset.view = next.name;
    this.changed();
  }

  /** Something changed that the menu shows or that is kept: both follow, once a frame at most. */
  changed(): void {
    this.dirty = true;
    clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => this.save(), 500);
  }
  private save(): void {
    try {
      const data: Saved = {
        configs: [0, 1].map((i) => this.actors[i]?.config ?? this.saved.configs?.[i] ?? null),
        presets: [0, 1].map((i) => (this.actors[i] ? this.actors[i].preset : (this.saved.presets?.[i] ?? null))),
        clips: [0, 1].map((i) => this.actors[i]?.clip ?? this.saved.clips?.[i] ?? 'Idle'),
        view: this.view.name,
        settings: this.settings,
      };
      localStorage.setItem(STORE, JSON.stringify(data));
    } catch {
      // no storage: nothing is kept
    }
  }

  /** The rows every view's menu ends with. */
  displayMenu(): Item {
    const s = this.settings;
    const level = () => LEVELS.findIndex(([l]) => l === s.level);
    const setLevel = (l: Level) => {
      s.level = l;
      for (const a of this.actors) a?.setLevel(l);
      this.changed();
    };
    return {
      kind: 'sub',
      label: 'Display & time',
      menu: () => ({
        title: 'Display & time',
        items: [
          { kind: 'toggle', label: 'Paused', on: this.paused, flip: () => this.pause() },
          { kind: 'pick', label: 'Speed', value: `${this.speed}×`, step: (d) => ((this.speed = SPEEDS[(SPEEDS.indexOf(this.speed) + d + SPEEDS.length) % SPEEDS.length]), this.changed()), list: () => SPEEDS.map((v) => ({ label: `${v}×`, current: v === this.speed, pick: () => ((this.speed = v), this.changed()) })) },
          { kind: 'pick', label: 'Build', value: LEVELS[level()][1], step: (d) => setLevel(LEVELS[(level() + d + LEVELS.length) % LEVELS.length][0]), list: () => LEVELS.map(([l, label]) => ({ label, current: l === s.level, pick: () => setLevel(l) })) },
          { kind: 'pick', label: 'Style', value: s.style, step: (d) => this.restyle(STYLE_NAMES[(STYLE_NAMES.indexOf(s.style) + d + STYLE_NAMES.length) % STYLE_NAMES.length]), list: () => STYLE_NAMES.map((n) => ({ label: n, current: n === s.style, pick: () => this.restyle(n) })) },
          { kind: 'toggle', label: 'Ink outline', on: s.ink, flip: () => ((s.ink = !s.ink), this.restyle()) },
          { kind: 'pick', label: 'Resolution', value: `${Math.round(s.scale * 100)}%`, step: (d) => ((s.scale = [0.5, 0.75, 1][([0.5, 0.75, 1].indexOf(s.scale) + d + 3) % 3]), (this.stage.scale = s.scale), this.stage.resize(), this.changed()) },
          { kind: 'toggle', label: 'Statistics', on: s.stats, flip: () => ((s.stats = !s.stats), this.changed()) },
          { kind: 'toggle', label: 'Button list', on: s.hints, flip: () => ((s.hints = !s.hints), this.changed()) },
          ...(host?.hasPanel() ? [{ kind: 'toggle', label: 'Menu on the second screen', on: s.panel, flip: () => ((s.panel = !s.panel), host!.panel(s.panel), s.panel || this.unpanel(), this.changed()) } as Item] : []),
          { kind: 'do', label: 'Forget everything kept', run: () => (localStorage.removeItem(STORE), clearTimeout(this.saveTimer), location.reload()) },
          { kind: 'head', label: `Build ${this.version}` },
        ],
      }),
    };
  }

  // ---- the second screen ---------------------------------------------------------------

  private heard(msg: { type: string; act?: Act; view?: string }): void {
    if (msg.type === 'hello') {
      this.paneled = this.menu.pinned = true;
      document.body.classList.add('paneled');
      this.dirty = true;
    } else if (msg.type === 'act' && msg.act) {
      // a finger on the panel is not the pad's cursor: the menu acts and stays as it was for the pad
      const focused = this.menu.focused;
      this.menu.focused = true;
      this.menu.handle(msg.act.act === 'close' ? { act: 'back' } : msg.act);
      this.menu.focused = focused;
    } else if (msg.type === 'view' && msg.view) this.show(msg.view);
    else if (msg.type === 'do' && msg.view === 'pause') this.pause();
  }
  private unpanel(): void {
    this.paneled = this.menu.pinned = false;
    document.body.classList.remove('paneled');
  }

  // ---- the frame ---------------------------------------------------------------------

  start(views: View[]): void {
    this.views = views;
    this.show(this.saved.view ?? views[0].name);
    requestAnimationFrame((t) => this.tick(t));
  }

  private tick(now: number): void {
    requestAnimationFrame((t) => this.tick(t));
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const input = this.input, view = this.view;
    input.poll(dt);
    if (input.pressed('start')) this.menu.toggle();
    if (this.menu.focused) this.menu.navigate(input);
    if (input.pressed('select')) return void this.show(this.views[(this.views.indexOf(view) + 1) % this.views.length].name);
    const actions = view.actions();
    for (const a of actions) {
      if (!a.run || !a.keys) continue;
      if (a.hold) {
        // a tap is the action; held, its list is up for as long as it is held, and letting go picks
        const k = a.keys[0];
        if (this.holding === k) {
          if (!input.down(k)) {
            if (this.menu.choosing) this.menu.handle({ act: 'go' });
            this.holding = null;
          }
        } else if (input.heldFor(k) >= HOLD && !this.menu.choosing) {
          const h = a.hold();
          this.menu.choose(h.title, h.list);
          this.holding = k;
        } else if (input.tapped(k, HOLD)) a.run(1);
        continue;
      }
      a.keys.forEach((k: Button, i) => {
        if (a.repeat ? input.stepped(k) : input.pressed(k)) a.run!(a.keys!.length === 2 && i === 0 ? -1 : 1);
      });
    }
    this.stage.steer(input, dt);
    // eyes on whoever is looking, unless a view gives them something else to look at
    for (const a of this.actors) if (a) a.eyesOn = this.stage.camera.position;
    view.update(dt, this.paused ? 0 : dt * this.speed);
    this.stage.render(dt);
    input.done();
    if (!this.up) {
      this.up = true;
      host?.up();
    }
    this.frames++;
    if (this.dirty) {
      this.dirty = false;
      const snap = this.menu.snapshot();
      document.body.classList.toggle('menu', this.menu.focused);
      document.body.classList.toggle('choosing', !!this.menu.choosing);
      // a list held up by a button is shown where the eyes are, second screen or not
      renderMenu(this.hud.drawer, this.menu.focused && (!this.paneled || this.menu.choosing) ? snap : null, (a) => this.menu.handle(a));
      if (this.paneled) this.channel.postMessage({ type: 'menu', snap, view: view.name, views: this.views.map((v) => ({ name: v.name, label: v.label })) });
    }
    if (this.frames % 6 === 0) {
      const s = this.stage, a = this.actors[this.active];
      this.hud.who.textContent = view.who() + (this.paused ? '  ·  paused' : this.speed !== 1 ? `  ·  ${this.speed}×` : '');
      this.hud.stats.hidden = !this.settings.stats;
      if (this.settings.stats) this.hud.stats.textContent = `${s.fps.toFixed(0)} fps  ${s.ms.toFixed(1)} ms\n${(s.triangles / 1000).toFixed(1)}k tris  ${s.calls} calls\n${a ? `build ${a.buildMs.toFixed(0)} ms · ${LEVELS.find(([l]) => l === a.level)![1]}` : ''}`;
      this.hud.actions.hidden = !this.settings.hints;
      if (this.settings.hints) this.hud.setActions(actions, input.mode);
      document.body.dataset.mode = input.mode;
    }
  }
}

function load(): Saved {
  try {
    return JSON.parse(localStorage.getItem(STORE) ?? '{}');
  } catch {
    return {};
  }
}

/** The page on the second screen (`#panel`): the menu and the tabs of the page on the first, and nothing else. */
export function panel(): void {
  document.body.classList.add('panel');
  const channel = new BroadcastChannel(CHANNEL);
  const root = document.getElementById('ui')!;
  const tabs = document.createElement('div');
  tabs.className = 'tabs';
  const drawer = document.createElement('aside');
  drawer.className = 'drawer';
  root.append(tabs, drawer);
  let view = '';
  channel.onmessage = (e) => {
    const msg = e.data as { type: string; snap: Snap | null; view: string; views: { name: string; label: string }[] };
    if (msg.type !== 'menu') return;
    if (msg.view !== view || !tabs.childElementCount) {
      view = msg.view;
      tabs.replaceChildren(
        ...msg.views.map((v) => {
          const b = document.createElement('button');
          b.className = v.name === view ? 'tab on' : 'tab';
          b.textContent = v.label;
          b.onclick = () => channel.postMessage({ type: 'view', view: v.name });
          return b;
        }),
      );
    }
    renderMenu(drawer, msg.snap && { ...msg.snap, focused: true }, (act) => channel.postMessage({ type: 'act', act }));
  };
  // said again and again: the first page may start after this one, or start anew
  const hello = () => channel.postMessage({ type: 'hello' });
  hello();
  setInterval(hello, 2000);
}
