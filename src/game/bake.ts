import { BufferAttribute, BufferGeometry, ClampToEdgeWrapping, Color, DataTexture, DoubleSide, Euler, LinearFilter, LinearMipmapLinearFilter, Matrix4, MeshStandardMaterial, NoColorSpace, Quaternion, RepeatWrapping, RGBAFormat, Sphere, SRGBColorSpace, UnsignedByteType, Vector3 } from 'three';
import type { KeptData } from '../carry';
import type { FlexoidConfig } from '../config';
import { BONE_COUNT, BONE_DEFS, BONE_INDEX, BONE_NAMES, BoneName, HANG_BONES, TURN_BONES } from '../core/bones';
import { armTurn } from '../core/turn';
import { Sew, Sink } from '../core/builder';
import { sewLater } from '../core/weld';
import { AtlasInput, Rect, sharpAtlas } from './atlas';
import { CoverMesh, Field, TOUCH, Touch, findCovered, lyingOn, settle } from './hidden';
import { Lie, thin } from './simplify';
import { INK_ID } from '../ink';
import { armPieces, closeArms } from './arms';
import { copyOf } from './lend';
import { hatched } from '../textures';
import type { ClipData } from './pack';
import { clamp, smoothstep, hyp } from '../core/math';

/**
 * The game build: the whole character as one skinned mesh with one texture
 * (and a second, small mesh when it wears glass), thin enough to put a crowd
 * of them on a handheld.
 *
 * It is made from the ordinary build, one piece per colour channel, in four
 * steps: what lies under something else is taken out (`hidden.ts`), the rest
 * is thinned to a triangle budget (`simplify.ts`), the inked tiles the pieces
 * use are laid into one atlas, and everything is welded into one geometry.
 * Colour moves from the materials into the vertex colours, multiplied into
 * the painted shading that is there already, so the atlas holds only the grey
 * inked tiles and the painted face, and recolouring a part stays cheap.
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

/** Every option filled in: the level's set, then what was given. `detail` is the character's own. */
export function gameSettings(o: GameOptions, detail = 1): Required<GameOptions> {
  const lod = o.lod ?? (o.only === 'arms' ? 0 : 1);
  const set: Required<GameOptions> =
    lod === 0
      ? { lod, triangles: 0, tolerance: 0.0002, atlas: 2048, bones: 'all', detail, lines: 'ink', sharp: true, face: false, thing: 0, smallest: 0, hatch: 1, oneSurface: {}, channels: false, only: 'all' }
      : { lod, triangles: [8000, 5000, 2500][lod - 1], tolerance: Infinity, atlas: [1024, 512, 256][lod - 1], bones: 'all', detail: 0.5, lines: false, sharp: false, face: false, thing: [400, 250, 120][lod - 1], smallest: [0.004, 0.012, 0.03][lod - 1], hatch: 1, oneSurface: {}, channels: false, only: 'all' };
  // (a third of the picture is arms, but only a tenth of the figure is: half the side holds them as finely, and in one picture)
  if (o.only === 'arms' && lod === 0) (set.atlas = 1024), (set.sharp = false);
  for (const k of Object.keys(o) as (keyof GameOptions)[]) if (o[k] !== undefined) (set as Record<string, unknown>)[k] = o[k];
  return set;
}

/** One colour channel of the ordinary build, as `Flexoid.rebuild` hands it over. */
export interface GamePiece {
  key: string;
  geometry: BufferGeometry;
  material: MeshStandardMaterial;
  sink: Sink;
  /** Drawn seams and folds: lines too fine for this build, left out. */
  ink: boolean;
  /**
   * A piece of a kept thing that is out as an object of its own, by its carry point: stiff, in the thing's
   * own frame. Baked beside the figure on its atlas, to a budget of its own, into a mesh of its own.
   */
  thing?: string;
  /** Of such a piece: the slot of the part that keeps the thing, and where it sits in it: a matrix from the thing's frame to the figure's. */
  kept?: { slot: string; at: number[] };
  /**
   * The thing is at home, in what keeps it: the piece is in the figure's frame and skinned like any other, and
   * is welded into the figure. It is still thinned by itself, to the budget of a thing, taken from the figure's.
   */
  home?: boolean;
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
}
/** The vertices of one colour channel in a mesh of a game build, and the colour they have. */
export interface GameChannel {
  /** Runs of vertices: the first and how many, two numbers a run (most channels are one run). */
  at: number[];
  /** The channel's colour, linear; and what it is darkened by for a metal, or a tile that has no place in the atlas. What a vertex's colour has beside these two is its painted shade. */
  color: [number, number, number];
  grey: number;
}
/**
 * A game build as plain arrays: all of the work done, nothing of three.js in it. So it can be
 * made on another thread and handed over (`gameBuffers` lists what to transfer); `gameMeshes`
 * makes the meshes of it.
 */
export interface GameData {
  K: number;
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
  /** The carry points the outfit gives (`carry.ts`): they are nodes on the skeleton, not part of the mesh. */
  carry?: KeptData[];
  /** The kept things that are out as objects of their own, by carry point. */
  things?: { id: string; arrays: GameArrays }[];
  /** Where the eyes are, from the head bone: what a look at something starts from (`Expression.eyeAt`). */
  eye?: [number, number, number];
  /** How far what is worn stands before the left and the right eye, in metres (`Flexoid.beforeEye`): what a thing brought to the eye stops at. */
  beforeEye?: [number, number];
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

/** The brightest a lamp's material is set (`makeMaterial`): the glow texture holds a share of this. */
const GLOW = 1.4;
/** What light a painted byte gives back. */
const LIGHT = Float64Array.from({ length: 256 }, (_, i) => Math.pow(i / 255, 2.2));
const CAPE = [BONE_INDEX.Cape1, BONE_INDEX.Cape2, BONE_INDEX.Cape3, BONE_INDEX.Cape4];
/** The bones of what swings away from what is under it. */
const SWAYS: number[] = [...CAPE, ...HANG_BONES.map((n) => BONE_INDEX[n])];
/** Small things worn on the face: at a triangle budget they are the first to lose their shape, and the first to be looked at. */
const FACE_WEAR = /^(glasses|beard|mask)_/;
/** How much dearer a line of what sheathes a thing that is out is than one of anything else. */
const SHEATH = 4;
/** Layers that lie on each other keep this much between them while they are thinned (a length for a figure of reference size), or what they had if that was less. */
const ROOM = 0.0005;
/** Triangles left free in a budget for each weld that is made after thinning. */
const SEW_ROOM = 6;
/** For `bones: 'few'`: the bone that takes over each bone's vertices. */
const FEWER = BONE_NAMES.map((n) => BONE_INDEX[n.replace(/(Ring|Little)/, 'Middle').replace('Distal', 'Intermediate') as BoneName]);
/** For `bones: 'few'`: which hand's ring or little finger a bone is of (1 left, 2 right; 0 neither). */
const MITTEN = Uint8Array.from(BONE_NAMES, (n) => (/(Ring|Little)/.test(n) ? (n.startsWith('Left') ? 1 : 2) : 0));
/**
 * For `bones: 'few'`: where the middle finger of each hand bends, for the ring and the little finger that ride on its
 * bones. Their own joints lie up to 2.4 cm nearer the wrist; carried by the middle finger's bones as they were
 * weighted for their own, they turn about the wrong places and stand off a closed fist as wedges. Weighted again by
 * where they lie along the middle finger (`mitten`), they bend on its lines and close with it, as a mitten's do.
 */
function mittens(joints: ArrayLike<number>, K: number) {
  return (['Left', 'Right'] as const).map((P) => {
    const hand = BONE_INDEX[`${P}Hand`], prox = BONE_INDEX[`${P}MiddleProximal`], mid = BONE_INDEX[`${P}MiddleIntermediate`];
    const at = [joints[prox * 3], joints[prox * 3 + 1], joints[prox * 3 + 2]], d = [joints[mid * 3] - at[0], joints[mid * 3 + 1] - at[1], joints[mid * 3 + 2] - at[2]], len = hyp(d[0], d[1], d[2]) || 1;
    return { hand, prox, mid, at, dir: d.map((c) => c / len), len, r: 0.0088 * K };
  });
}

/** Where one inked tile lives in the atlas: a band across its whole width, so the tile repeats freely along it. */
interface Strip {
  key: string;
  data: Uint8Array;
  size: number;
  /** Atlas row of the first whole tile, and how many tiles deep the band is. */
  y: number;
  deep: number;
}

/**
 * Colours and normals for a thinned piece. A vertex that stays stands for the
 * rows and columns taken out beside it. Left with its own shade, a sleeve
 * thinned to two rings of vertices, one in the shadow of each cuff, is dark
 * from end to end: it takes the shade most of that cloth had where it could
 * be seen (the median; the mean makes it grey). Left with its own normal, the
 * same sleeve is lit as the two rims that turn in under the cuffs, and a flat
 * strap down to its two edges as two sides with no top: it takes the mean
 * normal of what it stands for where that could be seen, which is not where
 * it lies face down on something (`down`: the underside of the strap). Round
 * a ring that is counted round the seam, so a tube stays round and the two
 * vertices of the seam get the same, as do the two ends of a loop where they
 * meet. Both count each row by the cloth it
 * stands for and not as one row among others: the rows of a rolled hem are
 * many, dark and turned under, and a finger wide together, and a coat whose
 * last vertices took after them would end in a dark band facing the floor.
 */
export function spread(col: ArrayLike<number> | undefined, nor: ArrayLike<number>, pos: ArrayLike<number>, grids: number[], kept: Uint8Array, seen: Uint8Array, down: Uint8Array): { col: Float32Array | null; nor: Float32Array } {
  const out = { col: col ? Float32Array.from(col) : null, nor: Float32Array.from(nor) };
  const box: number[] = [], tall: number[] = [], weight = new Map<number, number>();
  const light = (u: number) => col![u * 3] + col![u * 3 + 1] + col![u * 3 + 2];
  const apart = (a: number, b: number) => hyp(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]);
  for (let g = 0; g < grids.length; g += 3) {
    const base = grids[g], R = grids[g + 1], C = grids[g + 2];
    // per kept row or column: the first and last of the ones it stands for
    const spans = (n: number, has: (i: number) => boolean) => {
      const at: number[] = [];
      for (let i = 0; i < n; i++) if (has(i)) at.push(i);
      return at.map((i, k) => [i, k ? Math.ceil((at[k - 1] + i) / 2) : 0, k < at.length - 1 ? Math.floor((i + at[k + 1]) / 2) : n - 1]);
    };
    const rows = spans(R, (r) => { for (let c = 0; c < C; c++) if (kept[base + r * C + c]) return true; return false; });
    const cols = spans(C, (c) => { for (let r = 0; r < R; r++) if (kept[base + r * C + c]) return true; return false; });
    if (rows.length === R && cols.length === C) continue;
    // a ring's last column lies on its first: the two are one line, and stand for what is either side of it
    let ring = C > 3 && cols.length > 2 && cols.length < C;
    for (let r = 0; r < R && ring; r++) if (apart(base + r * C, base + r * C + C - 1) > 1e-6) ring = false;
    const round = ring ? cols.map((s, k) => (k === 0 ? [s[0], cols[cols.length - 1][1] - (C - 1), s[2]] : k === cols.length - 1 ? [s[0], s[1], cols[0][2] + C - 1] : s)) : cols;
    const turn = (j: number) => (ring ? (((j % (C - 1)) + C - 1) % (C - 1)) : j);
    // nor does the line beside what lies face down: there the surface turns under, and faces neither way
    const under = (i: number, q: number) => down[base + i * C + q] || down[base + i * C + (q ? q - 1 : ring ? C - 2 : 0)] || down[base + i * C + (q < C - 1 ? q + 1 : ring ? 1 : q)];
    for (const [r, r0, r1] of rows)
      for (let k = 0; k < cols.length; k++) {
        const [c, c0, c1] = cols[k], [, n0, n1] = round[k];
        const v = base + r * C + c;
        if (!kept[v]) continue;
        let x = 0, y = 0, z = 0, all = 0, count = 0;
        tall.length = 0;
        for (let i = r0; i <= r1; i++) {
          const t = apart(base + Math.max(0, i - 1) * C + c, base + Math.min(R - 1, i + 1) * C + c) + 1e-9;
          tall.push(t);
          for (let j = n0; j <= n1; j++) {
            const q = turn(j), u = base + i * C + q;
            // each by the cloth it stands for: as wide as from the column before it to the one after
            const w = n0 === n1 ? t : t * (apart(base + i * C + (q ? q - 1 : ring ? C - 2 : 0), base + i * C + (q < C - 1 ? q + 1 : ring ? 1 : q)) + 1e-9);
            all += w;
            count++;
            if (!seen[u] || (n0 < n1 && under(i, q))) continue;
            x += nor[u * 3] * w;
            y += nor[u * 3 + 1] * w;
            z += nor[u * 3 + 2] * w;
          }
        }
        const l = hyp(x, y, z);
        if (l > (0.2 * all) / count) out.nor.set([x / l, y / l, z / l], v * 3);
        if (!col) continue;
        box.length = 0;
        weight.clear();
        let whole = 0;
        for (let i = r0; i <= r1; i++) for (let j = c0; j <= c1; j++) {
          const u = base + i * C + j;
          if (!seen[u]) continue;
          const w = tall[i - r0] * (apart(base + r * C + Math.max(0, j - 1), base + r * C + Math.min(C - 1, j + 1)) + 1e-9);
          box.push(u);
          weight.set(u, w);
          whole += w;
        }
        if (box.length < 3) continue;
        box.sort((p, q) => light(p) - light(q));
        let u = box[0], sum = 0;
        for (const b of box) {
          u = b;
          if ((sum += weight.get(b)!) >= whole / 2) break;
        }
        out.col!.set([col[u * 3], col[u * 3 + 1], col[u * 3 + 2]], v * 3);
      }
    // a loop's last row lies on its first: one line as well, and with two facings it comes open when it is moved along them
    let loop = R > 3 && rows.length < R;
    for (let c = 0; c < C && loop; c++) if (apart(base + c, base + (R - 1) * C + c) > 1e-6) loop = false;
    for (let c = 0; c < C && loop; c++) {
      const a = (base + c) * 3, b = (base + (R - 1) * C + c) * 3;
      const x = out.nor[a] + out.nor[b], y = out.nor[a + 1] + out.nor[b + 1], z = out.nor[a + 2] + out.nor[b + 2], l = hyp(x, y, z);
      if (l > 0.2) for (const o of [a, b]) out.nor.set([x / l, y / l, z / l], o);
    }
  }
  return out;
}

