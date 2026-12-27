import { BufferAttribute, BufferGeometry, Color, DataTexture } from 'three';
import type { HeadGrid } from '../body/head';
import { BONE_NAMES, type BoneName } from '../core/bones';
import { chance, clamp, hyp, lerp, saturate, smoothstep as ss } from '../core/math';
import type { GamePiece } from '../game/bake';
import { apart as differ, type CoverMesh, Covers, Field, Lying, PAIR, settle, TOUCH } from '../game/hidden';
import { Cutter } from './cut';
import { shaped, told } from './paint';
import { split } from './split';
import { foldAt, folds as foldsOf, shade } from '../parts/folds';

/**
 * The faceted look: a figure of flat triangles big enough to be seen, each in a tone of its own. It is cut out of the
 * same pieces every other look is drawn with (`Cutter`), so whatever the library can make comes out in it; here is how big
 * a triangle is where, what is too fine to be one, and what colour each gets.
 */
export interface Facets {
  piece: GamePiece;
  /** Its mesh as it was cut from, with corners enough. */
  geometry: BufferGeometry;
  /** Three corners for each triangle, by the vertices of that mesh. */
  tri: number[];
  /** Where those vertices are now, and three numbers for each triangle: what its material's colour is multiplied by. */
  pos: Float32Array;
  tone: Float32Array;
  /** For each triangle, how much light of its own it gives, as a share of its colour; null where none does. */
  glow: Float32Array | null;
  /** How much paint shows on it (`MUCH`). */
  paint: number;
  /** 1 for each that was drawn as it is (`Sink.planes`), if any was. */
  planes?: Uint8Array;
  /** Which way each triangle faces, as the light is to find it: nearer the smooth form it stands for than its own flat side. */
  faces: Float32Array;
}
/** The face the pieces are of, and the colours it is painted in, which are in no material. */
export interface FacetFace {
  grid: HeadGrid;
  skin: string;
  eyes: string;
  mouth: string;
}

/** What a bone's flesh is, for how big its triangles are. */
const enum At { body, head, hand, foot }
const AT = BONE_NAMES.map((n: BoneName) => (n === 'Head' ? At.head : /(Thumb|Index|Middle|Ring|Little|Hand$)/.test(n) ? At.hand : /(Foot|Toes)$/.test(n) ? At.foot : At.body));
/**
 * How long an edge wants to be, by what a thing is made of and where it is (body, head, hand, foot), in metres on a
 * figure of reference size. Edges shorter than this are drawn together, so most of what stays is a quarter longer.
 */
const EDGE: Record<string, [number, number, number, number]> = {
  skin: [0.062, 0.02, 0.0205, 0.032],
  hair: [0.034, 0.026, 0.026, 0.026],
  leather: [0.05, 0.032, 0.02, 0.031],
  metal: [0.042, 0.032, 0.018, 0.032],
  cloth: [0.084, 0.038, 0.022, 0.034],
};
const BEARD: typeof EDGE.hair = [0.022, 0.0185, 0.022, 0.022], THING: typeof BEARD = [0.033, 0.033, 0.033, 0.033];
const like = (kind: string): string => (kind === 'skin' || kind === 'eye' ? 'skin' : kind === 'hair' || kind === 'fur' ? 'hair' : kind === 'metal' || kind === 'mail' || kind === 'glass' || kind === 'plastic' || kind === 'glow' ? 'metal' : kind === 'leather' || kind === 'rubber' ? 'leather' : 'cloth');
/** How far a tone lies off its colour, lighter or darker, and warmer or colder. */
const TONE: Record<string, [number, number]> = { skin: [0.2, 0.05], hair: [0.46, 0.07], leather: [0.46, 0.12], metal: [0.5, 0.04], cloth: [0.36, 0.1] };
/** How far a corner stands out of the smooth form or in, for the light to find one triangle and not the next (metres). */
const CRUMPLE: Record<string, number> = { skin: 0, hair: 0.004, leather: 0.006, metal: 0, cloth: 0.006 };

/** How much of the smooth form there is in that. Neighbours differ gently so, and a fold is light on one side and dark on the other as it was. */
const SOFT = 0.6;
/** And how far each is turned to the light by chance, on what lies in folds and wrinkles. */
const TILT: Record<string, number> = { hair: 0.16, leather: 0.18, metal: 0.1, cloth: 0.12 };
const PAINT: Record<string, number> = { skin: 1, hair: 3, leather: 3, metal: 2, cloth: 3 };

/** How light a triangle of cloth is by its fold and by chance: what both darken is no darker than this makes it, or it would be black, on dark cloth, beside one that is light. */
const soft = (t: number): number => (t < 0.8 ? 0.8 * Math.pow(t / 0.8, 0.35) : t);
/** Of the hair of a head the locks are what is seen: less of what sets one triangle apart from the next. */
const calm = (p: GamePiece): number => (p.key.startsWith('hair') ? 0.5 : 1);

/** A sash, a hem, a belt: how long an edge may be on cloth so broad, for it to be of many triangles as the cloth beside it is. A strap has room for one, and is a row of them, light and dark; what is narrower still is a cord. */
const sash = (broad: number): number => (broad < 0.013 ? 1 : broad < 0.035 ? 0.036 : Math.max(0.034, 0.5 * broad));
/** What is carried, by how broad it is: a blade is a row of small ones, a shield is of bigger. */
const carried = (b: number): number => clamp(0.2 * b, THING[At.body], 0.05);
/** How broad a piece is: neither its length nor its thickness. */
function broadness(p: GamePiece): number {
  const pos = p.geometry.getAttribute('position').array, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i++) (lo[i % 3] = Math.min(lo[i % 3], pos[i])), (hi[i % 3] = Math.max(hi[i % 3], pos[i]));
  return hi.map((x, q) => x - lo[q]).sort((a, b) => a - b)[1];
}
/** How long an edge is on cloth that hangs: a fold is of a few triangles beside each other. */
const FOLD = 0.06;
/** Of a triangle, how light the folds it hangs in have it, by its middle. `ends` and `share`: of the corners that were made, between which two and where. */
function falling(p: GamePiece, count: number, ends: number[], share: number[]): ((a: number, b: number, c: number) => number) | null {
  const { folds, among } = p.sink;
  if (!folds.length) return null;
  const at = new Float32Array(count * 3), of = new Int8Array(count).fill(-1), old = count - share.length;
  for (let i = 0; i < folds.length; i += 4) for (let v = folds[i]; v < folds[i + 1]; v++) { of[v] = i / 4; for (let q = 0; q < 3; q++) at[v * 3 + q] = among[v * 3 + q]; }
  for (let i = 0; i < share.length; i++) { const [u, w] = [ends[i * 2], ends[i * 2 + 1]]; of[old + i] = of[u]; for (let q = 0; q < 3; q++) at[(old + i) * 3 + q] = lerp(at[u * 3 + q], at[w * 3 + q], share[i]); }
  return (a, b, c) => {
    if (of[a] < 0 || of[b] !== of[a] || of[c] !== of[a]) return 1;
    const n = folds[of[a] * 4 + 2], round = !!folds[of[a] * 4 + 3], x = at[a * 3], near = (v: number) => at[v * 3] - (round ? n * Math.round((at[v * 3] - x) / n) : 0);
    return shade(foldAt(foldsOf(n, round), (x + near(b) + near(c)) / 3, (at[a * 3 + 1] + at[b * 3 + 1] + at[c * 3 + 1]) / 3), (at[a * 3 + 2] + at[b * 3 + 2] + at[c * 3 + 2]) / 3);
  };
}
/** By corner of hair: which way it runs there, which is down the rows. */
function running(p: GamePiece, count: number, made: ArrayLike<number>): Float32Array | null {
  const g = p.sink.grids, pos = p.geometry.getAttribute('position').array;
  if (!p.key.startsWith('hair')) return null;
  const out = new Float32Array(count * 3);
  for (let k = 0; k < g.length; k += 3) {
    const base = g[k], R = g[k + 1], C = g[k + 2];
    for (let v = base; v < base + R * C; v++) {
      const r = Math.floor((v - base) / C), a = (r ? v - C : v) * 3, b = (r < R - 1 ? v + C : v) * 3, x = pos[b] - pos[a], y = pos[b + 1] - pos[a + 1], z = pos[b + 2] - pos[a + 2], l = hyp(x, y, z);
      if (l > 1e-6) (out[v * 3] = x / l), (out[v * 3 + 1] = y / l), (out[v * 3 + 2] = z / l);
    }
  }
  for (let k = 0, at = count - made.length; k < made.length; k++, at++) for (let q = 0; q < 3; q++) out[at * 3 + q] = out[made[k] * 3 + q];
  return out;
}
/** Every grid of a piece: its first corner, how many it has, and how broad it is, across its narrow way and its long one; and whether that is down its rows, as a sash's end hangs and a hem does not. */
function grids(p: GamePiece): [number, number, number, number, boolean][] {
  const g = p.sink.grids, pos = p.geometry.getAttribute('position').array, out: [number, number, number, number, boolean][] = [];
  for (let k = 0; k < g.length; k += 3) {
    const base = g[k], R = g[k + 1], C = g[k + 2];
    const across = (n: number, m: number, a: number, b: number): number => {
      let wide = 0;
      for (let r = 0; r < n; r++) {
        let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
        for (let c = 0; c < m; c++) {
          const v = (base + r * a + c * b) * 3;
          x0 = Math.min(x0, pos[v]); x1 = Math.max(x1, pos[v]);
          y0 = Math.min(y0, pos[v + 1]); y1 = Math.max(y1, pos[v + 1]);
          z0 = Math.min(z0, pos[v + 2]); z1 = Math.max(z1, pos[v + 2]);
        }
        wide = Math.max(wide, hyp(x1 - x0, y1 - y0, z1 - z0));
      }
      return wide;
    };
    const wide = across(R, C, C, 1), long = across(C, R, 1, C);
    out.push([base, R * C, Math.min(wide, long), Math.max(wide, long), long > wide]);
  }
  return out;
}

