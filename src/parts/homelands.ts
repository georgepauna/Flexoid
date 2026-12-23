import { Vector3 } from 'three';
import { sweep } from '../core/builder';
import { clamp, DEG, lerp, noise1, smoothstep, TAU } from '../core/math';
import { ball, box, facing, lathe, xf } from '../core/prims';
import type { FlexoidConfig } from '../config';
import { Ctx, registerPart } from './types';
import { BACK, band, FRONT, HIP_LENGTH, INK, LAYER, legCover, near, patch, piping, ridge, rivets, seat, seatCover, skinAt, skirt, skirtLines, SkirtOpts, spread, strokes, torsoEase, trouserLegs, underBriefs, underBriefsCovers } from './util';
import { armCover, bodice, bodyLines, Fit, fitted, fittedSleeves, Line, torsoCover } from './tops';
import { bootCovers, BootSpec, collar as bootCollar, rim, seam, SHAFT, shaft, shaftSeam, shoe, sole as bootSole, upper, welt } from './boots';
import { bandFrame, brim, gapOf, lineOf } from './hats';
import { ribbon, torsoSkin } from './back';
import { on } from './gear';
import { overShoulder } from './modern';
import { topGap } from './capes';
import { coatCovers, longCoat } from './casual';
import { hairOffsetAt, onHead } from './hair';
import { legLines } from './bottoms';
import { filed } from './worlds';

/**
 * What people wear at home, in ten places far from each other: high clogs and a hat of horsehair, a short jacket over a
 * skirt like a bell, a coat stuffed with cotton and one shot through with studs, a kilt of tails, the wide trousers of the
 * plains, boots and eye-guards for the ice, leather shorts for the hay harvest, a bonnet, a fisherman's smock, a coat with
 * its cartridges on the breast and the tall fur cap that goes with it.
 */

const Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const _p = new Vector3(), _n = new Vector3();
const TURN = xf([0, 0, 0], [90 * DEG, 0, 0]);

// (the foot stands in the sole, not on it, so the board is no thicker than the toes: what is hollow under it is drawn in shadow round its edge, and what is left between are the teeth)
const TEETH: BootSpec = { off: 0.0022, top: 0, sole: 0.0205, margin: 0.004, toe: 'round', crisp: 0.24 };
registerPart({
  id: 'highclogs',
  slot: 'boots',
  ...filed('medieval-modern eastasia'),
  label: 'Clogs on two teeth',
  about: 'A board of light wood under a bare foot, standing on two thin upright blocks, and a cord of cloth that forks from between the toes: it keeps a hem out of the mud, clacks on every step of the bath-house stair and has to be learnt young.',
  walks: ['townsfolk', 'labourer', 'performer', 'learned', 'traveller', 'gentry', 'rogue'],
  channels: { main: { label: 'Wood', color: '#c79a62', kind: 'plastic' }, cord: { label: 'Cord', color: '#8e2430' }, ink: INK },
  build(c) {
    c.sides((side, sgn) => {
      const sh = shoe(c, side, sgn, TEETH), hb = c.rigid(sh.footBone), k = sh.ft, toe = sgn > 0 ? 180 - 63 : 63, p = new Vector3(), n = new Vector3(), H = TEETH.sole;
      bootSole(sh, 'main');
      // the hollows: round the heel, between the teeth on either side, round the toes (a worn tooth is down to half at the heel)
      const edge = rim(sh, 72, TEETH.margin + 0.0006, () => 0.0058), dark = (z: number) => !(Math.abs(z - 0.082 * k) < 0.0105 * k || Math.abs(z - 0.006 * k) < (c.ragged ? 0.005 : 0.0105) * k), bone = (p: Vector3) => (p.z > 0.108 * k ? tb : hb), tb = c.rigid(side === 'L' ? 'LeftToes' : 'RightToes');
      const first = edge.findIndex((q, i) => dark(q.p.z) && !dark(edge[(i + edge.length - 1) % edge.length].p.z));
      for (let i = 0, run: Vector3[] = []; i <= edge.length; i++) { const q = edge[(first + i) % edge.length]; if (i < edge.length && dark(q.p.z)) run.push(q.p); else { if (run.length > 1) sweep(c.m('ink'), run, (): [number, number] => [0.0053, 0.0016], bone, { cols: 6, caps: true, up: Y }); run = []; } }
      const at = (z: number, deg: number, up: number) => { sh.foot.surf(sh.fz(z), deg * DEG, p, n); return p.clone().addScaledVector(n, up); }, post = at(0.1285, toe, 0.004);
      sweep(c.m('cord'), [new Vector3(post.x, H - 0.004, post.z), post.clone().add(new Vector3(0, 0.003, -0.002))], 0.0046 * k, tb, { cols: 7, caps: true });
      for (const e of [1, -1]) {
        if (c.torn && sgn > 0 && e > 0) continue;
        const end = e > 0 ? 2 : 178;
        sweep(c.m('cord'), spread(0, 1, 9).map((f) => at(lerp(0.129, 0.034, Math.pow(f, 0.85)), lerp(toe, end, Math.pow(f, 1.15)), 0.0052)), (f) => (0.0042 + 0.0022 * Math.sin(Math.PI * f)) * k, (q) => (q.z > 0.108 * k ? tb : hb), { cols: 7, caps: true });
      }
    });
  },
});

registerPart({
  id: 'horsehairhat',
  slot: 'hat',
  ...filed('medieval-machine eastasia'),
  label: 'Horsehair hat',
  about: 'A wide flat brim and a tall straight crown woven of black horsehair and split bamboo, so fine that the topknot shows through it, tied under the chin with a string of beads: the mark of a man who has passed his examinations, worn indoors and out.',
  walks: ['learned', 'gentry', 'traveller'],
  channels: { main: { label: 'Horsehair', color: '#1b1b20', kind: 'straw' }, ring: { label: 'Bamboo rings', color: '#3a3636', kind: 'straw' }, bead: { label: 'Beads', color: '#c98a3a', kind: 'glass' }, cord: { label: 'Ties', color: '#1b1b20' } },
  hat: { hair: 'tuck', line: 0.8 },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), GAP = gapOf(c, lineOf(c)), m = bandFrame(c, lineOf(c), GAP, { tilt: -3 }), H = 0.142;
    const sag = (p: Vector3, a: number) => { const k = Math.max(0, Math.hypot(p.x, p.z) - 1); p.y += 0.004 * k - (c.torn ? 0.05 * k * k * near(a, 0.9, 0.8) : c.ragged ? 0.02 * k * k * near(a, 2.4, 0.7) : 0); };
    brim(c, m, { r1: 2.15, y: (r) => 0.006 + 0.01 * (r - 1), n: 8, cols: 44, sweat: 'ring', warp: sag });
    const lean = (p: Vector3) => { const k = p.y / H; if (c.torn) p.x += 0.16 * k * k; };
    lathe(c.m('main'), [[1.02, 0.006], [0.965, 0.05], [0.92, 0.1], [0.895, H - 0.003], [0.87, H], [0.4, H + 0.001], [0, H + 0.001]], m, hd, { cols: 36, warp: lean });
    for (const [r, y] of [[1.03, 0.012], [0.93, 0.098], [0.9, H - 0.004]]) lathe(c.m('ring'), [[r, y - 0.0035], [r + 0.022, y - 0.001], [r + 0.022, y + 0.002], [r, y + 0.0045]], m, hd, { cols: 36, warp: lean });
    for (const r of [1.4, 1.78, 2.14]) lathe(c.m('ring'), [[r - 0.018, 0.0078 + 0.01 * (r - 1)], [r, 0.0096 + 0.01 * (r - 1)], [r + 0.018, 0.0078 + 0.01 * (r - 1)]], m, hd, { cols: 44, warp: sag });
    // the string of beads, from the brim down past the cheeks and under the chin to the breast
    const pin = (s: number) => new Vector3(Math.cos(s > 0 ? 0.35 : Math.PI - 0.35) * 1.12, 0.002, Math.sin(0.35) * 1.12).applyMatrix4(m), jaw = onHead(c, 0.04, FRONT, 0.012).p, chin = jaw.clone().add(new Vector3(0, -0.012 * hs, 0.004 * hs));
    for (const s of [1, -1]) sweep(c.m('cord'), [pin(s), onHead(c, 0.3, s > 0 ? FRONT - 1.05 : FRONT + 1.05, 0.012).p, chin], 0.0018 * hs, hd, { cols: 5 });
    if (c.torn) return;
    const n = 15, drop = c.ragged ? 0.05 : 0.085, run = (f: number) => (f < 0.5 ? new Vector3().lerpVectors(pin(1), chin, smoothstep(0, 1, f * 2)) : new Vector3().lerpVectors(chin, pin(-1), smoothstep(0, 1, f * 2 - 1)));
    const hung = (f: number) => { const q = run(f); q.y -= drop * hs * Math.pow(Math.sin(Math.PI * f), 0.8); q.z += 0.052 * hs * Math.pow(Math.sin(Math.PI * f), 0.7); return q; };
    sweep(c.m('cord'), spread(0.001, 0.999, 25).map(hung), 0.0021 * hs, hd, { cols: 4 });
    for (let i = 0; i <= n; i++) { if (c.ragged && c.rand(i) < 0.2) continue; const q = hung(clamp(i / n, 0.001, 0.999)); ball(c.m('bead'), facing(q, Z, (i % 4 === 2 ? 0.0095 : 0.0072) * hs), hd, { rows: 5, cols: 8 }); }
  },
});

