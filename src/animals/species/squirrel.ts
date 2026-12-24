import '../clips/quadruped';
import { clamp, lerp } from '../../core/math';
import type { Kit } from '../kit';
import { cells, Spot } from '../paint';
import { addGrid } from '../../core/builder';
import { box, boxed, Edge, sheet, stitches, tape, turned } from '../hoppers';
import type { Skin } from '../../core/bones';
import { crownAt, dot, Matrix4, mop, tailor, D, sweep, APose, bareFeet, bristle, brush, clip, cloud, Colors, curve, ear, ears, edge, flick, hands, haunches, hold, jag, nibble, notes, point, ramp, reach, restTail, RODENT_CHANNELS, RODENT_GAITS, RODENT_SLIDERS, rodentClips, RodentForm, rodentFace, rodentFlesh, rodentFur, rodentParts, rodentSkeleton, snap, span, stood, tailAs, tailKind, Vector3, wave, whereOf, blinks, climbing } from '../rodents';
import type { V3 } from '../skel';
import { AnimalClip, registerSpecies, Traits, WearDef } from '../types';
import { buckle } from '../wear';

/** A squirrel's bones as it stands about: 1 unit = 30 cm. Longer in the body and the thigh than a mouse, its tail in an S over its back. */
const SQUIRREL: RodentForm = {
  id: 'squirrel',
  joints: {
    body: [0.244, -0.02], loin: [0.266, -0.125], hips: [0.2, -0.228], chest: [0.214, 0.088],
    neck: [[0.246, 0.14], [0.27, 0.164]], head: [0.292, 0.182], jaw: [0.29, 0.245],
    fore: { x: 0.052, foot: 0.055, blade: [0.254, 0.062], shoulder: [0.186, 0.142], elbow: [0.124, 0.076], wrist: [0.044, 0.116], ball: [0.018, 0.142] },
    hind: { x: 0.084, foot: 0.092, hip: [0.192, -0.21], knee: [0.15, -0.012], hock: [0.032, -0.216], ball: [0.018, -0.044] },
  },
  head: 1.42,
  tail(t) {
    const w = t.body.bush, swell = (f: number, a: number, b: number, at = 0.5) => a + (b - a) * Math.sin(Math.PI * Math.pow(clamp(f, 0, 1), at));
    // (all of them have as many bones, so that one clip moves them all)
    switch (t.options.tail) {
      case 'brush': return { line: [[0.15, -0.318], [0.163, -0.375], [0.205, -0.42], [0.265, -0.444], [0.325, -0.452], [0.385, -0.452], [0.445, -0.455], [0.5, -0.468], [0.55, -0.492], [0.592, -0.526]], r: (f) => [swell(f, 0.014, 0.034) * w, swell(f, 0.013, 0.027) * w], kind: 'fur', hair: (f) => 0.03 + 0.038 * Math.sin(Math.PI * Math.min(1, 0.2 + 0.7 * f)), rise: 0.42 };
      case 'short': return { line: [[0.142, -0.318], [0.136, -0.35], [0.128, -0.382], [0.12, -0.414], [0.113, -0.446], [0.107, -0.478], [0.102, -0.51], [0.098, -0.542], [0.095, -0.574], [0.093, -0.606]], r: (f) => [swell(f, 0.014, 0.027, 0.7) * w, swell(f, 0.014, 0.023, 0.7) * w], kind: 'fur', hair: (f) => 0.03 + 0.03 * f, rise: 0.36 };
      case 'flat': return { line: [[0.15, -0.318], [0.136, -0.376], [0.118, -0.434], [0.104, -0.494], [0.096, -0.556], [0.094, -0.618], [0.098, -0.68], [0.107, -0.742], [0.12, -0.802], [0.137, -0.86]], r: (f) => [swell(f, 0.012, 0.045, 0.62) * w, swell(f, 0.011, 0.015) * w], kind: 'fur', hair: (f) => 0.022 + 0.02 * Math.sin(Math.PI * Math.min(1, 0.15 + 0.8 * f)), rise: 0.34 };
      case 'paddle': return { line: [[0.13, -0.318], [0.103, -0.365], [0.075, -0.412], [0.053, -0.464], [0.04, -0.519], [0.034, -0.575], [0.032, -0.631], [0.032, -0.687], [0.034, -0.742], [0.037, -0.795]], r: (f) => [(f < 0.24 ? 0.046 : lerp(0.046, 0.108, Math.sin((Math.PI / 2) * clamp((f - 0.24) / 0.4, 0, 1))) * (f > 0.72 ? Math.sqrt(Math.max(0.06, 1 - ((f - 0.72) / 0.3) ** 2)) : 1)) * w, lerp(0.045, 0.0165, clamp(f / 0.35, 0, 1)) - 0.004 * f], kind: 'paddle' };
      default: return { line: [[0.158, -0.318], [0.17, -0.39], [0.228, -0.45], [0.314, -0.478], [0.405, -0.472], [0.492, -0.447], [0.578, -0.436], [0.655, -0.46], [0.705, -0.52], [0.712, -0.592]], r: (f) => [swell(f, 0.024, 0.075, 0.6) * w, swell(f, 0.022, 0.058, 0.6) * w], kind: 'fur', hair: (f) => (0.045 + 0.085 * Math.sin(Math.PI * Math.min(1, 0.12 + 0.7 * f))) * w, rise: 0.46 };
    }
  },
  more(s, t) {
    if (t.options.sail !== 'yes') return;
    // three bones along each flank, that lift the edge of the skin out
    const w = t.body.bulk, [, by] = s.j('Body'), [, cy, cz] = s.j('Chest'), [, hy, hz] = s.j('Waist');
    s.pair('SailA', 'Ribs', [0.098 * w, cy - 0.055, cz - 0.045]).pair('SailB', 'Body', [0.113 * w, by - 0.062, lerp(cz, hz, 0.5) - 0.015]).pair('SailC', 'Waist', [0.11 * w, hy - 0.062, hz + 0.02]);
  },
};
/** The skin between the wrists and the ankles: a frill along the flank as it stands, thrown wide by its bones in the air. */
const smooth = (x: number): number => x * x * (3 - 2 * x);
function sail(k: Kit): void {
  if (k.opt('sail') !== 'yes') return;
  const R = 27, C = 7;
  k.sides((s, side) => {
    const at = (n: string, d: V3 = [0, 0, 0]) => { const [x, y, z] = k.j(side + n); return new Vector3(x + d[0] * s, y + d[1], z + d[2]); }, bones = ['Hand', 'SailA', 'SailB', 'SailC', 'Foot'];
    // (a line that is at its points when the bones are at full weight, and not by its length)
    const through = (pts: Vector3[]) => { const c = curve(pts), run = pts.reduce((a, p, i) => (i ? [...a, a[i - 1] + p.distanceTo(pts[i - 1])] : [0]), [0]); return (q: number) => { const n = Math.min(pts.length - 2, Math.floor(q)); return c(lerp(run[n], run[n + 1], q - n) / run[pts.length - 1]); }; };
    const root = through([at('UpperArm', [0.012, 0.0, -0.012]), at('SailA', [-0.006, 0.012, 0]), at('SailB', [-0.006, 0.014, 0]), at('SailC', [-0.004, 0.012, 0]), at('Thigh', [0.03, 0.004, -0.045])]);
    const edge2 = through([at('Hand', [0.012, 0.006, -0.008]), at('SailA', [0.008, -0.036, -0.004]), at('SailB', [0.01, -0.034, 0]), at('SailC', [0.01, -0.036, 0]), at('Foot', [0.012, 0.012, 0.004])]);
    for (const face of [1, -1]) {
      const P = new Float32Array(R * C * 3), H = new Float32Array(P.length), skins: Skin[] = [];
      for (let i = 0; i < R; i++) {
        const f = i / (R - 1), q = f * 4, a = root(q), b = edge2(q), n = Math.min(3, Math.floor(q)), m = lerp(q - n, smooth(q - n), 0.6), in0 = k.skinAt(a), out = k.skel.skin({ [side + bones[n]]: 1 - m, [side + bones[n + 1]]: m });
        for (let j = 0; j < C; j++) {
          const v = j / (C - 1), p = a.clone().lerp(b, v), limb = Math.max(0, 1 - Math.min(q, 4 - q)), w = lerp(Math.min(1, v * 2.2), v, limb), sk = in0.slice();
          for (let e = 0; e < sk.length; e++) sk[e] = lerp(in0[e], out[e], w);
          // (a bow of loose skin in the middle of it, and the two faces a hair apart)
          P.set([p.x + s * (0.007 * Math.sin(Math.PI * v) + face * 0.0022 * (v < 1 ? 1 : 0.2)), p.y, p.z], (i * C + j) * 3);
          H.set([s * face, 0, 0], (i * C + j) * 3);
          skins.push(sk);
        }
      }
      k.coat(face > 0 ? 'sail' : 'under', (sink) => addGrid(sink, R, C, P, (i, j) => skins[i * C + j], { hint: H }));
    }
  });
}

