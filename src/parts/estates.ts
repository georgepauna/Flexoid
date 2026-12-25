import { Vector3 } from 'three';
import { sweep } from '../core/builder';
import { DEG, lerp, noise1, smoothstep, TAU } from '../core/math';
import { ball, facing, lathe, sheet, xf } from '../core/prims';
import type { FlexoidConfig } from '../config';
import { registerPart } from './types';
import { BACK, band, FRONT, HIP_LENGTH, INK, LAYER, near, piping, ridge, seat, seatCover, skinAt, skirt, skirtLines, SkirtOpts, spread, strokes, topEase, torsoStrokes, underBriefs, underBriefsCovers } from './util';
import { armCover, bodice, bodyLines, bustLines, Fit, fitted, fittedSleeves, torsoCover } from './tops';
import { bootCovers, BootSpec, collar as bootCollar, onUpper, seam, shaft, shoe, sole as bootSole, upper, welt } from './boots';
import { bandFrame, brim, dome, gapOf, lineOf } from './hats';
import { holes, noseClear } from './modern';
import { on } from './gear';
import { curtain, hangSkin, napeAt, onHead } from './hair';
import { capeSkin, cloak, shoulderClear, topGap } from './capes';
import { yokeOn } from './historic';
import { filed } from './worlds';

/**
 * What a person was, worn where everybody could see it: the rolled hood of a town councillor and the steep cone of a lady,
 * a bishop's mitre and cope, the hood nobody looks at twice, shoes with more toe than foot, a mercenary in every colour at
 * once, the hooped gown, the plain collar and the tall black hat, and the short coat of a company of horse.
 */

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
/** Turns what a lathe makes, which stands on its axis, to lie flat on a surface that `facing` looks out of. */
const TURN = xf([0, 0, 0], [90 * DEG, 0, 0]);

registerPart({
  id: 'chaperon',
  slot: 'hat',
  ...filed('medieval renaissance europe'),
  label: 'Rolled hood',
  about: 'A padded ring of cloth round the head, its gathered crest flopping over one ear with a cut edge and its long tail brought forward over the other shoulder: a hood that somebody once put on by the wrong hole, and that stayed the fashion for eighty years.',
  walks: ['gentry', 'townsfolk', 'learned', 'performer'],
  channels: { main: { label: 'Cloth', color: '#8a2f2a' }, trim: { label: 'Crest', color: '#a8443a' }, ink: INK },
  hat: { hair: 'tuck', line: 0.72 },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), line = lineOf(c), GAP = gapOf(c, line), m = bandFrame(c, line, GAP, { tilt: -7, roll: 2 }), t = c.t.torso, P = (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(m);
    // the roll, a little uneven, its cloth wound round it
    lathe(c.m('main'), Array.from({ length: 13 }, (_, i): [number, number] => { const a = -(i / 12) * TAU - 1.2; return [1.13 + 0.27 * Math.cos(a), 0.026 + 0.028 * Math.sin(a)]; }), m, hd, { cols: 44, warp: (p, a) => { const k = 1 + 0.035 * Math.sin(a * 9) + 0.02 * Math.sin(a * 4 + 1); p.x *= k; p.z *= k; p.y += 0.004 * Math.sin(a * 2 + 0.6); } });
    for (let i = 0; i < 13; i++) { const a0 = (i / 13) * TAU; sweep(c.m('ink'), spread(-0.9, 2.4, 7).map((b, j) => P(Math.cos(a0 + j * 0.035) * (1.13 + 0.292 * Math.cos(b)), 0.026 + 0.0305 * Math.sin(b) + 0.004 * Math.sin(a0 * 2 + 0.6), Math.sin(a0 + j * 0.035) * (1.13 + 0.292 * Math.cos(b)))), (f) => 0.0012 * hs * Math.sin(Math.PI * Math.min(0.97, f + 0.05)) + 0.0003, hd, { cols: 3 }); }
    // the cap inside it, and the crest: gathered up out of the middle, over the roll and down past one ear
    lathe(c.m('trim'), [[1.0, 0.02], [0.93, 0.05], [0.7, 0.07], [0.35, 0.078], [0, 0.08]], m, hd, { cols: 30, warp: (p, a) => void (p.y += 0.006 * Math.sin(a * 7) * (1 - Math.abs(Math.hypot(p.x, p.z) - 0.5))) });
    const s = -1, path = [[0.45, 0.06, -0.1], [-0.1 * s + 0.1, 0.1, -0.12], [0.85 * s, 0.098, -0.1], [1.42 * s, 0.05, -0.05], [1.6 * s, -0.02, 0], [1.62 * s, c.torn ? -0.045 : -0.085, 0.02]].map(([x, y, z]) => P(x, y, z));
    sweep(c.m('trim'), path, (f): [number, number] => [lerp(0.045, 0.074, f) * hs, lerp(0.016, 0.007, f) * hs], hd, { cols: 12, caps: true, up: Z });
    for (let i = 0; i < 5; i++) { if (c.ragged && (i === 1 || (c.torn && i > 2))) continue; const e = path[5].clone().add(new Vector3(0, 0.008 * hs, (i - 2) * 0.0285 * hs)); sweep(c.m('trim'), [e, e.clone().add(new Vector3(s * 0.002, -0.024, 0).multiplyScalar(hs)), e.clone().add(new Vector3(s * 0.001, -0.044, 0).multiplyScalar(hs))], (f): [number, number] => [0.0155 * hs * Math.sqrt(1 - 0.92 * f * f), 0.0042 * hs], hd, { cols: 6, caps: true, up: Z }); }
    for (const z of [-0.03, 0.004, 0.036]) sweep(c.m('ink'), path.slice(2, 5).map((p) => p.clone().add(new Vector3(s * 0.0072 * hs, 0.009 * hs, z * hs))), (f) => 0.0015 * hs * Math.sin(Math.PI * Math.min(0.96, f + 0.08)) + 0.0002, hd, { cols: 3 });
    // the tail, round the roll from behind and down over the other shoulder in front
    const g = topGap(c) + 0.016, clear = shoulderClear(c, g), by = (p: Vector3) => hangSkin(c, p.y), low = c.torn ? 'chest' : 'waist';
    const down = [on(t, t.m('shoulder', 0.012), 0.62, g).p, on(t, t.m('chest', 0.04), FRONT - 0.62, g).p, on(t, t.m('chest', -0.05), FRONT - 0.5, g).p, on(t, t.m(low, low === 'waist' ? 0.05 : -0.1), FRONT - 0.42, g).p].map((p) => clear(p));
    sweep(c.m('main'), [P(0.9, 0.02, -0.85), P(1.36, 0.0, -0.3), P(1.42, -0.055, 0.0), P(1.25, -0.13, 0.1), ...down], (f): [number, number] => [lerp(0.021, 0.027, f) * hs, 0.0048 * hs], by, { cols: 8, caps: true, up: new Vector3(0.75, 0, -0.66).normalize() });
  },
});

