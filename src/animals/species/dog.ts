import { carried, HUNTING, lie, QUADRUPED, sit, wag, frame, low } from '../clips/quadruped';
import { Matrix4, Vector3 } from 'three';
import type { Skin } from '../../core/bones';
import { addGrid, sweep } from '../../core/builder';
import { clamp, lerp, smoothstep } from '../../core/math';
import { lathe } from '../../core/prims';
import type { Flesh, TubeKey } from '../flesh';
import { curve, Kit, RingPoint, v3 } from '../kit';
import { cells, edge, noise, patches, Spot, spots, stripes } from '../paint';
import { stride } from '../gait';
import { APose, blinks, hold, keys, wave } from '../pose';
import { quadruped, QuadJoints, shaped, V3, YZ } from '../skel';
import { AnimalClip, ClipContext, registerSpecies, Traits, WearDef } from '../types';
import { backLine, buckle } from '../wear';

/** A shepherd's bones as it stands, in metres: 61 cm at the withers. The other breeds are these with other proportions. */
const JOINTS: QuadJoints = {
  body: [0.5, -0.02], loin: [0.515, -0.12], hips: [0.52, -0.235], chest: [0.49, 0.1],
  neck: [[0.55, 0.195], [0.615, 0.248], [0.675, 0.29]], head: [0.727, 0.325], jaw: [0.712, 0.375],
  tail: [],
  fore: { x: 0.084, foot: 0.078, blade: [0.58, 0.15], shoulder: [0.42, 0.235], elbow: [0.315, 0.15], wrist: [0.12, 0.165], ball: [0.028, 0.188] },
  hind: { x: 0.084, foot: 0.09, hip: [0.475, -0.235], knee: [0.305, -0.15], hock: [0.158, -0.322], ball: [0.028, -0.292] },
  eye: [0.0365, 0.788, 0.43],
};
/** Tails as they are carried: hanging in a bow, in a ring over the back, or straight up. */
const TAILS: Record<string, YZ[]> = {
  sabre: [[0.545, -0.325], [0.505, -0.39], [0.44, -0.44], [0.365, -0.47], [0.29, -0.485], [0.215, -0.48]],
  curled: [[0.56, -0.315], [0.625, -0.362], [0.7, -0.357], [0.747, -0.3], [0.738, -0.232], [0.682, -0.2]],
  upright: [[0.555, -0.315], [0.615, -0.35], [0.68, -0.365], [0.745, -0.365], [0.805, -0.355], [0.86, -0.335]],
};
/** Where the bones of an ear lie, by how it is worn: from the head's joint, before the head has its size. */
const EARS: Record<string, V3[]> = {
  pricked: [[0.042, 0.09, 0.012], [0.052, 0.14, 0.006], [0.056, 0.2, 0.012]],
  folded: [[0.044, 0.092, 0.012], [0.062, 0.12, 0.03], [0.072, 0.09, 0.07]],
  hanging: [[0.056, 0.088, 0.012], [0.084, 0.03, 0.03], [0.08, -0.06, 0.05]],
  rose: [[0.046, 0.088, 0.008], [0.064, 0.098, -0.025], [0.068, 0.075, -0.06]],
};

/** What the flesh, the coat and the parts of one dog all have to know: its joints, and how its head is made (lengths there are times `hs`, from the head's joint). */
interface Build { q: QuadJoints; hs: number; nose: V3; base: number; long: number; wide: number; deep: number; short: number; lip: number; corner: V3; under: number; back: number; breast: number }
const made = new WeakMap<Traits, Build>();
function build(t: Traits): Build {
  let m = made.get(t);
  if (!m) {
    const b = t.body, hs = 1.28 * b.head * (1 + 0.2 * t.toon), [hy, hz] = JOINTS.head, short = Math.max(0, 1 - b.muzzle), long = 0.028 + 0.102 * b.muzzle, base = 0.098 - 0.012 * short;
    const ear = EARS[t.options.ears] ?? EARS.pricked, q = shaped({ ...JOINTS, tail: TAILS[t.options.tail] ?? TAILS.sabre, ear: ear.map(([x, y, z]) => [x, hy + y, hz + z] as V3) }, { legs: b.legs, trunk: b.trunk, neck: b.neck, tail: b.tail, head: hs, wide: 0.7 + 0.3 * b.bulk });
    // (on short legs a tail hangs only as far as there is room for it)
    const root = q.tail[0][0], end = Math.min(...q.tail.map(([y]) => y)), room = Math.min(1, (root - 0.075) / Math.max(0.01, root - end));
    q.tail = q.tail.map(([y, z]) => [y < root ? root + (y - root) * room : y, z] as YZ);
    // (a short nose sits high between the eyes, and the jaw comes out under it)
    m = { q, hs, base, long, nose: [0, 0.02 + 0.036 * short, base + long], wide: (0.8 + 0.2 * b.jowls) * (1 + 0.28 * short), deep: 0.98 + 0.16 * b.jowls, short, lip: 0.009 * b.jowls, corner: [0, -0.008, base - 0.006], under: Math.max(0, b.jowls - 1.3) * short * 0.03, back: q.chest[0] + 0.12, breast: q.chest[0] - 0.045 };
    made.set(t, m);
  }
  return m;
}
/** Where the slit of the mouth is at a place ahead on the head (`z`, from its joint): the middle of it, or its upper (1) and its lower (-1) lip as the dog is modelled. */
const slit = (m: Build, z: number, side = 0): number => { const long = m.nose[2] - m.corner[2], f = Math.max(0, z - m.corner[2]), u = f / (1.6 * long); return m.corner[1] - (0.006 * f) / long - m.lip * 4 * u * (1 - u) + side * lips(f); };
/** Half as far as the lips are apart, so far ahead of the corner. */
const lips = (f: number): number => 0.00275 + 0.0787 * f;
/** The coat's hair, by how long its slider has it. */
const furOf = (k: Kit) => (k.opt('coat') === 'short' || k.opt('coat') === 'curly' ? 0 : k.b('fur'));

