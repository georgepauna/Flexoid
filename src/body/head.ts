import { Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RGBAFormat, SRGBColorSpace, UnsignedByteType, ClampToEdgeWrapping, RepeatWrapping, Vector3 } from 'three';
import { addGrid, type MeshBuilder } from '../core/builder';
import { EarFrame, earOn, HH, LOBE } from '../core/ear';
import { DEG, TAU, clamp, lerp, smoothstep as ss, hyp } from '../core/math';
import { normalsFromHeight, toSRGB as enc } from '../textures';
import type { BodyParams } from '../core/params';
import type { Rig } from '../core/rig';
import type { Ctx } from '../parts/types';
import type { FaceOptions } from './body';
import { flesh, Marks } from './person';

/**
 * The sculpted head. The head tube gives the skull; this module lays a grid
 * over it whose rows follow the eyelids and the lips exactly, pushes the
 * features in and out, and paints a face texture in the same grid space, so
 * geometry and paint always line up, whatever the proportions.
 *
 * Feature sizes below are metres on a life-size head (U = 1).
 */
export { HH };
// Stylised, not measured: the eyes sit a little below the middle of the head and the
// lower face is short, which leaves a big cranium and makes room for big eyes.
export const FE = 0.461; // eye line, as a fraction of the head height
export const FM = 0.184; // mouth line
export const FN = 0.269; // base of the nose
/** The eyeball is drawn as a piece of a ball this many times as wide as half the eye: a big, flattish one, so that the lids lie on it from corner to corner. */
const EYE_BALL = 1.6;
/** The eyelids lie this far off the eyeball. */
export const LID_GAP = 0.0015;
/** How far along the line of the mouth, from its middle to a corner, the lips themselves reach. */
const LIP_REACH = 0.92;
/** The iris, against half the width of the eye; and how far out it lies in the eye's texture, as a share of the angle the texture spans. */
const IRIS = 0.55, IRIS_AT = 0.247;
/**
 * The iris is a disc of its own that lies on the white, so that it can go where the eye looks and the white, with the
 * shade the lids leave on it, stays where it is. The disc is on the ball; the white lies under it: by `WHITE_UNDER` at
 * the corners of the eye (enough for a depth buffer to tell the two apart from across a room) and by `WHITE_DEEP`, a
 * share of the ball's radius, where the iris goes about, since a shape moves in a straight line and half-way round an
 * arc that is the chord: the disc of an eye half turned both sideways and down is a fortieth of the radius inside the
 * ball. The disc ends so far out, as a share of the iris: in the dark of its rim.
 */
export const WHITE_UNDER = 0.0003, WHITE_DEEP = 0.042, IRIS_EDGE = 1.03;
/** The iris in the eye's texture, as a radius (the texture's own is 0.5), for an iris so much bigger than usual. */
export const irisRho = (size: number) => Math.pow(IRIS_AT * (1 + Math.round(clamp(size - 1, 0, 0.3) * 10) / 10), 0.6) * 0.5;
/** How far under the ball the white lies, `al` off the eye's line of sight: deep as far as an iris with its rim `rim` off that line gets when the eye turns, shallow past that. */
const whiteUnder = (al: number, R: number, rim: number, U: number) => lerp(WHITE_DEEP * R, WHITE_UNDER * U, ss(rim + 20 * DEG, rim + 30 * DEG, al));
/** How far the tip of a nose of the usual size stands out of the face, and the foot of a nose on the lip, as a height over the chin. */
const NOSE = 0.0198, NOSE_FOOT = FN * HH - 0.0025;
/** The height of a nose's tip over the chin: turned up, or hooked and hanging. */
const noseTipY = (bridge: number) => (FN + 0.037 + 0.012 * Math.max(0, -bridge) - 0.018 * Math.max(0, bridge)) * HH;
/** The arch the teeth stand in, which the lips lie on: how far it carries the face out along the skull's normal. */
const teeth = (x: number, y: number) => 0.0034 * Math.exp(-(x * x) / (0.034 * 0.034) - Math.pow((y - (FM * HH + 0.003)) / 0.022, 2));

/** Row anchors: fractions of the head height where feature rows nominally sit. */
// (between the edges of the two lips, `lineL` and `lineU`, the rows are the inside of the mouth: down behind the lower lip
// to the gum, up its teeth to where they bite, back over the tongue into the dark (`lineM`), and the same way out above)
const ANCHORS = ['pole0', 'chin', 'lipB', 'lineL', 'gumL', 'bitL', 'lineM', 'bitU', 'gumU', 'lineU', 'lipT', 'base', 'tip', 'eyeLo', 'lidL', 'lidU', 'crease', 'eyeHi', 'brow', 'top', 'pole1'] as const;
type Anchor = (typeof ANCHORS)[number];
// (away from an eye its two lids lie close together: rows that part at once beside the corner cross the side of the nose askew)
const NOM: number[] = [0, 0.071, FM - 0.038, FM - 0.004, FM - 0.0027, FM - 0.0013, FM, FM + 0.0013, FM + 0.0027, FM + 0.004, FM + 0.034, FN, FN + 0.057, FE - 0.068, FE - 0.012, FE + 0.012, FE + 0.036, FE + 0.076, FE + 0.116, 0.733, 1];
const COUNTS = [7, 5, 6, 1, 1, 2, 1, 1, 1, 6, 7, 24, 9, 5, 4, 3, 3, 3, 6, 8];
const A = Object.fromEntries(ANCHORS.map((n, i) => [n, i])) as Record<Anchor, number>;
// how much of the paint each stretch of the mouth's inside gets, beside the head's height as 1: the teeth are seen, the rest is dark
const INSIDE: Record<number, number> = { [A.lineL]: 0.005, [A.gumL]: 0.02, [A.bitL]: 0.018, [A.lineM]: 0.006, [A.bitU]: 0.032, [A.gumU]: 0.005 };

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
  /** The skull's own normal under each vertex, rows × cols × 3: what skin slides along when a face moves. */
  N: Float32Array;
  /** Under the nose: how far a place faces down, and so lies in the nose's own shadow, and how far inside a nostril's outline it is (they are painted); both 0..1. */
  under: Float32Array;
  hole: Float32Array;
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
  /**
   * The eyes. `centreL`, `centreR`, `radius`: the ball each is a piece of. `turn`: how far each looks outward of straight
   * ahead, radians (the ball's middle lies nearer the nose than the eye's). `cap`: the angle from the gaze that the eye's
   * texture spans.
   */
  eye: {
    xc: number; ye: number; w: number; hu: number; hl: number; /** How far the brow has gone up to make room for the eye. */ browUp: number; lids: (s: number) => [number, number]; centreL: Vector3; centreR: Vector3; radius: number; turn: number; cap: number; iris: number; /** An iris is so much higher than it is wide: a cartoon's is an egg. */ tallIris: number;
    /** The irises, once drawn: the first vertex of each one's grid in the eye mesh (left, right), its rings and its columns (each ring holds one more: the seam comes twice). */
    discs: { at: number; rows: number; cols: number }[];
  };
  mouth: { w: number; open: boolean };
  /** How soft the face is, 0..1, from the jaw and the cheeks: fuller cheeks and lips, a rounder chin, and a lighter hand with the pen. */
  soft: number;
  /** What the paint has to follow of the face's own shape: the width of the head and of the nose, how much nose, cheek, chin and lip there is. */
  look: { wide: number; noseW: number; nose: number; cheeks: number; chin: number; lips: number };
  /** Brows and lashes that are hairs (`faceHairs`): for every vertex of theirs, the point of the grid it grows from. */
  hairs?: { brow: number[]; lash: number[] };
  /** Stable description of everything the paint depends on. */
  key: string;
}

const _p = new Vector3();
const _n = new Vector3();

const EYE_SHAPE: Record<FaceOptions['eyes'], [number, number, number]> = {
  // drawn a size up from life: big, readable eyes carry a comic face
  round: [0.0148, 0.0084, 0.006],
  tall: [0.0146, 0.0102, 0.0066],
  sleepy: [0.0148, 0.0062, 0.0054],
  narrow: [0.0146, 0.0066, 0.0047],
};
/** An eye is this much bigger than its shape says, at a slider of 1. */
const EYE_SCALE = 1.17;

/**
 * Where an eye lies on a face 0.235 m high: its middle from the middle of the face, half its width (`w0`: the half
 * width of its shape) and its size against that shape. The sliders say how big the eyes are and how far apart, and a
 * broad face has them further apart; but their inner corners are never in the nose, nor their outer ones round the
 * side of the head: on a narrow face the biggest eyes are as big as there is room for. A caricature's (over 1.3) take
 * some more room either way, and grow taller where they can grow no wider (`tall`: their height against that shape).
 */
export function eyePlace(P: BodyParams, w0 = EYE_SHAPE.round[0]): { xc: number; w: number; es: number; tall: number } {
  const more = clamp((P.eyeSize - 1.3) / 0.5, 0, 1);
  const IN = 0.0115 - 0.002 * more, out = (0.055 + 0.0065 * more) * lerp(1, P.faceWidth, 0.8), k = w0 * (1 - 0.1 * ss(1.12, 1.4, P.cheeks));
  const es = Math.min(EYE_SCALE * P.eyeSize, (out - IN) / (2 * k)), w = k * es;
  return { xc: Math.max(Math.min(0.0326 * P.eyeSpacing * lerp(1, P.faceWidth, 0.6), out - w), w + IN), w, es, tall: lerp(es, EYE_SCALE * P.eyeSize, 0.7 * more) };
}

/**
 * The left eye of a body as it stands in the bind pose, in the rig's own lengths (the right one is its mirror): the
 * middle of its opening, on the front of the ball. What is held up to an eye is brought here (a reach from 'eye', a
 * grip aimed at 'eye'). From the rig alone, so a head that was never drawn has it; within 5 mm of the drawn eye.
 */
export function eyeOf(rig: Rig): Vector3 {
  const U = rig.dims.hh / HH;
  return new Vector3(eyePlace(rig.params).xc * U, rig.dims.chinY + FE * rig.dims.hh, rig.dims.headZ + 0.0855 * U);
}

/** Across the line of sight, how far from it the rim of an eyepiece meets what is worn before an eye (metres, whatever the body's size). */
export const EYEPIECE = 0.0175;
/**
 * How far what is drawn in `b` stands before each eye of a body in the bind pose: [left, right], in the rig's own
 * lengths from `eyeOf`, 0 where nothing does. It is the furthest surface an eyepiece would meet straight ahead of the
 * eye: anything close to the face that its rim comes down on (the frame of a pair of spectacles, the cup of a goggle),
 * and further off, to a hand's breadth, only what lies right across it (a visor; not the brim of a hat that comes down
 * to the height of the eye well ahead of it). What is brought to an eye stops there (`Pose.beforeEye`).
 */
export function beforeEyes(b: MeshBuilder, rig: Rig): [number, number] {
  const E = eyeOf(rig), r = EYEPIECE / rig.K, far = 0.12, near = 0.05;
  // the line of sight, a ring halfway out and the rim: how far out each of them meets something
  const ring = [[0, 0], ...[0.5, 1].flatMap((k, n) => Array.from({ length: 8 }, (_, i) => [k * r * Math.cos((i + n / 2) * TAU / 8), k * r * Math.sin((i + n / 2) * TAU / 8)]))];
  const met = [ring.map(() => 0), ring.map(() => 0)];
  for (const s of b.sinks.values()) {
    const p = s.pos, ix = s.idx;
    for (let t = 0; t < ix.length; t += 3) {
      const i = ix[t] * 3, j = ix[t + 1] * 3, k = ix[t + 2] * 3;
      if (Math.max(p[i + 2], p[j + 2], p[k + 2]) <= E.z || Math.min(p[i + 2], p[j + 2], p[k + 2]) - E.z > far || Math.max(p[i + 1], p[j + 1], p[k + 1]) < E.y - r || Math.min(p[i + 1], p[j + 1], p[k + 1]) > E.y + r) continue;
      for (const side of [0, 1]) {
        const ex = side ? -E.x : E.x;
        if (Math.max(p[i], p[j], p[k]) < ex - r || Math.min(p[i], p[j], p[k]) > ex + r) continue;
        const ux = p[j] - p[i], uy = p[j + 1] - p[i + 1], vx = p[k] - p[i], vy = p[k + 1] - p[i + 1], d = ux * vy - uy * vx;
        if (Math.abs(d) < 1e-12) continue;
        for (let n = 0; n < ring.length; n++) {
          const qx = ex + ring[n][0] - p[i], qy = E.y + ring[n][1] - p[i + 1], u = (qx * vy - qy * vx) / d, v = (ux * qy - uy * qx) / d;
          if (u < 0 || v < 0 || u + v > 1) continue;
          const at = p[i + 2] + u * (p[j + 2] - p[i + 2]) + v * (p[k + 2] - p[i + 2]) - E.z;
          if (at > met[side][n] && at <= far) met[side][n] = at;
        }
      }
    }
  }
  return met.map((m) => Math.max(0, ...(m.every((z) => z > 0) ? m : m.filter((z) => z <= near)))) as [number, number];
}

/**
 * The mouth of a body as it stands in the bind pose, in the rig's own lengths: the middle of the line where the lips
 * meet, on their front. What is drunk from is brought here (a reach from 'mouth', a grip aimed at 'mouth'). From the
 * rig alone, as `eyeOf`; within a millimetre of the drawn lips, whose upper one stands 2 mm further out above it.
 */
export function mouthOf(rig: Rig): Vector3 {
  return new Vector3(0, rig.dims.chinY + FM * rig.dims.hh, rig.dims.headZ + 0.0957 * (rig.dims.hh / HH));
}

/**
 * The tip of the nose in reference space, for what is worn over a nose and is made before the face is. (Of the broad
 * forms of a face only the arch of the teeth reaches the foot of the nose, which the tip is measured from; and the
 * forms of the nose run into each other softly at the tip, which stands a millimetre further out for it.)
 */
export function noseTip(c: Ctx, out = new Vector3()): Vector3 {
  const head = c.t.head, d = c.d, U = d.hh / HH, P0 = c.rig.params;
  head.surf(head.tOf(d.chinY + (NOSE_FOOT / HH) * d.hh), Math.PI / 2, _p, _n);
  return out.set(0, d.chinY + (noseTipY(P0.noseBridge) / HH) * d.hh, _p.z + (teeth(0, NOSE_FOOT) * _n.z + NOSE * (0.35 + 0.65 * P0.noseSize) + 0.0012) * U);
}

