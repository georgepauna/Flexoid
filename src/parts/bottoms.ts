import { DEG, smoothstep, TAU, hyp } from '../core/math';
import { ball, facing } from '../core/prims';
import { Vector3 } from 'three';
import { Ctx, registerPart } from './types';
import { BACK, band, creases, finer, FRONT, INK, joint, LAYER, legCover, near, OWN_THIGH, patch, piping, pleatLines, ridge, rivets, seat, seatCover, skinAt, skirt, skirtLines, slipFlare, Stroke, strokes, trouserLegs, TRUNK, underBriefs, underBriefsCovers } from './util';
import { Tube } from '../core/tube';
import { FRONT_POCKETS, keepOn, SEAT_POCKETS } from './pockets';
import { filed } from './worlds';

/** Leg-tube angle of the outer side of a leg (sgn +1 = left leg). */
export const outer = (sgn: number) => (sgn > 0 ? 0 : 180 * DEG);

export type Off = (k: number, theta: number, t: number) => number;

/**
 * The drawn lines of a trouser leg: the outer seam, whiskers at the hip crease,
 * folds behind and around the knee and, for long legs, the stack at the ankle.
 */
export function legLines(c: Ctx, ink: string, tube: Tube, sgn: number, off: (theta: number, t: number) => number, end: number, o: { knee?: boolean; stack?: boolean; seam?: boolean } = {}): void {
  const leg = c.t.legL;
  const L = leg.length;
  // angle measured from the front of the leg towards its outer side
  const A = (a: number) => 90 * DEG - sgn * a;
  if (o.seam !== false) strokes(c, ink, tube, (th, t) => off(th, t) + 0.0012, [[leg.m('hip', 0.03), end - 0.012 / L, outer(sgn), outer(sgn)]], { taper: false, width: 0.0017, n: 14 });
  const list: Stroke[] = [
    [leg.m('hip', 0.06), leg.m('hip', 0.03), A(-0.55), A(0.85)],
    [leg.m('hip', 0.095), leg.m('hip', 0.07), A(-0.45), A(0.6)],
  ];
  if (o.knee !== false && end > leg.m('knee', 0.08)) {
    joint(c, ink, tube, leg.m('knee', 0.005), BACK, off, { count: 3, reach: 0.04, arc: 1.25 });
    list.push([leg.m('knee', -0.055), leg.m('knee', -0.04), A(-0.75), A(0.6)], [leg.m('knee', 0.05), leg.m('knee', 0.066), A(0.85), A(-0.45)]);
  }
  if (o.stack) list.push([end - 0.056 / L, end - 0.05 / L, A(-1.2), A(0.9)], [end - 0.034 / L, end - 0.03 / L, A(1.35), A(-0.6)]);
  strokes(c, ink, tube, off, list);
}

