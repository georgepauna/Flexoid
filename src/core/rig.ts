import { Vector3 } from 'three';
import { BONE_NAMES, BoneName, FINGERS, FingerName, PHALANGES, Skin, skinRamp } from './bones';
import { BodyParams, resolveBody } from './params';
import { Tube, TubeKeyDef } from './tube';
import { lerp, smoothstep } from './math';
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

/** Temporary switch while the realistic head is being fitted. */
export const REAL = (): boolean => (globalThis as any).__FLEXOID_REAL !== false;

export function buildRig(input?: Partial<BodyParams>): Rig {
  const real = REAL();
  const P = resolveBody(input);
  const { chest: ch, waist: wa, hips: hi, shoulders: sh, bust, belly } = P;
  const mix = lerp;

  // ---- vertical layout (reference metres) --------------------------------
  const ankleY = 0.08;
  const legU = 0.43 * P.legLength;
  const legL = 0.41 * P.legLength;
  const hipY = ankleY + legL + legU;
  const spineY = hipY + 0.16;
  const chestY = hipY + 0.3;
  const shoulderY = hipY + 0.5;
  const neckY = hipY + 0.545;
  // life-size head: about 7.5 heads tall at the default proportions
  const hs = P.headSize * (real ? 0.94 : 1.14);
  const headY = neckY + 0.07 * P.neckLength;
  const chinY = headY - 0.03 * hs;
  const hh = 0.25 * hs;
  const crownY = chinY + hh;
  const headZ = real ? 0.018 : 0.012;
  const K = P.height / crownY;

  // ---- horizontal layout ---------------------------------------------------
  const hipX = 0.09 * Math.pow(hi, 0.8);
  const shX = 0.185 * sh;
  const AL = P.armLength;
  const elbowX = shX + 0.27 * AL;
  const wristX = shX + 0.52 * AL;
  const hd = P.hands * (real ? 1 : 1.14);
  const handLen = 0.172 * hd;
  const ft = P.feet * (real ? 1 : 1.04);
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
  for (const n of BONE_NAMES) if (!J[n]) throw new Error('missing joint ' + n);

  // ---- torso ---------------------------------------------------------------
  const neckTop = headY + 0.045 * hs;
  const nbY = shoulderY + (real ? 0.088 : 0.052);
  const nmY = Math.max(nbY + 0.012, (neckY + headY) / 2);
  const nk = Math.pow(hs, 0.5);
  const hipW = (real ? 0.172 : 0.178) * hi;
  const k = (s: number, c: [number, number, number], r: TubeKeyDef['r'], e = 2): TubeKeyDef => ({ s, c, r, e });
  const sym = (rx: number, zf: number, zb: number): [number, number, number, number] => [rx, rx, zf, zb];
  const wc = mix(wa, ch, 0.65);
  const torso = new Tube(
    'torso',
    Y,
    X,
    Z,
    [
      k(hipY - 0.105, [0, hipY - 0.105, 0], 0),
      k(hipY - 0.07, [0, hipY - 0.07, 0], sym(0.118 * hi, 0.082, 0.098), 2.2),
      k(hipY, [0, hipY, 0], sym(hipW, 0.098 + 0.03 * belly, (real ? 0.126 : 0.116) * Math.pow(hi, 0.6)), 2.3),
      k(hipY + 0.075, [0, hipY + 0.075, 0], sym(0.158 * mix(hi, wa, 0.45), 0.1 * mix(1, wa, 0.5) + 0.06 * belly, 0.104 * mix(1, wa, 0.4)), 2.3),
      k(spineY, [0, spineY, 0], sym((real ? 0.142 : 0.129) * wa, 0.092 * wa + 0.075 * belly, (real ? 0.08 : 0.086) * Math.pow(wa, 0.7)), 2.25),
      k(chestY - 0.02, [0, chestY - 0.02, 0], sym(0.15 * wc, 0.102 * wc + 0.04 * belly, 0.096 * Math.pow(ch, 0.5)), 2.35),
      k(hipY + 0.39, [0, hipY + 0.39, 0], sym(0.176 * ch * mix(1, sh, 0.4), 0.113 * ch + (real ? 0.008 : 0) + 0.04 * bust, 0.106 * Math.pow(ch, 0.7)), 2.5),
      k(shoulderY - 0.01, [0, shoulderY - 0.01, 0], sym(0.168 * sh * mix(1, ch, 0.3), 0.094 * Math.pow(ch, 0.5) + 0.012 * bust, 0.096), 2.6),
      ...(real
        ? [
            // square shoulders under a sloping trapezius, so the arms grow out of the torso
            k(shoulderY + 0.03, [0, shoulderY + 0.03, 0], sym(0.166 * sh * mix(1, ch, 0.2), 0.08 * Math.pow(ch, 0.4), 0.086), 2.5),
            k(shoulderY + 0.05, [0, shoulderY + 0.05, -0.002], sym(0.14 * mix(1, sh, 0.8), 0.062, 0.074), 2.2),
            k(shoulderY + 0.064, [0, shoulderY + 0.064, -0.003], sym(0.098 * mix(1, sh, 0.5), 0.056, 0.07), 2.1),
            k(shoulderY + 0.076, [0, shoulderY + 0.076, -0.003], sym(0.068, 0.054, 0.065), 2),
          ]
        : [k(shoulderY + 0.03, [0, shoulderY + 0.03, 0], sym(0.118 * mix(1, sh, 0.6), 0.066, 0.076), 2.3)]),
      // the torso runs on through the neck, so there is no seam at the collar
      ...(real
        ? [
            k(nbY, [0, nbY, -0.002], sym(0.06, 0.054, 0.062), 2),
            k(nmY, [0, nmY, 0.002], sym(0.055, 0.051, 0.062), 2),
            k(neckTop, [0, neckTop, 0.005], sym(0.057 * nk, 0.05 * nk, 0.066 * nk), 2),
            // carries on up inside the skull, so the nape has no ledge
            k(chinY + 0.46 * hh, [0, chinY + 0.46 * hh, 0.004], sym(0.05 * nk, 0.045 * nk, 0.06 * nk), 2),
          ]
        : [
            k(nbY, [0, nbY, 0], sym(0.057, 0.055, 0.059), 2),
            k(nmY, [0, nmY, headZ * 0.3], sym(0.051, 0.052, 0.054), 2),
            k(neckTop, [0, neckTop, headZ * 0.6], sym(0.05 * nk, 0.052 * nk, 0.054 * nk), 2),
          ]),
    ],
    { crotch: hipY - 0.105, hips: hipY, belt: hipY + 0.075, waist: spineY, ribs: chestY - 0.02, chest: hipY + 0.39, shoulder: shoulderY - 0.01, collar: shoulderY + 0.03, neckBase: nbY, neckMid: nmY, neckTop: headY },
    (y, out) => {
      const a = smoothstep(spineY - 0.09, spineY + 0.05, y);
      const b = smoothstep(chestY - 0.07, chestY + 0.07, y);
      const n = real ? smoothstep(neckY + 0.015, neckY + 0.055, y) : smoothstep(neckY - 0.025, neckY + 0.02, y);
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

  // ---- neck ------------------------------------------------------------------
  const neck = new Tube(
    'neck',
    Y,
    X,
    Z,
    [
      ...(real
        ? [k(nbY, [0, nbY, -0.002], sym(0.06, 0.054, 0.062)), k(nmY, [0, nmY, 0.002], sym(0.055, 0.051, 0.062)), k(neckTop, [0, neckTop, 0.005], sym(0.057 * nk, 0.05 * nk, 0.066 * nk))]
        : [k(nbY, [0, nbY, 0], sym(0.057, 0.055, 0.059)), k(nmY, [0, nmY, headZ * 0.3], sym(0.051, 0.052, 0.054)), k(neckTop, [0, neckTop, headZ * 0.6], sym(0.05 * nk, 0.052 * nk, 0.054 * nk))]),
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
  const hk = (f: number, rx: number, zf: number, zb: number, dz: number, e = 2.15): TubeKeyDef =>
    k(chinY + f * hh, [0, chinY + f * hh, headZ + dz * hs], sym(rx * hs, zf * hs, zb * hs), e);
  const headSkin = (_s: number, out: Skin) => skinRamp(out, 'Head', 'Head', 0);
  // skull and jaw at life size: [height fraction, front z, back z, half width, widest plane z, exponent]
  const UH = hh / 0.235;
  const jf = (f: number) => lerp(jw, 1, smoothstep(0.2, 0.45, f));
  const SKULL: [number, number, number, number, number, number][] = [
    [0.035, 0.083, 0.018, 0.029, 0.05, 2],
    [0.1, 0.092, -0.022, 0.047, 0.03, 2.3],
    [0.19, 0.089, -0.056, 0.059, 0.0, 2.4],
    [0.28, 0.092, -0.07, 0.0645, 0.0, 2.35],
    [0.36, 0.091, -0.076, 0.0675, 0.005, 2.25],
    [0.46, 0.089, -0.09, 0.0705, 0.01, 2.2],
    [0.56, 0.093, -0.098, 0.074, 0.0, 2.15],
    [0.68, 0.097, -0.1, 0.0775, -0.01, 2.1],
    [0.82, 0.088, -0.096, 0.073, -0.012, 2.1],
    [0.92, 0.066, -0.078, 0.058, -0.012, 2.05],
    [0.98, 0.031, -0.045, 0.03, -0.01, 2],
  ];
  const realKeys: TubeKeyDef[] = [
    k(chinY, [0, chinY, headZ + 0.052 * UH], 0),
    ...SKULL.map(([f, zF, zB, rx, zc, e]) => k(chinY + f * hh, [0, chinY + f * hh, headZ + zc * UH], sym(rx * jf(f) * UH, (zF - zc) * UH, (zc - zB) * UH), e)),
    k(crownY, [0, crownY, headZ - 0.008 * UH], 0),
  ];
  const head = new Tube(
    'head',
    Y,
    X,
    Z,
    real
      ? realKeys
      : [
          hk(0, 0, 0, 0, 0.024),
          hk(0.05, 0.044 * jw, 0.042, 0.032, 0.02),
          hk(0.14, 0.066 * jw, 0.066, 0.052, 0.012),
          hk(0.28, 0.082 * Math.pow(jw, 0.6), 0.087, 0.076, 0.005),
          hk(0.45, 0.092, 0.096, 0.094, 0),
          hk(0.62, 0.096, 0.098, 0.102, 0),
          hk(0.78, 0.09, 0.09, 0.096, 0),
          hk(0.9, 0.07, 0.07, 0.076, 0),
          hk(0.97, 0.039, 0.039, 0.043, 0),
          hk(1, 0, 0, 0, 0),
        ],
    real
      ? {
          chin: chinY,
          mouth: chinY + 0.245 * hh,
          nose: chinY + 0.37 * hh,
          ears: chinY + 0.45 * hh,
          eyes: chinY + 0.5 * hh,
          brow: chinY + 0.59 * hh,
          hatLine: chinY + 0.72 * hh,
          hairline: chinY + 0.8 * hh,
          crown: crownY,
        }
      : {
          chin: chinY,
          mouth: chinY + 0.2 * hh,
          nose: chinY + 0.33 * hh,
          ears: chinY + 0.42 * hh,
          eyes: chinY + 0.455 * hh,
          brow: chinY + 0.575 * hh,
          hatLine: chinY + 0.7 * hh,
          hairline: chinY + 0.76 * hh,
          crown: crownY,
        },
    headSkin,
  );

  // ---- arm (left) --------------------------------------------------------------
  const a = P.arms * 1.1;
  const a6 = Math.pow(a, 0.6);
  const ak = (dx: number, zf: number, zb: number, yu: number, yd: number, e = 2): TubeKeyDef =>
    k(shX + dx, [shX + dx, shoulderY, 0], [zf, zb, yu, yd], e);
  const armL = new Tube(
    'armL',
    X,
    Z,
    Y,
    [
      ak(-0.058, 0, 0, 0, 0),
      ak(-0.03, 0.045 * a6, 0.045 * a6, (real ? 0.041 : 0.048) * a6, 0.044 * a6),
      ak(0.0, 0.054 * a6, 0.054 * a6, (real ? 0.05 : 0.058) * a6, 0.052 * a6),
      ak(0.06 * AL, 0.05 * a, 0.05 * a, 0.052 * a, 0.049 * a),
      ak(0.14 * AL, 0.046 * a, 0.045 * a, 0.047 * a, 0.045 * a),
      ak(0.235 * AL, 0.039 * a6, 0.039 * a6, 0.039 * a6, 0.039 * a6),
      ak(0.27 * AL, 0.038 * a6, 0.039 * a6, 0.038 * a6, 0.039 * a6),
      ak(0.325 * AL, 0.041 * a6, 0.041 * a6, 0.04 * a6, 0.042 * a6),
      ak(0.42 * AL, 0.035 * a6, 0.035 * a6, 0.033 * a6, 0.034 * a6),
      ak(0.5 * AL, 0.031 * a6, 0.031 * a6, 0.026 * a6, 0.026 * a6),
      ak(0.52 * AL, 0.03 * a6, 0.03 * a6, 0.0245 * a6, 0.0245 * a6),
      ak(0.555 * AL, 0, 0, 0, 0),
    ],
    { start: shX - 0.058, shoulder: shX, bicep: shX + 0.14 * AL, elbow: elbowX, forearm: shX + 0.4 * AL, wrist: wristX, end: shX + 0.555 * AL },
    (x, out) => {
      const e = smoothstep(elbowX - 0.05, elbowX + 0.05, x);
      const w = smoothstep(wristX - 0.03, wristX + 0.015, x);
      // the whole shoulder ball turns with the upper arm, so the shoulder stays round in every pose
      out.fill(0);
      out[BONE_INDEX.LeftUpperArm] = 1 - e;
      out[BONE_INDEX.LeftLowerArm] = e * (1 - w);
      out[BONE_INDEX.LeftHand] = e * w;
      return out;
    },
  );

  // ---- hand (left): a mitten, palm down in the T-pose ----------------------------
  const hkey = (dx: number, zf: number, zb: number, y: number, dy: number, e = 2.8): TubeKeyDef =>
    k(wristX + dx * hd, [wristX + dx * hd, shoulderY + dy * hd, 0.002], [zf * hd, zb * hd, y * hd, y * hd], e);
  const handSkin = (_s: number, out: Skin) => skinRamp(out, 'LeftHand', 'LeftHand', 0);
  const handL = new Tube(
    'handL',
    X,
    Z,
    Y,
    real
      ? [
          // a real palm: the fingers are separate, jointed sweeps
          hkey(-0.02, 0, 0, 0, 0, 2),
          hkey(0.0, 0.029, 0.029, 0.019, 0, 2.3),
          hkey(0.03, 0.038, 0.036, 0.0165, -0.001, 2.7),
          hkey(0.065, 0.0405, 0.0395, 0.0145, -0.001, 3),
          hkey(0.088, 0.0375, 0.0375, 0.0118, -0.001, 3),
          hkey(0.098, 0.03, 0.031, 0.007, -0.001, 2.6),
          hkey(0.102, 0, 0, 0, -0.001, 2),
        ]
      : [
          hkey(-0.02, 0, 0, 0, 0, 2),
          hkey(0.0, 0.029, 0.029, 0.0235, 0, 2.2),
          hkey(0.035, 0.043, 0.039, 0.0215, 0),
          hkey(0.08, 0.046, 0.043, 0.019, -0.001, 3),
          hkey(0.099, 0.04, 0.038, 0.014, -0.002, 2.6),
          hkey(0.108, 0, 0, 0, -0.002, 2),
        ],
    real
      ? { wrist: wristX, palm: wristX + 0.045 * hd, knuckles: wristX + 0.088 * hd, tip: wristX + 0.102 * hd }
      : { wrist: wristX, palm: wristX + 0.045 * hd, knuckles: wristX + 0.085 * hd, tip: wristX + 0.108 * hd },
    handSkin,
  );

  // ---- leg (left); stations are distance below the hip joint ---------------------
  const l = P.legs * 1.07;
  const l7 = Math.pow(l, 0.7);
  const legLen = legU + legL;
  const lk = (d: number, xo: number, xi: number, zf: number, zb: number, e = 2): TubeKeyDef =>
    // the thigh top stays inside the pelvis (outer side) and clear of the other leg (inner side)
    k(d, [hipX, hipY - d, 0], [Math.min(xo, hipW - hipX - 0.009 + Math.max(0, d - 0.02) * 0.25), Math.min(xi, hipX - 0.003 + Math.max(0, d - 0.1) * 0.05), zf, zb], e);
  const legLTube = new Tube(
    'legL',
    NY,
    X,
    Z,
    [
      lk(-0.065, 0, 0, 0, 0),
      lk(-0.03, 0.068 * l7, 0.07 * l7, 0.074 * l7, 0.078 * l7),
      lk(0.02, 0.08 * l, 0.085 * l, 0.087 * l, 0.091 * l),
      lk(0.13 * P.legLength, 0.079 * l, 0.08 * l, 0.083 * l, 0.085 * l),
      lk(0.27 * P.legLength, 0.068 * l, 0.066 * l, 0.07 * l, 0.07 * l),
      lk(legU - 0.045, 0.056 * l7, 0.055 * l7, 0.058 * l7, 0.056 * l7),
      lk(legU, 0.052 * l7, 0.052 * l7, 0.056 * l7, 0.052 * l7),
      lk(legU + 0.1 * P.legLength, 0.051 * l7, 0.049 * l7, 0.046 * l7, 0.063 * l7),
      lk(legU + 0.23 * P.legLength, 0.042 * l7, 0.041 * l7, 0.04 * l7, 0.048 * l7),
      lk(legLen - 0.05, 0.036 * l7, 0.036 * l7, 0.037 * l7, 0.039 * l7),
      lk(legLen, 0.035 * l7, 0.035 * l7, 0.038 * l7, 0.038 * l7),
      lk(legLen + 0.04, 0, 0, 0, 0),
    ],
    { start: -0.065, hip: 0, thigh: 0.2 * P.legLength, knee: legU, calf: legU + 0.1 * P.legLength, shin: legU + 0.23 * P.legLength, ankle: legLen, end: legLen + 0.04 },
    chain3(
      'LeftUpperLeg',
      'LeftLowerLeg',
      'LeftFoot',
      (d) => smoothstep(legU - 0.055, legU + 0.055, d),
      (d) => smoothstep(legLen - 0.04, legLen + 0.015, d),
    ),
  );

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

  return { params: P, K, dims, joints: J, tubes, fingers };
}
