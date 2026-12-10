import { Vector3 } from 'three';
import { sweep } from '../core/builder';
import { BONE_COUNT, Skin } from '../core/bones';
import { clamp, lerp, smoothstep } from '../core/math';
import { makeRing } from '../core/tube';
import { Ctx } from '../parts/types';
import { Cage, KEEP } from './hand';

/**
 * The front of a bare foot. In a fine build it is one skin with its toes, modelled as the hand is: a coarse cage (a
 * ring of twenty-four round the forefoot that parts into five toes of eight at the webs) smoothed once into the
 * surface. Its near end is inside the foot, which stops short for it (`toeCut`) and is sewn to it (`weld`). A coarse
 * build (`HAND_FINE`) has the foot's tube to a blunt end and the toes as tubes of their own on that.
 */

/** Toe layout, life-size, left foot: [offset outwards from the foot axis, z where it leaves the foot, length, radius]. */
const TOES: [number, number, number, number][] = [
  [-0.0295, 0.15, 0.05, 0.0125],
  [-0.008, 0.151, 0.046, 0.0088],
  [0.0098, 0.147, 0.042, 0.0084],
  [0.0265, 0.141, 0.037, 0.008],
  [0.0415, 0.133, 0.031, 0.0074],
];
/** A toe along its length: [where, in lengths from where it leaves the foot; its girth; how high its middle is], the last two in radii. */
const toeKeys = (i: number): [number, number, number][] => [
  [-0.5, 1.12, 1.5], [-0.1, 1.1, 1.36], [0.25, 0.92, 1.12], [0.5, i ? 1.0 : 0.96, i ? 1.12 : 1.0], [0.72, i ? 0.98 : 1.06, 0.93], [1 - TOES[i][3] / TOES[i][2], 0.96, 0.9],
];
// a toe is wider than it is high, squarer than round, and splayed a little outwards from the foot's axis; its tip is a round of this many radii
const TOE_HIGH = 0.9, TOE_WIDE = 1.14, TOE_SQUARE = 2.5, TOE_SPLAY = 0.16, TOE_TIP = 0.96;
/** How much room two toes leave between them where each is as wide as it gets, life-size. */
const TOE_GAP = 0.003;
/** Where the foot's own skin ends, when its front is the toes' (life-size z). */
const TOE_CUT = 0.097;

/** Where the toes leave the foot, at a given offset outwards from the foot axis. */
function toeLine(u: number): number {
  return 0.151 - 0.018 * smoothstep(-0.008, 0.0415, u) * smoothstep(-0.008, 0.0415, u);
}

/** How high the root of a toe stands at a place on the foot, life-size (offset outwards, z): 0 where there is none. */
function toeRoot(u: number, z: number): number {
  let top = 0;
  for (const [u0, z0, len, r] of TOES) {
    const q = (z - z0) / len, x = (u - u0) / (TOE_WIDE * 1.12 * r);
    if (q >= -0.5 && Math.abs(x) < 1) top = Math.max(top, r * (lerp(1.5, 1.36, clamp((q + 0.5) / 0.4, 0, 1)) + TOE_HIGH * 1.12 * Math.sqrt(1 - x * x)));
  }
  return top;
}
/** How high the toes' roots stand across the foot where they leave it, from one toe's to the next's (life-size). */
function toeRoof(u: number): number {
  const top = (i: number) => TOES[i][3] * (1.36 + TOE_HIGH * 1.1);
  for (let i = 1; i < TOES.length; i++) if (u < TOES[i][0]) return lerp(top(i - 1), top(i), clamp((u - TOES[i - 1][0]) / (TOES[i][0] - TOES[i - 1][0]), 0, 1));
  return top(TOES.length - 1);
}

/**
 * Reshapes the foot tube for bare skin: a flatter forefoot, and with `blunt` a blunt front for the toes to grow from.
 * That front fits the toes: the foot is as high over each toe's root as the toe is, so none comes out through it,
 * and where it ends it stands only just over them, so they leave it without a step.
 */
export function bareFoot(c: Ctx, sgn: number, blunt = true): (p: Vector3) => void {
  const d = c.d;
  const ft = d.footLen / 0.272;
  const cx = d.hipX * sgn;
  return (p: Vector3) => {
    const z = p.z / ft;
    const u = ((p.x - cx) * sgn) / ft;
    // forefoot thins towards the toes
    p.y *= 1 - 0.36 * smoothstep(0.09, 0.15, z);
    // blunt, slanted front
    const a = toeLine(u) - 0.012;
    if (blunt && z > 0.1) {
      const most = (toeRoof(u) + 0.002) * ft, root = toeRoot(u, Math.min(z, toeLine(u))) * ft;
      if (p.y > most) p.y = lerp(p.y, most, smoothstep(a - 0.03, a - 0.004, z));
      if (root && p.y > 0.5 * root) p.y = Math.max(p.y, root + 0.001);
      if (z > a) p.z = (a + 0.014 * Math.tanh((z - a) / 0.014)) * ft;
    }
    if (p.y < 0) p.y = 0;
  };
}

