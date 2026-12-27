import { fights } from '../clips/fight';
import { turned } from '../kit';
import '../clips/quadruped';
import { Matrix4, Vector3 } from 'three';
import { lathe, sheet } from '../../core/prims';
import { lerp, TAU } from '../../core/math';
import { boxed, CANID_WEAR, canidClips, eyes, feather, fringe, jag, laid, legs, M0, mouth, nose, onTop, over, own, pawClaws, ribbon, shield, tailSeat, under, wound } from '../canids';
import { carried, sit } from '../clips/quadruped';
import { stride } from '../gait';
import { edge, patches, spots, strokes } from '../paint';
import { APose, blinks, hold, keys, ramp, ring as after, wave } from '../pose';
import { quadruped, QuadJoints, shaped, V3, YZ } from '../skel';
import type { Kit } from '../kit';
import { registerSpecies, Traits, WearDef } from '../types';
import { backLine, buckle } from '../wear';

/** A grey wolf's bones as it stands, in metres: 80 cm at the withers, the head held no higher than the back. */
const HEAD: YZ = [0.775, 0.45];
const JOINTS: QuadJoints = {
  body: [0.675, 0], loin: [0.685, -0.13], hips: [0.675, -0.275], chest: [0.655, 0.13],
  neck: [[0.7, 0.27], [0.73, 0.335], [0.755, 0.395]], head: HEAD, jaw: [HEAD[0] - 0.006, HEAD[1] + 0.045],
  tail: [[0.7, -0.4], [0.655, -0.475], [0.575, -0.52], [0.485, -0.54], [0.395, -0.545], [0.31, -0.535], [0.24, -0.515]],
  fore: { x: 0.092, foot: 0.082, blade: [0.745, 0.2], shoulder: [0.525, 0.315], elbow: [0.415, 0.215], wrist: [0.165, 0.232], ball: [0.03, 0.268] },
  hind: { x: 0.09, foot: 0.092, hip: [0.605, -0.315], knee: [0.405, -0.205], hock: [0.215, -0.425], ball: [0.03, -0.375] },
  eye: [0.0405, HEAD[0] + 0.049, HEAD[1] + 0.112], ear: [[0.055, HEAD[0] + 0.082, HEAD[1] + 0.022], [0.07, HEAD[0] + 0.12, HEAD[1] + 0.012], [0.08, HEAD[0] + 0.16, HEAD[1] + 0.01]],
};
/** The head is drawn half as big again as it is. */
const headOf = (t: Traits): number => 1.5 * t.body.head * (1 + 0.2 * t.toon);
/** The back falls away behind, as a hyena's: everything behind the shoulders lower, the hind legs shorter. */
const fall = (q: QuadJoints, s: number): QuadJoints => {
  if (!s) return q;
  const d = ([y, z]: YZ): YZ => [y * lerp(1, 1 - 0.24 * s, Math.min(1, Math.max(0, (0.2 - z) / 0.42))), z], foot = q.hind.ball;
  return { ...q, body: d(q.body), loin: d(q.loin), hips: d(q.hips), tail: q.tail.map(d), hind: { ...q.hind, hip: d(q.hind.hip), knee: d(q.hind.knee), hock: d(q.hind.hock), ball: foot } };
};

const joints = ({ body: b, ...t }: Traits): QuadJoints => shaped(fall(JOINTS, b.slope), { legs: b.legs, trunk: b.trunk, neck: b.neck, tail: b.tail, head: headOf({ body: b, ...t }), wide: 0.72 + 0.28 * b.bulk });
/** Where things are on this one, for the paint. */
const places = new WeakMap<Traits, { hs: number; j: QuadJoints }>();
const placed = (t: Traits): { hs: number; j: QuadJoints } => {
  let w = places.get(t);
  if (!w) places.set(t, (w = { hs: headOf(t), j: joints(t) }));
  return w;
};

/** Its tail hangs; to lie level behind a wolf that sits it has to come up by so much. */
const TAIL = { sit: 84, sitRound: 110, lie: 24, curl: 62 };
/** The breath in, the head thrown slowly up, the long note with the throat straight, and the head let down again. */
function howl(p: APose, t: number): void {
  const breath = hold(t, 0.1, 0.55, 0.7, 1.05), k = keys(t, [[0.6, 0], [1.35, 1.04], [1.8, 0.97], [3.2, 1.03], [4.1, 0.94], [4.9, 0.1], [5.4, 0]]), note = hold(t, 0.95, 1.4, 3.7, 4.25);
  p.neck({ up: -9 * breath + 34 * k }).head({ up: -8 * breath + 32 * k + 0.5 * wave(t * 5.5) * note, tilt: 3 * wave(t * 0.4) * note });
  p.up += 4 * k;
  p.z -= 0.03 * k;
  p.spine({ arch: 7 * breath - 9 * k + 6 * ramp(t, 2, 4) * k });
  p.jaw(7 * breath + 17 * note + 4 * wave(t * 0.62) * note + 1.2 * wave(t * 5.5) * note);
  p.ears({ back: 30 * k, out: 5 * k });
  p.blink(Math.max(note, blinks(t, 0.3, 4.95)));
  p.tail({ up: 5 * k + 3 * after(t - 4.5, 1.2, 0.8) * ramp(t, 4.4, 4.6) });
}

