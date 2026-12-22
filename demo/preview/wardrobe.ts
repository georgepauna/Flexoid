// The fitting room: one character on a turntable, dressed and played through its clips.
import * as THREE from 'three';
import {
  AGES, BODY_PARAMS, sliderRange, BodyParams, BUILDS, ClipName, CLIP_INFO, CONDITIONS, FACE_NAMES, FACE_OPTIONS, FaceName, FaceOptions, FEATURES, Flexoid, FRAMES, getPart, HAIR_TONE_NAMES, HAIR_TONES, listParts,
  PRESETS, recolor, SKIN_TONE_NAMES, SKIN_TONES, SLOT_LABELS, SLOTS, SlotId,
} from '../../src';
import { PROPS } from '../props';
import { shared } from './actor';
import type { App, View } from './app';
import { anything, filterLabel, filterMenu, holds, randomise, setting } from './filter';
import { choice, CLIP_LIST, clipChips, clipItem, PRESET_LIST, presetChips, presetItem, setPreset, stepClip, stepPreset, stepWear, stepWorld } from './lists';
import { drawn } from './stage';
import { Action, el, Item, Menu, Strip } from './ui';

export const SWATCHES = ['#15181c', '#3a3f47', '#7b838c', '#c9ced4', '#f3efe6', '#5a3a22', '#8a5a34', '#c49a6c', '#7a2f2f', '#c23b2b', '#e0703a', '#f2c230', '#8a9a3a', '#3f8f3a', '#2f6b5a', '#3d6b8c', '#2b4a8a', '#59a0d8', '#5a3f8a', '#a04a90', '#e06a9c'];
const EYES = ['#3d6b8c', '#5a8a4a', '#6b4a2a', '#2a2420', '#8a8f96', '#3fae7a', '#b83a2a', '#c9a030'];
const THUMBS = 'flexoid-thumbs-2';

export class Wardrobe implements View {
  name = 'wardrobe';
  label = 'Wardrobe';
  private table = new THREE.Group();
  private presets = presetChips();
  private clips = clipChips();
  private presetStrip = new Strip('presets tall', (i) => this.pickPreset(i));
  private clipStrip = new Strip('clips tall', (i) => this.pickClip(i));
  private scrub = Object.assign(el('input', 'scrub'), { type: 'range', min: '0', max: '1000', value: '0' });
  private spin = false;
  private face = false;
  private lift = 0;
  private seed = 1;
  private queue = new Map<string, () => void>();
  private thumbs: Record<string, string> = {};
  private thumbing = false;
  private thumbScene = new THREE.Scene();
  private thumbCam = new THREE.PerspectiveCamera(30, 0.72, 0.05, 30);

