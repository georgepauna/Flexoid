import { Vector3 } from 'three';
import { sweep } from '../core/builder';
import type { Skin } from '../core/bones';
import { DEG, lerp, noise1, smoothstep, TAU } from '../core/math';
import { ball, facing, xf } from '../core/prims';
import type { FlexoidConfig } from '../config';
import { drawLoop, hangs, loop } from './lie';
import { Ctx, registerPart } from './types';
import { BACK, band, FRONT, INK, near, piping, ridge, skinAt, spread } from './util';
import { capeSkin, cloak } from './capes';
import { cowrie } from './africa';
import { armGap, on } from './gear';
import { armGapH } from './historic';
import { baldric, onTorso, stand as backStand, torsoSkin } from './back';
import { dome, gapOf, lineOf } from './hats';
import { stand } from './hair';
import { ON_SKIN, skinLines, skinPatch } from './marks';
import { filed } from './worlds';

/**
 * More of the stone age, for those who hunt, gather, knap flint and speak with the dead: a mantle with the skull of the
 * beast on its shoulder, strings of shells carried a month's walk from the sea, paint, a cap and bands of hide, a net
 * bag of bark, bracelets of bone. (The rest of that world is in `prehistoric.ts`.)
 */

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const HIDE = { label: 'Hide', color: '#9a7650', kind: 'leather' } as const, FUR = { label: 'Fur', color: '#5f4a38', kind: 'fur' } as const, THONG = { label: 'Thongs', color: '#3f2c1e', kind: 'leather' } as const, BONE = { label: 'Bone', color: '#e0d6bd', kind: 'plastic' } as const;

