import { Vector3 } from 'three';
import type { Skin } from '../../core/bones';
import { sweep } from '../../core/builder';
import { lerp, smoothstep } from '../../core/math';
import { lathe, sheet } from '../../core/prims';
import { curve, type Kit, turned } from '../kit';
import { cloud, edge, noise } from '../paint';
import type { QuadJoints, V3 } from '../skel';
import { registerSpecies, type WearDef } from '../types';
import { BAMBOO, belt, chinstrap, cloth, earholes, headOf, lips, places, ribbon, roundEar, sitting, spine, tuck, ursidFlesh, ursidParts, ursidSkeleton, URSID_CLIPS, URSID_GAITS, URSID_SLIDERS } from '../ursids';
import { buckle } from '../wear';
import './bear'; // (they wear each other's things)

/** A giant panda's bones as it stands, 1 to 1.5 m: short thick legs, a barrel of a trunk, a great round head carried low. */
const JOINTS: QuadJoints = {
  body: [0.42, 0], loin: [0.42, -0.09], hips: [0.405, -0.175], chest: [0.42, 0.09],
  neck: [[0.43, 0.18], [0.445, 0.225], [0.455, 0.265]], head: [0.465, 0.3], jaw: [0.445, 0.355],
  tail: [[0.395, -0.305], [0.36, -0.33], [0.32, -0.345], [0.275, -0.36], [0.225, -0.375], [0.175, -0.395], [0.125, -0.425]],
  fore: { x: 0.118, foot: 0.112, blade: [0.48, 0.125], shoulder: [0.33, 0.185], elbow: [0.215, 0.11], wrist: [0.078, 0.13], ball: [0.04, 0.174] },
  hind: { x: 0.112, foot: 0.12, hip: [0.33, -0.19], knee: [0.195, -0.115], hock: [0.055, -0.245], ball: [0.042, -0.142] },
  eye: [0.0435, 0.521, 0.414], ear: [[0.064, 0.555, 0.32], [0.08, 0.59, 0.315]],
};
/** The long tail of a red panda, that trails behind it. */
const BRUSH: QuadJoints['tail'] = [[0.4, -0.3], [0.39, -0.345], [0.365, -0.395], [0.335, -0.445], [0.305, -0.497], [0.285, -0.55], [0.275, -0.6]];
const place = places(JOINTS);

const BOTH = ['bear', 'panda'], BRASS = { kind: 'metal', color: '#d0a23f' } as const, HIDE = { kind: 'leather', color: '#6b4128' } as const;
/** A cane of bamboo through points: green joints with a paler ring at every knot. */
function cane(k: Kit, pts: Vector3[], r: number, knots: number, skin: Skin, sink = 'cane'): void {
  const c = curve(pts), n = knots * 6;
  sweep(k.sink(sink), Array.from({ length: n + 1 }, (_, i) => c(i / n)), (f) => { const g = (f * knots) % 1, d = Math.min(g, 1 - g); return r * (1 + 0.16 * Math.exp(-((d / 0.07) ** 2)) - 0.04 * Math.sin(g * Math.PI)); }, skin, { cols: 10, caps: true });
  for (let i = 1; i < knots; i++) { const p = c(i / knots), d = c(i / knots + 0.02).sub(p).normalize(); sweep(k.sink('knot'), [p.clone().addScaledVector(d, -r * 0.16), p, p.clone().addScaledVector(d, r * 0.16)], r * 1.19, skin, { cols: 10, caps: true }); }
}
/** A twig with long narrow leaves. */
function twig(k: Kit, at: Vector3, d: Vector3, len: number, r: number, leaves: number, skin: Skin, seed = 0): void {
  const e = d.clone().normalize(), side = new Vector3(0, 1, 0).cross(e).normalize(), tip = at.clone().addScaledVector(e, len).add(new Vector3(0, -len * 0.12, 0)), pts = [at, at.clone().lerp(tip, 0.5).add(new Vector3(0, len * 0.06, 0)), tip];
  k.spike('cane', pts, r, skin, { tip: 0.4, cols: 6, steps: 5 });
  for (let i = 0; i < leaves; i++) { const f = 0.35 + (0.65 * i) / (leaves - 1), s = i === leaves - 1 ? 0 : i % 2 ? 1 : -1, q = (i * 1.7 + seed) % 1; k.lock(curve(pts)(f), e.clone().addScaledVector(side, 0.85 * s).add(new Vector3(0, 0.35 - 0.6 * q, 0)), { len: len * (0.62 + 0.25 * q), wide: len * 0.105, thick: 0.13, belly: 0.4, droop: 0.35, points: 5, skin, sink: i % 3 === 1 ? 'young' : 'leaf' }); }
}
const LEAVES = { cane: { kind: 'plastic', color: '#7fa33f' }, knot: { kind: 'plastic', color: '#c9cf86' }, leaf: { kind: 'cloth', color: '#4f8a3a' }, young: { kind: 'cloth', color: '#86b84a' } } as const;

