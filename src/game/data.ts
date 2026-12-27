import { BufferAttribute, BufferGeometry, ClampToEdgeWrapping, Color, DataTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter, Material, MeshStandardMaterial, MeshStandardMaterialParameters, NoColorSpace, RepeatWrapping, RGBAFormat, Sphere, SRGBColorSpace, UnsignedByteType, Vector3 } from 'three';
import type { KeptData } from '../carry';
import type { FlexoidConfig } from '../config';
import { facetLit, greyed, ungreyed } from '../facet/light';
import { INK_ID } from '../ink';
import type { ClipData } from './pack';

/**
 * A game build that is made: what it is made with, what it holds, and the meshes of it. How it is made is `bake.ts`,
 * which a game that only shows builds has no use for (`play.ts`).
 */

export interface GameOptions {
  /**
   * How much of the full build is kept, as one of four ready sets of the options below
   * (each can still be given on its own). Default 1.
   *
   *   0  close up: the full build, baked. Its own mesh density, every drawn line, tiles and
   *      face at the resolution the full build shows them, shine and glow; thinned only
   *      where nothing visible is lost, with no triangle budget.
   *   1  the game's usual distance: 8,000 triangles, a 1024 px texture.
   *   2  further off: 5,000 triangles, 512 px, few bones.
   *   3  a crowd: 2,500 triangles, 256 px, few bones.
   */
  lod?: 0 | 1 | 2 | 3;
  /** Triangle budget for the whole figure: thinning stops there. Default 8000; 5000 still reads at game distance. Level 0 has none (0) and stops at its `tolerance`. */
  triangles?: number;
  /**
   * Thin by what is lost instead of by a count: rows and columns go only while the surface
   * moves less than this (metres on a 1.75 m figure) and the painted shade by about a
   * hundredth of that in a step of colour. Level 0 uses a fifth of a millimetre.
   */
  tolerance?: number;
  /** Side of the texture in pixels: 256, 512, 1024 (default) or 2048 (level 0). */
  atlas?: number;
  /**
   * 'few' hangs the ring and little fingers on the middle finger's bones and the
   * last joint of every finger on the joint before it. The figure keeps its
   * skeleton, but 18 finger bones carry no vertex any more, and `exportGLB`
   * leaves those and their animation tracks out: 72 bones instead of 90.
   * It is for a file, or for an engine that counts joints. A figure this library
   * draws has all its bones either way, so there it saves nothing, and three
   * fingers on one finger's two joints do not close to a fist: the ring and the
   * little finger bend where the middle one does, and no fingertip bends.
   * Default 'all', at every level.
   */
  bones?: 'all' | 'few';
  /** Mesh density the parts are drawn at before thinning. Default 0.5; level 0 takes the character's own. */
  detail?: number;
  /**
   * Keep the lines that parts draw on their surfaces as geometry (a check, laces,
   * stitches). They cost triangles and are finer than a pixel at game distance, so
   * only level 0 keeps them by default; `'ink'` keeps the seams and folds of the ink
   * channel as well, as level 0 does.
   */
  lines?: boolean | 'ink';
  /**
   * Every tile at the resolution of the full build and the face at its own, with what
   * each material is made of (how rough, how much metal, what glows) in two small
   * textures beside the atlas. Without it, the default below level 0, the figure is one
   * matte surface and tiles shrink to fit.
   */
  sharp?: boolean;
  /**
   * Carry the face shapes (`FACE_SHAPES`: the jaw, the lids, the mouth, the brows, where the eyes look) as morph
   * targets, so the face can move: the lines of the head that part the lips and close the lids are then the last
   * to be thinned. The head, the eyes and what rides on the lips are welded into a mesh of their own for it
   * (`face`), so that a shape costs three numbers for each vertex of the face and not of the figure, and the card
   * works the shapes out for those alone. Asking a character for its `expression` turns this on. Default false.
   */
  face?: boolean;
  /**
   * Triangle budget for each thing the outfit keeps (a sword, a pistol), so that it is not the first to lose
   * its shape: thinned by itself to this many. At home in its scabbard it is part of the one mesh, and these
   * come out of `triangles`; out as an object of its own (`Flexoid.thing`) it is one stiff mesh of this many
   * beside the figure's, on the same picture. Default 400, 250 and 120 at levels 1 to 3. 0, the default
   * of level 0: no budget, a thing is thinned by `tolerance` like everything else, or with the figure.
   */
  thing?: number;
  /**
   * The smallest of the small things worn that is still shown (metres across on a 1.75 m figure). A jewel in an ear
   * says how big it reads (`Sink.small`): one that reads smaller than this is left out whole, and one that does not
   * is kept as its plainest solid, a few triangles; thinned by what its lines cost it would be neither, a sliver on
   * one figure and nothing on the next. Default 0.004, 0.012 and 0.03 at levels 1 to 3: ear studs are there at
   * level 1, hoops and drops at level 2 as well, none at level 3. 0, the default of level 0, shows them all.
   */
  smallest?: number;
  /**
   * How strong the pen's hatching on cloth, leather and metal is, from 0 (none) to 1 (as the full build has it, the
   * default at every level). On light, plain cloth seen from some way off its marks can read as dirt. The lines round
   * the pieces, the pen lines of hair and fur and those of the face are not touched.
   */
  hatch?: number;
  /**
   * Channels of a part that are one surface with its ground: `InkRenderer` draws no line between them. By slot, as
   * `{ bottom: ['stripe'] }` for the stripes of pyjamas, which have a line down both sides otherwise and at a distance
   * more line than cloth. The ground is the channel `main`, or the part's first where it has none.
   */
  oneSurface?: Record<string, string[]>;
  /** Say which vertices are of which colour channel (`GameArrays.channels`), so that a game can colour a sash or a cap for a player without another bake (`tintGame`). Default false. */
  channels?: boolean;
  /**
   * 'arms': the two arms alone as the outfit dresses them, cut across the upper arm and closed there, for a camera at the
   * figure's own eyes (`src/game/arms.ts`, `FirstPerson`). The skeleton is the whole figure's, and so are the clips. A
   * triangle budget is then all the arms'. The level is 0 unless one is given, on one
   * texture of 1024 px (`sharp: true` adds the two that say what shines and glows). Default 'all'.
   */
  only?: 'all' | 'arms';
}

