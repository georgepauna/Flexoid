import { Vector3 } from 'three';
import { sweep } from '../core/builder';
import { clamp, DEG, lerp, smoothstep, TAU } from '../core/math';
import { ball, facing, lathe, sheet, xf } from '../core/prims';
import type { FlexoidConfig } from '../config';
import { Ctx, registerPart } from './types';
import { BACK, band, creases, finer, FRONT, INK, LAYER, legCover, near, patch, piping, ridge, seat, seatCover, skinAt, skirt, skirtLines, SkirtOpts, pleatLines, spread, strokes, topEase, topLayer, torsoEase, trouserLegs, underBriefs, underBriefsCovers } from './util';
import { armCover, bodice, bodyLines, bustLines, collarTrim, cuffs, edging, Fit, fitted, fittedSleeves, Line, neckline, strapLine, torsoCover } from './tops';
import { button, buttonRow, turnCollar } from './modern';
import { skinLines, skinPatch } from './marks';
import { bandFrame, dome, gapOf, hoop, lineOf } from './hats';
import { on } from './gear';
import { topGap } from './capes';
import { ribbon, torsoSkin } from './back';
import { onHead, near as hnear } from './hair';
import { legLines, outer, tailoring } from './bottoms';
import { gloveCovers } from './gloves';
import { filed } from './worlds';

/**
 * The days off of a century, and its odd jobs: the suit with too much cloth in it, a skirt with a dog on it, the week
 * that everything was tied up and dyed, the year that everything rustled; a gown for one afternoon, a hat with a net round
 * it, stripes for whoever has the whistle, and a sheet with two holes in it.
 */

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0);
/** What lies close on the breast and ends across it stands off a little there: a strong chest swells out over the tube the cloth is measured from. */
const breast = (c: Ctx, th: number, tt: number): number => 0.0065 * near(th, FRONT, 1.25) * Math.exp(-((((tt - c.t.torso.m('chest', 0.0)) * c.t.torso.length) / 0.075) ** 2));

// ------------------------------------------------------------------------------------------------ the wide suit

registerPart({
  id: 'zootcoat',
  slot: 'top',
  ...filed('machine-modern americas europe'),
  label: 'Coat of the wide suit',
  about: 'A coat with twice the cloth it needs: shoulders out past the arms, lapels to their edge, one button at a narrow waist and the skirts down to the fingertips; a broad short tie with a pattern on it. Cloth was rationed the year it was worn most, and that was the point.',
  walks: ['performer', 'rogue', 'townsfolk'],
  tags: ['outer', 'open', 'ease', 'thicksleeves'],
  channels: { main: { label: 'Cloth', color: '#3a6a8c', kind: 'felt' }, trim: { label: 'Lapels', color: '#335e7c', kind: 'felt' }, shirt: { label: 'Shirt', color: '#f3ecd8' }, tie: { label: 'Tie', color: '#b5302c' }, dots: { label: 'Pattern of the tie', color: '#f0c65a' }, buttons: { label: 'Buttons', color: '#1d1b1a', kind: 'plastic' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer + 0.002, ease = torsoEase(c, 0.35), hem = t.m('hips', 0.01), neck: Line = () => t.m('neckBase', -0.012);
    const fit: Fit = (th, tt) => O + ease(th, tt) + 0.006 * (1 - smoothstep(hem, t.m('belt', 0.05), tt)), close = t.m('waist', 0.0), open = (tt: number) => 0.05 + 0.4 * Math.pow(smoothstep(close, t.m('shoulder', -0.02), tt), 0.75) + 0.07 * (1 - smoothstep(hem, close, tt));
    bodice(c, 'shirt', t.m('hips', 0.03), neckline(c, 0.004), LAYER.top - 0.003, [FRONT - 0.8, FRONT + 0.8], 22, 8); turnCollar(c, 'shirt', LAYER.top - 0.001, { leaf: 0.05, point: 0.045, spread: 0.8 });
    c.loft('main', t, { from: hem, to: neck, theta: [0, 1], rows: 44, cols: 44, lipStart: 0, lipEnd: 0.004, tear: false, warp: (p, _k, u, tt) => { const g = open(tt), q = on(t, tt, lerp(FRONT + g, FRONT + TAU - g, u), 0.0), th = lerp(FRONT + g, FRONT + TAU - g, u); p.copy(q.p).addScaledVector(q.n, fit(th, tt)); } });
    // the skirts, nearly to the knee, rounded away in front
    const g0 = open(hem), shape: SkirtOpts = { top: t.sOf(hem), hem: c.d.hipY - (c.torn ? 0.15 : 0.27), offset: fit(BACK, hem), flare: 0.1, pleats: 0, cols: 56, rows: 10, theta: [FRONT + g0, FRONT + TAU - g0], clear: 0.034, seat: 0.05, lip: 0.007, hemFn: (th) => -0.05 * near(th, FRONT, 0.55) };
    skirt(c, 'main', shape); skirtLines(c, 'ink', shape, [BACK, BACK + 1.35, BACK - 1.35], [0.02, 0.98], 0.007);
    button(c, 'buttons', close + 0.004 / L, FRONT - 0.04, fit(FRONT, close) + 0.004, 0.0125);
    // lapels with a peak that points at the shoulder
    for (const s of [1, -1]) {
      c.loft('trim', t, { from: close + 0.012 / L, to: t.m('neckBase', -0.002), theta: [0, 1], rows: 20, cols: 6, tear: false, lipEnd: 0.002, warp: (p, _k, u, tt) => { const f = smoothstep(close, t.m('shoulder', 0.0), tt), w = 0.72 * Math.pow(Math.sin(Math.PI * Math.min(0.9, 0.08 + f * 0.8)), 0.8) * (f > 0.72 ? 1 - 0.55 * smoothstep(0.72, 0.8, f) : 1), th = FRONT + s * (open(tt) - 0.02 + u * w), q = on(t, tt, th, fit(th, tt) + 0.003 + 0.0045 * Math.sin(Math.PI * u)); p.copy(q.p); } });
      const y = t.m('belt', -0.012), m = FRONT + s * 0.98; patch(c, 'main', t, y - 0.028 / L, y + 0.016 / L, m - 0.3, m + 0.3, (_k, th, tt) => fit(th, tt), 0.004, 4); strokes(c, 'ink', t, (th, tt) => fit(th, tt) + 0.0046, [[y + 0.016 / L, y + 0.016 / L, m - 0.3, m + 0.3]], { taper: false, width: 0.0014, n: 8 });
    }
    bodyLines(c, 'ink', fit, hem + 0.01 / L, { front: 0 }); strokes(c, 'ink', t, fit, [[t.m('shoulder', -0.04), hem, BACK, BACK]], { taper: false, width: 0.0014, n: 14 });
    // the tie: broad, short, spotted
    if (!c.torn) {
      const y0 = t.m('neckBase', -0.014), y1 = t.m('chest', -0.11), P = spread(0, 1, 10).map((f) => on(t, lerp(y0, y1, f), FRONT, LAYER.top + 0.006 + 0.003 * f)), sk = torsoSkin(c); ribbon(c.m('tie'), P, (f) => (f > 0.86 ? 0.036 * Math.max(0.08, (1 - f) / 0.14) : lerp(0.011, 0.036, Math.pow(f / 0.86, 0.75))), 0.0024, sk); ball(c.m('tie'), facing(P[0].p, P[0].n, [0.0155, 0.0135, 0.0085]), skinAt(t, y0), { rows: 5, cols: 9, warp: (q) => { q.x *= 1 + 0.3 * q.y; } });
      for (let i = 0; i < 9; i++) { const f = 0.24 + i * 0.075, w = lerp(0.011, 0.036, Math.pow(Math.min(1, f / 0.86), 0.75)), q = on(t, lerp(y0, y1, f), FRONT, LAYER.top + 0.0086 + 0.003 * f); for (const e of i % 2 ? [-0.5, 0.5] : [0]) ball(c.m('dots'), facing(q.p.clone().add(new Vector3(e * w, 0, -0.0004)), q.n, [0.0042, 0.0042, 0.0016]), skinAt(t, lerp(y0, y1, f)), { rows: 3, cols: 7 }); }
    }
    // the pads
    const w = arm.m('wrist', 0.004), a0 = arm.m('shoulder', -0.02), a1 = arm.m('shoulder', 0.055), base = fitted(c, O - 0.002, { tight: 0.009, slack: 0.012, folds: 0.004 }), pad = c.torn ? 0.014 : 0.031;
    const sl: Fit = (th, tt) => base(th, tt) + pad * Math.pow(Math.max(0, Math.sin(th)), 0.8) * smoothstep(a0 - 0.03 / AL, a0 + 0.012 / AL, tt) * (1 - smoothstep(a1, a1 + 0.1 / AL, tt)) + 0.007 * (1 - smoothstep(a1, a1 + 0.16 / AL, tt)) * smoothstep(a0, a1, tt) - 0.006 * smoothstep(arm.m('elbow', 0.08), w, tt);
    fittedSleeves(c, 'main', w, sl, { ink: 'ink', neck });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.03), c.t.torso.m('chest', -0.02)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'pegtrousers',
  slot: 'bottom',
  ...filed('machine-modern americas europe'),
  label: 'Trousers of the wide suit',
  about: 'Trousers that begin at the ribs, are wide enough at the knee for two and close round the ankle, with a chain from the belt that swings past the knee and comes back up to the pocket, where there is no watch on it.',
  walks: ['performer', 'rogue', 'townsfolk'],
  tags: ['trousers', 'full'],
  channels: { main: { label: 'Cloth', color: '#3a6a8c', kind: 'felt' }, belt: { label: 'Belt', color: '#1d1a18', kind: 'leather' }, chain: { label: 'Chain & buckle', color: '#d9b04a', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, leg = c.t.legL, L = leg.length, B = LAYER.bottom + 0.001, top = seat(c, 'main', B, 0.06), knee = leg.m('knee'), end = leg.m('ankle', -0.016), fold = creases(leg, leg.m('knee', 0.02), BACK, 0.005);
    const off: Fit = (th, tt) => { const k = clamp(tt / end, 0, 1); return B + 0.034 * Math.pow(Math.sin(Math.PI * Math.pow(k, 0.72)), 0.9) * (0.75 + 0.35 * near(th, FRONT, 1.7) + 0.2 * near(th, BACK, 1.4)) + 0.004 * k + (tt > 0 ? fold(th, tt) : 0) + 0.006 * smoothstep(0.86, 0.92, k) * (1 - smoothstep(0.94, 0.98, k)); };
    trouserLegs(c, 'main', end, (_k, th, tt) => off(th, tt), 0.006, finer(leg, knee, 30, 0.14));
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side); for (const a of [FRONT, BACK]) { ridge(c, 'main', tube, leg.m('hip', 0.06), end - 0.02 / L, a, 0.06, (_k, th, tt) => off(th, tt), 0.003, finer(leg, knee, 30, 0.14)); strokes(c, 'ink', tube, (th, tt) => off(th, tt) + 0.003, [[leg.m('hip', 0.08), end - 0.03 / L, a, a]], { taper: false, width: 0.0012, n: 18 }); }
      if (!c.ragged) band(c, 'main', tube, end - 0.042 / L, end + 0.002 / L, off(0, end) + 0.0006, 0.0034); legLines(c, 'ink', tube, sgn, off, end, { stack: true });
      // pleats out of the band
      for (const x of [0.32, 0.62]) piping(c, 'ink', t, (f) => [top - (0.03 + 0.085 * f) / t.length, FRONT + sgn * (x - 0.05 * f)], () => B + 0.0008, 0.0016, 8, 4);
    });
    tailoring(c, 'main', top, B, { loops: true, back: false, ink: 'ink' }); band(c, 'belt', t, top - 0.026, top - 0.007, B, 0.0026); const b = on(t, top - 0.0165, FRONT, B + 0.004); ball(c.m('chain'), facing(b.p, b.n, [0.016, 0.0115, 0.003]), skinAt(t, top), { rows: 3, cols: 8, warp: (q) => q.multiplyScalar(1 / Math.max(Math.abs(q.x), Math.abs(q.y), 0.72)) });
    // the chain: from the front, past the knee, back up to the hip
    if (!c.torn) { const tube = c.t.legR, G = 0.012, n = 34, at = (f: number) => { const deep = Math.sin(Math.PI * f), y = lerp(leg.m('hip', 0.03), leg.m('knee', 0.02), Math.pow(deep, 0.75)), th = lerp(FRONT + 0.35, BACK - 0.7, f); return on(tube, y, th, off(th, y) + G); }; const pts = spread(0, 1, n).map((f) => at(f)), A = on(t, top - 0.02, FRONT - 0.62, B + 0.007), Z = on(t, t.m('belt', -0.03), BACK + 0.95, B + 0.007), all = [A.p, on(t, t.m('hips', 0.03), FRONT - 0.72, B + 0.012).p, ...pts.slice(4, n - 4).map((q) => q.p), Z.p]; const sk = (p: Vector3) => skinAt(tube, clamp(tube.tOf ? tube.tOf(p.y) : 0.2, 0.02, 0.4)); for (let i = 0; i < all.length - 1; i++) { const m = all[i].clone().lerp(all[i + 1], 0.5), d = all[i + 1].clone().sub(all[i]), l = d.length(), k = Math.max(1, Math.round(l / 0.019)); for (let j = 0; j < k; j++) { const p = all[i].clone().addScaledVector(d, (j + 0.5) / k); sweep(c.m('chain'), [p.clone().addScaledVector(d, -0.0085 / l), p.clone().addScaledVector(d, 0.0085 / l)], (i + j) % 2 ? 0.0056 : 0.0044, sk(m), { cols: 5, caps: true }); } } }
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.05)), ...legCover(c.t.legL.m('ankle', c.ragged ? -0.07 : -0.016))],
});

