import { Vector3 } from 'three';
import { sweep } from '../core/builder';
import { DEG, lerp, smoothstep, TAU } from '../core/math';
import { ball, facing, lathe, sheet, xf } from '../core/prims';
import type { FlexoidConfig } from '../config';
import { registerPart } from './types';
import { BACK, band, creases, finer, FRONT, INK, LAYER, legCover, near, patch, piping, pleatLines, ridge, rivets, seat, seatCover, skinAt, skirt, skirtLines, SkirtOpts, spread, strokes, topEase, torsoEase, torsoStrokes, trouserLegs, underBriefs, underBriefsCovers } from './util';
import { armCover, bodice, bodyLines, bustLines, Fit, fitted, fittedSleeves, Line, torsoCover } from './tops';
import { button, buttonRow, turnCollar } from './modern';
import { bandFrame, brim, dome, gapOf, lineOf } from './hats';
import { capeSkin, cloak, topGap } from './capes';
import { coatCovers, longCoat } from './casual';
import { on } from './gear';
import { ribbon, torsoSkin } from './back';
import { curtain, hangSkin, onHead, near as hnear } from './hair';
import { legLines, outer } from './bottoms';
import { apron } from './everyday';
import { filed } from './worlds';

/**
 * What people put on to be somebody for the day: a bride, a judge, the one who leads the prayer, a constable, a guard on a
 * train, a butcher, a vet, somebody who must not shed a hair, somebody who must not be seen at all.
 */

const Y = new Vector3(0, 1, 0), X = new Vector3(1, 0, 0);

registerPart({
  id: 'weddingdress',
  slot: 'top',
  ...filed('machine-modern europe | modern'),
  label: 'Wedding dress',
  about: 'A dress for one day: a close bodice with lace over the shoulders and the arms, a sash, and a skirt that takes eleven metres of satin and ends in a train behind her which somebody small has been told to carry.',
  walks: ['townsfolk', 'gentry', 'performer'],
  frame: 'feminine',
  tags: ['skirted', 'longsleeve', 'fitted'],
  channels: { main: { label: 'Satin', color: '#f6f1e7', kind: 'felt' }, lace: { label: 'Lace', color: '#fffdf6' }, sash: { label: 'Sash', color: '#e3d6c0' }, pearl: { label: 'Pearls', color: '#fff9ec', kind: 'plastic' }, ink: { ...INK, color: '#8d8474' } },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.top + 0.001, waist = t.m('waist', -0.02), fit: Fit = () => O;
    underBriefs(c, 'main');
    const neck: Line = (th) => t.m('chest', 0.05 + 0.016 * Math.pow(Math.abs(Math.sin(th)), 2) * (Math.sin(th) > 0 ? 1 : 0.4) - 0.02 * near(th, FRONT, 0.22) - 0.02 * near(th, BACK, 1.2));
    // lace from the bodice up to the throat, and down the arms
    const top: Line = (th) => t.m('neckBase', 0.012 - 0.012 * near(th, FRONT, 0.6));
    bodice(c, 'lace', t.m('chest', -0.01), top, 0.0062);
    bodice(c, 'main', waist, neck, O);
    c.loft('lace', t, { from: (th) => neck(th) - 0.012 / L, to: (th) => neck(th) + 0.012 / L + (0.007 * Math.abs(Math.sin(th * 14))) / L, rows: 4, cols: 112, tear: false, offset: (k) => O + 0.0012 + 0.0016 * Math.sin(Math.PI * k) });
    piping(c, 'lace', t, (f) => [top(f * TAU), f * TAU], 0.0072, 0.0026, 48, 5);
    if (!c.torn) for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU, y = top(a) - 0.006 / L, q = on(t, y, a, 0.0098); ball(c.m('pearl'), facing(q.p, q.n, 0.0036), skinAt(t, y), { rows: 4, cols: 6 }); }
    bustLines(c, 'ink', fit, { under: false });
    torsoStrokes(c, 'ink', fit, [[waist + 0.01 / L, t.m('chest', -0.03), 0.3, 0.5]], { taper: false, width: 0.0012 });
    // a row of little buttons down the spine
    rivets(c, 'pearl', t, waist + 0.02 / L, [BACK], O + 0.0014, 0.004); for (let i = 0; i < 6; i++) rivets(c, 'pearl', t, lerp(waist + 0.03 / L, neck(BACK) - 0.01 / L, i / 5), [BACK], O + 0.0014, 0.004);
    // the skirt, and the train: longer the nearer to the spine
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.torn ? 0.12 : 0.014, offset: O + 0.004, flare: 0.62, bloom: 0.02, stiff: 0.12, pleats: 14, pleatDepth: 0.012, cols: 64, rows: 20, clear: 0.05, hemFn: c.ragged ? (th) => -0.02 * Math.abs(Math.sin(th * 5)) : undefined, over: (th, y) => O + 0.004 + (c.torn ? 0 : 0.3) * Math.pow(near(th, BACK, 1.2), 1.4) * Math.pow(smoothstep(0.62, 0.0, y), 1.8) };
    skirt(c, 'main', shape);
    skirtLines(c, 'ink', shape, pleatLines(shape, 2), [0.05, 0.86], 0.006);
    skirt(c, 'lace', { ...shape, range: [0.93, 1], extra: 0.003, lip: 0.002 });
    band(c, 'sash', t, waist - 0.02 / L, waist + 0.018 / L, O + 0.0018, 0.003);
    skirt(c, 'main', { ...shape, unseen: true, sewn: (at) => { if (c.ragged) return; const b = at(BACK, 0.02, 0.014); for (const e of [1, -1]) { ball(c.m('sash'), facing(b.p.clone().add(new Vector3(e * 0.044, 0.006, 0)), b.n, [0.042, 0.027, 0.012], e * 0.25), b.s, { rows: 5, cols: 10 }); sweep(c.m('sash'), [0, 0.33, 0.66, 1].map((f) => at(BACK + e * 0.12 * f, 0.02 + 0.42 * f, 0.012 + 0.006 * f).p), (): [number, number] => [0.018, 0.0022], () => b.s, { cols: 6, caps: true, up: b.n }); } ball(c.m('sash'), facing(b.p.clone().addScaledVector(b.n, 0.005), b.n, [0.014, 0.017, 0.011]), b.s, { rows: 5, cols: 8 }); } });
    // sleeves of lace to a point over the hand
    const w = arm.m('wrist', 0.0), sl = fitted(c, 0.0052, { tight: 0.0008, slack: 0.0014 });
    fittedSleeves(c, 'lace', w, sl, { neck: top, lip: 0.002 });
    c.sides((side) => { const tube = c.tube('arm', side); for (let r = 0; r < 5; r++) piping(c, 'lace', tube, (f) => [lerp(arm.m('bicep', -0.02), arm.m('wrist', -0.05), r / 4) + (0.006 * Math.abs(Math.sin(f * TAU * 4))) / AL, f * TAU], (th, tt) => sl(th, tt) + 0.0008, 0.0021, 44, 4); });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.02), c.t.torso.m('neckBase', -0.004)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', 0.0))],
});

