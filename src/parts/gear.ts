import { Matrix4, Vector3 } from 'three';
import { BONE_COUNT, BONE_INDEX, BoneName, Skin } from '../core/bones';
import { Sink, sweep } from '../core/builder';
import { angDiff, DEG, lerp, smoothstep, TAU } from '../core/math';
import { ball, box, cyl, xf } from '../core/prims';
import { Tube } from '../core/tube';
import { buckle as strapBuckle, onTorso, Pt, ribbon, smooth, torsoSkin } from './back';
import { buckle as wireBuckle, stud } from './boots';
import { topGap } from './capes';
import { napeAt } from './hair';
import { holster, pistol } from './things';
import { beltPouch } from './pockets';
import { ITEM } from '../carry';
import { belted } from './lie';
import { Ctx, registerPart, Side } from './types';
import { BACK, FRONT, INK, LAYER, piping, rivets, skinAt, skirt, spread, topEase, topLayer } from './util';
import { filed } from './worlds';

/**
 * Gear: everything strapped on over the clothes. Belts with pouches and
 * holsters, bandoliers and harnesses, a guard on one shoulder, wraps, bracers
 * and pads on the arms and legs. Each piece measures what is worn under it
 * and sits just outside, so any of it goes with any outfit.
 */

export const Y = new Vector3(0, 1, 0);

// ---- placing things ---------------------------------------------------------------

/** A point `off` above a tube's surface, with the normal there. */
export function on(tube: Tube, t: number, theta: number, off: number): Pt {
  const p = new Vector3();
  const n = new Vector3();
  tube.surf(t, theta, p, n);
  p.addScaledVector(n, off);
  return { p, n };
}

/** A frame lying on a surface: x across, y as near `up` as the surface allows, z straight out. */
export function frame(at: Pt, up: Vector3, lift = 0): Matrix4 {
  const z = at.n.clone().normalize();
  const y = up.clone().addScaledVector(z, -up.dot(z)).normalize();
  const x = new Vector3().crossVectors(y, z);
  return new Matrix4().makeBasis(x, y, z).setPosition(at.p.clone().addScaledVector(z, lift));
}
export const _sc = new Vector3();

export interface SlabOpts {
  /** 0.5 = a soft pillow, 0.85 = nearly a box. */
  square?: number;
  /** Wider at the top than the bottom by this fraction (negative: the other way). */
  taper?: number;
  rows?: number;
  cols?: number;
}

/**
 * A rounded slab lying on a surface: pouches, pads, plates, holsters. `w` is
 * its width across, `h` its height along `up`, `d` how far it stands out.
 */
export function slab(sink: Sink, at: Pt, up: Vector3, w: number, h: number, d: number, skin: Skin, o: SlabOpts = {}): void {
  const sq = o.square ?? 0.7;
  const taper = o.taper ?? 0;
  const m = frame(at, up).scale(_sc.set(w / 2, h / 2, d * sq));
  ball(sink, m, skin, {
    rows: o.rows ?? 6,
    cols: o.cols ?? 12,
    warp: (q) => {
      q.multiplyScalar(1 / Math.max(Math.abs(q.x), Math.abs(q.y), sq));
      if (taper) q.x *= 1 + taper * q.y;
    },
  });
}

/** A flat-faced plate. */
export function plate(sink: Sink, at: Pt, up: Vector3, w: number, h: number, d: number, skin: Skin): void {
  box(sink, frame(at, up, d / 2 - 0.002), [w, h, d + 0.004], skin);
}

/** A wire ring lying on a surface. */
export function ringOn(sink: Sink, at: Pt, r: number, wire: number, skin: Skin, squash = 1): void {
  const m = frame(at, Y, wire);
  const pts: Vector3[] = [];
  for (let i = 0; i < 12; i++) pts.push(new Vector3(Math.cos((i / 12) * TAU) * r, Math.sin((i / 12) * TAU) * r * squash, 0).applyMatrix4(m));
  sweep(sink, pts, wire, skin, { closed: true, cols: 5, up: at.n });
}

/** A spike standing on a surface. */
export function spike(sink: Sink, at: Pt, r: number, len: number, skin: Skin): void {
  const z = at.n.clone().normalize();
  const x = new Vector3().crossVectors(Math.abs(z.y) > 0.9 ? new Vector3(1, 0, 0) : Y, z).normalize();
  const m = new Matrix4().makeBasis(x, z, new Vector3().crossVectors(x, z)).setPosition(at.p.clone().addScaledVector(z, len / 2 - 0.001));
  cyl(sink, m, 0.0006, r, len, skin, 7);
}

/** A pouch with a flap and a snap. */
export function pouch(c: Ctx, body: string, flap: string, snap: string, at: Pt, up: Vector3, w: number, h: number, d: number, skin: Skin): void {
  const y = up.clone().addScaledVector(at.n, -up.dot(at.n)).normalize();
  slab(c.m(body), { p: at.p.clone().addScaledVector(at.n, d * 0.15), n: at.n }, up, w, h, d * 0.85, skin, { square: 0.74 });
  const fp = at.p.clone().addScaledVector(y, h * 0.23).addScaledVector(at.n, d * 0.36);
  slab(c.m(flap), { p: fp, n: at.n }, up, w * 1.07, h * 0.58, d * 0.82, skin, { square: 0.8, taper: 0.06 });
  stud(c.m(snap), at.p.clone().addScaledVector(y, h * 0.03).addScaledVector(at.n, d * 1.17), at.n, Math.min(w, h) * 0.085, skin);
}

export function mixSkin(...parts: [BoneName, number][]): Skin {
  const s = new Float32Array(BONE_COUNT) as Skin;
  for (const [b, w] of parts) s[BONE_INDEX[b]] = w;
  return s;
}

export type Gap = (theta: number, t: number) => number;
export const BARE = 0.0055;

/** A strap round a limb. */
export function strap(c: Ctx, channel: string, tube: Tube, t0: number, t1: number, gap: number | Gap, thick = 0.0036): void {
  const g = typeof gap === 'function' ? gap : () => gap as number;
  c.loft(channel, tube, { from: t0, to: t1, steps: 4, offset: (k, th, t) => g(th, t) + thick * Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.35) });
}

// ---- what is worn underneath ------------------------------------------------------