// ------------------------------------------------------------------------------------------------ the skirt with a dog on it

registerPart({
  id: 'circleskirt',
  slot: 'bottom',
  ...filed('machine-modern americas europe | modern'),
  label: 'Circle skirt with a dog',
  about: 'A whole circle of felt that stands out over a stiff petticoat and ends under the knee, a wide belt, and cut out and sewn on near the hem a small clipped dog on a lead that runs in a loop up to the waist. Made for one thing: to be spun round in.',
  walks: ['performer', 'townsfolk', 'learned'],
  frame: 'feminine',
  channels: { main: { label: 'Felt', color: '#e58fa6', kind: 'felt' }, dog: { label: 'Dog', color: '#26222a', kind: 'fur' }, lead: { label: 'Lead', color: '#f4f0e6', kind: 'braid' }, net: { label: 'Petticoat', color: '#f8f3ec' }, belt: { label: 'Belt', color: '#26222a', kind: 'leather' }, buckle: { label: 'Buckle', color: '#d9dade', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, d = c.d, top = t.m('waist', -0.045), O = LAYER.bottom + 0.002, hem = d.hipY - d.legU + (c.torn ? 0.1 : -0.03);
    const shape: SkirtOpts = { top: t.sOf(top), hem, offset: O, flare: 0.62, pleats: 8, pleatDepth: 0.03, cols: 88, rows: 14, clear: 0.05, bloom: 0.012, stiff: 0.12, sewn: (at) => {
      const th0 = FRONT - 0.62, put = (x: number, v: number, lift = 0.004) => at(th0 - x / 0.27, v, lift), blob = (x: number, v: number, rx: number, ry: number, k = 0.0045, ch = 'dog') => { const q = put(x, v); ball(c.m(ch), facing(q.p, q.n, [rx, ry, k]), q.s, { rows: 5, cols: 12 }); }, line = (ch: string, pts: [number, number][], r: number) => { const Q = pts.map(([x, v]) => put(x, v, 0.0045)); sweep(c.m(ch), Q.map((q) => q.p), r, Q[Math.floor(Q.length / 2)].s, { cols: 5, caps: true }); };
      const v = (y: number) => 0.8 - y / (t.sOf(top) - hem);
      // body, breast, head with a topknot and an ear, muzzle; four legs with a ball on each, the tail with one
      blob(0.0, v(0.0), 0.027, 0.0165); blob(0.024, v(0.012), 0.021, 0.022, 0.006); line('dog', [[0.03, v(0.024)], [0.038, v(0.045)]], 0.0062); blob(0.043, v(0.054), 0.0125, 0.0115, 0.0055); blob(0.04, v(0.067), 0.0115, 0.0095, 0.006); blob(0.0585, v(0.05), 0.0115, 0.0048); blob(0.032, v(0.047), 0.0072, 0.0135, 0.007);
      for (const x of [-0.022, -0.012, 0.022, 0.032]) { line('dog', [[x, v(-0.008)], [x + (x < 0 ? -0.003 : 0.002), v(-0.044)]], 0.0036); blob(x + (x < 0 ? -0.004 : 0.003), v(-0.036), 0.0076, 0.0076, 0.0055); } line('dog', [[-0.024, v(0.006)], [-0.036, v(0.03)]], 0.0028); blob(-0.037, v(0.036), 0.0082, 0.0082, 0.0055); blob(0.035, v(0.034), 0.0068, 0.0026, 0.0068, 'lead');
      if (!c.ragged) { const P = spread(0, 1, 26).map((f): [number, number] => [0.036 + 0.05 * Math.sin(f * Math.PI * 1.1) + 0.022 * Math.sin(f * TAU * 1.6), lerp(v(0.036), 0.02, f) + 0.045 * Math.sin(f * TAU * 1.3)]), Q = P.map(([x, y]) => put(x, y, 0.0032)); for (let i = 0; i < Q.length - 1; i++) sweep(c.m('lead'), [Q[i].p, Q[i + 1].p], 0.0028, Q[i].s, { cols: 5, caps: true }); }
    } };
    skirt(c, 'net', { ...shape, sewn: undefined, hem: hem - 0.022, extra: -0.006, flare: 0.56, pleats: 26, pleatDepth: 0.012, cols: 120, lip: 0 }); skirt(c, 'main', shape); skirtLines(c, 'ink', shape, pleatLines(shape), [0.08, 0.96], 0.008);
    band(c, 'belt', t, top - 0.006 / t.length, top + 0.042 / t.length, O, 0.0036, { tear: false }); const b = on(t, top + 0.018 / t.length, FRONT, O + 0.004); ball(c.m('buckle'), facing(b.p, b.n, [0.022, 0.0215, 0.0034]), skinAt(t, top), { rows: 4, cols: 12, warp: (q) => q.multiplyScalar(1 / Math.max(Math.abs(q.x), Math.abs(q.y), 0.75)) });
    underBriefs(c, 'net');
  },
  covers: (c) => underBriefsCovers(c),
});

// ------------------------------------------------------------------------------------------------ dyed, shiny, stretched

registerPart({
  id: 'tiedyetee',
  slot: 'top',
  ...filed('modern americas europe southasia | modern wasteland'),
  label: 'Tie-dyed shirt',
  about: 'A loose cotton shirt that was wound up from its middle, tied with string and put in four buckets: arms of colour turn out from the breast to the hem, and from another middle on the back. No two are the same, and that was somebody\'s whole business.',
  walks: ['performer', 'traveller', 'townsfolk'],
  tags: ['ease', 'halfsleeves'],
  channels: { main: { label: 'Cotton', color: '#f0c23c' }, second: { label: 'Second dye', color: '#d8403a' }, third: { label: 'Third dye', color: '#3f6fc0' }, fourth: { label: 'Fourth dye', color: '#6a3f98' }, ink: { ...INK, color: '#4a2f5a' } },
  build(c) {
    const t = c.t.torso, L = t.length, O = LAYER.top + 0.001, ease = torsoEase(c, 0.45), fit: Fit = (th, tt) => O + ease(th, tt), neck = neckline(c), hem = t.m('hips', 0.0), end = c.t.armL.m('bicep', 0.045), sl = fitted(c, O - 0.001, { tight: 0.006, slack: 0.004 });
    bodice(c, 'main', hem, neck, (_k, th, tt) => fit(th, tt)); collarTrim(c, 'second', neck, O);
    // the arms of the whirl, each a band that widens as it goes round; what runs over an edge ends there
    const whirl = (mid: number, y0: number, turn: number) => { const N = 9; for (let i = 0; i < N; i++) { const ch = ['second', 'third', 'fourth'][i % 3], r1 = 0.33; sheet(c.m(ch), 64, 7, (u, v, q) => { const r = 0.006 + r1 * u, a = (i / N) * TAU + turn * (r * 9.5) + (v - 0.5) * (TAU / N) * 0.62 * (1 + 0.1 * Math.sin(r * 70 + i)), th = mid + clamp((r * Math.cos(a)) / 0.145, -1.68, 1.68), tt = clamp(y0 + (r * Math.sin(a)) / L, hem + 0.004 / L, neck(th) - 0.007 / L); q.copy(on(t, tt, th, fit(th, tt) + 0.0026).p); }, torsoSkin(c), new Vector3(0, 0, Math.sin(mid) > 0 ? 1 : -1)); } };
    whirl(FRONT, t.m('chest', -0.02), 1); whirl(BACK, t.m('chest', -0.03), -1);
    bodyLines(c, 'ink', fit, hem); fittedSleeves(c, 'main', end, sl, { ink: 'ink', neck }); cuffs(c, 'third', end, sl(0, end) + 0.0005, 0.016, 0.002);
    c.sides((side) => { const tube = c.tube('arm', side), A = tube.length; for (const [y, ch] of [[0.035, 'fourth'], [0.075, 'second'], [0.11, 'third']] as const) { const a = c.t.armL.m('shoulder', y); if (a < end - 0.03 / A) c.loft(ch, tube, { from: (th) => a + (0.006 * Math.sin(th * 5)) / A, to: (th) => a + (0.02 + 0.007 * Math.sin(th * 4 + 1)) / A, steps: 3, cols: 30, tear: false, offset: (_k, th, tt) => sl(th, tt) + 0.0013 }); } });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.0), c.t.torso.m('collar', -0.02)), ...armCover(c.t.armL.m('bicep', 0.045))],
});

