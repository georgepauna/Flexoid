import { Vector3 } from 'three';
import { sweep } from '../core/builder';
import { clamp, DEG, lerp, noise1, smoothstep, spow, TAU } from '../core/math';
import { ball, facing } from '../core/prims';
import { makeRing } from '../core/tube';
import { BONE_COUNT, BoneName } from '../core/bones';
import { Cover, Ctx, registerPart, Side } from './types';
import { band, FRONT, LAYER } from './util';

type Toe = 'round' | 'point' | 'curl' | 'bulb';

interface BootSpec {
  /** Gap between the foot and the upper. */
  off: number;
  /** Shaft height above the ankle joint (reference metres). */
  top: number;
  /** Extra shaft height by angle around the leg (V-cuts, zigzags). */
  topFn?: (theta: number) => number;
  /** Shaft gap from the leg; k runs from the top (0) down to the foot (1). */
  shaftOff?: number | ((k: number, theta: number) => number);
  sole: number;
  /** How far the sole sticks out past the upper. */
  margin: number;
  heel?: number;
  arch?: number;
  toe: Toe;
}

/** Boot legs sit just outside trouser hems so slim trousers tuck in cleanly. */
const SHAFT = LAYER.boot + 0.006;

const _p = new Vector3();
const _n = new Vector3();

/** Reshape the front of a shoe. Works on finished positions, so uppers and soles agree. */
function toeWarp(c: Ctx, sgn: number, kind: Toe): (p: Vector3) => void {
  const foot = c.t.footL;
  const cx = c.d.hipX * sgn;
  const z0 = c.d.toesZ * 0.6;
  const z1 = foot.s1;
  const len = foot.length;
  return (p) => {
    if (kind === 'round') return;
    const f = smoothstep(z0, z1, p.z);
    if (kind === 'bulb') {
      p.x = cx + (p.x - cx) * (1 + 0.1 * f);
      p.y *= 1 + 0.22 * f;
    } else if (kind === 'point') {
      p.x = cx + (p.x - cx) * (1 - 0.5 * f);
      p.z += 0.14 * len * f * f;
      p.y *= 1 - 0.12 * f;
    } else {
      // curl: stretch the tip forward, then roll it up and back
      const g = clamp((p.z - z0) / (z1 - z0), 0, 1);
      p.x = cx + (p.x - cx) * (1 - 0.55 * g);
      const a = g * g * 150 * DEG;
      const reach = 0.17 * len * g;
      p.z += reach * Math.cos(a * 0.75) - 0.02 * len * g * g * g;
      p.y = p.y * (1 - 0.35 * g) + 0.2 * len * (1 - Math.cos(a)) * 0.5 + 0.1 * len * g * g * g;
    }
  };
}

/** Sole thickness at a point along the foot: a block heel steps up behind the arch. */
function soleHeight(c: Ctx, s: BootSpec, z: number): number {
  const edge = 0.3 * c.d.toesZ;
  return s.sole + (s.heel ?? 0) * (1 - smoothstep(edge - 0.008, edge + 0.008, z));
}

/** The shoe upper: a shell of the whole foot that sits down into the sole. */
function upper(c: Ctx, channel: string, side: Side, sgn: number, s: BootSpec, extra = 0): void {
  const warp = toeWarp(c, sgn, s.toe);
  c.loft(channel, c.tube('foot', side), {
    from: 0,
    to: 1,
    offset: s.off + extra,
    rows: 24,
    cols: 16,
    warp: (p) => {
      const floor = soleHeight(c, s, p.z) * 0.6;
      if (p.y < floor) p.y = floor;
      warp(p);
    },
  });
}

