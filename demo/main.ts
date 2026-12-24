import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { strToU8, zipSync } from 'three/examples/jsm/libs/fflate.module.js';
import {
  AGE_ABOUT,
  AGES,
  BODY_PARAMS,
  sliderRange,
  BodyParams,
  BUILD_ABOUT,
  BUILDS,
  BuildWorker,
  CarryId,
  ClipGroup,
  ClipProp,
  ClipName,
  CLIP_GROUPS,
  CLIP_INFO,
  Condition,
  CONDITION_ABOUT,
  CONDITIONS,
  exportGLB,
  EXPRESSION_FAMILIES,
  FACE_NAMES,
  FaceName,
  FACE_OPTIONS,
  FaceOptions,
  FEATURES,
  FEATURES_ABOUT,
  Flexoid,
  FlexoidConfig,
  Locomotion,
  FRAME_ABOUT,
  FRAMES,
  getPart,
  HAIR_TONES,
  ITEM,
  itemHand,
  listParts,
  localWorker,
  Missing,
  Palette,
  Person,
  personBody,
  PRESET_GROUPS,
  belongs,
  WORLD_IDS,
  WorldId,
  worldHolds,
  WORLDS,
  PRESETS,
  randomConfig,
  recolor,
  SKIN_TONES,
  SLOT_LABELS,
  SlotId,
  Theme,
  THEME_LABELS,
  THEMES,
  Walk,
  WALK_ABOUT,
  WALK_LABELS,
  WALKS,
  Hologram,
  InkRenderer,
  STYLE_ABOUT,
  modelled,
  STYLE_NAMES,
  STYLES,
  styleScene,
  surfaceKind,
} from '../src';
import { CastFile, CastKept, CastPerson, castConfig, changed as tuned, keepCast, keptCast, readCast, sayer, writeCast } from './castfile';
import { forest, Forest } from './forest';
import type { Zoo, ZooState } from './animals';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> & { class?: string } = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  const { class: cls, ...rest } = props as any;
  if (cls) e.className = cls;
  Object.assign(e, rest);
  e.append(...kids);
  return e;
};
const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const hot = (window as any).claude?.hot;
const STORE = 'flexoid-workshop-2';

// ---- saved state -----------------------------------------------------------------
interface Saved {
  config?: FlexoidConfig;
  anim?: ClipName;
  tab?: string;
  spin?: boolean;
  ink?: boolean;
  /** Shown as a picture made of light. */
  holo?: boolean;
  world?: WorldId | null;
  walk?: Walk | null;
  /** The level of the game build shown; null or missing: the full build. */
  build?: number | null;
  /** The face acts what the clips ask, blinks and looks about. */
  face?: boolean;
  /** The body goes with an expression that is held (`BODY_LANGUAGE`). */
  body?: boolean;
  /** Head and shoulders, in place of the whole figure. */
  wood?: boolean;
  bust?: boolean;
  /** A cast open to be tuned, with whoever was. */
  cast?: CastKept;
  /** The animals' side of the page, and whether it is the one shown. */
  zoo?: ZooState;
  animals?: boolean;
}
function load(): Saved {
  try {
    return JSON.parse(localStorage.getItem(STORE) ?? '{}');
  } catch {
    return {};
  }
}

