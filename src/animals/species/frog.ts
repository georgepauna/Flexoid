import '../clips/quadruped';
import { clamp, lerp, smoothstep, TAU } from '../../core/math';
import { ball } from '../../core/prims';
import { along, arm, bone, bow, boxed, button, clip, curve, cutAs, D, Edge, eyes, hem, leap, legOf, Matrix4, note, noted, patch, path, point, pulse, put, Quaternion, rise, riseOf, settle, sheet, shell, Skin, step, stitches, sweep, tape, tilt, turned, Vector3 } from '../hoppers';
import { stride } from '../gait';
import { Kit, v3 } from '../kit';
import { cells, cloud, edge, noise, RGB, Spot, spots, stripes, strokes } from '../paint';
import { APose, blinks, hold, keys, ramp, ring, waterline, wave } from '../pose';
import { Skel, V3 } from '../skel';
import { AnimalClip, ChannelLook, ClipContext, registerSpecies, Traits, WearDef } from '../types';
import { buckle } from '../wear';

/**
 * A frog, a toad and what comes before one. It is modelled half crouched, the hind legs folded no tighter than their
 * skin allows (thigh and shank must not touch, or they are one piece when the leg is stretched); every clip folds it
 * down from there (`squat`). 1 unit is 10 cm for the common one, whose body is 8 cm long.
 */
type YZ = [number, number];
interface Notes { h: (x: number, y: number, z: number) => V3; hs: number; mw: number; eye: V3; ear: V3; er: number; sh: V3; hip: V3; loin: V3; hips: V3; body: V3; neck: V3 }

/** Toes and fingers from the inside out: degrees from straight ahead, and how long. */
const HIND: YZ[] = [[-44, 0.095], [-23, 0.145], [-5, 0.195], [13, 0.235], [37, 0.165]], FORE: YZ[] = [[-60, 0.068], [-19, 0.08], [15, 0.105], [50, 0.078]];

/** How long the pole of a thing for one clip is, and how many times smaller than life it lies in the belly. */
const POLE = 0.02, SMALL = 24;
/** How far the mouth is open as it is modelled, degrees; it is drawn for 5, and everything on the jaw is let down by the rest. */
const JAW = 12, DROP = (JAW - 5) * D;
const dropped = (j: V3, [x, y, z]: V3): V3 => { const u = y - j[1], v = z - j[2]; return [x, j[1] + u * Math.cos(DROP) - v * Math.sin(DROP), j[2] + v * Math.cos(DROP) + u * Math.sin(DROP)]; };

function skeleton(t: Traits): Skel {
  const b = t.body, hs = b.head * (1 + 0.07 * t.toon), lg = b.legs, wx = lerp(1, b.bulk, 0.6), s = new Skel(), lift = (lg < 1 ? 0.2 : 0.07) * (lg - 1) + 0.16 * Math.max(0, b.belly - 1), a = 15 * (b.stance - 1) * D, H: YZ = [0.225, -0.24];
  // (the back tips up about the hips; the head stays level on it)
  const R = ([y, z]: YZ): V3 => { const u = y - H[0], v = z - H[1]; return [0, H[0] + lift + u * Math.cos(a) + v * Math.sin(a), H[1] + v * Math.cos(a) - u * Math.sin(a)]; };
  s.bone('Body', null, R([0.305, -0.02])).bone('Loin', 'Body', R([0.3, -0.145])).bone('Hips', 'Loin', R(H)).bone('Chest', 'Body', R([0.325, 0.085])).bone('Neck1', 'Chest', R([0.35, 0.155])).bone('Head', 'Neck1', R([0.362, 0.2]));
  s.bone('Lungs', 'Body', R([0.27, -0.05]));
  const o = s.j('Head'), sn = b.snout, h = (x: number, y: number, z: number): V3 => [x * hs, o[1] + y * hs, o[2] + (z > 0.08 ? 0.08 + (z - 0.08) * sn : z) * hs], mw = b.mouth;
  const jw = h(0, -0.03, -0.03), low = (x: number, y: number, z: number): V3 => dropped(jw, h(x, y, z));
  s.bone('Jaw', 'Head', jw).bone('Throat', 'Jaw', low(0, -0.045, 0.045)).pair('Sac', 'Jaw', h(0.13 * mw, -0.045, -0.02));
  const eye = h(0.098 * lerp(1, mw, 0.6), 0.088, 0.075);
  // (an eye goes down into the head when it is shut, and with every mouthful)
  s.pair('Dome', 'Head', [eye[0], eye[1] - 0.05 * hs, eye[2]]).pair('Eye', 'Dome', eye).pair('Lid', 'Dome', eye);
  s.bone('Tongue', 'Jaw', low(0, -0.028, 0.19)).bone('TongueTip', 'Tongue', low(0, -0.028, 0.07));
  // what turns up in one clip only (a fly, a leaf) is kept in the belly, tiny, until that clip fetches it out: see `prop`
  for (const n of ['Fly', 'Leaf', 'Stem']) { const c = R([0.27, -0.02]); s.bone(n + 'Pole', 'Body', c).bone(n, n + 'Pole', [c[0], c[1], c[2] + POLE]); }
  const sh = R([0.27, 0.12]), fy = 0.02, top = sh[1] - fy, fz = 0.215 + 0.02 * (b.stance - 1);
  s.pair('Blade', 'Chest', [0.1 * wx, sh[1] + 0.03, sh[2] - 0.02]).pair('UpperArm', 'Blade', [0.13 * wx, sh[1], sh[2]]).pair('Forearm', 'UpperArm', [0.205 * wx, fy + top * 0.57, lerp(sh[2], fz, 0.35) - 0.09]).pair('Hand', 'Forearm', [0.182 * wx, fy + top * 0.14, fz - 0.045]).pair('Paw', 'Hand', [0.168 * wx, fy, fz]);
  const hp: V3 = [0.07 * wx, 0.205 + lift, -0.24], kn: V3 = [hp[0] + 0.165 * lg, hp[1] + 0.02, hp[2] + 0.235 * lg], hk: V3 = [kn[0] - 0.03 * lg, 0.05, kn[2] - 0.33 * lg], bl: V3 = [hk[0] + 0.03 * lg, fy, hk[2] + 0.2 * lg];
  s.pair('Thigh', 'Hips', hp).pair('Shin', 'Thigh', kn).pair('Foot', 'Shin', hk).pair('Toe', 'Foot', bl).pair('ToeTip', 'Toe', [bl[0] + 0.01, 0.014, bl[2] + 0.1 * b.toes]);
  for (const [side, sg, c] of [['Left', 1, 'L'], ['Right', -1, 'R']] as const) {
    s.legs.push({ id: 'F' + c, side: sg, kind: 'fore', bones: ['UpperArm', 'Forearm', 'Hand'].map((n) => side + n), toe: side + 'Paw', blade: side + 'Blade', fold: [1, 0.12], axis: [-1, 0, 0] });
    s.legs.push({ id: 'H' + c, side: sg, kind: 'hind', bones: ['Thigh', 'Shin', 'Foot'].map((n) => side + n), toe: side + 'Toe', fold: [1, 0.9], axis: [1, 0, 0] });
  }
  // what lies on the ground and stays there, whatever the frog does: only the first bone is moved about
  s.bone('Ground', null, [0, 0, 0]);
  const tail: string[] = [];
  if (t.options.tail === 'tadpole') for (let i = 0; i < 6; i++) { s.bone(`Tail${i + 1}`, i ? `Tail${i}` : 'Hips', [0, 0.19 + lift - 0.004 * i, -0.33 - 0.125 * b.tail * i]); tail.push(`Tail${i + 1}`); }
  s.roles = { front: ['Chest'], back: ['Loin', 'Hips'], neck: ['Neck1'], head: 'Head', jaw: 'Jaw', tail, ears: [], eye: 'Eye', lid: 'Lid', wing: [] };
  note<Notes>(t, { h, hs, mw, eye, ear: h(0.158 * mw, 0.012, 0.0), er: 0.036 * hs * b.ear, sh, hip: hp, loin: s.j('Loin'), hips: s.j('Hips'), body: s.j('Body'), neck: s.j('Neck1') });
  return s;
}

function flesh(k: Kit): void {
  const f = k.flesh, w = k.b('bulk'), { h, hs, mw, eye, ear, er } = noted<Notes>(k.traits), j = (n: string) => k.j(n), hip = j('Hips'), loin = j('Loin'), body = j('Body'), chest = j('Chest'), neck = j('Neck1'), tad = k.opt('tail') === 'tadpole', belly = k.b('belly');
  f.cell = 0.0125;
  f.tube({ part: 'trunk', bones: ['Hips', 'Loin', 'Body', 'Chest', 'Neck1'], k: 0.045, keys: [
    { p: [0, hip[1] - 0.05, hip[2] - 0.095], r: [0.058 * w, 0.045] },
    { p: [0, hip[1] - 0.002, hip[2] - 0.03], r: [0.112 * w, 0.088, 0.085 * belly] },
    { p: [0, loin[1] - 0.045, loin[2] - 0.01], r: [0.152 * w, 0.1, 0.118 * belly] },
    { p: [0, body[1] - 0.05, body[2]], r: [0.182 * w, 0.102, 0.14 * belly] },
    { p: [0, chest[1] - 0.035, chest[2]], r: [0.178 * w, 0.1, 0.142 * belly] },
    { p: [0, neck[1] - 0.012, neck[2] - 0.005], r: [lerp(0.165 * w, 0.165 * mw * hs, 0.5), 0.082, 0.112] },
    { p: h(0, 0.004, 0.0), r: [0.15 * mw * hs, 0.076 * hs, 0.075 * hs] },
  ] });
  // the lungs, which it blows itself up with
  f.ball({ part: 'trunk', bone: 'Lungs', at: [0, body[1] - 0.075 - 0.02 * (belly - 1), body[2] - 0.035], r: [0.178 * w, 0.122 * belly, 0.165], k: 0.05 });
  // the hump where the hips hang on the back, and the bone from there to the end of it
  f.tube({ part: 'trunk', bones: ['Hips', 'Loin'], k: 0.03, keys: [{ p: [0, hip[1] - 0.012, hip[2] - 0.085], r: 0.026 }, { p: [0, loin[1] + 0.034, loin[2] - 0.035], r: [0.05, 0.03] }, { p: [0, body[1] + 0.03, body[2]], r: [0.05, 0.02] }] });

  f.tube({ part: 'head', bones: ['Head'], k: 0.03 * hs, keys: [
    { p: h(0, 0.004, -0.055), r: [0.142 * mw * hs, 0.068 * hs, 0.05 * hs] },
    { p: h(0, 0.016, 0.03), r: [0.176 * mw * hs, 0.07 * hs, 0.05 * hs] },
    { p: h(0, 0.013, 0.11), r: [0.163 * mw * hs, 0.066 * hs, 0.044 * hs] },
    { p: h(0, 0.002, 0.185), r: [0.116 * mw * hs, 0.05 * hs, 0.034 * hs] },
    { p: h(0, -0.008, 0.235), r: [0.062 * mw * hs, 0.034 * hs, 0.026 * hs] },
  ] });
  const low = (x: number, y: number, z: number): V3 => dropped(j('Jaw'), h(x, y, z));
  f.tube({ part: 'chin', bones: ['Jaw'], k: 0.022 * hs, keys: [
    { p: low(0, -0.052, -0.05), r: [0.136 * mw * hs, 0.034 * hs, 0.05 * hs] },
    { p: low(0, -0.05, 0.03), r: [0.173 * mw * hs, 0.032 * hs, 0.046 * hs] },
    { p: low(0, -0.049, 0.11), r: [0.16 * mw * hs, 0.028 * hs, 0.038 * hs] },
    { p: low(0, -0.043, 0.185), r: [0.111 * mw * hs, 0.022 * hs, 0.029 * hs] },
    { p: low(0, -0.036, 0.23), r: [0.058 * mw * hs, 0.016 * hs, 0.02 * hs] },
  ] });
  f.ball({ part: 'throat', bone: 'Throat', at: low(0, -0.082, 0.05), r: [0.098 * mw * hs, 0.03 * hs, 0.085 * hs], k: 0.03 * hs });
  f.both(() => {
    // the muscle that shuts such a mouth
    f.ball({ part: 'head', bone: 'Head', at: h(0.128 * mw, -0.004, -0.035), r: [0.04 * hs, 0.05 * hs, 0.06 * hs], k: 0.03 * hs });
    f.ball({ part: 'cheek', bone: 'LeftSac', at: h(0.142 * mw, -0.046, -0.035), r: [0.03 * hs, 0.03 * hs, 0.042 * hs], k: 0.02 * hs });
    const r = 0.05 * hs * k.b('eyes');
    f.ball({ part: 'dome', bone: 'LeftDome', at: [eye[0] - 0.016 * hs, eye[1] - 0.006 * hs, eye[2] - 0.01 * hs], r: [r * 1.12, r * 1.1, r * 1.32], k: 0.022 * hs });
    f.dig({ cut: 'socket', at: [eye[0] + 0.006 * hs, eye[1] + 0.001 * hs, eye[2] + 0.004 * hs], r: r * 1.0, k: 0.004 });
    if (k.b('horns') > 0.05) { const n = k.b('horns'); f.tube({ part: 'dome', bones: ['LeftDome'], k: 0.02 * hs, keys: [{ p: [eye[0] - 0.012 * hs, eye[1] + 0.024 * hs, eye[2] - 0.004 * hs], r: [0.05 * hs, 0.056 * hs] }, { p: [eye[0] + 0.02 * hs, eye[1] + (0.036 + 0.02 * n) * hs, eye[2] - 0.004 * hs], r: [0.026 * hs, 0.034 * hs] }, { p: [eye[0] + (0.036 + 0.026 * n) * hs, eye[1] + (0.036 + 0.036 * n) * hs, eye[2] - 0.006 * hs], r: 0.008 * hs }] }); }
    f.dig({ cut: 'nostril', at: h(0.036 * mw, 0.026, 0.232), r: [0.0075 * hs, 0.006 * hs, 0.009 * hs], k: 0.003 });
    // the ear is a drum, flush with the skin
    if (k.b('ear') > 0.2) f.crease(Array.from({ length: 13 }, (_, i) => { const q = (i / 12) * TAU; return [ear[0] + 0.006, ear[1] + Math.cos(q) * er, ear[2] - 0.012 + Math.sin(q) * er] as V3; }), 0.006, 0.006);
    // the fold from the eye to the hip
    const ridge = k.b('ridge');
    if (ridge > 0.05) f.crease([[eye[0] + 0.015, eye[1] - 0.02 * hs, eye[2] - 0.06 * hs], [0.125 * w, neck[1] + 0.028, neck[2] - 0.03], [0.128 * w, body[1] + 0.012, body[2]], [0.108 * w, loin[1] + 0.012, loin[2]], [0.075 * w, hip[1] + 0.03, hip[2] - 0.02]], 0.0085, -0.0085 * ridge);
    // the glands behind a toad's eyes
    if (k.b('glands') > 0.05) { const g = k.b('glands'); f.ball({ part: 'gland', bone: 'Neck1', at: [0.108 * w, neck[1] + 0.035, neck[2] - 0.025], r: [0.026 + 0.018 * g, 0.018 + 0.014 * g, 0.045 + 0.02 * g], k: 0.012, turn: [12, 24, -20] }); }
  });
  f.mouth({ corner: h(0, -0.026, -0.022), tip: h(0, -0.022 - 0.29 * Math.tan(DROP / 2), 0.27), open: JAW, gap: 0.006 * hs, sag: -0.006 * hs });
  cutAs(f, 'lips');

  f.both(() => {
    const [sh, el, wr, ba] = ['UpperArm', 'Forearm', 'Hand', 'Paw'].map((n) => j('Left' + n)), [hp, kn, hk, bl] = ['Thigh', 'Shin', 'Foot', 'Toe'].map((n) => j('Left' + n)), m = k.b('meat'), thin = lerp(1, m, 0.5), sole = Math.max(1, thin), mid = (a: V3, b: V3, t: number, d: V3 = [0, 0, 0]): V3 => [lerp(a[0], b[0], t) + d[0], lerp(a[1], b[1], t) + d[1], lerp(a[2], b[2], t) + d[2]];
    f.limb('fore', 0.03, () => {
      f.tube({ part: 'arm', bones: ['LeftBlade', 'LeftUpperArm', 'LeftForearm', 'LeftHand', 'LeftPaw'], k: 0.014, keys: [
        { p: [sh[0] * 0.72, sh[1] + 0.012, sh[2] - 0.012], r: 0.052 * thin },
        { p: mid(sh, el, 0.45), r: [0.036 * thin, 0.04 * thin] },
        { p: el, r: 0.027 * thin },
        { p: mid(el, wr, 0.4, [0.004, 0, 0]), r: [0.034 * thin, 0.036 * thin] },
        { p: wr, r: [0.02 * thin, 0.021 * thin] },
        { p: [ba[0], ba[1] + 0.002, ba[2] - 0.004], r: [0.027 * sole, 0.0165] },
      ] });
    });
    f.limb('hind', 0.03, () => {
      f.tube({ part: 'thigh', bones: ['LeftThigh', 'LeftShin'], k: 0.012, keys: [
        { p: [hp[0] * 0.6, hp[1] - 0.004, hp[2] - 0.022], r: [0.06 * m, 0.066 * m] },
        { p: mid(hp, kn, 0.3), r: [0.055 * m, 0.064 * m] },
        { p: mid(hp, kn, 0.68), r: [0.036 * m, 0.044 * m] },
        { p: kn, r: [0.022 * thin, 0.0245 * thin] },
      ] });
      f.tube({ part: 'shank', bones: ['LeftShin', 'LeftFoot'], k: 0.006, keys: [
        { p: kn, r: 0.022 * thin },
        { p: mid(kn, hk, 0.36), r: [0.031 * m, 0.033 * m] },
        { p: mid(kn, hk, 0.7), r: [0.021 * thin, 0.022 * thin] },
        { p: hk, r: 0.0185 * thin },
      ] });
      f.tube({ part: 'foot', bones: ['LeftFoot', 'LeftToe'], k: 0.006, keys: [
        { p: [hk[0], hk[1] - 0.004, hk[2] - 0.004], r: 0.0185 * thin },
        { p: mid(hk, bl, 0.5, [0, -0.004, 0]), r: [0.0185 * sole, 0.017] },
        { p: [bl[0], bl[1], bl[2] - 0.01], r: [0.026 * sole, 0.0185] },
        { p: [bl[0] + 0.004, bl[1] - 0.003, bl[2] + 0.022], r: [0.028 * sole, 0.013] },
      ] });
    });
  });
  if (tad) {
    const n = 6, at = (i: number) => j(`Tail${i + 1}`), end = at(5), tl = k.b('tail');
    f.limb('tail', 0.03, () => f.tube({ part: 'tail', bones: ['Hips', ...Array.from({ length: n }, (_, i) => `Tail${i + 1}`)], k: 0.02, keys: [
      { p: [0, hip[1] - 0.03, hip[2] - 0.05], r: [0.06, 0.07] },
      ...[0, 1, 2, 3, 4, 5].map((i) => ({ p: at(i), r: [lerp(0.046, 0.013, i / 5), lerp(0.056, 0.016, i / 5)] as [number, number] })),
      { p: [0, end[1] - 0.004, end[2] - 0.1 * tl], r: 0.009 },
    ] }));
  }
  const warts = k.b('warts');
  if (warts > 0.05) f.relief((x, y, z) => {
    if (y < 0.05) return 0;
    const c = cells(x, y, z, 0.05, 3, 0.8), big = 0.45 + 0.55 * c.id, v = clamp(1 - (c.d / (0.24 + 0.2 * big)) ** 2, 0, 1);
    return warts * 0.011 * smoothstep(0.12, 0.24, y) * big * v * v * (3 - 2 * v);
  }, 0.011 * warts);
  f.finer('y', 0, 0.05, 1.7);
  f.finer('y', h(0, -0.045, 0)[1], h(0, -0.008, 0)[1], 2.3);
  f.finer('z', h(0, 0, 0.17)[2], h(0, 0, 0.29)[2], 1.5);
}

