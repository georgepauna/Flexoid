// An animal on the turntable, as people are: which one, its shape, its coat, what it wears, how it moves. Fetched when somebody first asks for it.
import * as THREE from 'three';
import { Animal, AnimalConfig, ANIMAL_GROUPS, ANIMAL_GROUP_LABELS, AnimalGroup, CLIP_KINDS, CLIP_KIND_LABELS, exportAnimal, getSpecies, getWear, listSpecies, SpeciesDef, WEAR_SLOTS, WEAR_SLOT_LABELS, wearFor, WearSlot } from '../../src/animals';
import type { StyleName } from '../../src';
import { App, Ground, GROUNDS, View } from './app';
import { dye } from './colour';
import type { Hit } from './find';
import { capital, chips } from './lists';
import { Past } from './past';
import { SKY, turntable } from './stage';
import { describe, saveButton, saveModel } from './take';
import type { Action, Block, Option, Page, Section, Tool } from './ui';

const pick = <T>(of: readonly T[]): T => of[Math.floor(Math.random() * of.length)];
/** Only what is said of it: nothing that is left to the breed. */
const clean = (c: AnimalConfig): AnimalConfig => JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(c).filter(([k, v]) => v !== undefined && k !== 'style' && k !== 'detail' && !(typeof v === 'object' && !Object.keys(v).length)))));
const long = (v: number) => (v < 0.1 ? `${(v * 1000).toFixed(0)} mm` : v < 1 ? `${(v * 100).toFixed(0)} cm` : `${v.toFixed(2)} m`);
const first = (s: SpeciesDef) => Object.keys(s.breeds)[0];
const SEA = '#4b9db0', CONDITIONS = ['Pristine', 'Worn', 'Ragged', 'Torn'];

interface Kept { config?: AnimalConfig; clip?: string; beside?: boolean }

export class Animals implements View {
  name = 'animals';
  label = 'Animals';
  icon = 'animals' as const;
  place = 'animals' as const;
  sections: Section[] = [
    { id: 'animal', label: 'Animal', icon: 'animals' },
    { id: 'shape', label: 'Shape', icon: 'shape' },
    { id: 'coat', label: 'Coat', icon: 'coat' },
    { id: 'wear', label: 'Wear', icon: 'wear' },
    { id: 'move', label: 'Move', icon: 'move' },
  ];
  readonly open = { animal: 'breeds' as 'breeds' | AnimalGroup, wear: 'outfit' as 'outfit' | WearSlot, colour: null as string | null };
  config: AnimalConfig = { species: 'dog' };
  animal: Animal;
  clip = 'Idle';
  private beside = false;
  private spin = false;
  private near = false;
  private table = new THREE.Group();
  private holder = new THREE.Group();
  private disc = turntable();
  /** One that goes into the water has it to its middle: a skin of water where the table was, to be seen through. */
  private pool = new THREE.Mesh(new THREE.CircleGeometry(1.45, 72), new THREE.MeshBasicMaterial({ color: '#2f7f96', transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide }));
  private size = new THREE.Vector3();
  /** Half of its longest side, in metres; how far over the table it hangs; how far to its side a person stands; where it is now. */
  private R = 1;
  private lift = 0;
  private side = 0;
  private up = 0;
  private raise = 0;
  private done = 0;
  private finer = 0;
  private queue = new Map<string, () => void>();
  private past = new Past(() => JSON.stringify(clean(this.config)), (json) => this.become(JSON.parse(json)), () => this.app.changed());

  constructor(private app: App) {
    const kept = app.kept<Kept>('animals');
    this.pool.rotation.x = -Math.PI / 2;
    this.pool.userData.noInk = true;
    this.pool.visible = false;
    this.table.add(this.disc, this.pool, this.holder);
    if (kept?.config && listSpecies().some((s) => s.id === kept.config!.species)) this.config = kept.config;
    this.beside = !!kept?.beside;
    try {
      this.animal = this.made();
    } catch {
      // (kept from before that breed was called something else)
      this.config = { species: 'dog' };
      this.animal = this.made();
    }
    this.holder.add(this.animal.object);
    if (kept?.clip && this.animal.clipNames.includes(kept.clip)) this.clip = kept.clip;
    this.animal.play(this.clip, { fade: 0 });
    this.measure();
  }
  private made(): Animal {
    return new Animal({ ...this.config, style: this.app.settings.style });
  }
  state(): Kept {
    return { config: clean(this.config), clip: this.clip, beside: this.beside };
  }