registerPart({
  id: 'bellgown',
  slot: 'top',
  ...filed('medieval-machine eastasia'),
  label: 'Short jacket over a bell of a skirt',
  about: 'A jacket that ends just under the breast, crossed over and tied with one long ribbon in a single loop, its sleeves curved like the belly of a jar, and under it a skirt gathered from the armpits that stands out like a bell and hides the feet: she seems to float across the court.',
  walks: ['gentry', 'townsfolk', 'performer', 'learned'],
  frame: 'feminine',
  tags: ['skirted', 'longsleeve', 'widesleeves'],
  channels: { main: { label: 'Skirt', color: '#b83a4a' }, jacket: { label: 'Jacket', color: '#e9dcae' }, trim: { label: 'Collar & cuffs', color: '#4a3a6a' }, white: { label: 'White edge', color: '#f7f3ea' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.top + 0.003, waist = t.m('chest', -0.1), J = O + 0.0045;
    underBriefs(c, 'main');
    // the skirt's band is tied round the breast, under the jacket
    c.loft('main', t, { from: waist - 0.006 / L, to: t.m('chest', -0.01), rows: 8, cols: 44, offset: () => O, tear: false });
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.torn ? 0.2 : 0.022, offset: O + 0.002, flare: 0.5, bloom: 0.075, pleats: 26, pleatDepth: 0.0075, cols: 96, rows: 26, stiff: 0.12, clear: 0.04, hemFn: c.ragged ? (th) => -0.035 * Math.abs(Math.sin(th * 4)) : undefined };
    skirt(c, 'main', shape);
    skirtLines(c, 'ink', shape, spread(0, TAU * (12 / 13), 13), [0.0, 0.5], 0.0045);
    if (!c.ragged) skirt(c, 'white', { ...shape, range: [0.93, 0.955], extra: 0.0024, lip: 0 });
    // the jacket: crossed left over right, open in a deep white-edged collar
    const E = FRONT - 0.42, hem = (th: number) => t.m('chest', -0.082 + 0.012 * near(th, FRONT, 1.2)), cross = (th: number) => { const s = th - E; return Math.abs(s) < 1.2 ? lerp(hem(FRONT) + 0.02 / L, t.m('neckBase', -0.004), Math.pow(clamp(Math.abs(s) / 0.95, 0, 1), 0.5)) : t.m('neckBase', -0.004); };
    const nk: Line = (th) => Math.min(t.m('neckBase', -0.004), cross(th)), fit: Fit = () => J;
    c.loft('jacket', t, { from: hem, to: nk, rows: 20, cols: 56, lipStart: 0.004, lipEnd: 0.003, offset: () => J });
    for (const [ch, w, up, at] of [['trim', 0.0115, 0.0016, 0], ['white', 0.0048, 0.0026, 0.0105]] as const) piping(c, ch, t, (f) => { const th = E - 1.2 + (f * TAU); return [nk(th) + at / L, th]; }, J + up, w, 72, 6);
    c.loft('trim', t, { from: t.m('neckBase', -0.01), to: t.m('neckBase', 0.02), theta: [E + 1.0, E - 1.0 + TAU], rows: 4, cols: 30, tear: false, offset: (k) => lerp(J, 0.0095, k) });
    // the ribbon: one loop, two long ends
    const r0 = on(t, t.m('chest', -0.04), FRONT + 0.16, J + 0.006), ch = skinAt(t, t.m('chest', -0.04)), d = c.torn ? 0.12 : 0.4;
    ball(c.m('trim'), facing(r0.p, r0.n, [0.0135, 0.0115, 0.008]), ch, { rows: 5, cols: 9 });
    sweep(c.m('trim'), [r0.p, r0.p.clone().add(new Vector3(0.045, 0.014, 0.012)), r0.p.clone().add(new Vector3(0.082, 0.0, 0.004)), r0.p.clone().add(new Vector3(0.048, -0.018, 0.012)), r0.p], (): [number, number] => [0.0135, 0.0022], ch, { cols: 6, up: Y });
    const zAt = (y: number) => { const v = clamp((t.sOf(waist) - y) / (t.sOf(waist) - 0.022), 0, 1); return r0.p.z + 0.006 + 0.02 * v + 0.13 * v * v; };
    for (const [x, len] of [[-0.008, d], [0.024, d * 0.86]]) { const y1 = r0.p.y - len; sweep(c.m('trim'), spread(0, 1, 7).map((f) => { const y = lerp(r0.p.y, y1, f); return new Vector3(r0.p.x + x * Math.min(1, f * 4) - 0.01 * f, y, zAt(y) + 0.028 * smoothstep(0, 0.4, f)); }), (): [number, number] => [0.0145, 0.002], ch, { cols: 6, caps: true, up: new Vector3(1, 0, 0) }); }
    strokes(c, 'ink', t, fit(0, 0) + 0.0005, [[t.m('chest', -0.05), t.m('chest', 0.01), BACK, BACK], [t.m('chest', -0.06), t.m('chest', -0.02), FRONT + 0.75, FRONT + 0.9], [t.m('chest', -0.06), t.m('chest', -0.02), FRONT - 0.95, FRONT - 1.05]], { width: 0.0018 });
    // the sleeves, hanging in a curve from the wrist to the armpit
    const w = arm.m('wrist', -0.004), sl: Fit = (th, tt) => { const k = clamp((tt - arm.m('shoulder', 0.02)) / (w - arm.m('shoulder', 0.02)), 0, 1); return J - 0.002 + 0.004 * k + 0.062 * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(k, 1.25))), 0.9) * Math.pow(near(th, BACK, 1.6), 0.8) + 0.004 * k; };
    fittedSleeves(c, 'jacket', w, sl, { ink: 'ink', neck: nk });
    c.sides((side) => { const tube = c.tube('arm', side); band(c, 'trim', tube, w - 0.045 / AL, w - 0.008 / AL, 0, 0.0016, { offset: (_k: number, th: number, tt: number) => sl(th, tt) + 0.0012 }); band(c, 'white', tube, w - 0.009 / AL, w + 0.004 / AL, 0, 0.0016, { offset: (_k: number, th: number, tt: number) => sl(th, tt) + 0.0014 }); });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('chest', -0.1), c.t.torso.m('collar', -0.06)), ...underBriefsCovers(c), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'cottoncoat',
  slot: 'top',
  ...filed('medieval-machine eastasia steppe | modern wasteland'),
  label: 'Coat stuffed with cotton',
  about: 'A coat to the knee as thick as a mattress, cotton wadding stitched between two cloths in long channels, shut at the side with knotted loops, a high collar and cuffs of sheepskin: a farmer in it cannot put his arms down, and does not feel January.',
  walks: ['labourer', 'traveller', 'guard', 'townsfolk'],
  tags: ['outer', 'skirted', 'thicksleeves', 'padded', 'longsleeve'],
  channels: { main: { label: 'Cloth', color: '#38506a' }, fur: { label: 'Sheepskin', color: '#e3d6ba', kind: 'fur' }, knot: { label: 'Knots', color: '#1e2c3a' }, patch: { label: 'Patches', color: '#6a7a8a' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer + 0.004, K = 18, waist = t.m('waist', -0.03);
    // a ridge between every two rows of stitches
    const pad = (th: number) => 0.0048 * Math.sqrt(Math.abs(Math.sin((K * th) / 2))), fit: Fit = (th) => O + pad(th), neck: Line = (th) => t.m('neckBase', -0.004 - 0.012 * near(th, FRONT, 0.7));
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, (_k, th) => fit(th, 0), undefined, 26, K * 6);
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.d.hipY - (c.torn ? 0.26 : 0.4), offset: O + 0.003, flare: 0.13, pleats: K, pleatDepth: 0.0048, cols: K * 6, ...HIP_LENGTH, clear: 0.03, bloom: 0.006, stiff: 0.15 };
    skirt(c, 'main', shape);
    const lines = spread(0, TAU * (1 - 1 / K), K);
    strokes(c, 'ink', t, (th) => O + 0.0005 + pad(th) * 0.4, lines.map((a): [number, number, number, number] => [waist, t.m('chest', 0.05), a, a]), { taper: false, width: 0.0016 });
    // the lap: from the throat to under the right arm, and down
    const E = Math.PI - 0.3, ch = t.m('chest', -0.075), edge = (f: number): [number, number] => [lerp(neck(FRONT) - 0.008 / L, ch, Math.pow(f, 0.65)), lerp(FRONT, E, f)];
    piping(c, 'main', t, edge, (th) => fit(th, 0) + 0.0016, 0.0062, 30, 6);
    piping(c, 'main', t, (f) => [lerp(ch, waist, f), E], (th) => fit(th, 0) + 0.0016, 0.0062, 10, 6);
    skirt(c, 'main', { ...shape, theta: [E - 0.05, E + 0.05], extra: 0.0052, lip: 0, cols: 2 });
    const loop = (tt: number, th: number, dir: number) => { const q = on(t, tt, th, fit(th, tt) + 0.007), s = skinAt(t, tt), x = new Vector3().crossVectors(Y, q.n).normalize().multiplyScalar(dir); ball(c.m('knot'), facing(q.p, q.n, [0.0074, 0.0074, 0.006]), s, { rows: 4, cols: 8 }); for (const e of [1, -1]) sweep(c.m('knot'), [q.p, q.p.clone().addScaledVector(x, e * 0.03).addScaledVector(q.n, -0.002)], 0.003, s, { cols: 5, caps: true }); };
    for (const [i, f] of [0.06, 0.55, 1].entries()) if (!(c.ragged && i === 1)) loop(edge(f)[0], edge(f)[1], 1);
    loop(lerp(ch, waist, 0.65), E, 1);
    // the collar, the cuffs and a line of fleece showing at the hem
    const fluff = (a: number, b: number) => 0.0026 * noise1(a * 9 + b * 5);
    c.loft('fur', t, { from: (th) => neck(th) - 0.008 / L, to: t.m('neckBase', 0.052), theta: [FRONT + 0.1, FRONT + TAU - 0.1], rows: 7, cols: 44, lipEnd: 0.008, tear: false, offset: (k, th) => lerp(O + 0.002, 0.017, k) + 0.008 * Math.sin(Math.PI * k) + fluff(th, k) });
    if (!c.torn) skirt(c, 'fur', { ...shape, range: [0.965, 1.012], extra: 0.0045, lip: 0.004 });
    const w = arm.m('wrist', -0.006), sl: Fit = (th, tt) => fitted(c, O - 0.002, { tight: 0.006, slack: 0.012, folds: 0.004 })(th, tt) + 0.0032 * Math.sqrt(Math.abs(Math.sin((tt * AL) / 0.0145)));
    fittedSleeves(c, 'main', w, sl, { neck });
    c.sides((side, sgn) => {
      const tube = c.tube('arm', side);
      c.loft('fur', tube, { from: w - 0.05 / AL, to: w + 0.006 / AL, rows: 5, cols: 26, tear: false, lipStart: 0.004, lipEnd: 0.005, offset: (k, th) => sl(th, w) + 0.004 + 0.007 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) + fluff(th, k * 2) });
      if (c.ragged === (sgn > 0) || c.torn) patch(c, 'patch', tube, arm.m('elbow', -0.035), arm.m('elbow', 0.035), 90 * DEG - 0.7, 90 * DEG + 0.7, (_k, th, tt) => sl(th, tt) + 0.0022, 0.002, 8);
    });
  },
  covers: coatCovers,
});