registerSpecies({
  id: 'dog',
  label: 'Dog',
  about: 'A friend on four legs, from a dachshund to a wolfish husky.',
  group: 'pets',
  plan: 'quadruped',
  scale: 1,
  sliders: {
    legs: { label: 'Legs', min: 0.4, max: 1.25 },
    trunk: { label: 'Length', min: 0.75, max: 1.4 },
    bulk: { label: 'Bulk', min: 0.7, max: 1.5 },
    chest: { label: 'Chest', min: 0.75, max: 1.3 },
    waist: { label: 'Drawn-up waist', min: 0, max: 2, def: 1 },
    neck: { label: 'Neck', min: 0.6, max: 1.3 },
    head: { label: 'Head', min: 0.75, max: 1.45 },
    muzzle: { label: 'Muzzle', min: 0.2, max: 1.4 },
    jowls: { label: 'Jowls', min: 0.4, max: 2 },
    ears: { label: 'Ears', min: 0.6, max: 1.6 },
    tail: { label: 'Tail', min: 0.15, max: 1.3 },
    fur: { label: 'Fur', min: 0.2, max: 1.6, def: 0.6 },
  },
  options: {
    coat: { label: 'Coat', values: ['short', 'long', 'shaggy', 'wire', 'curly'] },
    ears: { label: 'Ears', values: ['pricked', 'folded', 'hanging', 'rose', 'odd'] },
    tail: { label: 'Tail', values: ['sabre', 'curled', 'upright'] },
  },
  patterns: ['saddle', 'plain', 'wolf', 'mask', 'points', 'blaze', 'bobtail', 'tricolour', 'cross', 'patches', 'spotted', 'brindle', 'merle'],
  colors: { coat: '#b98a56', dark: '#3a2d26', light: '#efe3cc', eyes: '#6b3f1d', nose: '#2a2120', earIn: '#c99a86', mouth: '#4e1d24' },
  breeds: {
    shepherd: { label: 'Shepherd', about: 'A herding dog with a black saddle and pricked ears.', options: { coat: 'long' } },
    husky: { label: 'Husky', about: 'Thick grey and white fur, a mask and a tail over its back.', size: 0.94, body: { fur: 1.2, legs: 0.96, bulk: 1.1, muzzle: 0.85, jowls: 0.9, ears: 0.82 }, options: { coat: 'long', tail: 'curled' }, pattern: 'wolf', colors: { coat: '#7d858f', dark: '#3c434d', light: '#f4f2ec', eyes: '#7fc0dc' }, manner: { tail: 0, tailRun: -25 } },
    retriever: { label: 'Retriever', about: 'Golden, soft-eared and good-tempered.', size: 0.95, body: { fur: 1, muzzle: 0.88, jowls: 1.3, bulk: 1.12, waist: 0.6, ears: 1, head: 1.06 }, options: { coat: 'long', ears: 'hanging' }, pattern: 'plain', colors: { coat: '#d3a05a', dark: '#a87436', light: '#ecd3a0' } },
    dachshund: { label: 'Dachshund', about: 'Long, low and sure of itself.', size: 0.62, body: { legs: 0.44, trunk: 1.36, chest: 0.95, muzzle: 1.12, jowls: 0.8, ears: 1.25, head: 1.18, bulk: 0.98, waist: 0.6, tail: 1.05 }, options: { ears: 'hanging' }, pattern: 'points', colors: { coat: '#6e351d', dark: '#4a2415', light: '#c17f4a' } },
    dalmatian: { label: 'Dalmatian', about: 'White with black spots, a carriage dog.', size: 0.97, body: { legs: 1.06, jowls: 1.05, ears: 0.95, bulk: 0.98 }, options: { ears: 'hanging' }, pattern: 'spotted', colors: { coat: '#f3f0e8', dark: '#1f1c1b', light: '#f7f4ee' } },
    pug: { label: 'Pug', about: 'Small and square with a flat black face.', size: 0.5, body: { legs: 0.66, trunk: 0.84, bulk: 1.35, chest: 1.05, waist: 0.4, neck: 0.7, head: 1.4, muzzle: 0.24, jowls: 1.3, tail: 0.6, ears: 0.8 }, options: { ears: 'folded', tail: 'curled' }, pattern: 'mask', colors: { coat: '#d9b98a', dark: '#2b2422', light: '#e6cda6' }, manner: { tail: 0, tailRun: -10, wag: 8 } },
    bulldog: { label: 'Bulldog', about: 'Low, broad and bow-legged, with a face full of folds and an underbite.', size: 0.62, body: { legs: 0.58, trunk: 0.92, bulk: 1.5, chest: 1.12, waist: 1.3, neck: 0.62, head: 1.38, muzzle: 0.34, jowls: 2, tail: 0.18, ears: 0.75 }, options: { ears: 'rose' }, pattern: 'blaze', colors: { coat: '#b07a48', dark: '#4a2f22', light: '#f2ebdd' } },
    greyhound: { label: 'Greyhound', about: 'All chest, waist and legs: the quickest there is.', size: 1.1, body: { legs: 1.16, trunk: 1.04, bulk: 0.76, chest: 1.12, waist: 2, neck: 1.18, head: 0.86, muzzle: 1.36, jowls: 0.55, tail: 1.15, ears: 0.8 }, options: { ears: 'rose' }, pattern: 'brindle', colors: { coat: '#9c7a58', dark: '#3b2c25', light: '#e9dcc6' }, manner: { tail: -8, tailRun: 24, wag: 10 } },
    poodle: { label: 'Poodle', about: 'Clipped into clouds: a mane, a topknot, bracelets and a pompon.', size: 0.85, body: { legs: 1.1, trunk: 0.88, bulk: 0.84, waist: 1.5, neck: 1.1, head: 1.02, muzzle: 1.02, jowls: 0.7, ears: 0.95, tail: 0.75 }, options: { coat: 'curly', ears: 'hanging', tail: 'upright' }, pattern: 'plain', colors: { coat: '#ece4da', dark: '#a99a8c', light: '#efcdbf' }, manner: { neck: 5, tail: 0, tailRun: -18, wag: 10 } },
    corgi: { label: 'Corgi', about: 'A big dog on very short legs, with ears like sails.', size: 0.58, body: { legs: 0.42, trunk: 1.18, bulk: 1.18, chest: 1, waist: 0.4, neck: 0.95, head: 1.22, muzzle: 0.8, jowls: 0.75, ears: 1.02, tail: 0.2, fur: 0.7 }, options: { coat: 'long' }, pattern: 'blaze', colors: { coat: '#cf8a45', dark: '#5a3a26', light: '#f6f0e4' } },
    sheepdog: { label: 'Sheepdog', about: 'A walking rug: nobody has seen its eyes.', size: 0.98, body: { bulk: 1.15, waist: 0.4, head: 1.08, muzzle: 0.85, jowls: 1.3, ears: 0.9, tail: 0.2, fur: 1.1 }, options: { coat: 'shaggy', ears: 'hanging' }, pattern: 'bobtail', colors: { coat: '#8b929b', dark: '#5c636d', light: '#f3f0e8' } },
    terrier: { label: 'Terrier', about: 'A beard, two eyebrows and an opinion.', size: 0.56, body: { legs: 0.84, trunk: 0.86, neck: 1.05, head: 1.12, muzzle: 0.95, jowls: 1.1, ears: 0.9, tail: 0.5, fur: 0.9 }, options: { coat: 'wire', ears: 'folded', tail: 'upright' }, pattern: 'tricolour', colors: { coat: '#c08a50', dark: '#2f2723', light: '#f1ebdd' }, manner: { tail: 0, tailRun: -12, tempo: 1.15 } },
    mongrel: { label: 'Mongrel', about: 'A bit of everything, one ear up and one down.', size: 0.78, body: { legs: 0.9, bulk: 0.95, head: 1.12, muzzle: 0.92, ears: 0.85, tail: 0.95, fur: 0.75 }, options: { coat: 'wire', ears: 'odd' }, pattern: 'patches', colors: { coat: '#cdb38a', dark: '#6b4a33', light: '#f3ebda' } },
    mountain: { label: 'Mountain dog', about: 'Huge, heavy and kind, for deep snow.', size: 1.2, body: { legs: 0.94, bulk: 1.46, chest: 1.14, waist: 0.2, neck: 0.85, head: 1.24, muzzle: 0.62, jowls: 1.95, ears: 0.85, fur: 1.15 }, options: { coat: 'long', ears: 'hanging' }, pattern: 'cross', colors: { coat: '#a85f30', dark: '#2c2624', light: '#f4ede0' } },
  },
  jawOpen: 8,
  manner: { neck: 0, head: -8, tail: 10, tailRun: 30, wag: 16, wagRate: 1.2, graze: 68 },
  gaits: { gallop: { arch: { much: 30, at: 0.93 } } },
  clips: clips(),
  wear: wardrobe(),
  channels: { nose: { kind: 'rubber', color: 'nose' } },

  skeleton(t) {
    const m = build(t), s = quadruped(m.q), h = (y: number, z: number): V3 => [0, m.q.head[0] + y * m.hs, m.q.head[1] + z * m.hs];
    return s.bone('Tongue', 'Jaw', h(slit(m, m.base + 0.25 * m.long, -1), m.base + 0.25 * m.long)).bone('Tongue2', 'Tongue', h(slit(m, m.base + 0.6 * m.long, -1), m.base + 0.6 * m.long));
  },

  flesh(k) {
    const f = k.flesh, w = k.b('bulk'), deep = k.b('chest'), up = k.b('waist') - 1, fat = 0.013 * furOf(k), m = build(k.traits), thin = 0.45 + 0.55 * w;
    f.cell = 0.0125;
    const [, by, bz] = k.j('Body'), [, ly, lz] = k.j('Loin'), [, hy, hz] = k.j('Hips'), [, cy, cz] = k.j('Chest'), [, sy, sz] = k.j('LeftUpperArm');
    // the trunk by its back and its underline, from the rump to the breast: deep between the forelegs, drawn up at the loin
    const band = (z: number, top: number, low: number, wide: number): TubeKey => ({ p: [0, (top + low) / 2, z], r: [wide * w + fat, (top - low) / 2 + fat] });
    f.tube({ part: 'trunk', bones: ['Hips', 'Loin', 'Body', 'Chest'], k: 0.045, keys: [
      band(hz - 0.092, hy + 0.034, hy - 0.07, 0.05),
      band(hz - 0.015, hy + 0.074, hy - 0.1, 0.088),
      band(lz - 0.01, ly + 0.084, ly - 0.09 + 0.032 * up, 0.08 - 0.008 * up),
      band(lerp(bz, lz, 0.1), by + 0.098, by - 0.135 * deep + 0.02 * up, 0.102),
      band(lerp(bz, cz, 0.75), cy + 0.122, cy - 0.182 * deep, 0.12),
      band(sz - 0.035, cy + 0.1, cy - 0.158 * deep, 0.104),
      band(sz + 0.03, cy + 0.02, cy - 0.09 * deep, 0.066),
    ] });
    // the neck, wide where it leaves the shoulders
    const n = [1, 2, 3].map((i) => k.j(`Neck${i}`)), h = k.local('Head', m.hs);
    f.tube({ part: 'neck', bones: ['Chest', 'Neck1', 'Neck2', 'Neck3', 'Head'], k: 0.045, keys: [
      { p: [0, n[0][1] - 0.05, n[0][2] - 0.055], r: [0.09 * w + fat, 0.1] },
      { p: [0, n[1][1] - 0.015, n[1][2] - 0.008], r: [0.079 * w + fat * 1.5, 0.086 + fat, 0.094 + fat * 1.8] },
      { p: [0, n[2][1], n[2][2]], r: [0.07 * w + fat * 1.5, 0.074 + fat, 0.08 + fat * 1.8] },
      { p: h(0, 0.012, 0.01), r: 0.057 * m.hs },
    ] });
    face(k, m, h);
    legs(k, w, thin, fat);
    if (k.opt('coat') === 'curly') curls(k, m, h);
    f.finer('y', 0, 0.07, 1.6);
    f.finer('y', h(0, -0.05, 0)[1], h(0, 0.11, 0)[1], 2.2);
    f.finer('z', h(0, 0, 0.07)[2], h(0, 0, m.nose[2])[2], 1.9);

    const tail = k.skel.roles.tail, end = k.j(tail[tail.length - 1]), last = m.q.tail[5], thick = 0.6 + 0.4 * Math.min(1, k.b('tail'));
    f.limb('tail', 0.02, () => f.tube({ part: 'tail', bones: ['Hips', ...tail], k: 0.015, keys: [
      { p: [0, hy - 0.005, hz - 0.07], r: 0.036 },
      ...tail.map((b, i) => ({ p: k.j(b), r: (0.027 - 0.0026 * i) * thick * (1 + 0.7 * furOf(k) * Math.sin(Math.min(1, (i + 1) / 4) * Math.PI * 0.6)) })),
      { p: [0, lerp(end[1], last[0], 0.95), lerp(end[2], last[1], 0.95)], r: 0.008 + 0.006 * furOf(k) },
    ] }));
    void sy;
  },

  paint(p, c, t) {
    const m = build(t), pat = t.pattern, { dark, light } = c, hs = m.hs, [hy, hz] = m.q.head, n = noise(p.x, p.y, p.z, 0.05, t.seed) - 0.5, rough = 0.16 * n;
    const legs = p.part === 'foreleg' || p.part === 'hindleg' || p.part === 'paw', face = p.part === 'head' || p.part === 'muzzle' || p.part === 'jaw', ear = p.on === 'ear';
    // how high it is on the body: 0 at the elbow, 1 on the back; how far down a leg: 0 at the elbow, 1 on the ground; how far ahead on the head: 0 the eyes, 1 the nose; how far to its side
    const elbow = m.q.fore.elbow[0], high = (p.y - elbow) / (m.back - elbow), low = 1 - p.y / elbow, fwd = (p.z - hz - m.base * hs) / (m.long * hs), out = Math.abs(p.x) / hs, top = (p.y - hy) / hs, crown = 0.03 * smoothstep(0.075, 0.02, (p.z - hz) / hs); // (a blaze runs out to a point on the crown)
    // how far up the neck, measured the same on the neck and on the trunk it grows out of
    const [ny, nz] = m.q.neck[0], ly = hy + 0.012 * hs - ny + 0.05, lz = hz + 0.01 * hs - nz + 0.055, nape = ((p.y - ny + 0.05) * ly + (p.z - nz + 0.055) * lz) / (ly * ly + lz * lz);
    const curl = p.part === 'curl', belly = curl ? 0 : legs ? edge(-p.nx * p.side, 0.35, 0.5) * edge(-high, -0.75, 0.3) : p.under(-34, 26), under = face ? edge(-top - 0.35 * out + rough * 0.3, -0.012, 0.03) : belly;
    p.set(c.coat);
    if (pat === 'saddle') {
      p.mix(light, 0.6 * belly).mix(light, 0.35 * edge(low, 0.25, 0.4));
      if (!legs || high > 0) p.mix(dark, (p.part === 'neck' ? edge(p.round + 90 * rough, 26, 14) : face ? 0 : p.part === 'tail' ? edge(p.round + 90 * rough, -10, 20) : edge(high + rough, 0.6, 0.06) * edge(m.q.neck[1][1] - p.z + rough, 0.02, 0.03)));
      if (face) p.mix(dark, 0.9 * edge(fwd - 0.6 * Math.max(0, out - 0.03) * 10 + rough, 0.05, 0.3)).mix(dark, 0.5 * edge(top - 6 * Math.abs(out - 0.03), 0.055, 0.02) * edge(-fwd, -0.1, 0.1));
      if (ear) p.mix(dark, 0.8);
    } else if (pat === 'plain') {
      p.mix(light, 0.75 * belly).mix(dark, legs || face ? 0 : 0.35 * edge(p.round, 62, 40));
      if (face) p.mix(light, 0.4 * under);
      if (ear) p.mix(dark, 0.45);
    } else if (pat === 'wolf') {
      // pale under and on the legs, and a face with a dark cap that runs to a point between the brows
      p.mix(dark, legs || face ? 0 : 0.7 * edge(p.round + 90 * rough, 38, 40)).mix(light, legs ? edge(low + rough, -0.12, 0.06) : belly);
      if (face) p.mix(dark, 0.7 * edge(top, 0.07, 0.04)).mix(light, Math.max(edge(0.062 + 0.35 * Math.abs(out - 0.03) - top, 0, 0.012) * edge(out - 0.45 * (top - 0.062) , 0.004, 0.006), edge(fwd, 0.1, 0.1) * edge(out + 0.02 * fwd, 0.012, 0.01), under));
      if (ear) p.mix(dark, 0.75);
    } else if (pat === 'mask') {
      p.mix(light, 0.7 * belly);
      if (face) p.mix(dark, Math.max(edge(fwd * m.long + 0.06 * rough - 1.6 * Math.max(0, top - 0.058) - 0.9 * Math.max(0, out - 0.045), -0.014, 0.008), 0.85 * (1 - edge(Math.hypot(out - 0.036, top - 0.058), 0.029, 0.008))));
      if (ear) p.mix(dark, 0.92);
    } else if (pat === 'points') {
      // tan where a black dog has it: brows, muzzle, breast, feet, under the tail
      if (face) p.mix(light, Math.max(edge(0.024 - top + rough * 0.1, 0, 0.01) * edge(fwd, -0.35, 0.1), 1 - edge(Math.hypot(out - 0.024, top - 0.092), 0.0105, 0.005)));
      if (legs) p.mix(light, edge(low + rough, 0.28, 0.06));
      else if (!face) p.mix(light, Math.max(edge(-p.round, 48, 12) * 0.9, p.part === 'trunk' && p.s > 0.9 ? 1 - edge(Math.hypot((Math.abs(p.x) - 0.035) / 0.028, (p.y - m.breast) / 0.035), 1, 0.2) : 0));
      if (ear) p.mix(dark, 0.6);
    } else if (pat === 'blaze' || pat === 'tricolour') {
      // a white shirt: the breast and a collar, the legs, the belly, the tip of the tail, and a stripe down the face
      if (pat === 'tricolour' && !face && (!legs || high > 0)) p.mix(dark, edge(high + rough, 0.35, 0.05));
      const front = edge(p.z - m.q.fore.elbow[1] + 0.35 * (0.5 - high) * 0.4 + rough * 0.4, 0.07, 0.02), collar = Math.max(belly, 1 - edge(Math.abs(nape - 0.42) + rough * 0.5, 0.2, 0.05)), shirt = p.part === 'neck' ? collar : p.part === 'trunk' ? Math.max(front, collar) : p.part === 'tail' ? edge(p.s, 0.72, 0.05) : 0;
      p.mix(light, legs ? (p.part === 'hindleg' ? edge(low + rough, 0.1, 0.06) : Math.max(front * edge(high, 0, 0.1), edge(low + rough, -0.3, 0.06))) : shirt); // (the shoulder is foreleg here and trunk beside it)
      if (face) p.mix(light, Math.max(1 - edge(out - 0.022 * Math.max(0, fwd) + crown, 0.0085, 0.006), edge(fwd - 2 * Math.max(0, top - 0.02) + rough, 0.16, 0.08), under));
      if (ear) p.mix(dark, 0.25);
    } else if (pat === 'cross') {
      // black, a white cross on the breast, a blaze and white toes, rust between the black and the white
      p.set(dark);
      if (legs) p.mix(c.coat, edge(low + rough, 0.02, 0.05)).mix(light, Math.max(edge(low + rough, 0.62, 0.05), p.part === 'foreleg' ? edge(high, 0, 0.1) * edge(p.nz - 1.2 * Math.abs(p.x) + rough, 0.42, 0.06) : 0));
      else if (face) p.mix(c.coat, Math.max(edge(0.03 - top + 0.1 * rough, 0, 0.01) * edge(fwd, -0.6, 0.1), 1 - edge(Math.hypot(out - 0.026, top - 0.094), 0.011, 0.005))).mix(light, Math.max(1 - edge(out - 0.018 * Math.max(0, fwd) + crown, 0.009, 0.006), edge(fwd - 2 * Math.max(0, top - 0.02) + rough, 0.05, 0.08), under * edge(fwd, -0.3, 0.1)));
      else p.mix(c.coat, p.part === 'tail' ? 0 : 0.9 * edge(-p.round + 60 * rough, 30, 8) * edge(p.z - m.q.fore.elbow[1], 0, 0.04)).mix(light, p.part === 'tail' ? edge(p.s, 0.8, 0.05) : p.part === 'neck' ? edge(-p.round + 60 * rough, 48, 10) : Math.max(belly, edge(p.nz - 1.2 * Math.abs(p.x) + rough, 0.42, 0.06)));
    } else if (pat === 'bobtail') {
      // white before, grey behind
      if (!legs || p.part === 'hindleg') p.mix(dark, 0.45 * edge(n, 0.12, 0.1));
      p.mix(light, p.part === 'foreleg' || p.part === 'neck' || p.part === 'paw' ? 1 : p.part === 'hindleg' ? edge(low + rough, 0.35, 0.08) : face ? 1 - edge(top + rough * 0.3, 0.09, 0.02) * edge(out, 0.02, 0.01) : Math.max(belly, edge(p.z - m.q.body[1] + rough * 0.6, 0.04, 0.03)));
    } else if (pat === 'patches') p.mix(light, Math.max(belly, legs ? edge(low + rough, 0.3, 0.06) : 0)).mix(dark, face ? 1 - edge(Math.hypot(p.x / hs - 0.04, (top - 0.058) * 0.9), 0.04, 0.006) : patches(p, 0.2, 0.36, t.seed));
    else if (pat === 'spotted') p.mix(dark, ear ? 0.8 : spots(p, face ? 0.045 : 0.062, 0.27, t.seed));
    else if (pat === 'brindle') {
      p.mix(dark, 0.72 * stripes(p, p.z + 0.35 * p.y + (legs ? 1.2 * p.y : 0), 0.034, 0.34, 0.9, t.seed, 0.2));
      p.mix(light, legs ? edge(low + rough, 0.68, 0.05) : Math.max(p.under(-58, 14), p.part === 'tail' ? edge(p.s, 0.86, 0.04) : 0));
      if (face) p.mix(dark, 0.6 * edge(fwd + rough, 0.35, 0.3));
      if (ear) p.mix(dark, 0.6);
    } else if (pat === 'merle') {
      p.mix(dark, patches(p, 0.06, 0.34, t.seed)).mix(light, Math.max(belly, legs ? edge(low + rough, 0.35, 0.06) : 0, face ? Math.max(1 - edge(out + crown, 0.009, 0.006), under) : p.part === 'neck' || p.part === 'trunk' ? 1 - edge(Math.abs(nape - 0.45) + rough * 0.4, 0.16, 0.05) : 0));
      if (ear) p.mix(dark, 0.6);
    }
    if (p.on === 'earIn') p.set(c.earIn).mix(dark, 0.15);
    if (t.options.coat === 'curly') {
      if (!curl && !p.on) p.mix(light, 0.5);
      // a stroke round every curl, open at one side
      else { const c = cells(p.x, p.y, p.z, 0.036, 5), a = Math.atan2(c.y, c.x + c.z) + 6 * c.id; if (Math.abs(c.d - 0.4 + 0.03 * a) < 0.035 && Math.sin(a) > -0.3) p.mix(dark, 0.75); }
    }
    // the pads, and the whiskers' roots
    if (p.part === 'paw' && p.ny < -0.55) p.mix(c.nose, 0.85);
    if (p.part === 'muzzle' && !p.on && fwd > 0.35 && fwd < 0.9 && Math.abs(top - 0.006) < 0.016) { const d = cells(p.x, p.y, p.z, 0.0125 * hs, 3, 0.35); if (d.d < 0.17) p.tone(0.45); }
    // dark lips along the slit of the mouth (that line shows when it is shut), and red only inside of them
    if (face && !p.on) {
      const z = (p.z - hz) / hs, f = z - m.corner[2], off = Math.abs(top - slit(m, z)) - lips(f);
      if (f > 0 && off < 0.0035 && Math.abs(p.ny) < 0.62) p.set(c.nose), (p.cut = null);
      else if (p.cut === 'mouth' && off > 0.0035) p.cut = null;
    }
    combed(p, m);
  },

  under: { options: { coat: 'short' } },
  parts(k) {
    const m = build(k.traits), h = k.local('Head', m.hs), { hs, base, long } = m;
    k.eye({ at: k.j('LeftEye'), r: 0.0185 * hs, dir: [0.44, 0.03, 1], iris: 1.02, pupil: 0.56, lid: 16, slant: m.under > 0 ? -5 : 11 });
    // a broad nose with its nostrils and the cleft under them
    k.bead('nose', h(0, m.nose[1] + 0.004, m.nose[2] + 0.002), [0.0185 * hs * (0.7 + 0.3 * m.wide), 0.0145 * hs, 0.0125 * hs], k.on('Head'), { rows: 10, cols: 18, warp: (p) => {
      p.x *= 1 + 0.22 * p.y;
      if (p.z > 0.1) p.z -= 0.45 * Math.exp(-(((Math.abs(p.x) - 0.5) / 0.2) ** 2) - ((p.y + 0.1) / 0.3) ** 2) + 0.2 * Math.exp(-((p.x / 0.1) ** 2)) * (p.y < 0 ? 1 : 0);
    } });
    ears(k, m, h);
    // teeth and tongue lie along the slit, which is bowed down by the lips
    const tip = base + long, up = (z: number) => slit(m, z, 1) + 0.0015, low = (z: number) => slit(m, z, -1), back = base + 0.25 * long;
    k.teeth([h(0.018 * m.wide, up(tip - 0.026), tip - 0.026), h(0.024 * m.wide, up(back), back)], 5, (f) => hs * (f < 0.1 ? 0.0085 : 0.0045), [0, -1, 0], 'Head');
    k.teeth([h(0.0165 * m.wide, low(tip - 0.021) - 0.0015, tip - 0.021 + m.under), h(0.022 * m.wide, low(back) - 0.0015, back)], 5, (f) => hs * (f < 0.1 ? (m.under ? 0.017 : 0.0085) : 0.0045), [0, 1, 0], 'Jaw');
    k.spike('tongue', [base - 0.012, base + 0.35 * long, base + 0.65 * long, tip - 0.022].map((z) => h(0, low(z) + 0.003, z)), 0.0185 * hs * m.wide, k.chain(['Jaw', 'Tongue', 'Tongue2']), { flat: 0.25, tip: 0.55, steps: 9 });
    for (const [bone, j] of [['Paw', 'LeftPaw'], ['Toe', 'LeftToe']]) { const [x, , z] = k.j(j), s = 0.45 + 0.55 * k.b('bulk'); k.claws(bone, [-0.027, -0.0095, 0.0095, 0.027].map((d) => [x + d * s, 0.0165, z + 0.052 - Math.abs(d) * 0.42] as V3), 0.017, 0.0052); }
    hair(k, m, h);
    // what is carried lies between the teeth, behind the canines
    const held = tip - 0.032;
    k.anchor('mouth', { bone: 'Head', at: h(0, slit(m, held), held), r: 0.03 * hs * m.wide });
    // what is worn lies on the hair and not on the skin under it (the skin is meshed by now)
    const over = { long: 0.017, shaggy: 0.03, wire: 0.01 }[k.opt('coat')] ?? 0, stand = over * k.b('fur'), wool = WOOL.get(k);
    if (wool) k.flesh.relief(wool, 0.013);
    if (stand) k.flesh.relief((_x, y) => stand * smoothstep(0.06, 0.16, y) * (1 - 0.55 * smoothstep(0.75, 1, y / m.back)), stand); // (on the back it lies flat)
  },
  fine: (_x, y, z, k) => (z > k.j('Head')[2] - 0.01 && y > k.j('Head')[1] - 0.12 ? 2 : 1),
});

