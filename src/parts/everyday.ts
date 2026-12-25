import { Vector3 } from 'three';
import { Skin } from '../core/bones';
import { angDiff, clamp, DEG, lerp, smoothstep, TAU, hyp } from '../core/math';
import { sweep } from '../core/builder';
import { ball, box, facing, lathe } from '../core/prims';
import type { FlexoidConfig } from '../config';
import { drawLoop, drop, hangs, loop } from './lie';
import { Ctx, registerPart, Theme, Walk } from './types';
import { BACK, band, creases, finer, FRONT, frontLayer, INK, LAYER, legCover, near, patch, piping, rivets, seat, seatCover, skinAt, skirt, SkirtOpts, skirtLines, strokes, topEase, torsoEase, trouserLegs } from './util';
import { armCover, bodice, bodyLines, collarTrim, cuffs, Fit, fitted, fittedSleeves, frontEdges, Line, torsoCover, vneck } from './tops';
import { legLines, outer, tailoring } from './bottoms';
import { BREAST_POCKET, BREAST_POCKETS, breastPocket, FRONT_POCKETS, SEAT_POCKETS } from './pockets';
import { onTorso, Pt, ribbon, torsoSkin } from './back';
import { armGap, frame, on, pouch, strap, waistGap } from './gear';
import { topGap } from './capes';
import { bandFrame, dome, gapOf, hoop, lineOf } from './hats';
import { fromFront, hairOffsetAt, onHead, stand } from './hair';
import { rings } from './modern';
import { filed } from './worlds';

/**
 * What people wear to work: aprons, a flat cap, scrubs, and the one-piece suits and vest of a crew that
 * keeps a station running. Filed under the worlds they fit, not under one.
 */

const P: Theme = 'prehistoric';
const A: Theme = 'ancient';
const H: Theme = 'historic';
const M: Theme = 'modern';
const S: Theme = 'scifi';
const W: Theme = 'wasteland';
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);

// ---- aprons -----------------------------------------------------------------------

export interface ApronOpts {
  /** A bib over the chest on a strap round the neck; without one the apron starts at the waist. */
  bib: boolean;
  /** Hem, metres below the hip joint. */
  len: number;
  /** How far round the body the panel reaches to each side (radians). */
  wrap: number;
  pocket?: boolean;
  /** Rivets at the corners, in this channel. */
  rivets?: string;
}

/** An apron hanging from the waist: a front panel that swings with the legs, ties knotted at the back. */
export function apron(c: Ctx, o: ApronOpts): void {
  const t = c.t.torso;
  const L = t.length;
  const d = c.d;
  const gap = waistGap(c, false);
  const ease = topEase(c);
  const waist = t.m('belt', 0.055);
  const base = gap(FRONT, waist);
  const y0 = t.sOf(waist);
  const R = 14;
  const w = o.wrap;
  const from = (th: number) => Math.abs(angDiff(th, FRONT));
  const sweep: [number, number] = [FRONT - w, FRONT + w];
  const hemY = d.hipY - o.len;
  // Over a long skirt, a dress or coat tails the panel is a piece of that same shape, a little further out, so it
  // lies on the cloth however that flares and swings; over anything shorter it hangs clear of it.
  const worn = c.skirts.filter((s) => s.shape.hem < hemY + 0.06);
  const skirted = worn.find((s) => s.slot === 'top') ?? worn[0];
  const under = skirted?.shape;
  const short = !under && (c.skirts.length > 0 || c.has('top', 'skirted'));
  const G = base + 0.0045 + (short ? 0.012 : 0);
  let panel: SkirtOpts;
  let v0 = 0;
  let v1 = 1;
  if (under) {
    const len = under.top - under.hem;
    v0 = clamp((under.top - y0) / len, 0, 0.5);
    v1 = clamp((under.top - hemY) / len, v0 + 0.2, 1);
    // a shirt's tail or a jerkin's hem may hang over a skirt as far as the hips: the panel goes over that as well
    const hips = t.sOf(t.m('hips'));
    const tails = skirted.slot === 'bottom' && c.wears('top') ? (th: number, y: number) => (gap(th, Math.max(t.tOf(y), t.m('hips'))) - 0.001) * smoothstep(hips - 0.075, hips - 0.015, y) : undefined;
    // on the skirt's own rows and columns: its folds are the panel's folds, and neither shows through the other
    panel = { ...under, theta: sweep, extra: (under.extra ?? 0) + 0.0055, cols: 18, on: skirted.lines, over: tails, hemFn: under.hemFn, lip: 0.004 };
    // the skirt may start lower than the apron is tied
    if (under.top < y0 - 0.004) c.loft('main', 'torso', { from: t.tOf(under.top) - 0.004 / L, to: waist, theta: sweep, steps: 3, cols: 14, offset: (_k, th, tt) => Math.max(gap(th, tt) + 0.004, under.offset + 0.0055) });
  } else {
    // a shorter skirt that keeps room at the crease of the hip has it higher up than the panel would: the panel keeps it too
    const crease = c.skirts.find((s) => s.slot === 'top')?.shape.crease;
    panel = { top: y0, hem: hemY, offset: G, flare: short ? 0.14 : 0.03, cols: 18, rows: R, clear: short ? 0.05 : 0.03, crease, bloom: short ? 0.01 : 0, theta: sweep, lip: 0.004, hemFn: (th) => -0.045 * Math.pow(from(th) / w, 4) };
  }
  // how far out the panel is where the ties cross it
  const face = under ? Math.max(G, under.offset + (panel.extra ?? 0) + 0.002) : G;
  const part = (f0: number, f1: number): [number, number] => [lerp(v0, v1, f0), lerp(v0, v1, f1)];
  const len = Math.max(0.1, (panel.top - panel.hem) * (v1 - v0));
  skirt(c, 'main', { ...panel, range: under ? part(0, 1) : undefined });
  // bound edges, and a doubled hem while there is one
  for (const s of [1, -1]) skirt(c, 'tie', { ...panel, theta: [FRONT + s * w - 0.035, FRONT + s * w + 0.035], range: part(0.5 / R, c.ragged ? 0.6 : 0.93), extra: (panel.extra ?? 0) + 0.0016, lip: 0, cols: 2 });
  if (!c.ragged) skirt(c, 'ink', { ...panel, theta: [FRONT - w + 0.1, FRONT + w - 0.1], range: part(1 - 0.03 / len, 1 - 0.0265 / len), extra: (panel.extra ?? 0) + 0.0014, lip: 0, rows: (R * 5) / (v1 - v0), cols: 10 });
  skirtLines(c, 'ink', panel, [FRONT - w * 0.55, FRONT + w * 0.62], part(0.1, 0.45), 0.007);
  if (o.pocket) {
    const pw = Math.min(0.42, w * 0.5);
    const p0 = 0.1 / len;
    const p1 = Math.min(0.86, p0 + 0.12 / len);
    skirt(c, 'pocket', { ...panel, theta: [FRONT - pw, FRONT + pw], range: part(p0, p1), extra: (panel.extra ?? 0) + 0.0024, lip: 0, cols: 8 });
    skirt(c, 'ink', { ...panel, theta: [FRONT - pw, FRONT + pw], range: part(p0 + 0.006 / len, p0 + 0.0095 / len), extra: (panel.extra ?? 0) + 0.0036, lip: 0, rows: (R * 5) / (v1 - v0), cols: 6 });
    skirtLines(c, 'ink', { ...panel, extra: (panel.extra ?? 0) + 0.0024 }, [FRONT], part(p0 + 0.012 / len, p1 - 0.004 / len), 0.004);
  }

  let bibTop = waist;
  const B: Fit = (th, tt) => (c.wears('top') ? frontLayer(c) + ease(th, tt) : LAYER.under) + 0.0045;
  if (o.bib) {
    const bw0 = Math.min(w, 0.9);
    const bw1 = 0.5;
    bibTop = t.m('chest', 0.04);
    const line: Line = (th) => lerp(bibTop, waist, smoothstep(bw1, bw0, from(th)));
    c.loft('main', 'torso', { from: waist - 0.012 / L, to: line, theta: [FRONT - bw0, FRONT + bw0], offset: (_k, th, tt) => B(th, tt), lipEnd: 0.004, rows: 30, cols: 16 });
    c.loft('tie', 'torso', { from: bibTop - 0.013 / L, to: bibTop + 0.002 / L, theta: [FRONT - bw1 - 0.02, FRONT + bw1 + 0.02], steps: 3, cols: 10, offset: (k, th, tt) => B(th, tt) + 0.0008 + 0.0016 * Math.sin(Math.PI * k) });
    // a strap from each corner of the bib up to the neck and round behind it
    const hi = t.m('neckBase', -0.006);
    const g = frontLayer(c) + 0.0065;
    const gBack = (c.has('top', 'open') ? frontLayer(c) : c.has('top', 'lowneck') ? 0 : c.wears('top') ? frontLayer(c) : 0) + 0.004;
    const bare = (tt: number) => smoothstep(t.m('neckBase', -0.034), t.m('neckBase', -0.014), tt);
    const pts: Pt[] = [];
    const a0 = bw1 - 0.06;
    for (let i = 0; i <= 44; i++) {
      const th = FRONT + a0 + ((TAU - 2 * a0) * i) / 44;
      const rise = smoothstep(a0, a0 + 0.62, from(th));
      const tt = lerp(bibTop - 0.006 / L, hi, rise);
      pts.push(on(t, tt, th, lerp(g + ease(th, tt), lerp(gBack, 0.004, bare(tt)), smoothstep(0.55, 0.98, rise))));
    }
    ribbon(c.m('tie'), pts, 0.0085, 0.002, torsoSkin(c));
    strokes(c, 'ink', 'torso', (th, tt) => B(th, tt) + 0.0008, [[waist + 0.03 / L, bibTop - 0.03 / L, FRONT - bw0 + 0.14, FRONT - bw1 + 0.06], [waist + 0.03 / L, bibTop - 0.03 / L, FRONT + bw0 - 0.14, FRONT + bw1 - 0.06]], { taper: false, width: 0.0014, n: 8 });
  }
  if (o.rivets) {
    if (o.bib) rivets(c, o.rivets, 'torso', bibTop - 0.016 / L, [FRONT - 0.33, FRONT + 0.33], (th, tt) => B(th, tt) + 0.003, 0.006);
    rivets(c, o.rivets, 'torso', waist, [FRONT - w + 0.09, FRONT + w - 0.09], face + 0.0045, 0.006);
  }

  // ties round the waist: over the panel in front, on the body behind
  const lift = (th: number) => (face + 0.0012 - base) * (1 - smoothstep(w - 0.05, w + 0.3, from(th)));
  const tie: Fit = (th, tt) => gap(th, tt) + 0.0016 + lift(th);
  band(c, 'tie', 'torso', waist - 0.013 / L, waist + 0.011 / L, 0, 0, { offset: (k, th, tt) => tie(th, tt) + 0.0022 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
  // a bow at the back: a knot, two loops, two ends hanging; a torn apron is tied with what is left
  const sk = skinAt(t, waist);
  const k = on(t, waist, BACK, tie(BACK, waist) + 0.004);
  const m = frame(k, Y);
  const at = (x: number, y: number, z = 0) => new Vector3(x, y, z).applyMatrix4(m);
  ball(c.m('tie'), facing(k.p, k.n, [0.011, 0.012, 0.007]), sk, { rows: 5, cols: 8 });
  if (!c.torn) for (const s of [1, -1]) ball(c.m('tie'), facing(at(s * 0.024, 0.004, -0.001), k.n, [0.019, 0.01, 0.0045], s * 0.3), sk, { rows: 5, cols: 10 });
  const skin = torsoSkin(c);
  for (const s of [1, -1]) {
    const len = (c.ragged ? 0.05 : 0.095) + 0.02 * s;
    const pts: Pt[] = [];
    for (let i = 0; i <= 5; i++) pts.push(onTorso(c, BACK + s * (0.04 + 0.05 * (i / 5)), y0 - 0.006 - (len * i) / 5, tie(BACK, waist) + 0.003));
    ribbon(c.m('tie'), pts, 0.0065, 0.0016, skin);
  }
}

const APRON = {
  main: { label: 'Cloth', color: '#d8d1bd', kind: 'cloth' },
  tie: { label: 'Ties & binding', color: '#b3a88d', kind: 'cloth' },
  pocket: { label: 'Pocket', color: '#cbc3ad', kind: 'cloth' },
  ink: INK,
} as const;

registerPart({
  id: 'apron',
  slot: 'harness',
  label: 'Bib apron',
  about: 'A cloth bib apron on a strap round the neck, tied in a bow at the back, with a pocket across the front; cooks, millers, potters, gardeners, shopkeepers.',
  walks: ['labourer', 'townsfolk'],
  tags: ['apron'],
  channels: APRON,
  build: (c) => apron(c, { bib: true, len: 0.36, wrap: 0.95, pocket: true }),
});

registerPart({
  id: 'waistapron',
  slot: 'harness',
  label: 'Waist apron',
  about: 'A short apron tied round the waist with a pocket across the front; innkeepers, waiters, bakers, market sellers.',
  walks: ['townsfolk', 'labourer'],
  tags: ['apron'],
  channels: { ...APRON, main: { ...APRON.main, color: '#e4dfd2' } },
  build: (c) => apron(c, { bib: false, len: 0.26, wrap: 1.2, pocket: true }),
});

registerPart({
  id: 'smithapron',
  slot: 'harness',
  ...filed('ancient medieval-modern wasteland'),
  label: 'Leather apron',
  about: 'A long, heavy leather apron with riveted corners; smiths, farriers, tanners, welders.',
  walks: ['labourer'],
  tags: ['apron'],
  channels: {
    main: { label: 'Hide', color: '#6a4a33', kind: 'leather' },
    tie: { label: 'Straps', color: '#3a2a1e', kind: 'leather' },
    metal: { label: 'Rivets', color: '#8d8f93', kind: 'metal' },
    ink: INK,
  },
  build: (c) => apron(c, { bib: true, len: 0.47, wrap: 0.88, rivets: 'metal' }),
});

// ---- caps -------------------------------------------------------------------------

/** A stiff peak at the front of a cap, in band units: `reach` degrees to each side, out to radius `r1`. */
export function peak(c: Ctx, channel: string, t0: number, gap: number, o: { r1?: number; reach?: number; slope?: number; droop?: number; lift?: number } = {}): void {
  const r1 = o.r1 ?? 1.68;
  const reach = (o.reach ?? 57) * DEG;
  const thick = 0.0034;
  const yAt = (r: number) => -0.006 - (o.slope ?? 0.032) * (r - 1);
  const prof: [number, number][] = [];
  for (let i = 0; i <= 5; i++) prof.push([lerp(0.97, r1, i / 5), yAt(lerp(0.97, r1, i / 5)) - thick]);
  prof.push([r1 + 0.012, yAt(r1) - thick / 2]);
  for (let i = 5; i >= 0; i--) prof.push([lerp(0.97, r1, i / 5), yAt(lerp(0.97, r1, i / 5))]);
  lathe(c.m(channel), prof, bandFrame(c, t0, gap - 0.003, { lift: o.lift ?? 0.006 }), c.rigid('Head'), {
    arc: [FRONT - reach, FRONT + reach],
    cols: 18,
    // rounded off towards the temples, and curved down at the sides
    warp: (p, a) => {
      const r = hyp(p.x, p.z);
      const rr = 0.97 + (r - 0.97) * Math.pow(Math.max(0, Math.cos(((a - FRONT) / reach) * 90 * DEG)), 0.5);
      p.x = Math.cos(a) * rr;
      p.z = Math.sin(a) * rr;
      p.y -= (o.droop ?? 0.016) * p.x * p.x * clamp((rr - 0.97) / 0.4, 0, 1);
    },
  });
}

registerPart({
  id: 'flatcap',
  slot: 'hat',
  ...filed('steam machine europe | modern wasteland'),
  label: 'Flat cap',
  about: 'A low wool cap pulled forward onto a short peak; farm hands, dockers, carters, old men.',
  walks: ['labourer', 'townsfolk', 'traveller'],
  channels: {
    main: { label: 'Tweed', color: '#6b5d4a', kind: 'felt' },
    brim: { label: 'Peak', color: '#5a4d3c', kind: 'felt' },
    band: { label: 'Sweatband', color: '#2a231c', kind: 'leather' },
    button: { label: 'Button', color: '#5a4d3c', kind: 'felt' },
  },
  hat: { hair: 'tuck' },
  build(c) {
    const hs = c.d.hs;
    const hd = c.rigid('Head');
    const t0 = lineOf(c) - 0.03;
    const GAP = gapOf(c, t0);
    // cut wide and low, and pulled forward until the crown rests on the peak
    const fwd = (th: number) => smoothstep(125, 15, fromFront(th));
    const swell = (k: number) => Math.pow(Math.sin(Math.PI * clamp(k * 1.25, 0, 1)), 0.65);
    dome(
      c,
      'main',
      t0,
      (k, th) => GAP + 0.0015 + (0.008 + 0.012 * fwd(th)) * hs * swell(k),
      (p, k, th) => {
        const b = swell(k);
        p.z += 0.04 * hs * b * fwd(th);
        p.y -= 0.013 * hs * b * fwd(th) + 0.006 * hs * smoothstep(0.55, 1, k);
      },
      40,
      16,
    );
    c.loft('band', 'head', { from: t0 + 0.001, to: t0 + 0.04, steps: 2, cols: 32, offset: GAP - 0.004 });
    // (a peak that slopes off the brow is seen from in front as a band across it, and read as a fringe: it lies nearly
    // level under the crown, and a finger's breadth of it shows)
    peak(c, 'brim', t0, GAP, { r1: 1.42, reach: 50, slope: 0.022, droop: 0.012, lift: 0.002 });
    // the button where the panels meet
    c.t.head.surf(1, 0, _p, _n);
    ball(c.m('button'), facing(_p.clone().add(new Vector3(0, GAP - 0.006 * hs + 0.002, 0)), Y, [0.0085 * hs, 0.0085 * hs, 0.004 * hs]), hd, { rows: 4, cols: 8 });
  },
});

registerPart({
  id: 'minerscap',
  slot: 'hat',
  ...filed('steam machine europe frontier | wasteland'),
  label: "Miner's cap",
  about: 'A soft cloth cap with a stiff leather front and a small oil lamp hooked on it, the flame at the spout; pitmen, tunnellers, cave guides before the helmet.',
  walks: ['labourer'],
  channels: {
    main: { label: 'Cloth', color: '#4a4640', kind: 'cloth' },
    brim: { label: 'Peak & lamp plate', color: '#2b241d', kind: 'leather' },
    band: { label: 'Sweatband', color: '#2a231c', kind: 'leather' },
    lamp: { label: 'Lamp', color: '#b08a45', kind: 'metal' },
    flame: { label: 'Flame', color: '#ffc75a', kind: 'glow' },
  },
  hat: { hair: 'tuck' },
  build(c) {
    const hs = c.d.hs;
    const hd = c.rigid('Head');
    const t0 = lineOf(c) - 0.03;
    const GAP = gapOf(c, t0);
    // a round crown with a little slack in it, gathered into a band
    const slack = (k: number) => Math.pow(Math.sin(Math.PI * clamp(k * 1.15, 0, 1)), 0.7);
    dome(c, 'main', t0 + 0.035, (k) => GAP + 0.001 + 0.009 * hs * slack(k), (q, k) => void (q.y -= 0.005 * hs * smoothstep(0.6, 1, k)), 40, 14);
    c.loft('main', 'head', { from: t0, to: t0 + 0.05, steps: 2, cols: 36, offset: GAP + 0.003 });
    c.loft('band', 'head', { from: t0 + 0.001, to: t0 + 0.04, steps: 2, cols: 32, offset: GAP - 0.004 });
    peak(c, 'brim', t0, GAP + 0.003, { r1: 1.3, reach: 46, slope: 0.03, droop: 0.01, lift: 0.001 });
    // the stiff plate the lamp hangs on, stitched to the front of the crown
    const at = onHead(c, t0 + 0.105, FRONT, 0);
    const out = at.n.clone().setY(at.n.y * 0.35).normalize();
    const side = new Vector3().crossVectors(Y, out).normalize();
    const up = new Vector3().crossVectors(out, side);
    const base = at.p.clone().addScaledVector(at.n, GAP + 0.008 * hs);
    const F = (x: number, y: number, z: number) => base.clone().addScaledVector(side, x * hs).addScaledVector(up, y * hs).addScaledVector(out, z * hs);
    box(c.m('brim'), facing(F(0, -0.004, 0.002), out, [1, 1, 1]), [0.03 * hs, 0.036 * hs, 0.003 * hs], hd);
    if (c.torn) return; // the lamp is lost down the pit, the plate and its hook stay
    // the lamp: a small can with a hinged lid, a hook at the back, a spout up and forward with the wick burning at its end
    const r = 0.014 * hs;
    lathe(c.m('lamp'), [[0, 0], [0.9, 0], [1, 0.12], [1, 0.78], [0.8, 0.9], [0.86, 0.94], [0.5, 1.06], [0.14, 1.1], [0.14, 1.22], [0, 1.24]], stand(F(0, -0.02, 0.02), up, [r, 0.03 * hs, r]), hd, { cols: 12 });
    sweep(c.m('lamp'), [F(0, 0.012, 0.012), F(0, 0.022, 0.006), F(0, 0.02, 0.001)], (): [number, number] => [0.0028 * hs, 0.0012 * hs], hd, { cols: 4, up: side, caps: true });
    const tip = F(0, 0.012, 0.062);
    sweep(c.m('lamp'), [F(0, -0.012, 0.03), F(0, 0, 0.048), tip], (f) => (0.0058 - 0.002 * f) * hs, hd, { cols: 8, caps: true });
    ball(c.m('flame'), stand(tip.clone().addScaledVector(up, 0.002 * hs), up.clone().addScaledVector(out, 0.25).normalize(), [0.0055 * hs, 0.02 * hs, 0.0055 * hs]), hd, { rows: 6, cols: 8, warp: (q) => void (q.x *= 1 - 0.75 * Math.max(0, q.y), (q.z *= 1 - 0.75 * Math.max(0, q.y))) });
  },
});

registerPart({
  id: 'utilitycap',
  slot: 'hat',
  ...filed('modern scifi wasteland'),
  label: 'Utility cap',
  about: 'A flat-topped work cap with a short peak, an ear flap turned up round the back and a badge; station crew, mechanics, militia.',
  walks: ['labourer', 'townsfolk', 'guard'],
  channels: {
    main: { label: 'Crown', color: '#4d5a66', kind: 'cloth' },
    brim: { label: 'Peak', color: '#3f4a55', kind: 'cloth' },
    panel: { label: 'Turn-up', color: '#3f4a55', kind: 'cloth' },
    badge: { label: 'Badge', color: '#d9a441', kind: 'plastic' },
    band: { label: 'Sweatband', color: '#1b1d22', kind: 'cloth' },
  },
  hat: { hair: 'tuck' },
  build(c) {
    const hs = c.d.hs;
    const hd = c.rigid('Head');
    const t0 = lineOf(c) - 0.035;
    const GAP = gapOf(c, t0);
    const m = bandFrame(c, t0, GAP);
    // straight sides and a flat top with a stitched edge
    lathe(c.m('main'), [[0.99, -0.003], [1.012, 0], [1.03, 0.04], [1.036, 0.076], [1.02, 0.086], [0.97, 0.09], [0.5, 0.093], [0, 0.094]], m, hd, { cols: 36 });
    // the flap that folds down over the ears, worn turned up round the back
    lathe(c.m('panel'), [[1.036, 0.002], [1.05, 0.004], [1.056, 0.04], [1.048, 0.046], [1.036, 0.046]], m, hd, { cols: 28, arc: [FRONT + 64 * DEG, FRONT + 296 * DEG] });
    c.loft('band', 'head', { from: t0 + 0.001, to: t0 + 0.04, steps: 2, cols: 32, offset: GAP - 0.004 });
    peak(c, 'brim', t0, GAP, { r1: 1.5, reach: 54, slope: 0.02, droop: 0.012 });
    if (!c.torn) box(c.m('badge'), facing(new Vector3(0, 0.05, 1.05).applyMatrix4(m), Z), [0.03 * hs, 0.02 * hs, 0.003], hd);
  },
});

registerPart({
  id: 'peaked',
  slot: 'hat',
  ...filed('steam machine europe | modern wasteland'),
  label: 'Peaked cap',
  about: 'A stiff round cap with a coloured band, a glossy peak, a cord across it and a badge; station masters, postmen, conductors, harbour officers.',
  walks: ['townsfolk', 'guard', 'learned'],
  channels: {
    main: { label: 'Crown', color: '#27324a', kind: 'felt' },
    panel: { label: 'Cap band & piping', color: '#7a1f2a', kind: 'cloth' },
    brim: { label: 'Peak', color: '#17171a', kind: 'leather' },
    badge: { label: 'Badge, cord & buttons', color: '#d9b441', kind: 'metal' },
    band: { label: 'Sweatband', color: '#1b1d22', kind: 'leather' },
  },
  hat: { hair: 'tuck' },
  build(c) {
    const hs = c.d.hs;
    const hd = c.rigid('Head');
    const t0 = lineOf(c) - 0.035;
    const GAP = gapOf(c, t0);
    const m = bandFrame(c, t0, GAP);
    // a straight band, and over it a crown cut wider than the head that stands up at the front
    lathe(c.m('panel'), [[0.99, -0.003], [1.014, 0], [1.024, 0.038], [1.0, 0.043]], m, hd, { cols: 36 });
    const rise = (p: Vector3) => void (p.y += 0.02 * smoothstep(-1.1, 1.1, p.z) * smoothstep(0.036, 0.07, p.y));
    lathe(c.m('main'), [[1.0, 0.034], [1.035, 0.04], [1.13, 0.06], [1.155, 0.072], [1.13, 0.082], [0.9, 0.088], [0.45, 0.09], [0, 0.09]], m, hd, { cols: 36, warp: rise });
    lathe(c.m('panel'), [[1.15, 0.0685], [1.166, 0.0725], [1.15, 0.0765]], m, hd, { cols: 36, warp: rise });
    c.loft('band', 'head', { from: t0 + 0.001, to: t0 + 0.04, steps: 2, cols: 32, offset: GAP - 0.004 });
    peak(c, 'brim', t0, GAP, { r1: 1.44, reach: 52, slope: 0.05, droop: 0.014, lift: 0.004 });
    // the cord over the peak, buttoned at each end (a ragged cap has lost it), and the badge on the front of the crown
    const at = (a: number, r: number, y: number) => new Vector3(Math.cos(a) * r, y, Math.sin(a) * r).applyMatrix4(m);
    if (!c.ragged) {
      lathe(c.m('badge'), [[1.026, 0.005], [1.04, 0.0095], [1.026, 0.014]], m, hd, { cols: 14, arc: [FRONT - 58 * DEG, FRONT + 58 * DEG] });
      for (const s of [1, -1]) ball(c.m('badge'), facing(at(FRONT + s * 60 * DEG, 1.035, 0.0095), new Vector3(s * 0.9, 0, 0.45).normalize(), [0.0075 * hs, 0.0075 * hs, 0.004 * hs]), hd, { rows: 3, cols: 8 });
    }
    if (!c.torn) ball(c.m('badge'), facing(at(FRONT, 1.105, 0.062), new Vector3(0, 0.25, 1).normalize(), [0.016 * hs, 0.02 * hs, 0.0045 * hs]), hd, { rows: 4, cols: 8, warp: (q) => void (q.y < 0 && (q.x *= 1 + 0.55 * q.y)) });
  },
});

registerPart({
  id: 'eyeshade',
  slot: 'hat',
  ...filed('steam machine europe frontier | modern wasteland'),
  label: 'Eyeshade',
  about: 'A band round the head with a green see-through peak over the eyes; clerks, telegraphists, bookkeepers, card dealers.',
  walks: ['learned', 'townsfolk'],
  channels: {
    main: { label: 'Shade', color: '#2f8a5a', kind: 'glass', opacity: 0.6 },
    band: { label: 'Band', color: '#3a2a1e', kind: 'leather' },
  },
  hat: { hair: 'keep' },
  build(c) {
    const t0 = c.t.head.m('hatLine') - 0.028;
    // the band goes round over the hair; the shade stands out from the forehead, clear of the eyes
    const over = (th: number, t: number) => hairOffsetAt(c, t, th) + 0.0015;
    hoop(c, 'band', t0, t0 + 0.034, over, 0.0018, 36);
    let gap = 0.004;
    for (const d of [-0.6, -0.3, 0, 0.3, 0.6]) gap = Math.max(gap, over(FRONT + d, t0) + 0.002);
    if (c.torn) return;
    peak(c, 'main', t0, gap, { r1: c.ragged ? 1.42 : 1.52, reach: 60, slope: 0.028, droop: 0.012, lift: 0.012 });
  },
});

registerPart({
  id: 'garters',
  slot: 'arms',
  ...filed('steam-modern wasteland'),
  label: 'Sleeve garters',
  about: 'A sprung band round each upper arm that holds a shirt sleeve up off the wrist; clerks, telegraphists, barmen, card dealers.',
  walks: ['learned', 'townsfolk', 'performer'],
  channels: {
    main: { label: 'Bands', color: '#1c1917', kind: 'cloth' },
    metal: { label: 'Clasps', color: '#b9a36a', kind: 'metal' },
  },
  build(c) {
    const arm = c.t.armL;
    c.sides((side, sgn) => {
      // a torn pair has lost one
      if (c.torn && sgn < 0) return;
      const tube = c.tube('arm', side);
      const g = armGap(c) - 0.0015;
      const t = arm.m('bicep', 0.03);
      const hw = 0.0075 / tube.length;
      strap(c, 'main', tube, t - hw, t + hw, g, 0.003);
      if (c.ragged) return;
      const b = on(tube, t, 60 * DEG, g + 0.003);
      box(c.m('metal'), frame(b, Y), [0.011, 0.018, 0.003], skinAt(tube, t));
    });
  },
});

// ---- scrubs -----------------------------------------------------------------------

registerPart({
  id: 'scrubs',
  slot: 'top',
  ...filed('modern scifi'),
  keeps: BREAST_POCKET,
  label: 'Scrub top',
  about: 'A loose V-necked tunic with short sleeves and three pockets; nurses, medics, orderlies, lab hands.',
  walks: ['learned', 'labourer', 'townsfolk'],
  tags: ['ease', 'halfsleeves'],
  channels: { main: { label: 'Fabric', color: '#4f9d98' }, trim: { label: 'Neck binding & pockets', color: '#42857f' }, ink: INK },
  build(c) {
    const t = c.t.torso;
    const L = t.length;
    const neck = vneck(c, 0.07, 0.55);
    const hem = t.m('hips', 0.005);
    const ease = torsoEase(c, 0.34);
    const fit: Fit = (th, tt) => LAYER.top + 0.001 + ease(th, tt);
    bodice(c, 'main', hem, neck, (_k, th, tt) => fit(th, tt));
    band(c, 'main', 'torso', hem, hem + 0.02 / L, LAYER.top + 0.0015, 0.002);
    collarTrim(c, 'trim', neck, LAYER.top + 0.001, 0.012);
    bodyLines(c, 'ink', fit, hem);
    // a pocket on the left of the chest, two more at the hips
    const pf = (_k: number, th: number, tt: number) => fit(th, tt);
    patch(c, 'trim', 'torso', t.m('chest', -0.085), t.m('chest', -0.005), FRONT - 0.74, FRONT - 0.26, pf, 0.0022, 5);
    breastPocket(c, t.m('chest', -0.005), FRONT - 0.5, fit(FRONT - 0.5, t.m('chest', -0.005)));
    for (const s of [1, -1]) patch(c, 'trim', 'torso', hem + 0.022 / L, t.m('belt', 0.06), Math.min(FRONT + s * 0.22, FRONT + s * 0.98), Math.max(FRONT + s * 0.22, FRONT + s * 0.98), pf, 0.0022, 6);
    const end = c.t.armL.m('bicep', 0.04);
    const sl = fitted(c, LAYER.top + 0.0005, { tight: 0.0015, slack: 0 });
    fittedSleeves(c, 'main', end, sl, { ink: 'ink', neck });
    cuffs(c, 'main', end, sl(0, end) + 0.0005, 0.016, 0.002);
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.005), c.t.torso.m('collar', -0.02)), ...armCover(c.t.armL.m('bicep', 0.04))],
});