registerPart({
  id: 'weddingveil',
  slot: 'hat',
  ...filed('steam-modern europe | modern'),
  label: 'Bridal veil',
  about: 'A cloud of fine net from a comb of white flowers at the back of the head down to the elbows, thrown back from the face by now, and in every photograph.',
  walks: ['townsfolk', 'gentry', 'performer'],
  frame: 'feminine',
  channels: { main: { label: 'Net', color: '#fffdf8', kind: 'glass', opacity: 0.55 }, flower: { label: 'Flowers', color: '#fdf6ea' }, heart: { label: 'Hearts', color: '#e3c26a', kind: 'plastic' }, leaf: { label: 'Leaves', color: '#7f9a6a' } },
  tags: ['hood-up'],
  hat: { hair: 'keep' },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), t = c.t.torso, d = c.d, by = (p: Vector3) => hangSkin(c, p.y), y1 = c.torn ? d.chestY - 0.05 : t.sOf(t.m('waist', 0.0));
    // two layers, the upper to the shoulders
    for (const [low, out, wide] of [[y1, 0.0, 1], [d.shoulderY - 0.1, 0.016, 0.86]] as const) {
      const rows = 14, cols = 26;
      sheet(c.m('main'), rows, cols, (u, v, q) => {
        const a = (u * 2 - 1) * wide, r0 = onHead(c, lerp(0.95, 0.86, a * a), BACK + a * 1.25, 0.03 + out), f = v, y = lerp(r0.p.y, low, f), k = smoothstep(0, 0.35, f);
        const back = on(t, Math.min(t.m('neckBase'), t.tOf(Math.min(y, d.shoulderY - 0.02))), BACK + a * 1.05, topGap(c) + 0.05 + out + 0.02 * f + 0.008 * Math.sin(a * 13) * f).p;
        const headBack = onHead(c, Math.max(0.52, lerp(0.9, 0.12, Math.min(1, (r0.p.y - y) / Math.max(1e-4, r0.p.y - d.shoulderY)))), BACK + a * 1.2, 0.042 + out + 0.004 * Math.sin(a * 13)).p;
        const m = smoothstep(d.shoulderY + 0.1 * hs, d.shoulderY - 0.06, y);
        q.set(lerp(lerp(r0.p.x, headBack.x, k), back.x, m), y, lerp(lerp(r0.p.z, headBack.z - 0.012, k), back.z, m));
      }, by, new Vector3(0, 0, -1));
    }
    // the comb of flowers
    const n = 7;
    for (let i = 0; i < n; i++) {
      if (c.ragged && i % 4 === 1) continue;
      const a = lerp(-1.3, 1.3, i / (n - 1)), q = onHead(c, 0.998 - 0.2 * Math.pow(Math.abs(a) / 1.3, 2), a < 0 ? 0 : Math.PI, 0.03), r = 0.022 * hs * (1 - 0.16 * Math.abs(a));
      for (let k = 0; k < 5; k++) { const b = (k / 5) * TAU + i, m = facing(q.p, q.n, 1), p = new Vector3(Math.cos(b) * r * 0.66, Math.sin(b) * r * 0.66, 0).applyMatrix4(m); ball(c.m('flower'), facing(p, q.n, [r * 0.62, r * 0.62, r * 0.34]), hd, { rows: 4, cols: 7 }); }
      ball(c.m('heart'), facing(q.p.clone().addScaledVector(q.n, r * 0.3), q.n, [r * 0.3, r * 0.3, r * 0.24]), hd, { rows: 4, cols: 6 });
      if (i % 2) ball(c.m('leaf'), facing(q.p.clone().add(new Vector3(0, -r * 0.9, 0)), q.n, [r * 0.42, r * 0.95, r * 0.16], a), hd, { rows: 4, cols: 6 });
    }
  },
});

registerPart({
  id: 'custodianhelmet',
  slot: 'hat',
  ...filed('steam-modern europe'),
  label: 'Tall felt helmet',
  about: 'A helmet of cork under dark felt, tall and rounded with a small ball on its crown, a short brim that dips before and behind, a plate on the front and a strap that is worn under the lip and never under the chin. Children ask it the way.',
  walks: ['guard'],
  channels: { main: { label: 'Felt', color: '#1c2233', kind: 'felt' }, trim: { label: 'Band & brim edge', color: '#11141d', kind: 'leather' }, badge: { label: 'Plate & ball', color: '#cfd3d8', kind: 'metal' }, ink: INK },
  hat: { hair: 'tuck' },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), t0 = lineOf(c) - 0.03, GAP = gapOf(c, t0), m = bandFrame(c, t0, GAP, { tilt: -3 }), H = 0.185;
    const dent = c.torn ? (p: Vector3) => void (p.y > 0.08 && p.x < 0 && (p.x *= 0.82)) : undefined;
    lathe(c.m('main'), [[1.012, -0.003], [1.03, 0.004], [1.035, 0.04], [1.01, 0.085], [0.92, 0.125], [0.73, 0.156], [0.46, 0.175], [0.18, H], [0, H + 0.001]], m, hd, { cols: 38, warp: dent });
    brim(c, m, { r1: 1.24, y: (r) => 0.002 - 0.05 * (r - 1), n: 5, sweat: 'trim', cols: 40, warp: (p) => { const r = Math.hypot(p.x, p.z), k = Math.max(0, r - 1) / 0.24, f = Math.abs(p.z / r); p.y -= 0.017 * k * f * f; p.x *= 1 - 0.06 * k; p.z *= 1 + 0.04 * k; } });
    lathe(c.m('trim'), [[1.036, 0.008], [1.05, 0.011], [1.05, 0.026], [1.037, 0.03]], m, hd, { cols: 38, warp: dent });
    // a raised seam from front to back over the crown
    const at = (a: number, r: number, y: number) => new Vector3(Math.cos(a) * r, y, Math.sin(a) * r).applyMatrix4(m), prof: [number, number][] = [[1.03, 0.035], [1.01, 0.085], [0.92, 0.125], [0.73, 0.156], [0.46, 0.175], [0.2, H]];
    for (const a of [FRONT, BACK]) sweep(c.m('trim'), prof.map(([r, y]) => at(a, r + 0.008, y + 0.001)), 0.003 * hs, hd, { cols: 5 });
    if (!c.torn) { ball(c.m('badge'), xf(at(FRONT, 0, H + 0.011).toArray() as [number, number, number], [0, 0, 0], [0.011 * hs, 0.011 * hs, 0.011 * hs]), hd, { rows: 7, cols: 10 }); lathe(c.m('badge'), [[0.17, H - 0.004], [0.18, H + 0.001], [0.06, H + 0.005], [0, H + 0.005]], m, hd, { cols: 14 }); }
    // the plate: a star of eight, a disc on it
    const p = at(FRONT, 1.052, 0.078), n = new Vector3(0, 0.12, 1).normalize();
    if (!c.ragged) { ball(c.m('badge'), facing(p, n, [0.031 * hs, 0.036 * hs, 0.0055 * hs]), hd, { rows: 4, cols: 32, warp: (q) => { const a = Math.atan2(q.y, q.x), f = 0.72 + 0.28 * Math.pow(Math.abs(Math.cos(a * 4)), 1.4); q.x *= f; q.y *= f; } }); ball(c.m('main'), facing(p.clone().addScaledVector(n, 0.004 * hs), n, [0.0145 * hs, 0.0145 * hs, 0.004 * hs]), hd, { rows: 4, cols: 14 }); }
    // the strap, to under the lower lip
    const s = (a: number, tt: number, out: number) => onHead(c, tt, FRONT + a, out).p;
    if (!c.torn) sweep(c.m('trim'), [-1.42, -1.2, -0.9, -0.5, 0, 0.5, 0.9, 1.2, 1.42].map((a) => s(a, lerp(0.115, t0, Math.pow(Math.abs(a) / 1.42, 1.5)), 0.012 + 0.004 * near(a, 0, 0.5))), (): [number, number] => [0.0016 * hs, 0.0062 * hs], hd, { cols: 6, up: Y });
  },
});

