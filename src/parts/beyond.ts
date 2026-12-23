import { Matrix4, Vector3 } from 'three';
import { sweep } from '../core/builder';
import { clamp, DEG, lerp, smoothstep, TAU } from '../core/math';
import { ball, facing, lathe, sheet } from '../core/prims';
import type { TubeName } from '../core/rig';
import type { FlexoidConfig } from '../config';
import { Ctx, registerPart } from './types';
import { BACK, band, finer, FRONT, INK, LAYER, legCover, near, piping, seat, seatCover, skinAt, spread, strokes, topEase, topLayer, trouserLegs } from './util';
import { armCover, bodice, bodyLines, bustLines, Fit, fitted, fittedSleeves, Line, torsoCover } from './tops';
import { button, noseClear } from './modern';
import { topGap } from './capes';
import { hipSkin, on, ringOn, slab, waistGap } from './gear';
import { ribbon, torsoSkin } from './back';
import { hairOffsetAt, onHead, fromFront, smooth, stand } from './hair';
import { skinLines, skinPatch } from './marks';
import { bellows, block, lamp, lit, lost, muzzle, panel, port, strip } from './scifi';
import { outer } from './bottoms';
import { eggShell } from './fixtures';
import { filed } from './worlds';

/**
 * Further on: light let in under the skin, a kitchen carried on two straps through the rain, a suit for a sea without a
 * surface, one for a rock without a name, sleepers who will wake as old as they lay down, people with a crest where others
 * have hair, and those who are one of eleven thousand and say "we".
 */

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0);
const GLOW = { label: 'Lights', color: '#45d6ff', kind: 'glow' } as const;

registerPart({
  id: 'glowtattoos',
  slot: 'marks',
  ...filed('scifi'),
  label: 'Glowing tattoos',
  about: 'Lines of light under the skin, laid like the tracks on a circuit board: out from the spine over the shoulders and down the arms, round the ribs, up the side of the neck to the cheekbone. They follow the pulse, and cost more than the flat.',
  walks: ['rogue', 'performer', 'townsfolk'],
  channels: { glow: { label: 'Light', color: '#3fe0d0', kind: 'glow' }, dead: { label: 'Dark ink', color: '#20444a', kind: 'cloth' } },
  build(c) {
    const t = c.t.torso, arm = c.t.armL, leg = c.t.legL, head = c.t.head, H = head.length, e = head.m('eyes');
    // a track: legs of a path, each going straight along the limb or across it, with a pad at its end
    const track = (tube: TubeName, n: number, ps: [number, number][], width = 0.0032, pad = true) => {
      const ch = c.torn && c.rand(n) < 0.6 ? 'dead' : c.ragged && c.rand(n) < 0.3 ? 'dead' : 'glow';
      skinLines(c, ch, tube, ps.slice(1).map((p, i) => [ps[i][0], p[0], ps[i][1], p[1]]), width);
      if (!pad) return;
      const [y, a] = ps[ps.length - 1], len = c.t[tube].length, r = 0.0056, k = tube === 'torso' ? 0.05 : tube === 'head' ? 0.075 : 0.13;
      skinPatch(c, ch, tube, y - r / len, y + r / len, [a - k, a + k], 4);
    };
    const A = arm.length;
    for (const s of [1, -1]) {
      const n = s > 0 ? 0 : 20, F = FRONT, K = BACK;
      track('torso', n + 1, [[t.m('collar', -0.02), F + s * 0.95], [t.m('collar', -0.05), F + s * 0.62], [t.m('chest', 0.01), F + s * 0.62], [t.m('chest', -0.015), F + s * 0.3]]);
      track('torso', n + 2, [[t.m('chest', 0.04), F + s * 1.1], [t.m('chest', -0.05), F + s * 1.1], [t.m('chest', -0.085), F + s * 0.72], [t.m('waist', 0.0), F + s * 0.72], [t.m('waist', -0.025), F + s * 0.42]]);
      track('torso', n + 3, [[t.m('ribs', 0.0), F + s * 1.5], [t.m('waist', 0.01), F + s * 1.5], [t.m('waist', -0.03), F + s * 1.05], [t.m('hips', 0.05), F + s * 1.05]]);
      track('torso', n + 4, [[t.m('neckBase', -0.01), K + s * 0.16], [t.m('chest', 0.045), K + s * 0.16], [t.m('chest', 0.02), K + s * 0.6], [t.m('chest', -0.05), K + s * 0.6]]);
      track('torso', n + 5, [[t.m('chest', 0.03), K + s * 0.1], [t.m('waist', 0.02), K + s * 0.1], [t.m('waist', -0.01), K + s * 0.5], [t.m('hips', 0.05), K + s * 0.5]]);
      // the neck and the cheek
      track('torso', n + 6, [[t.m('neckBase', -0.012), F + s * 1.25], [t.m('neckMid', 0.012), F + s * 1.25]], 0.003, false);
      track('head', n + 7, [[head.m('chin', 0.02), F + s * 1.3], [e - 0.035 / H, F + s * 1.3], [e - 0.022 / H, F + s * 0.98], [e - 0.022 / H, F + s * 0.78]], 0.0027);
      track('head', n + 8, [[e - 0.05 / H, F + s * 1.12], [head.m('mouth', 0.0), F + s * 1.12], [head.m('mouth', -0.012), F + s * 0.86]], 0.0024);
    }
    c.sides((side) => {
      const n = side === 'L' ? 40 : 60, U = `arm${side}` as TubeName, G = `leg${side}` as TubeName, el = arm.m('elbow'), w = arm.m('wrist', -0.02), up = 90 * DEG;
      track(U, n + 1, [[arm.m('shoulder', 0.02), up], [arm.m('bicep', 0.01), up], [arm.m('bicep', 0.035), up - 0.8], [el - 0.02 / A, up - 0.8]]);
      track(U, n + 2, [[arm.m('shoulder', 0.045), up + 0.5], [el - 0.01 / A, up + 0.5], [el + 0.02 / A, up + 0.1], [w, up + 0.1]]);
      track(U, n + 3, [[arm.m('shoulder', 0.045), up - 0.45], [arm.m('bicep', -0.02), up - 0.45], [arm.m('bicep', 0.0), up - 1.25], [arm.m('bicep', 0.05), up - 1.25]]);
      track(U, n + 4, [[el + 0.03 / A, up - 0.6], [el + 0.11 / A, up - 0.6], [el + 0.13 / A, up - 1.15], [w - 0.03 / A, up - 1.15]]);
      for (const y of [w + 0.0, w - 0.014 / A]) track(U, n + 5, [[y, 0], [y, TAU]], 0.0026, false);
      track(G, n + 6, [[leg.m('hip', 0.06), FRONT + 0.2], [leg.m('knee', -0.12), FRONT + 0.2], [leg.m('knee', -0.08), FRONT - 0.5], [leg.m('knee', 0.07), FRONT - 0.5], [leg.m('knee', 0.1), FRONT + 0.05], [leg.m('ankle', -0.07), FRONT + 0.05]]);
      track(G, n + 7, [[leg.m('hip', 0.1), FRONT - 0.7], [leg.m('knee', -0.15), FRONT - 0.7], [leg.m('knee', -0.12), FRONT - 1.2], [leg.m('knee', 0.14), FRONT - 1.2]]);
    });
  },
});

registerPart({
  id: 'trayrig',
  slot: 'harness',
  ...filed('scifi | modern wasteland'),
  label: 'Street vendor\'s tray rig',
  about: 'A steel counter hung in front of the belly from two padded straps, with four steaming cups, a stack of bowls, a hot plate that glows and a lit sign over the lot on a bent pole: dinner for the whole shift, wherever the shift happens to stand.',
  walks: ['labourer', 'townsfolk', 'traveller'],
  channels: { main: { label: 'Counter', color: '#8d949c', kind: 'metal' }, side: { label: 'Panels', color: '#b8402e', kind: 'plastic' }, strap: { label: 'Straps', color: '#26282c' }, bowl: { label: 'Bowls & cups', color: '#ece6d6', kind: 'plastic' }, food: { label: 'Soup', color: '#c97a2c', kind: 'plastic' }, glow: { ...GLOW, label: 'Sign & hot plate', color: '#ff7a3c' }, dark: { label: 'Trim', color: '#1a1c20', kind: 'rubber' } },
  build(c) {
    const t = c.t.torso, chest = c.rigid('Spine'), G = Math.max(topGap(c), topLayer(c)) + 0.008, ease = topEase(c), y0 = t.m('waist', 0.03), f = on(t, y0, FRONT, G + ease(FRONT, y0)), y = f.p.y, zb = f.p.z + 0.004, W = 0.19, D = 0.24, h = 0.05;
    const at = (x: number, up: number, z: number) => new Vector3(x, y + up, zb + z), slabAt = (ch: string, x: number, up: number, z: number, w: number, hh: number, d: number, o = {}) => slab(c.m(ch), { p: at(x, up, z), n: new Vector3(0, 0, 1) }, Y, w, hh, d, chest, o);
    // the box, its rail and its panels
    slabAt('main', 0, 0, D / 2, W * 2, h, D);
    slabAt('main', 0, h / 2 + 0.004, D / 2, W * 2 + 0.016, 0.008, D + 0.016);
    slabAt('side', 0, -0.002, D + 0.002, W * 1.8, h * 0.7, 0.006);
    for (const s of [1, -1]) slabAt('side', s * (W + 0.002), -0.002, D / 2, 0.006, h * 0.7, D * 0.84);
    const rail = [at(-W, h / 2 + 0.03, 0.012), at(-W, h / 2 + 0.03, D), at(W, h / 2 + 0.03, D), at(W, h / 2 + 0.03, 0.012)];
    sweep(c.m('main'), [rail[0], rail[0].clone().lerp(rail[1], 0.94), rail[1].clone().lerp(rail[2], 0.03), rail[1].clone().lerp(rail[2], 0.97), rail[2].clone().lerp(rail[3], 0.06), rail[3]], 0.0042, chest, { cols: 6, caps: true });
    for (const p of [rail[0], rail[1], rail[2], rail[3], rail[1].clone().lerp(rail[2], 0.5)]) sweep(c.m('main'), [p.clone().setY(y + h / 2), p], 0.0036, chest, { cols: 6 });
    // what is for sale
    const lie = (x: number, z: number) => new Matrix4().makeTranslation(x, y + h / 2 + 0.008, zb + z), hot = c.torn ? 'dark' : 'glow';
    for (let i = 0; i < 4; i++) { if (c.torn && i % 2) continue; const m = lie(-0.135 + (i % 2) * 0.062, 0.075 + Math.floor(i / 2) * 0.085); lathe(c.m('bowl'), [[0, 0.002], [0.017, 0.002], [0.02, 0.01], [0.026, 0.052], [0.0235, 0.052], [0.022, 0.044]], m, chest, { cols: 14 }); lathe(c.m('food'), [[0.0225, 0.043], [0, 0.0445]], m, chest, { cols: 12 }); }
    lathe(c.m('dark'), [[0.066, 0], [0.066, 0.008], [0.056, 0.011]], lie(0.075, 0.155), chest, { cols: 22 }); lathe(c.m(hot), [[0.056, 0.009], [0, 0.0098]], lie(0.075, 0.155), chest, { cols: 22 });
    lathe(c.m('main'), [[0.03, 0.012], [0.05, 0.02], [0.058, 0.042], [0.058, 0.058], [0.055, 0.058], [0.053, 0.05]], lie(0.075, 0.155), chest, { cols: 20 }); lathe(c.m('food'), [[0.0535, 0.049], [0.02, 0.0505], [0, 0.0515]], lie(0.075, 0.155), chest, { cols: 18 });
    for (let i = 0; i < 4; i++) lathe(c.m('bowl'), [[0.012, 0.0 + 0.011 * i], [0.02, 0.004 + 0.011 * i], [0.037, 0.022 + 0.011 * i], [0.039, 0.023 + 0.011 * i], [0.036, 0.02 + 0.011 * i]], lie(0.06, 0.052), chest, { cols: 16 });
    // the sign on its pole, with three strokes that are no writing
    const p0 = at(W - 0.012, h / 2, D - 0.02), p1 = at(W - 0.012, 0.21, D - 0.02), p2 = at(W - 0.05, 0.245, D - 0.02), sg = { p: at(W - 0.1, 0.262, D - 0.014), n: new Vector3(0, 0, 1) };
    if (!c.torn) {
      sweep(c.m('main'), smooth([p0, p1, p2, at(W - 0.09, 0.248, D - 0.02)], 5), 0.0046, chest, { cols: 7, caps: true });
      slab(c.m('dark'), sg, Y, 0.135, 0.058, 0.016, chest); slab(c.m('side'), { p: sg.p.clone().add(new Vector3(0, 0, 0.0085)), n: sg.n }, Y, 0.124, 0.047, 0.003, chest);
      const q = (x: number, v: number) => sg.p.clone().add(new Vector3(x, v, 0.0115)); for (const line of [[q(-0.048, -0.012), q(-0.034, 0.014), q(-0.02, -0.012)], [q(-0.008, 0.013), q(-0.008, -0.013), q(0.012, -0.013)], [q(0.024, 0.0), q(0.048, 0.0)], [q(0.036, 0.013), q(0.036, -0.013)]]) sweep(c.m(c.ragged && line.length === 3 ? 'dark' : 'glow'), line, 0.0027, chest, { cols: 5, caps: true });
    }
    // the straps: from the back corners over the shoulders and down behind to the belly band
    const sk = torsoSkin(c), d = c.d;
    for (const s of [1, -1]) {
      const k = [on(t, t.m('waist', 0.045), FRONT + s * 0.7, G + ease(FRONT + s * 0.7, y0)), on(t, t.m('chest', 0.02), FRONT + s * 0.56, G + ease(FRONT, t.m('chest'))), on(t, t.m('collar', -0.045), FRONT + s * 0.66, G), on(t, t.m('collar', 0.0), s > 0 ? 0 : Math.PI, G), on(t, t.m('collar', -0.05), BACK - s * 0.6, G), on(t, t.m('chest', -0.02), BACK - s * 0.42, G), on(t, t.m('waist', 0.03), BACK - s * 0.5, G + ease(BACK, y0))];
      k[3].p.set(s * (d.shX - 0.072), Math.max(k[3].p.y, d.shoulderY + 0.055 + topLayer(c)), -0.004); k[3].n.set(0, 1, 0);
      ribbon(c.m('strap'), k, 0.021, 0.006, sk);
      const l = k[0].p.clone().addScaledVector(k[0].n, 0.004); sweep(c.m('main'), [l, at(s * (W - 0.012), h / 2 + 0.006, 0.03)], 0.0038, sk, { cols: 6, caps: true });
    }
    c.loft('strap', t, { from: y0 - 0.018 / t.length, to: y0 + 0.018 / t.length, steps: 3, cols: 48, tear: false, lipStart: 0.003, lipEnd: 0.003, offset: (_k, th, tt) => G + ease(th, tt) - 0.002 });
  },
});

