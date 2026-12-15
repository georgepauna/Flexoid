import { CatmullRomCurve3, Matrix4, Vector3 } from 'three';
import { BONE_INDEX, BoneName, Skin } from '../core/bones';
import { Sink, sweep } from '../core/builder';
import { DEG } from '../core/math';
import { ball, cyl, lathe } from '../core/prims';
import { fingers, thumb } from '../body/body';
import { GRIP_AT } from '../hold';
import { aidFrame, aidHand, Stump, stumpCap, stumpReach } from '../limbs';
import { armGap, legGap } from './gear';
import { block } from './things';
import { band, BACK, FRONT, ridge, rivets } from './util';
import { Ctx, registerPart, Side } from './types';
import { filed } from './worlds';

/**
 * What is worn in place of a leg or a hand that is missing (`config.missing`), and what is leant on. A false limb
 * is built on the stump (`c.stump`): a cup over its closed end, and from there whatever the world it comes from
 * makes. Everything hangs on the bones the limb had, so every clip plays: what stands on the floor ends where the
 * sole was, under the ankle; a hand with fingers has them on the finger bones and closes on what it holds.
 */

const X = new Vector3(1, 0, 0);
const Z = new Vector3(0, 0, 1);
const GLOW = { label: 'Lights', color: '#45d6ff', kind: 'glow' } as const;

/** A frame with its origin at `a` and +Y towards `b`. */
export function along(a: Vector3, b: Vector3): Matrix4 {
  const y = b.clone().sub(a).normalize();
  const x = new Vector3().crossVectors(y, Math.abs(y.z) > 0.9 ? X : Z).normalize();
  return new Matrix4().makeBasis(x, y, new Vector3().crossVectors(x, y)).setPosition(a);
}

/** A bar turned on a lathe from `a` to `b`: `profile` is [radius, share of the length] from `a`, closed at both ends. */
export function turned(sink: Sink, a: Vector3, b: Vector3, profile: [number, number][], skin: Skin, cols = 10): void {
  const L = a.distanceTo(b);
  lathe(sink, [[0, 0], ...profile.map(([r, k]): [number, number] => [r, k * L]), [0, L]], along(a, b), skin, { cols });
  hold(sink, [1, profile.length]);
}

/** The rows of the grid drawn last that a game build keeps however far it thins: a thin bar is cheap to take away, and what stood on it would be left in the air. */
function hold(sink: Sink, rows: number[]): void {
  const grid = sink.grids.length / 3 - 1;
  for (const row of rows) sink.frame.push(grid, 0, row);
}
export const rod = (sink: Sink, a: Vector3, b: Vector3, r: number, skin: Skin, cols = 8): void => turned(sink, a, b, [[r, 0], [r, 1]], skin, cols);

/** A bar bent through points, round or flat (`r` as [across, thick], `up` the way its flat faces). */
export function curved(sink: Sink, pts: Vector3[], r: number | ((f: number) => number | [number, number]), skin: Skin, n = 24, up = X, cols = 8): void {
  sweep(sink, new CatmullRomCurve3(pts, false, 'centripetal').getPoints(n), r, skin, { caps: true, cols, up });
  // with its caps the sweep has a row before the first point and one after the last
  hold(sink, [1, 1 + Math.round(n / 4), 1 + Math.round(n / 2), 1 + Math.round((3 * n) / 4), n + 1]);
}

/**
 * The cup a false limb is worn in: a sleeve over the last of the limb, clear of what is worn on it, closed over the
 * end of the stump. Returns the lowest point of its closed end, where what stands on it begins.
 */
export function socket(c: Ctx, channel: string, st: Stump, gap: number, height: number, lip = 0.004): Vector3 {
  const o = { from: st.t - height / Math.abs(st.tube.length), to: st.t, offset: gap, steps: 5, lipStart: lip, cols: 18 };
  c.loft(channel, st.tube, o);
  stumpCap(c.m(channel), st, o, c.n(18));
  return st.centre.clone().addScaledVector(st.dir, stumpReach(st.r + gap));
}

/** A strap round the cup, `back` metres up from the cut, with its buckle at the front. */
function strap(c: Ctx, channel: string, buckle: string, st: Stump, gap: number, back: number, width = 0.016): void {
  const L = Math.abs(st.tube.length);
  band(c, channel, st.tube, st.t - (back + width / 2) / L, st.t - (back - width / 2) / L, gap + 0.001, 0.003);
  rivets(c, buckle, st.tube, st.t - back / L, [FRONT - 0.25, FRONT + 0.25], gap + 0.004, 0.006);
}

interface LegSite {
  st: Stump;
  bone: (n: string) => BoneName;
  gap: number;
  /** Where what stands on the floor begins: under the cup, or at the hinge where the knee was. */
  top: Vector3;
  ankle: Vector3;
  /** Where the sole was, under the ankle. */
  floor: Vector3;
  /** Stiff on the lower leg. */
  lower: Skin;
}

