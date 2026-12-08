import { Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RGBAFormat, SRGBColorSpace, UnsignedByteType, ClampToEdgeWrapping, RepeatWrapping, Vector3 } from 'three';
import { addGrid } from '../core/builder';
import { DEG, TAU, clamp, lerp, smoothstep as ss } from '../core/math';
import { normalsFromHeight } from '../textures';
import type { Ctx } from '../parts/types';
import type { FaceOptions } from './body';

/**
 * The sculpted head. The head tube gives the skull; this module lays a grid
 * over it whose rows follow the eyelids and the lips exactly, pushes the
 * features in and out, and paints a face texture in the same grid space, so
 * geometry and paint always line up, whatever the proportions.
 *
 * Feature sizes below are metres on a life-size head (U = 1).
 */
export const HH = 0.235; // chin to crown at U = 1
// Stylised, not measured: the eyes sit a little below the middle of the head and the
// lower face is short, which leaves a big cranium and makes room for big eyes.
export const FE = 0.475; // eye line, as a fraction of the head height
export const FM = 0.208; // mouth line
const FN = 0.298; // base of the nose
export const EYE_R = 0.0185;
/** The eyelids lie this far off the eyeball. */
export const LID_GAP = 0.0018;
const IRIS_R = 0.009;

/** Row anchors: fractions of the head height where feature rows nominally sit. */
const ANCHORS = ['pole0', 'chin', 'lipB', 'lineL', 'lineM', 'lineU', 'lipT', 'base', 'tip', 'eyeLo', 'lidL', 'lidU', 'crease', 'eyeHi', 'brow', 'top', 'pole1'] as const;
type Anchor = (typeof ANCHORS)[number];
const NOM: number[] = [0, 0.095, FM - 0.038, FM - 0.004, FM, FM + 0.004, FM + 0.034, FN, FN + 0.057, FE - 0.068, FE - 0.019, FE + 0.03, FE + 0.046, FE + 0.066, FE + 0.108, 0.74, 1];
const COUNTS = [5, 4, 4, 1, 1, 4, 4, 4, 5, 4, 3, 2, 3, 2, 5, 8];
const A = Object.fromEntries(ANCHORS.map((n, i) => [n, i])) as Record<Anchor, number>;

export interface HeadGrid {
  rows: number;
  cols: number;
  /** Reference-space positions, rows × cols. */
  P: Float32Array;
  /** Face coordinates per vertex: metres on a life-size head, X to the character's left, Y up from the chin. */
  X: Float32Array;
  Y: Float32Array;
  /** 1 on the face, 0 on the back of the head. */
  F: Float32Array;
  /** Arc length round the head from the back seam, life-size metres. */
  S: Float32Array;
  /** Angle of each column from straight ahead, degrees (-180..180). */
  ang: Float32Array;
  /** Texture u of each column, cols + 1 long: 0 at the back seam, 1 back at it. Evener than the columns, so texels are about square on the skin. */
  uc: Float32Array;
  /** Texture v of each row: by height on the head (rows crowd round the eyes and lips; texels should not). */
  vr: Float32Array;
  /** Row index of each anchor. */
  row: Record<Anchor, number>;
  /** Head scale: reference metres per life-size metre. */
  U: number;
  /** Where the face coordinates start, in reference space: the height of the chin and the depth of the head's axis. */
  chinY: number;
  headZ: number;
  /** The grid's first vertex in its mesh, once drawn; each row holds cols + 1 of them (the seam column comes twice). */
  base: number;
  /** The columns that frame each eye, from the inner corner out: shut, the last one open, two between, the last one open, shut. */
  frame: number[][];
  eye: { xc: number; ye: number; w: number; hu: number; hl: number; lids: (s: number) => [number, number]; centreL: Vector3; centreR: Vector3; radius: number; iris: number };
  mouth: { w: number; open: boolean };
  /** How soft the face is, 0..1, from the jaw and the cheeks: fuller cheeks and lips, a rounder chin, and a lighter hand with the pen. */
  soft: number;
  /** What the paint has to follow of the face's own shape: the width of the head and of the nose, how much nose, cheek, chin and lip there is. */
  look: { wide: number; noseW: number; nose: number; cheeks: number; chin: number; lips: number };
  /** Stable description of everything the paint depends on. */
  key: string;
}

const _p = new Vector3();
const _n = new Vector3();

const EYE_SHAPE: Record<FaceOptions['eyes'], [number, number, number]> = {
  // drawn a size up from life: big, readable eyes carry a comic face
  round: [0.0168, 0.0074, 0.0052],
  tall: [0.017, 0.0088, 0.0058],
  sleepy: [0.0168, 0.0052, 0.0048],
  narrow: [0.0164, 0.0056, 0.0044],
};