/** A slab under the foot following its outline, from the floor up to the sole height. */
function sole(c: Ctx, channel: string, side: Side, sgn: number, s: BootSpec): void {
  const foot = c.tube('foot', side);
  const ring = makeRing();
  const warp = toeWarp(c, sgn, s.toe);
  const zc = (foot.s0 + foot.s1) / 2;
  const grow = 1 + (2 * (s.margin + s.off)) / foot.length;
  const archZ = c.d.toesZ * 0.42;
  c.loft(channel, foot, {
    from: 0,
    to: 1,
    rows: 24,
    cols: 18,
    warp: (p, _k, theta, t) => {
      foot.ring(t, ring);
      const end = Math.sqrt(Math.max(0, Math.sin(Math.PI * clamp(t, 0, 1))));
      const cs = Math.cos(theta);
      const sn = Math.sin(theta);
      const w = (cs >= 0 ? ring.r[0] : ring.r[1]) + (s.off + s.margin) * end;
      p.x = ring.c.x + w * spow(cs, 0.4);
      p.z = zc + (ring.s - zc) * grow;
      const zz = zc + (ring.s - zc) * grow;
      const h = soleHeight(c, s, zz);
      // the arch lifts clear of the floor between heel and ball, but never thinner than 4 mm
      const lift = Math.min(s.arch ?? 0, h - 0.004) * smoothstep(archZ - 0.02, archZ - 0.004, zz) * (1 - smoothstep(archZ + 0.03, archZ + 0.06, zz));
      const mid = (h + lift) / 2;
      p.y = mid + (h - mid) * spow(sn, 0.4) * end;
      warp(p);
    },
  });
}

/** The welt: a stitched strip where the upper meets the sole, running round the whole shoe. */
function welt(c: Ctx, channel: string, side: Side, sgn: number, s: BootSpec): void {
  const foot = c.tube('foot', side);
  const ring = makeRing();
  const warp = toeWarp(c, sgn, s.toe);
  const zc = (foot.s0 + foot.s1) / 2;
  const grow = 1 + (2 * (s.margin + s.off)) / foot.length;
  const pts: Vector3[] = [];
  const N = 16;
  for (let i = 0; i < 2 * N; i++) {
    const left = i < N;
    const t = lerp(0.035, 0.965, left ? (i + 0.5) / N : 1 - (i - N + 0.5) / N);
    foot.ring(t, ring);
    const end = Math.sqrt(Math.sin(Math.PI * t));
    const w = (left ? ring.r[0] : ring.r[1]) + (s.off + s.margin * 0.5) * end;
    const z = zc + (ring.s - zc) * grow;
    const p = new Vector3(ring.c.x + (left ? w : -w), soleHeight(c, s, z) + 0.0015, z);
    warp(p);
    pts.push(p);
  }
  const skin = new Float32Array(BONE_COUNT);
  sweep(c.m(channel), pts, 0.0036, (p) => foot.skin(clamp(foot.tOf(p.z), 0, 1), skin), { closed: true, cols: 5 });
}

/** The boot leg, from its top edge down into the shoe. */
function shaft(c: Ctx, channel: string, side: Side, s: BootSpec, extra = 0): void {
  const leg = c.tube('leg', side);
  const off = s.shaftOff ?? SHAFT;
  const offset = typeof off === 'function' ? (k: number, th: number) => off(k, th) + extra : off + extra;
  const fn = s.topFn;
  c.loft(channel, leg, {
    from: fn ? (th) => leg.m('ankle', -s.top - fn(th)) : leg.m('ankle', -s.top),
    to: 1,
    offset,
    lipStart: 0.007,
    rows: fn ? Math.round(8 + s.top * 40) : 28,
  });
}

function bootCovers(c: Ctx, s: BootSpec): Cover[] {
  const from = c.t.legL.m('ankle', -s.top + 0.025);
  return [
    { tube: 'footL', from: 0, to: 1 },
    { tube: 'footR', from: 0, to: 1 },
    { tube: 'legL', from, to: 1 },
    { tube: 'legR', from, to: 1 },
  ];
}

/** Criss-cross laces over a stretch of a tube. */
function laces(c: Ctx, channel: string, side: Side, tubeName: 'foot' | 'leg', bone: BoneName, t0: number, t1: number, count: number, centre: number, half: number, off: number): void {
  const tube = c.tube(tubeName, side);
  const step = (t1 - t0) / count;
  for (let i = 0; i < count; i++) {
    for (const dir of [1, -1]) {
      const pts: Vector3[] = [];
      for (let j = 0; j <= 4; j++) {
        const u = j / 4;
        tube.surf(t0 + step * (i + 0.5 + dir * (u - 0.5) * 0.9), centre + (u - 0.5) * 2 * half, _p, _n);
        pts.push(_p.clone().addScaledVector(_n, off));
      }
      sweep(c.m(channel), pts, 0.0032, c.rigid(bone), { caps: true, cols: 5 });
    }
  }
}

const sideBone = (side: Side, n: string) => ((side === 'L' ? 'Left' : 'Right') + n) as BoneName;