/** The cup of a false leg, and with the leg gone above the knee a strut down to a hinge where the knee was: the leg bends there as it always did. */
export function legSite(c: Ctx, cup: string, strut: string, hinge: string): LegSite | null {
  const st = c.stump('leg');
  if (!st) return null;
  c.whole();
  const bone = (n: string) => ((st.side === 'L' ? 'Left' : 'Right') + n) as BoneName;
  const gap = legGap(c, st.at === 'shin') + 0.005;
  let top = socket(c, cup, st, gap, st.at === 'shin' ? 0.085 : 0.12).addScaledVector(st.dir, -0.012);
  const ankle = c.J(bone('Foot')).clone();
  if (st.at === 'thigh') {
    const knee = c.J(bone('LowerLeg')).clone();
    rod(c.m(strut), top, knee, 0.021, c.rigid(bone('UpperLeg')));
    cyl(c.m(hinge), new Matrix4().makeRotationZ(Math.PI / 2).setPosition(knee), 0.033, 0.033, 0.078, c.rigid(bone('UpperLeg')), 14);
    top = knee;
  }
  return { st, bone, gap, top, ankle, floor: new Vector3(ankle.x, 0, ankle.z), lower: c.rigid(bone('LowerLeg')) };
}

/** A foot in the shape of the one that is gone, on its own bones: it rolls from heel to toe as a foot does. */
function footShell(c: Ctx, channel: string, side: Side, offset: number): void {
  c.loft(channel, c.tube('foot', side), { offset, rows: 26, cols: 20, warp: (p) => void (p.y < 0 && (p.y = 0)) });
}

registerPart({
  id: 'pegleg',
  slot: 'falseleg',
  ...filed('prehistoric ancient medieval-machine wasteland'),
  walks: [],
  label: 'Peg leg',
  about: 'A turned wooden peg with an iron tip, in a leather cup strapped over the stump; sailors, old soldiers, beggars.',
  tags: ['peg'],
  channels: {
    main: { label: 'Wood', color: '#8a5a32', kind: 'leather' },
    cup: { label: 'Cup', color: '#4a3220', kind: 'leather' },
    strap: { label: 'Straps', color: '#2e2018', kind: 'leather' },
    metal: { label: 'Iron', color: '#7d7b78', kind: 'metal' },
  },
  build(c) {
    const s = legSite(c, 'cup', 'main', 'metal');
    if (!s) return;
    strap(c, 'strap', 'metal', s.st, s.gap, 0.06);
    // a hard life loses a strap
    if (!c.torn) strap(c, 'strap', 'metal', s.st, s.gap, 0.024);
    turned(c.m('main'), s.floor, s.top, [[0.017, 0], [0.0185, 0.07], [0.021, 0.45], [0.028, 0.78], [0.036, 0.86], [0.03, 0.9], [0.04, 0.95], [0.042, 1]], s.lower, 12);
    turned(c.m('metal'), s.floor.clone().setY(-0.0005), s.floor.clone().setY(0.03), [[0.0195, 0], [0.0205, 1]], s.lower, 10);
  },
});

registerPart({
  id: 'scrapleg',
  slot: 'falseleg',
  ...filed('wasteland'),
  walks: [],
  label: 'Scrap leg',
  about: 'A length of pipe bolted to a block of tyre tread, in a cup cut from a tyre and taped on; wasteland survivors.',
  tags: ['peg'],
  channels: {
    main: { label: 'Pipe', color: '#7b6a58', kind: 'metal' },
    cup: { label: 'Cup', color: '#2b2a28', kind: 'rubber' },
    tape: { label: 'Tape', color: '#b9b29c', kind: 'cloth' },
    foot: { label: 'Tread', color: '#222120', kind: 'rubber' },
  },
  build(c) {
    const s = legSite(c, 'cup', 'main', 'main');
    if (!s) return;
    const L = Math.abs(s.st.tube.length);
    for (const back of c.ragged ? [0.05] : [0.062, 0.03]) band(c, 'tape', s.st.tube, s.st.t - (back + 0.011) / L, s.st.t - (back - 0.011) / L, s.gap + 0.001, 0.002);
    const base = new Vector3(s.floor.x, 0.035, s.floor.z);
    rod(c.m('main'), base, s.top, 0.017, s.lower, 8);
    // a brace welded on, and the bolt through the block
    rod(c.m('main'), base.clone().add(new Vector3(0, 0.02, 0.035)), s.top.clone().lerp(base, 0.45), 0.008, s.lower, 6);
    cyl(c.m('main'), new Matrix4().makeRotationZ(Math.PI / 2).setPosition(new Vector3(base.x, 0.03, base.z)), 0.008, 0.008, 0.09, s.lower, 8);
    block(c.m('foot'), new Matrix4(), [s.floor.x, 0.02, s.floor.z + 0.008], [0.036, 0.02, 0.05], s.lower, { k: 0.86 });
  },
});

