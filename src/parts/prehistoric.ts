import { Vector3 } from 'three';
import { sweep } from '../core/builder';
import { clamp, DEG, lerp, noise1, smoothstep, TAU } from '../core/math';
import { ball, facing, lathe, xf } from '../core/prims';
import type { FlexoidConfig } from '../config';
import { drawLoop, drop, hangs, loop } from './lie';
import { Ctx, registerPart } from './types';
import { BACK, band, creases, finer, FRONT, HIP_LENGTH, INK, joint, LAYER, legCover, near, OWN_THIGH, piping, ridge, rivets, seat, seatCover, skinAt, skirt, skirtLines, SkirtOpts, strokes, torsoStrokes, trouserLegs, underBriefs, underBriefsCovers, spread } from './util';
import { armCover, bodice, bustLines, Fit, fitted, fittedSleeves, Line, neckline, oneStrap, strapLine, torsoCover } from './tops';
import { legLines, outer } from './bottoms';
import { bootCovers, BootSpec, seam, SHAFT, shaft, shaftBand, shaftSeam, shoe, sole as bootSole, upper } from './boots';
import { dome, gapOf, hoop, lineOf } from './hats';
import { hairOffsetAt, onHead, stand } from './hair';
import { handScale, PALM, sleeveGap } from './gloves';
import { girdle } from './ancient';
import { hanger, hipHang, hung } from './historic';
import { frame } from './gear';
import { filed } from './worlds';


/**
 * The stone age: hide scraped and sewn with sinew, fur turned out at the edges, thongs for belts and bindings, bone
 * and tooth for ornament. No cloth, no metal, no straight hem: every edge here is the edge of a skin. The rest of
 * a stone-age figure (loincloth, fur cloak and boots, wraps, a bow) is filed under `prehistoric` as well.
 */

const _p = new Vector3();
const _n = new Vector3();
const HIDE = { label: 'Hide', color: '#9a7650', kind: 'leather' as const };
const FUR = { label: 'Fur', color: '#5f4a38', kind: 'fur' as const };
const THONG = { label: 'Thongs', color: '#3f2c1e', kind: 'leather' as const };
const BONE = { label: 'Bone', color: '#e0d6bd', kind: 'plastic' as const };

/** The edge of a skin: a hem that wanders by angle, more when the thing is ragged. */
export const skinEdge = (c: Ctx, seed: number, amp = 0.022) => (th: number) => (amp * (c.torn ? 2.2 : c.ragged ? 1.5 : 1)) * (noise1(th * 3.1 + seed) - 0.35 + 0.5 * noise1(th * 8 + seed * 2));