function paint(p: Spot, c: Colors, t: Traits): void {
  const W = whereOf(p, t), { u, v, z, head, trunk, fore, hind, tail, ear, wild, fine, N } = W, pat = t.pattern, body = trunk || p.part === 'haunch', kind = t.options.tail;
  let low = W.low, feet = 0.022;
  if (p.part === 'paddle' && !p.on) {
    // the blade: plates that lie like tiles, and hair as far as its root
    const f = W.tailAt, k = edge(f + 0.02 * wild, 0.2, 0.02), q = cells(p.x * 1.1, 0, p.z * 0.75, 0.021, 3, 0.35), line = 1 - edge(q.d2 - q.d, 0.09, 0.08);
    p.set(c.coat).mix(c.tail, k).mix(c.dark, k * 0.62 * line);
    if (k > 0.5) { p.on = 'skin'; return; }
    return;
  }
  p.set(c.coat);
  if ((fore || hind) && p.nx * p.side < -0.35) low = 0.9;
  if (head) low = 1 - edge(v + 0.004 * wild + 0.4 * Math.max(0, 0.055 - z), p.part === 'cheek' ? -0.004 : 0.006, 0.006);
  if (p.part === 'trunk') low = p.under(-24 + 9 * wild + 10 * jag(p, 0.05, t.seed), 4);
  const ring = head ? 1 - edge(W.eyeD + 0.001 * wild, 0.0262, 0.003) : 0;
  if (pat === 'red') {
    if (body) p.mix(c.dark, 0.32 * W.back).mix(c.dark, 0.26 * edge(fine + 0.3 * wild, 0.6, 0.25));
    if (head) p.mix(c.dark, 0.3 * edge(v + 0.006 * wild, 0.056, 0.03));
    p.mix(c.light, 0.96 * low).mix(c.light, 0.75 * ring);
  }
  if (pat === 'grey') {
    // salt and pepper over grey, brown on the head, the flanks and the feet
    if (body) p.mix(c.dark, 0.3 * W.back).mix(c.light, 0.35 * edge(fine + 0.2 * wild, 0.45, 0.2)).mix(c.dark, 0.4 * (1 - edge(fine + 0.2 * wild, -0.5, 0.2)));
    if (head) p.mix(c.rust, 0.55 * edge(v + 0.006 * wild, 0.03, 0.03)).mix(c.rust, 0.5 * (p.part === 'lip' || z > N.tip - 0.03 ? 1 : 0));
    if (p.part === 'trunk') p.mix(c.rust, 0.6 * (1 - edge(Math.abs(p.round + 14 - 8 * wild), 13, 6)) * edge(p.s, 0.3, 0.08));
    if (fore || p.part === 'hindleg' || p.part === 'foot') p.mix(c.rust, 0.6 * (1 - edge(p.y + 0.01 * wild, 0.11, 0.05)));
    p.mix(c.light, 0.96 * low).mix(c.light, 0.85 * ring);
  }
  if (pat === 'plain') p.mix(c.light, 0.3 * low).mix(c.dark, 0.12 * W.back);
  if (pat === 'striped') {
    // five dark lines down the back with two pale ones between them, and three of them over each cheek
    if (p.part === 'trunk') low = p.under(-20 + 10 * wild, 4);
    p.mix(c.light, 0.96 * low);
    const on = p.part === 'trunk' ? 1 - edge(p.s, 0.97, 0.03) : p.part === 'neck' ? 1 - edge(p.s, 0.35, 0.1) : p.part === 'haunch' ? edge(p.y, 0.17, 0.03) : 0, r = p.round + 3 * wild + 5 * fine, half = Math.max(0.4, Math.min(1, Math.sin(Math.PI * clamp(p.part === 'trunk' ? p.s * 0.92 + 0.05 : 0.9, 0, 1)) * 1.5));
    const bar = (at: number, wide: number) => (1 - edge(Math.abs(r - at), wide * half, 2.5)) * on;
    p.mix(c.rust, 0.6 * bar(20, 22)).mix(c.dark, 0.94 * Math.max(bar(90, 4.5), bar(58, 5), bar(33, 5))).mix(c.light, 0.96 * bar(45.5, 6.5));
    if (p.part === 'haunch') p.mix(c.rust, 0.7);
    if (head) {
      const a = v - 0.05 + 0.18 * (z - 0.075) + 0.0015 * wild, side = edge(u, 0.012, 0.004), eye = (y: number, w: number) => (1 - edge(Math.abs(a - y), w, 0.0018)) * side;
      p.mix(c.light, 0.95 * Math.max(eye(0.0185, 0.0055), eye(-0.0165, 0.006) * edge(z, 0.0, 0.01))).mix(c.dark, 0.94 * Math.max(eye(0.0285, 0.0036), eye(0.0005, 0.0048) * edge(Math.abs(z - 0.078), 0.012, 0.004), eye(-0.0265, 0.0036) * edge(z, 0.005, 0.01) * (1 - edge(z, N.tip - 0.03, 0.01))));
    }
  }
  if (pat === 'grizzled') {
    // coarse hair in three colours, a pale muzzle under a dark cap
    if (body || (tail && p.on !== 'brush')) p.mix(c.dark, 0.5 * edge(cloud(p.x, p.y, p.z, 0.05, t.seed), 0.52, 0.1) * edge(p.y, N.back - 0.1, 0.1)).mix(c.light, 0.5 * edge(fine + 0.3 * wild, 0.42, 0.25)).mix(c.rust, 0.6 * low);
    if (head) p.mix(c.dark, 0.72 * edge(v + 0.004 * wild - 0.25 * Math.max(0, z - 0.09), 0.049, 0.01)).mix(c.light, 0.7 * edge(z + 0.006 * wild, N.tip - 0.034, 0.01) * edge(v, -0.02, 0.01));
    if (p.part === 'neck') p.mix(c.rust, 0.5 * low);
    if (fore || p.part === 'hindleg' || p.part === 'foot') p.mix(c.rust, 0.5);
    feet = 0.018;
  }
  if (pat === 'sandy') {
    if (body) p.mix(c.dark, 0.2 * edge(fine + 0.3 * wild, 0.4, 0.3)).mix(c.rust, 0.35 * W.back);
    p.mix(c.light, 0.7 * low);
    if (head) p.mix(c.dark, 0.55 * (1 - edge(Math.hypot(W.eyeD * 0.9, 0) + 0.002 * wild, 0.027, 0.006)) * edge(v, 0.04, 0.02));
    feet = 0.018;
  }
  if (pat === 'flyer') {
    if (body) p.mix(c.dark, 0.35 * W.back).mix(c.dark, 0.3 * edge(fine + 0.3 * wild, 0.5, 0.3));
    p.mix(c.light, 0.97 * low).mix(c.dark, 0.9 * ring);
    if (p.on === 'sail') p.set(c.coat).mix(c.dark, 0.5 * edge(fine + 0.3 * wild, 0.2, 0.4) + 0.12);
    if (p.on === 'under') p.set(c.light).mix(c.coat, 0.12);
  }
  if (pat === 'beaver') {
    if (body || p.part === 'hindleg') p.mix(c.dark, 0.35 * W.back).mix(c.rust, 0.4 * edge(fine + 0.35 * wild, 0.4, 0.3));
    if (head) p.mix(c.rust, 0.45 * (p.part === 'cheek' ? 1 : 0.3)).mix(c.dark, 0.5 * edge(z + 0.004 * wild, N.tip - 0.024, 0.01));
    p.mix(c.rust, 0.5 * low);
    feet = 0.035;
  }
  if (tail) {
    const f = W.tailAt, a = p.on === 'brush' ? 1 : 0.6;
    if (pat === 'grey') p.set(c.coat).mix(c.rust, 0.5 * (1 - a)).mix(c.dark, 0.35 * a * edge(0.5 + 0.5 * Math.sin(f * 40 + 3 * wild), 0.6, 0.3)).mix(c.light, 0.55 * a * edge(wild + fine, -0.1, 0.5));
    else if (pat === 'red') p.set(c.coat).mix(c.rust, 0.5).mix(c.dark, 0.3 * edge(wild + fine, 0.2, 0.4));
    else if (pat === 'striped') p.set(c.coat).mix(c.dark, 0.7 * edge(Math.abs(p.nx) + 0.2 * wild, 0.45, 0.25)).mix(c.light, 0.4 * edge(fine, 0.4, 0.3));
    else if (kind === 'short') p.mix(c.dark, 0.85 * edge(f + 0.08 * wild, 0.55, 0.15));
    else if (pat === 'flyer') p.set(c.coat).mix(c.dark, 0.5 * edge(f + 0.06 * wild, 0.45, 0.4)).mix(c.light, p.ny < -0.3 ? 0.6 : 0);
  }
  if (ear && p.on === 'ear') p.mix(c.dark, 0.25);
  if (p.on === 'tuft') p.set(c.coat).mix(c.dark, pat === 'red' ? 0.45 : 0.2);
  bareFeet(p, c, W, feet, c.skin);
  if (pat === 'red' || pat === 'grey' || pat === 'striped') if (p.part === 'foot' && p.on !== 'skin') p.mix(c.rust, 0.3);
  rodentFace(p, c, t, W);
}

