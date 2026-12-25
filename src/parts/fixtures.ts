import { Vector3 } from 'three';
import { sweep } from '../core/builder';
import { clamp, DEG, lerp, smoothstep, TAU } from '../core/math';
import { ball, facing, lathe, sheet, xf } from '../core/prims';
import type { FlexoidConfig } from '../config';
import { Ctx, registerPart } from './types';
import { BACK, band, creases, finer, FRONT, INK, LAYER, legCover, near, patch, piping, ridge, rivets, seat, seatCover, skinAt, skirt, SkirtOpts, spread, strokes, topEase, topLayer, torsoEase, trouserLegs, underBriefs, underBriefsCovers } from './util';
import { armCover, bodice, bodyLines, bustLines, collarTrim, edging, Fit, fitted, fittedSleeves, Line, strapLine, torsoCover } from './tops';
import { button, buttonRow, noseClear } from './modern';
import { bandFrame, dome, gapOf, lineOf } from './hats';
import { topGap } from './capes';
import { on } from './gear';
import { baldric, ribbon, slung, torsoSkin } from './back';
import { hairOffsetAt, onHead, fromFront, near as hnear } from './hair';
import { legLines, outer, tailoring } from './bottoms';
import { peak } from './everyday';
import { restingHood } from './homelands';
import * as G from './glasses';
import { filed } from './worlds';

/**
 * What is worn to win something: whites for the court, a cap with a flap over one ear, the pads that make a wardrobe of a
 * man on ice and on grass, a board on the back, a velvet hat, a cage of wire for the face, rubber up to the chest and a cap
 * that keeps the water out for two lengths. Every badge is a plain shape, every club nobody's.
 */

const Y = new Vector3(0, 1, 0), X = new Vector3(1, 0, 0);

/** A hard shell round the whole head: how far out it lies from each point of the skull, `pad` metres (of head) thick at its poles. */
export function eggShell(c: Ctx, pad = 0.034): (th: number, t: number) => number {
  const hs = c.d.hs, head = c.t.head, p = new Vector3(), n = new Vector3(), top = onHead(c, 1, 0, 0).p, chin = onHead(c, 0, 0, 0).p, fr = onHead(c, head.m('brow'), FRONT, 0).p, bk = onHead(c, head.m('brow'), BACK, 0).p, lf = onHead(c, head.m('ears') + 0.1, 0, 0).p;
  const ctr = new Vector3(0, (top.y + chin.y) / 2 + 0.004 * hs, (fr.z + bk.z) / 2 + 0.004 * hs), R = new Vector3(Math.abs(lf.x) + pad * hs, (top.y - chin.y) / 2 + (pad - 0.004) * hs, (fr.z - bk.z) / 2 + (pad + 0.002) * hs);
  return (th, t) => {
    head.surf(t, th, p, n);
    const px = (p.x - ctr.x) / R.x, py = (p.y - ctr.y) / R.y, pz = (p.z - ctr.z) / R.z, nx = n.x / R.x, ny = n.y / R.y, nz = n.z / R.z, a = nx * nx + ny * ny + nz * nz, b = 2 * (px * nx + py * ny + pz * nz), q = b * b - 4 * a * (px * px + py * py + pz * pz - 1);
    return clamp(q > 0 ? (-b + Math.sqrt(q)) / (2 * a) : 0, 0.01 * hs, 0.075 * hs);
  };
}
/** A point on that shell, `out` metres (of head) proud of it. */
const shellAt = (c: Ctx, S: (th: number, t: number) => number, t: number, th: number, out = 0): Vector3 => { const o = onHead(c, t, th, 0); return o.p.addScaledVector(o.n, S(th, t) + out * c.d.hs); };

/** A sock from `from` down to the ankle with rings of another colour. */
function sock(c: Ctx, side: 'L' | 'R', ch: string, ring: string, from: number, S: number, rings: [number, number][]): void {
  const tube = c.tube('leg', side), leg = c.t.legL, L = leg.length;
  c.loft(ch, tube, { from, to: leg.m('ankle', 0.012), offset: S, rows: 22 });
  for (const [a, b] of rings) c.loft(ring, tube, { from: from + a / L, to: from + b / L, steps: 2, cols: 22, tear: false, offset: S + 0.0012 });
}

registerPart({
  id: 'tennisdress',
  slot: 'top',
  ...filed('machine-modern europe | modern scifi'),
  label: 'Tennis dress',
  about: 'A white sleeveless dress with a dropped waist and a pleated skirt that ends well above the knee, a coloured stripe at the V of the neck and at the hip. All white, says the club, and means the soles of the shoes as well.',
  walks: ['townsfolk', 'gentry', 'performer'],
  frame: 'feminine',
  tags: ['skirted', 'lowneck', 'fitted'],
  channels: { main: { label: 'Cotton', color: '#f7f6f1', kind: 'knit' }, stripe: { label: 'Stripes', color: '#2c4f7c', kind: 'knit' }, ink: { ...INK, color: '#6f7680' } },
  build(c) {
    const t = c.t.torso, L = t.length, O = LAYER.top + 0.0006, fit: Fit = () => O, line = strapLine(c, 0.13, 0.1, 0.07, 1.0, 0.05), waist = t.m('belt', 0.012);
    underBriefs(c, 'main');
    bodice(c, 'main', waist, line, O);
    edging(c, 'stripe', line, O + 0.0008, 0.0032);
    bustLines(c, 'ink', fit); bodyLines(c, 'ink', fit, waist, { front: 0 });
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.d.hipY - (c.torn ? 0.1 : 0.17), offset: O + 0.0015, flare: 0.32, pleats: 26, pleatDepth: 0.011, sharp: true, cols: 130, rows: 8, clear: 0.02, crease: 0.01 };
    skirt(c, 'main', shape);
    skirt(c, 'stripe', { ...shape, range: [0.86, 0.93], extra: 0.0014, lip: 0 });
    for (const [a, b] of [[-0.004, 0.014], [0.021, 0.029]] as const) band(c, 'stripe', t, waist + a / L, waist + b / L, O + 0.0006, 0.0018);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('belt', 0.012), c.t.torso.m('chest', 0.0)), ...underBriefsCovers(c)],
});

registerPart({
  id: 'ballshirt',
  slot: 'top',
  ...filed('machine-modern americas eastasia | modern'),
  label: 'Buttoned ball shirt',
  about: 'A loose buttoned shirt with short wide sleeves over a long-sleeved undershirt, a line of piping round the neck and down both sides of the buttons, a number on the back: for a game that is mostly standing about in the sun, waiting, and then is not.',
  walks: ['townsfolk', 'performer', 'labourer'],
  tags: ['ease', 'sleeves'],
  channels: { main: { label: 'Flannel', color: '#eceae0' }, trim: { label: 'Piping & number', color: '#1f3a68' }, under: { label: 'Undershirt', color: '#1f3a68', kind: 'knit' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, O = LAYER.top + 0.003, ease = torsoEase(c, 0.45), fit: Fit = (th, tt) => O + ease(th, tt), neck: Line = (th) => t.m('neckBase', -0.012 - 0.052 * Math.max(0, 1 - Math.abs(th - FRONT) / 0.55)), hem = t.m('hips', 0.02);
    // the undershirt: a round neck and long arms
    c.loft('under', t, { from: t.m('collar', -0.06), to: t.m('neckBase', 0.008), rows: 8, cols: 40, tear: false, offset: LAYER.under + 0.0006 });
    const w = arm.m('wrist', -0.02), us = fitted(c, LAYER.under + 0.0006, { tight: 0.001, slack: 0.002 });
    fittedSleeves(c, 'under', w, us, { neck: () => t.m('neckBase', -0.02), lip: 0.003 });
    bodice(c, 'main', hem, neck, (_k, th, tt) => fit(th, tt));
    // the front: open edge, piping, buttons
    strokes(c, 'ink', t, (th, tt) => fit(th, tt) + 0.0004, [[hem, neck(FRONT), FRONT - 0.05, FRONT - 0.05]], { taper: false, width: 0.0014, n: 16 });
    for (const s of [1, -1]) piping(c, 'trim', t, (f) => { if (f < 0.55) return [lerp(hem + 0.004 / L, neck(FRONT + s * 0.13) - 0.003 / L, f / 0.55), FRONT + s * 0.13]; const th = FRONT + s * lerp(0.13, Math.PI, (f - 0.55) / 0.45); return [neck(th) - 0.004 / L, th]; }, (th, tt) => fit(th, tt) + 0.0004, 0.0042, 40, 5);
    buttonRow(c, 'main', hem + 0.03 / L, neck(FRONT) - 0.014 / L, c.ragged ? 4 : 6, FRONT, (th, tt) => fit(th, tt) + 0.002, 0.0056, 5);
    bodyLines(c, 'ink', fit, hem, { front: 0 });
    // a number on the back: a seven, as anybody would draw it
    const y0 = t.m('chest', -0.1), y1 = t.m('chest', 0.045), q = (u: number, v: number): [number, number] => [lerp(y0, y1, v), BACK - u * 0.3];
    if (!c.torn) piping(c, 'trim', t, (f) => { const k = f * 1.6; return k < 0.6 ? q(-0.62 + (k / 0.6) * 1.24, 1) : q(lerp(0.62, -0.14, k - 0.6), 1 - (k - 0.6)); }, (th, tt) => fit(th, tt) - 0.004, 0.0095, 26, 6);
    const end = arm.m('bicep', 0.045), sl = fitted(c, O, { tight: 0.006, slack: 0.008 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', neck, lip: 0.006 });
    c.sides((side) => band(c, 'trim', c.tube('arm', side), end - 0.018 / arm.length, end - 0.008 / arm.length, sl(0, end) + 0.0004, 0.0018));
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.02), c.t.torso.m('collar', -0.08)), ...armCover(c.t.armL.m('wrist', -0.02))],
});

/** Trousers that end in a band below the knee: `full` how baggy, then a sock. */
function kneeTrousers(c: Ctx, o: { main: string; band: string; full: number; end?: number }): { off: Fit; end: number; top: number } {
  const B = LAYER.bottom + 0.001, leg = c.t.legL, top = seat(c, o.main, B), end = o.end ?? leg.m('knee', 0.1), fold = creases(leg, leg.m('knee'), BACK, 0.003);
  const off: Fit = (th, t) => { const k = clamp(t / end, 0, 1); return B + o.full * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(k, 0.85) * 0.97)), 0.7) * (1 + 0.16 * Math.sin(th * 4 + k * 5)) + (t > 0 ? fold(th, t) : 0); };
  trouserLegs(c, o.main, end, (_k, th, t) => off(th, t), 0.005, finer(leg, leg.m('knee'), 28, 0.12));
  c.sides((side) => { const tube = c.tube('leg', side); band(c, o.band, tube, end - 0.02 / leg.length, end + 0.004 / leg.length, B + 0.0008, 0.0032); });
  return { off, end, top };
}

