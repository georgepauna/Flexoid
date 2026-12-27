import { bigCat } from '../felids';
import { Matrix4, Vector3 } from 'three';
import type { Skin } from '../../core/bones';
import { sweep } from '../../core/builder';
import { clamp, lerp, smoothstep } from '../../core/math';
import { ball, box, facing, lathe, sheet } from '../../core/prims';
import { carried } from '../clips/quadruped';
import { breastband, CAT_CHANNELS, CAT_CLIPS, CAT_GAITS, CAT_SLIDERS, CatForm, catClip as cat, catFace, catFlesh, catFur, catParts, CATS, catSkeleton, catTags, combed, cuffs, flick, formed, gem, headSpace, hoop, layOf, marks, openStride, over, pressed, rear, ringAt, seat, Sow, sowOn, tailRings, topLine, withBlades } from '../felids';
import { stride } from '../gait';
import { curve, turned } from '../kit';
import { edge, noise, Spot } from '../paint';
import { blinks, hold, keys, wave } from '../pose';
import type { V3 } from '../skel';
import { AnimalClip, registerSpecies, Traits, WearDef } from '../types';
import { buckle } from '../wear';

const formOf = (t: Traits): CatForm => formed(t, { head: 1.18, muzzle: 0.88, dome: 1.05, wide: 0.93, deep: 0.94, cheek: 0.98, chest: 0.94, neck: 0.92, bone: 0.98, paw: 1.14, tail: [1.02 * t.body.brush, 1.12 * t.body.brush] });

/** How the marks lie, by pattern: small and solid on the head and the legs, rosettes over the trunk, big spots under it. */
const sown = new WeakMap<Traits, Sow>();
function sowing(t: Traits): Sow {
  let s = sown.get(t);
  if (s) return s;
  const F = formOf(t), { h } = headSpace(t, F), [, hy, hz] = h(0, 0, 0), J = layOf(t, F), pat = t.pattern;
  const small = { jaguar: 1.25, snow: 1.2, cheetah: 0.95, faint: 0.8 }[pat] ?? 1;
  sown.set(t, (s = (q) => {
    if (q.part === 'chin') return null;
    if (q.part === 'muzzle') return q.y > hy + 0.02 && q.z < hz + 0.13 ? { gap: 0.017, r: 0.0042, kind: 0 } : null;
    if (q.part === 'head') return q.z > hz + 0.125 ? null : { gap: 0.0195 * small, r: 0.0056 * small, kind: 0 };
    if (pat === 'cheetah') return q.part === 'paw' ? null : /leg/.test(q.part) ? { gap: 0.03, r: 0.0095, kind: 0 } : q.part === 'neck' ? { gap: 0.024, r: 0.0072, kind: 0 } : q.part === 'tail' ? (q.s > 0.6 ? null : { gap: 0.026, r: 0.0085, kind: 0 }) : q.round < -30 ? null : { gap: 0.031, r: 0.0106, kind: 0 };
    if (pat === 'faint') return q.part === 'paw' ? null : /leg/.test(q.part) ? { gap: 0.034, r: 0.0088, kind: 0 } : q.part === 'tail' ? null : { gap: 0.04, r: 0.0088, kind: 0 };
    if (q.part === 'paw') return { gap: 0.026 * small, r: 0.0065 * small, kind: 0 };
    if (/leg/.test(q.part)) return q.y < J.knee + 0.05 || q.n[0] * Math.sign(q.x) < -0.2 ? { gap: 0.037 * small, r: 0.0118 * small, kind: 0 } : rose;
    if (q.part === 'neck') return q.s > 0.5 ? { gap: 0.031 * small, r: 0.0092 * small, kind: 0 } : { gap: 0.043 * small, r: 0.0145 * small, kind: pat === 'rosettes' ? 1 : pat === 'snow' ? 3 : 0 };
    if (q.part === 'tail') return q.s > 0.55 ? null : pat === 'snow' ? { gap: 0.06, r: 0.023, kind: 3 } : { gap: 0.038, r: 0.0135, kind: 0 };
    return q.round < -30 ? { gap: 0.05, r: 0.0155, kind: 0 } : rose;
  }));
  const rose = pat === 'jaguar' ? { gap: 0.076, r: 0.0345, kind: 2, fill: 0.0062 } : pat === 'snow' ? { gap: 0.074, r: 0.031, kind: 3, fill: 0.0055 } : { gap: 0.0565, r: 0.0252, kind: 1, fill: 0.0055 };
  return s;
}
function pale(p: Spot, wob: number): number {
  if (p.part === 'foreleg' || p.part === 'hindleg') return 0.9 * edge(-p.nx * p.side + wob * 0.012, 0.35, 0.15);
  if (p.part === 'tail') return 0.85 * p.under(-32, 14);
  return p.part === 'trunk' || p.part === 'neck' ? p.under(-30 + wob * 0.6, 10) : 0;
}