registerPart({
  id: 'shelltop',
  slot: 'top',
  ...filed('modern europe | modern scifi'),
  label: 'Shell suit, jacket',
  about: 'A jacket of thin crackling nylon, blown up a little by whoever is in it: zigzags of three colours over the breast and the sleeves, elastic at the waist and the wrists, a small stand collar. It announces its owner from the next street and is not to go near a fire.',
  walks: ['townsfolk', 'rogue', 'performer', 'traveller'],
  tags: ['ease', 'sleeves', 'thicksleeves'],
  channels: { main: { label: 'Nylon', color: '#5a3fa8' }, second: { label: 'Zigzag', color: '#2fb7b0' }, third: { label: 'Zigzag, narrow', color: '#f04f8f' }, trim: { label: 'Elastic', color: '#46308a', kind: 'knit' }, zip: { label: 'Zip', color: '#f0f0ea', kind: 'plastic' }, ink: { ...INK, color: '#241a4a' } },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, hem = t.m('hips', 0.02), O = LAYER.top + 0.004, e = torsoEase(c, 0.55), fit: Fit = (th, tt) => O + e(th, tt) + 0.014 * Math.sin(Math.PI * clamp((tt - hem) / (t.m('chest') - hem), 0, 1)) ** 0.8 * (1 + 0.12 * Math.sin(th * 7 + tt * 14)), neck: Line = (th) => t.m('neckBase', 0.0 - 0.012 * near(th, FRONT, 0.5));
    bodice(c, 'main', hem, neck, (_k, th, tt) => fit(th, tt), undefined, 34); band(c, 'trim', t, hem - 0.004 / L, hem + 0.034 / L, O - 0.001, 0.005, { cols: 72, offset: (k, th) => O - 0.001 + 0.005 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) + 0.0009 * Math.cos(th * 34) });
    // the zigzags: round the breast and the back, a broad one over a thin one
    const zz = (th: number, n: number) => 2 * Math.abs(((th * n) / TAU + 100) % 1 - 0.5) - 0.5, ch = t.m('chest', -0.045);
    c.loft('second', t, { from: (th) => ch + (0.05 * zz(th, 6)) / L, to: (th) => ch + (0.05 + 0.05 * zz(th, 6)) / L, steps: 5, cols: 72, tear: false, offset: (_k, th, tt) => fit(th, tt) + 0.0016 }); c.loft('third', t, { from: (th) => ch - (0.026 - 0.05 * zz(th, 6)) / L, to: (th) => ch - (0.01 - 0.05 * zz(th, 6)) / L, steps: 3, cols: 72, tear: false, offset: (_k, th, tt) => fit(th, tt) + 0.0016 });
    c.loft('main', t, { from: (th) => neck(th) - 0.01 / L, to: t.m('neckBase', 0.036), theta: [FRONT + 0.08, FRONT + TAU - 0.08], steps: 5, lipEnd: 0.005, tear: false, offset: (k) => O - 0.001 + 0.005 * Math.sin(Math.PI * Math.min(1, k * 1.05)) ** 0.6 }); const z1 = neck(FRONT) + 0.02 / L; strokes(c, 'zip', t, (th, tt) => fit(th, tt) + 0.0026, [[hem + 0.004 / L, c.ragged ? t.m('chest') : z1, FRONT, FRONT]], { taper: false, width: 0.0042, n: 40 });
    bodyLines(c, 'ink', fit, hem + 0.035 / L, { front: 0 });
    const w = arm.m('wrist', -0.008), base = fitted(c, O, { tight: 0.009, slack: 0.012, folds: 0.006 }), sl: Fit = (th, tt) => base(th, tt) + 0.008 * Math.sin(Math.PI * clamp((tt - arm.m('bicep')) / (w - arm.m('bicep')), 0, 1)) + 0.006 * smoothstep(w - 0.07 / AL, w - 0.03 / AL, tt) * (1 - smoothstep(w - 0.03 / AL, w - 0.006 / AL, tt)); fittedSleeves(c, 'main', w, sl, { ink: 'ink', neck }); cuffs(c, 'trim', w, sl(0, w) - 0.002, 0.026, 0.004);
    c.sides((side) => { const tube = c.tube('arm', side), a = arm.m('bicep', 0.01); c.loft('second', tube, { from: (th) => a + (0.035 * zz(th, 3)) / AL, to: (th) => a + (0.045 + 0.035 * zz(th, 3)) / AL, steps: 4, cols: 36, tear: false, offset: (_k, th, tt) => sl(th, tt) + 0.0016 }); c.loft('third', tube, { from: (th) => a + (0.057 + 0.035 * zz(th, 3)) / AL, to: (th) => a + (0.071 + 0.035 * zz(th, 3)) / AL, steps: 3, cols: 36, tear: false, offset: (_k, th, tt) => sl(th, tt) + 0.0016 }); });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.02), c.t.torso.m('collar', -0.02)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'shellpants',
  slot: 'bottom',
  ...filed('modern europe | modern scifi'),
  label: 'Shell suit, trousers',
  about: 'Wide thin nylon trousers drawn in at the ankle, with a zigzag down each side: they rustle at every step.',
  walks: ['townsfolk', 'rogue', 'performer', 'traveller'],
  tags: ['bulky'],
  channels: { main: { label: 'Nylon', color: '#5a3fa8' }, second: { label: 'Zigzag', color: '#2fb7b0' }, trim: { label: 'Elastic', color: '#46308a', kind: 'knit' }, ink: { ...INK, color: '#241a4a' } },
  build(c) {
    const leg = c.t.legL, L = leg.length, B = LAYER.bottom + 0.002, top = seat(c, 'main', B), knee = leg.m('knee'), end = leg.m('ankle', -0.02), fold = creases(leg, leg.m('knee', 0.01), BACK, 0.005), off: Fit = (th, tt) => { const k = clamp(tt / end, 0, 1); return B + 0.017 * Math.pow(Math.sin(Math.PI * Math.pow(k, 0.8) * 0.97), 0.7) * (1 + 0.14 * Math.sin(th * 5 + k * 9)) + 0.009 * smoothstep(0.82, 0.9, k) * (1 - smoothstep(0.92, 0.985, k)) + (tt > 0 ? fold(th, tt) : 0); };
    trouserLegs(c, 'main', end, (_k, th, tt) => off(th, tt), 0.004, finer(leg, knee, 28, 0.14));
    c.sides((side, sgn) => { const tube = c.tube('leg', side), o = outer(sgn), zig = (tt: number) => 0.17 * (2 * Math.abs(((tt * L) / 0.13 + 50) % 1 - 0.5) - 0.5); c.loft('second', tube, { from: leg.m('hip', 0.02), to: end - 0.05 / L, theta: [0, 1], rows: 60, cols: 3, tear: false, warp: (p, _k, u, tt) => { const th = o + zig(tt) + lerp(-0.13, 0.13, u); p.copy(on(tube, tt, th, off(th, tt) + 0.0018).p); } }); c.loft('trim', tube, { from: end - 0.012 / L, to: end + 0.026 / L, steps: 5, cols: 48, tear: false, offset: (k, th) => B - 0.002 + 0.0046 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) + 0.0008 * Math.cos(th * 22) }); legLines(c, 'ink', tube, sgn, off, end, { seam: false }); });
    band(c, 'trim', c.t.torso, top - 0.036, top + 0.002, B, 0.003, { cols: 72 });
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(c.t.legL.m('ankle', c.ragged ? -0.07 : -0.02))],
});

registerPart({
  id: 'leotard',
  slot: 'top',
  ...filed('machine-modern | scifi'),
  label: 'Leotard & belt',
  about: 'A shiny leotard cut very high at the hip and low at the neck, over tights that end where the leg warmers begin, with a belt round it that holds nothing up: five, six, seven, eight, and once more.',
  walks: ['performer', 'townsfolk'],
  frame: 'feminine',
  tags: ['lowneck', 'fitted', 'hips'],
  channels: { main: { label: 'Leotard', color: '#e8407a', kind: 'knit' }, trim: { label: 'Binding & side stripe', color: '#3fb8c8', kind: 'knit' }, belt: { label: 'Belt', color: '#f2efe8', kind: 'leather' }, ink: { ...INK, color: '#7a1f42' } },
  build(c) {
    const t = c.t.torso, L = t.length, O = c.has('bottom') ? LAYER.bottom + 0.0066 : LAYER.under + 0.0024, line = strapLine(c, 0.125, 0.115, c.torn ? 0.1 : 0.12, 1, 0.034), leg = c.t.legL, low = t.m('belt', 0.0);
    seat(c, 'main', O, 0); bodice(c, 'main', low, line, O);
    const cut = (sgn: number) => (th: number) => leg.m('hip', 0.1 - 0.075 * Math.max(0, sgn * Math.cos(th)) + 0.02 * near(th, BACK, 1.2)); c.sides((side, sgn) => { const e = cut(sgn), tube = c.tube('leg', side); c.loft('main', tube, { from: 0, to: e, rows: 24, cols: 40, offset: O, lipEnd: 0.003 }); c.loft('trim', tube, { from: (th) => e(th) - 0.008 / leg.length, to: e, steps: 3, cols: 40, offset: (k) => O + 0.0005 + 0.0014 * Math.sin(Math.PI * k) }); });
    for (const a of [0, Math.PI]) c.loft('trim', t, { from: low, to: (th) => line(th) - 0.012 / L, theta: [a - 0.22, a + 0.22], rows: 18, cols: 5, tear: false, offset: () => O + 0.0009 });
    edging(c, 'trim', line, O + 0.0004, 0.0028); bustLines(c, 'ink', () => O); const y = t.m('waist', -0.03); band(c, 'belt', t, y - 0.012 / L, y + 0.012 / L, O + 0.0006, 0.0034, { tear: false }); const b = on(t, y, FRONT, O + 0.0046); ball(c.m('trim'), facing(b.p, b.n, [0.015, 0.0165, 0.0032]), skinAt(t, y), { rows: 4, cols: 12 });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('belt', 0.0), c.t.torso.m('chest', -0.05)), seatCover(c, c.t.torso.m('belt'))],
});

registerPart({
  id: 'legwarmers',
  slot: 'legs',
  ...filed('modern | scifi'),
  label: 'Leg warmers',
  about: 'Two knitted tubes that end at the ankle and at the knee and stay at neither: pushed down into thick folds, with a stripe at the top. They began in cold rehearsal rooms and got as far as offices.',
  walks: ['performer', 'townsfolk'],
  channels: { main: { label: 'Wool', color: '#3fb8c8', kind: 'knit' }, stripe: { label: 'Stripes', color: '#f2e24a', kind: 'knit' } },
  build(c) {
    const leg = c.t.legL, L = leg.length, B = Math.max(0.0035, c.has('bottom') ? LAYER.bottom - 0.001 : 0) + (c.has('boots', 'high') ? 0.02 : 0);
    c.sides((side, sgn) => { const tube = c.tube('leg', side), a = leg.m('knee', c.ragged && sgn < 0 ? 0.17 : 0.075), z = leg.m('ankle', 0.012), n = 7.5, S: Fit = (th, tt) => { const f = clamp((tt - a) / (z - a), 0, 1); return B + 0.003 + (0.003 + 0.011 * Math.pow(f, 0.8)) * Math.pow(Math.abs(Math.sin(f * Math.PI * n + 0.35 * Math.sin(th * 2 + sgn))), 0.75) + 0.006 * smoothstep(0.55, 0.95, f); }; c.loft('main', tube, { from: a, to: z, rows: 150, cols: 46, tear: false, lipStart: 0.004, lipEnd: 0.006, offset: (_k, th, tt) => S(th, tt) + 0.0006 * Math.cos(th * 24) }); for (const y of [0.012, 0.03]) band(c, 'stripe', tube, a + y / L, a + (y + 0.01) / L, 0, 0, { offset: (_k, th, tt) => S(th, tt) + 0.0012, steps: 4, cols: 46, tear: false }); });
  },
});

