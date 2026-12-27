import '../clips/quadruped';
import { addGrid } from '../../core/builder';
import { clamp, lerp, smoothstep } from '../../core/math';
import { along, bow, box, boxed, button, Edge, hem, patch, sheet, shell, stitches, tape, turned } from '../hoppers';
import { curve, Kit } from '../kit';
import { patches, Spot } from '../paint';
import { crownAt, dot, Matrix4, mop, slab, soft, sweep, tailor, APose, bareFeet, brush, clip, cloud, Colors, D, ears, edge, hands, haunches, hold, jag, legOf, noise, notes, restTail, runTail, sole, step, stood, tailAs, tailKind, trip, wave, RODENT_CHANNELS, RODENT_GAITS, RODENT_SLIDERS, rodentClips, RodentForm, rodentFace, rodentFlesh, rodentFur, rodentParts, rodentSkeleton, Vector3, whereOf } from '../rodents';
import type { V3, YZ } from '../skel';
import { AnimalClip, ClipContext, registerSpecies, Traits, WearDef } from '../types';
import { buckle } from '../wear';

/** A mouse's bones as it stands about, which is crouched: 1 unit = 12 cm. The knee is at the elbow and the whole hind foot lies on the ground. */
const MOUSE: RodentForm = {
  id: 'mouse',
  joints: {
    body: [0.216, -0.015], loin: [0.246, -0.112], hips: [0.184, -0.208], chest: [0.18, 0.08],
    neck: [[0.2, 0.13], [0.216, 0.154]], head: [0.222, 0.174], jaw: [0.22, 0.24],
    fore: { x: 0.053, foot: 0.052, blade: [0.212, 0.06], shoulder: [0.154, 0.132], elbow: [0.105, 0.074], wrist: [0.038, 0.105], ball: [0.017, 0.127] },
    hind: { x: 0.084, foot: 0.087, hip: [0.174, -0.19], knee: [0.13, -0.02], hock: [0.03, -0.196], ball: [0.017, -0.054] },
  },
  head: 1.55,
  tail(t) {
    const w = t.body.bush, bare = (a: number, b: number) => (f: number): [number, number] => { const r = lerp(a, b, Math.pow(f, 0.8)) * w; return [r, r]; }, long: YZ[] = [[0.118, -0.302], [0.088, -0.366], [0.053, -0.432], [0.031, -0.506], [0.024, -0.583], [0.025, -0.66], [0.034, -0.737], [0.058, -0.81], [0.1, -0.874], [0.158, -0.922]];
    switch (t.options.tail) {
      case 'tuft': return { line: long, r: bare(0.0225, 0.0115), kind: 'thin', hair: (f) => 0.012 + 0.05 * edge(f, 0.8, 0.25) };
      case 'bush': return { line: [[0.138, -0.302], [0.132, -0.362], [0.142, -0.422], [0.172, -0.475], [0.216, -0.515], [0.27, -0.538], [0.328, -0.542]], r: (f) => { const s = Math.sin(Math.PI * Math.min(1, 0.22 + 0.75 * f)); return [(0.016 + 0.03 * s) * w, (0.016 + 0.027 * s) * w]; }, kind: 'fur', hair: (f) => (0.03 + 0.045 * Math.sin(Math.PI * Math.min(1, 0.15 + 0.72 * f))) * w };
      case 'stub': return { line: [[0.122, -0.305], [0.128, -0.33], [0.138, -0.352]], r: (f) => [(0.019 - 0.008 * f) * w, (0.017 - 0.007 * f) * w], kind: 'fur', hair: () => 0.012 };
      default: return { line: long, r: bare(0.025, 0.0105), kind: 'bare' };
    }
  },
};

/** The hair of a guinea pig grows out of whorls: where they are, by the body's own measures. */
const whorls = (k: Kit): V3[] => { const [, hy, hz] = k.j('Hips'), [, cy, cz] = k.j('Chest'), [, by, bz] = k.j('Body'); return [[0.2, hy + 0.02, hz - 0.02], [-0.2, hy + 0.02, hz - 0.02], [0.2, by, bz + 0.03], [-0.2, by, bz + 0.03], [0.04, by + 0.3, lerp(bz, hz, 0.5)], [0.2, cy, cz + 0.02], [-0.2, cy, cz + 0.02], [0, cy + 0.3, cz]].map(([x, y, z]) => k.flesh.onto([x, y, z], true).p.toArray() as V3); };

function paint(p: Spot, c: Colors, t: Traits): void {
  const W = whereOf(p, t), { u, v, z, head, trunk, fore, hind, tail, ear, wild, fine, N } = W, pat = t.pattern, body = trunk || p.part === 'haunch', nape = p.part === 'neck' ? 0.6 * p.ny - 0.8 * p.nz : 1;
  let low = W.low, feet = 0.03;
  p.set(c.coat);
  // the inside of the legs and the lower half of the face go with the belly
  if ((fore || hind) && p.nx * p.side < -0.35) low = 0.9;
  if (head) low = 1 - edge(v + 0.004 * wild + 0.35 * Math.max(0, 0.06 - z), p.part === 'cheek' ? -0.008 : 0.004, 0.006);
  if (pat === 'wild' || pat === 'golden' || pat === 'striped') {
    if (body || tail) p.mix(c.dark, (pat === 'golden' ? 0.22 : 0.42) * W.back).mix(c.dark, 0.34 * edge(fine + 0.3 * wild, 0.55, 0.25));
    if (head) p.mix(c.dark, 0.34 * edge(v + 0.006 * wild, 0.055, 0.03) * (1 - edge(u, 0.026, 0.02)));
    if (trunk && p.part === 'trunk') p.mix(c.rust, 0.5 * (1 - edge(p.y, N.back - 0.04, 0.07)) * (1 - low));
  }
  if (pat === 'wild') p.mix(c.light, 0.94 * low);
  if (pat === 'plain') p.mix(c.light, 0.45 * low);
  if (pat === 'golden') {
    // white to the flanks, a white flash behind the cheek with a dark one before it
    if (p.part === 'trunk') low = p.under(-14 + 14 * wild + 12 * jag(p, 0.05, t.seed), 5);
    if (fore) low = Math.max(low, edge(p.s, 0.45, 0.05));
    p.mix(c.light, 0.97 * low);
    if (p.part === 'cheek' || p.part === 'neck' || p.part === 'head') {
      const a = z + 0.55 * (v - 0.01) + 0.003 * wild, side = edge(u, 0.036, 0.008) * (1 - edge(v, 0.038, 0.008));
      p.mix(c.dark, 0.75 * side * edge(a, 0.012, 0.004) * (1 - edge(a, 0.026, 0.004))).mix(c.light, side * edge(a, -0.014, 0.004) * (1 - edge(a, 0.012, 0.004)));
    }
  }
  if (pat === 'striped') {
    // one dark line from the crown to the tail, and a flank in three arches
    if (p.part === 'trunk') low = p.under(-16 + 15 * Math.cos(((p.z - N.fore) / 0.125) * Math.PI * 2) + 5 * wild, 5);
    p.mix(c.light, 0.95 * low);
    const x = Math.abs(p.x) + 0.003 * wild;
    if (trunk || head) p.mix(c.dark, 0.9 * (1 - edge(x, 0.012, 0.005)) * edge(p.ny, 0.25, 0.1) * (head ? 1 - edge(z, 0.07, 0.01) : 1));
  }
  if (pat === 'hooded') {
    // the hood down to the shoulders, and a stripe on from it that comes and goes
    const hood = head || p.on === 'lid' ? 1 : p.part === 'neck' ? edge(nape + 0.2 * wild, -0.45, 0.06) : p.part === 'foreleg' ? 1 - edge(p.s + 0.05 * wild, 0.3, 0.03) : trunk ? edge(p.z + 0.022 * wild + 0.03 * jag(p, 0.05, t.seed), N.fore - 0.045, 0.006) * (1 - p.under(-34 + 14 * wild, 6)) : 0;
    const w = 0.02 + 0.02 * noise(0, 0, p.z, 0.06, t.seed) + 0.006 * wild, line = p.part === 'trunk' ? 1 - edge(Math.abs(p.x), w * (p.z < N.fore - 0.2 ? 0.8 + 1.6 * edge(noise(0, 1, p.z, 0.05, t.seed + 2), 0.4, 0.1) : 1), 0.005) : p.part === 'tail' && !p.on ? edge(p.ny, 0.4, 0.2) * 0.8 : 0;
    p.set(c.light).mix(c.coat, Math.max(hood, ear ? 1 : 0, line * edge(p.ny, 0.1, 0.1)));
    if (hood > 0.5) p.mix(c.dark, 0.3 * edge(fine, 0.5, 0.3));
  }
  if (pat === 'patched') {
    // three colours thrown over it in blocks, and a blaze
    const s = t.seed * 7, a = patches(p, 0.24, 0.5, s), b = patches(p, 0.26, 0.45, s + 5), blaze = head ? 1 - edge(u + 0.002 * wild, z > N.tip - 0.05 ? 0.03 : 0.0105 + 0.01 * edge(v, 0.06, 0.03), 0.003) : 0, mid = p.part === 'trunk' ? edge(p.z + 0.02 * wild, N.fore - 0.14, 0.006) * (1 - edge(p.z + 0.02 * wild, N.fore + 0.0, 0.006)) : 0;
    p.set(c.coat).mix(c.dark, head ? (p.side > 0 ? edge(W.eyeD + 0.0015 * wild, 0.0275, 0.002) : 0) : a).mix(c.light, Math.max(b * (head ? 0 : 1), mid, blaze));
    if (ear) p.set(c.dark);
  }
  if (pat === 'coarse') {
    if (body) p.mix(c.rust, 0.5 * edge(cloud(p.x, p.y, p.z, 0.09, t.seed), 0.5, 0.12)).mix(c.dark, 0.35 * edge(fine + 0.3 * wild, 0.45, 0.3));
    p.mix(c.light, 0.35 * low);
    if (head) p.mix(c.dark, 0.75 * edge(z + 0.006 * wild - 0.2 * Math.max(0, v - 0.03), N.tip - 0.036, 0.012));
    if (fore || p.part === 'hindleg' || p.part === 'foot') p.mix(c.dark, 0.55 * (1 - edge(p.y + 0.02 * wild, 0.12, 0.06)));
  }
  if (tail && t.options.tail !== 'long') p.mix(c.dark, 0.6 * edge(W.tailAt + 0.05 * wild, t.options.tail === 'tuft' ? 0.8 : 0.1, 0.1) * (p.on === 'brush' || t.options.tail === 'tuft' ? 1 : 0.6));
  if (ear && pat !== 'hooded' && pat !== 'patched') p.mix(c.earIn, 0.35);
  if (pat === 'patched') feet = 0.022;
  bareFeet(p, c, W, feet, pat === 'patched' && patches(p, 0.24, 0.5, t.seed * 7) > 0.5 ? c.dark : c.skin);
  rodentFace(p, c, t, W);
}

