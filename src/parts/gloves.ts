import { Vector3 } from 'three';
import { fingers, thumb } from '../body/body';
import { BoneName } from '../core/bones';
import { DEG, lerp, noise1, smoothstep, spow } from '../core/math';
import { ball, facing, xf } from '../core/prims';
import { Cover, Ctx, registerPart, Side } from './types';
import { band, LAYER } from './util';

const _p = new Vector3();
const _n = new Vector3();

/** Hand scale relative to the reference hand. */
const handScale = (c: Ctx) => c.d.handLen / 0.172;

/** How far the worn top's sleeve stands off the forearm (0 for bare forearms). */
function sleeveGap(c: Ctx): number {
  const id = c.worn.top?.id;
  if (!id) return 0;
  if (['hoodie', 'jacket', 'coat', 'robe'].includes(id)) return LAYER.outer;
  if (['longsleeve', 'vest', 'plate'].includes(id)) return LAYER.top;
  return 0;
}

/** A fitted glove hand: palm shell plus fingers and thumb. */
function hand(c: Ctx, channel: string, side: Side, sgn: number, off: number): void {
  c.loft(channel, c.tube('hand', side), { from: 0, to: 1, offset: off, rows: 20 });
  fingers(c, channel, sgn, off * 0.7);
  thumb(c, channel, sgn, off * 0.7);
}

/** The sleeve of a glove on the forearm: `len` metres up from the wrist. */
function cuff(c: Ctx, channel: string, side: Side, len: number, off: number | ((k: number, theta: number, t: number) => number), lip = 0.005): void {
  const arm = c.tube('arm', side);
  c.loft(channel, arm, { from: arm.m('wrist', -len), to: 1, offset: off, lipStart: lip, rows: 30 });
}

function gloveCovers(c: Ctx, len: number, hands = true): Cover[] {
  const from = c.t.armL.m('wrist', -len + 0.02);
  const out: Cover[] = [];
  if (len > 0.03) out.push({ tube: 'armL', from, to: 1 }, { tube: 'armR', from, to: 1 });
  if (hands) out.push({ tube: 'handL', from: 0, to: 1 }, { tube: 'handR', from: 0, to: 1 });
  return out;
}

const sideBone = (side: Side, n: string) => ((side === 'L' ? 'Left' : 'Right') + n) as BoneName;

// ---------------------------------------------------------------------------

registerPart({
  id: 'short',
  slot: 'gloves',
  label: 'Short gloves',
  channels: { main: { label: 'Leather', color: '#6b4a32', kind: 'leather' }, trim: { label: 'Cuff', color: '#3f2b1d', kind: 'leather' } },
  build(c) {
    c.sides((side, sgn) => {
      const arm = c.tube('arm', side);
      hand(c, 'main', side, sgn, LAYER.under);
      cuff(c, 'main', side, 0.045, (k) => LAYER.under + 0.004 * (1 - k) * (1 - k));
      band(c, 'trim', arm, arm.m('wrist', -0.047), arm.m('wrist', -0.03), LAYER.under + 0.003, 0.003);
    });
  },
  covers: (c) => gloveCovers(c, 0.045),
});

const longLen = (c: Ctx) => c.d.wristX - c.d.elbowX + 0.07;
registerPart({
  id: 'long',
  slot: 'gloves',
  label: 'Long gloves',
  channels: { main: { label: 'Fabric', color: '#2b2a33', kind: 'cloth' }, trim: { label: 'Hem', color: '#8a7ad0', kind: 'cloth' } },
  build(c) {
    const len = longLen(c);
    c.sides((side, sgn) => {
      const arm = c.tube('arm', side);
      hand(c, 'main', side, sgn, LAYER.under);
      cuff(c, 'main', side, len, LAYER.under);
      band(c, 'trim', arm, arm.m('wrist', -len - 0.002), arm.m('wrist', -len + 0.014), LAYER.under + 0.001, 0.003);
    });
  },
  covers: (c) => gloveCovers(c, longLen(c)),
});