/** Side of the face's square in an atlas with bands: 0.31 of the atlas, and half of one of 256 px, where 80 px is too few for eyes and a mouth. */
export const faceSquare = (atlas: number) => Math.round(atlas * (atlas <= 256 ? 0.5 : 0.3125));

/** Every option filled in: the level's set, then what was given. `detail` is the character's own; `faceted`: of that look, which has triangles by their size and makes them bigger where that is over the budget. */
export function gameSettings(o: GameOptions, detail = 1, faceted = false): Required<GameOptions> {
  const lod = o.lod ?? (o.only === 'arms' ? 0 : 1);
  const set: Required<GameOptions> =
    lod === 0
      ? { lod, triangles: 0, tolerance: 0.0002, atlas: 2048, bones: 'all', detail, lines: 'ink', sharp: true, face: false, thing: 0, smallest: 0, hatch: 1, oneSurface: {}, channels: false, only: 'all' }
      : { lod, triangles: [8000, 5000, 2500][lod - 1], tolerance: Infinity, atlas: [1024, 512, 256][lod - 1], bones: 'all', detail: 0.5, lines: false, sharp: false, face: false, thing: [400, 250, 120][lod - 1], smallest: [0.004, 0.012, 0.03][lod - 1], hatch: 1, oneSurface: {}, channels: false, only: 'all' };
  // (a third of the picture is arms, but only a tenth of the figure is: half the side holds them as finely, and in one picture)
  if (o.only === 'arms' && lod === 0) (set.atlas = 1024), (set.sharp = false);
  // (a flat triangle hides nothing: a knight of fewer than 3,500 has no helmet left)
  if (faceted) Object.assign(set, { triangles: [0, 8000, 5000, 3500][lod], thing: 0, atlas: 4, lines: false, sharp: false, detail });
  for (const k of Object.keys(o) as (keyof GameOptions)[]) if (o[k] !== undefined) (set as Record<string, unknown>)[k] = o[k];
  return set;
}

