import { Vector3 } from 'three';
import { BoneName, Skin } from '../core/bones';
import { sweep } from '../core/builder';
import { clamp, DEG, lerp, smoothstep, TAU } from '../core/math';
import { ball, facing, lathe, sheet, xf } from '../core/prims';
import type { FlexoidConfig } from '../config';
import * as B from './boots';
import { jewel, lobes, ONE_EAR } from './ears';
import { on } from './gear';
import { cuff, digit, gloveCovers, handScale } from './gloves';
import { comb, fromFront, HAIR_BAND, hairline, hairPart, near as hnear, onHead, plait, tailSkin, tiedScalp, tune, wornOver } from './hair';
import { dome, gapOf, lineOf } from './hats';
import { registerPart } from './types';
import { BACK, FRONT, INK, LAYER, skinAt, spread } from './util';
import { filed } from './worlds';

/**
 * How a head is done and what is on it where that says whose child one is, whose warrior, whose subject; and those who are
 * made otherwise: three fingers and a thumb, a heel that stands half-way up the leg, and what has grown on people since.
 */

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0);

/** Where the lock grows: over the right ear. */
const LOCK = 186 * DEG;
hairPart(
  'sidelock',
  'Lock of childhood',
  // (nothing grows but over the right ear, and that patch is drawn with the lock)
  () => ({ line: () => 0.997, top: () => 0.9972, thick: () => -0.004, inner: 1, fringe: 0, cols: 96, bare: 178 }),
  (c) => {
    // the head shaved but for one patch over the right ear: that is combed down to a clasp, plaited, and curls at its end
    const hs = c.d.hs, t0 = Math.min(0.74, (c.hatLine ?? 1) - 0.08), th0 = LOCK, tie: [number, number] = [0.56, th0]; if (c.hoodUp) return;
    const wide = (th: number) => Math.sqrt(Math.max(0, 1 - ((th - LOCK) / 0.5) ** 2)); c.loft('main', c.t.head, { from: (th) => t0 - 0.03 - 0.135 * wide(th), to: (th) => t0 - 0.03 + 0.12 * wide(th), theta: [LOCK - 0.47, LOCK + 0.47], rows: 11, cols: 16, tear: false, offset: (k) => 0.0045 * Math.sqrt(Math.sin(Math.PI * Math.min(1, Math.max(0, k)))) });
    const q = onHead(c, tie[0], tie[1], 0.013), r = 0.0165 * hs * (0.5 + 0.5 * tune(c, 'volume')), a = q.p, long = 0.17 * hs * tune(c, 'length'), out = new Vector3(q.n.x, 0, q.n.z).normalize(), yS = c.d.shoulderY + 0.035, pts = [a.clone().add(new Vector3(0, 0.006, 0)), a.clone().addScaledVector(out, 0.012 * hs).add(new Vector3(0, -0.022 * hs, 0))];
    const yE = Math.max(yS + 0.02, a.y - long); for (let i = 1; i <= 5; i++) pts.push(new Vector3(a.x + out.x * (0.014 + 0.006 * Math.sin((i / 5) * Math.PI)) * hs, lerp(a.y - 0.022 * hs, yE, i / 5), a.z + 0.004 * hs * i * 0.6));
    const e = pts[pts.length - 1]; for (const [dx, dy, dz] of [[0.0, -0.012, 0.012], [0, -0.006, 0.026], [0, 0.008, 0.026]] as const) pts.push(e.clone().add(new Vector3(dx, dy * hs, dz * hs)));
    plait(c, pts, r, new Vector3(0, 0, 1), () => c.rigid('Head'), false); const k = facing(pts[1].clone().add(new Vector3(0, 0.004 * hs, 0)), Y, [r * 1.16, r * 1.16, 0.0075 * hs]); ball(c.m('band'), k, c.rigid('Head'), { rows: 6, cols: 14 });
  },
  { ...HAIR_BAND, band: { label: 'Clasp', color: '#d9b04a', kind: 'metal' } },
  undefined,
  { ...filed('ancient nile'), about: 'A shaved head with one lock left on the right side, held in a gold clasp and plaited to a curl on the shoulder: worn by every child on the river until the day it is cut, and by a few priests who still count as somebody\'s son.', walks: ['townsfolk', 'gentry', 'learned'] },
);