/** What makes trousers read as trousers: a fly, belt loops, hip and seat pockets. */
export function tailoring(c: Ctx, channel: string, top: number, base: number | Off, o: { loops?: boolean; back?: boolean; front?: boolean; ink?: string } = {}): void {
  const off: Off = typeof base === 'function' ? base : () => base;
  ridge(c, channel, 'torso', top * 0.4, top - 0.03, FRONT + 0.03, 0.07, off, 0.0018, 40);
  if (o.loops) for (const a of [FRONT - 0.5, FRONT + 0.5, -0.3, Math.PI + 0.3, BACK]) patch(c, channel, 'torso', top - 0.036, top + 0.001, a - 0.045, a + 0.045, LAYER.bottom + 0.003, 0.0015, 3);
  // Under a top with a skirt nothing below the waist is seen, and what stands 3 mm proud of the trousers comes through
  // the cloth at the seat and where a thigh lifts: the pockets are still there for a hand, but are not drawn.
  const seen = !c.has('top', 'skirted');
  for (const s of [1, -1]) {
    // curved hip pocket openings and patch pockets on the seat
    if (o.front !== false && seen) piping(c, o.ink ?? channel, 'torso', (f) => [top - 0.034 - 0.085 * f * f, FRONT + s * (0.55 + 0.8 * Math.sin((f * Math.PI) / 2))], (th, t) => off(0, th, t) + 0.0005, o.ink ? 0.0022 : 0.003);
    if (o.back !== false && seen) patch(c, channel, 'torso', top * 0.5, top * 0.8, BACK + s * 0.52 - 0.3, BACK + s * 0.52 + 0.3, off, 0.003);
    // and the places a hand finds in them, where the part says it keeps things there
    const torso = c.t.torso;
    // the front ones at the low end of the opening, clear of a shirt worn out, and on down the front of the thigh
    if (o.front !== false) keepOn(c, { L: 'pocketL', R: 'pocketR' }, 'Hips', torso, top - 0.09, FRONT + s * 1.25, off(0, FRONT + s * 1.25, top - 0.09), { lean: [0.12, 0.1] });
    if (o.back !== false) keepOn(c, { L: 'seatL', R: 'seatR' }, 'Hips', torso, top * 0.69, BACK + s * 0.52, off(0, BACK + s * 0.52, top * 0.69), { lean: [0, 0.06] });
  }
  if (o.ink) {
    // the stitched curve of the fly, the seat seam, and the creases that run out of the crotch
    const fit = (th: number, t: number) => off(0, th, t);
    strokes(c, o.ink, 'torso', fit, [[top - 0.034, top * 0.52, FRONT - 0.16, FRONT - 0.16], [top * 0.52, top * 0.42, FRONT - 0.16, FRONT - 0.02]], { taper: false, width: 0.0016 });
    strokes(c, o.ink, 'torso', fit, [[top - 0.04, top * 0.35, BACK, BACK]], { taper: false, width: 0.0017 });
    for (const s of [1, -1]) strokes(c, o.ink, 'torso', fit, [[top * 0.36, top * 0.5, FRONT + s * 0.12, FRONT + s * 0.75], [top * 0.3, top * 0.36, FRONT + s * 0.2, FRONT + s * 0.6]]);
  }
}