export function bakeGame(pieces: GamePiece[], K: number, options: GameOptions = {}, joints?: ArrayLike<number>): GameBuild {
  return gameMeshes(bakeGameData(pieces, K, options, joints));
}

type Swing = [bone: BoneName, x: number, y: number, z: number][];
const STRIDE: Swing = [
  ['LeftUpperLeg', -105, 0, 0], ['LeftLowerLeg', 110, 0, 0], ['LeftFoot', -15, 0, 0], ['RightUpperLeg', 30, 0, 0], ['RightLowerLeg', 125, 0, 0], ['RightFoot', 35, 0, 0],
  ['LeftUpperArm', 55, 0, -75], ['LeftLowerArm', 0, -100, 0], ['RightUpperArm', -60, 0, 75], ['RightLowerArm', 0, 110, 0], ['Spine', 10, -10, 0], ['Chest', 0, -12, 0], ['Head', 0, 12, 0],
];
const other = (s: Swing): Swing => s.map(([b, x, y, z]) => [(b.startsWith('Left') ? 'Right' + b.slice(4) : b.startsWith('Right') ? 'Left' + b.slice(5) : b) as BoneName, x, -y, -z]);
/**
 * The poses a thinned surface is held to beside the one it is built in (arms out, legs straight): a runner's stride
 * each way (its turns are the furthest of `Run` and `Sprint`), a crouch, and a reach up with a turn. Per bone, how
 * far it turns about x, y and z, in degrees (about z first). What hangs far from the joint that swings it (the
 * skirt of a coat, a scabbard) goes much further in them than the one lever a weight is priced by says: thinned by
 * that alone, the skirt stands a finger inside its full form at the top of a stride and the trousers show through.
 */
export const SWINGS: Swing[] = [
  STRIDE,
  other(STRIDE),
  [
    ['LeftUpperLeg', -95, 0, 12], ['RightUpperLeg', -95, 0, -12], ['LeftLowerLeg', 110, 0, 0], ['RightLowerLeg', 110, 0, 0], ['LeftFoot', -20, 0, 0], ['RightFoot', -20, 0, 0],
    ['Spine', 20, 0, 0], ['Chest', 15, 0, 0], ['Neck', -15, 0, 0], ['LeftUpperArm', -50, 0, -60], ['RightUpperArm', -50, 0, 60], ['LeftLowerArm', 0, -60, 0], ['RightLowerArm', 0, 60, 0],
  ],
  [
    ['LeftShoulder', 0, 0, 15], ['LeftUpperArm', 0, 0, 65], ['LeftLowerArm', 0, -20, 0], ['LeftHand', 0, 0, -35], ['RightUpperArm', 0, 60, 10], ['RightLowerArm', 0, 40, 0], ['RightHand', 0, 35, 0],
    ['Spine', -10, 0, -12], ['Chest', 0, 30, 0], ['Neck', 0, -15, 0], ['Head', 15, -45, 0], ['LeftUpperLeg', 0, 0, 22], ['RightUpperLeg', -15, 0, -22], ['RightLowerLeg', 20, 0, 0],
  ],
];

/**
 * The smallest budget at which a figure is held to `SWINGS` (one with no budget always is). Under it there are not
 * the lines for them: at 2,500 the trousers under a coat took over a hundred triangles more for the poses and the
 * back of the coat's skirt four, and more of the one came through the other than with neither held.
 */
const HELD = 4000;

/**
 * Where each bone takes a point in each of `SWINGS`, from where the point is as the figure is built: twelve
 * numbers a bone, a 3 × 4 matrix by rows. `joints`: where each bone turns, three numbers a bone.
 */
export function swings(joints: ArrayLike<number>): Float32Array[] {
  const t = new Matrix4(), r = new Matrix4(), e = new Euler(), RAD = Math.PI / 180;
  return SWINGS.map((pose) => {
    const world: Matrix4[] = [], out = new Float32Array(BONE_COUNT * 12);
    const turns = new Map<string, Quaternion>(pose.map(([bone, x, y, z]) => [bone, new Quaternion().setFromEuler(e.set(x * RAD, y * RAD, z * RAD, 'XYZ'))]));
    // the shoulder's own bones go with their arm
    for (const [cap, half, arm] of TURN_BONES) {
      const of = turns.get(arm), c = new Quaternion(), h = new Quaternion();
      if (of) armTurn(of, arm[0] === 'R', c, h), turns.set(cap, c), turns.set(half, h);
    }
    BONE_DEFS.forEach(([name, parent], b) => {
      const w = parent === null ? new Matrix4() : world[BONE_INDEX[parent]].clone();
      const turn = turns.get(name);
      if (turn) {
        const x = joints[b * 3], y = joints[b * 3 + 1], z = joints[b * 3 + 2];
        w.multiply(t.makeTranslation(x, y, z)).multiply(r.makeRotationFromQuaternion(turn)).multiply(t.makeTranslation(-x, -y, -z));
      }
      world.push(w);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) out[b * 12 + i * 4 + j] = w.elements[j * 4 + i];
    });
    return out;
  });
}

/** Skinned points where the bones of one pose (`swings`) take them. */
export function swung(pos: ArrayLike<number>, si: ArrayLike<number>, sw: ArrayLike<number>, bones: Float32Array): Float32Array {
  const out = new Float32Array(pos.length);
  for (let v = 0; v < pos.length / 3; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    let all = 0;
    for (let k = 0; k < 4; k++) {
      const w = sw[v * 4 + k], m = si[v * 4 + k] * 12;
      if (!w) continue;
      all += w;
      for (let i = 0; i < 3; i++) out[v * 3 + i] += w * (bones[m + i * 4] * x + bones[m + i * 4 + 1] * y + bones[m + i * 4 + 2] * z + bones[m + i * 4 + 3]);
    }
    // (weights that do not come to one whole: the rest stays where it is)
    out[v * 3] += (1 - all) * x;
    out[v * 3 + 1] += (1 - all) * y;
    out[v * 3 + 2] += (1 - all) * z;
  }
  return out;
}

