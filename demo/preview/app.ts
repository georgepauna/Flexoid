// What the views share: the picture and the panel beside it, the input, the two characters, time, undo, and what is kept between runs.
import { ClipMark, ClipName, CLIP_INFO, FlexoidConfig, PRESETS, STYLE_ABOUT, STYLE_NAMES, StyleName, STYLES, styleScene } from '../../src';
import { Actor, Level } from './actor';
import type { Icon } from './icons';
import { Button, Input } from './input';
import { capital, chips } from './lists';
import { SKY, Stage } from './stage';
import { Act, Action, Block, el, Hud, Nav, Page, Panel, Section, Snap, Tool } from './ui';

declare const __VERSION__: string | undefined;
declare const __BUILT__: string | undefined;

export type Place = 'people' | 'animals' | 'play';
const PLACES: Section[] = [{ id: 'people', label: 'People', icon: 'people' }, { id: 'animals', label: 'Animals', icon: 'animals' }, { id: 'play', label: 'Play', icon: 'play' }];

export interface View {
  name: string;
  label: string;
  icon: Icon;
  place: Place;
  /** The steps of a view that has several; one that has none is a step itself, beside the others of its place. */
  sections?: Section[];
  /** The pad moves the figure here, not the choice in the panel: Start goes between the two. */
  walks?: boolean;
  /** How the panel stands when the view is first opened: the picture may be what matters. */
  fold?: Fold;
  /** A picture as wide as a film's, where the screen is upright. */
  film?: boolean;
  enter(): void;
  leave(): void;
  /** `dt` is the frame's own time, `sim` the time that passes for the characters and the world (none while paused). */
  update(dt: number, sim: number): void;
  page(section: string): Page;
  /** A step was gone to: the camera may go with it. */
  went?(section: string): void;
  /** What the pad's buttons do. */
  actions(): Action[];
  /** Signs over the picture, and buttons for the thumbs where there is no pad. */
  tools?(): Tool[];
  glass?(): Action[];
  /** What plays, and how far it is (0 to 1; null: it cannot be gone through). */
  deck?(): { label: string; at: number | null } | null;
  scrub?(u: number): void;
  /** What there is to take away from here: a model, a file. */
  take?(): Page;
  undo?(d: -1 | 1): void;
  /** What of the settings is only for this view, before the rest. */
  display?(): Block[];
  /** A flexoid was changed: its outfit, its body, anything of it. */
  remade?(actor: Actor): void;
  /** The light was set anew, for another style or another ground behind it. */
  relit?(): void;
  /** The picture is another size. */
  resized?(): void;
  /** One line about what is seen. */
  who?(): string;
  state?(): unknown;
  onMark?(mark: ClipMark, clip: ClipName, actor: Actor): void;
  /** False for a moment that is not worth a line on the screen. */
  hears?(mark: ClipMark): boolean;
}

/** How much of the screen the panel has: its steps alone, the usual, or most of it (upright only). */
export type Fold = 'shut' | 'half' | 'high';
interface Saved {
  configs?: (FlexoidConfig | null)[];
  presets?: (string | null)[];
  clips?: ClipName[];
  view?: string;
  settings?: Partial<App['settings']>;
  steps?: Record<string, string>;
  folds?: Record<string, Fold>;
  /** What the views keep of their own. */
  own?: Record<string, unknown>;
}
const STORE = 'flexoid-preview-2', BEFORE = 'flexoid-preview-1', WORKSHOP = 'flexoid-workshop-2';
export const SPEEDS = [1, 0.5, 0.25, 0.1];
export const LEVELS: [Level, string, string][] = [
  [null, 'Full', 'A mesh for every colour of every part: the most detail'],
  [0, 'Game 0', 'The full build baked into one mesh and one texture'],
  [1, 'Game 1', '8,000 triangles, a 1024 px texture'],
  [2, 'Game 2', '5,000 triangles, a 512 px texture'],
  [3, 'Game 3', '2,500 triangles, a 256 px texture'],
];
const START = ['Outlaw', 'Scrapper'];
/** What stands behind a figure that is dressed. */
export const GROUNDS = { sky: SKY, paper: '#f3f3ee', grey: '#8d959d', night: '#26303a' };
export type Ground = keyof typeof GROUNDS | 'wood';