function parts(k: Kit): void {
  const tail = k.opt('tail'), w = k.b('bush'), small = k.opt('ears') === 'small', fur = k.b('fur');
  rodentParts(k, { claws: k.traits.pattern === 'coarse' ? 0.012 : 0.006, whiskers: k.traits.pattern === 'coarse' ? 0.6 : 1, ear: small ? { wide: 0.85, cup: 0.9 } : k.opt('ears') === 'petal' ? { wide: 1.15, long: 0.95, cup: 0.45 } : {} });
  if (tail === 'tuft') brush(k, { gap: 0.02, wide: 0.0075 * w, rise: 0.28 });
  if (tail === 'bush') brush(k, { gap: 0.022, wide: 0.0105 * w, rise: 0.5 });
  if (k.opt('coat') === 'whorls') {
    const at = whorls(k).map((q) => new Vector3(...q));
    k.shag((q) => (q.part === 'trunk' || q.part === 'haunch' || (q.part === 'neck' && q.s < 0.7) ? 0.95 : 0), { len: 0.03 + 0.03 * fur, wide: 0.0125, gap: 0.0235, rise: 0.3, droop: 0.12, thick: 0.36, points: 3, seed: 8, way: (p) => { const c = at.reduce((a, b) => (b.distanceToSquared(p) < a.distanceToSquared(p) ? b : a)), d = p.clone().sub(c); return d.normalize().add(new Vector3(0, -0.25, -0.15)); } });
    // the crest on its forehead
    const { h } = notes(k.traits), o = new Vector3(...h(0, 0.086, 0.04)), skin = k.on('Head');
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2, r = i % 2 ? 0.008 : 0.004, q = k.flesh.onto(o.clone().add(new Vector3(Math.sin(a) * r, 0, Math.cos(a) * r))); k.lock(q.p, [Math.sin(a), 0.75, Math.cos(a)], { len: 0.036, wide: 0.0095, droop: 0.5, thick: 0.4, points: 3, skin }); }
  }
  rodentFur(k);
}

