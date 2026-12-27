import { bigCat } from '../felids';
import { Vector3 } from 'three';
import type { Skin } from '../../core/bones';
import { addGrid, sweep } from '../../core/builder';
import { clamp, lerp } from '../../core/math';
import { ball, facing } from '../../core/prims';
import { carried } from '../clips/quadruped';
import { breastband, brush, CAT_CHANNELS, CAT_CLIPS, CAT_GAITS, CAT_SLIDERS, CatForm, catClip as cat, catFace, catFlesh, catFur, catParts, CATS, catSkeleton, catTags, combed, cuffs, draped, flick, formed, gem, headSpace, hoop, lame, layOf, over, rear, rimmed, ringAt, seat, studs, tailAt, tailBand, tailRing, tailRings, tigerStripes, topLine, withBlades } from '../felids';
import { stride } from '../gait';
import { curve, RingPoint } from '../kit';
import { edge, noise, Spot } from '../paint';
import { hold, wave } from '../pose';
import type { V3 } from '../skel';
import { AnimalClip, registerSpecies, Traits, WearDef } from '../types';
import { buckle } from '../wear';

const formOf = (t: Traits): CatForm => formed(t, { head: 1.36, muzzle: 0.94, dome: 1.06, cheek: 1.05, dish: 0.5, neck: 1.04, tail: [1.02, 1.25] });

/** The marks of its face, stroke by stroke, in the head's own units: over the brow, round the cheeks, behind the ears. Each on both sides, seen from in front, from above or from the side. */
const FACE: { line: V3[]; wide: number; seen: 0 | 2 }[] = [
  // a ladder up the middle of the brow, and what branches from it to the ears
  { line: [[0.002, 0.079, 0], [0.011, 0.0835, 0], [0.024, 0.081, 0]], wide: 0.0034, seen: 2 },
  { line: [[0.001, 0.0875, 0], [0.014, 0.092, 0], [0.032, 0.0885, 0]], wide: 0.0042, seen: 2 },
  { line: [[0, 0.0955, 0], [0.016, 0.0995, 0], [0.038, 0.0945, 0]], wide: 0.0044, seen: 2 },
  { line: [[0, 0.103, 0], [0.014, 0.1065, 0], [0.03, 0.105, 0]], wide: 0.004, seen: 2 },
  { line: [[0, 0.112, 0], [0, 0.094, 0], [0, 0.074, 0]], wide: 0.003, seen: 2 },
  { line: [[0.047, 0.094, 0], [0.056, 0.083, 0], [0.061, 0.07, 0]], wide: 0.0044, seen: 2 },
  // round the cheeks
  { line: [[0, 0.078, 0.085], [0, 0.058, 0.076], [0, 0.028, 0.079], [0, 0.004, 0.092]], wide: 0.0062, seen: 0 },
  { line: [[0, 0.09, 0.057], [0, 0.06, 0.046], [0, 0.02, 0.049], [0, -0.022, 0.066]], wide: 0.0078, seen: 0 },
  { line: [[0, 0.08, 0.026], [0, 0.044, 0.014], [0, 0.0, 0.02], [0, -0.036, 0.042]], wide: 0.0085, seen: 0 },
  { line: [[0, 0.036, 0.1], [0, 0.02, 0.095], [0, 0.002, 0.102]], wide: 0.0044, seen: 0 },
  { line: [[0, 0.032, 0.063], [0, 0.012, 0.062], [0, -0.01, 0.075]], wide: 0.0044, seen: 0 },
];