registerPart({
  id: 'traincoat',
  slot: 'top',
  ...filed('machine-modern europe | modern'),
  label: 'Train guard\'s coat',
  about: 'A dark double-breasted uniform coat to the thigh with piping at the edges, a watch chain across it, a whistle on a cord, a ticket punch in a loop at the breast. Whoever wears it is the reason the train has not left, and then the reason that it has.',
  walks: ['labourer', 'guard', 'townsfolk'],
  tags: ['outer', 'skirted', 'thicksleeves'],
  channels: { main: { label: 'Cloth', color: '#27304a', kind: 'felt' }, trim: { label: 'Piping', color: '#b8372f' }, buttons: { label: 'Buttons & chain', color: '#cfa648', kind: 'metal' }, shirt: { label: 'Shirt', color: '#eef0ee' }, tie: { label: 'Tie & cord', color: '#7d1f28' }, metal: { label: 'Whistle & punch', color: '#cdd2d6', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer, neck: Line = (th) => t.m('neckBase', -0.004 - 0.085 * Math.pow(near(th, FRONT, 0.44), 1.1)), { fit, shape, waist, sl } = longCoat(c, { length: c.torn ? 0.16 : 0.2, flare: 0.1, neck, O });
    // shirt and tie in the opening
    c.loft('shirt', t, { from: (th) => neck(th) - 0.03 / L, to: t.m('neckBase', 0.012), theta: [FRONT - 0.7, FRONT + 0.7], rows: 9, cols: 14, tear: false, offset: LAYER.top - 0.001 });
    c.loft('shirt', t, { from: t.m('neckBase', -0.02), to: t.m('neckBase', 0.022), theta: [FRONT + 0.1, FRONT + TAU - 0.1], steps: 5, tear: false, lipStart: 0.004, offset: (k, th) => LAYER.top + (0.009 + 0.008 * near(th, FRONT, 0.9)) * Math.pow(1 - k, 1.4) + 0.002 * k });
    if (!c.ragged) { const k0 = t.m('neckBase', -0.006), q = on(t, k0, FRONT, LAYER.top + 0.006); ball(c.m('tie'), facing(q.p, q.n, [0.0135, 0.0145, 0.009]), skinAt(t, k0), { rows: 5, cols: 8, warp: (p) => void (p.x *= 1 + 0.28 * p.y) }); c.loft('tie', t, { from: neck(FRONT) - 0.02 / L, to: k0 - 0.004 / L, theta: [-1, 1], rows: 8, cols: 4, tear: false, warp: (p, _k, u, tt) => { const r = on(t, tt, FRONT + u * 0.105, LAYER.top + 0.004 + 0.0016 * (1 - u * u)); p.copy(r.p); } }); }
    turnCollar(c, 'main', O + 0.001, { gap: 0.2, leaf: 0.045, point: 0.05, roll: 0.014, spread: 0.9 });
    const e = FRONT - 0.36, eTop = neck(e) - 0.006 / L;
    ridge(c, 'main', t, waist, eTop, e, 0.04, (_k, th, tt) => fit(th, tt), 0.003, 40);
    skirt(c, 'main', { ...shape, theta: [e - 0.04, e + 0.04], range: [0, 0.98], extra: 0.003, lip: 0, cols: 2 });
    piping(c, 'trim', t, (f) => [lerp(waist, eTop, f), e - 0.035], O + 0.003, 0.0026, 18, 5);
    skirt(c, 'trim', { ...shape, theta: [e - 0.055, e - 0.03], range: [0, 0.97], extra: 0.0046, lip: 0, cols: 2 });
    for (const s of [1, -1]) buttonRow(c, 'buttons', waist + 0.0 / L, t.m('chest', -0.02), c.ragged ? 3 : 4, FRONT + s * 0.25, O + 0.0036, 0.0074, s + 7);
    bodyLines(c, 'ink', fit, waist + 0.02 / L, { front: 0 });
    skirtLines(c, 'ink', shape, [BACK, FRONT + 1.5, FRONT - 1.5], [0.05, 0.95]);
    // the chain, slung between two buttons; the whistle on its cord into the breast pocket; the punch in its loop
    const G = O + 0.007, chain = spread(0, 1, 15).map((f) => { const th = FRONT + lerp(0.25, 0.86, f), q = on(t, t.m('waist', 0.045) - (0.03 * Math.sin(Math.PI * f)) / L, th, G - 0.001); return q.p; });
    if (!c.torn) sweep(c.m('buttons'), chain, (f) => 0.0022 + 0.0011 * Math.abs(Math.sin(f * 40)), skinAt(t, t.m('waist', 0.04)), { cols: 5, caps: true });
    const wy = t.m('chest', -0.02), w0 = on(t, t.m('chest', 0.07), FRONT + 0.62, O + 0.005), w1 = on(t, wy, FRONT + 0.6, O + 0.009), sk = skinAt(t, wy);
    sweep(c.m('tie'), [on(t, t.m('shoulder', -0.02), FRONT + 0.72, O + 0.004).p, w0.p, w1.p], 0.0026, sk, { cols: 5 });
    sweep(c.m('metal'), [w1.p.clone().add(new Vector3(-0.012, -0.004, 0.004)), w1.p.clone().add(new Vector3(0.013, -0.004, 0.004))], 0.0066, sk, { cols: 8, caps: true }); ball(c.m('metal'), facing(w1.p.clone().add(new Vector3(0.009, -0.009, 0.004)), X, 0.0102), sk, { rows: 6, cols: 10 });
    const pq = on(t, t.m('chest', 0.0), FRONT - 0.72, O + 0.008);
    band(c, 'main', t, t.m('chest', -0.002), t.m('chest', 0.012), O + 0.0045, 0.002, { theta: [FRONT - 0.86, FRONT - 0.58], cols: 5, tear: false });
    for (const s of [1, -1]) sweep(c.m('metal'), [pq.p.clone().add(new Vector3(s * 0.006, 0.02, 0)), pq.p.clone().add(new Vector3(s * 0.009, -0.01, 0.002)), pq.p.clone().add(new Vector3(s * 0.003, -0.05, 0.003))], 0.0038, skinAt(t, t.m('chest', -0.01)), { cols: 6, caps: true });
    c.sides((side) => { const tube = c.tube('arm', side), w = arm.m('wrist', -0.012); for (const y of [0.05, 0.066]) if (!(c.ragged && y > 0.06)) band(c, 'trim', tube, w - y / AL, w - (y - 0.007) / AL, sl(0, w) + 0.0006, 0.0022); rivets(c, 'buttons', tube, w - 0.025 / AL, [200 * DEG, 228 * DEG], sl(0, w) + 0.001, 0.0048); });
  },
  covers: coatCovers,
});

registerPart({
  id: 'judgerobe',
  slot: 'top',
  ...filed('renaissance-modern europe | modern'),
  label: 'Judge\'s robe',
  about: 'A full scarlet robe with wide sleeves, deep cuffs and a broad facing of pale fur down the front, two white bands at the throat. It takes a while to sit down in and it is meant to: nobody is to think that what comes next was said in a hurry.',
  walks: ['learned', 'gentry'],
  tags: ['outer', 'skirted', 'longsleeve'],
  channels: { main: { label: 'Cloth', color: '#9c1f28', kind: 'felt' }, fur: { label: 'Facings & cuffs', color: '#efe8da', kind: 'fur' }, bands: { label: 'Bands', color: '#ffffff' }, sash: { label: 'Scarf', color: '#17161b', kind: 'felt' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer - 0.002, waist = t.m('waist', -0.03), neck: Line = (th) => t.m('neckBase', 0.0 - 0.02 * near(th, FRONT, 0.5)), fit: Fit = () => O;
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, O);
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.torn ? 0.24 : 0.06, offset: O, flare: 0.22, pleats: 9, pleatDepth: 0.02, cols: 60, rows: 18, clear: 0.036, seat: 0.09, bloom: 0.01, hemFn: c.ragged ? (th) => 0.02 * Math.abs(Math.sin(th * 4)) : undefined };
    skirt(c, 'main', shape);
    skirtLines(c, 'ink', shape, pleatLines(shape), [0.05, 0.95]);
    // the facing: two broad strips from the neck to the hem
    for (const s of [1, -1]) {
      const a = FRONT + s * 0.02, b = FRONT + s * 0.36;
      c.loft('fur', t, { from: waist - 0.002 / L, to: (th) => neck(th) + 0.012 / L, theta: [Math.min(a, b), Math.max(a, b)], rows: 20, cols: 7, tear: false, lipEnd: 0.004, offset: (_k, th) => O + 0.003 + 0.005 * Math.sqrt(Math.max(0, near(th, FRONT + s * 0.19, 0.19))) });
      skirt(c, 'fur', { ...shape, theta: [Math.min(a, b), Math.max(a, b)], extra: 0.0055, lip: 0.004, cols: 6, range: [0, 0.99] });
    }
    c.loft('fur', t, { from: (th) => neck(th) - 0.03 / L, to: (th) => neck(th) + 0.018 / L, theta: [FRONT + 0.3, FRONT + TAU - 0.3], steps: 5, cols: 40, tear: false, offset: (k) => O + 0.003 + 0.007 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
    strokes(c, 'ink', t, fit, [[t.m('shoulder', -0.08), waist, BACK, BACK]], { taper: false, width: 0.0014 });
    bustLines(c, 'ink', fit);
    // the bands: two white tabs at the throat; the scarf from the left shoulder
    for (const s of [1, -1]) { const q = on(t, t.m('neckBase', -0.004), FRONT + s * 0.09, O + 0.011), r = on(t, t.m('chest', 0.06), FRONT + s * 0.12, O + 0.0125); ribbon(c.m('bands'), [q, on(t, t.m('collar', -0.02), FRONT + s * 0.1, O + 0.0125), r], (f) => 0.011 + 0.005 * f, 0.0024, skinAt(t, t.m('chest', 0.06))); }
    if (!c.torn) { const pts = spread(0, 1, 16).map((f) => on(t, lerp(t.m('collar', -0.006), t.m('belt', 0.05), f), lerp(FRONT + 0.8, FRONT - 0.95, smoothstep(0, 1, f)), O + 0.011 - 0.003 * smoothstep(0.5, 1, f))); ribbon(c.m('sash'), pts, 0.034, 0.003, torsoSkin(c)); }
    band(c, 'sash', t, t.m('waist', -0.045), t.m('waist', 0.0), O + 0.0095, 0.003);
    // wide sleeves with a deep cuff of the fur
    const w = arm.m('wrist', 0.004), el = arm.m('elbow'), sl: Fit = (th, tt) => O - 0.002 + 0.004 * smoothstep(0, el, tt) + 0.03 * smoothstep(el - 0.05 / AL, w, tt) * (0.45 + 0.9 * near(th, 270 * DEG, 1.5));
    fittedSleeves(c, 'main', w, sl, { neck, lip: 0.005 });
    c.sides((side) => { const tube = c.tube('arm', side); c.loft('fur', tube, { from: w - 0.1 / AL, to: w + 0.003 / AL, steps: 6, cols: 28, tear: false, lipStart: 0.004, lipEnd: 0.008, offset: (_k, th, tt) => sl(th, tt) + 0.005 }); strokes(c, 'ink', tube, sl, [[el - 0.02 / AL, w - 0.11 / AL, 230 * DEG, 246 * DEG], [el, w - 0.11 / AL, 300 * DEG, 292 * DEG]], { width: 0.0026 }); });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.04)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'judgewig',
  slot: 'hat',
  ...filed('renaissance-modern europe | modern'),
  label: 'Full-bottomed wig',
  about: 'A wig of white horsehair in tight rolled curls, parted in the middle and hanging in two long lappets on the breast: older than anybody in the room, itchy, and borrowed for the day of the ceremony. It goes over the hair, as a hat does.',
  walks: ['learned', 'gentry', 'performer'],
  channels: { main: { label: 'Horsehair', color: '#e4ddcc', kind: 'hair' }, ink: { ...INK, color: '#6a6250' } },
  hat: { hair: 'hide', hidesEars: true },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), b = c.t.head.m('hatLine') + 0.03, g = 0.013 * hs, t = c.t.torso;
    const edge = (th: number) => lerp(0.1, b, Math.pow(hnear(th, FRONT, 1.35), 0.42));
    dome(c, 'main', edge, (k, th) => g + 0.006 * hs * hnear(th, BACK, 2) * (1 - k) + 0.003 * hs * Math.sin(k * 26) * (1 - k * 0.8), undefined, 44, 26);
    sweep(c.m('ink'), spread(0, 1, 12).map((f) => { const q = onHead(c, lerp(b + 0.02, 1, Math.min(1, f * 2)), f < 0.5 ? FRONT : BACK, 0.0); return q.p.addScaledVector(q.n, g * 1.25); }).slice(0, 7), 0.0017 * hs, hd, { cols: 4 });
    // rows of rolls: round the back of the head and down both sides, each a little cylinder lying across
    const G = topGap(c) + 0.01, by = (p: Vector3) => hangSkin(c, p.y), roll = (p: Vector3, dir: Vector3, w: number, r: number) => { const a = p.clone().addScaledVector(dir, -w), z = p.clone().addScaledVector(dir, w); sweep(c.m('main'), [a, p, z], (f) => r * (0.86 + 0.14 * Math.sin(Math.PI * f)), by(p).slice() as ReturnType<typeof hangSkin>, { cols: 9, caps: true }); };
    for (let row = 0; row < 6; row++) for (let i = 0; i < 9; i++) {
      if (c.ragged && c.rand(row * 9 + i) < 0.14) continue;
      const u = (i / 8) * 2 - 1, tt = lerp(0.74, 0.08, row / 5), q = onHead(c, tt, BACK + u * 1.55, 0), dir = new Vector3(-q.n.z, 0, q.n.x).normalize();
      roll(q.p.clone().addScaledVector(q.n, g + 0.007 * hs), dir, 0.021 * hs, 0.0118 * hs);
    }
    // the two lappets: from beside the face over the collarbones to the breast
    for (const s of [1, -1]) {
      const n = c.torn && s < 0 ? 5 : 9;
      const top = onHead(c, 0.42, FRONT + s * 1.42, 0), low = on(t, t.m('chest', 0.0), FRONT + s * 0.62, G + 0.004), mid = on(t, t.m('collar', -0.02), FRONT + s * 0.95, G + 0.012);
      const P = (f: number) => { const a = top.p.clone().addScaledVector(top.n, g + 0.006 * hs), m = mid.p, z = low.p, u = 1 - f; return a.multiplyScalar(u * u).addScaledVector(m.clone().add(new Vector3(s * 0.006, 0.05 * hs, 0.012)), 2 * u * f).addScaledVector(z, f * f); };
      sheet(c.m('main'), 12, 4, (u, v, q) => { const p = P(v * ((n - 0.5) / 9)); q.copy(p).add(new Vector3((u - 0.5) * 0.074 * hs, 0, -0.004)); }, by, new Vector3(0, 0, 1));
      for (let i = 0; i < n; i++) for (const e of [-1, 1]) { const p = P((i + 0.2) / 9).add(new Vector3(e * 0.0185 * hs, 0, 0.004)); roll(p, new Vector3(1, 0, 0), 0.0185 * hs, 0.0125 * hs); }
    }
  },
});

