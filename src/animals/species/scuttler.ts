import { clamp, lerp, smoothstep } from '../../core/math';
import { alive, feel, gaze, jaws, tail } from '../clips/crawler';
import { SWARMING } from '../clips/swarm';
import { crawl, crawler, crawlerOf, joints, legOf, legs, LEGS, onLegs, orb, places, spines, thick, tips } from '../crawlers';
import { cloud, edge, noise } from '../paint';
import { hold, wave } from '../pose';
import { registerSpecies, Traits } from '../types';

/**
 * A monster there are many of. Whoever fights it looks down on its back, so that is where it is drawn: five plates one
 * over the other with their corners drawn out into thorns, and a raw seam down the middle that none of them covers.
 */

/** Where one plate ends and the next comes out from under it, from the front backward (its seam lies further back to the sides). */
const PLATES = [0.135, 0.02, -0.105, -0.23, -0.345, -0.46], RIM = 0.262;
const long = (t: Traits): number => t.body.long ?? 1;
/** Which plate a place of the back is on, and how far back on it (0 to 1). */
function plate(x: number, z: number, l: number): { n: number; v: number } {
  const w = (z > 0 ? z : z / l) + 1.1 * x * x;
  for (let i = 0; i < PLATES.length - 1; i++) if (w > PLATES[i + 1]) return { n: i, v: clamp((PLATES[i] - w) / (PLATES[i] - PLATES[i + 1]), 0, 1) };
  return { n: PLATES.length - 1, v: 0 };
}

