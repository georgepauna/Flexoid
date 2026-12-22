import { BufferGeometry, Group, Mesh, MeshStandardMaterial, Texture } from 'three';
import { CLIP_INFO, ClipName } from '../anim/clips';
import type { Condition } from '../config';
import { girthOf } from '../hold';
import { getProp, PropId, propPieces } from '../props';
import { bakeGameData, GamePiece } from './bake';
import { GameData, GameOptions, gameMeshes } from './data';
import { packGame, unpackGame } from './pack';

/**
 * A pack of props for a game: the things clips are drawn with (`props.ts`), baked once for every figure there is. One
 * atlas and one material for the whole pack, each prop one stiff mesh in the frame a held thing has, its colours in
 * its vertices. A prop of `makeProp` is a mesh and a material a colour channel, made when it is asked for; out of a
 * pack it is one mesh that is already there, drawn with the material every other prop of the pack is drawn with.
 *
 *     // offline, or in a worker: the props of the clips a game plays, in the colours it wants
 *     const bytes = packProps(propPackData([...clipProps(['Sweep', 'TakeNotes', 'Stir']), { id: 'book', key: 'ledger', colors: { main: '#5a2f2a' } }]));
 *     // at load time: everything is made here, nothing in the frame an act starts
 *     const pack = new PropPack(unpackProps(bytes));
 *     pack.warm(renderer);
 *     // as an act starts
 *     for (const p of flexoid.propsFor('TakeNotes', { pack, prefer: ['slate'] })) flexoid.hold(p.object, p.hand, p.hold);
 *
 * A pack is baked as a game build is (`bake.ts`), with no figure in it: `options` are a build's (`lod` and with it the
 * triangles a prop is thinned to, `thing`, and the side of the atlas). A prop of glass (none yet) would be drawn solid.
 */
export interface PropAsk {
  id: PropId;
  /** What it goes by in the pack (default: its id). A prop can be there more than once: a red book and a green one, a pail for a child's hand. */
  key?: string;
  /** A colour a channel, over the prop's own: baked in. */
  colors?: Record<string, string>;
  condition?: Condition;
  /** The size of the hand, and of the body, it is made for, against those of an adult of 1.75 m (default 1, as `makeProp`). */
  hand?: number;
  body?: number;
}

/** A pack of props as plain arrays (`packProps` makes one block of bytes of it). */
export interface PropPackData {
  /** The bake: no figure in it, every prop a thing of its own (`GameData.things`, by its key). */
  game: GameData;
  /** What is in it: by key, which prop of the library's, and the hand and body it was made for. */
  props: { key: string; id: PropId; hand: number; body: number }[];
}

/**
 * The props that clips are drawn with: what `Flexoid.propsFor` would make for them, each once. With `also`, those a
 * hand has the same way as well (what `prefer` can ask for: a slate for the clipboard, a mallet for the hammer).
 */
export function clipProps(clips: ClipName[], also = false): PropId[] {
  const out = new Set<PropId>();
  for (const name of clips)
    for (const use of Object.values(CLIP_INFO[name]?.hands ?? {})) {
      if (use?.prop) out.add(use.prop);
      if (also) for (const id of use?.also ?? []) out.add(id);
    }
  return [...out];
}

/** Bakes a pack of props. The work of a build: for a build step or a worker, not for the frame a game is in. */
export function propPackData(asks: (PropId | PropAsk)[], options: GameOptions = {}): PropPackData {
  const pieces: GamePiece[] = [], props: PropPackData['props'] = [];
  for (const ask of asks) {
    const a: PropAsk = typeof ask === 'string' ? { id: ask } : ask, key = a.key ?? a.id;
    if (props.some((p) => p.key === key)) throw new Error(`Two props called "${key}" in one pack: give one of them a key`);
    for (const p of propPieces(a.id, a)) pieces.push({ key: `${a.id}_${p.channel}`, geometry: p.geometry, material: p.material, sink: p.sink, ink: false, thing: key });
    props.push({ key, id: a.id, hand: a.hand ?? 1, body: a.body ?? a.hand ?? 1 });
  }
  const game = bakeGameData(pieces, 1, options);
  for (const p of pieces) p.geometry.dispose(), p.material.dispose();
  return { game, props };
}