registerPart({
  id: 'prayershawl',
  slot: 'cape',
  ...filed('ancient-modern mideast | modern'),
  label: 'Striped prayer shawl',
  about: 'A large white shawl of wool with dark stripes across its ends and a knotted fringe at each corner, laid over the shoulders and falling down in front on both sides: put on for prayer, handed down, and folded away along the same lines every time.',
  walks: ['learned', 'townsfolk', 'gentry'],
  channels: { main: { label: 'Wool', color: '#f3eee1', kind: 'knit' }, stripe: { label: 'Stripes', color: '#26324f', kind: 'knit' }, fringe: { label: 'Fringe', color: '#f7f3e8' }, ink: INK },
  build(c) {
    const d = c.d, t = c.t.torso, L = t.length, k = cloak(c, 'main', 'main', { hemY: d.hipY + (c.torn ? 0.16 : 0.02), hemW: 0.25, folds: 3, foldDepth: 0.012, lean: 0.05, ink: 'ink' }), skin = capeSkin(c), by = (p: Vector3) => skin(p.y), G = topGap(c) + 0.012;
    for (const [a, b] of [[0.72, 0.79], [0.82, 0.84], [0.87, 0.94]] as const) sheet(c.m('stripe'), 2, c.n(40), (u, v, q) => k.point(u * 1.98 - 0.99, lerp(a, b, v), -0.0024, q), by, new Vector3(0, 0, -1));
    // the two ends in front: a broad strip each, from the yoke down over the breast
    const y1 = t.m('belt', c.torn ? 0.09 : 0.0);
    for (const s of [1, -1]) {
      const at = (u: number, f: number, up: number) => { const th = FRONT + s * lerp(lerp(0.52, 0.3, smoothstep(0, 0.5, f)), lerp(1.12, 0.86, smoothstep(0, 0.6, f)), u); return on(t, lerp(k.edge(th) + 0.03 / L, y1, f), th, G - 0.004 + up + 0.0022 * Math.sin(u * 9) + 0.008 * smoothstep(0.7, 1, f)); };
      const ts = torsoSkin(c);
      sheet(c.m('main'), 22, 9, (u, v, q) => void q.copy(at(u, v, 0).p), (p) => ts(p), new Vector3(0, 0.1, 1));
      for (const [a, b] of [[0.68, 0.76], [0.79, 0.815], [0.85, 0.93]] as const) sheet(c.m('stripe'), 2, 9, (u, v, q) => void q.copy(at(lerp(0.01, 0.99, u), lerp(a, b, v), 0.0022).p), (p) => ts(p), new Vector3(0, 0.1, 1));
      for (let i = 0; i < 12; i++) { if (c.ragged && i % 4 === 2) continue; const p = at((i + 0.5) / 12, 1, 0.001).p.clone(), long = i === 0 || i === 11 ? 0.1 : 0.032; sweep(c.m('fringe'), [p, p.clone().add(new Vector3(0, -long * 0.5, 0.002)), p.clone().add(new Vector3(0.001, -long, 0))], (f) => 0.0032 * (1 - 0.4 * f), skinAt(t, y1), { cols: 5, caps: true }); if (long > 0.05) for (let j = 0; j < 4; j++) ball(c.m('fringe'), xf(p.clone().add(new Vector3(0, -0.012 - j * 0.014, 0.0015)).toArray() as [number, number, number], [0, 0, 0], 0.0047), skinAt(t, y1), { rows: 4, cols: 6 }); }
    }
  },
});