const WEAR: WearDef[] = [
  {
    id: 'panda-bamboo', label: 'Bamboo cane', about: 'A cane of bamboo between the teeth, bitten off at one end, in leaf at the other.', slot: 'face', for: BOTH,
    channels: { ...LEAVES, pith: { kind: 'plastic', color: '#eee8bf' } },
    build(k) {
      const a = k.need('mouth'), s = k.on(a.bone), u = a.r, r = u * 0.24, at = (x: number, y: number, z = 0) => a.at.clone().add(new Vector3(x * u, (y + 0.1) * u, z * u)), line = [at(-2.6, -0.2, 0.1), at(-1.2, 0, 0.06), at(0.4, 0.1, 0), at(2, 0.05, -0.1), at(3.9, -0.12, -0.3)];
      cane(k, line, r, 5, s);
      // the end it has bitten off: splinters round the pale pith
      const e = line[0], d = line[0].clone().sub(line[1]).normalize();
      k.bead('pith', e.clone().addScaledVector(d, r * 0.55), [r * 0.7, r * 0.82, r * 0.82], s, { rows: 6, cols: 10 });
      for (let i = 0; i < 7; i++) { const q = i * 0.9, o = new Vector3(0, Math.cos(q), Math.sin(q)); k.spike('cane', [e.clone().addScaledVector(o, r * 0.72), e.clone().addScaledVector(o, r * 0.86).addScaledVector(d, r * 0.6), e.clone().addScaledVector(o, r * (0.85 + 0.2 * (i % 2))).addScaledVector(d, r * (0.95 + 0.6 * ((i * 0.6) % 1)))], r * 0.3, s, { flat: 0.5, cols: 5, steps: 3 }); }
      twig(k, at(3.8, -0.08, -0.28), new Vector3(1, 0.25, -0.35), u * 2.3, r * 0.5, 6, s);
      twig(k, at(2.85, 0.12, -0.18), new Vector3(0.5, 1, 0.35), u * 1.7, r * 0.4, 5, s, 0.4);
      twig(k, at(1.95, -0.1, -0.1), new Vector3(0.7, -0.75, 0.5), u * 1.35, r * 0.35, 4, s, 0.7);
    },
  },
  {
    id: 'panda-spectacles', label: 'Reading glasses', about: 'Round brass spectacles on the bridge of the nose, on a cord round the neck of a scholar.', slot: 'face', for: BOTH,
    channels: { frame: BRASS, glass: { kind: 'plastic', color: '#f2fafd' }, cord: { kind: 'braid', color: '#a8322f' } },
    build(k) {
      const hs = headOf(k.traits), h = k.local('Head', hs), s = k.on('Head'), R = 0.0255 * hs, w = 0.0034 * hs, bridge = k.flesh.onto(h(0, 0.052, 0.14)).p;
      k.sides((x) => {
        const c = new Vector3(...h(0.0445 * x, 0.053, 0.131)), n = new Vector3(0.3 * x, 0.06, 1).normalize(), a = new Vector3(0, 1, 0).cross(n).normalize(), b = new Vector3().crossVectors(n, a), at = (q: number, f = 1) => c.clone().addScaledVector(a, Math.cos(q) * R * f).addScaledVector(b, Math.sin(q) * R * f);
        // (clear of the brow and the cheek wherever they stand out)
        for (let i = 0; i < 12; i++) { const p = at((i / 12) * Math.PI * 2), q = k.flesh.onto(p), d = p.clone().sub(q.p).dot(q.n); if (d < w * 1.2 && q.n.dot(n) > 0.1) c.addScaledVector(n, (w * 1.2 - d) / Math.max(0.35, q.n.dot(n))); }
        sweep(k.sink('frame'), Array.from({ length: 26 }, (_, i) => at((i / 26) * Math.PI * 2)), w, s, { closed: true, cols: 7, up: n });
        // (no pane over the eye, only the light on it)
        for (const [f, q0, q1, g] of [[0.76, 1.75, 2.95, 0.11], [0.48, 2.0, 2.7, 0.07]]) sweep(k.sink('glass'), Array.from({ length: 9 }, (_, i) => at(lerp(q0, q1, i / 8), f).addScaledVector(n, w * 0.3)), (v) => [w * 0.12, R * g * Math.sin(Math.PI * (0.06 + 0.88 * v))], s, { cols: 6, caps: true, up: n });
        const inner = at(x > 0 ? Math.PI * 0.93 : Math.PI * 0.07), top = bridge.clone().add(new Vector3(0.004 * hs * x, 0.006 * hs, 0.003 * hs));
        k.cord('frame', [inner, inner.clone().lerp(top, 0.6).add(new Vector3(0, 0.003 * hs, 0)), top, top.clone().setX(-top.x * 0.2)], w * 0.95, s, { cols: 6 });
        // the arm goes back under the ear and ends in a hook; the cord hangs from it
        const o = at(x > 0 ? 0.08 : Math.PI - 0.08), arm = [o, ...[[0.075, 0.095], [0.094, 0.062], [0.1, 0.02], [0.092, -0.008]].map(([X, z], i) => { const q = k.flesh.onto(h(X * x, 0.062 - 0.004 * i, z)); return q.p.addScaledVector(q.n, w * (1.4 + i)); })];
        k.cord('frame', arm, w * 0.8, s, { cols: 6 });
        k.bead('frame', o, w * 1.5, s, { rows: 5, cols: 7 });
        tuck(k, arm.slice(1), 0.018 * hs);
        const e = arm[4], back = new Vector3(...h(0, 0.02, -0.05)), low = [0.35, 0.7, 1].map((f) => { const q = k.flesh.onto(e.clone().lerp(back, f).add(new Vector3(0.05 * hs * x * Math.sin(f * Math.PI), -0.045 * hs * Math.sin(f * Math.PI * 0.8), 0))); return q.p.addScaledVector(q.n, 0.008 * hs); });
        tuck(k, low, 0.024 * hs);
        k.cord('cord', [e, ...low], w * 0.8, k.skinAt, { cols: 5 });
      });
    },
  },
  {
    id: 'panda-strawhat', label: 'Straw hat', about: 'A wide plaited hat with a frayed brim and a ribbon; the ears come up through it.', slot: 'head', for: BOTH,
    channels: { straw: { kind: 'straw', color: '#dcb765' }, edge: { kind: 'straw', color: '#b98f42' }, band: { kind: 'cloth', color: '#b43a34' }, flower: { kind: 'cloth', color: '#f4ecd8' }, heart: { kind: 'cloth', color: '#e9ab2c' }, cord: { kind: 'braid', color: '#8a3a30' } },
    build(k) {
      const hs = headOf(k.traits), s = k.on('Head'), e = k.b('ears'), W = 0.142 + 0.018 * e, m = k.stand('hat', { scale: hs, up: -0.012 * hs, ahead: -0.02 * hs, tilt: -7 }), wave = (p: Vector3, a: number) => { const d = Math.hypot(p.x, p.z), v = Math.max(0, d - 0.066) / (W - 0.066); p.y += 0.008 * v * Math.sin(a * 3 + 0.6) - 0.016 * v * v; }, at = (a: number, r: number, y: number) => { const p = new Vector3(Math.cos(a) * r, y, Math.sin(a) * r); wave(p, a); return p.applyMatrix4(m); };
      // the crown and the brim, plaited round and round
      const prof: [number, number][] = [[0, 0.066], [0.03, 0.065], [0.05, 0.058], [0.058, 0.044], [0.062, 0.02], [0.066, 0.004]];
      for (let i = 1; i <= 7; i++) prof.push([lerp(0.066, W, i / 7), 0.003 + 0.0016 * (i % 2)]);
      lathe(k.sink('straw'), turned([...prof, [W, -0.002], [0.066, -0.002]]), m, s, { cols: 40, warp: wave });
      for (const f of [0.28, 0.55, 0.8]) sweep(k.sink('edge'), Array.from({ length: 44 }, (_, i) => at((i / 44) * Math.PI * 2, lerp(0.066, W, f), 0.0048)), 0.0012 * hs, s, { closed: true, cols: 4 });
      sweep(k.sink('edge'), Array.from({ length: 48 }, (_, i) => at((i / 48) * Math.PI * 2, W, 0.001)), 0.0034 * hs, s, { closed: true, cols: 6 });
      for (let i = 0; i < 30; i++) { const a = i * 2.39996, p = at(a, W * 0.985, 0.001), q = at(a + 0.12 * Math.sin(i * 5), W * 1.12, -0.004 + 0.008 * Math.sin(i * 3)); k.lock(p, q.sub(p), { len: hs * (0.012 + 0.012 * ((i * 0.618) % 1)), wide: 0.0015 * hs, thick: 0.8, points: 3, skin: s, sink: 'straw' }); }
      lathe(k.sink('band'), [[0.066, 0.004], [0.0685, 0.0055], [0.0655, 0.021], [0.062, 0.0225]], m, s, { cols: 32, warp: wave });
      earholes(k, 'edge', 0.0042 * hs, 0.15);
      // a daisy in the ribbon
      const c = at(0.95, 0.071, 0.016), o = at(0.95, 0.2, 0.05).sub(c).normalize(), u = new Vector3(0, 1, 0).cross(o).normalize(), v = new Vector3().crossVectors(o, u);
      for (let i = 0; i < 9; i++) { const q = (i / 9) * Math.PI * 2; k.lock(c, u.clone().multiplyScalar(Math.cos(q)).addScaledVector(v, Math.sin(q)).addScaledVector(o, 0.25), { len: 0.0165 * hs, wide: 0.0048 * hs, thick: 0.25, belly: 0.65, points: 3, flat: o.clone().cross(u.clone().multiplyScalar(Math.cos(q)).addScaledVector(v, Math.sin(q))), skin: s, sink: 'flower' }); }
      k.bead('heart', c.clone().addScaledVector(o, 0.003 * hs), 0.0055 * hs, s, { rows: 5, cols: 8 });
      chinstrap(k, 'cord', 0.0065, 62);
    },
  },
  {
    id: 'panda-cape', label: "Wanderer's cape", about: 'A wide cape from the shoulders over the rump, with a high collar, a gold hem and a jade clasp.', slot: 'body', for: BOTH,
    channels: { cloth: { kind: 'cloth', color: '#a62f2b' }, lining: { kind: 'cloth', color: '#e0b04a' }, hem: { kind: 'cloth', color: '#e0b04a' }, clasp: BRASS, jade: { kind: 'glass', color: '#3f9a72' } },
    build(k) {
      const g = k.need('girth'), r = g.r, t = r * 0.045, skin = k.trunkAt, R = 18, C = 30, grid = cloth(k, 'cloth', spine(k, 0.02, 0.97, 8), { reach: (f) => r * (1.95 - 1.1 * smoothstep(0.55, 1, f) + 0.06 * Math.cos(f * Math.PI * 7)), off: t * 0.8, thick: t, hem: 'hem', rows: R, cols: C, flare: 0.16 }), L = grid[0].length - 1;
      // folds pressed into it, and a row of gold inside the hem
      const lift = (p: Vector3, d: number) => { const q = k.flesh.onto(p, true); return p.clone().addScaledVector(q.n, d); };
      for (const [i0, j0, i1, j1] of [[15, 11, 2, 9], [15, 9, 4, 5], [14, 7, 8, 3.5], [16, 12.5, 6, 12.5]]) for (const m of [0, 1]) {
        const line = Array.from({ length: 7 }, (_, n) => { const f = n / 6, j = lerp(j0, j1, f * f), a = grid[Math.round(lerp(i0, i1, f))], J = m ? L - j : j; return lift(a[Math.floor(J)].clone().lerp(a[Math.min(L, Math.floor(J) + 1)], J % 1), -t * 0.1); });
        ribbon(k, 'cloth', line, (f) => r * 0.05 * Math.pow(Math.sin(Math.PI * Math.min(0.97, f + 0.03)), 0.8), t * 0.55, new Vector3(m ? -0.7 : 0.7, 0.7, 0), skin);
      }
      k.cord('hem', [...grid.slice(1, R - 1).map((row) => lift(row[2], t * 0.3))], t * 0.55, skin, { cols: 5 });
      k.cord('hem', [...grid.slice(1, R - 1).map((row) => lift(row[L - 2], t * 0.3))], t * 0.55, skin, { cols: 5 });
      // the collar stands up behind the head, open in front, where the clasp holds it
      const a = k.need('neck'), at = a.at.clone().addScaledVector(a.ahead, -a.r * 0.42), N = 40, arc = 128, ring = k.ring(at, a.ahead, 72), pick = (u: number) => { const f = (((lerp(-arc, arc, u) / 360) * 72) + 72) % 72, i = Math.floor(f); return { p: ring[i % 72].p.clone().lerp(ring[(i + 1) % 72].p, f - i), n: ring[i % 72].n.clone().lerp(ring[(i + 1) % 72].n, f - i).normalize() }; };
      const col = (u: number, v: number, d: number) => { const q = pick(u), w = 1 - Math.pow(Math.abs(u * 2 - 1), 3) * 0.7; return q.p.addScaledVector(q.n, t * 1.5 + d + a.r * 0.34 * v * w).addScaledVector(a.ahead, a.r * w * (0.42 * v - 0.2 * (1 - v)) - d * 0.4); }, sk = (_p: Vector3, u: number) => k.skinAt(pick(u).p);
      sheet(k.sink('cloth'), 5, N, (u, v, out) => out.copy(col(u, v, t)), sk, (p) => p.clone().sub(at), false);
      sheet(k.sink('lining'), 5, N, (u, v, out) => out.copy(col(u, v, 0)), sk, (p) => at.clone().sub(p), false);
      const rim = Array.from({ length: 44 }, (_, i) => i / 43);
      sweep(k.sink('hem'), rim.map((u) => col(u, 1, t * 0.5)), t * 0.75, (_p, f) => sk(at, f), { cols: 6, caps: true });
      tuck(k, rim.flatMap((u) => [col(u, 0, 0), col(u, 0.25, 0), col(u, 0.5, 0)]), a.r * 0.24);
      const e = [col(0, 0.5, t), col(1, 0.5, t)], mid = k.ring(at, a.ahead, 24)[12], c = mid.p.clone().addScaledVector(mid.n, t * 2.4), s = k.skinAt(c);
      for (const p of e) { const q = k.flesh.onto(p.clone().lerp(c, 0.5)); k.cord('clasp', [p, q.p.addScaledVector(q.n, t * 1.8), c], t * 0.55, k.skinAt, { cols: 6 }); k.bead('clasp', p, a.r * 0.075, k.skinAt(p), { rows: 6, cols: 9 }); }
      const turn: V3 = [(-Math.asin(mid.n.y) * 180) / Math.PI, 0, 0];
      k.bead('clasp', c, [a.r * 0.17, a.r * 0.17, a.r * 0.05], s, { rows: 6, cols: 16, turn });
      k.bead('jade', c.clone().addScaledVector(mid.n, a.r * 0.03), [a.r * 0.115, a.r * 0.115, a.r * 0.055], s, { rows: 6, cols: 14, turn });
    },
  },
  {
    id: 'panda-bell', label: 'Bell and tassel', about: 'A twisted red cord with a big round bell and a silk tassel, for luck.', slot: 'neck', for: BOTH,
    channels: { cord: { kind: 'braid', color: '#c0302b' }, bell: BRASS, dark: { kind: 'rubber', color: '#2b1f18' }, jade: { kind: 'glass', color: '#3f9a72' }, tassel: { kind: 'knit', color: '#c0302b' } },
    build(k) {
      const a = k.need('neck'), r = a.r * 0.066, N = 72, ring = k.ring(a.at, a.ahead, N), low = ring[N / 2], s = k.skinAt(low.p);
      tuck(k, ring.flatMap((q, i) => [q.p, q.p.clone().lerp(ring[(i + 1) % N].p, 0.5)]), a.r * 0.2);
      for (const w of [0, 1]) sweep(k.sink('cord'), ring.map((q, i) => { const v = (i / N) * Math.PI * 2 * 14 + w * Math.PI; return q.p.clone().addScaledVector(q.n, r * (1.3 + 0.75 * Math.cos(v))).addScaledVector(a.ahead, r * 0.75 * Math.sin(v)); }), r, (p) => k.skinAt(p), { closed: true, cols: 6 });
      for (const i of [-9, 9]) { const q = ring[N / 2 + i]; k.bead('jade', q.p.clone().addScaledVector(q.n, r * 1.3), r * 2.1, k.skinAt(q.p), { rows: 7, cols: 10 }); for (const x of [-1, 1]) { const e = ring[N / 2 + i + x * 3]; k.bead('bell', e.p.clone().addScaledVector(e.n, r * 1.3), r * 1.6, k.skinAt(e.p), { rows: 6, cols: 9 }); } }
      // the bell: two halves with a rib, a slit below, on a loop
      const R = a.r * 0.26, c = low.p.clone().add(new Vector3(0, -R * 0.95, R * 0.75)).addScaledVector(low.n, r), at = (x: number, y: number, z: number) => new Vector3(x, y, z).multiplyScalar(R).add(c);
      k.cord('cord', [low.p.clone().addScaledVector(low.n, r * 1.4), at(0, 1.35, 0), at(0, 1.02, 0)], r * 0.9, s, { cols: 6 });
      sweep(k.sink('bell'), Array.from({ length: 12 }, (_, i) => at(Math.cos((i / 6) * Math.PI) * 0.2, 1.14 + Math.sin((i / 6) * Math.PI) * 0.2, 0)), R * 0.06, s, { closed: true, cols: 5 });
      k.bead('bell', c, R, s, { rows: 12, cols: 20 });
      sweep(k.sink('bell'), Array.from({ length: 24 }, (_, i) => at(Math.cos((i / 12) * Math.PI) * 1.02, -0.05, Math.sin((i / 12) * Math.PI) * 1.02)), () => [R * 0.09, R * 0.075], s, { closed: true, cols: 6 });
      k.cord('dark', Array.from({ length: 7 }, (_, i) => { const q = ((i - 3) / 3) * 0.95; return at(Math.sin(q) * 0.985, -0.42 - 0.12 * Math.cos(q), Math.sqrt(Math.max(0, 1 - 0.27 - Math.sin(q) ** 2 * 0.72)) * 0.985); }), R * 0.06, s, { cols: 5 });
      for (const x of [1, -1]) { const q = Math.sin(x * 0.95), z = Math.sqrt(Math.max(0, 1 - 0.23 - q * q * 0.72)); k.bead('dark', at(q * 0.985, -0.49, z * 0.97), R * 0.12, s, { rows: 6, cols: 9 }); }
      // the tassel under it
      k.bead('jade', at(0, -1.14, 0), R * 0.2, s, { rows: 6, cols: 9 });
      k.bead('tassel', at(0, -1.42, 0), [R * 0.17, R * 0.19, R * 0.17], s, { rows: 6, cols: 9 });
      for (let i = 0; i < 13; i++) { const q = i * 2.4, w = 0.22 * Math.sqrt(i / 12); k.lock(at(Math.cos(q) * w * 0.4, -1.45, Math.sin(q) * w * 0.4), new Vector3(Math.cos(q) * w, -1, Math.sin(q) * w), { len: R * (1.05 + 0.1 * Math.sin(i * 5)), wide: R * 0.075, thick: 0.9, belly: 0.75, points: 3, skin: s, sink: 'tassel' }); }
      sweep(k.sink('bell'), Array.from({ length: 12 }, (_, i) => at(Math.cos((i / 6) * Math.PI) * 0.16, -1.54, Math.sin((i / 6) * Math.PI) * 0.16)), R * 0.035, s, { closed: true, cols: 5 });
    },
  },
  {
    id: 'panda-basket', label: 'Bamboo basket', about: 'A plaited carrying basket, lashed on the back, full of canes, leaves and two peaches.', slot: 'back', for: BOTH,
    channels: { ...LEAVES, wicker: { kind: 'braid', color: '#c79a55' }, hoop: { kind: 'straw', color: '#8d5f2f' }, pad: { kind: 'cloth', color: '#3f5f7d' }, hem: { kind: 'cloth', color: '#e6d3a4' }, strap: HIDE, metal: BRASS, peach: { kind: 'skin', color: '#ef9a62' } },
    build(k) {
      const g = k.need('girth'), r = g.r, t = r * 0.05, top = k.flesh.hit(spine(k, 0.34, 0.58, 3)[1], [0, 1, 0], 2, true)!, s = k.trunkAt(top), at = (x: number, y: number, z: number) => new Vector3(top.x + x * r, top.y + y * r, top.z + z * r), sq = (a: number, e = 5) => Math.pow(Math.abs(Math.cos(a)) ** e + Math.abs(Math.sin(a)) ** e, -1 / e);
      cloth(k, 'pad', spine(k, 0.24, 0.68, 5), { reach: r * 0.95, off: t * 0.6, thick: t * 1.3, rows: 8, cols: 18, hang: false, hem: 'hem' });
      // the basket: square below, round at its rim, wider above, woven in and out of its stakes
      const H = 0.98, wall = (a: number, v: number, d = 0) => { const w = lerp(0.42, 0.56, v) + 0.05 * Math.sin(v * Math.PI) + d, q = lerp(sq(a), 1, v); return at(Math.sin(a) * w * q, 0.1 + v * H, Math.cos(a) * w * q * 1.08); }, W = 44;
      sheet(k.sink('wicker'), 14, W, (u, v, out) => { const i = Math.round(u * W), j = Math.round(v * 14); out.copy(wall(u * Math.PI * 2, v, 0.016 * ((i >> 1) + j) % 2 ? 0.012 : -0.008)); }, () => s, (p) => p.clone().sub(at(0, 0.6, 0)).setY(0), true);
      sheet(k.sink('hoop'), 6, W, (u, v, out) => out.copy(wall(u * Math.PI * 2, 1 - v * 0.5, -0.045)), () => s, (p) => at(0, 0.6, 0).sub(p), true);
      for (const [v, w] of [[0.02, 0.05], [0.5, 0.028], [0.97, 0.05], [1.03, 0.034]]) sweep(k.sink('hoop'), Array.from({ length: 36 }, (_, i) => wall((i / 36) * Math.PI * 2, v, 0.012)), () => [r * w, r * w * 1.1], s, { closed: true, cols: 7 });
      for (let i = 0; i < 11; i++) k.cord('hoop', [0, 0.35, 0.7, 1].map((v) => wall((i / 11) * Math.PI * 2, v, 0.018)), r * 0.02, s, { cols: 5 });
      // what is in it
      k.bead('leaf', at(0, 0.82, 0), [r * 0.5, r * 0.14, r * 0.54], s, { rows: 6, cols: 14, warp: (p) => { p.y += 0.25 * Math.sin(p.x * 9) * Math.cos(p.z * 8); } });
      [[-0.2, -0.22, -0.16, -0.25, 1.95], [0.1, -0.28, 0.12, -0.4, 2.2], [0.27, -0.08, 0.36, -0.12, 1.75], [-0.05, -0.02, -0.03, 0.02, 1.6]].forEach(([x, z, dx, dz, h], i) => {
        const foot = at(x, 0.7, z), end = at(x + dx, h, z + dz);
        cane(k, [foot, foot.clone().lerp(end, 0.5), end], r * (0.062 - 0.006 * i), 4, s);
        const d = end.clone().sub(foot).normalize();
        twig(k, end.clone().addScaledVector(d, -r * 0.02), d.clone().add(new Vector3(0.4 * Math.sin(i * 2.1), 0.15, 0.4 * Math.cos(i * 2.1))), r * 0.5, r * 0.025, 5, s, i * 0.3);
        twig(k, foot.clone().lerp(end, 0.75), new Vector3(Math.cos(i * 2.6), 0.6, Math.sin(i * 2.6)), r * 0.4, r * 0.02, 4, s, i * 0.5);
      });
      for (const [x, z] of [[0.18, 0.28], [-0.18, 0.3]]) { k.bead('peach', at(x, 1.0, z), [r * 0.155, r * 0.15, r * 0.155], s, { rows: 9, cols: 14, warp: (p) => { p.multiplyScalar(1 - 0.1 * Math.exp(-((p.x / 0.16) ** 2)) * (p.z > 0 ? 1 : 0)); if (p.y > 0.8) p.y -= 0.12; } }); k.lock(at(x, 1.13, z), new Vector3(x * 2, 0.5, 0.6), { len: r * 0.17, wide: r * 0.045, thick: 0.15, belly: 0.5, skin: s, sink: 'leaf' }); }
      // lashed on: two girths over its foot, one round the breast
      for (const x of [1, -1]) for (const z of [-0.2, 0.2]) { k.cord('strap', [wall(x * (Math.PI / 2) + z * x, 0.5, 0.03), wall(x * (Math.PI / 2) + z * x, 0.2, 0.05), at(x * 0.6, 0.0, z * 1.2), at(x * 0.78, -0.2, z * 1.25)], [r * 0.022, r * 0.05], s, { cols: 6 }); buckle(k, 'metal', { p: wall(x * (Math.PI / 2) + z * x, 0.28, 0.07), n: new Vector3(x, 0, 0) }, r * 0.1, new Vector3(0, 1, 0), s); }
      const b = belt(k, 'strap', [0, g.at.y, top.z - r * 0.05], [0, 0, 1], { wide: r * 0.17, thick: t, off: t * 0.5 }), q = b[Math.round(b.length * 0.3)];
      buckle(k, 'metal', q, r * 0.2, new Vector3(0, 1, 0), k.trunkAt(q.p));
      const N = k.j('Neck1'), f = belt(k, 'strap', [0, N[1] - 0.045, N[2] - 0.085], [0, 0.72, 1], { wide: r * 0.15, thick: t, off: t * 0.5, limbs: true }), e = f[Math.round(f.length * 0.36)];
      buckle(k, 'metal', e, r * 0.18, new Vector3(0, 1, 0), k.skinAt(e.p));
    },
  },
];