/** The head: a skull, cheeks and brows, the step down to the muzzle, upper lips that hang over a jaw of its own. */
function face(k: Kit, m: Build, h: (x: number, y: number, z: number) => V3): void {
  const f = k.flesh, { hs, base, long, wide, deep, lip } = m, jw = k.b('jowls'), [, ny, nz] = m.nose, S = (r: V3): V3 => [r[0] * hs, r[1] * hs, r[2] * hs];
  f.ball({ part: 'head', bone: 'Head', at: h(0, 0.05, 0.043), r: S([0.069, 0.062, 0.084]), k: 0.03 * hs });
  f.tube({ part: 'muzzle', bones: ['Head'], k: 0.022 * hs, e: 2.7, cap: 0.7, keys: [
    { p: h(0, 0.024, base - 0.025), r: S([0.052 * wide, 0.04, 0.036 * deep]) },
    { p: h(0, 0.4 * ny + 0.009, base + 0.4 * long), r: S([0.039 * wide, 0.033, 0.033 * deep]) },
    { p: h(0, ny - 0.011, nz - 0.013), r: S([0.032 * wide, 0.027, 0.032 * deep]) },
  ] });
  f.tube({ part: 'jaw', bones: ['Jaw'], k: 0.014 * hs, e: 2.4, cap: 0.8, keys: [
    { p: h(0, -0.018, base - 0.04), r: S([0.044 * wide, 0.018, 0.022]) },
    { p: h(0, slit(m, base + 0.45 * long, -1) - 0.01, base + 0.45 * long), r: S([0.028 * wide, 0.016, 0.014 * deep]) },
    { p: h(0, slit(m, nz - 0.018, -1) - 0.008, nz - 0.018 + m.under), r: S([0.0235 * wide, 0.015, 0.0115 * deep]) },
  ] });
  f.both(() => {
    f.ball({ part: 'head', bone: 'Head', at: h(0.04, 0.016, 0.05), r: S([0.032, 0.042, 0.046]), k: 0.028 * hs });
    // the upper lips: round at the nose, hanging at the corners
    f.ball({ part: 'muzzle', bone: 'Head', at: h(0.017 * wide, ny * 0.35 - 0.004, base + 0.72 * long), r: S([0.0195 * wide, 0.02 * deep, 0.02 + 0.2 * long]), k: 0.01 * hs });
    if (jw > 1.1) f.ball({ part: 'muzzle', bone: 'Head', at: h(0.032 * wide, -0.008, base + 0.12 * long), r: S([0.014, 0.014 + 0.013 * (jw - 1), 0.024]), k: 0.014 * hs });
    // the brow, and the eye let in under it
    f.ball({ part: 'head', bone: 'Head', at: h(0.031, 0.09, 0.094), r: S([0.023, 0.012, 0.022]), k: 0.022 * hs, turn: [0, 0, -18] });
    const [ex, ey, ez] = k.j('LeftEye');
    f.dig({ cut: 'socket', at: [ex + 0.002 * hs, ey, ez + 0.004 * hs], r: 0.0185 * hs, k: 0.01 * hs });
  });
  f.mouth({ corner: h(...m.corner), tip: h(0, -0.014, nz), open: 9, gap: 0.0055 * hs, sag: lip * hs });
  // the folds of a short face: a rope over the nose, frowns on the forehead
  if (m.short > 0.4) f.both(() => {
    f.crease([h(-0.004, 0.083, base + 0.014), h(0.022, 0.07, base + 0.022), h(0.043, 0.03, base + 0.008), h(0.062, -0.012, base - 0.014)], 0.0085 * hs, 0.0075 * hs);
    f.crease([h(0.004, 0.1, 0.108), h(0.02, 0.112, 0.094), h(0.042, 0.106, 0.076)], 0.006 * hs, 0.005 * hs);
    f.crease([h(0.054, 0.052, 0.082), h(0.066, 0.02, 0.066), h(0.06, -0.022, 0.05)], 0.008 * hs, 0.005 * hs);
  });
}

/** The four legs: a flat shoulder and a round haunch that run into the trunk, dry bones under them, big paws. */
function legs(k: Kit, w: number, thin: number, fat: number): void {
  const f = k.flesh;
  f.both(() => {
    const [sh, el, wr, ba] = ['UpperArm', 'Forearm', 'Hand', 'Paw'].map((j) => k.j('Left' + j)), [hp, kn, ho, bt] = ['Thigh', 'Shin', 'Foot', 'Toe'].map((j) => k.j('Left' + j)), mid = (a: V3, b: V3, v: number): V3 => [lerp(a[0], b[0], v), lerp(a[1], b[1], v), lerp(a[2], b[2], v)], plus = (a: V3, x: number, y: number, z: number): V3 => [a[0] + x, a[1] + y, a[2] + z];
    f.limb('fore', 0.04, () => {
      f.tube({ part: 'foreleg', bones: ['LeftBlade', 'LeftUpperArm', 'LeftForearm', 'LeftHand', 'LeftPaw'], side: [1, 0, 0], k: 0.02, keys: [
        { p: [sh[0] * 0.72, sh[1] + 0.115, sh[2] - 0.09], r: [0.034 * w + fat, 0.052] },
        { p: [sh[0] * 0.96, sh[1] + 0.012, sh[2] - 0.035], r: [0.046 * w + fat, 0.06] },
        { p: plus(el, 0, 0.012, 0.004), r: [0.038 * thin + fat, 0.047, 0.05] },
        { p: plus(mid(el, wr, 0.42), 0, 0, 0.004), r: [0.031 * thin, 0.034 * thin, 0.036 * thin] },
        { p: wr, r: [0.0275 * thin, 0.028 * thin, 0.03 * thin] },
        { p: plus(ba, 0, 0.034, -0.006), r: 0.0255 * thin },
      ] });
      paw(f, ba, 'LeftPaw', thin);
      if (k.opt('coat') === 'curly') f.ball({ part: 'curl', bone: 'LeftForearm', at: plus(wr, 0, 0.035, 0), r: BRACELET, k: 0.004 });
    });
    f.limb('hind', 0.045, () => {
      f.tube({ part: 'hindleg', bones: ['LeftThigh', 'LeftShin', 'LeftFoot', 'LeftToe'], side: [1, 0, 0], k: 0.02, keys: [
        { p: [hp[0] * 0.78, hp[1] + 0.012, hp[2] + 0.005], r: [0.054 * w + fat, 0.088, 0.085] },
        { p: plus(mid(hp, kn, 0.55), -0.006, 0, -0.014), r: [0.054 * w + fat, 0.08, 0.088] },
        { p: plus(kn, 0, 0.004, -0.024), r: [0.042 * thin + fat, 0.056, 0.064] },
        { p: plus(mid(kn, ho, 0.45), 0, 0, -0.004), r: [0.032 * thin, 0.038 * thin, 0.046 * thin] },
        { p: plus(ho, 0, 0.012, 0.004), r: [0.0215 * thin, 0.024 * thin, 0.028 * thin] },
        { p: mid(ho, bt, 0.55), r: [0.0225 * thin, 0.0225 * thin, 0.024 * thin] },
        { p: plus(bt, 0, 0.022, -0.004), r: 0.0255 * thin },
      ] });
      paw(f, bt, 'LeftToe', thin);
      if (k.opt('coat') === 'curly') f.ball({ part: 'curl', bone: 'LeftFoot', at: plus(ho, 0, -0.002, 0.004), r: BRACELET, k: 0.004 });
    });
    // the muscles are drawn in: the edge of the shoulder, the haunch, the fold of the flank
    f.crease([plus(sh, 0.0, 0.13, -0.115), plus(sh, 0.03, 0.03, -0.1), plus(el, 0.035, 0.035, -0.045)], 0.012, 0.0075);
    f.crease([plus(sh, 0.0, 0.09, -0.0), plus(sh, 0.03, 0.0, 0.028), plus(el, 0.03, 0.03, 0.055)], 0.011, 0.005);
    f.crease([plus(hp, 0.01, 0.07, 0.075), plus(hp, 0.03, -0.045, 0.092), plus(kn, 0.03, 0.06, 0.042)], 0.013, 0.005);
    f.crease([plus(hp, 0.03, -0.01, -0.03), plus(mid(hp, kn, 0.6), 0.04, 0, -0.045), plus(kn, 0.02, 0.0, -0.05)], 0.01, 0.0045);
  });
}
const BRACELET: V3 = [0.05, 0.055, 0.052];
/** A poodle's clip: the mane, the topknot and the ears, rosettes on the hips, a pompon on the tail (the bracelets are drawn with the legs), all of them curled. */
/** What fills the hollows between a poodle's curls, for what is worn over them. */
const WOOL = new WeakMap<Kit, (x: number, y: number, z: number) => number>();
function curls(k: Kit, m: Build, h: (x: number, y: number, z: number) => V3): void {
  const f = k.flesh, hs = m.hs, w = k.b('bulk'), much = 0.7 + 0.5 * k.b('fur'), n = [1, 2, 3].map((i) => k.j(`Neck${i}`)), [, cy, cz] = k.j('Chest'), [, by, bz] = k.j('Body'), [, hy, hz] = k.j('Hips'), tail = k.skel.roles.tail, last = m.q.tail[5], big = k.b('ears');
  const mane: TubeKey[] = [
    { p: [0, lerp(by, cy, 0.35) - 0.02, lerp(bz, cz, 0.35)], r: [0.1 * w + 0.045 * much, 0.115 + 0.03 * much, 0.13 * k.b('chest') + 0.03 * much] },
    { p: [0, cy - 0.02, cz + 0.05], r: [0.11 * w + 0.055 * much, 0.13 + 0.03 * much, 0.15 * k.b('chest') + 0.035 * much] },
    { p: [0, n[0][1] - 0.045, n[0][2] + 0.005], r: [0.1 * w + 0.055 * much, 0.11 + 0.03 * much, 0.13 + 0.045 * much] },
    { p: [0, n[1][1], n[1][2] - 0.005], r: [0.076 * w + 0.05 * much, 0.085 + 0.03 * much, 0.1 + 0.05 * much] },
    { p: [0, n[2][1], n[2][2] - 0.012], r: [0.066 * w + 0.04 * much, 0.07 + 0.02 * much, 0.08 + 0.04 * much] },
  ];
  f.tube({ part: 'curl', bones: ['Body', 'Chest', 'Neck1', 'Neck2', 'Neck3'], keys: mane, k: 0.012, cap: 0.6 });
  const round: [V3, number][] = [];
  const knot = (bone: string, at: V3, r: V3, k2 = 0.01) => (f.ball({ part: 'curl', bone, at, r, k: k2 }), round.push([at, Math.max(...r)]));
  knot('Head', h(0, 0.118, 0.028), [0.07 * hs * much, 0.055 * hs * much, 0.072 * hs * much]);
  f.both(() => {
    knot('Hips', [0.05 * w, hy + 0.045, hz + 0.012], [0.062 * much, 0.058 * much, 0.068 * much]);
    const ear: V3[] = [h(0.058, 0.088, 0.004), h(0.082, 0.045, 0.014), h(0.088, 0.045 - 0.06 * big, 0.024), h(0.084, 0.045 - 0.105 * big, 0.032)], wide = [0.024, 0.036, 0.043, 0.036].map((v) => v * hs * much);
    f.limb('ear', 0.006, () => f.tube({ part: 'curl', bones: ['LeftEar', 'LeftEar2'], k: 0.006, keys: ear.map((p, i) => ({ p, r: [wide[i] * 0.55, wide[i]] })) }));
    round.push(...ear.map((p, i): [V3, number] => [p, wide[i]]));
  });
  f.limb('pompon', 0.004, () => knot(tail[tail.length - 1], [0, last[0], last[1]], [0.056 * much, 0.056 * much, 0.056 * much]));
  for (const b of ['Hand', 'Foot']) { const [x, y, z] = k.j('Left' + b); round.push([[x, y + (b === 'Hand' ? 0.035 : 0), z], 0.055]); }
  for (const q of mane) round.push([q.p, Math.max(...(q.r as number[]))]);
  // locks of wool, each a lump of its own, and none on what is shorn
  const on = (x: number, y: number, z: number): number => {
    let on = 0;
    for (const [c, r] of round) { const d = Math.hypot(Math.abs(x) - c[0], y - c[1], z - c[2]) - r; if (d < 0.02) on = Math.max(on, 1 - Math.max(0, d) / 0.02); if (on === 1) break; }
    return on;
  }, lump = (x: number, y: number, z: number, o: number): number => (o ? 0.011 * o * (0.5 - smoothstep(0, 0.75, cells(x, y, z, 0.036, 5).d)) : 0);
  f.relief((x, y, z) => lump(x, y, z, on(x, y, z)), 0.007);
  WOOL.set(k, (x, y, z) => { const o = on(x, y, z); return 0.0075 * o - lump(x, y, z, o); });
}
/** A paw: a pad with four toes let into its front. */
function paw(f: Flesh, at: V3, bone: string, thin: number): void {
  const [x, y, z] = at;
  f.ball({ part: 'paw', bone, at: [x, y - 0.001, z + 0.006], r: [0.036 * thin, 0.027, 0.042], k: 0.014 });
  for (const [dx, dz] of [[-0.027, 0.024], [-0.0095, 0.036], [0.0095, 0.036], [0.027, 0.024]]) f.ball({ part: 'paw', bone, at: [x + dx * thin, y - 0.01, z + dz], r: [0.0118 * thin, 0.0165, 0.02], k: 0.004 });
}