/** Five toes as tubes of their own, weighted to the foot and toe bones like the foot under them: those of a coarse build. */
export function toes(c: Ctx, channel: string, side: 'L' | 'R', sgn: number): void {
  const d = c.d;
  const ft = d.footLen / 0.272;
  const foot = c.tube('foot', side);
  const cx = d.hipX * sgn;
  const skin: Skin = new Float32Array(BONE_COUNT);
  TOES.forEach(([u, z0, len, r0], i) => {
    const r = r0 * ft;
    // distance along the toe, radius, centre height
    const st = toeKeys(i).map(([q, k, y]): [number, number, number] => [q * len * ft, r * k, r * y]);
    const tc = 1 - r0 / len;
    for (const k of [0.45, 0.75, 0.93]) st.push([(tc * len + r0 * TOE_TIP * k) * ft, r * TOE_TIP * Math.sqrt(1 - k * k), r * 0.9]);
    const pts = st.map(([q, , y]) => new Vector3(cx + sgn * (u * ft + q * u * TOE_SPLAY), y, z0 * ft + q));
    const n = st.length;
    const at = (f: number) => Math.min(n - 1, Math.max(0, Math.round(f * (n - 1))));
    sweep(c.m(channel), pts, (f) => [st[at(f)][1] * TOE_HIGH, st[at(f)][1] * TOE_WIDE], (p) => foot.skin(clamp(foot.tOf(p.z), 0, 1), skin), { caps: true, cols: Math.max(6, Math.round(8 * c.detail)), up: new Vector3(0, 1, 0) });
  });
}

/** Where a bare foot's own skin stops for `toeBox` (t on the foot), and whether a point is behind that. */
export function toeCut(c: Ctx): { t: number; behind: (p: Vector3) => boolean } {
  const ft = c.d.footLen / 0.272;
  return { t: c.rig.tubes.footL.tOf(TOE_CUT * ft), behind: (p) => p.z < (TOE_CUT + 0.001) * ft };
}

/** A toe of the left foot: its radius and length, where it leaves the foot (the middle of it), and its skin. */
interface ToeForm {
  r: number;
  len: number;
  x: number;
  z: number;
  /** The point `s` metres along it and at the angle `a` round it: 0 its top, pi its pad, a quarter turn the big toe's side. */
  on(s: number, a: number, out: Vector3): Vector3;
}
function toeForm(c: Ctx, i: number): ToeForm {
  const ft = c.d.footLen / 0.272, [u, z0, l, r0] = TOES[i], r = r0 * ft, len = l * ft, K = toeKeys(i), tc = len - r, pw = 2 / TOE_SQUARE;
  const at = (s: number): [number, number] => {
    const x = s / len;
    if (x <= K[0][0]) return [K[0][1], K[0][2]];
    for (let j = 1; j < K.length; j++)
      if (x <= K[j][0]) {
        const w = smoothstep(K[j - 1][0], K[j][0], x);
        return [lerp(K[j - 1][1], K[j][1], w), lerp(K[j - 1][2], K[j][2], w)];
      }
    // the round of the tip
    return [TOE_TIP * Math.sqrt(Math.max(0, 1 - ((s - tc) / (TOE_TIP * r)) ** 2)), 0.9];
  };
  // no wider towards the toe beside it than half way there, less the gap: two toes lie beside each other and not in each other
  const room = (j: number) => (j < 0 || j >= TOES.length ? Infinity : ((Math.abs(TOES[j][0] - u) - TOE_GAP) / 2) * ft);
  const x = c.d.hipX + u * ft;
  return {
    r,
    len,
    x,
    z: z0 * ft,
    on(s, a, out) {
      const [k, h] = at(s), ca = Math.cos(a), sa = Math.sin(a);
      const wide = Math.min(TOE_WIDE * k * r, room(sa > 0 ? i - 1 : i + 1));
      return out.set(x + s * u * TOE_SPLAY - wide * Math.sign(sa) * Math.pow(Math.abs(sa), pw), Math.max(0, r * (h + TOE_HIGH * k * Math.sign(ca) * Math.pow(Math.abs(ca), pw))), z0 * ft + s);
    },
  };
}

