import { BufferAttribute, BufferGeometry, ClampToEdgeWrapping, Color, DataTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, NoColorSpace, RepeatWrapping, RGBAFormat, Sphere, SRGBColorSpace, UnsignedByteType, Vector3 } from 'three';
import { BONE_COUNT, BONE_INDEX, BONE_NAMES, BoneName } from '../core/bones';
import { Sink } from '../core/builder';
import { AtlasInput, Rect, sharpAtlas } from './atlas';
import { CoverMesh, CoverState, Field, findCovered, lyingOn, settle } from './hidden';
import { thin } from './simplify';
import { INK_ID } from '../ink';
import { FACE_SHAPES, FaceShape } from '../expression';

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
   * skeleton, but 22 bones (26 with no cape worn) carry no vertex any more, and
   * `exportGLB` leaves those and their animation tracks out: 34 bones instead of
   * 56. Default 'all'.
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
   * Carry the moving face into the build: the two shapes of `expression.ts` (`mouthOpen`, `blink`)
   * as morph targets of the one mesh, on the vertices that are left of the head and of what rides
   * the jaw. Default false; `Flexoid.expression` asks for it. A file is 24 bytes a vertex larger.
   */
  face?: boolean;
}

/** Every option filled in: the level's set, then what was given. `detail` is the character's own. */
export function gameSettings(o: GameOptions, detail = 1): Required<GameOptions> {
  const lod = o.lod ?? 1;
  const set: Required<GameOptions> =
    lod === 0
      ? { lod, triangles: 0, tolerance: 0.0002, atlas: 2048, bones: 'all', detail, lines: 'ink', sharp: true, face: false }
      : { lod, triangles: [8000, 5000, 2500][lod - 1], tolerance: Infinity, atlas: [1024, 512, 256][lod - 1], bones: lod > 1 ? 'few' : 'all', detail: 0.5, lines: false, sharp: false, face: false };
  for (const k of Object.keys(o) as (keyof GameOptions)[]) if (o[k] !== undefined) (set as Record<string, unknown>)[k] = o[k];
  return set;
}

/** One colour channel of the ordinary build, as `Flexoid.rebuild` hands it over: with the face shapes laid on its geometry (`shapeFace`) if the build is to carry them. */
export interface GamePiece {
  key: string;
  geometry: BufferGeometry;
  material: MeshStandardMaterial;
  sink: Sink;
  /** Drawn seams and folds: lines too fine for this build, left out. */
  ink: boolean;
}

export interface GameMesh {
  geometry: BufferGeometry;
  material: MeshStandardMaterial;
}
export interface GameBuild {
  opaque: GameMesh;
  glass: GameMesh | null;
  /**
   * Triangles drawn, triangles of the build it was made from, and those left out as hidden; the
   * furthest the thinning moved the surface (metres); and the pixels one repeat of an inked tile
   * has in the atlas (the full build shows 256).
   */
  stats: { triangles: number; from: number; hidden: number; worst: number; tile: number };
}

/** The vertices of one mesh of a game build. Glass has no texture and no surface ids, and its colours have an alpha. */
export interface GameArrays {
  position: Float32Array;
  normal: Float32Array;
  uv: Float32Array | null;
  inkId: Uint8Array | null;
  color: Uint16Array;
  skinIndex: Uint8Array;
  skinWeight: Uint8Array;
  index: Uint16Array | Uint32Array;
  /** The face shapes the mesh carries, if any: offsets, three per vertex. */
  shapes: Partial<Record<FaceShape, Float32Array>>;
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
  /** The atlas, RGBA, `side` pixels square. `sharp`: laid out in blocks (level 0) rather than strips. */
  atlas: Uint8Array;
  side: number;
  sharp: boolean;
  /** Level 0: roughness and metalness, and what glows if anything does, `small` pixels square. */
  made: Uint8Array | null;
  glow: Uint8Array | null;
  small: number;
  stats: GameBuild['stats'];
}