/** Smooth noise about 0, from -1 to 1, in cells `h` wide: what is at the corners of a cell is kept for the next that is asked, which is mostly in it too. */
function noises(h: number, n: number): (x: number, y: number, z: number) => number {
  const at = new Float64Array(8);
  let cx = NaN, cy = NaN, cz = NaN;
  return (x, y, z) => {
    const X = Math.floor(x / h), Y = Math.floor(y / h), Z = Math.floor(z / h), fx = x / h - X, fy = y / h - Y, fz = z / h - Z;
    if (X !== cx || Y !== cy || Z !== cz) {
      (cx = X), (cy = Y), (cz = Z);
      for (let i = 0; i < 8; i++) at[i] = chance(X + (i & 1), Y + ((i >> 1) & 1), Z + (i >> 2), n);
    }
    let sum = 0;
    for (let i = 0; i < 8; i++) sum += (i & 1 ? fx : 1 - fx) * (i & 2 ? fy : 1 - fy) * (i & 4 ? fz : 1 - fz) * at[i];
    return 2 * sum - 1;
  };
}

/** What is fine enough as it is. */
const WHOLE = /^(body|hair|beard|ears)_/;

/** A piece made ready to be cut: what of it is the same however big its triangles are to be. */
interface Ready {
  p: GamePiece;
  /** Its mesh with corners enough, and of those that were made after which one, between which two and where (`split`). */
  geometry: BufferGeometry;
  from: number[];
  ends: number[];
  share: number[];
  cloth: boolean;
  drawn: boolean;
  ways: ReturnType<typeof grids>;
  pos: ArrayLike<number>;
  nor: ArrayLike<number>;
  /** By corner: how broad what it is of is, across its narrow way. */
  broad: Float32Array;
  /** By corner: how long an edge is to be, before it is known what lies over it; and what of a face says that for itself, and how far the surface may come away there. */
  size: Float64Array;
  own: Float32Array;
  give: Float32Array;
  falls: ReturnType<typeof falling>;
  pin: Uint8Array;
  /** By corner: what was drawn as it is to be. */
  plane: Int32Array | null;
  /** The triangles that are cut, and of each the region and the piece it is of. */
  idx: number[];
  region: number[];
  piece: number[];
  sums: Float64Array;
  cutter: Cutter | null;
  /** What rays have found, by corner, or -1: the cloth of another garment close over it; whether cloth that hangs is over it, or any, near; and by corner and cloth whether it stands out of that. */
  hung: Int32Array;
  swings: Int8Array;
  near: Int8Array;
  poked: Map<number, boolean>;
  /** And what follows from what covers it, for as long as that is the same (`turn`): by corner whether it lies under another surface and which garment's cloth that is, what is seen of it, and how fine it is. */
  turn: number;
  below: Uint8Array;
  seen: Uint8Array;
  clad: Uint16Array;
  edge: Float32Array;
  off: Float32Array;
  sides: Sides | null;
}
/**
 * Pieces that are cut together, as often as it is asked: for each level of a figure, and again where one came out with
 * more triangles than it may have. What is the same however big the triangles are to be (what lies on what, how big one
 * is to be where, the mesh and the first cut of it) is found once, and each cut goes on from the one before.
 * The pieces are somebody else's, and are not to change for as long as this is asked.
 */
export class Cuttings {
  private of: Ready[] = [];
  private meshes: CoverMesh[] = [];
  private field: Field;
  /** Pieces that are thin enough to be left out some time: how narrow each is, or how big (`Sink.small`). */
  private thin: { id: number; narrow: number; brow: boolean; stroke: boolean }[] = [];
  private small: [number, number][] = [];
  private bands = new Set<number>();
  /** Pieces that are no more than a button; and those of which any hangs free of the body, by piece. */
  private dots = new Set<number>();
  private free: Uint8Array;
  private skin = [1, 1, 1];
  private lip = [1, 1, 1];
  private covers: Covers;
  private lying: Lying;
  /** What hangs free, by itself: far fewer cells to go through, and bigger. */
  private hanging: Field | null = null;
  /** What was cut last: how much bigger the triangles are than close to, and of each piece those that are seen. */
  private coarse = 1;
  private last: { f: Facets; regions: number[]; sums: Float64Array }[] = [];