registerPart({
  id: 'hennin',
  slot: 'hat',
  ...filed('medieval europe | fantasy'),
  label: 'Cone headdress',
  about: 'A tall cone of brocade set on the back of the head and leaning away from it, a black velvet band round the face and a veil of the finest lawn from its point down to the waist: the higher the lady the longer the cone, and no hair may be seen under it.',
  walks: ['gentry', 'performer'],
  frame: 'feminine',
  channels: { main: { label: 'Brocade', color: '#b98a3a' }, band: { label: 'Velvet band', color: '#241d26', kind: 'felt' }, veil: { label: 'Veil', color: '#f4efe6' }, ink: { ...INK, label: 'Pattern' } },
  hat: { hair: 'tuck', line: 0.72 },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), line = lineOf(c), GAP = gapOf(c, line), m = bandFrame(c, line, GAP, { tilt: -24 }), H = c.torn ? 0.26 : 0.36;
    // (leaning back the more the higher)
    const lean = (p: Vector3) => { const k = p.y / 0.36; p.z -= 1.05 * k + 0.35 * k * k; if (c.torn) p.x += 0.5 * k * k; }, r = (y: number) => 1.035 * Math.pow(1 - y / 0.366, 0.92), P = (a: number, y: number, up = 0) => { const p = new Vector3(Math.cos(a) * (r(y) + up), y, Math.sin(a) * (r(y) + up)); lean(p); return p.applyMatrix4(m); };
    lathe(c.m('main'), [...Array.from({ length: 13 }, (_, i): [number, number] => { const y = 0.004 + (i / 12) * (H - 0.004); return [r(y), y]; }), [0, H + 0.003]], m, hd, { cols: 32, warp: lean });
    // a lozenge pattern woven in
    for (let i = 0; i < 9; i++) for (const w of [1, -1]) sweep(c.m('ink'), spread(0, 1, 9).map((f) => P((i / 9) * TAU + w * f * 1.9, lerp(0.05, H * 0.96, f), 0.006)), (f) => (0.0014 - 0.0007 * f) * hs, hd, { cols: 3 });
    // the band: round the face and down in two lappets beside it
    lathe(c.m('band'), [[1.045, -0.006], [1.09, 0.002], [1.085, 0.03], [1.0, 0.04]], m, hd, { cols: 36, warp: (p) => void (p.y > 0.02 && lean(p)) });
    for (const s of [1, -1]) { const side = (t: number, a: number, out: number) => onHead(c, t, FRONT - s * a * DEG, out).p; sweep(c.m('band'), [side(line - 0.02, 62, 0.02), side(0.5, 66, 0.014), side(0.32, 70, 0.013), side(0.17, 72, 0.018)], (): [number, number] => [0.014 * hs, 0.0036 * hs], hd, { cols: 6, caps: true, up: new Vector3(s * 0.4, 0, 0.9).normalize() }); }
    // the little loop on the forehead, to pull it straight by
    sweep(c.m('band'), [P(FRONT - 0.06, 0.004, 0.05), P(FRONT - 0.045, -0.014, 0.05), P(FRONT + 0.045, -0.014, 0.05), P(FRONT + 0.06, 0.004, 0.05)], 0.0024 * hs, hd, { cols: 5, caps: true });
    if (c.torn) return;
    // the veil, hung over the point
    const tip = P(BACK, H * 0.97, 0.0), t = c.t.torso, back = on(t, t.m('waist', c.ragged ? 0.12 : 0.02), BACK, topGap(c) + 0.05).p, mid = on(t, t.m('chest', 0.02), BACK, topGap(c) + 0.07).p, by = (p: Vector3) => hangSkin(c, p.y);
    const fall = [P(FRONT, H * 0.9, 0.02), tip, tip.clone().add(new Vector3(0, -0.012, -0.03)), tip.clone().lerp(mid, 0.22).add(new Vector3(0, 0.0, -0.035)), tip.clone().lerp(mid, 0.55).add(new Vector3(0, 0, -0.02)), mid.clone().add(new Vector3(0, 0.02, -0.005)), back];
    sweep(c.m('veil'), fall, (f): [number, number] => [lerp(0.006, 0.15, Math.pow(smoothstep(0.02, 1.25, f), 0.62)) * hs, 0.0028 * hs], by, { cols: 16, caps: true, up: X });
    for (const k of [-0.62, -0.2, 0.24, 0.66]) sweep(c.m('ink'), fall.slice(1).map((p, i) => p.clone().add(new Vector3(k * lerp(0.006, 0.15, Math.pow(smoothstep(0.02, 1.25, (i + 1) / 6), 0.62)) * hs, 0, -0.0034 * hs))), (f) => (0.0004 + 0.0009 * f) * hs, by, { cols: 3 });
  },
});

registerPart({
  id: 'mitre',
  slot: 'hat',
  ...filed('medieval-modern europe'),
  label: 'Mitre',
  about: 'A cap of two stiff pointed shields, one before and one behind, joined by a soft fold, with a band of gold round the brow and up the middle and two tails down the back: a bishop on a feast day, and the other piece on the board.',
  walks: ['learned', 'gentry', 'performer'],
  channels: { main: { label: 'White silk', color: '#f1ead8' }, gold: { label: 'Gold bands', color: '#d3a83f', kind: 'metal' }, lining: { label: 'Lining', color: '#8e2430' }, gem: { label: 'Stones', color: '#2f5f8a', kind: 'glass' }, ink: INK },
  hat: { hair: 'tuck' },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), line = lineOf(c), GAP = gapOf(c, line), m = bandFrame(c, line, GAP, { tilt: -5 }), W = 1.42;
    const high = (a: number, mid: number) => { const d = Math.min(1, Math.abs(((a - mid + Math.PI * 3) % TAU) - Math.PI) / W); return 0.225 - 0.15 * Math.pow(d, 0.95) - 0.01 * d * d; };
    // k runs up the shield: it stands out a little to the sides and flattens towards the point
    const put = (p: Vector3, a: number, mid: number) => { const k = p.y, rr = Math.hypot(p.x, p.z); p.x = Math.cos(a) * rr * (1 + 0.13 * k); p.z = Math.sin(a) * rr * (1 - 0.3 * k * k) + (c.torn ? -0.3 * k * k : 0); p.y = 0.003 + k * high(a, mid) * (c.ragged && mid === FRONT ? 1 - 0.09 * near(a, FRONT + 0.5, 0.4) : 1); };
    for (const mid of [BACK, FRONT]) {
      const at = (a: number, k: number, out: number) => { const p = new Vector3(Math.cos(a) * (1.03 + out), k, Math.sin(a) * (1.03 + out)); put(p, a, mid); return p.applyMatrix4(m); };
      lathe(c.m('main'), [0, 0.25, 0.5, 0.75, 1].map((k): [number, number] => [1.03, k]), m, hd, { arc: [mid - W, mid + W], cols: 34, warp: (p, a) => put(p, a, mid) });
      lathe(c.m('lining'), [1, 0.75, 0.5, 0.25, 0].map((k): [number, number] => [0.985, k]), m, hd, { arc: [mid - W, mid + W], cols: 34, warp: (p, a) => put(p, a, mid) });
      // the edge, bound in gold
      sweep(c.m('gold'), spread(mid - W, mid + W, 35).map((a) => at(a, 1, -0.022)), 0.0042 * hs, hd, { cols: 5, caps: true });
      lathe(c.m('gold'), [0.1, 0.3, 0.5, 0.7, 0.93].map((k): [number, number] => [1.05, k]), m, hd, { arc: [mid - 0.15, mid + 0.15], cols: 4, warp: (p, a) => put(p, a, mid) });
      if (!(c.torn && mid === BACK)) for (const [a, k] of [[0, 0.45], [0, 0.72], [-0.55, 0.55], [0.55, 0.55]]) { if (c.ragged && a > 0) continue; const p = at(mid + a, k, 0.03), n = new Vector3(Math.cos(mid + a), 0.1, Math.sin(mid + a)).normalize(); lathe(c.m('gold'), [[0, 0], [0.0125 * hs, 0], [0.0125 * hs, 0.003 * hs], [0, 0.0035 * hs]], facing(p, n, 1).multiply(TURN), hd, { cols: 12 }); ball(c.m('gem'), facing(p.addScaledVector(n, 0.0035 * hs), n, [0.0078 * hs, 0.0078 * hs, 0.0042 * hs]), hd, { rows: 4, cols: 9 }); }
    }
    // the soft fold between them, and the band round the brow
    lathe(c.m('lining'), [[1.0, 0.05], [0.8, 0.075], [0.4, 0.085], [0, 0.086]], m, hd, { cols: 26 });
    lathe(c.m('gold'), [[1.035, 0.0], [1.065, 0.003], [1.068, 0.033], [1.04, 0.036]], m, hd, { cols: 40 });
    for (let i = 0; i < 12; i++) { if (c.ragged && i % 5 === 2) continue; const a = ((i + 0.5) / 12) * TAU, p = new Vector3(Math.cos(a) * 1.075, 0.018, Math.sin(a) * 1.075).applyMatrix4(m), n = new Vector3(Math.cos(a), 0, Math.sin(a)); ball(c.m(i % 2 ? 'gem' : 'lining'), facing(p, n, [0.0062 * hs, 0.0062 * hs, 0.0036 * hs]), hd, { rows: 4, cols: 8 }); }
    // the two tails
    for (const s of c.torn ? [1] : [1, -1]) {
      const a = BACK + s * 0.42, p0 = new Vector3(Math.cos(a) * 1.05, 0.004, Math.sin(a) * 1.05).applyMatrix4(m), y1 = c.d.shoulderY - 0.03, b = on(c.t.torso, c.t.torso.tOf(y1), BACK + s * 0.3, topGap(c) + 0.03).p, by = (p: Vector3) => hangSkin(c, p.y), mid = p0.clone().lerp(b, 0.55).add(new Vector3(0, 0, -0.03));
      sweep(c.m('main'), [p0, p0.clone().add(new Vector3(0, -0.03 * hs, -0.02 * hs)), mid, b], (f): [number, number] => [lerp(0.017, 0.024, f) * hs, 0.0024 * hs], by, { cols: 6, caps: true, up: X });
      sweep(c.m('gold'), [mid.clone().lerp(b, 0.72).add(new Vector3(0, 0, -0.0015)), b.clone().add(new Vector3(0, -0.004, 0))], (): [number, number] => [0.0255 * hs, 0.0042 * hs], by, { cols: 6, caps: true, up: X });
    }
  },
});