export function buildHeadGrid(c: Ctx, face: FaceOptions): HeadGrid {
  const head = c.t.head;
  const P0 = c.rig.params;
  const d = c.d;
  const U = d.hh / HH;
  const chinY = d.chinY;
  const D = clamp(c.headDetail ?? c.detail, 0.5, 2);
  const ns = 0.35 + 0.65 * P0.noseSize;

  // ---- columns: dense across the face, sparse round the back ---------------------
  const half = Math.max(16, Math.round(40 * D));
  const cols = half * 2;
  const dens = (a: number) => 1 + 4.2 * Math.exp(-((a / 38) * (a / 38)));
  const cdf: number[] = [0];
  for (let a = 0; a < 180; a++) cdf.push(cdf[a] + dens(a + 0.5));
  const angleAt = (k: number): number => {
    // k in 0..half → angle from the front in degrees
    const target = (k / half) * cdf[180];
    let a = 0;
    while (a < 179 && cdf[a + 1] < target) a++;
    return a + (target - cdf[a]) / (cdf[a + 1] - cdf[a]);
  };
  const ang = new Float32Array(cols); // column 0 is the back seam; angles run -180 → 180
  for (let j = 0; j < cols; j++) {
    const k = j - half;
    ang[j] = k < 0 ? -angleAt(-k) : angleAt(k);
  }

  // texture u: the face gets about twice the texels of the back of the head, not the five times its columns would give it
  const uc = new Float32Array(cols + 1);
  for (let j = 0; j < cols; j++) {
    const a0 = ang[j], a1 = j + 1 < cols ? ang[j + 1] : 180;
    const mid = (a0 + a1) / 2;
    uc[j + 1] = uc[j] + (a1 - a0) * (1 + 1.1 * Math.exp(-((mid / 52) * (mid / 52))));
  }
  for (let j = 1; j <= cols; j++) uc[j] /= uc[cols];

  // ---- rows -----------------------------------------------------------------------
  const counts = COUNTS.map((n) => (n === 1 ? 1 : Math.max(2, Math.round(n * D))));
  const rowSeg: number[] = [0];
  const rowQ: number[] = [0];
  const row = {} as Record<Anchor, number>;
  row.pole0 = 0;
  for (let k = 0; k < counts.length; k++) {
    for (let i = 1; i <= counts[k]; i++) {
      let q = i / counts[k];
      if (k === 0) q = Math.pow(q, 1.8);
      if (k === counts.length - 1) q = 1 - Math.pow(1 - q, 1.8);
      rowSeg.push(k);
      rowQ.push(q);
    }
    row[ANCHORS[k + 1]] = rowSeg.length - 1;
  }
  const rows = rowSeg.length;
  const vr = new Float32Array(rows);
  for (let i = 1; i < rows; i++) {
    const f0 = i === 1 ? 0 : lerp(NOM[rowSeg[i - 1]], NOM[rowSeg[i - 1] + 1], rowQ[i - 1]);
    const f1 = lerp(NOM[rowSeg[i]], NOM[rowSeg[i] + 1], rowQ[i]);
    const mid = (f0 + f1) / 2;
    // half as many texels again for the face as for the crown and under the chin
    vr[i] = vr[i - 1] + (f1 - f0) * (1 + 0.5 * ss(0.03, 0.1, mid) * (1 - ss(0.62, 0.72, mid)));
  }
  for (let i = 1; i < rows; i++) vr[i] /= vr[rows - 1];

  // ---- feature layout ---------------------------------------------------------------
  const es = P0.eyeSize;
  const [w0, hu0, hl0] = EYE_SHAPE[face.eyes];
  // a round, young face has round eyes: less wide, more open, and more iris than white
  const round = ss(1.12, 1.4, P0.cheeks);
  const w = w0 * es * (1 - 0.1 * round), hu = hu0 * es * (1 + 0.2 * round), hl = hl0 * es * (1 + 0.1 * round);
  // (and so has any wide-open eye, or it is all white and stares)
  const iris = 1 + Math.min(0.3, 0.25 * Math.max(0, es - 1) + 0.1 * round);
  // (a broad face has its eyes and cheekbones further apart)
  const wide = lerp(1, P0.faceWidth, 0.8);
  const xc = 0.0335 * P0.eyeSpacing * lerp(1, P0.faceWidth, 0.6);
  const ye = FE * HH;
  const ym = FM * HH;
  // a narrow jaw carries a smaller mouth
  const wm = 0.0228 * lerp(1, P0.jaw, 0.7) * P0.mouthWidth;
  const noseW = lerp(1, P0.noseWidth, 0.9);
  // the nose in profile: scooped and turned up, or high and hooked
  const snub = Math.max(0, -P0.noseBridge), hook = Math.max(0, P0.noseBridge);
  const lips = P0.lips;
  const cheeks = P0.cheeks;
  // hollow cheeks sink further in, full ones not at all
  const hollow = clamp(1 - 1.6 * (cheeks - 1), 0, 1.7);
  const chin = lerp(0.72, 1.36, (P0.chin - 0.6) / 0.8);
  const open = face.mouth === 'open';
  const cv = face.mouth === 'smile' ? 0.003 : face.mouth === 'frown' ? -0.004 : open ? 0.001 : -0.0006;
  const tOf = (f: number) => head.tOf(chinY + f * d.hh);
  const baseX = (f: number, theta: number) => {
    head.surf(tOf(f), theta, _p, _n);
    return _p.x / U;
  };
  // where the eye sits in depth: find the base surface at the eye centre
  let zEye = 0;
  {
    let prevX = 0, prevZ = 0;
    for (let a = 0; a <= 70; a += 2) {
      head.surf(tOf(FE), (90 - a) * DEG, _p, _n);
      const x = _p.x / U;
      if (x >= xc) {
        const k = (xc - prevX) / Math.max(1e-6, x - prevX);
        zEye = lerp(prevZ, _p.z, a === 0 ? 0 : k);
        break;
      }
      prevX = x;
      prevZ = _p.z;
      zEye = _p.z;
    }
  }
  // (the ball grows with the eye, or a big eye is wider than what fills it)
  const ball = EYE_R * clamp(w / w0, 1, 1.5);
  const R = ball * U;
  const RL = (ball + LID_GAP) * U;
  const cy = chinY + FE * d.hh;
  const cz = zEye - (ball + 0.0046) * U;
  const centreL = new Vector3(xc * U, cy, cz);
  const centreR = new Vector3(-xc * U, cy, cz);

  const P = new Float32Array(rows * cols * 3);
  const X = new Float32Array(rows * cols);
  const Y = new Float32Array(rows * cols);
  const F = new Float32Array(rows * cols);
  const act = new Float64Array(NOM.length);
  // the lids across an eye, from -1 at the inner corner to 1 at the outer one, as heights over the eye line.
  // Almond eyes: the outer corner sits higher than the inner one
  const lids = (s: number): [number, number] => {
    const sc = clamp(s, -1, 1), yc = (0.0024 + 0.0042 * P0.eyeTilt) * sc;
    return [yc - hl * Math.pow(1 - sc * sc, 0.9) * (1 + 0.25 * sc), yc + hu * Math.pow(1 - sc * sc, 0.75) * (1 - 0.15 * sc)];
  };
  const eyeS = new Float32Array(cols).fill(9);
  const g2 = (x: number, sx: number, y: number, sy: number) => Math.exp(-(x * x) / (sx * sx) - (y * y) / (sy * sy));
  // a heavy jaw comes with a heavy brow; a slight one with a smooth forehead, full cheeks and lips and a round chin
  // (and so does a face with full cheeks, whatever its jaw: a child's)
  const browK = clamp(0.45 + 2.75 * (P0.jaw - 0.8), 0.45, 1.15) * (1 - 0.8 * round);
  const soft = Math.max(1 - ss(0.86, 1, P0.jaw), round);
  // how deep the eyes are set, and how far over its edge the upper lid folds (a sleepy eye is hooded)
  const set = (1 - 0.5 * round) * lerp(0.85, 1.1, ss(0.85, 1.15, P0.jaw));
  const fold = (face.eyes === 'sleepy' ? 0.0022 : 0.0036) * es;

  for (let j = 0; j < cols; j++) {
    const a = ang[j];
    const theta = (90 - a) * DEG;
    const front = Math.abs(a) < 90;
    for (let k = 0; k < NOM.length; k++) act[k] = NOM[k];
    let sE = 9, sM = 9, lineY = 0, tU = 0, tL = 0;
    if (front) {
      // eyelids
      const xe = baseX(FE, theta);
      sE = (Math.abs(xe) - xc) / w;
      eyeS[j] = sE;
      const bl = ss(1, 1.7, Math.abs(sE));
      const [lo, up] = lids(sE);
      act[A.lidU] = lerp(FE + up / HH, NOM[A.lidU], bl);
      act[A.lidL] = lerp(FE + lo / HH, NOM[A.lidL], bl);
      // the fold of the upper lid runs along its edge, nearer to it at the corners
      act[A.crease] = lerp(FE + (up + fold * (0.55 + 0.45 * (1 - clamp(sE, -1, 1) ** 2))) / HH, NOM[A.crease], bl);
      // lips
      const xm = baseX(FM, theta);
      sM = xm / wm;
      const blm = ss(1, 1.6, Math.abs(sM));
      const sm = clamp(sM, -1, 1);
      // the line dips where the middle of the upper lip rests on the lower
      lineY = cv * (sm * sm - 0.35) - 0.0007 * Math.exp(-(sm * sm) / (0.2 * 0.2));
      // upper lip: two peaks and a dip between them, thinning to nothing at the corners
      tU = Math.pow(Math.min(1, (1 - Math.abs(sm)) / 0.7), 0.82) * (1 - 0.36 * Math.exp(-(sm * sm) / (0.15 * 0.15)));
      // lower lip: fullest in the middle
      tL = Math.pow(1 - sm * sm, 1.08);
      const gap = open ? 0.0075 * Math.pow(1 - sm * sm, 0.8) : 0;
      const yU = lineY + 0.0003;
      const yM = lineY - gap * 0.5;
      const yL = lineY - gap - 0.0003;
      const set = (k: number, y: number) => (act[k] = lerp(FM + y / HH, NOM[k], blm));
      set(A.lineU, yU);
      set(A.lineM, yM);
      set(A.lineL, yL);
      set(A.lipT, yU + 0.0004 + 0.0088 * lips * (1 + 0.2 * soft) * tU);
      set(A.lipB, yL - 0.0004 - 0.0094 * lips * (1 + 0.15 * soft) * tL);
      // the nose tip hangs lower than its row would sit: lower still on a hooked nose, and hardly on one turned up
      const xt = baseX(NOM[A.tip], theta);
      act[A.tip] = lerp(NOM[A.tip], FN + 0.031 + 0.011 * snub - 0.008 * hook, Math.exp(-(xt * xt) / (0.017 * 0.017)));
    }
    const yTip = act[A.tip] * HH;
    const yBase = NOM[A.base] * HH;
    const yRoot = (FE + 0.045) * HH;

    for (let i = 0; i < rows; i++) {
      const k = rowSeg[i];
      const q = rowQ[i];
      const f = i === 0 ? 0 : lerp(act[k], act[k + 1], q);
      head.surf(tOf(f), theta, _p, _n);
      const x = _p.x / U;
      const y = (_p.y - chinY) / U;
      const ax = Math.abs(x);
      const sgn = x >= 0 ? 1 : -1;
      const fw = front ? ss(0.0, 0.4, _n.z) : 0;
      const vi = i * cols + j;
      X[vi] = x;
      Y[vi] = y;
      F[vi] = fw;
      if (fw > 0) {
        let dn = 0, dz = 0, dx = 0;
        // ---- brow, sockets, cheeks ----
        const ex = ax - xc;
        const ey = y - ye;
        // the brow: a soft ridge that arches over each eye and falls away to the temple
        const tb = clamp((ax - 0.006) / 0.052, 0, 1);
        const yb = ye + 0.0222 + 0.0034 * Math.sin(Math.PI * Math.pow(tb, 0.8)) - 0.0035 * tb * tb;
        dn += 0.0032 * browK * Math.exp(-((y - yb) * (y - yb)) / (0.0095 * 0.0095)) * ss(0.002, 0.02, ax) * (1 - ss(0.048, 0.068, ax));
        dn += 0.0018 * browK * g2(x, 0.012, y - (ye + 0.0245), 0.0095);
        // the socket: a shallow dish, deepest beside the root of the nose, and hollow under the brow on a hard face
        dz -= set * (0.0046 * g2(ex, 0.021, ey, 0.0135) + 0.0056 * g2(ex + w + 0.0015, 0.0085, ey - 0.001, 0.0115)) + 0.0014 * browK * (1 - round) * g2(ex - 0.003, 0.02, ey - 0.0135, 0.006);
        // the root of the nose sits back between the eyes
        dz -= 0.0018 * (1 - 0.8 * hook) * (1 - Math.min(1, 2 * snub)) * (1 - 0.5 * round) * g2(x, 0.011, y - (ye + 0.003), 0.008);
        // the cheekbone, below the outer corner of the eye, and the cheek falling in under it
        dn += 0.0038 * g2(ax - 0.046 * wide, 0.019, y - 0.094, 0.018);
        dn -= 0.003 * (1 - 0.65 * soft) * hollow * g2(ax - 0.046 * wide, 0.016, y - 0.058, 0.021);
        // full cheeks: an apple under each eye
        if (cheeks > 1) dn += 0.007 * (cheeks - 1) * g2(ax - 0.039 * wide, 0.021, y - 0.074, 0.024);
        // ---- mouth ----
        // the teeth stand in an arch, and the lips lie on it
        dn += 0.0044 * g2(x, 0.031, y - (ym + 0.004), 0.023);
        const inM = Math.abs(sM) < 1;
        const tap = inM ? Math.pow(1 - sM * sM, 0.75) : 0;
        const plump = lerp(1, lips, 0.6) * (1 + 0.15 * soft);
        // a lip stands off the skin along its edge, the upper one more: that edge is what draws a mouth
        const rimU = 0.0008 * plump * Math.sqrt(tap), rimL = 0.0004 * plump * Math.sqrt(tap);
        // the upper lip leads, with a small bead in the middle; the lower lip is a fuller cushion
        if (k === A.lineU && inM) dn += plump * (0.0033 + 0.0008 * Math.exp(-(sM * sM) / (0.15 * 0.15))) * Math.sin(Math.PI * Math.pow(q, 0.72)) * (1 - 0.2 * q) * tap + rimU * q;
        if (k === A.lipT && inM) dn += rimU * Math.exp(-Math.max(0, y - act[A.lipT] * HH) / 0.0026);
        if (k === A.lipB && inM) dn += plump * 0.0038 * Math.sin(Math.PI * Math.pow(1 - q, 0.7)) * tap + rimL * (1 - q);
        if (k === A.chin && inM) dn += rimL * Math.exp(-Math.max(0, act[A.lipB] * HH - y) / 0.0026);
        const onLine = i >= row.lineL && i <= row.lineU;
        if (onLine && inM) dn -= 0.0015 * Math.sqrt(tap) + (i === row.lineM ? (open ? 0.02 * tap : 0.002 * tap) : 0);
        // the corners tuck back into the cheeks
        dn -= 0.0034 * g2(ax - wm - 0.001, 0.0058, y - (ym + lineY), 0.0055);
        // the groove under the lower lip, then the chin: a pad with a flat front
        dn -= 0.0036 * lerp(0.55, 1, Math.min(1.4, chin)) * g2(x, 0.017, y - (ym - 0.0165), 0.0058);
        dn += 0.0058 * chin * (1 - 0.35 * soft) * Math.exp(-Math.pow(ax / 0.022, 2.6)) * Math.exp(-Math.pow((y - 0.0195) / 0.014, 2));
        // philtrum: a shallow channel between two ridges, from the nose to the bow of the lip
        dn -= (0.0012 * Math.exp(-(x * x) / (0.0038 * 0.0038)) - 0.0005 * Math.exp(-((ax - 0.0066) * (ax - 0.0066)) / (0.0034 * 0.0034))) * ss(ym + lineY + 0.004, ym + lineY + 0.009, y) * (1 - ss(yBase - 0.004, yBase + 0.001, y));
        // ---- nose ----
        const prof = (wd: number, pw = 2.2) => Math.exp(-Math.pow(ax / (wd * noseW), pw));
        if (y > yBase - 0.004) {
          // In profile two lines: the bridge down from between the eyes, straight, sagging (a snub nose) or over a hump
          // (a hooked one), and the underside out from the lip. Each runs on past the tip, and the nose is the lower of
          // the two run together, so that the tip is round.
          const r = (y - yTip) / (yRoot - yTip), qn = Math.max(0, (y - yBase) / Math.max(1e-6, yTip - yBase));
          if (r < 1.3) {
            const rc = clamp(r, 0, 1);
            const bridge = (0.0195 * Math.pow(Math.max(0, 1 - r), 1.05 + 0.9 * snub) + 0.0012 + (0.0011 * (1 - snub) + 0.0046 * hook) * Math.exp(-Math.pow((r - 0.5) / 0.27, 2))) * (1 - ss(1, 1.3, r));
            const under = 0.0207 * Math.pow(qn, 0.8);
            const kt = 0.011, ht = Math.max(0, kt - Math.abs(bridge - under)) / kt;
            const pr = ns * (Math.min(bridge, under) - 0.25 * ht * ht * kt);
            // narrow along the bridge, broad at the tip, a narrow column under it; the flanks run out into the cheek
            const wn = (qn < 1 ? lerp(0.0062, 0.0084, qn) : lerp(0.0084, 0.0062, Math.pow(rc, 0.5))) * (0.7 + 0.3 * ns);
            dz += pr * (qn < 1 ? prof(wn, 2.4) : lerp(0.84, 0.72, rc) * prof(wn, lerp(2.4, 1.9, rc)) + lerp(0.16, 0.28, rc) * prof(lerp(0.016, 0.0125, rc), 2));
          }
          // nostrils
          if (qn < 1) dz -= ns * 0.003 * Math.sin(Math.PI * qn) * Math.exp(-Math.pow((ax - 0.0056 * noseW) / (0.0026 * noseW), 2));
        }
        // the wings: small, set back from the tip, and ending above the foot of the column
        const ala = ns * Math.exp(-Math.pow(Math.hypot((ax - 0.0094 * noseW) / (0.005 * noseW), (y - (yBase + 0.0088)) / 0.0058), 2.2));
        dz += 0.0056 * ala;
        dx += sgn * 0.0014 * ala;

        _p.addScaledVector(_n, dn * U * fw);
        _p.z += dz * U * fw;
        _p.x += dx * U * fw;

        // ---- eyelids hug the eyeball; the opening is a pocket behind it ----
        const C = sgn > 0 ? centreL : centreR;
        const ddx = _p.x - C.x;
        const ddy = _p.y - C.y;
        const rr = RL * RL - ddx * ddx - ddy * ddy;
        if (rr > 0) {
          // (run together, not cut into each other: no hard line where the lid leaves the ball)
          const zs = C.z + Math.sqrt(rr), kf = 0.003 * U, hh = Math.max(0, kf - Math.abs(zs - _p.z)) / kf;
          _p.z = Math.max(_p.z, zs) + 0.25 * hh * hh * kf;
        }
        // the fold of the upper lid
        if (i === row.crease) _p.z -= 0.0016 * U * (1 - ss(0.6, 1, Math.abs(sE)));
        if (i === row.crease + 1) _p.z += 0.0005 * U * (1 - ss(0.6, 1, Math.abs(sE)));
        if (k === A.lidL && q < 0.999 && Math.abs(sE) < 1) _p.z = Math.min(_p.z, C.z + R * 0.2);
      }
      P[vi * 3] = _p.x;
      P[vi * 3 + 1] = _p.y;
      P[vi * 3 + 2] = _p.z;
    }
  }
  // arc length along each row, so paint can be laid down at real size
  const S = new Float32Array(rows * cols);
  for (let i = 0; i < rows; i++)
    for (let j = 1; j < cols; j++) {
      const a = (i * cols + j) * 3, b = a - 3;
      S[i * cols + j] = S[i * cols + j - 1] + Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]) / U;
    }
  const key = [face.eyes, face.mouth, face.brows, face.stubble, face.lines, face.lashes, P0.headSize, P0.jaw, P0.eyeSize, P0.eyeSpacing, P0.noseSize, P0.faceWidth, P0.cheeks, P0.chin, P0.noseWidth, P0.noseBridge, P0.lips, P0.mouthWidth, P0.eyeTilt, rows, cols].join('|');
  const look = { wide, noseW, nose: ns, cheeks, chin: P0.chin, lips };
  // the columns an eye cannot do without: at either corner the first where the lids have met and the last where they are apart, and two between
  const frame = [-1, 1].map((side) => {
    const mine = Array.from({ length: cols }, (_, j) => j).filter((j) => ang[j] * side > 0 && eyeS[j] < 8);
    const near = (to: number, ok: (s: number) => boolean) => mine.filter((j) => ok(eyeS[j])).sort((a, b) => Math.abs(eyeS[a] - to) - Math.abs(eyeS[b] - to))[0];
    return [...new Set([near(-1, (s) => s <= -1), ...[-1, -0.4, 0.4, 1].map((to) => near(to, (s) => Math.abs(s) < 1)), near(1, (s) => s >= 1)].filter((j) => j !== undefined))];
  });
  return { rows, cols, P, X, Y, F, S, ang, uc, vr, row, U, chinY, headZ: d.headZ, base: 0, frame, eye: { xc, ye, w, hu, hl, lids, centreL, centreR, radius: R, iris }, mouth: { w: wm, open }, soft, look, key };
}