  constructor(private app: App) {
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(1.05, 72),
      new THREE.MeshStandardMaterial({
        roughness: 1,
        map: drawn(512, 512, (g) => {
          g.fillStyle = '#6f7985';
          g.fillRect(0, 0, 512, 512);
          g.translate(256, 256);
          g.strokeStyle = '#4c5661';
          for (let i = 0; i < 72; i++) {
            g.lineWidth = i % 6 ? 2 : 5;
            g.beginPath();
            g.moveTo(0, i % 6 ? 232 : 214);
            g.lineTo(0, 250);
            g.stroke();
            g.rotate(Math.PI / 36);
          }
          // which way is the front
          g.fillStyle = '#f2c230';
          g.beginPath();
          g.moveTo(-16, 196);
          g.lineTo(16, 196);
          g.lineTo(0, 226);
          g.fill();
        }),
      }),
    );
    disc.rotation.x = -Math.PI / 2;
    disc.receiveShadow = true;
    disc.userData.noInk = true;
    this.table.add(disc);
    this.presetStrip.set(this.presets.chips);
    this.clipStrip.set(this.clips.chips);
    this.scrub.oninput = () => {
      app.pause(true);
      const a = app.actor();
      a.seek((+this.scrub.value / 1000) * a.duration);
    };
    try {
      this.thumbs = JSON.parse(localStorage.getItem(THUMBS) ?? '{}');
    } catch {
      this.thumbs = {};
    }
    PRESET_LIST.forEach((p, i) => this.thumbs[p.name] && this.presetStrip.image(this.presets.at[i], this.thumbs[p.name]));
    this.thumbScene.background = new THREE.Color('#c3cad2');
    this.thumbScene.environment = app.stage.scene.environment;
    this.thumbScene.environmentIntensity = 1.05;
    const key = new THREE.DirectionalLight(0xfff4e8, 1.15);
    key.position.set(3.5, 4.2, 2.5);
    this.thumbScene.add(key);
  }

  private get actor() {
    return this.app.actor();
  }

  enter(): void {
    const { stage, hud } = this.app, a = this.actor;
    stage.scene.add(this.table);
    a.rest = 'Idle';
    a.root.position.set(0, 0, 0);
    this.table.add(a.root);
    hud.dock.append(this.scrub);
    hud.side.append(this.clipStrip.el, this.presetStrip.el);
    stage.minDist = 0.5;
    stage.maxDist = 12;
    this.lift = 0;
    this.frame(true);
  }
  leave(): void {
    this.app.stage.inset = { top: 0, bottom: 0 };
    this.app.stage.aim();
    this.app.stage.scene.remove(this.table);
    this.table.remove(this.actor.root);
  }

  /** The camera on the whole figure, or on the face wherever the pose has it. */
  private frame(snap = false): void {
    const { stage, hud } = this.app, h = this.actor.height;
    stage.inset = { top: 40, bottom: hud.dock.offsetHeight, right: hud.side.offsetWidth };
    stage.aim();
    if (this.face) stage.place(stage.goal.yaw, 0.05, h * 0.5 * stage.room, new THREE.Vector3(0, h * 0.93, 0), snap);
    else stage.place(snap ? 0.45 : stage.goal.yaw, 0.14, h * 2.25 * stage.room, new THREE.Vector3(0, h * 0.5, 0), snap);
    this.lift = 0;
  }

  private pickPreset(chip: number): void {
    const i = this.presets.at.indexOf(chip);
    if (i >= 0) setPreset(this.actor, PRESET_LIST[i].name);
  }
  private pickClip(chip: number): void {
    const i = this.clips.at.indexOf(chip);
    if (i < 0) return;
    this.actor.gesture(null);
    this.actor.play(CLIP_LIST[i]);
    this.app.pause(false);
  }
  /** One thirtieth of a second on or back, for a clip that stands still. */
  private stepFrame(d: number): void {
    const a = this.actor;
    a.seek(a.time + d / 30);
  }
  /** Coalesces what a dragged slider asks for into one change a frame. */
  private later(key: string, fn: () => void): void {
    this.queue.set(key, fn);
  }

  update(dt: number, sim: number): void {
    const { input, stage } = this.app, a = this.actor;
    for (const fn of this.queue.values()) fn();
    this.queue.clear();
    // the figure in the middle of what the lists down the side, or the menu in their place, leave of the picture
    const taken = this.app.hud.side.offsetWidth || this.app.hud.drawer.offsetWidth;
    if (taken !== stage.inset.right) (stage.inset.right = taken), stage.aim();
    a.root.rotation.y += input.lx * 2.6 * dt + (this.spin ? 0.6 * dt : 0);
    this.lift = THREE.MathUtils.clamp(this.lift - input.ly * 0.9 * dt + input.lift * 0.004, -0.5, 0.6);
    const h = a.height;
    if (this.face) a.bone('Head', stage.goal.target).add(new THREE.Vector3(0, 0.07 * h + this.lift * 0.2, 0));
    else stage.goal.target.y = h * (0.5 + this.lift);
    a.update(sim);
    if (document.activeElement !== this.scrub || !this.app.paused) this.scrub.value = String(Math.round((a.time / a.duration) * 1000));
    this.presetStrip.select(this.presets.at[PRESET_LIST.findIndex((p) => p.name === a.preset)] ?? -1);
    // (the one that was picked: a one-shot goes back to standing by itself, the list does not go back with it)
    this.clipStrip.select(this.clips.at[CLIP_LIST.indexOf(a.chosen)] ?? -1);
    this.thumbnail();
  }

  who(): string {
    const a = this.actor;
    return `${a.tag}  ·  ${a.preset ?? 'custom'}  ·  ${CLIP_INFO[a.clip].label} ${a.time.toFixed(2)} / ${a.duration.toFixed(1)} s`;
  }

  actions(): Action[] {
    const app = this.app, a = this.actor;
    return [
      { keys: ['a'], label: app.paused ? 'Play' : 'Pause', run: () => app.pause(), on: app.paused },
      { keys: ['b'], label: `Speed ${app.speed}×`, run: () => app.slower(), on: app.speed !== 1 },
      { keys: ['x'], label: setting() ? `Random: ${filterLabel()}` : 'Random', run: () => randomise(a), on: !!setting() },
      { keys: ['y'], label: `Wear: ${a.flex.getCondition()}`, run: () => stepWear(a) },
      app.paused ? { keys: ['l1', 'r1'], label: 'Frame', repeat: true, run: (d) => this.stepFrame(d) } : { keys: ['l1', 'r1'], label: 'Clip', repeat: true, run: (d) => stepClip(a, d) },
      { keys: ['left', 'right'], label: 'Preset', repeat: true, run: (d) => stepPreset(a, d) },
      { keys: ['up', 'down'], label: 'World', run: (d) => stepWorld(a, d) },
      { keys: ['l3'], label: 'Spin', run: () => (this.spin = !this.spin), on: this.spin },
      { keys: ['r3'], label: this.face ? 'Whole figure' : 'Face', run: () => ((this.face = !this.face), this.frame()) },
      { pad: 'L stick', label: 'Turn, raise' },
      { pad: 'R stick', label: 'Camera' },
      { pad: 'L2 R2', label: 'Zoom' },
    ];
  }

  // ---- menu ------------------------------------------------------------------------

  menu(): Menu {
    const app = this.app, a = this.actor, f = a.flex;
    const items: Item[] = [
      presetItem(a),
      { kind: 'do', label: 'Random', value: filterLabel(), run: () => randomise(a) },
      { kind: 'sub', label: 'Random from', value: `${holds().parts} parts`, menu: () => filterMenu(a, () => app.changed()) },
      { kind: 'do', label: 'Random from everything', run: () => anything(a) },
      { kind: 'do', label: 'New colourway', run: () => a.setConfig(recolor(a.config, ++this.seed), a.preset) },
      choice('Condition', CONDITIONS, f.getCondition(), (c) => a.change((x) => x.setCondition(c), true)),
      { kind: 'sub', label: 'Outfit', menu: () => this.outfit() },
      { kind: 'sub', label: 'Colours', menu: () => this.colours() },
      { kind: 'sub', label: 'Body', menu: () => this.body() },
      { kind: 'sub', label: 'Face', menu: () => this.faceMenu() },
      { kind: 'sub', label: 'Animation', value: CLIP_INFO[a.chosen].label, menu: () => this.animation() },
      { kind: 'pick', label: 'Character', value: a.tag, step: () => this.other(), list: () => [0, 1].map((i) => ({ label: `${'AB'[i]}  ·  ${app.actors[i]?.preset ?? (app.actors[i] ? 'custom' : 'not made yet')}`, current: i === app.active, pick: () => i !== app.active && this.other() })) },
      app.displayMenu(),
    ];
    return { title: 'Wardrobe', items };
  }

  /** The other of the two characters onto the turntable. */
  private other(): void {
    const turn = this.actor.root.rotation.y;
    this.table.remove(this.actor.root);
    this.app.active = 1 - this.app.active;
    const a = this.actor;
    a.rest = 'Idle';
    a.root.position.set(0, 0, 0);
    a.root.rotation.y = turn;
    this.table.add(a.root);
    this.frame();
    this.app.changed();
  }

  private outfit(): Menu {
    const a = this.actor, f = a.flex;
    return {
      title: 'Outfit',
      items: [
        { kind: 'sub', label: 'Wardrobe', value: `${filterLabel()}  ·  ${holds().parts} parts`, menu: () => filterMenu(a, () => this.app.changed()) },
        ...SLOTS.map((slot): Item => {
          const parts = [null, ...listParts(slot, setting())];
          const cur = f.getPart(slot)?.id ?? null;
          const i = Math.max(0, parts.findIndex((p) => (p?.id ?? null) === cur));
          const set = (p: (typeof parts)[number]) => this.later(`part.${slot}`, () => a.change((x) => x.setPart(slot, p ? p.id : null)));
          return {
            kind: 'pick',
            label: `${SLOT_LABELS[slot]}  ·  ${parts.length - 1}`,
            value: getPart(slot, cur)?.label ?? '–',
            step: (d) => set(parts[(i + d + parts.length) % parts.length]),
            list: () => parts.map((p) => ({ label: p?.label ?? 'None', current: (p?.id ?? null) === cur, pick: () => set(p) })),
          };
        }),
      ],
    };
  }

  private colours(): Menu {
    const a = this.actor, f = a.flex;
    const pal = f.getPalette();
    const tone = (label: string, k: 'skin' | 'hair' | 'eyes', tones: string[], names?: string[]): Item =>
      choice(label, tones, pal[k], (c) => a.change((x) => x.setColor(k, c)), (c) => names?.[tones.indexOf(c)] ?? c, (c) => c);
    const items: Item[] = [tone('Skin', 'skin', SKIN_TONES, SKIN_TONE_NAMES), tone('Hair', 'hair', HAIR_TONES, HAIR_TONE_NAMES), tone('Eyes', 'eyes', EYES)];
    for (const slot of SLOTS) {
      const sel = f.getPart(slot), def = getPart(slot, sel?.id);
      if (!sel || !def) continue;
      items.push({ kind: 'head', label: `${SLOT_LABELS[slot]}: ${def.label}` });
      for (const [ch, c] of Object.entries(def.channels)) {
        const now = sel.colors?.[ch] ?? c.color;
        items.push(choice(c.label, SWATCHES, now, (v) => a.change((x) => x.setPartColor(slot as SlotId, ch, v)), (v) => (v.startsWith('@') ? `as ${v.slice(1)}` : v), (v) => (v.startsWith('@') ? (pal as any)[v.slice(1)] : v)));
      }
    }
    return { title: 'Colours', items };
  }

  private body(): Menu {
    const a = this.actor, f = a.flex;
    const who = f.getPerson(), body = f.getBody();
    const person = <K extends 'age' | 'build' | 'frame' | 'features'>(label: string, k: K, options: readonly string[]): Item =>
      choice(label, options, (who[k] as string | undefined) ?? options[k === 'age' ? 1 : k === 'build' ? 4 : 0], (v) => a.change((x) => x.setPerson({ ...x.getPerson(), [k]: v })));
    const items: Item[] = [
      person('Age', 'age', AGES),
      person('Build', 'build', BUILDS),
      person('Frame', 'frame', FRAMES),
      person('Features', 'features', FEATURES),
      { kind: 'toggle', label: 'Left-handed', on: f.isLeftHanded, flip: () => a.change((x) => x.setLeftHanded(!x.isLeftHanded)) },
      { kind: 'toggle', label: 'Caricature', on: f.isCaricature, flip: () => a.change((x) => x.setCaricature(!x.isCaricature)) },
    ];
    let group = '';
    for (const p of BODY_PARAMS) {
      if (p.group !== group) items.push({ kind: 'head', label: (group = p.group) });
      const [min, max] = sliderRange(p, f.isCaricature), step = Math.max(0.01, +((max - min) / 32).toFixed(2));
      items.push({ kind: 'range', label: p.label, value: body[p.key], min, max, step, set: (v) => this.later(`body.${p.key}`, () => a.change((x) => x.setBody({ [p.key]: v } as Partial<BodyParams>))), show: (v) => v.toFixed(2) });
    }
    return { title: 'Body', items };
  }

  private faceMenu(): Menu {
    const a = this.actor, face = a.flex.getFace();
    return {
      title: 'Face',
      items: (Object.keys(FACE_OPTIONS) as (keyof FaceOptions)[]).map((k) => choice(k[0].toUpperCase() + k.slice(1), FACE_OPTIONS[k] as string[], face[k] as string, (v) => a.change((x) => x.setFace({ [k]: v } as Partial<FaceOptions>)))),
    };
  }

  private animation(): Menu {
    const a = this.actor, app = this.app;
    const props = ['', ...Object.keys(PROPS)];
    const gestures: (ClipName | null)[] = [null, ...CLIP_LIST.filter((c) => CLIP_INFO[c].gesture)];
    const over = (c: ClipName | null) => {
      // a gesture is laid over a gait: a walk, if none plays
      if (c && !CLIP_INFO[a.clip].speed) a.play('Walk');
      a.gesture(c);
      app.changed();
    };
    return {
      title: 'Animation',
      items: [
        clipItem(a),
        choice('Over it', gestures, a.over, over, (c) => (c ? CLIP_INFO[c].label : 'Nothing')),
        { kind: 'do', label: 'From the start', run: () => (a.replay(), app.pause(false)) },
        choice('Right hand', props, a.props.R ?? '', (p) => (a.setProps({ ...a.props, R: p || undefined }), app.changed()), (p) => p || 'Empty'),
        choice('Left hand', props, a.props.L ?? '', (p) => (a.setProps({ ...a.props, L: p || undefined }), app.changed()), (p) => p || 'Empty'),
        { kind: 'toggle', label: 'Face acts', on: a.face.alive, flip: () => (a.setFace({ alive: !a.face.alive }), app.changed()) },
        choice<FaceName | null>('Expression', [null, ...FACE_NAMES], a.face.held, (held) => (a.setFace({ held }), app.changed()), (n) => n ?? 'The clip’s'),
        { kind: 'toggle', label: 'Talking', on: a.face.talking, flip: () => (a.setFace({ talking: !a.face.talking }), app.changed()) },
        { kind: 'toggle', label: 'Turntable spins', on: this.spin, flip: () => ((this.spin = !this.spin), app.changed()) },
      ],
    };
  }

  // ---- thumbnails ---------------------------------------------------------------------

  /** One preset at a time, built on the worker and drawn small, until every chip of the strip has its picture. */
  private thumbnail(): void {
    const made = this.thumbMade;
    if (made) {
      // drawn here, inside the frame, so that the corner it is drawn in is never shown
      this.thumbMade = null;
      const { f, name, chip } = made, h = f.rig.params.height;
      this.thumbScene.add(f.object);
      f.play('Idle', { fade: 0 });
      f.update(0.5);
      this.thumbCam.position.set(Math.sin(0.4) * 2.3 * h, 0.75 * h, Math.cos(0.4) * 2.3 * h);
      this.thumbCam.lookAt(0, 0.52 * h, 0);
      const src = (this.thumbs[name] = this.app.stage.snapshot(this.thumbScene, this.thumbCam, 216, 300, 0.75));
      this.thumbScene.remove(f.object);
      f.dispose();
      this.presetStrip.image(chip, src);
      try {
        localStorage.setItem(THUMBS, JSON.stringify(this.thumbs));
      } catch {
        // no room: they are drawn again next time
      }
      this.thumbing = false;
    }
    if (this.thumbing) return;
    const todo = PRESET_LIST.findIndex((p) => !this.thumbs[p.name]);
    if (todo < 0) return;
    this.thumbing = true;
    const name = PRESET_LIST[todo].name;
    const f = new Flexoid(PRESETS[name], { game: { lod: 1 }, worker: shared() });
    f.ready.then(
      () => (this.thumbMade = { f, name, chip: this.presets.at[todo] }),
      () => ((this.thumbs[name] = ' '), (this.thumbing = false)),
    );
  }
  private thumbMade: { f: Flexoid; name: string; chip: number } | null = null;
}
