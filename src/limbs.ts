import { Vector3 } from 'three';
import { BONE_COUNT, BONE_INDEX, BoneName, FINGERS, PHALANGES, Skin } from './core/bones';
import { GRIP_AT, gripFrame } from './hold';
import { addGrid, LoftOpts, MeshBuilder, Sink } from './core/builder';
import { Rig, TubeName } from './core/rig';
import { Tube } from './core/tube';
import { TAU } from './core/math';

/**
 * A limb that is not there. One leg can end below the knee (`shin`) or above it (`thigh`), one hand at the `wrist`
 * or half way up the `forearm`. The skeleton is the same as ever and every clip plays: the body and what is worn
 * are cut there and closed, and the slots `falseleg`, `falsehand` and `aid` give what is worn or carried instead.
 */
export interface Missing {
  leg?: 'L' | 'R';
  /** Where the leg ends. Default 'shin'. */
  legAt?: (typeof LEG_CUTS)[number];
  hand?: 'L' | 'R';
  /** Where the arm ends. Default 'wrist'. */
  handAt?: (typeof HAND_CUTS)[number];
}
export const LEG_CUTS = ['shin', 'thigh'] as const;
export const HAND_CUTS = ['wrist', 'forearm'] as const;

/** The slots that are for a missing limb, and for walking with one: nothing of them is cut, and nobody gets them by chance. */
export const LIMB_SLOTS = ['falseleg', 'falsehand', 'aid'] as const;

/** A missing limb as given, tidied: only what is known, the defaults filled in, null if nothing is missing. */
export function cleanMissing(m: Missing | null | undefined): Missing | null {
  const out: Missing = {};
  if (m?.leg === 'L' || m?.leg === 'R') {
    out.leg = m.leg;
    out.legAt = LEG_CUTS.includes(m.legAt!) ? m.legAt : 'shin';
  }
  if (m?.hand === 'L' || m?.hand === 'R') {
    out.hand = m.hand;
    out.handAt = HAND_CUTS.includes(m.handAt!) ? m.handAt : 'wrist';
  }
  return out.leg || out.hand ? out : null;
}

/** Where a limb ends, in the rest pose and reference metres. */
export interface Stump {
  limb: 'leg' | 'hand';
  at: string;
  side: 'L' | 'R';
  /** +1 on the character's left, -1 on the right. */
  sgn: number;
  /** The tube that is cut (a leg, an arm), where along it, and the tube past it that is gone whole (the foot, the hand). */
  tube: Tube;
  t: number;
  end: Tube;
  /** The middle of the cut, the way the limb ran on from it, and its mean radius there. */
  centre: Vector3;
  dir: Vector3;
  r: number;
  /** The bone the stump is on. */
  bone: BoneName;
  /** Per bone: 1 for the bones past the cut, which carry nothing any more. */
  gone: Uint8Array;
  /** Per bone: 1 for every bone of the limb, the one the stump is on included. */
  whole: Uint8Array;
  /** False for a hand gone at the wrist: sleeves are left as they are, and only what was on the hand goes. */
  plane: boolean;
}

const flags = (names: string[]): Uint8Array => {
  const f = new Uint8Array(BONE_COUNT);
  for (const n of names) f[BONE_INDEX[n as BoneName]] = 1;
  return f;
};

/** The stumps of a rig with these limbs missing. */
export function stumpsOf(rig: Rig, missing: Missing | null): Stump[] {
  const m = cleanMissing(missing);
  const out: Stump[] = [];
  if (!m) return out;
  const make = (limb: 'leg' | 'hand', at: string, side: 'L' | 'R', tubeName: TubeName, endName: TubeName, t: number, bone: string, gone: string[], rest: string[]): void => {
    const tube = rig.tubes[tubeName];
    const centre = tube.ring(t).c.clone();
    const dir = tube.ring(Math.min(1, t + 0.02)).c.clone().sub(tube.ring(Math.max(0, t - 0.02)).c).normalize();
    const r = tube.ring(t).r.reduce((a, b) => a + b, 0) / 4;
    const S = side === 'L' ? 'Left' : 'Right';
    out.push({ limb, at, side, sgn: side === 'L' ? 1 : -1, tube, t, end: rig.tubes[endName], centre, dir, r, bone: (S + bone) as BoneName, gone: flags(gone.map((n) => S + n)), whole: flags([bone, ...gone, ...rest].map((n) => S + n)), plane: !(limb === 'hand' && at === 'wrist') });
  };
  if (m.leg) {
    const leg = rig.tubes[`leg${m.leg}`];
    if (m.legAt === 'thigh') make('leg', 'thigh', m.leg, `leg${m.leg}`, `foot${m.leg}`, leg.m('knee', -0.14), 'UpperLeg', ['LowerLeg', 'Foot', 'Toes', 'Hem', 'Fall', 'Drape', 'Bend', 'BendLap'], ['Lap']);
    else make('leg', 'shin', m.leg, `leg${m.leg}`, `foot${m.leg}`, leg.m('calf', 0.035), 'LowerLeg', ['Foot', 'Toes'], ['UpperLeg', 'Hem', 'Fall', 'Drape', 'Bend', 'BendLap', 'Lap']);
  }
  if (m.hand) {
    const arm = rig.tubes[`arm${m.hand}`];
    const hand = ['Hand', ...FINGERS.flatMap((f) => PHALANGES.map((p) => f + p))];
    make('hand', m.handAt!, m.hand, `arm${m.hand}`, `hand${m.hand}`, m.handAt === 'forearm' ? arm.m('forearm', 0.01) : arm.m('wrist', -0.04), 'LowerArm', hand, []);
  }
  return out;
}