export function buildHeadGrid(c: Ctx, face: FaceOptions): HeadGrid {
  const head = c.t.head;
  const P0 = c.rig.params;
  const d = c.d;
  const U = d.hh / HH;
  const chinY = d.chinY;
  const D = clamp(c.headDetail ?? c.detail, 0.5, 2);
  const ns = 0.35 + 0.65 * P0.noseSize;

  // ---- columns: dense across the face, sparse round the back ---------------------
  const half = Math.max(16, Math.round(66 * D));
  const cols = half * 2;
  const dens = (a: number) => 1 + 5 * Math.exp(-((a / 48) * (a / 48))) + 3.5 * Math.exp(-((a / 10) * (a / 10))) + 6 * Math.exp(-((a / 7) * (a / 7)));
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
  // (a real head is seen against the light: more rows over the crown)
  const counts = COUNTS.map((n, k) => (n === 1 ? 1 : Math.max(2, Math.round((c.combed && k >= COUNTS.length - 2 ? 1.9 * n : n) * D))));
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
    // (and twice that for the rows that go in under the nose: they are a longer way than their height on the face)
    if (INSIDE[rowSeg[i]]) vr[i] = vr[i - 1] + INSIDE[rowSeg[i]] / counts[rowSeg[i]];
    else vr[i] = vr[i - 1] + (f1 - f0) * (1 + 0.5 * ss(0.03, 0.1, mid) * (1 - ss(0.62, 0.72, mid))) * (rowSeg[i] === A.base ? 2 : 1);
  }
  for (let i = 1; i < rows; i++) vr[i] /= vr[rows - 1];

  // ---- feature layout ---------------------------------------------------------------
  const [w0, hu0, hl0] = EYE_SHAPE[face.eyes];
  // a round, young face has round eyes: less wide, more open, and more iris than white
  const round = ss(1.12, 1.4, P0.cheeks);
  // how deep the eyes are set: deeper on a hard face, hardly at all on a round one
  const set = (1 - 0.5 * round) * lerp(0.6, 1.6, ss(0.85, 1.15, P0.jaw));
  // (`toon`: a storybook's eye is rounder, a cartoon's an egg on its end, open all round the iris)
  const toon = c.toon, flat = ss(0.5, 1, toon), tale = Math.min(1, 2 * toon);
  const { xc, w, es, tall } = eyePlace(P0, w0), // (a drawn eye is wide open; a person's lid lies over the top of the iris)
    hu = lerp(hu0 * tall * (1 + 0.2 * round) * (1 - 0.27 * c.natural) * (1 + 0.24 * tale), 1.12 * w * (hu0 / 0.0084) ** 0.5, flat),
    hl = lerp(hl0 * tall * (1 + 0.1 * round) * (1 - 0.1 * c.natural) * (1 + 0.24 * tale), 1.04 * w * (hl0 / 0.006) ** 0.5, flat);
  // (and so has any wide-open eye, or it is all white and stares)
  const iris = lerp(1 + Math.min(0.3, 0.25 * Math.max(0, es - 1) + 0.1 * round), 1, flat);
  // (a broad face has its eyes and cheekbones further apart)
  const wide = lerp(1, P0.faceWidth, 0.8);
  const ye = FE * HH;
  const ym = FM * HH;
  // a narrow jaw carries a smaller mouth
  const wm = 0.0272 * lerp(1, P0.jaw, 0.7) * P0.mouthWidth;
  const noseW = lerp(1, P0.noseWidth, 0.9);
  // the nose in profile: scooped and turned up, or high and hooked
  const snub = Math.max(0, -P0.noseBridge), hook = Math.max(0, P0.noseBridge);
  // (a mouth drawn full is a duck's on a person)
  const lips = lerp(lerp(P0.lips, 0.62 + 0.3 * P0.lips, c.natural), 0.3 * P0.lips, Math.max(flat, 0.45 * tale));
  const cheeks = P0.cheeks;
  // hollow cheeks sink further in, full ones not at all
  const hollow = clamp(1 - 1.6 * (cheeks - 1), 0, 1.7);
  const chin = lerp(0.72, 1.36, (P0.chin - 0.6) / 0.8);
  const open = face.mouth === 'open';
  // (at rest the line rises a little to the corners, as a pleasant face's does)
  const cv = face.mouth === 'smile' ? 0.0068 : face.mouth === 'frown' ? -0.0036 : 0.0013 * (1 - 0.85 * c.natural) + 0.0035 * toon;
  const tOf = (f: number) => head.tOf(chinY + f * d.hh);
  const baseX = (f: number, theta: number) => {
    head.surf(tOf(f), theta, _p, _n);
    return _p.x / U;
  };
  // the skull's own surface at a height, so far from the middle
  const skullZ = (f: number, at: number) => {
    let prevX = 0, prevZ = 0;
    for (let a = 0; a <= 84; a += 2) {
      head.surf(tOf(f), (90 - a) * DEG, _p, _n);
      const x = _p.x / U;
      if (x >= at) return lerp(prevZ, _p.z, a === 0 ? 0 : (at - prevX) / Math.max(1e-6, x - prevX));
      prevX = x;
      prevZ = _p.z;
    }
    return prevZ;
  };
  // The lids are a piece of a sphere a lid's thickness over the ball, and the sphere is hung by the corners of the eye:
  // the inner one sits deep beside the root of the nose, the outer one only a little behind the bone that turns to the
  // temple there (both further on a hard face), so an eye faces nearly forward under its brow. So the ball's middle is nearer the nose than the
  // eye's, and the eye looks out of the face a little to its side, as eyes do.
  // (a person's iris is a third smaller against the eye than the comic's, and the ball rounder)
  const eyeBall = lerp(EYE_BALL, 1.28, c.natural), irisK = lerp(lerp(IRIS, 0.375, c.natural), 0.56, flat);
  const ball = eyeBall * w;
  const R = ball * U;
  const RL = (ball + LID_GAP) * U;
  const cy = chinY + FE * d.hh;
  const zIn = skullZ(FE, xc - w) - (0.0042 + 0.0024 * set) * U, zOut = skullZ(FE, xc + w) - (0.0002 + 0.001 * set) * U;
  const chord = hyp(w * U, (zOut - zIn) / 2), behind = Math.sqrt(RL * RL - chord * chord);
  const turnX = (-((zOut - zIn) / 2) / chord) * behind;
  const cz = (zIn + zOut) / 2 - ((w * U) / chord) * behind;
  const centreL = new Vector3(xc * U - turnX, cy, cz);
  const eyeCap = Math.asin(irisK / eyeBall) / IRIS_AT, irisRim = eyeCap * Math.pow(2 * irisRho(iris) * IRIS_EDGE, 1 / 0.6);
  const centreR = new Vector3(-(xc * U - turnX), cy, cz);
  // how steeply the skull itself goes back past the outer corner
  const slopeOut = (skullZ(FE, xc + w) - skullZ(FE, xc + w + 0.012)) / (0.012 * U);
  // (the lower lid is thin and lies close on the ball; the upper one is thicker, and its edge shades the eye. Towards
  // the outer corner the ball turns away under the lids faster than the side of the head does: there they leave it
  // and run straight, a little steeper than the bone they come to, or the corner is a pit with a ridge behind it.)
  const lidZ = (C: Vector3, px: number, py: number, gap: number) => {
    const r = R + gap * U, side = Math.sign(C.x), dx = side * (px - C.x), dy = py - C.y;
    const x0 = Math.sqrt(Math.max(0, r * r - dy * dy)) * Math.sin(Math.atan(slopeOut) + 0.1);
    if (dx <= x0) return C.z + Math.sqrt(Math.max(0, r * r - dx * dx - dy * dy));
    return C.z + Math.sqrt(Math.max(0, r * r - x0 * x0 - dy * dy)) - Math.tan(Math.atan(slopeOut) + 0.1) * (dx - x0);
  };

  const P = new Float32Array(rows * cols * 3);
  const X = new Float32Array(rows * cols);
  const Y = new Float32Array(rows * cols);
  const F = new Float32Array(rows * cols);
  const under = new Float32Array(rows * cols), hole = new Float32Array(rows * cols);
  // (how much a place is an eye's: all of it between the lids and on them, none a little way off)
  const inEye = new Float32Array(rows * cols);
  const N = new Float32Array(rows * cols * 3);
  const act = new Float64Array(NOM.length);
  // The lids across an eye, from -1 at the inner corner to 1 at the outer one, as heights over the eye line. The
  // corners lie on a slant, the inner one low, and the opening is a leaf between them: the upper lid climbs quickly out
  // of the inner corner, is highest a third of the way across and comes down long to a point at the outer one; the
  // lower one hangs between the two in a shallower belly, deepest a little to the outside.
  const yt = w * lerp(0.15 + 0.32 * P0.eyeTilt, 0.12 * P0.eyeTilt, flat);
  const arch = (s: number) => lerp((Math.pow(1 - s, 1.1) * Math.sqrt(1 + s)) / 1.1222, Math.sqrt(1 - s * s), Math.max(flat, 0.35 * tale));
  // (`over`: the edge of the upper lid; the fold over the lid keeps to it)
  const over = (s: number) => yt * clamp(s, -1, 1) + hu * arch(clamp(s, -1, 1));
  const lids = (s: number): [number, number] => {
    const sc = clamp(s, -1, 1), yc = yt * sc;
    return [yc - hl * Math.pow(1 - sc * sc, lerp(0.8, 0.5, flat)) * (1 + 0.12 * sc * (1 - flat)), yc + hu * arch(sc)];
  };
  const eyeS = new Float32Array(cols).fill(9);
  const g2 = (x: number, sx: number, y: number, sy: number) => Math.exp(-(x * x) / (sx * sx) - (y * y) / (sy * sy));
  // a heavy jaw comes with a heavy brow; a slight one with a smooth forehead, full cheeks and lips and a round chin
  // (and so does a face with full cheeks, whatever its jaw: a child's)
  const browK = clamp(0.2 + 3.2 * (P0.jaw - 0.82), 0.2, 1.15) * (1 - 0.8 * round);
  const soft = Math.max(1 - ss(0.86, 1, P0.jaw), round);
  // how far over its edge the upper lid folds (a sleepy eye is hooded)
  const fold = (face.eyes === 'sleepy' ? 0.0017 : 0.0026) * es;
  // (nearer to the edge at the corners)
  const foldAt = (s: number) => fold * (0.45 + 0.55 * (1 - clamp(s, -1, 1) ** 2));
  // a big eye wants room: the brow and the skin under it ride up over one that would not fit under them
  const browUp = Math.max(0, hu + fold - 0.0132);

  // The broad forms of a face (brow, sockets, cheeks, the arch of the teeth, the chin), at a place on the head and so far
  // round it: out along the skull's normal (returned) and straight forward (left in `bz`).
  const nat = c.natural, marks: Marks = { xc, ye, w, hl, ym, wm, yN: FN * HH, noseW, hard: ss(0.88, 1.05, P0.jaw) * (1 - round), aged: face.lines === 'aged' ? 1 : face.lines === 'heavy' ? 0.4 : 0, round, cheeks };
  let bz = 0;
  const yN0 = FN * HH + 0.0063, aged = face.lines === 'aged' ? 1 : face.lines === 'heavy' ? 0.5 : 0;
  const broad = (x: number, y: number, a: number): number => {
    const ax = Math.abs(x), ex = ax - xc, ey = y - ye;
    let dn = 0, dz = 0;
    // the brow: a soft ridge that arches over each eye and falls away to the temple
    const tb = clamp((ax - 0.006) / 0.052, 0, 1);
    const yb = ye + 0.0252 + browUp + 0.003 * Math.sin(Math.PI * Math.pow(tb, 0.8)) - 0.0035 * tb * tb;
    dn += 0.002 * browK * Math.exp(-((y - yb) * (y - yb)) / (0.0125 * 0.0125)) * ss(0.002, 0.02, ax) * (1 - ss(0.04, 0.068, ax));
    dn += 0.0019 * browK * g2(x, 0.013, y - (ye + 0.027), 0.0095);
    // (the smoothest forehead still turns at the brow: a line of bone over the eye, and the lid lies back under it)
    dn += 0.0011 * Math.exp(-((y - yb + 0.002) * (y - yb + 0.002)) / (0.0065 * 0.0065)) * ss(0.004, 0.02, ax) * (1 - ss(0.042, 0.066, ax));
    // (its outer end, where the forehead turns to the temple: the widest a face is seen from the front quarter)
    dn += 0.0034 * Math.exp(-Math.pow((Math.abs(a) - 48) / 13, 2) - Math.pow((y - (ye + 0.017)) / 0.019, 2));
    // under it the socket, hollow over the inner half of the eye on a hard face
    dz -= (0.0016 + 0.0016 * set) * (1 - round) * g2(ex + 0.2 * w, 0.018, ey - hu - fold - 0.0045, 0.0055);
    // the root of the nose sits back between the eyes
    dz -= 0.0028 * (1 - 0.8 * hook) * (1 - Math.min(1, 2 * snub)) * (1 - 0.5 * round) * g2(x, 0.014, y - (ye + 0.004), 0.011);
    // The face is not the front of an egg. Either side of the nose it lies well back at the height of the eyes: they
    // are in that plane, the nose stands out of it, and the brow and the cheeks are what is left standing round it.
    // (deepest at the eyes themselves: under an eye the cheek comes forward as it goes down, and takes the light)
    dz -= 0.0065 * g2(ax - 0.03, 0.019, y - (ye - 0.004), y > ye - 0.004 ? 0.027 : 0.021);
    // (and behind the outer corner of the eye the side of the head falls in, between the end of the brow and the
    // cheekbone: measured round the head, or it is a groove all the way to the ear)
    dn -= 0.0012 * Math.exp(-Math.pow((Math.abs(a) - 62) / 13, 2) - Math.pow((ey + 0.008) / 0.017, 2));
    // the cheekbone, below the outer corner of the eye, and the cheek falling in under it
    dn += 0.0027 * (1 - 0.6 * round) * g2(ax - 0.049 * wide, 0.018, y - 0.0835, 0.0135);
    dn -= 0.0024 * (1 - 0.5 * soft) * hollow * g2(ax - 0.047 * wide, 0.016, y - 0.052, 0.02);
    // (the cheek ends in a fold that runs from the wing of the nose out past the corner of the mouth: hardly there on the young)
    const fx = ax - 0.0165 * noseW - (yN0 - y) * 0.5;
    dn -= (0.0005 + 0.0011 * aged) * (1 - 0.7 * round) * Math.exp(-Math.pow(fx / (fx > 0 ? 0.0035 : 0.007), 2)) * ss(ym - 0.012, ym + 0.006, y) * (1 - ss(yN0, yN0 + 0.007, y));
    // full cheeks: an apple under each eye
    if (cheeks > 1) dn += 0.007 * (cheeks - 1) * g2(ax - 0.039 * wide, 0.021, y - 0.068, 0.024);
    // the teeth stand in an arch, and the lips lie on it
    dn += teeth(x, y);
    // the groove under the lower lip, then the chin: a small ball
    dn -= 0.0026 * lerp(0.55, 1, Math.min(1.4, chin)) * g2(x, 0.017, y - (ym - 0.0165), 0.0065);
    dn += 0.0058 * chin * (1 - 0.3 * soft) * g2(x, 0.0155, y - 0.0135, 0.0125);
    if (nat) dn += nat * (0.0018 * g2(x, 0.014, y - 0.016, 0.009) - 0.0022 * g2(x, 0.021, y - (ym - 0.0175), 0.0055));
    if (nat) dn += nat * flesh(ax, y, Math.abs(a), marks);
    // (a cartoon's face is a ball with a nose on it)
    bz = dz * (1 - 0.75 * flat);
    return dn * (1 - 0.7 * flat);
  };
  // the middle line of the face at a height, in the head's own depth
  const midZ = (y: number) => {
    head.surf(tOf(y / HH), Math.PI / 2, _p, _n);
    return _p.z + (broad(0, y, 0) * _n.z + bz) * U;
  };

  // The nose is a solid in the head's own space, and the grid of the face is drawn over it. Its upper part stands
  // straight out of the face: a ridge from the root between the eyes down to the tip, and the tip, the end of an egg.
  // Its lower part is a body, widest at the wings, cut off underneath by the surface one sees in under a nose. The
  // forms run into each other and into the face softly. Under the tip the rows of the grid turn in and run back along
  // the underside to the lip: it is a surface of its own, which a height over the face cannot be, and the nostrils are
  // places on it.
  // (heights over the chin and widths at U = 1; depths from the face's middle line at the foot of the nose and at its root)
  // a big nose is longer more than it is wider (a caricature's is thick as well, or it is a thorn)
  const nk = 0.75 + 0.25 * ns + 0.3 * Math.max(0, ns - 1.49);
  const yS = NOSE_FOOT, yT = noseTipY(P0.noseBridge), yNas = (FE + 0.03) * HH;
  const zS = midZ(yS), zNas = midZ(yNas) + 0.0006 * (1 - snub) * U, zT = zS + NOSE * ns * U;
  const smax = (p: number, q: number, k: number) => {
    const h = Math.max(0, k - Math.abs(p - q)) / k;
    return Math.max(p, q) + 0.25 * h * h * k;
  };
  // (the tip: the end of an egg, so wide, so high and so deep)
  const tX = lerp(0.0068, 0.0084, nat) * noseW * nk, tY = lerp(0.0076, 0.0082, nat) * nk, tZ = 0.0092 * nk;
  // (the ridge: from the top of the tip to the root)
  // (it ends in a round over the tip, of radius rD; yD is where that round begins)
  const hump = (0.0004 * (1 - snub) + 0.0046 * hook) * ns, sag = (0.0009 + 0.0016 * soft + 0.005 * snub) * (1 - hook) * Math.min(ns, 1.5), rD = 0.0045 * nk;
  let slopeD = 1.3, yD = yT, zD = zT;
  for (let n = 0; n < 3; n++) {
    yD = yT + slopeD * rD;
    zD = zT - (0.0003 + 0.5 * slopeD * slopeD * rD) * U;
    // (a caricature's no steeper than so: the round would begin over the root)
    slopeD = Math.min(lerp(6, 2.4, ss(1.49, 1.65, ns)), ((zD - zNas) / U + 6.75 * sag) / (yNas - yD));
  }
  const upper = (x: number, y: number): number => {
    // the ridge: straight, sagging (a snub nose) or over a hump (a hooked one); round on top, and its sides slopes that
    // are steeper toward the tip
    const t = (y - yD) / (yNas - yD), tc = clamp(t, 0, 1);
    // (the sag is deepest a third of the way up from the tip)
    let ridge = t < 0 ? zD + (slopeD * (yD - y) - ((yD - y) * (yD - y)) / (2 * rD)) * U : lerp(zD, zNas, t) + (hump * Math.exp(-Math.pow((t - 0.45) / 0.27, 2)) - sag * 6.75 * tc * (1 - tc) * (1 - tc)) * U - 0.5 * Math.max(0, y - yNas) * U;
    // (between the eyes it is broad and nearly flat on top: a saddle the brow comes down into, not a ridge-pole)
    const ra = lerp(0.0048, 0.006, Math.pow(tc, 2)) * noseW;
    // (a big nose stands higher, not as much wider: its sides are steeper)
    ridge -= lerp(1.6, 0.6, tc) * Math.max(1, Math.pow(ns, 0.8)) * (hyp(x, ra) - ra) * U;
    // the tip
    const r2 = Math.pow(x / tX, 2) + Math.pow((y - yT + 0.0003) / tY, 2);
    const ball = zT + tZ * U * ((r2 < 1 ? Math.sqrt(1 - r2) : -2 * (Math.sqrt(r2) - 1)) - 1);
    return smax(ridge, ball, 0.003 * U);
  };
  // The lower nose in its own measure: v up from its foot, w out of the face there.
  // (a nostril: a place on the underside between the middle and a wing, its front end nearer the middle. It is
  // painted there, dark, and not dug: seen from in front the far wall of any pit under a nose faces the light, and the
  // pit is a lump.)
  const hX = lerp(0.0062, 0.0073, nat) * noseW * nk, hW = lerp(0.0066, 0.006, nat) * ns, hA = lerp(0.0026, 0.0028, nat) * noseW * nk, hB = lerp(0.0047, 0.0052, nat) * ns, toeC = Math.cos(22 * DEG), toeS = Math.sin(22 * DEG);
  // (underneath it rises to the tip: a nose turned up shows more of that, a hooked one none. Across, it is a keel:
  // lowest along the middle, where the tip stands on the lip, and rising either way to the rim of a wing. One plain
  // surface that faces down all over, for the same reason.)
  const tanB = lerp(0.4, 0.27, nat) + 0.12 * snub - 0.34 * hook, cosB = 1 / hyp(1, tanB);
  const floor = (ax: number, w: number) => tanB * w * (1 - 0.2 * ss(0.004 * noseW, 0.011 * noseW, ax)) + 0.0028 * nk * ss(0.002 * noseW, 0.0105 * noseW * nk, ax);
  // (the tip again, as what it is underneath: the egg's end stood on the underside, round where it turns in to it. As
  // wide all the way down: narrower under the tip it overhangs, and the columns of the grid cannot follow a wall that
  // leans over beside them.)
  const tW = (zT - zS) / U - tZ, vT = yT - 0.0003 - yS;
  // (the body: a wedge lying on the underside, broad across the foot and narrowing forward into the tip; and on either
  // end of it a wing, a lobe of its own with a groove over it)
  const bX = 0.0108 * noseW * nk, bY = 0.0065 * nk, bZ = 0.0205 * Math.max(ns, 0.05), bV = 0.0035 * nk, bW = -0.003;
  // (a small nose has small wings, or it is three buttons in a row)
  const na = Math.min(1, Math.pow(Math.max(ns, 0.05), 0.8)) * nk;
  const aX = (0.0058 * nk + lerp(0.0044, 0.0058, nat) * na * (1 - 0.35 * Math.max(0, noseW - 1))) * noseW, aV = 0.0052 * na, aW = 0.0022 * ns, broadK = Math.max(1, noseW), aRx = lerp(0.0041, 0.0045, nat) * noseW * Math.sqrt(broadK) * na, aRv = lerp(0.0058, 0.0074, nat) * broadK * na, aRw = lerp(0.0084, 0.0098, nat) * na;
  // (how far inside the lower nose a place is; `up`: how far inside the upper. Where its sides turn in underneath
  // they are round: a big round under the tip, a smaller one along the rim of a wing.)
  const lower = (x: number, v: number, w: number, up: number): number => {
    const ax = Math.abs(x);
    const tip = 0.0085 * nk * (1 - hyp(ax / tX, Math.max(0, v - vT) / tY, Math.max(0, w - tW) / tZ));
    // (the wedge's powers are dear, and it is of no account where it is this far under the other two)
    const bx = ax / bX, bz = Math.abs(w - bW) / bZ, bv = (v - bV) / bY, most = smax(up, tip, 0.003);
    const body = bY * (1 - Math.max(bx, bz, Math.abs(bv))) < most - 0.0035 ? -1 : bY * (1 - hyp(Math.pow(Math.pow(bx, 1.15) + Math.pow(bz, 1.15), 1 / 1.15), bv));
    const ala = 0.0048 * na * (1 - hyp((ax - aX) / aRx, (v - aV) / aRv, (w - aW) / aRw));
    const n = smax(smax(most, body, 0.0035), ala, lerp(0.0045, 0.0022, nat) * broadK), f = (v - floor(ax, w)) * cosB;
    const r = lerp(0.0052, 0.0028, ss(0.0035 * noseW, 0.009 * noseW, ax)) * nk;
    return Math.max(r, Math.min(n, f)) - hyp(Math.max(r - n, 0), Math.max(r - f, 0));
  };
  // (it comes out of the cheeks and the brow softly, and stands on the lip with a crease)
  const kJ = (y: number) => lerp(0.003, 0.005, ss(yT - 0.004, yT + 0.012, y)) * Math.max(1, ns) * lerp(1, lerp(0.6, 1, ss(yT - 0.002, yT + 0.008, y)), nat);
  // The face down one column of the grid, by height, from under the foot of the nose to over its tip; and with it the
  // solid there: the face and the nose, run together (heights over the chin and depths at U = 1; more than 0 inside).
  // (and the upper nose with them: asked for at every step of every ray, it is a table too)
  const TN = 72, T0 = yS - 0.01, TS = 0.0005;
  const tz = new Float64Array(TN), tx = new Float64Array(TN), tu = new Float64Array(TN), tk = new Float64Array(TN);
  const solid = (y: number, z: number): number => {
    const n = clamp((y - T0) / TS, 0, TN - 1.001), n0 = Math.floor(n), fr = n - n0;
    const x = tx[n0] + (tx[n0 + 1] - tx[n0]) * fr;
    return smax(tz[n0] + (tz[n0 + 1] - tz[n0]) * fr - z, lower(x, y - yS, z - zS / U, tu[n0] + (tu[n0 + 1] - tu[n0]) * fr - z), tk[n0] + (tk[n0 + 1] - tk[n0]) * fr);
  };
  // (how far from a place inside it, in a direction, its surface is: in steps of half as far as the place is inside,
  // and of under a millimetre near the surface, where a groove between two forms is narrow)
  const reach = (y: number, z: number, dy: number, dz: number): number => {
    let t0 = 0, t1 = 0.00075;
    for (let s = 0; t1 < 0.05 && (s = solid(y + dy * t1, z + dz * t1)) > 0; ) (t0 = t1), (t1 += clamp(0.5 * s, 0.00075, 0.004));
    if (t1 >= 0.05) return -1;
    for (let n = 0; n < 10; n++) {
      const tm = (t0 + t1) / 2;
      if (solid(y + dy * tm, z + dz * tm) > 0) t0 = tm;
      else t1 = tm;
    }
    return (t0 + t1) / 2;
  };

  for (let j = 0; j < cols; j++) {
    const a = ang[j];
    const theta = (90 - a) * DEG;
    const front = Math.abs(a) < 90;
    // (rows crowd to the tip of the nose and its wings, where the forms are small)
    const nb = Math.exp(-(a / 14) * (a / 14)), mb = Math.exp(-(a / 30) * (a / 30));
    for (let k = 0; k < NOM.length; k++) act[k] = NOM[k];
    let sE = 9, sM = 9, lineY = 0, tU = 0, away = 1;
    if (front) {
      // eyelids
      const xe = baseX(FE, theta);
      sE = (Math.abs(xe) - xc) / w;
      eyeS[j] = sE;
      const bl = ss(1, 2, Math.abs(sE));
      away = bl;
      const [lo, up] = lids(sE);
      act[A.lidU] = lerp(FE + up / HH, NOM[A.lidU], bl);
      act[A.lidL] = lerp(FE + lo / HH, NOM[A.lidL], bl);
      // the fold of the upper lid runs along its edge, nearer to it at the corners
      act[A.crease] = lerp(FE + (over(sE) + foldAt(sE)) / HH, NOM[A.crease], bl);
      // (and a cartoon's eye reaches down past where the cheek begins on others)
      if (toon) act[A.eyeLo] = Math.min(NOM[A.eyeLo], lerp(FE + lo / HH - 0.016, NOM[A.eyeLo], bl));
      act[A.eyeHi] = NOM[A.eyeHi] + ((1 - bl) * browUp) / HH;
      act[A.brow] = NOM[A.brow] + ((1 - bl) * browUp) / HH;
      // lips
      const xm = baseX(FM, theta);
      sM = xm / wm;
      const blm = ss(1, 1.6, Math.abs(sM));
      const sm = clamp(sM, -1, 1);
      // the line dips where the middle of the upper lip rests on the lower
      lineY = cv * (Math.pow(Math.abs(sm), 1.3) - 0.35) - 0.00015 * Math.exp(-(sm * sm) / (0.2 * 0.2));
      // upper lip: a bow with two peaks and a dip between them, and from the peaks a long taper to the corners
      // (the red of the lips stops short of the corners, and the line runs on alone into the cheek)
      const am = Math.min(1, Math.abs(sm) / LIP_REACH);
      tU = (am < 0.25 ? 1 - 0.24 * Math.pow(Math.cos((Math.PI / 2) * (am / 0.25)), 1.4) : Math.pow(1 - Math.pow((am - 0.25) / 0.75, 1.3), 0.95));
      const gap = open ? 0.0075 * Math.pow(1 - sm * sm, 0.8) : 0;
      const yU = lineY + 0.00005;
      const yM = lineY - gap * 0.5;
      const yL = lineY - gap - 0.00005;
      const set = (k: number, y: number) => (act[k] = lerp(FM + y / HH, NOM[k], blm));
      set(A.lineU, yU);
      set(A.lineM, yM);
      set(A.lineL, yL);
      set(A.lipT, yU + 0.0004 + 0.0072 * lips * (0.86 + 0.29 * soft) * tU);
      // (the lower edge of the lower lip is level across the middle, whatever the line does, and comes up to it at the ends)
      const yL0 = -0.35 * cv - 0.0008 - 0.0092 * lips * (0.9 + 0.2 * soft), toLine = Math.pow(am, 2.3);
      set(A.lipB, Math.min(yL - 0.0004, lerp(yL0, yL - 0.0004, toLine)));
      // the nose tip hangs lower than its row would sit: lower still on a hooked nose, and hardly on one turned up
      const xt = baseX(NOM[A.tip], theta);
      act[A.tip] = lerp(NOM[A.tip], yT / HH, Math.exp(-(xt * xt) / (0.017 * 0.017)));
      // (and the row at its foot lies on the lip under it, clear of the turn into the underside)
      act[A.base] = lerp((yS - 0.0028) / HH, NOM[A.base], ss(0.013, 0.028, Math.abs(xt)));
    }
    for (let i = 0; i < rows; i++) {
      const k = rowSeg[i];
      const q = rowQ[i];
      // (over an eye a row lies close beside the edge of either lid, or the edge's turn shades the whole lid)
      const qf = k === A.eyeLo ? lerp(1 - Math.pow(1 - q, 1.7), q, away) : k === A.lidU ? lerp(Math.pow(q, 1.7), q, away) : k === A.tip ? lerp(q, Math.pow(q, 1.3), nb) : k === A.lipT ? lerp(q, q - (0.6 * Math.sin(TAU * q)) / TAU, mb) : k === A.lineU ? lerp(q, Math.pow(q, 1.25), mb) : k === A.lipB ? lerp(q, 1 - Math.pow(1 - q, 1.25), mb) : k === A.crease ? lerp(Math.pow(q, 2.6), q, away) : q;
      const f = i === 0 ? 0 : lerp(act[k], act[k + 1], qf);
      head.surf(tOf(f), theta, _p, _n);
      N.set([_n.x, _n.y, _n.z], (i * cols + j) * 3);
      const x = _p.x / U;
      const y = (_p.y - chinY) / U;
      const ax = Math.abs(x);
      const sgn = x >= 0 ? 1 : -1;
      // (how much of a face there is here: by the way round the head, the same all the way up, to the turn under the chin. By the lie of the skull
      // it changes from ring to ring where the skull is square, and every form on the face is banded with it.)
      const fw = front ? (1 - ss(58, 86, Math.abs(a))) * (1 - ss(0.45, 0.85, -_n.y)) : 0;
      const vi = i * cols + j;
      X[vi] = x;
      Y[vi] = y;
      F[vi] = fw;
      if (fw > 0) {
        let dn = broad(x, y, a);
        const dz = bz;
        const ex = ax - xc;
        const ey = y - ye;
        // ---- mouth ----
        const inM = Math.abs(sM) < 1;
        const tapM = inM ? Math.pow(1 - sM * sM, 0.75) : 0;
        const tap = Math.abs(sM) < LIP_REACH ? Math.pow(1 - (sM / LIP_REACH) * (sM / LIP_REACH), 0.75) : 0;
        const plump = lerp(1, lips, 0.6) * (1 + 0.15 * soft);
        // A lip is a form of its own, and its border is what draws a mouth. The upper lip leads at its border, where the
        // skin under the nose comes forward to it, and from there is a plane that faces down to the line between the
        // lips, with a small bead in the middle. The lower one is a fuller cushion: its top is a shelf under the upper
        // lip, and it rolls under into the groove over the chin with no border to speak of.
        const upper = plump * (0.0034 + 0.0007 * Math.exp(-(sM * sM) / (0.18 * 0.18))) * tap, lower = plump * 0.0038 * Math.pow(tap, 1.3);
        const rimU = 0.88 * upper, rimL = 0.12 * lower;
        // (from its border the upper lip goes down and back to the line: a plane that faces a little down, and is seen)
        // (fullest a quarter of the way down from the border, and round there: seen from the side a lip is no wedge)
        if (k === A.lineU && inM) dn += upper * (qf > 0.72 ? 1 - 0.12 * Math.pow((qf - 0.72) / 0.28, 2) : 0.1 + 0.9 * (1 - Math.pow(1 - qf / 0.72, 1.5)));
        if (k >= A.lipT && inM && y < yS) {
          // (the skin over the border comes forward to it a long way up, and turns there: the border is a ridge; under
          // the nose it is the face again)
          const above = Math.max(0, y - act[A.lipT] * HH);
          dn += rimU * (0.25 * Math.exp(-Math.pow(above / 0.0012, 1.5)) + 0.75 * Math.exp(-Math.pow(above / 0.007, 1.5))) * (1 - ss(-0.007, -0.0005, y - yS));
        }
        // (the lower lip is fullest two fifths of the way down from the line, and rolls under from there)
        if (k === A.lipB && inM) dn += lower * (qf > 0.58 ? 0.15 + 0.85 * Math.pow(Math.sin((Math.PI / 2) * ((1 - qf) / 0.42)), 0.8) : lerp(1, 0.12, Math.pow(ss(0.42, 1, 1 - qf), 0.9)));
        if (k === A.chin && inM) dn += rimL * Math.exp(-Math.pow(Math.max(0, act[A.lipB] * HH - y) / 0.004, 2));
        const onLine = i >= row.lineL && i <= row.lineU;
        if (onLine && inM) dn -= 0.0003 * tapM;
        // the corners tuck back into the cheeks
        dn -= 0.0015 * g2(ax - wm - 0.001, 0.0058, y - (ym + lineY), 0.0055);
        // philtrum: a shallow channel between two ridges, from the nose to the bow of the lip
        dn -= (0.0009 * Math.exp(-(x * x) / (0.0042 * 0.0042)) - 0.0003 * Math.exp(-((ax - 0.0072) * (ax - 0.0072)) / (0.004 * 0.004))) * (1 - flat) * ss(ym + lineY + 0.004, ym + lineY + 0.009, y) * (1 - ss(yS - 0.002, yS + 0.0025, y));
        _p.addScaledVector(_n, dn * U * fw);
        _p.z += dz * U * fw;

        // ---- eyes ----
        if (Math.abs(sE) < 3) {
          const C = sgn > 0 ? centreL : centreR;
          const [lo, up] = lids(sE);
          if (k === A.lidL && q > 0.001 && q < 0.999 && Math.abs(sE) < 1) {
            // Between the lids. A lid has a thickness: its edge turns in onto the ball, and only behind that is the dark
            // of the opening, which the ball fills.
            const n = row.lidU - row.lidL, at = i - row.lidL;
            inEye[vi] = 1;
            if (n >= 3 && (at === 1 || at === n - 1)) {
              const lip = Math.min(at === 1 ? 0.0003 : 0.0006, 0.3 * (up - lo));
              _p.y = cy + (at === 1 ? lo + lip : up - lip) * U;
              _p.z = C.z + Math.sqrt(Math.max(0, R * R - (_p.x - C.x) * (_p.x - C.x) - (_p.y - C.y) * (_p.y - C.y))) + 0.0001 * U;
            } else {
              // (the hollow behind the ball: as deep as the eye is open there, so none at the corners, or its mouth is a
              // wall of skin across the end of the eye. No shallower: the skin goes in through the ball's surface on its
              // way from a lid's edge, and where it does so at a slant, the line it draws on the ball follows every
              // facet of the two.)
              const zb = C.z + Math.sqrt(Math.max(0, R * R - (_p.x - C.x) * (_p.x - C.x) - (_p.y - C.y) * (_p.y - C.y)));
              // (the white of the eye lies under the ball's surface, deeper where the iris turns: the hollow is behind that too)
              const off = Math.acos(clamp((sgn * (_p.x - C.x) * turnX + (zb - C.z) * Math.sqrt(R * R - turnX * turnX)) / (R * R), -1, 1));
              _p.z = Math.max(C.z + 0.55 * R, zb - Math.max(0.0005 * U + whiteUnder(off, R, irisRim, U), (up - lo) * U));
            }
          } else {
            // The lids are the sphere, as far as the fold of the upper one. Round them the face comes to the depth the
            // lids' edge has there: down from the brow, up from the cheek, in from the temple, and steeply back from the
            // side of the nose. So the eye lies in a socket, and there is no hollow of its own between.
            // (past the outer corner that depth goes back as the side of the head does)
            const mid = (lo + up) / 2, tl = clamp(0.5 + (0.5 * (ey - mid)) / Math.max(0.002, (up - lo) / 2), 0, 1);
            // (the upper lid has its thickness over the eye, not where it climbs out of the inner corner: there it would be a wall)
            const apart = clamp((up - lo) / 0.006, 0, 1) * lerp(0.25, 1, ss(-1, -0.45, sE)), thin = lerp(0.0003, 0.0007, apart), thick = lerp(0.0003, lerp(0.0017, 0.0009, nat), apart);
            const top = over(sE) + foldAt(sE);
            const hold = lidZ(C, sgn * (xc + clamp(ex, -w, w)) * U, cy + clamp(ey, lo - 0.0015, Math.min(top, up + 0.0025)) * U, lerp(thin, thick, tl * tl * (3 - 2 * tl))) - slopeOut * Math.max(0, ex - w) * U;
            // how far out of the eye, as a part of the way to where the face is itself again
            // (inward that is the ridge of the nose itself: its side is one plane from the ridge down into the corner of
            // the eye, not a wall beside a broad bridge)
            const fx = ex < 0 ? Math.max(0, -ex - w) / Math.max(0.0105, xc - w - 0.001) : Math.max(0, ex - w) / 0.01;
            const fy = ey > up ? Math.max(0, ey - top) / (0.0145 + 0.5 * browUp) : Math.max(0, lo - 0.0015 - ey) / 0.016;
            const t = Math.min(1, hyp(fx, fy));
            inEye[vi] = 1 - ss(0.04, 0.45, t);
            // (over the lid the skin comes forward at once, as a fold that lies on it, and from there goes up to the brow
            // more and more upright: a full lid, with no ledge of brow over it; beside the eye and under it the lids run out evenly)
            const slant = ey > up && t > 1e-6 ? fy / t : 0;
            const inward = ex < -w && t > 1e-6 ? (fx / t) * (1 - slant) : 0;
            const even = 1 - t * t * (3 - 2 * t);
            const wl = lerp(lerp(even, Math.pow(1 - t, lerp(1.3, 2.2, ss(-1, 0.1, sE))), slant), lerp(even, 1 - t, 0.35), inward) * fw;
            if (wl > 0) _p.z = lerp(_p.z, hold, wl);
            // (the fold: the lid goes in under the skin over it, and that skin stands a little proud of it)
            const fo = (1 - ss(0.5, 0.95, -sE)) * (1 - ss(0.8, 1.15, sE)) * U * fw * (1 - flat);
            if (i === row.crease) _p.z -= lerp(0.0005, 0.0013, nat) * fo;
            else if (ey > top) _p.z += 0.0018 * fo * ss(0, 0.0003, ey - top) * (1 - t) * (1 - t);
            // (and nowhere is the face behind the ball: small eyes set close and tilted up have the cheek under their
            // outer corners as deep as the ball is there, and a facet of it comes through)
            const r2 = R * R - (_p.x - C.x) * (_p.x - C.x) - (_p.y - C.y) * (_p.y - C.y);
            if (r2 > 0) _p.z = Math.max(_p.z, C.z + Math.sqrt(r2) + 0.00025 * U);
          }
        }
      }
      P[vi * 3] = _p.x;
      P[vi * 3 + 1] = _p.y;
      P[vi * 3 + 2] = _p.z;
    }
    // ---- the inside of the mouth: behind the lips, and all in one place with them at the corners ----
    if (front && Math.abs(sM) < 1) {
      const oL = (row.lineL * cols + j) * 3, oU = (row.lineU * cols + j) * 3, e = inside(sM), as = Math.abs(sM);
      // (shut, the two lips meet: their edges are one line)
      if (!open) for (const k of [1, 2]) P[oL + k] = P[oU + k] = (P[oL + k] + P[oU + k]) / 2;
      const z0 = Math.min(P[oL + 2], P[oU + 2]) / U, yLo = P[oL + 1], yHi = P[oU + 1];
      const put = (i: number, y: number, back: number) => {
        const p = (i * cols + j) * 3;
        P[p] = (P[oL] + P[oU]) / 2;
        P[p + 1] = y;
        P[p + 2] = (z0 - back * e) * U;
      };
      // (the arch of the teeth turns back faster than the lips do: beside them, towards the corners, is a dark gap)
      const arc = 0.0034 + 0.006 * Math.pow(as, 3);
      put(row.gumU, yHi + 0.0072 * e * U, arc);
      put(row.bitU, yHi - 0.0009 * e * U, arc + 0.0003);
      put(row.bitL, yLo - 0.0002 * e * U, arc + 0.0019);
      put(row.gumL, yLo - 0.0062 * e * U, arc + 0.0016);
      put(row.lineM, (yLo + yHi) / 2, 0.026);
      // the tongue lies in the lower jaw, its tip behind the teeth, highest along the middle
      for (let i = row.bitL + 1; i < row.lineM; i++) {
        const q = rowQ[i];
        put(i, yLo + (-0.0034 + 0.0042 * Math.sin(Math.PI * Math.min(1, q * 1.1)) * Math.max(0, 1 - Math.pow(as / 0.7, 2))) * e * U, arc + 0.003 + 0.013 * q);
      }
    }
    // (past the corners there is no mouth, and those rows are skin between the two that part the lips: evenly, or they fold over)
    else
      for (let i = row.lineL + 1; i < row.lineU; i++) {
        const q = (i - row.lineL) / (row.lineU - row.lineL), v = i * cols + j, l = row.lineL * cols + j, u = row.lineU * cols + j;
        for (let k = 0; k < 3; k++) P[v * 3 + k] = lerp(P[l * 3 + k], P[u * 3 + k], q);
        X[v] = lerp(X[l], X[u], q);
        Y[v] = lerp(Y[l], Y[u], q);
      }
    // ---- nose ----
    // (as far to either side as the biggest nose comes out of the cheeks)
    const xn = Math.abs(X[row.tip * cols + j]), xLim = Math.min(0.052, 0.03 * Math.max(1, Math.pow(ns, 1.3)));
    if (front && xn < xLim) {
      const edge = 1 - ss(xLim - 0.005, xLim, xn);
      for (let n = 0, i = row.lipT; n < TN; n++) {
        const y = T0 + n * TS;
        while (i < row.eyeLo && (P[((i + 1) * cols + j) * 3 + 1] - chinY) / U < y) i++;
        const p = (i * cols + j) * 3, q = p + cols * 3, y0 = (P[p + 1] - chinY) / U, fr = clamp((y - y0) / Math.max(1e-6, (P[q + 1] - chinY) / U - y0), 0, 1);
        tz[n] = lerp(P[p + 2], P[q + 2], fr) / U;
        tx[n] = lerp(P[p], P[q], fr) / U;
        tu[n] = upper(tx[n], y) / U;
        tk[n] = kJ(y);
      }
      // from the tip up the rows stand straight out of the face
      for (let i = row.tip; i < row.brow; i++) {
        const p = (i * cols + j) * 3, x = P[p] / U, y = (P[p + 1] - chinY) / U, z = P[p + 2] / U;
        if (y > yNas + 0.012) break;
        const t = y < yS + 0.017 ? reach(y, z - 0.001, 0, 1) - 0.001 : smax(z, upper(x, y) / U, kJ(y)) - z;
        // (an eye set near the nose has its inner corner in the nose's side: there the side gives way to the eye,
        // whose lids lie on the eyeball, and comes up out of the corner)
        if (t > 0) P[p + 2] += t * U * F[i * cols + j] * edge * (1 - inEye[i * cols + j]);
      }
      // Under it they are a fan, from a place inside the nose and over its nostrils: from the row on the lip round to
      // the one through the tip, each to where the solid ends that way.
      const pa = (row.base * cols + j) * 3, pt = (row.tip * cols + j) * 3;
      const yA = (P[pa + 1] - chinY) / U, zA = P[pa + 2] / U, yE = (P[pt + 1] - chinY) / U, zE = P[pt + 2] / U;
      const yO = lerp(yA, yE, 0.72), nO = clamp((yO - T0) / TS, 0, TN - 1), zF = tz[Math.round(nO)];
      const zO = zF - 0.006;
      for (let i = row.base + 1; i < row.tip; i++) {
        // (more of them where the underside turns down onto the lip)
        const p = (i * cols + j) * 3, q = Math.pow(rowQ[i], 1.2);
        const dy = lerp(yA, yE, q) - yO, dz = lerp(zA, zE, q) - zO, dl = hyp(dy, dz), t = reach(yO, zO, dy / dl, dz / dl);
        if (t < 0) continue;
        const y = yO + (dy / dl) * t, z = zO + (dz / dl) * t;
        const n = clamp((y - T0) / TS, 0, TN - 1.001), n0 = Math.floor(n), wt = F[i * cols + j] * edge, x = lerp(tx[n0], tx[n0 + 1], n - n0);
        const ax = Math.abs(x), w = z - zS / U, dx = ax - hX, dw = w - hW, r2 = Math.pow((dx * toeC + dw * toeS) / hA, 2) + Math.pow((dw * toeC - dx * toeS) / hB, 2);
        if (r2 < 1) {
          hole[i * cols + j] = (1 - r2) * (1 - ss(0.001, 0.003, y - yS - floor(ax, w))) * wt;
        }
        P[p] = lerp(P[p], x * U, wt);
        P[p + 1] = lerp(P[p + 1], chinY + y * U, wt);
        P[p + 2] = lerp(P[p + 2], z * U, wt);
        // (the paint is laid on the face as it is seen from in front: under the nose that is where a place has come to)
        X[i * cols + j] = lerp(X[i * cols + j], x, wt);
        Y[i * cols + j] = lerp(Y[i * cols + j], y, wt);
      }
      for (let i = row.base + 1; i <= row.tip; i++) {
        const p = (i * cols + j) * 3, dy = P[p + cols * 3 + 1] - P[p - cols * 3 + 1], dz = P[p + cols * 3 + 2] - P[p - cols * 3 + 2];
        under[i * cols + j] = clamp(dz / hyp(dy, dz), 0, 1) * F[i * cols + j] * edge;
      }
    }
  }
  // arc length along each row, so paint can be laid down at real size
  const S = new Float32Array(rows * cols);
  for (let i = 0; i < rows; i++)
    for (let j = 1; j < cols; j++) {
      const a = (i * cols + j) * 3, b = a - 3;
      S[i * cols + j] = S[i * cols + j - 1] + hyp(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]) / U;
    }
  const key = [face.eyes, face.mouth, face.brows, face.stubble, face.lines, face.lashes, P0.headSize, P0.jaw, P0.eyeSize, P0.eyeSpacing, P0.noseSize, P0.faceWidth, P0.cheeks, P0.chin, P0.noseWidth, P0.noseBridge, P0.lips, P0.mouthWidth, P0.eyeTilt, rows, cols, ...(c.natural ? [c.natural] : []), ...(toon ? ['t' + toon] : [])].join('|');
  const look = { wide, noseW, nose: ns, cheeks, chin: P0.chin, lips };
  // the columns an eye cannot do without: at either corner the first where the lids have met and the last where they are apart, and two between
  const frame = [-1, 1].map((side) => {
    const mine = Array.from({ length: cols }, (_, j) => j).filter((j) => ang[j] * side > 0 && eyeS[j] < 8);
    const near = (to: number, ok: (s: number) => boolean) => mine.filter((j) => ok(eyeS[j])).sort((a, b) => Math.abs(eyeS[a] - to) - Math.abs(eyeS[b] - to))[0];
    return [...new Set([near(-1, (s) => s <= -1), ...[-1, -0.4, 0.4, 1].map((to) => near(to, (s) => Math.abs(s) < 1)), near(1, (s) => s >= 1)].filter((j) => j !== undefined))];
  });
  return { rows, cols, P, X, Y, F, N, under, hole, S, ang, uc, vr, row, U, chinY, headZ: d.headZ, base: 0, frame, eye: { xc, ye, w, hu, hl, browUp, lids, centreL, centreR, radius: R, turn: Math.asin(turnX / R), cap: eyeCap, iris, tallIris: 1 + 0.3 * flat, discs: [] }, mouth: { w: wm, open }, soft, look, key };
}