hairPart(
  'queue',
  'Queue',
  (c) => ({ ...tiedScalp(c), line: hairline(c, { front: 0.93, temple: 0.865, burn: 0.6, ear: 0.6, behind: 0.37, nape: 0.24 }) }),
  (c, s) => {
    // the front shaved up to the crown, the rest combed straight back to the nape, and a plait to the belt
    const hs = c.d.hs, d = c.d, torso = c.t.torso, tie: [number, number] = [Math.min(0.4, (c.hatLine ?? 1) - 0.2), BACK]; comb(c, s, spread(-1, 1, 30).map((u): [number, number] => { const th = FRONT + u * Math.PI * 0.985; return [s.line(th) + 0.012, th]; }), tie, 0.005); if (c.hoodUp) return;
    const { p } = onHead(c, tie[0], BACK, 0.012), r = 0.0165 * hs * (0.5 + 0.5 * tune(c, 'volume')), yEnd = Math.max(d.hipY + 0.02, p.y - (p.y - d.hipY - 0.1) * tune(c, 'length')), pts = [p.clone().add(new Vector3(0, 0.004, 0.01 * hs)), p.clone().add(new Vector3(0, -0.012 * hs, -0.01 * hs))], q = new Vector3(), n = new Vector3(); let z = pts[1].z; const y0 = pts[1].y;
    for (let i = 1; i <= 10; i++) { const y = lerp(y0, yEnd, i / 10); if (y < d.shoulderY + 0.03) { torso.surf(torso.tOf(y), BACK, q, n); z = Math.min(z, q.z - wornOver(c) - r * 0.6); } pts.push(new Vector3(0.004 * hs * Math.sin(i * 1.1), y, z)); }
    plait(c, pts, r, X, tailSkin(c, pts[1]), false); const e = pts[pts.length - 1]; lathe(c.m('band'), [[0, -0.045], [0.011, -0.045], [0.0085, -0.01], [0.0065, 0.0], [0.007, 0.012], [0, 0.014]], xf([e.x, e.y - 0.006, e.z]), tailSkin(c, pts[1])(e), { cols: 9 });
  },
  { ...HAIR_BAND, band: { label: 'Cord & tassel', color: '#1f1d22', kind: 'braid' } },
  undefined,
  { ...filed('sail-machine eastasia'), about: 'The front of the head shaved to the crown and all the rest in one plait down the back to the belt, with a black silk cord braided into its end: the law for two and a half centuries, and then, from one winter to the next, something one was laughed at for.', walks: ['townsfolk', 'labourer', 'gentry', 'learned', 'guard', 'rogue', 'performer'] },
);

