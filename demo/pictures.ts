// Dev-only: draws the little pictures the preview's lists are made of, a sheet of them at a time. `scripts/pictures.cjs` drives it.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ClipCarried, CLIP_INFO, ClipName, FACE_NAMES, FaceName, Flexoid, FlexoidConfig, getPart, InkRenderer, ITEM, listParts, listProps, makeProp, PRESETS, PropId, SLOTS, SlotId, styleScene } from '../src';
import { Animal, getWear, listSpecies, WEAR_SLOTS, wearFor } from '../src/animals';
import { PRESET_LIST } from './preview/lists';
import { furniture } from './props';

/** One sheet: up to `PER` pictures of a set, in rows of `COLS`. */
export interface Job { set: string; sheet: number; ids: string[]; w: number; h: number }
const PER = 144, COLS = 12, UP = 2;

const canvas = document.createElement('canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setClearColor(0, 0);
renderer.toneMapping = THREE.NeutralToneMapping;
const ink = new InkRenderer(renderer), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 0.01, 200);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const key = new THREE.DirectionalLight(0xfff4e8, 1.15), rim = new THREE.DirectionalLight(0xdfe8ff, 0.7);
key.position.set(3.5, 4.2, 2.5);
rim.position.set(-3, 2.5, -3);
scene.add(key, rim);
styleScene('inked', { renderer, scene, key, rim, ink });
ink.enabled = true;

/** The room what is drawn takes up as it is posed now. */
function room(root: THREE.Object3D, only: (m: THREE.Mesh) => boolean = () => true, keep: (v: THREE.Vector3) => boolean = () => true): THREE.Box3 {
  const box = new THREE.Box3(), v = new THREE.Vector3();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.visible || !only(m)) return;
    const n = m.geometry.getAttribute('position').count, step = Math.max(1, n >> 11);
    for (let i = 0; i < n; i += step) if (keep(m.localToWorld(m.getVertexPosition(i, v)))) box.expandByPoint(v);
  });
  return box;
}
/** The camera so that a box fills the picture, seen from `yaw` and `pitch` (degrees), no nearer than what `least` metres would fill. */
function aim(box: THREE.Box3, job: Job, yaw: number, pitch: number, least = 0, pad = 1.08): void {
  const c = box.getCenter(new THREE.Vector3()), y = (yaw * Math.PI) / 180, p = (pitch * Math.PI) / 180;
  const dir = new THREE.Vector3(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p));
  const right = new THREE.Vector3(Math.cos(y), 0, -Math.sin(y)), up = new THREE.Vector3().crossVectors(dir, right);
  let w = least / 2, h = least / 2, d = 0;
  for (let i = 0; i < 8; i++) {
    const q = new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(c);
    (w = Math.max(w, Math.abs(q.dot(right)))), (h = Math.max(h, Math.abs(q.dot(up)))), (d = Math.max(d, q.dot(dir)));
  }
  const t = Math.tan((camera.fov * Math.PI) / 360), far = (Math.max(h, (w * job.h) / job.w) * pad) / t + d * 0.6;
  camera.position.copy(c).addScaledVector(dir, far);
  camera.near = far * 0.02;
  camera.far = far * 20;
  camera.lookAt(c);
}

type Drawn = { root: THREE.Object3D; aim: (job: Job) => void; done?: () => void };
const GREY = '#c9ced4', PLAIN: FlexoidConfig = { build: 'athletic', colors: { skin: '#d9b59a', hair: '#4a3222' }, parts: { top: { id: 'tee', colors: { main: GREY } }, bottom: { id: 'jeans', colors: { main: '#8d959e' } } } };
let doll: Flexoid | null = null;
/** One figure in plain grey clothes that everything is tried on. */
const plain = (config: FlexoidConfig = PLAIN): Flexoid => {
  doll ??= new Flexoid(config, { faceResolution: 512 });
  doll.setConfig(config);
  return doll;
};
const HEAD = new Set<SlotId>(['hair', 'beard', 'hat', 'glasses', 'mask', 'ears']);
/** Seen from behind, and the slots of which one side is enough. */
const BEHIND = new Set<SlotId>(['back', 'cape']), SIDE = new Set<SlotId>(['gloves', 'arms', 'falsehand']);

/** What to wear for a clip that takes a thing of the outfit's: the first part that keeps one where the clip looks for it. */
function keeper(name: ClipName): FlexoidConfig['parts'] {
  const use = CLIP_INFO[name].carry;
  if (!use || use.holds.includes(ITEM)) return {};
  for (const holds of use.holds) for (const slot of SLOTS) for (const p of listParts(slot)) if (use.points.some((at) => p.keeps?.[at] === holds)) return { [slot]: p.id };
  return {};
}