const GAUNTLET_LEN = 0.15;
registerPart({
  id: 'gauntlets',
  slot: 'gloves',
  label: 'Gauntlets',
  channels: { main: { label: 'Plate', color: '#aab2bd', kind: 'metal' }, trim: { label: 'Trim', color: '#c9a04a', kind: 'metal' } },
  build(c) {
    const hs = handScale(c);
    const d = c.d;
    const len = Math.min(GAUNTLET_LEN, (d.wristX - d.elbowX) * 0.62);
    c.sides((side, sgn) => {
      const arm = c.tube('arm', side);
      const L = arm.length;
      c.loft('main', c.tube('hand', side), { from: 0, to: 1, offset: LAYER.under + 0.002, rows: 20 });
      // armoured fingers and thumb, with a plate over the back of the hand and the knuckles
      fingers(c, 'main', sgn, 0.005 * hs);
      thumb(c, 'main', sgn, 0.005 * hs);
      const hb = c.rigid(sideBone(side, 'Hand'));
      ball(c.m('main'), xf([(d.wristX + 0.05 * hs) * sgn, d.shoulderY + 0.006 * hs, 0.002], [0, 0, 0], [0.06 * hs, 0.023 * hs, 0.052 * hs]), hb, { rows: 8, cols: 14, warp: (p) => p.set(spow(p.x, 0.75), p.y, spow(p.z, 0.75)) });
      ball(c.m('trim'), xf([(d.wristX + 0.092 * hs) * sgn, d.shoulderY + 0.012 * hs, 0.002], [0, 0, 0], [0.017 * hs, 0.014 * hs, 0.05 * hs]), hb, { rows: 6, cols: 12 });
      // flared cuff that swallows any sleeve
      const span = len + 0.014;
      const flare = Math.max(LAYER.outer, sleeveGap(c)) + 0.016;
      c.loft('main', arm, {
        from: arm.m('wrist', -len),
        to: arm.m('wrist', 0.014),
        steps: 12,
        offset: (k) => {
          const x = -len + span * k;
          return x < -0.024 ? lerp(flare, flare - 0.01, (x + len) / (len - 0.024)) : lerp(flare - 0.01, 0.011, smoothstep(-0.024, 0.012, x));
        },
        lipStart: 0.008,
      });
      band(c, 'trim', arm, arm.m('wrist', -len - 0.004), arm.m('wrist', -len) + 0.02 / L, flare, 0.006);
      band(c, 'trim', arm, arm.m('wrist', -0.04), arm.m('wrist', -0.02), flare - 0.012, 0.005);
    });
  },
  covers: (c) => gloveCovers(c, Math.min(GAUNTLET_LEN, (c.d.wristX - c.d.elbowX) * 0.62) - 0.03),
});

registerPart({
  id: 'fingerless',
  slot: 'gloves',
  label: 'Fingerless gloves',
  channels: { main: { label: 'Leather', color: '#2b2b30', kind: 'leather' }, pad: { label: 'Knuckle pads', color: '#8a8f99', kind: 'metal' } },
  build(c) {
    const hs = handScale(c);
    const d = c.d;
    c.sides((side, sgn) => {
      const h = c.tube('hand', side);
      c.loft('main', h, { from: 0, to: h.m('knuckles', 0.006), offset: LAYER.under + 0.001, lipEnd: 0.004, rows: 30 });
      cuff(c, 'main', side, 0.04, (k) => LAYER.under + 0.001 + 0.003 * (1 - k));
      // half a thumb sleeve
      const hb = c.rigid(sideBone(side, 'Hand'));
      ball(c.m('main'), facing(new Vector3((d.wristX + 0.04 * hs) * sgn, d.shoulderY - 0.006 * hs, 0.041 * hs), new Vector3(0.62 * sgn, -0.1, 0.78), [0.0245 * hs, 0.0235 * hs, 0.027 * hs]), hb, { rows: 6, cols: 10 });
      for (const z of [0.031, 0.0105, -0.0105, -0.0305])
        ball(c.m('pad'), xf([(d.wristX + 0.082 * hs) * sgn, d.shoulderY + 0.02 * hs + LAYER.under, z * hs], [0, 0, 0], [0.009 * hs, 0.005 * hs, 0.008 * hs]), hb, { rows: 5, cols: 8 });
    });
  },
  covers: (c) => gloveCovers(c, 0.04, false),
});

registerPart({
  id: 'mittens',
  slot: 'gloves',
  label: 'Mittens',
  channels: { main: { label: 'Wool', color: '#c0483f', kind: 'knit' }, fur: { label: 'Fur cuff', color: '#f3ede2', kind: 'fur' } },
  build(c) {
    const hs = handScale(c);
    const d = c.d;
    c.sides((side, sgn) => {
      const arm = c.tube('arm', side);
      const hb = c.rigid(sideBone(side, 'Hand'));
      c.loft('main', c.tube('hand', side), { from: 0, to: 1, offset: 0.011, rows: 20 });
      // one soft pocket for all four fingers, drooping like a relaxed hand
      ball(c.m('main'), xf([(d.wristX + 0.112 * hs) * sgn, d.shoulderY - 0.013 * hs, 0.001], [0, 0, -sgn * 15 * DEG], [0.062 * hs, 0.031 * hs, 0.056 * hs]), hb, {
        rows: 10,
        cols: 16,
        warp: (p) => p.set(spow(p.x, 0.85), p.y, spow(p.z, 0.8)),
      });
      thumb(c, 'main', sgn, 0.009 * hs);
      const seed = sgn > 0 ? 3 : 51;
      const base = Math.max(0.012, sleeveGap(c) + 0.004);
      c.loft('fur', arm, {
        from: arm.m('wrist', -0.05),
        to: arm.m('wrist', 0.012),
        steps: 7,
        cols: 20,
        offset: (k, th) => base + (0.016 + 0.01 * noise1(th * 5 + seed + k * 3)) * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))),
      });
      c.loft('main', arm, { from: arm.m('wrist', -0.03), to: 1, offset: 0.011, rows: 30 });
    });
  },
  covers: (c) => gloveCovers(c, 0.04),
});