/** The ears by how they are worn; an odd pair has one of each. */
function ears(k: Kit, m: Build, h: (x: number, y: number, z: number) => V3): void {
  const kind = k.opt('ears'), big = k.b('ears'), hs = m.hs, f = k.flesh, r = EARS[kind]?.[0] ?? EARS.pricked[0], e = (x: number, y: number, z: number): V3 => h(r[0] + x * big, r[1] + y * big, r[2] + z * big);
  const pricked = (only?: 'Left' | 'Right') => k.ear({ line: [e(-0.004, -0.02, 0), e(0.01, 0.05, -0.008), e(0.013, 0.112, 0)], face: [0.55, 0.1, 1], wide: 0.039 * big * hs, cup: 0.75, thick: 0.009 }, only);
  const folded = (only?: 'Left' | 'Right') => k.ear({ line: [e(-0.006, -0.022, -0.003), e(0.008, 0.02, -0.001), e(0.018, 0.028, 0.022), e(0.027, 0.004, 0.044), e(0.031, -0.032, 0.056)], face: [-0.12, -1, 0.3], wide: 0.036 * big * hs, cup: 0.12, thick: 0.01 }, only);
  if (kind === 'pricked') pricked();
  else if (kind === 'folded') folded();
  else if (kind === 'odd') pricked('Left'), folded('Right');
  else if (kind === 'rose') k.ear({ line: [e(-0.01, -0.014, 0.01), e(0.012, 0.0, 0.002), e(0.028, -0.008, -0.016), e(0.035, -0.032, -0.036)], face: [0.35, 0.75, 0.7], wide: 0.026 * big * hs, cup: 0.5, thick: 0.008 });
  else if (k.opt('coat') !== 'curly') {
    // it hangs from the side of the skull and lies on the cheek, wherever that is
    const on = (y: number, z: number, off: number): V3 => { const p = h(0, r[1] + y * big, r[2] + z * big), q = f.hit(p, [1, 0, 0], 0.3); return [(q ? q.x : 0.06 * hs) + off * hs, p[1], p[2]]; };
    const top = on(-0.022, 0.004, -0.016), low = Math.max(on(-0.05, 0.02, 0)[0], on(-0.02, 0.012, 0)[0]);
    k.ear({ line: [top, [Math.max(top[0], low) + 0.006 * hs, ...h(0, r[1] - 0.008 * big, r[2] + 0.008 * big).slice(1)] as V3, [low + 0.011 * hs, ...h(0, r[1] - 0.055 * big, r[2] + 0.02 * big).slice(1)] as V3, [low + 0.01 * hs, ...h(0, r[1] - 0.105 * big, r[2] + 0.034 * big).slice(1)] as V3, [low + 0.004 * hs, ...h(0, r[1] - 0.14 * big, r[2] + 0.046 * big).slice(1)] as V3], face: [-1, -0.15, 0], wide: (v) => 0.044 * big * hs * Math.pow(Math.sin(Math.PI * (0.07 + 0.86 * Math.pow(v, 0.85))), 0.62), cup: 0.25, thick: 0.009 });
  }
}

/** Hair that stands off the skin, by the kind of coat: a long one's ruff, trousers and brush, a shaggy one's curtain, a wire one's beard and brows. */
function hair(k: Kit, m: Build, h: (x: number, y: number, z: number) => V3): void {
  const fur = furOf(k), coat = k.opt('coat'), hs = m.hs, [hy, hz] = m.q.head, down = (back = -0.25) => (_p: unknown, n: { x: number }): V3 => [n.x * 0.35, -1, back], elbow = m.q.fore.elbow[0], eyes = h(0, 0.06, 0.1);
  if (coat === 'long') {
    const o = { len: 0.058 * fur, wide: 0.0175, gap: 0.031, rise: 0.3, droop: 0.12 };
    k.shag((q) => (q.part === 'neck' && q.s > 0.22 && q.s < 0.86 ? (q.round < 25 ? 0.9 : 0.4) : q.part === 'trunk' && q.s > 0.86 && q.round < 15 ? 0.9 : 0), { ...o, way: down() });
    k.shag((q) => (q.part === 'hindleg' && q.s < 0.46 && q.n.z < -0.4 ? 0.9 : q.part === 'foreleg' && q.s > 0.3 && q.s < 0.66 && q.n.z < -0.55 ? 0.85 : q.part === 'trunk' && q.s > 0.3 && q.s < 0.86 && q.round < -62 ? 0.8 : 0), { ...o, way: down(-0.4) });
    k.shag((q) => (q.part === 'tail' && q.s > 0.12 ? 0.95 : 0), { ...o, len: 0.066 * fur, gap: 0.023, rise: 0.24 });
    k.shag((q) => (q.part === 'head' && Math.abs(q.n.x) > 0.55 && q.y < hy + 0.04 * hs && q.z < hz + 0.05 * hs ? 0.85 : 0), { ...o, len: 0.045 * fur, wide: 0.0135, gap: 0.022, way: () => [0, -1, -0.8] });
  } else if (coat === 'shaggy') {
    const o = { len: 0.088 * fur, wide: 0.03, gap: 0.043, rise: 0.24, droop: 0.2, thick: 0.3 };
    k.shag((q) => (q.part === 'trunk' || q.part === 'neck' ? 0.95 : 0), { ...o, way: (_p, n) => (n.y > 0.6 ? [n.x * 1.6 + Math.sign(n.x) * 0.3, -0.2, -0.7] : [n.x * 0.35, -1, -0.3]) });
    k.shag((q) => ((q.part === 'foreleg' || q.part === 'hindleg') && q.y > 0.05 ? 0.95 : 0), { ...o, len: 0.06 * fur, wide: 0.024, gap: 0.036, way: down(-0.15) });
    // over the head it falls to all sides from the crown, and before the eyes
    const crown = h(0, 0.12, 0.03);
    k.shag((q) => (q.part === 'head' && q.y > hy - 0.01 * hs && !(q.y < eyes[1] + 0.02 * hs && q.z > hz + 0.075 * hs) ? 0.95 : 0), { ...o, len: 0.086 * fur, wide: 0.022, gap: 0.025, rise: 0.42, droop: 0.75, way: (p) => [p.x * 0.8, -0.03, p.z - crown[2] + 0.02 * hs] });
    k.shag((q) => (q.part === 'head' && q.y > eyes[1] + 0.016 * hs && q.z > hz + 0.06 * hs && Math.abs(q.x) < 0.062 * hs ? 1 : 0), { ...o, len: 0.092 * fur, wide: 0.0175, gap: 0.0165, rise: 0.4, droop: 0.95, belly: 0.55, seed: 3, way: (p) => [p.x * 2.2, 0, 1] });
    k.shag((q) => ((q.part === 'muzzle' && q.round < 40 && q.z < h(0, 0, m.nose[2] - 0.02)[2]) || q.part === 'jaw' ? 0.9 : 0), { ...o, len: 0.052 * fur, wide: 0.016, gap: 0.022, rise: 0.3, way: (_p, n) => [n.x * 0.5, -1, -0.15] });
    k.shag((q) => (q.part === 'tail' ? 0.95 : 0), { ...o, len: 0.06 * fur, gap: 0.03 });
  } else if (coat === 'wire') {
    const o = { len: 0.04 * fur, wide: 0.0115, gap: 0.036, rise: 0.34, droop: 0.05, vary: 0.9 };
    k.shag((q) => (q.part === 'trunk' || q.part === 'neck' ? 0.6 : q.part === 'hindleg' && q.s < 0.4 ? 0.5 : q.part === 'tail' ? 0.8 : 0), o);
    k.shag((q) => ((q.part === 'foreleg' && q.s > 0.4) || (q.part === 'hindleg' && q.s > 0.4) ? 0.8 : 0), { ...o, len: 0.045 * fur, gap: 0.027, way: down(-0.3) });
    // the beard, and brows like awnings
    k.shag((q) => (q.part === 'jaw' || (q.part === 'muzzle' && q.round < 25 && q.y < h(0, 0.02, 0)[1]) ? 0.95 : 0), { ...o, len: 0.062 * fur, wide: 0.012, gap: 0.0165, rise: 0.25, way: (_p, n) => [n.x * 0.4, -1, 0.35] });
    k.shag((q) => (q.part === 'head' && q.z > eyes[2] - 0.035 * hs && q.y > eyes[1] + 0.022 * hs && Math.abs(q.x) > 0.01 * hs && Math.abs(q.x) < 0.055 * hs ? 0.95 : 0), { ...o, len: 0.05 * fur, wide: 0.0105, gap: 0.014, rise: 0.4, droop: 0.55, way: (p) => [p.x * 3, 0.1, 1] });
  }
  void elbow;
}

/** Which way the hair lies, for the pen's strokes: back over the head from the nose, and down the breast (a ball has no way of its own). */
function combed(p: Spot, m: Build): void {
  const [hy, hz] = m.q.head, to = (along: number, across: number) => { p.along = along; p.past = 0; p.girth = 1; p.round = (across * 180) / Math.PI; };
  // (a curl has strokes of its own, and none along it)
  if (p.part === 'curl') p.along = NaN;
  else if (p.part === 'head') to(-(p.z - hz), Math.atan2(p.y - hy - 0.03 * m.hs, Math.abs(p.x)) * 0.07 * m.hs);
  // (on what faces ahead the hair falls, on the flews and on the breast: left to themselves the strokes run together in a star there)
  else if ((p.part === 'trunk' || p.part === 'neck' || p.part === 'muzzle' || p.part === 'jaw') && Math.abs(p.nz) > 0.62) to(-p.y, Math.abs(p.x));
  else if (p.part === 'muzzle' || p.part === 'jaw') to(-(p.z - hz), Math.atan2(p.y - hy, Math.abs(p.x)) * 0.05 * m.hs);
  else if (p.part === 'paw') to(p.z + p.y, p.x);
}

const seat = (p: APose, a: ClipContext): number => (sit(p, 1, a), low(p, 1));
/** A plan's clip with something done to it after. */
function after(id: string, fn: AnimalClip['fn']): AnimalClip {
  return { ...QUADRUPED[id], fn: (p, t, u, a) => { QUADRUPED[id].fn(p, t, u, a); fn(p, t, u, a); } };
}

