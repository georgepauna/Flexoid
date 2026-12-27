import { bigCat } from '../felids';
import { Matrix4, Vector3 } from 'three';
import { carried } from '../clips/quadruped';
import { sweep } from '../../core/builder';
import { lerp, smoothstep } from '../../core/math';
import { ball, facing, lathe, sheet } from '../../core/prims';
import { breastband, CAT_CHANNELS, CAT_CLIPS, CAT_GAITS, CAT_SLIDERS, CatForm, catClip as cat, catFace, catFlesh, catFur, catParts, CATS, catSkeleton, catTags, combed, draped, flick, formed, gem, headOf, headSpace, hoop, lame, layOf, over, rimmed, ringAt, round, seat, tailAt, tailBand, topLine, withBlades } from '../felids';
import { stride } from '../gait';
import { curve, Kit, RingPoint, turned } from '../kit';
import { edge, noise, spots } from '../paint';
import { hold, wave } from '../pose';
import type { V3 } from '../skel';
import { AnimalClip, registerSpecies, Traits, WearDef } from '../types';
import { buckle } from '../wear';

const formOf = (t: Traits): CatForm => formed(t, { tail: [1, 0.9] });
/** How much mane there is, 0 for a lioness. */
const maneOf = (t: Traits): number => (t.options.mane === 'none' ? 0 : t.body.mane);

/** What the mane is drawn on: a body of hair round the neck, open at the face. */
function maneFlesh(k: Kit, F: CatForm): void {
  const m = maneOf(k.traits), f = k.flesh, kind = k.opt('mane');
  if (m < 0.05) return;
  const hs = headOf(k.traits, F), h = k.local('Head', hs), n = [1, 2, 3].map((i) => k.j(`Neck${i}`)), thin = kind === 'ruff' ? 0.62 : 1, low = kind === 'crest' ? 0.35 : 1, g = Math.sqrt(m) * thin;
  f.tube({ part: 'mane', bones: ['Chest', 'Neck1', 'Neck2', 'Neck3', 'Head'], k: 0.03, keys: [
    { p: [0, n[0][1] - 0.055, n[0][2] - 0.085], r: [0.1 + 0.02 * g, 0.105 + 0.012 * g, 0.12 + 0.02 * g] },
    { p: [0, n[0][1] - 0.05, n[0][2] - 0.01], r: [0.105 + 0.06 * g * low, 0.1 + 0.045 * g, 0.125 + 0.05 * g * low] },
    { p: [0, n[1][1] - 0.03, n[1][2]], r: [0.1 + 0.074 * g * low, 0.09 + 0.06 * g, 0.115 + 0.062 * g * low] },
    { p: [0, n[2][1] - 0.012, n[2][2]], r: [0.095 + 0.075 * g * low, 0.082 + 0.066 * g, 0.1 + 0.06 * g * low] },
    { p: h(0, 0.03, 0.012), r: [0.086 * hs + 0.034 * g * low, 0.07 * hs + 0.038 * g, 0.07 * hs + 0.036 * g * low] },
  ] });
}
/** The mane itself, lock by lock: from the shoulders forward, each row over the one behind it, the last a wreath round the face. */
function maneLocks(k: Kit, F: CatForm): void {
  const m = maneOf(k.traits), kind = k.opt('mane');
  if (m < 0.05) return;
  const hs = headOf(k.traits, F), h = k.local('Head', hs), n = [1, 2, 3].map((i) => new Vector3(...k.j(`Neck${i}`))), face = new Vector3(...h(0, 0.026, 0.052)), ax = new Vector3(0, 0, 1), g = Math.sqrt(m) * (kind === 'ruff' ? 0.75 : 1), top = kind === 'crest';
  const rows: { c: Vector3; axis: Vector3; count: number; len: number; wide: number; out: number; on: string; low?: number }[] = [
    { c: n[0].clone().add(new Vector3(0, -0.05, -0.03)), axis: new Vector3(0, 0.35, 1), count: 17, len: 0.115, wide: 0.03, out: 0.3, on: 'mane3' },
    { c: n[0].clone().lerp(n[1], 0.7).add(new Vector3(0, -0.035, 0)), axis: new Vector3(0, 0.4, 1), count: 18, len: 0.125, wide: 0.031, out: 0.38, on: 'mane3' },
    { c: n[1].clone().lerp(n[2], 0.5).add(new Vector3(0, -0.02, 0)), axis: new Vector3(0, 0.4, 1), count: 19, len: 0.12, wide: 0.03, out: 0.46, on: 'mane2' },
    { c: n[2].clone().lerp(new Vector3(...h(0, 0.02, 0)), 0.5).add(new Vector3(0, -0.004, 0)), axis: new Vector3(0, 0.3, 1), count: 20, len: 0.115, wide: 0.029, out: 0.6, on: 'mane2' },
    { c: new Vector3(...h(0, 0.026, 0.012)), axis: new Vector3(0, 0.12, 1), count: 22, len: 0.105, wide: 0.026, out: 0.74, on: 'mane2' },
    { c: face, axis: new Vector3(0, 0.08, 1), count: 23, len: 0.088, wide: 0.022, out: 0.86, on: 'mane1' },
  ];
  rows.forEach((r, i) => {
    const z = r.axis.clone().normalize(), up = new Vector3(0, 1, 0).addScaledVector(z, -z.y).normalize(), x = new Vector3().crossVectors(up, z).normalize();
    for (let j = 0; j < r.count; j++) {
      const q = (j + (i % 2) * 0.5 + 0.35 * (rnd(i * 31 + j) - 0.5)) / r.count, a = q * Math.PI * 2, d = up.clone().multiplyScalar(Math.cos(a)).addScaledVector(x, Math.sin(a)), below = -Math.cos(a);
      if (top && Math.cos(a) < 0.55) continue;
      if (kind === 'ruff' && Math.cos(a) > 0.5 && i !== 2) continue;
      const p = k.flesh.hit(r.c, d, 0.6);
      if (!p) continue;
      const len = r.len * g * (1 + 0.45 * smoothstep(0.2, 1, below)) * (0.82 + 0.4 * rnd(i * 17 + j * 3)), out = r.out * (top ? 0.8 : 1), way = d.clone().multiplyScalar(out).addScaledVector(z, -(1 - out) - 0.12).add(new Vector3(0, -0.34 + 0.2 * Math.max(0, -below), 0));
      k.lock(p.clone().addScaledVector(d, -0.014), way, { len, wide: r.wide * (0.75 + 0.25 * g) * (0.85 + 0.35 * rnd(i * 7 + j)), thick: 0.42, droop: 0.22 + 0.25 * Math.max(0, d.x * d.x), curl: 0.3 * (rnd(i * 5 + j * 11) - 0.5), flat: new Vector3().crossVectors(d, z), on: r.on, points: 6, belly: 0.38 });
    }
  });
  // what hangs from the chest, and of a barbary lion all the way along the belly
  const long = kind === 'long', { x: _x, z: cz } = new Vector3(...k.j('Chest'));
  void _x;
  if (kind !== 'crest' && kind !== 'ruff') k.shag((q) => ((q.part === 'mane' && q.n.y < -0.1 && q.n.z > -0.4) || (q.part === 'trunk' && q.n.y < -0.2 && q.z > cz + 0.05) ? 0.8 : 0), { len: 0.1 * g, wide: 0.024, gap: 0.042, rise: 0.4, droop: 0.2, way: () => [0, -1, -0.25], on: 'mane3', points: 5 });
  if (long) {
    k.shag((q) => (q.part === 'trunk' && q.round < -38 && q.z <= cz + 0.06 ? 0.95 : 0), { len: 0.1 * g, wide: 0.024, gap: 0.036, rise: 0.3, droop: 0.15, way: (_p, w) => [w.x * 0.2, -1, -0.5], on: 'mane3', points: 5 });
    k.shag((q) => (q.part === 'foreleg' && q.s < 0.5 && q.s > 0.12 && q.n.z < -0.3 ? 0.8 : 0), { len: 0.07 * g, wide: 0.018, gap: 0.032, rise: 0.25, way: () => [0, -1, -0.35], on: 'mane3' });
  }
}
const rnd = (i: number): number => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };

