import { Vector3 } from 'three';
import { BONE_NAMES, BoneName, FINGERS, FingerName, PHALANGES, Skin, skinRamp } from './bones';
import { BodyParams, resolveBody } from './params';
import { Tube, TubeKeyDef } from './tube';
import { Bust, makeBust } from './bust';
import { Cheeks, makeCheeks, seatRelief } from './seat';
import { earOn, pierced } from './ear';
import { lerp, saturate, smoothstep } from './math';
import { smin } from './solid';
import { armRelief, legRelief, trunkRelief } from '../body/muscle';
import { BONE_INDEX } from './bones';

export type TubeName = 'torso' | 'neck' | 'head' | 'armL' | 'armR' | 'handL' | 'handR' | 'legL' | 'legR' | 'footL' | 'footR';

/** Measurements in reference space (the character before the height scale). */
export interface Dims {
  hipY: number;
  spineY: number;
  chestY: number;
  shoulderY: number;
  neckY: number;
  headY: number;
  chinY: number;
  crownY: number;
  /** Head height (chin to crown) and head scale. */
  hh: number;
  hs: number;
  /** Forward offset of the head centre line. */
  headZ: number;
  hipX: number;
  shX: number;
  elbowX: number;
  wristX: number;
  handLen: number;
  legU: number;
  legL: number;
  ankleY: number;
  toesZ: number;
  footLen: number;
}

export interface Rig {
  params: BodyParams;
  /** Reference space → world scale, so that the crown sits at params.height. */
  K: number;
  dims: Dims;
  /** Rest joint positions in reference space (model space, not parent-relative). */
  joints: Record<BoneName, Vector3>;
  tubes: Record<TubeName, Tube>;
  /** The shape of the bust on the torso, where there is one. */
  bust: Bust | null;
  /** The cheeks of a full seat, where the Seat slider is over 1. */
  cheeks: Cheeks | null;
  /** Left-hand finger layout in reference space (mirror x for the right hand). */
  fingers: Record<FingerName, FingerLayout>;
}

export interface FingerLayout {
  /** Knuckle (first joint) position. */
  base: Vector3;
  /** Unit direction the straight finger points in. */
  dir: Vector3;
  /** Bone lengths: proximal, intermediate, distal (to the fingertip). */
  len: [number, number, number];
  radius: number;
}

/** Life-size left hand, relative to the wrist: [base, direction, lengths, radius]. */
const HAND: Record<FingerName, [[number, number, number], [number, number, number], [number, number, number], number]> = {
  Thumb: [[0.022, -0.006, 0.026], [0.72, -0.22, 0.66], [0.04, 0.031, 0.027], 0.0115],
  Index: [[0.088, -0.001, 0.0265], [Math.cos(0.07), 0, Math.sin(0.07)], [0.04, 0.024, 0.022], 0.0086],
  Middle: [[0.091, 0, 0.0065], [1, 0, 0], [0.044, 0.028, 0.023], 0.0088],
  Ring: [[0.087, -0.001, -0.0125], [Math.cos(-0.07), 0, Math.sin(-0.07)], [0.041, 0.026, 0.022], 0.0082],
  Little: [[0.079, -0.003, -0.03], [Math.cos(-0.16), 0, Math.sin(-0.16)], [0.032, 0.019, 0.02], 0.0072],
};

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
const NY = new Vector3(0, -1, 0);

/** Blend through three bones along a station axis. */
function chain3(a: BoneName, b: BoneName, c: BoneName, w1: (s: number) => number, w2: (s: number) => number) {
  const ia = BONE_INDEX[a];
  const ib = BONE_INDEX[b];
  const ic = BONE_INDEX[c];
  return (s: number, out: Skin): Skin => {
    const p = w1(s);
    const q = w2(s);
    out.fill(0);
    out[ia] += 1 - p;
    out[ib] += p * (1 - q);
    out[ic] += p * q;
    return out;
  };
}

/**
 * A person's skull, ring for ring what `SKULL` is of the comic's: measured (the averages of grown men; the sliders make
 * the rest of it), where the comic's is a fifth too wide and too deep for the face it carries. In the same units.
 */
const REAL_SKULL: [number, number, number, number, number, number, number][] = [
  [0.013, 0.067, 0.047, 0.0165, 0.057, 2.0, 2.0],
  [0.031, 0.0755, 0.036, 0.0235, 0.054, 2.0, 2.3],
  [0.0615, 0.0805, 0.022, 0.0315, 0.038, 2.02, 2.8],
  [0.1175, 0.085, 0.0, 0.0425, 0.012, 2.1, 2.5],
  [0.179, 0.0885, -0.022, 0.0495, 0.0, 2.2, 2.25],
  [0.2509, 0.0895, -0.047, 0.0548, -0.006, 2.25, 2.15],
  [0.3432, 0.089, -0.063, 0.0592, -0.008, 2.3, 2.15],
  [0.4459, 0.0885, -0.079, 0.0625, -0.008, 2.4, 2.04],
  [0.5485, 0.0905, -0.0865, 0.0655, -0.01, 2.4, 2.06],
  [0.6499, 0.0885, -0.088, 0.0682, -0.014, 2.35, 2.08],
  [0.7502, 0.081, -0.082, 0.0635, -0.016, 2.12, 2.06],
  [0.8253, 0.066, -0.068, 0.0512, -0.017, 2.05, 2.04],
  [0.8754, 0.047, -0.051, 0.0365, -0.018, 2.02, 2.02],
  [0.9047, 0.024, -0.034, 0.0208, -0.019, 2, 2],
];
/** Its height: over the brow it is a sixth lower, so that the eyes are half-way up the head. */
const REAL_CROWN = 0.917, BROW_AT = 0.5536;