/** How far in the inside of the mouth is behind the lips, by the way along them (-1 to 1 at the corners): all of it but by the corners, where it comes out to them. */
export const inside = (s: number): number => 1 - ss(0.72, 0.99, Math.abs(s));

/**
 * The normals of the face, for the places its points are at (rows × cols × 3, as `P`): along the grid, but at the edges
 * of the lips along the lip alone, not round into the mouth, and in the mouth straight out of it, as teeth stand.
 */
export function headNormals(g: HeadGrid, P: Float32Array, out = new Float32Array(P.length)): Float32Array {
  const { rows, cols, row } = g;
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < cols; j++) {
      const inner = i > row.lineL && i < row.lineU;
      const r = inner ? (i < row.lineM ? row.lineL : row.lineU) : i, up = (Math.min(r + 1, r === row.lineL ? r : rows - 1) * cols + j) * 3, dn = (Math.max(r - 1, r === row.lineU ? r : 0) * cols + j) * 3;
      const rt = (r * cols + ((j + 1) % cols)) * 3, lt = (r * cols + ((j + cols - 1) % cols)) * 3;
      const ux = P[rt] - P[lt], uy = P[rt + 1] - P[lt + 1], uz = P[rt + 2] - P[lt + 2], vx = P[up] - P[dn], vy = P[up + 1] - P[dn + 1], vz = P[up + 2] - P[dn + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (inner) (nx = -uz), (ny = 0), (nz = ux);
      const l = hyp(nx, ny, nz) || 1, o = (i * cols + j) * 3;
      (out[o] = nx / l), (out[o + 1] = ny / l), (out[o + 2] = nz / l);
    }
  // where the two lips have met there is one skin, whichever row it is on
  for (let j = 0; j < cols; j++) {
    if (Math.abs(g.ang[j]) < 90 && Math.abs(g.X[row.lineM * cols + j] / g.mouth.w) < 1) continue;
    const a = (row.lineL * cols + j) * 3, b = (row.lineU * cols + j) * 3;
    const n = [0, 1, 2].map((k) => out[a + k] + out[b + k]), l = hyp(n[0], n[1], n[2]) || 1;
    for (let i = row.lineL; i <= row.lineU; i++) for (let k = 0; k < 3; k++) out[(i * cols + j) * 3 + k] = n[k] / l;
  }
  return out;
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
  // the face is painted along its own forms: the shading every mesh gets in its hollows would lie over that as grime
  sink.relief = 0;
  sink.ownShade = true;
  g.base = sink.count;
  // thinned (a game build), an eye stays an eye: both lids and the columns that frame it stay, and a row of the hollow
  // behind the eyeball between the lids, or the hollow closes and its walls lie across the eye. (The hollow is seen: at
  // the corners one looks past the eyeball into it.)
  const at = sink.grids.length / 3;
  sink.frame.push(at, 0, g.row.lidL, at, 0, g.row.lidU, at, 0, g.row.brow, ...g.frame.flat().flatMap((j) => [at, 1, j]));
  sink.pockets.push(at, 0, g.row.lidL, g.row.lidU);
  // (one side of the face is cut into triangles as the other is in a mirror, or a light falls on the two differently)
  addGrid(sink, rows, cols, P, () => hd, { closed: true, hint: H, uvs, turned: (j) => g.ang[j] < 0 });

  const lip = headNormals(g, P), vc = cols + 1;
  for (let i = g.row.lineL; i <= g.row.lineU; i++)
    for (let j = 0; j < vc; j++) for (let k = 0; k < 3; k++) sink.nor[(g.base + i * vc + j) * 3 + k] = lip[(i * cols + (j % cols)) * 3 + k];
  // (out of sight behind the lips, and there when they part: a game build with a face keeps it, teeth and all)
  sink.shown.push(g.base + g.row.lineL * vc, g.base + (g.row.lineU + 1) * vc);
  // (with the edges of the lips, the first column past either corner, where the two are one skin: without it a slit runs
  // on into the cheek; and the edge the teeth bite with)
  const past = [-1, 1].map((side) => Array.from({ length: cols }, (_, j) => j).filter((j) => Math.abs(g.ang[j]) < 90 && g.X[g.row.lineM * cols + j] * side >= g.mouth.w).sort((a, b) => Math.abs(g.ang[a]) - Math.abs(g.ang[b]))[0]);
  sink.moving.push(at, 0, g.row.lineL, 1, at, 0, g.row.lineU, 1, ...past.flatMap((j) => [at, 1, j, 1]), at, 0, g.row.bitU, 0.035, at, 0, g.row.bitL, 0.035, at, 0, g.row.bitL + 1, 0.02);

  // ---- eyeballs: the front of a sphere, with a radial texture layout ----
  // In a build that is thinned an eyeball is the piece of the ball that the lids show, with a skirt that falls away into
  // the head behind them: a whole ball comes through skin that has gone flat over it. Rays run from the middle to the
  // edge of the opening, the first to the outer corner and one to the inner (the two lie opposite each other).
  const eye = c.m('eye');
  eye.uniqueUV = true;
  g.eye.discs = [];
  const patch = c.headDetail !== null;
  const er = patch ? 5 : c.detail >= 1 ? 9 : 7;
  const ec = patch ? 16 : c.n(18);
  const R = g.eye.radius, W = g.eye.w * g.U, amax = g.eye.cap;
  // under the iris the white is white: it is drawn with the texture as it is just outside the iris
  const rho0 = 1.08 * irisRho(g.eye.iris), aIris = amax * Math.pow(2 * irisRho(g.eye.iris) * IRIS_EDGE, 1 / 0.6);
  const white = (al: number) => R - whiteUnder(al, R, aIris, g.U);
  const dr = patch ? 3 : 5, dc = patch ? 12 : c.n(24);
  // as much of the ball as the opening can show, and a little under the lids
  const acut = Math.asin(Math.min(0.97, (W + 0.004 * g.U) / R));
  const tip = Math.atan2(g.eye.lids(1)[0] * g.U, W);
  const v = [0, 0, 0];
  for (const C of [g.eye.centreL, g.eye.centreR]) {
    const side = Math.sign(C.x), cb = Math.cos(g.eye.turn), sb = side * Math.sin(g.eye.turn);
    // `al` off the gaze and `ph` round it; the gaze is turned outward with the eye, and goes through the middle of the opening
    const dir = (al: number, ph: number, o: number[] | Float32Array, at = 0) => {
      const sx = Math.sin(al) * Math.cos(ph), sz = Math.cos(al);
      o[at] = sx * cb + sz * sb;
      o[at + 1] = Math.sin(al) * Math.sin(ph);
      o[at + 2] = sz * cb - sx * sb;
    };
    const open = (al: number, ph: number) => {
      dir(al, ph, v);
      const s = (side * (C.x + R * v[0]) - g.eye.xc * g.U) / W, [lo, up] = g.eye.lids(s), y = R * v[1];
      return Math.abs(s) < 1 && y < up * g.U && y > lo * g.U;
    };
    const EP = new Float32Array(er * ec * 3);
    const EH = new Float32Array(er * ec * 3);
    const EUV = new Float32Array(er * (ec + 1) * 2);
    for (let j = 0; j <= ec; j++) {
      const ph = (patch ? (side > 0 ? tip : Math.PI - tip) : 0) + (j / ec) * TAU;
      let edge = 0;
      for (let k = 0, far = acut; patch && k < 16; k++) {
        const m = (edge + far) / 2;
        if (open(m, ph)) edge = m;
        else far = m;
      }
      for (let i = 0; i < er; i++) {
        const skirt = patch && i === er - 1;
        const al = patch ? (skirt ? Math.min(acut, edge + (0.0035 * g.U) / R) : (i / (er - 2)) * edge) : (i / (er - 1)) * acut;
        const rho = Math.max(rho0, Math.pow(al / amax, 0.6) * 0.5);
        if (j < ec) {
          const o = (i * ec + j) * 3;
          dir(al, ph, EH, o);
          EP[o] = C.x + EH[o] * white(al);
          EP[o + 1] = C.y + EH[o + 1] * white(al);
          EP[o + 2] = C.z + EH[o + 2] * white(al) - (skirt ? 0.25 * R : 0);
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
    // the iris: rings from its middle out to its rim
    const DP = new Float32Array(dr * dc * 3), DH = new Float32Array(dr * dc * 3), DUV = new Float32Array(dr * (dc + 1) * 2);
    for (let i = 0; i < dr; i++)
      for (let j = 0; j <= dc; j++) {
        const al = (i / (dr - 1)) * aIris, ph = (j / dc) * TAU, rho = Math.pow(al / amax, 0.6) * 0.5;
        if (j < dc) {
          const o = (i * dc + j) * 3;
          dir(Math.atan(Math.tan(al) * (1 + (g.eye.tallIris - 1) * Math.sin(ph) ** 2)), ph, DH, o);
          DP[o] = C.x + DH[o] * R;
          DP[o + 1] = C.y + DH[o + 1] * R;
          DP[o + 2] = C.z + DH[o + 2] * R;
        }
        DUV[(i * (dc + 1) + j) * 2] = 0.5 + rho * Math.cos(ph);
        DUV[(i * (dc + 1) + j) * 2 + 1] = 0.5 + rho * Math.sin(ph);
      }
    // (thinned, it keeps its rim and every ray to it: fewer sides than that is no round)
    const di = eye.grids.length / 3;
    if (patch) eye.frame.push(di, 0, dr - 1, ...Array.from({ length: dc }, (_, j) => [di, 1, j]).flat());
    g.eye.discs.push({ at: eye.count, rows: dr, cols: dc });
    addGrid(eye, dr, dc, DP, () => hd, { closed: true, hint: DH, uvs: DUV });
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
/** Value noise of one seed. It is asked along a row of texels, many of them in one cell: a cell's corners are kept till the next. */
function noiser(seed: number): (x: number, y: number) => number {
  let cx = NaN, cy = NaN, a = 0, b = 0, c = 0, d = 0;
  return (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y);
    if (ix !== cx || iy !== cy) {
      cx = ix;
      cy = iy;
      a = h2(ix, iy, seed);
      b = h2(ix + 1, iy, seed);
      c = h2(ix, iy + 1, seed);
      d = h2(ix + 1, iy + 1, seed);
    }
    const tx = sm3(x - ix), ty = sm3(y - iy);
    return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
  };
}
/** How far the nearest pore is, 0 to 1; the nine about a cell are kept till the next. */
function porer(): (x: number, y: number) => number {
  let cx = NaN, cy = NaN;
  const at = new Float64Array(18);
  return (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y);
    if (ix !== cx || iy !== cy) {
      cx = ix;
      cy = iy;
      for (let dy = -1, k = 0; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          at[k++] = ix + dx + h2(ix + dx, iy + dy, 5);
          at[k++] = iy + dy + h2(ix + dx, iy + dy, 6);
        }
    }
    let f1 = 81;
    for (let k = 0; k < 18; k += 2) {
      const px = at[k] - x, py = at[k + 1] - y, dd = px * px + py * py;
      if (dd < f1) f1 = dd;
    }
    return Math.min(1, Math.sqrt(f1) * 1.6);
  };
}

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
  /** How real the face is painted (`realOf`): 0 or nothing for the drawn one, 1 for skin as it is, with no pen and next to no painted light. */
  real?: number;
  /** Its brows and lashes are hairs of their own (`HeadGrid.hairs`): the paint has only the shade under them. */
  hairs?: boolean;
  /** Painted as a cartoon's: 1 for flat colour with a clean line, 0.5 for a storybook's soft paint. */
  toon?: number;
  skin: string;
  brows: string;
  mouth: string;
}
export interface FaceTextures {
  map: DataTexture;
  normalMap: DataTexture;
  /** Where skin shines: only a real face has it. */
  roughnessMap?: DataTexture;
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
  warmUp(p, size);
  p.rows(0, size);
  return p.finish();
}

let warmed = false;
/**
 * The first face of a run is painted by code the engine has not compiled yet, and compiles afresh whenever a row brings
 * something new: an eye, a lip, a brow. A row from every height of the face first, and it has seen them all: a quarter less
 * time for that face. (Not for one painted in slices, where no slice may take long.)
 */
function warmUp(p: { rows(y0: number, y1: number): void }, size: number): void {
  if (warmed || size < 512) return;
  warmed = true;
  for (let y = 5; y < size; y += 24) p.rows(y, y + 1);
}

const faceKey = (g: HeadGrid, colors: FaceColors) => `${g.key}|${colors.skin}|${colors.brows}|${colors.mouth}|${colors.real ?? 0}${colors.hairs ? 'h' : ''}${colors.toon ? 't' + colors.toon : ''}`;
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

// (a bell curve is nothing a byte can show from four widths out, and most of a face is that far from any one of them)
const bell = (q: number) => (q > 16 ? 0 : Math.exp(-q));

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
  const toon = colors.toon ?? 0, flat = ss(0.5, 1, toon), tale = Math.min(1, 2 * toon) * (1 - flat);
  const real = colors.real ?? 0, orm = real ? new Uint8Array(S * SH * 4) : null;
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
  const lashes = face.lashes === 'full' ? 1 : 0;
  // a soft face has a lighter, more arched brow, whichever kind it is
  const thick = (face.brows === 'thick' ? 1.4 : face.brows === 'thin' ? 0.46 : 0.88) * (1 - 0.26 * soft * (1 - toon));
  // a thin brow is a drawn arch, set a little higher
  const lift = (face.brows === 'thin' ? 0.0022 : 0) + 0.0012 * soft + g.eye.browUp + 0.0022 * tale + 0.001 * flat;
  const tilt = face.brows === 'angry' ? -1 : face.brows === 'worried' ? 1 : 0;
  // how much of the face is drawn in: nothing but the features, the main planes, or every furrow
  const aged = face.lines === 'aged' ? 1 : 0;
  const heavy = face.lines === 'heavy' || aged ? 1 : 0;
  const lined = face.lines === 'none' ? 0 : 1;
  // lips are skin with blood in it: lean towards the mouth colour, keep the skin's lightness in mind
  // (on dark skin less of it shows: what is a blush on fair skin would be lipstick there)
  const lipK = (1 - 0.95 * flat) * (1 - 0.3 * tale) * (0.5 + 0.28 * soft) * lerp(0.72, 1, ss(0.6, 1, g.look.lips)) * lerp(0.6, 1, ss(0.02, 0.24, 0.3 * skin.r + 0.6 * skin.g + 0.1 * skin.b));
  const lr = lerp(skin.r, lipC.r, lipK), lg = lerp(skin.g, lipC.g, lipK), lb = lerp(skin.b, lipC.b, lipK);
  // (where an eye lies in its socket, a nose has its sides and a cheek its hollow: how deep a colourist lays the shade)
  const deep = lerp(1, 0.75, soft) * (1 - 0.45 * round);

  const g2 = (dx: number, sx: number, dy: number, sy: number) => bell((dx * dx) / (sx * sx) + (dy * dy) / (sy * sy));
  const midJ = Array.from(g.ang).reduce((best, a, j) => (Math.abs(a) < Math.abs(g.ang[best]) ? j : best), 0);
  const bare = colors.hairs ? 1 : 0, veinA = noiser(18), tint1 = noiser(19), tint2 = noiser(20), moles = porer();
  const mottC = noiser(14), freckles = porer(), grain = porer(), creased = noiser(15);
  const mottA = noiser(1), mottB = noiser(2), creases = noiser(3), hairs = noiser(4), hand = noiser(11), pores = porer(), bristles = porer();
  // the pen: a slightly unsteady hand
  let wob = 0;
  // a brush pen, not a fineliner: the lines have to read from across a room
  const PW = 1.2;
  const pen = (d: number, wd: number) => 1 - ss(wd * PW - 0.00016, wd * PW + 0.00016, Math.abs(d + wob));
  // (a stroke is pressed in the middle and lifted at either end: it tapers, it does not fade)
  const stroke = (d: number, wd: number, v: number, a0: number, a1: number) => (v <= a0 || v >= a1 || Math.abs(d + wob) > wd * PW + 0.00016 ? 0 : pen(d, wd * Math.pow(Math.sin((Math.PI * (v - a0)) / (a1 - a0)), 0.7)) * ss(0, 0.12, Math.min(v - a0, a1 - v) / (a1 - a0)));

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
  /**
   * The soft shading of the face, one row of a lattice `Q` texels apart: what red, green and blue are multiplied by, and
   * how deep the bag under the eye and the fold beside the nose are. It is all far broader than a texel, and the
   * dearest thing to work out: so it is worked out on the lattice, and read between its points.
   */
  const Q = Math.max(1, Math.floor(S / 256)), QN = Math.ceil(S / Q) + 1;
  const softRow = (q: number, out: Float32Array): void => {
    const ty = Math.min(SH - 1, q * Q), gi = rowAt[ty], i0 = Math.min(rows - 2, Math.floor(gi)), fi = gi - i0;
    for (let k = 0; k < QN; k++) {
      const gj = colAt[Math.min(S - 1, k * Q)], j0 = Math.floor(gj) % cols, j1 = (j0 + 1) % cols, fj = gj - Math.floor(gj);
      const a = i0 * cols + j0, b = i0 * cols + j1, c2 = a + cols, d2 = b + cols, o = k * 5;
      const fw = lerp(lerp(F[a], F[b], fj), lerp(F[c2], F[d2], fj), fi);
      if (fw <= 0) {
        out[o] = out[o + 1] = out[o + 2] = 1;
        out[o + 3] = out[o + 4] = 0;
        continue;
      }
      const x = lerp(lerp(X[a], X[b], fj), lerp(X[c2], X[d2], fj), fi), y = lerp(lerp(Y[a], Y[b], fj), lerp(Y[c2], Y[d2], fj), fi);
      const ax = Math.abs(x), axc = ax / wide;
      const blush = fw * ((0.75 + 0.5 * Math.max(0, cheeks - 1)) * g2(axc - 0.043, 0.02, y - 0.089 + 0.016 * Math.max(0, cheeks - 1), 0.02) + 0.45 * g2(x, 0.012, y - yN - 0.0093, 0.011) + 0.2 * g2(x, 0.02, y - 0.016, 0.014));
      // deep-set and shadowed only on a hard face: on any other the sockets are a light wash, or the eyes look bruised
      const sock = (heavy ? 0.85 : 0.18) * (1 - 0.65 * round) * fw * g2(ax - xc - 0.002, heavy ? 0.02 : 0.016, y - ye - 0.002, 0.0125);
      // ---- painted light and shade: the planes of the face, as a colourist would block them in ----
      const nx = ax / noseW, turnA = Math.abs(lerp(ang[j0], ang[j1 === 0 ? j0 : j1], fj));
      const lit =
        fw *
        (0.13 * (0.4 + 0.6 * noseK) * bell((nx / 0.0036) ** 2) * ss(yN + 0.004, yN + 0.014, y) * (1 - ss(ye - 0.01, ye + 0.006, y)) +
          0.1 * noseK * g2(x, 0.0045, y - (yN + 0.0095), 0.0042) +
          0.11 * g2(axc - 0.041, 0.014, y - 0.093, 0.0085) +
          0.08 * g2(x, 0.034, y - (ye + 0.05), 0.017) +
          0.09 * g2(x, 0.011, y - 0.0175, 0.0075) +
          // the light on the lid's fold under the brow, and the edge of skin over the border of the lip
          0.06 * g2(ax - xc - 0.004, 0.012, y - (ye + 0.0135 + g.eye.browUp), 0.0035));
      const shade =
        fw *
        (0.17 * g2(x, 0.0125, y - (yM - 0.0165), 0.0042) +
          (heavy ? 0.18 : 0.12) * (1 - 0.45 * soft) * hollow * g2(axc - 0.05, 0.014, y - 0.058, 0.017) +
          // either side of the nose, from the corner of the eye down to the wing; and the groove round the wing
          (heavy ? 0.17 : 0.13) * deep * noseK * (x > 0 ? 1.15 : 0.9) * g2(nx - 0.0118, 0.0052, y - (yN + 0.023), 0.021) +
          0.16 * deep * g2(ax - (xc - w) + 0.0015, 0.0055, y - (ye + 0.0095), 0.0085) +
          0.15 * lerp(0.6, 1, noseK) * Math.min(1, 1.15 / noseW) * bell(((Math.sqrt(((nx - 0.0092) / 0.0068) ** 2 + ((y - yN - 0.0028) / 0.0082) ** 2) - 1) / 0.36) ** 2) * ss(0.009, 0.0145, nx) * ss(yN - 0.0035, yN + 0.001, y) +
          // the dent over the lip, the corners of the mouth, the temples, and the side of the face going away under the cheekbone
          0.07 * g2(x, 0.0026, y - (yM + 0.0135), 0.0045) +
          0.12 * g2(ax - wm - 0.0015, 0.0042, y - yM, 0.0042) +
          0.07 * bell(((turnA - 62) / 15) ** 2) * g2(0, 1, y - ye - 0.018, 0.026) +
          0.1 * (1 - 0.6 * round) * ss(44, 76, turnA) * (1 - ss(0.066, 0.094, y)) +
          0.24 * (1 - ss(0.002, 0.02, y)));
      if (toon) {
        // paint laid on evenly: a rosy cheek and the tip of the nose, and of the shade what a storybook has
        const pink = fw * (0.9 * g2(axc - 0.043, 0.017, y - 0.078, 0.0125) + 0.55 * g2(x, 0.012, y - yN - 0.009, 0.011)), keep = tale * 0.8;
        out[o] = (1 - 0.2 * sock * keep) * (1 + lit * keep) * (1 - 0.5 * shade * keep);
        out[o + 1] = (1 - 0.24 * pink) * (1 - 0.3 * sock * keep) * (1 + lit * keep) * (1 - 1.05 * shade * keep);
        out[o + 2] = (1 - 0.24 * pink) * (1 - 0.3 * sock * keep) * (1 + 0.8 * lit * keep) * (1 - 1.1 * shade * keep);
      } else if (real) {
        // the light is the scene's: what is left is where blood lies near the skin, and where a hollow never sees the sky
        const keep = 1 - 0.8 * real, sk = sock * (1 - 0.4 * real), warm = blush + real * fw * (0.35 * g2(x, 0.013, y - yN - 0.004, 0.012) - 0.35 * blush);
        out[o] = (1 - 0.2 * sk) * (1 + lit * keep) * (1 - 0.6 * shade * keep);
        out[o + 1] = (1 - 0.2 * warm) * (1 - 0.3 * sk) * (1 + lit * keep) * (1 - 1.02 * shade * keep);
        out[o + 2] = (1 - 0.24 * warm) * (1 - 0.3 * sk) * (1 + 0.9 * lit * keep) * (1 - 0.98 * shade * keep);
      } else {
      out[o] = (1 - 0.2 * sock) * (1 + lit) * (1 - 0.6 * shade);
      out[o + 1] = (1 - 0.2 * blush) * (1 - 0.3 * sock) * (1 + lit) * (1 - 1.02 * shade);
      out[o + 2] = (1 - 0.24 * blush) * (1 - 0.3 * sock) * (1 + 0.9 * lit) * (1 - 0.98 * shade);
      }
      out[o + 3] = lined * fw * g2(ax - xc + 0.001, 0.012, y - (ye - 0.0128), 0.003);
      out[o + 4] = lined * fw * g2(ax - 0.0165 * noseW - (yN + 0.0063 - y) * 0.5, 0.0024, y - yN + 0.0067, 0.013);
    }
  };
  let above = new Float32Array(QN * 5), below = new Float32Array(QN * 5), latticeRow = -1;
  const soft4 = new Float64Array(5);
  // the rows an eye and the mouth are drawn between: nothing of them reaches further
  const eyeFrom = row.lidL - 3, eyeTo = Math.max(row.crease + 1.6, row.lidU + 6.2), lipFrom = row.lipB - 0.7, lipTo = row.lipT + 0.5;
  const paintRows = (y0: number, y1: number): void => {
  for (let ty = y0; ty < y1; ty++) {
    const q0 = Math.floor(ty / Q), qf = ty / Q - q0;
    if (q0 !== latticeRow) {
      if (q0 === latticeRow + 1 && latticeRow >= 0) [above, below] = [below, above];
      else softRow(q0, above);
      softRow(q0 + 1, below);
      latticeRow = q0;
    }
    const gi = rowAt[ty];
    const i0 = Math.min(rows - 2, Math.floor(gi));
    const fi = gi - i0;
    // (counted from the back seam a way round is a little longer or shorter from row to row, and what is small is drawn out in streaks by it: a real skin counts from the middle of the face)
    const from = real ? 0.3 - lerp(SA[i0 * cols + midJ], SA[(i0 + 1) * cols + midJ], fi) : 0;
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
      const sa = lerp(sa0, sa1, fi) + from;
      // metres per texel: fine detail fades where the texture is stretched (back of the head)
      const span = Math.abs(wrap ? SA[a] - SA[a - 1] : SA[b] - SA[a]) * colsPerTexel[tx];
      const fine = 1 - ss(0.3, 0.85, span * 620);
      const mott = mottA(sa * 60, y * 60) * 0.6 + mottB(sa * 170, y * 170) * 0.4;
      const tone = 0.96 + 0.04 * (toon ? lerp(mott, 1, 0.4 + 0.6 * flat) : mott);
      let ink = 0;
      let r = skin.r * (tone + 0.02);
      let gC = skin.g * (tone - 0.03 * (1 - mott) * (1 - toon) - 0.03 * real);
      let bC = skin.b * (tone - 0.045 * (1 - mott) * (1 - toon));
      let h = 0.5;
      if (fine > 0.02 && fw > 0.01) h += 0.02 * fine * (pores(sa * 620, y * 620) - 0.6);
      let shine = 0, open = 0.3;
      if (real) {
        // blotches a finger wide, spots here and there, and the plates and pores of the skin itself
        const m2 = mottC(sa * 34 + 9, y * 34) - 0.5, spot = (1 - ss(0.1, 0.34, freckles(sa * 210, y * 210))) * ss(0.5, 0.75, mottA(sa * 45 + 30, y * 45));
        r *= 1 + real * 0.09 * m2;
        gC *= 1 + real * (0.19 * m2 - 0.09 * spot);
        bC *= 1 + real * (0.2 * m2 - 0.12 * spot);
        // where blood shows and where it does not: a yellower forehead, a redder nose and cheeks, a cooler mouth and jaw, lids like thin paper
        const zone = fw * real, red = zone * (0.55 * g2(axc - 0.04, 0.019, y - 0.075, 0.017) + 0.7 * g2(x, 0.013, y - yN - 0.008, 0.012) + 0.35 * g2(x, 0.018, y - 0.014, 0.013)) * (0.7 + 0.6 * tint1(sa * 75, y * 75));
        const gold = zone * g2(x, 0.05, y - ye - 0.05, 0.026), cool = zone * (0.6 * ss(0.062, 0.045, y) * (1 - ss(0.05, 0.07, axc)) + 0.4 * g2(ax - xc + 0.002, 0.016, y - ye + 0.011, 0.007)), lid = zone * g2(ax - xc, 0.017, y - ye - 0.006, 0.0085);
        r *= 1 + 0.03 * red - 0.035 * cool - 0.05 * lid;
        gC *= 1 - 0.13 * red + 0.012 * gold - 0.035 * cool - 0.12 * lid;
        bC *= 1 - 0.13 * red - 0.05 * gold + 0.02 * cool - 0.09 * lid;
        // small unevenness of every size, a mole here and there, fine red threads on the cheeks and the wings of the nose
        const m3 = tint2(sa * 300, y * 300) - 0.5, m4 = tint1(sa * 900 + 7, y * 900) - 0.5, big = mottB(sa * 11 + 23, y * 11), mole = (1 - ss(0.4, 1, moles(sa * 42 + 3, y * 42) / lerp(0.025, 0.085, big * big))) * ss(0.64, 0.66, mottA(sa * 5 + 57, y * 5)) * lerp(0.45, 1, tint1(sa * 23, y * 23)), thread = Math.max(0, 1 - Math.abs(veinA(sa * 420, y * 240) - 0.5) * 18) * red;
        const uneven = real * (0.085 * m3 + 0.06 * m4 * fine);
        r *= 1 + 0.7 * uneven - 0.45 * mole * fw * real;
        gC *= 1 + uneven - 0.62 * mole * fw * real - 0.1 * thread;
        bC *= 1 + 1.1 * uneven - 0.68 * mole * fw * real - 0.09 * thread;
        // how open the pores are (they are the shader's): wide on the nose and the cheeks beside it, hardly there elsewhere
        open = 0.22 + zone * (0.62 * g2(axc - 0.022, 0.017, y - 0.08, 0.02) + 0.7 * g2(x, 0.012, y - yN - 0.012, 0.02) + 0.25 * g2(x, 0.03, y - ye - 0.045, 0.02) + 0.3 * g2(x, 0.015, y - 0.015, 0.012)) * (1 - 0.35 * soft) - 0.12 * lid;
        h += real * (0.028 * m3 + 0.03 * (tint1(sa * 130, y * 130 + 9) - 0.5) + 0.1 * (tint2(sa * 560 + 3, y * 560) - 0.5));
        // oily down the middle of the forehead, on the nose and the chin
        shine = fw * (0.5 * g2(x, 0.03, y - ye - 0.045, 0.022) + 0.9 * g2(x, 0.011, y - yN - 0.012, 0.024) + 0.45 * g2(x, 0.012, y - 0.016, 0.01) + 0.4 * g2(axc - 0.04, 0.014, y - 0.093, 0.009));
      }
      if (fw > 0.01) {
        const kq = Math.floor(tx / Q), kf = tx / Q - kq;
        for (let c = 0, o = kq * 5; c < 5; c++, o++) soft4[c] = lerp(lerp(above[o], above[o + 5], kf), lerp(below[o], below[o + 5], kf), qf);
        // (the soft shading: read off the lattice)
        r *= soft4[0];
        gC *= soft4[1];
        bC *= soft4[2];
        // ---- lips ----
        const sM = x / wm;
        if (Math.abs(sM) < 1.08 && gi > lipFrom && gi < lipTo) {
          const edge = 1 - ss(0.9, 1.06, Math.abs(sM));
          const band = ss(row.lipB - 0.7, row.lipB + 1.1, gi) * (1 - ss(row.lipT - 0.6, row.lipT + 0.5, gi));
          const m = band * edge;
          if (m > 0) {
            const crease = creases(sa * (real ? 1250 : 3400), y * (real ? 60 : 120));
            const v = 0.86 + 0.2 * crease;
            // darker towards the line between the lips, lighter on the lower lip's belly
            const toLine = 1 - clamp((1 + Math.max(0, gi > row.lineM ? gi - row.lineU : row.lineL - gi)) / 3.2, 0, 1);
            // the upper lip faces down, so it is drawn in shadow; the lower one catches the light, on a cushion either side of its middle
            const belly = bell(((gi - lerp(row.lipB, row.lineL, 0.56)) / (0.24 * (row.lineL - row.lipB))) ** 2) * (bell(((Math.abs(sM) - 0.2) / 0.2) ** 2) + 0.25 * bell((sM / 0.5) ** 2));
            const k = v * (1 - 0.34 * toLine * toLine) * (gi > row.lineM ? 0.78 : 1.0) * (1 - 0.18 * ss(0.5, 1, Math.abs(sM))) * (1 + (0.16 + 0.2 * soft) * belly);
            // (a real lip is nearer the skin, and its border is soft)
            const kr = flat ? 1 : real ? lerp(k, 1.02 - 0.2 * toLine * toLine + 0.1 * (crease - 0.5), 0.7 * real) : k, mr = m * (1 - 0.3 * real);
            r = lerp(r, lr * kr * (1 + 0.1 * real), mr);
            gC = lerp(gC, lg * kr * (1 - 0.2 * real), mr);
            bC = lerp(bC, lb * kr * (1 - 0.1 * real), mr);
            if (real) (shine = lerp(shine, 0.7, m)), (open = lerp(open, 0.05, m));
            h += m * (0.16 * (crease - 0.5) + 0.05);
          }
          const line = ss(row.lineL - 0.4, row.lineL - 0.05, gi) * (1 - ss(row.lineU + 0.1, row.lineU + 0.45, gi)) * (1 - ss(0.93, 1, Math.abs(sM))) * (1 - 0.25 * bell(((Math.abs(sM) - 0.5) / 0.22) ** 2));
          if (line > 0) {
            r = lerp(r, lipC.r * 0.05, line);
            gC = lerp(gC, lipC.g * 0.015, line);
            bC = lerp(bC, lipC.b * 0.015, line);
            h -= 0.2 * line;
          }
          // ---- inside: teeth, the tongue, and the dark ----
          if (gi > row.lineL && gi < row.lineU && Math.abs(sM) < 1) {
            const as = Math.abs(sM), up = gi > row.lineM;
            // (how far along a tooth: 0 where it bites, 1 at the gum)
            const q = up ? (gi - row.bitU) / (row.gumU - row.bitU) : (row.bitL - gi) / (row.bitL - row.gumL);
            const wideT = up ? 0.0078 : 0.0056, n = ax / wideT, tone = (up ? 1 : 0.74) * (1 - 0.8 * (1 - 0.8 * flat) * ss(0.4, 0.95, as));
            // a row of teeth: rounded off where they bite, a thin line between one and the next, the gum over them
            const cut = 0.05 + 0.1 * (1 - flat) * Math.pow(Math.abs(fr(n) - 0.5) * 2, 4), tooth = ss(cut - 0.05, cut + 0.04, q) * (1 - (1 - flat) * ss(0.8, 0.9, q + 0.1 * Math.cos(TAU * fr(n)))), gum = (1 - flat) * ss(0.8, 0.9, q) * (1 - ss(1.1, 1.6, q)) * (1 - ss(0.45, 0.65, as));
            const gapT = (1 - flat) * (1 - ss(0.015, 0.07, Math.min(fr(n), 1 - fr(n)))) * (n > 0.5 || up ? 1 : 0.7), k = tone * (1 - 0.34 * gapT) * (1 - 0.3 * ss(0.35, 0.85, q));
            const back = (gi - row.bitL) / (row.lineM - row.bitL), tongue = back > 0 && back < 1 ? ss(0.12, 0.25, back) * (1 - ss(real ? 0.75 : 0.55, real ? 1 : 0.95, back)) * (1 - ss(0.42, 0.72, as)) * (1 - 0.3 * bell((sM / 0.05) ** 2)) : 0;
            r = lerp(lerp(lerp(0.022, real ? 0.36 : 0.3, tongue), 0.2 * tone, gum), 0.8 * k, tooth);
            gC = lerp(lerp(lerp(0.006, real ? 0.11 : 0.062, tongue), 0.045 * tone, gum), 0.755 * k, tooth);
            bC = lerp(lerp(lerp(0.007, real ? 0.1 : 0.06, tongue), 0.045 * tone, gum), 0.67 * k, tooth);
            if (real) (open = 0), (shine = 0.8), (h = 0);
          }
        }
        // ---- under the nose: its own shadow, with an edge where the tip turns in, and the dark of the nostrils ----
        const un = lerp(lerp(g.under[a], g.under[b], fj), lerp(g.under[c2], g.under[d2], fj), fi);
        const ho = lerp(lerp(g.hole[a], g.hole[b], fj), lerp(g.hole[c2], g.hole[d2], fj), fi);
        if (un > 0.02 || ho > 0.01) {
          // (what faces down, not the lower half of a wing; and deepest under the tip)
          const k = ss(0.5, 0.85, un) * (1 - 0.6 * Math.max(flat, 0.6 * tale)) * lerp(0.7, 1, noseK) * lerp(0.55, 1, bell((x / (0.0075 * noseW)) ** 2)), n = ss(0.03, 0.3, ho) * (1 - flat) * (1 - 0.35 * tale);
          r *= (1 - 0.22 * k) * (1 - 0.9 * n);
          gC *= (1 - 0.34 * k) * (1 - 0.95 * n);
          bC *= (1 - 0.36 * k) * (1 - 0.95 * n);
          h -= 0.12 * n;
        }
        // ---- eyes: pocket, lash line, lid crease ----
        const sE = (ax - xc) / w;
        if (flat) {
          // a cartoon's mouth is one line with a tick at either end, and its eye an egg with a line round it, heavier over the top
          if (Math.abs(sM) < 1.12 && Math.abs(y - yM) < 0.03 && (gi <= row.lineL + 0.2 || gi >= row.lineU - 0.2 || Math.abs(sM) > 0.99)) {
            const yl = lerp(Y[row.lineM * cols + j0], Y[row.lineM * cols + j1], fj), s1 = Math.min(1, Math.abs(sM) / 1.04), wd = 0.00125 * Math.pow(Math.max(0, 1 - s1 ** 6), 0.6);
            ink = Math.max(ink, 1 - ss(wd - 0.0002, wd + 0.0002, Math.abs(y - yl)));
          }
          // the nose is a ball with one line round its foot, up one side of it
          if (ax < 0.024 && y > yN - 0.012 && y < yN + 0.03) {
            const nX = 0.0128 * noseW, dn = Math.sqrt((x / nX) ** 2 + ((y - yN - 0.0085) / 0.0118) ** 2), an = Math.atan2(y - yN - 0.0085, x) / Math.PI;
            const v = an > 0.5 ? an - 2 : an, wd = 0.0011 * Math.sqrt(Math.max(0, Math.sin(Math.PI * clamp((v + 1.3) / 1.05, 0, 1))));
            if (wd > 0) ink = Math.max(ink, 1 - ss(wd - 0.0002, wd + 0.0002, Math.abs(dn - 1) * nX));
          }
          if (Math.abs(sE) < 1.3 && Math.abs(y - ye) < 0.05) {
            const [lo, up] = g.eye.lids(sE), over = y > ye, h = over ? g.eye.hu : g.eye.hl, e = Math.sqrt(sE * sE + ((y - ye) / h) ** 2);
            const d = (e - 1) * Math.min(w, h), wd = over ? 0.0006 + 0.0002 * ss(-0.3, 0.7, sE) : 0;
            if (e > 0.9 && (y > ye + up - 0.0002 || y < ye + lo + 0.0002 || Math.abs(sE) >= 1)) ink = Math.max(ink, 1 - ss(wd - 0.0002, wd + 0.0002, d));
          }
        }
        if (Math.abs(sE) < 1.45 && gi > eyeFrom && gi < eyeTo) {
          const inX = 1 - ss(0.94, 1.03, Math.abs(sE));
          const pocket = ss(row.lidL + 0.2, row.lidL + 0.75, gi) * (1 - ss(row.lidU - 0.75, row.lidU - 0.2, gi)) * inX;
          if (pocket > 0) {
            // (dark under the upper lid; along the lower one, and in the inner corner, it is the wet pink of the lid's own
            // rim, and behind that the white, or the ball seems to stop short of the lid beside the iris)
            const rim = Math.max(1 - ss(row.lidL + 1.1, row.lidL + 1.5, gi), 1 - ss(-0.97, -0.86, sE)) * (1 - 0.75 * lashes * ss(0.1, 0.8, sE));
            const eyeW = 1 - ss(row.lidL + 2, row.lidL + 2.6, gi);
            r = lerp(r, lerp(lerp(lerp(0.05, 0.42 * skin.r, bare), 0.42, eyeW), skin.r * lerp(0.52, 0.8, bare), rim), pocket);
            gC = lerp(gC, lerp(lerp(lerp(0.012, 0.2 * skin.g, bare), 0.39, eyeW), skin.g * lerp(0.3, 0.55, bare), rim), pocket);
            bC = lerp(bC, lerp(0.012 + 0.368 * eyeW, skin.b * lerp(0.3, 0.55, bare), rim), pocket);
            if (flat) (r = lerp(r, 0.012, pocket)), (gC = lerp(gC, 0.006, pocket)), (bC = lerp(bC, 0.004, pocket));
          }
          // the upper lid is one heavy brush line, thickest at the outer corner, where it runs on into a short wing
          const out = clamp(sE * 0.5 + 0.5, 0, 1.2), full = flat ? 0 : Math.max(lashes, 0.55 * tale);
          // (plain lashes: a thinner line that stops at the corner of the eye, and next to nothing along the lower lid)
          const lashU = bell(((gi - row.lidU - 0.3) / (full ? 0.7 + 0.6 * out : 0.46 + 0.2 * out)) ** 2) * (sE > 0 ? 1 - (full ? ss(1 + 0.0017 / w, 1 + 0.0058 / w, sE) : ss(0.96, 1.08, sE)) : 1 - ss(0.98, 1.1, -sE)) * (0.8 + 0.2 * out);
          const lashL = bell(((gi - row.lidL) / 0.46) ** 2) * inX * (full ? 0.1 + 0.42 * ss(-0.2, 0.8, sE) : 0.05 + 0.2 * ss(-0.2, 0.8, sE));
          // (hairs, not a brush line: they stand apart, and next to none grow below)
          const comb = real ? 1 - real * (0.3 + 0.45 * (1 - full) * hairs(sa * 5200, y * 300)) : 1;
          const lash = 1 - (1 - clamp(lashU * 1.25 * comb + lashL * (1 - 0.6 * real), 0, 1)) ** 3;
          const drawn = lash * (1 - 0.86 * bare) * (1 - flat);
          r = lerp(r, 0.009, drawn);
          gC = lerp(gC, 0.006, drawn);
          bC = lerp(bC, 0.006, drawn);
          // the rim of the lower lid is wet and light
          const wet = 0.5 * bell(((gi - row.lidL + 0.75) / 0.5) ** 2) * inX * (1 - 0.5 * full * ss(0, 0.8, sE));
          r *= 1 + 0.16 * wet;
          gC *= 1 + 0.06 * wet;
          bC *= 1 + 0.08 * wet;
          const crease = (1 - flat) * bell(((gi - row.crease) / 0.34) ** 2) * (1 - ss(0.55, 0.95, Math.abs(sE)));
          r *= 1 - 0.3 * crease;
          gC *= 1 - 0.38 * crease;
          bC *= 1 - 0.38 * crease;
          h -= 0.22 * crease;
        }
        // ---- brows: short hairs along an arch ----
        if (toon && face.brows !== 'none' && ax > 0.004 && ax < 0.066 && Math.abs(y - ye - 0.0205 - lift) < 0.0235) {
          // a brow is one shape, blunt at the nose and drawn out to a point
          const t = clamp((ax - (xc - 0.95 * w)) / (2.05 * w), 0, 1), arc = lerp(0.0065, 0.008, flat);
          const yb = ye + lerp(0.0215, 0.0195, flat) + lift + arc * Math.sin(Math.PI * Math.pow(t, 1.1)) - 0.0045 * t * t + 0.0012 * (1 - t) + tilt * 0.0052 * (0.45 - t);
          const th = lerp(0.0048, 0.0052, flat) * thick * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t - 0.3) / (t > 0.3 ? 0.7 : 0.31), t > 0.3 ? 1.7 : 3)), 0.6);
          const hair = hairs(sa * 1500 + y * 900 * (x > 0 ? 1 : -1), y * 300), m = ax < xc - 0.97 * w || ax > xc + 1.12 * w ? 0 : (1 - ss(th - 0.0005 - 0.0012 * tale * hair, th + 0.0003, Math.abs(y - yb))) * fw, k = lerp(0.42 + 0.3 * hair, 0.5, flat);
          r = lerp(r, brow.r * k, m), gC = lerp(gC, brow.g * k * 0.95, m), bC = lerp(bC, brow.b * k * 0.95, m);
        }
        brows: if (!toon && face.brows !== 'none' && ax > 0.004 && ax < 0.06 && Math.abs(y - ye - 0.0196 - lift) < 0.0215) {
          const t = clamp((ax - 0.0075) / 0.045, 0, 1);
          const yb = ye + 0.0196 + lift + (0.0052 + 0.0014 * soft) * Math.sin(Math.PI * Math.pow(t, 1.2)) * (1 - 0.35 * t) - 0.0028 * t * t + tilt * 0.0042 * (0.45 - t) - (tilt < 0 ? 0.001 : 0);
          const th = lerp(0.0062, 0.0014, Math.pow(t, 1.3)) * lerp(0.62, 1, ss(0, 0.22, t)) * thick;
          const dist = Math.abs(y - yb) / th;
          if (dist < 1.3) {
            // (it begins in single hairs, and is full a quarter of the way out)
            const body = (1 - ss(0.4, 1.2, dist)) * lerp(0.42, 1, ss(0, 0.26, t)) * (1 - ss(0.9, 1.0, t)) * ss(0.0045, 0.0105, ax);
            // hairs lean outwards: stretch the noise along a slanted direction
            const hair = hairs(sa * 2600 + y * 1500 * (x > 0 ? 1 : -1), y * 420);
            const m = (1 - (1 - clamp(body * (0.62 + 0.75 * hair) * (1 - 0.1 * t), 0, 1)) ** 2) * fw;
            if (bare) {
              // (hairs stand over it: what is under them is skin in their shade)
              const under = 0.42 * body * fw;
              r = lerp(r, brow.r * 0.8, under), gC = lerp(gC, brow.g * 0.8, under), bC = lerp(bC, brow.b * 0.8, under);
              break brows;
            }
            const one = real ? hairs(sa * 5200 + y * 3400 * (x > 0 ? 1 : -1), y * 700 + 50) : 0, mr = real ? m * lerp(1, 0.5 + 0.6 * ss(0.3, 0.7, one), real) : m, dye = 0.4 * real;
            r = lerp(r, brow.r * (0.34 + dye), mr);
            gC = lerp(gC, brow.g * (0.31 + dye), mr);
            bC = lerp(bC, brow.b * (0.31 + dye), mr);
            h += m * 0.2 * (hair - 0.3);
          }
        }
        // bags under the eyes and the fold from nose to mouth keep the skin from looking airbrushed
        const bag = soft4[3] * (1 - flat), fold = soft4[4] * (1 - flat);
        const age = (heavy ? 0.1 : 0.05) * bag + (heavy ? 0.1 : 0.06) * (1 - 0.5 * soft) * fold;
        r *= 1 - 0.7 * age;
        gC *= 1 - age;
        bC *= 1 - age;
        h -= 0.08 * fold + 0.05 * bag;

        // ---- ink: the face is drawn as well as modelled ----
        if (ax < 0.08 && y > 0.004 && y < ye + 0.055) {
        wob = (hand(sa * 70, y * 70) - 0.5) * 0.001;
        // cheekbone: a line from below the temple towards the mouth corner, with the side of the face in flat shadow
        const xl = (y > 0.056 ? 0.041 + (y - 0.056) * 0.46 : 0.041 - (0.056 - y) * 0.22) * wide;
        // (a hard face has it cut in with a line; on any other it is a soft turn of the cheek, or it reads as a scar)
        const hardEdge = heavy ? 0.003 : 0.009;
        const side = (1 - real) * (1 - toon) * (heavy ? 1 : 0.55 * (1 - 0.5 * soft)) * Math.min(1, hollow) * fw * ss(-hardEdge, hardEdge, ax - xl + wob) * (1 - ss(0.1, 0.104, y)) * ss(0.012, 0.03, y);
        r *= 1 - 0.1 * side;
        gC *= 1 - 0.16 * side;
        bC *= 1 - 0.16 * side;
        if (heavy) {
          ink = Math.max(ink, (aged ? 0.42 * (1 - 0.8 * soft) : 0.6) * stroke(ax - xl, 0.0008, y, 0.066, 0.099));
          // the fold from nose to mouth
          ink = Math.max(ink, (0.75 - 0.25 * soft) * stroke(ax - 0.0165 * noseW - (yN + 0.0063 - y) * 0.5, 0.001, y, yN - 0.0157, yN + 0.0043));
          // jaw hatching
          const hatch = fr((y + ax * 0.9) / 0.0052);
          if (!aged) ink = Math.max(ink, 0.45 * (1 - ss(0.07, 0.17, Math.abs(hatch - 0.5))) * ss(0.4, 0.75, g2(axc - 0.06, 0.008, y - 0.041, 0.013)));
          // frown ticks between the brows
          ink = Math.max(ink, (0.8 - 0.45 * soft) * stroke(ax - 0.0042 - (y - ye - 0.016) * 0.25, 0.0009, y, ye + 0.014, ye + 0.028));
          // one broken line across the forehead
          ink = Math.max(ink, (0.6 - 0.25 * soft) * stroke(y - ye - 0.045 - 0.002 * Math.cos(x * 60), 0.0009, x, -0.03, 0.024));
          // under the eyes
          ink = Math.max(ink, 0.7 * stroke(y - (ye - 0.0135) - 30 * (ax - xc) * (ax - xc), 0.0008, ax, xc - 0.011, xc + 0.011));
        }
        if (aged) {
          // old age: crow's feet fanning from the outer corner of the eye
          const x0 = xc + w + 0.0035;
          for (let q = -1; q <= 1; q++) ink = Math.max(ink, 0.75 * stroke(y - ye - 0.0012 - q * (0.003 + 0.42 * (ax - x0)), 0.0008, ax, x0, x0 + 0.0105 - 0.002 * Math.abs(q)));
          // bags: a second, lower arc under each eye
          ink = Math.max(ink, 0.45 * stroke(y - (ye - 0.0195) - 20 * (ax - xc) * (ax - xc), 0.0008, ax, xc - 0.012, xc + 0.013));
          // two long furrows across the forehead, above and below the broken one
          for (const [fy, seed] of [[0.036, 21], [0.055, 22]] as const)
            ink = Math.max(ink, (0.6 - 0.25 * soft) * stroke(y - ye - fy - 0.0016 * Math.cos(x * 55 + seed), 0.0009, x, -0.036, 0.036));
          // the fold that runs down from each corner of the mouth, and a crease in the cheek beside it
          ink = Math.max(ink, (0.45 - 0.2 * soft) * stroke(ax - wm - 0.0035 - (yM - y) * 0.22, 0.0007, y, yM - 0.017, yM - 0.001));
          ink = Math.max(ink, 0.4 * (1 - 0.7 * soft) * stroke(ax - 0.034 - (yN - y) * 0.3, 0.0009, y, yM - 0.006, yN + 0.004));
        }
        // the nose: on a hard face its shadow side is a line from the bridge down. (On any other the nose is told by its
        // own shade: a short stroke beside it floats on the cheek, and is a scratch.)
        const nl = (0.0064 + 0.0012 * Math.sin((y - yN - 0.009) * 60)) * noseW;
        if (heavy && !aged) ink = Math.max(ink, 0.5 * stroke(x - nl, 0.0008, y, yN + 0.012, ye - 0.008));
        // under the lower lip, and the chin
        if (heavy) ink = Math.max(ink, (0.6 - 0.45 * soft) * chinK * stroke(y - yM + 0.0172 - 14 * x * x, 0.0008, x, -0.0095, 0.0095));
        // outline the lips
        if (Math.abs(sM) < 1.08 && gi > lipFrom && gi < lipTo) {
          const edge = 1 - ss(0.9, 1.06, Math.abs(sM));
          const band = ss(row.lipB - 0.45, row.lipB + 0.5, gi) * (1 - ss(row.lipT - 0.5, row.lipT + 0.45, gi));
          const m = band * edge;
          // only the bow of the upper lip is outlined; the lower lip is told by the shadow under it
          if (gi > row.lineM && !toon) ink = Math.max(ink, 0.5 * ss(0.12, 0.4, m) * (1 - ss(0.5, 0.8, m)) * (1 - ss(0.3, 0.6, Math.abs(sM))));
        }
        ink *= fw;
        }
      }
      // ---- beard shadow: jaw, chin and upper lip, rising to the sideburns ----
      if (stub > 0) {
        const aa = Math.abs(lerp(ang[j0], ang[j1 === 0 ? j0 : j1], fj));
        const yTop = lerp(yN + 0.0003, 0.135, ss(38, 78, aa));
        let m = (1 - ss(yTop - 0.014, yTop, y)) * (1 - ss(84, 100, aa)) * ss(0.004, 0.02, y) * (1 - lerp(lerp(g.under[a], g.under[b], fj), lerp(g.under[c2], g.under[d2], fj), fi));
        const sM = x / wm;
        // not on the lips
        if (Math.abs(sM) < 1.05 && aa < 60) m *= 1 - ss(row.lipB - 0.5, row.lipB + 0.6, gi) * (1 - ss(row.lipT - 0.6, row.lipT + 0.5, gi));
        if (m > 0) {
          const dots = 1 - bristles(sa * 1500, y * 1500);
          const k = m * stub * (0.5 + 0.9 * dots);
          const grey = (brow.r + brow.g + brow.b) / 3;
          // (white stubble hardly shows)
          const kk = clamp(k * (1 - 0.75 * real * ss(0.12, 0.4, grey)), 0, 0.85);
          r = lerp(r, lerp(brow.r, grey, 0.4) * 0.5 + r * 0.22, kk);
          gC = lerp(gC, lerp(brow.g, grey, 0.4) * 0.5 + gC * 0.22, kk);
          bC = lerp(bC, lerp(brow.b, grey, 0.4) * 0.5 + bC * 0.24, kk);
          h += 0.1 * m * stub * (dots - 0.4);
        }
      }
      if (ink > 0) {
        // colours are mixed in linear light, where nine parts black to one of skin is still a mid grey: press harder
        const k = (1 - (1 - Math.min(1, ink)) ** 3) * (1 - 0.92 * Math.min(1, 1.7 * real));
        // (what the pen would draw is a furrow in the skin)
        h -= 0.13 * real * Math.min(1, ink);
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
      if (orm) (orm[o] = Math.round(255 * clamp(open, 0, 1))), (orm[o + 1] = Math.round(255 * clamp(1 - 0.3 * shine, 0.4, 1))), (orm[o + 2] = 0), (orm[o + 3] = 255);
    }
  }
  };
  return {
    rows: paintRows,
    finish() {
      const tex: FaceTextures = {
        map: finish(alb, S, true, 'face_albedo', SH),
        normalMap: finish(normalsFromHeight(hgt, S, SH, 5 * (S / 1024), true), S, false, 'face_normal', SH),
        ...(orm ? { roughnessMap: finish(orm, S, false, 'face_rough', SH) } : {}),
      };
      faceCache.unshift({ key, size: S, tex });
      for (const old of faceCache.splice(8)) {
        old.tex.map.dispose();
        old.tex.normalMap.dispose();
        old.tex.roughnessMap?.dispose();
      }
      return tex;
    },
  };
}