// the rows of the forefoot. Of the foot's own skin: [life-size z, how much of its size], the first drawn in to close inside the foot.
// Formed by the toes, behind the knuckles and on them: [toe radii from where the toe leaves the foot, how much of the toe's form, the same at the foot's two edges, how far round the corners are].
// And the web, where the toes part: toe radii along, and how far round the corners
const FOOT_ROWS: [number, number][] = [[0.08, 0.82], [0.094, 1], [0.11, 1]], KNUCKLE_ROWS: [number, number, number, number][] = [[-1.5, 0.5, 0.25, 40], [-0.4, 0.9, 0.7, 50]], WEB = [0.6, 72];

/**
 * The front of the bare foot of one side, toes and all, as one skin. Says which of the channel's triangles are its
 * own: what of them is behind `toeCut` is inside the foot, whose last ring is sewn into them there.
 */
export function toeBox(c: Ctx, channel: string, side: 'L' | 'R'): { from: number; to: number } {
  const ft = c.d.footLen / 0.272, cx = c.d.hipX, tube = c.rig.tubes.footL, own = c.tube('foot', side);
  // built as the left foot, in the rig's space, and mirrored for the right
  const cage = new Cage(), ring = makeRing(), shape = bareFoot(c, 1, false), p = new Vector3(), q = new Vector3();
  const F = TOES.map((_, i) => toeForm(c, i));
  const add = (v: Vector3) => cage.add(v, own.skin(clamp(own.tOf(v.z), 0, 1), new Float32Array(BONE_COUNT)));
  // a point of the foot's own skin: `zeta` across it (-1 the big toe's edge, 1 the little toe's), on top or underneath
  const onFoot = (z: number, zeta: number, top: boolean, out: Vector3, size = 1): Vector3 => {
    tube.ring(tube.tOf(z), ring);
    const e = top ? ring.e : ring.eb, k = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(zeta), e)), 1 / e);
    out.set(ring.c.x + size * zeta * (zeta >= 0 ? ring.r[0] : ring.r[1]), ring.c.y + size * (top ? ring.r[2] : -ring.r[3]) * k, z);
    shape(out);
    return out;
  };
  // the twenty-four columns round it: eleven over the top (corner, toe, corner, …), the little toe's edge, eleven underneath, the big toe's edge
  const COLS = 24, TOP = (k: number) => k, BOTTOM = (k: number) => 22 - k, OUTER = 11, INNER = 23;
  tube.ring(tube.tOf(0.13 * ft), ring);
  const half = [ring.r[0], ring.r[1]], zetaOf = (x: number) => clamp((x - cx) / (x >= cx ? half[0] : half[1]), -0.97, 0.97);
  const edge = (f: number, way: number) => F[f].on(0, (-way * Math.PI) / 2, q).x;
  const zeta: number[] = [];
  for (let f = 0; f < 5; f++) zeta.push(zetaOf(f ? (edge(f - 1, 1) + edge(f, -1)) / 2 : lerp(F[0].x, edge(0, -1), 0.8)), zetaOf(F[f].x));
  zeta.push(zetaOf(lerp(F[4].x, edge(4, 1), 0.8)));
  const zetaAt = (col: number) => (col === INNER ? -1 : col === OUTER ? 1 : zeta[col < OUTER ? col : 22 - col]);
  // a column's point where the toes give the form: `k` toe radii along, corners at `deg` round
  const formed = (col: number, k: number, deg: number, out: Vector3): Vector3 => {
    const A = (deg * Math.PI) / 180, top = col < OUTER, i = top ? col : 22 - col;
    if (col === INNER) return F[0].on(k * F[0].r, Math.PI / 2, out);
    if (col === OUTER) return F[4].on(k * F[4].r, -Math.PI / 2, out);
    const f = i >> 1, a = top ? A : Math.PI - A;
    if (i & 1) return F[f].on(k * F[f].r, top ? 0 : Math.PI, out);
    if (i === 0) return F[0].on(k * F[0].r, a, out);
    if (i === 10) return F[4].on(k * F[4].r, -a, out);
    return F[f - 1].on(k * F[f - 1].r, -a, out).add(F[f].on(k * F[f].r, a, q)).multiplyScalar(0.5);
  };
  const far = Array.from({ length: COLS }, (_, col) => formed(col, KNUCKLE_ROWS[0][0], KNUCKLE_ROWS[0][3], p).z);
  const zLast = FOOT_ROWS[FOOT_ROWS.length - 1][0] * ft;
  const rows: number[][] = [];
  for (let i = 0; i < FOOT_ROWS.length + 1 + KNUCKLE_ROWS.length; i++) {
    const row: number[] = [];
    for (let col = 0; col < COLS; col++) {
      const top = col < OUTER, side = col === OUTER || col === INNER;
      if (i < FOOT_ROWS.length) onFoot(FOOT_ROWS[i][0] * ft, zetaAt(col), top, p, FOOT_ROWS[i][1]);
      else if (i === FOOT_ROWS.length) onFoot((zLast + far[col]) / 2, zetaAt(col), top, p);
      else {
        const [k, w, ws, deg] = KNUCKLE_ROWS[i - FOOT_ROWS.length - 1];
        formed(col, k, deg, p);
        p.lerp(onFoot(Math.min(p.z, 0.15 * ft), zetaAt(col), top, q), 1 - (side ? ws : w));
      }
      row.push(add(p));
    }
    rows.push(row);
  }
  for (let i = 0; i + 1 < rows.length; i++) for (let col = 0; col < COLS; col++) cage.face(rows[i][col], rows[i][(col + 1) % COLS], rows[i + 1][(col + 1) % COLS], rows[i + 1][col]);
  cage.face(...rows[0]);

  // At the web every toe has its own ring of eight, and two toes side by side do not share a point: the gap between
  // them ends in a wall of its own, from the top of the foot to the sole. (Toes lie close: a gap that closed in one
  // edge, as the wide one between two fingers does, would be a slit, and that folds.) The wall stands square across
  // the gap, half way between where the one toe's ring would be and the other's. `web`: the ring's points column by
  // column, two at a corner between toes, the way round.
  const kw = WEB[0], A = (WEB[1] * Math.PI) / 180, ring0 = (f: number) => F[f].z + kw * F[f].r;
  const at = (f: number, a: number, z = ring0(f)) => add(F[f].on(z - F[f].z, a, p));
  const wall = [1, 2, 3, 4].map((f) => (ring0(f - 1) + ring0(f)) / 2);
  const web: number[][] = [];
  for (let col = 0; col < COLS; col++) {
    const top = col < OUTER, i = top ? col : 22 - col, f = i >> 1, a = top ? A : Math.PI - A;
    if (col === INNER) web.push([at(0, Math.PI / 2)]);
    else if (col === OUTER) web.push([at(4, -Math.PI / 2)]);
    else if (i & 1) web.push([at(f, top ? 0 : Math.PI)]);
    else if (i === 0 || i === 10) web.push([at(f - (i ? 1 : 0), i ? -a : a)]);
    else web.push(top ? [at(f - 1, -a, wall[f - 1]), at(f, a, wall[f - 1])] : [at(f, a, wall[f - 1]), at(f - 1, -a, wall[f - 1])]);
  }
  const knuckles = rows[rows.length - 1], end = (v: number[]) => v[v.length - 1];
  for (let col = 0; col < COLS; col++) {
    cage.face(knuckles[col], knuckles[(col + 1) % COLS], web[(col + 1) % COLS][0], end(web[col]));
    if (web[col].length > 1) cage.face(knuckles[col], web[col][1], web[col][0]);
  }
  // (the sides of two toes at the gap between them, and the wall across it)
  const flank = [1, 2, 3, 4].map((f) => [at(f - 1, -Math.PI / 2, wall[f - 1]), at(f, Math.PI / 2, wall[f - 1])]);
  flank.forEach(([a, b], k) => {
    const over = web[TOP(2 * k + 2)], under = web[BOTTOM(2 * k + 2)];
    cage.face(over[0], over[1], b, a);
    cage.face(a, b, under[0], under[1]);
  });
  F.forEach((f, i) => {
    let last = [web[TOP(2 * i + 1)][0], end(web[TOP(2 * i)]), i ? flank[i - 1][1] : web[INNER][0], web[BOTTOM(2 * i)][0], web[BOTTOM(2 * i + 1)][0], end(web[BOTTOM(2 * i + 2)]), i < 4 ? flank[i][0] : web[OUTER][0], web[TOP(2 * i + 2)][0]];
    // (its first loop clear of the walls either side of it, which a short toe beside a long one has far along it)
    const tc = f.len - f.r, clear = Math.max(...[i - 1, i].map((k) => (wall[k] ?? 0) - f.z)) + 0.5 * f.r;
    for (const s of [Math.max(0.3 * f.len, clear), 0.54 * f.len, tc, tc + 0.5 * f.r, tc + 0.84 * f.r]) {
      const loop = last.map((_, k) => add(f.on(s, (k * Math.PI) / 4, p)));
      for (let k = 0; k < 8; k++) cage.face(last[k], last[(k + 1) % 8], loop[(k + 1) % 8], loop[k]);
      last = loop;
    }
    cage.face(...last);
  });
  const skin = cage.orient().smooth(KEEP), sink = c.m(channel), from = sink.idx.length;
  // (the sole stands on the ground)
  for (const v of skin.p) if (v.y < 0) v.y = 0;
  skin.emit(sink, side === 'R');
  return { from, to: sink.idx.length };
}