const CLIPS: Record<string, AnimalClip> = {
  Call: cat('Roar', 'voice', 5.2, false, (p, t, _u, a) => {
    carried(p, a);
    // a long breath in with the head down, the roar thrown out ahead, then the grunts, each shorter than the one before
    const inn = hold(t, 0, 0.55, 0.7, 1.0), roar = hold(t, 0.72, 1.05, 2.35, 2.8), g = [2.95, 3.4, 3.8, 4.15].map((s, i) => (1 - 0.16 * i) * hold(t, s, s + 0.11, s + 0.16, s + 0.36)).reduce((x, y) => x + y, 0), all = hold(t, 0.6, 1.05, 4.2, 5), out = Math.max(roar, g * 0.8);
    p.z += -0.05 * inn + 0.08 * roar + 0.03 * g;
    p.y -= 0.04 * all;
    p.up += -3 * inn + 4 * roar + 1.5 * g;
    p.spine({ arch: -9 * inn + 12 * roar + 9 * g });
    p.shift('FL', { ahead: 0.09 * all, out: 0.05 * all }).shift('FR', { ahead: -0.03 * all, out: 0.05 * all });
    p.neck({ up: -14 * inn - 5 * all + 8 * out }).head({ up: -8 * inn + 17 * roar + 11 * g + 0.7 * roar * wave(t * 11), left: 5 * roar * wave((t - 0.8) * 0.45) });
    p.jaw(7 * inn + 45 * roar + 30 * g + 2.2 * roar * wave(t * 13));
    p.turn('Tongue', -14 * out);
    p.ears({ back: 30 * Math.max(roar, g), out: 12 * roar });
    p.blink(0.7 * roar + 0.4 * g);
    p.tail({ up: 12 * all, sweep: 10 * all * wave(t * 0.6), wave: 3, at: t * 0.6 });
    flick(p, 26 * g, 0);
  }, { marks: { call: 0.85 } }),
  ShakeMane: cat('Shake its mane', 'tricks', 1.9, false, (p, t, _u, a) => {
    carried(p, a);
    // from the head back along the neck to the shoulders, the hair always a little late
    const at = (late: number): number => hold(t - late, 0.15, 0.4, 1, 1.5) * wave((t - late) * 4.2);
    p.neck({ up: -12 * hold(t, 0, 0.3, 1.1, 1.6), tilt: 26 * at(0.05) }).head({ tilt: 34 * at(0), up: 5 * hold(t, 0.1, 0.4, 1, 1.5) });
    p.turn('Chest', 0, 0, 8 * at(0.11));
    p.x += 0.02 * at(0.1);
    p.shift('F', { out: 0.06 * hold(t, 0, 0.25, 1.2, 1.7) });
    p.ears({ back: 24 * hold(t, 0.1, 0.35, 1.1, 1.5), out: 20 * at(0.06) });
    p.blink(hold(t, 0.1, 0.25, 1.1, 1.4));
    p.jaw(6 * hold(t, 0.2, 0.4, 1, 1.3));
    p.tail({ sweep: 24 * at(0.2) });
  }),
  Parade: cat('Walk like a king', 'move', 'parade', true, (p, _t, u, a) => {
    carried(p, a, 0.15);
    p.neck({ up: 11 });
    stride(p, a.gaits.parade, u);
    p.hips(0, 4 * wave(u + 0.02), 3 * wave(u + 0.02));
    // the head rides level and turns slowly from one side to the other, over his land
    p.level(0.9).head({ left: 9 * wave(u) });
    p.spine({ twist: 3 * wave(u + 0.2) });
    p.tail({ up: 26, sweep: 20 * wave(u + 0.1), wave: 7, at: u, curl: 16, turns: 0.5 });
    p.ears({ back: -4 });
    p.blink(0.22);
  }),
};
for (const n in CLIPS) CLIPS[n] = withBlades(CLIPS[n]);