registerPart({
  id: 'skullmantle',
  slot: 'cape',
  ...filed('prehistoric'),
  label: 'Fur mantle with a skull',
  about: 'A heavy mantle of dark fur to the knee, a pale ruff round the shoulders, and on the right shoulder the bare skull of a stag looking out ahead with the stumps and first tines of its antlers: whoever wears it is asked before anybody else, and answers last.',
  walks: ['learned', 'gentry', 'performer'],
  channels: { main: FUR, ruff: { label: 'Pale ruff', color: '#a08c6e', kind: 'fur' }, lining: { ...HIDE, label: 'Hide side' }, bone: { ...BONE, label: 'Skull & antlers' }, dark: { label: 'Eye holes', color: '#2a211a', kind: 'felt' }, tie: { ...THONG, label: 'Thong' } },
  build(c) {
    const d = c.d, t = c.t.torso, L = t.length, wild = c.torn ? 2 : c.ragged ? 1.4 : 1, skinOf = capeSkin(c), by = (p: Vector3) => skinOf(p.y);
    const k = cloak(c, 'main', 'lining', { hemY: d.ankleY + d.legL * 0.44, hemW: 0.33, folds: 2, foldDepth: 0.018, lean: 0.07, cols: 34, hemFn: (a) => 1 - 0.035 * wild * (0.5 + noise1(a * 6 + 2)) - 0.02 * wild * noise1(a * 19) });
    // the fur in long locks, row over row
    for (let r = 0; r < 4; r++) for (let i = 0; i < 13; i++) {
      if (c.ragged && c.rand(r * 17 + i) < (c.torn ? 0.4 : 0.15)) continue;
      const a = lerp(-0.93, 0.93, (i + (r % 2 ? 0.75 : 0.3)) / 13.2), v0 = 0.12 + r * 0.22, len = 0.17 + 0.04 * noise1(i * 1.7 + r * 3), lean = 0.03 * noise1(i * 2.9 + r);
      sweep(c.m('main'), [0, 0.45, 1].map((f) => k.point(a + lean * f, Math.min(0.985, v0 + len * f), -0.006 - 0.012 * Math.sin(Math.PI * f), new Vector3())), (f): [number, number] => [0.019 * Math.pow(Math.max(0, Math.sin(Math.PI * lerp(0.28, 0.97, f))), 0.6), 0.0075 * (1 - 0.7 * f)], by, { cols: 5, caps: true, up: X });
    }
    const pile = (th: number, f: number) => 0.024 + 0.009 * noise1(th * 8 + f * 5) + 0.005 * noise1(th * 27);
    c.loft('ruff', 'torso', { from: (th) => k.edge(th) - (0.02 + 0.02 * Math.max(0, -Math.sin(th))) / L, to: t.m('neckBase', 0.02), steps: 7, cols: 32, warp: (p, f, th, tt) => void k.yoke(tt, th, pile(th, f) * Math.pow(Math.max(0, Math.sin(Math.PI * f)), 0.45) - 0.004, p) });
    for (let i = 0; i < 20; i++) {
      if (c.torn && i % 4 === 1) continue;
      const th = (i / 20) * TAU + 0.1, tt = k.edge(th) - (0.012 + 0.02 * Math.max(0, -Math.sin(th))) / L, a = k.yoke(tt, th, 0.013, new Vector3()), b = k.yoke(tt - 0.036 / L, th + 0.05, 0.004, new Vector3());
      sweep(c.m('ruff'), [a, a.clone().lerp(b, 0.6), b], (f) => 0.0125 * (1 - 0.8 * f), skinAt(t, tt), { cols: 5, caps: true });
    }
    // the skull on the right shoulder: brain case, the long nose tapering ahead and down, the eye sockets, the teeth, the antlers
    const s = d.hs, seat = k.yoke(t.m('shoulder', -0.012), 180 * DEG - 0.32, 0.03, new Vector3()), sk = skinAt(t, t.m('shoulder', -0.02)), M = new Vector3(), at = (x: number, y: number, z: number) => { M.set(x, y, z).applyAxisAngle(X, 20 * DEG).applyAxisAngle(Y, -12 * DEG); return seat.clone().addScaledVector(M, s); }, turn = xf([0, 0, 0], [20 * DEG, -12 * DEG, 0]), put = (x: number, y: number, z: number, r: [number, number, number]) => turn.clone().scale(new Vector3(...r).multiplyScalar(s)).setPosition(at(x, y, z));
    ball(c.m('bone'), put(0, 0.022, -0.012, [0.038, 0.034, 0.05]), sk, { rows: 9, cols: 14 });
    sweep(c.m('bone'), [at(0, 0.02, 0.02), at(0, 0.014, 0.06), at(0, 0.006, 0.1), at(0, -0.002, 0.135)], (f): [number, number] => [(0.033 - 0.018 * f + 0.004 * smoothstep(0.75, 1, f)) * s, (0.024 - 0.013 * f) * s], sk, { cols: 10, caps: true, up: X });
    for (const e of [1, -1]) {
      ball(c.m('dark'), facing(at(e * 0.0315, 0.027, 0.028), new Vector3(e, 0.25, 0.3).normalize(), [0.0125 * s, 0.0115 * s, 0.005 * s]), sk, { rows: 4, cols: 10 });
      sweep(c.m('bone'), spread(0, TAU * (11 / 12), 12).map((q) => at(e * (0.0335 - 0.002 * Math.cos(q)), 0.027 + 0.0135 * Math.sin(q), 0.028 + 0.0145 * Math.cos(q))), 0.003 * s, sk, { closed: true, cols: 5 });
      ball(c.m('dark'), put(e * 0.0075, 0.0075, 0.131, [0.005, 0.0055, 0.011]), sk, { rows: 4, cols: 7 });
      for (let i = 0; i < 5; i++) if (!(c.ragged && c.rand(i + (e > 0 ? 0 : 7)) < 0.35)) ball(c.m('bone'), put(e * (0.022 - 0.0016 * i), -0.007 - 0.001 * i, 0.044 + 0.0115 * i, [0.0042, 0.0062, 0.0052]), sk, { rows: 4, cols: 6 });
      if (c.torn && e < 0) continue;
      const beam = [at(e * 0.018, 0.05, -0.012), at(e * 0.036, 0.09, -0.022), at(e * 0.066, 0.135, -0.03), at(e * 0.074, 0.18, -0.012)];
      sweep(c.m('bone'), beam, (f) => (0.0098 - 0.0066 * f) * s, sk, { cols: 7, caps: true });
      ball(c.m('bone'), facing(beam[0], beam[1].clone().sub(beam[0]).normalize(), [0.0135 * s, 0.0135 * s, 0.0055 * s]), sk, { rows: 4, cols: 9 });
      for (const [i, x, y, z] of [[1, 0.004, 0.022, 0.052], [2, 0.012, 0.03, 0.044]] as const) if (!(c.ragged && i === 2 && e > 0)) sweep(c.m('bone'), [beam[i], beam[i].clone().add(new Vector3(e * x * 0.6 * s, y * 0.4 * s, z * 0.65 * s)), beam[i].clone().add(new Vector3(e * x * s, y * s, z * s))], (f) => (0.0066 - 0.0048 * f) * s, sk, { cols: 6, caps: true });
    }
    // the thong it hangs shut by, with a bone pin through its knot
    const chest = c.rigid('Chest'), tie = k.yoke(k.edge(FRONT) + 0.004 / L, FRONT, 0.026, new Vector3());
    if (!c.torn) { ball(c.m('tie'), facing(tie, Z, [0.0115, 0.0105, 0.008]), chest, { rows: 4, cols: 8 }); for (const e of [1, -1]) { sweep(c.m('tie'), [tie, tie.clone().add(new Vector3(e * 0.05, 0.016, -0.004))], 0.0044, chest, { cols: 5 }); sweep(c.m('tie'), [tie, tie.clone().add(new Vector3(e * 0.012, -0.03, 0.004)), tie.clone().add(new Vector3(e * 0.017, -0.062, 0.002))], 0.0034, chest, { cols: 5, caps: true }); } sweep(c.m('bone'), [tie.clone().add(new Vector3(-0.032, 0.006, 0.007)), tie.clone().add(new Vector3(0, 0, 0.0095)), tie.clone().add(new Vector3(0.034, -0.007, 0.007))], (f) => 0.0042 - 0.0026 * f, chest, { cols: 6, caps: true }); }
  },
});