registerPart({
  id: 'beasthelm',
  slot: 'hat',
  ...filed('ancient medieval americas | fantasy'),
  label: 'Beast helmet',
  about: 'A helmet of wood and quilting made as the head of a great cat, spotted, its jaws wide open and the warrior\'s own face looking out between the teeth; or as that of an eagle, the hooked beak over the brow, in rows of feathers. It is given for prisoners taken, four of them.',
  walks: ['guard', 'performer'],
  tags: ['rigid'],
  channels: { main: { label: 'Hide or feathers', color: '#d9a54a', kind: 'fur' }, dark: { label: 'Spots & quills', color: '#2a1d18', kind: 'felt' }, pale: { label: 'Muzzle or beak', color: '#efe3c4', kind: 'plastic' }, red: { label: 'Mouth & crest', color: '#a8322a', kind: 'felt' }, tooth: { label: 'Teeth & eyes', color: '#f4efe0', kind: 'plastic' }, green: { label: 'Plumes', color: '#2f8a5a', kind: 'felt' } },
  variants: { eagle: { label: 'The eagle' } },
  hat: { hair: 'hide', line: 0.72, hidesEars: true },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), line = lineOf(c), g = gapOf(c, line - 0.03) + 0.01, bird = c.variant === 'eagle', edge = (th: number) => lerp(0.06, line - 0.02, Math.pow(hnear(th, FRONT, 1.42), 0.42)); dome(c, 'main', edge, (k, th) => g + 0.004 * hs * (1 - k) + 0.0016 * hs * Math.sin(th * 12 + k * 20), undefined, 60, 26);
    const at = onHead(c, line + 0.05, FRONT, g), O = at.p, P = (x: number, y: number, z: number) => new Vector3(O.x + x * hs, O.y + y * hs, O.z + z * hs), blob = (ch: string, p: Vector3, n: Vector3, r: [number, number, number], o: Parameters<typeof ball>[3] = {}, spin = 0) => ball(c.m(ch), facing(p, n.normalize(), [r[0] * hs, r[1] * hs, r[2] * hs], spin), hd, { rows: 9, cols: 16, ...o });
    if (!bird) {
      // the upper jaw out over the brow, the nose, its teeth; the lower jaw under the chin
      blob('main', P(0, 0.028, -0.01), new Vector3(0, 0.25, 1), [0.072, 0.045, 0.062]); blob('pale', P(0, 0.004, 0.046), new Vector3(0, 0.1, 1), [0.052, 0.029, 0.048]); blob('dark', P(0, 0.024, 0.086), new Vector3(0, 0.6, 1), [0.018, 0.011, 0.011]); for (const s of [1, -1]) { blob('main', P(s * 0.036, 0.058, 0.0), new Vector3(s * 0.5, 0.4, 1), [0.023, 0.016, 0.019]); blob('tooth', P(s * 0.041, 0.047, 0.028), new Vector3(s * 0.62, 0.22, 1), [0.0145, 0.0125, 0.008]); blob('dark', P(s * 0.0425, 0.0465, 0.0345), new Vector3(s * 0.62, 0.22, 1), [0.0055, 0.0085, 0.0045]); }
      sheet(c.m('red'), 12, 6, (u, v, q) => { const a = lerp(-1.25, 1.25, u), r = lerp(0.03, 1, v); q.copy(P(0.05 * Math.sin(a) * r, -0.018 - 0.004 * r, 0.036 + (Math.cos(a) * 0.05 - 0.05) * r)); }, () => hd, new Vector3(0, -1, 0)); for (const s of [1, -1]) for (const [x, z, l, w] of [[0.026, 0.08, 0.034, 0.0068], [0.0085, 0.089, 0.012, 0.0042], [0.041, 0.056, 0.014, 0.0052], [0.047, 0.03, 0.0125, 0.005], [0.05, 0.006, 0.0105, 0.005]] as const) { if (c.torn && s > 0 && x > 0.04) continue; const a = P(s * x, -0.012, z); sweep(c.m('tooth'), [a, a.clone().add(new Vector3(0, -l * 0.6 * hs, 0.002 * hs)), a.clone().add(new Vector3(0, -l * hs, -0.004 * hs))], (f) => w * hs * (1 - 0.88 * f), hd, { cols: 7, caps: true }); }
      const J = spread(-1.5, 1.5, 22).map((a) => { const w = onHead(c, 0.12 - 0.09 * Math.cos(a), FRONT + a, 0.018); return w.p.clone().add(new Vector3(0, -0.006 * hs - 0.012 * hs * Math.cos(a), 0.022 * hs * Math.max(0, Math.cos(a)))); }); sweep(c.m('main'), J, (): [number, number] => [0.0145 * hs, 0.012 * hs], hd, { cols: 9, caps: true }); for (let i = 4; i < 18; i++) { const l = i === 7 || i === 14 ? 0.024 : 0.011, a = J[i].clone().add(new Vector3(0, 0.008 * hs, 0.003 * hs)); if (!(c.ragged && i === 10)) sweep(c.m('tooth'), [a, a.clone().add(new Vector3(0, l * hs, 0))], (f) => 0.0052 * hs * (1 - 0.86 * f), hd, { cols: 6, caps: true }); }
      for (const s of [1, -1]) { const e = onHead(c, 0.84, FRONT + s * 1.05, g + 0.004), n = e.n.clone().multiplyScalar(0.6).add(new Vector3(0, 0.75, 0.15)).normalize(); blob('main', e.p.clone().addScaledVector(n, 0.012 * hs), new Vector3(s * 0.25, 0.1, 1), [0.027, 0.033, 0.013]); blob('red', e.p.clone().addScaledVector(n, 0.014 * hs).add(new Vector3(0, 0, 0.0085 * hs)), new Vector3(s * 0.25, 0.1, 1), [0.016, 0.021, 0.006]); }
      // spots: broken rings, dense on the crown
      for (let i = 0; i < 46; i++) { const f = (i + 0.5) / 46, tt = lerp(0.97, 0.2, Math.pow(f, 0.8)), th = i * 2.399, a = fromFront(th); if (tt < edge(th) + 0.05 || (a < 48 && tt < line + 0.17)) continue; const q = onHead(c, tt, th, g + 0.0062 * hs), r = 0.0085 + 0.003 * Math.sin(i * 1.7), u = new Vector3().crossVectors(Y, q.n).normalize(), w = new Vector3().crossVectors(q.n, u); for (let k = 0; k < 3; k++) { const b = (k / 3) * TAU + i; blob('dark', q.p.clone().addScaledVector(u, r * hs * Math.cos(b)).addScaledVector(w, r * hs * Math.sin(b)), q.n.clone(), [0.0056, 0.0044, 0.0018], { rows: 4, cols: 7 }, b); } }
    } else {
      // the beak: hooked, the upper half over the brow; eyes; rows of feathers from the crown down
      sweep(c.m('pale'), [P(0, 0.04, -0.012), P(0, 0.043, 0.035), P(0, 0.03, 0.078), P(0, 0.004, 0.103), P(0, -0.026, 0.099)], (f): [number, number] => [lerp(0.034, 0.004, Math.pow(f, 0.8)) * hs, lerp(0.031, 0.005, Math.pow(f, 0.9)) * hs], hd, { cols: 12, caps: true, up: Y }); sweep(c.m('dark'), [P(0.029, 0.022, 0.0), P(0.025, 0.02, 0.045), P(0.0, 0.009, 0.0785)], 0.0024 * hs, hd, { cols: 5 }); sweep(c.m('dark'), [P(-0.029, 0.022, 0.0), P(-0.025, 0.02, 0.045), P(0.0, 0.009, 0.0785)], 0.0024 * hs, hd, { cols: 5 });
      for (const s of [1, -1]) { blob('dark', P(s * 0.052, 0.05, -0.006), new Vector3(s * 0.85, 0.15, 0.6), [0.021, 0.0185, 0.009]); blob('tooth', P(s * 0.0555, 0.05, 0.0), new Vector3(s * 0.85, 0.15, 0.6), [0.0155, 0.0135, 0.0085]); blob('dark', P(s * 0.0605, 0.0495, 0.0045), new Vector3(s * 0.85, 0.15, 0.6), [0.0068, 0.0076, 0.005]); sweep(c.m('main'), [P(s * 0.026, 0.066, 0.012), P(s * 0.05, 0.071, 0.004), P(s * 0.072, 0.063, -0.022)], 0.0088 * hs, hd, { cols: 7, caps: true }); const J = spread(0, 1, 9).map((f) => { const w = onHead(c, lerp(0.34, 0.05, f), FRONT + s * lerp(1.32, 0.12, Math.pow(f, 1.4)), 0.016); return w.p.clone().add(new Vector3(0, -0.012 * hs * f, 0.012 * hs * f)); }); sweep(c.m('pale'), J, (f): [number, number] => [0.0125 * hs * (1 - 0.4 * f), 0.008 * hs], hd, { cols: 8, caps: true }); }
      for (let row = 0; row < 7; row++) { const n = 13 + (row % 2); for (let i = 0; i < n; i++) { const th = BACK + ((i / (n - 1)) * 2 - 1) * 2.35, tt = lerp(0.95, 0.16, row / 6); if (tt - 0.06 < edge(th) - 0.04 || (c.ragged && c.rand(row * 20 + i) < 0.12)) continue; const a = onHead(c, Math.min(0.985, tt + 0.03), th, g + 0.0085 * hs), b = onHead(c, tt - 0.075, th, g + 0.0125 * hs), m = a.p.clone().lerp(b.p, 0.5).addScaledVector(a.n, 0.003 * hs); sweep(c.m((row + i) % 3 ? 'main' : 'dark'), [a.p, m, b.p], (f): [number, number] => [0.0145 * hs * Math.sin(Math.PI * (0.22 + 0.7 * f)) ** 0.7, 0.0026 * hs], hd, { cols: 6, caps: true, up: a.n }); } }
    }
    // plumes from the crown, back and up
    const n = c.torn ? 3 : 7; for (let i = 0; i < n; i++) { const x = (i / 6) * 2 - 1, r = onHead(c, 0.93, BACK + x * 0.75, g + 0.004), d = new Vector3(x * 0.55, 1, -0.55 - 0.1 * (1 - x * x)).normalize(), L = (0.24 - 0.05 * x * x) * hs, p0 = r.p, p1 = p0.clone().addScaledVector(d, L * 0.55), p2 = p0.clone().addScaledVector(d, L).add(new Vector3(x * 0.03 * hs, -0.03 * hs, -0.075 * hs)); sweep(c.m('green'), [p0, p1, p2], (f): [number, number] => [0.025 * hs * Math.sin(Math.PI * (0.12 + 0.84 * f)) ** 0.7, 0.0032 * hs], hd, { cols: 6, caps: true, up: new Vector3(0, 0.4, 1) }); } sweep(c.m('red'), spread(-1, 1, 11).map((x) => { const r = onHead(c, 0.9, BACK + x * 0.85, g + 0.007); return r.p; }), 0.0088 * hs, hd, { cols: 7, caps: true });
  },
});

