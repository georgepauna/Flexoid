import { fights } from '../clips/fight';
import { Matrix4, Vector3 } from 'three';
import type { Skin } from '../../core/bones';
import { sweep } from '../../core/builder';
import { lerp, smoothstep } from '../../core/math';
import { lathe, sheet } from '../../core/prims';
import { curve, type Kit, turned } from '../kit';
import { cloud, edge, noise } from '../paint';
import type { QuadJoints } from '../skel';
import { registerSpecies, type WearDef } from '../types';
import { belt, cap, chinstrap, cloth, earholes, FISHING, hang, headOf, lips, patch, places, ribbon, roundEar, sitting, spine, stud, tuck, ursidFlesh, ursidParts, ursidSkeleton, URSID_CLIPS, URSID_GAITS, URSID_SLIDERS } from '../ursids';
import { buckle, quad } from '../wear';
import './panda'; // (they wear each other's things)

/** A brown bear's bones as it stands, 1 to 1.9 m: 1.1 m at the hump, its heels on the ground and its head no higher than its shoulders. */
const JOINTS: QuadJoints = {
  body: [0.45, 0], loin: [0.445, -0.11], hips: [0.43, -0.215], chest: [0.445, 0.11],
  neck: [[0.45, 0.225], [0.462, 0.285], [0.47, 0.34]], head: [0.475, 0.385], jaw: [0.455, 0.44],
  tail: [[0.44, -0.355], [0.415, -0.378], [0.39, -0.39]],
  fore: { x: 0.105, foot: 0.098, blade: [0.51, 0.15], shoulder: [0.355, 0.225], elbow: [0.235, 0.135], wrist: [0.08, 0.155], ball: [0.04, 0.202] },
  hind: { x: 0.1, foot: 0.108, hip: [0.365, -0.23], knee: [0.215, -0.15], hock: [0.055, -0.295], ball: [0.042, -0.185] },
  eye: [0.0435, 0.531, 0.499], ear: [[0.06, 0.565, 0.405], [0.075, 0.6, 0.4]],
};
const at = places(JOINTS);

const curveAt = (p: Vector3[], f: number): Vector3 => curve(p)(f);
const BOTH = ['bear', 'panda'], STEEL = { kind: 'metal', color: '#9aa3ab' } as const, BRASS = { kind: 'metal', color: '#c9a252' } as const, HIDE = { kind: 'leather', color: '#6b4128' } as const;
/** Fringe at the end of a ribbon: threads side by side, `dir` the way they hang. */
const fringe = (k: Kit, sink: string, at: Vector3, across: Vector3, dir: Vector3, wide: number, len: number, n: number, skin: Skin): void => { for (let i = 0; i < n; i++) k.lock(at.clone().addScaledVector(across, ((i + 0.5) / n - 0.5) * wide), dir.clone().addScaledVector(across, 0.12 * Math.sin(i * 2.4)), { len: len * (0.85 + 0.3 * ((i * 0.37) % 1)), wide: (wide / n) * 0.52, thick: 0.6, belly: 0.65, skin, sink }); };