registerPart({
  id: 'cope',
  slot: 'cape',
  ...filed('medieval-modern europe'),
  label: 'Cope',
  about: 'A great half circle of silk to the ankles, broad bands of gold down both its front edges, a shield where a hood once was hanging on the back and a clasp as big as a hand across the chest: heavy, and carried slowly.',
  walks: ['learned', 'gentry', 'performer'],
  channels: { main: { label: 'Silk', color: '#8e2430' }, lining: { label: 'Lining', color: '#d9b45a' }, gold: { label: 'Gold bands', color: '#d3a83f' }, clasp: { label: 'Clasp', color: '#e0b84a', kind: 'metal' }, gem: { label: 'Stone', color: '#2f5f8a', kind: 'glass' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, d = c.d, k = cloak(c, 'main', 'lining', { hemY: d.ankleY + (c.torn ? 0.16 : 0.03), hemW: 0.38, folds: 4, foldDepth: 0.03, lean: 0.05, ink: 'ink', hemFn: c.ragged ? (a) => 1 - 0.03 * noise1(a * 11 + 3) : undefined }), skinOf = capeSkin(c), by = (p: Vector3) => skinOf(p.y);
    // the bands: down each edge of the sheet, over the shoulder and down the front of the yoke
    const W = 0.17;
    for (const s of [1, -1]) {
      for (const [ch, a0, a1, out] of [['gold', 0, W, 0.0026], ['main', W * 0.28, W * 0.72, 0.0042]] as const) sheet(c.m(ch), c.n(30), 4, (u, v, q) => k.point(s * (1 - lerp(a0, a1, u)), lerp(0.004, 0.99, v), -out, q), by, new Vector3(0, 0, -1));
      c.loft('gold', t, { from: (th) => k.edge(th), to: t.m('neckBase', 0.0), theta: s > 0 ? [FRONT + 0.05, FRONT + 0.62] : [FRONT - 0.62, FRONT - 0.05], steps: 6, cols: 8, tear: false, warp: (p, _f, th, tt) => void k.yoke(tt, th, 0.0026, p) });
      for (let i = 0; i < 9; i++) { if (c.ragged && c.rand(i + (s > 0 ? 0 : 20)) < 0.25) continue; const q = k.point(s * (1 - W / 2), 0.06 + i * 0.105, -0.0052, new Vector3()); ball(c.m('gold'), facing(q, new Vector3(s * 0.4, 0, -1).normalize(), [0.0085, 0.014, 0.0025]), by(q), { rows: 4, cols: 8 }); }
    }
    // the shield on the back, fringed
    const S = 0.8, y = (u: number, v: number) => lerp(-0.02, 0.36, v * (1 - 0.62 * Math.pow(Math.abs(u), 2.6))), P = (u: number, v: number, out: number, q = new Vector3()) => k.point(u * S * (1 - 0.12 * v), Math.max(0.004, y(u, v)), -out, q);
    sheet(c.m('gold'), 12, 16, (u, v, q) => P(u * 2 - 1, v, 0.0085, q), by, new Vector3(0, 0, -1));
    sheet(c.m('main'), 11, 14, (u, v, q) => P((u * 2 - 1) * 0.86, lerp(0.02, 0.86, v), 0.0108, q), by, new Vector3(0, 0, -1));
    if (!c.torn) { const star = (r: number, a: number) => P(Math.sin(a) * r * 0.62, 0.42 - Math.cos(a) * r * 0.78, 0.0128); for (let i = 0; i < 4; i++) sweep(c.m('gold'), [star(0.44, (i / 4) * Math.PI), star(-0.44, (i / 4) * Math.PI)], (f): [number, number] => [0.002 + 0.0065 * Math.sin(Math.PI * f), 0.0022], by, { cols: 6, caps: true, up: new Vector3().crossVectors(star(0.44, (i / 4) * Math.PI).sub(star(-0.44, (i / 4) * Math.PI)).normalize(), Z).normalize() }); }
    for (let i = 0; i < 23; i++) { if (c.ragged && c.rand(i + 40) < 0.2) continue; const u = lerp(-0.99, 0.99, i / 22), q = P(u, 1, 0.0085); sweep(c.m('gold'), [q, q.clone().add(new Vector3(0, -0.024, -0.002))], 0.0032, by(q), { cols: 5, caps: true }); }
    // the clasp across the chest
    const e = k.edge(FRONT) + 0.022 / L, at = k.yoke(e, FRONT, 0.005, new Vector3()), n = new Vector3(), ch = c.rigid('Chest'); t.surf(e, FRONT, new Vector3(), n);
    c.loft('clasp', t, { from: e - 0.016 / L, to: e + 0.016 / L, theta: [FRONT - 0.34, FRONT + 0.34], steps: 4, cols: 10, tear: false, lipStart: 0.003, lipEnd: 0.003, warp: (p, _f, th, tt) => void k.yoke(tt, th, 0.0065, p) });
    lathe(c.m('clasp'), [[0, 0], [0.034, 0], [0.034, 0.005], [0.029, 0.0075], [0.026, 0.004], [0.018, 0.0085], [0, 0.009]], facing(at, n, 1).multiply(TURN), ch, { cols: 24, warp: (p, a) => { const f = 1 + 0.12 * Math.cos(a * 4); p.x *= f; p.z *= f; } });
    ball(c.m('gem'), facing(at.clone().addScaledVector(n, 0.009), n, [0.0125, 0.0125, 0.007]), ch, { rows: 5, cols: 12 });
  },
});

registerPart({
  id: 'executionerhood',
  slot: 'hat',
  ...filed('medieval-sail europe | fantasy horror'),
  label: 'Hood with eye holes',
  about: 'A bag of black cloth over the whole head and down onto the shoulders, two holes cut in it and a seam up the middle that ends in a slack point: worn so that nobody need know their neighbour is the headsman, though everybody does.',
  walks: ['guard', 'rogue', 'performer'],
  tags: ['closed'],
  channels: { main: { label: 'Cloth', color: '#1f1c20' }, ink: { ...INK, label: 'Seams' } },
  hat: { hair: 'hide', line: 0.7, hidesEars: true },
  build(c) {
    c.whole();
    const hs = c.d.hs, hd = c.rigid('Head'), g = gapOf(c, lineOf(c) - 0.03) + 0.007 * hs, nose = noseClear(c), eyes = c.t.head.m('eyes'), t = c.t.torso, tm = c.t.head.m('mouth');
    const slack = (th: number, tt: number) => g + 0.0035 * hs * noise1(th * 5 + tt * 7) + 0.85 * nose(th, tt) + 0.006 * hs * near(th, FRONT, 1.0) * near(tt, tm, 0.16) + 0.01 * hs * near(th, BACK, 1.4) * (1 - tt);
    const cut = holes(eyes, [{ at: FRONT + 0.36, w: 0.27, up: 0.05, down: 0.042 }, { at: FRONT - 0.36, w: 0.27, up: 0.05, down: 0.042 }]);
    c.loft('main', 'head', { from: 0, to: cut.bottom, steps: 14, cols: 60, offset: (_k, th, tt) => slack(th, tt) });
    c.loft('main', 'head', { from: cut.top, to: 1, steps: 16, cols: 60, offset: (_k, th, tt) => slack(th, tt) });
    for (const s of [1, -1]) piping(c, 'ink', 'head', (f) => { const a = f * TAU, w = 0.265; return [eyes + (Math.sin(a) > 0 ? 0.049 : 0.041) * Math.sin(a), FRONT + s * 0.36 + w * Math.cos(a)]; }, (th, tt) => slack(th, tt) + 0.0004, 0.0021 * hs, 24, 4);
    // the seam, and the slack point it ends in
    piping(c, 'ink', 'head', (f) => [lerp(eyes + 0.02, 0.97, f), FRONT], (th, tt) => slack(th, tt) + 0.0006, 0.0014 * hs, 20, 3);
    piping(c, 'ink', 'head', (f) => [lerp(0.03, eyes - 0.02, f), FRONT], (th, tt) => slack(th, tt) + 0.0006, 0.0014 * hs, 14, 3);
    const top = onHead(c, 0.985, BACK, (g - 0.006 * hs) / hs).p;
    sweep(c.m('main'), [[0, -0.02, 0.012], [0.004, 0.034, -0.012], [0.016, 0.05, -0.058], [0.03, 0.018, -0.098], [0.036, -0.026, -0.112]].map(([x, y, z]) => top.clone().add(new Vector3(x, y, z).multiplyScalar(hs))), (f) => (0.066 * Math.pow(1 - f, 0.95) + 0.006) * hs, hd, { cols: 14, caps: true });
    // down over the shoulders
    const y = yokeOn(c, 0.008), n = 11, low = (th: number) => t.m('neckBase', -0.082 - 0.03 * near(th, FRONT, 0.9) - 0.022 * near(th, BACK, 0.9) - (c.ragged ? 0.016 * noise1(th * 8) : 0.004 * Math.cos(th * n)) + (c.torn ? 0.045 * near(th, FRONT + 1.0, 0.5) : 0));
    c.loft('main', t, { from: low, to: 1, rows: 12, cols: 44, lipStart: 0.004, warp: (p, f, th, tt) => { if (f < 0.55) y.at(tt, th, 0.0035 * Math.max(0, Math.sin(th * n)) * (1 - f), p); }, offset: (f, th, tt) => lerp(y.gap, 0.012, smoothstep(0.5, 0.85, f)) + napeAt(c, th, t.sOf(tt)) });
    curtain(c, 'main', { a0: 20, top: 0.1, bottom: () => c.d.shoulderY + 0.04, gap: (a) => (g + 0.012 * hs * smoothstep(90, 165, a)) / hs, thick: 0.004, hang: 0.2, rows: 6, cols: 36 });
  },
});

const POULAINE: BootSpec = { off: 0.0052, top: 0.03, topFn: (th) => 0.012 * near(th, BACK, 1.2) - 0.012 * near(th, FRONT, 1.1), sole: 0.0042, margin: 0.0012, toe: 'long', crisp: 0.36, throat: 0.02, shaftOff: (k) => LAYER.boot + 0.0028 + 0.002 * (1 - k) };
registerPart({
  id: 'poulaines',
  slot: 'boots',
  ...filed('medieval europe'),
  label: 'Long-toed shoes',
  about: 'Thin close shoes of dyed leather whose toes run on for half a foot after the foot has stopped, stuffed with moss to keep them up and pinked with little cuts: a law says how long for whom, and nobody has ever obeyed it.',
  walks: ['gentry', 'performer', 'townsfolk'],
  channels: { main: { label: 'Leather', color: '#6a2430', kind: 'leather' }, sole: { label: 'Sole', color: '#3a2a20', kind: 'leather' }, trim: { label: 'Strap & edge', color: '#d2a94a', kind: 'leather' }, metal: { label: 'Buckle', color: '#c9b37a', kind: 'metal' }, ink: { ...INK, label: 'Cut work' } },
  build(c) {
    c.sides((side, sgn) => {
      const sh = shoe(c, side, sgn, POULAINE), bone = c.rigid(sh.footBone);
      upper(sh, 'main', 34);
      bootSole(sh, 'sole');
      welt(sh, 'sole', 0.0014);
      shaft(sh, 'main');
      bootCollar(sh, 'trim', 0.0021, 0.0004, 24);
      // one strap over the instep, its buckle to the outside
      const n = new Vector3(), end = 90 - sgn * 52;
      if (!(c.torn && sgn > 0)) { for (const w of [-0.0032, 0.0032]) seam(sh, 'trim', (f) => [sh.fz(0.044 + w), lerp(90 + sgn * 70, end, f) * DEG], 0.001, 0.0032, 12); const at = onUpper(sh, sh.fz(0.044), end * DEG, 0.004, new Vector3(), n); ball(c.m('metal'), facing(at, n, [0.0062, 0.0075, 0.0028]), bone, { rows: 4, cols: 9 }); }
      // the cuts: a row of leaves up either side of a line down the top
      seam(sh, 'ink', (f) => [lerp(sh.fz(0.075), 0.985, f), 90 * DEG], 0.0004, 0.0011, 14);
      for (let i = 0; i < 4; i++) for (const s of [1, -1]) { if (c.ragged && c.rand(i * 2 + (s > 0 ? 1 : 0)) < 0.3) continue; const z = 0.08 + i * 0.014; seam(sh, 'ink', (f) => [sh.fz(z + 0.011 * f), (90 + s * lerp(9, 27, f)) * DEG], 0.0002, 0.0019, 5); }
    });
  },
  covers: (c) => bootCovers(c, POULAINE),
});

registerPart({
  id: 'slashdoublet',
  slot: 'top',
  ...filed('renaissance europe'),
  label: 'Slashed doublet',
  about: 'A doublet cut to ribbons on purpose, so that the lining may be pulled out through every slit: great puffed sleeves in two colours, a square neck over a gathered shirt, a short skirt of tongues. The man who gets the pay of two may dress like four.',
  walks: ['guard', 'rogue', 'performer'],
  tags: ['outer', 'longsleeve', 'thicksleeves'],
  channels: { main: { label: 'First colour', color: '#b8342a', kind: 'felt' }, second: { label: 'Second colour', color: '#d8a838', kind: 'felt' }, slash: { label: 'Lining', color: '#f0e6cf' }, shirt: { label: 'Shirt', color: '#f4eee0' }, trim: { label: 'Bands', color: '#26222a' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer - 0.001, fit: Fit = () => O, hem = t.m('belt', 0.004);
    // a square neck in front, a little lower than the shirt under it
    const neck = (th: number) => t.m('neckBase', -0.016 - 0.058 * smoothstep(0.3, 0.55, near(th, FRONT, 1.0)) - 0.02 * smoothstep(0.3, 0.6, near(th, BACK, 1.0)));
    c.loft('shirt', t, { from: (th) => neck(th) - 0.03 / L, to: t.m('neckBase', 0.012), rows: 9, cols: 72, lipEnd: 0.003, tear: false, offset: (k, th) => lerp(O - 0.0035, 0.0075, k) + 0.0016 * Math.sin(th * 34) });
    piping(c, 'trim', t, (f) => [t.m('neckBase', 0.011), f * TAU], 0.0095, 0.0028, 40, 5);
    bodice(c, 'main', hem, neck, O, undefined, 30);
    piping(c, 'trim', t, (f) => [neck(f * TAU), f * TAU], O + 0.0008, 0.0042, 56, 5);
    bodyLines(c, 'ink', fit, hem + 0.016 / L, { front: 0.4 });
    // the slits: three rows down the breast and the back, the lining puffed out of each
    const puff = (at: number, th: number, half: number, w: number) => c.loft('slash', t, { from: at - half, to: at + half, theta: [th - w, th + w], steps: 6, cols: 5, tear: false, offset: (k, x) => O - 0.0025 + 0.0066 * Math.pow(Math.max(0, Math.sin(Math.PI * k) * Math.cos(((x - th) / w) * (Math.PI / 2))), 0.5) });
    for (const mid of [FRONT, BACK]) for (const s of [1, -1]) for (let r = 0; r < 3; r++) for (let i = 0; i < 3; i++) {
      const a = mid + s * (0.2 + 0.26 * i), y = t.m('chest', 0.0 - 0.067 * r + (mid === FRONT ? -0.02 : 0.01));
      if (c.ragged && c.rand(r * 7 + i + (s > 0 ? 40 : 0) + (mid === FRONT ? 90 : 0)) < 0.18) { strokes(c, 'ink', t, O + 0.0006, [[y - 0.022 / L, y + 0.022 / L, a, a]], { width: 0.0022 }); continue; }
      puff(y, a, 0.024 / L, 0.045);
    }
    // the skirt of tongues, one of one colour, one of the other
    const N = 12;
    for (let i = 0; i < N; i++) { if (c.ragged && (i === 4 || (c.torn && i % 4 === 1))) continue; const a = ((i + 0.5) / N) * TAU; skirt(c, i % 2 ? 'main' : 'second', { top: t.sOf(hem) + 0.006, hem: c.d.hipY - 0.02, offset: O - 0.002 + 0.0012 * (i % 2), flare: 0.1, stiff: 0.3, rows: 5, cols: 6, clear: 0.042, blend: [0.09, -0.02], theta: [a - (TAU / N) * 0.54, a + (TAU / N) * 0.54], hemFn: (th) => -0.018 * Math.pow(Math.abs((th - a) / ((TAU / N) * 0.54)), 2) } as SkirtOpts); }
    band(c, 'trim', t, hem - 0.004 / L, hem + 0.014 / L, O + 0.0006, 0.0034);
    // the sleeves: a great puff to the elbow, a lesser one below it, close at the wrist; one arm in each colour
    const wrist = arm.m('wrist', -0.008), sl = fitted(c, O - 0.004, { tight: 0.0035, slack: 0.004, folds: 0.003 });
    fittedSleeves(c, 'main', wrist, sl, { neck });
    const balloons: [number, number, number, number][] = [[arm.m('shoulder', 0.012), arm.m('elbow', -0.04), 0.036, 9], [arm.m('elbow', -0.03), arm.m('elbow', 0.1), 0.019, 7]];
    c.sides((side, sgn) => {
      const tube = c.tube('arm', side), ch = sgn > 0 ? 'main' : 'second', other = sgn > 0 ? 'second' : 'main';
      balloons.forEach(([a0, a1, big, n], b) => {
        const swell = (k: number) => 0.003 + big * Math.pow(Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, k)))), 0.62) * (c.torn && sgn < 0 ? 0.6 : 1), w = (TAU / n) * 0.36;
        c.loft('slash', tube, { from: a0, to: a1, steps: 10, cols: n * 4, tear: false, offset: (k, th, tt) => sl(th, tt) + swell(k) + 0.0022 * Math.sin(k * 40 + th * 3) * Math.sin(Math.PI * k) });
        for (let i = 0; i < n; i++) { if (c.ragged && c.rand(i + b * 11 + (sgn > 0 ? 50 : 0)) < 0.16) continue; const a = ((i + 0.5) / n) * TAU; c.loft(i % 2 && b === 0 ? other : ch, tube, { from: a0 - 0.003 / AL, to: a1 + 0.003 / AL, theta: [a - w, a + w], steps: 10, cols: 4, tear: false, offset: (k, th, tt) => sl(th, tt) + swell(k) - 0.002 + (0.0072 + 0.05 * big) * Math.pow(Math.max(0, Math.cos(((th - a) / w) * (Math.PI / 2))), 0.45) * (0.35 + 0.65 * Math.sin(Math.PI * k)) }); }
        band(c, 'trim', tube, a1 - 0.006 / AL, a1 + 0.011 / AL, sl(0, a1) + 0.0025, 0.004);
      });
      if (c.ragged && sgn < 0) return;
      band(c, 'trim', tube, wrist - 0.02 / AL, wrist + 0.003 / AL, sl(0, wrist) - 0.001, 0.0042);
      c.loft('shirt', tube, { from: wrist - 0.004 / AL, to: wrist + 0.022 / AL, steps: 3, cols: 36, lipEnd: 0.003, offset: (k, th) => 0.006 + 0.011 * k + 0.0035 * k * Math.cos(th * 9) });
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('belt', 0.004), c.t.torso.m('collar', -0.06)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'slashhose',
  slot: 'bottom',
  ...filed('renaissance europe'),
  label: 'Slashed hose',
  about: 'Hose of two kinds on one man: one leg paned in broad strips to the knee with the lining bagging out between them, the other cut across in rows of slits, both gartered with a bow and running on in stripes to the foot. It was asked once whether this was allowed. It was, for them.',
  walks: ['guard', 'rogue', 'performer'],
  tags: ['trousers', 'full'],
  channels: { main: { label: 'First colour', color: '#d8a838', kind: 'felt' }, second: { label: 'Second colour', color: '#b8342a', kind: 'felt' }, slash: { label: 'Lining', color: '#f0e6cf' }, band: { label: 'Garters & band', color: '#26222a' }, ink: INK },
  build(c) {
    const B = LAYER.bottom + 0.001, leg = c.t.legL, L = leg.length, top = seat(c, 'main', B), knee = leg.m('knee', -0.045), a0 = leg.m('hip', 0.05), H = LAYER.under + 0.0024, low = (c.wears('boots')?.id ?? 'sandals') !== 'sandals' ? leg.m('ankle', 0.01) : leg.m('ankle', -0.034), t = c.t.torso;
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side), k = (y: number) => Math.min(1, Math.max(0, (y - 0) / knee)), swell = (y: number) => 0.021 * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(k(y), 0.85))), 0.6);
      if (sgn > 0) {
        // paned: strips of cloth from the hip to the garter, the lining bagging between them
        c.loft('slash', tube, { from: 0, to: knee, steps: 16, cols: 44, tear: false, offset: (_f, th, y) => B + swell(y) + 0.003 * Math.sin(th * 5 + y * 60) * Math.sin(Math.PI * k(y)) });
        const n = 9; for (let i = 0; i < n; i++) { if (c.ragged && c.rand(i + 3) < (c.torn ? 0.35 : 0.15)) continue; const a = ((i + 0.5) / n) * TAU, w = (TAU / n) * 0.36; c.loft(i % 2 ? 'main' : 'second', tube, { from: a0 * 0.4, to: knee + 0.002 / L, theta: [a - w, a + w], steps: 16, cols: 4, tear: false, offset: (_f, th, y) => B + swell(y) - 0.002 + 0.0078 * Math.pow(Math.max(0, Math.cos(((th - a) / w) * (Math.PI / 2))), 0.45) }); }
      } else {
        // slit: rows of cuts all the way round, a tuft of lining in each
        c.loft('second', tube, { from: 0, to: knee, steps: 18, cols: 40, offset: (_f, _th, y) => B + swell(y) * 0.7 });
        for (let r = 0; r < 5; r++) for (let i = 0; i < 7; i++) { if (c.ragged && c.rand(r * 7 + i) < 0.16) continue; const y = lerp(a0, knee - 0.045 / L, r / 4), a = ((i + (r % 2) * 0.5) / 7) * TAU, w = 0.2; c.loft('slash', tube, { from: y - 0.01 / L, to: y + 0.01 / L, theta: [a - w, a + w], steps: 4, cols: 7, tear: false, offset: (f, th, yy) => B + swell(yy) * 0.7 - 0.0015 + 0.0062 * Math.pow(Math.max(0, Math.sin(Math.PI * f) * Math.cos(((th - a) / w) * (Math.PI / 2))), 0.5) }); }
      }
      // the garter and its bow, and the stripes that run down to the foot
      band(c, 'band', tube, knee - 0.006 / L, knee + 0.018 / L, B + 0.001, 0.0036);
      if (!(c.torn && sgn < 0)) { const q = on(tube, knee + 0.006 / L, sgn > 0 ? 0.35 : Math.PI - 0.35, B + 0.006), s = skinAt(tube, knee), side3 = new Vector3().crossVectors(Y, q.n).normalize(); ball(c.m('band'), facing(q.p, q.n, [0.0085, 0.0075, 0.006]), s, { rows: 4, cols: 8 }); for (const e of [1, -1]) { sweep(c.m('band'), [q.p, q.p.clone().addScaledVector(side3, e * 0.026).add(new Vector3(0, 0.012, 0)), q.p.clone().addScaledVector(side3, e * 0.03).add(new Vector3(0, -0.006, 0)), q.p], 0.0042, s, { cols: 5 }); sweep(c.m('band'), [q.p, q.p.clone().addScaledVector(side3, e * 0.012).add(new Vector3(0, -0.03, 0)), q.p.clone().addScaledVector(side3, e * 0.02).add(new Vector3(0, -0.055, 0))], (): [number, number] => [0.0075, 0.0018], s, { cols: 5, caps: true, up: side3 }); } }
      c.loft(sgn > 0 ? 'main' : 'second', tube, { from: knee, to: low, rows: 24, cols: 26, offset: H, lipEnd: 0.002 });
      const other = sgn > 0 ? 'second' : 'slash'; for (let i = 0; i < 6; i++) ridge(c, other, tube, knee + 0.018 / L, low - 0.004 / L, ((i + 0.5) / 6) * TAU, 0.2, () => H + 0.0006, 0.0009, 24);
      strokes(c, 'ink', tube, H + 0.0012, [[leg.m('calf', -0.05), leg.m('calf', 0.05), BACK - 0.5, BACK - 0.32], [leg.m('calf', -0.03), leg.m('calf', 0.06), BACK + 0.5, BACK + 0.36]], { width: 0.0015 });
    });
    c.loft('second', t, { from: 0.0, to: top - 0.03, theta: [FRONT, BACK], rows: 24, cols: 14, tear: false, offset: () => B + 0.0008 });
    strokes(c, 'ink', t, B + 0.0014, [[top - 0.04, top * 0.3, FRONT, FRONT], [top - 0.04, top * 0.3, BACK, BACK]], { taper: false, width: 0.0018 });
    band(c, 'band', t, top - 0.034, top + 0.002, B, 0.0036);
  },
  covers: (c) => { const leg = c.t.legL, end = ((c.wears('boots')?.id ?? 'sandals') !== 'sandals' ? leg.m('ankle', 0.01) : leg.m('ankle', -0.034)) - 0.012 / leg.length; return [seatCover(c, c.t.torso.m('belt', 0.035)), { tube: 'legL', from: 0, to: end }, { tube: 'legR', from: 0, to: end }]; },
});

