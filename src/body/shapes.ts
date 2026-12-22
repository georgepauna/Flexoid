import { BufferAttribute, Material, Mesh, Vector3 } from 'three';
import { FE, FM, FN } from '../core/face';
import { DEG, clamp, hyp, lerp, smoothstep as ss } from '../core/math';
import { EYE_SHAPES, EyeShape, FACE_SHAPES, FaceShape, GAZE, HEAD_SHAPES, HeadShape } from '../expression';
import { headNormals, HeadGrid, HH, inside, LID_GAP } from './head';

/** The shapes of a face that moves (`expression.ts` names them and drives them), laid over a built head, its eyes and what is worn on it. */

/** The shapes of the mouth: what a covered mouth does less of, and what lies on the lips goes along with. */
const MOUTH_SHAPES: HeadShape[] = ['smile', 'frown', 'stretch', 'pucker', 'sneer', 'smirkLeft', 'smirkRight', 'press', 'pout', 'bare', 'puff'];
/** What is no more or less for being drawn or real. */
const WHOLE = new Set<HeadShape>(['mouthOpen', 'blink', 'winkLeft', 'winkRight', 'press']);
const STIFF = new Set(['metal', 'plastic', 'glass', 'glow']);
// the chin drops this far with the mouth wide open, on a life-size head: a shout, a yawn, a laugh from the belly
// (speech is half of it at most)
const JAW_DROP = 0.016;
// the jaw hangs from a hinge in front of the ear, this high above the chin
const JAW_HINGE = FE * HH - 0.012;
// a covered mouth moves this much of the way: enough to see someone speak behind a mask
const QUIET = 0.4;
/** How much smaller the irises are at `irisSmall` 1. */
const IRIS_SMALL = 0.2;

/** How much of the jaw's swing a point takes. `line` is the height of the mouth line over it, `lens` how far the lips part there. */
function jawWeight(g: HeadGrid, x: number, y: number, z: number, line: number, lens: number): number {
  const U = g.U;
  const zf = (z - g.headZ) / U;
  if (zf <= 0) return 0;
  // the jaw ends at the mouth in front and runs up to its hinge at the side
  const a = Math.atan2(Math.abs(x), z - g.headZ) / DEG;
  const sep = lerp(line, g.chinY + JAW_HINGE * U, ss(35, 85, a));
  const ramp = ss(0, 0.014 * U, sep - y);
  // what hangs from the chin swings with it and comes to rest further down
  return (ramp + (1 - ramp) * lens) * ss(0, 0.03, zf) * ss(-0.09, -0.01, (y - g.chinY) / U);
}

/** The jaw's swing at a point, wide open: down by its distance in front of the hinge, and a little back. */
function jawMove(g: HeadGrid, y: number, z: number, w: number, out: Float32Array, o: number): void {
  const U = g.U;
  const arm = clamp((z - g.headZ) / U / 0.085, 0, 1.2);
  const hang = clamp((g.chinY + JAW_HINGE * U - y) / U / 0.1, 0, 1.2);
  out[o + 1] = -JAW_DROP * U * w * arm;
  out[o + 2] = -0.3 * JAW_DROP * U * w * hang * Math.min(1, arm * 1.5);
}

/**
 * What an opening mouth does besides the jaw's swing: its corners come in and down, so that it is a round hole and not a
 * slot let down at the front, and the upper lip (`over`) lifts a little off the teeth in the middle. `dy` over the line.
 */
function gape(x: number, dy: number, wm: number, U: number, over: boolean, out: Float32Array, o: number): void {
  const ax = Math.abs(x), k = ax / wm;
  if (k > 2.2 || Math.abs(dy) > 0.03) return;
  const c = (k < 1 ? Math.pow(k, 2.4) : Math.exp(-Math.pow((ax - wm) / 0.013, 2))) * Math.exp(-Math.pow(dy / 0.0095, 2));
  out[o] -= Math.sign(x) * 0.0028 * c * U;
  out[o + 1] += (-0.0042 * c + (over && k < 1 ? 0.0012 * (1 - k * k) * Math.exp(-Math.pow(dy / 0.008, 2)) : 0)) * U;
  out[o + 2] -= 0.0008 * c * U;
}

const g2 = (dx: number, sx: number, dy: number, sy: number) => Math.exp(-(dx * dx) / (sx * sx) - (dy * dy) / (sy * sy));

/** The cheek of a smile, at a place on the face: the ball it is pushed up into, and the fold it ends in, from the wing of the nose round the corner of the mouth (each 0..1). */
function cheek(g: HeadGrid, ax: number, y: number): { ball: number; crease: number; fx: number } {
  const { wide, noseW } = g.look, yF = FN * HH + 0.0063, ym = FM * HH, fx = ax - 0.0165 * noseW - (yF - y) * 0.66 * (g.mouth.w / 0.0272), from = ax - 0.0405 * wide;
  return {
    fx,
    ball: g2(from, from > 0 ? 0.023 : 0.0145, y - 0.0735, y > 0.0735 ? 0.0175 : 0.0155) * ss(-0.003, 0.006, fx),
    crease: Math.exp(-Math.pow(fx / (fx > 0 ? 0.0032 : 0.0075), 2)) * ss(ym - 0.008, ym + 0.012, y) * (1 - ss(yF - 0.002, yF + 0.006, y)),
  };
}

/**
 * What a shape does to the colour of the skin, as a colourist would lay it over the form: a cheek pushed up by a smile
 * is rosier, with shade under it and its fold drawn. Added to the vertex colours of the head, rows × cols × 3.
 */