registerPart({
  id: 'ballpants',
  slot: 'bottom',
  ...filed('machine-modern americas eastasia | modern'),
  label: 'Ball knickers & long socks',
  about: 'Knee breeches of the same flannel as the shirt with a stripe down the side and a belt, dirty on one hip from sliding, and long ringed stockings.',
  walks: ['townsfolk', 'performer', 'labourer'],
  tags: ['trousers', 'full'],
  channels: { main: { label: 'Flannel', color: '#eceae0' }, stripe: { label: 'Stripe & rings', color: '#1f3a68' }, sock: { label: 'Stockings', color: '#1f3a68', kind: 'knit' }, ring: { label: 'Stocking rings', color: '#eceae0', kind: 'knit' }, belt: { label: 'Belt', color: '#241d1a', kind: 'leather' }, buckle: { label: 'Buckle', color: '#c8c9cc', kind: 'metal' }, ink: INK },
  build(c) {
    const leg = c.t.legL, L = leg.length, { off, end, top } = kneeTrousers(c, { main: 'main', band: 'main', full: 0.011 });
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side), o = outer(sgn), down = c.ragged && sgn < 0;
      c.loft('stripe', tube, { from: leg.m('hip', 0.0), to: end - 0.022 / L, theta: [o - 0.07, o + 0.07], rows: 22, cols: 3, tear: false, offset: (_k, th, t) => off(th, t) + 0.0014 });
      sock(c, side, 'sock', 'ring', down ? leg.m('calf', 0.05) : end - 0.006 / L, LAYER.under + 0.0014, down ? [] : [[0.03, 0.045], [0.055, 0.07]]);
      if (down) band(c, 'sock', tube, leg.m('calf', 0.04), leg.m('calf', 0.075), LAYER.under + 0.0014, 0.0065, { steps: 5 });
      legLines(c, 'ink', tube, sgn, off, end, { stack: false });
    });
    tailoring(c, 'main', top, LAYER.bottom, { loops: true, ink: 'ink' });
    band(c, 'belt', c.t.torso, top - 0.03, top - 0.004, LAYER.bottom, 0.003);
    const b = on(c.t.torso, top - 0.017, FRONT, LAYER.bottom + 0.005); ball(c.m('buckle'), facing(b.p, b.n, [0.016, 0.0125, 0.003]), skinAt(c.t.torso, top), { rows: 3, cols: 8, warp: (q) => q.multiplyScalar(1 / Math.max(Math.abs(q.x), Math.abs(q.y), 0.7)) });
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(c.t.legL.m('knee', c.ragged ? 0.08 : 0.3))],
});

registerPart({
  id: 'battinghelmet',
  slot: 'hat',
  ...filed('machine-modern americas eastasia | modern'),
  label: 'Batting helmet',
  about: 'A hard cap with a peak and a flap that comes down over one ear, the one towards whoever is throwing: put on for the length of one turn at bat, thrown on the ground after it.',
  walks: ['townsfolk', 'performer', 'labourer'],
  channels: { main: { label: 'Shell', color: '#1f3a68', kind: 'plastic' }, brim: { label: 'Peak', color: '#1f3a68', kind: 'plastic' }, pad: { label: 'Padding', color: '#17181b', kind: 'rubber' }, badge: { label: 'Mark', color: '#eceae0', kind: 'plastic' } },
  hat: { hair: 'tuck' },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), t0 = lineOf(c) - 0.035, g = Math.max(gapOf(c, t0), 0.014 * hs) + 0.004 * hs, ear = c.t.head.m('ears') - 0.14, left = 0.0;
    const edge = (th: number) => lerp(t0, ear, Math.pow(hnear(th, left - 0.06, 0.95), 0.6));
    dome(c, 'main', edge, () => g, undefined, 44, 20);
    piping(c, 'pad', 'head', (f) => [edge(f * TAU) + 0.004, f * TAU], g - 0.001 * hs, 0.0042 * hs, 64, 5);
    peak(c, 'brim', t0, g, { r1: 1.5, reach: 50, slope: 0.05, droop: 0.02, lift: 0.004 });
    // an ear hole in the flap, a few vents in the crown, a plain disc in front
    const e = onHead(c, ear + 0.13, left, (g + 0.0008 * hs) / hs);
    for (const [a, b] of [[0, 0.013], [1, 0.006]] as const) ball(c.m('pad'), facing(e.p.clone().add(new Vector3(0, a * -0.022 * hs, 0)), e.n, [b * hs, b * hs, 0.002 * hs]), hd, { rows: 3, cols: 12 });
    for (const s of [1, -1]) for (const a of [0.5, 0.95]) { const q = onHead(c, 0.93, FRONT + s * a, (g + 0.0006 * hs) / hs); ball(c.m('pad'), facing(q.p, q.n, [0.0072 * hs, 0.0072 * hs, 0.0014 * hs]), hd, { rows: 3, cols: 9 }); }
    if (!c.ragged) { const q = onHead(c, t0 + 0.09, FRONT, (g + 0.001 * hs) / hs); ball(c.m('badge'), facing(q.p, q.n, [0.016 * hs, 0.016 * hs, 0.002 * hs]), hd, { rows: 3, cols: 5 }); }
  },
});

registerPart({
  id: 'hockeysweater',
  slot: 'top',
  ...filed('machine-modern americas europe | modern'),
  label: 'Ice hockey sweater',
  about: 'A sweater big enough to go on over shoulder caps, elbow pads and a breastplate, laced at the neck and ringed with wide bands at the hem and the arms. Underneath there is somebody of ordinary size, who has lost a tooth.',
  walks: ['performer', 'guard', 'labourer', 'townsfolk'],
  tags: ['outer', 'ease', 'sleeved', 'thicksleeves'],
  channels: { main: { label: 'Knit', color: '#1f5a4a', kind: 'knit' }, stripe: { label: 'Bands', color: '#f0ede4', kind: 'knit' }, second: { label: 'Second bands', color: '#d9a32e', kind: 'knit' }, lace: { label: 'Lace', color: '#f0ede4' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer + 0.008, ease = torsoEase(c, 0.8, t.m('hips'), t.m('chest'), 0.024), hem = t.m('hips', -0.055), fit: Fit = (th, tt) => O + ease(th, tt) + 0.006 * smoothstep(t.m('waist'), hem, tt), neck: Line = (th) => t.m('neckBase', -0.006 - 0.05 * Math.max(0, 1 - Math.abs(th - FRONT) / 0.4));
    c.loft('main', t, { from: hem, to: neck, rows: 44, cols: 52, lipStart: 0.01, lipEnd: 0.007, offset: (_k, th, tt) => fit(th, tt) });
    const hoop = (ch: string, a: number, b: number) => c.loft(ch, t, { from: hem + a / L, to: hem + b / L, steps: 3, cols: 52, tear: false, offset: (_k, th, tt) => fit(th, tt) + 0.0014 });
    hoop('stripe', 0.035, 0.085); hoop('second', 0.05, 0.07); hoop('stripe', 0.1, 0.112);
    collarTrim(c, 'stripe', neck, O + 0.001, 0.018);
    // the lace at the throat, and a plain shield on the breast
    for (let i = 0; i < 3; i++) for (const s of [1, -1]) if (!(c.ragged && i === 1)) { const y = neck(FRONT) + (0.004 + 0.016 * i) / L; piping(c, 'lace', t, (f) => [y + (0.012 * f) / L, FRONT + s * lerp(-0.12 - 0.03 * i, 0.12 + 0.03 * i, f)], () => O + 0.002, 0.0026, 5, 4); }
    const y = t.m('chest', -0.05), q = on(t, y, FRONT, fit(FRONT, y) + 0.001);
    for (const [ch, k, up] of [['stripe', 1, 0], ['second', 0.72, 0.0016]] as const) ball(c.m(ch), facing(q.p.clone().addScaledVector(q.n, up), q.n, [0.07 * k, 0.078 * k, 0.009]), skinAt(t, y), { rows: 6, cols: 20, warp: (p) => { p.x *= 1 - 0.32 * Math.pow(Math.max(0, -p.y), 1.6); p.z -= 0.5 * p.x * p.x; if (p.y > 0) p.y *= 0.86; } });
    bodyLines(c, 'ink', fit, hem + 0.12 / L, { front: 0 });
    // the caps under it make the shoulder; the elbow pad makes the arm
    const w = arm.m('wrist', -0.02), el = arm.m('elbow'), a0 = arm.m('shoulder', -0.01), base = fitted(c, O - 0.004, { tight: 0.004, slack: 0.012, folds: 0.004 });
    const sl: Fit = (th, tt) => base(th, tt) + 0.024 * Math.pow(Math.max(0, Math.sin(th)), 0.7) * smoothstep(a0 - 0.05 / AL, a0 + 0.02 / AL, tt) * (1 - smoothstep(a0 + 0.05 / AL, a0 + 0.16 / AL, tt)) + 0.01 * Math.exp(-Math.pow(((tt - el) * AL) / 0.06, 2));
    fittedSleeves(c, 'main', w, sl, { ink: 'ink', neck });
    c.sides((side) => { const tube = c.tube('arm', side); for (const [ch, a, b] of [['stripe', 0.055, 0.115], ['second', 0.073, 0.097]] as const) c.loft(ch, tube, { from: arm.m('elbow', a), to: arm.m('elbow', b), steps: 3, cols: 26, tear: false, offset: (_k, th, tt) => sl(th, tt) + 0.0014 }); });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', -0.03), c.t.torso.m('collar', -0.05)), ...armCover(c.t.armL.m('wrist', -0.025))],
});

registerPart({
  id: 'hockeypants',
  slot: 'bottom',
  ...filed('machine-modern americas europe | modern'),
  label: 'Padded shorts & shin socks',
  about: 'Short stiff trousers stuffed at the hip, the thigh and the tail bone, and ringed stockings drawn on over plastic shin guards: they are made for falling, and for a puck of frozen rubber at the wrong height.',
  walks: ['performer', 'guard', 'labourer', 'townsfolk'],
  tags: ['trousers', 'bulky'],
  channels: { main: { label: 'Nylon', color: '#1c2a2a', kind: 'plastic' }, stripe: { label: 'Side stripe', color: '#d9a32e', kind: 'plastic' }, sock: { label: 'Stockings', color: '#1f5a4a', kind: 'knit' }, ring: { label: 'Rings', color: '#f0ede4', kind: 'knit' }, lace: { label: 'Lace', color: '#f0ede4' }, ink: INK },
  build(c) {
    const B = LAYER.bottom + 0.004, leg = c.t.legL, L = leg.length, t = c.t.torso, top = seat(c, 'main', B + 0.002), end = leg.m('knee', -0.07);
    const off: Fit = (th, t2) => B + 0.006 + 0.02 * smoothstep(0.0, 0.12, t2) * (0.75 + 0.25 * near(th, FRONT, 1.6)) + 0.002 * Math.sin(th * 3);
    trouserLegs(c, 'main', end, (_k, th, t2) => off(th, t2), 0.018, 30);
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side), o = outer(sgn), S = LAYER.under + 0.003, knee = leg.m('knee');
      c.loft('stripe', tube, { from: leg.m('hip', 0.03), to: end - 0.004 / L, theta: [o - 0.2, o + 0.2], rows: 16, cols: 4, tear: false, offset: (_k, th, t2) => off(th, t2) + 0.0016 });
      // the pads of the thigh, drawn as seams
      for (const s of [0.65, 1.25]) strokes(c, 'ink', tube, (th, t2) => off(th, t2) + 0.0006, [[leg.m('hip', 0.07), end - 0.02 / L, FRONT + (sgn > 0 ? -1 : 1) * (s - 0.95), FRONT + (sgn > 0 ? -1 : 1) * (s - 0.95)]], { taper: false, width: 0.0018 });
      strokes(c, 'ink', tube, (th, t2) => off(th, t2) + 0.0006, [[leg.m('hip', 0.13), leg.m('hip', 0.13), 0, TAU]], { taper: false, width: 0.0014, n: 22 });
      // stockings over a shin guard: a cup at the knee, a ridge down the shin
      const pad: Fit = (th, t2) => S + near(th, FRONT, 1.25) * (0.016 * Math.exp(-Math.pow(((t2 - knee) * L) / 0.055, 2)) + 0.013 * smoothstep(knee, leg.m('knee', 0.08), t2) * (1 - smoothstep(leg.m('ankle', -0.12), leg.m('ankle', -0.05), t2)));
      c.loft('sock', tube, { from: leg.m('knee', -0.14), to: leg.m('ankle', -0.01), rows: 34, cols: 28, offset: (_k, th, t2) => pad(th, t2) });
      for (const [a, b] of c.ragged && sgn > 0 ? [[0.08, 0.12]] : [[0.08, 0.12], [0.15, 0.17], [0.2, 0.24]]) c.loft('ring', tube, { from: leg.m('knee', a), to: leg.m('knee', b), steps: 3, cols: 28, tear: false, offset: (_k, th, t2) => pad(th, t2) + 0.0014 });
      if (!c.torn) for (const y of [0.045, 0.29]) band(c, 'lace', tube, leg.m('knee', y), leg.m('knee', y + 0.018), 0, 0, { tear: false, steps: 2, offset: (_k, th, t2) => pad(th, t2) + 0.0018 });
    });
    band(c, 'main', t, top - 0.03, top + 0.004, B, 0.0075);
    for (const s of [1, -1]) piping(c, 'lace', t, (f) => [top - 0.016 - (0.08 * f) / t.length, FRONT + s * (0.02 + 0.1 * f)], B + 0.0085, 0.0026, 5, 4);
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(c.t.legL.m('ankle', -0.02))],
});

