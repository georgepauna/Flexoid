import { stumpCap } from '../limbs';
import { Vector3 } from 'three';
import { sweep } from '../core/builder';
import { clamp, DEG } from '../core/math';
import { Cover, Ctx } from '../parts/types';
import { BONE_COUNT, BONE_INDEX, BoneName, FINGERS, FingerName, Skin } from '../core/bones';
import { smoothstep } from '../core/math';
import { TubeName } from '../core/rig';
import { makeRing, Tube } from '../core/tube';
import { buildHeadGrid, drawEar, drawHead, eyePlace, FE, HeadGrid, noseTip } from './head';
import { shoulderSkin, shoulderBlend, SINK } from './shoulder';
import { bareHand, HAND_FINE } from './hand';

export interface FaceOptions {
  mouth: 'smile' | 'neutral' | 'frown' | 'open';
  brows: 'soft' | 'thin' | 'thick' | 'angry' | 'worried' | 'none';
  eyes: 'round' | 'tall' | 'sleepy' | 'narrow';
  /** Beard shadow painted on the jaw. */
  stubble: 'none' | 'light' | 'heavy';
  /** How much ink is drawn into the face: just the features, the main planes, every furrow, or the lines of old age as well. */
  lines: 'none' | 'light' | 'heavy' | 'aged';
  /** How the upper eyelid is drawn: one plain line, or a heavy lash line that runs out into a wing. */
  lashes: 'plain' | 'full';
}

export const FACE_OPTIONS: { [K in keyof FaceOptions]: FaceOptions[K][] } = {
  mouth: ['neutral', 'smile', 'frown', 'open'],
  brows: ['soft', 'thin', 'thick', 'angry', 'worried', 'none'],
  eyes: ['round', 'tall', 'sleepy', 'narrow'],
  stubble: ['none', 'light', 'heavy'],
  lines: ['none', 'light', 'heavy', 'aged'],
  lashes: ['plain', 'full'],
};

export const DEFAULT_FACE: FaceOptions = { mouth: 'neutral', brows: 'soft', eyes: 'round', stubble: 'none', lines: 'light', lashes: 'plain' };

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
  // life-size scale: the eyes sit in their sockets, the nose stands proud of the face
  const U = c.d.hh / 0.235;
  const x = eyePlace(P).xc * U;
  head.surf(head.m('eyes'), Math.acos(Math.min(1, x / (0.074 * U))), _p, _n);
  // (at the height of the eye line itself, where the pupils are: what is worn on the eyes is centred on them, not on the brow)
  const eyeL = new Vector3(x, c.d.chinY + FE * c.d.hh, _p.z - 0.0043 * U);
  const eyeR = new Vector3(-x, eyeL.y, eyeL.z);
  head.surf(head.m('ears'), 0, _p, _n);
  const earL = _p.clone().add(new Vector3(0.002 * U, 0.02 * U, -0.012 * U));
  const nose = noseTip(c);
  head.surf(head.m('mouth'), 90 * DEG, _p, _n);
  const mouth = _p.clone();
  return { eyeL, eyeR, eyeDir: new Vector3(0, 0, 1), eyeR0: 0.019 * U, earL, nose, mouth };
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