  /** `who`: the face, null for things alone. `thing`: the pieces are of a thing somebody carries, and not of a body. */
  constructor(pieces: GamePiece[], private K: number, private who: FacetFace | null = null, private thing = false) {
    const { of, meshes, thin, small, bands, dots } = this, none = new Float32Array(0), kins: string[] = [];
    let pieceId = 1;
    for (const p of pieces) {
      // (nails are smaller than the triangles of a finger)
      if (p.ink || p.key === 'body_nail' || !p.geometry.index?.count) continue;
      const stuff = like(p.material.userData.kind as string), whole = p.material.transparent || WHOLE.test(p.key), cloth = !thing && !whole && (stuff === 'cloth' || stuff === 'leather'), ways = grids(p);
      let dense: ReturnType<typeof split> = { geometry: p.geometry, from: [], ends: [], share: [] };
      // (a blade is drawn in as few corners as its form needs, and is to be a row of triangles: metal and what is carried are divided first, as cloth is)
      if (cloth || (!whole && !p.geometry.morphAttributes.position?.length)) {
        const most = thing ? carried(broadness(p) / K) : EDGE[stuff][At.body], each = new Array<number>(p.geometry.getAttribute('position').count).fill(0.5 * most * K);
        for (let k = 0; k < p.sink.planes.length; k += 2) each.fill(Infinity, p.sink.planes[k], p.sink.planes[k] + 3);
        for (const [base, n, narrow] of ways) each.fill(0.5 * (cloth ? Math.min(most, sash(narrow / K)) : Math.min(thing ? carried(narrow / K) : 1, most, Math.max(0.026, (2.6 * narrow) / K))) * K, base, base + n);
        dense = split(p.geometry, each);
      }
      // what is a thing of its own: every grid, with how broad it is across its narrow way
      const arr = (name: string) => dense.geometry.getAttribute(name).array as ArrayLike<number>, pos = arr('position'), nor = arr('normal'), nv = pos.length / 3, piece = new Int32Array(nv).fill(pieceId++), broad = new Float32Array(nv).fill(1), loose = new Uint8Array(nv), g = p.sink.grids;
      for (const [base, n, narrow, long, down] of ways) {
        const id = pieceId++;
        piece.fill(id, base, base + n), broad.fill(narrow, base, base + n);
        if (long < 0.03 * K) dots.add(id);
        if (!down) bands.add(id);
        // (a ring in an ear is thin, and hangs)
        if (!p.key.startsWith('ears_')) thin.push({ id, narrow, brow: p.key === 'body_brow', stroke: !!p.drawn });
      }
      for (let k = 0; k < p.sink.small.length; k += 2) small.push([piece[g[p.sink.small[k] * 3]], p.sink.small[k + 1]]);
      for (let k = 0; k < p.sink.loose.length; k += 2) loose.fill(1, p.sink.loose[k], p.sink.loose[k + 1]);
      dense.from.forEach((v, k, all) => { const at = nv - all.length + k; (piece[at] = piece[v]), (broad[at] = broad[v]), (loose[at] = loose[v]); });
      const slot = p.key.split('_')[0];
      if (!kins.includes(slot)) kins.push(slot);
      meshes.push({ pos, nor, idx: dense.geometry.index!.array, piece, solid: !p.material.transparent, loose, si: arr('skinIndex'), sw: arr('skinWeight'), kin: kins.indexOf(slot) });
      // (brows and lashes lie on the skin, which stays as it is under them)
      of.push({
        p, ...dense, cloth, drawn: p.key === 'body_brow' || p.key === 'body_lash', ways, pos, nor, broad, size: new Float64Array(nv), own: none, give: none, falls: null, pin: new Uint8Array(nv), plane: null, idx: [], region: [], piece: [], sums: new Float64Array(nv * 2), cutter: null,
        hung: new Int32Array(nv).fill(-1), swings: new Int8Array(nv).fill(-1), near: new Int8Array(p.key === 'body_skin' ? nv : 0).fill(-1), poked: new Map(), turn: -1, below: new Uint8Array(nv), seen: new Uint8Array(nv), clad: new Uint16Array(nv), edge: new Float32Array(nv), off: new Float32Array(nv), sides: null,
      });
    }
    if (who) this.paint(who);
    const free = (this.free = new Uint8Array(pieceId)), field = (this.field = new Field(meshes, 0.0225 * K));
    for (const m of meshes) for (let v = 0; v < m.piece.length; v++) if (m.loose![v]) free[m.piece[v]] = 1;
    this.covers = new Covers(field, meshes, 0.03 * K, [0.01 * K, 0.035 * K], 0.06 * K);
    this.lying = new Lying(field, meshes, 0.006 * K);
    if (free.includes(1)) this.hanging = new Field(meshes.map((m) => { const idx: number[] = [], ix = m.idx, l = m.loose!; for (let t = 0; t < ix.length; t += 3) if (l[ix[t]] || l[ix[t + 1]] || l[ix[t + 2]]) idx.push(ix[t], ix[t + 1], ix[t + 2]); return { ...m, loose: null, idx }; }), 0.05 * K);
    of.forEach((r, i) => { if (r.p.key !== 'body_eye' || !who) this.ready(r, i); });
  }
  /** The face in other colours, from the next cut on. */
  paint(who: FacetFace): void {
    this.who = who;
    (this.skin = new Color(who.skin).toArray()), (this.lip = new Color(who.mouth).toArray());
  }
  private face(p: GamePiece): HeadGrid | null { return p.key === 'body_head' ? (this.who?.grid ?? null) : null; }

  /** The rest of what is known of a piece before anything is asked. */
  private ready(r: Ready, i: number): void {
    const { K, thing } = this, { p, pos, nor, broad, cloth, geometry, size, pin, sums } = r, m = this.meshes[i], { si, sw, loose, idx: ix } = m, nv = size.length, face = this.face(p), stuff = like(p.material.userData.kind as string), edge = thing ? THING : p.key.startsWith('beard') ? BEARD : EDGE[stuff];
    const falls = (r.falls = cloth ? falling(p, nv, r.ends, r.share) : null), whole = thing ? broadness(p) / K : 0, bare = p.key === 'body_skin', noise = noises(0.09, i);
    for (let v = 0; v < nv; v++) {
      let s = 0;
      // (skin that goes with the head and is no part of a face or an ear is the neck's)
      for (let k = v * 4; k < v * 4 + 4; k++) s += sw![k] * edge[bare && AT[si![k]] === At.head ? At.body : AT[si![k]]];
      s *= lerp(0.8, 1.2, (noise(pos[v * 3] / K, pos[v * 3 + 1] / K, pos[v * 3 + 2] / K) + 1) / 2);
      if (thing) s *= carried(Math.min(broad[v] / K, whole)) / THING[At.body];
      if (falls && loose![v]) s *= FOLD / EDGE.cloth[At.body];
      size[v] = s;
    }
    const region = new Int32Array(ix.length / 3), { planes } = p.sink, plane = (r.plane = planes.length ? new Int32Array(nv) : null), apart = new Uint8Array(nv);
    for (let k = 0; k < planes.length; k += 2) for (let v = planes[k]; v < planes[k] + 3; v++) (plane![v] = PLANE + k), (pin[v] = 1);
    if (plane) for (let t = 0; t < region.length; t++) region[t] = plane[ix[t * 3]];
    if (face) facePlan(face, K, ix, (r.own = new Float32Array(nv)), (r.give = new Float32Array(nv)), region, apart);
    // the painted shade, over the surface each corner stands for
    const col = p.material.vertexColors ? (geometry.getAttribute('color')?.array as ArrayLike<number> | undefined) : undefined;
    for (let t = 0; t < ix.length; t += 3) {
      const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3;
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
      const area = hyp(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) + 1e-12;
      for (let k = 0; k < 3; k++) { const v = ix[t + k], o = v * 3; (sums[v * 2] += area * (col ? (col[o] + col[o + 1] + col[o + 2]) / 3 : 1)), (sums[v * 2 + 1] += area); }
    }
    // (one side of a face is cut as the other is in a mirror; behind an eye there is nothing to see)
    const half = face ? face.cols >> 1 : 0, vc = face ? face.cols + 1 : 1, side = (v: number) => (v - face!.base) % vc >= half;
    for (let t = 0; t < ix.length; t += 3) if (!face || (region[t / 3] !== EYE && side(ix[t]) && side(ix[t + 1]) && side(ix[t + 2]))) r.idx.push(ix[t], ix[t + 1], ix[t + 2]), r.region.push(region[t / 3]), r.piece.push(m.piece[ix[t]]);
    if (!r.drawn) r.cutter = new Cutter({ pos, idx: r.idx, nor, region: r.region, sums, parts: 2, hangs: loose, si, sw, apart, even: cloth ? Uint8Array.from(broad, (b) => (b < 0.035 * K ? 0 : 1)) : null, runs: running(p, nv, r.from) });
  }