// ---------------------------------------------------------------------------

const SNEAKERS: BootSpec = { off: 0.012, top: 0.035, sole: 0.03, margin: 0.005, toe: 'bulb', shaftOff: (k) => SHAFT - 0.003 + 0.004 * (1 - k) };
registerPart({
  id: 'sneakers',
  slot: 'boots',
  label: 'Sneakers',
  channels: {
    main: { label: 'Upper', color: '#e8e4dc' },
    sole: { label: 'Sole', color: '#f6f4ef', kind: 'rubber' },
    accent: { label: 'Toe & heel', color: '#d9534a', kind: 'plastic' },
    laces: { label: 'Laces', color: '#3a3f4a' },
  },
  build(c) {
    c.sides((side, sgn) => {
      const foot = c.tube('foot', side);
      upper(c, 'main', side, sgn, SNEAKERS);
      sole(c, 'sole', side, sgn, SNEAKERS);
      shaft(c, 'main', side, SNEAKERS);
      // rubber toe cap and heel counter
      const floor = (p: Vector3) => {
        if (p.y < SNEAKERS.sole * 0.5) p.y = SNEAKERS.sole * 0.5;
      };
      const tw = toeWarp(c, sgn, 'bulb');
      c.loft('accent', foot, { from: foot.m('ball', 0.022), to: 1, offset: SNEAKERS.off + 0.004, rows: 30, cols: 16, warp: (p) => (floor(p), tw(p)) });
      c.loft('accent', foot, { from: 0, to: foot.m('ankle', -0.022), offset: SNEAKERS.off + 0.004, rows: 30, cols: 16, warp: floor });
      laces(c, 'laces', side, 'foot', sideBone(side, 'Foot'), foot.m('ankle', 0.035), foot.m('ball', -0.012), 3, 90 * DEG, 0.5, SNEAKERS.off + 0.002);
    });
  },
  covers: (c) => bootCovers(c, SNEAKERS),
});

const ANKLE: BootSpec = { off: 0.012, top: 0.085, sole: 0.014, margin: 0.003, heel: 0.014, arch: 0.01, toe: 'round', shaftOff: (k) => SHAFT + 0.003 * (1 - k) };
registerPart({
  id: 'ankle',
  slot: 'boots',
  label: 'Ankle boots',
  channels: { main: { label: 'Leather', color: '#5a3d2b', kind: 'leather' }, sole: { label: 'Sole', color: '#2a2320', kind: 'leather' }, welt: { label: 'Welt', color: '#c9a877', kind: 'leather' } },
  build(c) {
    c.sides((side, sgn) => {
      upper(c, 'main', side, sgn, ANKLE);
      sole(c, 'sole', side, sgn, ANKLE);
      welt(c, 'welt', side, sgn, ANKLE);
      shaft(c, 'main', side, ANKLE);
    });
  },
  covers: (c) => bootCovers(c, ANKLE),
});

const tallTop = (c: Ctx) => c.d.legL - 0.075;
const tallSpec = (c: Ctx): BootSpec => ({ off: 0.012, top: tallTop(c), sole: 0.014, margin: 0.003, heel: 0.016, arch: 0.01, toe: 'round', shaftOff: (k) => SHAFT + 0.004 * (1 - k) });
registerPart({
  id: 'tall',
  slot: 'boots',
  label: 'Tall boots',
  channels: { main: { label: 'Leather', color: '#4a3324', kind: 'leather' }, cuff: { label: 'Cuff', color: '#7a5636', kind: 'leather' }, sole: { label: 'Sole', color: '#231d1a', kind: 'leather' }, welt: { label: 'Welt', color: '#c9a877', kind: 'leather' } },
  build(c) {
    const s = tallSpec(c);
    c.sides((side, sgn) => {
      const leg = c.tube('leg', side);
      upper(c, 'main', side, sgn, s);
      sole(c, 'sole', side, sgn, s);
      welt(c, 'welt', side, sgn, s);
      shaft(c, 'main', side, s);
      // folded-over cuff
      const t0 = leg.m('ankle', -s.top - 0.006);
      c.loft('cuff', leg, {
        from: t0,
        to: leg.m('ankle', -s.top + 0.075),
        steps: 6,
        offset: (k) => SHAFT + 0.01 + 0.012 * Math.sin(Math.PI * Math.min(1, k * 1.15)) ,
        lipStart: 0.008,
        lipEnd: 0.012,
      });
    });
  },
  covers: (c) => bootCovers(c, tallSpec(c)),
});

