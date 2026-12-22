import { Vector3 } from 'three';
import { Sink, sweep } from '../core/builder';
import { Skin } from '../core/bones';
import { clamp, DEG, lerp, TAU } from '../core/math';
import { ball, box, cyl, lathe, sheet, xf } from '../core/prims';
import { filed } from '../parts/worlds';
import { cut, reg } from './base';

// What stands where a clip works at it and is in no hand: the bellows of `Pump`, the anvil of `Forge`, the cart of
// `Push`, the socket of `SwapCell`. Each at the place its clip names (`ClipInfo.world`), at the size it was posed for.

const v3 = (x: number, y: number, z: number) => new Vector3(x, y, z);

/**
 * The great bellows of a forge, from the floor under the pivot of its pole, the smith to +Z. The pole is the handle of
 * `Pump`: 60 cm from the pivot to the bar across its end, 25 degrees up at rest and 52 down from there; behind the pivot
 * it lifts the upper board by a strap, 30 cm back.
 */
export const BELLOWS = { pivot: 1.05, bar: 0.6, up: 25, way: 52, back: 0.3, hinge: -1.1, low: 0.53, shut: 6 };
/** The boards from above: how far out from the middle line they are, `u` 0 at the hinge to 1 at the smith's end. */
const pear = (u: number) => lerp(0.055, 0.24, Math.sin(Math.min(u / 0.72, 1) * Math.PI * 0.5)) * Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, (u - 0.72) / 0.28), 2.4)));
const LONG = 1.0;
/** Round the edge of the boards, 0..1: from the smith's end down one side to the hinge and back up the other. */
function rim(u: number, out: number): [number, number] {
  const s = u < 0.5 ? 1 : -1, f = u < 0.5 ? 1 - 2 * u : 2 * u - 1;
  // (evenly round the blunt end too: more of the steps where it turns)
  const k = 1 - Math.pow(1 - f, 1.7);
  return [s * (pear(k) + out * (k > 0.02 ? 1 : 0.4)), BELLOWS.hinge + k * (LONG + (k > 0.98 ? out : 0))];
}
/** How far the upper board has gone up at the end of the pole's way, `d` from the hinge. */
const RISE = (() => {
  const { up, way, back, hinge, low, shut } = BELLOWS, d = -back * Math.cos(up * DEG) - hinge, lift = back * (Math.sin(up * DEG) + Math.sin((way - up) * DEG)), y0 = d * Math.tan(shut * DEG);
  return { open: Math.atan2(y0 + lift, d), at: d, lift, low };
})();