function parts(k: Kit): void {
  const N = notes(k.traits), { hs, h } = N, w = k.b('bush'), kind = k.opt('tail'), small = k.opt('ears') === 'small';
  rodentParts(k, { claws: 0.0105, whiskers: 0.9, ear: small ? { wide: 0.9, cup: 0.85 } : { wide: 0.74, long: 0.98, cup: 0.95, point: true }, lid: 4, web: k.opt('toes') === 'webbed' ? 0.86 : 0 });
  if (kind !== 'paddle') brush(k, { gap: kind === 'plume' ? 0.028 : 0.022, wide: (kind === 'plume' ? 0.0145 : 0.0095) * w, rise: N.tf.rise ?? 0.45, flat: kind === 'flat' ? 0.75 : 0.25 });
  if (k.opt('tufts') === 'yes') {
    // the tufts on its ears, that it has in winter
    const e = k.b('ears'), l = new Vector3(0.62, 0.86, -0.2).normalize();
    k.sides((s, side) => { for (let i = 0; i < 9; i++) { const q = (i / 9) * Math.PI * 2, a = 0.066 * e + 0.004 * (i % 3), r = 0.0062, o = h((0.034 + l.x * a + Math.cos(q) * r) * s, 0.058 + l.y * a, 0.004 + l.z * a + Math.sin(q) * r); k.lock(o, [(0.42 + 0.12 * Math.cos(q)) * s, 1, -0.3 + 0.12 * Math.sin(q)], { len: (0.05 + 0.016 * (i % 2)) * hs * 1.1, wide: 0.0085 * hs, thick: 0.5, droop: -0.05, points: 3, skin: k.on(side + 'Ear2'), on: 'tuft' }); } });
  }
  sail(k);
  rodentFur(k);
}

/** The gliding skin thrown open, `k` of the way (nothing on one that has none). */
function spread(p: APose, k: number, flap = 0): void {
  if (k > 0.01) for (const [side, s] of [['Left', 1], ['Right', -1]] as const) for (const [b, much] of [['SailA', 4.6], ['SailB', 5.2], ['SailC', 4.2]] as const) { p.turn(side + b, 0, 0, s * (74 * k + flap)); p.scales.set(side + b, [1, 1 + much * k, 1]); }
}
/** The bark of one that has seen a cat: the whole animal jerks with it, and the tail last. */
const barks = (p: APose, k: number): void => { p.jaw(26 * k); p.z += 0.07 * k; p.up += 3 * k; p.spine({ arch: -8 * k }); p.head({ up: 5 * k }); };
const beat = (t: number, at: number[], up = 0.05, down = 0.16): number => at.reduce((m, b) => Math.max(m, hold(t, b - up, b, b + 0.03, b + down)), 0);

