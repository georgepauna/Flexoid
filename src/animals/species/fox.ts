import '../clips/quadruped';
import { Matrix4, Vector3 } from 'three';
import { sweep } from '../../core/builder';
import { lerp, TAU } from '../../core/math';
import { lathe, sheet } from '../../core/prims';
import { bell, CANID_WEAR, canidClips, cloak, drape, eyes, feather, fringe, jag, legs, mouth, nose, over, own, pawClaws, ribbon, wound } from '../canids';
import { carried } from '../clips/quadruped';
import { stride } from '../gait';
import { edge, strokes } from '../paint';
import { APose, blinks, hold, keys, ramp, wave } from '../pose';
import { quadruped, QuadJoints, shaped, V3, YZ } from '../skel';
import { ClipContext, registerSpecies, Traits, WearDef } from '../types';
import { backLine, buckle } from '../wear';

/** A red fox's bones as it stands, half a unit high at the withers: 38 cm. Its tail is as long as its body. */
const HEAD: YZ = [0.56, 0.285];
const JOINTS: QuadJoints = {
  body: [0.43, 0], loin: [0.438, -0.095], hips: [0.428, -0.195], chest: [0.415, 0.085],
  neck: [[0.462, 0.18], [0.5, 0.218], [0.532, 0.252]], head: HEAD, jaw: [HEAD[0] - 0.004, HEAD[1] + 0.036],
  tail: [[0.44, -0.285], [0.405, -0.375], [0.365, -0.465], [0.335, -0.56], [0.322, -0.655], [0.328, -0.75], [0.348, -0.83], [0.37, -0.89]],
  fore: { x: 0.06, foot: 0.05, blade: [0.475, 0.125], shoulder: [0.335, 0.2], elbow: [0.262, 0.13], wrist: [0.11, 0.14], ball: [0.02, 0.164] },
  hind: { x: 0.058, foot: 0.058, hip: [0.385, -0.22], knee: [0.255, -0.145], hock: [0.142, -0.292], ball: [0.02, -0.258] },
  eye: [0.0385, HEAD[0] + 0.047, HEAD[1] + 0.0915], ear: [[0.04, HEAD[0] + 0.078, HEAD[1] + 0.018], [0.06, HEAD[0] + 0.125, HEAD[1] + 0.008], [0.078, HEAD[0] + 0.18, HEAD[1] + 0.006]],
};
const headOf = (t: Traits): number => 1.2 * t.body.head * (1 + 0.2 * t.toon);
const joints = (t: Traits): QuadJoints => { const b = t.body; return shaped(JOINTS, { legs: b.legs, trunk: b.trunk, neck: b.neck, tail: b.tail, head: headOf(t), wide: 0.72 + 0.28 * b.bulk }); };
const places = new WeakMap<Traits, { hs: number; j: QuadJoints }>();
const placed = (t: Traits): { hs: number; j: QuadJoints } => {
  let w = places.get(t);
  if (!w) places.set(t, (w = { hs: headOf(t), j: joints(t) }));
  return w;
};
/** The tails of a fox that has more than one: the same bones, each fanned out so many degrees to the side and up. */
const FAN: Record<string, [number, number][]> = { one: [[0, 0]], three: [[0, 34], [36, 14], [-36, 14]], five: [[0, 50], [28, 34], [-28, 34], [52, 10], [-52, 10]] };