/** The skeleton and the surfaces of a body. `real`: 0..1, how far its head is a person's and not the comic's (`Style.shape`). */
export function buildRig(input?: Partial<BodyParams>, real = 0): Rig {
  // (whose sliders may go how far is the character's business: a rig takes a caricature's as well)
  const P = resolveBody(input, undefined, true);
  const { bust, belly } = P;
  // The house style is heroic comic-book anatomy: at the neutral sliders the
  // figure already has broad shoulders, a deep chest, a tight waist, long legs
  // and oversized hands, forearms, calves and feet. The sliders work on top.
  const sh = P.shoulders * 1.17;
  const ch = P.chest * 1.1;
  const wa = P.waist * 0.93;
  const hi = P.hips * 0.94;
  const LEG = P.legLength * 1.05;
  const mix = lerp;

  // ---- vertical layout (reference metres) --------------------------------
  const ankleY = 0.08;
  const legU = 0.43 * LEG;
  const legL = 0.41 * LEG;
  const hipY = ankleY + legL + legU;
  const spineY = hipY + 0.16;
  const chestY = hipY + 0.3;
  const shoulderY = hipY + 0.47;
  const neckY = hipY + 0.545;
  // life-size head: about 7.5 heads tall at the default proportions
  const hs = P.headSize * 1.09;
  const headY = neckY + 0.07 * P.neckLength;
  const chinY = headY - 0.03 * hs;
  const hh = 0.25 * hs;
  const squat = lerp(1, (REAL_CROWN - BROW_AT) / (1 - BROW_AT), real), up = (f: number) => (f > BROW_AT ? BROW_AT + (f - BROW_AT) * squat : f);
  const crownY = chinY + up(1) * hh;
  const headZ = 0.018;
  const K = P.height / crownY;

  // ---- horizontal layout ---------------------------------------------------
  const hipX = 0.09 * Math.pow(hi, 0.8);
  const shX = 0.185 * sh;
  const AL = P.armLength;
  const elbowX = shX + 0.27 * AL;
  const wristX = shX + 0.52 * AL;
  const hd = P.hands * 1.27;
  const handLen = 0.172 * hd;
  const ft = P.feet * 1.2;
  const toesZ = 0.11 * ft;
  const footLen = 0.272 * ft;

  const dims: Dims = { hipY, spineY, chestY, shoulderY, neckY, headY, chinY, crownY, hh, hs, headZ, hipX, shX, elbowX, wristX, handLen, legU, legL, ankleY, toesZ, footLen };

  // ---- joints ---------------------------------------------------------------
  const J = {} as Record<BoneName, Vector3>;
  const set = (n: BoneName, x: number, y: number, z: number) => (J[n] = new Vector3(x, y, z));
  set('Root', 0, 0, 0);
  set('Hips', 0, hipY + 0.04, 0);
  set('Spine', 0, spineY, 0);
  set('Chest', 0, chestY, 0);
  set('Neck', 0, neckY, 0);
  set('Head', 0, headY, headZ * 0.5);
  for (const side of [1, -1]) {
    const L = (n: string) => ((side > 0 ? 'Left' : 'Right') + n) as BoneName;
    set(L('Shoulder'), 0.035 * side, shoulderY + 0.01, 0);
    set(L('UpperArm'), shX * side, shoulderY, 0);
    for (const n of ['Deltoid', 'ArmTwist']) set(L(n), shX * side, shoulderY, 0);
    set(L('LowerArm'), elbowX * side, shoulderY, 0);
    set(L('Hand'), wristX * side, shoulderY, 0);
    set(L('UpperLeg'), hipX * side, hipY, 0);
    set(L('LowerLeg'), hipX * side, hipY - legU, 0);
    set(L('Foot'), hipX * side, ankleY, 0);
    set(L('Toes'), hipX * side, 0.02, toesZ);
  }
  const fingers = {} as Record<FingerName, FingerLayout>;
  for (const f of FINGERS) {
    const [b, dr, ln, r] = HAND[f];
    const base = new Vector3(wristX + b[0] * hd, shoulderY + b[1] * hd, b[2] * hd);
    const dir = new Vector3(dr[0], dr[1], dr[2]).normalize();
    const len: [number, number, number] = [ln[0] * hd, ln[1] * hd, ln[2] * hd];
    fingers[f] = { base, dir, len, radius: r * hd };
    let at = 0;
    PHALANGES.forEach((seg, i) => {
      for (const side of [1, -1]) {
        const p = base.clone().addScaledVector(dir, at);
        set(((side > 0 ? 'Left' : 'Right') + f + seg) as BoneName, p.x * side, p.y, p.z);
      }
      at += len[i];
    });
  }
  set('Cape1', 0, shoulderY + 0.02, -0.12);
  set('Cape2', 0, shoulderY - 0.2, -0.12);
  set('Cape3', 0, shoulderY - 0.42, -0.12);
  set('Cape4', 0, shoulderY - 0.64, -0.12);
  // the joints of what a hand moves on the body (HELPER_BONES): where a scabbard hangs from the belt, the thigh's own
  // axis, which a coat's front goes round to the back (a hinge on the side seam stands it out like a door; 4 mm off
  // the axis lands it that much proud of the coat's back), the side of the chest its front opens about, and the
  // middle of the back a blade carried there turns on
  for (const side of [1, -1]) {
    const L = (n: string) => ((side > 0 ? 'Left' : 'Right') + n) as BoneName;
    set(L('HipGear'), (0.172 * hi + 0.02) * side, hipY - 0.01, 0.045);
    set(L('Skirt'), (hipX + 0.004) * side, hipY, -0.004);
    set(L('Lapel'), shX * 0.95 * side, shoulderY - 0.16, 0.02);
  }
  set('BackGear', 0, shoulderY - 0.1, -0.11);
  // a hem hangs from the knee (CLOTH_BONES)
  for (const side of [1, -1]) set(side > 0 ? 'LeftHem' : 'RightHem', hipX * side, hipY - legU, 0);
  // and comes down on a lifted thigh (LAP_BONES): the knee's own fold at the knee, the rest about the hip joint
  for (const side of [1, -1]) {
    const L = (n: string) => ((side > 0 ? 'Left' : 'Right') + n) as BoneName;
    for (const n of ['Bend', 'Fall']) set(L(n), hipX * side, hipY - legU, 0);
    for (const n of ['Lap', 'BendLap', 'Drape']) set(L(n), hipX * side, hipY, 0);
  }

  // ---- torso ---------------------------------------------------------------
  const neckTop = headY + 0.045 * hs;
  const nbY = shoulderY + 0.112;
  const nmY = Math.max(nbY + 0.012, (neckY + headY) / 2);
  const nk = Math.pow(hs, 0.5);
  // a slight jaw and a slight build carry a slimmer neck
  // (a narrow or gaunt face sits on a thinner neck, or the neck would stand out beside the jaw)
  const nw = 1.06 * lerp(1, Math.min(P.jaw, 1.15), 0.5) * (1 - 0.17 * Math.min(1, bust * 2)) * lerp(0.86, 1, saturate((P.arms - 0.65) / 0.35)) * lerp(1, Math.min(1, P.faceWidth), 0.8) * (1 + 0.2 * Math.min(0, P.cheeks - 1));
  const hipW = 0.172 * hi;
  const seat = P.seat, hz = Math.pow(hi, 0.6);
  // over the top of the slider the cheeks stand out as balls of their own (`makeCheeks`), and the trunk behind them
  // stays back: it is the valley between the two, tucks in under them, and fills out over them, where they run into the back
  const ball = Math.min(1, Math.max(0, seat - 1) / 0.6), firm = Math.min(seat, 1);
  // the underside of the trunk is the top of the thighs: it goes some of the way with the legs, or the seat is a
  // shelf over thin ones, and between the fronts of thick ones there is a pit over the fork
  const under = Math.pow(P.legs, 0.3);
  const k = (s: number, c: [number, number, number], r: TubeKeyDef['r'], e = 2, eb?: number): TubeKeyDef => ({ s, c, r, e, eb });
  // A muscle stands no further out of the joint it runs into than its length carries (metres a metre): a thick limb,
  // a short one most of all, is else a string of balls with a crease round every joint. (clear of the default)
  const swell = (r: number, joint: number, len: number, most = 0.27) => Math.min(r, joint + most * len);
  const sym = (rx: number, zf: number, zb: number): [number, number, number, number] => [rx, rx, zf, zb];
  const wc = mix(wa, ch, 0.65);
  // A chest is no wider than the shoulders it hangs from: what a big one has over that goes forward and back, or its
  // sides stand out under the arms as wings. (the ribs under it keep inside it, and the limits are clear of the default)
  const chestW = smin(0.166 * ch * mix(1, sh, 0.4), shX + 0.02, 0.04);
  const ribW = smin(0.15 * wc, chestW - 0.008, 0.02);
  const torso = new Tube(
    'torso',
    Y,
    X,
    Z,
    [
      // the trunk ends in a wedge that runs down between the thighs and fills the fork of them in front: the crotch is
      // its point, a little under the fold of the seat and forward of the hip joints
      k(hipY - 0.12, [0, hipY - 0.12, 0.022], 0),
      k(hipY - 0.105, [0, hipY - 0.105, 0.02], [0.37 * hipX, 0.37 * hipX, 0.043 * under * under, 0.026]),
      // the seat: fullest a little under the hip joints, and turning under sharply, so it stands over the back of the
      // thighs and there is a fold beneath it (squarer behind than in front: two cheeks, not one round)
      k(hipY - 0.09, [0, hipY - 0.09, 0], sym(0.122 * hi, 0.072 * under, (0.092 + 0.024 * firm - 0.012 * ball) * hz * under), 2.2, 2.4),
      k(hipY - 0.045, [0, hipY - 0.045, 0], sym(0.155 * hi, 0.092, (0.104 + 0.031 * firm + 0.006 * ball) * hz * Math.sqrt(under)), 2.25, 2.5),
      k(hipY, [0, hipY, 0], sym(hipW, 0.098 + 0.03 * belly, (0.104 + 0.02 * seat + 0.01 * ball) * hz), 2.3, 2.5),
      // (over wide hips the flank is fuller, so they flare from the waist in a curve and not to a corner at the joint)
      k(hipY + 0.075, [0, hipY + 0.075, 0], sym(0.158 * mix(hi, wa, 0.45 - 0.375 * Math.max(0, hi - 0.94)), 0.1 * mix(1, wa, 0.5) + 0.06 * belly, 0.104 * mix(1, wa, 0.4)), 2.3),
      k(spineY, [0, spineY, 0], sym(0.142 * wa, 0.092 * wa + 0.075 * belly, 0.08 * Math.pow(wa, 0.7)), 2.25),
      k(chestY - 0.02, [0, chestY - 0.02, 0], sym(ribW, 0.102 * wc + 0.04 * belly, 0.096 * Math.pow(ch, 0.5)), 2.35),
      k(hipY + 0.39, [0, hipY + 0.39, 0], sym(chestW, 0.116 * ch + 0.008, 0.106 * Math.pow(ch, 0.7)), 2.85),
      k(shoulderY + 0.002, [0, shoulderY + 0.002, 0], sym(smin(0.168 * sh * mix(1, ch, 0.3), shX + 0.006, 0.018), 0.104 * Math.pow(ch, 0.5), 0.096), 2.8),
      // the shoulder girdle, then the trapezius sloping up to the neck
      k(shoulderY + 0.04, [0, shoulderY + 0.04, 0], sym(0.158 * sh * mix(1, ch, 0.2), 0.075 * Math.pow(ch, 0.4), 0.082), 2.2),
      k(shoulderY + 0.058, [0, shoulderY + 0.058, -0.003], sym(0.129 * mix(1, sh, 0.8), 0.063, 0.078), 2.1),
      k(shoulderY + 0.076, [0, shoulderY + 0.076, -0.005], sym(0.099 * mix(1, sh, 0.5), 0.056, 0.073), 2.05),
      k(shoulderY + 0.093, [0, shoulderY + 0.093, -0.007], sym(lerp(0.058 * nw, 0.083, 0.75), 0.0525, 0.0705), 2),
      // the torso runs on through the neck, so there is no seam at the collar
      // (the slope of the shoulders eases into the column of the neck: a shelf here is a line right round the throat)
      // (the slope gives out by degrees over three rings: a ring where it stops is a dent in the side of the neck)
      k(nbY, [0, nbY, -0.008], sym(0.0635 * nw, 0.0492, 0.069), 2),
      k(nmY, [0, nmY, -0.008], sym(0.0582 * nw, 0.0465, 0.0683), 2),
      k(nmY + 0.24 * (neckTop - nmY), [0, nmY + 0.24 * (neckTop - nmY), -0.0085], sym(lerp(0.0552 * nw, 0.057 * nk * lerp(1, nw, 0.8), 0.25), lerp(0.0448, 0.0495, real), 0.068), 2),
      // (a person's skull stands out less behind than the comic's: the neck goes in under it, or it would run on up past it)
      k(neckTop, [0, neckTop, -0.011], sym(lerp(0.057, 0.053, real) * nk * lerp(1, nw, 0.8), lerp(0.04, 0.0535, real) * nk, lerp(0.07, 0.058, real) * nk), 2),
      // carries on up inside the skull, so the nape has no ledge
      k(chinY + 0.46 * hh, [0, chinY + 0.46 * hh, 0], sym(lerp(0.062, 0.047, real) * nk * lerp(1, nw, 0.5), lerp(0.04, 0.0535, real) * nk, lerp(0.076, 0.056, real) * nk), 2),
    ],
    { crotch: hipY - 0.105, hips: hipY, belt: hipY + 0.075, waist: spineY, ribs: chestY - 0.02, chest: hipY + 0.39, shoulder: shoulderY + 0.002, collar: shoulderY + 0.038, neckBase: nbY, neckMid: nmY, neckTop: headY },
    (y, out) => {
      const a = smoothstep(spineY - 0.09, spineY + 0.05, y);
      const b = smoothstep(chestY - 0.07, chestY + 0.07, y);
      const n = smoothstep(neckY + 0.015, neckY + 0.055, y);
      const h = smoothstep(headY - 0.035, headY + 0.015, y);
      out.fill(0);
      out[BONE_INDEX.Hips] = 1 - a;
      out[BONE_INDEX.Spine] = a * (1 - b);
      out[BONE_INDEX.Chest] = a * b * (1 - n);
      out[BONE_INDEX.Neck] = n * (1 - h);
      out[BONE_INDEX.Head] = n * h;
      return out;
    },
  );
  const bustShape = bust > 0 ? makeBust(bust, hipY, chestW) : null;

  // ---- neck ------------------------------------------------------------------
  const neck = new Tube(
    'neck',
    Y,
    X,
    Z,
    [
      k(nbY, [0, nbY, -0.005], sym(0.06 * nw, 0.054, 0.067)),
      k(nmY, [0, nmY, -0.006], sym(0.0555 * nw, 0.0475, 0.068)),
      // the top sits inside the head: narrower than the jaw, well behind the chin, and under the back of the skull
      k(neckTop, [0, neckTop, -0.011], sym(0.055 * nk * lerp(1, nw, 0.8), 0.04 * nk, 0.07 * nk)),
    ],
    { base: nbY, mid: nmY, top: headY },
    chain3(
      'Chest',
      'Neck',
      'Head',
      (y) => smoothstep(neckY - 0.025, neckY + 0.02, y),
      (y) => smoothstep(headY - 0.035, headY + 0.015, y),
    ),
  );

  // ---- head ------------------------------------------------------------------
  const jw = P.jaw;
  const headSkin = (_s: number, out: Skin) => skinRamp(out, 'Head', 'Head', 0);
  // skull and jaw at life size: [height fraction, front z, back z, half width, widest plane z, exponent in front, behind]
  const UH = hh / 0.229;
  // a narrow jaw also comes to more of a point, a wide one is squarer at the chin. A slight face is a V from under the
  // eyes down (but no narrower than a face can be), unless its cheeks are full: then it is round, a child's.
  const jt = jw < 1 ? Math.max(0.72, Math.pow(jw, lerp(1.8, 1.1, smoothstep(1.15, 1.35, P.cheeks)))) : Math.pow(jw, 1.1);
  // (and a jaw that is not a slight one has its corners: the face comes down broad to them and only then in to the chin)
  const jf = (f: number) => lerp(jt, 1, smoothstep(0.02, jw < 1 ? 0.44 : 0.36, f)) * (1 + 0.055 * smoothstep(0.9, 1.02, jw) * (1 - 0.9 * smoothstep(1.02, 1.16, jw)) * (1 - smoothstep(1.15, 1.35, P.cheeks)) * Math.exp(-Math.pow((f - 0.1) / 0.075, 2)));
  const SKULL: [number, number, number, number, number, number, number][] = [
    // The cranium is an egg. Below the ears the rings are the jaw alone, each a D: round in front, and ending
    // close behind its widest plane (rounded into the neck, not flat, or there is a notch under the ear). That plane goes back as it goes up, so the corners of the Ds make the line
    // of the jaw from the chin to under the ear, their flat backs the plane under it, and the neck comes out from
    // under the jaw instead of the head hanging down round it. The chin is a small round cap at the front.
    // (the widest plane goes back evenly all the way up: a ring that stays where the last one was is a band round the head)
    // The front and the back of a ring have their own squareness: flat across the eyes and the cheekbones, which turn
    // to the side of the head beyond the outer corner of the eye, and round behind.
    [0.013, 0.068, 0.047, 0.0165, 0.058, 2.0, 2.0],
    [0.031, 0.076, 0.036, 0.027, 0.054, 2.0, 2.3],
    [0.0615, 0.0808, 0.02, 0.0382, 0.036, 2.02, 2.8],
    [0.1175, 0.0852, -0.004, 0.0518, 0.01, 2.1, 2.5],
    [0.179, 0.0898, -0.03, 0.0619, -0.003, 2.3, 2.25],
    [0.2509, 0.0908, -0.062, 0.0678, -0.01, 2.4, 2.15],
    [0.3432, 0.0902, -0.08, 0.0728, -0.012, 2.42, 2.15],
    [0.4459, 0.0893, -0.106, 0.0758, -0.012, 2.6, 2.04],
    [0.5485, 0.0914, -0.113, 0.0785, -0.013, 2.6, 2.06],
    [0.6716, 0.0912, -0.1125, 0.0795, -0.0145, 2.5, 2.08],
    [0.7948, 0.0862, -0.103, 0.0712, -0.016, 2.16, 2.06],
    [0.8871, 0.071, -0.086, 0.057, -0.017, 2.05, 2.04],
    [0.9487, 0.051, -0.066, 0.0398, -0.018, 2.02, 2.02],
    [0.9846, 0.026, -0.045, 0.0225, -0.019, 2, 2],
  ];

  // faces differ: long or broad, the lower face hollow or full (where a child's is round), the chin small and set back or jutting
  const full = P.cheeks - 1;
  const jut = P.chin - 1;
  const bell = (f: number, at: number, w: number) => Math.exp(-((f - at) * (f - at)) / (w * w));
  // (smooth in height, or the rings show as rolls)
  const cheek = (f: number) => 0.34 * bell(f, 0.32, f < 0.32 ? 0.16 : 0.2);
  const low = (f: number) => 1 - smoothstep(0.03, 0.17, f);
  const wide = (f: number) => P.faceWidth * (1 + full * (full > 0 ? 1 : 0.6) * cheek(f)) * (1 + 0.45 * jut * low(f));
  // (a small chin is small, not set far back: that is a weak one)
  const fore = (f: number) => (jut > 0 ? 0.012 : 0.005) * jut * (1 - smoothstep(0.03, 0.2, f));
  // a heavy jaw is square at its corner and across the chin, full cheeks round the whole lower face out
  const square = (f: number) => 0.5 * Math.max(0, jw - 1) * (1 - smoothstep(0.2, 0.34, f)) + 0.25 * Math.max(0, full) * bell(f, 0.26, 0.13);
  const skull: TubeKeyDef[] = [
    k(chinY, [0, chinY, headZ + (0.057 + 0.5 * fore(0)) * UH], 0),
    ...(real ? SKULL.map((r, i) => r.map((v, k) => lerp(v, REAL_SKULL[i][k], real)) as (typeof SKULL)[number]) : SKULL).map(([f, zF, zB, rx, zc, e, eb]) => ({ ...k(chinY + f * hh, [0, chinY + f * hh, headZ + zc * UH], sym(rx * jf(f) * wide(f) * UH, (zF + fore(f) - zc) * UH, (zc - zB) * UH), e + square(f)), eb: eb + square(f) })),
    k(crownY, [0, crownY, headZ - 0.02 * UH], 0),
  ];
  const head = new Tube(
    'head',
    Y,
    X,
    Z,
    skull,
    {
      chin: chinY,
      mouth: chinY + 0.171 * hh,
      nose: chinY + 0.3145 * hh,
      ears: chinY + 0.392 * hh,
      eyes: chinY + 0.461 * hh,
      brow: chinY + 0.5536 * hh,
      hatLine: chinY + up(0.7127) * hh,
      hairline: chinY + up(0.7948) * hh,
      crown: crownY,
    },
    headSkin,
    true,
  );

  // ---- arm (left) --------------------------------------------------------------
  const a = P.arms * 1.14;
  // forearms like a dock worker's; thicker or thinner still, the elbow and the wrist go some of the way with them
  const fo = P.forearms, fa = 1.23 * fo, fe = Math.pow(fo, 0.5), fw = Math.pow(fo, 0.35);
  const a6 = Math.pow(a, 0.6);
  const ad = Math.pow(a, 0.9);
  // the cap of the shoulder grows outwards with the arm, far less upwards or into the armpit: its top stays level with the collar bone
  const au = Math.pow(a, 0.35);
  // a slighter build carries a smaller cap
  const al = Math.pow(a, 0.7) * (1 - 0.1 * Math.min(1, bust * 2));
  const ai = Math.pow(a, 0.5);
  // The cap is of the trunk too: it is no deeper than the chest it sits on carries, nor much higher over the collar
  // bone, however thick the arm is, which comes to its own girth at the biceps. A cap deeper than the trunk is a ball
  // stuck on its side. (both limits are clear of the default)
  const cap = smin(ad, 1.42 * Math.pow(ch / 1.1, 0.5), 0.15), capL = smin(al, 1.3, 0.2);
  const ak = (dx: number, zf: number, zb: number, yu: number, yd: number, e = 2): TubeKeyDef =>
    k(shX + dx, [shX + dx, shoulderY, 0], [zf, zb, yu, yd], e);
  // the biceps over the elbow and the forearm under it, no fuller than their length carries: `swell`
  const muscle = (dx: number, joint: number[], len: number, r: number[]): TubeKeyDef => ak(dx, swell(r[0], joint[0], len), swell(r[1], joint[1], len), swell(r[2], joint[2], len), swell(r[3], joint[3], len));
  const armL = new Tube(
    'armL',
    X,
    Z,
    Y,
    [
      // a blunt end, hidden inside the chest: from there out the arm is nearly a cylinder, so it leaves the torso at a shallow angle
      ak(-0.058, 0, 0, 0, 0),
      ak(-0.05, 0.04 * cap, 0.04 * cap, 0.032 * au, 0.04 * ai),
      ak(-0.03, 0.049 * cap, 0.049 * cap, 0.041 * au, 0.046 * ai),
      // the deltoid caps the joint: the widest part of the arm, whatever the biceps do
      ak(0.0, 0.057 * cap, 0.056 * cap, 0.052 * ai, 0.052 * ai),
      ak(0.04 * AL, 0.058 * cap, 0.056 * cap, 0.059 * capL, 0.05 * a6),
      ak(0.09 * AL, 0.052 * mix(cap, ad, 0.5), 0.05 * mix(cap, ad, 0.5), 0.054 * mix(capL, al, 0.5), 0.047 * Math.pow(a, 0.8)),
      // biceps in front, triceps behind
      muscle(0.15 * AL, [0.039 * a6, 0.039 * a6, 0.039 * a6, 0.039 * a6], 0.085 * AL, [0.048 * a, 0.046 * a, 0.045 * a, 0.044 * a]),
      ak(0.235 * AL, 0.039 * a6, 0.039 * a6, 0.039 * a6, 0.039 * a6),
      ak(0.27 * AL, 0.04 * a6 * fe, 0.041 * a6 * fe, 0.04 * a6 * fe, 0.041 * a6 * fe),
      muscle(0.325 * AL, [0.04 * a6, 0.041 * a6, 0.04 * a6, 0.041 * a6], 0.055 * AL, [0.041 * a6 * fa, 0.041 * a6 * fa, 0.04 * a6 * fa, 0.042 * a6 * fa]),
      ak(0.42 * AL, 0.035 * a6 * fa, 0.035 * a6 * fa, 0.033 * a6 * fa, 0.034 * a6 * fa),
      ak(0.5 * AL, 0.033 * a6 * fw, 0.033 * a6 * fw, 0.025 * a6 * fw, 0.025 * a6 * fw),
      // the wrist is a flat oval, no thicker than the hand it runs into
      ak(0.52 * AL, 0.032 * a6, 0.032 * a6, 0.0215 * a6, 0.0215 * a6),
      ak(0.555 * AL, 0, 0, 0, 0),
    ],
    { start: shX - 0.058, shoulder: shX, bicep: shX + 0.14 * AL, elbow: elbowX, forearm: shX + 0.4 * AL, wrist: wristX, end: shX + 0.555 * AL },
    (x, out) => {
      const e = smoothstep(elbowX - 0.05, elbowX + 0.05, x);
      const w = smoothstep(wristX - 0.03, wristX + 0.015, x);
      // the inboard half of the shoulder ball stays with the collar bone, so a lowered arm does not lift a bump above the shoulder line
      const sh = 0.7 * smoothstep(shX + 0.02, shX - 0.05, x);
      // the arm's turn about its own length comes on between the shoulder's cap and the biceps, in two steps (TURN_BONES)
      const turn = (x - shX - 0.03) / (0.16 * AL), cap = 1 - smoothstep(0, 0.5, turn), own = smoothstep(0.5, 1, turn), upper = (1 - e) * (1 - sh);
      out.fill(0);
      out[BONE_INDEX.LeftShoulder] = sh;
      out[BONE_INDEX.LeftDeltoid] = upper * cap;
      out[BONE_INDEX.LeftArmTwist] = upper * (1 - cap - own);
      out[BONE_INDEX.LeftUpperArm] = upper * own;
      out[BONE_INDEX.LeftLowerArm] = e * (1 - w);
      out[BONE_INDEX.LeftHand] = e * w;
      return out;
    },
  );

  // ---- hand (left): a mitten, palm down in the T-pose ----------------------------
  const hkey = (dx: number, zf: number, zb: number, y: number, dy: number, e = 2.8): TubeKeyDef =>
    k(wristX + dx * hd, [wristX + dx * hd, shoulderY + dy * hd, 0.002], [zf * hd, zb * hd, y * hd, y * hd], e);
  const handSkin = (_s: number, out: Skin) => skinRamp(out, 'LeftHand', 'LeftHand', 0);
  // The hand starts as a stub of wrist that carries the forearm on: a little
  // slimmer than the arm where it is still inside it, a little fuller where the
  // arm ends, so the two cross at a slight angle and no crease shows.
  const stub = (dx: number, grow: number, e: number): TubeKeyDef => {
    const r = armL.ring(armL.tOf(wristX + dx)).r;
    return k(wristX + dx, [wristX + dx, shoulderY, 0.001], [r[0] + grow, r[1] + grow, r[2] + grow, r[3] + grow], e);
  };
  const handL = new Tube(
    'handL',
    X,
    Z,
    Y,
    [
      k(wristX - 0.036, [wristX - 0.036, shoulderY, 0], [0, 0, 0, 0], 2),
      stub(-0.024, -0.002, 2),
      stub(-0.004, 0.0006, 2.1),
      // the palm; the fingers are separate, jointed sweeps (see body.ts)
      hkey(0.03, 0.038, 0.036, 0.0165, -0.001, 2.7),
      hkey(0.065, 0.0405, 0.0395, 0.0145, -0.001, 3),
      hkey(0.082, 0.039, 0.0385, 0.0126, -0.001, 3),
      // a blunt front edge for the fingers to grow out of, set back on the little finger's side
      hkey(0.091, 0.038, 0.03, 0.0114, -0.001, 3),
      hkey(0.097, 0.0365, 0.017, 0.0106, -0.001, 2.8),
      hkey(0.1005, 0.033, 0.011, 0.0082, -0.001, 2.4),
      hkey(0.1025, 0, 0, 0, -0.001, 2),
    ],
    { wrist: wristX, palm: wristX + 0.045 * hd, knuckles: wristX + 0.088 * hd, tip: wristX + 0.1025 * hd },
    handSkin,
  );

  // ---- leg (left); stations are distance below the hip joint ---------------------
  const l = P.legs * 1.13;
  const l7 = Math.pow(l, 0.7);
  const legLen = legU + legL;
  // The top of a thigh is of the hips it comes out of: it is as wide as they are and as deep behind, and has little
  // of the leg's own girth, which it comes to on the way down to the middle of the thigh (`thigh`). Thin legs are else
  // two sticks under a box, thick ones two domes that stand out of the trunk, and wide hips a shelf right round.
  const hipLine = (d: number) => hipW - hipX - 0.009 + 0.015 * smoothstep(-0.03, 0.02, d);
  const wider = hipW - hipX - (0.172 * 0.94 - 0.09 * Math.pow(0.94, 0.8)), deeper = hz / Math.pow(0.94, 0.6), ball7 = Math.pow(1.13, 0.7);
  // clear of the other leg all the way down, and at the crotch the two stand a little apart, an arch that closes a
  // hand's breadth further down (`arch`: not so near the key over it, in a short leg, that the two make a ledge)
  const arch = Math.max(0.13 * LEG, 0.125);
  const other = (d: number) => hipX - 0.004 - 0.007 * (1 - smoothstep(0.095, arch, d)) + Math.min(0.002, Math.max(0, d - arch) * 0.05);
  const lk = (d: number, xo: number, xi: number, zf: number, zb: number, e = 2): TubeKeyDef => {
    // (from the knee down a leg that has no room on the inside stands out by as much on the outside)
    if (d > legU - 0.05) xo += Math.max(0, xi - other(d));
    // the head of the thigh stays inside the pelvis, and from the joint down it carries the line of the hip on: a thick
    // one stands out of that line in a curve (out by a straight line and then level, it has a corner round it)
    return k(d, [hipX, hipY - d, 0], [Math.min(xo, hipLine(d) + 0.035 * (1 - Math.exp(-Math.max(0, d - 0.02) / 0.09))), Math.min(xi, other(d)), zf, zb], e);
  };
  const thigh = (d: number, xo: number, xi: number, zf: number, zb: number): TubeKeyDef => {
    // (a thin thigh evenly on the way down, a cone; a thick one most of it by the level of the crotch and the rest by
    // the middle of the thigh, so it is fullest over a hand's breadth: fullest at one height, it has a ridge round it there)
    const g = 1.13 * Math.pow(P.legs, 0.3 + (P.legs > 1 ? 0.3 * saturate((d - 0.02) / 0.075) + 0.4 * smoothstep(0.095, 0.27, d) : 0.7 * saturate((d - 0.02) / 0.26)));
    // (and it runs down to the knee, not out over it: `swell`)
    const len = legU - 0.045 - d, over = (r: number, knee: number) => swell(r, knee * l7, len, 0.22);
    return lk(d, over(xo * g, 0.056) + wider * (1 - saturate((d - 0.02) / 0.24)), xi * g, over(zf * g, 0.058), over(zb * g, 0.056) * lerp(1, deeper, 1 - smoothstep(0.08, 0.3, d)));
  };
  const legLTube = new Tube(
    'legL',
    NY,
    X,
    Z,
    [
      lk(-0.065, 0, 0, 0, 0),
      lk(-0.03, 0.068 * ball7 + 0.5 * wider, 0.07 * ball7, 0.074 * ball7, 0.078 * ball7 * deeper),
      thigh(0.02, 0.08, 0.085, 0.087, 0.091),
      thigh(0.095, 0.0794, 0.082, 0.0844, 0.0871),
      thigh(arch, 0.079, 0.08, 0.083, 0.085),
      thigh(0.27 * LEG, 0.068, 0.066, 0.07, 0.07),
      lk(legU - 0.045, 0.056 * l7, 0.055 * l7, 0.058 * l7, 0.056 * l7),
      lk(legU, 0.052 * l7, 0.052 * l7, 0.056 * l7, 0.052 * l7),
      lk(legU + 0.1 * LEG, swell(0.056 * l7, 0.052 * l7, 0.1 * LEG), 0.053 * l7, 0.048 * l7, swell(0.07 * l7, 0.052 * l7, 0.1 * LEG)),
      lk(legU + 0.23 * LEG, 0.045 * l7, 0.043 * l7, 0.041 * l7, 0.052 * l7),
      lk(legLen - 0.05, 0.036 * l7, 0.036 * l7, 0.037 * l7, 0.039 * l7),
      lk(legLen, 0.035 * l7, 0.035 * l7, 0.038 * l7, 0.038 * l7),
      lk(legLen + 0.04, 0, 0, 0, 0),
    ],
    { start: -0.065, hip: 0, thigh: 0.2 * LEG, knee: legU, calf: legU + 0.1 * LEG, shin: legU + 0.23 * LEG, ankle: legLen, end: legLen + 0.04 },
    chain3(
      'LeftUpperLeg',
      'LeftLowerLeg',
      'LeftFoot',
      (d) => smoothstep(legU - 0.055, legU + 0.055, d),
      (d) => smoothstep(legLen - 0.04, legLen + 0.015, d),
    ),
  );
  // what is worn on the hips lies on the trunk and the thighs as one form, as what is worn on the chest lies on the bust
  const cheeks = makeCheeks(ball, hipY, P.hips, Math.pow(P.hips, 0.6));
  const hips = seatRelief(torso, legLTube, cheeks, `${JSON.stringify(P)} ${real}`);
  // and over the muscle of the back, the arms and the legs, which is as much of the form of what is worn as of the skin
  const back = trunkRelief(dims, P);
  torso.relief = (p) => {
    back(p);
    bustShape?.lift(p);
    hips(p);
  };
  armL.relief = armRelief(dims, P);
  legLTube.relief = legRelief(dims, P);

  // ---- foot (left); stations are z ---------------------------------------------
  const fk = (z: number, x: number, yu: number, yd: number, cy: number, e = 2.3): TubeKeyDef =>
    k(z * ft, [hipX, cy, z * ft], [x * ft, x * 0.94 * ft, yu, yd], e);
  const footSkinRamp = (z: number, out: Skin) => skinRamp(out, 'LeftFoot', 'LeftToes', smoothstep(toesZ - 0.03, toesZ + 0.02, z));
  const footL = new Tube(
    'footL',
    Z,
    X,
    Y,
    [
      fk(-0.072, 0, 0, 0, 0.04, 2),
      fk(-0.05, 0.03, 0.04, 0.045, 0.04, 2.2),
      fk(-0.01, 0.039, 0.056, 0.048, 0.04),
      fk(0.04, 0.043, 0.046, 0.045, 0.037),
      fk(0.1, 0.049, 0.03, 0.04, 0.03, 2.5),
      fk(0.15, 0.047, 0.023, 0.034, 0.025, 2.5),
      fk(0.185, 0.035, 0.017, 0.026, 0.02, 2.3),
      fk(0.2, 0, 0, 0, 0.018, 2),
    ],
    { heel: -0.072 * ft, ankle: 0, arch: 0.04 * ft, ball: toesZ, toe: 0.2 * ft },
    footSkinRamp,
  );

  const tubes: Record<TubeName, Tube> = {
    torso,
    neck,
    head,
    armL,
    armR: armL.mirror('armR'),
    handL,
    handR: handL.mirror('handR'),
    legL: legLTube,
    legR: legLTube.mirror('legR'),
    footL,
    footR: footL.mirror('footR'),
  };

  // ---- where what swings hangs (HANG_BONES) --------------------------------------
  {
    const p = new Vector3(), at = (tube: Tube, y: number, th: number) => tube.pos(tube.tOf(y), th, p), F = Math.PI / 2;
    // a chain turns about the sides of the neck, where it goes over the shoulders; what is long, about the middle of the chest as well
    set('Pendant', 0, shoulderY + 0.062, 0.004);
    set('PendantTip', 0, shoulderY - 0.13, at(torso, shoulderY - 0.13, F).z + 0.012);
    const belt = hipY + 0.055;
    set('BeltFront', 0, belt, at(torso, belt, F).z + 0.012);
    for (const side of [1, -1]) {
      const L = (n: string) => ((side > 0 ? 'Left' : 'Right') + n) as BoneName, th = side > 0 ? 0.82 : Math.PI - 0.82;
      at(torso, belt, th);
      set(L('Belt'), p.x + 0.012 * Math.cos(th), belt, p.z + 0.012 * Math.sin(th));
      J[L('Earring')] = pierced(earOn(head, dims, P.earSize, side));
      at(head, chinY + 0.5 * hh, side > 0 ? -0.35 : Math.PI + 0.35);
      set(L('Tail'), p.x, p.y, p.z);
    }
    const back = at(head, chinY + 0.6 * hh, -F).z - 0.012 * hs;
    set('Tail', 0, chinY + 0.6 * hh, back);
    set('TailTip', 0, chinY - 0.02, back - 0.035 * hs);
  }
  for (const n of BONE_NAMES) if (!J[n]) throw new Error('missing joint ' + n);
  return { params: P, K, dims, joints: J, tubes, fingers, bust: bustShape, cheeks };
}