reg({
  id: 'bellows',
  label: 'Bellows',
  about: 'The great bellows of a forge on a frame: two pear-shaped boards a metre long with pleated leather between them, an iron nozzle away from the smith, and over them a pole on a post with a bar across its end, 1.3 m up. It stands on the floor and is worked, not held: the pole is a part, `pole`, and the leather and the upper board another, `breath`, both 0 with the pole up and 1 with it down (`propPart`). `Pump`.',
  kind: 'stand',
  ...filed('ancient medieval-steam'),
  channels: { frame: { label: 'Frame & pole', color: '#6b4a2e', kind: 'plastic' }, main: { label: 'Boards', color: '#8a6238', kind: 'plastic' }, leather: { label: 'Leather', color: '#5a3522', kind: 'leather' }, metal: { label: 'Nozzle, bolts & strap', color: '#43484d', kind: 'metal' } },
  grip: 'item',
  build({ m, part, sk, worn }) {
    const { pivot, bar, up, back, hinge, low, shut } = BELLOWS, T = 0.024;
    // two posts, a foot along the floor under each and a brace up it, a rail across their heads and two under the boards
    for (const s of [-1, 1]) {
      box(m('frame'), xf([s * 0.31, 0.59, -0.02]), [0.07, 1.18, 0.08], sk);
      box(m('frame'), xf([s * 0.31, 0.035, -0.45]), [0.08, 0.07, 1.16], sk);
      box(m('frame'), xf([s * 0.31, 0.25, -0.98]), [0.06, 0.5, 0.07], sk);
      box(m('frame'), xf([s * 0.31, 0.27, -0.2], [-34 * DEG, 0, 0]), [0.045, 0.5, 0.05], sk);
    }
    box(m('frame'), xf([0, 1.2, -0.02]), [0.78, 0.07, 0.1], sk);
    for (const z of [-0.98, -0.14]) box(m('frame'), xf([0, low - T - 0.03, z]), [0.68, 0.055, 0.075], sk);
    // the bolt the pole turns on
    cyl(m('metal'), xf([0, pivot, 0], [0, 0, 90 * DEG]), 0.013, 0.013, 0.74, sk, 8);
    for (const s of [-1, 1]) cyl(m('metal'), xf([s * 0.36, pivot, 0], [0, 0, 90 * DEG]), 0.028, 0.028, 0.014, sk, 8);

    // the boards: the lower one on its rails, the upper one laid open by its few degrees
    const slope = Math.tan(shut * DEG), top = (z: number) => low + (z - hinge) * slope;
    const board = (y: (z: number) => number, t: number, out: number) => {
      for (const [lift, hint] of [[t, 1], [0, -1]] as const)
        sheet(m('main'), 1, 26, (u, k, o) => { const [x, z] = rim(u, out); o.set(x * k, y(z) + lift, lerp(-0.45, z, k)); }, () => sk, v3(0, hint, 0), true);
      sheet(m('main'), 1, 26, (u, k, o) => { const [x, z] = rim(u, out); o.set(x, y(z) + t * k, z); }, () => sk, (p) => v3(p.x, 0, p.z + 0.45), true);
    };
    board(() => low - T, T, 0.018);
    board((z) => top(z) + 0.012, T, 0.018);
    for (const [z, w] of [[-0.24, 0.4], [-0.62, 0.36]] as const) box(m('main'), xf([0, top(z) + T + 0.022, z], [-shut * DEG, 0, 0]), [w, 0.02, 0.07], sk);
    // the leather between them, in pleats that stand out where it is folded; one that has seen too much is patched
    const N = 6;
    sheet(m('leather'), N, 30, (u, k, o) => {
      const [x, z] = rim(u, 0), out = Math.round(k * N) % 2 ? 0.026 : -0.006, y0 = low, y1 = top(z) + 0.012, l = Math.hypot(x, z + 0.45) || 1;
      o.set(x + (out * x) / l, lerp(y0, y1, k), z + (out * (z + 0.45)) / l);
    }, () => sk, (p) => v3(p.x, 0, p.z + 0.45), true);
    if (worn >= 2) box(m('leather'), xf([0.247, low + 0.03, -0.36]), [0.012, 0.045, 0.12], sk);
    // studs along the edge of the boards, and the nozzle
    for (let i = 0; i < 22; i++) {
      const [x, z] = rim((i + 0.5) / 22, 0.019);
      if (z < hinge + 0.08) continue;
      ball(m('metal'), xf([x, low - T / 2, z], [0, 0, 0], 0.0065), sk, { rows: 3, cols: 5 });
    }
    lathe(m('metal'), [[0.06, 0], [0.05, 0.06], [0.026, 0.2], [0.026, 0.36], [0.032, 0.37], [0.032, 0.385], [0.018, 0.385]], xf([0, low + 0.012, hinge + 0.03], [-97 * DEG, 0, 0]), sk, { cols: 10 });
    box(m('main'), xf([0, low + 0.008, hinge + 0.02]), [0.16, 0.09, 0.1], sk);

    // the strap from the back end of the pole to the upper board
    const a = up * DEG, zb = -back * Math.cos(a), yb = pivot - back * Math.sin(a);
    for (const s of [-1, 1]) box(m('metal'), xf([s * 0.03, (yb + top(zb) + 0.05) / 2, zb]), [0.006, yb - top(zb) - 0.03, 0.022], sk);
    cyl(m('metal'), xf([0, yb, zb], [0, 0, 90 * DEG]), 0.009, 0.009, 0.076, sk, 6);
    box(m('metal'), xf([0, top(zb) + 0.055, zb]), [0.08, 0.02, 0.05], sk);

    // the pole on its bolt, and the bar across its end
    const pole = part('pole'), at = (r: number) => v3(0, pivot + r * Math.sin(a), r * Math.cos(a));
    sweep(pole('frame'), [-back - 0.05, -back, -0.1, 0.1, bar - 0.1, bar + 0.025].map(at), (f) => 0.028 - 0.007 * f, sk, { cols: 7, caps: true });
    sweep(pole('frame'), [v3(-0.215, at(bar).y, at(bar).z), v3(0, at(bar).y, at(bar).z), v3(0.215, at(bar).y, at(bar).z)], 0.0145, sk, { cols: 7, caps: true });
    box(pole('metal'), xf([0, pivot, 0], [-a, 0, 0]), [0.07, 0.075, 0.09], sk);
    for (const s of [-1, 1]) box(pole('metal'), xf([s * 0.03, at(bar).y, at(bar).z], [-a, 0, 0]), [0.012, 0.036, 0.036], sk);
  },
  moves: {
    pole: { about: 'the pole on its post: up at rest, its bar 1.3 m up; borne down to 0.78 m at the end of its way', at: [0, BELLOWS.pivot, 0], turn: [BELLOWS.way, 0, 0] },
    breath: {
      about: 'the upper board and the leather under it: shut at rest, open with the pole down',
      at: [0, BELLOWS.low, BELLOWS.hinge],
      shift(channel, p, out) {
        const { hinge, low, shut, back, up } = BELLOWS, d = p.z - hinge;
        if (channel === 'metal') {
          if (Math.abs(p.x) < 0.045 && p.y > 0.6 && p.y < 1 && Math.abs(p.z + back * Math.cos(up * DEG)) < 0.05) out.y = RISE.lift;
          return;
        }
        if (channel !== 'main' && channel !== 'leather') return;
        const gap = d * Math.tan(shut * DEG) + 0.012, k = clamp((p.y - low) / Math.max(gap, 0.012), 0, 1), over = Math.max(0, p.y - low - gap), a = RISE.open - shut * DEG;
        if (p.y < low - 0.001 || d < 0.05) return;
        // (round the hinge, and what is part of the way up goes part of the way)
        out.y = k * (d * (Math.tan(RISE.open) - Math.tan(shut * DEG)) * Math.cos(RISE.open));
        out.z = -k * d * (1 - Math.cos(a)) - over * Math.sin(a);
      },
    },
  },
  spots: () => ({ foot: [0, 0, 0], up: [0, 1, 0], bar: [0, BELLOWS.pivot + BELLOWS.bar * Math.sin(BELLOWS.up * DEG), BELLOWS.bar * Math.cos(BELLOWS.up * DEG)], nozzle: [0, BELLOWS.low + 0.05, BELLOWS.hinge - 0.35] }),
});