registerPart({
  id: 'pylon',
  slot: 'falseleg',
  ...filed('modern'),
  walks: [],
  label: 'Prosthetic leg',
  about: 'A moulded socket on a steel pylon with a rubber foot that rolls from heel to toe; anyone today.',
  tags: ['foot'],
  channels: {
    main: { label: 'Socket', color: '#d8cfc0', kind: 'plastic' },
    metal: { label: 'Pylon', color: '#aeb4ba', kind: 'metal' },
    foot: { label: 'Foot', color: '#3a3a3d', kind: 'rubber' },
  },
  build(c) {
    const s = legSite(c, 'main', 'metal', 'metal');
    if (!s) return;
    const L = Math.abs(s.st.tube.length);
    band(c, 'metal', s.st.tube, s.st.t - 0.012 / L, s.st.t, s.gap + 0.001, 0.0025);
    turned(c.m('metal'), s.ankle.clone().setY(s.ankle.y - 0.02), s.top, [[0.025, 0], [0.025, 0.07], [0.0135, 0.1], [0.0135, 0.88], [0.021, 0.9], [0.024, 1]], s.lower, 10);
    ball(c.m('metal'), new Matrix4().makeScale(0.028, 0.024, 0.03).setPosition(s.ankle), c.rigid(s.bone('Foot')), { rows: 6, cols: 10 });
    footShell(c, 'foot', s.st.side, 0.002);
  },
});

registerPart({
  id: 'blade',
  slot: 'falseleg',
  ...filed('modern scifi'),
  walks: [],
  label: 'Running blade',
  about: 'A sprung carbon blade, curved like a C, under a dark socket; runners, and anyone who likes the look.',
  tags: ['blade'],
  channels: {
    main: { label: 'Socket', color: '#2a2c30', kind: 'plastic' },
    blade: { label: 'Blade', color: '#3c4149', kind: 'plastic' },
    sole: { label: 'Sole', color: '#d9482b', kind: 'rubber' },
    metal: { label: 'Fittings', color: '#aeb4ba', kind: 'metal' },
  },
  build(c) {
    const s = legSite(c, 'main', 'metal', 'metal');
    if (!s) return;
    const { x, z } = s.floor;
    const at = (y: number, dz: number) => new Vector3(x, y, z + dz);
    const top = s.top.clone();
    // down the back of where the calf was, forward under the ankle, and up at the toe: it stands under the ankle, so a shin that leans does not dig the toe in
    const pts = [top, at(top.y - 0.05, -0.03), at(s.ankle.y + 0.15, -0.062), at(0.08, -0.05), at(0.022, -0.022), at(0.0085, 0.012), at(0.03, 0.07)];
    curved(c.m('blade'), pts, (): [number, number] => [0.029, 0.0045], s.lower, 30);
    cyl(c.m('metal'), new Matrix4().setPosition(top.clone().setY(top.y - 0.012)), 0.024, 0.02, 0.034, s.lower, 10);
    block(c.m('sole'), new Matrix4(), [x, 0.0035, z + 0.008], [0.03, 0.0035, 0.03], s.lower);
  },
});

registerPart({
  id: 'cyberleg',
  slot: 'falseleg',
  ...filed('scifi'),
  walks: [],
  label: 'Cybernetic leg',
  about: 'A machine leg in the shape of the one it replaces: plates over dark joints, a lit seam down the shin; spacers, soldiers, anyone who can pay.',
  tags: ['foot'],
  channels: {
    main: { label: 'Plates', color: '#c9ced6', kind: 'metal' },
    joint: { label: 'Joints', color: '#26282d', kind: 'rubber' },
    glow: GLOW,
  },
  build(c) {
    const st = c.stump('leg');
    if (!st) return;
    c.whole();
    const leg = st.tube;
    const L = Math.abs(leg.length);
    const gap = legGap(c, st.at === 'shin') + 0.005;
    const lit = c.torn && c.rand(3) < 0.7 ? 'joint' : 'glow';
    socket(c, 'main', st, gap, 0.05);
    band(c, lit, leg, st.t - 0.03 / L, st.t - 0.018 / L, gap + 0.001, 0.002);
    // the leg itself, dark, and plates over it
    c.loft('joint', leg, { from: st.t, to: leg.m('ankle'), rows: 30, cols: 16 });
    footShell(c, 'joint', st.side, 0.0005);
    const plate = (from: number, to: number, mid: number, half: number, cols = 12) => c.loft('main', leg, { from, to, theta: [mid - half, mid + half], offset: 0.007, lipStart: 0.005, lipEnd: 0.005, rows: 30, cols });
    const shin = Math.max(st.t + 0.02 / L, leg.m('knee', 0.06));
    plate(shin, leg.m('ankle', -0.06), FRONT, 105 * DEG);
    if (!c.torn) plate(leg.m('knee', 0.08), leg.m('calf', 0.11), BACK, 62 * DEG, 8);
    ridge(c, lit, leg, shin + 0.03 / L, leg.m('ankle', -0.09), FRONT, 0.09, 0.0075, 0.0025);
    if (st.at === 'thigh') {
      c.loft('main', leg, { from: st.t + 0.02 / L, to: leg.m('knee', -0.06), offset: 0.007, lipStart: 0.005, lipEnd: 0.005, rows: 30, cols: 16 });
      const knee = new Vector3();
      leg.surf(leg.m('knee'), FRONT, knee, new Vector3());
      ball(c.m('main'), new Matrix4().makeScale(0.04, 0.045, 0.02).setPosition(knee), c.rigid(st.side === 'L' ? 'LeftLowerLeg' : 'RightLowerLeg'), { rows: 6, cols: 10 });
    }
    // the foot, plated on its own bones, with the ankle left dark
    const foot = c.tube('foot', st.side);
    c.loft('main', foot, { from: foot.m('arch', -0.01), to: 1, offset: 0.005, rows: 26, cols: 20, lipStart: 0.004, warp: (p) => void (p.y < 0 && (p.y = 0)) });
    c.loft('main', foot, { from: 0, to: foot.m('ankle', -0.03), offset: 0.005, rows: 26, cols: 20, lipEnd: 0.004, warp: (p) => void (p.y < 0 && (p.y = 0)) });
  },
});