/** How far out a belt has to sit to lie on whatever covers the hips. */
export function waistGap(c: Ctx, apron = true): Gap {
  const b = c.wears('bottom');
  // a belt goes on over an apron; the apron itself asks without
  const more = apron && c.has('harness', 'apron') ? 0.0075 : 0;
  const under = (!b ? LAYER.under : c.has('bottom', 'armor') ? LAYER.armor + 0.006 : c.has('bottom', 'bulky') ? LAYER.bottom + 0.009 : LAYER.bottom + 0.004) + more;
  const top = c.wears('top');
  if (!top || c.has('top', 'cropped')) return () => under;
  const ease = topEase(c);
  const over = topLayer(c) + (c.has('top', 'skirted') ? 0.014 : 0.003) + more;
  return (th, t) => Math.max(under, over + ease(th, t));
}

/** Gap for things strapped to a leg. `low`: at or below the knee. */
export function legGap(c: Ctx, low = false): number {
  const b = c.wears('bottom');
  // bare skin carries muscle the tube does not know about: stay clear of it
  let g = BARE;
  if (b) {
    if (c.has('bottom', 'armor')) g = LAYER.armor + 0.004;
    else if (c.has('bottom', 'bulky')) g = LAYER.bottom + 0.012;
    else if (c.has('bottom', 'short')) g = low ? BARE : LAYER.bottom + 0.008;
    else if (c.has('bottom', 'trousers')) g = LAYER.bottom + 0.005;
  }
  return g;
}
/** The same on the shin, where a boot shaft may be in the way. */
export function shinGap(c: Ctx): number {
  const tall = c.has('boots', 'tall');
  return Math.max(legGap(c, true), tall ? LAYER.boot + 0.012 : 0);
}

/** Gap for things strapped to an arm. */
export function armGap(c: Ctx, fore = false): number {
  const top = c.wears('top');
  let g = BARE;
  if (top) {
    if (c.has('top', 'armor')) g = LAYER.armor + 0.006;
    else if (c.has('top', 'thicksleeves')) g = LAYER.outer + 0.007;
    else if (c.has('top', 'sleeves')) g = LAYER.top + 0.004;
    else if (c.has('top', 'halfsleeves') && !fore) g = LAYER.top + 0.004;
  }
  if (fore && c.has('gloves', 'cuffed')) g = Math.max(g, LAYER.boot + 0.012);
  return g;
}

// ---- belts ---------------------------------------------------------------------------

export interface BeltOpts {
  /** Height of the belt's middle (reference metres above the floor). */
  y: number;
  width: number;
  /** How far it hangs down on one side, and which side (an angle). */
  drop?: number;
  dropAt?: number;
  thick?: number;
  /** Extra gap, for a belt worn over another piece. */
  extra?: number;
}
export type BeltAt = (theta: number, lift?: number, dy?: number) => Pt;

/** A belt round the hips. Returns a locator for points on its outer face. */
export function belt(c: Ctx, channel: string, o: BeltOpts): BeltAt {
  const torso = c.t.torso;
  const gap = waistGap(c);
  const thick = o.thick ?? 0.0045;
  const extra = o.extra ?? 0;
  const yAt = (th: number) => o.y - (o.drop ?? 0) * (0.5 + 0.5 * Math.cos(th - (o.dropAt ?? 0)));
  const hw = o.width / 2 / torso.length;
  c.loft(channel, 'torso', {
    from: (th) => torso.tOf(yAt(th)) - hw,
    to: (th) => torso.tOf(yAt(th)) + hw,
    steps: 4,
    cols: 44,
    offset: (k, th, t) => gap(th, t) + extra + thick * Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.3),
  });
  return (th, lift = 0, dy = 0) => {
    const t = torso.tOf(yAt(th) + dy);
    return on(torso, t, th, gap(th, t) + extra + thick + lift);
  };
}
export const hipSkin = (c: Ctx, p: Vector3): Skin => skinAt(c.t.torso, c.t.torso.tOf(p.y));

/** A square frame buckle with a plate behind it. */
export function plateBuckle(c: Ctx, channel: string, at: Pt, w: number, h: number): void {
  const sk = hipSkin(c, at.p);
  plate(c.m(channel), at, Y, w * 0.82, h * 0.8, 0.004, sk);
  const m = frame(at, Y, 0.0055);
  const P = (x: number, y: number) => new Vector3((x * w) / 2, (y * h) / 2, 0).applyMatrix4(m);
  const k = 0.74;
  sweep(c.m(channel), [P(1, k), P(k, 1), P(-k, 1), P(-1, k), P(-1, -k), P(-k, -1), P(k, -1), P(1, -k)], 0.0042, sk, { closed: true, cols: 5, up: at.n });
  sweep(c.m(channel), [P(-0.1, 0.9), P(-0.1, -0.9)], 0.003, sk, { cols: 4, up: at.n });
}

registerPart({
  id: 'utility',
  slot: 'belt',
  ...filed('modern scifi wasteland'),
  keeps: { pouchL: ITEM, pouchR: ITEM },
  label: 'Utility belt',
  channels: {
    main: { label: 'Belt', color: '#33261c', kind: 'leather' },
    pouch: { label: 'Pouches', color: '#6b5335', kind: 'leather' },
    buckle: { label: 'Buckle & snaps', color: '#b5ad98', kind: 'metal' },
  },
  build(c) {
    const at = belt(c, 'main', { y: c.d.hipY + 0.07, width: 0.046 });
    plateBuckle(c, 'buckle', at(FRONT), 0.056, 0.05);
    // two pouches on the left hip, a bigger one on the right, a small one behind
    const list: [number, number, number, number][] = [
      [44, 0.05, 0.064, 0.028],
      [10, 0.06, 0.074, 0.032],
      [150, 0.07, 0.08, 0.034],
      [232, 0.05, 0.06, 0.026],
    ];
    for (const [deg, w, h, dp] of list) {
      const a = at(deg * DEG, 0, -0.014);
      pouch(c, 'pouch', 'main', 'buckle', a, Y, w, h, dp, hipSkin(c, a.p));
      // a hand goes to the one at each side
      if (deg === 10 || deg === 150) beltPouch(c, a, h, dp);
    }
    for (const deg of [72, 108, 126, 190, 212, 262, 290, 320]) {
      const a = at(deg * DEG);
      stud(c.m('buckle'), a.p, a.n, 0.0042, hipSkin(c, a.p));
    }
  },
});

