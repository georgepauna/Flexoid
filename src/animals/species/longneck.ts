import { Matrix4, Vector3 } from 'three';
import { skinMix } from '../../core/bones';
import type { Skin } from '../../core/bones';
import { sweep } from '../../core/builder';
import { clamp, hash, lerp, smoothstep } from '../../core/math';
import { ball, box } from '../../core/prims';
import { fights } from '../clips/fight';
import { carried, down, QUADRUPED } from '../clips/quadruped';
import { backbone, bloom, boss, chart, clearAway, clearOf, clip, D, drape, EGG_LOOKS, eggBones, eggShell, face, FIELDS, hatching, headFrame, hide, hoop, jawFrame, jingle, lash, lay, legBars, legOf, Line, mix3, MOUTH, muzzleRing, NOD, onHide, OPEN, P, scale, seek, skullFlesh, skullParts, stud, sway, tassel, thorn, tilt, X, Y, Z } from '../dinosaurs';
import type { Field, Head, Skull } from '../dinosaurs';
import { stride } from '../gait';
import type { Gait } from '../gait';
import type { Kit } from '../kit';
import { cells, edge, noise } from '../paint';
import type { RGB, Spot } from '../paint';
import { APose, blinks, hold, keys, ramp, ring, wave } from '../pose';
import { quadruped, Skel, V3, YZ } from '../skel';
import { registerSpecies } from '../types';
import type { AnimalClip, Traits, WearDef } from '../types';
import { backBetween, buckle } from '../wear';

const ID = 'longneck', NECK = 8, TAIL = 11;

// ---- its shape ----------------------------------------------------------------------------------------------------------------------------------
const SKULLS: Record<string, Skull> = {
  // a small soft face with a wide lip
  smooth: { top: [P(-0.012, 0.002, 0.038, 0.037, 0.035), P(0.03, 0.008, 0.047, 0.041, 0.037), P(0.072, 0.0, 0.04, 0.034, 0.03), P(0.115, -0.009, 0.036, 0.027, 0.024), P(0.152, -0.017, 0.038, 0.02, 0.0175), P(0.174, -0.022, 0.03, 0.013, 0.012)], low: [P(0.012, -0.047, 0.037, 0.018, 0.02), P(0.06, -0.047, 0.034, 0.016, 0.018), P(0.115, -0.043, 0.032, 0.013, 0.0155), P(0.15, -0.042, 0.033, 0.011, 0.013), P(0.166, -0.041, 0.025, 0.008, 0.0095)], corner: 0.062, eye: [0.0395, 0.018, 0.062], eyeR: 0.0165, look: [0.9, 0.05, 0.45], nostril: [0.017, 0.006, 0.148], nr: 0.0062, hinge: [-0.028, 0.0], teeth: [0.13, 0.16, 3, 0.0095], brow: 0.42, cheek: 0.7 },
  // the same with a round arch of bone over the nose to call through
  arched: { top: [P(-0.012, 0.002, 0.038, 0.038, 0.035), P(0.03, 0.01, 0.047, 0.047, 0.038), P(0.072, 0.006, 0.041, 0.06, 0.034), P(0.108, -0.006, 0.036, 0.044, 0.026), P(0.142, -0.018, 0.038, 0.02, 0.0175), P(0.164, -0.023, 0.03, 0.013, 0.012)], low: [P(0.012, -0.049, 0.037, 0.018, 0.02), P(0.06, -0.049, 0.034, 0.016, 0.018), P(0.11, -0.044, 0.032, 0.013, 0.0155), P(0.14, -0.043, 0.033, 0.011, 0.013), P(0.156, -0.042, 0.025, 0.008, 0.0095)], corner: 0.06, eye: [0.0395, 0.012, 0.058], eyeR: 0.0165, look: [0.9, 0.05, 0.45], nostril: [0.0165, 0.03, 0.108], nr: 0.0066, hinge: [-0.028, 0.0], teeth: [0.122, 0.15, 3, 0.0095], brow: 0.42, cheek: 0.7 },
};
interface Body extends Head { w: number; L: Line; eyes: number; leg: number; thick: (f: number) => number; tail: (f: number) => number; tall: number }
const bodies = new WeakMap<Skel, Body>();
const B = (p: { skel: Skel }): Body => bodies.get(p.skel)!;

function skeleton(t: Traits): Skel {
  const b = t.body, w = b.bulk, hs = 1.18 * b.head * (1 + 0.15 * t.toon), tr = b.trunk, foot = 0.034, hl = b.legs, fl = b.legs * b.shoulders, up = (y: number, l: number) => foot + (y - foot) * l;
  const hipY = up(0.42, hl), shY = up(0.42, fl), mid = (f: number) => lerp(hipY, shY, f) - 0.42, Q = (y: number, z: number): YZ => [y + mid(clamp((z + 0.17) / 0.33, 0, 1.15)), z * tr];
  // the neck goes up from the shoulders, steepest at the middle, and brings the head in level
  const long = (0.74 / NECK) * b.neck, neck: YZ[] = [Q(0.515, 0.195)];
  for (let i = 0; i < NECK; i++) { const f = i / (NECK - 1), a = b.rise * (26 + 36 * Math.sin(Math.PI * Math.pow(f, 0.75))) * (1 - 0.25 * f), [y, z] = neck[i]; neck.push([y + Math.sin(a * D) * long, z + Math.cos(a * D) * long]); }
  const head = neck.pop()!, th = [Q(0.475, -0.265), 0] as const, tail: YZ[] = Array.from({ length: TAIL + 1 }, (_, i) => { const f = i / TAIL; return [th[0][0] - 0.15 * b.tail * Math.sin(Math.min(1, f * 1.25) * Math.PI * 0.5) * hl + 0.05 * f * f * b.tail, th[0][1] - 0.86 * b.tail * f]; });
  const k0 = SKULLS[t.options.nose], skull: Skull = { ...k0, eyeR: k0.eyeR * 1.1 * b.eyes, brow: k0.brow * (1 - 0.8 * smoothstep(1.05, 1.3, b.eyes)) }, H = headFrame([0, ...head], hs, NOD), J = jawFrame(H, skull.hinge, OPEN), yz = (p: V3): YZ => [p[1], p[2]], fx = 0.045 + 0.07 * w, hx = 0.045 + 0.074 * w, zf = 0.165 * tr, zh = -0.165 * tr;
  const s = quadruped({
    body: Q(0.515, 0), loin: Q(0.517, -0.09), hips: Q(0.495, -0.18), chest: Q(0.503, 0.115), neck, head, jaw: yz(H(0, ...skull.hinge)), tail,
    fore: { x: fx, blade: [up(0.5, fl), zf - 0.02], shoulder: [up(0.4, fl), zf], elbow: [up(0.262, fl), zf - 0.034], wrist: [up(0.112, fl), zf - 0.006], ball: [foot, zf + 0.004] },
    hind: { x: hx, hip: [up(0.42, hl), zh], knee: [up(0.25, hl), zh + 0.03], hock: [up(0.105, hl), zh - 0.022], ball: [foot, zh - 0.002] },
    eye: H(...skull.eye),
  });
  s.bone('Tongue', 'Jaw', J(0, -0.03, 0.06)).bone('Tongue2', 'Tongue', J(0, -0.03, 0.105));
  const whip = b.whip, G = lerp(0.35, 1, w);
  bodies.set(s, { hs, H, J, skull, w, eyes: b.eyes, leg: hl, tall: b.shoulders, L: new Line(s, (n) => (/Neck|Head/.test(n) ? 0.006 : /Tail/.test(n) ? 0 : 0.05 * w)), thick: (f) => lerp(0.102 * G, 0.043 * hs, Math.pow(f, 0.62)) * (1 - 0.06 * Math.sin(Math.PI * f)), tail: (f) => 0.094 * G * Math.pow(1 - f, lerp(1.1, 2.6, smoothstep(0.9, 1.6, whip))) + lerp(0.0115, 0.0045, smoothstep(0.9, 1.6, whip)) });
  if (t.options.egg === 'shell') eggBones(s, { r: 0.33, h: 0.42, rim: 8 });
  MOUTH.set(s, new Vector3(...H(0, -0.03, skull.top[skull.top.length - 1].z)));
  return s;
}