// ---- hands ------------------------------------------------------------------------------

interface HandSite {
  st: Stump;
  sgn: number;
  gap: number;
  /** The wrist joint, and the scale of this hand against the reference one. */
  wrist: Vector3;
  hd: number;
  /** Stiff on the hand bone, and on the forearm. */
  hand: Skin;
  fore: Skin;
  /** Where the hand would take a thing: the grip point. */
  grip: Vector3;
  /** Under the cup. */
  top: Vector3;
  /** A point of the hand, from the wrist: out along it, up off its back, forward to the thumb's side (life-size metres). */
  at(out: number, up: number, fwd?: number): Vector3;
}

/** The cup of a false hand. With the arm gone half way up the forearm, `bar` draws a bar on to where the wrist was. */
export function handSite(c: Ctx, cup: string, bar: string | null): HandSite | null {
  const st = c.stump('hand');
  if (!st) return null;
  c.whole();
  const S = st.side === 'L' ? 'Left' : 'Right';
  const sgn = st.sgn;
  const gap = armGap(c, true) + 0.004;
  const top = socket(c, cup, st, gap, st.at === 'wrist' ? 0.055 : 0.07, 0.003).addScaledVector(st.dir, -0.008);
  const wrist = c.J(`${S}Hand` as BoneName).clone();
  const hd = c.d.handLen / 0.172;
  const at = (out: number, up: number, fwd = 0) => new Vector3(wrist.x + out * sgn * hd, wrist.y + up * hd, wrist.z + fwd * hd);
  const fore = c.rigid(`${S}LowerArm` as BoneName);
  if (st.at === 'forearm' && bar) rod(c.m(bar), top, at(0.004, 0), 0.015, fore);
  return { st, sgn, gap, wrist, hd, hand: c.rigid(`${S}Hand` as BoneName), fore, grip: at(GRIP_AT[0], GRIP_AT[1], GRIP_AT[2]), top, at };
}

/** A hook bent round the grip point from the wrist, in the plane the fingers would close in: a handle held there lies in its bend. */
function hookCurve(s: HandSite, dz = 0, R = 0.036, to = -170): Vector3[] {
  const pts = [s.at(0.006, 0, dz), s.at(0.04, 0.004, dz)];
  for (let a = 105; a >= to; a -= 25) pts.push(s.at(GRIP_AT[0] + R * Math.cos(a * DEG), GRIP_AT[1] + R * Math.sin(a * DEG), dz));
  return pts;
}

/** A hand in the shape of the one that is gone: the palm and the five fingers, puffed out by `grow`. `stiff`: carved in one piece, on the hand bone alone. */
function handShell(c: Ctx, channel: string, s: HandSite, grow: number, stiff = false): void {
  const sink = c.m(channel);
  const from = sink.count;
  c.loft(channel, c.tube('hand', s.st.side), { offset: grow, rows: 150, cols: 28 });
  thumb(c, channel, s.sgn, grow);
  fingers(c, channel, s.sgn, grow);
  if (!stiff) return;
  const bone = BONE_INDEX[s.st.side === 'L' ? 'LeftHand' : 'RightHand'];
  for (let v = from; v < sink.count; v++) {
    sink.si.splice(v * 4, 4, bone, 0, 0, 0);
    sink.sw.splice(v * 4, 4, 1, 0, 0, 0);
  }
}

registerPart({
  id: 'hook',
  slot: 'falsehand',
  ...filed('ancient medieval-machine wasteland'),
  walks: [],
  label: 'Hook',
  about: 'An iron hook on a boss, in a leather cup strapped to the forearm; sailors, pirates, old soldiers.',
  tags: ['hook'],
  channels: {
    main: { label: 'Hook', color: '#7d7b78', kind: 'metal' },
    cup: { label: 'Cup', color: '#4a3220', kind: 'leather' },
    strap: { label: 'Strap', color: '#2e2018', kind: 'leather' },
  },
  build(c) {
    const s = handSite(c, 'cup', 'main');
    if (!s) return;
    strap(c, 'strap', 'main', s.st, s.gap, 0.035, 0.013);
    turned(c.m('main'), s.at(-0.026, 0), s.at(0.012, 0), [[0.027 * s.hd, 0], [0.029 * s.hd, 0.5], [0.02 * s.hd, 1]], s.fore, 12);
    curved(c.m('main'), hookCurve(s), (f) => 0.0072 * s.hd * (f < 0.8 ? 1 : 1 - 0.8 * ((f - 0.8) / 0.2)), s.hand, 30, Z);
  },
});