registerPart({
  id: 'openrobe',
  slot: 'top',
  ...filed('ancient-modern mideast africa southasia | modern'),
  label: 'Preacher\'s open robe',
  about: 'A long loose robe of dark wool with wide sleeves, worn open over a plain white one that reaches the ankle and is buttoned to the throat: for the one who leads the prayer or teaches under a pillar, in many places and for a very long time.',
  walks: ['learned', 'gentry', 'townsfolk'],
  tags: ['outer', 'skirted', 'longsleeve', 'thicksleeves'],
  channels: { main: { label: 'Robe', color: '#4a4038', kind: 'felt' }, edge: { label: 'Edging', color: '#b8964e' }, inner: { label: 'White robe', color: '#f2eee4' }, buttons: { label: 'Buttons', color: '#d9d2c0', kind: 'plastic' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer, I = LAYER.top - 0.002, waist = t.m('waist', -0.03), nk = t.m('neckBase', 0.006);
    underBriefs(c, 'inner');
    bodice(c, 'inner', waist, () => nk, I, [FRONT - 0.95, FRONT + 0.95], 24, 14);
    c.loft('inner', t, { from: nk - 0.004 / L, to: nk + 0.024 / L, theta: [FRONT + 0.05, FRONT + TAU - 0.05], steps: 3, cols: 32, tear: false, lipEnd: 0.003, offset: (k) => I - 0.001 - 0.002 * k });
    buttonRow(c, 'buttons', t.m('chest', -0.03), nk - 0.012 / L, 5, FRONT, I + 0.0015, 0.0045, 5);
    const g = 0.4, sweepAll: [number, number] = [FRONT + g, FRONT + TAU - g], neck: Line = (th) => t.m('neckBase', -0.006 + 0.0 * th);
    const under: SkirtOpts = { top: t.sOf(waist), hem: c.torn ? 0.3 : 0.05, offset: I, flare: 0.1, pleats: 4, pleatDepth: 0.01, cols: 44, rows: 16, clear: 0.03, seat: 0.09 };
    skirt(c, 'inner', under); skirtLines(c, 'ink', under, [FRONT + 0.06, FRONT - 0.3], [0.05, 0.95], 0.007);
    bodice(c, 'main', waist, neck, O, sweepAll);
    const shape: SkirtOpts = { ...under, hem: c.torn ? 0.36 : 0.09, offset: O, flare: 0.2, pleats: 6, pleatDepth: 0.014, theta: sweepAll, clear: 0.042, cols: 52, sweep: 0.5, lip: 0.007 };
    skirt(c, 'main', shape);
    for (const s of [1, -1]) {
      const a = FRONT + s * g, b = FRONT + s * (g + 0.09);
      c.loft('edge', t, { from: waist, to: (th) => neck(th) + 0.004 / L, theta: [Math.min(a, b), Math.max(a, b)], rows: 18, cols: 3, tear: false, offset: () => O + 0.002 });
      skirt(c, 'edge', { ...shape, theta: s > 0 ? [FRONT + g, FRONT + g + 0.09] : [FRONT + TAU - g - 0.09, FRONT + TAU - g], extra: 0.002, lip: 0, cols: 2 });
    }
    c.loft('edge', t, { from: (th) => neck(th) - 0.01 / L, to: (th) => neck(th) + 0.012 / L, theta: sweepAll, steps: 4, cols: 36, tear: false, offset: (k) => O + 0.001 + 0.0026 * Math.sin(Math.PI * k) });
    skirtLines(c, 'ink', shape, [BACK, BACK + 0.9, BACK - 0.9, FRONT + 1.2, FRONT - 1.2 + TAU], [0.05, 0.94]);
    bodyLines(c, 'ink', () => O, waist + 0.02 / L, { front: g + 0.12 });
    const w = arm.m('wrist', -0.012), el = arm.m('elbow'), sl: Fit = (th, tt) => O - 0.001 + 0.004 * smoothstep(0, el, tt) + 0.026 * smoothstep(el - 0.05 / AL, w, tt) * (0.4 + near(th, 270 * DEG, 1.6));
    fittedSleeves(c, 'main', w, sl, { neck, lip: 0.005 });
    c.sides((side) => { const tube = c.tube('arm', side); c.loft('edge', tube, { from: w - 0.014 / AL, to: w + 0.002 / AL, steps: 2, cols: 28, tear: false, offset: (_k, th, tt) => sl(th, tt) + 0.0018 }); c.loft('inner', tube, { from: arm.m('elbow', 0.06), to: arm.m('wrist', 0.004), rows: 8, cols: 18, tear: false, lipEnd: 0.003, offset: 0.0062 }); strokes(c, 'ink', tube, sl, [[el - 0.02 / AL, w - 0.03 / AL, 232 * DEG, 248 * DEG], [el, w - 0.03 / AL, 300 * DEG, 292 * DEG]], { width: 0.0026 }); });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.03)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'woundcap',
  slot: 'hat',
  ...filed('ancient-modern mideast africa southasia | modern'),
  label: 'Cap with a white cloth wound round',
  about: 'A red felt cap with a flat top and a long strip of white muslin wound close and even round it, the end tucked away: the sign of somebody who has studied, given by a teacher and put on every morning for sixty years in the same nine turns.',
  walks: ['learned', 'gentry'],
  channels: { main: { label: 'Cloth', color: '#f4f0e6' }, cap: { label: 'Felt cap', color: '#8e2a2c', kind: 'felt' }, tassel: { label: 'Tassel', color: '#1c1b20' }, ink: { ...INK, color: '#8d8474' } },
  hat: { hair: 'tuck' },
  tags: ['wound'],
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), t0 = lineOf(c) - 0.035, GAP = gapOf(c, t0), m = bandFrame(c, t0, GAP, { tilt: -5 }), H = 0.096;
    lathe(c.m('cap'), [[1.0, -0.002], [1.02, 0.01], [0.98, 0.05], [0.93, H - 0.004], [0.91, H], [0.5, H + 0.003], [0, H + 0.003]], m, hd, { cols: 36 });
    const P = (a: number, r: number, y: number) => new Vector3(Math.cos(a) * r, y, Math.sin(a) * r).applyMatrix4(m), n = c.torn ? 4 : 6;
    lathe(c.m('main'), [[1.02, -0.004], [1.075, 0.004], [1.1, 0.026], [1.075, 0.05], [1.0, 0.062]], m, hd, { cols: 40 });
    // each turn rises to one side as it goes round, by turns to the left and to the right
    for (let i = 0; i < n; i++) { const e = i % 2 ? 1 : -1, y = 0.006 + (i / (n - 1)) * 0.044; sweep(c.m('main'), spread(0, TAU, 41).slice(0, 40).map((a) => P(a, 1.105 - 0.02 * Math.abs(i / (n - 1) - 0.4) - 0.0 * a, y + 0.012 * e * Math.sin(a + 0.3 * i))), (): [number, number] => [0.0046 * hs, 0.0105 * hs], hd, { closed: true, cols: 7, up: Y }); }
    if (!c.ragged) { const k = P(0, 0, H + 0.005); sweep(c.m('tassel'), [k, k.clone().add(new Vector3(0.02 * hs, 0.004 * hs, -0.03 * hs)), P(BACK + 0.5, 0.96, H - 0.002)], 0.0022 * hs, hd, { cols: 5, caps: true }); }
  },
});

registerPart({
  id: 'stripedapron',
  slot: 'harness',
  ...filed('steam-modern europe | modern'),
  label: 'Butcher\'s striped apron',
  about: 'A long bib apron in dark cloth with white stripes, on a tape round the neck and tied in front: so many stripes to the inch for the shop and so many for the slaughterhouse, once, and still what makes a man behind a counter a butcher.',
  walks: ['labourer', 'townsfolk'],
  tags: ['apron'],
  channels: { main: { label: 'Striped cloth', color: '#33466e', kind: 'stripe' }, tie: { label: 'Tapes', color: '#e7e4da' }, pocket: { label: 'Pocket', color: '#33466e', kind: 'stripe' }, ink: INK },
  build: (c) => apron(c, { bib: true, len: 0.5, wrap: 1.12, pocket: false }),
});