// ---- its flesh --------------------------------------------------------------------------------------------------------------------------------------
function flesh(k: Kit): void {
  const f = k.flesh, b = bodies.get(k.skel)!, { w, H } = b, G = lerp(0.3, 1, w), [, by, bz] = k.j('Body'), [, ly, lz] = k.j('Loin'), [, hy, hz] = k.j('Hips'), [, cy, cz] = k.j('Chest'), lg = 1.12 * lerp(0.62, 1, w);
  f.cell = 0.0128;
  f.tube({ part: 'trunk', bones: ['Hips', 'Loin', 'Body', 'Chest'], k: 0.055, keys: [
    { p: [0, hy - 0.02, hz - 0.075], r: [0.104 * G, 0.088 * G, 0.104 * G] },
    { p: [0, hy - 0.03, hz - 0.005], r: [0.136 * G, 0.108 * G, 0.138 * G] },
    { p: [0, ly - 0.045, lz], r: [0.166 * G, 0.122 * G, 0.166 * G] },
    { p: [0, by - 0.05, bz], r: [0.176 * G, 0.126 * G, 0.18 * G] },
    { p: [0, cy - 0.042, cz - 0.01], r: [0.156 * G, 0.116 * G, 0.164 * G] },
    { p: [0, cy - 0.028, cz + 0.066], r: [0.114 * G, 0.106 * G, 0.132 * G] },
  ] });
  const names = k.skel.roles.neck, nk = names.map((n) => k.j(n)), N = nk.length;
  f.tube({ part: 'neck', bones: ['Chest', ...names, 'Head'], k: 0.05, keys: [
    { p: [0, cy - 0.018, cz + 0.035], r: [0.108 * G, 0.1 * G, 0.12 * G] },
    ...nk.map((p, i) => { const r = b.thick(i / N); return { p: [0, p[1], p[2]] as V3, r: [r * 0.88, r, r * 1.1] as [number, number, number] }; }),
    { p: H(0, 0, 0.004), r: b.thick(1) * 0.98 },
  ] });
  const tail = k.skel.roles.tail, end = k.j(tail[TAIL - 1]), last = k.j(tail[TAIL - 2]);
  f.tube({ part: 'tail', bones: ['Hips', ...tail], k: 0.05, keys: [
    { p: [0, hy - 0.025, hz - 0.045], r: [0.108 * G, 0.092 * G, 0.112 * G] },
    ...tail.map((n, i) => { const r = b.tail((i + 0.25) / TAIL); return { p: k.j(n), r: [r * 0.9, r * 1.02, r * 1.08] as [number, number, number] }; }),
    { p: [0, 2 * end[1] - last[1], 2 * end[2] - last[2]], r: Math.max(0.0042, b.tail(1) * 0.75) },
  ] });
  skullFlesh(k, b, 0.003);

  const Lj = (n: string) => k.j('Left' + n), sp: V3 = [1, 0, 0];
  f.both(() => {
    const [sh, el, wr, ba] = ['UpperArm', 'Forearm', 'Hand', 'Paw'].map(Lj), [hp, kn, ho, bt] = ['Thigh', 'Shin', 'Foot', 'Toe'].map(Lj);
    // pillars: hardly narrower at the knee, and wider again where they stand
    f.limb('fore', 0.045, () => {
      f.tube({ part: 'arm', bones: ['Chest', 'LeftBlade', 'LeftUpperArm', 'LeftForearm', 'LeftHand', 'LeftPaw'], k: 0.024, cap: 0.3, side: sp, keys: [
        { p: [sh[0] * 0.74, sh[1] + 0.075, sh[2] - 0.018], r: [0.04 * G, 0.066 * G] }, { p: [sh[0] * 0.95, sh[1] + 0.005, sh[2]], r: [0.054 * lg, 0.074 * lg] }, { p: [el[0], el[1], el[2] + 0.004], r: [0.046 * lg, 0.055 * lg] }, { p: mix3(el, wr, 0.55), r: [0.041 * lg, 0.044 * lg] }, { p: wr, r: [0.04 * lg, 0.041 * lg] }, { p: [ba[0], 0.05, ba[2]], r: [0.044 * lg, 0.046 * lg] }, { p: [ba[0], 0.019, ba[2] + 0.003], r: [0.05 * lg, 0.052 * lg] },
      ] });
    });
    f.limb('hind', 0.05, () => {
      f.tube({ part: 'thigh', bones: ['Hips', 'LeftThigh', 'LeftShin', 'LeftFoot', 'LeftToe'], k: 0.024, cap: 0.3, side: sp, keys: [
        { p: [hp[0] * 0.74, hp[1] + 0.05, hp[2] - 0.004], r: [0.046 * G, 0.082 * G] }, { p: [hp[0] * 0.97, hp[1] - 0.03, hp[2] + 0.006], r: [0.062 * lg, 0.09 * lg] }, { p: [kn[0], kn[1], kn[2] - 0.002], r: [0.052 * lg, 0.064 * lg] }, { p: mix3(kn, ho, 0.55), r: [0.044 * lg, 0.05 * lg] }, { p: ho, r: [0.043 * lg, 0.047 * lg] }, { p: [bt[0], 0.05, bt[2]], r: [0.047 * lg, 0.05 * lg] }, { p: [bt[0], 0.019, bt[2] + 0.006], r: [0.053 * lg, 0.06 * lg] },
      ] });
    });
    // wrinkles over the knees and the wrists, the edge of shoulder and haunch, the ribs
    for (const [j, r, back] of [[el, 0.05, 1], [kn, 0.06, 1], [wr, 0.041, 0], [ho, 0.047, 0]] as const) for (const o of back ? [-0.018, 0.0, 0.018] : [0.012, -0.008]) if (j[1] + o < by - 0.075 - 0.18 * G) f.crease([[j[0] - r * lg * 0.5, j[1] + o, j[2] + r * lg * 0.95], [j[0] + r * lg * 0.62, j[1] + o + 0.004, j[2] + r * lg * 0.75], [j[0] + r * lg * 0.95, j[1] + o + 0.01, j[2]]], 0.0075, 0.0034);
    f.crease([[sh[0] * 0.75, sh[1] + 0.09, sh[2] - 0.07 * G], [sh[0] + 0.02, sh[1] + 0.01, sh[2] - 0.074 * lg], [el[0] + 0.03, el[1] + 0.03, el[2] - 0.045 * lg]], 0.015, 0.0065);
    f.crease([[hp[0] * 0.8, hp[1] + 0.09, hp[2] + 0.055 * G], [hp[0] + 0.03, hp[1] - 0.01, hp[2] + 0.092 * lg], [lerp(hp[0], kn[0], 0.42) + 0.045 * lg, lerp(hp[1], kn[1], 0.42), lerp(hp[2], kn[2], 0.42) + 0.075 * lg]], 0.015, 0.0065);
    for (let i = 0; i < 4; i++) { const z = bz + 0.085 - 0.046 * i; f.crease([[0.1 * G, by + 0.028, z + 0.014], [0.168 * G, by - 0.05, z], [0.152 * G, by - 0.05 - 0.07 * G, z - 0.012]], 0.012, -0.0032); }
    // the long muscle down the side of the neck
    f.crease(nk.filter((_, i) => i % 2 === 0).map((p, i, a) => { const r = b.thick((i * 2) / N); return [r * 0.86, p[1] - r * (0.35 - 0.1 * (i / a.length)), p[2] + r * 0.2] as V3; }), 0.013, 0.0045);
  });
  f.finer('y', -0.01, 0.045, 1.2);
  f.finer('z', H(0, 0, 0.02)[2], H(0, 0, 0.18)[2], 1.9);
  f.finer('y', H(0, -0.06, 0.02)[1], H(0, 0.05, 0.02)[1], 1.35);
}

// ---- its coat ------------------------------------------------------------------------------------------------------------------------------------------
/** Large patches with light lines between them, as they are on something that stands among leaves. */
const patched: Field = () => -1;
FIELDS.patched ??= patched;
const seen = (t: Traits): Body => chart(ID, t, (u) => bodies.get(skeleton(u))!);
function paint(p: Spot, c: Record<string, RGB>, t: Traits): void {
  const b = seen(t), part = p.part, leg = part === 'thigh' || part === 'arm';
  if (p.on === 'plate') { p.set(c.back).mix(c.mark, 0.4 * edge(noise(p.x, p.y, p.z, 0.03, 3), 0.5, 0.2)).mix(c.rim, 0.5 * edge(p.ny, 0.55, 0.2)); return; }
  if (p.on === 'spine') { p.set(c.spine).tone(0.92 + 0.14 * noise(p.x, p.y, p.z, 0.03, 3)); return; }
  if (p.on === 'lid' || part === 'head' || part === 'jaw' || part === 'brow' || part === 'cheek') return face(p, c, b, { band: t.options.mask !== 'none', ear: 0.055 });
  const low = leg && p.y < 0.052;
  const top = k0(b) + 0.05 * (hash(Math.floor(p.z / 0.024) + 7 * Math.floor(p.x / 0.03)) - 0.5);
  hide(p, c, b.L, t, { size: leg ? 0.026 : 0.03, back: part === 'neck' ? 44 : 50, light: part === 'neck' ? -4 : -14, belly: -42, tile: 0.045, ink: 0.85 }, undefined, leg && (p.y < top || p.side * p.nx < 0.2));
  if (t.pattern === 'patched' && (part !== 'thigh' || p.y > 0.14) && (part !== 'arm' || p.y > 0.14) && scale.round > -38) {
    const a = part === 'neck' ? 0.062 : 0.088, q = cells(scale.x, scale.y * 0.9, scale.z, a, 31, 0.75), g = q.d2 - q.d;
    p.mix(c.mark, edge(g, 0.13, 0.02) * edge(q.id, 0.08, 0.02)).mix(c.rim, 0.9 * edge(g, 0.05, 0.02) * (1 - edge(g, 0.13, 0.02)));
  }
  if (leg) { legBars(p, c, t, 0.085, 0.09, 0.27 * b.leg); if (low) p.mix(c.foot, edge(0.052 - p.y, 0.004 * (1 + scale.id), 0.004)); if (p.y < 0.006) p.mix(c.ink, 0.4); }
}
const k0 = (b: Body): number => 0.3 * b.leg;