registerPart({
  id: 'fallingband',
  slot: 'neck',
  ...filed('renaissance sail europe'),
  label: 'Falling collar',
  about: 'A broad flat collar of white linen that falls from the throat out over the shoulders in two square corners, plain on a preacher and edged with lace on anybody who listens to one only on Sundays, tied with two little tassels.',
  walks: ['learned', 'gentry', 'townsfolk', 'guard', 'labourer', 'performer'],
  channels: { main: { label: 'Linen', color: '#f6f1e4' }, lace: { label: 'Lace', color: '#e6dcc6' }, tie: { label: 'Ties', color: '#efe7d4' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, y = yokeOn(c, 0.0075), GAP = 0.05;
    // square corners in front, straight across behind
    const low = (th: number) => t.m('neckBase', -0.064 - 0.034 * smoothstep(0.35, 0.8, near(th, FRONT, 1.15)) - 0.012 * near(th, BACK, 1.1) + 0.012 * near(th, 0, 0.6) + 0.012 * near(th, Math.PI, 0.6) + (c.torn ? 0.034 * near(th, FRONT + 0.6, 0.35) : 0));
    const arc: [number, number] = [FRONT + GAP, FRONT + TAU - GAP], out = (th: number, tt: number, e: number, p: Vector3) => void y.at(tt, th, e, p);
    c.loft('main', t, { from: low, to: t.m('neckBase', 0.022), theta: arc, rows: 11, cols: 60, lipStart: 0.0035, lipEnd: 0.003, tear: false, warp: (p, f, th, tt) => { if (f < 0.72) out(th, tt, 0.0025 * Math.sin(Math.PI * f), p); }, offset: (f, th, tt) => lerp(y.gap, 0.0105, smoothstep(0.62, 0.95, f)) + napeAt(c, th, t.sOf(tt)) });
    if (!c.ragged) { const n = 22; c.loft('lace', t, { from: (th) => low(th) - (0.006 + 0.0062 * Math.abs(Math.cos((th * n) / 2))) / L, to: (th) => low(th) + 0.007 / L, theta: arc, rows: 3, cols: n * 5, tear: false, warp: (p, _f, th, tt) => out(th, tt, 0.0012, p) }); }
    for (const s of [1, -1]) piping(c, 'ink', t, (f) => [lerp(low(FRONT + s * 0.09) + 0.006 / L, t.m('neckBase', -0.012), f), FRONT + s * (GAP + 0.024)], (th, tt) => { const p = new Vector3(); y.at(tt, th, 0.0012, p); const q = new Vector3(), n = new Vector3(); t.surf(tt, th, q, n); return p.sub(q).dot(n); }, 0.0009, 8, 3);
    // the ties
    const at = y.at(t.m('neckBase', -0.004), FRONT, 0.006, new Vector3()), ch = c.rigid('Chest');
    if (c.torn) return;
    ball(c.m('tie'), facing(at, Z, [0.0068, 0.006, 0.005]), ch, { rows: 4, cols: 8 });
    for (const s of [1, -1]) { const e = y.at(t.m('neckBase', -0.066 - 0.008 * s), FRONT + s * 0.05, 0.005, new Vector3()); sweep(c.m('tie'), [at, at.clone().lerp(e, 0.5).add(new Vector3(s * 0.003, 0, 0.003)), e], 0.0017, ch, { cols: 5 }); ball(c.m('tie'), facing(e, Z, [0.0052, 0.0052, 0.0048]), ch, { rows: 4, cols: 7 }); sweep(c.m('tie'), [e, e.clone().add(new Vector3(0, -0.022, 0))], (f) => 0.0032 + 0.003 * f, ch, { cols: 7, caps: true }); }
  },
});

registerPart({
  id: 'capotain',
  slot: 'hat',
  ...filed('renaissance sail europe'),
  label: 'Tall-crowned hat',
  about: 'A black felt hat with a tall crown cut off flat and a stiff brim, a plain ribbon round it and a square buckle in front: put on by all the world for thirty years, and kept by those who thought feathers a sin.',
  walks: ['townsfolk', 'learned', 'gentry', 'labourer', 'traveller', 'guard'],
  channels: { main: { label: 'Felt', color: '#23211f', kind: 'felt' }, band: { label: 'Band', color: '#4a4038' }, buckle: { label: 'Buckle', color: '#c9b37a', kind: 'metal' } },
  hat: { hair: 'tuck' },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), GAP = gapOf(c, lineOf(c)), m = bandFrame(c, lineOf(c), GAP, { tilt: -4 }), H = 0.168;
    const worn = (p: Vector3) => { const k = p.y / H; if (c.ragged) { p.x += 0.1 * k * k; p.y -= 0.018 * k * near(Math.atan2(p.z, p.x), 2.2, 1.1); } if (c.torn) p.z -= 0.22 * k * k; };
    brim(c, m, { r1: 1.72, y: (r) => 0.004 + 0.004 * (r - 1), n: 7, sweat: 'band', warp: (p, a) => { const k = Math.max(0, Math.hypot(p.x, p.z) - 1) / 0.72; p.y += (0.012 * Math.cos(2 * a) + (c.ragged ? 0.012 * Math.sin(a * 5) : 0)) * -k * k; } });
    lathe(c.m('main'), [[1.03, 0.004], [0.985, 0.045], [0.92, 0.09], [0.845, 0.135], [0.795, 0.16], [0.75, H], [0.4, H + 0.001], [0, H - 0.002]], m, hd, { cols: 34, warp: worn });
    lathe(c.m('band'), [[1.036, 0.004], [1.046, 0.008], [1.0, 0.044], [0.98, 0.045]], m, hd, { cols: 34, warp: worn });
    if (c.torn) return;
    const P = (x: number, y: number) => new Vector3(x, y, Math.sqrt(1.045 ** 2 - x * x) + 0.02 - 0.9 * (y - 0.008) * 1.0).applyMatrix4(m), w = 0.21, a = 0.004, b = 0.047;
    sweep(c.m('buckle'), [P(-w, a), P(w, a), P(w, b), P(-w, b), P(-w, a)].flatMap((p, i, l) => (i < 4 ? [p, p.clone().lerp(l[i + 1], 0.5), p.clone().lerp(l[i + 1], 0.96)] : [p])), 0.0032 * hs, hd, { cols: 5 });
    sweep(c.m('buckle'), [P(-w, 0.0255), P(0.02, 0.0255), P(w * 0.8, 0.0255)], 0.0022 * hs, hd, { cols: 5, caps: true });
  },
});