/** A strip of fur along an edge of the torso: thick, uneven, standing off what it is sewn to. */
export function furEdge(c: Ctx, channel: string, line: Line, below: number, off: number, seed = 0, theta?: [number, number]): void {
  const L = c.t.torso.length;
  c.loft(channel, 'torso', { from: (th) => line(th) - below / L, to: (th) => line(th) + 0.006 / L, theta, steps: 4, cols: theta ? 20 : 44, offset: (k, th) => off + (0.007 + 0.006 * noise1(th * 7 + seed)) * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
}

/** Rough sinew stitches across a seam: short strokes at a slant, down a line of the torso. */
export function sinew(c: Ctx, ink: string, off: Fit, t0: number, t1: number, theta: number, n = 6): void {
  const list: [number, number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    const tt = lerp(t0, t1, (i + 0.5) / n), d = 0.012 / c.t.torso.length;
    list.push([tt - d, tt + d, theta - 0.07, theta + 0.07]);
  }
  strokes(c, ink, 'torso', (th, tt) => off(th, tt) + 0.0005, list, { taper: false, width: 0.0019, n: 3 });
}

registerPart({
  id: 'hidetunic',
  slot: 'top',
  ...filed('prehistoric'),
  label: 'One-shoulder hide',
  about: 'A single hide worn over the left shoulder and under the right arm, the fur left on along its top edge, belted with a thong, its lower edge the ragged edge of the skin at mid-thigh: a hunter of the stone age.',
  walks: ['labourer', 'guard', 'traveller', 'rogue', 'townsfolk'],
  tags: ['skirted', 'lowneck'],
  channels: { main: HIDE, fur: FUR, belt: THONG, bone: { ...BONE, label: 'Toggle' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, O = LAYER.top + 0.0015;
    const fit: Fit = () => O;
    const waist = t.m('waist', -0.03);
    // a strap of the hide over the left shoulder; on the right the edge runs level under the arm
    const strap = strapLine(c, 0.12, 0.05, 0.03, 1, 0.044), low = t.m('chest', 0.035);
    const line = oneStrap(strap, () => low);
    underBriefs(c, 'main');
    bodice(c, 'main', waist, line, O);
    furEdge(c, 'fur', line.cut!.neck, 0.024, O, 3);
    // sewn up the right side
    sinew(c, 'ink', fit, waist + 0.03 / L, low - 0.04 / L, Math.PI, 5);
    torsoStrokes(c, 'ink', (th, tt) => fit(th, tt) + 0.0004, [[t.m('waist', 0.07), t.m('waist', 0.03), 1.3, 0.7], [t.m('waist', 0.11), t.m('waist', 0.085), 1.1, 0.3]]);
    bustLines(c, 'ink', fit, { under: false });
    const edge = skinEdge(c, 5);
    const shape = { top: t.sOf(waist), hem: c.d.hipY - 0.27, offset: O, flare: 0.05, pleats: 5, pleatDepth: 0.01, cols: 48, ...HIP_LENGTH, bloom: 0.006, hemFn: (th: number) => edge(th) - 0.05 * near(th, Math.PI - 0.5, 0.7) };
    skirt(c, 'main', shape);
    skirtLines(c, 'ink', shape, [FRONT - 0.7, FRONT + 0.5, BACK - 0.4, BACK + 0.8], [0.3, 0.8]);
    girdle(c, 'belt', t.m('waist', -0.028), O + 0.002, 0.0046, 0.12);
    rivets(c, 'bone', 'torso', t.m('waist', -0.028), [FRONT + 0.25], O + 0.006, 0.007);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('chest', 0.0)), ...underBriefsCovers(c)],
});

registerPart({
  id: 'hideshirt',
  slot: 'top',
  ...filed('prehistoric'),
  label: 'Hide shirt',
  about: 'A pull-over shirt of two hides sewn at the shoulders and sides with sinew, short loose sleeves, a fur collar and a slit neck closed with a bone toggle, belted with a thong: winter wear at the edge of the ice.',
  walks: ['labourer', 'townsfolk', 'learned', 'gentry', 'traveller', 'guard', 'performer'],
  tags: ['skirted', 'halfsleeves'],
  channels: { main: HIDE, fur: FUR, belt: THONG, bone: { ...BONE, label: 'Toggles' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, O = LAYER.top + 0.002;
    const fit: Fit = () => O;
    const waist = t.m('waist', -0.03);
    const neck = neckline(c, 0.02);
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, O);
    furEdge(c, 'fur', neck, 0.026, O, 9);
    strokes(c, 'ink', 'torso', O + 0.0005, [[neck(FRONT) - 0.03 / L, neck(FRONT) - 0.1 / L, FRONT, FRONT]], { taper: false, width: 0.002 });
    rivets(c, 'bone', 'torso', neck(FRONT) - 0.06 / L, [FRONT + 0.035], O + 0.003, 0.0062);
    for (const a of [0, Math.PI]) sinew(c, 'ink', fit, waist + 0.03 / L, t.m('chest', -0.02), a, 5);
    torsoStrokes(c, 'ink', (th, tt) => fit(th, tt) + 0.0004, [[t.m('waist', 0.07), t.m('waist', 0.03), 1.3, 0.7], [t.m('chest', 0.06), t.m('chest', 0.02), 1.35, 0.85]]);
    torsoStrokes(c, 'ink', (th, tt) => fit(th, tt) + 0.0004, [[t.m('waist', 0.08), t.m('waist', 0.04), 1.3, 0.7]], {}, BACK);
    bustLines(c, 'ink', fit);
    const edge = skinEdge(c, 11, 0.018);
    const shape = { top: t.sOf(waist), hem: c.d.hipY - 0.25, offset: O, flare: 0.05, pleats: 5, pleatDepth: 0.01, cols: 48, ...HIP_LENGTH, bloom: 0.007, hemFn: edge };
    skirt(c, 'main', shape);
    skirtLines(c, 'ink', shape, [FRONT - 0.6, FRONT + 0.7, BACK - 0.5, BACK + 0.6], [0.3, 0.8]);
    const end = c.t.armL.m('bicep', 0.04);
    const sl = fitted(c, O, { tight: 0.005, slack: 0.004 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', lip: 0.007, neck });
    c.sides((side) => {
      const arm = c.tube('arm', side), AL = arm.length;
      c.loft('fur', arm, { from: end - 0.03 / AL, to: end + 0.008 / AL, steps: 4, cols: 16, offset: (k, th) => sl(th, end) + (0.006 + 0.005 * noise1(th * 6)) * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
    });
    girdle(c, 'belt', t.m('waist', -0.028), O + 0.002, 0.0046, 0.12);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.085)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('bicep', 0.04))],
});

registerPart({
  id: 'furwrap',
  slot: 'top',
  ...filed('prehistoric'),
  label: 'Fur wrap',
  about: 'A band of fur wound round the chest and tied behind with a thong, one end of the skin hanging at the side: what is worn at the fire when the day is warm.',
  walks: ['labourer', 'townsfolk', 'performer', 'rogue', 'traveller'],
  frame: 'feminine',
  tags: ['lowneck', 'fitted'],
  channels: { main: FUR, hide: { ...HIDE, label: 'Hide end' }, belt: THONG, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, O = LAYER.top;
    const lo = (th: number) => t.m('chest', -0.075 + 0.012 * noise1(th * 5 + 2));
    const hi: Line = (th) => t.m('chest', 0.05 + 0.012 * noise1(th * 6 + 7) - 0.012 * near(th, BACK, 0.9));
    c.loft('main', 'torso', { from: lo, to: hi, rows: 12, cols: 44, lipStart: 0.006, lipEnd: 0.006, offset: (k, th) => O + 0.003 + 0.003 * noise1(th * 9 + k * 5) });
    // the tie at the back, and the end of the skin hanging under the left arm
    const mid = t.m('chest', -0.01);
    piping(c, 'belt', t, (f) => [mid, BACK - 0.5 + f], O + 0.008, 0.003, 8, 4);
    t.surf(mid, BACK, _p, _n);
    ball(c.m('belt'), facing(_p.clone().addScaledVector(_n, O + 0.012), _n, [0.011, 0.012, 0.008]), skinAt(t, mid), { rows: 4, cols: 7 });
    const len = c.torn ? 0.06 : 0.11;
    c.loft('hide', 'torso', { from: (th) => t.m('chest', -0.075) - (len * (0.6 + 0.4 * noise1(th * 11))) / L, to: t.m('chest', -0.06), theta: [-0.3, 0.3], rows: 5, cols: 8, offset: O + 0.006 });
    bustLines(c, 'ink', () => O + 0.0065, { under: false });
  },
  covers: (c) => [{ tube: 'torso', from: c.t.torso.m('chest', -0.055), to: c.t.torso.m('chest', 0.03) }],
});

registerPart({
  id: 'hideskirt',
  slot: 'bottom',
  ...filed('prehistoric'),
  label: 'Hide wrap',
  about: 'A hide wrapped round the hips to the knee and held by a thong, its overlap edged with the fur and its lower edge left as the skin was: anyone of the stone age, at any season.',
  walks: ['labourer', 'townsfolk', 'learned', 'gentry', 'performer', 'traveller'],
  channels: { main: HIDE, fur: FUR, belt: THONG, bone: { ...BONE, label: 'Toggle' }, ink: INK },
  build(c) {
    const t = c.t.torso, d = c.d, B = LAYER.bottom + 0.001;
    underBriefs(c, 'main');
    const top = t.m('belt', 0.035);
    const slip = c.has('top', 'skirted');
    const edge = skinEdge(c, 21);
    const shape: SkirtOpts = { top: t.sOf(top), hem: d.hipY - d.legU + 0.07, offset: B, flare: slip ? 0.04 : 0.1, pleats: 5, pleatDepth: slip ? 0.002 : 0.012, cols: 56, rows: 12, clear: slip ? 0.006 : 0.02, hemFn: edge, ...OWN_THIGH };
    skirt(c, 'main', shape);
    band(c, 'belt', 'torso', top - 0.026, top - 0.006, B, 0.004);
    if (slip) return;
    // the overlap runs down the front of the left thigh, fur out
    const wrap = FRONT - 0.42;
    skirt(c, 'fur', { ...shape, theta: [wrap - 0.07, wrap + 0.07], range: [0.02, 0.97], extra: 0.006, lip: 0, cols: 3, pleats: 0 });
    skirtLines(c, 'ink', shape, [FRONT + 0.5, BACK - 0.6, BACK + 0.5], [0.25, 0.8]);
    rivets(c, 'bone', 'torso', top - 0.016, [wrap], B + 0.006, 0.008);
  },
  covers: underBriefsCovers,
});

const leggingsEnd = (c: Ctx) => c.t.legL.m('ankle', -0.03);
registerPart({
  id: 'hideleggings',
  slot: 'bottom',
  ...filed('prehistoric | medieval-steam americas'),
  label: 'Bound leggings',
  about: 'Close leggings of soft hide sewn up the outside with sinew and bound from the knee to the ankle with crossed thongs, a fur band at the waist: for the hunt, the cold and the long walk.',
  walks: ['labourer', 'guard', 'traveller', 'rogue', 'townsfolk', 'learned', 'gentry', 'performer'],
  tags: ['trousers'],
  channels: { main: HIDE, fur: FUR, cord: THONG, ink: INK },
  build(c) {
    const B = LAYER.bottom + 0.001;
    const leg = c.t.legL, L = leg.length;
    const top = seat(c, 'main', B);
    const end = leggingsEnd(c);
    const knee = leg.m('knee', 0.01);
    const fold = creases(leg, knee, BACK, 0.003);
    const off = (th: number, t: number) => {
      const k = clamp(t / end, 0, 1);
      return B + 0.004 * smoothstep(0.04, 0.3, k) * (1 - 0.6 * smoothstep(0.55, 0.75, k)) + (t > 0 ? fold(th, t) : 0);
    };
    trouserLegs(c, 'main', end, (_k, th, t) => off(th, t), 0.006, finer(leg, knee, 26, 0.14));
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side);
      ridge(c, 'main', tube, leg.m('hip', 0.03), end, outer(sgn), 0.08, (_k, th, t) => off(th, t), 0.0024, 26);
      // thongs crossed down the shin
      const a = leg.m('knee', 0.07), n = c.torn && sgn < 0 ? 2 : 4;
      for (let i = 0; i < n; i++) {
        const t0 = lerp(a, end - 0.03 / L, i / 4), t1 = lerp(a, end - 0.03 / L, (i + 1) / 4);
        for (const s of [1, -1]) piping(c, 'cord', tube, (f) => [lerp(t0, t1, f), FRONT + s * lerp(-Math.PI, Math.PI, f)], (th, t) => off(th, t) + 0.0006, 0.0022, 14, 4);
      }
      legLines(c, 'ink', tube, sgn, off, end, { stack: false });
      joint(c, 'ink', tube, leg.m('knee', -0.005), BACK, off, { count: 2, reach: 0.03, arc: 1.1 });
    });
    const L2 = c.t.torso.length;
    c.loft('fur', 'torso', { from: top - 0.045 / L2 / 1, to: top + 0.004 / L2, steps: 4, cols: 40, offset: (k, th) => B + (0.006 + 0.005 * noise1(th * 7 + 4)) * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(leggingsEnd(c))],
});

const HIDEBOOT: BootSpec = { off: 0.007, top: 0.16, sole: 0.006, margin: 0.003, toe: 'round', throat: 0.024, shaftOff: () => SHAFT + 0.002, crisp: 0.22 };
registerPart({
  id: 'hideboots',
  slot: 'boots',
  ...filed('prehistoric | medieval-steam americas'),
  label: 'Hide boots',
  about: 'Bags of soft hide drawn up round the foot and the ankle, fur turned out at the top, bound on with a thong crossed over the instep: the first shoe there was.',
  walks: ['labourer', 'townsfolk', 'learned', 'gentry', 'guard', 'rogue', 'traveller', 'performer'],
  channels: { main: HIDE, fur: FUR, sole: { label: 'Sole', color: '#4a3a2a', kind: 'leather' }, strap: THONG },
  build(c) {
    c.sides((side, sgn) => {
      const sh = shoe(c, side, sgn, HIDEBOOT);
      const { leg } = sh;
      upper(sh, 'main');
      bootSole(sh, 'sole');
      shaft(sh, 'main', (_k, th, t) => 0.0016 * Math.sin(th * 3 + leg.sOf(t) * 60));
      const seed = sgn > 0 ? 0 : 31;
      shaft(sh, 'fur', (k, th) => (0.012 + 0.008 * noise1(th * 5 + seed + k * 3)) * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))), { from: leg.m('ankle', -HIDEBOOT.top - 0.02), to: leg.m('ankle', -HIDEBOOT.top + 0.035), steps: 6, cols: 20, lipStart: 0, rows: undefined });
      // the gathers round the toe, and the thong
      seam(sh, 'strap', (f) => [sh.fz(0.1 + 0.06 * Math.sin(Math.PI * f)), lerp(15, 165, f) * DEG], 0.0005, 0.0014, 12);
      shaftBand(sh, 'strap', 0.04, 0.052, 0.0008, 0.0018);
      for (const s of [1, -1]) {
        shaftSeam(sh, 'strap', (f) => [lerp(0.046, 0.1, f), FRONT + s * lerp(-1.6, 1.6, f)], 0.0012, 0.0022, 10);
        seam(sh, 'strap', (f) => [sh.fz(lerp(0.045, 0.095, f)), (90 + s * lerp(-110, 110, f)) * DEG], 0.0006, 0.0022, 10);
      }
    });
  },
  covers: (c) => bootCovers(c, HIDEBOOT),
});