// ---- what is not skin ------------------------------------------------------------------------------------------------------------------------------
function parts(k: Kit): void {
  const b = bodies.get(k.skel)!, lg = 1.12 * lerp(0.62, 1, b.w), Lj = (n: string) => k.j('Left' + n);
  skullParts(k, b, { round: true, lid: 16, teeth: b.eyes > 1.2 ? 0 : 1, low: false });
  // blunt nails: three behind, and before one great thumb turned inward and two small ones
  k.sides((s, side) => {
    const [ba, bt] = [Lj('Paw'), Lj('Toe')], nail = (bone: string, c: V3, r: [number, number], a: number, z: number) => { const d = new Vector3(Math.sin(a * D) * s, 0, Math.cos(a * D)); k.bead('claw', new Vector3(c[0] * s + d.x * r[0], 0.0135 * z, c[2] + d.z * r[1]), [0.0125 * z, 0.0145 * z, 0.0095 * z], k.on(side + bone), { turn: [0, a * s, 0], rows: 6, cols: 9 }); };
    for (const a of [-34, 2, 36]) nail('Toe', [bt[0], 0, bt[2] + 0.006], [0.05 * lg, 0.056 * lg], a, lg * 1.05);
    for (const a of [4, 46]) nail('Paw', [ba[0], 0, ba[2] + 0.003], [0.047 * lg, 0.049 * lg], a, lg * 0.9);
    const h = 0.03 * k.b('claws'); k.spike('claw', [[(ba[0] - 0.034 * lg) * s, 0.034, ba[2] + 0.03 * lg], [(ba[0] - 0.05 * lg) * s, 0.027, ba[2] + 0.03 * lg + h * 0.6], [(ba[0] - 0.052 * lg) * s, 0.012, ba[2] + 0.03 * lg + h]], 0.0115 * lg, k.on(side + 'Paw'), { steps: 5, cols: 8 });
  });
  const { c: line, way, f } = backbone(k), n = k.b('spines'), kind = k.opt('back');
  const stand = (v: number, len: number, wide: number, lean: number, round = 90, side = 1) => { const d = way(v), q = onHide(k, line(v), d, round, side, true); if (q) k.lock(q.p.clone().addScaledVector(q.n, -0.006), q.n.clone().addScaledVector(d, -lean), { len, wide, thick: 0.42, flat: d, on: 'spine', points: 4, belly: 0.08, droop: 0 }); };
  if (kind === 'crest' && n > 0.05) for (let i = 0; i <= 38; i++) { const u = i / 38, v = lerp(f.Tail8, f.Head - 0.012, u); stand(v, n * lerp(0.02, 0.036, Math.sin(Math.PI * clamp(u, 0.05, 0.95))) * (i % 2 ? 0.85 : 1.1), n * 0.011, 0.7); }
  if (kind === 'forked' && n > 0.05) {
    // two rows of long spines up the neck, longest where it leaves the shoulders, and small ones on down the back
    k.sides((s) => { for (let i = 0; i < 9; i++) { const u = i / 8, v = lerp(f.Chest + 0.015, f.Head - 0.022, u), d = way(v), q = onHide(k, line(v), d, 66, s, true), len = n * lerp(0.24, 0.055, Math.pow(u, 0.8)) * (i === 0 ? 0.75 : 1); if (q) thorn(k, 'horn', { ...q, n: q.n.clone().lerp(new Vector3(0, 1, 0), 0.25).normalize() }, len, lerp(0.021, 0.01, u) * lerp(0.7, 1, n), 0.5, { cols: 8 }); } });
    for (let i = 0; i <= 18; i++) stand(lerp(f.Tail7, f.Chest, i / 18), n * 0.034 * Math.sin(Math.PI * clamp(i / 18, 0.15, 0.9)), n * 0.012, 0.8);
  }
  if (kind === 'studs') {
    // ovals of bone in the hide, in rows, the biggest along the back, and a spike or two over the hips and at the tail's end
    const r0 = 0.021 * lerp(0.7, 1, n);
    for (const [round, m, size, off] of [[78, 15, 1, 0], [44, 13, 0.92, 0.5], [12, 10, 0.72, 0]] as const) k.sides((s) => { for (let i = 0; i < m; i++) { const v = lerp(f.Tail6, f.Neck2, (i + 0.5 * off + 0.2) / m), d = way(v), q = onHide(k, line(v), d, round + 5 * (hash(i + round) - 0.5), s, true), z = size * lerp(0.62, 1.1, Math.sin(Math.PI * clamp((i + 0.5) / m, 0, 1))) * (0.85 + 0.3 * hash(i * 1.7 + round)); if (q) boss(k, 'plate', q, r0 * z, 1.35, r0 * z * (0.8 + 0.5 * n), 0.9 * n); } });
    k.sides((s) => { for (let i = 0; i < 5; i++) { const v = lerp(f.Tail9, f.Tail11 - 0.0, i / 4) - 0.012, d = way(v), q = onHide(k, line(v), d, 24, s, true); if (q) thorn(k, 'horn', q, 0.042 * n * lerp(1, 0.7, i / 4), 0.0095, 0.45, { cols: 7 }); } for (const [v, l] of [[f.Hips + 0.01, 0.052], [f.Hips - 0.035, 0.045]] as const) { const q = onHide(k, line(v), way(v), 58, s, true); if (q) thorn(k, 'horn', q, l * n, 0.014, 0.45, { cols: 8 }); } });
  }
  eggShell(k);
  const by = k.j('Body'), top = onHide(k, new Vector3(0, by[1], by[2]), new Vector3(0, 0, 1), 90);
  if (top) k.anchor('rider', { bone: 'Body', at: top.p, r: 0.12 * b.w });
}