registerPart({
  id: 'hockeyhelmet',
  slot: 'hat',
  ...filed('machine-modern americas europe | modern'),
  label: 'Ice hockey helmet',
  about: 'A hard helmet in two halves that slide on each other, with vents, a flap over each ear, a strip of clear plastic over the eyes and a chin strap nobody does up.',
  walks: ['performer', 'guard', 'labourer', 'townsfolk'],
  channels: { main: { label: 'Shell', color: '#1f5a4a', kind: 'plastic' }, pad: { label: 'Vents, pads & strap', color: '#15171a', kind: 'rubber' }, visor: { label: 'Visor', color: '#cfe4ea', kind: 'glass', opacity: 0.3 }, screw: { label: 'Screws', color: '#c5c8cb', kind: 'metal' } },
  hat: { hair: 'tuck', hidesEars: true },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), head = c.t.head, S = eggShell(c, 0.027), t0 = lineOf(c) - 0.02, ear = head.m('ears') - 0.12;
    const edge = (th: number) => { const f = fromFront(th); return lerp(t0, lerp(ear, 0.3, smoothstep(105, 150, f)), smoothstep(48, 74, f)); };
    c.loft('main', 'head', { from: edge, to: 1, rows: 24, cols: 52, tear: false, lipStart: 0.007, offset: (_k, th, t) => S(th, t) });
    // the front half lies on the back one
    c.loft('main', 'head', { from: (th) => edge(th) + 0.02, to: 0.97, theta: [FRONT - 1.32, FRONT + 1.32], rows: 14, cols: 28, tear: false, lipEnd: 0.004, lipStart: 0.003, offset: (_k, th, t) => S(th, t) + 0.0045 * hs });
    for (const s of [1, -1]) {
      for (const [a, t1, t2] of [[0.32, 0.82, 0.93], [0.72, 0.8, 0.91], [1.75, 0.72, 0.84], [2.2, 0.62, 0.78]] as const) c.loft('pad', 'head', { from: t1, to: t2, theta: [FRONT + s * a - 0.075, FRONT + s * a + 0.075], steps: 3, cols: 3, tear: false, offset: (_k, th, t) => S(th, t) + (a < 1.3 ? 0.0052 : 0.0008) * hs });
      const e = shellAt(c, S, ear + 0.15, FRONT + s * 1.62, 0.001); ball(c.m('pad'), facing(e, new Vector3(s, 0, 0), [0.018 * hs, 0.021 * hs, 0.002 * hs]), hd, { rows: 3, cols: 12 });
      for (const u of [1.0, 1.24]) { const q = shellAt(c, S, t0 + 0.05, FRONT + s * u, 0.006); ball(c.m('screw'), facing(q, onHead(c, t0 + 0.05, FRONT + s * u).n, [0.0042 * hs, 0.0042 * hs, 0.002 * hs]), hd, { rows: 3, cols: 8 }); }
    }
    const nose = noseClear(c), vis = (th: number, t: number) => Math.max(S(th, t) + 0.004 * hs, nose(th, t) + 0.012 * hs);
    if (!c.torn) { c.loft('visor', 'head', { from: (th) => head.m('nose', 0.004) + 0.05 * Math.pow(Math.abs(th - FRONT) / 1.1, 2), to: t0 + 0.03, theta: [FRONT - 1.1, FRONT + 1.1], rows: 8, cols: 26, tear: false, offset: (_k, th, t) => vis(th, t) }); piping(c, 'pad', 'head', (f) => [t0 + 0.03, FRONT + lerp(-1.1, 1.1, f)], (th, t) => vis(th, t), 0.0026 * hs, 24, 4); }
    if (!c.ragged) sweep(c.m('pad'), [-1.6, -1.3, -0.8, 0, 0.8, 1.3, 1.6].map((a) => onHead(c, lerp(-0.0, ear + 0.02, Math.pow(Math.abs(a) / 1.6, 1.6)) + 0.03, FRONT + a, 0.008).p), (): [number, number] => [0.0016 * hs, 0.0058 * hs], hd, { cols: 6, up: Y });
  },
});

registerPart({
  id: 'gridjersey',
  slot: 'top',
  ...filed('modern americas | modern wasteland'),
  label: 'Gridiron jersey over pads',
  about: 'A tight nylon jersey stretched over shoulder pads the size of a yoke, short sleeves that end where the pads do, a number front and back and three stripes on each cap. The neck disappears, and with it any doubt about what the wearer is for.',
  walks: ['performer', 'guard', 'labourer', 'townsfolk'],
  tags: ['outer', 'halfsleeves', 'thicksleeves'],
  channels: { main: { label: 'Nylon', color: '#5a1f2e', kind: 'plastic' }, number: { label: 'Numbers', color: '#f1ede2', kind: 'plastic' }, stripe: { label: 'Stripes', color: '#d6a531', kind: 'plastic' }, pad: { label: 'Pads', color: '#e6e6e2', kind: 'plastic' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer, hem = t.m('belt', -0.01), high = (tt: number) => smoothstep(t.m('ribs', 0.0), t.m('chest', 0.07), tt), fit: Fit = (th, tt) => O - 0.004 + 0.024 * high(tt) * (0.85 + 0.15 * Math.abs(Math.sin(th))), neck: Line = (th) => t.m('neckBase', -0.012 - 0.03 * Math.max(0, 1 - Math.abs(th - FRONT) / 0.6));
    c.loft('main', t, { from: hem, to: neck, rows: 40, cols: 52, lipStart: 0.006, lipEnd: 0.02, offset: (_k, th, tt) => fit(th, tt) });
    // the edge of the pads shows in the neck
    c.loft('pad', t, { from: (th) => neck(th) - 0.02 / L, to: (th) => neck(th) + 0.012 / L, steps: 5, cols: 40, tear: false, lipEnd: 0.008, offset: (k, th) => fit(th, neck(th)) - 0.01 + 0.006 * Math.sin(Math.PI * k) });
    c.loft('stripe', t, { from: (th) => neck(th) - 0.011 / L, to: (th) => neck(th) + 0.002 / L, steps: 3, cols: 48, tear: false, offset: (_k, th, tt) => fit(th, tt) + 0.0016 });
    // forty-one: strokes as broad as a hand, in front and behind
    const num = (mid: number, y0: number, y1: number, s: number) => { const P = (u: number, v: number): [number, number] => [lerp(y0, y1, v), mid + s * u]; for (const [a, b] of [[[-0.1, 1], [-0.44, 0.36]], [[-0.44, 0.36], [-0.02, 0.36]], [[-0.12, 0.7], [-0.12, 0]], [[0.3, 1], [0.3, 0]], [[0.3, 1], [0.17, 0.8]]] as [[number, number], [number, number]][]) piping(c, 'number', t, (f) => P(lerp(a[0], b[0], f), lerp(a[1], b[1], f)), (th, tt) => fit(th, tt) - 0.006, 0.0125, 10, 6); };
    num(FRONT, t.m('chest', -0.095), t.m('chest', 0.03), -1); if (!c.torn) num(BACK, t.m('chest', -0.1), t.m('chest', 0.04), -1);
    bodyLines(c, 'ink', fit, hem, { front: 0 });
    // the caps
    const end = arm.m('bicep', 0.01), a0 = arm.m('shoulder', -0.02), base = fitted(c, O - 0.002, { tight: 0.003, slack: 0.004 }), sl: Fit = (th, tt) => base(th, tt) + smoothstep(a0 - 0.06 / AL, a0 + 0.03 / AL, tt) * (0.012 + 0.036 * Math.pow(Math.max(0, Math.sin(th)), 0.6)) * (1 - 0.35 * smoothstep(a0 + 0.07 / AL, end, tt));
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', neck, lip: 0.02 });
    c.sides((side) => { const tube = c.tube('arm', side); for (let i = 0; i < 3; i++) if (!(c.ragged && i === 1)) c.loft(i === 1 ? 'number' : 'stripe', tube, { from: end - (0.02 + 0.016 * i) / AL, to: end - (0.01 + 0.016 * i) / AL, steps: 2, cols: 28, tear: false, offset: (_k, th, tt) => sl(th, tt) + 0.0014 }); });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('belt', 0.0), c.t.torso.m('collar', -0.04)), ...armCover(c.t.armL.m('bicep', 0.0))],
});

registerPart({
  id: 'gridpants',
  slot: 'bottom',
  ...filed('modern americas | modern wasteland'),
  label: 'Gridiron pants',
  about: 'Shining tight knee pants with pads at the thigh and the knee standing out under them, a stripe down the side, a lace at the front, long socks: there is nothing in them for anybody to take hold of.',
  walks: ['performer', 'guard', 'labourer', 'townsfolk'],
  tags: ['trousers'],
  channels: { main: { label: 'Stretch', color: '#d9b25a', kind: 'plastic' }, stripe: { label: 'Stripes', color: '#5a1f2e', kind: 'plastic' }, sock: { label: 'Socks', color: '#5a1f2e', kind: 'knit' }, ring: { label: 'Rings', color: '#f1ede2', kind: 'knit' }, lace: { label: 'Lace & belt', color: '#f1ede2' }, ink: INK },
  build(c) {
    const B = LAYER.bottom - 0.001, leg = c.t.legL, L = leg.length, t = c.t.torso, top = seat(c, 'main', B), end = leg.m('knee', 0.085), knee = leg.m('knee', 0.0), th0 = leg.m('hip', 0.14);
    const puff = (th: number, y: number, a: number, w: number, m: number, h: number) => Math.pow(Math.max(0, near(th, a, w)), 0.5) * Math.pow(Math.max(0, 1 - Math.pow(((y - m) * L) / h, 2)), 0.5);
    const off: Fit = (th, y) => B + 0.0008 + 0.0075 * puff(th, y, FRONT, 0.75, th0, 0.085) + 0.0075 * puff(th, y, FRONT, 0.7, knee, 0.055);
    trouserLegs(c, 'main', end, (_k, th, y) => off(th, y), 0.004, 60);
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side), o = outer(sgn);
      for (const e of [-0.13, 0.13]) c.loft('stripe', tube, { from: leg.m('hip', 0.0), to: end - 0.006 / L, theta: [o + e - 0.07, o + e + 0.07], rows: 22, cols: 3, tear: false, offset: (_k, th, y) => off(th, y) + 0.0012 });
      band(c, 'main', tube, end - 0.016 / L, end + 0.003 / L, B, 0.003);
      sock(c, side, 'sock', 'ring', end - 0.004 / L, LAYER.under + 0.0014, c.ragged ? [] : [[0.03, 0.042], [0.05, 0.062], [0.07, 0.082]]);
      legLines(c, 'ink', tube, sgn, off, end, { stack: false, knee: false });
    });
    band(c, 'lace', t, top - 0.026, top - 0.004, B, 0.003);
    for (let i = 0; i < 3; i++) for (const s of [1, -1]) if (!(c.torn && i === 1)) { const y = top - 0.032 - (0.018 * i) / 1 / t.length * 1; piping(c, 'lace', t, (f) => [y - (0.012 * f) / t.length, FRONT + s * lerp(-0.07, 0.07, f)], B + 0.002, 0.0022, 4, 4); }
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(c.t.legL.m('ankle', 0.0))],
});