registerPart({
  id: 'bonetrophies',
  slot: 'belt',
  ...filed('prehistoric wasteland | medieval fantasy horror'),
  label: 'Belt of bone trophies',
  about: 'A cord hung with what was left over: small skulls with horns and without, a jaw, long bones tied in pairs, a row of teeth. Everyone who has met the wearer once can say whose they were not.',
  walks: ['rogue', 'guard', 'traveller'],
  channels: { main: { label: 'Bone', color: '#e2d8bd', kind: 'plastic' }, dark: { label: 'Hollows', color: '#2a1f18', kind: 'felt' }, cord: { label: 'Cord', color: '#5a4128', kind: 'leather' }, horn: { label: 'Horn', color: '#6a5138', kind: 'plastic' } },
  build(c) {
    const t = c.t.torso, gap = waistGap(c), y0 = t.m('belt', -0.012), L = t.length, at = (th: number, dy = 0, o = 0) => on(t, y0 + dy / L, th, gap(th, y0 + dy / L) + o);
    for (const dy of [0.006, -0.006]) c.loft('cord', t, { from: y0 + (dy - 0.005) / L, to: y0 + (dy + 0.005) / L, steps: 4, cols: 60, tear: false, offset: (k, th, tt) => gap(th, tt) + 0.0045 * Math.sin(Math.PI * k) * (1 + 0.16 * Math.sin(th * 38 + dy * 500)) });
    const hang = (th: number, drop: number, o = 0.006) => { const p = at(th, -0.012, o); p.p.y -= drop; return { ...p, s: hipSkin(c, p.p), top: at(th, -0.004, 0.006).p }; };
    // a skull the size of a fist: brain case, snout, sockets; with horns if it had them
    const skull = (th: number, drop: number, k: number, horns: boolean) => {
      const h = hang(th, drop + 0.03 * k, 0.019 * k), side = new Vector3().crossVectors(Y, h.n).normalize(), P = (x: number, v: number, z: number) => h.p.clone().addScaledVector(side, x * k).add(new Vector3(0, v * k, 0)).addScaledVector(h.n, z * k);
      sweep(c.m('cord'), [h.top, P(0, 0.024, 0)], 0.0024, h.s, { cols: 5 });
      ball(c.m('main'), facing(P(0, 0.008, 0), h.n, [0.023 * k, 0.022 * k, 0.019 * k]), h.s, { rows: 8, cols: 12, warp: (q) => { q.x *= q.y < 0 ? 1 + 0.35 * q.y : 1; } });
      ball(c.m('main'), facing(P(0, -0.02, 0.004), h.n, [0.0115 * k, 0.025 * k, 0.0115 * k]), h.s, { rows: 7, cols: 10, warp: (q) => { q.x *= 1 + 0.25 * q.y; } });
      for (const s of [1, -1]) { ball(c.m('dark'), facing(P(s * 0.0115, 0.0035, 0.0145), h.n.clone().addScaledVector(side, s * 0.55).normalize(), [0.0072 * k, 0.0066 * k, 0.003 * k]), h.s, { rows: 4, cols: 9 }); ball(c.m('dark'), facing(P(s * 0.0034, -0.034, 0.0125), h.n, [0.0022 * k, 0.0055 * k, 0.002 * k]), h.s, { rows: 3, cols: 6 }); if (horns && !(c.torn && s > 0)) sweep(c.m('horn'), smooth([P(s * 0.016, 0.019, -0.002), P(s * 0.034, 0.026, 0.0), P(s * 0.043, 0.044, 0.006), P(s * 0.036, 0.06, 0.012)], 4), (f) => 0.0062 * k * (1 - 0.85 * f), h.s, { cols: 7, caps: true }); }
    };
    skull(FRONT - 0.62, 0.012, 1, true); skull(FRONT + 0.72, 0.004, 0.8, false); if (!c.torn) skull(FRONT + 1.5, 0.02, 0.92, true); skull(BACK + 0.35, 0.01, 0.85, false);
    const bone = (th: number, drop: number, len: number, lean: number, r = 0.005) => { const h = hang(th, drop, 0.012), side = new Vector3().crossVectors(Y, h.n).normalize(), dir = new Vector3(0, -1, 0).addScaledVector(side, lean).normalize(), e = h.p.clone().addScaledVector(dir, len); sweep(c.m('cord'), [h.top, h.p.clone().addScaledVector(dir, 0.012)], 0.0022, h.s, { cols: 5 }); sweep(c.m('main'), spread(0, 1, 7).map((f) => h.p.clone().lerp(e, f)), (f) => r * (0.8 + 0.7 * Math.pow(Math.abs(2 * f - 1), 4)), h.s, { cols: 7, caps: true }); for (const [p, s] of [[h.p, -1], [e, 1]] as const) for (const x of [1, -1]) ball(c.m('main'), facing(p.clone().addScaledVector(side, x * r * 0.9).addScaledVector(dir, s * 0.002), h.n, [r * 1.25, r * 1.25, r * 1.1]), h.s, { rows: 5, cols: 7 }); };
    bone(FRONT - 1.12, 0.006, 0.11, 0.1); bone(FRONT - 1.2, 0.006, 0.1, -0.14); if (!c.ragged) bone(FRONT + 1.1, 0.006, 0.12, 0.06, 0.0056); bone(BACK - 0.5, 0.006, 0.12, 0.12); bone(BACK - 0.42, 0.006, 0.105, -0.1);
    // teeth between them, down the middle
    for (let i = 0; i < 7; i++) { if (c.ragged && c.rand(i + 3) < 0.35) continue; const h = hang(FRONT + (i - 3) * 0.1, 0.0, 0.006); sweep(c.m('main'), [h.p.clone().add(new Vector3(0, 0.005, 0)), h.p.clone().add(new Vector3(0, -0.012, 0)).addScaledVector(h.n, 0.003), h.p.clone().add(new Vector3(0, -0.027 - 0.004 * (i % 2), 0))], (f) => 0.0052 * (1 - 0.8 * f), h.s, { cols: 6, caps: true }); }
  },
});

registerPart({
  id: 'cadettunic',
  slot: 'top',
  ...filed('scifi'),
  label: 'Cadet\'s tunic',
  about: 'A plain close tunic in the grey of those who have not been given a colour yet, closed slantwise from the shoulder to the hip, one bar on the collar and room left beside it for others.',
  walks: ['guard', 'learned', 'townsfolk'],
  tags: ['fitted', 'longsleeve'],
  channels: { main: { label: 'Tunic', color: '#8c939c', kind: 'felt' }, yoke: { label: 'Shoulders', color: '#3b4350', kind: 'felt' }, trim: { label: 'Piping', color: '#e2a23a' }, pin: { label: 'Bar & badge', color: '#d8dce0', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.top - 0.001, fit: Fit = () => O, hem = t.m('hips', 0.005), nk = t.m('neckBase', 0.004);
    bodice(c, 'main', hem, () => nk, O);
    const yk: Line = (th) => t.m('chest', 0.035 + 0.02 * near(th, FRONT, 1.1) - 0.0 * near(th, BACK, 1.1));
    c.loft('yoke', t, { from: yk, to: nk, rows: 18, cols: 48, tear: false, lipStart: 0.002, offset: (_k, th) => O + 0.0014 + 0 * th });
    c.loft('yoke', t, { from: nk - 0.012 / L, to: t.m('neckMid', 0.006), steps: 6, cols: 32, tear: false, lipEnd: 0.004, offset: (k) => lerp(O + 0.002, 0.0072, smoothstep(0, 0.5, k)) });
    // the closing: from the throat out to the left shoulder and slantwise down
    const cl = (f: number): [number, number] => (f < 0.18 ? [lerp(nk - 0.004 / L, yk(FRONT) - 0.002 / L, f / 0.18), FRONT + lerp(0.08, 0.42, f / 0.18)] : [lerp(yk(FRONT) - 0.002 / L, hem + 0.004 / L, (f - 0.18) / 0.82), FRONT + lerp(0.42, 0.24, (f - 0.18) / 0.82)]);
    piping(c, 'trim', t, cl, () => O + 0.0014, 0.0026, 44, 5);
    piping(c, 'trim', t, (f) => { const th = FRONT + f * TAU; return [yk(th), th]; }, () => O + 0.0012, 0.0022, 72, 5);
    band(c, 'yoke', t, hem - 0.001 / L, hem + 0.016 / L, O, 0.0018);
    // a bar on the collar, a plain ring on the breast
    const p = on(t, t.m('neckBase', 0.012), FRONT + 0.55, 0.0105); slab(c.m('pin'), p, Y, 0.0075, 0.02, 0.003, skinAt(t, nk));
    const b = on(t, t.m('chest', 0.005), FRONT + 0.66, O + 0.001), sb = skinAt(t, t.m('chest')); ringOn(c.m('pin'), b, 0.0115, 0.0024, sb); if (!c.ragged) ball(c.m('trim'), facing(b.p, b.n, [0.0045, 0.0045, 0.002]), sb, { rows: 3, cols: 8 });
    bustLines(c, 'ink', fit); bodyLines(c, 'ink', fit, hem, { front: 0 });
    const w = arm.m('wrist', -0.006), sl = fitted(c, O - 0.0005, { tight: 0.003, slack: 0.003 });
    fittedSleeves(c, 'main', w, sl, { ink: 'ink', neck: () => nk });
    c.sides((side) => { const tube = c.tube('arm', side); band(c, 'yoke', tube, w - 0.05 / AL, w + 0.002 / AL, sl(0, w), 0.0018); band(c, 'trim', tube, w - 0.056 / AL, w - 0.05 / AL, sl(0, w), 0.0024, { tear: false }); });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.01), c.t.torso.m('neckBase', 0.0)), ...armCover(c.t.armL.m('wrist', -0.008))],
});