// ---- how it moves ------------------------------------------------------------------------------------------------------------------------------------
/** The mouth brought down in one long bow of the neck, `k` of the way, to `y` leg lengths over the ground; one with high shoulders goes down before as well. */
function bow(p: APose, k: number, y: number, left = 0, pitch = -34): void {
  const b = B(p), tall = b.tall - 1;
  // (a great head on short legs hangs further under its own mouth)
  seek(p, k, y + 0.16 * Math.max(0, b.hs / b.leg - 1.35), (v) => {
    const s = clamp(v / 0.72, 0, 1), d = clamp((v - 0.6) / 0.4, 0, 1);
    p.up -= (3 + 26 * Math.max(0, tall)) * v + 5 * d;
    p.y -= 0.05 * d + 0.5 * Math.max(0, tall) * v * 0.3;
    lay(p, s, (f) => [lerp(-4, -58, Math.pow(f, 0.8)) - 16 * d, left * f], { up: pitch, left: left * 1.15 });
  });
  p.shift('FL', { ahead: 0.12 * k, out: 0.05 * k + 0.12 * tall * k });
  p.shift('FR', { ahead: -0.06 * k, out: 0.05 * k + 0.12 * tall * k });
}
/** Down on its haunches: the hind legs folded under it and the forehand held up. */
function haunch(p: APose, k: number): void {
  p.y -= 0.34 * k;
  p.z -= 0.06 * k;
  p.up += 21 * k;
  p.hips(10 * k);
  p.leg('H', { ahead: 0.34 * k, out: 0.16 * k, splay: 22 * k, lay: 0.5 * k });
  p.leg('F', { ahead: -0.05 * k });
  p.neck({ up: -9 * k }).head({ up: -9 * k });
}
const slope = (s: Skel): number => { const h = s.at[s.index.Hips], c = s.at[s.index.Chest]; return Math.atan2(c.y - h.y - 0.008, c.z - h.z) / D; };
/** (lying, the trunk is as much lower as its belly was over the ground) */
const under = (p: APose): number => p.skel.at[0].y - 0.05 - 0.18 * lerp(0.3, 1, B(p).w) + p.sink * legOf(p.skel);
/** On its belly, all four legs folded beside it. */
function rest(p: APose, k: number): void {
  const d = smoothstep(0, 1, k);
  p.lie = d;
  p.sink = -(0.045 + 0.13 * Math.max(0, B(p).tall - 1)) * d;
  // (whatever the shoulders are standing, lying the back is level)
  p.up -= slope(p.skel) * d;
  p.turn(p.skel.roles.tail[0], -0.8 * slope(p.skel) * d);
  drape(p, d, under(p), (f) => B(p).tail(f) * 1.12 + 0.024);
  p.leg('H', { lay: d, ahead: 0.3 * d, out: 0.26 * d, splay: 34 * d, toe: 10 * d });
  p.leg('F', { lay: d, ahead: 0.34 * d, out: 0.16 * d, splay: 10 * d });
}
/** The neck laid out along the ground and round to its side, `k` of the way, the chin on the ground. */
function laid(p: APose, k: number): void {
  const b = B(p);
  seek(p, k, 0.03 + (0.05 * b.hs + under(p)) / legOf(p.skel), (v) => lay(p, clamp(v * 1.3, 0, 1), (f) => [lerp(-6, -34, Math.sin(Math.PI * f)) * (0.5 + 0.8 * v) + 16 * f, 12 + 62 * f], { up: 2, left: 80, tilt: 5 }));
}
const OWN: Record<string, AnimalClip> = {
  Idle: clip('Stand', 'stand', 8, true, (p, t, u, a) => {
    carried(p, a);
    const s = wave(u);
    p.x += 0.03 * s;
    p.roll -= 1.2 * s;
    p.breathe(u * 2, 0.9);
    sway(p, 5, 13, u, 0.3);
    p.head({ left: 8 * wave(u - 0.22), up: -3 * wave(u * 2), tilt: 3 * wave(u + 0.2) });
    lash(p, (f) => 3.2 * wave(u - 0.35 * f), (f) => 0.8 * wave(u * 2 - 0.4 * f));
    p.jaw(5 * hold(t, 2, 2.3, 2.6, 3) * (0.5 + 0.5 * wave(t * 1.5)));
    p.blink(blinks(t, 1.1, 3.6, 3.85, 6.6));
  }),
  LookAround: clip('Look about', 'stand', 8, true, (p, t, u, a) => {
    carried(p, a);
    const l = keys(t, [[0, 0], [0.7, 0], [1.9, 74], [3.2, 66], [4.5, -56], [5.8, -70], [7.2, 0], [8, 0]]), up = keys(t, [[0, 0], [1.9, 8], [3.3, -6], [5.4, 14], [8, 0]]);
    p.neck({ left: l * 0.75, up }).head({ left: l * 0.4, tilt: l * 0.1, up: up * 0.2 });
    p.x -= l * 0.0006;
    p.spine({ left: l * 0.06 });
    lash(p, (f) => l * 0.05 * (0.4 + f));
    p.look(l * 0.2 * hold(t, 0.8, 1.2, 1.8, 2.4));
    p.breathe(u * 3, 0.7);
    p.blink(blinks(t, 1.2, 3.8, 6.4));
  }),
  Alert: clip('Head up', 'stand', 4, true, (p, t, u, a) => {
    carried(p, a);
    p.neck({ up: 22, left: 10 * hold(t, 1.2, 1.5, 2.4, 2.8) }).head({ up: -20, left: 16 * hold(t, 1.2, 1.45, 2.4, 2.8) });
    p.up += 2;
    lash(p, (f) => 1.5 * wave(u - 0.3 * f), () => 1.6);
    p.breathe(u * 4, 0.6);
    p.blink(blinks(t, 2.9));
  }),
  Walk: clip('Walk', 'move', 'walk', true, (p, _t, u, a) => (carried(p, a, 0.2), amble(p, u, a.gaits.walk, 1))),
  Trot: clip('Stride out', 'move', 'trot', true, (p, _t, u, a) => (carried(p, a, 0.6), p.neck({ up: -5 }).head({ up: 4 }), amble(p, u, a.gaits.trot, 1.1))),
  Run: clip('Hurry', 'move', 'gallop', true, (p, _t, u, a) => {
    // it never has all its feet off the ground: it walks, as fast as so much can be walked
    carried(p, a, 1);
    p.neck({ up: -10 }).head({ up: 8 });
    amble(p, u, a.gaits.gallop, 1.7);
    p.jaw(9 + 4 * wave(u * 2));
    lash(p, () => 0, () => 2);
  }),
  WalkBack: clip('Walk backward', 'move', 'walk', true, (p, _t, u, a) => (carried(p, a), p.neck({ up: 7 }).head({ up: -5 }), amble(p, 1 - u, a.gaits.walk, 0.6, 0.5)), { speed: -0.5 }),
  Sneak: clip('Tread softly', 'move', 'stalk', true, (p, _t, u, a) => { carried(p, a); p.neck({ up: -24 }).head({ up: 20 }); amble(p, u, a.gaits.stalk, 0.6); p.look(8 * wave(u)); }),

  SitDown: clip('Sit down', 'rest', 1.6, false, (p, t, _u, a) => (carried(p, a), haunch(p, keys(t, [[0, 0], [1.2, 1.03], [1.6, 1]]))), { into: 'Sit' }),
  Sit: clip('Sit', 'rest', 6, true, (p, t, u, a) => { carried(p, a); haunch(p, 1); p.breathe(u * 2); sway(p, 4, 14, u); p.head({ left: 9 * wave(u - 0.2), tilt: 4 * wave(u + 0.2) }); lash(p, (f) => 3 + 2.4 * wave(u - 0.4 * f)); p.blink(blinks(t, 0.8, 3.1, 5.1)); }),
  StandUp: clip('Stand up from sitting', 'rest', 1.4, false, (p, t, _u, a) => { const k = keys(t, [[0, 1], [1.1, -0.03], [1.4, 0]]); carried(p, a); haunch(p, k); p.neck({ up: -14 * hold(t, 0.05, 0.4, 0.5, 1.1) }).head({ up: 10 * hold(t, 0.05, 0.4, 0.5, 1.1) }); lash(p, () => 3 * clamp(k, 0, 1)); }, { into: 'Idle' }),
  LieDown: clip('Lie down', 'rest', 2.4, false, (p, t, _u, a) => { carried(p, a); rest(p, ramp(t, 0.2, 2.1)); p.up += 7 * hold(t, 0.2, 0.9, 1.1, 2); p.neck({ up: 10 * hold(t, 0.2, 0.9, 1.1, 2.2) }); lash(p, (f) => 4 * f * ramp(t, 0.6, 2.2)); }, { into: 'Lie' }),
  Lie: clip('Lie', 'rest', 7, true, (p, t, u, a) => { carried(p, a); rest(p, 1); p.breathe(u * 2, 1.1); sway(p, 4, 14, u); p.head({ left: 8 * wave(u - 0.2), tilt: 4 * wave(u + 0.2) }); lash(p, (f) => 4 * f + 1.5 * wave(u - 0.4 * f)); p.jaw(5 + 5 * wave(t * 1.0) * hold(t, 1, 1.4, 4.6, 5)); p.blink(blinks(t, 0.7, 3.4, 5.6)); }),
  FallAsleep: clip('Fall asleep', 'rest', 3.2, false, (p, t, _u, a) => { carried(p, a); rest(p, 1); laid(p, keys(t, [[0, 0], [0.8, 0.3], [1.2, 0.2], [2.8, 1]])); lash(p, (f) => 4 * f + 5 * f * ramp(t, 0.5, 2.8)); p.blink(keys(t, [[0, 0], [0.7, 0.7], [1.1, 0.3], [2.2, 1]])); }, { into: 'Sleep' }),
  Sleep: clip('Sleep', 'rest', 6, true, (p, _t, u, a) => { carried(p, a); rest(p, 1); p.y += 0.004 * wave(u); p.spine({ arch: 2 * wave(u) }); laid(p, 1); lash(p, (f) => 9 * f); p.jaw(2 + 1.5 * wave(u)); p.blink(1); }),
  GetUp: clip('Get up', 'rest', 2, false, (p, t, _u, a) => { const k = 1 - ramp(t, 0.15, 1.7); carried(p, a); rest(p, k); p.up += 10 * hold(t, 0.2, 0.8, 0.9, 1.7); p.neck({ up: 8 * hold(t, 0.1, 0.6, 0.9, 1.6) }); lash(p, (f) => 4 * f * k); }, { into: 'Idle' }),

  EatStart: clip('Head down to eat', 'eat', 1.4, false, (p, t, _u, a) => (carried(p, a), bow(p, ramp(t, 0, 1.4), 0.09), p.jaw(5 * ramp(t, 0.9, 1.4))), { into: 'Eat' }),
  Eat: clip('Eat off the ground', 'eat', 5, true, (p, t, u, a) => {
    carried(p, a);
    bow(p, 1, 0.09 + 0.14 * hold(t, 2.6, 3.1, 4, 4.7), 22 * wave(u));
    p.jaw(5 + 7 * Math.abs(wave(t)));
    p.head({ up: 4 * wave(t * 2 + 0.2), tilt: 5 * wave(u * 2) });
    lash(p, (f) => 3 * wave(u - 0.35 * f));
    p.breathe(u * 2, 0.5);
    p.blink(blinks(t, 0.6, 2.8));
  }),
  EatEnd: clip('Head up again', 'eat', 1.4, false, (p, t, _u, a) => (carried(p, a), bow(p, 1 - ramp(t, 0, 1.4), 0.09), p.jaw(5 * (1 - t / 1.4) + 6 * Math.abs(wave(t)) * (1 - ramp(t, 1, 1.4)))), { into: 'Idle' }),
  Drink: clip('Drink', 'eat', 4, true, (p, t, u, a) => {
    carried(p, a);
    bow(p, 1, 0.05, 6 * wave(u), -40);
    p.jaw(5 + 3 * wave(t * 2));
    // (a gulp goes up the neck)
    const n = p.skel.roles.neck, at = (t * 0.75) % 1;
    n.forEach((b, i) => { const g = 0.07 * Math.exp(-(((i / n.length - (1 - at)) / 0.12) ** 2)) * Math.sin(Math.PI * at); if (g > 0.002) p.scales.set(b, [1 + g, 1 + g, 1]); });
    lash(p, (f) => 2.5 * wave(u - 0.3 * f));
    p.breathe(u * 2, 0.5);
    p.blink(blinks(t, 1.4, 3.2));
  }),
  Sniff: clip('Sniff the ground', 'eat', 4, true, (p, t, u, a) => { carried(p, a); bow(p, 1, 0.17 + 0.05 * wave(u * 2), 40 * wave(u)); p.head({ up: 4 * wave(t * 3), left: 8 * wave(u + 0.1) }); p.breathe(u * 4, 0.5); lash(p, (f) => -3 * wave(u - 0.3 * f)); p.blink(blinks(t, 1.8)); }),

  Call: clip('Bellow', 'voice', 3.6, false, (p, t, _u, a) => {
    carried(p, a);
    // down and back for breath, and then all of the neck is one horn
    const w = hold(t, 0.1, 0.9, 1.0, 1.5), k = hold(t, 0.95, 1.6, 2.7, 3.5), jit = wave(t * 6) * hold(t, 1.4, 1.7, 2.6, 2.9);
    p.neck({ up: 12 * w });
    p.head({ up: -34 * w });
    lay(p, k, (f) => [lerp(34, 58, Math.sin(Math.PI * f)) + 0.8 * jit, 10 * wave(t * 0.25) * f], { up: 14 + jit, left: 0 });
    p.up += -1.5 * w + 4 * k;
    p.jaw(5 * w + 30 * hold(t, 1.2, 1.6, 2.6, 3));
    p.turn('Tongue', 4 * jit - 6 * k);
    p.scales.set(p.skel.roles.neck[2], [1 + 0.07 * w + 0.03 * k, 1 + 0.07 * w + 0.03 * k, 1]);
    lash(p, (f) => 2.5 * k * wave(t * 0.6 - 0.4 * f), () => 2.2 * k);
    p.blink(0.6 * k);
  }, { marks: { call: 1.3 } }),
  Yawn: clip('Yawn', 'voice', 3, false, (p, t, _u, a) => { carried(p, a); const k = hold(t, 0.3, 1.3, 1.9, 2.6); p.neck({ up: 14 * k }).head({ up: 6 * k, tilt: 12 * k, left: 10 * k }); p.jaw(40 * hold(t, 0.5, 1.3, 1.9, 2.3) + 9 * hold(t, 2.3, 2.45, 2.5, 2.7)); p.turn('Tongue', -10 * k); p.breathe(0.25 * k, 2); p.blink(hold(t, 0.7, 1.1, 2, 2.6)); }),

  Happy: clip('Happy', 'feel', 2.4, true, (p, _t, u, a) => {
    carried(p, a);
    const s = wave(u), l = Math.max(0, s), r = Math.max(0, -s);
    p.x -= 0.05 * s;
    p.y += 0.018 * Math.abs(s);
    p.roll += 1.6 * s;
    p.leg('FL', { up: 0.13 * l, flex: 40 * l, flat: 1 - 0.6 * l }).leg('FR', { up: 0.13 * r, flex: 40 * r, flat: 1 - 0.6 * r });
    sway(p, 7, -30, u, 0.4);
    p.head({ up: 5 * wave(u * 2), tilt: 14 * wave(u - 0.25) });
    lash(p, (f) => 7 * wave(u * 2 - 0.5 * f), () => 2.5);
    p.jaw(10 + 3 * wave(u * 4));
    p.blink(0.3);
  }),
  Scared: clip('Cower', 'feel', 2.4, true, (p, t, u, a) => {
    carried(p, a);
    const jit = wave(t * 11);
    p.y -= 0.16;
    p.spine({ arch: 9 });
    p.leg('*', { splay: 6 });
    // the head drawn back over its own shoulders and the tail along its side
    p.neck({ up: -34, left: 34 + 5 * wave(u) }).head({ up: 24 + jit, left: 22 * wave(u + 0.05) - 10 });
    p.x += 0.004 * jit;
    lash(p, (f) => 7 + 3 * f + 0.4 * jit, () => -2);
    p.breathe(u * 4);
    p.blink(0.1 + 0.5 * hold(t, 1.2, 1.3, 1.4, 1.6));
  }),
  ShakeOff: clip('Shake itself', 'feel', 2.2, false, (p, t, _u, a) => {
    carried(p, a);
    const f = (d: number) => hold(t, 0.1 + d, 0.35 + d, 1 + d, 1.35 + d) * wave(t * 4 - d * 1.8), n = p.skel.roles.neck;
    n.forEach((b, i) => p.turn(b, 0, 5 * f(0.35 - (0.35 * i) / n.length), -4 * f(0.35 - (0.35 * i) / n.length)));
    p.head({ tilt: 24 * f(0) });
    p.turn('Chest', 0, 0, 5 * f(0.4)).turn('Loin', 0, 0, 4 * f(0.5)).hips(0, 0, 5 * f(0.55));
    lash(p, (g) => 6 * hold(t, 0.6, 0.9, 1.6, 2.1) * wave(t * 3 - 0.7 * g));
    p.blink(hold(t, 0.1, 0.2, 1.1, 1.3));
  }),
  Stretch: clip('Stretch', 'feel', 3.6, false, (p, t, _u, a) => {
    carried(p, a);
    const f = hold(t, 0.2, 1.3, 1.9, 2.8), g = hold(t, 2.2, 2.7, 2.9, 3.5);
    p.up -= 9 * f;
    p.y -= 0.1 * f;
    p.z -= 0.1 * f;
    p.shift('F', { ahead: 0.1 * f });
    lay(p, f, (v) => [lerp(-4, 8, v), 0], { up: 2 });
    lash(p, () => 0, () => 3 * f - 1.5 * g);
    p.jaw(20 * hold(t, 0.8, 1.2, 1.7, 2.2));
    p.shift('HR', { ahead: -0.34 * g, up: 0.08 * g, tip: 24 * g });
    p.x += 0.04 * g;
    p.blink(hold(t, 0.8, 1.2, 1.9, 2.4));
  }),

  Threaten: clip('Threaten', 'fight', 2.8, true, (p, _t, u, a) => {
    carried(p, a);
    const s = wave(u);
    // the neck drawn up and back like a snake that has made up its mind, the tail going from side to side
    lay(p, 1, (f) => [lerp(74, 40, f) + 5 * wave(u * 2 - 0.2 * f), 16 * wave(u - 0.25 * f)], { up: -10, left: 16 * wave(u - 0.25) });
    p.jaw(24 + 3 * wave(u * 20));
    p.up += 3;
    p.roll += 1.5 * s;
    lash(p, (f) => 8 * wave(u * 2 - 0.45 * f), () => 2.5);
    p.leg('FL', { up: 0.14 * hold(u, 0.1, 0.2, 0.25, 0.32), ahead: 0.06 * hold(u, 0.1, 0.22, 0.25, 0.34) });
    p.breathe(u * 3);
    p.blink(0.15);
  }),
  Attack: clip('Come down with both forefeet', 'fight', 2, false, (p, t, _u, a) => {
    carried(p, a);
    const w = hold(t, 0, 0.35, 0.4, 0.7), k = keys(t, [[0.4, 0], [0.98, 1], [1.08, 0.98], [1.32, 0]]), hit = hold(t, 1.28, 1.38, 1.46, 1.95), r = ring(t - 1.34, 3.5, 0.5);
    p.y += -0.08 * w - 0.07 * hit + 0.012 * r;
    tilt(p, 21 * k - 2 * w - 3 * hit);
    p.neck({ up: 8 * k - 12 * hit }).head({ up: -10 * k + 14 * hit + 3 * r });
    p.leg('F', { up: 0.62 * k, ahead: 0.1 * k + 0.05 * hit, flex: 46 * k, flat: 1 - Math.min(1, k * 2), curl: 30 * k });
    p.shift('FR', { up: -0.07 * k });
    p.jaw(24 * hold(t, 0.6, 1, 1.4, 1.7));
    lash(p, (f) => 1.5 * r * f, () => -1.5 * k + 2.5 * hit);
  }, { marks: { stomp: 1.32 } }),
  Hurt: clip('Hit', 'fight', 0.9, false, (p, t, _u, a) => { carried(p, a); const k = keys(t, [[0, 0], [0.12, 1], [0.32, 0.7], [0.72, -0.06], [0.9, 0]]); p.x -= 0.06 * k; p.y -= 0.05 * k; p.roll += 4 * k; p.spine({ left: 9 * k }); p.neck({ up: 12 * k, left: 30 * k }).head({ tilt: 12 * k, left: 10 * k }); p.jaw(26 * hold(t, 0, 0.1, 0.28, 0.5)); lash(p, (f) => 5 * k * (0.4 + f)); p.blink(hold(t, 0, 0.07, 0.3, 0.5)); }),
  Die: clip('Fall and lie dead', 'fight', 2.8, false, (p, t, _u, a) => {
    carried(p, a);
    const b = hold(t, 0, 0.6, 0.8, 1.3), k = keys(t, [[0.6, 0], [1.6, 1.02], [1.8, 0.99], [1.95, 1]]);
    p.y -= 0.24 * b;
    p.neck({ up: 14 * hold(t, 0, 0.5, 0.7, 1.4) });
    gone(p, Math.max(0, k), ramp(t, 1.1, 2.2));
    p.jaw(12 * ramp(t, 0.1, 0.5));
    p.blink(ramp(t, 1.7, 2.2));
  }, { into: 'Dead', marks: { fall: 1.55 } }),
  Dead: clip('Lie dead', 'fight', 1, true, (p, _t, _u, a) => { carried(p, a); gone(p, 1, 1); p.jaw(12); p.blink(1); }),

  // ---- what only this one does ----
  BrowseHigh: clip('Browse in the treetops', 'eat', 6, true, (p, t, u, a) => {
    carried(p, a);
    // the lips feel for a twig, the head pulls back and strips it, and it chews with its eyes half shut
    const pull = hold(t, 1.1, 1.4, 1.6, 2.2) + hold(t, 4.1, 4.4, 4.6, 5.2), chew = hold(t, 1.9, 2.3, 3.2, 3.6) + hold(t, 4.9, 5.2, 5.7, 6), l = keys(t, [[0, -16], [1.5, -16], [3.2, 18], [4.6, 18], [6, -16]]);
    lay(p, 1, (f) => [lerp(58, 82, Math.sin(Math.PI * Math.min(1, f * 1.1))) - 26 * f * f + 3 * wave(u * 2 - 0.2 * f) - 5 * pull * f, l * f], { up: 14 - 16 * pull, left: l * 1.2, tilt: 10 * pull * Math.sign(l) });
    p.up += 5;
    p.leg('F', { ahead: 0.03 });
    p.jaw(Math.max(14 * (hold(t, 0.6, 0.95, 1.05, 1.2) + hold(t, 3.6, 3.95, 4.05, 4.2)), chew * (5 + 5 * wave(t * 2))));
    p.turn('Tongue', -9 * (hold(t, 0.6, 0.9, 1, 1.2) + hold(t, 3.6, 3.9, 4, 4.2)));
    lash(p, (f) => 2.5 * wave(u - 0.4 * f), () => -0.6);
    p.blink(Math.max(0.5 * chew, blinks(t, 0.3, 3.5)));
  }),
  RearUp: clip('Rear up on its tail', 'tricks', 6, false, (p, t, _u, a) => {
    carried(p, a);
    const w = hold(t, 0.1, 0.8, 0.9, 1.5), k = keys(t, [[0.9, 0], [2.3, 1.02], [2.6, 1], [4.0, 1], [4.3, 0.93], [4.95, 0]]), hit = hold(t, 4.9, 5.0, 5.12, 5.7), r = ring(t - 4.95, 3, 0.6), s = wave((t - 2.4) * 0.6) * hold(t, 2.3, 2.7, 3.6, 4.1);
    p.y += -0.13 * w - 0.1 * hit + 0.015 * r;
    p.z -= 0.1 * w + 0.05 * k;
    tilt(p, -3 * w + 50 * k - 3 * hit);
    // hind legs, tail: three legs of a stool
    p.leg('H', { ahead: 0.12 * k, out: 0.05 * k, toe: 8 * k });
    p.leg('F', { free: clamp(k * 1.6, 0, 1), joints: [26 + 10 * s, 44, -44, -26] });
    p.leg('FR', { joints: [12 - 10 * s, 52, -44, -26] });
    lash(p, (f) => 2 * s * (0.4 + f), (f) => (-7 + 12 * f) * k + 2 * hit);
    p.neck({ up: 10 * k - 12 * hit, left: 14 * s }).head({ up: -34 * k + 12 * hit, left: 12 * s });
    p.jaw(26 * hold(t, 2.6, 2.9, 3.4, 3.8));
  }, { marks: { up: 2.3, stomp: 4.95 } }),
  TailWhip: clip('Crack its tail like a whip', 'fight', 2.6, false, (p, t, _u, a) => {
    carried(p, a);
    // wound up to one side, thrown to the other from the hips, and what goes through it gets faster to the very end
    const w = hold(t, 0.1, 0.9, 1.0, 1.4), at = (f: number) => keys(t - 0.26 * f, [[0.9, 0], [1.25, 1], [1.55, 0.55], [2.2, 0]]), look = hold(t, 0.1, 0.7, 1.5, 2.3);
    p.hips(0, -11 * w + 17 * hold(t, 1.0, 1.22, 1.4, 2.0));
    p.spine({ left: 9 * w - 6 * hold(t, 1.05, 1.25, 1.5, 2.1) });
    lash(p, (f) => 11 * w * (0.5 + 0.7 * f) - 15 * at(f) * (0.55 + 0.75 * f), (f) => 3 * hold(t, 0.8, 1.2, 1.6, 2.2) * (1 - f));
    p.neck({ left: 62 * look, up: -5 * look }).head({ left: 24 * look });
    p.x += 0.05 * w - 0.04 * hold(t, 1.05, 1.25, 1.5, 2.1);
    p.jaw(16 * hold(t, 1.05, 1.25, 1.5, 1.8));
  }, { marks: { crack: 1.52 } }),
  NeckSwing: clip('Swing its neck like a boom', 'fight', 2.8, false, (p, t, _u, a) => {
    carried(p, a);
    const k = hold(t, 0, 0.7, 1.9, 2.7), l = (f: number) => keys(t - 0.16 * f, [[0, 0], [0.85, 62], [0.95, 62], [1.42, -58], [1.75, -46], [2.55, 0]]);
    lay(p, k, (f) => [lerp(24, 6, f) - 10 * hold(t, 0.9, 1.15, 1.3, 1.7), l(f) * (0.35 + 0.75 * f)], { up: 2, left: l(1) * 1.1, tilt: -l(1) * 0.2 });
    const b = l(0);
    p.x -= 0.0012 * b;
    p.roll += 0.05 * b;
    p.spine({ left: b * 0.12 });
    lash(p, (f) => -0.07 * l(f) * (0.4 + f));
    p.leg('F', { out: 0.07 * k });
    p.jaw(18 * hold(t, 0.9, 1.1, 1.4, 1.8));
  }, { marks: { hit: 1.25 } }),
  WadeNeckUp: clip('Wade with its neck up', 'move', 'walk', true, (p, _t, u, a) => {
    // the water at its shoulders, the feet on the bottom (which is y = 0: so it is of the kind `move`), and the head where the air is
    p.through = true;
    carried(p, a);
    p.y -= 0.02;
    stride(p, { ...a.gaits.walk, lift: [0.2, 0.18] }, u);
    lay(p, 1, (f) => [lerp(66, 80, Math.sin(Math.PI * f)) - 14 * f + 2 * wave(u * 2 - 0.3 * f), 7 * wave(u - 0.3 * f)], { up: 4, left: 5 * wave(u - 0.2) });
    lash(p, (f) => 6 * wave(u - 0.6 * f), () => 2.2);
    p.jaw(4);
    p.blink(0.15);
  }, { speed: 0.6 }),
  ShieldYoung: clip('Stand over its young', 'tricks', 6, true, (p, t, u, a) => {
    carried(p, a);
    // neck and tail bent round to one side until they nearly close, and the head low inside
    p.spine({ left: 14 });
    lay(p, 1, (f) => [lerp(26, -52, Math.pow(f, 0.7)) + 3 * wave(u * 2 - 0.2 * f), 34 + 104 * Math.pow(f, 0.8) + 6 * wave(u - 0.2 * f)], { up: -14 + 5 * wave(u * 2 - 0.3), left: 160 + 10 * wave(u - 0.25) });
    lash(p, (f) => 11 + 4 * f + 1.5 * wave(u - 0.4 * f), (f) => -1.5 + 1.5 * f);
    p.x -= 0.03;
    p.breathe(u * 2);
    p.jaw(4 + 3 * hold(t, 2, 2.3, 3, 3.4) * wave(t * 1.5));
    p.look(12 * wave(u * 2));
    p.blink(blinks(t, 0.8, 2.6, 4.9));
  }),
};
function amble(p: APose, u: number, g: Gait, much: number, step = 1): void {
  stride(p, g, u, { much: step });
  // twice a stride the head goes out ahead and comes back, once from side to side against the shoulders; the tail does what the hips say
  sway(p, 3.5 * much, 0, u * 2 + 0.1, 0.4);
  sway(p, 0, -7 * much, u + 0.2, 0.3);
  p.level(0.5);
  p.head({ tilt: -2.5 * much * wave(u) });
  lash(p, (f) => 3.6 * much * wave(u + 0.1 - 0.45 * f), (f) => 0.7 * much * wave(u * 2 - 0.4 * f));
}
const FALL = -1;
function gone(p: APose, k: number, limp: number): void {
  down(p, k);
  // the neck goes down to the ground from the shoulder and lies along it
  p.skel.roles.neck.forEach((b, i, n) => p.turn(b, -1.5 * limp, FALL * (i < n.length / 2 ? 9 : -6) * limp));
  p.head({ left: -FALL * 8 * limp });
  lash(p, (f) => 3 * f * limp);
}
const EGGS = hatching({
  curl: (p, k) => { p.y -= 0.5 * k; p.leg('H', { lay: 0.6 * k, ahead: 0.24 * k, splay: 20 * k }).leg('F', { lay: 0.6 * k, ahead: 0.1 * k, splay: 10 * k }); p.up += 4 * k; p.neck({ up: 176 * k, left: 30 * k }).head({ up: 26 * k, left: 20 * k }); },
  leap: (p, air) => { for (const l of p.skel.legs) { const g = p.legs[l.id], f = l.kind === 'fore' ? 1 : -1; g.up += 0.16 * air; g.ahead += 0.14 * f * air; g.flat = Math.min(g.flat, 1 - air); g.flex += 40 * air; g.curl += 40 * air; } },
  jaw: (p, open) => void p.jaw(open),
  after: () => {},
});
/** So much weight has a foot under every corner of it nearly all the time: never a trot, never a leap, only a longer and a quicker walk. */
const GAIT: Record<string, Partial<Gait>> = {
  walk: { time: 1.28, stride: 1.24, down: 0.7, lift: [0.13, 0.11], flex: [46, 10], curl: 26, tip: 20, bob: { much: 0.014, times: 2, at: 0.12 }, sway: 0.05, roll: 2, bend: 7, nod: { much: 1, times: 2, at: 0.05 } },
  trot: { time: 0.96, stride: 1.5, down: 0.62, beats: { HL: 0, FL: 0.2, HR: 0.5, FR: 0.7 }, lift: [0.17, 0.14], flex: [55, 14], curl: 32, tip: 26, carry: -0.015, bob: { much: 0.02, times: 2, at: 0.14 }, sway: 0.045, roll: 2.2, bend: 7, nod: { much: 1.5, times: 2, at: 0.1 } },
  gallop: { time: 0.7, stride: 1.86, down: 0.52, beats: { HL: 0, FL: 0.16, HR: 0.5, FR: 0.66 }, lift: [0.24, 0.2], ahead: [0, 0], flex: [64, 18], curl: 40, tip: 32, carry: -0.06, bob: { much: 0.035, times: 2, at: 0.18 }, pitch: { much: 0, at: 0 }, arch: { much: 0, at: 0 }, sway: 0.05, roll: 3, bend: 8, nod: { much: 2, times: 2, at: 0.3 } },
  stalk: { time: 2.3, stride: 0.96, down: 0.76, lift: [0.13, 0.11], flex: [40, 8], carry: -0.07, sway: 0.05, roll: 2, bend: 5 },
};
/** What is small enough leaps as others do. */
const HOP: AnimalClip = { ...QUADRUPED.Jump, fn: (p, t, u, a) => { QUADRUPED.Jump.fn(p, t, u, a); p.y -= 0.04; } };