export function buildBody(c: Ctx, face: FaceOptions, covers: Cover[]): HeadGrid {
  const { t, d } = c;
  const P = c.rig.params;
  const hs = d.hs;
  const skin = 'skin';
  type Warp = (p: Vector3, k: number, theta: number, t: number) => void;
  const draw = (name: TubeName, rows: number | ((t: number) => number), warp?: Warp, cols?: number, weights?: (s: Skin, p: Vector3) => void) => {
    const sk = weights ? (s: Skin, _k: number, _th: number, _t: number, p: Vector3) => weights(s, p) : undefined;
    for (const [from, to] of visible(covers, name)) c.loft(skin, name, { from, to, rows, warp, cols, skin: sk });
  };
  const both = (a: Warp, b?: Warp): Warp => (b ? (p, k, th, t) => (a(p, k, th, t), b(p, k, th, t)) : a);

  // extra rows where the legs meet the pelvis keep that crease clean
  const belt = t.torso.m('belt');
  const torsoWarp = anatomy(c);
  // The skin of the shoulder hangs partly from the upper arm, more so the further
  // out it is. The torso and a bare arm both take their weights from this one
  // field, so where they meet they move as one skin in any pose.
  const shSkin = shoulderSkin(c);
  const armShare = shSkin.share;
  const torsoWeights = shSkin.torso;
  const torsoRows = (tt: number) => (tt < belt ? 84 : 110);
  draw('torso', torsoRows, torsoWarp, 88, torsoWeights);
  // a limb whose root is on show starts exactly where it comes out of the torso
  const torsoSpans = visible(covers, 'torso');
  /** The rows the torso is drawn with between two heights, where all of that stretch is on show. */
  const torsoGrid = (y0: number, y1: number): number[] | null => {
    const span = torsoSpans.find(([a, b]) => t.torso.sOf(a) <= y0 + 2e-3 && t.torso.sOf(b) >= y1 - 2e-3);
    if (!span) return null;
    const rows = t.torso.stations(span[0], span[1], (tt) => torsoRows(tt) * c.detail);
    return rows.filter((tt, i) => {
      const y = t.torso.sOf(tt);
      const yPrev = t.torso.sOf(rows[Math.max(0, i - 1)]);
      const yNext = t.torso.sOf(rows[Math.min(rows.length - 1, i + 1)]);
      return Math.max(y, yPrev, yNext) >= y0 - 0.05 && Math.min(y, yPrev, yNext) <= y1 + 0.05;
    });
  };
  const tw = new Float32Array(BONE_COUNT);
  const drawLimb = (
    name: TubeName,
    split: number,
    joined: number[] | null,
    /** Over how many metres the limb's edge, held by the torso's bones, hands over to its own; 0 for an arm, which shares the shoulder's weights instead. */
    blend: number,
    warp: Warp,
    cols: number,
    root: { on: boolean; skin: (s: Skin, p: Vector3) => void },
    end?: { t: number[]; bone: BoneName },
  ) => {
    const tube = t[name];
    const len = Math.abs(tube.length);
    const n = c.n(cols);
    const col = (theta: number) => ((Math.round((theta / (Math.PI * 2)) * n) % n) + n) % n;
    const density = (tt: number) => (tt < split ? 170 : 84) * c.detail;
    for (const [from, to] of visible(covers, name)) {
      const cutHere = !!joined && from <= 1e-3 && to >= split + 0.05;
      const endHere = !!end && to > 1 - 1e-3;
      // under a garment that covers its root the limb keeps the tube's own shape and weights, as the garment does
      root.on = from <= 1e-3;
      if (!cutHere && !endHere) {
        c.loft(skin, name, { from, to, rows: (tt) => (tt < split ? 170 : 84), warp, cols, skin: (s, _k, _th, _t, p) => root.skin(s, p) });
        continue;
      }
      let cut: number[] = [];
      let hold: number[] = [];
      if (cutHere) {
        // each column starts on the torso's skin as drawn, traced in from where the limb is surely clear of it
        const raw = entry(tube, warp, split, 0, 16, n, t.torso, torsoWarp, joined!, c.n(88));
        // Where the two surfaces run into each other at a tangent the crossing is ill-defined and
        // jumps from column to column: no column may start later than the median of its neighbours.
        cut = raw.map((v, j) => {
          const near = [-2, -1, 0, 1, 2].map((k) => raw[(j + k + n) % n]).sort((a, b) => a - b);
          return Math.min(v, near[2]);
        });
        // the edge is held by the torso's bones, so the join stays shut in any pose; from there the limb's own take over
        hold = cut.map((_, j) => Math.max(cut[(j + n - 2) % n], cut[(j + n - 1) % n], cut[j], cut[(j + 1) % n], cut[(j + 2) % n]));
      }
      const sk = (s: Skin, _k: number, theta: number, tt: number, p: Vector3) => {
        const j = col(theta);
        if (cutHere && blend > 0) {
          const w = 1 - smoothstep(0, blend, (tt - hold[j]) * len);
          if (w > 0) {
            t.torso.skin(t.torso.tOf(p.y), tw);
            torsoWeights(tw, p);
            for (let i = 0; i < BONE_COUNT; i++) s[i] = s[i] * (1 - w) + tw[i] * w;
          }
        } else if (cutHere) {
          // the arm takes the shoulder's weights: its own as far as the upper arm has a share, the torso's for the rest
          for (const sd of ['Left', 'Right'] as const) {
            s[BONE_INDEX[`${sd}UpperArm`]] += s[BONE_INDEX[`${sd}Shoulder`]];
            s[BONE_INDEX[`${sd}Shoulder`]] = 0;
          }
          const a = armShare(p, true);
          if (a < 1) {
            t.torso.skin(t.torso.tOf(p.y), tw);
            for (let i = 0; i < BONE_COUNT; i++) s[i] = s[i] * a + tw[i] * (1 - a);
          }
        } else root.skin(s, p);
        if (endHere) {
          // the far edge is held by what it runs into
          const w = 1 - smoothstep(0, 0.03, (end!.t[j] - tt) * len);
          if (w > 0) {
            for (let i = 0; i < BONE_COUNT; i++) s[i] *= 1 - w;
            s[BONE_INDEX[end!.bone]] += w;
          }
        }
      };
      // rows: close together from the root to `split`, then at the tube's own stations
      const a0 = cutHere ? cut.reduce((a, b) => a + b, 0) / n : from;
      const b0 = endHere ? end!.t.reduce((a, b) => a + b, 0) / n : to;
      const ks: number[] = [];
      let first = a0;
      if (cutHere) {
        const nRoot = Math.max(6, Math.round((split - a0) * 190 * c.detail));
        for (let i = 0; i < nRoot; i++) ks.push(((split - a0) / (b0 - a0)) * (i / nRoot));
        first = split;
      }
      for (const st of tube.stations(first, b0, density)) ks.push(clamp((st - a0) / (b0 - a0), 0, 1));
      c.loft(skin, name, {
        from: cutHere ? (theta) => cut[col(theta)] : from,
        to: endHere ? (theta) => end!.t[col(theta)] : to,
        ks,
        warp,
        cols,
        skin: sk,
      });
    }
  };
  // a limb that is missing ends in a closed stump; an arm's shows in the cuff of a sleeve, a leg's is under the cloth closed over it
  const closeStump = (name: TubeName, warp: Warp, cols: number) => {
    const st = c.stumps.find((x) => x.tube === t[name]);
    if (!st) return;
    if (!visible(covers, name).some(([a, b]) => a < st.t - 1e-3 && b > st.t - 2e-3)) {
      if (st.limb === 'leg') return;
      c.loft(skin, name, { from: st.t - 0.07 / Math.abs(st.tube.length), to: st.t, rows: 84, warp, cols });
    }
    stumpCap(c.m(skin), st, { warp }, c.n(cols));
  };
  const floor = (p: Vector3) => {
    if (p.y < 0) p.y = 0;
  };
  const allHand = (s: 'L' | 'R') => ((v) => v.length === 1 && v[0][0] < 1e-3 && v[0][1] > 1 - 1e-3)(visible(covers, `hand${s}`));
  for (const s of ['L', 'R'] as const) {
    const sgn = s === 'L' ? 1 : -1;
    // arms and legs grow out of the torso: dense rows where they leave it
    const side = s === 'L' ? 'Left' : 'Right';
    const armRoot = limbRoot(c, 'arm', sgn);
    const armWarp = both(armAnatomy(c, sgn), armRoot.warp);
    // above a bare hand the forearm stops where it goes under the hand's skin
    const hand = visible(covers, `hand${s}`);
    const wrist =
      hand.length && hand[0][0] < 1e-3
        ? { t: entry(t[`arm${s}`], armWarp, t[`arm${s}`].m('wrist', -0.05), 1, 8, c.n(32), t[`hand${s}`], undefined, t[`hand${s}`].stations(0, 1, 150 * c.detail), c.n(28)), bone: `${side}Hand` as BoneName }
        : undefined;
    drawLimb(`arm${s}`, 0.24, torsoGrid(d.shoulderY - 0.09, d.shoulderY + 0.07), 0, armWarp, 32, armRoot, wrist);
    closeStump(`arm${s}`, armWarp, 32);
    // a hand bare from wrist to fingertips is one skin of its own; under a glove or a stump it is the tube as far as it shows
    if (allHand(s)) bareHand(c, skin, 'nail', s, c.has('gloves', 'onhand'));
    if (!allHand(s) || c.detail < HAND_FINE) draw(`hand${s}`, 150, undefined, 28);
    const bare = visible(covers, `foot${s}`);
    const whole = bare.length === 1 && bare[0][0] < 1e-3 && bare[0][1] > 1 - 1e-3;
    const legRoot = limbRoot(c, 'leg', sgn);
    const legWarp = both(both(legAnatomy(c, sgn), legRoot.warp), whole ? ankle(c, sgn) : undefined);
    const footWarp = both(bareFoot(c, sgn), instep(c, s, sgn));
    // above a bare foot the shin stops where it goes under the foot's skin
    const footRows = t[`foot${s}`].stations(0, 1, (tt) => (tt < 0.36 ? 90 : 26) * c.detail);
    const end = whole
      ? { t: entry(t[`leg${s}`], legWarp, t[`leg${s}`].m('ankle', -0.1), 1, 8, c.n(36), t[`foot${s}`], footWarp, footRows, c.n(40)), bone: `${side}Foot` as BoneName }
      : undefined;
    drawLimb(`leg${s}`, 0.19, torsoGrid(t.torso.sOf(0), d.hipY + 0.02), 0.05, legWarp, 36, legRoot, end);
    closeStump(`leg${s}`, legWarp, 36);
    if (whole) {
      // a whole bare foot gets toes and a slimmer ankle
      c.loft(skin, `foot${s}`, { from: 0, to: 1, rows: (tt) => (tt < 0.36 ? 90 : 26), cols: 40, warp: footWarp });
      toes(c, skin, s, sgn);
    } else draw(`foot${s}`, 14, floor);
  }

  // ---- thumbs (only when the hand itself is visible) --------------------------
  c.sides((side, sgn, bone) => {
    const vis = visible(covers, `hand${side}` as TubeName);
    if (!vis.length || vis[0][0] > 0.2) return;
    if (allHand(side)) return;
    thumb(c, skin, sgn, 0);
    fingers(c, skin, sgn, 0);
  });

  const grid = buildHeadGrid(c, face);
  drawHead(c, grid);
  if (!c.hideEars) for (const sgn of [1, -1]) drawEar(c, sgn);
  return grid;
}