registerPart({
  id: 'featherband',
  slot: 'hat',
  ...filed('prehistoric | medieval-steam americas'),
  label: 'Feather band',
  about: 'A band of hide round the brow with a few long feathers standing behind one ear and a row of small bones sewn on: a good hunter, or somebody who wants to be taken for one.',
  walks: ['guard', 'traveller', 'performer', 'gentry', 'rogue', 'townsfolk'],
  channels: { main: { ...HIDE, label: 'Band' }, feather: { label: 'Feathers', color: '#d9d2c0', kind: 'cloth' }, tip: { label: 'Feather tips', color: '#2e2620', kind: 'cloth' }, bone: BONE },
  hat: { hair: 'keep', band: [-0.04, 0.02] },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head');
    const t0 = c.t.head.m('hatLine') - 0.04;
    const over = (th: number, t: number) => hairOffsetAt(c, t, th) + 0.0015;
    hoop(c, 'main', t0, t0 + 0.06, over, 0.002, 36);
    for (let i = 0; i < 7; i++) {
      const th = FRONT + (i - 3) * 0.2, q = onHead(c, t0 + 0.03, th, (over(th, t0 + 0.03) + 0.003) / hs);
      ball(c.m('bone'), stand(q.p, q.n, [0.0034 * hs, 0.003 * hs, 0.009 * hs], new Vector3(0, 1, 0)), hd, { rows: 3, cols: 5 });
    }
    // the feathers: tucked in behind the left ear, fanned a little, the tips dark
    const n = c.torn ? 1 : c.ragged ? 2 : 3;
    for (let i = 0; i < n; i++) {
      const th = FRONT + (118 + i * 17) * DEG, q = onHead(c, t0 + 0.03, th, (over(th, t0 + 0.03) + 0.004) / hs);
      const up = new Vector3(0.12 * (i - 1) + 0.25, 1, -0.2 - 0.18 * i).normalize(), len = (0.115 - 0.012 * i) * hs;
      const mid = q.p.clone().addScaledVector(up, len * 0.5), tip = q.p.clone().addScaledVector(up, len * 0.93);
      ball(c.m('feather'), stand(mid, up, [0.014 * hs, len * 0.5, 0.0022 * hs], q.n), hd, { rows: 6, cols: 6 });
      ball(c.m('tip'), stand(tip, up, [0.0115 * hs, len * 0.16, 0.0028 * hs], q.n), hd, { rows: 4, cols: 6 });
      sweep(c.m('bone'), [q.p.clone().addScaledVector(up, -0.01 * hs), tip], 0.0011 * hs, hd, { cols: 3 });
    }
  },
});