/** The brightest a lamp's material is set (`makeMaterial`): the glow texture holds a share of this. */
const GLOW = 1.4;
const CAPE = [BONE_INDEX.Cape1, BONE_INDEX.Cape2, BONE_INDEX.Cape3, BONE_INDEX.Cape4];
/** Small things worn on the face: at a triangle budget they are the first to lose their shape, and the first to be looked at. */
const FACE_WEAR = /^(glasses|beard|mask)_/;
/** For `bones: 'few'`: the bone that takes over each bone's vertices. */
const FEWER = BONE_NAMES.map((n) => BONE_INDEX[n.replace(/(Ring|Little)/, 'Middle').replace('Distal', 'Intermediate') as BoneName]);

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
 * same sleeve is lit as the two rims that turn in under the cuffs: it takes
 * the mean normal of the rows it stands for, along its own column, so a tube
 * stays round and its seam stays closed. Both count each row by the cloth it
 * stands for and not as one row among others: the rows of a rolled hem are
 * many, dark and turned under, and a finger wide together, and a coat whose
 * last vertices took after them would end in a dark band facing the floor.
 */
function spread(col: ArrayLike<number> | undefined, nor: ArrayLike<number>, pos: ArrayLike<number>, grids: number[], kept: Uint8Array, seen: Uint8Array): { col: Float32Array | null; nor: Float32Array } {
  const out = { col: col ? Float32Array.from(col) : null, nor: Float32Array.from(nor) };
  const box: number[] = [], tall: number[] = [], weight = new Map<number, number>();
  const light = (u: number) => col![u * 3] + col![u * 3 + 1] + col![u * 3 + 2];
  const apart = (a: number, b: number) => Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]);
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
    for (const [r, r0, r1] of rows)
      for (const [c, c0, c1] of cols) {
        const v = base + r * C + c;
        if (!kept[v]) continue;
        let x = 0, y = 0, z = 0;
        tall.length = 0;
        for (let i = r0; i <= r1; i++) {
          const u = base + i * C + c, t = apart(base + Math.max(0, i - 1) * C + c, base + Math.min(R - 1, i + 1) * C + c) + 1e-9;
          tall.push(t);
          if (!seen[u]) continue;
          x += nor[u * 3] * t;
          y += nor[u * 3 + 1] * t;
          z += nor[u * 3 + 2] * t;
        }
        const l = Math.hypot(x, y, z), mid = tall.reduce((a, b) => a + b, 0) / tall.length;
        if (l > 0.2 * mid) out.nor.set([x / l, y / l, z / l], v * 3);
        if (!col) continue;
        box.length = 0;
        weight.clear();
        let all = 0;
        for (let i = r0; i <= r1; i++) for (let j = c0; j <= c1; j++) {
          const u = base + i * C + j;
          if (!seen[u]) continue;
          const w = tall[i - r0] * (apart(base + r * C + Math.max(0, j - 1), base + r * C + Math.min(C - 1, j + 1)) + 1e-9);
          box.push(u);
          weight.set(u, w);
          all += w;
        }
        if (box.length < 3) continue;
        box.sort((p, q) => light(p) - light(q));
        let u = box[0], sum = 0;
        for (const b of box) {
          u = b;
          if ((sum += weight.get(b)!) >= all / 2) break;
        }
        out.col!.set([col[u * 3], col[u * 3 + 1], col[u * 3 + 2]], v * 3);
      }
  }
  return out;
}

export function bakeGame(pieces: GamePiece[], K: number, options: GameOptions = {}): GameBuild {
  return gameMeshes(bakeGameData(pieces, K, options));
}