reg({
  id: 'anvil',
  label: 'Anvil',
  about: 'A smith\'s anvil on a block cut from a trunk, an iron band round it: a face 11 cm by 34, a step and a horn to one side, a square heel to the other. It stands and is worked at: its origin is the middle of its face and it is as high as it is told (`tall`: 0.76 m in `Forge`, less for a low one). `Forge`.',
  kind: 'stand',
  tall: 0.76,
  ...filed('ancient medieval-steam wasteland'),
  channels: { main: { label: 'Iron', color: '#4b5157', kind: 'metal' }, face: { label: 'Face & horn', color: '#8b9299', kind: 'metal' }, wood: { label: 'Block', color: '#7a5838', kind: 'plastic' }, trim: { label: 'Band & spikes', color: '#33373b', kind: 'metal' } },
  grip: 'item',
  build({ m, sk, tall: H, worn }) {
    const D = Math.min(0.215, H - 0.03);
    // the body in one piece from the side: the heel, the waist and the foot
    cut(m('main'), sk, [[-0.17, -0.008], [-0.17, -0.045], [-0.075, -0.085], [-0.062, -0.13], [-0.115, -D + 0.035], [-0.135, -D], [0.125, -D], [0.105, -D + 0.035], [0.055, -0.13], [0.07, -0.085], [0.13, -0.05], [0.16, -0.03], [0.16, -0.008]], 0.1);
    box(m('main'), xf([-0.005, -D + 0.017, 0]), [0.25, 0.034, 0.15], sk);
    // the face, let in, with its two holes; an old one is chipped along its edge
    box(m('face'), xf([-0.02, -0.008, 0]), [0.31, 0.016, 0.112], sk);
    box(m('main'), xf([0.148, -0.02, 0]), [0.05, 0.016, 0.1], sk);
    box(m('trim'), xf([-0.14, 0.0004, 0.022]), [0.018, 0.0016, 0.018], sk);
    cyl(m('trim'), xf([-0.112, 0.0004, -0.024]), 0.007, 0.007, 0.0016, sk, 8);
    if (worn >= 2) for (const [x, z] of [[0.05, 0.055], [-0.03, 0.056], [0.09, -0.055]] as const) box(m('trim'), xf([x, -0.002, z], [0.5, 0.3, 0]), [0.024, 0.007, 0.009], sk);
    // the horn: round underneath, up a little to its point
    sweep(m('face'), [v3(0.15, -0.042, 0), v3(0.2, -0.038, 0), v3(0.27, -0.028, 0), v3(0.34, -0.014, 0), v3(0.365, -0.008, 0)], (f) => [lerp(0.044, 0.004, f * f), lerp(0.032, 0.004, f)], sk, { cols: 10, caps: true, up: v3(0, 1, 0) });
    // the block it is let into, and four spikes that hold it there
    const h = Math.max(H - D, 0.01);
    if (h > 0.03) {
      lathe(m('wood'), [[0, 0], [0.155, 0], [0.168, -0.012], [0.166, -h * 0.55], [0.182, -h], [0, -h]], xf([0, -D, 0]), sk, { cols: 13, warp: (p, a) => void p.multiplyScalar(1 + 0.022 * Math.sin(3 * a + 1) + 0.012 * Math.sin(7 * a)).setY(p.y / (1 + 0.022 * Math.sin(3 * a + 1) + 0.012 * Math.sin(7 * a))) });
      if (h > 0.2) lathe(m('trim'), [[0.172, 0.016], [0.177, 0.014], [0.177, -0.014], [0.172, -0.016]], xf([0, -D - 0.09, 0]), sk, { cols: 16 });
      // (rings of the wood, and a split in one that has stood a long time)
      for (const r of [0.05, 0.095]) lathe(m('trim'), [[r, 0.0008], [r + 0.0022, 0.0012], [r + 0.0044, 0.0008]], xf([0.02, -D, 0.01]), sk, { cols: 14 });
    }
    for (const [x, z] of [[-0.115, 0.082], [0.105, 0.082], [-0.115, -0.082], [0.105, -0.082]] as const) box(m('trim'), xf([x, -D + 0.012, z], [0, 0.6, 0]), [0.018, 0.034, 0.012], sk);
  },
  spots: () => ({ face: [0, 0, 0], horn: [0.3, -0.02, 0] }),
});