registerPart({
  id: 'gunbelt',
  slot: 'belt',
  ...filed('steam machine frontier | modern wasteland'),
  label: 'Gun belt & holster',
  keeps: { thighR: 'pistol' },
  channels: {
    main: { label: 'Belts', color: '#4a3220', kind: 'leather' },
    holster: { label: 'Holster', color: '#33241a', kind: 'leather' },
    buckle: { label: 'Buckles', color: '#b5ad98', kind: 'metal' },
    shell: { label: 'Cartridges', color: '#b88f3c', kind: 'metal' },
    gun: { label: 'Pistol', color: '#3b3d42', kind: 'metal' },
    grip: { label: 'Grip', color: '#6e4a2c', kind: 'plastic' },
  },
  build(c) {
    const d = c.d;
    const level = belt(c, 'main', { y: d.hipY + 0.078, width: 0.03 });
    plateBuckle(c, 'buckle', level(FRONT), 0.036, 0.036);
    // the gun belt hangs low on the right hip
    const right = 180 * DEG;
    const slung = belt(c, 'main', { y: d.hipY + 0.07, width: 0.04, drop: 0.075, dropAt: right, extra: 0.0055 });
    const bk = slung(FRONT + 14 * DEG);
    wireBuckle(c.m('buckle'), bk.p, bk.n, slung(FRONT + 8 * DEG).p.sub(slung(FRONT + 20 * DEG).p).normalize(), 0.017, 0.024, hipSkin(c, bk.p), 0.0026);
    // a row of cartridges in loops on the left
    for (const th of spread(8 * DEG, 68 * DEG, 9)) {
      const a = slung(th, 0.0055);
      ball(c.m('shell'), frame(a, Y).scale(_sc.set(0.0058, 0.02, 0.0058)), hipSkin(c, a.p), { rows: 5, cols: 7 });
    }
    // holster strapped to the right thigh
    const leg = c.t.legR;
    const g = legGap(c);
    const th = right - 22 * DEG;
    const tH = leg.m('hip', 0.2);
    // stiff on the thigh, as the pistol's carry point is
    const sk = c.rigid('RightUpperLeg');
    const h = on(leg, tH, th, g + 0.004);
    const out = h.n.clone().setY(0).normalize();
    const fwd = new Vector3().crossVectors(Y, out);
    const at = (u: number, v: number, w: number) => h.p.clone().addScaledVector(fwd, u).addScaledVector(out, w).setY(h.p.y + v);
    // the pistol: muzzle down, the end of the slide and the grip standing out of the top where the hanging hand finds them
    const M = c.keep('thighR', { bone: 'RightUpperLeg', at: at(-0.0475, 0.107, 0.0135), y: fwd, z: new Vector3(0, -1, 0), pull: [0, 0, -0.15] }, (M) => pistol(c, 'gun', 'grip', M, sk));
    holster(c.m('holster'), M, sk, 0.2);
    strap(c, 'main', leg, leg.m('hip', 0.215), leg.m('hip', 0.243), g, 0.004);
    strap(c, 'main', leg, leg.m('hip', 0.27), leg.m('hip', 0.292), g, 0.004);
    for (const ds of [0.229, 0.281]) {
      const b = on(leg, leg.m('hip', ds), 90 * DEG + 0.25, g + 0.0045);
      wireBuckle(c.m('buckle'), b.p, b.n, new Vector3(1, 0, 0), 0.01, 0.013, skinAt(leg, leg.m('hip', ds)), 0.0018);
    }
    // the drop strap from the belt
    const a = slung(th);
    const hips = hipSkin(c, a.p);
    const topP = h.p.clone().add(new Vector3(0, 0.085, 0));
    sweep(c.m('main'), [a.p, a.p.clone().lerp(topP, 0.5).addScaledVector(a.n, 0.004), topP], () => [0.014, 0.003], (_q, f) => (f < 0.4 ? hips : sk), { cols: 6, up: a.n });
    stud(c.m('buckle'), at(0.004, 0.035, 0.0305), out, 0.006, sk);
  },
});

registerPart({
  id: 'wrap',
  slot: 'belt',
  ...filed('prehistoric ancient medieval-steam wasteland'),
  keeps: { pouchR: ITEM },
  label: 'Hip wrap',
  channels: {
    main: { label: 'Belt', color: '#2e2620', kind: 'leather' },
    cloth: { label: 'Cloth', color: '#8a2f24', kind: 'cloth' },
    buckle: { label: 'Buckle', color: '#b79a54', kind: 'metal' },
    pouch: { label: 'Pouch', color: '#5d4a33', kind: 'leather' },
  },
  build(c) {
    const d = c.d;
    const torso = c.t.torso;
    const y = d.hipY + 0.072;
    const g = waistGap(c)(0, torso.tOf(y));
    // a torn length of cloth knotted round the hips, hanging down the left leg
    const cloth = { top: y + 0.012, hem: d.hipY - 0.34, offset: g + 0.005, flare: 0.1, theta: [-95 * DEG, 78 * DEG] as [number, number], clear: 0.026, stiff: 0.25, rows: 16, cols: 30 };
    skirt(c, 'cloth', { ...cloth, hemFn: (th) => 0.07 * Math.sin(th * 2.6 + 0.6) + 0.035 * Math.sin(th * 8 + 1) + 0.16 * smoothstep(20 * DEG, 78 * DEG, th) });
    const at = belt(c, 'main', { y, width: 0.04, extra: 0.008 });
    const b = at(FRONT - 12 * DEG);
    ringOn(c.m('buckle'), b, 0.021, 0.0046, hipSkin(c, b.p));
    stud(c.m('buckle'), b.p.clone().addScaledVector(b.n, 0.002), b.n, 0.008, hipSkin(c, b.p));
    const a = at(146 * DEG, 0, -0.012);
    pouch(c, 'pouch', 'main', 'buckle', a, Y, 0.062, 0.07, 0.03, hipSkin(c, a.p));
    beltPouch(c, a, 0.07, 0.03);
  },
});