registerPart({
  id: 'bodywarmer',
  slot: 'harness',
  ...filed('modern scifi wasteland'),
  label: 'Quilted bodywarmer',
  about: 'A padded waistcoat with a zip and a stand-up collar over whatever is worn for work, its pockets full of string, sweets and a thermometer: the vet, the groom, the man who sells hay, and since then everybody at the school gate.',
  walks: ['labourer', 'learned', 'townsfolk', 'traveller'],
  channels: { main: { label: 'Quilting', color: '#3f5a42', kind: 'plastic' }, trim: { label: 'Collar & binding', color: '#2a3a2e', kind: 'felt' }, zip: { label: 'Zip', color: '#c9ccd0', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, ease = topEase(c), G = topGap(c) + 0.005, hem = t.m('hips', 0.035), pitch = 0.058;
    const line: Line = (th) => t.m('collar', 0.012 - 0.115 * (near(th, 0, 1.0) + near(th, Math.PI, 1.0)) - 0.014 * near(th, FRONT, 0.5));
    const puff = (tt: number) => 0.0056 * Math.pow(Math.abs(Math.sin((Math.PI * (tt - hem) * L) / pitch)), 0.6);
    const fit: Fit = (th, tt) => G + ease(th, tt) + puff(tt) + 0.007 * (near(th, 0, 1.25) + near(th, Math.PI, 1.25)) * smoothstep(t.m('chest', -0.02), t.m('chest', 0.05), tt);
    const open = 0.05, all: [number, number] = [FRONT + open, FRONT + TAU - open];
    c.loft('main', t, { from: hem, to: line, theta: all, rows: 70, cols: 52, lipStart: 0.006, lipEnd: 0.006, offset: (_k, th, tt) => fit(th, tt) });
    for (let y = hem + pitch / L; y < t.m('chest', 0.1); y += pitch / L) piping(c, 'ink', t, (f) => { const th = lerp(all[0], all[1], f); return [Math.min(y, line(th) - 0.004 / L), th]; }, (th, tt) => fit(th, tt) - 0.0002, (f) => { const th = lerp(all[0], all[1], f); return y < line(th) - 0.006 / L ? 0.0014 : 0.0001; }, 60, 3);
    // bound at the arms and the hem, a collar, the zip
    c.loft('trim', t, { from: (th) => line(th) - 0.01 / L, to: (th) => line(th) + 0.004 / L, theta: all, steps: 3, cols: 56, tear: false, offset: (k, th, tt) => fit(th, tt) - puff(tt) * 0.5 + 0.002 + 0.0022 * Math.sin(Math.PI * k) });
    band(c, 'trim', t, hem - 0.002 / L, hem + 0.014 / L, 0, 0, { theta: all, steps: 3, tear: false, offset: (k, th, tt) => G + ease(th, tt) + 0.003 + 0.002 * Math.sin(Math.PI * k) });
    c.loft('trim', t, { from: t.m('collar', -0.004), to: t.m('neckBase', 0.036), theta: [FRONT + 0.09, FRONT + TAU - 0.09], steps: 6, cols: 40, tear: false, lipEnd: 0.006, offset: (k) => G + 0.002 + 0.003 * Math.sin(Math.PI * k) });
    ridge(c, 'zip', t, hem + 0.004 / L, line(FRONT) - (c.ragged ? 0.12 : 0.01) / L, FRONT, 0.035, (_k, th, tt) => G + ease(th, tt) + 0.001, 0.003, 40);
    for (const s of [1, -1]) { const y = t.m('belt', 0.05); if (c.torn && s > 0) continue; piping(c, 'trim', t, (f) => [y + (0.075 * (f - 0.5)) / L, FRONT + s * (0.56 + 0.2 * f)], (th, tt) => fit(th, tt) + 0.001, 0.0052, 7, 5); }
    patch(c, 'trim', t, t.m('chest', -0.03), t.m('chest', 0.03), FRONT + 0.36, FRONT + 0.72, (_k, th, tt) => fit(th, tt) - puff(tt) * 0.4 + 0.001, 0.003, 5);
    button(c, 'zip', t.m('chest', 0.018), FRONT + 0.54, fit(FRONT + 0.54, t.m('chest', 0.018)) + 0.0036, 0.006);
  },
});

const CLEAN = { main: { label: 'Fabric', color: '#eef3f6', kind: 'plastic' as const }, trim: { label: 'Cuffs & binding', color: '#8fb8cc' }, zip: { label: 'Zip', color: '#b9c0c6', kind: 'metal' as const }, ink: { ...INK, color: '#5d6a74' } };
registerPart({
  id: 'cleansuit',
  slot: 'top',
  ...filed('modern scifi'),
  label: 'Clean-room suit, top',
  about: 'The upper half of a smooth white overall that lets nothing off its wearer into the air: elastic at the wrists, a zip up to the chin, no pocket anywhere, for in here it is the person who is the dirt. The trousers and the hood of the same name go with it.',
  walks: ['learned', 'labourer'],
  tags: ['ease', 'sleeves', 'onepiece'],
  channels: CLEAN,
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.top + 0.002, ease = torsoEase(c, 0.45), fit: Fit = (th, tt) => O + ease(th, tt) + 0.005 * smoothstep(t.m('chest', -0.01), t.m('chest', -0.1), tt), hem = t.m('hips', 0.012), neck: Line = () => t.m('neckBase', 0.0);
    bodice(c, 'main', hem, neck, (_k, th, tt) => fit(th, tt));
    c.loft('main', t, { from: t.m('neckBase', -0.01), to: t.m('neckMid', 0.01), steps: 6, cols: 36, tear: false, lipEnd: 0.003, offset: (k) => lerp(O, 0.007, k) });
    const z1 = t.m('neckMid', c.torn ? -0.12 : 0.006), slant = (tt: number) => FRONT - 0.24 * smoothstep(t.m('chest', 0.03), t.m('neckBase', 0.0), tt);
    piping(c, 'trim', t, (f) => { const tt = lerp(hem + 0.004 / L, z1, f); return [tt, slant(tt)]; }, (th, tt) => lerp(fit(th, tt), 0.0068, smoothstep(t.m('neckBase', -0.005), t.m('neckMid', 0.0), tt)) + 0.0004, 0.0052, 30, 5);
    piping(c, 'zip', t, (f) => { const tt = lerp(hem + 0.004 / L, z1, f); return [tt, slant(tt)]; }, (th, tt) => lerp(fit(th, tt), 0.0068, smoothstep(t.m('neckBase', -0.005), t.m('neckMid', 0.0), tt)) + 0.004, 0.0021, 30, 4);
    bodyLines(c, 'ink', fit, hem, { front: 0 });
    const w = arm.m('wrist', 0.0), sl = fitted(c, O - 0.001, { tight: 0.002, slack: 0.009, folds: 0.005 });
    fittedSleeves(c, 'main', w, sl, { ink: 'ink', neck });
    c.sides((side) => band(c, 'trim', c.tube('arm', side), w - 0.03 / AL, w + 0.004 / AL, sl(0, w) - 0.003, 0.004));
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.012), c.t.torso.m('neckBase', -0.004)), ...armCover(c.t.armL.m('wrist', -0.004))],
});
registerPart({
  id: 'cleansuit',
  slot: 'bottom',
  ...filed('modern scifi'),
  label: 'Clean-room suit, legs',
  about: 'The lower half of the white overall, close at the ankle where the overboot begins.',
  walks: ['learned', 'labourer'],
  tags: ['trousers', 'onepiece'],
  channels: CLEAN,
  build(c) {
    const B = LAYER.bottom + 0.001, leg = c.t.legL, L = leg.length, end = leg.m('ankle', -0.03), knee = leg.m('knee', 0.01), fold = creases(leg, knee, BACK, 0.004);
    seat(c, 'main', B + 0.002);
    const off: Fit = (th, t) => B + 0.006 * smoothstep(0, 0.3, t) + (t > 0 ? fold(th, t) : 0) - 0.003 * smoothstep(end - 0.06 / L, end, t);
    trouserLegs(c, 'main', end, (_k, th, t) => off(th, t), 0.005, finer(leg, knee, 26, 0.14));
    c.sides((side, sgn) => { const tube = c.tube('leg', side); legLines(c, 'ink', tube, sgn, off, end, { stack: true }); ridge(c, 'main', tube, leg.m('hip', 0.03), end, outer(sgn), 0.05, (_k, th, t) => off(th, t), 0.0014, 22); band(c, 'trim', tube, end - 0.03 / L, end + 0.003 / L, off(0, end) - 0.001, 0.0032); });
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(c.t.legL.m('ankle', -0.03))],
});
registerPart({
  id: 'cleanhood',
  slot: 'hat',
  ...filed('modern scifi'),
  label: 'Clean-room hood',
  about: 'A smooth white hood that covers the hair, the ears and the neck and leaves an oval for the face; with a surgical mask and safety glasses there is nothing of a person left but the voice.',
  walks: ['learned', 'labourer'],
  channels: { main: { label: 'Fabric', color: '#eef3f6', kind: 'plastic' }, trim: { label: 'Binding', color: '#8fb8cc' }, ink: { ...INK, color: '#5d6a74' } },
  hat: { hair: 'hide', hidesEars: true },
  build(c) {
    const hs = c.d.hs, head = c.t.head, t = c.t.torso, b = head.m('brow') + 0.075, g = 0.0085 * hs, face = (th: number) => lerp(0, b, Math.pow(hnear(th, FRONT, 1.1), 0.55));
    dome(c, 'main', face, (k, th) => g + 0.004 * hs * hnear(th, BACK, 1.6) * (1 - k), undefined, 42, 18);
    c.loft('main', 'head', { from: 0, to: (th) => 0.075 + 0.08 * (1 - hnear(th, FRONT, 1.0)), theta: [FRONT - 1.1, FRONT + 1.1], offset: g, lipEnd: 0.004, rows: 6, cols: 18, tear: false });
    piping(c, 'trim', 'head', (f) => { const a = f * TAU; return [lerp(0.09, b, 0.5 + 0.5 * Math.sin(a - Math.PI / 2 + Math.PI)), FRONT + 1.02 * Math.sin(a) * (0.86 + 0.14 * Math.abs(Math.cos(a)))]; }, g + 0.0016, 0.0044 * hs, 44, 5);
    c.loft('main', t, { from: t.m('neckBase', -0.075), to: 1, offset: (k, th) => lerp(topGap(c) + 0.004, 0.012 + 0.012 * hnear(th, BACK, 1.5) * smoothstep(0.6, 1, k), Math.min(1, k * 1.9)), rows: 12, cols: 44, tear: false, lipStart: 0.004 });
    piping(c, 'trim', t, (f) => [t.m('neckBase', -0.073), f * TAU], topGap(c) + 0.005, 0.0026, 44, 4);
    piping(c, 'ink', 'head', (f) => [f < 0.5 ? lerp(b + 0.01, 0.995, f * 2) : lerp(0.995, 0.2, f * 2 - 1), f < 0.5 ? FRONT : BACK], g + 0.004 * hs, 0.0009 * hs, 26, 3);
  },
});