const combatSpec = (c: Ctx): BootSpec => ({ off: 0.014, top: Math.min(0.2, c.d.legL * 0.5), sole: 0.03, margin: 0.007, heel: 0.01, arch: 0.014, toe: 'bulb', shaftOff: (k) => SHAFT + 0.003 + 0.004 * (1 - k) });
registerPart({
  id: 'combat',
  slot: 'boots',
  label: 'Combat boots',
  channels: {
    main: { label: 'Leather', color: '#2e2f33', kind: 'leather' },
    sole: { label: 'Sole', color: '#17171a', kind: 'rubber' },
    cap: { label: 'Toe cap', color: '#1d1e21', kind: 'leather' },
    laces: { label: 'Laces', color: '#b8a36a' },
    welt: { label: 'Welt', color: '#8a7a4a', kind: 'leather' },
  },
  build(c) {
    const s = combatSpec(c);
    c.sides((side, sgn) => {
      const foot = c.tube('foot', side);
      const leg = c.tube('leg', side);
      upper(c, 'main', side, sgn, s);
      sole(c, 'sole', side, sgn, s);
      welt(c, 'welt', side, sgn, s);
      shaft(c, 'main', side, s);
      const tw = toeWarp(c, sgn, 'bulb');
      c.loft('cap', foot, {
        from: foot.m('ball', 0.012),
        to: 1,
        offset: s.off + 0.005,
        rows: 30,
        cols: 16,
        warp: (p) => {
          if (p.y < s.sole * 0.5) p.y = s.sole * 0.5;
          tw(p);
        },
      });
      band(c, 'main', leg, leg.m('ankle', -s.top - 0.004), leg.m('ankle', -s.top + 0.028), SHAFT + 0.006, 0.006);
      laces(c, 'laces', side, 'foot', sideBone(side, 'Foot'), foot.m('ankle', 0.04), foot.m('ball', -0.01), 2, 90 * DEG, 0.45, s.off + 0.002);
      laces(c, 'laces', side, 'leg', sideBone(side, 'LowerLeg'), leg.m('ankle', -s.top + 0.035), leg.m('ankle', -0.055), 4, FRONT, 0.42, SHAFT + 0.006);
    });
  },
  covers: (c) => bootCovers(c, combatSpec(c)),
});

const cowboySpec = (c: Ctx): BootSpec => ({
  off: 0.011,
  top: Math.min(0.23, c.d.legL * 0.56),
  // scalloped top: high at the sides, dipping front and back
  topFn: (th) => 0.045 * Math.abs(Math.cos(th)) ** 1.5 - 0.02,
  sole: 0.012,
  margin: 0.002,
  heel: 0.034,
  arch: 0.01,
  toe: 'point',
  shaftOff: (k) => SHAFT + 0.012 * (1 - k) * (1 - k),
});
registerPart({
  id: 'cowboy',
  slot: 'boots',
  label: 'Cowboy boots',
  channels: { main: { label: 'Leather', color: '#8a5a33', kind: 'leather' }, sole: { label: 'Sole & heel', color: '#3a2619', kind: 'leather' }, trim: { label: 'Stitching', color: '#e3c58a' }, welt: { label: 'Welt', color: '#5a3a22', kind: 'leather' } },
  build(c) {
    const s = cowboySpec(c);
    c.sides((side, sgn) => {
      const leg = c.tube('leg', side);
      upper(c, 'main', side, sgn, s);
      sole(c, 'sole', side, sgn, s);
      welt(c, 'welt', side, sgn, s);
      shaft(c, 'main', side, s);
      // decorative stitched arcs on the shaft, front and back
      for (const centre of [FRONT, 270 * DEG]) {
        for (const lvl of [0.55, 0.78]) {
          const pts: Vector3[] = [];
          for (let j = 0; j <= 8; j++) {
            const u = j / 8 - 0.5;
            leg.surf(leg.m('ankle', -s.top * (lvl - 0.22 * (1 - 4 * u * u))), centre + u * 1.5, _p, _n);
            const k = lvl - 0.22 * (1 - 4 * u * u);
            pts.push(_p.clone().addScaledVector(_n, SHAFT + 0.012 * k * k + 0.003));
          }
          sweep(c.m('trim'), pts, 0.0028, c.rigid(sideBone(side, 'LowerLeg')), { caps: true, cols: 5 });
        }
      }
    });
  },
  covers: (c) => bootCovers(c, { ...cowboySpec(c), top: cowboySpec(c).top - 0.03 }),
});

