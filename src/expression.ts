import { BufferAttribute, Material, Matrix4, Mesh, Object3D, Vector3 } from 'three';
import { DEG, clamp, lerp, smoothstep as ss, hyp } from './core/math';
import { FE, FM, FN, headNormals, HH, inside, LID_GAP, HeadGrid } from './body/head';

/**
 * A face that moves. Shapes lie over the head and the eyes as morph targets, in the
 * built character and in the exported file under the same names.
 *
 * On the head:
 *
 *   mouthOpen  the jaw swings down and the lips part
 *   blink      the eyelids close over the eyes
 *   smile      the corners of the mouth go up and out, and the cheeks rise
 *   frown      the corners go down, the lower lip pushes up
 *   stretch    the mouth is pulled wide and thin: a grimace, gritted teeth
 *   pucker     the lips draw together and push forward: "oo", a whistle
 *   sneer      the upper lip lifts off the lower and the nose wrinkles
 *   browUp     the brows rise
 *   browDown   the brows come down and together
 *   browSad    their inner ends rise, the outer ones sink
 *   squint     the lower lids come up, the upper ones a little down
 *   wide       the upper lids draw back
 *   browLeft, browRight    that brow alone goes up in an arch, the other a little down: a brow cocked
 *   smirkLeft, smirkRight  that corner of the mouth alone goes up and back, and the mouth a little its way
 *   press      the lips are pressed together and rolled in, thin: something held back
 *   pout       the lower lip is pushed up and out, and the chin bunches under it
 *   winkLeft, winkRight    that eye alone shuts, the cheek under it coming up
 *
 * Left is the character's own left. A face has a side of its own (`Expression.side`): on a face of the other side
 * an expression's one-sided shapes are worn the other way round, so a cast does not all smirk alike.
 *
 * On the eyes, whose irises are discs of their own on the white:
 *
 *   lookLeft, lookRight, lookUp, lookDown   the irises go that way (left is the character's own left)
 *   irisSmall                               the irises shrink: a fright
 *
 * `Expression` drives them: a named expression (`EXPRESSIONS`), the playing clip's own (`act`), eyes that look
 * about and at things, blinks, and a mouth that talks. Nothing is rebuilt and no clip is touched.
 */
export const HEAD_SHAPES = ['mouthOpen', 'blink', 'smile', 'frown', 'stretch', 'pucker', 'sneer', 'browUp', 'browDown', 'browSad', 'squint', 'wide', 'browLeft', 'browRight', 'smirkLeft', 'smirkRight', 'press', 'pout', 'winkLeft', 'winkRight', 'bare', 'puff'] as const;
/**
 * The shapes of the eyes: where they look (left is the character's own), and an iris drawn small. The last four set
 * a small iris right on an eye that is turned: each is worn as much as `irisSmall` times the look it is named for.
 */
export const EYE_SHAPES = ['lookLeft', 'lookRight', 'lookUp', 'lookDown', 'irisSmall', 'irisSmallLeft', 'irisSmallRight', 'irisSmallUp', 'irisSmallDown'] as const;
export const FACE_SHAPES = [...HEAD_SHAPES, ...EYE_SHAPES] as const;
export type HeadShape = (typeof HEAD_SHAPES)[number];
export type EyeShape = (typeof EYE_SHAPES)[number];
export type FaceShape = (typeof FACE_SHAPES)[number];
/** The shapes of the mouth: what a covered mouth does less of, and what lies on the lips goes along with. */
const MOUTH_SHAPES: HeadShape[] = ['smile', 'frown', 'stretch', 'pucker', 'sneer', 'smirkLeft', 'smirkRight', 'press', 'pout', 'bare', 'puff'];
/** What is no more or less for being drawn or real. */
const WHOLE = new Set<HeadShape>(['mouthOpen', 'blink', 'winkLeft', 'winkRight', 'press']);
/** The shapes of one side, each with its twin of the other. */
const TWINS: [HeadShape, HeadShape][] = [['browLeft', 'browRight'], ['smirkLeft', 'smirkRight'], ['winkLeft', 'winkRight']];
const STIFF = new Set(['metal', 'plastic', 'glass', 'glow']);

// the chin drops this far with the mouth wide open, on a life-size head: a shout, a yawn, a laugh from the belly
// (speech is half of it at most)
const JAW_DROP = 0.016;
/** How far of that the mouth opens at the loudest syllable of `talking`. */
const SPEECH = 0.56;

/** The mouth for one sound of a line: how far open, how round and how wide (each 0 to 1), and how long it takes beside the others. */
export interface Sound {
  open: number;
  round: number;
  wide: number;
  len: number;
  /** The lips meet for it (an m, a b, a p), whatever the face holds them at. */
  shut?: boolean;
}
const sound = (open: number, round: number, wide: number, len: number): Sound => ({ open, round, wide, len });
const SHUT: Sound = { ...sound(0, 0.1, 0, 0.6), shut: true }, TONGUE = sound(0.2, 0, 0.2, 0.5), HISS = sound(0.14, 0, 0.35, 0.55);
// (by letter, not by phoneme: a spelling is near enough for a mouth seen from across a room, in most languages written in Latin letters)
const SOUNDS: Record<string, Sound> = {
  a: sound(0.85, 0, 0.15, 1), e: sound(0.48, 0, 0.5, 0.9), i: sound(0.26, 0, 0.7, 0.8), y: sound(0.26, 0, 0.7, 0.8), o: sound(0.62, 0.7, 0, 1), u: sound(0.3, 0.95, 0, 0.9),
  w: sound(0.2, 1, 0, 0.5), r: sound(0.22, 0.35, 0, 0.5), m: SHUT, b: SHUT, p: SHUT, f: sound(0.08, 0, 0.25, 0.6), v: sound(0.08, 0, 0.25, 0.6), s: HISS, z: HISS, t: HISS, c: HISS, j: HISS, x: HISS,
  l: TONGUE, n: TONGUE, d: TONGUE, k: TONGUE, g: TONGUE, h: sound(0.3, 0, 0.1, 0.4), q: TONGUE,
};
const REST = (len: number) => sound(0, 0, 0, len);
// letters that are one sound together, where a mouth shows the difference: the lips pushed out for sh, the tongue at
// the teeth for th, one long vowel for two letters (as English spells them, and near enough where others do)
const HUSH = sound(0.16, 0.55, 0, 0.6), TEETH = sound(0.16, 0, 0.3, 0.55), LONG_U = sound(0.3, 0.95, 0, 1.1), LONG_I = sound(0.26, 0, 0.75, 1);
const GROUPS: [string, Sound[]][] = [['tion', [HUSH, SOUNDS.u, TONGUE]], ['sch', [HUSH]], ['sh', [HUSH]], ['ch', [HUSH]], ['th', [TEETH]], ['ph', [SOUNDS.f]], ['wh', [SOUNDS.w]], ['ck', [TONGUE]], ['ng', [TONGUE]], ['oo', [LONG_U]], ['ee', [LONG_I]], ['ea', [LONG_I]]];
/**
 * What a mouth does to say a line: one `Sound` for each letter that is heard (or for a few letters that are one sound:
 * sh, ch, th, ph, ng, oo, ee), and the lips at rest for the spaces and the stops (a comma is a breath, a full stop a
 * longer one). `length` is the sum of the sounds' lengths: about twelve to a second of ordinary speech. What stands in
 * brackets is not said.
 */