/** On its hind feet, the hips over them, as somebody walks who has read about it: one foot before the other, the hands swinging against them. */
function strut(p: APose, a: ClipContext, u: number, half: number, high = 0.5): void {
  stood(p, a);
  haunches(p, a, 1, 66, high);
  p.z -= 0.1;
  for (const [id, d] of [['HL', 0], ['HR', 0.5]] as const) { const s = step(u, d, 0.6), g = p.legs[id]; sole(p, id, s, { half, mid: 0.02, lift: 0.26, roll: 0.25, curl: 16, keep: 0.4 }); g.lay *= 0.9; }
  p.x += 0.13 * wave(u - 0.05);
  p.roll -= 4 * wave(u - 0.05);
  p.y += 0.05 * Math.cos(4 * Math.PI * (u - 0.3));
  p.hips(0, 9 * Math.cos(2 * Math.PI * (u - 0.05)), 0);
}
const CLIPS: Record<string, AnimalClip | null> = {
  Call: clip('Squeak', 'voice', 1.7, false, (p, t, _u, a) => {
    stood(p, a);
    // up on its toes, everything it has into it, three times
    const on = [0.5, 0.74, 0.98], w = on.reduce((m, b, i) => Math.max(m, hold(t, b - 0.06, b, b + 0.05 + 0.06 * (i === 2 ? 1 : 0), b + 0.15 + 0.08 * (i === 2 ? 1 : 0))), 0), k = hold(t, 0, 0.44, 1.2, 1.67);
    haunches(p, a, k, 50, 0.12);
    p.y += 0.12 * w;
    p.neck({ up: 8 * w }).head({ up: 16 * w - 2, tilt: 5 * wave(t * 1.3) * k });
    p.jaw(30 * w);
    hands(p, Math.min(1, 2 * k), { up: -0.24 + 0.16 * w, ahead: 0.55, out: 0.2 + 0.1 * w, curl: 50 - 30 * w });
    p.spine({ arch: -7 * w });
    ears(p, { back: 6 + 20 * w });
    restTail(p, a, 0);
    if (tailKind(a) === 'cord') p.tail({ curl: 26 * w });
    p.blink(0.75 * w);
  }, { marks: { call: 0.48 } }),
  RunWheel: clip('Run in its wheel', 'tricks', 'trot', true, (p, _t, u, a) => {
    carriedRun(p, a);
    // the ground comes up before it and behind it, and goes away under it for ever
    const g = a.gaits.trot, R = 7.4;
    trip(p, a, u, g);
    p.y += 0.09 + (a.body.heels > 0.4 ? -0.1 : 0.6 * Math.max(0, a.body.bulk - 1.05)) - 0.04 * Math.cos(4 * Math.PI * (u - 0.46));
    p.z += 0.06;
    p.up += 5;
    p.spine({ arch: -12, left: 5 * Math.cos(2 * Math.PI * u) });
    p.neck({ up: 10 }).head({ up: 4 + 2 * wave(u * 2) });
    const L = legOf(p.skel);
    for (const l of p.skel.legs) { const q = p.legs[l.id], z = (p.skel.at[p.skel.index[l.toe]].z / L + q.ahead) + 0.3, up = R - Math.sqrt(Math.max(0.1, R * R - z * z)); q.up += up; q.tip += (-Math.asin(z / R) / D) * 0.12; }
    ears(p, { back: 26 + 5 * wave(u * 2) });
    runTail(p, a, u * 2, 22, 6);
    p.blink(0.1);
  }, { speed: 0 }),
  Strut: clip('Walk on its hind legs', 'tricks', 'walk', true, (p, _t, u, a) => {
    const g = a.gaits.walk;
    strut(p, a, u, g.stride * 0.6 * 0.5 * 0.7);
    const w = Math.cos(2 * Math.PI * (u - 0.05));
    p.neck({ left: -3 * w, up: 4 }).head({ left: -4 * w, up: 2 + 2 * wave(u * 2) });
    hands(p, 1, { up: -0.42 + 0.06 * Math.max(0, -w), ahead: 0.4 - 0.3 * w, out: 0.24, curl: 40 }, 'FL');
    hands(p, 1, { up: -0.42 + 0.06 * Math.max(0, w), ahead: 0.4 + 0.3 * w, out: 0.24, curl: 40 }, 'FR');
    ears(p, { back: 4 * wave(u * 2) });
    if (tailKind(a) === 'cord') tailAs(p, 1, (f) => -30 * (1 - f) + 34 * f, (f) => 16 * wave(u - 0.4 * f) * f);
    else restTail(p, a, u);
  }, { speed: 0.7 }),
  Thrust: clip('Thrust, as with a sword', 'fight', 1.96, false, (p, t, _u, a) => {
    stood(p, a);
    // on guard, a feint, and a lunge as long as it is itself; back on guard before anybody has seen it
    const k = hold(t, 0, 0.58, 1.36, 1.94), feint = hold(t, 0.48, 0.6, 0.64, 0.76), draw = hold(t, 0.68, 0.84, 0.88, 0.98), go = hold(t, 0.84, 1.1, 1.18, 1.5), guard = k * (1 - go);
    haunches(p, a, k, 58, 0.3 * k);
    p.left += 34 * k - 16 * go;
    p.z += 0.5 * go - 0.08 * draw + 0.08 * feint;
    p.y -= 0.12 * go + 0.05 * draw;
    p.up -= 15 * go;
    // (the right foot goes out with it, the left stays where it was)
    p.leg('HR', { ahead: 0.35 * k + 0.95 * go, up: 0.2 * hold(t, 0.86, 0.94, 0.96, 1.04) + 0.12 * hold(t, 1.14, 1.26, 1.26, 1.41), out: 0.06 * k, lay: p.legs.HR.lay });
    p.leg('HL', { ahead: -0.2 * k, lay: 1 - 0.7 * go, toe: 30 * k });
    p.neck({ left: -20 * k + 8 * go }).head({ left: -14 * k + 6 * go, up: 9 * go - 2 });
    hands(p, Math.min(1, 2 * k), { up: -0.12 - 0.05 * go + 0.1 * draw, ahead: 0.55 * guard + 0.98 * go + 0.25 * feint - 0.2 * draw, out: 0.12, curl: -6 }, 'FR');
    hands(p, Math.min(1, 2 * k), { up: 0.12 * k + 0.2 * go, ahead: 0.1 - 0.35 * go, out: 0.62, curl: 60 }, 'FL');
    p.turn('RightFingers', 34 * k);
    ears(p, { back: 10 * k + 24 * go });
    if (tailKind(a) === 'cord') tailAs(p, 1, (f) => lerp(-42 * (1 - f) + 2, 10 + 40 * f, k), (f) => 24 * f * (1 - k)); else restTail(p, a, 0);
    p.blink(0.15 * k);
  }, { into: 'Idle', marks: { hit: 1.08 } }),
  Bow: clip('Bow', 'feel', 2.8, false, (p, t, _u, a) => {
    stood(p, a);
    // up, one hand on the heart, the other thrown wide, and down as far as a mouse goes
    const k = hold(t, 0, 0.62, 2.1, 2.76), d = hold(t, 0.66, 1.15, 1.5, 2.05);
    haunches(p, a, k, 60, 0.22);
    p.up -= 34 * d;
    p.z -= 0.12 * d;
    p.spine({ arch: 16 * d });
    p.neck({ up: -10 * d }).head({ up: -12 * d });
    p.leg('HR', { ahead: -0.3 * d });
    hands(p, Math.min(1, 2 * k), { up: -0.2, ahead: 0.42 - 0.12 * d, out: 0.02, curl: 60 }, 'FL');
    hands(p, Math.min(1, 2 * k), { up: -0.2 + 0.3 * hold(t, 0.45, 0.75, 0.85, 1.15) - 0.1 * d, ahead: 0.5 - 0.35 * d, out: 0.25 + 0.6 * d, curl: 20 }, 'FR');
    ears(p, { back: 16 * d });
    restTail(p, a, 0);
    p.blink(0.9 * d);
  }),
};
const carriedRun = (p: APose, a: ClipContext): void => stood(p, a, 0.7);