/** What a dog does its own way, and what only a dog does. */
function clips(): Record<string, AnimalClip> {
  const act = (label: string, kind: AnimalClip['kind'], length: number | string, loop: boolean, fn: AnimalClip['fn'], more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn, ...more });
  /** The tongue out over the lips, `k` of the way. */
  const loll = (p: APose, k: number, swing = 0): void => { p.scales.set('Tongue', [1, 1, 1 + 0.75 * k]); p.turn('Tongue', 5 * k).turn('Tongue2', (62 + swing) * k); };
  /** The tail pulled in between the legs, however it is carried. */
  const tuck = (p: APose, a: ClipContext, k: number): void => { const m = a.manner.tail ?? 0, t = a.options.tail; p.tail(t === 'sabre' ? { up: (-m - 38) * k, curl: -44 * k } : { up: (-m - 105) * k, curl: (t === 'curled' ? -210 : -60) * k }); };
  /** Asleep in a ring, the nose at the tail, `k` of the way. */
  const ring = (p: APose, k: number, a: ClipContext): void => {
    p.spine({ left: 34 * k });
    p.neck({ up: -((a.manner.neck ?? 0) + 92) * k, left: 44 * k }).head({ up: 52 * k, left: 26 * k, tilt: 6 * k });
    p.tail(a.options.tail === 'sabre' ? { up: -10 * k, sweep: 95 * k } : {});
    p.ears({ back: 16 * k, out: 6 * k });
  };
  const one = (t: number, at: number): number => hold(t, at - 0.08, at, at + 0.05, at + 0.2);
  return {
    Call: act('Bark', 'voice', 1.7, false, (p, t, _u, a) => {
      carried(p, a);
      // two and then one: each is thrown out of the whole body, and lifts the forefeet off the ground
      const on = hold(t, 0, 0.18, 1.25, 1.65), b = Math.max(one(t, 0.24), 0.8 * one(t, 0.56), one(t, 1.04));
      p.z += -0.03 * on + 0.07 * b;
      p.y += -0.05 * on + 0.06 * b;
      p.up += 2 * on + 5 * b;
      p.spine({ arch: 7 * on - 12 * b });
      p.neck({ up: 8 * on + 8 * b }).head({ up: 3 * on + 11 * b });
      p.jaw(5 * on + 27 * b);
      p.leg('F', { up: 0.08 * b, flex: 22 * b, tip: 14 * b }).shift('FL', { ahead: 0.05 * b });
      p.ears({ back: -8 * on + 22 * b });
      p.tail({ up: 20 * on + 12 * b });
      wag(p, t, 7 * on, 3);
      p.blink(Math.max(0.55 * b, blinks(t, 1.4)));
    }, { marks: { bark: 0.22, second: 0.54, third: 1.02 } }),
    Howl: act('Howl', 'voice', 4.4, false, (p, t, _u, a) => {
      carried(p, a);
      const k = keys(t, [[0.2, 0], [1, 0.92], [1.5, 1.03], [3, 1], [3.9, 0.05], [4.4, 0]]), v = hold(t, 0.7, 1.1, 3, 3.4);
      p.up += 7 * k;
      p.y -= 0.03 * k;
      p.neck({ up: 40 * k, left: 6 * v * wave(t * 0.35) }).head({ up: 32 * k, tilt: 4 * v * wave(t * 0.4) });
      p.jaw(17 * v + 1.6 * v * wave(t * 5));
      p.spine({ arch: 6 * hold(t, 0.2, 0.7, 0.8, 1.2) - 7 * hold(t, 0.4, 0.9, 1, 1.6) + 8 * hold(t, 1.4, 3, 3.1, 3.8) });
      p.ears({ back: 30 * k, out: 6 * k });
      p.tail({ up: -14 * k });
      p.blink(0.95 * v);
    }, { marks: { howl: 0.9 } }),
    Pant: act('Pant', 'feel', 2, true, (p, t, u, a) => {
      carried(p, a);
      p.breathe(t * 3, 0.9);
      p.neck({ up: 5, left: 4 * wave(u) }).head({ up: 5 + 1.2 * wave(t * 3 + 0.2), tilt: 3 * wave(u + 0.2) });
      p.jaw(17 + 2.5 * wave(t * 3 + 0.1));
      loll(p, 1, 7 * wave(t * 3));
      p.ears({ back: 12 + 2 * wave(t * 3) });
      p.blink(Math.max(0.22, blinks(t, 0.9)));
      wag(p, t, a.manner.wag ?? 10, 1);
    }),
    SitDown: after('SitDown', (p, t) => low(p, keys(t, [[0, 0], [0.8, 1.04], [1.1, 1]]))),
    Sit: after('Sit', (p) => low(p, 1)),
    StandUp: after('StandUp', (p, t) => low(p, keys(t, [[0, 1], [0.7, -0.03], [0.9, 0]]))),
    ...Object.fromEntries(['EatStart', 'Eat', 'EatEnd', 'Drink', 'Sniff'].map((id) => [id, after(id, (p, _t, _u, a) => {
      // an underjaw that comes out before the nose needs room under it
      if (p.muzzle) p.muzzle.y += 0.32 * Math.max(0, a.body.jowls - 1.3) * Math.max(0, 1 - a.body.muzzle);
    })])),
    // what is a leap for a greyhound is a hop for a dachshund
    Jump: after('Jump', (p) => { p.up *= 0.25 + 0.75 * frame(p).leggy; }),
    Attack: after('Attack', (p) => { p.up *= frame(p).leggy; }),
    ...HUNTING,
    Run: { ...QUADRUPED.Run, fn: (p, t, u, a) => {
      // (a long back that bends and rocks as a greyhound's does throws short legs further than they are long)
      const g = a.gaits.gallop, soft = frame(p).leggy ** 1.5, less = (o?: { much: number; at: number }) => o && { ...o, much: o.much * soft };
      QUADRUPED.Run.fn(p, t, u, { ...a, gaits: { ...a.gaits, gallop: { ...g, pitch: less(g.pitch), arch: less(g.arch), curl: (g.curl ?? 0) * (0.3 + 0.7 * soft), tip: (g.tip ?? 0) * (0.4 + 0.6 * soft) } } });
    } },
    PlayBow: act('Play bow', 'tricks', 2.8, false, (p, t, _u, a) => {
      carried(p, a);
      const k = keys(t, [[0.05, 0], [0.4, 1.06], [0.55, 0.97], [0.7, 1], [2.1, 1], [2.5, 0]]), hop = hold(t, 1.25, 1.36, 1.36, 1.5) + hold(t, 1.6, 1.71, 1.71, 1.85), side = keys(t, [[1.2, 0], [1.45, 1], [1.6, 1], [1.8, -1], [2.1, -1], [2.4, 0]]);
      // elbows down and the rump up
      // (as deep as the breast is off the ground)
      const deep = lerp(0.3, 1, smoothstep(0.3, 0.8, frame(p).leggy));
      p.up -= 31 * deep * k - 5 * hop;
      p.y -= 0.34 * deep * k - 0.07 * hop;
      p.z -= 0.16 * k;
      p.leg('F', { lay: Math.min(1, k), ahead: 0.36 * k, out: 0.07 * k, up: 0.09 * hop });
      p.hips(-6 * k, 9 * side * k);
      p.x += 0.04 * side;
      p.neck({ up: 26 * k, left: 12 * side }).head({ up: 15 * k, tilt: 9 * side });
      p.jaw(12 * k);
      loll(p, 0.5 * k);
      p.ears({ back: 10 * k - 18 * hop });
      p.tail(a.options.tail === 'sabre' ? { up: 56 * k, curl: 40 * k } : { up: 8 * k });
      wag(p, t, 30 * k, 3.2);
    }, { marks: { down: 0.4, up: 2.2 } }),
    Greet: act('Jump up at somebody', 'tricks', 2.8, false, (p, t, _u, a) => {
      carried(p, a);
      const w = hold(t, 0, 0.28, 0.32, 0.5), k = keys(t, [[0.3, 0], [0.72, 1.05], [0.95, 0.98], [2, 1], [2.35, 0.05], [2.45, 0]]), land = hold(t, 2.25, 2.42, 2.45, 2.75), on = hold(t, 0.5, 0.75, 1.9, 2.2);
      p.up += 60 * k - 5 * w - 4 * land;
      p.y += Math.max(0.36, (0.433 * frame(p).back - 0.0425) / a.L) * k - 0.16 * w - 0.12 * land;
      p.z -= 0.18 * k;
      p.leg('H', { ahead: 0.12 * k, tip: 8 * k }).leg('F', { up: 0.9 * k * Math.max(1, (0.95 * frame(p).back) / a.L) });
      for (const [id, s] of [['FL', 0], ['FR', 0.5]] as const) p.leg(id, { free: hold(t, 0.32, 0.5, 2.05, 2.35), joints: [12 + 10 * wave(t * 1.9 + s), 22 + 16 * wave(t * 1.9 + s + 0.1), -52 + 20 * wave(t * 1.9 + s + 0.15), -20] });
      p.level(0.75);
      p.head({ up: 12 * k, tilt: 9 * on * wave(t * 0.9) }).neck({ left: 8 * on * wave(t * 0.9 + 0.1) });
      p.hips(0, 8 * on * wave(t * 2));
      p.jaw(15 * on);
      loll(p, 0.8 * on, 8 * wave(t * 3));
      p.ears({ back: 20 * k });
      p.tail({ up: (a.options.tail === 'sabre' ? 24 : 0) * k });
      wag(p, t, 28 * on, 2.6);
    }, { marks: { up: 0.72, land: 2.35 } }),
    Beg: act('Sit up and beg', 'tricks', 3, true, (p, t, u, a) => {
      carried(p, a);
      const risen = seat(p, a);
      p.up += 66 - risen + 1.5 * wave(u);
      p.y -= 0.02;
      p.z -= 0.17;
      p.breathe(u * 2, 0.6);
      for (const [id, s] of [['FL', 0], ['FR', 0.08]] as const) p.leg(id, { free: 1, joints: [4, 18 + 12 * wave(t * 1 + s) * hold(t, 0.2, 0.6, 2.2, 2.8), -64 + 10 * wave(t * 1 + s + 0.1), -24], splay: -4 });
      p.neck({ up: -14 }).head({ up: -16 + 3 * wave(u * 2), tilt: 9 * wave(u + 0.1) });
      p.ears({ back: 6, turn: 6 * wave(u) });
      wag(p, t, a.manner.wag ?? 10, 2);
      p.jaw(5);
      p.blink(blinks(t, 0.7, 2.3));
    }),
    GivePaw: act('Give a paw', 'tricks', 2.8, false, (p, t, _u, a) => {
      carried(p, a);
      seat(p, a);
      const k = keys(t, [[0.2, 0], [0.62, 1.06], [0.8, 0.98], [1.9, 1], [2.4, 0]]), pat = hold(t, 0.9, 1, 1.5, 1.7) * wave(t * 2.4);
      p.x -= 0.06 * k;
      p.roll += 3 * k;
      // (past the breast, which stands out further than short legs are long)
      const past = 1 - frame(p).leggy;
      p.leg('FL', { up: (0.62 - 0.1 * past) * k + 0.05 * pat, ahead: (0.44 + 0.62 * past) * k, out: (0.4 * past - 0.02) * k, flat: 1 - Math.min(1, k * 1.4), flex: 16 * hold(t, 0.2, 0.45, 0.5, 0.8), curl: 8 * k });
      p.neck({ up: 4 * k, left: 7 * k }).head({ tilt: 13 * k, up: 4 * k });
      p.jaw(7 * k);
      p.ears({ back: 8 * k });
      wag(p, t, (a.manner.wag ?? 10) * 1.2, 1.5);
      p.blink(blinks(t, 0.5, 2.1));
    }, { into: 'Sit', marks: { paw: 0.65 } }),
    RollOver: act('Roll over', 'tricks', 3.2, false, (p, t, _u, a) => {
      carried(p, a);
      const k = keys(t, [[0, 0], [0.6, 1], [2.35, 1], [3.1, 0]]), v = keys(t, [[0.55, 0], [0.8, 0.06], [1.95, 0.97], [2.25, 1]]), f = hold(t, 0.55, 0.85, 1.85, 2.2);
      lie(p, k);
      p.roll = 360 * v;
      p.sink -= 0.19 * f * smoothstep(0, 0.75, Math.abs(wave(v))) + 0.09 * (hold(t, 0.55, 0.68, 0.8, 1) + hold(t, 1.8, 1.92, 2.08, 2.25)); // (over the shoulder and the thigh it has to come up)
      for (const [id, js] of [['FL', [16, 40, -62, -30]], ['FR', [26, 34, -58, -30]], ['HL', [34, -46, 38, -20]], ['HR', [22, -40, 34, -20]]] as const) p.leg(id, { free: f, joints: js.map((j, i) => j + (i < 2 ? 10 : 6) * f * wave(t * 1.6 + i * 0.12 + (id[1] === 'L' ? 0 : 0.4))) });
      p.spine({ left: 14 * f * wave(v), arch: 8 * f });
      p.neck({ up: 10 * k - 70 * f, left: -14 * f * wave(v) }).head({ up: -6 * k + 30 * f });
      p.jaw(12 * f);
      loll(p, 0.6 * f);
      p.ears({ back: -12 * f });
      p.tail({ wave: 14 * f, at: t * 1.5 });
      p.blink(blinks(t, 0.8, 2.3));
    }, { marks: { over: 1.4 } }),
    BellyUp: act('On its back, to be rubbed', 'rest', 3, true, (p, t, u, a) => {
      carried(p, a);
      p.roll = 172 + 7 * wave(u);
      p.lie = 1;
      p.sink = 0.02;
      p.spine({ left: 16 + 6 * wave(u + 0.2), arch: -4 });
      p.leg('FL', { free: 1, joints: [18 + 5 * wave(u), 52 + 8 * wave(u * 2), -84, -26] }).leg('FR', { free: 1, joints: [8, 40 + 8 * wave(u * 2 + 0.3), -70, -30] });
      // one hind leg kicks along with the hand that rubs
      p.leg('HL', { free: 1, splay: 20, joints: [-26, 20 + 16 * wave(t * 4) * hold(t, 0.6, 0.8, 1.9, 2.2), -10 + 10 * wave(t * 4 + 0.2) * hold(t, 0.6, 0.8, 1.9, 2.2), -20] }).leg('HR', { free: 1, splay: 24, joints: [-34, 26 + 4 * wave(u), -14, -20] });
      p.neck({ up: -66, left: 16 + 6 * wave(u) }).head({ up: 26, tilt: 10 });
      p.jaw(14);
      loll(p, 0.7);
      p.ears({ back: -20, out: 10 });
      p.tail({ up: -10 });
      wag(p, t, 14, 1);
      p.blink(Math.max(0.5, blinks(t, 1.1)));
    }),
    ScratchEar: act('Scratch its ear', 'tricks', 2.4, true, (p, t, u, a) => {
      carried(p, a);
      seat(p, a);
      p.sink -= 0.07;
      const s = wave(t * 5), much = 0.55 + 0.45 * hold(t, 0.1, 0.5, 1.9, 2.3);
      p.x -= 0.06;
      p.roll += 5;
      p.leg('HL', { lay: 0, flat: 0, splay: 34, out: 0.24 + 0.02 * s, up: 1.04 + 0.07 * much * s, ahead: 1.06 + 0.09 * much * wave(t * 5 + 0.25), curl: 10 });
      p.spine({ left: 16, twist: -6 });
      p.neck({ left: 44, up: -58, tilt: 12 }).head({ tilt: 26 + 4 * much * wave(t * 5 + 0.1), up: 14, left: -10 });
      p.ears({ back: 14, out: 14 + 12 * much * s }, 'L').ears({ back: 10 }, 'R');
      p.jaw(6 + 2 * s);
      p.blink(Math.max(0.65, blinks(t, 1)));
      p.tail({ wave: 3, at: t * 5 });
      void u;
    }),
    Dig: act('Dig', 'tricks', 1, true, (p, t, u, a) => {
      carried(p, a);
      const w = wave(t * 2);
      p.up -= 11 * frame(p).leggy;
      p.y -= 0.14 - 0.02 * wave(t * 4);
      p.z -= 0.05;
      p.shift('H', { out: 0.06, ahead: -0.02 });
      // each forefoot reaches out, comes down, and throws the earth back under the belly
      for (const [id, d] of [['FL', 0], ['FR', 0.5]] as const) { const v = t * 2 + d; p.leg(id, { ahead: 0.24 + 0.34 * wave(v + 0.25), up: 0.03 + 0.24 * Math.max(0, wave(v + 0.62)), flat: 0.35, flex: 34 * Math.max(0, wave(v + 0.62)), curl: 24, out: -0.04 }); }
      p.spine({ twist: 5 * w, arch: 5 });
      p.neck({ up: -34, left: 6 * wave(u) }).head({ up: -20 + 4 * wave(t * 4), tilt: 3 * w });
      p.ears({ back: -6 + 5 * wave(t * 4) });
      p.tail({ up: a.options.tail === 'sabre' ? 46 : 0 });
      wag(p, t, 14, 2);
      p.blink(0.3);
    }),
    Point: act('Point', 'tricks', 4, true, (p, t, u, a) => {
      carried(p, a);
      // all of it one line from the nose to the tail, and a tremble in it
      p.z += 0.07;
      p.y -= 0.03;
      p.x += 0.02;
      p.neck({ up: -(a.manner.neck ?? 0) - 24, left: 1.5 * wave(u) }).head({ up: 22 });
      p.leg('FL', { up: 0.36, ahead: 0.08, flat: 0, flex: 78, curl: 46 + 3 * wave(t * 6) });
      p.shift('HL', { ahead: -0.16 }).shift('HR', { ahead: 0.05 });
      p.tail(a.options.tail === 'sabre' ? { up: 36 - (a.manner.tail ?? 0), curl: 52 } : { up: -26 });
      p.tail({ wave: 0.8, at: t * 6 });
      p.ears({ back: -16 });
      p.breathe(u * 3, 0.5);
      p.blink(blinks(t, 2.7));
    }),
    Fetch: act('Carry something home', 'move', 'trot', true, (p, t, u, a) => {
      carried(p, a, 0.8);
      stride(p, { ...a.gaits.trot, lift: [0.32, 0.22], bob: { much: 0.06, times: 2, at: 0.46 } }, u);
      p.neck({ up: 14 }).level(0.7).head({ up: 9, tilt: 4 * wave(u) });
      p.jaw(10);
      p.tail({ up: a.options.tail === 'sabre' ? 32 : 0 });
      p.tail({ left: 22 * wave(u * 2), wave: 9, at: u * 2, turns: 0.35 });
      p.ears({ back: 8 + 9 * wave(u * 2 + 0.2) });
      p.blink(0.15);
      void t;
    }),
    LiftLeg: act('Mark its place', 'tricks', 3, false, (p, t, _u, a) => {
      carried(p, a);
      const k = keys(t, [[0.15, 0], [0.7, 1.04], [0.9, 1], [2.2, 1], [2.7, 0]]);
      p.x -= 0.1 * k;
      p.roll += 6 * k;
      p.hips(0, 0, 12 * k);
      p.leg('HL', { free: Math.min(1, k * 1.05), splay: 58 * k, joints: [30 * k, -46 * k, 34 * k, -10 * k] });
      p.neck({ left: 20 * hold(t, 0.9, 1.3, 1.9, 2.4), up: 4 * k }).head({ left: 10 * hold(t, 0.9, 1.3, 1.9, 2.4), up: 6 * k });
      p.tail({ up: (a.options.tail === 'sabre' ? 36 : 0) * k });
      p.ears({ back: 10 * k });
      p.blink(Math.max(0.35 * k, blinks(t, 1.6)));
    }),
    Scared: act('Cower', 'feel', 2.4, true, (p, t, u, a) => {
      carried(p, a);
      p.y -= 0.2;
      p.z -= 0.08;
      p.up -= 2;
      p.spine({ arch: 20 });
      p.hips(18);
      p.shift('H', { ahead: 0.08 });
      p.neck({ up: -(a.manner.neck ?? 0) - 30 }).head({ up: 16 + 1.2 * wave(t * 12.5), left: 7 * wave(u) });
      p.x += 0.004 * wave(t * 12.5);
      p.leg('FL', { up: 0.05 + 0.02 * wave(u), flex: 30, flat: 0.4 });
      p.ears({ back: 46, out: 12 });
      tuck(p, a, 1);
      p.look(10 * wave(u));
      p.blink(0.1 + 0.5 * hold(t, 1.2, 1.3, 1.4, 1.6));
      p.breathe(u * 4);
    }),
    FallAsleep: act('Fall asleep', 'rest', 2.8, false, (p, t, _u, a) => {
      carried(p, a);
      lie(p, 1);
      ring(p, keys(t, [[0, 0], [0.8, 0.4], [1.2, 0.3], [2.4, 1]]), a);
      p.blink(keys(t, [[0, 0], [0.7, 0.7], [1.1, 0.35], [2, 1]]));
    }, { into: 'Sleep' }),
    Sleep: act('Sleep', 'rest', 5, true, (p, t, u, a) => {
      carried(p, a);
      lie(p, 1);
      ring(p, 1, a);
      p.breathe(u, 2);
      p.blink(1);
      // it runs in its dream
      const d = hold(t, 2.6, 2.7, 3.5, 3.7);
      p.shift('FL', { up: 0.03 * d * Math.max(0, wave(t * 5)) });
      p.ears({ back: 10 * hold(t, 3, 3.05, 3.1, 3.25) }, 'R');
      p.jaw(3 * d * Math.max(0, wave(t * 5)));
    }),
  };
}