registerPart({
  id: 'earspools',
  slot: 'ears',
  ...filed('ancient medieval americas'),
  label: 'Ear spools',
  tags: ['jewel'],
  about: 'Two discs of polished green stone as big as an eye, each on a tube through a lobe that has been stretched for it since childhood, a gold bead in the middle and a rim of gold: one hears a little worse and is listened to a great deal better.',
  channels: { main: { label: 'Rim & bead', color: '#d9b04a', kind: 'metal' }, stone: { label: 'Stone', color: '#3f8f6c', kind: 'plastic' } },
  variants: ONE_EAR,
  walks: ['gentry', 'learned', 'guard'],
  build(c) {
    const hd = c.rigid('Head');
    for (const e of lobes(c)) {
      const s = e.U, R = 0.0168 * s, C = e.front.clone().addScaledVector(e.up, -0.006 * s), n = e.out.clone().add(new Vector3(0, 0, 0.45)).normalize(), T = facing(C.clone().addScaledVector(n, 0.003 * s), n, 1).multiply(xf([0, 0, 0], [90 * DEG, 0, 0]));
      jewel(c.m('stone'), 2 * R, () => lathe(c.m('stone'), [[0, -0.012 * s], [0.0085 * s, -0.012 * s], [0.0078 * s, -0.003 * s], [R * 0.93, 0], [R * 0.95, 0.003 * s], [0.0075 * s, 0.0046 * s], [0, 0.003 * s]], T, hd, { cols: 18 }), [3, 4], [0, 3, 6, 9, 12, 15]);
      jewel(c.m('main'), 2 * R, () => lathe(c.m('main'), [[R * 0.9, 0.0002 * s], [R * 1.04, 0.0006 * s], [R * 1.04, 0.0034 * s], [R * 0.88, 0.0042 * s]], T, hd, { cols: 18 }), [1, 2], [0, 3, 6, 9, 12, 15]); if (!c.torn) jewel(c.m('main'), 0.009 * s, () => ball(c.m('main'), facing(C.clone().addScaledVector(n, 0.0082 * s), n, [0.0045 * s, 0.0045 * s, 0.003 * s]), hd, { rows: 4, cols: 9 }), [2], [0, 3, 6]);
    }
  },
});

