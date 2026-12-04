import { DEG, smoothstep, TAU } from '../core/math';
import { ball, facing } from '../core/prims';
import { Vector3 } from 'three';
import { Ctx, registerPart } from './types';
import { BACK, band, creases, finer, FRONT, LAYER, legCover, near, patch, piping, ridge, seat, seatCover, skinAt, skirt, trouserLegs, underBriefs, underBriefsCovers } from './util';

/** Leg-tube angle of the outer side of a leg (sgn +1 = left leg). */
const outer = (sgn: number) => (sgn > 0 ? 0 : 180 * DEG);

type Off = (k: number, theta: number, t: number) => number;

/** What makes trousers read as trousers: a fly, belt loops, hip and seat pockets. */
function tailoring(c: Ctx, channel: string, top: number, base: number | Off, o: { loops?: boolean; back?: boolean; front?: boolean } = {}): void {
  const off: Off = typeof base === 'function' ? base : () => base;
  ridge(c, channel, 'torso', top * 0.4, top - 0.03, FRONT + 0.03, 0.07, off, 0.0018, 40);
  if (o.loops) for (const a of [FRONT - 0.5, FRONT + 0.5, -0.3, Math.PI + 0.3, BACK]) patch(c, channel, 'torso', top - 0.036, top + 0.001, a - 0.045, a + 0.045, LAYER.bottom + 0.003, 0.0015, 3);
  for (const s of [1, -1]) {
    // curved hip pocket openings and patch pockets on the seat
    if (o.front !== false) piping(c, channel, 'torso', (f) => [top - 0.034 - 0.085 * f * f, FRONT + s * (0.55 + 0.8 * Math.sin((f * Math.PI) / 2))], (th, t) => off(0, th, t) + 0.0005, 0.003);
    if (o.back !== false) patch(c, channel, 'torso', top * 0.5, top * 0.8, BACK + s * 0.52 - 0.3, BACK + s * 0.52 + 0.3, off, 0.0022);
  }
}

registerPart({
  id: 'briefs',
  slot: 'bottom',
  label: 'Briefs',
  channels: { main: { label: 'Fabric', color: '#3b4a6b' }, band: { label: 'Waistband', color: '#e9e6df' } },
  build(c) {
    const top = seat(c, 'main', LAYER.under, 0.0);
    band(c, 'band', 'torso', top - 0.012, top + 0.002, LAYER.under, 0.003);
    trouserLegs(c, 'main', c.t.legL.m('hip', 0.045), LAYER.under, 0.004);
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt')), ...legCover(c.t.legL.m('hip', 0.045))],
});

registerPart({
  id: 'shorts',
  slot: 'bottom',
  label: 'Shorts',
  channels: { main: { label: 'Fabric', color: '#5d7a4f' }, band: { label: 'Waistband', color: '#3f5536' } },
  build(c) {
    const top = seat(c, 'main', LAYER.bottom + 0.001);
    const leg = c.t.legL;
    // loose, slightly flared legs ending mid-thigh
    const end = leg.m('knee', -0.13);
    const off: Off = (_k, _th, t) => LAYER.bottom + 0.001 + 0.017 * (t / end) * (t / end);
    trouserLegs(c, 'main', end, off, 0.007);
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side);
      ridge(c, 'main', tube, leg.m('hip', 0.03), end, outer(sgn), 0.07, off, 0.0016);
      band(c, 'main', tube, end - 0.022 / leg.length, end + 0.001, LAYER.bottom + 0.017, 0.002);
    });
    band(c, 'band', 'torso', top - 0.028, top + 0.002, LAYER.bottom + 0.001, 0.003);
    tailoring(c, 'main', top, LAYER.bottom + 0.001);
    // drawcord ends
    for (const s of [1, -1]) piping(c, 'band', 'torso', (f) => [top - 0.014 - 0.075 * f, FRONT + s * (0.05 + 0.03 * f)], LAYER.bottom + 0.004, 0.0028, 5);
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(c.t.legL.m('knee', -0.15))],
});