export function speechOf(text: string): { sounds: Sound[]; length: number } {
  const sounds: Sound[] = [], said = text.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').normalize('NFD').toLowerCase();
  let was = '';
  for (let i = 0; i < said.length; ) {
    const group = GROUPS.find(([g]) => said.startsWith(g, i)), ch = group ? group[0] : said[i];
    i += ch.length;
    const of = group ? group[1] : [SOUNDS[ch] ?? (/[0-9]/.test(ch) ? SOUNDS.e : /\s/.test(ch) ? REST(0.35) : /[,;:–—-]/.test(ch) ? REST(1.6) : /[.!?…]/.test(ch) ? REST(2.6) : null)];
    // (a letter written twice is said once, and a rest after a rest is the longer of the two)
    if (ch === was) continue;
    for (const s of of) {
      if (!s) continue;
      const last = sounds[sounds.length - 1];
      if (last && !s.open && !last.open && !s.shut && !last.shut) last.len = Math.max(last.len, s.len);
      else sounds.push({ ...s });
      was = ch;
    }
  }
  while (sounds.length && !sounds[sounds.length - 1].open && sounds[sounds.length - 1].round === 0) sounds.pop();
  while (sounds.length && !sounds[0].open && sounds[0].round === 0) sounds.shift();
  return { sounds, length: sounds.reduce((sum, s) => sum + s.len, 0) };
}
/** Seconds one unit of a `Sound`'s length takes at an ordinary pace of speech. */
export const SPEECH_PACE = 0.11;
// the jaw hangs from a hinge in front of the ear, this high above the chin
const JAW_HINGE = FE * HH - 0.012;
// a covered mouth moves this much of the way: enough to see someone speak behind a mask
const QUIET = 0.4;
/** How far the eyes turn at a look of 1, radians: sideways until the iris is in the corner of the eye, less far up and down. */
export const GAZE = { side: 21 * DEG, up: 11 * DEG, down: 15 * DEG };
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

// ---- expressions ---------------------------------------------------------------------------------------------------

type Mix = Partial<Record<HeadShape | 'irisSmall', number>>;
/**
 * The expressions a face can be asked for by name, each a mix of the shapes. `blink` in a mix is how far the eyes
 * are shut while it lasts (blinks come on top), `mouthOpen` how far the mouth hangs open (talking comes on top).
 * A one-sided shape is written for the left; the face's own `side` says which side it is worn on.
 * `EXPRESSION_FAMILIES` groups them for a list, `GLANCES` says where the eyes go under one, and what the body does
 * with one is `BODY_LANGUAGE` (`bearing.ts`).
 */
