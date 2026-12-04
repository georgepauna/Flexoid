import { Vector3 } from 'three';
import { BONE_COUNT, BONE_INDEX, Skin } from '../core/bones';
import { loft, sweep } from '../core/builder';
import { DEG, lerp, smoothstep, TAU } from '../core/math';
import { ball, facing, xf } from '../core/prims';
import { Ctx, Cover, registerPart } from './types';
import { BACK, band, creases, finer, FRONT, LAYER, near, patch, piping, ridge, skinAt, skirt, torsoEase, underBriefs, underBriefsCovers } from './util';
import { buckle } from './bottoms';

type Line = (theta: number) => number;
const _p = new Vector3();
const _n = new Vector3();

/** A round neckline that dips a little at the front. `depth` deepens the scoop (metres). */
export function neckline(c: Ctx, depth = 0): Line {
  const t = c.t.torso;
  return (theta) => t.m('neckBase', -0.016 - (0.014 + depth) * near(theta, FRONT, 1.3));
}

/** A V neckline, `depth` metres deep at the centre front. */
export function vneck(c: Ctx, depth: number, width = 0.75): Line {
  const t = c.t.torso;
  return (theta) => {
    let d = Math.abs(theta - FRONT) % TAU;
    if (d > Math.PI) d = TAU - d;
    return t.m('neckBase', -0.014 - depth * Math.max(0, 1 - d / width));
  };
}

/** Sleeveless top edge: straps over the shoulders, scooped for the neck and cut away for the arms. */
export function strapLine(c: Ctx, arm = 0.125, front = 0.06, back = 0.03): Line {
  const t = c.t.torso;
  return (theta) => t.m('collar', 0.012 - arm * (near(theta, 0, 1.0) + near(theta, Math.PI, 1.0)) - front * near(theta, FRONT, 0.9) - back * near(theta, BACK, 0.9));
}

/** The torso part of a garment, from a hem height (t) up to a neckline. */
export function bodice(c: Ctx, channel: string, hem: number, neck: Line, offset: number | ((k: number, theta: number, t: number) => number), theta?: [number, number], rows = 28, cols?: number): void {
  c.loft(channel, 'torso', { from: () => hem, to: neck, offset, lipStart: 0.007, lipEnd: 0.006, rows, theta, cols });
}

/** A ribbed band that follows a neckline. */
export function collarTrim(c: Ctx, channel: string, neck: Line, offset: number, height = 0.014): void {
  const L = c.t.torso.length;
  c.loft(channel, 'torso', { from: (th) => neck(th) - height / L, to: (th) => neck(th) + 0.004 / L, steps: 4, offset: (k) => offset + 0.0015 + 0.004 * Math.sin(Math.PI * k) });
}

/** Sleeves on both arms, from inside the shoulder to a point on the arm tube. */
export function sleeves(c: Ctx, channel: string, to: number, offset: number | ((k: number, theta: number, t: number) => number), lip = 0.006, folds = 0): void {
  const arm = c.t.armL;
  const elbow = arm.m('elbow');
  const off = typeof offset === 'function' ? offset : () => offset as number;
  // long sleeves crease inside the elbow
  const fold = folds && to > elbow ? creases(arm, elbow, 0, folds, 0.045) : null;
  c.sides((side) =>
    c.loft(channel, c.tube('arm', side), {
      from: 0,
      to,
      offset: fold ? (k, th, t) => off(k, th, t) + fold(th, t) : offset,
      lipEnd: lip,
      rows: fold ? finer(arm, elbow, 24) : 24,
    }),
  );
}

/** A shirt front: a buttoned placket from hem to neck. */
function placket(c: Ctx, channel: string, t0: number, t1: number, offset: number, count = 6): void {
  ridge(c, channel, 'torso', t0, t1, FRONT, 0.055, offset, 0.0015, 30);
  buttons(c, channel, t0 + (t1 - t0) * 0.08, t1 - (t1 - t0) * 0.04, count, FRONT, offset + 0.0015, 0.0055);
}

/** A slanted welt pocket on each side of the front. */
function weltPockets(c: Ctx, channel: string, t: number, offset: number | ((theta: number, t: number) => number), at = 0.75, length = 0.3): void {
  for (const s of [1, -1]) piping(c, channel, 'torso', (f) => [t + 0.045 * (f - 0.5), FRONT + s * (at + length * f)], offset, 0.0035, 6);
}