registerPart({
  id: 'jeans',
  slot: 'bottom',
  label: 'Jeans',
  channels: {
    main: { label: 'Denim', color: '#3f5f8f', kind: 'denim' },
    belt: { label: 'Belt', color: '#4a3524', kind: 'leather' },
    buckle: { label: 'Buckle', color: '#c9b37a', kind: 'metal' },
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
      const stack = 0.004 * smoothstep(0.84, 0.92, k) * (1 - smoothstep(0.965, 0.99, k)) * (0.5 + 0.5 * Math.cos(((t * L) / 0.034) * TAU + 1.5 * Math.sin(th)));
      return LAYER.bottom + 0.001 + 0.006 * smoothstep(0.1, 0.6, k) + fold(th, t) + stack;
    };
    const dense = finer(leg, knee, 26, 0.14);
    const rows = (t: number) => (t > end * 0.82 ? (3.5 * L) / 0.034 : dense(t));
    trouserLegs(c, 'main', end, off, 0.006, rows);
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side);
      ridge(c, 'main', tube, leg.m('hip', 0.03), end, outer(sgn), 0.07, off, 0.0016, rows);
      // stitched hems
      band(c, 'main', tube, leg.m('ankle', -0.05), leg.m('ankle', -0.028), LAYER.bottom + 0.007, 0.0025);
    });
    tailoring(c, 'main', top, LAYER.bottom, { loops: true });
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
  label: 'Cargo trousers',
  channels: {
    main: { label: 'Fabric', color: '#77705a' },
    pocket: { label: 'Pockets', color: '#69634f' },
    belt: { label: 'Belt', color: '#2f2c27', kind: 'leather' },
  },
  build(c) {
    const leg = c.t.legL;
    // snug at the waist (so shirts still go over it), roomy in the seat
    const top = c.t.torso.m('belt', 0.035);
    const seatOff: Off = (_k, _th, t) => LAYER.bottom + 0.001 + 0.006 * (1 - smoothstep(0.3, 0.62, t / top));
    c.loft('main', 'torso', { from: 0, to: top, lipEnd: 0.006, rows: 60, offset: seatOff });
    tailoring(c, 'main', top, seatOff, { loops: true, front: false });
    const end = leg.m('ankle', -0.035);
    // baggy through the thigh and calf, gathered in at the ankle; slimmer on the inside so the legs don't merge
    const loose = (k: number, th: number, _t: number, sgn: number) => {
      const bag = (0.012 + 0.012 * Math.sin(Math.PI * Math.pow(k, 0.8))) * smoothstep(0.0, 0.3, k) - 0.008 * smoothstep(0.86, 1, k);
      return LAYER.bottom + 0.004 + bag * (1 - 0.55 * near(th, outer(-sgn), 1.2));
    };
    trouserLegs(c, 'main', end, loose, 0.006);
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side);
      band(c, 'main', tube, leg.m('ankle', -0.075), leg.m('ankle', -0.03), LAYER.bottom + 0.006, 0.006);
      // bellows pocket with a flap on the outside of each thigh
      const o = outer(sgn);
      const t0 = leg.m('knee', -0.2);
      const t1 = leg.m('knee', -0.06);
      const k0 = (t0 + t1) / 2 / end;
      const base = loose(k0, o, 0, sgn);
      c.loft('pocket', tube, {
        from: t0,
        to: t1,
        theta: [o - 0.75, o + 0.75],
        steps: 6,
        cols: 8,
        offset: (k, th) => base - 0.004 + 0.02 * Math.pow(near(th, o, 0.75), 0.35) * Math.pow(Math.sin(Math.PI * k), 0.3),
      });
      c.loft('pocket', tube, {
        from: t0 - 0.006,
        to: t0 + (t1 - t0) * 0.36,
        theta: [o - 0.8, o + 0.8],
        steps: 4,
        cols: 8,
        offset: (k, th) => base - 0.004 + 0.027 * Math.pow(near(th, o, 0.8), 0.35) * Math.pow(Math.sin(Math.PI * k), 0.3),
      });
    });
    band(c, 'belt', 'torso', top - 0.03, top - 0.004, LAYER.bottom + 0.001, 0.003);
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(c.t.legL.m('ankle', -0.035))],
});