const DRAW: Record<string, (id: string) => Drawn | Promise<Drawn>> = {
  people: (id) => {
    const f = new Flexoid(PRESETS[id], { faceResolution: 512 });
    f.play('Idle', { fade: 0 });
    f.update(0.5);
    return { root: f.object, aim: (job) => aim(room(f.object), job, 24, 5, 0, 1.03), done: () => f.dispose() };
  },
  thing: (id) => {
    const o = makeProp(id as PropId);
    return { root: o, aim: (job) => aim(room(o), job, 35, 22) };
  },
  clip: (id) => {
    const name = id as ClipName, info = CLIP_INFO[name], f = plain({ ...PLAIN, parts: { ...PLAIN.parts, ...keeper(name) } }), root = new THREE.Group();
    f.gesture(null);
    if (name === 'TPose') f.stop();
    else f.play(name, { fade: 0 });
    const marks = (name === 'TPose' ? [] : ((f.getClip(name).userData.marks ?? []) as { kind: string; t: number }[])).filter((m) => m.kind !== 'step');
    // the moment it is told by: what it strikes or takes, the middle of a dodge, or a good way into it
    const t = info.travels ? info.travels * 0.4 : marks.find((m) => m.kind === 'strike' || m.kind === 'launch')?.t ?? marks[0]?.t ?? info.duration * (info.holds ? 0.9 : 0.45);
    // a thing the outfit keeps is in the hand: just out, or nearly home
    const use = name === 'TPose' ? undefined : (f.getClip(name).userData.carry as ClipCarried | undefined), taken = marks.find((m) => m.kind === 'take'), stowed = marks.find((m) => m.kind === 'stow');
    const own = [use, use?.other].filter((u) => u?.given && f.carry[u.point]?.thing) as ClipCarried[], when = !own.length ? t : taken ? taken.t + (info.duration - taken.t) * 0.55 : stowed ? stowed.t * 0.3 : t;
    f.release('L'), f.release('R');
    if (stowed) for (const u of own) f.hold(f.thing(u.point)!, u.hand);
    f.mixer.setTime(0);
    f.update(Math.min(when, info.duration * 0.999));
    root.add(f.object);
    // (where a clip leaves the choice, the first it can be played with)
    const free = (['R', 'L'] as const).flatMap((h) => (info.hands?.[h]?.prop ? [] : info.hands?.[h]?.also?.[0] ?? []));
    const props = name === 'TPose' || own.length ? [] : f.propsFor(name, { prefer: free });
    f.object.updateMatrixWorld(true);
    for (const p of props) f.propAt(p, f.clipTime);
    for (const p of props) if (!p.object.parent) root.add(p.object);
    if (info.seat) root.add(furniture(info.seat, f.contacts(name)!));
    return { root, aim: (job) => aim(room(root), job, 38, 8, 0, 1.03), done: () => (props.forEach((p) => (f.holding(p.hand) === p.object && f.release(p.hand), p.object.removeFromParent())), f.release('L'), f.release('R'), own.forEach((u) => f.thing(u.point, false))) };
  },
  face: (id) => {
    const f = plain({ ...PLAIN, parts: { ...PLAIN.parts, hair: 'short' } });
    f.stop();
    const e = f.expression;
    e.acting = e.blinking = e.wandering = false;
    e.face = id as FaceName;
    for (let i = 0; i < 40; i++) f.update(0.05);
    const at = f.getBone('Head').getWorldPosition(new THREE.Vector3()), r = 0.082;
    return { root: f.object, aim: (job) => aim(new THREE.Box3(at.clone().add(new THREE.Vector3(-r, -0.02, 0)), at.clone().add(new THREE.Vector3(r, 0.15, r))), job, 9, 2, 0, 0.92), done: () => ((e.face = null), (e.acting = true)) };
  },
  breed: (id) => {
    const [species, breed] = id.split('/'), a = new Animal({ species, breed, detail: 0.55 });
    a.play('Stand', { fade: 0 });
    a.update(0.01);
    return { root: a.object, aim: (job) => aim(room(a.object), job, 52, 10, 0, 1.03), done: () => a.dispose() };
  },
  wear: (id) => {
    const d = getWear(id), all = listSpecies(), on = (d.for && all.find((s) => d.for!.includes(s.id))) ?? ['dog', 'horse', ...all.map((s) => s.id)].map((s) => all.find((x) => x.id === s)!).find((s) => wearFor(s.id).includes(d))!;
    const a = new Animal({ species: on.id, wear: { [d.slot]: id }, detail: 0.55 });
    a.play('Stand', { fade: 0 });
    a.update(0.01);
    const all_ = room(a.object), big = all_.getSize(new THREE.Vector3()).length(), own = room(a.object, (m) => m.name.startsWith(`${d.slot}_`));
    return { root: a.object, aim: (job) => aim(own.isEmpty() ? all_ : own, job, 50, 14, big * 0.16, 1.25), done: () => a.dispose() };
  },
};
for (const slot of SLOTS)
  DRAW[`part-${slot}`] = (id) => {
    const missing = slot === 'falseleg' ? { leg: 'L' as const } : slot === 'falsehand' ? { hand: 'L' as const } : undefined;
    const parts: FlexoidConfig['parts'] = { ...PLAIN.parts, ...(slot === 'bottom' || slot === 'falseleg' ? { bottom: null } : {}), [slot]: id };
    const f = plain({ ...PLAIN, parts, ...(missing ? { missing } : {}) });
    f.play('Idle', { fade: 0 });
    f.mixer.setTime(0);
    f.update(0.4);
    const own = (m: THREE.Mesh) => m.name.startsWith(`${slot}_`), h = f.rig.params.height;
    let box = room(f.object, own, (v) => !SIDE.has(slot) || v.x > 0.02);
    if (box.isEmpty()) box = room(f.object, (m) => m.name.startsWith('body_') || true);
    if (HEAD.has(slot)) {
      // with the face it is on
      const at = f.getBone('Head').getWorldPosition(new THREE.Vector3());
      box.expandByPoint(at.clone().add(new THREE.Vector3(-0.09, slot === 'ears' ? 0.02 : -0.02, 0))).expandByPoint(at.clone().add(new THREE.Vector3(0.09, 0.2, 0.09)));
    }
    const c = box.getCenter(new THREE.Vector3());
    // a thing on one side is looked at from that side
    const kept = Object.values(f.carry).filter((k) => k.thing).map((k) => k.node.getWorldPosition(new THREE.Vector3())), hid = slot === 'hip' && kept.length === 1 && kept[0].z < -0.03 ? kept[0] : null;
    const yaw = BEHIND.has(slot) ? 156 : hid && Math.abs(c.x) <= 0.1 ? (Math.atan2(hid.x, hid.z) * 180) / Math.PI : SIDE.has(slot) || Math.abs(c.x) > 0.1 ? Math.sign(c.x) * 48 : c.z < -0.09 && slot !== 'hair' && slot !== 'hat' ? 150 : slot === 'ears' ? 48 : 26;
    return { root: f.object, aim: (job) => aim(box, job, yaw, slot === 'boots' ? 14 : 6, h * 0.12, 1.06) };
  };