const SANDALS: BootSpec = { off: 0.004, top: 0, sole: 0.016, margin: 0.004, toe: 'round' };
registerPart({
  id: 'sandals',
  slot: 'boots',
  label: 'Sandals',
  channels: { main: { label: 'Straps', color: '#7a4f2e', kind: 'leather' }, sole: { label: 'Sole', color: '#c8a877', kind: 'leather' }, buckle: { label: 'Buckle', color: '#c9b37a', kind: 'metal' } },
  build(c) {
    c.sides((side, sgn) => {
      const foot = c.tube('foot', side);
      const leg = c.tube('leg', side);
      sole(c, 'sole', side, sgn, SANDALS);
      const floor = (p: Vector3) => {
        if (p.y < SANDALS.sole * 0.6) p.y = SANDALS.sole * 0.6;
      };
      const strap = (t0: number, t1: number) => band(c, 'main', foot, t0, t1, 0.003, 0.0035, { warp: floor, cols: 16 });
      strap(foot.m('ball', -0.012), foot.m('ball', 0.012));
      strap(foot.m('arch', -0.006), foot.m('arch', 0.02));
      // ankle strap and heel strap
      band(c, 'main', leg, leg.m('ankle', -0.03), leg.m('ankle', -0.008), 0.003, 0.0035);
      leg.surf(leg.m('ankle', -0.019), (sgn > 0 ? 0 : 180) * DEG, _p, _n);
      ball(c.m('buckle'), facing(_p.clone().addScaledVector(_n, 0.007), _n, [0.008, 0.008, 0.003]), c.rigid(sideBone(side, 'LowerLeg')), { rows: 5, cols: 8 });
      // thong between the straps along the top of the foot
      const pts: Vector3[] = [];
      for (let j = 0; j <= 5; j++) {
        foot.surf(foot.m('arch', 0.007) + (foot.m('ball') - foot.m('arch', 0.007)) * (j / 5), 90 * DEG, _p, _n);
        pts.push(_p.clone().addScaledVector(_n, 0.005));
      }
      sweep(c.m('main'), pts, 0.0045, c.rigid(sideBone(side, 'Foot')), { caps: true, cols: 6 });
    });
  },
});

const plateTop = (c: Ctx) => c.d.legL - 0.05;
const plateSpec = (c: Ctx): BootSpec => ({
  off: 0.016,
  top: plateTop(c),
  sole: 0.014,
  margin: 0.003,
  toe: 'point',
  // overlapping lames down the shin
  shaftOff: (k) => LAYER.armor - 0.006 + 0.006 * (1 - ((k * 5) % 1)) * smoothstep(0.02, 0.1, k) * (1 - smoothstep(0.8, 0.95, k)),
});
registerPart({
  id: 'plate',
  slot: 'boots',
  label: 'Plate greaves',
  channels: { main: { label: 'Plate', color: '#aab2bd', kind: 'metal' }, trim: { label: 'Trim', color: '#c9a04a', kind: 'metal' }, sole: { label: 'Sole', color: '#3a3d44', kind: 'metal' } },
  build(c) {
    const s = plateSpec(c);
    c.sides((side, sgn) => {
      const foot = c.tube('foot', side);
      const leg = c.tube('leg', side);
      // segmented sabaton
      const tw = toeWarp(c, sgn, 'point');
      c.loft('main', foot, {
        from: 0,
        to: 1,
        offset: (k) => s.off + 0.005 * (1 - ((k * 6) % 1)) * smoothstep(0.3, 0.4, k) * (1 - smoothstep(0.9, 1, k)),
        rows: 40,
        cols: 16,
        warp: (p) => {
          if (p.y < s.sole * 0.5) p.y = s.sole * 0.5;
          tw(p);
        },
      });
      sole(c, 'sole', side, sgn, s);
      shaft(c, 'main', side, s);
      band(c, 'trim', leg, leg.m('ankle', -s.top - 0.004), leg.m('ankle', -s.top + 0.022), LAYER.armor - 0.002, 0.006);
      band(c, 'trim', leg, leg.m('ankle', -0.05), leg.m('ankle', -0.022), LAYER.armor - 0.006, 0.006);
      // knee cop: a domed plate over the kneecap that follows both leg bones
      const kt = leg.m('knee');
      leg.surf(kt, FRONT, _p, _n);
      const sk = leg.skin(kt, new Float32Array(BONE_COUNT));
      const r = leg.ring(kt).r[2];
      ball(c.m('main'), facing(_p.clone().addScaledVector(_n, -0.012), _n, [r * 1.0 + 0.012, r * 1.05 + 0.018, 0.036]), sk, { rows: 8, cols: 14 });
      ball(c.m('trim'), facing(_p.clone().addScaledVector(_n, 0.025), _n, [0.014, 0.014, 0.008]), sk, { rows: 5, cols: 8 });
    });
  },
  covers: (c) => bootCovers(c, plateSpec(c)),
});