registerPart({
  id: 'heavy',
  slot: 'belt',
  ...filed('prehistoric ancient medieval-steam wasteland'),
  label: 'Studded belt',
  channels: {
    main: { label: 'Belt', color: '#28211d', kind: 'leather' },
    buckle: { label: 'Buckle & studs', color: '#c2b48a', kind: 'metal' },
    inlay: { label: 'Buckle inlay', color: '#8b2a22', kind: 'plastic' },
  },
  build(c) {
    const at = belt(c, 'main', { y: c.d.hipY + 0.07, width: 0.058, thick: 0.005 });
    // an oversized oval buckle
    const b = at(FRONT);
    const sk = hipSkin(c, b.p);
    slab(c.m('buckle'), b, Y, 0.098, 0.076, 0.0075, sk, { square: 0.4, rows: 8, cols: 18 });
    slab(c.m('inlay'), { p: b.p.clone().addScaledVector(b.n, 0.0125), n: b.n }, Y, 0.058, 0.04, 0.006, sk, { square: 0.5, rows: 6, cols: 14 });
    ringOn(c.m('buckle'), { p: b.p.clone().addScaledVector(b.n, 0.0115), n: b.n }, 0.036, 0.0036, sk, 0.74);
    for (const th of [...spread(0, 62 * DEG, 5), ...spread(118 * DEG, 180 * DEG, 5), ...spread(205 * DEG, 335 * DEG, 8)]) {
      for (const dy of [-0.014, 0.014]) {
        const a = at(th, 0, dy);
        stud(c.m('buckle'), a.p, a.n, 0.0048, hipSkin(c, a.p), 0.004);
      }
    }
  },
});

registerPart({
  id: 'chain',
  slot: 'belt',
  label: 'Chain belt',
  about: 'A length of heavy chain slung low on one hip and shut with a padlock, its loose end hanging beside it: a raider, a punk, a cultist of the wastes, a prisoner who kept what held him.',
  walks: ['rogue', 'labourer', 'performer'],
  channels: { main: { label: 'Chain', color: '#8f9296', kind: 'metal' }, lock: { label: 'Padlock', color: '#b08a3a', kind: 'metal' } },
  build(c) {
    // a length of chain slung low on one hip and shut with a padlock, its loose end hanging beside it
    const at = belt(c, 'main', { y: c.d.hipY + 0.065, width: 0.007, thick: 0.003, drop: 0.03, dropAt: 0 });
    for (let i = 0; i < 36; i++) {
      const a = at((i * TAU) / 36, 0.002);
      ringOn(c.m('main'), a, 0.0155, 0.0034, hipSkin(c, a.p), i % 2 ? 0.22 : 0.66);
    }
    const b = at(FRONT, 0, -0.016), sk = belted(c, 'BeltFront', b.p.y + 0.012, 0.012);
    slab(c.m('lock'), b, Y, 0.03, 0.03, 0.009, sk(b.p), { square: 0.6, rows: 6, cols: 10 });
    ringOn(c.m('lock'), at(FRONT, 0.003, 0.004), 0.009, 0.0028, hipSkin(c, b.p), 1.2);
    for (let j = 1; j <= 4; j++) {
      const a = at(FRONT + 0.3, 0.002, -j * 0.021);
      ringOn(c.m('main'), a, 0.008, 0.0032, sk(a.p), j % 2 ? 1.8 : 0.5);
    }
  },
});

// ---- harnesses ---------------------------------------------------------------------

/** A loop slung from one shoulder to the far side of the body. Returns a locator along it. */
export function sling(c: Ctx, o: { hi: number; lo: number; top: number; extra?: number }): (theta: number, lift?: number) => Pt {
  const gap = topGap(c) + (c.has('cape') ? 0.016 : 0.003) + (o.extra ?? 0);
  const yc = (o.hi + o.lo) / 2;
  const A = (o.hi - o.lo) / 2;
  return (th, lift = 0) => onTorso(c, th, yc + A * Math.cos(th - o.top), gap + lift);
}
export function slingStrap(c: Ctx, channel: string, at: (theta: number) => Pt, halfW: number, thick = 0.004): void {
  const N = c.n(46);
  const pts: Pt[] = [];
  for (let i = 0; i < N; i++) pts.push(at((i / N) * TAU));
  ribbon(c.m(channel), pts, halfW, thick, torsoSkin(c), true);
}

registerPart({
  id: 'bandolier',
  slot: 'harness',
  ...filed('steam-modern wasteland'),
  label: 'Bandolier',
  channels: {
    main: { label: 'Strap', color: '#4a3524', kind: 'leather' },
    shell: { label: 'Shells', color: '#a8322a', kind: 'plastic' },
    brass: { label: 'Brass & buckle', color: '#b88f3c', kind: 'metal' },
    pouch: { label: 'Pouch', color: '#6b5335', kind: 'leather' },
  },
  build(c) {
    const d = c.d;
    const top = 172 * DEG;
    const at = sling(c, { hi: d.shoulderY + 0.046, lo: d.hipY + 0.11, top });
    slingStrap(c, 'main', at, 0.024);
    const skin = torsoSkin(c);
    // shotgun shells across the chest: a red case with a brass head
    for (const th of spread(138 * DEG, 62 * DEG, 10)) {
      const a = at(th, 0.0035);
      const tan = at(th + 0.03).p.sub(at(th - 0.03).p).normalize();
      const side = new Vector3().crossVectors(a.n, tan).normalize();
      if (side.y < 0) side.negate();
      const sk = skin(a.p).slice() as Skin;
      const m = new Matrix4().makeBasis(tan, side, a.n).setPosition(a.p.clone().addScaledVector(a.n, 0.0055));
      cyl(c.m('shell'), m.clone().multiply(new Matrix4().makeTranslation(0, 0.004, 0)), 0.0062, 0.0062, 0.03, sk, 8);
      cyl(c.m('brass'), m.clone().multiply(new Matrix4().makeTranslation(0, -0.015, 0)), 0.0068, 0.0068, 0.009, sk, 8);
      // the loop that holds it
      sweep(c.m('main'), [a.p.clone().addScaledVector(tan, -0.0085), a.p.clone().addScaledVector(a.n, 0.0125), a.p.clone().addScaledVector(tan, 0.0085)], () => [0.0075, 0.0014], sk, { cols: 4, up: side });
    }
    const b = at(150 * DEG);
    strapBuckle(c.m('brass'), b, at(146 * DEG).p.sub(at(154 * DEG).p).normalize(), 0.028, 0.013, c.rigid('Chest'));
    const p = at(34 * DEG, 0.002);
    pouch(c, 'pouch', 'main', 'brass', p, Y, 0.06, 0.07, 0.028, skin(p.p).slice() as Skin);
  },
});

