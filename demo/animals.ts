// The Workshop's animals: a second panel, clip bar and readout beside the people's, on the same stage. Loaded when somebody first asks for them.
import * as THREE from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Animal, AnimalConfig, ANIMAL_GROUPS, ANIMAL_GROUP_LABELS, CLIP_KINDS, CLIP_KIND_LABELS, ClipKind, exportAnimal, getSpecies, getWear, listSpecies, WEAR_SLOTS, WEAR_SLOT_LABELS, wearFor, WearSlot } from '../src/animals';
import type { InkRenderer } from '../src/ink';
import { STYLE_NAMES, styleScene } from '../src/style';

type El = <K extends keyof HTMLElementTagNameMap>(tag: K, props?: Partial<HTMLElementTagNameMap[K]> & { class?: string }, ...kids: (Node | string)[]) => HTMLElementTagNameMap[K];
/** What the page lends: its stage, its helpers, and the person who stands beside an animal to show how big it is. */
export interface Lent {
  el: El;
  $: <T extends HTMLElement>(id: string) => T;
  stage: HTMLElement;
  renderer: THREE.WebGLRenderer;
  ink: InkRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  key: THREE.DirectionalLight;
  rim: THREE.DirectionalLight;
  turntable: THREE.Group;
  table: THREE.Object3D;
  person: { object: () => THREE.Object3D; height: () => number };
  spin: { get(): boolean; set(on: boolean): void };
  inked: { get(): boolean; set(on: boolean): void };
  save(filename: string, data: ArrayBuffer, config: string): Promise<void>;
  toast(msg: string): void;
  persist(): void;
  editJson(text: string, title: string, use: (config: any) => void): void;
}
export interface ZooState { config?: AnimalConfig; clip?: string; tab?: string; beside?: boolean }
export interface Zoo {
  show(on: boolean): void;
  frame(force?: boolean): void;
  relight(): void;
  update(dt: number): void;
  state(): ZooState;
  animal(): Animal;
}

const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const pick = <T>(of: readonly T[]): T => of[Math.floor(Math.random() * of.length)];
/** Any CSS colour a species gives, as the picker wants it. */
const hex = (c: string): string => '#' + new THREE.Color(c).getHexString();