registerPart({
  id: 'discoshirt',
  slot: 'top',
  ...filed('modern americas europe | modern'),
  label: 'Shirt open to the breastbone',
  about: 'A satin shirt that fits like a skin and is buttoned from half-way down, a collar with points out to the shoulders, broad figured bands down the front and sleeves that puff over a deep cuff. It has one good night a week.',
  walks: ['performer', 'rogue', 'townsfolk'],
  tags: ['sleeves', 'lowneck'],
  channels: { main: { label: 'Satin', color: '#e8e2f0' }, figure: { label: 'Pattern', color: '#b5762f' }, second: { label: 'Second pattern', color: '#6a3a24' }, buttons: { label: 'Buttons', color: '#d9b04a', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.top, e = topEase(c), fit: Fit = (th, tt) => O + 0.5 * e(th, tt) + breast(c, th, tt), hem = t.m('hips', 0.03), low = t.m('chest', -0.085), neck: Line = (th) => { const a = Math.abs(((th - FRONT + 3 * Math.PI) % TAU) - Math.PI); return lerp(low, t.m('neckBase', -0.006), smoothstep(0, 0.62, a)); };
    bodice(c, 'main', hem, neck, (_k, th, tt) => fit(th, tt));
    // figures: rows of rings between two bands, down both fronts and once down the back
    for (const m of [FRONT + 0.62, FRONT - 0.62, BACK]) { for (const x of [-0.17, 0.17]) c.loft('second', t, { from: hem, to: (th) => neck(th) - 0.004 / L, theta: [m + x - 0.022, m + x + 0.022], rows: 22, cols: 2, tear: false, offset: (_k, th, tt) => fit(th, tt) + 0.0009 }); for (let i = 0; i < 9; i++) { const y = hem + (0.026 + i * 0.05) / L; if (y > t.m('shoulder', -0.05) || y > neck(m - Math.sign(m - FRONT) * 0.1) - 0.02 / L) continue; const q = on(t, y, m, fit(m, y) + 0.0006); ball(c.m('figure'), facing(q.p, q.n, [0.0172, 0.0205, 0.0014]), skinAt(t, y), { rows: 3, cols: 14 }); ball(c.m('second'), facing(q.p, q.n, [0.0085, 0.0105, 0.0026]), skinAt(t, y), { rows: 3, cols: 10 }); } }
    // the collar: two long points that lie out on the shoulders
    for (const s of [1, -1]) c.loft('main', t, { from: t.m('neckBase', 0.018), to: (u) => lerp(low + 0.03 / L, t.m('collar', -0.052), smoothstep(0, 0.45, u)) + 0.001 * u, theta: [0, 1], rows: 12, cols: 14, tear: false, lipEnd: 0.003, warp: (p, k, u, tt) => { const top = FRONT + s * lerp(0.42, Math.PI, u), out = 0.55 * Math.pow(1 - u, 1.4) * k, th = top + s * out, f = lerp(t.m('neckBase', 0.018), tt, 1), q = on(t, Math.min(f, neck(th) + 0.024 / L + (1 - k) * 0.02), th, O + 0.003 + 0.011 * Math.sin(Math.PI * Math.min(1, k * 1.15)) + 0.002 * k); p.copy(q.p); } });
    buttonRow(c, 'buttons', hem + 0.03 / L, low - 0.016 / L, c.ragged ? 3 : 4, FRONT, (th, tt) => fit(th, tt) + 0.002, 0.0062, 5); strokes(c, 'ink', t, (th, tt) => fit(th, tt) + 0.0004, [[hem, low, FRONT - 0.05, FRONT - 0.05]], { taper: false, width: 0.0014, n: 12 }); bodyLines(c, 'ink', fit, hem, { front: 0 });
    const w = arm.m('wrist', -0.01), base = fitted(c, O - 0.0005, { tight: 0.002, slack: 0.002 }), el = arm.m('elbow'), sl: Fit = (th, tt) => base(th, tt) + 0.024 * smoothstep(el - 0.02 / AL, w - 0.085 / AL, tt) * (1 - smoothstep(w - 0.075 / AL, w - 0.05 / AL, tt)) * (1 + 0.12 * Math.sin(th * 7)); fittedSleeves(c, 'main', w, sl, { ink: 'ink', neck }); cuffs(c, 'main', w, base(0, w) + 0.0008, 0.052, 0.003); c.sides((side) => { const tube = c.tube('arm', side); for (const y of [0.014, 0.032]) { const q = on(tube, w - y / AL, 200 * DEG, base(200 * DEG, w) + 0.004); ball(c.m('buttons'), facing(q.p, q.n, [0.0056, 0.0056, 0.0024]), skinAt(tube, w), { rows: 3, cols: 7 }); } });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.03), c.t.torso.m('chest', -0.12)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

// ------------------------------------------------------------------------------------------------ for an afternoon, and for a trade

registerPart({
  id: 'gradgown',
  slot: 'cape',
  ...filed('renaissance-modern europe | modern'),
  label: 'Graduation gown & hood',
  about: 'A black gown of thin stuff worn open over whatever is one\'s best, gathered into a yoke, with wide sleeves that hang from the elbow like flags, and round the neck a hood nobody pulls up, lined in the colour of what was studied. Hired until four o\'clock.',
  walks: ['learned', 'townsfolk'],
  tags: ['long'],
  channels: { main: { label: 'Gown', color: '#17161b' }, lining: { label: 'Lining of the hood', color: '#8a2f4a' }, edge: { label: 'Edge of the hood', color: '#e9e4d6', kind: 'fur' }, ink: { ...INK, color: '#4a4852' } },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = topLayer(c) + 0.007, waist = t.m('waist', -0.02), g = 0.34, all: [number, number] = [FRONT + g, FRONT + TAU - g], e = topEase(c), neck: Line = () => t.m('neckBase', -0.008), fit: Fit = (th, tt) => O + e(th, tt) + 0.012 * (1 - smoothstep(waist, t.m('chest', 0.02), tt));
    bodice(c, 'main', waist, neck, (_k, th, tt) => fit(th, tt), all, 24, 46);
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.torn ? 0.5 : 0.3, offset: O + 0.012, flare: 0.3, pleats: 10, pleatDepth: 0.02, cols: 88, rows: 18, theta: all, clear: 0.05, seat: 0.09, sweep: 0.5, lip: 0.006 }; skirt(c, 'main', shape); skirtLines(c, 'ink', shape, [BACK, BACK + 0.62, BACK - 0.62, BACK + 1.24, BACK - 1.24], [0.03, 0.95], 0.007); for (const s of [1, -1]) { ridge(c, 'main', t, waist, neck(FRONT) - 0.006 / L, FRONT + s * (g + 0.05), 0.07, (_k, th, tt) => fit(th, tt) + 0.0005, 0.0026, 18); }
    // gathers under the yoke
    for (const x of [-0.8, -0.5, -0.2, 0.2, 0.5, 0.8]) strokes(c, 'ink', t, fit, [[t.m('shoulder', -0.06), waist + 0.02 / L, BACK + x * 0.8, BACK + x]], { width: 0.0022 }); strokes(c, 'ink', t, fit, [[t.m('shoulder', -0.055), t.m('shoulder', -0.055), BACK - 1.1, BACK + 1.1]], { taper: false, width: 0.0016, n: 16 });
    // the sleeve: a bell, wider all the way to its mouth and deepest under the arm
    const el = arm.m('wrist', c.torn ? -0.12 : -0.035), sl: Fit = (th, tt) => { const f = smoothstep(arm.m('shoulder', 0.05), el, tt); return O + 0.004 + (0.022 * f + 0.085 * Math.pow(f, 1.5) * near(th, 270 * DEG, 1.75)) * (1 + 0.1 * Math.sin(th * 5 + 1) * f); }; fittedSleeves(c, 'main', el, sl, { neck, lip: 0.005, ink: 'ink' }); c.sides((side) => { const tube = c.tube('arm', side); for (const a of [236, 270, 304]) strokes(c, 'ink', tube, sl, [[arm.m('shoulder', 0.1), el - 0.012 / AL, (270 + (a - 270) * 0.6) * DEG, a * DEG]], { width: 0.0024 }); });
    // the hood: a V of its lining in front, a long bag of it down the back
    const G = O + 0.008; for (const s of [1, -1]) { const V = (u: number) => { const f = u; return on(t, lerp(t.m('chest', 0.0), t.m('neckBase', -0.002), Math.pow(f, 0.7)), FRONT + s * lerp(0.05, 1.9, Math.pow(f, 1.25)), G); }, P = spread(0, 1, 16).map(V); ribbon(c.m('main'), P, 0.021, 0.005, torsoSkin(c)); ribbon(c.m('edge'), P.map((q) => ({ p: q.p.clone().add(new Vector3(-s * 0.0, 0.012, 0)).addScaledVector(q.n, 0.003), n: q.n })), 0.0075, 0.005, torsoSkin(c)); }
    for (const [ch, k, up] of [['main', 1, 0], ['lining', 0.66, 0.006], ['edge', 0.82, 0.003]] as const) sheet(c.m(ch), 18, 14, (u, v, q) => { const x = u * 2 - 1, w = lerp(0.95, 0.42, Math.pow(v, 0.8)) * k * (1 - 0.35 * smoothstep(0.9, 1, v)), y = lerp(t.m('neckBase', 0.0), t.m('waist', -0.01), v * (ch === 'main' ? 1 : 0.86) * (1 - 0.06 * x * x)), th = BACK + x * w; q.copy(on(t, y, th, fit(th, y) + 0.005 + up + 0.016 * (1 - x * x) * Math.sin(Math.PI * Math.min(1, v * 1.1 + 0.05))).p); }, torsoSkin(c), new Vector3(0, 0, -1));
  },
});

registerPart({
  id: 'mortarboard',
  slot: 'hat',
  ...filed('renaissance-modern europe | modern'),
  label: 'Square cap',
  about: 'A black skull cap with a square board on top of it, one corner to the front, and a tassel from a button in the middle that is on one side before and on the other side after. Thrown in the air once, and then looked for.',
  walks: ['learned', 'townsfolk'],
  channels: { main: { label: 'Cloth', color: '#17161b', kind: 'felt' }, tassel: { label: 'Tassel', color: '#d9b04a', kind: 'braid' } },
  hat: { hair: 'tuck', line: 0.72 },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), line = lineOf(c) - 0.01, g = gapOf(c, line - 0.02) + 0.002; dome(c, 'main', (th) => line - 0.035 * hnear(th, BACK, 2.2), () => g, undefined, 40, 14); hoop(c, 'main', line - 0.004, line + 0.03, g + 0.001, 0.002);
    const m = bandFrame(c, line, g, { tilt: -3 }), top = onHead(c, 1, 0, g).p, H = top.y + 0.007 * hs, W = 0.147 * hs, C = new Vector3(0, H, new Vector3(0, 0, 0).applyMatrix4(m).z + 0.004), P = (x: number, z: number, y = 0) => new Vector3(C.x + ((x - z) / Math.SQRT2) * W, C.y + y + (c.ragged ? -0.02 * Math.max(0, x) ** 2 : 0) + 0.1 * -0.05 * (x + z) * W, C.z + ((x + z) / Math.SQRT2) * W);
    for (const s of [1, -1]) sheet(c.m('main'), 6, 6, (u, v, q) => { const x = s > 0 ? u * 2 - 1 : 1 - u * 2; q.copy(P(x, v * 2 - 1, s * 0.0028 * hs)); }, () => hd, new Vector3(0, s, 0)); const e: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; sweep(c.m('main'), e.flatMap(([x, z], i) => { const [a, b] = e[(i + 1) % 4]; return [0.02, 0.5, 0.98].map((f) => P(lerp(x, a, f), lerp(z, b, f))); }), 0.0034 * hs, hd, { cols: 6, closed: true });
    lathe(c.m('main'), [[0.055 * hs, -0.034 * hs], [0.06 * hs, -0.012 * hs], [0.064 * hs, -0.001 * hs]], xf([C.x, C.y, C.z]), hd, { cols: 20 });
    if (c.torn) return; ball(c.m('tassel'), xf([C.x, C.y + 0.004 * hs, C.z], [0, 0, 0], [0.0085 * hs, 0.0045 * hs, 0.0085 * hs]), hd, { rows: 4, cols: 10 }); const E = P(0.98, 0.2, 0.004 * hs), D = E.clone().add(new Vector3(0.006 * hs, -0.012 * hs, 0)); sweep(c.m('tassel'), [P(0, 0, 0.005 * hs), P(0.5, 0.1, 0.005 * hs), E, D, D.clone().add(new Vector3(0, -0.05 * hs, 0))], 0.0022 * hs, hd, { cols: 5 }); const T = D.clone().add(new Vector3(0, -0.05 * hs, 0)); lathe(c.m('tassel'), [[0, -0.056 * hs], [0.0105 * hs, -0.056 * hs], [0.0078 * hs, -0.02 * hs], [0.0062 * hs, -0.01 * hs], [0.0076 * hs, -0.004 * hs], [0.003 * hs, 0.002 * hs]], xf(T.toArray() as [number, number, number]), hd, { cols: 10 });
  },
});

registerPart({
  id: 'beesuit',
  slot: 'top',
  ...filed('steam-modern europe americas | modern wasteland'),
  label: 'Beekeeper\'s smock',
  about: 'A loose smock of thick white cotton with elastic at the hem and the wrists, a zip round the collar for the hood and one big pocket on the breast that holds the hive tool and a tin of sweets: white, because the bees take anything dark for a bear.',
  walks: ['labourer', 'townsfolk', 'learned'],
  tags: ['ease', 'sleeves', 'thicksleeves'],
  channels: { main: { label: 'Cotton', color: '#efece0' }, trim: { label: 'Elastic & zip', color: '#c9a24a', kind: 'knit' }, tool: { label: 'Hive tool', color: '#b8402e', kind: 'metal' }, ink: { ...INK, color: '#7a7566' } },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.top + 0.004, e = torsoEase(c, 0.6), hem = t.m('hips', -0.01), fit: Fit = (th, tt) => O + e(th, tt) + 0.012 * Math.sin(Math.PI * clamp((tt - hem) / (t.m('chest') - hem), 0, 1)) + 0.0014 * Math.sin(th * 6), neck: Line = () => t.m('neckBase', 0.0);
    bodice(c, 'main', hem, neck, (_k, th, tt) => fit(th, tt)); band(c, 'main', t, hem - 0.003 / L, hem + 0.026 / L, O, 0.005, { cols: 72, offset: (k, th) => O + 0.005 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) + 0.001 * Math.cos(th * 30) }); band(c, 'trim', t, neck(0) - 0.004 / L, neck(0) + 0.014 / L, O + 0.001, 0.004, { tear: false }); strokes(c, 'trim', t, (th, tt) => fit(th, tt) + 0.0016, [[hem + 0.02 / L, neck(0), FRONT, FRONT]], { taper: false, width: 0.004, n: 30 }); bodyLines(c, 'ink', fit, hem + 0.02 / L, { front: 0 });
    const y0 = t.m('chest', -0.1), y1 = t.m('chest', -0.005), m = FRONT + 0.52; patch(c, 'main', t, y0, y1, m - 0.29, m + 0.29, (_k, th, tt) => fit(th, tt), 0.006, 5); strokes(c, 'ink', t, (th, tt) => fit(th, tt) + 0.0062, [[y1 - 0.01 / L, y1 - 0.01 / L, m - 0.29, m + 0.29]], { taper: false, width: 0.0014, n: 10 }); if (!c.torn) { const a = on(t, y1 - 0.02 / L, m + 0.08, fit(m, y1) + 0.004), b = on(t, y1 + 0.035 / L, m + 0.08, fit(m, y1) + 0.008), sk = skinAt(t, y1); sweep(c.m('tool'), [a.p, b.p, b.p.clone().add(new Vector3(-0.004, 0.012, -0.006))], (): [number, number] => [0.0085, 0.0018], sk, { cols: 6, caps: true, up: X }); }
    const w = arm.m('wrist', 0.0), sl = fitted(c, O, { tight: 0.008, slack: 0.012, folds: 0.004 }); fittedSleeves(c, 'main', w, (th, tt) => sl(th, tt) + 0.005 * smoothstep(w - 0.08 / AL, w - 0.035 / AL, tt) * (1 - smoothstep(w - 0.03 / AL, w, tt)), { ink: 'ink', neck }); cuffs(c, 'main', w, sl(0, w) - 0.002, 0.024, 0.004);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', -0.01), c.t.torso.m('collar', -0.02)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'beeveil',
  slot: 'hat',
  ...filed('steam-modern europe americas | modern wasteland'),
  label: 'Beekeeper\'s hat & veil',
  about: 'A straw hat with a wide brim and a black net hung from the edge of it all the way round, held off the face by two hoops and tied down over the shoulders. From inside one sees the bees very well.',
  walks: ['labourer', 'townsfolk', 'learned'],
  tags: ['hood-up'],
  channels: { main: { label: 'Straw', color: '#d9c48a', kind: 'straw' }, net: { label: 'Net', color: '#1c1c1e', kind: 'glass', opacity: 0.42 }, hoops: { label: 'Hoops & skirt', color: '#efece0' } },
  hat: { hair: 'tuck', line: 0.71 },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), line = lineOf(c), g = gapOf(c, line - 0.03) + 0.003, m = bandFrame(c, line, g, { tilt: -3 }), R = 0.182 * hs, sh = topGap(c) + 0.03; lathe(c.m('main'), [[1.03, -0.004], [1.02, 0.05], [0.96, 0.088], [0.72, 0.108], [0, 0.112]], m, hd, { cols: 34 });
    const mid = new Vector3(0, 0, 0).applyMatrix4(m), top = mid.y + 0.002 * hs, low = c.d.shoulderY + sh + 0.02, sq = 1.1; for (const s of [1, -1]) sheet(c.m('main'), 48, 5, (u, v, q) => { const a = (s > 0 ? -u : u) * TAU, r = lerp(0.072 * hs, R, v); q.set(r * Math.cos(a), top - 0.013 * hs * v * v + s * 0.0016, mid.z + r * sq * Math.sin(a)); }, () => hd, Y.clone().multiplyScalar(s));
    // the net: see-through, a few of its folds drawn
    const at = (a: number, v: number) => { const y = lerp(top - 0.014 * hs, low, v), r = R * (1 - 0.06 * v) * (1 + 0.014 * Math.sin(a * 9 + v * 4)); return new Vector3(r * Math.cos(a), y, mid.z + r * sq * Math.sin(a) + 0.012 * v); }; sheet(c.m('net'), 72, 8, (u, v, q) => { q.copy(at(-u * TAU, v)); }, () => hd, (p) => new Vector3(p.x, 0, p.z - mid.z).normalize());
    for (const v of [0.02, 0.5]) sweep(c.m('hoops'), spread(0, TAU, 45).slice(0, 44).map((a) => at(a, v)), 0.0026 * hs, hd, { cols: 5, closed: true });
    // the skirt of it, over the shoulders
    const sk = c.rigid('Chest'); for (const s of [1, -1]) sheet(c.m('hoops'), 56, 6, (u, v, q) => { const a = (s > 0 ? -u : u) * TAU, p = at(a, 1), w = Math.abs(Math.cos(a)), rx = lerp(1, 1.24, v), y = low - v * (0.055 + 0.0 * w) - 0.03 * w * v; q.set(p.x * rx, y, mid.z + (p.z - mid.z) * lerp(1, 1.03, v)); q.y += s * 0.001; }, () => sk, new Vector3(0, s, 0));
  },
});