const furSpec = (c: Ctx): BootSpec => ({ off: 0.018, top: Math.min(0.17, c.d.legL * 0.42), sole: 0.026, margin: 0.006, toe: 'bulb', shaftOff: (k) => SHAFT + 0.012 - 0.004 * k });
registerPart({
  id: 'fur',
  slot: 'boots',
  label: 'Fur boots',
  channels: { main: { label: 'Suede', color: '#b78a5c', kind: 'cloth' }, fur: { label: 'Fur', color: '#f3ede2', kind: 'fur' }, sole: { label: 'Sole', color: '#5a4636', kind: 'rubber' } },
  build(c) {
    const s = furSpec(c);
    c.sides((side, sgn) => {
      const leg = c.tube('leg', side);
      upper(c, 'main', side, sgn, s);
      sole(c, 'sole', side, sgn, s);
      shaft(c, 'main', side, s);
      const seed = sgn > 0 ? 0 : 37;
      c.loft('fur', leg, {
        from: leg.m('ankle', -s.top - 0.028),
        to: leg.m('ankle', -s.top + 0.045),
        steps: 7,
        cols: 22,
        offset: (k, th) => SHAFT + 0.012 + (0.02 + 0.012 * noise1(th * 5 + seed + k * 3)) * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))),
      });
      // two pom-poms on a cord
      for (const [dy, dth] of [[0.0, 0.25], [-0.035, -0.2]] as const) {
        leg.surf(leg.m('ankle', -s.top + 0.07 - dy), FRONT + dth * sgn, _p, _n);
        ball(c.m('fur'), facing(_p.clone().addScaledVector(_n, SHAFT + 0.024), _n, 0.017), c.rigid(sideBone(side, 'LowerLeg')), { rows: 6, cols: 9 });
      }
    });
  },
  covers: (c) => bootCovers(c, furSpec(c)),
});

const ELF: BootSpec = {
  off: 0.01,
  top: 0.07,
  // zigzag cuff
  topFn: (th) => 0.03 * Math.abs((((th / TAU) * 6) % 1) - 0.5) * 2 - 0.012,
  sole: 0.008,
  margin: 0.001,
  toe: 'curl',
  shaftOff: (k) => SHAFT + 0.016 * (1 - k) * (1 - k),
};
registerPart({
  id: 'elf',
  slot: 'boots',
  label: 'Elf shoes',
  channels: { main: { label: 'Felt', color: '#3f8f5a', kind: 'felt' }, sole: { label: 'Sole', color: '#2c5f3d', kind: 'leather' }, bell: { label: 'Bell', color: '#e3c04a', kind: 'metal' } },
  build(c) {
    c.sides((side, sgn) => {
      const foot = c.tube('foot', side);
      upper(c, 'main', side, sgn, ELF);
      sole(c, 'sole', side, sgn, ELF);
      shaft(c, 'main', side, ELF);
      // a bell on the tip of the curl
      const tip = foot.ring(0.99).c.clone();
      tip.y = Math.max(tip.y, ELF.sole * 0.5);
      toeWarp(c, sgn, 'curl')(tip);
      ball(c.m('bell'), facing(tip.add(new Vector3(0, 0.004, -0.004)), new Vector3(0, 0, 1), 0.013), c.rigid(sideBone(side, 'Toes')), { rows: 6, cols: 9 });
    });
  },
  covers: (c) => bootCovers(c, { ...ELF, top: ELF.top - 0.02 }),
});