  /** Whether cloth that hangs free of the body is over a corner, within a hand's length and a half; or any cloth, so near. */
  private under(m: CoverMesh, v: number, near = 0): boolean {
    let found = false;
    (near ? this.field : this.hanging)?.cast(m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2], m.nor[v * 3], m.nor[v * 3 + 1], m.nor[v * 3 + 2], (near || 0.28) * this.K, m.piece[v], (_p, _t, behind) => (found = behind));
    return found;
  }
  /** The cloth of another garment that lies close over a corner of cloth that hangs, and goes where that goes: an apron on a skirt. Its mesh and one more, or 0. */
  private overhung(m: CoverMesh, v: number): number {
    const { field, meshes } = this;
    let found = 0;
    field.cast(m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2], m.nor[v * 3], m.nor[v * 3 + 1], m.nor[v * 3 + 2], 0.025 * this.K, m.piece[v], (_p, _t, behind, tri) => {
      const c = field.tri[tri];
      if (behind && field.free[tri / 4] && meshes[c].kin !== m.kin && differ(m, v, meshes[c], field.tri[tri + 1]) < 0.4) found = c + 1;
      return found > 0;
    }, this.free);
    return found;
  }
  /** Whether a corner stands out of that cloth, and by less than a finger's breadth. */
  private pokes(m: CoverMesh, v: number, by: number): boolean {
    const n = (q: number) => m.nor[v * 3 + q], at = (q: number) => m.pos[v * 3 + q] - 0.008 * this.K * n(q), { tri: T } = this.field;
    let found = false;
    this.field.cast(at(0), at(1), at(2), n(0), n(1), n(2), 0.01 * this.K, m.piece[v], (_p, _t, behind, tri) => (found = behind && T[tri] === by - 1));
    return found;
  }

  /** What follows for a mesh from what covers it. */
  private look(i: number): void {
    const { K, covers, meshes, of, dots } = this, r = of[i], m = meshes[i], covered = covers.result;
    if (r.turn === covers.turns[i]) return;
    r.turn = covers.turns[i];
    const { p, pos, broad, below, clad, seen, hung, swings, cloth, falls, poked } = r, ix = m.idx, nv = broad.length, hid = covered.hidden[i], loose = m.loose!;
    seen.fill(0);
    for (let t = 0; t < ix.length; t += 3) if (!hid[t / 3]) seen[ix[t]] = seen[ix[t + 1]] = seen[ix[t + 2]] = 1;
    // what lies under another surface, close; and of that, what is under the cloth of another garment, and which. There an isle of corners that found none over them goes with those round it: one or two, or as many as come through that cloth
    let any = false;
    for (let v = 0; v < nv; v++) {
      if (loose[v] && hung[v] < 0) hung[v] = this.overhung(m, v);
      const by = covered.by[i][v], hangs = loose[v] ? hung[v] : 0, close = covered.layers[i][v] && covered.gap[i][v] < 0.025 * K && !of[by].drawn;
      // (the neck goes in under the skull, which stays: or there is a gap at the back of a bald head)
      below[v] = hangs || (close && !(p.key === 'body_head' && of[by].p.key === 'body_skin')) ? 1 : 0;
      clad[v] = hangs || (close && !loose[v] && meshes[by].kin !== m.kin && of[by].cloth ? by + 1 : 0);
      any ||= clad[v] > 0;
    }
    const poke = (v: number, by: number): boolean => { const k = v * 65536 + by; let is = poked.get(k); if (is === undefined) poked.set(k, (is = this.pokes(m, v, by))); return is; };
    for (const isle of isles(ix, pos, below, clad, 0.1 * K)) if (isle.of.length < 3 || isle.of.every((v) => poke(v, isle.by))) for (const v of isle.of) (below[v] = 1), (clad[v] = isle.by);
    // (of two that touch, the lower comes through the upper once both are cut: well inside the edge of what covers it, it goes, further in where the two swing, and a button goes whole)
    const parts = new Map<number, [number, number]>();
    if (dots.size) for (let v = 0; v < nv; v++) if (dots.has(m.piece[v])) { const n = parts.get(m.piece[v]) ?? [0, 0]; if (clad[v]) n[0]++; n[1]++, parts.set(m.piece[v], n); }
    const deep = any ? inside(ix, pos, Float32Array.from(below, (b, v) => (b ? (loose[v] ? 0.05 : 0.02) * K : 0)), (r.sides ??= sidesOf(ix, nv))) : new Uint8Array(nv), gone = new Uint8Array(nv);
    for (let v = 0; v < nv; v++) { const n = parts.size ? parts.get(m.piece[v]) : undefined; gone[v] = (n ? n[0] > 0.5 * n[1] : clad[v] && deep[v]) ? 1 : 0; }
    // (and with a strip its back, which lies on its own garment)
    if (any) for (let t = 0; t < ix.length; t++) {
      const v = ix[t], w = ix[t % 3 < 2 ? t + 1 : t - 2];
      if (gone[v] === 1 && !clad[w] && below[w] && deep[w]) gone[w] = 2;
      if (gone[w] === 1 && !clad[v] && below[v] && deep[v]) gone[v] = 2;
    }
    for (let v = 0; v < nv; v++) if (gone[v]) seen[v] = 0;
    // (skin in the crease of an arm, half of it further from its sleeve than what is covered lies: shards of it came through. Through a hole in the cloth all of it sees out)
    if (p.key === 'body_skin') {
      const { near } = r, over = (v: number): boolean => { if (near[v] < 0) near[v] = this.under(m, v, 0.12) ? 1 : 0; return near[v] === 1; };
      for (const isle of isles(ix, pos, seen.map((s) => 1 - s), Uint16Array.from(seen, (s) => 1 - s), 0.05 * K)) if (2 * isle.of.filter(over).length >= isle.of.length) for (const v of isle.of) seen[v] = 0;
    }
    if (r.plane) for (let v = 0; v < nv; v++) if (r.plane[v]) seen[v] = 1;
    if (r.drawn) seen.fill(1);
    for (let v = 0; v < nv; v++) {
      const b = broad[v] / K;
      let s = r.size[v];
      // (the legs in a skirt are seen when it swings: they are there, and no finer than that asks for)
      if (this.hanging && !loose[v] && !covered.layers[i][v]) {
        if (swings[v] < 0) swings[v] = this.under(m, v) ? 1 : 0;
        if (swings[v]) s *= 1.7;
      }
      r.edge[v] = Math.min(s, Math.max(0.026, 2.6 * b), cloth ? sash(b) : 1) * K;
      // (cloth in folds may lie off them by more, or every edge would lie along one)
      r.off[v] = Math.min((s < 0.03 ? 0.12 : falls && loose[v] ? 0.15 : 0.09) * r.edge[v], Math.max(0.0022, 0.17 * b) * K);
    }
  }

  /**
   * Cuts them, and gives back how many triangles that makes.
   * `steps`: for a figure further off, how much bigger the triangles are made, step by step (`Wanted.steps`).
   * Small things worn that read smaller than `smallest` are left out (`GameOptions.smallest`).
   */
  cut(steps: number[] = [], smallest = 0): number {
    const { K, who } = this, coarse = (this.coarse = steps.reduce((x, k) => x * k, 1));
    // a line drawn on something, and what is no bigger than a grain of rice
    const thin = this.thin.filter((t) => t.narrow < (coarse > 1 && !t.brow ? 0.0105 * coarse : 0.007) * K), lines = new Set(thin.map((t) => t.id));
    for (const [id, size] of this.small) if (size < smallest) lines.add(id);
    const fine = this.lying.of(lines);
    for (const t of thin) if (t.stroke) fine.add(t.id);
    this.covers.without(fine);
    this.last = this.of.map((r, i) => {
      const { p, plane } = r, face = this.face(p);
      if (p.key === 'body_eye' && who) return { f: eyes(p, who, K, coarse > PLAIN), regions: [], sums: r.sums };
      this.look(i);
      const size = r.edge.slice(), give = r.off.slice(), slim = Float32Array.from(size, (s, v) => clamp((1.4 * (r.broad[v] / K) * K) / (s * coarse), 0.03, 0.22)), pin = r.pin.slice(), out = Uint8Array.from(r.piece, (id) => (fine.has(id) ? 1 : 0));
      for (let v = 0; v < r.own.length; v++) if (r.own[v]) (size[v] = r.own[v]), (give[v] = r.give[v]);
      if (face && coarse <= PLAIN) lids(face, pin);
      const done = r.cutter ? r.cutter.to({ out, size, give, slim, pin, seen: r.seen, steps, all: !!face }) : { tri: r.idx.filter((_, k) => !out[Math.floor(k / 3)]), region: r.region.filter((_, t) => !out[t]), pos: r.pos, sums: r.sums, seen: r.seen }, { sums, seen } = done;

      if (face) {
        const vc = face.cols + 1, over = (v: number) => { const j = (v - face.base) % vc; return v - j + (face.cols - j); };
        // (one with all its corners on the middle line stands on edge there, a fin before its own likeness)
        const line = (v: number) => over(v) === v || (v - face.base) % vc === face.cols, all = done.tri.splice(0), parts = done.region.splice(0);
        for (let t = 0; t < all.length; t += 3) if (!line(all[t]) || !line(all[t + 1]) || !line(all[t + 2])) done.tri.push(all[t], all[t + 1], all[t + 2]), done.region.push(parts[t / 3]);
        // (their sums were for a half: the middle line has only one side's, which is as much on either)
        for (let t = 0, n = done.tri.length; t < n; t += 3) {
          const [a, b, c] = [done.tri[t], done.tri[t + 1], done.tri[t + 2]], [A, B, C] = [over(a), over(b), over(c)];
          for (const [v, w] of [[a, A], [b, B], [c, C]]) (sums[w * 2] = sums[v * 2]), (sums[w * 2 + 1] = sums[v * 2 + 1]), (seen[w] = Math.max(seen[v], seen[w]));
          done.tri.push(A, C, B), done.region.push(done.region[t / 3]);
        }
      }

      // what nobody sees goes; what is left stands out by half of what flat sides cut off a round form
      const tri: number[] = [], regions: number[] = [];
      for (let t = 0; t < done.tri.length; t += 3) if (seen[done.tri[t]] || seen[done.tri[t + 1]] || seen[done.tri[t + 2]]) tri.push(done.tri[t], done.tri[t + 1], done.tri[t + 2]), regions.push(done.region[t / 3]);
      return { f: { piece: p, geometry: r.geometry, tri, pos: Float32Array.from(done.pos), tone: new Float32Array(tri.length), glow: null, paint: plane ? 1 : PAINT[like(p.material.userData.kind as string)], ...(plane ? { planes: Uint8Array.from(regions, (r) => (r >= PLANE ? 1 : 0)) } : {}), faces: new Float32Array(0) }, regions, sums };
    });
    return this.last.reduce((n, { f }) => n + f.tri.length / 3, 0);
  }

  /** What was cut last, each layer clear of the next, every triangle in its tone. */
  done(): Facets[] {
    const { K, of, meshes, field, coarse, last } = this, covered = this.covers.result, out = last.map((l) => l.f);
    out.forEach((f, i) => { if (!f.glow) this.tone(i); });
    // layers that lay millimetres apart are each cut for themselves now: whatever lies on another is lifted clear of it
    // (an eye lies in its socket, and stays there)
    const kept = out.map((f, i): CoverMesh => ({ ...meshes[i], pos: f.pos, nor: outward(f.pos, f.tri, meshes[i].nor), idx: f.glow ? [] : f.tri }));
    // (which of two is the upper is taken as most of their corners have it: a band on pleats is under them at a third of its own)
    const order = new Map<number, number>();
    for (const [key, n] of covered.over) {
      const back = covered.over.get((key % PAIR) * PAIR + Math.floor(key / PAIR)) ?? 0;
      if (n > 1.4 * back) order.set(key, n);
    }
    const lift = settle(kept, field, order, 0.0225 * K, 0.002 * K, 0.02 * K);
    out.forEach((f, i) => {
      const n = kept[i].nor;
      // (a narrow thing by no more than a part of its own breadth: a corner of a moustache would stand up beside the nose)
      for (const v of new Set(f.tri)) for (let q = 0; q < 3; q++) f.pos[v * 3 + q] += n[v * 3 + q] * Math.min(lift[i][v], Math.max(0.007 * K, 0.35 * of[i].broad[v]));
    });
    out.forEach((f, i) => (f.faces = facing(f, meshes[i].nor, K, coarse)));
    return out.filter((f) => f.tri.length);
  }

  /** Where the corners of a piece that was cut go, and the tone of each triangle. */
  private tone(i: number): void {
    const { K, who, thing, coarse, skin, lip, bands, field } = this, { f, regions, sums } = this.last[i], { p, pos, nor, broad, below, clad, plane, falls, ways } = this.of[i], { tri, pos: to, tone } = f, { planes } = p.sink, m = this.meshes[i], nv = broad.length, face = this.face(p), stuff = like(p.material.userData.kind as string);
    const swell = new Float64Array(nv), count = new Float64Array(nv);
    for (let t = 0; t < tri.length; t += 3)
      for (let k = 0; k < 3; k++) {
        const v = tri[t + k];
        for (let j = 1; j < 3; j++) {
          const w = tri[t + ((k + j) % 3)];
          swell[v] += (pos[v * 3] - pos[w * 3]) * nor[v * 3] + (pos[v * 3 + 1] - pos[w * 3 + 1]) * nor[v * 3 + 1] + (pos[v * 3 + 2] - pos[w * 3 + 2]) * nor[v * 3 + 2];
          count[v]++;
        }
      }
    // (a thing is stiff and thin, and what lies on it does not move: a millimetre will do. Further off by more, for the sides are longer; the most for bare skin, which is of another colour: cloth that went in so far would come away from the next at its hem)
    const rough = CRUMPLE[stuff] * calm(p) * K, noise = noises(0.05, 7), tuck = (thing ? 0.0015 : 0.008) * K * (p.key === 'body_skin' ? Math.min(coarse, 2.2) : Math.sqrt(coarse)), under = this.covers.result.under[i].tri;
    for (let v = 0; v < nv; v++) {
      if (!count[v] || plane?.[v]) continue;
      const b = broad[v];
      let d = face ? 0 : clamp((0.55 * swell[v]) / count[v] / 4, -0.004 * K, 0.009 * K);
      // (what goes in under another surface goes in steeply: two that part at a glance would cross in shreds)
      if (below[v]) d = Math.min(d, 0) - Math.min(tuck, (clad[v] ? 0.3 : 0.15) * b);
      else if (rough) d += Math.min(rough, 0.06 * b) * noise(pos[v * 3] / K, pos[v * 3 + 1] / K, pos[v * 3 + 2] / K);
      const on = under[v * TOUCH];
      // (cloth that hangs on cloth that hangs: the two swing, and no two flat sides of theirs swing quite alike. A hem's band goes with its skirt)
      if (m.loose![v] && on >= 0 && field.free[on / 4]) d += (bands.has(m.piece[v]) ? 0.007 : 0.016) * K;
      for (let q = 0; q < 3; q++) to[v * 3 + q] += nor[v * 3 + q] * d;
    }

    // one tone to a triangle
    const [light, warm] = TONE[stuff].map((x) => x / Math.sqrt(coarse)), map = p.material.map as DataTexture | null, paint = p.sink.uniqueUV && map?.image?.data ? map : null, uv = paint ? (f.geometry.getAttribute('uv').array as ArrayLike<number>) : null;
    // (eyes that glow light the lids)
    const woven = stuff === 'cloth' || stuff === 'leather';
    // (of hair most of the chance is a lock's own, for it to be seen as one from its root to its tip)
    const locks = p.key.startsWith('hair') ? new Map(ways.filter(([, , narrow, long]) => long > 2 * narrow).map(([base], n) => [m.piece[base], chance(n, 1, 0, 5) - 0.5])) : null;
    const iris = face ? new Color(who!.eyes).toArray() : [0, 0, 0], halo = face ? 0.26 * glowing(iris) : 0, ball = face?.eye;
    for (let t = 0; t < tri.length; t += 3) {
      const a = tri[t], b = tri[t + 1], c = tri[t + 2], x = (pos[a * 3] + pos[b * 3] + pos[c * 3]) / K, y = (pos[a * 3 + 1] + pos[b * 3 + 1] + pos[c * 3 + 1]) / K, z = (pos[a * 3 + 2] + pos[b * 3 + 2] + pos[c * 3 + 2]) / K;
      const lock = locks?.get(m.piece[a]), u = light * (lock === undefined ? chance(x, y, z, i) - 0.5 : 1.2 * lock + 0.35 * (chance(x, y, z, i) - 0.5)), l = (1 + u) / (1 - u);
      let dim = 0;
      for (let k = 0; k < 3; k++) { const v = tri[t + k]; dim += sums[v * 2] / (sums[v * 2 + 1] || 1) / 3; }
      const by = l * (falls?.(a, b, c) ?? 1);
      // (a side of a blade has something of what is round it: a bright one of the ground in the sun, a dark one of the sky)
      const own = regions[t / 3] >= PLANE ? planes[regions[t / 3] - PLANE + 1] : 0, w = own ? lerp(-0.08, 0.12, ss(0.3, 0.8, own)) : warm * (2 * chance(x, y, z, i + 0.5) - 1), s = own ? own * ROOM : (1 - (1 - dim) * 0.6) * ROOM * (woven ? soft(by) : by);
      tone[t] = s * (1 + w), tone[t + 1] = s, tone[t + 2] = s * (1 - 1.3 * w);
      if (paint) {
        const got = sample(paint, uv!, a, b, c);
        const part = regions[t / 3];
        // (the lips are the skin's own colour, deeper, with some of the mouth's in it; inside the lids and the mouth it is dark)
        if (part && who) for (let q = 0; q < 3; q++) got[q] = part === TEETH ? 0.8 * got[q] : part === MOUTH ? 0.35 * got[q] : lerp(skin[q] * (part === LIP_UP ? 0.42 : 0.56), lip[q], 0.3);
        for (let q = 0; q < 3; q++) tone[t + q] *= got[q];
        if (halo && !part) {
          const k = halo * saturate(1 - Math.min(...[ball!.centreL, ball!.centreR].map((C) => hyp(x / 3 - C.x, y / 3 - C.y, z / 3 - C.z - ball!.radius))) / 0.024);
          for (let q = 0; q < 3; q++) tone[t + q] = lerp(tone[t + q], iris[q], k);
        }
      }
    }
  }
}
/** The isles in what is covered: corners with nothing over them that hang together, no further across than `most`, and the highest number of a cover round them. */
function isles(ix: ArrayLike<number>, p: ArrayLike<number>, below: Uint8Array, clad: Uint16Array, most: number): { of: number[]; by: number }[] {
  const n = clad.length, to = Int32Array.from(clad, (_, v) => v), root = (v: number): number => { while (to[v] !== v) v = to[v] = to[to[v]]; return v; }, shore = new Uint16Array(n);
  for (let t = 0; t < ix.length; t++) {
    const v = ix[t], w = ix[t % 3 < 2 ? t + 1 : t - 2];
    if (!below[v] && !below[w]) to[root(v)] = root(w);
    else if (!below[v]) shore[v] = Math.max(shore[v], clad[w]);
    else if (!below[w]) shore[w] = Math.max(shore[w], clad[v]);
  }
  // (nearly all of them are the mainland, or far from any shore: only of what has a shore and is small is a list made)
  const at = new Int32Array(n).fill(-1), lands: { lo: number[]; hi: number[]; by: number; of: number[] | null }[] = [];
  for (let v = 0; v < n; v++) {
    if (below[v]) continue;
    const r = root(v);
    if (at[r] < 0) (at[r] = lands.length), lands.push({ lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity], by: 0, of: null });
    const l = lands[at[r]];
    if (shore[v] > l.by) l.by = shore[v];
    for (let q = 0; q < 3; q++) { const x = p[v * 3 + q]; if (x < l.lo[q]) l.lo[q] = x; if (x > l.hi[q]) l.hi[q] = x; }
  }
  const out = lands.filter((l) => l.by && hyp(l.hi[0] - l.lo[0], l.hi[1] - l.lo[1], l.hi[2] - l.lo[2]) < most).map((l) => ({ of: (l.of = []) as number[], by: l.by }));
  if (out.length) for (let v = 0; v < n; v++) if (!below[v]) lands[at[root(v)]].of?.push(v);
  return out;
}
/** By corner of a mesh the sides that end there (`of`, from its place in `from` on): a side by its place in the list of triangles, as that from the corner there to the next of its triangle. */
interface Sides { from: Int32Array; of: Int32Array }
function sidesOf(ix: ArrayLike<number>, nv: number): Sides {
  const from = new Int32Array(nv + 1), of = new Int32Array(ix.length * 2);
  for (let t = 0; t < ix.length; t++) from[ix[t] + 1] += 2;
  for (let v = 0; v < nv; v++) from[v + 1] += from[v];
  const to = from.slice();
  for (let t = 0; t < ix.length; t++) (of[to[ix[t]]++] = t), (of[to[ix[t]]++] = t % 3 ? t - 1 : t + 2);
  return { from, of };
}
/** Which corners lie as far as each says from every one that says 0, along the sides. */
function inside(ix: ArrayLike<number>, p: ArrayLike<number>, edge: Float32Array, sides: Sides): Uint8Array {
  const far = Float32Array.from(edge);
  // twelve times over all sides, one after another; but of those only the ones that can bring an end of theirs nearer: where one has been since, or the two were unlike to begin with
  let now = new Uint8Array(ix.length), next = new Uint8Array(ix.length), more = false;
  for (let t = 0; t < ix.length; t++) if (far[ix[t]] !== far[ix[t % 3 < 2 ? t + 1 : t - 2]]) (now[t] = 1), (more = true);
  for (let pass = 0; more && pass < 12; pass++) {
    more = false;
    for (let t = now.indexOf(1); t >= 0; t = now.indexOf(1, t + 1)) {
      now[t] = 0;
      const v = ix[t], w = ix[t % 3 < 2 ? t + 1 : t - 2], d = hyp(p[v * 3] - p[w * 3], p[v * 3 + 1] - p[w * 3 + 1], p[v * 3 + 2] - p[w * 3 + 2]);
      for (let e = 0; e < 2; e++) {
        const a = e ? w : v, b = e ? v : w, was = far[a];
        if (!(was > far[b] + d)) continue;
        far[a] = far[b] + d;
        if (far[a] === was) continue;
        for (let k = sides.from[a]; k < sides.from[a + 1]; k++) { const s = sides.of[k]; if (s > t) now[s] = 1; else (next[s] = 1), (more = true); }
      }
    }
    [now, next] = [next, now];
  }
  return Uint8Array.from(far, (d, v) => (edge[v] && d >= edge[v] ? 1 : 0));
}
/** Which way each triangle faces for the light. (What a face shape moves is lit by its flat sides, which are worked out anew as it moves.) */
function facing({ piece, pos: p, tri, geometry, planes }: Facets, nor: ArrayLike<number>, K: number, coarse: number): Float32Array {
  const out = new Float32Array(tri.length), soft = geometry.morphAttributes.position?.length ? 0 : SOFT, tilt = ((TILT[like(piece.material.userData.kind as string)] ?? 0) * calm(piece)) / Math.sqrt(coarse);
  for (let t = 0; t < tri.length; t += 3) {
    const a = tri[t] * 3, b = tri[t + 1] * 3, c = tri[t + 2] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], l = hyp(n[0], n[1], n[2]) || 1;
    for (let q = 0; q < 3; q++) n[q] /= l;
    if (planes?.[t / 3]) { out.set(n, t); continue; }
    const m = [0, 1, 2].map((q) => (nor[a + q] + nor[b + q] + nor[c + q]) / 3), along = n[0] * m[0] + n[1] * m[1] + n[2] * m[2];
    // (where the two faces of a sheet meet, the smooth form goes no one way)
    if (soft && along > 0.4) for (let q = 0; q < 3; q++) n[q] += soft * m[q];
    const k = hyp(n[0], n[1], n[2]) || 1, at = (q: number) => (p[a + q] + p[b + q] + p[c + q]) / K;
    for (let q = 0; q < 3; q++) n[q] = n[q] / k + (tilt && tilt * (2 * chance(at(0), at(1), at(2), 11 + q) - 1));
    const e = hyp(n[0], n[1], n[2]) || 1;
    for (let q = 0; q < 3; q++) out[t + q] = n[q] / e;
  }
  return out;
}
/** Which way each corner faces by the big triangles round it: at a hem the fine mesh has it by the fold under it, and that is down. */
function outward(p: ArrayLike<number>, tri: number[], was: ArrayLike<number>): Float32Array {
  const out = new Float32Array(p.length), all = new Float32Array(p.length / 3);
  for (let t = 0; t < tri.length; t += 3) {
    const a = tri[t] * 3, b = tri[t + 1] * 3, c = tri[t + 2] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = hyp(x, y, z);
    for (const v of [a, b, c]) (out[v] += x), (out[v + 1] += y), (out[v + 2] += z), (all[v / 3] += l);
  }
  for (let v = 0; v < all.length; v++) {
    const l = hyp(out[v * 3], out[v * 3 + 1], out[v * 3 + 2]), own = l > 0.2 * all[v] && l > 0;
    for (let q = 0; q < 3; q++) out[v * 3 + q] = own ? out[v * 3 + q] / l : was[v * 3 + q];
  }
  return out;
}
/** Triangles so many times bigger than close to have no room for a pupil, or for the corners of an eye. */
const PLAIN = 1.7;
/** A tone is a share of the colour, so there has to be room over the usual one for a lighter. */
export const ROOM = 0.78;