/** A long bone with its two knobs at both ends, from `a` to `b`. */
function bone(k: Kit, a: Vector3, b: Vector3, r: number, skin: ReturnType<Kit['on']>, flat: Vector3): void {
  k.cord('bone', [a, a.clone().lerp(b, 0.5), b], r, skin, { cols: 7 });
  for (const e of [a, b]) for (const s of [1, -1]) k.bead('bone', e.clone().addScaledVector(flat, s * r * 0.95), r * 1.3, skin, { rows: 6, cols: 8 });
}
const WEAR: WearDef[] = [
  {
    id: 'wolf-bonecollar', label: 'Shaman\'s collar', about: 'Bones, fangs and beads on a plaited cord, with a carved disc and the feathers of three birds. It rattles when the wolf wants it to.', slot: 'neck',
    channels: { cord: { kind: 'braid', color: '#6b4630' }, bone: { kind: 'plastic', color: '#eadfc4' }, bead: { kind: 'plastic', color: '#2f8b86' }, red: { kind: 'plastic', color: '#b23a2c' }, feather: { kind: 'felt', color: '#34333d' }, light: { kind: 'felt', color: '#e6dcc8' }, quill: { kind: 'plastic', color: '#d8c7a0' } },
    build(k) {
      const a = k.need('neck'), r = a.r, t = r * 0.1, out = k.strap('cord', a.at, a.ahead, { wide: r * 0.2, thick: t, round: true, skin: k.skinAt, cols: 40 }), n = out.length;
      k.strap('cord', a.at.clone().addScaledVector(a.ahead, r * 0.26), a.ahead, { wide: r * 0.12, thick: t * 0.8, round: true, skin: k.skinAt });
      const spot = (f: number) => { const g = f * n, i = Math.floor(g) % n, e = g - Math.floor(g); return { p: out[i].p.clone().lerp(out[(i + 1) % n].p, e), n: out[i].n.clone().lerp(out[(i + 1) % n].n, e).normalize() }; }, down = (q: { n: Vector3 }) => new Vector3(q.n.x * 0.16, -1, 0.04).normalize(), out2 = (q: { n: Vector3 }) => new Vector3(q.n.x, 0, 0.35 + 0.65 * (1 - Math.abs(q.n.x))).normalize();
      // (the bib is parted for what hangs before it)
      const rows = Array.from({ length: 13 }, (_, i) => spot(0.23 + 0.54 * (i / 12)));
      under(k, rows.map((q, i) => [0, 0.3, 0.6, 0.9].map((h) => q.p.clone().addScaledVector(down(q), r * h * lerp(0.7, 1.15, 1 - Math.abs(i - 6) / 6)))), rows.map((q) => [0, 1, 2, 3].map(() => out2(q))));
      // round the front half a fang, a bone, a fang; the longest in the middle, with a bead at the root of each
      for (let i = 0; i <= 12; i++) {
        if (i === 6) continue;
        const f = 0.23 + 0.54 * (i / 12), q = spot(f), d = down(q), mid = 1 - Math.abs(i - 6) / 6, s = k.skinAt(q.p), o = out2(q), x = new Vector3().crossVectors(d, o).normalize(), len = r * lerp(0.42, 0.72, mid), at = q.p.clone().addScaledVector(q.n, t * 0.15).addScaledVector(o, t * 0.6);
        k.bead(i % 4 < 2 ? 'bead' : 'red', at.clone().addScaledVector(d, r * 0.1), r * 0.085, s, { rows: 6, cols: 8 });
        if (i % 2) bone(k, at.clone().addScaledVector(d, r * 0.22), at.clone().addScaledVector(d, len + r * 0.12), r * 0.042, s, x);
        else k.spike('bone', [at.clone().addScaledVector(d, r * 0.13), at.clone().addScaledVector(d, len * 0.6).addScaledVector(o, r * 0.05), at.clone().addScaledVector(d, len * 1.05).addScaledVector(o, -r * 0.02)], r * 0.082, s, { tip: 0.06, steps: 6 });
      }
      // the disc before the breast with an eye cut into it, three feathers under it
      const q = spot(0.5), d = down(q), s = k.skinAt(q.p), c = q.p.clone().addScaledVector(d, r * 0.36).add(new Vector3(0, 0, r * 0.1)), y = d.clone().negate(), z = new Vector3(0, 0, 1).addScaledVector(d, -d.z).normalize(), x = new Vector3().crossVectors(y, z), m = new Matrix4().makeBasis(x, z, x.clone().cross(z)).setPosition(c), R = r * 0.3;
      lathe(k.sink('bone'), turned([[0.001, R * 0.14], [R * 0.5, R * 0.16], [R * 0.86, R * 0.12], [R, 0], [R * 0.86, -R * 0.12], [0.001, -R * 0.14]]), m, s, { cols: 20 });
      for (const [e, w] of [[0.68, 0.05], [0.34, 0.06]]) k.cord('cord', Array.from({ length: 13 }, (_, i) => c.clone().addScaledVector(x, Math.cos((i / 12) * TAU) * R * e).addScaledVector(y, Math.sin((i / 12) * TAU) * R * e * 0.98).addScaledVector(z, R * 0.15)), R * w, s, { cols: 5 });
      k.bead('red', c.clone().addScaledVector(z, R * 0.14), R * 0.17, s, { rows: 6, cols: 10 });
      k.cord('cord', [q.p.clone().addScaledVector(q.n, t * 0.4), c.clone().addScaledVector(y, R * 0.86)], r * 0.04, s, { cols: 5 });
      for (const [e, l, v] of [[-0.62, 0.8, 'feather'], [0.62, 0.8, 'feather'], [0, 1.02, 'light']] as const) { const o = c.clone().addScaledVector(x, e * R).addScaledVector(d, R * (0.95 - 0.25 * Math.abs(e))), w = d.clone().addScaledVector(x, e * 0.45); k.bead('bead', o, r * 0.065, s, { rows: 5, cols: 8 }); feather(k, v, 'quill', o, w, r * l, r * 0.16, x, s, 0); }
      // two more on its left side, tied behind the ear
      const l = spot(0.14), ls = k.skinAt(l.p);
      for (const [e, len, v] of [[0.0, 1.15, 'feather'], [0.5, 0.9, 'light']] as const) { const w = a.ahead.clone().negate().addScaledVector(l.n, 0.32).add(new Vector3(0, -0.25 - e, 0)); feather(k, v, 'quill', l.p.clone().addScaledVector(l.n, t * 0.4), w, r * len, r * 0.17, new Vector3().crossVectors(w, l.n), ls, 0.12); }
      k.bead('red', l.p.clone().addScaledVector(l.n, t * 0.5), r * 0.1, ls, { rows: 6, cols: 8 });
    },
  },
  {
    id: 'wolf-harness', label: 'War harness', about: 'Lames of iron over a leather coat, spines along the back, a boss on each shoulder and a shield before the breast.', slot: 'body',
    channels: { leather: { kind: 'leather', color: '#4c3023' }, hem: { kind: 'leather', color: '#7a4c2f' }, plate: { kind: 'metal', color: '#80858c' }, trim: { kind: 'metal', color: '#b58a4a' }, spine: { kind: 'plastic', color: '#ddd2b8' }, cloth: { kind: 'cloth', color: '#8a2c28' } },
    build(k) {
      const g = k.need('girth'), r = g.r, t = r * 0.055, line = backLine(k, 0.0, 0.96, 9);
      // a red cloth cut in points under a leather coat
      k.cover('cloth', line, { reach: (f) => r * (2.05 + 0.22 * Math.abs(((f * 6) % 1) * 2 - 1)), off: t * 0.4, thick: t * 0.6, rows: 24, flare: 0.1 });
      onTop(k, () => k.cover('leather', backLine(k, 0.02, 0.94, 9), { reach: r * 1.72, off: t * 1.1, thick: t, rows: 18, hem: 'hem', flare: 0.1 }));
      // the lames, one over the other from the hips forward, each with its trim, two rivets and a spine
      const M = 6, hip = k.j('Hips'), chest = k.j('Chest'), z = new Vector3(0, 0, 1), step = ((chest[2] - hip[2]) * 0.83) / (M - 1);
      onTop(k, () => { for (let i = 0; i < M; i++) {
        const f = lerp(0.1, 0.93, i / (M - 1)), c = new Vector3(0, lerp(hip[1], chest[1], f), lerp(hip[2], chest[2], f)), wide = step * 1.3, o = t * (2.4 + 0.9 * (i % 2)), arc: [number, number] = [-58, 58], s = k.strap('plate', c, z, { wide, thick: t, off: o, arc, cols: 22 });
        k.strap('trim', c.clone().addScaledVector(z, -wide * 0.46), z, { wide: wide * 0.14, thick: t * 0.5, off: o + t * 0.8, arc, cols: 22 });
        for (const e of [1, s.length - 2]) { const q = s[e]; k.bead('trim', q.p.clone().addScaledVector(q.n, t * 0.15), t * 0.8, k.trunkAt(q.p), { rows: 6, cols: 10 }); }
        const top = s[s.length >> 1], h = r * lerp(0.46, 0.7, Math.sin((i / (M - 1)) * Math.PI)), w = k.trunkAt(top.p);
        k.bead('trim', top.p, [r * 0.16, t * 0.8, r * 0.16], w, { rows: 6, cols: 12 });
        k.spike('spine', [top.p.clone().addScaledVector(top.n, -t * 0.3), top.p.clone().addScaledVector(top.n, h * 0.55).addScaledVector(z, -h * 0.12), top.p.clone().addScaledVector(top.n, h).addScaledVector(z, -h * 0.42)], r * 0.115, w, { tip: 0.05, cols: 10, steps: 8 });
      } });
      // the shoulders: a round plate with a boss on each blade
      k.sides((_s, side) => {
        const b = v(k.j(side + 'Blade')).lerp(v(k.j(side + 'UpperArm')), 0.36), on = k.on(side + 'Blade'), R = r * 0.62, p = laid(k, 'plate', b, { r: [R, R * 1.12], thick: t, off: t * 2.4, bulge: r * 0.13, hem: 'trim', edge: t * 0.9, skin: on, rows: 6 }), c = p(0, 0);
        k.bead('trim', c.p, [r * 0.17, r * 0.17, r * 0.17], on, { rows: 8, cols: 14 });
        for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * TAU, q = p(Math.cos(a) * 0.78, Math.sin(a) * 0.78); k.bead('trim', q.p, t * 0.62, on, { rows: 5, cols: 8 }); }
      });
      // straps: two girths with buckles, and one round the breast with a shield on it
      for (const [z, y] of [[0, 0], [-r * 1.5, 0]]) {
        const c = g.at.clone().add(new Vector3(0, y, z)), s = k.strap('hem', c, [0, 0, 1], { wide: r * 0.24, thick: t * 0.9, off: t * 2.1 }), b = s[Math.round(s.length * 0.34)];
        buckle(k, 'trim', b, r * 0.27, new Vector3(0, 1, 0), k.trunkAt(b.p));
      }
      // (from the withers down round both shoulders to the breast)
      const bl = k.j('LeftBlade'), W = k.flesh.hit([0, bl[1], bl[2]], [0, 1, 0], 1, true)!, B = k.flesh.hit([0, k.j('LeftUpperArm')[1] + r * 0.25, chest[2]], [0, 0, 1], 1, true)!, lean = new Vector3(1, 0, 0).cross(B.clone().sub(W)).normalize();
      k.strap('hem', W.clone().lerp(B, 0.5), lean, { wide: r * 0.26, thick: t * 0.9, off: t * 0.6, limbs: true, skin: k.skinAt });
      const sh = laid(k, 'plate', B, { r: [r * 0.6, r * 0.78], thick: t, off: t * 1.8, bulge: r * 0.14, shape: shield, hem: 'trim', skin: k.on('Chest'), rows: 6, trunk: true });
      k.spike('spine', [sh(0, 0.15).p, sh(0, 0.15, r * 0.2).p, sh(0, 0.15, r * 0.42).p], r * 0.15, k.on('Chest'), { tip: 0.06, cols: 10 });
      for (const [a, b] of [[-0.6, 0.62], [0.6, 0.62], [0, -0.7]]) k.bead('trim', sh(a, b).p, t * 0.7, k.on('Chest'), { rows: 5, cols: 8 });
    },
  },
  {
    id: 'wolf-saddle', label: 'Small rider\'s saddle', about: 'A high saddle on a fleece, with stirrups for short legs, a grip to hold on to and a blanket rolled up behind. Best on a dire wolf.', slot: 'body',
    channels: { fleece: { kind: 'felt', color: '#e2d6bc' }, hem: { kind: 'cloth', color: '#a63f2c' }, leather: { kind: 'leather', color: '#7d4a2a' }, seat: { kind: 'leather', color: '#52301f' }, strap: { kind: 'leather', color: '#3d261a' }, metal: { kind: 'metal', color: '#b8a878' }, roll: { kind: 'stripe', color: '#4f7079' } },
    build(k) {
      const g = k.need('girth'), a = k.need('saddle'), r = g.r, t = r * 0.06, body = k.on('Body'), zc = k.j('Body')[2] + r * 0.1, L = r * 1.25, y0 = k.flesh.hit([0, k.j('Body')[1], zc], [0, 1, 0], 2, true)!.y;
      k.cover('fleece', backLine(k, 0.2, 0.86, 8), { reach: (f) => r * (1.55 + 0.25 * Math.sin(Math.PI * f)), off: t * 0.8, thick: t * 1.3, hem: 'hem', rows: 16 });
      // the flaps, then the seat over them: high before and behind, hollow where one sits
      k.sides((s) => { const p = laid(k, 'leather', [s * r, y0 - r * 0.75, zc + r * 0.1], { r: [r * 0.62, r * 0.72], thick: t * 0.8, off: t * 2.7, shape: boxed(4), hem: 'strap', edge: t * 0.6, trunk: true, skin: k.trunkAt }); for (const [u, w] of [[-0.7, -0.62], [0.7, -0.62], [0, -0.78]]) k.bead('metal', p(u, w).p, t * 0.6, body, { rows: 5, cols: 8 }); });
      const lift = t * 2.4, high = (v: number) => y0 + lift + r * (0.16 + 0.62 * Math.pow(Math.max(0, (v - 0.62) / 0.38), 1.6) + 0.5 * Math.pow(Math.max(0, (0.34 - v) / 0.34), 1.7)), half = (v: number) => r * (0.2 + 0.42 * Math.pow(Math.sin(Math.PI * (0.12 + 0.76 * (1 - v))), 0.7) * (1 - 0.35 * v)), seat = (u: number, v: number, d: number, out: Vector3) => { const x = u * half(v), side = Math.abs(u) ** 2.2; return out.set(x, high(v) - side * r * (0.2 + 0.24 * Math.max(0, 1 - Math.abs(v - 0.45) * 2.4)) - d, zc + (v - 0.48) * L * 1.12 + (v > 0.62 ? (v - 0.62) * r * 0.25 : 0)); };
      const U = (u: number) => u * 2 - 1;
      sheet(k.sink('seat'), 14, 12, (u, v, out) => { seat(U(u), v, 0, out); }, () => body, new Vector3(0, 1, 0));
      sheet(k.sink('leather'), 14, 12, (u, v, out) => { seat(U(u), v, t * 1.6, out); }, () => body, new Vector3(0, -1, 0));
      const rim = [...Array.from({ length: 13 }, (_, i) => [-1, i / 12]), ...Array.from({ length: 5 }, (_, i) => [-1 + ((i + 1) / 5) * 2, 1]), ...Array.from({ length: 12 }, (_, i) => [1, 1 - (i + 1) / 12]), ...Array.from({ length: 4 }, (_, i) => [1 - ((i + 1) / 5) * 2, 0])].map(([u, v]) => seat(u, v, t * 0.8, new Vector3()));
      k.cord('leather', [...rim, rim[0]], t * 1.15, body, { cols: 7 });
      // the underside goes down to the fleece on both sides of the spine
      k.sides((s) => k.cord('leather', [0.12, 0.35, 0.6, 0.85].map((f) => { const p = seat(s * 0.62, f, t * 3.2, new Vector3()); p.y = Math.max(y0 - r * 0.08 + lift, Math.min(p.y, y0 + lift + r * 0.12)); return p; }), r * 0.16, body, { cols: 10 }));
      const pom = seat(0, 0.98, 0, new Vector3());
      k.cord('strap', [-1, -0.7, 0, 0.7, 1].map((e) => pom.clone().add(new Vector3(e * r * 0.24, r * (0.26 * (1 - e * e) - 0.06), -r * 0.06))), r * 0.055, body, { cols: 8 });
      k.sides((s) => k.bead('metal', pom.clone().add(new Vector3(s * r * 0.24, -r * 0.05, -r * 0.05)), r * 0.075, body, { rows: 6, cols: 8 }));
      // the bedroll behind it, tied on with two straps
      const back = y0 + lift + r * 0.36, bz = zc - L * 0.8;
      k.cord('roll', [-1, -0.5, 0, 0.5, 1].map((e) => new Vector3(e * r * 0.98, back - r * 0.16 * e * e, bz)), r * 0.25, k.on('Loin'), { cols: 14 });
      k.sides((s) => { k.cord('strap', Array.from({ length: 13 }, (_, i) => new Vector3(s * r * 0.5, back - r * 0.04 + Math.cos((i / 12) * TAU) * r * 0.27, bz + Math.sin((i / 12) * TAU) * r * 0.27)), [t * 0.35, r * 0.07], k.on('Loin'), { cols: 6 }); k.bead('metal', new Vector3(s * r * 0.5, back + r * 0.1, bz - r * 0.22), r * 0.06, k.on('Loin'), { rows: 5, cols: 8 }); });
      // stirrups on short leathers
      k.sides((s) => {
        const side = k.flesh.hit([0, y0 - r * 0.7, zc + r * 0.18], [s, 0, 0], 1, true)!, x = side.x + s * t * 4.4, top = new Vector3(s * half(0.6) * 0.96, y0 + lift - r * 0.02, zc + r * 0.18), low = new Vector3(x + s * r * 0.05, y0 - r * 1.28, zc + r * 0.18);
        ribbon(k, 'strap', [top, new Vector3(x * 0.99, y0 - r * 0.45, zc + r * 0.18), new Vector3(x + s * r * 0.02, y0 - r * 0.9, zc + r * 0.18), low], r * 0.075, t * 0.4, [s, 0, 0], body);
        k.cord('metal', [[0, 0], [0.13, -0.08], [0.2, -0.36], [0.2, -0.42], [0, -0.44], [-0.2, -0.42], [-0.2, -0.36], [-0.13, -0.08], [0, 0]].map(([z, y]) => low.clone().add(new Vector3(0, y * r, z * r))), r * 0.035, body, { cols: 6 });
        k.cord('strap', [-0.19, 0, 0.19].map((z) => low.clone().add(new Vector3(0, -r * 0.42, z * r))), [r * 0.035, r * 0.1], body, { cols: 6 });
      });
      for (const z of [g.at.z, zc - r * 0.55]) { const s = k.strap('strap', [0, g.at.y, z], [0, 0, 1], { wide: r * 0.2, thick: t * 0.8, off: t * 2.4 }), b = s[Math.round(s.length * 0.36)]; buckle(k, 'metal', b, r * 0.24, new Vector3(0, 1, 0), k.trunkAt(b.p)); }
      const N = k.need('neck'), bs = k.strap('strap', N.at.clone().addScaledVector(N.ahead, -N.r * 0.95), N.ahead, { wide: r * 0.18, thick: t * 0.8, off: t * 0.4, skin: k.skinAt }), c = bs[bs.length >> 1];
      k.bead('metal', c.p, [r * 0.17, r * 0.17, r * 0.05], k.skinAt(c.p), { turn: [20, 0, 0], cols: 14 });
      k.anchor('rider', { bone: 'Body', at: seat(0, 0.45, 0, new Vector3()), up: [0, 1, 0], ahead: a.ahead, r: half(0.45) });
    },
  },
  {
    id: 'wolf-warmask', label: 'War mask', about: 'Iron over the brow and down the muzzle, with a ridge, rivets and two short horns.', slot: 'face',
    channels: { plate: { kind: 'metal', color: '#7d828a' }, trim: { kind: 'metal', color: '#b58a4a' }, strap: { kind: 'leather', color: '#4c3023' }, horn: { kind: 'plastic', color: '#d9ccae' } },
    build(k) {
      const hs = headOf(k.traits), h = k.local('Head', hs), mz = k.b('muzzle'), s = k.on('Head'), t = 0.0042 * hs, tip = 0.1 + 0.095 * mz, rows = 18, cols = 16;
      // how far round it goes at each place from the nose back over the brow: narrow between the eyes, wide over them, to a point behind
      const Z = (f: number) => lerp(tip, -0.008, f), wide = (z: number) => { const e = Math.min(1, Math.max(0, (z - 0.128) / 0.035)); return z > 0.128 ? lerp(26, 62, e * e * (3 - 2 * e)) * (z > tip - 0.012 ? 0.9 : 1) : z > 0.092 ? 25 + 3 * Math.max(0, (0.104 - z) / 0.012) : z > 0.05 ? lerp(63, 28, Math.max(0, (z - 0.082) / 0.01)) : lerp(8, 63, Math.max(0, z + 0.008) / 0.058); };
      const grid: Vector3[][] = [], nor: Vector3[][] = [];
      for (let i = 0; i <= rows; i++) {
        const z = Z(i / rows), w = wide(z), c = v(h(0, z > 0.1 ? 0.012 : 0.02, z)), row: Vector3[] = [], nr: Vector3[] = [];
        for (let j = 0; j <= cols; j++) { const a = (((j / cols) * 2 - 1) * w * Math.PI) / 180, d = new Vector3(Math.sin(a), Math.cos(a), 0), p = k.flesh.hit(c, d, 0.4) ?? c, n = k.flesh.normal(p.x, p.y, p.z, new Vector3()).lerp(d, 0.4).normalize(); row.push(p.clone().addScaledVector(n, t * 1.9 + 0.004 * hs * Math.max(0, 1 - Math.abs((j / cols) * 2 - 1) * 3))); nr.push(n); }
        grid.push(row);
        nor.push(nr);
      }
      const at = (u: number, f: number, lift = 0) => { const i = Math.min(rows, Math.round(f * rows)), j = Math.round(((u + 1) / 2) * cols); return grid[i][j].clone().addScaledVector(nor[i][j], lift); };
      sheet(k.sink('plate'), rows, cols, (u, f, out) => { out.copy(at(u * 2 - 1, f)); }, () => s, (p) => p.clone().sub(v(h(0, 0.01, 0.08))));
      sheet(k.sink('plate'), rows, cols, (u, f, out) => { out.copy(at(u * 2 - 1, f, -t)); }, () => s, (p) => v(h(0, 0.01, 0.08)).sub(p));
      const rim = [...grid[0], ...grid.slice(1).map((r) => r[cols]), ...[...grid[rows]].reverse().slice(1), ...grid.slice(1, rows).reverse().map((r) => r[0])];
      k.cord('trim', [...rim, rim[0]], t * 0.85, s, { cols: 6 });
      under(k, grid);
      k.cord('trim', Array.from({ length: 9 }, (_, i) => at(0, i / 8, t * 0.3)), t * 1.05, s, { cols: 6 });
      for (const [f, u] of [[0.06, 0.72], [0.22, 0.72], [0.72, 0.78], [0.82, 0.7]]) for (const x of [1, -1]) k.bead('trim', at(x * u, f, t * 0.1), t * 1.05, s, { rows: 5, cols: 8 });
      // the horns, out of a socket on each brow
      k.sides((x) => {
        const p = at(x * 0.5, 0.7), n = new Vector3(x * 0.55, 1, 0.12).normalize(), l = 0.062 * hs;
        k.cord('trim', [p.clone().addScaledVector(n, -t), p.clone().addScaledVector(n, 0.009 * hs)], 0.0125 * hs, s, { cols: 10 });
        k.spike('horn', [p, p.clone().addScaledVector(n, l * 0.6).add(new Vector3(x * l * 0.06, 0, -l * 0.08)), p.clone().addScaledVector(n, l).add(new Vector3(x * l * 0.02, l * 0.06, -l * 0.42))], 0.0098 * hs, s, { tip: 0.06, steps: 9, cols: 10, rings: 4, deep: 0.07 });
      });
      // two straps: behind the ears round the throat, and round the muzzle behind the lips' corners
      const back = k.strap('strap', h(0, 0.02, -0.018), [0, 0.3, 1], { wide: 0.016 * hs, thick: t, skin: k.skinAt }), n = back.length;
      k.sides((x) => { const e = at(x, 0.76, t * 0.2), to = back[Math.round(n * (x > 0 ? 0.27 : 0.73))].p, m = k.flesh.onto(e.clone().lerp(to, 0.5)); ribbon(k, 'strap', [e, m.p.addScaledVector(m.n, t), to], 0.0075 * hs, t * 0.45, [x, 0.2, 0], (p) => k.skinAt(p)); });
      const b = back[Math.round(n * 0.36)];
      buckle(k, 'trim', b, 0.019 * hs, new Vector3(0, 1, 0));
    },
  },
  {
    id: 'wolf-tailrings', label: 'Tail bindings', about: 'Red cord wound about the tail, with a bone through it and feathers that trail behind.', slot: 'tail',
    channels: { cord: { kind: 'braid', color: '#a8362a' }, bone: { kind: 'plastic', color: '#eadfc4' }, bead: { kind: 'plastic', color: '#2f8b86' }, feather: { kind: 'felt', color: '#34333d' }, light: { kind: 'felt', color: '#e6dcc8' }, quill: { kind: 'plastic', color: '#d8c7a0' } },
    build(k) {
      const T = k.skel.roles.tail, wind = (i: number, f: number, turns: number) => {
        const a = v(k.j(T[i])), b = v(k.j(T[i + 1])), z = b.clone().sub(a).normalize(), c = a.clone().lerp(b, f), on = k.on(T[i]), r = (k.flesh.hit(c, [1, 0, 0], 0.3) ?? new Vector3(0.04)).x;
        let out = wound(k, 'cord', c, z, r * 1.2, r * 0.34, r * 0.13, on);
        for (let q = 1; q < turns; q++) out = wound(k, 'cord', c.clone().addScaledVector(z, q * r * 0.32), z, r * 1.2, r * 0.34, r * 0.13, on);
        return { out, z, r, on };
      };
      const A = wind(1, 0.25, 3), B = wind(3, 0.3, 2);
      // the bone lies across the upper one; the feathers hang from both
      const top = A.out[0], across = new Vector3(1, 0, 0), p = top.p.clone().addScaledVector(A.z, -A.r * 0.3).addScaledVector(top.n, A.r * 0.06);
      bone(k, p.clone().addScaledVector(across, -A.r * 0.95), p.clone().addScaledVector(across, A.r * 0.95), A.r * 0.1, A.on, A.z);
      for (const [w, f, len, v2] of [[A, 0.14, 2.3, 'feather'], [A, 0.2, 1.8, 'light'], [A, 0.86, 2.1, 'feather'], [B, 0.1, 1.9, 'light'], [B, 0.88, 1.7, 'feather']] as const) { const q = w.out[Math.round(f * w.out.length)], d = w.z.clone().addScaledVector(q.n, 0.42); k.bead('bead', q.p, w.r * 0.17, w.on, { rows: 6, cols: 8 }); feather(k, v2, 'quill', q.p, d, w.r * len, w.r * 0.36, new Vector3().crossVectors(d, q.n), w.on, 0.05); }
    },
  },
];
const v = (p: V3): Vector3 => new Vector3(...p);

