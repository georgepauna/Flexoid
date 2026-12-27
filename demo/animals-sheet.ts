// Dev-only contact sheet of animals: many of them, or many moments and sides of one, in one picture. `scripts/animals.cjs` drives it.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import '../src/animals/wear';
import { Animal } from '../src/animals/Animal';
import { exportAnimal } from '../src/animals/export';
import { animalLevels } from '../src/animals/game';
import { getSpecies } from '../src/animals/types';
import type { AnimalConfig } from '../src/animals/types';
import { InkRenderer } from '../src/ink';
import { styleScene } from '../src/style';

interface Cell {
  animal: AnimalConfig;
  clip?: string;
  /** Seconds as it plays, or `u`, 0 to 1 along the clip. */
  time?: number;
  u?: number;
  /** Degrees round it: 0 its face, 90 its left side, 180 its back. */
  yaw?: number;
  pitch?: number;
  /** How near: 1 has all of it in the cell, 2 is twice as near. */
  zoom?: number;
  /** What the picture is of: `head`, a bone or an anchor (`at_hat`) by name; all of it if nothing is said. */
  at?: string;
  label?: string;
  /** Without its paint, in grey: the form alone. */
  clay?: boolean;
  wire?: boolean;
  bones?: boolean;
  /** `hurt` or `badly`: without what has broken off it by then (`SpeciesDef.breaks`). Its clip is the one that is asked for. */
  state?: 'hurt' | 'badly';
  /** Through a file and back. */
  glb?: boolean;
}
interface Spec { cols: number; w: number; h: number; bg?: string; ink?: boolean; cells: Cell[] }
const spec: Spec = (window as any).__SPEC ?? JSON.parse(decodeURIComponent(location.hash.slice(1)));
// (each species by itself, so that one that is being written does not break the others' sheets)
// @ts-expect-error (vite's own)
const files: Record<string, () => Promise<unknown>> = import.meta.glob('../src/animals/species/*.ts');
// @ts-expect-error (the same)
const worn: Record<string, () => Promise<unknown>> = import.meta.glob('../src/animals/wardrobe/*.ts');
for (const [n, f] of Object.entries(worn)) await f().catch((e) => console.info(`left out ${n}: ${e}`));
const load = async (id: string) => { try { getSpecies(id); } catch { const f = files[`../src/animals/species/${id}.ts`], root = (window as any).__ROOT; if (!f && !root) throw new Error(`no src/animals/species/${id}.ts`); await (f ? f() : import(/* @vite-ignore */ `/@fs/${root}/src/animals/species/${id}.ts`)); } };

