import { BufferAttribute, BufferGeometry, ClampToEdgeWrapping, DataTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, RepeatWrapping, RGBAFormat, Sphere, SRGBColorSpace, UnsignedByteType, Vector3 } from 'three';
import { BONE_COUNT, BONE_INDEX, BONE_NAMES, BoneName } from '../core/bones';
import { Sink } from '../core/builder';
import { CoverMesh, Field, findCovered, lyingOn, settle } from './hidden';
import { thin } from './simplify';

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
  /** Triangle budget for the whole figure. Default 8000; 5000 still reads at game distance. */
  triangles?: number;
  /** Side of the texture in pixels: 256, 512 or 1024 (default). */
  atlas?: number;
  /**
   * 'few' hangs the ring and little fingers on the middle finger's bones and the
   * last joint of every finger on the joint before it. The figure keeps its
   * skeleton, but 22 bones (26 with no cape worn) carry no vertex any more, and
   * `exportGLB` leaves those and their animation tracks out: 34 bones instead of
   * 56. Default 'all'.
   */
  bones?: 'all' | 'few';
  /** Mesh density the parts are drawn at before thinning. Default 0.5. */
  detail?: number;
  /**
   * Keep the lines that parts draw on their surfaces as geometry (a check, laces,
   * stitches; never the ink channel). They cost triangles and are finer than a
   * pixel at game distance, so the default leaves them out.
   */
  lines?: boolean;
}

/** One colour channel of the ordinary build, as `Flexoid.rebuild` hands it over. */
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
  /** Triangles drawn, triangles of the build it was made from, and those left out as hidden. */
  stats: { triangles: number; from: number; hidden: number; worst: number };
}

const CAPE = [BONE_INDEX.Cape1, BONE_INDEX.Cape2, BONE_INDEX.Cape3, BONE_INDEX.Cape4];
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
 * from end to end: it takes the shade most of them had where they could be
 * seen (the median; the mean makes it grey). Left with its own normal, the
 * same sleeve is lit as the two rims that turn in under the cuffs: it takes
 * the mean normal of the rows it stands for, along its own column, so a tube
 * stays round and its seam stays closed.
 */
function spread(col: ArrayLike<number> | undefined, nor: ArrayLike<number>, grids: number[], kept: Uint8Array, seen: Uint8Array): { col: Float32Array | null; nor: Float32Array } {
  const out = { col: col ? Float32Array.from(col) : null, nor: Float32Array.from(nor) };
  const box: number[] = [];
  const light = (u: number) => col![u * 3] + col![u * 3 + 1] + col![u * 3 + 2];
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
        for (let i = r0; i <= r1; i++) {
          const u = base + i * C + c;
          if (!seen[u]) continue;
          x += nor[u * 3];
          y += nor[u * 3 + 1];
          z += nor[u * 3 + 2];
        }
        const l = Math.hypot(x, y, z);
        if (l > 0.2) out.nor.set([x / l, y / l, z / l], v * 3);
        if (!col) continue;
        box.length = 0;
        for (let i = r0; i <= r1; i++) for (let j = c0; j <= c1; j++) if (seen[base + i * C + j]) box.push(base + i * C + j);
        if (box.length < 3) continue;
        const u = box.sort((p, q) => light(p) - light(q))[box.length >> 1];
        out.col!.set([col[u * 3], col[u * 3 + 1], col[u * 3 + 2]], v * 3);
      }
  }
  return out;
}