/** Where the `i`th toe is, `v` of the way along it (0 to 1). */
function toeAt(k: Kit, s: 1 | -1, hind: boolean, i: number, v: number): Vector3 {
  const b = v3(k.j('Left' + (hind ? 'Toe' : 'Paw'))), [a, l] = (hind ? HIND : FORE)[i], L = l * k.b('toes'), q = (a + (hind ? 8 : -10)) * D, r = 0.011;
  return new Vector3((b.x + Math.sin(q) * (0.012 + L * v)) * s, lerp(b.y, r, smoothstep(0, 0.5, v)) + 0.007 * Math.sin(Math.PI * Math.min(1, v * 1.1)), b.z + (hind ? 0.014 : 0.004) + Math.cos(q) * L * v);
}
function feet(k: Kit): void {
  const disc = k.b('discs'), fat = lerp(1, k.b('meat'), 0.4) * (k.opt('tail') === 'tadpole' ? 0.7 : 1), web = k.b('web');
  k.sides((s, side) => {
    for (const hind of [true, false]) {
      const list = hind ? HIND : FORE, skin = (v: number): Skin => (hind ? k.skel.skin({ [side + 'Toe']: 1 - smoothstep(0.3, 0.75, v), [side + 'ToeTip']: smoothstep(0.3, 0.75, v) }) : k.on(side + 'Paw'));
      list.forEach((_, i) => {
        const n = 12, line = Array.from({ length: n + 1 }, (_, e) => toeAt(k, s, hind, i, e / n)), r0 = 0.0108 * fat;
        k.coat('toe', (sink) => sweep(sink, line, (v) => r0 * (1.12 - 0.36 * v) * (1 + 0.3 * Math.exp(-(((v - 0.36) / 0.07) ** 2)) + 0.3 * Math.exp(-(((v - 0.7) / 0.06) ** 2))), (_p, v) => skin(v), { cols: k.n(7), caps: true }));
        const tip = line[n], d = hind ? 0.0105 : 0.0118, R = lerp(d * fat, 0.027, disc);
        k.coat(disc > 0.3 ? 'disc' : 'toe', (sink) => ball(sink, new Matrix4().makeScale(R, lerp(R * 0.85, 0.0105, disc), R * 1.08).setPosition(tip.x, lerp(R * 0.8, 0.0115, disc), tip.z), skin(1), { rows: 6, cols: k.n(10) }));
      });
      const deep = hind ? web : web * 0.35 - 0.1;
      if (deep > 0.08) for (let i = 0; i + 1 < list.length; i++) for (const g of [1, -1]) k.coat('web', (sink) => sheet(sink, 8, 6, (u, v, out) => {
        const c = 4 * u * (1 - u), w = v * deep * (1 - 0.3 * c);
        out.copy(toeAt(k, s, hind, i, w)).lerp(toeAt(k, s, hind, i + 1, w), u);
        out.y = lerp(out.y, 0.008, 0.75 * c) + g * 0.0014;
      }, (_p, _u, v) => skin(v * deep), new Vector3(0, g, 0)));
    }
  });
}

function parts(k: Kit): void {
  const { eye, hs } = noted<Notes>(k.traits), r = 0.05 * hs * k.b('eyes');
  const pupil = k.opt('pupil');
  eyes(k, { at: eye, r, dir: [1, 0.12, 0.62], iris: 0.86, pupil: pupil === 'round' ? 0.56 : 0.62, shape: pupil === 'upright' ? 'slit' : pupil === 'round' ? 'round' : 'bar', lid: 12, glint: 0.24, rim: 0.1, low: 46 });
  // the tongue is rooted at the front of the mouth and lies folded back: it flips out over the lip
  const { h, mw } = noted<Notes>(k.traits), jaw = k.j('Jaw'), [z0, z1] = [0.19, 0.03], root = k.j('Tongue'), tip = k.j('TongueTip'), way = k.on('Tongue'), end = k.on('TongueTip'), wt = 0.05 * mw * hs;
  for (const g of [1, -1]) sheet(k.sink('tongue'), 10, 10, (u, v, out) => { const a = u * 2 - 1, z = lerp(z0, z1, v), w = wt * (v < 0.7 ? lerp(0.72, 0.8, v / 0.7) : Math.sqrt(Math.max(0.003, 1 - ((v - 0.7) / 0.3) ** 2)) * lerp(0.8, 1, smoothstep(0.7, 0.8, v))); const q = dropped(jaw, h(0, -0.028 + g * 0.008 * Math.sqrt(1 - a * a * 0.96) * (0.7 + 0.6 * v) - 0.003 * Math.cos(a * 3), z)); out.set(a * w, q[1], q[2]); }, (p) => (p.z > lerp(root[2], tip[2], 0.86) ? way : end), new Vector3(0, g, 0));
  if (k.opt('tail') === 'tadpole') {
    const n = 6, at = Array.from({ length: n }, (_, i) => k.j(`Tail${i + 1}`)), tl = k.b('tail'), chain = k.chain(['Hips', ...at.map((_, i) => `Tail${i + 1}`)]), a = at[0], z0 = a[2] + 0.07, z1 = at[5][2] - 0.2 * tl;
    for (const s of [1, -1]) for (const up of [1, -1]) k.coat('fin', (sink) => sheet(sink, 5, 26, (u, v, out) => {
      const q = Math.sin(Math.PI * Math.pow(u, 0.72)) * (up > 0 ? 0.105 : 0.085) * (0.6 + 0.4 * tl) + 0.012 * (1 - u), z = lerp(z0, z1, u);
      out.set(s * 0.0045 * (1 - v), a[1] - 0.02 * u + up * (0.012 + q * v * (1 + 0.05 * Math.sin(u * 40))), z);
    }, (p) => chain(p), new Vector3(s, 0, 0)));
  }
  // a fly, and a leaf to sit out the rain under: life size over SMALL
  {
    const c = v3(k.j('Fly')), q = 1 / SMALL, at = (x: number, yy: number, z: number) => new Vector3(c.x + x * q, c.y + yy * q, c.z + z * q), skin = k.on('Fly');
    k.bead('bug', at(0, 0, 0), [0.02 * q, 0.019 * q, 0.026 * q], skin, { rows: 7, cols: 10 });
    k.bead('bug', at(0, 0.004, 0.034), [0.015 * q, 0.014 * q, 0.012 * q], skin, { rows: 6, cols: 10 });
    k.bead('bug', at(0, -0.006, -0.036), [0.017 * q, 0.016 * q, 0.03 * q], skin, { rows: 7, cols: 10 });
    k.sides((s) => {
      k.bead('bugEye', at(0.012 * s, 0.008, 0.038), 0.009 * q, skin, { rows: 6, cols: 8 });
      for (const g of [1, -1]) sheet(k.sink('bugWing'), 5, 8, (u, v, out) => { const a = u * TAU, x = 0.046 + 0.04 * Math.cos(a) * v, z = -0.024 + 0.021 * Math.sin(a) * v; out.copy(at(s * x, 0.02 + 0.014 * (x / 0.08) + g * 0.0008, z - 0.3 * x)); }, () => skin, new Vector3(0, g, 0), true);
      for (const z of [-0.012, 0.004, 0.018]) k.cord('bug', [at(0.012 * s, -0.012, z), at(0.034 * s, -0.008, z * 1.8), at(0.042 * s, -0.034, z * 2.2)], 0.0024 * q, skin, { cols: 4 });
    });
    const l = v3(k.j('Leaf')), skin2 = k.on('Leaf'), R = 0.56, leaf = (u: number, v: number, g: number) => {
      // a water lily's: round, with a notch where the stalk is, the rim a little up and down
      const a = lerp(0.09, TAU - 0.09, u), rr = R * v * (1 + 0.03 * Math.sin(a * 7)), dip = 0.02 * Math.cos(a * 9) * v * v - 0.17 * v * v;
      return new Vector3(l.x + (Math.sin(a) * rr) / SMALL, l.y + (dip + g * 0.006 - 0.004 * Math.abs(Math.sin(a * 4.5)) * v) / SMALL, l.z + (-Math.cos(a) * rr) / SMALL);
    };
    for (const g of [1, -1]) sheet(k.sink(g > 0 ? 'leaf' : 'leafUnder'), 8, 40, (u, v, out) => { out.copy(leaf(u, Math.max(0.01, v), g)); }, () => skin2, new Vector3(0, g, 0));
    for (let i = 0; i < 9; i++) for (const g of [1, -1]) k.cord('leafVein', [0.04, 0.35, 0.65, 0.93].map((v) => leaf((i + 0.5) / 9, v, g * 1.5)), 0.007 / SMALL, skin2, { cols: 4 });
    // a reed to climb: it lies along the belly, and has no knots, for it would be seen to stand still
    const r = v3(k.j('Stem')), on = k.on('Stem'), long = 1.6;
    k.cord('reed', [-0.5, 0, 0.5].map((v) => new Vector3(r.x, r.y, r.z + (v * long) / SMALL)), 0.038 / SMALL, on, { cols: 10 });
    for (let i = 0; i < 6; i++) { const q = (i / 6) * TAU; k.cord('leafVein', [-0.49, 0, 0.49].map((v) => new Vector3(r.x + (Math.cos(q) * 0.036) / SMALL, r.y + (Math.sin(q) * 0.036) / SMALL, r.z + (v * long) / SMALL)), 0.006 / SMALL, on, { cols: 4 }); }
    k.cord('leafVein', [[0, 0.004, 0], [0.01, -0.12, 0.01], [-0.01, -0.3, 0.02], [0.012, -0.46, 0.0]].map(([x, yy, z]) => l.clone().add(new Vector3(x, yy, z).multiplyScalar(1 / SMALL))), 0.017 / SMALL, skin2, { cols: 7 });
  }
  feet(k);
  // a hat goes between the eyes; a collar under the chin and before the arms
  const hat = k.flesh.hit([0, eye[1] - 0.05 * hs, eye[2] - 0.018 * hs], [0, 1, 0]), nk: V3 = [0, k.j('Neck1')[1] - 0.045, k.j('Neck1')[2] - 0.034], front: V3 = [0, -0.16, 1], g: V3 = [0, k.j('Body')[1] - 0.045, k.j('Body')[2] + 0.02];
  if (hat) k.anchor('hat', { bone: 'Head', at: hat, r: 0.062 * hs });
  k.anchor('neck', { bone: 'Neck1', at: nk, up: [0, 1, 0.16], ahead: front, r: 0.14 * k.b('bulk') });
  k.anchor('girth', { bone: 'Body', at: g, r: 0.8 * (k.flesh.hit(g, [1, 0, 0], 2, true)?.x ?? 0.18) });
}

type C = Record<string, RGB>;
const LEGS = ['thigh', 'shank', 'foot', 'arm'];
function paint(p: Spot, c: C, t: Traits): void {
  const N = noted<Notes>(t), { hs, eye, ear, er, sh } = N, o = N.h(0, 0, 0), ax = Math.abs(p.x), u = ax / hs, v = (p.y - o[1]) / hs, z = (p.z - o[2]) / hs, pat = t.pattern, seed = t.seed;
  if (p.cut === 'lips') {
    // dark along the edge of the jaws, red from there in, and darker down the throat
    const W = N.mw * keys(z, [[-0.02, 0.165], [0.03, 0.172], [0.11, 0.158], [0.185, 0.112], [0.235, 0.058], [0.26, 0]]);
    p.set(c.mouth).mix(c.lipline, 1 - edge(W - u, 0.02, 0.01)).tone(1 - 0.55 * (1 - edge(z, 0.03, 0.1)));
    return;
  }
  if (p.on === 'fin') { p.set(c.fin).mix(c.dark, 0.6 * spots(p, 0.05, 0.2, seed, 0.06)).mix(c.coat, 0.6 * (1 - edge(Math.abs(p.y - N.hips[1] + 0.035), 0.045, 0.02))); return; }
  const head = p.part === 'head' || p.part === 'dome' || p.part === 'cheek', chin = p.part === 'chin' || p.part === 'throat', leg = LEGS.includes(p.part), wild = (noise(p.x, p.y, p.z, 0.035, seed) - 0.5) * 2, fine = (noise(p.x, p.y, p.z, 0.012, seed + 3) - 0.5) * 2;
  if (p.on === 'toe' || p.on === 'web' || p.on === 'disc') {
    p.set(p.on === 'web' ? c.web : c.toes);
    if (p.on === 'web') p.tone(0.92 + 0.1 * fine);
    else if (pat === 'spotted' || pat === 'mottled' || pat === 'marble') p.mix(c.dark, 0.5 * stripes(p, Math.hypot(p.x, p.z), 0.05, 0.36, 0.3, seed));
    return;
  }
  // from the back down: the coat, then what lies on the ground; the lips are where the mouth is
  const low = chin ? 1 : head ? 1 - edge(v + 0.012 * wild, u > 0.11 ? -0.012 : -0.02, 0.012) : leg ? 1 - edge(p.ny + 0.2 * wild, p.part === 'arm' ? -0.55 : -0.78, 0.1) : 1 - edge(p.ny + 0.32 * wild + 0.12 * fine, -0.1, 0.12);
  const back = head ? edge(v, 0.0, 0.03) : edge(p.ny + 0.2 * wild, 0.1, 0.2);
  p.set(c.coat);
  if (pat !== 'gold' && pat !== 'jewel' && pat !== 'bands') p.tone(0.95 + 0.09 * cloud(p.x, p.y, p.z, 0.09, seed + 9) + 0.05 * back);
  if (pat === 'spotted' || pat === 'mottled') {
    // blots with a pale rim, bars across the legs
    const size = pat === 'spotted' ? 0.105 : 0.085, fill = pat === 'spotted' ? 0.27 : 0.33;
    if (leg) { const bar = stripes(p, p.along + 0.03 * p.side, 0.082, 0.44, 0.22, seed), rim = stripes(p, p.along + 0.03 * p.side, 0.082, 0.62, 0.22, seed); p.mix(c.pale, 0.5 * rim).mix(c.dark, bar); }
    else { p.mix(c.pale, 0.55 * spots(p, size, fill + 0.085, seed, 0.05)).mix(c.dark, spots(p, size, fill, seed, 0.05)); if (pat === 'mottled') p.mix(c.pale, 0.55 * (1 - edge(noise(p.x, p.y, p.z, 0.03, seed + 21), 0.27, 0.05))); }
  }
  if (pat === 'marble') {
    // big patches with a dark line round them, the same on both sides, as on a carpet
    const m = cloud(ax, p.y, p.z, 0.15, seed + 2), line = 1 - edge(Math.abs(m - 0.5), 0.028, 0.012);
    p.mix(c.pale, edge(m, 0.5, 0.01)).mix(c.dark, line);
    if (leg) p.mix(c.dark, 0.85 * stripes(p, p.along, 0.07, 0.3, 0.3, seed));
  }
  if (pat === 'jewel') p.mix(c.dark, head || p.ny > -0.3 ? spots(p, leg ? 0.052 : 0.07, leg ? 0.25 : 0.33, seed, 0.05) : 0);
  if (pat === 'bands') {
    const w = 0.05 * wild, along = leg ? stripes(p, p.along + 0.02, 0.12, 0.5, 0.25, seed) : 1 - edge(Math.abs(((p.z + w + 0.31) / 0.215) % 1 - 0.5), 0.27, 0.03);
    p.mix(c.dark, along);
    if (!leg) p.mix(c.dark, spots(p, 0.075, 0.2, seed, 0.05));
  }
  if (pat === 'glass') { const sp = spots(p, 0.05, 0.16, seed, 0.06); p.mix(c.pale, sp * back); }
  if (low > 0) {
    p.mix(chin || head ? c.throat : c.belly, low);
    if (pat === 'spotted' || pat === 'mottled') p.mix(c.dark, 0.28 * low * (1 - edge(noise(p.x, p.y, p.z, 0.022, seed + 5), 0.3, 0.06)));
    if (pat === 'marble') p.mix(c.dark, 0.7 * low * spots(p, 0.07, 0.22, seed + 4, 0.05));
    if (pat === 'jewel') p.mix(c.dark, 0.9 * low * spots(p, 0.06, 0.2, seed + 4, 0.05));
    if (pat === 'bands') p.mix(c.dark, low * edge(noise(p.x, p.y, p.z, 0.06, seed + 5), 0.42, 0.04));
  }
  const S = p.along, trunk = p.part === 'trunk';
  if (pat === 'bars') {
    // the flanks are kept hidden until it jumps: blue with cream bars, and orange feet
    const flank = trunk && p.z > N.hip[2] - 0.02 && p.z < sh[2] + 0.02 ? edge(-p.ny + 0.1 * wild, -0.28, 0.06) * edge(p.ny, -0.6, 0.1) : 0;
    p.mix(c.flank, flank).mix(c.belly, flank * (1 - edge(Math.abs((((p.z + 0.012 * wild) / 0.062) % 1 + 1) % 1 - 0.5), 0.17, 0.05)));
    if (leg && p.part !== 'thigh') p.mix(c.flank, 0.9 * edge(-p.nx * p.side, 0.25, 0.1) * (1 - low));
    if (p.part === 'thigh') p.mix(c.flank, edge(-p.ny, 0.15, 0.1) * (1 - low));
    if (p.part === 'foot') p.mix(c.toes, edge(S, 0.12, 0.03));
  }
  if (pat === 'glass' && trunk && low > 0) {
    // what is under a skin like that: the gut, the liver, the bright red heart
    const at = (x: number, zz: number, rx: number, rz: number) => 1 - edge(Math.hypot((p.x - x) / rx, (p.z - zz) / rz) + 0.12 * fine, 1, 0.1);
    p.mix(c.gut, 0.9 * low * at(0.01, -0.09, 0.105, 0.09)).mix(c.liver, 0.85 * low * at(0.04, 0.025, 0.075, 0.045)).mix(c.heart, low * at(-0.012, 0.085, 0.03, 0.028));
    p.mix(c.liver, 0.5 * low * at(0.01, -0.09, 0.105, 0.09) * (1 - edge(Math.abs(Math.sin(p.x * 60 + Math.sin(p.z * 50) * 2)), 0.25, 0.1)));
  }
  if (pat === 'gold') p.mix(c.pale, 0.8 * spots(p, 0.06, 0.18, seed, 0.06) * back).mix(c.dark, 0.35 * strokes(p, 0.05, 0.022, 0.25, 4));
  // the mask from the eye over the drum to the arm, a pale lip under it
  if (pat === 'spotted' || pat === 'bars' || pat === 'plain') {
    const M: V3[] = [[eye[0] + 0.02, eye[1] - 0.045 * hs, eye[2] - 0.02], [ear[0], ear[1], ear[2] - 0.012], [sh[0] + 0.03, sh[1] + 0.02, sh[2] - 0.015]], d = p.from(M, true), much = pat === 'spotted' ? 1 : pat === 'plain' ? 0.75 : 0;
    p.mix(c.mask, much * (leg ? 0 : 1) * (1 - edge(d + 0.006 * wild, 0.036 * hs, 0.008)));
    if (head) p.mix(c.lip, 0.9 * edge(v, -0.024, 0.006) * (1 - edge(v + 0.006 * wild, u > 0.08 ? -0.002 : -0.012, 0.007)) * edge(u + z * 0.3, 0.05, 0.02));
  }
  if (head) p.mix(c.dark, 0.8 * (1 - edge(Math.abs(v + 0.024), 0.0035, 0.004)) * edge(z, -0.05, 0.03));
  // the drum: a ring, and a dot where the bone is
  if (t.body.ear > 0.2 && ax > 0.1 * hs && (head || trunk)) { const d = Math.hypot(p.y - ear[1], p.z - ear[2] + 0.012) / er; if (d < 1.3) p.mix(c.drum, 0.85 * (1 - edge(d, 0.86, 0.12))).mix(c.mask, 0.75 * (1 - edge(Math.abs(d - 1), 0.13, 0.08))).mix(c.mask, 0.45 * (1 - edge(d, 0.3, 0.12))); }
  if (t.body.ridge > 0.05 && trunk) { const w = lerp(1, t.body.bulk, 1), R: V3[] = [[eye[0] + 0.015, eye[1] - 0.02 * hs, eye[2] - 0.06 * hs], [0.125 * w, N.neck[1] + 0.028, N.neck[2] - 0.03], [0.128 * w, N.body[1] + 0.012, N.body[2]], [0.108 * w, N.loin[1] + 0.012, N.loin[2]], [0.075 * w, N.hips[1] + 0.03, N.hips[2] - 0.02]], d = p.from(R, true); p.mix(c.ridge, 0.85 * (1 - edge(d, 0.0085, 0.005))).mix(c.dark, 0.5 * (1 - edge(Math.abs(d - 0.0125), 0.0025, 0.003)) * (p.ny < 0.8 ? 1 : 0.4)); }
  if (t.body.glands > 0.05 && p.part === 'gland') p.mix(c.pale, 0.35).mix(c.dark, 0.5 * spots(p, 0.022, 0.2, seed, 0.1));
  if (t.body.warts > 0.05 && !low) { const q = cells(p.x, p.y, p.z, 0.05, 3, 0.8), r = 0.24 + 0.2 * (0.45 + 0.55 * q.id); p.mix(c.wart, 0.6 * Math.min(1, 1.4 * t.body.warts) * (1 - edge(q.d, r * 0.5, 0.1))).mix(c.dark, 0.55 * Math.min(1, t.body.warts) * (1 - edge(Math.abs(q.d - r), 0.045, 0.05))); }
  if (p.part === 'tail') p.mix(c.dark, 0.5 * spots(p, 0.05, 0.22, seed + 2, 0.06));
  // wet: short lights that lie along the back; and the pen, in the hollows of the sides
  if (t.body.warts < 0.3 && p.ny > 0.25) p.mix([1, 1, 0.94], 0.34 * strokes(p, 0.045, 0.026, 0.16, 5));
  if (p.ny < 0.35) p.tone(1 - 0.3 * strokes(p, 0.034, 0.013, 0.2, 2) * (low ? 0.5 : 1));
}