/** The colour of a painted skin over a triangle, as light. */
function sample(map: DataTexture, uv: ArrayLike<number>, a: number, b: number, c: number): [number, number, number] {
  const { data, width, height } = map.image as { data: Uint8Array; width: number; height: number }, out: [number, number, number] = [0, 0, 0], N = 6;
  let ub = uv[b * 2], uc = uv[c * 2], n = 0;
  const ua = uv[a * 2];
  // (over the seam at the back of the head)
  if (ub - ua > 0.5) ub--; else if (ua - ub > 0.5) ub++;
  if (uc - ua > 0.5) uc--; else if (ua - uc > 0.5) uc++;
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N - i; j++) {
      const p = (i + 1 / 3) / N, q = (j + 1 / 3) / N, r = 1 - p - q, u = ua * r + ub * p + uc * q, v = uv[a * 2 + 1] * r + uv[b * 2 + 1] * p + uv[c * 2 + 1] * q;
      const x = Math.min(width - 1, Math.floor((u - Math.floor(u)) * width)), y = clamp(Math.floor(v * height), 0, height - 1), o = (y * width + x) * 4;
      for (let k = 0; k < 3; k++) out[k] += Math.pow(data[o + k] / 255, 2.2);
      n++;
    }
  for (let k = 0; k < 3; k++) out[k] /= n;
  return out;
}