registerPart({
  id: 'boxing',
  slot: 'gloves',
  label: 'Boxing gloves',
  channels: { main: { label: 'Glove', color: '#c8312b', kind: 'leather' }, cuff: { label: 'Cuff', color: '#f2efe8', kind: 'leather' }, laces: { label: 'Laces', color: '#2a2a2e' } },
  build(c) {
    const hs = handScale(c);
    const d = c.d;
    c.sides((side, sgn) => {
      const arm = c.tube('arm', side);
      const hb = c.rigid(sideBone(side, 'Hand'));
      // the fist
      ball(c.m('main'), xf([(d.wristX + 0.082 * hs) * sgn, d.shoulderY - 0.006 * hs, 0.003], [0, 0, 0], [0.09 * hs, 0.064 * hs, 0.07 * hs]), hb, {
        rows: 12,
        cols: 18,
        warp: (p) => {
          p.set(spow(p.x, 0.8), spow(p.y, 0.85), spow(p.z, 0.85));
          // narrower towards the wrist
          const k = smoothstep(0.2, -1, p.x * sgn);
          p.y *= 1 - 0.3 * k;
          p.z *= 1 - 0.3 * k;
        },
      });
      // thumb pad
      ball(c.m('main'), xf([(d.wristX + 0.078 * hs) * sgn, d.shoulderY - 0.014 * hs, 0.062 * hs], [0, -sgn * 20 * DEG, 0], [0.05 * hs, 0.032 * hs, 0.03 * hs]), hb, { rows: 8, cols: 12 });
      // strapped cuff with a lace panel underneath
      const base = Math.max(0.012, sleeveGap(c) + 0.003);
      c.loft('cuff', arm, { from: arm.m('wrist', -0.085), to: arm.m('wrist', 0.012), steps: 8, offset: (k) => base + 0.012 * Math.sin(Math.PI * Math.min(1, 0.15 + k * 0.85)) ** 0.5, lipStart: 0.008 });
      for (let i = 0; i < 3; i++) {
        arm.surf(arm.m('wrist', -0.068 + i * 0.022), 270 * DEG, _p, _n);
        const m = facing(_p.clone().addScaledVector(_n, base + 0.011), _n, [0.016, 0.0035, 0.004]);
        ball(c.m('laces'), m, c.rigid(sideBone(side, 'LowerArm')), { rows: 4, cols: 8 });
      }
    });
  },
  covers: (c) => gloveCovers(c, 0.085),
});

const bracerSpan = (c: Ctx) => {
  const fore = c.d.wristX - c.d.elbowX;
  return { len: fore * 0.74, end: 0.014 };
};
registerPart({
  id: 'bracers',
  slot: 'gloves',
  label: 'Bracers',
  channels: { main: { label: 'Leather', color: '#5a3d2b', kind: 'leather' }, trim: { label: 'Trim', color: '#c9a04a', kind: 'metal' }, strap: { label: 'Straps', color: '#33241a', kind: 'leather' } },
  build(c) {
    const { len, end } = bracerSpan(c);
    // worn over a shirt sleeve, or snug on a bare forearm
    const base = Math.max(0.009, sleeveGap(c) + 0.007);
    c.sides((side) => {
      const arm = c.tube('arm', side);
      const t0 = arm.m('wrist', -len);
      const t1 = arm.m('wrist', -end);
      c.loft('main', arm, { from: t0, to: t1, steps: 10, offset: (k) => base + 0.006 * (1 - k) * (1 - k), lipStart: 0.007, lipEnd: 0.007 });
      band(c, 'trim', arm, t0 - 0.004, t0 + (t1 - t0) * 0.14, base + 0.006, 0.004);
      band(c, 'trim', arm, t1 - (t1 - t0) * 0.14, t1 + 0.004, base, 0.004);
      for (const f of [0.36, 0.62]) band(c, 'strap', arm, lerp(t0, t1, f - 0.045), lerp(t0, t1, f + 0.045), base + 0.006 * (1 - f) * (1 - f), 0.0035);
    });
  },
  covers: (c) => {
    const { len, end } = bracerSpan(c);
    const a = c.t.armL;
    return [
      { tube: 'armL', from: a.m('wrist', -len + 0.02), to: a.m('wrist', -end - 0.02) },
      { tube: 'armR', from: a.m('wrist', -len + 0.02), to: a.m('wrist', -end - 0.02) },
    ];
  },
});