/** What the Android shell offers the page (android/…/MainActivity.kt); absent in a browser. */
interface Host {
  info(): string;
  up(): void;
  hasPanel(): boolean;
  panel(on: boolean): void;
  /** Puts a file (base64) into the device's downloads. An older shell has none. */
  save?(name: string, type: string, data: string): void;
}
export const host: Host | undefined = (window as any).FlexoidHost;
const CHANNEL = 'flexoid-preview';

export class App {
  readonly stage: Stage;
  readonly input: Input;
  readonly hud: Hud;
  readonly nav = new Nav();
  readonly panel: Panel;
  readonly actors: Actor[] = [];
  /** Which of the two the pad and the wardrobe have. */
  active = 0;
  speed = 1;
  paused = false;
  settings = { style: 'inked' as StyleName | number, ink: true, holo: false, ground: 'sky' as Ground, follow: true, watch: true, scale: 1, stats: false, hints: true, moments: false, level: null as Level, panel: true };
  views: View[] = [];
  view!: View;
  section = '';
  readonly version = typeof __VERSION__ === 'string' ? __VERSION__ : 'dev';
  /** Which colour is being mixed by hand, and as what: hue, strength, light. */
  mixing: { id: string; h: number; s: number; l: number } | null = null;
  private box = document.getElementById('app')!;
  private saved: Saved;
  private folds: Record<string, Fold>;
  private steps: Record<string, string>;
  private dirty = true;
  /** On a view that walks: the pad has the panel for now. */
  private focused = false;
  private saveTimer = 0;
  private frames = 0;
  private last = performance.now();
  private up = false;
  private channel = new BroadcastChannel(CHANNEL);
  private paneled = false;
  /** Views that are fetched when they are first asked for. */
  private later: Partial<Record<Place, () => Promise<View>>> = {};

  constructor() {
    this.saved = load();
    Object.assign(this.settings, this.saved.settings);
    this.folds = this.saved.folds ?? {};
    this.steps = this.saved.steps ?? {};
    this.stage = new Stage(document.getElementById('view') as HTMLCanvasElement);
    this.stage.scale = this.settings.scale;
    this.input = new Input(this.stage.canvas);
    this.hud = new Hud(document.getElementById('stage')!, [
      { icon: 'find', label: 'Find anything', run: () => this.over('find') },
      { icon: 'take', label: 'Save and load', run: () => this.over('take') },
      { icon: 'set', label: 'Display', run: () => this.over('set') },
    ]);
    this.panel = new Panel(document.getElementById('panel')!, (a) => this.do(a));
    this.nav.around = () => ({ sections: this.sections(), section: this.section, modes: PLACES, mode: this.view.place });
    this.nav.onChange = () => (this.dirty = true);
    this.hud.onPlay = () => this.pause();
    this.hud.onRate = () => this.slower();
    this.hud.onScrub = (u) => (this.pause(true), this.view.scrub?.(u));
    this.grip();
    const lay = () => (this.lay(), this.changed());
    addEventListener('resize', lay);
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', lay);
    this.stage.onSize = () => this.view?.resized?.();
    this.lay();
    this.typing();
    this.restyle();
    this.channel.onmessage = (e) => this.heard(e.data);
    if (host?.hasPanel() && this.settings.panel) host.panel(true);
  }

  // ---- how it is laid out ----------------------------------------------------------

  private laid = 0;
  /** The picture over the panel on an upright screen, beside it on one that is wider than it is high. */
  private lay(): void {
    // (a keyboard that comes up takes half the height: the screen is as upright as it was)
    const typing = innerWidth === this.laid && !!document.activeElement?.matches('input:not([type=range]), textarea');
    const tall = typing ? document.body.dataset.lay === 'tall' : innerWidth < innerHeight * 0.95, fold = this.view ? this.fold : 'half';
    this.laid = innerWidth;
    Object.assign(document.body.dataset, { lay: tall ? 'tall' : 'wide', fold, ...(this.view ? { view: this.view.name, place: this.view.place } : {}) });
    document.body.classList.toggle('film', !!this.view?.film);
    this.box.style.removeProperty('--sheet');
    this.stage.resize();
  }
  get fold(): Fold {
    return this.folds[this.view.name] ?? this.view.fold ?? 'half';
  }
  setFold(f: Fold): void {
    this.folds[this.view.name] = f;
    if (f === 'shut') this.focused = false;
    this.lay();
    this.changed();
  }
  /** The bar over the sheet is pulled up and down, or tapped. */
  private grip(): void {
    const g = this.panel.grip;
    let from: { y: number; h: number; moved: boolean } | null = null;
    g.onpointerdown = (e) => {
      g.setPointerCapture(e.pointerId);
      from = { y: e.clientY, h: this.panel.root.offsetHeight, moved: false };
    };
    g.onpointermove = (e) => {
      if (!from || document.body.dataset.lay !== 'tall') return;
      if (Math.abs(e.clientY - from.y) > 6) from.moved = true;
      if (from.moved) this.box.style.setProperty('--sheet', `${Math.max(0, from.h + from.y - e.clientY)}px`);
    };
    g.onpointerup = (e) => {
      if (!from) return;
      const h = (from.h + from.y - e.clientY) / innerHeight, moved = from.moved;
      from = null;
      if (moved) this.setFold(h < 0.3 ? 'shut' : h < 0.62 ? 'half' : 'high');
      else this.setFold(this.fold === 'half' ? (document.body.dataset.lay === 'tall' ? 'high' : 'shut') : 'half');
    };
    g.onpointercancel = () => ((from = null), this.lay());
  }