/** Where the coat is pale: under the body, inside the legs, the cheeks, the throat. */
function pale(p: Spot, wob: number): number {
  if (p.part === 'foreleg') return Math.max(edge(-p.nx * p.side + wob * 0.012, 0.3, 0.12), edge(p.s, 0.86, 0.1) * 0.6);
  if (p.part === 'hindleg') return Math.max(edge(-p.nx * p.side + wob * 0.012, 0.3, 0.12), edge(p.s, 0.8, 0.1) * 0.6);
  if (p.part === 'paw') return 0.7;
  if (p.part === 'tail') return 0.8 * p.under(-32, 14);
  return p.part === 'trunk' || p.part === 'neck' ? p.under(-28 + wob * 0.6, 9) : 0;
}
const CLIPS: Record<string, AnimalClip> = {
  Call: cat('Moan and roar', 'voice', 3.4, false, (p, t, _u, a) => {
    carried(p, a);
    // low over the ground it begins, a moan that rises with the head and breaks off
    const low = hold(t, 0, 0.5, 0.75, 1.5), k = hold(t, 0.55, 1.35, 1.95, 2.5), end = hold(t, 2.3, 2.5, 2.6, 2.95);
    p.y -= 0.08 * low;
    p.neck({ up: -24 * low + 12 * k, left: 8 * wave(t * 0.29) * k }).head({ up: -4 * low + 22 * k - 5 * end, tilt: 5 * k });
    p.jaw(14 * hold(t, 0.4, 0.7, 0.8, 1.2) + 40 * k + 13 * end + 1.8 * k * wave(t * 12));
    p.turn('Tongue', -16 * k);
    p.spine({ arch: -7 * low + 10 * k + 6 * end });
    p.z += 0.05 * k;
    p.shift('FR', { ahead: 0.08 * Math.max(low, k), out: 0.04 * Math.max(low, k) });
    p.ears({ back: 34 * k, out: 16 * k });
    p.blink(0.75 * k);
    p.tail({ up: 8 * k, sweep: 16 * k * wave(t * 0.5) });
  }, { marks: { call: 0.7 } }),
  Chuff: cat('Chuff at a friend', 'voice', 1.8, false, (p, t, _u, a) => {
    carried(p, a);
    // breath puffed through its nose with the mouth shut: small nods, eyes half shut
    const k = hold(t, 0, 0.3, 1.3, 1.75), puff = hold(t, 0.25, 0.4, 1.1, 1.3) * wave(t * 5.5);
    p.neck({ up: 7 * k + 3 * puff }).head({ up: 9 * k + 5 * puff, tilt: 7 * k });
    p.jaw(3 * Math.max(0, puff));
    p.spine({ arch: 2.5 * puff });
    p.ears({ back: 10 * k + 4 * puff });
    p.blink(0.72 * k);
    p.tail({ up: 26 * k, curl: 18 * k });
    flick(p, 18 * k * wave(t), 0);
  }),
  Box: cat('Rear up and box', 'fight', 3.2, false, (p, t, _u, a) => {
    carried(p, a);
    const c = hold(t, 0, 0.3, 0.36, 0.62), k = hold(t, 0.32, 0.85, 2.35, 2.9), land = hold(t, 2.65, 2.86, 2.9, 3.2), hit = (s: number): number => hold(t, s, s + 0.16, s + 0.2, s + 0.42), L = hit(0.95) + hit(1.75), R = hit(1.33) + hit(2.1);
    p.y -= 0.13 * c + 0.1 * land;
    rear(p, a, 58 * k + 5 * wave(t * 1.25) * k, 0.12 * k);
    p.z += 0.12 * (L + R) * k;
    p.leg('H', { ahead: 0.16 * k, out: 0.06 * k, tip: 12 * k + 8 * (L + R) * k });
    p.leg('F', { up: 1.25 * k, ahead: 0.2 * k, flat: 1 - k });
    p.shift('HL', { ahead: 0.12 * k });
    // one paw after the other, from the shoulder: the one that does not hit is drawn back to the chin
    for (const [id, h] of [['FL', L], ['FR', R]] as const) p.leg(id, { free: k, joints: [10 + 38 * h, 82 - 88 * h, 24 - 20 * h, 12 - 44 * h], splay: 16 - 14 * h });
    p.spine({ twist: 13 * (R - L) * k, left: 9 * (R - L) * k });
    p.neck({ up: -26 * k, left: -7 * (R - L) }).head({ up: -26 * k, tilt: 6 * (R - L) });
    p.jaw(26 * hold(t, 0.6, 0.9, 2.2, 2.6));
    p.ears({ back: 50 * k, out: 16 * k });
    p.tail({ up: 30 * k, sweep: 40 * k * wave(t * 1.2), wave: 6, at: t * 1.2 });
  }, { marks: { hit: 1.12, hit2: 1.5, hit3: 1.92 } }),
  Pace: cat('Pace up and down', 'move', 'prowl', true, (p, _t, u, a) => {
    carried(p, a, 0.1);
    p.neck({ up: -15 });
    stride(p, a.gaits.prowl, u);
    p.hips(0, 5 * wave(u + 0.02), 4 * wave(u + 0.02));
    p.level(0.95).head({ left: 5 * wave(u + 0.1) });
    p.tail({ up: 6, sweep: 42 * wave(u), wave: 10, at: u, turns: 0.6, curl: 14 });
    p.ears({ back: 22 });
    p.jaw(9);
    p.blink(0.15);
  }),
};
for (const n in CLIPS) CLIPS[n] = withBlades(CLIPS[n]);