// ---- what it wears ---------------------------------------------------------------------------------------------------------------------------------
const GEAR: WearDef[] = [
  {
    id: 'longneck-howdah', label: 'Howdah', about: 'A wicker room with a roof, cushions and a rope ladder. The view is worth the climb.', slot: 'back',
    channels: { carpet: { kind: 'felt', color: '#a83a34' }, fringe: { kind: 'braid', color: '#e6b955' }, wicker: { kind: 'straw', color: '#c99a56' }, wood: { kind: 'leather', color: '#6b4226' }, canopy: { kind: 'stripe', color: '#2f7f86' }, cushion: { kind: 'cloth', color: '#d9743a' }, rope: { kind: 'braid', color: '#d8c08a' }, brass: { kind: 'metal', color: '#c9973f' }, strap: { kind: 'leather', color: '#4f2d1c' } },
    build(k) {
      const [, by, bz] = k.j('Body'), hips = k.j('Hips')[2], chest = k.j('Chest')[2], R = Math.abs(k.flesh.hit([0, by - 0.03, bz], [1, 0, 0], 2, true)!.x), mid = lerp(hips, chest, 0.47), L = Math.min(R * 0.86, (chest - hips) * 0.46), W = R * 0.62, t = R * 0.04;
      const topAt = (x: number, z: number) => (k.flesh.hit([x, by - 0.02, z], [0, 1, 0], 2, true) ?? new Vector3(x, by, z)).y, dz = topAt(0, mid + L * 0.8) - topAt(0, mid - L * 0.8), tip = Math.atan2(dz, L * 1.6) * 0.75, ahead = new Vector3(0, Math.sin(tip), Math.cos(tip)), up = new Vector3(0, ahead.z, -ahead.y);
      const z0 = mid - L * 1.28, z1 = mid + L * 1.22;
      const pad = k.cover('carpet', backBetween(k, z0, z1), { reach: R * 1.42, over: true, off: t * 0.6, thick: t, rows: 18, cols: 30, hem: 'fringe' }), C = pad[0].length - 1, low = Math.min(...pad.map((q) => Math.min(q[0].y, q[C].y)));
      clearAway(k, (p) => p.z > z0 - t && p.z < z1 + t && p.y > low);
      // tassels at its corners and along its hems
      for (const j of [0, C]) for (const i of [0, 3, 6, 9, 12, 15, 18]) { const q = pad[Math.min(pad.length - 1, i)][j]; tassel(k, q, R * 0.2, k.trunkAt(q), 'fringe', 'canopy'); }
      // its floor lies as high as the back under it comes, on two bolsters
      const m0 = new Vector3(0, topAt(0, mid), mid), skin = k.trunkAt(m0); let high = 0;
      for (const x of [0, 0.5, 1]) for (const z of [-1, -0.5, 0, 0.5, 1]) high = Math.max(high, new Vector3(x * W, topAt(x * W, mid + z * L), mid + z * L).sub(m0).dot(up));
      const o = m0.clone().addScaledVector(up, high + t * 3.2), S = (x: number, y: number, z: number) => o.clone().addScaledVector(X, x * W).addScaledVector(up, y * R).addScaledVector(ahead, z * L), M = (x: number, y: number, z: number) => new Matrix4().makeBasis(X, up, ahead).setPosition(S(x, y, z)), slab = (ch: string, x: number, y: number, z: number, w: number, h: number, d: number) => box(k.sink(ch), M(x, y, z), [w, h, d], skin);
      for (const x of [-0.74, 0.74]) { const g = [-1, -0.5, 0, 0.5, 1].map((z) => { const q = S(x, -0.03, z), y = topAt(q.x, q.z) + t; return { p: q.clone().setY((q.y + y) / 2), r: Math.max(t * 1.5, (q.y - y) / 2 + t) }; }), end = (z: number, e: { p: Vector3 }) => S(x, 0, z).setY(e.p.y); k.cord('cushion', [end(-1.05, g[0]), ...g.map((e) => e.p), end(1.05, g[4])], (f) => { const u = clamp(f * 6 - 1, 0, 3.999), i = Math.floor(u); return lerp(g[i].r, g[i + 1].r, u - i) * (f < 0.02 || f > 0.98 ? 0.6 : 1); }, skin, { cols: 12 }); }
      slab('wood', 0, 0, 0, W * 2.08, R * 0.07, L * 2.08);
      const H = 0.44, HH = 1.42, b = R * 0.035;
      // walls of wicker, lower where one gets in, a rail round them and posts at the corners
      slab('wicker', 0, H / 2, -1, W * 1.96, H * R, R * 0.06); slab('wicker', 0, H * 0.4, 1, W * 1.96, H * R * 0.8, R * 0.06); slab('wicker', -1, H * 0.4, 0, R * 0.06, H * R * 0.8, L * 1.96); slab('wicker', 1, H * 0.4, -0.62, R * 0.06, H * R * 0.8, L * 0.72); slab('wicker', 1, H * 0.4, 0.62, R * 0.06, H * R * 0.8, L * 0.72);
      const rail = (...q: [number, number, number][]) => k.cord('wood', q.map((e) => S(...e)), b, skin, { cols: 7 }), y1 = H * 0.82;
      rail([-1, H + 0.02, -1], [0, H + 0.05, -1], [1, H + 0.02, -1]); rail([-1, y1, 1], [0, y1 + 0.02, 1], [1, y1, 1]); rail([-1, y1, -1], [-1, y1, 0], [-1, y1, 1]); rail([1, y1, -1], [1, y1, -0.6], [1, y1, -0.27]); rail([1, y1, 1], [1, y1, 0.6], [1, y1, 0.27]);
      for (const z of [-0.27, 0.27]) { rail([1, 0, z], [1, 0.2, z], [1, y1 + 0.02, z]); k.bead('brass', S(1, y1 + 0.05, z), b * 1.7, skin, { rows: 6, cols: 8 }); }
      for (const x of [-1, 1]) for (const z of [-1, 1]) { rail([x, -0.05, z], [x * 1.02, HH * 0.5, z * 1.02], [x * 1.04, HH, z * 1.04]); for (const y of [H * 0.4, H]) hoop(k, 'rope', S(x * 1.01, y, z * 1.01), up, b * 1.15, b * 0.5, skin, 10); }
      // the roof: cloth over the posts, hanging in scallops, and a knob on it
      const n = 12, roof = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => { const v = (i / n) * 2 - 1, u = (j / n) * 2 - 1, e = Math.max(Math.abs(u), Math.abs(v)), hang = e > 0.84 ? 1 : 0, a = Math.abs(u) > Math.abs(v) ? v : u, f = hang ? 1 : e / 0.84; return S(u * (hang ? 1.17 / Math.max(Math.abs(u), 0.84) * (Math.abs(u) > 0.84 ? Math.abs(u) : 1) : 1.36) * (hang && Math.abs(u) <= 0.84 ? 1.16 : 1), HH + 0.04 + 0.34 * (1 - Math.pow(f, 1.5)) - (hang ? 0.15 + 0.05 * Math.abs(Math.cos(a * Math.PI * 3)) : 0), v * (hang ? 1.17 / Math.max(Math.abs(v), 0.84) * (Math.abs(v) > 0.84 ? Math.abs(v) : 1) : 1.36) * (hang && Math.abs(v) <= 0.84 ? 1.16 : 1)); }));
      k.cloth('canopy', roof, { off: 0, thick: t * 0.4, even: 0, hem: 'fringe', skin: () => skin, press: false });
      k.bead('brass', S(0, HH + 0.42, 0), [R * 0.07, R * 0.055, R * 0.07], skin, { rows: 7, cols: 12 }); k.spike('brass', [S(0, HH + 0.42, 0), S(0, HH + 0.52, 0), S(0, HH + 0.66, 0)], R * 0.035, skin, { cols: 8 });
      // cushions
      const soft = (v: Vector3) => { const m = Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) || 1; v.multiplyScalar(lerp(1, 1 / m, 0.45)); };
      ball(k.sink('cushion'), M(0, 0.11, -0.3).scale(new Vector3(W * 0.86, R * 0.1, L * 0.56)), skin, { rows: 8, cols: 18, warp: soft }); ball(k.sink('carpet'), M(0, 0.32, -0.8).scale(new Vector3(W * 0.8, R * 0.17, L * 0.13)), skin, { rows: 8, cols: 18, warp: soft });
      k.anchor('rider', { bone: k.skel.names[0], at: S(0, 0.22, -0.3), up, ahead, r: W * 0.6 });
      // two girths, and a ladder down its left side
      for (const z of [mid - L * 0.72, mid + L * 0.74]) { const s = k.strap('strap', new Vector3(0, by - 0.03, z), Z, { wide: R * 0.13, thick: t, off: (p) => (p.y > low ? t * 1.7 : t * 0.4), lie: true }); for (const f of [0.36, 0.64]) { const q = s[Math.round(s.length * f)]; buckle(k, 'brass', { p: q.p, n: q.n }, R * 0.17, new Vector3().crossVectors(Z, q.n), k.trunkAt(q.p)); } }
      const side = (y: number, z: number, off: number) => { const p = k.flesh.hit([0, y, z], [1, 0, 0], 2, true); return new Vector3((p ? Math.abs(p.x) : R) + off, y, z); }, wideY = by - R * 0.3, far = side(wideY, mid, 0).x, from = S(1.03, 0, 0), drop = from.y - (wideY - R * 0.75), at = (f: number, z: number) => { const y = from.y - f * drop, p = side(Math.max(y, wideY), mid, 0); return new Vector3(Math.max(lerp(from.x, far, smoothstep(0, 0.35, f)), y < wideY ? far : p.x) + t * 3.4, y, mid + z * R * 0.17); };
      for (const z of [-1, 1]) k.cord('rope', Array.from({ length: 9 }, (_, i) => at(i / 8, z)), R * 0.022, (p) => k.trunkAt(p), { cols: 6 });
      for (let i = 1; i <= 7; i++) { const f = i / 7.4, a = at(f, -1.25), e = at(f, 1.25); k.cord('wood', [a, a.clone().lerp(e, 0.5), e], R * 0.027, k.trunkAt(a), { cols: 6 }); for (const z of [-1, 1]) k.bead('rope', at(f, z), R * 0.036, k.trunkAt(a), { rows: 5, cols: 7 }); }
    },
  },
  {
    id: 'longneck-garland', label: 'Climbing roses', about: 'Wound round its neck from the shoulders to the ears. It took a whole morning, and it ate the first one.', slot: 'neck',
    channels: { vine: { kind: 'braid', color: '#4f7a3a' }, leaf: { kind: 'cloth', color: '#6fa04a' }, rose: { kind: 'cloth', color: '#e25a6a' }, pale: { kind: 'cloth', color: '#f7e2c8' }, heart: { kind: 'knit', color: '#f0b93a' } },
    build(k) {
      const { c, way, f } = backbone(k), hs = B(k).hs, turns = 2.7, at = (u: number) => { const v = lerp(f.Chest + 0.03, f.Head - 0.032, u), q = onHide(k, c(v), way(v), 110 + u * turns * 360, 1) ?? { p: c(v), n: Y, d: way(v) }; return q; }, n = 84, line = Array.from({ length: n + 1 }, (_, i) => at(i / n)), r = 0.0062 * lerp(0.75, 1.15, B(k).w);
      for (const o of [0, 1]) k.cord('vine', line.map((q, i) => q.p.clone().addScaledVector(q.n, r * (0.9 + 0.7 * Math.sin(i * 0.9 + o * Math.PI))).addScaledVector(q.d, r * 0.9 * Math.cos(i * 0.9 + o * Math.PI))), r * 0.72, k.skinAt, { cols: 5 });
      const m = 19, big = r * 5.4 * lerp(1, hs / 1.18, 0.3);
      for (let i = 0; i < m; i++) {
        const u = (i + 0.4) / m, q = at(u), z = big * lerp(1.1, 0.72, u) * (0.82 + 0.36 * hash(i * 3.3)), skin = k.skinAt(q.p), g = at(u + 0.5 / m), gs = k.skinAt(g.p), along = at(Math.min(1, u + 0.012)).p.sub(q.p).normalize();
        bloom(k, q.p.clone().addScaledVector(q.n, r * 1.7), q.n.clone().addScaledVector(along, 0.3 * (hash(i) - 0.5)).normalize(), z, i % 3 === 1 ? 'pale' : 'rose', 'heart', skin, i % 3 === 1 ? 7 : 6);
        for (const s of [1, -1]) k.lock(g.p.clone().addScaledVector(g.n, r), g.d.clone().multiplyScalar(s).addScaledVector(g.n, 0.55).addScaledVector(along, 0.5), { len: z * 1.25, wide: z * 0.36, thick: 0.16, belly: 0.4, skin: gs, sink: 'leaf', flat: along, points: 4 });
      }
    },
  },
  {
    id: 'longneck-bridle', label: 'Rope bridle', about: 'Soft rope, three tassels and very long reins. It goes where it likes; the reins are for company.', slot: 'face',
    channels: { rope: { kind: 'braid', color: '#d9b26a' }, knot: { kind: 'leather', color: '#6b3a24' }, brass: { kind: 'metal', color: '#c9973f' }, red: { kind: 'knit', color: '#c23f36' }, blue: { kind: 'knit', color: '#2f7f94' } },
    build(k) {
      const b = B(k), hs = b.hs, N = 28, a0 = k.on('Head'), a1 = k.on('Jaw'), on = (low: number): Skin => skinMix(new Float32Array(a0.length), a0, a1, low), q = b.skull, r = 0.0042 * hs, zt = q.top[q.top.length - 1].z, z = lerp(q.eye[2], zt, 0.42), nose = muzzleRing(b, z, r * 0.8, N);
      sweep(k.sink('rope'), nose.map((e) => e.p), r, (_p, f) => on(nose[Math.round(f * N) % N].low), { closed: true, cols: 7 });
      sweep(k.sink('red'), muzzleRing(b, z - 0.009, r * 0.6, N).map((e) => e.p), r * 0.7, (_p, f) => on(nose[Math.round(f * N) % N].low), { closed: true, cols: 6 });
      // over the crown behind the eyes and under the throat
      const nrm = new Vector3(0, 0.3, 1).normalize(), s = k.strap('rope', b.H(0, -0.004, 0.006), nrm, { wide: r * 2.1, thick: r * 1.5, round: true, limbs: true, lie: true, of: k.only('Head', 'Jaw'), skin: (p) => on(0.8 * smoothstep(b.H(0, -0.02, 0)[1], b.H(0, -0.06, 0)[1], p.y)) }), n = s.length;
      const top = s[0], bow_ = (p: Vector3) => { const e = k.flesh.onto(p); return e.p.addScaledVector(e.n, r * 0.9); }, brow = b.H(0, q.top[1].y + q.top[1].up, q.eye[2] - 0.004), front = k.flesh.hit([0, brow[1] - 0.02 * hs, brow[2]], [0, 1, 0]) ?? new Vector3(...brow);
      k.cord('rope', [top.p, bow_(top.p.clone().lerp(front, 0.5).add(new Vector3(0, 0.01, 0))), front.clone().addScaledVector(Y, r), bow_(front.clone().lerp(nose[0].p, 0.5).add(new Vector3(0, 0.01, 0))), nose[0].p], r * 0.85, a0, { cols: 6 });
      k.sides((d) => {
        const i = d > 0 ? Math.round(N * 0.235) : N - Math.round(N * 0.235), e = nose[i], g = s[Math.round(n * (d > 0 ? 0.24 : 0.76))], m = bow_(e.p.clone().lerp(g.p, 0.5)), sk = on(0.3);
        m.y = Math.min(m.y, b.H(0, q.eye[1] - q.eyeR * 1.5, 0)[1]); const l = k.flesh.hit([0, m.y, m.z], [d, 0, 0]); if (l) m.x = l.x + d * r;
        k.cord('rope', [e.p, m, g.p], r * 0.85, sk, { cols: 6 });
        for (const v of [e.p, g.p]) k.bead('knot', v, r * 1.9, sk, { rows: 6, cols: 9 });
        const o = e.p.clone().add(new Vector3(d * r * 1.6, -r * 2.6, 0)); hoop(k, 'brass', o, X, r * 2.3, r * 0.62, sk, 14);
        // the reins lie along the neck and meet over the shoulders
        const { c, way, f } = backbone(k), path = [0.9, 0.82, 0.74, 0.62, 0.5, 0.38, 0.26, 0.14, 0.03].map((u, j) => { const v = lerp(f.Chest + 0.02, f.Head, u), h = onHide(k, c(v), way(v), lerp(0, 86, Math.pow(j / 8, 1.15)), d) ?? { p: c(v), n: Y }; return h.p.clone().addScaledVector(h.n, r * 1.1); });
        const first = path[0], o1 = o.clone().add(new Vector3(0, -r * 1.6, 0)), hang = [0.35, 0.7].map((u) => { const v = o1.clone().lerp(first, u), l = k.flesh.hit([0, v.y, v.z], [d, 0, 0]); if (l) v.x = d * Math.max(Math.abs(v.x), Math.abs(l.x) + r * 1.3); return v; }), h1 = on(0.2);
        k.cord('rope', [o1, ...hang, ...path], r * 0.8, (p) => (p.z > first.z ? h1 : k.skinAt(p)), { cols: 6 });
        for (const w of [0.4, 0.9]) { const v = g.p.clone().add(new Vector3(d * r * 1.5, -r * (1.5 + 3 * w), 0)); if (w < 0.5) tassel(k, v, r * 8, sk, 'brass', 'blue'); }
      });
      const { c, way, f } = backbone(k), v = f.Chest + 0.02 + 0.03 * (f.Head - f.Chest), e = onHide(k, c(v), way(v), 90);
      if (e) { k.bead('knot', e.p.clone().addScaledVector(e.n, r * 1.2), r * 2.4, k.skinAt(e.p), { rows: 6, cols: 10 }); for (const d of [-1, 1]) { const a = e.p.clone().addScaledVector(e.n, r * 1.5), p = onHide(k, c(v - 0.012), way(v - 0.012), 74, d); if (p) { const z1 = p.p.clone().addScaledVector(p.n, r * 1.4); k.cord('rope', [a, a.clone().lerp(z1, 0.5).addScaledVector(e.n, r * 0.8), z1], r * 0.75, k.skinAt(e.p), { cols: 6 }); tassel(k, z1.clone().add(new Vector3(d * r, 0, 0)), r * 7, k.skinAt(p.p), 'brass', 'red'); } } }
      tassel(k, front.clone().add(new Vector3(0, r * 2.4, r * 2.6)), r * 7.5, a0, 'brass', 'red');
    },
  },
  {
    id: 'longneck-rings', label: 'Neck rings', about: 'Gold and enamel, one for each year it has carried the bell.', slot: 'neck',
    channels: { gold: { kind: 'metal', color: '#d8a53c' }, enamel: { kind: 'plastic', color: '#2f7f94' }, red: { kind: 'plastic', color: '#b8402f' }, dark: { kind: 'metal', color: '#5a4324' } },
    build(k) {
      const { c, way, f } = backbone(k), n = 9, a = f.Neck2, z = lerp(f.Neck4, f.Neck5, 0.5), step = c(a).distanceTo(c(z)) / (n - 1), ch = ['gold', 'enamel', 'gold', 'gold', 'red', 'gold', 'gold', 'enamel', 'gold'];
      let s: { p: Vector3; n: Vector3 }[] = [];
      for (let i = n - 1; i >= 0; i--) { const v = lerp(a, z, i / (n - 1)); s = k.strap(ch[i], c(v), way(v), { wide: step * 0.94, thick: step * 0.42, round: true, lie: true, skin: k.neckAt }); if (ch[i] === 'gold' && i % 3 === 0) for (let j = 0; j < 12; j++) { const q = s[Math.round((j / 12) * s.length) % s.length]; stud(k, 'dark', q, step * 0.2, step * 0.14, k.neckAt(q.p)); } }
      const q = s[s.length >> 1], skin = k.neckAt(q.p), r = step * 1.25, p = clearOf(k, q.p.clone().add(new Vector3(0, -r * 0.6, r * 0.2)), r * 1.15);
      hoop(k, 'dark', q.p.clone().lerp(p, 0.45), X, r * 0.42, r * 0.12, skin, 10); jingle(k, p, r, skin, 'gold', 'dark');
    },
  },
];