/** Draw the head grid and both eyeballs. */
export function drawHead(c: Ctx, g: HeadGrid): void {
  const hd = c.rigid('Head');
  const { rows, cols, P } = g;
  // hint: away from the head centre line
  const H = new Float32Array(P.length);
  const cx = 0, cy = c.d.chinY + c.d.hh * 0.5, cz = c.d.headZ;
  for (let i = 0; i < rows * cols; i++) {
    H[i * 3] = P[i * 3] - cx;
    H[i * 3 + 1] = P[i * 3 + 1] - cy;
    H[i * 3 + 2] = P[i * 3 + 2] - cz;
  }
  const uvs = new Float32Array(rows * (cols + 1) * 2);
  for (let i = 0; i < rows; i++)
    for (let j = 0; j <= cols; j++) {
      uvs[(i * (cols + 1) + j) * 2] = g.uc[j];
      uvs[(i * (cols + 1) + j) * 2 + 1] = g.vr[i];
    }
  const sink = c.m('head');
  sink.uniqueUV = true;
  g.base = sink.count;
  // thinned (a game build), an eye stays an eye: both lids and the columns that frame it stay, and a row of the hollow
  // behind the eyeball between the lids, or the hollow closes and its walls lie across the eye. (The hollow is seen: at
  // the corners one looks past the eyeball into it.)
  const at = sink.grids.length / 3;
  sink.frame.push(at, 0, g.row.lidL, at, 0, g.row.lidU, at, 0, g.row.brow, ...g.frame.flat().flatMap((j) => [at, 1, j]));
  sink.pockets.push(at, 0, g.row.lidL, g.row.lidU);
  addGrid(sink, rows, cols, P, () => hd, { closed: true, hint: H, uvs });

  // ---- eyeballs: the front of a sphere, with a radial texture layout ----
  // In a build that is thinned an eyeball is the piece of the ball that the lids show, with a skirt that falls away into
  // the head behind them: a whole ball comes through skin that has gone flat over it. Rays run from the middle to the
  // edge of the opening, the first to the outer corner and one to the inner (the two lie opposite each other).
  const eye = c.m('eye');
  eye.uniqueUV = true;
  const patch = c.headDetail !== null;
  const er = patch ? 5 : c.detail >= 1 ? 9 : 7;
  const ec = patch ? 16 : c.n(18);
  const amax = 118 * DEG;
  const R = g.eye.radius, W = g.eye.w * g.U, most = 0.985 * R;
  const tip = Math.atan2(g.eye.lids(1)[0] * g.U, W);
  for (const C of [g.eye.centreL, g.eye.centreR]) {
    const side = Math.sign(C.x);
    const open = (x: number, y: number) => {
      const s = (side * x) / W, [lo, up] = g.eye.lids(s);
      return Math.abs(s) < 1 && y < up * g.U && y > lo * g.U;
    };
    const EP = new Float32Array(er * ec * 3);
    const EH = new Float32Array(er * ec * 3);
    const EUV = new Float32Array(er * (ec + 1) * 2);
    for (let j = 0; j <= ec; j++) {
      const ph = (patch ? (side > 0 ? tip : Math.PI - tip) : 0) + (j / ec) * TAU;
      let edge = 0;
      for (let k = 0, far = most; patch && k < 16; k++) {
        const m = (edge + far) / 2;
        if (open(m * Math.cos(ph), m * Math.sin(ph))) edge = m;
        else far = m;
      }
      for (let i = 0; i < er; i++) {
        const skirt = patch && i === er - 1;
        const al = patch ? Math.asin(skirt ? Math.min(most, edge + 0.0035 * g.U) / R : ((i / (er - 2)) * edge) / R) : (i / (er - 1)) * amax;
        const rho = Math.pow(patch ? al / amax : i / (er - 1), 0.6) * 0.5;
        if (j < ec) {
          const o = (i * ec + j) * 3;
          EH[o] = Math.sin(al) * Math.cos(ph);
          EH[o + 1] = Math.sin(al) * Math.sin(ph);
          EH[o + 2] = Math.cos(al);
          EP[o] = C.x + EH[o] * R;
          EP[o + 1] = C.y + EH[o + 1] * R;
          EP[o + 2] = C.z + EH[o + 2] * R - (skirt ? 0.25 * R : 0);
        }
        const u = (i * (ec + 1) + j) * 2;
        EUV[u] = 0.5 + rho * Math.cos(ph);
        EUV[u + 1] = 0.5 + rho * Math.sin(ph);
      }
    }
    // the ring at the opening's edge stays, and the rays to its corners
    const at = eye.grids.length / 3;
    if (patch) eye.frame.push(at, 0, er - 2, at, 1, 0, at, 1, ec / 2);
    addGrid(eye, er, ec, EP, () => hd, { closed: true, hint: EH, uvs: EUV });
  }
}