registerPart({
  id: 'shellbeads',
  slot: 'neck',
  ...filed('prehistoric | medieval-steam southseas'),
  label: 'Strings of shells',
  about: 'Three strings of small shells, each pierced with a flint and rubbed with ochre until it is red in its folds, the lowest with one great scallop hanging from it: the sea is a month away, and every shell has passed through twenty hands.',
  walks: ['townsfolk', 'labourer', 'performer', 'learned', 'gentry', 'traveller', 'guard', 'rogue'],
  channels: { main: { ...THONG, label: 'Thong' }, shell: { label: 'Shells', color: '#e6d8bc', kind: 'plastic' }, red: { label: 'Ochred shells', color: '#b5613c', kind: 'plastic' }, ink: { ...INK, label: 'Slits & ribs' } },
  build(c) {
    const rows = c.torn ? 1 : 3;
    for (let j = 0; j < rows; j++) {
      const l = loop(c, { low: c.d.shoulderY + 0.016 - 0.042 * j, r: 0.005, heavy: 2, n: 40 + 6 * j }), N = l.pts.length;
      drawLoop(c, 'main', l, 0.0017, 4);
      for (let i = 0; i < N; i += 2) {
        const p = l.pts[i], front = Math.abs(((i - l.low + N * 1.5) % N) - N / 2), a = l.pts[(i + 1) % N].clone().sub(l.pts[(i + N - 1) % N]).normalize();
        if (front > N * 0.38 || (j === rows - 1 && front < 1) || (c.ragged && c.rand(i + j * 50) < 0.3)) continue;
        // every third one a snail's whorl, the others cowrie-like, lying across the string
        const s = hangs(c, p), n = l.out[i];
        if ((i / 2 + j) % 3 === 0) { ball(c.m('red'), facing(p, n, [0.0078, 0.0068, 0.0058]), s, { rows: 5, cols: 8 }); ball(c.m('red'), facing(p.clone().addScaledVector(a, 0.0072), n, 0.0042), s, { rows: 4, cols: 6 }); }
        else cowrie(c, p, n, new Vector3().crossVectors(n, a).normalize(), s, 0.98);
      }
      if (j === rows - 1) {
        // the scallop: a fan with ribs
        const p = l.pts[l.low], n = l.out[l.low].clone().setX(0).normalize(), down = new Vector3(0, -1, 0).addScaledVector(n, -new Vector3(0, -1, 0).dot(n)).normalize(), s = hangs(c, p), R = 0.03, P = (q: number, r: number, o: number) => p.clone().addScaledVector(down, 0.006 + r * Math.cos(q)).addScaledVector(X, r * Math.sin(q)).addScaledVector(n, o);
        for (let i = 0; i < 9; i++) { if (c.torn && i > 5) continue; const q = lerp(-64, 64, i / 8) * DEG, r = R * (1 - 0.1 * Math.abs(i / 4 - 1)); sweep(c.m('shell'), [P(q, 0.001, 0.003), P(q, r * 0.5, 0.0095), P(q, r, 0.003)], (f): [number, number] => [0.0012 + 0.0042 * f, 0.0022 + 0.0006 * f], s, { cols: 6, caps: true, up: new Vector3().crossVectors(n, P(q, 1, 0).sub(p).normalize()).normalize() }); }
        ball(c.m('shell'), facing(P(0, 0.002, 0.003), n, [0.0085, 0.0055, 0.0038]), s, { rows: 4, cols: 8 });
      }
    }
  },
});