export interface GameMesh {
  geometry: BufferGeometry;
  material: MeshStandardMaterial;
}
export interface GameBuild {
  opaque: GameMesh;
  glass: GameMesh | null;
  /** With `face`: the head, the eyes and what rides on the jaw and the lips, with the face shapes; its material is a copy of that of `opaque`, on the same textures. */
  face: GameMesh | null;
  /** The kept things that are out, by carry point: each one stiff mesh in the thing's own frame; one material for them, a copy of that of `opaque`. */
  things: ({ id: string } & GameMesh)[];
  /**
   * Triangles drawn, triangles of the build it was made from, and those left out as hidden; the
   * furthest the thinning moved the surface (metres); and the pixels one repeat of an inked tile
   * has in the atlas (the full build shows 256). `things`: the triangles of the kept things that are
   * out, which count beside the figure's.
   */
  stats: { triangles: number; from: number; hidden: number; worst: number; tile: number; things?: number };
}

/** The vertices of one mesh of a game build. Glass has no texture and no surface ids, and its colours have an alpha; a thing has no skin. */
export interface GameArrays {
  position: Float32Array;
  normal: Float32Array;
  uv: Float32Array | null;
  inkId: Uint8Array | null;
  color: Uint16Array;
  skinIndex: Uint8Array;
  skinWeight: Uint8Array;
  index: Uint16Array | Uint32Array;
  /** With `face`: the shapes laid over the pieces, by name, as offsets for every vertex (morph targets). */
  shapes: Record<string, Float32Array> | null;
  /** At levels 0 and 1: what the shapes that do anything of the kind do to the normals and to the colours of the skin, by the same names. A cheek that swells is seen by the light on it, not by its outline; further off it is not seen. */
  turns: Record<string, Float32Array> | null;
  tints: Record<string, Float32Array> | null;
  /** With `channels`: the vertices of each colour channel, by the name its mesh has in the full build (`bottom_stripe`, `body_skin`). */
  channels?: Record<string, GameChannel>;
  /** Of a faceted build, which has no surface numbers: the vertices that are skin, in runs, the first and how many. */
  bare?: number[];
}
/** The vertices of one colour channel in a mesh of a game build, and the colour they have. */
export interface GameChannel {
  /** Runs of vertices: the first and how many, two numbers a run (most channels are one run). */
  at: number[];
  /** The channel's colour, linear; and what it is darkened by for a metal, or a tile that has no place in the atlas. What a vertex's colour has beside these two is its painted shade. */
  color: [number, number, number];
  grey: number;
  /** Of a faceted build: its colours are as they are drawn, nearer each other than they were chosen (`greyed`). */
  drawn?: true;
}
/**
 * A game build as plain arrays: all of the work done, nothing of three.js in it. So it can be
 * made on another thread and handed over (`gameBuffers` lists what to transfer); `gameMeshes`
 * makes the meshes of it.
 */
export interface GameData {
  K: number;
  /**
   * Of the faceted look: every triangle is of one colour, says so at its first corner and at no other (its normal, what
   * its colour is, and in `uv` the two numbers it is painted by: `shaped` and `told` in facet/paint.ts; where the second is 0 it has no paint, and
   * the first is how much light of its own it gives, as a share of its colour), and corners are shared. A
   * renderer passes these on `flat`, taken from the first corner. The atlas is white; the one picture all are painted from is `netPicture` (facet/net.ts).
   */
  faceted?: true;
  opaque: GameArrays;
  glass: GameArrays | null;
  /** With `face`: what the face shapes move, apart from the rest of the figure. */
  face: GameArrays | null;
  /** The atlas, RGBA, `side` pixels square. `sharp`: laid out in blocks (level 0) rather than strips. */
  atlas: Uint8Array;
  side: number;
  sharp: boolean;
  /** Level 0: roughness and metalness, and what glows if anything does, `small` pixels square. */
  made: Uint8Array | null;
  glow: Uint8Array | null;
  small: number;
  /** A real surface (`Style.surface`), from an atlas of 512 px up: its relief as normals, and its roughness and metalness, each laid out as the atlas is and `side` pixels square. */
  relief?: Uint8Array;
  stuff?: Uint8Array;
  stats: GameBuild['stats'];
  /** A place in the atlas that is white all round, if it has one, and the number its skin has among the surfaces (`GameArrays.inkId`, of 128), if any is seen: for what is laid on it later (`patch.ts`). */
  white?: [number, number];
  skin?: number;
  /** The colour of its skin, linear. */
  tone?: [number, number, number];
  /** The carry points the outfit gives (`carry.ts`): they are nodes on the skeleton, not part of the mesh. */
  carry?: KeptData[];
  /** The kept things that are out as objects of their own, by carry point. */
  things?: { id: string; arrays: GameArrays }[];
  /** Where the eyes are, from the head bone: what a look at something starts from (`Expression.eyeAt`). */
  eye?: [number, number, number];
  /** How far what is worn stands before the left and the right eye, in metres (`Flexoid.beforeEye`): what a thing brought to the eye stops at. */
  beforeEye?: [number, number];
  /** The hand a walking aid is in, which is closed on its handle while it holds nothing else. */
  aid?: 'L' | 'R';
  /**
   * What it was made from, so that it can be shown without being made again (`Flexoid.fromGameData`): the
   * configuration, the options, the size the face was painted at and the kept things that are out; and the skeleton
   * it is skinned to (`Stance.skeleton`), by which a build given to another body is told.
   */
  source?: { config: FlexoidConfig; game: GameOptions; face: number; out: string[]; skeleton: string };
  /**
   * The same character at further levels (`Flexoid.gameData` with a list of options): builds of the one
   * configuration for the one skeleton, each whole by itself, that a character made from this one can change to
   * (`Flexoid.setLevel`). They go into a pack with it.
   */
  further?: GameData[];
  /** Clips kept with the build as this character plays them (`Flexoid.clipData`): had from here instead of baked. */
  clips?: ClipData[];
}