/** The thumb. `grow` puffs it out for gloves. */
export function thumb(c: Ctx, channel: string, sgn: number, grow: number): void {
  finger(c, channel, sgn, 'Thumb', grow);
}

/** The four fingers. `grow` puffs them out for gloves. */
export function fingers(c: Ctx, channel: string, sgn: number, grow: number): void {
  for (const f of FINGERS) if (f !== 'Thumb') finger(c, channel, sgn, f, grow);
}

/**
 * One jointed finger (or the thumb) as a glove or a made hand has it: a tapered sweep with a little swell at
 * each knuckle, weighted to its three bones. `grow` puffs it out for gloves.
 */
export function finger(c: Ctx, channel: string, sgn: number, name: FingerName, grow = 0): void {
  const L = c.rig.fingers[name];
  const side = sgn > 0 ? 'Left' : 'Right';
  const [l0, l1, l2] = L.len;
  const total = l0 + l1 + l2;
  const r0 = L.radius;
  // stations along the finger (distance from the knuckle) and their radii
  const st: [number, number][] = [];
  const add = (s: number, r: number) => st.push([s, r + grow]);
  if (name === 'Thumb') {
    // the ball of the thumb: a wide root that runs into the palm instead of sticking out of it
    add(-0.013 * (r0 / 0.0115), r0 * 1.22);
    add(0, r0 * 1.44);
    add(l0 * 0.24, r0 * 1.34);
    add(l0 * 0.5, r0 * 1.12);
  } else {
    add(-0.014 * (r0 / 0.0086), r0 * 1.12);
    add(0, r0 * 1.1);
    add(l0 * 0.5, r0 * 0.98);
  }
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
  sweep(c.m(channel), pts, (f) => [st[at(f)][1] * (name === 'Thumb' ? 0.8 + 0.12 * smoothstep(0, l0 * 0.6, st[at(f)][0]) : 0.92), st[at(f)][1] * 1.04], (_p2, f) => skins[at(f)], { caps: true, cols: Math.max(6, Math.round(12 * c.detail)), up: new Vector3(0, 1, 0) });
}

/**
 * Surface anatomy for bare skin: collarbones, chest, the line down the
 * stomach, navel, spine and shoulder blades. Every bump stays under the
 * thinnest clothing layer, so garments still cover it.
 */