/** Cuff bands near the wrist (or wherever the sleeve ends). */
function cuffs(c: Ctx, channel: string, to: number, offset: number, width = 0.03, height = 0.004): void {
  const L = c.t.armL.length;
  c.sides((side) => band(c, channel, c.tube('arm', side), to - width / L, to + 0.003 / L, offset, height));
}

export const armCover = (to: number): Cover[] => [
  { tube: 'armL', from: 0, to: to - 0.03 },
  { tube: 'armR', from: 0, to: to - 0.03 },
];
const torsoCover = (c: Ctx, hem: number, upTo: number): Cover => ({ tube: 'torso', from: hem + 0.012, to: upTo });

/** Edge strips that close the cut of an open-front garment down to the layer beneath. */
function frontEdges(c: Ctx, channel: string, hem: number, neck: Line, gap: number, outer: number, inner: number, ease: (theta: number, t: number) => number = () => 0, rows = 28): void {
  for (const sgn of [1, -1]) {
    const edge = FRONT + sgn * gap;
    loft(c.m(channel), c.t.torso, {
      from: () => hem,
      to: neck,
      rows: Math.round(rows * c.detail),
      cols: 3,
      theta: sgn > 0 ? [edge - 0.07, edge] : [edge, edge + 0.07],
      offset: (_k, th, tt) => lerp(outer + ease(edge, tt), inner, smoothstep(0.012, 0.07, Math.abs(th - edge))),
    });
  }
}

/** A row of buttons down the front, between two torso heights. */
function buttons(c: Ctx, channel: string, t0: number, t1: number, count: number, theta: number, offset: number, size = 0.008): void {
  const torso = c.t.torso;
  for (let i = 0; i < count; i++) {
    const t = lerp(t0, t1, count === 1 ? 0.5 : i / (count - 1));
    torso.surf(t, theta, _p, _n);
    ball(c.m(channel), facing(_p.clone().addScaledVector(_n, offset), _n, [size, size, size * 0.5]), skinAt(torso, t), { rows: 4, cols: 8 });
  }
}

// ---- shirts -----------------------------------------------------------------------

registerPart({
  id: 'tee',
  slot: 'top',
  label: 'T-shirt',
  tags: ['ease'],
  channels: { main: { label: 'Fabric', color: '#d9534a' }, trim: { label: 'Collar', color: '#f2efe8', kind: 'knit' } },
  build(c) {
    const t = c.t.torso;
    const neck = neckline(c);
    const hem = t.m('hips', 0.03);
    const ease = torsoEase(c);
    const off = (_k: number, th: number, tt: number) => LAYER.top + ease(th, tt);
    bodice(c, 'main', hem, neck, off);
    band(c, 'main', 'torso', hem, hem + 0.02 / t.length, LAYER.top + 0.0005, 0.002);
    collarTrim(c, 'trim', neck, LAYER.top);
    // sleeves stand a little off the arm, with a stitched hem
    const end = c.t.armL.m('bicep', 0.02);
    sleeves(c, 'main', end, (k) => LAYER.top + 0.001 + 0.005 * k);
    cuffs(c, 'main', end, LAYER.top + 0.0055, 0.02, 0.002);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.03), c.t.torso.m('collar', -0.02)), ...armCover(c.t.armL.m('bicep', 0.02))],
});