registerPart({
  id: 'rivetcoat',
  slot: 'top',
  ...filed('medieval-machine eastasia steppe'),
  label: 'Studded armour coat',
  about: 'A long coat of thick silk with steel plates riveted out of sight inside it, so that all there is to see is row upon row of gilt studs, faced round every edge with a broad band of another colour, capped at the shoulder and split below for the saddle: what the guard at the inner gate stands in, all day.',
  walks: ['guard', 'gentry'],
  tags: ['armor', 'outer', 'skirted', 'longsleeve', 'thicksleeves'],
  channels: { main: { label: 'Silk', color: '#2f4a86' }, trim: { label: 'Facings', color: '#8e2430' }, stud: { label: 'Studs', color: '#d9b04a', kind: 'metal' }, plate: { label: 'Shoulder plates', color: '#b08a45', kind: 'metal' }, ink: INK },
  build(c) {
    c.whole();
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer + 0.002, neck: Line = (th) => t.m('neckBase', -0.004 - 0.014 * near(th, FRONT, 0.7)), { shape, waist, sl } = longCoat(c, { length: c.torn ? 0.34 : 0.5, flare: 0.14, neck, O });
    const facing2 = (a: number, b: number, mid: number, w: number) => ridge(c, 'trim', t, a, b, mid, w, () => O + 0.0008, 0.0022, 30);
    facing2(waist, neck(FRONT) - 0.002 / L, FRONT, 0.17);
    strokes(c, 'ink', t, O + 0.0036, [[waist, neck(FRONT) - 0.006 / L, FRONT, FRONT]], { taper: false, width: 0.002 });
    for (const s of [1, -1]) skirt(c, 'trim', { ...shape, theta: s > 0 ? [FRONT + 0.005, FRONT + 0.19] : [FRONT - 0.19, FRONT - 0.005], range: [0, 0.99], extra: 0.0026, lip: 0, cols: 4 });
    skirt(c, 'trim', { ...shape, range: [0.88, 0.99], extra: 0.0026, lip: 0 });
    c.loft('trim', t, { from: (th) => neck(th) - 0.024 / L, to: t.m('neckBase', 0.026), theta: [FRONT + 0.05, FRONT + TAU - 0.05], rows: 6, cols: 44, tear: false, lipEnd: 0.003, offset: (k) => lerp(O + 0.0022, 0.0105, smoothstep(0.35, 1, k)) });
    // the studs: rows round the body, down the skirt, up the edges
    const rows = 6, miss = (i: number) => (c.torn ? c.rand(i) < 0.3 : c.ragged && c.rand(i) < 0.12);
    for (let r = 0; r < rows; r++) { const tt = lerp(waist + 0.02 / L, t.m('chest', 0.05), r / (rows - 1)), n = 15; rivets(c, 'stud', t, tt, Array.from({ length: n }, (_, i) => ((i + (r % 2) * 0.5) / n) * TAU).filter((a, i) => near(a, FRONT, 0.22) === 0 && !miss(r * 20 + i)), O + 0.0016, 0.0078); }
    rivets(c, 'stud', t, neck(BACK) + 0.012 / L, spread(FRONT + 0.4, FRONT + TAU - 0.4, 14), O + 0.0046, 0.0056);
    for (const s of [1, -1]) for (let i = 0; i < 5; i++) if (!miss(200 + i * s)) rivets(c, 'stud', t, lerp(waist + 0.02 / L, neck(FRONT) - 0.02 / L, i / 4), [FRONT + s * 0.09], O + 0.0036, 0.0064);
    skirt(c, 'stud', { ...shape, unseen: true, sewn: (at) => { for (let r = 0; r < 5; r++) for (let i = 0; i < 16; i++) { const a = ((i + (r % 2) * 0.5) / 16) * TAU; if (near(a, FRONT, 0.24) || miss(300 + r * 20 + i)) continue; const q = at(a, 0.12 + r * 0.165, 0.0024); ball(c.m('stud'), facing(q.p, q.n, [0.0085, 0.0085, 0.0042]), q.s, { rows: 4, cols: 8 }); } } } as SkirtOpts);
    // a stiff belt, and the sleeves: studded above, faced at the wrist, a cap of gilt lames at the shoulder
    band(c, 'trim', t, t.m('waist', -0.05), t.m('waist', -0.014), O + 0.0012, 0.0044);
    rivets(c, 'stud', t, t.m('waist', -0.032), [FRONT - 0.5, FRONT, FRONT + 0.5, 0.2, Math.PI - 0.2, BACK], O + 0.0062, 0.0095);
    bodyLines(c, 'ink', () => O, waist + 0.02 / L, { front: 0 });
    c.sides((side, sgn) => {
      const tube = c.tube('arm', side), w = arm.m('wrist', -0.012);
      band(c, 'trim', tube, w - 0.06 / AL, w + 0.003 / AL, sl(0, w) + 0.0006, 0.0036);
      for (let r = 0; r < 4; r++) { const tt = lerp(arm.m('bicep', 0.02), w - 0.085 / AL, r / 3); rivets(c, 'stud', tube, tt, Array.from({ length: 6 }, (_, i) => ((i + (r % 2) * 0.5) / 6) * TAU).filter((_a, i) => !miss(500 + r * 7 + i)), (th, y) => sl(th, y) + 0.0014, 0.0074); }
      if (c.torn && sgn < 0) return;
      for (let i = 0; i < 4; i++) { const a = arm.m('shoulder', -0.02) + (i * 0.026) / AL; c.loft('plate', tube, { from: a, to: a + 0.031 / AL, theta: [-40 * DEG, 220 * DEG], rows: 3, cols: 22, tear: false, lipEnd: 0.003, offset: (k, th, tt) => sl(th, tt) + 0.0065 - 0.0012 * i + 0.003 * k }); strokes(c, 'ink', tube, (th, tt) => sl(th, tt) + 0.0104 - 0.0012 * i, [[a + 0.03 / AL, a + 0.03 / AL, -38 * DEG, 218 * DEG]], { taper: false, width: 0.0014, n: 20 }); }
    });
  },
  covers: coatCovers,
});

registerPart({
  id: 'stripkilt',
  slot: 'bottom',
  ...filed('ancient-machine africa'),
  label: 'Kilt of strips',
  about: 'A belt of hide hung all round with twisted strips and tails, longer behind than before, that swing apart at every step and close again: runners and dancers wear it, and regiments, each with its own order of light and dark.',
  walks: ['guard', 'performer', 'labourer', 'traveller', 'gentry'],
  channels: { main: { label: 'Strips', color: '#8a6038', kind: 'fur' }, second: { label: 'Pale strips', color: '#e3d5b4', kind: 'fur' }, belt: { label: 'Belt', color: '#4a2f1d', kind: 'leather' }, bead: { label: 'Beads', color: '#c8442f' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, d = c.d, U = LAYER.under + 0.001, top = t.m('belt', 0.0), leg = c.t.legL;
    seat(c, 'belt', U, 0);
    trouserLegs(c, 'belt', leg.m('hip', 0.03), U, 0.004);
    // a short skirt of hide holds them, and carries every strip as the legs move
    const o: SkirtOpts = { top: t.sOf(top), hem: d.hipY - (c.torn ? 0.2 : 0.4), offset: U + 0.004, flare: 0.16, cols: 48, rows: 16, clear: 0.026, lip: 0.002, unseen: true };
    skirt(c, 'belt', { ...o, unseen: false, range: [0, 0.4] });
    for (const layer of [0, 1]) skirt(c, layer ? 'main' : 'second', { ...o, sewn: (at) => {
      const n = 20;
      for (let i = 0; i < n; i++) {
        if (c.ragged && c.rand(i + layer * 40) < (c.torn ? 0.4 : 0.2)) continue;
        const a = ((i + layer * 0.5) / n) * TAU, back = 0.5 - 0.5 * Math.sin(a), len = 0.72 + 0.28 * back + 0.05 * noise1(i * 1.7 + layer * 5), fs = [0.02, 0.2, 0.45, 0.7, 0.9, 1], ps = fs.map((f) => at(a + 0.03 * Math.sin(i * 2.4) * f, f * len, 0.004 + 0.006 * layer + 0.003 * Math.sin(f * 9 + i)));
        const ch = layer ? 'main' : (i % 4 === 3 ? 'main' : 'second');
        ps.slice(0, -1).forEach((p, j) => sweep(c.m(ch), [p.p, p.p.clone().lerp(ps[j + 1].p, 0.5), ps[j + 1].p.clone()], (f) => { const x = lerp(fs[j], fs[j + 1], f); return (0.0092 + 0.0042 * Math.sin(Math.PI * Math.min(1, x * 1.02)) + 0.0009 * Math.sin(x * 60)) * (x > 0.9 ? 1 - 0.65 * ((x - 0.9) / 0.1) : 1); }, p.s, { cols: 6, caps: true }));
      }
    } });
    c.loft('belt', t, { from: top - 0.018 / L, to: top + 0.026 / L, steps: 5, cols: 44, tear: false, offset: (k) => U + 0.0095 + 0.005 * Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.4) });
    for (const [j, y] of [-0.008, 0.014].entries()) for (let i = 0; i < 30; i++) { if (c.ragged && c.rand(i + 80 + j * 40) < 0.2) continue; const a = (i / 30) * TAU, q = on(t, top + y / L, a, U + 0.0145); ball(c.m('bead'), facing(q.p, q.n, [0.0052, 0.0052, 0.0036]), skinAt(t, top), { rows: 3, cols: 7 }); }
    strokes(c, 'ink', t, U + 0.0148, [[top + 0.003 / L, top + 0.003 / L, 0, TAU]], { taper: false, width: 0.0014 });
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', -0.01)), ...legCover(c.t.legL.m('hip', 0.03))],
});

registerPart({
  id: 'plainstrousers',
  slot: 'bottom',
  ...filed('sail-modern americas frontier'),
  label: 'Wide trousers of the plains',
  about: 'Trousers as wide as two skirts, tucked in at the calf, a long woven sash wound round the waist and over it a broad belt set with silver coins that holds the knife at the back: whoever sleeps in the saddle blanket and has never paid for a horse in his life.',
  walks: ['traveller', 'labourer', 'rogue', 'performer', 'guard'],
  tags: ['trousers', 'full'],
  channels: { main: { label: 'Cloth', color: '#6a6258' }, sash: { label: 'Sash', color: '#a5342c' }, belt: { label: 'Belt', color: '#3a261a', kind: 'leather' }, coin: { label: 'Coins', color: '#d6d2c4', kind: 'metal' }, ink: INK },
  build(c) {
    const B = LAYER.bottom + 0.0012, leg = c.t.legL, L = leg.length, t = c.t.torso, TL = t.length, top = seat(c, 'main', B), end = leg.m('ankle', -0.1), knee = leg.m('knee');
    // straight and very full, a fold like honeycomb down the outside, bagging over the band
    const off = (th: number, tt: number, sgn: number) => { const k = clamp(tt / end, 0, 1), full = Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(k, 1.9))), 0.62); return B + 0.004 * k + full * (0.03 + 0.005 * Math.sin(th * 5 + sgn)) + 0.009 * full * near(th, BACK, 1.5) + 0.006 * smoothstep(0.75, 0.95, k) * (1 - smoothstep(0.97, 1, k)); };
    trouserLegs(c, 'main', end, (_k, th, tt, sgn) => off(th, tt, sgn), 0.003, 40);
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side), o = sgn > 0 ? 0 : Math.PI;
      band(c, 'main', tube, end - 0.022 / L, end + 0.003 / L, B + 0.002, 0.003);
      strokes(c, 'ink', tube, (th, tt) => off(th, tt, sgn) + 0.0005, [...[1, 2, 3, 4].map((i): [number, number, number, number] => [end - (0.16 + 0.03 * (i % 2)) / L, end - 0.03 / L, i * 1.4 + sgn * 0.3, i * 1.4 + sgn * 0.2]), [knee - 0.05 / L, knee + 0.01 / L, BACK - 0.5, BACK + 0.3]], { width: 0.0022 });
      for (let i = 0; i < 9; i++) { if (c.ragged && c.rand(i + (sgn > 0 ? 0 : 20)) < 0.3) continue; const y = lerp(leg.m('hip', 0.08), end - 0.14 / L, i / 8); strokes(c, 'ink', tube, (th, tt) => off(th, tt, sgn) + 0.0006, [[y, y + 0.014 / L, o - 0.09, o], [y, y + 0.014 / L, o + 0.09, o]], { taper: false, width: 0.0018 }); }
    });
    strokes(c, 'ink', t, B + 0.0005, [[top - 0.05, top * 0.4, FRONT, FRONT], [top - 0.05, top * 0.4, BACK, BACK]], { taper: false, width: 0.0017 });
    // the sash, and its fringed end at the left hip
    const s0 = t.m('belt', -0.03), s1 = t.m('waist', -0.02), over = c.has('top', 'outer') || c.has('top', 'skirted');
    c.loft('sash', t, { from: s0, to: s1, rows: 8, cols: 44, tear: false, offset: (k, th) => B + 0.0035 + 0.0045 * Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.35) + 0.0012 * Math.sin(k * 14 + th) });
    strokes(c, 'ink', t, B + 0.0086, [[lerp(s0, s1, 0.35), lerp(s0, s1, 0.42), 0, TAU], [lerp(s0, s1, 0.68), lerp(s0, s1, 0.62), 0, TAU]], { taper: false, width: 0.0014 });
    const a = 0.42, at = on(t, s0 + 0.012 / TL, a, B + 0.012);
    if (!over && !c.torn) { const drop = [0, 0.08, 0.16, 0.22].map((y) => { const q = on(t, Math.max(0.02, s0 + (0.012 - y) / TL), a, B + 0.022); return new Vector3(q.p.x + 0.02 * y, at.p.y - y, q.p.z + 0.03 * y); }); sweep(c.m('sash'), drop, (f): [number, number] => [0.024 + 0.006 * f, 0.0042], (p) => skinAt(t, Math.max(0, t.tOf(p.y))), { cols: 8, caps: true, up: new Vector3(-0.42, 0, 0.9).normalize() }); for (let i = 0; i < 6; i++) { const e = drop[3].clone().addScaledVector(new Vector3(-0.42, 0, 0.9).normalize(), lerp(-0.026, 0.026, i / 5)); sweep(c.m('sash'), [e, e.clone().add(new Vector3(0, -0.03, 0))], 0.0028, skinAt(t, 0), { cols: 5, caps: true }); } }
    // the belt of coins
    const b0 = lerp(s0, s1, 0.18), b1 = lerp(s0, s1, 0.78), bm = (b0 + b1) / 2;
    c.loft('belt', t, { from: b0, to: b1, rows: 4, cols: 44, tear: false, offset: (k) => B + 0.0098 + 0.0025 * Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.3) });
    for (let i = 0; i < 12; i++) { if (c.ragged && c.rand(i + 60) < 0.3) continue; const q = on(t, bm, FRONT + 0.36 + (i / 11) * (TAU - 0.72), B + 0.0118); lathe(c.m('coin'), [[0, 0], [0.0125, 0], [0.0125, 0.002], [0.0105, 0.0026], [0, 0.003]], facing(q.p, q.n, 1).multiply(TURN), skinAt(t, bm), { cols: 12 }); }
    const q = on(t, bm, FRONT, B + 0.0118); lathe(c.m('coin'), [[0, 0], [0.0215, 0], [0.0215, 0.0026], [0.018, 0.0036], [0.0165, 0.0022], [0.01, 0.0042], [0, 0.0046]], facing(q.p, q.n, 1).multiply(TURN), skinAt(t, bm), { cols: 18 });
    for (const s of [1, -1]) sweep(c.m('coin'), spread(0, 1, 6).map((f) => { const v = on(t, bm, FRONT + s * lerp(0.1, 0.34, f), B + 0.0145); return v.p.add(new Vector3(0, -0.006 * Math.sin(Math.PI * f), 0)); }), 0.0022, skinAt(t, bm), { cols: 5, caps: true });
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(c.t.legL.m('ankle', -0.1))],
});