/** Rows of scales on a tube, drawn as arcs a row apart and half a step over. */
function scales(c: Ctx, ch: string, tube: TubeName, y0: number, y1: number, mid: number, wide: number, off: Fit, step = 0.017): void {
  const tb = c.t[tube], L = tb.length, rows = Math.max(1, Math.round(((y1 - y0) * L) / step));
  for (let r = 0; r < rows; r++) { const y = lerp(y0, y1, (r + 0.5) / rows), rad = tube === 'torso' ? 0.15 : tube.startsWith('leg') ? 0.07 : 0.045, n = Math.max(1, Math.round((wide * 2 * rad) / (step * 1.25))), da = (wide * 2) / n; for (let i = 0; i < n - (r % 2); i++) { const a = mid - wide + (i + 0.5 + (r % 2 ? 0.5 : 0)) * da; piping(c, ch, tb, (f) => [y + ((Math.pow(2 * f - 1, 2) - 0.5) * step * 0.8) / L, a + (f - 0.5) * da * 0.92], (th, tt) => off(th, tt) - 0.0004, 0.0013, 6, 4); } }
}

registerPart({
  id: 'tideskin',
  slot: 'top',
  ...filed('scifi | fantasy'),
  label: 'Deep-water skin, top',
  about: 'A second skin for a world that is all sea: smooth over the belly, scaled along the flanks and the shoulders, with a fin that lies along each forearm, gills cut through over the ribs and a row of lights by which those below tell one another apart.',
  walks: ['traveller', 'guard', 'labourer'],
  tags: ['skintight', 'sleeves'],
  channels: { main: { label: 'Skin', color: '#1f5d6b', kind: 'rubber' }, belly: { label: 'Belly & throat', color: '#9cc9c2', kind: 'rubber' }, fin: { label: 'Fins', color: '#2f8f8f', kind: 'plastic' }, scale: { label: 'Scales', color: '#0f3a46', kind: 'rubber' }, glow: { ...GLOW, color: '#8affd8' } },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.under + 0.002, hem = t.m('hips', 0.02), nk = t.m('neckMid', -0.004), F: Fit = () => O, g = lit(c, 'scale');
    bodice(c, 'main', hem, () => nk, O);
    c.loft('belly', t, { from: hem, to: nk - 0.004 / L, theta: [-1, 1], rows: 34, cols: 14, tear: false, warp: (p, _k, u, tt) => { const f = clamp((tt - hem) / (nk - hem), 0, 1), w = 0.3 + 0.34 * Math.sin(Math.PI * Math.pow(f, 0.8)), q = on(t, tt, FRONT + u * w, O + 0.0012 * Math.min(1, (1 - Math.abs(u)) * 8)); p.copy(q.p); } });
    for (const s of [0, Math.PI]) scales(c, 'scale', 'torso', hem + 0.012 / L, t.m('chest', -0.02), s, 0.42, F);
    scales(c, 'scale', 'torso', t.m('chest', -0.02), t.m('collar', -0.03), BACK, 0.7, F, 0.021);
    // three gills a side, open over the ribs: a lip and the dark behind it
    for (const s of [1, -1]) for (let i = 0; i < 3; i++) { const y = t.m('ribs', 0.03 - 0.026 * i), a0 = FRONT + s * 0.72, a1 = FRONT + s * 1.18; piping(c, 'scale', t, (f) => [y + (0.012 * Math.sin(Math.PI * f) - 0.012 * f) / L, lerp(a0, a1, f)], F, 0.0036, 12, 5); piping(c, 'belly', t, (f) => [y + (0.005 + 0.012 * Math.sin(Math.PI * f) - 0.012 * f) / L, lerp(a0, a1, f)], F, 0.0026, 12, 5); }
    for (const s of [1, -1]) for (let i = 0; i < 5; i++) if (!(c.torn && i % 2)) { const y = lerp(t.m('waist', -0.02), t.m('collar', -0.05), i / 4), a = FRONT + s * lerp(0.62, 0.74, Math.sin((Math.PI * i) / 4)), p = on(t, y, a, O + 0.0008); ball(c.m(g), facing(p.p, p.n, [0.0052, 0.0052, 0.0022]), skinAt(t, y), { rows: 3, cols: 8 }); }
    const w = arm.m('wrist', -0.004), sl = fitted(c, O, { tight: 0.0006, slack: 0.0002 });
    fittedSleeves(c, 'main', w, sl, { neck: () => t.m('neckBase', 0), lip: 0.002 });
    c.sides((side) => {
      const tube = c.tube('arm', side), T = `arm${side}` as TubeName, el = arm.m('elbow'), out = 90 * DEG;
      scales(c, 'scale', T, arm.m('shoulder', 0.02), el - 0.03 / AL, out, 0.75, sl, 0.015);
      // the fin: from behind the elbow to the wrist, spined
      const a = 250 * DEG, y0 = el + 0.01 / AL, y1 = w - 0.03 / AL, tall = (f: number) => (c.torn && side === 'R' ? 0.6 : 1) * 0.055 * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(1 - f, 0.62))), 0.8), P = (f: number, v: number, o: number) => { const q = on(tube, lerp(y0, y1, f) - (0.5 * v * tall(f)) / AL, a, sl(a, lerp(y0, y1, f)) - 0.002 + v * tall(f)); const sd = new Vector3().crossVectors(q.n, on(tube, y1, a, 0).p.clone().sub(on(tube, y0, a, 0).p).normalize()); return q.p.addScaledVector(sd, o); }, hold = c.rigid(side === 'L' ? 'LeftLowerArm' : 'RightLowerArm');
      for (const o of [0.0014, -0.0014]) sheet(c.m('fin'), 5, 20, (u, v, q) => void q.copy(P(u, v, o * (1 - 0.7 * v))), () => hold, new Vector3(o > 0 ? 1 : -1, 0, 0));
      for (const f of [0.12, 0.27, 0.42, 0.58, 0.74]) if (!(c.ragged && f === 0.42)) sweep(c.m('scale'), [P(f, 0, 0), P(f, 0.5, 0), P(f, 1.04, 0)], (k) => 0.0026 * (1 - 0.6 * k), hold, { cols: 5, caps: true });
      band(c, 'belly', tube, w - 0.012 / AL, w + 0.002 / AL, sl(0, w), 0.0018);
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.02), c.t.torso.m('neckBase', 0.004)), ...armCover(c.t.armL.m('wrist', -0.006))],
});

registerPart({
  id: 'tidelegs',
  slot: 'bottom',
  ...filed('scifi | fantasy'),
  label: 'Deep-water skin, legs',
  about: 'The legs of the deep-water skin, scaled down the outside, a long fin on the back of each calf.',
  walks: ['traveller', 'guard', 'labourer'],
  tags: ['trousers'],
  channels: { main: { label: 'Skin', color: '#1f5d6b', kind: 'rubber' }, belly: { label: 'Inside of the leg', color: '#9cc9c2', kind: 'rubber' }, fin: { label: 'Fins', color: '#2f8f8f', kind: 'plastic' }, scale: { label: 'Scales', color: '#0f3a46', kind: 'rubber' }, glow: { ...GLOW, color: '#8affd8' } },
  build(c) {
    const O = LAYER.under + 0.0014, leg = c.t.legL, LL = leg.length, end = leg.m('ankle', 0.012), knee = leg.m('knee'), F: Fit = () => O, g = lit(c, 'scale');
    seat(c, 'main', O, 0.0);
    trouserLegs(c, 'main', end, O, 0.002, finer(leg, knee, 26, 0.14), c.torn);
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side), T = `leg${side}` as TubeName, o = outer(sgn), inn = outer(-sgn);
      scales(c, 'scale', T, leg.m('hip', 0.0), end - 0.05 / LL, o, 0.62, F, 0.02);
      c.loft('belly', tube, { from: leg.m('hip', 0.08), to: end - 0.03 / LL, theta: [-1, 1], rows: 24, cols: 6, tear: false, warp: (p, k, u, tt) => void p.copy(on(tube, tt, inn + u * 0.5 * Math.pow(Math.sin(Math.PI * clamp(k, 0.02, 0.98)), 0.5), O + 0.001).p) });
      for (let i = 0; i < 6; i++) if (!(c.torn && i % 2)) { const y = lerp(leg.m('hip', 0.06), knee - 0.06 / LL, i / 5), p = on(tube, y, FRONT + (o === 0 ? -0.75 : 0.75), O + 0.0008); ball(c.m(g), facing(p.p, p.n, [0.005, 0.005, 0.0022]), skinAt(tube, y), { rows: 3, cols: 8 }); }
      const y0 = knee + 0.06 / LL, y1 = leg.m('ankle', -0.04), a = BACK, tall = (f: number) => (c.torn && sgn > 0 ? 0.55 : 1) * 0.07 * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(f, 1.5))), 0.8), hold = c.rigid(side === 'L' ? 'LeftLowerLeg' : 'RightLowerLeg'), P = (f: number, v: number, x: number) => { const y = lerp(y0, y1, f), q = on(tube, y, a, O - 0.002 + v * tall(f)); q.p.x += x; q.p.y -= 0.45 * v * tall(f); return q.p; };
      for (const x of [0.0016, -0.0016]) sheet(c.m('fin'), 5, 22, (u, v, q) => void q.copy(P(u, v, x * (1 - 0.7 * v))), () => hold, new Vector3(x > 0 ? 1 : -1, 0, 0));
      for (const f of [0.3, 0.45, 0.6, 0.74, 0.87]) if (!(c.ragged && f === 0.6)) sweep(c.m('scale'), [P(f, 0, 0), P(f, 0.5, 0), P(f, 1.04, 0)], (k) => 0.003 * (1 - 0.6 * k), hold, { cols: 5, caps: true });
    });
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt')), ...legCover(c.t.legL.m('ankle', 0.0))],
});

registerPart({
  id: 'gillmask',
  slot: 'mask',
  ...filed('scifi | fantasy'),
  label: 'Gill mask',
  about: 'A mask over the nose and the mouth with a frilled gill on either side of it that opens and shuts by itself, and turns water into something one can live on for the length of a working day.',
  walks: ['traveller', 'guard', 'labourer'],
  tags: ['rigid'],
  channels: { main: { label: 'Mask', color: '#17414c', kind: 'rubber' }, gill: { label: 'Gills', color: '#d8705a', kind: 'rubber' }, rim: { label: 'Rims', color: '#9cc9c2', kind: 'plastic' }, strap: { label: 'Strap', color: '#0f2a33', kind: 'rubber' }, glow: { ...GLOW, color: '#8affd8' } },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), head = c.t.head, tn = head.m('nose'), shell = muzzle(c, 0.0055 * hs, 0.004), top = (th: number) => tn + 0.06 - 0.09 * smoothstep(24, 62, fromFront(th)), W = 1.12;
    c.loft('main', 'head', { from: 0.05, to: top, theta: [FRONT - W, FRONT + W], rows: 12, cols: 34, tear: false, lipStart: 0.005, lipEnd: 0.005, offset: (_k, th, t) => shell(th, t) });
    piping(c, 'rim', 'head', (f) => { const th = FRONT + lerp(-W, W, f); return [top(th), th]; }, (th, t) => shell(th, t) + 0.0005 * hs, 0.0032 * hs, 30, 5);
    const n = onHead(c, tn - 0.13, FRONT, (shell(FRONT, tn - 0.13) + 0.0008 * hs) / hs); lathe(c.m('rim'), [[0.0175, 0], [0.019, 0.005], [0.015, 0.009], [0.0125, 0.0065]], stand(n.p, n.n, [hs, hs, hs], Y), hd, { cols: 16 }); lathe(c.m(lit(c, 'main')), [[0.0125, 0.006], [0, 0.0085]], stand(n.p, n.n, [hs, hs, hs], Y), hd, { cols: 12 });
    // the gills: a fan of plates standing off each cheek, each with a frill
    for (const s of [1, -1]) for (let i = 0; i < 4; i++) {
      if (c.torn && s < 0 && i > 1) continue;
      const a = FRONT + s * (0.72 + 0.17 * i), P = (f: number, v: number) => { const t = lerp(0.1, tn - 0.03 + 0.012 * i, f), q = onHead(c, t, a + s * (0.09 + 0.12 * v) * Math.sin(Math.PI * f), (Math.max(shell(a, t), 0.003 * hs) + (0.0005 + v * (0.026 + 0.003 * Math.sin(f * 40)) * Math.sin(Math.PI * clamp(f, 0.03, 0.97))) * hs) / hs); return q.p; };
      sheet(c.m('gill'), 4, 16, (u, v, q) => void q.copy(P(u, v)), () => hd, new Vector3(-s, 0, 0.6));
      sweep(c.m('rim'), spread(0, 1, 13).map((f) => P(f, 1)), 0.0016 * hs, hd, { cols: 4, caps: true });
    }
    c.loft('strap', 'head', { from: tn - 0.02, to: tn + 0.045, theta: [FRONT + W + 0.1, FRONT + TAU - W - 0.1], steps: 3, cols: 36, tear: false, offset: (_k, th, t) => Math.max(hairOffsetAt(c, t, th), 0) + 0.0036 * hs });
  },
});