// ---- paint -----------------------------------------------------------------------
const fr = (v: number) => v - Math.floor(v);
function h2(x: number, y: number, seed: number): number {
  let n = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1103515245);
  n ^= n >>> 16;
  return (n >>> 0) / 4294967296;
}
const sm3 = (t: number) => t * t * (3 - 2 * t);
function vnoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x), iy = Math.floor(y);
  const tx = sm3(x - ix), ty = sm3(y - iy);
  const a = h2(ix, iy, seed), b = h2(ix + 1, iy, seed), c2 = h2(ix, iy + 1, seed), d2 = h2(ix + 1, iy + 1, seed);
  return a + (b - a) * tx + (c2 - a) * ty + (a - b - c2 + d2) * tx * ty;
}
function pores(x: number, y: number): number {
  const ix = Math.floor(x), iy = Math.floor(y);
  let f1 = 9;
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      const px = ix + dx + h2(ix + dx, iy + dy, 5);
      const py = iy + dy + h2(ix + dx, iy + dy, 6);
      const dd = Math.hypot(px - x, py - y);
      if (dd < f1) f1 = dd;
    }
  return Math.min(1, f1 * 1.6);
}
const enc = (x: number) => Math.round(255 * Math.pow(clamp(x, 0, 1), 1 / 2.2));

function finish(data: Uint8Array, size: number, srgb: boolean, name: string, height = size): DataTexture {
  const t = new DataTexture(data, size, height, RGBAFormat, UnsignedByteType);
  t.wrapS = RepeatWrapping;
  t.wrapT = ClampToEdgeWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  t.name = name;
  t.needsUpdate = true;
  return t;
}

export interface FaceColors {
  skin: string;
  brows: string;
  mouth: string;
}
export interface FaceTextures {
  map: DataTexture;
  normalMap: DataTexture;
}

// 1024 square: the columns are dense over the face, and the rows need the height for drawn lines to stay crisp
const FACE_SIZE = 1024;
let faceCache: { key: string; size: number; tex: FaceTextures }[] = [];

/**
 * Paint the face for a head grid: skin tones, lips, brows, lashes; plus a matching normal map. One painted finer
 * before is given instead, unless `exact`: a game build lays its face out by its size, and has to be the same
 * build whatever was made before it.
 */
export function faceTextures(g: HeadGrid, colors: FaceColors, face: FaceOptions, size = FACE_SIZE, exact = false): FaceTextures {
  const hit = cachedFace(g, colors, size, exact);
  if (hit) return hit;
  const p = facePainter(g, colors, face, size);
  p.rows(0, size);
  return p.finish();
}

const faceKey = (g: HeadGrid, colors: FaceColors) => `${g.key}|${colors.skin}|${colors.brows}|${colors.mouth}`;
/** A face already painted for this head at `size` or finer (`exact`: at `size`), if there is one. */
function cachedFace(g: HeadGrid, colors: FaceColors, size: number, exact = false): FaceTextures | null {
  const key = faceKey(g, colors);
  let best: { key: string; size: number; tex: FaceTextures } | null = null;
  for (const e of faceCache) if (e.key === key && (exact ? e.size === size : e.size >= size) && (!best || e.size > best.size)) best = e;
  return best ? best.tex : null;
}

/**
 * Paint a face a few rows at a time, so a viewer can keep drawing frames while
 * a fine texture is on its way. `step` paints for about `budget` milliseconds
 * and returns the finished textures once every row is done.
 */
export function faceTexturesSliced(g: HeadGrid, colors: FaceColors, face: FaceOptions, size = FACE_SIZE): { step(budget?: number): FaceTextures | null } {
  const hit = cachedFace(g, colors, size);
  const p = hit ? null : facePainter(g, colors, face, size);
  let y = 0;
  let done: FaceTextures | null = hit;
  return {
    step(budget = 8) {
      if (done) return done;
      const t0 = performance.now();
      while (y < size && performance.now() - t0 < budget) {
        const y1 = Math.min(size, y + 8);
        p!.rows(y, y1);
        y = y1;
      }
      if (y >= size) done = p!.finish();
      return done;
    },
  };
}