registerPart({
  id: 'farthingale',
  slot: 'top',
  ...filed('renaissance europe'),
  label: 'Hoop-skirt gown',
  about: 'A stiff gown over a cone of cane hoops: a flat bodice that runs down to a point, sleeves with a roll at the shoulder, the skirt split in front over a panel of figured silk that nobody was meant to think was only a panel. One does not sit in it so much as settle.',
  walks: ['gentry', 'performer'],
  frame: 'feminine',
  tags: ['skirted', 'longsleeve', 'thicksleeves'],
  channels: { main: { label: 'Gown', color: '#2e4a3c', kind: 'felt' }, panel: { label: 'Panel & sleeves', color: '#d9c48e' }, trim: { label: 'Gold braid', color: '#c99a3a', kind: 'metal' }, shirt: { label: 'Partlet', color: '#f4eee0' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.top + 0.0014, waist = t.m('waist', -0.022), fit: Fit = () => O;
    underBriefs(c, 'main');
    // a square neck, filled in with fine linen up to the throat
    const neck = (th: number) => t.m('neckBase', -0.03 - 0.042 * smoothstep(0.3, 0.55, near(th, FRONT, 1.05)) - 0.02 * near(th, BACK, 1.0));
    c.loft('shirt', t, { from: (th) => neck(th) - 0.02 / L, to: t.m('neckBase', 0.03), theta: [FRONT + 0.04, FRONT + TAU - 0.04], rows: 9, cols: 60, lipEnd: 0.003, tear: false, offset: (k, th) => lerp(O - 0.002, 0.007, k) + 0.0012 * Math.sin(th * 30) });
    bodice(c, 'main', waist, neck, O, undefined, 28);
    piping(c, 'trim', t, (f) => [neck(f * TAU), f * TAU], O + 0.001, 0.0036, 56, 5);
    // the stomacher: a stiff wedge of the panel's silk, its point lying over the skirt
    const half = (tt: number) => lerp(0.1, 0.5, smoothstep(waist - 0.02 / L, t.m('chest', 0.03), tt));
    c.loft('panel', t, { from: waist - 0.0 / L, to: (th) => neck(th) - 0.002 / L, theta: [-1, 1], rows: 18, cols: 12, tear: false, offset: () => O + 0.0034, warp: (p, _k, u, tt) => { const q = on(t, tt, FRONT + (u as number) * half(tt), O + 0.0034 + 0.0012 * (1 - u * u)); p.copy(q.p); } });
    for (const s of [1, -1]) piping(c, 'trim', t, (f) => { const tt = lerp(waist, neck(FRONT + s * 0.45) - 0.002 / L, f); return [tt, FRONT + s * half(tt)]; }, O + 0.0042, 0.0034, 16, 5);
    if (!c.torn) for (let i = 0; i < 4; i++) { const tt = lerp(waist + 0.04 / L, t.m('chest', 0.0), i / 3), q = on(t, tt, FRONT, O + 0.0062); if (!(c.ragged && i === 1)) for (const e of [1, -1]) sweep(c.m('trim'), [q.p, q.p.clone().add(new Vector3(e * 0.014, 0.006, 0)), q.p.clone().add(new Vector3(e * 0.016, -0.005, 0)), q.p], 0.0024, skinAt(t, tt), { cols: 5 }); }
    bustLines(c, 'ink', fit, { under: false });
    torsoStrokes(c, 'ink', () => O + 0.0005, [[waist + 0.01 / L, t.m('chest', 0.01), 0.2, 0.42]], { taper: false }, BACK);
    // the cone: straight from the hips to the floor, on its hoops
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.torn ? 0.18 : 0.02, offset: O + 0.005, flare: 0.9, bloom: 0.03, stiff: 0.42, pleats: 0, cols: 60, rows: 20, clear: 0.05, hemFn: c.ragged ? (th) => -0.03 * Math.abs(Math.sin(th * 4)) : undefined };
    skirt(c, 'panel', { ...shape, theta: [FRONT - 0.42, FRONT + 0.42], cols: 14 });
    skirt(c, 'main', { ...shape, theta: [FRONT + 0.3, FRONT + TAU - 0.3], extra: 0.004, lip: 0.004 });
    for (const s of [1, -1]) skirt(c, 'trim', { ...shape, theta: s > 0 ? [FRONT + 0.29, FRONT + 0.36] : [FRONT + TAU - 0.36, FRONT + TAU - 0.29], extra: 0.0062, lip: 0, cols: 2 });
    if (!c.ragged) { skirt(c, 'trim', { ...shape, theta: [FRONT + 0.3, FRONT + TAU - 0.3], range: [0.955, 0.985], extra: 0.0062, lip: 0 }); }
    skirtLines(c, 'ink', { ...shape, extra: 0.004 }, spread(FRONT + 0.75, FRONT + TAU - 0.75, 9), [0.03, 0.55], 0.0055);
    // a figure in the panel: lozenges, the bigger the further down
    skirt(c, 'trim', { ...shape, unseen: true, sewn: (at) => { for (let i = 0; i < 7; i++) { if (c.ragged && c.rand(i) < 0.3) continue; const m = at(FRONT, 0.09 + i * 0.13, 0.0028), r = 0.017 + 0.0024 * i; ball(c.m('trim'), facing(m.p, m.n, [r, r * 1.6, 0.003]), m.s, { rows: 3, cols: 4 }); if (i > 1) for (const s of [1, -1]) { const q = at(FRONT + s * (0.15 + 0.012 * i), 0.025 + i * 0.13, 0.0028); ball(c.m('trim'), facing(q.p, q.n, [r * 0.55, r * 0.85, 0.003]), q.s, { rows: 3, cols: 4 }); } } } });
    // the roll at the waist that holds it all out
    c.loft('main', t, { from: waist - 0.042 / L, to: waist + 0.002 / L, theta: [FRONT + 0.34, FRONT + TAU - 0.34], rows: 7, cols: 40, tear: false, offset: (k, th) => O + 0.008 + 0.017 * Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.7) * smoothstep(0.34, 0.9, Math.abs(((th - FRONT + Math.PI) % TAU) - Math.PI)) });
    // the sleeves in the panel's silk, under a roll at the shoulder
    const wrist = arm.m('wrist', -0.006), sl = fitted(c, O, { tight: 0.003, slack: 0.008, folds: 0.003 });
    fittedSleeves(c, 'panel', wrist, sl, { ink: 'ink', neck, halves: { L: 'main', R: 'main' } });
    c.sides((side) => {
      const tube = c.tube('arm', side), a0 = arm.m('shoulder', -0.012), a1 = arm.m('shoulder', 0.052);
      c.loft('main', tube, { from: a0, to: a1, theta: [-62 * DEG, 242 * DEG], steps: 7, cols: 30, tear: false, offset: (k, th, tt) => sl(th, tt) + 0.0022 + 0.019 * Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.6) * smoothstep(-62 * DEG, 0, th) * smoothstep(242 * DEG, 180 * DEG, th) });
      for (let i = 0; i < 6; i++) { if (c.ragged && i % 3 === 1) continue; const a = lerp(-0.35, Math.PI + 0.35, i / 5); piping(c, 'trim', tube, (f) => [lerp(a0 + 0.004 / AL, a1 - 0.004 / AL, f), a], (th, tt) => { const k = (tt - a0) / (a1 - a0); return sl(th, tt) + 0.0032 + 0.019 * Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.6) * smoothstep(-62 * DEG, 0, th) * smoothstep(242 * DEG, 180 * DEG, th); }, 0.0032, 9, 5); }
      if (c.ragged) return;
      for (let r = 0; r < 4; r++) { const tt = lerp(arm.m('bicep', 0.02), arm.m('wrist', -0.06), r / 3); piping(c, 'trim', tube, (f) => [tt, f * TAU], (th, y) => sl(th, y) + 0.0008, 0.0021, 24, 4); }
      c.loft('shirt', tube, { from: wrist - 0.004 / AL, to: wrist + 0.024 / AL, steps: 3, cols: 36, lipEnd: 0.003, offset: (k, th) => 0.006 + 0.012 * k + 0.004 * k * Math.cos(th * 9) });
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.022), c.t.torso.m('collar', -0.06)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'ridertabard',
  slot: 'harness',
  ...filed('renaissance sail europe'),
  label: 'Rider\'s tabard',
  about: 'A short loose coat of four panels, before, behind and one over each arm, open at the sides so that sword and reins stay free, a great plain cross sewn on every one of them and silver braid round every edge: the company is known by it before anyone in it can be made out.',
  walks: ['guard', 'gentry'],
  channels: { main: { label: 'Cloth', color: '#28508a', kind: 'felt' }, cross: { label: 'Cross', color: '#f2ecdc', kind: 'felt' }, trim: { label: 'Braid', color: '#cfd2d6', kind: 'metal' }, ink: INK },
  build(c) {
    const d = c.d, t = c.t.torso, L = t.length, y = yokeOn(c, 0.0065), low = t.tOf(d.hipY + 0.05), top = t.m('neckBase', -0.012), HALF = 0.92, over = new Vector3();
    // front and back hang from the shoulders, clear of whatever is worn under them
    const full = topEase(c), ease = (tt: number, th = FRONT) => 0.006 * smoothstep(t.m('chest'), low, tt) + 1.1 * full(th, tt), wave = (th: number, tt: number) => 0.0045 * Math.sin(th * 7) * smoothstep(t.m('waist', 0.1), low, tt), put = (p: Vector3, th: number, tt: number, e: number) => void y.at(tt, th, e + ease(tt, th) + wave(th, tt), p);
    const upTo = (th: number, mid: number) => lerp(t.m('chest', 0.05), top, smoothstep(HALF + 0.02, HALF - 0.3, Math.abs(th - mid)));
    for (const mid of [FRONT, BACK]) {
      c.loft('main', t, { from: low, to: (th) => upTo(th, mid), theta: [mid - HALF, mid + HALF], rows: 26, cols: 26, lipStart: 0.004, lipEnd: 0.003, warp: (p, _k, th, tt) => put(p, th, tt, 0) });
      for (const s of [1, -1]) c.loft('trim', t, { from: low, to: (th) => upTo(th, mid), theta: [mid + s * HALF - 0.04, mid + s * HALF + 0.0], rows: 26, cols: 2, tear: false, warp: (p, _k, th, tt) => put(p, th, tt, 0.0018) });
      const arms: [number, number, number, number][] = [[t.m('waist', -0.02), t.m('chest', 0.045), -0.085, 0.085], [t.m('chest', -0.07), t.m('chest', -0.028), -0.34, 0.34]];
      if (!(c.torn && mid === BACK)) for (const [a, b, u, v] of arms) c.loft('cross', t, { from: a, to: b, theta: [mid + u, mid + v], rows: 14, cols: 8, tear: false, warp: (p, _k, th, tt) => put(p, th, tt, 0.0024 + (u < -0.2 ? 0.0004 : 0)) });
      // the ends of the arms split like a lily's leaves
      if (!c.ragged) for (const [a, th] of [[t.m('chest', 0.045), mid], [t.m('waist', -0.02), mid], [t.m('chest', -0.049), mid - 0.34], [t.m('chest', -0.049), mid + 0.34]]) { const p = y.at(a, th, ease(a, th) + 0.0026, new Vector3()), n = new Vector3(); t.surf(a, th, over, n); ball(c.m('cross'), facing(p, n, [0.0195, 0.0195, 0.0026]), skinAt(t, a), { rows: 4, cols: 12 }); }
      const sk: SkirtOpts = { top: t.sOf(low) + 0.012, hem: d.hipY - (c.torn ? 0.05 : 0.13), offset: y.gap + 0.006 + 1.1 * full(mid, low), flare: 0.12, pleats: 4, pleatDepth: 0.008, rows: 10, cols: 24, clear: 0.04, stiff: 0.2, theta: [mid - HALF, mid + HALF], lip: 0.004, hemFn: c.ragged ? (th) => 0.02 * Math.sin(th * 9) : undefined };
      if (c.skirts.length === 0 && !c.has('top', 'skirted')) { skirt(c, 'main', sk); if (!c.ragged) skirt(c, 'trim', { ...sk, range: [0.86, 0.95], extra: 0.002, lip: 0 }); for (const s of [1, -1]) skirt(c, 'trim', { ...sk, theta: s > 0 ? [mid + HALF - 0.04, mid + HALF] : [mid - HALF, mid - HALF + 0.04], extra: 0.002, lip: 0, cols: 2 }); }
    }
    piping(c, 'trim', t, (f) => [top, f * TAU], y.gap + 0.0012, 0.0042, 44, 5);
    // a panel over each arm, to the elbow
    const arm = c.t.armL, AL = arm.length, g = y.gap + 0.007 + (c.has('top', 'ease') ? 0.012 : 0);
    c.sides((side, sgn) => {
      if (c.torn && sgn < 0) return;
      const tube = c.tube('arm', side), end = arm.m('elbow', 0.0), mid = 90 * DEG, W = 1.32, o = (k: number, th: number) => g + 0.018 * k + 0.003 * Math.sin(th * 5) * k;
      c.loft('main', tube, { from: arm.m('shoulder', -0.036), to: end, theta: [mid - W, mid + W], rows: 14, cols: 20, lipEnd: 0.004, offset: o });
      c.loft('trim', tube, { from: end - 0.012 / AL, to: end + 0.001 / AL, theta: [mid - W, mid + W], rows: 2, cols: 20, tear: false, offset: (k, th) => o(lerp(0.94, 1, k), th) + 0.0018 });
      for (const s of [1, -1]) c.loft('trim', tube, { from: arm.m('shoulder', 0.02), to: end, theta: s > 0 ? [mid + W - 0.12, mid + W] : [mid - W, mid - W + 0.12], rows: 12, cols: 2, tear: false, offset: (k, th) => o(lerp(0.24, 1, k), th) + 0.0018 });
      for (const [a, b, u] of [[arm.m('bicep', -0.045), arm.m('bicep', 0.06), 0.15], [arm.m('bicep', -0.008), arm.m('bicep', 0.022), 0.5]] as const) c.loft('cross', tube, { from: a, to: b, theta: [mid - u, mid + u], rows: 8, cols: 8, tear: false, offset: (_k, th, tt) => o((tt - arm.m('shoulder', -0.036)) / (end - arm.m('shoulder', -0.036)), th) + 0.0024 });
    });
    strokes(c, 'ink', t, (th, tt) => { const p = new Vector3(), q = new Vector3(), n = new Vector3(); y.at(tt, th, ease(tt, th) + wave(th, tt) + 0.0006, p); t.surf(tt, th, q, n); return p.sub(q).dot(n); }, [[t.m('waist', 0.0), low + 0.01 / L, FRONT - 0.5, FRONT - 0.56], [t.m('waist', -0.01), low + 0.006 / L, FRONT + 0.52, FRONT + 0.6], [t.m('waist', 0.02), low + 0.01 / L, BACK - 0.45, BACK - 0.5], [t.m('waist', 0.0), low + 0.008 / L, BACK + 0.5, BACK + 0.56]], { width: 0.002 });
  },
});