const WEAR: WearDef[] = [
  {
    id: 'fox-cloak', label: 'Hooded cloak', about: 'A green travelling cloak with its hood up and two holes for the ears, closed at the throat with a leaf of brass. For going where a fox had better not be seen.', slot: 'body',
    channels: { cloth: { kind: 'cloth', color: '#3f6b4c' }, hem: { kind: 'cloth', color: '#d3ab52' }, metal: { kind: 'metal', color: '#c99b45' }, cord: { kind: 'braid', color: '#d3ab52' } },
    build(k) {
      const g = k.need('girth'), N = k.need('neck'), r = g.r, t = r * 0.055, hs = headOf(k.traits), h = k.local('Head', hs), [hp, ch] = [k.j('Hips'), k.j('Chest')], n = [1, 2, 3].map((i) => k.j(`Neck${i}`));
      // over the back, longer behind, in folds that open towards its edge
      const line = backLine(k, 0, 1, 9).map((p, i) => [0, p[1], i ? p[2] : hp[2] - 0.055] as V3);
      cloak(k, 'cloth', line, { reach: (f) => r * (3.3 - 0.95 * f + 0.1 * Math.cos(f * 26)), off: t * 1.1, thick: t * 0.8, rows: 28, cols: 28, flare: 0.22, hem: 'hem' });
      // the cowl lies over its front edge; the hood goes on up from it, past the ears to the brow
      drape(k, 'cloth', [{ c: [0, ch[1] + 0.005, ch[2] - 0.012], z: [0, 0.12, 1], off: t * 2.6, arc: [-128, 128] }, { c: [0, n[0][1] - 0.035, n[0][2] - 0.035], z: [0, 0.6, 1], off: t * 2, arc: [-148, 148] }, { c: n[1], z: [0, 0.9, 0.9], off: t * 1.3, arc: [-164, 164] }, { c: n[2], z: [0, 0.8, 0.9], off: t * 1.1, arc: [-164, 164] }], { thick: t * 0.8, rows: 12, cols: 34, hem: 'hem', limbs: true, fold: (f, a) => (1 - f) * t * 0.7 * Math.cos(a * 0.16) });
      drape(k, 'cloth', [{ c: n[1], z: [0, 0.9, 0.9], off: t * 0.9, arc: [-160, 160] }, { c: h(0, 0.02, -0.012), z: [0, 0.45, 1], off: 0.008 * hs, arc: [-138, 138] }, { c: h(0, 0.03, 0.03), z: [0, 0.12, 1], off: 0.009 * hs, arc: [-122, 122] }, { c: h(0, 0.034, 0.062), z: [0, 0.05, 1], off: 0.014 * hs, arc: [-114, 114] }], { thick: t * 0.8, rows: 14, cols: 32, hem: 'hem' });
      // a seam round the root of each ear
      const big = k.b('ears');
      k.sides((s) => { const c = v(h(s * 0.0435, 0.081, 0.0165)), up = new Vector3(s * 0.2, 1, -0.1).normalize(), x = new Vector3(1, 0, 0).addScaledVector(up, -up.x).normalize(), z = new Vector3().crossVectors(x, up), w = 0.03 * hs * Math.pow(big, 0.9); sweep(k.sink('hem'), Array.from({ length: 18 }, (_, i) => { const a = (i / 18) * TAU, p = c.clone().addScaledVector(x, Math.cos(a) * w).addScaledVector(z, Math.sin(a) * w * 0.78), q = k.flesh.hit([p.x * 0.4, h(0, 0.03, 0)[1], p.z], p.clone().sub(new Vector3(p.x * 0.4, h(0, 0.03, 0)[1], p.z)), 0.3); return q ? q.addScaledVector(q.clone().sub(v(h(0, 0.03, 0.02))).normalize(), 0.0095 * hs + t * 0.8) : p; }), t * 0.7, k.on('Head'), { closed: true, cols: 6 }); });
      // the clasp, and the cord it holds
      const at = k.flesh.hit(N.at.clone().addScaledVector(N.ahead, -N.r * 0.5), [0, -0.5, 1], 0.5)!, m = k.skinAt(at), o = new Vector3(0, -0.25, 1).normalize(), c = at.clone().addScaledVector(o, t * 2.4);
      for (const [a, l] of [[0, 1.1], [58, 0.85], [-58, 0.85]]) k.lock(c.clone().addScaledVector(o, t * 0.2), new Vector3(Math.sin((a * Math.PI) / 180), -Math.cos((a * Math.PI) / 180), -0.1), { len: r * 0.42 * l, wide: r * 0.13, thick: 0.3, belly: 0.45, flat: new Vector3(Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180), 0), skin: m, sink: 'metal' });
      k.bead('metal', c, r * 0.115, m);
      k.sides((s) => { k.cord('cord', [c, c.clone().add(new Vector3(s * r * 0.3, r * 0.14, -r * 0.03)), c.clone().add(new Vector3(s * r * 0.55, r * 0.36, -r * 0.2))], t * 0.45, m, { cols: 6 }); k.cord('cord', [c, c.clone().add(new Vector3(s * r * 0.08, -r * 0.3, r * 0.06)), c.clone().add(new Vector3(s * r * 0.13, -r * 0.62, r * 0.05))], t * 0.4, m, { cols: 6 }); k.lock(c.clone().add(new Vector3(s * r * 0.13, -r * 0.58, r * 0.05)), [0, -1, 0], { len: r * 0.24, wide: r * 0.06, thick: 0.9, skin: m, sink: 'cord', points: 3 }); });
    },
  },
  {
    id: 'fox-satchel', label: 'Satchel', about: 'A leather satchel on a long strap, with a map and a loaf sticking out from under its flap.', slot: 'back',
    channels: { leather: { kind: 'leather', color: '#a87444' }, flap: { kind: 'leather', color: '#8d5a34' }, strap: { kind: 'leather', color: '#4a2f1e' }, metal: { kind: 'metal', color: '#c9a45a' }, paper: { kind: 'plastic', color: '#eadfbf' }, seal: { kind: 'plastic', color: '#b23a2c' }, bread: { kind: 'felt', color: '#c98a45' } },
    build(k) {
      const g = k.need('girth'), r = g.r, t = r * 0.06, zc = k.j('Body')[2] - r * 0.1, on = k.on('Body'), hit = k.flesh.hit([0, k.j('Body')[1] - r * 0.15, zc], [1, 0, 0], 1, true)!, [L, H, W] = [r * 1.08, r * 0.9, r * 0.34];
      // it hangs on its left side: x out from the flank, y up along it, z ahead
      const lean = new Vector3(0.16, 1, 0).normalize(), x = new Vector3(1, -0.16, 0).normalize(), z = new Vector3(0, 0, 1), c = hit.clone().addScaledVector(x, W + t * 1.4 + 0.004 * k.b('fur')).add(new Vector3(0, -r * 0.2, 0)), m = new Matrix4().makeBasis(x, lean, z).setPosition(c), at = (a: number, b: number, d: number) => new Vector3(a, b, d).applyMatrix4(m);
      k.press([hit, ...[-1, -0.5, 0.5, 1].flatMap((e) => [-0.8, 0, 0.7].map((y) => k.flesh.onto(hit.clone().add(new Vector3(0, y * H, e * L)), true).p))], 0.05);
      const bag = (ch: string, p: Vector3, s: V3, e: number, w?: (q: Vector3) => void) => k.bead(ch, [0, 0, 0], [1, 1, 1], on, { rows: 14, cols: 24, warp: (q) => { q.multiplyScalar(boxed3(q, e)); w?.(q); q.set(q.x * s[0], q.y * s[1], q.z * s[2]).add(p).applyMatrix4(m); } });
      bag('leather', new Vector3(0, 0, 0), [W, H, L], 0.62, (q) => { q.x *= 1 + 0.16 * Math.max(0, -q.y); q.z *= 1 + 0.05 * -q.y; });
      // the flap: over the top and two thirds down the outside, with a stitched edge
      const fl = (u: number, f: number, d: number) => { const a = f * 1.62, w = L * (1.045 - 0.12 * Math.max(0, f - 0.6) * 2.5 * Math.abs(u)); return f < 0.36 ? at(lerp(-W * 0.8, W * 0.98, f / 0.36) + 0, H * (0.93 + 0.14 * Math.sin((f / 0.36) * Math.PI * 0.75)) + d, u * w) : at(W * (1.08 + 0.14 * Math.sin(((f - 0.36) / 0.64) * Math.PI * 0.8)) + d, H * (0.86 - (a - 0.58) * (1.18 - 0.2 * u * u)), u * w); };
      sheet(k.sink('flap'), 12, 10, (u, f, out) => { out.copy(fl(u * 2 - 1, f, t * 0.7)); }, () => on, (p) => p.clone().sub(at(-W, -H * 0.4, 0)));
      sheet(k.sink('flap'), 12, 10, (u, f, out) => { out.copy(fl(u * 2 - 1, f, 0)); }, () => on, (p) => at(-W, -H * 0.4, 0).sub(p));
      const rim = [...Array.from({ length: 13 }, (_, i) => fl(-1, i / 12, t * 0.35)), ...Array.from({ length: 7 }, (_, i) => fl(-1 + ((i + 1) / 8) * 2, 1, t * 0.35)), ...Array.from({ length: 13 }, (_, i) => fl(1, 1 - i / 12, t * 0.35))];
      k.cord('strap', rim, t * 0.5, on, { cols: 6 });
      // two straps down over it into their buckles
      for (const s of [1, -1]) {
        const d = s * L * 0.5;
        k.cord('strap', [0.3, 0.55, 0.8, 1.02].map((f) => fl(d / L, Math.min(1, f), t * 1.1).add(new Vector3(0, f > 1 ? -r * 0.14 : 0, 0))), [t * 0.35, r * 0.075], on, { cols: 7, up: x });
        const p = fl(d / L, 0.92, t * 1.5);
        buckle(k, 'metal', { p, n: x }, r * 0.2, new Vector3(0, 1, 0), on);
      }
      // what sticks out behind: a map with its seal, and a loaf
      k.cord('paper', [at(0, H * 0.7, -L * 0.62), at(-W * 0.05, H * 1.25, -L * 0.86), at(-W * 0.1, H * 1.72, -L * 1.06)], r * 0.13, on, { cols: 12 });
      k.cord('strap', [at(-W * 0.1, H * 1.72, -L * 1.06), at(-W * 0.103, H * 1.735, -L * 1.068)], r * 0.07, on, { cols: 10 });
      sweep(k.sink('seal'), Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * TAU, y = new Vector3(0, 0.93, -0.36), q = at(-W * 0.06, H * 1.34, -L * 0.9); return q.addScaledVector(x, Math.cos(a) * r * 0.14).addScaledVector(new Vector3().crossVectors(x, y).normalize(), Math.sin(a) * r * 0.14); }), r * 0.028, on, { closed: true, cols: 6 });
      k.bead('bread', at(0, H * 1.02, L * 0.72), [r * 0.17, r * 0.2, r * 0.42], on, { rows: 10, cols: 14, turn: [-34, 0, 0] });
      // the strap goes over the back and down before the right foreleg, a girth keeps it from swinging
      const s = k.strap('strap', [0, g.at.y, zc + r * 0.42], [0.62, 0, 1], { wide: r * 0.2, thick: t * 0.8, off: t * 0.5 }), b = s[Math.round(s.length * 0.86)];
      buckle(k, 'metal', b, r * 0.23, new Vector3().crossVectors(b.n, new Vector3(0.62, 0, 1)), k.trunkAt(b.p));
      k.strap('strap', [0, g.at.y, zc - r * 0.05], [0, 0, 1], { wide: r * 0.15, thick: t * 0.7, off: t * 0.4 });
      for (const e of [1, -1]) k.bead('metal', at(-W * 0.2, H * 0.98, e * L * 0.92), r * 0.075, on, { rows: 6, cols: 8 });
    },
  },
  {
    id: 'fox-mask', label: 'Masquerade mask', about: 'A half mask of black velvet with a gilt edge and feathers at its corners. Nobody would ever guess.', slot: 'face',
    channels: { velvet: { kind: 'felt', color: '#2c2836' }, gilt: { kind: 'metal', color: '#d0a64a' }, feather: { kind: 'felt', color: '#8c2f4a' }, light: { kind: 'felt', color: '#e2b04a' }, quill: { kind: 'plastic', color: '#d8c7a0' }, ribbon: { kind: 'cloth', color: '#8c2f4a' }, jewel: { kind: 'glass', color: '#b0263e' } },
    build(k) {
      const hs = headOf(k.traits), h = k.local('Head', hs), s = k.on('Head'), er = 0.0155 * hs * k.b('eyes'), t = 0.0022 * hs, E = v(h(0.0385, 0.047, 0.0915)), n0 = new Vector3(0.62, 0.12, 1).normalize(), y = new Vector3(0, 1, 0).addScaledVector(n0, -n0.y).normalize(), x = new Vector3().crossVectors(y, n0), cols = 32, rows = 5;
      // one half round the eye: from the bridge of the nose, up over the brow to a point at the temple, and under the eye again
      const outer = (a: number) => { const d = (a * 180) / Math.PI, peak = Math.exp(-(((d - 34) / 24) ** 2)); return er * (1.95 + 0.95 * peak + 0.75 * Math.exp(-(((d - 182) / 34) ** 2)) + 0.25 * Math.exp(-(((d - 262) / 30) ** 2))); };
      const P = (a: number, f: number, lift: number) => { const l = lerp(er * 1.24, outer(a), f), p = E.clone().addScaledVector(x, Math.cos(a) * l).addScaledVector(y, Math.sin(a) * l); p.x = Math.max(p.x, 0); const c = v(h(0, 0.026, Math.min(0.1, (p.z - h(0, 0, 0)[2]) / hs))), q = k.flesh.onto(p), o = q.n.lerp(p.clone().sub(c).normalize(), 0.5); if (p.x === 0) o.x = 0; o.normalize(); return q.p.addScaledVector(o, 0.0035 * hs + lift + 0.004 * hs * (1 - f)); };
      const pts = Array.from({ length: cols }, (_, i) => Array.from({ length: rows + 1 }, (_, j) => P((i / cols) * TAU, j / rows, 0)));
      k.sides((e) => {
        const M = (p: Vector3) => new Vector3(p.x * e, p.y, p.z), at = (u: number, f: number) => M(pts[Math.round(u * cols) % cols][Math.round(f * rows)]), c = M(E.clone().addScaledVector(n0, -0.05 * hs));
        sheet(k.sink('velvet'), rows, cols, (u, f, out) => { out.copy(at(u, f)); }, () => s, (p) => p.clone().sub(c), true);
        for (const [f, w] of [[0, 1], [1, 1.15]]) sweep(k.sink('gilt'), pts.map((q) => M(q[f ? rows : 0])), t * w, s, { closed: true, cols: 6 });
        // feathers at the temple, fanned back and up
        const root = at(34 / 360, 0.86);
        for (const [i, l] of [[0, 0.086], [1, 0.1], [2, 0.078]]) { const d = new Vector3(e * (0.5 + 0.22 * i), 0.95 - 0.42 * i, -0.75 - 0.1 * i).normalize(); feather(k, i === 1 ? 'light' : 'feather', 'quill', root.clone().addScaledVector(d, -0.008 * hs), d, l * hs, 0.0135 * hs, new Vector3().crossVectors(d, new Vector3(e, 0.3, 0.6)), s, 0.12); }
        k.bead('jewel', root, [0.0062 * hs, 0.0075 * hs, 0.0062 * hs], s, { rows: 7, cols: 10 });
      });
      const front = k.flesh.hit(h(0, 0.03, 0.09), [0, 1, 0.35], 0.3);
      if (front) { k.bead('jewel', front.addScaledVector(new Vector3(0, 0.9, 0.4), 0.0055 * hs), [0.007 * hs, 0.0055 * hs, 0.009 * hs], s, { rows: 7, cols: 10, turn: [25, 0, 0] }); }
      // tied behind the ears with a ribbon
      const back = k.strap('ribbon', h(0, 0.03, -0.004), [0, 0.42, 1], { wide: 0.012 * hs, thick: t, skin: k.skinAt }), N = back.length;
      k.sides((e) => { const a = pts[Math.round((20 / 360) * cols)][rows], from = new Vector3(a.x * e, a.y, a.z), to = back[Math.round(N * (e > 0 ? 0.25 : 0.75))].p, m = k.flesh.onto(from.clone().lerp(to, 0.5)); ribbon(k, 'ribbon', [from, m.p.addScaledVector(m.n, t * 1.5), to], 0.006 * hs, t * 0.5, [e, 0.2, 0], s); });
    },
  },
  {
    id: 'fox-feathercap', label: 'Feathered cap', about: 'A felt cap turned up behind and pointed before, with a pheasant\'s feather: it robs the rich, and has a hat for it.', slot: 'head',
    channels: { felt: { kind: 'felt', color: '#4f6b35' }, inner: { kind: 'felt', color: '#3a5028' }, band: { kind: 'leather', color: '#6d4327' }, metal: { kind: 'metal', color: '#c9a45a' }, feather: { kind: 'felt', color: '#a8502c' }, light: { kind: 'felt', color: '#e8dcc0' }, quill: { kind: 'plastic', color: '#d8c7a0' } },
    build(k) {
      const a = k.need('hat'), hs = headOf(k.traits), s = k.on('Head'), R = 0.047 * hs, m = new Matrix4().makeTranslation(a.at.x, a.at.y - R * 0.16, a.at.z + R * 0.12).multiply(new Matrix4().makeRotationZ(-0.1)).multiply(new Matrix4().makeRotationX(0.1)), at = (x: number, y: number, z: number) => new Vector3(x * R, y * R, z * R).applyMatrix4(m);
      // narrow across, for it sits between the ears; the crown leans back and has a dent along it
      const shape = (p: Vector3) => { p.x *= 0.74; p.z *= p.z > 0 ? 1.3 : 1.05; }, crown = (p: Vector3) => { shape(p); const h = p.y / R; p.z -= R * 0.3 * Math.max(0, h) ** 1.5 * 0.6; if (h > 0.7) p.y -= R * 0.22 * Math.exp(-((p.x / (R * 0.24)) ** 2)) * Math.min(1, (h - 0.7) * 4); };
      lathe(k.sink('felt'), ([[0.94, 0], [0.93, 0.3], [0.86, 0.66], [0.7, 0.98], [0.4, 1.16], [0.02, 1.2]] as [number, number][]).map(([r, y]) => [r * R, y * R] as [number, number]), m, s, { cols: 24, warp: crown });
      // the brim: down to a beak before, turned up high at the sides and behind
      const brim = (lift: number) => (p: Vector3) => { const r = Math.hypot(p.x, p.z) / R, c = p.z / (r * R), e = Math.max(0, r - 0.94) / 0.5; shape(p); if (c > 0) p.z += R * 0.85 * e * c ** 3; p.y += R * e * (c > 0.55 ? lerp(0.35, -0.12, (c - 0.55) / 0.45) : 0.35 + 0.4 * Math.min(1, (0.55 - c) / 1)) * 1.1 + lift; p.x *= 1 - 0.2 * e; };
      lathe(k.sink('felt'), [[0.92 * R, 0], [1.1 * R, 0], [1.28 * R, 0], [1.44 * R, 0]], m, s, { cols: 28, warp: brim(R * 0.07) });
      lathe(k.sink('inner'), [[1.44 * R, 0], [1.28 * R, 0], [1.1 * R, 0], [0.92 * R, 0]], m, s, { cols: 28, warp: brim(0) });
      sweep(k.sink('band'), Array.from({ length: 28 }, (_, i) => { const q = (i / 28) * TAU, p = new Vector3(Math.cos(q) * 1.44 * R, 0, Math.sin(q) * 1.44 * R); brim(R * 0.035)(p); return p.applyMatrix4(m); }), R * 0.05, s, { closed: true, cols: 6 });
      lathe(k.sink('band'), ([[0.95, 0.06], [0.985, 0.1], [0.97, 0.3], [0.92, 0.34]] as [number, number][]).map(([r, y]) => [r * R, y * R] as [number, number]), m, s, { cols: 24, warp: crown });
      // two feathers in the band at its left side, long and back
      const root = at(0.6, 0.3, 0.3), d = new Vector3(-0.06, 0.95, -0.8).normalize(), flat = new Vector3(0.5, 0.6, 0.8);
      feather(k, 'feather', 'quill', root, d, R * 3.3, R * 0.27, flat, s, 0.16);
      feather(k, 'light', 'quill', root.clone().add(new Vector3(R * 0.06, 0, 0)), new Vector3(-0.02, 0.62, -1), R * 2.1, R * 0.2, flat, s, 0.1);
      k.bead('metal', root.clone().add(new Vector3(R * 0.06, 0, R * 0.04)), [R * 0.08, R * 0.16, R * 0.16], s, { rows: 7, cols: 12 });
    },
  },
  {
    id: 'fox-tailbells', label: 'Ribbon and bells', about: 'A red ribbon tied round the brush, with two small bells. So much for stealth.', slot: 'tail',
    channels: { ribbon: { kind: 'cloth', color: '#b23a2c' }, hem: { kind: 'cloth', color: '#e6c25a' }, bell: { kind: 'metal', color: '#d6ac4c' }, dark: { kind: 'metal', color: '#4a3b22' } },
    build(k) {
      // (more tails than one are tied together where they part)
      const T = k.skel.roles.tail, i = k.opt('tails') === 'one' ? 1 : 0, a = v(k.j(T[i])), b = v(k.j(T[i + 1])), z = b.clone().sub(a).normalize(), c = a.clone().lerp(b, 0.35), on = k.on(T[i]), r = (k.flesh.hit(c, [1, 0, 0], 0.3) ?? new Vector3(0.03)).x, w = wound(k, 'ribbon', c, z, r * (i ? 1.25 : 2), r * 0.62, r * 0.1, on);
      for (const e of [-1, 1]) wound(k, 'hem', c.clone().addScaledVector(z, e * r * 0.3), z, r * (i ? 1.27 : 2.02), r * 0.11, r * 0.14, on);
      // the bow on top, its ends down both sides
      const top = w[0], up = top.n, x = new Vector3(1, 0, 0), p = top.p.clone().addScaledVector(up, r * 0.06);
      for (const s of [1, -1]) {
        const way = (l: number, y: number, back: number) => p.clone().addScaledVector(x, s * l * r * 1.3).addScaledVector(up, y * r * 1.2).addScaledVector(z, back * r);
        ribbon(k, 'ribbon', [way(0, 0, 0), way(0.55, 0.5, -0.06), way(1.12, 0.52, 0), way(1.2, 0.2, 0.06), way(0.6, 0.02, 0.06), way(0, 0, 0)], (f) => r * (0.13 + 0.2 * Math.sin(Math.PI * f) ** 0.6), r * 0.045, z.clone().cross(x), on);
        ribbon(k, 'ribbon', [way(0, 0, 0.05), way(0.5, 0.1, 0.36), way(1.0, -0.3, 0.7), way(1.2, -0.85, 0.86)], (f) => r * (0.12 + 0.14 * f), r * 0.04, up, on);
      }
      k.bead('ribbon', p, [r * 0.2, r * 0.16, r * 0.24], on, { rows: 7, cols: 10 });
      for (const f of [0.44, 0.57]) { const q = w[Math.round(f * w.length)]; k.cord('hem', [q.p, q.p.clone().add(new Vector3(0, -r * 0.16, 0))], r * 0.04, on, { cols: 5 }); bell(k, 'bell', 'dark', q.p.clone().add(new Vector3(0, -r * 0.12, 0)), r * 0.24, on); }
    },
  },
];