// ---- what it wears --------------------------------------------------------------------------------------------------------------------------------
const KIN = ['mouse', 'squirrel'], TAU = Math.PI * 2;
/** Knitting: a flat piece along a line in bands of two wools, and a fringe at its end. */
function knitted(k: Kit, line: Edge[], wide: number, thick: number, bands: number, fringe: number): void {
  const n = line.length - 1, step = n / bands;
  for (let b = 0; b < bands; b++) tape(k, b % 3 === 2 ? 'band' : 'wool', line.slice(Math.round(b * step), Math.round((b + 1) * step) + 1), wide, thick);
  const e = line[n], d = e.p.clone().sub(line[n - 1].p).normalize(), x = new Vector3().crossVectors(d, e.n).normalize();
  if (fringe) for (let i = 0; i < 7; i++) { const a = e.p.clone().addScaledVector(x, (i / 3 - 1) * wide * 0.86).addScaledVector(e.n, thick * 0.4), q = a.clone().addScaledVector(d, fringe * (0.85 + 0.3 * ((i * 5) % 3) / 2)).addScaledVector(x, (i / 3 - 1) * 0.12 * fringe); k.cord('band', [a, a.clone().lerp(q, 0.5).addScaledVector(e.n, thick * 0.3), q], wide * 0.13, e.skin, { cols: 5 }); }
}
const WEAR: WearDef[] = [
  {
    id: 'mouse-thimble', label: 'Thimble helmet', about: 'Found under a sewing box. Dented once, by a cat, and worn since.', slot: 'head', for: KIN,
    channels: { steel: { kind: 'metal', color: '#b9c0c6' }, dent: { kind: 'metal', color: '#6c747c' }, thread: { kind: 'braid', color: '#b8483c' }, felt: { kind: 'felt', color: '#d8c39a' } },
    build(k) {
      const { hs, h } = notes(k.traits), m = crownAt(k, 0.044, 0.074, 10, -9), s = k.on('Head'), at = (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(m), wall: [number, number][] = [[0.0365, 0.011], [0.0345, 0.024], [0.0325, 0.037], [0.0298, 0.048], [0.0245, 0.0555], [0.013, 0.0595], [0.0005, 0.0605]];
      mop(k);
      turned(k, 'steel', [[0.033, -0.006], [0.0395, -0.0045], [0.0412, -0.0005], [0.0395, 0.0035], [0.0372, 0.005], [0.038, 0.0078], [0.0372, 0.0102], ...wall], m, s, 34);
      turned(k, 'felt', [[0.0398, -0.0075], [0.041, -0.0055], [0.0395, -0.003]], m, s, 30);
      // rows of dents, every one between two of the row below it
      const c = curve(wall.map(([r, y]) => new Vector3(r, y, 0)));
      [0.13, 0.27, 0.41, 0.55, 0.68, 0.8].forEach((f, i) => {
        const p = c(f), d = c(f + 0.02).sub(c(f - 0.02)).normalize(), n = Math.round((TAU * p.x) / 0.0118);
        for (let j = 0; j < n; j++) { const a = ((j + 0.5 * (i % 2)) / n) * TAU, out = new Vector3(d.y * Math.cos(a), -d.x, d.y * Math.sin(a)).transformDirection(m); dot(k, 'dent', at(Math.cos(a) * p.x, p.y, Math.sin(a) * p.x), out, 0.0036 * hs * (0.6 + 0.4 * (p.x / 0.036)), s, 0.0008 * hs); }
      });
      for (let j = 0; j < 7; j++) { const a = (j / 7) * TAU; dot(k, 'dent', at(Math.cos(a) * 0.0078, 0.0602, Math.sin(a) * 0.0078), new Vector3(0, 1, 0).transformDirection(m), 0.0026 * hs, s, 0.0008 * hs); }
      // held on by a red thread, tied under the chin
      k.strap('thread', h(0, 0.03, 0.044), [0, 0.1, 1], { wide: 0.0058 * hs, thick: 0.0026 * hs, off: 0.001, limbs: true, skin: () => s });
    },
  },
  {
    id: 'mouse-nightcap', label: 'Nightcap', about: 'Striped, with a bobble at the end, and never on straight.', slot: 'head', for: KIN,
    channels: { stripe: { kind: 'cloth', color: '#5d82a8' }, linen: { kind: 'cloth', color: '#f2ead6' }, cuff: { kind: 'knit', color: '#fbf6ea' }, bobble: { kind: 'felt', color: '#d85a4a' } },
    build(k) {
      const { hs } = notes(k.traits), m = crownAt(k, 0.043, 0.07, 6, -7), s = k.on('Head'), at = (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(m), line = curve([[0, 0.004, 0], [0, 0.03, -0.002], [0.002, 0.054, -0.014], [0.008, 0.066, -0.042], [0.022, 0.058, -0.074], [0.036, 0.034, -0.096], [0.043, 0.004, -0.106]].map((p) => at(...(p as V3))));
      mop(k);
      // the bag of it in bands, that goes over between the ears and hangs down behind one of them
      const N = 13, r = (f: number) => hs * (f < 0.16 ? lerp(0.041, 0.0375, f / 0.16) : lerp(0.0375, 0.006, Math.pow((f - 0.16) / 0.84, 0.72))) * (1 + 0.05 * Math.sin(f * 34));
      for (let i = 0; i < N; i++) sweep(k.sink(i % 2 ? 'linen' : 'stripe'), Array.from({ length: 5 }, (_, j) => line((i + j / 4) / N)), (f) => r((i + f) / N) * (1 + 0.05 * Math.sin(Math.PI * f)), s, { cols: k.n(20), caps: i === N - 1 });
      // a thick knitted edge
      sweep(k.sink('cuff'), Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * TAU; return at(Math.cos(a) * 0.041, 0.002 + 0.0012 * Math.sin(a * 20), Math.sin(a) * 0.0425); }), (f) => 0.0088 * hs * (1 + 0.06 * Math.cos(f * TAU * 20)), s, { closed: true, cols: 9 });
      const e = line(1).add(new Vector3(0, -0.006 * hs, 0));
      k.bead('bobble', e, 0.0125 * hs, s, { rows: 8, cols: 12 });
      for (let i = 0; i < 40; i++) { const y = 1 - (i + 0.5) / 20, a = i * 2.4, q = Math.sqrt(1 - y * y), d = new Vector3(Math.cos(a) * q, y, Math.sin(a) * q); k.lock(e.clone().addScaledVector(d, 0.009 * hs), d, { len: 0.0115 * hs, wide: 0.0042 * hs, thick: 0.6, points: 3, skin: s, sink: 'bobble' }); }
    },
  },
  {
    id: 'mouse-monocle', label: 'Monocle', about: 'For reading the small print on a cheese.', slot: 'face', for: KIN,
    channels: { gold: { kind: 'metal', color: '#d6a640' }, glass: { kind: 'glass', color: '#7fb0bd', opacity: 0.1 }, cord: { kind: 'cloth', color: '#2c2530' } },
    build(k) {
      const { hs, h, eye } = notes(k.traits), s = k.on('Head'), r = 0.0185 * k.b('eyes') * hs, n = new Vector3(1, 0.2, 0.72).normalize(), c = new Vector3(...eye).addScaledVector(n, r * 1.02), y = new Vector3(0, 1, 0).addScaledVector(n, -n.y).normalize(), x = new Vector3().crossVectors(y, n), R = r * 1.3, on = (a: number, q: number, l = 0) => c.clone().addScaledVector(x, Math.cos(a) * q).addScaledVector(y, Math.sin(a) * q).addScaledVector(n, l);
      sweep(k.sink('gold'), Array.from({ length: 30 }, (_, i) => on((i / 30) * TAU, R)), 0.0027 * hs, s, { closed: true, cols: 8 });
      sheet(k.sink('glass'), 3, 24, (u, v, out) => { out.copy(on(u * TAU, R * v * 0.98, r * 0.16 * (1 - v * v))); }, () => s, n, true);
      // the little wing it is held by, and the cord from it round to the back of the neck
      const a0 = -60 * D, w = on(a0, R * 1.14);
      k.bead('gold', w, [0.0036 * hs, 0.0036 * hs, 0.0022 * hs], s, { rows: 5, cols: 8 });
      const t = tailor(k), nape = t.n1.clone().add(new Vector3(0, 0.02, -0.02)), low = k.flesh.hit(nape, [1, -0.35, 0.25], 1) ?? nape, back = k.flesh.hit(nape, [0.45, 1, -0.2], 1) ?? nape, cheek = new Vector3(...h(0.05, 0.004, 0.05));
      const q = k.flesh.onto(cheek), path = curve([w, w.clone().lerp(q.p, 0.55).addScaledVector(q.n, 0.012 * hs).add(new Vector3(0.004, -0.012 * hs, 0)), q.p.clone().addScaledVector(q.n, 0.004), low.clone().add(new Vector3(0.007, -0.002, 0)), low.clone().lerp(back, 0.55).add(new Vector3(0.012, 0.006, 0)), back.clone().add(new Vector3(0.002, 0.004, 0))]);
      k.cord('cord', Array.from({ length: 15 }, (_, i) => { const p = path(i / 14); if (i < 6) return p; const e = k.flesh.onto(p); return e.p.addScaledVector(e.n, 0.004); }), 0.0021 * hs, (p) => (p.distanceTo(w) < 0.03 * hs ? s : k.skinAt(p)), { cols: 5 });
    },
  },
  {
    id: 'mouse-cheese', label: 'Wedge of cheese', about: 'Carried by one corner. It suits everything that is done with the hands at the mouth.', slot: 'face', for: KIN,
    channels: { cheese: { kind: 'rubber', color: '#f4c542' }, hole: { kind: 'rubber', color: '#c98f1e' }, rind: { kind: 'leather', color: '#c5562e' } },
    build(k) {
      const { hs, h, tip } = notes(k.traits), s = k.on('Head'), m = new Matrix4().makeTranslation(...h(0.002, -0.036, tip - 0.021)).multiply(new Matrix4().makeRotationX(9 * D)).multiply(new Matrix4().makeRotationY(-14 * D)).scale(new Vector3(hs, hs, hs).multiplyScalar(1.12)), at = (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(m), H = 0.024, L = 0.058, W = 0.025;
      // the wedge from above: two bites out of its point, the round side with the rind
      const line: [number, number][] = [[0.0035, 0.002], [0.006, 0.0065], [0.0068, 0.0072]];
      for (let i = 1; i <= 8; i++) line.push([lerp(0.0068, W, i / 8), lerp(0.0072, L, i / 8)]);
      const back: [number, number][] = Array.from({ length: 9 }, (_, i) => { const x = lerp(W, -W, i / 8); return [x, L + 0.0062 * (1 - (x / W) ** 2)]; });
      line.push(...back.slice(1, 8));
      for (let i = 8; i >= 1; i--) line.push([-lerp(0.0062, W, i / 8), lerp(0.0062, L, i / 8)]);
      line.push([-0.0066, 0.0045], [-0.0034, 0.0052], [-0.002, 0.0012]);
      line.reverse();
      slab(k, 'cheese', line, H, m, s, { round: 0.0016 });
      sweep(k.sink('rind'), back.map(([x, z]) => at(x, H / 2, z + 0.0006)), () => [(H / 2 + 0.0008) * hs, 0.0026 * hs], s, { cols: 8, caps: true, up: new Vector3(0, 1, 0).transformDirection(m) });
      // holes: on the top and in both cut sides, with a lip round each
      const hole = (p: Vector3, n: Vector3, r: number) => { dot(k, 'hole', p, n, [r * hs, r * 0.86 * hs], s, 0.0005 * hs); const y = (Math.abs(n.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(0, 0, 1)).addScaledVector(n, -(Math.abs(n.y) < 0.9 ? n.y : n.z)).normalize(), x = new Vector3().crossVectors(y, n); sweep(k.sink('cheese'), Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * TAU; return p.clone().addScaledVector(x, Math.cos(a) * r * hs).addScaledVector(y, Math.sin(a) * r * 0.86 * hs).addScaledVector(n, 0.0004 * hs); }), 0.0011 * hs, s, { closed: true, cols: 5 }); }, up = new Vector3(0, 1, 0).transformDirection(m);
      for (const [x, z, r] of [[0.004, 0.024, 0.0034], [-0.007, 0.041, 0.0058], [0.01, 0.046, 0.0042], [0.001, 0.055, 0.0026]]) hole(at(x, H, z), up, r);
      for (const g of [1, -1]) { const n = new Vector3(g * (L - 0.007), 0, -(W - 0.0066)).normalize().transformDirection(m); for (const [f, y, r] of g > 0 ? [[0.3, 0.013, 0.0046], [0.62, 0.009, 0.0062], [0.85, 0.017, 0.0035]] : [[0.36, 0.01, 0.0052], [0.66, 0.0155, 0.0048], [0.88, 0.0075, 0.0038]]) hole(at(g * lerp(0.0065, W, f), y, lerp(0.0068, L, f)), n, r); }
    },
  },
  {
    id: 'mouse-scarf', label: 'Knitted scarf', about: 'Two wools, both ends of a ball. One end always hangs behind.', slot: 'neck', for: KIN,
    channels: { wool: { kind: 'knit', color: '#c2453d' }, band: { kind: 'knit', color: '#f1dfb4' } },
    build(k) {
      const a = k.need('neck'), t = tailor(k), w = clamp(a.r * 0.5, 0.032, 0.06), th = 0.0105, o = a.at.clone().addScaledVector(a.ahead, -0.006);
      // twice round, the second time a little lower
      k.strap('wool', o.clone().addScaledVector(a.ahead, -0.35 * w), a.ahead.clone().add(new Vector3(0.12, 0, 0)), { wide: w, thick: th, off: 0.004, round: true, skin: k.skinAt });
      k.strap('wool', o.clone().addScaledVector(a.ahead, 0.24 * w), a.ahead.clone().add(new Vector3(-0.14, 0.05, 0)), { wide: w * 0.86, thick: th * 1.15, off: 0.007, round: true, skin: k.skinAt });
      // the knot at its left, one end down over the breast, the other over the shoulder on the back
      const ring = k.ring(o, a.ahead, 36, 0.012), knot = ring[13], s = k.skinAt(knot.p);
      const lay = (pts: Vector3[], n: number): Edge[] => { const l = along(k, pts, 0.007, n); l.forEach((e, i) => { const f = Math.max(0, 1 - i / 5); e.p.addScaledVector(e.n, 0.008 * f); }); return l; };
      const down = k.flesh.hit([0, t.sh.y - 0.01, t.sh.z - 0.01], [0.42, -0.42, 1], 1) ?? knot.p, z1 = lerp(k.j('Body')[2], k.j('Chest')[2], 0.75), up = t.side(z1, 34), far = t.side(z1 - 0.1, 44);
      knitted(k, lay([knot.p, knot.p.clone().lerp(down, 0.5), down], 14), w * 0.42, 0.007, 7, w * 0.5);
      knitted(k, lay([knot.p, ring[8].p, up, far], 20), w * 0.42, 0.007, 10, w * 0.5);
      k.bead('wool', knot.p.clone().addScaledVector(knot.n, 0.006), [w * 0.42, w * 0.44, w * 0.34], s, { rows: 8, cols: 12 });
      k.cord('band', Array.from({ length: 7 }, (_, i) => { const q = (i / 6 - 0.5) * 2.4; return knot.p.clone().addScaledVector(knot.n, 0.006 + w * 0.36 * Math.cos(q)).add(new Vector3(0, Math.sin(q) * w * 0.42, 0)); }), w * 0.07, s, { cols: 6 });
    },
  },
  {
    id: 'mouse-tag', label: 'Laboratory number', about: 'A plate on a chain of beads. It answers to its name as well.', slot: 'neck', for: KIN,
    channels: { steel: { kind: 'metal', color: '#c6ccd0' }, plate: { kind: 'metal', color: '#e8c25a' }, print: { kind: 'plastic', color: '#3a3532' } },
    build(k) {
      const a = k.need('neck'), n = Math.max(24, Math.round((TAU * a.r * 1.15) / 0.0145)), ring = k.ring(a.at, a.ahead, n, 0.005, true), low = ring.reduce((m, q) => (q.p.y < m.p.y ? q : m));
      ring.forEach((q) => k.bead('steel', q.p, 0.0058, k.skinAt(q.p), { rows: 6, cols: 8 }));
      k.press(ring.map((q) => q.p), 0.02);
      const breast = tailor(k).front(0.004, 0.3, 0.42)[0], n1 = new Vector3(0, -0.64, 0.77).normalize(), s = k.on('Neck1'), up = new Vector3(0, 0.77, 0.64).normalize(), W = 0.04, H = 0.029, c = breast.p.clone().addScaledVector(n1, 0.022 + 0.5 * tailor(k).fat).add(new Vector3(0, 0.004, 0)), x = new Vector3(1, 0, 0), p = (u: number, v: number, l = 0) => ({ p: c.clone().addScaledVector(x, u * W).addScaledVector(up, v * H).addScaledVector(n1, 0.005 + l), n: n1, skin: s });
      // (it hangs before the breast, a little under the upright, so that it is read when the mouse sits up)
      slab(k, 'plate', Array.from({ length: 28 }, (_, i) => { const a = (-i / 28) * TAU, e = boxed(5)(a); return [Math.cos(a) * e * W, Math.sin(a) * e * H] as [number, number]; }).reverse(), 0.005, new Matrix4().makeBasis(x, n1, up.clone().negate()).setPosition(c), s, { round: 0.0014 });
      sweep(k.sink('steel'), Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * TAU, e = boxed(5)(a) * 0.98; return p(Math.cos(a) * e, Math.sin(a) * e, -0.0015).p; }), 0.0026, s, { closed: true, cols: 6 });
      k.press([-0.9, 0, 0.9].flatMap((u) => [-1, 0, 1].map((v) => p(u, v, -0.004).p)), 0.034);
      // hung by a split ring through a hole in its top
      const e = p(0, 0.78, 0.001);
      dot(k, 'print', e.p, e.n, 0.0044, s);
      const from = low.p.clone().add(new Vector3(0, -0.002, 0)), out = e.n.clone().multiplyScalar(0.006);
      k.cord('steel', [e.p.clone().addScaledVector(e.n, 0.001), e.p.clone().lerp(from, 0.45).add(out), from.clone().add(out), from.clone().lerp(e.p, 0.4).addScaledVector(e.n, 0.001), e.p], 0.0026, s, { cols: 5 });
      // No 7, stamped
      const pen = (pts: [number, number][], w = 0.0027) => k.cord('print', pts.map(([u, v]) => p(u, v, 0.0006).p), w, s, { cols: 5 });
      pen([[-0.68, -0.52], [-0.68, 0.38]]), pen([[-0.68, 0.38], [-0.3, -0.52]]), pen([[-0.3, -0.52], [-0.3, 0.38]]);
      pen(Array.from({ length: 9 }, (_, i) => [-0.02 + 0.13 * Math.cos(i * 0.785), 0.18 + 0.19 * Math.sin(i * 0.785)] as [number, number]), 0.0019), pen([[-0.14, -0.2], [0.1, -0.2]], 0.0019);
      pen([[0.28, 0.42], [0.74, 0.42]], 0.0037), pen([[0.74, 0.42], [0.55, -0.02], [0.46, -0.58]], 0.0037);
    },
  },
  {
    id: 'mouse-waistcoat', label: 'Waistcoat', about: 'Check before, silk behind, four buttons and a pocket. The last button is left open, as it should be.', slot: 'body', for: KIN,
    channels: { tweed: { kind: 'check', color: '#4f7a58' }, silk: { kind: 'stripe', color: '#8f3f4a' }, piping: { kind: 'cloth', color: '#ecd59a' }, brass: { kind: 'metal', color: '#dcae48' }, hole: { kind: 'cloth', color: '#33281f' }, hanky: { kind: 'cloth', color: '#f6efe2' } },
    build(k) {
      const t = tailor(k), th = 0.0068, kz = Math.min(k.j('LeftShin')[2] + 0.056, t.sh.z - 0.1), bl = k.j('Loin'), bo = k.j('Body'), back = (p: Vector3) => p.y - (lerp(bl[1], bo[1], clamp((p.z - bl[2]) / (bo[2] - bl[2]), 0, 1)) - 0.045) - 0.25 * (bo[2] - p.z), f = (p: Vector3, part: string) => (soft(part) && part !== 'foreleg' && part !== 'haunch' ? Math.min(p.z - lerp(kz + 0.016 * smoothstep(0.045, 0.1, Math.abs(p.x)), bl[2] + 0.004, smoothstep(bo[1] - 0.005, bo[1] + 0.04, p.y)), t.arm(p), t.haunch(p), t.neck(p) + 0.006) : -1);
      const all: Edge[][] = [...shell(k, 'tweed', th, (p, part) => Math.min(f(p, part), -back(p))), ...shell(k, 'silk', th, (p, part) => Math.min(f(p, part), back(p)))];
      for (const l of all) hem(k, 'piping', l, [0.0036, 0.0052]);
      // down the breast: the edge that is buttoned over, four buttons on it, the buttonholes sewn round
      const line = t.front(th + 0.001, 0.16, 0.92);
      tape(k, 'tweed', line, 0.013, 0.003);
      for (const g of [1, -1]) stitches(k, 'piping', line.map((e) => ({ ...e, p: e.p.clone().add(new Vector3(0.0098 * g, 0, 0)).addScaledVector(e.n, 0.0034) })), 0.001, 2);
      for (const i of [3, 8, 13, 18]) button(k, 'brass', { ...line[i], p: line[i].p.clone().addScaledVector(line[i].n, 0.0032) }, 0.0074, 'hole');
      // a pocket on its left with the corner of a handkerchief
      const at = t.side(kz + 0.026, 148), p = patch(k, 'tweed', at, { r: [0.0185, 0.0135], off: th, thick: 0.0032, shape: boxed(6), hem: 'piping', edge: 0.0019, up: [0, 0, 1] });
      for (const [u, a, b] of [[-0.35, -0.3, 0.9], [0.1, 0.05, 1.25], [0.5, 0.35, 0.8]]) k.lock(p(u, 0.55, -0.002).p, p(u + a, 0.55 + b, 0.004).p.sub(p(u, 0.55, -0.002).p), { len: 0.022, wide: 0.0088, thick: 0.35, points: 4, skin: k.skinAt(at), sink: 'hanky' });
    },
  },
  {
    id: 'mouse-sword', label: 'Needle and button', about: 'A darning needle for a sword, a coat button for a shield, and both carried on a length of thread.', slot: 'back', for: KIN,
    channels: { needle: { kind: 'metal', color: '#cdd3d8' }, button: { kind: 'plastic', color: '#c94a3a' }, hole: { kind: 'plastic', color: '#5a1f1b' }, thread: { kind: 'braid', color: '#e6cf9c' }, grip: { kind: 'braid', color: '#3f5f86' }, brass: { kind: 'metal', color: '#cf9f42' } },
    build(k) {
      const t = tailor(k), z0 = lerp(k.j('Body')[2], k.j('Chest')[2], 0.12), over = (z: number, deg: number, off: number) => { const p = t.side(z, deg), n = k.flesh.normal(p.x, p.y, p.z, new Vector3(), undefined, true); return { p: p.clone().addScaledVector(n, off), n }; }, near = over(z0, 30, 0), n = near.n.clone().lerp(new Vector3(0.5, 0.86, 0), 0.5).normalize(), s = k.trunkAt(near.p), z = new Vector3(0, 0, 1).addScaledVector(n, -n.z).normalize(), x = new Vector3().crossVectors(n, z), R = clamp(0.076 * k.b('bulk'), 0.06, 0.095), fat = 0.6 * t.fat;
      // the thread, twice across from the right shoulder to the left side
      const g = k.need('girth');
      for (const [o, w] of [[0, 0.0085], [0.013, 0.007]]) k.strap('thread', new Vector3(0, g.at.y + 0.004, g.at.z - 0.004 - o), [0.5, 0.18, 1], { wide: w, thick: 0.0045, off: 0.003, round: true, skin: k.skinAt });
      // the needle under the shield, slantwise: its point behind the left flank, its eye over the right shoulder; as low as the back lets it lie
      const L = 0.148 * Math.max(1, 0.4 + 0.6 * k.b('trunk')), a = over(z0 + 0.5 * L, -26, 0.02 + fat).p, b = over(z0 - 1.6 * L, 38, 0.012 + fat).p, dir = a.clone().sub(b).normalize(), up = new Vector3(0, 1, 0).addScaledVector(dir, -dir.y).normalize(), c = b.clone().addScaledVector(dir, 1.45 * L);
      let lift = 0;
      for (let f = -1.4; f < 0.8; f += 0.1) { const q = c.clone().addScaledVector(dir, f * L), o = new Vector3(q.x * 0.3, k.j('Body')[1] - 0.05, q.z), w = q.clone().sub(o), l = w.length(), e = k.flesh.hit(o, w.normalize(), 1, true); if (e) lift = Math.max(lift, e.distanceTo(o) + 0.009 + fat - l); }
      const at = (f: number, e = 0) => c.clone().addScaledVector(dir, f * L).addScaledVector(up, lift + e);
      k.cord('needle', [-1.25, -1, -0.6, -0.2, 0.2, 0.62, 0.86].map((f) => at(f)), 0.006, s, { cols: 8 });
      k.spike('needle', [at(-1.25), at(-1.42), at(-1.56)], 0.006, s, { steps: 4, cols: 8 });
      // (the eye of it: two wires round a slit, threaded)
      for (const e of [1, -1]) k.cord('needle', [at(0.84), ...[0.9, 0.97, 1.04].map((f) => at(f, e * 0.0056)), at(1.1)], 0.0032, s, { cols: 6 });
      k.bead('needle', at(1.1), [0.0052, 0.0052, 0.0052], s, { rows: 6, cols: 8 });
      k.cord('grip', [at(0.97).addScaledVector(x, 0.004), at(0.98).add(new Vector3(-0.012, -0.004, 0.006)), at(0.98).add(new Vector3(-0.017, -0.026, 0.002)), at(0.98).add(new Vector3(-0.013, -0.045, 0.006))], 0.0021, s, { cols: 5 });
      // a guard of a bent pin, the grip wound with thread
      for (let i = 0; i < 9; i++) { const f = 0.6 + i * 0.028, q = at(f), u = new Vector3().crossVectors(dir, up).normalize(); sweep(k.sink('grip'), Array.from({ length: 10 }, (_, j) => { const a = (j / 10) * TAU; return q.clone().addScaledVector(up, Math.cos(a) * 0.0078).addScaledVector(u, Math.sin(a) * 0.0078); }), 0.0032, s, { closed: true, cols: 5 }); }
      const u = new Vector3().crossVectors(dir, up).normalize(), gd = at(0.57);
      k.cord('brass', [-1, -0.8, -0.4, 0, 0.4, 0.8, 1].map((f) => gd.clone().addScaledVector(u, f * 0.03).addScaledVector(dir, 0.009 * f * f * f * f - 0.002)), 0.0036, s, { cols: 7 });
      for (const f of [1, -1]) k.bead('brass', gd.clone().addScaledVector(u, f * 0.0305).addScaledVector(dir, 0.008), 0.005, s, { rows: 6, cols: 8 });
      // the button over it, with a rim, sewn on through its four holes
      const m = new Matrix4().makeBasis(x, n, z).setPosition(near.p.clone().addScaledVector(n, 0.02 + fat)).scale(new Vector3(R, R, R)), on = (a: number, r: number, h: number) => new Vector3(Math.cos(a) * r, h, Math.sin(a) * r).applyMatrix4(m);
      turned(k, 'button', [[0.02, -0.02], [0.8, -0.06], [0.99, 0.0], [1.03, 0.09], [0.98, 0.17], [0.88, 0.19], [0.79, 0.14], [0.68, 0.1], [0.3, 0.13], [0.0005, 0.14]], m, s, 36);
      for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + Math.PI / 4; dot(k, 'hole', on(a, 0.27, 0.133), n, 0.1 * R, s, 0.0008); }
      for (const [a, b] of [[45, 225], [135, 315]]) for (const o of [0.03, -0.03]) k.cord('thread', [on(a * D + o * 3, 0.25, 0.12), on(a * D, 0.13, 0.19), on(b * D, 0.13, 0.19), on(b * D - o * 3, 0.25, 0.12)], 0.0024, s, { cols: 5 });
      k.press([-1, -0.5, 0, 0.5, 1].flatMap((a) => [-1, -0.5, 0, 0.5, 1].map((b) => near.p.clone().addScaledVector(x, a * R).addScaledVector(z, b * R))), R * 0.42);
    },
  },
  {
    id: 'mouse-satchel', label: 'Courier\'s satchel', about: 'For letters no bigger than a stamp. Delivered by the back door, at night.', slot: 'back', for: KIN,
    channels: { leather: { kind: 'leather', color: '#9a5f34' }, dark: { kind: 'leather', color: '#5d3821' }, brass: { kind: 'metal', color: '#d3a748' }, thread: { kind: 'cloth', color: '#f0d9a6' }, paper: { kind: 'cloth', color: '#f7f0dd' }, wax: { kind: 'rubber', color: '#b8322c' } },
    build(k) {
      const t = tailor(k), g = k.need('girth'), z0 = lerp(k.j('Loin')[2], k.j('Body')[2], 0.62), hip = t.side(z0, 70), n = k.flesh.normal(hip.x, hip.y, hip.z, new Vector3(), undefined, true).setZ(0).lerp(new Vector3(1, 0.25, 0), 0.5).normalize(), z = new Vector3(0, 0, 1), y = new Vector3().crossVectors(z, n).normalize(), s = k.trunkAt(hip), W = clamp(0.122 * k.b('bulk'), 0.105, 0.155), H = W * 0.74, T = 0.04, c = hip.clone().addScaledVector(n, T / 2 + 0.006 + 0.4 * t.fat).addScaledVector(y, -0.012), m = new Matrix4().makeBasis(z, y, n.clone()).setPosition(c), at = (a: number, b: number, d: number) => new Vector3(a * W * 0.5, b * H * 0.5, d * T * 0.5).applyMatrix4(m);
      // the bag: a cushion with corners, wider at the bottom
      const P = (R: number, C: number, fn: (i: number, j: number) => [number, number, number]) => { const Q = new Float32Array(R * C * 3), G = new Float32Array(Q.length), p = new Vector3(); for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) { p.copy(at(...fn(i, j))); Q.set([p.x, p.y, p.z], (i * C + j) * 3); p.sub(c); G.set([p.x, p.y, p.z], (i * C + j) * 3); } return { Q, G }; };
      const pw = (q: number, e: number) => Math.sign(q) * Math.pow(Math.abs(q), e), body = P(13, 28, (i, j) => { const b = (i / 12 - 0.5) * Math.PI, a = (j / 28) * TAU, r = pw(Math.max(0, Math.cos(b)), 0.3); return [pw(Math.cos(a), 0.38) * r * (1.03 - 0.05 * Math.sin(b)), pw(Math.sin(b), 0.55), pw(Math.sin(a), 0.5) * r * (0.95 - 0.16 * Math.sin(b))]; });
      addGrid(k.sink('leather'), 13, 28, body.Q, () => s, { closed: true, hint: body.G });
      // two letters stick out behind the flap
      for (const [a, w, tip, d] of [[-0.3, 0.9, -9, -0.45], [0.24, 0.8, 7, -0.1]]) { const l = m.clone().multiply(new Matrix4().makeTranslation(a * W * 0.5, H * 0.5 + 0.006, d * T * 0.5)).multiply(new Matrix4().makeRotationZ(tip * D)); box(k.sink('paper'), l, [w * W * 0.5, 0.044, 0.003], s); if (a > 0) { const q = new Vector3(0, 0.012, 0.002).applyMatrix4(l); k.bead('wax', q, [0.0055, 0.0055, 0.003], s, { rows: 6, cols: 10 }); } }
      // the flap over the front, stitched round, with a strap and a buckle
      const flap = (u: number, v: number, l = 0): Vector3 => { const f = v * 1.5, down = Math.max(0, f - 0.42); return at(u * (1.05 - 0.16 * Math.max(0, v - 0.7)), f < 0.42 ? 1.02 + 0.09 * Math.sin((f / 0.42) * 1.57) : 1.11 - down * 1.5 + 0.14 * u * u * v, (f < 0.42 ? lerp(-0.9, 0.86, f / 0.42) : 0.86 + 0.32 * Math.sin(Math.min(1, down / 0.45) * 1.57)) + l); };
      for (const [q, e] of [[1, 0.1], [-1, 0]]) sheet(k.sink('dark'), 12, 14, (u, v, out) => { out.copy(flap(u * 2 - 1, v, e)); }, () => s, n.clone().multiplyScalar(q));
      const rim: Vector3[] = [...Array.from({ length: 9 }, (_, i) => flap(-1, 0.1 + i * 0.1125, 0.06)), ...Array.from({ length: 9 }, (_, i) => flap(-0.8 + i * 0.2, 1, 0.06)), ...Array.from({ length: 9 }, (_, i) => flap(1, 1 - i * 0.1125, 0.06))];
      k.cord('leather', rim, 0.0026, s, { cols: 6 });
      stitches(k, 'thread', Array.from({ length: 27 }, (_, i) => { const u = -0.86 + (i / 26) * 1.72; return { p: flap(u, 0.93, 0.14), n, skin: s }; }), 0.0011, 2);
      const st = [0.62, 0.8, 0.98].map((v) => flap(0, v, 0.18)); st.push(at(0, -0.42, 1.12));
      tape(k, 'leather', Array.from({ length: 9 }, (_, i) => ({ p: curve(st)(i / 8), n, skin: s })), 0.0085, 0.0032);
      buckle(k, 'brass', { p: st[2].clone().addScaledVector(n, 0.005), n }, 0.021, z, s);
      // the strap goes over the right shoulder and between the hands
      const q = k.strap('dark', new Vector3(0, g.at.y + 0.004, lerp(g.at.z, z0, 0.42)), [0.72, 0.1, 1], { wide: 0.0165, thick: 0.0045, off: 0.003, skin: k.skinAt });
      stitches(k, 'thread', q.filter((_, i) => i > q.length * 0.52 && i < q.length * 0.97).map((e) => ({ ...e, skin: k.skinAt(e.p) })), 0.001, 2);
      const b = q[Math.round(q.length * 0.86)];
      buckle(k, 'brass', b, 0.019, new Vector3(0.6, 0.1, 0.9), k.skinAt(b.p));
      k.press([-1, 0, 1].flatMap((a) => [-1, 0, 1].map((e) => at(a, e, -1))), 0.05);
    },
  },
  {
    id: 'mouse-bow', label: 'Bow on the tail', about: 'Tied half way down a bare tail, or at the root of a bushy one.', slot: 'tail', for: KIN,
    channels: { ribbon: { kind: 'cloth', color: '#5a7fc0' }, edge: { kind: 'cloth', color: '#dfe8f6' } },
    build(k) {
      const { tail, tf } = notes(k.traits), cord = tf.kind === 'bare' || tf.kind === 'thin', names = k.skel.roles.tail, c = curve(tail.map((p) => new Vector3(...p))), f = cord ? 0.42 : tail.length > 4 ? 0.13 : 0.3, p = c(f), d = c(f + 0.03).sub(c(f - 0.03)).normalize(), n = new Vector3(1, 0, 0).cross(d).normalize(), skin = k.chain(names)(p).slice(), [a, b] = tf.r(f), size = cord ? 0.088 : 0.07 + 0.5 * a;
      if (n.y < 0 && Math.abs(d.y) < 0.8) n.negate();
      // (on a tail that stands up it is tied at the back)
      if (Math.abs(d.y) >= 0.8 && n.z > 0) n.negate();
      const at = p.clone().addScaledVector(n, b + 0.004 + (cord ? 0 : 0.5 * (tf.hair?.(f) ?? 0) * 0.5));
      sweep(k.sink('ribbon'), Array.from({ length: 16 }, (_, i) => { const q = (i / 16) * TAU; return p.clone().add(new Vector3(Math.sin(q) * (a + 0.003 + (cord ? 0 : 0.008)), 0, 0)).addScaledVector(n, Math.cos(q) * (b + 0.003 + (cord ? 0 : 0.008))); }), size * 0.085, skin, { closed: true, cols: 7 });
      // (it leans back, to be seen from behind as well as from above)
      const face = n.clone().multiplyScalar(0.7).addScaledVector(d, 0.72).normalize(), y = d.clone().multiplyScalar(-0.7).addScaledVector(n, 0.72).normalize(), x = new Vector3().crossVectors(y, face).normalize();
      at.addScaledVector(n, size * 0.16);
      bow(k, 'ribbon', at, face, size, skin, { up: y, ends: 0.62 });
      for (const g of [1, -1]) sweep(k.sink('edge'), Array.from({ length: 9 }, (_, i) => { const v = -1 + i / 4; return at.clone().addScaledVector(x, g * size * (1.045 - 0.08 * v * v)).addScaledVector(y, size * (v * 0.46 + 0.1)).addScaledVector(face, size * 0.13); }), size * 0.035, skin, { caps: true, cols: 6 });
    },
  },
];