/** A cart that is pushed: how big its wheels are, so that they go round by themselves once in a step of `Push` and one part in eight less. */
export const MINECART = { tall: 1.08, wheel: 0.153, long: 1.16, axles: [0.26, 0.9] as const };

function wheels(m: (ch: string) => Sink, sk: Skin, z: number, k: number, half: number): void {
  const r = MINECART.wheel * k;
  cyl(m('metal'), xf([0, r, z], [0, 0, 90 * DEG]), 0.02 * k, 0.02 * k, 2 * half + 0.1 * k, sk, 8);
  for (const s of [-1, 1]) {
    // a rim with a flange on the inside, a hub, and eight spokes
    lathe(m('metal'), [[r * 0.8, -0.022 * k], [r * 1.12, -0.022 * k], [r * 1.12, -0.01 * k], [r, -0.006 * k], [r * 0.985, 0.026 * k], [r * 0.8, 0.026 * k], [r * 0.8, -0.022 * k]], xf([s * half, r, z], [0, 0, -s * 90 * DEG]), sk, { cols: 20 });
    cyl(m('metal'), xf([s * (half + 0.004), r, z], [0, 0, 90 * DEG]), 0.042 * k, 0.042 * k, 0.06 * k, sk, 8);
    for (let i = 0; i < 4; i++) box(m('metal'), xf([s * half, r, z], [i * 45 * DEG, 0, 0]), [0.018 * k, r * 1.66, 0.022 * k], sk);
  }
}