  // ---- on and off -----------------------------------------------------------------------

  enter(): void {
    const { stage } = this.app;
    stage.inset = { top: 44, bottom: 52 };
    stage.lamp = 4.2;
    stage.scene.add(this.table);
    this.stand();
    this.relit();
    this.frame(true);
    this.past.note();
  }
  leave(): void {
    const { stage } = this.app;
    stage.scene.remove(this.table);
    stage.inset = { top: 0, bottom: 0 };
    stage.lamp = 6;
    stage.scene.background = new THREE.Color(SKY);
    stage.scaleTo(1);
    const a = this.app.actors[this.app.active];
    if (a?.root.parent === this.table) this.table.remove(a.root), a.root.position.set(0, 0, 0);
  }
  /** Somebody beside it, to see how big it is. */
  private stand(): void {
    const on = this.beside, a = on ? this.app.actor() : this.app.actors[this.app.active];
    if (!a) return;
    if (!on) return void (a.root.parent === this.table && this.table.remove(a.root));
    a.root.position.set(-this.side - 0.1, 0, 0);
    a.root.rotation.set(0, 0, 0);
    this.table.add(a.root);
    a.play('Idle');
  }

  // ---- how big it is ----------------------------------------------------------------------

  private measure(): void {
    const { skin, skel } = this.animal.inside, K = this.animal.scale, box = new THREE.Box3(), v = new THREE.Vector3();
    for (let i = 0; i < skin.pos.length; i += 9) box.expandByPoint(v.set(skin.pos[i], skin.pos[i + 1], skin.pos[i + 2]).multiplyScalar(K));
    box.getSize(this.size);
    this.R = Math.max(this.size.x, this.size.y, this.size.z) / 2;
    this.lift = skel.afloat ? -box.min.y + this.R * 0.35 : 0;
    this.side = this.size.x / 2 + 0.55;
    const s = Math.max(this.R * 1.25, this.beside ? this.side + 0.45 : 0) / 1.05;
    this.disc.scale.setScalar(s);
    this.pool.scale.setScalar(s);
    this.app.stage.scaleTo(Math.max(this.R * 1.1, this.beside ? this.app.actor().height / 2 : 0));
    this.wet();
  }
  private get swims(): boolean {
    const { afloat, bed } = this.animal.inside.skel;
    return !afloat && !bed && this.animal.info(this.clip).kind === 'water';
  }
  private wet(): void {
    const { afloat, bed } = this.animal.inside.skel, g = this.app.settings.ground;
    this.pool.visible = this.swims;
    this.disc.visible = !this.swims;
    if (this.app.view === this || !this.app.view) this.app.stage.scene.background = new THREE.Color(afloat || bed ? SEA : GROUNDS[g === 'wood' ? 'sky' : g]);
  }
  private frame(snap = false): void {
    const { stage } = this.app, person = this.beside ? this.app.actor().height : 0, h = Math.max(this.size.y + this.lift, person), w = this.beside ? Math.max(this.size.z, this.size.x + 1.4) : Math.max(this.size.z, this.size.x);
    this.raise = 0;
    stage.minDist = this.R * 1.2;
    stage.maxDist = stage.fit(w, h) * 5;
    const dist = this.near ? stage.fit(this.R * 1.1, this.R * 0.95) : stage.fit(w * 1.3, h * 1.3) + this.size.z * 0.2;
    stage.place(snap ? 0.85 : stage.goal.yaw, 0.17, dist, this.middle(new THREE.Vector3()), snap);
  }
  private middle(out: THREE.Vector3): THREE.Vector3 {
    const head = this.near && (this.animal.anchors.nose ?? this.animal.bones.Head);
    if (head) return head.getWorldPosition(out).setY(out.y + this.raise * this.R);
    const h = Math.max(this.size.y + this.lift, this.beside ? this.app.actor().height : 0);
    return out.set(this.beside ? -this.side / 2 : 0, h * 0.5 + this.raise * this.R + (this.beside ? 0 : this.up - this.lift), 0);
  }
  resized(): void {
    this.frame();
  }
  relit(): void {
    const { stage } = this.app;
    if (this.animal.config.style !== this.app.settings.style) this.change({});
    stage.key.color.set(0xfff4e8);
    stage.rim.color.set(0xdfe8ff);
    stage.scene.fog = null;
    this.measure();
  }