function headTints(g: HeadGrid): Partial<Record<HeadShape, Float32Array>> {
  const { rows, cols, X, Y, F, row } = g, out: Partial<Record<HeadShape, Float32Array>> = {};
  const lay = (name: HeadShape, at: (x: number, y: number) => [number, number, number]) => {
    const t = (out[name] = new Float32Array(rows * cols * 3));
    for (let i = 1; i <= row.eyeLo; i++) {
      if (i >= row.lineL && i <= row.lineU) continue;
      for (let j = 0; j < cols; j++) if (F[i * cols + j] > 0) t.set(at(X[i * cols + j], Y[i * cols + j]).map((v) => v * F[i * cols + j]), (i * cols + j) * 3);
    }
  };
  // (a drawn fold is lighter-handed on a soft face)
  const pen = 0.3 * (1 - 0.4 * g.soft), wide = g.look.wide;
  const smile = (x: number, y: number, m: number): [number, number, number] => {
    const { ball, fx } = cheek(g, Math.abs(x), y), yF = FN * HH + 0.0063;
    const line = Math.exp(-Math.pow((fx - 0.0004) / 0.0019, 2)) * ss(FM * HH + 0.004, FM * HH + 0.014, y) * (1 - ss(yF - 0.006, yF + 0.003, y));
    const under = g2(Math.abs(x) - 0.047 * wide, 0.014, y - 0.0535, 0.0075) * ss(0, 0.007, fx), glow = ball * ball;
    return [(0.05 * glow - 0.09 * under - pen * line) * m, (-0.1 * glow - 0.16 * under - 1.25 * pen * line) * m, (-0.12 * glow - 0.16 * under - 1.25 * pen * line) * m];
  };
  lay('smile', (x, y) => smile(x, y, 1));
  lay('smirkLeft', (x, y) => smile(x, y, ss(-0.3 * g.mouth.w, 0.5 * g.mouth.w, x)));
  lay('smirkRight', (x, y) => smile(x, y, ss(-0.3 * g.mouth.w, 0.5 * g.mouth.w, -x)));
  // (blood goes to a cheek that is blown out)
  lay('puff', (x, y) => {
    const k = g2(Math.abs(x) - 0.045 * wide, 0.018, y - 0.055, 0.018);
    return [0.03 * k, -0.1 * k, -0.1 * k];
  });
  return out;
}