function anatomy(c: Ctx): (p: Vector3, k: number, theta: number, t: number) => void {
  const d = c.d;
  const P = c.rig.params;
  const g = (x: number, sx: number, y: number, sy: number) => Math.exp(-(x * x) / (sx * sx) - (y * y) / (sy * sy));
  const sh = P.shoulders;
  const lean = 1 - 0.7 * P.belly;
  // chest plates and a six-pack are not drawn on a body with a bust
  const bust = c.rig.bust;
  const soft = 1 - smoothstep(0, 0.25, P.bust);
  const wallAt = new Vector3();
  const wallRing = makeRing();
  const pecY = d.hipY + 0.405;
  // the chest runs onto the arm: an arc tangent to both, instead of a seam
  const torso = c.t.torso;
  const sp = new Vector3();
  const nT = new Vector3();
  const blend = shoulderBlend(c);
  const info = { past: 0 };
  const shoulder = (p: Vector3, theta: number, t: number): void => {
    if (Math.abs(p.x) < d.shX - 0.1 || Math.abs(p.y - d.shoulderY) > 0.13) return;
    torso.surf(t, theta, sp, nT);
    const lift = blend(p, nT, info);
    if (lift > 0) p.addScaledVector(nT, lift);
    if (info.past > 0) {
      // under the arm's skin the torso drops away towards the arm's axis, so the two never lie in each other
      const dy = p.y - d.shoulderY;
      const q = Math.hypot(dy, p.z);
      const dive = Math.min(0.014 * smoothstep(0, 0.02, info.past), q * 0.5);
      if (q > 1e-5) {
        p.y -= (dy / q) * dive;
        p.z -= (p.z / q) * dive;
      }
    }
  };
  const muscle = (p: Vector3, theta: number, t: number): void => {
    shoulder(p, theta, t);
    if (p.y > d.shoulderY + 0.07 || p.y < d.hipY - 0.1) return;
    const r = Math.hypot(p.x, p.z);
    if (r < 1e-4) return;
    const ax = Math.abs(p.x);
    let h = 0;
    if (p.z > 0) {
      const f = smoothstep(0, 0.03, p.z);
      // collarbones rise gently from the notch to the shoulders
      const cy = d.shoulderY + 0.042 + 0.01 * smoothstep(0.02, 0.15 * sh, ax);
      h += 0.006 * Math.exp(-((p.y - cy) * (p.y - cy)) / (0.006 * 0.006)) * smoothstep(0.012, 0.03, ax) * (1 - smoothstep(0.13 * sh, 0.165 * sh, ax)) * f;
      h -= 0.003 * g(p.x, 0.014, p.y - (d.shoulderY + 0.05), 0.012) * f;
      // chest: two soft plates with a groove between and a crease below
      // chest: two slabs, each with a lower edge that sweeps up and out into the armpit, a groove between them
      const u = ax / d.shX;
      const yLow = d.shoulderY - 0.135 + (u > 0.42 ? 0.3 * (u - 0.42) * (u - 0.42) : 0.1 * (0.42 - u) * (0.42 - u));
      const slab = smoothstep(yLow - 0.004, yLow + 0.02, p.y) * (1 - smoothstep(d.shoulderY - 0.02, d.shoulderY + 0.035, p.y)) * smoothstep(0.006, 0.035, ax);
      // their outer edge is thick where it runs up into the arm: the front wall of the armpit
      // (kept low enough to stay under the edge of a vest's armhole)
      const wall = g(ax - (d.shX - 0.05), 0.03, p.y - (d.shoulderY - 0.045), 0.05) * smoothstep(0.01, 0.05, p.z);
      h += soft * 0.0075 * slab * f * (1 - 0.55 * wall) + Math.max(soft, 0.5) * 0.0042 * wall;
      // the ribs stand back from them
      h -= 0.006 * soft * lean * (1 - smoothstep(yLow - 0.008, yLow + 0.004, p.y)) * smoothstep(yLow - 0.075, yLow - 0.012, p.y) * f;
      h -= 0.006 * soft * Math.exp(-(p.x * p.x) / (0.009 * 0.009)) * smoothstep(d.chestY + 0.01, d.chestY + 0.05, p.y) * (1 - smoothstep(d.shoulderY - 0.03, d.shoulderY + 0.02, p.y)) * f;
      // stomach
      h -= 0.004 * lean * (0.55 + 0.45 * soft) * Math.exp(-(p.x * p.x) / (0.007 * 0.007)) * smoothstep(d.hipY + 0.13, d.hipY + 0.17, p.y) * (1 - smoothstep(d.chestY, d.chestY + 0.04, p.y)) * f;
      // a drawn six-pack: three grooves across, one down each side
      const abs = lean * soft * f;
      for (const gy of [0.185, 0.235, 0.285]) h -= 0.0032 * abs * Math.exp(-Math.pow((p.y - d.hipY - gy) / 0.006, 2)) * (1 - smoothstep(0.045, 0.07, ax));
      h -= 0.003 * abs * Math.exp(-Math.pow((ax - 0.066 - 0.05 * (p.y - d.hipY - 0.2)) / 0.007, 2)) * smoothstep(d.hipY + 0.11, d.hipY + 0.15, p.y) * (1 - smoothstep(d.hipY + 0.3, d.hipY + 0.335, p.y));
      h -= 0.0055 * g(p.x, 0.007, p.y - (d.hipY + 0.115), 0.006) * f;
      h += 0.002 * lean * g(ax - 0.12, 0.03, p.y - (d.hipY + 0.06), 0.03) * f;
    } else {
      const f = smoothstep(0, 0.03, -p.z);
      h -= 0.0065 * Math.exp(-(p.x * p.x) / (0.01 * 0.01)) * smoothstep(d.hipY + 0.04, d.hipY + 0.1, p.y) * (1 - smoothstep(d.shoulderY - 0.02, d.shoulderY + 0.04, p.y)) * f;
      h += 0.007 * g(ax - 0.09 * sh, 0.045, p.y - (d.hipY + 0.41), 0.055) * f;
      h -= 0.006 * Math.exp(-(p.x * p.x) / (0.011 * 0.011)) * smoothstep(d.hipY - 0.1, d.hipY - 0.06, p.y) * (1 - smoothstep(d.hipY, d.hipY + 0.045, p.y)) * f;
      // dimples above the seat
      h -= 0.002 * g(ax - 0.035, 0.012, p.y - (d.hipY + 0.07), 0.012) * f;
    }
    p.x += (p.x / r) * h;
    p.z += (p.z / r) * h;
  };
  if (!bust) return (p, _k, theta, t) => muscle(p, theta, t);
  // the drawing goes on the chest wall, and the bust on that: bare, with the hollow between that cloth would span
  return (p, _k, theta, t) => {
    Tube.ringPoint(torso.ring(t, wallRing), torso.u, torso.v, theta, wallAt);
    p.copy(wallAt);
    muscle(p, theta, t);
    bust.lift(p, 0, wallAt);
  };
}

const lobe = (dot: number, w: number) => Math.exp((-2 * (1 - dot)) / (w * w));
const bump = (x: number, x0: number, s: number) => Math.exp(-((x - x0) * (x - x0)) / (s * s));
const run = (x: number, a: number, b: number, s: number) => smoothstep(a, a + s, x) * (1 - smoothstep(b - s, b, x));

/**
 * Drawn muscle on a bare arm (T-pose, palm down: biceps to the front, triceps
 * behind, the deltoid on top): low swells with narrow grooves between them,
 * which the light and the ink lines pick out.
 */