// ---- how it moves -------------------------------------------------------------------------------------------------------------------------------
/** Points of its underside as modelled, to let it down on them. */
function under(p: APose, a: ClipContext): [string, V3][] {
  const s = p.skel, b = a.body.belly ?? 1, y = (n: string, d: number, z = 0): [string, V3] => { const j = s.j(n); return [n, [0, j[1] - d, j[2] + z]]; };
  return [y('Hips', 0.002 + 0.085 * b, -0.03), y('Hips', 0.09, -0.09), y('Loin', 0.045 + 0.118 * b, -0.01), y('Body', 0.05 + 0.14 * b), y('Body', 0.075 + 0.124 * b, -0.06), y('Chest', 0.035 + 0.142 * b)];
}
/** A hind leg folded in three beside the rump, its knee ahead and out: where the ball of the foot is from where it is modelled. */
const FOLD = { ahead: -0.12, out: 0.3, splay: 4, toe: 10 };
/** On its haunches: the hips let down until the rump lies on the ground, `up` degrees of its back over how it is modelled, the hind legs folded in three beside it. */
function squat(p: APose, a: ClipContext, k = 1, o: { up?: number; over?: number } = {}): void {
  tilt(p, (o.up ?? 13) * k);
  settle(p, k, under(p, a), o.over ?? 0.03);
  p.leg('H', { lay: k, ahead: FOLD.ahead * k, out: FOLD.out * k, splay: FOLD.splay * k, toe: FOLD.toe * k });
  p.leg('F', { ahead: -0.16 * k, out: 0.04 * k, splay: 24 * k, toe: -10 * k });
}
/** Head in line with the back or level, whatever is wanted: `up` degrees over level. */
const face = (p: APose, up = 0, much = 1): APose => p.level(0.8 * much).head({ up });
/** A leg straight out behind along the body, as in a leap and a kick: `k` of the way, `wide` how far apart. */
function trail(p: APose, id: string, k: number, wide = 0.16, down = 0.3, far = 1): void {
  const s = p.skel, l = s.legs.find((q) => q.id === id)!, h = s.at[s.index[l.bones[0]]], n = span(s, id) * 0.98 * far, d = new Vector3(wide * l.side, -down, -1).normalize().multiplyScalar(n);
  put(p, id, point(p, 'Hips', h.clone().add(d)), k);
  const g = p.legs[id];
  Object.assign(g, { flat: g.flat * (1 - k), lay: g.lay * (1 - k), splay: lerp(g.splay, 8, k), curl: 10 * k, toe: g.toe * (1 - k) });
}
/** A hind leg folded up against the flank in the air, `k` of the way. */
function tucked(p: APose, id: string, k: number, up = 0.35, ahead = 0): void {
  const s = p.skel, l = s.legs.find((q) => q.id === id)!, L = legOf(s), r = s.at[s.index[l.toe]];
  put(p, id, point(p, 'Hips', new Vector3(r.x + 0.25 * L * l.side, r.y + up * L, r.z + ahead * L)), k);
  const g = p.legs[id];
  Object.assign(g, { flat: g.flat * (1 - k), lay: g.lay * (1 - k), splay: lerp(g.splay, 6, k), curl: lerp(g.curl, 0, k) });
}
const LEN = new WeakMap<Skel, Record<string, number>>();
/** How long a leg is, all of it straight. */
function span(s: Skel, id: string): number {
  let m = LEN.get(s);
  if (!m) LEN.set(s, (m = Object.fromEntries(s.legs.map((l) => { const j = [...l.bones, l.toe].map((b) => s.at[s.index[b]]); return [l.id, j.slice(1).reduce((n, v, i) => n + v.distanceTo(j[i]), 0)]; }))));
  return m[id];
}
/** The hands' and the feet's toes spread (over 1) or closed. */
const spread = (p: APose, k: number, which = 'FH'): void => { for (const s of ['Left', 'Right']) { if (which.includes('H')) p.scales.set(s + 'Toe', [k, 1, 1]); if (which.includes('F')) p.scales.set(s + 'Paw', [k, 1, 1]); } };
/** Blown up (over 0) or let out: the lungs, and the trunk over them. */
const blown = (p: APose, k: number): void => { p.scales.set('Lungs', [1 + 0.26 * k, 1 + 0.2 * k, 1 + 0.12 * k]); };
/** The sac it croaks with, 0 to 1: the skin of the throat, or one at each cheek. */
function sac(p: APose, a: ClipContext, k: number): void {
  if (a.options.sac === 'its cheeks') { for (const s of ['Left', 'Right']) p.scales.set(s + 'Sac', [1 + 1.7 * k, 1 + 1.7 * k, 1 + 1.35 * k]); p.scales.set('Throat', [1, 1 + 0.5 * k, 1]); }
  else p.scales.set('Throat', [1 + 0.95 * k, 1 + 3.3 * k, 1 + 0.75 * k]);
}
/** Something that is seen in one clip only, fetched out of its belly to a place in the world: `size` 1 as big as it is, 0 not there. */
function prop(p: APose, name: 'Fly' | 'Leaf' | 'Stem', at: Vector3, size: number, q = new Quaternion()): void {
  const pole = bone(p, name + 'Pole'), d = at.clone().sub(pole.p), l = Math.max(1e-4, d.length()), back = pole.q.clone().invert(), turn = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), d.multiplyScalar(1 / l).applyQuaternion(back)), s = l / POLE, z = (SMALL * Math.max(0.001, size)) / s;
  p.turns.set(name + 'Pole', turn);
  p.scales.set(name + 'Pole', [s, s, s]);
  p.turns.set(name, pole.q.clone().multiply(turn).invert().multiply(q));
  p.scales.set(name, [z, z, z]);
}
/** The tongue thrown out at something, `k` of the way there; gives where its end is. Called when the head and the jaw are where they are going to be. */
function lick(p: APose, a: ClipContext, at: Vector3, k: number): Vector3 {
  const s = p.skel, o = s.at[s.index.Tongue], long = o.distanceTo(s.at[s.index.TongueTip]) + 0.035, j = bone(p, 'Jaw'), q = j.q.clone().multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), (p.gape - JAW) * D)), root = o.clone().sub(s.at[s.index.Jaw]).applyQuaternion(q).add(j.p);
  const d = at.clone().sub(root).applyQuaternion(q.clone().invert()), far = d.length(), over = smoothstep(0, 0.35, k), size = Math.max(1, lerp(1, far / long, smoothstep(0.12, 1, k)));
  void a;
  p.turn('Tongue', (over * ((Math.atan2(d.y, -Math.hypot(d.x, d.z)) + TAU) % TAU)) / D, (over * Math.atan2(d.x, d.z)) / D);
  p.scales.set('Tongue', [lerp(1, 0.95, over), 1 + 1.7 * over, size]);
  p.scales.set('TongueTip', [lerp(1, 1.5, over), 1, 1 / size]);
  return root.lerp(at, (over * Math.min(1, (size * long) / far)));
}
/** A fly's way of flying: here and there about a place. */
const buzz = (t: number, at: Vector3, r = 0.1): Vector3 => at.clone().add(new Vector3(Math.sin(t * 9.1) * r + Math.sin(t * 23) * r * 0.3, Math.sin(t * 12.7 + 1) * r * 0.5, Math.cos(t * 7.3) * r * 0.8));

/** Every foot and hand held within what its leg can reach, the way the solver has it; and no belly in the ground. */
function able(p: APose, a: ClipContext, floor = !p.through && !p.lie): void {
  if (floor) lifted(p, a);
  const s = p.skel, L = legOf(s);
  for (const l of s.legs) {
    const g = p.legs[l.id];
    if (g.free >= 1) continue;
    let from = bone(p, l.bones[0]).p;
    if (l.blade) { const b = bone(p, l.blade); from = s.at[s.index[l.bones[0]]].clone().sub(s.at[s.index[l.blade]]).applyAxisAngle(new Vector3(1, 0, 0), -clamp(g.ahead * 26 * (1 - g.free), -18, 18) * D).applyQuaternion(b.q).add(b.p); }
    const r = s.at[s.index[l.toe]], at = new Vector3(r.x + g.out * l.side * L, r.y + g.up * L, r.z + g.ahead * L), n = span(s, l.id), far = 0.955 * n;
    // (toes that hang are longer than a sole is thick)
    if (floor) at.y = Math.max(at.y, r.y + 0.1 * (1 - g.flat) * (a.body.toes ?? 1) * (l.kind === 'hind' ? 1 : 0.4));
    const d = at.distanceTo(from), near = (l.kind === 'hind' ? 0.3 : 0.2) * n * (1 - g.flat);
    if (d > far) at.lerp(from, 1 - far / d);
    else if (d < near) at.lerp(from, 1 - near / Math.max(1e-4, d));
    g.lay *= 1 - smoothstep(0.34, 0.92, d / n);
    put(p, l.id, at);
  }
}
/** Up until nothing of its underside is in the ground. */
function lifted(p: APose, a: ClipContext): void {
  const low = Math.min(...under(p, a).map(([b, at]) => point(p, b, at).y));
  if (low < 0.004) p.y += (0.004 - low) / legOf(p.skel);
}
/** How flat on the ground the heel has to be for a hip that is so low. */
const heel = (p: APose, id: string): number => 1 - smoothstep(0.17, 0.36, bone(p, id === 'HL' ? 'LeftThigh' : 'RightThigh').p.y);

/** The haunches as it sits between two clips: where every clip of its own begins and ends. */
function sat(p: APose, a: ClipContext, k = 1): void {
  squat(p, a, k);
  face(p, 6 * k, k);
}
/** Low on its bent legs, belly clear of the ground, elbows and knees out: how it crawls. */
function crawl(p: APose, a: ClipContext, high = 0.3): void {
  tilt(p, 3);
  settle(p, 1, under(p, a), high);
  p.leg('H', { splay: 4, out: 0.42, ahead: -0.1, toe: 12 });
  p.leg('F', { splay: 34, out: 0.22, ahead: -0.05, toe: -14 });
  face(p, 4);
}
/** The hind feet of a crawl: flat as they come down, the heel up as they leave. */
function heels(p: APose, a: ClipContext, u: number, g = a.gaits.walk): void {
  for (const id of ['HL', 'HR']) { const at = (((u - g.beats[id]) % 1) + 1) % 1, on = at / g.down, v = (at - g.down) / (1 - g.down); p.leg(id, { lay: 0.9 * (at < g.down ? 1 - smoothstep(0.45, 1, on) : smoothstep(0.55, 1, v)) }); }
}
/** Croaking, `n` times: the lungs are pressed into the sac and it sounds; `beats` when each begins, `long` how long it lasts, `hum` how fast it trembles. */
function croak(p: APose, t: number, a: ClipContext, beats: number[], long: number, o: { hum?: number; up?: number; keep?: number; from?: number; to?: number } = {}): void {
  sat(p, a);
  const from = o.from ?? 0.05, to = o.to ?? beats[beats.length - 1] + long + 0.3, k = hold(t, from, from + 0.3, to - 0.25, to), b = Math.max(...beats.map((c) => hold(t, c, c + long * 0.3, c + long * 0.62, c + long)));
  // (its mouth stays shut all the while)
  tilt(p, ((o.up ?? 9) + 3 * b) * k);
  p.leg('F', { splay: 24 + 8 * b });
  p.head({ up: 5 * k + 3 * b });
  sac(p, a, Math.max((o.keep ?? 0.18) * k, b) * (1 + 0.05 * wave(t * (o.hum ?? 14)) * b));
  blown(p, 0.7 * k - 1.25 * b);
  p.blink(0.35 * b);
}
function swimKick(p: APose, u: number, a: ClipContext, much = 1): void {
  // the legs drawn up slowly, thrown back at once, and then a long glide with everything along the body
  const out = keys(u, [[0, 0.72], [0.08, 0.9], [0.4, 0.02], [0.44, 0], [0.58, 1], [0.8, 1], [1, 0.72]]) * much + 1 - much;
  p.through = true;
  p.up += -14 + 7 * hold(u, 0.4, 0.55, 0.6, 0.9);
  p.y += 0.6 + 0.12 * wave(u + 0.1);
  p.z += 0.5 * keys(u, [[0, 0.3], [0.44, -0.9], [0.68, 0.9], [1, 0.3]]) * much;
  for (const id of ['HL', 'HR']) {
    const wide = 1.5 * hold(u, 0.42, 0.5, 0.5, 0.62) + 0.12;
    tucked(p, id, 1, 0.55, -0.35);
    trail(p, id, smoothstep(0, 1, out), wide, 0.12);
  }
  // the hands: out and back once as the legs come up, then laid along the belly
  const h = hold(u, 0.05, 0.25, 0.3, 0.52);
  for (const id of ['FL', 'FR']) arm(p, id, { out: 0.1 + 0.5 * h, up: 0.5 + 0.35 * h, ahead: lerp(-0.95, 0.15, h), curl: 50 - 60 * h, splay: 30 });
  spread(p, 1 + 0.35 * hold(u, 0.4, 0.5, 0.56, 0.7) - 0.45 * hold(u, 0.62, 0.8, 1.3, 1.4) - 0.45 * (1 - smoothstep(0, 0.12, u)), 'H');
  p.neck({ up: 2 }).head({ up: 6 - 5 * hold(u, 0.42, 0.55, 0.65, 0.85) });
  void a;
}