registerPart({
  id: 'longsleeve',
  slot: 'top',
  label: 'Sweater',
  tags: ['ease'],
  channels: { main: { label: 'Knit', color: '#4f7f8a', kind: 'knit' }, trim: { label: 'Ribbing', color: '#3a626b', kind: 'knit' } },
  build(c) {
    const t = c.t.torso;
    const arm = c.t.armL;
    const neck = neckline(c, -0.006);
    const hem = t.m('hips', 0.02);
    const ease = torsoEase(c);
    bodice(c, 'main', hem, neck, (_k, th, tt) => LAYER.top + 0.002 + ease(th, tt));
    band(c, 'trim', 'torso', hem, t.m('hips', 0.06), LAYER.top + 0.001, 0.004, { offset: (k, th, tt) => LAYER.top + 0.001 + ease(th, tt) + 0.004 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
    collarTrim(c, 'trim', neck, LAYER.top + 0.002, 0.02);
    const wrist = arm.m('wrist', -0.012);
    sleeves(c, 'main', wrist, (k) => LAYER.top + 0.001 + 0.005 * Math.sin(Math.PI * Math.pow(k, 1.4)), 0.006, 0.0035);
    cuffs(c, 'trim', wrist, LAYER.top - 0.001, 0.035);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.02), c.t.torso.m('collar', -0.02)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'tank',
  slot: 'top',
  label: 'Tank top',
  channels: { main: { label: 'Fabric', color: '#e8e4dc' }, trim: { label: 'Binding', color: '#c9c3b6' } },
  build(c) {
    const t = c.t.torso;
    const line = strapLine(c);
    bodice(c, 'main', t.m('hips', 0.035), line, LAYER.top);
    collarTrim(c, 'trim', line, LAYER.top, 0.01);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.035), c.t.torso.m('chest', -0.03))],
});

registerPart({
  id: 'crop',
  slot: 'top',
  label: 'Crop top',
  channels: { main: { label: 'Fabric', color: '#e3a23c' }, trim: { label: 'Trim', color: '#f4e9d2' } },
  build(c) {
    const t = c.t.torso;
    const neck = neckline(c, 0.02);
    const hem = t.m('ribs', 0.0);
    bodice(c, 'main', hem, neck, LAYER.top - 0.002);
    band(c, 'trim', 'torso', hem, t.m('ribs', 0.028), LAYER.top - 0.003, 0.004);
    collarTrim(c, 'trim', neck, LAYER.top - 0.002, 0.012);
    // cap sleeves that flare a little
    const end = c.t.armL.m('shoulder', 0.085);
    sleeves(c, 'main', end, (k) => LAYER.top - 0.002 + 0.01 * k * k);
    cuffs(c, 'trim', end, LAYER.top + 0.006, 0.014, 0.003);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('ribs'), c.t.torso.m('collar', -0.045)), ...armCover(c.t.armL.m('shoulder', 0.085))],
});

// ---- outerwear ----------------------------------------------------------------------