function armAnatomy(c: Ctx, sgn: number): (p: Vector3) => void {
  const d = c.d;
  const E = d.elbowX - d.shX;
  const W = d.wristX - d.shX;
  const F = W - E;
  // drawn fainter on a body with a bust, as its chest is
  const strength = 1.4 * (1 - 0.35 * smoothstep(0, 0.25, c.rig.params.bust));
  return (p) => {
    const xa = sgn * p.x - d.shX;
    if (xa < 0 || xa > W + 0.01) return;
    const dy = p.y - d.shoulderY;
    const q = Math.hypot(dy, p.z);
    if (q < 1e-5) return;
    const up = dy / q;
    const fr = p.z / q;
    let h = 0;
    // deltoid: a cap that ends in a point half way down the upper arm
    const edge = E * 0.5 - 0.045 * (1 - up);
    h += 0.0045 * run(xa, 0.0, edge, 0.03) * smoothstep(-0.3, 0.5, up);
    h -= 0.003 * bump(xa, edge + 0.004, 0.007) * smoothstep(-0.35, 0.2, up);
    // biceps, triceps, and the grooves between them inside and outside the arm
    h += 0.006 * bump(xa, E * 0.6, E * 0.2) * lobe(fr * 0.95 + up * 0.3, 0.75);
    h += 0.0045 * bump(xa, E * 0.52, E * 0.22) * lobe(-fr * 0.95 + up * 0.3, 0.75);
    h -= 0.003 * run(xa, E * 0.32, E * 0.92, 0.03) * lobe(-up, 0.2);
    h -= 0.0026 * run(xa, edge + 0.01, E * 0.9, 0.025) * lobe(up * 0.86 - fr * 0.5, 0.18);
    // elbow: the point behind, the crease in front
    h += 0.0055 * bump(xa, E + 0.002, 0.016) * lobe(-fr, 0.5);
    h -= 0.0028 * bump(xa, E - 0.004, 0.006) * lobe(fr, 0.65);
    // forearm: the long muscle over the top, tendon lines to the wrist, the knob of the wrist
    h += 0.005 * bump(xa, E + F * 0.22, F * 0.2) * lobe(up * 0.6 + fr * 0.8, 0.7);
    h += 0.003 * bump(xa, E + F * 0.3, F * 0.22) * lobe(-up * 0.7 - fr * 0.7, 0.7);
    h -= 0.0024 * run(xa, E + 0.03, W - 0.04, 0.03) * lobe(up * 0.95 - fr * 0.31, 0.19);
    h -= 0.0024 * run(xa, E + 0.06, W - 0.015, 0.03) * lobe(-up, 0.19);
    h += 0.003 * bump(xa, W - 0.014, 0.01) * lobe(up * 0.7 - fr * 0.7, 0.4);
    h *= strength;
    p.y += up * h;
    p.z += fr * h;
  };
}

/** Drawn muscle on a bare leg: thigh muscles above a kneecap, a split calf, the edge of the shin. */
function legAnatomy(c: Ctx, sgn: number): (p: Vector3) => void {
  const d = c.d;
  const K = d.legU;
  const cx = d.hipX * sgn;
  return (p) => {
    const dn = d.hipY - p.y;
    if (dn < 0.06 || p.y < d.ankleY + 0.03) return;
    const dx = (p.x - cx) * sgn;
    const q = Math.hypot(dx, p.z);
    if (q < 1e-5) return;
    const o = dx / q;
    const f = p.z / q;
    const m = smoothstep(0.06, 0.13, dn);
    let h = 0;
    // thigh: outer sweep, the teardrop above the inner knee, two grooves framing the middle muscle
    h += 0.0045 * bump(dn, K - 0.14, 0.08) * lobe(o * 0.8 + f * 0.6, 0.55);
    h += 0.0055 * bump(dn, K - 0.07, 0.04) * lobe(-o * 0.72 + f * 0.69, 0.45);
    h -= 0.003 * run(dn, 0.14, K - 0.05, 0.05) * lobe(o * 0.4 + f * 0.92, 0.15);
    h -= 0.0028 * run(dn, 0.2, K - 0.03, 0.05) * lobe(-o * 0.48 + f * 0.88, 0.15);
    // knee: the cap, hollows either side and below, the crease behind
    h += 0.007 * bump(dn, K - 0.004, 0.022) * lobe(f, 0.42);
    h -= 0.003 * bump(dn, K + 0.03, 0.008) * lobe(f, 0.5);
    h -= 0.0028 * bump(dn, K, 0.028) * (lobe(-o * 0.62 + f * 0.78, 0.13) + lobe(o * 0.62 + f * 0.78, 0.13));
    h -= 0.003 * bump(dn, K, 0.007) * lobe(-f, 0.7);
    // calf: two heads with a split, ending in a step above the tendon
    h += 0.0045 * bump(dn, K + 0.1, 0.05) * (lobe(-o * 0.6 - f * 0.8, 0.5) + 0.8 * lobe(o * 0.6 - f * 0.8, 0.5));
    h -= 0.0026 * run(dn, K + 0.05, K + 0.19, 0.03) * lobe(-f, 0.15);
    h -= 0.0026 * bump(dn, K + 0.2 + 0.025 * o, 0.008) * lobe(-f, 0.85);
    // the edge of the shin bone
    h += 0.0022 * run(dn, K + 0.05, K + d.legL - 0.05, 0.03) * lobe(-o * 0.26 + f * 0.965, 0.13);
    h *= 1.4 * m;
    p.x += sgn * o * h;
    p.z += f * h;
  };
}