registerPart({
  id: 'briefs',
  slot: 'bottom',
  label: 'Briefs',
  channels: { main: { label: 'Fabric', color: '#3b4a6b' }, band: { label: 'Waistband', color: '#e9e6df' }, ink: INK },
  build(c) {
    const leg = c.t.legL;
    const top = seat(c, 'main', LAYER.under, 0.0);
    // a broad elastic waistband
    band(c, 'band', 'torso', top - 0.022, top + 0.002, LAYER.under, 0.003);
    // cut as trunks: the legs end below the crease where the thigh leaves the body
    const end = leg.m('hip', TRUNK);
    trouserLegs(c, 'main', end, LAYER.under, 0.004);
    c.sides((side) => band(c, 'band', c.tube('leg', side), end - 0.014 / leg.length, end + 0.002 / leg.length, LAYER.under, 0.002));
    // the seams of the front panel, and the seat seam
    const fit = () => LAYER.under;
    for (const s of [1, -1]) strokes(c, 'ink', 'torso', fit, [[top - 0.024, top * 0.34, FRONT + s * 0.34, FRONT + s * 0.1]], { taper: false, width: 0.0015, bow: s * 0.004 });
    strokes(c, 'ink', 'torso', fit, [[top - 0.024, top * 0.3, BACK, BACK]], { taper: false, width: 0.0015 });
    for (const s of [1, -1]) strokes(c, 'ink', 'torso', fit, [[top * 0.62, top * 0.5, FRONT + s * 0.2, FRONT + s * 0.7]], { width: 0.002 });
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt')), ...legCover(c.t.legL.m('hip', TRUNK))],
});

registerPart({
  id: 'shorts',
  slot: 'bottom',
  ...filed('modern wasteland'),
  keeps: { ...FRONT_POCKETS, ...SEAT_POCKETS },
  tags: ['trousers', 'short'],
  label: 'Shorts',
  channels: { main: { label: 'Fabric', color: '#5d7a4f' }, band: { label: 'Waistband, stripes & cuffs', color: '#3f5536' }, ink: INK },
  build(c) {
    const B = LAYER.bottom + 0.001;
    const top = seat(c, 'main', B);
    const leg = c.t.legL;
    const L = leg.length;
    const TL = c.t.torso.length;
    // baggy legs that stand off the thigh and end in a deep turned cuff
    const end = leg.m('knee', -0.12);
    const off: Off = (_k, th, t) => {
      const k = t / end;
      return B + 0.014 * k * k + 0.0035 * smoothstep(0.35, 1, k) * Math.sin(th * 3 + 1.2);
    };
    trouserLegs(c, 'main', end, off, 0.009, 30);
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side);
      const o = outer(sgn);
      // a broad stripe down the outside of each leg, and the cuff
      ridge(c, 'band', tube, leg.m('hip', 0.02), end - 0.03 / L, o, 0.17, off, 0.0016, 30);
      band(c, 'band', tube, end - 0.034 / L, end + 0.002 / L, 0, 0, { offset: (k, th) => off(1, th, end) + 0.001 + 0.0035 * Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.3) });
      strokes(c, 'ink', tube, (th, t) => off(0, th, t) + 0.0012, [[end - 0.036 / L, end - 0.036 / L, o + 0.5, o + TAU - 0.5]], { taper: false, width: 0.0016, n: 14 });
      legLines(c, 'ink', tube, sgn, (th, t) => off(0, th, t), end, { seam: false });
      // the hem swings in a couple of hard folds
      strokes(c, 'ink', tube, (th, t) => off(0, th, t), [
        [end - 0.11 / L, end - 0.045 / L, 90 * DEG - sgn * 0.5, 90 * DEG - sgn * 0.62],
        [end - 0.09 / L, end - 0.045 / L, 270 * DEG + sgn * 0.4, 270 * DEG + sgn * 0.55],
      ], { width: 0.0026 });
    });
    // a deep elastic waistband, gathered, with a drawcord
    band(c, 'band', 'torso', top - 0.044, top + 0.002, B, 0.0042);
    const gathers: Stroke[] = [];
    for (let i = 0; i < 12; i++) {
      const a = (i + 0.5) * (TAU / 12);
      if (Math.abs(a - FRONT) < 0.3) continue;
      gathers.push([top - 0.046, top - 0.046 - (0.016 + 0.01 * (i % 3)) / TL / 1, a, a + 0.03]);
    }
    strokes(c, 'ink', 'torso', B + 0.0005, gathers, { width: 0.002 });
    tailoring(c, 'main', top - 0.012, B, { ink: 'ink' });
    for (const s of [1, -1]) {
      piping(c, 'band', 'torso', (f) => [top - 0.02 - 0.09 * f, FRONT + s * (0.05 + 0.05 * f)], B + 0.0065 + 0.002, (f) => (f > 0.86 ? 0.0052 : 0.0032), 6);
    }
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(c.t.legL.m('knee', -0.14))],
});

registerPart({
  id: 'jeans',
  slot: 'bottom',
  ...filed('modern wasteland'),
  keeps: { ...FRONT_POCKETS, ...SEAT_POCKETS },
  tags: ['trousers'],
  label: 'Jeans',
  channels: {
    main: { label: 'Denim', color: '#3f5f8f', kind: 'denim' },
    belt: { label: 'Belt', color: '#4a3524', kind: 'leather' },
    buckle: { label: 'Buckle', color: '#c9b37a', kind: 'metal' },
    ink: INK,
  },
  build(c) {
    const top = seat(c, 'main', LAYER.bottom);
    const leg = c.t.legL;
    const end = leg.m('ankle', -0.03);
    const L = leg.length;
    const knee = leg.m('knee', 0.01);
    const fold = creases(leg, knee, BACK, 0.004);
    // straight leg with a little room below the thigh, creased behind the knee and stacked at the ankle
    const off: Off = (_k, th, t) => {
      const k = t / end;
      // cloth stacked on the boot: each fold swells and breaks off sharply
      const x = (t * L) / 0.034 + 0.24 * Math.sin(th);
      const stack = 0.0055 * smoothstep(0.84, 0.92, k) * (1 - smoothstep(0.965, 0.99, k)) * Math.pow(x - Math.floor(x), 1.6);
      return LAYER.bottom + 0.001 + 0.003 * smoothstep(0.1, 0.6, k) + fold(th, t) + stack;
    };
    const dense = finer(leg, knee, 26, 0.14);
    const rows = (t: number) => (t > end * 0.82 ? (3.5 * L) / 0.034 : dense(t));
    trouserLegs(c, 'main', end, off, 0.006, rows);
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side);
      ridge(c, 'main', tube, leg.m('hip', 0.03), end, outer(sgn), 0.07, off, 0.0016, rows);
      // stitched hems
      band(c, 'main', tube, leg.m('ankle', -0.05), leg.m('ankle', -0.028), LAYER.bottom + 0.004, 0.0025);
      legLines(c, 'ink', tube, sgn, (th, t) => off(0, th, t), end, { stack: true });
    });
    tailoring(c, 'main', top, LAYER.bottom, { loops: true, ink: 'ink' });
    band(c, 'belt', 'torso', top - 0.03, top - 0.004, LAYER.bottom, 0.003);
    buckle(c, 'buckle', (top - 0.03 + top - 0.004) / 2, LAYER.bottom + 0.001);
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(c.t.legL.m('ankle', -0.03))],
});