reg({
  id: 'minecart',
  label: 'Mine cart',
  about: 'A cart of the mines: a tub of planks bound with iron, wider at the top, on a frame with four spoked wheels, heaped with ore. It stands on the floor with the middle of its back end at the origin, long to +Z, as high as it is told (`tall`: 1.08 m for the hands of `Push`, and with whoever pushes), the rest of it to match. Its wheels are parts, `back` and `front`, that go round. `Push`, and it goes along.',
  kind: 'stand',
  tall: MINECART.tall,
  ...filed('medieval-steam wasteland'),
  channels: { main: { label: 'Planks', color: '#7b5a3a', kind: 'plastic' }, metal: { label: 'Iron', color: '#43474c', kind: 'metal' }, ore: { label: 'Ore', color: '#5d5650', kind: 'felt' }, vein: { label: 'What is in it', color: '#c98b3a', kind: 'metal' } },
  grip: 'item',
  build({ m, part, sk, tall, worn }) {
    const k = tall / MINECART.tall, L = MINECART.long * k, low = 0.36 * k, H = tall, W0 = 0.25 * k, W1 = 0.36 * k, T = 0.026 * k, in_ = 0.055 * k;
    // the tub's four walls, leaning out: two ends and two sides, each of three planks
    const side = (y: number) => lerp(W0, W1, (y - low) / (H - low)), end = (y: number) => lerp(in_, 0, (y - low) / (H - low));
    for (let i = 0; i < 3; i++) {
      const y0 = lerp(low, H, i / 3) + 0.003 * k, y1 = lerp(low, H, (i + 1) / 3) - 0.003 * k;
      if (worn >= 3 && i === 2) {
        // (a plank stove in at one corner of an old one)
        box(m('main'), xf([side((y0 + y1) / 2) - 0.03 * k, (y0 + y1) / 2 - 0.02 * k, L * 0.62], [0.05, 0.06, -0.2]), [T, (y1 - y0) * 0.96, L * 0.6], sk);
      }
      for (const s of [-1, 1]) {
        if (!(worn >= 3 && i === 2 && s > 0)) plank(m('main'), sk, [s * side(y0), y0, end(y0)], [s * side(y0), y0, L - end(y0)], [s * side(y1), y1, end(y1)], [s * side(y1), y1, L - end(y1)], v3(-s * T, 0, 0));
        const z = (y: number) => (s < 0 ? end(y) : L - end(y));
        plank(m('main'), sk, [-side(y0), y0, z(y0)], [side(y0), y0, z(y0)], [-side(y1), y1, z(y1)], [side(y1), y1, z(y1)], v3(0, 0, -s * T));
      }
    }
    box(m('main'), xf([0, low + T / 2, L / 2]), [2 * W0, T, L - 2 * in_], sk);
    // iron: a band round the top edge, straps down the walls, corners
    const strap = (x0: number, z0: number, x1: number, z1: number, w: number) => sweep(m('metal'), [v3(x0, low, z0), v3(x1, H + 0.004 * k, z1)], (_f) => [w * k, 0.006 * k], sk, { cols: 4, caps: true, up: Math.abs(x0) > W0 - 1e-6 && z0 > in_ && z0 < L - in_ ? v3(0, 0, 1) : v3(1, 0, 0) });
    for (const s of [-1, 1]) {
      for (const z of [0.3, 0.7]) strap(s * W0, L * z, s * W1, L * z, 0.024);
      for (const z of [0, 1]) strap(s * 0.14 * k, z ? L - in_ : in_, s * 0.14 * k, z ? L : 0, 0.022);
      for (const z of [0, 1]) sweep(m('metal'), [v3(s * W0, low, z ? L - in_ : in_), v3(s * W1, H, z ? L : 0)], 0.017 * k, sk, { cols: 5, caps: true });
    }
    sweep(m('metal'), [v3(-W1, H, 0), v3(W1, H, 0), v3(W1, H, L), v3(-W1, H, L)].flatMap((a, i, q) => [a, a.clone().lerp(q[(i + 1) % 4], 0.5)]), 0.015 * k, sk, { cols: 5, closed: true });
    // the frame it stands on: two beams, a buffer at each end, a hook and a ring
    for (const s of [-1, 1]) {
      box(m('main'), xf([s * 0.19 * k, 0.305 * k, L / 2]), [0.075 * k, 0.11 * k, L - 0.02 * k], sk);
      for (const z of MINECART.axles) box(m('metal'), xf([s * 0.19 * k, 0.2 * k, z * k]), [0.05 * k, 0.14 * k, 0.1 * k], sk);
    }
    for (const z of [0.03, L / k - 0.03]) box(m('main'), xf([0, 0.305 * k, z * k]), [0.5 * k, 0.1 * k, 0.06 * k], sk);
    lathe(m('metal'), [[0.03 * k, -0.006 * k], [0.042 * k, 0], [0.03 * k, 0.006 * k], [0.018 * k, 0], [0.03 * k, -0.006 * k]], xf([0, 0.27 * k, -0.02 * k], [70 * DEG, 0, 0]), sk, { cols: 10 });
    // the load: a heap of lumps, some of them with what is dug for in them
    sheet(m('ore'), 5, 14, (u, v, o) => { const a = u * TAU, r = 1 - v; o.set(Math.cos(a) * r * (W1 - 0.04 * k), H - 0.05 * k + 0.12 * k * (1 - r * r) + 0.012 * k * Math.sin(5 * a + 9 * v), L / 2 + Math.sin(a) * r * (L / 2 - 0.05 * k)); }, () => sk, v3(0, 1, 0), true);
    for (let i = 0; i < 17; i++) {
      const a = i * 2.4, r = Math.sqrt((i + 0.5) / 17) * 0.84, x = Math.cos(a) * r * (W1 - 0.06 * k), z = L / 2 + Math.sin(a) * r * (L / 2 - 0.08 * k), s = (0.052 + 0.022 * Math.sin(i * 5.1)) * k;
      ball(m(i % 5 === 1 ? 'vein' : 'ore'), xf([x, H - 0.03 * k + 0.12 * k * (1 - r * r), z], [i, 2 * i, 0.7 * i], [s, s * 0.76, s * 0.9]), sk, { rows: 3, cols: 5 });
    }
    for (const [name, z] of [['back', MINECART.axles[0]], ['front', MINECART.axles[1]]] as const) wheels(part(name), sk, z * k, k, 0.27 * k);
  },
  moves: {
    back: { about: 'the two wheels at its back end, on their axle: round once and stopped an eighth short', at: [0, MINECART.wheel, MINECART.axles[0]], turn: [315, 0, 0] },
    front: { about: 'the two in front', at: [0, MINECART.wheel, MINECART.axles[1]], turn: [315, 0, 0] },
  },
});

