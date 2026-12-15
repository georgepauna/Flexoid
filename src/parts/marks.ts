import { Vector3 } from 'three';
import { skinForm } from '../body/body';
import type { Skin } from '../core/bones';
import { sweep } from '../core/builder';
import { DEG, lerp, TAU } from '../core/math';
import type { TubeName } from '../core/rig';
import { Ctx, registerPart } from './types';
import { BACK, FRONT, skinAt, Stroke } from './util';
import { filed } from './worlds';

const _p = new Vector3(), _n = new Vector3();

/**
 * What is on the skin itself: seams, paint. It is drawn a hair over the bare body and nowhere else: the slot is built
 * last, so a part of it knows what the clothes cover (`Ctx.under`), and a line that runs in under a hem stops there.
 */

/** How far over the skin a mark lies. */
export const ON_SKIN = 0.0006;

/** The stretches of `lo`..`hi` along a tube that are bare. */
export function bare(c: Ctx, tube: TubeName, lo: number, hi: number): [number, number][] {
  let out: [number, number][] = [[lo, hi]];
  for (const cv of c.under) {
    if (cv.tube !== tube) continue;
    out = out.flatMap(([a, b]): [number, number][] => (cv.to <= a || cv.from >= b ? [[a, b]] : [...(cv.from > a ? [[a, cv.from] as [number, number]] : []), ...(cv.to < b ? [[cv.to, b] as [number, number]] : [])]));
  }
  return out;
}

/**
 * Lines on the skin, each from (t0, theta0) to (t1, theta1) on a tube: drawn where the body is bare, on the skin as the
 * body has it (over its muscle), and a ring round a limb only if the limb is bare there.
 */
export function skinLines(c: Ctx, channel: string, tube: TubeName, list: Stroke[], width = 0.0021): void {
  const tb = c.t[tube], form = skinForm(c, tube);
  const line = (t0: number, t1: number, a0: number, a1: number, ring: boolean): void => {
    // (short runs: the line keeps to a round limb and to the swell of a muscle)
    const n = ring ? (tube === 'torso' ? 44 : 28) : Math.max(6, Math.round((Math.abs(t1 - t0) * tb.length + Math.abs(a1 - a0) * 0.06) / 0.008));
    const pts: Vector3[] = [], skins: Skin[] = [];
    for (let i = 0; i < n + (ring ? 0 : 1); i++) {
      const t = lerp(t0, t1, i / n), th = lerp(a0, a1, i / n);
      tb.surf(t, th, _p, _n);
      form(_p, th, t);
      pts.push(_p.clone().addScaledVector(_n, ON_SKIN));
      skins.push(skinAt(tb, t));
    }
    sweep(c.m(channel), pts, width, (_q, f) => skins[Math.min(skins.length - 1, Math.round(f * n))], { cols: 4, caps: !ring, closed: ring });
  };
  for (const [t0, t1, a0, a1] of list) {
    const lo = Math.min(t0, t1), hi = Math.max(t0, t1);
    if (hi - lo < 1e-6) {
      if (!c.under.some((cv) => cv.tube === tube && cv.from < lo + 1e-4 && cv.to > lo - 1e-4)) line(t0, t1, a0, a1, Math.abs(Math.abs(a1 - a0) - TAU) < 1e-6);
      continue;
    }
    for (const [a, b] of bare(c, tube, lo, hi)) {
      if (b - a < 0.012) continue;
      const f0 = (a - t0) / (t1 - t0), f1 = (b - t0) / (t1 - t0);
      line(lerp(t0, t1, f0), lerp(t0, t1, f1), lerp(a0, a1, f0), lerp(a0, a1, f1), false);
    }
  }
}

/**
 * A patch of paint on the skin: between two angles, `from`..`to` along the tube (either may lean with the angle, for a
 * slash), drawn only if the body is bare there.
 */