const eyeCache = new Map<string, DataTexture>();

/** A person's eye, as a lens and the light will have it (`eyed`): fibres that run in from a dark rim to a paler ring round the pupil, and a white that is none. */
function realEye(irisColor: string, rIris: number): DataTexture {
  const S = 512, data = new Uint8Array(S * S * 4), base = new Color(irisColor), hsl = { h: 0, s: 0, l: 0 };
  base.getHSL(hsl);
  // (a dyed colour is no iris: greyed, and in the range eyes have)
  // (and a brown one is brown: darker than its colour in a list, and as full)
  const brown = ss(0.02, 0.05, hsl.h) * (1 - ss(0.1, 0.14, hsl.h));
  base.setHSL(hsl.h, lerp(Math.min(0.42, hsl.s * 0.6), Math.min(0.62, hsl.s * 1.15), brown), clamp(hsl.l * lerp(0.95, 0.72, brown), 0.12, 0.42));
  const amber = new Color('#8a5a2c').lerp(base, 0.45), web = noiser(12), wide = noiser(8), fib = [noiser(9), noiser(10), noiser(13)], mott = noiser(17);
  const around = (n: (x: number, y: number) => number, a: number, f: number, y: number) => {
    // (round the ring and back to where it began)
    const u = (a / TAU + 0.5) * f, k = ss(0.9, 1, a / TAU + 0.5);
    return lerp(n(u + 40, y), n(u - f + 40, y), k);
  };
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const u = (x + 0.5) / S - 0.5, v = (y + 0.5) / S - 0.5, rad = Math.sqrt(u * u + v * v), a = Math.atan2(v, u), k = rad / rIris;
      // the white: warm and grey, redder and yellower toward its corners, a few veins coming in from there
      const e = ss(rIris * 1.1, 0.44, rad), bend = 1.6 * (wide(x / 34 + 9, y / 34) - 0.5);
      const v1 = Math.max(0, 1 - Math.abs(around(web, a, 26, rad * 9 + bend) - 0.5) * 22) * ss(0.25, 0.36, rad), v2 = Math.max(0, 1 - Math.abs(around(web, a, 58, 30 + rad * 26 + bend) - 0.5) * 14) * ss(0.23, 0.38, rad);
      const vein = Math.min(1, 0.55 * v1 + 0.28 * v2), blot = mott(x / 60, y / 60) - 0.5;
      let r = 0.47 - 0.07 * e + 0.03 * blot, g = 0.42 - 0.15 * e - 0.17 * vein, b = 0.385 - 0.15 * e - 0.16 * vein - 0.03 * blot;
      if (k < 1.16) {
        const f1 = around(fib[0], a, 70, k * 2.2 + 0.7 * bend), f2 = around(fib[1], a, 150, k * 3.4), f3 = around(fib[2], a, 22, k * 1.6 + 7);
        const thread = 0.5 * f1 + 0.32 * f2 + 0.18 * f3, pits = ss(0.62, 0.8, f3) * ss(0.45, 0.6, k) * (1 - ss(0.75, 0.95, k));
        // the paler, frayed ring a third of the way out, and the dark rim
        const ring = bell(((k - 0.5 - 0.07 * (f1 - 0.5)) / 0.075) ** 2), warm = (1 - ss(0.44, 0.72, k + 0.12 * (f3 - 0.5))) * 0.55, rim = ss(0.74, 1.0, k);
        const lit = (0.42 + 1.05 * thread * thread + 0.3 * ring) * (1 - 0.45 * pits) * (1 - 0.82 * rim);
        const ir = lerp(base.r, amber.r, warm) * lit, ig = lerp(base.g, amber.g, warm) * lit, ib = lerp(base.b, amber.b, warm) * lit;
        const pupil = 1 - ss(0.345, 0.385, k + 0.012 * (f1 - 0.5)), m = 1 - ss(0.93, 1.12, k);
        r = lerp(r, lerp(ir, 0.002, pupil), m), g = lerp(g, lerp(ig, 0.002, pupil), m), b = lerp(b, lerp(ib, 0.002, pupil), m);
      }
      // what the lids keep from it of the light from all round
      const shade = 1 - 0.62 * ss(0.02, 0.26, v) - 0.2 * ss(0.12, 0.3, -v), side = 1 - 0.4 * ss(0.24, 0.44, Math.abs(u));
      const o = (y * S + x) * 4;
      (data[o] = enc(r * shade * side)), (data[o + 1] = enc(g * shade * side)), (data[o + 2] = enc(b * shade * side)), (data[o + 3] = 255);
    }
  const t = finish(data, S, true, 'eye_albedo');
  t.wrapS = ClampToEdgeWrapping;
  return t;
}