/** Its own chain of leaps: how long the feet are down, and the way of the body over it. */
const HOP = { time: 2.95, stride: 9, down: 0.47 };
function hops(p: APose, u: number, a: ClipContext): void {
  const L = legOf(p.skel), T = a.gaits.gallop.time, d = HOP.down, S = a.gaits.gallop.stride, air = 1 - d, h = riseOf(T, air), y0 = 2.2, y1 = 0.4, v0 = (4 * h + y1 - y0) / air, v1 = (-4 * h + y1 - y0) / air, w = (u - d) / air, ground = 2.7, V = (S - ground) / air;
  // over the ground: it lands on its hands, folds up behind them, and is gone again
  const y = u < d ? path(u, [[0, y1, v1], [0.17, 0.02, 0], [0.25, 0, 0], [d, y0, v0]]) : y0 + (y1 - y0) * w + 4 * h * w * (1 - w), z = u < d ? path(u, [[0, 0, V], [0.14, 0.85, 1.6], [0.26, 1.05, 1.2], [d, ground, V]]) : ground + V * (u - d), mid = 0.5 * S - 0.5 * ground - 0.2;
  const pitch = keys(u, [[0, -24], [0.13, 8], [0.25, 14], [0.4, 32], [d + 0.02, 40], [0.72, 6], [0.9, -26], [1, -24]]);
  squat(p, a, 1, { up: 0 });
  tilt(p, 0);
  p.y += y;
  p.z += z - S * u + mid - 0.9;
  p.up += pitch;
  p.spine({ arch: 10 * hold(u, 0.02, 0.14, 0.24, 0.4) - 7 * hold(u, 0.42, 0.52, 0.6, 0.8) });
  const shift = mid - 0.9;
  if (u < d) lifted(p, a);
  for (const l of p.skel.legs) {
    const r = p.skel.at[p.skel.index[l.toe]], g = p.legs[l.id];
    if (l.kind === 'fore') {
      // the hands take the landing, turned in, and leave as it straightens
      const on = 0.24, planted = (q: number) => new Vector3(r.x + 0.06 * L * l.side, r.y, r.z + (0.3 + shift - S * q) * L);
      if (u <= on) put(p, l.id, planted(u)), Object.assign(g, { flat: 1, tip: 30 * smoothstep(0.16, on, u) });
      else {
        const v = (u - on) / (1 - on), b = smoothstep(0, 0.3, v), f = smoothstep(0.5, 0.86, v), e = smoothstep(0.84, 1, v);
        arm(p, l.id, { out: 0.16 - 0.1 * f, up: 0.3 + 0.25 * b * (1 - f), ahead: -0.55 * b * (1 - f) + 0.55 * f, curl: 46 * (1 - f), splay: 24 });
        const was = new Vector3(r.x + g.out * l.side * L, r.y + g.up * L, r.z + g.ahead * L);
        put(p, l.id, planted(u).setY(r.y + 0.05).lerp(was, smoothstep(0, 0.22, v)).lerp(planted(u - 1), e));
        g.flat = Math.max(1 - smoothstep(0, 0.2, v), e);
      }
    } else {
      const from = 0.13, to = d + 0.01, uu = u < from ? u + 1 : u, planted = (q: number) => new Vector3(r.x + FOLD.out * L * l.side, r.y, r.z + (0.9 + shift - S * q) * L);
      if (uu <= to) { put(p, l.id, planted(uu)); Object.assign(g, { lay: Math.max(heel(p, l.id) * (1 - smoothstep(0.3, 0.46, uu)), 1 - smoothstep(0.2, 0.4, uu)), flat: 1, tip: 80 * smoothstep(0.32, to, uu), splay: lerp(FOLD.splay, 12, smoothstep(0.24, 0.44, uu)), toe: FOLD.toe * (1 - smoothstep(0.24, 0.44, uu)) }); }
      else {
        const v = (uu - to) / (1 + from - to), out = smoothstep(0, 0.24, v), fold = smoothstep(0.42, 0.8, v), e = smoothstep(0.78, 1, v);
        put(p, l.id, planted(uu)), Object.assign(g, { flat: 1, lay: 0, splay: 12, tip: 80 * (1 - out), toe: 0 });
        trail(p, l.id, out, 0.2, 0.28);
        tucked(p, l.id, fold, 0.2, 0);
        put(p, l.id, planted(uu - 1), e);
        g.flat = Math.max(g.flat, e);
        g.lay = Math.max(g.lay, e);
        g.toe = FOLD.toe * e;
      }
    }
  }
  spread(p, 1 - 0.4 * hold(u, d, d + 0.08, 0.72, 0.86), 'H');
  face(p, 8 * hold(u, 0.5, 0.7, 0.8, 1), 0.85);
  p.blink(0.55 * (1 - smoothstep(0, 0.16, u)) + 0.55 * smoothstep(0.94, 1, u));
}
/** Up off the ground from where it sits and down again on the same place. `at` the moments of `leap`. */
function spring(p: APose, t: number, a: ClipContext, o: { low: number; off: number; air: number; tall?: number; steep?: number; land?: number; rest?: number }): { air: number; on: number } {
  const on = o.off + o.air, q = leap(t, a, { low: o.low, off: o.off, on, sunk: on + 0.11, rest: o.rest ?? on + 0.45, crouch: 0.04, sink: 0.05, tall: o.tall ?? 2.3, land: o.land ?? 0.8 }), up = o.steep ?? 48, v = q.air, L = legOf(p.skel);
  squat(p, a);
  const s = t < o.off ? smoothstep(o.low, o.off, t) : t < on ? 1 : 0, was = Object.fromEntries(p.skel.legs.map((l) => { const g = p.legs[l.id], r = p.skel.at[p.skel.index[l.toe]]; return [l.id, new Vector3(r.x + g.out * l.side * L, r.y, r.z + g.ahead * L)]; }));
  p.y += q.y;
  p.up += keys(t, [[0, 0], [o.low, -5], [o.off, up], [o.off + 0.45 * o.air, 0.25 * up], [on - 0.03, -20 - 0.2 * up], [on + 0.12, -4], [on + 0.42, 0]]);
  p.spine({ arch: 8 * hold(t, 0, o.low, o.low, o.off) + 10 * hold(t, on, on + 0.1, on + 0.12, on + 0.4) });
  lifted(p, a);
  for (const l of p.skel.legs) {
    const g = p.legs[l.id];
    if (l.kind === 'hind') {
      put(p, l.id, was[l.id]);
      Object.assign(g, { lay: Math.max(1 - s, t < on ? heel(p, l.id) : 1), tip: 50 * smoothstep(0.5, 1, s) * (t < on ? 1 : 0), splay: lerp(FOLD.splay, 12, s), toe: FOLD.toe * (1 - s) });
      if (v > 0 && v < 1) { trail(p, l.id, smoothstep(0, 0.12, v), 0.14, 0.28); tucked(p, l.id, smoothstep(0.42, 0.78, v), 0.25, 0); const e = smoothstep(0.8, 1, v); put(p, l.id, was[l.id], e); g.flat = Math.max(g.flat, e); g.lay = Math.max(g.lay, e); g.tip = 0; }
    } else {
      const lift = smoothstep(o.low + 0.35 * (o.off - o.low), o.off, t) * (t < on ? 1 : 0), f = smoothstep(0.45, 0.85, v), e = t < on ? smoothstep(0.86, 1, v) : 1, at = was[l.id];
      arm(p, l.id, { out: 0.12, up: 0.35 * (1 - f), ahead: lerp(-0.5, 0.5, f), curl: 40 * (1 - f), splay: 24 });
      const k = t < o.off ? lift : t < on ? 1 - e : 0, hand = new Vector3(p.skel.at[p.skel.index[l.toe]].x + g.out * l.side * L, p.skel.at[p.skel.index[l.toe]].y + g.up * L, p.skel.at[p.skel.index[l.toe]].z + g.ahead * L);
      put(p, l.id, at.clone().lerp(hand, k));
      g.flat = 1 - k;
      g.curl *= k;
    }
  }
  return { air: v, on };
}
/** A hand laid on its own face: over an eye, or drawn down over it (`down` 0 to 1), `k` of the way. */
function handTo(p: APose, id: 'FL' | 'FR', on: V3, k: number, o: { flat?: number; curl?: number; splay?: number } = {}): void {
  const g = p.legs[id];
  put(p, id, point(p, 'Head', on), k);
  Object.assign(g, { flat: g.flat * (1 - k), curl: (o.curl ?? 0) * k, splay: lerp(g.splay, o.splay ?? 60, k) });
}
const eyeOf = (p: APose): V3 => p.skel.j('LeftEye');
/** On its back with its feet in the air, `k` of the way. */
function upturned(p: APose, k: number): void {
  p.roll += 176 * k;
  p.up += -13 * k;
  p.lie = smoothstep(0.5, 1, k);
  p.sink = 0.01;
  const f = smoothstep(0.15, 0.85, k);
  for (const [id, js] of [['FL', [18, 26, 8, -24]], ['FR', [30, 14, 10, -30]], ['HL', [16, -34, 30, -18]], ['HR', [2, -22, 22, -26]]] as const) p.leg(id, { free: f, joints: [...js], splay: lerp(p.legs[id].splay, id[0] === 'H' ? 34 : 26, f), lay: p.legs[id].lay * (1 - f) });
}
function flatOut(p: APose, a: ClipContext, k: number, low = 1): void {
  // lying as a stone lies: everything drawn in under it, the chin on the ground
  squat(p, a, 1, { up: lerp(13, -9 * low, k), over: 0.02 });
    p.leg('F', { ahead: lerp(-0.16, -0.12, k), out: lerp(0.04, 0.3, k), splay: lerp(24, 56, k), toe: lerp(-10, -70, k), lay: 0.6 * k, up: 0.17 * k });
  face(p, lerp(6, 1, k));
}