/** How far an eye glows, by its colour: a strong and clear one does, up to 1. */
const glowing = (iris: number[]): number => { const strong = Math.max(...iris); return ss(0.3, 0.9, strong) * saturate((strong - Math.min(...iris)) * 1.6); };
/**
 * An eye: the white as a fan that goes in under the lids, on it the iris round a dark middle. A bright eye gives a
 * little light of its own, as much as its colour is strong; a dark one none.
 */
function eyes(p: GamePiece, who: FacetFace, K: number, plain: boolean): Facets {
  const { eye } = who.grid, from = p.geometry.getAttribute('position').array, pos = Float32Array.from(from), g = p.sink.grids, tri: number[] = [], tone: number[] = [], glow: number[] = [];
  const iris = new Color(who.eyes).toArray(), shine = glowing(iris), white = [0.36, 0.355, 0.35].map((w, q) => lerp(w, 0.3 * iris[q], shine));
  const add = (a: number, b: number, c: number, col: number[], k: number, lit: number) => {
    if (a === b || b === c || a === c) return;
    tri.push(a, b, c);
    tone.push(col[0] * k, col[1] * k, col[2] * k);
    glow.push(lit);
  };
  const { P, cols, row, frame } = who.grid;
  eye.discs.forEach((d, n) => {
    // the ball's grid is drawn before its iris; its corners are put where the lids have theirs (`facePlan`), on the ball and a little further in under them
    const at = g.findIndex((v, k) => k % 3 === 0 && v === d.at), base = g[at - 3], C = n ? eye.centreR : eye.centreL, R = 0.97 * eye.radius, F = frame.find((f) => Math.sign(P[(row.lidU * cols + f[1]) * 3]) === Math.sign(C.x))!;
    // (all of it further back than the smooth build's: a lid of a few flat sides comes nearer the ball than a round one)
    const draw = (v: number, k: number) => { for (let q = 0; q < 3; q++) pos[v * 3 + q] = lerp((q ? (q > 1 ? C.z : C.y) : C.x) * K, pos[v * 3 + q], k); };
    draw(base, 0.925);
    for (let v = d.at; v < d.at + d.rows * (d.cols + 1); v++) draw(v, 0.93);
    const cy = from[base * 3 + 1], ring = [...F.map((j) => row.lidL * cols + j), ...F.slice(1, -1).reverse().map((j) => row.lidU * cols + j)], mid = [0, 0, 0];
    const sees = F[0] < F[F.length - 1] ? 1 : -1;
    for (const v of ring) for (let q = 0; q < 3; q++) mid[q] += P[v * 3 + q] / ring.length;
    ring.forEach((v, k) => {
      const x = lerp(mid[0], P[v * 3], 1.1) - C.x, y = lerp(mid[1], P[v * 3 + 1], 1.16) - C.y, z = P[v * 3 + 2] - C.z, l = R / hyp(x, y, z);
      pos.set([(C.x + x * l) * K, (C.y + y * l) * K, (C.z + z * l) * K], (base + 1 + k) * 3);
    });
    ring.forEach((_, k) => {
      const a = base + 1 + k, b = base + 1 + ((k + 1) % ring.length), up = (pos[a * 3 + 1] + pos[b * 3 + 1]) / 2 > cy, tint = (up ? 0.45 : 0.85) * (0.9 + 0.2 * chance(k, n, 3, 1));
      if (sees > 0) add(base, a, b, white, tint, 0);
      else add(base, b, a, white, tint, 0);
    });
    // the iris: six sides within, twelve without; the middle is small, and the upper half in the shade of the lid
    const inner = d.at + d.cols + 1, outer = inner + d.cols + 1;
    for (let v = inner; v < outer; v++) for (let q = 0; q < 3; q++) pos[v * 3 + q] = lerp(pos[d.at * 3 + q], pos[v * 3 + q], lerp(0.76, 0.98, shine));
    // (far off, six in all)
    if (plain) for (let j = 0; j < d.cols; j += 2) add(d.at, outer + j, outer + j + 2, iris, 0.6, 0.4 * shine);
    else for (let j = 0; j < d.cols; j += 2) {
      const down = from[(outer + j + 1) * 3 + 1] < cy, k = (down ? 1.2 : 0.62) * (0.88 + 0.24 * chance(j, n, 5, 2)), lit = shine * (down ? 0.8 : 0.34);
      add(d.at, inner + j, inner + j + 2, iris, 0.035, 0);
      add(inner + j, outer + j + 1, inner + j + 2, iris, 1.15 * k, lit);
      add(inner + j, outer + j, outer + j + 1, iris, 0.62 * k, 0.45 * lit);
      add(inner + j + 2, outer + j + 1, outer + j + 2, iris, 0.72 * k, 0.45 * lit);
    }
  });
  return { piece: p, geometry: p.geometry, tri, pos, tone: Float32Array.from(tone), glow: Float32Array.from(glow), paint: 0, faces: new Float32Array(0) };
}