registerPart({
  id: 'straps',
  slot: 'harness',
  ...filed('wasteland'),
  label: 'Harness',
  channels: {
    main: { label: 'Straps', color: '#2d2823', kind: 'leather' },
    metal: { label: 'Rings & buckles', color: '#a9a595', kind: 'metal' },
    pouch: { label: 'Pouch', color: '#58614a', kind: 'cloth' },
    sheath: { label: 'Sheath', color: '#4a3524', kind: 'leather' },
    grip: { label: 'Knife grip', color: '#1d1c1c', kind: 'rubber' },
  },
  build(c) {
    const d = c.d;
    const gap = topGap(c) + (c.has('cape') ? 0.02 : 0.003);
    const sY = d.shoulderY;
    const skin = torsoSkin(c);
    const low = d.hipY + 0.1 - sY;
    // two straps from the belt line over the shoulders and down the back
    const keys = [[-58, low], [-62, -0.2], [-64, -0.08], [-56, -0.008], [-24, 0.046], [22, 0.05], [54, 0.002], [62, -0.075], [62, -0.2], [59, low]];
    const path = smooth(keys, 4);
    const fronts: Pt[][] = [];
    for (const sgn of [1, -1]) {
      const pts = path.map(([th, dy]) => onTorso(c, sgn > 0 ? th * DEG : Math.PI - th * DEG, sY + dy, gap));
      ribbon(c.m('main'), pts, 0.0155, 0.004, skin);
      fronts.push(pts);
      const i = Math.round(pts.length * 0.8);
      strapBuckle(c.m('metal'), pts[i], pts[i + 1].p.clone().sub(pts[i - 1].p).normalize(), 0.02, 0.011, c.rigid('Chest'));
    }
    // a strap across the chest through a ring, and one across the back
    for (const [a0, a1, y] of [[62, 118, sY - 0.115], [242, 298, sY - 0.1]]) {
      const st: Pt[] = [];
      for (let i = 0; i <= 10; i++) st.push(onTorso(c, lerp(a0, a1, i / 10) * DEG, y, gap + 0.002));
      ribbon(c.m('main'), st, 0.0125, 0.0036, c.rigid('Chest'));
      const mid = st[5];
      ringOn(c.m('metal'), { p: mid.p.clone().addScaledVector(mid.n, 0.004), n: mid.n }, 0.019, 0.0036, c.rigid('Chest'));
    }
    // a pouch on the left strap, a knife hung handle-down on the right
    const pl = onTorso(c, 62 * DEG, sY - 0.19, gap + 0.004);
    pouch(c, 'pouch', 'main', 'metal', pl, Y, 0.05, 0.066, 0.026, skin(pl.p).slice() as Skin);
    const kn = onTorso(c, 119 * DEG, sY - 0.17, gap + 0.0045);
    const ks = skin(kn.p).slice() as Skin;
    slab(c.m('sheath'), kn, Y, 0.028, 0.1, 0.009, ks, { taper: -0.35, square: 0.8 });
    const gr = onTorso(c, 119 * DEG, sY - 0.25, gap + 0.006);
    slab(c.m('grip'), gr, Y, 0.02, 0.06, 0.009, ks, { square: 0.75 });
    plate(c.m('metal'), onTorso(c, 119 * DEG, sY - 0.222, gap + 0.006), Y, 0.034, 0.007, 0.01, ks);
  },
});

/** A guard over one shoulder: a ridged dome and two lames down the arm. */
export function shoulderGuard(c: Ctx, side: Side, main: string, trim: string, spikes = 0): void {
  const d = c.d;
  const sgn = side === 'L' ? 1 : -1;
  const arm = c.t.armL;
  const tube = c.tube('arm', side);
  const pre = side === 'L' ? 'Left' : 'Right';
  const A = armGap(c) + 0.014;
  const r = arm.ring(arm.m('shoulder')).r[2];
  // (the cap of the shoulder, `Deltoid`, and not the arm's own bone: a plate on a shoulder does not turn about the arm with it)
  const mix = mixSkin([(pre + 'Deltoid') as BoneName, 0.6], [(pre + 'Shoulder') as BoneName, 0.4]);
  const R = r + A + 0.012;
  const dome = (q: Vector3) => {
    if (q.y < 0) q.y *= 0.4;
    q.y += 0.12 * Math.max(0, 1 - Math.abs(q.x) * 3.5) * Math.max(0, q.y);
  };
  const m = xf([sgn * (d.shX + 0.008), d.shoulderY + 0.012, 0], [0, 0, -sgn * 0.32], [R * 1.14, R * 0.96, R * 1.2]);
  ball(c.m(main), m, mix, { rows: 10, cols: 16, warp: dome });
  const lame = (f0: number, f1: number, base: number) => c.loft(main, tube, { from: arm.m('shoulder', f0), to: arm.m('shoulder', f1), steps: 4, lipStart: 0.006, lipEnd: 0.007, offset: (k) => base + 0.008 * k * k });
  lame(0.03, 0.088, A + 0.004);
  lame(0.074, 0.132, A - 0.001);
  strap(c, trim, tube, arm.m('shoulder', 0.112), arm.m('shoulder', 0.13), A + 0.006, 0.0026);
  rivets(c, trim, tube, arm.m('shoulder', 0.066), [30 * DEG, 90 * DEG, 150 * DEG], A + 0.0105, 0.0046);
  for (let i = 0; i < spikes; i++) {
    const a = ((i - (spikes - 1) / 2) / Math.max(1, spikes)) * 1.9;
    const n = new Vector3(sgn * 0.42, 0.78, Math.sin(a) * 0.75).normalize();
    const p = new Vector3(n.x * 0.94, Math.max(0, n.y) * 1.02, n.z * 0.94).applyMatrix4(m);
    spike(c.m(trim), { p, n: n.applyAxisAngle(new Vector3(0, 0, 1), -sgn * 0.32) }, 0.0085, 0.034, mix);
  }
}