registerPart({
  id: 'prospectorsuit',
  slot: 'top',
  ...filed('scifi'),
  label: 'Asteroid prospector\'s suit',
  about: 'The top of a pressure suit that has been its owner\'s only good investment: patched at the elbow with another suit, scorched along one side, hung with sample tubes and a reel of line, and the number of the claim painted over twice.',
  walks: ['labourer', 'traveller', 'rogue'],
  tags: ['bulky', 'thicksleeves', 'longsleeve'],
  channels: { main: { label: 'Cloth', color: '#a88d5c' }, second: { label: 'Patches', color: '#6c7278' }, ring: { label: 'Rings', color: '#8c8f92', kind: 'metal' }, joint: { label: 'Bellows & straps', color: '#33312e', kind: 'rubber' }, box: { label: 'Chest pack', color: '#c65a2a', kind: 'plastic' }, tube: { label: 'Sample tubes', color: '#b8d8d0', kind: 'glass', opacity: 0.6 }, rock: { label: 'Samples', color: '#7a5a3a', kind: 'felt' }, glow: { ...GLOW, color: '#ffc04a' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.top + 0.009, hem = t.m('hips', 0.01), nk = t.m('neckBase', 0.008), g = lit(c, 'ring');
    const fit: Fit = (th, tt) => O + 0.007 * Math.sin(Math.PI * clamp((tt - hem) / (nk - hem), 0, 1)) + 0.0025 * Math.sin(th * 5 + tt * 24);
    c.loft('main', t, { from: hem, to: nk, rows: 40, cols: 48, lipStart: 0.006, offset: (_k, th, tt) => fit(th, tt) });
    // quilting: two seams round the trunk; the neck ring; the belt ring
    strokes(c, 'ink', t, (th, tt) => fit(th, tt) + 0.0004, [t.m('waist', 0.02), t.m('ribs', 0.04)].map((y): [number, number, number, number] => [y, y, 0, TAU]), { taper: false, width: 0.0018, n: 44 });
    const collar = [[0.0, 0.02], [0.004, 0.031], [0.014, 0.031], [0.018, 0.023], [0.026, 0.023], [0.03, 0.029], [0.038, 0.027], [0.04, 0.016]] as const;
    c.loft('ring', t, { from: nk - 0.012 / L, to: nk + 0.028 / L, ks: collar.map(([y]) => y / 0.04), cols: 40, tear: false, offset: (k) => { const y = k * 0.04, i = collar.findIndex(([v]) => v >= y - 1e-6), a = collar[Math.max(0, i - 1)], b = collar[Math.max(0, i)]; return lerp(a[1], b[1], b[0] > a[0] ? (y - a[0]) / (b[0] - a[0]) : 0) - 0.004; } });
    band(c, 'ring', t, hem - 0.004 / L, hem + 0.022 / L, 0, 0, { tear: false, steps: 5, offset: (k, th, tt) => fit(th, tt) + 0.0055 * Math.pow(Math.sin(Math.PI * k), 0.4) });
    // straps and the pack on the chest: a dial, three switches, a lamp, two hoses round the ribs
    const G: Fit = (th, tt) => fit(th, tt) + 0.001, sk = torsoSkin(c);
    for (const s of [1, -1]) { const k = [on(t, t.m('waist', 0.05), FRONT + s * 0.66, G(FRONT, t.m('waist'))), on(t, t.m('chest', 0.02), FRONT + s * 0.56, G(FRONT, t.m('chest'))), on(t, t.m('collar', -0.045), FRONT + s * 0.68, O + 0.004), on(t, t.m('collar', 0.0), s > 0 ? 0 : Math.PI, O + 0.006), on(t, t.m('collar', -0.05), BACK - s * 0.62, O + 0.004), on(t, t.m('chest', -0.03), BACK - s * 0.5, G(BACK, t.m('chest')))]; k[3].p.set(s * (c.d.shX - 0.075), Math.max(k[3].p.y, c.d.shoulderY + 0.056 + O), -0.004); k[3].n.set(0, 1, 0); if (!(c.torn && s < 0)) ribbon(c.m('joint'), k, 0.016, 0.0044, sk); }
    const cy = t.m('chest', -0.045), cb = on(t, cy, FRONT, G(FRONT, cy) + 0.012), sc = skinAt(t, cy), q = (x: number, y: number, z = 0.0195) => ({ p: cb.p.clone().add(new Vector3(x, y, 0)).addScaledVector(cb.n, z), n: cb.n });
    block(c.m('box'), cb, Y, 0.16, 0.1, 0.038, sc, 0.9);
    lathe(c.m('ring'), [[0.021, 0], [0.021, 0.006], [0.0175, 0.008], [0.017, 0.005], [0, 0.005]], stand(q(-0.045, 0.012).p, cb.n, [1, 1, 1], Y), sc, { cols: 18 }); sweep(c.m(g), [q(-0.045, 0.012, 0.026).p, q(-0.037, 0.022, 0.026).p], 0.0018, sc, { cols: 4, caps: true });
    for (const i of [0, 1, 2]) { slab(c.m('joint'), q(0.004 + 0.021 * i, 0.02), Y, 0.013, 0.02, 0.006, sc); slab(c.m('ring'), q(0.004 + 0.021 * i, i === 1 ? 0.014 : 0.026, 0.024), Y, 0.006, 0.008, 0.007, sc); }
    lamp(c, q(0.026, -0.022), Y, 0.055, 0.017, sc, 'joint', g, 0.004);
    for (const s of [1, -1]) { port(c.m('ring'), q(s * 0.05, -0.05, 0.004).p, new Vector3(0, -1, 0.15).normalize(), 0.0115, 0.016, sc, 10); const h = [q(s * 0.05, -0.064, 0.006).p, on(t, t.m('waist', 0.025), FRONT + s * 0.6, G(FRONT, cy) + 0.02).p, on(t, t.m('waist', 0.03), FRONT + s * 1.2, G(FRONT, cy) + 0.014).p, on(t, t.m('ribs', 0.0), FRONT + s * 1.9, G(FRONT, cy) + 0.01).p, on(t, t.m('chest', -0.04), FRONT + s * 2.5, G(FRONT, cy) + 0.008).p]; if (!(c.torn && s > 0)) sweep(c.m('joint'), smooth(h, 8), (f) => 0.0085 * (1 + 0.09 * Math.sin(f * 190)), sk, { cols: 8, caps: true }); }
    // patches: one on the flank, stitched, one over the shoulder blade
    const pf: Fit = (th, tt) => fit(th, tt) + 0.0016;
    c.loft('second', t, { from: t.m('waist', -0.045), to: t.m('waist', 0.035), theta: [FRONT - 1.35, FRONT - 0.72], rows: 6, cols: 9, tear: false, offset: (_k, th, tt) => pf(th, tt) });
    c.loft('second', t, { from: t.m('chest', -0.03), to: t.m('chest', 0.045), theta: [BACK + 0.18, BACK + 0.9], rows: 6, cols: 9, tear: false, offset: (_k, th, tt) => pf(th, tt) });
    for (let i = 0; i < 5; i++) strokes(c, 'ink', t, (th, tt) => pf(th, tt) + 0.0004, [[t.m('waist', -0.05), t.m('waist', -0.038), FRONT - 1.3 + 0.13 * i, FRONT - 1.3 + 0.13 * i], [t.m('waist', 0.028), t.m('waist', 0.042), FRONT - 1.3 + 0.13 * i, FRONT - 1.3 + 0.13 * i]], { taper: false, width: 0.0016, n: 3 });
    // sample tubes in loops on the left of the belly
    for (let i = 0; i < 4; i++) { if (c.ragged && i === 2) continue; const a = FRONT + 0.72 + 0.17 * i, y = t.m('waist', -0.035), p = on(t, y, a, fit(a, y) + 0.0105), s2 = skinAt(t, y), up = (v: number) => p.p.clone().add(new Vector3(0, v, 0)); sweep(c.m('tube'), [up(-0.034), up(0.026)], 0.0088, s2, { cols: 10, caps: true }); ball(c.m('rock'), facing(up(-0.018), p.n, [0.0062, 0.011, 0.0062]), s2, { rows: 5, cols: 7 }); sweep(c.m('ring'), [up(0.026), up(0.036)], 0.0096, s2, { cols: 10, caps: true }); }
    band(c, 'joint', t, t.m('waist', -0.042), t.m('waist', -0.026), 0, 0, { theta: [FRONT + 0.6, FRONT + 1.36], cols: 12, tear: false, steps: 2, offset: (_k, th, tt) => fit(th, tt) + 0.0205 });
    // arms: cloth between rings, bellows at the elbow, one elbow from another suit
    const w = arm.m('wrist', -0.004), sl = fitted(c, O - 0.001, { tight: 0.006, slack: 0.008, folds: 0.002 }), el = arm.m('elbow');
    fittedSleeves(c, 'main', w, sl, { ink: 'ink', neck: () => nk });
    c.sides((side) => { const tube = c.tube('arm', side); bellows(c, side === 'L' ? 'joint' : 'second', tube, el - 0.045 / AL, el + 0.05 / AL, (th, y) => sl(th, y) + 0.0006, 0.0055, 0.016); bellows(c, 'joint', tube, arm.m('shoulder', 0.045), arm.m('shoulder', 0.085), (th, y) => sl(th, y) + 0.0006, 0.005, 0.014); band(c, 'ring', tube, w - 0.03 / AL, w + 0.004 / AL, 0, 0, { tear: false, steps: 6, offset: (k, th, y) => sl(th, y) + 0.006 * Math.pow(Math.sin(Math.PI * k), 0.3) }); if (side === 'L') { const p = on(tube, el + 0.1 / AL, 120 * DEG, sl(2, el) + 0.007); block(c.m('box'), p, on(tube, el, 120 * DEG, 0).p.sub(on(tube, w, 120 * DEG, 0).p).normalize(), 0.045, 0.07, 0.016, skinAt(tube, el + 0.1 / AL), 0.9); lamp(c, { p: p.p.clone().addScaledVector(p.n, 0.0085), n: p.n }, on(tube, el, 120 * DEG, 0).p.sub(on(tube, w, 120 * DEG, 0).p).normalize(), 0.03, 0.036, skinAt(tube, el + 0.1 / AL), 'joint', g, 0.002); } });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.015), c.t.torso.m('neckBase', 0.0)), ...armCover(c.t.armL.m('wrist', -0.008))],
});