/** The parts of a face that are kept apart from its skin: the two lips, the dark of the mouth, the teeth, and what is behind an eye. */
const LIP_LOW = 1, LIP_UP = 2, MOUTH = 3, TEETH = 4, EYE = 5;
/** And from here on what was drawn as it is to be: this and its place in `Sink.planes`. */
const PLANE = 8;
/** What of the face is how fine, and the lines of it that hold. */
function facePlan(g: HeadGrid, K: number, ix: ArrayLike<number>, size: Float32Array, give: Float32Array, region: Int32Array, apart: Uint8Array): void {
  const { rows, cols, X, Y, row, U } = g, vc = cols + 1, { xc, ye, w } = g.eye, mouthY = Y[row.lineM * cols + (cols >> 1)];
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < vc; j++) {
      const v = g.base + i * vc + j, o = i * cols + (j % cols), a = Math.abs(g.ang[j % cols]), x = Math.abs(X[o]), y = Y[o], front = 1 - ss(70, 110, a);
      const eye = hyp((x - xc) / 1.25, y - ye), mouth = hyp(x / 1.3, y - mouthY), nose = hyp(x, (y - (Y[row.tip * cols + (cols >> 1)] ?? 0)) / 1.6);
      const near = Math.min(eye - 0.012, mouth - 0.012, nose - 0.008);
      const s = lerp(0.03, lerp(0.0085, 0.021, saturate(near / 0.035)), front);
      // (in the mouth there is the dark, and two rows of teeth)
      const inside = i > row.lineL && i < row.lineU;
      size[v] = (inside ? 0.022 : s) * U * K;
      give[v] = (inside ? 0.12 : 0.075) * size[v];
      // (closed lips touch: as one corner they would stay sewn together when the mouth opens)
      if (i > row.lineM && a < 90 && Math.abs(X[row.lineM * cols + (j % cols)]) < g.mouth.w) apart[v] = 1;
    }
  for (let t = 0; t < region.length; t++) {
    const at = ix[t * 3] - g.base, i = Math.min(Math.floor(at / vc), Math.floor((ix[t * 3 + 1] - g.base) / vc), Math.floor((ix[t * 3 + 2] - g.base) / vc));
    const o = i * cols + ((at % vc) % cols), wide = Math.abs(X[row.lidU * cols + ((at % vc) % cols)]);
    if (i >= row.lidL && i < row.lidU && Math.abs(g.ang[(at % vc) % cols]) < 90 && Math.abs(wide - xc) < 1.06 * w) region[t] = EYE;
    if (Math.abs(g.ang[(at % vc) % cols]) > 90 || Math.abs(X[o]) > g.mouth.w * 1.02) continue;
    if (i >= row.lipB && i < row.lineL) region[t] = LIP_LOW;
    else if (i >= row.lineU && i < row.lipT) region[t] = LIP_UP;
    else if (i >= row.lineL && i < row.lineU) region[t] = (i >= row.gumL && i < row.bitL) || (i >= row.bitU && i < row.gumU) ? TEETH : MOUTH;
  }
}