const PATTEN: B.BootSpec = { off: 0.006, top: 0.012, sole: 0.052, margin: 0.004, toe: 'round', throat: 0.03, shaftOff: () => LAYER.boot + 0.003, crisp: 0.3 };
registerPart({
  id: 'pattens',
  slot: 'boots',
  ...filed('medieval-steam europe'),
  label: 'Pattens',
  about: 'A plain leather shoe strapped to a wooden sole that stands on an iron ring, four centimetres over the mud: one hears the maid come across the yard, and may not wear them in church.',
  walks: ['townsfolk', 'labourer', 'gentry'],
  channels: { main: { label: 'Shoe', color: '#3a2a22', kind: 'leather' }, wood: { label: 'Wooden sole', color: '#b08a5a', kind: 'plastic' }, strap: { label: 'Straps', color: '#6b4a2f', kind: 'leather' }, iron: { label: 'Iron ring', color: '#565c62', kind: 'metal' }, ink: INK },
  build(c) {
    c.sides((side, sgn) => {
      const sh = B.shoe(c, side, sgn, PATTEN), hb = c.rigid(sh.footBone), k = sh.ft, X0 = c.d.hipX * sgn; B.upper(sh, 'main', 26); B.shaft(sh, 'main'); B.collar(sh, 'main', 0.0026); B.sole(sh, 'wood', [0.62, 1]);
      // the ring on the ground, and what it is held by
      const ring = (a: number): Vector3 => new Vector3(X0 + 0.043 * k * Math.cos(a), 0.0055, (0.04 + 0.088 * Math.sin(a)) * k); sweep(c.m('iron'), spread(0, TAU, 33).slice(0, 32).map(ring), (): [number, number] => [0.0055, 0.0055], hb, { cols: 6, closed: true }); for (const a of [40, 140, 220, 320]) { if (c.torn && a === 220) continue; const p = ring(a * DEG); sweep(c.m('iron'), [p, new Vector3(lerp(p.x, X0, 0.28), 0.0215, p.z), new Vector3(lerp(p.x, X0, 0.36), 0.036, p.z)], (): [number, number] => [0.0068, 0.0038], hb, { cols: 6, caps: true }); }
      const foot = c.tube('foot', side), p = new Vector3(), n = new Vector3(); for (const z of c.ragged && sgn > 0 ? [0.095] : [0.03, 0.095]) { const pts = spread(-14, 194, 15).map((a) => { foot.surf(sh.fz(z), a * DEG, p, n); return p.clone().addScaledVector(n, PATTEN.off + 0.0035); }); B.strap(c.m('strap'), pts, hb, 0.0115 * k, 0.0022, new Vector3(0, 0, 1)); } foot.surf(sh.fz(0.095), 62 * DEG, p, n); ball(c.m('iron'), facing(p.clone().addScaledVector(n, PATTEN.off + 0.0065), n, [0.0085, 0.0085, 0.0022]), hb, { rows: 3, cols: 8 });
    });
  },
  covers: (c) => B.bootCovers(c, PATTEN),
});

// ------------------------------------------------------------------------------------------------ made otherwise

registerPart({
  id: 'growths',
  slot: 'marks',
  ...filed('wasteland | horror scifi'),
  label: 'Growths',
  about: 'What the rain did: a cluster of lumps on one side of the neck and up behind the jaw, knobs along the brow and one forearm, the skin over them tight and a little too pink, two of them with something horny in the middle. It does not hurt. One stops counting.',
  walks: ['rogue', 'traveller', 'labourer', 'guard', 'townsfolk', 'performer', 'learned', 'gentry'],
  channels: { main: { label: 'Skin', color: '@skin', kind: 'skin' }, sore: { label: 'Tight skin', color: '#c26a5a', kind: 'skin' }, horn: { label: 'Horn', color: '#8f7a5a', kind: 'plastic' } },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), t = c.t.torso, bump = (p: Vector3, n: Vector3, r: number, sk: Skin, sore = false, horn = false) => { ball(c.m('main'), facing(p.clone().addScaledVector(n, -r * 0.25), n, [r, r * 0.94, r * 0.86]), sk, { rows: 9, cols: 14, warp: (q) => q.multiplyScalar(1 + 0.05 * Math.sin(q.x * 7 + q.y * 5)) }); if (sore) ball(c.m('sore'), facing(p.clone().addScaledVector(n, r * 0.4), n, [r * 0.64, r * 0.58, r * 0.32]), sk, { rows: 5, cols: 12 }); if (horn) { const a = p.clone().addScaledVector(n, r * 0.5), u = new Vector3(0, 0.6, 0.2); sweep(c.m('horn'), [a, a.clone().addScaledVector(n, r * 0.6), a.clone().addScaledVector(n, r * 1.05).addScaledVector(u, r * 0.5)], (f) => r * 0.34 * (1 - 0.86 * f), sk, { cols: 7, caps: true }); } };
    const H = (tt: number, th: number, r: number, sore = false, horn = false) => { const q = onHead(c, tt, th, 0); bump(q.p, q.n, r * hs, hd, sore, horn); }; H(0.17, FRONT + 1.08, 0.028, true); H(0.06, FRONT + 1.32, 0.034, true); H(0.25, FRONT + 1.44, 0.024); H(0.33, FRONT + 1.02, 0.0135); H(0.02, FRONT + 0.92, 0.02); H(0.64, FRONT + 0.5, 0.0165, false, true); H(0.68, FRONT + 0.2, 0.0125); H(0.6, FRONT + 0.84, 0.019, true); H(0.36, FRONT - 0.92, 0.0125);
    const N = (tt: number, th: number, r: number, sore = false) => { const q = on(t, tt, th, 0.0); bump(q.p, q.n, r, skinAt(t, tt), sore); }; N(t.m('neckMid', -0.012), FRONT + 0.95, 0.026, true); N(t.m('neckMid', 0.012), FRONT + 1.55, 0.025); N(t.m('neckBase', 0.012), FRONT + 1.3, 0.031, true); if (!c.has('top')) { N(t.m('collar', -0.01), FRONT + 1.1, 0.029, true); N(t.m('chest', 0.05), FRONT + 0.95, 0.02); N(t.m('shoulder', -0.02), BACK - 0.7, 0.036, true); N(t.m('chest', 0.02), BACK - 0.45, 0.025); }
    const tube = c.t.armL, sleeve = c.has('top', 'sleeves') || c.has('top', 'thicksleeves'); if (!sleeve) for (const [y, a, r, s, h] of [[0.03, 60, 0.016, true, false], [0.06, 110, 0.012, false, false], [0.085, 75, 0.0185, true, true], [0.115, 125, 0.0105, false, false], [0.135, 60, 0.012, true, false]] as const) { const tt = tube.m('elbow', y), q = on(tube, tt, a * DEG, 0); bump(q.p, q.n, r, skinAt(tube, tt), s, h); }
  },
});