registerPart({
  id: 'gridhelmet',
  slot: 'hat',
  ...filed('modern americas | modern scifi wasteland'),
  label: 'Helmet with a face cage',
  about: 'A thick round shell that takes in the whole head and the ears, a stripe over the crown, and bars of coated steel in front of the mouth: loud from the inside, and the reason that anybody dares to run at anybody like that.',
  walks: ['performer', 'guard', 'labourer', 'rogue', 'townsfolk'],
  tags: ['closed'],
  channels: { main: { label: 'Shell', color: '#d9b25a', kind: 'plastic' }, stripe: { label: 'Stripe', color: '#5a1f2e', kind: 'plastic' }, bar: { label: 'Face cage', color: '#e2e2de', kind: 'metal' }, pad: { label: 'Padding & strap', color: '#1a1a1d', kind: 'rubber' } },
  hat: { hair: 'hide', hidesEars: true },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), head = c.t.head, S = eggShell(c, 0.036), brow = head.m('brow') + 0.05, low = 0.07;
    const edge = (th: number) => { const f = fromFront(th); return lerp(brow, low + 0.05 * smoothstep(120, 170, f), Math.pow(smoothstep(50, 66, f), 0.8)); };
    c.loft('main', 'head', { from: edge, to: 1, rows: 30, cols: 72, tear: false, lipStart: 0.012, offset: (_k, th, t) => S(th, t) });
    piping(c, 'pad', 'head', (f) => { const th = FRONT + f * TAU; return [edge(th) + 0.006, th]; }, (th, t) => S(th, t) - 0.004 * hs, 0.0052 * hs, 90, 5);
    // the stripe over the crown
    const crown = (o: number) => [...spread(brow + 0.03, 1, 12).map((t) => shellAt(c, S, t, FRONT, o)), ...spread(0.985, low + 0.1, 16).map((t) => shellAt(c, S, t, BACK, o))];
    if (!c.torn) sweep(c.m('stripe'), crown(0.0006), (): [number, number] => [0.017 * hs, 0.0022 * hs], hd, { cols: 6, up: X, caps: true });
    for (const s of [1, -1]) {
      const e = shellAt(c, S, head.m('ears') + 0.0, FRONT + s * 1.72, 0.0008); ball(c.m('pad'), facing(e, new Vector3(s, 0, 0), [0.0125 * hs, 0.0125 * hs, 0.002 * hs]), hd, { rows: 3, cols: 12 });
      ball(c.m('bar'), facing(shellAt(c, S, 0.36, FRONT + s * 1.2, 0.002), onHead(c, 0.36, FRONT + s * 1.2).n, [0.006 * hs, 0.006 * hs, 0.003 * hs]), hd, { rows: 3, cols: 8 });
    }
    // the cage: three bars across and two down
    const nose = noseClear(c), F = (th: number, t: number, o = 0) => { const q = onHead(c, t, th, 0); return q.p.addScaledVector(q.n, Math.max(S(th, t) + 0.004 * hs, nose(th, t) + 0.016 * hs) + (0.02 * near(th, FRONT, 1.2) + o) * hs); };
    for (const [t, w] of [[0.44, 1.12], [0.25, 1.12], [0.09, 0.95]] as const) if (!(c.ragged && t === 0.44)) sweep(c.m('bar'), spread(-w, w, 17).map((a) => F(FRONT + a, t - 0.03 * (1 - Math.abs(a) / w))), 0.0046 * hs, hd, { cols: 6, caps: true });
    for (const s of [1, -1]) sweep(c.m('bar'), spread(0.41, 0.07, 7).map((t) => F(FRONT + s * 0.3, t)), 0.0044 * hs, hd, { cols: 6, caps: true });
    if (!c.torn) sweep(c.m('pad'), [-1.4, -1.0, -0.5, 0, 0.5, 1.0, 1.4].map((a) => onHead(c, 0.04 + 0.12 * Math.pow(Math.abs(a) / 1.4, 2), FRONT + a, 0.007 + 0.004 * near(a, 0, 0.5)).p), (): [number, number] => [0.002 * hs, (0.0062) * hs], hd, { cols: 6, up: Y });
  },
});

registerPart({
  id: 'anorak',
  slot: 'top',
  ...filed('modern scifi'),
  label: 'Snowboard anorak',
  about: 'A long loose pull-on jacket in two loud colours, half a zip at the neck, one big pocket across the belly, a skirt inside to keep the snow out and a hood that goes over a helmet. It is two sizes too large on purpose.',
  walks: ['traveller', 'rogue', 'townsfolk', 'performer'],
  tags: ['outer', 'ease', 'sleeved', 'thicksleeves'],
  channels: { main: { label: 'Lower half', color: '#2f7f86', kind: 'plastic' }, top: { label: 'Shoulders & hood', color: '#e8803a', kind: 'plastic' }, trim: { label: 'Zips & cords', color: '#1c1f24', kind: 'rubber' }, pass: { label: 'Lift pass', color: '#f3f1ea', kind: 'plastic' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer + 0.003, ease = torsoEase(c, 0.8, t.m('hips'), t.m('chest'), 0.02), hem = t.m('hips', -0.06), fit: Fit = (th, tt) => O + ease(th, tt) + 0.003 * Math.sin(th * 3 + tt * 18) * (1 - smoothstep(t.m('waist'), t.m('chest'), tt)), neck: Line = (th) => t.m('neckBase', 0.002 - 0.014 * near(th, FRONT, 0.5)), yoke: Line = (th) => t.m('chest', -0.035 + 0.05 * Math.abs(Math.cos(th)));
    c.loft('main', t, { from: hem, to: (th) => yoke(th) + 0.01 / L, rows: 30, cols: 48, lipStart: 0.009, offset: (_k, th, tt) => fit(th, tt) });
    c.loft('top', t, { from: yoke, to: neck, rows: 20, cols: 48, lipStart: 0.003, lipEnd: 0.007, offset: (_k, th, tt) => fit(th, tt) + 0.0016 });
    // half a zip with a flap, and the pocket right across
    const z0 = t.m('chest', -0.06), z1 = neck(FRONT) - (c.torn ? 0.07 : 0.006) / L;
    ridge(c, 'trim', t, z0, z1, FRONT, 0.075, (_k, th, tt) => fit(th, tt) + 0.0012, 0.0034, 30);
    const p0 = t.m('belt', -0.05), p1 = t.m('waist', 0.01);
    c.loft('top', t, { from: p0, to: p1, theta: [FRONT - 0.82, FRONT + 0.82], rows: 8, cols: 20, tear: false, lipStart: 0.004, lipEnd: 0.004, offset: (_k, th, tt) => fit(th, tt) + 0.0052 });
    c.loft('main', t, { from: p1 - 0.045 / L, to: p1 + 0.012 / L, theta: [FRONT - 0.84, FRONT + 0.84], rows: 4, cols: 20, tear: false, lipStart: 0.004, offset: (_k, th, tt) => fit(th, tt) + 0.0086 });
    for (const s of [1, -1]) button(c, 'trim', p1 - 0.03 / L, FRONT + s * 0.6, fit(FRONT + s * 0.6, p1) + 0.0105, 0.006);
    for (const s of [1, -1]) piping(c, 'trim', t, (f) => [neck(FRONT) - (0.006 + 0.075 * f) / L, FRONT + s * (0.2 + 0.03 * f)], (th, tt) => fit(th, tt) + 0.0046, 0.0025, 6, 5);
    if (!c.ragged) { const y = t.m('belt', -0.07), q = on(t, y, FRONT + 1.05, fit(FRONT + 1.05, y) + 0.004); sweep(c.m('trim'), [q.p.clone().add(new Vector3(0, 0.03, 0)), q.p.clone().add(new Vector3(0, 0.0, 0.004))], 0.002, skinAt(t, y), { cols: 4 }); ball(c.m('pass'), facing(q.p.clone().add(new Vector3(0, -0.03, 0.004)), q.n, [0.021, 0.031, 0.0014]), skinAt(t, y), { rows: 3, cols: 8, warp: (p) => p.multiplyScalar(1 / Math.max(Math.abs(p.x), Math.abs(p.y), 0.7)) }); }
    bodyLines(c, 'ink', fit, hem + 0.02 / L, { front: 0 });
    restingHood(c, 'top', neck, O + 0.002, undefined, 1.1);
    const w = arm.m('wrist', -0.002), sl = fitted(c, O - 0.002, { tight: 0.005, slack: 0.012, folds: 0.006 });
    fittedSleeves(c, 'main', w, sl, { ink: 'ink', neck, halves: { L: 'top', R: 'top' } });
    c.sides((side) => { const tube = c.tube('arm', side); band(c, 'trim', tube, w - 0.035 / AL, w - 0.012 / AL, sl(0, w) + 0.001, 0.003); });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', -0.03), c.t.torso.m('collar', -0.03)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'snowtrousers',
  slot: 'bottom',
  ...filed('modern scifi'),
  label: 'Baggy snow trousers',
  about: 'Wide waterproof trousers with a zip up the outside of each leg, a pocket on the thigh and a gaiter that shuts over the boot; the seat is patched, because that is where one sits, half way down, to do up the bindings.',
  walks: ['traveller', 'rogue', 'townsfolk', 'performer'],
  tags: ['trousers', 'bulky'],
  channels: { main: { label: 'Shell', color: '#4a4a52', kind: 'plastic' }, panel: { label: 'Seat, knees & flaps', color: '#33333a', kind: 'plastic' }, zip: { label: 'Zips', color: '#e8803a', kind: 'plastic' }, ink: INK },
  build(c) {
    const B = LAYER.bottom + 0.002, leg = c.t.legL, L = leg.length, t = c.t.torso, top = seat(c, 'main', B + 0.002), end = leg.m('ankle', 0.02), knee = leg.m('knee', 0.01), fold = creases(leg, knee, BACK, 0.006);
    const off: Fit = (th, y) => { const k = y / end, x = (y * L) / 0.05 + 0.26 * Math.sin(th); return B + 0.004 + 0.02 * smoothstep(0.05, 0.6, k) + (y > 0 ? fold(th, y) : 0) + 0.008 * smoothstep(0.8, 0.9, k) * (1 - smoothstep(0.96, 0.99, k)) * Math.pow(x - Math.floor(x), 1.4); };
    trouserLegs(c, 'main', end, (_k, th, y) => off(th, y), 0.01, finer(leg, knee, 30, 0.14), c.torn);
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side), o = outer(sgn);
      piping(c, 'zip', tube, (f) => [lerp(leg.m('hip', 0.03), end - 0.02 / L, f), o], (th, y) => off(th, y) + 0.0008, 0.0034, 40, 5);
      for (const s of [-1, 1]) strokes(c, 'ink', tube, (th, y) => off(th, y) + 0.0006, [[leg.m('hip', 0.03), end - 0.02 / L, o + s * 0.08, o + s * 0.08]], { taper: false, width: 0.0013, n: 24 });
      const a = FRONT - sgn * 0.62; c.loft('panel', tube, { from: leg.m('hip', 0.13), to: leg.m('hip', 0.25), theta: [a - 0.42, a + 0.42], rows: 6, cols: 8, tear: false, lipStart: 0.003, lipEnd: 0.003, offset: (_k, th, y) => off(th, y) + 0.0042 });
      c.loft('main', tube, { from: leg.m('hip', 0.118), to: leg.m('hip', 0.16), theta: [a - 0.45, a + 0.45], rows: 3, cols: 8, tear: false, lipEnd: 0.004, offset: (_k, th, y) => off(th, y) + 0.0075 });
      if (!(c.ragged && sgn < 0)) c.loft('panel', tube, { from: leg.m('knee', -0.075), to: leg.m('knee', 0.085), theta: [FRONT - 0.72, FRONT + 0.72], rows: 9, cols: 12, tear: false, lipStart: 0.002, lipEnd: 0.002, offset: (_k, th, y) => off(th, y) + 0.0018 });
      legLines(c, 'ink', tube, sgn, off, end, { stack: true, knee: false });
    });
    c.loft('panel', t, { from: 0.02, to: top * 0.62, theta: [BACK - 0.95, BACK + 0.95], rows: 14, cols: 20, tear: false, offset: () => B + 0.0036 });
    band(c, 'panel', t, top - 0.034, top + 0.003, B, 0.0055);
    button(c, 'zip', top - 0.016, FRONT, B + 0.0062, 0.008);
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(c.t.legL.m('ankle', c.torn ? -0.05 : 0.0))],
});

