import { Vector3 } from 'three';
import { sweep } from '../core/builder';
import { DEG, lerp, noise1, smoothstep, TAU } from '../core/math';
import { ball, facing, lathe, sheet } from '../core/prims';
import type { FlexoidConfig } from '../config';
import { registerPart } from './types';
import { BACK, band, FRONT, HIP_LENGTH, INK, LAYER, legCover, near, piping, ridge, seat, seatCover, skinAt, skirt, skirtLines, SkirtOpts, spread, strokes, torsoEase, torsoStrokes, trouserLegs, underBriefs, underBriefsCovers } from './util';
import { armCover, bodice, bustLines, cuffs, Fit, fitted, fittedSleeves, neckline, rims, strapLine, torsoCover } from './tops';
import { bootCovers, BootSpec, collar as bootCollar, onUpper, seam, shaft, shoe, sole as bootSole, upper, welt } from './boots';
import { bandFrame, brim, dome, gapOf, hoop, lineOf, overTop, rivets as headRivets } from './hats';
import { noseClear } from './modern';
import { on } from './gear';
import { capeSkin, cloak } from './capes';
import { overSkirts } from './historic';
import { filed } from './worlds';

/**
 * More of the ancient world: the helmet of the arena, a traveller's broad hat, the soft cap and the pointed shoes of the
 * empire in the east, a felt coat for the saddle, and what was worn across the ocean before anybody came to look: a cloth
 * round the hips, a cape knotted at the shoulder, a coat of cotton that turns an arrow.
 */

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const _p = new Vector3(), _n = new Vector3();

registerPart({
  id: 'gladiatorhelm',
  slot: 'hat',
  ...filed('ancient mediterranean | fantasy wasteland'),
  label: 'Helmet of the arena',
  about: 'A heavy helmet of bronze shut over the whole face, two round windows of pierced metal to see through, a broad brim all round that turns a blow aside and a tall crest with a fringe of feathers along it: made to be known from the top row, and to breathe in badly.',
  walks: ['guard', 'performer', 'rogue'],
  tags: ['closed'],
  channels: { main: { label: 'Bronze', color: '#b08a45', kind: 'metal' }, trim: { label: 'Tinned rims', color: '#c8c6bb', kind: 'metal' }, crest: { label: 'Feathers', color: '#a5282a', kind: 'fur' }, ink: { ...INK, label: 'Holes' } },
  hat: { hair: 'hide', line: 0.7, hidesEars: true },
  build(c) {
    c.whole();
    const hs = c.d.hs, hd = c.rigid('Head'), line = lineOf(c), g = gapOf(c, line - 0.03) + 0.008 * hs, nose = noseClear(c), eyes = c.t.head.m('eyes'), H = c.t.head.length;
    // the face stands off as one curve, over the nose
    const off = (th: number, t: number) => Math.max(g, g + 0.018 * hs * Math.pow(near(th, FRONT, 1.25), 1.2), nose(th, t) + 0.004 * hs);
    const rim = (th: number) => 0.0 + 0.05 * near(th, FRONT, 0.7) * (1 - near(th, FRONT, 0.25));
    dome(c, 'main', rim, (_k, th, t) => off(th, t), undefined, 48, 26);
    piping(c, 'trim', 'head', (f) => [rim(f * TAU) + 0.004, f * TAU], (th, t) => off(th, t) + 0.0006, 0.0042 * hs, 48, 5);
    // the two halves of the visor meet down the nose; a band across the brow with rivets
    piping(c, 'trim', 'head', (f) => [lerp(rim(FRONT) + 0.012, line - 0.02, f), FRONT], (th, t) => off(th, t) + 0.0004, 0.0032 * hs, 14, 5);
    hoop(c, 'trim', line - 0.028, line + 0.012, (th, t) => off(th, t) + 0.0006, 0.0022 * hs, 44);
    // the windows: a raised ring with a grid of holes in it
    const T = c.t.head, W = (a: number, r: number, s: number, lift: number): Vector3 => { const th = FRONT + s * 0.42 + (r * Math.cos(a)) / (0.1 * hs), t = eyes + (r * Math.sin(a)) / H; T.surf(t, th, _p, _n); return _p.clone().addScaledVector(_n, off(th, t) + lift); };
    for (const s of [1, -1]) {
      sweep(c.m('trim'), spread(0, TAU * (19 / 20), 20).map((a) => W(a, 0.0225 * hs, s, 0.001 * hs)), 0.0036 * hs, hd, { closed: true, cols: 6 });
      for (const [r, n] of [[0, 1], [0.0078, 6], [0.0152, 11]] as const) for (let i = 0; i < n; i++) { const a = (i / n) * TAU + r * 40, p = W(a, r * hs, s, 0.0008 * hs); ball(c.m('ink'), facing(p, _n.clone(), [0.0027 * hs, 0.0027 * hs, 0.0012 * hs]), hd, { rows: 3, cols: 6 }); }
      // breaths in the cheek
      for (let i = 0; i < 3; i++) headRivets(c, 'ink', 1, () => [0.17 + 0.05 * i, FRONT + s * (0.26 + 0.07 * i)], off(FRONT + s * 0.3, 0.2) + 0.0006, 0.0028 * hs);
    }
    // the brim: high over the brow, down behind
    const m = bandFrame(c, line + 0.004, off(0, line), { tilt: 5 }), bent = c.torn ? 0.07 : 0;
    brim(c, m, { r1: 1.44, y: (r) => 0.006 - 0.02 * Math.pow(Math.max(0, r - 1) / 0.44, 1.3), thick: 0.006, sweat: false, cols: 44, warp: (p, a) => { const k = Math.max(0, Math.hypot(p.x, p.z) - 1) / 0.44; p.z *= 1 + 0.04 * k; p.y += k * (0.03 * Math.max(0, Math.sin(a)) - 0.035 * Math.max(0, -Math.sin(a)) + bent * Math.exp(-Math.pow((a - 0.7) / 0.4, 2))); } });
    lathe(c.m('trim'), [[1.42, -0.02], [1.462, -0.021], [1.468, -0.014], [1.462, -0.008], [1.42, -0.008]], m, hd, { cols: 44, warp: (p, a) => { p.z *= 1.04; p.y += 0.03 * Math.max(0, Math.sin(a)) - 0.035 * Math.max(0, -Math.sin(a)) + bent * Math.exp(-Math.pow((a - 0.7) / 0.4, 2)); } });
    // the crest: a fin of bronze that rises to the front and hooks over, the feathers standing along its edge
    const n = 18, foot = overTop(c, line + 0.075, line + 0.03, g + 0.002, n), c0 = c.t.head.pos(line, FRONT, new Vector3()).setZ(0), high = (f: number) => hs * (0.03 + 0.05 * Math.pow(Math.sin(Math.PI * lerp(0.2, 0.98, f)), 0.9) * (1.15 - 0.5 * f)), out = foot.map((p) => p.clone().sub(c0).setX(0).normalize());
    sweep(c.m('main'), foot.map((p, i) => p.clone().addScaledVector(out[i], high(i / n) / 2)), (f): [number, number] => [0.0055 * hs, high(f) / 2], hd, { cols: 8, caps: true, up: X });
    sweep(c.m('trim'), foot.map((p, i) => p.clone().addScaledVector(out[i], high(i / n))), 0.0048 * hs, hd, { cols: 6, caps: true });
    for (let i = 0; i <= n; i++) for (const q of i < n ? [0, 0.5] : [0]) { if (c.ragged && c.rand(i * 2 + q * 2) < (c.torn ? 0.55 : 0.2)) continue; const f = (i + q) / n, a = foot[i].clone().lerp(foot[Math.min(n, i + 1)], q), u = out[i].clone().lerp(out[Math.min(n, i + 1)], q).normalize(), b = a.addScaledVector(u, high(f)), l = hs * (0.036 + 0.008 * Math.sin(i * 2.4)); sweep(c.m('crest'), [b, b.clone().addScaledVector(u, l * 0.55), b.clone().addScaledVector(u, l).add(new Vector3(0, 0, -0.006 * hs))], (k): [number, number] => [0.0062 * hs * (1 - 0.75 * k), 0.0075 * hs * Math.pow(Math.max(0.05, Math.sin(Math.PI * lerp(0.25, 0.95, k))), 0.6)], hd, { cols: 6, caps: true, up: X }); }
  },
});