registerSpecies({
  id: 'fox',
  label: 'Fox',
  about: 'Small, light and quick, with a pointed face between great ears, black stockings and a tail as big as itself. With its kin from the ice to the desert.',
  group: 'forest',
  plan: 'quadruped',
  scale: 0.75,
  sliders: {
    legs: { label: 'Legs', min: 0.65, max: 1.3 },
    trunk: { label: 'Length', min: 0.8, max: 1.25 },
    bulk: { label: 'Bulk', min: 0.75, max: 1.5 },
    neck: { label: 'Neck', min: 0.5, max: 1.7 },
    head: { label: 'Head', min: 0.8, max: 1.4 },
    muzzle: { label: 'Muzzle', min: 0.55, max: 1.2 },
    jowl: { label: 'Cheeks', min: 0.7, max: 1.5 },
    ears: { label: 'Ears', min: 0.45, max: 1.9 },
    eyes: { label: 'Eyes', min: 0.8, max: 1.4 },
    paws: { label: 'Paws', min: 0.8, max: 1.4 },
    tail: { label: 'Tail', min: 0.6, max: 1.25 },
    brush: { label: 'Brush', min: 0.4, max: 1.4 },
    fur: { label: 'Fur', min: 0, max: 1.7 },
  },
  options: { tails: { label: 'Tails', values: ['one', 'three', 'five'] }, ears: { label: 'Ears', values: ['pointed', 'round'] } },
  patterns: ['red', 'silver', 'cross', 'plain', 'grizzled', 'sand', 'mask', 'marked'],
  colors: { coat: '#cf6a26', dark: '#2a201e', light: '#f6eee0', tan: '#a94a1c', eyes: '#d98a1f', nose: '#1d1716', earIn: '#d8b8a4', mouth: '#53222a', paint: '#c23a2e' },
  breeds: {
    red: { label: 'Red fox', about: 'The one everybody knows, from the hedge and from the fables.' },
    silver: { label: 'Silver fox', about: 'Black, frosted with silver, the tip of its tail white.', body: { fur: 1.2, brush: 1.12, jowl: 1.05 }, pattern: 'silver', colors: { coat: '#34343b', dark: '#1b1a1f', light: '#e4e6ea', tan: '#4a4a52', eyes: '#e0a52c', earIn: '#6d6769' } },
    arctic: { label: 'Arctic fox', about: 'Round and white, with short ears, short legs and fur to its toes.', size: 0.85, body: { fur: 1.6, bulk: 1.42, legs: 0.74, trunk: 0.92, muzzle: 0.7, ears: 0.55, jowl: 1.35, head: 1.02, paws: 1.2, brush: 1.2, tail: 0.88, neck: 0.85 }, manner: { tail: 5 }, options: { ears: 'round' }, pattern: 'plain', colors: { coat: '#f1efe9', dark: '#c3c6cb', light: '#ffffff', tan: '#d6d3cc', eyes: '#c98a35', earIn: '#d8c4ba' } },
    fennec: { label: 'Fennec', about: 'The smallest of them all, with the largest ears: it hears a beetle under the sand.', size: 0.56, body: { fur: 0.75, bulk: 0.94, legs: 0.9, trunk: 0.86, muzzle: 0.68, ears: 1.85, eyes: 1.3, jowl: 1, head: 1.16, paws: 0.95, tail: 0.76, brush: 0.78, neck: 0.85 }, manner: { tempo: 1 }, pattern: 'sand', colors: { coat: '#e3bf88', dark: '#4a3527', light: '#fbf3e3', tan: '#cf9f62', eyes: '#3d2415', earIn: '#ecc9b0' } },
    grey: { label: 'Grey fox', about: 'Pepper and salt with rusty sides and a black stripe down its tail: the one that climbs trees.', size: 0.95, body: { fur: 0.85, legs: 0.9, bulk: 1.05, muzzle: 0.85, ears: 0.8, tail: 0.96, brush: 0.9, jowl: 1.05 }, pattern: 'grizzled', colors: { coat: '#81807f', dark: '#262426', light: '#f0ebe0', tan: '#c1713a', eyes: '#8a5a2a' } },
    bateared: { label: 'Bat-eared fox', about: 'A slight insect hunter in a black mask, under ears as long as its face.', size: 0.8, body: { fur: 0.65, bulk: 0.86, legs: 1.12, muzzle: 0.8, ears: 1.55, head: 1, jowl: 0.85, tail: 0.8, brush: 0.85, trunk: 0.92 }, manner: { tempo: 1 }, options: { ears: 'round' }, pattern: 'mask', colors: { coat: '#a89472', dark: '#241f1f', light: '#ece0c6', tan: '#8a7654', eyes: '#6b3f1d', earIn: '#d9c0aa' } },
    spirit: { label: 'Spirit fox', about: 'White with red signs on its brow, and with more tails the older it grows.', size: 1.15, body: { fur: 1.1, bulk: 0.88, legs: 1.18, neck: 1.18, muzzle: 1.06, ears: 1.2, tail: 1.1, brush: 0.95 }, options: { tails: 'three' }, pattern: 'marked', colors: { coat: '#f3efe8', dark: '#3a2f3a', light: '#ffffff', tan: '#e3dbd0', eyes: '#d8a62e', earIn: '#e6b9ae', paint: '#c23a2e' } },
  },
  jawOpen: 9,
  lidShut: 106,
  // (hardly any white shows in a wild dog's eye)
  channels: { eyeWhite: { kind: 'eye', color: '#43291c' } },
  manner: { neck: 2, head: -4, tail: -3, tailRun: 20, wag: 4, wagRate: 0.4, graze: 64, tempo: 1.1 },
  // (carried a little lower than a dog: the forelegs of these are short, and a knee that is pulled straight snaps)
  gaits: { gallop: { arch: { much: 32, at: 0.93 }, time: 0.46, carry: -0.09 } },

  skeleton: (t) => quadruped(joints(t)),

  flesh(k) {
    const f = k.flesh, w = k.b('bulk'), fur = k.b('fur'), hs = headOf(k.traits), mz = k.b('muzzle'), jo = k.b('jowl'), fat = 0.0085 * fur;
    f.cell = 0.0112;
    const [, by, bz] = k.j('Body'), [, ly, lz] = k.j('Loin'), [, hy, hz] = k.j('Hips'), [, cy] = k.j('Chest'), [, sy, sz] = k.j('LeftUpperArm'), [, ey] = k.j('LeftForearm'), [, wy, wz] = k.j('LeftBlade');
    const keel = Math.min(cy - 0.08, ey + 0.012) - fat, deep = (top: number, low: number): [number, number] => [(top + low) / 2, (top - low) / 2], [y1, r1] = deep(by + 0.058 * w + fat, lerp(keel, by - 0.07, 0.3)), [y2, r2] = deep(wy + 0.022 * w + fat, keel), [y3, r3] = deep(cy + 0.075, keel + 0.03);
    f.tube({ part: 'trunk', bones: ['Hips', 'Loin', 'Body', 'Chest'], k: 0.035, keys: [
      { p: [0, hy - 0.022, hz - 0.095], r: [0.036 * w, 0.048] },
      { p: [0, hy - 0.016, hz - 0.02], r: [0.06 * w + fat, 0.062 + fat, 0.068] },
      { p: [0, ly - 0.012, lz], r: [0.054 * w + fat, 0.056 * w + fat, 0.06 * w + fat] },
      { p: [0, y1, bz + 0.012], r: [0.064 * w + fat, r1] },
      { p: [0, y2, wz - 0.035], r: [0.068 * w + fat, r2] },
      { p: [0, y3, sz - 0.02], r: [0.056 * w + fat, r3] },
      { p: [0, sy + 0.035, sz + 0.02], r: [0.032 * w, 0.045] },
    ] });
    // a slim neck, that the fur of the throat makes thick
    const n = [1, 2, 3].map((i) => k.j(`Neck${i}`)), h = k.local('Head', hs);
    f.tube({ part: 'neck', bones: ['Chest', 'Neck1', 'Neck2', 'Neck3', 'Head'], k: 0.035, keys: [
      { p: [0, n[0][1] - 0.05, n[0][2] - 0.055], r: [0.056 * w + fat, 0.068, 0.085] },
      { p: [0, n[0][1] - 0.022, n[0][2] + 0.002], r: [0.05 * w + 0.016 * fur, 0.05 + 0.006 * fur, 0.07 + 0.012 * fur] },
      { p: [0, n[1][1] - 0.008, n[1][2] + 0.004], r: [0.043 * w + 0.018 * fur, 0.043 + 0.006 * fur, 0.05 + 0.018 * fur] },
      { p: [0, n[2][1] - 0.004, n[2][2] + 0.002], r: [0.04 * w + 0.015 * fur, 0.042 + 0.005 * fur, 0.044 + 0.014 * fur] },
      { p: h(0, 0.024, 0.008), r: [0.046 * hs, 0.042 * hs] },
    ] });
    // the head: a small round skull with wide cheeks, that runs to a point
    f.ball({ part: 'head', bone: 'Head', at: h(0, 0.044, 0.032), r: [0.066 * hs, 0.05 * hs, 0.071 * hs], k: 0.028 * hs });
    f.tube({ part: 'muzzle', bones: ['Head'], k: 0.026 * hs, e: 2.3, cap: 0.8, keys: [
      { p: h(0, 0.028, 0.062), r: [0.045 * hs, 0.038 * hs, 0.037 * hs] },
      { p: h(0, 0.021, 0.085 + 0.026 * mz), r: [0.0325 * hs, 0.028 * hs, 0.028 * hs] },
      { p: h(0, 0.015, 0.085 + 0.066 * mz), r: [0.0245 * hs, 0.022 * hs, 0.022 * hs] },
      { p: h(0, 0.011, 0.085 + 0.104 * mz), r: [0.0195 * hs, 0.018 * hs, 0.018 * hs] },
    ] });
    f.tube({ part: 'jaw', bones: ['Jaw'], k: 0.014 * hs, e: 2.2, cap: 0.8, keys: [
      { p: h(0, -0.004, 0.034), r: [0.04 * hs, 0.024 * hs] },
      { p: h(0, -0.013, 0.085 + 0.026 * mz), r: [0.0265 * hs, 0.018 * hs] },
      { p: h(0, -0.015, 0.085 + 0.086 * mz), r: [0.016 * hs, 0.0135 * hs] },
    ] });
    f.both(() => {
      f.ball({ part: 'head', bone: 'Head', at: h(0.045 * (0.7 + 0.3 * jo), 0.012, 0.036), r: [0.034 * hs * jo, 0.036 * hs, 0.038 * hs], k: 0.028 * hs });
      f.tube({ part: 'head', bones: ['Head'], k: 0.018 * hs, keys: [
        { p: h(0.012, 0.052, 0.1), r: 0.008 * hs },
        { p: h(0.034, 0.066, 0.09), r: 0.0105 * hs },
        { p: h(0.056, 0.07, 0.066), r: 0.0105 * hs },
      ] });
      f.dig({ cut: 'socket', at: h(0.039, 0.0475, 0.094), r: 0.0145 * hs, k: 0.008 * hs });
      f.ball({ part: 'head', bone: 'Head', at: h(0.041, 0.0285, 0.08), r: [0.017 * hs, 0.0105 * hs, 0.018 * hs], k: 0.014 * hs });
      f.crease([h(0.031, 0.006, 0.084), h(0.0285, 0.0, 0.085 + 0.04 * mz), h(0.02, -0.002, 0.085 + 0.095 * mz)], 0.006 * hs, -0.0026 * hs, null);
    });
    f.mouth({ corner: h(0, 0.0, 0.072), tip: h(0, -0.0045, 0.085 + 0.104 * mz), open: 9, gap: 0.0048 * hs });

    legs(k, { u: 0.74 * (0.85 + 0.15 * w), paw: 1.02 * k.b('paws'), bulk: w * 0.92, fat: fat * 0.9 });
    f.finer('y', 0, 0.05, 1.5);
    f.finer('y', h(0, -0.035, 0)[1], h(0, 0.09, 0)[1], 1.6);
    f.finer('z', h(0, 0, 0.055)[2], h(0, 0, 0.22)[2], 1.5);

    // the brush: from a thin root it swells to as thick as the body, and ends in a point
    const tail = k.skel.roles.tail, root = v(k.j(tail[0])), br = k.b('brush'), T = tail.length, last = k.j(tail[T - 1]), prev = k.j(tail[T - 2]);
    const line = [...tail.map((b) => k.j(b)), [0, last[1] + 1.25 * (last[1] - prev[1]), last[2] + 1.25 * (last[2] - prev[2])] as V3], R = (i: number) => (0.021 + (0.02 + 0.055 * br) * Math.pow(Math.sin(Math.PI * Math.pow(i / T, 1.3)), 1.15)) * (0.72 + 0.28 * fur);
    FAN[k.opt('tails')].forEach(([side, up], i, all) => {
      const thin = all.length > 1 ? 0.78 : 1, turned = line.map((p) => fan(p, root, side, up));
      f.limb(i ? `tail${i}` : 'tail', 0.02, () => f.tube({ part: 'tail', bones: ['Hips', ...tail], k: 0.016, keys: [
        { p: [0, hy - 0.004, hz - 0.055], r: 0.026 },
        ...turned.slice(0, -1).map((p, n) => ({ p, r: R(n) * thin })),
        { p: turned[T], r: 0.009 * thin },
      ] }));
    });
  },

  paint(p, c, t) {
    const { hs, j } = placed(t), [hy, hz] = j.head, pat = t.pattern, mz = t.body.muzzle, fore = p.part === 'foreleg', hind = p.part === 'hindleg', leg = fore || hind, paw = p.part === 'paw', face = p.part === 'head' || p.part === 'muzzle' || p.part === 'jaw', tail = p.part === 'tail';
    const X = Math.abs(p.x) / hs, Y = (p.y - hy) / hs, Z = (p.z - hz) / hs, out = p.nx * p.side, j1 = face ? 0 : jag(p, 0.06, t.seed), j2 = face ? 0 : jag(p, 0.04, t.seed + 5), ring = fringe(p, 9, t.seed);
    const back = lerp(j.hips[0] + 0.05, j.fore.blade[0] + 0.03, Math.min(1, Math.max(0, (p.z - j.hips[1]) / (j.fore.blade[1] - j.hips[1])))), high = (p.y - j.fore.elbow[0]) / (back - j.fore.elbow[0]) + (p.part === 'neck' && p.ny < 0 ? -0.35 : 0), down = leg ? 1 - p.y / (fore ? j.fore.elbow[0] : j.hind.knee[0]) : 0;
    // the face: how high the white of the cheek comes, the crown between the ears, and the dark stroke from the eye down to the lips
    const low = 0.03 - 0.55 * Math.max(0, 0.075 - Z) * 0.6 - 0.1 * Math.max(0, Z - 0.12) + 0.22 * Math.max(0, X - 0.03), white = face ? 1 - edge(Y, low, 0.004) : 0, tear = face ? 1 - edge(p.from([[0.027 * hs, hy + 0.04 * hs, hz + 0.108 * hs], [0.0215 * hs, hy + 0.02 * hs, hz + (0.085 + 0.045 * mz) * hs], [0.0165 * hs, hy + 0.007 * hs, hz + (0.085 + 0.085 * mz) * hs]], true) / hs, 0.0062 - 0.03 * Math.max(0, Z - 0.12), 0.003) : 0;
    const bib = p.part === 'neck' ? 1 - edge(p.round + 30 * j1, -8, 5) : p.part === 'trunk' ? Math.max(1 - edge(high + 0.24 * j1, 0.16, 0.04), (1 - edge(high + 0.2 * j2, 0.75, 0.04)) * edge(p.nz + 0.2 * j2, 0.62, 0.05)) : 0;
    p.set(c.coat);
    if (pat === 'red' || pat === 'cross') {
      if (tail) p.mix(c.tan, 0.75 * edge(p.round + 34 * j1, 18, 6)).mix(c.dark, 0.7 * edge(p.s + 0.07 * ring, 0.5, 0.2) * edge(p.round + 40 * j2, 30, 10)).mix(c.light, edge(p.s + 0.11 * ring, 0.76, 0.015));
      else if (!face) p.mix(c.tan, 0.7 * edge(high + 0.26 * j1, 0.82, 0.05)).mix(c.light, bib).mix(c.light, leg ? 0.8 * edge(-out, 0.3, 0.3) * (1 - edge(down, -0.12, 0.05)) : 0).mix(c.dark, leg ? edge(down + 0.16 * ring, 0.16, 0.03) : paw ? 1 : 0);
      else p.mix(c.tan, 0.6 * (1 - edge(Z + 0.4 * X + 0.01 * fringe(p, 14, 3), 0.09, 0.01)) * edge(Y, 0.055, 0.01)).mix(c.light, white).mix(c.dark, 0.9 * tear);
      if (pat === 'cross' && !face && !tail) p.mix(c.dark, 0.9 * Math.max(edge(p.ny + 0.22 * j1, 0.82, 0.04), 1 - edge(Math.abs(p.z - j.fore.blade[1] - 0.02 + 0.03 * j2), 0.038, 0.01)) * (p.part === 'neck' || p.part === 'trunk' || (leg && down < 0) ? 1 : 0) * (1 - bib));
    } else if (pat === 'silver') {
      const s = strokes(p, 0.045, 0.012, 0.75, 3);
      if (tail) p.mix(c.light, 0.35 * s).mix(c.light, edge(p.s + 0.11 * ring, 0.76, 0.015));
      else if (!face) p.mix(c.light, 0.7 * s * (leg || paw ? 1 - edge(down, 0, 0.1) : 1) * edge(high + 0.3 * j2 - 0.5 * Math.max(0, (p.z - j.chest[1]) * 4), 0.35, 0.2)).mix(c.dark, leg ? edge(down, 0.05, 0.1) : paw ? 1 : 0);
      else p.mix(c.light, 0.55 * s * edge(Y, 0.03, 0.02) * (1 - edge(Z, 0.11, 0.02))).mix(c.dark, 0.9 * tear).mix(c.light, 0.4 * (1 - edge(Y, low - 0.03, 0.004)));
    } else if (pat === 'plain') {
      if (tail) p.mix(c.dark, 0.25 * edge(p.round + 30 * j1, 30, 8));
      else if (!face) p.mix(c.dark, 0.35 * edge(high + 0.26 * j1, 0.86, 0.05)).mix(c.light, 0.8 * bib);
      else p.mix(c.dark, 0.35 * (1 - edge(Z + 0.4 * X + 0.01 * fringe(p, 14, 3), 0.08, 0.01)) * edge(Y, 0.055, 0.01)).mix(c.light, white).mix(c.dark, 0.55 * tear);
    } else if (pat === 'grizzled') {
      const s = strokes(p, 0.03, 0.009, 0.7, 3);
      if (tail) p.mix(c.light, 0.45 * s).mix(c.tan, 1 - edge(p.round + 26 * j1, -28, 5)).mix(c.dark, Math.max(edge(p.round + 22 * j1, 62, 5), edge(p.s + 0.09 * ring, 0.84, 0.015)));
      else if (!face) { const cloak = edge(high + 0.24 * j1, leg ? 0.42 : 0.44, 0.03); p.set(c.tan).mix(c.coat, cloak).mix(c.light, 0.6 * s * cloak).mix(c.dark, 0.45 * edge(high + 0.2 * j2, 0.95, 0.04)).mix(c.light, bib * (p.part === 'neck' ? 1 - edge(p.round + 26 * j1, -34, 5) : 1)); if (leg) p.mix(c.coat, 0.7 * edge(down + 0.1 * ring, 0.4, 0.04)); if (paw) p.mix(c.coat, 0.7); }
      else p.mix(c.light, 0.45 * s).mix(c.tan, 0.85 * (1 - edge(Z + 0.2 * X, 0.03, 0.01))).mix(c.light, white).mix(c.dark, tear);
    } else if (pat === 'sand') {
      if (tail) p.mix(c.tan, 0.7 * edge(p.round + 30 * j1, 25, 6)).mix(c.dark, edge(p.s + 0.09 * ring, 0.84, 0.015));
      else if (!face) p.mix(c.tan, 0.7 * edge(high + 0.26 * j1, 0.84, 0.05)).mix(c.light, bib).mix(c.light, leg ? Math.max(edge(-out, 0.1, 0.3), 0.8 * edge(down + 0.14 * ring, 0.2, 0.04)) : paw ? 0.8 : 0);
      else p.mix(c.tan, 0.5 * (1 - edge(X + 0.004 * ring, 0.011, 0.003)) * edge(Y, 0.03, 0.01)).mix(c.light, Math.max(1 - edge(Y, low + 0.008, 0.004), 1 - edge(Math.hypot(X - 0.034, (Y - 0.072) * 1.3, Z - 0.088), 0.017, 0.004))).mix(c.tan, 0.9 * tear);
    } else if (pat === 'mask') {
      const s = strokes(p, 0.03, 0.009, 0.5, 3);
      if (tail) p.mix(c.dark, Math.max(edge(p.round + 26 * j1, 40, 6), edge(p.s + 0.09 * ring, 0.62, 0.02)));
      else if (!face) p.mix(c.light, 0.35 * s).mix(c.light, 0.9 * bib).mix(c.dark, leg ? edge(down + 0.16 * ring, -0.05, 0.03) : paw ? 1 : 0);
      else p.mix(c.light, edge(Y, 0.058, 0.004) * (1 - edge(Y, 0.082, 0.006))).mix(c.dark, Math.max(1 - edge(Y + 0.12 * (0.09 - Z), 0.055, 0.004), 0) * edge(Z - 0.35 * X, 0.048, 0.005)).mix(c.dark, 0.9 * edge(Z, 0.13, 0.01));
    } else {
      // signs on white: a flame on the brow, a stroke at the eye, drops on the cheeks, and bands on the legs and the tails
      const flame = face ? 1 - edge(X + 0.0045 * ring, 0.0135 * Math.sin(Math.PI * Math.min(1, Math.max(0, (Y - 0.05) / 0.045))), 0.003) : 0;
      if (tail) p.mix(c.paint, edge(p.s + 0.12 * ring, 0.76, 0.015));
      else if (!face) p.mix(c.tan, 0.6 * edge(high + 0.26 * j1, 0.86, 0.05)).mix(c.light, bib).mix(c.paint, leg ? Math.max(1 - edge(Math.abs(down + 0.05 * ring - 0.3), 0.045, 0.02), 1 - edge(Math.abs(down + 0.05 * ring - 0.46), 0.026, 0.02)) : 0).mix(c.paint, swirl(p.z - j.hind.hip[1] - 0.012, p.y - j.hind.hip[0] + 0.01, 0.052) * edge(out, 0.35, 0.1)).mix(c.paint, swirl(p.z - j.fore.blade[1] - 0.02, p.y - j.fore.blade[0] + 0.055, 0.046) * edge(out, 0.35, 0.1));
      else p.mix(c.light, white).mix(c.paint, Math.max(flame * edge(Z, 0.02, 0.01), 0.95 * (1 - edge(p.from([[0.046 * hs, hy + 0.05 * hs, hz + 0.092 * hs], [0.062 * hs, hy + 0.056 * hs, hz + 0.074 * hs], [0.074 * hs, hy + 0.068 * hs, hz + 0.045 * hs]], true) / hs, 0.0065, 0.003))));
    }
    if (p.cut === 'mouth' && (Z > 0.078 + 0.104 * mz || X > lerp(0.034, 0.015, (Z - 0.072) / (0.013 + 0.104 * mz)))) (p.cut = null), p.set(c.nose);
    else if (face) p.mix(c.nose, 0.85 * (1 - edge(Math.abs(p.y - lerp(hy, hy - 0.0045 * hs, (Z - 0.072) / (0.013 + 0.104 * mz))) / hs, 0.0036, 0.003)) * edge(Z, 0.068, 0.006));
    if (p.on === 'ear') p.set(pat === 'plain' || pat === 'marked' ? c.coat : pat === 'sand' ? c.tan : c.dark).mix(pat === 'marked' ? c.paint : c.dark, pat === 'plain' ? 0 : edge((p.y - hy) / hs, 0.08 + 0.055 * t.body.ears, 0.008) * (pat === 'sand' ? 0 : 1));
    if (p.on === 'earIn') p.set(c.earIn).mix(c.dark, pat === 'sand' || pat === 'plain' || pat === 'marked' ? 0 : 0.85 * edge((p.y - hy) / hs, 0.075 + 0.092 * t.body.ears, 0.008));
    if (p.on === 'fluff') p.set(c.light);
  },

  parts(k) {
    const hs = headOf(k.traits), h = k.local('Head', hs), mz = k.b('muzzle'), fur = k.b('fur'), jo = k.b('jowl');
    eyes(k, { at: h(0.0385, 0.047, 0.0915), r: 0.0155 * hs * k.b('eyes'), dir: [0.55, 0.0, 1], iris: 0.95, pupil: 0.46, shape: 'slit', lid: 22, slant: -11 });
    nose(k, h(0, 0.02, 0.091 + 0.112 * mz), 0.0132 * hs);
    const big = k.b('ears'), round = k.opt('ears') === 'round', e = (x: number, y: number, z: number) => h(0.043 + x * big, 0.074 + y * big, 0.018 + z * big);
    k.ear({ line: [h(0.04, 0.062, 0.022), e(0.015, 0.045, -0.008), e(0.034, 0.108, -0.006)], face: [0.42, 0.05, 1], wide: (v) => 0.04 * Math.pow(big, 0.9) * hs * (round ? Math.pow(Math.sin(Math.PI * (0.22 + 0.72 * v)), 0.6) : Math.pow(1 - v, 0.72) * (0.86 + 0.75 * v)), cup: 0.75, thick: 0.011 * hs, rows: 12 });
    k.sides((s) => { for (const [x, z, l] of [[-0.013, 0.008, 0.055], [0.0, 0.012, 0.068], [0.013, 0.008, 0.05]]) k.lock(h(s * (0.042 + x * big), 0.069, 0.017 + z * 0.6), [s * (0.3 + 7 * x), 1, 0.0], { len: l * big * hs, wide: 0.0085 * hs * big, thick: 0.4, skin: k.on(s > 0 ? 'LeftEar' : 'RightEar'), on: 'fluff', points: 4, flat: [1, 0, 0] }); });
    mouth(k, { hs: hs * 0.72, tip: (0.085 + 0.104 * mz) / 0.72, corner: 0.078 / 0.72, y: 0.002, drop: 0.006, wide: 0.0132 / 0.72, end: 0.0092 / 0.72, fang: 0.9 });
    pawClaws(k, 0.74 * 1.02 * k.b('paws'), 0.016);
    if (fur > 0.15) {
      const g = 0.85 + 0.15 * fur, L = (x: number) => x * (0.35 + 0.65 * fur), o = { wide: 0.02 * g, gap: 0.033, rise: 0.22, droop: 0.1, thick: 0.42, points: 4, vary: 0.4 };
      // the cheeks: white points that stand out to the sides and make the face a triangle
      k.sides((s) => {
        for (let i = 0; i < 5; i++) {
          const f = i / 4, at = k.flesh.onto(h(s * lerp(0.08, 0.052, f), lerp(0.045, -0.03, f), lerp(0.012, 0.036, f)));
          k.lock(at.p, [s * lerp(1, 0.55, f), lerp(-0.05, -0.75, f), lerp(-0.6, -0.4, f)], { len: L(lerp(0.044, 0.058, Math.sin(Math.PI * f)) * hs * jo), wide: 0.018 * hs * g, thick: 0.4, droop: 0.12, skin: k.on('Head'), flat: [0, 1, -0.4] });
        }
      });
      k.shag((q) => (q.part === 'neck' && q.s > 0.08 && q.s < 0.88 ? (q.n.y > 0.3 ? 0.7 : 1) : q.part === 'trunk' && q.s > 0.86 && q.n.z > 0.3 ? 1 : 0), { ...o, len: L(0.078), way: (_p, m) => [m.x * 0.3, m.y > 0.25 ? 0 : -1, m.y > 0.25 ? -1 : -0.4] });
      if (fur > 1.25) k.shag((q) => (q.part === 'trunk' && q.s > 0.1 && q.s < 0.88 && q.round > -30 ? 0.6 : 0), { ...o, len: L(0.05), gap: 0.042, rise: 0.1, way: (_p, m) => [0, m.y > 0.6 ? 0 : -0.35, -1] });
      k.shag((q) => (q.part === 'trunk' && q.s > 0.3 && q.round < -50 ? 0.7 : 0), { ...o, len: L(0.036), wide: 0.015 * g, way: () => [0, -0.5, -1] });
      k.shag((q) => ((q.part === 'hindleg' && q.s < 0.42 && q.n.z < -0.35) || (q.part === 'foreleg' && q.s > 0.22 && q.s < 0.45 && q.n.z < -0.5) ? 0.9 : 0), { ...o, len: L(0.048), wide: 0.016 * g, way: () => [0, -1, -0.35] });
      // the brush in big clumps that all run to its end
      const many = k.opt('tails') === 'one' ? 1 : 1.35, brush = { ...o, thick: 0.36, rise: 0.07, droop: 0, vary: 0.35, belly: 0.4 };
      k.shag((q) => (q.part === 'tail' && q.s > 0.1 && q.s < 0.36 ? 1 : 0), { ...brush, len: L(0.06), wide: 0.021 * g, gap: 0.036 * many });
      k.shag((q) => (q.part === 'tail' && q.s >= 0.36 ? 1 : 0), { ...brush, len: L(0.1), wide: 0.031 * g, gap: 0.048 * many });
    }
  },
  clips: {
    ...canidClips({ sit: 82, sitRound: 150, lie: 14, curl: 0, more: thick }),
    // (a tail of seven bones swings further than one of five: some of it is taken off again)
    Trot: over('Trot', (p, _t, u) => p.tail({ dip: -1.5, at: u, turns: 0.4 })),
    Canter: over('Canter', (p, _t, u) => p.tail({ dip: -4.5, at: u, turns: 0.4 })),
    Run: over('Run', (p, _t, u) => p.tail({ up: -8, dip: -6, at: u, turns: 0.45 })),
    Jump: over('Jump', (p, t) => p.tail({ up: -12 * hold(t, 0.4, 0.6, 0.7, 1) })),
    Stretch: over('Stretch', (p, t) => p.tail({ up: -10 * hold(t, 0.1, 0.8, 1.3, 1.9), curl: -14 * hold(t, 0.1, 0.8, 1.3, 1.9) })),
    Scared: over('Scared', (p, _t, _u, a) => p.tail({ up: 34 + 0.45 * thick(a.body), curl: 52, sweep: 34 })),
    // (a fan of tails is laid over to the upper side, or half of them would be in the ground)
    Die: over('Die', (p, t, _u, a) => spare(p, a, ramp(t, 0.1, 0.8))),
    Dead: over('Dead', (p, _t, _u, a) => spare(p, a, 1)),
    // three short barks, high and hoarse
    Call: own('Bark', 'voice', 1.6, false, (p, t, _u, a) => {
      carried(p, a);
      const k = (at: number) => hold(t, at, at + 0.06, at + 0.09, at + 0.24), b = k(0.2) + k(0.55) + 0.9 * k(0.9), on = hold(t, 0.02, 0.2, 1.1, 1.5);
      p.neck({ up: 9 * on + 3 * b }).head({ up: 7 * on + 5 * b });
      p.z += 0.045 * b;
      p.up += 3 * on;
      p.jaw(4 * on + 24 * b);
      p.spine({ arch: -5 * b });
      p.ears({ back: 6 * on + 16 * b });
      p.tail({ up: 5 * on, dip: 1.5 * b });
      p.blink(0.5 * b);
    }, { marks: { call: 0.22 } }),
    Scream: own('Scream', 'voice', 2.4, false, (p, t, _u, a) => {
      carried(p, a);
      // the whole of it goes into the voice: feet braced, throat out straight, the jaws as wide as they go
      const w = hold(t, 0, 0.35, 0.4, 0.62), k = hold(t, 0.45, 0.72, 1.7, 2.2), s = wave(t * 9) * k;
      p.y += -0.05 * w - 0.12 * k;
      p.z += -0.09 * w + 0.07 * k;
      p.up += -4 * w + 3 * k;
      p.shift('F', { ahead: 0.1 * k, out: 0.07 * k });
      p.shift('H', { ahead: -0.06 * k, out: 0.05 * k });
      p.spine({ arch: 14 * w - 11 * k });
      p.neck({ up: 10 * w - 16 * k }).head({ up: -9 * w + 28 * k + 1.2 * s, tilt: 2 * s });
      p.jaw(6 * w + 42 * hold(t, 0.5, 0.72, 1.55, 1.9) + 1.5 * s);
      p.turn('Tongue', -9 * k);
      p.ears({ back: 20 * w + 46 * k, out: 12 * k });
      p.tail({ up: -4 * k, wave: 3 * k, at: t * 4 });
      p.blink(Math.max(0.85 * k, 0.3 * w));
    }, { marks: { call: 0.6 } }),
    Listen: own('Listen', 'stand', 5, true, (p, t, u, a) => {
      carried(p, a);
      // something under the snow: the head goes over to one side and to the other until both ears have it, one paw up
      const l = keys(t, [[0, 0], [0.5, 0], [0.85, 1], [2, 1], [2.35, -1], [3.7, -1], [4.2, 0], [5, 0]]), paw = hold(t, 0.4, 0.9, 4, 4.5);
      p.neck({ up: 8, left: 9 * l }).head({ up: -17 + 3 * wave(u * 2), tilt: -24 * l, left: 5 * l });
      p.up += 1.5;
      p.x += -0.035 * paw;
      p.leg('FL', { up: 0.24 * paw, flex: 66 * paw, curl: 34 * paw, flat: 1 - paw, ahead: 0.06 * paw });
      p.ears({ back: -12 }).ears({ turn: 34 * hold(t, 1.1, 1.2, 1.6, 1.75) }, 'L').ears({ turn: 34 * hold(t, 2.7, 2.8, 3.2, 3.35) }, 'R');
      p.breathe(u * 3, 0.5);
      p.tail({ up: 5, wave: 3, at: u });
      p.blink(blinks(t, 2.15, 4.4));
    }),
    MousePounce: own('Pounce into the snow', 'fight', 3, false, (p, t, _u, a) => {
      carried(p, a);
      const up0 = 0.95, fly = 0.52, down0 = up0 + fly, high = Math.min(1.08, (9.81 * fly * fly) / 8 / a.leg), v = Math.min(1, Math.max(0, (t - up0) / fly)), rise = 4 * v * (1 - v) * high;
      const ear = hold(t, 0.02, 0.2, 0.5, 0.7), low = hold(t, 0.42, 0.8, 0.86, 0.96), dig = hold(t, down0 - 0.02, down0 + 0.1, 2.3, 2.7), rum = hold(t, down0 + 0.1, down0 + 0.25, 2.1, 2.3), air = hold(t, up0 - 0.13, up0 - 0.02, down0 - 0.03, down0 + 0.05);
      // it listens, gathers, and goes up off its hind legs; over the top it turns down nose first onto its forepaws
      p.neck({ up: 8 * ear }).head({ up: -26 * ear, tilt: 20 * hold(t, 0.1, 0.24, 0.38, 0.5) });
      p.ears({ back: -12 * ear + 14 * air });
      p.y += -0.27 * low + rise;
      p.z += -0.06 * low + 0.12 * hold(t, up0, up0 + 0.3, 2.3, 2.8);
      p.up += keys(t, [[0.45, 0], [0.8, 8], [up0, 36], [up0 + 0.17, 28], [up0 + 0.33, -20], [down0, -52], [down0 + 0.15, -25], [down0 + 0.4, -14], [2.2, -13], [2.7, 0]]);
      p.spine({ arch: 16 * low + keys(t, [[up0, 0], [up0 + 0.08, -14], [up0 + 0.27, 30], [down0 - 0.05, 16], [down0 + 0.2, 6], [2.5, 0]]) });
      const tuck = hold(t, up0 - 0.06, up0 + 0.08, up0 + 0.2, down0 - 0.1), reach = ramp(t, up0 + 0.22, down0 - 0.06);
      p.leg('F', { free: air, up: rise, joints: [14 * tuck + 46 * reach, 62 * tuck + 6 * reach, -78 * tuck, -20 * tuck - 10 * reach], ahead: 0.16 * dig, out: 0.03 * dig });
      const kick = hold(t, up0 - 0.05, up0 + 0.05, up0 + 0.1, up0 + 0.26), trail = ramp(t, up0 + 0.14, down0 - 0.1);
      p.leg('H', { free: hold(t, up0, up0 + 0.09, down0 + 0.02, down0 + 0.2), up: rise, joints: [-44 * kick + 6 * trail, 26 * kick - 26 * trail, -26 * kick + 22 * trail, -30], tip: 34 * hold(t, up0 - 0.12, up0 - 0.01, up0, up0 + 0.06), out: 0.05 * dig });
      p.muzzle = { k: dig, y: 0.005 + 0.05 * Math.max(0, wave(t * 2.6)) * rum, pitch: -72 };
      p.neck({ left: 13 * wave(t * 1.9) * rum }).head({ left: 8 * wave(t * 1.9 + 0.1) * rum, tilt: 10 * wave(t * 1.3) * rum });
      p.shift('FL', { ahead: 0.14 * wave(t * 4) * rum, up: 0.1 * Math.max(0, wave(t * 4 + 0.25)) * rum }).shift('FR', { ahead: -0.14 * wave(t * 4) * rum, up: 0.1 * Math.max(0, -wave(t * 4 + 0.25)) * rum });
      p.jaw(22 * hold(t, down0 - 0.16, down0 - 0.04, down0, down0 + 0.08) + 6 * hold(t, 2.1, 2.2, 2.8, 2.98) + 7 * Math.max(0, wave(t * 3.5)) * hold(t, 2.5, 2.6, 2.8, 2.95));
      p.neck({ up: 12 * hold(t, 2.4, 2.65, 2.75, 3) });
      p.tail({ up: keys(t, [[0.42, 0], [0.8, 20], [up0, 40], [up0 + 0.15, 14], [up0 + 0.35, 24], [down0 + 0.05, 34], [down0 + 0.3, 18], [2.2, 14], [2.8, 0]]), curl: 26 * hold(t, up0 + 0.25, down0, down0 + 0.1, 2.1), wave: 7 * rum, at: t * 2 });
      p.blink(Math.max(blinks(t, 0.3, 2.75), 0.8 * hold(t, down0 - 0.06, down0, down0 + 0.1, down0 + 0.3)));
    }, { tempo: false, marks: { leap: 0.95, land: 1.47, up: 2.4 } }),
    CarryPrey: own('Trot off with its prey', 'move', 'trot', true, (p, _t, u, a) => {
      carried(p, a, 0.7);
      p.neck({ up: 13 }).head({ up: -5 });
      stride(p, a.gaits.trot, u, { much: 0.92 });
      p.level(0.6);
      p.jaw(15);
      p.ears({ back: 4 + 5 * wave(u * 2) });
      p.tail({ up: 4, wave: 5, at: u, turns: 0.4, dip: 1.2 });
    }, { speed: 0.92 }),
    // the look back over its shoulder before it is gone
    LookBack: own('Look back', 'stand', 3.4, false, (p, t, _u, a) => {
      carried(p, a);
      const k = keys(t, [[0.1, 0], [0.65, 1.05], [0.9, 1], [2.3, 1], [2.9, 0]]), grin = hold(t, 1, 1.3, 2, 2.4);
      p.spine({ left: 26 * k });
      p.neck({ left: 62 * k, up: 9 * k }).head({ left: 38 * k, tilt: 9 * k, up: -4 * k });
      p.x += 0.03 * k;
      p.jaw(8 * grin + 2 * wave(t * 3) * grin);
      p.ears({ back: -10 * k + 10 * grin });
      p.tail({ left: 12 * k, wave: 10 * hold(t, 1.1, 1.4, 1.9, 2.5), at: t * 1.6, up: 5 * k });
      p.blink(Math.max(blinks(t, 0.4, 2.45), 0.55 * grin));
    }),
  },
  wear: [...WEAR, ...CANID_WEAR],
  fine: (_x, y, z, k) => (z > k.j('Head')[2] - 0.01 && y > k.j('Head')[1] - 0.09 ? 2 : 1),
});