const WEAR: WearDef[] = [
  {
    id: 'bear-honeypot', label: 'Honey pot', about: 'A round clay pot of honey under the throat, with a dipper in it and a bee that has found it.', slot: 'neck', for: BOTH,
    channels: { strap: HIDE, metal: BRASS, clay: { kind: 'plastic', color: '#b4663c' }, band: { kind: 'plastic', color: '#e9d8ad' }, honey: { kind: 'glass', color: '#f0a51e' }, wood: { kind: 'leather', color: '#a87643' }, bee: { kind: 'fur', color: '#f2c12e' }, stripe: { kind: 'fur', color: '#2a2019' }, wing: { kind: 'plastic', color: '#eef4f7' } },
    build(k) {
      const a = k.need('neck'), w = a.r * 0.2, t = a.r * 0.07, out = belt(k, 'strap', a.at, a.ahead, { wide: w, thick: t, skin: k.skinAt }), n = out.length, low = out[Math.round(n / 2)], side = out[Math.round(n * 0.3)], R = a.r * 0.43, s = k.skinAt(low.p), f = new Vector3(0, 0, 1);
      buckle(k, 'metal', side, w * 1.1, new Vector3().crossVectors(a.ahead, side.n));
      const c = low.p.clone().add(new Vector3(0, -R * 0.62, R * 0.72)), m = new Matrix4().makeScale(R, R, R).setPosition(c), at = (x: number, y: number, z: number) => new Vector3(x, y, z).multiplyScalar(R).add(c);
      lathe(k.sink('clay'), [[0, -0.98], [0.5, -0.98], [0.62, -0.9], [0.9, -0.52], [1.01, -0.08], [0.95, 0.3], [0.74, 0.6], [0.66, 0.7], [0.68, 0.76], [0.78, 0.8], [0.8, 0.89], [0.74, 0.94], [0.64, 0.92], [0.6, 0.8]], m, s, { cols: 24 });
      lathe(k.sink('band'), turned([[0.985, 0.02], [1.035, 0], [1.02, -0.3], [0.955, -0.33]]), m, s, { cols: 24, warp: (p, q) => { p.y += 0.035 * Math.sin(q * 6); } });
      // the honey stands to the rim and has run over it in three places
      k.bead('honey', at(0, 0.86, 0), [R * 0.66, R * 0.13, R * 0.66], s, { rows: 6, cols: 20 });
      for (const [q, l] of [[0.25, 0.62], [1.05, 0.95], [-0.75, 0.45]]) { const x = Math.sin(q), z = Math.cos(q); k.cord('honey', [at(x * 0.6, 0.93, z * 0.6), at(x * 0.81, 0.93, z * 0.81), at(x * 0.8, 0.74, z * 0.8), at(x * lerp(0.8, 1.04, l), 0.74 - l * 0.6, z * lerp(0.8, 1.04, l))], [R * 0.055, R * 0.1], s, { cols: 7 }); k.bead('honey', at(x * lerp(0.82, 1.05, l), 0.7 - l * 0.6, z * lerp(0.82, 1.05, l)), [R * 0.11, R * 0.14, R * 0.09], s, { rows: 6, cols: 8 }); }
      // the dipper: a stick with a grooved head
      const d = new Vector3(-0.5, 1, 0.1).normalize(), foot = at(0.12, 0.7, 0), far = foot.clone().addScaledVector(d, R * 1.35);
      k.cord('wood', [foot, foot.clone().lerp(far, 0.5), far], R * 0.055, s, { cols: 7 });
      k.bead('wood', far, R * 0.095, s, { rows: 5, cols: 8 });
      // two lugs, and the thongs they hang from
      for (const x of [1, -1]) { const e = out[Math.round(n / 2) + Math.round(n * 0.1) * -x], l = at(x * 0.72, 0.55, 0); k.cord('clay', [at(x * 0.68, 0.7, 0), at(x * 1.04, 0.66, 0), at(x * 1.05, 0.42, 0), at(x * 0.86, 0.36, 0)], R * 0.08, s, { cols: 7 }); k.cord('strap', [e.p.clone().addScaledVector(e.n, t * 0.3), e.p.clone().lerp(at(x * 1.0, 0.62, 0), 0.5).addScaledVector(f, R * 0.12), at(x * 0.98, 0.56, 0.02), l], R * 0.055, s, { cols: 6 }); k.bead('strap', e.p, [w * 0.42, w * 0.42, t * 1.4], k.skinAt(e.p), { rows: 5, cols: 8 }); }
      // the bee on the shoulder of the pot
      const b = at(0.56, 0.66, 0.56);
      k.bead('bee', b, [R * 0.12, R * 0.12, R * 0.17], s, { turn: [-20, 60, 0], rows: 7, cols: 10 });
      for (const v of [-0.06, 0.05]) k.bead('stripe', b.clone().add(new Vector3(v * R * 0.87, -v * R * 0.2, v * R * 0.5)), [R * 0.126, R * 0.126, R * 0.026], s, { turn: [-20, 60, 0], rows: 5, cols: 10 });
      k.bead('stripe', b.clone().add(new Vector3(R * 0.15, R * 0.05, R * 0.08)), R * 0.08, s, { rows: 5, cols: 8 });
      for (const x of [1, -1]) k.lock(b.clone().add(new Vector3(0, R * 0.08, 0)), new Vector3(-0.5, 1, x * 0.7), { len: R * 0.27, wide: R * 0.08, thick: 0.15, belly: 0.65, skin: s, sink: 'wing' });
    },
  },
  {
    id: 'bear-ruff', label: 'Circus ruff', about: 'A pleated ruff in two colours on a ribbon with brass bells.', slot: 'neck', for: BOTH,
    channels: { ruff: { kind: 'cloth', color: '#c93b35' }, frill: { kind: 'cloth', color: '#f0d9a2' }, hem: { kind: 'cloth', color: '#e0a531' }, band: { kind: 'cloth', color: '#2f5f8a' }, bell: BRASS },
    build(k) {
      const a = k.need('neck'), t = a.r * 0.08, band = belt(k, 'band', a.at.clone().addScaledVector(a.ahead, a.r * 0.06), a.ahead, { wide: a.r * 0.3, thick: t, round: true, skin: k.skinAt }), N = k.n(108), P = 18, ring = k.ring(a.at, a.ahead, 36), skins = ring.map((q) => k.skinAt(q.p)), pick = (u: number) => { const f = (u % 1) * 36, i = Math.floor(f); return { p: ring[i % 36].p.clone().lerp(ring[(i + 1) % 36].p, f - i), n: ring[i % 36].n.clone().lerp(ring[(i + 1) % 36].n, f - i).normalize(), s: skins[Math.round(f) % 36] }; };
      for (const [sink, w, lean, turn, lift] of [['ruff', 0.62, -0.1, 0, 0], ['frill', 0.44, 0.2, 0.5, 0.03]] as const) {
        const at = (u: number, v: number) => { const q = pick(u); return q.p.addScaledVector(q.n, t * 0.4 + v * a.r * w).addScaledVector(a.ahead, a.r * (lift + lean * v + Math.sin((u * P + turn) * Math.PI * 2) * (0.03 + 0.09 * v) )); }, edge = Array.from({ length: N }, (_, i) => at(i / N, 1));
        sheet(k.sink(sink), 4, N, (u, v, out) => out.copy(at(u, v)), (_p, u) => pick(u).s, a.ahead, true);
        sweep(k.sink('hem'), edge, a.r * 0.022, (_p, f) => pick(f).s, { closed: true, cols: 5 });
        if (sink === 'ruff') tuck(k, Array.from({ length: N }, (_, i) => [0.1, 0.35, 0.6].map((v) => at(i / N, v))).flat(), a.r * 0.22);
      }
      const n = band.length;
      for (let i = -3; i <= 3; i++) { const q = band[Math.round(n / 2 + i * n * 0.085)], s = k.skinAt(q.p), c = q.p.clone().addScaledVector(q.n, a.r * 0.07); k.bead('bell', c, a.r * 0.105, s, { rows: 7, cols: 10 }); k.cord('bell', [c.clone().addScaledVector(q.n, a.r * 0.06).addScaledVector(a.ahead, -a.r * 0.09), c.clone().addScaledVector(q.n, a.r * 0.115), c.clone().addScaledVector(q.n, a.r * 0.06).addScaledVector(a.ahead, a.r * 0.09)], a.r * 0.014, s, { cols: 5 }); }
    },
  },
  {
    id: 'bear-tophat', label: 'Little top hat', about: 'A small felt hat worn at a slant, with a ribbon, a feather and an elastic.', slot: 'head', for: BOTH,
    channels: { felt: { kind: 'felt', color: '#2c3f63' }, band: { kind: 'cloth', color: '#d9a62e' }, feather: { kind: 'fur', color: '#c93b35' }, quill: { kind: 'cloth', color: '#f0e4c8' }, metal: BRASS, elastic: { kind: 'cloth', color: '#33272a' } },
    build(k) {
      const hs = headOf(k.traits), s = k.on('Head'), m = k.stand('hat', { scale: hs, up: 0.001 * hs, ahead: 0.004 * hs }).multiply(new Matrix4().makeRotationZ(-0.2)), at = (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(m);
      lathe(k.sink('felt'), [[0, -0.004], [0.044, -0.006], [0.06, 0.0005], [0.0655, 0.0065], [0.0645, 0.0095], [0.058, 0.0055], [0.044, 0.003], [0.0405, 0.006], [0.0385, 0.03], [0.041, 0.06], [0.0455, 0.077], [0.0445, 0.081], [0.03, 0.0785], [0, 0.0775]], m, s, { cols: 26, warp: (p) => { p.y += 9 * p.x * p.x * (Math.hypot(p.x, p.z) > 0.046 && p.y < 0.02 ? 0.45 : 0); } });
      lathe(k.sink('band'), [[0.0398, 0.004], [0.0425, 0.0055], [0.0412, 0.022], [0.0385, 0.0235]], m, s, { cols: 26 });
      // a bow of the ribbon, and the feather behind it
      const b = at(0.041, 0.014, 0.012), o = at(1.041, 0.014, 0.312).sub(b).normalize();
      for (const y of [1, -1]) k.lock(b.clone().addScaledVector(o, 0.002 * hs), new Vector3(0.1, 0.35 * y + 0.1, 0.7 * y), { len: 0.026 * hs, wide: 0.0085 * hs, thick: 0.4, belly: 0.7, skin: s, sink: 'band' });
      k.bead('metal', b.clone().addScaledVector(o, 0.004 * hs), 0.0055 * hs, s, { rows: 5, cols: 8 });
      const q = [at(0.04, 0.012, -0.004), at(0.054, 0.05, -0.014), at(0.056, 0.085, -0.03), at(0.046, 0.108, -0.056)];
      k.spike('quill', q, 0.0024 * hs, s, { steps: 7, cols: 5 });
      for (let i = 0; i < 13; i++) for (const x of [1, -1]) { const f = 0.18 + i * 0.066, c = curveAt(q, f), d = curveAt(q, Math.min(1, f + 0.05)).sub(curveAt(q, Math.max(0, f - 0.05))).normalize(); k.lock(c, d.clone().multiplyScalar(0.75).add(new Vector3(0.1 * x, 0, 0.75 * x)), { len: 0.034 * hs * (1 - 0.45 * f), wide: 0.0055 * hs, thick: 0.3, belly: 0.5, skin: s, sink: 'feather', points: 3 }); }
      chinstrap(k, 'elastic', 0.007, 46);
    },
  },
  {
    id: 'bear-scarf', label: "Ranger's scarf", about: 'A big square of cotton rolled round the neck, its corner over the shoulders, its ends through a leather slide.', slot: 'neck', for: BOTH,
    channels: { cloth: { kind: 'cloth', color: '#4f7a4a' }, hem: { kind: 'cloth', color: '#e4c169' }, slide: HIDE, metal: BRASS },
    build(k) {
      const a = k.need('neck'), t = a.r * 0.09, out = belt(k, 'cloth', a.at, a.ahead, { wide: a.r * 0.36, thick: t, round: true, skin: k.skinAt }), n = out.length, rows = 8, half = Math.round(n * 0.27), grid: Vector3[][] = [];
      // a second fold of the roll, laid a little askew
      belt(k, 'cloth', a.at.clone().addScaledVector(a.ahead, -a.r * 0.17), a.ahead.clone().add(new Vector3(0.05, 0.05, 0)), { wide: a.r * 0.24, thick: t * 1.25, round: true, skin: k.skinAt });
      // the corner lies over the shoulders, narrower row by row
      for (let i = 0; i <= rows; i++) {
        const f = i / rows, row: Vector3[] = [];
        for (let j = -7; j <= 7; j++) { const e = (j / 7) * half * (1 - f), i0 = ((Math.floor(e) % n) + n) % n, c = out[i0].p.clone().lerp(out[(i0 + 1) % n].p, e - Math.floor(e)), q = k.flesh.onto(c.addScaledVector(a.ahead, -a.r * (0.2 + f * 1.55)), true); row.push(q.p.addScaledVector(q.n, t * (0.75 + 0.35 * Math.cos((j / 7) * Math.PI * 3) * (1 - f)))); }
        grid.push(row);
      }
      tuck(k, grid.flat(), a.r * 0.24);
      for (let i = 0; i < rows; i++) for (let j = 0; j < 14; j++) quad(k, 'cloth', [grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]]);
      for (const [d, r] of [[0, 0.035], [1, 0.02]]) for (const j of [d, 14 - d]) k.cord(d ? 'hem' : 'cloth', [...grid.slice(0, rows - d).map((r2) => r2[j]), grid[rows - d][7]], a.r * r, k.skinAt, { cols: 5 });
      // the slide at the throat and the two ends under it
      const low = out[Math.round(n / 2)], s = k.skinAt(low.p), c = low.p.clone().addScaledVector(low.n, t * 0.3), down = new Vector3(0, -1, 0).addScaledVector(a.ahead, 0.1);
      for (const x of [1, -1]) { const p = hang(k, c.clone().add(new Vector3(x * a.r * 0.04, -a.r * 0.12, 0)), down.clone().add(new Vector3(x * 0.42, 0, 0)), a.r * 0.85, t * 0.9, 4); ribbon(k, 'cloth', p, (f) => a.r * (0.09 + 0.13 * Math.sin(Math.min(1, f * 1.5) * 1.5) - 0.17 * Math.max(0, f - 0.62)), t * 0.45, low.n, s); ribbon(k, 'hem', [p[3].clone().addScaledVector(low.n, t * 0.32).add(new Vector3(-x * a.r * 0.02, 0, 0)), p[3].clone().lerp(p[4], 0.35).addScaledVector(low.n, t * 0.3)], a.r * 0.16, t * 0.3, low.n, s); }
      k.bead('slide', c, [a.r * 0.17, a.r * 0.14, a.r * 0.15], s, { rows: 8, cols: 12, warp: (p) => { p.y = Math.max(-0.72, Math.min(0.72, p.y)); } });
      for (const y of [1, -1]) sweep(k.sink('slide'), Array.from({ length: 14 }, (_, i) => c.clone().add(new Vector3(Math.cos(i / 14 * Math.PI * 2) * a.r * 0.145, y * a.r * 0.095, Math.sin(i / 14 * Math.PI * 2) * a.r * 0.128))), a.r * 0.022, s, { closed: true, cols: 5 });
      // an acorn on it, pressed in brass
      const q = c.clone().add(new Vector3(0, 0, a.r * 0.15));
      k.bead('metal', q.clone().add(new Vector3(0, -a.r * 0.02, 0)), [a.r * 0.05, a.r * 0.065, a.r * 0.03], s, { rows: 6, cols: 8 });
      k.bead('metal', q.clone().add(new Vector3(0, a.r * 0.035, 0)), [a.r * 0.066, a.r * 0.03, a.r * 0.04], s, { rows: 5, cols: 8 });
    },
  },
  {
    id: 'bear-armour', label: 'War armour', about: 'Overlapping steel plates on a quilted coat, plates on the shoulders and a boss on the breast.', slot: 'body', for: BOTH,
    channels: { quilt: { kind: 'check', color: '#6d2f2c' }, steel: STEEL, trim: BRASS, strap: HIDE },
    build(k) {
      const g = k.need('girth'), r = g.r, t = r * 0.055, skin = k.trunkAt;
      cloth(k, 'quilt', spine(k, 0.12, 0.93, 9), { reach: (f) => r * (2.0 + 0.12 * Math.cos(f * Math.PI * 12)), off: t * 0.7, thick: t, hem: 'strap', rows: 12, cols: 24 });
      // five plates from the rump to the withers, each over the one behind it
      for (let i = 0; i < 5; i++) {
        const f = 0.17 + i * 0.138, p = k.cover('steel', spine(k, f, f + 0.175, 4), { reach: r * (1.36 + 0.1 * Math.sin(i * 0.9)), off: t * (1.9 + i * 0.16), thick: t * 0.8, hem: 'trim', rows: 3, cols: 22 }), last = p[0].length - 1;
        for (const j of [1, 4, 7, last - 7, last - 4, last - 1]) { const q = p[2][j]; stud(k, 'trim', { p: q, n: k.flesh.onto(q, true).n }, r * 0.034, skin(q)); }
        const top = p[2][last / 2], n = k.flesh.onto(top, true).n;
        k.spike('steel', [top.clone().addScaledVector(n, -t), top.clone().addScaledVector(n, r * 0.15), top.clone().addScaledVector(n, r * 0.27).add(new Vector3(0, 0, -r * 0.13))], r * 0.085, skin(top), { cols: 10, steps: 5 });
      }
      for (const [z, d] of [[g.at.z + 0.005, 0], [k.j('Loin')[2] + 0.02, 0.01]]) { const s = k.strap('strap', [0, g.at.y + d, z], [0, 0, 1], { wide: r * 0.17, thick: t * 0.8, off: t * 1.9, arc: [84, 276] }), b = s[Math.round(s.length * 0.16)]; buckle(k, 'trim', b, r * 0.2, new Vector3(0, 1, 0), skin(b.p)); }
      // the shoulders: two plates, the lower one under the upper
      const S = k.j('LeftUpperArm');
      k.sides((s) => {
        for (const [y, z, w, h, o] of [[-0.012, 0.0, 0.52, 0.4, 1.3], [0.075, -0.012, 0.58, 0.46, 2.7]] as const) {
          const at = patch(k, 'steel', [s * 0.3, S[1] + y, S[2] - 0.045 + z], { r: [r * w, r * h], thick: t * 0.8, off: t * o, bulge: r * 0.07, hem: 'trim', edge: t * 0.62, square: 0.12, trunk: false, skin });
          for (const [u, v] of [[-0.72, -0.45], [0, -0.84], [0.72, -0.45]]) stud(k, 'trim', at(u, v), r * 0.036);
        }
      });
      // the breast plate on its straps
      const C = k.j('Neck1'), at = patch(k, 'steel', [0, C[1] - 0.12, C[2] + 0.2], { r: [r * 0.5, r * 0.42], thick: t, off: t * 1.6, bulge: r * 0.05, hem: 'trim', edge: t * 0.75, square: 0.05, trunk: true, skin });
      tuck(k, [-0.6, 0, 0.6].flatMap((u) => [-0.6, 0, 0.6].map((v) => at(u, v).p)), r * 0.3);
      const m = at(0, 0, 0);
      stud(k, 'trim', m, r * 0.13);
      for (let i = 0; i < 10; i++) { const q = (i / 10) * Math.PI * 2, e = at(Math.cos(q) * 0.5, Math.sin(q) * 0.6), i0 = at(Math.cos(q) * 0.3, Math.sin(q) * 0.36); k.spike('trim', [i0.p, i0.p.clone().lerp(e.p, 0.5), e.p], r * 0.03, skin(e.p), { cols: 6, steps: 3 }); }
      k.sides((s) => {
        const a = at(s * 0.86, 0.4, -t * 0.3), e = new Vector3(s * 0.19, S[1] + 0.05, S[2] - 0.015), p = [a.p, ...[0.25, 0.5, 0.75, 1].map((f) => { const q = k.flesh.onto(a.p.clone().lerp(e, f).add(new Vector3(s * 0.05 * Math.sin(f * Math.PI), 0, 0))); return q.p.addScaledVector(q.n, t * 1.5); })];
        tuck(k, p, r * 0.2);
        ribbon(k, 'strap', p, r * 0.075, t * 0.6, new Vector3(s * 0.8, 0.2, 0.7), skin);
        stud(k, 'trim', { p: a.p.clone().addScaledVector(a.n, t * 0.6), n: a.n }, r * 0.04);
      });
    },
  },
  {
    id: 'bear-helmet', label: 'War helmet', about: 'A steel cap with holes for the ears, a guard down the nose, cheek plates and a red crest.', slot: 'head', for: BOTH,
    channels: { steel: STEEL, trim: BRASS, crest: { kind: 'fur', color: '#b3332c' }, strap: HIDE },
    build(k) {
      const hs = headOf(k.traits), h = k.local('Head', hs), c = cap(k, 'steel', { off: 0.011 * hs, tall: 1.0, tilt: 8, point: 0.8 }), rim = c.rim, s = c.skin;
      sweep(k.sink('trim'), rim, 0.0062 * hs, s, { closed: true, cols: 7 });
      earholes(k, 'trim', 0.0052 * hs, 0.32);
      for (let i = 0; i < 14; i++) { const q = ((i + 0.5) / 14) * Math.PI * 2, p = c.at(q, 0.13, 0.001 * hs); if (Math.abs(Math.sin(q)) < 0.93) stud(k, 'trim', { p, n: p.clone().sub(k.need('hat').at.clone().setY(p.y)).normalize() }, 0.0055 * hs, s); }
      // the comb from the brow over the crown, and the crest that stands on it
      const line = Array.from({ length: 11 }, (_, i) => c.at(i < 5.5 ? 0 : Math.PI, 0.12 + 0.88 * (1 - Math.abs(i - 5) / 5), 0.003 * hs));
      sweep(k.sink('trim'), line, () => [0.006 * hs, 0.01 * hs], s, { cols: 7, caps: true, up: new Vector3(0, 1, 0.01) });
      for (let i = 0; i < 34; i++) { const f = 0.1 + (i / 33) * 0.88, p = curveAt(line, f), d = p.clone().sub(new Vector3(...h(0, 0.05, 0.03))).normalize(); for (const x of [-1, 0, 1]) k.lock(p.clone().add(new Vector3(x * 0.0045 * hs, 0, 0)), d.clone().add(new Vector3(x * 0.14, 0, -0.5)), { len: hs * (0.032 + 0.022 * Math.sin(f * Math.PI)) * (1 + 0.12 * Math.sin(i * 4 + x)), wide: 0.0065 * hs, thick: 0.5, belly: 0.55, points: 3, skin: s, sink: 'crest' }); }
      // the guard down the bridge of the nose, wider at its end
      const mz = k.b('muzzle'), nose = [[0.072, 0.122], [0.058, 0.128 + 0.012 * mz], [0.05, 0.125 + 0.03 * mz], [0.046, 0.12 + 0.048 * mz]].map(([y, z], i) => { const q = k.flesh.onto(h(0, y, z)); return q.p.addScaledVector(q.n, hs * (0.0075 - 0.001 * i)); }), top = c.at(0, 0.05, 0.004 * hs);
      ribbon(k, 'steel', [top, ...nose], (f) => hs * (0.0125 - 0.004 * Math.sin(f * Math.PI) + 0.006 * f * f), 0.0042 * hs, new Vector3(0, 0.75, 0.65), s);
      stud(k, 'trim', { p: nose[3].clone().add(new Vector3(0, 0.004 * hs, 0)), n: new Vector3(0, 0.9, 0.4) }, 0.0065 * hs, s);
      // cheek plates on short straps
      k.sides((x) => {
        const at = patch(k, 'steel', h(x * 0.1, 0.004, 0.05), { r: [0.03 * hs, 0.036 * hs], thick: 0.005 * hs, off: 0.01 * hs, bulge: 0.006 * hs, hem: 'trim', edge: 0.0042 * hs, square: 0.1, skin: s });
        tuck(k, [-0.7, 0, 0.7].flatMap((u) => [-0.7, 0, 0.7].map((v) => at(u, v).p)), 0.03 * hs);
        stud(k, 'trim', at(0, 0), 0.0075 * hs, s);
        const a = (x > 0 ? 1 : -1) * 1.25, e = c.at(a, 0.02, 0.001 * hs);
        ribbon(k, 'strap', [e, e.clone().lerp(at(0, 0.7).p, 0.5).add(new Vector3(x * 0.004 * hs, 0, 0)), at(0, 0.7, 0.001).p], 0.011 * hs, 0.003 * hs, new Vector3(x, 0, 0), s);
      });
      const st = belt(k, 'strap', h(0, 0.0, 0.05), [0, 0.12, 1], { wide: 0.013 * hs, thick: 0.004 * hs, arc: [118, 242], skin: k.skinAt }), b = st[Math.round(st.length * 0.3)];
      buckle(k, 'trim', b, 0.014 * hs, new Vector3(1, 0, 0));
    },
  },
  {
    id: 'bear-vest', label: "Angler's vest", about: 'A canvas vest full of pockets, with flies on a patch of fleece and a landing net on the back.', slot: 'body', for: BOTH,
    channels: { canvas: { kind: 'cloth', color: '#a99a68' }, pocket: { kind: 'cloth', color: '#8f7f50' }, hem: { kind: 'cloth', color: '#5f5636' }, fleece: { kind: 'fur', color: '#efe5cf' }, metal: STEEL, wood: { kind: 'leather', color: '#9a6236' }, net: { kind: 'knit', color: '#3f6b5b' }, red: { kind: 'fur', color: '#d2452f' }, blue: { kind: 'fur', color: '#2f7fa8' }, strap: HIDE },
    build(k) {
      const g = k.need('girth'), r = g.r, t = r * 0.045, skin = k.trunkAt, grid = cloth(k, 'canvas', spine(k, 0.36, 0.95, 7), { reach: (f) => r * (1.95 - 0.8 * smoothstep(0.42, 0.72, f)), off: t * 0.7, thick: t, hem: 'hem', rows: 14, cols: 26 }), G = grid[0].length - 1;
      // seams over the shoulders
      for (const i of [5, 9]) k.cord('hem', grid[i].filter((_, j) => j % 2 === 0), t * 0.3, skin, { cols: 5 });
      const pockets = (s: 1 | -1) => {
        const put = (row: number, col: number, w: number, h: number) => {
          const p = grid[row][s > 0 ? col : G - col], at = patch(k, 'pocket', p, { r: [r * w, r * h], off: t * 1.75, thick: t * 1.1, bulge: r * 0.045, square: 0.75, trunk: true, skin, hem: 'hem', edge: t * 0.5 });
          // its flap, held by a button
          const e = [-1, -0.5, 0, 0.5, 1].map((u) => at(u * 1.08, 0.84, t * 0.9).p), f = [-1, -0.5, 0, 0.5, 1].map((u) => at(u * 1.06, 0.36 - 0.14 * (1 - Math.abs(u)), t * 1.7).p);
          for (let j = 0; j < 4; j++) quad(k, 'canvas', [e[j], e[j + 1], f[j + 1], f[j]]);
          k.cord('hem', f, t * 0.38, skin, { cols: 5 });
          k.cord('hem', e, t * 0.38, skin, { cols: 5 });
          stud(k, 'metal', at(0, 0.36, t * 2), r * 0.035);
          return at;
        };
        put(4, 5, 0.34, 0.3);
        put(11, 5, 0.25, 0.22);
        return null;
      };
      pockets(1);
      pockets(-1);
      // the fleece with the flies he ties himself, high on the left
      const fl = patch(k, 'fleece', grid[11][11], { r: [r * 0.19, r * 0.15], off: t * 1.75, thick: t * 1.4, bulge: r * 0.03, square: 0.4, trunk: true, skin });
      [[-0.55, 0.1, 'red'], [0, 0.35, 'blue'], [0.5, -0.05, 'red'], [-0.1, -0.5, 'blue']].forEach(([u, v, c], i) => { const q = fl(u as number, v as number, t * 0.4), s = skin(q.p); k.bead('metal', q.p, r * 0.022, s, { rows: 4, cols: 6 }); for (const x of [-1, 0, 1]) k.lock(q.p, new Vector3(0.3 * x, 0.25, -1 + 0.2 * i).addScaledVector(q.n, 0.7), { len: r * 0.13, wide: r * 0.024, skin: s, sink: c as string, points: 3 }); });
      // a girth closes it, and a strap round the breast
      const z = grid[3][G / 2].z, st = k.strap('strap', [0, g.at.y, z], [0, 0, 1], { wide: r * 0.12, thick: t * 0.8, off: t * 1.3, arc: [96, 264] }), b = st[Math.round(st.length * 0.2)], N = k.j('Neck1');
      buckle(k, 'metal', b, r * 0.15, new Vector3(0, 1, 0), skin(b.p));
      const f = belt(k, 'strap', [0, N[1] - 0.045, N[2] - 0.06], [0, 0.5, 1], { wide: r * 0.12, thick: t * 0.8, off: t * 0.4, limbs: true, arc: [62, 298] }), e = f[Math.round(f.length * 0.24)];
      buckle(k, 'metal', e, r * 0.15, new Vector3(0, 1, 0), k.skinAt(e.p));
      // the landing net lies along the back, its handle to the front
      const a = grid[2][G / 2].clone().add(new Vector3(0, r * 0.13, -r * 0.18)), s = skin(a), R = r * 0.42, y = a.y, tilt = -0.12, at = (q: number, f: number, d = 0) => new Vector3(Math.sin(q) * R * f, y + d + Math.cos(q) * R * f * tilt, a.z + Math.cos(q) * R * f * 1.25 - r * 0.1), hoop = Array.from({ length: 22 }, (_, i) => at((i / 22) * Math.PI * 2, 1));
      sweep(k.sink('wood'), hoop, r * 0.035, s, { closed: true, cols: 7 });
      const j0 = at(0, 1), ring = grid[7][G / 2].clone().add(new Vector3(0, r * 0.1, 0));
      k.cord('wood', [j0, j0.clone().lerp(ring, 0.5).add(new Vector3(0, r * 0.03, 0)), ring], r * 0.05, k.chain(['Body', 'Chest']), { cols: 7 });
      k.bead('wood', ring, r * 0.062, skin(ring), { rows: 6, cols: 8 });
      for (let i = 0; i < 11; i++) { const q = (i / 11) * Math.PI * 2; for (const d of [2.2, -2.2]) k.cord('net', [at(q, 1), at(q + d * 0.35, 0.72, -r * 0.05), at(q + d * 0.75, 0.42, -r * 0.075), at(q + d, 0.2, -r * 0.08)], r * 0.011, s, { cols: 4 }); }
    },
  },
  {
    id: 'bear-backpack', label: 'Backpack', about: 'A canvas pack with a bedroll, side pockets, a rope and a tin mug, on straps round breast and belly.', slot: 'back', for: BOTH,
    channels: { canvas: { kind: 'cloth', color: '#7c6b3f' }, flap: { kind: 'leather', color: '#7d4a2b' }, strap: HIDE, metal: BRASS, roll: { kind: 'stripe', color: '#a8473a' }, lining: { kind: 'knit', color: '#ecdfc2' }, mug: { kind: 'metal', color: '#d7dde0' }, rope: { kind: 'braid', color: '#d3bb88' } },
    build(k) {
      const g = k.need('girth'), r = g.r, t = r * 0.05, mid = spine(k, 0.36, 0.64, 3)[1], top = k.flesh.hit(mid, [0, 1, 0], 2, true)!, s = k.trunkAt(top), n = new Vector3(0, 1, 0), c = top.clone().add(new Vector3(0, r * 0.4, 0)), at = (x: number, y: number, z: number) => new Vector3(c.x + x * r, c.y + y * r, c.z + z * r);
      const cube = (e: number) => (p: Vector3) => { const m = Math.pow(Math.abs(p.x) ** e + Math.abs(p.y) ** e + Math.abs(p.z) ** e, 1 / e) || 1; p.multiplyScalar(1 / m); };
      // a pad on the back, the sack on it, its lid of leather over the top
      cloth(k, 'flap', spine(k, 0.3, 0.72, 5), { reach: r * 0.85, off: t * 0.6, thick: t * 1.3, rows: 8, cols: 16, hang: false });
      k.bead('canvas', c, [r * 0.56, r * 0.42, r * 0.68], s, { rows: 14, cols: 28, warp: (p) => { cube(5)(p); const b = 1 - 0.1 * p.y; p.x *= b; p.z *= b; p.x += 0.03 * Math.sin(p.y * 5 + p.z * 3); } });
      k.bead('flap', at(0, 0.2, 0), [r * 0.585, r * 0.25, r * 0.7], s, { rows: 10, cols: 28, warp: (p) => { cube(4.5)(p); p.y = Math.max(-0.15, p.y); } });
      for (const x of [1, -1]) for (const z of [-0.32, 0.32]) {
        ribbon(k, 'strap', [at(x * 0.52, 0.36, z), at(x * 0.6, 0.18, z), at(x * 0.615, -0.05, z), at(x * 0.6, -0.26, z)], r * 0.05, t * 0.35, new Vector3(x, 0, 0), s);
        buckle(k, 'metal', { p: at(x * 0.635, -0.03, z), n: new Vector3(x, 0, 0) }, r * 0.11, new Vector3(0, 1, 0), s);
      }
      // pockets on both sides, at the back a coil of rope, the mug on its hook
      for (const x of [1, -1]) { k.bead('canvas', at(x * 0.6, -0.17, 0), [r * 0.13, r * 0.2, r * 0.22], s, { rows: 8, cols: 16, warp: cube(4) }); k.bead('flap', at(x * 0.625, -0.04, 0), [r * 0.125, r * 0.09, r * 0.235], s, { rows: 6, cols: 16, warp: cube(4) }); stud(k, 'metal', { p: at(x * 0.75, -0.08, 0), n: new Vector3(x, 0, 0) }, r * 0.03, s); }
      for (let i = 0; i < 3; i++) sweep(k.sink('rope'), Array.from({ length: 20 }, (_, j) => { const q = (j / 20) * Math.PI * 2; return at(0.02 * i + Math.sin(q) * (0.24 - 0.02 * i), 0.02 + Math.cos(q) * (0.23 - 0.02 * i), -0.72 - 0.045 * i); }), r * 0.034, s, { closed: true, cols: 6 });
      k.cord('strap', [at(0, 0.32, -0.66), at(0, 0.3, -0.82), at(0, 0.12, -0.86), at(0, 0.1, -0.7)], r * 0.03, s, { cols: 6 });
      const M = at(-0.66, -0.12, -0.5), mug = new Matrix4().makeRotationZ(0.25).scale(new Vector3(r, r, r)).setPosition(M);
      lathe(k.sink('mug'), [[0, -0.115], [0.09, -0.115], [0.1, -0.1], [0.108, 0.1], [0.118, 0.11], [0.108, 0.115], [0.098, 0.1], [0.088, -0.09], [0, -0.095]], mug, s, { cols: 16 });
      k.cord('mug', [new Vector3(-0.1, 0.07, 0), new Vector3(-0.2, 0.06, 0), new Vector3(-0.2, -0.05, 0), new Vector3(-0.1, -0.07, 0)].map((p) => p.applyMatrix4(mug)), r * 0.018, s, { cols: 6 });
      k.cord('strap', [at(-0.55, 0.12, -0.5), at(-0.74, 0.12, -0.5), at(-0.86, -0.02, -0.5), at(-0.8, -0.1, -0.5)], r * 0.014, s, { cols: 5 });
      // the bedroll across the top, its end a spiral, held by two straps
      const R = 0.21, y = 0.62, z = 0.18;
      sweep(k.sink('roll'), [-0.78, -0.76, -0.4, 0, 0.4, 0.76, 0.78].map((x) => at(x, y, z)), (f) => r * R * (f < 0.01 || f > 0.99 ? 0.9 : 1), s, { cols: 18, caps: false });
      for (const x of [1, -1]) { k.bead('lining', at(x * 0.765, y, z), [r * 0.03, r * R * 0.9, r * R * 0.9], s, { rows: 6, cols: 18 }); k.cord('roll', Array.from({ length: 22 }, (_, i) => { const q = i * 0.62, d = R * (0.92 - 0.036 * i); return at(x * 0.79, y + Math.cos(q) * d, z + Math.sin(q) * d); }), r * 0.02, s, { cols: 5 }); sweep(k.sink('strap'), Array.from({ length: 18 }, (_, i) => { const q = (i / 18) * Math.PI * 2; return at(x * 0.36, y + Math.cos(q) * (R + 0.02), z + Math.sin(q) * (R + 0.02)); }), () => [r * 0.02, r * 0.05], s, { closed: true, cols: 6, up: new Vector3(1, 0, 0.001).cross(new Vector3(0, 1, 0)) }); buckle(k, 'metal', { p: at(x * 0.36, y + 0.03, z + R + 0.04), n: new Vector3(0, 0, 1) }, r * 0.1, n, s); }
      // what holds it: a girth, and a strap that goes round the breast in front of the forelegs
      const b = belt(k, 'strap', [0, g.at.y, c.z - r * 0.12], [0, 0, 1], { wide: r * 0.17, thick: t, off: t * 0.5 }), q = b[Math.round(b.length * 0.3)];
      buckle(k, 'metal', q, r * 0.2, new Vector3(0, 1, 0), k.trunkAt(q.p));
      const N = k.j('Neck1'), f = belt(k, 'strap', [0, N[1] - 0.045, N[2] - 0.085], [0, 0.72, 1], { wide: r * 0.15, thick: t, off: t * 0.5, limbs: true }), e = f[Math.round(f.length * 0.36)];
      buckle(k, 'metal', e, r * 0.18, new Vector3(0, 1, 0), k.trunkAt(e.p));
    },
  },
  {
    id: 'bear-beanie', label: 'Woolly hat', about: 'A knitted hat with a turned-up brim, a band of zigzags and a pompon; the ears come through.', slot: 'head', for: BOTH,
    channels: { wool: { kind: 'knit', color: '#b5363a' }, brim: { kind: 'knit', color: '#f0e6d0' }, zigzag: { kind: 'knit', color: '#f0e6d0' }, pompon: { kind: 'fur', color: '#f0e6d0' } },
    build(k) {
      const hs = headOf(k.traits), c = cap(k, 'wool', { off: 0.009 * hs, tall: 1.2, tilt: 14, point: 0.86 }), s = c.skin, N = k.n(84);
      // the brim: turned up, in ribs
      sheet(k.sink('brim'), 7, N, (u, v, out) => { const a = u * Math.PI * 2, rib = 0.0022 * hs * Math.cos(u * 42 * Math.PI * 2); const q = v * Math.PI; out.copy(c.at(a, 0.075 - 0.13 * Math.cos(q), Math.sin(q) * (0.0125 * hs + rib))); }, () => s, (p) => p.clone().sub(c.at(0, 0).setX(0).setZ(p.z * 0.3 + 0.4)), true);
      sweep(k.sink('zigzag'), Array.from({ length: 48 }, (_, i) => c.at((i / 48) * Math.PI * 2, 0.36 + (i % 4 < 2 ? -0.05 : 0.05), 0.0012 * hs)), 0.0034 * hs, s, { closed: true, cols: 5 });
      earholes(k, 'wool', 0.006 * hs, 0.42);
      const top = c.at(0, 1);
      for (let i = 0; i < 64; i++) { const y = 1 - ((i + 0.5) / 64) * 1.8, q = i * 2.4, w = Math.sqrt(Math.max(0, 1 - y * y)), d = new Vector3(Math.cos(q) * w, y, Math.sin(q) * w); k.lock(top.clone().add(new Vector3(0, 0.017 * hs, 0)).addScaledVector(d, 0.006 * hs), d, { len: 0.024 * hs, wide: 0.0085 * hs, thick: 0.8, belly: 0.65, points: 3, skin: s, sink: 'pompon' }); }
    },
  },
  {
    id: 'bear-muffler', label: 'Woolly scarf', about: 'A thick knitted scarf wound twice, one striped end down the breast, one over the shoulder.', slot: 'neck', for: BOTH,
    channels: { wool: { kind: 'knit', color: '#b5363a' }, stripe: { kind: 'knit', color: '#f0e6d0' }, fringe: { kind: 'knit', color: '#f0e6d0' } },
    build(k) {
      const a = k.need('neck'), R = a.r * 0.15, N = 40, lean = Math.max(0, Math.min(0.75, (k.ring(a.at, a.ahead, 8)[0].p.z - k.local('Head', headOf(k.traits))(0, 0, -0.085)[2]) / a.r)); // (a big head on a short neck: it goes round behind it)
      const turn = (d: number, tx: number, ty: number, out: number, w: number) => { const z = a.ahead.clone().add(new Vector3(tx, ty + lean, 0)).normalize(), ring = k.ring(a.at.clone().addScaledVector(a.ahead, d * a.r), z, N), pts = ring.map((q, i) => q.p.addScaledVector(q.n, R * out).addScaledVector(z, R * 0.18 * Math.sin(i * 1.7))); tuck(k, ring.flatMap((q) => [q.p.clone().addScaledVector(q.n, -R * 0.5), q.p]), a.r * 0.26); for (let i = 0; i < 8; i++) { const seg = Array.from({ length: 7 }, (_, j) => pts[(i * 5 + j) % N]); sweep(k.sink(i % 2 ? 'stripe' : 'wool'), seg, (f) => [R * (0.92 + 0.05 * Math.sin(f * 20)), R * w * (0.96 + 0.05 * Math.sin(f * 20 + 1))], (p) => k.skinAt(p), { cols: 10, up: a.ahead.clone().cross(new Vector3(1, 0, 0)), caps: true }); } return ring; };
      turn(-0.2, -0.05, 0.12, 0.65, 1.35);
      const ring = turn(0.16, 0.1, -0.1, 0.95, 1.25), low = ring[Math.round(N * 0.42)], back = ring[Math.round(N * 0.86)];
      const end = (from: Vector3, dir: Vector3, len: number, n: Vector3, lay = false) => {
        const p = hang(k, from, dir, len, R * 0.75, 8, lay), w = a.r * 0.21;
        tuck(k, p.flatMap((q) => [-0.8, 0, 0.8].map((x) => q.clone().addScaledVector(new Vector3().crossVectors(n, dir).normalize(), x * w))), a.r * 0.2);
        for (let i = 0; i < 8; i++) ribbon(k, i % 3 === 2 ? 'stripe' : 'wool', [p[i], p[i].clone().lerp(p[i + 1], 0.5), p[i].clone().lerp(p[i + 1], 1.12)], w * (1 + 0.02 * i), R * 0.42, n);
        const e = p[8], d = e.clone().sub(p[7]).normalize();
        fringe(k, 'fringe', e, new Vector3().crossVectors(n, d).normalize(), d, w * 1.9, a.r * 0.24, 9, k.skinAt(e));
      };
      end(low.p.clone().addScaledVector(low.n, R), new Vector3(0.12, -1, 0.05), a.r * 1.35, new Vector3(0.35, 0.1, 1).normalize());
      end(back.p.clone().addScaledVector(back.n, R * 0.9), new Vector3(-0.75, -0.35, -1), a.r * 1.25, new Vector3(-0.75, 0.75, 0).normalize(), true);
      const q = low.p.clone().addScaledVector(low.n, R * 1.05);
      k.bead('wool', q, [a.r * 0.25, a.r * 0.2, R * 1.15], k.skinAt(q), { rows: 8, cols: 14 });
    },
  },
  {
    id: 'bear-salmon', label: 'Salmon', about: 'The catch, across the jaws, still flapping.', slot: 'face',
    channels: { fish: { kind: 'rubber', color: '#c9604f' }, back: { kind: 'rubber', color: '#5c6f5a' }, belly: { kind: 'rubber', color: '#ecd9c0' }, fin: { kind: 'rubber', color: '#8f4238' }, eye: { kind: 'eye', color: '#f3d36a' }, pupil: { kind: 'eye', color: '#16120f' } },
    build(k) {
      const a = k.need('mouth'), s = k.on(a.bone), u = a.r * 1.85, at = (x: number, y: number, z = 0) => a.at.clone().add(new Vector3(x * u, (y + 0.12 - 0.17 * x * x) * u, (z + 0.18 * Math.sin(x * 1.3)) * u));
      const X = [-1.72, -1.6, -1.3, -0.8, -0.2, 0.5, 1.1, 1.6, 1.86], W = [0.1, 0.12, 0.17, 0.3, 0.4, 0.42, 0.36, 0.22, 0.07], w = (f: number) => { const v = f * 8, i = Math.min(7, Math.floor(v)); return lerp(W[i], W[i + 1], v - i) * u; }, up = new Vector3(0, 1, 0);
      sweep(k.sink('fish'), X.map((x) => at(x, 0)), (f) => [w(f), w(f) * 0.62], s, { cols: 14, caps: true, up });
      sweep(k.sink('back'), X.map((x, i) => at(x, W[i] * 0.3)), (f) => [w(f) * 0.78, w(f) * 0.52], s, { cols: 12, caps: true, up });
      sweep(k.sink('belly'), X.map((x, i) => at(x, -W[i] * 0.3)), (f) => [w(f) * 0.76, w(f) * 0.5], s, { cols: 12, caps: true, up });
      // fins and tail, flat, with rays
      const fin = (p: Vector3, d: Vector3, l: number, wd: number, flat = new Vector3(1, 0, 0)) => { for (const q of [-1, 0, 1]) k.lock(p, d.clone().addScaledVector(flat, q * 0.35), { len: l * u * (q ? 0.9 : 1), wide: wd * u, thick: 0.16, belly: 0.7, skin: s, sink: 'fin', flat }); };
      fin(at(0.1, 0.36), new Vector3(-0.5, 1, 0), 0.38, 0.13);
      fin(at(-1.1, 0.18), new Vector3(-0.8, 1, 0), 0.2, 0.06);
      fin(at(-0.55, -0.28), new Vector3(-0.7, -1, 0), 0.32, 0.1);
      for (const z of [1, -1]) fin(at(0.95, -0.16, z * 0.2), new Vector3(-0.8, -0.6, z * 0.5), 0.34, 0.08, up);
      for (const y of [1, -1]) for (const q of [0, 1, 2]) k.lock(at(-1.62, 0), new Vector3(-1, y * (0.25 + 0.36 * q), 0), { len: u * (0.42 + 0.09 * q), wide: u * 0.1, thick: 0.2, belly: 0.7, skin: s, sink: 'fin', flat: up });
      for (const z of [1, -1]) { k.bead('eye', at(1.55, 0.05, z * 0.115), u * 0.062, s, { rows: 6, cols: 10 }); k.bead('pupil', at(1.565, 0.05, z * 0.155), u * 0.034, s, { rows: 5, cols: 8 }); k.cord('back', [at(1.2, 0.24, z * 0.13), at(1.08, 0.04, z * 0.24), at(1.22, -0.2, z * 0.15)], u * 0.026, s, { cols: 5 }); }
    },
  },
];