// ---- what it wears: everything is measured on the body, so that it fits a pug and a mountain dog ----
const UP = new Vector3(0, 1, 0);
/** A flat strap laid on the skin along a way (`limbs`: over the shoulders too); its points on top, with the way out. */
function lash(k: Kit, channel: string, way: (V3 | Vector3)[], o: { wide: number; thick: number; off?: number; limbs?: boolean; skin?: Skin; n?: number }): RingPoint[] {
  const c = curve(way.map(v3)), n = o.n ?? 16, on = Array.from({ length: n + 1 }, (_, i) => k.flesh.onto(c(i / n), !o.limbs)), prof: [number, number][] = [[-1, -0.5], [-1, 0.75], [-0.8, 1], [0.8, 1], [1, 0.75], [1, -0.5]], P = new Float32Array(prof.length * (n + 1) * 3), H = new Float32Array(P.length), off = o.off ?? 0.002;
  const skins = on.map((q) => o.skin ?? (o.limbs ? k.skinAt(q.p) : k.trunkAt(q.p)));
  on.forEach((q, j) => {
    const side = on[Math.min(n, j + 1)].p.clone().sub(on[Math.max(0, j - 1)].p).cross(q.n).normalize();
    prof.forEach(([a, b], i) => { const p = q.p.clone().addScaledVector(side, (a * o.wide) / 2).addScaledVector(q.n, off + b * o.thick), m = (i * (n + 1) + j) * 3; P.set([p.x, p.y, p.z], m); H.set([q.n.x, q.n.y, q.n.z], m); });
  });
  addGrid(k.sink(channel), prof.length, n + 1, P, (_i, j) => skins[j], { hint: H });
  return on.map((q) => ({ p: q.p.clone().addScaledVector(q.n, off + o.thick), n: q.n }));
}
/** A cushion, a pouch, a box with round edges; `square` 0 is a ball. */
const pad = (k: Kit, channel: string, at: Vector3, r: V3, skin: Skin | ((p: Vector3) => Skin), o: { square?: number; turn?: V3; warp?: (p: Vector3) => void } = {}): void => {
  const e = 1 - (o.square ?? 0.6);
  k.bead(channel, at, r, skin, { rows: 10, cols: 16, turn: o.turn, warp: (p) => { for (const a of ['x', 'y', 'z'] as const) p[a] = Math.sign(p[a]) * Math.pow(Math.abs(p[a]), e); const m = Math.max(1, Math.hypot(p.x, p.y, p.z) / 1.35); p.divideScalar(m); o.warp?.(p); } });
};
/** A patch laid over a cloth (`Kit.cover`), from row to row and from column to column of it, 0 to 1. */
function patch(k: Kit, channel: string, cloth: Vector3[][], rows: [number, number], cols: [number, number], lift: number): void {
  const R = cloth.length - 1, C = cloth[0].length - 1, nr = Math.max(2, Math.round((rows[1] - rows[0]) * R)), nc = Math.max(2, Math.round((cols[1] - cols[0]) * C)), at = (i: number, j: number): Vector3 => {
    const a = clamp(i, 0, R), b = clamp(j, 0, C), i0 = Math.min(R - 1, Math.floor(a)), j0 = Math.min(C - 1, Math.floor(b)), u = a - i0, v = b - j0;
    return cloth[i0][j0].clone().lerp(cloth[i0][j0 + 1], v).lerp(cloth[i0 + 1][j0].clone().lerp(cloth[i0 + 1][j0 + 1], v), u);
  };
  const P = new Float32Array((nr + 1) * (nc + 1) * 3), H = new Float32Array(P.length), skins: Skin[] = [];
  for (let i = 0; i <= nr; i++) for (let j = 0; j <= nc; j++) {
    const a = lerp(rows[0], rows[1], i / nr) * R, b = lerp(cols[0], cols[1], j / nc) * C, p = at(a, b), n = at(a, b + 0.5).sub(at(a, b - 0.5)).cross(at(a + 0.5, b).sub(at(a - 0.5, b))).normalize(), m = (i * (nc + 1) + j) * 3;
    // (out of the back is up, and off a side to that side)
    if (n.dot(new Vector3(Math.sign(p.x) * 0.7, 0.7, 0)) < 0) n.negate();
    p.addScaledVector(n, lift);
    P.set([p.x, p.y, p.z], m);
    H.set([n.x, n.y, n.z], m);
    skins.push(k.trunkAt(p));
  }
  addGrid(k.sink(channel), nr + 1, nc + 1, P, (i, j) => skins[i * (nc + 1) + j], { hint: H });
}
/** The root of the neck, as a yoke goes round it: over the withers and under the breast. */
const yoke = (k: Kit): { at: V3; way: V3 } => { const n = k.j('Neck1'); return { at: [0, n[1] - 0.05, n[2] - 0.05], way: [0, 0.5, 1] }; };
/** A grip that stands up on the back, from one point of it to another. */
const grip = (k: Kit, channel: string, a: RingPoint, b: RingPoint, high: number, thick: number): void => k.cord(channel, [a.p.clone().addScaledVector(a.n, -thick), a.p.clone().lerp(b.p, 0.2).addScaledVector(UP, high * 0.85), a.p.clone().lerp(b.p, 0.5).addScaledVector(UP, high), a.p.clone().lerp(b.p, 0.8).addScaledVector(UP, high * 0.85), b.p.clone().addScaledVector(b.n, -thick)], [thick * 0.6, thick * 1.5], k.trunkAt(a.p.clone().lerp(b.p, 0.5)), { up: new Vector3(0, 0, 1) });
/** A bow: two loops, the knot, two ends. `x` is the way its loops lie. */
function bow(k: Kit, channel: string, at: Vector3, n: Vector3, x: Vector3, size: number, skin: Skin): void {
  const y = new Vector3().crossVectors(n, x).normalize(), m = new Matrix4();
  for (const s of [1, -1]) {
    m.makeBasis(x.clone().multiplyScalar(s), y.clone().multiplyScalar(s), n);
    const place = (p: Vector3) => p.applyMatrix4(m).add(at);
    // each loop is a band that goes out, round and back to the knot
    sweep(k.sink(channel), [[0, 0], [0.35, 0.3], [0.85, 0.42], [1.05, 0.15], [0.85, -0.12], [0.4, -0.1], [0, 0]].map(([a, b]) => place(new Vector3(a * size, 0, (b + 0.16) * size * 0.9))), (f) => [size * 0.05, size * (0.16 + 0.3 * Math.sin(Math.PI * f))], skin, { cols: 8, caps: true, up: n });
    k.lock(at, x.clone().multiplyScalar(s * 0.55).addScaledVector(y, 1), { len: size * 1.25, wide: size * 0.24, thick: 0.18, belly: 0.75, droop: 0, flat: x, skin, sink: channel });
  }
  k.bead(channel, at.clone().addScaledVector(n, size * 0.14), [size * 0.2, size * 0.22, size * 0.2], skin);
}
/** A flower with its heart, facing `n`. */
function flower(k: Kit, petal: string, heart: string, at: Vector3, n: Vector3, size: number, skin: Skin, petals = 6): void {
  const x = new Vector3().crossVectors(Math.abs(n.y) > 0.9 ? new Vector3(0, 0, 1) : UP, n).normalize(), y = new Vector3().crossVectors(n, x);
  for (let i = 0; i < petals; i++) { const a = (i / petals) * Math.PI * 2, d = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)); k.lock(at, d.clone().addScaledVector(n, 0.45), { len: size, wide: size * 0.38, thick: 0.3, belly: 0.62, droop: 0, flat: new Vector3().crossVectors(n, d), points: 4, skin, sink: petal }); }
  k.bead(heart, at.clone().addScaledVector(n, size * 0.22), size * 0.3, skin, { rows: 5, cols: 8 });
}