registerPart({
  id: 'petasos',
  slot: 'hat',
  ...filed('ancient mediterranean'),
  label: 'Traveller\'s broad hat',
  about: 'A hat of pale felt with a low round crown and a wide flat brim that has given way a little to the weather, a cord from it under the chin, by which it hangs down the back in a town: a messenger, a horseman, a god who does not want to be known.',
  walks: ['traveller', 'labourer', 'learned', 'townsfolk', 'performer', 'rogue'],
  channels: { main: { label: 'Felt', color: '#cbb78f', kind: 'felt' }, band: { label: 'Band & binding', color: '#7a3b28', kind: 'cloth' }, cord: { label: 'Cord', color: '#4a3524', kind: 'leather' } },
  hat: { hair: 'tuck', line: 0.74 },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), line = lineOf(c), g = gapOf(c, line), m = bandFrame(c, line, g, { tilt: -5 });
    brim(c, m, { r1: 1.82, n: 8, y: (r) => 0.004 + 0.016 * Math.pow(Math.max(0, r - 1) / 0.8, 2), edge: 'band', cols: 48, warp: (p, a) => { const k = Math.min(1, Math.max(0, Math.hypot(p.x, p.z) - 1) / 0.8); p.y += k * k * (0.018 * Math.sin(a * 2 + 0.6) + 0.012 * noise1(a * 2.1 + 3) - (c.ragged ? 0.05 * Math.exp(-Math.pow((a - 2.2) / 0.5, 2)) : 0) - (c.torn ? 0.07 * Math.exp(-Math.pow((a - 5.2) / 0.4, 2)) : 0)); } });
    lathe(c.m('main'), [[1.02, 0.004], [1.025, 0.03], [0.97, 0.07], [0.82, 0.1], [0.56, 0.121], [0.26, 0.129], [0.1, 0.131], [0.075, 0.142], [0.04, 0.149], [0, 0.15]], m, hd, { cols: 36 });
    lathe(c.m('band'), [[1.02, 0.005], [1.04, 0.007], [1.04, 0.019], [1.02, 0.021]], m, hd, { cols: 36 });
    for (const s of [1, -1]) piping(c, 'cord', 'head', (f) => [lerp(line - 0.02, 0.02, Math.pow(f, 0.9)), FRONT + s * lerp(82, 3, Math.pow(f, 1.6)) * DEG], (_th, t) => (t > 0.3 ? g : 0.0035) * 0 + lerp(0.0035, g, smoothstep(0.1, 0.55, t)), 0.0022 * hs, 14, 5);
    const k = c.t.head; k.surf(0.02, FRONT, _p, _n); if (!c.torn) ball(c.m('cord'), facing(_p.clone().addScaledVector(_n, 0.0045), _n, [0.0068 * hs, 0.0062 * hs, 0.005 * hs]), hd, { rows: 4, cols: 7 });
  },
});