const rows = Math.ceil(spec.cells.length / spec.cols), renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(spec.cols * spec.w, rows * spec.h);
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);
const env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture, ink = new InkRenderer(renderer);
ink.setSize(spec.w, spec.h);
renderer.setScissorTest(true);
const made = new Map<string, Animal>(), log: Record<string, number> = {};
const label = (i: number, text: string): void => {
  const l = document.createElement('div');
  l.className = 'l';
  l.textContent = text;
  l.style.cssText = `left:${(i % spec.cols) * spec.w + 6}px;top:${Math.floor(i / spec.cols) * spec.h + 6}px`;
  document.body.appendChild(l);
};
/** (`lod` in the config: its game build at that level in place of it) */
const levelled = (config: AnimalConfig & { lod?: number }): Animal => {
  if (config.lod === undefined) return new Animal(config);
  const { lod, ...own } = config, { levels: [l], animal: a } = animalLevels(own, [lod]), o = l.opaque, g = new THREE.BufferGeometry(), map = new THREE.DataTexture(l.atlas, l.side, l.side);
  Object.assign(map, { colorSpace: THREE.SRGBColorSpace, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, needsUpdate: true });
  g.setAttribute('position', new THREE.BufferAttribute(o.position, 3)), g.setAttribute('normal', new THREE.BufferAttribute(o.normal, 3)), g.setAttribute('uv', new THREE.BufferAttribute(o.uv!, 2));
  g.setAttribute('color', new THREE.BufferAttribute(o.color, 3, true)), g.setAttribute('skinIndex', new THREE.BufferAttribute(o.skinIndex, 4)), g.setAttribute('skinWeight', new THREE.BufferAttribute(o.skinWeight, 4, true)), g.setAttribute('inkId', new THREE.BufferAttribute(o.inkId!, 1));
  g.setIndex(new THREE.BufferAttribute(o.index, 1));
  const m = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.9 }));
  m.castShadow = m.receiveShadow = true, m.frustumCulled = false;
  a.meshes.forEach((x) => x.removeFromParent());
  m.bind(a.skeleton, new THREE.Matrix4());
  a.object.add(m);
  if (l.glass) {
    const c = l.glass, h = new THREE.BufferGeometry();
    h.setAttribute('position', new THREE.BufferAttribute(c.position, 3)), h.setAttribute('normal', new THREE.BufferAttribute(c.normal, 3)), h.setAttribute('color', new THREE.BufferAttribute(c.color, 4, true)), h.setAttribute('skinIndex', new THREE.BufferAttribute(c.skinIndex, 4)), h.setAttribute('skinWeight', new THREE.BufferAttribute(c.skinWeight, 4, true)), h.setIndex(new THREE.BufferAttribute(c.index, 1));
    const n = new THREE.SkinnedMesh(h, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.2 }));
    n.frustumCulled = false, n.renderOrder = 1, n.bind(a.skeleton, new THREE.Matrix4()), a.object.add(n);
  }
  console.info(`${own.species} level ${lod}: ${l.triangles} triangles`);
  return a;
};
const draw = async (i: number, cell: (typeof spec.cells)[number]): Promise<void> => {
  await load(cell.animal.species);
  // (what its kin's file brings: `lion-crown` on a tiger)
  for (const w of Object.values(cell.animal.wear ?? {})) { const kin = (typeof w === 'string' ? w : w.id).split('-')[0]; if (files[`../src/animals/species/${kin}.ts`]) await load(kin); }
  const key = JSON.stringify(cell.animal), t0 = performance.now(), a = made.get(key) ?? levelled(cell.animal as any);
  if (!made.has(key)) (made.set(key, a), (log[key] = Math.round(performance.now() - t0)));
  const scene = new THREE.Scene(), key1 = new THREE.DirectionalLight(0xffffff, 1.15), rim = new THREE.DirectionalLight(0xdfe8ff, 0.5);
  scene.background = new THREE.Color(spec.bg ?? '#aab3bd');
  scene.environment = env;
  let root: THREE.Object3D = a.object;
  const clip = cell.clip ?? 'Idle';
  if (cell.glb) {
    const g = await new GLTFLoader().parseAsync(await exportAnimal(a, { animations: [clip] }), '');
    root = g.scene;
    root.traverse((o) => ((o.castShadow = true), (o.frustumCulled = false)));
    const m = new THREE.AnimationMixer(root);
    m.clipAction(g.animations[0]).play();
    m.setTime(cell.time ?? (cell.u ?? 0) * g.animations[0].duration);
  } else {
    a.play(clip, { fade: 0 });
    a.mixer.setTime(0);
    a.update(Math.min(cell.time ?? (cell.u ?? 0) * a.info(clip).duration, a.info(clip).duration * (a.info(clip).loop ? 99 : 0.9999)));
  }
  const gone = a.species.breaks ?? {};
  for (const n of gone.hurt ?? []) root.getObjectByName(n)?.scale.setScalar(cell.state ? 0 : 1);
  for (const n of gone.badly ?? []) root.getObjectByName(n)?.scale.setScalar(cell.state === 'badly' ? 0 : 1);
  scene.add(root);
  root.updateMatrixWorld(true);
  // how big it is, as it stands in this moment
  const box = new THREE.Box3(), v = new THREE.Vector3();
  root.traverse((o) => { const m = o as THREE.SkinnedMesh; if (!m.isSkinnedMesh) return; const n = m.geometry.getAttribute('position').count; for (let k = 0; k < n; k += Math.max(1, n >> 9)) box.expandByPoint(m.localToWorld(m.getVertexPosition(k, v))); });
  const size = box.getSize(new THREE.Vector3()), big = Math.max(size.x, size.y, size.z), c = box.getCenter(new THREE.Vector3());
  let far = big * 0.6;
  if (cell.at) {
    const name = cell.at === 'head' ? a.inside.skel.roles.head : cell.at, o = root.getObjectByName(name);
    if (!o) throw new Error(`nothing called ${name}`);
    o.getWorldPosition(c);
    if (cell.at === 'head') { const e = root.getObjectByName('Left' + a.inside.skel.roles.eye); if (e) c.lerp(e.getWorldPosition(v).add(root.getObjectByName('Right' + a.inside.skel.roles.eye)!.getWorldPosition(new THREE.Vector3())).multiplyScalar(0.5), 0.8); }
    far = big * 0.3;
  }
  key1.position.set(3.5, 4.2, 2.5).multiplyScalar(big);
  key1.castShadow = true;
  key1.shadow.mapSize.set(2048, 2048);
  Object.assign(key1.shadow.camera, { left: -big * 1.4, right: big * 1.4, top: big * 1.6, bottom: -big, near: 0.1 * big, far: 12 * big });
  key1.shadow.bias = -0.0004;
  key1.shadow.normalBias = 0.012 * big;
  rim.position.set(-3 * big, 2 * big, -4 * big);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(big * 3, 48), new THREE.MeshStandardMaterial({ color: '#8f99a3', roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  ground.userData.noInk = true;
  scene.add(key1, rim);
  // (what swims has nothing under it)
  if (!a.inside.skel.afloat) scene.add(ground);
  // (and one that goes into the water is seen through it)
  if (a.info(clip).kind === 'water' && !a.inside.skel.bed) (ground.material = new THREE.MeshBasicMaterial({ color: '#2f7f96', transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide }) as any), (ground.receiveShadow = false);
  else if (!spec.bg) scene.background = new THREE.Color('#8fb4c4');
  if (cell.bones) { const h = new THREE.SkeletonHelper(root); (h.material as THREE.LineBasicMaterial).depthTest = false; scene.add(h); }
  const was: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [];
  if (cell.clay || cell.wire) root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) (was.push([m, m.material]), (m.material = new THREE.MeshStandardMaterial({ color: '#c9c3b8', roughness: 0.75, wireframe: !!cell.wire, side: THREE.DoubleSide }))); });
  const cam = new THREE.PerspectiveCamera(30, spec.w / spec.h, big * 0.02, big * 40), yaw = ((cell.yaw ?? 40) * Math.PI) / 180, pitch = ((cell.pitch ?? 10) * Math.PI) / 180, d = (far / Math.tan((15 * Math.PI) / 180) / (cell.zoom ?? 1)) * Math.max(1, (spec.h / spec.w) * 0.95);
  cam.position.set(c.x + Math.sin(yaw) * Math.cos(pitch) * d, c.y + Math.sin(pitch) * d, c.z + Math.cos(yaw) * Math.cos(pitch) * d);
  cam.lookAt(c);
  styleScene(cell.animal.style ?? 'inked', { renderer, scene, key: key1, rim, ink });
  if (spec.ink === false || cell.clay || cell.wire) ink.enabled = false;
  const x = (i % spec.cols) * spec.w, y = (rows - 1 - Math.floor(i / spec.cols)) * spec.h;
  renderer.setViewport(x, y, spec.w, spec.h);
  renderer.setScissor(x, y, spec.w, spec.h);
  ink.render(scene, cam);
  for (const [m, mat] of was) m.material = mat;
  scene.remove(root);
  label(i, cell.label ?? `${cell.animal.breed ?? cell.animal.species} ${clip}${cell.u !== undefined ? ' ' + cell.u.toFixed(2) : ''}`);
};
// (a cell without an animal is a place left empty, so that the next row begins at its left; one that cannot be drawn says why and the rest go on)
for (const [i, cell] of spec.cells.entries()) if (cell.animal) await draw(i, cell).catch((e) => { console.error(`cell ${i + 1}: ${(e as Error).message}`); label(i, `${cell.animal.species}: ${(e as Error).message}`); });
(window as any).__log = log;
/** The sheet with its words, as a PNG. */
(window as any).__picture = () => {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  [c.width, c.height] = [spec.cols * spec.w, rows * spec.h];
  g.drawImage(renderer.domElement, 0, 0);
  g.font = 'bold 13px sans-serif';
  g.lineWidth = 3;
  g.strokeStyle = '#fff';
  for (const l of document.querySelectorAll<HTMLElement>('.l')) (g.strokeText(l.textContent!, l.offsetLeft, l.offsetTop + 12), g.fillText(l.textContent!, l.offsetLeft, l.offsetTop + 12));
  return c.toDataURL('image/png');
};
(window as any).__done = true;