const gulp = (t: number, ...at: number[]): number => at.reduce((m, b) => Math.max(m, hold(t, b, b + 0.12, b + 0.2, b + 0.36)), 0);
const OWN: Record<string, AnimalClip> = {
  Idle: clip('Sit about', 'stand', 6, true, (p, t, u, a) => {
    sat(p, a);
    p.breathe(u * 3, 0.6);
    blown(p, 0.16 * wave(u * 3));
    p.head({ left: 7 * hold(t, 2.2, 2.5, 3.8, 4.2) - 5 * hold(t, 4.6, 4.8, 5.4, 5.8), tilt: 3 * hold(t, 2.3, 2.6, 3.7, 4.1), up: 2 * wave(u) });
    // a hand is set down again a little further on
    p.shift('FR', { up: 0.16 * hold(t, 4.5, 4.62, 4.66, 4.8), ahead: 0.1 * hold(t, 4.5, 4.75, 5.6, 5.9) });
    p.blink(blinks(t, 1.2, 1.5, 3.9, 5.3));
  }),
  LookAround: clip('Look about', 'stand', 7, true, (p, t, u, a) => {
    sat(p, a);
    const l = keys(t, [[0, 0], [0.7, 0], [1.1, 26], [2.7, 24], [3.4, -18], [4.9, -27], [5.6, 0], [7, 0]]);
    tilt(p, 4 * hold(t, 0.9, 1.2, 5, 5.7));
    p.spine({ left: l * 0.6 }).neck({ left: l * 0.4 }).head({ left: l * 0.5, up: 5 * hold(t, 4, 4.3, 4.8, 5.3), tilt: l * 0.12 });
    p.look(l * 0.5 * hold(t, 0.55, 0.65, 1.0, 1.3) + 14 * hold(t, 3, 3.1, 3.3, 3.6) * -1);
    p.breathe(u * 3, 0.6);
    p.blink(blinks(t, 1.05, 3.2, 5.4));
  }),
  Alert: clip('Sit up', 'stand', 4, true, (p, t, u, a) => {
    squat(p, a, 1, { up: 25 });
    p.leg('F', { ahead: -0.3, out: -0.06, splay: 12 });
    face(p, 10);
    p.head({ left: 6 * wave(u) + 5 * hold(t, 1.6, 1.68, 2.3, 2.42), tilt: 4 * hold(t, 1.6, 1.7, 2.3, 2.45) });
    p.breathe(u * 4, 0.5);
    p.blink(blinks(t, 2.9));
  }),
  Walk: clip('Crawl', 'move', 'walk', true, (p, _t, u, a) => {
    crawl(p, a);
    stride(p, a.gaits.walk, u);
    heels(p, a, u);
    p.head({ left: -5 * wave(u + 0.25) });
    p.blink(pulse(u, 0.62, 0.11));
  }),
  Run: clip('Leap along', 'move', 'gallop', true, (p, _t, u, a) => hops(p, u, a)),
  WalkBack: clip('Crawl backward', 'move', 'walk', true, (p, _t, u, a) => {
    crawl(p, a, 0.24);
    stride(p, { ...a.gaits.walk, bob: { much: 0.02, times: 2, at: 0 } }, 1 - u, { much: 0.55 });
    p.head({ up: 5, left: 3 * wave(u) });
  }, { speed: -0.55 }),
  TurnLeft: clip('Turn on the spot, left', 'move', 'walk', true, (p, _t, u, a) => round(p, u, a, 1)),
  TurnRight: clip('Turn on the spot, right', 'move', 'walk', true, (p, _t, u, a) => round(p, u, a, -1)),
  Sneak: clip('Creep up', 'move', 'stalk', true, (p, _t, u, a) => {
    crawl(p, a, 0.07);
    tilt(p, -5);
    stride(p, a.gaits.stalk, u);
    heels(p, a, u, a.gaits.stalk);
    face(p, 5);
    p.look(0, -4);
  }),
  Jump: clip('Jump', 'move', 1.3, false, (p, t, _u, a) => {
    const q = spring(p, t, a, { low: 0.24, off: 0.38, air: 0.36 });
    face(p, 6 + 8 * hold(q.air, 0.3, 0.6, 0.8, 1), 0.8);
    spread(p, 1 + 0.25 * hold(t, 0.1, 0.3, 0.3, 0.4) - 0.4 * hold(q.air, 0, 0.15, 0.5, 0.8), 'H');
    p.blink(0.7 * hold(t, q.on - 0.04, q.on + 0.04, q.on + 0.12, q.on + 0.3));
  }, { marks: { leap: 0.38, land: 0.74 } }),
  Swim: clip('Swim', 'water', 1.25, true, (p, _t, u, a) => { swimKick(p, u, a); p.draft = waterline(p.skel, a.L) + 0.55; }, { speed: 7 }),

  SitDown: clip('Hunker down', 'rest', 1, false, (p, t, _u, a) => hunker(p, a, keys(t, [[0, 0], [0.7, 1.05], [1, 1]])), { into: 'Sit' }),
  Sit: clip('Hunker', 'rest', 5, true, (p, t, u, a) => {
    hunker(p, a, 1);
    p.breathe(u * 2, 0.8);
    blown(p, 0.2 * wave(u * 2));
    p.head({ left: 3 * wave(u) });
    p.blink(Math.max(0.28, blinks(t, 0.8, 2.6, 4.1)));
  }),
  StandUp: clip('Up on its hands again', 'rest', 0.8, false, (p, t, _u, a) => hunker(p, a, keys(t, [[0, 1], [0.6, -0.08], [0.8, 0]])), { into: 'Idle' }),
  LieDown: clip('Lie down', 'rest', 1.6, false, (p, t, _u, a) => {
    flatOut(p, a, keys(t, [[0, 0], [1.2, 1.04], [1.6, 1]]));
    p.shift('FL', { up: 0.1 * hold(t, 0.3, 0.45, 0.5, 0.65) }).shift('FR', { up: 0.1 * hold(t, 0.6, 0.75, 0.8, 0.95) });
    p.blink(0.35 * ramp(t, 0.8, 1.5));
  }, { into: 'Lie' }),
  Lie: clip('Lie', 'rest', 6, true, (p, t, u, a) => {
    flatOut(p, a, 1);
    blown(p, 0.3 * wave(u * 2));
    p.head({ left: 5 * wave(u), up: 1.5 * wave(u * 2 - 0.1) });
    p.blink(Math.max(0.35, blinks(t, 0.7, 2.9, 4.8)));
  }),
  FallAsleep: clip('Fall asleep', 'rest', 2.6, false, (p, t, _u, a) => {
    const k = keys(t, [[0, 0], [0.7, 0.35], [1.1, 0.15], [2.2, 1]]);
    flatOut(p, a, 1);
    p.head({ up: -3 * k, tilt: 5 * k });
    p.blink(keys(t, [[0, 0.35], [0.6, 0.8], [1, 0.4], [1.8, 1]]));
  }, { into: 'Sleep' }),
  Sleep: clip('Sleep', 'rest', 5, true, (p, _t, u, a) => {
    flatOut(p, a, 1);
    p.head({ up: -3 + 1.5 * wave(u * 2 - 0.12), tilt: 5 });
    blown(p, 0.5 * wave(u * 2));
    p.blink(1);
  }),
  GetUp: clip('Get up', 'rest', 1.3, false, (p, t, _u, a) => {
    flatOut(p, a, keys(t, [[0, 1], [0.95, -0.08], [1.3, 0]]));
    p.shift('FL', { up: 0.1 * hold(t, 0.2, 0.35, 0.4, 0.55) }).shift('FR', { up: 0.1 * hold(t, 0.4, 0.55, 0.6, 0.75) });
    p.blink(0.35 * (1 - ramp(t, 0, 0.5)));
  }, { into: 'Idle' }),

  EatStart: clip('Down to the food', 'eat', 0.8, false, (p, t, _u, a) => feed(p, a, keys(t, [[0, 0], [0.6, 1.04], [0.8, 1]])), { into: 'Eat' }),
  Eat: clip('Eat off the ground', 'eat', 4, true, (p, t, _u, a) => {
    // snap, up, and down with it: a frog swallows with its eyes, and helps with a hand
    const up = hold(t, 0.45, 0.75, 3.1, 3.6), s = hold(t, 0.2, 0.32, 0.34, 0.44), g = gulp(t, 1.35, 2.05, 2.7);
    feed(p, a, 1 - 0.75 * up + 0.12 * s);
    p.jaw(24 * hold(t, 0.12, 0.28, 0.3, 0.4) + 7 * hold(t, 0.7, 0.85, 1.7, 1.9) * (0.6 + 0.4 * wave(t * 3)));
    p.head({ up: 7 * up - 5 * g, left: 3 * wave(t / 4) });
    for (const [id, b] of [['FL', 0.95], ['FR', 1.65]] as const) { const e = eyeOf(p), s = id === 'FL' ? 1 : -1, k = hold(t, b, b + 0.22, b + 0.4, b + 0.62), hs = e[1]; handTo(p, id, [s * lerp(0.17, 0.075, hold(t, b + 0.12, b + 0.4, b + 0.5, b + 0.7)), hs - 0.1, e[2] + 0.13], k, { curl: 60, splay: 70 }); }
    p.blink(Math.max(g, 0.7 * s));
  }),
  EatEnd: clip('Head up again', 'eat', 0.8, false, (p, t, _u, a) => (feed(p, a, keys(t, [[0, 1], [0.6, -0.05], [0.8, 0]])), p.blink(gulp(t, 0.4))), { into: 'Idle' }),
  Drink: clip('Drink through its belly', 'eat', 3, true, (p, t, u, a) => {
    // no frog drinks with its mouth: it sits down in the wet, and the skin of its seat does it
    squat(p, a, 1, { up: 5, over: 0 });
    p.leg('H', { out: 0.6, splay: -6, ahead: 0.05 });
    p.leg('F', { out: 0.12, ahead: -0.06, splay: 40 });
    p.x += 0.05 * wave(u * 2);
    p.hips(0, 7 * wave(u * 2));
    face(p, 8);
    blown(p, 0.4 * wave(u * 2 - 0.2));
    p.head({ tilt: 3 * wave(u * 2) });
    p.blink(Math.max(0.5 + 0.12 * wave(u), blinks(t, 1.4)));
  }),
  Sniff: clip('Smell it over', 'eat', 3, true, (p, t, u, a) => {
    feed(p, a, 0.74 + 0.05 * wave(t));
    p.spine({ left: 7 * wave(u) }).head({ left: 9 * wave(u + 0.05), up: 5 });
    p.scales.set('Throat', [1, 1.3 + 0.45 * wave(t * 5), 1]);
    p.blink(blinks(t, 1.8));
  }),
  Call: clip('Croak', 'voice', 2.4, false, (p, t, _u, a) => croak(p, t, a, [0.4, 0.95, 1.5], 0.42), { marks: { call: 0.4 } }),
  Yawn: clip('Yawn', 'voice', 2.4, false, (p, t, _u, a) => {
    sat(p, a);
    const k = hold(t, 0.3, 1, 1.5, 2);
    tilt(p, 5 * k);
    p.head({ up: 16 * k, tilt: 5 * k });
    p.jaw(44 * hold(t, 0.4, 1.05, 1.45, 1.8));
    p.turn('Tongue', 26 * k);
    blown(p, 0.8 * k);
    p.blink(hold(t, 0.55, 0.95, 1.5, 2.1));
  }),

  Happy: clip('Hop for joy', 'feel', 1.2, true, (p, _t, u, a) => {
    const v = (u * 2) % 1, on = 0.46, w = clamp((v - on) / (1 - on), 0, 1), T = 0.6 * (1 - on), h = rise(a, T), side = u < 0.5 ? 1 : -1, V = (4 * h) / (1 - on), dip = v < on ? path(v, [[0, 0, -V], [0.13, -0.42, 0], [0.24, -0.42, 0], [on, 0, V]]) : 4 * h * w * (1 - w);
    squat(p, a, 1, { over: 0.46 });
    p.y += dip;
    p.up += 9 * wave(v - 0.3);
    p.leg('H', { lay: 1 - hold(v, 0.3, on, 0.9, 1), up: Math.max(0, dip) * 0.96, tip: 26 * hold(v, 0.32, on, 0.6, 0.9), ahead: -0.05, splay: 8 });
    for (const id of ['HL', 'HR']) if (dip < 0.02) p.legs[id].lay = Math.max(p.legs[id].lay, heel(p, id));
    p.leg('F', { up: Math.max(0, dip) * 0.96, ahead: -0.1 });
    // one hand up at the top, and then the other
    const k = hold(v, 0.34, 0.6, 0.82, 0.99), id = side > 0 ? 'FL' : 'FR', e = eyeOf(p);
    handTo(p, id, [side * 0.3, e[1] + 0.06, e[2] - 0.02], k, { curl: -30, splay: 40 });
    p.roll += -7 * side * k;
    face(p, 10);
    p.head({ tilt: 11 * wave(u - 0.04) });
    p.jaw(9 + 9 * k);
    p.blink(0.35);
  }),
  Scared: clip('Hide its eyes', 'feel', 2.4, true, (p, t, u, a) => {
    flatOut(p, a, 0.55, 0.5);
    p.x += 0.012 * wave(t * 12.5);
    const peep = hold(t, 1.2, 1.35, 1.8, 1.95), e = eyeOf(p);
    p.head({ up: -5 + 3 * peep, left: 6 * peep });
    for (const s of [1, -1]) handTo(p, s > 0 ? 'FL' : 'FR', [s * (e[0] + 0.045), e[1] - (s > 0 ? 0.075 * peep : 0) - 0.012, e[2] + 0.04], 1, { curl: 62, splay: 92 });
    spread(p, 0.8, 'F');
    p.breathe(u * 4, 0.8);
    p.blink(1 - 0.85 * peep);
  }),
  ShakeOff: clip('Shake itself', 'feel', 1.5, false, (p, t, _u, a) => {
    sat(p, a);
    const h = hold(t, 0, 0.2, 1.1, 1.4), f = (d: number) => hold(t, 0.12 + d, 0.28 + d, 0.75 + d, 1 + d) * wave(t * 6 - d * 2.2);
    p.y += 0.1 * h;
    p.leg('*', { up: 0 });
    p.head({ tilt: 15 * f(0) }).neck({ tilt: 10 * f(0.04) });
    p.turn('Chest', 0, 0, 7 * f(0.1)).turn('Loin', 0, 0, 7 * f(0.18)).hips(0, 5 * f(0.24), 8 * f(0.24));
    p.blink(hold(t, 0.1, 0.2, 0.9, 1.05));
    p.tail({ wave: 18 * h, at: t * 5 });
  }),
  Stretch: clip('Stretch its legs', 'feel', 3, false, (p, t, _u, a) => {
    sat(p, a);
    const l = hold(t, 0.15, 0.8, 1.05, 1.45), r = hold(t, 1.45, 2.1, 2.35, 2.8);
    p.z += 0.16 * Math.max(l, r);
    tilt(p, -5 * Math.max(l, r));
    p.spine({ left: 9 * (r - l), arch: -7 * Math.max(l, r) });
    for (const [id, k] of [['HL', l], ['HR', r]] as const) { const g = p.legs[id], s = p.skel, o = p.skel.at[s.index[id === 'HL' ? 'LeftToe' : 'RightToe']], hip = bone(p, id === 'HL' ? 'LeftThigh' : 'RightThigh').p, n = span(s, id) * 0.93; put(p, id, new Vector3(hip.x * 1.7, o.y + 0.03, hip.z - n), k); g.up += 0.5 * Math.sin(Math.PI * k) * 0.3; Object.assign(g, { lay: 1 - k, tip: 40 * hold(k, 0, 0.3, 0.5, 0.9), splay: lerp(FOLD.splay, 0, k), toe: FOLD.toe * (1 - k), flat: 1 - k, curl: 14 * k }); }
    spread(p, 1 + 0.25 * Math.max(l, r), 'H');
    p.head({ up: 7 * Math.max(l, r) });
    p.jaw(6 * hold(t, 0.6, 0.8, 1, 1.3));
    p.blink(Math.max(0.8 * hold(t, 0.5, 0.8, 1, 1.3), 0.8 * hold(t, 1.8, 2.1, 2.3, 2.6)));
  }),

  Threaten: clip('Stand tall and full of air', 'fight', 2.4, true, (p, t, u, a) => {
    huge(p, a, 1);
    p.x += 0.1 * wave(u);
    p.roll += -4 * wave(u);
    p.head({ left: 5 * wave(u + 0.1), up: 1.2 * wave(t * 10) });
    blown(p, 1.25 + 0.1 * wave(u * 2));
    p.scales.set('Throat', [1.1, 1.8 + 0.12 * wave(t * 10), 1.1]);
  }),
  PuffUp: clip('Blow itself up', 'fight', 2, false, (p, t, _u, a) => {
    // gulp by gulp, and higher on its legs with every one
    const k = keys(t, [[0, 0], [0.3, 0.05], [0.55, 0.36], [0.8, 0.34], [1.05, 0.7], [1.3, 0.68], [1.6, 1.06], [2, 1]]), g = Math.max(hold(t, 0.1, 0.3, 0.32, 0.5), hold(t, 0.62, 0.8, 0.82, 1), hold(t, 1.12, 1.3, 1.32, 1.5));
    huge(p, a, k);
    blown(p, 1.25 * k);
    p.scales.set('Throat', [1 + 0.1 * k + 0.35 * g, 1 + 0.8 * k + 1.5 * g, 1 + 0.1 * k + 0.2 * g]);
    p.jaw(8 * g);
    p.blink(0.6 * g);
  }, { into: 'Threaten' }),
  Attack: clip('Lunge and snap', 'fight', 1.1, false, (p, t, _u, a) => {
    const w = hold(t, 0, 0.26, 0.29, 0.4), s = hold(t, 0.3, 0.42, 0.5, 0.95);
    sat(p, a);
    tilt(p, -5 * w - 9 * s);
    p.z += -0.16 * w + 1.15 * s;
    p.y += -0.03 * w + 0.45 * s;
    p.leg('H', { lay: 1 - s, tip: 30 * s, splay: lerp(FOLD.splay, 10, s) });
    p.shift('F', { ahead: 1.05 * s, up: 0.3 * hold(t, 0.28, 0.35, 0.36, 0.44) });
    p.head({ up: 9 * w + 15 * s });
    p.jaw(48 * hold(t, 0.22, 0.38, 0.43, 0.48) + 5 * hold(t, 0.5, 0.56, 0.66, 0.8));
    p.blink(Math.max(0.9 * hold(t, 0.4, 0.46, 0.5, 0.6), gulp(t, 0.72)));
  }, { marks: { bite: 0.45 } }),
  Hurt: clip('Hit', 'fight', 0.75, false, (p, t, _u, a) => {
    const k = keys(t, [[0, 0], [0.09, 1], [0.24, 0.7], [0.6, -0.06], [0.75, 0]]);
    sat(p, a);
    p.x -= 0.24 * k;
    p.z -= 0.16 * k;
    p.roll += 8 * k;
    p.y += 0.05 * Math.max(0, k);
    p.spine({ left: 13 * k, arch: 9 * k });
    p.head({ tilt: 11 * k, up: 6 * k, left: 6 * k });
    p.jaw(20 * hold(t, 0, 0.08, 0.2, 0.4));
    p.shift('FL', { up: 0.3 * Math.max(0, k), out: 0.2 * k });
    blown(p, -0.7 * k);
    p.blink(hold(t, 0, 0.06, 0.25, 0.4));
  }),
  Die: clip('Keel over', 'fight', 1.9, false, (p, t, _u, a) => {
    const b = hold(t, 0, 0.3, 0.45, 0.8), k = keys(t, [[0.4, 0], [1.05, 1.03], [1.25, 0.985], [1.4, 1]]);
    sat(p, a);
    tilt(p, 8 * b);
    p.y += 0.7 * hold(t, 0.35, 0.65, 0.7, 1);
    upturned(p, Math.max(0, k));
    p.head({ up: 12 * b + 4 * ring(t - 1.05, 2, 0.5) * (t > 1.05 ? 1 : 0), tilt: 8 * ramp(t, 0.9, 1.4) });
    p.jaw(13 * ramp(t, 0.2, 0.5));
    p.turn('Tongue', 40 * ramp(t, 1, 1.5));
    blown(p, -0.5 * ramp(t, 0.9, 1.5));
    p.blink(ramp(t, 1.1, 1.5));
  }, { into: 'Dead', marks: { fall: 1.05 } }),
  Dead: clip('Lie dead', 'fight', 1, true, (p, _t, _u, a) => {
    sat(p, a);
    upturned(p, 1);
    p.head({ tilt: 8 });
    p.jaw(13);
    p.turn('Tongue', 40);
    blown(p, -0.5);
    p.blink(1);
  }),

  TongueShot: clip('Shoot its tongue', 'tricks', 1.7, false, (p, t, _u, a) => {
    sat(p, a);
    const aimed = hold(t, 0.15, 0.4, 1.0, 1.4), at = v3(eyeOf(p)).setX(0).add(new Vector3(0.05, 0.12, 0.78)), k = keys(t, [[0.62, 0], [0.74, 1], [0.78, 1], [0.98, 0]]);
    tilt(p, 3 * aimed);
    p.z += -0.1 * hold(t, 0.4, 0.56, 0.58, 0.66) + 0.14 * hold(t, 0.62, 0.7, 0.8, 1.1);
    p.head({ up: 6 * aimed + 5 * hold(t, 0.6, 0.68, 0.85, 1), left: 3 * aimed });
    p.jaw(36 * hold(t, 0.52, 0.64, 0.86, 1.02));
    const end = lick(p, a, at, Math.max(0, k));
    prop(p, 'Fly', t < 0.75 ? buzz(t, at, 0.08 * (1 - smoothstep(0.55, 0.72, t))) : end, 1.4 * (t < 0.94 ? smoothstep(0, 0.12, t) : 1 - smoothstep(0.94, 1.0, t)));
    p.blink(Math.max(0.5 * hold(t, 0.66, 0.72, 0.8, 0.95), gulp(t, 1.12)));
  }, { marks: { shoot: 0.62, hit: 0.74 } }),
  CatchFly: clip('Leap for a fly', 'tricks', 2.2, false, (p, t, _u, a) => {
    const off = 0.72, long = 0.4, q = spring(p, t, a, { low: 0.5, off, air: long, tall: 2.5, steep: 54, land: 0.9, rest: 1.7 }), high = rise(a, long) * legOf(p.skel), at = v3(eyeOf(p)).setX(0).add(new Vector3(0.03, high + 0.52, 0.34)), k = keys(t, [[off + 0.06, 0], [off + 0.15, 1], [off + 0.18, 1], [off + 0.3, 0]]);
    // (it has been watching the thing for a while)
    p.head({ up: 14 * hold(t, 0.1, 0.4, off + 0.18, off + 0.32) + 5 * hold(q.air, 0.4, 0.7, 0.9, 1) });
    p.jaw(38 * hold(t, off, off + 0.09, off + 0.22, off + 0.34));
    const end = lick(p, a, at, Math.max(0, k));
    prop(p, 'Fly', t < off + 0.16 ? buzz(t, at, 0.12 * (1 - smoothstep(off, off + 0.12, t))) : end, 1.4 * (t < off + 0.27 ? smoothstep(0, 0.12, t) : 1 - smoothstep(off + 0.27, off + 0.32, t)));
    p.blink(Math.max(gulp(t, 1.45, 1.8), 0.8 * hold(t, q.on - 0.03, q.on + 0.03, q.on + 0.08, q.on + 0.2)));
  }, { marks: { leap: 0.72, hit: 0.87, land: 1.12 } }),
  Float: clip('Float, only its eyes out', 'water', 6, true, (p, t, u, a) => {
    // the water is at y = 0
    p.through = true;
    p.up += 16;
    face(p, 2, 1.25);
    const e = point(p, 'Head', eyeOf(p));
    p.y += (0.012 * wave(u * 2) - (e.y - 0.028)) / legOf(p.skel);
    for (const id of ['HL', 'HR']) { const s = id === 'HL' ? 0 : 0.5; tucked(p, id, 1, -0.5, -0.7); trail(p, id, 0.5 + 0.12 * wave(u + s), 0.75, 0.62); }
    for (const id of ['FL', 'FR']) arm(p, id, { out: 0.62 + 0.06 * wave(u * 2), up: 0.1 + 0.05 * wave(u * 2 + 0.2), ahead: -0.4, curl: 20, splay: 50 });
    p.z += 0.03 * wave(u);
    p.head({ left: 6 * wave(u), tilt: 1.5 * wave(u * 2) });
    p.look(16 * hold(t, 1, 1.1, 2.2, 2.3) - 14 * hold(t, 3.4, 3.5, 4.4, 4.5));
    blown(p, 0.5 + 0.2 * wave(u * 2));
    p.blink(blinks(t, 0.8, 3.3, 5));
  }),
  Dive: clip('Dive', 'water', 1.5, false, (p, t, _u, a) => {
    p.through = true;
    const off = 0.34, q = leap(t, a, { low: 0.2, off, on: off + 0.3, sunk: 9, rest: 10, crouch: 0.03, sink: 0, tall: 2, land: 0 }), v = clamp((t - off) / 0.3, 0, 1), wet = Math.max(0, t - off - 0.3), h = rise(a, 0.3);
    squat(p, a);
    // up, over, and in after its hands: the water takes its speed
    p.y += wet > 0 ? -((4 * h + 2) / 0.3) * 0.2 * (1 - Math.exp(-wet / 0.2)) : q.y;
    p.z += 1.2 * smoothstep(0.2, off, t) + 4.4 * clamp((t - off) / 0.3, 0, 1) + (4.4 / 0.3) * 0.2 * (1 - Math.exp(-wet / 0.2));
    p.up += keys(t, [[0, 0], [0.2, -5], [off, 44], [off + 0.14, 4], [off + 0.3, -46], [off + 0.6, -36], [1.5, -14]]);
    const s = smoothstep(0.2, off, t), L = legOf(p.skel);
    for (const id of ['HL', 'HR']) { const l = p.skel.legs.find((x) => x.id === id)!, r = p.skel.at[p.skel.index[l.toe]]; put(p, id, new Vector3(r.x + FOLD.out * L * l.side, r.y, r.z + FOLD.ahead * L)); Object.assign(p.legs[id], { lay: 1 - s, splay: lerp(FOLD.splay, 12, s), tip: 40 * s }); trail(p, id, smoothstep(off - 0.01, off + 0.06, t), 0.08, 0.22); }
    for (const id of ['FL', 'FR']) { const g = p.legs[id], was = { ...g }, k = smoothstep(0.24, off + 0.06, t); arm(p, id, { out: -0.32, up: lerp(0.2, 0.62, v), ahead: lerp(-0.2, 1.15, smoothstep(0.1, 0.6, v)), curl: 10, splay: 10 }); for (const c of ['ahead', 'up', 'out', 'flat', 'splay', 'toe'] as const) g[c] = lerp(was[c], g[c], k); }
    spread(p, 1 - 0.45 * smoothstep(off, off + 0.1, t), 'H');
    face(p, 4, 0.6 * (1 - v));
    p.blink(hold(t, off + 0.24, off + 0.3, off + 0.45, off + 0.7));
  }, { marks: { leap: 0.34, splash: 0.64 } }),
  Climb: clip('Climb up a stem', 'tricks', 1.7, true, (p, _t, u, a) => climbing(p, u, a)),
  WaveFoot: clip('Wave a foot', 'tricks', 3, false, (p, t, _u, a) => {
    // some that live by loud water cannot make themselves heard, and wave
    sat(p, a);
    const k = hold(t, 0.2, 0.75, 2.1, 2.7), id = 'HL', g = p.legs[id], s = p.skel, hip = () => bone(p, 'LeftThigh').p, n = span(s, id);
    p.roll += -9 * k;
    p.x -= 0.22 * k;
    tilt(p, 6 * k);
    const w = Math.sin((t - 0.75) * 7.5) * hold(t, 0.6, 0.85, 2, 2.2), at = hip().add(new Vector3(0.62 * n, 0.52 * n + 0.05 * w, 0.18 * n + 0.2 * w * n));
    put(p, id, at, k);
    Object.assign(g, { lay: 1 - k, flat: 1 - k, splay: lerp(FOLD.splay, 0, k), curl: k * (-34 + 26 * w), toe: FOLD.toe * (1 - k) });
    p.scales.set('LeftToe', [1 + 0.4 * k, 1, 1]);
    p.head({ left: 13 * k, tilt: -5 * k, up: 4 * k });
    p.jaw(8 * k);
    p.blink(blinks(t, 0.5, 2.4));
  }, { marks: { wave: 0.8 } }),
  HideUnderLeaf: clip('Sit out the rain under a leaf', 'tricks', 6, true, (p, t, u, a) => {
    squat(p, a, 1, { up: 27 });
    face(p, 5);
    p.breathe(u * 3, 0.5);
    p.head({ up: 5 * hold(t, 2.4, 2.7, 3.6, 4), left: 9 * hold(t, 2.4, 2.8, 3.5, 4) - 7 * hold(t, 4.4, 4.7, 5.2, 5.6), tilt: 5 * hold(t, 2.5, 2.9, 3.5, 4) });
    // both hands on the stalk before its breast; drops make the leaf nod
    const c = point(p, 'Chest', [0, p.skel.j('Chest')[1] + 0.02, p.skel.j('Head')[2] + 0.17]), nod = [0.7, 1.9, 3.1, 3.5, 4.9].reduce((m, b) => m + (t > b ? Math.exp(-(t - b) * 5) * Math.sin((t - b) * 16) : 0), 0);
    put(p, 'FL', new Vector3(0.034, c.y - 0.045, c.z - 0.02));
    put(p, 'FR', new Vector3(-0.034, c.y + 0.03, c.z - 0.02));
    for (const id of ['FL', 'FR']) Object.assign(p.legs[id], { flat: 0, curl: -30, splay: 44, toe: 0 });
    prop(p, 'Leaf', new Vector3(0.0, c.y + 0.44, c.z - 0.02), 1, new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), (-9 + 3 * nod) * D).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), (3 * wave(u) + 2 * nod) * D)));
    p.blink(blinks(t, 0.75, 1.95, 3.15, 4.95));
  }),
  Wipe: clip('Wipe its eyes', 'tricks', 2.6, false, (p, t, _u, a) => {
    sat(p, a);
    const e = eyeOf(p);
    let shut = 0;
    for (const [s, b] of [[1, 0.2], [-1, 0.9], [1, 1.55]] as const) {
      const k = hold(t, b, b + 0.24, b + 0.5, b + 0.8), d = smoothstep(b + 0.18, b + 0.55, t);
      handTo(p, s > 0 ? 'FL' : 'FR', [s * (e[0] + lerp(0.055, 0.03, d)), lerp(e[1] + 0.02, e[1] - 0.13, d), lerp(e[2] - 0.03, e[2] + 0.12, d)], k, { curl: 74, splay: 86 });
      p.head({ tilt: -9 * s * k, up: -8 * k, left: -5 * s * k });
      shut = Math.max(shut, hold(t, b + 0.12, b + 0.24, b + 0.5, b + 0.7));
    }
    p.blink(shut);
  }),
};
function round(p: APose, u: number, a: ClipContext, way: 1 | -1): void {
  crawl(p, a, 0.2);
  stride(p, a.gaits.walk, u, { much: 0.5, turn: way });
  heels(p, a, u);
  p.spine({ left: 12 * way });
  p.neck({ left: 5 * way }).head({ left: 9 * way });
}
/** Lower than it sits, with its hands under its breast: it means to stay. */
function hunker(p: APose, a: ClipContext, k: number): void {
  squat(p, a, 1, { up: lerp(13, 1, k), over: lerp(0.03, 0.02, k) });
  p.leg('F', { ahead: lerp(-0.16, -0.3, k), out: lerp(0.04, 0.14, k), splay: lerp(24, 60, k), toe: lerp(-10, -48, k) });
  face(p, lerp(6, 3, k));
}
/** Leaning down over its hands with its mouth at the ground, `k` of the way. */
function feed(p: APose, a: ClipContext, k: number): void {
  squat(p, a, 1, { up: 13 - 6 * k, over: 0.03 + 0.55 * k });
  tilt(p, -24 * k);
  p.leg('H', { lay: 1 - 0.3 * k });
  p.leg('F', { ahead: lerp(-0.16, 0.12, k), out: lerp(0.04, 0.26, k), splay: lerp(24, 52, k) });
  p.head({ up: lerp(6, -2, k) - lerp(10, 0, k) });
}
/** As big as it can make itself: all four legs straight, the back up, the head down. */
function huge(p: APose, a: ClipContext, k: number): void {
  squat(p, a, 1, { up: lerp(13, -3, k), over: lerp(0.03, 0.95, k) });
  p.leg('H', { lay: 1 - 0.8 * k, ahead: lerp(FOLD.ahead, 0.05, k), out: lerp(FOLD.out, 0.4, k), splay: lerp(FOLD.splay, 12, k) });
  p.leg('F', { ahead: -0.12, out: lerp(0.04, 0.2, k), splay: 20 });
  p.spine({ arch: 12 * k });
  face(p, lerp(6, -6, k));
}
/** Up something round and steep before its belly, a hand and a foot at a time. */
function climbing(p: APose, u: number, a: ClipContext): void {
  const s = p.skel, L = legOf(s), up = 74, z = 0.2;
  p.up += up;
  p.y += 1.9 + 0.12 * wave(u * 2 + 0.1);
  p.x += 0.12 * wave(u + 0.1);
  p.spine({ left: 9 * wave(u) });
  p.neck({ up: -4 }).head({ up: -22, left: 6 * wave(u + 0.1) });
  for (const l of s.legs) {
    const fore = l.kind === 'fore', q = step(u, { FL: 0, HR: 0.1, FR: 0.5, HL: 0.6 }[l.id]!, 0.66), v = Math.max(0, q.air), n = span(s, l.id);
    // (the stem stands before it, a hand's breadth thick)
    put(p, l.id, new Vector3(l.side * (fore ? 0.06 : 0.1), 0.305 + 1.9 * L + (fore ? 0.21 + 0.42 * n : -0.3 + 0.0 * n) + q.way * 0.1, z + (fore ? 0.02 : 0.0) - 0.09 * Math.sin(Math.PI * v)));
    Object.assign(p.legs[l.id], { flat: 0, lay: 0, curl: fore ? -40 : -30, splay: fore ? 50 : 10, toe: 0 });
  }
  prop(p, 'Stem', new Vector3(0, 0.72, z), 1, new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2));
  p.blink(pulse(u, 0.3, 0.08));
}
const voice = (label: string, length: number, call: number, fn: (p: APose, t: number, a: ClipContext) => void): AnimalClip => alive(clip(label, 'voice', length, false, (p, t, _u, a) => fn(p, t, a), { marks: { call } }));
const KISS = alive(clip('Wait for a kiss', 'tricks', 4, true, (p, t, u, a) => {
  squat(p, a, 1, { up: 22 });
  face(p, 13);
  const k = hold(t, 0.4, 0.9, 2.6, 3), peep = hold(t, 2.9, 3.05, 3.5, 3.7);
  p.z += 0.16 * k;
  p.head({ up: 5 * k, tilt: 9 * k - 4 * peep, left: 8 * peep });
  // lips pushed out, as far as a frog has any
  p.scales.set('Throat', [1, 1 + 0.5 * k, 1]);
  p.breathe(u * 2, 0.7);
  const c = point(p, 'Chest', [0, p.skel.j('Chest')[1] - 0.05, p.skel.j('Head')[2] + 0.09]);
  for (const [id, s] of [['FL', 1], ['FR', -1]] as const) { put(p, id, new Vector3(0.05 * s, c.y, c.z + 0.02), k); Object.assign(p.legs[id], { flat: 1 - k, curl: -40 * k, splay: lerp(24, 60, k) }); }
  p.blink(Math.max(k * (1 - peep), blinks(t, 0.2)));
}));