registerPart({
  id: 'splithook',
  slot: 'falsehand',
  ...filed('modern scifi'),
  walks: [],
  label: 'Split hook',
  about: 'Two steel fingers that open and close against a rubber band, on a moulded cuff; working people today.',
  tags: ['hook'],
  channels: {
    main: { label: 'Cuff', color: '#d8cfc0', kind: 'plastic' },
    metal: { label: 'Hooks', color: '#aeb4ba', kind: 'metal' },
    rubber: { label: 'Band', color: '#8a5a3a', kind: 'rubber' },
  },
  build(c) {
    const s = handSite(c, 'main', 'metal');
    if (!s) return;
    turned(c.m('metal'), s.at(-0.026, 0), s.at(0.014, 0), [[0.026 * s.hd, 0], [0.026 * s.hd, 0.6], [0.017 * s.hd, 1]], s.fore, 12);
    for (const dz of [-0.009, 0.009]) curved(c.m('metal'), hookCurve(s, dz, 0.032, -120), (f) => 0.0056 * s.hd * (f < 0.85 ? 1 : 1 - 0.6 * ((f - 0.85) / 0.15)), s.hand, 26, Z, 6);
    cyl(c.m('rubber'), new Matrix4().makeRotationZ(Math.PI / 2).setPosition(s.at(0.034, 0.003)), 0.0105 * s.hd, 0.0105 * s.hd, 0.012, s.hand, 8);
  },
});

registerPart({
  id: 'woodhand',
  slot: 'falsehand',
  ...filed('prehistoric ancient medieval-machine'),
  walks: [],
  label: 'Carved hand',
  about: 'A hand carved from one piece of wood, fingers and all, in a leather cup; it holds nothing, but fills a glove or a sleeve.',
  tags: ['stiff'],
  channels: {
    main: { label: 'Wood', color: '#8a5a32', kind: 'leather' },
    cup: { label: 'Cup', color: '#4a3220', kind: 'leather' },
    metal: { label: 'Studs', color: '#7d7b78', kind: 'metal' },
  },
  build(c) {
    const s = handSite(c, 'cup', 'main');
    if (!s) return;
    strap(c, 'cup', 'metal', s.st, s.gap, 0.03, 0.012);
    handShell(c, 'main', s, 0.0008, true);
  },
});

registerPart({
  id: 'ironhand',
  slot: 'falsehand',
  ...filed('medieval renaissance wasteland'),
  walks: [],
  label: 'Iron hand',
  about: 'A hand of riveted iron plates with jointed fingers that close on a hilt, on a leather cuff; a knight or a mercenary who kept fighting.',
  tags: ['grips'],
  channels: {
    main: { label: 'Plates', color: '#8d8f94', kind: 'metal' },
    cup: { label: 'Cuff', color: '#4a3220', kind: 'leather' },
    trim: { label: 'Rivets', color: '#b79a54', kind: 'metal' },
  },
  build(c) {
    const s = handSite(c, 'cup', 'main');
    if (!s) return;
    const arm = s.st.tube;
    const L = Math.abs(arm.length);
    band(c, 'main', arm, s.st.t - 0.02 / L, s.st.t, s.gap + 0.001, 0.004);
    rivets(c, 'trim', arm, s.st.t - 0.01 / L, [0, 1.05, 2.1, 3.14, 4.19, 5.24], s.gap + 0.005, 0.004);
    handShell(c, 'main', s, 0.003);
    // a rivet on each knuckle
    for (const dz of [-0.03, -0.01, 0.011, 0.031]) ball(c.m('trim'), new Matrix4().makeScale(0.0045, 0.003, 0.0045).setPosition(s.at(0.09, 0.0155, dz)), s.hand, { rows: 3, cols: 6 });
  },
});

registerPart({
  id: 'prosthand',
  slot: 'falsehand',
  ...filed('modern'),
  walks: [],
  label: 'Prosthetic hand',
  about: 'A powered hand in a smooth glove, its fingers opening and closing, on a pale moulded cuff; anyone today.',
  tags: ['grips'],
  channels: {
    main: { label: 'Hand', color: '#cfa98c', kind: 'plastic' },
    cuff: { label: 'Cuff', color: '#e9e6df', kind: 'plastic' },
    metal: { label: 'Wrist', color: '#aeb4ba', kind: 'metal' },
  },
  build(c) {
    const s = handSite(c, 'cuff', null);
    if (!s) return;
    const arm = s.st.tube;
    if (s.st.at === 'forearm') c.loft('cuff', arm, { from: s.st.t, to: arm.m('wrist', -0.012), offset: 0.002, rows: 30, cols: 16 });
    band(c, 'metal', arm, arm.m('wrist', -0.022), arm.m('wrist', -0.008), s.st.at === 'forearm' ? 0.003 : s.gap + 0.001, 0.003);
    handShell(c, 'main', s, 0.0006);
  },
});