function wardrobe(): WearDef[] {
  const strap = { kind: 'leather', color: '#6b4128' } as const, metal = { kind: 'metal', color: '#c4bba4' } as const;
  /** A strap round the neck with its buckle at the side; gives back its points, the lowest one, and how thick it is. */
  const collar = (k: Kit, wide: number, channel = 'strap') => {
    const a = k.need('neck'), w = a.r * wide, t = a.r * 0.09, ring = k.strap(channel, a.at, a.ahead, { wide: w, thick: t, skin: k.skinAt }), low = ring[Math.round(ring.length / 2)], side = ring[Math.round(ring.length * 0.3)];
    buckle(k, 'metal', side, Math.min(w, a.r * 0.4) * 0.95, new Vector3().crossVectors(a.ahead, side.n));
    return { a, ring, low, t, w };
  };
  /** The two straps that hold a thing on the back: behind the forelegs, with a buckle on each side. */
  const girth = (k: Kit, channel: string, wide: number, off: number, back = 0): RingPoint[] => {
    const g = k.need('girth'), ring = k.strap(channel, g.at.clone().add(new Vector3(0, 0, -back)), [0, 0, 1], { wide: g.r * wide, thick: g.r * 0.05, off }), n = ring.length;
    for (const f of [0.32, 0.68]) { const b = ring[Math.round(n * f)]; buckle(k, 'metal', b, g.r * wide * 1.05, new Vector3(0, 1, 0), k.trunkAt(b.p)); }
    return ring;
  };
  return [
    {
      id: 'dog-harness', label: 'Harness', about: 'A padded harness with a grip on the back and a ring to clip a lead to.', slot: 'body',
      channels: { strap: { kind: 'cloth', color: '#c2452d' }, pad: { kind: 'felt', color: '#33363d' }, metal },
      build(k) {
        const g = k.need('girth'), r = g.r, y = yoke(k), round = k.strap('strap', y.at, y.way, { wide: r * 0.34, thick: r * 0.07, limbs: true, off: r * 0.05 }), belly = girth(k, 'strap', 0.32, r * 0.05), n = round.length, top = round[0], low = round[Math.round(n / 2)], b0 = belly[0], b1 = belly[Math.round(belly.length / 2)];
        k.strap('pad', y.at, y.way, { wide: r * 0.5, thick: r * 0.05, limbs: true });
        k.strap('pad', g.at, [0, 0, 1], { wide: r * 0.48, thick: r * 0.05 });
        // a plate along the back with the grip on it, the ring before it where the lead is clipped, and a strap under the breast
        const z1 = top.p.z, z0 = Math.min(b0.p.z - r * 0.35, z1 - r * 1.1), on = (f: number, off: number): RingPoint => { const q = k.flesh.hit([0, g.at.y, lerp(z0, z1, f)], [0, 1, 0], 1, true) ?? b0.p; return { p: q.clone().addScaledVector(UP, off), n: UP }; }, way = (off: number, from = 0, to = 1) => [0, 0.33, 0.67, 1].map((f) => on(lerp(from, to, f), off).p);
        lash(k, 'pad', way(0), { wide: r * 0.62, thick: r * 0.06, off: r * 0.05 });
        lash(k, 'strap', way(0, 0.04, 0.96), { wide: r * 0.3, thick: r * 0.06, off: r * 0.1 });
        lash(k, 'strap', [low.p, low.p.clone().lerp(b1.p, 0.5), b1.p], { wide: r * 0.32, thick: r * 0.07, off: r * 0.03 });
        const h = r * 0.16;
        grip(k, 'strap', on(0.08, h), on(0.7, h), r * 0.4, r * 0.075);
        for (const f of [0.08, 0.7]) pad(k, 'pad', on(f, h).p, [r * 0.19, r * 0.05, r * 0.1], k.trunkAt(on(f, 0).p), { square: 0.7 });
        const ringAt = on(0.86, h).p, s = k.trunkAt(ringAt), R = r * 0.17;
        sweep(k.sink('metal'), Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2; return ringAt.clone().add(new Vector3(Math.cos(a) * R, Math.sin(a) * R * 0.45 + R * 0.4, Math.sin(a) * R * 0.85)); }), r * 0.032, s, { closed: true, cols: 6 });
      },
    },
    {
      id: 'dog-sweater', label: 'Pullover', about: 'Knitted at home, with a rolled collar, short sleeves and two stripes.', slot: 'body',
      channels: { wool: { kind: 'knit', color: '#3f6f7d' }, trim: { kind: 'knit', color: '#e4d6b4' } },
      build(k) {
        // rings from the loin to the neck: over the shoulders at the top, and on the trunk alone below, where the sleeves come out
        const line = [...backLine(k, 0.27, 0.98, 6), ...[1, 2].map((i) => { const [x, y, z] = k.j(`Neck${i}`); return [x, y - 0.045 + 0.022 * i, z - 0.045 + 0.02 * i] as V3; })], c = curve(line.map(v3)), rows = 36, n = 32, lean = Math.atan2(c(1).y - c(0.85).y, c(1).z - c(0.85).z), cut = lerp(k.j('LeftForearm')[1], k.j('LeftUpperArm')[1], 0.15), t = k.need('girth').r * 0.07, rings: Vector3[][] = [], nor: Vector3[][] = [], skins: Skin[][] = [];
        for (let i = 0; i <= rows; i++) {
          // (before the shoulders they fan out from level to the lean of the neck, close to each other so that no breast shows between two)
          const f = 1 - Math.pow(1 - i / rows, 1.5), a = lean * smoothstep(0.45, 1, f), z = new Vector3(0, Math.sin(a), Math.cos(a)), p = c(f), own = k.ring(p, z, n, 0), q = own.map((e, j) => {
            // the shoulder goes under the wool too, as far down as the sleeve begins: from outside inwards, for there may be a hollow between it and the ribs
            const way = e.p.clone().sub(p).normalize(), least = e.p.distanceTo(p), most = Math.min(least + 0.12, way.y < 0 ? (p.y - cut) / -way.y : 9), at = (l: number) => k.flesh.at(p.x + way.x * l, p.y + way.y * l, p.z + way.z * l), step = 0.008;
            let d = least;
            if (i > 8) for (let l = most, was = at(l); l > least; l -= step) { const now = at(l - step); if (now < 0) { d = Math.max(least, Math.min(most, l - step + (step * -now) / Math.max(1e-6, was - now))); break; } was = now; }
            const w = i < 9 ? 1 : 1 - smoothstep(cut - 0.02, cut + 0.07, p.y + way.y * d);
            return { d, way, w };
          });
          const hang = ({ shaggy: 0.026, long: 0.012, wire: 0.006 }[k.opt('coat')] ?? 0) * k.b('fur'), d = q.map((_, j) => hang * smoothstep(70, 130, Math.abs((((j / n) * 360 + 180) % 360) - 180)) + Math.max(q[j].d, 0.25 * q[(j + 1) % n].d + 0.5 * q[j].d + 0.25 * q[(j + n - 1) % n].d));
          rings.push(q.map((e, j) => p.clone().addScaledVector(e.way, d[j] + t)));
          nor.push(q.map((e) => e.way));
          // (over the shoulder it goes with the shoulder, below that with the ribs)
          skins.push(rings[i].map((e, j) => { const a = k.skinAt(e), b = k.trunkAt(e); return a.map((x, m) => lerp(x, b[m], q[j].w)); }));
        }
        const part = (channel: string, a: number, b: number, lift: number) => {
          const R = b - a + 1, P = new Float32Array(R * n * 3), H = new Float32Array(P.length);
          for (let i = 0; i < R; i++) for (let j = 0; j < n; j++) { const e = rings[a + i][j].clone().addScaledVector(nor[a + i][j], lift * (i === 0 || i === R - 1 ? 0 : 1)); P.set([e.x, e.y, e.z], (i * n + j) * 3); H.set([nor[a + i][j].x, nor[a + i][j].y, nor[a + i][j].z], (i * n + j) * 3); }
          addGrid(k.sink(channel), R, n, P, (i, j) => skins[a + i][j], { closed: true, hint: H });
        };
        part('trim', 0, 3, t * 0.8);
        part('wool', 3, 6, 0);
        part('trim', 6, 8, t * 0.25);
        part('wool', 8, 9, 0);
        part('trim', 9, 11, t * 0.25);
        part('wool', 11, rows - 3, 0);
        part('trim', rows - 3, rows, t * 0.8);
        // the edges are rolled over
        for (const [i, w] of [[0, 0.8], [rows, 1.9]] as const) sweep(k.sink('trim'), rings[i].map((e, j) => e.clone().addScaledVector(nor[i][j], t * (i ? 0.7 : 0))), t * w, (_p, f) => skins[i][Math.round(f * n) % n], { closed: true, cols: 8 });
        k.sides((s, side) => {
          const [sh, el, wr] = ['UpperArm', 'Forearm', 'Hand'].map((b) => v3(k.j(side + b))), end = el.clone().lerp(wr, 0.38), w = k.b('bulk'), thin = 0.45 + 0.55 * w, way = curve([sh.clone().add(new Vector3(0, -0.005, -0.045)), el.clone().add(new Vector3(0, 0.012, 0)), end]), pts = Array.from({ length: 9 }, (_, i) => way(i / 8));
          // as wide as the leg is there, measured from its middle
          const ahead = new Vector3(0, 0, 1), far = (p: Vector3, d: V3, least: number, most: number): number => clamp((k.flesh.hit(p, d, 0.3) ?? p).distanceTo(p), least, most) + t * 0.9;
          const girths = pts.map((p, i): [number, number] => { const f = smoothstep(0, 0.9, i / 8), a = lerp(0.064, 0.0365 * thin, f), b = lerp(0.047 * w, 0.0335 * thin, f); return [Math.max(far(p, [0, 0, 1], a * 0.8, a * (i < 5 ? 2 : 1.35)), far(p, [0, 0, -1], a * 0.8, a * 1.35)), far(p, [s, 0, 0], b * 0.8, b * (i < 5 ? 2.4 : 1.5))]; }), r = (f: number): [number, number] => girths[Math.round(f * 8)];
          sweep(k.sink('wool'), pts, r, (p) => k.skinAt(p), { cols: 16, up: ahead });
          const [a, b] = r(1);
          sweep(k.sink('trim'), [end.clone().lerp(el, 0.18), end, end.clone().lerp(el, -0.12)], () => [a * 1.09, b * 1.09], k.skinAt(end), { cols: 16, caps: true, up: ahead });
        });
      },
    },
    {
      id: 'dog-raincoat', label: 'Raincoat', about: 'Yellow and waterproof, with the hood folded back and a band that shines.', slot: 'body',
      channels: { shell: { kind: 'rubber', color: '#e2b32c' }, trim: { kind: 'rubber', color: '#3d5a66' }, shine: { kind: 'plastic', color: '#dfe5e6' }, metal },
      build(k) {
        const g = k.need('girth'), r = g.r, t = r * 0.06, y = yoke(k), line = [...backLine(k, 0.13, 0.96, 6), [0, y.at[1] + 0.012, y.at[2] - 0.01] as V3], cloth = k.cover('shell', line, { reach: (f) => r * (lerp(0.8, 1.75, smoothstep(0, 0.4, f)) + 0.35 * smoothstep(0.5, 1, f)), off: t * 0.6, thick: t, hem: 'trim', rows: 20 });
        patch(k, 'shine', cloth, [0.3, 0.38], [0.04, 0.96], t * 0.35);
        // the hood lies on the withers, its opening a dark roll
        const collar2 = k.strap('shell', y.at, y.way, { wide: r * 0.5, thick: t * 1.2, off: t * 1.4, limbs: true }), top = collar2[0], s = k.skinAt(top.p);
        k.strap('trim', v3(y.at).addScaledVector(v3(y.way).normalize(), r * 0.24), y.way, { wide: r * 0.1, thick: t * 1.7, off: t * 1.4, limbs: true, round: true });
        pad(k, 'shell', top.p.clone().add(new Vector3(0, r * 0.08, -r * 0.18)), [r * 0.62, r * 0.17, r * 0.4], s, { square: 0.25, turn: [14, 0, 0], warp: (p) => { p.y -= 0.9 * p.x * p.x; } });
        k.cord('trim', [-1, -0.5, 0, 0.5, 1].map((x) => top.p.clone().add(new Vector3(x * r * 0.56, r * (0.2 - 0.3 * x * x), r * (0.06 + 0.05 * x * x)))), r * 0.05, s);
        const n = collar2.length, belt = k.strap('trim', g.at, [0, 0, 1], { wide: r * 0.24, thick: t, off: t * 0.5, arc: [88, 272] });
        for (const f of [0.14, 0.86]) { const b = belt[Math.round((belt.length - 1) * f)]; buckle(k, 'metal', b, r * 0.26, new Vector3(0, 1, 0), k.trunkAt(b.p)); }
        for (const d of [-1, 1]) { const q = collar2[Math.round(n / 2) + d]; k.bead('metal', q.p, [r * 0.055, r * 0.055, r * 0.055], k.skinAt(q.p), { rows: 5, cols: 8 }); }
      },
    },
    {
      id: 'dog-rescue', label: 'Rescue vest', about: 'Bright orange, with shining bands, two pouches, a grip and a lamp.', slot: 'body',
      channels: { shell: { kind: 'cloth', color: '#e0632a' }, trim: { kind: 'cloth', color: '#2f3a44' }, shine: { kind: 'plastic', color: '#e8ecd8' }, lamp: { kind: 'glow', color: '#ffdf6b' }, metal },
      build(k) {
        const g = k.need('girth'), r = g.r, t = r * 0.07, y = yoke(k), cloth = k.cover('shell', backLine(k, 0.2, 1.0, 7), { reach: r * 1.75, off: t * 0.5, thick: t, hem: 'trim', rows: 18 });
        for (const a of [0.12, 0.8]) patch(k, 'shine', cloth, [a, a + 0.09], [0.03, 0.97], t * 0.3);
        const round = k.strap('trim', y.at, y.way, { wide: r * 0.3, thick: t, off: t * 0.4, limbs: true }), low = round[Math.round(round.length / 2)], belt = k.strap('trim', g.at, [0, 0, 1], { wide: r * 0.3, thick: t, off: t * 0.4, arc: [70, 290] }), under = belt[Math.round(belt.length / 2)];
        lash(k, 'trim', [low.p, low.p.clone().lerp(under.p, 0.5), under.p], { wide: r * 0.3, thick: t, off: t * 0.3 });
        for (const f of [0.18, 0.82]) { const b = belt[Math.round((belt.length - 1) * f)]; buckle(k, 'metal', b, r * 0.32, new Vector3(0, 1, 0), k.trunkAt(b.p)); }
        const R = cloth.length - 1, C = cloth[0].length - 1, mid = (a: number, b: number) => cloth[Math.round(a * R)][Math.round(b * C)];
        grip(k, 'trim', { p: mid(0.38, 0.5), n: UP }, { p: mid(0.72, 0.5), n: UP }, r * 0.34, t);
        for (const [s, c] of [[1, 0.17], [-1, 0.83]] as const) {
          const q = mid(0.5, c), skin = k.trunkAt(q), at = q.clone().add(new Vector3(s * r * 0.12, 0, 0));
          pad(k, 'trim', at, [r * 0.17, r * 0.34, r * 0.42], skin, { square: 0.7 });
          pad(k, 'shell', at.clone().add(new Vector3(s * r * 0.035, r * 0.17, 0)), [r * 0.18, r * 0.2, r * 0.45], skin, { square: 0.7 });
          k.bead('metal', at.clone().add(new Vector3(s * r * 0.21, r * 0.05, 0)), r * 0.05, skin, { rows: 5, cols: 8 });
        }
        const back = mid(0.24, 0.5), sk = k.trunkAt(back);
        pad(k, 'trim', back.clone().addScaledVector(UP, r * 0.04), [r * 0.16, r * 0.07, r * 0.16], sk);
        k.bead('lamp', back.clone().addScaledVector(UP, r * 0.13), [r * 0.11, r * 0.1, r * 0.11], sk);
      },
    },
    {
      id: 'dog-bags', label: 'Saddlebags', about: 'Two packs, a rolled blanket and a tin mug: it carries its own things.', slot: 'back',
      channels: { bag: { kind: 'cloth', color: '#7a7447' }, flap: { kind: 'cloth', color: '#5f5a37' }, strap, roll: { kind: 'stripe', color: '#b0563a' }, metal },
      build(k) {
        const g = k.need('girth'), r = g.r, t = r * 0.06, z = g.at.z - r * 0.55;
        girth(k, 'strap', 0.22, t * 0.6, r * 0.15);
        k.strap('strap', [0, g.at.y, z - r * 0.35], [0, 0, 1], { wide: r * 0.2, thick: t, off: t * 0.6, arc: [-95, 95] });
        k.sides((s) => {
          const p = k.flesh.hit([0, g.at.y + r * 0.1, z], [s, 0, 0], 1, true) ?? new Vector3(s * r, g.at.y, z), skin = k.trunkAt(p), at = p.clone().add(new Vector3(s * r * 0.22, -r * 0.1, 0));
          pad(k, 'bag', at, [r * 0.3, r * 0.56, r * 0.62], skin, { square: 0.65, warp: (q) => { q.x *= 1 - 0.18 * q.y; } });
          pad(k, 'flap', at.clone().add(new Vector3(s * r * 0.02, r * 0.3, 0)), [r * 0.33, r * 0.32, r * 0.66], skin, { square: 0.65 });
          pad(k, 'bag', at.clone().add(new Vector3(s * r * 0.24, -r * 0.24, 0)), [r * 0.14, r * 0.24, r * 0.36], skin, { square: 0.65 });
          for (const d of [-0.3, 0.3]) {
            const x = at.x + s * r * 0.345;
            k.cord('strap', [new Vector3(at.x + s * r * 0.2, at.y + r * 0.64, z + d * r), new Vector3(x, at.y + r * 0.42, z + d * r), new Vector3(x + s * r * 0.03, at.y + r * 0.08, z + d * r), new Vector3(x + s * r * 0.03, at.y - r * 0.12, z + d * r)], [t * 0.45, r * 0.06], skin, { up: new Vector3(s, 0, 0) });
            buckle(k, 'metal', { p: new Vector3(x + s * r * 0.05, at.y + r * 0.06, z + d * r), n: new Vector3(s, 0, 0) }, r * 0.14, UP, skin);
          }
        });
        // the roll across the back, tied with two thongs, and the mug on it
        const top = k.flesh.hit([0, g.at.y, z], UP, 1, true) ?? new Vector3(0, g.at.y + r, z), at = top.clone().addScaledVector(UP, r * 0.24), skin = k.trunkAt(top), turn = new Matrix4().makeRotationZ(Math.PI / 2).setPosition(at);
        lathe(k.sink('roll'), [[0.001, -0.82], [0.12, -0.83], [0.13, -0.79], [0.2, -0.82], [0.245, -0.8], [0.26, -0.7], [0.26, 0.7], [0.245, 0.8], [0.2, 0.82], [0.13, 0.79], [0.12, 0.83], [0.001, 0.82]].map(([a, b]) => [a * r, b * r] as [number, number]), turn, skin, { cols: 14 });
        for (const x of [-0.42, 0.42]) sweep(k.sink('strap'), Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return at.clone().add(new Vector3(x * r, Math.cos(a) * r * 0.27, Math.sin(a) * r * 0.27)); }), () => [t * 0.5, r * 0.06], skin, { closed: true, cols: 6, up: new Vector3(1, 0, 0) });
        const mug = at.clone().add(new Vector3(r * 0.92, -r * 0.16, r * 0.02)), up = new Matrix4().makeTranslation(mug.x, mug.y, mug.z);
        lathe(k.sink('metal'), [[0.001, -0.14], [0.13, -0.14], [0.14, -0.1], [0.14, 0.14], [0.155, 0.15], [0.13, 0.14], [0.125, -0.08], [0.001, -0.08]].map(([a, b]) => [a * r, b * r] as [number, number]), up, skin, { cols: 12 });
      },
    },
    {
      id: 'dog-boots', label: 'Boots', about: 'Four rubber boots with thick soles, against salt and thorns.', slot: 'feet',
      channels: { boot: { kind: 'rubber', color: '#c9402f' }, sole: { kind: 'rubber', color: '#2d2b2e' }, strap: { kind: 'cloth', color: '#3b3f48' } },
      build(k) {
        k.sides((s, side) => {
          for (const [toe, up] of [['Paw', 'Hand'], ['Toe', 'Foot']]) {
            const at = v3(k.j(side + toe)), leg = v3(k.j(side + up)), foot = k.on(side + toe), far = (d: V3, y = at.y): number => (k.flesh.hit([at.x, y, at.z], d, 0.3) ?? at).distanceTo(new Vector3(at.x, y, at.z)), wide = Math.max(far([s, 0, 0]), far([-s, 0, 0])) + 0.009, front = far([0, 0, 1]) + 0.02, back = far([0, 0, -1]) + 0.008, mid = new Vector3(at.x, 0, at.z + (front - back) / 2), long = (front + back) / 2;
            // the foot of it is flat below and round before; the shaft goes up the leg, which bends in it
            k.bead('boot', [mid.x, 0.034, mid.z], [wide, 0.036, long], foot, { rows: 12, cols: 18, warp: (p) => { p.y = p.y < -0.6 ? -0.6 : p.y; const e = 1 + 0.12 * (1 - p.y * p.y); p.x *= e; p.z *= 1 + 0.05 * (1 - p.y * p.y); if (p.z > 0) p.y *= 1 - 0.18 * p.z; } });
            k.bead('sole', [mid.x, 0.0095, mid.z], [wide * 1.14, 0.0115, long * 1.07], foot, { rows: 8, cols: 18, warp: (p) => { p.y = Math.sign(p.y) * Math.pow(Math.abs(p.y), 0.4); } });
            const high = Math.min(0.062, (leg.y - at.y) * 0.62), top = at.clone().lerp(leg, high / Math.max(0.01, leg.y - at.y)), r = (k.flesh.hit(top, [s, 0, 0], 0.2) ?? top).distanceTo(top) + 0.009, skin = k.chain([side + up, side + toe]);
            const way = [new Vector3(at.x, 0.03, at.z - 0.004), at.clone().lerp(top, 0.55), top];
            sweep(k.sink('boot'), way, (f) => lerp(wide * 0.86, r, smoothstep(0, 0.7, f)), (p) => skin(p), { cols: 14, up: new Vector3(0, 0, 1) });
            const along = top.clone().sub(at).normalize(), ring = (c: Vector3, R: number, w: number, channel: string) => sweep(k.sink(channel), Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2, x = new Vector3(1, 0, 0), z = new Vector3().crossVectors(x, along); return c.clone().addScaledVector(x, Math.cos(a) * R).addScaledVector(z, Math.sin(a) * R); }), w, skin(c), { closed: true, cols: 6 });
            ring(top, r, 0.0055, 'boot');
            const tie = at.clone().lerp(top, 0.62);
            ring(tie, r + 0.003, 0.0062, 'strap');
            pad(k, 'strap', tie.clone().add(new Vector3(s * (r + 0.006), 0, 0.006)), [0.005, 0.0105, 0.014], skin(tie), { square: 0.7 });
          }
        });
      },
    },
    {
      id: 'dog-cone', label: 'Cone', about: 'The collar nobody asked for, so that it leaves the bandage alone.', slot: 'neck',
      channels: { cone: { kind: 'glass', color: '#dfeaee', opacity: 0.32 }, trim: { kind: 'plastic', color: '#5b93b4' }, tie: { kind: 'cloth', color: '#efe9da' } },
      build(k) {
        const a = k.need('neck'), nose = k.need('nose').at, eye = v3(k.j('LeftEye')).setX(0), way = eye.clone().lerp(nose, 0.35).sub(a.at).normalize(), high = nose.clone().sub(a.at).dot(way) * 0.82, r0 = a.r * 1.1, r1 = r0 + high * 0.6, x = new Vector3(1, 0, 0), z = new Vector3().crossVectors(x, way), m = new Matrix4().makeBasis(x, way, z).setPosition(a.at), neck = k.skinAt(a.at), head = k.on('Head');
        // it goes with the head, and is held at the neck
        const skin = (p: Vector3): Skin => { const f = smoothstep(0, 0.35, p.clone().sub(a.at).dot(way) / high); return neck.map((v, i) => lerp(v, head[i], f)); };
        lathe(k.sink('cone'), Array.from({ length: 7 }, (_, i) => [lerp(r0, r1, i / 6), (high * i) / 6] as [number, number]), m, skin, { cols: 28 });
        const hoop = (y: number, r: number, w: number, channel: string) => sweep(k.sink(channel), Array.from({ length: 32 }, (_, i) => { const q = (i / 32) * Math.PI * 2; return new Vector3(Math.cos(q) * r, y, Math.sin(q) * r).applyMatrix4(m); }), w, (p) => skin(p), { closed: true, cols: 8 });
        hoop(high, r1, a.r * 0.07, 'trim');
        hoop(0, r0, a.r * 0.1, 'tie');
        // where its two ends lap over, with three snaps
        for (const f of [0.25, 0.52, 0.8]) { const r = lerp(r0, r1, f), p = new Vector3(Math.cos(0.6) * r, high * f, Math.sin(0.6) * r).applyMatrix4(m); k.bead('trim', p, a.r * 0.08, skin(p), { rows: 5, cols: 8 }); }
        for (const s of [1, -1]) { const p = new Vector3(s * r0 * 0.2, 0, -r0 * 1.05).applyMatrix4(m); k.lock(p, [s * 0.8, -0.3, -0.5], { len: a.r * 0.6, wide: a.r * 0.1, thick: 0.25, droop: 0.4, skin: neck, sink: 'tie', belly: 0.6 }); }
      },
    },
    {
      id: 'dog-barrel', label: 'Barrel', about: 'A small oak barrel on a broad collar, for whoever is found in the snow.', slot: 'neck',
      channels: { strap, wood: { kind: 'leather', color: '#a9713c' }, metal },
      build(k) {
        const { a, low, t } = collar(k, 0.42), R = a.r * 0.44, L = a.r * 0.62, skin = k.skinAt(low.p), at = low.p.clone().addScaledVector(low.n, R * 0.72).add(new Vector3(0, -R * 0.95, 0)), m = new Matrix4().makeRotationZ(Math.PI / 2).setPosition(at);
        lathe(k.sink('wood'), [[0.001, -0.9], [0.62, -0.9], [0.68, -0.98], [0.8, -1], [0.84, -0.9], [0.93, -0.5], [1, 0], [0.93, 0.5], [0.84, 0.9], [0.8, 1], [0.68, 0.98], [0.62, 0.9], [0.001, 0.9]].map(([r, y]) => [r * R, y * L] as [number, number]), m, skin, { cols: 18 });
        for (const y of [-0.72, -0.4, 0.4, 0.72]) { const r = R * (1 - 0.2 * y * y) * 1.015; lathe(k.sink('metal'), [[r * 0.97, y * L - R * 0.09], [r * 1.05, y * L - R * 0.08], [r * 1.05, y * L + R * 0.08], [r * 0.97, y * L + R * 0.09]], m, skin, { cols: 18 }); }
        k.bead('wood', at.clone().add(new Vector3(0, R * 0.1, R * 1.02)), [R * 0.17, R * 0.17, R * 0.14], skin);
        for (const s of [-0.55, 0.55]) k.cord('strap', [low.p.clone().add(new Vector3(s * L, a.r * 0.06, -t)), low.p.clone().addScaledVector(low.n, t * 0.8).add(new Vector3(s * L, -a.r * 0.06, 0)), at.clone().add(new Vector3(s * L, R * 0.95, -R * 0.2))], [t * 0.4, a.r * 0.09], skin, { up: new Vector3(0, 0, 1) });
      },
    },
    {
      id: 'dog-spikes', label: 'Studded collar', about: 'Broad black leather with a row of spikes, for a dog that would not hurt a fly.', slot: 'neck',
      channels: { strap: { kind: 'leather', color: '#2b2626' }, metal },
      build(k) {
        const { a, ring, w } = collar(k, 0.56), n = ring.length;
        ring.forEach((q, i) => {
          if (Math.abs(i - Math.round(n * 0.3)) < 2) return;
          const s = k.skinAt(q.p);
          if (i % 2) for (const d of [-0.32, 0.32]) k.bead('metal', q.p.clone().addScaledVector(a.ahead, d * w), a.r * 0.045, s, { rows: 4, cols: 7 });
          else k.spike('metal', [q.p.clone().addScaledVector(q.n, -a.r * 0.03), q.p.clone().addScaledVector(q.n, a.r * 0.13), q.p.clone().addScaledVector(q.n, a.r * 0.3)], a.r * 0.085, s, { tip: 0.05, cols: 8, steps: 3 });
        });
      },
    },
    {
      id: 'dog-bowtie', label: 'Bow tie', about: 'For weddings: a bow at the throat, and somewhere the rings.', slot: 'neck',
      channels: { strap: { kind: 'cloth', color: '#f1ebdc' }, bow: { kind: 'stripe', color: '#8d2f4a' }, metal },
      build(k) {
        const { a, low } = collar(k, 0.24), s = k.skinAt(low.p), at = low.p.clone().addScaledVector(low.n, a.r * 0.1);
        for (const x of [1, -1]) k.bead('bow', at.clone().add(new Vector3(x * a.r * 0.44, 0, 0)), [a.r * 0.46, a.r * 0.36, a.r * 0.17], s, { rows: 10, cols: 16, turn: [(Math.atan2(-low.n.y, low.n.z) * 180) / Math.PI, 0, 0], warp: (p) => { const f = clamp((p.x * x + 1) / 2, 0, 1); p.y = Math.sign(p.y) * Math.pow(Math.abs(p.y), 0.7) * (0.35 + 0.75 * f); p.z *= 0.7 + 0.5 * f - 0.4 * Math.exp(-((p.y / 0.25) ** 2)) * f; } });
        k.bead('bow', at.clone().addScaledVector(low.n, a.r * 0.06), [a.r * 0.14, a.r * 0.17, a.r * 0.17], s);
      },
    },
    {
      id: 'dog-flowers', label: 'Flower crown', about: 'Daisies and poppies from the meadow, twined with ivy.', slot: 'head',
      channels: { leaf: { kind: 'cloth', color: '#5b7a3a' }, white: { kind: 'cloth', color: '#f4efe0' }, red: { kind: 'cloth', color: '#d6503c' }, heart: { kind: 'felt', color: '#e8b53a' } },
      build(k) {
        const a = k.need('hat'), s = k.on(a.bone), n = 27, brow = k.j('LeftEye')[1] + 0.036 * k.b('head'), ring = Array.from({ length: n }, (_, i): RingPoint => {
          // a hoop laid down on the crown of the head: it lies where there is a head under it and hangs a little where there is none
          const q = (i / n) * Math.PI * 2, d = new Vector3(Math.sin(q), 0, Math.cos(q)), p = a.at.clone().addScaledVector(a.ahead, -a.r * 0.2).addScaledVector(d, a.r * 0.92), on = k.flesh.hit([p.x, a.at.y + a.r, p.z], [0, -1, 0], a.r * 3);
          return { p: p.setY(Math.max(on ? on.y : -9, brow, a.at.y - a.r * 0.55) + a.r * 0.06), n: d };
        });
        for (const d of [0, Math.PI]) sweep(k.sink('leaf'), ring.map((q, i) => q.p.clone().addScaledVector(UP, a.r * 0.055 * Math.sin(i * 1.4 + d)).addScaledVector(q.n, a.r * 0.045 * Math.cos(i * 1.4 + d))), a.r * 0.055, s, { closed: true, cols: 6 });
        ring.forEach((q, i) => {
          const out = q.n.clone().addScaledVector(UP, 0.55).normalize();
          if (i % 3 === 0) flower(k, i % 2 ? 'red' : 'white', 'heart', q.p.clone().addScaledVector(out, a.r * 0.06), out, a.r * (i % 2 ? 0.27 : 0.24), s, i % 2 ? 5 : 8);
          else k.lock(q.p, ring[(i + 1) % n].p.clone().sub(q.p).normalize().multiplyScalar(i % 3 === 1 ? 1 : -1).addScaledVector(UP, i % 3 === 1 ? 0.7 : -0.5).addScaledVector(q.n, 0.6), { len: a.r * 0.3, wide: a.r * 0.085, thick: 0.25, belly: 0.4, droop: 0.1, skin: s, sink: 'leaf', points: 4 });
        });
      },
    },
    {
      id: 'dog-goggles', label: 'Goggles', about: 'For the sidecar: two round glasses in leather cups on a strap.', slot: 'face',
      channels: { cup: { kind: 'leather', color: '#7a4a2a' }, rim: { kind: 'metal', color: '#c9a24e' }, lens: { kind: 'glass', color: '#e39a3c', opacity: 0.45 }, strap: { kind: 'leather', color: '#3b2a20' } },
      build(k) {
        const { hs } = build(k.traits), R = 0.031 * hs, s = k.on('Head'), out: Vector3[] = [];
        k.sides((g, side) => {
          const e = v3(k.j(side + 'Eye')), d = new Vector3(0.5 * g, 0.06, 1).normalize(), x = new Vector3().crossVectors(d, UP).normalize(), m = new Matrix4().makeBasis(x, d, new Vector3().crossVectors(x, d)).setPosition(e);
          const turned = (channel: string, prof: [number, number][]) => lathe(k.sink(channel), prof.map(([a, b]) => [a * R, b * R] as [number, number]), m, s, { cols: 20 });
          turned('cup', [[1.02, -0.75], [1.2, -0.3], [1.16, 0.25], [1.06, 0.52]]);
          turned('rim', [[1.0, 0.44], [1.13, 0.46], [1.15, 0.58], [1.05, 0.68], [0.94, 0.62], [0.93, 0.5]]);
          turned('lens', [[0.96, 0.54], [0.5, 0.65], [0.001, 0.68]]);
          out.push(e.clone().addScaledVector(d, R * 0.05).add(new Vector3(g * R * 0.85, 0, -R * 0.55)));
        });
        const [l, r] = [v3(k.j('LeftEye')), v3(k.j('RightEye'))].map((e) => e.add(new Vector3(-Math.sign(e.x) * R * 0.75, 0, R * 0.62)));
        k.cord('rim', [l, l.clone().lerp(r, 0.5).add(new Vector3(0, R * 0.16, R * 0.1)), r], R * 0.13, s);
        // the strap goes under the ears and round the back of the skull
        const h = k.local('Head', hs), back = h(0, 0.03, -0.045), at = (g: number): V3[] => [h(g * 0.085, 0.045, 0.045), h(g * 0.085, 0.03, 0.0)];
        lash(k, 'strap', [out[0], ...at(1), back, ...at(-1).reverse(), out[1]], { wide: R * 0.62, thick: R * 0.13, skin: s, n: 26 });
      },
    },
    {
      id: 'dog-ball', label: 'Ball', about: 'A felt ball, well chewed. It is yours if you throw it.', slot: 'face',
      channels: { ball: { kind: 'felt', color: '#c9d24a' }, seam: { kind: 'cloth', color: '#f3f1e2' } },
      build(k) {
        const a = k.need('mouth'), m = build(k.traits), R = 0.034 * m.hs, s = k.on(a.bone), c = new Vector3(0, a.at.y - R * 0.1, k.local('Head', m.hs)(0, 0, m.nose[2])[2] - R * 0.4);
        k.bead('ball', c, R, s, { rows: 14, cols: 20 });
        // the seam runs round it in one closed wave
        sweep(k.sink('seam'), Array.from({ length: 40 }, (_, i) => { const q = (i / 40) * Math.PI * 2, y = 0.62 * Math.sin(2 * q), w = Math.sqrt(1 - y * y); return new Vector3(Math.cos(q) * w, y, Math.sin(q) * w).multiplyScalar(R * 1.004).add(c); }), R * 0.055, s, { closed: true, cols: 6 });
      },
    },
    {
      id: 'dog-stick', label: 'Stick', about: 'The best stick in the wood.', slot: 'face',
      channels: { bark: { kind: 'leather', color: '#6d4c31' }, cut: { kind: 'leather', color: '#d9b987' }, leaf: { kind: 'cloth', color: '#6f8f3e' } },
      build(k) {
        const a = k.need('mouth'), { hs } = build(k.traits), s = k.on(a.bone), L = 0.21 * hs, r = 0.0125 * hs, at = (x: number, y: number, z: number) => a.at.clone().add(new Vector3(x * L, y * L, z * L));
        const line = curve([at(-1, 0.02, -0.1), at(-0.55, -0.05, 0.02), at(-0.1, 0, 0), at(0.4, 0.035, 0.03), at(1.05, -0.04, -0.08)]);
        sweep(k.sink('bark'), Array.from({ length: 19 }, (_, i) => line(i / 18)), (f) => r * (1.12 - 0.35 * f + 0.14 * Math.sin(f * 23) * Math.sin(f * 9)), s, { cols: 9, caps: true });
        for (const [f, w] of [[0, 1.02], [1, 0.72]]) k.bead('cut', line(f), [r * 0.3, r * w, r * w], s, { rows: 6, cols: 10 });
        const fork = line(0.74), tip = fork.clone().add(new Vector3(L * 0.26, L * 0.24, L * 0.06));
        k.spike('bark', [fork, fork.clone().lerp(tip, 0.5).add(new Vector3(0, L * 0.02, 0)), tip], r * 0.62, s, { tip: 0.4 });
        for (const d of [[0.8, 0.8, 0.2], [0.2, 1, -0.3], [1, 0.1, 0.3]] as V3[]) k.lock(tip, d, { len: L * 0.24, wide: L * 0.07, thick: 0.18, belly: 0.45, droop: 0.15, skin: s, sink: 'leaf', points: 5 });
      },
    },
    {
      id: 'dog-tailbow', label: 'Bow on the tail', about: 'A satin ribbon where the wagging is.', slot: 'tail',
      channels: { ribbon: { kind: 'cloth', color: '#c94f7c' } },
      build(k) {
        // a third of the way down, as wide as the tail is there: the least it measures, for the rump may be close by
        const T = k.skel.roles.tail.map((b) => v3(k.j(b))), c0 = curve(T), f = 0.36, way = c0(f + 0.08).sub(c0(f - 0.08)).normalize(), c = c0(f), skin = k.skinAt(c), out = k.ring(c, way, 12, 0, true).map((q) => q.p.distanceTo(c)).sort((a, b) => a - b), r = Math.min(out[4], 0.05) + (furOf(k) ? 0.006 : 0.002), size = Math.max(r * 1.9, 0.05 * k.b('head'));
        // the bow sits on the outside of the bend, or on top
        const n = c.clone().sub(T[0].clone().lerp(T[T.length - 1], 0.5));
        n.setX(0).addScaledVector(way, -n.dot(way)).normalize().add(new Vector3(0, 0.6, -0.4)).addScaledVector(way, -n.dot(way));
        n.addScaledVector(way, -n.dot(way)).normalize();
        const x = new Vector3(1, 0, 0), y = new Vector3().crossVectors(way, x).normalize();
        sweep(k.sink('ribbon'), Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2; return c.clone().addScaledVector(x, Math.cos(a) * r).addScaledVector(y, Math.sin(a) * r); }), () => [size * 0.17, size * 0.06], skin, { closed: true, cols: 8, up: way });
        bow(k, 'ribbon', c.clone().addScaledVector(n, r + size * 0.06), n, x, size, skin);
      },
    },
  ];
}