registerPart({
  id: 'barwig',
  slot: 'hat',
  ...filed('renaissance-modern europe | modern'),
  label: 'Short wig of the bar',
  about: 'A small grey horsehair wig that sits on top of the hair like a hat a size too small: a frizzed crown, three rows of stiff curls behind each ear and two thin tails with a loop at the back. The older and yellower it is, the more cases it has lost.',
  walks: ['learned', 'gentry'],
  channels: { main: { label: 'Horsehair', color: '#dcd4c0', kind: 'hair' }, ink: { ...INK, color: '#7a715c' } },
  hat: { hair: 'tuck', line: 0.74 },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), line = lineOf(c), g = gapOf(c, line - 0.02) + 0.006 * hs, edge = (th: number) => lerp(line - 0.3, line - 0.005, Math.pow(hnear(th, FRONT, 1.7), 0.5));
    dome(c, 'main', edge, (k, th) => g + 0.0024 * hs * Math.sin(k * 30 + th * 3) * (1 - 0.6 * k) + 0.002 * hs * Math.sin(th * 24) * (1 - k), undefined, 60, 26); sweep(c.m('main'), spread(-1.25, 1.25, 22).map((x) => { const q = onHead(c, edge(FRONT + x) + 0.006, FRONT + x, g); return q.p; }), 0.0058 * hs, hd, { cols: 6, caps: true });
    const roll = (t: number, th: number, w: number, r: number) => { const q = onHead(c, t, th, g + 0.006 * hs), d = new Vector3(-q.n.z, 0, q.n.x).normalize(), a = q.p.clone().addScaledVector(d, -w), z = q.p.clone().addScaledVector(d, w); sweep(c.m('main'), [a, q.p, z], (f) => r * (0.9 + 0.1 * Math.sin(Math.PI * f)), hd, { cols: 9, caps: true }); for (const e of [a, z]) ball(c.m('ink'), xf(e.toArray() as [number, number, number], [0, 0, 0], 0.0042 * hs), hd, { rows: 4, cols: 6 }); };
    for (const s of [1, -1]) for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) if (!(c.torn && i === 2 && s > 0)) roll(line - 0.12 - i * 0.075, FRONT + s * (1.62 + j * 0.56), 0.0235 * hs, 0.0125 * hs);
    // the two tails
    const nape = onHead(c, line - 0.32, BACK, g + 0.004 * hs).p; for (const s of [1, -1]) { const x = s * 0.0125 * hs, a = nape.clone().add(new Vector3(x, 0.02 * hs, -0.004)), pts = [a, a.clone().add(new Vector3(x * 0.4, -0.04 * hs, -0.012 * hs)), a.clone().add(new Vector3(x * 0.6, -0.085 * hs, -0.016 * hs))]; sweep(c.m('main'), pts, 0.0052 * hs, hd, { cols: 6, caps: true }); const e = pts[2]; sweep(c.m('main'), spread(0, TAU, 13).slice(0, 12).map((q) => e.clone().add(new Vector3(0.0085 * hs * Math.sin(q), -0.012 * hs + 0.012 * hs * Math.cos(q), 0))), 0.0034 * hs, hd, { cols: 5, closed: true }); }
  },
});

// ------------------------------------------------------------------------------------------------ the match

registerPart({
  id: 'wrestlesinglet',
  slot: 'top',
  ...filed('machine-modern | scifi'),
  label: 'Wrestler\'s singlet',
  about: 'One piece of stretch from the middle of the thighs to two narrow straps, cut so low under the arms that there is nothing there to take hold of, a stripe down each side: it hides nothing, and least of all what one had for dinner.',
  walks: ['performer', 'guard', 'labourer'],
  tags: ['lowneck', 'fitted', 'hips'],
  channels: { main: { label: 'Stretch', color: '#a8242c', kind: 'knit' }, side: { label: 'Side stripe', color: '#f2efe6', kind: 'knit' }, trim: { label: 'Binding', color: '#24232a', kind: 'knit' }, ink: { ...INK, color: '#4a1216' } },
  build(c) {
    const t = c.t.torso, L = t.length, O = LAYER.under + 0.0026, leg = c.t.legL, LL = leg.length, line = strapLine(c, 0.18, 0.13, 0.12, 0.92, 0.036), low = t.m('belt', 0.0), end = leg.m('hip', 0.2), e = topEase(c), fit: Fit = (th, tt) => O + 0.8 * e(th, tt) + breast(c, th, tt);
    seat(c, 'main', O, 0); bodice(c, 'main', low, line, (_k, th, tt) => fit(th, tt)); trouserLegs(c, 'main', end, O, 0.003, finer(leg, leg.m('hip', 0.05), 26, 0.12));
    c.sides((side, sgn) => { const tube = c.tube('leg', side), o = outer(sgn); band(c, 'trim', tube, end - 0.014 / LL, end + 0.002 / LL, O, 0.0018, { tear: false }); c.loft('side', tube, { from: leg.m('hip', -0.02), to: end - 0.015 / LL, theta: [o - 0.36, o + 0.36], rows: 14, cols: 6, tear: false, offset: () => O + 0.0011 }); });
    for (const a of [0, Math.PI]) c.loft('side', t, { from: t.m('hips', -0.02), to: (th) => line(th) - 0.01 / L, theta: [a - 0.34, a + 0.34], rows: 20, cols: 6, tear: false, offset: (_k, th, tt) => fit(th, tt) + 0.0011 });
    edging(c, 'trim', line, O + 0.0014, 0.003); bustLines(c, 'ink', fit); const q = on(t, t.m('chest', -0.06), FRONT, fit(FRONT, t.m('chest', -0.06)) + 0.0008), sk = skinAt(t, t.m('chest', -0.06)); if (!c.torn) { ball(c.m('side'), facing(q.p, q.n, [0.027, 0.03, 0.0018]), sk, { rows: 3, cols: 16 }); ball(c.m('trim'), facing(q.p, q.n, [0.0175, 0.02, 0.0028]), sk, { rows: 3, cols: 4 }); }
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('belt', 0.0), c.t.torso.m('chest', -0.07)), seatCover(c, c.t.torso.m('belt')), ...legCover(c.t.legL.m('hip', 0.2))],
});

registerPart({
  id: 'refshirt',
  slot: 'top',
  ...filed('machine-modern | scifi wasteland'),
  label: 'Referee\'s shirt',
  about: 'A shirt in upright stripes of black and white so that nobody passes to it, a black collar, a pocket with two cards in it, a yellow and a red. It is the only one on the field that everybody agrees about.',
  walks: ['guard', 'townsfolk', 'performer'],
  tags: ['ease', 'halfsleeves'],
  channels: { main: { label: 'White', color: '#f4f2ea', kind: 'knit' }, stripe: { label: 'Black', color: '#1b1b20', kind: 'knit' }, card: { label: 'Card', color: '#f0c43a', kind: 'plastic' }, card2: { label: 'Second card', color: '#d8342a', kind: 'plastic' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.top + 0.001, e = torsoEase(c), fit: Fit = (th, tt) => O + e(th, tt), neck = neckline(c), hem = t.m('hips', 0.03), N = 13;
    bodice(c, 'main', hem, neck, (_k, th, tt) => fit(th, tt)); for (let i = 0; i < N; i++) { const a = FRONT + ((i + 0.5) / N) * TAU; c.loft('stripe', t, { from: hem, to: (th) => neck(th) - 0.003 / L, theta: [a - (0.26 * TAU) / N, a + (0.26 * TAU) / N], rows: 30, cols: 4, offset: (_k, th, tt) => fit(th, tt) + 0.0009 }); }
    turnCollar(c, 'stripe', O + 0.001, { leaf: 0.036, point: 0.018 }); band(c, 'stripe', t, hem - 0.001 / L, hem + 0.012 / L, 0, 0, { offset: (_k, th, tt) => fit(th, tt) + 0.0016, steps: 2 }); bodyLines(c, 'ink', fit, hem, { front: 0 });
    const m = FRONT + 0.5, y1 = t.m('chest', 0.02), y0 = y1 - 0.075 / L; patch(c, 'main', t, y0, y1, m - 0.23, m + 0.23, (_k, th, tt) => fit(th, tt) + 0.0008, 0.0034, 4); strokes(c, 'ink', t, (th, tt) => fit(th, tt) + 0.0046, [[y1 - 0.004 / L, y1 - 0.004 / L, m - 0.23, m + 0.23]], { taper: false, width: 0.0014, n: 8 }); const sk = skinAt(t, y1), up = (ch: string, x: number, h: number, o: number) => { const q = on(t, y1 + 0.004 / L, m + x, fit(m, y1) + o); ball(c.m(ch), facing(q.p, q.n, [0.0155, h, 0.0014]), sk, { rows: 3, cols: 8, warp: (p) => p.multiplyScalar(1 / Math.max(Math.abs(p.x), Math.abs(p.y), 0.72)) }); }; if (!c.ragged) up('card2', 0.05, 0.021, 0.0022); up('card', -0.03, 0.016, 0.0032);
    const end = arm.m('bicep', 0.03), sl = fitted(c, O - 0.001, { tight: 0.005, slack: 0.002 }); fittedSleeves(c, 'main', end, sl, { ink: 'ink', neck }); c.sides((side) => { const tube = c.tube('arm', side); for (let i = 0; i < 5; i++) { const a = 90 * DEG + (i / 5) * TAU; c.loft('stripe', tube, { from: arm.m('shoulder', 0.012), to: end, theta: [a - 0.3, a + 0.3], rows: 14, cols: 4, tear: false, offset: (_k, th, tt) => sl(th, tt) + 0.001 }); } band(c, 'stripe', tube, end - 0.012 / AL, end + 0.001 / AL, sl(0, end) + 0.0008, 0.0016, { tear: false }); });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.03), c.t.torso.m('collar', -0.02)), ...armCover(c.t.armL.m('bicep', 0.03))],
});