registerSpecies({
  id: 'mouse',
  label: 'Mouse',
  about: 'Two ears, a nose, and gone.',
  group: 'small',
  plan: 'quadruped',
  scale: 0.12,
  sliders: RODENT_SLIDERS,
  options: { tail: { label: 'Tail', values: ['long', 'tuft', 'bush', 'stub'] }, ears: { label: 'Ears', values: ['round', 'small', 'petal'] }, coat: { label: 'Coat', values: ['smooth', 'whorls'] } },
  patterns: ['wild', 'plain', 'hooded', 'golden', 'striped', 'patched', 'coarse'],
  shapedBy: ['pattern'],
  colors: { coat: '#94806a', dark: '#4d4138', light: '#e9dfce', rust: '#b08657', skin: '#e3a698', tail: '#cf9a8c', eyes: '#1b1311', pupil: '#0d0a0a', nose: '#dc8f86', earIn: '#e6a99c', teeth: '#f0dcae', claws: '#efe0cf', mouth: '#a14a50', lips: '#7a4742', rim: '#33261f' },
  breeds: {
    house: { label: 'House mouse', about: 'Grey-brown, all ears and tail. Lives behind the skirting board.' },
    white: { label: 'White mouse', about: 'Snow white with ruby eyes, and used to being looked at.', pattern: 'plain', colors: { coat: '#f3efe8', dark: '#cbbdb2', light: '#fffdf8', eyes: '#e2566a', pupil: '#8a1226', skin: '#f0b3aa', tail: '#eab0a6', nose: '#eba39c', earIn: '#f2b9b0', lips: '#9a5a58', rim: '#d09a94' } },
    field: { label: 'Field mouse', about: 'Rust red over white, with bigger eyes, longer feet and the longest jump.', size: 1.08, body: { eyes: 1.14, ears: 1.12, tail: 1.14, feet: 1.22, haunch: 1.12, legs: 1.1, bulk: 0.92 }, colors: { coat: '#b4773f', dark: '#5c3a22', light: '#f8efdf', rust: '#c98a45', skin: '#e8b3a2', earIn: '#d99a86' }, manner: { tempo: 1.35 } },
    rat: { label: 'Brown rat', about: 'Three times the mouse, with a long nose, a scaly tail and a plan.', size: 2.6, body: { bulk: 1.12, trunk: 1.16, head: 0.8, muzzle: 1.7, blunt: 0.28, ears: 0.68, eyes: 0.76, legs: 1.05, tail: 0.95, bush: 1.35, hands: 1.05, feet: 1.05, teeth: 1.25, fur: 0.7 }, colors: { coat: '#7b624b', dark: '#3b2f27', light: '#b8a68e', rust: '#8f7049', skin: '#cc9486', tail: '#a87c70', earIn: '#c08a7c', teeth: '#dfae52' }, manner: { tempo: 1.05 } },
    hooded: { label: 'Hooded rat', about: 'White with a dark hood and a stripe down its back. Knows its name.', size: 2.4, body: { bulk: 1.08, trunk: 1.12, head: 0.84, muzzle: 1.55, blunt: 0.3, ears: 0.74, eyes: 0.8, legs: 1.02, tail: 0.95, bush: 1.3, teeth: 1.15, fur: 0.5 }, pattern: 'hooded', colors: { coat: '#40383a', dark: '#221d20', light: '#f5f0e7', skin: '#eab0a4', tail: '#dca396', earIn: '#b98078', teeth: '#e6bb62' }, manner: { tempo: 1.05 } },
    hamster: { label: 'Golden hamster', about: 'A purse with legs: whatever it finds goes in its cheeks.', size: 1.55, body: { bulk: 1.3, trunk: 0.86, legs: 0.84, head: 0.98, muzzle: 0.4, blunt: 0.6, cheeks: 1.5, ears: 0.6, eyes: 0.98, feet: 0.78, haunch: 0.92, fur: 0.8 }, options: { tail: 'stub' }, pattern: 'golden', colors: { coat: '#cf8c43', dark: '#5d3a20', light: '#fbf2e0', rust: '#dca45c', earIn: '#a98478', teeth: '#e8c06a' }, manner: { tempo: 1.05 } },
    dwarf: { label: 'Dwarf hamster', about: 'A grey ball with one stripe, not much bigger than a walnut.', size: 0.82, body: { bulk: 1.32, trunk: 0.74, legs: 0.86, head: 1.04, muzzle: 0.3, blunt: 0.55, cheeks: 1.25, ears: 0.58, eyes: 1.12, feet: 0.8, haunch: 0.9, fur: 0.75 }, options: { tail: 'stub' }, pattern: 'striped', colors: { coat: '#9d958f', dark: '#37302f', light: '#f6f1e8', rust: '#b0a08e', earIn: '#b89a92' }, manner: { tempo: 1.25 } },
    guinea: { label: 'Guinea pig', about: 'Long and low, in three colours that all grow in different directions.', size: 2.9, body: { bulk: 1.3, trunk: 1.16, legs: 0.82, head: 0.96, muzzle: 1.0, blunt: 1.05, cheeks: 1.2, ears: 0.62, eyes: 0.82, feet: 0.8, haunch: 0.88, fur: 0.8, teeth: 1 }, options: { tail: 'stub', ears: 'petal', coat: 'whorls' }, pattern: 'patched', colors: { coat: '#c97b35', dark: '#362a27', light: '#f6efe2', skin: '#dba294', earIn: '#b98a7e', nose: '#c98a80' }, manner: { tempo: 0.95, tail: 0 } },
    gerbil: { label: 'Gerbil', about: 'Sand coloured, on long hind feet, with a tuft at the end of its tail.', size: 1.25, body: { legs: 1.22, haunch: 1.14, feet: 1.38, ears: 0.62, eyes: 1.18, head: 0.98, muzzle: 0.8, tail: 0.92, bulk: 0.98, fur: 0.6 }, options: { tail: 'tuft' }, colors: { coat: '#cc9857', dark: '#5a3f2a', light: '#f8eedb', rust: '#dcab69', skin: '#e2b49c', earIn: '#d8a48c', claws: '#3a2f2a' }, manner: { tempo: 1.2 } },
    chinchilla: { label: 'Chinchilla', about: 'So much fur that nobody has found the animal, with ears like saucers.', size: 2.8, body: { bulk: 1.2, trunk: 0.9, head: 1.02, muzzle: 0.7, blunt: 0.45, cheeks: 1.15, ears: 1.12, eyes: 1.14, feet: 1.1, haunch: 1.12, fur: 1.25 }, options: { tail: 'bush' }, pattern: 'plain', colors: { coat: '#8f97a5', dark: '#3f434f', light: '#eceef0', skin: '#c7a7a2', earIn: '#b99a9a', nose: '#b98a88', teeth: '#e2b45c' }, manner: { tempo: 1.1, tail: 0 } },
    capybara: { label: 'Capybara', about: 'As big as a sheep and the calmest creature on any bank. Everybody sits on it.', size: 12, body: { legs: 1.32, limbs: 1.5, trunk: 1.14, bulk: 1.24, head: 0.98, muzzle: 1.75, blunt: 1.6, cheeks: 0.95, ears: 0.4, eyes: 0.56, hands: 1.35, feet: 1.12, heels: 0.9, haunch: 1.04, fur: 0.45, teeth: 0.7 }, options: { tail: 'stub', ears: 'small' }, pattern: 'coarse', colors: { coat: '#9a6a3f', dark: '#3f2b20', light: '#c39a68', rust: '#b5824c', skin: '#5a4438', nose: '#3a2a24', earIn: '#6e4c3a', teeth: '#e0b65e', claws: '#2f2622', eyes: '#2a1a12' }, manner: { tempo: 0.62, tail: 0 } },
    pup: { label: 'Mouse pup', about: 'Two weeks old and just out of the nest: a head, and hardly anything to carry it.', size: 0.78, body: { head: 1.3, ears: 0.62, eyes: 1.12, legs: 0.92, trunk: 0.76, muzzle: 0.3, blunt: 0.3, tail: 0.72, bulk: 0.98, cheeks: 1.15, feet: 0.9, fur: 0.2, teeth: 0 }, colors: { coat: '#a8927c', light: '#efe3d3', skin: '#eab0a4', tail: '#e0a79a' }, manner: { tempo: 1.02 } },
  },
  lidShut: 100,
  manner: { neck: 0, head: 0, tail: 0, tailRun: 0, wag: 4, wagRate: 0.5, graze: 40, bend: 60, bow: 0.8, tempo: 1.2 },
  jawOpen: 7,
  gaits: RODENT_GAITS,
  clips: rodentClips(CLIPS),
  channels: { ...RODENT_CHANNELS },
  wear: WEAR,
  skeleton: (t) => rodentSkeleton(t, MOUSE),
  flesh: (k) => rodentFlesh(k, MOUSE),
  paint,
  parts,
  fine: (_x, y, z, k) => (z > k.j('Head')[2] - 0.02 && y > k.j('Head')[1] - 0.07 ? 2.2 : 1),
});