// ---- one-piece suits --------------------------------------------------------------

const JUMPSUIT = {
  main: { label: 'Suit', color: '#5f7d95', kind: 'cloth' },
  panel: { label: 'Flanks, collar & cuffs', color: '#2f3d4c', kind: 'cloth' },
  ink: INK,
} as const;

registerPart({
  id: 'jumpsuit',
  slot: 'top',
  ...filed('scifi'),
  label: 'Crew jumpsuit',
  about: 'The top of a fitted one-piece crew suit: a stand collar, a front zip, darker flanks, a name strip; station and ship crew of every trade. Wear the jumpsuit legs with it.',
  walks: ['labourer', 'townsfolk', 'learned', 'guard', 'traveller'],
  tags: ['ease', 'sleeves', 'onepiece'],
  channels: { ...JUMPSUIT, patch: { label: 'Name strip & arm patch', color: '#d9d4c4', kind: 'cloth' }, metal: { label: 'Zip', color: '#a9adb3', kind: 'metal' } },
  build(c) {
    const t = c.t.torso;
    const L = t.length;
    const arm = c.t.armL;
    const AL = arm.length;
    const O = LAYER.top + 0.0005;
    const ease = torsoEase(c, 0.2);
    const fit: Fit = (th, tt) => O + ease(th, tt);
    const pf = (_k: number, th: number, tt: number) => fit(th, tt);
    const hem = t.m('hips', 0.012);
    const neck: Line = () => t.m('neckBase', -0.012);
    bodice(c, 'main', hem, neck, pf);
    // darker panels down the flanks, carried on by the stripe of the legs
    for (const side of [0, Math.PI]) patch(c, 'panel', 'torso', hem + 0.006 / L, t.m('chest', 0.03), side - 0.4, side + 0.4, pf, 0.0016, 12);
    // a stand collar, the zip from hem to throat
    c.loft('panel', 'torso', { from: t.m('neckBase', -0.022), to: t.m('neckBase', 0.02), theta: [FRONT + 0.14, FRONT + TAU - 0.14], steps: 5, cols: 24, lipEnd: 0.004, offset: (k) => lerp(O + 0.001, 0.0075, k) });
    const zipTop = t.m('neckBase', -0.03);
    piping(c, 'metal', 'torso', (f) => [lerp(hem + 0.006 / L, zipTop, f), FRONT], (th, tt) => fit(th, tt) + 0.0006, 0.003, 16, 4);
    strokes(c, 'ink', 'torso', (th, tt) => fit(th, tt) + 0.0006, [[hem + 0.006 / L, zipTop, FRONT - 0.06, FRONT - 0.045], [hem + 0.006 / L, zipTop, FRONT + 0.06, FRONT + 0.045]], { taper: false, width: 0.0014, n: 12 });
    // an elastic waist, a yoke seam across the chest and the back
    const w = t.m('waist');
    band(c, 'panel', 'torso', w - 0.024 / L, w + 0.012 / L, 0, 0, { offset: (k, th, tt) => fit(th, tt) - 0.0006 + 0.003 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
    const yoke = t.m('chest', 0.065);
    strokes(c, 'ink', 'torso', (th, tt) => fit(th, tt) + 0.0008, [[yoke, yoke, FRONT + 0.09, FRONT + 1.0], [yoke, yoke, FRONT - 0.09, FRONT - 1.0], [yoke, yoke, BACK - 1.0, BACK + 1.0]], { taper: false, width: 0.0016, n: 12 });
    bodyLines(c, 'ink', fit, hem, { front: 0.5, armpit: false });
    // a name strip on the left of the chest
    if (!c.torn) patch(c, 'patch', 'torso', t.m('chest', 0.005), t.m('chest', 0.032), FRONT - 0.68, FRONT - 0.26, pf, 0.0016, 3);
    const wrist = arm.m('wrist', -0.012);
    const sl = fitted(c, LAYER.top, { tight: 0.003, slack: 0.005, folds: 0.0035 });
    fittedSleeves(c, 'main', wrist, sl, { ink: 'ink', neck });
    if (!c.ragged) cuffs(c, 'panel', wrist, sl(0, wrist) + 0.0005, 0.04, 0.003);
    c.sides((side, sgn) => {
      const tube = c.tube('arm', side);
      const b0 = arm.m('bicep', 0.035);
      band(c, 'panel', tube, b0, b0 + 0.016 / AL, 0, 0, { steps: 3, offset: (k, th, tt) => sl(th, tt) + 0.0006 + 0.0012 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
      // the patch of the crew on the left shoulder
      if (sgn > 0 && !c.ragged) patch(c, 'patch', tube, arm.m('shoulder', 0.075), arm.m('shoulder', 0.125), 90 * DEG - 0.5, 90 * DEG + 0.5, (_k, th, tt) => sl(th, tt), 0.0016, 4);
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.012), c.t.torso.m('neckBase', -0.03)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'jumpsuit',
  slot: 'bottom',
  ...filed('scifi'),
  keeps: { ...FRONT_POCKETS, ...SEAT_POCKETS },
  label: 'Crew jumpsuit legs',
  about: 'The legs of the crew jumpsuit: slim, with a dark stripe down the outside and a cuff at the ankle.',
  walks: ['labourer', 'townsfolk', 'learned', 'guard', 'traveller'],
  tags: ['trousers', 'onepiece'],
  channels: JUMPSUIT,
  build(c) {
    const leg = c.t.legL;
    const L = leg.length;
    const U = LAYER.bottom + 0.001;
    const top = seat(c, 'main', U);
    tailoring(c, 'main', top, U, { ink: 'ink' });
    const end = leg.m('ankle', -0.035);
    const knee = leg.m('knee', 0.01);
    const fold = creases(leg, knee, BACK, 0.0035);
    const off = (k: number, th: number, tt: number) => U + 0.0005 + 0.003 * smoothstep(0.08, 0.45, k) * (1 - smoothstep(0.75, 1, k)) + (tt > 0 ? fold(th, tt) : 0);
    const rows = finer(leg, knee, 26, 0.14);
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side);
      const fit: Fit = (th, tt) => off(tt / end, th, tt);
      c.loft('main', tube, { from: 0, to: end, offset: off, lipEnd: 0.006, rows });
      legLines(c, 'ink', tube, sgn, fit, end, { stack: true });
      // the stripe down the outside, a seam above each knee, a cuff
      c.loft('panel', tube, { from: leg.m('hip', 0.035), to: end - 0.047 / L, theta: [outer(sgn) - 0.3, outer(sgn) + 0.3], cols: 4, rows, offset: (k, th, tt) => fit(th, tt) + 0.0012 });
      strokes(c, 'ink', tube, (th, tt) => fit(th, tt) + 0.0007, [[leg.m('knee', -0.075), leg.m('knee', -0.075), FRONT - 1.15, FRONT + 1.15]], { taper: false, width: 0.0016, n: 10 });
      if (!c.ragged) band(c, 'panel', tube, end - 0.045 / L, end + 0.002 / L, U + 0.001, 0.0035);
    });
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(c.t.legL.m('ankle', -0.035))],
});

const COVERALL = {
  main: { label: 'Cloth', color: '#56708a', kind: 'cloth' },
  pocket: { label: 'Pockets, collar & knees', color: '#485f77', kind: 'cloth' },
  band: { label: 'Reflective bands', color: '#d9dde0', kind: 'plastic' },
  metal: { label: 'Zip & snaps', color: '#a9adb3', kind: 'metal' },
  ink: INK,
} as const;

registerPart({
  id: 'coverall',
  slot: 'top',
  ...filed('modern scifi wasteland'),
  keeps: BREAST_POCKETS,
  label: 'Work coverall',
  about: 'The top of a roomy boiler suit: an open collar, a zip, flapped chest pockets, reflective bands; mechanics, haulers, dock and maintenance crews. Wear the coverall legs with it.',
  walks: ['labourer'],
  tags: ['ease', 'sleeves', 'onepiece'],
  channels: COVERALL,
  build(c) {
    const t = c.t.torso;
    const L = t.length;
    const arm = c.t.armL;
    const AL = arm.length;
    const O = LAYER.top + 0.0015;
    const ease = torsoEase(c, 0.36);
    const fit: Fit = (th, tt) => O + ease(th, tt);
    const pf = (_k: number, th: number, tt: number) => fit(th, tt);
    const hem = t.m('hips', 0.012);
    const neck = vneck(c, 0.05, 0.5);
    bodice(c, 'main', hem, neck, pf);
    // a collar lying open, the zip from the hem to the V
    collarTrim(c, 'pocket', neck, O + 0.001, 0.024);
    const zipTop = neck(FRONT) - 0.008 / L;
    piping(c, 'metal', 'torso', (f) => [lerp(hem + 0.006 / L, zipTop, f), FRONT], (th, tt) => fit(th, tt) + 0.0006, 0.003, 14, 4);
    strokes(c, 'ink', 'torso', (th, tt) => fit(th, tt) + 0.0006, [[hem + 0.006 / L, zipTop, FRONT - 0.06, FRONT - 0.045], [hem + 0.006 / L, zipTop, FRONT + 0.06, FRONT + 0.045]], { taper: false, width: 0.0014, n: 12 });
    // chest pockets with snapped flaps; a ragged suit has lost a snap
    for (const s of [1, -1]) {
      const a0 = FRONT + s * 0.27;
      const a1 = FRONT + s * 0.8;
      patch(c, 'pocket', 'torso', t.m('chest', -0.085), t.m('chest', -0.005), Math.min(a0, a1), Math.max(a0, a1), pf, 0.0026, 5);
      patch(c, 'pocket', 'torso', t.m('chest', -0.022), t.m('chest', 0.008), Math.min(a0, a1) - 0.02, Math.max(a0, a1) + 0.02, (_k, th, tt) => fit(th, tt) + 0.0022, 0.002, 3);
      breastPocket(c, t.m('chest', -0.005), (a0 + a1) / 2, fit((a0 + a1) / 2, t.m('chest', -0.005)));
      if (!(c.ragged && s < 0)) rivets(c, 'metal', 'torso', t.m('chest', -0.014), [FRONT + s * 0.535], (th, tt) => fit(th, tt) + 0.0046, 0.005);
    }
    // a sewn-in belt, the cloth gathered into it at the back
    const w = t.m('waist');
    band(c, 'pocket', 'torso', w - 0.026 / L, w + 0.012 / L, 0, 0, { offset: (k, th, tt) => fit(th, tt) - 0.0006 + 0.0028 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
    const gathers: [number, number, number, number][] = [];
    for (let i = 0; i < 7; i++) {
      const a = BACK - 0.75 + i * 0.25;
      gathers.push([w + 0.014 / L, w + (0.036 + 0.012 * (i % 3)) / L, a, a + 0.03], [w - 0.028 / L, w - (0.048 + 0.012 * ((i + 1) % 3)) / L, a + 0.1, a + 0.07]);
    }
    strokes(c, 'ink', 'torso', (th, tt) => fit(th, tt) + 0.0005, gathers, { width: 0.0019 });
    bodyLines(c, 'ink', fit, hem, { front: 0.9, back: false });
    // a reflective band across the shoulder blades, one round each upper arm
    c.loft('band', 'torso', { from: t.m('chest', 0.02), to: t.m('chest', 0.05), theta: [BACK - 1.05, BACK + 1.05], steps: 3, cols: 14, offset: (k, th, tt) => fit(th, tt) + 0.0008 + 0.0012 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
    const wrist = arm.m('wrist', -0.012);
    const sl = fitted(c, LAYER.top + 0.001, { tight: 0.002, slack: 0.006, folds: 0.004 });
    fittedSleeves(c, 'main', wrist, sl, { ink: 'ink', neck });
    if (!c.ragged) cuffs(c, 'main', wrist, sl(0, wrist) + 0.0005, 0.035, 0.003);
    c.sides((side) => {
      const b0 = arm.m('bicep', 0.02);
      band(c, 'band', c.tube('arm', side), b0, b0 + 0.028 / AL, 0, 0, { steps: 3, offset: (k, th, tt) => sl(th, tt) + 0.0008 + 0.0012 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.012), c.t.torso.m('collar', -0.03)), ...armCover(c.t.armL.m('wrist', -0.012))],
});

registerPart({
  id: 'coverall',
  slot: 'bottom',
  ...filed('modern scifi wasteland'),
  keeps: { ...FRONT_POCKETS, ...SEAT_POCKETS },
  label: 'Work coverall legs',
  about: 'The legs of the work coverall: baggy, with thigh pockets, doubled knees and a reflective band on each shin.',
  walks: ['labourer'],
  tags: ['bulky', 'onepiece'],
  channels: COVERALL,
  build(c) {
    const leg = c.t.legL;
    const L = leg.length;
    const top = c.t.torso.m('belt', 0.035);
    const seatOff = (_k: number, _th: number, tt: number) => LAYER.bottom + 0.001 + 0.006 * (1 - smoothstep(0.3, 0.62, tt / top));
    c.loft('main', 'torso', { from: 0, to: top, lipEnd: 0.006, rows: 60, offset: seatOff });
    tailoring(c, 'main', top, seatOff, { front: true, ink: 'ink' });
    const end = leg.m('ankle', -0.03);
    const knee = leg.m('knee', 0.01);
    const fold = creases(leg, knee, BACK, 0.004);
    // cut straight and roomy, breaking on the boot
    const loose = (k: number, th: number, tt: number) => LAYER.bottom + 0.004 + (0.003 + 0.006 * Math.sin(Math.PI * Math.pow(k, 0.7))) * smoothstep(0, 0.3, k) + (tt > 0 ? fold(th, tt) : 0);
    const rows = finer(leg, knee, 26, 0.14);
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side);
      const fit: Fit = (th, tt) => loose(tt / end, th, tt);
      const lf = (_k: number, th: number, tt: number) => fit(th, tt);
      c.loft('main', tube, { from: 0, to: end, offset: loose, lipEnd: 0.006, rows });
      legLines(c, 'ink', tube, sgn, fit, end, { stack: true });
      // a bellows pocket on each thigh under a flap; a torn suit has lost one flap
      const o = outer(sgn);
      patch(c, 'pocket', tube, leg.m('hip', 0.13), leg.m('hip', 0.235), o - 0.52, o + 0.52, lf, 0.0045, 5);
      if (!(c.torn && sgn > 0)) patch(c, 'pocket', tube, leg.m('hip', 0.118), leg.m('hip', 0.158), o - 0.56, o + 0.56, (_k, th, tt) => fit(th, tt) + 0.004, 0.002, 3);
      // doubled knees, a reflective band below them, a stitched hem
      patch(c, 'pocket', tube, leg.m('knee', -0.075), leg.m('knee', 0.07), FRONT - 0.85, FRONT + 0.85, lf, 0.0022, 8);
      const b0 = leg.m('knee', 0.11);
      band(c, 'band', tube, b0, b0 + 0.03 / L, 0, 0, { steps: 3, offset: (k, th, tt) => fit(th, tt) + 0.0008 + 0.0012 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
      if (!c.ragged) band(c, 'main', tube, end - 0.03 / L, end + 0.002 / L, LAYER.bottom + 0.0055, 0.002);
    });
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(c.t.legL.m('ankle', -0.03))],
});

// ---- a suit against what is in the air ------------------------------------------------

const HAZMAT = {
  main: { label: 'Suit', color: '#e2c21f', kind: 'rubber' as const },
  tape: { label: 'Taped seams', color: '#4a4d52', kind: 'rubber' as const },
  seal: { label: 'Collar & cuffs', color: '#22242a', kind: 'rubber' as const },
  ink: INK,
};
const hazmatEnd = (c: Ctx) => c.t.legL.m('ankle', -0.03);
/** A strip of tape lying on a tube, between two heights at one angle or round it between two angles. */
const taped = (c: Ctx, tube: Parameters<Ctx['loft']>[1], t0: number, t1: number, th0: number, th1: number, off: Fit, cols = 2) =>
  c.loft('tape', tube, { from: Math.min(t0, t1), to: Math.max(t0, t1), theta: [th0, th1], rows: 12, cols, offset: (_k, th, tt) => off(th, tt) + 0.0009 });

registerPart({
  id: 'hazmat',
  slot: 'top',
  ...filed('modern scifi wasteland'),
  label: 'Hazard suit top',
  about: 'The top of a loose sealed suit of coated cloth: a storm flap taped down over the zip, a high collar ring, every seam taped and the cuffs sealed at the wrist, gathered on elastic at the waist: a spill, a plague ward, a reactor hall, a crime scene. Wear the hazard suit legs and hood with it.',
  walks: ['labourer', 'learned', 'guard'],
  tags: ['ease', 'sleeves', 'onepiece'],
  channels: HAZMAT,
  build(c) {
    const t = c.t.torso, L = t.length, arm = c.t.armL, AL = arm.length, O = LAYER.top + 0.004, ease = torsoEase(c, 0.5);
    const w = t.m('waist');
    // baggy over whatever is under it, pulled in a little where the elastic is
    const fit: Fit = (th, tt) => O + ease(th, tt) + 0.008 * smoothstep(t.m('chest', -0.01), t.m('chest', -0.1), tt) - 0.006 * Math.exp(-Math.pow(((tt - w) * L) / 0.03, 2));
    const hem = t.m('hips', 0.012);
    const neck: Line = (th) => t.m('neckBase', -0.006 - 0.008 * near(th, FRONT, 1.2));
    bodice(c, 'main', hem, neck, (_k, th, tt) => fit(th, tt));
    c.loft('seal', 'torso', { from: (th) => neck(th) - 0.012 / L, to: (th) => neck(th) + 0.028 / L, steps: 4, lipEnd: 0.004, offset: (k) => O + 0.001 + 0.004 * Math.sin(Math.PI * k) });
    // the storm flap over the zip, taped down both edges; a torn suit has it hanging open at the top
    const top = neck(FRONT) - (c.torn ? 0.09 : 0.014) / L;
    c.loft('main', 'torso', { from: hem + 0.004 / L, to: top, theta: [FRONT - 0.1, FRONT + 0.1], rows: 14, cols: 4, lipStart: 0.002, lipEnd: 0.002, offset: (_k, th, tt) => fit(th, tt) + 0.0026 });
    for (const s of [1, -1]) taped(c, 'torso', hem + 0.004 / L, top, FRONT + s * 0.1 - 0.035, FRONT + s * 0.1 + 0.035, (th, tt) => fit(th, tt) + 0.0022);
    // tape over the shoulder seams and the side seams, and a blank label on the breast
    for (const a of [0, Math.PI]) taped(c, 'torso', hem + 0.01 / L, t.m('chest', -0.07), a - 0.04, a + 0.04, fit);
    if (!c.ragged) patch(c, 'seal', 'torso', t.m('chest', -0.06), t.m('chest', -0.005), FRONT + 0.34, FRONT + 0.68, (_k, th, tt) => fit(th, tt), 0.0016, 4);
    const gathers: [number, number, number, number][] = [];
    for (let i = 0; i < 16; i++) {
      const a = (i + 0.5) * (TAU / 16);
      if (Math.abs(angDiff(a, FRONT)) < 0.2) continue;
      gathers.push([w + 0.012 / L, w + (0.034 + 0.012 * (i % 3)) / L, a, a + 0.03], [w - 0.012 / L, w - (0.034 + 0.012 * ((i + 1) % 3)) / L, a + 0.08, a + 0.05]);
    }
    strokes(c, 'ink', 'torso', (th, tt) => fit(th, tt) + 0.0005, gathers, { width: 0.0019 });
    bodyLines(c, 'ink', fit, hem, { front: 0.9, back: false });
    const wrist = arm.m('wrist', -0.006);
    const sl = fitted(c, O - 0.001, { tight: 0.001, slack: 0.014, folds: 0.006 });
    fittedSleeves(c, 'main', wrist, sl, { ink: 'ink', neck });
    c.sides((side) => {
      const tube = c.tube('arm', side);
      band(c, 'seal', tube, wrist - 0.04 / AL, wrist + 0.002 / AL, 0, 0, { steps: 3, offset: (k, th, tt) => sl(th, tt) + 0.0008 + 0.002 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
      taped(c, tube, wrist - 0.062 / AL, wrist - 0.04 / AL, 0, TAU, sl, 16);
      taped(c, tube, arm.m('bicep', -0.02), arm.m('bicep', 0.0), 0, TAU, sl, 16);
    });
  },
  covers: (c) => [torsoCover(c, c.t.torso.m('hips', 0.012), c.t.torso.m('collar', -0.01)), ...armCover(c.t.armL.m('wrist', -0.006))],
});

registerPart({
  id: 'stethoscope',
  slot: 'neck',
  ...filed('modern scifi wasteland'),
  label: 'Stethoscope',
  about: 'A stethoscope slung round the back of the neck, the chest piece down one side and the ear tubes down the other; doctors, nurses, ship and field medics.',
  walks: ['learned'],
  channels: {
    main: { label: 'Tubing', color: '#22252b', kind: 'rubber' },
    metal: { label: 'Chest piece & ear tubes', color: '#b9bdc2', kind: 'metal' },
    tips: { label: 'Ear tips & diaphragm', color: '#e6e2d6', kind: 'plastic' },
  },
  build(c) {
    // laid round the nape, its two ends hanging down the front by their own weight
    const l = loop(c, { low: c.d.shoulderY - 0.1, r: 0.006, heavy: 3, n: 36, open: 0.15 }), n = l.pts.length;
    drawLoop(c, 'main', l, 0.0046);
    const R = l.pts[0], Lf = l.pts[n - 1], hr = drop(c, R, 0.14, 0.006), hl = drop(c, Lf, 0.09, 0.006);
    const at = (p: Vector3, h: typeof hr, x: number, y: number, z = 0) => p.clone().addScaledVector(h.down, y).addScaledVector(h.n, z).add(new Vector3(x, 0, 0));
    // the chest piece on the left: a stem, a drum, the pale diaphragm facing out (lost from a torn one)
    if (!c.torn) {
      const s = hangs(c, Lf), p = at(Lf, hl, 0, 0.05, 0.002);
      sweep(c.m('metal'), [at(Lf, hl, 0, -0.004), at(Lf, hl, 0, 0.022), at(Lf, hl, 0, 0.04, 0.004)], 0.0032, s, { cols: 5, caps: true });
      lathe(c.m('metal'), [[0, 0], [0.55, 0], [1, 0.25], [1, 0.8], [0.88, 1], [0, 1]], stand(p, hl.n, [0.023, 0.012, 0.023]), s, { cols: 14 });
      lathe(c.m('tips'), [[0, 0.9], [0.8, 0.9], [0.74, 1.1], [0, 1.14]], stand(p, hl.n, [0.023, 0.012, 0.023]), s, { cols: 14 });
    }
    // the ear tubes on the right: sprung apart from a yoke, bent in at the tips
    const s = hangs(c, R);
    for (const k of [1, -1]) {
      if (c.ragged && k < 0) continue;
      const w = 0.026 * k;
      sweep(c.m('metal'), [at(R, hr, 0, -0.004), at(R, hr, 0.3 * w, 0.024), at(R, hr, w, 0.072), at(R, hr, 0.98 * w, 0.1, 0.002)], 0.0034, s, { cols: 5, caps: true });
      ball(c.m('tips'), facing(at(R, hr, 0.88 * w, 0.108, 0.003), Y, 0.008), s, { rows: 5, cols: 8 });
    }
  },
});

registerPart({
  id: 'hazmat',
  slot: 'bottom',
  ...filed('modern scifi wasteland'),
  label: 'Hazard suit legs',
  about: 'The legs of the hazard suit: loose coated cloth to the ankle, taped down the outside of each leg and round the knee, with a sealed cuff that goes over the boot.',
  walks: ['labourer', 'learned', 'guard'],
  tags: ['bulky', 'onepiece'],
  channels: HAZMAT,
  build(c) {
    const B = LAYER.bottom + 0.001, leg = c.t.legL, LL = leg.length;
    seat(c, 'main', B + 0.004);
    const end = hazmatEnd(c), knee = leg.m('knee', 0.01), fold = creases(leg, knee, BACK, 0.005);
    const off: Fit = (th, t) => B + 0.008 + 0.007 * smoothstep(0, knee, t) + 0.002 * Math.sin(th * 3 + t * 9) + (t > 0 ? fold(th, t) : 0);
    trouserLegs(c, 'main', end, (_k, th, t) => off(th, t), 0.005, finer(leg, knee, 28, 0.14), c.torn);
    c.sides((side, sgn) => {
      const tube = c.tube('leg', side), o = outer(sgn);
      legLines(c, 'ink', tube, sgn, off, end, { stack: true });
      taped(c, tube, leg.m('knee', -0.24), end - 0.05 / LL, o - 0.07, o + 0.07, off);
      if (!c.ragged) taped(c, tube, leg.m('knee', 0.07), leg.m('knee', 0.095), 0, TAU, off, 18);
      band(c, 'seal', tube, end - 0.045 / LL, end + 0.002 / LL, 0, 0, { steps: 3, offset: (k, th, t) => off(th, t) + 0.0008 + 0.002 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
    });
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(hazmatEnd(c))],
});

registerPart({
  id: 'hazmathood',
  slot: 'hat',
  ...filed('modern scifi wasteland'),
  label: 'Hazard hood',
  about: 'The hood of the hazard suit: coated cloth over the whole head and down onto the collar, with a wide clear window taped in before the face and a round filter low at one side of it.',
  walks: ['labourer', 'learned', 'guard'],
  channels: { main: HAZMAT.main, tape: HAZMAT.tape, visor: { label: 'Window', color: '#bfe3ea', kind: 'glass', opacity: 0.34 }, filter: { label: 'Filter', color: '#22242a', kind: 'rubber' }, ink: INK },
  hat: { hair: 'hide', line: 0.7, hidesEars: true },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), line = lineOf(c), g = gapOf(c, line - 0.03) + 0.012 * hs;
    const W = 0.92, TOP = 0.74, LOW = 0.27;
    // it stands off the head and hangs in a few folds: over the crown, down to the collar all round, open only for the window
    const loose = (k: number, th: number) => g + 0.006 * hs * Math.sin(th * 5 + 1) * (1 - k) + (0.03 - 0.014 * near(th, FRONT, 1.4)) * hs * Math.pow(1 - k, 1.5);
    const inWin = (th: number) => smoothstep(0, 0.22, near(th, FRONT, W + 0.14));
    dome(c, 'main', (th) => lerp(0.04, TOP, inWin(th)), loose, undefined, 44, 22);
    c.loft('main', 'head', { from: 0.0, to: LOW, theta: [FRONT - W - 0.14, FRONT + W + 0.14], rows: 6, cols: 22, lipEnd: 0.003, offset: (k, th) => g + 0.02 * hs * near(th, FRONT, 1.2) * (1 - 0.4 * k) });
    // its skirt, lying on the collar and the shoulders behind and at the sides
    const t = c.t.torso, nb = (d: number) => t.m('neckBase', d);
    c.loft('main', 'torso', { from: nb(-0.035), to: nb(0.09), theta: [FRONT + 0.8, FRONT + TAU - 0.8], rows: 6, cols: 26, lipStart: 0.004, offset: (k, th) => LAYER.outer + 0.006 + 0.012 * (1 - k) + 0.003 * Math.sin(th * 7) * (1 - k) });
    const win = (th: number) => g + 0.016 * hs * Math.pow(near(th, FRONT, 1.3), 0.7);
    c.loft('visor', 'head', { from: LOW - 0.01, to: TOP + 0.01, theta: [FRONT - W - 0.04, FRONT + W + 0.04], rows: 8, cols: 20, offset: (_k, th) => win(th) });
    // the tape round the window
    const r = 0.0048 * hs;
    for (const tt of [LOW, TOP]) piping(c, 'tape', 'head', (f) => [tt, FRONT - W + 2 * W * f], (th) => win(th) + 0.002, r, 20, 4);
    for (const s of [1, -1]) piping(c, 'tape', 'head', (f) => [lerp(LOW, TOP, f), FRONT + s * W], (th) => win(th) + 0.002, r, 8, 4);
    if (c.torn) return;
    // the filter: a short drum on the cheek of the hood
    const at = onHead(c, LOW - 0.08, FRONT + 0.5, (g + 0.022 * hs) / hs);
    lathe(c.m('filter'), [[0, 0.02], [0.9, 0.02], [1, 0.016], [1, 0], [0.8, -0.006], [0.8, -0.02], [0, -0.02]].map(([x, y]) => [x * 0.026 * hs, y * hs] as [number, number]), facing(at.p, at.n), hd, { cols: 12 });
  },
});

// ---- a vest full of pockets -------------------------------------------------------

registerPart({
  id: 'workvest',
  slot: 'harness',
  ...filed('modern scifi wasteland'),
  label: 'Utility vest',
  about: 'A sleeveless vest covered in pockets, worn open over anything, with reflective strips; technicians, surveyors, loaders, fishers.',
  walks: ['labourer', 'townsfolk', 'traveller', 'learned'],
  channels: {
    main: { label: 'Shell', color: '#6d7466', kind: 'cloth' },
    pocket: { label: 'Pockets', color: '#5a6055', kind: 'cloth' },
    trim: { label: 'Binding', color: '#2c2f2b', kind: 'cloth' },
    band: { label: 'Reflective strips', color: '#d9dde0', kind: 'plastic' },
    metal: { label: 'Snaps & ring', color: '#a9adb3', kind: 'metal' },
  },
  build(c) {
    const t = c.t.torso;
    const L = t.length;
    const d = c.d;
    const ease = topEase(c);
    const G = topGap(c) + 0.0045;
    // cut away for the arms and to a V at the neck, worn open
    const line: Line = (th) => t.m('collar', 0.012 - 0.125 * (near(th, 0, 1.0) + near(th, Math.PI, 1.0)) - 0.1 * Math.max(0, 1 - Math.abs(angDiff(th, FRONT)) / 0.8) - 0.012 * near(th, BACK, 0.9));
    const fit: Fit = (th, tt) => G + ease(th, tt) + 0.007 * (near(th, 0, 1.25) + near(th, Math.PI, 1.25)) * smoothstep(t.m('chest', -0.02), t.m('chest', 0.05), tt);
    const open = 0.1;
    const sweepAll: [number, number] = [FRONT + open, FRONT + TAU - open];
    const hem = t.m('belt', 0.025);
    c.loft('main', 'torso', { from: hem, to: line, theta: sweepAll, offset: (_k, th, tt) => fit(th, tt), lipStart: 0.006, lipEnd: 0.006, rows: 34 });
    frontEdges(c, 'trim', hem, line, open, G + 0.0006, Math.max(0, topGap(c) - 0.003), ease);
    // bound all round
    c.loft('trim', 'torso', { from: (th) => line(th) - 0.01 / L, to: (th) => line(th) + 0.003 / L, theta: sweepAll, steps: 3, offset: (k, th, tt) => fit(th, tt) + 0.0006 + 0.0016 * Math.sin(Math.PI * k) });
    band(c, 'trim', 'torso', hem, hem + 0.012 / L, 0, 0, { theta: sweepAll, steps: 3, offset: (k, th, tt) => fit(th, tt) + 0.0006 + 0.0016 * Math.sin(Math.PI * k) });
    // a reflective strip across the shoulder blades and one on each side of the chest
    const strip = (y0: number, y1: number, a0: number, a1: number) => c.loft('band', 'torso', { from: t.tOf(y0), to: t.tOf(y1), theta: [a0, a1], steps: 3, cols: Math.max(4, Math.round(((a1 - a0) / TAU) * 44)), offset: (k, th, tt) => fit(th, tt) + 0.0008 + 0.0012 * Math.sqrt(Math.max(0, Math.sin(Math.PI * k))) });
    strip(d.chestY + 0.02, d.chestY + 0.05, BACK - 1.0, BACK + 1.0);
    for (const s of [1, -1]) if (!(c.torn && s < 0)) strip(d.chestY + 0.035, d.chestY + 0.06, Math.min(FRONT + s * 0.2, FRONT + s * 0.78), Math.max(FRONT + s * 0.2, FRONT + s * 0.78));
    // pockets: two bellows pouches low down, one on the chest, a flat map pocket on the back
    const sk = torsoSkin(c);
    const place = (th: number, y: number, w: number, h: number, dep: number) => {
      const a = onTorso(c, th, y, fit(th, t.tOf(y)) + dep * 0.12);
      pouch(c, 'pocket', 'pocket', 'metal', a, Y, w, h, dep, sk(a.p).slice() as Skin);
    };
    const low = t.sOf(hem) + 0.062;
    for (const s of [1, -1]) if (!(c.torn && s > 0)) place(FRONT + s * 0.52, low, 0.085, 0.085, 0.022);
    place(FRONT - 0.47, d.chestY - 0.03, 0.07, 0.07, 0.018);
    patch(c, 'pocket', 'torso', t.tOf(low - 0.045), t.tOf(d.chestY - 0.02), BACK - 0.72, BACK + 0.72, (_k, th, tt) => fit(th, tt), 0.003, 6);
    rings(c, 'trim', 'torso', [t.tOf(d.chestY - 0.03)], (th, tt) => fit(th, tt) + 0.0034, 0.0016, BACK - 0.68, BACK + 0.68);
    // a ring on the right of the chest to clip things to
    const r = onTorso(c, FRONT + 0.47, d.chestY - 0.015, fit(FRONT + 0.47, t.tOf(d.chestY - 0.015)) + 0.003);
    box(c.m('trim'), frame(r, Y), [0.018, 0.03, 0.003], sk(r.p).slice() as Skin);
    box(c.m('metal'), frame({ p: r.p.clone().add(new Vector3(0, -0.02, 0)), n: r.n }, Y, 0.002), [0.022, 0.016, 0.004], sk(r.p).slice() as Skin);
  },
});

const _p = new Vector3();
const _n = new Vector3();

// ---- ordinary people --------------------------------------------------------------

/** One of the people who keep a town or a station running: the world and walk of life, a line about them, the config. */
export interface EverydayPreset {
  theme: Theme;
  walk: Walk;
  about: string;
  config: FlexoidConfig;
}

/**
 * Ordinary people, dressed from their own world only. They say who they are with `age`, `build` and `frame`
 * and leave the sliders alone, which is the way to write a townsperson.
 */
export const EVERYDAY_PRESETS: Record<string, EverydayPreset> = {
  Banker: {
    theme: H,
    walk: 'gentry',
    about: 'A stout banker of the age of steam in a dark frock coat and a bowler hat, who has never once been in a hurry.',
    config: {
      features: 'heavy',
      age: 'adult',
      build: 'heavy',
      frame: 'masculine',
      condition: 'pristine',
      colors: { skin: '#eec1a0', hair: '#5a4a3a', eyes: '#56708c' },
      face: { brows: 'thick', mouth: 'frown', lines: 'light' },
      parts: {
        hair: 'balding',
        beard: 'moustache',
        hat: 'bowler',
        top: { id: 'coat', colors: { main: '#26262b' } },
        bottom: { id: 'trousers', colors: { main: '#3a3a40' } },
        boots: 'lowshoes',
        neck: 'jabot',
      },
    },
  },
  Miller: {
    theme: H,
    walk: 'labourer',
    about: 'A stout miller, floured to the elbows, in a bib apron and a flat cap.',
    config: {
      features: 'round',
      age: 'adult',
      build: 'heavy',
      frame: 'masculine',
      condition: 'worn',
      colors: { skin: '#eec1a0', hair: '#b0733a', eyes: '#56708c' },
      face: { brows: 'thick', mouth: 'smile', stubble: 'light' },
      parts: {
        hair: 'balding',
        beard: 'chops',
        hat: { id: 'flatcap', colors: { main: '#bdb39c', brim: '#a89e88' } },
        top: { id: 'peasant', colors: { main: '#e2dccb', jerkin: '#8a6b47' } },
        bottom: { id: 'breeches', colors: { main: '#6e5a44' } },
        boots: 'buckled',
        harness: 'apron',
        hip: 'pouches',
      },
    },
  },
  Pitman: {
    theme: H,
    walk: 'labourer',
    about: 'A coal miner coming off shift, black to the eyes: a cloth cap with an oil lamp hooked on its front, a waistcoat over rolled sleeves, heavy boots.',
    config: {
      features: 'broad',
      age: 'adult',
      build: 'slight',
      frame: 'masculine',
      condition: 'ragged',
      colors: { skin: '#e3b596', hair: '#2e2620', eyes: '#6d8296' },
      face: { brows: 'thick', mouth: 'neutral', stubble: 'heavy' },
      parts: {
        hair: 'short',
        beard: 'moustache',
        hat: 'minerscap',
        top: { id: 'vest', colors: { main: '#3d3a36', shirt: '#b9b2a2' } },
        bottom: { id: 'trousers', colors: { main: '#4a443c' } },
        boots: { id: 'workboots', colors: { main: '#2b241d' } },
        neck: { id: 'bandana', colors: { main: '#8a2f28' } },
      },
    },
  },
  Farmer: {
    theme: H,
    walk: 'labourer',
    about: 'A farm woman in a straw hat, a laced shirt, a long skirt and a waist apron, a kerchief at her throat.',
    config: {
      features: 'broad',
      age: 'adult',
      build: 'average',
      frame: 'feminine',
      condition: 'worn',
      colors: { skin: '#d39c75', hair: '#3a2618', eyes: '#4a3222' },
      face: { mouth: 'smile', brows: 'soft' },
      parts: {
        hair: 'ponytail',
        hat: 'straw',
        top: { id: 'peasant', colors: { main: '#d8cfb4', jerkin: '#5f7045' } },
        bottom: { id: 'longskirt', colors: { main: '#7a5a3c' } },
        boots: 'ankle',
        harness: { id: 'waistapron', colors: { main: '#c9c0a6' } },
        neck: { id: 'bandana', colors: { main: '#a8433a' } },
      },
    },
  },
  Smith: {
    theme: H,
    walk: 'labourer',
    about: 'A blacksmith stripped to a leather apron, thick-armed and bearded, bracers on his forearms.',
    config: {
      features: 'square',
      age: 'adult',
      build: 'heavy',
      frame: 'masculine',
      condition: 'worn',
      body: { arms: 1.22, shoulders: 1.06 },
      colors: { skin: '#96603f', hair: '#16110e', eyes: '#3a2618' },
      face: { brows: 'thick', mouth: 'neutral', lines: 'heavy' },
      parts: {
        hair: 'buzz',
        beard: 'full',
        bottom: { id: 'breeches', colors: { main: '#4a4038' } },
        boots: 'tall',
        gloves: 'bracers',
        harness: 'smithapron',
        belt: 'heavy',
      },
    },
  },
  Innkeeper: {
    theme: H,
    walk: 'townsfolk',
    about: 'A broad, cheerful innkeeper in a waistcoat and a long skirt, an apron tied over them and a purse at her belt.',
    config: {
      features: 'round',
      age: 'adult',
      build: 'heavy',
      frame: 'feminine',
      condition: 'pristine',
      colors: { skin: '#f6d7c0', hair: '#7a4a26', eyes: '#4d7a4a' },
      face: { mouth: 'smile', brows: 'soft' },
      parts: {
        hair: 'bun',
        top: { id: 'vest', colors: { main: '#6b2f3a', shirt: '#efe8d8' } },
        bottom: { id: 'longskirt', colors: { main: '#3f4a5c' } },
        boots: 'buckled',
        harness: 'waistapron',
        hip: 'pouches',
      },
    },
  },
  Carter: {
    theme: H,
    walk: 'traveller',
    about: 'An old carter, thin and bent, in a patched tunic, a flat cap and a scarf, a lantern at his belt.',
    config: {
      features: 'lean',
      age: 'elder',
      build: 'slight',
      frame: 'masculine',
      condition: 'ragged',
      colors: { skin: '#b97d56', eyes: '#6b5a3a' },
      face: { brows: 'worried', mouth: 'neutral' },
      parts: {
        hair: 'short',
        beard: 'moustache',
        hat: 'flatcap',
        top: { id: 'tunic', colors: { main: '#5c6b4a' } },
        bottom: { id: 'breeches', colors: { main: '#5a4a3a' } },
        boots: 'tall',
        gloves: 'short',
        neck: { id: 'scarf', colors: { main: '#8a3f32' } },
        hip: 'lantern',
        wear: 'patched',
      },
    },
  },
  Technician: {
    theme: S,
    walk: 'labourer',
    about: 'A station technician in a work coverall and a vest of pockets, a tool belt, a utility cap and safety glasses.',
    config: {
      features: 'round',
      age: 'adult',
      build: 'average',
      frame: 'feminine',
      condition: 'worn',
      colors: { skin: '#70442b', hair: '#16110e', eyes: '#3a2618' },
      face: { brows: 'soft', mouth: 'neutral' },
      parts: {
        hair: 'bun',
        hat: 'utilitycap',
        glasses: 'safety',
        top: 'coverall',
        bottom: 'coverall',
        boots: 'workboots',
        gloves: 'work',
        harness: 'workvest',
        belt: 'toolbelt',
        hip: 'tools',
      },
    },
  },
  Tender: {
    theme: S,
    walk: 'labourer',
    about: 'An old hydroponics tender in a green crew jumpsuit and a stained apron, gloves on, a tablet at her hip.',
    config: {
      features: 'lean',
      age: 'elder',
      build: 'average',
      frame: 'feminine',
      condition: 'worn',
      colors: { skin: '#e8b592', hair: '#f3efe6', eyes: '#4d7a4a' },
      face: { mouth: 'smile', brows: 'soft' },
      parts: {
        hair: 'bob',
        top: { id: 'jumpsuit', colors: { main: '#6f8f5a', panel: '#3f5a3a' } },
        bottom: { id: 'jumpsuit', colors: { main: '#6f8f5a', panel: '#3f5a3a' } },
        boots: 'runner',
        gloves: 'work',
        harness: { id: 'apron', colors: { main: '#b9b89a', tie: '#8f8e74', pocket: '#aead90' } },
        hip: 'datapad',
      },
    },
  },
  Medic: {
    theme: S,
    walk: 'learned',
    about: 'A slight young medic in scrubs, examination gloves on, a pass round his neck and a display at one eye.',
    config: {
      features: 'long',
      age: 'adult',
      build: 'slight',
      frame: 'masculine',
      condition: 'pristine',
      colors: { skin: '#d39c75', hair: '#d9a760', eyes: '#56708c' },
      face: { brows: 'thin', mouth: 'neutral' },
      parts: {
        hair: 'short',
        glasses: 'hud',
        top: 'scrubs',
        bottom: { id: 'slacks', colors: { main: '#42857f' } },
        boots: 'runner',
        gloves: 'latex',
        neck: 'lanyard',
        arms: 'wristcomp',
        hip: 'datapad',
      },
    },
  },
  Clerk: {
    theme: S,
    walk: 'townsfolk',
    about: 'A heavy, balding records clerk in a grey crew jumpsuit, a headset on and a slate at his hip.',
    config: {
      features: 'heavy',
      age: 'adult',
      build: 'heavy',
      frame: 'masculine',
      condition: 'pristine',
      colors: { skin: '#4c2d1c', hair: '#16110e', eyes: '#3a2618' },
      face: { brows: 'soft', mouth: 'neutral', eyes: 'sleepy' },
      parts: {
        hair: 'balding',
        beard: 'goatee',
        hat: 'commset',
        top: { id: 'jumpsuit', colors: { main: '#8a8f96', panel: '#4a4f57' } },
        bottom: { id: 'jumpsuit', colors: { main: '#8a8f96', panel: '#4a4f57' } },
        boots: 'runner',
        neck: 'lanyard',
        hip: 'datapad',
      },
    },
  },
  Hauler: {
    theme: S,
    walk: 'labourer',
    about: 'A cargo hauler in an orange coverall under a lifting frame, hard hat, knee pads and heavy gloves.',
    config: {
      features: 'square',
      age: 'adult',
      build: 'athletic',
      frame: 'masculine',
      condition: 'worn',
      colors: { skin: '#b97d56', hair: '#3a2618', eyes: '#4a3222' },
      face: { brows: 'thick', mouth: 'neutral', stubble: 'heavy' },
      parts: {
        hair: 'buzz',
        hat: 'hardhat',
        top: { id: 'coverall', colors: { main: '#c9742b', pocket: '#a85f22' } },
        bottom: { id: 'coverall', colors: { main: '#c9742b', pocket: '#a85f22' } },
        boots: 'magboots',
        gloves: 'work',
        harness: 'exoframe',
        legs: 'kneepads',
        belt: 'utility',
        wear: 'battered',
      },
    },
  },
  Shopkeeper: {
    theme: M,
    walk: 'townsfolk',
    about: 'An elderly grocer, balding, with a moustache and round glasses, a green apron over shirt and trousers.',
    config: {
      features: 'round',
      age: 'elder',
      build: 'average',
      frame: 'masculine',
      condition: 'pristine',
      colors: { skin: '#eec1a0', eyes: '#6f7a80' },
      face: { mouth: 'smile', brows: 'thick' },
      parts: {
        hair: 'balding',
        beard: 'moustache',
        glasses: 'round',
        top: { id: 'shirt', colors: { main: '#dfe6ee' } },
        bottom: { id: 'slacks', colors: { main: '#4a4640' } },
        boots: 'oxfords',
        harness: { id: 'apron', colors: { main: '#3f5a45', tie: '#2f4434', pocket: '#37503d' } },
        arms: 'watch',
      },
    },
  },
  Surgeon: {
    theme: M,
    walk: 'learned',
    about: 'A surgeon scrubbed and gowned for the theatre: a green gown tied at the back, a cap, a mask, thin gloves, hands held where they touch nothing.',
    config: {
      features: 'long',
      age: 'adult',
      build: 'average',
      frame: 'masculine',
      condition: 'pristine',
      colors: { skin: '#c99a72', hair: '#2a2422', eyes: '#3a4a5a' },
      face: { mouth: 'neutral', brows: 'thick', lines: 'light' },
      parts: {
        hair: 'short',
        hat: 'scrubcap',
        mask: { id: 'surgical', colors: { main: '#bfe0dc' } },
        top: 'surgeongown',
        bottom: { id: 'slacks', colors: { main: '#4f9d98' } },
        boots: { id: 'sneakers', colors: { main: '#f1efe8' } },
        gloves: { id: 'latex', colors: { main: '#e9e2c8' } },
      },
    },
  },
  Cleaner: {
    theme: M,
    walk: 'labourer',
    about: 'A cleaner on the early shift: a blue tabard bound in white over a polo shirt, dark trousers, trainers, rubber gloves and a headband.',
    config: {
      features: 'round',
      age: 'adult',
      build: 'average',
      frame: 'feminine',
      colors: { skin: '#b9825c', hair: '#2a1d14', eyes: '#3a2618' },
      face: { mouth: 'neutral', brows: 'thin', lines: 'light' },
      parts: {
        hair: 'bun',
        hat: { id: 'headband', colors: { main: '#e6e9ec' } },
        top: { id: 'polo', colors: { main: '#d9dde0' } },
        bottom: { id: 'slacks', colors: { main: '#2b2e33' } },
        boots: 'sneakers',
        harness: 'tabard',
        gloves: { id: 'latex', colors: { main: '#e0c23a' } },
      },
    },
  },
  Postie: {
    theme: M,
    walk: 'traveller',
    about: 'A postal carrier on the round: a cap, a pale uniform shirt with shoulder straps, shorts in any weather, trainers and a bag across the body.',
    config: {
      features: 'long',
      age: 'adult',
      build: 'slight',
      frame: 'masculine',
      colors: { skin: '#e0b18c', hair: '#8a5a32', eyes: '#3a4a5a' },
      face: { brows: 'thin', mouth: 'smile' },
      parts: {
        hair: 'short',
        hat: { id: 'cap', colors: { main: '#27405e', brim: '#1f334b' } },
        top: { id: 'dutyshirt', colors: { main: '#a9c1dc', trim: '#8fa9c6' } },
        bottom: { id: 'shorts', colors: { main: '#27405e', band: '#1f334b' } },
        boots: 'sneakers',
        back: { id: 'messenger', colors: { main: '#a8322c', flap: '#8c2a25' } },
        arms: 'watch',
      },
    },
  },
  Airliner: {
    theme: M,
    walk: 'gentry',
    about: 'An airline captain walking to the gate: a peaked cap with a gold band, a white shirt with dark shoulder straps, a dark tie, navy trousers and polished shoes.',
    config: {
      features: 'square',
      age: 'adult',
      build: 'average',
      frame: 'masculine',
      colors: { skin: '#c99a72', hair: '#5a5a5c', eyes: '#3a4a5a' },
      face: { brows: 'thick', mouth: 'smile', lines: 'light' },
      parts: {
        hair: 'short',
        hat: { id: 'peaked', colors: { main: '#1b2238', panel: '#c9a44a' } },
        top: { id: 'dutyshirt', colors: { main: '#eef0f2', trim: '#1b2238' } },
        bottom: { id: 'slacks', colors: { main: '#1b2238' } },
        boots: { id: 'oxfords', colors: { main: '#17181b' } },
        neck: { id: 'tie', colors: { main: '#1b2238' } },
        arms: 'watch',
      },
    },
  },
  Doctor: {
    theme: M,
    walk: 'learned',
    about: 'A family doctor at the end of a long surgery: a white coat over a shirt, round glasses, a stethoscope slung round her neck.',
    config: {
      features: 'long',
      age: 'adult',
      build: 'average',
      frame: 'feminine',
      condition: 'pristine',
      colors: { skin: '#e8c3a4', hair: '#6b4a2e', eyes: '#4d6a4a' },
      face: { lashes: 'full', mouth: 'neutral', brows: 'thin' },
      parts: {
        hair: 'bob',
        glasses: 'round',
        top: { id: 'labcoat', colors: { shirt: '#8fb0c9' } },
        bottom: { id: 'slacks', colors: { main: '#3a3f4a' } },
        boots: { id: 'loafers', colors: { main: '#3a2a20' } },
        neck: 'stethoscope',
        arms: 'watch',
      },
    },
  },
  Nurse: {
    theme: M,
    walk: 'learned',
    about: 'A nurse in blue scrubs and trainers, hair in a bun, a pass round her neck and a watch on her wrist.',
    config: {
      features: 'heart',
      age: 'adult',
      build: 'average',
      frame: 'feminine',
      condition: 'pristine',
      colors: { skin: '#96603f', hair: '#16110e', eyes: '#3a2618' },
      face: { mouth: 'smile', brows: 'thin' },
      parts: {
        hair: 'bun',
        top: { id: 'scrubs', colors: { main: '#5b8fc7', trim: '#4a78a8' } },
        bottom: { id: 'slacks', colors: { main: '#4f7fb3' } },
        boots: 'sneakers',
        neck: 'lanyard',
        arms: 'watch',
      },
    },
  },
  Driver: {
    theme: M,
    walk: 'labourer',
    about: 'A heavy-set lorry driver in a checked overshirt, jeans, a cap and sunglasses, keys on his belt.',
    config: {
      features: 'heavy',
      age: 'adult',
      build: 'heavy',
      frame: 'masculine',
      condition: 'worn',
      colors: { skin: '#e8b592', hair: '#7a4a26', eyes: '#56708c' },
      face: { brows: 'thick', mouth: 'neutral', stubble: 'heavy' },
      parts: {
        hair: 'short',
        hat: 'cap',
        glasses: 'aviator',
        top: 'flannel',
        bottom: 'jeans',
        boots: 'workboots',
        hip: 'keys',
        arms: 'watch',
      },
    },
  },
  Schoolkid: {
    theme: M,
    walk: 'townsfolk',
    about: 'A ten-year-old on the way to school: pigtails, a yellow hoodie, jeans, trainers and a rucksack.',
    config: {
      age: 'child',
      frame: 'feminine',
      condition: 'pristine',
      colors: { skin: '#b97d56', hair: '#3a2618', eyes: '#4a3222' },
      face: { mouth: 'smile' },
      parts: {
        hair: 'pigtails',
        top: { id: 'hoodie', colors: { main: '#d9a441' } },
        bottom: 'jeans',
        boots: 'sneakers',
        back: 'backpack',
      },
    },
  },
  Pensioner: {
    theme: M,
    walk: 'townsfolk',
    about: 'A small, stooped old woman in a sweater, a long skirt and a scarf, white hair in a bun, round glasses.',
    config: {
      features: 'long',
      age: 'elder',
      build: 'slight',
      frame: 'feminine',
      condition: 'worn',
      colors: { skin: '#f6d7c0', hair: '#f3efe6', eyes: '#56708c' },
      face: { mouth: 'smile', brows: 'thin' },
      parts: {
        hair: 'bun',
        glasses: 'round',
        top: { id: 'longsleeve', colors: { main: '#8a5a6b' } },
        bottom: { id: 'longskirt', colors: { main: '#4f4a44' } },
        boots: 'ankle',
        neck: { id: 'scarf', colors: { main: '#5f7d95' } },
      },
    },
  },
  Trader: {
    theme: W,
    walk: 'townsfolk',
    about: 'A wasteland market trader: a big woman in a long coat and a scarf, pouches on a wrapped belt, a pack on her back.',
    config: {
      features: 'round',
      age: 'adult',
      build: 'heavy',
      frame: 'feminine',
      condition: 'worn',
      colors: { skin: '#70442b', hair: '#16110e', eyes: '#3a2618' },
      face: { brows: 'thick', mouth: 'smile' },
      parts: {
        hair: 'afro',
        glasses: 'aviator',
        top: { id: 'coat', colors: { main: '#6b5a48' } },
        bottom: 'jeans',
        boots: 'tall',
        neck: { id: 'scarf', colors: { main: '#b0733a' } },
        belt: 'wrap',
        hip: 'pouches',
        back: 'backpack',
      },
    },
  },
  Grower: {
    theme: W,
    walk: 'labourer',
    about: 'An old grower who keeps a patch of the wasteland green: straw hat, checked shirt, bib overalls, rubber boots.',
    config: {
      features: 'hawk',
      age: 'elder',
      build: 'slight',
      frame: 'masculine',
      condition: 'ragged',
      colors: { skin: '#d39c75', eyes: '#6b5a3a' },
      face: { brows: 'thick', mouth: 'neutral' },
      parts: {
        hair: 'balding',
        beard: 'full',
        hat: 'straw',
        top: 'flannel',
        bottom: 'overalls',
        boots: 'wellies',
        gloves: 'work',
        hip: 'canteen',
        wear: 'patched',
      },
    },
  },
  Cook: {
    theme: M,
    walk: 'labourer',
    about: 'A kitchen cook in whites: a double-breasted coat, a tall pleated hat, a waist apron and check-dark trousers.',
    config: {
      features: 'round',
      age: 'adult',
      build: 'heavy',
      frame: 'masculine',
      condition: 'worn',
      colors: { skin: '#e0ac86', hair: '#2a1d14', eyes: '#4a3222' },
      face: { brows: 'thick', mouth: 'smile', stubble: 'light' },
      parts: {
        hair: 'buzz',
        hat: 'toque',
        top: 'chefcoat',
        bottom: { id: 'slacks', colors: { main: '#33363c' } },
        boots: { id: 'workboots', colors: { main: '#26282b' } },
        harness: { id: 'waistapron', colors: { main: '#e9e6dc' } },
      },
    },
  },
  Baker: {
    theme: M,
    walk: 'labourer',
    about: 'A baker at four in the morning, flour to the elbows: a white cap tied at the back, a tee, a bib apron, pale trousers.',
    config: {
      features: 'round',
      age: 'adult',
      build: 'average',
      frame: 'feminine',
      condition: 'worn',
      colors: { skin: '#c98f66', hair: '#3a2418', eyes: '#3a2618' },
      face: { lashes: 'full', brows: 'soft', mouth: 'smile' },
      parts: {
        hair: 'bun',
        hat: { id: 'scrubcap', colors: { main: '#f1efe8', trim: '#e0ddd2' } },
        top: { id: 'tee', colors: { main: '#f1efe8' } },
        bottom: { id: 'slacks', colors: { main: '#cfc9b8' } },
        boots: { id: 'sneakers', colors: { main: '#e8e4da' } },
        harness: { id: 'apron', colors: { main: '#e9e6dc', tie: '#d6d2c6', pocket: '#dedacd' } },
      },
    },
  },
  Waiter: {
    theme: M,
    walk: 'townsfolk',
    about: 'A slight, quick waiter in a black waistcoat over a white shirt, a long dark apron tied at the waist.',
    config: {
      features: 'fine',
      age: 'adult',
      build: 'slight',
      frame: 'masculine',
      condition: 'pristine',
      colors: { skin: '#c9966a', hair: '#1c1512', eyes: '#3a2a1c' },
      face: { brows: 'thin', mouth: 'smile' },
      parts: {
        hair: 'quiff',
        top: { id: 'vest', colors: { main: '#1c1c20', shirt: '#f1efe8' } },
        bottom: { id: 'slacks', colors: { main: '#1c1c20' } },
        boots: { id: 'workboots', colors: { main: '#17181b' } },
        harness: { id: 'waistapron', colors: { main: '#26262b' } },
      },
    },
  },
  Watchman: {
    theme: M,
    walk: 'guard',
    about: 'A heavy night watchman at a gate: a grey uniform shirt, a peaked cap, a torch and a radio on his belt.',
    config: {
      features: 'heavy',
      age: 'adult',
      build: 'heavy',
      frame: 'masculine',
      condition: 'worn',
      colors: { skin: '#7a4a2c', hair: '#16110e', eyes: '#3a2618' },
      face: { brows: 'thick', mouth: 'neutral', eyes: 'sleepy', stubble: 'light' },
      parts: {
        hair: 'buzz',
        hat: { id: 'peaked', colors: { main: '#2b2e33' } },
        top: { id: 'dutyshirt', colors: { main: '#8d9399' } },
        bottom: { id: 'slacks', colors: { main: '#2b2e33' } },
        boots: { id: 'workboots', colors: { main: '#1b1c1f' } },
        belt: { id: 'utility', colors: { main: '#17181b', pouch: '#202227' } },
        hip: 'radio',
      },
    },
  },
  Manager: {
    theme: M,
    walk: 'townsfolk',
    about: 'Somebody who runs the floor of an office or a shop: a blazer over an open-necked shirt, chinos, polished shoes and a lanyard.',
    config: {
      features: 'even',
      age: 'adult',
      build: 'average',
      colors: { skin: '#c99a78', hair: '#3a2a1c', eyes: '#4a5a6a' },
      face: { mouth: 'smile', brows: 'thick' },
      parts: { hair: 'short', top: 'blazer', bottom: 'chinos', boots: 'oxfords', neck: 'lanyard', glasses: 'round' },
    },
  },
  Teacher: {
    theme: M,
    walk: 'learned',
    about: 'A teacher on an ordinary school day: a blouse with full sleeves tucked into dark trousers, flat shoes, hair up.',
    config: {
      features: 'fine',
      age: 'adult',
      build: 'slight',
      frame: 'feminine',
      colors: { skin: '#e0b494', hair: '#6a4a30', eyes: '#4a6a4a' },
      face: { lashes: 'full', mouth: 'smile', brows: 'thin' },
      parts: { hair: 'bun', top: 'blouse', bottom: { id: 'slacks', colors: { main: '#2c3344' } }, boots: 'oxfords' },
    },
  },
  Daytripper: {
    theme: M,
    walk: 'traveller',
    about: 'Somebody out for a day at the sea: a yellow sundress, a wide straw hat, a bag over the shoulder.',
    config: {
      features: 'round',
      age: 'adult',
      build: 'average',
      frame: 'feminine',
      colors: { skin: '#a8714a', hair: '#1c1512', eyes: '#3a2618' },
      face: { lashes: 'full', mouth: 'smile', brows: 'soft' },
      parts: { hair: 'ponytail', hat: 'straw', top: 'sundress', bottom: 'briefs', boots: 'hightops', back: 'messenger' },
    },
  },
  Warden: {
    theme: M,
    walk: 'guard',
    about: 'An air-raid warden of the last great war: a belted trench coat, a steel helmet, stout boots, and a torch on the belt.',
    config: {
      features: 'long',
      age: 'elder',
      build: 'average',
      colors: { skin: '#e0b494', hair: '#b9b3a6', eyes: '#56708c' },
      face: { mouth: 'frown', brows: 'thick', lines: 'heavy' },
      parts: { hair: 'balding', beard: 'moustache', hat: 'steelhelmet', top: { id: 'trenchcoat', colors: { main: '#4a5340', trim: '#3f4736' } }, bottom: 'slacks', boots: 'workboots', hip: 'flashlight' },
    },
  },
  Footballer: {
    theme: M,
    walk: 'performer',
    about: 'A player in the shirt of a side nobody has heard of: stripes, shorts, trainers, and a headband against the sweat.',
    config: {
      features: 'square',
      age: 'adult',
      build: 'athletic',
      colors: { skin: '#b9825a', hair: '#1c1512', eyes: '#3a2618' },
      face: { mouth: 'smile', brows: 'thick' },
      parts: { hair: 'short', hat: 'headband', top: 'jersey', bottom: { id: 'shorts', colors: { main: '#1f2328', band: '#f1efe8' } }, boots: { id: 'sneakers', colors: { main: '#1f2328', accent: '#c2302c' } } },
    },
  },
  Blackbelt: {
    theme: M,
    walk: 'performer',
    about: 'Somebody who has trained on the mat for twenty years: a heavy white jacket and trousers, bare feet, a black belt.',
    config: {
      features: 'long',
      age: 'adult',
      build: 'slight',
      frame: 'feminine',
      colors: { skin: '#e2b996', hair: '#16110e', eyes: '#2e2018' },
      face: { lashes: 'full', mouth: 'neutral', brows: 'thin' },
      parts: { hair: 'ponytail', top: 'gi', bottom: 'gipants' },
    },
  },
  Coach: {
    theme: M,
    walk: 'learned',
    about: 'The coach on the touchline: a track jacket zipped to the chin, track pants, a cap, and a whistle that is never far.',
    config: {
      features: 'round',
      age: 'elder',
      build: 'heavy',
      colors: { skin: '#d8a98a', hair: '#8f8a80', eyes: '#56708c' },
      face: { mouth: 'frown', brows: 'thick', lines: 'light' },
      parts: { hair: 'balding', hat: 'cap', top: { id: 'tracktop', colors: { main: '#1f6b4a', trim: '#174f37' } }, bottom: { id: 'joggers', colors: { main: '#2b2e33', rib: '#232629' } }, boots: 'sneakers' },
    },
  },
  Bosun: {
    theme: M,
    walk: 'labourer',
    about: 'A boatswain ashore between ships: a pea coat with the collar up over a roll-neck, a knitted cap, sea boots, and a voice that carries the length of a quay.',
    config: {
      features: 'heavy',
      age: 'adult',
      build: 'heavy',
      colors: { skin: '#c9966e', hair: '#6a6a6a', eyes: '#56708c' },
      face: { mouth: 'neutral', brows: 'thick', lines: 'light' },
      parts: { hair: 'short', beard: 'full', hat: { id: 'beanie', colors: { main: '#2b3442' } }, top: 'peacoat', bottom: { id: 'slacks', colors: { main: '#2a2d33' } }, boots: { id: 'wellies', colors: { main: '#1d1f22' } } },
    },
  },
  Rating: {
    theme: M,
    walk: 'guard',
    about: 'A rating of a navy of the last century: a serge jumper with its broad collar, bell-bottoms and a round cap with a ribbon.',
    config: {
      features: 'square',
      age: 'adult',
      build: 'athletic',
      colors: { skin: '#d9a982', hair: '#3a2a1c', eyes: '#56708c' },
      face: { mouth: 'neutral', brows: 'soft' },
      parts: { hair: 'short', hat: 'sailorcap', top: 'sailorjumper', bottom: 'bellbottoms', boots: { id: 'oxfords', colors: { main: '#17171b' } } },
    },
  },
  Conscript: {
    theme: M,
    walk: 'guard',
    about: 'A conscript of the middle of the last century: a wool field tunic, canvas webbing with its pouches, a side cap and nailed boots.',
    config: {
      features: 'round',
      age: 'adult',
      build: 'average',
      colors: { skin: '#e0b494', hair: '#6a4a2c', eyes: '#56708c' },
      face: { mouth: 'neutral', brows: 'soft' },
      parts: { hair: 'short', hat: 'sidecap', top: 'fieldtunic', bottom: { id: 'slacks', colors: { main: '#6b6a47' } }, boots: 'combat', harness: 'webbing' },
    },
  },
  Sentry: {
    theme: M,
    walk: 'guard',
    about: 'A sentry on a winter night: a greatcoat with its collar up, a steel helmet, a scarf, thick gloves, and a long wait for the relief.',
    config: {
      features: 'long',
      age: 'adult',
      build: 'heavy',
      colors: { skin: '#d8a98a', hair: '#2a1c12', eyes: '#4a3222' },
      face: { mouth: 'frown', brows: 'thick', stubble: 'light' },
      parts: { hair: 'short', hat: 'steelhelmet', top: 'greatcoat', bottom: { id: 'slacks', colors: { main: '#5a6068' } }, boots: 'combat', neck: 'scarf', gloves: 'short', harness: 'webbing' },
    },
  },
  Commuter: {
    theme: M,
    walk: 'townsfolk',
    about: 'A commuter on a cold morning: a quilted jacket over a roll-neck, jeans, a scarf and a messenger bag.',
    config: {
      features: 'heart',
      age: 'adult',
      build: 'average',
      frame: 'feminine',
      colors: { skin: '#a8714a', hair: '#1c1512', eyes: '#3a2618' },
      face: { mouth: 'neutral', brows: 'soft' },
      parts: {
        hair: 'bun',
        top: { id: 'puffer', colors: { main: '#3d6a8a' } },
        bottom: 'jeans',
        boots: 'ankle',
        neck: { id: 'scarf', colors: { main: '#c9b27a' } },
        back: 'messenger',
      },
    },
  },
  Jogger: {
    theme: M,
    walk: 'townsfolk',
    about: 'A runner out before work: a polo shirt, striped leggings, running shoes, her hair tied back.',
    config: {
      features: 'fine',
      age: 'adult',
      build: 'slight',
      frame: 'feminine',
      colors: { skin: '#eec1a0', hair: '#b0733a', eyes: '#56708c' },
      face: { mouth: 'smile', brows: 'soft' },
      parts: {
        hair: 'ponytail',
        top: { id: 'polo', colors: { main: '#d9dde2', trim: '#c2532f' } },
        bottom: 'leggings',
        boots: 'sneakers',
        hip: 'fannypack',
      },
    },
  },
  Forester: {
    theme: M,
    walk: 'guard',
    about: 'A ranger of a park or a forest: a stiff flat-brimmed hat, a uniform shirt with a shield, field trousers and boots that have walked the boundary.',
    config: {
      features: 'long',
      age: 'adult',
      build: 'athletic',
      colors: { skin: '#c99872', hair: '#4a3222', eyes: '#4a5a3a' },
      face: { brows: 'soft', mouth: 'neutral', lines: 'light' },
      parts: {
        hair: 'short',
        hat: 'campaignhat',
        top: { id: 'dutyshirt', colors: { main: '#8f9a78' } },
        bottom: { id: 'cargo', colors: { main: '#4f5a3f' } },
        boots: { id: 'workboots', colors: { main: '#4a3626' } },
      },
    },
  },
  Aviator: {
    theme: M,
    walk: 'traveller',
    about: 'A flier of the days of open cockpits: a leather helmet with its flaps down, goggles, a short leather jacket, a white scarf and tall boots.',
    config: {
      features: 'heart',
      age: 'adult',
      build: 'slight',
      frame: 'feminine',
      colors: { skin: '#e2b896', hair: '#7a4a26', eyes: '#56708c' },
      face: { lashes: 'full', brows: 'thin', mouth: 'smile' },
      parts: {
        hair: 'bob',
        hat: 'flyingcap',
        glasses: 'goggles',
        top: { id: 'bomber', colors: { main: '#5a3c26' } },
        bottom: { id: 'cargo', colors: { main: '#8a7a58' } },
        boots: { id: 'tall', colors: { main: '#3a2a1e' } },
        neck: { id: 'scarf', colors: { main: '#efe9d8' } },
      },
    },
  },
  Riotguard: {
    theme: M,
    walk: 'guard',
    about: 'One of a line across a street: a helmet with its visor down, a vest over a dark shirt, pads at the elbows and the knees, heavy gloves.',
    config: {
      features: 'heavy',
      age: 'adult',
      build: 'athletic',
      colors: { skin: '#b98a66', hair: '#2a1d14', eyes: '#3a4a5a' },
      face: { brows: 'thick', mouth: 'neutral' },
      parts: {
        hair: 'buzz',
        hat: 'riothelmet',
        top: { id: 'dutyshirt', colors: { main: '#232a3a' } },
        bottom: { id: 'slacks', colors: { main: '#1b2030' } },
        boots: { id: 'combat', colors: { main: '#1b1c1f' } },
        harness: 'stabvest',
        belt: { id: 'utility', colors: { main: '#17181b', pouch: '#202227' } },
        gloves: 'tactical',
        arms: 'elbowpads',
        legs: 'kneebraces',
      },
    },
  },
  Constable: {
    theme: M,
    walk: 'guard',
    about: 'A constable on the beat: a peaked cap, a pale uniform shirt with shoulder straps and a shield, a stab vest over it, dark trousers and a loaded belt.',
    config: {
      features: 'square',
      age: 'adult',
      build: 'athletic',
      frame: 'masculine',
      colors: { skin: '#c98f66', hair: '#2a1d14', eyes: '#4a3222' },
      face: { brows: 'thick', mouth: 'neutral' },
      parts: {
        hair: 'buzz',
        hat: { id: 'peaked', colors: { main: '#1f2a44' } },
        top: 'dutyshirt',
        bottom: { id: 'slacks', colors: { main: '#1f2a44' } },
        boots: { id: 'combat', colors: { main: '#1b1c1f' } },
        harness: 'stabvest',
        belt: { id: 'utility', colors: { main: '#17181b', pouch: '#202227' } },
        hip: 'radio',
      },
    },
  },
  Firefighter: {
    theme: M,
    walk: 'labourer',
    about: 'A firefighter in turnout gear: a helmet with a long neck brim, a heavy banded coat and overtrousers, rubber boots and work gloves, an air cylinder on her back.',
    config: {
      features: 'broad',
      age: 'adult',
      build: 'athletic',
      frame: 'feminine',
      condition: 'worn',
      colors: { skin: '#eec1a0', hair: '#8a4a2a', eyes: '#56708c' },
      face: { brows: 'soft', mouth: 'neutral' },
      parts: {
        hair: 'bun',
        hat: 'firehelmet',
        top: 'turnout',
        bottom: 'turnouttrousers',
        boots: { id: 'wellies', colors: { main: '#1d1e20' } },
        gloves: 'work',
        back: 'breathingset',
      },
    },
  },
  Paramedic: {
    theme: M,
    walk: 'learned',
    about: 'An ambulance paramedic: a green uniform shirt and cargo trousers, latex gloves, a radio at the hip and a bag over the shoulder.',
    config: {
      features: 'even',
      age: 'adult',
      build: 'average',
      frame: 'masculine',
      colors: { skin: '#8a5a3a', hair: '#16110e', eyes: '#3a2618' },
      face: { brows: 'soft', mouth: 'smile', stubble: 'light' },
      parts: {
        hair: 'short',
        top: { id: 'dutyshirt', colors: { main: '#3f7a5c', trim: '#366b50', strip: '#e9edf0', buttons: '#24483a' } },
        bottom: { id: 'cargo', colors: { main: '#356a50', pocket: '#2f5e47' } },
        boots: { id: 'workboots', colors: { main: '#26282b' } },
        gloves: { id: 'latex', colors: { main: '#6f9fd0' } },
        hip: 'radio',
        back: { id: 'messenger', colors: { main: '#2f5e47' } },
      },
    },
  },
  Soldier: {
    theme: M,
    walk: 'guard',
    about: 'An infantry soldier off the line: a field jacket with four pockets, cargo trousers, combat boots, a beret and dog tags.',
    config: {
      features: 'lean',
      age: 'adult',
      build: 'athletic',
      frame: 'masculine',
      condition: 'worn',
      colors: { skin: '#d39c75', hair: '#3a2618', eyes: '#6b5a3a' },
      face: { brows: 'thick', mouth: 'neutral', stubble: 'heavy' },
      parts: {
        hair: 'buzz',
        hat: { id: 'beret', colors: { main: '#4a2a26' } },
        top: 'fieldjacket',
        bottom: { id: 'cargo', colors: { main: '#5b634a', pocket: '#525a42' } },
        boots: 'combat',
        neck: 'dogtags',
        belt: { id: 'utility', colors: { main: '#3a3f31', pouch: '#4c533e' } },
      },
    },
  },
  Potter: {
    theme: A,
    walk: 'labourer',
    about: 'A potter from the street of kilns: a pinned linen tunic gone grey with slip, a cloth apron at the waist, bare arms and sandals.',
    config: {
      features: 'broad',
      age: 'adult',
      build: 'athletic',
      frame: 'masculine',
      condition: 'worn',
      colors: { skin: '#c48f63', hair: '#1e1611', eyes: '#3a2a1c' },
      face: { brows: 'thick', mouth: 'smile', stubble: 'light' },
      parts: {
        hair: 'short',
        beard: 'full',
        top: { id: 'chiton', colors: { main: '#d6cdb8', trim: '#8a5a3a' } },
        bottom: 'briefs',
        boots: 'sandals',
        harness: { id: 'waistapron', colors: { main: '#9a8468' } },
        arms: 'wraps',
      },
    },
  },
  Matron: {
    theme: A,
    walk: 'townsfolk',
    about: 'The mistress of a town house on her way to the market: a long saffron peplos with a pale border, a shawl, a necklace and her hair pinned up.',
    config: {
      features: 'round',
      age: 'adult',
      build: 'heavy',
      frame: 'feminine',
      colors: { skin: '#e2b48e', hair: '#3a2416', eyes: '#4a3a2a', mouth: '#a8524a' },
      face: { brows: 'thin', mouth: 'smile', lashes: 'full' },
      parts: {
        hair: 'bun',
        top: { id: 'peplos', colors: { main: '#d9a23a', trim: '#f3ead0' } },
        bottom: 'briefs',
        boots: { id: 'calcei', colors: { main: '#8a5a3a' } },
        cape: { id: 'shawl', colors: { main: '#7a3a4a' } },
        neck: 'necklace',
        ears: 'drop',
      },
    },
  },
  Philosopher: {
    theme: A,
    walk: 'learned',
    about: 'An old teacher who holds his lessons in the colonnade: a plain undyed tunic, a worn wool mantle over one shoulder, a long beard and bare shins.',
    config: {
      features: 'long',
      age: 'elder',
      build: 'slight',
      frame: 'masculine',
      condition: 'worn',
      colors: { skin: '#dcae88', hair: '#cfcabd', eyes: '#56708c' },
      face: { brows: 'thick', mouth: 'neutral' },
      parts: {
        hair: 'balding',
        beard: 'long',
        top: { id: 'chiton', colors: { main: '#e2dccb', trim: '#8f8672' } },
        bottom: 'briefs',
        boots: 'sandals',
        cape: { id: 'mantle', colors: { main: '#a8997a', trim: '#6f5f48' } },
      },
    },
  },
  Weaver: {
    theme: A,
    walk: 'labourer',
    about: 'A weaver from a workshop by the river: a narrow sheath of pleated linen with a faded sash, a bead collar for feast days and bare feet in sandals.',
    config: {
      features: 'fine',
      age: 'adult',
      build: 'slight',
      frame: 'feminine',
      colors: { skin: '#a8703f', hair: '#16110e', eyes: '#2e2018', mouth: '#8a4238' },
      face: { brows: 'thin', mouth: 'neutral', lashes: 'full' },
      parts: {
        hair: 'plaits',
        top: { id: 'kalasiris', colors: { sash: '#3f7a8a', trim: '#c9a44a' } },
        bottom: 'briefs',
        boots: 'sandals',
        neck: 'usekh',
        arms: 'bracer',
      },
    },
  },
  Crofter: {
    theme: A,
    walk: 'labourer',
    about: 'A farmer from the round houses below the hill fort: a checked wool tunic and trousers bound to the shin, mud to the ankle, a pointed sheepskin cap against the wind.',
    config: {
      features: 'broad',
      age: 'adult',
      build: 'average',
      frame: 'masculine',
      condition: 'worn',
      colors: { skin: '#dba783', hair: '#8a5a34', eyes: '#56708c' },
      face: { brows: 'thick', mouth: 'neutral', stubble: 'heavy', lines: 'light' },
      parts: {
        hair: 'bowl',
        hat: 'skincap',
        top: { id: 'checkedtunic', colors: { main: '#9a7a4a', trim: '#cdbf9a' } },
        bottom: { id: 'checkedtrousers', colors: { main: '#6d6a58' } },
        boots: 'hideshoes',
      },
    },
  },
  Spinner: {
    theme: A,
    walk: 'townsfolk',
    about: 'A woman of the farm with wool to spin before dark: a green checked dress pinned on both shoulders over a linen shift, her hair in two plaits, a shawl for the walk to the well.',
    config: {
      features: 'round',
      age: 'adult',
      build: 'average',
      frame: 'feminine',
      colors: { skin: '#eec1a0', hair: '#b8863a', eyes: '#5a7a8a', mouth: '#b06a5a' },
      face: { brows: 'thin', mouth: 'smile', lashes: 'full' },
      parts: {
        hair: 'plaits',
        top: 'tubedress',
        bottom: 'briefs',
        boots: 'hideshoes',
        cape: { id: 'shawl', colors: { main: '#7a5a44' } },
      },
    },
  },
  Cattlethief: {
    theme: A,
    walk: 'rogue',
    about: 'Somebody from over the ridge who knows the ford and the dogs by name: a fleece jerkin laced over bare arms, blue paint on the face, checked trousers, a knife at the hip.',
    config: {
      features: 'lean',
      age: 'adult',
      build: 'athletic',
      frame: 'masculine',
      condition: 'worn',
      colors: { skin: '#dba783', hair: '#5a3a22', eyes: '#4a6a5a' },
      face: { brows: 'angry', eyes: 'narrow', mouth: 'smile', stubble: 'light' },
      parts: {
        hair: 'long',
        top: 'fleecejerkin',
        bottom: { id: 'checkedtrousers', colors: { main: '#5a5a4a', strip: '#8a7a5a' } },
        boots: 'hideshoes',
        hip: 'dagger',
        arms: 'armlets',
        marks: { id: 'warpaint', colors: { main: '#3a5f8a' } },
      },
    },
  },
  Salttrader: {
    theme: A,
    walk: 'traveller',
    about: 'A trader who walks salt down from the mines to the coast and tin back again: a heavy checked cloak that is a blanket at night, a bedroll, a tunic faded by three summers.',
    config: {
      features: 'long',
      age: 'adult',
      build: 'slight',
      frame: 'masculine',
      condition: 'worn',
      colors: { skin: '#c99a72', hair: '#3a2a1e', eyes: '#5a4a3a' },
      face: { brows: 'thick', mouth: 'neutral', lines: 'light' },
      parts: {
        hair: 'short',
        beard: 'full',
        top: { id: 'checkedtunic', colors: { main: '#5f7088', trim: '#b8a888' } },
        bottom: { id: 'checkedtrousers', colors: { main: '#7a6a52' } },
        boots: 'hideshoes',
        cape: 'checkedcloak',
      },
    },
  },
  Netmender: {
    theme: H,
    walk: 'labourer',
    about: 'A fisherman from the boat sheds at the head of the fjord: a brown wool tunic, trousers bound to the knee, a square-cornered hood up against the rain and a long knife for the nets.',
    config: {
      features: 'broad',
      age: 'adult',
      build: 'average',
      frame: 'masculine',
      condition: 'worn',
      colors: { skin: '#dba783', hair: '#b8863a', eyes: '#56708c' },
      face: { brows: 'thick', mouth: 'neutral', lines: 'light' },
      parts: {
        hair: 'short',
        beard: 'full',
        hat: { id: 'cornerhood', colors: { main: '#4d5a4a', tie: '#8a5a34' } },
        top: { id: 'braidtunic', colors: { main: '#7a5f43', trim: '#cdbd92' } },
        bottom: 'boundtrousers',
        boots: 'flapshoes',
        hip: 'seax',
      },
    },
  },
  Keykeeper: {
    theme: H,
    walk: 'townsfolk',
    about: 'The woman of the farm, who has the keys to every chest on it: a green apron dress held by two oval brooches with beads strung between them, a pleated linen shift, a silk cap from the market tied under the chin.',
    config: {
      features: 'round',
      age: 'adult',
      build: 'average',
      frame: 'feminine',
      colors: { skin: '#eec1a0', hair: '#a8622c', eyes: '#5a7a8a', mouth: '#b06a5a' },
      face: { brows: 'thin', mouth: 'smile', lashes: 'full' },
      parts: {
        hair: 'bun',
        hat: 'silkcap',
        top: { id: 'aprondress', colors: { main: '#4a6b50', trim: '#e2c67e' } },
        bottom: 'briefs',
        boots: 'flapshoes',
        hip: 'housekeys',
      },
    },
  },
  Exile: {
    theme: H,
    walk: 'rogue',
    about: 'Outlawed for three winters over a horse and a harsh word: a padded coat somebody else was stabbed in, a square-cornered hood pulled forward, a long knife, arm rings to buy a passage with.',
    config: {
      features: 'lean',
      age: 'adult',
      build: 'athletic',
      frame: 'masculine',
      condition: 'ragged',
      colors: { skin: '#cf9c76', hair: '#3a2a1e', eyes: '#5a6a5a' },
      face: { brows: 'angry', eyes: 'narrow', mouth: 'frown', stubble: 'heavy' },
      parts: {
        hair: 'long',
        hat: { id: 'cornerhood', colors: { main: '#3f3a36', trim: '#7a6a4e', tie: '#5a4a3a' } },
        top: { id: 'paddedcoat', colors: { main: '#5f5546' } },
        bottom: { id: 'boundtrousers', colors: { main: '#4a443c', strip: '#7d7260' } },
        boots: 'flapshoes',
        hip: 'seax',
        arms: 'armrings',
      },
    },
  },
  Furtrader: {
    theme: H,
    walk: 'traveller',
    about: 'Back from two years on the eastern rivers with a bale of furs, wide trousers and a way of saying the names of cities: a lapped coat bound with woven bands, a cap edged with marten.',
    config: {
      features: 'long',
      age: 'adult',
      build: 'average',
      frame: 'masculine',
      colors: { skin: '#d9a27a', hair: '#8a5a34', eyes: '#5a4a3a' },
      face: { brows: 'thick', mouth: 'smile', lines: 'light' },
      parts: {
        hair: 'long',
        beard: 'plaited',
        hat: { id: 'furcap', colors: { main: '#35506a' } },
        top: { id: 'lapcoat', colors: { main: '#8a5a2c', trim: '#e6cf96' } },
        bottom: 'baggytrousers',
        boots: 'flapshoes',
        back: 'furbale',
      },
    },
  },
  Knapper: {
    theme: P,
    walk: 'labourer',
    about: 'The one who makes the blades: a hide shirt with a fur collar, bound leggings, hide wraps on hands cut a hundred times, a pouch of flakes at the hip.',
    config: {
      features: 'broad',
      age: 'adult',
      build: 'athletic',
      frame: 'masculine',
      condition: 'worn',
      colors: { skin: '#b07a52', hair: '#241810', eyes: '#3a2a1c' },
      face: { brows: 'thick', mouth: 'neutral', stubble: 'heavy' },
      parts: { hair: 'long', beard: 'full', top: 'hideshirt', bottom: 'hideleggings', boots: 'hideboots', gloves: 'handwraps', belt: 'wrap', hip: 'pouches' },
    },
  },
  Forager: {
    theme: P,
    walk: 'townsfolk',
    about: 'Out at first light for roots, nuts and eggs: a hide over one shoulder, a wrap to the knee, hide boots and a string of teeth her brother gave her.',
    config: {
      features: 'heart',
      age: 'adult',
      build: 'average',
      frame: 'feminine',
      colors: { skin: '#a8744c', hair: '#1c140e', eyes: '#3a2a1c', mouth: '#8a4238' },
      face: { brows: 'thick', mouth: 'smile', lashes: 'full' },
      parts: { hair: 'braid', hat: 'featherband', top: 'hidetunic', bottom: 'hideskirt', boots: 'hideboots', neck: 'toothnecklace', hip: 'pouches' },
    },
  },
  Rugseller: {
    theme: H,
    walk: 'townsfolk',
    about: 'A seller from the carpet row of the bazaar with two of them roped across his back: a striped gown under a big shawl, baggy trousers, a tasselled cap and slippers with turned-up toes.',
    config: {
      features: 'round',
      age: 'adult',
      build: 'heavy',
      frame: 'masculine',
      colors: { skin: '#b98258', hair: '#1c1512', eyes: '#3a2818' },
      face: { brows: 'thick', mouth: 'smile', lines: 'light' },
      parts: {
        hair: 'short',
        beard: 'moustache',
        hat: 'fez',
        top: { id: 'stripedgown', colors: { main: '#c9d0c4', stripe: '#3a5a6a', sash: '#a8432e' } },
        bottom: 'salwar',
        boots: 'curlslippers',
        back: 'rugroll',
      },
    },
  },
  Wellwoman: {
    theme: H,
    walk: 'labourer',
    about: 'A woman of the village at the edge of the sand, on her way from the well: a long dark dress with a panel of red cross-stitch on the breast and bands of it down the skirt, a head cloth and flat shoes.',
    config: {
      features: 'fine',
      age: 'adult',
      build: 'average',
      frame: 'feminine',
      colors: { skin: '#b07a52', hair: '#1a1210', eyes: '#3a2818', mouth: '#a0584a' },
      face: { brows: 'soft', mouth: 'neutral', lashes: 'full' },
      parts: {
        hair: 'bun',
        hat: { id: 'keffiyeh', colors: { main: '#e6ddc6', trim: '#c8433a', cord: '#26293a' } },
        top: 'yokedress',
        bottom: 'briefs',
        boots: { id: 'curlslippers', colors: { main: '#6a4a30', trim: '#3a2a1c', tuft: '#6a4a30' } },
      },
    },
  },
  Muleteer: {
    theme: H,
    walk: 'traveller',
    about: 'A young driver of pack animals: an embroidered waistcoat over a loose shirt, breeches baggy to the knee and close at the shin, a head cloth and a curved dagger in the belt that has only ever cut melons.',
    config: {
      features: 'lean',
      age: 'adult',
      build: 'slight',
      frame: 'masculine',
      condition: 'worn',
      colors: { skin: '#a8714a', hair: '#16110e', eyes: '#4a3018' },
      face: { brows: 'soft', mouth: 'smile' },
      parts: {
        hair: 'short',
        hat: 'veilturban',
        top: { id: 'yelek', colors: { main: '#4a5a3a' } },
        bottom: 'shinbreeches',
        boots: 'lowshoes',
        hip: 'girdledagger',
      },
    },
  },
  Loomwoman: {
    theme: H,
    walk: 'labourer',
    about: 'A weaver from the terraces of the high mountains: a dark wrapped dress held at the shoulders by two silver pins, a broad figured belt, one of her own blankets pinned round her shoulders, sandals.',
    config: {
      features: 'broad',
      age: 'adult',
      build: 'average',
      frame: 'feminine',
      colors: { skin: '#a86b42', hair: '#15100d', eyes: '#2e2018', mouth: '#8f4a3c' },
      face: { brows: 'soft', mouth: 'smile', lines: 'light' },
      parts: { hair: 'plaits', top: 'pinneddress', bottom: 'briefs', boots: 'sandals', cape: 'wovenblanket' },
    },
  },
  Maizegrower: {
    theme: H,
    walk: 'labourer',
    about: 'A farmer coming down from the maize field with the first cobs in a pack basket: a short woven tunic, a knitted cap with flaps over the ears, bare legs, sandals.',
    config: {
      features: 'round',
      age: 'adult',
      build: 'average',
      frame: 'masculine',
      condition: 'worn',
      colors: { skin: '#9c5f3a', hair: '#15100d', eyes: '#2a1c14' },
      face: { brows: 'thick', mouth: 'smile', lines: 'light' },
      parts: { hair: 'short', hat: 'flapcap', top: { id: 'steptunic', colors: { main: '#c9b48c', band: '#6a3a2a', figure: '#e6dcc0' } }, bottom: 'briefs', boots: 'sandals', back: 'packbasket' },
    },
  },
  Canoeman: {
    theme: H,
    walk: 'traveller',
    about: 'A trader who goes from lake to lake by canoe: a fringed hide shirt, leggings of dark cloth with a beaded breechcloth, moccasins, a beaded bag of tobacco and flint at the belt.',
    config: {
      features: 'long',
      age: 'adult',
      build: 'athletic',
      frame: 'masculine',
      condition: 'worn',
      colors: { skin: '#a5683f', hair: '#15100d', eyes: '#2e2018' },
      face: { brows: 'thick', mouth: 'neutral' },
      parts: { hair: 'long', hat: { id: 'headband', colors: { main: '#a83428' } }, top: 'fringedshirt', bottom: 'flapleggings', boots: 'moccasins', hip: 'beadbag' },
    },
  },
  Marketweaver: {
    theme: H,
    walk: 'townsfolk',
    about: 'A woman selling cloth in a mountain market: a banded wool skirt with a long sash, a white blouse, a knitted cap and a blanket with stepped diamonds round her shoulders against the wind.',
    config: {
      features: 'round',
      age: 'elder',
      build: 'heavy',
      frame: 'feminine',
      colors: { skin: '#a3663f', hair: '#8f8a84', eyes: '#2e2018', mouth: '#8a4a3c' },
      face: { brows: 'soft', mouth: 'smile', lines: 'heavy' },
      parts: { hair: 'plaits', hat: { id: 'flapcap', colors: { main: '#6a3a6a', band: '#d9822e' } }, top: { id: 'embshirt', colors: { main: '#efe8d8' } }, bottom: 'bandskirt', boots: 'moccasins', cape: { id: 'wovenblanket', colors: { main: '#c94a3a', band: '#26364f' } } },
    },
  },
  Feltmaker: {
    theme: H,
    walk: 'townsfolk',
    about: 'A woman of the tents who beats and rolls the felt for the walls: a long vest bound with braid over a plain gown, a cloth round her hair, a string of coral, felt boots.',
    config: {
      features: 'round',
      age: 'adult',
      build: 'heavy',
      frame: 'feminine',
      body: { height: 1.6 },
      colors: { skin: '#bd8558', hair: '#1c1410', eyes: '#33241a', mouth: '#9a4a3e' },
      face: { brows: 'soft', mouth: 'smile', lines: 'light' },
      parts: { hair: 'braid', hat: { id: 'kerchief', colors: { main: '#e6d9b8' } }, top: { id: 'feltvest', colors: { main: '#3f5a3c', gown: '#c98f3f' } }, bottom: 'briefs', boots: 'feltboots', neck: { id: 'coralbeads' } },
    },
  },
  Maremilker: {
    theme: H,
    walk: 'labourer',
    about: 'A herdsman up before the light to milk the mares: a sheepskin coat worn thin at the elbows, a fur hat with the flaps tied up, riding trousers, old felt boots.',
    config: {
      features: 'broad',
      age: 'adult',
      build: 'average',
      body: { height: 1.71 },
      colors: { skin: '#b57d50', hair: '#1a130e', eyes: '#2e2018' },
      face: { brows: 'thick', eyes: 'narrow', mouth: 'neutral', stubble: 'light' },
      condition: 'worn',
      parts: { hair: 'short', hat: 'ushanka', top: { id: 'sheepcoat', colors: { main: '#c9a878', sash: '#3f5a7a' } }, bottom: 'ridingtrousers', boots: 'feltboots' },
    },
  },
  Horsethief: {
    theme: H,
    walk: 'rogue',
    about: 'A young rider who comes home with more horses than he left with: a short crossed jacket, trousers faced with hide, a bow case, a shaggy felt cloak that hides all of it.',
    config: {
      features: 'lean',
      age: 'adult',
      build: 'slight',
      body: { height: 1.74 },
      colors: { skin: '#c08a5e', hair: '#15100c', eyes: '#3a2a1c' },
      face: { brows: 'angry', eyes: 'narrow', mouth: 'smile' },
      condition: 'worn',
      parts: { hair: 'ponytail', top: { id: 'ridingjacket', colors: { main: '#4a4a3c', trim: '#a57a3e' } }, bottom: { id: 'ridingtrousers', colors: { main: '#3a322c' } }, boots: { id: 'feltboots', colors: { main: '#3a2a20', scroll: '#6a5a40' } }, cape: 'feltcloak', hip: 'bowcase' },
    },
  },
  Postrider: {
    theme: H,
    walk: 'traveller',
    about: 'A rider of the relay post, forty miles to the next change of horses: a wrapped coat tied tight, a pointed cap, a plaque belt that says let this one pass, a bag of letters.',
    config: {
      features: 'fine',
      age: 'adult',
      build: 'athletic',
      frame: 'feminine',
      body: { height: 1.67 },
      colors: { skin: '#c69468', hair: '#17110d', eyes: '#2e2018', mouth: '#9a4a3e' },
      face: { brows: 'thin', mouth: 'neutral' },
      parts: { hair: 'braid', hat: { id: 'pointedcap', colors: { main: '#c4622a', fur: '#3a2c22' } }, top: { id: 'deel', colors: { main: '#2f6a5a' } }, bottom: 'ridingtrousers', boots: 'feltboots', belt: 'plaquebelt', back: 'satchel' },
    },
  },
  Wellsinger: {
    theme: H,
    walk: 'townsfolk',
    about: 'A woman of the dry country on her way to the well: a skirt sewn with little mirrors, a short jacket tied at the side, bangles on both arms, hoops in her ears.',
    config: {
      features: 'even',
      age: 'adult',
      build: 'average',
      frame: 'feminine',
      body: { height: 1.61 },
      colors: { skin: '#8a5533', hair: '#120d0b', eyes: '#2e2018', mouth: '#8f3f36' },
      face: { brows: 'soft', mouth: 'smile', lashes: 'full' },
      parts: { hair: 'braid', top: { id: 'tiedjacket', colors: { main: '#e0a02e', trim: '#7a1f3a', print: '#7a1f3a' } }, bottom: 'mirrorskirt', boots: 'workedshoes', arms: 'bangles', ears: 'hoop' },
    },
  },
  Snakecharmer: {
    theme: H,
    walk: 'performer',
    about: 'A street performer with a flute, a basket and a very old snake: a short printed jacket, bunched trousers, a tight turban in two colours, no shoes.',
    config: {
      features: 'lean',
      age: 'adult',
      build: 'slight',
      body: { height: 1.7 },
      colors: { skin: '#7a4a2c', hair: '#120d0b', eyes: '#2a1c14' },
      face: { brows: 'thick', mouth: 'smile', stubble: 'light', lines: 'light' },
      condition: 'worn',
      parts: { hair: 'short', beard: 'moustache', hat: { id: 'plumeturban', colors: { main: '#a8322f', second: '#d9a24a' } }, top: 'tiedjacket', bottom: { id: 'bunchtrousers', colors: { main: '#c9a86a' } }, neck: 'toothnecklace' },
    },
  },
  Eldesthandmaid: {
    theme: H,
    walk: 'learned',
    about: 'The woman who keeps the keys, the accounts and the secrets of a great house: a white court coat with a green sash, narrow trousers bunched at the ankle, worked shoes, two gold bangles too many.',
    config: {
      features: 'round',
      age: 'elder',
      build: 'average',
      frame: 'feminine',
      body: { height: 1.6 },
      colors: { skin: '#9a653f', hair: '#8f8a84', eyes: '#2e2018', mouth: '#8f4a40' },
      face: { brows: 'thin', mouth: 'neutral', lines: 'heavy' },
      parts: { hair: 'bun', top: { id: 'courtcoat', colors: { sash: '#2f6a4f', sprig: '#8a4a86' } }, bottom: 'bunchtrousers', boots: 'workedshoes', arms: 'bangles', hip: 'housekeys' },
    },
  },
  Hillbandit: {
    theme: H,
    walk: 'rogue',
    about: 'Somebody who lives above the pass and takes a tenth of what comes through it: a quilted coat with half its nails gone, a punch dagger, a hide shield, a tight dark turban.',
    config: {
      features: 'hawk',
      age: 'adult',
      build: 'athletic',
      body: { height: 1.77 },
      colors: { skin: '#94603b', hair: '#15100d', eyes: '#4a3a22' },
      face: { brows: 'angry', eyes: 'narrow', mouth: 'neutral', stubble: 'heavy' },
      condition: 'worn',
      parts: { hair: 'long', beard: 'full', hat: { id: 'plumeturban', colors: { main: '#2f3a44', second: '#6a5a40' } }, top: { id: 'studcoat', colors: { main: '#4a4a34', sash: '#8a3a26' } }, bottom: { id: 'bunchtrousers', colors: { main: '#b8a27a' } }, boots: 'workedshoes', back: 'bossshield', hip: 'punchdagger' },
    },
  },
  Cattleherd: {
    theme: H,
    walk: 'labourer',
    about: 'A herder of the dry grassland with a hundred head of long-horned cattle to find water for: a striped cotton smock, wide breeches, hide sandals, a straw hat bound in red leather, a gourd of milk at the hip.',
    config: {
      features: 'lean',
      age: 'adult',
      build: 'slight',
      body: { height: 1.8 },
      colors: { skin: '#5a3a26', hair: '#1a1512', eyes: '#2a1c12' },
      face: { brows: 'soft', mouth: 'neutral', lines: 'light' },
      condition: 'worn',
      parts: { hair: 'buzz', hat: 'herdhat', top: 'stripsmock', bottom: 'drawbreeches', boots: 'hidesandals', hip: 'gourdflask' },
    },
  },
  Indigodyer: {
    theme: H,
    walk: 'townsfolk',
    about: 'A dyer from the pits behind the market, blue to the elbows on working days: two printed cloths wrapped and tied, a head wrap to match, sandals, bangles that ring when she haggles.',
    config: {
      features: 'round',
      age: 'adult',
      build: 'average',
      frame: 'feminine',
      body: { height: 1.65 },
      colors: { skin: '#4a2e1f', hair: '#120d0b', eyes: '#24170f', mouth: '#7a3a34' },
      face: { brows: 'thin', mouth: 'smile', lashes: 'full' },
      parts: { hair: 'bun', hat: { id: 'headwrap', colors: { main: '#27406b', trim: '#f0e4c0' } }, top: { id: 'tiedcloth', colors: { main: '#27406b', second: '#c8641f', figure: '#e9e2cf', dot: '#8fb0d8', trim: '#e9e2cf' } }, bottom: 'briefs', boots: 'hidesandals', arms: 'bangles', ears: 'hoop' },
    },
  },
  Nightpoacher: {
    theme: H,
    walk: 'rogue',
    about: 'Somebody who hunts in the king\'s forest after dark and trusts to the charms sewn on their shirt: mud-dyed cotton, wide breeches, sandals that leave no print worth following, a cloth round the head.',
    config: {
      features: 'hawk',
      age: 'adult',
      build: 'slight',
      body: { height: 1.73 },
      colors: { skin: '#3f281b', hair: '#120d0b', eyes: '#24170f' },
      face: { brows: 'angry', eyes: 'narrow', mouth: 'neutral', stubble: 'light' },
      condition: 'ragged',
      parts: { hair: 'buzz', hat: { id: 'headwrap', colors: { main: '#4a3a2a', trim: '#7a5a34' } }, top: 'charmshirt', bottom: { id: 'drawbreeches', colors: { main: '#6a5a40', trim: '#4a3a2a' } }, boots: 'hidesandals', hip: 'gourdflask' },
    },
  },
  Masquedancer: {
    theme: H,
    walk: 'performer',
    about: 'A dancer at the yam festival, on their feet since yesterday: a skirt of dyed palm fibre, flat bead collars, bangles, bells at the ankles, and nothing that could slow a turn.',
    config: {
      features: 'broad',
      age: 'adult',
      build: 'athletic',
      body: { height: 1.77 },
      colors: { skin: '#4f3222', hair: '#120d0b', eyes: '#24170f' },
      face: { brows: 'soft', mouth: 'smile' },
      parts: { hair: 'buzz', bottom: 'fibreskirt', neck: 'beadcollar', arms: 'bangles', legs: 'anklebells' },
    },
  },
  Netfisher: {
    theme: H,
    walk: 'labourer',
    about: 'Somebody who fishes the lagoon with a throwing net and mends it in the evenings: a bark-cloth kilt gone soft with salt, plaited sandals for the reef, an eye shade of palm leaf against the glare.',
    config: {
      features: 'lean',
      age: 'adult',
      build: 'average',
      body: { height: 1.74 },
      colors: { skin: '#8a5534', hair: '#17110e', eyes: '#2a1c12' },
      face: { brows: 'soft', eyes: 'narrow', mouth: 'smile', stubble: 'light', lines: 'light' },
      condition: 'worn',
      parts: { hair: 'short', hat: 'leafvisor', bottom: 'barkkilt', boots: 'cordsandals', neck: 'toothnecklace' },
    },
  },
  Barkbeater: {
    theme: H,
    walk: 'townsfolk',
    about: 'A maker of bark cloth, heard all over the village from sunrise to noon: a wrapped cloth of her own stamping, plaited sandals, flowers in her hair because it is market day.',
    config: {
      features: 'round',
      age: 'adult',
      build: 'heavy',
      frame: 'feminine',
      body: { height: 1.66 },
      colors: { skin: '#94603c', hair: '#120d0b', eyes: '#2a1c12', mouth: '#93453c' },
      face: { brows: 'soft', mouth: 'smile', lashes: 'full' },
      parts: { hair: 'long', hat: 'flowerwreath', top: 'barkwrap', bottom: 'briefs', boots: 'cordsandals' },
    },
  },
  Wreckpicker: {
    theme: H,
    walk: 'rogue',
    about: 'Somebody who is always first on the reef when a ship goes onto it: a cloak of dry leaves that is as good as not being there, a kilt, a paddle on the back, a wavy dagger that came off a dead man.',
    config: {
      features: 'hawk',
      age: 'adult',
      build: 'slight',
      body: { height: 1.71 },
      colors: { skin: '#7a4a2c', hair: '#17110e', eyes: '#24170f' },
      face: { brows: 'angry', eyes: 'narrow', mouth: 'neutral', stubble: 'heavy' },
      condition: 'ragged',
      parts: { hair: 'long', bottom: { id: 'barkkilt', colors: { main: '#b39a70', roll: '#5a4632' } }, cape: 'leafcloak', boots: 'cordsandals', hip: { id: 'wavydagger', colors: { strap: '#4a3a2a' } } },
    },
  },
  Drumdancer: {
    theme: H,
    walk: 'performer',
    about: 'A dancer waiting for the drums: a skirt of leaves picked this morning, more leaves tied under the knees, a garland to the waist, a wreath, and oil on the shoulders.',
    config: {
      features: 'even',
      age: 'adult',
      build: 'athletic',
      body: { height: 1.79 },
      colors: { skin: '#a36d45', hair: '#120d0b', eyes: '#2a1c12' },
      face: { brows: 'thick', mouth: 'smile' },
      parts: { hair: 'curls', hat: 'flowerwreath', bottom: 'leafskirt', neck: 'flowergarland', legs: 'leafanklets', arms: 'tuskarmlet' },
    },
  },
  Reedcutter: {
    theme: A,
    walk: 'labourer',
    about: 'Somebody who cuts papyrus in the marsh up to the waist in water, with an eye out for hippopotamus: a short kilt of raw linen, a cloth bag tied over the hair, a sickle at the belt.',
    config: {
      features: 'broad',
      age: 'adult',
      build: 'athletic',
      body: { height: 1.72 },
      colors: { skin: '#8f5a34', hair: '#17110d', eyes: '#2a1c12' },
      face: { brows: 'thick', mouth: 'smile', stubble: 'light', lines: 'light' },
      condition: 'worn',
      parts: { hair: 'short', hat: 'bagkerchief', bottom: 'fieldcloth', boots: 'reedsandals', hip: 'sickle' },
    },
  },
  Beerbrewer: {
    theme: A,
    walk: 'townsfolk',
    about: 'A brewer who feeds a whole street of tomb builders on barley beer thick enough to chew: a sheath with a bead net kept for the feast of the drunken goddess, which is today, and a lotus over her brow.',
    config: {
      features: 'round',
      age: 'adult',
      build: 'heavy',
      frame: 'feminine',
      body: { height: 1.61 },
      colors: { skin: '#9a6338', hair: '#15100d', eyes: '#2e2018', mouth: '#93433a' },
      face: { brows: 'soft', mouth: 'open', lashes: 'full' },
      parts: { hair: 'long', hat: 'lotusband', top: 'netdress', bottom: 'briefs', boots: 'reedsandals', arms: 'bangles' },
    },
  },
  Tombrobber: {
    theme: A,
    walk: 'rogue',
    about: 'Somebody who helped to build the tomb and remembers the way in: a torn linen shirt grey with chalk dust, a winged jewel round the neck that was meant to be worn by somebody else, for ever.',
    config: {
      features: 'hawk',
      age: 'adult',
      build: 'slight',
      body: { height: 1.68 },
      colors: { skin: '#a06c40', hair: '#1a130f', eyes: '#2a1c12' },
      face: { brows: 'worried', eyes: 'narrow', mouth: 'neutral', stubble: 'heavy' },
      condition: 'ragged',
      parts: { hair: 'buzz', top: 'linenshirt', bottom: 'fieldcloth', boots: 'reedsandals', neck: 'wingedpectoral' },
    },
  },
  Bargepilot: {
    theme: A,
    walk: 'traveller',
    about: 'A pilot on the grain barges who knows every sandbank between the sea and the first falls by its first name: a pleated linen gown tied with a red sash, a cloth over the hair, sandals carried more than worn.',
    config: {
      features: 'long',
      age: 'elder',
      build: 'average',
      body: { height: 1.75 },
      colors: { skin: '#84502c', hair: '#b8b0a4', eyes: '#2a1c12' },
      face: { brows: 'thick', eyes: 'narrow', mouth: 'smile', lines: 'heavy' },
      parts: { hat: 'bagkerchief', top: 'pleatedgown', bottom: 'briefs', boots: 'reedsandals' },
    },
  },
  Tabletscribe: {
    theme: A,
    walk: 'townsfolk',
    about: 'A scribe who writes letters at the city gate for people who cannot, and improves them: a long red tunic with rosettes, a cap with a rolled brim, clay tablets and a cut reed at the hip, a seal on a string of beads.',
    config: {
      features: 'fine',
      age: 'adult',
      build: 'slight',
      body: { height: 1.7 },
      colors: { skin: '#b98256', hair: '#1a130f', eyes: '#3a2a1c' },
      face: { brows: 'soft', mouth: 'smile', lines: 'light' },
      parts: { hair: 'short', beard: 'full', hat: 'rollcap', top: 'tasseltunic', bottom: 'briefs', boots: 'heelsandals', hip: 'tabletpouch', neck: 'sealstring' },
    },
  },
  Brickcarrier: {
    theme: A,
    walk: 'labourer',
    about: 'Somebody who has carried mud brick up the same tower for eleven years and has never been told how high it is going to be: a fringed kilt pale with dust, a striped cloth wound round the brow, bare feet.',
    config: {
      features: 'square',
      age: 'adult',
      build: 'athletic',
      body: { height: 1.74 },
      colors: { skin: '#9a653c', hair: '#17110d', eyes: '#2a1c12' },
      face: { brows: 'thick', mouth: 'neutral', stubble: 'heavy', lines: 'light' },
      condition: 'worn',
      parts: { hair: 'curls', hat: 'browcloth', bottom: { id: 'fringekilt', colors: { main: '#b9a078', trim: '#5a5f6a' } } },
    },
  },
  Donkeydriver: {
    theme: A,
    walk: 'traveller',
    about: 'A driver of forty black donkeys who takes tin to the mountains and brings silver back, six weeks each way: a blue tunic with a tasselled hem, a broad girdle with a dagger in it, laced boots for the passes.',
    config: {
      features: 'heavy',
      age: 'adult',
      build: 'heavy',
      body: { height: 1.71 },
      colors: { skin: '#a8734a', hair: '#2a1f18', eyes: '#3a2a1c' },
      face: { brows: 'thick', mouth: 'smile', lines: 'light' },
      condition: 'worn',
      parts: { hair: 'short', beard: 'full', hat: { id: 'rollcap', colors: { main: '#4a4038', brim: '#2f2824', curl: '#5f5348' } }, top: { id: 'tasseltunic', colors: { main: '#3a5f7a' } }, bottom: 'briefs', boots: 'lacedboots', belt: 'broadgirdle' },
    },
  },
  Sealthief: {
    theme: A,
    walk: 'rogue',
    about: 'Somebody who sells houses that belong to other people, with their own seals on the deed to prove it: a kilt with a fringe worth more than they are, a cloth round the brow down to the eyes, two strings of borrowed names.',
    config: {
      features: 'heart',
      age: 'adult',
      build: 'slight',
      frame: 'feminine',
      body: { height: 1.66 },
      colors: { skin: '#ad7648', hair: '#1a120e', eyes: '#2e2018' },
      face: { brows: 'thin', eyes: 'narrow', mouth: 'smile' },
      parts: { hair: 'ponytail', hat: { id: 'browcloth', colors: { main: '#3f6a5a' } }, top: { id: 'tasseltunic', colors: { main: '#4a5f48' } }, bottom: 'briefs', boots: 'heelsandals', belt: { id: 'broadgirdle', colors: { main: '#6a4a2f' } }, neck: 'sealstring' },
    },
  },
  Letterbearer: {
    theme: A,
    walk: 'traveller',
    about: 'Somebody who runs letters between two cities and knows every spring on the way: a short tunic, a wide straw hat against the noon, a bag at the hip, and sandals strapped to the knee that are the envy of the harbour.',
    config: {
      features: 'lean',
      age: 'adult',
      build: 'slight',
      body: { height: 1.74, legs: 1.05 },
      colors: { skin: '#c08a60', hair: '#2a1c12', eyes: '#4a3222' },
      face: { brows: 'soft', mouth: 'smile', stubble: 'light' },
      condition: 'worn',
      parts: { hair: 'curls', hat: 'straw', top: 'tunica', bottom: 'briefs', boots: 'strapsandals', back: 'scrip' },
    },
  },
  Honeygatherer: {
    theme: P,
    walk: 'labourer',
    about: 'Somebody who climbs for wild honey and is stung less than the others, nobody knows why: a shirt and a skirt of soft hide, a pouch at the hip with a coal in moss for the smoke, a string of teeth for luck.',
    config: {
      features: 'fine',
      age: 'adult',
      build: 'slight',
      frame: 'feminine',
      body: { height: 1.6 },
      colors: { skin: '#a8703f', hair: '#1c130d', eyes: '#3a2414', mouth: '#8f4a3a' },
      face: { brows: 'soft', mouth: 'smile', lashes: 'full' },
      parts: { hair: 'braid', top: 'hideshirt', bottom: 'hideskirt', boots: 'moccasins', neck: 'toothnecklace', hip: 'hidepouch' },
    },
  },
  Mountainporter: {
    theme: H,
    walk: 'labourer',
    about: 'A porter on the pass who has carried everything over it once, a magistrate and a bronze bell among it: a crossed robe hitched over trousers, a wide straw hat, straw sandals over split-toed socks and three more pairs on the bundle.',
    config: {
      features: 'square',
      age: 'adult',
      build: 'heavy',
      body: { height: 1.66, legs: 1.1 },
      colors: { skin: '#c9966a', hair: '#15110e', eyes: '#2e2018' },
      face: { brows: 'thick', mouth: 'smile', lines: 'light' },
      condition: 'worn',
      parts: { hair: 'topknot', hat: 'kasa', top: 'haori', bottom: 'trousers', boots: 'strawsandals', back: 'bedroll', belt: 'wrap' },
    },
  },
  Lifeguard: {
    theme: M,
    walk: 'performer',
    about: 'Somebody on a high chair at the edge of the sea who has blown the whistle at the same three children all morning: a vest, short trunks, dark glasses, a cap, flip-flops, nose the colour of a boiled crab.',
    config: {
      features: 'even',
      age: 'adult',
      build: 'athletic',
      body: { height: 1.84 },
      colors: { skin: '#d59a70', hair: '#c9a060', eyes: '#5a8aa0' },
      face: { brows: 'soft', mouth: 'smile', stubble: 'light' },
      parts: { hair: 'tousled', hat: 'cap', glasses: 'shades', top: { id: 'tank', colors: { main: '#c0392b' } }, bottom: { id: 'shorts', colors: { main: '#c0392b' } }, boots: 'flipflops', arms: 'watch' },
    },
  },
};