  /** While something is written the panel has more of the screen. It keeps it for a moment after: a button that is pressed takes the focus away first, and is not to move from under the finger. */
  private typing(): void {
    const on = (e: Event) => (e.target as HTMLElement).matches('input:not([type=range]):not([type=file]), textarea');
    let later = 0;
    this.panel.root.addEventListener('focusin', (e) => on(e) && (clearTimeout(later), document.body.classList.add('typing')));
    this.panel.root.addEventListener('focusout', (e) => on(e) && (later = window.setTimeout(() => document.body.classList.remove('typing'), 500)));
  }

  /** Everyone drawn in a style, and the scene lit for it. */
  restyle(name = this.settings.style): void {
    const s = this.settings;
    s.style = typeof name === 'number' || STYLE_NAMES.includes(name) ? name : 'inked';
    Actor.style = s.style;
    for (const a of this.actors) a?.restyle();
    this.relight();
    this.changed();
  }
  relight(): void {
    const { stage, settings: s } = this;
    stage.ink.enabled = styleScene(s.style, { renderer: stage.renderer, scene: stage.scene, key: stage.key, rim: stage.rim, ink: stage.ink }).ink && s.ink;
    this.view?.relit?.();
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
        if (this.settings.moments && this.view.hears?.(mark) !== false) this.hud.tick(`${this.view.name === 'duo' ? who.tag + '  ' : ''}${mark.kind} · ${mark.bone.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()}  ${mark.t.toFixed(2)} s`, mark.kind);
        this.view.onMark?.(mark, clip, who);
      };
    }
    return this.actors[i];
  }
  setLevel(l: Level): void {
    this.settings.level = l;
    for (const a of this.actors) a?.setLevel(l);
    this.changed();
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

  // ---- where one is ------------------------------------------------------------------

  private sections(): Section[] {
    return this.view.sections ?? this.views.filter((v) => v.place === this.view.place && !v.sections).map((v) => ({ id: v.name, label: v.label, icon: v.icon }));
  }
  /** To a place: where one was in it last, or its first view. What is not there yet is fetched. */
  async goTo(place: Place): Promise<View | null> {
    const get = this.later[place];
    if (get) {
      this.hud.toast('Fetching the animals…', 60);
      try {
        const v = await get();
        delete this.later[place];
        this.views.push(v);
        this.hud.toast('');
      } catch (e) {
        this.hud.toast(`That could not be fetched: ${(e as Error).message}`, 5);
        return null;
      }
    }
    const of = this.views.filter((v) => v.place === place), v = of.find((x) => x.name === this.steps[place]) ?? of[0];
    this.show(v.name);
    return v;
  }
  show(name: string, section?: string): void {
    const next = this.views.find((v) => v.name === name) ?? this.views[0];
    if (next !== this.view) {
      this.view?.leave();
      this.view = next;
      this.focused = false;
      this.hud.overlay.replaceChildren();
      this.hud.ticker.replaceChildren();
      this.hud.toast('');
      this.lay();
      next.enter();
      this.relight();
      this.hud.setModes(PLACES, next.place, (id) => void this.goTo(id as Place));
    }
    if (!next.sections) this.steps[next.place] = next.name;
    const of = this.sections(), kept = this.steps[next.name];
    this.step(section ?? (of.some((s) => s.id === kept) ? kept : next.sections ? of[0].id : next.name));
  }
  /** To a step of the view. */
  step(id: string): void {
    this.section = id;
    if (this.view.sections) this.steps[this.view.name] = id;
    this.mixing = null;
    this.nav.setRoot(() => this.view.page(this.section));
    this.view.went?.(id);
    this.changed();
  }
  /** The pages that are over every step: looking for something, what to take away, how it is shown. Asked for again, it goes. */
  private overs: Record<string, () => Page> = { set: () => this.displayPage(), take: () => this.view.take?.() ?? { title: 'Save and load', blocks: [{ kind: 'note', label: 'Go to People or Animals to save a model or its description.' }] } };
  private isOver = '';
  over(what: string, page?: () => Page): void {
    if (page) this.overs[what] = page;
    if (this.nav.deep && this.isOver === what && this.fold !== 'shut') return this.nav.home();
    this.isOver = what;
    if (this.fold === 'shut') this.setFold('half');
    this.nav.open(() => this.overs[what](), true);
  }
  addOver(what: string, page: () => Page): void {
    this.overs[what] = page;
  }

  /** What was done to the panel, here or on the second screen. */
  private do(a: Act): void {
    if (a.act === 'mode') return void this.goTo(a.id as Place);
    if (a.act === 'open') return this.over(a.id);
    if (a.act !== 'section') return this.nav.handle(a);
    const here = a.id === this.section;
    if (this.fold === 'shut') this.setFold('half');
    else if (here && !this.nav.deep && !this.paneled) return this.setFold('shut');
    if (here) return this.nav.home();
    this.view.sections ? this.step(a.id) : this.show(a.id);
  }

  /** Something changed that the panel shows or that is kept: both follow, once a frame at most. */
  changed(): void {
    this.dirty = true;
    clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => this.save(), 500);
  }
  /** What a view kept of its own the last time. */
  kept<T>(name: string): T | undefined {
    return this.saved.own?.[name] as T | undefined;
  }
  private save(): void {
    try {
      const data: Saved = {
        configs: [0, 1].map((i) => this.actors[i]?.config ?? this.saved.configs?.[i] ?? null),
        presets: [0, 1].map((i) => (this.actors[i] ? this.actors[i].preset : (this.saved.presets?.[i] ?? null))),
        clips: [0, 1].map((i) => this.actors[i]?.clip ?? this.saved.clips?.[i] ?? 'Idle'),
        view: this.view.name,
        settings: this.settings,
        steps: this.steps,
        folds: this.folds,
        own: { ...this.saved.own, ...Object.fromEntries(this.views.filter((v) => v.state).map((v) => [v.name, v.state!()])) },
      };
      localStorage.setItem(STORE, JSON.stringify(data));
    } catch {
      // no storage: nothing is kept
    }
  }

  private displayPage(): Page {
    const s = this.settings, dial = typeof s.style === 'number' ? s.style : Math.min(1, STYLES[s.style]);
    const flip = (label: string, k: 'ink' | 'follow' | 'stats' | 'hints' | 'moments', note?: string, then?: () => void): Block => ({ kind: 'toggle', label, note, on: s[k], flip: () => ((s[k] = !s[k]), then?.(), this.changed()) });
    return {
      title: 'Display',
      blocks: [
        chips<StyleName | number>('Drawn', STYLE_NAMES, s.style, (n) => this.restyle(n), (n) => capital(String(n)), (n) => STYLE_ABOUT[n as StyleName]),
        { kind: 'range', label: 'Real to drawn', value: dial, min: 0, max: 1, step: 0.05, set: (v) => this.styleSoon(v) },
        ...(this.view.display?.() ?? []),
        flip('Ink lines', 'ink', undefined, () => this.relight()),
        chips('Build shown and saved', LEVELS.map((l) => l[0]), s.level, (l) => this.setLevel(l), (l) => LEVELS.find((x) => x[0] === l)![1], (l) => LEVELS.find((x) => x[0] === l)![2]),
        { kind: 'note', label: LEVELS.find((x) => x[0] === s.level)![2] + '.' },
        flip('Camera goes to what is changed', 'follow'),
        chips('Resolution', [0.5, 0.75, 1], s.scale, (v) => ((s.scale = v), (this.stage.scale = v), this.stage.resize(), this.changed()), (v) => `${v * 100}%`),
        flip('Moments of the clips', 'moments', 'A foot lands, a blow strikes: what a game would hear'),
        flip('Frames, triangles and build time', 'stats'),
        flip('What the pad’s buttons do', 'hints'),
        ...(host?.hasPanel() ? [{ kind: 'toggle', label: 'Panel on the second screen', on: s.panel, flip: () => ((s.panel = !s.panel), host!.panel(s.panel), s.panel || this.unpanel(), this.changed()) } as Block] : []),
        { kind: 'do', label: 'Forget everything kept here', run: () => (localStorage.removeItem(STORE), localStorage.removeItem(BEFORE), localStorage.removeItem(WORKSHOP), clearTimeout(this.saveTimer), (this.save = () => {}), location.reload()) },
        { kind: 'note', label: `Build ${this.version}${typeof __BUILT__ === 'string' ? `, made ${__BUILT__.slice(0, 16).replace('T', ' ')}` : ''}${host ? `, ${JSON.parse(host.info()).source}` : ''}` },
      ],
    };
  }
  private styling = 0;
  /** (every step of the dial is everyone built anew: only where it comes to rest) */
  private styleSoon(v: number): void {
    this.settings.style = v;
    clearTimeout(this.styling);
    this.styling = window.setTimeout(() => this.restyle(v), 200);
  }

  // ---- the second screen ---------------------------------------------------------------

  private heard(msg: { type: string; act?: Act }): void {
    if (msg.type === 'hello') {
      this.silent = 0;
      if (this.paneled) return void (this.dirty = true);
      this.paneled = true;
      document.body.classList.add('paneled');
      this.lay();
      this.dirty = true;
    } else if (msg.type === 'act' && msg.act) this.do(msg.act);
  }
  /** Seconds since the second screen was last heard of. */
  private silent = 0;
  private unpanel(): void {
    this.paneled = false;
    document.body.classList.remove('paneled');
    this.lay();
  }
  /** The pad's cross and its A, on whichever screen the panel is. */
  private walk(d: 'up' | 'down' | 'left' | 'right' | 'press'): void {
    if (this.paneled) this.channel.postMessage({ type: 'walk', d });
    else if (d === 'press') this.panel.press();
    else this.panel.walk(d);
  }

  // ---- the frame ---------------------------------------------------------------------

  async start(views: View[], later: Partial<Record<Place, () => Promise<View>>>): Promise<void> {
    this.views = views;
    this.later = later;
    this.show(views.some((v) => v.name === this.saved.view) ? this.saved.view! : views[0].name);
    if (this.saved.view && later[this.saved.view as Place]) await this.goTo(this.saved.view as Place);
    requestAnimationFrame((t) => this.tick(t));
  }

  /** The pad: what of it is the panel's, and then what the view does with the rest. */
  private pad(): void {
    const { input, view } = this, open = this.paneled || this.fold !== 'shut';
    if (input.pressed('start')) view.walks ? ((this.focused = !this.focused), this.focused && !open && this.setFold('half'), this.changed()) : this.paneled || this.setFold(open ? 'shut' : 'half');
    if (input.pressed('select')) return void this.goTo(PLACES[(PLACES.findIndex((p) => p.id === view.place) + 1) % PLACES.length].id as Place);
    if (open && (!view.walks || this.focused)) {
      for (const d of ['up', 'down', 'left', 'right'] as const) if (input.stepped(d)) this.walk(d);
      if (input.pressed('a')) this.walk('press');
      if (input.pressed('b') && !this.nav.back()) this.focused = false;
      const of = this.sections(), i = of.findIndex((s) => s.id === this.section), d = (input.stepped('r1') ? 1 : 0) - (input.stepped('l1') ? 1 : 0);
      if (d) this.do({ act: 'section', id: of[(i + d + of.length) % of.length].id });
      for (const b of ['up', 'down', 'left', 'right', 'a', 'b', 'l1', 'r1'] as Button[]) input.eat(b);
    }
    for (const a of view.actions())
      a.keys?.forEach((k, i) => {
        if (a.run && (a.repeat ? input.stepped(k) : input.pressed(k))) a.run(a.keys!.length === 2 && i === 0 ? -1 : 1);
      });
  }

  private tick(now: number): void {
    requestAnimationFrame((t) => this.tick(t));
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const { input, stage } = this, mode = input.mode;
    input.poll(dt);
    this.pad();
    const view = this.view;
    stage.steer(input, dt);
    // eyes on whoever is looking, unless a view gives them something else to look at
    for (const a of this.actors) if (a) a.eyesOn = this.settings.watch ? stage.camera.position : null;
    view.update(dt, this.paused ? 0 : dt * this.speed);
    stage.render(dt);
    input.done();
    if (!this.up) {
      this.up = true;
      host?.up();
    }
    this.frames++;
    // the second screen went: the panel is needed here again
    if (this.paneled && (this.silent += dt) > 8) this.unpanel(), (this.dirty = true);
    if (mode !== input.mode || document.body.dataset.mode !== input.mode) (document.body.dataset.mode = input.mode), (this.dirty = true);
    if (this.dirty) {
      this.dirty = false;
      const snap = this.nav.snapshot();
      document.body.classList.toggle('focused', !view.walks || this.focused);
      if (this.paneled) this.channel.postMessage({ type: 'page', snap, mode: input.mode });
      else this.panel.draw(snap);
      this.hud.setTools(view.tools?.() ?? []);
    }
    const deck = view.deck?.();
    if (deck || this.frames % 6 === 0) this.hud.setDeck(deck ? { ...deck, paused: this.paused, speed: this.speed } : null);
    if (this.frames % 6 === 0) {
      const a = this.actors[this.active], s = this.settings;
      this.hud.who.textContent = view.who?.() ?? '';
      this.hud.stats.hidden = !s.stats;
      if (s.stats) this.hud.stats.textContent = `${stage.fps.toFixed(0)} fps  ${stage.ms.toFixed(1)} ms\n${(stage.triangles / 1000).toFixed(1)}k tris  ${stage.calls} calls\n${a ? `build ${a.buildMs.toFixed(0)} ms` : ''}`;
      this.hud.setHints(s.hints ? this.hints() : [], input.mode);
      this.hud.setGlass(input.mode === 'touch' ? (view.glass?.() ?? []) : []);
    }
  }
  private hints(): Action[] {
    const v = this.view, led = !v.walks || this.focused, open = this.paneled || this.fold !== 'shut';
    return [
      ...(led && open ? [{ pad: 'Cross', label: 'Choose' }, { keys: ['a'], label: 'Take it' }, ...(this.nav.deep ? [{ keys: ['b'], label: 'Back' }] : []), { keys: ['l1', 'r1'], label: 'Step' }] as Action[] : []),
      ...v.actions().filter((a) => !(led && open) || !a.keys?.some((k) => ['up', 'down', 'left', 'right', 'a', 'b', 'l1', 'r1'].includes(k))),
      { keys: ['start'], label: v.walks ? (this.focused ? 'Walk on' : 'Panel') : open ? 'Picture alone' : 'Panel' },
      { keys: ['select'], label: 'Next place' },
    ];
  }
}