registerPart({
  id: 'guard',
  slot: 'harness',
  ...filed('ancient medieval renaissance wasteland'),
  label: 'Shoulder guard',
  tags: ['shoulder'],
  channels: {
    main: { label: 'Plate', color: '#7d8087', kind: 'metal' },
    trim: { label: 'Rivets & spikes', color: '#c5c0ae', kind: 'metal' },
    strap: { label: 'Strap', color: '#3b2b1f', kind: 'leather' },
  },
  build(c) {
    const d = c.d;
    shoulderGuard(c, 'L', 'main', 'trim', 3);
    // held on by a strap under the right arm
    const at = sling(c, { hi: d.shoulderY + 0.022, lo: d.chestY - 0.035, top: 10 * DEG });
    slingStrap(c, 'strap', at, 0.017);
    const b = at(FRONT + 6 * DEG);
    strapBuckle(c.m('trim'), b, at(FRONT + 2 * DEG).p.sub(at(FRONT + 10 * DEG).p).normalize(), 0.021, 0.012, c.rigid('Chest'));
  },
});

// ---- arms ------------------------------------------------------------------------------

/** Bandage wound round a limb: each turn overlaps the last. */
export function wrapping(c: Ctx, channel: string, tube: Tube, t0: number, t1: number, gap: number, pitch = 0.023, ink = 'ink'): void {
  const L = tube.length;
  // the edge of each turn, drawn in
  const turns = Math.floor(((t1 - t0) * L) / pitch);
  const first = Math.ceil((t0 * L) / pitch + 0.15);
  for (let i = 0; i < turns - 1; i++) {
    const n = first + i + 1;
    piping(c, ink, tube, (f) => {
      const th = f * TAU;
      return [((n - f) * pitch) / L, th];
    }, gap + 0.0046, (f) => 0.0004 + 0.0011 * Math.sin(Math.PI * Math.min(1, f * 1.2 + (i % 3) * 0.1)), 14, 4);
  }
  c.loft(channel, tube, {
    from: t0,
    to: t1,
    rows: L / 0.0042,
    cols: 20,
    lipStart: 0.004,
    lipEnd: 0.004,
    offset: (_k, th, t) => {
      const x = (t * L) / pitch + th / TAU;
      return gap + 0.0016 + 0.0034 * Math.pow(x - Math.floor(x), 1.6);
    },
  });
}

/** A hard pad strapped over a joint. */
export function jointPad(c: Ctx, pad: string, cap: string, strapCh: string, tube: Tube, tJ: number, theta: number, gap: number, w: number, h: number, dp: number): void {
  const sk = skinAt(tube, tJ);
  const at = on(tube, tJ, theta, gap);
  const half = h / tube.length;
  for (const k of [-0.31, 0.31]) strap(c, strapCh, tube, tJ + (k - 0.085) * half, tJ + (k + 0.085) * half, gap, 0.0034);
  slab(c.m(pad), at, tube.axis, w, h, dp * 0.75, sk, { square: 0.72, rows: 8, cols: 14 });
  slab(c.m(cap), { p: at.p.clone().addScaledVector(at.n, dp * 0.55), n: at.n }, tube.axis, w * 0.66, h * 0.56, dp * 0.78, sk, { square: 0.6, rows: 6, cols: 12 });
}

/** A leather bracer with a plate on the back of the forearm and buckled straps. */
export function bracer(c: Ctx, side: Side, main: string, plateCh: string, metal: string): void {
  const arm = c.t.armL;
  const tube = c.tube('arm', side);
  const g = armGap(c, true);
  const t0 = arm.m('elbow', 0.055);
  const t1 = arm.m('wrist', -0.016);
  c.loft(main, tube, { from: t0, to: t1, rows: 30, lipStart: 0.005, lipEnd: 0.005, offset: (k) => g + 0.0045 + 0.002 * Math.sin(Math.PI * k) });
  // the plate lies along the top of the forearm
  c.loft(plateCh, tube, { from: lerp(t0, t1, 0.08), to: lerp(t0, t1, 0.9), theta: [90 * DEG - 1.0, 90 * DEG + 1.0], steps: 8, cols: 8, lipStart: 0.004, lipEnd: 0.004, offset: (k, th) => g + 0.006 + 0.006 * Math.pow(Math.max(0, Math.cos(((th - 90 * DEG) / 1.0) * (Math.PI / 2))), 0.4) * Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, k))), 0.3) });
  for (const f of [0.2, 0.5, 0.8]) {
    const t = lerp(t0, t1, f);
    const hw = 0.0085 / tube.length;
    c.loft(main, tube, { from: t - hw, to: t + hw, steps: 3, theta: [90 * DEG + 1.02, 90 * DEG + TAU - 1.02], cols: 12, offset: (k) => g + 0.0062 + 0.0026 * Math.sin(Math.PI * k) });
    const b = on(tube, t, 0, g + 0.0092);
    wireBuckle(c.m(metal), b.p, b.n, Y, 0.0085, 0.011, skinAt(tube, t), 0.0016);
  }
  rivets(c, metal, tube, lerp(t0, t1, 0.14), [90 * DEG - 0.6, 90 * DEG + 0.6], g + 0.0112, 0.004);
  rivets(c, metal, tube, lerp(t0, t1, 0.84), [90 * DEG - 0.6, 90 * DEG + 0.6], g + 0.0112, 0.004);
}

/** A band round the upper arm. */
export function armBand(c: Ctx, side: Side, channel: string, metal: string, at = 0.02, width = 0.026): void {
  const arm = c.t.armL;
  const tube = c.tube('arm', side);
  const g = armGap(c);
  const t = arm.m('bicep', at);
  const hw = width / 2 / tube.length;
  strap(c, channel, tube, t - hw, t + hw, g, 0.0042);
  const b = on(tube, t, 30 * DEG, g + 0.0046);
  wireBuckle(c.m(metal), b.p, b.n, Y, 0.0095, width * 0.46, skinAt(tube, t), 0.0018);
}