registerSpecies({
  id: ID,
  label: 'Longneck',
  about: 'Dinosaurs on four pillars with a neck to fetch the top of a tree and a tail to keep the rest away.',
  group: 'old',
  plan: 'quadruped',
  scale: 9.5,
  sliders: {
    head: { label: 'Head', min: 0.7, max: 2 },
    eyes: { label: 'Eyes', min: 0.8, max: 1.5 },
    neck: { label: 'Neck', min: 0.45, max: 1.4 },
    rise: { label: 'How upright the neck is', min: 0.3, max: 1.55 },
    trunk: { label: 'Length', min: 0.8, max: 1.25 },
    bulk: { label: 'Bulk', min: 0.65, max: 1.3 },
    legs: { label: 'Legs', min: 0.6, max: 1.25 },
    shoulders: { label: 'Shoulders over the hips', min: 0.88, max: 1.4 },
    tail: { label: 'Tail', min: 0.5, max: 1.6 },
    whip: { label: 'How thin the tail runs out', min: 0.6, max: 1.6 },
    spines: { label: 'Spines and studs', min: 0, max: 1.4 },
    claws: { label: 'Thumb claw', min: 0.4, max: 1.6 },
  },
  options: {
    nose: { label: 'Nose', values: ['smooth', 'arched'] },
    back: { label: 'Back', values: ['smooth', 'crest', 'studs', 'forked'] },
    mask: { label: 'Mask', values: ['none', 'band'] },
    egg: { label: 'Egg to hatch from', values: ['none', 'shell'] },
  },
  patterns: ['saddled', 'banded', 'barred', 'toothed', 'patched', 'spotted', 'plain'],
  colors: { coat: '#7f9c86', back: '#4c6f6a', light: '#b9c79a', belly: '#efe6c2', mark: '#33504f', rim: '#a9c29a', ink: '#1f2a2c', foot: '#59685f', spine: '#d08a4a', egg: '#dfe6da', speck: '#6f8a86', horn: '#b9a684', eyes: '#c9852e', mouth: '#a8565a', throat: '#4a2028' },
  breeds: {
    longneck: { label: 'Longneck', about: 'As long as three buses and in no more of a hurry.' },
    whiptail: { label: 'Whip-tail', about: 'Low, slender and very long; the last third of it is a whip that cracks.', size: 1.05, body: { neck: 1.12, rise: 0.42, bulk: 0.84, trunk: 1.1, tail: 1.5, whip: 1.6, legs: 0.9, shoulders: 0.94, head: 0.88, spines: 0.9 }, options: { back: 'crest', mask: 'band' }, pattern: 'barred', colors: { coat: '#d49a56', back: '#9a5b3c', light: '#ecc98a', belly: '#f8ebc8', mark: '#4a3040', rim: '#f0c27a', foot: '#8a5f4a', spine: '#c8452e', eyes: '#e8b93a' } },
    highshoulder: { label: 'High-shouldered', about: 'Forelegs like towers, a neck like a crane, and a nose it can be heard with from the next valley.', size: 1.2, body: { shoulders: 1.32, neck: 1.18, rise: 1.36, legs: 1.05, tail: 0.68, trunk: 0.95, bulk: 0.92, head: 1.02, spines: 0 }, options: { nose: 'arched' }, pattern: 'patched', colors: { coat: '#dfb878', back: '#b98248', light: '#edd6a4', belly: '#f7ecd0', mark: '#8d4f30', rim: '#f0dcae', foot: '#6f4c3a', spine: '#8d4f30', eyes: '#5a3a24' } },
    armoured: { label: 'Armoured', about: 'Shorter in the neck, broad in the beam, with bone set in its hide like cobbles.', size: 0.62, body: { neck: 0.76, rise: 0.95, bulk: 1.22, legs: 0.84, tail: 0.86, whip: 0.7, head: 1.12, spines: 1.15 }, options: { back: 'studs' }, pattern: 'toothed', colors: { coat: '#b7785a', back: '#6a4a4c', light: '#dcab80', belly: '#f0d9b4', mark: '#4e3640', rim: '#e09a62', foot: '#4c3a3c', spine: '#d9c39a', eyes: '#e0a83a' } },
    spined: { label: 'Spined neck', about: 'Two rows of spines like a pair of combs. Nobody has bitten it in the neck twice.', size: 0.5, body: { neck: 0.88, rise: 0.9, bulk: 0.86, tail: 1.12, whip: 1.25, legs: 0.96, head: 1.14, spines: 1.15 }, options: { back: 'forked', mask: 'band' }, pattern: 'banded', colors: { coat: '#8a6f9c', back: '#4f3f68', light: '#c9a8b8', belly: '#f0dcd2', mark: '#2e2444', rim: '#d99ab0', foot: '#4a3e54', spine: '#ee9a3e', horn: '#f0b860', eyes: '#f2c43a' } },
    dwarf: { label: 'Island dwarf', about: 'Big once. Then the sea rose, the island shrank and so did he.', size: 0.24, body: { neck: 0.72, rise: 1.1, bulk: 1.2, legs: 0.66, tail: 0.72, trunk: 0.9, head: 1.5, eyes: 1.12, spines: 0.8 }, options: { back: 'crest' }, clips: { Jump: HOP }, pattern: 'spotted', colors: { coat: '#4fa08a', back: '#2f6f74', light: '#a9d29a', belly: '#f4edc0', mark: '#e9a23b', rim: '#2f6f74', foot: '#2f5358', spine: '#e4603a', eyes: '#e4603a' } },
    hatchling: { label: 'Hatchling', about: 'It weighs as much as a dog, and will not for long.', size: 0.1, body: { neck: 0.62, rise: 1.2, bulk: 0.95, legs: 0.82, tail: 0.62, trunk: 0.86, head: 2, eyes: 1.4, spines: 0, claws: 0.6 }, options: { egg: 'shell' }, clips: { Jump: HOP, ...EGGS }, pattern: 'saddled', colors: { coat: '#a9c08a', back: '#6f9a80', light: '#d6d8a4', belly: '#f8f0d2', mark: '#4f7a70', rim: '#c9d69a', foot: '#8a9a80', eyes: '#8a5a2e' } },
  },
  jawOpen: OPEN,
  wear: GEAR,
  channels: EGG_LOOKS,
  manner: { neck: 0, head: 0, tail: 0, tailRun: 4, wag: 5, wagRate: 0.3 },
  skeleton,
  flesh,
  fur: null,
  paint,
  parts,
  gaits: GAIT,
  // (its head is too far off to lunge with, and what it weighs is what it fights with)
  clips: { ...OWN, ...fights(['Bite', 'Stamp']), Canter: null, Jump: null },
  fine: (_x, _y, z, k) => (z > k.j('Head')[2] - 0.02 ? 1.9 : 1),
});