registerPart({
  id: 'bodypaint',
  slot: 'marks',
  ...filed('prehistoric | medieval-steam southseas africa'),
  label: 'Body paint',
  about: 'White clay and ochre laid on for a dance or a burial: rows of dots over the brow and under the eyes, a white hand printed on the breast, broken lines down the arms and rings round the shins. It takes a morning, and a friend.',
  walks: ['performer', 'learned', 'guard', 'labourer', 'townsfolk', 'traveller', 'rogue', 'gentry'],
  channels: { main: { label: 'Clay', color: '#ebe3d2', kind: 'cloth' }, ochre: { label: 'Ochre', color: '#b2492a', kind: 'cloth' } },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, leg = c.t.legL, head = c.t.head, H = head.length, e = head.m('eyes'), br = head.m('brow');
    const dot = (ch: string, tube: 'head' | 'torso' | 'armL' | 'armR', at: number, th: number, r: number, round: number) => { if (c.ragged && c.rand(Math.round(at * 997 + th * 331)) < (c.torn ? 0.5 : 0.25)) return; const len = c.t[tube].length, w = r / round; skinPatch(c, ch, tube, (a) => at - (r * Math.sqrt(Math.max(0, 1 - Math.pow((a - th) / w, 2)))) / len, (a) => at + (r * Math.sqrt(Math.max(0, 1 - Math.pow((a - th) / w, 2)))) / len, [th - w * 0.98, th + w * 0.98], 8); };
    // the face: an arch of dots over the brow, a row under each eye, a bar of ochre down the nose's root and over the chin
    for (let i = 0; i < 9; i++) { const f = i / 4 - 1; dot(i % 2 ? 'ochre' : 'main', 'head', br + (0.036 - 0.02 * f * f) / H, FRONT + f * 0.72, 0.0052, 0.085); }
    for (const s of [1, -1]) for (let i = 0; i < 4; i++) dot('main', 'head', e - (0.033 + 0.004 * i) / H, FRONT + s * (0.36 + 0.16 * i), 0.0046, 0.085);
    skinPatch(c, 'ochre', 'head', head.m('chin', 0.006), head.m('mouth', -0.017), [FRONT - 0.075, FRONT + 0.075], 4);
    // a hand on the breast: palm, four fingers and the thumb
    const HX = FRONT - 0.42, HY = t.m('chest', 0.0), blob = (x: number, y: number, w: number, h: number, lean = 0) => { const a0 = HX + x / 0.13, hw = w / 0.13; skinPatch(c, 'main', 'torso', (a) => HY + (y + lean * (a - a0) - h * Math.sqrt(Math.max(0, 1 - Math.pow((a - a0) / hw, 2)))) / L, (a) => HY + (y + lean * (a - a0) + h * Math.sqrt(Math.max(0, 1 - Math.pow((a - a0) / hw, 2)))) / L, [a0 - hw * 0.98, a0 + hw * 0.98], 8); };
    if (!c.has('top')) { blob(0, 0, 0.027, 0.026); for (const [i, x] of [-0.021, -0.0075, 0.0065, 0.0205].entries()) blob(x, 0.05 - 0.007 * Math.abs(i - 1.4), 0.0056, 0.024 - 0.002 * Math.abs(i - 1.4)); blob(0.0365, 0.008, 0.0105, 0.0085, 0.02); }
    // the limbs
    c.sides((side) => {
      const A = `arm${side}` as 'armL' | 'armR', G = `leg${side}` as 'legL' | 'legR', wide = 0.0052;
      for (const [k, y0] of [[0, 'bicep'], [1, 'elbow']] as const) for (let i = 0; i < 4; i++) { const at = arm.m(y0, (k ? 0.045 : -0.05) + i * 0.034); if (!(c.ragged && c.rand(i + k * 5) < 0.35)) for (const th of [55 * DEG, 85 * DEG]) skinPatch(c, k ? 'ochre' : 'main', A, at - 0.0115 / arm.length, at + 0.0115 / arm.length, [th - 0.075, th + 0.075], 3); }
      for (let i = 0; i < 3; i++) { const at = leg.m('knee', 0.09 + i * 0.045); if (!(c.torn && i === 1)) skinPatch(c, i % 2 ? 'ochre' : 'main', G, at - wide / leg.length, at + wide / leg.length, [0, TAU], 24); }
      skinLines(c, 'ochre', A, [[arm.m('wrist', -0.02), arm.m('wrist', -0.02), 0, TAU]], 0.0028);
    });
  },
});