  // ---- changes ---------------------------------------------------------------------------------

  /** Another shape, coat or thing to wear. `rough`: coarse for as long as a slider is dragged, and whole again once it rests. */
  change(c: Partial<AnimalConfig>, rough = false): void {
    const was = this.config;
    this.config = { ...this.config, ...c };
    clearTimeout(this.finer);
    try {
      this.animal.set({ ...this.config, style: this.app.settings.style as StyleName, detail: rough ? 0.4 : undefined });
    } catch (e: any) {
      this.config = was;
      return this.app.hud.toast(String(e?.message ?? e), 5);
    }
    if (rough) this.finer = window.setTimeout(() => (this.change({}), this.app.changed()), 260);
    if (!this.animal.clipNames.includes(this.clip)) this.play('Idle');
    this.measure();
    this.past.note();
    this.app.changed();
  }
  become(next: AnimalConfig): void {
    const was = this.config.species, grown = this.R;
    if (!next || typeof next !== 'object') throw new Error('an animal is an object with a species');
    if (!getSpecies(next.species).breeds[next.breed ?? first(getSpecies(next.species))]) throw new Error(`no such ${next.species}: ${next.breed}`);
    this.config = { species: next.species };
    this.change({ breed: undefined, size: undefined, body: undefined, options: undefined, pattern: undefined, colors: undefined, wear: undefined, worn: undefined, seed: undefined, ...next });
    if (next.species !== was) {
      const keep = this.animal.clipNames.includes(this.clip);
      this.play(keep ? this.clip : 'Idle');
      this.open.colour = null;
      if (this.open.wear !== 'outfit' && !wearFor(next.species).some((w) => w.slot === this.open.wear)) this.open.wear = 'outfit';
    }
    if (this.app.view !== this) return;
    this.stand();
    // (from a mouse to a whale there is nothing to be seen on the way)
    this.frame(this.R / grown > 1.6 || grown / this.R > 1.6);
  }
  /** Any animal of any breed, with a coat of its own and now and then something on. */
  surprise(): void {
    const s = pick(listSpecies()), breed = pick(Object.keys(s.breeds)), all = wearFor(s.id), wear: AnimalConfig['wear'] = {};
    for (const slot of WEAR_SLOTS) {
      const of = all.filter((w) => w.slot === slot);
      if (of.length && Math.random() < 0.28) wear[slot] = pick(of).id;
    }
    const body = Object.fromEntries(Object.entries(s.sliders).filter(() => Math.random() < 0.4).map(([k, d]) => [k, +Math.min(d.max, Math.max(d.min, (s.breeds[breed].body?.[k] ?? d.def ?? 1) * (0.9 + 0.2 * Math.random()))).toFixed(2)]));
    this.become({ species: s.id, breed, seed: 1 + Math.floor(Math.random() * 9999), body, wear });
  }
  play(name: string): void {
    this.clip = name;
    this.done = 0;
    this.animal.play(name);
    this.wet();
    this.app.pause(false);
  }
  private step(d: number): void {
    const all = listSpecies(), i = all.findIndex((s) => s.id === this.config.species);
    this.become({ species: all[(i + d + all.length) % all.length].id });
  }

  // ---- the frame -----------------------------------------------------------------------------------