/** A small plate on the belt line at the centre front. */
export function buckle(c: Ctx, channel: string, t: number, offset: number, size = 1): void {
  const torso = c.t.torso;
  const p = new Vector3();
  const n = new Vector3();
  torso.surf(t, 90 * DEG, p, n);
  ball(c.m(channel), facing(p.addScaledVector(n, offset), n, [0.02 * size, 0.016 * size, 0.003]), skinAt(torso, t), {
    rows: 5,
    cols: 10,
    // square the sphere off into a plate
    warp: (q) => {
      q.multiplyScalar(1 / Math.max(Math.abs(q.x), Math.abs(q.y), 0.6));
    },
  });
}

registerPart({
  id: 'cargo',
  slot: 'bottom',
  ...filed('modern scifi wasteland'),
  keeps: SEAT_POCKETS,
  tags: ['bulky'],
  label: 'Cargo trousers',
  channels: {
    main: { label: 'Fabric', color: '#77705a' },
    pocket: { label: 'Pockets', color: '#69634f' },
    belt: { label: 'Belt & strap', color: '#2f2c27', kind: 'leather' },
    buckle: { label: 'Buckles', color: '#b9b2a0', kind: 'metal' },
    ink: INK,
  },
  build(c) {
    const leg = c.t.legL;
    // snug at the waist (so shirts still go over it), roomy in the seat
    const top = c.t.torso.m('belt', 0.035);
    const seatOff: Off = (_k, _th, t) => LAYER.bottom + 0.001 + 0.006 * (1 - smoothstep(0.3, 0.62, t / top));
    c.loft('main', 'torso', { from: 0, to: top, lipEnd: 0.006, rows: 60, offset: seatOff });
    tailoring(c, 'main', top, seatOff, { loops: true, front: false, ink: 'ink' });
    const end = leg.m('ankle', -0.035);
    // a working cut: some room through the thigh and calf, gathered in at the ankle, with hard folds behind the knee
    const knee = leg.m('knee', 0.01);
    const fold = creases(leg, knee, BACK, 0.0045);
    const loose = (k: number, th: number, t: number, sgn: number) => {
      const bag = (0.004 + 0.006 * Math.sin(Math.PI * Math.pow(k, 0.8))) * smoothstep(0.0, 0.3, k) - 0.004 * smoothstep(0.86, 1, k);
      return LAYER.bottom + 0.003 + bag * (1 - 0.55 * near(th, outer(-sgn), 1.2)) + (t > 0 ? fold(th, t) : 0);
    };
    trouserLegs(c, 'main', end, loose, 0.006, finer(leg, knee, 26, 0.14));
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side);
      band(c, 'main', tube, leg.m('ankle', -0.075), leg.m('ankle', -0.03), LAYER.bottom + 0.003, 0.005);
      const fit = (th: number, t: number) => loose(t / end, th, t, sgn);
      legLines(c, 'ink', tube, sgn, fit, end, { stack: true });
      // double-layer knee panel
      patch(c, 'pocket', tube, leg.m('knee', -0.065), leg.m('knee', 0.08), 90 * DEG - 0.9, 90 * DEG + 0.9, (_k, th, t) => fit(th, t) + 0.0005, 0.0035, 7);
      // a strap round the right thigh, buckled at the front
      if (sgn < 0) {
        const s0 = leg.m('hip', 0.125);
        const s1 = leg.m('hip', 0.153);
        band(c, 'belt', tube, s0, s1, 0, 0, { offset: (k, th, t) => fit(th, t) + 0.001 + 0.0035 * Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.3) });
        const p = new Vector3();
        const n = new Vector3();
        tube.surf((s0 + s1) / 2, 90 * DEG + 0.5, p, n);
        ball(c.m('buckle'), facing(p.addScaledVector(n, fit(90 * DEG + 0.5, (s0 + s1) / 2) + 0.004), n, [0.015, 0.018, 0.003]), skinAt(tube, (s0 + s1) / 2), { rows: 5, cols: 10, warp: (q) => void q.multiplyScalar(1 / Math.max(Math.abs(q.x), Math.abs(q.y), 0.6)) });
      }
      // bellows pocket with a flap on the outside of each thigh
      const o = outer(sgn);
      const t0 = leg.m('knee', -0.2);
      const t1 = leg.m('knee', -0.06);
      const k0 = (t0 + t1) / 2 / end;
      const base = loose(k0, o, 0, sgn);
      const box = (k: number, th: number, w: number) => Math.pow(Math.max(0, near(th, o, w) * Math.sin(Math.PI * k)), 0.2);
      c.loft('pocket', tube, {
        from: t0,
        to: t1,
        theta: [o - 0.75, o + 0.75],
        steps: 6,
        cols: 8,
        offset: (k, th) => base - 0.004 + 0.016 * box(k, th, 0.75),
      });
      c.loft('pocket', tube, {
        from: t0 - 0.006,
        to: t0 + (t1 - t0) * 0.36,
        theta: [o - 0.8, o + 0.8],
        steps: 4,
        cols: 8,
        offset: (k, th) => base - 0.004 + 0.021 * box(k, th, 0.8),
      });
    });
    band(c, 'belt', 'torso', top - 0.03, top - 0.004, LAYER.bottom + 0.001, 0.003);
    buckle(c, 'buckle', top - 0.017, LAYER.bottom + 0.002);
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(c.t.legL.m('ankle', -0.035))],
});