/** Where every vertex of the head grid goes for each shape at full strength: offsets in reference space, rows × cols. */
export function headShapes(g: HeadGrid): Record<HeadShape, Float32Array> {
  const { rows, cols, P, X, Y, F, N, row, U } = g;
  const S = Object.fromEntries(HEAD_SHAPES.map((n) => [n, new Float32Array(rows * cols * 3)])) as Record<HeadShape, Float32Array>;
  const { mouthOpen, blink } = S;
  const at = (i: number, j: number) => (i * cols + j) * 3;

  for (let j = 0; j < cols; j++) {
    const sM = X[row.lineM * cols + j] / g.mouth.w;
    // (an open mouth is round: the lower lip hangs in a bow, not in a point)
    const inM = Math.abs(g.ang[j]) < 90 && Math.abs(sM) < 1, lens = inM ? Math.pow(1 - sM * sM, 0.6) : 0;
    const yL = P[at(row.lineL, j) + 1], yU = P[at(row.lineU, j) + 1];
    const weigh = (i: number, lower: boolean) => jawWeight(g, P[at(i, j)], P[at(i, j) + 1], P[at(i, j) + 2], lower ? yL : yU, lower ? lens : 0);
    for (let i = 0; i < rows; i++) {
      const o = at(i, j);
      if (inM && i > row.lineL && i < row.lineU) continue;
      const w = weigh(i, i <= row.lineL);
      if (w > 0) jawMove(g, P[o + 1], P[o + 2], w, mouthOpen, o);
      if (Math.abs(g.ang[j]) < 90) gape(X[i * cols + j], Y[i * cols + j] - Y[row.lineM * cols + j], g.mouth.w, U * F[i * cols + j], i >= row.lineU || !inM, mouthOpen, o);
    }
    if (inM) {
      // the inside of the mouth: the lower teeth and the tongue go with the jaw, the upper teeth stay
      const e = inside(sM), oL = at(row.lineL, j), oU = at(row.lineU, j);
      for (let i = row.lineL + 1; i < row.lineU; i++) {
        const o = at(i, j), own = i > row.lineM ? 0 : i === row.lineM ? 0.4 : 0.94, lip = i > row.lineM ? oU : oL;
        jawMove(g, P[oL + 1], P[oL + 2], own, mouthOpen, o);
        for (let k = 0; k < 3; k++) mouthOpen[o + k] = lerp(i === row.lineM ? (mouthOpen[oL + k] + mouthOpen[oU + k]) / 2 : mouthOpen[lip + k], mouthOpen[o + k], e);
      }
    }
  }

  // ---- eyelids: each edge goes round the eyeball to where it is sent, and the skin of the lid unfolds after it ----
  const R = g.eye.radius;
  const RL = R + LID_GAP * U;
  /** `to`: where the lower and the upper edge go, given where they are (heights) and the fold over the upper one. `shut`: they meet, and the dark between them folds away. */
  const lids = (out: Float32Array, to: (yL: number, yU: number, yFold: number) => [number, number], shut: boolean, side = 0) => {
    for (let j = 0; j < cols; j++) {
      if (Math.abs(g.ang[j]) >= 90) continue;
      const xe = X[row.lidU * cols + j];
      if (Math.abs((Math.abs(xe) - g.eye.xc) / g.eye.w) >= 1 || (side && xe * side < 0)) continue;
      const C = xe >= 0 ? g.eye.centreL : g.eye.centreR;
      const ball = (x: number, y: number, r: number) => {
        const rr = r * r - (x - C.x) * (x - C.x) - (y - C.y) * (y - C.y);
        return rr > 0 ? C.z + Math.sqrt(rr) : -Infinity;
      };
      const yU = P[at(row.lidU, j) + 1], yL = P[at(row.lidL, j) + 1];
      const [tL, tU] = to(yL, yU, P[at(row.crease, j) + 1]);
      // where a point of a lid ends up in depth: on the lid's own sphere where the eyeball is behind it, and far enough
      // out that it clears the ball on the way there (a shape moves in a straight line, and an eyeball is round)
      const clear = (x: number, y: number, z: number, y1: number, z1: number) => {
        for (const t of [0.25, 0.5, 0.75]) z1 = Math.max(z1, z + (ball(x, y + (y1 - y) * t, R) + 0.0003 * U - z) / t);
        return z1;
      };
      const settle = (x: number, y: number, z: number, y1: number) => clear(x, y, z, y1, Math.max(z, ball(x, y1, RL)));
      const zU = settle(P[at(row.lidU, j)], yU, P[at(row.lidU, j) + 2], tU), zL = settle(P[at(row.lidL, j)], yL, P[at(row.lidL, j) + 2], tL);
      const n = row.lidU - row.lidL;
      for (let i = row.eyeLo + 1; i < row.eyeHi; i++) {
        const o = at(i, j);
        const x = P[o], y = P[o + 1], z = P[o + 2];
        let y1: number, z1: number;
        if (i > row.lidL && i < row.lidU) {
          if (shut) {
            // the dark of the open eye folds away between the two edges
            y1 = tL;
            z1 = lerp(zL, zU, (i - row.lidL) / n) - 0.0003 * U;
            // (the under side of a lid's edge lies on the ball, in front of it: that goes round the ball as the edge does)
            if (z > ball(x, y, R)) z1 = clear(x, y, z, y1, z1);
          } else {
            // between edges that stay apart each keeps its place: the turn of an edge on the ball, the dark behind it
            y1 = tL + ((y - yL) / Math.max(1e-9, yU - yL)) * (tU - tL);
            const turn = n >= 3 && (i === row.lidL + 1 || i === row.lidU - 1), was = ball(x, y, R), now = ball(x, y1, R);
            // (at a corner of the eye there is no dark: the skin between the ends of the lids is in front of the ball, and stays there)
            z1 = !isFinite(was) || !isFinite(now) ? z : turn ? now + 0.0001 * U : z > was ? now + (z - was) : Math.min(z, now - 0.0006 * U);
          }
        } else {
          // the edge of a lid travels whole, lashes and all; the skin unfolds from under the brow
          if (i >= row.lidU) y1 = y + (tU - yU) * (1 - Math.pow((i - row.lidU) / (row.eyeHi - row.lidU), 1.7));
          else y1 = y + (tL - yL) * (1 - Math.pow((row.lidL - i) / (row.lidL - row.eyeLo), 1.7));
          z1 = settle(x, y, z, y1);
        }
        out[o + 1] = y1 - y;
        out[o + 2] = z1 - z;
      }
    }
  };
  // the upper lid comes down to meet the lower, which rises a little
  lids(blink, (yL, yU) => [lerp(yL, yU, 0.18), lerp(yL, yU, 0.18)], true);
  lids(S.squint, (yL, yU) => [lerp(yL, yU, 0.4), lerp(yL, yU, 0.9)], false);
  // (the upper lid goes up under its own fold, most of the way to it)
  lids(S.wide, (yL, yU, yFold) => [yL - 0.06 * (yU - yL), yU + 0.85 * Math.max(0, yFold - yU)], false);
  // a wink: one eye shut, and squeezed, so the lids meet higher than in a blink
  lids(S.winkLeft, (yL, yU) => [lerp(yL, yU, 0.32), lerp(yL, yU, 0.32)], true, 1);
  lids(S.winkRight, (yL, yU) => [lerp(yL, yU, 0.32), lerp(yL, yU, 0.32)], true, -1);

  // ---- skin: the features slide over the skull, each by so much to the side, up and out ----
  const wm = g.mouth.w, ym = FM * HH, yN = FN * HH, ye = g.eye.ye, xc = g.eye.xc;
  const { wide, noseW } = g.look;
  const sm = (a: number, b: number, v: number) => (a === b ? (v >= a ? 1 : 0) : ss(a, b, v));
  for (let j = 0; j < cols; j++) {
    if (Math.abs(g.ang[j]) >= 90) continue;
    // (how much of this column is an eye's: there the lids are moved by their own rules, and nothing else moves them)
    const eyed = 1 - ss(1, 1.7, Math.abs((Math.abs(X[row.lidU * cols + j]) - xc) / g.eye.w));
    const yLine = Y[row.lineM * cols + j];
    // how far round the head a brow reaches, and how far down it can come: not onto the fold of the lid under it
    const bx = 1 - ss(50, 78, Math.abs(g.ang[j])), room = (0.9 * (P[at(row.eyeHi, j) + 1] - P[at(row.crease, j) + 1])) / U;
    for (let i = 1; i < rows; i++) {
      const v = i * cols + j, fw = F[v];
      if (fw <= 0 || (i > row.lineL && i < row.lineU && Math.abs(X[v]) < wm)) continue;
      const o = v * 3, x = X[v], y = Y[v], ax = Math.abs(x), sgn = x >= 0 ? 1 : -1;
      const nx = N[o], ny = N[o + 1], nz = N[o + 2];
      const lx = hyp(1 - nx * nx, nx * ny, nx * nz), ly = hyp(nx * ny, 1 - ny * ny, ny * nz);
      if (lx < 0.2 || ly < 0.2) continue;
      // (the rows of an eye: free below it and from the brow up, the lids' own between)
      const lidded = i <= row.eyeLo ? 1 : i < row.lidL ? sm(row.lidL, row.eyeLo, i) : i <= row.crease ? 0 : i < row.eyeHi ? sm(row.crease, row.eyeHi, i) : 1;
      const free = (1 - eyed * (1 - lidded)) * fw;
      const move = (out: Float32Array, dx: number, dy: number, dn: number) => {
        out[o] += ((dx * (1 - nx * nx)) / lx - (dy * nx * ny) / ly + dn * nx) * U * free;
        out[o + 1] += ((-dx * nx * ny) / lx + (dy * (1 - ny * ny)) / ly + dn * ny) * U * free;
        out[o + 2] += ((-dx * nx * nz) / lx - (dy * ny * nz) / ly + dn * nz) * U * free;
      };

      // ---- brows: the skin from the fold of the lid up to the hairline, most of it at the brow itself ----
      const br = bx * (i <= row.crease ? 0 : i < row.eyeHi ? 0.9 * sm(row.crease, row.eyeHi, i) : i <= row.brow ? lerp(0.9, 1, (i - row.eyeHi) / Math.max(1, row.brow - row.eyeHi)) : Math.pow(Math.max(0, 1 - (i - row.brow) / Math.max(1, row.top - row.brow)), 1.3));
      if (br > 0) {
        // along a brow: 0 at its inner end, 1 at its tail
        const t = clamp((ax - 0.0075) / 0.045, 0, 1);
        const inner = 1 - ss(0.05, 0.85, t), tail = ss(0.5, 1, t);
        move(S.browUp, 0, 0.0075 * br * (0.85 + 0.15 * ss(0.008, 0.03, ax)), 0);
        // (knit: down hard at the inner ends, which come together and stand out, and the tails a little up: a slant)
        move(S.browDown, -sgn * 0.0026 * inner * ss(0.0015, 0.008, ax) * br, (0.0012 * tail - Math.min(room, 0.001 + 0.0068 * inner)) * br, 0.0008 * inner * br);
        move(S.browSad, -sgn * 0.0012 * (1 - ss(0, 0.6, t)) * ss(0.0015, 0.008, ax) * br, (0.0075 * (1 - ss(0, 0.62, t)) - Math.min(room, 0.0028 * tail)) * br, 0);
        // one brow cocked: up in an arch, most at its middle and tail, and the other one a little down and in
        const arch = 0.0088 * br * (0.5 + 0.5 * ss(0.05, 0.55, t)), sink = Math.min(room, 0.0006 + 0.0022 * inner) * br;
        move(sgn > 0 ? S.browLeft : S.browRight, 0, arch, 0);
        move(sgn > 0 ? S.browRight : S.browLeft, -sgn * 0.0008 * inner * ss(0.0015, 0.008, ax) * br, -sink, 0);
        // a wink draws that brow down a little over the eye
        move(sgn > 0 ? S.winkLeft : S.winkRight, 0, -Math.min(room, 0.0018) * br * (1 - 0.5 * tail), 0);
      }

      // ---- mouth: what the corners do, the lips between them follow by how far along they are ----
      const dy = y - yLine, k = ax / wm;
      if (y < yN + 0.03 && ax < wm + 0.06) {
        const past = (r: number) => Math.exp(-Math.pow((ax - wm) / r, 2));
        const out1 = k < 1 ? Math.pow(k, 1.7) : past(0.022), out2 = k < 1 ? Math.pow(k, 1.2) : past(0.02), out3 = k < 1 ? k : past(0.02);
        const corner = g2(ax - wm - 0.002, 0.0075, dy, 0.0085);
        // A smile. The corners go out, back and a little up, and level off as they arrive: a line that is steepest at its
        // very end is a cut in a face, not a smile. The lips draw thin over the teeth. And what makes it one is over
        // them: the cheek is pushed up into a ball under the eye, and ends in a fold from the wing of the nose round the
        // corner of the mouth, which is a dent there.
        const rise = k < 1 ? 0.45 * k * k + 0.55 * ss(0.1, 1, k) : past(0.021), vs = Math.exp(-Math.pow(dy / (dy > 0 ? 0.02 : 0.016), 2));
        const { ball, crease } = cheek(g, ax, y);
        const dent = g2(ax - wm - 0.0025, 0.0058, dy, 0.0085);
        const thin = -0.16 * dy * g2(x, 0.95 * wm, dy, 0.0105), taut = g2(x, 0.9 * wm, dy, 0.012);
        const smile = (out: Float32Array, m: number, more: number, side: number) =>
          move(out, sgn * (0.006 * more * out2 * vs + 0.0011 * g2(ax - 0.0125 * noseW, 0.006, y - yN - 0.006, 0.007)) * m + side, (0.0056 * more * rise * vs + 0.0046 * ball + thin) * m, (0.0085 * ball - 0.0019 * crease - 0.0018 * dent - 0.0011 * taut) * m);
        smile(S.smile, 1, 1, 0);
        // a frown: the corners down, the middle of the lower lip up against the upper, the chin bunched under it
        const vf = Math.exp(-Math.pow(dy / (dy > 0 ? 0.013 : 0.02), 2));
        move(S.frown, sgn * 0.0008 * out2 * vf, -0.0064 * out1 * vf + 0.0016 * g2(x, 0.012, dy + 0.006, 0.009), 0.0012 * g2(x, 0.014, y - 0.02, 0.01));
        // stretched: wide along the teeth and thin
        const vt = Math.exp(-Math.pow(dy / 0.017, 2));
        move(S.stretch, sgn * 0.006 * out3 * vt, -0.0008 * out1 * vt - 0.2 * dy * g2(x, 0.8 * wm, dy, 0.011), -0.0012 * corner);
        // drawn together: narrow, full and forward, the cheeks sucked in beside it
        const vp = Math.exp(-Math.pow(dy / 0.015, 2));
        move(S.pucker, -sgn * 0.0085 * (k < 1 ? k : Math.exp(-Math.pow((ax - wm) / 0.016, 2))) * vp, 0.22 * dy * g2(x, 0.016, dy, 0.011), 0.0042 * g2(x, 0.013, dy, 0.0085) - 0.0012 * g2(ax - 0.03, 0.012, dy - 0.004, 0.014));
        // a sneer: the upper lip off the lower, most over the eye teeth; the wings of the nose and the cheeks beside it go up
        const lip = i >= row.lineU ? 1 : 0, bare = (0.5 + 0.5 * Math.exp(-Math.pow((ax - 0.5 * wm) / (0.38 * wm), 2))) * (1 - ss(0.8, 1.1, k));
        move(S.sneer, 0, 0.0036 * lip * bare * Math.exp(-Math.pow(Math.max(0, dy) / 0.015, 2)) + 0.0026 * g2(ax - 0.0125 * noseW, 0.007, y - yN - 0.005, 0.008) + 0.0018 * g2(ax - 0.024, 0.011, y - yN - 0.014, 0.012), 0.0009 * g2(ax - 0.013 * noseW, 0.006, y - ye + 0.014, 0.008));
        // a smirk: one corner up, out and back as in a smile and a little further, the cheek over it rising, and the
        // whole mouth drawn a little that way; the other corner stays
        for (const [out, side] of [[S.smirkLeft, 1], [S.smirkRight, -1]] as const) {
          const on = ss(-0.3 * wm, 0.5 * wm, x * side);
          smile(out, on, 1.25, side * 0.0014 * Math.exp(-Math.pow(ax / (1.3 * wm), 2)) * vs);
        }
        // pressed: the lips rolled in against each other, half as thick, a little wider and flat against the teeth,
        // and the chin up under them
        const flat = g2(x, 0.95 * wm, dy, 0.011);
        move(S.press, sgn * 0.0022 * out3 * vt, -0.7 * dy * flat + 0.0014 * g2(x, 0.014, y - 0.02, 0.01), -0.0018 * flat - 0.0018 * corner);
        // a pout: the lower lip up and out over the upper, which it pushes up a little; the chin bunched, the
        // corners down and in
        const under = g2(x, 0.017, dy + 0.0065, 0.008), over = g2(x, 0.016, dy - 0.005, 0.007), boss = g2(x, 0.015, y - 0.02, 0.011);
        move(S.pout, -sgn * 0.003 * (k < 1 ? k : Math.exp(-Math.pow((ax - wm) / 0.016, 2))) * vp, 0.0052 * under + 0.0016 * over + 0.003 * boss - 0.0034 * out1 * vf, 0.0062 * under + 0.002 * over + 0.0016 * boss);
      }
      // the teeth bared: the upper lip up off them, evenly nearly to the corners, the lower one a little down, and the wings of the nose spread
      if (y < yN + 0.02 && ax < wm + 0.02) {
        const dy = y - yLine, all = 1 - ss(0.6, 1.06, ax / wm);
        if (i >= row.lineU) move(S.bare, 0, 0.0056 * all * Math.exp(-Math.pow(dy / 0.0125, 2)) * (1 - ss(0.012, 0.0195, dy)), -0.0008 * all * Math.exp(-Math.pow(dy / 0.008, 2)));
        else move(S.bare, 0, -0.0026 * all * Math.exp(-Math.pow(dy / 0.011, 2)), -0.0006 * all * Math.exp(-Math.pow(dy / 0.008, 2)));
      }
      // the cheeks blown out: round from the lips, which hold it in, to the side of the jaw
      if (y < ye && ax > 0.4 * wm) {
        const cx = ax - 0.047 * wide, full = g2(cx, cx > 0 ? 0.0225 : 0.0165, y - 0.05, 0.0225) * ss(0.7 * wm, 1.5 * wm, ax + 0.4 * Math.abs(y - ym));
        move(S.puff, 0, 0, 0.012 * full + 0.0012 * g2(ax - 0.5 * wm, 0.012, y - ym - 0.012, 0.006));
      }
      // narrowed eyes push the cheeks up under them
      move(S.squint, 0, 0.0016 * g2(ax - xc, 0.02, y - ye + 0.024, 0.011), 0.0008 * g2(ax - xc, 0.018, y - ye + 0.022, 0.009));
      // and so does an eye that winks, on its own side
      move(sgn > 0 ? S.winkLeft : S.winkRight, 0, 0.0024 * g2(ax - xc, 0.02, y - ye + 0.024, 0.011), 0.001 * g2(ax - xc, 0.018, y - ye + 0.022, 0.009));
    }
  }
  // The inside of the mouth stays where it is while the lips slide over it (or gives way where they are pressed back on
  // it), but comes along at the corners, where the two are one skin. Past them those rows are skin, and stay evenly between the two.
  for (const name of ['mouthOpen', ...MOUTH_SHAPES] as const)
    for (let j = 0; j < cols; j++) {
      const s = X[row.lineM * cols + j] / wm, oL = at(row.lineL, j), oU = at(row.lineU, j), out = S[name];
      if (Math.abs(g.ang[j]) >= 90 || Math.abs(s) >= 1) {
        for (let i = row.lineL + 1; i < row.lineU; i++) for (let k = 0; k < 3; k++) out[at(i, j) + k] = lerp(out[oL + k], out[oU + k], (i - row.lineL) / (row.lineU - row.lineL));
        continue;
      }
      if (name === 'mouthOpen') continue;
      const e = inside(s), back = Math.min(0, out[oL + 2], out[oU + 2]);
      for (let i = row.lineL + 1; i < row.lineU; i++) for (let k = 0; k < 3; k++) out[at(i, j) + k] = lerp((out[oL + k] + out[oU + k]) / 2, k === 2 ? back : 0, e);
    }
  // (the falloffs run on for ever, and a file lists every vertex that moves: what goes less than a fiftieth of a millimetre stays)
  for (const name of [...MOUTH_SHAPES, 'browUp', 'browDown', 'browSad', 'browLeft', 'browRight', 'squint', 'winkLeft', 'winkRight'] as const) {
    const out = S[name];
    for (let o = 0; o < out.length; o += 3) if (hyp(out[o], out[o + 1], out[o + 2]) < 0.00002 * U) out[o] = out[o + 1] = out[o + 2] = 0;
  }
  return S;
}