function facePainter(g: HeadGrid, colors: FaceColors, face: FaceOptions, size: number): { rows(y0: number, y1: number): void; finish(): FaceTextures } {
  const key = faceKey(g, colors);
  const S = size, SH = size;
  const { rows, cols, X, Y, F, S: SA, ang, row } = g;
  const stub = face.stubble === 'heavy' ? 0.62 : face.stubble === 'light' ? 0.34 : 0;
  const skin = new Color(colors.skin);
  const brow = new Color(colors.brows);
  const lipC = new Color(colors.mouth);
  const alb = new Uint8Array(S * SH * 4);
  const hgt = new Float32Array(S * SH);
  const { xc, ye, w } = g.eye;
  const wm = g.mouth.w;
  const yN = FN * HH;
  const yM = FM * HH;
  const soft = g.soft;
  const { wide, noseW, cheeks } = g.look;
  // a small nose is drawn with a light hand, or its ink is all there is of it; a small chin and thin lips likewise
  const noseK = ss(0.45, 0.85, g.look.nose);
  const chinK = lerp(0.45, 1, ss(0.6, 1, g.look.chin));
  const hollow = clamp(1 - 1.6 * (cheeks - 1), 0, 1.35);
  // a round face is a young one: no shadows round the eyes
  const round = ss(1.12, 1.4, cheeks);
  const full = face.lashes === 'full' ? 1 : 0;
  // a soft face has a lighter, more arched brow, whichever kind it is
  const thick = (face.brows === 'thick' ? 1.4 : face.brows === 'thin' ? 0.46 : 0.88) * (1 - 0.26 * soft);
  // a thin brow is a drawn arch, set a little higher
  const lift = (face.brows === 'thin' ? 0.0022 : 0) + 0.0012 * soft;
  const tilt = face.brows === 'angry' ? -1 : face.brows === 'worried' ? 1 : 0;
  // how much of the face is drawn in: nothing but the features, the main planes, or every furrow
  const aged = face.lines === 'aged' ? 1 : 0;
  const heavy = face.lines === 'heavy' || aged ? 1 : 0;
  const lined = face.lines === 'none' ? 0 : 1;
  // lips are skin with blood in it: lean towards the mouth colour, keep the skin's lightness in mind
  const lipK = (0.7 + 0.12 * soft) * lerp(0.72, 1, ss(0.6, 1, g.look.lips));
  const lr = lerp(skin.r, lipC.r, lipK), lg = lerp(skin.g, lipC.g, lipK), lb = lerp(skin.b, lipC.b, lipK);
  const lum = 0.3 * skin.r + 0.6 * skin.g + 0.1 * skin.b;

  const g2 = (dx: number, sx: number, dy: number, sy: number) => Math.exp(-(dx * dx) / (sx * sx) - (dy * dy) / (sy * sy));
  // the pen: a slightly unsteady hand
  let wob = 0;
  // a brush pen, not a fineliner: the lines have to read from across a room
  const PW = 1.2;
  const pen = (d: number, wd: number) => 1 - ss(wd * PW - 0.00016, wd * PW + 0.00016, Math.abs(d + wob));
  const span1 = (v: number, a0: number, a1: number, soft: number) => ss(a0, a0 + soft, v) * (1 - ss(a1 - soft, a1, v));

  // which column each texel lies in (u is not uniform in columns), and how many columns one texel spans
  const colAt = new Float32Array(S);
  const colsPerTexel = new Float32Array(S);
  for (let tx = 0, j = 0; tx < S; tx++) {
    const u = (tx + 0.5) / S;
    while (j < cols - 1 && g.uc[j + 1] < u) j++;
    colAt[tx] = j + (u - g.uc[j]) / (g.uc[j + 1] - g.uc[j]);
    colsPerTexel[tx] = 1 / S / (g.uc[j + 1] - g.uc[j]);
  }
  const rowAt = new Float32Array(SH);
  for (let ty = 0, i = 0; ty < SH; ty++) {
    const v = (ty + 0.5) / SH;
    while (i < rows - 2 && g.vr[i + 1] < v) i++;
    rowAt[ty] = i + (v - g.vr[i]) / (g.vr[i + 1] - g.vr[i]);
  }
  const paintRows = (y0: number, y1: number): void => {
  for (let ty = y0; ty < y1; ty++) {
    const gi = rowAt[ty];
    const i0 = Math.min(rows - 2, Math.floor(gi));
    const fi = gi - i0;
    for (let tx = 0; tx < S; tx++) {
      const gj = colAt[tx];
      const j0 = Math.floor(gj) % cols;
      const j1 = (j0 + 1) % cols;
      const fj = gj - Math.floor(gj);
      const a = i0 * cols + j0, b = i0 * cols + j1, c2 = a + cols, d2 = b + cols;
      const x = lerp(lerp(X[a], X[b], fj), lerp(X[c2], X[d2], fj), fi);
      const y = lerp(lerp(Y[a], Y[b], fj), lerp(Y[c2], Y[d2], fj), fi);
      const fw = lerp(lerp(F[a], F[b], fj), lerp(F[c2], F[d2], fj), fi);
      const ax = Math.abs(x);
      // the cheeks' own places, on a face of any width
      const axc = ax / wide;

      // ---- skin: uneven, warmer where blood is close ----
      // arc position round the head; the back seam is where it wraps, so extend it there instead of blending across
      const wrap = j1 === 0;
      const sa0 = wrap ? SA[a] + fj * (SA[a] - SA[a - 1]) : lerp(SA[a], SA[b], fj);
      const sa1 = wrap ? SA[c2] + fj * (SA[c2] - SA[c2 - 1]) : lerp(SA[c2], SA[d2], fj);
      const sa = lerp(sa0, sa1, fi);
      // metres per texel: fine detail fades where the texture is stretched (back of the head)
      const span = Math.abs(wrap ? SA[a] - SA[a - 1] : SA[b] - SA[a]) * colsPerTexel[tx];
      const fine = 1 - ss(0.3, 0.85, span * 620);
      const mott = vnoise(sa * 60, y * 60, 1) * 0.6 + vnoise(sa * 170, y * 170, 2) * 0.4;
      const tone = 0.96 + 0.04 * mott;
      let ink = 0;
      let r = skin.r * (tone + 0.02);
      let gC = skin.g * (tone - 0.03 * (1 - mott));
      let bC = skin.b * (tone - 0.045 * (1 - mott));
      let h = 0.5;
      if (fine > 0.02 && fw > 0.01) h += 0.02 * fine * (pores(sa * 620, y * 620) - 0.6);
      if (fw > 0.01) {
        const blush = fw * ((0.5 + 0.5 * Math.max(0, cheeks - 1)) * g2(axc - 0.043, 0.02, y - 0.095 + 0.016 * Math.max(0, cheeks - 1), 0.02) + 0.25 * g2(x, 0.011, y - yN - 0.0093, 0.011) + 0.2 * g2(x, 0.02, y - 0.02, 0.014));
        gC *= 1 - 0.2 * blush;
        bC *= 1 - 0.24 * blush;
        // deep-set and shadowed only on a hard face: on any other the sockets are a light wash, or the eyes look bruised
        const sock = (heavy ? 0.85 : 0.18) * (1 - 0.65 * round) * fw * g2(ax - xc - 0.002, heavy ? 0.02 : 0.016, y - ye - 0.002, 0.0125);
        r *= 1 - 0.2 * sock;
        gC *= 1 - 0.3 * sock;
        bC *= 1 - 0.3 * sock;
        // ---- painted light and shade: the planes of the face, as a colourist would block them in ----
        const lit =
          fw *
          (0.1 * g2(x, 0.0055, y - (yN + 0.03), 0.022) +
            0.09 * g2(axc - 0.041, 0.013, y - 0.103, 0.0075) +
            0.07 * g2(x, 0.032, y - (ye + 0.052), 0.016) +
            0.07 * g2(x, 0.011, y - 0.024, 0.008));
        const shade =
          fw *
          (0.13 * g2(x, 0.0105, y - (yN - 0.004), 0.0038) +
            0.1 * g2(x, 0.013, y - (yM - 0.0165), 0.0045) +
            (heavy ? 0.16 : 0.09) * (1 - 0.6 * soft) * hollow * g2(axc - 0.047, 0.014, y - 0.063, 0.017) +
            (heavy ? 0.12 : 0.03) * g2(ax - 0.0125 * noseW, 0.005, y - (yN + 0.02), 0.016) +
            0.22 * (1 - ss(0.002, 0.02, y)));
        r = r * (1 + lit) * (1 - 0.62 * shade);
        gC = gC * (1 + lit) * (1 - 0.95 * shade);
        bC = bC * (1 + 0.9 * lit) * (1 - 0.9 * shade);

        // ---- lips ----
        const sM = x / wm;
        if (Math.abs(sM) < 1.08) {
          const edge = 1 - ss(0.9, 1.06, Math.abs(sM));
          const band = ss(row.lipB - 0.45, row.lipB + 0.5, gi) * (1 - ss(row.lipT - 0.5, row.lipT + 0.45, gi));
          const m = band * edge;
          if (m > 0) {
            const crease = vnoise(sa * 3400, y * 120, 3);
            const v = 0.86 + 0.2 * crease;
            // darker towards the line between the lips, lighter on the lower lip's belly
            const toLine = 1 - clamp(Math.abs(gi - row.lineM) / 3.2, 0, 1);
            // the upper lip faces down, so it is drawn in shadow; the lower one catches the light
            const k = v * (1 - 0.3 * toLine * toLine) * (gi > row.lineM ? 0.8 : 1.06);
            r = lerp(r, lr * k, m);
            gC = lerp(gC, lg * k, m);
            bC = lerp(bC, lb * k, m);
            h += m * (0.16 * (crease - 0.5) + 0.05);
          }
          const line = ss(row.lineL - 0.4, row.lineL - 0.05, gi) * (1 - ss(row.lineU + 0.1, row.lineU + 0.45, gi)) * (1 - ss(1.0, 1.12, Math.abs(sM)));
          if (line > 0) {
            r = lerp(r, lipC.r * 0.03, line);
            gC = lerp(gC, lipC.g * 0.015, line);
            bC = lerp(bC, lipC.b * 0.015, line);
            h -= 0.2 * line;
          }
        }
        // ---- nostrils ----
        if (gi > row.base && gi < row.tip) {
          const qn = (gi - row.base) / (row.tip - row.base);
          const no = Math.pow(Math.sin(Math.PI * qn), 2) * Math.exp(-Math.pow((ax - 0.0056 * noseW) / (0.0021 * noseW), 2));
          const k = clamp(no * 1.4, 0, 1) * 0.7;
          r *= 1 - k * 0.85;
          gC *= 1 - k * 0.9;
          bC *= 1 - k * 0.9;
        }
        // ---- eyes: pocket, lash line, lid crease ----
        const sE = (ax - xc) / w;
        if (Math.abs(sE) < 1.45) {
          const inX = 1 - ss(0.94, 1.03, Math.abs(sE));
          const pocket = ss(row.lidL + 0.2, row.lidL + 0.75, gi) * (1 - ss(row.lidU - 0.75, row.lidU - 0.2, gi)) * inX;
          if (pocket > 0) {
            r = lerp(r, 0.05, pocket);
            gC = lerp(gC, 0.012, pocket);
            bC = lerp(bC, 0.012, pocket);
          }
          // the upper lid is one heavy brush line, thickest at the outer corner, where it runs on into a short wing
          const out = clamp(sE * 0.5 + 0.5, 0, 1.2);
          // (plain lashes: a thinner line that stops at the corner of the eye, and next to nothing along the lower lid)
          const lashU = Math.exp(-Math.pow((gi - row.lidU - 0.3) / (full ? 0.7 + 0.6 * out : 0.46 + 0.2 * out), 2)) * (sE > 0 ? 1 - (full ? ss(1 + 0.0017 / w, 1 + 0.0058 / w, sE) : ss(0.96, 1.08, sE)) : 1 - ss(0.98, 1.1, -sE)) * (0.8 + 0.2 * out);
          const lashL = Math.exp(-Math.pow((gi - row.lidL) / 0.46, 2)) * inX * (full ? 0.1 + 0.42 * ss(-0.2, 0.8, sE) : 0.05 + 0.2 * ss(-0.2, 0.8, sE));
          const lash = 1 - Math.pow(1 - clamp(lashU * 1.25 + lashL, 0, 1), 3);
          r = lerp(r, 0.009, lash);
          gC = lerp(gC, 0.006, lash);
          bC = lerp(bC, 0.006, lash);
          const crease = Math.exp(-Math.pow((gi - row.crease) / 0.34, 2)) * (1 - ss(0.55, 0.95, Math.abs(sE)));
          r *= 1 - 0.3 * crease;
          gC *= 1 - 0.38 * crease;
          bC *= 1 - 0.38 * crease;
          h -= 0.22 * crease;
        }
        // ---- brows: short hairs along an arch ----
        if (face.brows !== 'none' && ax > 0.004 && ax < 0.06) {
          const t = clamp((ax - 0.0075) / 0.045, 0, 1);
          const yb = ye + 0.0196 + lift + (0.0052 + 0.0014 * soft) * Math.sin(Math.PI * Math.pow(t, 1.2)) * (1 - 0.35 * t) - 0.0028 * t * t + tilt * 0.0042 * (0.45 - t) - (tilt < 0 ? 0.001 : 0);
          const th = lerp(0.0066, 0.002, Math.pow(t, 1.25)) * thick;
          const dist = Math.abs(y - yb) / th;
          if (dist < 1.3) {
            const body = (1 - ss(0.45, 1.15, dist)) * ss(0.0, 0.1, t) * (1 - ss(0.9, 1.0, t)) * ss(0.0045, 0.009, ax);
            // hairs lean outwards: stretch the noise along a slanted direction
            const hair = vnoise(sa * 2600 + y * 1500 * (x > 0 ? 1 : -1), y * 420, 4);
            const m = (1 - Math.pow(1 - clamp(body * (1.0 + 0.5 * hair) * (1 - 0.15 * t), 0, 1), 2.2)) * fw;
            r = lerp(r, brow.r * 0.22, m);
            gC = lerp(gC, brow.g * 0.2, m);
            bC = lerp(bC, brow.b * 0.2, m);
            h += m * 0.2 * (hair - 0.3);
          }
        }
        // bags under the eyes and the fold from nose to mouth keep the skin from looking airbrushed
        const bag = lined * fw * g2(ax - xc + 0.001, 0.012, y - (ye - 0.0128), 0.003);
        const fold = lined * fw * g2(ax - 0.0165 * noseW - (yN + 0.0063 - y) * 0.5, 0.0024, y - yN + 0.0067, 0.013);
        const age = (heavy ? 0.1 : 0.05) * bag + (heavy ? 0.1 : 0.06) * (1 - 0.5 * soft) * fold;
        r *= 1 - 0.7 * age;
        gC *= 1 - age;
        bC *= 1 - age;
        h -= 0.08 * fold + 0.05 * bag;

        // ---- ink: the face is drawn as well as modelled ----
        if (ax < 0.08 && y > 0.004 && y < ye + 0.055) {
        wob = (vnoise(sa * 70, y * 70, 11) - 0.5) * 0.001;
        // cheekbone: a line from below the temple towards the mouth corner, with the side of the face in flat shadow
        const xl = (y > 0.062 ? 0.041 + (y - 0.062) * 0.46 : 0.041 - (0.062 - y) * 0.22) * wide;
        // (a hard face has it cut in with a line; on any other it is a soft turn of the cheek, or it reads as a scar)
        const hardEdge = heavy ? 0.003 : 0.009;
        const side = (heavy ? 1 : 0.55 * (1 - 0.5 * soft)) * Math.min(1, hollow) * fw * ss(-hardEdge, hardEdge, ax - xl + wob) * (1 - ss(0.1, 0.104, y)) * ss(0.012, 0.03, y);
        r *= 1 - 0.1 * side;
        gC *= 1 - 0.16 * side;
        bC *= 1 - 0.16 * side;
        if (heavy) {
          ink = Math.max(ink, 0.7 * pen(ax - xl, 0.0008) * span1(y, 0.07, 0.099, 0.012));
          // the fold from nose to mouth
          ink = Math.max(ink, 0.8 * pen(ax - 0.0165 * noseW - (yN + 0.0063 - y) * 0.5, 0.001) * span1(y, yN - 0.0157, yN + 0.0043, 0.008));
          // two short hatch strokes below the cheekbone
          // (one, and short: two long ones side by side are a scar)
          ink = Math.max(ink, 0.4 * pen(ax - xl - 0.0045, 0.0007) * span1(y, 0.076, 0.089, 0.006));
          // jaw hatching
          const hatch = fr((y + ax * 0.9) / 0.0052);
          ink = Math.max(ink, 0.6 * (1 - ss(0.1, 0.2, Math.abs(hatch - 0.5))) * ss(0.4, 0.75, g2(axc - 0.06, 0.008, y - 0.047, 0.013)));
          // frown ticks between the brows
          ink = Math.max(ink, 0.85 * pen(ax - 0.0042 - (y - ye - 0.016) * 0.25, 0.0009) * span1(y, ye + 0.014, ye + 0.028, 0.004));
          // one broken line across the forehead
          ink = Math.max(ink, 0.65 * pen(y - ye - 0.045 - 0.002 * Math.cos(x * 60), 0.0009) * span1(x, -0.03, 0.024, 0.012) * ss(0.35, 0.5, vnoise(x * 190, 3, 12)));
          // under the eyes
          ink = Math.max(ink, 0.7 * pen(y - (ye - 0.0135) - 30 * (ax - xc) * (ax - xc), 0.0008) * span1(ax, xc - 0.011, xc + 0.011, 0.006));
        }
        if (aged) {
          // old age: crow's feet fanning from the outer corner of the eye
          const x0 = xc + w + 0.0035;
          for (let q = -1; q <= 1; q++) ink = Math.max(ink, 0.75 * pen(y - ye - 0.0012 - q * (0.003 + 0.42 * (ax - x0)), 0.0008) * span1(ax, x0, x0 + 0.0105 - 0.002 * Math.abs(q), 0.004));
          // bags: a second, lower arc under each eye
          ink = Math.max(ink, 0.65 * pen(y - (ye - 0.0195) - 20 * (ax - xc) * (ax - xc), 0.0008) * span1(ax, xc - 0.012, xc + 0.013, 0.006));
          // two long furrows across the forehead, above and below the broken one
          for (const [fy, seed] of [[0.036, 21], [0.055, 22]] as const)
            ink = Math.max(ink, 0.7 * pen(y - ye - fy - 0.0016 * Math.cos(x * 55 + seed), 0.0009) * span1(x, -0.036, 0.036, 0.014) * ss(0.22, 0.38, vnoise(x * 150, seed, 12)));
          // the fold that runs down from each corner of the mouth, and a crease in the cheek beside it
          ink = Math.max(ink, 0.75 * pen(ax - wm - 0.0035 - (yM - y) * 0.22, 0.0009) * span1(y, yM - 0.017, yM - 0.001, 0.005));
          ink = Math.max(ink, 0.6 * pen(ax - 0.034 - (yN - y) * 0.3, 0.0009) * span1(y, yM - 0.006, yN + 0.004, 0.008));
        }
        // the nose: its shadow side from the bridge down, the hook under the tip, and the wings
        const nl = (0.0064 + 0.0012 * Math.sin((y - yN - 0.009) * 60)) * noseW;
        // (the long line up the bridge is for a hard face; any other gets a short stroke beside the tip, fainter the softer the face)
        if (heavy) ink = Math.max(ink, 0.9 * pen(x - nl, 0.001) * span1(y, yN + 0.012, ye - 0.008, 0.01));
        else if (lined) ink = Math.max(ink, 0.3 * (1 - 0.6 * soft) * pen(x - nl, 0.00085) * span1(y, yN + 0.011, yN + 0.029, 0.009));
        ink = Math.max(ink, 0.9 * lerp(0.55, 1, noseK) * pen(y - yN - 0.0008 - (34 / noseW) * x * x, 0.00095) * span1(x, -0.0062 * noseW, 0.0062 * noseW, 0.0035));
        const wing = Math.hypot(ax - 0.0094 * noseW, (y - yN - 0.0086) * 0.9) - 0.0056 * lerp(1, noseW, 0.5);
        ink = Math.max(ink, (0.62 - 0.25 * soft) * noseK * pen(wing, 0.00085) * ss(0.0112 * noseW, 0.0134 * noseW, ax) * span1(y, yN + 0.0035, yN + 0.0115, 0.003));
        // under the lower lip, and the chin
        ink = Math.max(ink, (0.7 - 0.5 * soft) * chinK * pen(y - yM + 0.0172 - 14 * x * x, 0.0008) * span1(x, -0.0095, 0.0095, 0.006));
        // outline the lips
        if (Math.abs(sM) < 1.08) {
          const edge = 1 - ss(0.9, 1.06, Math.abs(sM));
          const band = ss(row.lipB - 0.45, row.lipB + 0.5, gi) * (1 - ss(row.lipT - 0.5, row.lipT + 0.45, gi));
          const m = band * edge;
          // only the bow of the upper lip is outlined; the lower lip is told by the shadow under it
          if (gi > row.lineM) ink = Math.max(ink, 0.5 * ss(0.12, 0.4, m) * (1 - ss(0.5, 0.8, m)) * (1 - ss(0.3, 0.6, Math.abs(sM))));
        }
        ink *= fw;
        }
      }
      // ---- beard shadow: jaw, chin and upper lip, rising to the sideburns ----
      if (stub > 0) {
        const aa = Math.abs(lerp(ang[j0], ang[j1 === 0 ? j0 : j1], fj));
        const yTop = lerp(yN + 0.0003, 0.135, ss(38, 78, aa));
        let m = (1 - ss(yTop - 0.014, yTop, y)) * (1 - ss(84, 100, aa)) * ss(0.004, 0.02, y);
        const sM = x / wm;
        // not on the lips
        if (Math.abs(sM) < 1.05 && aa < 60) m *= 1 - ss(row.lipB - 0.5, row.lipB + 0.6, gi) * (1 - ss(row.lipT - 0.6, row.lipT + 0.5, gi));
        if (m > 0) {
          const dots = 1 - pores(sa * 1500, y * 1500);
          const k = m * stub * (0.5 + 0.9 * dots);
          const kk = clamp(k, 0, 0.85);
          const grey = (brow.r + brow.g + brow.b) / 3;
          r = lerp(r, lerp(brow.r, grey, 0.4) * 0.5 + r * 0.22, kk);
          gC = lerp(gC, lerp(brow.g, grey, 0.4) * 0.5 + gC * 0.22, kk);
          bC = lerp(bC, lerp(brow.b, grey, 0.4) * 0.5 + bC * 0.24, kk);
          h += 0.1 * m * stub * (dots - 0.4);
        }
      }
      void lum;
      if (ink > 0) {
        // colours are mixed in linear light, where nine parts black to one of skin is still a mid grey: press harder
        const k = 1 - Math.pow(1 - Math.min(1, ink), 3);
        r = lerp(r, 0.01 + skin.r * 0.012, k);
        gC = lerp(gC, 0.006 + skin.g * 0.006, k);
        bC = lerp(bC, 0.006 + skin.b * 0.006, k);
      }
      const o = (ty * S + tx) * 4;
      alb[o] = enc(r);
      alb[o + 1] = enc(gC);
      alb[o + 2] = enc(bC);
      alb[o + 3] = 255;
      hgt[ty * S + tx] = h;
    }
  }
  };
  return {
    rows: paintRows,
    finish() {
      const tex: FaceTextures = {
        map: finish(alb, S, true, 'face_albedo', SH),
        normalMap: finish(normalsFromHeight(hgt, S, SH, 5 * (S / 1024), true), S, false, 'face_normal', SH),
      };
      faceCache.unshift({ key, size: S, tex });
      for (const old of faceCache.splice(8)) {
        old.tex.map.dispose();
        old.tex.normalMap.dispose();
      }
      return tex;
    },
  };
}