/** A storybook's eye (`toon` 0.5), deep and warm with the light coming through it from below, or a cartoon's (1): a dark egg on white. Both have their glint painted in. */
function toonEye(irisColor: string, rIris: number, toon: number): DataTexture {
  const S = 256, data = new Uint8Array(S * S * 4), base = new Color(irisColor), flat = toon > 0.75, fib = noiser(9);
  if (flat) rIris *= 1.14;
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const u = (x + 0.5) / S - 0.5, v = (y + 0.5) / S - 0.5, rad = Math.sqrt(u * u + v * v), k = rad / rIris, soft = 1.5 / S / rIris, a = Math.atan2(v, u);
      let r = 0.9, g = 0.88, b = 0.85;
      // (the lid's shadow on the white)
      const lid = flat ? 0 : 0.42 * ss(0.02, 0.24, v) + 0.16 * ss(0.28, 0.46, Math.abs(u));
      (r *= 1 - 0.8 * lid), (g *= 1 - 0.95 * lid), (b *= 1 - lid);
      const m = 1 - ss(0.98 - soft, 0.98 + soft, k);
      if (m > 0) {
        const pupil = 1 - ss((flat ? 0.7 : 0.5) - soft, (flat ? 0.7 : 0.5) + soft, k), rim = flat ? 0 : ss(0.7, 0.96, k), up = v / rIris;
        const glow = flat ? 0.3 : (0.5 + 0.85 * ss(0.35, -0.75, up)) * (0.85 + 0.3 * fib(a * 9 + 20, k * 3)) * (1 - 0.8 * rim);
        const c = [base.r, base.g, base.b].map((q) => lerp(q * glow, 0.006, pupil));
        (r = lerp(r, c[0], m)), (g = lerp(g, c[1], m)), (b = lerp(b, c[2], m));
      }
      // the glint, up and to the character's right, and in a storybook a small one across from it
      const spot = (cx: number, cy: number, R: number) => 1 - ss(R - 0.09, R + 0.09, Math.hypot((u / rIris - cx) , v / rIris - cy));
      const glint = Math.max(spot(-0.32, 0.36, flat ? 0.2 : 0.21), flat ? 0 : 0.6 * spot(0.34, -0.36, 0.1));
      (r = lerp(r, 1, glint)), (g = lerp(g, 1, glint)), (b = lerp(b, 0.98, glint));
      const o = (y * S + x) * 4;
      (data[o] = enc(r)), (data[o + 1] = enc(g)), (data[o + 2] = enc(b)), (data[o + 3] = 255);
    }
  const t = finish(data, S, true, 'eye_albedo');
  t.wrapS = ClampToEdgeWrapping;
  return t;
}