/** Under every clip: the floor of the mouth goes up and down (that is how it breathes), and a shut eye sinks into the head. */
function alive(c: AnimalClip): AnimalClip {
  const long = typeof c.length === 'number' ? c.length : 1, n = Math.max(1, Math.round(long * 2.6));
  return { ...c, fn: (p, t, u, a) => {
    c.fn(p, t, u, a);
    able(p, a);
    if (!p.scales.has('Throat')) { const w = c.loop ? wave(u * n) : wave(t * 2.6); p.scales.set('Throat', [1, 1.14 + 0.2 * w, 1]); }
    if (p.shut > 0) for (const s of ['Left', 'Right']) p.scales.set(s + 'Dome', [1, 1 - 0.34 * p.shut, 1]);
  } };
}
const FROG: Record<string, AnimalClip | null> = { ...Object.fromEntries(Object.entries(OWN).map(([n, c]) => [n, alive(c)])), Trot: null, Canter: null, KnockedDown: null, DieRunning: null, RunBadly: null };

// ---- what it wears ------------------------------------------------------------------------------------------------------------------------------
/** Where the clothes have their edges: how far a place is from the shoulder, from the hip, and behind the neck (over 0: cloth may be there). */
function cut(k: Kit): { arm: (p: Vector3) => number; hip: (p: Vector3) => number; neck: (p: Vector3) => number; line: (z0: number, z1: number, off: number, n?: number) => Edge[] } {
  const a = k.need('neck'), sh = v3(k.j('LeftUpperArm')), hp = v3(k.j('LeftThigh')), to = (p: Vector3, q: Vector3) => Math.hypot(Math.abs(p.x) - q.x, p.y - q.y, p.z - q.z);
  return {
    arm: (p) => to(p, sh), hip: (p) => to(p, hp), neck: (p) => -p.clone().sub(a.at).dot(a.ahead),
    // along the middle of the belly, from the hips to the throat
    line: (z0, z1, off, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const z = lerp(z0, z1, i / n), p = k.flesh.hit([0, lerp(k.j('Loin')[1], k.j('Chest')[1], i / n) - 0.03, z], [0, -1, 0], 1, true)!, m = k.flesh.normal(p.x, p.y, p.z, new Vector3()).setX(0).normalize(); return { p: p.addScaledVector(m, off), n: m, skin: k.trunkAt(p) }; }),
  };
}
/** A water lily: rows of petals round a yellow heart, `size` across, standing along `up`. */
function lily(k: Kit, at: Vector3, up: Vector3, size: number, skin: Skin): void {
  const x = new Vector3(1, 0, 0).addScaledVector(up, -up.x).normalize(), z = new Vector3().crossVectors(x, up);
  for (const [n, rise, len, off] of [[9, 0.32, 1, 0], [8, 0.8, 0.86, 0.35], [6, 1.7, 0.66, 0.1]] as const) for (let i = 0; i < n; i++) {
    const q = ((i + off) / n) * TAU, d = x.clone().multiplyScalar(Math.cos(q)).addScaledVector(z, Math.sin(q));
    k.lock(at.clone().addScaledVector(d, size * 0.08), d.clone().addScaledVector(up, rise).normalize(), { len: size * 0.52 * len, wide: size * 0.115, thick: 0.3, belly: 0.5, droop: -0.12, flat: new Vector3().crossVectors(up, d), skin, sink: n === 9 ? 'petalOut' : 'petal' });
  }
  k.bead('heart', at.clone().addScaledVector(up, size * 0.13), [size * 0.11, size * 0.1, size * 0.11], skin, { rows: 7, cols: 10 });
  for (let i = 0; i < 9; i++) { const q = (i / 9) * TAU, d = x.clone().multiplyScalar(Math.cos(q)).addScaledVector(z, Math.sin(q)); k.cord('heart', [at.clone().addScaledVector(up, size * 0.12), at.clone().addScaledVector(up, size * 0.24).addScaledVector(d, size * 0.07), at.clone().addScaledVector(up, size * 0.29).addScaledVector(d, size * 0.13)], size * 0.016, skin, { cols: 4 }); }
}
/** A lily's leaf: a disc with a notch, `R` wide, its rim `rim` up (or down), veins on it. `at` gives a place of it by the angle and how far out. */
function pad(k: Kit, m: Matrix4, R: number, rim: (a: number, v: number) => number, skin: Skin | ((p: Vector3) => Skin), thick: number, turnIt = 0): (a: number, v: number, l?: number) => Vector3 {
  const at = (a: number, v: number, l = 0) => new Vector3(Math.sin(a + turnIt) * R * v * (1 + 0.025 * Math.sin(a * 7)), rim(a, v) + l, Math.cos(a + turnIt) * R * v * (1 + 0.025 * Math.sin(a * 7))).applyMatrix4(m), up = new Vector3(0, 1, 0).transformDirection(m), of = typeof skin === 'function' ? skin : () => skin, gap = (v: number) => 0.1 + 0.05 * (1 - v);
  for (const g of [1, -1]) sheet(k.sink(g > 0 ? 'leaf' : 'under'), 9, k.n(44), (u, v, out) => { const w = Math.max(0.015, v); out.copy(at(lerp(gap(w), TAU - gap(w), u), w, g > 0 ? thick : 0)); }, (p) => of(p), up.clone().multiplyScalar(g));
  const edge = [...Array.from({ length: 8 }, (_, i) => [gap(i / 7), Math.max(0.02, i / 7)] as const), ...Array.from({ length: 47 }, (_, i) => [lerp(gap(1), TAU - gap(1), (i + 1) / 48), 1] as const), ...Array.from({ length: 8 }, (_, i) => [TAU - gap(1 - i / 7), Math.max(0.02, 1 - i / 7)] as const)];
  sweep(k.sink('under'), edge.map(([a, v]) => at(a, v, thick / 2)), thick * 0.75, (p) => of(p), { cols: 6, closed: true });
  for (let i = 0; i < 9; i++) { const a = lerp(0.35, TAU - 0.35, i / 8); k.cord('vein', [0.05, 0.3, 0.6, 0.94].map((v) => at(a, v, thick)), [thick * 0.42, R * 0.012], of(at(a, 0.5)), { cols: 5 }); }
  return at;
}
const LILY: Record<string, ChannelLook> = { leaf: { kind: 'leather', color: '#5f9a3a' }, under: { kind: 'leather', color: '#a08a4e' }, vein: { kind: 'leather', color: '#93bf5c', ink: false }, petal: { kind: 'cloth', color: '#fbe3ea' }, petalOut: { kind: 'cloth', color: '#f0a6bd' }, heart: { kind: 'cloth', color: '#f2bd32' } };
/** Before each eye a ring of wire or rubber: its middle, the way it looks, and a place on it by the angle. */
function rounds(k: Kit): { r: number; at: (s: 1 | -1, a: number, R?: number, l?: number) => Vector3; way: (s: 1 | -1) => Vector3 } {
  const { eye, hs } = noted<Notes>(k.traits), r = 0.05 * hs * k.b('eyes') * (1 + 0.12 * k.traits.toon), way = (s: 1 | -1) => new Vector3(0.82 * s, 0.1, 0.72).normalize();
  return { r, way, at: (s, a, R = 1, l = 0) => { const z = way(s), x = new Vector3(0, 1, 0).cross(z).normalize().multiplyScalar(s), y = new Vector3(0, 1, 0).addScaledVector(z, -z.y).normalize(); return new Vector3(eye[0] * s, eye[1], eye[2]).addScaledVector(z, r * 1.16 + l).addScaledVector(x, Math.cos(a) * r * R).addScaledVector(y, Math.sin(a) * r * R); } };
}
const WEAR: WearDef[] = [
  {
    id: 'frog-crown', label: 'Small crown', about: 'It says it is a prince. It has said so to everybody at the well.', slot: 'head',
    channels: { gold: { kind: 'metal', color: '#f0bf3a' }, velvet: { kind: 'cloth', color: '#a32a44' }, gem: { kind: 'plastic', color: '#3fa6c9' }, pearl: { kind: 'plastic', color: '#f7f0e0' } },
    build(k) {
      const a = k.need('hat'), m = k.stand('hat', { up: -0.002, tilt: -7 }), s = k.on(a.bone), r = a.r, n = 5, tall = (q: number) => r * (0.62 + 0.72 * Math.pow(0.5 + 0.5 * Math.cos(q * n), 1.7)), at = (q: number, f: number, R: number) => new Vector3(Math.sin(q) * R * (1 + 0.16 * f), tall(q) * f, Math.cos(q) * R * (1 + 0.16 * f)).applyMatrix4(m), c = new Vector3().applyMatrix4(m);
      for (const g of [1, -1]) sheet(k.sink('gold'), 7, k.n(50), (u, v, out) => { out.copy(at(u * TAU, v, r * (g > 0 ? 1 : 0.93))); }, () => s, (p) => p.clone().sub(c).setY(0).multiplyScalar(g), true);
      const line = Array.from({ length: 60 }, (_, i) => (i / 60) * TAU);
      sweep(k.sink('gold'), line.map((q) => at(q, 1, r * 0.965)), r * 0.045, s, { closed: true, cols: 6 });
      sweep(k.sink('gold'), line.map((q) => new Vector3(Math.sin(q) * r * 1.02, r * 0.05, Math.cos(q) * r * 1.02).applyMatrix4(m)), r * 0.085, s, { closed: true, cols: 7 });
      sweep(k.sink('gold'), line.map((q) => new Vector3(Math.sin(q) * r * 1.05, r * 0.36, Math.cos(q) * r * 1.05).applyMatrix4(m)), r * 0.05, s, { closed: true, cols: 6 });
      k.bead('velvet', new Vector3(0, r * 0.34, 0).applyMatrix4(m), [r * 0.9, r * 0.5, r * 0.9], s, { rows: 8, cols: 18 });
      for (let i = 0; i < n; i++) { const q = (i / n) * TAU; k.bead('pearl', at(q, 1.06, r * 0.98), r * 0.125, s, { rows: 6, cols: 10 }); k.bead('gem', new Vector3(Math.sin(q) * r * 1.05, r * 0.2, Math.cos(q) * r * 1.05).applyMatrix4(m), r * 0.12, s, { rows: 6, cols: 8 }); }
    },
  },
  {
    id: 'frog-lilyhat', label: 'Lily pad hat', about: 'A sun hat, a parasol, a roof and, on a bad day, lunch for somebody else.', slot: 'head', channels: LILY,
    build(k) {
      const { eye, hs } = noted<Notes>(k.traits), s = k.on('Head'), top = eye[1] + (0.062 + 0.05 * k.b('horns')) * hs * Math.max(1, 0.5 + 0.5 * k.b('eyes')), R = 0.235 * hs, m = new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -9 * D).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 5 * D))).setPosition(0.004, top, eye[2] - 0.02 * hs);
      const at = pad(k, m, R, (a, v) => (-0.11 * v * v + 0.018 * Math.sin(a * 5) * v * v + 0.014) * hs, s, 0.007, 2.5), up = new Vector3(0, 1, 0).transformDirection(m), q = at(4.7, 0.5, 0.022);
      lily(k, q, up.clone().add(new Vector3(0.25, 0, 0.15)).normalize(), 0.19 * hs, s);
      // what it was picked by
      k.cord('vein', [at(3.4, 0.05, 0.004), at(3.4, 0.05).addScaledVector(up, 0.03 * hs), at(3.3, 0.16).addScaledVector(up, 0.066 * hs), at(3.2, 0.34).addScaledVector(up, 0.07 * hs)], 0.0075 * hs, s, { cols: 7 });
    },
  },
  {
    id: 'frog-flower', label: 'Water lily', about: 'Behind the ear, or where one would be.', slot: 'head', channels: LILY,
    build(k) {
      const { h, hs, mw } = noted<Notes>(k.traits), q = k.flesh.onto(h(0.118 * mw, 0.075, -0.035)), up = q.n.clone().add(new Vector3(0.5, 0.35, 0)).normalize(), s = k.on('Head');
      lily(k, q.p.clone().addScaledVector(up, 0.006), up, 0.2 * hs, s);
      for (const g of [1, -1]) k.lock(q.p, up.clone().multiplyScalar(0.25).add(new Vector3(0.2, g > 0 ? 0.35 : -0.5, -0.7)), { len: 0.12 * hs, wide: 0.032 * hs, thick: 0.18, belly: 0.55, skin: s, sink: 'leaf' });
    },
  },
  {
    id: 'frog-spectacles', label: 'Round spectacles', about: 'For the small print on dragonflies.', slot: 'face',
    channels: { wire: { kind: 'metal', color: '#c79a3e' }, lens: { kind: 'glass', color: '#5a7f86', opacity: 0.1, ink: false } },
    build(k) {
      const e = rounds(k), { h, hs } = noted<Notes>(k.traits), s = k.on('Head'), w = 0.0062 * hs;
      k.sides((g) => {
        const line = Array.from({ length: 30 }, (_, i) => e.at(g, (i / 30) * TAU, 1.2)), z = e.way(g);
        sweep(k.sink('wire'), line, w, s, { closed: true, cols: 7 });
        sheet(k.sink('lens'), 3, 24, (u, v, out) => { out.copy(e.at(g, u * TAU, 1.18 * Math.max(0.01, v), 0.006 * (1 - v * v))); }, () => s, z, true);
        // the arm goes back over the drum of the ear and round behind it
        const a = e.at(g, 0.15, 1.2), side = (x: number, y: number, zz: number, off: number) => { const q = k.flesh.onto(h(x * g, y, zz)); return q.p.addScaledVector(q.n, off); };
        k.cord('wire', [a, side(0.165 * k.b('mouth'), 0.06, 0.02, 0.008), side(0.16 * k.b('mouth'), 0.05, -0.05, 0.005), side(0.155 * k.b('mouth'), 0.015, -0.085, 0.004)], w * 0.85, s, { cols: 6 });
        k.bead('wire', a, w * 1.7, s, { rows: 5, cols: 8 });
      });
      const l = e.at(1, Math.PI * 1.04, 1.2), r2 = e.at(-1, Math.PI * 1.04, 1.2), q = k.flesh.hit([0, l.y - 0.02, l.z + 0.004], [0, 1, 0]) ?? new Vector3(0, l.y, l.z), up = new Vector3(0, Math.max(l.y, q.y) + 0.012, l.z + 0.012);
      k.cord('wire', [l, l.clone().lerp(up, 0.5).add(new Vector3(0, 0.004, 0)), up, r2.clone().lerp(up, 0.5).add(new Vector3(0, 0.004, 0)), r2], w, s, { cols: 7 });
    },
  },
  {
    id: 'frog-snorkel', label: 'Goggles and snorkel', about: 'It does not need them. It has seen the holiday people have them.', slot: 'face',
    channels: { rubber: { kind: 'rubber', color: '#2d6f8f' }, lens: { kind: 'glass', color: '#3f7f8c', opacity: 0.14, ink: false }, strap: { kind: 'rubber', color: '#1f2a33' }, tube: { kind: 'plastic', color: '#f0a02c' }, tip: { kind: 'plastic', color: '#e2482f' } },
    build(k) {
      const e = rounds(k), { h, hs, mw } = noted<Notes>(k.traits), s = k.on('Head'), jaw = k.on('Head');
      k.sides((g) => {
        const z = e.way(g), n = 30, prof: [number, number][] = [[1.28, -1.05], [1.34, -0.4], [1.3, 0.06], [1.2, 0.14], [1.08, 0.08], [1.06, -0.2]];
        sheet(k.sink('rubber'), prof.length - 1, n, (u, v, out) => { const [R, l] = prof[Math.round(v * (prof.length - 1))]; out.copy(e.at(g, u * TAU, R, l * e.r)); }, () => s, (p) => p.clone().sub(e.at(g, 0, 0, -0.5 * e.r)), true);
        sheet(k.sink('lens'), 3, 24, (u, v, out) => { out.copy(e.at(g, u * TAU, 1.1 * Math.max(0.01, v), 0.02 * e.r)); }, () => s, z, true);
        // the strap, flat on the skin, to the back of the head where both ends meet
        const pts = [e.at(g, 0.1, 1.3, -0.4 * e.r), ...[[0.165, 0.06, 0.0], [0.13, 0.075, -0.06], [0.05, 0.085, -0.09], [0, 0.086, -0.095]].map(([x, y, zz]) => { const q = k.flesh.onto(h(x * mw * g, y, zz)); return q.p.addScaledVector(q.n, 0.005); })];
        tape(k, 'strap', Array.from({ length: 19 }, (_, i) => { const p = curve(pts)(i / 18), q = k.flesh.onto(p); return { p, n: q.n, skin: i > 13 ? k.skinAt(p) : s }; }), 0.0115 * hs, 0.004);
      });
      const l = e.at(1, Math.PI, 1.28, -0.2 * e.r), r2 = e.at(-1, Math.PI, 1.28, -0.2 * e.r), q = k.flesh.hit([0, l.y - 0.03, l.z], [0, 1, 0]) ?? l;
      tape(k, 'rubber', Array.from({ length: 9 }, (_, i) => { const p = l.clone().lerp(r2, i / 8); p.y = Math.max(lerp(l.y, q.y + 0.012, Math.sin((Math.PI * i) / 8)), q.y + 0.008); return { p, n: new Vector3(0, 0.8, 0.6), skin: s }; }), 0.014 * hs, 0.006);
      // the snorkel: from the corner of the mouth down, back and up past the eye
      const x = -0.205 * mw, line = [h(-0.1 * mw, -0.024, 0.175), h(-0.15 * mw, -0.05, 0.165), h(x, -0.055, 0.12), h(x - 0.012, 0.0, 0.05), h(x - 0.012, 0.12, 0.02), h(x, 0.27, 0.0)].map((p) => v3(p));
      k.cord('tube', line, 0.0145 * hs, jaw, { cols: 10 });
      const c = curve(line), end = c(1), way = end.clone().sub(c(0.94)).normalize();
      sweep(k.sink('tip'), [c(0.9), c(0.95), end, end.clone().addScaledVector(way, 0.012 * hs)], 0.0185 * hs, jaw, { cols: 10, caps: true });
      k.bead('strap', h(-0.092 * mw, -0.024, 0.178), [0.024 * hs, 0.013 * hs, 0.02 * hs], jaw, { rows: 6, cols: 10 });
      for (const f of [0.3, 0.36, 0.42]) sweep(k.sink('strap'), Array.from({ length: 12 }, (_, i) => { const t = c(f + 0.02).sub(c(f - 0.02)).normalize(), a = new Vector3(1, 0, 0).cross(t).normalize(), b = new Vector3().crossVectors(t, a), w = (i / 12) * TAU; return c(f).addScaledVector(a, Math.cos(w) * 0.0155 * hs).addScaledVector(b, Math.sin(w) * 0.0155 * hs); }), 0.0028 * hs, jaw, { closed: true, cols: 5 });
    },
  },
  {
    id: 'frog-scarf', label: 'Knitted scarf', about: 'Somebody was told about the frog in its throat, and took it the wrong way round.', slot: 'neck',
    channels: { wool: { kind: 'knit', color: '#c8433a' }, stripe: { kind: 'knit', color: '#f2e2b4' } },
    build(k) {
      const a = k.need('neck'), w = 0.052, th = 0.013;
      k.strap('wool', a.at.clone().addScaledVector(a.ahead, -0.014), a.ahead.clone().add(new Vector3(0.1, 0, 0)), { wide: w, thick: th, off: 0.003, round: true, skin: k.skinAt });
      k.strap('wool', a.at.clone().addScaledVector(a.ahead, 0.012), a.ahead.clone().add(new Vector3(-0.12, 0.08, 0)), { wide: w * 0.9, thick: th * 1.1, off: 0.007, round: true, skin: k.skinAt });
      const ring = k.ring(a.at, a.ahead, 40, 0.016), knot = ring[15], s = k.skinAt(knot.p);
      k.bead('wool', knot.p.clone().addScaledVector(knot.n, 0.008), [w * 0.42, w * 0.44, w * 0.36], s, { rows: 8, cols: 12 });
      // two ends: one before the arm, one over the shoulder on the back
      for (const [pts, n] of [[[knot.p, knot.p.clone().add(new Vector3(-0.012, -0.05, 0.012)), knot.p.clone().add(new Vector3(-0.022, -0.115, 0.006))], 6], [[knot.p, ring[9].p, v3([0.115 * k.b('bulk'), k.j('Body')[1] + 0.05, 0.03]), v3([0.11 * k.b('bulk'), k.j('Body')[1] + 0.03, -0.06])], 9]] as const) {
        const l = along(k, [...pts], 0.006, 18, true), long = l.length - 1;
        l.forEach((e, i) => e.p.addScaledVector(e.n, 0.007 * Math.max(0, 1 - i / 5)));
        tape(k, 'wool', l, w * 0.44, 0.0075);
        for (let b = 0; b < 3; b++) { const i = long - 2 - b * 4; tape(k, 'stripe', [l[i - 1], l[i]].map((e) => ({ ...e, p: e.p.clone().addScaledVector(e.n, 0.0022) })), w * 0.445, 0.0075); }
        const e = l[long], d = e.p.clone().sub(l[long - 1].p).normalize(), x = new Vector3().crossVectors(d, e.n);
        for (let i = 0; i < n; i++) k.lock(e.p.clone().addScaledVector(x, ((i + 0.5) / n - 0.5) * w * 0.8).addScaledVector(e.n, 0.004), d, { len: 0.028, wide: 0.0045, thick: 0.8, skin: e.skin, sink: i % 2 ? 'stripe' : 'wool' });
      }
    },
  },
  {
    id: 'frog-bowtie', label: 'Bow tie', about: 'Green would not have shown. For concerts: they begin at dusk.', slot: 'neck',
    channels: { collar: { kind: 'cloth', color: '#f6f1e6' }, bow: { kind: 'cloth', color: '#b8283c' }, button: { kind: 'plastic', color: '#3a3532' } },
    build(k) {
      const a = k.need('neck'), out = k.strap('collar', a.at, a.ahead, { wide: 0.03, thick: 0.006, off: 0.002, skin: k.skinAt }), n = out.length, low = out[Math.round(n / 2)], s = k.skinAt(low.p), size = 0.082 * Math.sqrt(k.b('mouth'));
      const front = low.n.clone().add(new Vector3(0, 0.2, 0.9)).normalize(), at = low.p.clone().addScaledVector(front, 0.006);
      bow(k, 'bow', at, front, size, s, { ends: 0, up: new Vector3(0, 0.9, 0.5) });
      // the corners of the collar, turned down beside it
      for (const g of [1, -1]) { const e = along(k, [0.012, 0.045, 0.085].map((x) => low.p.clone().add(new Vector3(x * g, x * 0.22, -0.02 + 0.03 * (x / 0.085)))), 0.006, 4); tape(k, 'collar', e, (f) => 0.022 * (0.35 + 0.65 * f), 0.004); }
    },
  },
  {
    id: 'frog-waistcoat', label: 'Waistcoat', about: 'Moss green tweed, let out twice, and to be let out again after croaking.', slot: 'body',
    channels: { tweed: { kind: 'check', color: '#6f7f3a' }, silk: { kind: 'stripe', color: '#7d3a4a' }, piping: { kind: 'cloth', color: '#e6d08e' }, brass: { kind: 'metal', color: '#d9a93e' }, hole: { kind: 'cloth', color: '#2f281c' }, chain: { kind: 'metal', color: '#ecc65a' } },
    build(k) {
      const c = cut(k), th = 0.0075, z0 = k.j('Loin')[2] + 0.02, mid = k.j('Body')[1], f = (p: Vector3, part: string) => (part === 'trunk' ? Math.min(p.z - z0 - 0.03 * smoothstep(0.02, 0.1, Math.abs(p.x)) * (p.y < mid ? 1 : 0), c.arm(p) - 0.07, c.neck(p) - 0.012, c.hip(p) - 0.085) : -1), back = (p: Vector3) => p.y - mid + 0.02 + 0.3 * (p.z - 0.02);
      const all = [...shell(k, 'tweed', th, (p, part) => Math.min(f(p, part), -back(p))), ...shell(k, 'silk', th, (p, part) => Math.min(f(p, part), back(p)))];
      for (const l of all) hem(k, 'piping', l, [0.004, 0.006]);
      const line = c.line(z0 + 0.008, k.need('neck').at.z - 0.035, th + 0.001);
      tape(k, 'tweed', line, 0.016, 0.0035);
      for (const g of [1, -1]) stitches(k, 'piping', line.map((e) => ({ ...e, p: e.p.clone().add(new Vector3(0.0125 * g, 0, 0)).addScaledVector(e.n, 0.004) })), 0.0012, 2);
      for (const i of [3, 9, 15, 21]) button(k, 'brass', { ...line[i], p: line[i].p.clone().addScaledVector(line[i].n, 0.004) }, 0.0095, 'hole');
      // a watch chain from the second button to the pocket
      const from = line[15].p, w = k.b('bulk'), pocket = k.flesh.hit([0, mid - 0.05, line[13].p.z], [1, -0.75, 0], 1, true)!, p = patch(k, 'silk', pocket, { r: [0.034 * w, 0.011], off: th, thick: 0.004, shape: boxed(6), up: [0, 0, 1] });
      const to = p(0, 0.2, 0.003).p, hang = along(k, [from, from.clone().lerp(to, 0.5).add(new Vector3(0, 0, -0.035)), to], th + 0.005, 20, true);
      hang.forEach((e, i) => { if (i % 1 === 0) k.bead('chain', e.p, i % 2 ? 0.0036 : 0.0028, e.skin, { rows: 5, cols: 6 }); });
    },
  },
  {
    id: 'frog-raincoat', label: 'Raincoat', about: 'It loves the rain. It loves the coat more.', slot: 'body',
    channels: { oilskin: { kind: 'rubber', color: '#f2c12e' }, lining: { kind: 'cloth', color: '#3f6f8f' }, seam: { kind: 'cloth', color: '#b98a18' }, toggle: { kind: 'leather', color: '#6a4426' }, cord: { kind: 'cloth', color: '#f4ead0' } },
    build(k) {
      const c = cut(k), th = 0.0105, z0 = k.j('Loin')[2] - 0.005, el = v3(k.j('LeftForearm')), wr = v3(k.j('LeftHand')), dir = wr.clone().sub(el).normalize(), sleeve = (p: Vector3) => 0.045 - new Vector3(Math.abs(p.x), p.y, p.z).sub(el).dot(dir);
      const all = shell(k, 'oilskin', (p) => th + 0.006 * smoothstep(0.08, 0, p.z - z0), (p, part) => (part === 'arm' ? sleeve(p) : part === 'trunk' ? Math.min(p.z - z0, c.neck(p) - 0.014, c.hip(p) - 0.118) : -1));
      for (const l of all) hem(k, 'seam', l, [0.0055, 0.007]);
      // buttoned down the front with toggles
      const line = c.line(z0 + 0.012, k.need('neck').at.z - 0.037, th + 0.002);
      tape(k, 'oilskin', line, 0.021, 0.005);
      for (const g of [1, -1]) stitches(k, 'seam', line.map((e) => ({ ...e, p: e.p.clone().add(new Vector3(0.017 * g, 0, 0)).addScaledVector(e.n, 0.0058) })), 0.0013, 2);
      for (const i of [5, 11, 17, 23]) {
        const e = line[i], q = (x: number, l: number, z = 0) => e.p.clone().add(new Vector3(x, 0, z)).addScaledVector(e.n, l);
        k.cord('toggle', [q(-0.004, 0.0105), q(0.008, 0.0125), q(0.02, 0.0105)], 0.005, e.skin, { cols: 7 });
        k.cord('cord', [q(-0.034, 0.005, 0.005), q(-0.012, 0.0085, 0.004), q(0.006, 0.014), q(-0.012, 0.0085, -0.004), q(-0.034, 0.005, -0.005)], 0.0022, e.skin, { cols: 5 });
      }
      // two pockets with flaps, and the hood, down on its back
      for (const g of [1, -1]) { const at = k.flesh.hit([0, k.j('Body')[1] - 0.05, -0.05], [g, -0.35, 0], 1, true)!, p = patch(k, 'oilskin', at, { r: [0.034, 0.026], off: th, thick: 0.005, shape: boxed(6), hem: 'seam', edge: 0.0026, up: [0, 1, 0] }); tape(k, 'oilskin', Array.from({ length: 7 }, (_, i) => p(lerp(-1.02, 1.02, i / 6), 0.72, 0.004)), 0.0125, 0.004); button(k, 'toggle', p(0, 0.55, 0.0085), 0.006); }
      const a = k.need('neck'), ring = k.ring(a.at.clone().addScaledVector(a.ahead, -0.022), a.ahead, 48, 0.014), arc = Array.from({ length: 23 }, (_, i) => ring[(i - 11 + 48) % 48]);
      for (const [ch, l, w] of [['oilskin', 0, 1], ['lining', 0.013, 0.72]] as const) sweep(k.sink(ch), arc.map((e, i) => { const m = Math.sin((Math.PI * i) / 22); return e.p.clone().addScaledVector(a.ahead, -0.022 * m + (ch === 'lining' ? 0.012 : 0)).addScaledVector(e.n, l + 0.006 * m); }), (f) => { const m = 0.35 + 0.65 * Math.sin(Math.PI * f); return [0.017 * m * w, 0.034 * m * w]; }, (p) => k.trunkAt(p), { cols: 10, caps: true, up: arc[11].n });
    },
  },
  {
    id: 'frog-rucksack', label: 'Rucksack', about: 'A blanket, a cup and a jar of flies. The other pond is a day off, by leaps.', slot: 'back',
    channels: { canvas: { kind: 'cloth', color: '#8a6d3c' }, flap: { kind: 'cloth', color: '#6d5230' }, strap: { kind: 'leather', color: '#4c3322' }, metal: { kind: 'metal', color: '#cbb27a' }, wool: { kind: 'stripe', color: '#4c7a86' }, tin: { kind: 'metal', color: '#c6ccd0' } },
    build(k) {
      const w = k.b('bulk'), z = -0.06, G = 1.3, top = k.flesh.hit([0, k.j('Body')[1] - 0.05, z], [0, 1, 0], 1, true)!, s = k.trunkAt(top), slope = Math.atan2(k.j('Chest')[1] - k.j('Loin')[1], k.j('Chest')[2] - k.j('Loin')[2]) / D, m = new Matrix4().makeRotationX(-slope * D).scale(new Vector3(G, G, G)).setPosition(top), at = (x: number, y: number, zz: number) => new Vector3(x, y, zz).applyMatrix4(m), R = 0.078 * Math.sqrt(w);
      const soft = (sx: number, sy: number, sz: number, cy: number, cz: number, ch: string, e = 0.42) => { const c = at(0, cy, cz); k.bead(ch, [0, 0, 0], 1, s, { rows: 14, cols: 24, warp: (p) => { const f = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), e); p.set(f(p.x) * sx, f(p.y) * sy, f(p.z) * sz).multiplyScalar(G).applyMatrix4(new Matrix4().extractRotation(m)).add(c); } }); };
      soft(R, 0.052, 0.072, 0.036, 0, 'canvas');
      soft(R * 1.05, 0.02, 0.066, 0.079, 0.006, 'flap', 0.55);
      soft(R * 0.55, 0.024, 0.02, 0.03, -0.077, 'canvas', 0.5);
      // two belts over it, each with its buckle behind
      for (const g of [1, -1]) { const x = R * 0.52 * g, line = [[0.05, 0.079], [0.082, 0.07], [0.101, 0.03], [0.102, -0.03], [0.09, -0.066], [0.055, -0.078], [0.02, -0.079]].map(([y, zz]) => ({ p: at(x, y, zz), n: at(x, y, zz).sub(at(x, 0.045, 0)).normalize(), skin: s })); tape(k, 'strap', line, 0.011, 0.005); buckle(k, 'metal', { p: line[5].p.clone().addScaledVector(line[5].n, 0.005), n: line[5].n }, 0.028, new Vector3(0, 1, 0), s); }
      // the blanket on top, rolled
      const roll = [-1.18, -0.4, 0.4, 1.18].map((x) => at(x * R, 0.128, 0.01));
      k.cord('wool', roll, 0.03 * G, s, { cols: 14 });
      for (const g of [1, -1]) { sweep(k.sink('strap'), Array.from({ length: 18 }, (_, i) => { const q = (i / 18) * TAU; return at(R * 0.6 * g, 0.128 + Math.cos(q) * 0.0315, 0.01 + Math.sin(q) * 0.0315); }), () => [0.0045, 0.01], s, { closed: true, cols: 6, up: new Vector3(1, 0, 0) }); for (const r of [0.022, 0.012]) sweep(k.sink('strap'), Array.from({ length: 14 }, (_, i) => { const q = (i / 14) * TAU; return at(R * 1.19 * g, 0.128 + Math.cos(q) * r, 0.01 + Math.sin(q) * r); }), 0.0022, s, { closed: true, cols: 5 }); }
      // a tin cup on a hook
      const cup = at(-R * 1.16, 0.045, -0.02), cm = new Matrix4().makeRotationZ(0.35).scale(new Vector3(G, G, G)).setPosition(cup);
      turned(k, 'tin', [[0.013, 0], [0.0165, 0.002], [0.019, 0.034], [0.021, 0.036], [0.0195, 0.037], [0.016, 0.006], [0.001, 0.005]], cm, s, 16);
      k.cord('tin', [[-0.018, 0.029, 0], [-0.034, 0.028, 0], [-0.033, 0.01, 0], [-0.017, 0.008, 0]].map(([x, y, zz]) => new Vector3(x, y, zz).applyMatrix4(cm)), 0.0034, s, { cols: 6 });
      // the straps: down round each shoulder and back under the arm
      const sh = v3(k.j('LeftUpperArm')), front = (g: number) => { const pts = [at(0.05 * g * w, 0.02, 0.078), v3([0.085 * g * w, sh.y + 0.1, sh.z - 0.02]), v3([0.1 * g * w, sh.y + 0.03, sh.z + 0.06]), v3([0.12 * g * w, sh.y - 0.09, sh.z + 0.03]), v3([0.18 * g * w, sh.y - 0.09, sh.z - 0.11]), at(R * g, 0.012, -0.03)]; return along(k, pts, 0.004, 30, true); };
      for (const g of [1, -1]) { const l = front(g); l[0].p.copy(at(0.05 * g * w, 0.03, 0.074)); tape(k, 'strap', l, 0.012, 0.0045); buckle(k, 'metal', { p: l[12].p.clone().addScaledVector(l[12].n, 0.0045), n: l[12].n }, 0.026, l[13].p.clone().sub(l[11].p), l[12].skin); }
    },
  },
  {
    id: 'frog-lilypad', label: 'Lily pad to sit on', about: 'It takes it along: one never knows how the seats will be.', slot: 'feet', channels: LILY,
    build(k) {
      const s = k.on('Ground'), R = 0.5 + 0.1 * (k.b('legs') - 1), m = new Matrix4().setPosition(0, 0.001, 0.0);
      const at = pad(k, m, R, (a, v) => 0.03 * smoothstep(0.72, 1, v) * (0.75 + 0.5 * Math.sin(a * 3 + 1)), s, 0.005, 2.2);
      const q = at(4.75, 1.16);
      q.y = 0.03;
      lily(k, q, new Vector3(0.12, 1, 0.1).normalize(), 0.21, s);
      k.lock(q.clone().setY(0.012), new Vector3(0.8, 0.05, 0.6), { len: 0.16, wide: 0.05, thick: 0.12, belly: 0.5, flat: [0.6, 0, -0.8], skin: s, sink: 'leaf' });
    },
  },
];