/** A build that is given with its further levels, the first first. Each has to say what it was made from. */
export function levelsOf(data: GameData): (GameData & { source: NonNullable<GameData['source']> })[] {
  const builds = [data, ...(data.further ?? [])];
  if (builds.some((d) => !d.source)) throw new Error('This game build does not say what it was made from (it is from before `source`): make it again with Flexoid.gameData');
  return builds as ReturnType<typeof levelsOf>;
}

/** A build that is given has to be for this skeleton (`Stance.skeleton`), and its further levels of the same character. */
export function fits(data: GameData, skeleton: string): void {
  const of = (d: GameData) => JSON.stringify([d.source?.config, d.source?.out]);
  for (const d of [data, ...(data.further ?? [])]) {
    if (d.source && d.source.skeleton !== skeleton) throw new Error('The game build given is of another body than this configuration makes');
    if (of(d) !== of(data)) throw new Error('The further levels of the game build given are of another character than the first');
  }
}

/** The brightest a lamp's material is set (`makeMaterial`): the glow texture holds a share of this. */
export const GLOW = 1.4;

/**
 * The colours of a mesh of a game build made with `channels`, with some of its channels in other colours, by the names
 * `GameArrays.channels` has: `tintGame(data.opaque, { cape_main: '#2f6fb0' })`. A new array, for a geometry of the
 * caller's own; the painted shade stays. A channel the mesh does not have is passed over (a figure's channels may be
 * spread over its meshes). The colour goes on as it is given: what a worn part's colour loses to dust is not taken off it.
 */
export function tintGame(a: GameArrays, colors: Record<string, string | number>): Uint16Array {
  if (!a.channels) throw new Error('This game build does not say which vertices are of which channel: make it with `channels: true`');
  const out = a.color.slice(), size = out.length / (a.position.length / 3), to = new Color();
  for (const [key, color] of Object.entries(colors)) {
    const ch = a.channels[key];
    if (!ch) continue;
    const now = to.set(color).toArray(), had = ch.color.map((c) => c * ch.grey);
    for (let r = 0; r < ch.at.length; r += 2)
      for (let v = ch.at[r] * size, end = v + ch.at[r + 1] * size; v < end; v += size) {
        // the shade is what is over the channel's colour; of a part of the colour that is all but nothing it is read off the others
        const is = [a.color[v] / 65535, a.color[v + 1] / 65535, a.color[v + 2] / 65535], own = ch.drawn ? ungreyed(is[0], is[1], is[2]) : is;
        const shade = had.map((h, c) => (h > 0.004 ? own[c] / h : -1)), said = shade.filter((s) => s >= 0);
        const mean = said.length ? said.reduce((s, x) => s + x, 0) / said.length : 1;
        const to3 = [0, 1, 2].map((c) => (shade[c] < 0 ? mean : shade[c]) * now[c] * ch.grey), as = ch.drawn ? greyed(to3[0], to3[1], to3[2]) : to3;
        for (let c = 0; c < 3; c++) out[v + c] = Math.max(0, Math.min(65535, Math.round(as[c] * 65535)));
      }
  }
  return out;
}