/** A plank between four corners (two along its foot, two along its head), its thickness inwards. */
function plank(sink: Sink, sk: Skin, a: [number, number, number], b: [number, number, number], c: [number, number, number], d: [number, number, number], t: Vector3): void {
  const P = [a, b, d, c].map((q) => v3(...q)), I = P.map((q) => q.clone().add(t)), face = (q: Vector3[], hint: Vector3) => sheet(sink, 1, 1, (u, v, o) => void o.copy(q[0]).lerp(q[1], u).lerp(q[3].clone().lerp(q[2], u), v), () => sk, hint);
  face(P, t.clone().negate());
  face(I, t);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; face([P[i], P[j], I[j], I[i]], P[i].clone().add(P[j]).multiplyScalar(0.5).sub(P[0].clone().add(P[2]).multiplyScalar(0.5))); }
}

reg({
  id: 'cellport',
  label: 'Cell socket',
  about: 'The socket of a machine for one power cell: a steel box on a wall with a cradle in its face, two spring clips and a lamp over it. Its origin is where the cell lies in it (the grip point of a hand that has just pushed it home), its face to -Z, the wall behind it. A part, `lamp`, is not there until it is lit. `SwapCell`.',
  kind: 'device',
  ...filed('modern scifi wasteland'),
  channels: { main: { label: 'Box', color: '#5f6b74', kind: 'metal' }, dark: { label: 'Cradle', color: '#23282d', kind: 'plastic' }, trim: { label: 'Clips & bolts', color: '#b9bdc4', kind: 'metal' }, warn: { label: 'Stripe', color: '#e0a02a', kind: 'plastic' }, glow: { label: 'Lamp', color: '#7dffb0', kind: 'glow' } },
  grip: 'item',
  build({ m, part, sk, worn }) {
    const F = 0.026, D = 0.12;
    // a box with a hollow across it: four sides of a frame round the cradle, and the back
    for (const s of [-1, 1]) box(m('main'), xf([0, s * 0.095, F + D / 2]), [0.24, 0.12, D], sk), box(m('main'), xf([s * 0.105, 0, F + D / 2]), [0.03, 0.075, D], sk);
    box(m('dark'), xf([0, 0, F + D - 0.02]), [0.19, 0.08, 0.03], sk);
    box(m('dark'), xf([0, -0.034, F + 0.05]), [0.18, 0.006, 0.09], sk);
    for (const s of [-1, 1]) {
      box(m('trim'), xf([s * 0.045, 0.032, F + 0.012], [0.35, 0, 0]), [0.018, 0.008, 0.05], sk);
      for (const y of [-0.14, 0.14]) cyl(m('trim'), xf([s * 0.1, y, F - 0.002], [90 * DEG, 0, 0]), 0.0075, 0.0075, 0.006, sk, 6);
    }
    for (let i = 0; i < (worn >= 2 ? 3 : 5); i++) box(m('warn'), xf([-0.075 + i * 0.026, -0.098, F - 0.0008], [0, 0, 0.6]), [0.011, 0.034, 0.002], sk);
    cyl(m('trim'), xf([0.07, 0.092, F - 0.001], [90 * DEG, 0, 0]), 0.016, 0.018, 0.008, sk, 10);
    sweep(m('dark'), [v3(-0.06, 0.155, F + 0.06), v3(-0.06, 0.25, F + 0.07), v3(-0.09, 0.34, F + D - 0.01), v3(-0.1, 0.52, F + D)], 0.011, sk, { cols: 6 });
    ball(part('lamp')('glow'), xf([0.07, 0.092, F - 0.005], [0, 0, 0], [0.0115, 0.0115, 0.008]), sk, { rows: 4, cols: 8 });
  },
  moves: { lamp: { about: 'the lamp: lit, or not there', at: [0.07, 0.092, 0.02], loose: true } },
});