const CLIPS: Record<string, AnimalClip | null> = {
  Call: clip('Scold', 'voice', 2.4, false, (p, t, _u, a) => {
    stood(p, a);
    // chuck, chuck, chuck, and a long one: head low, hands stamping, the tail thrown at every word
    const on = [0.35, 0.6, 0.85, 1.1], long = hold(t, 1.42, 1.5, 1.86, 2), k = Math.max(beat(t, on), long * (0.75 + 0.25 * wave(t * 14))), in1 = hold(t, 0, 0.25, 2, 2.38);
    p.up -= 7 * in1;
    p.y -= 0.06 * in1;
    p.neck({ up: 6 * in1 }).head({ up: 4 * in1, left: 5 * wave(t * 0.8) * in1 });
    barks(p, k);
    p.leg('FL', { up: 0.22 * beat(t, [0.35, 0.85], 0.12, 0.05) });
    p.leg('FR', { up: 0.22 * beat(t, [0.6, 1.1], 0.12, 0.05) });
    ears(p, { back: 26 * in1 });
    restTail(p, a, 0);
    flick(p, a, beat(t, on.map((b) => b + 0.07), 0.07, 0.2) + 0.8 * long * wave(t * 4));
    bristle(p, 0.8 * in1);
    p.blink(0.1 * in1);
  }, { marks: { call: 0.35 } }),
  Whistle: clip('Whistle an alarm', 'voice', 1.8, false, (p, t, _u, a) => {
    stood(p, a);
    // bolt upright, the head thrown back for it, twice
    const k = hold(t, 0, 0.45, 1.33, 1.78), w = Math.max(hold(t, 0.5, 0.58, 0.7, 0.82), hold(t, 0.92, 1, 1.12, 1.24));
    haunches(p, a, k, 60, 0.32);
    p.y += 0.09 * w;
    p.neck({ up: 10 * w }).head({ up: 20 * w });
    p.jaw(30 * w);
    hands(p, Math.min(1, 2 * k), { up: -0.34 + 0.12 * w, ahead: 0.5, out: 0.2 + 0.12 * w, curl: 56 });
    p.spine({ arch: -6 * w });
    ears(p, { back: 16 * w });
    restTail(p, a, 0);
    flick(p, a, 0.9 * hold(t, 0.58, 0.68, 0.74, 0.9) + 0.9 * hold(t, 1, 1.1, 1.16, 1.32));
    p.blink(0.3 * w);
  }, { marks: { call: 0.54 } }),
  StandGuard: clip('Stand guard', 'tricks', 6, true, (p, t, u, a) => {
    stood(p, a);
    haunches(p, a, 1, 66, 0.45);
    const l = snap(t, [[0, 0], [0.9, 52], [2.4, 12], [3.1, -50], [4.8, 0]], 0.2);
    p.spine({ left: 0.22 * l });
    p.neck({ left: 0.42 * l, up: 4 }).head({ left: 0.45 * l, up: snap(t, [[0, 3], [1.6, 12], [2.4, 3], [3.8, 14], [4.8, 3]]) });
    // one hand on its belly, the other hanging
    hands(p, 1, { up: -0.42, ahead: 0.44, out: 0.1, curl: 50 }, 'FL');
    hands(p, 1, { up: -0.5 + 0.03 * wave(u * 2), ahead: 0.36, out: 0.22, curl: 66 }, 'FR');
    ear(p, 'L', { back: -8, turn: 18 * hold(t, 3, 3.1, 4.6, 4.8) });
    ear(p, 'R', { back: -8, turn: 18 * hold(t, 0.85, 0.95, 2.2, 2.4) });
    restTail(p, a, u);
    p.breathe(u * 10, 0.5);
    p.blink(blinks(t, 2.45, 4.85));
  }),
  FlickTail: clip('Flick its tail', 'tricks', 3, true, (p, t, u, a) => {
    stood(p, a);
    const on = [0.4, 0.75, 1.1, 2.1, 2.45], k = beat(t, on, 0.08, 0.24);
    p.up += 3 + 1.5 * k;
    p.neck({ up: 5 }).head({ up: -2, left: snap(t, [[0, 0], [1.5, 22], [2.8, 0]]) });
    p.spine({ arch: 6 * k });
    restTail(p, a, 0);
    flick(p, a, 1.15 * k - 0.35 * beat(t, on.map((b) => b + 0.2), 0.1, 0.2), 9 * wave(t / 1.5) * k);
    ears(p, { back: 8 * k });
    p.breathe(u * 9, 0.4);
    p.blink(blinks(t, 1.55));
  }),
  BuryNut: clip('Bury a nut', 'tricks', 5, false, (p, t, _u, a) => {
    stood(p, a);
    // a hole, the nut pushed in with the nose, the earth patted down with both hands, and a look about: did anybody see?
    const dig = hold(t, 0.2, 0.4, 1.35, 1.55), push = hold(t, 1.5, 1.75, 2.15, 2.4), pat = hold(t, 2.3, 2.5, 3.4, 3.6), up = hold(t, 3.5, 3.9, 4.5, 4.95), w = t * 6;
    p.up -= 9 * dig + 7 * pat;
    p.z += 0.05 * dig + 0.1 * pat;
    if (push > 0) p.muzzle = { k: push, y: 0.03 + 0.05 * Math.max(0, wave(t * 5)) * push, pitch: -44, bend: a.manner.bend };
    p.spine({ arch: 12 * dig + 8 * pat });
    p.neck({ up: -10 * Math.max(dig, pat) }).head({ up: -4 * dig - 14 * pat });
    for (const [id, d] of [['FL', 0], ['FR', 0.5]] as const) {
      const s = wave(w + d), c = wave(w + d + 0.25), q = Math.max(0, wave(t * 4 + d * 0.3));
      p.leg(id, { ahead: dig * (0.24 + 0.32 * s) + 0.36 * pat, up: dig * (0.12 + 0.2 * Math.max(0, c)) + 0.32 * pat * q, flat: 1 - 0.8 * dig - 0.5 * pat * q, curl: dig * (24 - 26 * s) - 14 * pat * q, out: -0.08 * dig - 0.04 * pat });
    }
    haunches(p, a, 0.9 * up, 46);
    p.head({ left: snap(t, [[3.6, 0], [3.85, 40], [4.25, -40], [4.65, 0]], 0.14) * up });
    hands(p, Math.min(1, 2.4 * up), { up: -0.34, ahead: 0.5 });
    ears(p, { back: 20 * Math.max(dig, push) });
    restTail(p, a, 0);
    flick(p, a, 0.8 * beat(t, [3.95, 4.35], 0.08, 0.2));
    p.blink(Math.max(0.3 * dig, 0.4 * push));
  }, { into: 'Idle', marks: { dig: 0.4, bury: 1.9, pat: 2.5 } }),
  Glide: clip('Glide', 'air', 2, true, (p, t, u, a) => {
    stood(p, a);
    p.through = true;
    // flat on the air: four feet out to the corners, the skin between them tight, the tail a rudder
    const w = wave(u), A = span(p.skel, 'FL'), B = span(p.skel, 'HL');
    p.y += 2.2 + 0.08 * wave(u * 2);
    p.up -= 7 - 2 * wave(u * 2 + 0.2);
    p.roll += 5 * w;
    p.left += 2 * wave(u + 0.25);
    p.spine({ arch: -14 });
    p.neck({ up: 6 }).head({ up: 9 - 2 * wave(u * 2) });
    for (const l of p.skel.legs) {
      const fore = l.kind === 'fore', hip = l.bones[0], [x, y, z] = p.skel.j(hip), R = fore ? A : B, s = l.side;
      reach(p, l.id, point(p, fore ? 'Chest' : 'Hips', [x + s * R * (fore ? 0.95 : 0.6), y - 0.012 + 0.006 * wave(u * 6 + (s > 0 ? 0.3 : 0)), z + R * (fore ? 0.16 : -0.42)]));
      Object.assign(p.legs[l.id], { flat: 0, lay: 0, curl: fore ? -20 : 16, splay: fore ? 60 : 80 });
    }
    spread(p, 1, 4 * wave(t * 5));
    ears(p, { back: 34 + 4 * wave(u * 4) });
    tailAs(p, 1, (f) => 2 + 6 * wave(u * 2 - 0.4 * f) * f, (f) => (-14 * w + 6 * wave(u * 2 - 0.5 * f)) * f);
    p.blink(0.12);
  }, { speed: 16 }),
  Launch: clip('Leap off', 'air', 0.9, false, (p, t, _u, a) => {
    stood(p, a);
    const low = hold(t, 0, 0.24, 0.28, 0.4), off = ramp(t, 0.3, 0.42), open = ramp(t, 0.44, 0.8), A = span(p.skel, 'FL'), B = span(p.skel, 'HL');
    p.through = true;
    p.y += -0.2 * low + 2.5 * Math.sin((Math.PI / 2) * clamp((t - 0.3) / 0.6, 0, 1));
    p.up += -5 * low + 30 * hold(t, 0.28, 0.42, 0.5, 0.82) - 7 * open;
    p.spine({ arch: 16 * low - 16 * off });
    p.neck({ up: 6 * open }).head({ up: -10 * hold(t, 0.28, 0.42, 0.5, 0.82) + 9 * open });
    for (const l of p.skel.legs) {
      const fore = l.kind === 'fore', [x, y, z] = p.skel.j(l.bones[0]), R = fore ? A : B, s = l.side, k = fore ? ramp(t, 0.26, 0.4) : ramp(t, 0.36, 0.5), o = open;
      // (first drawn out long behind and before, then flung apart)
      reach(p, l.id, point(p, fore ? 'Chest' : 'Hips', [x + s * R * (fore ? 0.95 : 0.6) * o, y - 0.012 - 0.03 * (1 - o), z + R * lerp(fore ? 0.85 : -0.8, fore ? 0.16 : -0.42, o)]), k);
      Object.assign(p.legs[l.id], { flat: 1 - k, lay: fore ? 0 : 1 - ramp(t, 0.24, 0.36), curl: (fore ? -20 : 16) * k, splay: (fore ? 60 : 80) * o });
    }
    spread(p, open * (1 + 0.12 * Math.sin(open * Math.PI * 2) * (1 - open)));
    ears(p, { back: 34 * off });
    if (off < 1) restTail(p, a, 0, 0.97 * (1 - off));
    tailAs(p, Math.max(off, 0.3 * low), (f) => lerp(8, 2, open) * f);
  }, { into: 'Glide', marks: { leap: 0.36 } }),
  Hang: clip('Eat upside down', 'tricks', 4, true, (p, t, u, a) => {
    // by its hind toes from the trunk of a tree (behind its back), the head up, both hands at its dinner
    climbing(p, 0.25, a, -1, 0);
    p.x += 0.02 * wave(u);
    p.spine({ arch: 6 });
    p.neck({ up: 14 }).head({ up: 22 + 2 * wave(t * 6), left: snap(t, [[0, 0], [1.6, 12], [2.8, 0]], 0.16) });
    nibble(p, a, t, 1, snap(t, [[0, 0], [1.1, 0.5], [2.4, 1]], 0.25));
    ears(p, { back: 6 });
    p.breathe(u * 8, 0.4);
    p.blink(blinks(t, 1.7));
  }),
  Throw: clip('Throw a nut', 'tricks', 2, false, (p, t, _u, a) => {
    stood(p, a);
    // up, a look along the arm, far back, and over the shoulder with all it has
    const k = hold(t, 0, 0.5, 1.45, 1.96), back = hold(t, 0.45, 0.84, 0.9, 1.02), go = hold(t, 0.88, 1.02, 1.14, 1.5);
    haunches(p, a, k, 56, 0.3 * k);
    p.left += -26 * back + 16 * go;
    p.up += 6 * back - 14 * go;
    p.z += 0.1 * go;
    p.neck({ left: 20 * back - 8 * go }).head({ left: 10 * back - 6 * go, up: 6 * back + 6 * go });
    hands(p, Math.min(1, 2 * k), { up: -0.1 + 0.2 * back - 0.4 * go, ahead: 0.6 + 0.25 * back - 0.3 * go, out: 0.3, curl: 30 }, 'FL');
    hands(p, Math.min(1, 2 * k), { up: lerp(-0.2, 0.42, Math.max(back, 0.6 * go)), ahead: 0.5 - 0.75 * back + 0.36 * go, out: 0.28 + 0.34 * back - 0.1 * go, curl: 50 - 90 * go }, 'FR');
    p.turn('RightFingers', 60 * (1 - ramp(t, 0.94, 1)) * k);
    ears(p, { back: 14 * back + 20 * go });
    restTail(p, a, 0);
    flick(p, a, -0.5 * back + 1.1 * go);
    p.jaw(8 * go);
  }, { into: 'Idle', marks: { throw: 0.98 } }),
  TailSlap: clip('Slap its tail down', 'tricks', 2.2, false, (p, t, _u, a) => {
    stood(p, a);
    // the tail high, a breath, and down flat: everybody into the water
    const slaps = [0.62, 1.22], lift = slaps.reduce((m, b) => m + hold(t, b - 0.44, b - 0.16, b - 0.09, b), 0), hit = slaps.reduce((m, b) => m + hold(t, b - 0.01, b + 0.03, b + 0.05, b + 0.3), 0), in1 = hold(t, 0, 0.25, 1.7, 2.15);
    p.up += -7 * in1 * (1 - hit) - 5 * lift + 3 * hit;
    p.y += 0.07 * hit * wave((t % 0.6) * 5) - 0.04 * in1;
    p.hips(-12 * lift + 6 * hit);
    p.neck({ up: 8 * in1 }).head({ up: 5 * in1, left: 12 * snap(t, [[0, 0], [0.8, 1], [1.4, -1], [2, 0]]) });
    if (tailKind(a) === 'plume') (restTail(p, a, 0, 1), flick(p, a, 1.6 * hit - 1.2 * lift));
    else { restTail(p, a, 0); p.turn(p.skel.roles.tail[0], 84 * lift, 0, 0); p.tail({ curl: -14 * lift }); }
    p.leg('H', { out: 0.06 * in1 });
    ears(p, { back: 20 * hit });
    p.blink(Math.max(0.9 * hold(t, 0.56, 0.62, 0.68, 0.84), 0.9 * hold(t, 1.16, 1.22, 1.28, 1.44)));
  }, { into: 'Alert', marks: { slap: 0.62, again: 1.22 } }),
};