/** Every buffer of a game build, to hand it to another thread without copying. */
export function gameBuffers(d: GameData): ArrayBuffer[] {
  const out = new Set<ArrayBuffer>();
  const of = (a: GameArrays | null) => (a ? [a.position, a.normal, a.uv, a.inkId, a.color, a.skinIndex, a.skinWeight, a.index, ...[a.shapes, a.turns, a.tints].flatMap((s) => Object.values(s ?? {}))] : []);
  for (const a of [d.atlas, d.made, d.glow, d.relief, d.stuff, ...of(d.opaque), ...of(d.glass), ...of(d.face), ...(d.things ?? []).flatMap((t) => of(t.arrays))]) if (a?.byteLength) out.add(a.buffer as ArrayBuffer);
  for (const c of d.clips ?? []) for (const a of [c.times, c.values]) if (a.byteLength) out.add(a.buffer as ArrayBuffer);
  for (const more of d.further ?? []) for (const b of gameBuffers(more)) out.add(b);
  return [...out];
}

/** The materials that are a figure's own over again, for its face and its things: which one each is a copy of. */
export const copyOf = new WeakMap<Material, Material>();

/** The mesh of its arrays, which it uses as they are. */
export function geometryOf(a: GameArrays, K: number): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(a.position, 3));
  g.setAttribute('normal', new BufferAttribute(a.normal, 3));
  if (a.uv) g.setAttribute('uv', new BufferAttribute(a.uv, 2));
  if (a.inkId) g.setAttribute(INK_ID, new BufferAttribute(a.inkId, 1));
  g.setAttribute('color', new BufferAttribute(a.color, a.color.length / (a.position.length / 3), true));
  if (a.skinIndex.length) {
    g.setAttribute('skinIndex', new BufferAttribute(a.skinIndex, 4));
    g.setAttribute('skinWeight', new BufferAttribute(a.skinWeight, 4, true));
  }
  g.setIndex(new BufferAttribute(a.index, 1));
  if (a.shapes) {
    g.morphAttributes.position = Object.entries(a.shapes).map(([name, moved]) => {
      const shape = new BufferAttribute(moved, 3);
      shape.name = name;
      return shape;
    });
    // (a shape has all of them or none has: one that turns or tints nothing says so)
    const still = new Float32Array(a.position.length);
    for (const [what, by] of [['normal', a.turns], ['color', a.tints]] as const)
      if (by) g.morphAttributes[what] = Object.keys(a.shapes).map((name) => Object.assign(new BufferAttribute(by[name] ?? still, 3), { name }));
    g.morphTargetsRelative = true;
  }
  // a figure moves inside the sphere it is given; a thing is stiff, and has its own
  if (a.skinIndex.length) g.boundingSphere = new Sphere(new Vector3(0, 1 * K, 0), 2.5 * K);
  else g.computeBoundingSphere();
  return g;
}

/** Of a faceted build. (WebGL has what is `flat` from the last corner of a triangle and not from the first: each is gone round from its second.) */
function facetMeshes(d: GameData): GameBuild {
  const all = [d.opaque, d.face, ...(d.things ?? []).map((t) => t.arrays)], glows = all.some((a) => a?.uv?.some((x, i, uv) => i % 2 === 0 && x > 0 && !uv[i + 1]));
  const geometry = (a: GameArrays) => geometryOf({ ...a, index: a.index.map((_, i) => a.index[i % 3 < 2 ? i + 1 : i - 2]) }, d.K);
  const make = (name: string, more: MeshStandardMaterialParameters = {}) => {
    const m = new MeshStandardMaterial({ name, vertexColors: true, roughness: 1, metalness: 0, side: DoubleSide, ...more });
    if (glows && !more.transparent) m.userData.glows = true;
    return facetLit(m, true);
  };
  const material = make('flexoid_game');
  const copy = () => {
    const m = make('flexoid_game');
    copyOf.set(m, material);
    material.addEventListener('dispose', () => m.dispose());
    return m;
  };
  const stiff = d.things?.length ? copy() : null;
  return {
    opaque: { geometry: geometry(d.opaque), material },
    glass: d.glass && { geometry: geometry(d.glass), material: make('flexoid_game_glass', { transparent: true, depthWrite: false, forceSinglePass: true, roughness: 0.4 }) },
    face: d.face && { geometry: geometry(d.face), material: copy() },
    things: (d.things ?? []).map((t) => ({ id: t.id, geometry: geometry(t.arrays), material: stiff! })),
    stats: d.stats,
  };
}