registerPart({
  id: 'cheertop',
  slot: 'top',
  ...filed('modern americas | modern'),
  label: 'Cheerleader\'s top',
  about: 'A sleeveless shell in the colours of the school that stops above the waist, two chevrons down the front with a letter between them that could be any school\'s, over a long-sleeved bodysuit when it is November.',
  walks: ['performer', 'townsfolk'],
  frame: 'feminine',
  tags: ['fitted', 'crop'],
  channels: { main: { label: 'Shell', color: '#1f3f8a' }, stripe: { label: 'Chevrons', color: '#f4f2ea' }, second: { label: 'Second chevron & letter', color: '#f0b62c' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, O = LAYER.top - 0.001, fit: Fit = () => O, line = strapLine(c, 0.12, 0.05, 0.03, 0.96, 0.055), hem = t.m('waist', 0.0), V = (th: number, y: number) => y + (0.06 * Math.min(1, Math.abs(((th - FRONT + 3 * Math.PI) % TAU) - Math.PI) / 1.1)) / L;
    bodice(c, 'main', hem, line, O); edging(c, 'stripe', line, O + 0.0006, 0.0034); band(c, 'stripe', t, hem - 0.001 / L, hem + 0.014 / L, O, 0.002, { tear: false }); band(c, 'second', t, hem + 0.018 / L, hem + 0.025 / L, O, 0.0016, { tear: false });
    for (const [ch, y, w] of [['stripe', 0.0, 0.02], ['second', 0.027, 0.009]] as const) c.loft(ch, t, { from: (th) => Math.min(V(th, t.m('chest', -0.075 + y)), line(th) - 0.004 / L), to: (th) => Math.min(V(th, t.m('chest', -0.075 + y + w)), line(th) - 0.003 / L), steps: 3, cols: 66, tear: false, offset: () => O + 0.0013 });
    // a letter: an A, for any of them
    if (!c.torn) { const y0 = t.m('chest', -0.035), h = 0.052 / L, q = (x: number, v: number): [number, number] => [y0 + v * h, FRONT - x * 0.3]; for (const P of [[[-0.5, 0], [0, 1]], [[0.5, 0], [0, 1]], [[-0.3, 0.36], [0.3, 0.36]]] as [number, number][][]) piping(c, 'second', t, (f) => q(lerp(P[0][0], P[1][0], f), lerp(P[0][1], P[1][1], f)), () => O - 0.0035, 0.0072, 10, 6); }
    bustLines(c, 'ink', fit); strokes(c, 'ink', t, fit, [[hem + 0.03 / L, line(BACK) - 0.01 / L, BACK, BACK]], { taper: false, width: 0.0014, n: 10 });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', 0.0), c.t.torso.m('chest', -0.02))],
});

registerPart({
  id: 'cheerskirt',
  slot: 'bottom',
  ...filed('modern americas | modern'),
  label: 'Short pleated skirt',
  about: 'A very short skirt of box pleats with the second colour down inside every one of them, so that it changes colour when its wearer jumps, and shorts under it.',
  walks: ['performer', 'townsfolk'],
  frame: 'feminine',
  channels: { main: { label: 'Skirt', color: '#1f3f8a' }, inner: { label: 'Inside the pleats', color: '#f4f2ea' }, trim: { label: 'Band & hem', color: '#f0b62c' }, ink: INK },
  build(c) {
    const t = c.t.torso, top = t.m('belt', 0.02), O = LAYER.bottom, shape: SkirtOpts = { top: t.sOf(top), hem: c.d.hipY - (c.torn ? 0.06 : 0.115), offset: O, flare: 0.3, pleats: 14, pleatDepth: 0.013, sharp: true, cols: 126, rows: 7, clear: 0.02, crease: 0.01 }; underBriefs(c, 'main'); skirt(c, 'main', shape); for (let i = 0; i < 14; i++) { const a = FRONT + ((i + 0.0) / 14) * TAU; skirt(c, 'inner', { ...shape, theta: [a - 0.045, a + 0.045], range: [0.22, 0.985], extra: 0.0014, lip: 0, cols: 3 }); } skirt(c, 'trim', { ...shape, range: [0.9, 0.95], extra: 0.0022, lip: 0 }); band(c, 'trim', t, top - 0.004, top + 0.014, O, 0.003, { tear: false });
  },
  covers: (c) => underBriefsCovers(c),
});

// ------------------------------------------------------------------------------------------------ after dark

registerPart({
  id: 'glowbands',
  slot: 'arms',
  ...filed('modern scifi | wasteland'),
  label: 'Glow bands',
  about: 'Rings of plastic that were cracked over a knee at midnight and light up from inside, five on one arm and three on the other, in every colour there is. By noon they are grey, and still on.',
  walks: ['performer', 'townsfolk', 'rogue'],
  channels: { main: { label: 'Green', color: '#7dff5a', kind: 'glow' }, second: { label: 'Pink', color: '#ff4fc0', kind: 'glow' }, third: { label: 'Blue', color: '#4fc8ff', kind: 'glow' }, clip: { label: 'Joints', color: '#e8e8ea', kind: 'plastic' } },
  build(c) {
    const arm = c.t.armL, g = (c.has('top', 'sleeves') ? topLayer(c) : 0.003) + 0.003; c.sides((side, sgn) => { const tube = c.tube('arm', side), n = (sgn > 0 ? 5 : 3) - (c.ragged ? 1 : 0); for (let i = 0; i < n; i++) { const h = 0.022 + i * 0.0165, tilt = 0.003 * Math.sin(i * 2.1 + sgn), ch = ['main', 'second', 'third'][(i + (sgn > 0 ? 0 : 1)) % 3]; piping(c, ch, tube, (f) => [arm.m('wrist', -h - tilt * Math.cos(f * TAU + i)), 0.2 + f * (TAU - 0.4)], g, 0.005, 30, 7); const q = on(tube, arm.m('wrist', -h - tilt * Math.cos(i)), 0, g); const d = new Vector3().crossVectors(q.n, X).normalize(); sweep(c.m('clip'), [q.p.clone().addScaledVector(d, -0.008), q.p.clone().addScaledVector(d, 0.008)], 0.0045, skinAt(tube, arm.m('wrist', -h)), { cols: 7, caps: true }); } });
  },
});

registerPart({
  id: 'mimeface',
  slot: 'marks',
  ...filed('machine-modern europe | modern'),
  label: 'Face of a mime',
  about: 'What is drawn on a face that has been painted white: thin brows high up on the forehead, a black stroke down through each eye that ends in a point on the cheek, one small tear. The white is the skin colour one gives it. It says everything but words.',
  walks: ['performer'],
  channels: { main: { label: 'Black', color: '#1a181c', kind: 'cloth' }, tear: { label: 'Tear', color: '#3a6ab0', kind: 'cloth' } },
  build(c) {
    const head = c.t.head, H = head.length, e = head.m('eyes'), br = head.m('brow'), taper = (y0: number, y1: number, m: number, w: number) => { for (let i = 0; i < 6; i++) { const f = (i + 0.5) / 6, k = w * (1 - f * 0.86); skinPatch(c, 'main', 'head', Math.min(lerp(y0, y1, i / 6), lerp(y0, y1, (i + 1) / 6)), Math.max(lerp(y0, y1, i / 6), lerp(y0, y1, (i + 1) / 6)), [m - k, m + k], 2); } };
    for (const s of [1, -1]) { const m = FRONT + s * 0.42; taper(e - 0.016 / H, e - 0.05 / H, m, 0.036); taper(e + 0.013 / H, e + 0.026 / H, m, 0.03); for (let i = 0; i < 6; i++) { const Q = (f: number): [number, number] => [br + (0.017 + 0.014 * Math.sin(Math.PI * f)) / H, FRONT + s * lerp(0.2, 0.66, f)], a = Q(i / 6), b = Q((i + 1) / 6); skinLines(c, 'main', 'head', [[a[0], b[0], a[1], b[1]]], 0.0021); } }
    skinPatch(c, 'tear', 'head', e - 0.066 / H, e - 0.057 / H, [FRONT + 0.39, FRONT + 0.45], 3);
  },
});

// ------------------------------------------------------------------------------------------------ inside something large

const FUR = { main: { label: 'Fur', color: '#b9753a', kind: 'fur' as const }, pale: { label: 'Belly & muzzle', color: '#f0dcb4', kind: 'fur' as const } };
const shag = (th: number, t: number) => 0.0022 * Math.sin(th * 9 + t * 40) + 0.0018 * Math.sin(th * 17 - t * 31);
registerPart({
  id: 'mascotsuit',
  slot: 'top',
  ...filed('modern | horror'),
  label: 'Mascot suit, body',
  about: 'The body of a big friendly animal of no particular kind: thick plush over foam, a pear of a stomach in a paler colour, arms like bolsters. Inside it is forty degrees and somebody who needed the money.',
  walks: ['performer'],
  tags: ['outer', 'thicksleeves', 'longsleeve'],
  channels: { ...FUR, ink: { ...INK, color: '#6a3f1c' } },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, hem = t.m('hips', -0.02), O = 0.03, fit: Fit = (th, tt) => O + 0.05 * Math.sin(Math.PI * clamp((tt - t.m('hips', -0.06)) / (t.m('chest', 0.05) - t.m('hips', -0.06)), 0, 1)) * (0.75 + 0.5 * near(th, FRONT, 1.7)) + shag(th, tt), neck: Line = () => t.m('neckBase', 0.01);
    bodice(c, 'main', hem, neck, (_k, th, tt) => fit(th, tt), undefined, 40, 72); seat(c, 'main', O - 0.004, 0.01);
    c.loft('pale', t, { from: (th) => lerp(t.m('waist'), hem + 0.01 / L, Math.sqrt(Math.max(0, 1 - ((th - FRONT) / 0.98) ** 2))), to: (th) => lerp(t.m('waist'), t.m('chest', 0.03), Math.sqrt(Math.max(0, 1 - ((th - FRONT) / 0.98) ** 2))), theta: [FRONT - 0.975, FRONT + 0.975], rows: 26, cols: 24, tear: false, offset: (_k, th, tt) => fit(th, tt) + 0.0035 });
    const w = arm.m('wrist', 0.0), sl: Fit = (th, tt) => 0.024 + 0.014 * Math.sin(Math.PI * clamp((tt - arm.m('shoulder')) / (w - arm.m('shoulder')), 0, 1)) + shag(th, tt * 1.7); fittedSleeves(c, 'main', w, sl, { neck, lip: 0.01 }); for (const y of [0.045, 0.02]) strokes(c, 'ink', t, (th, tt) => fit(th, tt) + 0.0038, [[t.m('waist', y - 0.06), t.m('waist', y - 0.06), FRONT - 0.05, FRONT + 0.05]], { width: 0.003, n: 5 });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', -0.02), c.t.torso.m('collar', 0.0)), seatCover(c, c.t.torso.m('belt')), ...armCover(c.t.armL.m('wrist', -0.01))],
});

registerPart({
  id: 'mascotlegs',
  slot: 'bottom',
  ...filed('modern | horror'),
  label: 'Mascot suit, legs',
  about: 'Two thick legs of plush that walk as if through snow, and a short round tail behind.',
  walks: ['performer'],
  tags: ['bulky', 'trousers'],
  channels: { ...FUR, ink: { ...INK, color: '#6a3f1c' } },
  build(c) {
    const leg = c.t.legL, end = leg.m('ankle', -0.004), knee = leg.m('knee'), fold = creases(leg, knee, BACK, 0.007), off: Fit = (th, tt) => { const k = clamp(tt / end, 0, 1); return 0.017 + 0.021 * Math.sin(Math.PI * Math.pow(k, 0.85)) ** 0.7 * (0.8 + 0.4 * near(th, BACK, 2)) + 0.012 * k + (tt > 0 ? fold(th, tt) : 0) + shag(th, tt * 1.4); }; seat(c, 'main', 0.02, 0.02); trouserLegs(c, 'main', end, (_k, th, tt) => off(th, tt), 0.012, finer(leg, knee, 30, 0.14)); const q = on(c.t.torso, c.t.torso.m('hips', 0.0), BACK, 0.055); ball(c.m('pale'), facing(q.p, q.n, [0.062, 0.062, 0.056]), skinAt(c.t.torso, c.t.torso.m('hips', 0.0)), { rows: 10, cols: 16, warp: (p) => p.multiplyScalar(1 + 0.05 * Math.sin(p.x * 11 + p.y * 9)) });
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.0)), ...legCover(c.t.legL.m('ankle', -0.004))],
});