registerSpecies({
  id: 'scuttler',
  label: 'Scuttler',
  about: 'A monster there are many of, knee-high and quick: a back of thorny plates with a raw seam down it, and two sickles for jaws. One is nothing much.',
  group: 'tales',
  plan: 'crawler',
  scale: 0.72,
  sliders: {
    legs: { label: 'Legs', min: 0.75, max: 1.5 },
    stout: { label: 'Stoutness of the legs', min: 0.6, max: 1.7 },
    head: { label: 'Head', min: 0.75, max: 1.4 },
    shell: { label: 'Height of the back', min: 0.75, max: 1.4 },
    long: { label: 'Length', min: 0.8, max: 1.3 },
    thorns: { label: 'Thorns', min: 0, max: 2 },
    jaws: { label: 'Jaws', min: 0.6, max: 1.5 },
    eyes: { label: 'Eyes', min: 0.6, max: 1.5 },
  },
  patterns: ['edged', 'banded', 'plain'],
  colors: { shell: '#4b4f66', edge: '#a9a48f', dark: '#22222e', seam: '#e8842c', belly: '#8a6f63', legs: '#5b5566', thorn: '#d8cdb0', jaw: '#e6d9b8', eyes: '#f4c63a' },
  breeds: {
    common: { label: 'Common', about: 'As they come out of the ground by the dozen.' },
    hatchling: { label: 'Hatchling', about: 'Fresh out: more leg and eye than anything else, and pale where the plates have not hardened.', size: 0.7, body: { legs: 1.2, stout: 0.86, head: 1.18, shell: 0.9, long: 0.86, thorns: 0.45, jaws: 0.8, eyes: 1.35 }, pattern: 'plain', colors: { shell: '#8d8a94', edge: '#cfc7b4', dark: '#4d4a58', belly: '#c09a8a', legs: '#a08f92', seam: '#f0a052' } },
    old: { label: 'Old one', about: 'It has outlived its brood: broad, low, thorned all over and the colour of rust.', size: 1.3, body: { legs: 0.92, stout: 1.35, head: 1.08, shell: 1.12, long: 1.08, thorns: 1.6, jaws: 1.25, eyes: 0.85 }, colors: { shell: '#6e3b2c', edge: '#c08a5a', dark: '#2c1815', belly: '#7a5a48', legs: '#5a352b', seam: '#f2b33c' } },
    marsh: { label: 'Marsh', about: 'Green and brown in bands, for lying in wet leaves till somebody steps there.', size: 1.05, body: { legs: 1.08, shell: 0.95 }, pattern: 'banded', colors: { shell: '#4f5f3c', edge: '#b0a86a', dark: '#262c1e', belly: '#8d8560', legs: '#565c40', seam: '#c9d24a', eyes: '#ef7a3a' } },
  },
  skeleton(t) {
    const b = (n: string) => t.body[n] ?? 1, h = b('head') * (1 + 0.1 * t.toon), l = long(t), j = b('jaws'), H = (x: number, y: number, z: number): [number, number, number] => [x * h, 0.262 + y * h, 0.15 + z * h];
    return crawler(onLegs({
      body: [0.255, 0],
      head: [0.262, 0.15],
      abdomen: [[0.265, -0.1 * l], [0.27, -0.24 * l], [0.24, -0.45 * l]],
      eye: H(0.082, 0.03, 0.086),
      jaws: [H(0.062, -0.022, 0.13), H(0.062 + 0.05 * j, -0.028, 0.13 + 0.09 * j), H(0.022, -0.04, 0.13 + 0.185 * j)],
      feelers: [H(0.045, 0.034, 0.13), H(0.1, 0.1, 0.17), H(0.17, 0.115, 0.13)],
      legs: [
        { hip: [0.115, 0.225, 0.075], way: 46, knee: [0.165, 0.375], ankle: [0.3, 0.13], foot: 0.385, toe: 6 },
        { hip: [0.125, 0.225, -0.01], way: 0, knee: [0.15, 0.36], ankle: [0.275, 0.125], foot: 0.345 },
        { hip: [0.115, 0.225, -0.09], way: -42, knee: [0.175, 0.385], ankle: [0.325, 0.13], foot: 0.425, toe: -5 },
      ],
    }, b('legs')), { head: 0.5, jaw: [0, 38, 0], fidget: 1.3 });
  },
  flesh(k) {
    const f = k.flesh, t = k.traits, h = k.b('head') * (1 + 0.1 * t.toon), H = k.local('Head', h), B = k.local('Body'), sh = k.b('shell'), l = long(t), g = k.b('jaws'), up = k.j('Body')[1] - 0.255;
    f.cell = 0.0112;
    f.tube({ part: 'thorax', bones: ['Body'], k: 0.02, e: 2.3, keys: [{ p: B(0, 0.005, -0.14 * l), r: [0.15, 0.085 * sh, 0.06] }, { p: B(0, 0.01, -0.05), r: [0.168, 0.1 * sh, 0.075] }, { p: B(0, 0.01, 0.05), r: [0.158, 0.094 * sh, 0.075] }, { p: B(0, 0.006, 0.125), r: [0.118, 0.07 * sh, 0.06] }] });
    const A = k.j('Abdomen'), M = k.j('Abdomen2'), end = crawlerOf(k.skel).joints.abdomen![2];
    f.tube({ part: 'abdomen', bones: ['Abdomen', 'Abdomen2'], k: 0.02, e: 2.3, keys: [{ p: [0, A[1], A[2] + 0.02], r: [0.15, 0.09 * sh, 0.06] }, { p: [0, lerp(A[1], M[1], 0.6), lerp(A[2], M[2], 0.6)], r: [0.182, 0.112 * sh, 0.08] }, { p: [0, lerp(M[1], end[0], 0.4), lerp(M[2], end[1], 0.4)], r: [0.158, 0.098 * sh, 0.075] }, { p: [0, lerp(M[1], end[0], 0.8), lerp(M[2], end[1], 0.8)], r: [0.1, 0.066 * sh, 0.05] }, { p: [0, end[0], end[1]], r: [0.045, 0.034, 0.03] }] });
    // a wedge for a head, flat, broadest behind the eyes
    f.tube({ part: 'head', bones: ['Head'], k: 0.016, e: 2.6, keys: [{ p: H(0, 0, -0.04), r: [0.1 * h, 0.066 * h, 0.05 * h] }, { p: H(0, 0.004, 0.04), r: [0.122 * h, 0.068 * h, 0.055 * h] }, { p: H(0, -0.002, 0.11), r: [0.098 * h, 0.05 * h, 0.046 * h] }, { p: H(0, -0.012, 0.155), r: [0.058 * h, 0.028 * h, 0.03 * h] }] });
    f.both(() => {
      f.limb('jaw', 0.01, () => f.tube({ part: 'jaw', bones: ['LeftJaw'], k: 0.01, keys: [{ p: H(0.05, -0.02, 0.1), r: 0.034 * h }, { p: H(0.066 + 0.02 * g, -0.024, 0.13 + 0.03 * g), r: 0.033 * h * Math.sqrt(g) }, { p: H(0.064 + 0.05 * g, -0.028, 0.13 + 0.09 * g), r: 0.023 * h * Math.sqrt(g) }] }));
      f.crease([H(0.02, 0.075, 0.05), H(0.075, 0.062, 0.02), H(0.12, 0.02, 0.012)], 0.012, 0.01, 'head');
    });
    // each plate rises to its hind edge and drops there onto the next; between the two halves of them the seam
    f.relief((x, y, z) => {
      const ax = Math.abs(x), on = smoothstep(RIM + up - 0.012, RIM + up + 0.016, y) * (1 - smoothstep(0.185, 0.21, ax));
      if (on <= 0 || z > 0.14 || z < -0.45 * l) return 0;
      const { n, v } = plate(ax, z, l), slit = smoothstep(0.009, 0.024 - 0.002 * n, ax);
      return on * (0.004 + 0.02 * v * (1 - smoothstep(0.9, 1, v))) * slit - on * 0.008 * (1 - slit);
    }, 0.026);
    const r = 0.027 * k.b('stout');
    // (a foot is as thick as it stands high, whatever the leg over it is)
    legs(k, (i) => ({ ...LEGS.insect, femur: [[-0.1, 0.6], [0.2, 0.95], [0.5, 1.15], [0.86, 0.9], [1.02, 0.6]], tibia: [[0, 0.6], [0.12, 0.78], [0.5, 0.66], [0.94, 0.5], [1.03, 0.4]], foot: [[0, 0.44], [0.4, 0.4], [1, 0.0128 / (r * [1.08, 0.95, 1.12][i])]], r: r * [1.08, 0.95, 1.12][i], bow: 0.05 }));
  },
  fine: (x, y, z, k) => (z > k.j('Head')[2] ? 1.5 : y > RIM + 0.03 && Math.abs(x) < 0.06 ? 1.3 : 1),
  fur: null,
  paint(p, c, t) {
    const leg = legOf(p), seed = t.seed, up = (t.body.legs - 1) * 0.225 * 0.8, y = p.y - up, ax = Math.abs(p.x);
    p.on ||= 'skin';
    if (leg) {
      p.set(c.legs).mix(c.dark, 0.8 * joints(p, 0.06)).mix(c.dark, leg.piece === 'foot' ? 0.75 * edge(p.s, 0.35, 0.3) : 0);
      if (t.pattern === 'banded' && leg.piece !== 'coxa') p.mix(c.edge, 0.7 * edge(p.s, 0.4, 0.04) * (1 - edge(p.s, 0.62, 0.04)));
      return void p.tone(0.9 + 0.2 * noise(p.x, p.y, p.z, 0.05, seed));
    }
    if (p.part === 'jaw') return void p.set(c.shell).mix(c.dark, 0.5).tone(0.9 + 0.3 * edge(p.ny, 0.1, 0.4));
    p.set(c.belly).tone(0.86 + 0.24 * noise(p.x, p.y, p.z, 0.06, seed));
    if (p.part === 'head') {
      p.mix(c.shell, edge(p.ny, -0.1, 0.12)).mix(c.dark, 0.5 * edge(p.ny, 0.35, 0.2) * edge(cloud(p.x, p.y, p.z, 0.05, seed), 0.52, 0.06));
      return void p.mix(c.dark, 0.85 * (1 - edge(p.ny, -0.35, 0.1)) * edge(p.z - p.s * 0, 0.24, 0.03));
    }
    // the plates: their hind edges worn pale, dark under the next one's
    const { n, v } = plate(ax, p.z, long(t)), back = edge(y, RIM - 0.004, 0.008) * (p.z > 0.14 ? 0 : 1);
    p.mix(c.dark, 0.6 * (1 - edge(y, RIM - 0.05, 0.05)) * 0.5);
    p.mix(c.shell, back);
    if (t.pattern === 'banded') p.mix(c.dark, 0.75 * back * (n % 2));
    p.mix(c.dark, 0.55 * back * edge(cloud(p.x, p.y, p.z, 0.075, seed), 0.55, 0.05));
    p.mix(c.dark, back * (1 - edge(v, 0.1 + 0.05 * noise(p.x, p.y, p.z, 0.04, 3), 0.05)));
    p.mix(c.edge, back * edge(v, t.pattern === 'plain' ? 0.86 : 0.74 + 0.14 * noise(p.x, p.y, p.z, 0.035, 7), 0.04) * 0.95);
    // the seam, widest in the middle of the back and wet
    const wide = 0.011 + 0.013 * Math.sin(Math.PI * clamp((0.12 - p.z) / 0.5, 0, 1));
    p.mix(c.dark, back * (1 - edge(ax, wide + 0.009, 0.005))).mix(c.seam, back * (1 - edge(ax, wide, 0.005))).mix([1, 0.95, 0.75], 0.7 * back * (1 - edge(ax, wide * 0.35, 0.004)));
  },
  channels: { thorn: { kind: 'plastic', color: 'thorn' }, sickle: { kind: 'plastic', color: 'jaw' }, feeler: { kind: 'plastic', color: 'dark' } },
  parts(k) {
    const t = k.traits, h = k.b('head') * (1 + 0.1 * t.toon), H = k.local('Head', h), e = k.b('eyes'), g = k.b('jaws'), th = k.b('thorns'), l = long(t), J = crawlerOf(k.skel).joints, up = k.j('Body')[1] - 0.255;
    k.eye({ at: J.eye, r: 0.03 * h * e, dir: [0.72, 0.5, 0.55], iris: 0.92, pupil: 0.34, lid: 14, rim: 0.2, glint: 0.3 });
    orb(k, H(0.03, 0.01, 0.06), 0.013 * h * e, [0.42, 0.7, 0.75], 'Head', 'thorn');
    // the sickles, each a hook on the end of its jaw, and a tooth halfway
    const [, a, tip] = J.jaws!;
    k.sides((s, side) => {
      const on = k.on(side + 'Fang');
      k.spike('sickle', [[(a[0] - 0.004) * s, a[1], a[2] - 0.016], [(a[0] + 0.012 * g) * s, a[1] - 0.002, lerp(a[2], tip[2], 0.45)], [lerp(a[0], tip[0], 0.45) * s, lerp(a[1], tip[1], 0.7), lerp(a[2], tip[2], 0.86)], [tip[0] * s, tip[1], tip[2]]], 0.02 * h * Math.sqrt(g), on, { cols: 7, steps: 7 });
      k.spike('sickle', [[(a[0] - 0.004) * s, a[1], a[2] + 0.016], [(a[0] - 0.036 * g) * s, a[1] - 0.004, a[2] + 0.034]], 0.01 * h, on, { cols: 5, steps: 2 });
      const [f0, f1, f2] = J.feelers!.map((q) => [q[0] * s, q[1], q[2]] as [number, number, number]);
      k.spike('feeler', [f0, f1, f2], thick(k, 0.009 * h), k.chain([side + 'Feeler1', side + 'Feeler2']), { cols: 5, steps: 6 });
    });
    if (th > 0.05) {
      const q = Math.sqrt(th);
      // a thorn at the corner of every plate, and two more beside the seam
      const rows = [1, 2, 3, 4, 5].flatMap((n) => {
        const z0 = PLATES[n] + 0.012, z = z0 > 0 ? z0 : z0 * l, big = [0, 0.8, 1, 1.1, 1, 0.75][n];
        return [
          { from: [0, RIM + up + 0.012, z - 0.012] as [number, number, number], way: [1, 0.16, -0.42] as [number, number, number], len: 0.062 * q * big, r: 0.02 * Math.min(1.2, q), bend: [0, 0.1, -0.5] as [number, number, number] },
          ...(n < 5 ? [{ from: [0.062, RIM + up, z] as [number, number, number], way: [0.12, 1, -0.55] as [number, number, number], len: 0.042 * q * big, r: 0.015 * Math.min(1.2, q), bend: [0, 0, -0.5] as [number, number, number] }] : []),
        ];
      });
      spines(k, 'thorn', rows, { cols: 5 });
      spines(k, 'thorn', [{ from: H(0, 0.0, 0.0), way: [1, 0.3, -0.55], len: 0.06 * h * q, r: 0.019 * h, bend: [0, 0.1, -0.5] }], { bone: 'Head', cols: 5 });
    }
    tips(k, 0.03, 0.01, 'thorn');
    places(k);
  },
  manner: { tempo: 1.1 },
  // (five rounds a second: it has to catch somebody who runs)
  gaits: crawl(6, { walk: { time: 1.3, stride: 2.2, down: 0.56 }, run: { time: 0.5, stride: 5, down: 0.34, lift: 0.5, bob: { much: 0.06, times: 2, at: 0.3 } } }),
  clips: alive({
    ...SWARMING,
    Call: {
      label: 'Rattle', kind: 'voice', length: 1.1, loop: false, marks: { call: 0.16 }, fn(p, t) {
        // its plates shaken against each other, the head up
        const k = hold(t, 0, 0.16, 0.8, 1.08), r = k * wave(t * 13);
        p.up += 12 * k;
        p.y += 0.12 * k;
        p.roll += 2.5 * r;
        tail(p, { up: -9 * k + 5 * r, left: 4 * r });
        jaws(p, 0.7 * k + 0.25 * r);
        feel(p, { up: 10 * k + 4 * r, out: 8 * k });
        gaze(p, { up: 8 * k });
      },
    },
  }),
});