registerPart({
  id: 'snowhelmet',
  slot: 'hat',
  ...filed('modern scifi'),
  label: 'Snow helmet & goggles',
  about: 'A plain round helmet with soft flaps over the ears and a pair of big goggles pushed up on the front of it, their mirrored pane full of somebody else\'s mountain.',
  walks: ['traveller', 'rogue', 'townsfolk', 'performer'],
  channels: { main: { label: 'Shell', color: '#23262c', kind: 'plastic' }, pad: { label: 'Flaps & strap', color: '#3a3f47', kind: 'felt' }, frame: { label: 'Goggle frame', color: '#e8803a', kind: 'plastic' }, lens: { label: 'Goggle pane', color: '#5a7fc0', kind: 'glass' } },
  hat: { hair: 'tuck', hidesEars: true },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), S = eggShell(c, 0.027), t0 = lineOf(c) - 0.035, low = 0.2;
    c.loft('main', 'head', { from: (th) => lerp(t0, 0.42, smoothstep(60, 100, fromFront(th))), to: 1, rows: 26, cols: 52, tear: false, lipStart: 0.007, offset: (_k, th, t) => S(th, t) });
    for (const s of [1, -1]) if (!(c.torn && s > 0)) c.loft('pad', 'head', { from: (th) => low + 0.12 * Math.pow(Math.abs(th - (FRONT + s * 1.62)) / 0.5, 2), to: 0.5, theta: [FRONT + s * 1.62 - 0.5, FRONT + s * 1.62 + 0.5], rows: 7, cols: 12, tear: false, lipStart: 0.004, offset: (_k, th, t) => Math.max(S(th, t) - 0.006 * hs, 0.012 * hs) });
    // the strap round it and the goggles on the brow
    const y = t0 + 0.115, w = 0.92;
    c.loft('pad', 'head', { from: y - 0.045, to: y + 0.045, theta: [FRONT + w, FRONT + TAU - w], steps: 3, cols: 40, tear: false, offset: (_k, th, t) => S(th, t) + 0.0022 * hs });
    const P = (u: number, v: number, o: number) => { const q = 1 - 0.16 * near(u, 0, 0.3) * (v < 0 ? 1 : 0); return shellAt(c, S, y + v * 0.115 * q, FRONT + u * w, o); };
    for (const [ch, k, o, g] of [['frame', 1, 0.016, 0], ['lens', 0.86, 0.02, 1]] as const) {
      sheet(c.m(ch), 8, 20, (u, v, q) => { const a = u * 2 - 1, b = v * 2 - 1, r = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(a), 5)), 0.35); q.copy(P(a * k, b * k * r, o + 0.005 * (1 - b * b) * (1 - a * a * a * a) - (g ? 0 : 0.0))); }, () => hd, new Vector3(0, 0.3, 1));
      if (!g) sweep(c.m(ch), spread(0, TAU, 45).slice(0, 44).map((a) => { const cx = Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 0.55), sy = Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), 0.6); return P(cx, sy * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(cx), 9)), 0.3), 0.011); }), (): [number, number] => [0.0085 * hs, 0.0055 * hs], hd, { closed: true, cols: 7 });
    }
  },
});

registerPart({
  id: 'snowboard',
  slot: 'back',
  ...filed('modern'),
  label: 'Snowboard',
  about: 'A board for the snow carried slantwise on the back, its two bindings outward, turned up at both ends and covered in stickers of nothing in particular.',
  walks: ['traveller', 'rogue', 'performer', 'townsfolk'],
  channels: { main: { label: 'Base', color: '#e8803a', kind: 'plastic' }, top: { label: 'Top sheet', color: '#24446a', kind: 'plastic' }, art: { label: 'Stripes', color: '#f0e9d6', kind: 'plastic' }, binding: { label: 'Bindings', color: '#1b1c20', kind: 'rubber' }, metal: { label: 'Buckles', color: '#b9bdc2', kind: 'metal' }, strap: { label: 'Strap', color: '#2a2b2e' } },
  build(c) {
    baldric(c, 'strap', 'metal', 0.014);
    const chest = c.rigid('Chest'), M = slung(c, 0.016, 0.06, 12 * DEG, 0), sq = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e), H = 0.62;
    const board = (q: Vector3) => { q.set(sq(q.x, 0.5), sq(q.y, 0.8), sq(q.z, 0.3)); q.x *= 1 - 0.14 * (1 - q.y * q.y); const e = Math.max(0, Math.abs(q.y) - 0.76) / 0.24; q.z -= 9 * e * e; };
    ball(c.m('main'), M.clone().multiply(xf([0, 0, 0], [0, 0, 0], [0.128, H, 0.005])), chest, { rows: 20, cols: 16, warp: board });
    ball(c.m('top'), M.clone().multiply(xf([0, 0, -0.0035], [0, 0, 0], [0.122, H - 0.006, 0.004])), chest, { rows: 20, cols: 16, warp: (q) => { const e = (board(q), Math.max(0, Math.abs(q.y) - 0.76) / 0.24); q.z -= 2.4 * e * e; } });
    for (const y of [-0.06, 0.0, 0.06]) if (!(c.ragged && y === 0)) sweep(c.m('art'), [new Vector3(-0.09, y - 0.05, -0.0085), new Vector3(0.09, y + 0.05, -0.0085)].map((p) => p.applyMatrix4(M)), (): [number, number] => [0.011, 0.0012], chest, { cols: 5, caps: true, up: Y });
    for (const s of [1, -1]) {
      if (c.torn && s < 0) continue;
      const y = s * 0.24, at = (x: number, dy: number, z: number) => new Vector3(x, y + dy, z).applyMatrix4(M);
      ball(c.m('binding'), M.clone().multiply(xf([0, y, -0.013], [0, 0, 0.2 * s], [0.082, 0.045, 0.007])), chest, { rows: 5, cols: 14, warp: (q) => { q.x = sq(q.x, 0.6); q.y = sq(q.y, 0.6); } });
      sweep(c.m('binding'), [at(-0.076, 0.03, -0.016), at(-0.1, 0.035, -0.06), at(-0.092, 0.0, -0.105), at(-0.1, -0.035, -0.06), at(-0.076, -0.03, -0.016)], (): [number, number] => [0.0055, 0.013], chest, { cols: 7, caps: true });
      for (const [x, z] of [[-0.02, -0.062], [0.05, -0.044]] as const) { sweep(c.m('binding'), [at(x, 0.042, -0.014), at(x + 0.004, 0.034, z), at(x + 0.004, 0.0, z - 0.012), at(x + 0.004, -0.034, z), at(x, -0.042, -0.014)], (): [number, number] => [0.0028, 0.011], chest, { cols: 6, caps: true, up: X }); ball(c.m('metal'), facing(at(x + 0.004, 0.026, z - 0.008), new Vector3(0, 0, -1), [0.011, 0.007, 0.004]), chest, { rows: 4, cols: 8 }); }
    }
  },
});

registerPart({
  id: 'ridinghat',
  slot: 'hat',
  ...filed('steam-modern europe | modern'),
  label: 'Riding hat',
  about: 'A hard round hat under black velvet with a small peak, a button on top where the seams meet and a flat bow at the back, its harness of straps buckled under the chin.',
  walks: ['gentry', 'performer', 'townsfolk'],
  channels: { main: { label: 'Velvet', color: '#17171c', kind: 'felt' }, brim: { label: 'Peak', color: '#17171c', kind: 'felt' }, strap: { label: 'Harness & bow', color: '#2a2320', kind: 'leather' }, metal: { label: 'Buckles', color: '#c9b37a', kind: 'metal' }, ink: INK },
  hat: { hair: 'tuck' },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), t0 = lineOf(c) - 0.045, g = Math.max(gapOf(c, t0), 0.012 * hs) + 0.004 * hs, m = bandFrame(c, t0, g);
    dome(c, 'main', () => t0, (k) => g + 0.004 * hs * Math.sin(Math.PI * k), undefined, 40, 18);
    peak(c, 'brim', t0, g, { r1: 1.34, reach: 46, slope: 0.03, droop: 0.014, lift: 0.006 });
    lathe(c.m('strap'), [[1.0, -0.001], [1.02, 0.002], [1.018, 0.017], [1.0, 0.02]], m, hd, { cols: 36 });
    for (let i = 0; i < 6; i++) piping(c, 'ink', 'head', (f) => [lerp(t0 + 0.05, 0.995, f), FRONT + ((i + 0.5) / 6) * TAU], g + 0.003 * hs, 0.0009 * hs, 12, 3);
    const top = onHead(c, 1, FRONT, (g + 0.004 * hs) / hs).p; ball(c.m('main'), xf(top.toArray() as [number, number, number], [0, 0, 0], [0.0125 * hs, 0.007 * hs, 0.0125 * hs]), hd, { rows: 5, cols: 10 });
    const b = onHead(c, t0 + 0.03, BACK, (g + 0.007 * hs) / hs); for (const s of [1, -1]) ball(c.m('strap'), facing(b.p.clone().add(new Vector3(s * 0.02 * hs, 0, 0)), b.n, [0.019 * hs, 0.009 * hs, 0.004 * hs], s * 0.12), hd, { rows: 4, cols: 9 });
    if (c.torn) return;
    // the straps: before and behind each ear to a buckle under the jaw, and round the chin
    for (const s of [1, -1]) { const j = onHead(c, 0.17, FRONT + s * 1.32, 0.007).p; for (const a of [1.16, 1.98]) sweep(c.m('strap'), [onHead(c, t0, FRONT + s * a, g / hs).p, onHead(c, 0.44, FRONT + s * lerp(a, 1.32, 0.35), 0.012 + (a > 1.5 ? 0.012 : 0)).p, j], (): [number, number] => [0.0014 * hs, 0.0048 * hs], hd, { cols: 5, up: X }); ball(c.m('metal'), facing(j, new Vector3(s, 0, 0.3).normalize(), [0.0072 * hs, 0.0072 * hs, 0.003 * hs]), hd, { rows: 3, cols: 8 }); }
    sweep(c.m('strap'), [-1.32, -0.9, -0.45, 0, 0.45, 0.9, 1.32].map((a) => onHead(c, 0.02 + 0.15 * Math.pow(Math.abs(a) / 1.32, 2), FRONT + a, 0.006).p), (): [number, number] => [0.0014 * hs, 0.0048 * hs], hd, { cols: 5, up: Y });
  },
});