registerPart({
  id: 'prospectorhelm',
  slot: 'hat',
  ...filed('scifi'),
  label: 'Prospector\'s helmet',
  about: 'A dented iron pot of a helmet with a small square window behind bars, two lamps on brackets and a crack in the glass mended with resin: outside air has been trying to get in for nineteen years.',
  walks: ['labourer', 'traveller', 'rogue'],
  tags: ['closed', 'sealed'],
  channels: { main: { label: 'Shell', color: '#b98a3c', kind: 'metal' }, ring: { label: 'Rings, bars & brackets', color: '#77797b', kind: 'metal' }, glass: { label: 'Window', color: '#a8d4d8', kind: 'glass', opacity: 0.34 }, dark: { label: 'Hoses & seals', color: '#26241f', kind: 'rubber' }, glow: { ...GLOW, label: 'Lamps', color: '#ffe2a0' } },
  hat: { hair: 'tuck', hidesEars: true },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), S = eggShell(c, 0.058), S1 = (th: number, t: number) => Math.min(S(th, t), 0.075 * hs), head = c.t.head, y0 = 0.17, y1 = head.m('brow') + 0.13, A = 0.86, P = (t: number, th: number, o = 0) => { const q = onHead(c, t, th, 0); return q.p.addScaledVector(q.n, S1(th, t) + o * hs); };
    // the shell, open at the window
    c.loft('main', 'head', { from: 0.02, to: 1, theta: [FRONT + A, FRONT + TAU - A], rows: 26, cols: 52, tear: false, offset: (_k, th, t) => S1(th, t) });
    c.loft('main', 'head', { from: y1, to: 1, theta: [FRONT - A, FRONT + A], rows: 10, cols: 20, tear: false, offset: (_k, th, t) => S1(th, t) });
    c.loft('main', 'head', { from: 0.02, to: y0, theta: [FRONT - A, FRONT + A], rows: 4, cols: 20, tear: false, offset: (_k, th, t) => S1(th, t) });
    c.loft('glass', 'head', { from: y0, to: y1, theta: [FRONT - A, FRONT + A], rows: 12, cols: 20, tear: false, offset: (_k, th, t) => S1(th, t) - 0.003 * hs });
    const N = 9, rim = [...spread(-1, 1, N).map((u) => P(y0, FRONT + u * A)), ...spread(0.12, 0.88, 7).map((v) => P(lerp(y0, y1, v), FRONT + A)), ...spread(1, -1, N).map((u) => P(y1, FRONT + u * A)), ...spread(0.88, 0.12, 7).map((v) => P(lerp(y0, y1, v), FRONT - A))];
    sweep(c.m('ring'), rim, (): [number, number] => [0.0085 * hs, 0.0085 * hs], hd, { closed: true, cols: 7 });
    for (const u of c.ragged ? [-0.36, 0.36] : [-0.36, 0.0, 0.36]) sweep(c.m('ring'), spread(0, 1, 9).map((v) => P(lerp(y0, y1, v), FRONT + u * A, 0.012 * Math.pow(Math.sin(Math.PI * v), 0.5))), 0.0042 * hs, hd, { cols: 6 });
    // rivets round the window, a ridge over the crown, the neck ring with its hoses
    for (const [i, p] of rim.entries()) if (i % 2 === 0 && !(c.torn && c.rand(i) < 0.4)) ball(c.m('main'), facing(p.clone().add(new Vector3(0, 0, 0.006 * hs)), new Vector3(0, 0, 1), 0.0042 * hs), hd, { rows: 4, cols: 7 });
    sweep(c.m('ring'), [...spread(y1 + 0.04, 1, 8).map((t) => P(t, FRONT, 0.002)), ...spread(0.98, 0.12, 14).map((t) => P(t, BACK, 0.002))], (): [number, number] => [0.014 * hs, 0.006 * hs], hd, { cols: 6, caps: true, up: X });
    piping(c, 'ring', 'head', (f) => [0.035, f * TAU], (th, t) => S1(th, t) - 0.004 * hs, 0.0115 * hs, 60, 8);
    for (const s of [1, -1]) {
      const e = P(0.46, FRONT + s * 1.62), n = new Vector3(s, 0, 0), m = stand(e, n, [hs, hs, hs], Y); lathe(c.m('ring'), [[0.034, -0.004], [0.034, 0.008], [0.026, 0.014], [0.012, 0.015], [0, 0.015]], m, hd, { cols: 18 });
      if (c.torn && s < 0) continue;
      // the lamps, up beside the brow, looking forward
      const b = P(y1 + 0.02, FRONT + s * 1.18, 0.024), z = new Vector3(0, -0.05, 1).normalize(), lm = stand(b, z, [hs, hs, hs], Y); sweep(c.m('ring'), [P(y1 - 0.08, FRONT + s * 1.3, 0), P(y1 - 0.03, FRONT + s * 1.24, 0.018), b], 0.006 * hs, hd, { cols: 6 }); lathe(c.m('ring'), [[0, -0.03], [0.012, -0.028], [0.02, -0.01], [0.022, 0.012], [0.019, 0.013], [0.018, 0.009]], lm, hd, { cols: 14 }); lathe(c.m(lit(c, 'dark', s > 0 ? 3 : 5)), [[0.018, 0.009], [0, 0.012]], lm, hd, { cols: 12 });
      sweep(c.m('dark'), smooth([P(0.2, FRONT + s * 1.62, 0.004), P(0.1, FRONT + s * 1.9, 0.022), P(0.07, FRONT + s * 2.5, 0.02), P(0.1, FRONT + s * 2.95, 0.006)], 6), (f) => 0.0095 * hs * (1 + 0.08 * Math.sin(f * 120)), hd, { cols: 8, caps: true });
    }
    // the mended crack
    if (c.ragged) { const o: [number, number] = [lerp(y0, y1, 0.66), FRONT + 0.42]; for (const [dy, da] of [[0.12, 0.2], [-0.16, 0.12], [0.03, -0.3], [-0.08, -0.16]]) sweep(c.m('dark'), [P(o[0], o[1], -0.001), P(o[0] + dy * 0.5, o[1] + da * 0.6, -0.001), P(o[0] + dy, o[1] + da, -0.001)], (f) => 0.0016 * hs * (1 - 0.7 * f), hd, { cols: 4 }); }
  },
});

registerPart({
  id: 'fincrest',
  slot: 'hat',
  ...filed('scifi fantasy | horror'),
  label: 'Fin on the head',
  about: 'A sail of skin on seven spines from the brow to the nape, and a smaller one behind each ear: raised for joy, for anger and for rain. It takes the place of hair.',
  walks: ['townsfolk', 'learned', 'guard', 'rogue', 'performer'],
  channels: { main: { label: 'Skin of the fin', color: '#d9764a', kind: 'plastic' }, spine: { label: 'Spines', color: '#7a3426', kind: 'plastic' }, spot: { label: 'Spots', color: '#f2c46a', kind: 'plastic' } },
  hat: { hair: 'hide' },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), brow = c.t.head.m('brow') + 0.12, N = 7, total = 1 - brow + 0.72, arc = (f: number): [number, number] => { const s = f * total; return s < 1 - brow ? [brow + s, FRONT] : [1 - (s - (1 - brow)), BACK]; };
    const P = (f: number, v: number, x: number) => { const [t, a] = arc(clamp(f, 0, 1)), q = onHead(c, Math.min(t, 0.999), a, 0), k = (f * (N - 1)) % 1, notch = 1 - 0.2 * Math.sin(Math.PI * k), tear = c.torn && f > 0.32 && f < 0.5 ? 0.45 : 1, h = 0.088 * Math.pow(Math.sin(Math.PI * lerp(0.1, 0.94, Math.pow(f, 0.85))), 0.8) * notch * tear, up = q.n.clone().lerp(new Vector3(0, 0.75, -0.66), 0.35 * v).normalize(); return q.p.addScaledVector(up, (-0.003 + v * h) * hs).add(new Vector3(x * hs, 0, 0)); };
    for (const x of [0.0022, -0.0022]) sheet(c.m('main'), 6, 66, (u, v, q) => void q.copy(P(u, v, x * (1 - 0.7 * v))), () => hd, new Vector3(x > 0 ? 1 : -1, 0, 0));
    for (let i = 0; i < N; i++) { if (c.ragged && i === 4) continue; const f = i / (N - 1); sweep(c.m('spine'), spread(0, 1.07, 6).map((v) => P(f, v, 0)), (k) => 0.0056 * hs * (1 - 0.7 * k), hd, { cols: 6, caps: true }); }
    for (let i = 0; i < N - 1; i++) for (const s of [1, -1]) { const p = P((i + 0.5) / (N - 1), 0.46, s * 0.0022); ball(c.m('spot'), facing(p, new Vector3(s, 0, 0), [0.0075 * hs, 0.0075 * hs, 0.0014 * hs]), hd, { rows: 3, cols: 9 }); }
    for (const s of [1, -1]) { const E = (f: number, v: number) => { const t = lerp(0.24, 0.62, f), th = FRONT + s * 1.98, q = onHead(c, t, th, 0), k = (f * 3) % 1, h = 0.046 * Math.sin(Math.PI * lerp(0.12, 0.92, f)) * (1 - 0.22 * Math.sin(Math.PI * k)); return q.p.addScaledVector(q.n.clone().add(new Vector3(0, 0.1, -0.55)).normalize(), (-0.002 + v * h) * hs); }; if (c.torn && s < 0) continue; for (const o of [1, -1]) sheet(c.m('main'), 4, 18, (u, v, q) => void q.copy(E(u, v)).add(new Vector3(0, 0, o * 0.0014 * hs * (1 - 0.6 * v))), () => hd, new Vector3(0, 0, o)); for (let i = 0; i < 4; i++) sweep(c.m('spine'), [E(i / 3, 0), E(i / 3, 0.5), E(i / 3, 1.08)], (k) => 0.0036 * hs * (1 - 0.7 * k), hd, { cols: 5, caps: true }); }
  },
});

registerPart({
  id: 'ridgecrest',
  slot: 'hat',
  ...filed('scifi fantasy | horror'),
  label: 'Bony ridges on the head',
  about: 'Plates of horn in three rows, from the bridge of the nose over the crown and down to the nape, the middle one the tallest: a people that settles most things by leaning forward.',
  walks: ['guard', 'labourer', 'rogue', 'learned', 'townsfolk'],
  channels: { main: { label: 'Plates', color: '#8a6a52', kind: 'plastic' }, edge: { label: 'Edges', color: '#c9ad88', kind: 'plastic' } },
  hat: { hair: 'hide' },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), head = c.t.head, brow = head.m('brow') + 0.015;
    const row = (off: number, n: number, from: number, back: number, size: number, gone: number[]) => { const total = 1 - from + back; for (let i = 0; i < n; i++) { if (gone.includes(i)) continue; const s = (i / (n - 1)) * total, front = s < 1 - from, t = front ? from + s : 1 - (s - (1 - from)), th = front ? FRONT - off / Math.max(0.35, Math.sin(Math.PI * clamp(t, 0.1, 0.9))) : BACK + off / Math.max(0.35, Math.sin(Math.PI * clamp(t, 0.1, 0.9))), q = onHead(c, Math.min(t, 0.985), th, -0.002), k = size * (0.62 + 0.55 * Math.sin(Math.PI * Math.pow(i / (n - 1), 0.75))), dir = onHead(c, clamp(front ? t + 0.05 : t - 0.05, 0.02, 0.985), th, 0).p.sub(onHead(c, clamp(front ? t - 0.03 : t + 0.03, 0.02, 0.985), th, 0).p).normalize(), sd = new Vector3().crossVectors(q.n, dir).normalize(), P = (a: number, w: number, h: number) => q.p.clone().addScaledVector(dir, a * k * hs).addScaledVector(sd, w * k * hs).addScaledVector(q.n, h * k * hs);
        // a plate: broad at the foot, an edge along the top that leans back
        sweep(c.m('main'), [P(-1.0, 0, 0), P(-0.4, 0, 0.5), P(0.35, 0, 0.62), P(1.15, 0, 0.42)], (f): [number, number] => [(0.62 * Math.sin(Math.PI * lerp(0.1, 0.86, f)) + 0.05) * k * hs, (0.6 * Math.sin(Math.PI * lerp(0.12, 0.9, f)) + 0.05) * k * hs], hd, { cols: 8, caps: true, up: q.n });
        sweep(c.m('edge'), [P(-0.55, 0, 0.72), P(0.0, 0, 1.08), P(0.6, 0, 1.12), P(1.2, 0, 0.75)], (f) => 0.13 * k * hs * Math.sin(Math.PI * lerp(0.15, 0.9, f)), hd, { cols: 6, caps: true, up: q.n }); } };
    row(0, 10, brow, 0.68, 0.0235, c.torn ? [3, 6] : c.ragged ? [6] : []);
    for (const s of [1, -1]) row(s * 0.42, 7, brow + 0.16, 0.42, 0.0155, c.torn && s > 0 ? [2, 3] : []);
    // knuckles of bone over the brows
    for (const s of [1, -1]) for (let i = 0; i < 4; i++) { const q = onHead(c, brow + 0.012 + 0.02 * Math.sin(i), FRONT + s * (0.24 + 0.17 * i), 0); ball(c.m('main'), facing(q.p, q.n, [0.0115 * hs, 0.0072 * hs, 0.0058 * hs], s * 0.25), hd, { rows: 5, cols: 8 }); }
  },
});