registerPart({
  id: 'antlers',
  slot: 'hat',
  ...filed('prehistoric'),
  label: 'Antler headdress',
  about: 'A cap of fur with the ears of the beast still on it and a pair of branching antlers, tied under the chin with a thong: the one who speaks with the herds and the dead.',
  walks: ['learned', 'performer', 'gentry'],
  channels: { main: FUR, bone: { ...BONE, label: 'Antlers', color: '#d6c8a4' }, strap: THONG },
  hat: { hair: 'tuck', line: 0.72 },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head');
    const line = lineOf(c);
    const g = gapOf(c, line - 0.03) + 0.004;
    dome(c, 'main', (th) => line - 0.03 + 0.02 * noise1(th * 5), (k, th) => g + 0.004 * noise1(th * 8 + k * 6), undefined, 36, 14);
    piping(c, 'strap', 'head', (f) => [lerp(line - 0.03, 0.03, Math.sin(Math.PI * f)), FRONT + lerp(-68, 68, f) * DEG], 0.003 * hs, 0.0016, 16, 3);
    for (const s of [1, -1]) {
      // each antler: a beam that goes up and out and curls in, three tines off its front (a tine or the whole beam broken when it is worn)
      const root = onHead(c, 0.88, FRONT - s * 66 * DEG, g / hs).p; // (+X is at the angles before the front)
      const broken = c.torn && s < 0;
      const beam = [[0, -0.01, 0], [0.04, 0.07, -0.015], [0.11, 0.15, -0.03], [0.15, 0.25, 0.0], [0.13, 0.34, 0.04]].slice(0, broken ? 3 : 5).map(([x, y, z]) => root.clone().add(new Vector3(s * x * hs, y * hs, z * hs)));
      sweep(c.m('bone'), beam, (f) => (0.013 - 0.008 * f) * hs, hd, { cols: 6, caps: true });
      const tines: [number, number, number, number][] = [[1, 0.02, 0.07, 0.09], [2, 0.045, 0.08, 0.1], [3, 0.04, 0.06, 0.085]];
      for (const [i, x, y, z] of tines) {
        if (i >= beam.length || (c.ragged && i === 2 && s > 0)) continue;
        sweep(c.m('bone'), [beam[i].clone(), beam[i].clone().add(new Vector3(s * x * 0.5 * hs, y * 0.6 * hs, z * 0.6 * hs)), beam[i].clone().add(new Vector3(s * x * hs, (y + 0.03) * hs, z * hs))], (f) => (0.008 - 0.0058 * f) * hs, hd, { cols: 5, caps: true });
      }
      const ear = onHead(c, 0.82, FRONT - s * 100 * DEG, (g + 0.004) / hs);
      ball(c.m('main'), stand(ear.p.clone().add(new Vector3(s * 0.012 * hs, 0.012 * hs, 0)), new Vector3(s * 0.8, 0.6, 0).normalize(), [0.012 * hs, 0.024 * hs, 0.006 * hs]), hd, { rows: 4, cols: 6 });
    }
  },
});