registerPart({
  id: 'hidecap',
  slot: 'hat',
  ...filed('prehistoric ancient'),
  label: 'Hide cap',
  about: 'A cap of soft hide in four pieces drawn together at the crown, sewn with sinew along every seam, a flap of fur turned down over each ear and its thong tied up out of the way: for a wind off the ice.',
  walks: ['labourer', 'traveller', 'guard', 'townsfolk', 'learned', 'rogue'],
  channels: { main: HIDE, fur: FUR, tie: THONG, ink: INK },
  hat: { hair: 'tuck', line: 0.7, hidesEars: true },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), line = lineOf(c), g = gapOf(c, line - 0.03) + 0.0035, T = c.t.head;
    dome(c, 'main', line - 0.012, (k, th) => g + 0.0022 * hs * Math.abs(Math.sin(2 * (th - 45 * DEG))) + 0.0012 * noise1(th * 6 + k * 4), undefined, 40, 14);
    // the seams, whipped with sinew
    for (let i = 0; i < 4; i++) { const th = (i * 90 + 45) * DEG; for (let j = 0; j < 7; j++) if (!(c.ragged && c.rand(i * 9 + j) < 0.3)) { const at = lerp(line + 0.02, 0.965, j / 6), w = 0.07 / Math.max(0.25, Math.sin(Math.acos(Math.min(1, at)) + 0.35)); piping(c, 'ink', 'head', (f) => [at + 0.012 * (f - 0.5), th + w * (f - 0.5) * 2], g + 0.0014, 0.0013 * hs, 3, 4); } }
    // the band of fur, down over each ear in a flap
    const low = (th: number) => { const s = Math.max(near(th, 0, 0.62), near(th, Math.PI, 0.62)); return line - 0.02 - 0.3 * Math.pow(s, 0.6) * (c.torn && Math.cos(th) < 0 ? 0.35 : 1) + 0.01 * noise1(th * 9); };
    c.loft('fur', 'head', { from: low, to: line + 0.035, rows: 7, cols: 56, tear: false, lipStart: 0.006, offset: (k, th) => g + (0.004 + 0.006 * noise1(th * 11 + k * 7)) * hs + 0.0065 * hs * Math.sqrt(Math.max(0, Math.sin(Math.PI * lerp(0.08, 1, k)))) });
    // a thong from flap to flap over the crown, and its knot
    if (!c.torn) { const a = (f: number): [number, number] => [lerp(line - 0.08, 1, Math.sin(Math.PI * f)), f < 0.5 ? 0.02 : Math.PI - 0.02]; for (const h of [0, 1]) piping(c, 'tie', 'head', (f) => [Math.min(0.995, a(h ? 1 - f / 2 : f / 2)[0]), h ? Math.PI - 0.02 : 0.02], g + 0.0085 * hs, 0.0026 * hs, 14, 5); const p = new Vector3(), n = new Vector3(); T.surf(0.995, FRONT, p, n); const q = p.clone().addScaledVector(Y, g + 0.011 * hs); ball(c.m('tie'), stand(q, Y, [0.008 * hs, 0.0062 * hs, 0.007 * hs]), hd, { rows: 4, cols: 8 }); for (const s of [1, -1]) sweep(c.m('tie'), [q, q.clone().add(new Vector3(s * 0.018 * hs, 0.004 * hs, 0.006 * hs)), q.clone().add(new Vector3(s * 0.034 * hs, -0.009 * hs, 0.011 * hs))], 0.0023 * hs, hd, { cols: 5, caps: true }); }
  },
});