const WEAR: WearDef[] = [
  {
    id: 'lion-crown', label: 'Sun crown', about: 'A hoop of beaten gold with long and short rays, a red stone over the brow and velvet inside.', slot: 'head', for: CATS,
    channels: { gold: { kind: 'metal', color: '#dcab37' }, velvet: { kind: 'cloth', color: '#7c1f33' }, gem: { kind: 'plastic', color: '#c22a3a' }, pearl: { kind: 'plastic', color: '#f2e9d8' } },
    build(k) {
      const a = k.need('hat'), r = a.r * 0.66, m = seat(k, r * 0.92, { ahead: -a.r * 0.06, tilt: -9, up: -r * 0.03 }), s = k.on(a.bone), h = r * 0.52, at = (q: number, y: number, out = 0): Vector3 => new Vector3(Math.sin(q) * (r * (1 + 0.1 * y) + out), y * h, Math.cos(q) * (r * (1 + 0.1 * y) + out)).applyMatrix4(m), out = (q: number): Vector3 => new Vector3(Math.sin(q), -0.12, Math.cos(q)).transformDirection(m);
      lathe(k.sink('gold'), [[0.93, 0], [1, 0], [1.05, 0.5], [1.1, 1], [1.02, 1], [0.97, 0.5], [0.93, 0]].map(([x, y]) => [x * r, y * h] as [number, number]), m, s, { cols: k.n(32) });
      for (const [y, w] of [[0.05, 0.075], [0.98, 0.055]]) hoop(k, 'gold', Array.from({ length: 30 }, (_, i) => at((i / 30) * Math.PI * 2, y, r * 0.02)), r * w, s);
      k.bead('velvet', new Vector3(0, h * 0.55, 0).applyMatrix4(m), [r * 0.96, r * 0.62, r * 0.96], s, { rows: 8, cols: 16 });
      const n = 16;
      for (let i = 0; i < n; i++) {
        const q = (i / n) * Math.PI * 2, long = i % 2 === 0, len = r * (long ? (i === 0 ? 1.25 : 1) : 0.42), e = out(q), b = at(q, 0.8, -r * 0.02), up = new Vector3(0, 1, 0).transformDirection(m), tip = b.clone().addScaledVector(up, len).addScaledVector(e, len * 0.3), mid = b.clone().lerp(tip, 0.5).addScaledVector(e, -len * 0.05);
        k.spike('gold', [b, mid, tip], r * (long ? 0.27 : 0.15), s, { flat: 0.45, up: e, cols: 6, steps: 5, tip: 0.24 });
        if (long) k.bead('pearl', tip, r * 0.125, s, { rows: 5, cols: 8 });
        else gem(k, { p: at(q, 0.52, r * 0.05), n: e }, r * 0.09, s, { stone: 'pearl' });
      }
      gem(k, { p: at(0, 0.6, r * 0.07), n: out(0) }, r * 0.21, s, { tall: 1.3 });
    },
  },
  {
    id: 'lion-gorget', label: 'Royal collar', about: 'A broad gold collar in three bands, set with blue stones, a lion\'s-eye medal and drops of gold at its lower edge.', slot: 'neck', for: CATS,
    channels: { gold: { kind: 'metal', color: '#dcab37' }, enamel: { kind: 'plastic', color: '#23577f' }, gem: { kind: 'plastic', color: '#e08a2c' }, leather: { kind: 'leather', color: '#5a2c22' } },
    build(k) {
      const a = k.need('neck'), w = a.r * 0.58, t = a.r * 0.07, skin = k.skinAt, base = k.strap('leather', a.at, a.ahead, { wide: w * 1.14, thick: t * 0.5, skin });
      void base;
      const ring = rimmed(k, 'enamel', 'gold', a.at, a.ahead, { wide: w, thick: t, off: t * 0.4, rim: t * 0.8, skin }), z = a.ahead;
      const n = 14;
      for (let i = 0; i < n; i++) { const q = ringAt(ring, (i + 0.5) / n), s = skin(q.p); if (i === 6 || i === 7) continue; gem(k, { p: q.p.clone().addScaledVector(q.n, -t * 0.1), n: q.n }, w * 0.17, s, { tall: 1.25 }); }
      // the medal on the breast: an eye with a slit of black enamel, rays round it
      const low = ringAt(ring, 0.5), s = skin(low.p), c = low.p.clone().addScaledVector(low.n, t * 0.4), m = facing(c, low.n), R = w * 0.62;
      lathe(k.sink('gold'), turned([[0, 0.3], [0.7, 0.34], [0.95, 0.2], [1, 0], [0.9, -0.25], [0, -0.25]].map(([x, y]) => [x * R, y * R * 0.7] as [number, number])), m.clone().multiply(new Matrix4().makeRotationX(Math.PI / 2)), s, { cols: k.n(18), flip: false });
      for (let i = 0; i < 12; i++) { const q = (i / 12) * Math.PI * 2, d = new Vector3(Math.cos(q), Math.sin(q), 0); k.spike('gold', [d.clone().multiplyScalar(R * 0.8).applyMatrix4(m), d.clone().multiplyScalar(R * 1.1).applyMatrix4(m), d.clone().multiplyScalar(R * (i % 2 ? 1.28 : 1.45)).applyMatrix4(m)], R * 0.2, s, { flat: 0.45, up: low.n, cols: 6, steps: 3 }); }
      ball(k.sink('gem'), facing(c.clone().addScaledVector(low.n, R * 0.2), low.n, [R * 0.52, R * 0.52, R * 0.3]), s, { rows: 7, cols: k.n(12) });
      ball(k.sink('leather'), facing(c.clone().addScaledVector(low.n, R * 0.42), low.n, [R * 0.09, R * 0.4, R * 0.12]), s, { rows: 6, cols: 6 });
      // drops along the lower edge, over the breast
      for (let i = -5; i <= 5; i++) { if (Math.abs(i) < 2) continue; const q = ringAt(ring, 0.5 + i * 0.043), e = q.p.clone().addScaledVector(z, -w * 0.5), s2 = skin(q.p), d = z.clone().multiplyScalar(-0.75).add(new Vector3(0, -0.6, 0)).addScaledVector(q.n, 0.25).normalize(); k.cord('gold', [e, e.clone().addScaledVector(d, w * 0.16)], t * 0.2, s2, { cols: 5 }); k.bead('gold', e.clone().addScaledVector(d, w * 0.27), [w * 0.075, w * 0.13, w * 0.075], s2, { rows: 5, cols: 7 }); }
    },
  },
  {
    id: 'lion-mantle', label: 'King\'s mantle', about: 'A heavy velvet cloak edged with spotted white fur, lying from the shoulders over the rump, a chain across the breast.', slot: 'back', for: CATS,
    channels: { velvet: { kind: 'cloth', color: '#8a2036' }, lining: { kind: 'cloth', color: '#d9b45c' }, fur: { kind: 'fur', color: '#f3eee2' }, spot: { kind: 'fur', color: '#2a2224' }, gold: { kind: 'metal', color: '#dcab37' } },
    build(k) {
      const g = k.need('girth'), t = g.r * 0.05, fat = g.r * 0.12, by = draped(k), line = topLine(k, 0.02, 0.86, 9);
      const len = (f: number): number => g.r * (2.95 - 0.5 * f - 0.7 * (1 - smoothstep(0, 0.22, f))), grid = over(k, () => k.cover('velvet', line, { reach: len, off: t * 2.6 + 0.009 * k.b('fur'), thick: t * 0.7, rows: 18, cols: 28, flare: 0.16, hem: 'lining' }), 0.027), R = grid.length - 1, C = grid[0].length - 1;
      // the fur all round: a roll, with a black tail in it here and there
      const rim: Vector3[] = [];
      for (let i = 0; i <= R; i++) rim.push(grid[i][0]);
      for (let j = 1; j <= C; j++) rim.push(grid[R][j]);
      for (let i = R - 1; i >= 0; i--) rim.push(grid[i][C]);
      for (let j = C - 1; j > 0; j--) rim.push(grid[0][j]);
      sweep(k.sink('fur'), rim, (f) => { const e = f * rim.length, front = smoothstep(R - 1, R + 1, e) * smoothstep(R + C + 1, R + C - 1, e); return fat * (0.92 + 0.16 * rnd(Math.floor(e * 1.7))) * (1 + 0.5 * front); }, by, { closed: true, cols: 8 });
      for (let i = 0; i < rim.length; i += 3) { const p = rim[i], c = rim[(i + 1) % rim.length].clone().sub(p).normalize(), on = k.flesh.onto(p, true), n = p.clone().sub(on.p).lengthSq() > 1e-7 ? p.clone().sub(on.p).normalize() : on.n, big = i > R && i < R + C ? 1.45 : 1; k.lock(p.clone().addScaledVector(n, fat * 0.72 * big), new Vector3(0, -1, 0).addScaledVector(c, 0.2).addScaledVector(n, 0.12), { len: fat * 1.5, wide: fat * 0.3, thick: 0.5, sink: 'spot', skin: by(p), points: 4 }); }
      // the clasps on the shoulders and a chain of rings from one to the other
      const L = grid[R][Math.round(C * 0.12)], Rr = grid[R][Math.round(C * 0.88)], nx = (p: Vector3): Vector3 => new Vector3(Math.sign(p.x), 0.15, 0.45).normalize();
      for (const p of [L, Rr]) { const n = nx(p); gem(k, { p: p.clone().addScaledVector(n, fat * 1.1), n }, fat * 1.0, k.trunkAt(p), { stone: 'velvet' }); }
      const pts: Vector3[] = [], from = L.clone().addScaledVector(nx(L), fat * 0.9), to = Rr.clone().addScaledVector(nx(Rr), fat * 0.9), links = 19, [, cy, cz] = k.j('Chest');
      for (let i = 0; i <= links; i++) {
        const f = i / links, q = lerp(-1, 1, f), y = lerp(from.y, to.y, f) - g.r * 0.42 * (1 - q * q), a = -q * Math.PI * 0.5, dir = new Vector3(Math.sin(a), 0, Math.cos(a) * 1), p = k.flesh.hit([0, Math.min(y, cy + 0.02), cz + 0.05], dir, 0.6);
        const v = p ? p.addScaledVector(dir, t * 1.2) : from.clone().lerp(to, f);
        v.y = y;
        pts.push(f === 0 ? from : f === 1 ? to : v.lerp(f < 0.5 ? from : to, Math.pow(Math.abs(q), 6)));
      }
      const w = curve(pts), size = w(0).distanceTo(w(1 / links)) * 0.62;
      for (let i = 0; i < links; i++) { const f = (i + 0.5) / links, p = w(f), d = w(Math.min(1, f + 0.02)).sub(w(Math.max(0, f - 0.02))).normalize(), on = k.flesh.onto(p), side = i % 2 ? on.n : new Vector3().crossVectors(d, on.n).normalize(); hoop(k, 'gold', Array.from({ length: 10 }, (_, j) => { const q = (j / 10) * Math.PI * 2; return p.clone().addScaledVector(d, Math.cos(q) * size).addScaledVector(side, Math.sin(q) * size * 0.62); }), size * 0.2, k.trunkAt(p), 5); }
    },
  },
  {
    id: 'lion-armour', label: 'War plates', about: 'Six plates of steel over the back that slide over one another, shoulder guards with a gold rim, all on a quilted cloth with two girths.', slot: 'body', for: CATS,
    channels: { steel: { kind: 'metal', color: '#8f979e' }, gold: { kind: 'metal', color: '#c99a3a' }, quilt: { kind: 'cloth', color: '#6b2a2a' }, leather: { kind: 'leather', color: '#4c3122' } },
    build(k) {
      const g = k.need('girth'), t = g.r * 0.045, line = topLine(k, 0.1, 0.84, 9), way = curve(line.map((p) => new Vector3(...p))), n = 7;
      over(k, () => k.cover('quilt', line, { reach: (f) => g.r * (2.1 - 0.5 * f), off: t * 0.6 + 0.004 * k.b('fur'), thick: t, rows: 16, hem: 'leather', flare: 0.1 }));
      // from the hips forward, so that each lies over the one behind it
      for (let i = 0; i < n; i++) {
        const f = (i + 0.5) / n, p = way(f), z = way(Math.min(1, f + 0.05)).sub(way(Math.max(0, f - 0.05))).normalize(), arc = [66, 76, 84, 88, 88, 80, 66][i], wide = (way(0).distanceTo(way(1)) / n) * 1.4, e = lame(k, 'steel', p, z, { wide, thick: t * 0.85, arc: [-arc, arc], off: t * 2.3 + 0.004 * k.b('fur'), lift: t * 1.7, rim: 'gold', limbs: true, skin: k.trunkAt });
        for (const q of [0.05, 0.5, 0.95]) { const v = e[Math.round(q * (e.length - 1))]; ball(k.sink('gold'), facing(v.p.clone().addScaledVector(v.n, t * 0.7), v.n, [t * 1.25, t * 1.25, t * 0.8]), k.trunkAt(v.p), { rows: 4, cols: 7 }); }
      }
      // a peytral before the breast, from shoulder to shoulder
      const breast = breastband(k, 'leather', k.j('Chest')[1] - g.r * 0.12, 112, { wide: g.r * 0.36, thick: t, off: t * 0.5 + 0.004 * k.b('fur') });
      for (const f of [0.2, 0.32, 0.44, 0.56, 0.68, 0.8]) { const q = breast[Math.round(f * (breast.length - 1))]; ball(k.sink('steel'), facing(q.p, q.n, [g.r * 0.15, g.r * 0.17, t * 1.1]), k.trunkAt(q.p), { rows: 5, cols: 9 }); ball(k.sink('gold'), facing(q.p.clone().addScaledVector(q.n, t), q.n, [t * 1.1, t * 1.1, t * 0.7]), k.trunkAt(q.p), { rows: 4, cols: 7 }); }
      // two girths, with their buckles on the left
      for (const [z, y] of [[g.at.z - 0.02, 0], [k.j('Loin')[2] + 0.02, 0.01]]) { const c: V3 = [0, g.at.y + y, z], s = k.strap('leather', c, [0, 0, 1], { wide: g.r * 0.24, thick: t, off: t * 1.4 }), b = ringAt(s, 0.36); buckle(k, 'gold', b, g.r * 0.27, new Vector3(0, 1, 0), k.trunkAt(b.p)); }
      // the shoulder guards: three scales, the upper over the lower
      k.sides((x) => {
        const [sx, sy, sz] = k.j('LeftUpperArm'), top = new Vector3(sx * x, sy + g.r * 0.36, sz - 0.045);
        for (let i = 2; i >= 0; i--) {
          const c = top.clone().add(new Vector3(0, -g.r * 0.4 * i, 0.006 * i)), p = k.flesh.hit([0, c.y, c.z], [x, 0, 0.12], 0.6) ?? c, nrm = new Vector3(x, 0.32 - 0.2 * i, 0.14).normalize(), s = k.on((x > 0 ? 'Left' : 'Right') + (i === 2 ? 'UpperArm' : 'Blade')), w = g.r * (0.72 - 0.1 * i), m = facing(p.clone().addScaledVector(nrm, t * (1.6 + 1.5 * (2 - i))), nrm);
          sheet(k.sink('steel'), 6, k.n(16), (u, v, o) => { const q = u * Math.PI * 2; o.set(Math.cos(q) * w * v, Math.sin(q) * w * 0.86 * v, g.r * 0.2 * (1 - v * v)).applyMatrix4(m); }, () => s, nrm, true);
          hoop(k, 'gold', round(m, w, 0.86, 20), t * 0.7, s, 6);
          if (!i) gem(k, { p: new Vector3(0, 0, g.r * 0.2).applyMatrix4(m), n: nrm }, t * 3, s, { stone: 'gold' });
        }
      });
    },
  },
  {
    id: 'lion-tailrings', label: 'Rings on the tail', about: 'Three gold bands on the tail, the middle one with a stone, and a little chain with a bell.', slot: 'tail', for: CATS,
    channels: { gold: { kind: 'metal', color: '#dcab37' }, gem: { kind: 'plastic', color: '#2f8f83' } },
    build(k) {
      const w = 0.026, short = k.b('tail') < 0.5;
      let last: RingPoint | null = null, q = tailAt(k, 0.66);
      for (const [i, f] of (short ? [0.62, 0.8] : [0.42, 0.54, 0.66]).entries()) {
        const band = tailBand(k, 'gold', f, i === 1 ? w * 1.5 : w, 0.0065);
        if (i === 1) for (const a of [0, 0.25, 0.5, 0.75]) gem(k, ringAt(band.ring, a), 0.0095, band.skin);
        (q = band), (last = ringAt(band.ring, 0.5));
      }
      if (last) { for (let i = 0; i < 4; i++) { const p = last.p.clone().add(new Vector3(0, -0.009 * (i + 0.5), 0)), x = i % 2 ? new Vector3(1, 0, 0) : new Vector3(0, 0, 1); hoop(k, 'gold', Array.from({ length: 8 }, (_, j) => p.clone().add(new Vector3(0, Math.cos((j / 8) * Math.PI * 2) * 0.0065, 0)).addScaledVector(x, Math.sin((j / 8) * Math.PI * 2) * 0.004)), 0.0016, q.skin, 5); } const b = last.p.clone().add(new Vector3(0, -0.049, 0)); k.bead('gold', b, 0.0125, q.skin, { rows: 7, cols: 10 }); k.bead('gem', b.clone().add(new Vector3(0, -0.011, 0)), 0.0042, q.skin, { rows: 4, cols: 6 }); }
    },
  },
];