/** What the body leaves out for the missing limbs: the same list a part's `covers` gives. */
export function stumpCovers(stumps: Stump[]): { tube: TubeName; from: number; to: number }[] {
  return stumps.flatMap((s) => [
    { tube: s.tube.name as TubeName, from: s.t, to: 1.01 },
    { tube: s.end.name as TubeName, from: -0.01, to: 1.01 },
  ]);
}

const _p = new Vector3();
const _n = new Vector3();
const DOME = 0.55;

/**
 * The closed end of whatever is lofted on a cut limb: the ring of the loft at the cut, drawn in over the end of the
 * stump as a low dome. Layers stay one inside the other, since each is its own ring shrunk the same way. Returns
 * false, and draws nothing, where the loft does not reach all the way round to the cut.
 */
export function stumpCap(sink: Sink, st: Stump, o: LoftOpts, cols: number, steps = 5): boolean {
  const tube = st.tube;
  const closed = !o.theta;
  const th0 = o.theta ? o.theta[0] : 0;
  const th1 = o.theta ? o.theta[1] : TAU;
  const nCols = closed ? cols : cols + 1;
  const ring: Vector3[] = [];
  const skins: Skin[] = [];
  const row = new Float32Array(BONE_COUNT);
  for (let j = 0; j < nCols; j++) {
    const theta = th0 + ((th1 - th0) * j) / cols;
    const a = typeof o.from === 'function' ? o.from(theta) : (o.from ?? 0);
    const b = typeof o.to === 'function' ? o.to(theta) : (o.to ?? 1);
    if (a > st.t - 1e-4 || b < st.t - 1e-4) return false;
    if (o.tearEnd && b - Math.max(0, o.tearEnd(theta)) < st.t - 1e-4) return false;
    const k = (st.t - a) / (b - a || 1e-9);
    tube.surf(st.t, theta, _p, _n);
    _p.addScaledVector(_n, typeof o.offset === 'function' ? o.offset(k, theta, st.t) : (o.offset ?? 0));
    if (o.warp) o.warp(_p, k, theta, st.t);
    tube.skin(st.t, row);
    if (o.skin) o.skin(row, k, theta, st.t, _p);
    ring.push(_p.clone());
    skins.push(row.slice());
  }
  const c = ring.reduce((s, p) => s.add(p), new Vector3()).multiplyScalar(1 / nCols);
  const r = ring.reduce((s, p) => s + p.distanceTo(c), 0) / nCols;
  const P = new Float32Array((steps + 1) * nCols * 3);
  const H = new Float32Array((steps + 1) * nCols * 3);
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * (Math.PI / 2);
    for (let j = 0; j < nCols; j++) {
      _p.copy(ring[j]).sub(c).multiplyScalar(Math.cos(a));
      _n.copy(_p).addScaledVector(st.dir, r * (0.25 + Math.sin(a)));
      _p.add(c).addScaledVector(st.dir, r * DOME * Math.sin(a));
      const k = (i * nCols + j) * 3;
      P[k] = _p.x; P[k + 1] = _p.y; P[k + 2] = _p.z;
      H[k] = _n.x; H[k + 1] = _n.y; H[k + 2] = _n.z;
    }
  }
  addGrid(sink, steps + 1, nCols, P, (_i, j) => skins[j], { closed, hint: H, flip: o.flip });
  return true;
}

/** How far past the end of a stump its closed end reaches, for a ring of radius `r`: what a socket over it has to clear. */
export const stumpReach = (r: number): number => r * DOME;

/**
 * What a part's loft on a tube becomes with these limbs missing: null if nothing of it is left, the same options if
 * it is untouched, or cut at the stump (as a tear is: the rows past it are gathered at the cut). `cap` is the stump it
 * was cut at, where the cut end is to be closed.
 */