/** Strips of rag and grass, hung from places `at` a surface: what breaks up an outline. */
type Hang = { p: Vector3; n: Vector3; s: ReturnType<typeof skinAt> };
function shag(put: (channel: string, pts: Vector3[], w: number, s: Hang['s'], n: Vector3) => void, a: Hang, i: number, len: number, rand: (i: number) => number): void {
  const ch = ['leaf', 'grass', 'dark', 'leaf'][i % 4], side = new Vector3().crossVectors(Y, a.n).normalize(), k = (rand(i) - 0.5) * 0.05, l = len * (0.7 + 0.6 * rand(i + 71)), out = 0.012 + 0.016 * rand(i + 33);
  put(ch, [a.p.clone().addScaledVector(a.n, -0.002), a.p.clone().addScaledVector(a.n, out).addScaledVector(side, k * 0.5).add(new Vector3(0, -l * 0.42, 0)), a.p.clone().addScaledVector(a.n, out * 0.7).addScaledVector(side, k * 1.2).add(new Vector3(0, -l, 0))], 0.006 + 0.006 * rand(i + 9), a.s, a.n);
}
const GHILLIE = { main: { label: 'Netting', color: '#5a5f3c', kind: 'camo' as const }, leaf: { label: 'Rags', color: '#6f7a43' }, grass: { label: 'Dry grass', color: '#a5985c', kind: 'straw' as const }, dark: { label: 'Dark rags', color: '#3b4229' } };
registerPart({
  id: 'ghilliesuit',
  slot: 'top',
  ...filed('machine-modern europe | modern scifi wasteland'),
  label: 'Suit of rags and grass',
  about: 'A long smock of netting with hundreds of strips of sacking and dry grass tied into it, back, arms and all, so that who lies down in it is a bit of hedge: a gamekeeper\'s trick first, then a marksman\'s, then a wildlife photographer\'s. Hot, wet, and it takes a month to make.',
  walks: ['guard', 'rogue', 'traveller', 'labourer'],
  tags: ['outer', 'skirted', 'thicksleeves', 'ease'],
  channels: GHILLIE,
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, O = LAYER.outer, neck: Line = (th) => t.m('neckBase', 0.004 - 0.014 * near(th, FRONT, 0.5)), waist = t.m('waist', -0.03);
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, O);
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.d.hipY - 0.26, offset: O, flare: 0.1, pleats: 3, pleatDepth: 0.008, cols: 44, clear: 0.03, split: 0.045, crease: 0.01, seat: 0.06, blend: [0.04, -0.06] };
    skirt(c, 'main', shape);
    const put = (ch: string, pts: Vector3[], w: number, s: Hang['s'], n: Vector3) => sweep(c.m(ch), pts, (f): [number, number] => [w * (1 - 0.6 * f), 0.0022], s, { cols: 5, caps: true, up: n });
    const rnd = (i: number) => c.rand(i), full = c.torn ? 0.55 : c.ragged ? 0.8 : 1;
    let i = 0;
    for (let r = 0; r < 9; r++) { const y = lerp(t.m('neckBase', -0.02), waist, r / 8), n = 19; for (let j = 0; j < n; j++) { i++; if (rnd(i + 500) > full) continue; const th = ((j + (r % 2) / 2 + 0.3 * rnd(i + 200)) / n) * TAU, s = Math.abs(Math.cos(th)); if (s > 0.8 && y > t.m('chest', 0.0)) continue; const q = on(t, Math.min(y, neck(th) - 0.006 / L), th, O + 0.001); shag(put, { ...q, s: skinAt(t, y) }, i, 0.075, rnd); } }
    skirt(c, 'main', { ...shape, unseen: true, sewn: (at) => { for (let r = 0; r < 4; r++) for (let j = 0; j < 22; j++) { i++; if (rnd(i + 500) > full) continue; const q = at(((j + (r % 2) / 2) / 22) * TAU, 0.06 + r * 0.3, 0.002); shag(put, { p: q.p.clone(), n: q.n.clone(), s: q.s.slice() as Hang['s'] }, i, 0.085, rnd); } } });
    const w = arm.m('wrist', -0.006), sl = fitted(c, O - 0.003, { tight: 0.004, slack: 0.008, folds: 0.003 });
    fittedSleeves(c, 'main', w, sl, { neck });
    c.sides((side) => { const tube = c.tube('arm', side); for (let r = 0; r < 9; r++) for (let j = 0; j < 7; j++) { i++; if (rnd(i + 500) > full) continue; const y = lerp(arm.m('shoulder', 0.0), arm.m('wrist', -0.05), r / 8), th = lerp(-0.5, Math.PI + 0.5, (j + (r % 2) / 2) / 6.5), q = on(tube, y, th, sl(th, y)); shag(put, { ...q, s: skinAt(tube, y) }, i, 0.06, rnd); } });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.03)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', -0.012))],
});
registerPart({
  id: 'ghilliehood',
  slot: 'hat',
  ...filed('machine-modern europe | modern scifi wasteland'),
  label: 'Hood of rags and grass',
  about: 'A hood of the same netting, hung so thick that there is only a shadow where the face is: it goes with the suit of rags and grass, or by itself on somebody who is up to something in a wood.',
  walks: ['guard', 'rogue', 'traveller', 'labourer'],
  channels: GHILLIE,
  hat: { hair: 'hide', hidesEars: true },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), b = c.t.head.m('brow') + 0.1, g = 0.014 * hs, edge = (th: number) => lerp(0.05, b, Math.pow(hnear(th, FRONT, 1.15), 0.5));
    dome(c, 'main', edge, (k, th) => g + 0.012 * hs * hnear(th, BACK, 1.7) * (1 - k), undefined, 40, 18);
    curtain(c, 'main', { a0: 66, top: 0.3, bottom: () => c.d.shoulderY - 0.02, gap: (a) => (g + 0.01 * hs + 0.02 * smoothstep(80, 165, a)) / hs, thick: 0.005, hang: 0.3, rows: 8, cols: 30 });
    const put = (ch: string, pts: Vector3[], w: number, s: Hang['s'], n: Vector3) => sweep(c.m(ch), pts, (f): [number, number] => [w * (1 - 0.6 * f) * hs, 0.0022 * hs], s, { cols: 5, caps: true, up: n }), rnd = (i: number) => c.rand(i + 900), full = c.torn ? 0.5 : c.ragged ? 0.8 : 1;
    let i = 0;
    for (let r = 0; r < 6; r++) { const tt = lerp(0.97, 0.16, r / 5), n = 6 + r * 3; for (let j = 0; j < n; j++) { i++; if (rnd(i + 500) > full) continue; const th = ((j + (r % 2) / 2) / n) * TAU; if (tt < edge(th) + 0.03) continue; const q = onHead(c, tt, th, 0); q.p.addScaledVector(q.n, g + 0.01 * hs * hnear(th, BACK, 1.7)); shag(put, { ...q, s: hd }, i, 0.075 * hs, rnd); } }
    // and over the brow, where they hang into the eyes
    for (let j = 0; j < 9; j++) { i++; const th = FRONT + lerp(-0.95, 0.95, j / 8), q = onHead(c, edge(th) + 0.02, th, 0); q.p.addScaledVector(q.n, g + 0.004 * hs); shag(put, { ...q, s: hd }, i, 0.04 * hs, rnd); }
  },
});