function start(resumed: Saved): void {
  const saved: Saved = resumed.config ? resumed : load();
  // the face is painted coarse while things change, and fine once they settle
  const flex = new Flexoid(saved.config ?? PRESETS.Outlaw, { faceResolution: 384 });
  let refineTimer = 0;
  const refine = () => {
    clearTimeout(refineTimer);
    refineTimer = window.setTimeout(() => void flex.refineFace(1024), 350);
  };
  refine();
  let anim: ClipName = saved.anim && CLIP_INFO[saved.anim] ? saved.anim : 'Idle';
  let tab = saved.tab ?? 'outfit';
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let spin = saved.spin ?? !calm;
  let inked = saved.ink ?? true;
  let holo = saved.holo ?? false;
  let talk = false;
  // the face: wearing what the clip asks, blinking, the eyes about; or one expression held; and the eyes kept on whoever looks
  let alive = saved.face ?? true;
  let held: FaceName | null = null;
  let watch = false;
  // the body goes with the expression held: its bearing, and a tremble or a sigh
  let body = saved.body ?? true;
  // a cast open to be tuned (demo/castfile.ts): its people, and who of them is on the stage
  let cast: CastFile | null = null;
  let who: CastPerson | null = null;
  if (saved.cast) {
    try {
      ({ cast, at: who } = keptCast(saved.cast, PRESETS));
      if (!who?.now) who = null;
    } catch {
      /* a cast that no longer reads is let go */
    }
  }
  const faceOf = (mood: string | null | undefined): FaceName | null => (mood && (FACE_NAMES as readonly string[]).includes(mood) ? (mood as FaceName) : null);
  held = faceOf(who?.now?.mood);
  let bust = saved.bust ?? false;
  // standing in a wood at dusk instead of on the turntable
  let wooded = saved.wood ?? false;
  const setFace = (f: Flexoid): void => {
    const e = f.expression;
    e.acting = e.blinking = e.wandering = alive;
    e.talking = talk;
    e.face = held;
    f.bearing.follow = body;
    if (!watch) e.lookAt(null);
  };
  // the expressions to choose from, by kind
  const faceOptions = (chosen: string | null): HTMLElement[] =>
    Object.entries(EXPRESSION_FAMILIES).map(([family, names]) => {
      const group = el('optgroup', { label: family });
      group.append(...names.map((n) => el('option', { value: n, selected: chosen === n }, n)));
      return group;
    });
  setFace(flex);
  // which world the wardrobe is narrowed to (null: everything)
  let world: WorldId | null = saved.world && WORLD_IDS.includes(saved.world) ? saved.world : null;
  // whose clothes Random picks (null: anything on anybody)
  let walk: Walk | null = saved.walk && WALKS.includes(saved.walk) ? saved.walk : null;
  // the same character as a game build, made in a worker and shown in place of the full one
  let level: number | null = [0, 1, 2, 3].includes(saved.build as number) ? saved.build! : null;
  let twin: Flexoid | null = null;
  let twinConfig = '';

  // whoever of a cast is on the stage is the character as it is now
  const stash = (): void => {
    if (who?.now) who.now.config = plain(flex.toJSON());
  };
  const state = (): Saved => {
    stash();
    return { config: flex.toJSON(), anim, tab, spin, ink: inked, holo, world, walk, build: level, face: alive, body, bust, wood: wooded, ...(cast ? { cast: keepCast(cast, who) } : {}), zoo: zoo?.state() ?? saved.zoo, animals };
  };
  let saveTimer = 0;
  const persist = () => {
    refine();
    clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      try {
        localStorage.setItem(STORE, JSON.stringify(state()));
      } catch {
        /* storage is a convenience only */
      }
      if (castMark() !== castSig) paintCast();
    }, 300);
  };
  hot?.snapshot?.(state);
  // the animals' side, once somebody has asked for it (demo/animals.ts), and whether it has the stage
  let zoo: Zoo | null = null;
  let animals = false;

  // ---- stage -------------------------------------------------------------------
  const stage = $('stage');
  const canvas = $<HTMLCanvasElement>('view');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.NeutralToneMapping;
  const ink = new InkRenderer(renderer);
  ink.enabled = inked;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 1.05;
  const key = new THREE.DirectionalLight(0xfff4e8, 1.15);
  key.position.set(3.5, 4.2, 2.5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -2.2, right: 2.2, top: 3.2, bottom: -1, near: 0.5, far: 12 });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.01;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xdfe8ff, 0.7);
  rim.position.set(-3, 2.5, -3);
  scene.add(rim);
  const picture = new Hologram();
  /** The scene lit and inked as the character is drawn; the Ink chip still turns the lines off. */
  let wood: Forest | null = null, woodOf = '';
  const relight = () => {
    if (animals) return zoo?.relight();
    ink.enabled = styleScene(flex.getStyle(), { renderer, scene, key, rim, ink }).ink && inked;
    // the wood is grown for a way of being drawn, and again only for another
    const s = flex.getStyle(), kind = wooded ? surfaceKind(s.surface) + (surfaceKind(s.surface) === 'real' ? s.surface : '') : '';
    if (wood && kind !== woodOf) scene.remove(wood.group), wood.dispose(), (wood = null);
    if (wooded && !wood) (wood = forest(s)), scene.add(wood.group);
    woodOf = kind;
    key.color.set(0xfff4e8), rim.color.set(0xdfe8ff), (scene.fog = null);
    wood?.dress(scene, key, rim);
    for (const o of [table, shadowFloor, ruler, marker]) o.visible = !wood;
    stage.classList.toggle('dusk', !!wood);
    aim();
  };
  /** The lamp's shadows drawn over the whole stage, or, for a face in a realistic style, over the head alone and as fine as skin wants them. */
  function aim(): void {
    const near = bust && modelled(flex.getStyle()), at = near ? flex.rig.params.height * 0.9 : 0, c = key.shadow.camera;
    key.target.position.set(0, at, 0);
    key.target.updateMatrixWorld();
    key.position.set(3.5, 4.2 + (near ? at - 0.9 : 0), near ? 3.6 : 2.5);
    Object.assign(c, near ? { left: -0.55, right: 0.55, top: 0.55, bottom: -0.55 } : { left: -2.2, right: 2.2, top: 3.2, bottom: -1 });
    c.updateProjectionMatrix();
  }
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 60);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.maxPolarAngle = Math.PI * 0.53;
  controls.autoRotateSpeed = 1.6;

  // turntable with degree ticks, and a height ruler: this is a fitting room
  const tableTex = new THREE.CanvasTexture(document.createElement('canvas'));
  tableTex.colorSpace = THREE.SRGBColorSpace;
  const table = new THREE.Mesh(new THREE.CircleGeometry(1.05, 96), new THREE.MeshStandardMaterial({ map: tableTex, roughness: 1 }));
  table.rotation.x = -Math.PI / 2;
  table.receiveShadow = true;
  const turntable = new THREE.Group();
  turntable.add(table);
  // the props stay clean: only the character is inked
  table.userData.noInk = true;
  scene.add(turntable);
  const shadowFloor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: 0.16 }));
  shadowFloor.rotation.x = -Math.PI / 2;
  shadowFloor.position.y = -0.002;
  shadowFloor.receiveShadow = true;
  shadowFloor.userData.noInk = true;
  scene.add(shadowFloor);
  const rulerTex = new THREE.CanvasTexture(document.createElement('canvas'));
  rulerTex.colorSpace = THREE.SRGBColorSpace;
  const RULER_H = 2.6;
  const ruler = new THREE.Mesh(new THREE.PlaneGeometry(0.34, RULER_H), new THREE.MeshBasicMaterial({ map: rulerTex, transparent: true, toneMapped: false }));
  ruler.position.set(-1.05, RULER_H / 2, -0.45);
  ruler.userData.noInk = true;
  scene.add(ruler);
  const marker = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.012, 0.012), new THREE.MeshBasicMaterial({ color: '#ffc800', toneMapped: false }));
  marker.position.set(-0.98, 1.75, -0.44);
  marker.userData.noInk = true;
  scene.add(marker);

  function paintProps(): void {
    const ink = css('--ink');
    const muted = css('--muted');
    const a = css('--stage-a');
    // turntable
    const tc = tableTex.image as HTMLCanvasElement;
    tc.width = tc.height = 1024;
    const g = tc.getContext('2d')!;
    g.fillStyle = css('--stage-b');
    g.fillRect(0, 0, 1024, 1024);
    void a;
    g.translate(512, 512);
    g.strokeStyle = muted;
    g.fillStyle = muted;
    g.lineWidth = 3;
    g.beginPath();
    g.arc(0, 0, 500, 0, Math.PI * 2);
    g.stroke();
    g.font = '600 22px sans-serif';
    g.textAlign = 'center';
    for (let deg = 0; deg < 360; deg += 5) {
      const long = deg % 45 === 0;
      g.save();
      g.rotate((deg * Math.PI) / 180);
      g.globalAlpha = long ? 0.9 : 0.45;
      g.lineWidth = long ? 4 : 2;
      g.beginPath();
      g.moveTo(0, -500);
      g.lineTo(0, long ? -462 : -482);
      g.stroke();
      if (long) g.fillText(String(deg) + '°', 0, -432);
      g.restore();
    }
    tableTex.needsUpdate = true;
    // ruler: a tick every 10 cm, a label every 50 cm
    const rc = rulerTex.image as HTMLCanvasElement;
    rc.width = 136;
    rc.height = 1040;
    const r = rc.getContext('2d')!;
    r.clearRect(0, 0, rc.width, rc.height);
    r.strokeStyle = ink;
    r.fillStyle = ink;
    r.font = '600 24px sans-serif';
    r.textBaseline = 'middle';
    r.lineWidth = 3;
    r.globalAlpha = 0.75;
    r.beginPath();
    r.moveTo(132, 0);
    r.lineTo(132, 1040);
    r.stroke();
    for (let i = 0; i <= 26; i++) {
      const y = 1040 - (i / 26) * 1040;
      const big = i % 5 === 0;
      r.globalAlpha = big ? 0.9 : 0.45;
      r.lineWidth = big ? 3 : 2;
      r.beginPath();
      r.moveTo(132, y);
      r.lineTo(big ? 84 : 108, y);
      r.stroke();
      if (big && i > 0) r.fillText((i / 10).toFixed(1), 22, y);
    }
    rulerTex.needsUpdate = true;
  }
  paintProps();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', paintProps);
  new MutationObserver(paintProps).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  turntable.add(flex.object);
  relight();

  let framedHeight = 0;
  function frame(force = false): void {
    if (animals) return zoo?.frame(force);
    const h = flex.rig.params.height;
    marker.position.y = h;
    if (!force && Math.abs(h - framedHeight) < 0.02) return;
    const dir = camera.position.clone().sub(controls.target);
    if (force) dir.set(bust ? 0.3 : 0.55, bust ? 0.04 : 0.16, 1).normalize();
    else dir.normalize();
    const aspect = camera.aspect, tan = Math.tan((camera.fov * Math.PI) / 360);
    // a bust: from the chest to over the crown, as a game that shows who is speaking has them
    // and in the upper part of the stage, over the clips
    const head = flex.rig.dims.hh * flex.rig.K, seen = bust ? Math.max(head * 4.3, (head * 3.6) / aspect) : 0;
    const dist = bust ? seen / 2 / tan : (h * 1.35) / tan / (aspect < 0.8 ? aspect * 2.3 : 1.95);
    controls.target.set(0, bust ? h + head * 0.5 - seen / 2 : h * 0.5, 0);
    camera.position.copy(controls.target).addScaledVector(dir, dist);
    controls.minDistance = bust ? dist * 0.4 : h * 0.6;
    controls.maxDistance = h * 6;
    framedHeight = h;
    aim();
  }

  function resize(): void {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    renderer.setSize(w, h, false);
    ink.setSize(w, h);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(() => {
    resize();
    frame(true);
  }).observe(stage);
  resize();
  frame(true);

  // ---- motion ------------------------------------------------------------------
  const motion = $('motion');
  // with `over` on, a clip whose arms read over a gait is laid over the one that plays (a walk, if none does)
  let over = false;
  let gestured: ClipName | null = null;
  // what is done to the character is done to its game build as well
  const shown = () => (twin ? [flex, twin] : [flex]);
  // a test thing for the clips that go into a pocket, which has nothing of its own in it: a slab the size of a phone
  const slabs = new Map<Flexoid, THREE.Object3D>();
  function slab(f: Flexoid): THREE.Object3D {
    if (!slabs.has(f)) slabs.set(f, new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.07, 0.145).translate(0, 0, 0.02), new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.45 })));
    return slabs.get(f)!;
  }
  // the things a clip was drawn with (a broom, a pen, an open book): made for the figure, and in its hands while that clip plays
  const drawn = new WeakMap<Flexoid, ClipProp[]>();
  function props(f: Flexoid, name: ClipName): void {
    for (const p of drawn.get(f) ?? []) {
      if (f.holding(p.hand) === p.object) f.release(p.hand);
      p.object.removeFromParent();
      p.object.traverse((o) => (o as THREE.Mesh).isMesh && ((o as THREE.Mesh).geometry.dispose(), ((o as THREE.Mesh).material as THREE.Material).dispose()));
    }
    const now = f.propsFor(name);
    drawn.set(f, now);
    for (const p of now) f.propAt(p);
  }
  /** Every frame: a thing its clip takes up or leaves (a sack off the floor) is in the hand or stands, as the clip has it now. */
  const propsNow = (f: Flexoid): void => {
    for (const p of drawn.get(f) ?? []) if (p.from !== undefined || p.to !== undefined || p.strung || p.cords || p.whirl) f.propAt(p, f.clipTime);
  };
  /** Before a clip plays: the thing in the pocket for a take, in the hand for a put or a hold, and out of the way of everything else; then the clip's own things. */
  function ready(f: Flexoid, name: ClipName): void {
    const thing = slab(f);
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
    props(f, name);
  }
  // the legs at any speed (`Locomotion`), as a game has them, in place of one clip: the slider under Move
  let going: { speed: number; height: number; top: 'leaps' | 'sprint'; legs: Map<Flexoid, Locomotion> } | null = null;
  const went = { speed: 1.3, height: 0.5, top: 'leaps' as 'leaps' | 'sprint' };
  function go(change: Partial<typeof went> = {}): void {
    Object.assign(went, change);
    if (!going) {
      window.clearTimeout(back);
      if (!over) for (const f of shown()) f.gesture(null), (gestured = null);
      for (const f of shown()) ready(f, 'Walk');
      anim = 'Walk';
      group = 'Move';
      going = { ...went, legs: new Map() };
      paintMotion();
      persist();
    }
    Object.assign(going, went);
  }
  function step(dt: number): void {
    if (!going) return;
    for (const f of shown()) {
      let legs = going.legs.get(f);
      if (!legs) going.legs.set(f, (legs = new Locomotion(f)));
      legs.top = going.top;
      legs.update(dt, going.speed);
      f.object.position.y = legs.rise;
    }
    const said = $('go-said'), legs = going.legs.get(flex)!, now = `${going.speed.toFixed(1)} m/s · ${legs.clip ? CLIP_INFO[legs.clip].label : ''}`;
    if (said && said.textContent !== now) said.textContent = now;
  }
  function halt(): void {
    if (!going) return;
    for (const [f, legs] of going.legs) legs.reset(), (f.object.position.y = 0);
    going = null;
  }
  /** The bar under the clips of Move: any speed there is, what the fastest of it is, and a jump out of it as high as asked. */
  function goBar(): HTMLElement {
    const range = (id: string, label: string, min: number, max: number, value: number, unit: string, set: (v: number) => void) => {
      const out = el('output', { id: `${id}-said` }, unit ? `${value.toFixed(2)} ${unit}` : going ? '' : 'drag to go');
      const input = el('input', { type: 'range', id, min: String(min), max: String(max), step: '0.05', value: String(value) });
      input.oninput = () => (unit && (out.textContent = `${Number(input.value).toFixed(2)} ${unit}`), set(Number(input.value)));
      return el('div', { class: 'go-range' }, el('label', { htmlFor: id }, label), input, out);
    };
    const top = (t: 'leaps' | 'sprint', label: string, title: string) => el('button', { class: 'chip', type: 'button', ariaPressed: String(went.top === t), title, onclick: () => (go({ top: t }), paintMotion()) }, label);
    return el(
      'div',
      { class: 'motion-go', role: 'group', ariaLabel: 'Going at any speed' },
      range('go', 'Speed', 0, 10, went.speed, '', (speed) => go({ speed })),
      el('button', { class: 'chip', type: 'button', title: 'A jump at whatever speed it goes, that high', onclick: () => {
        go();
        step(0);
        for (const legs of going!.legs.values()) legs.jump(went.height);
      } }, 'Jump'),
      range('jump-height', 'Height', 0.1, 1.5, went.height, 'm', (height) => (went.height = height)),
      el('div', { class: 'go-top' }, top('leaps', 'Into leaps', 'Past a fast run each step becomes a longer leap'), top('sprint', 'Sprint', 'The fastest is a sprint and no more')),
    );
  }
  function play(name: ClipName): void {
    if (going && over && CLIP_INFO[name].gesture) {
      gestured = flex.gesturing === name ? null : name;
      if (gestured) for (const f of shown()) ready(f, gestured);
      for (const f of shown()) f.gesture(gestured);
      return paintMotion();
    }
    halt();
    if (over && CLIP_INFO[name].gesture) {
      if (!CLIP_INFO[anim].speed) {
        anim = 'Walk';
        for (const f of shown()) f.play('Walk');
      }
      gestured = flex.gesturing === name ? null : name;
      if (gestured) for (const f of shown()) ready(f, gestured);
      for (const f of shown()) f.gesture(gestured);
      paintMotion();
      persist();
      return;
    }
    for (const f of shown()) f.gesture(null);
    gestured = null;
    anim = name;
    group = CLIP_INFO[name].group;
    for (const f of shown()) {
      ready(f, name);
      if (name === 'TPose') f.stop();
      else f.play(name);
    }
    paintMotion();
    persist();
  }
  // one-shots go back to standing; one that ends in a held pose (Die) stays there a while first, and a take from a pocket goes on into the hold it ends in
  let back = 0;
  flex.mixer.addEventListener('finished', () => {
    if (going) return;
    const done = anim;
    const info = CLIP_INFO[done];
    window.clearTimeout(back);
    const next = info.into === 'HoldItem' ? 'HoldItem' : 'Idle';
    if (!info.loop) back = window.setTimeout(() => anim === done && play(next), next !== 'Idle' ? 0 : info.holds ? 1800 : 350);
  });
  // the playing clip's moments, as a game would hear them
  const moment = $('moment');
  let said = 0;
  flex.onMark = (mark) => {
    moment.textContent = `${mark.kind} · ${mark.bone.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()}`;
    moment.classList.add('on');
    window.clearTimeout(said);
    said = window.setTimeout(() => moment.classList.remove('on'), 150);
  };
  let group: ClipGroup = CLIP_INFO[anim].group;
  function paintMotion(): void {
    const tabs = CLIP_GROUPS.map((g) =>
      el(
        'button',
        {
          class: 'tab',
          type: 'button',
          role: 'tab',
          ariaSelected: String(g === group),
          onclick: () => {
            group = g;
            paintMotion();
          },
        },
        g,
      ),
    );
    const clips = Flexoid.animations
      .filter((n) => CLIP_INFO[n].group === group)
      .map((n) => el('button', { class: over && !CLIP_INFO[n].gesture && !CLIP_INFO[n].speed ? 'chip dim' : 'chip', type: 'button', ariaPressed: String((n === anim && !going) || n === gestured), onclick: () => play(n) }, CLIP_INFO[n].label));
    motion.replaceChildren(
      el('div', { class: 'motion-tabs', role: 'tablist', ariaLabel: 'Animation group' }, ...tabs),
      el('div', { class: 'motion-clips' }, ...clips),
      ...(group === 'Move' || going ? [goBar()] : []),
      el(
        'div',
        { class: 'motion-view' },
        el(
          'button',
          {
            class: 'chip',
            type: 'button',
            ariaPressed: String(spin),
            title: 'Turn the turntable',
            onclick: () => {
              spin = !spin;
              paintMotion();
              persist();
            },
          },
          'Spin',
        ),
        el(
          'button',
          {
            class: 'chip',
            type: 'button',
            ariaPressed: String(inked),
            title: 'Comic-book ink lines',
            onclick: () => {
              inked = !inked;
              relight();
              paintMotion();
              persist();
            },
          },
          'Ink',
        ),
        el(
          'button',
          {
            class: 'chip',
            type: 'button',
            ariaPressed: String(holo),
            title: 'Shown as a hologram: a picture made of light, with the room to be seen through it',
            onclick: () => {
              holo = !holo;
              if (!holo) picture.remove();
              paintMotion();
              persist();
            },
          },
          'Hologram',
        ),
        el(
          'button',
          {
            class: 'chip',
            type: 'button',
            ariaPressed: String(bust),
            title: 'Head and shoulders, as a game shows whoever is speaking',
            onclick: () => {
              bust = !bust;
              // face on, whichever way the table had turned
              if (bust) turntable.rotation.y = 0;
              frame(true);
              paintMotion();
              persist();
            },
          },
          'Bust',
        ),
        el(
          'button',
          {
            class: 'chip',
            type: 'button',
            ariaPressed: String(wooded),
            title: 'Stand in a wood at dusk. A lantern in the hand lights it: try the clip Hold up a lantern',
            onclick: () => {
              wooded = !wooded;
              relight();
              paintMotion();
              persist();
            },
          },
          'Forest',
        ),
        el(
          'button',
          {
            class: 'chip',
            type: 'button',
            ariaPressed: String(over),
            title: 'Lay a gesture over the gait: pick a walk or a run, then a wave, a phone call, a nod',
            onclick: () => {
              over = !over;
              if (!over) {
                for (const f of shown()) f.gesture(null);
                gestured = null;
              }
              paintMotion();
            },
          },
          'Layer',
        ),
        el(
          'button',
          {
            class: 'chip',
            type: 'button',
            ariaPressed: String(alive),
            title: 'The face wears what each clip asks for, blinks, and the eyes move about',
            onclick: () => {
              alive = !alive;
              shown().forEach(setFace);
              paintMotion();
              persist();
            },
          },
          'Face',
        ),
        el(
          'button',
          {
            class: 'chip',
            type: 'button',
            ariaPressed: String(talk),
            title: 'The mouth works at words',
            onclick: () => {
              talk = !talk;
              shown().forEach(setFace);
              paintMotion();
            },
          },
          'Talk',
        ),
        el(
          'button',
          {
            class: 'chip',
            type: 'button',
            ariaPressed: String(watch),
            title: 'The eyes stay on you, as far as they turn',
            onclick: () => {
              watch = !watch;
              shown().forEach(setFace);
              paintMotion();
            },
          },
          'Eyes',
        ),
        el(
          'label',
          { class: 'select face-pick', title: 'Hold one expression, whatever plays' },
          el(
            'select',
            {
              ariaLabel: 'Expression',
              onchange: (e: Event) => {
                held = ((e.target as HTMLSelectElement).value || null) as FaceName | null;
                shown().forEach(setFace);
              },
            },
            el('option', { value: '', selected: held === null }, 'Clip’s face'),
            ...faceOptions(held),
          ),
        ),
        el(
          'button',
          {
            class: 'chip',
            type: 'button',
            ariaPressed: String(body),
            title: 'The body goes with the expression held: a bowed head with shame, a start with a fright',
            onclick: () => {
              body = !body;
              shown().forEach(setFace);
              paintMotion();
              persist();
            },
          },
          'Body',
        ),
      ),
    );
    // on a narrow screen the row of groups scrolls: keep the open one in sight
    const open = motion.querySelector<HTMLElement>('[aria-selected="true"]');
    const row = open?.parentElement;
    if (open && row && row.scrollWidth > row.clientWidth) row.scrollLeft += open.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - open.offsetWidth) / 2;
  }
  play(anim);

  // ---- readout -----------------------------------------------------------------
  const readout = $('readout');
  function paintReadout(): void {
    const s = (twin ?? flex).stats();
    const heads = flex.rig.params.height / (flex.rig.dims.hh * flex.rig.K);
    const rows: [string, string][] = [
      ['Height', flex.rig.params.height.toFixed(2) + ' m'],
      ['Proportion', heads.toFixed(1) + ' heads'],
      ['Triangles', s.meshes ? `${Math.round(s.triangles).toLocaleString('en')} in ${s.meshes} ${s.meshes === 1 ? 'mesh' : 'meshes'}` : 'building…'],
      ['Rig', `${flex.skeleton.bones.length} bones`],
    ];
    readout.replaceChildren(...rows.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)]));
  }

  // ---- build -------------------------------------------------------------------
  const LEVELS: [number | null, string, string][] = [
    [null, 'Full', 'A mesh for every colour of every part: the most detail, every colour live'],
    [0, 'Game 0', 'Level 0: the full build baked into one mesh and one texture'],
    [1, 'Game 1', 'Level 1: 8,000 triangles, a 1024 px texture'],
    [2, 'Game 2', 'Level 2: 5,000 triangles, a 512 px texture'],
    [3, 'Game 3', 'Level 3: 2,500 triangles, a 256 px texture'],
  ];
  let builder: BuildWorker | null = null;
  function makeBuilder(): BuildWorker {
    try {
      const w = new Worker(new URL('../src/worker.ts', import.meta.url), { type: 'module' });
      // where the page may not start a worker, build on this thread instead
      w.addEventListener('error', () => {
        builder = localWorker();
        setBuild(level);
      }, { once: true });
      return w;
    } catch {
      return localWorker();
    }
  }
  const paintBuild = () =>
    $('build').replaceChildren(
      el('span', {}, 'Build'),
      ...LEVELS.map(([lod, label, title]) => el('button', { class: 'chip', type: 'button', ariaPressed: String(lod === level), title, onclick: () => setBuild(lod) }, label)),
    );
  function setBuild(next: number | null): void {
    level = next;
    const old = twin;
    twin = null;
    // the full build stands in until the game build is there
    turntable.add(flex.object);
    if (level !== null) {
      const t = (twin = new Flexoid(flex.toJSON(), { game: { lod: level as 0 | 1 | 2 | 3, face: true }, worker: (builder ??= makeBuilder()) }));
      setFace(t);
      twinConfig = JSON.stringify(flex.toJSON());
      turntable.add(t.object);
      t.ready.then(() => {
        if (twin !== t) return;
        turntable.remove(flex.object);
        paintReadout();
      }, (e) => toast(String(e.message ?? e)));
    }
    if (old) {
      turntable.remove(old.object);
      old.dispose();
    }
    play(anim);
    paintBuild();
    paintReadout();
  }
  /** Every change to the character goes to its game build too; it changes when the worker is done. */
  function syncTwin(): void {
    const t = twin;
    if (!t) return;
    const config = flex.toJSON(), json = JSON.stringify(config);
    if (json === twinConfig) return;
    twinConfig = json;
    t.setConfig(config);
    t.ready.then(() => twin === t && paintReadout(), (e) => toast(String(e.message ?? e)));
  }

  const changed = () => {
    relight();
    frame();
    paintReadout();
    persist();
  };

  // ---- panel -------------------------------------------------------------------
  const content = $('content');
  const TABS: { id: string; label: string; build: () => Node[] }[] = [
    { id: 'body', label: 'Body', build: bodyTab },
    { id: 'head', label: 'Head', build: headTab },
    { id: 'outfit', label: 'Outfit', build: () => [themeCard(), walkCard(), conditionCard(), colourwayCard(), ...(['top', 'bottom', 'boots', 'gloves'] as SlotId[]).map(slotCard)] },
    { id: 'extras', label: 'Extras', build: () => [themeCard(), ...(['hat', 'glasses', 'ears', 'mask', 'cape', 'neck', 'back', 'marks'] as SlotId[]).map(slotCard)] },
    { id: 'gear', label: 'Gear', build: () => [themeCard(), ...(['belt', 'hip', 'harness', 'shoulders', 'arms', 'legs', 'wear'] as SlotId[]).map(slotCard)] },
    { id: 'limbs', label: 'Limbs', build: () => [themeCard(), missingCard(), ...(['falseleg', 'falsehand'] as SlotId[]).map(slotCard), slotCard('aid'), aidHandCard()].filter((n): n is HTMLElement => !!n) },
  ];
  if (!TABS.some((t) => t.id === tab)) tab = 'outfit';
  function paintTabs(): void {
    $('tabs').replaceChildren(
      ...TABS.map((t) =>
        el(
          'button',
          {
            type: 'button',
            role: 'tab',
            id: 'tab-' + t.id,
            ariaSelected: String(t.id === tab),
            onclick: () => {
              tab = t.id;
              paintTabs();
              paintPanel(true);
              persist();
            },
          },
          t.label,
        ),
      ),
    );
  }
  function paintPanel(resetScroll = false): void {
    const top = resetScroll ? 0 : content.scrollTop;
    content.replaceChildren(...TABS.find((t) => t.id === tab)!.build());
    content.scrollTop = top;
  }

  function card(title: string, current: string, ...kids: Node[]): HTMLElement {
    return el('section', { class: 'card' }, el('header', {}, el('h2', {}, title), el('span', { class: 'current' }, current)), ...kids);
  }

  function colorInput(id: string, value: string, oninput: (v: string) => void): HTMLInputElement {
    const i = el('input', { type: 'color', id, value: /^#[0-9a-f]{6}$/i.test(value) ? value : '#888888' });
    i.setAttribute('aria-label', 'Custom colour');
    i.oninput = () => oninput(i.value);
    i.onchange = () => persist();
    return i;
  }

  function resolved(spec: string): string {
    if (!spec.startsWith('@')) return spec;
    const p = flex.getPalette();
    const k = spec.slice(1) as keyof Palette;
    return p[k] ?? p.hair;
  }

  const CONDITION_LABELS: Record<Condition, string> = { pristine: 'Pristine', worn: 'Worn', ragged: 'Ragged', torn: 'Torn' };
  /** Narrows every list of parts to one world, and the Random button with it. The worlds with a wardrobe of their own first; the rest borrow most of theirs from what anyone wears. */
  function themeCard(): HTMLElement {
    const set = (w: WorldId | null) => {
      world = w;
      paintPanel();
      persist();
    };
    const chip = (w: WorldId) => el('button', { class: 'chip', type: 'button', title: `${worldHolds(w).parts} parts, ${worldHolds(w).own} its own`, ariaPressed: String(world === w), onclick: () => set(w) }, WORLDS[w].label);
    return card(
      'Wardrobe',
      world ? WORLDS[world].label : 'Everything',
      el('div', { class: 'chips' }, el('button', { class: 'chip', type: 'button', ariaPressed: String(!world), onclick: () => set(null) }, 'Everything'), ...WORLD_IDS.filter((w) => worldHolds(w).standing).map(chip)),
      el('p', { class: 'hint' }, 'Shows only the pieces that belong in that world. Random dresses the character from the same wardrobe, and in a world of many peoples keeps each to the dress of one.'),
      el('div', { class: 'chips' }, ...WORLD_IDS.filter((w) => !worldHolds(w).standing).map(chip)),
      el('p', { class: 'hint' }, 'These have only a few pieces of their own so far, and wear the rest from what anyone wore in their day.'),
    );
  }
  /** Who the Random button makes: anything at all, or one of the ordinary people of a walk of life. */
  function walkCard(): HTMLElement {
    const set = (w: Walk | null) => {
      walk = w;
      paintPanel();
      persist();
    };
    return card(
      'Random makes',
      walk ? WALK_LABELS[walk] : 'Anyone',
      el(
        'div',
        { class: 'chips' },
        el('button', { class: 'chip', type: 'button', ariaPressed: String(!walk), onclick: () => set(null) }, 'Anyone'),
        ...WALKS.map((w) => el('button', { class: 'chip', type: 'button', ariaPressed: String(walk === w), onclick: () => set(w) }, WALK_LABELS[w])),
      ),
      el('p', { class: 'hint' }, walk ? `${WALK_ABOUT[walk]} Random draws an ordinary person of that kind: age, build and clothes to match.` : 'Any body in anything the wardrobe holds. Pick a walk of life for the ordinary people of a town.'),
    );
  }
  /** How used the whole outfit is; single pieces can differ (set on their own card). */
  function conditionCard(): HTMLElement {
    const now = flex.getCondition();
    const set = (c: Condition) => {
      flex.setCondition(c);
      paintPanel();
      changed();
    };
    return card(
      'Condition',
      CONDITION_LABELS[now],
      el('div', { class: 'chips' }, ...CONDITIONS.map((c) => el('button', { class: 'chip', type: 'button', ariaPressed: String(now === c), onclick: () => set(c) }, CONDITION_LABELS[c]))),
      el('p', { class: 'hint' }, CONDITION_ABOUT[now] + ' Applies to everything worn; any piece can be set apart on its own card.'),
    );
  }
  /** A leg or a hand that is not there, and where it ends. */
  function missingCard(): HTMLElement {
    const now = flex.getMissing() ?? {};
    const set = (m: Missing) => {
      flex.setMissing({ ...now, ...m });
      paintPanel();
      changed();
    };
    const chip = (label: string, on: boolean, m: Missing) => el('button', { class: 'chip', type: 'button', ariaPressed: String(on), onclick: () => set(m) }, label);
    const side = (s?: 'L' | 'R') => (s === 'L' ? 'left' : s === 'R' ? 'right' : '');
    return card(
      'Missing',
      [now.leg && `${side(now.leg)} leg`, now.hand && `${side(now.hand)} hand`].filter(Boolean).join(', ') || 'Nothing',
      el('div', { class: 'color-row' }, el('span', {}, 'Leg'), el('div', { class: 'chips mini' }, chip('Both there', !now.leg, { leg: undefined }), chip('Left gone', now.leg === 'L', { leg: 'L' }), chip('Right gone', now.leg === 'R', { leg: 'R' }))),
      ...(now.leg ? [el('div', { class: 'color-row' }, el('span', {}, 'Ends'), el('div', { class: 'chips mini' }, chip('Below the knee', now.legAt !== 'thigh', { legAt: 'shin' }), chip('Above the knee', now.legAt === 'thigh', { legAt: 'thigh' })))] : []),
      el('div', { class: 'color-row' }, el('span', {}, 'Hand'), el('div', { class: 'chips mini' }, chip('Both there', !now.hand, { hand: undefined }), chip('Left gone', now.hand === 'L', { hand: 'L' }), chip('Right gone', now.hand === 'R', { hand: 'R' }))),
      ...(now.hand ? [el('div', { class: 'color-row' }, el('span', {}, 'Ends'), el('div', { class: 'chips mini' }, chip('At the wrist', now.handAt !== 'forearm', { handAt: 'wrist' }), chip('On the forearm', now.handAt === 'forearm', { handAt: 'forearm' })))] : []),
      el('p', { class: 'hint' }, 'The body and the clothes end at a closed stump; every clip still plays. A false leg or hand is drawn only where one is missing. Limp is the walk that suits a false leg.'),
    );
  }
  /** Which hand has the walking aid: by itself the one that suits the missing leg. */
  function aidHandCard(): HTMLElement | null {
    const sel = flex.getPart('aid');
    if (!sel) return null;
    const set = (mirror: boolean) => {
      const { mirror: _was, ...rest } = sel;
      flex.setPart('aid', mirror ? { ...rest, mirror: true } : rest);
      paintPanel();
      changed();
    };
    return card(
      'Aid in',
      sel.mirror ? 'The other hand' : 'The usual hand',
      el('div', { class: 'chips' }, el('button', { class: 'chip', type: 'button', ariaPressed: String(!sel.mirror), onclick: () => set(false) }, 'The usual hand'), el('button', { class: 'chip', type: 'button', ariaPressed: String(!!sel.mirror), onclick: () => set(true) }, 'The other hand')),
      el('p', { class: 'hint' }, 'A crutch goes on the side of a missing leg, a cane on the other, the right hand otherwise; never in a hand that is missing.'),
    );
  }
  /** The same outfit in other colours, for telling a crowd of the same character apart. */
  function colourwayCard(): HTMLElement {
    const plain = () => {
      const cfg = flex.toJSON();
      for (const slot of Object.keys(cfg.parts ?? {}) as SlotId[]) {
        const sel = cfg.parts![slot];
        if (!sel || typeof sel !== 'object') continue;
        const { colors: _, ...rest } = sel;
        cfg.parts![slot] = Object.keys(rest).length > 1 ? rest : sel.id;
      }
      apply(cfg);
    };
    return card(
      'Colourway',
      '',
      el(
        'div',
        { class: 'chips' },
        el('button', { class: 'chip', type: 'button', onclick: () => apply(recolor(flex.toJSON())) }, 'New colourway'),
        el('button', { class: 'chip', type: 'button', onclick: plain }, 'Original colours'),
      ),
      el('p', { class: 'hint' }, 'Recolours every dyed piece together, so the outfit still matches. Each colour can also be set by hand on its card.'),
    );
  }

  function slotCard(slot: SlotId): HTMLElement {
    const sel = flex.getPart(slot);
    const def = sel ? getPart(slot, sel.id) : undefined;
    const choose = (id: string | null) => {
      // (its wear goes over to the next piece, and so do the sliders that piece has too)
      const was = flex.getPart(slot);
      flex.setPart(slot, id && (was?.condition || was?.shape) ? { id, condition: was.condition, shape: was.shape } : id);
      paintPanel();
      changed();
    };
    const chips = el(
      'div',
      { class: 'chips' },
      el('button', { class: 'chip', type: 'button', ariaPressed: String(!sel), onclick: () => choose(null) }, 'None'),
      // the piece being worn stays listed even when it is from another world
      ...listParts(slot)
        .filter((p) => !world || belongs(p, { world }) || p.id === sel?.id)
        .map((p) => el('button', { class: 'chip', type: 'button', title: p.about ?? '', ariaPressed: String(sel?.id === p.id), onclick: () => choose(p.id) }, p.label)),
    );
    const kids: Node[] = [chips];
    if (sel && def) {
      const rows = Object.entries(def.channels).map(([ch, cd]) => {
        const over = sel.colors?.[ch];
        const input = colorInput(`c-${slot}-${ch}`, over ?? resolved(cd.color), (v) => flex.setPartColor(slot, ch, v));
        input.onchange = () => {
          paintPanel();
          persist();
        };
        const reset = over
          ? el(
              'button',
              {
                class: 'linkish',
                type: 'button',
                onclick: () => {
                  const colors = { ...flex.getPart(slot)!.colors };
                  delete colors[ch];
                  flex.setPart(slot, { ...flex.getPart(slot)!, colors });
                  paintPanel();
                  persist();
                },
              },
              'reset',
            )
          : el('span', {});
        return el('div', { class: 'color-row' }, el('span', {}, cd.label), el('div', { class: 'swatches' }, input, reset));
      });
      if (slot !== 'hair' && slot !== 'beard') {
        const setOwn = (c: Condition | null) => {
          flex.setCondition(c, slot);
          paintPanel();
          changed();
        };
        rows.push(
          el(
            'div',
            { class: 'color-row' },
            el('span', {}, 'Condition'),
            el(
              'div',
              { class: 'chips mini' },
              el('button', { class: 'chip', type: 'button', ariaPressed: String(!sel.condition), onclick: () => setOwn(null) }, 'As outfit'),
              ...CONDITIONS.map((c) => el('button', { class: 'chip', type: 'button', ariaPressed: String(sel.condition === c), onclick: () => setOwn(c) }, CONDITION_LABELS[c])),
            ),
          ),
        );
      }
      if (def.variants) {
        const make = (variant?: string) => {
          const { variant: _, ...rest } = flex.getPart(slot)!;
          flex.setPart(slot, variant ? { ...rest, variant } : rest);
          paintPanel();
          changed();
        };
        rows.push(
          el(
            'div',
            { class: 'color-row' },
            el('span', {}, 'Made'),
            el(
              'div',
              { class: 'chips mini' },
              el('button', { class: 'chip', type: 'button', ariaPressed: String(!sel.variant), onclick: () => make() }, 'As usual'),
              ...Object.entries(def.variants).map(([name, v]) => el('button', { class: 'chip', type: 'button', ariaPressed: String(sel.variant === name), onclick: () => make(name) }, v.label)),
            ),
          ),
        );
      }
      kids.push(el('div', { class: 'colors' }, ...rows));
      if (def.shape) kids.push(...shapeSliders(slot, def.shape));
    }
    return card(SLOT_LABELS[slot], def?.label ?? 'None', ...kids);
  }

  /** The sliders a part has of its own (a hairstyle's length, its volume, its waves). */
  function shapeSliders(slot: SlotId, shape: NonNullable<ReturnType<typeof listParts>[number]['shape']>): HTMLElement[] {
    let due: Record<string, number> | null = null;
    const now = flex.getPart(slot)?.shape ?? {};
    const reset = el('button', { class: 'linkish', type: 'button', hidden: !Object.keys(now).length, onclick: () => {
      const { shape: _, ...rest } = flex.getPart(slot)!;
      flex.setPart(slot, rest);
      paintPanel();
      changed();
    } }, 'reset sliders');
    return [
      ...Object.entries(shape).map(([key, s]) => {
        const id = `s-${slot}-${key}`, value = now[key] ?? s.base;
        const out = el('output', { htmlFor: id as any }, value.toFixed(2));
        const input = el('input', { type: 'range', id, min: String(s.min), max: String(s.max), step: '0.01', value: String(value) });
        input.oninput = () => {
          out.textContent = Number(input.value).toFixed(2);
          // rebuild at most once per frame while dragging
          if (!due) {
            due = {};
            requestAnimationFrame(() => {
              const sel = flex.getPart(slot);
              if (sel) flex.setPart(slot, { ...sel, shape: { ...sel.shape, ...due } });
              due = null;
              reset.hidden = !flex.getPart(slot)?.shape;
              changed();
            });
          }
          due[key] = Number(input.value);
        };
        return el('div', { class: 'slider', title: s.about }, el('label', { htmlFor: id }, s.label), input, out);
      }),
      reset,
    ];
  }

  // (`bare`: a first swatch that takes the colour off again, for what the palette may leave out)
  function paletteRow(label: string, keyName: keyof Palette, tones: string[], bare?: string): HTMLElement {
    const current = flex.getColor(keyName).toLowerCase(), unset = flex.getPalette()[keyName] === undefined;
    const set = (v: string | null, repaint: boolean) => {
      flex.setColor(keyName, v);
      if (repaint) paintPanel();
      persist();
    };
    const input = colorInput('pal-' + keyName, current, (v) => set(v, false));
    input.onchange = () => paintPanel();
    return el(
      'div',
      { class: 'color-row' },
      el('span', {}, label),
      el(
        'div',
        { class: 'swatches' },
        ...(bare ? [null, ...tones] : tones).map((t) => {
          const b = el('button', { class: 'swatch', type: 'button', title: t ?? bare!, ariaPressed: String(t ? !unset && t.toLowerCase() === current : unset), onclick: () => set(t, true) });
          b.style.setProperty('--c', t ?? '#f3ddd3');
          if (!t) b.textContent = '×';
          b.setAttribute('aria-label', `${label} ${t ?? bare}`);
          return b;
        }),
        input,
      ),
    );
  }

  let pendingBody: Partial<BodyParams> | null = null;
  function slider(spec: (typeof BODY_PARAMS)[number]): HTMLElement {
    const id = 'p-' + spec.key;
    const value = flex.getBody()[spec.key];
    const out = el('output', { htmlFor: id as any }, value.toFixed(2));
    const [min, max] = sliderRange(spec, flex.isCaricature);
    const input = el('input', { type: 'range', id, min: String(min), max: String(max), step: '0.01', value: String(value) });
    input.oninput = () => {
      out.textContent = Number(input.value).toFixed(2);
      // rebuild at most once per frame while dragging
      if (!pendingBody) {
        pendingBody = {};
        requestAnimationFrame(() => {
          flex.setBody(pendingBody!);
          pendingBody = null;
          changed();
        });
      }
      pendingBody[spec.key] = Number(input.value);
    };
    return el('div', { class: 'slider' }, el('label', { htmlFor: id }, spec.label), input, out);
  }
  /** Sliders that go as far as a caricature's; off again, what is past a person's ends comes back to them. */
  const caricature = () =>
    el('button', { class: 'chip', type: 'button', ariaPressed: String(flex.isCaricature), title: 'Lets the sliders go further than a person’s', onclick: () => { flex.setCaricature(!flex.isCaricature); paintPanel(); changed(); } }, 'caricature');
  const sliders = (group: string) => BODY_PARAMS.filter((p) => p.group === group).map(slider);
  const resetLink = (group?: string) =>
    el(
      'button',
      {
        class: 'linkish',
        type: 'button',
        onclick: () => {
          const keys = BODY_PARAMS.filter((p) => !group || p.group === group).map((p) => p.key);
          // back to what the age, build, frame and features give
          const base = personBody(flex.getPerson());
          flex.setBody(Object.fromEntries(keys.map((k) => [k, base[k]])));
          paintPanel();
          changed();
        },
      },
      'reset',
    );

  /** Who it is in four words; each sets the sliders below to match. */
  function whoCard(): HTMLElement {
    const who = flex.getPerson();
    const now = { age: who.age ?? 'adult', build: who.build ?? (who.age && who.age !== 'adult' ? 'average' : 'heroic'), frame: who.frame ?? 'masculine', features: who.features ?? 'even' };
    const row = <K extends keyof Person>(k: K, label: string, options: readonly string[]) =>
      el(
        'div',
        { class: 'color-row' },
        el('span', {}, label),
        el(
          'div',
          { class: 'chips' },
          ...options.map((v) =>
            el(
              'button',
              {
                class: 'chip',
                type: 'button',
                ariaPressed: String(now[k] === v),
                onclick: () => {
                  flex.setPerson({ [k]: v } as Person);
                  paintPanel();
                  changed();
                },
              },
              v,
            ),
          ),
        ),
      );
    return card(
      'Who',
      `${now.age}, ${now.build}, ${now.frame}, ${now.features} features`,
      el('div', { class: 'colors' }, row('age', 'Age', AGES), row('build', 'Build', BUILDS), row('frame', 'Frame', FRAMES), row('features', 'Features', FEATURES)),
      el('p', { class: 'hint' }, `${AGE_ABOUT[now.age]} ${BUILD_ABOUT[now.build]} ${FRAME_ABOUT[now.frame]} ${FEATURES_ABOUT[now.features]} Choosing one sets the sliders (a kind of face, only those under Head); they can still be moved.`),
    );
  }

  /** How realistic or how drawn: the four named looks, and the dial between them. */
  function styleCard(): HTMLElement {
    const s = flex.getStyle(), even = s.shape === s.surface && s.surface === s.lines, name = STYLE_NAMES.find((n) => even && s.shape === STYLES[n]);
    const set = (v: number | (typeof STYLE_NAMES)[number]) => (flex.setStyle(v), paintPanel(), changed());
    const out = el('output', { htmlFor: 'p-style' as any }, s.surface.toFixed(2));
    const dial = el('input', { type: 'range', id: 'p-style', min: '0', max: '1', step: '0.05', value: String(s.surface) });
    dial.oninput = () => (out.textContent = Number(dial.value).toFixed(2));
    dial.onchange = () => set(Number(dial.value));
    return card(
      'Style',
      name ?? 'in between',
      el('div', { class: 'chips' }, ...STYLE_NAMES.map((n) => el('button', { class: 'chip', type: 'button', ariaPressed: String(n === name), onclick: () => set(n) }, n))),
      el('div', { class: 'slider' }, el('label', { htmlFor: 'p-style' }, 'Real to drawn'), dial, out),
      el('p', { class: 'hint' }, name ? STYLE_ABOUT[name] : 'Give everyone in a scene the same one.'),
    );
  }

  function bodyTab(): Node[] {
    return [
      styleCard(),
      whoCard(),
      card('Skin', '', el('div', { class: 'colors' }, paletteRow('Tone', 'skin', SKIN_TONES))),
      // (how long they are is a slider under Proportions)
      card('Nails', '', el('div', { class: 'colors' }, paletteRow('Polish', 'nails', ['#b3122b', '#e0457b', '#f2a4b8', '#7a1f3d', '#3a1d5c', '#2f6f8f', '#1c1c20', '#f1e9dc'], 'Unpainted'))),
      el('section', { class: 'card' }, el('header', {}, el('h2', {}, 'Build'), resetLink('Build')), ...sliders('Build'), el('div', { class: 'color-row' }, el('span', {}, 'Range'), el('div', { class: 'chips' }, caricature()))),
      el('section', { class: 'card' }, el('header', {}, el('h2', {}, 'Proportions'), resetLink('Proportions')), ...sliders('Proportions')),
    ];
  }

  function headTab(): Node[] {
    const face = flex.getFace();
    const option = <K extends keyof FaceOptions>(k: K, label: string) =>
      el(
        'div',
        { class: 'color-row' },
        el('span', {}, label),
        el(
          'div',
          { class: 'chips' },
          ...FACE_OPTIONS[k].map((v) =>
            el(
              'button',
              {
                class: 'chip',
                type: 'button',
                ariaPressed: String(face[k] === v),
                onclick: () => {
                  flex.setFace({ [k]: v } as Partial<FaceOptions>);
                  paintPanel();
                  changed();
                },
              },
              v,
            ),
          ),
        ),
      );
    return [
      card(
        'Face',
        '',
        el(
          'div',
          { class: 'colors' },
          option('eyes', 'Eyes'),
          option('lashes', 'Lashes'),
          option('brows', 'Brows'),
          option('mouth', 'Mouth'),
          option('stubble', 'Stubble'),
          option('lines', 'Face lines'),
          paletteRow('Eye colour', 'eyes', ['#4a3222', '#5a3d25', '#6b5a3a', '#4d7a4a', '#56708c', '#4a78a8', '#7d8a94']),
          paletteRow('Lips', 'mouth', ['#8a3b3b', '#a04a4c', '#b0404a', '#7a3a34', '#5b3a35', '#c0606a']),
        ),
      ),
      el('section', { class: 'card' }, el('header', {}, el('h2', {}, 'Features'), resetLink('Face')), ...sliders('Face')),
      card('Hair colour', '', el('div', { class: 'colors' }, paletteRow('Tone', 'hair', HAIR_TONES))),
      slotCard('hair'),
      slotCard('beard'),
    ];
  }

  // ---- actions -----------------------------------------------------------------
  const toastEl = $('toast');
  let toastTimer = 0;
  function toast(msg: string): void {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), 3200);
  }

  /** A look taken from a list is worn in the style the character is in. */
  const inStyle = (c: FlexoidConfig): FlexoidConfig => ({ ...c, style: flex.toJSON().style });
  function apply(config: FlexoidConfig): void {
    flex.setConfig(config);
    relight();
    paintPanel();
    frame();
    paintReadout();
    persist();
  }

  const preset = $<HTMLSelectElement>('preset');
  preset.append(
    el('option', { value: '' }, 'Presets…'),
    ...PRESET_GROUPS.map((g) => el('optgroup', { label: g.label }, ...g.names.map((n) => el('option', { value: n }, n)))),
  );
  preset.onchange = () => {
    if (preset.value) {
      apply(inStyle(PRESETS[preset.value]));
      // whoever of a cast is on the stage is like this preset from now on
      if (cast?.shape === 'list' && who?.now) {
        who.now.preset = preset.value;
        paintCast();
      }
    }
    preset.value = '';
  };
  $('btn-random').onclick = () => apply(inStyle(randomConfig(undefined, { world, ...(walk ? { walk } : {}) })));

  const claude = (window as any).claude;
  const downloads: Promise<any> = claude?.use ? Promise.resolve(claude.use('downloads')).catch(() => null) : Promise.resolve(null);
  const exportBtn = $<HTMLButtonElement>('btn-export');
  // which groups of animations go into the file: all of them is a big download
  const inFile = new Set<ClipGroup>(CLIP_GROUPS);
  const exportClips = () => Flexoid.animations.filter((n) => n !== 'TPose' && inFile.has(CLIP_INFO[n].group));
  function buildExportOpts(): void {
    const n = exportClips().length;
    $('export-sum').textContent = `Animations in the file: ${n === Flexoid.animations.length - 1 ? `all ${n}` : n || 'none'}`;
    $('export-groups').replaceChildren(
      ...CLIP_GROUPS.map((g) =>
        el(
          'button',
          {
            class: 'chip',
            type: 'button',
            ariaPressed: String(inFile.has(g)),
            onclick: () => {
              if (!inFile.delete(g)) inFile.add(g);
              buildExportOpts();
            },
          },
          `${g} ${Flexoid.animations.filter((c) => c !== 'TPose' && CLIP_INFO[c].group === g).length}`,
        ),
      ),
    );
  }
  buildExportOpts();
  /** A model given to whoever made it: as a zip with its config where the page is hosted, else as the file itself. */
  async function saveGlb(name: string, glb: ArrayBuffer, json: string, holds = 'every clip'): Promise<void> {
    const cap = await downloads;
    if (cap) {
      // hosted viewers save a zip: the .glb plus the config that rebuilds it
      const zip = zipSync({ [`${name}.glb`]: new Uint8Array(glb), [`${name}.json`]: strToU8(json) }, { level: 0 });
      await cap.save({ filename: `${name}.zip`, data: zip });
      toast(`Saved ${name}.zip (GLB with ${holds} + config, ${(zip.byteLength / 1048576).toFixed(1)} MB).`);
    } else if (claude?.use) {
      toast('Saving files is not available in this view. Use Config to copy the JSON instead.');
    } else {
      const a = el('a', { href: URL.createObjectURL(new Blob([glb], { type: 'model/gltf-binary' })), download: `${name}.glb` });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      toast(`Exported ${name}.glb (${(glb.byteLength / 1024).toFixed(0)} KB, rigged, ${holds}).`);
    }
  }
  exportBtn.onclick = async () => {
    exportBtn.disabled = true;
    exportBtn.textContent = 'Exporting…';
    try {
      const clips = exportClips();
      clearTimeout(refineTimer);
      syncTwin();
      if (twin) await twin.ready;
      else await flex.refineFace(1024, 40);
      const glb = await exportGLB(twin ?? flex, { animations: clips.length ? clips : 'none' });
      await saveGlb('flexoid-character', glb, JSON.stringify(flex.toJSON(), null, 2), `${clips.length} animations`);
    } catch (e: any) {
      toast(e?.code === 'declined' ? 'Download cancelled.' : 'Export failed: ' + (e?.message ?? e));
    } finally {
      exportBtn.disabled = false;
      exportBtn.textContent = 'Download GLB';
    }
  };

  // ---- animals -----------------------------------------------------------------
  /** The page given over to the animals, or back to the people. */
  async function showAnimals(on: boolean): Promise<void> {
    const button = $<HTMLButtonElement>('kind-animals');
    if (on && !zoo) {
      button.disabled = true;
      try {
        const { zoo: open } = await import('./animals');
        zoo = open({
          el, $, stage, renderer, ink, scene, camera, controls, key, rim, turntable, table, toast, persist,
          person: { object: () => (twin ?? flex).object, height: () => flex.rig.params.height },
          spin: { get: () => spin, set: (v) => void (spin = v) },
          inked: { get: () => inked, set: (v) => void (inked = v) },
          save: saveGlb,
          editJson,
        }, saved.zoo ?? {});
        (window as any).flexoidZoo = zoo;
      } catch (e: any) {
        toast('The animals could not be loaded: ' + (e?.message ?? e));
        return;
      } finally {
        button.disabled = false;
      }
    }
    // (the wood, the game build and the hologram are the people's)
    if (on && wood) scene.remove(wood.group), wood.dispose(), (wood = null), stage.classList.remove('dusk');
    if (on && holo) (holo = false), picture.remove();
    animals = on;
    $('app').dataset.kind = on ? 'animals' : 'people';
    $('kind-people').ariaPressed = String(!on);
    button.ariaPressed = String(on);
    $('view').setAttribute('aria-label', on ? 'Animal' : 'Character');
    if (on) for (const o of [table, shadowFloor]) o.visible = true;
    ruler.visible = marker.visible = !on;
    zoo?.show(on);
    if (!on) {
      for (const f of shown()) (f.object.visible = true), (f.object.position.x = 0);
      relight(), frame(true), paintMotion();
    }
    persist();
  }
  $('kind-people').onclick = () => void showAnimals(false);
  $('kind-animals').onclick = () => void showAnimals(true);

  const dialog = $<HTMLDialogElement>('json-dialog');
  const jsonText = $<HTMLTextAreaElement>('json-text');
  const jsonError = $('json-error');
  /** The JSON of whatever is on the stage, to copy or to change; `use` takes it back and throws if it will not do. */
  let useJson: (config: any) => void = apply;
  function editJson(text: string, title: string, use: (config: any) => void): void {
    $('json-title').textContent = title;
    $('json-how').textContent = use === apply ? 'new Flexoid(config)' : 'new Animal(config)';
    jsonText.value = text;
    jsonError.textContent = '';
    useJson = use;
    dialog.showModal();
  }
  $('btn-json').onclick = () => editJson(JSON.stringify(flex.toJSON(), null, 2), 'Character config', apply);
  $('json-copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(jsonText.value);
      toast('Config copied.');
    } catch {
      jsonText.select();
      jsonError.textContent = 'Copying is blocked here. The text is selected: press Ctrl/Cmd+C.';
    }
  };
  $('json-apply').onclick = () => {
    try {
      const cfg = JSON.parse(jsonText.value);
      if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) throw new Error('expected a JSON object');
      useJson(cfg);
      dialog.close();
      toast('Config applied.');
    } catch (e: any) {
      jsonError.textContent = 'That is not a valid config: ' + e.message + '. Paste the JSON from the Config button.';
    }
  };

  // ---- cast -------------------------------------------------------------------
  // A file of named people (demo/castfile.ts): each is put on the stage and tuned with everything above, and the file
  // is written back as it came but for whoever changed.
  const castEl = $('cast');
  let castSig = '';
  let closing = 0;
  const castMark = (): string => (cast ? cast.people.map((p) => (tuned(p) ? 1 : 0)).join('') + (who?.name ?? '') : '');
  function showPerson(p: CastPerson): void {
    if (!cast || p.problem) return;
    stash();
    who = p;
    if (p.now) apply(plain(p.now.config));
    else {
      apply(castConfig(cast, p, PRESETS));
      const config = plain(flex.toJSON());
      p.now = { preset: p.preset, mood: p.mood, config, shown: plain(config) };
    }
    held = faceOf(p.now.mood);
    shown().forEach(setFace);
    paintMotion();
    paintCast();
  }
  function closeCast(): void {
    clearTimeout(closing);
    closing = 0;
    cast = who = null;
    held = null;
    shown().forEach(setFace);
    paintMotion();
    paintCast();
    persist();
  }
  function paintCast(): void {
    stash();
    castSig = castMark();
    castEl.classList.toggle('open', !!cast);
    if (!cast) {
      castEl.replaceChildren('Cast: ', el('button', { class: 'linkish', type: 'button', onclick: askCast }, 'open a file of people to tune…'));
      return;
    }
    const c = cast, n = c.people.filter(tuned).length, t = who?.now;
    const stray = t?.mood && !faceOf(t.mood) ? t.mood : null;
    castEl.replaceChildren(
      el(
        'div',
        { class: 'cast-head' },
        el('strong', { title: c.file }, c.file),
        el('span', { class: 'count' }, n ? `${n} of ${c.people.length} changed` : `${c.people.length} people`),
        el('button', { class: 'chip go', type: 'button', title: 'The file again, with whoever changed', onclick: exportCast }, 'Export'),
        el(
          'button',
          {
            class: 'chip',
            type: 'button',
            title: 'Put the cast away',
            onclick: () => {
              // what was tuned goes with it: ask once, on the button itself
              if (!n || closing) return closeCast();
              closing = window.setTimeout(() => ((closing = 0), paintCast()), 4000);
              paintCast();
            },
          },
          closing ? `Drop ${n === 1 ? 'the change' : `${n} changes`}?` : 'Close',
        ),
      ),
      el(
        'div',
        { class: 'chips mini people', role: 'group', ariaLabel: 'People of the cast' },
        ...c.people.map((p) => el('button', { class: tuned(p) ? 'chip changed' : 'chip', type: 'button', ariaPressed: String(p === who), disabled: !!p.problem, title: p.problem ?? (tuned(p) ? 'Changed' : ''), onclick: () => showPerson(p) }, p.name)),
      ),
      el(
        'div',
        { class: 'cast-who' },
        ...(!who || !t
          ? ['Nobody of this cast can be shown.']
          : [
              ...(c.shape === 'list' ? [el('span', {}, t.preset ? 'Like ' : 'A config of their own', ...(t.preset ? [el('b', { title: 'Pick another from Presets' }, t.preset)] : []))] : []),
              ...(c.shape === 'list'
                ? [
                    el('span', {}, 'rests in'),
                    el(
                      'label',
                      { class: 'select', title: 'The face they wear when nothing else is asked of it' },
                      el(
                        'select',
                        {
                          ariaLabel: 'Resting face',
                          onchange: (e: Event) => {
                            t.mood = (e.target as HTMLSelectElement).value || null;
                            held = faceOf(t.mood);
                            shown().forEach(setFace);
                            paintMotion();
                            paintCast();
                            persist();
                          },
                        },
                        ...(t.mood ? [] : [el('option', { value: '', selected: true }, 'none said')]),
                        ...(stray ? [el('option', { value: stray, selected: true }, `${stray} (not a face)`)] : []),
                        ...faceOptions(t.mood),
                      ),
                    ),
                  ]
                : []),
              ...(tuned(who)
                ? [
                    el(
                      'button',
                      {
                        class: 'linkish',
                        type: 'button',
                        title: 'As the file has them',
                        onclick: () => {
                          const p = who!;
                          p.now = null;
                          showPerson(p);
                        },
                      },
                      `Revert ${who.name}`,
                    ),
                  ]
                : []),
            ]),
      ),
    );
  }

  const castOpen = $<HTMLDialogElement>('cast-open');
  const castPaste = $<HTMLTextAreaElement>('cast-paste');
  const castFile = $<HTMLInputElement>('cast-file');
  const castOpenError = $('cast-open-error');
  function askCast(): void {
    castPaste.value = '';
    castOpenError.textContent = '';
    castOpen.showModal();
  }
  function openCast(text: string, file: string): void {
    try {
      if (!text.trim()) throw new Error('there is nothing in it');
      const next = readCast(text, file, PRESETS);
      cast = next;
      who = null;
      const first = next.people.find((p) => !p.problem), bad = next.people.filter((p) => p.problem);
      if (first) showPerson(first);
      else paintCast();
      castOpen.close();
      toast(`${file}: ${next.people.length} people.${bad.length ? ` Not shown: ${bad.map((p) => `${p.name} (${p.problem})`).join(', ')}.` : ''}`);
    } catch (e: any) {
      castOpenError.textContent = `That does not read as a cast: ${e.message}.`;
    }
  }
  castFile.onchange = async () => {
    const f = castFile.files?.[0];
    castFile.value = '';
    if (f) openCast(await f.text(), f.name);
  };
  $('cast-open-go').onclick = () => openCast(castPaste.value, 'cast.json');

  const castExport = $<HTMLDialogElement>('cast-export');
  const castText = $<HTMLTextAreaElement>('cast-export-text');
  const castExportError = $('cast-export-error');
  let say: ReturnType<typeof sayer> | null = null;
  function exportCast(): void {
    if (!cast) return;
    stash();
    try {
      // a second character says each config back, so that what is written is tried before it is given
      const out = writeCast(cast, PRESETS, (say ??= sayer()));
      castText.value = out.text;
      $('cast-export-sum').textContent = out.changed.length
        ? `${cast.file} with ${out.changed.join(', ')} as tuned here. ${out.changed.length < cast.people.length ? 'Everyone else is as they came.' : ''} Put it back where it came from.`
        : `Nobody was changed: this is ${cast.file} as it came.`;
      castExportError.textContent = out.flaws.length ? `Written as near as could be, and not exactly: ${out.flaws.join(', ')}. Look at them after the file is back.` : '';
      castExport.showModal();
    } catch (e: any) {
      toast('Export failed: ' + (e?.message ?? e));
    }
  }
  $('cast-export-copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(castText.value);
      toast('Cast copied.');
    } catch {
      castText.select();
      castExportError.textContent = 'Copying is blocked here. The text is selected: press Ctrl/Cmd+C.';
    }
  };
  $('cast-export-save').onclick = async () => {
    const name = cast?.file ?? 'cast.json';
    try {
      const cap = await downloads;
      if (cap) await cap.save({ filename: name, data: strToU8(castText.value) });
      else if (claude?.use) return void (castExportError.textContent = 'Saving files is not available in this view. Use Copy.');
      else {
        const a = el('a', { href: URL.createObjectURL(new Blob([castText.value], { type: 'application/json' })), download: name });
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      }
      toast(`Saved ${name}.`);
    } catch (e: any) {
      toast(e?.code === 'declined' ? 'Download cancelled.' : 'Saving failed: ' + (e?.message ?? e));
    }
  };

  paintCast();
  paintTabs();
  paintPanel(true);
  if (level === null) paintBuild();
  else setBuild(level);
  paintReadout();

  // ---- loop --------------------------------------------------------------------
  const clock = new THREE.Clock(), LAMPS = /^(hurricane|oillamp|lantern|torch|candle)_glow$/, lampBox = new THREE.Box3(), lampAt = new THREE.Vector3();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1);
    if (spin) turntable.rotation.y += dt * 0.35;
    if (watch) for (const f of shown()) f.expression.lookAt(camera.position);
    step(dt);
    flex.update(dt);
    for (const f of shown()) propsNow(f);
    // a gesture that ended by itself lets its chip go
    if (gestured && !flex.gesturing) {
      gestured = null;
      paintMotion();
    }
    syncTwin();
    twin?.update(dt);
    if (animals) zoo?.update(dt);
    controls.update();
    if (wood) {
      let lamp: THREE.Object3D | null = null;
      turntable.traverseVisible((o) => void (LAMPS.test(o.name) && (lamp = o)));
      wood.light(lamp && lampBox.setFromObject(lamp).getCenter(lampAt));
      wood.update(clock.elapsedTime);
    }
    // (what has been drawn anew since is taken in as well; what is held is passed over)
    if (holo) for (const f of shown()) picture.add(f.object);
    ink.render(scene, camera);
  });

  if (saved.animals) void showAnimals(true);

  // dev / test hook
  (window as any).flexoid = flex;
  (window as any).flexoidGame = () => twin;
  (window as any).flexoidCast = () => cast;
}

if (hot?.ready) hot.ready(start);
else start(hot?.data ?? {});
