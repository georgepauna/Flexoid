import { Vector3 } from 'three';
import { sweep } from '../core/builder';
import { DEG, lerp } from '../core/math';
import { ball, facing } from '../core/prims';
import { Cover, Ctx } from '../parts/types';
import { BONE_COUNT, BONE_INDEX, BoneName, FINGERS, FingerName, Skin } from '../core/bones';
import { smoothstep } from '../core/math';
import { REAL, TubeName } from '../core/rig';
import { buildHeadGrid, drawEar, drawHead, HeadGrid } from './head';

export interface FaceOptions {
  mouth: 'smile' | 'neutral' | 'frown' | 'open' | 'none';
  brows: 'soft' | 'thick' | 'angry' | 'worried' | 'none';
  eyes: 'round' | 'tall' | 'sleepy' | 'dot';
  /** Beard shadow painted on the jaw. */
  stubble: 'none' | 'light' | 'heavy';
}

export const FACE_OPTIONS: { [K in keyof FaceOptions]: FaceOptions[K][] } = {
  mouth: ['smile', 'neutral', 'frown', 'open', 'none'],
  brows: ['soft', 'thick', 'angry', 'worried', 'none'],
  eyes: ['round', 'tall', 'sleepy', 'dot'],
  stubble: ['none', 'light', 'heavy'],
};

export const DEFAULT_FACE: FaceOptions = { mouth: 'neutral', brows: 'soft', eyes: 'round', stubble: 'none' };

/** Where the face features sit, for parts that need to line up with them. */
export interface FaceInfo {
  eyeL: Vector3;
  eyeR: Vector3;
  eyeDir: Vector3;
  eyeR0: number;
  earL: Vector3;
  nose: Vector3;
  mouth: Vector3;
}

const _p = new Vector3();
const _n = new Vector3();

export function faceInfo(c: Ctx): FaceInfo {
  const { head } = c.t;
  const P = c.rig.params;
  const hs = c.d.hs;
  const ang = 24 * DEG * P.eyeSpacing;
  const eye = (sgn: number) => {
    head.surf(head.m('eyes'), 90 * DEG - sgn * ang, _p, _n);
    return _p.clone();
  };
  const eyeL = eye(1);
  const eyeR = eye(-1);
  head.surf(head.m('ears'), 0, _p, _n);
  const earL = _p.clone();
  head.surf(head.m('nose'), 90 * DEG, _p, _n);
  const nose = _p.clone();
  head.surf(head.m('mouth'), 90 * DEG, _p, _n);
  const mouth = _p.clone();
  if (REAL()) {
    // life-size face: eyes sit in their sockets, the nose stands proud of the face
    const U = c.d.hh / 0.235;
    const z = Math.min(eyeL.z, eyeR.z) - 0.0043 * U;
    eyeL.set(0.0315 * P.eyeSpacing * U, c.d.chinY + 0.5 * c.d.hh, z);
    eyeR.set(-eyeL.x, eyeL.y, z);
    earL.add(new Vector3(0.002 * U, 0.02 * U, -0.012 * U));
    nose.z += (0.35 + 0.65 * P.noseSize) * 0.024 * U;
    return { eyeL, eyeR, eyeDir: new Vector3(0, 0, 1), eyeR0: 0.019 * U, earL, nose, mouth };
  }
  return { eyeL, eyeR, eyeDir: new Vector3(0, 0, 1), eyeR0: 0.0215 * hs * P.eyeSize, earL, nose, mouth };
}

/** Parts of a tube left visible after the worn parts have claimed their covers. */
function visible(covers: Cover[], tube: TubeName): [number, number][] {
  const cs = covers
    .filter((c) => c.tube === tube && c.to > c.from)
    .sort((a, b) => a.from - b.from);
  const out: [number, number][] = [];
  let at = 0;
  for (const c of cs) {
    if (c.from > at + 1e-3) out.push([at, c.from]);
    at = Math.max(at, c.to);
  }
  if (at < 1 - 1e-3) out.push([at, 1]);
  return out;
}