registerPart({
  id: 'handwraps',
  slot: 'gloves',
  ...filed('prehistoric'),
  label: 'Hide hand wraps',
  about: 'Strips of soft hide wound round the palm and the wrist, the fingers free: for the knapper, the scraper of skins and the cold morning.',
  walks: ['labourer', 'guard', 'traveller', 'rogue'],
  tags: ['onhand'],
  channels: { main: { ...HIDE, label: 'Hide strips' }, strap: THONG },
  build(c) {
    const hs = handScale(c);
    const base = sleeveGap(c) + PALM;
    c.sides((side) => {
      const h = c.tube('hand', side), arm = c.tube('arm', side);
      c.loft('main', h, { from: 0, to: h.m('knuckles', -0.006 * hs), offset: (k, th) => PALM + 0.0008 * Math.sin(k * 22 + th), lipEnd: 0.003, rows: 24 });
      for (const m of [0.018, 0.05]) band(c, 'strap', h, h.m('wrist', m * hs), h.m('wrist', (m + 0.007) * hs), PALM + 0.0008, 0.0014);
      const n = c.torn ? 1 : 3;
      for (let i = 0; i < n; i++) {
        const tw = arm.m('wrist', -0.012 - i * 0.022), dt = 0.01 / arm.length;
        c.loft('main', arm, { from: tw - dt, to: tw + dt, steps: 3, offset: (k) => base + 0.0006 + 0.0016 * Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.4) });
      }
    });
  },
});