registerSpecies({
  id: 'frog', label: 'Frog', about: 'All mouth in front and all spring behind.', group: 'small', plan: 'quadruped', scale: 0.1,
  sliders: {
    bulk: { label: 'Bulk', min: 0.7, max: 1.6 }, belly: { label: 'Belly', min: 0.7, max: 1.5 }, stance: { label: 'How upright', min: 0, max: 2.2 }, legs: { label: 'Legs', min: 0.5, max: 1.45 }, meat: { label: 'Thighs', min: 0.55, max: 1.35 }, toes: { label: 'Toes', min: 0.5, max: 1.5 }, web: { label: 'Webs', min: 0, max: 1, def: 0.7 }, discs: { label: 'Toe discs', min: 0, max: 1, def: 0 },
    head: { label: 'Head', min: 0.75, max: 1.5 }, snout: { label: 'Snout', min: 0.5, max: 1.3 }, mouth: { label: 'Mouth', min: 0.75, max: 1.4 }, eyes: { label: 'Eyes', min: 0.6, max: 1.6 }, ear: { label: 'Eardrum', min: 0, max: 1.8 }, horns: { label: 'Horns', min: 0, max: 1.4, def: 0 }, warts: { label: 'Warts', min: 0, max: 1.3, def: 0 }, glands: { label: 'Glands', min: 0, max: 1.4, def: 0 }, ridge: { label: 'Back folds', min: 0, max: 1.4, def: 0 }, tail: { label: 'Tail', min: 0.5, max: 1.5 },
  },
  options: { tail: { label: 'Tail', values: ['none', 'tadpole'] }, pupil: { label: 'Pupils', values: ['level', 'upright', 'round'] }, sac: { label: 'It croaks with', values: ['its throat', 'its cheeks'] } },
  patterns: ['spotted', 'plain', 'mottled', 'bars', 'jewel', 'bands', 'marble', 'glass', 'gold'],
  colors: { coat: '#8c8f3e', dark: '#4a3820', pale: '#b9b465', belly: '#f0e6b4', throat: '#efe4b8', mask: '#4b2f1c', lip: '#efe2a8', ridge: '#c9a254', drum: '#8a6a3c', toes: '#a39a52', web: '#a48a58', flank: '#3c74b4', wart: '#c08a56', gut: '#f2f0dc', liver: '#8a4a3e', heart: '#d23a36', eyes: '#d9a03a', mouth: '#ff9c94', lipline: '#33251a', socket: '#2a2016', nostril: '#2a2016', rim: '#2c2416', fin: '#b3a978', leaf: '#4f8030' },
  breeds: {
    common: { label: 'Common frog', about: 'Brown and green, spotted, and asleep at the bottom of the pond by November.', body: { ridge: 1 } },
    treefrog: { label: 'Red-eyed tree frog', about: 'Leaf green with its eyes shut. With its eyes open, nothing of the kind.', size: 0.75, body: { bulk: 0.78, belly: 0.84, legs: 1.22, meat: 0.72, toes: 1.12, discs: 1, web: 0.45, head: 1.02, mouth: 0.92, eyes: 1.26, ear: 0.5, stance: 1.3 }, options: { pupil: 'upright' }, pattern: 'bars', colors: { coat: '#6cc02e', dark: '#2f6a1c', pale: '#a5e05a', belly: '#fbf3d6', throat: '#fbf3d6', lip: '#c9ec86', toes: '#f08a2c', web: '#f0a24a', flank: '#3f63c8', eyes: '#d8231e', rim: '#1d3a12', mask: '#2f6a1c', drum: '#4f9a28' }, clips: { Call: voice('Chack, chack', 1.8, 0.35, (p, t, a) => croak(p, t, a, [0.35, 0.62, 1.1], 0.2, { hum: 20, up: 12 })) } },
    dart: { label: 'Poison dart frog', about: 'As big as a thumb nail and as blue as a warning.', size: 0.42, body: { bulk: 0.76, belly: 0.9, legs: 0.98, meat: 0.68, toes: 0.86, discs: 0.55, web: 0, head: 0.92, mouth: 0.86, snout: 0.92, eyes: 0.94, ear: 0.4, stance: 1.9 }, options: { pupil: 'round' }, pattern: 'jewel', colors: { coat: '#2f7fe0', dark: '#101426', pale: '#79b8ff', belly: '#1d55c4', throat: '#2f7fe0', toes: '#1a3fa0', web: '#1a3fa0', eyes: '#4a3018', rim: '#0c1020', mask: '#101426', drum: '#1a3fa0' }, clips: { Call: voice('Buzz', 2.4, 0.4, (p, t, a) => croak(p, t, a, [0.35], 1.5, { hum: 26, up: 8, keep: 0.3 })) }, gaits: { gallop: { time: 3.9 } } },
    bumble: { label: 'Yellow-banded dart frog', about: 'Yellow and black, for those who do not read signs.', size: 0.4, body: { bulk: 0.82, belly: 0.94, legs: 0.94, meat: 0.72, toes: 0.86, discs: 0.55, web: 0, head: 0.94, mouth: 0.88, snout: 0.9, eyes: 0.94, ear: 0.4, stance: 1.6 }, options: { pupil: 'round' }, pattern: 'bands', colors: { coat: '#f7c81e', dark: '#17130f', pale: '#ffe672', belly: '#f7c81e', throat: '#17130f', toes: '#17130f', web: '#17130f', eyes: '#6b4420', rim: '#17130f', mask: '#17130f', drum: '#17130f' }, gaits: { gallop: { time: 3.9 } } },
    bullfrog: { label: 'Bullfrog', about: 'A bass voice with a frog round it. Eats what fits.', size: 2, body: { bulk: 1.3, belly: 1.24, legs: 1.02, meat: 1.26, toes: 1.1, web: 1, head: 1.2, mouth: 1.12, eyes: 0.8, ear: 1.6, stance: 0.9 }, pattern: 'mottled', colors: { coat: '#6d8a35', dark: '#46582a', pale: '#93a94c', belly: '#ece3b0', throat: '#e6cf5c', lip: '#9cc04a', drum: '#8f7a3a', toes: '#7d8544', web: '#6f6a3c', eyes: '#c98f2e', mask: '#3f4a22' }, clips: { Call: voice('Croak, deep and slow', 3, 0.5, (p, t, a) => croak(p, t, a, [0.5, 1.45], 0.8, { hum: 7, up: 13, keep: 0.3 })) } },
    toad: { label: 'Toad', about: 'Dry, warty, unhurried, and very fond of slugs.', size: 1.15, body: { bulk: 1.24, belly: 1.2, legs: 0.76, meat: 0.96, toes: 0.8, web: 0.25, head: 1.06, mouth: 1.02, snout: 0.8, eyes: 0.98, ear: 0.5, warts: 1, glands: 1, stance: 1.2 }, pattern: 'mottled', colors: { coat: '#9a7a52', dark: '#5a4028', pale: '#bb9a6a', belly: '#d9c7a0', throat: '#d3bd92', toes: '#a5845c', web: '#8f6f4c', wart: '#a8553a', drum: '#7c5e3e', eyes: '#e07a24', rim: '#33230f' }, clips: { Call: voice('Trill', 3.4, 0.6, (p, t, a) => croak(p, t, a, [0.5], 2.3, { hum: 22, up: 16, keep: 0.4 })) } },
    horned: { label: 'Horned frog', about: 'A mouth with somewhere to sit. It has never missed a meal by moving.', size: 1.3, body: { bulk: 1.34, belly: 1.3, legs: 0.68, meat: 1.02, toes: 0.72, web: 0.3, head: 1.3, mouth: 1.24, snout: 0.62, eyes: 0.72, ear: 0, horns: 1, warts: 0.35, stance: 0.8 }, pattern: 'marble', colors: { coat: '#c08a4a', dark: '#4a2a1a', pale: '#76a53a', belly: '#efe0b4', throat: '#e8cf94', toes: '#b98a50', web: '#a87a46', wart: '#8a4a2a', eyes: '#c9b04a', mouth: '#e0a08c', rim: '#2f1c10' } },
    glass: { label: 'Glass frog', about: 'It has nothing to hide: look underneath and see its heart beat.', size: 0.36, body: { bulk: 0.9, belly: 1.02, legs: 1.04, meat: 0.6, toes: 1.04, discs: 0.85, web: 0.6, head: 1.0, mouth: 1.02, snout: 0.7, eyes: 1.14, ear: 0, stance: 1 }, pattern: 'glass', colors: { coat: '#a9d860', dark: '#6ba03a', pale: '#e6f29a', belly: '#dbefc0', throat: '#d6eeb4', toes: '#d3e58e', web: '#dcecaa', eyes: '#e0bb3e', rim: '#6f9a3a', mouth: '#e8b4a8', lip: '#cdea98' }, clips: { Call: voice('Peep', 1.6, 0.4, (p, t, a) => croak(p, t, a, [0.4, 0.85], 0.16, { hum: 24, up: 7, keep: 0.45 })) }, gaits: { gallop: { time: 4.3 } } },
    froglet: { label: 'Froglet', about: 'Last week a tadpole, next week a frog. The legs are done, the tail has still to be told.', size: 0.4, body: { bulk: 0.86, belly: 1.14, legs: 0.62, meat: 0.72, toes: 0.72, web: 0.9, head: 1.22, mouth: 0.84, snout: 0.7, eyes: 1.06, ear: 0, stance: 0.8 }, options: { tail: 'tadpole' }, pattern: 'plain', colors: { coat: '#6a6238', dark: '#3a3420', pale: '#a89a5c', belly: '#d9cf9c', throat: '#cfc592', toes: '#8a7f4c', web: '#a59a66', mask: '#4a4226', lip: '#a89a5c', eyes: '#c9a23a', fin: '#b3a978' }, gaits: { gallop: { time: 4.3 } } },
    golden: { label: 'Golden frog', about: 'Sat by a well for a hundred years, and is choosy now about whom it lets kiss it.', size: 1.1, body: { bulk: 1.02, legs: 1.04, head: 1.08, mouth: 1.02, eyes: 1.24, ear: 0.8, ridge: 0.8, discs: 0.45, web: 0.6, stance: 1.6 }, pattern: 'gold', colors: { coat: '#e8b32c', dark: '#a8701a', pale: '#ffe58a', belly: '#fff0b0', throat: '#fff0b0', ridge: '#fff0a8', drum: '#c98f22', toes: '#d99c24', web: '#f2cc62', eyes: '#2fa06a', mouth: '#d9706a', rim: '#5a3a10', lip: '#fff0b0' }, clips: { KissMe: KISS } },
  },
  channels: { bug: { kind: 'eye', color: '#2b2a33', ink: false }, bugEye: { kind: 'eye', color: '#a8342a', ink: false }, bugWing: { kind: 'glass', color: '#8fb4c4', opacity: 0.45, ink: false }, leaf: { kind: 'eye', color: 'leaf' }, leafUnder: { kind: 'eye', color: '#8a9c4c' }, reed: { kind: 'eye', color: '#8a9a4a' }, leafVein: { kind: 'eye', color: '#c3cf86', ink: false }, lash: { kind: 'eye', color: 'rim' }, tongue: { kind: 'skin', color: '#e8707c', ink: false } },
  skeleton, flesh, paint, parts, clips: FROG, wear: WEAR, manner: { tempo: 0.72 },
  gaits: { walk: { time: 4.9, stride: 2.3, down: 0.68, lift: [0.34, 0.42], flex: [20, 0], curl: 30, tip: 24, bob: { much: 0.05, times: 2, at: 0.12 }, sway: 0.1, roll: 3, bend: 9, nod: { much: 0, times: 2, at: 0 } }, stalk: { time: 9, stride: 1.7, down: 0.78, lift: [0.24, 0.28], flex: [10, 0], curl: 20, tip: 14, carry: 0, bob: { much: 0.02, times: 2, at: 0.1 }, sway: 0.07, roll: 2, bend: 8, nod: { much: 0, times: 2, at: 0 } }, gallop: { time: HOP.time, stride: HOP.stride, down: HOP.down } },
  jawOpen: JAW, fur: null, bare: ['tail'],
});