registerPart({
  id: 'mascothead',
  slot: 'hat',
  ...filed('modern | horror'),
  label: 'Mascot head',
  about: 'A head as wide as the shoulders with round ears, a great pale muzzle, a nose like a bun and a smile that does not go away; whoever is in there looks out through the mouth. Taken off it sits on a bench and goes on smiling.',
  walks: ['performer'],
  tags: ['rigid'],
  channels: { ...FUR, dark: { label: 'Nose, pupils & smile', color: '#1c1a1d', kind: 'plastic' }, eye: { label: 'Eyes', color: '#fbfaf4', kind: 'plastic' }, blush: { label: 'Cheeks', color: '#e8705a', kind: 'felt' } },
  hat: { hair: 'hide', hidesEars: true },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), chin = onHead(c, 0, 0, 0).p, top = onHead(c, 1, 0, 0).p, C = new Vector3(0, (chin.y + top.y) / 2 + 0.03 * hs, onHead(c, c.t.head.m('ears'), 0, 0).p.z + 0.012 * hs), R = [0.205 * hs, 0.195 * hs, 0.19 * hs], at = (az: number, el: number, k = 1) => new Vector3(C.x + R[0] * k * Math.sin(az) * Math.cos(el), C.y + R[1] * k * Math.sin(el), C.z + R[2] * k * Math.cos(az) * Math.cos(el)), nr = (az: number, el: number) => new Vector3(Math.sin(az) * Math.cos(el) / R[0], Math.sin(el) / R[1], (Math.cos(az) * Math.cos(el)) / R[2]).normalize(), B = (ch: string, az: number, el: number, k: number, r: [number, number, number], o: Parameters<typeof ball>[3] = {}) => ball(c.m(ch), facing(at(az, el, k), nr(az, el), [r[0] * hs, r[1] * hs, r[2] * hs]), hd, { rows: 10, cols: 18, ...o });
    ball(c.m('main'), xf(C.toArray() as [number, number, number], [0, 0, 0], R as [number, number, number]), hd, { rows: 26, cols: 40, warp: (p) => { const k = 1 + 0.012 * Math.sin(p.x * 16 + p.y * 9) + 0.01 * Math.sin(p.z * 21 - p.y * 13) + 0.06 * Math.max(0, -p.y) * Math.max(0, 1 - Math.abs(p.y)); p.multiplyScalar(k); } });
    for (const s of [1, -1]) if (!(c.torn && s < 0)) { const e = at(s * 0.92, 0.86, 1.06); ball(c.m('main'), facing(e, new Vector3(s * 0.25, 0.1, 1).normalize(), [0.068 * hs, 0.068 * hs, 0.034 * hs]), hd, { rows: 10, cols: 18 }); ball(c.m('pale'), facing(e.clone().add(new Vector3(-s * 0.004, -0.002, 0.018 * hs)), new Vector3(s * 0.25, 0.1, 1).normalize(), [0.044 * hs, 0.044 * hs, 0.022 * hs]), hd, { rows: 8, cols: 14 }); }
    B('pale', 0, -0.28, 0.9, [0.112, 0.085, 0.082], { rows: 14, cols: 26 }); const tip = at(0, -0.12, 1.0).add(new Vector3(0, 0, 0.056 * hs)); ball(c.m('dark'), facing(tip, new Vector3(0, 0.25, 1).normalize(), [0.041 * hs, 0.028 * hs, 0.026 * hs]), hd, { rows: 8, cols: 14 });
    const M = (x: number, y: number) => { const mz = Math.sqrt(Math.max(0.02, 1 - (x / 0.112) ** 2 - ((y) / 0.085) ** 2)); const o = at(0, -0.28, 0.9); return new Vector3(x * hs, o.y + (y * 0.97 + 0.0) * hs, o.z + 0.083 * hs * mz + 0.0005 * hs); }; for (const s of [1, -1]) sweep(c.m('dark'), spread(0, 1, 10).map((f) => M(s * 0.074 * f, -0.028 - 0.022 * Math.sin(Math.PI * f * 0.92) + 0.022 * f * f)), (f) => 0.0062 * hs * (1 - 0.35 * f), hd, { cols: 6, caps: true }); sweep(c.m('dark'), [M(0, 0.012), M(0, -0.008), M(0, -0.028)], 0.005 * hs, hd, { cols: 6, caps: true });
    for (const s of [1, -1]) { B('eye', s * 0.42, 0.24, 0.965, [0.036, 0.047, 0.017]); const p = at(s * 0.4, 0.225, 0.965).addScaledVector(nr(s * 0.4, 0.225), 0.0125 * hs); ball(c.m('dark'), facing(p, nr(s * 0.4, 0.225), [0.02 * hs, 0.028 * hs, 0.0075 * hs]), hd, { rows: 7, cols: 12 }); ball(c.m('eye'), facing(p.clone().add(new Vector3(0.006 * hs, 0.011 * hs, 0.0065 * hs)), Y, 0.0052 * hs), hd, { rows: 5, cols: 7 }); sweep(c.m('dark'), spread(-1, 1, 7).map((u) => { const az = s * 0.42 + u * 0.16, el = 0.56 - 0.05 * u * u; return at(az, el, 1.02); }), (f) => 0.0075 * hs * Math.sin(Math.PI * (0.15 + 0.7 * f)), hd, { cols: 6, caps: true }); B('blush', s * 0.78, -0.12, 0.985, [0.027, 0.02, 0.007]); }
  },
});

registerPart({
  id: 'mascotpaws',
  slot: 'gloves',
  ...filed('modern | horror'),
  label: 'Mascot paws',
  about: 'Mittens as big as a pillow with four fat fingers\' worth of plush and a pad on the palm: they wave well, and cannot open a door.',
  walks: ['performer'],
  channels: { ...FUR, pad: { label: 'Pads', color: '#5a3a2a', kind: 'felt' } },
  build(c) {
    const d = c.d, hs = d.handLen / 0.172; c.sides((_side, sgn) => { const S = sgn > 0 ? 'Left' : 'Right', hb = c.rigid(`${S}Hand`), mb = c.rigid(`${S}MiddleProximal`), at = (x: number, y: number, z: number): [number, number, number] => [(d.wristX + x * hs) * sgn, d.shoulderY + y * hs, z * hs]; ball(c.m('main'), xf(at(0.055, 0, 0), [0, 0, 0], [0.072 * hs, 0.044 * hs, 0.062 * hs]), hb, { rows: 12, cols: 20 }); for (const [z, x, r] of [[-0.036, 0.122, 0.029], [0.0, 0.135, 0.032], [0.036, 0.126, 0.03]] as const) { ball(c.m('main'), xf(at(x, 0, z), [0, 0, 0], [0.036 * hs, 0.031 * hs, r * hs]), mb, { rows: 9, cols: 14 }); ball(c.m('pad'), xf(at(x + 0.006, -0.0235, z), [0, 0, 0], [0.0165 * hs, 0.0105 * hs, 0.0155 * hs]), mb, { rows: 6, cols: 10 }); } const T = c.rigid(`${S}ThumbProximal`); ball(c.m('main'), xf(at(0.062, 0.0, 0.066), [0, sgn * -0.7, 0], [0.038 * hs, 0.026 * hs, 0.026 * hs]), T, { rows: 8, cols: 12 }); ball(c.m('pad'), xf(at(0.058, -0.0385, 0), [0, 0, 0], [0.034 * hs, 0.0085 * hs, 0.036 * hs]), hb, { rows: 6, cols: 14 }); });
  },
  covers: (c) => gloveCovers(c, 0),
});

registerPart({
  id: 'mascotfeet',
  slot: 'boots',
  ...filed('modern | horror'),
  label: 'Mascot feet',
  about: 'Two plush feet the size of a small dog each, with three round toes and a rubber sole, worn over whatever shoes the person inside came in.',
  walks: ['performer'],
  channels: { ...FUR, sole: { label: 'Soles', color: '#2a2724', kind: 'rubber' } },
  covers: () => [{ tube: 'footL', from: 0, to: 1 }, { tube: 'footR', from: 0, to: 1 }],
  build(c) {
    const d = c.d, k = d.footLen / 0.272; c.sides((_side, sgn) => { const S = sgn > 0 ? 'Left' : 'Right', fb = c.rigid(`${S}Foot`), tb = c.rigid(`${S}Toes`), X0 = sgn * d.hipX, P = (dx: number, y: number, z: number): [number, number, number] => [X0 + dx * k * sgn, y * k, z * k]; ball(c.m('main'), xf(P(0.006, 0.058, 0.03), [0, 0, 0], [0.078 * k, 0.062 * k, 0.12 * k]), fb, { rows: 12, cols: 20, warp: (q) => { if (q.y < -0.72) q.y = -0.72; } }); for (const [dx, r] of [[-0.044, 0.034], [0.006, 0.039], [0.056, 0.034]] as const) ball(c.m('main'), xf(P(dx, 0.042, 0.158 - Math.abs(dx - 0.006) * 0.32), [0, 0, 0], [r * k, 0.037 * k, 0.05 * k]), tb, { rows: 9, cols: 14, warp: (q) => { if (q.y < -0.8) q.y = -0.8; } }); ball(c.m('sole'), xf(P(0.006, 0.008, 0.05), [0, 0, 0], [0.076 * k, 0.011 * k, 0.14 * k]), fb, { rows: 5, cols: 20 }); });
  },
});

registerPart({
  id: 'ghostsheet',
  slot: 'top',
  ...filed('modern | medieval-modern horror'),
  label: 'Ghost\'s sheet, body',
  about: 'A bed sheet, white, with the crease from the cupboard still in it, that hangs from the shoulders over both arms to the shins: the rest of it is over the head. Whoever is under it says one word, and says it well.',
  walks: ['performer', 'townsfolk'],
  tags: ['outer', 'skirted', 'longsleeve'],
  channels: { main: { label: 'Sheet', color: '#f3f2ee' }, ink: { ...INK, color: '#9a9aa6' } },
  build(c) {
    const t = c.t.torso, arm = c.t.armL, AL = arm.length, O = LAYER.outer, waist = t.m('waist', -0.02), neck: Line = () => t.m('neckBase', 0.0), e = torsoEase(c, 0.8), fit: Fit = (th, tt) => O + e(th, tt) + 0.02 * (1 - smoothstep(waist, t.m('chest', 0.04), tt)); underBriefs(c, 'main'); bodice(c, 'main', waist, neck, (_k, th, tt) => fit(th, tt)); const shape: SkirtOpts = { top: t.sOf(waist), hem: c.torn ? 0.34 : 0.17, offset: fit(0, waist), flare: 0.34, pleats: 9, pleatDepth: 0.026, cols: 80, rows: 18, clear: 0.05, stiff: 0.1, hemFn: (th) => 0.045 * Math.sin(th * 2 + 0.6) + (c.ragged ? 0.05 * Math.abs(Math.sin(th * 5)) : 0) }; skirt(c, 'main', shape); skirtLines(c, 'ink', shape, pleatLines(shape), [0.02, 0.95], 0.008);
    // the arms: under the sheet, which hangs from them in a deep fold and ends past the fingers
    const w = arm.m('wrist', 0.035), sl: Fit = (th, tt) => O - 0.002 + 0.012 + 0.075 * smoothstep(arm.m('shoulder', 0.02), arm.m('elbow'), tt) * near(th, 270 * DEG, 1.35) + 0.014 * smoothstep(arm.m('elbow'), w, tt); fittedSleeves(c, 'main', w, sl, { neck, lip: 0.005 }); c.sides((side) => { const tube = c.tube('arm', side); for (const a of [215, 250, 290, 325]) strokes(c, 'ink', tube, sl, [[arm.m('shoulder', 0.07), w - 0.02 / AL, (a < 270 ? 232 : 308) * DEG, a * DEG]], { width: 0.0026 }); }); for (const x of [-0.9, -0.35, 0.35, 0.9]) for (const m of [FRONT, BACK]) strokes(c, 'ink', t, fit, [[t.m('chest', 0.03), waist, m + x * 0.8, m + x]], { width: 0.0024 });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.02), c.t.torso.m('collar', -0.02)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', -0.01))],
});