registerPart({
  id: 'jodhpurs',
  slot: 'bottom',
  ...filed('steam-modern europe southasia | modern'),
  label: 'Riding breeches',
  about: 'Breeches that stand out at the thigh like a pair of ears and are close as a stocking from the knee down, with leather let in where they meet the saddle: from a princely state in the desert to every pony club in the rain.',
  walks: ['gentry', 'guard', 'performer', 'traveller'],
  tags: ['trousers', 'full'],
  channels: { main: { label: 'Twill', color: '#d8c79f' }, patch: { label: 'Leather patches', color: '#a88455', kind: 'leather' }, belt: { label: 'Belt', color: '#3a2618', kind: 'leather' }, buckle: { label: 'Buckle & buttons', color: '#c9b37a', kind: 'metal' }, ink: INK },
  build(c) {
    const B = LAYER.bottom, leg = c.t.legL, L = leg.length, top = seat(c, 'main', B), end = leg.m('ankle', -0.03), knee = leg.m('knee', 0.0), fold = creases(leg, knee, BACK, 0.002);
    // the wings: outward from the hip, gone above the knee
    const wing = (sgn: number, th: number, y: number) => 0.062 * Math.pow(near(th, outer(sgn), 1.15), 1.4) * Math.pow(Math.max(0, Math.sin(Math.PI * smoothstep(leg.m('hip', -0.03), leg.m('knee', -0.05), y))), 1.1);
    const off = (sgn: number): Fit => (th, y) => B + 0.0012 + wing(sgn, th, y) + (y > 0 ? 0.5 * fold(th, y) : 0);
    trouserLegs(c, 'main', end, (_k, th, y, sgn) => off(sgn)(th, y), 0.004, finer(leg, knee, 30, 0.12));
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side), f = off(sgn), inn = outer(-sgn), o = outer(sgn);
      c.loft('patch', tube, { from: leg.m('knee', -0.12), to: leg.m('knee', 0.09), theta: [inn - 1.05, inn + 1.05], rows: 14, cols: 16, tear: false, offset: (_k, th, y) => f(th, y) + 0.0016 });
      for (let i = 0; i < 4; i++) if (!(c.ragged && i === 2)) { const y = leg.m('knee', 0.1 + 0.022 * i), a = FRONT + (o === 0 ? -0.95 : 0.95); rivets(c, 'buckle', tube, y, [a], f(a, y) + 0.0008, 0.0042); }
      strokes(c, 'ink', tube, (th, y) => f(th, y) + 0.0006, [[leg.m('hip', 0.02), leg.m('knee', -0.03), o, o], [leg.m('knee', 0.06), end - 0.01 / L, FRONT + (o === 0 ? -1.1 : 1.1), FRONT + (o === 0 ? -1.1 : 1.1)], [leg.m('hip', 0.12), leg.m('knee', -0.08), o + 0.5, o + 0.16], [leg.m('hip', 0.12), leg.m('knee', -0.08), o - 0.5, o - 0.16]], { taper: false, width: 0.0016, n: 16 });
    });
    tailoring(c, 'main', top, B, { loops: true, ink: 'ink' });
    band(c, 'belt', c.t.torso, top - 0.03, top - 0.004, B, 0.003);
    const b = on(c.t.torso, top - 0.017, FRONT, B + 0.005); ball(c.m('buckle'), facing(b.p, b.n, [0.018, 0.0135, 0.003]), skinAt(c.t.torso, top), { rows: 3, cols: 8, warp: (q) => q.multiplyScalar(1 / Math.max(Math.abs(q.x), Math.abs(q.y), 0.7)) });
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(c.t.legL.m('ankle', -0.03))],
});

registerPart({
  id: 'fencingjacket',
  slot: 'top',
  ...filed('steam-modern europe | modern'),
  label: 'Fencing jacket',
  about: 'A white jacket of cloth a blade does not go through, buckled down one side, close to the throat, cut to a point below the belt with a strap between the legs, and on the arm that holds the weapon a second skin of cloth.',
  walks: ['gentry', 'performer', 'learned', 'townsfolk'],
  tags: ['outer', 'thicksleeves'],
  channels: { main: { label: 'Canvas', color: '#f4f2ea' }, trim: { label: 'Straps & edging', color: '#c9c6ba' }, metal: { label: 'Buckles', color: '#b9bdc2', kind: 'metal' }, target: { label: 'Target cloth', color: '#d2d6d8', kind: 'metal' }, ink: { ...INK, color: '#6f7278' } },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer - 0.004, fit: Fit = () => O, nk = t.m('neckBase', 0.002), hem = (th: number) => t.m('hips', 0.03 - 0.075 * Math.pow(near(th, FRONT, 0.9), 1.3));
    c.loft('main', t, { from: hem, to: () => nk, rows: 38, cols: 48, lipStart: 0.006, offset: O });
    c.loft('main', t, { from: nk - 0.008 / L, to: t.m('neckMid', 0.01), steps: 6, cols: 36, tear: false, lipEnd: 0.005, offset: (k) => lerp(O, 0.0095, k) });
    // the lap down the weapon side, three straps with buckles over it
    const e = FRONT - 0.7;
    ridge(c, 'main', t, hem(e) + 0.01 / L, nk - 0.004 / L, e, 0.035, (_k, th, tt) => fit(th, tt), 0.003, 34);
    for (let i = 0; i < 4; i++) { if (c.ragged && i === 1) continue; const y = lerp(t.m('belt', 0.03), t.m('chest', 0.06), i / 3); band(c, 'trim', t, y - 0.008 / L, y + 0.008 / L, O + 0.003, 0.002, { theta: [e - 0.2, e + 0.2], cols: 6, tear: false }); const q = on(t, y, e + 0.05, O + 0.0068); ball(c.m('metal'), facing(q.p, q.n, [0.0105, 0.0115, 0.0025]), skinAt(t, y), { rows: 3, cols: 8, warp: (p) => p.multiplyScalar(1 / Math.max(Math.abs(p.x), Math.abs(p.y), 0.7)) }); }
    // the target: a paler vest over the trunk
    if (!c.torn) { const arms: Line = (th) => t.m('collar', 0.0 - 0.13 * (near(th, 0, 1.0) + near(th, Math.PI, 1.0))); c.loft('target', t, { from: (th) => Math.max(hem(th) + 0.012 / L, t.m('belt', -0.03)), to: (th) => Math.min(arms(th), nk - 0.01 / L), theta: [e + 0.06, e + TAU - 0.06], rows: 26, cols: 44, tear: false, lipStart: 0.002, lipEnd: 0.002, offset: () => O + 0.0018 }); }
    c.loft('trim', t, { from: (th) => hem(th) - 0.001 / L, to: (th) => hem(th) + 0.01 / L, steps: 3, cols: 52, tear: false, offset: (k) => O + 0.0006 + 0.0016 * Math.sin(Math.PI * k) });
    bodyLines(c, 'ink', () => O + 0.0016, t.m('belt', 0.0), { front: 0 });
    const w = arm.m('wrist', -0.006), sl = fitted(c, O - 0.002, { tight: 0.003, slack: 0.005, folds: 0.003 });
    fittedSleeves(c, 'main', w, sl, { ink: 'ink', neck: () => nk });
    c.sides((side) => { const tube = c.tube('arm', side); band(c, 'trim', tube, w - 0.02 / AL, w + 0.002 / AL, sl(0, w) + 0.0004, 0.002); if (side === 'R') c.loft('trim', tube, { from: arm.m('shoulder', 0.05), to: arm.m('elbow', 0.03), theta: [150 * DEG, 330 * DEG], rows: 12, cols: 12, tear: false, offset: (_k, th, y) => sl(th, y) + 0.0014 }); });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.03), c.t.torso.m('neckBase', -0.004)), ...armCover(c.t.armL.m('wrist', -0.008))],
});

registerPart({
  id: 'fencingmask',
  slot: 'mask',
  ...filed('steam-modern europe | modern'),
  label: 'Fencing mask',
  about: 'A mask of fine steel mesh over the whole face with a stiff white bib below it for the throat: two people in these look alike from the first salute, and only their feet give them away.',
  walks: ['gentry', 'performer', 'learned', 'townsfolk'],
  tags: ['rigid', 'eyes'],
  channels: { main: { label: 'Mesh', color: '#2a2d31', kind: 'metal' }, wire: { label: 'Wires', color: '#8f959b', kind: 'metal' }, bib: { label: 'Bib & rim', color: '#f1efe7' } },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), nose = noseClear(c), S = eggShell(c, 0.03), W = 1.42, top = 0.86, F: Fit = (th, t) => Math.max(S(th, t), nose(th, t) + 0.014 * hs, hairOffsetAt(c, t, th) + 0.004 * hs) + 0.02 * hs * near(th, FRONT, 1.25) * Math.sin(Math.PI * clamp(t / top, 0, 1));
    const up = (th: number) => top - 0.12 * Math.pow(Math.abs(th - FRONT) / W, 3);
    c.loft('main', 'head', { from: 0.05, to: up, theta: [FRONT - W, FRONT + W], rows: 16, cols: 34, tear: false, offset: (_k, th, t) => F(th, t) });
    // the mesh, drawn as a grid of wires that stand on it
    for (let i = 1; i < 12; i++) { if (c.ragged && i === 7) continue; const a = FRONT + lerp(-W, W, i / 12); piping(c, 'wire', 'head', (f) => [lerp(0.06, up(a) - 0.01, f), a], (th, t) => F(th, t) + 0.0004 * hs, 0.0013 * hs, 14, 3); }
    for (let i = 1; i < 11; i++) { if (c.ragged && i === 4) continue; const t = lerp(0.05, top - 0.03, i / 11); piping(c, 'wire', 'head', (f) => [t, lerp(FRONT - W + 0.02, FRONT + W - 0.02, f)], (th, y) => F(th, y) + 0.0004 * hs, 0.0013 * hs, 26, 3); }
    const rim = [...spread(-1, 1, 20).map((u) => [0.05, FRONT + u * W]), ...spread(0.12, 0.92, 8).map((v) => [lerp(0.05, up(FRONT + W), v), FRONT + W]), ...spread(1, -1, 20).map((u) => [up(FRONT + u * W), FRONT + u * W]), ...spread(0.92, 0.12, 8).map((v) => [lerp(0.05, up(FRONT - W), v), FRONT - W])].map(([t, a]) => { const q = onHead(c, t, a, 0); return q.p.addScaledVector(q.n, F(a, t)); });
    sweep(c.m('bib'), rim, 0.0058 * hs, hd, { closed: true, cols: 6 });
    // the bib: down over the throat, moving with the head
    const G0 = topGap(c) + 0.014, t = c.t.torso;
    sheet(c.m('bib'), 8, 20, (u, v, q) => { const a = FRONT + (u * 2 - 1) * lerp(1.15, 0.8, v), p = onHead(c, 0.06, a, 0), s = p.p.addScaledVector(p.n, F(a, 0.06)), low = on(t, t.m('collar', -0.045), a, G0 + 0.012).p; q.copy(s).lerp(low, v * (1 - 0.25 * Math.pow(Math.abs(u * 2 - 1), 2.4))); q.z += 0.018 * Math.sin(Math.PI * v) * near(a, FRONT, 1.1); }, () => hd, new Vector3(0, 0, 1));
    // the spring over the back of the head
    if (!c.torn) sweep(c.m('main'), spread(0, 1, 11).map((f) => { const q = f < 0.4 ? [lerp(top, 1, f / 0.4), FRONT] : [lerp(1, 0.55, (f - 0.4) / 0.6), BACK], p = onHead(c, q[0], q[1], 0); return p.p.addScaledVector(p.n, Math.max(hairOffsetAt(c, q[0], q[1]), S(q[1], q[0]) * 0.4) + 0.004 * hs); }), (): [number, number] => [0.011 * hs, 0.0016 * hs], hd, { cols: 6, caps: true, up: X });
  },
});