/** A cuff with a row of spikes. */
export function spikedCuff(c: Ctx, side: Side, channel: string, metal: string): void {
  const arm = c.t.armL;
  const tube = c.tube('arm', side);
  const g = armGap(c, true);
  const t0 = arm.m('wrist', -0.062);
  const t1 = arm.m('wrist', -0.018);
  strap(c, channel, tube, t0, t1, g, 0.005);
  const t = (t0 + t1) / 2;
  const sk = skinAt(tube, t);
  for (let i = 0; i < 9; i++) spike(c.m(metal), on(tube, t, (i / 9) * TAU + 0.3, g + 0.0048), 0.0068, 0.022, sk);
}

export const WRAP = { label: 'Wraps', color: '#cdc2a5', kind: 'cloth' } as const;

registerPart({
  id: 'wraps',
  slot: 'arms',
  ...filed('prehistoric ancient medieval-steam wasteland'),
  label: 'Forearm wraps',
  channels: { main: WRAP, ink: INK },
  build(c) {
    const arm = c.t.armL;
    c.sides((side) => wrapping(c, 'main', c.tube('arm', side), arm.m('elbow', side === 'L' ? 0.05 : 0.11), arm.m('wrist', -0.012), armGap(c, true)));
  },
});

registerPart({
  id: 'bracer',
  slot: 'arms',
  ...filed('prehistoric ancient medieval renaissance wasteland'),
  label: 'Bracer & armband',
  channels: {
    main: { label: 'Leather', color: '#4a3524', kind: 'leather' },
    plate: { label: 'Plate', color: '#80838a', kind: 'metal' },
    metal: { label: 'Buckles', color: '#b5ad98', kind: 'metal' },
  },
  build(c) {
    bracer(c, 'L', 'main', 'plate', 'metal');
    armBand(c, 'R', 'main', 'metal');
    armBand(c, 'R', 'main', 'metal', 0.056, 0.016);
  },
});

registerPart({
  id: 'spiked',
  slot: 'arms',
  ...filed('wasteland'),
  label: 'Spiked cuffs',
  channels: {
    main: { label: 'Leather', color: '#231d1a', kind: 'leather' },
    metal: { label: 'Spikes', color: '#c2bdaa', kind: 'metal' },
  },
  build(c) {
    c.sides((side) => spikedCuff(c, side, 'main', 'metal'));
    armBand(c, 'L', 'main', 'metal', 0.03, 0.03);
  },
});

registerPart({
  id: 'pads',
  slot: 'arms',
  ...filed('modern wasteland'),
  label: 'Elbow pads',
  channels: {
    main: { label: 'Pads', color: '#33363b', kind: 'rubber' },
    cap: { label: 'Caps', color: '#c9772a', kind: 'plastic' },
    strap: { label: 'Straps', color: '#1f1f22', kind: 'cloth' },
  },
  build(c) {
    const arm = c.t.armL;
    c.sides((side) => jointPad(c, 'main', 'cap', 'strap', c.tube('arm', side), arm.m('elbow', 0.004), 180 * DEG, armGap(c), 0.082, 0.11, 0.022));
  },
});

registerPart({
  id: 'rig',
  slot: 'arms',
  ...filed('wasteland'),
  label: 'Armoured arm',
  channels: {
    main: { label: 'Plates', color: '#8b5a2b', kind: 'metal' },
    trim: { label: 'Rivets & buckles', color: '#c5c0ae', kind: 'metal' },
    leather: { label: 'Leather', color: '#33261c', kind: 'leather' },
    pad: { label: 'Elbow pad', color: '#2d2f33', kind: 'rubber' },
    wrap: WRAP,
    ink: INK,
  },
  build(c) {
    // everything on the right arm, a wrap on the left: nothing matches
    const arm = c.t.armL;
    shoulderGuard(c, 'R', 'main', 'trim');
    jointPad(c, 'pad', 'main', 'leather', c.t.armR, arm.m('elbow', 0.004), 180 * DEG, armGap(c), 0.082, 0.105, 0.022);
    bracer(c, 'R', 'leather', 'main', 'trim');
    wrapping(c, 'wrap', c.t.armL, arm.m('elbow', 0.07), arm.m('wrist', -0.012), armGap(c, true));
  },
});

// ---- legs ------------------------------------------------------------------------------

export function kneePad(c: Ctx, side: Side, pad: string, cap: string, strapCh: string): void {
  const leg = c.t.legL;
  jointPad(c, pad, cap, strapCh, c.tube('leg', side), leg.m('knee', 0.006), 90 * DEG, legGap(c, true) + 0.002, 0.112, 0.15, 0.03);
}

/** A plate down the front of the shin with two straps round the calf. */
export function shinGuard(c: Ctx, side: Side, main: string, strapCh: string, metal: string): void {
  const leg = c.t.legL;
  const tube = c.tube('leg', side);
  const g = shinGap(c);
  const t0 = leg.m('knee', 0.075);
  const t1 = leg.m('ankle', -0.055);
  const W = 1.12;
  for (const f of [0.2, 0.74]) {
    const t = lerp(t0, t1, f);
    strap(c, strapCh, tube, t - 0.011 / tube.length, t + 0.011 / tube.length, g, 0.0036);
  }
  c.loft(main, tube, {
    from: t0,
    to: t1,
    theta: [90 * DEG - W, 90 * DEG + W],
    rows: 30,
    cols: 12,
    lipStart: 0.006,
    lipEnd: 0.006,
    offset: (k, th) => {
      const x = (th - 90 * DEG) / W;
      // a keel down the middle, a rolled edge all round
      return g + 0.005 + 0.007 * Math.pow(Math.max(0, 1 - x * x), 0.35) + 0.0035 * Math.max(0, 1 - Math.abs(x) * 5) + 0.004 * smoothstep(0.12, 0, k);
    },
  });
  for (const f of [0.2, 0.74]) rivets(c, metal, tube, lerp(t0, t1, f), [90 * DEG - 0.78, 90 * DEG + 0.78], g + 0.0105, 0.0046);
}