registerSpecies({
  id: 'panda',
  label: 'Panda',
  about: 'Round, black and white, and busy with its bamboo.',
  group: 'forest',
  plan: 'quadruped',
  scale: 1.5,
  sliders: { ...URSID_SLIDERS, tail: { label: 'Tail', min: 0.5, max: 1.4 } },
  options: { ears: { label: 'Ears', values: ['round', 'pointed'] }, tail: { label: 'Tail', values: ['stump', 'brush'] } },
  patterns: ['panda', 'red', 'plain'],
  colors: { coat: '#f3eee2', dark: '#262226', light: '#fbf8f0', mark: '#fbf8f0', muzzle: '#f3eee2', eyes: '#6b3b1c', nose: '#1b1718', ear: '#141113', mouth: '#40201f' },
  breeds: {
    giant: { label: 'Giant panda', about: 'Black and white and as round as they come.', body: { cheeks: 1.5, muzzle: 0.62, brow: 1.15, hump: 0.25, ears: 1.2, belly: 1.6, claws: 0.55, head: 1.12, bulk: 1.05 } },
    qinling: { label: 'Qinling panda', about: 'The rare brown one: smaller, with a rounder head.', size: 0.9, body: { cheeks: 1.7, muzzle: 0.5, brow: 1.5, hump: 0.1, ears: 1.05, belly: 1.8, claws: 0.5, head: 1.18, legs: 0.88 }, colors: { coat: '#ecdcc0', dark: '#7a5236', light: '#f6ecd8', mark: '#f6ecd8', muzzle: '#ecdcc0', ear: '#4b2f20' } },
    elder: { label: 'Elder panda', about: 'The big ancestor, lean and long in the leg.', size: 1.18, body: { cheeks: 1.15, muzzle: 0.95, brow: 0.6, hump: 0.9, ears: 0.95, belly: 0.5, claws: 1.1, head: 0.98, legs: 1.15, trunk: 1.12, bulk: 1.08, fur: 1.4 }, colors: { coat: '#e2d9c6', dark: '#2c2523' } },
    snow: { label: 'Snow panda', about: 'White from ear to toe, with red eyes.', size: 0.95, body: { cheeks: 1.4, muzzle: 0.7, brow: 1, hump: 0.2, ears: 1.35, belly: 1, claws: 0.6, head: 1.08, fur: 1.5, neck: 0.8 }, pattern: 'plain', colors: { coat: '#f7f3ea', dark: '#e3d8c4', light: '#ffffff', mark: '#ffffff', muzzle: '#f7efe4', eyes: '#c0504a', nose: '#c98a86', ear: '#d9a9a0' } },
    cub: { label: 'Panda cub', about: 'A ball with ears that rolls more than it walks.', size: 0.42, body: { cheeks: 1.35, muzzle: 0.5, brow: 1.4, hump: 0, ears: 1.35, belly: 2, claws: 0.3, head: 1.5, legs: 0.7, trunk: 0.8, neck: 0.65, paws: 1.1, fur: 0.9 } },
    red: { label: 'Red panda', about: 'The other panda: small and russet, with a white face and a long ringed tail.', size: 0.42, body: { cheeks: 1.2, muzzle: 0.48, brow: 1, hump: 0, ears: 1.3, belly: 0.6, claws: 0.6, head: 1.22, legs: 0.78, trunk: 1.1, bulk: 0.82, neck: 0.75, paws: 0.9, fur: 1.1, tail: 1.1 }, options: { ears: 'pointed', tail: 'brush' }, pattern: 'red', colors: { coat: '#b4502a', dark: '#2a1a17', light: '#d98848', mark: '#f8ecd8', muzzle: '#f8ecd8', eyes: '#4a2a18', ear: '#5b2f22' } },
  },
  jawOpen: 9,
  manner: { neck: -3, head: 0, tail: 0, tailRun: 0, wag: 3, wagRate: 0.4, graze: 50 },
  gaits: URSID_GAITS,

  skeleton: (t) => (t.options.tail === 'brush' ? ursidSkeleton({ ...JOINTS, tail: BRUSH }, t, 1.5 * t.body.tail) : ursidSkeleton(JOINTS, t, 0.42 * t.body.tail)),
  flesh(k) {
    const brush = k.opt('tail') === 'brush', names = k.skel.roles.tail, at = names.map((n) => k.j(n)), end = at[at.length - 1], root = at[0], fur = k.b('fur');
    ursidFlesh(k, (f) => {
      if (brush) f.limb('tail', 0.03, () => f.tube({ part: 'tail', bones: ['Hips', ...names], k: 0.02, keys: [
        { p: [0, root[1] + 0.01, root[2] + 0.05], r: 0.04 },
        ...at.map((p, i) => ({ p, r: (0.04 + 0.036 * Math.sin((Math.PI * (i + 0.6)) / at.length)) * (0.75 + 0.25 * fur) })),
        { p: [0, end[1] - 0.005, end[2] - 0.075 * k.b('tail')] as V3, r: 0.03 },
      ] }));
      else f.tube({ part: 'tail', bones: ['Hips', ...names], k: 0.03, keys: [{ p: [0, root[1] - 0.005, root[2] + 0.02], r: 0.045 }, { p: root, r: 0.042 }, { p: end, r: 0.03 }] });
    });
    const hs = headOf(k.traits), h = k.local('Head', hs), e = k.b('ears');
    if (k.opt('ears') === 'round') roundEar(k, h(0.074 + 0.006 * e, 0.1 + 0.012 * e, 0.012), 0.033 * e * hs, 20, 0.5);
    else k.flesh.both(() => {
      const f = k.flesh, a = h(0.066, 0.075, 0.012), b = h(0.084 + 0.012 * e, 0.085 + 0.03 * e, 0.01), t = h(0.094 + 0.02 * e, 0.085 + 0.058 * e, 0.014);
      f.tube({ part: 'ear', bones: ['LeftEar'], side: [1, -0.35, -0.3], k: 0.014, keys: [{ p: a, r: [0.034 * e * hs, 0.02 * hs] }, { p: b, r: [0.03 * e * hs, 0.0145 * hs] }, { p: t, r: [0.0165 * e * hs, 0.008 * hs] }] });
      f.dig({ cut: 'ear', side: [1, -0.35, -0.3], k: 0.005, keys: [{ p: [a[0] + 0.012 * hs, a[1] + 0.012 * hs, a[2] + 0.017 * hs], r: [0.018 * e * hs, 0.012 * hs] }, { p: [b[0] + 0.004 * hs, b[1], b[2] + 0.0145 * hs], r: [0.018 * e * hs, 0.011 * hs] }, { p: [t[0], t[1] - 0.012 * hs, t[2] + 0.01 * hs], r: [0.004 * hs, 0.005 * hs] }] });
    });
  },
  paint(p, c, t) {
    const { h, hs, j } = place(t), pat = t.pattern, leg = p.part === 'foreleg' || p.part === 'hindleg', foot = p.part === 'paw', ear = p.part === 'ear', head = p.part === 'head' || p.part === 'cheek' || p.part === 'muzzle' || ear, n = cloud(p.x, p.y, p.z, 0.06, t.seed) - 0.5, x = Math.abs(p.x);
    p.set(c.coat);
    if (pat === 'plain') {
      if (!head) p.mix(c.dark, 0.7 * edge(-p.round + 60 * n, 46, 14));
      p.mix(c.light, 0.8 * edge(p.round + 80 * n, 40, 14));
      if (ear) p.mix(c.dark, 0.6);
    } else if (pat === 'panda') {
      if (!head && !leg && !foot) p.mix(c.light, 0.5 * edge(p.round + 80 * n, 50, 14));
      // the black vest: up the forelegs, over the shoulders, across the breast
      const [, sy, sz] = j('LeftUpperArm'), [, cy, cz] = j('Chest'), up = Math.min(1, Math.max(0, (p.y - sy) / (cy + 0.09 - sy))), mid = sz - 0.03 + (cz + 0.055 - sz + 0.03) * up, wide = 0.105 - 0.045 * up + (p.z < mid ? 0.05 * edge(sy + 0.05 - p.y, 0.05, 0.045) : 0); // (wider low behind the foreleg: that skin goes up with a raised arm)
      const py = p.on === 'lock' ? p.y - 0.045 : p.y, vest = 1 - edge(Math.abs(p.z - mid) + 0.07 * n, wide, 0.008), breast = py < cy - 0.03 && p.z > mid ? 1 - edge(py + 0.06 * n, cy - 0.055, 0.008) : 0;
      if (p.part === 'foreleg' || foot) p.set(c.dark);
      else if (p.part === 'hindleg') p.mix(c.dark, 1 - edge(p.y + 0.05 * n, j('LeftThigh')[1] - 0.055, 0.008));
      else if (!head) p.mix(c.dark, Math.max(vest, breast));
      if (ear) p.set(c.dark);
      if (head && !ear) {
        // the patches hang from the inner corner of the eye out and down
        const e = h(0.0435, 0.056, 0.112), u = (x - e[0]) / hs, v = (p.y - e[1]) / hs, a = 0.85, r = u * Math.cos(a) - v * Math.sin(a), q = u * Math.sin(a) + v * Math.cos(a), d = Math.hypot((r - 0.0095) / 0.034, q / (0.0225 + 0.18 * Math.max(-0.02, Math.min(0.03, r))));
        if (p.on === 'lid') p.set(c.dark);
        else if (p.z > h(0, 0, 0.055)[2]) p.mix(c.dark, 1 - edge(d + 0.35 * n, 1, 0.12));
      }
    } else {
      // a red panda: russet over black, a white mask with a russet tear, a ringed tail
      if (!head) p.mix(c.light, 0.45 * edge(p.round + 80 * n, 40, 16)).mix(c.dark, edge(-p.round + 40 * n, 24, 10));
      if (leg) p.set(c.coat).mix(c.dark, edge(p.s + 0.4 * n, 0.3, 0.06));
      if (foot) p.set(c.dark);
      if (p.part === 'tail') { const f = Math.floor(p.s * 11 + 0.5 * n); p.set(f % 2 ? c.mark : c.coat).mix(c.light, f % 2 ? 0.45 : 0); if (p.s > 0.92) p.set(c.dark); }
      if (ear) p.set(c.mark).mix(c.coat, edge(p.y, h(0, 0.1, 0)[1], 0.01) * edge(-p.nz, 0.1, 0.1));
      if (head && !ear) {
        const e = h(0.0435, 0.056, 0.112), eye = Math.hypot(x - e[0], p.y - e[1]) / hs, m = h(0, -0.004, 0.13), snout = Math.hypot(p.x - m[0], (p.y - m[1]) * 1.1, (p.z - m[2]) * 0.8) / hs;
        const browy = Math.hypot(x - h(0.05, 0, 0)[0], (p.y - h(0, 0.092, 0)[1]) * 1.5) / hs, cheek = Math.hypot(x - h(0.09, 0, 0)[0], p.y - h(0, 0.018, 0)[1]) / hs, tear = p.from([h(0.0435, 0.05, 0.112), h(0.056, 0.01, 0.1), h(0.05, -0.04, 0.07)], true) / hs;
        p.mix(c.mark, 1 - edge(snout + 0.06 * n, 0.066, 0.008)).mix(c.mark, (1 - edge(browy + 0.08 * n, 0.029, 0.006)) * edge(p.nz, 0.1, 0.1)).mix(c.mark, (1 - edge(cheek + 0.08 * n, 0.047, 0.008)));
        p.mix(c.coat, 1 - edge(eye, 0.0185, 0.005)).mix(c.coat, (1 - edge(tear + 0.05 * n, 0.0125, 0.005))).mix(c.dark, 0.9 * edge(-p.ny, 0.72, 0.1) * (p.part === 'muzzle' ? 0 : 1));
      }
    }
    if ((p.part === 'muzzle' || p.part === 'cheek') && !p.on) p.mix(c.mouth, lips(p, h, t.body.muzzle, hs));
    if (p.on === 'lock') p.tone(0.92 + 0.16 * noise(p.x, p.y, p.z, 0.012, 5));
  },
  fur: { len: 0.05, gap: 0.0105, much: 0.3, dark: 0.26, light: 0.15 },
  parts(k) {
    ursidParts(k);
    if (k.opt('tail') === 'brush') k.shag((q) => (q.part === 'tail' && q.s > 0.08 ? 0.9 : 0), { len: 0.038 * k.b('fur'), wide: 0.016, thick: 0.3, gap: 0.028, rise: 0.16, points: 4, seed: 6 });
  },
  fine: (_x, y, z, k) => (z > k.j('Head')[2] && y > k.j('Head')[1] - 0.1 ? 2.4 : 1),
  // (a panda sits like a person at once)
  wear: WEAR,
  clips: { ...URSID_CLIPS, SneakFast: null, SitUpright: null, Rear: null, Hibernate: null, Wave: { ...URSID_CLIPS.Wave, into: 'Sit' }, ...sitting(64), ...BAMBOO },
});