registerPart({
  id: 'fourfingers',
  slot: 'gloves',
  ...filed('scifi | fantasy horror'),
  label: 'Hands of three fingers and a thumb',
  about: 'The hands of somebody whose people count in eights: a broad palm, three long thick fingers with round ends and a thumb to match, all of their own skin, a little darker at the tips. They hold what anybody\'s hands hold, and shake them politely.',
  walks: ['learned', 'guard', 'labourer', 'traveller', 'rogue', 'gentry', 'townsfolk', 'performer'],
  tags: ['skin'],
  channels: { main: { label: 'Skin', color: '@skin', kind: 'skin' }, pad: { label: 'Fingertips', color: '#6a4a58', kind: 'skin' } },
  build(c) {
    const hs = handScale(c); c.sides((side, sgn) => {
      c.loft('main', c.tube('hand', side), { from: 0, to: 1, rows: 24, offset: (_k, th, t) => 0.0016 + 0.002 * smoothstep(0.3, 0.8, t) * Math.abs(Math.cos(th)) }); cuff(c, 'main', side, 0.026, (k) => 0.0006 + 0.001 * k, 0.001, 0.0016);
      const finger = (name: 'Index' | 'Middle' | 'Ring' | 'Thumb', dz: number, fat: number, long: number) => { const dg = digit(c, name, sgn), O = dg.on(0, 0, 0).addScaledVector(dg.nrm, -dg.radius(0) * 1.04).add(new Vector3(0, 0, dz * hs)), total = dg.total * long, r0 = dg.r0 * fat, n = 22, at = (f: number) => lerp(-0.022 * hs, total, f), dir = dg.dir; const pts = spread(0, 1, n).map((f) => O.clone().addScaledVector(dir, at(f))), R = (f: number) => { const s = at(f), joint = (l: number) => 0.07 * Math.exp(-(((s - l) / (0.006 * hs)) ** 2)), tip = total - r0, end = s > tip ? Math.sqrt(Math.max(0.0004, 1 - ((s - tip) / r0) ** 2)) : 1; return r0 * (1.06 - 0.12 * clamp(s / total, 0, 1) + joint(dg.len[0] * long) + joint((dg.len[0] + dg.len[1]) * long) + 0.12 * smoothstep(total * 0.72, total * 0.86, s)) * end; }; const sk = (p: Vector3) => dg.skin(p.clone().sub(O).dot(dir) / long); sweep(c.m('main'), pts, (f): [number, number] => [R(f), R(f) * 0.95], sk, { cols: 14, caps: true }); const T = O.clone().addScaledVector(dir, total - r0 * 0.82).addScaledVector(dg.nrm, r0 * 0.12); ball(c.m('pad'), facing(T, dir, [r0 * 1.06, r0 * 1.04, r0 * 0.98]), sk(T), { rows: 8, cols: 14, warp: (q) => { if (q.z < 0) q.z *= 0.35; } }); };
      finger('Index', 0.0045, 1.42, 1.06); finger('Middle', -0.0035, 1.5, 1.05); finger('Ring', -0.0125, 1.44, 1.05); finger('Thumb', 0, 1.24, 1.08);
    });
  },
  covers: (c) => gloveCovers(c, 0),
});