registerPart({
  id: 'skirt',
  slot: 'bottom',
  label: 'Pleated skirt',
  channels: { main: { label: 'Fabric', color: '#8c3f5a' }, band: { label: 'Waistband', color: '#5e2a3d' } },
  build(c) {
    const torso = c.t.torso;
    underBriefs(c, 'main');
    const top = torso.m('belt', 0.035);
    // under a dress, robe, coat or tunic it lies flat, as a slip
    const slip = c.has('top', 'skirted');
    skirt(c, 'main', { top: torso.sOf(top), hem: c.d.hipY - 0.22, offset: LAYER.bottom, flare: slip ? 0.04 : 0.42, pleats: 14, pleatDepth: slip ? 0.003 : 0.022, clear: slip ? 0.006 : undefined });
    band(c, 'band', 'torso', top - 0.03, top + 0.004, LAYER.bottom, 0.003);
  },
  covers: underBriefsCovers,
});

registerPart({
  id: 'longskirt',
  slot: 'bottom',
  label: 'Long skirt',
  channels: { main: { label: 'Fabric', color: '#3d5a6e' }, band: { label: 'Waistband & hem', color: '#d9c7a0' } },
  build(c) {
    const torso = c.t.torso;
    underBriefs(c, 'main');
    const top = torso.m('belt', 0.035);
    const slip = c.has('top', 'skirted');
    const shape = { top: torso.sOf(top), hem: 0.13, offset: LAYER.bottom, flare: slip ? 0.3 : 0.5, pleats: 7, pleatDepth: slip ? 0.012 : 0.03, cols: 42, clear: slip ? 0.006 : undefined };
    skirt(c, 'main', shape);
    skirt(c, 'band', { ...shape, range: [0.93, 1], extra: 0.003 });
    band(c, 'band', 'torso', top - 0.03, top + 0.004, LAYER.bottom, 0.003);
  },
  covers: underBriefsCovers,
});

registerPart({
  id: 'plate',
  slot: 'bottom',
  label: 'Plate legs',
  channels: {
    main: { label: 'Plate', color: '#9aa3ad', kind: 'metal' },
    under: { label: 'Cloth', color: '#3a3f4a' },
    trim: { label: 'Trim', color: '#c9a94e', kind: 'metal' },
  },
  build(c) {
    const leg = c.t.legL;
    const top = seat(c, 'under', LAYER.bottom);
    trouserLegs(c, 'under', leg.m('ankle', -0.03), LAYER.bottom);
    band(c, 'trim', 'torso', top - 0.034, top - 0.002, LAYER.bottom, 0.004);
    const p = new Vector3();
    const n = new Vector3();
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side);
      const inner = outer(-sgn);
      // cuisse: flared at the top, slimmer on the inside of the thigh
      c.loft('main', tube, {
        from: leg.m('hip', 0.075),
        to: leg.m('knee', -0.055),
        rows: 30,
        lipStart: 0.008,
        lipEnd: 0.008,
        offset: (k, th) => (LAYER.bottom + 0.011 + 0.012 * (1 - k) * (1 - k)) * (1 - 0.45 * near(th, inner, 1.3)) + 0.004 * near(th, 90 * DEG, 0.5),
      });
      // greave with a ridge down the shin
      c.loft('main', tube, {
        from: leg.m('knee', 0.05),
        to: leg.m('ankle', -0.04),
        rows: 30,
        lipStart: 0.008,
        lipEnd: 0.008,
        offset: (k, th) => LAYER.boot + 0.006 + 0.006 * near(th, 90 * DEG, 0.6) + 0.005 * Math.pow(1 - k, 3),
      });
      band(c, 'trim', tube, leg.m('ankle', -0.07), leg.m('ankle', -0.04), LAYER.boot + 0.006, 0.004);
      // knee cop: a dome over the kneecap that stays put as the knee bends
      const kt = leg.m('knee');
      tube.surf(kt, 90 * DEG, p, n);
      const r = 0.052 * Math.pow(c.rig.params.legs, 0.6);
      ball(c.m('main'), facing(p.clone().addScaledVector(n, -0.012), n, [r, r * 1.15, r * 0.72]), skinAt(tube, kt), { rows: 7, cols: 12 });
      ball(c.m('trim'), facing(p.clone().addScaledVector(n, r * 0.58), n, [r * 0.3, r * 0.3, r * 0.2]), skinAt(tube, kt), { rows: 4, cols: 8 });
    });
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(c.t.legL.m('ankle', -0.03))],
});