/** The top of a bare foot curves up into the shin instead of meeting it at a seam. */
function instep(c: Ctx, side: 'L' | 'R', sgn: number): (p: Vector3, k: number, theta: number, t: number) => void {
  const d = c.d;
  const foot = c.t[`foot${side}`];
  const cx = d.hipX * sgn;
  const l7 = Math.pow(c.rig.params.legs * 1.13, 0.7);
  const rx = 0.035 * l7;
  const rz = 0.038 * l7;
  const sp = new Vector3();
  const nF = new Vector3();
  const R = 0.022;
  return (p, _k, theta, t) => {
    if (p.y < 0.03 || p.y > d.ankleY + 0.07) return;
    const dx = p.x - cx;
    const q = Math.hypot(dx, p.z);
    if (q < 1e-5 || q > 0.09) return;
    const g = Math.hypot(dx / rx, p.z / rz);
    const dist = Math.max(0, q * (1 - 1 / g) + SINK);
    if (dist >= R) return;
    // only skin that faces up: the heel and the sides already run along the shin
    foot.surf(t, theta, sp, nF);
    const top = smoothstep(0.25, 0.7, nF.y);
    if (top <= 0) return;
    // a quarter circle would arrive upright, its last stretch one long ragged step: from 60° on it runs straight,
    // and goes under the shin's skin at a definite angle
    const a = R - dist;
    const a1 = R * 0.866;
    p.y += top * (a <= a1 ? R - Math.sqrt(R * R - a * a) : R * 0.5 + (a - a1) * 1.732);
  };
}

/**
 * How far a point is outside the torso (reference metres, negative inside) and
 * which way is out. The torso is a stack of rings along Y; the nearest surface
 * point is searched over the rings a few centimetres above and below.
 */
function torsoField(torso: Tube): (p: Vector3, out?: Vector3) => number {
  const lo = torso.sOf(0);
  const hi = torso.sOf(1);
  const REACH = 0.06;
  const STEP = 0.004;
  const N = Math.round(REACH / STEP);
  const gs = new Float64Array(2 * N + 1);
  return (p, out) => {
    let best = 1e9;
    let bx = 0, by = 0, bz = 0;
    let g0 = 9, q0 = 0, qx0 = 0, qz0 = 0;
    for (let i = -N; i <= N; i++) {
      const y = p.y + i * STEP;
      if (y < lo || y > hi) {
        gs[i + N] = 9;
        continue;
      }
      const r = torso.ring(torso.tOf(y));
      const dx = p.x - r.c.x;
      const dz = p.z - r.c.z;
      const rx = Math.max(1e-4, dx >= 0 ? r.r[0] : r.r[1]);
      const rz = Math.max(1e-4, dz >= 0 ? r.r[2] : r.r[3]);
      const g = Math.pow(Math.pow(Math.abs(dx) / rx, r.e) + Math.pow(Math.abs(dz) / rz, r.e), 1 / r.e);
      gs[i + N] = g;
      const q = Math.hypot(dx, dz);
      if (i === 0) {
        g0 = g;
        q0 = q;
        qx0 = dx;
        qz0 = dz;
      }
      if (g > 1) {
        // the nearest point of this ring, along the ray from its centre
        const h = q * (1 - 1 / g);
        const dy = i * STEP;
        const dd = Math.hypot(h, dy);
        if (dd < best) {
          best = dd;
          bx = (dx / q) * h;
          by = dy === 0 ? 0 : -dy;
          bz = (dz / q) * h;
        }
      }
    }
    // straight up or down: where the rings stop covering the point
    let vert = 1e9;
    let vs = 0;
    for (let i = 0; i < 2 * N; i++) {
      const a = gs[i], b = gs[i + 1];
      if (a > 1 === b > 1) continue;
      const f = (1 - a) / (b - a);
      const dy = (i - N + f) * STEP;
      if (Math.abs(dy) < vert) {
        vert = Math.abs(dy);
        vs = Math.sign(dy);
      }
    }
    if (g0 > 1) {
      // outside
      if (vert < best) {
        best = vert;
        bx = 0;
        by = -vs * vert;
        bz = 0;
      }
      if (out) {
        // (bx, by, bz) runs from the surface to the point
        const l = Math.hypot(bx, by, bz) || 1;
        out.set(bx / l, by / l, bz / l);
      }
      return Math.min(best, REACH);
    }
    // inside: the nearer of the way out sideways and the way out up or down
    const side = q0 * (1 / Math.max(g0, 1e-3) - 1);
    if (out) {
      // lean towards the nearer way out, without a jump where the two are equally near
      const ws = 1 / (side + 1e-3);
      const wv = vert < 1e8 ? 1 / (vert + 1e-3) : 0;
      out.set((qx0 / (q0 || 1)) * ws, vs * wv, (qz0 / (q0 || 1)) * ws).normalize();
    }
    return -Math.min(side, vert);
  };
}

/**
 * Where each column of a limb meets the skin of what it runs into, going from
 * t0 towards t1: the shin in a bare foot, the forearm in a bare hand, an arm or
 * a leg in the torso (limb t per column, t1 where it never does). The other
 * tube is built as it will be drawn and each column is traced to it in K
 * straight steps, so the limb can stop on that surface instead of running
 * through it.
 */