registerPart({
  id: 'skirt',
  slot: 'bottom',
  ...filed('modern'),
  label: 'Pleated skirt',
  channels: { main: { label: 'Fabric', color: '#8c3f5a' }, band: { label: 'Waistband & straps', color: '#5e2a3d', kind: 'leather' }, buckle: { label: 'Buckles', color: '#c9b37a', kind: 'metal' }, ink: INK },
  build(c) {
    const torso = c.t.torso;
    const L = torso.length;
    underBriefs(c, 'main');
    const top = torso.m('belt', 0.035);
    // under a dress, robe, coat or tunic it lies flat, as a slip
    const slip = c.has('top', 'skirted');
    const shape = { top: torso.sOf(top), hem: c.d.hipY - 0.22, offset: LAYER.bottom, flare: slip ? 0.04 : 0.36, pleats: 14, pleatDepth: slip ? 0.003 : 0.02, sharp: !slip, cols: 56, clear: slip ? 0.006 : undefined };
    skirt(c, 'main', shape);
    band(c, 'band', 'torso', top - 0.034, top + 0.004, LAYER.bottom, 0.004);
    if (slip) return;
    // a kilt: knife pleats all round, a stitched hem, two buckled straps on the hip
    skirt(c, 'ink', { ...shape, range: [0.9, 0.925], extra: 0.0014, lip: 0 });
    skirtLines(c, 'ink', shape, pleatLines(shape), [0.2, 0.88], 0.008);
    const hip = FRONT + 0.85;
    for (const dy of [0.05, 0.085]) {
      const tt = top - dy / L;
      band(c, 'band', 'torso', tt - 0.009 / L, tt + 0.009 / L, 0, 0, { theta: [hip - 0.42, hip + 0.3], cols: 6, offset: (k) => LAYER.bottom + 0.012 + 0.016 * (dy - 0.03) / 0.055 + 0.002 * Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.3) });
      rivets(c, 'buckle', 'torso', tt, [hip - 0.1], LAYER.bottom + 0.016 + 0.016 * (dy - 0.03) / 0.055, 0.007);
    }
  },
  covers: underBriefsCovers,
});