/** A painted eye: sclera, iris fibres, limbal ring, pupil and a soft lid shadow. */
export function eyeTexture(irisColor: string, irisSize = 1, real = 0, toon = 0): DataTexture {
  // the iris against the eyeball, 1 to 1.3 (in steps, so that a crowd shares a few textures)
  const big = Math.round(clamp(irisSize - 1, 0, 0.3) * 10) / 10;
  const id = irisColor + '|' + big + '|' + real + (toon ? '|t' + toon : '');
  let t = eyeCache.get(id);
  if (t) return t;
  if (real > 0 || toon) {
    eyeCache.set(id, (t = toon ? toonEye(irisColor, irisRho(1 + big), toon) : realEye(irisColor, irisRho(1 + big))));
    return t;
  }
  const S = 128;
  const data = new Uint8Array(S * S * 4);
  const iris = new Color(irisColor), iris2 = iris.clone(), luma = 0.25 * iris.r + 0.65 * iris.g + 0.1 * iris.b, greyed = new Color(luma, luma, luma);
  // texture radius 0.5 ↔ the whole angle the texture spans (`eye.cap`); rho = (angle / cap)^0.6 / 2
  const rIris = Math.pow(IRIS_AT * (1 + big), 0.6) * 0.5;
  const rPupil = rIris * lerp(0.56, 0.46, real);
  const veined = noiser(8), web = noiser(12), fibA = noiser(9), fibB = noiser(10);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const u = (x + 0.5) / S - 0.5;
      const v = (y + 0.5) / S - 0.5;
      const rad = Math.sqrt(u * u + v * v);
      const angle = Math.atan2(v, u);
      // sclera: off-white, pinker and darker towards the corners, shaded under the upper lid
      const edge = ss(rIris, 0.4, rad);
      const veins = veined(x / 3 + 40, y / 7) * edge;
      let r = 0.54 - 0.45 * edge;
      let g = 0.52 - 0.45 * edge - 0.02 * veins;
      let b = 0.51 - 0.44 * edge - 0.02 * veins;
      if (real) {
        // the white is a warm grey with a few fine veins, and goes on round the ball
        const e2 = ss(rIris, 0.46, rad), vein = Math.max(0, 1 - Math.abs(web(angle * 7 + 60, rad * 22 + 1.5 * veined(x / 9, y / 9)) - 0.5) * 16) * ss(rIris * 1.15, 0.4, rad);
        r = lerp(r, 0.62 - 0.2 * e2, real);
        g = lerp(g, 0.58 - 0.26 * e2 - 0.13 * vein, real);
        b = lerp(b, 0.545 - 0.25 * e2 - 0.13 * vein, real);
      }
      const k = rad / rIris;
      if (k < 1.08) {
        const fib = fibA(angle * 9 + 20, k * 3) * 0.6 + fibB(angle * 23 + 5, k * 6) * 0.4;
        const ring = ss(lerp(0.6, 0.78, real), lerp(0.94, 1.04, real), k) * lerp(1, 0.8, real);
        const inner = 1 - ss(0.44, 0.7, k);
        // (dye-bright in a drawing; in a real eye the colour is greyed, and deep)
        if (real) iris2.copy(iris).lerp(greyed, 0.42 * real).multiplyScalar(1 - 0.3 * real);
        let ir = iris2.r * (0.55 + 0.6 * fib) * (1 - 0.94 * ring) * (1 + 0.3 * inner);
        let ig = iris2.g * (0.55 + 0.6 * fib) * (1 - 0.94 * ring) * (1 + 0.26 * inner);
        let ib = iris2.b * (0.55 + 0.6 * fib) * (1 - 0.94 * ring) * (1 + 0.14 * inner);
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
      const shade = 1 - lerp(0.62, 0.5, real) * ss(-0.03, 0.2, v) * ss(0.02, 0.2, rad + 0.1);
      // a small painted catch-light, up and to one side of the pupil
      const cl = 0.85 * (1 - real) * Math.exp(-((((u - rIris * 0.4) ** 2 + (v - rIris * 0.4) ** 2) / (rIris * 0.2) ** 2) ** 2));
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

/**
 * Where an ear is on this head, for the ear and for what hangs in it: `O` its middle on the skull, `up` along it,
 * `out` the way its face looks (out and a little forward) and `back` towards its rim, `es` its size in metres per unit
 * of the ear's own outline, and `U` the same for an ear of the usual size on this head (what is made in one size for
 * every ear is as big as that).
 */
export const earFrame = (c: Ctx, sgn: number): EarFrame => earOn(c.t.head, c.d, c.rig.params.earSize, sgn);
export { LOBE };

/** A sculpted ear: helix rim, antihelix, concha bowl, tragus and lobe. */
export function drawEar(c: Ctx, sgn: number): void {
  const head = c.t.head;
  const P0 = c.rig.params;
  const U = c.d.hh / HH;
  const point = P0.earPoint;
  const hd = c.rigid('Head');
  const { O, up: eUp, out: eOut, back: eBack, es } = earFrame(c, sgn);
  const nr = Math.max(8, Math.round((c.combed ? 28 : 15) * c.detail));
  const nb = Math.max(4, Math.round(5 * c.detail));
  const rowsN = nr + nb + 1;
  const ni = Math.round(nr * 0.45);
  const colsN = Math.max(20, Math.round((c.combed ? 64 : 34) * c.detail));
  const EP = new Float32Array(rowsN * colsN * 3);
  const EH = new Float32Array(rowsN * colsN * 3);
  const q = new Vector3();
  const bump = (x: number, w: number) => Math.exp(-(x * x) / (w * w));
  // nothing of an ear's face goes in through the side of the head: where the bowl would, its floor is the skull
  const clear = (o: Vector3) => {
    const t = head.tOf(o.y);
    head.surf(t, Math.PI / 2, _p, _n);
    const zf = _p.z;
    head.surf(t, -Math.PI / 2, _p, _n);
    const cz = (zf + _p.z) / 2, at = Math.atan2(o.z - cz, o.x);
    let th = at;
    for (let n = 0; n < 3; n++) {
      head.surf(t, th, _p, _n);
      const off = at - Math.atan2(_p.z - cz, _p.x);
      th += off > Math.PI ? off - TAU : off < -Math.PI ? off + TAU : off;
    }
    head.surf(t, th, _p, _n);
    // (softly: where the ear comes down onto the head there is no edge)
    const ro = hyp(o.x, o.z - cz), rs = hyp(_p.x, _p.z - cz) + (c.combed ? 0.0016 : 0.0004) * U, k = 0.0024 * U, hk = Math.max(0, k - Math.abs(ro - rs)) / k;
    const r = Math.max(ro, rs) + 0.25 * hk * hk * k;
    o.set((o.x * r) / ro, o.y, cz + ((o.z - cz) * r) / ro);
  };
  // A person's ear, by the way out from the bowl (0 to 1) and the angle round it: the rim is a roll with a groove under it,
  // that starts as a ridge inside the bowl over the canal (the crus) and runs out down the back; inside it a second fold
  // stands up from the lobe and parts in two legs over the top, with a hollow between them; the bowl is deep, and a flap
  // and a knob stand over it before and below.
  const real = c.combed;
  const realFront = (v: number, deg: number, helix: number, lobe: number, attach: number): number => {
    let h = 0.0005;
    const bowl = 0.5 + 0.1 * bump(deg - 95, 60) - 0.12 * bump(deg + 75, 40) - 0.12 * bump(deg - 200, 45);
    h -= 0.0105 * Math.pow(Math.max(0, 1 - (v / bowl) ** 2), 0.8) * (1 - 0.55 * lobe * ss(0, 0.3, v));
    // the second fold and its two legs
    const body = ss(-72, -40, deg) * (1 - ss(48, 78, deg)), up = ss(45, 72, deg) * (1 - ss(108, 128, deg)), low = ss(60, 85, deg) * (1 - ss(138, 162, deg));
    h += 0.0052 * bump(v - lerp(0.6, 0.66, ss(0, 60, deg)), 0.1) * body;
    h += 0.0034 * bump(v - lerp(0.68, 0.74, ss(50, 120, deg)), 0.075) * up + 0.0044 * bump(v - lerp(0.62, 0.55, ss(60, 140, deg)), 0.065) * low;
    // the groove under the rim, and the rim, thickest over the top
    h -= 0.003 * bump(v - 0.81, 0.06) * helix;
    h += (0.0046 + 0.0014 * bump(deg - 95, 50)) * helix * ss(0.83, 0.93, v) * (1 - 0.35 * ss(0.96, 1, v));
    // where the rim begins: a ridge back into the bowl
    h += 0.0052 * bump(deg - (168 - 26 * (0.75 - v)), 13) * ss(0.12, 0.45, v) * (1 - ss(0.86, 1, v));
    // the flap before the canal and the knob over the lobe, with a notch between
    h += 0.0078 * bump(v - 0.56, 0.19) * bump(deg - 200, 27);
    h += 0.0046 * bump(v - 0.53, 0.12) * bump(deg + 64, 17);
    h += 0.0026 * lobe * Math.sin(Math.PI * Math.min(1, v * 1.05)) * ss(0.45, 0.75, v);
    return lerp(h, -0.004, attach * ss(0.62, 0.95, v));
  };
  // the bowl of the ear sits forward of and a little below the middle of the outline
  const CA = -0.0015, CB = -0.002;
  for (let j = 0; j < colsN; j++) {
    const ph = (j / colsN) * TAU; // 0 = rear, 90° = top, 180° = front (attached), 270° = lobe
    const cs = Math.cos(ph), sn = Math.sin(ph);
    const deg = ph / DEG > 270 ? ph / DEG - 360 : ph / DEG; // -90 … 270
    // outline: a rounded oblong, widest behind and above the middle, with a smaller round lobe
    // (squarer below, so the lobe ends in a round, not a point)
    const sq = sn < 0 ? (real ? 0.78 : 0.55) : 0.85;
    const ce = Math.sign(cs) * Math.pow(Math.abs(cs), sq);
    const se = Math.sign(sn) * Math.pow(Math.abs(sn), sq);
    const a0 = (ce > 0 ? lerp(real ? 0.0135 : 0.0098, 0.0204, ss(-0.9, 0.35, se)) : lerp(real ? 0.0108 : 0.0086, 0.0116, ss(-0.9, 0.4, se))) * ce + 0.0028 + 0.002 * Math.max(0, se);
    const b0 = (se > 0 ? 0.031 : 0.0285) * se;
    // where things are round the ear
    const helix = ss(-75, -35, deg) * (1 - ss(150, 185, deg));
    const lobe = ss(-0.45, -0.8, sn);
    const attach = real ? ss(125, 160, deg) * (1 - ss(228, 262, deg)) : ss(135, 175, deg) * (1 - ss(215, 250, deg));
    const anti = ss(-70, -25, deg) * (1 - ss(118, 158, deg));
    // (over the top the inner ridge parts in two legs with a hollow between: taken broadly, it spreads and flattens there)
    const over = ss(40, 100, deg);
    const front = (v: number): number => {
      if (real) return realFront(v, deg, helix, lobe, attach);
      let h = 0.001;
      // concha: a round bowl, shallower toward the lobe (but one depth in the middle, where every line of the ear's net meets)
      h -= 0.0075 * Math.pow(Math.max(0, 1 - (v / 0.54) * (v / 0.54)), 1.5) * (1 - 0.7 * lobe * ss(0, 0.3, v));
      // antihelix: the inner ridge, then the groove between it and the rim
      // (kept broad and low: fine relief turns into speckle under the ink lines)
      h += 0.003 * (1 - 0.4 * over) * bump(v - lerp(0.56, 0.62, over), lerp(0.13, 0.19, over)) * anti;
      h -= 0.0012 * bump(v - 0.77, 0.07) * helix;
      // helix: the rolled rim, from above the ear canal round the top and down the back
      h += 0.0038 * helix * ss(0.8, 0.92, v) * (1 - 0.5 * ss(0.95, 1, v));
      // tragus: the flap in front of the canal, and the small one that faces it over the lobe: soft, both of them
      h += 0.0028 * bump(v - 0.45, 0.24) * bump(deg - 185, 28);
      h += 0.0018 * bump(v - 0.5, 0.17) * bump(deg + 62, 24);
      // the lobe is a plain soft pad
      h += 0.0012 * lobe * Math.sin(Math.PI * v);
      // the front edge runs into the cheek (down to the skull: `clear` stops it there)
      return lerp(h, -0.004, attach * ss(0.68, 1, v));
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
      q.copy(O).addScaledVector(eBack, a * es).addScaledVector(eUp, b * es).addScaledVector(eOut, (h * (real && c.hoodUp ? 0.6 : 1) + (real && !c.hoodUp ? 0.0034 * (1 - attach * ss(0.6, 1, v)) : 0)) * es);
      if (frontFace) clear(q);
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