registerPart({
  id: 'toothnecklace',
  slot: 'neck',
  ...filed('prehistoric | medieval-steam americas southseas'),
  label: 'Tooth necklace',
  about: 'A thong round the neck strung with the teeth and claws of what was killed, the biggest in the middle, small bone beads between: every one is a story told at the fire.',
  walks: ['guard', 'traveller', 'rogue', 'performer', 'gentry', 'learned', 'labourer'],
  channels: { main: { ...THONG, label: 'Thong' }, tooth: { ...BONE, label: 'Teeth' }, bead: { label: 'Beads', color: '#8a3a2a', kind: 'plastic' } },
  build(c) {
    const l = loop(c, { low: c.d.shoulderY + 0.012, r: 0.0034, heavy: 3 }), N = l.pts.length;
    drawLoop(c, 'main', l, 0.0022, 4);
    // strung at even steps along the thong, each tooth hanging plumb from it, or as near to it as the chest lets it
    const n = c.torn ? 3 : 7, STEP = 3;
    for (let i = 0; i < n; i++) {
      const j = i - (n - 1) / 2, k = (l.low + Math.round(j * STEP) + N) % N, p = l.pts[k], len = 0.03 - 0.0035 * Math.abs(j);
      const h = drop(c, p, len, 0.003), down = h.down.clone().add(new Vector3(j * 0.05, 0, 0)).normalize();
      ball(c.m('tooth'), stand(p.clone().addScaledVector(down, len * 0.5), down, [0.0046, len * 0.55, 0.0042], h.n), hangs(c, p), { rows: 5, cols: 6, warp: (q) => void ((q.x *= 1 - 0.75 * Math.max(0, q.y)), (q.z *= 1 - 0.75 * Math.max(0, q.y))) });
      if (i < n - 1) {
        const b = l.pts[k + 1].clone().lerp(l.pts[k + 2], 0.5);
        ball(c.m('bead'), facing(b, l.out[k + 1], 0.0046), hangs(c, b), { rows: 3, cols: 6 });
      }
    }
  },
});