const SEAL: BootSpec = { off: 0.0082, top: 0.3, topFn: (th) => 0.012 * near(th, FRONT, 1.0), sole: 0.0052, margin: 0.0006, toe: 'round', crisp: 0.5, throat: 0.03, fit: SHAFT + 0.002, shaftOff: (k) => SHAFT + 0.003 + 0.006 * (1 - k) * (1 - k) };
/** A hood lying on the back: a pouch between the shoulders and a thick rim round the neck, with a ruff of fur on it if there is a channel for one. */
export function restingHood(c: Ctx, channel: string, neck: Line, O: number, ruff?: string, size = 1): void {
  const t = c.t.torso, L = t.length, w = t.ring(t.m('shoulder')).r[0], pts: Vector3[] = [], skins: ReturnType<typeof skinAt>[] = [], N = 30, bald = c.ragged ? 6 + Math.floor(c.rand(5) * 16) : -9;
  t.surf(t.m('collar', -0.012), BACK, _p, _n);
  ball(c.m(channel), xf([0, _p.y - 0.004, _p.z - 0.044 * size], [0.5, 0, 0], [w * 0.86, 0.105 * size, 0.08 * size]), c.rigid('Chest'), { rows: 10, cols: 18, warp: (q) => { if (q.z > 0) q.z *= 0.5; q.y -= 0.3 * (1 - q.x * q.x); } });
  const rise = (th: number) => 0.013 + 0.015 * near(th, BACK, 1.8);
  c.loft(channel, t, { from: (th) => neck(th) - 0.036 / L, to: (th) => neck(th) + (0.012 + 0.014 * near(th, BACK, 1.6)) / L, steps: 6, cols: 40, lipEnd: 0.012, offset: (k, th) => O + rise(th) * Math.sqrt(Math.sin(Math.PI * Math.min(1, k * 1.1))) });
  if (!ruff) return;
  for (let i = 0; i < N; i++) { const th = FRONT + (i / N) * TAU, tt = neck(th) - (0.03 - 0.028 * near(th, BACK, 1.6)) / L; t.surf(tt, th, _p, _n); pts.push(_p.clone().addScaledVector(_n, O + rise(th) + 0.014)); skins.push(skinAt(t, tt)); }
  sweep(c.m(ruff), pts, (f) => (Math.abs(f * N - bald) < 2 ? 0.012 : 0.024 + 0.0045 * noise1(f * 41)), (_q, f) => skins[Math.round(f * N) % N], { closed: true, cols: 8 });
}