export function buildBody(c: Ctx, face: FaceOptions, covers: Cover[]): HeadGrid | null {
  const { t, d } = c;
  const P = c.rig.params;
  const hs = d.hs;
  const skin = 'skin';
  const draw = (name: TubeName, rows: number | ((t: number) => number), warp?: (p: Vector3) => void) => {
    for (const [from, to] of visible(covers, name)) c.loft(skin, name, { from, to, rows, warp });
  };

  // extra rows where the legs meet the pelvis keep that crease clean
  const belt = t.torso.m('belt');
  draw('torso', (tt) => (tt < belt ? 60 : 30));
  const real = REAL();
  if (!real) draw('head', 26);
  const floor = (p: Vector3) => {
    if (p.y < 0) p.y = 0;
  };
  for (const s of ['L', 'R'] as const) {
    draw(`arm${s}`, 22);
    draw(`hand${s}`, 12);
    draw(`leg${s}`, (tt) => (tt < 0.2 ? 60 : 24));
    draw(`foot${s}`, 14, floor);
  }

  // ---- thumbs (only when the hand itself is visible) --------------------------
  c.sides((side, sgn, bone) => {
    const vis = visible(covers, `hand${side}` as TubeName);
    if (!vis.length || vis[0][0] > 0.2) return;
    thumb(c, skin, sgn, 0);
    fingers(c, skin, sgn, 0);
  });

  if (real) {
    const grid = buildHeadGrid(c, face);
    drawHead(c, grid);
    if (!c.hideEars) for (const sgn of [1, -1]) drawEar(c, sgn);
    return grid;
  }

  // ---- face ----------------------------------------------------------------
  const head = t.head;
  const hd = c.rigid('Head');
  const f = faceInfo(c);
  const es = P.eyeSize * hs;
  const eyeShape: Record<FaceOptions['eyes'], [number, number]> = { round: [0.0185, 0.0215], tall: [0.016, 0.026], sleepy: [0.02, 0.015], dot: [0.011, 0.013] };
  const [ew, eh] = eyeShape[face.eyes];
  for (const sgn of [1, -1]) {
    const e = sgn > 0 ? f.eyeL : f.eyeR;
    head.surf(head.m('eyes'), 90 * DEG - sgn * 24 * DEG * P.eyeSpacing, _p, _n);
    // eyes look forward, but sit on the curve of the face
    const dir = _n.clone().multiplyScalar(0.45).add(new Vector3(0, 0, 0.55)).normalize();
    const at = (depth: number) => e.clone().addScaledVector(dir, depth * hs);
    if (face.eyes === 'dot') {
      ball(c.m('pupil'), facing(at(-0.001), dir, [ew * es, eh * es, 0.006 * es]), hd, { rows: 8, cols: 14 });
      ball(c.m('eyeWhite'), facing(at(0.0035 * es).add(new Vector3(-0.003 * es, 0.004 * es, 0)), dir, 0.0028 * es), hd, { rows: 5, cols: 8 });
      continue;
    }
    ball(c.m('eyeWhite'), facing(at(-0.004), dir, [ew * es, eh * es, 0.008 * es]), hd, { rows: 8, cols: 16 });
    const iy = face.eyes === 'sleepy' ? -0.001 : 0;
    const ir = Math.min(ew, eh) * 0.66;
    ball(c.m('iris'), facing(at(0.0006).add(new Vector3(0, iy * es, 0)), dir, [ir * es, ir * es, 0.0048 * es]), hd, { rows: 6, cols: 14 });
    ball(c.m('pupil'), facing(at(0.0026).add(new Vector3(0, iy * es, 0)), dir, [ir * 0.52 * es, ir * 0.52 * es, 0.0036 * es]), hd, { rows: 5, cols: 12 });
    ball(c.m('eyeWhite'), facing(at(0.0052).add(new Vector3(-0.0045 * es, (0.005 + iy) * es, 0)), dir, 0.0026 * es), hd, { rows: 4, cols: 8 });
    if (face.eyes === 'sleepy') {
      // heavy upper lid
      ball(c.m(skin), facing(at(-0.0025).add(new Vector3(0, 0.0105 * es, 0)), dir, [ew * 1.12 * es, 0.0085 * es, 0.0095 * es]), hd, { rows: 6, cols: 14 });
    }
  }

  if (face.brows !== 'none') {
    const thick = face.brows === 'thick' ? 1.7 : 1;
    const tilt = face.brows === 'angry' ? -0.38 : face.brows === 'worried' ? 0.32 : 0.06;
    for (const sgn of [1, -1]) {
      const pts: Vector3[] = [];
      const n = 6;
      for (let i = 0; i <= n; i++) {
        const u = i / n - 0.5; // inner → outer
        const th = 90 * DEG - sgn * (24 * P.eyeSpacing + u * 22) * DEG;
        const arch = (0.25 - u * u) * 0.022 - u * tilt * 0.06;
        head.surf(head.m('brow') + (arch + (face.eyes === 'tall' ? 0.012 : 0)) * P.eyeSize, th, _p, _n);
        pts.push(_p.clone().addScaledVector(_n, 0.0015 * hs));
      }
      sweep(c.m('brow'), pts, (fr) => [0.0042 * hs * thick * (1 - 0.5 * Math.abs(fr - 0.45)), 0.0032 * hs], hd, { caps: true, cols: 6, up: new Vector3(0, 0, 1) });
    }
  }

  if (P.noseSize > 0.05) {
    const ns = P.noseSize * hs;
    head.surf(head.m('nose') + 0.012, 90 * DEG, _p, _n);
    ball(c.m(skin), facing(_p.clone().add(new Vector3(0, 0, -0.004 * hs)), new Vector3(0, -0.25, 1), [0.0125 * ns, 0.014 * ns, 0.017 * ns]), hd, { rows: 7, cols: 12 });
  }

  if (face.mouth !== 'none') {
    if (face.mouth === 'open') {
      head.surf(head.m('mouth'), 90 * DEG, _p, _n);
      ball(c.m('mouth'), facing(_p.clone().addScaledVector(_n, -0.0035 * hs), _n, [0.016 * hs, 0.011 * hs, 0.005 * hs]), hd, { rows: 6, cols: 14 });
    } else {
      const curve = face.mouth === 'smile' ? 1 : face.mouth === 'frown' ? -0.8 : 0;
      const pts: Vector3[] = [];
      const n = 10;
      for (let i = 0; i <= n; i++) {
        const u = (i / n) * 2 - 1;
        head.surf(head.m('mouth') + curve * (u * u - 0.4) * 0.03, (90 + u * 17) * DEG, _p, _n);
        pts.push(_p.clone().addScaledVector(_n, 0.0004 * hs));
      }
      sweep(c.m('mouth'), pts, (fr) => [0.0034 * hs * (0.55 + 0.9 * Math.sin(fr * Math.PI)), 0.0026 * hs], hd, { caps: true, cols: 6, up: new Vector3(0, 0, 1) });
    }
  }

  if (!c.hideEars) {
    const es2 = P.earSize * hs;
    const point = P.earPoint;
    for (const sgn of [1, -1]) {
      head.surf(head.m('ears'), sgn > 0 ? 4 * DEG : 176 * DEG, _p, _n);
      const pos = _p.clone().add(new Vector3(-sgn * 0.004 * hs, 0, -0.006 * hs));
      const m = facing(pos, new Vector3(sgn * 0.94, 0, -0.34), [0.017 * es2, 0.03 * es2, 0.008 * es2]);
      ball(c.m(skin), m, hd, {
        rows: 8,
        cols: 12,
        warp: (p) => {
          // pull the top up and back into a point
          if (point > 0 && p.y > 0) {
            const k = p.y * p.y * point;
            p.y += k * 1.9;
            p.x -= k * 1.1;
            p.x *= 1 - 0.55 * k;
            p.z *= 1 - 0.3 * k;
          }
        },
      });
    }
  }
  return null;
}