export function bakeGame(pieces: GamePiece[], K: number, opts: GameOptions = {}): GameBuild {
  const A = opts.atlas ?? 1024;
  const target = opts.triangles ?? 8000;
  const used = pieces.filter((p) => !p.ink && p.geometry.index && p.geometry.index.count);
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
  const CELL = 0.0225 * K;
  const field = new Field(cover, CELL);
  // lines drawn on a surface (seams, a check, stitches) are finer than this build's triangles: they go
  const fine = opts.lines ? new Set<number>() : lyingOn(field, cover, lines, 0.006 * K);
  const covered = findCovered(field, cover, 0.03 * K, [0.01 * K, 0.035 * K], fine);
  let hiddenCount = 0;
  for (const h of covered.hidden) for (let i = 0; i < h.length; i++) hiddenCount += h[i];

  // 2. thin to the budget
  const thinned = thin(
    used.map((p, i) => ({ pos: arr(p, 'position'), si: arr(p, 'skinIndex'), sw: arr(p, 'skinWeight'), idx: cover[i].idx, grids: p.sink.grids, hidden: covered.hidden[i], care: p.key === 'body_head' ? 2.5 : p.key === 'body_eye' ? 4 : 1 })),
    target,
    0.1 * K,
  );

  // layers that have become coarse polygons are lifted clear of each other
  const lift = settle(cover.map((c, i) => ({ ...c, idx: thinned.idx[i] })), field, covered.over, CELL, 0.002 * K, 0.012 * K);

  // what is left of each piece carries the shade and the facing of what went
  const look = used.map((p, i) => {
    // a material that is not painted ignores the colours its geometry carries
    const col = p.material.vertexColors ? (p.geometry.getAttribute('color')?.array as ArrayLike<number> | undefined) : undefined;
    const nv = cover[i].pos.length / 3, kept = new Uint8Array(nv), seen = new Uint8Array(nv);
    for (const v of thinned.idx[i]) kept[v] = 1;
    const ix = cover[i].idx, hid = covered.hidden[i];
    for (let t = 0; t < ix.length; t += 3) if (!hid[t / 3]) seen[ix[t]] = seen[ix[t + 1]] = seen[ix[t + 2]] = 1;
    return spread(col, cover[i].nor, p.sink.grids, kept, seen);
  });

  // 3. the atlas: bands of tiles, then the face, the eye and a white patch
  const G = A >= 1024 ? 4 : 2;
  const F = Math.round(A * 0.3125);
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
    if (p.material.transparent) return;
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
  const r = A / across;
  const px = new Uint8Array(A * A * 4).fill(255);
  // unused ground in a mid tone, so coarse mips do not pull the bands towards white
  for (let i = 0; i < px.length; i += 4) px[i] = px[i + 1] = px[i + 2] = 200;
  let y = 0;
  for (const s of strips) {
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
  for (let j = 0; j < WHITE + 2 * G; j++) for (let i2 = 0; i2 < WHITE + 2 * G; i2++) {
    const o = ((wy + j) * A + wx + i2) * 4;
    px[o] = px[o + 1] = px[o + 2] = 255;
  }
  const whiteU = (wx + G + WHITE / 2) / A, whiteV = (wy + G + WHITE / 2) / A;

  // 4. weld
  const fewer = opts.bones === 'few';
  const _w = new Float32Array(BONE_COUNT), _b = [0, 0, 0, 0], _q = [0, 0, 0, 0];
  const out = { pos: [] as number[], nor: [] as number[], uv: [] as number[], col: [] as number[], si: [] as number[], sw: [] as number[], idx: [] as number[] };
  const glass = { pos: [] as number[], nor: [] as number[], col: [] as number[], si: [] as number[], sw: [] as number[], idx: [] as number[] };
  used.forEach((p, i) => {
    const ix = thinned.idx[i];
    if (!ix.length) return;
    const pos = arr(p, 'position'), nor = arr(p, 'normal'), uv = arr(p, 'uv'), si = arr(p, 'skinIndex'), sw = arr(p, 'skinWeight');
    const col = look[i].col, facing = look[i].nor;
    const tint = p.material.color;
    const isGlass = p.material.transparent;
    const o = isGlass ? glass : out;
    const at = new Map<number, number>();
    const stripKey = isGlass ? null : tileOf(p);
    const strip = stripKey ? (stripOf.get(stripKey) ?? null) : null;
    // metal is darker than its colour where nothing bright is mirrored in it; this build has one matte material
    const grey = (stripKey && !strip ? flat.get(stripKey)! : 1) * (1 - 0.4 * p.material.metalness);
    const sq = !isGlass && p.sink.uniqueUV && (p.material.map as DataTexture | null)?.image?.data ? square(p, p.key === 'body_head' ? F : E) : null;
    for (let k = 0; k < ix.length; k += 3) {
      // a triangle sits in the band from the tile line under its lowest corner
      let shift = 0;
      if (strip) shift = Math.floor(Math.min(uv[ix[k] * 2], uv[ix[k + 1] * 2], uv[ix[k + 2] * 2]) / MAG + 1e-6);
      for (let c = 0; c < 3; c++) {
        const v = ix[k + c];
        const key = v * 64 + ((shift % 64) + 64) % 64;
        let n = at.get(key);
        if (n === undefined) {
          n = o.pos.length / 3;
          at.set(key, n);
          const up = lift[i][v];
          o.pos.push(pos[v * 3] + nor[v * 3] * up, pos[v * 3 + 1] + nor[v * 3 + 1] * up, pos[v * 3 + 2] + nor[v * 3 + 2] * up);
          o.nor.push(facing[v * 3], facing[v * 3 + 1], facing[v * 3 + 2]);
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
            if (strip) {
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

  const atlas = new DataTexture(px, A, A, RGBAFormat, UnsignedByteType);
  atlas.name = 'flexoid_atlas';
  atlas.wrapS = RepeatWrapping;
  atlas.wrapT = ClampToEdgeWrapping;
  atlas.magFilter = LinearFilter;
  atlas.minFilter = LinearMipmapLinearFilter;
  atlas.generateMipmaps = true;
  atlas.anisotropy = 4;
  atlas.colorSpace = SRGBColorSpace;
  atlas.needsUpdate = true;

  const geometry = (o: typeof glass, uv: number[] | null, alpha: boolean): BufferGeometry => {
    const g = new BufferGeometry();
    const nv = o.pos.length / 3;
    g.setAttribute('position', new BufferAttribute(new Float32Array(o.pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(o.nor), 3));
    if (uv) g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
    // colours carry the tint as well as the shading now, and dark cloth needs the finer steps of 16 bits
    const n = alpha ? 4 : 3;
    const col = new Uint16Array(nv * n);
    for (let i = 0; i < col.length; i++) col[i] = Math.max(0, Math.min(65535, Math.round(o.col[i] * 65535)));
    g.setAttribute('color', new BufferAttribute(col, n, true));
    // bytes are enough for a bone and a weight, and every glTF reader takes them
    g.setAttribute('skinIndex', new BufferAttribute(new Uint8Array(o.si), 4));
    g.setAttribute('skinWeight', new BufferAttribute(new Uint8Array(o.sw), 4, true));
    g.setIndex(new BufferAttribute(nv > 65535 ? new Uint32Array(o.idx) : new Uint16Array(o.idx), 1));
    g.boundingSphere = new Sphere(new Vector3(0, 1 * K, 0), 2.5 * K);
    return g;
  };
  const opaque: GameMesh = {
    geometry: geometry(out as unknown as typeof glass, out.uv, false),
    material: new MeshStandardMaterial({ name: 'flexoid_game', map: atlas, vertexColors: true, roughness: 0.9, metalness: 0, side: DoubleSide }),
  };
  const glassMesh: GameMesh | null = glass.idx.length
    ? {
        geometry: geometry(glass, null, true),
        material: new MeshStandardMaterial({ name: 'flexoid_game_glass', vertexColors: true, transparent: true, depthWrite: false, roughness: 0.12, metalness: 0.1, side: DoubleSide }),
      }
    : null;
  return { opaque, glass: glassMesh, stats: { triangles: (out.idx.length + glass.idx.length) / 3, from, hidden: hiddenCount, worst: thinned.worst } };
}