registerPart({
  id: 'furparka',
  slot: 'top',
  ...filed('medieval-machine americas steppe'),
  label: 'Skin parka',
  about: 'A coat of hides with the hair turned in, pulled on over the head so that no wind finds an opening, a deep hood lying on the back with a ruff of long fur that frost does not cling to, bands of pale skin let in at the hem and the arms, and fur at every edge: made by one pair of hands to the measure of one body.',
  walks: ['labourer', 'traveller', 'townsfolk', 'guard', 'learned', 'gentry', 'performer'],
  tags: ['outer', 'ease', 'skirted', 'sleeves', 'thicksleeves'],
  channels: { main: { label: 'Hide', color: '#8a6a48', kind: 'leather' }, band: { label: 'Bands of pale skin', color: '#e2d6bd', kind: 'leather' }, fur: { label: 'Fur', color: '#d9cdb4', kind: 'fur' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer, neck: Line = (th) => t.m('neckBase', 0.002 - 0.016 * near(th, FRONT, 0.5));
    const { fit, shape, waist } = longCoat(c, { length: c.torn ? 0.22 : 0.3, flare: 0.075, neck, O });
    // two bands round the hem and one across the breast, each between two seams
    for (const [a, b] of [[0.6, 0.68], [0.78, 0.86]] as const) skirt(c, 'band', { ...shape, range: [a, b], extra: 0.0014, lip: 0.001 });
    const y0 = t.m('chest', 0.055), y1 = t.m('chest', 0.085);
    band(c, 'band', t, y0, y1, O + 0.0006, 0.0014, { cols: 44 });
    if (!c.torn) skirt(c, 'fur', { ...shape, range: [0.95, 1.02], extra: 0.009, lip: 0.004 });
    bodyLines(c, 'ink', fit, waist + 0.03 / L, { front: 0 });
    skirtLines(c, 'ink', shape, [FRONT + 0.7, FRONT - 0.7, BACK + 0.6, BACK - 0.6], [0.05, 0.55]);
    // the hood thrown back, and the ruff all round the neck
    restingHood(c, 'main', neck, O, 'fur');
    // the arms: a band above the elbow, fur at the wrist
    const end = arm.m('wrist', -0.012), sl = fitted(c, O - 0.003, { tight: 0.003, slack: 0.007, folds: 0.004 });
    c.sides((side) => {
      const tube = c.tube('arm', side), m = arm.m('bicep', 0.02);
      c.loft('band', tube, { from: m - 0.014 / AL, to: m + 0.014 / AL, steps: 3, cols: 20, lipStart: 0.001, lipEnd: 0.001, offset: (_k, th, tt) => sl(th, tt) + 0.0016 });
      c.loft('fur', tube, { from: end - 0.03 / AL, to: end + 0.01 / AL, steps: 4, cols: 16, offset: (k, th) => sl(th, end) + (0.007 + 0.005 * noise1(th * 6)) * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
    });
  },
  covers: coatCovers,
});

registerPart({
  id: 'sealboots',
  slot: 'boots',
  ...filed('prehistoric medieval-modern americas steppe'),
  label: 'Sealskin boots',
  about: 'Boots of scraped sealskin to under the knee, the sole one soft piece crimped up all round the toe with the teeth, sewn so close that they do not leak, a pattern of light and dark skin round the shaft and a drawstring at the top: made new every winter, by the only person who can.',
  walks: ['traveller', 'labourer', 'townsfolk', 'guard', 'performer'],
  tags: ['tall'],
  channels: { main: { label: 'Sealskin', color: '#5d5a58', kind: 'leather' }, sole: { label: 'Sole', color: '#c9b28a', kind: 'leather' }, inlay: { label: 'Pale skin', color: '#eae2d0', kind: 'leather' }, fur: { label: 'Fur', color: '#e9e4d8', kind: 'fur' }, cord: { label: 'Ties', color: '#3a2a20', kind: 'leather' }, ink: { ...INK, label: 'Crimps' } },
  build(c) {
    c.sides((side, sgn) => {
      const sh = shoe(c, side, sgn, SEAL), tube = c.tube('leg', side), L = tube.length, top = sh.top;
      upper(sh, 'main');
      bootSole(sh, 'sole');
      welt(sh, 'sole', 0.0052);
      shaft(sh, 'main');
      const off = (tt: number) => { const k = clamp((tt - top) / (tube.m('ankle', -0.06) - top), 0, 1); return SHAFT + 0.003 + 0.006 * (1 - k) * (1 - k); };
      // the crimps round the toe
      for (let i = 0; i < 13; i++) { const f = i / 12, deg = lerp(8, 172, f), z = 0.118 + 0.034 * Math.sin(Math.PI * f); seam(sh, 'ink', (g) => [sh.fz(z + 0.006 * g), (deg + (90 - deg) * 0.12 * g) * DEG], 0.0004, 0.0013, 4); }
      // two bands of pale skin, steps cut into one of them
      const rows: [number, number][] = [[0.055, 0.085], [0.13, 0.145]];
      for (const [a, b] of rows) c.loft('inlay', tube, { from: top + a / L, to: top + b / L, rows: 3, cols: 30, tear: false, offset: (_k, _th, tt) => off(tt) + 0.0012 });
      if (!c.torn) for (let i = 0; i < 12; i++) { if (c.ragged && c.rand(i) < 0.25) continue; const a = (i / 12) * TAU; c.loft('main', tube, { from: top + 0.063 / L, to: top + 0.077 / L, theta: [a - 0.12, a + 0.12], rows: 2, cols: 4, tear: false, offset: (_k, _th, tt) => off(tt) + 0.0022 }); }
      strokes(c, 'ink', tube, (_th, tt) => off(tt) + 0.0006, [[top + 0.15 / L, tube.m('ankle', -0.07), 90 * DEG, 90 * DEG], [top + 0.01 / L, tube.m('ankle', -0.07), BACK, BACK]], { taper: false, width: 0.0014 });
      // fur turned out at the top, the drawstring under it, and a thong round the ankle
      c.loft('fur', tube, { from: (th) => top - (0.012 + 0.012 * near(th, FRONT, 1.0)) / L, to: top + 0.026 / L, rows: 5, cols: 30, tear: false, lipStart: 0.006, offset: (k, th) => off(top) - 0.002 + 0.009 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) + 0.002 * noise1(th * 9 + k * 3) });
      piping(c, 'cord', tube, (f) => [top + 0.037 / L, f * TAU], (_th, tt) => off(tt) + 0.0014, 0.0034, 26, 5);
      if (!(c.torn && sgn > 0)) { const q = on(tube, top + 0.037 / L, sgn > 0 ? 0.5 : Math.PI - 0.5, off(top) + 0.005), s = skinAt(tube, top + 0.04 / L); ball(c.m('cord'), facing(q.p, q.n, 0.0055), s, { rows: 4, cols: 7 }); for (const e of [1, -1]) sweep(c.m('cord'), [q.p, q.p.clone().add(new Vector3(e * 0.004, -0.024, 0)).addScaledVector(q.n, 0.004), q.p.clone().add(new Vector3(e * 0.009, -0.05, 0)).addScaledVector(q.n, 0.002)], 0.0024, s, { cols: 5, caps: true }); }
      for (const h of [0.026, 0.04]) shaftSeam(sh, 'cord', (f) => [h + 0.006 * Math.sin(f * TAU + (sgn > 0 ? 0 : Math.PI)), f * TAU], 0.002, 0.0034, 26);
      bootCollar(sh, 'main', 0.002, 0.0002, 24);
    });
  },
  covers: (c) => bootCovers(c, SEAL),
});

registerPart({
  id: 'slitgoggles',
  slot: 'glasses',
  ...filed('prehistoric medieval-modern americas steppe'),
  label: 'Snow goggles with a slit',
  about: 'A strip of bone or driftwood hollowed to the bridge of the nose, soot rubbed inside it, one narrow slit for both eyes and a thong round the head: it shuts out the glare off the ice, which blinds a man in a day, and shows him all he needs of the horizon.',
  walks: ['traveller', 'labourer', 'guard', 'rogue'],
  channels: { main: { label: 'Bone', color: '#e2d6ba', kind: 'plastic' }, slit: { label: 'Slits', color: '#15120f' }, strap: { label: 'Thong', color: '#4a3322', kind: 'leather' }, ink: INK },
  build(c) {
    const hs = c.d.hs, head = c.t.head, hd = c.rigid('Head'), te = head.m('eyes'), W = 0.98;
    // a shell bent round the face, standing off the lashes and cut away over the nose
    const bow = (th: number) => { const x = (th - FRONT) / W; return 1 - x * x; }, hi = (th: number) => te + 0.052 + 0.03 * bow(th), lo = (th: number) => te - 0.045 - 0.045 * bow(th) + 0.075 * near(th, FRONT, 0.24);
    const off = (th: number, tt: number) => hs * (0.007 + 0.02 * Math.pow(Math.max(0, bow(th)), 0.6) - 0.05 * Math.pow(Math.abs(tt - te), 1.1)) * (0.35 + 0.65 * Math.sqrt(Math.max(0.02, bow(th))));
    c.loft('main', 'head', { from: lo, to: hi, theta: [FRONT - W, FRONT + W], rows: 14, cols: 44, lipStart: 0.007 * hs, lipEnd: 0.007 * hs, tear: false, offset: (_k, th, tt) => off(th, tt) });
    for (const s of [1, -1]) piping(c, 'slit', 'head', (f) => [te + 0.004 * Math.sin(Math.PI * f), FRONT + s * lerp(0.13, 0.72, f)], (th, tt) => off(th, tt) + 0.0004 * hs, (f) => 0.0042 * hs * Math.pow(Math.max(0.02, Math.sin(Math.PI * clamp(f, 0.02, 0.98))), 0.35), 18, 5);
    if (!c.ragged) for (const s of [1, -1]) for (const [x, r] of [[0.32, 0.0022], [0.46, 0.003], [0.6, 0.0022]]) { const p = onHead(c, te + 0.05, FRONT + s * x, 0), q = p.p.addScaledVector(p.n, off(FRONT + s * x, te + 0.05) + 0.0004); ball(c.m('ink'), facing(q, p.n, [r * hs, r * hs, 0.0006]), hd, { rows: 3, cols: 7 }); }
    if (c.torn) strokes(c, 'ink', 'head', (th, tt) => off(th, tt) + 0.0006, [[te + 0.012, te + 0.06, FRONT + 0.36, FRONT + 0.42]], { width: 0.0018 });
    // the thong, over the hair and round behind
    const far = (th: number) => FRONT + th, half = 0.012;
    c.loft('strap', 'head', { from: () => te + 0.03 - half, to: () => te + 0.03 + half, theta: [far(W - 0.07), far(TAU - W + 0.07)], rows: 2, cols: 44, tear: false, offset: (_k, th, tt) => Math.max(hairOffsetAt(c, tt, th), 0) + 0.0032 + 0.008 * hs * Math.max(near(th, 0.1, 0.3), near(th, Math.PI - 0.1, 0.3)) });
  },
});

registerPart({
  id: 'leathershorts',
  slot: 'bottom',
  ...filed('sail-modern europe'),
  label: 'Leather shorts with a flap',
  about: 'Shorts of soft dark buckskin to above the knee, a broad flap buttoned up in front with stags\' horn, leaves stitched on it and down both seams in green, laced at the hem: handed down until they stand up by themselves.',
  walks: ['labourer', 'townsfolk', 'performer', 'traveller'],
  tags: ['trousers', 'short'],
  channels: { main: { label: 'Buckskin', color: '#4c3a28', kind: 'leather' }, stitch: { label: 'Needlework', color: '#7f9a4a' }, horn: { label: 'Horn buttons', color: '#e2d3b0', kind: 'plastic' }, ink: INK },
  build(c) {
    const B = LAYER.bottom + 0.0012, leg = c.t.legL, L = leg.length, t = c.t.torso, top = seat(c, 'main', B), end = leg.m('knee', -0.075), off = (_k: number, th: number, tt: number) => B + 0.012 * Math.pow(clamp(tt / end, 0, 1), 1.6) + 0.002 * Math.sin(th * 3 + 1);
    trouserLegs(c, 'main', end, off, 0.007, 30);
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side), o = sgn > 0 ? 0 : Math.PI;
      // the side seam: a stem with leaves, a slit laced at the hem
      piping(c, 'stitch', tube, (f) => [lerp(leg.m('hip', 0.03), end - 0.06 / L, f), o], (th, tt) => off(0, th, tt) + 0.0004, 0.0021, 16, 4);
      for (let i = 0; i < 6; i++) { if (c.ragged && c.rand(i + (sgn > 0 ? 0 : 10)) < 0.35) continue; const y = lerp(leg.m('hip', 0.05), end - 0.075 / L, i / 5), a = o + (i % 2 ? 0.13 : -0.13), q = on(tube, y, a, off(0, a, y) + 0.0006), n = q.n; ball(c.m('stitch'), facing(q.p, n, [0.0058, 0.0125, 0.0014]), skinAt(tube, y), { rows: 3, cols: 7 }); }
      strokes(c, 'ink', tube, (th, tt) => off(0, th, tt) + 0.0008, [[end - 0.05 / L, end - 0.004 / L, o, o]], { taper: false, width: 0.0028 });
      if (!c.torn) { const q = on(tube, end - 0.018 / L, o, off(0, o, end) + 0.004), s = skinAt(tube, end), x = new Vector3().crossVectors(Y, q.n).normalize(); ball(c.m('stitch'), facing(q.p, q.n, 0.0052), s, { rows: 4, cols: 7 }); for (const e of [1, -1]) sweep(c.m('stitch'), [q.p, q.p.clone().addScaledVector(x, e * 0.012).add(new Vector3(0, -0.018, 0)), q.p.clone().addScaledVector(x, e * 0.016).add(new Vector3(0, -0.044, 0))], 0.0023, s, { cols: 5, caps: true }); }
      strokes(c, 'ink', tube, (th, tt) => off(0, th, tt) + 0.0004, [[end - 0.012 / L, end - 0.012 / L, 0, TAU]], { taper: false, width: 0.0014, n: 24 });
      legLines(c, 'ink', tube, sgn, (th, tt) => off(0, th, tt), end, { seam: false });
    });
    band(c, 'main', t, top - 0.036, top + 0.002, B, 0.0034);
    // the flap, its two buttons at the corners and leaves on it
    const y0 = top - 0.15, W = 0.52, half = (tt: number) => lerp(W * 0.86, W, smoothstep(y0, top - 0.02, tt));
    c.loft('main', t, { from: y0, to: top - 0.006, theta: [-1, 1], rows: 9, cols: 14, tear: false, lipStart: 0.002, lipEnd: 0.002, offset: () => B, warp: (p, _k, u, tt) => { p.copy(on(t, tt, FRONT + (u as number) * half(tt), B + 0.0062).p); } });
    piping(c, 'stitch', t, (f) => { const u = f < 0.25 ? -1 : f > 0.75 ? 1 : lerp(-1, 1, (f - 0.25) * 2), tt = f < 0.25 ? lerp(top - 0.012, y0 + 0.008, f * 4) : f > 0.75 ? lerp(y0 + 0.008, top - 0.012, (f - 0.75) * 4) : y0 + 0.008; return [tt, FRONT + u * half(tt) * 0.92]; }, B + 0.0066, 0.0019, 32, 4);
    for (const s of [1, -1]) {
      if (c.torn && s < 0) continue;
      const q = on(t, top - 0.024, FRONT + s * W * 0.84, B + 0.0082); ball(c.m('horn'), facing(q.p, q.n, [0.0092, 0.0092, 0.0044]), skinAt(t, top), { rows: 4, cols: 10 });
      if (c.ragged) continue;
      for (let i = 0; i < 4; i++) { const a = lerp(0.5, 2.5, i / 3), v = on(t, top - 0.082 + (0.02 * Math.sin(a)) / 1, FRONT + s * (0.13 + 0.09 * Math.cos(a) + 0.05), B + 0.0068); ball(c.m('stitch'), facing(v.p, v.n, [0.0066, 0.0098, 0.0014]), skinAt(t, top - 0.08), { rows: 3, cols: 7 }); }
    }
    for (const s of [1, -1]) strokes(c, 'ink', t, B + 0.0005, [[top - 0.045, top - 0.12, FRONT + s * 0.85, FRONT + s * 1.1]], { taper: false, width: 0.0018 });
    strokes(c, 'ink', t, B + 0.0005, [[top - 0.05, top * 0.35, BACK, BACK]], { taper: false, width: 0.0017 });
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(c.t.legL.m('knee', -0.095))],
});