export function trimLoft(stumps: Stump[], slot: string, tube: Tube, o: LoftOpts): { o: LoftOpts; cap: Stump | null } | null {
  for (const st of stumps) {
    if (tube === st.end) return null;
    if (tube !== st.tube) continue;
    // nothing is worn on a foot or a hand that is not there, however far up it reached
    if (slot === (st.limb === 'leg' ? 'boots' : 'gloves')) return null;
    if (!st.plane) continue;
    const mid = o.theta ? (o.theta[0] + o.theta[1]) / 2 : 1.5 * Math.PI;
    const fromAt = (th: number) => (typeof o.from === 'function' ? o.from(th) : (o.from ?? 0));
    const toAt = (th: number) => (typeof o.to === 'function' ? o.to(th) : (o.to ?? 1));
    if (fromAt(mid) > st.t - 0.012 / Math.abs(tube.length)) return null;
    if (toAt(mid) <= st.t) continue;
    const torn = o.tearEnd;
    return { o: { ...o, tearEnd: (th) => Math.max(torn ? torn(th) : 0, toAt(th) - st.t) }, cap: st };
  }
  return { o, cap: null };
}

/**
 * Take out of a part what was on a limb that is gone: every triangle with a corner on the bones past the cut, or on
 * the limb and past the cut itself. `spared` are vertex ranges (from, to) per sink that stay: the closed ends.
 * Cloth that hangs free (a skirt, a coat's tails) is left alone. Boots and gloves lose the whole side.
 */
export function amputate(stumps: Stump[], slot: string, b: MeshBuilder, spared: Map<Sink, number[]>): void {
  for (const st of stumps) {
    const all = slot === (st.limb === 'leg' ? 'boots' : 'gloves');
    for (const sink of b.sinks.values()) {
      const { pos, si, sw, idx, loose } = sink;
      const keep = spared.get(sink) ?? [];
      const gone = (v: number): boolean => {
        for (let i = 0; i < loose.length; i += 2) if (v >= loose[i] && v < loose[i + 1]) return false;
        for (let i = 0; i < keep.length; i += 2) if (v >= keep[i] && v < keep[i + 1]) return false;
        let past = 0, limb = 0;
        for (let k = 0; k < 4; k++) {
          const w = sw[v * 4 + k], bone = si[v * 4 + k];
          if (st.gone[bone]) past += w;
          if (st.whole[bone]) limb += w;
        }
        if (all) return limb > 0.5;
        if (past > 0.5) return true;
        if (!st.plane || past + limbOn(st, si, sw, v) <= 0.5) return false;
        return (pos[v * 3] - st.centre.x) * st.dir.x + (pos[v * 3 + 1] - st.centre.y) * st.dir.y + (pos[v * 3 + 2] - st.centre.z) * st.dir.z > 0.008;
      };
      const out: number[] = [];
      for (let i = 0; i < idx.length; i += 3) if (!(gone(idx[i]) || gone(idx[i + 1]) || gone(idx[i + 2]))) out.push(idx[i], idx[i + 1], idx[i + 2]);
      sink.idx = out;
    }
  }
}

/** The weight a vertex has on the bone its stump is on. */
function limbOn(st: Stump, si: number[], sw: number[], v: number): number {
  const on = BONE_INDEX[st.bone];
  let w = 0;
  for (let k = 0; k < 4; k++) if (si[v * 4 + k] === on) w += sw[v * 4 + k];
  return w;
}

/**
 * The hand a walking aid is in. A crutch (tag `crutch`) is on the side of the missing leg, a cane or a stick on the
 * other, the right where no leg is missing; never in a hand that is missing, and `mirrored` has it in the other hand.
 */
export function aidHand(missing: Missing | null, tags: string[], mirrored = false): 'L' | 'R' {
  const other = (s: 'L' | 'R') => (s === 'L' ? 'R' : 'L');
  let hand: 'L' | 'R' = missing?.leg ? (tags.includes('crutch') ? missing.leg : other(missing.leg)) : 'R';
  if (missing?.hand === hand) hand = other(hand);
  return mirrored ? other(hand) : hand;
}

/**
 * How each hand hangs in `Idle`, as its hand bone sees it (x is out along the arm on either side): the way down,
 * the way to the body, forward, the shoulder joint from the grip point (for an arm of 0.604 to the grip), and the
 * share of the arm's length the grip point is under the shoulder. An aid held by a handle is stiff in the hand, so it
 * is drawn to stand upright with its tip on the floor in that pose; `scripts/dev/aid-frame.ts` prints these.
 */