function entry(
  leg: Tube,
  legWarp: ((p: Vector3, k: number, theta: number, t: number) => void) | undefined,
  t0: number,
  t1: number,
  K: number,
  n: number,
  foot: Tube,
  footWarp: ((p: Vector3, k: number, theta: number, t: number) => void) | undefined,
  ts: number[],
  m: number,
): number[] {
  const TAU = Math.PI * 2;
  const P = new Float32Array(ts.length * m * 3);
  const p = new Vector3();
  for (let i = 0; i < ts.length; i++)
    for (let j = 0; j < m; j++) {
      const th = (j / m) * TAU;
      foot.pos(ts[i], th, p);
      footWarp?.(p, ts[i], th, ts[i]);
      P.set([p.x, p.y, p.z], (i * m + j) * 3);
    }
  // the limb's own extent over the stretch bounds what can matter
  const lo = new Vector3(1e9, 1e9, 1e9);
  const hi = new Vector3(-1e9, -1e9, -1e9);
  const Q = new Float32Array(n * (K + 1) * 3);
  for (let j = 0; j < n; j++)
    for (let i = 0; i <= K; i++) {
      const tt = t0 + ((t1 - t0) * i) / K;
      const th = (j / n) * TAU;
      leg.pos(tt, th, p);
      legWarp?.(p, 0, th, tt);
      Q.set([p.x, p.y, p.z], (j * (K + 1) + i) * 3);
      lo.min(p);
      hi.max(p);
    }
  const tris: number[] = [];
  const inBox = (o: number) => P[o] > lo.x - 0.01 && P[o] < hi.x + 0.01 && P[o + 1] > lo.y - 0.01 && P[o + 1] < hi.y + 0.01 && P[o + 2] > lo.z - 0.01 && P[o + 2] < hi.z + 0.01;
  for (let i = 0; i < ts.length - 1; i++)
    for (let j = 0; j < m; j++) {
      const a = (i * m + j) * 3, b = (i * m + ((j + 1) % m)) * 3, e = a + m * 3, f = b + m * 3;
      if (!(inBox(a) || inBox(b) || inBox(e) || inBox(f))) continue;
      tris.push(a, b, e, b, f, e);
    }
  // each triangle's box, to turn most of them away cheaply
  const box = new Float32Array(tris.length * 2);
  for (let q = 0; q < tris.length; q += 3)
    for (let k = 0; k < 3; k++) {
      const a = P[tris[q] + k], b = P[tris[q + 1] + k], e = P[tris[q + 2] + k];
      box[q * 2 + k] = Math.min(a, b, e);
      box[q * 2 + 3 + k] = Math.max(a, b, e);
    }
  const out: number[] = [];
  const len = Math.abs(leg.length);
  // stop a hair past the surface, so no gap can show
  const past = (Math.sign(t1 - t0) * 0.0008) / len;
  for (let j = 0; j < n; j++) {
    let found = t1;
    search: for (let i = 0; i < K; i++) {
      const o = (j * (K + 1) + i) * 3;
      const ox = Q[o], oy = Q[o + 1], oz = Q[o + 2];
      const dx = Q[o + 3] - ox, dy = Q[o + 4] - oy, dz = Q[o + 5] - oz;
      let best = 2;
      const x0 = Math.min(ox, ox + dx), x1 = Math.max(ox, ox + dx);
      const y0 = Math.min(oy, oy + dy), y1 = Math.max(oy, oy + dy);
      const z0 = Math.min(oz, oz + dz), z1 = Math.max(oz, oz + dz);
      for (let q = 0; q < tris.length; q += 3) {
        const o2 = q * 2;
        if (box[o2] > x1 || box[o2 + 3] < x0 || box[o2 + 1] > y1 || box[o2 + 4] < y0 || box[o2 + 2] > z1 || box[o2 + 5] < z0) continue;
        const a = tris[q], b = tris[q + 1], e = tris[q + 2];
        // Möller–Trumbore, on the segment
        const e1x = P[b] - P[a], e1y = P[b + 1] - P[a + 1], e1z = P[b + 2] - P[a + 2];
        const e2x = P[e] - P[a], e2y = P[e + 1] - P[a + 1], e2z = P[e + 2] - P[a + 2];
        const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
        const det = e1x * px + e1y * py + e1z * pz;
        if (Math.abs(det) < 1e-14) continue;
        const inv = 1 / det;
        const sx = ox - P[a], sy = oy - P[a + 1], sz = oz - P[a + 2];
        const u = (sx * px + sy * py + sz * pz) * inv;
        if (u < 0 || u > 1) continue;
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
        const v = (dx * qx + dy * qy + dz * qz) * inv;
        if (v < 0 || u + v > 1) continue;
        const w = (e2x * qx + e2y * qy + e2z * qz) * inv;
        if (w >= 0 && w <= 1 && w < best) best = w;
      }
      if (best <= 1) {
        found = clamp(t0 + ((t1 - t0) * (i + best)) / K + past, Math.min(t0, t1), Math.max(t0, t1));
        break search;
      }
    }
    out.push(found);
  }
  return out;
}

/**
 * Joins a bare limb to the torso so the skin runs on without a seam: where the
 * limb leaves the torso it flares out to meet the surface at a tangent (the web
 * of the armpit, the crease of the hip), the part inside is tucked just under
 * the skin, and the weights fade from the torso's to the limb's over a few
 * centimetres, so the join stays closed when the limb moves.
 */
function limbRoot(c: Ctx, limb: 'arm' | 'leg', sgn: number): { on: boolean; warp: (p: Vector3) => void; skin: (s: Skin, p: Vector3) => void } {
  const d = c.d;
  const torso = c.t.torso;
  const field = torsoField(torso);
  const n = new Vector3();
  const rad = new Vector3();
  const tw = new Float32Array(BONE_COUNT);
  const arm = limb === 'arm';
  // nothing happens further than this from the joint
  const far = (p: Vector3) => (arm ? Math.abs(p.x) > d.shX + 0.07 : p.y < d.hipY - 0.17);
  // distance of the vertex just warped, for its weights
  let last = 1;
  // outward from the limb's own axis
  const radial = (p: Vector3): number => {
    if (arm) rad.set(0, p.y - d.shoulderY, p.z);
    else rad.set(p.x - sgn * d.hipX, 0, p.z);
    const l = rad.length();
    if (l > 1e-6) rad.multiplyScalar(1 / l);
    return l;
  };
  const self = {
    /** Switched off while a limb is drawn whose root is under a garment. */
    on: true,
    warp(p: Vector3): void {
      last = 1;
      if (!self.on || far(p)) return;
      if (radial(p) < 1e-5) {
        last = -1;
        return;
      }
      if (arm) {
        // the chest comes out to meet the arm (see anatomy); the arm only shares its weights
        last = field(p);
        return;
      }
      // fillet radius: generous where muscle ties in (chest to shoulder, hip crease), tight in the armpit and the crotch
      const R = 0.016 + 0.008 * Math.max(0, rad.z) - 0.006 * Math.max(0, -rad.x * sgn);
      last = field(p, n);
      const dist = last + SINK;
      // the angle between the two surfaces where they meet; nothing to do where they run along each other
      const cos = clamp(rad.dot(n), -0.3, 1);
      if (cos > 0.995) return;
      const sin = Math.sqrt(1 - cos * cos);
      // a circular arc tangent to both: u is the distance back from where it leaves the limb
      const u = (R * (1 - cos) - dist) / sin;
      if (u <= 0) return;
      const uMax = R * sin;
      if (u <= uMax) {
        p.addScaledVector(rad, R - Math.sqrt(R * R - u * u));
        return;
      }
      // past the point where the arc lands on the torso the limb is under the skin: let it settle back
      p.addScaledVector(rad, R * (1 - cos) * (1 - smoothstep(uMax, uMax + 0.03, u)));
    },
    skin(s: Skin, p: Vector3): void {
      if (last >= 1) return;
      radial(p);
      const dist = last;
      const D = arm ? 0.034 - 0.01 * Math.max(0, -rad.y) : 0.045;
      const w = 1 - smoothstep(0, D, dist);
      if (w <= 0) return;
      torso.skin(torso.tOf(p.y), tw);
      for (let i = 0; i < BONE_COUNT; i++) s[i] = s[i] * (1 - w) + tw[i] * w;
    },
  };
  return self;
}