registerSpecies({
  id: 'bear',
  label: 'Bear',
  about: 'A mountain of fur on flat soles.',
  group: 'forest',
  plan: 'quadruped',
  scale: 1.9,
  sliders: URSID_SLIDERS,
  options: { ears: { label: 'Ears', values: ['round', 'shaggy'] } },
  patterns: ['plain', 'grizzled', 'bib', 'spectacles', 'collar', 'snow'],
  colors: { coat: '#80542f', dark: '#472c1b', light: '#c08f58', mark: '#efe0c0', muzzle: '#a87a4c', eyes: '#6a3d18', nose: '#1d1716', ear: '#2f1d15', mouth: '#40201f' },
  breeds: {
    brown: { label: 'Brown bear', about: 'The bear of the northern woods: a hump, dark legs and a tan muzzle.' },
    grizzly: { label: 'Grizzly', about: 'A high hump, long claws and silver tips to its fur.', size: 1.1, body: { hump: 1.7, claws: 1.5, fur: 1.25, bulk: 1.1, brow: 0.6, cheeks: 1.2 }, pattern: 'grizzled', colors: { coat: '#6b472c', dark: '#35231a', light: '#d9c7a4', muzzle: '#9a7148' } },
    polar: { label: 'Polar bear', about: 'A long neck, a small head and great white paws, for ice and water.', size: 1.18, body: { neck: 1.75, head: 0.82, hump: 0.1, legs: 1.14, ears: 0.62, bulk: 1.04, trunk: 1.08, brow: 0.1, muzzle: 1.12, paws: 1.22, claws: 0.6, cheeks: 0.65, fur: 0.9 }, pattern: 'snow', colors: { coat: '#f1ebdb', dark: '#c9b88f', light: '#fbf8f0', muzzle: '#f4eee0', eyes: '#33241c', nose: '#17181c', ear: '#4b4640', mouth: '#23222b' } },
    black: { label: 'Black bear', about: 'Smaller and higher on its legs, with a straight face and tall ears.', size: 0.76, body: { hump: 0.12, legs: 1.1, bulk: 0.88, ears: 1.35, brow: 0.35, muzzle: 1.12, cheeks: 0.75, fur: 0.75, claws: 0.6, trunk: 0.95 }, colors: { coat: '#2f2b2e', dark: '#1b191c', light: '#4a4446', muzzle: '#b0855a', ear: '#191517' } },
    sun: { label: 'Sun bear', about: 'The smallest: a short sleek coat, a gold crescent on its breast and a very long tongue.', size: 0.62, body: { fur: 0, hump: 0, legs: 1.02, bulk: 0.8, neck: 0.75, head: 1.18, muzzle: 0.72, brow: 0.9, ears: 0.68, cheeks: 0.7, claws: 1.6, paws: 1.2, trunk: 0.86, belly: 0.4 }, pattern: 'bib', colors: { coat: '#33292a', dark: '#1d1819', light: '#4a3b38', mark: '#eba93a', muzzle: '#cf9a5c', ear: '#1b1414' } },
    spectacled: { label: 'Spectacled bear', about: 'A bear of the cloud forest with cream rings round its eyes.', size: 0.74, body: { hump: 0.2, muzzle: 0.68, brow: 1.1, head: 1.08, fur: 1.05, bulk: 0.95, cheeks: 1.15, ears: 1.05, neck: 0.8 }, pattern: 'spectacles', colors: { coat: '#3a2b27', dark: '#221917', light: '#56403a', mark: '#ecd9ae', muzzle: '#c9a172' } },
    sloth: { label: 'Sloth bear', about: 'A shaggy black mop with a long pale snout and big ragged ears.', size: 0.72, body: { fur: 1.75, hump: 0.4, muzzle: 1.45, ears: 1.45, legs: 1.04, bulk: 0.86, claws: 1.7, brow: 0.2, cheeks: 0.8, belly: 0.3 }, options: { ears: 'shaggy' }, pattern: 'bib', colors: { coat: '#2b2625', dark: '#171414', light: '#4b423f', mark: '#efe2c4', muzzle: '#d2c0a4', ear: '#171212' } },
    cave: { label: 'Cave bear', about: 'A giant of the ice age: steep forehead, great head, high shoulders.', size: 1.42, body: { hump: 1.5, head: 1.24, brow: 2, bulk: 1.22, belly: 1.5, fur: 1.5, legs: 0.96, ears: 0.75, cheeks: 1.35, claws: 1.25, muzzle: 1.15 }, colors: { coat: '#8e5f3d', dark: '#4d2c1f', light: '#c49266', muzzle: '#84583a' } },
    cub: { label: 'Cub', about: 'All head, ears and paws, with a pale collar.', size: 0.4, body: { head: 1.5, ears: 1.35, muzzle: 0.55, hump: 0, legs: 0.76, trunk: 0.76, bulk: 1, belly: 1.8, paws: 1.25, claws: 0.45, fur: 0.85, brow: 1, cheeks: 1.05, neck: 0.75 }, pattern: 'collar', colors: { coat: '#7a4f30', dark: '#4d301f', light: '#b98656', muzzle: '#b98c60' } },
  },
  jawOpen: 9,
  manner: { neck: -3, head: 0, tail: 0, tailRun: 0, wag: 2, wagRate: 0.5, graze: 50 },
  gaits: URSID_GAITS,

  skeleton: (t) => ursidSkeleton(JOINTS, t),
  flesh(k) {
    ursidFlesh(k);
    const hs = headOf(k.traits), h = k.local('Head', hs), e = k.b('ears');
    roundEar(k, h(0.064 + 0.008 * e, 0.102 + 0.013 * e, 0.012), 0.032 * e * hs);
  },
  paint(p, c, t) {
    const { h, hs, j } = at(t), pat = t.pattern, leg = p.part === 'foreleg' || p.part === 'hindleg', foot = p.part === 'paw', head = p.part === 'head' || p.part === 'cheek' || p.part === 'muzzle' || p.part === 'ear', n = cloud(p.x, p.y, p.z, 0.07, t.seed) - 0.5, snow = pat === 'snow';
    p.set(c.coat);
    // a paler saddle of worn fur over the back, dark legs and a dark belly, all with a ragged edge
    if (!head && !leg && !foot) p.mix(c.light, (snow ? 0.8 : 0.38) * edge(p.round + 90 * n, 34, 14)).mix(c.dark, (snow ? 0.3 : 0.55) * edge(-p.round + 60 * n, 46, 14));
    if (leg) p.mix(c.dark, (snow ? 0.25 : 0.82) * edge(p.s + 0.5 * n, snow ? 0.75 : 0.42, 0.06));
    if (foot) p.mix(c.dark, snow ? 0.12 : 0.9);
    if (p.part === 'ear') p.mix(c.dark, snow ? 0 : 0.55);
    if (pat === 'grizzled' && !head && !foot && p.on === 'lock' && noise(p.x, p.y, p.z, 0.011, t.seed + 3) > (leg ? 0.6 : 0.42)) p.mix(c.light, (leg ? 0.3 : 0.62) * edge(p.y + 0.2 * n, 0.3, 0.1));
    if (head) {
      const q = h(0, 0, 0.145), d = Math.hypot(p.x - q[0], (p.y - q[1]) * (p.y > q[1] ? 1.15 : 1), (p.z - q[2]) * 0.8) / hs + 0.1 * n;
      p.mix(c.muzzle, 1 - edge(d, 0.066, 0.012));
      if (!snow) p.mix(c.dark, 0.75 * (1 - edge(Math.abs(p.x) / hs + 0.03 * n, 0.012, 0.012)) * edge(p.y, h(0, 0.02, 0)[1], 0.01) * edge(p.z, h(0, 0, 0.1)[2], 0.02) * (p.part === 'muzzle' ? 1 : 0));
    }
    if (pat === 'spectacles' && (head || p.part === 'neck')) {
      const e = h(0.0435, 0.056, 0.106), x = Math.abs(p.x), d = Math.hypot(x - e[0] - 0.006 * hs, p.y - e[1] - 0.004 * hs, (p.z - e[2]) * 0.7) / hs + 0.05 * n;
      if (head) p.mix(c.mark, edge(d, 0.0235, 0.006) * (1 - edge(d, 0.041, 0.008)));
      // from the rings down the cheeks to the throat
      p.mix(c.mark, (1 - edge(p.from([h(0.066, 0.045, 0.09), h(0.07, 0, 0.07), h(0.03, -0.075, 0.05), h(0, -0.1, 0)], true) / hs + 0.09 * n, 0.024, 0.008)));
    }
    if (pat === 'bib') {
      const [, y0, z0] = j('Neck1'), x = Math.abs(p.x) / (0.7 + 0.3 * t.body.bulk), y = p.y - y0, d = Math.abs(y + 0.115 - 7.5 * x * x) / Math.hypot(1, 15 * x);
      if (p.z > z0 - 0.02 && !head && p.nz > 0) p.mix(c.mark, (1 - edge(d + 0.03 * n, 0.022 - 0.09 * x, 0.007)) * (1 - edge(x, 0.115, 0.01)));
    }
    if (pat === 'collar' && (p.part === 'neck' || p.part === 'trunk' || p.part === 'hump')) p.mix(c.mark, 0.8 * (1 - edge(Math.abs(p.z - j('Neck1')[2] + 0.02 + 0.3 * (p.y - j('Neck1')[1])) + 0.1 * n, 0.042, 0.02)));
    if (p.part === 'muzzle' || p.part === 'cheek') p.mix(c.mouth, p.on ? 0 : lips(p, h, t.body.muzzle, hs));
    if (p.on === 'lid') p.set(c.coat).mix(c.dark, snow ? 0.9 : 0.35); // (darker than the face, or a shut eye is a blind one)
    if (p.on === 'lock') p.tone(0.9 + 0.2 * noise(p.x, p.y, p.z, 0.012, 5));
  },
  fur: { len: 0.05, gap: 0.0105, much: 0.32, dark: 0.32, light: 0.15 },
  parts(k) {
    ursidParts(k);
    if (k.opt('ears') === 'shaggy') {
      const hs = headOf(k.traits), e = k.b('ears'), [ex, ey] = k.local('Head', hs)(0.064 + 0.008 * e, 0.102 + 0.013 * e, 0), r = 0.032 * e * hs;
      k.shag((q) => (q.part === 'ear' && Math.hypot(Math.abs(q.x) - ex, q.y - ey) > r * 0.5 ? 0.9 : 0), { len: 0.055 * hs, wide: 0.013 * hs, gap: 0.016 * hs, rise: 0.5, droop: 0.25, seed: 4, way: (p, n) => [n.x + Math.sign(p.x) * 0.6, n.y - 0.5, -0.3] });
    }
  },
  fine: (_x, y, z, k) => (z > k.j('Head')[2] && y > k.j('Head')[1] - 0.1 ? 2.4 : 1),
  wear: WEAR,
  clips: { ...URSID_CLIPS, ...sitting(40), ...FISHING, ...fights(['Bite', 'Swipe', 'Stamp']) },
});