const IDLE_HAND: Record<'L' | 'R', { down: number[]; in: number[]; fwd: number[]; shoulder: number[]; drop: number }> = {
  R: { down: [0.826, -0.152, -0.543], in: [-0.009, -0.966, 0.258], fwd: [0.564, 0.208, 0.799], shoulder: [-0.571, -0.006, 0.158], drop: 0.972 },
  L: { down: [0.836, -0.369, -0.407], in: [-0.238, -0.911, 0.337], fwd: [0.495, 0.185, 0.849], shoulder: [-0.582, -0.007, 0.143], drop: 0.892 },
};
/**
 * Where the fist that holds a staff is, from the shoulder joint: out to its side, down and forward, for an arm of
 * 0.604 to the grip. The staff is as long under the fist as that is over the floor.
 */
export const STAFF_HOLD = { out: 0.07, down: 0.24, fwd: 0.25 };

/** The frame a walking aid is drawn in, on the T-pose: stiff in its hand, upright with its foot on the floor as that hand holds it. */
export interface AidFrame {
  side: 'L' | 'R';
  sgn: number;
  wrist: Vector3;
  /** The grip point of the hand, and the scale of the hand. */
  grip: Vector3;
  hd: number;
  /** The way to the floor, the way to the body and the way forward, as the hand holds it. */
  down: Vector3;
  inward: Vector3;
  fwd: Vector3;
  /** Where the figure's own front is, as the hand holds it. */
  front: Vector3;
  /** How far under the grip point the floor is. */
  reach: number;
  /** The shoulder joint, carried along with the hand. */
  shoulder: Vector3;
}

/**
 * An aid with a handle (a cane, a crutch) is in a hand that hangs as in `Idle`. A `staff` is held on its shaft, which
 * runs through the fist: that is upright in a hand held up before the shoulder (`STAFF_HOLD`), the forearm forward.
 */
export function aidFrame(rig: Rig, side: 'L' | 'R', staff = false): AidFrame {
  const sgn = side === 'L' ? 1 : -1, d = rig.dims;
  const wrist = rig.joints[side === 'L' ? 'LeftHand' : 'RightHand'];
  const hd = d.handLen / 0.172;
  const grip = new Vector3(wrist.x + GRIP_AT[0] * sgn * hd, wrist.y + GRIP_AT[1] * hd, wrist.z + GRIP_AT[2] * hd);
  const arm = Math.abs(grip.x) - d.shX;
  const idle = IDLE_HAND[side];
  const v = (a: number[], k = 1) => new Vector3(a[0] * sgn * k, a[1] * k, a[2] * k);
  if (staff) {
    // the fist's own axis, out past the thumb, is up; the arm's own way is forward, and the palm faces the body
    const down = new Vector3(0, -1, 0).applyQuaternion(gripFrame(rig, side).quaternion);
    const fwd = new Vector3(sgn, 0, 0).addScaledVector(down, -sgn * down.x).normalize();
    const inward = new Vector3().crossVectors(fwd, down);
    if (inward.y > 0) inward.negate();
    // (a body at ease stands some centimetres under its full height)
    return { side, sgn, wrist, grip, hd, down, inward, fwd, front: fwd, reach: d.shoulderY - 0.04 - (STAFF_HOLD.down * arm) / 0.604, shoulder: new Vector3() };
  }
  const down = v(idle.down), inward = v(idle.in);
  // the fist closes round the hand's own forward; a handle lies between that and square to the shaft
  const fwd = new Vector3(0, 0, 1).addScaledVector(down, -0.5 * down.z).normalize();
  return { side, sgn, wrist, grip, hd, down, inward, fwd, front: v(idle.fwd), reach: d.shoulderY - arm * idle.drop, shoulder: grip.clone().add(v(idle.shoulder, arm / 0.604)) };
}

/**
 * A walking aid as whoever poses the arm needs it (`bakeClip`): the hand it is in, how that holds it, the foot it is
 * set down with (a crutch with the leg of its own side, anything else with the other), and where its own foot is from
 * the wrist, on the hand bone (reference metres; x is out along the arm on either side).
 */
export interface Aid {
  hand: 'L' | 'R';
  how: 'hang' | 'staff';
  foot: 'L' | 'R';
  tip: [number, number, number];
  /** Its front, on the hand bone as `tip` is: what faces where the figure does. */
  fwd: [number, number, number];
}
export function aidOf(rig: Rig, missing: Missing | null, tags: string[], mirrored = false): Aid {
  const hand = aidHand(missing, tags, mirrored), staff = tags.includes('staff');
  const f = aidFrame(rig, hand, staff);
  const tip = f.grip.clone().addScaledVector(f.down, f.reach).sub(f.wrist);
  return { hand, how: staff ? 'staff' : 'hang', foot: tags.includes('crutch') ? hand : hand === 'L' ? 'R' : 'L', tip: [tip.x * f.sgn, tip.y, tip.z], fwd: [f.front.x * f.sgn, f.front.y, f.front.z] };
}