const eyeCache = new Map<string, DataTexture>();

/** A painted eye: sclera, iris fibres, limbal ring, pupil and a soft lid shadow. */
export function eyeTexture(irisColor: string, irisSize = 1): DataTexture {
  // the iris against the eyeball, 1 to 1.3 (in steps, so that a crowd shares a few textures)
  const big = Math.round(clamp(irisSize - 1, 0, 0.3) * 10) / 10;
  const id = irisColor + '|' + big;
  let t = eyeCache.get(id);
  if (t) return t;
  const S = 128;
  const data = new Uint8Array(S * S * 4);
  const iris = new Color(irisColor);
  // texture radius 0.5 ↔ 118° from the gaze; rho = (angle/118°)^0.6 / 2
  const rIris = Math.pow(Math.asin((IRIS_R * (1 + big)) / EYE_R) / (118 * DEG), 0.6) * 0.5;
  const rPupil = rIris * 0.44;
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const u = (x + 0.5) / S - 0.5;
      const v = (y + 0.5) / S - 0.5;
      const rad = Math.hypot(u, v);
      const angle = Math.atan2(v, u);
      // sclera: off-white, pinker and darker towards the corners, shaded under the upper lid
      const edge = ss(rIris, 0.4, rad);
      const veins = vnoise(x / 3 + 40, y / 7, 8) * edge;
      let r = 0.54 - 0.45 * edge;
      let g = 0.52 - 0.45 * edge - 0.02 * veins;
      let b = 0.51 - 0.44 * edge - 0.02 * veins;
      const k = rad / rIris;
      if (k < 1.08) {
        const fib = vnoise(angle * 9 + 20, k * 3, 9) * 0.6 + vnoise(angle * 23 + 5, k * 6, 10) * 0.4;
        const ring = ss(0.6, 0.94, k);
        const inner = 1 - ss(0.44, 0.7, k);
        let ir = iris.r * (0.55 + 0.6 * fib) * (1 - 0.94 * ring) * (1 + 0.3 * inner);
        let ig = iris.g * (0.55 + 0.6 * fib) * (1 - 0.94 * ring) * (1 + 0.26 * inner);
        let ib = iris.b * (0.55 + 0.6 * fib) * (1 - 0.94 * ring) * (1 + 0.14 * inner);
        const pup = 1 - ss(rPupil * 0.92, rPupil * 1.08, rad);
        ir = lerp(ir, 0.004, pup);
        ig = lerp(ig, 0.004, pup);
        ib = lerp(ib, 0.005, pup);
        const m = 1 - ss(0.97, 1.08, k);
        r = lerp(r, ir, m);
        g = lerp(g, ig, m);
        b = lerp(b, ib, m);
      }
      // lid shadow from above (+v is up on the eyeball)
      const shade = 1 - 0.62 * ss(-0.03, 0.2, v) * ss(0.02, 0.2, rad + 0.1);
      // a small painted catch-light, up and to one side of the pupil
      const cl = 0.85 * Math.exp(-((((u - rIris * 0.4) ** 2 + (v - rIris * 0.4) ** 2) / (rIris * 0.2) ** 2) ** 2));
      const o = (y * S + x) * 4;
      data[o] = enc(r * shade + cl * 0.9);
      data[o + 1] = enc(g * shade + cl * 0.9);
      data[o + 2] = enc(b * shade + cl * 0.9);
      data[o + 3] = 255;
    }
  t = finish(data, S, true, 'eye_albedo');
  t.wrapS = ClampToEdgeWrapping;
  eyeCache.set(id, t);
  if (eyeCache.size > 48) {
    const first = eyeCache.keys().next().value as string;
    eyeCache.get(first)?.dispose();
    eyeCache.delete(first);
  }
  return t;
}