registerPart({
  id: 'cyberhand',
  slot: 'falsehand',
  ...filed('scifi'),
  walks: [],
  label: 'Cybernetic hand',
  about: 'A machine hand: plated fingers on dark joints, a plate over the back with a light in it; spacers, soldiers, anyone who can pay.',
  tags: ['grips'],
  channels: {
    main: { label: 'Plates', color: '#c9ced6', kind: 'metal' },
    joint: { label: 'Joints', color: '#26282d', kind: 'rubber' },
    glow: GLOW,
  },
  build(c) {
    const s = handSite(c, 'main', null);
    if (!s) return;
    const arm = s.st.tube;
    const lit = c.torn && c.rand(3) < 0.7 ? 'joint' : 'glow';
    if (s.st.at === 'forearm') {
      c.loft('joint', arm, { from: s.st.t, to: arm.m('wrist', -0.008), offset: 0.001, rows: 30, cols: 16 });
      c.loft('main', arm, { from: s.st.t + 0.02 / Math.abs(arm.length), to: arm.m('wrist', -0.035), theta: [FRONT - 2, FRONT + 2], offset: 0.006, lipStart: 0.004, lipEnd: 0.004, rows: 30, cols: 12 });
    }
    band(c, lit, arm, arm.m('wrist', -0.02), arm.m('wrist', -0.01), s.st.at === 'forearm' ? 0.002 : s.gap + 0.001, 0.002);
    // the palm dark, the fingers plated, and a plate over the back of the hand
    c.loft('joint', c.tube('hand', s.st.side), { offset: 0.001, rows: 150, cols: 28 });
    thumb(c, 'main', s.sgn, 0.0014);
    fingers(c, 'main', s.sgn, 0.0014);
    ball(c.m('main'), new Matrix4().makeScale(0.036 * s.hd, 0.007 * s.hd, 0.034 * s.hd).setPosition(s.at(0.05, 0.0125, 0.002)), s.hand, { rows: 6, cols: 10, warp: (p) => void p.multiplyScalar(1 / Math.max(Math.abs(p.x), Math.abs(p.z), 0.78)) });
    ball(c.m(lit), new Matrix4().makeScale(0.011 * s.hd, 0.004 * s.hd, 0.011 * s.hd).setPosition(s.at(0.05, 0.0185, 0.002)), s.hand, { rows: 4, cols: 8 });
  },
});

// ---- something to lean on ---------------------------------------------------------------

interface AidSite {
  side: Side;
  sgn: number;
  /** Stiff in the hand that has it. */
  hand: Skin;
  /** The grip point of that hand, and the scale of the hand. */
  grip: Vector3;
  hd: number;
  /** From the grip point, as the hand stands in `Idle`: `down` metres to the floor, `in_` towards the body, `fwd` along the handle, forward. */
  at(down: number, in_?: number, fwd?: number): Vector3;
  /** How far under the grip point the floor is in `Idle`: where a tip stands. */
  reach: number;
  /** The place under the arm, where a crutch's rest goes. */
  armpit: Vector3;
  /** A point on the forearm's own line, `up` metres from the grip point towards the elbow, and the two axes across it: forward and to the palm's side. */
  fore(up: number): { c: Vector3; u: Vector3; v: Vector3 };
}

/** The hand a walking aid is in (`aidHand`), and the frame it is drawn in (`aidFrame`: a part with the tag `staff` is held on its shaft). */
export function aidSite(c: Ctx): AidSite {
  c.whole();
  const side = aidHand({ leg: c.stump('leg')?.side, hand: c.stump('hand')?.side }, c.part?.tags ?? [], c.mirrored);
  const S = side === 'L' ? 'Left' : 'Right';
  const f = aidFrame(c.rig, side, !!c.part?.tags?.includes('staff'));
  const { sgn, grip, hd, down, inward, fwd: bar } = f;
  const wrist = f.wrist;
  const at = (d: number, in_ = 0, fwd = 0) => grip.clone().addScaledVector(down, d).addScaledVector(inward, in_).addScaledVector(bar, fwd);
  const u = new Vector3(0, bar.y, bar.z).normalize();
  return {
    side, sgn, hand: c.rigid(`${S}Hand` as BoneName), grip, hd, at,
    reach: f.reach,
    armpit: f.shoulder.clone().addScaledVector(down, 0.1).addScaledVector(inward, 0.05),
    fore: (up) => ({ c: new Vector3(grip.x - up * sgn, wrist.y, wrist.z), u, v: new Vector3().crossVectors(X, u) }),
  };
}