registerPart({
  id: 'chestbraces',
  slot: 'harness',
  ...filed('sail-modern europe'),
  label: 'Braces with a bar across',
  about: 'Two broad braces of leather or loden over the shoulders, joined across the breast by a bar with a stag, a flower or a heart worked on it, buttoned to the shorts before and crossed behind: they hold up nothing that needs holding.',
  walks: ['labourer', 'townsfolk', 'performer', 'traveller'],
  channels: { main: { label: 'Leather', color: '#4c3a28', kind: 'leather' }, edge: { label: 'Edges', color: '#7f9a4a' }, badge: { label: 'Badge', color: '#e2d3b0', kind: 'plastic' } },
  build(c) {
    const d = c.d, t = c.t.torso, L = t.length, gap = topGap(c) + 0.0032, yW = d.hipY + 0.092 - d.shoulderY, skin = torsoSkin(c);
    const keys = [[-86, yW], [-85, -0.27], [-78, -0.11], [-64, -0.045], [-50, 0.004], [-24, 0.046], [22, 0.05], [52, 0.004], [60, -0.09], [63, -0.24], [64, yW]];
    for (const sgn of [1, -1]) {
      if (c.torn && sgn < 0) continue;
      const pts = overShoulder(c, sgn, keys, gap), up = (i: number) => new Vector3().crossVectors(pts[Math.min(pts.length - 1, i + 1)].p.clone().sub(pts[Math.max(0, i - 1)].p), pts[i].n).normalize();
      // (drawn as three cords side by side: the strap and its two edges)
      ribbon(c.m('main'), pts, 0.0165, 0.0034, skin);
      for (const e of [1, -1]) sweep(c.m('edge'), pts.map((q, i) => q.p.clone().addScaledVector(up(i), e * 0.0148).addScaledVector(q.n, 0.0028)), 0.0019, (p) => skin(p), { cols: 4 });
      for (const q of [pts[0], pts[pts.length - 1]]) ball(c.m('badge'), facing(q.p.clone().addScaledVector(q.n, 0.0045).add(new Vector3(0, 0.012, 0)), q.n, [0.0085, 0.0085, 0.004]), skin(q.p), { rows: 4, cols: 9 });
    }
    if (c.torn) return;
    // the bar, and what is on it
    const y = t.m('chest', -0.035), W = 0.52, bar = (e: number) => (th: number) => y + (e * (0.021 + 0.007 * near(th, FRONT, 0.4))) / L;
    const ease = torsoEase(c), off = (th: number, tt: number) => gap + 0.002 + ease(th, tt);
    c.loft('main', t, { from: bar(-1), to: bar(1), theta: [FRONT - W, FRONT + W], rows: 5, cols: 18, tear: false, lipStart: 0.002, lipEnd: 0.002, offset: (_k, th, tt) => off(th, tt) });
    for (const e of [1, -1]) piping(c, 'edge', t, (f) => { const th = FRONT + lerp(-W, W, f); return [bar(e * 0.88)(th), th]; }, (th, tt) => off(th, tt) + 0.0006, 0.0019, 18, 4);
    if (c.ragged) return;
    const q = on(t, y, FRONT, off(FRONT, y) + 0.0012), s = skin(q.p);
    lathe(c.m('badge'), [[0, 0], [0.0165, 0], [0.0165, 0.0018], [0.014, 0.0028], [0, 0.003]], facing(q.p, q.n, 1).multiply(TURN), s, { cols: 18 });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; ball(c.m('edge'), facing(q.p.clone().add(new Vector3(Math.cos(a) * 0.0082, Math.sin(a) * 0.0082, 0.0034)), q.n, [0.0044, 0.0044, 0.0016]), s, { rows: 3, cols: 7 }); }
    for (const e of [1, -1]) for (const x of [0.24, 0.36]) { const v = on(t, y, FRONT + e * x, off(FRONT, y) + 0.0014); ball(c.m('edge'), facing(v.p, v.n, [0.0062, 0.0092, 0.0015]), skin(v.p), { rows: 3, cols: 7 }); }
  },
});

registerPart({
  id: 'flatbonnet',
  slot: 'hat',
  ...filed('renaissance-modern europe'),
  label: 'Flat wool bonnet',
  about: 'A flat round bonnet knitted in one piece and felted, pulled over to one side, a band of chequers round the brow, a red bobble on top and a feather held by a badge: what goes with the kilt, over the hill or up the high street behind a drum.',
  walks: ['labourer', 'guard', 'traveller', 'townsfolk', 'performer'],
  channels: { main: { label: 'Wool', color: '#27345a', kind: 'knit' }, band: { label: 'Band', color: '#f0eadb', kind: 'knit' }, dice: { label: 'Chequers', color: '#a5282a', kind: 'knit' }, bobble: { label: 'Bobble', color: '#b8342a', kind: 'fur' }, badge: { label: 'Badge', color: '#c9ccd0', kind: 'metal' }, feather: { label: 'Feather', color: '#4a3b2e', kind: 'fur' } },
  hat: { hair: 'tuck' },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), GAP = gapOf(c, lineOf(c)), m = bandFrame(c, lineOf(c), GAP, { tilt: -5, roll: 5 });
    // pulled over to the wearer's right
    const flop = (p: Vector3, a: number) => { const k = smoothstep(0.03, 0.075, p.y), r = Math.hypot(p.x, p.z); p.x -= 0.2 * k; p.y += 0.03 * k * (Math.cos(a) * r) * 0.9 - (c.ragged ? 0.01 * k * Math.sin(a * 3) : 0); if (c.torn) p.y -= 0.014 * k * near(a, 2.6, 1.0); };
    lathe(c.m('main'), [[1.02, 0.03], [1.22, 0.046], [1.36, 0.062], [1.34, 0.074], [1.1, 0.086], [0.6, 0.095], [0, 0.097]], m, hd, { cols: 38, warp: flop });
    lathe(c.m('band'), [[1.02, -0.002], [1.045, 0.001], [1.05, 0.032], [1.03, 0.037]], m, hd, { cols: 38 });
    const n = 20; for (let i = 0; i < n; i++) for (const r of [0, 1]) { if (c.ragged && c.rand(i + r * 30) < 0.2) continue; const a = ((i + r * 0.5) / n) * TAU, w = (TAU / n) * 0.25; lathe(c.m('dice'), [[1.052, 0.004 + r * 0.014], [1.055, 0.017 + r * 0.014]], m, hd, { arc: [a - w, a + w], cols: 2 }); }
    const at = (x: number, y: number, z: number) => { const p = new Vector3(x, y, z); flop(p, Math.atan2(z, x)); return p.applyMatrix4(m); };
    if (!c.torn) ball(c.m('bobble'), facing(at(0.001, 0.102, 0), Y, 0.0165 * hs), hd, { rows: 7, cols: 11, warp: (p) => void p.multiplyScalar(1 + 0.08 * Math.sin(p.x * 11) * Math.sin(p.y * 9 + p.z * 7)) });
    // the badge over the left brow, the feather behind it, two ribbons at the nape
    const a = FRONT - 0.72, p = new Vector3(Math.cos(a) * 1.075, 0.022, Math.sin(a) * 1.075).applyMatrix4(m), out = new Vector3(Math.cos(a), 0.05, Math.sin(a)).normalize();
    if (!c.ragged) { sweep(c.m('feather'), [p, p.clone().add(new Vector3(0.012, 0.045, -0.006).multiplyScalar(hs)), p.clone().add(new Vector3(0.026, 0.098, -0.026).multiplyScalar(hs)), p.clone().add(new Vector3(0.03, 0.14, -0.052).multiplyScalar(hs))], (f): [number, number] => [(0.004 + 0.0115 * Math.pow(Math.sin(Math.PI * Math.min(1, f * 0.85 + 0.12)), 0.6)) * hs, 0.0024 * hs], hd, { cols: 7, caps: true, up: Z }); }
    lathe(c.m('badge'), [[0.012 * hs, 0], [0.0165 * hs, 0.002 * hs], [0.0165 * hs, 0.004 * hs], [0.0115 * hs, 0.005 * hs], [0.0105 * hs, 0.002 * hs]], facing(p, out, 1).multiply(TURN), hd, { cols: 16 }); ball(c.m('badge'), facing(p.clone().addScaledVector(out, 0.002 * hs), out, [0.0072 * hs, 0.0072 * hs, 0.0034 * hs]), hd, { rows: 4, cols: 9 });
    for (const s of c.torn ? [1] : [1, -1]) { const b = new Vector3(s * 0.12, 0.004, -1.05).applyMatrix4(m); sweep(c.m('main'), [b, b.clone().add(new Vector3(s * 0.006, -0.035, -0.012).multiplyScalar(hs)), b.clone().add(new Vector3(s * 0.014, -0.082, -0.006).multiplyScalar(hs))], (): [number, number] => [0.0078 * hs, 0.0014 * hs], hd, { cols: 5, caps: true, up: new Vector3(1, 0, 0) }); }
  },
});