export const EXPRESSIONS = {
  neutral: {},
  // ---- at ease ----
  calm: { smile: 0.12, blink: 0.06 },
  content: { smile: 0.35, blink: 0.3, squint: 0.2 },
  smile: { smile: 0.7, squint: 0.25 },
  warm: { smile: 0.65, browSad: 0.3, squint: 0.45, blink: 0.1 },
  fond: { smile: 0.5, browSad: 0.6, blink: 0.3, squint: 0.25 },
  tender: { smile: 0.3, browSad: 0.85, blink: 0.15, squint: 0.2 },
  kind: { browSad: 0.6, smile: 0.4, blink: 0.12 },
  grateful: { smile: 0.45, browSad: 0.65, blink: 0.5, browUp: 0.3 },
  polite: { smile: 0.35, browUp: 0.4, press: 0.35 },
  greet: { smile: 0.75, browUp: 0.6, wide: 0.1, mouthOpen: 0.1 },
  grin: { smile: 1, bare: 0.8, squint: 0.3, browUp: 0.15 },
  chuckle: { smile: 0.85, mouthOpen: 0.32, squint: 0.6, blink: 0.3, browUp: 0.1 },
  laugh: { smile: 1, mouthOpen: 0.75, squint: 0.6, blink: 0.55, browUp: 0.3 },
  cheer: { smile: 0.8, mouthOpen: 0.85, browUp: 0.6, wide: 0.2 },
  delight: { smile: 0.9, mouthOpen: 0.45, browUp: 0.7, wide: 0.35, squint: 0.15 },
  glee: { smile: 1, mouthOpen: 0.5, squint: 0.75, browUp: 0.5 },
  eager: { smile: 0.6, browUp: 0.5, wide: 0.3, mouthOpen: 0.12 },
  relish: { smile: 0.8, bare: 0.35, squint: 0.5, browDown: 0.35 },
  hopeful: { browUp: 0.5, browSad: 0.45, smile: 0.3, wide: 0.15 },
  relieved: { browUp: 0.3, browSad: 0.4, blink: 0.45, mouthOpen: 0.15, smile: 0.3 },
  flattered: { smile: 0.5, browUp: 0.5, browSad: 0.3, blink: 0.2 },
  dreamy: { smile: 0.25, blink: 0.4, browUp: 0.25 },
  proud: { smile: 0.4, browUp: 0.3, blink: 0.18 },
  triumph: { smile: 0.9, bare: 0.4, mouthOpen: 0.3, browDown: 0.3, squint: 0.3 },
  smug: { smile: 0.5, squint: 0.3, blink: 0.22, browDown: 0.3 },
  // ---- with a twist: one corner, one brow ----
  smirk: { smirkLeft: 1, squint: 0.2 },
  amused: { smile: 0.45, smirkLeft: 0.5, squint: 0.45, browUp: 0.3 },
  wry: { smirkLeft: 0.8, browRight: 0.7, blink: 0.2 },
  rueful: { smirkLeft: 0.55, browSad: 0.7, blink: 0.3, press: 0.4 },
  dry: { smirkLeft: 0.3, press: 0.45, browLeft: 0.55, blink: 0.25 },
  deadpan: { press: 0.5, browUp: 0.3, blink: 0.2 },
  stifle: { press: 0.9, smile: 0.55, puff: 0.4, squint: 0.45, browUp: 0.3 },
  sly: { smirkLeft: 0.7, squint: 0.55, browDown: 0.3, blink: 0.15 },
  tease: { smile: 0.5, smirkLeft: 0.5, browLeft: 0.8, squint: 0.2 },
  wink: { winkLeft: 1, smile: 0.5, smirkLeft: 0.45, browRight: 0.3 },
  // ---- a mind at work ----
  listen: { browUp: 0.3, wide: 0.1 },
  intent: { browDown: 0.35, wide: 0.25 },
  interest: { browUp: 0.5, smile: 0.2, wide: 0.2 },
  curious: { browUp: 0.55, wide: 0.25 },
  intrigued: { browLeft: 0.9, squint: 0.25, smirkLeft: 0.3 },
  thinking: { browDown: 0.3, press: 0.5, squint: 0.2, browLeft: 0.25 },
  ponder: { browDown: 0.4, pucker: 0.5, squint: 0.25 },
  consider: { browLeft: 0.5, pucker: 0.35, pout: 0.4, squint: 0.2 },
  puzzled: { browDown: 0.55, browLeft: 0.7, squint: 0.3, mouthOpen: 0.1, pucker: 0.2 },
  confused: { browSad: 0.55, browLeft: 0.75, mouthOpen: 0.18, squint: 0.1 },
  doubt: { browUp: 0.7, frown: 0.6, pucker: 0.25 },
  skeptic: { browLeft: 1, squint: 0.4, press: 0.5, frown: 0.3 },
  recall: { browUp: 0.3, blink: 0.3, smile: 0.08 },
  realise: { browUp: 0.8, wide: 0.6, mouthOpen: 0.15, irisSmall: 0.2 },
  reading: { blink: 0.25, browDown: 0.22 },
  peer: { squint: 0.8, browDown: 0.5, stretch: 0.25 },
  rote: { blink: 0.32, frown: 0.1 },
  blank: { blink: 0.1, mouthOpen: 0.05 },
  // ---- on guard, and caught out ----
  wary: { browDown: 0.3, browSad: 0.3, wide: 0.35, frown: 0.15 },
  guarded: { browDown: 0.3, press: 0.65, blink: 0.1 },
  suspicious: { browDown: 0.6, squint: 0.7, browLeft: 0.4, press: 0.4 },
  evasive: { smile: 0.2, press: 0.55, browUp: 0.35, blink: 0.15 },
  uneasy: { browSad: 0.6, press: 0.45, wide: 0.15, frown: 0.15 },
  nervous: { browSad: 0.6, browUp: 0.4, stretch: 0.45, bare: 0.35, wide: 0.3, smile: 0.12 },
  hesitant: { browSad: 0.45, browUp: 0.3, mouthOpen: 0.12, pout: 0.3 },
  caught: { press: 0.9, browUp: 0.5, wide: 0.3 },
  sheepish: { smile: 0.4, press: 0.5, browUp: 0.5, browSad: 0.5 },
  shy: { smile: 0.35, browSad: 0.35, blink: 0.35 },
  abashed: { browSad: 0.7, press: 0.65, smile: 0.2, blink: 0.3 },
  sorry: { browSad: 0.9, browUp: 0.4, press: 0.4, frown: 0.2 },
  guilty: { browSad: 0.75, press: 0.5, frown: 0.3, blink: 0.25 },
  ashamed: { browSad: 0.9, frown: 0.45, press: 0.4, blink: 0.3 },
  hush: { pucker: 0.5, browUp: 0.4, squint: 0.25 },
  // ---- low ----
  sad: { browSad: 0.9, frown: 0.8, blink: 0.18 },
  wistful: { smile: 0.15, browSad: 0.55, blink: 0.35, browUp: 0.15 },
  letdown: { browSad: 0.5, frown: 0.55, blink: 0.3, press: 0.35 },
  hurt: { browSad: 0.8, browDown: 0.35, frown: 0.4, squint: 0.35, press: 0.3 },
  troubled: { browSad: 0.4, browDown: 0.45, frown: 0.25, blink: 0.12 },
  worried: { browSad: 0.75, frown: 0.3, wide: 0.15 },
  concern: { browSad: 0.6, browDown: 0.3, press: 0.25, squint: 0.15 },
  pity: { browSad: 0.85, frown: 0.3, squint: 0.25, press: 0.3 },
  plead: { browSad: 1, browUp: 0.5, wide: 0.35, mouthOpen: 0.12 },
  lost: { browSad: 0.5, browUp: 0.35, mouthOpen: 0.12, wide: 0.2 },
  grief: { browSad: 1, blink: 0.4, press: 0.75, frown: 0.4, pucker: 0.15 },
  brave: { browSad: 0.8, smile: 0.3, press: 0.5, blink: 0.2 },
  tearful: { browSad: 0.9, squint: 0.4, frown: 0.5, pout: 0.5, blink: 0.25 },
  cry: { browSad: 1, frown: 0.8, stretch: 0.6, mouthOpen: 0.3, bare: 0.3, squint: 0.7, blink: 0.6 },
  sob: { browSad: 1, frown: 0.6, stretch: 0.8, mouthOpen: 0.5, bare: 0.4, squint: 0.9, blink: 0.8 },
  despair: { browSad: 1, frown: 0.7, mouthOpen: 0.2, blink: 0.35, stretch: 0.3 },
  dread: { browSad: 0.8, browUp: 0.3, wide: 0.5, frown: 0.3, press: 0.3, irisSmall: 0.3 },
  resigned: { browSad: 0.5, blink: 0.45, press: 0.35, browUp: 0.2 },
  tired: { blink: 0.5, browSad: 0.3, frown: 0.2 },
  weary: { blink: 0.62, browSad: 0.5, frown: 0.3, mouthOpen: 0.08 },
  numb: { blink: 0.3, mouthOpen: 0.1, frown: 0.12 },
  bored: { blink: 0.38, frown: 0.25, browDown: 0.1 },
  pout: { pout: 1, browSad: 0.4, browDown: 0.15 },
  sulk: { pout: 0.8, browDown: 0.5, frown: 0.3, blink: 0.15 },
  // ---- eyes shut ----
  asleep: { blink: 1, mouthOpen: 0.07, browSad: 0.1 },
  peace: { blink: 1, smile: 0.2 },
  out: { blink: 1, mouthOpen: 0.18, browSad: 0.25 },
  yawn: { mouthOpen: 1, blink: 0.9, squint: 0.5, browUp: 0.35, pucker: 0.25 },
  savour: { smile: 0.4, blink: 0.85, browUp: 0.3, press: 0.3 },
  // ---- set, and hot ----
  firm: { browDown: 0.35, press: 0.6, smile: 0.12 },
  resolve: { press: 0.8, browDown: 0.4, squint: 0.25 },
  stern: { browDown: 0.5, frown: 0.2 },
  focus: { browDown: 0.45, squint: 0.3, frown: 0.12 },
  grim: { browDown: 0.55, frown: 0.55, press: 0.65, blink: 0.12 },
  warn: { browDown: 0.55, browSad: 0.25, wide: 0.35, press: 0.3 },
  reproach: { browDown: 0.25, browSad: 0.4, press: 0.45, frown: 0.25 },
  blame: { browDown: 0.7, browSad: 0.35, frown: 0.5, squint: 0.3 },
  defiant: { browDown: 0.5, press: 0.6, pout: 0.4, wide: 0.15 },
  stubborn: { browDown: 0.6, pout: 0.5, press: 0.3 },
  miffed: { browDown: 0.4, pucker: 0.6, blink: 0.3, browLeft: 0.3 },
  indignant: { browUp: 0.5, browDown: 0.3, mouthOpen: 0.3, wide: 0.3, frown: 0.3 },
  impatient: { browDown: 0.5, press: 0.45, blink: 0.2, frown: 0.25, browLeft: 0.35 },
  fedup: { blink: 0.4, browUp: 0.55, press: 0.4, frown: 0.3 },
  annoyed: { browDown: 0.6, squint: 0.35, press: 0.45, sneer: 0.15 },
  bitter: { browDown: 0.4, squint: 0.5, sneer: 0.3, frown: 0.4, smirkLeft: 0.2 },
  contempt: { smirkLeft: 0.6, sneer: 0.5, blink: 0.35, browLeft: 0.45 },
  scorn: { sneer: 0.8, smirkLeft: 0.6, squint: 0.4, mouthOpen: 0.08, browDown: 0.3 },
  disgust: { sneer: 1, browDown: 0.55, squint: 0.45, frown: 0.5 },
  appalled: { browUp: 0.5, browDown: 0.4, wide: 0.5, sneer: 0.5, mouthOpen: 0.25, frown: 0.4 },
  glare: { browDown: 0.9, wide: 0.4, press: 0.4, irisSmall: 0.35 },
  menace: { browDown: 0.8, smile: 0.4, bare: 0.5, squint: 0.5, irisSmall: 0.4 },
  seethe: { browDown: 1, squint: 0.6, press: 1, sneer: 0.25, irisSmall: 0.3 },
  angry: { browDown: 1, squint: 0.4, frown: 0.5, sneer: 0.35 },
  snarl: { sneer: 1, bare: 0.4, browDown: 0.9, mouthOpen: 0.22, stretch: 0.4, squint: 0.4 },
  rage: { browDown: 1, sneer: 0.6, bare: 0.6, stretch: 0.6, mouthOpen: 0.6, squint: 0.3, irisSmall: 0.4 },
  command: { browDown: 0.5, mouthOpen: 0.4, stretch: 0.2, wide: 0.15 },
  shout: { browDown: 0.7, mouthOpen: 0.9, bare: 0.4, stretch: 0.3, sneer: 0.2, squint: 0.2 },
  // ---- taken aback ----
  oh: { browUp: 0.6, wide: 0.3, mouthOpen: 0.15, pucker: 0.3 },
  surprise: { browUp: 1, wide: 1, mouthOpen: 0.32, pucker: 0.4, irisSmall: 0.45 },
  startled: { browUp: 0.9, wide: 0.9, mouthOpen: 0.15, stretch: 0.3, irisSmall: 0.6 },
  amazed: { browUp: 1, wide: 0.8, mouthOpen: 0.5, smile: 0.3 },
  wonder: { browUp: 0.5, wide: 0.4, mouthOpen: 0.15, smile: 0.2 },
  awe: { browUp: 0.7, browSad: 0.3, wide: 0.6, mouthOpen: 0.3 },
  disbelief: { browLeft: 0.6, browDown: 0.3, mouthOpen: 0.25, squint: 0.2, wide: 0.1 },
  stunned: { wide: 0.6, mouthOpen: 0.14, browUp: 0.2, irisSmall: 0.3 },
  shock: { browUp: 1, browSad: 0.3, wide: 1, mouthOpen: 0.8, pucker: 0.2, irisSmall: 1 },
  alarm: { browUp: 0.6, browDown: 0.3, wide: 0.8, mouthOpen: 0.35, irisSmall: 0.5 },
  urgent: { browDown: 0.3, browSad: 0.5, wide: 0.5, mouthOpen: 0.3, stretch: 0.25 },
  steady: { wide: 0.6, browSad: 0.7, browUp: 0.3, press: 0.85, irisSmall: 0.4 },
  fear: { browUp: 0.7, browSad: 0.9, wide: 1, stretch: 0.7, bare: 0.4, mouthOpen: 0.2, irisSmall: 0.8 },
  panic: { browSad: 0.9, browUp: 0.5, wide: 0.9, mouthOpen: 0.4, stretch: 0.4, irisSmall: 0.7 },
  horror: { browUp: 0.6, browSad: 1, wide: 1, mouthOpen: 0.55, bare: 0.3, stretch: 0.5, sneer: 0.2, irisSmall: 1 },
  terror: { browUp: 0.8, browSad: 1, wide: 1, mouthOpen: 0.9, bare: 0.35, stretch: 0.8, irisSmall: 1 },
  // ---- the body at work ----
  effort: { browDown: 0.75, squint: 0.6, stretch: 0.85, bare: 0.6, sneer: 0.2 },
  strain: { browDown: 1, squint: 0.85, blink: 0.35, stretch: 1, bare: 0.9, sneer: 0.3 },
  grit: { browDown: 0.6, browSad: 0.3, squint: 0.6, stretch: 0.5, bare: 0.7 },
  puff: { puff: 1, pucker: 0.45, press: 0.2, browSad: 0.35, blink: 0.12 },
  breath: { mouthOpen: 0.22, browSad: 0.15 },
  sigh: { blink: 0.6, mouthOpen: 0.12, pucker: 0.35, puff: 0.3, browUp: 0.3, browSad: 0.2 },
  cold: { stretch: 0.65, bare: 0.55, browSad: 0.6, squint: 0.35 },
  sleepy: { blink: 0.7, browUp: 0.3, mouthOpen: 0.06 },
  dizzy: { blink: 0.4, browSad: 0.4, browLeft: 0.3, mouthOpen: 0.2, squint: 0.2 },
  ill: { browSad: 0.6, blink: 0.45, frown: 0.35, mouthOpen: 0.1, squint: 0.2 },
  sick: { browSad: 0.6, sneer: 0.3, frown: 0.5, puff: 0.4, blink: 0.3, press: 0.4 },
  sour: { pucker: 0.6, squint: 0.8, browDown: 0.6, sneer: 0.4, blink: 0.3 },
  // ---- struck ----
  wince: { browDown: 0.8, browSad: 0.4, squint: 1, blink: 0.75, stretch: 0.9, bare: 0.7, sneer: 0.3 },
  pain: { browSad: 0.8, browDown: 0.5, squint: 0.8, blink: 0.45, stretch: 0.7, mouthOpen: 0.5, bare: 0.5, sneer: 0.2 },
  dazed: { blink: 0.45, mouthOpen: 0.18, browSad: 0.5, browUp: 0.2 },
  // ---- the mouth at something ----
  whistle: { pucker: 1, puff: 0.25, browUp: 0.3 },
  ooh: { pucker: 0.7, mouthOpen: 0.25, browUp: 0.6, wide: 0.3 },
  kiss: { pucker: 1, blink: 0.7, browUp: 0.15, pout: 0.3 },
  sip: { pucker: 0.8, blink: 0.3 },
  chew: { pucker: 0.35, puff: 0.35, mouthOpen: 0.04, squint: 0.1 },
  bite: { mouthOpen: 0.6, browUp: 0.2 },
  sing: { mouthOpen: 0.5, browUp: 0.5, browSad: 0.3, pucker: 0.2 },
  call: { mouthOpen: 0.7, browUp: 0.5, pucker: 0.2, wide: 0.15 },
} satisfies Record<string, Mix>;
export type FaceName = keyof typeof EXPRESSIONS;
export const FACE_NAMES = Object.keys(EXPRESSIONS) as FaceName[];