registerPart({
  id: 'cane',
  slot: 'aid',
  walks: [],
  label: 'Cane',
  about: 'A walking cane with a curved handle, a collar and a tipped foot, in the hand away from a bad leg; the old, the lame, a gentleman.',
  tags: ['cane'],
  channels: {
    main: { label: 'Shaft', color: '#4a2f1c', kind: 'leather' },
    handle: { label: 'Handle', color: '#2a1c14', kind: 'leather' },
    trim: { label: 'Collar & tip', color: '#b79a54', kind: 'metal' },
  },
  build(c) {
    const s = aidSite(c);
    curved(c.m('handle'), [s.at(0.02, 0, -0.066), s.at(0.004, 0, -0.045), s.at(0, 0, 0), s.at(0.002, 0, 0.045), s.at(0.012, 0, 0.068)], 0.0135 * s.hd, s.hand, 16, X);
    turned(c.m('main'), s.at(0.006), s.at(s.reach - 0.02), [[0.0115, 0], [0.0115, 0.1], [0.0088, 1]], s.hand, 10);
    turned(c.m('trim'), s.at(0.03), s.at(0.05), [[0.0128, 0], [0.0128, 1]], s.hand, 10);
    turned(c.m('trim'), s.at(s.reach - 0.035), s.at(s.reach), [[0.0098, 0], [0.0105, 1]], s.hand, 10);
  },
});

registerPart({
  id: 'stick',
  slot: 'aid',
  ...filed('prehistoric ancient medieval-machine wasteland'),
  walks: [],
  label: 'Walking staff',
  about: "A rough staff to its keeper's brow, held on the shaft: a burl at its head, a binding where the hand has it, an iron foot; an elder, a wanderer, a pilgrim.",
  tags: ['staff'],
  channels: {
    main: { label: 'Wood', color: '#6b4a2b', kind: 'leather' },
    wrap: { label: 'Binding', color: '#33261c', kind: 'leather' },
    trim: { label: 'Foot', color: '#6f6a60', kind: 'metal' },
  },
  build(c) {
    const s = aidSite(c), top = 0.42 * (s.reach / 1.09), g = top / (top + s.reach);
    // a branch, a little crooked, thinned where the hand has worn it: through the fist and down to its foot
    const thick = (f: number) => (f < g ? 0.019 - 0.0045 * (f / g) : 0.0145 + 0.002 * Math.sin(Math.PI * Math.min(1, (f - g) / 0.3)) - 0.0025 * ((f - g) / (1 - g))) * s.hd;
    curved(c.m('main'), [s.at(-top, 0.014, -0.012), s.at(-top * 0.5, -0.009, 0.01), s.at(-0.09), s.at(0.09), s.at(s.reach * 0.55, 0.009, -0.008), s.at(s.reach - 0.03)], thick, s.hand, 32, X, 8);
    ball(c.m('main'), new Matrix4().makeScale(0.03 * s.hd, 0.036 * s.hd, 0.031 * s.hd).setPosition(s.at(-top - 0.012, 0.016, -0.014)), s.hand, { rows: 6, cols: 8, warp: (p) => void p.multiplyScalar(1 + 0.16 * Math.sin(5 * p.x + 2) * Math.sin(4 * p.y)) });
    // the binding is gone from one that has seen too much
    if (!c.torn) turned(c.m('wrap'), s.at(-0.072), s.at(c.ragged ? 0.04 : 0.068), [[0.0152 * s.hd, 0], [0.0166 * s.hd, 0.08], [0.0166 * s.hd, 0.92], [0.0152 * s.hd, 1]], s.hand, 10);
    turned(c.m('trim'), s.at(s.reach - 0.07), s.at(s.reach), [[0.0145, 0], [0.0152, 0.15], [0.0152, 0.7], [0.0105, 1]], s.hand, 10);
  },
});

registerPart({
  id: 'crook',
  slot: 'aid',
  ...filed('ancient medieval-steam'),
  walks: [],
  label: "Shepherd's crook",
  about: "A shepherd's crook, taller than its keeper: a long straight shaft held below the head, a horn hook turned forward at the top, a collar under it and an iron foot.",
  tags: ['staff'],
  channels: {
    main: { label: 'Shaft', color: '#7a5a36', kind: 'leather' },
    hook: { label: 'Crook', color: '#d6c8a2', kind: 'leather' },
    trim: { label: 'Collar & foot', color: '#8b8372', kind: 'metal' },
  },
  build(c) {
    const s = aidSite(c), top = 0.5 * (s.reach / 1.09), r = 0.066, g = top / (top + s.reach);
    turned(c.m('main'), s.at(-top), s.at(s.reach - 0.03), [[0.0152 * s.hd, 0], [0.0146 * s.hd, g], [0.0125 * s.hd, 1]], s.hand, 10);
    // the crook: up out of the collar, round forward and down, its end turned out again (swept square to the plane it bends in)
    const arc = [180, 140, 100, 60, 20, -20, -55].map((a) => s.at(-top - 0.05 - r * Math.sin(a * DEG), 0, r + r * Math.cos(a * DEG)));
    curved(c.m('hook'), [s.at(-top + 0.012), s.at(-top - 0.02), ...arc, s.at(-top - 0.05 + r * 1.02, 0, r * 2.02), s.at(-top - 0.05 + r * 0.98, 0, r * 2.45)], (f) => (0.0148 - 0.0055 * f * f) * s.hd, s.hand, 36, s.at(0, 1).sub(s.grip).normalize(), 8);
    turned(c.m('trim'), s.at(-top - 0.012), s.at(-top + 0.03), [[0.0172 * s.hd, 0], [0.0182 * s.hd, 0.3], [0.0172 * s.hd, 1]], s.hand, 10);
    turned(c.m('trim'), s.at(s.reach - 0.06), s.at(s.reach), [[0.0135, 0], [0.0142, 0.15], [0.0142, 0.7], [0.01, 1]], s.hand, 10);
  },
});