/** Long bands wound round a tube, each lap over the one before, and where their edges are, a line. */
function wound(c: Ctx, ch: string, tube: Parameters<Ctx['loft']>[1], a: number, b: number, len: number, base: Fit, o: { pitch?: number; tilt?: number; seed?: number } = {}): void {
  const pitch = (o.pitch ?? 0.034) / len, tilt = (o.tilt ?? 0.012) / len, n = Math.max(1, Math.round((b - a) / pitch)), p = (b - a) / n;
  const lap: Fit = (th, t) => { const x = (t - a - tilt * Math.sin(th + (o.seed ?? 0))) / p, f = x - Math.floor(x); return base(th, t) + 0.0042 * (1 - f) + 0.0004 * Math.sin(th * 7 + Math.floor(x) * 2); };
  c.loft(ch, tube, { from: a, to: b, rows: n * 6, cols: 36, offset: (_k, th, t) => lap(th, t) });
}

registerPart({
  id: 'cryowraps',
  slot: 'top',
  ...filed('scifi'),
  label: 'Cold-sleep wraps, top',
  about: 'Wide bands of pale cloth wound round the trunk and the arms, with a woven cooling line between them and a few round pads where the wires were: what one wakes up in, after a hundred and forty years, with nobody about.',
  walks: ['traveller', 'learned', 'labourer', 'townsfolk'],
  tags: ['skintight', 'sleeves'],
  channels: { main: { label: 'Bands', color: '#dfe6e8' }, line: { label: 'Cooling line', color: '#5fb4c9', kind: 'rubber' }, pad: { label: 'Pads', color: '#c3cbd0', kind: 'plastic' }, glow: { ...GLOW, color: '#9ae8ff' } },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.under + 0.0012, hem = t.m('hips', 0.02), top = t.m('chest', 0.05), F: Fit = () => O, g = lit(c, 'pad');
    wound(c, 'main', t, hem, top, L, F, { pitch: 0.044, tilt: 0.014 });
    // the cooling line, down the front in loops, and the pads
    piping(c, 'line', t, (f) => [lerp(top - 0.02 / L, hem + 0.03 / L, f), FRONT + 0.52 * Math.sin(f * 15)], () => O + 0.0022, 0.0056, 90, 8);
    for (const [y, a] of [[t.m('chest', -0.005), FRONT + 0.6], [t.m('chest', -0.03), FRONT - 0.78], [t.m('waist', 0.02), FRONT + 0.95]] as const) { const p = on(t, y, a, O + 0.003), m = stand(p.p, p.n, [1, 1, 1], Y); lathe(c.m('pad'), [[0.017, 0], [0.016, 0.0035], [0.007, 0.0045], [0.006, 0.008], [0, 0.0085]], m, skinAt(t, y), { cols: 14 }); }
    const p = on(t, t.m('chest', 0.02), BACK, O + 0.008), s0 = skinAt(t, t.m('chest')); if (!c.torn) { block(c.m('pad'), p, Y, 0.05, 0.06, 0.014, s0, 0.9); lamp(c, { p: p.p.clone().addScaledVector(p.n, 0.0072), n: p.n }, Y, 0.03, 0.01, s0, 'line', g, 0.002); }
    c.sides((side, sgn) => {
      const tube = c.tube('arm', side), a0 = arm.m('shoulder', 0.035), w = arm.m('wrist', -0.002), loose = c.ragged && sgn > 0 ? arm.m('elbow', 0.03) : a0;
      wound(c, 'main', tube, loose, w, AL, F, { pitch: 0.031, tilt: 0.008, seed: sgn > 0 ? 3 : 5 });
      piping(c, 'line', tube, (f) => [lerp(loose + 0.02 / AL, w - 0.02 / AL, f), 90 * DEG + 0.5 * Math.sin(f * 13)], () => O + 0.002, 0.0048, 50, 7);
      if (c.ragged && sgn > 0) { const q = on(tube, loose, 300 * DEG, O + 0.004); ribbon(c.m('main'), [q, { p: q.p.clone().add(new Vector3(0.012, -0.05, -0.01)), n: q.n }, { p: q.p.clone().add(new Vector3(0.006, -0.12, -0.004)), n: q.n }], 0.013, 0.002, c.rigid('LeftLowerArm')); }
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.02), c.t.torso.m('chest', 0.03)), ...armCover(c.t.armL.m('wrist', -0.006)).slice(0, c.ragged ? 0 : undefined)],
});

registerPart({
  id: 'cryolegs',
  slot: 'bottom',
  ...filed('scifi'),
  label: 'Cold-sleep wraps, legs',
  about: 'The same pale bands from the waist to the ankles, over short trunks, the cooling line wound in with them.',
  walks: ['traveller', 'learned', 'labourer', 'townsfolk'],
  tags: ['trousers'],
  channels: { main: { label: 'Bands', color: '#dfe6e8' }, line: { label: 'Cooling line', color: '#5fb4c9', kind: 'rubber' } },
  build(c) {
    const O = LAYER.under + 0.0008, leg = c.t.legL, LL = leg.length, F: Fit = () => O + 0.0004, end = leg.m('ankle', 0.008);
    const top = seat(c, 'main', O + 0.001, 0.0);
    trouserLegs(c, 'main', leg.m('hip', 0.09), O + 0.001, 0.002, 14, false);
    band(c, 'main', c.t.torso, top - 0.05, top + 0.004, O + 0.0012, 0.0022);
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side), a = leg.m('hip', 0.075), stop = c.torn && sgn > 0 ? leg.m('knee', -0.02) : end;
      wound(c, 'main', tube, a, stop, LL, F, { pitch: 0.043, tilt: 0.011, seed: sgn > 0 ? 7 : 9 });
      piping(c, 'line', tube, (f) => [lerp(a + 0.02 / LL, stop - 0.03 / LL, f), FRONT + (outer(sgn) === 0 ? -0.35 : 0.35) + 0.42 * Math.sin(f * 17)], () => O + 0.0022, 0.0054, 80, 8);
    });
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt')), ...legCover(c.t.legL.m('hip', 0.09))],
});

registerPart({
  id: 'arenarig',
  slot: 'harness',
  ...filed('scifi wasteland'),
  label: 'Arena fighter\'s rig',
  about: 'One arm in plate up to the ear, the rest bare: a great lamed shoulder with a number on it, held by two straps that meet in a lit boss on the breastbone, which goes dark when the referee says so.',
  walks: ['guard', 'performer', 'rogue'],
  tags: ['armor'],
  channels: { main: { label: 'Plate', color: '#8a3a2c', kind: 'metal' }, edge: { label: 'Edges & boss', color: '#c9a24e', kind: 'metal' }, strap: { label: 'Straps', color: '#2c2420', kind: 'leather' }, number: { label: 'Number', color: '#efe6d2', kind: 'plastic' }, glow: { ...GLOW, color: '#ff5a3a' } },
  build(c) {
    const t = c.t.torso, G = topGap(c) + 0.004, sk = torsoSkin(c), d = c.d, arm = c.t.armL, AL = arm.length, g = lit(c, 'strap');
    // straps: from the boss up over both shoulders, round under each arm, and behind to a ring
    const boss = on(t, t.m('chest', -0.015), FRONT, G + 0.004), rear = on(t, t.m('chest', 0.0), BACK, G + 0.004);
    for (const s of [1, -1]) {
      const up = [boss, on(t, t.m('chest', 0.05), FRONT + s * 0.42, G), on(t, t.m('collar', -0.035), FRONT + s * 0.76, G), on(t, t.m('collar', 0.0), s > 0 ? 0 : Math.PI, G), on(t, t.m('collar', -0.045), BACK - s * 0.7, G), on(t, t.m('chest', 0.04), BACK - s * 0.32, G), rear].map((q) => ({ p: q.p.clone(), n: q.n.clone() })); up[3].p.set(s * (d.shX - 0.07), Math.max(up[3].p.y, d.shoulderY + 0.05 + topLayer(c)), -0.004); up[3].n.set(0, 1, 0);
      ribbon(c.m('strap'), up, 0.017, 0.005, sk);
      const ease = topEase(c), y = (f: number) => t.m('chest', lerp(-0.02, -0.075, Math.sin(Math.PI * f))); if (!(c.torn && s > 0)) ribbon(c.m('strap'), spread(0, 1, 9).map((f) => { const a = FRONT + s * lerp(0.06, Math.PI - 0.06, f); return on(t, y(f), a, G + ease(a, y(f))); }), 0.016, 0.005, sk);
      for (const f of [0.3, 0.7]) { const a = FRONT + s * lerp(0.06, Math.PI - 0.06, f); if (!(c.ragged && f > 0.5)) button(c, 'edge', y(f), a, G + ease(a, y(f)) + 0.004, 0.008); }
    }
    const m = stand(boss.p, boss.n, [1, 1, 1], Y), sb = skinAt(t, t.m('chest')); lathe(c.m('edge'), [[0.044, -0.002], [0.044, 0.007], [0.037, 0.013], [0.03, 0.012], [0.028, 0.008]], m, sb, { cols: 24 }); lathe(c.m(g), [[0.028, 0.008], [0.014, 0.012], [0, 0.013]], m, sb, { cols: 18 }); for (let i = 0; i < 3; i++) { const w = 90 * DEG + (i / 3) * TAU, e = (r: number) => boss.p.clone().add(new Vector3(Math.cos(w) * r, Math.sin(w) * r, 0)).addScaledVector(boss.n, 0.0135); sweep(c.m('edge'), [e(0.006), e(0.032)], 0.0034, sb, { cols: 5, caps: true }); }
    ringOn(c.m('edge'), rear, 0.024, 0.005, skinAt(t, t.m('chest')));
    // the shoulder: five lames down the right arm and a guard that stands beside the neck
    const tube = c.tube('arm', 'R'), g0 = (c.has('top', 'thicksleeves') ? LAYER.outer : Math.max(LAYER.top, topGap(c))) + 0.01, a0 = arm.m('shoulder', -0.03), up = 90 * DEG;
    for (let i = 0; i < 5; i++) { if (c.torn && i === 3) continue; const y0 = a0 + (0.034 * i) / AL, y1 = y0 + 0.052 / AL, w = 1.75 - 0.08 * i, h = 0.017 - 0.0024 * i; c.loft('main', tube, { from: y0, to: y1, theta: [up - w, up + w], rows: 6, cols: 24, tear: false, lipEnd: 0.005, lipStart: 0.003, offset: (k, th) => g0 + h * (0.45 + 0.55 * Math.sin(Math.PI * lerp(0.15, 0.7, k))) * (1 - 0.5 * Math.pow(Math.abs(th - up) / w, 4)) + 0.004 * k }); piping(c, 'edge', tube, (f) => [y1 - 0.002 / AL, up + lerp(-w, w, f)], (th) => g0 + h * 0.86 * (1 - 0.5 * Math.pow(Math.abs(th - up) / w, 4)) + 0.0045, 0.0032, 26, 5); }
    for (let i = 0; i < 2; i++) { const y0 = arm.m('elbow', 0.02 + 0.05 * i), y1 = y0 + 0.062 / AL; c.loft('main', tube, { from: y0, to: y1, theta: [up - 1.5, up + 1.5], rows: 5, cols: 20, tear: false, lipEnd: 0.004, lipStart: 0.003, offset: (k) => g0 - 0.004 + 0.007 * Math.sin(Math.PI * lerp(0.2, 0.7, k)) }); band(c, 'strap', tube, y0 + 0.02 / AL, y0 + 0.036 / AL, g0 - 0.006, 0.003, { tear: false }); }
    const sh = c.rigid('Chest'), nk = (u: number, v: number) => { const a = lerp(-1.0, 1.15, u), x = -(d.shX - 0.052 + 0.034 * v), z = -0.012 + 0.092 * Math.sin(a), y = d.shoulderY + 0.045 + topLayer(c) + v * 0.082 * Math.pow(Math.cos(a * 0.92), 0.7); return new Vector3(x + 0.02 * (1 - Math.cos(a)), y, z); };
    if (!c.torn) { for (const o of [1, -1]) sheet(c.m('main'), 5, 16, (u, v, q) => void q.copy(nk(u, v)).add(new Vector3(o * 0.0026, 0, 0)), () => sh, new Vector3(o, 0, 0)); sweep(c.m('edge'), spread(0, 1, 17).map((u) => nk(u, 1)), 0.0042, sh, { cols: 6, caps: true }); }
    // the number: two strokes and a bar on the big lame
    for (const [a, b] of [[-0.3, -0.3], [-0.05, -0.05], [0.14, 0.4]] as const) piping(c, 'number', tube, (f) => [a0 + lerp(0.006, 0.026, f) / AL, up + lerp(a, b, f)], () => g0 + 0.0155, 0.0036, 5, 5);
  },
});