registerPart({
  id: 'softcap',
  slot: 'hat',
  ...filed('ancient mideast | ancient steppe'),
  label: 'Soft tall cap',
  about: 'A tall cap of soft felt whose top falls over to one side, long flaps down over the ears that can be drawn across the mouth against the dust, a woven band round the brow: a rider of the empire in the east, a groom, an archer, a satrap out of his robes.',
  walks: ['guard', 'traveller', 'gentry', 'labourer', 'townsfolk', 'learned'],
  channels: { main: { label: 'Felt', color: '#c9a24a', kind: 'felt' }, trim: { label: 'Woven band', color: '#7a2f38', kind: 'braid' }, ink: INK },
  hat: { hair: 'tuck', line: 0.72, hidesEars: true },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), line = lineOf(c), g = gapOf(c, line - 0.03) + 0.004, m = bandFrame(c, line - 0.005, g, { tilt: -8 });
    // the crown goes up and falls over to the front and the right, in two folds
    const rings: [number, number][] = [[1.0, -0.012], [1.03, 0.03], [1.0, 0.075], [0.9, 0.12], [0.74, 0.16], [0.58, 0.19], [0.44, 0.214], [0.3, 0.232], [0.15, 0.244], [0, 0.248]], top = 0.248;
    lathe(c.m('main'), rings, m, hd, { cols: 34, warp: (p, a) => { const k = smoothstep(0.09, top, p.y), sag = k * k; p.x -= 0.5 * sag; p.z += 0.34 * sag; p.y -= 0.1 * sag * sag; p.y += 0.012 * Math.sin(a * 2 + 1) * smoothstep(0.02, 0.1, p.y) * (1 - k); const r = 1 + 0.045 * Math.sin(a * 5 + p.y * 30) * smoothstep(0.03, 0.12, p.y); p.x *= r; p.z *= r; } });
    // the flaps: long over the ears, short behind
    const low = (th: number) => { const s = Math.max(near(th, FRONT - 1.25, 0.6), near(th, FRONT + 1.25, 0.6)); return line - 0.02 - (c.torn && Math.cos(th) > 0 ? 0.3 : 0.66) * Math.pow(s, 0.45) * (1 - 0) - 0.2 * near(th, BACK, 1.3); };
    const open = 0.62;
    c.loft('main', 'head', { from: (th) => Math.max(0.02, low(th)), to: line + 0.01, theta: [FRONT + open, FRONT + TAU - open], rows: 14, cols: 52, tear: false, lipStart: 0.005, offset: (k, th) => g + 0.0015 + 0.003 * hs * noise1(th * 3 + k * 2) + 0.008 * hs * (1 - k) });
    hoop(c, 'trim', line - 0.028, line + 0.028, g + 0.0035, 0.002, 44);
    strokes(c, 'ink', 'head', g + 0.0035, [[line - 0.05, line - 0.3, FRONT + 1.1, FRONT + 1.2], [line - 0.05, line - 0.28, FRONT - 1.2, FRONT - 1.12]], { width: 0.0018 });
  },
});

const PERSIAN: BootSpec = { off: 0.0055, top: 0.062, sole: 0.0055, margin: 0.002, toe: 'point', crisp: 0.32, throat: 0.02, shaftOff: (k) => LAYER.boot + 0.0035 + 0.003 * (1 - k) };
registerPart({
  id: 'pointedshoes',
  slot: 'boots',
  ...filed('ancient mideast'),
  label: 'Pointed ankle shoes',
  about: 'Close shoes of dyed leather to just over the ankle, drawn out to a point at the toe and shut with three straps that end in little knobs, no heel: what the guard on the palace stair wears, and the tribute bearers on either side.',
  walks: ['gentry', 'guard', 'townsfolk', 'traveller', 'learned', 'performer', 'rogue'],
  channels: { main: { label: 'Leather', color: '#b5702f', kind: 'leather' }, sole: { label: 'Sole', color: '#4d3420', kind: 'leather' }, strap: { label: 'Straps', color: '#6a2f2a', kind: 'leather' }, metal: { label: 'Knobs', color: '#c9a44a', kind: 'metal' }, ink: INK },
  build(c) {
    c.sides((side, sgn) => {
      const sh = shoe(c, side, sgn, PERSIAN);
      upper(sh, 'main', 30);
      bootSole(sh, 'sole');
      welt(sh, 'sole', 0.0018);
      shaft(sh, 'main');
      bootCollar(sh, 'strap', 0.0028, 0.0004, 20);
      // the straps, across the instep to the outside
      for (const [i, z] of [0.045, 0.072, 0.1].entries()) {
        if (c.torn && i === 1 && sgn > 0) continue;
        const end = 90 + sgn * -58, t = sh.fz(z);
        for (const w of [-0.0035, 0.0035]) seam(sh, 'strap', (f) => [sh.fz(z + w), lerp(90 + sgn * 66, end, f) * DEG], 0.0012, 0.0036, 12);
        const n = new Vector3(), at = onUpper(sh, t, end * DEG, 0.0042, new Vector3(), n);
        if (!(c.ragged && i === 2)) ball(c.m('metal'), facing(at, n, [0.0058, 0.0058, 0.0044]), c.rigid(sh.footBone), { rows: 4, cols: 8 });
      }
      seam(sh, 'ink', (f) => [sh.fz(lerp(0.12, 0.19, f)), 90 * DEG], 0.0004, 0.001, 8);
    });
  },
  covers: (c) => bootCovers(c, PERSIAN),
});