registerPart({
  id: 'digilegs',
  slot: 'boots',
  ...filed('scifi | fantasy horror'),
  label: 'Legs that stand on their toes',
  about: 'The lower legs of somebody whose heel is half-way to the knee: a calf that slants back to a high bent hock, a long shank forward and down from it, and three broad toes with claws that take all the weight. Stairs are no trouble; shoes are.',
  walks: ['guard', 'traveller', 'labourer', 'rogue', 'townsfolk', 'performer', 'learned', 'gentry'],
  tags: ['bare'],
  channels: { main: { label: 'Skin', color: '@skin', kind: 'skin' }, plate: { label: 'Scutes', color: '#5a4a52', kind: 'skin' }, claw: { label: 'Claws', color: '#2a2422', kind: 'plastic' } },
  build(c) {
    const leg = c.t.legL, k = c.d.footLen / 0.272, lift = c.d.legL; c.sides((side, sgn) => {
      const S = sgn > 0 ? 'Left' : 'Right', tube = c.tube('leg', side), low = c.rigid(`${S}LowerLeg` as BoneName), foot = c.rigid(`${S}Foot` as BoneName), toe = c.rigid(`${S}Toes` as BoneName), X0 = c.d.hipX * sgn, tA = leg.m('knee', 0.035), f0 = on(tube, tA, FRONT, 0), b0 = on(tube, tA, BACK, 0), s0 = on(tube, tA, 0, 0), s1 = on(tube, tA, Math.PI, 0), A = f0.p.clone().add(b0.p).multiplyScalar(0.5), rz = f0.p.distanceTo(b0.p) / 2, rx = s0.p.distanceTo(s1.p) / 2, H = new Vector3(X0, 0.062 + lift * 0.52, -0.112 * k), P = new Vector3(X0, 0.036 * k, 0.05 * k);
      // the calf, slanting back; its muscle behind; down to the hock
      const w = (y: number): Skin => { const a = smoothstep(H.y - 0.035, H.y - 0.13, y), out = new Float32Array(low.length); for (let i = 0; i < out.length; i++) out[i] = lerp(low[i], foot[i], a); return out; }, thigh = c.rigid(`${S}UpperLeg` as BoneName), wk = (p: Vector3): Skin => { const a = smoothstep(c.d.ankleY + lift - 0.012, c.d.ankleY + lift + 0.03, p.y), q = w(p.y), out = new Float32Array(q.length); for (let i = 0; i < out.length; i++) out[i] = lerp(q[i], thigh[i], a); return out; };
      const C = [A.clone().add(new Vector3(0, 0.03, 0.0)), A.clone(), A.clone().lerp(H, 0.32).add(new Vector3(0, 0, -0.008)), A.clone().lerp(H, 0.66).add(new Vector3(0, 0, -0.006)), H.clone().add(new Vector3(0, 0.02, 0.004)), H.clone().add(new Vector3(0, -0.012, 0.006))], rr = (f: number): [number, number] => { const m = Math.sin(Math.PI * clamp((f - 0.1) / 0.62, 0, 1)); const o = lerp(0.72, 1.035, smoothstep(0, 0.1, f)); return [lerp(rx * o, 0.0285 * k, smoothstep(0.22, 0.86, f)) + 0.007 * m, lerp(rz * o, 0.0315 * k, smoothstep(0.25, 0.86, f)) + 0.011 * m]; }; sweep(c.m('main'), C, rr, wk, { cols: 16, caps: true, up: X });
      // the hock, the shank, the foot
      ball(c.m('main'), xf([H.x, H.y, H.z - 0.004], [0.3, 0, 0], [0.0285 * k, 0.037 * k, 0.0345 * k]), low, { rows: 10, cols: 14 }); ball(c.m('plate'), xf([H.x, H.y + 0.004, H.z - 0.022 * k], [0.3, 0, 0], [0.019 * k, 0.029 * k, 0.0195 * k]), low, { rows: 8, cols: 12 }); sweep(c.m('main'), [H.clone().add(new Vector3(0, 0.008, 0)), H.clone().lerp(P, 0.35).add(new Vector3(0, 0.0, -0.004)), H.clone().lerp(P, 0.7), P.clone().add(new Vector3(0, 0.012, 0)), P.clone().add(new Vector3(0, 0, 0.02))], (f): [number, number] => [lerp(0.0265, 0.0375, smoothstep(0.35, 1, f)) * k, lerp(0.03, 0.03, f) * k], (p: Vector3) => w(p.y), { cols: 14, caps: true, up: X });
      for (let i = 0; i < (c.ragged ? 5 : 7); i++) { const f = 0.16 + i * 0.105, q = H.clone().lerp(P, f), d = P.clone().sub(H).normalize(), n = new Vector3(0, -d.z, d.y).multiplyScalar(-1).normalize(); if (n.z < 0) n.negate(); ball(c.m('plate'), facing(q.addScaledVector(n, 0.0245 * k), n, [lerp(0.019, 0.026, f) * k, 0.0145 * k, 0.0066 * k]), w(q.y), { rows: 5, cols: 12 }); }
      for (const [dx, yaw, len] of [[-0.027, -0.3, 0.098], [0.0, 0.0, 0.118], [0.027, 0.3, 0.098]] as const) { const d = new Vector3(Math.sin(yaw + sgn * 0.08), 0, Math.cos(yaw + sgn * 0.08)), a = P.clone().add(new Vector3(dx * k, -0.004 * k, 0.006 * k)), q = (f: number, y: number) => a.clone().addScaledVector(d, len * f * k).setY(y * k), sk = (p: Vector3): Skin => { const h = smoothstep(c.d.toesZ - 0.012, c.d.toesZ + 0.014, p.z), out = new Float32Array(low.length); for (let i = 0; i < out.length; i++) out[i] = lerp(foot[i], toe[i], h); return out; }; sweep(c.m('main'), [a, q(0.35, 0.031), q(0.68, 0.034), q(1, 0.0235)], (f): [number, number] => [(0.0215 - 0.003 * f) * k, Math.min(0.0225, 0.0235 - 0.001 * f) * k], sk, { cols: 12, caps: true, up: X }); sweep(c.m('claw'), [q(0.97, 0.032), q(1.22, 0.031), q(1.4, 0.006)], (f) => 0.0118 * k * (1 - 0.86 * f), toe, { cols: 8, caps: true }); ball(c.m('plate'), xf(q(0.62, 0.05).toArray() as [number, number, number], [0, yaw, 0], [0.0145 * k, 0.0062 * k, 0.026 * k]), toe, { rows: 5, cols: 10 }); }
      // a dewclaw inside
      const D = H.clone().lerp(P, 0.55).add(new Vector3(-sgn * 0.03 * k, 0, 0.006)); sweep(c.m('claw'), [D, D.clone().add(new Vector3(-sgn * 0.012 * k, -0.012 * k, 0.012 * k)), D.clone().add(new Vector3(-sgn * 0.01 * k, -0.034 * k, 0.018 * k))], (f) => 0.0075 * k * (1 - 0.85 * f), w(D.y), { cols: 7, caps: true });
    });
  },
  covers: (c) => { const from = c.t.legL.m('knee', 0.055); return [{ tube: 'footL', from: 0, to: 1 }, { tube: 'footR', from: 0, to: 1 }, { tube: 'legL', from, to: 1 }, { tube: 'legR', from, to: 1 }]; },
});