/** A mitten thumb. `grow` puffs it out for gloves. */
export function thumb(c: Ctx, channel: string, sgn: number, grow: number): void {
  if (REAL()) return finger(c, channel, sgn, 'Thumb', grow);
  const d = c.d;
  const hd = d.handLen / 0.172;
  const bone = sgn > 0 ? 'LeftHand' : 'RightHand';
  const base = new Vector3((d.wristX + 0.028 * hd) * sgn, d.shoulderY - 0.004 * hd, 0.03 * hd);
  const mid = new Vector3((d.wristX + 0.058 * hd) * sgn, d.shoulderY - 0.008 * hd, 0.058 * hd);
  const tip = new Vector3((d.wristX + 0.088 * hd) * sgn, d.shoulderY - 0.014 * hd, 0.07 * hd);
  const pts = [base, base.clone().lerp(mid, 0.5), mid, mid.clone().lerp(tip, 0.55), tip];
  sweep(c.m(channel), pts, (f) => lerp(0.0165, 0.0115, f) * hd + grow, c.rigid(bone), { caps: true, cols: 8 });
}

/** Four loosely curled fingers. `grow` puffs them out for gloves. */
export function fingers(c: Ctx, channel: string, sgn: number, grow: number): void {
  if (REAL()) {
    for (const f of FINGERS) if (f !== 'Thumb') finger(c, channel, sgn, f, grow);
    return;
  }
  const d = c.d;
  const hd = d.handLen / 0.172;
  const bone = sgn > 0 ? 'LeftHand' : 'RightHand';
  const zs = [0.031, 0.0105, -0.0105, -0.0305];
  const lens = [0.07, 0.079, 0.073, 0.057];
  for (let i = 0; i < 4; i++) {
    const pts: Vector3[] = [];
    const p = new Vector3(d.wristX + 0.074 * hd, d.shoulderY - 0.002 * hd, zs[i] * hd);
    let ang = 6 * DEG;
    const seg = (lens[i] * hd) / 3;
    pts.push(p.clone());
    for (let j = 0; j < 4; j++) {
      const step = j === 0 ? 0.03 * hd : seg;
      p.x += Math.cos(ang) * step;
      p.y -= Math.sin(ang) * step;
      p.z += zs[i] * 0.06 * step * 10;
      pts.push(p.clone());
      ang += (j === 0 ? 10 : 24) * DEG;
    }
    for (const q of pts) q.x *= sgn;
    sweep(c.m(channel), pts, (f) => lerp(0.0112, 0.0088, f) * hd + grow, c.rigid(bone), { caps: true, cols: 7 });
  }
}