/** Toe layout, life-size, left foot: [offset outwards from the foot axis, z where it leaves the foot, length, radius]. */
const TOES: [number, number, number, number][] = [
  [-0.0295, 0.15, 0.05, 0.0125],
  [-0.008, 0.151, 0.046, 0.0088],
  [0.0098, 0.147, 0.042, 0.0084],
  [0.0265, 0.141, 0.037, 0.008],
  [0.0415, 0.133, 0.031, 0.0074],
];

/** Where the toes leave the foot, at a given offset outwards from the foot axis. */
function toeLine(u: number): number {
  return 0.151 - 0.018 * smoothstep(-0.008, 0.0415, u) * smoothstep(-0.008, 0.0415, u);
}

/** Reshapes the foot tube for bare skin: a blunt front for the toes to grow from, a flatter forefoot and a slim ankle. */
function bareFoot(c: Ctx, sgn: number): (p: Vector3) => void {
  const d = c.d;
  const ft = d.footLen / 0.272;
  const cx = d.hipX * sgn;
  const ankleR = 0.031 * Math.pow(c.rig.params.legs * 1.13, 0.7);
  return (p: Vector3) => {
    const z = p.z / ft;
    const u = ((p.x - cx) * sgn) / ft;
    // forefoot thins towards the toes
    p.y *= 1 - 0.36 * smoothstep(0.09, 0.15, z);
    // blunt, slanted front
    const a = toeLine(u) - 0.012;
    if (z > a) p.z = (a + 0.014 * Math.tanh((z - a) / 0.014)) * ft;
    // the top of the foot tucks inside the shin, so the two meet in a clean line
    const k = smoothstep(0.034, 0.068, p.y) * (1 - smoothstep(0.0, 0.04, z));
    if (k > 0) {
      const dx = p.x - cx;
      const r = Math.hypot(dx, p.z);
      const lim = ankleR - 0.007 + (1 - k) * 0.05;
      if (r > lim) {
        p.x = cx + (dx * lim) / r;
        p.z *= lim / r;
      }
    }
    if (p.y < 0) p.y = 0;
  };
}

/**
 * The shin above a bare foot: it runs straight down into the foot instead of
 * closing off at the ankle, and gets the bony bumps either side.
 */
function ankle(c: Ctx, sgn: number): (p: Vector3) => void {
  const d = c.d;
  const cx = d.hipX * sgn;
  const l7 = Math.pow(c.rig.params.legs * 1.13, 0.7);
  return (p: Vector3) => {
    if (p.y > d.ankleY + 0.05) return;
    const dx0 = p.x - cx;
    const r = Math.hypot(dx0, p.z);
    if (p.y < d.ankleY && r > 1e-5) {
      const ca = dx0 / r;
      const sa = p.z / r;
      const R = 1 / Math.hypot(ca / (0.035 * l7), sa / (0.038 * l7));
      if (r < R) {
        p.x = cx + ca * R;
        p.z = sa * R;
      }
    }
    const dx = (p.x - cx) * sgn;
    const outer = Math.exp(-((p.y - d.ankleY + 0.008) ** 2) / (0.013 * 0.013) - ((p.z + 0.006) ** 2) / (0.014 * 0.014)) * smoothstep(0.012, 0.03, dx);
    const inner = Math.exp(-((p.y - d.ankleY - 0.002) ** 2) / (0.013 * 0.013) - (p.z * p.z) / (0.014 * 0.014)) * smoothstep(0.012, 0.03, -dx);
    p.x += sgn * (0.0055 * outer - 0.005 * inner);
  };
}

/** Five toes, weighted to the foot and toe bones like the foot under them. */
function toes(c: Ctx, channel: string, side: 'L' | 'R', sgn: number): void {
  const d = c.d;
  const ft = d.footLen / 0.272;
  const foot = c.tube('foot', side);
  const cx = d.hipX * sgn;
  const skin: Skin = new Float32Array(BONE_COUNT);
  TOES.forEach(([u, z0, len, r0], i) => {
    const r = r0 * ft;
    const st: [number, number, number][] = []; // distance along the toe, radius, centre height
    const add = (q: number, k: number, y: number) => st.push([q * len * ft, r * k, r * y]);
    add(-0.5, 1.12, 1.5);
    add(-0.1, 1.1, 1.36);
    add(0.25, 0.92, 1.12);
    add(0.5, i ? 1.0 : 0.96, i ? 1.12 : 1.0);
    add(0.72, i ? 0.98 : 1.06, 0.93);
    const tc = 1 - r0 / len;
    add(tc, 0.96, 0.9);
    for (const k of [0.45, 0.75, 0.93]) st.push([(tc * len + r0 * 0.96 * k) * ft, r * 0.96 * Math.sqrt(1 - k * k), r * 0.9]);
    // toes splay a little outwards from the foot axis
    const pts = st.map(([q, , y]) => new Vector3(cx + sgn * (u * ft + q * u * 0.16), y, z0 * ft + q));
    const n = st.length;
    const at = (f: number) => Math.min(n - 1, Math.max(0, Math.round(f * (n - 1))));
    sweep(c.m(channel), pts, (f) => [st[at(f)][1] * 0.9, st[at(f)][1] * 1.14], (p) => foot.skin(clamp(foot.tOf(p.z), 0, 1), skin), { caps: true, cols: Math.max(6, Math.round(8 * c.detail)), up: new Vector3(0, 1, 0) });
  });
}