export const ESTATES_PRESETS: Record<string, FlexoidConfig> = {
  // has read the whole of the contract, and will read it again to you
  Cityfather: {
    features: 'heavy', build: 'heavy', age: 'adult',
    body: { height: 1.74, belly: 1 },
    colors: { skin: '#dcab8b', hair: '#6a5140', eyes: '#5a6a5c', mouth: '#a5675a' },
    face: { mouth: 'neutral' },
    parts: { hair: 'bowl', hat: 'chaperon', top: 'houppelande', bottom: { id: 'hose', colors: { left: '#2b2a33', right: '#2b2a33' } }, boots: 'poulaines', neck: 'chain' },
  },
  // cannot go through a door without thinking about it
  Conelady: {
    features: 'fine', build: 'slight', age: 'adult', frame: 'feminine',
    body: { height: 1.66 },
    colors: { skin: '#efc9b0', hair: '#b98a4a', eyes: '#5d7f92', mouth: '#b06a62' },
    face: { brows: 'thin', mouth: 'smile' },
    parts: { hair: 'chignon', hat: 'hennin', top: 'cotehardie', bottom: 'briefs', boots: 'poulaines', neck: 'necklace' },
  },
  // walks slowly, since the whole town is watching the hem
  Prelate: {
    features: 'long', build: 'average', age: 'elder',
    body: { height: 1.75 },
    colors: { skin: '#e2b79a', hair: '#cfcac0', eyes: '#66757f', mouth: '#a0685c' },
    face: { mouth: 'neutral' },
    parts: { hair: 'tonsure', hat: 'mitre', top: { id: 'robe', colors: { main: '#f0ead9' } }, bottom: 'briefs', cape: 'cope', boots: 'lowshoes', gloves: { id: 'work', colors: { main: '#8e2430' } } },
  },
  // buys his bread at the far end of the market, where they pretend not to know
  Headsman: {
    features: 'broad', build: 'heroic', age: 'adult',
    body: { height: 1.84, shoulders: 1.1 },
    colors: { skin: '#c99878', hair: '#2f241d', eyes: '#4a4033', mouth: '#8d5a4c' },
    face: { mouth: 'neutral' },
    parts: { hair: 'buzz', hat: 'executionerhood', top: { id: 'vest', colors: { main: '#3a2a22' } }, bottom: { id: 'trousers', colors: { main: '#2a2622' } }, boots: 'tall', arms: 'bracer', belt: 'heavy' },
  },
  // is paid double, and spends it on the sleeves
  Doublepay: {
    features: 'square', build: 'athletic', age: 'adult',
    body: { height: 1.8, shoulders: 1.06 },
    colors: { skin: '#d7a582', hair: '#8a5a32', eyes: '#5f7a4e', mouth: '#a0604f' },
    face: { brows: 'thick', mouth: 'smile' },
    parts: { hair: 'short', beard: 'full', hat: { id: 'feathered', colors: { main: '#26222a', feather: '#d8a838' } }, top: 'slashdoublet', bottom: 'slashhose', boots: 'lowshoes', belt: 'swordbelt', hip: 'scabbard' },
  },
  // fills a corridor from one wall to the other, and knows it
  Hoopmistress: {
    features: 'hawk', build: 'average', age: 'adult', frame: 'feminine',
    body: { height: 1.67 },
    colors: { skin: '#f0d0ba', hair: '#a4552e', eyes: '#6a7a5a', mouth: '#a85f55' },
    face: { brows: 'thin', mouth: 'neutral' },
    parts: { hair: 'crownbraid', top: 'farthingale', bottom: 'briefs', neck: 'ruff', boots: 'flats', ears: 'drop' },
  },
  // has a sermon for this, too
  Plainpreacher: {
    features: 'long', build: 'slight', age: 'adult',
    body: { height: 1.79 },
    colors: { skin: '#e0b698', hair: '#4a3a2d', eyes: '#56636c', mouth: '#9a6457' },
    face: { mouth: 'neutral' },
    parts: { hair: 'bob', hat: 'capotain', top: { id: 'doublet', colors: { main: '#26242a', slash: '#3a3a40', trim: '#1a191d', buttons: '#6a6660' } }, neck: 'fallingband', bottom: { id: 'breeches', colors: { main: '#26242a', stocking: '#3a3a40' } }, boots: 'buckled' },
  },
  // will be late for the duel, on account of the other duel
  Horseguard: {
    features: 'heart', build: 'athletic', age: 'adult',
    body: { height: 1.78 },
    colors: { skin: '#dfae8c', hair: '#3a281d', eyes: '#4f6a86', mouth: '#a5645a' },
    face: { brows: 'thick', mouth: 'smile' },
    parts: { hair: 'long', beard: 'goatee', hat: { id: 'capotain', colors: { main: '#3a332c' } }, top: { id: 'openshirt', variant: 'tucked', colors: { main: '#efe6d2' } }, harness: 'ridertabard', neck: 'fallingband', bottom: { id: 'breeches', colors: { main: '#28508a' } }, boots: 'buckettops', gloves: 'gauntlets', belt: 'swordbelt', hip: 'scabbard' },
  },
};