/** The whole bake, as plain arrays. `joints`: where each bone turns (three numbers a bone), for the poses a thinned surface is held to (`swings`). */
export function bakeGameData(pieces: GamePiece[], K: number, options: GameOptions = {}, joints?: ArrayLike<number>): GameData {
  const opts = gameSettings(options);
  // (a cut goes through triangles and is closed with more: room is left for them)
  if (opts.only === 'arms' && joints) return closeArms(bakeGameData(armPieces(pieces, joints), K, { ...opts, only: 'all', face: false, triangles: Math.floor(opts.triangles * 0.96) }, joints), joints);
  const poses = joints && (!opts.triangles || opts.triangles >= HELD) ? swings(joints) : [];
  const A = opts.atlas;
  // a small thing that reads smaller than this build shows goes whole (`Sink.small`): its triangles are not among a piece's
  const shownOf = new Map<GamePiece, ArrayLike<number>>();
  const shown = (p: GamePiece): ArrayLike<number> => {
    let ix = shownOf.get(p);
    if (ix) return ix;
    ix = p.geometry.index!.array as ArrayLike<number>;
    const g = p.sink.grids, s = p.sink.small, out: number[] = [];
    for (let k = 0; k < s.length; k += 2) if (s[k + 1] < opts.smallest) out.push(g[s[k] * 3], g[s[k] * 3] + g[s[k] * 3 + 1] * g[s[k] * 3 + 2]);
    if (out.length) {
      const all = ix, keep: number[] = [];
      for (let t = 0; t < all.length; t += 3) {
        let gone = false;
        for (let k = 0; k < out.length && !gone; k += 2) gone = all[t] >= out[k] && all[t] < out[k + 1];
        if (!gone) keep.push(all[t], all[t + 1], all[t + 2]);
      }
      ix = Uint32Array.from(keep);
    }
    shownOf.set(p, ix);
    return ix;
  };
  // a tile as the full build has it, or with its hatching drawn lighter
  const tileData = (map: DataTexture) => (opts.hatch < 1 ? hatched(map.name, Math.max(0, opts.hatch)) : null) ?? (map.image.data as Uint8Array);
  const all = pieces.filter((p) => (opts.lines === 'ink' || !p.ink) && p.geometry.index && p.geometry.index.count && shown(p).length);
  const arr = (p: GamePiece, name: string) => p.geometry.getAttribute(name).array as ArrayLike<number>;
  // shapes laid over the pieces (`shapeFace`) go with their vertices
  const moves = (p: GamePiece): BufferAttribute[] => (opts.face ? ((p.geometry.morphAttributes.position as BufferAttribute[] | undefined) ?? []) : []);
  const shapeNames = [...new Set(all.flatMap((p) => moves(p).map((m) => m.name)))];
  const close = opts.lod <= 1, also = (p: GamePiece, what: 'normal' | 'color', name: string) => (close && opts.face ? ((p.geometry.morphAttributes[what] as BufferAttribute[] | undefined)?.find((m) => m.name === name)?.array ?? null) : null);
  let from = 0;
  for (const p of pieces) if (!p.thing || p.home) from += (p.geometry.index?.count ?? 0) / 3;

  // with no budget of its own a thing is thinned by what may be lost, like the figure of level 0, or not at all
  const each = opts.thing || (isFinite(opts.tolerance) ? 0 : Infinity);
  // Steps 1 and 2 for pieces that are in one place together: the figure, or one thing that is out
  const lay = (used: GamePiece[], target: number, inside: GamePiece[] = []) => {
    // 1. what is covered, and what is line work: grids only millimetres across
    let pieceId = 1;
    const lines = new Set<number>();
    const gridOf: number[] = [];
    // the meshes of one part (`bottom_main`, `bottom_band`) are of one kin
    const kins: string[] = [], kin = (key: string) => { const slot = key.split('_')[0], k = kins.indexOf(slot); return k < 0 ? kins.push(slot) - 1 : k; };
    const cover: CoverMesh[] = used.map((p, i) => {
      const pos = arr(p, 'position'), nv = pos.length / 3;
      gridOf[pieceId * 2] = i; gridOf[pieceId * 2 + 1] = -1;
      const piece = new Int32Array(nv).fill(pieceId++);
      const g = p.sink.grids, small = new Set<number>();
      for (let k = 0; k < p.sink.small.length; k += 2) small.add(p.sink.small[k]);
      for (let k = 0; k < g.length; k += 3) {
        const id = pieceId++, base = g[k], R = g[k + 1], C = g[k + 2];
        gridOf[id * 2] = i; gridOf[id * 2 + 1] = k / 3;
        piece.fill(id, base, base + R * C);
        let wide = 0;
        for (let r = 0; r < R && wide < 0.006 * K; r++) {
          let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
          for (let v = (base + r * C) * 3, e = v + C * 3; v < e; v += 3) {
            x0 = Math.min(x0, pos[v]); x1 = Math.max(x1, pos[v]);
            y0 = Math.min(y0, pos[v + 1]); y1 = Math.max(y1, pos[v + 1]);
            z0 = Math.min(z0, pos[v + 2]); z1 = Math.max(z1, pos[v + 2]);
          }
          wide = Math.max(wide, hyp(x1 - x0, y1 - y0, z1 - z0));
        }
        if (wide < 0.006 * K && !small.has(k / 3)) lines.add(id);
      }
      const loose = new Uint8Array(nv);
      for (let k = 0; k < p.sink.loose.length; k += 2) loose.fill(1, p.sink.loose[k], p.sink.loose[k + 1]);
      // a cloak swings on its own bones, a pouch and a pendant on theirs
      const si = arr(p, 'skinIndex'), sw = arr(p, 'skinWeight');
      for (let v = 0; v < nv; v++) for (let k = 0; k < 4; k++) if (sw[v * 4 + k] > 0.2 && SWAYS.includes(si[v * 4 + k])) loose[v] = 1;
      return { pos, nor: arr(p, 'normal'), idx: shown(p), piece, solid: !p.material.transparent, loose, si, sw, kin: kin(p.key) };
    });
    const CELL = 0.0225 * K;
    const field = new Field(cover, CELL);
    // lines drawn on a surface (seams, a check, stitches) are finer than this build's triangles: they go
    const fine = opts.lines ? new Set<number>() : lyingOn(field, cover, lines, 0.006 * K);
    const covered = findCovered(field, cover, 0.03 * K, [0.01 * K, 0.035 * K], fine, 0.06 * K);
    // (what of a surface is inside a limb that will be sewn to it is out of sight as well: nothing is spent on it)
    used.forEach((p, i) => {
      // (and what a face shape brings to light is not hidden for good)
      for (let k = 0; k < p.sink.shown.length && moves(p).length; k += 2) {
        const ix = cover[i].idx, hid = covered.hidden[i], in_ = (v: number) => v >= p.sink.shown[k] && v < p.sink.shown[k + 1];
        for (let t = 0; t < ix.length; t += 3) if (in_(ix[t]) && in_(ix[t + 1]) && in_(ix[t + 2])) hid[t / 3] = 0;
      }
      for (const s of p.sink.sews) {
        const under = new Set(s.buried), ix = cover[i].idx, hid = covered.hidden[i];
        for (let t = 0; t < ix.length; t += 3) if (under.has(ix[t]) && under.has(ix[t + 1]) && under.has(ix[t + 2])) hid[t / 3] = 1;
      }
    });
    let hiddenCount = 0;
    for (const h of covered.hidden) for (let i = 0; i < h.length; i++) hiddenCount += h[i];

    // What sheathes a kept thing keeps its shape longest: thinned like the rest, a scabbard is a three-sided
    // spike with the blade through its side. Found from inside: the surfaces of the part that keeps the
    // thing which the thing's own surface faces the back of, the leather and the fittings round it. Their
    // rings keep six sides: a throat and the leather under it are millimetres apart, and with fewer each
    // keeps corners of its own.
    const cares = used.map((p) => new Float32Array(p.sink.grids.length / 3).fill(1));
    used.forEach((p, i) => p.sink.firm?.forEach((g) => (cares[i][g] = SHEATH)));
    const met = new Map<number, Set<number>>();
    for (const p of inside) {
      if (!p.kept) continue;
      const m = new Matrix4().fromArray(p.kept.at), pos = arr(p, 'position'), ix = p.geometry.index!.array, slot = p.kept.slot + '_';
      const a = new Vector3(), b = new Vector3(), c = new Vector3(), n = new Vector3(), o = new Vector3();
      for (let t = 0; t < ix.length; t += 3) {
        a.fromArray(pos, ix[t] * 3).applyMatrix4(m); b.fromArray(pos, ix[t + 1] * 3).applyMatrix4(m); c.fromArray(pos, ix[t + 2] * 3).applyMatrix4(m);
        b.sub(a); c.sub(a); n.crossVectors(b, c);
        if (n.lengthSq() < 1e-16) continue;
        n.normalize();
        // from points a centimetre apart: a blade is four rings of corners, none of them inside the band round its middle
        const steps = Math.min(24, Math.max(1, Math.ceil(Math.max(b.length(), c.length()) / (0.01 * K))));
        for (let u = 0; u < steps; u++) for (let w = 0; u + w < steps; w++) {
          o.copy(a).addScaledVector(b, (u + 1 / 3) / steps).addScaledVector(c, (w + 1 / 3) / steps);
          field.cast(o.x, o.y, o.z, n.x, n.y, n.z, 0.03 * K, 0, (piece, _d, behind, tri) => {
            if (!behind || gridOf[piece * 2 + 1] < 0 || !used[gridOf[piece * 2]].key.startsWith(slot)) return;
            if (!met.has(piece)) met.set(piece, new Set());
            met.get(piece)!.add(tri);
          });
        }
      }
    }
    // a sixth of the surface at the least: the strap a scabbard hangs from passes it, and is no part of it
    for (const [id, tris] of met) {
      const i = gridOf[id * 2], k = gridOf[id * 2 + 1] * 3, g = used[i].sink.grids;
      if (tris.size >= Math.max(3, ((g[k + 1] - 1) * (g[k + 2] - 1)) / 3)) cares[i][k / 3] = SHEATH;
    }

    // 2. thin to the budget, or to what may be lost
    // (the lines that stay: a part's own, and those of its small forms that this build shows)
    const framed = (p: GamePiece): number[] => {
      const s = p.sink, out = s.frame.slice(), small = moves(p).length ? [...s.forms, ...s.moving] : s.forms;
      for (let k = 0; k < small.length; k += 4) if (small[k + 3] >= opts.smallest) out.push(small[k], small[k + 1], small[k + 2]);
      return out;
    };
    const painted = (p: GamePiece) => (p.material.vertexColors ? (p.geometry.getAttribute('color')?.array as ArrayLike<number> | undefined) : undefined);
    // the painted face: its lines are drawn where the head's rows run, and a row that goes takes them with it
    const picture = (p: GamePiece) => {
      const map = (p.key === 'body_head' || p.key === 'body_eye') && p.sink.uniqueUV ? (p.material.map as DataTexture | null) : null;
      return map?.image?.data ? { uv: arr(p, 'uv'), data: map.image.data as Uint8Array, size: map.image.width as number } : null;
    };
    // What lies on what, for layers that are thinned to a budget: each vertex's place on the grid under it and the one over it.
    // Only where one of the two is a hat's. Order held costs triangles, and held everywhere it takes a tenth of level 3
    // from what is not held: a cloak halves and its lining comes through. A body's layers are lifted clear afterwards
    // (`settle`), which did not keep a band on its shell or a cap's cuff over hair. And `sheet`: what is found under cloth
    // that hangs, which is the other face of its own sheet and hanging cloth of its own part. A cloak and its lining are
    // a finger apart and nothing lifts them clear: one that loses a fold the other keeps cuts straight through it. The
    // band round a skirt ends inside the skirt without the row at the hem's edge.
    const hat = used.map((p) => /^hat_/.test(p.key));
    // A cape's cloth that is worn on the head is its hood. Only there: with the far face of every thin thing held, a board
    // carried on a back lost its deck at level 1.
    const cape = used.map((p) => /^cape_/.test(p.key));
    const hood = (i: number, v: number) => {
      const si = cover[i].si, sw = cover[i].sw;
      let w = 0;
      if (cape[i] && si && sw) for (let k = 0; k < 4; k++) if (si[v * 4 + k] === BONE_INDEX.Head) w += sw[v * 4 + k];
      return w > 0.5;
    };
    const lie = (touch: Touch, i: number, sheet = false): Lie => {
      const n = touch.tri.length;
      const out = { per: TOUCH, mesh: new Int32Array(n).fill(-1), grid: new Int32Array(n), row: new Float32Array(n), col: new Float32Array(n), gap: new Float32Array(n) };
      for (let v = 0, o = 0; v < n; v++) {
        // those that are grids, moved up to the front of the vertex's places
        if (v % TOUCH === 0) o = v;
        const t = touch.tri[v];
        if (t < 0) continue;
        const j = field.tri[t], a = field.tri[t + 1], b = field.tri[t + 2], c = field.tri[t + 3];
        const id = cover[j].piece[a], k = gridOf[id * 2 + 1];
        if (k < 0 || cover[j].piece[b] !== id || cover[j].piece[c] !== id) continue;
        // a hood is cloth with a lining as a cloak is, 6 mm apart, and does not hang: its other face is the one of its own part that faces the other way
        const q = (v / TOUCH) | 0, ni = cover[i].nor, nj = cover[j].nor;
        const lined = sheet && cover[i].kin === cover[j].kin && hood(i, q) && ni[q * 3] * nj[a * 3] + ni[q * 3 + 1] * nj[a * 3 + 1] + ni[q * 3 + 2] * nj[a * 3 + 2] < 0;
        if (!(hat[i] || hat[j] || lined || (sheet && cover[i].loose?.[q]))) continue;
        const g = used[j].sink.grids, base = g[k * 3], C = g[k * 3 + 2], u = touch.at[v * 3], w = touch.at[v * 3 + 1];
        const ra = ((a - base) / C) | 0, rb = ((b - base) / C) | 0, rc = ((c - base) / C) | 0, ca = (a - base) % C, cb = (b - base) % C, cc = (c - base) % C;
        out.mesh[o] = j;
        out.grid[o] = k;
        out.row[o] = ra + u * (rb - ra) + w * (rc - ra);
        out.col[o] = ca + u * (cb - ca) + w * (cc - ca);
        out.gap[o++] = touch.at[v * 3 + 2];
      }
      return out;
    };
    const mesh = used.map((p, i) => ({ pos: arr(p, 'position'), si: arr(p, 'skinIndex'), sw: arr(p, 'skinWeight'), poses: poses.map((b) => swung(arr(p, 'position'), arr(p, 'skinIndex'), arr(p, 'skinWeight'), b)), idx: cover[i].idx, grids: p.sink.grids, hidden: covered.hidden[i], care: p.key === 'body_head' ? 2.5 : p.key === 'body_eye' ? 4 : target && FACE_WEAR.test(p.key) ? 3 : 1, cares: cares[i], sides: cares[i].map((c) => (c > 1 ? 6 : 3)), col: painted(p), moves: moves(p).map((m) => m.array as ArrayLike<number>), paint: picture(p), frame: framed(p), pockets: p.sink.pockets, whole: p.key === 'body_skin', id: i, nor: cover[i].nor, under: target ? lie(covered.under[i], i, true) : null, over: target ? lie(covered.above[i], i) : null }));
    // a thing at home is thinned by itself, to the budget of a thing, and the figure to what that leaves
    const sets = new Map<string, number[]>([['', []]]);
    used.forEach((p, i) => {
      const id = p.home && p.thing ? `${p.kept?.slot} ${p.thing}` : '';
      if (!sets.has(id)) sets.set(id, []);
      sets.get(id)!.push(i);
    });
    const thinned = { idx: [] as Uint32Array[], worst: 0 };
    // An arm is sewn to the trunk it lies on, and a hand to its forearm, once both are as coarse as they will be
    // (`sewLater`): the band may take a few triangles more than what it replaces, and they are left room for; a weld
    // that would still go over the budget is not made.
    const sewn: [number, Sew][] = [];
    let left = target;
    for (const [id, list] of [...sets].reverse()) {
      const sews = id ? [] : list.flatMap((i) => used[i].sink.sews.map((s): [number, Sew] => [i, s]));
      const most = id ? each : target && Math.max(left, target / 2);
      const t = thin(list.map((i) => mesh[i]), most && Math.max(most / 2, most - SEW_ROOM * sews.length), 0.1 * K, opts.tolerance * K, isFinite(opts.tolerance) ? 0.01 * K : 0, ROOM * K);
      list.forEach((i, k) => (thinned.idx[i] = t.idx[k]));
      if (id) left -= t.triangles;
      else thinned.worst = t.worst;
      let count = t.triangles;
      for (const [i, s] of sews) {
        const was = thinned.idx[i], now = sewLater(cover[i].pos, used[i].sink.grids, arr(used[i], 'uv'), was, s), more = (now.length - was.length) / 3;
        if (now === was || (most && count + more > most)) continue;
        thinned.idx[i] = now;
        count += more;
        sewn.push([i, s]);
      }
    }

    // which vertices are still drawn, which of them were in sight in the full build, and which of
    // those stand where a cover begins: on the rim of what it hides
    const marks = used.map((_, i) => {
      const nv = cover[i].pos.length / 3, kept = new Uint8Array(nv), seen = new Uint8Array(nv), rim = new Uint8Array(nv);
      for (const v of thinned.idx[i]) kept[v] = 1;
      const ix = cover[i].idx, hid = covered.hidden[i];
      for (let t = 0; t < ix.length; t += 3) if (!hid[t / 3]) seen[ix[t]] = seen[ix[t + 1]] = seen[ix[t + 2]] = 1;
      for (let t = 0; t < ix.length; t += 3) if (hid[t / 3]) for (let k = 0; k < 3; k++) rim[ix[t + k]] = seen[ix[t + k]];
      return { kept, seen, rim };
    });
    // Layers that lay millimetres apart are coarse polygons now, with their corners in different places,
    // and the lower one comes through. Where nothing moved by as much as the lines drawn on a surface
    // stand off it (level 0), every layer is where the full build has it. Otherwise two things are done.
    const coarse = thinned.worst > 0.0006 * K;
    // What is left of each piece carries the shade and the facing of what went. Along that facing it is moved, too:
    // the edge of a strap faces sideways, and lifted clear of the shirt that way the strap gets wider and no higher.
    const look = used.map((p, i) => spread(painted(p), cover[i].nor, cover[i].pos, p.sink.grids, marks[i].kept, marks[i].seen, covered.down[i]));
    // How far thinning moved the surface, block by block: the furthest a point that went stood off the
    // straight run between the corners that stayed. Not the worst of the figure, nor of a garment: a face
    // that keeps its shape longest and a helmet down to eleven corners are a long way apart, and a
    // trouser leg is straight at the knee whatever its seat does.
    const moved = cover.map((c, i) => {
      const out = new Float32Array(c.pos.length / 3);
      if (!coarse) return out;
      const p = c.pos, n = c.nor, kept = marks[i].kept, g = used[i].sink.grids;
      for (let k = 0; k < g.length; k += 3) {
        const base = g[k], R = g[k + 1], C = g[k + 2];
        const rows: number[] = [], cols: number[] = [];
        for (let r = 0; r < R; r++) for (let q = 0; q < C; q++) if (kept[base + r * C + q]) { rows.push(r); break; }
        for (let q = 0; q < C; q++) for (let r = 0; r < R; r++) if (kept[base + r * C + q]) { cols.push(q); break; }
        for (let a = 0; a + 1 < rows.length; a++) for (let b = 0; b + 1 < cols.length; b++) {
          const r0 = rows[a], r1 = rows[a + 1], c0 = cols[b], c1 = cols[b + 1];
          if (r1 - r0 === 1 && c1 - c0 === 1) continue;
          const v00 = (base + r0 * C + c0) * 3, v01 = (base + r0 * C + c1) * 3, v10 = (base + r1 * C + c0) * 3, v11 = (base + r1 * C + c1) * 3;
          let worst = 0;
          for (let r = r0; r <= r1; r++) for (let q = c0; q <= c1; q++) {
            const v = (base + r * C + q) * 3, s = (r - r0) / (r1 - r0), t = (q - c0) / (c1 - c0);
            let e = 0;
            for (let x = 0; x < 3; x++) e += (p[v + x] - (p[v00 + x] * (1 - s) * (1 - t) + p[v01 + x] * (1 - s) * t + p[v10 + x] * s * (1 - t) + p[v11 + x] * s * t)) * n[v + x];
            if (Math.abs(e) > worst) worst = Math.abs(e);
          }
          for (let r = r0; r <= r1; r++) for (let q = c0; q <= c1; q++) if (worst > out[base + r * C + q]) out[base + r * C + q] = worst;
        }
      }
      return out;
    });
    // What a cover hides goes down until there is as much room between the two as thinning moved
    // either of them there: all the way where it was out of sight, less on the rim of that, where it
    // may slide out, and not at all where it only has something over it and shows all the same (the
    // cloth under the bands of a leg wrap).
    // An eyeball stays where it is: it lies in a hollow of the head made for it, in front of the hollow's floor and behind
    // the lids, and has no place in the order of layers (lifted clear of the floor it comes out through the lids).
    const still = (i: number) => used[i].key === 'body_eye';
    const tuck = cover.map((c, i) => {
      const down = new Float32Array(c.pos.length / 3), far = covered.gap[i], by = covered.by[i], at = covered.at[i], { kept, seen, rim } = marks[i];
      if (!coarse || !c.solid) return down;
      const p = c.pos, n = look[i].nor;
      for (let v = 0; v < down.length; v++) {
        if (!kept[v] || by[v] < 0 || (seen[v] && !rim[v])) continue;
        // what sheathes a thing has the thing in it: the leather under a scabbard's throat stays as wide as the blade
        if (cares[i][gridOf[c.piece[v] * 2 + 1]] > 1) continue;
        // the room wanted: as far as this surface may have come up here, or its cover down
        const room = Math.max(moved[i][v], moved[by[v]][at[v]]);
        let d = seen[v] ? Math.min(0.012 * K, room - far[v]) : Math.min(0.03 * K, 1.2 * room - far[v]);
        if (!(d > 0)) continue;
        // and never near the far side of the thing itself (the two faces of a shield, a strap, a finger),
        // nor so far that what shows of a thin thing gets thinner (the shaft of a spear on a back)
        const share = seen[v] ? 0.1 : 0.4;
        field.cast(p[v * 3], p[v * 3 + 1], p[v * 3 + 2], -n[v * 3], -n[v * 3 + 1], -n[v * 3 + 2], d / share, -1, (_, t, behind) => {
          if (behind && share * t < d) d = share * t;
        });
        down[v] = d;
      }
      return down;
    });
    // Then every piece is kept clear of what lay under it in the full build, from the skin outwards:
    // it goes down no further than that, and up where that is not enough
    const lift = coarse ? settle(cover.map((c, i) => ({ ...c, nor: look[i].nor, idx: thinned.idx[i], solid: c.solid && !still(i) })), field, covered.over, CELL, 0.002 * K, 0.012 * K, tuck) : tuck;

    // the two ends of a ring are one line and the middle of a cap one point: what is there twice moves as one
    if (coarse) used.forEach((p, i) => {
      const pos = cover[i].pos, up = lift[i], g = p.sink.grids;
      const one = (a: number, b: number) => (pos[a * 3] - pos[b * 3]) ** 2 + (pos[a * 3 + 1] - pos[b * 3 + 1]) ** 2 + (pos[a * 3 + 2] - pos[b * 3 + 2]) ** 2 < 1e-12;
      for (let k = 0; k < g.length; k += 3) {
        const base = g[k], R = g[k + 1], C = g[k + 2];
        for (let r = 0; r < R; r++) {
          const v = base + r * C;
          let high = up[v], last = v;
          for (let c = C - 1; c > 0 && one(v, v + c); c--) {
            high = Math.max(high, up[v + c]);
            last = v + c;
            if (c === C - 1 && !one(v, v + 1)) break;
          }
          if (last === v) continue;
          up[v] = high;
          for (let u = v + C - 1; u >= last; u--) up[u] = high;
        }
      }
    });

    // The two faces of a sheet that hangs meet along its edge, where the cloth turns in to the lining. Thinned, the turn
    // is all there is to some of the cloth's triangles, which then lie corner for corner on the lining's, and the one
    // drawn last is the one seen: where the two meet, each goes a millimetre its own way.
    if (coarse) {
      const met = new Map<string, number[]>();
      cover.forEach((c, i) => {
        for (let v = 0; c.loose && v < c.loose.length; v++) {
          if (!c.loose[v] || !marks[i].kept[v]) continue;
          const key = `${Math.round(c.pos[v * 3] * 1e5)} ${Math.round(c.pos[v * 3 + 1] * 1e5)} ${Math.round(c.pos[v * 3 + 2] * 1e5)}`;
          const at = met.get(key);
          if (at) at.push(i, v);
          else met.set(key, [i, v]);
        }
      });
      for (const at of met.values())
        for (let a = 0; a < at.length; a += 2)
          for (let b = 0; b < at.length; b += 2) {
            const n = look[at[a]].nor, m = look[at[b]].nor, v = at[a + 1] * 3, u = at[b + 1] * 3;
            if (at[a] !== at[b] && n[v] * m[u] + n[v + 1] * m[u + 1] + n[v + 2] * m[u + 2] < 0) lift[at[a]][at[a + 1]] = Math.max(lift[at[a]][at[a + 1]], 0.001 * K);
          }
      // Nor are the two a finger apart any more, each thinned for itself: one keeps a fold the other lost, and the order
      // held in the thinning has its price and no more. A corner of either face that has the other nearer behind it than
      // a millimetre and a half, or in front of it, goes its own way until it is clear. (Each moves away from the other,
      // so what was clear stays clear.) A sheet is its faces and what is rolled round its edge: whatever lies on one of them.
      const want = 0.0015 * K, most = 0.03 * K, T = new Float64Array(9), sheet = cover.map((_, i) => i);
      const of = (i: number): number => (sheet[i] === i ? i : (sheet[i] = of(sheet[i])));
      cover.forEach((c, i) => {
        for (let k = 0; c.loose && k < c.loose.length * TOUCH; k++) {
          const t = covered.under[i].tri[k];
          if (t >= 0 && c.loose[(k / TOUCH) | 0] && cover[field.tri[t]].loose?.[field.tri[t + 1]]) sheet[of(i)] = of(field.tri[t]);
        }
      });
      cover.forEach((c, i) => {
        if (!c.loose) return;
        const kept = marks[i].kept, n = look[i].nor, up = lift[i];
        for (let j = 0; j < cover.length; j++) {
          if (j === i || !cover[j].loose || of(j) !== of(i)) continue;
          const q = cover[j].pos, m = look[j].nor, ix = thinned.idx[j], lj = lift[j], free = cover[j].loose!;
          for (let v = 0; v < kept.length; v++) {
            if (!kept[v] || !c.loose[v]) continue;
            const nx = n[v * 3], ny = n[v * 3 + 1], nz = n[v * 3 + 2], px = c.pos[v * 3] + nx * up[v], py = c.pos[v * 3 + 1] + ny * up[v], pz = c.pos[v * 3 + 2] + nz * up[v];
            let need = 0;
            for (let t = 0; t < ix.length; t += 3) {
              if (!free[ix[t]] || !free[ix[t + 1]] || !free[ix[t + 2]]) continue;
              for (let e = 0; e < 9; e++) T[e] = q[ix[t + ((e / 3) | 0)] * 3 + (e % 3)] + m[ix[t + ((e / 3) | 0)] * 3 + (e % 3)] * lj[ix[t + ((e / 3) | 0)]];
              const ux = T[3] - T[0], uy = T[4] - T[1], uz = T[5] - T[2], wx = T[6] - T[0], wy = T[7] - T[1], wz = T[8] - T[2];
              const tx = uy * wz - uz * wy, ty = uz * wx - ux * wz, tz = ux * wy - uy * wx, tt = tx * tx + ty * ty + tz * tz, facing = nx * tx + ny * ty + nz * tz;
              // the other face looks the other way (as its corners say, whichever way it is wound); where the line through
              // the corner meets its plane, by how far that is in front
              let out = 0;
              for (let e = 0; e < 3; e++) out += m[ix[t + e] * 3] * tx + m[ix[t + e] * 3 + 1] * ty + m[ix[t + e] * 3 + 2] * tz;
              if (tt < 1e-20 || (out < 0 ? -facing : facing) >= -0.2 * Math.sqrt(tt)) continue;
              const s = ((T[0] - px) * tx + (T[1] - py) * ty + (T[2] - pz) * tz) / facing;
              if (s <= -want || s > most) continue;
              // (over the triangle: seen along the corner's own facing, or along the triangle's)
              for (const along of [1, 0]) {
                const d = along ? s : ((px - T[0]) * tx + (py - T[1]) * ty + (pz - T[2]) * tz) / tt;
                const hx = px + (along ? nx * s : -tx * d) - T[0], hy = py + (along ? ny * s : -ty * d) - T[1], hz = pz + (along ? nz * s : -tz * d) - T[2];
                const a = ((uy * hz - uz * hy) * tx + (uz * hx - ux * hz) * ty + (ux * hy - uy * hx) * tz) / tt, b = ((hy * wz - hz * wy) * tx + (hz * wx - hx * wz) * ty + (hx * wy - hy * wx) * tz) / tt;
                if (a >= -1e-3 && b >= -1e-3 && a + b <= 1.001) need = Math.max(need, s + want);
              }
            }
            up[v] += need;
          }
        }
      });
    }

    // the points a weld made lie on the limb's own: shaded as those are, and moved with them
    for (const [i, s] of sewn)
      s.ring.forEach((r, k) => {
        for (const v of s.twins[k]) {
          lift[i][v] = lift[i][r];
          for (let e = 0; e < 3; e++) {
            look[i].nor[v * 3 + e] = look[i].nor[r * 3 + e];
            if (look[i].col) look[i].col![v * 3 + e] = look[i].col![r * 3 + e];
          }
        }
      });

    return { idx: thinned.idx, lift, look, hidden: hiddenCount, worst: thinned.worst };
  };
  // the figure first, then each thing by its carry point: a thing is laid out by itself, to its own budget
  const sets = new Map<string, GamePiece[]>([['', []]]);
  for (const p of all) {
    const id = (!p.home && p.thing) || '';
    if (!sets.has(id)) sets.set(id, []);
    sets.get(id)!.push(p);
  }
  const laid = [...sets].map(([id, list]) => ({ list, ...lay(list, id ? each : opts.triangles, id ? [] : all.filter((p) => p.kept)) }));
  const used = laid.flatMap((l) => l.list);
  const thinned = { idx: laid.flatMap((l) => l.idx), worst: laid[0].worst };
  const lift = laid.flatMap((l) => l.lift), look = laid.flatMap((l) => l.look);
  const hiddenCount = laid[0].hidden;

  // 3. the atlas. Sharp: every tile in a block of its own at the size the full build shows it,
  // each triangle moved into the block by whole repeats, and what glows or shines told apart
  const CAP = 1.5;
  const sharp = opts.sharp
    ? (() => {
        const input: AtlasInput = { tiles: [], squares: [], plains: [] };
        const seen = new Map<string, { extU: number; extV: number }>();
        const where = used.map((p, i): { kind: 'tile' | 'square' | 'plain'; key: string; side: number } | null => {
          const m = p.material;
          if (m.transparent) return null;
          const look = { rough: m.roughness, metal: m.metalness };
          const map = m.map as DataTexture | null;
          const lit = m.userData.kind === 'glow';
          if (!lit && map?.image?.data && p.sink.uniqueUV) {
            const side = Math.min(map.image.width, A / 2);
            if (!input.squares.some((q) => q.key === map.uuid)) input.squares.push({ key: map.uuid, data: map.image.data as Uint8Array, size: map.image.width, side, ...look });
            return { kind: 'square', key: map.uuid, side };
          }
          if (!lit && map?.image?.data && !p.sink.uniqueUV) {
            const key = map.name || map.uuid;
            let e = seen.get(key);
            if (!e) {
              seen.set(key, (e = { extU: 0, extV: 0 }));
              input.tiles.push({ key, data: tileData(map), size: map.image.width, extU: 0, extV: 0, ...look });
            }
            const uv = arr(p, 'uv'), ix = thinned.idx[i];
            for (let k = 0; k < ix.length; k += 3) {
              const a = ix[k] * 2, b = ix[k + 1] * 2, c = ix[k + 2] * 2;
              const eu = Math.max(uv[a], uv[b], uv[c]) - Math.min(uv[a], uv[b], uv[c]), ev = Math.max(uv[a + 1], uv[b + 1], uv[c + 1]) - Math.min(uv[a + 1], uv[b + 1], uv[c + 1]);
              // a sliver across a seam runs over a dozen repeats, in the full build too: no block is made that long for it
              if (eu > CAP || ev > CAP) continue;
              e.extU = Math.max(e.extU, eu);
              e.extV = Math.max(e.extV, ev);
            }
            return { kind: 'tile', key, side: 0 };
          }
          // a lamp glows in its own colour, as bright as its material says
          const glow = lit ? (new Color().copy(m.emissive).multiplyScalar(m.emissiveIntensity / GLOW).convertLinearToSRGB().toArray() as [number, number, number]) : null;
          const key = `${look.rough}|${look.metal}|${glow ? glow.map((v) => v.toFixed(3)).join() : ''}`;
          if (!input.plains.some((q) => q.key === key)) input.plains.push({ key, glow, ...look });
          return { kind: 'plain', key, side: 0 };
        });
        for (const t of input.tiles) {
          const e = seen.get(t.key)!;
          t.extU = e.extU + 0.02;
          t.extV = e.extV + 0.02;
        }
        return { ...sharpAtlas(input, A), where };
      })()
    : null;

  // Otherwise: bands of tiles shrunk to fit, then the face, the eye and a white patch
  const G = A >= 1024 ? 4 : 2;
  const F = faceSquare(A);
  const E = Math.round(A / 16);
  const MAG = 1;
  const tiles = new Map<string, { data: Uint8Array; size: number; ext: number; area: number }>();
  // the material each tile and each painted square was first seen on
  const madeOf = new Map<string, MeshStandardMaterial>();
  const isReal = A >= 512 && used.some((p) => p.material.roughnessMap);
  if (isReal) for (const p of used) if (p.material.map && !p.material.transparent) madeOf.set(p.sink.uniqueUV ? p.material.map.uuid : p.material.map.name || p.material.map.uuid, p.material);
  const tileOf = (p: GamePiece): string | null => {
    const map = p.material.map as DataTexture | null;
    if (!map || p.sink.uniqueUV || !map.image?.data) return null;
    const key = map.name || map.uuid;
    if (!tiles.has(key)) tiles.set(key, { data: tileData(map), size: map.image.width, ext: 0, area: 0 });
    return key;
  };
  used.forEach((p, i) => {
    if (p.material.transparent || sharp) return;
    const key = tileOf(p);
    if (!key) return;
    const t = tiles.get(key)!;
    const uv = arr(p, 'uv'), ix = thinned.idx[i];
    for (let k = 0; k < ix.length; k += 3) {
      const a = uv[ix[k] * 2] / MAG, b = uv[ix[k + 1] * 2] / MAG, c = uv[ix[k + 2] * 2] / MAG;
      const e = Math.max(a, b, c) - Math.min(a, b, c);
      if (e > t.ext) t.ext = e;
      t.area += e;
    }
  });
  // the tiles that cover most of the figure get a band; the rest go flat, in their tile's average grey
  const byArea = [...tiles.entries()].sort((a, b) => b[1].area - a[1].area);
  const whole = byArea.reduce((s2, t) => s2 + t[1].area, 0);
  const strips: Strip[] = [];
  const flat = new Map<string, number>();
  let sofar = 0;
  for (const [key, t] of byArea) {
    if (strips.length < 6 && sofar <= 0.93 * whole) strips.push({ key, data: t.data, size: t.size, y: 0, deep: 1 + Math.min(1.5, t.ext) + 0.02 });
    else {
      let sum = 0;
      for (let i = 0; i < t.data.length; i += 4) sum += LIGHT[t.data[i]];
      flat.set(key, sum / (t.data.length / 4));
    }
    sofar += t.area;
  }
  const room = A - F - 3 * G;
  let across = 4;
  while (across < 96 && strips.reduce((s, b) => s + b.deep * (A / across) + 2 * G, 0) > room) across++;
  const r = sharp ? sharp.r : A / across;
  const px = sharp ? sharp.px : new Uint8Array(A * A * 4).fill(255);
  // unused ground in a mid tone, so coarse mips do not pull the bands towards white
  if (!sharp) for (let i = 0; i < px.length; i += 4) px[i] = px[i + 1] = px[i + 2] = 200;
  let y = 0;
  for (const s of sharp ? [] : strips) {
    s.y = y + G;
    const rows = Math.ceil(s.deep * r) + 2 * G;
    // the tile at the atlas's scale, turned so that the band runs along the tile's v
    const m = Math.max(2, Math.round(r));
    const small = new Uint8Array(m * m * 3);
    const f = s.size / m;
    for (let j = 0; j < m; j++)
      for (let i2 = 0; i2 < m; i2++) {
        // (i2, j) of the small tile ← the block of source texels under it; pen lines are kept from washing out altogether
        const x0 = Math.floor(i2 * f), x1 = Math.max(x0 + 1, Math.floor((i2 + 1) * f));
        const y0 = Math.floor(j * f), y1 = Math.max(y0 + 1, Math.floor((j + 1) * f));
        for (let ch = 0; ch < 3; ch++) {
          let sum = 0, lowest = 255, n = 0;
          for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) {
            const v = s.data[((yy % s.size) * s.size + (xx % s.size)) * 4 + ch];
            sum += v;
            if (v < lowest) lowest = v;
            n++;
          }
          small[(j * m + i2) * 3 + ch] = Math.round(0.8 * (sum / n) + 0.2 * lowest);
        }
      }
    for (let row = 0; row < rows && y + row < A; row++) {
      const tu = (row + 0.5 - G) / r; // the tile's u runs down the band
      const sx = Math.min(m - 1, Math.floor((tu - Math.floor(tu)) * m));
      for (let x = 0; x < A; x++) {
        const tv = (x + 0.5) / r;
        const sy = Math.min(m - 1, Math.floor((tv - Math.floor(tv)) * m));
        const o = ((y + row) * A + x) * 4, q = (sy * m + sx) * 3;
        px[o] = small[q];
        px[o + 1] = small[q + 1];
        px[o + 2] = small[q + 2];
      }
    }
    y += rows;
  }
  const stripOf = new Map(strips.map((s) => [s.key, s]));
  // a painted texture (face, eye) is copied into a square of its own, edges smeared into the gutter
  const squares = new Map<string, { x: number; y: number; side: number }>();
  let sx0 = G;
  const square = (p: GamePiece, side: number) => {
    const map = p.material.map as DataTexture;
    const key = map.uuid;
    let sq = squares.get(key);
    if (sq) return sq;
    sq = { x: sx0, y: A - F - G, side };
    sx0 += side + 2 * G;
    squares.set(key, sq);
    const src = map.image.data as Uint8Array, S = map.image.width, f = S / side;
    for (let j = -G; j < side + G; j++)
      for (let i2 = -G; i2 < side + G; i2++) {
        const cj = Math.min(side - 1, Math.max(0, j)), ci = Math.min(side - 1, Math.max(0, i2));
        const x0 = Math.floor(ci * f), x1 = Math.max(x0 + 1, Math.floor((ci + 1) * f));
        const y0 = Math.floor(cj * f), y1 = Math.max(y0 + 1, Math.floor((cj + 1) * f));
        const o = ((sq.y + j) * A + sq.x + i2) * 4;
        for (let ch = 0; ch < 3; ch++) {
          let sum = 0, n = 0;
          for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { sum += src[(yy * S + xx) * 4 + ch]; n++; }
          px[o + ch] = Math.round(sum / n);
        }
      }
    return sq;
  };
  // the white patch for surfaces with no tile of their own: its place is fixed, right of the squares
  const WHITE = 16;
  const wx = A - WHITE - 2 * G, wy = A - WHITE - 2 * G;
  if (!sharp) for (let j = 0; j < WHITE + 2 * G; j++) for (let i2 = 0; i2 < WHITE + 2 * G; i2++) {
    const o = ((wy + j) * A + wx + i2) * 4;
    px[o] = px[o + 1] = px[o + 2] = 255;
  }
  const whiteU = (wx + G + WHITE / 2) / A, whiteV = (wy + G + WHITE / 2) / A;

  // of a real surface: its relief and what it is made of, laid out as the atlas is
  let relief: Uint8Array | null = null, stuff: Uint8Array | null = null;
  const companions = () => {
    relief = new Uint8Array(A * A * 4), stuff = new Uint8Array(A * A * 4);
    for (let i = 0; i < relief.length; i += 4) (relief[i] = relief[i + 1] = 128), (relief[i + 2] = relief[i + 3] = 255), (stuff[i] = stuff[i + 3] = 255), (stuff[i + 1] = 230);
    /** Normals (x, y halved about the middle and scaled) and roughness of a material at `m` pixels a side, or its one value where it has no picture. */
    const at = (mat: MeshStandardMaterial, m: number) => {
      const small = (t: DataTexture | null): Uint8Array | null => {
        if (!t?.image?.data) return null;
        const src = t.image.data as Uint8Array, S = t.image.width, f = S / m, o = new Uint8Array(m * m * 3);
        for (let j = 0, q = 0; j < m; j++) for (let i = 0; i < m; i++, q += 3) {
          const x0 = Math.floor(i * f), x1 = Math.max(x0 + 1, Math.floor((i + 1) * f)), y0 = Math.floor(j * f), y1 = Math.max(y0 + 1, Math.floor((j + 1) * f)), n = (x1 - x0) * (y1 - y0);
          let r = 0, g = 0, b = 0;
          for (let y = y0; y < y1; y++) for (let x = x0, k = (y * S + x0) * 4; x < x1; x++, k += 4) (r += src[k]), (g += src[k + 1]), (b += src[k + 2]);
          (o[q] = Math.round(r / n)), (o[q + 1] = Math.round(g / n)), (o[q + 2] = Math.round(b / n));
        }
        return o;
      };
      return { nor: small(mat.normalMap as DataTexture | null), orm: small(mat.roughnessMap as DataTexture | null), bump: mat.normalScale.x, rough: mat.roughness, metal: mat.metalness };
    };
    const put = (o: number, s: ReturnType<typeof at>, q: number, turned: boolean) => {
      if (s.nor) {
        const x = s.nor[q] - 127.5, y = s.nor[q + 1] - 127.5;
        // (in a band the tile lies on its side: along it runs the tile's v, and across it its u)
        relief![o] = Math.round(127.5 + s.bump * (turned ? -y : x));
        relief![o + 1] = Math.round(127.5 + s.bump * (turned ? -x : y));
        relief![o + 2] = s.nor[q + 2];
      }
      stuff![o + 1] = Math.round(s.rough * (s.orm ? s.orm[q + 1] : 255));
      stuff![o + 2] = Math.round(s.metal * (s.orm ? s.orm[q + 2] : 255));
    };
    const m = Math.max(2, Math.round(r)), wrap = (v: number) => ((v % m) + m) % m;
    for (const s of sharp ? [] : strips) {
      const from = at(madeOf.get(s.key)!, m), rows = Math.ceil(s.deep * r) + 2 * G;
      for (let row = 0; row < rows && s.y - G + row < A; row++) {
        const tu = (row + 0.5 - G) / r, sx = Math.min(m - 1, Math.floor((tu - Math.floor(tu)) * m));
        for (let x = 0; x < A; x++) {
          const tv = (x + 0.5) / r;
          put(((s.y - G + row) * A + x) * 4, from, (Math.min(m - 1, Math.floor((tv - Math.floor(tv)) * m)) * m + sx) * 3, true);
        }
      }
    }
    if (sharp) for (const [key, q] of sharp.tile) {
      const from = at(madeOf.get(key)!, m);
      for (let j = -8; j < q.h + 8; j++) for (let i = -8; i < q.w + 8; i++) put(((q.y + j) * A + q.x + i) * 4, from, (wrap(j) * m + wrap(i)) * 3, false);
    }
    const whole = sharp ? [...sharp.square].map(([key, q]) => [key, q.x, q.y, q.w] as const) : [...squares].map(([key, q]) => [key, q.x, q.y, q.side] as const);
    for (const [key, x, y, side] of whole) {
      const from = at(madeOf.get(key)!, side);
      for (let j = -G; j < side + G; j++) for (let i = -G; i < side + G; i++) put(((y + j) * A + x + i) * 4, from, (clamp(j, 0, side - 1) * side + clamp(i, 0, side - 1)) * 3, false);
    }
    if (sharp) for (const [key, q] of sharp.plain) {
      const [rough, metal] = key.split('|').map(Number);
      for (let j = -8; j < q.h + 8; j++) for (let i = -8; i < q.w + 8; i++) {
        const o = ((q.y + j) * A + q.x + i) * 4;
        (stuff[o + 1] = Math.round(rough * 255)), (stuff[o + 2] = Math.round(metal * 255));
      }
    }
  };

  // 4. weld
  const fewer = opts.bones === 'few', mitts = fewer && joints ? mittens(joints, K) : null;
  const _w = new Float32Array(BONE_COUNT), _b = [0, 0, 0, 0], _q = [0, 0, 0, 0];
  const out = { pos: [] as number[], nor: [] as number[], uv: [] as number[], col: [] as number[], si: [] as number[], sw: [] as number[], idx: [] as number[], ink: [] as number[], moved: shapeNames.map(() => [] as number[]), turned: shapeNames.map(() => [] as number[]), tinted: shapeNames.map(() => [] as number[]) };
  // which surface a vertex belongs to, for `InkRenderer`: it draws a line where two meet, as between the
  // meshes of the full build. Skin and face are one; 128 marks what has its lines painted on already
  const surfaces = new Map<string, number>();
  // (a channel that is to be one surface with its part's ground has the ground's number)
  const ground = (key: string): string => {
    const cut = key.indexOf('_'), slot = key.slice(0, cut + 1);
    if (!opts.oneSurface[key.slice(0, cut)]?.includes(key.slice(cut + 1))) return key;
    return used.some((p) => p.key === slot + 'main') ? slot + 'main' : used.find((p) => p.key.startsWith(slot))!.key;
  };
  const surface = (key: string): number => {
    const name = key === 'body_head' ? 'body_skin' : ground(key);
    let id = surfaces.get(name);
    if (id === undefined) surfaces.set(name, (id = surfaces.size % 126));
    return id + (key === 'body_head' || key === 'body_ear' || key === 'body_earIn' || key === 'hair_main' ? 128 : 0);
  };
  const glass = { pos: [] as number[], nor: [] as number[], col: [] as number[], si: [] as number[], sw: [] as number[], idx: [] as number[], moved: shapeNames.map(() => [] as number[]), turned: shapeNames.map(() => [] as number[]), tinted: shapeNames.map(() => [] as number[]) };
  // what the face shapes move is welded by itself: a shape is paid for by every vertex of the mesh it is on
  const faced: typeof out | null = shapeNames.length ? { pos: [], nor: [], uv: [], col: [], si: [], sw: [], idx: [], ink: [], moved: shapeNames.map(() => []), turned: shapeNames.map(() => []), tinted: shapeNames.map(() => []) } : null;
  // a thing is welded by itself: no skin, and glass on it (there is none yet) would be drawn solid
  const things = new Map<string, { pos: number[]; nor: number[]; uv: number[]; col: number[]; idx: number[]; ink: number[] }>();
  const channels = new Map<object, Record<string, GameChannel>>();
  used.forEach((p, i) => {
    const ix = thinned.idx[i];
    if (!ix.length) return;
    const pos = arr(p, 'position'), uv = arr(p, 'uv'), si = arr(p, 'skinIndex'), sw = arr(p, 'skinWeight');
    const col = look[i].col, facing = look[i].nor;
    const own = shapeNames.map((name) => moves(p).find((m) => m.name === name)?.array ?? null);
    const turn = shapeNames.map((name) => also(p, 'normal', name)), hue = shapeNames.map((name) => also(p, 'color', name));
    // a lid of a few triangles sags onto the ball where it shuts: the eyeball of a thinned build draws back as it does
    const back = opts.triangles > 0 && p.key === 'body_eye' ? shapeNames.indexOf('blink') : -1;
    const tint = p.material.color;
    const mine = p.thing && !p.home ? (things.get(p.thing) ?? things.set(p.thing, { pos: [], nor: [], uv: [], col: [], idx: [], ink: [] }).get(p.thing)!) : null;
    const isGlass = p.material.transparent && !mine;
    const inkId = isGlass ? 0 : surface(p.key), neck = p.key === 'body_skin';
    const o = mine ?? (isGlass ? glass : faced && moves(p).length ? faced : out);
    const tex = mine ?? (o === faced ? faced! : out);
    const first = o.pos.length / 3;
    const atRest = new Map<number, number>(), atBend = new Map<number, number>();
    const ofNeck = (v: number) => [0, 1, 2, 3].reduce((w, b) => w + (si[v * 4 + b] === BONE_INDEX.Head || si[v * 4 + b] === BONE_INDEX.Neck ? sw[v * 4 + b] : 0), 0);
    const at2 = sharp?.where[i] ?? null;
    const block: Rect | null = at2 ? (at2.kind === 'tile' ? sharp!.tile : at2.kind === 'square' ? sharp!.square : sharp!.plain).get(at2.key)! : null;
    const stripKey = isGlass || sharp ? null : tileOf(p);
    const strip = stripKey ? (stripOf.get(stripKey) ?? null) : null;
    // metal is darker than its colour where nothing bright is mirrored in it; this build has one matte material
    const grey = sharp ? 1 : (stripKey && !strip ? flat.get(stripKey)! : 1) * (isReal && strip ? 1 : 1 - 0.4 * p.material.metalness);
    const sq = !sharp && !isGlass && p.sink.uniqueUV && (p.material.map as DataTexture | null)?.image?.data ? square(p, p.key === 'body_head' ? F : E) : null;
    const tiled = at2?.kind === 'tile';
    for (let k = 0; k < ix.length; k += 3) {
      // a triangle sits in the band from the tile line under its lowest corner; in a block, both ways
      let shift = 0, down = 0;
      if (strip || tiled) shift = Math.floor(Math.min(uv[ix[k] * 2], uv[ix[k + 1] * 2], uv[ix[k + 2] * 2]) / MAG + 1e-6);
      if (tiled) down = Math.floor(Math.min(uv[ix[k] * 2 + 1], uv[ix[k + 1] * 2 + 1], uv[ix[k + 2] * 2 + 1]) + 1e-6);
      // nor are hollows drawn on the neck: its bends into the head and the shoulders are no creases. (A whole triangle or none of it: a surface's number cannot run from one to another across it)
      const bend = neck && Math.min(ofNeck(ix[k]), ofNeck(ix[k + 1]), ofNeck(ix[k + 2])) > 0.08;
      for (let c = 0; c < 3; c++) {
        const v = ix[k + c];
        const at = bend ? atBend : atRest;
        const key = tiled ? (v * 64 + (((shift % 64) + 64) % 64)) * 64 + (((down % 64) + 64) % 64) : v * 64 + ((shift % 64) + 64) % 64;
        let n = at.get(key);
        if (n === undefined) {
          n = o.pos.length / 3;
          at.set(key, n);
          const up = lift[i][v];
          o.pos.push(pos[v * 3] + facing[v * 3] * up, pos[v * 3 + 1] + facing[v * 3 + 1] * up, pos[v * 3 + 2] + facing[v * 3 + 2] * up);
          o.nor.push(facing[v * 3], facing[v * 3 + 1], facing[v * 3 + 2]);
          if (!mine && o !== out) own.forEach((m, k) => (m ? (o as typeof glass).moved[k].push(m[v * 3], m[v * 3 + 1], m[v * 3 + 2]) : (o as typeof glass).moved[k].push(0, 0, k === back ? -0.0022 * K : 0)));
          if (!mine && o === faced && close)
            for (let k = 0; k < shapeNames.length; k++) {
              const n1 = turn[k], h1 = hue[k];
              for (let q = 0; q < 3; q++) faced!.turned[k].push(n1 ? n1[v * 3 + q] : 0), faced!.tinted[k].push(h1 ? h1[v * 3 + q] * (q ? (q > 1 ? tint.b : tint.g) : tint.r) * grey : 0);
            }
          const r0 = col ? col[v * 3] : 1, g0 = col ? col[v * 3 + 1] : 1, b0 = col ? col[v * 3 + 2] : 1;
          o.col.push(r0 * tint.r * grey, g0 * tint.g * grey, b0 * tint.b * grey);
          if (isGlass) o.col.push(p.material.opacity);
          // weights go out as bytes that add up to 255 exactly
          let sum = 0;
          const mit = mitts && !mine ? mitts[Math.max(MITTEN[si[v * 4]], MITTEN[si[v * 4 + 1]], MITTEN[si[v * 4 + 2]], MITTEN[si[v * 4 + 3]]) - 1] : undefined;
          if (mit) {
            // (of a ring or a little finger: what its own bones had goes to the middle finger's and the hand, by where it lies along the middle finger)
            const x = (pos[v * 3] - mit.at[0]) * mit.dir[0] + (pos[v * 3 + 1] - mit.at[1]) * mit.dir[1] + (pos[v * 3 + 2] - mit.at[2]) * mit.dir[2];
            const wp = smoothstep(-0.95 * mit.r, 0.45 * mit.r, x), wi = smoothstep(mit.len - 0.7 * mit.r, mit.len + 0.7 * mit.r, x);
            const to = [mit.hand, mit.prox, mit.mid], share = [1 - wp, wp * (1 - wi), wp * wi], bones: number[] = [];
            const add = (bone: number, w: number) => {
              if (w <= 0) return;
              if (!_w[bone]) bones.push(bone);
              _w[bone] += w;
            };
            for (let b = 0; b < 4; b++) {
              if (MITTEN[si[v * 4 + b]]) for (let k = 0; k < 3; k++) add(to[k], sw[v * 4 + b] * share[k]);
              else add(FEWER[si[v * 4 + b]], sw[v * 4 + b]);
            }
            // the four that carry most of it
            bones.sort((a, c) => _w[c] - _w[a]);
            for (let b = 4; b < bones.length; b++) _w[bones[b]] = 0;
            for (let b = 0; b < 4; b++) (_b[b] = bones[b] ?? bones[0]), (sum += b < bones.length ? _w[bones[b]] : 0);
          } else
            for (let b = 0; b < 4 && !mine; b++) {
              const bone = fewer ? FEWER[si[v * 4 + b]] : si[v * 4 + b];
              _w[bone] += sw[v * 4 + b];
              sum += sw[v * 4 + b];
              _b[b] = bone;
            }
          let left = 255, most = 0;
          for (let b = 0; b < 4 && !mine; b++) {
            const w = Math.floor((_w[_b[b]] / (sum || 1)) * 255);
            _w[_b[b]] = 0;
            _q[b] = w;
            left -= w;
            if (w > _q[most]) most = b;
          }
          _q[most] += left;
          for (let b = 0; b < 4 && !mine; b++) {
            (o as typeof glass).si.push(_q[b] ? _b[b] : 0);
            (o as typeof glass).sw.push(_q[b]);
          }
          if (!isGlass) {
            tex.ink.push(bend ? inkId + 128 : inkId);
            if (block && tiled) tex.uv.push((block.x + Math.min(block.w - 0.5, (uv[v * 2] - shift) * r)) / A, (block.y + Math.min(block.h - 0.5, (uv[v * 2 + 1] - down) * r)) / A);
            else if (block && at2!.kind === 'square') tex.uv.push((block.x + uv[v * 2] * at2!.side) / A, (block.y + uv[v * 2 + 1] * at2!.side) / A);
            else if (block) tex.uv.push((block.x + block.w / 2) / A, (block.y + block.h / 2) / A);
            else if (strip) {
              const tu = Math.min(strip.deep - 0.01, uv[v * 2] / MAG - shift);
              tex.uv.push((uv[v * 2 + 1] / MAG) * r / A, (strip.y + tu * r) / A);
            } else if (sq) tex.uv.push((sq.x + uv[v * 2] * sq.side) / A, (sq.y + uv[v * 2 + 1] * sq.side) / A);
            else tex.uv.push(whiteU, whiteV);
          }
        }
        o.idx.push(n);
      }
    }
    // (a piece is welded in one go: its vertices are one run)
    if (opts.channels) {
      const list = channels.get(o) ?? channels.set(o, {}).get(o)!;
      (list[p.key] ??= { at: [], color: [tint.r, tint.g, tint.b], grey }).at.push(first, o.pos.length / 3 - first);
    }
  });

  const arrays = (o: typeof glass & { ink?: number[] }, uv: number[] | null, alpha: boolean): GameArrays => {
    const nv = o.pos.length / 3;
    // a shape that moves nothing of this mesh is left out
    const some = (of: number[][]) => shapeNames.map((name, k) => [name, new Float32Array(of[k])] as const).filter(([, m]) => m.some((x) => x !== 0));
    const shapes = some(o.moved), turns = some(o.turned), tints = some(o.tinted);
    // colours carry the tint as well as the shading now, and dark cloth needs the finer steps of 16 bits
    const color = new Uint16Array(nv * (alpha ? 4 : 3));
    for (let i = 0; i < color.length; i++) color[i] = Math.max(0, Math.min(65535, Math.round(o.col[i] * 65535)));
    return {
      position: new Float32Array(o.pos),
      normal: new Float32Array(o.nor),
      uv: uv && new Float32Array(uv),
      inkId: o.ink ? new Uint8Array(o.ink) : null,
      color,
      // bytes are enough for a bone and a weight, and every glTF reader takes them
      skinIndex: new Uint8Array(o.si),
      skinWeight: new Uint8Array(o.sw),
      index: nv > 65535 ? new Uint32Array(o.idx) : new Uint16Array(o.idx),
      shapes: shapes.length ? Object.fromEntries(shapes) : null,
      turns: turns.length ? Object.fromEntries(turns) : null,
      tints: tints.length ? Object.fromEntries(tints) : null,
      ...(channels.has(o) ? { channels: channels.get(o)! } : {}),
    };
  };
  const rigid = (o: { pos: number[]; nor: number[]; uv: number[]; col: number[]; idx: number[]; ink: number[] }): GameArrays => ({
    position: new Float32Array(o.pos),
    normal: new Float32Array(o.nor),
    uv: new Float32Array(o.uv),
    inkId: new Uint8Array(o.ink),
    color: Uint16Array.from(o.col, (c) => Math.max(0, Math.min(65535, Math.round(c * 65535)))),
    skinIndex: new Uint8Array(0),
    skinWeight: new Uint8Array(0),
    index: o.pos.length / 3 > 65535 ? new Uint32Array(o.idx) : new Uint16Array(o.idx),
    shapes: null,
    turns: null,
    tints: null,
    ...(channels.has(o) ? { channels: channels.get(o)! } : {}),
  });
  // (the squares are laid as the pieces that have them are welded)
  if (isReal) companions();
  const apart = [...things].filter(([, o]) => o.idx.length).map(([id, o]) => ({ id, arrays: rigid(o) }));
  return {
    K,
    opaque: arrays(out, out.uv, false),
    glass: glass.idx.length ? arrays(glass, null, true) : null,
    face: faced?.idx.length ? arrays(faced, faced.uv, false) : null,
    ...(apart.length ? { things: apart } : {}),
    atlas: px,
    side: A,
    sharp: !!sharp,
    made: sharp?.made ?? null,
    glow: sharp?.glow ?? null,
    small: sharp?.side ?? 0,
    ...(relief ? { relief, stuff: stuff! } : {}),
    stats: { triangles: (out.idx.length + glass.idx.length + (faced?.idx.length ?? 0)) / 3, from, hidden: hiddenCount, worst: thinned.worst, tile: Math.round(r), ...(apart.length ? { things: apart.reduce((n, t) => n + t.arrays.index.length / 3, 0) } : {}) },
  };
}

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
        const shade = had.map((h, c) => (h > 0.004 ? a.color[v + c] / 65535 / h : -1)), said = shade.filter((s) => s >= 0);
        const mean = said.length ? said.reduce((s, x) => s + x, 0) / said.length : 1;
        for (let c = 0; c < 3; c++) out[v + c] = Math.max(0, Math.min(65535, Math.round((shade[c] < 0 ? mean : shade[c]) * now[c] * ch.grey * 65535)));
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

/** The meshes, materials and textures of a game build. They use the arrays of `d` as they are. */
export function gameMeshes(d: GameData): GameBuild {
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

  const geometry = (a: GameArrays): BufferGeometry => {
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
    if (a.skinIndex.length) g.boundingSphere = new Sphere(new Vector3(0, 1 * d.K, 0), 2.5 * d.K);
    else g.computeBoundingSphere();
    return g;
  };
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