export function zoo(lent: Lent, saved: ZooState): Zoo {
  const { el, $, stage, scene, camera, controls, key, rim, turntable, table, person } = lent;
  let config: AnimalConfig = saved.config && listSpecies().some((s) => s.id === saved.config!.species) ? saved.config : { species: 'dog' };
  let a: Animal;
  try { a = new Animal(config); } catch { a = new Animal((config = { species: 'dog' })); }
  let clip = saved.clip && a.clipNames.includes(saved.clip) ? saved.clip : 'Idle', tab = saved.tab ?? 'animal', beside = saved.beside ?? false, on = false;
  const holder = new THREE.Group();
  holder.add(a.object);

  // ---- the stage: as big as the animal is ------------------------------------------
  const box = new THREE.Box3(), size = new THREE.Vector3();
  let R = 1, lift = 0, up = 0, side = 0;
  // (one that goes into the water has it to its middle: a skin of water where the table was, to be seen through)
  const pool = new THREE.Mesh(new THREE.CircleGeometry(1.45, 72), new THREE.MeshBasicMaterial({ color: '#2f7f96', transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide }));
  pool.rotation.x = -Math.PI / 2;
  pool.userData.noInk = true;
  pool.visible = false;
  function wet(): void {
    const { afloat, bed } = a.inside.skel, swims = !afloat && !bed && a.info(clip).kind === 'water';
    pool.visible = on && swims;
    pool.scale.copy(table.scale);
    table.visible = !on || !swims;
    stage.classList.toggle('water', on && (afloat || bed || swims));
  }
  /** How big it stands, in metres, and where: a swimmer over the table, not on it. */
  function measure(): void {
    const { skin } = a.inside, K = a.scale, v = new THREE.Vector3();
    box.makeEmpty();
    for (let i = 0; i < skin.pos.length; i += 9) box.expandByPoint(v.set(skin.pos[i], skin.pos[i + 1], skin.pos[i + 2]).multiplyScalar(K));
    box.getSize(size);
    R = Math.max(size.x, size.y, size.z) / 2;
    lift = a.inside.skel.afloat ? -box.min.y + R * 0.35 : 0;
    side = size.x / 2 + 0.55;
  }
  function frame(force = false): void {
    const both = beside ? { h: Math.max(size.y, person.height()), w: Math.max(size.z, size.x + 1.4) } : { h: size.y + lift, w: Math.max(size.z, size.x) };
    const dir = camera.position.clone().sub(controls.target).normalize();
    if (force) dir.set(0.8, 0.2, 0.75).normalize();
    const tan = Math.tan((camera.fov * Math.PI) / 360), far = (Math.max(both.h * 1.45, (both.w * 1.3) / camera.aspect) / 2 / tan) * 1.12 + size.z * 0.2;
    controls.target.set(beside ? -side / 2 : 0, both.h * 0.42, 0);
    camera.position.copy(controls.target).addScaledVector(dir, far);
    controls.minDistance = R * 1.2;
    controls.maxDistance = far * 4;
    camera.near = far * 0.01;
    camera.far = far * 12;
    camera.updateProjectionMatrix();
    // the lamp, its shadows and the table go with it
    const s = Math.max(R, beside ? person.height() / 2 : 0);
    key.target.position.set(0, 0, 0);
    key.position.set(3.5, 4.2, 2.5).multiplyScalar(s * 1.3);
    Object.assign(key.shadow.camera, { left: -2.6 * s, right: 2.6 * s, top: 3 * s, bottom: -2 * s, near: 0.3 * s, far: 15 * s });
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.normalBias = 0.012 * s;
    table.scale.setScalar(Math.max(R * 1.25, beside ? side + 0.45 : 0) / 1.05);
    wet();
  }
  function relight(): void {
    lent.ink.enabled = styleScene(a.config.style ?? 'inked', { renderer: lent.renderer, scene, key, rim, ink: lent.ink }).ink && lent.inked.get();
    key.color.set(0xfff4e8);
    rim.color.set(0xdfe8ff);
    scene.fog = null;
    frame();
  }
  const place = (): void => {
    const p = person.object();
    p.visible = !on || beside;
    p.position.x = on && beside ? -side - 0.1 : 0;
  };

  // ---- changes ---------------------------------------------------------------------
  /** Another shape, coat or thing to wear. Coarse while a slider is dragged, whole again when it is let go. */
  function change(c: Partial<AnimalConfig>, o: { rough?: boolean; paint?: boolean; frame?: boolean } = {}): void {
    config = { ...config, ...c };
    try {
      a.set({ ...config, detail: o.rough ? 0.4 : undefined });
    } catch (e: any) {
      lent.toast(String(e?.message ?? e));
      return;
    }
    if (!a.clipNames.includes(clip)) play('Idle');
    measure();
    relight();
    if (o.frame) frame(true);
    place();
    if (o.paint !== false) paint();
    paintReadout();
    lent.persist();
  }
  function become(next: AnimalConfig): void {
    const other = next.species !== config.species;
    // (what is left out of the new one is not to stay from the old)
    config = { ...({ breed: undefined, size: undefined, body: undefined, options: undefined, pattern: undefined, colors: undefined, wear: undefined, worn: undefined, seed: undefined, style: config.style } as Partial<AnimalConfig>), ...next };
    change({}, { frame: true });
    if (other) (play(a.clipNames.includes(clip) ? clip : 'Idle'), content.scrollTo(0, 0));
  }

  // ---- the panel -------------------------------------------------------------------
  const content = $('zoo-content'), card = (title: string, current: string, ...kids: Node[]) => el('section', { class: 'card' }, el('header', {}, el('h2', {}, title), el('span', { class: 'current' }, current)), ...kids);
  const chip = (label: string, pressed: boolean, onclick: () => void, title = '') => el('button', { class: 'chip', type: 'button', ariaPressed: String(pressed), onclick, title }, label);
  const hint = (text: string) => el('p', { class: 'hint' }, text);
  const capital = (s: string) => s.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase()).replace(/ [A-Z]/g, (c) => c.toLowerCase());
  function range(id: string, label: string, value: number, min: number, max: number, set: (v: number, rough: boolean) => void): HTMLElement {
    const out = el('output', { htmlFor: id as any }, value.toFixed(2)), input = el('input', { type: 'range', id, min: String(min), max: String(max), step: '0.01', value: String(value) });
    let waits = false;
    input.oninput = () => {
      out.textContent = Number(input.value).toFixed(2);
      if (waits) return;
      waits = true;
      requestAnimationFrame(() => { waits = false; set(Number(input.value), true); });
    };
    input.onchange = () => requestAnimationFrame(() => set(Number(input.value), false));
    return el('div', { class: 'slider' }, el('label', { htmlFor: id }, label), input, out);
  }
  function colour(label: string, id: string, value: string, set: (v: string) => void): HTMLElement {
    const input = el('input', { type: 'color', id, value: hex(value) });
    input.setAttribute('aria-label', label);
    input.oninput = () => set(input.value);
    return el('div', { class: 'color-row' }, el('span', {}, label), el('div', { class: 'swatches' }, input));
  }

  /** What is asked for by name: kinds and breeds, the best answers first (an orca is a dolphin here, a mantis with the ants). */
  let asked = '';
  function find(): HTMLElement {
    const list = el('div', { class: 'chips', style: 'margin-top:8px' as any }), words = () => asked.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    const show = () => {
      const w = words(), found: { on: number; label: string; about: string; to: AnimalConfig }[] = [];
      // (the beginning of a word counts; in what is said about it, only a whole one of more than three letters)
      const fits = (label: string, about: string) => { const l = label.toLowerCase().split(/[^a-z0-9]+/), t = about.toLowerCase().split(/[^a-z0-9]+/); return w.every((x) => l.some((y) => y.startsWith(x))) ? 2 : w.every((x) => l.some((y) => y.startsWith(x)) || (x.length > 3 && t.includes(x))) ? 1 : 0; };
      if (w.length) for (const d of listSpecies()) {
        const own = fits(`${d.label} ${d.id}`, d.about);
        if (own) found.push({ on: own * 2 + 1, label: d.label, about: d.about, to: { species: d.id } });
        for (const [id, b] of Object.entries(d.breeds)) { const k = fits(`${b.label} ${id}`, b.about); if (k && !(own && b.label === d.label)) found.push({ on: k * 2, label: b.label.toLowerCase().includes(d.id) || d.id === id ? b.label : `${b.label} · ${d.label.split(/,| and /)[0].toLowerCase()}`, about: b.about, to: { species: d.id, breed: id } }); }
      }
      found.sort((x, y) => y.on - x.on);
      list.replaceChildren(...found.slice(0, 24).map((x) => chip(x.label, x.to.species === config.species && (x.to.breed ?? '') === (config.breed ?? ''), () => become(x.to), x.about)), ...(w.length && !found.length ? [hint('No animal of that name yet.')] : []));
    };
    const input = el('input', { type: 'search', class: 'find', id: 'zoo-find', value: asked, placeholder: 'Find an animal: orca, robin, wombat …', autocomplete: 'off', oninput: () => { asked = input.value; show(); } });
    input.setAttribute('aria-label', 'Find an animal by name');
    show();
    return el('div', { class: 'finder' }, input, list);
  }
  function animalTab(): Node[] {
    const s = a.species, breeds = Object.entries(s.breeds), breed = config.breed ?? breeds[0][0];
    return [
      find(),
      card(s.label, s.about ? '' : s.id, el('p', { class: 'hint' }, s.about), el('div', { class: 'chips breeds' }, ...breeds.map(([id, b]) => chip(b.label, id === breed, () => become({ species: s.id, breed: id }), b.about))), hint(s.breeds[breed].about)),
      ...ANIMAL_GROUPS.map((g) => ({ g, of: listSpecies().filter((d) => d.group === g) })).filter((x) => x.of.length).map(({ g, of }) =>
        card(ANIMAL_GROUP_LABELS[g], '', el('div', { class: 'chips' }, ...of.map((d) => chip(d.label, d.id === s.id, () => become({ species: d.id }), d.about))))),
    ];
  }
  function shapeTab(): Node[] {
    const s = a.species, { traits } = a.inside;
    return [
      card('Shape', '', range('z-size', 'Size', config.size ?? 1, 0.5, 2, (v, rough) => change({ size: v }, { rough, paint: false })),
        ...Object.entries(s.sliders).map(([k, d]) => range('z-' + k, d.label, traits.body[k], d.min, d.max, (v, rough) => change({ body: { ...config.body, [k]: v } }, { rough, paint: false }))),
        el('button', { class: 'linkish', type: 'button', onclick: () => change({ size: undefined, body: undefined }) }, 'as the breed is')),
      ...Object.entries(s.options ?? {}).map(([k, o]) => card(o.label, capital(traits.options[k]), el('div', { class: 'chips' }, ...o.values.map((v) => chip(capital(v), traits.options[k] === v, () => change({ options: { ...config.options, [k]: v } })))))),
      card('Style', '', el('div', { class: 'chips' }, ...STYLE_NAMES.map((n) => chip(capital(n), (config.style ?? 'inked') === n, () => change({ style: n })))), hint('How it is drawn: the ink, the light and how far its proportions go.')),
    ];
  }
  function coatTab(): Node[] {
    const s = a.species, { traits, colors } = a.inside;
    return [
      ...(s.patterns && s.patterns.length > 1 ? [card('Pattern', capital(traits.pattern), el('div', { class: 'chips' }, ...s.patterns.map((p) => chip(capital(p), p === traits.pattern, () => change({ pattern: p })))),
        el('div', { class: 'chips', style: 'margin-top:8px' as any }, chip('Another one of its kind', false, () => change({ seed: 1 + Math.floor(Math.random() * 9999) }), 'The same pattern, fallen differently')))] : []),
      card('Colours', '', el('div', { class: 'colors' }, ...Object.keys(s.colors).map((k) => colour(capital(k), 'z-c-' + k, colors[k], (v) => change({ colors: { ...config.colors, [k]: v } }, { paint: false })))),
        el('button', { class: 'linkish', type: 'button', onclick: () => change({ colors: undefined, pattern: undefined, seed: undefined }) }, 'as the breed is')),
    ];
  }
  function wearTab(): Node[] {
    const s = a.species, all = wearFor(s.id), breedWear = s.breeds[config.breed ?? Object.keys(s.breeds)[0]].wear;
    const put = (slot: WearSlot, w: { id: string; colors?: Record<string, string> } | null) => change({ wear: { ...config.wear, [slot]: w ?? undefined, ...(w || !breedWear?.[slot] ? {} : { [slot]: '' }) } });
    const cards = WEAR_SLOTS.map((slot) => {
      const of = all.filter((w) => w.slot === slot);
      if (!of.length) return null;
      const w = config.wear?.[slot] ?? breedWear?.[slot], now = !w ? null : typeof w === 'string' ? { id: w, colors: undefined } : w, d = now && getWear(now.id);
      return card(WEAR_SLOT_LABELS[slot], d ? d.label : '', el('div', { class: 'chips' }, chip('None', !now, () => put(slot, null)), ...of.map((x) => chip(x.label, x.id === now?.id, () => put(slot, { id: x.id }), x.about))),
        ...(d ? [el('div', { class: 'colors' }, ...Object.entries(d.channels).map(([ch, look]) => colour(capital(ch), `z-w-${slot}-${ch}`, now!.colors?.[ch] ?? (look.color.startsWith('#') ? look.color : a.inside.colors[look.color] ?? '#888888'), (v) => {
          const colors = { ...(typeof config.wear?.[slot] === 'object' ? (config.wear[slot] as { colors?: Record<string, string> }).colors : undefined), [ch]: v };
          // (a mesh's own colour while the picker is open: no need to sew it again)
          a.object.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.name === `${slot}_${ch}`) (m.material as THREE.MeshStandardMaterial).color.set(v); });
          config = { ...config, wear: { ...config.wear, [slot]: { id: now!.id, colors } } };
          lent.persist();
        })))] : []));
    });
    return [
      card('Condition', '', el('div', { class: 'chips' }, ...['Pristine', 'Worn', 'Ragged', 'Torn'].map((l, i) => chip(l, (config.worn ?? 0) === i, () => change({ worn: i }))))),
      ...cards.filter((c): c is HTMLElement => !!c),
    ];
  }
  const TABS: { id: string; label: string; build: () => Node[] }[] = [
    { id: 'animal', label: 'Animal', build: animalTab },
    { id: 'shape', label: 'Shape', build: shapeTab },
    { id: 'coat', label: 'Coat', build: coatTab },
    { id: 'wear', label: 'Wear', build: wearTab },
  ];
  if (!TABS.some((t) => t.id === tab)) tab = 'animal';
  function paint(): void {
    const top = content.scrollTop;
    $('zoo-tabs').replaceChildren(...TABS.map((t) => el('button', { type: 'button', role: 'tab', ariaSelected: String(t.id === tab), onclick: () => { tab = t.id; paint(); content.scrollTop = 0; lent.persist(); } }, t.label)));
    content.replaceChildren(...TABS.find((t) => t.id === tab)!.build());
    content.scrollTop = top;
  }

  // ---- clips -----------------------------------------------------------------------
  const motion = $('zoo-motion');
  let kind: ClipKind = 'stand', back = 0;
  function play(name: string): void {
    clip = name;
    clearTimeout(back);
    a.play(name);
    const i = a.info(name);
    kind = i.kind as ClipKind;
    wet();
    // a one-shot that goes on into nothing comes back to standing about
    if (!i.loop && !i.into) back = window.setTimeout(() => clip === name && play('Idle'), i.duration * 1000 + 350);
    paintMotion();
    lent.persist();
  }
  function paintMotion(): void {
    const names = a.clipNames.filter((n) => n !== 'Stand'), has = CLIP_KINDS.filter((k) => names.some((n) => a.info(n).kind === k));
    if (!has.includes(kind)) kind = has[0];
    const toggle = (label: string, pressed: boolean, title: string, onclick: () => void) => chip(label, pressed, () => { onclick(); paintMotion(); lent.persist(); }, title);
    motion.replaceChildren(
      el('div', { class: 'motion-tabs', role: 'tablist', ariaLabel: 'Animation group' }, ...has.map((k) => el('button', { class: 'tab', type: 'button', role: 'tab', ariaSelected: String(k === kind), onclick: () => { kind = k; paintMotion(); } }, CLIP_KIND_LABELS[k]))),
      el('div', { class: 'motion-clips' }, ...names.filter((n) => a.info(n).kind === kind).map((n) => chip(a.info(n).label, n === clip, () => play(n)))),
      el('div', { class: 'motion-view' },
        toggle('Spin', lent.spin.get(), 'Turn the turntable', () => lent.spin.set(!lent.spin.get())),
        toggle('Ink', lent.inked.get(), 'Comic-book ink lines', () => { lent.inked.set(!lent.inked.get()); relight(); }),
        toggle('Beside a person', beside, 'The character from the People side stands next to it, at its true size', () => { beside = !beside; place(); frame(true); })),
    );
  }

  // ---- readout and buttons -----------------------------------------------------------
  function paintReadout(): void {
    let tris = 0, meshes = 0;
    a.object.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) (meshes++, (tris += (m.geometry.index?.count ?? 0) / 3)); });
    const long = (v: number) => (v < 0.1 ? `${(v * 1000).toFixed(0)} mm` : v < 1 ? `${(v * 100).toFixed(0)} cm` : `${v.toFixed(2)} m`);
    const rows: [string, string][] = [['Height', long(size.y)], ['Length', long(size.z)], ['Triangles', `${Math.round(tris).toLocaleString('en')} in ${meshes} meshes`], ['Rig', `${a.skeleton.bones.length} bones`], ['Clips', String(a.clipNames.length)]];
    $('zoo-readout').replaceChildren(...rows.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)]));
  }
  /** Any animal of any breed, with a coat of its own and now and then something on. */
  function surprise(): void {
    const s = pick(listSpecies()), breed = pick(Object.keys(s.breeds)), all = wearFor(s.id), wear: AnimalConfig['wear'] = {};
    for (const slot of WEAR_SLOTS) { const of = all.filter((w) => w.slot === slot); if (of.length && Math.random() < 0.28) wear[slot] = pick(of).id; }
    const body = Object.fromEntries(Object.entries(s.sliders).filter(() => Math.random() < 0.4).map(([k, d]) => { const at = s.breeds[breed].body?.[k] ?? d.def ?? 1; return [k, +Math.min(d.max, Math.max(d.min, at * (0.9 + 0.2 * Math.random()))).toFixed(2)]; }));
    become({ species: s.id, breed, seed: 1 + Math.floor(Math.random() * 9999), body, wear });
  }
  $('zoo-random').onclick = surprise;
  $('zoo-json').onclick = () => lent.editJson(JSON.stringify(plain(clean(config)), null, 2), 'Animal config', (c) => { getSpecies(c.species); become(c); });
  const exportBtn = $<HTMLButtonElement>('zoo-export');
  exportBtn.onclick = async () => {
    exportBtn.disabled = true;
    exportBtn.textContent = 'Exporting…';
    try {
      await lent.save(`flexoid-${config.breed ?? config.species}`, await exportAnimal(a), JSON.stringify(clean(config), null, 2));
    } catch (e: any) {
      lent.toast(e?.code === 'declined' ? 'Download cancelled.' : 'Export failed: ' + (e?.message ?? e));
    } finally {
      exportBtn.disabled = false;
      exportBtn.textContent = 'Download GLB';
    }
  };
  const clean = (c: AnimalConfig): AnimalConfig => Object.fromEntries(Object.entries(c).filter(([, v]) => v !== undefined && !(typeof v === 'object' && !Object.keys(v).length))) as unknown as AnimalConfig;

  measure();
  a.play(clip, { fade: 0 });
  paint();
  paintMotion();
  paintReadout();
  return {
    show(now) {
      on = now;
      wet();
      if (on) turntable.add(holder, pool);
      else (turntable.remove(holder, pool), table.scale.setScalar(1), Object.assign(camera, { near: 0.05, far: 60 }), camera.updateProjectionMatrix());
      place();
      if (on) (relight(), frame(true));
    },
    frame,
    relight,
    update(dt) {
      a.update(dt);
      // what flies is in the air, what swims in the water, and both come down again
      const want = lift + (a.info(clip).kind === 'air' && a.info(clip).loop ? size.y * 0.6 : pool.visible ? size.y * 0.55 : 0);
      up += (want - up) * Math.min(1, dt * 4);
      if (Math.abs(want - up) > R * 6) up = want;
      holder.position.y = up;
      pool.position.y = up;
    },
    state: () => ({ config: clean(config), clip, tab, beside }),
    animal: () => a,
  };
}