registerPart({
  id: 'arenahelm',
  slot: 'hat',
  ...filed('scifi wasteland'),
  label: 'Arena fighter\'s helmet',
  about: 'A closed helmet with a slit in the shape of a T that shines from inside and a blade of metal over the crown like half a wheel: the crowd in the ninety-first row has to know who that is.',
  walks: ['guard', 'performer', 'rogue'],
  tags: ['closed'],
  channels: { main: { label: 'Helmet', color: '#8a3a2c', kind: 'metal' }, edge: { label: 'Crest & edges', color: '#c9a24e', kind: 'metal' }, dark: { label: 'Slit', color: '#141316', kind: 'rubber' }, glow: { ...GLOW, color: '#ff5a3a' } },
  hat: { hair: 'hide', hidesEars: true },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), head = c.t.head, S = eggShell(c, 0.034), nose = noseClear(c), eye = head.m('eyes'), F: Fit = (th, t) => Math.max(S(th, t), nose(th, t) + 0.012 * hs), P = (t: number, th: number, o = 0) => { const q = onHead(c, t, th, 0); return q.p.addScaledVector(q.n, F(th, t) + o * hs); }, low = (th: number) => 0.03 + 0.05 * smoothstep(60, 150, fromFront(th));
    c.loft('main', 'head', { from: low, to: 1, rows: 32, cols: 64, tear: false, lipStart: 0.008, offset: (_k, th, t) => F(th, t) + 0.006 * hs * near(th, FRONT, 0.5) * smoothstep(0.55, 0.2, t) });
    piping(c, 'edge', 'head', (f) => { const th = f * TAU; return [low(th) + 0.012, th]; }, (th, t) => F(th, t) + 0.001 * hs + 0.006 * hs * near(th, FRONT, 0.5) * smoothstep(0.55, 0.2, t), 0.0048 * hs, 70, 5);
    // the slit: a dark T, a lit one in it, a raised edge
    const g = lit(c, 'dark'), T = (ch: string, k: number, o: number) => { c.loft(ch, 'head', { from: (th) => eye - 0.035 * k - 0.045 * Math.abs(th - FRONT) * k, to: (th) => eye + 0.04 * k + 0.02 * Math.abs(th - FRONT), theta: [FRONT - 0.92 * (0.9 + 0.1 * k), FRONT + 0.92 * (0.9 + 0.1 * k)], rows: 5, cols: 22, tear: false, offset: (_k, th, t) => F(th, t) + 0.006 * hs * near(th, FRONT, 0.5) * smoothstep(0.55, 0.2, t) + o * hs }); c.loft(ch, 'head', { from: 0.09 + 0.02 * (1 - k), to: eye - 0.02, theta: [FRONT - 0.13 * k, FRONT + 0.13 * k], rows: 8, cols: 4, tear: false, offset: (_k, th, t) => F(th, t) + 0.006 * hs * near(th, FRONT, 0.5) * smoothstep(0.55, 0.2, t) + (o + 0.0003) * hs }); };
    T('edge', 1.3, 0.0012); T('dark', 1.0, 0.0024); if (!c.torn) T(g, 0.55, 0.0034);
    for (const s of [1, -1]) { for (let i = 0; i < 4; i++) if (!(c.ragged && i === 1)) piping(c, 'dark', 'head', (f) => [lerp(0.13, 0.27, f) + 0.012 * i, FRONT + s * (0.42 + 0.15 * i)], (th, t) => F(th, t) - 0.0004 * hs, 0.0032 * hs, 6, 5); const e = P(eye - 0.02, FRONT + s * 1.66); lathe(c.m('edge'), [[0.027, -0.004], [0.027, 0.005], [0.019, 0.01], [0, 0.011]], stand(e, new Vector3(s, 0, 0), [hs, hs, hs], Y), hd, { cols: 16 }); }
    // the crest: half a wheel on its edge
    const total = 1 - (eye + 0.2) + 0.62, C = (f: number, v: number, x: number) => { const s = f * total, a0 = eye + 0.2, front = s < 1 - a0, t = front ? a0 + s : 1 - (s - (1 - a0)), q = onHead(c, Math.min(t, 0.999), front ? FRONT : BACK, 0), h = 0.066 * Math.pow(Math.sin(Math.PI * lerp(0.06, 0.95, f)), 0.65) * (c.torn && f > 0.55 ? 0.35 : 1); return q.p.addScaledVector(q.n, F(front ? FRONT : BACK, Math.min(t, 0.999)) + (-0.004 + v * h) * hs).add(new Vector3(x * hs, 0, 0)); };
    for (const x of [0.005, -0.005]) sheet(c.m('edge'), 5, 44, (u, v, q) => void q.copy(C(u, v, x * (1 - 0.75 * v))), () => hd, new Vector3(x > 0 ? 1 : -1, 0, 0));
    sweep(c.m('edge'), spread(0, 1, 36).map((f) => C(f, 1, 0)), 0.0026 * hs, hd, { cols: 5, caps: true });
    for (let i = 1; i < 8; i++) for (const s of [1, -1]) sweep(c.m('main'), [C(i / 8, 0.15, s * 0.0052), C(i / 8, 0.85, s * 0.0028)], 0.0022 * hs, hd, { cols: 4, caps: true });
  },
});

/** Rings of shell on a tube, each over the one below it. */
const segments = (c: Ctx, ch: string, tube: Parameters<Ctx['loft']>[1], a: number, b: number, n: number, base: Fit, h: number, theta?: [number, number], dir = 1): void => { for (let i = 0; i < n; i++) { const y0 = lerp(a, b, i / n), y1 = lerp(a, b, (i + 1.18) / n); if (c.torn && c.rand(i * 7 + Math.round(a * 97)) < 0.22) continue; c.loft(ch, tube, { from: y0, to: Math.min(y1, b + (b - a) * 0.02), theta, rows: 5, cols: theta ? 18 : 34, tear: false, lipStart: dir > 0 ? 0.003 : 0.001, lipEnd: dir > 0 ? 0.001 : 0.003, offset: (k, th, t) => base(th, t) + h * (dir > 0 ? 1 - 0.75 * k : 0.25 + 0.75 * k) }); } };

registerPart({
  id: 'hivesuit',
  slot: 'top',
  ...filed('scifi | horror'),
  label: 'Hive worker\'s suit, top',
  about: 'Rings of brown shell over a black quilt, the same for all of them, with bars of light on the breast for the number and a hump of tanks between the shoulders. There is no name in it, and no pocket for anything of one\'s own.',
  walks: ['labourer', 'guard'],
  tags: ['armor', 'thicksleeves'],
  channels: { main: { label: 'Shell', color: '#8a6a2c', kind: 'plastic' }, dark: { label: 'Quilt', color: '#1f1c18', kind: 'rubber' }, plate: { label: 'Breast & hump', color: '#5e4720', kind: 'plastic' }, glow: { ...GLOW, color: '#ffb52e' } },
  build(c) {
    const t = c.t.torso, arm = c.t.armL, AL = arm.length, O = LAYER.top, hem = t.m('hips', 0.015), nk = t.m('neckMid', -0.004), F: Fit = () => O, g = lit(c, 'dark');
    bodice(c, 'dark', hem, () => nk, O);
    bellows(c, 'dark', t, t.m('neckBase', -0.004), nk, (_th, tt) => lerp(O, 0.006, smoothstep(t.m('neckBase', -0.004), nk, tt)), 0.005, 0.012);
    segments(c, 'main', t, hem, t.m('chest', -0.07), 6, F, 0.0085);
    // the breast: two shells that meet in a keel, bars of light on the left one
    c.loft('plate', t, { from: t.m('chest', -0.085), to: (th) => t.m('collar', -0.02 - 0.035 * near(th, FRONT, 0.5)), rows: 14, cols: 48, tear: false, lipStart: 0.005, lipEnd: 0.005, offset: (k, th) => O + 0.0075 + 0.006 * Math.sin(Math.PI * k) + 0.007 * near(th, FRONT, 0.35) });
    for (let i = 0; i < 5; i++) { const on1 = [1, 1, 0, 1, 1][i]; strip(c, on1 ? g : 'dark', t, (f) => [t.m('chest', lerp(-0.035, 0.012, f)), FRONT + 0.4 + 0.085 * i], () => O + 0.0142, 0.0036, 6, 0.0026); }
    // the hump: three shells down the spine, breathing holes along it
    for (let i = 0; i < 3; i++) { if (c.torn && i === 2) continue; const y = t.m('chest', 0.045 - 0.052 * i), p = on(t, y, BACK, O + 0.014), s = skinAt(t, y), w = 0.098 - 0.014 * i; ball(c.m('plate'), facing(p.p, p.n.clone().add(new Vector3(0, 0.25, 0)).normalize(), [w, 0.047, 0.043 - 0.006 * i]), s, { rows: 9, cols: 16 }); for (const x of [-1, 1]) { const q = p.p.clone().add(new Vector3(x * w * 0.5, -0.012, 0)).addScaledVector(p.n, 0.0345 - 0.005 * i); ball(c.m(i === 1 ? g : 'dark'), facing(q, p.n.clone().add(new Vector3(x * 0.4, 0.1, 0)).normalize(), [0.0085, 0.0085, 0.0045]), s, { rows: 4, cols: 9 }); } }
    const w = arm.m('wrist', -0.006), sl = fitted(c, O - 0.002, { tight: 0.003, slack: 0.003 }), el = arm.m('elbow');
    fittedSleeves(c, 'dark', w, sl, { neck: () => t.m('neckBase', 0) });
    c.sides((side) => { const tube = c.tube('arm', side); segments(c, 'main', tube, arm.m('shoulder', -0.03), arm.m('shoulder', 0.075), 3, (th, y) => sl(th, y) + 0.004 * Math.max(0, Math.sin(th)), 0.0095, [90 * DEG - 1.7, 90 * DEG + 1.7], -1); segments(c, 'main', tube, arm.m('bicep', 0.02), el - 0.03 / AL, 2, sl, 0.0065, undefined, -1); segments(c, 'main', tube, el + 0.035 / AL, w - 0.004 / AL, 4, sl, 0.0075, undefined, -1); for (const s of [0.35, -0.35]) { const p = on(tube, el - 0.002 / AL, 270 * DEG + s, sl(0, el) + 0.003); ball(c.m('plate'), facing(p.p, p.n, [0.017, 0.022, 0.009]), skinAt(tube, el), { rows: 5, cols: 9 }); } });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.015), c.t.torso.m('neckBase', 0.0)), ...armCover(c.t.armL.m('wrist', -0.008))],
});