registerPart({
  id: 'hidepouch',
  slot: 'hip',
  ...filed('prehistoric ancient'),
  label: 'Hide pouch on a thong',
  about: 'A round bag of soft hide drawn shut with a thong and hung from another at the hip, a bone toggle to hold it, a flint blade pushed through behind: tinder, a lump of ochre, dried meat, a stone that was too pretty to leave.',
  walks: ['labourer', 'traveller', 'learned', 'townsfolk', 'guard', 'rogue', 'performer', 'gentry'],
  channels: { strap: { ...THONG, label: 'Thongs' }, main: { label: 'Hide', color: '#b08a5a', kind: 'leather' }, bone: { ...BONE, label: 'Toggle' }, flint: { label: 'Flint', color: '#5f6468', kind: 'plastic' }, grip: { label: 'Bound grip', color: '#5a3a24', kind: 'leather' } },
  build(c) {
    const at = hipHang(c, 'strap', 0, 0.02), th = 14 * DEG, h = hanger(c, 'strap', at, th, 0.0055), a = hung(c, at, th, -0.112, 0.03), sk = c.rigid('LeftBelt'), out = a.n.clone().setY(0).normalize(), side = new Vector3().crossVectors(new Vector3(0, 1, 0), out).normalize(), P = (x: number, y: number, o = 0) => a.p.clone().addScaledVector(side, x).addScaledVector(out, o).add(new Vector3(0, y, 0));
    // round below, gathered at the neck, the edge standing up over the thong
    ball(c.m('main'), frame({ p: P(0, -0.006), n: out }, new Vector3(0, 1, 0)).multiply(xf([0, 0, 0], [0, 0, 0], [0.044, 0.05, 0.031])), sk, { rows: 9, cols: 16, warp: (q) => { const k = smoothstep(0.25, 0.95, q.y), w = Math.cos(Math.atan2(q.z, q.x) * 7); q.x *= 1 - 0.6 * k + 0.05 * w * k; q.z *= 1 - 0.55 * k + 0.05 * w * k; } });
    lathe(c.m('main'), [[0.42, -0.1], [0.4, 0], [0.62, 0.55], [0.8, 0.9], [0.5, 0.8], [0, 0.5]], frame({ p: P(0, 0.035), n: new Vector3(0, 1, 0) }, out).multiply(xf([0, 0, 0], [90 * DEG, 0, 0], [0.032, 0.026, 0.025])), sk, { cols: 14 });
    sweep(c.m('strap'), spread(0, TAU * (11 / 12), 12).map((q) => P(Math.cos(q) * 0.0165, 0.037, Math.sin(q) * 0.0125)), 0.0036, sk, { closed: true, cols: 5 });
    sweep(c.m('strap'), [h.p.clone().add(new Vector3(0, 0.004, 0)), P(0.004, 0.075, -0.006), P(0.0, 0.04, 0.008)], 0.0036, sk, { cols: 5, caps: true });
    if (!c.torn) { sweep(c.m('strap'), [P(0.006, 0.037, 0.013), P(0.012, 0.012, 0.028), P(0.01, -0.016, 0.035)], 0.003, sk, { cols: 5, caps: true }); sweep(c.m('bone'), [P(-0.008, -0.018, 0.036), P(0.01, -0.02, 0.038), P(0.028, -0.018, 0.034)], (f) => 0.0042 + 0.0024 * Math.abs(2 * f - 1), sk, { cols: 7, caps: true }); }
    if (c.ragged) return;
    // the blade, behind it
    const b = hung(c, at, th - 32 * DEG, -0.03, 0.012), d = new Vector3(0, -1, 0).addScaledVector(b.n, 0.08).normalize(), w = new Vector3().crossVectors(d, b.n).normalize(), B = (y: number) => b.p.clone().addScaledVector(d, y);
    sweep(c.m('grip'), [B(-0.045), B(-0.02), B(0.012)], (): [number, number] => [0.0105, 0.0078], sk, { cols: 8, caps: true, up: w });
    sweep(c.m('flint'), [B(0.008), B(0.045), B(0.082), B(0.112)], (f): [number, number] => [0.0165 * Math.pow(Math.max(0.02, 1 - f * f), 0.7), 0.0044 * (1 - 0.6 * f)], sk, { cols: 6, caps: true, up: w });
  },
});