  update(dt: number, sim: number): void {
    const { input, stage } = this.app, a = this.animal;
    for (const fn of this.queue.values()) fn();
    this.queue.clear();
    this.table.rotation.y += input.lx * 2.6 * dt + (this.spin ? 0.6 * dt : 0);
    this.raise = THREE.MathUtils.clamp(this.raise - input.ly * 0.9 * dt + input.lift * 0.004, -1, 1);
    a.update(sim);
    // a one-shot that goes on into nothing comes back to standing about
    const info = a.info(this.clip);
    if (sim > 0 && !info.loop && !info.into && this.time >= info.duration - 0.01 && (this.done += sim) > 0.35) this.play('Idle');
    // what flies is in the air, what swims in the water, and both come down again
    const want = this.lift + (info.kind === 'air' && info.loop ? this.size.y * 0.6 : this.pool.visible ? this.size.y * 0.55 : 0);
    this.up += (want - this.up) * Math.min(1, dt * 4);
    if (Math.abs(want - this.up) > this.R * 6) this.up = want;
    this.holder.position.y = this.pool.position.y = this.up;
    if (this.beside) this.app.actor().update(sim);
    this.middle(stage.goal.target);
  }
  private get time(): number {
    return this.animal.mixer.clipAction(this.animal.getClip(this.animal.current ?? this.clip)).time;
  }
  deck(): { label: string; at: number } {
    const now = this.animal.info(this.animal.current ?? this.clip);
    return { label: now.label, at: Math.min(1, this.time / now.duration) };
  }
  scrub(u: number): void {
    const a = this.animal, clip = a.getClip(a.current ?? this.clip), act = a.mixer.clipAction(clip);
    act.paused = false;
    act.enabled = true;
    act.time = Math.min(u, 0.999) * clip.duration;
    this.done = 0;
    a.update(0);
  }

  // ---- what is offered --------------------------------------------------------------------------------

  private later(key: string, fn: () => void): void {
    this.queue.set(key, fn);
  }
  page(section: string): Page {
    return section === 'shape' ? this.shape() : section === 'coat' ? this.coat() : section === 'wear' ? this.wear() : section === 'move' ? this.move() : this.which();
  }

  private which(): Page {
    const s = this.animal.species, breed = this.config.breed ?? first(s), at = this.open.animal, to = (x: typeof at) => () => void (this.open.animal = x), many = Object.keys(s.breeds).length;
    const kind = (d: SpeciesDef): Option => ({ label: d.label, note: d.about, pic: `breed:${d.id}/${first(d)}`, current: d.id === s.id, pick: () => this.become({ species: d.id }) });
    return {
      title: 'Animal',
      strip: [{ label: s.label.split(',')[0], current: at === 'breeds', pick: to('breeds') }, ...ANIMAL_GROUPS.map((g) => ({ label: ANIMAL_GROUP_LABELS[g], current: at === g, pick: to(g) }))],
      blocks: at === 'breeds' ? [
        { kind: 'head', label: `${s.breeds[breed].label}`, note: s.breeds[breed].about ?? s.about },
        { kind: 'bar', options: [{ label: 'Surprise me', note: 'Any animal of any breed', pick: () => this.surprise() }, { label: 'Another of its kind', note: 'The same breed with its markings fallen differently', pick: () => this.change({ seed: 1 + Math.floor(Math.random() * 9999) }) }] },
        { kind: 'tiles', shape: 'wide', options: Object.entries(s.breeds).map(([id, b]) => ({ label: b.label, note: b.about, pic: `breed:${s.id}/${id}`, current: id === breed, pick: () => this.become({ species: s.id, breed: id }) })) },
      ] : [
        ...(s.group === at ? [{ kind: 'head', label: s.label, note: s.about, act: many > 1 ? { label: `${many} breeds and forms`, run: to('breeds') } : undefined } as Block] : []),
        { kind: 'tiles', shape: 'wide', options: listSpecies().filter((d) => d.group === at).map(kind) },
      ],
    };
  }
  private shape(): Page {
    const s = this.animal.species, { traits } = this.animal.inside, c = this.config;
    return {
      title: 'Shape',
      blocks: [
        { kind: 'head', label: `${long(this.size.y)} high, ${long(this.size.z)} long`, act: { label: 'As the breed is', run: () => this.change({ size: undefined, body: undefined, options: undefined }) } },
        { kind: 'range', label: 'Size', value: c.size ?? 1, min: 0.5, max: 2, step: 0.01, set: (size) => this.later('size', () => (this.change({ size }, true), this.frame())) },
        ...Object.entries(s.sliders).map(([k, d]): Block => ({ kind: 'range', label: d.label, value: traits.body[k], min: d.min, max: d.max, step: 0.01, set: (v) => this.later(k, () => this.change({ body: { ...this.config.body, [k]: v } }, true)) })),
        ...Object.entries(s.options ?? {}).map(([k, o]) => chips(o.label, o.values, traits.options[k], (v) => this.change({ options: { ...this.config.options, [k]: v } }), capital)),
      ],
    };
  }
  /** One colour at a time, as with what people wear: the row of them, and under it the one that is open. */
  private colours(of: { id: string; label: string; now: string; own: boolean; set: (c: string) => void; off: () => void }[]): Block[] {
    const o = this.open, on = of.find((c) => c.id === o.colour);
    return [
      { kind: 'chips', line: true, options: of.map((c) => ({ label: c.label, swatch: c.now, dot: c.own, current: c === on, pick: () => ((o.colour = c === on ? null : c.id), (this.app.mixing = null)) })) },
      ...(on ? dye(this.app, `animal.${on.id}`, on.label, on.now, on.set, { none: { label: 'As the breed is', on: !on.own, pick: on.off } }) : []),
    ];
  }
  private coat(): Page {
    const s = this.animal.species, { traits, colors } = this.animal.inside, c = this.config;
    return {
      title: 'Coat',
      blocks: [
        { kind: 'head', label: 'Coat', act: { label: 'As the breed is', run: () => this.change({ colors: undefined, pattern: undefined, seed: undefined }) } },
        ...(s.patterns && s.patterns.length > 1 ? [chips('Pattern', s.patterns, traits.pattern, (pattern) => this.change({ pattern }), capital)] : []),
        { kind: 'bar', options: [{ label: 'Another of its kind', note: 'The same markings, fallen differently', pick: () => this.change({ seed: 1 + Math.floor(Math.random() * 9999) }) }] },
        { kind: 'note', label: 'Colours' },
        ...this.colours(Object.keys(s.colors).map((k) => ({ id: k, label: capital(k), now: colors[k], own: !!c.colors?.[k], set: (v) => this.later(`c.${k}`, () => this.change({ colors: { ...this.config.colors, [k]: v } })), off: () => { const { [k]: _, ...colors } = this.config.colors ?? {}; this.change({ colors }); } }))),
      ],
    };
  }