// ---- what it wears --------------------------------------------------------------------------------------------------------------------------------
const KIN = ['mouse', 'squirrel'], TAU = Math.PI * 2;
/** An oak leaf that lies on the back like a slate: from its stalk at `root` along `way`, `off` over the fur and its end `lift` higher, with its veins. */
function leaf(k: Kit, channel: string, root: Vector3, way: Vector3, len: number, wide: number, off: number, lift: number): void {
  const at0 = k.flesh.onto(root), y = way.clone().addScaledVector(at0.n, -way.dot(at0.n)).normalize(), x = new Vector3().crossVectors(at0.n, y).normalize(), skin = k.skinAt(at0.p);
  const half = (v: number) => wide * Math.pow(Math.sin(Math.PI * Math.min(0.985, 0.06 + 0.92 * Math.pow(v, 0.85))), 0.65) * (0.8 + 0.2 * Math.cos((v * 4.2 + 0.45) * TAU)) * (0.72 + 0.34 * v);
  const place = (a: number, v: number, up = 0): Vector3 => { const q = at0.p.clone().addScaledVector(y, len * v).addScaledVector(x, a * half(v)), e = k.flesh.onto(q), n = e.n.lerp(at0.n, 0.35).normalize(); return e.p.addScaledVector(n, off + lift * v * v - 0.004 * a * a + 0.0016 * Math.sin(v * 26) * a * a + up); };
  for (const [g, d] of [[1, 0.0016], [-1, -0.0016]]) sheet(k.sink(channel), 22, 9, (u, v, out) => { out.copy(place(u * 2 - 1, v, d)); }, (p) => blend(skin, k.skinAt(p), 0.6), at0.n.clone().multiplyScalar(g));
  k.cord('vein', [-0.1, 0.2, 0.5, 0.8, 0.95].map((v) => place(0, Math.max(0, v), 0.0026).addScaledVector(y, v < 0 ? v * len : 0)), [0.0026, 0.002], undefined, { cols: 5 });
  for (const v of [0.22, 0.44, 0.66]) for (const g of [1, -1]) k.cord('vein', [place(0, v, 0.0022), place(g * 0.4, v + 0.09, 0.0024), place(g * 0.76, v + 0.15, 0.002)], 0.0013, undefined, { cols: 4 });
}
const blend = (a: Skin, b: Skin, t: number): Skin => { const o = a.slice(); for (let i = 0; i < o.length; i++) o[i] = lerp(a[i], b[i], t); return o; };
/** An acorn that stands along the y axis of a matrix, its point up: 1 unit from its foot to its point. */
function acorn(k: Kit, m: Matrix4, skin: Skin, stalk = true): void {
  turned(k, 'nut', [[0.0005, 0.1], [0.36, 0.12], [0.42, 0.3], [0.43, 0.5], [0.38, 0.72], [0.26, 0.89], [0.1, 0.97], [0.045, 1.0], [0.0005, 1.05]], m, skin, 22);
  scales(k, m, [[0.44, 0.34], [0.49, 0.28], [0.5, 0.18], [0.44, 0.07], [0.3, 0.0], [0.12, -0.03], [0.0005, -0.035]], 4, 11, skin, 0.16);
  if (stalk) k.cord('cap', [[0, -0.02, 0], [0.02, -0.12, 0], [0.07, -0.22, 0.02]].map((p) => new Vector3(...(p as V3)).applyMatrix4(m)), 0.055 * m.getMaxScaleOnAxis(), skin, { cols: 6 });
}
/** The cup of an acorn: a bowl by its outline from the rim to the stalk, with rows of scales that lap over each other towards the rim. */
function scales(k: Kit, m: Matrix4, line: [number, number][], rows: number, round: number, skin: Skin, size: number): void {
  const c = curve(line.map(([r, y]) => new Vector3(r, y, 0))), S = m.getMaxScaleOnAxis(), most = Math.max(...line.map((p) => p[0]));
  turned(k, 'cap', line, m, skin, 28);
  for (let i = rows; i >= 1; i--) {
    const f = lerp(0.12, 0.88, i / rows), p = c(f), d = c(f - 0.04).sub(c(f + 0.04)).normalize(), n = Math.max(5, Math.round(round * Math.pow(p.x / most, 0.8)));
    for (let j = 0; j < n; j++) { const a = ((j + 0.5 * (i % 2)) / n) * TAU, C = Math.cos(a), N = Math.sin(a), out = new Vector3(-d.y * C, d.x, -d.y * N); if (out.x * C + out.z * N < 0) out.negate(); k.lock(new Vector3(p.x * C, p.y, p.x * N).applyMatrix4(m), new Vector3(d.x * C, d.y, d.x * N).addScaledVector(out, 0.16).transformDirection(m), { len: size * 1.4 * S, wide: size * 1.02 * S * (0.5 + 0.5 * (p.x / most)), thick: 0.3, belly: 0.55, points: 4, flat: out.clone().transformDirection(m), skin, sink: 'scale' }); }
  }
}
const ACORN = { nut: { kind: 'plastic', color: '#b9742f' }, cap: { kind: 'felt', color: '#6a4728' }, scale: { kind: 'leather', color: '#a87a48' } } as const;
const WEAR: WearDef[] = [
  {
    id: 'squirrel-acorncap', label: 'Acorn cap', about: 'What is left of last year\'s dinner, worn at a slant with the leaf still on.', slot: 'head', for: KIN,
    channels: { cap: ACORN.cap, scale: ACORN.scale, leaf: { kind: 'cloth', color: '#c97a2c' }, vein: { kind: 'cloth', color: '#7d4417' }, thread: { kind: 'braid', color: '#5c4a32' } },
    build(k) {
      const { hs, h } = notes(k.traits), m = crownAt(k, 0.043, 0.0745, 8, 10), s = k.on('Head'), at = (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(m);
      mop(k);
      turned(k, 'cap', [[0.034, 0.004], [0.036, -0.003], [0.041, -0.005], [0.045, -0.002], [0.0455, 0.003]], m, s, 34);
      scales(k, m, [[0.0455, 0.002], [0.0455, 0.011], [0.0415, 0.0225], [0.033, 0.033], [0.02, 0.0395], [0.007, 0.042], [0.0005, 0.0425]], 5, 15, s, 0.0135);
      k.cord('cap', [at(0, 0.04, 0), at(-0.002, 0.05, -0.002), at(-0.007, 0.06, -0.005), at(-0.015, 0.067, -0.007)], [0.0034 * hs, 0.0034 * hs], s, { cols: 7 });
      k.bead('scale', at(-0.0162, 0.0678, -0.0072), 0.0046 * hs, s, { rows: 6, cols: 8 });
      // a leaf at the stalk
      const root = at(0.001, 0.043, 0), d = new Vector3(0.75, 0.42, -0.4).transformDirection(m), up = new Vector3(-0.35, 0.9, 0.1).transformDirection(m), x = new Vector3().crossVectors(d, up).normalize(), L = 0.052 * hs, put = (a: number, v: number, l = 0) => root.clone().addScaledVector(d, L * v).addScaledVector(x, a * 0.016 * hs * Math.pow(Math.sin(Math.PI * Math.min(0.98, 0.05 + 0.93 * v)), 0.7) * (0.8 + 0.22 * Math.cos((v * 3.2 + 0.45) * TAU))).addScaledVector(up, 0.012 * hs * Math.sin(v * 2.6) + 0.004 * hs * a * a + l);
      for (const g of [1, -1]) sheet(k.sink('leaf'), 16, 7, (u, v, out) => { out.copy(put(u * 2 - 1, v, g * 0.0009 * hs)); }, () => s, up.clone().multiplyScalar(g));
      k.cord('vein', [0, 0.3, 0.6, 0.93].map((v) => put(0, v, 0.0012 * hs)), 0.0013 * hs, s, { cols: 5 });
      for (const v of [0.25, 0.48, 0.7]) for (const g of [1, -1]) k.cord('vein', [put(0, v, 0.001 * hs), put(0.7 * g, v + 0.12, 0.001 * hs)], 0.0008 * hs, s, { cols: 4 });
      k.strap('thread', h(0, 0.03, 0.044), [0, 0.1, 1], { wide: 0.0055 * hs, thick: 0.0025 * hs, off: 0.001, limbs: true, skin: () => s });
    },
  },
  {
    id: 'squirrel-hardhat', label: 'Hard hat', about: 'Yellow, with a lamp. Nobody sets foot on the dam without one.', slot: 'head', for: KIN,
    channels: { shell: { kind: 'plastic', color: '#f0b722' }, band: { kind: 'leather', color: '#4a4540' }, metal: { kind: 'metal', color: '#b4bac0' }, lamp: { kind: 'glow', color: '#fff3c0' }, mark: { kind: 'plastic', color: '#d9502f' } },
    build(k) {
      const { hs, h } = notes(k.traits), m = crownAt(k, 0.042, 0.0745, 7, 0), s = k.on('Head'), warp = (p: Vector3) => { const r = Math.hypot(p.x, p.z), over = Math.max(0, r - 0.0455); p.z *= 1.04; if (over > 0) { const f = p.z / r; p.multiplyScalar(1); p.z += over * (f > 0 ? 1.5 * f * f : 0.55); p.y -= over * (0.16 + 0.35 * Math.max(0, f)); } }, at = (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(m), dome: [number, number][] = [[0.0455, 0.004], [0.0452, 0.016], [0.0415, 0.03], [0.033, 0.041], [0.019, 0.0475], [0.0005, 0.0495]];
      mop(k);
      turned(k, 'shell', [[0.041, -0.001], [0.0535, -0.0018], [0.0562, -0.0002], [0.0545, 0.0022], [0.047, 0.0026], ...dome], m, s, 40, warp);
      turned(k, 'band', [[0.0462, 0.0028], [0.0472, 0.004], [0.0468, 0.0092], [0.0455, 0.0098]], m, s, 34, (p) => { p.z *= 1.04; });
      // three ribs from the brow over to the nape
      const c = curve(dome.map(([r, y]) => new Vector3(r, y, 0)));
      for (const x of [-0.015, 0, 0.015]) sweep(k.sink('shell'), Array.from({ length: 25 }, (_, i) => { const f = -1 + i / 12, p = c(lerp(0.16, 1, 1 - Math.abs(f))), z = Math.sign(f) * Math.sqrt(Math.max(0, p.x * p.x - x * x * (p.x / 0.0455) ** 2)); return at(x * Math.min(1, 0.4 + p.x / 0.05), p.y + 0.0006 - (p.x < 0.02 ? 0.2 * x * x / 0.02 : 0), z * 1.04); }), () => [(x ? 0.0032 : 0.0046) * hs, 0.0024 * hs], s, { cols: 6, caps: true, up: new Vector3(1, 0, 0) });
      // the lamp on its bracket, and a red square on the side, for whoever is in charge
      const l = m.clone().multiply(new Matrix4().makeTranslation(0, 0.0225, 0.0455)).multiply(new Matrix4().makeRotationX(82 * D));
      turned(k, 'metal', [[0.0005, -0.004], [0.0105, -0.004], [0.0118, 0.002], [0.0128, 0.0085], [0.0142, 0.0105], [0.013, 0.0125], [0.0112, 0.011]], l, s, 22);
      turned(k, 'lamp', [[0.0114, 0.0105], [0.008, 0.0128], [0.0005, 0.0138]], l, s, 18);
      for (const g of [1, -1]) { const e = at(g * 0.0455, 0.016, 0.002), n = new Vector3(g, 0.18, 0).transformDirection(m), y = new Vector3(0, 1, 0).transformDirection(m), z = new Vector3(0, 0, 1).transformDirection(m); sheet(k.sink('mark'), 1, 4, (u, v, out) => { const a = u * TAU + Math.PI / 4; out.copy(e).addScaledVector(n, 0.0012 * hs).addScaledVector(z, Math.cos(a) * 0.0088 * hs * v).addScaledVector(y, Math.sin(a) * 0.0088 * hs * v); }, () => s, n, true); }
      k.strap('band', h(0, 0.03, 0.044), [0, 0.1, 1], { wide: 0.0078 * hs, thick: 0.0028 * hs, off: 0.001, limbs: true, skin: () => s });
    },
  },
  {
    id: 'squirrel-goggles', label: 'Flyer\'s goggles', about: 'Brass, glass and leather. The tears are from the wind, it says.', slot: 'face', for: KIN,
    channels: { brass: { kind: 'metal', color: '#cf9c3f' }, pad: { kind: 'leather', color: '#6b4128' }, strap: { kind: 'leather', color: '#8a5531' }, glass: { kind: 'glass', color: '#7fb0bd', opacity: 0.1 }, thread: { kind: 'cloth', color: '#ecd5a0' } },
    build(k) {
      const { hs, h, eye } = notes(k.traits), s = k.on('Head'), r = 0.0185 * k.b('eyes') * hs, q = (x: number, y: number, z: number) => k.flesh.onto(h(x, y, z));
      k.sides((g) => {
        const n = new Vector3(g, 0.2, 0.66).normalize(), z = new Vector3(0, 1, 0).addScaledVector(n, -n.y).normalize(), x = new Vector3().crossVectors(n, z), c = new Vector3(eye[0] * g, eye[1], eye[2]), m = new Matrix4().makeBasis(x, n, z).setPosition(c).scale(new Vector3(r, r, r)), on = (a: number, R: number, l: number) => new Vector3(Math.cos(a) * R, l, Math.sin(a) * R).applyMatrix4(m);
        turned(k, 'pad', [[1.02, -0.3], [1.5, -0.32], [1.58, 0.1], [1.46, 0.62], [1.2, 0.72]], m, s, 28);
        turned(k, 'brass', [[1.16, 0.62], [1.42, 0.6], [1.52, 0.72], [1.5, 0.98], [1.36, 1.1], [1.2, 1.06], [1.14, 0.9]], m, s, 30);
        turned(k, 'glass', [[1.2, 1.0], [0.8, 1.16], [0.4, 1.25], [0.0005, 1.28]], m, s, 24);
        for (let i = 0; i < 6; i++) k.bead('brass', on((i / 6) * TAU + 0.3, 1.5, 0.86), 0.1 * r, s, { rows: 5, cols: 7 });
        // the strap, back over the cheek and under the ear to the nape
        const from = on(g > 0 ? 0.12 : Math.PI - 0.12, 1.5, 0.1), pts = [q(0.056 * g, 0.04, 0.04), q(0.054 * g, 0.035, 0.014), q(0.046 * g, 0.045, -0.02), q(0.028 * g, 0.06, -0.044), q(0, 0.066, -0.052)], line = curve([from, ...pts.map((e) => e.p.clone().addScaledVector(e.n, 0.0035))]), N = 22, edge: Edge[] = Array.from({ length: N }, (_, i) => { const p = line(i / (N - 1)), e = k.flesh.onto(p); return { p: i > 2 ? e.p.addScaledVector(e.n, 0.0035 + 0.3 * 0.012 * k.b('fur')) : p, n: i > 2 ? e.n : n.clone().lerp(e.n, 0.5).normalize(), skin: s }; });
        tape(k, 'strap', edge, 0.0072 * hs, 0.0024 * hs);
        k.press(edge.map((e) => e.p), 0.02);
        for (const o of [1, -1]) stitches(k, 'thread', edge.slice(3).map((e, i, all) => { const d = (all[i + 1] ?? e).p.clone().sub((all[i - 1] ?? e).p).normalize(), w = new Vector3().crossVectors(d, e.n).normalize(); return { ...e, p: e.p.clone().addScaledVector(w, o * 0.0052 * hs).addScaledVector(e.n, 0.0026 * hs) }; }), 0.0008 * hs, 2);
        if (g > 0) { const e = edge[7]; buckle(k, 'brass', { p: e.p.clone().addScaledVector(e.n, 0.003 * hs), n: e.n }, 0.017 * hs, edge[8].p.clone().sub(edge[6].p), s); }
      });
      // the bridge over the nose
      const mid = k.flesh.hit(h(0, 0.03, 0.09), [0, 1, 0.25], 1)!, side = (g: number) => { const n = new Vector3(g, 0.2, 0.66).normalize(); return new Vector3(eye[0] * g, eye[1], eye[2]).addScaledVector(n, 0.55 * r).add(new Vector3(-g * 1.12 * r, 0.12 * r, 0.8 * r)); };
      k.cord('brass', [side(1), mid.clone().add(new Vector3(0, 0.0045 * hs, 0)), side(-1)], 0.0032 * hs, s, { cols: 8 });
    },
  },
  {
    id: 'squirrel-acorn', label: 'Acorn', about: 'Not for eating now. For later, once it remembers where it has put it.', slot: 'face', for: KIN,
    channels: { ...ACORN },
    build(k) {
      const { hs, h, tip } = notes(k.traits), S = 0.05 * hs, m = new Matrix4().makeTranslation(...h(0.004, -0.046, tip + 0.03)).multiply(new Matrix4().makeRotationX(-52 * D)).multiply(new Matrix4().makeRotationZ(8 * D)).scale(new Vector3(S, S, S));
      acorn(k, m, k.on('Head'));
    },
  },
  {
    id: 'squirrel-leafcloak', label: 'Cloak of leaves', about: 'Oak leaves laid like slates, tied with a vine. New every autumn.', slot: 'back', for: KIN,
    channels: { gold: { kind: 'cloth', color: '#d59a34' }, green: { kind: 'cloth', color: '#7d9142' }, red: { kind: 'cloth', color: '#b5522b' }, vein: { kind: 'cloth', color: '#5f3a1b' }, vine: { kind: 'braid', color: '#5d6b35' }, ...ACORN },
    build(k) {
      const t = tailor(k), [lz, bz, cz] = ['Loin', 'Body', 'Chest'].map((n) => k.j(n)[2]), w = Math.sqrt(k.b('bulk')), fat = 0.8 * t.fat, a = k.need('neck'), long = (bz - lz) * 1.32;
      // from the loin forward, every row over the one behind it
      const rows: [number, number[], number, number][] = [[lerp(lz, bz, 0.66), [-76, -38, 0, 38, 76], 1, 1.15], [lerp(bz, cz, 0.22), [-94, -57, -19, 19, 57, 94], 0.96, 1.15], [lerp(bz, cz, 0.72), [-78, -39, 0, 39, 78], 0.9, 1.12], [lerp(bz, cz, 1.22), [-58, -19, 19, 58], 0.8, 1.02]], hue = ['gold', 'red', 'green', 'gold', 'red', 'green', 'red'];
      const under: Vector3[] = [];
      rows.forEach(([z, degs, l, wd], r) => degs.forEach((g, i) => { const p = t.side(z, g), sway = 0.18 * Math.sin(i * 2.4 + r * 1.7); under.push(...[0, 0.25, 0.5, 0.75].map((v) => p.clone().add(new Vector3(0, 0, -v * long * l)))); leaf(k, hue[(i * 3 + r * 2) % hue.length], p, new Vector3(Math.sin(g * D) * 0.34 + sway, -0.22 * Math.abs(Math.sin(g * D)), -1), long * l, 0.05 * w * wd, 0.006 + fat + 0.0036 * r + 0.0018 * (i % 2), 0.013); }));
      k.press(under.map((p) => k.flesh.onto(p).p), 0.034);
      // a vine twisted round the neck, and an acorn on it
      const ring = k.ring(a.at.clone().addScaledVector(a.ahead, -0.016), a.ahead, 30, 0.009 + fat, false);
      for (const f of [0, Math.PI]) sweep(k.sink('vine'), Array.from({ length: 90 }, (_, i) => { const q = i / 3, e = ring[Math.floor(q) % 30], n = ring[(Math.floor(q) + 1) % 30], b = i * 0.56 + f; return e.p.clone().lerp(n.p, q % 1).addScaledVector(e.n, 0.0042 * Math.cos(b)).addScaledVector(a.ahead, 0.0042 * Math.sin(b)); }), 0.0046, (p) => k.skinAt(p), { closed: true, cols: 6 });
      k.press(ring.map((q) => q.p), 0.024);
      const low = ring[15], s = k.skinAt(low.p), S = 0.044, m = new Matrix4().makeTranslation(low.p.x, low.p.y + 0.002, low.p.z + 0.011).multiply(new Matrix4().makeRotationX(196 * D)).scale(new Vector3(S, S, S));
      acorn(k, m, s, false);
      for (const g of [1, -1]) k.lock(low.p.clone().add(new Vector3(0, 0.004, 0.01)), [g, 0.16, 0.25], { len: 0.042, wide: 0.0125, thick: 0.2, droop: 0.3, belly: 0.5, flat: [0, 0.2, 1], skin: s, sink: 'green' });
    },
  },
  {
    id: 'squirrel-toolbelt', label: 'Tool belt', about: 'Hammer, pencil, folding rule, nails. What the teeth cannot do, this does.', slot: 'body', for: KIN,
    channels: { belt: { kind: 'leather', color: '#8a5a34' }, pouch: { kind: 'leather', color: '#b07a45' }, metal: { kind: 'metal', color: '#b9bfc5' }, wood: { kind: 'leather', color: '#d9b178' }, thread: { kind: 'cloth', color: '#f2dfae' }, red: { kind: 'plastic', color: '#c6402f' }, yellow: { kind: 'plastic', color: '#f0c23a' }, dark: { kind: 'rubber', color: '#3a332e' } },
    build(k) {
      const g = k.need('girth'), z0 = lerp(k.j('LeftShin')[2] + 0.05, g.at.z, 0.55), c = new Vector3(0, g.at.y + 0.002, z0), S = clamp(0.35 + 0.65 * k.b('bulk'), 0.85, 1.4), q = k.strap('belt', c, [0, 0.12, 1], { wide: 0.024 * S, thick: 0.006, off: 0.003, cols: 36 }), n = q.length, at = (deg: number) => { const f = (((deg + 360) % 360) / 360) * n, a = q[Math.floor(f) % n], b = q[(Math.floor(f) + 1) % n]; return { p: a.p.clone().lerp(b.p, f % 1), n: a.n.clone().lerp(b.n, f % 1).normalize() }; };
      for (const e of [1, -1]) stitches(k, 'thread', q.map((p) => ({ p: p.p.clone().add(new Vector3(0, 0, e * 0.0095 * S)), n: p.n, skin: k.trunkAt(p.p) })), 0.001 * S, 2);
      const b = at(32);
      buckle(k, 'metal', b, 0.03 * S, new Vector3(0, 0, 1).cross(b.n), k.trunkAt(b.p));
      // on its left the pouch, with a pencil, a folding rule and the nails that stick out
      const L = at(74), sL = k.trunkAt(L.p), y = new Vector3(0, 1, 0).addScaledVector(L.n, -L.n.y).normalize(), z = new Vector3().crossVectors(L.n, y).normalize(), on = (a: number, v: number, l: number) => L.p.clone().addScaledVector(z, a * S).addScaledVector(y, v * S).addScaledVector(L.n, l * S), mL = new Matrix4().makeBasis(z, y, L.n.clone().negate()).setPosition(L.p);
      if (mL.determinant() < 0) mL.makeBasis(z.clone().negate(), y, L.n.clone().negate()).setPosition(L.p);
      const bag = new Matrix4().copy(mL).multiply(new Matrix4().makeTranslation(0, -0.017 * S, -0.0135 * S)), lathe: [number, number][] = [[0.0005, -0.031], [0.75, -0.03], [0.96, -0.022], [1, -0.006], [0.98, 0.014], [0.95, 0.025], [0.88, 0.0255], [0.84, 0.016], [0.0005, 0.012]];
      turned(k, 'pouch', lathe.map(([r, v]) => [r * 0.034 * S, v * S]), bag, sL, 28, (p) => { const a = Math.atan2(p.z, p.x), r = Math.hypot(p.x, p.z), e = Math.pow(Math.pow(Math.abs(Math.cos(a)), 5) + Math.pow(Math.abs(Math.sin(a)), 5), -0.2); p.x = Math.cos(a) * r * e; p.z = Math.sin(a) * r * e * 0.36; });
      k.cord('belt', Array.from({ length: 19 }, (_, i) => { const a = (i / 18) * TAU, e = boxed(5)(a); return new Vector3(Math.cos(a) * e * 0.0328 * S, 0.025 * S, Math.sin(a) * e * 0.0118 * S).applyMatrix4(bag); }), 0.0022 * S, sL, { cols: 6 });
      stitches(k, 'thread', Array.from({ length: 23 }, (_, i) => { const a = Math.PI + (i / 22) * Math.PI, e = boxed(4)(a); return { p: on(Math.cos(a) * e * 0.028, -0.01 + Math.sin(a) * e * 0.031, 0.0262), n: L.n, skin: sL }; }), 0.001 * S, 2);
      const tilted = (a: number, lean: number, l: number, v: number) => on(a + lean * v, v, l);
      k.cord('yellow', [-0.01, 0.02, 0.043].map((v) => tilted(-0.019, -0.12, 0.012, v)), 0.0036 * S, sL, { cols: 6 });
      k.spike('wood', [tilted(-0.019, -0.12, 0.012, 0.043), tilted(-0.019, -0.12, 0.012, 0.05), tilted(-0.019, -0.12, 0.012, 0.056)], 0.0036 * S, sL, { steps: 4, cols: 6 });
      k.bead('dark', tilted(-0.019, -0.12, 0.012, 0.0555), 0.0014 * S, sL, { rows: 4, cols: 6 });
      for (const [a, tip, high] of [[0.001, 4, 0.03], [0.0105, 9, 0.0245]]) box(k.sink('yellow'), new Matrix4().copy(mL).multiply(new Matrix4().makeTranslation(-a * S, high * 0.5 * S, -0.012 * S)).multiply(new Matrix4().makeRotationZ(tip * D)), [0.0085 * S, (high + 0.026) * S, 0.0042 * S], sL);
      for (let i = 0; i < 4; i++) dot(k, 'dark', on(0.0005 + 0.0015 * (i % 2), 0.015 + i * 0.0062, 0.0146), L.n, [0.0026 * S, 0.0005 * S], sL);
      for (const [a, v] of [[0.021, 0.021], [0.026, 0.017], [0.0175, 0.018]]) { k.cord('metal', [on(a, 0, 0.011), on(a + 0.001, v * 0.5, 0.012), on(a + 0.002, v, 0.013)], 0.0011 * S, sL, { cols: 5 }); k.bead('metal', on(a + 0.002, v, 0.013), [0.003 * S, 0.001 * S, 0.003 * S], sL, { rows: 4, cols: 7 }); }
      // on its right the hammer in its loop
      const R = at(-72), sR = k.trunkAt(R.p), Y = new Vector3(0, 1, 0).addScaledVector(R.n, -R.n.y).normalize(), Z = new Vector3().crossVectors(R.n, Y).normalize(), P = (a: number, v: number, l: number) => R.p.clone().addScaledVector(Z, a * S).addScaledVector(Y, v * S).addScaledVector(R.n, l * S), slant = 0.16;
      k.cord('wood', [0.03, 0.005, -0.025, -0.05].map((v) => P(v * slant, v, 0.0105)), 0.0048 * S, sR, { cols: 8 });
      k.cord('red', [-0.026, -0.04, -0.058].map((v) => P(v * slant, v, 0.0105)), 0.0064 * S, sR, { cols: 8 });
      k.cord('belt', [[-0.012, 0.007, 0.0005], [-0.009, 0.008, 0.013], [0, 0.0085, 0.0185], [0.011, 0.008, 0.013], [0.014, 0.007, 0.0005]].map(([a, v, l]) => P(a, v, l)), [0.0062 * S, 0.002 * S], sR, { cols: 6, up: Y });
      const hd = P(0.034 * slant, 0.034, 0.0105), h1 = (a: number, v = 0) => hd.clone().addScaledVector(Z, a * S).addScaledVector(Y, v * S);
      k.cord('metal', [h1(-0.012), h1(0), h1(0.014)], 0.0072 * S, sR, { cols: 9 });
      k.cord('metal', [h1(0.014), h1(0.017), h1(0.0215)], 0.0092 * S, sR, { cols: 10 });
      for (const e of [1, -1]) k.spike('metal', [h1(-0.01).addScaledVector(R.n, e * 0.0035 * S), h1(-0.021, -0.001).addScaledVector(R.n, e * 0.005 * S), h1(-0.031, -0.0075).addScaledVector(R.n, e * 0.006 * S)], 0.0048 * S, sR, { steps: 5, cols: 7, tip: 0.35 });
      k.press([L, R].flatMap((e) => [-0.03, 0, 0.03].flatMap((a) => [0.02, -0.02, -0.05].map((v) => e.p.clone().add(new Vector3(0, v * S, a * S))))), 0.03);
    },
  },
];

registerSpecies({
  id: 'squirrel',
  label: 'Squirrel',
  about: 'A tail with somebody very busy at the other end of it.',
  group: 'forest',
  plan: 'quadruped',
  scale: 0.3,
  sliders: RODENT_SLIDERS,
  options: { tail: { label: 'Tail', values: ['plume', 'brush', 'short', 'flat', 'paddle'] }, ears: { label: 'Ears', values: ['upright', 'small'] }, tufts: { label: 'Ear tufts', values: ['no', 'yes'] }, sail: { label: 'Gliding skin', values: ['no', 'yes'] }, toes: { label: 'Toes', values: ['free', 'webbed'] } },
  patterns: ['red', 'grey', 'plain', 'striped', 'grizzled', 'sandy', 'flyer', 'beaver'],
  colors: { coat: '#b0562a', dark: '#4a2a1c', light: '#f7ecdb', rust: '#cf7a3c', skin: '#a8705c', tail: '#4b4442', eyes: '#17100e', pupil: '#0d0a0a', nose: '#7a4a42', earIn: '#cf9a84', teeth: '#e8bc66', claws: '#3a2c26', mouth: '#a14a50', lips: '#6a3a34', rim: '#2e1c16' },
  breeds: {
    red: { label: 'Red squirrel', about: 'Fox red over white, with tufts on its ears and more tail than squirrel.', body: { muzzle: 0.6, blunt: 0.32, head: 1.04, cheeks: 1.12 }, options: { tufts: 'yes' } },
    grey: { label: 'Grey squirrel', about: 'Bigger, silver grey, and first at every feeder.', size: 1.22, body: { bulk: 1.14, ears: 0.8, head: 0.98, muzzle: 0.85, blunt: 0.35, cheeks: 1.12, bush: 1.08, fur: 0.55 }, pattern: 'grey', colors: { coat: '#8f8c88', dark: '#4b4645', light: '#f3f0ea', rust: '#a87a4e', skin: '#8d6a5c', earIn: '#b89484', nose: '#5b413c' } },
    black: { label: 'Black squirrel', about: 'Coal black from its nose to the end of its plume.', size: 1.18, body: { bulk: 1.05, ears: 0.9, trunk: 1.04, muzzle: 0.75, blunt: 0.34, cheeks: 1.1 }, pattern: 'plain', colors: { coat: '#39343a', dark: '#1b181c', light: '#6a6168', rust: '#4a4046', skin: '#4a3c3a', nose: '#2e2524', earIn: '#6b544f', rim: '#100d0f', eyes: '#0d0a0a' } },
    white: { label: 'White squirrel', about: 'One in a hundred thousand, and the whole park knows it.', size: 1.15, body: { bulk: 1.02, bush: 1.1, head: 1.03, muzzle: 0.62, blunt: 0.32, cheeks: 1.12 }, options: { tufts: 'yes' }, pattern: 'plain', colors: { coat: '#f4f1ea', dark: '#c9beb2', light: '#fffefa', skin: '#e2a698', nose: '#d58f86', earIn: '#efbcb0', claws: '#c2a390', lips: '#9a5a58', rim: '#8a6a64' } },
    chipmunk: { label: 'Chipmunk', about: 'Stripes from its nose to its tail, and a week\'s shopping in its cheeks.', size: 0.56, body: { head: 1.12, cheeks: 1.45, ears: 0.62, legs: 0.94, trunk: 0.94, bulk: 1.08, eyes: 1.08, muzzle: 0.9, bush: 1.05, fur: 0.3 }, options: { tail: 'brush', ears: 'small' }, pattern: 'striped', colors: { coat: '#b3743c', dark: '#33231b', light: '#f8edd8', rust: '#c97f38', skin: '#c99482', earIn: '#c79a82' }, manner: { tempo: 1.35 } },
    marmot: { label: 'Marmot', about: 'A cushion with chisels, who stands guard over a whole hillside and whistles.', size: 2.3, body: { bulk: 1.45, legs: 0.9, trunk: 1.06, head: 0.94, muzzle: 1.0, blunt: 0.95, cheeks: 1.25, ears: 0.44, eyes: 0.76, feet: 0.9, haunch: 0.95, fur: 1.0, teeth: 1.3, tail: 0.95, bush: 1.35 }, options: { tail: 'short', ears: 'small' }, pattern: 'grizzled', colors: { coat: '#93714e', dark: '#3f3029', light: '#d9c39c', rust: '#bd8442', skin: '#4d3c34', nose: '#2f2522', earIn: '#7a5a46' }, manner: { tempo: 0.8, tail: 0 } },
    prairie: { label: 'Prairie dog', about: 'Sand coloured, upright, and always at its own front door.', size: 1.45, body: { bulk: 1.24, legs: 0.86, trunk: 1.08, head: 0.98, muzzle: 0.8, blunt: 0.7, cheeks: 1.2, ears: 0.38, eyes: 0.96, feet: 0.84, haunch: 0.92, fur: 0.4, tail: 0.72, bush: 0.85 }, options: { tail: 'short', ears: 'small' }, pattern: 'sandy', colors: { coat: '#c99a5f', dark: '#4a3526', light: '#f4e4c4', rust: '#b9793e', skin: '#8a6350', nose: '#3a2a26', earIn: '#a87a5c' }, manner: { tempo: 1.05, tail: 0 } },
    flyer: { label: 'Flying squirrel', about: 'All eyes, with a skin from wrist to ankle that turns it into a kite.', size: 0.68, body: { eyes: 1.38, head: 1.06, muzzle: 0.5, ears: 0.8, bulk: 0.92, legs: 1.14, hands: 1.1, bush: 1.05, fur: 0.5 }, options: { tail: 'flat', sail: 'yes' }, pattern: 'flyer', colors: { coat: '#a08d76', dark: '#4d4037', light: '#f8f1e4', rust: '#b59468', skin: '#c99a8c', nose: '#c08478', earIn: '#d3ab9a', eyes: '#120d0c' }, manner: { tempo: 1.25, tail: 0 } },
    beaver: { label: 'Beaver', about: 'Builder of dams: orange teeth, webbed feet and a tail like an oar.', size: 3.5, body: { bulk: 1.5, legs: 0.84, trunk: 1.14, head: 0.98, muzzle: 1.1, blunt: 1.1, cheeks: 1.15, ears: 0.42, eyes: 0.62, hands: 1.05, feet: 1.45, haunch: 1.0, fur: 0.85, teeth: 2 }, options: { tail: 'paddle', ears: 'small', toes: 'webbed' }, pattern: 'beaver', colors: { coat: '#74492c', dark: '#35211a', light: '#a87a4e', rust: '#9a6236', skin: '#4a3a36', tail: '#5a514e', nose: '#2a201e', earIn: '#5a3c30', teeth: '#e88a2a', claws: '#2a211e' }, manner: { tempo: 0.72, tail: 0 } },
  },
  lidShut: 100,
  manner: { neck: 0, head: 0, tail: 0, tailRun: 0, wag: 3, wagRate: 0.4, graze: 40, bend: 60, tempo: 1.2 },
  jawOpen: 7,
  gaits: RODENT_GAITS,
  clips: rodentClips(CLIPS),
  channels: { ...RODENT_CHANNELS },
  wear: WEAR,
  skeleton: (t) => rodentSkeleton(t, SQUIRREL),
  flesh: (k) => rodentFlesh(k, SQUIRREL),
  paint,
  parts,
  fine: (_x, y, z, k) => (z > k.j('Head')[2] - 0.02 && y > k.j('Head')[1] - 0.07 ? 2.2 : 1),
});