/** The piece that `Fold` folds: how wide and how deep it lies on the table, metres, and how thick. */
export const LINEN = { wide: 0.6, deep: 0.46, thick: 0.011 };
reg({
  id: 'linen',
  label: 'Linen to fold',
  about: 'A towel, a shirt laid flat, a small sheet, spread out on a table: from its middle, +Z away from who folds it. Its left half turns over on to the right one (`leftfar`, `leftnear`), and then the near half, double by then, on to the far one (`flap`, which takes the place of `near` and `leftnear`). `Fold`.',
  kind: 'stand',
  ...filed('ancient medieval-modern modern'),
  channels: { main: { label: 'Cloth', color: '#d9d2c0' }, stripe: { label: 'Stripes', color: '#4a6a8a' } },
  grip: 'item',
  build({ m, part, sk }) {
    const { wide: W, deep: D, thick: T } = LINEN;
    // a quarter of it: soft at its two hems, which are not quite straight, and with the last creases still in it; squared off
    // where it goes on into the next, so that no line shows there while it lies open
    const lie = (x: number, z: number) => 0.0026 * Math.sin(x * 23 + z * 9) * Math.cos(z * 17 - x * 6) + 0.0012 * Math.sin(x * 51 - z * 33);
    const quarter = (g: (ch: string) => Sink, x: 1 | -1, z: 1 | -1, y: number) => {
      const face = (ch: string, a: number, b: number, k: 1 | -1, nu: number) =>
        sheet(g(ch), nu, 9, (u, v, out) => {
          const f = lerp(a, b, u), X = x * f * (W / 2 + 0.005 * Math.sin(v * 8 + z)), Z = z * v * (D / 2 + 0.005 * Math.sin(f * 9 + 2 * x));
          const soft = Math.sqrt((1 - clamp((f - 0.95) / 0.05, 0, 1) ** 2) * (1 - clamp((v - 0.94) / 0.06, 0, 1) ** 2));
          out.set(X, y + T / 2 + lie(X, Z) + k * (T / 2) * soft, Z);
        }, () => sk, v3(0, k, 0));
      for (const k of [1, -1] as const) for (const [ch, a, b, n] of [['main', 0, 0.72, 7], ['stripe', 0.72, 0.8, 1], ['main', 0.8, 0.83, 1], ['stripe', 0.83, 0.86, 1], ['main', 0.86, 1, 5]] as const) face(ch, a, b, k, n);
    };
    quarter(m, -1, 1, 0);
    quarter(part('near'), -1, -1, 0);
    quarter(part('leftfar'), 1, 1, 0);
    quarter(part('leftnear'), 1, -1, 0);
    const flap = part('flap');
    quarter(flap, -1, -1, 0), quarter(flap, -1, -1, T);
  },
  moves: {
    leftfar: { about: 'the left half, over on to the right one: the far end of it', at: [0, LINEN.thick, 0], turn: [0, 0, 179.9] },
    leftnear: { about: 'the near end of the left half', at: [0, LINEN.thick, 0], turn: [0, 0, 179.9] },
    near: { about: 'the near end of the right half, where it lies', at: [0, LINEN.thick, 0] },
    flap: { about: 'the near half, double: over on to the far one', at: [0, 2 * LINEN.thick, 0], turn: [179.9, 0, 0], loose: true },
  },
});