registerPart({
  id: 'fishersmock',
  slot: 'top',
  ...filed('steam-modern europe'),
  label: 'Fisherman\'s smock',
  about: 'A square smock of canvas dyed with bark, the same before as behind so that it can go on in the dark, a wide neck, sleeves cut off short of the wrist where a wet cuff would chafe, and two deep pockets that smell of what was in them.',
  walks: ['labourer', 'traveller', 'townsfolk'],
  tags: ['ease', 'sleeves', 'outer'],
  channels: { main: { label: 'Canvas', color: '#a2492f' }, pocket: { label: 'Pockets', color: '#9a432b' }, ink: { ...INK, label: 'Stitching' } },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer - 0.002, ease = torsoEase(c, 0.55), hem = t.m('hips', -0.03), fit: Fit = (th, tt) => O + ease(th, tt) + 0.008 * smoothstep(t.m('chest'), hem, tt), neck: Line = (th) => t.m('neckBase', -0.012 - 0.016 * near(th, FRONT, 1.3) - 0.01 * near(th, 0, 0.9) - 0.01 * near(th, Math.PI, 0.9));
    c.loft('main', t, { from: (th) => hem + (0.016 * near(th, 0, 0.4) + 0.016 * near(th, Math.PI, 0.4)) / L, to: neck, offset: (_k, th, tt) => fit(th, tt), lipStart: 0.007, lipEnd: 0.005, rows: 34, cols: 44 });
    const st = { taper: false, width: 0.0014 };
    for (const e of [0.012, 0.02]) piping(c, 'ink', t, (f) => [neck(f * TAU) - e / L, f * TAU], (th, tt) => fit(th, tt) + 0.0003, 0.0009, 48, 3);
    strokes(c, 'ink', t, (th, tt) => fit(th, tt) + 0.0004, [[hem + 0.026 / L, hem + 0.026 / L, 0.3, Math.PI - 0.3], [hem + 0.026 / L, hem + 0.026 / L, Math.PI + 0.3, TAU - 0.3]], st);
    strokes(c, 'ink', t, (th, tt) => fit(th, tt) + 0.0004, [[hem, hem + 0.07 / L, 0, 0], [hem, hem + 0.07 / L, Math.PI, Math.PI]], { taper: false, width: 0.0026 });
    // two deep patch pockets, a strap of canvas between the neck and each shoulder
    for (const s of [1, -1]) {
      const mid = FRONT + s * 0.56, a = t.m('waist', -0.13), b = t.m('waist', 0.01), drop = c.torn && s > 0 ? 0.35 : 0;
      c.loft('pocket', t, { from: a, to: (th) => b - drop * 0.12 * smoothstep(mid - 0.4, mid + 0.4, th), theta: [mid - 0.42, mid + 0.42], rows: 8, cols: 12, tear: false, lipEnd: 0.004, lipStart: 0.002, offset: (k, th, tt) => fit(th, tt) + 0.0022 + 0.004 * k * k });
      piping(c, 'ink', t, (f) => { const u = f < 0.33 ? -1 : f > 0.67 ? 1 : lerp(-1, 1, (f - 0.33) / 0.34), tt = f < 0.33 ? lerp(b - 0.004 / L, a + 0.007 / L, f / 0.33) : f > 0.67 ? lerp(a + 0.007 / L, b - 0.004 / L, (f - 0.67) / 0.33) : a + 0.007 / L; return [tt, mid + u * 0.375]; }, (th, tt) => fit(th, tt) + 0.0032 + 0.004 * Math.pow((tt - a) / (b - a), 2), 0.0009, 30, 3);
    }
    bodyLines(c, 'ink', fit, hem + 0.05 / L, { front: 0 });
    const end = arm.m('wrist', -0.075), sl = fitted(c, O - 0.002, { tight: 0.006, slack: 0.011 }), wide: Fit = (th, tt) => sl(th, tt) + 0.008 * smoothstep(arm.m('elbow'), end, tt);
    fittedSleeves(c, 'main', end, wide, { ink: 'ink', lip: 0.006, neck });
    c.sides((side, sgn) => { const tube = c.tube('arm', side); strokes(c, 'ink', tube, (th, tt) => wide(th, tt) + 0.0004, [[end - 0.022 / AL, end - 0.022 / AL, 0, TAU]], st); if (c.ragged && sgn < 0) patch(c, 'pocket', tube, arm.m('elbow', -0.03), arm.m('elbow', 0.035), 20 * DEG, 100 * DEG, (_k, th, tt) => wide(th, tt) + 0.0008, 0.002, 8); });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', -0.01), c.t.torso.m('collar', -0.045)), ...armCover(c.t.armL.m('wrist', -0.09))],
});

registerPart({
  id: 'cartridgecoat',
  slot: 'top',
  ...filed('sail-machine steppe europe mideast'),
  label: 'Coat with cartridge loops',
  about: 'A long close coat of fine wool, nipped in at the waist and flaring to the shin for the saddle, cut open on the breast over a shirt with a standing collar, and on each side of the opening a row of little tubes that each once held powder for one shot: now they are silver, and empty, and nobody would be seen without them.',
  walks: ['guard', 'gentry', 'performer', 'traveller', 'rogue'],
  tags: ['outer', 'skirted', 'thicksleeves', 'longsleeve'],
  channels: { main: { label: 'Wool', color: '#2a2a30', kind: 'felt' }, shirt: { label: 'Shirt', color: '#a5282a' }, tube: { label: 'Cartridges', color: '#d6d2c4', kind: 'metal' }, belt: { label: 'Belt', color: '#1c1714', kind: 'leather' }, trim: { label: 'Braid', color: '#b9b4a6', kind: 'metal' }, ink: INK },
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.outer, waist = t.m('waist', -0.03);
    // the opening: a wedge from the collar down to the waist
    const open = (tt: number) => lerp(0.05, 0.62, Math.pow(clamp((tt - waist - 0.05 / L) / (t.m('neckBase', -0.01) - waist), 0, 1), 1.25)), neck: Line = (th) => { const a = Math.abs(((th - FRONT + Math.PI * 3) % TAU) - Math.PI), topT = t.m('neckBase', -0.012); if (a >= 0.6) return topT; let lo = waist + 0.05 / L, hi = topT; for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (open(m) < a) lo = m; else hi = m; } return lo; };
    c.loft('shirt', t, { from: waist, to: t.m('neckBase', 0.0), theta: [FRONT - 0.85, FRONT + 0.85], rows: 16, cols: 18, tear: false, offset: () => LAYER.top - 0.001 });
    c.loft('shirt', t, { from: t.m('neckBase', -0.02), to: t.m('neckBase', 0.034), rows: 5, cols: 40, tear: false, lipEnd: 0.003, offset: (k) => lerp(LAYER.top, 0.0078, smoothstep(0.2, 0.7, k)) });
    strokes(c, 'ink', t, LAYER.top - 0.0004, [[waist + 0.08 / L, t.m('neckBase', 0.0), FRONT, FRONT]], { taper: false, width: 0.0018 });
    for (let i = 0; i < 4; i++) { const tt = lerp(waist + 0.1 / L, t.m('neckBase', -0.018), i / 3), q = on(t, tt, FRONT, LAYER.top + 0.001); if (!(c.ragged && i === 1)) ball(c.m('trim'), facing(q.p, q.n, [0.0048, 0.0048, 0.0034]), skinAt(t, tt), { rows: 3, cols: 7 }); }
    underBriefs(c, 'main');
    bodice(c, 'main', waist, neck, O, undefined, 44, 150);
    const shape: SkirtOpts = { top: t.sOf(waist), hem: c.d.hipY - (c.torn ? 0.36 : 0.58), offset: O, flare: 0.24, pleats: 4, pleatDepth: 0.012, cols: 48, ...HIP_LENGTH, bloom: 0.005 }, sl = fitted(c, O - 0.003, { tight: 0.003, slack: 0.007, folds: 0.004 });
    skirt(c, 'main', shape);
    fittedSleeves(c, 'main', arm.m('wrist', -0.012), sl, { ink: 'ink', neck });
    piping(c, 'trim', t, (f) => { const a = lerp(-1, 1, f), tt = lerp(waist + 0.05 / L, t.m('neckBase', -0.012), Math.min(1, Math.abs(a) * 1.0)); return [tt, FRONT + Math.sign(a || 1) * open(tt)]; }, O + 0.0014, 0.0042, 48, 6);
    skirtLines(c, 'ink', shape, [FRONT, BACK - 0.35, BACK + 0.35, 0.3, Math.PI - 0.3], [0.02, 0.96]);
    // eight tubes a side, in a slanting pocket of loops
    for (const s of [1, -1]) {
      const y0 = t.m('chest', -0.045), y1 = t.m('chest', 0.012), tilt = 0.02 / L, a0 = 0.46, a1 = 1.02, lift = (u: number) => tilt * u;
      c.loft('main', t, { from: (th) => y0 + lift((Math.abs(th - FRONT) - a0) / (a1 - a0)) + 0.006 / L, to: (th) => y0 + lift((Math.abs(th - FRONT) - a0) / (a1 - a0)) + 0.034 / L, theta: s > 0 ? [FRONT + a0 - 0.05, FRONT + a1 + 0.05] : [FRONT - a1 - 0.05, FRONT - a0 + 0.05], rows: 3, cols: 26, tear: false, lipStart: 0.002, lipEnd: 0.002, offset: (_k, th) => O + 0.0024 + 0.004 * Math.pow(Math.abs(Math.sin(((Math.abs(th - FRONT) - a0) / (a1 - a0)) * Math.PI * 7 + Math.PI / 2)), 0.7) });
      for (let i = 0; i < 8; i++) { if (c.rand(i + (s > 0 ? 0 : 20)) < (c.torn ? 0.5 : c.ragged ? 0.25 : 0)) continue; const u = i / 7, a = FRONT + s * lerp(a0, a1, u), p0 = on(t, y0 + lift(u), a, O + 0.0035), p1 = on(t, y1 + lift(u), a, O + 0.0035), sk = skinAt(t, y0); sweep(c.m('tube'), [p0.p, p0.p.clone().lerp(p1.p, 0.5), p1.p], 0.0052, sk, { cols: 8, caps: true }); ball(c.m('trim'), facing(p1.p.clone().add(new Vector3(0, 0.0035, 0)), Y, [0.0046, 0.0046, 0.0046]), sk, { rows: 4, cols: 7 }); }
    }
    // a narrow belt hung with silver tongues
    band(c, 'belt', t, waist - 0.004 / L, waist + 0.02 / L, O + 0.001, 0.0032);
    const wm = waist + 0.008 / L; { const q = on(t, wm, FRONT, O + 0.0052); ball(c.m('tube'), facing(q.p, q.n, [0.0185, 0.0125, 0.0036]), skinAt(t, wm), { rows: 4, cols: 12 }); }
    for (const a of [FRONT - 0.5, FRONT - 0.72, FRONT + 0.5, FRONT + 0.72]) { if (c.ragged && a > FRONT + 0.6) continue; const q = on(t, wm, a, O + 0.0062), s = skinAt(t, wm); sweep(c.m('belt'), [q.p, q.p.clone().add(new Vector3(0, -0.05, 0)).addScaledVector(q.n, 0.007), q.p.clone().add(new Vector3(0, -0.085, 0)).addScaledVector(q.n, 0.0105)], (): [number, number] => [0.0062, 0.0014], s, { cols: 5, caps: true, up: new Vector3().crossVectors(Y, q.n).normalize() }); ball(c.m('tube'), facing(q.p.clone().add(new Vector3(0, -0.088, 0)).addScaledVector(q.n, 0.011), q.n, [0.0075, 0.013, 0.0026]), s, { rows: 4, cols: 8 }); }
    bodyLines(c, 'ink', () => O, waist + 0.02 / L, { front: 0 });
    // the sleeves run long and are turned back
    c.sides((side) => { const tube = c.tube('arm', side), w = arm.m('wrist', -0.012); c.loft('shirt', tube, { from: w - 0.075 / AL, to: w + 0.004 / AL, rows: 5, cols: 24, tear: false, lipStart: 0.004, offset: (k, th) => sl(th, w) + 0.0016 + 0.007 * (1 - k) }); piping(c, 'trim', tube, (f) => [w - 0.073 / AL, f * TAU], (th) => sl(th, w) + 0.0095, 0.0024, 24, 5); });
  },
  covers: coatCovers,
});