export function skinPatch(c: Ctx, channel: string, tube: TubeName, from: number | ((theta: number) => number), to: number | ((theta: number) => number), theta: [number, number], cols = 8): void {
  const tb = c.t[tube], form = skinForm(c, tube), at = (f: typeof from, th: number) => (typeof f === 'number' ? f : f(th));
  const lo = Math.min(at(from, theta[0]), at(from, theta[1])), hi = Math.max(at(to, theta[0]), at(to, theta[1]));
  if (c.under.some((cv) => cv.tube === tube && cv.from < hi && cv.to > lo)) return;
  // (each point is put on the skin as the body has it, and then a hair over it; rows close enough to keep to a kneecap)
  c.loft(channel, tube, { from, to, theta, steps: Math.max(3, Math.min(18, Math.round(((hi - lo) * tb.length) / 0.005))), cols, tear: false, warp: (p, _k, th, t) => (tb.surf(t, th, _p, _n), form(_p, th, t), p.copy(_p).addScaledVector(_n, ON_SKIN + 0.0005)) });
}

/** A ring round a tube at `t`. */
const ring = (t: number): Stroke => [t, t, 0, TAU];

/** The seams of a made body (`panels`): round every joint, down the breastbone and the back, across the belly, and from under each eye to the jaw. */
export function seams(c: Ctx, channel: string): void {
  const t = c.t.torso, arm = c.t.armL, leg = c.t.legL, head = c.t.head;
  // the trunk: the breastbone, the belly plate, the collar, and where the hips take the legs
  skinLines(c, channel, 'torso', [
    [t.m('collar', -0.04), t.m('waist', 0.02), FRONT, FRONT],
    ring(t.m('waist', 0.02)),
    ring(t.m('neckBase', -0.012)),
    [t.m('chest', 0.03), t.m('chest', 0.03), FRONT - 1.25, FRONT + 1.25],
    [t.m('collar', -0.03), t.m('hips', 0.06), BACK, BACK],
    [t.m('hips', 0.035), t.m('hips', -0.07), FRONT - 1.15, FRONT - 0.5],
    [t.m('hips', 0.035), t.m('hips', -0.07), FRONT + 1.15, FRONT + 0.5],
  ]);
  c.sides((side) => {
    const A = `arm${side}` as TubeName, G = `leg${side}` as TubeName;
    skinLines(c, channel, A, [ring(arm.m('shoulder', 0.045)), ring(arm.m('elbow', -0.022)), ring(arm.m('elbow', 0.026)), ring(arm.m('wrist', -0.022)), [arm.m('shoulder', 0.045), arm.m('elbow', -0.022), 90 * DEG, 90 * DEG]]);
    skinLines(c, channel, G, [ring(leg.m('thigh', -0.06)), ring(leg.m('knee', -0.04)), ring(leg.m('knee', 0.045)), ring(leg.m('ankle', -0.05)), [leg.m('knee', 0.045), leg.m('ankle', -0.05), FRONT, FRONT]]);
  });
  // the face plate: from under each eye down the cheek to the jaw, and a line across under the hair
  const e = head.m('eyes'), m = head.m('mouth');
  for (const s of [-1, 1]) skinLines(c, channel, 'head', [[e - 0.016 / head.length, m - 0.03 / head.length, FRONT + s * 0.52, FRONT + s * 0.44]], 0.0018);
}

registerPart({
  id: 'panels',
  slot: 'marks',
  ...filed('scifi'),
  label: 'Panel seams',
  about: 'The seams of a body that was made and not born: a line round every joint where one shell meets the next, one down the breastbone and one across the belly where the trunk opens, and on the face a line from under each eye down to the jaw. With a pale or a grey skin it is an android; the clothes hide most of it, as they are meant to.',
  walks: ['labourer', 'guard', 'learned', 'townsfolk', 'performer', 'rogue'],
  channels: { main: { label: 'Seams', color: '#2b3138', kind: 'plastic' } },
  build: (c) => seams(c, 'main'),
});