registerPart({
  id: 'barkbag',
  slot: 'back',
  ...filed('prehistoric | medieval-machine americas southseas'),
  label: 'Net bag of bark fibre',
  about: 'A bag of cord twisted from the inner bark of a lime tree and looped into an open net, hung from one shoulder down the back, with what the morning gave showing through it: roots, a fistful of nuts, two eggs in moss.',
  walks: ['labourer', 'townsfolk', 'traveller', 'learned'],
  channels: { main: { label: 'Bark cord', color: '#a8824f', kind: 'straw' }, strap: { label: 'Woven strap', color: '#7d5d38', kind: 'straw' }, root: { label: 'Roots', color: '#c58a4e', kind: 'plastic' }, leaf: { label: 'Leaves', color: '#6c8a48', kind: 'cloth' }, egg: { label: 'Eggs', color: '#e4dccb', kind: 'plastic' } },
  build(c) {
    baldric(c, 'strap', 'strap', 0.011);
    const d = c.d, chest = c.rigid('Chest'), k = 0.95 + 0.05 * d.hs, z0 = -backStand(c) - 0.075 * k, o = new Vector3(-0.055 * k, d.spineY + 0.055, z0), R = 0.082 * k, H = 0.128 * k;
    const P = (a: number, v: number, off = 0) => { const y = lerp(H, -H, v), w = Math.sqrt(Math.max(0, 1 - Math.pow((v - 0.58) / 0.66, 2))) * lerp(0.62, 1, smoothstep(0, 0.35, v)), z = Math.sin(a) * (R * 0.82 * w + off); return o.clone().add(new Vector3(Math.cos(a) * (R * w + off), y, z > 0 ? z * 0.72 : z)); };
    // the mesh: two families of cords that cross, each a slanting line round the bag
    const n = 13;
    for (const s of [1, -1]) for (let i = 0; i < n; i++) { if (c.ragged && c.rand(i + (s > 0 ? 0 : 20)) < (c.torn ? 0.35 : 0.12)) continue; const a0 = (i / n) * TAU; sweep(c.m('main'), spread(0.02, 0.985, 15).map((v) => P(a0 + s * v * 2.5, v)), 0.0026 * k, chest, { cols: 5 }); }
    sweep(c.m('strap'), spread(0, TAU * (23 / 24), 24).map((a) => P(a, 0.012, 0.0015)), 0.006 * k, chest, { closed: true, cols: 6 });
    // what is in it: roots like fingers, a leaf or two, two eggs
    for (const [i, [x, y, zz, lean]] of ([[-0.02, -0.06, 0.02, 0.5], [0.025, -0.03, -0.012, -0.35], [-0.028, 0.01, -0.02, 0.15], [0.012, 0.03, 0.02, -0.7]] as const).entries()) { if (c.torn && i > 1) continue; const u = new Vector3(Math.sin(lean), Math.cos(lean), 0.15).normalize(), q = o.clone().add(new Vector3(x * k, y * k, zz * k)); sweep(c.m('root'), [-0.062, -0.02, 0.025, 0.058].map((f, j) => q.clone().addScaledVector(u, f * k).add(new Vector3(j === 1 ? 0.005 : 0, 0, 0))), (f) => 0.0185 * k * Math.pow(Math.max(0.02, Math.sin(Math.PI * lerp(0.2, 0.96, f))), 0.8), chest, { cols: 8, caps: true }); }
    for (const [x, y, zz] of [[0.034, -0.082, -0.022], [-0.006, -0.094, -0.03]] as const) ball(c.m('egg'), xf([o.x + x * k, o.y + y * k, o.z + zz * k], [0.3, 0, 0.5], [0.0195 * k, 0.026 * k, 0.0195 * k]), chest, { rows: 7, cols: 10 });
    for (let i = 0; i < 7; i++) { const a = 0.4 + i * 0.9, q = P(a, 0.04, -0.03 * k), u = new Vector3(Math.cos(a) * 0.5, 1, Math.sin(a) * 0.4).normalize(), l = (0.05 + 0.025 * c.rand(i + 40)) * k; if (!(c.ragged && i % 2)) sweep(c.m('leaf'), [q.clone().addScaledVector(u, -0.03 * k), q.clone().addScaledVector(u, l * 0.5), q.clone().addScaledVector(u, l).add(new Vector3(0, -0.01 * k, -0.012 * k))], (f): [number, number] => [0.012 * k * Math.pow(Math.max(0, Math.sin(Math.PI * lerp(0.2, 0.98, f))), 0.7), 0.0018 * k], chest, { cols: 5, caps: true, up: new Vector3(-Math.sin(a), 0, Math.cos(a)) }); }
    // the cords that gather it up to the strap
    const top = onTorso(c, 254 * DEG, o.y + H + 0.075 * k, backStand(c) * 0 + 0.02), up = torsoSkin(c)(top.p).slice() as Skin;
    for (const a of [0.5, 2.0, 3.5, 5.0]) { const q = P(a, 0.012, 0.0015); sweep(c.m('main'), [q, q.clone().lerp(top.p, 0.55).add(new Vector3(0, 0, -0.012 * k)), top.p.clone().addScaledVector(top.n, 0.004)], 0.0036 * k, (p) => (p.y > o.y + H + 0.03 ? up : chest), { cols: 5, caps: true }); }
  },
});