const SIZE: Record<string, [number, number]> = { people: [100, 160], clip: [112, 112], face: [96, 96], breed: [128, 96], wear: [96, 96], thing: [96, 96] };
const PART: [number, number] = [104, 104];
/** Every set and what is in it, in the order of the lists. */
export function sets(): Record<string, string[]> {
  return {
    people: PRESET_LIST.map((p) => p.name),
    ...Object.fromEntries(SLOTS.map((s) => [`part-${s}`, listParts(s).map((p) => getPart(s, p.id)!.id)])),
    thing: listProps().map((p) => p.id),
    clip: [...Flexoid.animations],
    face: [...FACE_NAMES],
    breed: listSpecies().flatMap((s) => Object.keys(s.breeds).map((b) => `${s.id}/${b}`)),
    wear: [...new Set(listSpecies().flatMap((s) => WEAR_SLOTS.flatMap((slot) => wearFor(s.id).filter((w) => w.slot === slot).map((w) => w.id))))],
  };
}
const jobs = (): Job[] =>
  Object.entries(sets()).flatMap(([set, ids]) => {
    const [w, h] = SIZE[set] ?? PART;
    return Array.from({ length: Math.ceil(ids.length / PER) }, (_, sheet) => ({ set, sheet, ids: ids.slice(sheet * PER, (sheet + 1) * PER), w, h }));
  });

/** Draws a sheet, and gives it as WebP. */
async function draw(job: Job, quality: number): Promise<{ data: string; cols: number; rows: number; failed: string[] }> {
  const cols = Math.min(COLS, job.ids.length), rows = Math.ceil(job.ids.length / cols), failed: string[] = [];
  const sheet = Object.assign(document.createElement('canvas'), { width: cols * job.w, height: rows * job.h }), g = sheet.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  renderer.setPixelRatio(1);
  renderer.setSize(job.w * UP, job.h * UP, false);
  ink.setSize(job.w * UP, job.h * UP);
  camera.aspect = job.w / job.h;
  for (const [i, id] of job.ids.entries()) {
    try {
      const d = await DRAW[job.set](id);
      scene.add(d.root);
      d.aim(job);
      camera.updateProjectionMatrix();
      renderer.clear();
      ink.render(scene, camera);
      g.drawImage(canvas, (i % cols) * job.w, Math.floor(i / cols) * job.h, job.w, job.h);
      scene.remove(d.root);
      d.done?.();
    } catch (e) {
      failed.push(`${id}: ${(e as Error).message}`);
    }
    if (i % 8 === 7) await new Promise((r) => setTimeout(r));
  }
  return { data: sheet.toDataURL('image/webp', quality).split(',')[1], cols, rows, failed };
}
Object.assign(window as any, { __jobs: jobs, __draw: draw });