/** The expressions by kind, in the order of the table: each family runs from the name given here to the next one's. */
const FAMILY_FROM = {
  'at ease': 'neutral',
  'with a twist': 'smirk',
  'a mind at work': 'listen',
  'on guard': 'wary',
  low: 'sad',
  'eyes shut': 'asleep',
  'set and hot': 'firm',
  'taken aback': 'oh',
  'the body': 'effort',
  struck: 'wince',
  'the mouth': 'whistle',
} satisfies Record<string, FaceName>;
export type FaceFamily = keyof typeof FAMILY_FROM;
/** Every expression in one family, for a list to choose from. */
export const EXPRESSION_FAMILIES = (() => {
  const starts = Object.entries(FAMILY_FROM).map(([family, first]) => [family, FACE_NAMES.indexOf(first)] as const);
  return Object.fromEntries(starts.map(([family, at], i) => [family, FACE_NAMES.slice(at, starts[i + 1]?.[1])])) as Record<FaceFamily, FaceName[]>;
})();

/**
 * What the eyes do by themselves under an expression, where nothing else has them (a clip's own look, a point they
 * are kept on): thought looks up and aside, shame at the floor, a mind made up straight at whoever it is.
 */
export interface Glance {
  /** Where they go, each -1 to 1: to the face's own side (`Expression.side`), and up. */
  look?: [number, number];
  /** How much of the time they are there, the rest back where they were looking (default 0.75): eyes that never come back are a mask. */
  hold?: number;
  /** How restless they are, as `FaceKey.dart`: 0 a fixed stare, 1 as anyone's, 3 darting about. */
  dart?: number;
  /** How often they blink beside the usual (default 1): 0 not at all. */
  blinks?: number;
}
export const GLANCES: Partial<Record<FaceName, Glance>> = {
  dreamy: { look: [0.3, 0.5], hold: 0.85, dart: 0.4 },
  relish: { dart: 0.4 },
  sly: { look: [0.6, 0], hold: 0.7 },
  listen: { dart: 0.4 },
  intent: { dart: 0.2 },
  thinking: { look: [0.5, 0.45], hold: 0.8, dart: 0.5 },
  ponder: { look: [-0.35, -0.5], hold: 0.8, dart: 0.4 },
  consider: { look: [0.4, -0.2], hold: 0.6 },
  puzzled: { look: [0.5, -0.15], hold: 0.6, dart: 1.3 },
  confused: { dart: 1.8 },
  skeptic: { look: [0.5, 0], hold: 0.8, dart: 0.5 },
  recall: { look: [0.45, 0.4], hold: 0.8, dart: 0.4 },
  realise: { dart: 0, blinks: 0.3 },
  reading: { look: [0, -0.7], hold: 1, dart: 0.6 },
  peer: { dart: 0.3 },
  rote: { dart: 0, blinks: 0.6 },
  blank: { dart: 0, blinks: 0.3 },
  suspicious: { look: [0.55, 0], hold: 0.85, dart: 0.4 },
  evasive: { look: [0.7, -0.15], hold: 0.75, dart: 1.5 },
  uneasy: { dart: 2 },
  nervous: { dart: 3, blinks: 2 },
  hesitant: { look: [0.3, -0.3], hold: 0.5 },
  caught: { look: [0.2, -0.6], hold: 0.9, blinks: 0.5 },
  sheepish: { look: [0.6, -0.2], hold: 0.6 },
  shy: { look: [0.4, -0.5], hold: 0.7 },
  abashed: { look: [0.2, -0.7], hold: 0.85 },
  sorry: { dart: 0.4 },
  guilty: { look: [0.5, -0.5], hold: 0.8 },
  ashamed: { look: [0, -0.8], hold: 0.95 },
  wistful: { look: [0.4, 0.1], hold: 0.85, dart: 0.3 },
  letdown: { look: [0.2, -0.4], hold: 0.6 },
  hurt: { look: [0.5, -0.2], hold: 0.6 },
  troubled: { look: [0.15, -0.55], hold: 0.7 },
  concern: { dart: 0.4 },
  plead: { dart: 0.3 },
  lost: { dart: 2.2 },
  grief: { look: [0.1, -0.7], hold: 0.9, dart: 0.3 },
  tearful: { look: [0, -0.4], hold: 0.5 },
  despair: { look: [0, -0.5], hold: 0.8, dart: 0.3 },
  dread: { dart: 0.3, blinks: 0.5 },
  resigned: { look: [0.2, -0.5], hold: 0.7 },
  weary: { look: [0, -0.3], hold: 0.6, dart: 0.5 },
  numb: { dart: 0, blinks: 0.25 },
  sulk: { look: [0.7, -0.2], hold: 0.85 },
  firm: { dart: 0.3 },
  resolve: { dart: 0.2 },
  warn: { dart: 0.2 },
  reproach: { dart: 0, blinks: 0.5 },
  miffed: { look: [0.6, 0.1], hold: 0.6 },
  fedup: { look: [0.3, 0.9], hold: 0.5 },
  bitter: { look: [0.6, -0.1], hold: 0.6 },
  contempt: { look: [0, -0.3], hold: 0.8, dart: 0.3 },
  glare: { dart: 0, blinks: 0.3 },
  menace: { dart: 0, blinks: 0.3 },
  seethe: { dart: 0.2, blinks: 0.5 },
  wonder: { dart: 0.5 },
  awe: { look: [0, 0.5], hold: 1, dart: 0.3, blinks: 0.4 },
  stunned: { dart: 0, blinks: 0 },
  steady: { dart: 0.3 },
  panic: { dart: 3, blinks: 1.5 },
  horror: { dart: 0, blinks: 0 },
  terror: { dart: 0, blinks: 0 },
  sleepy: { look: [0, -0.3], hold: 0.8, dart: 0.3 },
  dizzy: { dart: 2.5 },
  ill: { look: [0, -0.3], hold: 0.7, dart: 0.5 },
  sick: { look: [0.3, -0.5], hold: 0.7 },
};