const CLIPS: Record<string, AnimalClip> = {
  Call: cat('Call: a saw, a chirp', 'voice', 3.2, false, (p, t, _u, a) => {
    carried(p, a);
    if (a.options.tears === 'to the mouth') {
      // a cheetah does not roar: it chirps like a bird, with its whole chin
      const k = hold(t, 0.1, 0.4, 2.6, 3), c = [0.5, 0.95, 1.65, 2.1].map((s) => hold(t, s, s + 0.07, s + 0.11, s + 0.24)).reduce((x, y) => x + y, 0);
      p.neck({ up: 10 * k + 3 * c, left: 14 * keys(t, [[0, 0], [1.2, 0], [1.5, 1], [2.6, 1], [3.1, 0]]) }).head({ up: 6 * k + 5 * c });
      p.jaw(4 * k + 22 * c);
      p.spine({ arch: 5 * c });
      p.ears({ back: 8 * k + 8 * c });
      p.blink(0.35 * c);
      return void flick(p, 20 * k * wave(t), 0);
    }
    // like a saw through wood: a stroke out, a stroke in, six times, the head going with it
    const k = hold(t, 0.1, 0.5, 2.6, 3.1), s = wave((t - 0.45) * 2.4) * hold(t, 0.35, 0.6, 2.4, 2.7);
    p.neck({ up: -13 * k + 3 * s }).head({ up: 6 * k + 7 * s });
    p.jaw(15 * k + 11 * s);
    p.spine({ arch: 5 * k + 7 * s });
    p.z += 0.02 * s;
    p.y -= 0.05 * k;
    p.turn('Tongue', -8 * k - 6 * s);
    p.ears({ back: 24 * k + 5 * s, out: 8 * k });
    p.blink(0.4 * k);
    p.tail({ up: 10 * k, sweep: 18 * k * wave(t * 0.5) });
    flick(p, 30 * k * wave(t), 0);
  }, { marks: { call: 0.5 } }),
  Sprint: cat('Sprint', 'move', 'sprint', true, (p, _t, u, a) => {
    carried(p, a, 1);
    p.neck({ up: -14 });
    stride(p, a.gaits.sprint, u);
    openStride(p, u, 0.09);
    // the head flies on level through all of it, the tail goes against the hips
    p.level(1).head({ up: 3 });
    p.tail({ up: 4, dip: 14, at: u + 0.1, turns: 0.4, sweep: 12 * wave(u) });
    p.ears({ back: 44 });
    p.jaw(13);
  }),
  Climb: cat('Climb a trunk', 'tricks', 1.5, true, (p, _t, u, a) => {
    carried(p, a);
    // both forepaws reach and take hold, then the hind legs come up under it and push
    const reach = keys(u, [[0, 0], [0.3, 1], [0.42, 1], [0.9, 0], [1, 0]]), push = keys(u, [[0, 1], [0.12, 1], [0.45, 0], [0.55, 0], [1, 1]]);
    rear(p, a, 80, 0);
    p.y += 0.62 + 0.22 * keys(u, [[0, 0.5], [0.3, 0.86], [0.45, 0.6], [0.55, 0.4], [1, 0.5]]);
    p.spine({ arch: 22 - 30 * reach * push });
    for (const [id, late] of [['FL', 0.05], ['FR', -0.05]] as const) { const r = keys((((u - late) % 1) + 1) % 1, [[0, 0], [0.3, 1], [0.42, 1], [0.9, 0], [1, 0]]); p.leg(id, { free: 1, joints: [40 + 38 * r, 52 - 34 * r, -16 + 6 * r, -28], splay: 15 }); }
    for (const [id, late] of [['HL', -0.04], ['HR', 0.04]] as const) { const q = keys((((u - late) % 1) + 1) % 1, [[0, 1], [0.12, 1], [0.45, 0], [0.55, 0], [1, 1]]); p.leg(id, { free: 1, joints: [-6 - 54 * q, -34 + 34 * q, 26 - 16 * q, 24 - 20 * q], splay: 17 }); }
    p.neck({ up: -30 }).head({ up: -8, left: 5 * wave(u) });
    p.ears({ back: 18 });
    p.jaw(7);
    p.tail({ up: 46, curl: 34, sweep: 16 * wave(u), wave: 5, at: u });
  }),
  Drape: cat('Hang over a branch', 'rest', 8, true, (p, t, u, a) => {
    carried(p, a);
    // flat on its belly along a branch that is a leg's length up, all four legs and the tail hanging down beside it
    p.lie = 1;
    p.sink = -1.5;
    p.breathe(u * 2, 1.4);
    p.spine({ arch: 7, left: 5 });
    const s = wave(u), q = wave(u + 0.3);
    p.leg('FL', { free: 1, joints: [18 + 4 * s, -24 + 3 * q, -8, -34], splay: 13 }).leg('FR', { free: 1, joints: [42 - 3 * s, -36 - 4 * q, -12, -34], splay: 11 });
    p.leg('HL', { free: 1, joints: [-32 + 3 * q, 66, -52, -34], splay: 14 }).leg('HR', { free: 1, joints: [-12 - 4 * s, 44, -46, -36], splay: 13 });
    const up = hold(t, 2.6, 3.2, 5, 5.9);
    p.neck({ up: -40 + 34 * up, left: 16 - 22 * up }).head({ up: 9 * (1 - up), left: 12 - 20 * up, tilt: 13 * (1 - up) });
    p.tail({ up: -38, curl: -20, sweep: 12 * wave(u * 2), wave: 5, at: u * 2 });
    flick(p, 26 * hold(t, 1, 1.3, 1.4, 1.9) - 22 * hold(t, 6, 6.3, 6.4, 7), 10);
    p.ears({ turn: 16 * hold(t, 2.4, 2.6, 3.4, 3.8) }, 'L').ears({ back: 14 * hold(t, 6.4, 6.5, 6.6, 6.8) }, 'R');
    p.blink(Math.max(1 - 0.85 * up, blinks(t, 3.8)));
  }),
};
for (const n in CLIPS) CLIPS[n] = withBlades(CLIPS[n]);