registerPart({
  id: 'longskirt',
  slot: 'bottom',
  ...filed('ancient medieval-modern'),
  label: 'Long skirt',
  channels: { main: { label: 'Fabric', color: '#3d5a6e' }, band: { label: 'Waistband & hem', color: '#d9c7a0' }, buckle: { label: 'Clasp', color: '#c9b37a', kind: 'metal' }, ink: INK },
  build(c) {
    const torso = c.t.torso;
    underBriefs(c, 'main');
    const top = torso.m('belt', 0.035);
    const slip = c.has('top', 'skirted');
    const flare = slip ? slipFlare(c, 0.13, 0.3) : 0.4;
    if (flare === null) return;
    const shape = { top: torso.sOf(top), hem: 0.13, offset: LAYER.bottom, flare, pleats: 7, pleatDepth: slip ? 0.012 : 0.036, sharp: !slip, cols: 56, clear: slip ? 0.006 : undefined, ...OWN_THIGH };
    skirt(c, 'main', shape);
    skirt(c, 'band', { ...shape, range: [0.93, 1], extra: 0.003 });
    band(c, 'band', 'torso', top - 0.04, top + 0.004, LAYER.bottom, 0.0045);
    if (slip) return;
    // a wrap skirt: the bound edge runs down the front from a clasp at the waist
    const wrap = FRONT + 0.34;
    skirt(c, 'band', { ...shape, theta: [wrap - 0.045, wrap + 0.045], range: [0.02, 0.93], extra: 0.0025, lip: 0, cols: 2 });
    skirt(c, 'band', { ...shape, range: [0.885, 0.903], extra: 0.002, lip: 0 });
    skirtLines(c, 'ink', shape, pleatLines(shape), [0.18, 0.86]);
    rivets(c, 'buckle', 'torso', top - 0.018, [wrap], LAYER.bottom + 0.007, 0.011);
  },
  covers: underBriefsCovers,
});