registerPart({
  id: 'crutch',
  slot: 'aid',
  ...filed('prehistoric ancient medieval-machine wasteland'),
  walks: [],
  label: 'Crutch',
  about: 'A wooden crutch: two rails from a padded rest under the arm, a grip between them, one leg to the ground; on the side of a missing or a bad leg.',
  tags: ['crutch'],
  channels: {
    main: { label: 'Wood', color: '#8a5a32', kind: 'leather' },
    pad: { label: 'Padding', color: '#6e2f26', kind: 'cloth' },
    tip: { label: 'Tip', color: '#2b2a28', kind: 'rubber' },
  },
  build(c) {
    const s = aidSite(c);
    const join = 0.2;
    const rest = (fwd: number) => s.armpit.clone().add(s.at(0, 0, fwd).sub(s.grip));
    for (const z of [-1, 1]) curved(c.m('main'), [rest(0.056 * z), rest(0.056 * z).lerp(s.at(0, 0, 0.052 * z), 0.5), s.at(0, 0, 0.05 * z), s.at(join * 0.6, 0, 0.034 * z), s.at(join, 0, 0.011 * z)], 0.0105, s.hand, 20, X, 6);
    rod(c.m('main'), s.at(0, 0, -0.054), s.at(0, 0, 0.054), 0.0135 * s.hd, s.hand);
    turned(c.m('main'), s.at(join - 0.05), s.at(s.reach - 0.02), [[0.016, 0], [0.016, 0.12], [0.0125, 1]], s.hand, 10);
    turned(c.m('tip'), s.at(s.reach - 0.04), s.at(s.reach), [[0.015, 0], [0.018, 1]], s.hand, 10);
    // the rest under the arm, wrapped; the wrapping is gone from one that has seen too much
    rod(c.m('main'), rest(-0.072), rest(0.072), 0.014, s.hand);
    if (!c.torn) turned(c.m('pad'), rest(-0.062), rest(0.062), [[0.017, 0], [0.021, 0.2], [0.021, 0.8], [0.017, 1]], s.hand, 10);
  },
});

registerPart({
  id: 'elbowcrutch',
  slot: 'aid',
  ...filed('modern scifi'),
  walks: [],
  label: 'Elbow crutch',
  about: 'A light metal crutch with a moulded grip and a cuff round the forearm; on the side of a missing or a bad leg.',
  tags: ['crutch'],
  channels: {
    main: { label: 'Tube', color: '#b9bec4', kind: 'metal' },
    grip: { label: 'Grip', color: '#2b2d31', kind: 'rubber' },
    cuff: { label: 'Cuff', color: '#3a4a66', kind: 'plastic' },
  },
  build(c) {
    const s = aidSite(c);
    // the tube stands behind the hand, the grip sticks forward out of it, and the cuff round the forearm is open to the front
    const back = -0.058;
    const r = 0.052 * s.hd;
    const { c: mid, u, v } = s.fore(0.2);
    const on = (a: number) => mid.clone().addScaledVector(u, r * Math.cos(a * DEG)).addScaledVector(v, r * Math.sin(a * DEG));
    turned(c.m('grip'), s.at(0, 0, back + 0.008), s.at(0, 0, 0.062), [[0.0125 * s.hd, 0], [0.0145 * s.hd, 0.3], [0.014 * s.hd, 0.9], [0.016 * s.hd, 1]], s.hand, 10);
    curved(c.m('main'), [on(180), on(180).lerp(s.at(0, 0, back), 0.55).addScaledVector(u, -0.012), s.at(0, 0, back), s.at(0.08, 0, back + 0.004), s.at(s.reach - 0.02, 0, back + 0.03)], 0.0105, s.hand, 24, X, 8);
    turned(c.m('grip'), s.at(s.reach - 0.045, 0, back + 0.03), s.at(s.reach, 0, back + 0.03), [[0.0125, 0], [0.019, 1]], s.hand, 10);
    const ring: Vector3[] = [];
    for (let a = 35; a <= 325; a += 29) ring.push(on(a));
    curved(c.m('cuff'), ring, (): [number, number] => [0.022, 0.0042], s.hand, 28, X, 6);
  },
});