/**
 * Where the vertices of the eye mesh go for each of the eyes' shapes: the irises (`g.eye.discs`) turn about the middle
 * of their eyeballs, as far as `GAZE` says, or draw in to their own middles. Offsets for every vertex of the mesh, at
 * the character's scale `K`; the white stays where it is.
 */
export function eyeShapes(g: HeadGrid, K: number, count: number, pos: (i: number, out: Vector3) => Vector3): Record<EyeShape, Float32Array> {
  const S = Object.fromEntries(EYE_SHAPES.map((n) => [n, new Float32Array(count * 3)])) as Record<EyeShape, Float32Array>;
  const p = new Vector3(), q = new Vector3(), axis = new Vector3();
  const off = new Vector3();
  // how far turning the eye takes `v`: a point of the iris from the ball's middle, or what a small iris adds to one
  const turned = (out: Float32Array, i: number, about: 'x' | 'y', by: number, v = p) => {
    const c = Math.cos(by), s = Math.sin(by);
    if (about === 'y') q.set(v.x * c + v.z * s, v.y, v.z * c - v.x * s);
    else q.set(v.x, v.y * c + v.z * s, v.z * c - v.y * s);
    q.sub(v).multiplyScalar(K).toArray(out, i * 3);
  };
  g.eye.discs.forEach((d, n) => {
    const C = n === 0 ? g.eye.centreL : g.eye.centreR;
    axis.set(Math.sign(C.x) * Math.sin(g.eye.turn), 0, Math.cos(g.eye.turn));
    for (let i = d.at; i < d.at + d.rows * (d.cols + 1) && i < count; i++) {
      pos(i, p).multiplyScalar(1 / K).sub(C);
      turned(S.lookLeft, i, 'y', GAZE.side);
      turned(S.lookRight, i, 'y', -GAZE.side);
      turned(S.lookUp, i, 'x', GAZE.up);
      turned(S.lookDown, i, 'x', -GAZE.down);
      // smaller: every point nearer to the line the eye looks along, and still on the ball
      const along = p.dot(axis), r = p.length();
      off.copy(p).addScaledVector(axis, -along).multiplyScalar(1 - IRIS_SMALL).addScaledVector(axis, along).setLength(r).sub(p);
      q.copy(off).multiplyScalar(K).toArray(S.irisSmall, i * 3);
      // (a shape is added as it lies: on an eye that has turned, what makes the iris small has to turn with it)
      turned(S.irisSmallLeft, i, 'y', GAZE.side, off);
      turned(S.irisSmallRight, i, 'y', -GAZE.side, off);
      turned(S.irisSmallUp, i, 'x', GAZE.up, off);
      turned(S.irisSmallDown, i, 'x', -GAZE.down, off);
    }
  });
  return S;
}