  private worn(slot: WearSlot): { id: string; colors?: Record<string, string> } | null {
    const s = this.animal.species, w = this.config.wear?.[slot] ?? s.breeds[this.config.breed ?? first(s)].wear?.[slot];
    return !w ? null : typeof w === 'string' ? { id: w } : w;
  }
  put(slot: WearSlot, w: { id: string; colors?: Record<string, string> } | null): void {
    const s = this.animal.species, bred = s.breeds[this.config.breed ?? first(s)].wear?.[slot];
    // (what a breed comes with is taken off by saying that nothing is there)
    this.change({ wear: { ...this.config.wear, [slot]: w ?? (bred ? '' : undefined) } });
  }
  private wear(): Page {
    const all = wearFor(this.config.species), slots = WEAR_SLOTS.filter((s) => all.some((w) => w.slot === s)), o = this.open, at = o.wear !== 'outfit' && slots.includes(o.wear) ? o.wear : 'outfit', to = (x: typeof at) => ((o.wear = x), (o.colour = null), (this.app.mixing = null));
    const strip: Option[] = [{ label: 'Outfit', current: at === 'outfit', pick: () => to('outfit') }, ...slots.map((s) => ({ label: WEAR_SLOT_LABELS[s], dot: !!this.worn(s), current: at === s, pick: () => to(s) }))];
    if (at === 'outfit') {
      const on = slots.filter((s) => this.worn(s)), off = slots.filter((s) => !this.worn(s));
      return { title: 'Wear', strip, blocks: [
        chips('Condition', [0, 1, 2, 3], this.config.worn ?? 0, (worn) => this.change({ worn }), (i) => CONDITIONS[i]),
        ...(on.length ? [{ kind: 'tiles', shape: 'square', options: on.map((s) => { const d = getWear(this.worn(s)!.id); return { label: d.label, sub: WEAR_SLOT_LABELS[s], note: d.about, pic: `wear:${d.id}`, pick: () => to(s) }; }) } as Block] : [{ kind: 'note', label: 'It has nothing on.' } as Block]),
        ...(off.length ? [{ kind: 'chips', label: 'Put on', options: off.map((s) => ({ label: WEAR_SLOT_LABELS[s], note: `${all.filter((w) => w.slot === s).length} to choose from`, pick: () => to(s) })) } as Block] : []),
        { kind: 'bar', options: [{ label: 'Take everything off', off: !on.length, pick: () => { const s = this.animal.species, bred = s.breeds[this.config.breed ?? first(s)].wear ?? {}; this.change({ wear: Object.fromEntries(Object.keys(bred).map((k) => [k, ''])) }); } }] },
      ] };
    }
    const now = this.worn(at), d = now && getWear(now.id);
    return { title: 'Wear', strip, blocks: [
      ...(d && now ? [
        { kind: 'head', label: d.label, note: d.about, act: { label: 'Take off', run: () => this.put(at, null) } } as Block,
        ...this.colours(Object.entries(d.channels).map(([ch, look]) => {
          const colors = now.colors ?? {};
          return { id: `${at}.${ch}`, label: capital(ch), now: colors[ch] ?? (look.color.startsWith('#') ? look.color : (this.animal.inside.colors[look.color] ?? '#888888')), own: !!colors[ch], set: (v: string) => this.later(`${at}.${ch}`, () => this.dyed(at, ch, now.id, { ...colors, [ch]: v })), off: () => { const { [ch]: _, ...rest } = colors; this.put(at, { id: now.id, colors: rest }); } };
        })),
      ] : [{ kind: 'head', label: WEAR_SLOT_LABELS[at] } as Block]),
      { kind: 'tiles', shape: 'square', options: [{ label: 'None', current: !now, pick: () => this.put(at, null) }, ...all.filter((w) => w.slot === at).map((w) => ({ label: w.label, note: w.about, pic: `wear:${w.id}`, current: w.id === now?.id, pick: () => ((o.colour = null), this.put(at, { id: w.id })) }))] },
    ] };
  }
  /** A colour of what is worn, on the mesh as it is: no need to sew it again. */
  private dyed(slot: WearSlot, ch: string, id: string, colors: Record<string, string>): void {
    this.animal.object.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.name === `${slot}_${ch}`) (m.material as THREE.MeshStandardMaterial).color.set(colors[ch]);
    });
    this.config = { ...this.config, wear: { ...this.config.wear, [slot]: { id, colors } } };
    this.past.note();
    this.app.changed();
  }
  private move(): Page {
    const a = this.animal, names = a.clipNames.filter((n) => n !== 'Stand'), now = a.info(this.clip);
    return {
      title: 'Move',
      blocks: [
        { kind: 'head', label: now.label, note: `${now.duration.toFixed(1)} s${now.loop ? ', goes round' : ''}${now.speed ? `, ${now.speed.toFixed(1)} m/s over the ground` : ''}. One of ${names.length} clips.` },
        ...CLIP_KINDS.map((k) => ({ k, of: names.filter((n) => a.info(n).kind === k) })).filter((x) => x.of.length).map(({ k, of }): Block => ({ kind: 'chips', label: CLIP_KIND_LABELS[k], options: of.map((n) => ({ label: a.info(n).label, current: n === this.clip, pick: () => this.play(n) })) })),
      ],
    };
  }

  private clips: 'all' | 'none' = 'all';
  take(): Page {
    const app = this.app, a = this.animal, name = `flexoid-${this.config.breed ?? this.config.species}`;
    return { title: 'Save and load', blocks: [
      { kind: 'head', label: 'A model for a game', note: 'A GLB file: the animal with what it wears, on its skeleton.' },
      chips('In the file', ['all', 'none'] as const, this.clips, (c) => (this.clips = c), (c) => (c === 'all' ? `With its ${a.clipNames.length} clips` : 'Without clips')),
      saveButton('Save the GLB', () => saveModel(app, name, this.clips === 'all' ? `the animal with ${a.clipNames.length} clips` : 'the animal', () => exportAnimal(a, { animations: this.clips }).finally(() => (this.holder.add(a.object), a.object.position.set(0, 0, 0))), () => clean(this.config))),
      { kind: 'head', label: 'The description', note: 'What makes this animal again, here or in code.' },
      { kind: 'sub', label: 'See, change, copy, load', value: 'JSON', menu: describe(app, name, () => clean(this.config), (c) => this.become(c)) },
    ] };
  }
  display(): Block[] {
    const s = this.app.settings, grounds: [Ground, string][] = [['sky', 'Sky'], ['paper', 'Paper'], ['grey', 'Grey'], ['night', 'Night']];
    return [{ kind: 'chips', label: 'Behind it', options: grounds.map(([g, label]) => ({ label, current: s.ground === g, swatch: GROUNDS[g as keyof typeof GROUNDS], pick: () => ((s.ground = g), this.app.relight(), this.app.changed()) })) }];
  }

  undo(d: -1 | 1): void {
    this.past.go(d);
  }
  private besides(): void {
    this.beside = !this.beside;
    this.measure();
    this.stand();
    this.frame();
    this.app.changed();
  }
  private closer(): void {
    this.near = !this.near;
    this.frame();
    this.app.changed();
  }
  tools(): Tool[] {
    return [
      { icon: 'undo', label: 'Undo', left: true, off: !this.past.can(-1), run: () => this.past.go(-1) },
      { icon: 'redo', label: 'Redo', left: true, off: !this.past.can(1), run: () => this.past.go(1) },
      { icon: 'dice', label: 'Surprise me', run: () => this.surprise() },
      { icon: this.near ? 'whole' : 'near', label: this.near ? 'The whole animal' : 'Closer', run: () => this.closer() },
      { icon: 'spin', label: 'Turn the table', on: this.spin, run: () => ((this.spin = !this.spin), this.app.changed()) },
      { icon: 'body', label: 'A person beside it', on: this.beside, run: () => this.besides() },
    ];
  }
  actions(): Action[] {
    const app = this.app;
    return [
      ...(app.fold === 'shut' ? ([{ keys: ['left', 'right'], label: 'Which', repeat: true, run: (d) => this.step(d) }] as Action[]) : []),
      { keys: ['x'], label: 'Surprise me', run: () => this.surprise() },
      { keys: ['y'], label: app.paused ? 'Play' : 'Pause', run: () => app.pause(), on: app.paused },
      { keys: ['r3'], label: 'Closer, whole', run: () => this.closer() },
      { keys: ['l3'], label: 'Undo', run: () => this.past.go(-1) },
      { pad: 'L stick', label: 'Turn, raise' },
      { pad: 'R stick', label: 'Camera' },
      { pad: 'L2 R2', label: 'Zoom' },
    ];
  }
}