const WEAR: WearDef[] = [
  {
    id: 'leopard-feathers', label: 'Feather headdress', about: 'A beaded band with a fan of long feathers, white at the root and dark at the tip, and a stone over the brow.', slot: 'head', for: CATS,
    channels: { band: { kind: 'leather', color: '#7a3b24' }, bead: { kind: 'plastic', color: '#2a9aa0' }, bead2: { kind: 'plastic', color: '#e8b53c' }, feather: { kind: 'hair', color: '#d8452e' }, feather2: { kind: 'hair', color: '#e9a83a' }, down: { kind: 'hair', color: '#f4ecdc' }, tip: { kind: 'hair', color: '#27304a' } },
    build(k) {
      const a = k.need('hat'), r = a.r * 0.78, m = seat(k, r * 0.86, { ahead: -a.r * 0.06, tilt: -14, up: -r * 0.05 }), s = k.on(a.bone), P = (q: number, y: number, o = 0): Vector3 => new Vector3(Math.sin(q) * (r + o), y * r, Math.cos(q) * (r + o)).applyMatrix4(m), out = (q: number): Vector3 => new Vector3(Math.sin(q), 0, Math.cos(q)).transformDirection(m), up = new Vector3(0, 1, 0).transformDirection(m);
      lathe(k.sink('band'), [[0.94, 0], [1, 0.0], [1.05, 0.16], [1.0, 0.34], [0.93, 0.34], [0.94, 0]].map(([x, y]) => [x * r, y * r] as [number, number]), m, s, { cols: k.n(28) });
      for (let i = 0; i < 30; i++) { const q = (i / 30) * Math.PI * 2; for (const [y, c] of [[0.06, i % 3 ? 'bead' : 'bead2'], [0.28, i % 3 === 1 ? 'bead' : 'bead2']] as const) k.bead(c, P(q, y, r * 0.055), r * 0.062, s, { rows: 4, cols: 6 }); }
      gem(k, { p: P(0, 0.17, r * 0.07), n: out(0) }, r * 0.17, s, { set: 'bead2', stone: 'bead' });
      // the fan: from ear to ear over the back of the band, the longest in the middle
      const n = 9;
      for (let i = 0; i < n; i++) {
        const f = (i / (n - 1)) * 2 - 1, q = Math.PI - f * 1.75, b = P(q, 0.2, -r * 0.03), len = r * (2.35 - 0.95 * f * f), x = -Math.sin(-f * 0.95), d = up.clone().multiplyScalar(Math.cos(f * 0.95)).add(new Vector3(-x * -1, 0, 0)).addScaledVector(out(Math.PI), 0.16).normalize(), face = new Vector3(0, 0, 1).transformDirection(m), side = new Vector3().crossVectors(d, face).normalize(), bow = out(Math.PI).multiplyScalar(len * 0.12), way = curve([b, b.clone().addScaledVector(d, len * 0.5).addScaledVector(bow, -0.6), b.clone().addScaledVector(d, len).addScaledVector(bow, 0.8)]);
        const piece = (c: string, from: number, to: number, w: (e: number) => number): void => sweep(k.sink(c), Array.from({ length: 8 }, (_, j) => way(lerp(from, to, j / 7))), (e) => { const v = w(lerp(from, to, e)); return [r * 0.045, Math.max(r * 0.02, v)]; }, s, { cols: 6, caps: true, up: face });
        const shape = (e: number): number => r * 0.34 * Math.pow(Math.max(0, Math.sin(Math.PI * Math.min(1, 0.1 + 0.88 * Math.pow(e, 0.85)))), 0.6);
        piece(i % 2 ? 'feather2' : 'feather', 0.12, 0.78, shape);
        piece('tip', 0.76, 1, shape);
        sweep(k.sink('band'), [0.1, 0.4, 0.7, 0.92].map((e) => way(e).addScaledVector(face, r * 0.03)), r * 0.022, s, { cols: 5, caps: true });
        for (const g of [1, -1, 0]) k.lock(b.clone().addScaledVector(face, r * 0.05), d.clone().addScaledVector(side, g * 0.42), { len: r * 0.62, wide: r * 0.12, thick: 0.4, belly: 0.5, points: 4, sink: 'down', skin: s });
      }
      // two strings of beads down before the ears
      k.sides((x) => { const c = P(x * 1.12, 0.05, r * 0.08); for (let i = 0; i < 6; i++) k.bead(i % 2 ? 'bead' : 'bead2', c.clone().add(new Vector3(x * r * 0.03 * i, -r * 0.115 * (i + 0.6), 0)), r * 0.062, s, { rows: 4, cols: 6 }); for (const g of [0, 0.35]) k.lock(c.clone().add(new Vector3(x * r * 0.18, -r * 0.76, 0)), [x * 0.15, -1, g - 0.2], { len: r * 0.5, wide: r * 0.085, thick: 0.35, sink: g ? 'tip' : 'feather', skin: s }); });
    },
  },
  {
    id: 'leopard-chain', label: 'Chain collar', about: 'Heavy iron links round the neck, a padlock, and three links that hang from it, the last one broken.', slot: 'neck', for: CATS,
    channels: { iron: { kind: 'metal', color: '#7d848c' }, lock: { kind: 'metal', color: '#b98a3a' }, hole: { kind: 'metal', color: '#2a2422' } },
    build(k) {
      const a = k.need('neck'), z = a.ahead, big = a.r * 0.33, wire = big * 0.23, ring = k.ring(a.at, z, 48, wire * 1.4), len = ring.reduce((x, q, i) => x + q.p.distanceTo(ring[(i + 1) % 48].p), 0), n = Math.max(10, Math.round(len / (big * 1.32) / 2) * 2);
      pressed(k, a.at, z, big * 1.3, ring);
      const link = (c: string, p: Vector3, d: Vector3, side: Vector3, s: Skin, gap = 0): void => { const pts = Array.from({ length: 14 }, (_, j) => { const q = (gap / 2 + (j / (gap ? 13 : 14)) * (1 - gap)) * Math.PI * 2; return p.clone().addScaledVector(d, Math.cos(q) * big).addScaledVector(side, Math.sin(q) * big * 0.62); }); sweep(k.sink(c), pts, wire, s, { closed: !gap, caps: !!gap, cols: 7 }); };
      for (let i = 0; i < n; i++) { const f = i / n, q = ringAt(ring, f), d = ringAt(ring, f + 0.01).p.sub(ringAt(ring, f - 0.01).p).normalize(), flat = new Vector3().crossVectors(d, q.n).normalize(), side = i % 2 ? flat.clone().multiplyScalar(0.94).addScaledVector(q.n, 0.34).normalize() : flat.clone().multiplyScalar(0.34).addScaledVector(q.n, -0.94).normalize(); link('iron', q.p.clone().addScaledVector(q.n, i % 2 ? 0 : wire * 0.8), d, side, k.skinAt(q.p)); }
      // the padlock on the breast, and what is left of the chain
      const low = ringAt(ring, 0.5), s = k.skinAt(low.p), down = new Vector3(0, -1, 0).addScaledVector(low.n, 0.18).normalize(), x = new Vector3(1, 0, 0), c = low.p.clone().addScaledVector(low.n, wire * 2.2).addScaledVector(down, big * 1.25), m = facing(c, low.n.clone().add(new Vector3(0, 0.25, 0.3)));
      box(k.sink('lock'), m, [big * 1.5, big * 1.35, big * 0.6], s);
      hoop(k, 'lock', Array.from({ length: 16 }, (_, i) => { const q = (i / 16) * Math.PI * 2; return new Vector3(Math.cos(q) * big * 0.76, Math.sin(q) * big * 0.68, 0).applyMatrix4(m); }), big * 0.07, s);
      k.cord('iron', [[-0.45, 0.6], [-0.45, 1.05], [-0.25, 1.3], [0, 1.38], [0.25, 1.3], [0.45, 1.05], [0.45, 0.6]].map(([u, v]) => new Vector3(u * big, v * big, 0).applyMatrix4(m)), wire * 0.95, s, { cols: 7 });
      ball(k.sink('hole'), m.clone().multiply(new Matrix4().makeTranslation(0, big * 0.12, big * 0.3)).multiply(new Matrix4().makeScale(big * 0.17, big * 0.17, big * 0.05)), s, { rows: 4, cols: 8 });
      box(k.sink('hole'), m.clone().multiply(new Matrix4().makeTranslation(0, -big * 0.15, big * 0.3)), [big * 0.13, big * 0.36, big * 0.06], s);
      const side = low.p.clone().add(new Vector3(-big * 1.5, big * 0.1, 0)).addScaledVector(low.n, wire * 1.5);
      for (let i = 0; i < 3; i++) link('iron', side.clone().addScaledVector(down, big * (0.75 + 1.4 * i)).addScaledVector(x, -big * 0.05 * i), down, i % 2 ? x : low.n, s, i === 2 ? 0.2 : 0);
    },
  },
  {
    id: 'leopard-anklets', label: 'Anklets', about: 'Two strings of beads and a ring of shells and bells over every paw.', slot: 'feet', for: CATS,
    channels: { cord: { kind: 'leather', color: '#5c3a26' }, bead: { kind: 'plastic', color: '#2a9aa0' }, bead2: { kind: 'plastic', color: '#d8452e' }, shell: { kind: 'plastic', color: '#f2e8d4' }, bell: { kind: 'metal', color: '#dcab37' } },
    build(k) {
      const off = 0.004 + 0.004 * k.b('fur');
      for (const c of [...cuffs(k, 'fore', 1, 0.86), ...cuffs(k, 'hind', 2, 0.66)]) {
        const s = k.skinAt(c.p), size = 0.0118;
        k.strap('cord', c.p, c.d, { wide: size * 3.4, thick: 0.004, off: off - 0.002, limbs: true, cols: 20, skin: () => s });
        for (const [row, e] of [1, -1].entries()) { const ring = k.ring(c.p.clone().addScaledVector(c.d, e * size * 1.15), c.d, 24, off + size * 0.45, true), len = ring.reduce((x, q, i) => x + q.p.distanceTo(ring[(i + 1) % 24].p), 0), n = Math.max(10, Math.round(len / (size * 2.1))); for (let i = 0; i < n; i++) k.bead((i + row) % 3 ? 'bead' : 'bead2', ringAt(ring, (i + 0.5 * row) / n).p, [size, size * 0.95, size], s, { rows: 4, cols: 6 }); }
        const low = k.ring(c.p.clone().addScaledVector(c.d, -size * 2.6), c.d, 24, off + size * 0.9, true);
        for (let i = 0; i < 10; i++) { const q = ringAt(low, i / 10), p = q.p.clone().add(new Vector3(0, -size * 0.7, 0)); if (i % 2) { ball(k.sink('shell'), facing(p, q.n, [size * 0.8, size * 1.35, size * 0.6]), s, { rows: 6, cols: 8 }); ball(k.sink('cord'), facing(p.clone().addScaledVector(q.n, size * 0.5), q.n, [size * 0.12, size * 0.85, size * 0.16]), s, { rows: 4, cols: 5 }); } else { k.bead('bell', p, size * 0.95, s, { rows: 5, cols: 8 }); k.bead('cord', p.clone().add(new Vector3(0, -size * 0.8, 0)), size * 0.3, s, { rows: 3, cols: 5 }); } }
      }
    },
  },
  {
    id: 'leopard-racer', label: 'Racing vest', about: 'A light striped vest for the track with a white number on each side, a girth and a strap across the breast.', slot: 'body', for: CATS,
    channels: { cloth: { kind: 'stripe', color: '#d5432f' }, hem: { kind: 'cloth', color: '#22304a' }, patch: { kind: 'cloth', color: '#f6f1e6' }, number: { kind: 'cloth', color: '#22304a' }, strap: { kind: 'cloth', color: '#22304a' }, metal: { kind: 'metal', color: '#b9b3a4' } },
    build(k) {
      const g = k.need('girth'), t = g.r * 0.045, fur = 0.005 * k.b('fur'), grid = over(k, () => k.cover('cloth', topLine(k, 0.33, 0.8, 8), { reach: (f) => g.r * (1.7 + 0.35 * f), off: t * 0.5 + fur, thick: t * 0.7, hem: 'hem', rows: 16, cols: 26, hang: false })), R = grid.length - 1, C = grid[0].length - 1;
      const s = k.strap('strap', g.at, [0, 0, 1], { wide: g.r * 0.2, thick: t, off: t * 0.3 + fur, arc: [104, 256] }), b = s[Math.round((s.length - 1) * 0.2)];
      buckle(k, 'metal', b, g.r * 0.22, new Vector3(0, 1, 0), k.trunkAt(b.p));
      breastband(k, 'strap', k.j('Chest')[1] - g.r * 0.05, 128, { wide: g.r * 0.17, thick: t, off: t * 0.4 + fur });
      // the number lies on the cloth: a round patch and a 7 drawn on it
      const seat = (x: number) => (u: number, v: number, up: number): Vector3 => {
        const f = R * 0.36 + u * R, c = x > 0 ? C * 0.235 + v * C : C * 0.765 - v * C, i = clamp(Math.floor(f), 0, R - 1), j = clamp(Math.floor(c), 0, C - 1), a = clamp(f - i, 0, 1), e = clamp(c - j, 0, 1), p = grid[i][j].clone().lerp(grid[i + 1][j], a).lerp(grid[i][j + 1].clone().lerp(grid[i + 1][j + 1], a), e), n = grid[i + 1][j].clone().sub(grid[i][j]).cross(grid[i][j + 1].clone().sub(grid[i][j])).normalize();
        if (n.x * x < 0) n.negate();
        return p.addScaledVector(n, up);
      };
      const long = grid[0][Math.round(C / 2)].distanceTo(grid[R][Math.round(C / 2)]), high = grid[0].reduce((x, p, i) => (i ? x + p.distanceTo(grid[0][i - 1]) : 0), 0), w = g.r * 0.56, U = w / long, V = w / high;
      k.sides((x) => {
        const at = seat(x), skin = (p: Vector3): Skin => k.trunkAt(p), side = new Vector3(x, 0.1, 0);
        sheet(k.sink('patch'), 5, 28, (u, v, o) => { const q = u * Math.PI * 2; o.copy(at(Math.cos(q) * U * v, Math.sin(q) * V * v, t * (0.9 - 0.7 * smoothstep(0.9, 1, v)))); }, skin, side, true);
        // (it is read from left to right on both sides)
        const line = [[-0.42, 0.5], [0, 0.52], [0.42, 0.5], [0.14, 0.02], [-0.08, -0.58]].map(([u, v]) => at(-u * x * U, v * V, t * 1.05));
        for (const part of [line.slice(0, 3), line.slice(2)]) k.cord('number', part, [t * 0.3, w * 0.11], k.trunkAt, { up: side, cols: 6 });
        hoop(k, 'hem', Array.from({ length: 28 }, (_, i) => at(Math.cos((i / 28) * Math.PI * 2) * U, Math.sin((i / 28) * Math.PI * 2) * V, t * 0.5)), t * 0.4, k.trunkAt);
      });
    },
  },
  {
    id: 'leopard-goggles', label: 'Goggles', about: 'Round goggles against wind and dust, leather on the inside, on a strap behind the ears.', slot: 'face', for: CATS,
    channels: { brass: { kind: 'metal', color: '#b98a3a' }, leather: { kind: 'leather', color: '#4c3122' }, glass: { kind: 'glass', color: '#e9a23c', opacity: 0.42 }, strap: { kind: 'leather', color: '#6b3a22' } },
    build(k) {
      const e = new Vector3(...k.j('LeftEye')), H = new Vector3(...k.j('Head')), s = k.on('Head'), eyes = e.x * 0.86, gap = e.z - H.z;
      let inner: Vector3[] = [];
      k.sides((x) => {
        const c = new Vector3(e.x * x, e.y + eyes * 0.02, e.z), d = new Vector3(0.42 * x, 0.12, 1).normalize(), far = k.flesh.hit(c, d, 0.2), r = eyes * 0.8, m = facing(c.clone().addScaledVector(d, Math.max(0.2 * eyes, far ? far.distanceTo(c) - 0.35 * eyes : 0)), d, 1).multiply(new Matrix4().makeRotationX(Math.PI / 2)), at = (p: [number, number][]): [number, number][] => p.map(([a, y]) => [a * r, y * r]);
        lathe(k.sink('leather'), at([[1.2, -0.75], [1.16, -0.2], [1.04, 0.3], [0.9, 0.3], [0.9, -0.3]]), m, s, { cols: k.n(20) });
        lathe(k.sink('brass'), turned(at([[0.86, 0.3], [0.88, 0.62], [1.0, 0.7], [1.13, 0.58], [1.14, 0.28], [1.0, 0.2]])), m, s, { cols: k.n(22) });
        lathe(k.sink('glass'), turned(at([[0, 0.68], [0.45, 0.63], [0.89, 0.46]])), m, s, { cols: k.n(16) });
        for (let i = 0; i < 6; i++) { const q = ((i + 0.5) / 6) * Math.PI * 2; k.bead('brass', new Vector3(Math.cos(q) * r * 1.15, r * 0.45, Math.sin(q) * r * 1.15).applyMatrix4(m), r * 0.1, s, { rows: 4, cols: 6 }); }
        inner.push(new Vector3(0, 0, 0).applyMatrix4(m).add(new Vector3(-x * r * 0.86, r * 0.1, r * 0.35)));
        const out = new Vector3(0, 0, 0).applyMatrix4(m).add(new Vector3(x * r * 1.0, 0, -r * 0.3)), hold = k.flesh.hit([0, e.y, e.z - gap * 0.36], [x, 0, 0], 0.5);
        if (hold) k.cord('brass', [out, out.clone().lerp(hold, 0.5).add(new Vector3(x * r * 0.12, 0, 0)), hold.add(new Vector3(x * 0.004, 0, 0))], [r * 0.08, r * 0.2], s, { up: new Vector3(x, 0, 0), cols: 6 });
      });
      k.cord('brass', [inner[0], inner[0].clone().lerp(inner[1], 0.5).add(new Vector3(0, eyes * 0.14, eyes * 0.08)), inner[1]], eyes * 0.1, s, { cols: 6 });
      // the strap goes back over the cheekbones and round behind the ears
      // (its plane rises to the nape: under the ears and over the root of the neck)
      const u = (e.y - H.y) / 0.0575, c: V3 = [0, H.y + 0.064 * u, H.z + 0.03 * u], z = new Vector3(0, 1, 0.31);
      k.strap('strap', c, z, { wide: eyes * 0.5, thick: eyes * 0.12, off: 0.002 + 0.003 * k.b('fur'), limbs: true, arc: [-124, 124], skin: (p) => (p.z > H.z - 0.005 ? s : k.skinAt(p)) });
    },
  },
  {
    id: 'leopard-packs', label: 'Explorer\'s packs', about: 'Two canvas bags with flaps and buckles, a rolled blanket across the back and a tin cup.', slot: 'back', for: CATS,
    channels: { canvas: { kind: 'cloth', color: '#8b8455' }, flap: { kind: 'cloth', color: '#6f6a42' }, leather: { kind: 'leather', color: '#5c3b27' }, metal: { kind: 'metal', color: '#c9a04a' }, roll: { kind: 'knit', color: '#b5563c' }, tin: { kind: 'metal', color: '#aab2b8' } },
    build(k) {
      const g = k.need('girth'), t = g.r * 0.05, fur = 0.005 * k.b('fur'), grid = over(k, () => k.cover('flap', topLine(k, 0.38, 0.66, 5), { reach: g.r * 1.35, off: t * 0.5 + fur, thick: t, hem: 'leather', rows: 8, cols: 20 })), R = grid.length - 1, C = grid[0].length - 1, zs = [grid[0][C / 2].z, grid[R][C / 2].z], mid = (zs[0] + zs[1]) / 2, len = zs[1] - zs[0];
      const girth = k.strap('leather', [0, g.at.y, lerp(zs[0], zs[1], 0.72)], [0, 0, 1], { wide: g.r * 0.2, thick: t, off: t * 1.6 + fur }), bk = ringAt(girth, 0.42);
      buckle(k, 'metal', bk, g.r * 0.23, new Vector3(0, 1, 0), k.trunkAt(bk.p));
      breastband(k, 'leather', k.j('Chest')[1] - g.r * 0.1, 122, { wide: g.r * 0.17, thick: t, off: t * 0.4 + fur });
      k.sides((x) => {
        const e = grid[Math.round(R / 2)][x > 0 ? Math.round(C * 0.08) : Math.round(C * 0.92)], s = k.trunkAt(e), h = g.r * 0.95, d = g.r * 0.4, c = e.clone().add(new Vector3(x * d * 0.62, -h * 0.22, 0)), size = [d, h, len * 1.06], P = (u: number, v: number, w: number): Vector3 => c.clone().add(new Vector3(x * u * size[0], v * size[1], w * size[2]));
        // a full bag: a box with soft corners, wider below
        ball(k.sink('canvas'), new Matrix4().makeScale(size[0], size[1], size[2]).setPosition(c), s, { rows: 12, cols: 20, warp: (p) => { const q = (v: number): number => Math.sign(v) * Math.pow(Math.abs(v), 0.42) * 0.5; p.set(q(p.x), q(p.y), q(p.z)); p.x *= 1 + 0.22 * (0.4 - p.y); p.z *= 1 + 0.08 * (0.3 - p.y); } });
        sheet(k.sink('flap'), 8, 8, (u, v, o) => { const w = (u - 0.5) * 1.1, r = v < 0.4 ? [lerp(-0.42, 0.44, v / 0.4), 0.53 + 0.04 * Math.sin((v / 0.4) * Math.PI)] : [0.55 + 0.05 * Math.sin(((v - 0.4) / 0.6) * Math.PI), lerp(0.5, -0.1 + 0.16 * (2 * u - 1) ** 2, (v - 0.4) / 0.6)]; o.copy(P(r[0], r[1], w)); }, () => s, (p) => p.clone().sub(c).normalize());
        k.cord('leather', [0, 0.25, 0.5, 0.75, 1].map((u) => P(0.565, -0.1 + 0.16 * (2 * u - 1) ** 2, (u - 0.5) * 1.1)), t * 0.4, s, { cols: 5 });
        for (const w of [-0.24, 0.24]) { k.cord('leather', [P(0.5, 0.54, w), P(0.62, 0.3, w), P(0.64, 0.0, w), P(0.64, -0.26, w)], [t * 0.4, g.r * 0.055], s, { up: new Vector3(x, 0, 0), cols: 6 }); buckle(k, 'metal', { p: P(0.68, -0.06, w), n: new Vector3(x, 0, 0) }, g.r * 0.13, new Vector3(0, 1, 0), s); }
        // a pocket at the end with a cup on it
        if (x > 0) { const p = P(0.1, -0.05, 0.62), m = facing(p.clone().add(new Vector3(0, -g.r * 0.05, g.r * 0.1)), new Vector3(0.25, 0.1, 1)).multiply(new Matrix4().makeRotationX(Math.PI / 2)), r = g.r * 0.17; lathe(k.sink('tin'), [[0, 0], [0.9, 0], [1, 0.1], [1.06, 1.2], [1.14, 1.25], [1.0, 1.25], [0.94, 0.15], [0, 0.12]].map(([a, y]) => [a * r, y * r] as [number, number]), m, s, { cols: k.n(16) }); k.cord('tin', [[0.95, 1.05], [1.6, 1.0], [1.65, 0.45], [0.95, 0.3]].map(([a, y]) => new Vector3(a * r, y * r, 0).applyMatrix4(m)), r * 0.1, s, { cols: 5 }); }
      });
      // the blanket roll over the back, with its two straps
      const top = k.flesh.hit([0, grid[2][C / 2].y - 0.05, mid - len * 0.2], [0, 1, 0], 1, true) ?? grid[2][C / 2], y = Math.max(top.y, grid[2][C / 2].y) + g.r * 0.24 + t, s = k.on(k.skel.names[0]), z = mid - len * 0.16, r = g.r * 0.25, half = g.r * 0.95;
      const ax = new Matrix4().makeRotationZ(-Math.PI / 2).setPosition(-half, y, z);
      lathe(k.sink('roll'), [[0, 0.02], [0.4, 0], [0.8, 0], [1, 0.06], [1.02, 0.5], [1, 0.94], [0.8, 1], [0.4, 1], [0, 0.98]].map(([a, v]) => [a * r, v * half * 2] as [number, number]), ax, s, { cols: k.n(18) });
      for (const x of [1, -1]) { for (const q of [0.3, 0.62]) hoop(k, 'canvas', Array.from({ length: 14 }, (_, i) => new Vector3(x * (half + 0.002), y + Math.sin((i / 14) * Math.PI * 2) * r * q, z + Math.cos((i / 14) * Math.PI * 2) * r * q)), r * 0.05, s, 5); hoop(k, 'leather', Array.from({ length: 18 }, (_, i) => new Vector3(x * half * 0.52, y + Math.sin((i / 18) * Math.PI * 2) * r * 1.05, z + Math.cos((i / 18) * Math.PI * 2) * r * 1.05)), [t * 0.45, g.r * 0.055], s, 6, new Vector3(1, 0, 0)); }
    },
  },
];