/** A pack of props as one block of bytes, as `packGame` lays a build out: to keep in a file or send to a client. */
export const packProps = (d: PropPackData): Uint8Array => packGame(d as unknown as GameData);
/** The pack of such a block. Its arrays are views into the block: keep the block for as long as the pack is in use. */
export function unpackProps(bytes: ArrayBuffer | Uint8Array): PropPackData {
  const d = unpackGame(bytes) as unknown as PropPackData;
  if (!d.game || !Array.isArray(d.props)) throw new Error('Not a pack of props (see packProps)');
  return d;
}

/**
 * A pack of props opened: its atlas, its one material and the mesh of every prop are made here, once. `make` then
 * gives a prop as a new group with one mesh in it, which shares the pack's geometry and material: nothing is built,
 * and nothing of it is the caller's to dispose of (`dispose` of the pack when the game is done with all of them).
 */
export class PropPack {
  readonly material: MeshStandardMaterial;
  private readonly made = new Map<string, { id: PropId; hand: number; body: number; geometry: BufferGeometry }>();

  constructor(readonly data: PropPackData) {
    const built = gameMeshes(data.game);
    this.material = built.opaque.material;
    this.material.name = 'flexoid_props';
    built.opaque.geometry.dispose();
    for (const t of built.things) {
      const p = data.props.find((q) => q.key === t.id);
      if (p) this.made.set(t.id, { id: p.id, hand: p.hand, body: p.body, geometry: t.geometry });
    }
  }

  /** What is in the pack, by key. */
  get keys(): string[] {
    return [...this.made.keys()];
  }

  /** The key of a prop of the library's in this pack: the one made for the hand nearest in size, where it is there more than once; `key` itself where the pack has that and it is this prop. */
  keyFor(id: PropId, hand = 1, key?: string): string | null {
    if (key && this.made.get(key)?.id === id) return key;
    let best: string | null = null, off = Infinity;
    for (const [k, p] of this.made) if (p.id === id && Math.abs(p.hand - hand) < off) (best = k), (off = Math.abs(p.hand - hand));
    return best;
  }

  /**
   * A prop of the pack, by its key, in the frame a held thing has: for `Flexoid.hold`, as one of `makeProp` is. `mirror`:
   * the other way round, for the other hand. Null where the pack has no such prop.
   */
  make(key: string, opts: { mirror?: boolean } = {}): Group | null {
    const p = this.made.get(key);
    if (!p) return null;
    const g = new Group(), mesh = new Mesh(p.geometry, this.material);
    g.name = mesh.name = key;
    g.userData.prop = p.id;
    g.userData.packed = true;
    if (getProp(p.id)?.pinch) g.userData.pinch = true;
    // (what the fist closes on, where the prop says it: else it is measured on the mesh when a hand takes it)
    const thick = getProp(p.id)?.thick;
    if (thick) g.userData.girth = girthOf(thick).map((v) => v * p.hand);
    // (the same mesh seen the other way round: three.js turns the faces of what is scaled so)
    if (opts.mirror) (g.userData.mirrored = true), (mesh.scale.x = -1);
    mesh.castShadow = mesh.receiveShadow = true;
    g.add(mesh);
    return g;
  }

  /** The textures of the pack, for a renderer to take before the first frame that shows a prop: `pack.warm(renderer)`. */
  warm(renderer: { initTexture(t: Texture): void }): void {
    for (const t of [this.material.map, this.material.normalMap, this.material.roughnessMap, this.material.emissiveMap]) if (t) renderer.initTexture(t);
  }

  dispose(): void {
    for (const p of this.made.values()) p.geometry.dispose();
    for (const t of [this.material.map, this.material.normalMap, this.material.roughnessMap, this.material.emissiveMap]) t?.dispose();
    this.material.dispose();
    this.made.clear();
  }
}