/**
 * One jointed finger (or the thumb): a tapered sweep with a little swell at
 * each knuckle, weighted to its three bones. `grow` puffs it out for gloves.
 */
export function finger(c: Ctx, channel: string, sgn: number, name: FingerName, grow = 0): void {
  const L = c.rig.fingers[name];
  const side = sgn > 0 ? 'Left' : 'Right';
  const [l0, l1, l2] = L.len;
  const total = l0 + l1 + l2;
  const r0 = L.radius;
  const thumbK = name === 'Thumb' ? 1.25 : 1;
  // stations along the finger (distance from the knuckle) and their radii
  const st: [number, number][] = [];
  const add = (s: number, r: number) => st.push([s, r + grow]);
  add(-0.014 * thumbK * (r0 / 0.0086), r0 * 1.12 * thumbK);
  add(0, r0 * 1.1 * thumbK);
  add(l0 * 0.5, r0 * (name === 'Thumb' ? 1.08 : 0.98));
  add(l0 - r0 * 0.5, r0 * 1.0);
  add(l0, r0 * 1.05);
  add(l0 + r0 * 0.5, r0 * 0.97);
  add(l0 + l1 * 0.55, r0 * 0.9);
  add(l0 + l1, r0 * 0.95);
  add(l0 + l1 + l2 * 0.4, r0 * 0.86);
  const rt = r0 * 0.8 + grow;
  const tc = total - r0 * 0.8;
  add(tc, rt);
  for (const k of [0.45, 0.75, 0.93]) st.push([tc + rt * k, rt * Math.sqrt(1 - k * k)]);
  const pts = st.map(([s]) => {
    const p = L.base.clone().addScaledVector(L.dir, s);
    p.x *= sgn;
    return p;
  });
  const hand = BONE_INDEX[(side + 'Hand') as BoneName];
  const b0 = BONE_INDEX[(side + name + 'Proximal') as BoneName];
  const b1 = BONE_INDEX[(side + name + 'Intermediate') as BoneName];
  const b2 = BONE_INDEX[(side + name + 'Distal') as BoneName];
  const skins: Skin[] = st.map(([s]) => {
    const w = new Float32Array(BONE_COUNT);
    const a = smoothstep(-0.007, 0.006, s);
    const b = smoothstep(l0 - 0.006, l0 + 0.006, s);
    const d2 = smoothstep(l0 + l1 - 0.005, l0 + l1 + 0.005, s);
    w[hand] = 1 - a;
    w[b0] = a * (1 - b);
    w[b1] = a * b * (1 - d2);
    w[b2] = a * b * d2;
    return w;
  });
  const n = st.length;
  const at = (f: number) => Math.min(n - 1, Math.max(0, Math.round(f * (n - 1))));
  // slightly flattened, like a real finger
  sweep(c.m(channel), pts, (f) => [st[at(f)][1] * 1.04, st[at(f)][1] * 0.92], (_p2, f) => skins[at(f)], { caps: true, cols: Math.max(6, Math.round(8 * c.detail)), up: new Vector3(0, 1, 0) });
}