registerPart({
  id: 'feltcoat',
  slot: 'top',
  ...filed('ancient steppe | prehistoric steppe'),
  label: 'Felt riding coat',
  about: 'A coat of thick felt to the knee, shut down the middle with toggles of bone, its sleeves long and close, curling beasts and commas of another colour cut out and sewn over the breast and round the hem: warm to forty below, and the horse has one that matches.',
  walks: ['guard', 'traveller', 'gentry', 'labourer', 'rogue', 'townsfolk'],
  tags: ['outer', 'skirted', 'longsleeve', 'thicksleeves'],
  channels: { main: { label: 'Felt', color: '#7f3a2f', kind: 'felt' }, trim: { label: 'Sewn-on felt', color: '#d9b36a', kind: 'felt' }, edge: { label: 'Edges', color: '#33454f', kind: 'felt' }, bone: { label: 'Toggles', color: '#e6dcc2', kind: 'plastic' }, belt: { label: 'Belt', color: '#3f2b1d', kind: 'leather' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer, waist = t.m('waist', -0.03), ease = torsoEase(c), fit: Fit = (th, tt) => O + ease(th, tt), neck = neckline(c, 0.006);
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, (_k, th, tt) => fit(th, tt), undefined, 30);
    // a low collar, and the front bound from it to the hem
    c.loft('edge', t, { from: (th) => neck(th) - 0.01 / L, to: t.m('neckBase', 0.02), theta: [FRONT + 0.08, FRONT + TAU - 0.08], steps: 5, cols: 40, tear: false, lipEnd: 0.005, offset: (k) => lerp(O, 0.0105, k) + 0.003 * Math.sin(Math.PI * k) });
    ridge(c, 'edge', t, waist, neck(FRONT) - 0.002 / L, FRONT, 0.075, (_k, th, tt) => fit(th, tt) + 0.0006, 0.0022, 30);
    // a comma: a round head and a tail that curls away from it, flat on the cloth
    const comma = (th0: number, t0: number, r: number, turn: number, flip: number) => {
      const at = (x: number, y: number) => { const th = th0 + (flip * (x * Math.cos(turn) - y * Math.sin(turn))) / 0.13, tt = t0 + (x * Math.sin(turn) + y * Math.cos(turn)) / L; return on(t, tt, th, fit(th, tt) + 0.0014); };
      const pts = spread(0, 1, 13).map((f) => { const a = 0.3 + 4.4 * f, q = r * (0.42 + 1.25 * f); return at(q * Math.cos(a), q * Math.sin(a)); });
      sweep(c.m('trim'), pts.map((p) => p.p), (f): [number, number] => [r * 0.44 * Math.pow(1 - f, 0.55) + 0.0012, 0.002], (_q, f) => skinAt(t, t.tOf(pts[Math.min(12, Math.round(f * 12))].p.y)), { cols: 6, caps: true, up: new Vector3().crossVectors(pts[1].p.clone().sub(pts[0].p), pts[0].n).normalize() });
      const h = at(r * 0.42, r * 0.05); ball(c.m('trim'), facing(h.p, h.n, [r * 0.62, r * 0.62, 0.0026]), skinAt(t, t.tOf(h.p.y)), { rows: 4, cols: 11 });
    };
    for (const s of [1, -1]) { if (c.torn && s > 0) continue; comma(FRONT + s * 0.52, t.m('chest', 0.0), 0.027, 0.2, s); comma(FRONT + s * 0.5, t.m('waist', 0.075), 0.022, 2.6, s); comma(BACK + s * 0.42, t.m('chest', -0.01), 0.03, 0.6, s); }
    for (let i = 0; i < 4; i++) { if (c.ragged && i === 2) continue; const tt = lerp(waist + 0.05 / L, neck(FRONT) - 0.024 / L, i / 3), q = on(t, tt, FRONT, fit(FRONT, tt) + 0.0062), s = skinAt(t, tt); sweep(c.m('bone'), [-1, -0.4, 0.4, 1].map((f) => q.p.clone().addScaledVector(X, f * 0.017).addScaledVector(q.n, -0.002 * f * f)), (f) => 0.0052 - 0.0024 * Math.abs(2 * f - 1), s, { cols: 7, caps: true }); for (const e of [1, -1]) piping(c, 'edge', t, (f) => [tt + (0.0045 * Math.sin(Math.PI * f)) / L, FRONT + e * lerp(0.02, 0.24, f)], (th, y) => fit(th, y) + 0.0022, 0.0022, 5, 4); }
    const end = arm.m('wrist', 0.004), sl = fitted(c, O - 0.002, { tight: 0.003, slack: 0.006, folds: 0.004 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', neck });
    c.sides((side) => { const tube = c.tube('arm', side); if (!c.ragged) band(c, 'edge', tube, end - 0.03 / AL, end + 0.001 / AL, sl(0, end) + 0.0002, 0.0026); const b = arm.m('bicep', 0.0); for (const k of [-0.5, 0.5]) piping(c, 'trim', tube, (f) => [b + (k * 0.018 + 0.006 * Math.sin(f * TAU * 6)) / AL, f * TAU], (th, y) => sl(th, y) + 0.001, 0.0034, 40, 5); });
    bustLines(c, 'ink', fit, { under: false, gap: 0.1 });
    torsoStrokes(c, 'ink', (th, tt) => fit(th, tt) + 0.0004, [[t.m('waist', 0.07), t.m('waist', 0.03), 1.3, 0.85], [t.m('waist', 0.06), t.m('waist', 0.025), 0.9, 0.5]], {}, BACK);
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.d.hipY - (c.torn ? 0.24 : 0.36), offset: O, flare: 0.1, pleats: 5, pleatDepth: 0.007, cols: 56, ...HIP_LENGTH, clear: 0.026, bloom: 0.006, theta: [FRONT + 0.03, FRONT + TAU - 0.03] };
    skirt(c, 'main', shape);
    skirt(c, 'edge', { ...shape, range: [0.9, 0.99], extra: 0.0022, lip: 0.002 });
    for (const s of [1, -1]) skirt(c, 'edge', { ...shape, theta: s > 0 ? [FRONT + 0.03, FRONT + 0.11] : [FRONT + TAU - 0.11, FRONT + TAU - 0.03], range: [0, 0.99], extra: 0.0022, lip: 0, cols: 2 });
    // a running wave over the border
    skirt(c, 'trim', { ...shape, unseen: true, sewn: (at) => { const pts = spread(FRONT + 0.16, FRONT + TAU - 0.16, 96).map((a) => at(a, 0.8 + 0.035 * Math.sin(a * 16), 0.003)); for (let i = 0; i < 95; i++) if (!(c.ragged && c.rand(Math.floor(i / 6)) < (c.torn ? 0.4 : 0.15))) sweep(c.m('trim'), [pts[i].p, pts[i + 1].p], 0.0038, pts[i].s, { cols: 5 }); } });
    c.loft('belt', t, { from: waist - 0.018 / L, to: waist + 0.018 / L, steps: 5, cols: 48, tear: false, offset: (k, th) => fit(th, waist) + 0.002 + 0.004 * Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.4) });
    const q = on(t, waist, FRONT, fit(FRONT, waist) + 0.0072); ball(c.m('bone'), facing(q.p, q.n, [0.021, 0.0165, 0.0048]), skinAt(t, waist), { rows: 5, cols: 12 });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.04)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'cottonarmour',
  slot: 'top',
  ...filed('ancient-renaissance americas'),
  label: 'Quilted cotton armour',
  about: 'A sleeveless coat of cotton two fingers thick, soaked in brine and stitched through in squares until it stands by itself, tied on the shoulders with tapes, a painted border at the neck and the hem: an arrow stops in it, and the strangers in steel soon asked for some.',
  walks: ['guard', 'rogue', 'traveller', 'performer'],
  tags: ['outer', 'padded', 'skirted', 'sleeveless'],
  channels: { main: { label: 'Quilted cotton', color: '#e6dcc4' }, trim: { label: 'Painted border', color: '#a5402c' }, second: { label: 'Second colour', color: '#2f6b6a' }, tie: { label: 'Tapes', color: '#8a6a40', kind: 'straw' }, ink: { ...INK, label: 'Stitching' } },
  build(c) {
    const t = c.t.torso, L = t.length, O = LAYER.outer + 0.003, waist = t.m('waist', -0.02), line = strapLine(c, 0.12, 0.05, 0.02, 1, 0.07), K = 24, row = 0.046 / L;
    // a pillow in every square
    const quilt = (th: number, tt: number) => 0.0042 * Math.sqrt(Math.abs(Math.sin((K / 2) * th) * Math.sin((Math.PI * (tt - waist)) / row))), fit: Fit = (th, tt) => O + quilt(th, tt);
    underBriefs(c, 'main');
    bodice(c, 'main', waist, line, (_k, th, tt) => fit(th, tt), undefined, 44, 96);
    rims(c, 'trim', line.cut!, () => O + 0.002, 0.0052);
    piping(c, 'trim', t, (f) => [line.cut!.neck(f * TAU), f * TAU], O + 0.002, 0.0056, 48, 6);
    // the stitches run on over the breast; a bar of paint under the throat
    const top = t.m('chest', 0.03), rows = Math.floor((top - waist) / row);
    strokes(c, 'ink', t, () => O + 0.0004, [...Array.from({ length: rows + 1 }, (_, i): [number, number, number, number] => [waist + i * row, waist + i * row, 0, TAU]), ...Array.from({ length: K }, (_, i): [number, number, number, number] => [waist, top, (i / K) * TAU, (i / K) * TAU])], { taper: false, width: 0.0017, n: 30 });
    for (const [y, ch] of [[0.052, 'trim'], [0.036, 'second']] as const) for (const mid of [FRONT, BACK]) ridge(c, ch, t, t.m('chest', y - 0.013), t.m('chest', y - 0.002), mid, 0.62, (_k, th, tt) => fit(th, tt) + 0.0012, 0.001, 3);
    // the tapes on the shoulders
    for (const s of [1, -1]) { if (c.torn && s < 0) continue; const th = s > 0 ? 0.5 : Math.PI - 0.5, tt = line.cut!.neck(th) - 0.03 / L, q = on(t, tt, th, O + 0.012), sk = skinAt(t, tt); ball(c.m('tie'), facing(q.p, q.n, [0.0105, 0.0095, 0.0068]), sk, { rows: 4, cols: 8 }); for (const e of [1, -1]) sweep(c.m('tie'), [q.p, q.p.clone().addScaledVector(Z, e * 0.018).addScaledVector(q.n, 0.003), q.p.clone().addScaledVector(Z, e * 0.03).addScaledVector(q.n, -0.005).add(new Vector3(0, -0.014, 0))], (): [number, number] => [0.0052, 0.0016], sk, { cols: 5, caps: true, up: Y }); }
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.d.hipY - (c.torn ? 0.08 : 0.17), offset: O, flare: 0.05, pleats: 24, pleatDepth: 0.0038, cols: 96, ...HIP_LENGTH, clear: 0.026, bloom: 0.002, rows: 12, stiff: 0.12 };
    skirt(c, 'main', shape);
    skirtLines(c, 'ink', shape, spread(0, TAU * (23 / 24), 24).filter((a) => near(a, FRONT, 0.12) === 0), [0.04, 0.78], 0.0055);
    for (const v of [0.2, 0.4, 0.6]) skirt(c, 'ink', { ...shape, range: [v - 0.006, v + 0.006], extra: 0.0008, lip: 0 });
    skirt(c, 'trim', { ...shape, range: [0.8, 0.9], extra: 0.0018, lip: 0 }); skirt(c, 'second', { ...shape, range: [0.9, 0.99], extra: 0.0018, lip: 0.002 });
    bustLines(c, 'ink', () => O + 0.004, { under: false });
    piping(c, 'tie', t, (f) => [waist, f * TAU], (th, tt) => fit(th, tt) + 0.002, 0.0052, 48, 6);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.02), c.t.torso.m('chest', 0.0)), ...underBriefsCovers(c)],
});