registerPart({
  id: 'joints',
  slot: 'marks',
  ...filed('scifi'),
  label: 'Exposed joints',
  about: 'A made body whose shells stop short of the joints: at the elbows, the wrists, the knees, the ankles and round the waist the dark ribbed sleeve of the workings shows between them, with every seam of the shells drawn as well. A cheaper android than the one with a whole skin, a labourer, a soldier, a thing nobody was meant to take for a person.',
  walks: ['labourer', 'guard', 'rogue', 'performer'],
  channels: { main: { label: 'Seams', color: '#2b3138', kind: 'plastic' }, joint: { label: 'Joints', color: '#3a4048', kind: 'rubber' } },
  build(c) {
    const t = c.t.torso, arm = c.t.armL, leg = c.t.legL;
    seams(c, 'main');
    // the sleeve at a joint, and two ribs round it
    const band = (tube: TubeName, a: number, b: number, cols: number) => {
      skinPatch(c, 'joint', tube, a, b, [0, TAU], cols);
      skinLines(c, 'main', tube, [ring(lerp(a, b, 0.34)), ring(lerp(a, b, 0.66))], 0.0016);
    };
    band('torso', t.m('waist', -0.028), t.m('waist', 0.02), 48);
    c.sides((side) => {
      const A = `arm${side}` as TubeName, G = `leg${side}` as TubeName;
      band(A, arm.m('elbow', -0.022), arm.m('elbow', 0.026), 20);
      band(A, arm.m('wrist', -0.04), arm.m('wrist', -0.022), 16);
      band(G, leg.m('knee', -0.04), leg.m('knee', 0.045), 28);
      band(G, leg.m('ankle', -0.075), leg.m('ankle', -0.05), 18);
    });
  },
});

registerPart({
  id: 'warpaint',
  slot: 'marks',
  ...filed('prehistoric ancient medieval renaissance wasteland'),
  label: 'War paint',
  about: 'Paint put on with two fingers before a fight or a feast: two bars across each cheek and one down the brow, two bands round each upper arm and two slashes over each side of the chest. Ochre, woad, soot or engine grease; what the clothes cover does not show.',
  walks: ['guard', 'rogue', 'labourer', 'performer', 'traveller'],
  channels: { main: { label: 'Paint', color: '#a3262a', kind: 'cloth' } },
  build(c) {
    const t = c.t.torso, arm = c.t.armL, head = c.t.head, H = head.length, L = t.length;
    const e = head.m('eyes'), br = head.m('brow');
    for (const s of [-1, 1]) {
      const cheek = (a: number, b: number): [number, number] => (s > 0 ? [FRONT + a, FRONT + b] : [FRONT - b, FRONT - a]);
      skinPatch(c, 'main', 'head', e - 0.034 / H, e - 0.022 / H, cheek(0.4, 0.86), 6);
      skinPatch(c, 'main', 'head', e - 0.054 / H, e - 0.042 / H, cheek(0.46, 0.8), 6);
      // the slashes lean down towards the breastbone
      const lean = (y: number) => (th: number) => t.m('chest', y) + (0.045 / L) * Math.abs(th - FRONT);
      skinPatch(c, 'main', 'torso', lean(0.0), lean(0.02), cheek(0.2, 0.8), 8);
      skinPatch(c, 'main', 'torso', lean(-0.04), lean(-0.02), cheek(0.25, 0.7), 8);
    }
    skinPatch(c, 'main', 'head', br + 0.012 / H, br + 0.05 / H, [FRONT - 0.07, FRONT + 0.07], 3);
    c.sides((side) => {
      for (const x of [0, 0.036]) skinPatch(c, 'main', `arm${side}` as TubeName, arm.m('bicep', x - 0.011), arm.m('bicep', x + 0.011), [0, TAU], 20);
    });
  },
});