registerPart({
  id: 'hoodie',
  slot: 'top',
  label: 'Hoodie',
  tags: ['outer', 'ease'],
  channels: { main: { label: 'Fleece', color: '#5b6b8c', kind: 'knit' }, trim: { label: 'Ribbing & cords', color: '#e6e2d8', kind: 'knit' }, pocket: { label: 'Pocket', color: '#52617f', kind: 'knit' } },
  build(c) {
    const t = c.t.torso;
    const arm = c.t.armL;
    const neck = neckline(c, 0.01);
    const hem = t.m('hips', 0.0);
    const O = LAYER.outer;
    // roomy body, drawn in at a ribbed hem
    const ease = torsoEase(c);
    // roomy body that blouses over a ribbed hem
    bodice(c, 'main', hem, neck, (k, th, tt) => O + ease(th, tt) - 0.008 * (1 - smoothstep(0, 0.1, k)) + 0.006 * Math.sin(Math.PI * smoothstep(0.03, 0.34, k)));
    band(c, 'trim', 'torso', hem - 0.002, t.m('hips', 0.045), O - 0.01, 0.005);
    const wrist = arm.m('wrist', -0.01);
    sleeves(c, 'main', wrist, (k) => O - 0.006 + 0.004 * Math.sin(Math.PI * k) + 0.005 * Math.sin(Math.PI * smoothstep(0.7, 0.97, k)) - 0.006 * smoothstep(0.88, 1, k), 0.006, 0.0045);
    cuffs(c, 'trim', wrist, O - 0.012, 0.035, 0.005);
    // kangaroo pocket
    c.loft('pocket', 'torso', {
      from: t.m('hips', 0.05),
      to: t.m('waist', 0.02),
      theta: [FRONT - 0.62, FRONT + 0.62],
      steps: 6,
      cols: 10,
      offset: (k, th, tt) => O + 0.003 + ease(th, tt) + 0.016 * Math.pow(near(th, FRONT, 0.62), 0.4) * Math.pow(Math.sin(Math.PI * k), 0.35),
    });
    // the hood, lying on the back, and its thick rim around the neck
    t.surf(t.m('collar', -0.005), BACK, _p, _n);
    const w = t.ring(t.m('shoulder')).r[0];
    const chest = c.rigid('Chest');
    ball(c.m('main'), xf([0, _p.y + 0.012, _p.z - 0.03], [0.5, 0, 0], [w * 0.74, 0.062, 0.058]), chest, {
      rows: 10,
      cols: 16,
      warp: (q) => {
        // a soft sagging pouch: flat against the back, heavier at the bottom
        if (q.z > 0) q.z *= 0.5;
        q.y -= 0.25 * (1 - q.x * q.x);
      },
    });
    c.loft('main', 'torso', {
      from: (th) => neck(th) - 0.016 / t.length,
      to: (th) => neck(th) + (0.014 + 0.012 * near(th, BACK, 1.6)) / t.length,
      steps: 6,
      lipEnd: 0.012,
      offset: (k, th) => O - 0.004 + (0.012 + 0.01 * near(th, BACK, 1.8)) * Math.sqrt(Math.sin(Math.PI * Math.min(1, k * 1.15))),
    });
    // drawstrings
    for (const sgn of [1, -1]) {
      const pts: Vector3[] = [];
      for (let i = 0; i <= 5; i++) {
        const tt = neck(FRONT) - (0.004 + i * 0.02) / t.length;
        t.surf(tt, FRONT + sgn * (0.2 - 0.012 * i), _p, _n);
        pts.push(_p.clone().addScaledVector(_n, O + 0.005));
      }
      const tips = skinAt(t, neck(FRONT) - 0.06 / t.length);
      sweep(c.m('trim'), pts, (f) => (f > 0.86 ? 0.0052 : 0.003), tips, { caps: true, cols: 6 });
    }
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.0), c.t.torso.m('collar', -0.04)), ...armCover(c.t.armL.m('wrist', -0.01))],
});