/** The meshes, materials and textures of a game build. They use the arrays of `d` as they are. */
export function gameMeshes(d: GameData): GameBuild {
  if (d.faceted) return facetMeshes(d);
  const atlas = new DataTexture(d.atlas, d.side, d.side, RGBAFormat, UnsignedByteType);
  atlas.name = 'flexoid_atlas';
  atlas.wrapS = d.sharp ? ClampToEdgeWrapping : RepeatWrapping;
  atlas.wrapT = ClampToEdgeWrapping;
  atlas.magFilter = LinearFilter;
  atlas.minFilter = LinearMipmapLinearFilter;
  atlas.generateMipmaps = true;
  atlas.anisotropy = 4;
  atlas.colorSpace = SRGBColorSpace;
  atlas.needsUpdate = true;

  const geometry = (a: GameArrays) => geometryOf(a, d.K);
  const material = new MeshStandardMaterial({ name: 'flexoid_game', map: atlas, vertexColors: true, roughness: 0.9, metalness: 0, side: DoubleSide });
  // what each spot is made of, an eighth of the atlas's size: never between two blocks, so no mips
  const small = (data: Uint8Array, name: string, srgb: boolean) => {
    const t = new DataTexture(data, d.small, d.small, RGBAFormat, UnsignedByteType);
    t.name = name;
    t.magFilter = t.minFilter = LinearFilter;
    t.generateMipmaps = false;
    t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
    t.needsUpdate = true;
    return t;
  };
  if (d.made) {
    material.roughnessMap = material.metalnessMap = small(d.made, 'flexoid_made', false);
    material.roughness = material.metalness = 1;
  }
  if (d.relief && d.stuff) {
    const as = (data: Uint8Array, name: string) => {
      // (a clone would share the atlas's own picture)
      const t = new DataTexture(data, d.side, d.side, RGBAFormat, UnsignedByteType);
      t.name = name;
      (t.wrapS = atlas.wrapS), (t.wrapT = atlas.wrapT), (t.magFilter = atlas.magFilter), (t.minFilter = atlas.minFilter);
      (t.generateMipmaps = true), (t.anisotropy = 4), (t.colorSpace = NoColorSpace);
      t.needsUpdate = true;
      return t;
    };
    material.normalMap = as(d.relief, 'flexoid_relief');
    material.normalScale.set(1, -1);
    material.roughnessMap?.dispose();
    material.roughnessMap = material.metalnessMap = as(d.stuff, 'flexoid_stuff');
    material.roughness = material.metalness = 1;
  }
  if (d.glow) {
    material.emissiveMap = small(d.glow, 'flexoid_glow', true);
    material.emissive.set(0xffffff);
    material.emissiveIntensity = GLOW;
  }
  const glass: GameMesh | null = d.glass && {
    geometry: geometry(d.glass),
    material: new MeshStandardMaterial({ name: 'flexoid_game_glass', vertexColors: true, transparent: true, depthWrite: false, forceSinglePass: true, roughness: 0.12, metalness: 0.1, side: DoubleSide }),
  };
  // The face has shapes and a thing has no skin, and one material for them and the figure would have its program looked
  // up at every draw (see `shadowSort`): each has a copy, on the same textures, that goes when the figure's does.
  const copy = () => {
    const m = material.clone();
    copyOf.set(m, material);
    material.addEventListener('dispose', () => m.dispose());
    return m;
  };
  const stiff = d.things?.length ? copy() : null;
  return { opaque: { geometry: geometry(d.opaque), material }, glass, face: d.face ? { geometry: geometry(d.face), material: copy() } : null, things: (d.things ?? []).map((t) => ({ id: t.id, geometry: geometry(t.arrays), material: stiff! })), stats: d.stats };
}