export const CALLINGS_PRESETS: Record<string, FlexoidConfig> = {
  // has read half of everything on the list
  Undergraduate: {
    features: 'lean', build: 'slight', age: 'adult',
    colors: { skin: '#ecc0a0', hair: '#8a5a34', eyes: '#4a6b52' },
    parts: { hair: 'curls', glasses: 'round', top: 'dufflecoat', bottom: 'bellbottoms', boots: 'loafers', neck: 'scarf', back: 'satchel' },
  },
  // scored once, four years ago, and has kept the jacket
  Oldchampion: {
    features: 'square', build: 'athletic', age: 'adult',
    colors: { skin: '#c98e63', hair: '#2a1a12', eyes: '#4b3625' },
    parts: { hair: 'flattop', top: 'varsityjacket', bottom: 'jeans', boots: 'sneakers' },
  },
  // three chords, and not always all of them
  Punk: {
    features: 'fine', build: 'slight', age: 'adult',
    colors: { skin: '#edc4aa', hair: '#3fae5a', eyes: '#5a6a7a' },
    parts: { hair: 'mohawk', top: { id: 'tank', colors: { main: '#1d1c20' } }, bottom: 'tartantrousers', boots: 'combat', harness: { id: 'battlevest', colors: { main: '#1c1b20' } }, neck: 'chain', arms: 'spiked', ears: 'hoop' },
  },
  // will take that to the board, with the shoulders to prove it
  Powerbroker: {
    features: 'hawk', build: 'average', age: 'adult', frame: 'feminine',
    colors: { skin: '#e2ac86', hair: '#5b3521', eyes: '#4c5a48', mouth: '#b32f4a' },
    parts: { hair: 'curls', top: 'powersuit', bottom: { id: 'pencilskirt', colors: { main: '#2f6f78', band: '#275e66' } }, boots: 'heels', ears: 'hoop' },
  },
  // has been awake since four, and has never been so happy
  Bride: {
    features: 'heart', build: 'slight', age: 'adult', frame: 'feminine',
    colors: { skin: '#c98d66', hair: '#2a1a14', eyes: '#4a3020', mouth: '#b04a50' },
    parts: { hair: 'chignon', hat: 'weddingveil', top: 'weddingdress', bottom: 'briefs', boots: 'heels', ears: 'drop' },
  },
  // goes round the same nine streets all night, and tries the doors
  Nightbeat: {
    features: 'broad', build: 'heavy', age: 'adult',
    colors: { skin: '#e6ad8d', hair: '#6b4a30', eyes: '#50657a' },
    parts: { hair: 'short', beard: 'chops', hat: 'custodianhelmet', top: { id: 'greatcoat', colors: { main: '#1c2438' } }, bottom: { id: 'trousers', colors: { main: '#1c2438' } }, boots: { id: 'workboots', colors: { main: '#1f1c1d', cap: '#141213' } }, gloves: 'short', hip: 'lantern' },
  },
  // looks at the watch, at the platform, and at the watch
  Trainguard: {
    features: 'long', build: 'average', age: 'adult',
    colors: { skin: '#d9a07c', hair: '#4a3a2c', eyes: '#54606a' },
    parts: { hair: 'sidepart', beard: 'moustache', hat: 'kepi', top: 'traincoat', bottom: { id: 'trousers', colors: { main: '#27304a' } }, boots: 'oxfords', back: 'satchel' },
  },
  // has heard that one before
  Judge: {
    features: 'heavy', build: 'average', age: 'elder',
    colors: { skin: '#e4b195', hair: '#b9b2a6', eyes: '#55646e' },
    parts: { hair: 'short', hat: 'judgewig', glasses: 'round', top: 'judgerobe', bottom: 'slacks', boots: 'oxfords' },
  },
  // answers a question with a better one
  Rabbi: {
    features: 'even', build: 'average', age: 'elder',
    colors: { skin: '#e5b797', hair: '#7d7266', eyes: '#5a5344' },
    parts: { hair: 'short', beard: 'full', hat: 'fedora', glasses: 'round', top: { id: 'suit', colors: { main: '#1d1d22' } }, bottom: { id: 'slacks', colors: { main: '#1d1d22' } }, boots: 'oxfords', cape: 'prayershawl' },
  },
  // calls the street to prayer, and the boys down off the wall
  Imam: {
    features: 'fine', build: 'average', age: 'adult',
    colors: { skin: '#b67d54', hair: '#1d1612', eyes: '#3a2a1c' },
    parts: { hair: 'short', beard: 'full', hat: 'woundcap', top: 'openrobe', bottom: 'briefs', boots: 'sandals' },
  },
  // asks how thick, and is already cutting
  Butcher: {
    features: 'round', build: 'heavy', age: 'adult',
    colors: { skin: '#ecae93', hair: '#5e3d2a', eyes: '#4f6276' },
    parts: { hair: 'short', beard: 'moustache', hat: 'straw', top: 'shirt', bottom: { id: 'slacks', colors: { main: '#3a3c42' } }, boots: 'wellies', neck: 'tie', harness: 'stripedapron' },
  },
  // has one arm in a cow, and the telephone is ringing
  Vet: {
    features: 'lean', build: 'athletic', age: 'adult', frame: 'feminine',
    colors: { skin: '#e3b08c', hair: '#8a5030', eyes: '#4d6e58' },
    parts: { hair: 'ponytail', top: 'scrubs', bottom: { id: 'cargo', colors: { main: '#55614a' } }, boots: 'wellies', neck: 'stethoscope', harness: 'bodywarmer' },
  },
  // makes what is in everything, and must not breathe on it
  Chipmaker: {
    features: 'fine', build: 'slight', age: 'adult',
    colors: { skin: '#e8c09a', hair: '#17120f', eyes: '#2c2018' },
    parts: { hair: 'short', hat: 'cleanhood', glasses: 'safety', top: 'cleansuit', bottom: 'cleansuit', boots: 'slippers', gloves: 'latex', mask: 'surgical' },
  },
  // has been a bush since Tuesday
  Hedgewatcher: {
    features: 'even', build: 'athletic', age: 'adult',
    colors: { skin: '#c99570', hair: '#3a2a1c', eyes: '#5a5a3c' },
    parts: { hair: 'buzz', hat: 'ghilliehood', top: 'ghilliesuit', bottom: 'camotrousers', boots: 'combat', gloves: 'tactical' },
  },
};