registerPart({
  id: 'plate',
  slot: 'bottom',
  ...filed('medieval renaissance europe'),
  label: 'Plate legs',
  tags: ['bulky', 'armor'],
  channels: {
    main: { label: 'Plate', color: '#9aa3ad', kind: 'metal' },
    under: { label: 'Cloth', color: '#3a3f4a' },
    trim: { label: 'Trim & rivets', color: '#c9a94e', kind: 'metal' },
    strap: { label: 'Straps', color: '#4a3524', kind: 'leather' },
    ink: INK,
  },
  build(c) {
    c.whole();
    const leg = c.t.legL;
    const L = leg.length;
    const top = seat(c, 'under', LAYER.bottom);
    const end = leg.m('ankle', -0.03);
    const knee = leg.m('knee', 0.01);
    const fold = creases(leg, knee, BACK, 0.0035);
    const cloth = (th: number, t: number) => LAYER.bottom + (t > 0 ? fold(th, t) : 0);
    trouserLegs(c, 'under', end, (_k, th, t) => cloth(th, t), 0.006, finer(leg, knee, 26, 0.14));
    band(c, 'strap', 'torso', top - 0.034, top - 0.002, LAYER.bottom, 0.004);
    buckle(c, 'trim', top - 0.018, LAYER.bottom + 0.002);
    const p = new Vector3();
    const n = new Vector3();
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side);
      const inner = outer(-sgn);
      legLines(c, 'ink', tube, sgn, cloth, end, { seam: false });
      // cuisse: flared at the top, ridged down the front, slimmer on the inside of the thigh
      const c0 = leg.m('hip', 0.075);
      const c1 = leg.m('knee', -0.055);
      const cuisse = (k: number, th: number) => (LAYER.bottom + 0.01 + 0.012 * (1 - k) * (1 - k)) * (1 - 0.45 * near(th, inner, 1.3)) + 0.006 * Math.pow(near(th, 90 * DEG, 0.45), 1.6);
      c.loft('main', tube, { from: c0, to: c1, rows: 30, cols: 32, lipStart: 0.008, lipEnd: 0.008, offset: (k, th) => cuisse(k, th) });
      // it only wraps the front and outside: straps close it behind
      band(c, 'trim', tube, c0, c0 + 0.014 / L, 0, 0, { offset: (k, th) => cuisse(0.03, th) + 0.0008 + 0.002 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
      band(c, 'trim', tube, c1 - 0.014 / L, c1, 0, 0, { offset: (k, th) => cuisse(0.97, th) + 0.0008 + 0.002 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
      for (const f of [0.3, 0.68]) {
        const tt = c0 + (c1 - c0) * f;
        band(c, 'strap', tube, tt - 0.009 / L, tt + 0.009 / L, 0, 0, { theta: [200 * DEG, 340 * DEG], cols: 6, offset: (k, th) => cuisse(f, th) + 0.0012 + 0.0018 * Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.3) });
        rivets(c, 'trim', tube, tt, [outer(sgn) - sgn * 0.5], cuisse(f, outer(sgn)) + 0.002, 0.0045);
      }
      // greave with a sharp ridge down the shin, flared over the knee and the ankle
      const g0 = leg.m('knee', 0.05);
      const g1 = leg.m('ankle', -0.04);
      const greave = (k: number, th: number) => LAYER.boot + 0.005 + 0.008 * Math.pow(near(th, 90 * DEG, 0.5), 1.6) + 0.006 * Math.pow(1 - k, 3) + 0.004 * Math.pow(k, 4);
      c.loft('main', tube, { from: g0, to: g1, rows: 30, cols: 32, lipStart: 0.008, lipEnd: 0.008, offset: (k, th) => greave(k, th) });
      band(c, 'trim', tube, g0, g0 + 0.014 / L, 0, 0, { offset: (k, th) => greave(0.03, th) + 0.0008 + 0.002 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
      band(c, 'trim', tube, g1 - 0.03 / L, g1, 0, 0, { offset: (k, th) => greave(0.95, th) + 0.0008 + 0.003 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
      const gm = (g0 + g1) / 2;
      band(c, 'strap', tube, gm - 0.009 / L, gm + 0.009 / L, 0, 0, { theta: [200 * DEG, 340 * DEG], cols: 6, offset: (k, th) => greave(0.5, th) + 0.0012 + 0.0018 * Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.3) });
      // poleyn: a pointed cop over the kneecap that stays put as the knee bends, a lame above and below, a wing on the outside
      const kt = leg.m('knee');
      const ks = skinAt(tube, kt);
      tube.surf(kt, 90 * DEG, p, n);
      const r = 0.052 * Math.pow(c.rig.params.legs, 0.6);
      for (const dy of [0.04, -0.04]) ball(c.m('main'), facing(p.clone().addScaledVector(n, -0.016).add(new Vector3(0, dy, 0)), n, [r * 0.95, r * 0.6, r * 0.6]), ks, { rows: 5, cols: 10 });
      ball(c.m('main'), facing(p.clone().addScaledVector(n, -0.012), n, [r, r * 1.05, r * 0.72]), ks, { rows: 7, cols: 12, warp: (q) => void (q.z += 0.4 * Math.max(0, q.z) * Math.max(0, 1 - 2.2 * hyp(q.x, q.y))) });
      ball(c.m('trim'), facing(p.clone().addScaledVector(n, r * 0.66), n, [r * 0.2, r * 0.2, r * 0.16]), ks, { rows: 4, cols: 8 });
      tube.surf(kt, outer(sgn), p, n);
      ball(c.m('main'), facing(p.clone().addScaledVector(n, 0.012), n, [r * 0.7, r * 0.95, r * 0.16]), ks, { rows: 5, cols: 10 });
      ball(c.m('trim'), facing(p.clone().addScaledVector(n, 0.021), n, [r * 0.14, r * 0.14, r * 0.1]), ks, { rows: 3, cols: 6 });
    });
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(c.t.legL.m('ankle', -0.03))],
});