registerPart({
  id: 'hivelegs',
  slot: 'bottom',
  ...filed('scifi | horror'),
  label: 'Hive worker\'s suit, legs',
  about: 'The same rings of shell down each leg, with a cap on the knee and black quilting where they bend.',
  walks: ['labourer', 'guard'],
  tags: ['trousers', 'armor'],
  channels: { main: { label: 'Shell', color: '#8a6a2c', kind: 'plastic' }, dark: { label: 'Quilt', color: '#1f1c18', kind: 'rubber' }, plate: { label: 'Knees & belt', color: '#5e4720', kind: 'plastic' }, glow: { ...GLOW, color: '#ffb52e' } },
  build(c) {
    const B0 = LAYER.bottom - 0.002, leg = c.t.legL, LL = leg.length, end = leg.m('ankle', 0.004), knee = leg.m('knee'), F: Fit = () => B0, g = lit(c, 'dark'), t = c.t.torso;
    const top = seat(c, 'dark', B0);
    trouserLegs(c, 'dark', end, B0, 0.003, finer(leg, knee, 26, 0.14), c.torn);
    band(c, 'plate', t, top - 0.05, top + 0.002, B0, 0.0075);
    c.loft('plate', t, { from: t.m('hips', -0.045), to: top - 0.03, theta: [FRONT - 0.5, FRONT + 0.5], rows: 6, cols: 12, tear: false, lipStart: 0.004, warp: (p, k, th, tt) => { const u = (th - FRONT) / 0.5, q = on(t, tt, FRONT + u * lerp(0.2, 0.6, k), B0 + 0.0085); p.copy(q.p); } });
    strip(c, g, t, (f) => [top - 0.024, FRONT + lerp(-0.24, 0.24, f)], () => B0 + 0.0085, 0.0036, 8, 0.003);
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side), o = outer(sgn);
      segments(c, 'main', tube, leg.m('hip', 0.035), knee - 0.055 / LL, 5, F, 0.0085, [o - 2.1, o + 2.1], -1);
      segments(c, 'main', tube, knee + 0.055 / LL, end - 0.02 / LL, 6, F, 0.0078, undefined, -1);
      bellows(c, 'dark', tube, knee - 0.05 / LL, knee + 0.05 / LL, F, 0.0034, 0.013);
      panel(c, 'plate', tube, knee - 0.045 / LL, knee + 0.045 / LL, FRONT - 0.72, FRONT + 0.72, () => B0 + 0.003, { thick: 0.009, bevel: 0.012, cols: 8, rows: 6 });
      if (!lost(c, sgn > 0 ? 1 : 2)) { const p = on(tube, knee, FRONT, B0 + 0.0125); ball(c.m(g), facing(p.p, p.n, [0.0085, 0.0085, 0.0035]), skinAt(tube, knee), { rows: 4, cols: 9 }); }
    });
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(c.t.legL.m('ankle', -0.004))],
});

registerPart({
  id: 'hivehelm',
  slot: 'hat',
  ...filed('scifi | horror'),
  label: 'Hive worker\'s helmet',
  about: 'A smooth brown helmet with two great faceted eyes, a mouth of plates and a pair of jointed feelers that lean towards whoever is giving the orders.',
  walks: ['labourer', 'guard'],
  tags: ['closed', 'sealed'],
  channels: { main: { label: 'Shell', color: '#8a6a2c', kind: 'plastic' }, plate: { label: 'Jaw & crest', color: '#5e4720', kind: 'plastic' }, eye: { label: 'Eyes', color: '#ffb52e', kind: 'glow' }, facet: { label: 'Facets', color: '#3a2a10', kind: 'rubber' }, dark: { label: 'Joints', color: '#1f1c18', kind: 'rubber' } },
  hat: { hair: 'hide', hidesEars: true },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), head = c.t.head, S = eggShell(c, 0.033), nose = noseClear(c), eye = head.m('eyes'), F: Fit = (th, t) => Math.max(S(th, t), nose(th, t) + 0.01 * hs) + 0.014 * hs * near(th, FRONT, 0.6) * smoothstep(0.5, 0.15, t), P = (t: number, th: number, o = 0) => { const q = onHead(c, t, th, 0); return q.p.addScaledVector(q.n, F(th, t) + o * hs); };
    c.loft('main', 'head', { from: 0.05, to: 1, rows: 30, cols: 60, tear: false, lipStart: 0.007, offset: (_k, th, t) => F(th, t) });
    // the eyes: big ovals raked back, dark lattice over the light
    const dead = c.torn;
    for (const s of [1, -1]) {
      const a = FRONT + s * 0.72, y = eye + 0.03, E = (u: number, v: number, o: number) => P(y + 0.17 * v + 0.05 * u, a + s * 0.42 * u, 0.0025 + o + 0.013 * (1 - Math.min(1, u * u + v * v)));
      sheet(c.m(dead && s > 0 ? 'facet' : 'eye'), 6, 26, (u, v, q) => void q.copy(E(v * Math.cos(u * TAU), v * Math.sin(u * TAU), 0)), () => hd, new Vector3(s * 0.6, 0, 1));
      sweep(c.m('plate'), spread(0, TAU, 31).slice(0, 30).map((w) => E(Math.cos(w), Math.sin(w), 0.001)), 0.0046 * hs, hd, { closed: true, cols: 6 });
      for (let i = -2; i <= 2; i++) for (const dir of [1, -1]) { const k = i * 0.36, h = Math.sqrt(Math.max(0, 1 - k * k)) * 0.95; sweep(c.m('facet'), spread(-h, h, 9).map((q) => { const r = Math.SQRT1_2; return E((k * r + dir * q * r), (q * r - dir * k * r), 0.0006); }), 0.0011 * hs, hd, { cols: 4 }); }
    }
    // the jaw: plates that shut sideways, slits between them
    for (const s of [1, -1]) for (let i = 0; i < 3; i++) if (!(c.ragged && s < 0 && i === 1)) c.loft('plate', 'head', { from: 0.075, to: 0.33 - 0.03 * i, theta: s > 0 ? [FRONT + 0.03 + 0.2 * i, FRONT + 0.2 + 0.2 * i] : [FRONT - 0.2 - 0.2 * i, FRONT - 0.03 - 0.2 * i], rows: 6, cols: 5, tear: false, lipStart: 0.003, lipEnd: 0.003, offset: (k, th, t) => F(th, t) + (0.004 + 0.007 * Math.sin(Math.PI * k)) * hs });
    // three ridges over the crown, and the feelers
    for (const x of [-0.3, 0, 0.3]) sweep(c.m('plate'), [...spread(eye + 0.24, 0.94, 7).map((t) => P(t, FRONT - x * 1.2, 0.001)), ...spread(0.9, 0.3, 9).map((t) => P(t, BACK + x * 1.2, 0.001))], (f): [number, number] => [0.0088 * hs, 0.0045 * hs * (0.4 + Math.sin(Math.PI * clamp(f, 0.05, 0.95)))], hd, { cols: 6, caps: true, up: X });
    for (const s of [1, -1]) { const b = P(eye + 0.26, FRONT + s * 0.42, 0.002), V = (x: number, y: number, z: number) => b.clone().add(new Vector3(s * x * hs, y * hs, z * hs)), k1 = V(0.03, 0.062, 0.012), k2 = V(0.052, 0.075, 0.1), cut = c.torn && s < 0; ball(c.m('dark'), facing(b, new Vector3(s * 0.4, 0.7, 0.5).normalize(), 0.0105 * hs), hd, { rows: 6, cols: 9 }); sweep(c.m('plate'), [b, k1], 0.0048 * hs, hd, { cols: 6, caps: true }); if (cut) continue; ball(c.m('dark'), facing(k1, Y, 0.0068 * hs), hd, { rows: 5, cols: 8 }); sweep(c.m('main'), spread(0, 1, 9).map((f) => k1.clone().lerp(k2, f).add(new Vector3(0, 0.012 * hs * Math.sin(Math.PI * f), 0))), (f) => 0.0044 * hs * (1 + 0.2 * Math.sin(f * 40)) * (1 - 0.4 * f), hd, { cols: 6, caps: true }); ball(c.m('eye'), facing(k2, new Vector3(0, 0, 1), 0.0062 * hs), hd, { rows: 5, cols: 8 }); }
  },
});

export const BEYOND_PRESETS: Record<string, FlexoidConfig> = {
  // paid for the arms with the first job, and for the face with the second
  Lightrunner: {
    features: 'fine', build: 'athletic', age: 'adult', frame: 'feminine',
    colors: { skin: '#b07a5a', hair: '#2f3a6a', eyes: '#6fd8c8' },
    parts: { hair: 'sidecut', top: 'asymcoat', bottom: 'cargo', boots: 'platforms', gloves: 'fingerless', marks: 'glowtattoos', ears: 'neuraljack' },
  },
  // the broth has been going since before the arcology
  Noodleseller: {
    features: 'round', build: 'average', age: 'elder',
    colors: { skin: '#dcae84', hair: '#8a857c', eyes: '#3a2a1c' },
    parts: { hair: 'short', beard: 'goatee', hat: 'kasa', top: { id: 'dutyshirt', colors: { main: '#4a5560' } }, bottom: 'techpants', boots: 'runner', harness: 'trayrig' },
  },
  // counts them at night, aloud
  Bonecollector: {
    features: 'heavy', build: 'heroic', age: 'adult',
    colors: { skin: '#c08a64', hair: '#3a2618', eyes: '#5a5a48' },
    parts: { hair: 'mohawk', beard: 'plaited', top: 'scrapcuirass', bottom: 'cargo', boots: 'wrapped', belt: 'bonetrophies', shoulders: 'tire', arms: 'wraps', marks: 'warpaint' },
  },
  // will have a ship. Has been told how many say so
  Cadet: {
    features: 'even', build: 'athletic', age: 'adult', frame: 'feminine',
    colors: { skin: '#8d5c3c', hair: '#17110d', eyes: '#2c1e14' },
    parts: { hair: 'puffs', top: 'cadettunic', bottom: { id: 'techpants', colors: { main: '#3b4350' } }, boots: 'ankle' },
  },
  // has not been dry for eleven years, and does not miss it
  Tidewalker: {
    features: 'long', build: 'athletic', age: 'adult',
    colors: { skin: '#7fb0a4', hair: '#1f4a52', eyes: '#c9e08a' },
    parts: { hair: 'buzz', top: 'tideskin', bottom: 'tidelegs', boots: 'fins', mask: 'gillmask' },
  },
  // one more rock. This one. This one has it
  Claimstaker: {
    features: 'lean', build: 'average', age: 'elder',
    colors: { skin: '#d9a582', hair: '#a69c8c', eyes: '#6a7a7a' },
    parts: { hair: 'balding', beard: 'full', hat: 'prospectorhelm', top: 'prospectorsuit', bottom: { id: 'eva', colors: { main: '#a88d5c' } }, boots: 'magboots', gloves: 'eva', belt: 'techbelt' },
  },
  // raises it when pleased, and at the word tariff
  Fincrested: {
    features: 'fine', build: 'slight', age: 'adult',
    colors: { skin: '#e0a27c', hair: '#7a3426', eyes: '#f2c46a' },
    parts: { hair: null, hat: 'fincrest', top: 'envoyrobe', bottom: 'slacks', boots: 'ankle' },
  },
  // has settled it. Ask the other one, when that one can talk
  Ridgebrow: {
    features: 'broad', build: 'heroic', age: 'adult',
    colors: { skin: '#9a7458', hair: '#3a2a1e', eyes: '#d0a040' },
    parts: { hair: null, beard: 'goatee', hat: 'ridgecrest', top: 'mercrig', bottom: 'techpants', boots: 'magboots', gloves: 'bracers', belt: 'techbelt' },
  },
  // asks what year it is, and then does not ask anything for some time
  Coldsleeper: {
    features: 'hawk', build: 'slight', age: 'adult',
    colors: { skin: '#d8cfd0', hair: '#c9ccd0', eyes: '#7fa0b4' },
    parts: { hair: 'buzz', top: 'cryowraps', bottom: 'cryolegs' },
  },
  // ninety-one fights, and the crowd still cannot say the name
  Arenachampion: {
    features: 'square', build: 'heroic', age: 'adult',
    colors: { skin: '#a8704c', hair: '#1c130e', eyes: '#6a4a2a' },
    parts: { hair: 'buzz', hat: 'arenahelm', bottom: 'cargo', boots: 'sabatons', gloves: 'handwraps', belt: 'heavy', harness: 'arenarig' },
  },
  // we have been asked to be here
  Hiveworker: {
    features: 'even', build: 'average', age: 'adult',
    colors: { skin: '#b9a68a', hair: '#2a2018', eyes: '#3a2a1c' },
    parts: { hair: 'buzz', hat: 'hivehelm', top: 'hivesuit', bottom: 'hivelegs', boots: 'magboots', gloves: 'eva' },
  },
};