/** Everything of the animals that can be looked for. */
export function hits(app: App): Hit[] {
  const at = async (section: string) => {
    const v = (await app.goTo('animals')) as Animals;
    if (app.section !== section) app.step(section);
    return v;
  };
  const all = listSpecies(), out: Hit[] = [], seen = new Set<string>();
  for (const d of all) {
    const own = d.label.toLowerCase();
    for (const [id, b] of Object.entries(d.breeds))
      out.push({ of: 'Animals', label: b.label.toLowerCase().includes(d.id) || b.label.toLowerCase() === own ? b.label : `${b.label} · ${own.split(/,| and /)[0]}`, about: `${d.label} ${id} ${b.about ?? ''} ${id === first(d) ? d.about : ''}`, pic: `breed:${d.id}/${id}`, run: () => void at('animal').then((v) => ((v.open.animal = 'breeds'), v.become({ species: d.id, breed: id }))) });
    for (const w of wearFor(d.id)) {
      if (seen.has(w.id)) continue;
      seen.add(w.id);
      out.push({ of: 'Worn by animals', label: w.label, about: `${w.about ?? ''} ${d.label}`, pic: `wear:${w.id}`, run: () => void at('wear').then((v) => {
        // on the animal that is there if it can wear it, otherwise on the first that can
        if (!wearFor(v.config.species).includes(w)) v.become({ species: d.id });
        v.open.wear = w.slot;
        v.put(w.slot, { id: w.id });
      }) });
    }
  }
  return out;
}