export const KINDRED_PRESETS: Record<string, FlexoidConfig> = {
  // carries the god's water, and has not spilled any this year
  Templechild: {
    features: 'fine', build: 'slight', age: 'child',
    colors: { skin: '#a9744a', hair: '#15100d', eyes: '#3a2616' },
    parts: { hair: 'sidelock', bottom: 'shendyt', boots: 'reedsandals', neck: 'usekh', arms: 'armlets' },
  },
  // four prisoners, and the fifth was a poet
  Jaguarwarrior: {
    features: 'broad', build: 'athletic', age: 'adult',
    colors: { skin: '#a5683f', hair: '#120d0a', eyes: '#2c1a10' },
    parts: { hair: 'long', hat: 'beasthelm', ears: 'earspools', top: { id: 'cottonarmour', colors: { main: '#d9a54a' } }, bottom: 'hipcloth', boots: 'cordsandals', arms: 'armlets' },
  },
  // takes nobody from behind; says so, too
  Eaglewarrior: {
    features: 'hawk', build: 'athletic', age: 'adult',
    colors: { skin: '#9a5f3a', hair: '#120d0a', eyes: '#2c1a10' },
    parts: { hair: 'long', hat: { id: 'beasthelm', variant: 'eagle', colors: { main: '#6a4a30', dark: '#2a1d18', pale: '#e0a83a' } }, ears: 'earspools', top: 'cottonarmour', bottom: 'hipcloth', boots: 'cordsandals', cape: 'knottedcape' },
  },
  // is heard before being seen, and hears first
  Yardmaid: {
    features: 'heart', build: 'average', age: 'adult', frame: 'feminine',
    colors: { skin: '#eebfa2', hair: '#a5693a', eyes: '#5a7a62' },
    parts: { hair: 'crownbraid', hat: 'kerchief', top: { id: 'kirtle', colors: { main: '#7a5a3a' } }, bottom: 'briefs', boots: 'pattens', harness: 'apron' },
  },
  // has the best leaf, and it is under the counter
  Teaporter: {
    features: 'lean', build: 'average', age: 'adult',
    colors: { skin: '#dba878', hair: '#17110e', eyes: '#2e1f14' },
    parts: { hair: 'queue', top: { id: 'knotjacket', colors: { main: '#3a4a6a' } }, bottom: 'trousers', boots: 'clothshoes' },
  },
  // drank from the river, before one knew
  Rainchild: {
    features: 'heavy', build: 'heavy', age: 'adult',
    body: { shoulders: 1.25 },
    colors: { skin: '#b99a72', hair: '#5a4a34', eyes: '#9a8a3a' },
    parts: { hair: 'balding', marks: 'growths', top: 'tank', bottom: 'cargo', boots: 'workboots', shoulders: 'tire', arms: 'wraps' },
  },
  // sixteen is a round number where they come from
  Eightcounter: {
    features: 'fine', build: 'slight', age: 'adult',
    colors: { skin: '#6f9aa0', hair: '#2a3a42', eyes: '#e0b23a', mouth: '#4a6a78' },
    parts: { hair: null, hat: 'fincrest', top: 'envoyrobe', bottom: 'briefs', gloves: 'fourfingers', boots: 'digilegs' },
  },
  // can hear the ship cool, and jump to the gantry
  Toewalker: {
    features: 'hawk', build: 'athletic', age: 'adult',
    colors: { skin: '#a5806a', hair: '#1c1614', eyes: '#d8c24a', mouth: '#6a4038' },
    parts: { hair: 'mohawk', top: 'mercrig', bottom: { id: 'shorts', colors: { main: '#2e3238' } }, gloves: 'fourfingers', boots: 'digilegs', back: 'tail' },
  },
};