registerSpecies({
  id: 'wolf',
  label: 'Wolf',
  about: 'The one that hunts in a pack: a heavy head carried low, a deep narrow chest and long legs. With its wild kin, from the jackal to the dire wolf.',
  group: 'forest',
  plan: 'quadruped',
  scale: 1,
  sliders: {
    legs: { label: 'Legs', min: 0.7, max: 1.25 },
    trunk: { label: 'Length', min: 0.8, max: 1.25 },
    bulk: { label: 'Bulk', min: 0.7, max: 1.6 },
    neck: { label: 'Neck', min: 0.5, max: 1.6 },
    head: { label: 'Head', min: 0.75, max: 1.4 },
    muzzle: { label: 'Muzzle', min: 0.6, max: 1.25 },
    jowl: { label: 'Cheeks', min: 0.6, max: 1.5 },
    ears: { label: 'Ears', min: 0.6, max: 2 },
    paws: { label: 'Paws', min: 0.7, max: 1.4 },
    tail: { label: 'Tail', min: 0.4, max: 1.2 },
    fur: { label: 'Fur', min: 0, max: 1.7 },
    slope: { label: 'Falling back', min: 0, max: 1.2, def: 0 },
  },
  options: {
    ears: { label: 'Ears', values: ['pointed', 'round', 'torn'] },
    mane: { label: 'Mane', values: ['ruff', 'crest', 'none'] },
    fangs: { label: 'Fangs', values: ['hidden', 'bared'] },
  },
  patterns: ['wild', 'plain', 'saddle', 'patches', 'spotted', 'stockings', 'warpaint'],
  colors: { coat: '#8c8375', dark: '#35322f', light: '#e9e1cf', tan: '#a87b4e', eyes: '#e0a32a', nose: '#211c1b', earIn: '#b59a86', mouth: '#53222a', paint: '#b33a2c' },
  breeds: {
    grey: { label: 'Grey wolf', about: 'The wolf of the northern woods, dark over the back and pale in the face.' },
    black: { label: 'Black wolf', about: 'Coal black, silvered at the muzzle, with yellow eyes.', body: { fur: 1.15, bulk: 1.05 }, pattern: 'plain', colors: { coat: '#3a393d', dark: '#1d1c20', light: '#77757a', tan: '#4b4648', eyes: '#f0c23a', earIn: '#6a5f60', nose: '#141213' } },
    arctic: { label: 'Arctic wolf', about: 'White, thickset and thickly furred, with short ears and a short muzzle.', size: 0.95, body: { fur: 1.5, bulk: 1.15, legs: 0.93, muzzle: 0.85, ears: 0.78, tail: 0.92, head: 1.04, jowl: 1.12 }, pattern: 'plain', colors: { coat: '#eeeae0', dark: '#c9c4ba', light: '#ffffff', tan: '#ddd2bd', eyes: '#d99a2b', earIn: '#d9bfae' } },
    red: { label: 'Red wolf', about: 'A lean wolf of the southern marshes, rust red with long legs and tall ears.', size: 0.85, body: { fur: 0.55, bulk: 0.88, legs: 1.08, ears: 1.35, muzzle: 1.06, head: 0.96 }, colors: { coat: '#98674a', dark: '#4a332a', light: '#ecd9bb', tan: '#b06c40', eyes: '#d8952a' } },
    dire: { label: 'Dire wolf', about: 'Huge and heavy, with a skull like an anvil and its fangs showing.', size: 1.5, body: { fur: 1.35, bulk: 1.42, legs: 0.9, head: 1.22, muzzle: 0.88, jowl: 1.28, neck: 0.92, ears: 0.72, paws: 1.22, slope: 0.32, tail: 0.95 }, options: { fangs: 'bared' }, colors: { coat: '#625c58', dark: '#262324', light: '#b9b0a4', tan: '#6e5a49', eyes: '#e8b53a' } },
    coyote: { label: 'Coyote', about: 'Small and slim, with a narrow muzzle, large ears and an eye for its chance.', size: 0.66, body: { fur: 0.7, bulk: 0.8, legs: 1.02, head: 0.94, muzzle: 1.1, jowl: 0.8, ears: 1.6, paws: 0.8, tail: 0.95, neck: 0.95 }, colors: { coat: '#a69378', dark: '#5a4a3c', light: '#efe4cc', tan: '#c08a50', eyes: '#d9a02c' } },
    jackal: { label: 'Black-backed jackal', about: 'A light trotter of the dry plains under a cloak of black and silver.', size: 0.52, body: { fur: 0.4, bulk: 0.76, legs: 1.08, head: 0.96, muzzle: 0.98, jowl: 0.75, ears: 1.9, paws: 0.74, tail: 0.85 }, options: { mane: 'none' }, pattern: 'saddle', colors: { coat: '#c4824a', dark: '#2b2827', light: '#f1e6d0', tan: '#b4703a', eyes: '#c98a2e' } },
    painted: { label: 'Painted dog', about: 'The hunter of the savanna, patched in black, tan and white, with ears like dishes.', size: 0.84, body: { fur: 0.18, bulk: 0.84, legs: 1.12, head: 1.0, muzzle: 0.86, jowl: 1.05, ears: 1.75, paws: 0.86, tail: 0.85 }, options: { ears: 'round', mane: 'none' }, pattern: 'patches', colors: { coat: '#c08a45', dark: '#26211f', light: '#efe6d2', tan: '#c48a42', eyes: '#7a4a22', earIn: '#5a4640' } },
    maned: { label: 'Maned wolf', about: 'A shy red walker through the high grass, on black stilts.', size: 0.92, body: { fur: 0.5, bulk: 0.78, legs: 1.3, trunk: 0.86, head: 0.86, muzzle: 1.02, jowl: 0.72, ears: 2, paws: 0.78, tail: 0.6, neck: 1.1 }, options: { mane: 'crest' }, pattern: 'stockings', colors: { coat: '#c8703a', dark: '#2a2020', light: '#f3ead8', tan: '#c8703a', eyes: '#b9772a', earIn: '#ecd9c6' } },
    hyena: { label: 'Spotted hyena', about: 'No wolf at all but at home among them: high in front, low behind, with jaws that crack bone.', size: 0.98, body: { fur: 0.3, bulk: 1.12, legs: 0.98, trunk: 0.94, neck: 1.2, head: 1.1, muzzle: 0.72, jowl: 1.3, ears: 0.95, paws: 0.95, tail: 0.55, slope: 1 }, options: { ears: 'round', mane: 'crest' }, pattern: 'spotted', colors: { coat: '#b89f78', dark: '#43342a', light: '#d9c8a6', tan: '#8f7350', eyes: '#4a3120', earIn: '#8a7060' } },
  },
  jawOpen: 9,
  lidShut: 111,
  // (hardly any white shows in a wild dog's eye)
  channels: { eyeWhite: { kind: 'eye', color: '#4a3526' } },
  manner: { neck: 0, head: -4, tail: 0, tailRun: 26, wag: 3, wagRate: 0.35, graze: 66 },
  gaits: { prowl: { time: 1.4, stride: 1.4, down: 0.68, lift: [0.13, 0.1], flex: [50, 12], curl: 34, tip: 24, carry: -0.1, bob: { much: 0.012, times: 2, at: 0.12 }, sway: 0.035, roll: 4, bend: 8, nod: { much: 2, times: 2, at: 0.05 } }, trot: { stride: 2.35, out: -0.03 } },

  skeleton(t) {
    return quadruped(joints(t));
  },

  flesh(k) {
    const f = k.flesh, w = k.b('bulk'), fur = k.b('fur'), hs = headOf(k.traits), mz = k.b('muzzle'), jo = k.b('jowl'), fat = 0.009 * fur, ruff = k.opt('mane') === 'ruff' ? fur : 0.2 * fur;
    f.cell = 0.0135;
    const [, by, bz] = k.j('Body'), [, ly, lz] = k.j('Loin'), [, hy, hz] = k.j('Hips'), [, cy] = k.j('Chest'), [, sy, sz] = k.j('LeftUpperArm'), [, ey] = k.j('LeftForearm'), [, wy, wz] = k.j('LeftBlade');
    // the trunk: narrow, as deep as the elbows ahead and drawn up at the flank
    const keel = Math.min(cy - 0.12, ey + 0.015) - fat, deep = (top: number, low: number): [number, number] => [(top + low) / 2, (top - low) / 2], [y1, r1] = deep(by + 0.095 * w + fat, lerp(keel, by - 0.11, 0.3)), [y2, r2] = deep(wy + 0.045 * w + fat, keel), [y3, r3] = deep(cy + 0.12, keel + 0.055);
    f.tube({ part: 'trunk', bones: ['Hips', 'Loin', 'Body', 'Chest'], k: 0.05, keys: [
      { p: [0, hy - 0.045, hz - 0.14], r: [0.055 * w, 0.075] },
      { p: [0, hy - 0.03, hz - 0.03], r: [0.093 * w + fat, 0.1 + fat, 0.11] },
      { p: [0, ly - 0.02, lz], r: [0.082 * w + fat, 0.09 * w + fat, 0.095 * w + fat] },
      { p: [0, y1, bz + 0.02], r: [0.1 * w + fat, r1] },
      { p: [0, y2, wz - 0.06], r: [0.108 * w + fat, r2] },
      { p: [0, y3, sz - 0.03], r: [0.09 * w + fat, r3] },
      { p: [0, sy + 0.06, sz + 0.035], r: [0.05 * w, 0.075] },
    ] });
    // the neck goes forward out of the shoulders, thick with fur
    const n = [1, 2, 3].map((i) => k.j(`Neck${i}`)), h = k.local('Head', hs);
    f.tube({ part: 'neck', bones: ['Chest', 'Neck1', 'Neck2', 'Neck3', 'Head'], k: 0.05, keys: [
      { p: [0, n[0][1] - 0.05, n[0][2] - 0.09], r: [0.09 * w + fat, 0.12, 0.15] },
      { p: [0, n[0][1] - 0.03, n[0][2] + 0.01], r: [0.088 * w + 0.024 * ruff, 0.105 + 0.014 * ruff, 0.135 + 0.02 * ruff] },
      { p: [0, n[1][1] - 0.02, n[1][2] + 0.01], r: [0.078 * w + 0.034 * ruff, 0.09 + 0.018 * ruff, 0.105 + 0.036 * ruff] },
      { p: [0, n[2][1] - 0.012, n[2][2] + 0.005], r: [0.07 * w + 0.03 * ruff, 0.08 + 0.014 * ruff, 0.085 + 0.03 * ruff] },
      { p: h(0, 0.02, 0.012), r: [0.06 * hs, 0.052 * hs] },
    ] });
    // the head: a broad flat skull that runs into a heavy muzzle with hardly a step, and a brow over the eyes
    f.ball({ part: 'head', bone: 'Head', at: h(0, 0.042, 0.042), r: [0.074 * hs, 0.054 * hs, 0.085 * hs], k: 0.03 * hs });
    f.tube({ part: 'muzzle', bones: ['Head'], k: 0.026 * hs, e: 2.8, cap: 0.6, keys: [
      { p: h(0, 0.026, 0.072), r: [0.054 * hs, 0.044 * hs, 0.045 * hs] },
      { p: h(0, 0.02, 0.1 + 0.04 * mz), r: [0.042 * hs, 0.036 * hs, 0.036 * hs] },
      { p: h(0, 0.013, 0.1 + 0.09 * mz), r: [0.0365 * hs, 0.031 * hs, 0.032 * hs] },
      { p: h(0, 0.009, 0.1 + 0.124 * mz), r: [0.0325 * hs, 0.0285 * hs, 0.029 * hs] },
    ] });
    f.tube({ part: 'jaw', bones: ['Jaw'], k: 0.018 * hs, e: 2.4, cap: 0.8, keys: [
      { p: h(0, -0.012, 0.04), r: [0.05 * hs, 0.03 * hs] },
      { p: h(0, -0.026, 0.1 + 0.03 * mz), r: [0.036 * hs, 0.024 * hs] },
      { p: h(0, -0.03, 0.1 + 0.104 * mz), r: [0.0255 * hs, 0.0205 * hs] },
    ] });
    f.both(() => {
      f.ball({ part: 'head', bone: 'Head', at: h(0.045 * (0.75 + 0.25 * jo), 0.008, 0.045), r: [0.038 * hs * jo, 0.044 * hs, 0.045 * hs], k: 0.03 * hs });
      f.tube({ part: 'head', bones: ['Head'], k: 0.022 * hs, keys: [
        { p: h(0.011, 0.056, 0.123), r: 0.01 * hs },
        { p: h(0.035, 0.0685, 0.111), r: 0.0125 * hs },
        { p: h(0.06, 0.07, 0.08), r: 0.013 * hs },
      ] });
      f.dig({ cut: 'socket', at: h(0.0415, 0.0495, 0.115), r: 0.0155 * hs, k: 0.009 * hs });
      f.ball({ part: 'head', bone: 'Head', at: h(0.043, 0.0285, 0.1), r: [0.02 * hs, 0.012 * hs, 0.021 * hs], k: 0.016 * hs });
      // the lips hang over the jaw, and the cheek is parted from the muzzle
      f.crease([h(0.044, 0.006, 0.098), h(0.04, -0.004, 0.1 + 0.05 * mz), h(0.032, -0.008, 0.095 + 0.12 * mz)], 0.0075 * hs, -0.004 * hs, null);
      f.crease([h(0.03, 0.052, 0.125), h(0.037, 0.03, 0.1 + 0.05 * mz), h(0.037, 0.018, 0.1 + 0.08 * mz)], 0.007 * hs, 0.003 * hs);
    });
    f.mouth({ corner: h(0, -0.012, 0.086), tip: h(0, -0.021, 0.1 + 0.124 * mz), open: 9, gap: 0.005 * hs });
    f.crease([h(0, 0.095, 0.06), h(0, 0.068, 0.118), h(0, 0.054, 0.14)], 0.008 * hs, 0.0045 * hs);

    legs(k, { u: 1.28 * (0.85 + 0.15 * w), paw: 1.16 * k.b('paws'), bulk: w, fat });
    f.finer('y', 0, 0.075, 1.7);
    f.finer('y', h(0, -0.05, 0)[1], h(0, 0.1, 0)[1], 1.8);
    f.finer('z', h(0, 0, 0.07)[2], h(0, 0, 0.27)[2], 1.6);

    // a brush that hangs: thin at its root, thickest past the middle
    const tail = k.skel.roles.tail, end = k.j(tail[tail.length - 1]), T = tail.length;
    f.limb('tail', 0.025, () => f.tube({ part: 'tail', bones: ['Hips', ...tail], k: 0.02, keys: [
      { p: [0, hy - 0.005, hz - 0.09], r: 0.042 },
      ...tail.map((b, i) => ({ p: k.j(b), r: (0.03 + (0.013 + 0.016 * fur) * Math.sin(Math.PI * Math.min(1, 0.12 + i / T))) })),
      { p: [0, end[1] - 0.06 * k.b('tail'), end[2] + 0.018], r: 0.012 + 0.008 * fur },
    ] }));
  },

  paint(p, c, t) {
    const { hs, j } = placed(t), [hy, hz] = j.head, pat = t.pattern, mz = t.body.muzzle, fore = p.part === 'foreleg', hind = p.part === 'hindleg', leg = fore || hind, paw = p.part === 'paw', face = p.part === 'head' || p.part === 'muzzle' || p.part === 'jaw', tail = p.part === 'tail';
    const X = Math.abs(p.x) / hs, Y = (p.y - hy) / hs, Z = (p.z - hz) / hs, out = p.nx * p.side, j1 = face ? 0 : jag(p, 0.085, t.seed), j2 = face ? 0 : jag(p, 0.055, t.seed + 5), ring = fringe(p, 9, t.seed);
    // how high on the body it is, 0 at the elbow and 1 on the back, whichever form it is on; on a leg how far down it
    const back = lerp(j.hips[0] + 0.07, j.fore.blade[0] + 0.05, Math.min(1, Math.max(0, (p.z - j.hips[1]) / (j.fore.blade[1] - j.hips[1])))), high = (p.y - j.fore.elbow[0]) / (back - j.fore.elbow[0]) + (p.part === 'neck' && p.ny < 0 ? -0.35 : 0), down = leg ? 1 - p.y / (fore ? j.fore.elbow[0] : j.hind.knee[0]) : 0;
    const eyes = face ? Math.hypot(X - 0.031, (Y - 0.0785) * 1.7 - (X - 0.031) * 0.5, Z - 0.112) : 9, low = 0.036 - 0.35 * Math.max(0, 0.1 - Z) - 0.12 * Math.max(0, Z - 0.13) + 0.1 * (X - 0.03), crown = !face ? 0 : (1 - edge(Z + 0.5 * X + 0.012 * fringe(p, 14, 3), 0.108, 0.012)) * edge(Y, 0.05, 0.012);
    // the line from the eye back to the cheek, and the black rim of the lips
    const line = (w: number) => 1 - edge(p.from([[0.055 * hs, hy + 0.048 * hs, hz + 0.106 * hs], [0.08 * hs, hy + 0.03 * hs, hz + 0.05 * hs]], true) / hs, w, 0.003);
    p.set(c.coat);
    if (pat === 'wild' || pat === 'warpaint') {
      if (!face && !tail && !paw) p.mix(c.tan, 0.55 * (1 - edge(high + 0.2 * j2, 0.56, 0.05))).mix(c.dark, 0.88 * edge(high + 0.28 * j1, 0.78, 0.05)).mix(c.light, Math.max(p.part === 'trunk' ? 1 - edge(high + 0.25 * j1, 0.18, 0.04) : 0, p.part === 'neck' ? 1 - edge(p.round + 30 * j2, -14, 5) : 0));
      if (tail) p.mix(c.dark, Math.max(edge(p.s + 0.09 * ring, 0.8, 0.02), 0.86 * edge(p.round + 34 * j1, 30, 6) * (1 - edge(p.s, 0.45, 0.2)))).mix(c.light, 0.6 * (1 - edge(p.round + 30 * j1, -40, 6)) * (1 - edge(p.s, 0.7, 0.05)));
      // pale inside and down the feet, with the wolf's own dark line down the front of the foreleg
      if (leg) p.mix(c.light, Math.max(edge(-out, 0.15, 0.3), 0.8 * edge(down + 0.12 * ring, 0.35, 0.04)));
      if (paw) p.set(c.coat).mix(c.light, 0.85);
      if (fore) p.mix(c.dark, 0.75 * edge(p.round + 14 * j2, 56, 8) * edge(down, 0.02, 0.05) * (1 - edge(down, 0.72, 0.05)));
      if (face) p.mix(c.tan, 0.5 * edge(Z, 0.12, 0.03)).mix(c.dark, 0.78 * crown).mix(c.light, 1 - edge(Y, low, 0.004)).mix(c.light, 1 - edge(eyes, 0.0165, 0.004)).mix(c.dark, 0.8 * line(0.0055));
    } else if (pat === 'plain') {
      // one colour, a little of the dark along the back and of the light under it
      if (!face) p.mix(c.dark, 0.6 * edge((tail ? 0.5 + p.round / 180 : high) + 0.25 * j1, 0.84, 0.05)).mix(c.light, 0.6 * (tail || leg || paw ? 0 : 1 - edge(high + 0.25 * j2, 0.16, 0.04))).mix(c.light, leg ? 0.45 * edge(-out, 0.2, 0.3) : 0);
      else p.mix(c.dark, 0.5 * crown).mix(c.light, 0.6 * (1 - edge(Y, low - 0.012, 0.004))).mix(c.light, 0.8 * (1 - edge(eyes, 0.0125, 0.004))).mix(c.dark, 0.6 * line(0.004));
    } else if (pat === 'saddle') {
      // a cloak of black and silver with a hard edge over a red body
      const cloak = !face && !tail && !leg && !paw ? edge(high + 0.2 * j1 + 0.1 * Math.min(1, Math.max(0, (p.z - j.chest[1]) / 0.1)), 0.52, 0.02) : tail ? edge(p.round + 30 * j1, 20, 6) : leg ? edge(high + 0.2 * j1, 0.62, 0.02) : 0, silver = strokes(p, 0.05, 0.016, 0.5, 3);
      p.mix(c.light, face ? 1 - edge(Y, low - 0.006, 0.004) : leg ? 0.8 * edge(-out, 0.15, 0.25) : paw || tail ? 0 : Math.max(1 - edge(high + 0.2 * j2, 0.16, 0.04), p.part === 'neck' ? 1 - edge(p.round + 26 * j2, -24, 5) : 0)).mix(c.dark, cloak).mix(c.light, 0.75 * cloak * silver);
      if (tail) p.mix(c.dark, edge(p.s + 0.09 * ring, 0.74, 0.02));
      if (face) p.mix(c.tan, 0.6 * crown).mix(c.light, 0.9 * (1 - edge(eyes, 0.012, 0.004))).mix(c.dark, 0.7 * line(0.004));
    } else if (pat === 'patches') {
      // a painted dog: no two alike; black at the muzzle with a line up the brow, and the flag of its tail white
      if (face || (p.part === 'neck' && p.s > 0.62)) p.set(c.tan).mix(c.dark, Math.max(edge(Z + 0.35 * Y + 0.006 * ring, 0.15, 0.006), (1 - edge(X, 0.006, 0.003)) * edge(Y, 0.03, 0.01) * edge(Z, -0.02, 0.02), 1 - edge(Y + 0.25 * (0.1 - Z), 0.012, 0.004)));
      else if (tail) p.set(c.tan).mix(c.dark, edge(p.s + 0.06 * ring, 0.26, 0.02)).mix(c.light, edge(p.s + 0.09 * ring, 0.52, 0.02));
      else p.set(c.dark).mix(c.tan, patches(p, 0.17, 0.44, t.seed)).mix(c.light, patches(p, 0.15, leg || paw ? 0.52 : 0.34, t.seed + 9));
    } else if (pat === 'spotted') {
      const s = spots(p, 0.075, 0.3, t.seed);
      if (face) p.mix(c.dark, Math.max(0.9 * edge(Z + 0.3 * (0.03 - Y) + 0.006 * ring, 0.145, 0.012), 0.55 * line(0.007)));
      else if (tail) p.mix(c.dark, edge(p.s + 0.09 * ring, 0.5, 0.02));
      else p.mix(c.light, 0.7 * (leg || paw ? 0 : 1 - edge(high + 0.2 * j2, 0.14, 0.05))).mix(c.dark, 0.88 * s * (p.part === 'neck' ? 1 - edge(p.s, 0.3, 0.1) : 1)).mix(c.dark, leg ? 0.75 * edge(down + 0.14 * ring, 0.5, 0.05) : paw ? 0.75 : 0).mix(c.tan, 0.8 * edge((p.part === 'neck' || p.part === 'trunk' ? p.round : -90) + 20 * j2, 66, 6));
    } else {
      // red with black stockings, a black mane and a white throat
      p.mix(c.dark, leg ? edge(down + 0.12 * ring, 0.0, 0.03) : paw ? 1 : (p.part === 'neck' || p.part === 'trunk') && p.z > j.fore.blade[1] - 0.12 ? edge(p.round + 24 * j1, 60, 5) : 0);
      if (tail) p.mix(c.light, edge(p.s + 0.1 * ring, 0.5, 0.02));
      if (p.part === 'neck') p.mix(c.light, 1 - edge(p.round + 26 * j2, -34, 5));
      if (face) p.mix(c.dark, 0.92 * edge(Z + 0.02 * ring + 0.2 * (0.03 - Y), 0.17, 0.008)).mix(c.light, 1 - edge(Y + 0.1 * Math.max(0, Z - 0.1), -0.012, 0.004)).mix(c.light, 0.5 * (1 - edge(eyes, 0.012, 0.004)));
    }
    if (pat === 'warpaint') {
      // laid on with fingers: a hand's bars over the haunch and the shoulder, a ring round the eye and lines down the muzzle
      const bar = (a: number, z: number, y: number, tilt: number) => { const u = (p.z - z) + tilt * (p.y - y), v = p.y - y, f = u / 0.032, i = Math.round(f); return Math.abs(i) <= 1 && Math.abs(v + 0.02 * i * i) < a * (1 - 0.18 * Math.abs(i)) + 0.02 * j2 ? 1 - edge(Math.abs(f - i), 0.3 - 0.1 * edge(-v, a * 0.5, a), 0.08) : 0; };
      p.mix(c.paint, 0.95 * out * 1.4 * Math.max(bar(0.075, j.hind.hip[1] + 0.02, j.hind.hip[0] - 0.02, 0.3), bar(0.075, j.fore.blade[1] + 0.05, j.fore.blade[0] - 0.09, -0.3)));
      if (face) p.mix(c.paint, 0.95 * Math.max(1 - edge(Math.abs(Math.hypot(X - 0.043, Y - 0.05, Z - 0.106) - 0.0265), 0.0042, 0.002), Y > 0.02 && Z < 0.1 + 0.1 * mz ? 1 - edge(Math.abs(X - 0.012), 0.0042, 0.002) : 0));
    }
    // (the slit's own edge is lip, not maw: its cells are bigger than the line)
    if (p.cut === 'mouth' && (Z > 0.092 + 0.124 * mz || X > lerp(0.043, 0.025, (Z - 0.086) / (0.014 + 0.124 * mz)))) (p.cut = null), p.set(c.nose);
    else if (face) p.mix(c.nose, 0.9 * (1 - edge(Math.abs(p.y - lerp(hy - 0.012 * hs, hy - 0.021 * hs, (Z - 0.086) / (0.014 + 0.124 * mz))) / hs, 0.0052, 0.003)) * edge(Z, 0.078, 0.008));
    if (p.on === 'ear') p.set(pat === 'patches' || pat === 'spotted' ? c.dark : pat === 'plain' ? c.coat : c.tan).mix(c.dark, pat === 'plain' ? 0.4 : 0.6 * edge(p.y - hy, 0.125 * hs, 0.016));
    if (p.on === 'earIn') p.set(c.earIn);
    if (p.on === 'fluff') p.set(c.light);
  },

  parts(k) {
    const hs = headOf(k.traits), h = k.local('Head', hs), mz = k.b('muzzle'), fur = k.b('fur'), mane = k.opt('mane');
    eyes(k, { at: h(0.0405, 0.049, 0.112), r: 0.0165 * hs, dir: [0.48, 0.0, 1], iris: 0.92, pupil: 0.36, lid: 33, slant: -20 });
    nose(k, h(0, 0.021, 0.111 + 0.13 * mz), 0.0195 * hs);
    const big = k.b('ears'), round = k.opt('ears') === 'round', e = (x: number, y: number, z: number) => h(0.053 + x * big, 0.078 + y * big, 0.022 + z * big);
const pointed = { line: [h(0.05, 0.068, 0.026), e(0.01, 0.03, -0.008), e(0.018, 0.07, -0.004)], face: [0.4, 0.08, 1] as V3, wide: (v: number) => 0.034 * big * hs * Math.pow(1 - v, 0.62) * (0.85 + 0.6 * v), cup: 0.7, thick: 0.014 * hs }, torn = k.opt('ears') === 'torn';
    if (round) k.ear({ ...pointed, line: [h(0.05, 0.07, 0.026), e(0.02, 0.035, -0.008), e(0.036, 0.075, -0.004)], wide: (v) => 0.036 * big * hs * Math.pow(Math.sin(Math.PI * (0.2 + 0.72 * v)), 0.55) });
    else k.ear(pointed, torn ? 'Left' : undefined);
    // an old fighter: the right one has lost its tip, and a bite out of its edge
    if (torn) k.ear({ ...pointed, rows: 18, line: [h(0.05, 0.068, 0.026), e(0.012, 0.026, -0.008), e(0.022, 0.05, -0.006)], wide: (v) => 0.034 * big * hs * Math.pow(1 - 0.8 * v, 0.62) * (0.85 + 0.5 * v) * (1 - 0.3 * Math.exp(-(((v - 0.55) / 0.06) ** 2)) - (v > 0.95 ? 0.3 : 0)) }, 'Right');
    k.sides((s) => { for (const [x, z, l] of [[-0.012, 0.012, 0.05], [0.004, 0.016, 0.06], [0.018, 0.01, 0.045]]) k.lock(h(s * (0.05 + x * big), 0.074, 0.022 + z * 0.5), [s * (0.16 + 9 * x), 1, 0.02], { len: l * big * hs * (torn && s < 0 ? 0.7 : 1), wide: 0.009 * hs * big, thick: 0.4, skin: k.on(s > 0 ? 'LeftEar' : 'RightEar'), on: 'fluff', points: 4, flat: [1, 0, 0] }); });
    mouth(k, { hs, tip: 0.1 + 0.126 * mz, corner: 0.092, y: -0.012, drop: 0.009, wide: 0.0225, end: 0.0175, fang: k.opt('fangs') === 'bared' ? 1.5 : 1, bared: k.opt('fangs') === 'bared' });
    pawClaws(k, 1.28 * 1.16 * k.b('paws'), 0.017);
    if (fur > 0.15) {
      const w = 0.85 + 0.15 * fur, L = (v: number) => v * (0.35 + 0.65 * fur);
      // the cheeks' own ruff, in big points back and down
      k.sides((s) => {
        for (let i = 0; i < (fur < 0.45 ? 4 : 6); i++) {
          const f = i / 5, at = k.flesh.onto(h(s * lerp(0.075, 0.05, f), lerp(0.062, -0.045, f), lerp(0.012, 0.045, f)));
          k.lock(at.p, [s * lerp(0.75, 0.35, f), lerp(-0.1, -0.9, f), lerp(-0.75, -0.5, f)], { len: L(lerp(0.05, 0.062, Math.sin(Math.PI * f)) * hs), wide: 0.021 * hs * w, thick: 0.4, droop: 0.12, skin: k.on('Head'), flat: [0, 1, -0.4] });
        }
      });
      const o = { wide: 0.031 * w, gap: 0.046, rise: 0.2, droop: 0.1, thick: 0.42, points: 4, vary: 0.4 };
      if (mane === 'ruff') k.shag((q) => (q.part === 'neck' && q.s > 0.06 && q.s < 0.86 ? 1 : q.part === 'trunk' && q.s > 0.86 && q.n.z > 0.3 ? 1 : 0), { ...o, len: L(0.15), wide: 0.036 * w, gap: 0.05, rise: 0.26, way: (_p, m) => [m.x * 0.35, m.y > 0.25 ? 0 : -1, m.y > 0.25 ? -1 : -0.55] });
      if (mane !== 'none') k.shag((q) => (q.part === 'trunk' && q.s > 0.5 && q.round > 42 ? 0.9 : 0), { ...o, len: L(0.1), way: () => [0, 0, -1] });
      k.shag((q) => (q.part === 'trunk' && q.s > 0.35 && q.round < -52 ? 0.7 : 0), { ...o, len: L(0.06), wide: 0.022 * w, gap: 0.045, way: () => [0, -0.5, -1] });
      k.shag((q) => ((q.part === 'hindleg' && q.s < 0.4 && q.n.z < -0.35) || (q.part === 'foreleg' && q.s > 0.22 && q.s < 0.5 && q.n.z < -0.5) ? 0.9 : 0), { ...o, len: L(0.075), wide: 0.024 * w, gap: 0.042, way: () => [0, -1, -0.35] });
      k.shag((q) => (q.part === 'tail' && q.s > 0.14 ? 1 : 0), { ...o, len: L(0.085), wide: 0.025 * w, gap: 0.042, rise: 0.2, droop: 0 });
    }
  },
  clips: {
    ...canidClips(TAIL),
    ...fights(['Bite', 'Lunge', 'Leap']),
    // a gruff bark from the chest, and one after it
    Call: own('Bark gruffly', 'voice', 1.5, false, (p, t, _u, a) => {
      carried(p, a);
      const k = (at: number) => hold(t, at, at + 0.07, at + 0.1, at + 0.3), b = k(0.24) + 0.8 * k(0.72), in1 = hold(t, 0, 0.2, 0.22, 0.32);
      p.neck({ up: 7 * hold(t, 0.05, 0.25, 1, 1.4) - 6 * in1 + 5 * b }).head({ up: 9 * b });
      p.z += -0.02 * in1 + 0.05 * b;
      p.y -= 0.02 * b;
      p.up += 2.5 * b;
      p.jaw(26 * b);
      p.spine({ arch: 5 * in1 - 5 * b });
      p.ears({ back: -8 + 16 * b });
      p.tail({ up: 10 * hold(t, 0.1, 0.3, 1, 1.4) });
      p.blink(0.35 * b);
    }, { marks: { call: 0.26, again: 0.74 } }),
    Howl: own('Howl', 'voice', 5.4, false, (p, t, _u, a) => (carried(p, a), howl(p, t)), { marks: { howl: 1.05, end: 4.2 }, tempo: false }),
    HowlSitting: own('Howl, sitting', 'voice', 5.4, false, (p, t, _u, a) => {
      carried(p, a);
      sit(p, 1, a);
      tailSeat(p, 1, TAIL, a);
      howl(p, t);
    }, { into: 'Sit', marks: { howl: 1.05, end: 4.2 }, tempo: false }),
    Prowl: own('Prowl', 'move', 'prowl', true, (p, t, u, a) => {
      carried(p, a, 0.3);
      // round its prey: the head lower than the shoulders and never off it
      p.neck({ up: -M0(a).neck - 24, left: 9 * wave(t) }).head({ up: 10 });
      stride(p, a.gaits.prowl, u);
      p.level(0.9);
      p.head({ left: 7 * wave(t + 0.08) }).look(9 * wave(t + 0.02));
      p.ears({ back: -8 + 5 * wave(t * 2) });
      p.tail({ up: -4, wave: 4, at: u, turns: 0.5 });
      p.jaw(3);
      p.blink(blinks(t * 5.6, 3.2));
    }, { strides: 2 }),
    Snarl: own('Snarl', 'fight', 3, true, (p, t, u, a) => {
      carried(p, a);
      // back on its haunches and up again, the teeth bare all the while; and one snap at the air
      const s = wave(u), snap = hold(t, 1.9, 2.02, 2.05, 2.4), back = hold(t, 1.45, 1.8, 1.86, 1.98), tremble = wave(t * 11) * (1 - snap);
      p.y -= 0.1 + 0.02 * s;
      p.z += -0.06 - 0.03 * s - 0.05 * back + 0.15 * snap;
      p.up += -6 + 2 * s + 6 * snap;
      p.shift('F', { out: 0.07, ahead: 0.05 });
      p.spine({ arch: 13 + 3 * s - 10 * snap });
      p.neck({ up: -M0(a).neck - 15 + 5 * back - 2 * snap, left: 7 * s }).head({ up: 9 + 0.8 * tremble + 8 * snap, left: 5 * s, tilt: -6 * s + 9 * snap });
      p.jaw(12 + 2 * tremble + 26 * hold(t, 1.82, 1.94, 1.97, 2.03) - 9 * hold(t, 2.0, 2.04, 2.1, 2.3));
      p.ears({ back: 40 - 6 * s, out: 6 });
      p.tail({ up: 16, wave: 3, at: u * 3, turns: 0.3 });
      p.turn('Tongue', -6);
      p.blink(0.22);
      p.breathe(u * 3, 1.3);
    }, { marks: { snap: 2.03 } }),
    ShakePrey: own('Shake its prey', 'fight', 2.2, false, (p, t, _u, a) => {
      carried(p, a);
      const low = hold(t, 0, 0.3, 1.6, 2.1), k = hold(t, 0.32, 0.55, 1.35, 1.6), w = (d: number) => wave((t - d) * 3.2) * k;
      p.jaw(26 * hold(t, 0.02, 0.18, 0.24, 0.34) + 9 * ramp(t, 0.25, 0.34) * (1 - ramp(t, 1.75, 2)));
      p.neck({ up: -34 * low + 9 * k, left: 26 * w(0.03) }).head({ up: -12 * low + 6 * k, left: 20 * w(0.07), tilt: -26 * w(0.05) });
      p.y -= 0.13 * low;
      p.up -= 5 * low;
      p.shift('*', { out: 0.07 * low });
      p.spine({ left: 9 * w(0), twist: 7 * w(0.02), arch: 8 * low });
      p.roll += 4 * w(0.0);
      p.hips(0, -6 * w(0.06));
      p.ears({ back: 24 * low, out: 14 * Math.abs(w(0.1)) });
      p.tail({ up: 12 * low, wave: 9 * k, at: t * 3.2 });
      p.blink(0.7 * k);
    }, { marks: { bite: 0.32 } }),
    CarryPup: own('Carry a pup', 'move', 'walk', true, (p, _t, u, a) => {
      carried(p, a, 0.4);
      // what hangs from its jaws must not touch the ground: the neck up, the steps soft
      p.neck({ up: 20 }).head({ up: -8 });
      stride(p, { ...a.gaits.walk, bob: { much: 0.01, times: 2, at: 0.12 }, nod: { much: 2, times: 2, at: 0.05 } }, u, { much: 0.86 });
      p.level(0.4);
      p.jaw(14);
      p.ears({ back: 14 + 4 * wave(u * 2) });
      p.tail({ up: 8, wave: 5, at: u, turns: 0.4 });
      p.look(0, -10);
    }, { speed: 0.86 }),
    // side by side with another it gives way: down, ears flat, the muzzle turned up to the other's
    Submit: own('Give in', 'feel', 3, true, (p, t, u, a) => {
      carried(p, a);
      p.y -= 0.24;
      p.z -= 0.05;
      p.up += 5;
      p.roll += 5 + 2 * wave(u);
      p.spine({ arch: 12, left: 12 + 4 * wave(u) });
      p.hips(16, 6 * wave(u * 3));
      p.neck({ up: -20, left: 12 + 6 * wave(u) }).head({ up: 24 + 3 * wave(u * 2), tilt: 18 });
      p.ears({ back: 44, out: 16 });
      p.tail({ up: -16, curl: -26, wave: 12, at: u * 5, turns: 0.3 });
      p.turn('Tongue', 8 * wave(t * 2));
      p.jaw(4 + 3 * Math.max(0, wave(t * 1.33)));
      p.blink(0.3 + 0.5 * hold(t, 1.6, 1.8, 2, 2.3));
    }),
    Scared: over('Scared', (p) => p.tail({ up: -12 })),
    // (a heavy one lies on its haunch, not in the ground)
    Die: over('Die', (p, t, u) => { p.sink = -0.008 - 0.014 * Math.sin(Math.PI * u); p.leg('HR', { splay: -13 * ramp(t, 0.1, 0.8) }); }),
    Dead: over('Dead', (p) => { p.sink = -0.008; p.leg('HR', { splay: -13 }); }),
  },
  wear: [...WEAR, ...CANID_WEAR],
  fine: (_x, y, z, k) => (z > k.j('Head')[2] - 0.01 && y > k.j('Head')[1] - 0.12 ? 2 : 1),
});