/** The meshes of a character that carry face shapes, by slot: what the shapes are laid over. */
export interface FaceMeshes {
  /** The head: "body_head". */
  head: Mesh;
  /** The eyes: "body_eye". */
  eye?: Mesh;
  /** Hair on the jaw and the lips, which goes where they go. */
  /** Brows and lashes, where they are hairs and not paint. */
  hairs?: { brow?: Mesh; lash?: Mesh };
  beard: Mesh[];
  /** Hats and masks: what lies close on the jaw rides on it (a chin strap, a cloth mask); a shell that stands clear stays as it is. */
  worn: Mesh[];
}

function setShapes(mesh: Mesh, shapes: Partial<Record<FaceShape, Float32Array>>, turns?: Partial<Record<FaceShape, Float32Array>>, tints?: Partial<Record<FaceShape, Float32Array>>): void {
  const geo = mesh.geometry;
  const list = FACE_SHAPES.filter((n) => shapes[n]).map((n) => {
    const attr = new BufferAttribute(shapes[n]!, 3);
    attr.name = n;
    return attr;
  });
  if (list.length) {
    geo.morphAttributes.position = list;
    geo.morphTargetsRelative = true;
    if (turns) geo.morphAttributes.normal = list.map((a) => Object.assign(new BufferAttribute(turns[a.name as FaceShape]!, 3), { name: a.name }));
    else delete geo.morphAttributes.normal;
    if (tints) geo.morphAttributes.color = list.map((a) => Object.assign(new BufferAttribute(tints[a.name as FaceShape]!, 3), { name: a.name }));
    else delete geo.morphAttributes.color;
  } else geo.morphAttributes = {};
  mesh.updateMorphTargets();
  if (!list.length) {
    // three keeps the old lists otherwise
    (mesh as any).morphTargetInfluences = undefined;
    (mesh as any).morphTargetDictionary = undefined;
  }
}