/** The shared build of jacket, vest and coat: an open-front shell over a shirt. */
function openFront(
  c: Ctx,
  o: { hem: number; gap: number; offset: number; sleeveTo?: number; sleeveOffset?: number; line?: Line; shirtSleeves?: number; collar?: number; hemBand?: boolean; cuffChannel?: string; ease?: (theta: number, t: number) => number; rows?: number; shirtFront?: number; shirtTail?: boolean },
): void {
  const t = c.t.torso;
  const arm = c.t.armL;
  const shirtNeck = neckline(c, 0.004);
  // the shirt underneath
  if (o.shirtFront) {
    // only what shows: the front panel in the opening, and the tail below a short jacket
    bodice(c, 'shirt', t.m('hips', 0.035), shirtNeck, LAYER.top - 0.001, [FRONT - o.shirtFront, FRONT + o.shirtFront], 28, 8);
    if (o.shirtTail) c.loft('shirt', 'torso', { from: t.m('hips', 0.035), to: o.hem + 0.03 / t.length, steps: 5, offset: LAYER.top - 0.001, lipStart: 0.007 });
  } else bodice(c, 'shirt', t.m('hips', 0.035), shirtNeck, LAYER.top - 0.001);
  collarTrim(c, 'shirt', shirtNeck, LAYER.top - 0.001, 0.012);
  placket(c, 'shirt', t.m('hips', 0.04), shirtNeck(FRONT) - 0.012 / t.length, LAYER.top - 0.001);
  if (!o.collar) {
    // the shirt's own turned-down collar, open at the throat
    c.loft('shirt', 'torso', {
      from: t.m('neckBase', -0.03),
      to: t.m('neckBase', 0.016),
      theta: [FRONT + 0.1, FRONT + TAU - 0.1],
      steps: 6,
      lipStart: 0.005,
      offset: (k, thh) => LAYER.top + (0.012 + 0.012 * near(thh, FRONT, 0.9)) * Math.pow(1 - k, 1.5) + 0.002 * k,
    });
  }
  if (o.shirtSleeves) {
    sleeves(c, 'shirt', o.shirtSleeves, (k) => LAYER.top - 0.002 + 0.004 * Math.sin(Math.PI * Math.pow(k, 1.6)), 0.006, 0.003);
    cuffs(c, 'shirt', o.shirtSleeves, LAYER.top - 0.003, 0.03, 0.004);
  }
  const line: Line = o.line ?? (() => t.m('neckBase', -0.012));
  const th: [number, number] = [FRONT + o.gap, FRONT + TAU - o.gap];
  const ez = o.ease ?? (() => 0);
  bodice(c, 'main', o.hem, line, (_k, thh, tt) => o.offset + ez(thh, tt), th, o.rows ?? 28);
  frontEdges(c, 'main', o.hem, line, o.gap, o.offset, LAYER.top, ez, o.rows ?? 28);
  if (o.hemBand) band(c, 'trim', 'torso', o.hem, o.hem + 0.045 / t.length, o.offset - 0.002, 0.005, { theta: th, offset: (k, thh, tt) => o.offset - 0.002 + ez(thh, tt) + 0.005 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
  if (o.sleeveTo) {
    const so = o.sleeveOffset ?? o.offset - 0.005;
    sleeves(c, 'main', o.sleeveTo, (k) => so + 0.003 * Math.sin(Math.PI * k), 0.006, 0.004);
    cuffs(c, o.cuffChannel ?? 'trim', o.sleeveTo, so - 0.001, 0.034, 0.005);
  }
  if (o.collar) {
    // a turned-down collar: stands at the neck, rolls outward, open at the front
    const cg = o.gap * 0.55;
    c.loft('trim', 'torso', {
      from: (thh) => t.m('neckBase', -0.036 - 0.03 * near(thh, FRONT, 1.1)),
      to: t.m('neckBase', 0.016),
      theta: [FRONT + cg, FRONT + TAU - cg],
      steps: 6,
      lipStart: 0.005,
      // the leaf lies on the shoulders; only its fold stands a little proud of the neck
      offset: (k, thh) => o.offset - 0.003 + 0.35 * o.collar! * Math.sin(Math.PI * Math.pow(k, 0.8)) * (1 + 0.4 * near(thh, FRONT, 1.2)) + 0.003 * k,
    });
  }
  void arm;
}

registerPart({
  id: 'jacket',
  slot: 'top',
  label: 'Bomber jacket',
  tags: ['outer', 'open', 'ease'],
  channels: {
    main: { label: 'Jacket', color: '#5c4630', kind: 'leather' },
    trim: { label: 'Collar & ribbing', color: '#2e2a26', kind: 'knit' },
    shirt: { label: 'Shirt', color: '#e7e3da' },
    zip: { label: 'Zip', color: '#b8b4a8', kind: 'metal' },
  },
  build(c) {
    const t = c.t.torso;
    const O = LAYER.outer;
    const gap = 0.3;
    const hem = t.m('belt', -0.02);
    const ease = torsoEase(c);
    openFront(c, { hem, gap, offset: O, sleeveTo: c.t.armL.m('wrist', -0.012), sleeveOffset: O - 0.004, collar: 0.02, hemBand: true, ease, rows: 22, shirtFront: gap + 0.5, shirtTail: true });
    // zip tape down both edges, with the pull hanging at the bottom of one
    const zipTop = t.m('neckBase', -0.02);
    for (const s of [1, -1]) ridge(c, 'zip', 'torso', hem, zipTop, FRONT + s * (gap + 0.03), 0.03, (_k, th, tt) => O + ease(th, tt), 0.0012, 30);
    t.surf(hem + 0.05 / t.length, FRONT + gap + 0.03, _p, _n);
    ball(c.m('zip'), facing(_p.clone().addScaledVector(_n, O + 0.004), _n, [0.004, 0.011, 0.002]), skinAt(t, hem), { rows: 4, cols: 6 });
    weltPockets(c, 'trim', t.m('belt', 0.07), (th, tt) => O + ease(th, tt) + 0.0005, 0.62, 0.26);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.035), c.t.torso.m('collar', -0.025)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'vest',
  slot: 'top',
  label: 'Waistcoat',
  tags: ['outer', 'open'],
  channels: { main: { label: 'Vest', color: '#6e3b2f' }, shirt: { label: 'Shirt', color: '#efe9dc' }, trim: { label: 'Buttons', color: '#d2b56a', kind: 'metal' } },
  build(c) {
    const t = c.t.torso;
    const O = LAYER.outer - 0.004;
    const line = strapLine(c, 0.13, 0.11, 0.0);
    // the front hem dips to two points, like a tailored waistcoat
    openFront(c, { hem: t.m('belt', -0.015), gap: 0.16, offset: O, line, shirtSleeves: c.t.armL.m('wrist', -0.012), rows: 22 });
    buttons(c, 'trim', t.m('belt', 0.02), t.m('ribs', 0.03), 3, FRONT - 0.2, O + 0.001);
    weltPockets(c, 'main', t.m('belt', 0.05), O + 0.0005, 0.42, 0.3);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.035), c.t.torso.m('collar', -0.025)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'coat',
  slot: 'top',
  label: 'Long coat',
  tags: ['outer', 'open', 'skirted'],
  channels: { main: { label: 'Coat', color: '#3c4350', kind: 'felt' }, trim: { label: 'Collar & cuffs', color: '#2a2f39' }, shirt: { label: 'Shirt', color: '#d8d2c4' }, buttons: { label: 'Buttons', color: '#b9a36a', kind: 'metal' } },
  build(c) {
    const t = c.t.torso;
    const O = LAYER.outer;
    const gap = 0.26;
    const waistY = t.sOf(t.m('waist', -0.02));
    openFront(c, { hem: t.m('waist', -0.03), gap, offset: O, sleeveTo: c.t.armL.m('wrist', -0.012), sleeveOffset: O - 0.004, collar: 0.03, rows: 18, shirtFront: gap + 0.5 });
    // tails to the knee, open at the front
    skirt(c, 'main', { top: waistY, hem: c.d.hipY - c.d.legU - 0.02, offset: O, flare: 0.26, theta: [FRONT + gap, FRONT + TAU - gap], pleats: 5, pleatDepth: 0.012, cols: 36, stiff: 0.15, clear: 0.034 });
    band(c, 'trim', 'torso', t.m('waist', -0.045), t.m('waist', 0.0), O - 0.001, 0.005, { theta: [FRONT + gap, FRONT + TAU - gap] });
    buttons(c, 'buttons', t.m('waist', 0.03), t.m('chest', -0.02), 3, FRONT + gap + 0.09, O + 0.001, 0.009);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.035), c.t.torso.m('collar', -0.025)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

// ---- armour -------------------------------------------------------------------------

registerPart({
  id: 'plate',
  slot: 'top',
  label: 'Plate armour',
  tags: ['armor', 'skirted'],
  channels: {
    main: { label: 'Plate', color: '#9aa3ad', kind: 'metal' },
    trim: { label: 'Trim', color: '#c9a94e', kind: 'metal' },
    under: { label: 'Mail / cloth', color: '#4b505a' },
  },
  build(c) {
    const t = c.t.torso;
    const arm = c.t.armL;
    const A = LAYER.armor;
    // gambeson: sleeves and the strip between cuirass and trousers
    const wrist = arm.m('wrist', -0.012);
    sleeves(c, 'under', wrist, LAYER.top - 0.003);
    cuffs(c, 'under', wrist, LAYER.top - 0.003, 0.03, 0.003);
    c.loft('under', 'torso', { from: t.m('hips', 0.03), to: t.m('waist', 0.0), offset: LAYER.top, lipStart: 0.006 });
    // cuirass with a keel down the breastplate
    c.loft('main', 'torso', {
      from: t.m('belt', 0.0),
      to: t.m('collar', 0.004),
      rows: 34,
      lipStart: 0.01,
      lipEnd: 0.008,
      offset: (k, th) => A + 0.009 * near(th, FRONT, 0.55) * Math.sin(Math.PI * Math.min(1, k * 1.1)) + 0.006 * smoothstep(0.25, 0, k),
    });
    band(c, 'trim', 'torso', t.m('belt', -0.004), t.m('belt', 0.03), A + 0.004, 0.006);
    // gorget
    c.loft('main', 'torso', { from: t.m('collar', -0.01), to: t.m('neckBase', 0.02), steps: 5, lipEnd: 0.008, offset: (k) => A - 0.016 + 0.012 * (1 - k) + 0.008 * k * k });
    band(c, 'trim', 'torso', t.m('neckBase', 0.006), t.m('neckBase', 0.024), A - 0.011, 0.004);
    // tassets
    const top = t.sOf(t.m('belt', 0.012));
    const shape = { top, hem: c.d.hipY - 0.12, offset: A - 0.002, flare: 0.16, pleats: 8, pleatDepth: 0.012, stiff: 0.35, rows: 5, clear: 0.036 };
    skirt(c, 'main', shape);
    skirt(c, 'trim', { ...shape, range: [0.8, 1], extra: 0.003 });
    // pauldrons: a domed plate over each shoulder, with a smaller lame on the upper arm
    const r = arm.ring(arm.m('shoulder')).r[2];
    const d = c.d;
    c.sides((_side, sgn, bone) => {
      const mix = new Float32Array(BONE_COUNT) as Skin;
      mix[BONE_INDEX[bone('UpperArm')]] = 0.6;
      mix[BONE_INDEX[bone('Shoulder')]] = 0.4;
      const R = r + A + 0.012;
      const dome = (q: Vector3) => {
        if (q.y < 0) q.y *= 0.45;
      };
      ball(c.m('main'), xf([sgn * (d.shX + 0.008), d.shoulderY + 0.012, 0], [0, 0, -sgn * 0.22], [R * 1.12, R * 0.98, R * 1.12]), mix, { rows: 10, cols: 16, warp: dome });
      ball(c.m('trim'), xf([sgn * (d.shX + 0.008), d.shoulderY + 0.012 + R * 0.86, 0], [0, 0, -sgn * 0.22], [R * 0.2, R * 0.16, R * 0.2]), mix, { rows: 4, cols: 8 });
      c.loft('main', c.tube('arm', sgn > 0 ? 'L' : 'R'), {
        from: arm.m('shoulder', 0.035),
        to: arm.m('bicep', 0.035),
        steps: 6,
        lipStart: 0.008,
        lipEnd: 0.008,
        offset: (k) => A - 0.008 - 0.008 * k,
      });
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.03), c.t.torso.m('collar', -0.02)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

// ---- long garments ------------------------------------------------------------------

registerPart({
  id: 'robe',
  slot: 'top',
  label: 'Robe',
  tags: ['outer', 'skirted'],
  channels: { main: { label: 'Cloth', color: '#4a3a7a' }, trim: { label: 'Trim', color: '#d9b95a' }, sash: { label: 'Sash', color: '#8c2f3f' } },
  build(c) {
    const t = c.t.torso;
    const arm = c.t.armL;
    const O = LAYER.outer - 0.003;
    const neck = vneck(c, 0.07, 0.6);
    const waist = t.m('waist', -0.03);
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, O);
    collarTrim(c, 'trim', neck, O, 0.02);
    const shape = { top: t.sOf(waist), hem: 0.06, offset: O, flare: 0.42, pleats: 6, pleatDepth: 0.03, cols: 40, clear: 0.034 };
    skirt(c, 'main', shape);
    skirt(c, 'trim', { ...shape, range: [0.94, 1], extra: 0.003 });
    // sash with a knot and two hanging ends
    band(c, 'sash', 'torso', t.m('waist', -0.055), t.m('waist', 0.02), O, 0.007);
    t.surf(t.m('waist', -0.018), FRONT - 0.45, _p, _n);
    const knot = _p.clone().addScaledVector(_n, O + 0.012);
    ball(c.m('sash'), facing(knot, _n, [0.022, 0.026, 0.014]), skinAt(t, t.m('waist', -0.018)), { rows: 5, cols: 8 });
    for (const dx of [-0.012, 0.014]) {
      const pts = [0, 0.05, 0.1, 0.15 + dx].map((dy) => knot.clone().add(new Vector3(dx * (1 + dy * 8), -dy, 0.004 + dy * 0.12)));
      sweep(c.m('sash'), pts, () => [0.005, 0.016], c.rigid('Hips'), { caps: true, cols: 6, up: new Vector3(0, 0, 1) });
    }
    // bell sleeves: wide at the wrist and hanging low
    const end = arm.m('wrist', 0.0);
    const bell = (k: number, th: number) => O - 0.006 + 0.03 * k * k + 0.075 * Math.pow(k, 2.2) * near(th, 270 * DEG, 1.7);
    sleeves(c, 'main', end, bell, 0.008);
    c.sides((side) =>
      c.loft('trim', c.tube('arm', side), { from: end - 0.03 / arm.length, to: end + 0.002 / arm.length, steps: 3, offset: (k, th) => bell(0.94 + 0.06 * k, th) + 0.003 }),
    );
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.085)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', 0))],
});

registerPart({
  id: 'tunic',
  slot: 'top',
  label: 'Tunic',
  tags: ['skirted'],
  channels: {
    main: { label: 'Cloth', color: '#5d7f4a' },
    trim: { label: 'Trim', color: '#d8c48a' },
    belt: { label: 'Belt', color: '#4a3524', kind: 'leather' },
    buckle: { label: 'Buckle', color: '#c9b37a', kind: 'metal' },
  },
  build(c) {
    const t = c.t.torso;
    const O = LAYER.top + 0.002;
    const neck = vneck(c, 0.045, 0.45);
    const waist = t.m('waist', -0.03);
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, O);
    collarTrim(c, 'trim', neck, O, 0.014);
    const shape = { top: t.sOf(waist), hem: c.d.hipY - 0.2, offset: O, flare: 0.2, pleats: 6, pleatDepth: 0.014, cols: 36, clear: 0.042, bloom: 0.012 };
    skirt(c, 'main', shape);
    skirt(c, 'trim', { ...shape, range: [0.86, 1], extra: 0.003 });
    const end = c.t.armL.m('bicep', 0.045);
    sleeves(c, 'main', end, (k) => O + 0.012 * k * k, 0.007);
    cuffs(c, 'trim', end, O + 0.011, 0.022, 0.003);
    band(c, 'belt', 'torso', t.m('waist', -0.05), t.m('waist', -0.012), O + 0.001, 0.005);
    buckle(c, 'buckle', t.m('waist', -0.031), O + 0.006);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.03), c.t.torso.m('collar', -0.06)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('bicep', 0.045))],
});

registerPart({
  id: 'dress',
  slot: 'top',
  label: 'Dress',
  tags: ['skirted'],
  channels: { main: { label: 'Fabric', color: '#c2456b' }, trim: { label: 'Ribbon & hem', color: '#f3e3c8' } },
  build(c) {
    const t = c.t.torso;
    const O = LAYER.top;
    const line = strapLine(c, 0.12, 0.075, 0.05);
    const waist = t.m('waist', -0.02);
    underBriefs(c, 'main');
    bodice(c, 'main', waist, line, O);
    collarTrim(c, 'trim', line, O, 0.008);
    const shape = { top: t.sOf(waist), hem: c.d.hipY - c.d.legU + 0.03, offset: O, flare: 0.6, pleats: 10, pleatDepth: 0.03, clear: 0.03 };
    skirt(c, 'main', shape);
    skirt(c, 'trim', { ...shape, range: [0.92, 1], extra: 0.003 });
    // ribbon at the waist, tied in a bow at the back
    band(c, 'trim', 'torso', t.m('waist', -0.04), t.m('waist', 0.0), O, 0.005);
    t.surf(t.m('waist', -0.02), BACK, _p, _n);
    const s = skinAt(t, t.m('waist', -0.02));
    const at = _p.clone().addScaledVector(_n, O + 0.012);
    for (const sgn of [1, -1])
      ball(c.m('trim'), facing(at.clone().add(new Vector3(sgn * 0.034, 0.004, 0)), _n, [0.034, 0.022, 0.012], sgn * 0.25), s, {
        rows: 6,
        cols: 10,
        warp: (q) => {
          const pinch = 0.35 + 0.65 * Math.abs(q.x - sgn * -1) * 0.5;
          q.y *= pinch;
          q.z *= pinch;
        },
      });
    ball(c.m('trim'), facing(at, _n, [0.012, 0.014, 0.012]), s, { rows: 5, cols: 8 });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('waist', -0.02), c.t.torso.m('chest', -0.04)), ...underBriefsCovers(c)],
});