registerSpecies({
  id: 'leopard',
  label: 'Leopard',
  about: 'Spotted, supple and strong enough to carry its dinner up a tree; with its cousins from the jaguar to the cheetah.',
  group: 'jungle',
  plan: 'quadruped',
  scale: 1.5,
  sliders: { ...CAT_SLIDERS, brush: { label: 'Fur on its tail', min: 0.7, max: 2 } },
  options: { ears: { label: 'Ears', values: ['round', 'tufted'] }, tail: { label: 'Tail', values: ['plain', 'banded', 'black tip'] }, tears: { label: 'Lines under its eyes', values: ['short', 'to the mouth'] }, ruff: { label: 'Ruff', values: ['none', 'cheeks'] } },
  patterns: ['rosettes', 'jaguar', 'snow', 'cheetah', 'faint', 'plain'],
  colors: { coat: '#dba550', back: '#c08433', dark: '#231a15', spot: '#231a15', middle: '#b97a33', light: '#f6ecd6', eyes: '#c7b24a', nose: '#8a5247', earIn: '#d9bb95', mouth: '#7a2a30', tongue: '#d9737a' },
  breeds: {
    leopard: { label: 'Leopard', about: 'Gold with black rosettes, at home in a tree.' },
    jaguar: { label: 'Jaguar', about: 'Stocky and big-headed, with dots in its rosettes.', size: 1.1, body: { bulk: 1.28, legs: 0.86, head: 1.16, face: 1.14, muzzle: 1.02, tail: 0.72, paws: 1.12, neck: 0.9 }, pattern: 'jaguar', colors: { coat: '#e0a040', back: '#c47f28', middle: '#c4832c' } },
    panther: { label: 'Black panther', about: 'A leopard at night: its rosettes show only where the light falls.', body: { bulk: 1.04, muzzle: 1.02, tail: 1.08 }, colors: { coat: '#2e2b33', back: '#232128', middle: '#26232b', spot: '#131116', light: '#35323b', dark: '#0f0d11', eyes: '#c8d44a', nose: '#1d1a1f', earIn: '#4c434a' } },
    snowleopard: { label: 'Snow leopard', about: 'Smoke-grey fur, paws like snowshoes and a tail to wrap itself in.', body: { fur: 1.6, tail: 1.3, brush: 1.9, legs: 0.86, muzzle: 0.7, paws: 1.3, withers: 0.75, head: 1.04, ears: 0.8 }, pattern: 'snow', colors: { coat: '#bdb8b0', back: '#96928f', middle: '#8f8a86', spot: '#3d3a3b', dark: '#2a2727', light: '#f6f4ef', eyes: '#a9c3b4', nose: '#a8827a', earIn: '#d7ccc4' } },
    cheetah: { label: 'Cheetah', about: 'All legs and lungs, with tears of ink down its face.', size: 0.98, body: { legs: 1.3, bulk: 0.78, waist: 0.76, head: 0.84, muzzle: 0.62, withers: 1.3, paws: 0.8, eyes: 1.12, neck: 0.95, tail: 1.05, ears: 0.9 }, pattern: 'cheetah', options: { tail: 'banded', tears: 'to the mouth' }, colors: { coat: '#e0b060', back: '#d09a48', light: '#f8f0dc', eyes: '#d98f2b' } },
    lynx: { label: 'Lynx', about: 'Short in the tail and long in the leg, with whiskered cheeks and tufts on its ears.', size: 0.72, body: { legs: 1.14, tail: 0.27, fur: 1.25, muzzle: 0.56, head: 1.06, ears: 1.1, withers: 0.72, paws: 1.3, trunk: 0.84, bulk: 0.96, neck: 0.82, eyes: 1.1 }, options: { ears: 'tufted', tail: 'black tip', ruff: 'cheeks' }, pattern: 'faint', colors: { coat: '#c0a07a', back: '#a08260', spot: '#6d5238', dark: '#2a211c', light: '#f4ecdf', eyes: '#cfae4a', nose: '#a86a5c', earIn: '#d9c4ab' } },
    puma: { label: 'Puma', about: 'One colour from nose to tail, small-headed and a great jumper.', size: 0.96, body: { head: 0.88, muzzle: 0.78, legs: 1.08, neck: 1.06, tail: 1.08, brush: 1.15, withers: 0.8, bulk: 0.98 }, pattern: 'plain', options: { tail: 'black tip' }, colors: { coat: '#b98a5e', back: '#9a6d44', light: '#efe2cd', dark: '#33251d', eyes: '#b9b46a', nose: '#b5776a' } },
  },
  jawOpen: 8,
  manner: { neck: 0, head: -3, tail: 2, tailRun: 26, wag: 11, wagRate: 0.45, graze: 42 },
  gaits: CAT_GAITS,
  clips: { ...CAT_CLIPS, ...bigCat(), ...CLIPS },
  skeleton: (t) => catSkeleton(t, formOf(t)),
  flesh: (k) => catFlesh(k, formOf(k.traits)),
  paint(p, c, t) {
    const F = formOf(t), { h, hs, L } = headSpace(t, F), wob = 24 * (noise(p.x, p.y, p.z, 0.05, t.seed) - 0.5), head = p.part === 'head' || p.part === 'muzzle' || p.part === 'chin', pat = t.pattern;
    p.set(c.coat);
    if (!head) p.mix(c.back, 0.6 * edge(p.round + wob, 56, 16) * (p.part === 'trunk' || p.part === 'neck' ? 1 : 0)).mix(c.light, pale(p, wob));
    if (p.on === 'fur' || p.on === 'ruff') return void p.set(p.y > layOf(t, F).low + 0.085 && !(p.on === 'ruff' && noise(p.x, p.y, p.z, 0.03, 4) > 0.36) ? c.coat : c.light).mix(c.dark, p.on === 'ruff' && Math.abs(p.z - h(0, 0, 0.022)[2]) < 0.0055 * hs && p.y < h(0, 0.03, 0)[1] ? 0.8 : 0);
    if (p.on === 'ear') return void p.set(c.dark).mix(c.light, 1 - edge(Math.hypot(Math.abs(p.x) / hs - 0.07, (p.y - h(0, 0.112, 0)[1]) / hs), 0.0095, 0.003));
    if (catTags(p, c)) return;
    if (pat !== 'plain' && !p.cut) {
      const [ring, mid] = marks(p, t, sowing(t));
      p.mix(c.middle, 0.8 * mid * (1 - pale(p, wob))).mix(c.spot, ring);
      if (p.part === 'tail') p.mix(c.spot, t.options.tail === 'banded' ? (p.s > 0.6 ? tailRings(p, 11, 0.55, 0.86) : 0) : t.options.tail === 'plain' && p.s > 0.55 ? tailRings(p, 9, 0.5, 0.93) : 0);
    }
    if (p.part === 'tail' && t.options.tail === 'black tip') p.mix(c.dark, edge(p.s + 0.02 * wob / 24, t.body.tail < 0.5 ? 0.62 : 0.9, 0.03));
    catFace(p, c as never, h, hs, L, F, { brow: 0.7, tear: 0.9, tearTo: t.options.tears === 'short' ? 'nose' : 'mouth' });
  },
  fur: { len: 0.04, gap: 0.012, much: 0.1, dark: 0.24, light: 0.14 },
  parts(k) {
    const F = formOf(k.traits);
    sowOn(k);
    catParts(k, F, { ear: k.opt('ears') === 'tufted' ? 'tufted' : 'round' });
    catFur(k, F, k.b('fur') * 0.85, { tail: Math.max(0, k.b('brush') - 1) * 1.1, cheeks: k.opt('ruff') === 'cheeks' ? 1.15 : k.b('fur') > 1.2 ? 0.45 : 0 });
    combed(k);
  },
  channels: { ...CAT_CHANNELS },
  wear: WEAR,
  fine: (_x, y, z, k) => (z > k.j('Head')[2] - 0.02 && y > k.j('Head')[1] - 0.12 ? 2 : 1),
});