/** The whole bake, as plain arrays. */
export function bakeGameData(pieces: GamePiece[], K: number, options: GameOptions = {}): GameData {
  const opts = gameSettings(options);
  const A = opts.atlas;
  const target = opts.triangles;
  const used = pieces.filter((p) => (opts.lines === 'ink' || !p.ink) && p.geometry.index && p.geometry.index.count);
  const arr = (p: GamePiece, name: string) => p.geometry.getAttribute(name).array as ArrayLike<number>;
  let from = 0;
  for (const p of pieces) from += (p.geometry.index?.count ?? 0) / 3;

  // 1. what is covered, and what is line work: grids only millimetres across
  let pieceId = 1;
  const lines = new Set<number>();
  const cover: CoverMesh[] = used.map((p) => {
    const pos = arr(p, 'position'), nv = pos.length / 3;
    const piece = new Int32Array(nv).fill(pieceId++);
    const g = p.sink.grids;
    for (let k = 0; k < g.length; k += 3) {
      const id = pieceId++, base = g[k], R = g[k + 1], C = g[k + 2];
      piece.fill(id, base, base + R * C);
      let wide = 0;
      for (let r = 0; r < R && wide < 0.006 * K; r++) {
        let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
        for (let v = (base + r * C) * 3, e = v + C * 3; v < e; v += 3) {
          x0 = Math.min(x0, pos[v]); x1 = Math.max(x1, pos[v]);
          y0 = Math.min(y0, pos[v + 1]); y1 = Math.max(y1, pos[v + 1]);
          z0 = Math.min(z0, pos[v + 2]); z1 = Math.max(z1, pos[v + 2]);
        }
        wide = Math.max(wide, Math.hypot(x1 - x0, y1 - y0, z1 - z0));
      }
      if (wide < 0.006 * K) lines.add(id);
    }
    const loose = new Uint8Array(nv);
    for (let k = 0; k < p.sink.loose.length; k += 2) loose.fill(1, p.sink.loose[k], p.sink.loose[k + 1]);
    // a cloak swings on its own bones
    const si = arr(p, 'skinIndex'), sw = arr(p, 'skinWeight');
    for (let v = 0; v < nv; v++) for (let k = 0; k < 4; k++) if (sw[v * 4 + k] > 0.2 && CAPE.includes(si[v * 4 + k])) loose[v] = 1;
    return { pos, nor: arr(p, 'normal'), idx: p.geometry.index!.array as ArrayLike<number>, piece, solid: !p.material.transparent, loose, si, sw };
  });
  const CELL = 0.0225 * K, REACH = 0.03 * K;
  const field = new Field(cover, CELL);
  // lines drawn on a surface (seams, a check, stitches) are finer than this build's triangles: they go
  const fine = opts.lines ? new Set<number>() : lyingOn(field, cover, lines, 0.006 * K);
  // The face shapes of each piece that has them. A face that moves uncovers things (the skin a beard slides
  // off, a lid from under a fringe), so the head is looked at once more with each shape full on: the
  // box round what the shape moves, and the triangles that reach into it
  const shapes = opts.face ? used.map((p) => FACE_SHAPES.map((n) => ((p.geometry.morphAttributes.position as BufferAttribute[] | undefined)?.find((a) => a.name === n)?.array as Float32Array | undefined) ?? null)) : null;
  const states: CoverState[] = [];
  if (shapes) FACE_SHAPES.forEach((_, s) => {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    const pos = cover.map((c, i) => {
      const o = shapes[i][s];
      if (!o) return null;
      const q = Float32Array.from(c.pos);
      for (let k = 0; k < q.length; k += 3) {
        if (!o[k] && !o[k + 1] && !o[k + 2]) continue;
        for (let a = 0; a < 3; a++) {
          const was = q[k + a];
          q[k + a] += o[k + a];
          lo[a] = Math.min(lo[a], was, q[k + a]);
          hi[a] = Math.max(hi[a], was, q[k + a]);
        }
      }
      return q;
    });
    if (lo[0] > hi[0]) return;
    for (let a = 0; a < 3; a++) {
      lo[a] -= REACH;
      hi[a] += REACH;
    }
    const near = (p: ArrayLike<number>, v: number) => p[v * 3] > lo[0] && p[v * 3] < hi[0] && p[v * 3 + 1] > lo[1] && p[v * 3 + 1] < hi[1] && p[v * 3 + 2] > lo[2] && p[v * 3 + 2] < hi[2];
    const there = cover.map((c, i) => {
      const p = pos[i] ?? c.pos, idx: number[] = [];
      for (let t = 0; t < c.idx.length; t += 3) if (near(p, c.idx[t]) || near(p, c.idx[t + 1]) || near(p, c.idx[t + 2])) idx.push(c.idx[t], c.idx[t + 1], c.idx[t + 2]);
      return { ...c, pos: p, idx };
    });
    states.push({ field: new Field(there, CELL), pos, lo, hi });
  });
  const covered = findCovered(field, cover, REACH, [0.01 * K, 0.035 * K], fine, states);
  let hiddenCount = 0;
  for (const h of covered.hidden) for (let i = 0; i < h.length; i++) hiddenCount += h[i];

  // 2. thin to the budget, or to what may be lost
  const painted = (p: GamePiece) => (p.material.vertexColors ? (p.geometry.getAttribute('color')?.array as ArrayLike<number> | undefined) : undefined);
  const thinned = thin(
    used.map((p, i) => ({ pos: arr(p, 'position'), si: arr(p, 'skinIndex'), sw: arr(p, 'skinWeight'), idx: cover[i].idx, grids: p.sink.grids, hidden: covered.hidden[i], care: p.key === 'body_head' ? 2.5 : p.key === 'body_eye' ? 4 : target && FACE_WEAR.test(p.key) ? 3 : 1, col: painted(p), shapes: shapes && shapes[i].filter((o) => o !== null) })),
    target,
    0.1 * K,
    opts.tolerance * K,
    isFinite(opts.tolerance) ? 0.01 * K : 0,
  );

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
  const tuck = cover.map((c, i) => {
    const down = new Float32Array(c.pos.length / 3), far = covered.gap[i], by = covered.by[i], at = covered.at[i], { kept, seen, rim } = marks[i];
    if (!coarse || !c.solid) return down;
    const p = c.pos, n = c.nor;
    for (let v = 0; v < down.length; v++) {
      if (!kept[v] || by[v] < 0 || (seen[v] && !rim[v])) continue;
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
  const lift = coarse ? settle(cover.map((c, i) => ({ ...c, idx: thinned.idx[i] })), field, covered.over, CELL, 0.002 * K, 0.012 * K, tuck) : tuck;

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

  // what is left of each piece carries the shade and the facing of what went
  const look = used.map((p, i) => spread(painted(p), cover[i].nor, cover[i].pos, p.sink.grids, marks[i].kept, marks[i].seen));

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
              input.tiles.push({ key, data: map.image.data as Uint8Array, size: map.image.width, extU: 0, extV: 0, ...look });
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
  const F = Math.round(A * (A <= 256 ? 0.5 : 0.3125));
  const E = Math.round(A / 16);
  const MAG = 1;
  const tiles = new Map<string, { data: Uint8Array; size: number; ext: number; area: number }>();
  const tileOf = (p: GamePiece): string | null => {
    const map = p.material.map as DataTexture | null;
    if (!map || p.sink.uniqueUV || !map.image?.data) return null;
    const key = map.name || map.uuid;
    if (!tiles.has(key)) tiles.set(key, { data: map.image.data as Uint8Array, size: map.image.width, ext: 0, area: 0 });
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
      for (let i = 0; i < t.data.length; i += 4) sum += Math.pow(t.data[i] / 255, 2.2);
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

  // 4. weld
  const fewer = opts.bones === 'few';
  const _w = new Float32Array(BONE_COUNT), _b = [0, 0, 0, 0], _q = [0, 0, 0, 0];
  const out = { pos: [] as number[], nor: [] as number[], uv: [] as number[], col: [] as number[], si: [] as number[], sw: [] as number[], idx: [] as number[], ink: [] as number[], shape: FACE_SHAPES.map(() => [] as number[]) };
  // which surface a vertex belongs to, for `InkRenderer`: it draws a line where two meet, as between the
  // meshes of the full build. Skin and face are one; 128 marks what has its lines painted on already
  const surfaces = new Map<string, number>();
  const surface = (key: string): number => {
    const name = key === 'body_head' ? 'body_skin' : key;
    let id = surfaces.get(name);
    if (id === undefined) surfaces.set(name, (id = surfaces.size % 126));
    return id + (key === 'body_head' || key === 'body_ear' || key === 'body_earIn' ? 128 : 0);
  };
  const glass = { pos: [] as number[], nor: [] as number[], col: [] as number[], si: [] as number[], sw: [] as number[], idx: [] as number[], shape: FACE_SHAPES.map(() => [] as number[]) };
  used.forEach((p, i) => {
    const ix = thinned.idx[i];
    if (!ix.length) return;
    const pos = arr(p, 'position'), nor = arr(p, 'normal'), uv = arr(p, 'uv'), si = arr(p, 'skinIndex'), sw = arr(p, 'skinWeight');
    const col = look[i].col, facing = look[i].nor;
    const tint = p.material.color;
    const isGlass = p.material.transparent;
    const inkId = isGlass ? 0 : surface(p.key);
    const o = isGlass ? glass : out;
    const at = new Map<number, number>();
    const at2 = sharp?.where[i] ?? null;
    const block: Rect | null = at2 ? (at2.kind === 'tile' ? sharp!.tile : at2.kind === 'square' ? sharp!.square : sharp!.plain).get(at2.key)! : null;
    const stripKey = isGlass || sharp ? null : tileOf(p);
    const strip = stripKey ? (stripOf.get(stripKey) ?? null) : null;
    // metal is darker than its colour where nothing bright is mirrored in it; this build has one matte material
    const grey = sharp ? 1 : (stripKey && !strip ? flat.get(stripKey)! : 1) * (1 - 0.4 * p.material.metalness);
    const sq = !sharp && !isGlass && p.sink.uniqueUV && (p.material.map as DataTexture | null)?.image?.data ? square(p, p.key === 'body_head' ? F : E) : null;
    const tiled = at2?.kind === 'tile';
    for (let k = 0; k < ix.length; k += 3) {
      // a triangle sits in the band from the tile line under its lowest corner; in a block, both ways
      let shift = 0, down = 0;
      if (strip || tiled) shift = Math.floor(Math.min(uv[ix[k] * 2], uv[ix[k + 1] * 2], uv[ix[k + 2] * 2]) / MAG + 1e-6);
      if (tiled) down = Math.floor(Math.min(uv[ix[k] * 2 + 1], uv[ix[k + 1] * 2 + 1], uv[ix[k + 2] * 2 + 1]) + 1e-6);
      for (let c = 0; c < 3; c++) {
        const v = ix[k + c];
        const key = tiled ? (v * 64 + (((shift % 64) + 64) % 64)) * 64 + (((down % 64) + 64) % 64) : v * 64 + ((shift % 64) + 64) % 64;
        let n = at.get(key);
        if (n === undefined) {
          n = o.pos.length / 3;
          at.set(key, n);
          const up = lift[i][v];
          o.pos.push(pos[v * 3] + nor[v * 3] * up, pos[v * 3 + 1] + nor[v * 3 + 1] * up, pos[v * 3 + 2] + nor[v * 3 + 2] * up);
          o.nor.push(facing[v * 3], facing[v * 3 + 1], facing[v * 3 + 2]);
          if (shapes) shapes[i].forEach((sh, s) => o.shape[s].push(sh ? sh[v * 3] : 0, sh ? sh[v * 3 + 1] : 0, sh ? sh[v * 3 + 2] : 0));
          const r0 = col ? col[v * 3] : 1, g0 = col ? col[v * 3 + 1] : 1, b0 = col ? col[v * 3 + 2] : 1;
          o.col.push(r0 * tint.r * grey, g0 * tint.g * grey, b0 * tint.b * grey);
          if (isGlass) o.col.push(p.material.opacity);
          // weights go out as bytes that add up to 255 exactly
          let sum = 0;
          for (let b = 0; b < 4; b++) {
            const bone = fewer ? FEWER[si[v * 4 + b]] : si[v * 4 + b];
            _w[bone] += sw[v * 4 + b];
            sum += sw[v * 4 + b];
            _b[b] = bone;
          }
          let left = 255, most = 0;
          for (let b = 0; b < 4; b++) {
            const w = Math.floor((_w[_b[b]] / (sum || 1)) * 255);
            _w[_b[b]] = 0;
            _q[b] = w;
            left -= w;
            if (w > _q[most]) most = b;
          }
          _q[most] += left;
          for (let b = 0; b < 4; b++) {
            o.si.push(_q[b] ? _b[b] : 0);
            o.sw.push(_q[b]);
          }
          if (!isGlass) {
            out.ink.push(inkId);
            if (block && tiled) out.uv.push((block.x + Math.min(block.w - 0.5, (uv[v * 2] - shift) * r)) / A, (block.y + Math.min(block.h - 0.5, (uv[v * 2 + 1] - down) * r)) / A);
            else if (block && at2!.kind === 'square') out.uv.push((block.x + uv[v * 2] * at2!.side) / A, (block.y + uv[v * 2 + 1] * at2!.side) / A);
            else if (block) out.uv.push((block.x + block.w / 2) / A, (block.y + block.h / 2) / A);
            else if (strip) {
              const tu = Math.min(strip.deep - 0.01, uv[v * 2] / MAG - shift);
              out.uv.push((uv[v * 2 + 1] / MAG) * r / A, (strip.y + tu * r) / A);
            } else if (sq) out.uv.push((sq.x + uv[v * 2] * sq.side) / A, (sq.y + uv[v * 2 + 1] * sq.side) / A);
            else out.uv.push(whiteU, whiteV);
          }
        }
        o.idx.push(n);
      }
    }
  });

  const arrays = (o: typeof glass & { ink?: number[] }, uv: number[] | null, alpha: boolean): GameArrays => {
    const nv = o.pos.length / 3;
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
      // a shape that moves nothing of this mesh is not there
      shapes: Object.fromEntries(FACE_SHAPES.flatMap((n, s) => (o.shape[s].some((x) => x !== 0) ? [[n, new Float32Array(o.shape[s])]] : []))),
    };
  };
  return {
    K,
    opaque: arrays(out, out.uv, false),
    glass: glass.idx.length ? arrays(glass, null, true) : null,
    atlas: px,
    side: A,
    sharp: !!sharp,
    made: sharp?.made ?? null,
    glow: sharp?.glow ?? null,
    small: sharp?.side ?? 0,
    stats: { triangles: (out.idx.length + glass.idx.length) / 3, from, hidden: hiddenCount, worst: thinned.worst, tile: Math.round(r) },
  };
}

/** Every buffer of a game build, to hand it to another thread without copying. */
export function gameBuffers(d: GameData): ArrayBuffer[] {
  const out = new Set<ArrayBuffer>();
  const all: unknown[] = [d.atlas, d.made, d.glow];
  for (const m of [d.opaque, d.glass]) if (m) all.push(...Object.values(m), ...Object.values(m.shapes));
  for (const a of all) if (ArrayBuffer.isView(a)) out.add(a.buffer as ArrayBuffer);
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
    g.setAttribute('skinIndex', new BufferAttribute(a.skinIndex, 4));
    g.setAttribute('skinWeight', new BufferAttribute(a.skinWeight, 4, true));
    g.setIndex(new BufferAttribute(a.index, 1));
    const shaped = FACE_SHAPES.filter((n) => a.shapes[n]);
    if (shaped.length) {
      g.morphAttributes.position = shaped.map((n) => Object.assign(new BufferAttribute(a.shapes[n]!, 3), { name: n }));
      g.morphTargetsRelative = true;
    }
    g.boundingSphere = new Sphere(new Vector3(0, 1 * d.K, 0), 2.5 * d.K);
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
  if (d.glow) {
    material.emissiveMap = small(d.glow, 'flexoid_glow', true);
    material.emissive.set(0xffffff);
    material.emissiveIntensity = GLOW;
  }
  const glass: GameMesh | null = d.glass && {
    geometry: geometry(d.glass),
    material: new MeshStandardMaterial({ name: 'flexoid_game_glass', vertexColors: true, transparent: true, depthWrite: false, roughness: 0.12, metalness: 0.1, side: DoubleSide }),
  };
  return { opaque: { geometry: geometry(d.opaque), material }, glass, stats: d.stats };
}