registerSpecies({
  id: 'lion',
  label: 'Lion',
  about: 'The great cat of the open plain, with a mane and a voice.',
  group: 'savanna',
  plan: 'quadruped',
  scale: 2,
  sliders: { ...CAT_SLIDERS, mane: { label: 'Mane', min: 0, max: 1.6 } },
  options: { mane: { label: 'Mane', values: ['full', 'long', 'ruff', 'crest', 'none'] } },
  patterns: ['plain', 'cub', 'mantle'],
  colors: { coat: '#cf9f5a', back: '#a8763c', dark: '#33211a', light: '#f3e4c4', mane: '#a4622a', maneDark: '#4d2a1a', eyes: '#e0a033', nose: '#7a453c', earIn: '#d8b592', mouth: '#7a2a30', tongue: '#d9737a' },
  breeds: {
    lion: { label: 'Lion', about: 'A male in his best years, with a full mane.', body: { bulk: 1.12, head: 1.05, withers: 1.15 } },
    lioness: { label: 'Lioness', about: 'Lean and quick, the hunter of the pride.', size: 0.88, options: { mane: 'none' } },
    cub: { label: 'Lion cub', about: 'All paws and ears.', size: 0.38, body: { head: 1.38, legs: 0.76, trunk: 0.78, neck: 0.72, muzzle: 0.58, paws: 1.3, eyes: 1.25, tail: 0.72, fur: 0.8, bulk: 1.05, withers: 0.85 }, options: { mane: 'none' }, pattern: 'cub', colors: { eyes: '#a98a4a' } },
    young: { label: 'Young male', about: 'Not yet a king: a crest where the mane will be.', size: 0.92, body: { mane: 0.75, bulk: 0.96, legs: 1.05, paws: 1.1 }, options: { mane: 'crest' }, colors: { mane: '#b57a3c', maneDark: '#7a4a28' } },
    white: { label: 'White lion', about: 'Cream and ivory, with pale blue eyes.', body: { bulk: 1.08, head: 1.05, withers: 1.12, mane: 0.9 }, colors: { coat: '#f0e5cf', back: '#d9c8a8', light: '#fffaf0', mane: '#e9d6b0', maneDark: '#bfa277', dark: '#5a4636', eyes: '#86b9dc', nose: '#c98a7e', earIn: '#ecd0bd' } },
    barbary: { label: 'Barbary lion', about: 'The great dark mane of the north, down over the shoulders and along the belly.', size: 1.1, body: { bulk: 1.26, mane: 1.38, head: 1.08, withers: 1.2, legs: 0.95, fur: 0.7 }, options: { mane: 'long' }, colors: { coat: '#b9874c', back: '#8f6233', mane: '#6d4022', maneDark: '#241712', eyes: '#d99a36' } },
    cave: { label: 'Cave lion', about: 'Taller and leaner than any alive, pale as winter, with a ruff for a mane.', size: 1.18, body: { legs: 1.16, bulk: 1.02, mane: 0.7, fur: 1.4, head: 1.04, withers: 1.3, muzzle: 1.12, waist: 0.9, ears: 0.85, paws: 1.1 }, options: { mane: 'ruff' }, pattern: 'mantle', colors: { coat: '#cbb893', back: '#8f7a5a', light: '#f2ead6', mane: '#a08a66', maneDark: '#6d5a40', dark: '#3a2f26', eyes: '#cfa95a' } },
  },
  jawOpen: 8,
  manner: { neck: 2, head: -4, tail: -4, tailRun: 30, wag: 8, wagRate: 0.4, graze: 42 },
  gaits: { ...CAT_GAITS, parade: { ...CAT_GAITS.walk, time: 1.5, stride: 1.5, lift: [0.2, 0.12], carry: 0.01, sway: 0.05, roll: 4.5, bend: 7.5 } },
  clips: { ...CAT_CLIPS, ...bigCat(), ...CLIPS },
  skeleton: (t) => catSkeleton(t, formOf(t)),
  flesh(k) {
    const F = formOf(k.traits);
    catFlesh(k, F);
    maneFlesh(k, F);
  },
  paint(p, c, t) {
    const F = formOf(t), { h, hs, L } = headSpace(t, F), leg = p.part === 'foreleg' || p.part === 'hindleg' || p.part === 'paw', wob = 24 * (noise(p.x, p.y, p.z, 0.06, t.seed) - 0.5);
    if (p.on === 'mane1' || p.on === 'mane2' || p.on === 'mane3') {
      const v = noise(p.x, p.y, p.z, 0.022, 9);
      p.set(c.mane).mix(c.maneDark, p.on === 'mane1' ? 0.1 : p.on === 'mane2' ? 0.42 : 0.85).mix(c.coat, (p.on === 'mane1' ? 0.75 : 0.2) * edge(v, 0.58, 0.1)).tone(0.86 + 0.26 * v);
      return;
    }
    if (p.on === 'fur') return void p.set(c.light).mix(c.coat, p.y > layOf(t, F).low + 0.075 ? 1 : 0.2);
    if (p.on === 'tuft') return void p.set(c.maneDark).mix(c.dark, 0.4);
    if (catTags(p, c)) return;
    p.set(c.coat);
    // darker along the back, pale underneath, inside the legs and at the paws
    if (!leg && p.part !== 'head' && p.part !== 'muzzle') p.mix(c.back, 0.55 * edge(p.round + wob, 58, 16)).mix(c.light, 0.85 * p.under(-34 + wob * 0.5, 14));
    if (leg) p.mix(c.light, 0.6 * edge(-p.nx * p.side + wob * 0.012, 0.42, 0.3)).mix(c.light, p.part === 'paw' ? 0.35 : 0);
    if (t.pattern === 'cub') p.mix(c.back, 0.7 * spots(p, 0.042, 0.3, t.seed) * (leg ? 1 : p.part === 'trunk' ? 1 - 0.6 * edge(p.round, 20, 30) : 0.5));
    // (as they were painted on the walls of caves: a dark mantle over the back with a clean lower edge)
    if (t.pattern === 'mantle' && p.part !== 'head' && p.part !== 'muzzle') p.mix(c.back, 0.75 * edge(p.y + wob * 0.0009 + 0.03 * Math.sin(p.z * 11), layOf(t, F).low + 0.115, 0.012) * (p.part === 'tail' || p.part === 'mane' ? 0 : 1));
    if (p.part === 'mane' && (t.options.mane !== 'crest' || p.round > 52 + wob)) p.set(c.mane).mix(c.maneDark, lerp(0.8, 0.25, p.s)).mix(c.coat, edge(p.z + 0.03 * (noise(p.x, p.y, 0, 0.012, 2) - 0.5), h(0, 0, 0.052)[2], 0.006));
    if (p.part === 'tail') p.mix(c.dark, edge(p.s, 0.9, 0.05));
    catFace(p, c as never, h, hs, L, F);
    if (p.on === 'ear') p.mix(c.dark, 0.9 * edge(noise(p.x, p.y, p.z, 0.02, 3) * 0.1 + 0.3, 0.2, 0.1));
  },
  fur: { len: 0.045, gap: 0.012, much: 0.16, dark: 0.32, light: 0.16 },
  under: { options: { mane: 'none' } },
  parts(k) {
    const F = formOf(k.traits);
    catParts(k, F);
    maneLocks(k, F);
    catFur(k, F, (k.b('fur') - 0.3) * (k.opt('mane') === 'long' ? 0 : 0.75));
    // the tuft at the end of the tail
    const tail = k.skel.roles.tail, a = new Vector3(...k.j(tail[tail.length - 2])), b = new Vector3(...k.j(tail[tail.length - 1])), d = b.clone().sub(a).normalize(), end = b.clone().addScaledVector(d, 0.03 * k.b('tail'));
    for (let i = 0; i < 12; i++) { const q = i * 2.4, r = new Vector3(Math.cos(q), Math.sin(q), 0); r.addScaledVector(d, -r.dot(d)).normalize(); k.lock(end.clone().addScaledVector(d, -0.05 * (i / 12)).addScaledVector(r, 0.008), d.clone().multiplyScalar(1).addScaledVector(r, 0.28 + 0.2 * (i % 3) * 0.5), { len: 0.085 * (0.8 + 0.4 * rnd(i)), wide: 0.02, thick: 0.6, droop: 0.1, skin: k.on(tail[tail.length - 1]), on: 'tuft' }); }
    combed(k);
  },
  channels: { ...CAT_CHANNELS },
  wear: WEAR,
  fine: (_x, y, z, k) => (z > k.j('Head')[2] - 0.02 && y > k.j('Head')[1] - 0.12 ? 2 : 1),
});