/**
 * Lay the face shapes over a built character. `K` is the character's scale (geometry is reference space × K).
 * Returns how far the mouth opens: 1, or less when something covers it.
 */
export function shapeFace(g: HeadGrid, K: number, meshes: FaceMeshes): number {
  const { rows, cols, P, row, U } = g;
  const vc = cols + 1;
  const ref = headShapes(g);

  // the skin of the lower face, to tell what lies on it from what stands off it
  const skin: number[] = [];
  for (let i = 0; i <= row.base; i++) for (let j = 0; j < cols; j++) if (Math.abs(g.ang[j]) < 100 && (i <= row.lineL || i >= row.lineU)) skin.push(P[(i * cols + j) * 3], P[(i * cols + j) * 3 + 1], P[(i * cols + j) * 3 + 2]);
  const off = (x: number, y: number, z: number): number => {
    let best = Infinity;
    for (let k = 0; k < skin.length; k += 3) {
      const d = (skin[k] - x) * (skin[k] - x) + (skin[k + 1] - y) * (skin[k + 1] - y) + (skin[k + 2] - z) * (skin[k + 2] - z);
      if (d < best) best = d;
    }
    return Math.sqrt(best) / U;
  };

  // is the mouth behind something? Look out from five places along the lips: a microphone hides one, a mask all of them
  const lips: number[] = [];
  for (const at of [0, -0.4, 0.4, -0.8, 0.8]) {
    let best = cols / 2;
    for (let j = 0; j < cols; j++) if (Math.abs(g.ang[j]) < 90 && Math.abs(g.X[row.lineM * cols + j] / g.mouth.w - at) < Math.abs(g.X[row.lineM * cols + best] / g.mouth.w - at)) best = j;
    lips.push((row.lineU * cols + best) * 3);
  }
  const hidden = lips.map(() => false);
  for (const mesh of meshes.worn) {
    const mat = mesh.material as Material;
    if (mat.transparent || mat.opacity < 1 || !mesh.geometry.index) continue;
    const pos = mesh.geometry.getAttribute('position').array, idx = mesh.geometry.index.array;
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
      const d = (pos[b + 1] - pos[c + 1]) * (pos[a] - pos[c]) + (pos[c] - pos[b]) * (pos[a + 1] - pos[c + 1]);
      if (Math.abs(d) < 1e-14) continue;
      for (let k = 0; k < lips.length; k++) {
        if (hidden[k]) continue;
        const x = P[lips[k]] * K, y = P[lips[k] + 1] * K;
        const u = ((pos[b + 1] - pos[c + 1]) * (x - pos[c]) + (pos[c] - pos[b]) * (y - pos[c + 1])) / d;
        const v = ((pos[c + 1] - pos[a + 1]) * (x - pos[c]) + (pos[a] - pos[c]) * (y - pos[c + 1])) / d;
        if (u >= 0 && v >= 0 && u + v <= 1 && u * pos[a + 2] + v * pos[b + 2] + (1 - u - v) * pos[c + 2] > P[lips[k] + 2] * K) hidden[k] = true;
      }
    }
  }
  // then it only stirs
  const open = hidden.filter(Boolean).length >= 4 ? QUIET : 1;
  // (the shapes were cut for a drawn face: a person's stirs less, but shuts its eyes and its mouth all the same)
  const calm = (name: HeadShape) => (g.hairs && !WHOLE.has(name) ? (name === 'smile' || name === 'puff' ? 0.66 : 0.78) : 1);
  const scale = (name: HeadShape) => (name === 'mouthOpen' || MOUTH_SHAPES.includes(name) ? K * open : K) * calm(name);

  // ---- the head ----
  const count = meshes.head.geometry.getAttribute('position').count;
  // (with which way the skin faces once it is there: a cheek that swells is seen by the light on it, hardly by its outline)
  const own = {} as Record<HeadShape, Float32Array>, turns = {} as Record<HeadShape, Float32Array>, tints = {} as Record<HeadShape, Float32Array>;
  const tint = headTints(g), plain = new Float32Array(count * 3);
  const N0 = headNormals(g, P), N1 = new Float32Array(P.length), moved = new Float32Array(P.length);
  for (const name of HEAD_SHAPES) {
    const out = (own[name] = new Float32Array(count * 3));
    const turn = (turns[name] = new Float32Array(count * 3)), hue = (tints[name] = tint[name] ? new Float32Array(count * 3) : plain), k = scale(name), part = k / K;
    for (let q = 0; q < P.length; q++) moved[q] = P[q] + ref[name][q] * part;
    headNormals(g, moved, N1);
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < vc; j++) {
        const from = (i * cols + (j % cols)) * 3, to = (g.base + i * vc + j) * 3;
        out[to] = ref[name][from] * k;
        out[to + 1] = ref[name][from + 1] * k;
        out[to + 2] = ref[name][from + 2] * k;
        // (less than a degree is not seen, and a file lists every vertex that turns)
        if (hyp(N1[from] - N0[from], N1[from + 1] - N0[from + 1], N1[from + 2] - N0[from + 2]) > 0.015) for (let q = 0; q < 3; q++) turn[to + q] = N1[from + q] - N0[from + q];
        if (tint[name]) for (let q = 0; q < 3; q++) hue[to + q] = tint[name]![from + q] * part;
      }
  }
  setShapes(meshes.head, own, turns, tints);

  // ---- the eyes ----
  if (meshes.eye && g.eye.discs.length) {
    const at = meshes.eye.geometry.getAttribute('position');
    setShapes(meshes.eye, eyeShapes(g, K, at.count, (i, out) => out.fromBufferAttribute(at, i)));
  }

  // ---- brows and lashes that are hairs: each goes where the skin it grows from goes ----
  for (const k of ['brow', 'lash'] as const) {
    const mesh = meshes.hairs?.[k], roots = g.hairs?.[k];
    if (!mesh || !roots) continue;
    const shapes: Partial<Record<FaceShape, Float32Array>> = {};
    for (const name of HEAD_SHAPES) {
      const out = new Float32Array(roots.length * 3), s = scale(name);
      let far = 0;
      for (let v = 0; v < roots.length; v++) for (let q = 0; q < 3; q++) far = Math.max(far, Math.abs((out[v * 3 + q] = ref[name][roots[v] * 3 + q] * s)));
      if (far > 0.0002 * U * K) shapes[name] = out;
    }
    setShapes(mesh, shapes);
  }

  // ---- what rides on the jaw and the lips ----
  const line = g.chinY + FM * HH * U;
  // the place on the lower face nearest a point: its column by the way round the head, then along that and its neighbours
  const nearest = (x: number, y: number, z: number): number => {
    const a = Math.atan2(x, z - g.headZ) / DEG;
    let lo = 0, hi = cols - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (g.ang[mid] < a) lo = mid + 1;
      else hi = mid;
    }
    let best = -1, bd = Infinity;
    for (let j = lo - 3; j <= lo + 2; j++)
      for (let i = 1; i <= row.eyeLo; i++) {
        if (i > row.lineL && i < row.lineU) continue;
        const v = i * cols + ((j + cols) % cols), o = v * 3, d = (P[o] - x) * (P[o] - x) + (P[o + 1] - y) * (P[o + 1] - y) + (P[o + 2] - z) * (P[o + 2] - z);
        if (d < bd) (bd = d), (best = v);
      }
    return best;
  };
  const ride = (mesh: Mesh, hair: boolean) => {
    const pos = mesh.geometry.getAttribute('position');
    // steel does not smile: what is stiff goes with the jaw it is strapped to, not with the lips and the cheeks
    const stiff = !hair && STIFF.has((mesh.material as Material).userData?.kind);
    const shapes: Partial<Record<FaceShape, Float32Array>> = {}, far: Partial<Record<FaceShape, number>> = {};
    const out = (name: HeadShape) => (shapes[name] ??= new Float32Array(pos.count * 3));
    for (let v = 0; v < pos.count; v++) {
      const x = pos.getX(v) / K, y = pos.getY(v) / K, z = pos.getZ(v) / K;
      // within a finger's breadth of the skin it goes all the way; a helmet's chin bar does not go at all
      let lies = hair ? 1 : -1;
      const on = () => (lies < 0 ? (lies = 1 - ss(0.012, 0.03, off(x, y, z))) : lies);
      const jaw = jawWeight(g, x, y, z, line, 0), w = jaw > 0 ? jaw * on() : 0;
      if (w > 1e-4) {
        jawMove(g, y, z, w * K * open, out('mouthOpen'), v * 3);
        if (!stiff && z > g.headZ) gape(x / U, (y - line) / U, g.mouth.w, U * K * open * on(), false, shapes.mouthOpen!, v * 3);
        far.mouthOpen = Math.max(far.mouthOpen ?? 0, -shapes.mouthOpen![v * 3 + 1]);
      }
      // and with the skin under it where the lips and the cheeks move
      if (stiff || z <= g.headZ || y > g.chinY + (FE - 0.07) * HH * U || y < g.chinY - 0.03 * U || on() <= 1e-4) continue;
      const from = nearest(x, y, z) * 3;
      for (const name of MOUTH_SHAPES) {
        const k = K * open * on() * calm(name), dx = ref[name][from] * k, dy = ref[name][from + 1] * k, dz = ref[name][from + 2] * k, d = hyp(dx, dy, dz);
        if (d < 1e-5 * U * K) continue;
        out(name).set([dx, dy, dz], v * 3);
        far[name] = Math.max(far[name] ?? 0, d);
      }
    }
    // what moves less than a millimetre is left as it is: a shape costs memory in every copy of the mesh
    for (const name of HEAD_SHAPES) if ((far[name] ?? 0) <= 0.001 * U * K) delete shapes[name];
    setShapes(mesh, shapes);
  };
  for (const mesh of meshes.beard) ride(mesh, true);
  for (const mesh of meshes.worn) ride(mesh, false);
  return open;
}