registerPart({
  id: 'motoarmour',
  slot: 'harness',
  ...filed('modern scifi wasteland'),
  label: 'Motocross armour',
  about: 'A breastplate and a back plate of moulded plastic with vents, a cup on each shoulder, hung on straps over the jersey: what the track throws up with the wheel in front hits this instead.',
  walks: ['rogue', 'performer', 'traveller', 'labourer'],
  tags: ['armor'],
  channels: { main: { label: 'Plates', color: '#e9e6dc', kind: 'plastic' }, panel: { label: 'Inlays', color: '#d8402c', kind: 'plastic' }, strap: { label: 'Straps & vents', color: '#1c1d21', kind: 'rubber' }, metal: { label: 'Buckles', color: '#a9adb3', kind: 'metal' } },
  build(c) {
    const t = c.t.torso, L = t.length, d = c.d, ease = topEase(c), A = topGap(c) + 0.007, y0 = t.m('waist', 0.0), y1 = t.m('collar', -0.022), sk = torsoSkin(c);
    // the plate: broad at the chest, stepped in over the stomach
    const plate = (mid: number, wide: number, ch: string, a: number, b: number, up: number, narrow = 1) => c.loft(ch, t, { from: a, to: b, theta: [-1, 1], rows: 20, cols: 16, tear: false, lipStart: 0.005, lipEnd: 0.005, warp: (p, _k, u, tt) => { const f = (tt - y0) / (y1 - y0), w = wide * narrow * (0.62 + 0.38 * smoothstep(0.3, 0.5, f)) * (1 - 0.34 * smoothstep(0.8, 1, f)), th = mid + u * w, q = on(t, tt, th, A + ease(th, tt) + up + 0.008 * (1 - u * u * u * u) + 0.0045 * smoothstep(0.42, 0.47, f)); p.copy(q.p); } });
    plate(FRONT, 0.98, 'main', y0, y1, 0); plate(BACK, 0.9, 'main', y0, y1, 0);
    plate(FRONT, 0.98, 'panel', t.m('chest', -0.075), t.m('chest', -0.045), 0.0026, 0.96); plate(FRONT, 0.98, 'panel', t.m('chest', 0.01), t.m('chest', 0.075), 0.0026, 0.34); plate(BACK, 0.9, 'panel', t.m('chest', -0.12), t.m('chest', 0.07), 0.0026, 0.2);
    for (const mid of [FRONT, BACK]) for (const s of [1, -1]) for (let i = 0; i < 3; i++) if (!(c.ragged && i === 1)) piping(c, 'strap', t, (f) => [t.m('chest', 0.045 - 0.026 * i - 0.012 * f), mid + s * lerp(0.4, 0.72, f)], (th, tt) => A + ease(th, tt) + 0.0115, 0.0036, 6, 5);
    // straps at the sides, over the shoulders the two plates hang from the cups
    for (const s of [1, -1]) for (const y of [t.m('waist', 0.03), t.m('ribs', 0.03)]) if (!(c.torn && s > 0)) { const c0 = s > 0 ? 0 : Math.PI; band(c, 'strap', t, y - 0.012 / L, y + 0.012 / L, 0, 0, { theta: [c0 - 0.85, c0 + 0.85], cols: 14, tear: false, offset: (_k, th, tt) => A + ease(th, tt) - 0.001 }); const q = on(t, y, c0 + s * 0.45, A + ease(c0, y) + 0.003); ball(c.m('metal'), facing(q.p, q.n, [0.013, 0.013, 0.004]), sk(q.p), { rows: 3, cols: 8, warp: (p) => p.multiplyScalar(1 / Math.max(Math.abs(p.x), Math.abs(p.y), 0.7)) }); }
    for (const s of [1, -1]) {
      const keys = [on(t, t.m('collar', -0.06), FRONT + s * 0.5, A + 0.01), on(t, t.m('shoulder', 0.02), FRONT + s * 0.86, A + 0.008), on(t, t.m('collar', 0.0), s > 0 ? 0 : Math.PI, A + 0.004), on(t, t.m('shoulder', 0.02), BACK - s * 0.86, A + 0.008), on(t, t.m('collar', -0.06), BACK - s * 0.5, A + 0.01)];
      keys[2].p.set(s * (d.shX - 0.062), Math.max(keys[2].p.y, d.shoulderY + 0.055 + topLayer(c)), -0.004); keys[2].n.set(0, 1, 0);
      ribbon(c.m('strap'), keys, 0.02, 0.004, sk);
    }
    c.sides((side, sgn) => {
      if (c.torn && sgn < 0) return;
      const tube = c.tube('arm', side), arm = c.t.armL, g = (c.has('top', 'thicksleeves') ? LAYER.outer : topGap(c)) + 0.012, cup = (ch: string, a: number, b: number, w: number, up: number) => c.loft(ch, tube, { from: arm.m('shoulder', a), to: arm.m('shoulder', b), theta: [90 * DEG - w, 90 * DEG + w], rows: 9, cols: 16, tear: false, lipStart: 0.005, lipEnd: 0.006, offset: (k, th) => g + up + 0.01 * Math.sin(Math.PI * Math.min(1, k * 0.8 + 0.1)) - 0.006 * Math.pow(Math.abs(th - 90 * DEG) / w, 3) });
      cup('main', 0.0, 0.115, 1.25, 0); cup('panel', 0.05, 0.075, 1.1, 0.0026);
    });
  },
});

registerPart({
  id: 'motohelmet',
  slot: 'hat',
  ...filed('modern scifi wasteland'),
  label: 'Motocross helmet',
  about: 'A helmet with a long peak against the mud and a chin that juts out like a jaw, and a pair of goggles strapped across the gap between them.',
  walks: ['rogue', 'performer', 'traveller', 'labourer'],
  tags: ['closed'],
  channels: { main: { label: 'Shell', color: '#e9e6dc', kind: 'plastic' }, panel: { label: 'Peak & flashes', color: '#d8402c', kind: 'plastic' }, trim: { label: 'Vents, strap & goggles', color: '#17181b', kind: 'rubber' }, lens: { label: 'Pane', color: '#6f7f8c', kind: 'glass' } },
  hat: { hair: 'hide', hidesEars: true },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), head = c.t.head, S = eggShell(c, 0.036), p1 = head.m('brow') + 0.08, p0 = head.m('nose') + 0.02, low = 0.06, A = 64;
    const line = (th: number) => { const f = fromFront(th); return lerp(p1, low, smoothstep(A, A + 9, f)); };
    c.loft('main', 'head', { from: line, to: 1, rows: 30, cols: 72, tear: false, lipStart: 0.008, offset: (_k, th, t) => S(th, t) });
    // the chin: out from the shell in a wedge, with a mouth of vents
    const jut: Fit = (th, t) => S(th, t) + 0.042 * hs * Math.pow(near(th, FRONT, 1.05), 0.9) * Math.sin(Math.PI * clamp((t - low + 0.05) / (p0 - low + 0.12), 0, 1));
    c.loft('main', 'head', { from: low, to: (th) => p0 - 0.03 * near(th, FRONT, 0.5), theta: [FRONT - (A + 9) * DEG, FRONT + (A + 9) * DEG], rows: 10, cols: 30, tear: false, lipStart: 0.006, lipEnd: 0.01, offset: (_k, th, t) => jut(th, t) });
    for (const s of [-1, 0, 1]) c.loft('trim', 'head', { from: 0.13, to: 0.23, theta: [FRONT + s * 0.27 - 0.095, FRONT + s * 0.27 + 0.095], steps: 3, cols: 4, tear: false, offset: (_k, th, t) => jut(th, t) + 0.0012 * hs });
    for (const s of [1, -1]) { c.loft('panel', 'head', { from: (th) => 0.2 + 0.12 * Math.abs(th - (FRONT + s * 1.75)), to: (th) => 0.44 + 0.2 * Math.abs(th - (FRONT + s * 1.75)), theta: [FRONT + s * 1.75 - 0.52, FRONT + s * 1.75 + 0.52], rows: 5, cols: 12, tear: false, offset: (_k, th, t) => S(th, t) + 0.0012 * hs }); c.loft('panel', 'head', { from: 0.76, to: 0.93, theta: [FRONT + s * 1.15 - 0.3, FRONT + s * 1.15 + 0.3], rows: 5, cols: 8, tear: false, offset: (_k, th, t) => S(th, t) + 0.0012 * hs }); }
    // the peak, long and turned up a little, with a rib down it
    if (!c.torn) { const w = 0.86, P = (u: number, v: number) => { const r = shellAt(c, S, p1 + 0.13 - 0.03 * u * u, FRONT + u * w, 0.003), f = v * (1 - 0.28 * u * u * u * u); return r.add(new Vector3(-0.1 * u * 0.12 * hs * f, (0.03 * f - 0.012 * f * f - 0.02 * u * u * f) * hs, 0.118 * hs * f)); }; for (const dir of [1, -1]) sheet(c.m('panel'), 8, 16, (u, v, q) => void q.copy(P(u * 2 - 1, v)).add(new Vector3(0, dir * 0.0022 * hs, 0)), () => hd, new Vector3(0, dir, 0)); sweep(c.m('panel'), spread(-1, 1, 17).map((u) => P(u, 1)), 0.0032 * hs, hd, { cols: 5, caps: true }); sweep(c.m('trim'), spread(0.05, 0.98, 7).map((v) => P(0, v).add(new Vector3(0, 0.003 * hs, 0))), (): [number, number] => [0.009 * hs, 0.003 * hs], hd, { cols: 5, caps: true, up: X }); }
    // goggles in the gap
    const nose = noseClear(c), g: Fit = (th, t) => Math.max(0.011 * hs, nose(th, t) + 0.006 * hs, S(th, t) - 0.012 * hs), m0 = p0 - 0.02, m1 = p1 + 0.01;
    c.loft('lens', 'head', { from: m0 + 0.03, to: m1 - 0.03, theta: [FRONT - 0.95, FRONT + 0.95], rows: 7, cols: 24, tear: false, offset: (_k, th, t) => g(th, t) + 0.006 * hs });
    for (const y of [m0 + 0.025, m1 - 0.025]) piping(c, 'trim', 'head', (f) => [y, FRONT + lerp(-1.0, 1.0, f)], (th, t) => g(th, t) + 0.005 * hs, 0.0062 * hs, 24, 5);
    for (const s of [1, -1]) piping(c, 'trim', 'head', (f) => [lerp(m0 + 0.025, m1 - 0.025, f), FRONT + s * 1.0], (th, t) => g(th, t) + 0.004 * hs, 0.0062 * hs, 6, 5);
    if (!c.ragged) c.loft('trim', 'head', { from: 0.5, to: 0.58, theta: [FRONT + A * DEG + 0.06, FRONT + TAU - A * DEG - 0.06], steps: 3, cols: 36, tear: false, offset: (_k, th, t) => S(th, t) + 0.0018 * hs });
  },
});

registerPart({
  id: 'waders',
  slot: 'bottom',
  ...filed('machine-modern europe | modern wasteland'),
  label: 'Fishing waders',
  about: 'Rubberised trousers that go up to the breast on a pair of braces and end in boots below, for standing in a river to the waist since six in the morning. When they leak they do it all at once.',
  walks: ['labourer', 'traveller', 'townsfolk', 'learned'],
  tags: ['trousers', 'bulky', 'bib'],
  channels: { main: { label: 'Rubber cloth', color: '#5b6148', kind: 'rubber' }, trim: { label: 'Patches & hem', color: '#43483a', kind: 'rubber' }, brace: { label: 'Braces & belt', color: '#2b2622' }, metal: { label: 'Clips', color: '#c2c5c8', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, leg = c.t.legL, LL = leg.length, under = c.has('top', 'skirted') || c.has('top', 'armor'), ease = topEase(c), base = !c.wears('top') ? LAYER.bottom + 0.004 : under ? LAYER.top + 0.0015 : topLayer(c) + 0.0058, hips = t.m('hips');
    const W: Fit = (th, tt) => lerp(LAYER.bottom + 0.006, base + ease(th, tt), smoothstep(hips * 0.6, hips * 1.02, tt)) + 0.002 * Math.sin(th * 4 + tt * 16), line: Line = (th) => t.m('chest', under ? -0.18 : -0.03 - 0.03 * near(th, BACK, 1.6));
    c.loft('main', t, { from: 0, to: line, rows: 54, cols: 56, lipEnd: 0.007, offset: (_k, th, tt) => W(th, tt) });
    c.loft('trim', t, { from: (th) => line(th) - 0.02 / L, to: (th) => line(th) + 0.002 / L, steps: 3, cols: 52, tear: false, offset: (_k, th, tt) => W(th, tt) + 0.0018 });
    band(c, 'brace', t, t.m('waist', -0.03), t.m('waist', -0.004), 0, 0, { tear: false, steps: 3, offset: (k, th, tt) => W(th, tt) - 0.0015 + 0.003 * Math.sin(Math.PI * k) });
    const bk = on(t, t.m('waist', -0.017), FRONT, W(FRONT, t.m('waist')) + 0.004); ball(c.m('metal'), facing(bk.p, bk.n, [0.019, 0.015, 0.004]), skinAt(t, t.m('waist')), { rows: 3, cols: 8, warp: (p) => p.multiplyScalar(1 / Math.max(Math.abs(p.x), Math.abs(p.y), 0.7)) });
    if (!under) c.loft('trim', t, { from: t.m('waist', 0.03), to: t.m('chest', -0.07), theta: [FRONT - 0.42, FRONT + 0.42], rows: 6, cols: 12, tear: false, lipEnd: 0.004, lipStart: 0.002, offset: (_k, th, tt) => W(th, tt) + 0.0042 });
    // the braces, crossed behind
    if (!under) { const sk = torsoSkin(c), G1 = base + 0.0095; for (const s of [1, -1]) { if (c.torn && s < 0) continue; const y = line(FRONT) - 0.012 / L, keys = [on(t, y, FRONT + s * 0.5, W(FRONT, y) + 0.004), on(t, t.m('collar', -0.04), FRONT + s * 0.62, G1), on(t, t.m('collar', 0.0), s > 0 ? 0 : Math.PI, G1), on(t, t.m('shoulder', 0.0), BACK - s * 0.7, G1), on(t, line(BACK) - 0.012 / L, BACK + s * 0.24, W(BACK, y) + 0.004)]; keys[2].p.set(s * (c.d.shX - 0.075), Math.max(keys[2].p.y, c.d.shoulderY + 0.05 + topLayer(c)), -0.004); keys[2].n.set(0, 1, 0); ribbon(c.m('brace'), keys, 0.0165, 0.0034, sk); ball(c.m('metal'), facing(keys[0].p.clone().addScaledVector(keys[0].n, 0.003), keys[0].n, [0.013, 0.017, 0.004]), sk(keys[0].p), { rows: 3, cols: 8, warp: (p) => p.multiplyScalar(1 / Math.max(Math.abs(p.x), Math.abs(p.y), 0.7)) }); } }
    const end = leg.m('ankle', 0.012), knee = leg.m('knee', 0.01), fold = creases(leg, knee, BACK, 0.006), off: Fit = (th, y) => { const k = y / end, x = (y * LL) / 0.045 + 0.26 * Math.sin(th); return LAYER.bottom + 0.006 + 0.007 * smoothstep(0.05, 0.4, k) + (y > 0 ? fold(th, y) : 0) + 0.006 * smoothstep(0.78, 0.86, k) * (1 - smoothstep(0.95, 0.99, k)) * Math.pow(x - Math.floor(x), 1.4); };
    trouserLegs(c, 'main', end, (_k, th, y) => off(th, y), 0.006, finer(leg, knee, 28, 0.14), c.torn);
    c.sides((side, sgn) => { const tube = c.tube('leg', side); c.loft('trim', tube, { from: leg.m('knee', -0.07), to: leg.m('knee', 0.09), theta: [FRONT - 0.8, FRONT + 0.8], rows: 9, cols: 12, tear: false, lipStart: 0.002, lipEnd: 0.002, offset: (_k, th, y) => off(th, y) + 0.0018 }); legLines(c, 'ink', tube, sgn, off, end, { stack: true, knee: false }); if (c.ragged && sgn > 0) patch(c, 'trim', tube, leg.m('calf', 0.02), leg.m('calf', 0.07), FRONT + 0.3, FRONT + 1.0, (_k, th, y) => off(th, y), 0.002, 4); });
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.05)), ...legCover(c.t.legL.m('ankle', 0.0))],
});