/** One moment of what a clip asks of the face: from `t` seconds into the clip until the next. */
export interface FaceKey {
  t: number;
  face: FaceName;
  /** How much of it, 0 to 1 (default 1). */
  amount?: number;
  /** Where the eyes look, each -1 to 1: to the character's left, and up. Default straight ahead. */
  look?: [number, number];
  /** How restless the eyes are: 0 a fixed stare, 1 as anyone's (the default), 3 darting about. */
  dart?: number;
  /** The mouth works at words. */
  talk?: boolean;
  /** The eyes blink as it begins. */
  blink?: boolean;
  /** How quickly the face gets there, seconds (default 0.08): a blow lands faster, a mood comes on slower. */
  ease?: number;
}
/** What a clip asks of the face while it plays: `clip.userData.face`, and `CLIP_INFO[name].face`. */
export interface FaceTrack {
  /** In order of time. */
  keys: FaceKey[];
  /**
   * A loop's face goes round once in so many rounds of the clip (default 1): a walk of one second wears a face that
   * changes over ten. The keys' `t` then runs on past the clip's length, up to `rounds` times it.
   */
  rounds?: number;
}

/**
 * The key of a track that is in force at a time: the last one begun; in a loop, before the first, the last.
 * For a face that takes several rounds, `time` counts on through them (`round * duration + time`).
 */