registerPart({
  id: 'tallfurcap',
  slot: 'hat',
  ...filed('medieval-machine steppe europe mideast'),
  label: 'Tall fur cap',
  about: 'A high round cap of curled lambskin, a little wider above than below, a crown of cloth with a cross of braid let into the top: never taken off to anybody, given away to nobody, and knocked off a head only once.',
  walks: ['guard', 'traveller', 'gentry', 'performer', 'rogue', 'labourer'],
  channels: { main: { label: 'Lambskin', color: '#1f1c1c', kind: 'fur' }, top: { label: 'Cloth top', color: '#a5282a' }, trim: { label: 'Braid', color: '#d3a83f', kind: 'metal' } },
  hat: { hair: 'tuck' },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), GAP = gapOf(c, lineOf(c)), m = bandFrame(c, lineOf(c), GAP, { tilt: -6, roll: c.ragged ? 6 : 0 }), H = 0.15;
    const lean = (p: Vector3) => { const k = clamp(p.y / H, 0, 1); p.z -= 0.09 * k; if (c.torn) { p.x += 0.2 * k * k; p.y -= 0.03 * k * near(Math.atan2(p.z, p.x), 0.4, 1.2); } }, curl = (a: number, y: number) => 0.02 * Math.sin(a * 13 + y * 90) * Math.sin(y * 150 + a * 5);
    lathe(c.m('main'), [[1.0, -0.006], [1.09, -0.002], [1.13, 0.02], [1.15, 0.06], [1.19, 0.105], [1.21, 0.135], [1.16, H], [1.04, H - 0.002]], m, hd, { cols: 60, warp: (p, a) => { const r = 1 + curl(a, p.y); p.x *= r; p.z *= r; lean(p); } });
    lathe(c.m('top'), [[1.05, H - 0.004], [0.7, H + 0.004], [0.3, H + 0.007], [0, H + 0.007]], m, hd, { cols: 34, warp: lean });
    // the curls, big enough to see
    for (let r = 0; r < 4; r++) for (let i = 0; i < 15; i++) { if (c.ragged && c.rand(r * 15 + i) < 0.12) continue; const a = ((i + (r % 2) * 0.5) / 15) * TAU, y = 0.018 + r * 0.035, R = lerp(1.13, 1.2, r / 3), p = new Vector3(Math.cos(a) * R, y, Math.sin(a) * R); lean(p); p.applyMatrix4(m); ball(c.m('main'), facing(p, new Vector3(Math.cos(a), 0, Math.sin(a)), [0.0135 * hs, 0.0125 * hs, 0.0068 * hs]), hd, { rows: 4, cols: 8 }); }
    for (const a of [0.78, 0.78 + Math.PI / 2]) sweep(c.m('trim'), spread(-0.98, 0.98, 9).map((x) => { const p = new Vector3(Math.cos(a) * x, H + 0.0085 - 0.0105 * x * x, Math.sin(a) * x); lean(p); return p.applyMatrix4(m); }), 0.0026 * hs, hd, { cols: 5 });
  },
});

export const HOMELAND_PRESETS: Record<string, FlexoidConfig> = {
  // one can tell the time by them on the bridge
  Clogwalker: {
    features: 'round', build: 'average', age: 'adult',
    body: { height: 1.68 },
    colors: { skin: '#e2b893', hair: '#17130f', eyes: '#33261c', mouth: '#a5655a' },
    face: { mouth: 'neutral' },
    parts: { hair: 'bun', top: { id: 'kimono', colors: { main: '#4a5a4a' } }, bottom: 'briefs', boots: 'highclogs', cape: 'leafcloak', hat: 'kasa' },
  },
  // passed second in the province, and mentions the province
  Hatscholar: {
    features: 'long', build: 'slight', age: 'adult',
    body: { height: 1.72 },
    colors: { skin: '#e6c09c', hair: '#14110f', eyes: '#2e231b', mouth: '#a0665a' },
    face: { mouth: 'neutral' },
    parts: { hair: 'bun', beard: 'goatee', hat: 'horsehairhat', top: { id: 'changshan', colors: { main: '#e9e6dc', trim: '#c9c4b4', buttons: '#8a8a84' } }, bottom: { id: 'salwar', colors: { main: '#efece2', band: '#cfc9b8' } }, boots: 'clothshoes' },
  },
  // floats over a court full of puddles
  Belllady: {
    features: 'heart', build: 'slight', age: 'adult', frame: 'feminine',
    body: { height: 1.62 },
    colors: { skin: '#eccaa8', hair: '#14110f', eyes: '#2e231b', mouth: '#b85a5a' },
    face: { brows: 'thin', mouth: 'smile' },
    parts: { hair: 'chignon', top: 'bellgown', bottom: 'briefs', boots: 'clothshoes' },
  },
  // is under there somewhere
  Winterfarmer: {
    features: 'broad', build: 'average', age: 'adult',
    body: { height: 1.66 },
    colors: { skin: '#d3a077', hair: '#1a1512', eyes: '#33261c', mouth: '#965c4e' },
    face: { mouth: 'smile' },
    parts: { hair: 'short', hat: 'ushanka', top: 'cottoncoat', bottom: { id: 'trousers', colors: { main: '#38404a' } }, boots: 'feltboots', gloves: { id: 'mittens', colors: { main: '#6a5a48' } } },
  },
  // has not moved since the hour of the rat
  Gatewarden: {
    features: 'square', build: 'athletic', age: 'adult',
    body: { height: 1.8 },
    colors: { skin: '#dcae86', hair: '#15110f', eyes: '#2e231b', mouth: '#94594c' },
    face: { brows: 'thick', mouth: 'neutral' },
    parts: { hair: 'bun', beard: 'goatee', hat: 'plumehelm', top: 'rivetcoat', bottom: 'trousers', boots: 'feltboots', hip: 'scabbard' },
  },
  // the ground knows when this one is dancing
  Tailkilt: {
    features: 'even', build: 'athletic', age: 'adult',
    body: { height: 1.83 },
    colors: { skin: '#5d3a26', hair: '#0f0c0b', eyes: '#2a1c14', mouth: '#5a342a' },
    face: { mouth: 'smile' },
    parts: { hair: 'buzz', hat: 'featherband', bottom: 'stripkilt', neck: 'beadcollar', legs: 'anklets', back: 'hideshield' },
  },
  // the horse is borrowed, in a manner of speaking
  Plainsdrover: {
    features: 'hawk', build: 'average', age: 'adult',
    body: { height: 1.76 },
    colors: { skin: '#b98056', hair: '#1f1712', eyes: '#4a3a26', mouth: '#7f4e3e' },
    face: { brows: 'thick', mouth: 'smile' },
    parts: { hair: 'long', beard: 'moustache', hat: { id: 'cowboy', colors: { main: '#2a2622' } }, top: { id: 'openshirt', variant: 'tucked', colors: { main: '#e9e2d0' } }, neck: 'neckerchief', bottom: 'plainstrousers', boots: 'tall' },
  },
  // reads the ice as others read a letter
  Icereader: {
    features: 'round', build: 'average', age: 'adult',
    body: { height: 1.65 },
    colors: { skin: '#c48f68', hair: '#14110f', eyes: '#2e231b', mouth: '#8d5848' },
    face: { mouth: 'neutral' },
    parts: { hair: 'long', glasses: 'slitgoggles', top: 'furparka', bottom: 'hideleggings', boots: 'sealboots', gloves: { id: 'mittens', colors: { main: '#7a6248' } } },
  },
  // is up before the cows, and lets them know
  Haymaker: {
    features: 'square', build: 'athletic', age: 'adult',
    body: { height: 1.8 },
    colors: { skin: '#dfac88', hair: '#b08a52', eyes: '#5d7f92', mouth: '#a5645a' },
    face: { mouth: 'smile' },
    parts: { hair: 'short', beard: 'moustache', hat: { id: 'feathered', colors: { main: '#4a5a3a', feather: '#d9d2c0' } }, top: { id: 'openshirt', variant: 'tucked', colors: { main: '#f1ece0' } }, harness: 'chestbraces', bottom: 'leathershorts', boots: 'lowshoes' },
  },
  // comes with the hill attached
  Hillpiper: {
    features: 'broad', build: 'heavy', age: 'adult',
    body: { height: 1.81 },
    colors: { skin: '#e6b99c', hair: '#a4552e', eyes: '#5a7a86', mouth: '#a8655a' },
    face: { brows: 'thick', mouth: 'smile' },
    parts: { hair: 'tousled', beard: 'full', hat: 'flatbonnet', top: 'peasant', bottom: 'kilt', hip: 'sporran', boots: 'buckled' },
  },
  // can tell what the sea will do, and does not say
  Smockfisher: {
    features: 'heavy', build: 'average', age: 'elder',
    body: { height: 1.74 },
    colors: { skin: '#cf9470', hair: '#d6d2c8', eyes: '#5a7686', mouth: '#94594c' },
    face: { mouth: 'neutral' },
    parts: { hair: 'short', beard: 'full', hat: { id: 'beanie', colors: { main: '#27345a' } }, top: 'fishersmock', bottom: { id: 'trousers', colors: { main: '#33394a' } }, boots: 'wellies' },
  },
  // sixteen shots, and has never needed the second
  Passrider: {
    features: 'hawk', build: 'athletic', age: 'adult',
    body: { height: 1.8 },
    colors: { skin: '#cf9f7c', hair: '#1c1512', eyes: '#4a5a4a', mouth: '#8d5a4c' },
    face: { brows: 'thick', mouth: 'neutral' },
    parts: { hair: 'short', beard: 'moustache', hat: 'tallfurcap', top: 'cartridgecoat', bottom: { id: 'trousers', colors: { main: '#26242a' } }, boots: 'tall', hip: 'dagger' },
  },
};