registerPart({
  id: 'bonebracelets',
  slot: 'arms',
  ...filed('prehistoric ancient | wasteland'),
  label: 'Bone bracelets',
  about: 'Short lengths of bird bone strung side by side on two thongs into a cuff on each wrist, a disc of antler scratched with a sun on the left one: they click when the hands work, and a mother always knows where hers is.',
  walks: ['townsfolk', 'labourer', 'performer', 'learned', 'gentry', 'guard', 'traveller', 'rogue'],
  channels: { main: { ...BONE, label: 'Bones' }, thong: THONG, disc: { label: 'Antler disc', color: '#c9b285', kind: 'plastic' }, ink: { ...INK, label: 'Scratches' } },
  build(c) {
    const arm = c.t.armL, AL = arm.length, g = armGapH(c, true) + 0.0055;
    c.sides((side, sgn) => {
      const tube = c.tube('arm', side), at = arm.m('wrist', -0.04), half = 0.021 / AL, n = 15, s = skinAt(tube, at);
      for (let i = 0; i < n; i++) { if ((c.ragged && c.rand(i + (sgn > 0 ? 0 : 30)) < (c.torn ? 0.4 : 0.2)) || (sgn > 0 && (i === 3 || i === 4))) continue; const th = ((i + 0.5) / n) * TAU; sweep(c.m('main'), [-1, -0.82, 0, 0.82, 1].map((f) => on(tube, at + half * f, th, g).p), (f) => 0.0053 + 0.0011 * Math.pow(Math.abs(2 * f - 1), 3), s, { cols: 7, caps: true }); }
      for (const f of [-0.5, 0.5]) piping(c, 'thong', tube, (q) => [at + half * f, q * TAU], g - 0.0035, 0.0034, 26, 5);
      if (sgn < 0 || c.torn) return;
      const q = on(tube, at, (4 / n) * TAU, g + 0.003), m = facing(q.p, q.n);
      ball(c.m('disc'), facing(q.p, q.n, [0.0185, 0.0185, 0.0044]), s, { rows: 5, cols: 16 });
      const D = (r: number, a: number) => new Vector3(Math.cos(a) * r, Math.sin(a) * r, 0.0044 * Math.sqrt(Math.max(0, 1 - Math.pow(r / 0.0185, 2))) + 0.0002).applyMatrix4(m);
      sweep(c.m('ink'), spread(0, TAU * (11 / 12), 12).map((a) => D(0.0058, a)), 0.0009, s, { closed: true, cols: 4 });
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; sweep(c.m('ink'), [D(0.0082, a), D(0.0132, a)], 0.0009, s, { cols: 4 }); }
    });
  },
});