export function faceAt(track: FaceTrack | null | undefined, time: number, loop = true): FaceKey | null {
  const keys = track?.keys;
  if (!keys?.length) return null;
  let at = loop ? keys[keys.length - 1] : keys[0];
  for (const key of keys) if (key.t <= time + 1e-6) at = key;
  return at;
}

// a small repeatable source of chance, so two people do not blink together and a test can
function chance(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MIX: (keyof Mix)[] = [...HEAD_SHAPES, 'irisSmall'];
// each number of a mix as a face of the other side wears it
const OTHER = MIX.map((n) => {
  const twin = TWINS.find((t) => t.includes(n as HeadShape));
  return twin ? MIX.indexOf(twin[twin[0] === n ? 1 : 0]) : MIX.indexOf(n);
});
const _m = new Matrix4(), _v = new Vector3();

/**
 * Drives the face shapes of one character: a Flexoid (`flexoid.expression`) or a file exported with its face
 * and loaded back (`new Expression(gltf.scene)`). Call `update(dt)` once a frame, after the animation.
 */
export class Expression {
  /** How far the mouth is open, 0 to 1: set it from the loudness of a voice, or leave it at 0 and use `talking`. */
  mouth = 0;
  /** How far the eyes are shut, 0 to 1: 1 asleep, 0.3 narrowed. Blinks come on top. */
  eyes = 0;
  /** Speak without a voice: the mouth works at words, with rests between them, for as long as this is true. */
  talking = false;
  /** Off, `update` does nothing and the face stays as it is, whatever is asked of it meanwhile: for one too far off for a face to show. */
  on = true;
  /** Blink every few seconds. */
  blinking = true;
  /** The expression worn whatever plays, or null: then the face is the playing clip's (`acting`), and at rest the `mood`. */
  face: FaceName | null = null;
  /** How much of `face`, 0 to 1. */
  amount = 1;
  /** A person's own resting face: what shows where nothing else is asked, and under what is asked in part. */
  mood: FaceName = 'neutral';
  /** Wear what the playing clip asks for (`act`). Off, a clip plays with the face it finds. */
  acting = true;
  /** The eyes move about by themselves, in small jumps, as anyone's do. */
  wandering = true;
  /** The eyes go where an expression sends them by itself (`GLANCES`): aside in thought, down in shame. */
  glancing = true;
  /**
   * The side a face does one-sided things on: the corner a smirk goes up at, the brow that is cocked, the eye that
   * winks, and the side the eyes slide away to. Expressions are written for the left; a face of the right wears them
   * the other way round. Give the people of a scene different ones.
   */
  side: 'L' | 'R' = 'L';
  /** Where the eyes are told to look, each -1 to 1: `x` to the character's left, `y` up. A clip's own look and `lookAt` go before it. */
  readonly look = { x: 0, y: 0 };
  /** Where the eyes are in the head bone's own space, metres at the character's size: what `lookAt` measures from. A Flexoid sets it. */
  readonly eyeAt = new Vector3(0, 0.085, 0.075);
  /** Shapes set by hand, each 0 to 1, on top of everything else: `shapes.browUp = 1`. */
  readonly shapes: Partial<Record<FaceShape, number>> = {};

  private targets: { mesh: Mesh; at: number[] }[] = [];
  private rand: () => number;
  private said = 0; // the mouth as the talking has it now
  private line: { sounds: Sound[]; t: number; pace: number } | null = null;
  private lips = { round: 0, wide: 0, shut: 0, talk: 0 }; // what a line makes of the lips besides opening them
  private syllable = { t: 0, len: 0, peak: 0, left: 0 };
  private lid = { wait: 0, t: -1 };
  private worn = new Float32Array(MIX.length); // the expression as it is on the face now
  private cue: FaceKey | null = null;
  private playing: { clip: object | null; time: number; round: number } = { clip: null, time: 0, round: 0 };
  private gaze = { x: 0, y: 0, ox: 0, oy: 0, wait: 0.5, lost: 0, away: true, of: '' };
  private target: Vector3 | null = null;
  private firm = false;
  private head: Object3D | null = null;

  constructor(
    private root: Object3D,
    seed?: number,
  ) {
    let s = seed ?? 0;
    if (seed === undefined) for (const ch of root.uuid) s = (Math.imul(s, 31) + ch.charCodeAt(0)) | 0;
    this.rand = chance(s);
    this.lid.wait = 0.5 + 3.5 * this.rand();
    this.refresh();
  }

  /** True if anything under this object carries a face shape. */
  static has(root: Object3D): boolean {
    let found = false;
    root.traverse((o) => {
      const d = (o as Mesh).morphTargetDictionary;
      if (d && FACE_SHAPES.some((n) => n in d)) found = true;
    });
    return found;
  }

  /** Find the meshes again: after the character was rebuilt, or the loaded tree changed. */
  refresh(): void {
    this.targets = [];
    this.head = null;
    this.root.traverse((o) => {
      if (o.name === 'Head' && !this.head) this.head = o;
      const mesh = o as Mesh;
      const d = mesh.morphTargetDictionary;
      if (!mesh.isMesh || !d || !mesh.morphTargetInfluences) return;
      const at = FACE_SHAPES.map((n) => d[n] ?? -1);
      if (at.some((i) => i >= 0)) this.targets.push({ mesh, at });
    });
    this.show();
  }

  /** What is on the face now: the mouth and the lids as `mouth`, `eyes` and blinks have them, every shape as it is shown, and where the eyes look. */
  readonly shown = { mouth: 0, eyes: 0, look: { x: 0, y: 0 }, shapes: Object.fromEntries(FACE_SHAPES.map((n) => [n, 0])) as Record<FaceShape, number> };

  /** Blink now. */
  blink(): void {
    if (this.lid.t < 0) this.lid.t = 0;
  }

  /**
   * Keep the eyes on a point of the scene (world space), as far as they turn: past that they give up and look ahead.
   * `null` lets go. The head is the clip's business; this is the eyes alone. Where the playing clip sends the eyes
   * somewhere itself (down to a pocket, along a line of print) the clip has them, unless `firm`.
   */
  /**
   * Say a line without a voice: the mouth makes the shape of each sound of the text in turn (open for an a, round for
   * an o, shut for an m, at rest at a comma), over `seconds`, or at an ordinary pace. Gives back how long that takes,
   * for whoever times the scene by it. `say('')` breaks off. It is the mouth alone: an expression stays on the face
   * round it, and `talking` is for speech with no words to go by.
   */
  say(text: string, seconds?: number): number {
    const { sounds, length } = speechOf(text);
    if (!sounds.length) return (this.line = null), 0;
    const len = seconds ?? length * SPEECH_PACE;
    this.line = { sounds, t: 0, pace: len / length };
    return len;
  }
  /** A line is being said (`say`). */
  get speaking(): boolean {
    return !!this.line;
  }

  lookAt(point: Vector3 | null, firm = false): void {
    this.target = point ? (this.target ?? new Vector3()).copy(point) : null;
    this.firm = firm;
  }

  /**
   * What the playing clip asks of the face at this moment: hand over the clip (a baked one, or one loaded from a file:
   * its `userData.face` is read) and the time it is at. `Flexoid.update` does this for the clip it plays.
   * A loop's face may take several rounds of the clip (`FaceTrack.rounds`): they are counted here as the time comes
   * round, or say which `round` it is where that has to be the same for everyone.
   */
  act(clip: { userData?: Record<string, unknown>; duration?: number } | null, time = 0, loop = true, round?: number): void {
    const track = this.acting && clip ? (clip.userData?.face as FaceTrack | undefined) : undefined, p = this.playing;
    if (clip !== p.clip) (p.clip = clip), (p.round = 0);
    else if (time < p.time - 1e-4) p.round++;
    if (round !== undefined) p.round = Math.max(0, Math.floor(round));
    p.time = time;
    const rounds = (loop && track?.rounds) || 1;
    const key = faceAt(track, (p.round % rounds) * (clip?.duration ?? 0) + time, loop);
    // a new look on the face is often begun with a blink
    if (key && key !== this.cue && (key.blink || (this.cue && key.face !== this.cue.face && this.rand() < 0.35))) this.blink();
    this.cue = key;
  }

  /** Be at once what `update` would come to in time: for a still picture. */
  settle(): void {
    this.update(0, true);
  }

  update(dt: number, now = false): void {
    if (!this.on && !now) return;
    // ---- the expression: the one held, else the clip's, over the mood ----
    const cue = this.cue, name = this.face ?? cue?.face ?? 'neutral', much = clamp(this.face ? this.amount : (cue?.amount ?? 1), 0, 1);
    const ask = EXPRESSIONS[name] as Mix, rest = EXPRESSIONS[this.mood] as Mix, held = name === 'neutral' ? 0 : much;
    const tau = this.face ? 0.08 : (cue?.ease ?? 0.08);
    for (let k = 0; k < MIX.length; k++) {
      const from = MIX[this.side === 'R' ? OTHER[k] : k], goal = (ask[from] ?? 0) * held + (rest[from] ?? 0) * (1 - held);
      // (a face lets go more slowly than it takes hold)
      this.worn[k] = now ? goal : this.worn[k] + (goal - this.worn[k]) * (1 - Math.exp(-dt / (goal > this.worn[k] ? tau : 1.8 * tau + 0.05)));
    }
    const worn = (n: keyof Mix) => this.worn[MIX.indexOf(n)] + (this.shapes[n] ?? 0);

    // ---- words: a syllable is one opening of the mouth; a few of them, then the lips rest ----
    let say = 0, round = 0, wide = 0, shutLips = 0;
    const line = this.line;
    if (line) {
      line.t += dt;
      let t = line.t / line.pace, i = 0;
      while (i < line.sounds.length && t >= line.sounds[i].len) t -= line.sounds[i++].len;
      const s = line.sounds[i];
      if (!s) this.line = null;
      else (say = SPEECH * 1.25 * s.open), (round = s.round), (wide = s.wide), (shutLips = s.shut ? 1 : 0);
      this.syllable.t = this.syllable.len = this.syllable.left = 0;
    } else if (this.talking || cue?.talk) {
      const s = this.syllable;
      s.t += dt;
      while (s.t >= s.len) {
        s.t -= s.len;
        if (s.left > 0) {
          s.left--;
          s.len = 0.12 + 0.12 * this.rand();
          s.peak = SPEECH * (0.3 + 0.7 * this.rand());
        } else {
          s.left = 2 + Math.floor(5 * this.rand());
          s.len = 0.12 + 0.3 * this.rand();
          s.peak = 0;
        }
      }
      const e = Math.sin((Math.PI * s.t) / s.len);
      say = s.peak * e * e;
    } else this.syllable.t = this.syllable.len = this.syllable.left = 0;
    const quickly = dt > 0 ? 1 - Math.exp(-dt / 0.035) : 0;
    this.said += (say - this.said) * quickly;
    this.lips.round += (round - this.lips.round) * quickly;
    this.lips.wide += (wide - this.lips.wide) * quickly;
    this.lips.shut += (shutLips - this.lips.shut) * quickly;
    this.lips.talk += ((this.line ? 1 : 0) - this.lips.talk) * quickly;

    // ---- lids: shut fast, open slower ----
    let lids = 0;
    const l = this.lid;
    const glance = this.glancing && held > 0 ? GLANCES[name] : undefined;
    if (l.t < 0 && this.blinking) {
      l.wait -= dt * (glance?.blinks ?? 1);
      if (l.wait <= 0) l.t = 0;
    }
    if (l.t >= 0) {
      l.t += dt;
      if (l.t < 0.06) lids = l.t / 0.06;
      else if (l.t < 0.09) lids = 1;
      else if (l.t < 0.21) lids = 1 - ss(0.09, 0.21, l.t);
      else {
        l.t = -1;
        // now and then two in a row
        l.wait = this.rand() < 0.15 ? 0.12 : 1.8 + 4 * this.rand();
      }
    }

    // ---- eyes: where they are told to look, or the point they hold; and about that, small jumps of their own ----
    const z = this.gaze;
    let tx = cue?.look?.[0] ?? this.look.x, ty = cue?.look?.[1] ?? this.look.y, hold = false;
    if (this.target && this.head && (this.firm || !cue?.look)) {
      // the point as the head sees it: so far to its left, so far up
      _v.copy(this.target).applyMatrix4(_m.copy(this.head.matrixWorld).invert()).sub(this.eyeAt);
      const yaw = Math.atan2(_v.x, _v.z), pitch = Math.atan2(_v.y, hyp(_v.x, _v.z));
      const x = yaw / GAZE.side, y = pitch / (pitch > 0 ? GAZE.up : GAZE.down);
      // (a point they cannot reach is let go, and taken up again once it is well within reach)
      z.lost = Math.max(Math.abs(x), Math.abs(y)) > (z.lost ? 1.15 : 1.6) ? 1 : 0;
      if (!z.lost) (tx = x), (ty = y), (hold = true);
    }
    const dart = cue?.dart ?? glance?.dart ?? 1, own = hold || cue?.look ? undefined : glance?.look;
    // (eyes that an expression sends off go there as it begins)
    if (z.of !== name) (z.of = name), (z.away = true), own && (z.wait = Math.max(z.wait, 0.7));
    if (own && z.away) (tx += (this.side === 'R' ? -1 : 1) * own[0] * held), (ty += own[1] * held);
    if (this.wandering && dart > 0) {
      z.wait -= dt * (hold ? 0.6 : 1) * Math.max(0.5, dart);
      if (z.wait <= 0) {
        // and come back now and then to whoever is there
        if (own) z.away = this.rand() < (glance?.hold ?? 0.75);
        // mostly back to where they were looking, or near it; now and then well aside
        const r = this.rand(), far = (hold ? 0.12 : r < 0.4 ? 0 : r < 0.85 ? 0.3 : 0.7) * Math.min(1.5, dart), a = this.rand() * 2 * Math.PI;
        z.ox = far * Math.cos(a);
        z.oy = 0.5 * far * Math.sin(a);
        z.wait = 0.5 + 2.6 * this.rand() * this.rand() + (far === 0 ? 0.8 : 0);
        // a long jump takes a blink with it
        if (far > 0.5 && this.rand() < 0.5) this.blink();
      }
    } else (z.ox = z.oy = 0), (z.away = true);
    let gx = clamp(tx + z.ox, -1, 1), gy = clamp(ty + z.oy, -1, 1);
    // (as far to the side as they go, eyes do not also go as far up as they go)
    const far = hyp(gx, gy) / 1.15, quick = now ? 1 : 1 - Math.exp(-dt / 0.028);
    if (far > 1) (gx /= far), (gy /= far);
    z.x += (gx - z.x) * quick;
    z.y += (gy - z.y) * quick;

    // ---- together ----
    const o = this.shown.shapes;
    this.shown.mouth = Math.max(clamp(this.mouth, 0, 1), this.said);
    this.shown.eyes = Math.max(clamp(this.eyes, 0, 1), lids);
    this.shown.look.x = z.x;
    this.shown.look.y = z.y;
    // (the mouth of an expression is the least it is open: words open it further, but for the sounds that shut the lips;
    // and a mouth held wide gives some of that up while there is a line to say, or the words are lost in it)
    const part = (1 - 0.95 * this.lips.shut) * (1 - 0.45 * this.lips.talk), held0 = worn('mouthOpen') * part;
    o.mouthOpen = clamp(Math.max(held0, this.shown.mouth, held0 + 0.6 * this.said), 0, 1);
    // the upper lid goes down with eyes that look down, and up with eyes that look up
    const shut = clamp(Math.max(worn('blink') + 0.3 * Math.max(0, -z.y), this.shown.eyes), 0, 1);
    o.blink = shut;
    // (lids that shut, shut: what holds them apart or narrows them lets go as they do)
    // (and an eye that winks is shut by the wink alone: under a blink it lets go too)
    o.winkLeft = clamp(worn('winkLeft'), 0, 1) * (1 - shut);
    o.winkRight = clamp(worn('winkRight'), 0, 1) * (1 - shut);
    const open = (1 - shut) * (1 - Math.max(o.winkLeft, o.winkRight));
    // (cheeks that a smile pushes up take the lower lids with them: one that does not reach the eyes is put on)
    const glad = clamp(Math.max(worn('smile'), 0.6 * Math.max(worn('smirkLeft'), worn('smirkRight'))), 0, 1);
    o.squint = clamp(worn('squint') + 0.25 * glad * (1 - clamp(worn('squint'), 0, 1)), 0, 1) * open;
    o.wide = clamp(worn('wide') + 0.35 * Math.max(0, z.y), 0, 1) * open;
    for (const n of ['smile', 'frown', 'stretch', 'pucker', 'sneer', 'browUp', 'browDown', 'browSad', 'browLeft', 'browRight', 'smirkLeft', 'smirkRight', 'puff', 'irisSmall'] as const) o[n] = clamp(worn(n), 0, 1);
    // (a mouth that opens lets the air out)
    o.puff *= 1 - ss(0.05, 0.35, o.mouthOpen);
    // (lips pressed together, or pushed out, give as the mouth opens to speak)
    o.press = clamp(worn('press'), 0, 1) * (1 - 0.7 * this.said);
    o.pout = clamp(worn('pout'), 0, 1) * (1 - 0.5 * this.said);
    // (a smile that opens shows its teeth: the upper lip goes up off them as the jaw goes down)
    o.bare = clamp((worn('bare') + 0.75 * glad * ss(0.02, 0.3, o.mouthOpen)) * (1 - 0.95 * this.lips.shut), 0, 1);
    // (a line's own lips over the expression's: round for an o, wide for an e)
    o.pucker = clamp(o.pucker + 0.75 * this.lips.round, 0, 1);
    o.stretch = clamp(o.stretch + 0.5 * this.lips.wide, 0, 1);
    o.lookLeft = Math.max(0, z.x) + (this.shapes.lookLeft ?? 0);
    o.lookRight = Math.max(0, -z.x) + (this.shapes.lookRight ?? 0);
    o.lookUp = Math.max(0, z.y) + (this.shapes.lookUp ?? 0);
    o.lookDown = Math.max(0, -z.y) + (this.shapes.lookDown ?? 0);
    // a small iris turns with the eye
    o.irisSmallLeft = o.irisSmall * o.lookLeft;
    o.irisSmallRight = o.irisSmall * o.lookRight;
    o.irisSmallUp = o.irisSmall * o.lookUp;
    o.irisSmallDown = o.irisSmall * o.lookDown;
    this.show();
  }

  private show(): void {
    for (const t of this.targets) {
      const inf = t.mesh.morphTargetInfluences!;
      for (let k = 0; k < FACE_SHAPES.length; k++) if (t.at[k] >= 0) inf[t.at[k]] = this.shown.shapes[FACE_SHAPES[k]];
    }
  }
}