/** People of the stone age. */
export const PREHISTORIC_PRESETS: Record<string, FlexoidConfig> = {
  // follows the herd for three days and comes back with meat
  Hunter: {
    features: 'heavy',
    body: { height: 1.74, shoulders: 1.14, chest: 1.12, waist: 1.0, arms: 1.16, legs: 1.14, jaw: 1.14 },
    colors: { skin: '#b9845c', hair: '#2a1c12', eyes: '#3a2a1c' },
    face: { brows: 'thick', eyes: 'narrow', mouth: 'neutral', stubble: 'heavy', lines: 'light' },
    condition: 'worn',
    parts: { hair: 'long', beard: 'full', hat: 'featherband', top: 'hidetunic', bottom: 'hideleggings', boots: 'hideboots', neck: 'toothnecklace', back: 'bow', gloves: 'handwraps', hip: 'horn', marks: { id: 'warpaint', colors: { main: '#b5532a' } } },
  },
  // knows every root on the hill and which ones not to eat
  Gatherer: {
    features: 'round',
    body: { height: 1.62, bust: 0.42, waist: 0.92, hips: 1.1, shoulders: 0.96, arms: 1.04, legs: 1.06 },
    colors: { skin: '#a8744c', hair: '#1c140e', eyes: '#3a2a1c', mouth: '#8a4238' },
    face: { lashes: 'full', brows: 'thick', eyes: 'round', mouth: 'smile', lines: 'none' },
    parts: { hair: 'plaits', top: 'furwrap', bottom: 'hideskirt', boots: 'hideboots', neck: { id: 'toothnecklace', colors: { bead: '#3f6a5a' } }, gloves: 'handwraps', hip: 'pouches' },
  },
  // paints the beasts on the wall of the deep cave, and they come
  Shaman: {
    features: 'long',
    age: 'elder',
    body: { height: 1.7, shoulders: 0.94, chest: 0.94, waist: 0.9, arms: 0.9, legs: 0.92 },
    colors: { skin: '#a67a56', hair: '#b9b3a6', eyes: '#56708c' },
    face: { brows: 'thick', eyes: 'narrow', mouth: 'frown', lines: 'heavy' },
    condition: 'worn',
    parts: { hair: 'long', beard: 'long', hat: 'antlers', top: { id: 'hideshirt', colors: { main: '#7d5f42' } }, bottom: 'hideskirt', boots: 'hideboots', cape: { id: 'furcloak', colors: { main: '#5a4636' } }, neck: 'toothnecklace', back: { id: 'staff', colors: { crystal: '#d6c8a4' } } },
  },
  // reads a trail two days cold, and says little about it
  Tracker: {
    features: 'hawk',
    body: { height: 1.8, shoulders: 1.0, chest: 0.98, waist: 0.9, arms: 1.0, legs: 1.04, legLength: 1.05 },
    colors: { skin: '#9a6a48', hair: '#16110e', eyes: '#4a3a22' },
    face: { brows: 'thin', eyes: 'narrow', mouth: 'neutral', stubble: 'light', lines: 'light' },
    condition: 'worn',
    parts: { hair: 'ponytail', top: { id: 'hideshirt', colors: { main: '#84603e', fur: '#3a2e26' } }, bottom: 'hideleggings', boots: 'fur', cape: { id: 'tattered', colors: { main: '#5a4636' } }, neck: 'amulet', back: 'quiver', belt: 'wrap', legs: 'wraps' },
  },
};