registerPart({
  id: 'swimcap',
  slot: 'hat',
  ...filed('machine-modern | modern scifi'),
  label: 'Swimming cap',
  about: 'A cap of stretched rubber down to the brow and over the ears that makes everybody look like an egg with a purpose.',
  walks: ['townsfolk', 'performer', 'guard'],
  channels: { main: { label: 'Rubber', color: '#d8402c', kind: 'rubber' }, stripe: { label: 'Stripe', color: '#f2efe6', kind: 'rubber' } },
  hat: { hair: 'hide' },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), head = c.t.head, t0 = head.m('hatLine') - 0.05, g = 0.0032 * hs, edge = (th: number) => lerp(t0, 0.33, smoothstep(58, 132, fromFront(th)));
    dome(c, 'main', edge, (k, th) => g + 0.0012 * hs * Math.sin(th * 9 + k * 7) * (1 - k) * k, undefined, 44, 18);
    piping(c, 'main', 'head', (f) => [edge(f * TAU) + 0.004, f * TAU], g + 0.0004 * hs, 0.0021 * hs, 56, 4);
    if (!c.ragged) sweep(c.m('stripe'), [...spread(t0 + 0.05, 1, 10).map((t) => onHead(c, t, FRONT, (g + 0.0004 * hs) / hs).p), ...spread(0.98, 0.4, 10).map((t) => onHead(c, t, BACK, (g + 0.0004 * hs) / hs).p)], (): [number, number] => [0.012 * hs, 0.001 * hs], hd, { cols: 5, caps: true, up: X });
  },
});

registerPart({
  id: 'swimgoggles',
  slot: 'glasses',
  ...filed('modern scifi'),
  label: 'Swimming goggles',
  about: 'Two small cups that sit in the hollows of the eyes, a cord across the nose and a double strap round the head. They leave rings that last until lunch.',
  walks: ['townsfolk', 'performer', 'guard'],
  channels: { main: { label: 'Cups & strap', color: '#1d3f6e', kind: 'rubber' }, lens: { label: 'Lenses', color: '#4f7fa8', kind: 'glass', opacity: 0.6 } },
  build(c) {
    const f = G.fit(c, { wrap: 12, tilt: 3, out: 0.001 }), hs = f.hs, head = c.t.head, hd = c.rigid('Head'), shape: G.Shape = (phi) => G.superellipse(0.86, 0.56, 2.4)(phi);
    const tube = (channel: string, sgn: number, prof: [number, number][]) => lathe(c.m(channel), prof.map(([r, y]) => [r, y * hs] as [number, number]), f.M(sgn), hd, { cols: 22, warp: (p, a) => { const k = shape(G.phiOf(sgn, a)) * f.W; p.x *= k; p.z *= k; } });
    for (const sgn of [1, -1]) { G.lens(c, f, sgn, shape, 'lens', 0.97, 0.001 * hs); tube('main', sgn, [[1.05, -0.013], [1.22, -0.012], [1.2, -0.004], [1.08, 0.002], [0.97, 0.002], [0.95, 0.0]]); }
    const a = G.rimAt(f, 1, shape, 0.14 * f.W, 180, -0.004 * hs), b = G.rimAt(f, -1, shape, 0.14 * f.W, 180, -0.004 * hs), mid = a.clone().lerp(b, 0.5);
    mid.z = Math.max(mid.z + 0.002 * hs, onHead(c, head.tOf(mid.y), FRONT, 0.004).p.z);
    sweep(c.m('main'), [a, mid, b], 0.0026 * hs, hd, { cols: 6, caps: true });
    // the strap: two cords that part behind the ears
    const te = head.m('eyes'), a0 = 58, off = (th: number, t: number) => Math.max(hairOffsetAt(c, t, th), c.has('hat', 'swim') ? 0.004 * hs : 0) + 0.0048 * hs, y = (deg: number, s: number) => te + 0.01 + 0.09 * smoothstep(60, 100, deg) + s * 0.055 * smoothstep(80, 150, deg);
    for (const s of c.ragged ? [1] : [1, -1]) piping(c, 'main', 'head', (k) => { const deg = lerp(a0, 360 - a0, k), q = deg > 180 ? 360 - deg : deg; return [y(q, s), G.FRONT + deg * DEG]; }, (th, t) => off(th, t), 0.0026 * hs, 60, 4);
    for (const sgn of [1, -1]) { const th = G.FRONT - sgn * a0 * DEG, t = y(a0, 0), q = onHead(c, t, th, 0); q.p.addScaledVector(q.n, off(th, t)); sweep(c.m('main'), [G.rimAt(f, sgn, shape, 0.16 * f.W, 0, -0.004 * hs), q.p], (): [number, number] => [0.0044 * hs, 0.0016 * hs], hd, { cols: 6, up: Y, caps: true }); }
  },
});

export const FIXTURE_PRESETS: Record<string, FlexoidConfig> = {
  // serves underarm once a match, and only then
  Tennisplayer: {
    features: 'lean', build: 'athletic', age: 'adult', frame: 'feminine',
    colors: { skin: '#d79c70', hair: '#9a6a34', eyes: '#4b7086' },
    parts: { hair: 'ponytail', hat: 'headband', top: 'tennisdress', bottom: 'briefs', boots: 'sneakers', arms: 'smartband' },
  },
  // spits, taps both shoes, and waits
  Batter: {
    features: 'round', build: 'athletic', age: 'adult',
    colors: { skin: '#8a5a3a', hair: '#17100c', eyes: '#2e1f15' },
    parts: { hair: 'short', beard: 'goatee', hat: 'battinghelmet', top: 'ballshirt', bottom: 'ballpants', boots: 'sneakers', gloves: 'fingerless' },
  },
  // has eleven of the front teeth left, between them
  Icewinger: {
    features: 'square', build: 'athletic', age: 'adult',
    colors: { skin: '#eebfa2', hair: '#7a5232', eyes: '#5c7f96' },
    parts: { hair: 'mullet', hat: 'hockeyhelmet', top: 'hockeysweater', bottom: 'hockeypants', boots: 'iceskates', gloves: { id: 'boxing', colors: { main: '#1f5a4a' } } },
  },
  // is asked to stand here and let nobody past, and does
  Linebacker: {
    features: 'broad', build: 'heroic', age: 'adult',
    body: { height: 1.94 },
    colors: { skin: '#7a4c30', hair: '#120d0a', eyes: '#2a1c12' },
    parts: { hair: 'buzz', hat: 'gridhelmet', top: 'gridjersey', bottom: 'gridpants', boots: 'sneakers', gloves: 'handwraps' },
  },
  // will do that last run again
  Snowboarder: {
    features: 'heart', build: 'athletic', age: 'adult', frame: 'feminine',
    colors: { skin: '#d9a27a', hair: '#d8b070', eyes: '#557a6a' },
    parts: { hair: 'plaits', hat: 'snowhelmet', top: 'anorak', bottom: 'snowtrousers', boots: 'skiboots', gloves: 'mittens', back: 'snowboard' },
  },
  // talks to the horse, and to nobody else before ten
  Showjumper: {
    features: 'long', build: 'slight', age: 'adult', frame: 'feminine',
    colors: { skin: '#efc6ae', hair: '#6a4226', eyes: '#566f60' },
    parts: { hair: 'bun', hat: 'ridinghat', top: { id: 'blazer', colors: { main: '#1e2430' } }, bottom: 'jodhpurs', boots: { id: 'tall', colors: { main: '#17151a' } }, gloves: 'short' },
  },
  // bows, and then is suddenly somewhere else
  Fencer: {
    features: 'fine', build: 'athletic', age: 'adult',
    colors: { skin: '#e0b08e', hair: '#231a14', eyes: '#4a3c2e' },
    parts: { hair: 'short', top: 'fencingjacket', bottom: { id: 'ballpants', colors: { main: '#f4f2ea', stripe: '#f4f2ea', sock: '#f4f2ea', ring: '#f4f2ea' } }, boots: { id: 'sneakers', colors: { main: '#f4f2ea' } }, gloves: 'short', mask: 'fencingmask' },
  },
  // has broken both collar bones, on different Sundays
  Dirtbiker: {
    features: 'even', build: 'athletic', age: 'adult',
    colors: { skin: '#d59a70', hair: '#3a2414', eyes: '#4f6a72' },
    parts: { hair: 'short', hat: 'motohelmet', top: { id: 'cyclejersey', colors: { main: '#d8402c' } }, bottom: 'trailtrousers', boots: 'combat', gloves: 'tactical', harness: 'motoarmour', legs: 'kneepads' },
  },
  // has caught nothing since April and is entirely content
  Flyfisher: {
    features: 'round', build: 'average', age: 'elder',
    colors: { skin: '#e2a988', hair: '#b0aaa0', eyes: '#56707c' },
    parts: { hair: 'short', beard: 'full', hat: 'bucket', top: 'longsleeve', bottom: 'waders', boots: 'wellies', hip: 'fannypack' },
  },
  // counts the tiles, and has never got them all
  Lapswimmer: {
    features: 'even', build: 'athletic', age: 'adult', frame: 'feminine',
    colors: { skin: '#c98c66', hair: '#241810', eyes: '#3c2c20' },
    parts: { hair: 'bob', hat: 'swimcap', glasses: 'swimgoggles', top: 'swimsuit', bottom: 'briefs' },
  },
};