/** The lids keep the shape of an eye: a corner of theirs at every column that frames one. */
function lids(g: HeadGrid, pin: Uint8Array): void {
  for (const j of g.frame.flat()) for (const i of [g.row.lidL, g.row.lidU]) pin[g.base + i * (g.cols + 1) + j] = 1;
}

/**
 * The pieces of a thing that is carried (`propPieces`), cut into big triangles: each part that moves by itself, so that
 * none is left out for lying behind another.
 */
export function facetThing<P extends { channel: string; part?: string; geometry: BufferGeometry; material: GamePiece['material']; sink: GamePiece['sink'] }>(pieces: P[], K = 1): P[] {
  const out: P[] = [];
  for (const part of new Set(pieces.map((p) => p.part))) {
    const own = pieces.filter((p) => p.part === part), as = own.map((p): GamePiece => ({ key: `thing_${p.channel}`, geometry: p.geometry, material: p.material, sink: p.sink, ink: p.channel === 'ink' }));
    const cuttings = new Cuttings(as, K, null, true);
    cuttings.cut();
    for (const f of cuttings.done()) {
      const p = own[as.indexOf(f.piece)], geometry = facetGeometry(f);
      p.geometry.dispose();
      p.material.vertexColors = true;
      p.material.map = p.material.normalMap = p.material.bumpMap = p.material.roughnessMap = null;
      out.push({ ...p, geometry });
    }
  }
  return out;
}

/** The mesh of what was cut: every triangle with three corners of its own, for a renderer that lights and colours by corner. */
export function facetGeometry(f: Facets): BufferGeometry {
  // (each is gone round from its second corner: WebGL has what is `flat` from the last, and that is to be the first)
  const from = f.geometry, n = f.tri.length, ix = f.tri.map((_, i) => f.tri[i % 3 < 2 ? i + 1 : i - 2]), g = new BufferGeometry(), uv = new Float32Array(n * 2), nor = new Float32Array(n * 3), col = new Uint8Array(n * 3), p = f.pos;
  const pick = (a: ArrayLike<number>, per: number, out: Float32Array | Uint8Array | Uint16Array) => {
    for (let i = 0; i < n; i++) for (let k = 0; k < per; k++) out[i * per + k] = a[ix[i] * per + k];
    return out;
  };
  for (let t = 0; t < n; t += 3) {
    const way = f.faces.subarray(t, t + 3), own = told(p, f.tri[t], f.tri[t + 1], f.tri[t + 2], way[0], way[1], way[2], f.planes?.[t / 3] ? 0 : f.paint), form = f.glow ? f.glow[t / 3] : shaped(p, f.tri[t], f.tri[t + 1], f.tri[t + 2], way[0], way[1], way[2], own);
    for (let k = 0; k < 3; k++) {
      nor.set(way, (t + k) * 3);
      (uv[(t + k) * 2] = form), (uv[(t + k) * 2 + 1] = own);
      for (let q = 0; q < 3; q++) col[(t + k) * 3 + q] = Math.round(clamp(f.tone[t + q], 0, 1) * 255);
    }
  }
  const at = (name: string) => from.getAttribute(name);
  g.setAttribute('position', new BufferAttribute(pick(p, 3, new Float32Array(n * 3)), 3));
  g.setAttribute('normal', new BufferAttribute(nor, 3));
  g.setAttribute('color', new BufferAttribute(col, 3, true));
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  for (const name of ['skinIndex', 'skinWeight']) {
    const a = at(name), Kind = a.array.constructor as new (n: number) => Float32Array;
    g.setAttribute(name, new BufferAttribute(pick(a.array, 4, new Kind(n * 4)), 4, a.normalized));
  }
  const shapes = from.morphAttributes.position as BufferAttribute[] | undefined;
  if (shapes) {
    g.morphAttributes.position = shapes.map((m) => {
      const b = new BufferAttribute(pick(m.array, 3, new Float32Array(n * 3)), 3);
      b.name = m.name;
      return b;
    });
    g.morphTargetsRelative = true;
    // (what a shape does to the skin's colour, as much on all of a triangle)
    const hues = from.morphAttributes.color as BufferAttribute[] | undefined;
    if (hues)
      g.morphAttributes.color = shapes.map((m) => {
        const h = hues.find((x) => x.name === m.name)?.array, out = new Float32Array(n * 3);
        if (h) for (let i = 0; i < n; i++) for (let q = 0; q < 3; q++) { const t = i - (i % 3); out[i * 3 + q] = ((h[ix[t] * 3 + q] + h[ix[t + 1] * 3 + q] + h[ix[t + 2] * 3 + q]) / 3) * f.tone[t + q]; }
        return Object.assign(new BufferAttribute(out, 3), { name: m.name });
      });
  }
  g.setIndex(new BufferAttribute(Uint16Array.from({ length: n }, (_, i) => i), 1));
  return g;
}