const v = (p: V3): Vector3 => new Vector3(...p);
/** A point of the tail fanned out from its root, degrees to the side and up. */
function fan(p: V3, root: Vector3, side: number, up: number): V3 {
  if (!side && !up) return p;
  const q = v(p).sub(root).applyAxisAngle(new Vector3(1, 0, 0), (up * Math.PI) / 180).applyAxisAngle(new Vector3(0, 1, 0), (-side * Math.PI) / 180).add(root);
  return [q.x, q.y, q.z];
}
/** How much further up a thick brush is carried, degrees. */
function thick(b: Record<string, number>): number {
  return 62 * Math.max(0, b.brush * (0.72 + 0.28 * b.fur) - 0.97);
}
/** Where it lies on its side with more tails than one: they go up from the ground at the root and level off again. */
function spare(p: APose, a: ClipContext, k: number): void {
  const wide = Math.max(...FAN[a.options.tails ?? 'one'].map(([side]) => side));
  p.tail({ left: 1.55 * wide * k, sweep: -0.6 * wide * k });
}
/** From a ball to a box: what a point on the unit ball is multiplied by. */
function boxed3(p: Vector3, e: number): number {
  return lerp(1, 1 / (Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) || 1), e);
}
/** A curl drawn with a brush, 0 to 1: a spiral of one turn and a half about a point, `r` big. */
function swirl(a: number, b: number, r: number): number {
  const d = Math.hypot(a, b) / r;
  if (d > 1) return 0;
  const f = d * 1.6 - Math.atan2(b, a) / (2 * Math.PI) + 4, u = Math.abs(f - Math.floor(f) - 0.5);
  return edge(d, 0.12, 0.05) * (1 - edge(u, 0.2 - 0.12 * d, 0.06));
}