registerPart({
  id: 'hidebands',
  slot: 'arms',
  ...filed('prehistoric ancient | wasteland'),
  label: 'Hide arm bands',
  about: 'A strip of hide with the fur left on tied round each upper arm, the ends of the thong hanging, and a longer guard of bare hide laced over the inside of the left forearm, where the bowstring comes home.',
  walks: ['guard', 'labourer', 'traveller', 'rogue', 'performer'],
  channels: { main: HIDE, fur: FUR, thong: THONG, ink: INK },
  build(c) {
    const arm = c.t.armL, AL = arm.length, u = armGap(c) + 0.0015, w = armGapH(c, true) + 0.0012;
    c.sides((side, sgn) => {
      const tube = c.tube('arm', side), b = arm.m('bicep', 0.0), s = skinAt(tube, b), OUT = 78 * DEG;
      if (!(c.torn && sgn < 0)) {
        c.loft('fur', tube, { from: b - 0.02 / AL, to: b + 0.02 / AL, steps: 6, cols: 32, tear: false, offset: (k, th) => u + 0.001 + (0.005 + 0.0045 * noise1(th * 7 + k * 6 + sgn)) * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
        piping(c, 'thong', tube, (f) => [b, f * TAU], u + 0.0068, 0.003, 28, 5);
        const q = on(tube, b, OUT, u + 0.0105); ball(c.m('thong'), facing(q.p, q.n, [0.0085, 0.0075, 0.006]), s, { rows: 4, cols: 8 });
        for (const e of [1, -1]) { const len = 0.062 + 0.012 * e; sweep(c.m('thong'), [q.p, q.p.clone().addScaledVector(Z, e * 0.012).add(new Vector3(0, -0.02, 0)).addScaledVector(q.n, 0.004), q.p.clone().addScaledVector(Z, e * 0.018).add(new Vector3(0, -len, 0)).addScaledVector(q.n, -0.002)], 0.0025, s, { cols: 5, caps: true }); }
      }
      if (sgn < 0) return;
      // the guard, open along the outside, its two edges drawn together over the arm
      const lo = arm.m('elbow', 0.055), hi = arm.m('wrist', -0.03), gap = 0.42;
      c.loft('main', tube, { from: (th) => lo + (0.006 * noise1(th * 4 + 2)) / AL, to: (th) => hi - (0.006 * noise1(th * 5 + 8)) / AL, theta: [OUT + gap, OUT + TAU - gap], rows: 10, cols: 30, lipStart: 0.004, lipEnd: 0.004, offset: w + 0.002 });
      for (let i = 0; i < 5; i++) { if (c.ragged && i === 2) continue; const a = lerp(lo + 0.012 / AL, hi - 0.012 / AL, i / 4); piping(c, 'thong', tube, (f) => [a + (0.013 * (f - 0.5)) / AL, OUT + lerp(-1, 1, f) * (gap + 0.09)], w + 0.0042, 0.0024, 6, 5); }
      for (const f of [0.3, 0.62]) ridge(c, 'ink', tube, lerp(lo, hi, f) - 0.0008 / AL, lerp(lo, hi, f) + 0.0008 / AL, OUT + Math.PI, 1.1, w + 0.0021, 0.0006, 2);
    });
  },
});

export const HUNTER_PRESETS: Record<string, FlexoidConfig> = {
  // asked before anybody else
  Bonespeaker: {
    features: 'hawk', build: 'slight', age: 'elder',
    body: { height: 1.68 },
    colors: { skin: '#8d5d3f', hair: '#a9a49c', eyes: '#4d3522', mouth: '#6d3f35' },
    face: { brows: 'thick', lines: 'heavy', eyes: 'narrow' },
    parts: { hair: 'long', beard: 'full', marks: 'bodypaint', cape: 'skullmantle', neck: 'toothnecklace', bottom: 'hideskirt', boots: 'hideboots', arms: 'bonebracelets', hip: 'hidepouch' },
  },
  // knows forty plants, and which one is for you
  Rootgatherer: {
    frame: 'feminine', features: 'round', build: 'average', age: 'adult',
    body: { height: 1.61 },
    colors: { skin: '#a06d49', hair: '#241a14', eyes: '#3d2a1c', mouth: '#7e463c' },
    face: { brows: 'soft', mouth: 'smile' },
    parts: { hair: 'braid', hat: 'hidecap', neck: 'shellbeads', top: 'furwrap', bottom: 'hideskirt', boots: 'hideshoes', back: 'barkbag', arms: 'bonebracelets' },
  },
  // three days behind the herd
  Bowstring: {
    features: 'lean', build: 'athletic', age: 'adult',
    body: { height: 1.77 },
    colors: { skin: '#b07a52', hair: '#3a2718', eyes: '#54402a', mouth: '#84503f' },
    face: { brows: 'thick', mouth: 'neutral' },
    parts: { hair: 'tousled', marks: 'warpaint', top: 'hidetunic', bottom: 'loincloth', boots: 'hideboots', arms: 'hidebands', back: 'quiver', neck: 'toothnecklace' },
  },
};