/** A sculpted ear: helix rim, antihelix, concha bowl, tragus and lobe. */
export function drawEar(c: Ctx, sgn: number): void {
  const head = c.t.head;
  const P0 = c.rig.params;
  const U = c.d.hh / HH;
  const es = P0.earSize * U;
  const point = P0.earPoint;
  const hd = c.rigid('Head');
  // the ear grows out of the side of the head: its front edge is attached and
  // the rear edge stands off, so the frame follows the skull's own slope there
  const tEar = head.tOf(c.d.chinY + 0.432 * c.d.hh);
  const th = (deg: number) => (sgn > 0 ? deg : 180 - deg) * DEG;
  head.surf(tEar, th(-4), _p, _n);
  const O = _p.clone();
  head.surf(tEar, th(-22), _p, _n);
  const along = _p.clone().sub(O).setY(0).normalize();
  const outward = new Vector3(-along.z * sgn, 0, along.x * sgn);
  if (outward.x * sgn < 0) outward.negate();
  // the ear stands off the skull by about twenty degrees and leans back at the top
  const tiltA = 21 * DEG;
  const eBack = along.clone().multiplyScalar(Math.cos(tiltA)).addScaledVector(outward, Math.sin(tiltA)).add(new Vector3(0, 0.2, 0)).normalize();
  const eUp = new Vector3(0, 1, 0).addScaledVector(eBack, -eBack.y).normalize();
  const eOut = new Vector3().crossVectors(eUp, eBack).normalize();
  if (eOut.x * sgn < 0) eOut.negate();
  O.addScaledVector(eBack, 0.0125 * es).addScaledVector(eOut, 0.0012 * es);
  const nr = Math.max(8, Math.round(15 * c.detail));
  const nb = Math.max(4, Math.round(5 * c.detail));
  const rowsN = nr + nb + 1;
  const ni = Math.round(nr * 0.45);
  const colsN = Math.max(20, Math.round(34 * c.detail));
  const EP = new Float32Array(rowsN * colsN * 3);
  const EH = new Float32Array(rowsN * colsN * 3);
  const q = new Vector3();
  const bump = (x: number, w: number) => Math.exp(-(x * x) / (w * w));
  // the bowl of the ear sits forward of and a little below the middle of the outline
  const CA = -0.0015, CB = -0.002;
  for (let j = 0; j < colsN; j++) {
    const ph = (j / colsN) * TAU; // 0 = rear, 90° = top, 180° = front (attached), 270° = lobe
    const cs = Math.cos(ph), sn = Math.sin(ph);
    const deg = ph / DEG > 270 ? ph / DEG - 360 : ph / DEG; // -90 … 270
    // outline: a rounded oblong, widest behind and above the middle, with a smaller round lobe
    // (squarer below, so the lobe ends in a round, not a point)
    const sq = sn < 0 ? 0.55 : 0.85;
    const ce = Math.sign(cs) * Math.pow(Math.abs(cs), sq);
    const se = Math.sign(sn) * Math.pow(Math.abs(sn), sq);
    const a0 = (ce > 0 ? lerp(0.0118, 0.0192, ss(-0.85, 0.3, se)) : lerp(0.0078, 0.0105, ss(-0.9, 0.4, se))) * ce + 0.0028 + 0.002 * Math.max(0, se);
    const b0 = (se > 0 ? 0.031 : 0.0285) * se;
    // where things are round the ear
    const helix = ss(-75, -35, deg) * (1 - ss(150, 185, deg));
    const lobe = ss(-0.45, -0.8, sn);
    const attach = ss(135, 175, deg) * (1 - ss(215, 250, deg));
    const anti = ss(-70, -25, deg) * (1 - ss(95, 135, deg));
    const front = (v: number): number => {
      let h = 0.0012;
      // concha: the deep bowl
      h -= 0.0078 * (1 - ss(0.12, 0.5, v)) * (1 - 0.65 * lobe);
      // antihelix: the inner ridge, then the groove between it and the rim
      // (kept broad and low: fine relief turns into speckle under the ink lines)
      h += 0.0019 * bump(v - 0.56, 0.15) * anti;
      h -= 0.0009 * bump(v - 0.75, 0.08) * helix;
      // helix: the rolled rim, from above the ear canal round the top and down the back
      h += 0.0043 * helix * ss(0.77, 0.9, v) * (1 - 0.45 * ss(0.93, 1, v));
      // tragus: the flap in front of the canal
      h += 0.0036 * bump(v - 0.5, 0.22) * bump(deg - 187, 32);
      // the lobe is a plain soft pad
      h += 0.001 * lobe * Math.sin(Math.PI * v);
      // the front edge runs into the cheek
      return lerp(h, -0.0012, attach * ss(0.72, 1, v));
    };
    const hRim = front(1);
    // the edge of the bowl, drawn as its own darker patch: it keeps clear of the lobe and opens towards the cheek
    const vB = 0.5 + 0.08 * Math.max(0, sn) - 0.2 * Math.max(0, -sn) + 0.1 * Math.max(0, -cs);
    for (let i = 0; i < rowsN; i++) {
      const frontFace = i <= nr;
      // v: 0 at the bowl, 1 at the rim, then back to 0 behind
      const v = frontFace ? (i <= ni ? (i / ni) * vB : vB + ((i - ni) / (nr - ni)) * (1 - vB)) : 1 - (i - nr - 1) / (nb - 1);
      // the back: the thickness of the rim, then in towards the skull
      const h = frontFace ? front(v) : lerp(-0.0105, hRim - 0.0044 * (1 - 0.4 * attach), Math.pow(v, 3));
      let a = CA + (a0 - CA) * v;
      let b = CB + (b0 - CB) * v;
      if (point > 0 && b > 0) {
        const k = (b / 0.031) * (b / 0.031) * point;
        b += k * 0.03;
        a = a * (1 - 0.45 * k) + k * 0.012;
      }
      q.copy(O).addScaledVector(eBack, a * es).addScaledVector(eUp, b * es).addScaledVector(eOut, h * es);
      const o = (i * colsN + j) * 3;
      EP[o] = q.x; EP[o + 1] = q.y; EP[o + 2] = q.z;
      const s2 = frontFace ? 1 : -1;
      EH[o] = eOut.x * s2; EH[o + 1] = eOut.y * s2; EH[o + 2] = eOut.z * s2;
    }
  }
  // the bowl and the rest are separate surfaces, so the ink draws the line between them
  const cut = (ni + 1) * colsN * 3;
  addGrid(c.m('earIn'), ni + 1, colsN, EP.subarray(0, cut), () => hd, { closed: true, hint: EH.subarray(0, cut) });
  const o0 = ni * colsN * 3;
  addGrid(c.m('ear'), rowsN - ni, colsN, EP.subarray(o0), () => hd, { closed: true, hint: EH.subarray(o0) });
}
