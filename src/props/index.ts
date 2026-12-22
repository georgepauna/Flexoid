import { BufferGeometry, Float32BufferAttribute, Group, Matrix3, Matrix4, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { Skin } from '../core/bones';
import { MeshBuilder, rigid, Sink } from '../core/builder';
import { clamp } from '../core/math';
import { CONDITIONS } from '../config';
import { girthIn, girthOf } from '../hold';
import { makeMaterial } from '../materials';
import type { Handling } from '../handling';
import type { Theme } from '../parts/types';
import { Culture, culturesIn, Era, erasIn, Genre, genresIn } from '../parts/worlds';
import { DEFS, listProps, PropDef, propFingers, PropId, PropKind, PropOptions } from './base';
// Importing a file registers its things, and the order here is the order of the catalogue.
import './house';
import './food';
import './desk';
import './field';
import './arms';
import './craft';
import './road';
import './light';
import './ancient';
import './prehistoric';
import './quest';
import './ranged';
import './play';
import './tech';
import './study';
import './loads';

export * from './base';
export { BOTTLE, DATAPAD, GAUGE, GRAINSACK, SCANNER, TELESCOPE } from './house';
export { BOWL, JUG } from './food';
export { CHISEL } from './craft';
export { collar, haft, OAR, PADDLE, WATERINGCAN } from './field';
export { CHAINSAW, DRILL, JACKHAMMER } from './craft';
export { FLAIL } from './field';
export { BARROW, BIKE } from './loads';
export { bound, PISTOL, RIFLE } from './arms';
export { MAGNIFIER, SYRINGE } from './study';
export { BINOCULARS, FIDDLE, HANDDRUM, LUTE, SCALES, TOBACCOPIPE, WHISTLE } from './quest';
export { EXTINGUISHER } from './road';
export { BLOWPIPE } from './ranged';
export { CAMERA, MICROPHONE } from './tech';
export { arrow, BOW } from './ranged';
export { CRATE } from './loads';

export const PROP_IDS = [...DEFS.keys()];

/** The props as plain JSON, for a tool or a model that picks one without seeing it: what each is, how a hand has it, and its colours. `clipsOf(id)` says which clips were drawn with it. */
export const describeProps = (): { id: PropId; label: string; about: string; kind?: PropKind; ages?: Theme[]; eras?: Era[]; cultures?: Culture[]; genres?: Genre[]; grip: PropDef['grip']; fingers: boolean | 'pinch'; hangs?: true; channels: Record<string, { label: string; color: string; kind: string }> }[] =>
  listProps().map((p) => ({ id: p.id, label: p.label, about: p.about, ...(p.kind ? { kind: p.kind } : {}), ...(p.ages ? { ages: p.ages, eras: erasIn(p) } : {}), ...(culturesIn(p) ? { cultures: culturesIn(p) } : {}), ...(genresIn(p) ? { genres: genresIn(p) } : {}), grip: p.grip, fingers: propFingers(p), ...(p.hangs ? { hangs: true as const } : {}), channels: Object.fromEntries(Object.entries(p.channels).map(([k, c]) => [k, { label: c.label, color: c.color, kind: c.kind ?? 'cloth' }])) }));

/** A geometry the other way round, left for right, its faces still outward. */
function flip(g: BufferGeometry): void {
  g.scale(-1, 1, 1);
  const i = g.getIndex();
  if (i) for (let k = 0; k < i.count; k += 3) (([a, b]) => (i.setX(k + 1, b), i.setX(k + 2, a)))([i.getX(k + 1), i.getX(k + 2)]);
}

/**
 * Draw a prop where a part keeps it (the wrench in its loop, the keys on their hook): its pieces put through `at`,
 * the matrix `c.keep` hands the drawer, stiff on `sk`, each channel into the sink `to` gives for it. What is taken
 * out of the part is then the same thing a hand gets from `makeProp`.
 */
export function drawProp(id: PropId, at: Matrix4, sk: Skin, to: (channel: string) => Sink, o: { hand?: number; worn?: number } = {}): void {
  const def = DEFS.get(id);
  if (!def) throw new Error(`no such prop: ${id}`);
  const own = new Map<string, Sink>();
  def.build({ m: (ch) => own.get(ch) ?? (own.set(ch, new Sink()), own.get(ch)!), sk, hand: clamp(o.hand ?? 1, 0.8, 1.2), body: clamp(o.hand ?? 1, 0.7, 1.25), worn: o.worn ?? 1, tall: 0.4, across: 0.26 });
  const turn = new Matrix3().getNormalMatrix(at), v = new Vector3();
  for (const [ch, s] of own) {
    const t = to(ch), first = t.count;
    for (let i = 0; i < s.pos.length; i += 3) {
      v.set(s.pos[i], s.pos[i + 1], s.pos[i + 2]).applyMatrix4(at);
      t.pos.push(v.x, v.y, v.z);
      v.set(s.nor[i], s.nor[i + 1], s.nor[i + 2]).applyMatrix3(turn).normalize();
      t.nor.push(v.x, v.y, v.z);
    }
    t.uv.push(...s.uv);
    t.si.push(...s.si);
    t.sw.push(...s.sw);
    for (const i of s.idx) t.idx.push(i + first);
    for (let i = 0; i < s.grids.length; i += 3) t.grids.push(s.grids[i] + first, s.grids[i + 1], s.grids[i + 2]);
  }
}

/**
 * A prop as the builder leaves it: one piece a colour channel, each with its material, unmirrored, with the skin of a
 * thing stiff on the right hand still on it. What `makeProp` makes its meshes of, and what a pack of props is baked
 * from (`game/props.ts`). The geometries and materials are the caller's to dispose of.
 */
export function propPieces(id: PropId, o: PropOptions = {}): { channel: string; geometry: BufferGeometry; material: MeshStandardMaterial; sink: Sink }[] {
  const def = DEFS.get(id);
  if (!def) throw new Error(`no such prop: ${id}`);
  const b = new MeshBuilder();
  const worn = Math.max(0, CONDITIONS.indexOf(o.condition ?? 'worn'));
  def.build({ m: (ch) => b.sink(ch), sk: rigid('RightHand'), hand: clamp(o.hand ?? 1, 0.8, 1.2), body: clamp(o.body ?? o.hand ?? 1, 0.7, 1.25), worn, tall: clamp(o.tall ?? 0.4, 0.1, 1.1), across: clamp(o.across ?? 0.26, 0.16, 0.5) });
  const mats = new Map<string, MeshStandardMaterial>();
  const mat = (ch: string) => {
    let mm = mats.get(ch);
    const cd = def.channels[ch];
    if (!mm) mats.set(ch, (mm = makeMaterial(`${id}_${ch}`, cd.kind ?? 'cloth', o.colors?.[ch] ?? cd.color, { opacity: cd.opacity ?? 1, wear: worn, surface: o.surface })));
    return mm;
  };
  return [...b.build(1, (ch) => mat(ch).userData.uvRepeat ?? 1, (ch) => mat(ch).userData.paint ?? 0)].map(({ channel, geometry, sink }) => ({ channel, geometry, material: mat(channel), sink }));
}

/**
 * The named points of a prop of the library's (`PropDef.spots`) in its own frame, for the body it is made for and the
 * other way round with `mirror`: `foot` is what it stands on and `up` the way that is up then (a direction). Null for
 * a prop that says none.
 */
export function propSpots(id: PropId, o: PropOptions = {}): Record<string, [number, number, number]> | null {
  const s = o.mirror ? -1 : 1, spots = DEFS.get(id)?.spots?.({ hand: clamp(o.hand ?? 1, 0.8, 1.2), body: clamp(o.body ?? o.hand ?? 1, 0.7, 1.25) });
  return spots ? Object.fromEntries(Object.entries(spots).map(([k, v]) => [k, [s * v[0], v[1], v[2]]])) : null;
}

/**
 * How a prop of the library's is handled as a thing of the world, where it is one (`handling.ts`): a sack that stands
 * on a floor before it is on a shoulder. `handled(sack, propHandling('sack', { body })!)` and it is put down on its
 * foot the right way up, hangs by its weight, and has its points by name (`spot(sack, 'crest')`: for a second hand,
 * or the eyes). It says no grasps: a hand that takes it has it in the fist by its origin, as `hold` does and as the
 * clips are drawn. Null for a prop that says no points.
 */
export function propHandling(id: PropId, o: PropOptions = {}): Handling | null {
  const p = propSpots(id, o);
  if (!p) return null;
  const { up, foot, ...spots } = p;
  return { base: foot, up, ...(spots.middle ? { weight: spots.middle } : {}), spots: { foot, grip: [0, 0, 0], ...spots } };
}

/**
 * Make a prop: a group named for it, a mesh a colour channel (`<id>_<channel>`, `userData.channel`), ready for
 * `Flexoid.hold`. A small one says so itself (`userData.pinch`). The meshes and materials are the caller's to dispose of.
 */
export function makeProp(id: PropId, o: PropOptions = {}): Group {
  const def = DEFS.get(id);
  if (!def) throw new Error(`no such prop: ${id}`);
  const g = new Group();
  g.name = id;
  g.userData.prop = id;
  if (def.pinch) g.userData.pinch = true;
  if (o.mirror) g.userData.mirrored = true;
  for (const { channel, geometry, material } of propPieces(id, o)) {
    geometry.deleteAttribute('skinIndex');
    geometry.deleteAttribute('skinWeight');
    if (o.mirror) flip(geometry);
    geometry.computeBoundingSphere();
    if (def.draws) drawn(geometry, channel, def.draws, !!o.mirror);
    const mesh = new Mesh(geometry, material);
    if (def.draws?.with?.includes(channel)) mesh.visible = false;
    mesh.name = `${id}_${channel}`;
    mesh.userData.channel = channel;
    mesh.castShadow = mesh.receiveShadow = true;
    g.add(mesh);
  }
  // what the fist closes on: as the thing says, else as it is found to be where the hand takes it
  if (def.grip === 'handle') g.userData.girth = def.thick ? girthOf(def.thick).map((v) => v * (o.hand ?? 1)) : girthIn(g, o.hand ?? 1);
  if (def.draws) g.userData.strung = { on: false, reach: def.draws.reach, nock: [(o.mirror ? -1 : 1) * def.draws.nock[0], def.draws.nock[1], def.draws.nock[2]], with: def.draws.with ?? [] };
  return g;
}

/** The second shape of a piece of a thing that is drawn (`PropDef.draws`): where each of its points is at full draw, as a morph target. */
function drawn(g: BufferGeometry, channel: string, d: NonNullable<PropDef['draws']>, mirror: boolean): void {
  const pos = g.getAttribute('position'), to = new Float32Array(pos.count * 3), p = new Vector3(), out = new Vector3(), s = mirror ? -1 : 1;
  for (let i = 0; i < pos.count; i++) {
    d.shift(channel, p.set(s * pos.getX(i), pos.getY(i), pos.getZ(i)), out.set(0, 0, 0));
    to.set([s * out.x, out.y, out.z], i * 3);
  }
  g.morphAttributes.position = [new Float32BufferAttribute(to, 3)];
  g.morphTargetsRelative = true;
}