registerPart({
  id: 'ghosthood',
  slot: 'hat',
  ...filed('modern | medieval-modern horror'),
  label: 'Ghost\'s sheet, head',
  about: 'The top of the sheet, over the head and down on the shoulders in folds, with two holes for the eyes that somebody cut with the kitchen scissors and will hear about.',
  walks: ['performer', 'townsfolk'],
  tags: ['hood-up'],
  channels: { main: { label: 'Sheet', color: '#f3f2ee' }, dark: { label: 'Holes', color: '#17161c', kind: 'felt' }, ink: { ...INK, color: '#9a9aa6' } },
  hat: { hair: 'hide', hidesEars: true },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), head = c.t.head, top = onHead(c, 1, 0, 0).p, yS = c.d.shoulderY + topGap(c) + 0.012, mid = onHead(c, head.m('ears'), 0, 0).p.z, eye = onHead(c, head.m('eyes'), FRONT, 0).p, wide = Math.max(...[0.25, 0.42, 0.6, 0.75].flatMap((h) => [0, Math.PI].map((a) => Math.abs(onHead(c, h, a, 0.014).p.x)))), deep = Math.max(...[0.42, 0.6, 0.75].flatMap((h) => [FRONT, BACK].map((a) => Math.abs(onHead(c, h, a, 0.012).p.z - mid)))), W = Math.max(0.1 * hs, wide + 0.012 * hs), D = Math.max(0.122 * hs, deep + 0.004), sk = (p: Vector3) => { const k = smoothstep(c.d.shoulderY + 0.02, c.d.chinY - 0.02 * hs, p.y), w = new Float32Array(hd.length), ch = c.rigid('Chest'); for (let i = 0; i < w.length; i++) w[i] = lerp(ch[i], hd[i], k); return w; };
    // from the crown down: a dome, straight sides, and out over the shoulders
    const at = (a: number, v: number, o = 0) => { const y0 = top.y + 0.012 * hs, cx = Math.cos(a), sz = Math.sin(a), f = clamp(v / 0.34, 0, 1), dome = Math.sin((f * Math.PI) / 2), g = smoothstep(0.62, 1, v), fold = (0.004 + 0.012 * smoothstep(0.3, 1, v)) * Math.sin(a * 9 + 1.2) * hs, y = v < 0.34 ? y0 - (1 - Math.cos((f * Math.PI) / 2)) * 0.095 * hs : lerp(y0 - 0.095 * hs, yS - 0.05, (v - 0.34) / 0.66), rx = W * dome + fold + g * (0.105 * Math.abs(cx) ** 1.2 + 0.03), rz = D * dome + fold + g * 0.03; return new Vector3((rx + o) * cx, y + 0.045 * g * (1 - Math.abs(cx)) * 0.4 + 0.02 * g * Math.abs(cx), mid + 0.012 * hs + (rz + o) * sz); };
    for (const s of [1, -1]) sheet(c.m('main'), 84, 26, (u, v, q) => { q.copy(at((s > 0 ? -u : u) * TAU, 0.002 + 0.998 * v, s > 0 ? 0 : -0.002)); }, sk, new Vector3(0, s, 0)); const face = (x: number, y: number) => { let lo = 0.1, hi = 0.9; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (at(FRONT, m).y > y) lo = m; else hi = m; } const a = FRONT - Math.asin(clamp(x / W, -0.95, 0.95)) * 0.96; return at(a, lo, 0.0022); };
    for (const s of [1, -1]) { const P = face(s * 0.034 * hs, eye.y), n = new Vector3(s * 0.32, 0.05, 1).normalize(); ball(c.m('dark'), facing(P, n, [0.0195 * hs, 0.026 * hs, 0.004 * hs], s * 0.12), hd, { rows: 5, cols: 16 }); } for (const x of [-0.8, 0.8, 2.3, 3.9, 5.2]) sweep(c.m('ink'), spread(0.4, 0.96, 12).map((v) => at(FRONT + x, v, 0.0016)), (f) => 0.0018 * Math.sin(Math.PI * (0.1 + 0.8 * f)), sk, { cols: 4 });
  },
});

export const HEYDAY_PRESETS: Record<string, FlexoidConfig> = {
  // has ironed it himself, twice, and will not sit down
  Jiveking: {
    features: 'fine', build: 'slight', age: 'adult',
    colors: { skin: '#a8714a', hair: '#17100c', eyes: '#3a2416' },
    parts: { hair: 'sidepart', beard: 'moustache', hat: { id: 'fedora', colors: { main: '#e8dcc0', band: '#3a6a8c' } }, top: 'zootcoat', bottom: 'pegtrousers', boots: { id: 'oxfords', colors: { main: '#efe6d2' } } },
  },
  // can be thrown over a shoulder and come down on the beat
  Sockhopper: {
    features: 'heart', build: 'average', age: 'adult', frame: 'feminine',
    colors: { skin: '#f1ccb2', hair: '#c98a4a', eyes: '#5a7a8a', mouth: '#c2404a' },
    parts: { hair: 'ponytail', top: { id: 'blouse', colors: { main: '#f8f5ee' } }, bottom: 'circleskirt', boots: { id: 'loafers', colors: { main: '#26222a' } }, neck: { id: 'neckerchief', colors: { main: '#e58fa6' } } },
  },
  // came for the weekend; it is Thursday
  Flowerchild: {
    features: 'fine', build: 'slight', age: 'adult',
    colors: { skin: '#e8bb98', hair: '#8a5a34', eyes: '#6a7a4a' },
    parts: { hair: 'long', beard: 'goatee', hat: { id: 'headband', colors: { main: '#b5402e' } }, glasses: { id: 'round', colors: { lens: '#8a4a9a' } }, top: 'tiedyetee', bottom: 'bellbottoms', boots: 'sandals', arms: 'bangles' },
  },
  // is on the way to the shop, by way of the pub
  Shellsuiter: {
    features: 'broad', build: 'average', age: 'adult',
    colors: { skin: '#ecb79c', hair: '#6a4426', eyes: '#4a5a6a' },
    parts: { hair: 'curls', beard: 'moustache', top: 'shelltop', bottom: 'shellpants', boots: { id: 'sneakers', colors: { main: '#f4f2ec' } }, neck: 'chain' },
  },
  // and one, and two, and smile
  Aerobicist: {
    features: 'heart', build: 'athletic', age: 'adult', frame: 'feminine',
    colors: { skin: '#e9b48e', hair: '#d8a75a', eyes: '#4a7a8a', mouth: '#d0486a' },
    parts: { hair: 'ringlets', hat: { id: 'headband', colors: { main: '#f2e24a' } }, top: 'leotard', bottom: { id: 'tights', colors: { main: '#e9c9b8', tights: '#e9c9b8', band: '#e9c9b8' } }, legs: 'legwarmers', boots: { id: 'sneakers', colors: { main: '#f6f4ee', accent: '#e8407a' } } },
  },
  // points at the ceiling, and it turns
  Discodancer: {
    features: 'hawk', build: 'average', age: 'adult',
    colors: { skin: '#d99e74', hair: '#1c120c', eyes: '#3c2618' },
    parts: { hair: 'afro', beard: 'chops', top: 'discoshirt', bottom: { id: 'bellbottoms', colors: { main: '#6a3a24' } }, boots: 'platforms', neck: 'amulet' },
  },
  // owes it all to her grandmother, and the rest to the bank
  Graduate: {
    features: 'round', build: 'average', age: 'adult', frame: 'feminine',
    colors: { skin: '#8a5a3c', hair: '#140e0b', eyes: '#2e1c12', mouth: '#8a3a40' },
    parts: { hair: 'braid', hat: 'mortarboard', top: 'blouse', bottom: { id: 'pencilskirt', colors: { main: '#24232b' } }, boots: 'heels', cape: 'gradgown' },
  },
  // moves slowly, on principle
  Beekeeper: {
    features: 'lean', build: 'average', age: 'elder',
    colors: { skin: '#e2ae8c', hair: '#d8d4ca', eyes: '#5a6a4a' },
    parts: { hair: 'short', beard: 'full', hat: 'beeveil', top: 'beesuit', bottom: { id: 'chinos', colors: { main: '#e6e2d4' } }, boots: { id: 'wellies', colors: { main: '#3f5a3a' } }, gloves: { id: 'long', colors: { main: '#d9c08a' } } },
  },
  // is instructed that it was dark
  Barrister: {
    features: 'hawk', build: 'average', age: 'adult', frame: 'feminine',
    colors: { skin: '#e8bda2', hair: '#3a2418', eyes: '#55606a' },
    parts: { hair: 'chignon', hat: 'barwig', glasses: 'square', top: 'shirt', bottom: { id: 'slacks', colors: { main: '#1d1d22' } }, boots: { id: 'oxfords', colors: { main: '#141416' } }, cape: { id: 'gradgown', colors: { main: '#17161b', lining: '#17161b', edge: '#17161b' } }, neck: 'fallingband' },
  },
  // has been up since two, and says it is fresh
  Fishmonger: {
    features: 'heavy', build: 'heavy', age: 'adult',
    colors: { skin: '#e8a88c', hair: '#7a4a2a', eyes: '#4a6272' },
    parts: { hair: 'short', beard: 'chops', hat: { id: 'flatcap', colors: { main: '#f0ede4' } }, top: { id: 'rollneck', colors: { main: '#2a3a52' } }, bottom: { id: 'slacks', colors: { main: '#2c3038' } }, boots: { id: 'wellies', colors: { main: '#f0eee6' } }, harness: 'stripedapron', gloves: { id: 'long', colors: { main: '#c2503a' } } },
  },
  // wants to talk about it on the mat
  Matwrestler: {
    features: 'broad', build: 'heroic', age: 'adult',
    colors: { skin: '#dba27c', hair: '#2a1a10', eyes: '#4a3a24' },
    parts: { hair: 'buzz', top: 'wrestlesinglet', bottom: 'briefs', boots: { id: 'hightops', colors: { main: '#24232a' } }, legs: 'kneepads' },
  },
  // it was the wind
  Golfer: {
    features: 'round', build: 'average', age: 'adult', frame: 'feminine',
    colors: { skin: '#edc0a2', hair: '#b98a4a', eyes: '#5a7a6a' },
    parts: { hair: 'ponytail', hat: { id: 'eyeshade', colors: { main: '#f4f2ec' } }, top: { id: 'polo', colors: { main: '#e58fa6' } }, bottom: { id: 'chinos', colors: { main: '#f0ece0' } }, boots: { id: 'sneakers', colors: { main: '#f4f2ec' } }, gloves: { id: 'fingerless', colors: { main: '#f4f2ec' } } },
  },
  // saw it
  Referee: {
    features: 'lean', build: 'average', age: 'adult',
    colors: { skin: '#c98f66', hair: '#2a1c14', eyes: '#3a2a1a' },
    parts: { hair: 'short', top: 'refshirt', bottom: { id: 'shorts', colors: { main: '#1b1b20', band: '#2a2a30' } }, boots: { id: 'sneakers', colors: { main: '#1b1b20', accent: '#1b1b20' } }, neck: 'lanyard', arms: 'watch' },
  },
  // believes in them, and they are twenty-eight behind
  Cheerleader: {
    features: 'heart', build: 'athletic', age: 'adult', frame: 'feminine',
    colors: { skin: '#b57a52', hair: '#1c120c', eyes: '#3a2416', mouth: '#a83a48' },
    parts: { hair: 'puffs', top: 'cheertop', bottom: 'cheerskirt', boots: { id: 'sneakers', colors: { main: '#f6f4ee' } } },
  },
  // has not been to bed, and it is Sunday
  Raver: {
    features: 'fine', build: 'slight', age: 'adult', frame: 'feminine',
    colors: { skin: '#edc2a8', hair: '#4fc8ff', eyes: '#4a6a7a', mouth: '#d84fa0' },
    parts: { hair: 'spacebuns', glasses: 'shades', top: { id: 'crop', colors: { main: '#ff4fc0' } }, bottom: { id: 'shorts', colors: { main: '#26222e', band: '#ff4fc0' } }, legs: { id: 'legwarmers', colors: { main: '#7dff5a', stripe: '#ff4fc0' } }, boots: { id: 'sneakers', colors: { main: '#f4f2ec', accent: '#7dff5a' } }, arms: 'glowbands', neck: 'choker' },
  },
  // is in a box
  Mime: {
    features: 'fine', build: 'slight', age: 'adult',
    colors: { skin: '#f6f3ee', hair: '#1a1614', eyes: '#3a4a52', mouth: '#c2303a' },
    parts: { hair: 'sidepart', hat: { id: 'beret', colors: { main: '#1a181c' } }, marks: 'mimeface', top: { id: 'breton', colors: { stripe: '#1a181c' } }, bottom: { id: 'slacks', colors: { main: '#1a181c' } }, boots: { id: 'flats', colors: { main: '#1a181c' } }, gloves: { id: 'short', colors: { main: '#f6f4ee' } }, harness: { id: 'suspenders', colors: { main: '#b5282e' } } },
  },
  // is paid by the hour, and is loved
  Mascot: {
    features: 'round', build: 'average', age: 'adult',
    colors: { skin: '#e2ae8c', hair: '#4a2e1c', eyes: '#4a5a4a' },
    parts: { hair: 'short', hat: 'mascothead', top: 'mascotsuit', bottom: 'mascotlegs', gloves: 'mascotpaws', boots: 'mascotfeet' },
  },
  // boo
  Sheetghost: {
    features: 'round', build: 'average', age: 'child',
    colors: { skin: '#ecc0a2', hair: '#7a5230', eyes: '#4a6a8a' },
    parts: { hair: 'short', hat: 'ghosthood', top: 'ghostsheet', bottom: 'briefs', boots: { id: 'sneakers', colors: { main: '#c2302c' } } },
  },
};