/** A pouch strapped to the thigh, hung from the belt line. */
export function thighRig(c: Ctx, side: Side, main: string, pouchCh: string, metal: string): void {
  const sgn = side === 'L' ? 1 : -1;
  const leg = c.t.legL;
  const tube = c.tube('leg', side);
  const g = legGap(c);
  const th = sgn > 0 ? 18 * DEG : 162 * DEG;
  const tP = leg.m('hip', 0.215);
  const sk = skinAt(tube, tP);
  for (const ds of [0.178, 0.25]) {
    strap(c, main, tube, leg.m('hip', ds - 0.012), leg.m('hip', ds + 0.012), g, 0.0038);
    const b = on(tube, leg.m('hip', ds), 90 * DEG + sgn * 0.2, g + 0.0042);
    wireBuckle(c.m(metal), b.p, b.n, new Vector3(1, 0, 0), 0.0095, 0.0125, skinAt(tube, leg.m('hip', ds)), 0.0018);
  }
  const at = on(tube, tP, th, g + 0.004);
  pouch(c, pouchCh, main, metal, at, Y, 0.082, 0.11, 0.034, sk);
  const torso = c.t.torso;
  const tb = torso.tOf(c.d.hipY + 0.065);
  const a = on(torso, tb, sgn > 0 ? 6 * DEG : 174 * DEG, waistGap(c)(0, tb) + 0.002);
  const hips = skinAt(torso, tb);
  const topP = at.p.clone().add(new Vector3(0, 0.06, 0));
  sweep(c.m(main), [a.p, a.p.clone().lerp(topP, 0.5).addScaledVector(a.n, 0.005), topP], () => [0.012, 0.0028], (_q, f) => (f < 0.4 ? hips : sk), { cols: 6, up: a.n });
}

export const PAD_CHANNELS = {
  main: { label: 'Pads', color: '#33363b', kind: 'rubber' },
  cap: { label: 'Caps', color: '#8a8d93', kind: 'metal' },
  strap: { label: 'Straps', color: '#1f1f22', kind: 'cloth' },
} as const;

registerPart({
  id: 'kneepads',
  slot: 'legs',
  ...filed('modern scifi wasteland'),
  label: 'Knee pads',
  channels: PAD_CHANNELS,
  build(c) {
    c.sides((side) => kneePad(c, side, 'main', 'cap', 'strap'));
  },
});

registerPart({
  id: 'shinguards',
  slot: 'legs',
  ...filed('wasteland'),
  label: 'Shin guards',
  channels: {
    main: { label: 'Plates', color: '#7d8087', kind: 'metal' },
    cap: { label: 'Knee caps', color: '#7d8087', kind: 'metal' },
    pad: { label: 'Knee pads', color: '#2d2f33', kind: 'rubber' },
    strap: { label: 'Straps', color: '#33261c', kind: 'leather' },
    trim: { label: 'Rivets', color: '#c5c0ae', kind: 'metal' },
  },
  build(c) {
    c.sides((side) => {
      shinGuard(c, side, 'main', 'strap', 'trim');
      kneePad(c, side, 'pad', 'cap', 'strap');
    });
  },
});

registerPart({
  id: 'thighrig',
  slot: 'legs',
  ...filed('modern scifi wasteland'),
  label: 'Thigh pouch',
  channels: {
    main: { label: 'Straps', color: '#2d2823', kind: 'leather' },
    pouch: { label: 'Pouch', color: '#58614a', kind: 'cloth' },
    metal: { label: 'Buckles', color: '#a9a595', kind: 'metal' },
  },
  build(c) {
    thighRig(c, 'L', 'main', 'pouch', 'metal');
  },
});

registerPart({
  id: 'wraps',
  slot: 'legs',
  tags: ['wound'],
  ...filed('prehistoric ancient medieval-machine wasteland'),
  label: 'Shin wraps',
  channels: { main: WRAP, ink: INK },
  build(c) {
    const leg = c.t.legL;
    c.sides((side) => wrapping(c, 'main', c.tube('leg', side), leg.m('knee', 0.085), leg.m('ankle', -0.03), shinGap(c), 0.028));
  },
});

registerPart({
  id: 'scavenger',
  slot: 'legs',
  tags: ['wound'],
  ...filed('wasteland'),
  label: 'Mismatched kit',
  channels: {
    main: { label: 'Knee pad', color: '#33363b', kind: 'rubber' },
    cap: { label: 'Cap & plate', color: '#9a5a2a', kind: 'metal' },
    strap: { label: 'Straps', color: '#2d2823', kind: 'leather' },
    pouch: { label: 'Pouch', color: '#6b5335', kind: 'leather' },
    metal: { label: 'Buckles', color: '#a9a595', kind: 'metal' },
    wrap: WRAP,
    ink: INK,
  },
  build(c) {
    const leg = c.t.legL;
    // a knee pad and a wrapped shin on the left, a pouch and a shin plate on the right
    kneePad(c, 'L', 'main', 'cap', 'strap');
    wrapping(c, 'wrap', c.t.legL, leg.m('knee', 0.11), leg.m('ankle', -0.04), shinGap(c), 0.028);
    thighRig(c, 'R', 'strap', 'pouch', 'metal');
    shinGuard(c, 'R', 'cap', 'strap', 'metal');
  },
});

// ---- neck ------------------------------------------------------------------------------

registerPart({
  id: 'choker',
  slot: 'neck',
  ...filed('modern'),
  label: 'Choker',
  channels: {
    main: { label: 'Band', color: '#1c1917', kind: 'leather' },
    metal: { label: 'Ring & studs', color: '#b5ad98', kind: 'metal' },
  },
  build(c) {
    const torso = c.t.torso;
    const t = torso.m('neckMid', -0.006);
    const hw = 0.0105 / torso.length;
    // over the cords of the neck behind, and out with it to the skull
    const out = (th: number, tt: number) => 0.6 * napeAt(c, th, torso.sOf(tt)) + 0.001 * smoothstep(0.9, 1.6, Math.abs(angDiff(th, FRONT)));
    c.loft('main', 'torso', { from: t - hw, to: t + hw, steps: 4, cols: 40, offset: (k, th, tt) => out(th, tt) + 0.0016 + 0.0028 * Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.35) });
    const sk = skinAt(torso, t);
    const f = on(torso, t - 0.012 / torso.length, FRONT, 0.003);
    ringOn(c.m('metal'), f, 0.0095, 0.002, sk);
    for (const th of [...spread(FRONT - 1.25, FRONT - 0.4, 3), ...spread(FRONT + 0.4, FRONT + 1.25, 3), BACK]) {
      const a = on(torso, t, th, 0.0046 + out(th, t));
      stud(c.m('metal'), a.p, a.n, 0.0034, sk);
    }
  },
});