registerPart({
  id: 'knottedcape',
  slot: 'cape',
  ...filed('ancient-renaissance americas'),
  label: 'Cape knotted at the shoulder',
  about: 'A square of cotton knotted by two of its corners on the right shoulder so that it hangs round the left arm and leaves the right one free, a border of stepped frets woven into its edge: how long it is, and of what, is laid down by law.',
  walks: ['gentry', 'guard', 'learned', 'townsfolk', 'traveller', 'performer', 'labourer'],
  channels: { main: { label: 'Cotton', color: '#e9e2cf' }, lining: { label: 'Inside', color: '#cfc4a8' }, trim: { label: 'Border', color: '#a5402c' }, fret: { label: 'Frets', color: '#f0c45a' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, d = c.d, TIE = Math.PI - 0.95, hemY = d.ankleY + d.legL * (c.torn ? 0.62 : 0.52);
    const k = cloak(c, 'main', 'lining', { hemY, hemW: 0.25, folds: 3, foldDepth: 0.024, lean: 0.02, ink: 'ink', cols: 30, hemFn: c.ragged ? (a) => 1 - 0.05 * Math.abs(Math.sin(a * 7)) - (c.torn ? 0.12 * smoothstep(0.2, 0.7, a) : 0) : undefined });
    const lo = t.m('waist', -0.075), front = (th: number) => lerp(lo, k.edge(th), smoothstep(FRONT - 0.5, TIE - 0.1, th)), fold = (kk: number, th: number) => 0.004 * Math.pow(Math.sin(th * 3.2 + 0.4), 2) * (1 - kk), lift = (kk: number, th: number) => (th < -0.4 ? -0.004 : fold(kk, th) + 0.001) + 0.009 * (1 - kk) * (1 - kk);
    c.loft('main', 'torso', { from: front, to: (th) => k.edge(th) + 0.004 / L, theta: [-1.25, TIE - 0.08], rows: 14, cols: 30, lipStart: 0.006, tear: false, warp: (p, kk, th, tt) => void k.yoke(tt, th, lift(kk, th), p) });
    c.loft('trim', 'torso', { from: (th) => front(th), to: (th) => front(th) + 0.034 / L, theta: [-1.25, TIE - 0.08], rows: 3, cols: 30, tear: false, warp: (p, _kk, th, tt) => void k.yoke(tt, th, lift(0, th) + 0.0016, p) });
    const shape: SkirtOpts = { top: t.sOf(lo) + 0.012, hem: hemY - 0.02 + (c.ragged ? 0.05 : 0), offset: k.gap + 0.011, flare: 0.16, pleats: 3, pleatDepth: 0.02, cols: 26, clear: 0.034, theta: [-1.25, FRONT - 0.5], hemFn: (th) => -0.05 * smoothstep(0.2, FRONT - 0.5, th) };
    skirt(c, 'main', shape);
    // the border, stepped frets in it, all along the lower edge and up the open side
    skirt(c, 'trim', { ...shape, range: [0.8, 0.985], extra: 0.002, lip: 0, sewn: undefined });
    skirt(c, 'fret', { ...shape, unseen: true, sewn: (at) => { for (let i = 0; i < 7; i++) { if (c.ragged && c.rand(i) < 0.3) continue; const a0 = lerp(-1.15, FRONT - 0.62, i / 6.6), w = 0.06, P = ([x, y]: number[]) => at(a0 + x * w, lerp(0.96, 0.825, y), 0.0042), q = [[-1, 0], [-0.4, 0], [-0.4, 0.35], [0.1, 0.35], [0.1, 0.7], [0.6, 0.7], [0.6, 1]].map(P); for (let j = 0; j < q.length - 1; j++) sweep(c.m('fret'), [q[j].p, q[j + 1].p], 0.0042, q[j].s, { cols: 5, caps: true }); } } });
    const skinOf = capeSkin(c), by = (p: Vector3) => skinOf(p.y), away = new Vector3(0, 0, -1);
    sheet(c.m('trim'), 5, 30, (u, v, q) => k.point(u * 2 - 1, lerp(0.86, 0.99, v), -0.0022, q), by, away);
    sheet(c.m('trim'), c.n(26), 3, (u, v, q) => k.point(lerp(-1, -0.86, u), lerp(0.004, 0.99, v), -0.0024, q), by, away);
    for (let i = 0; i < 9; i++) { if (c.ragged && c.rand(i + 20) < 0.3) continue; const a0 = lerp(0.93, -0.72, i / 8), S = 0.034, P = ([x, y]: number[]) => k.point(a0 + x * S, lerp(0.968, 0.882, y), -0.0062, new Vector3()), q = [[-1, 0], [-0.4, 0], [-0.4, 0.35], [0.1, 0.35], [0.1, 0.7], [0.6, 0.7], [0.6, 1]].map(P); for (let j = 0; j < q.length - 1; j++) sweep(c.m('fret'), [q[j], q[j + 1]], 0.0042, skinOf(q[j].y), { cols: 5, caps: true }); }
    // the knot on the right shoulder, its two corners standing out of it
    k.yoke(k.edge(TIE) + 0.014 / L, TIE - 0.1, 0.016, _p); t.surf(k.edge(TIE), TIE - 0.1, new Vector3(), _n);
    const at = _p.clone(), n = _n.clone(), ch = c.rigid('Chest');
    ball(c.m('main'), facing(at, n, [0.023, 0.021, 0.0165]), ch, { rows: 6, cols: 10, warp: (p) => void p.multiplyScalar(1 + 0.07 * Math.sin(p.x * 7 + p.y * 5)) });
    for (const [x, y, z, l] of [[-0.6, -0.5, 0.45, 0.075], [0.55, -0.85, 0.3, 0.09]] as const) { const u = new Vector3(x, y, z).normalize(), e = at.clone().addScaledVector(u, l); sweep(c.m('main'), [at, at.clone().addScaledVector(u, l * 0.5).addScaledVector(n, 0.008), e], (f): [number, number] => [0.008 + 0.017 * Math.sin(Math.PI * Math.min(1, f * 0.75 + 0.1)), 0.0032], ch, { cols: 7, caps: true, up: new Vector3().crossVectors(u, n).normalize() }); sweep(c.m('trim'), [at.clone().addScaledVector(u, l * 0.8).addScaledVector(n, 0.0035), e.clone().addScaledVector(u, 0.004)], (f): [number, number] => [0.0225 - 0.006 * f, 0.0036], ch, { cols: 7, caps: true, up: new Vector3().crossVectors(u, n).normalize() }); }
  },
});

registerPart({
  id: 'hipcloth',
  slot: 'bottom',
  ...filed('ancient-sail americas'),
  label: 'Hip cloth with a front flap',
  about: 'One long strip of cotton wound twice round the hips and between the legs, its end brought over in front and let fall to the knees, woven there in bars of colour with a fringe, a shorter end behind: under a cape it is a senator\'s dress, without one a ball player\'s.',
  walks: ['labourer', 'guard', 'performer', 'gentry', 'traveller', 'learned', 'rogue', 'townsfolk'],
  channels: { main: { label: 'Cotton', color: '#e9e2cf' }, trim: { label: 'Bars', color: '#a5402c' }, second: { label: 'Second colour', color: '#2f6b6a' }, fringe: { label: 'Fringe', color: '#e0b04a' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, d = c.d, leg = c.t.legL, U = LAYER.under + 0.001, top = t.m('belt', 0.012), y0 = t.sOf(top), over = c.has('top', 'skirted');
    seat(c, 'main', U, 0);
    trouserLegs(c, 'main', leg.m('hip', 0.03), U, 0.004);
    for (const [w, hem, mid] of [[0.3, d.hipY - (c.torn ? 0.22 : 0.4), FRONT], [0.34, d.hipY - 0.2, BACK]] as const) {
      if (over && mid === FRONT && !c.torn) { /* (it hangs out under a short coat, and is not seen under a long one) */ }
      const o: SkirtOpts = { top: y0, hem, offset: U + 0.008, flare: 0.02, cols: 16, rows: 20, stiff: 0.3, clear: 0.02, theta: [mid - w, mid + w], lip: 0.004, hemFn: c.ragged ? (th) => -0.03 * noise1(th * 17 + 2) : undefined };
      skirt(c, 'main', o);
      if (c.torn) continue;
      const bars: [string, number, number][] = mid === FRONT ? [['trim', 0.56, 0.62], ['second', 0.65, 0.76], ['trim', 0.79, 0.85], ['second', 0.88, 0.93]] : [['trim', 0.66, 0.76], ['second', 0.82, 0.9]];
      for (const [ch, a, b] of bars) skirt(c, ch, { ...o, range: [a, b], extra: 0.0016, lip: 0 });
      for (const s of [1, -1]) skirt(c, 'trim', { ...o, theta: [mid + s * w - 0.028, mid + s * w + 0.028] as [number, number], range: [0.04, 0.95], extra: 0.0018, lip: 0, cols: 2 });
      skirtLines(c, 'ink', o, [mid - 0.1, mid + 0.12], [0.08, 0.5], 0.008);
      // the fringe, tied in bunches
      skirt(c, 'fringe', { ...o, unseen: true, sewn: (at) => { for (let i = 0; i < 9; i++) { if (c.ragged && c.rand(i + (mid > 3 ? 20 : 0)) < 0.35) continue; const q = at(lerp(mid - w * 0.92, mid + w * 0.92, i / 8), 0.985, 0.002); sweep(c.m('fringe'), [q.p.clone().add(new Vector3(0, 0.006, 0)), q.p.clone().add(new Vector3(0, -0.016, 0)), q.p.clone().add(new Vector3(0, -0.042, 0))], (f) => 0.0036 + 0.0022 * f, q.s, { cols: 5, caps: true }); } } });
    }
    // twice round the hips, the turns lying over each other, and a knot where the end comes out
    for (const [i, dy] of [0.014, -0.014].entries()) c.loft('main', t, { from: (th) => top + (dy - 0.02 + 0.005 * Math.sin(th + i * 2)) / L, to: (th) => top + (dy + 0.018 + 0.005 * Math.sin(th + i * 2)) / L, steps: 5, cols: 44, tear: false, offset: (k) => U + 0.0075 + 0.002 * i + 0.006 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
    strokes(c, 'ink', t, U + 0.0145, [[top + 0.022 / L, top + 0.012 / L, FRONT + 0.5, FRONT + 1.5], [top - 0.004 / L, top - 0.016 / L, FRONT - 1.6, FRONT - 0.6], [top + 0.018 / L, top + 0.026 / L, BACK - 0.7, BACK + 0.6]], { width: 0.002 });
    const q = on(t, top - 0.004 / L, FRONT, U + 0.0165); ball(c.m('main'), facing(q.p, q.n, [0.034, 0.024, 0.012]), skinAt(t, top), { rows: 5, cols: 12, warp: (p) => void p.multiplyScalar(1 + 0.05 * Math.sin(p.x * 9)) });
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt')), ...legCover(c.t.legL.m('hip', 0.03))],
});

export const ANTIQUITY_PRESETS: Record<string, FlexoidConfig> = {
  // the crowd does not know the face, and has a great deal to say about it
  Arenafighter: {
    features: 'square', build: 'heavy', age: 'adult',
    body: { height: 1.8, shoulders: 1.12, arms: 1.12 },
    colors: { skin: '#a8714c', hair: '#2a1c14', eyes: '#4a3322', mouth: '#7d4a3c' },
    face: { brows: 'thick', mouth: 'neutral' },
    parts: { hair: 'buzz', hat: 'gladiatorhelm', bottom: 'loincloth', boots: 'strapsandals', arms: 'manica', belt: 'heavy' },
  },
  // three days on foot, and the letter is still dry
  Roadherald: {
    features: 'fine', build: 'athletic', age: 'adult',
    body: { height: 1.76 },
    colors: { skin: '#c08a60', hair: '#5a3b22', eyes: '#5f6a4a', mouth: '#94584a' },
    face: { mouth: 'smile' },
    parts: { hair: 'curls', hat: 'petasos', top: 'chiton', bottom: 'briefs', cape: 'pinnedcloak', boots: 'strapsandals', back: 'scrip' },
  },
  // a finger taller for the knot, and he has heard every joke about it
  Forestspear: {
    features: 'long', build: 'athletic', age: 'adult',
    body: { height: 1.84 },
    colors: { skin: '#d9ab86', hair: '#b98a4a', eyes: '#5d7f92', mouth: '#a4665a' },
    face: { brows: 'thick', mouth: 'neutral' },
    parts: { hair: 'sideknot', beard: 'full', cape: 'woolcloak', bottom: 'braccae', boots: 'hideshoes', back: 'longshield', arms: 'armlets' },
  },
  // counts what the provinces send, and what they do not
  Satrapsrider: {
    features: 'hawk', build: 'average', age: 'adult',
    body: { height: 1.75 },
    colors: { skin: '#a97a55', hair: '#1f1712', eyes: '#3e2c1d', mouth: '#7a4a3c' },
    face: { brows: 'thick', mouth: 'neutral' },
    parts: { hair: 'curls', beard: 'full', hat: 'softcap', top: 'feltcoat', bottom: 'braccae', boots: 'pointedshoes', hip: 'bowcase' },
  },
  // nobody in the square asks whose cape that is
  Knottedlord: {
    features: 'heart', build: 'average', age: 'adult',
    body: { height: 1.7 },
    colors: { skin: '#9c6340', hair: '#17110e', eyes: '#33231a', mouth: '#74423a' },
    face: { mouth: 'neutral' },
    parts: { hair: 'bob', hat: 'featherband', bottom: 'hipcloth', cape: 'knottedcape', boots: 'hidesandals', neck: 'beadcollar', arms: 'armlets' },
  },
  // the coat drinks the arrows
  Cottonguard: {
    features: 'broad', build: 'athletic', age: 'adult',
    body: { height: 1.71 },
    colors: { skin: '#93593a', hair: '#15100e', eyes: '#2e2019', mouth: '#6d3d35' },
    face: { brows: 'thick', mouth: 'neutral' },
    parts: { hair: 'topknot', marks: 'warpaint', top: 'cottonarmour', bottom: 'hipcloth', boots: 'hidesandals', back: 'hideshield' },
  },
};