function load(): Saved {
  try {
    const now = localStorage.getItem(STORE);
    if (now) return JSON.parse(now);
    // the two characters of the page before this one, or the one (and the cast) of the Workshop there was beside it
    const { configs, presets, clips } = JSON.parse(localStorage.getItem(BEFORE) ?? '{}');
    if (configs) return { configs, presets, clips };
    const { config, cast } = JSON.parse(localStorage.getItem(WORKSHOP) ?? '{}');
    return config ? { configs: [config, null], own: { people: { cast } } } : {};
  } catch {
    return {};
  }
}

/** The page on the second screen (`#panel`): the panel of the page on the first, and nothing else. */
export function second(): void {
  document.body.classList.add('second');
  Object.assign(document.body.dataset, { lay: 'tall', fold: 'high' });
  const channel = new BroadcastChannel(CHANNEL), act = (a: Act) => channel.postMessage({ type: 'act', act: a });
  const panel = new Panel(document.getElementById('panel')!, act);
  const signs = el('div', 'overs');
  for (const [id, label] of [['find', 'Find'], ['take', 'Save and load'], ['set', 'Display']]) {
    const b = el('button', '', label);
    b.onclick = () => act({ act: 'open', id });
    signs.append(b);
  }
  panel.root.prepend(signs);
  channel.onmessage = (e) => {
    const m = e.data as { type: string; snap: Snap; mode: string; d: 'up' | 'down' | 'left' | 'right' | 'press' };
    if (m.type === 'page') (document.body.dataset.mode = m.mode), panel.draw(m.snap);
    else if (m.type === 'walk') m.d === 'press' ? panel.press() : panel.walk(m.d);
  };
  // said again and again: the first page may start after this one, or start anew
  const hello = () => channel.postMessage({ type: 'hello' });
  hello();
  setInterval(hello, 2000);
}