const WEAR: WearDef[] = [
  {
    id: 'tiger-saddle', label: 'War saddle', about: 'A high-backed leather saddle on a patterned cloth with a fringe, with girth, breast strap and stirrups.', slot: 'back', for: CATS,
    channels: { cloth: { kind: 'stripe', color: '#2c5f6e' }, hem: { kind: 'cloth', color: '#dba63c' }, fringe: { kind: 'knit', color: '#c8542f' }, leather: { kind: 'leather', color: '#6b3a22' }, dark: { kind: 'leather', color: '#3a2219' }, metal: { kind: 'metal', color: '#c9a04a' } },
    build(k) {
      const g = k.need('girth'), t = g.r * 0.05, fur = 0.006 * k.b('fur'), by = draped(k), line = topLine(k, 0.24, 0.72, 7), grid = over(k, () => k.cover('cloth', line, { reach: (f) => g.r * (2.15 + 0.35 * Math.sin(f * Math.PI)), off: t * 0.6 + fur, thick: t * 0.7, hem: 'hem', rows: 14, cols: 24, flare: 0.12 }), 0.018), R = grid.length - 1, C = grid[0].length - 1;
      // a gold line inside the hem, and the fringe under it
      for (const c of [2, C - 2]) k.cord('hem', grid.filter((_, i) => i % 2 === 0).map((r) => r[c]), t * 0.42, by, { cols: 5 });
      for (const c of [0, C]) for (let i = 0; i < R * 2; i++) { const f = i / 2, a = grid[Math.floor(f)][c].clone().lerp(grid[Math.min(R, Math.floor(f) + 1)][c], f % 1), out = new Vector3(Math.sign(a.x), 0, 0); k.lock(a.addScaledVector(out, t * 0.2), [out.x * 0.12, -1, 0.04 * Math.sin(i * 2.1)], { len: g.r * (0.26 + 0.05 * Math.sin(i * 3.3)), wide: g.r * 0.05, thick: 0.6, belly: 0.75, points: 3, sink: 'fringe', skin: by(a) }); }
      // the seat: a long pad that rises to a knob before and to a back behind
      const way = curve(topLine(k, 0.33, 0.66, 5).map((p) => new Vector3(...p))), on = (f: number, up: number, x = 0): Vector3 => { const c = way(f), p = k.flesh.hit([x, c.y, c.z], [0, 1, 0], 1, true) ?? c; return new Vector3(x, p.y + t * 1.7 + fur + up, c.z); }, s = k.on(k.skel.names[0]), w = g.r * 0.62;
      const seat = Array.from({ length: 11 }, (_, i) => { const f = i / 10; return on(f, g.r * (0.14 + 0.36 * Math.pow(1 - f, 4) + 0.24 * Math.pow(f, 6))); });
      sweep(k.sink('leather'), seat, (f) => { const e = Math.sin(Math.PI * clamp(0.1 + f * 0.82, 0, 1)); return [g.r * (0.13 + 0.06 * e), w * (0.62 + 0.42 * e)]; }, s, { cols: k.n(14), caps: true, up: new Vector3(0, 1, 0) });
      const arch = (f: number, high: number, wide: number, r: [number, number]): Vector3[] => { const pts = [-1, -0.8, -0.42, 0, 0.42, 0.8, 1].map((x) => { const c = way(f); return new Vector3(x * wide, on(f, 0).y + g.r * (high * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(x), 2.6))) - 0.24 * Math.abs(x)), c.z - (f < 0.5 ? 0.1 : -0.05) * g.r * high * (1 - x * x) * 2); }); k.cord('leather', pts, r, s, { cols: 8, up: new Vector3(0, 0, 1) }); return pts; };
      const back = arch(0, 0.92, w * 0.98, [g.r * 0.15, g.r * 0.1]), front = arch(1, 0.56, w * 0.74, [g.r * 0.12, g.r * 0.09]);
      for (const b of [back, front]) for (const i of [1, 2, 3, 4, 5]) k.bead('metal', b[i].clone().add(new Vector3(0, 0, (b === back ? -1 : 1) * g.r * 0.1)), g.r * 0.042, s, { rows: 4, cols: 7 });
      k.bead('dark', front[3].clone().add(new Vector3(0, g.r * 0.15, g.r * 0.02)), [g.r * 0.1, g.r * 0.12, g.r * 0.1], s, { rows: 6, cols: 9 });
      hoop(k, 'metal', Array.from({ length: 12 }, (_, i) => front[3].clone().add(new Vector3(Math.cos((i / 12) * Math.PI * 2) * g.r * 0.085, g.r * 0.075, g.r * 0.02 + Math.sin((i / 12) * Math.PI * 2) * g.r * 0.085))), g.r * 0.025, s);
      // the flaps, the stirrup leathers and the irons
      over(k, () => k.cover('leather', topLine(k, 0.4, 0.58, 4), { reach: g.r * 1.18, off: t * 1.7 + fur, thick: t * 1.1, hem: 'dark', rows: 6, cols: 16 }), 0.018);
      k.sides((x) => {
        const row = grid[Math.round(R * 0.56)], c = (f: number): Vector3 => { const p = row[Math.round(C * (x > 0 ? 0.5 - 0.5 * f : 0.5 + 0.5 * f))]; return p.clone().add(new Vector3(x * t * 1.3, 0, 0)); }, pts = [c(0.42), c(0.6), c(0.8), c(0.96), c(0.96).add(new Vector3(x * t * 0.3, -g.r * 0.2, 0))], e = pts[4], sk = k.trunkAt(c(0.96));
        k.cord('dark', pts, [t * 0.5, g.r * 0.1], k.trunkAt, { up: new Vector3(x, 0, 0), cols: 6 });
        k.cord('metal', [[0.0, 0], [0.15, -0.09], [0.2, -0.26], [0.17, -0.36], [0, -0.38], [-0.17, -0.36], [-0.2, -0.26], [-0.15, -0.09], [0.0, 0]].map(([z, y]) => e.clone().add(new Vector3(0, y * g.r * 1.15, z * g.r * 1.15))), g.r * 0.05, sk, { cols: 6 });
        k.bead('dark', e.clone().add(new Vector3(0, -0.4 * g.r, 0)), [g.r * 0.14, g.r * 0.035, g.r * 0.19], sk, { rows: 4, cols: 10 });
      });
      const girth = k.strap('leather', g.at, [0, 0, 1], { wide: g.r * 0.26, thick: t, off: t * 1.7 + fur }), b = ringAt(girth, 0.36);
      buckle(k, 'metal', b, g.r * 0.3, new Vector3(0, 1, 0), k.trunkAt(b.p));
      const band = breastband(k, 'leather', k.j('Chest')[1] - g.r * 0.12, 128, { wide: g.r * 0.22, thick: t, off: t * 0.6 + fur }), m = band[Math.round((band.length - 1) / 2)];
      for (const i of [0.24, 0.33, 0.42, 0.58, 0.67, 0.76]) { const q = band[Math.round((band.length - 1) * i)]; ball(k.sink('metal'), facing(q.p, q.n, [t * 1.3, t * 1.3, t * 0.8]), k.trunkAt(q.p), { rows: 4, cols: 7 }); }
      gem(k, m, g.r * 0.17, k.trunkAt(m.p), { set: 'metal', stone: 'fringe' });
    },
  },
  {
    id: 'tiger-harness', label: 'Jewelled harness', about: 'Gold-edged straps round neck and trunk, joined along back and breast, with a stone at every crossing and a tassel before the chest.', slot: 'body', for: CATS,
    channels: { strap: { kind: 'leather', color: '#7b2436' }, gold: { kind: 'metal', color: '#dcab37' }, gem: { kind: 'plastic', color: '#1f9d8b' }, red: { kind: 'plastic', color: '#d23b3b' }, silk: { kind: 'cloth', color: '#e0a32e' } },
    build(k) {
      const g = k.need('girth'), t = g.r * 0.06, w = g.r * 0.34, [, ny, nz] = k.j('Neck1'), [, cy, cz] = k.j('Chest'), off = 0.004 * k.b('fur') + t * 0.3, neck: V3 = [0, lerp(cy, ny, 0.62), lerp(cz, nz, 0.66)], z = new Vector3(0, 0.5, 1).normalize();
      const front = rimmed(k, 'strap', 'gold', neck, z, { wide: w, thick: t, off }), girth = rimmed(k, 'strap', 'gold', g.at, [0, 0, 1], { wide: w, thick: t, off }), loin = rimmed(k, 'strap', 'gold', [0, k.j('Loin')[1] - 0.02, k.j('Loin')[2] + 0.01], [0, 0, 1], { wide: w * 0.8, thick: t, off });
      const c = curve(topLine(k, 0.1, 1, 8).map((p) => new Vector3(...p))), join = (a: RingPoint, b: RingPoint, up: 1 | -1): void => {
        const pts = Array.from({ length: 9 }, (_, i) => { const f = i / 8, q = a.p.clone().lerp(b.p, f); let best = q, d = 1; for (let s = 0; s <= 20; s++) { const v = c(s / 20); if (Math.abs(v.z - q.z) < d) (d = Math.abs(v.z - q.z)), (best = v); } const h = k.flesh.hit([0, best.y, q.z], [0, up, 0], 1, true); return h ? h.add(new Vector3(0, up * (off + t * 0.4), 0)) : q; });
        sweep(k.sink('strap'), pts, () => [t * 0.55, w * 0.36], k.trunkAt, { up: new Vector3(0, up, 0), cols: 8, caps: true });
        for (const s of [1, -1]) sweep(k.sink('gold'), pts.map((p) => p.clone().add(new Vector3(s * w * 0.35, up * t * 0.3, 0))), t * 0.42, k.trunkAt, { cols: 5, caps: true });
        for (const f of [0.25, 0.5, 0.75]) { const p = pts[Math.round(f * 8)].clone().add(new Vector3(0, up * t * 0.6, 0)); ball(k.sink('gold'), facing(p, new Vector3(0, up, 0.01), [w * 0.2, w * 0.2, w * 0.14]), k.trunkAt(p), { rows: 4, cols: 8 }); }
      };
      join(ringAt(front, 0), ringAt(girth, 0), 1);
      join(ringAt(girth, 0), ringAt(loin, 0), 1);
      join(ringAt(front, 0.5), ringAt(girth, 0.5), -1);
      for (const [r, f, big, stone] of [[front, 0, 0.6, 'gem'], [girth, 0, 0.75, 'red'], [loin, 0, 0.55, 'gem'], [front, 0.25, 0.5, 'red'], [front, 0.75, 0.5, 'red'], [front, 0.375, 0.42, 'gem'], [front, 0.625, 0.42, 'gem'], [girth, 0.25, 0.55, 'gem'], [girth, 0.75, 0.55, 'gem'], [loin, 0.25, 0.4, 'red'], [loin, 0.75, 0.4, 'red']] as const) { const q = ringAt(r, f); gem(k, q, w * big, k.trunkAt(q.p), { stone }); }
      const bk = ringAt(girth, 0.38);
      buckle(k, 'gold', bk, w * 1.05, new Vector3(0, 1, 0), k.trunkAt(bk.p));
      // the medal before the chest with its tassel
      const m = ringAt(front, 0.5), s = k.trunkAt(m.p), n = m.n.clone().lerp(new Vector3(0, 0, 1), 0.4).normalize(), p = m.p.clone().addScaledVector(n, t * 0.6);
      gem(k, { p, n }, w * 0.85, s, { stone: 'red', tall: 1.2 });
      const top = p.clone().add(new Vector3(0, -w * 1.15, 0)).addScaledVector(n, t * 0.4);
      k.bead('gold', top, [w * 0.3, w * 0.26, w * 0.3], s, { rows: 6, cols: 9 });
      for (let i = 0; i < 11; i++) { const a = i * 2.4, r = i ? 0.2 : 0; k.lock(top.clone().add(new Vector3(Math.cos(a) * w * r, -w * 0.12, Math.sin(a) * w * r)), [Math.cos(a) * 0.14, -1, Math.sin(a) * 0.14], { len: w * 1.5, wide: w * 0.15, thick: 0.7, belly: 0.7, points: 4, sink: 'silk', skin: s }); }
    },
  },
  {
    id: 'tiger-earrings', label: 'Earrings', about: 'Two gold hoops with a drop in the left ear, one with a feather in the right.', slot: 'face', for: CATS,
    channels: { gold: { kind: 'metal', color: '#e0b040' }, gem: { kind: 'plastic', color: '#1f9d8b' }, feather: { kind: 'hair', color: '#c8402f' } },
    build(k) {
      const e = k.need('hat').r * k.b('ears'), ears = k.skel.roles.ears, at = (side: string, x: number, y: number): Vector3 => { const a = new Vector3(...k.j(side + ears[0])), b = new Vector3(...k.j(side + ears[ears.length - 1])), up = b.clone().sub(a).normalize(), s = side === 'Left' ? 1 : -1, out = new Vector3(s, 0, -0.18); out.addScaledVector(up, -out.dot(up)).normalize(); return a.addScaledVector(up, y * e).addScaledVector(out, x * e); };
      const ring = (side: string, x: number, y: number, r: number): Vector3 => { const c = at(side, x, y).add(new Vector3(0, -r * 0.75, 0)), s = k.on(side + ears[0]), g = side === 'Left' ? 1 : -1; hoop(k, 'gold', Array.from({ length: 18 }, (_, i) => { const q = (i / 18) * Math.PI * 2; return c.clone().add(new Vector3(Math.sin(q) * r * 0.75 * g, Math.cos(q) * r, Math.sin(q) * r * 0.66)); }), r * 0.17, s, 6); return c.add(new Vector3(0, -r, 0)); };
      const a = ring('Left', 0.37, 0.2, e * 0.29), b = ring('Left', 0.4, 0.5, e * 0.18), c = ring('Right', 0.37, 0.22, e * 0.27), L = k.on('Left' + ears[0]), R = k.on('Right' + ears[0]);
      void b;
      k.bead('gold', a.clone().add(new Vector3(0, -e * 0.03, 0)), e * 0.055, L, { rows: 5, cols: 7 });
      k.bead('gem', a.clone().add(new Vector3(0, -e * 0.17, 0)), [e * 0.075, e * 0.13, e * 0.075], L, { rows: 7, cols: 9 });
      k.bead('gold', c.clone().add(new Vector3(0, -e * 0.03, 0)), e * 0.055, R, { rows: 5, cols: 7 });
      for (const [q, l] of [[-0.14, 0.62], [0.12, 0.5]]) k.lock(c.clone().add(new Vector3(0, -e * 0.06, 0)), [q - 0.15, -1, -0.12], { len: e * l, wide: e * 0.085, thick: 0.28, belly: 0.55, points: 6, sink: 'feather', skin: R, flat: [1, 0, 0.5] });
    },
  },
  {
    id: 'tiger-bracers', label: 'Bracers', about: 'Laced leather guards with rows of studs on the forelegs, and a studded strap on each hind leg.', slot: 'feet', for: CATS,
    channels: { leather: { kind: 'leather', color: '#6b3a22' }, dark: { kind: 'leather', color: '#3a2219' }, metal: { kind: 'metal', color: '#c9a04a' } },
    build(k) {
      const L = k.skel.legs[0], long = new Vector3(...k.j(L.bones[1])).distanceTo(new Vector3(...k.j(L.bones[2]))), t = 0.0065;
      for (const c of cuffs(k, 'fore', 1, 0.66)) {
        const wide = long * 0.5, s = k.skinAt(c.p), skin = (): Skin => s, x = c.d;
        lame(k, 'leather', c.p, x, { wide, thick: t, arc: [0, 360], off: 0.003 + 0.004 * k.b('fur'), limbs: true, skin });
        for (const e of [1, -1]) k.strap('dark', c.p.clone().addScaledVector(x, e * wide * 0.47), x, { wide: wide * 0.13, thick: t * 1.5, off: 0.003 + 0.004 * k.b('fur'), limbs: true, round: true, cols: 20, skin });
        for (const e of [0.22, -0.2]) { const r = k.ring(c.p.clone().addScaledVector(x, e * wide), x, 24, 0.003 + 0.004 * k.b('fur') + t * 1.2, true); studs(k, 'metal', r, [0, 0.11, 0.22, 0.78, 0.89].map((f) => f + 0.25 * c.side - (e < 0 ? 0 : 0.055)), t * 1.15, skin); }
        // laced on the inside
        const ins = 0.5 + 0.25 * c.side, holes = [0.36, 0.12, -0.12, -0.36].map((h) => { const r = k.ring(c.p.clone().addScaledVector(x, h * wide), x, 24, 0.003 + 0.004 * k.b('fur') + t * 1.7, true); return [ringAt(r, ins - 0.045).p, ringAt(r, ins + 0.045).p]; });
        for (let i = 0; i < 3; i++) { k.cord('dark', [holes[i][0], holes[i + 1][1]], t * 0.32, s, { cols: 5 }); k.cord('dark', [holes[i][1], holes[i + 1][0]], t * 0.32, s, { cols: 5 }); }
      }
      for (const c of cuffs(k, 'hind', 2, 0.3)) { const s = k.skinAt(c.p), skin = (): Skin => s, r = k.strap('leather', c.p, c.d, { wide: long * 0.17, thick: t, off: 0.003 + 0.004 * k.b('fur'), limbs: true, cols: 20, skin }); studs(k, 'metal', r, [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875], t * 1.1, skin); }
    },
  },
  {
    id: 'tiger-turban', label: 'Turban', about: 'A wound silk turban with gold in its folds, a stone at the front and a white plume.', slot: 'head', for: CATS,
    channels: { silk: { kind: 'cloth', color: '#2f7f78' }, fold: { kind: 'cloth', color: '#dba63c' }, gold: { kind: 'metal', color: '#dcab37' }, gem: { kind: 'plastic', color: '#d23b3b' }, plume: { kind: 'hair', color: '#f5efe2' } },
    build(k) {
      const a = k.need('hat'), r = a.r * 0.68, m = seat(k, r, { ahead: -a.r * 0.04, tilt: -7 }), s = k.on(a.bone), P = (x: number, y: number, z: number): Vector3 => new Vector3(x * r, y * r, z * r).applyMatrix4(m), up = new Vector3(0, 1, 0).transformDirection(m);
      k.bead('silk', P(0, 0.42, 0), [r * 0.86, r * 0.66, r * 0.88], s, { rows: 8, cols: 18 });
      // the folds, wound over each other from both sides: they cross over the brow
      for (let i = 0; i < 4; i++) for (const g of [1, -1]) {
        const lift = 0.2 + 0.16 * i, big = 1 - 0.1 * i, lean = 0.2 * g;
        hoop(k, i === 2 && g > 0 ? 'fold' : 'silk', Array.from({ length: 26 }, (_, j) => { const q = (j / 26) * Math.PI * 2, x = Math.sin(q), z = Math.cos(q); return P(x * big, lift + lean * x * (z > 0 ? 1 : 0.6) + 0.06 * z, z * big * 1.03); }), [r * 0.13, r * 0.17], s, 7, up);
      }
      hoop(k, 'fold', Array.from({ length: 26 }, (_, j) => { const q = (j / 26) * Math.PI * 2; return P(Math.sin(q) * 1.02, 0.09, Math.cos(q) * 1.05); }), r * 0.075, s, 6);
      k.bead('fold', P(0, 1.06, 0), [r * 0.17, r * 0.12, r * 0.17], s, { rows: 6, cols: 10 });
      const n = new Vector3(0, 0.12, 1).transformDirection(m), at = P(0, 0.5, 1.2);
      gem(k, { p: at, n }, r * 0.2, s, { tall: 1.3 });
      for (let i = 0; i < 8; i++) { const q = (i / 8) * Math.PI * 2; k.bead('gold', at.clone().addScaledVector(up, Math.cos(q) * r * 0.36).add(new Vector3(Math.sin(q) * r * 0.3, 0, 0)), r * 0.05, s, { rows: 4, cols: 6 }); }
      // the plume: a shaft with its barbs to both sides, bent over at the end
      const stem = curve([at.clone().addScaledVector(up, r * 0.3), P(0.02, 1.35, 1.12), P(0.08, 1.95, 0.82), P(0.16, 2.2, 0.3), P(0.2, 2.05, -0.1)]);
      k.cord('gold', [0, 0.25, 0.5, 0.75, 0.95].map((f) => stem(f)), r * 0.03, s, { cols: 5 });
      for (let i = 0; i < 22; i++) { const f = 0.14 + 0.86 * (i / 21), p = stem(f), d = stem(Math.min(1, f + 0.03)).sub(stem(Math.max(0, f - 0.03))).normalize(), len = r * (0.24 + 0.36 * Math.sin(Math.PI * Math.min(1, f * 0.9 + 0.1))); for (const x of i === 21 ? [0] : [1, -1]) k.lock(p, d.clone().multiplyScalar(0.75).add(new Vector3(x * 0.75, 0, 0)), { len, wide: r * 0.1, thick: 0.5, droop: 0.3, belly: 0.5, points: 4, sink: 'plume', skin: s }); }
    },
  },
  {
    id: 'tiger-ribbon', label: 'Ribbon and tassel', about: 'A silk ribbon wound round the tail from the middle to the end, tied off with a tassel.', slot: 'tail', for: CATS,
    channels: { silk: { kind: 'cloth', color: '#c8302f' }, gold: { kind: 'metal', color: '#dcab37' } },
    build(k) {
      const short = k.b('tail') < 0.5, a = short ? 0.5 : 0.36, b = short ? 0.8 : 0.84, turns = short ? 1.5 : 4, n = Math.round(turns * 14), pts: Vector3[] = [], ups: Vector3[] = [];
      for (let i = 0; i <= n; i++) { const f = lerp(a, b, i / n), q = tailAt(k, f), r = ringAt(tailRing(k, q, 12, 0.0035 + 0.006 * Math.max(0, k.b('brush') - 1)), (i / 14) % 1); pts.push(r.p); ups.push(r.n); }
      const P = new Float32Array((n + 1) * 5 * 3), H = new Float32Array(P.length), w = 0.0115, sk = pts.map((p) => k.skinAt(p));
      for (let i = 0; i <= n; i++) { const d = pts[Math.min(n, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(), x = new Vector3().crossVectors(d, ups[i]).normalize(); [[-1, -0.004], [-1, 0.002], [0, 0.004], [1, 0.002], [1, -0.004]].forEach(([u, h], c) => { const v = pts[i].clone().addScaledVector(x, u * w).addScaledVector(ups[i], h), m = (i * 5 + c) * 3; P.set([v.x, v.y, v.z], m); H.set([ups[i].x, ups[i].y, ups[i].z], m); }); }
      addGrid(k.sink('silk'), n + 1, 5, P, (i) => sk[i], { hint: H });
      const e = tailBand(k, 'gold', b, 0.014, 0.0055), s = e.skin, q = ringAt(e.ring, 0.25), o = q.n;
      // the bow and the tassel
      for (const x of [1, -1]) { const d = e.d.clone().multiplyScalar(x); hoop(k, 'silk', [[0, 0], [0.5, 0.35], [1, 0.42], [1.15, 0], [1, -0.3], [0.5, -0.22]].map(([u, v]) => q.p.clone().addScaledVector(d, u * 0.034).add(new Vector3(0, v * 0.034, 0)).addScaledVector(o, 0.004 + 0.012 * u)), [0.0022, 0.007], s, 6, o); }
      k.bead('gold', q.p.clone().addScaledVector(o, 0.004), 0.008, s, { rows: 5, cols: 8 });
      const top = q.p.clone().addScaledVector(o, 0.007).add(new Vector3(0, -0.026, 0));
      k.cord('gold', [q.p.clone().addScaledVector(o, 0.005), top], 0.0017, s, { cols: 5 });
      k.bead('gold', top, [0.0075, 0.0065, 0.0075], s, { rows: 5, cols: 8 });
      for (let i = 0; i < 9; i++) { const c = i * 2.4; k.lock(top.clone().add(new Vector3(Math.cos(c) * 0.0045, -0.003, Math.sin(c) * 0.0045)), [Math.cos(c) * 0.15, -1, Math.sin(c) * 0.15], { len: 0.044, wide: 0.0046, thick: 0.8, belly: 0.7, points: 3, sink: 'silk', skin: s }); }
    },
  },
];

registerSpecies({
  id: 'tiger',
  label: 'Tiger',
  about: 'The striped one: long, heavy and silent.',
  group: 'jungle',
  plan: 'quadruped',
  scale: 1.9,
  sliders: { ...CAT_SLIDERS, ruff: { label: 'Ruff', min: 0, max: 1.6 }, fangs: { label: 'Fangs', min: 0.8, max: 5 } },
  patterns: ['striped', 'dense', 'broad', 'faint'],
  colors: { coat: '#de8431', back: '#b8611f', dark: '#1f1613', stripe: '#1f1613', light: '#f7efdf', eyes: '#d9b53a', nose: '#c4776c', earIn: '#e3c6a8', mouth: '#7a2a30', tongue: '#d9737a' },
  breeds: {
    bengal: { label: 'Bengal tiger', about: 'Sleek and burning orange, lord of the tall grass.' },
    siberian: { label: 'Siberian tiger', about: 'The biggest of all cats, pale and deep in fur for the snow.', size: 1.16, body: { fur: 1.5, bulk: 1.14, ruff: 1.35, head: 1.05, face: 1.08, paws: 1.18, tail: 0.95, ears: 0.88 }, pattern: 'broad', colors: { coat: '#dc9a55', back: '#bd7a3c', stripe: '#3a2a22', light: '#fbf6ea', eyes: '#dcc25a' } },
    sumatran: { label: 'Sumatran tiger', about: 'Small and dark, with stripes close together and a beard.', size: 0.8, body: { trunk: 0.92, legs: 0.92, ruff: 1.5, fur: 0.2, head: 1.04, bulk: 0.96, tail: 1.05 }, pattern: 'dense', colors: { coat: '#cf6a22', back: '#9c4715', stripe: '#17110f', light: '#f1e2c8' } },
    white: { label: 'White tiger', about: 'A Bengal without its orange: brown on white, with ice-blue eyes.', body: { bulk: 1.04, head: 1.03 }, colors: { coat: '#f2ece0', back: '#ddd3c4', stripe: '#4a3a34', dark: '#3a2c28', light: '#ffffff', eyes: '#7fb6dc', nose: '#e09a92', earIn: '#ecc9bd' } },
    golden: { label: 'Golden tiger', about: 'Honey and cinnamon, with stripes that fade out to its white legs.', body: { fur: 0.9, bulk: 1.08, ruff: 1.1 }, pattern: 'faint', colors: { coat: '#e9b877', back: '#d79a58', stripe: '#9c4f27', dark: '#5a2f1d', light: '#fdf5e6', eyes: '#c99b3e', nose: '#d99186' } },
    cub: { label: 'Tiger cub', about: 'Round, striped and into everything.', size: 0.4, body: { head: 1.4, legs: 0.76, trunk: 0.78, neck: 0.72, muzzle: 0.58, paws: 1.3, eyes: 1.25, tail: 0.72, fur: 0.9, ruff: 0.6, bulk: 1.06, withers: 0.85 }, pattern: 'dense', colors: { eyes: '#8fae9c' } },
    sabretooth: { label: 'Sabre-toothed cat', about: 'From the ice age: high in front, a stump of a tail, and teeth like knives.', size: 1.08, body: { fangs: 4.4, withers: 1.55, bulk: 1.32, tail: 0.28, head: 1.12, muzzle: 1.12, face: 1.06, legs: 0.9, neck: 1.08, fur: 0.8, ruff: 0.75, paws: 1.2, ears: 0.8, trunk: 0.92 }, pattern: 'faint', colors: { coat: '#b98d5c', back: '#8f6a42', stripe: '#6d4a30', dark: '#33241c', light: '#ead9b9', eyes: '#d8932f', nose: '#5a3b34' } },
  },
  jawOpen: 8,
  manner: { neck: -2, head: -2, tail: -2, tailRun: 26, wag: 9, wagRate: 0.4, graze: 42 },
  gaits: { ...CAT_GAITS, prowl: { ...CAT_GAITS.walk, time: 1.02, stride: 1.5, carry: -0.1, sway: 0.05, roll: 4.5, bend: 9 } },
  clips: { ...CAT_CLIPS, ...bigCat(), ...CLIPS },
  skeleton: (t) => catSkeleton(t, formOf(t)),
  flesh: (k) => catFlesh(k, formOf(k.traits)),
  paint(p, c, t) {
    const F = formOf(t), { h, hs, L } = headSpace(t, F), wob = 24 * (noise(p.x, p.y, p.z, 0.05, t.seed) - 0.5), head = p.part === 'head' || p.part === 'muzzle' || p.part === 'chin', pat = t.pattern;
    const [, Y, Z] = h(0, 0, 0), x = Math.abs(p.x) / hs, y = (p.y - Y) / hs, z = (p.z - Z) / hs;
    p.set(c.coat);
    if (!head) p.mix(c.back, 0.55 * edge(p.round + wob, 60, 14) * (p.part === 'trunk' || p.part === 'neck' ? 1 : 0)).mix(c.light, pale(p, wob));
    else {
      // white cheeks under the eyes, back to the ruff
      const w = noise(p.x, p.y, p.z, 0.018, 8) * 0.012;
      p.mix(c.light, edge(x, 0.045, 0.01) * (1 - edge(y + w, 0.034 - 0.25 * Math.max(0, z - 0.09), 0.008)) * (1 - edge(z, 0.12, 0.02)));
      p.mix(c.light, 1 - edge(y + w, -0.02, 0.008));
    }
    // where the throat goes over into the cheeks
    if (p.part === 'neck' && z > -0.05) p.mix(c.light, 1 - edge(y + wob * 0.0006, 0.012 + 0.2 * Math.min(0, z), 0.012));
    if (p.on === 'fur') return void p.set(p.part === 'neck' || p.part === 'trunk' || p.part === 'blade' ? c.light : p.nz < 0 ? c.light : c.coat);
    if (p.on === 'ear') { const e = Math.hypot(x - 0.07, y - 0.112); return void p.set(c.dark).mix(c.light, 1 - edge(e, 0.0115, 0.003)); }
    if (catTags(p, c)) return;
    catFace(p, c as never, h, hs, L, F, { brow: 1, tear: 0.9 });
    if (p.cut) return;
    if (p.on === 'ruff') { const q = z - 0.02 - 0.25 * Math.max(0, -y); return void p.set(y > 0.02 ? c.coat : c.light).mix(c.stripe, Math.abs(q) < 0.0065 && y < 0.05 && y > -0.03 ? 1 : 0); }
    const J = layOf(t, F), much = pat === 'faint' ? 0.5 : 1;
    let s = 0;
    if (head) {
      for (const f of FACE) if (s < 1 && (f.seen === 2 ? y > 0.066 && z > 0.02 : x > 0.046)) s = Math.max(s, brush(p, f.line.map(([a, b, d]) => h(a, b, d)), f.wide * hs * (pat === 'broad' ? 1.25 : 1), { mirrored: true, seen: f.seen, belly: 0.45 }));
    } else if (p.part === 'tail') s = tailRings(p, 8, pat === 'broad' ? 0.6 : 0.46);
    else s = tigerStripes(p, J, pat === 'dense' ? { gap: 0.04, fat: 0.95, reach: 1.1, seed: t.seed } : pat === 'broad' ? { gap: 0.066, fat: 1.05, seed: t.seed } : { seed: t.seed });
    p.mix(c.stripe, s * much);
  },
  fur: { len: 0.045, gap: 0.012, much: 0.12, dark: 0.26, light: 0.16 },
  parts(k) {
    const F = formOf(k.traits);
    catParts(k, F, { fangs: k.b('fangs') });
    catFur(k, F, k.b('fur') * 0.9, { cheeks: k.b('ruff') });
    combed(k);
  },
  channels: { ...CAT_CHANNELS },
  wear: WEAR,
  fine: (_x, y, z, k) => (z > k.j('Head')[2] - 0.02 && y > k.j('Head')[1] - 0.12 ? 2 : 1),
});
