import { Matrix4, Vector3 } from 'three';
import { Skin } from '../core/bones';
import { addGrid, MeshBuilder, Sink, sweep, SweepOpts } from '../core/builder';
import { clamp, hash, lerp, smoothstep, TAU } from '../core/math';
import { ball } from '../core/prims';
import { Flesh, FleshMesh } from './flesh';
import { otherSide, Skel, V3 } from './skel';
import type { ChannelLook, Traits } from './types';

/** A `lathe` profile written from the top down, turned round: from the bottom up its outside is its outside (the other way it is shaded as an inside, dark). */
export const turned = (p: [number, number][]): [number, number][] => [...p].reverse();
export const v3 = (p: V3 | Vector3): Vector3 => (Array.isArray(p) ? new Vector3(...p) : p.clone());
const DEG = Math.PI / 180;

/** The looks of what every animal may have; a species' own `channels` go over them. Colours are its `colors` by name, or a hex. */
export const CHANNELS: Record<string, ChannelLook> = {
  eyeWhite: { kind: 'eye', color: '#f6f1e4' },
  iris: { kind: 'eye', color: 'eyes' },
  pupil: { kind: 'eye', color: '#17120f' },
  glint: { kind: 'glow', color: '#ffffff' },
  claw: { kind: 'leather', color: '#4a4038' },
  hoof: { kind: 'leather', color: '#3d342d' },
  horn: { kind: 'leather', color: '#b9a684' },
  tooth: { kind: 'plastic', color: '#f3ead2' },
  tongue: { kind: 'skin', color: '#d9737a' },
  nose: { kind: 'rubber', color: '#2c2422' },
};

export interface Anchor {
  bone: string;
  at: Vector3;
  up: Vector3;
  ahead: Vector3;
  /** How big things are there: the half width of the head for a hat, of the neck for a collar. */
  r: number;
}
export interface EyeOptions {
  /** Where the left eye's middle is; the other is its mirror image. */
  at: V3;
  r: number;
  /** Which way the left one looks out of the head: [0.5, 0, 1] ahead and a little out, [1, 0, 0.2] sideways. */
  dir: V3;
  /** How much of the ball the coloured part takes, 0 to 1 (0.6), and the pupil of that (0.5). */
  iris?: number;
  pupil?: number;
  /** A round pupil, an upright slit (a cat's), or a level bar (a goat's, a horse's). */
  shape?: 'round' | 'slit' | 'bar';
  /** How far the upper lid is down as it stands, degrees from wide open (0): 20 is calm, 40 is sleepy. */
  lid?: number;
  /** The lid's line tipped towards the nose, degrees: on eyes that look ahead over 0 looks meek and under 0 grim (look at it on eyes at the sides). */
  slant?: number;
  /** The dark line round the eye: how wide, in eye radii (0.22), 0 for none. */
  rim?: number;
  glint?: number;
  /** Its bones; for a species with eyes of its own names. */
  bone?: string;
  lidBone?: string;
}
export interface EarOptions {
  /** The left ear: from its root to its tip, three points or more. */
  line: V3[];
  /** Which way it opens. */
  face: V3;
  /** Its half width along it (0 the root, 1 the tip); a number is the widest of a pointed ear. */
  wide: number | ((v: number) => number);
  /** How deep it is cupped, as a share of its width (0.6). */
  cup?: number;
  thick?: number;
  bones?: string[];
  rows?: number;
}
export interface LockOptions {
  len: number;
  wide: number;
  /** How thick against how wide (0.35). */
  thick?: number;
  /** How far it bends down on its way, in its own lengths. */
  droop?: number;
  /** Bends to the side, in its own lengths. */
  curl?: number;
  /** The way across it (default: along the skin). */
  flat?: V3 | Vector3;
  skin?: Skin | ((p: Vector3) => Skin);
  points?: number;
  /** A sink or a channel of its own in place of the coat's. */
  sink?: string;
  on?: string;
  /** Its widest place, 0 to 1 along it (0.3). */
  belly?: number;
}
export interface RingPoint {
  p: Vector3;
  n: Vector3;
}
/** Some of the forms of a body (`Kit.only`). */
export type Forms = Flesh['forms'];
export interface RingOptions {
  /** Measured on these alone: a tail without the thigh beside it, one leg without the other. */
  of?: Forms;
  /** Measured from this far outside inwards, so that a ring round a muzzle lies over the gap of the mouth. */
  shut?: number;
  /** Not measured at all, but a circle of this half width: round what is drawn as a mesh of its own, which the flesh does not know (a mouse's tail). */
  tube?: number;
}
/** A point of an edge of cloth, and the bones that move it. */
export interface Seam {
  p: Vector3;
  skin: Skin;
}
/** One lock, spine or feather of the animal that is being dressed: its vertices, its root, how long it is, the vertex furthest from the root; `gone` once it lies in the skin under cloth. */
interface Strand {
  s: Sink;
  from: number;
  to: number;
  at: Vector3;
  len: number;
  tip: number;
  gone: boolean;
}
/** What gives way under cloth, by what it is tagged (`Spot.on`): hair of every kind, spines, and of the feathers those that lie on the body. */
export const HAIR = new Set('lock fur fluff tuft mane mane1 mane2 mane3 brush ruff beard breech bristle earFur earHair crest flag hairLock tassel fan spine tip fringe hackle'.split(' ')), PLUMES = new Set('body hackle fluff saddle collar head crest beard ruff ruffle bustle aigrette'.split(' '));

/** Channels of a head that a hat does not mind (`Kit.crown`). */
const SOFT = new Set('eyeWhite iris pupil glint lash whisker hair tooth tongue nose nostril mouth'.split(' '));

/** What a species and what an animal wears are drawn with: the body as it stands, meshes to draw into, and the usual pieces. */
export class Kit {
  mesh = new MeshBuilder();
  /** Which vertices of the coat's extra meshes are what (`Spot.on`), and where their colour is taken from if not where they are. */
  tags: { sink: string; from: number; to: number; on: string; at: Vector3 | null; tip: number }[] = [];
  /** Dark lines round the eyes, for the paint. */
  rims: { at: V3; r: number; wide: number }[] = [];
  anchors: Record<string, Anchor> = {};
  /** The skin as it was meshed (not there yet in `flesh`). */
  skinMesh: FleshMesh | null = null;

  constructor(public skel: Skel, public flesh: Flesh, public traits: Traits, public detail = 1) {}

  /** A slider, 1 where nothing is said. */
  b(name: string): number {
    return this.traits.body[name] ?? 1;
  }
  opt(name: string): string {
    return this.traits.options[name] ?? '';
  }
  j(name: string): V3 {
    return this.skel.j(name);
  }
  /** Points from a joint, their distances times `scale`: `const h = k.local('Head', k.b('head')); h(0, 0.05, 0.1)`. */
  local(bone: string, scale = 1): (x: number, y: number, z: number) => V3 {
    const j = this.j(bone);
    return (x, y, z) => [j[0] + x * scale, j[1] + y * scale, j[2] + z * scale];
  }
  /** Columns of a grid by how fine the animal is built. */
  n(cols: number): number {
    return Math.max(4, Math.round(cols * Math.sqrt(clamp(this.detail, 0.2, 2))));
  }
  sink(channel: string): Sink {
    return this.mesh.sink(channel);
  }
  /** All of it to one bone. */
  on(bone: string): Skin {
    return this.skel.skin({ [bone]: 1 });
  }
  /** The bones that move the skin at a point: for what lies on it. */
  skinAt = (p: Vector3): Skin => this.flesh.weigh(p.x, p.y, p.z).skin.slice();
  trunkAt = (p: Vector3): Skin => this.flesh.weigh(p.x, p.y, p.z, undefined, undefined, true).skin.slice();
  /** For what is worn round the neck: as `trunkAt`, with the head's share given to the neck's last bone, so that a collar does not go along with a chin that is near it. */
  neckAt = (p: Vector3): Skin => {
    const own = this.throat().of, s = own ? this.flesh.weigh(p.x, p.y, p.z, undefined, own).skin.slice() : this.trunkAt(p), { neck, head } = this.skel.roles, to = neck[neck.length - 1];
    if (to) { const i = this.skel.index[to]; for (let b = 0; b < this.skel.names.length; b++) if (b !== i && s[b] && this.skel.isUnder(this.skel.names[b], head)) (s[i] += s[b]), (s[b] = 0); }
    return s;
  };
  /** What a band round the neck is measured on (`ring`, `strap`): nothing said, as for any band round the trunk, or the neck's own flesh where the species has drawn it as a limb. */
  throat(): RingOptions {
    if (this.gullet) return this.gullet;
    const ix = new Set(this.skel.roles.neck.map((b) => this.skel.index[b])), o = this.flesh.forms.some((q) => q.group && q.bones.some((b) => ix.has(b))) ? { of: this.only(...this.skel.roles.neck) } : {};
    if (this.skinMesh) this.gullet = o;
    return o;
  }
  private gullet: RingOptions | null = null;
  /** Along a chain of bones, by how far along a line through their joints a point is. */
  chain(bones: string[]): (p: Vector3) => Skin {
    const at = bones.map((b) => this.skel.at[this.skel.index[b]]);
    return (p) => {
      const w: Record<string, number> = {};
      let left = 1;
      for (let i = 0; i < bones.length - 1; i++) {
        const d = at[i + 1].clone().sub(at[i]), l = d.length() || 1, t = p.clone().sub(at[i + 1]).dot(d) / l, v = smoothstep(-0.3 * l, 0.3 * l, t);
        w[bones[i]] = (w[bones[i]] ?? 0) + left * (1 - v);
        left *= v;
      }
      w[bones[bones.length - 1]] = left;
      return this.skel.skin(w);
    };
  }
  /** Twice: for the left (`s` 1) and the right (-1) side; `side` is what the names of its bones begin with. */
  sides(draw: (s: 1 | -1, side: 'Left' | 'Right') => void): void {
    draw(1, 'Left');
    draw(-1, 'Right');
  }
  /** What is drawn has the coat's colours where it is (or all of it those at `at`, with its end `tip` times as light). `on` is what the paint is told it is (`Spot.on`). */
  coat(on: string, draw: (sink: Sink) => void, at: V3 | Vector3 | null = null, tip = 1, sink = 'coat'): void {
    const s = this.sink(sink), from = s.count;
    draw(s);
    // (a lock takes the light as the skin under it does, or the pen finds an edge on every one of a thousand)
    if (at && on !== 'lid') {
      const r = v3(at), n = this.flesh.normal(r.x, r.y, r.z, new Vector3()), m = new Vector3();
      for (let i = from; i < s.count; i++) { m.set(s.nor[i * 3], s.nor[i * 3 + 1], s.nor[i * 3 + 2]).multiplyScalar(0.34).addScaledVector(n, 0.66).normalize(); s.nor[i * 3] = m.x; s.nor[i * 3 + 1] = m.y; s.nor[i * 3 + 2] = m.z; }
    }
    this.tags.push({ sink, from, to: s.count, on, at: at && v3(at), tip });
  }

  /** Both eyes, with their lids on the lid bones. */
  eye(o: EyeOptions): void {
    const iris = o.iris ?? 0.6, pupil = o.pupil ?? 0.5, shape = o.shape ?? 'round', grow = 1 + 0.12 * this.traits.toon, r = o.r * grow, lid = o.lid ?? 12;
    const bone = o.bone ?? this.skel.roles.eye ?? 'Eye', lidB = o.lidBone ?? this.skel.roles.lid ?? 'Lid', cols = this.n(20);
    const dir = v3(o.dir).normalize(), ax = new Vector3(0, 1, 0).cross(dir).normalize();
    if (lidB === this.skel.roles.lid) this.skel.lidAxis = [ax.x, ax.y, ax.z];
    this.sides((s, side) => {
      const c = new Vector3(o.at[0] * s, o.at[1], o.at[2]), z = new Vector3(dir.x * s, dir.y, dir.z), x = new Vector3(0, 1, 0).cross(z).normalize(), y = new Vector3().crossVectors(z, x), skin = this.on(side + bone);
      const at = (a: number, q: number, R: number, out: Vector3) => out.copy(c).addScaledVector(z, Math.cos(a) * R).addScaledVector(x, Math.sin(a) * Math.cos(q) * R).addScaledVector(y, Math.sin(a) * Math.sin(q) * R);
      const cap = (channel: string, R: number, from: (q: number) => number, to: (q: number) => number, rows: number, c2 = cols) => {
        const P = new Float32Array((rows + 1) * c2 * 3), H = new Float32Array(P.length), p = new Vector3();
        for (let i = 0; i <= rows; i++) for (let k = 0; k < c2; k++) { const q = (k / c2) * TAU, a = lerp(from(q), to(q), i / rows), n = (i * c2 + k) * 3; at(a, q, R, p); P.set([p.x, p.y, p.z], n); H.set([p.x - c.x, p.y - c.y, p.z - c.z], n); }
        addGrid(this.sink(channel), rows + 1, c2, P, () => skin, { closed: true, hint: H });
      };
      const big = iris * 1.25, small = (q: number) => {
        const w = big * pupil, cq = Math.abs(Math.cos(q)), sq = Math.abs(Math.sin(q));
        // (a slit is as high as the iris and a quarter as wide)
        if (shape === 'round') return w;
        const [a, b] = shape === 'slit' ? [w * 0.42, big * 0.86] : [big * 0.8, w * 0.55];
        return 1 / Math.sqrt((cq / a) ** 2 + (sq / b) ** 2);
      };
      cap('eyeWhite', r, () => big * 0.9, () => 2.5, 7);
      cap('iris', r * 1.012, (q) => small(q) * 0.85, () => big, 4);
      cap('pupil', r * 1.024, () => 0, small, 4);
      const g = o.glint ?? 0.24;
      if (g > 0) {
        const gp = at(big * 0.62, 118 * DEG * (s > 0 ? 1 : 1), r * 1.0, new Vector3());
        // (flat on the eye: a ball of light would shine through a lid that is shut)
        const out = gp.clone().sub(c).normalize(), gx = new Vector3(0, 1, 0).cross(out).normalize(), gy = new Vector3().crossVectors(out, gx), w0 = Math.min(0.6, g), pts = 10, P = new Float32Array(4 * pts * 3), H = new Float32Array(P.length), p = new Vector3();
        for (let i = 0; i < 4; i++) for (let j = 0; j < pts; j++) { const a = (w0 * i) / 3, q = (j / pts) * TAU; p.copy(c).addScaledVector(out, Math.cos(a) * r * 1.036).addScaledVector(gx, Math.sin(a) * Math.cos(q) * r * 1.036).addScaledVector(gy, Math.sin(a) * Math.sin(q) * r * 1.036); P.set([p.x, p.y, p.z], (i * pts + j) * 3); H.set([out.x, out.y, out.z], (i * pts + j) * 3); }
        addGrid(this.sink('glint'), 4, pts, P, () => skin, { closed: true, hint: H });
      }
      // the lid: a shell over the top of the ball, its front edge `lid` degrees down from wide open
      const ls = this.on(side + lidB), R = r * 1.09, rows = this.n(12), lc = this.n(16), open = 62 - lid, slant = (o.slant ?? 0) * DEG;
      this.coat('lid', (sink) => {
        const P = new Float32Array((rows + 1) * (lc + 1) * 3), H = new Float32Array(P.length), p = new Vector3();
        for (let i = 0; i <= rows; i++)
          for (let k = 0; k <= lc; k++) {
            // from one corner of the eye over its front to the other, and from the edge back over the top
            const w = ((k / lc) * 2 - 1) * 86 * DEG, e = lerp(open, 178, Math.pow(i / rows, 0.8)) * DEG, n = (i * (lc + 1) + k) * 3, u = Math.sin(w), f = Math.cos(w), thick = i === 0 ? 0.985 : 1, tilt = -u * Math.tan(slant) * s * (1 - i / rows);
            p.copy(c).addScaledVector(x, u * R * thick).addScaledVector(z, f * Math.cos(e + tilt) * R * thick).addScaledVector(y, f * Math.sin(e + tilt) * R * thick);
            P.set([p.x, p.y, p.z], n);
            H.set([p.x - c.x, p.y - c.y, p.z - c.z], n);
          }
        addGrid(sink, rows + 1, lc + 1, P, () => ls, { hint: H });
      }, [o.at[0] * s + dir.x * s * r * 0.5, o.at[1] + r * 1.4, o.at[2] + dir.z * r * 0.5]);
      const rim = o.rim ?? 0.22;
      // (an eye without a rim is one too, for whoever looks for eyes: the paint makes nothing of so little)
      this.rims.push({ at: [c.x, c.y, c.z], r, wide: Math.max(rim, 0.002) * r });
    });
  }

  /** Both ears: a cupped shell on the ear bones, its back painted as 'ear' and its inside as 'earIn'. One `only`, for a torn or a lopped pair. */
  ear(o: EarOptions, only?: 'Left' | 'Right'): void {
    const rows = o.rows ?? 9, cols = this.n(10), cup = o.cup ?? 0.6, w = typeof o.wide === 'number' ? (v: number) => (o.wide as number) * Math.pow(Math.sin(Math.PI * Math.pow(clamp(0.16 + 0.84 * v, 0, 1), 0.8)), 0.75) : o.wide, thick = o.thick ?? 0.008;
    const names = o.bones ?? this.skel.roles.ears;
    this.sides((s, side) => {
      if (only && only !== side) return;
      const line = o.line.map((p) => new Vector3(p[0] * s, p[1], p[2])), face = new Vector3(o.face[0] * s, o.face[1], o.face[2]).normalize(), skin = names.length ? this.chain(names.map((n) => side + n)) : () => this.on(this.skel.roles.head);
      const along = curve(line), t = new Vector3(), x = new Vector3(), f = new Vector3(), p = new Vector3();
      for (const inner of [false, true])
        this.coat(inner ? 'earIn' : 'ear', (sink) => {
          const P = new Float32Array((rows + 1) * (cols + 1) * 3), H = new Float32Array(P.length);
          for (let i = 0; i <= rows; i++) {
            const v = i / rows, c = along(v);
            t.copy(along(Math.min(1, v + 0.03))).sub(along(Math.max(0, v - 0.03))).normalize();
            x.crossVectors(t, face).normalize();
            f.crossVectors(x, t).normalize();
            for (let k = 0; k <= cols; k++) {
              const u = (k / cols) * 2 - 1, W = w(v), deep = W * cup * (1 - 0.35 * v), n = (i * (cols + 1) + k) * 3;
              // the edges come forward, the middle lies back
              p.copy(c).addScaledVector(x, W * Math.sin(u * 1.35) / Math.sin(1.35)).addScaledVector(f, deep * (1 - Math.cos(u * 1.35)) * 1.2 + (inner ? thick * (1 - u * u) * (1 - v * 0.6) : -thick * (1 - u * u) * (1 - v * 0.6)));
              P.set([p.x, p.y, p.z], n);
              const g = inner ? 1 : -1;
              H.set([f.x * g, f.y * g, f.z * g], n);
            }
          }
          addGrid(sink, rows + 1, cols + 1, P, (i) => skin(along(i / rows)), { hint: H });
        });
    });
  }

  /** One lock of fur, a feather's plainest form, a tuft: rooted at a point, going `dir`, ending in a point. It has the coat's colour at its root. */
  lock(root: V3 | Vector3, dir: V3 | Vector3, o: LockOptions): void {
    const a = v3(root), d = v3(dir).normalize(), n = o.points ?? 5, side = o.flat ? v3(o.flat).normalize() : new Vector3(0, 1, 0).cross(d);
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
    side.normalize();
    const pts = Array.from({ length: n + 1 }, (_, i) => { const v = i / n; return a.clone().addScaledVector(d, o.len * v).addScaledVector(new Vector3(0, -1, 0), (o.droop ?? 0) * o.len * v * v).addScaledVector(side, (o.curl ?? 0) * o.len * v * v); });
    const skin = o.skin ?? this.skinAt(a), up = new Vector3().crossVectors(side, d).normalize(), b = o.belly ?? 0.3, th = o.thick ?? 0.35;
    const r = (f: number): [number, number] => { const w = o.wide * Math.max(0.03, f < b ? lerp(0.62, 1, Math.sin((f / b) * Math.PI * 0.5)) : Math.pow(1 - (f - b) / (1 - b), 0.8)); return [w * th, w]; };
    const draw = (sink: Sink) => sweep(sink, pts, r, skin, { cols: this.n(6), caps: true, up });
    if (o.sink) draw(this.sink(o.sink));
    else this.coat(o.on ?? 'lock', draw, a.clone().addScaledVector(up, 0.002));
  }
  /**
   * Locks strewn over the skin where `where` says (0 to 1: how thickly), `gap` apart, each the way `way` says or the way
   * the form it is on runs, `rise` of it out from the skin (0.35).
   */
  shag(where: (p: { x: number; y: number; z: number; part: string; s: number; round: number; n: Vector3 }) => number, o: LockOptions & { gap: number; rise?: number; seed?: number; way?: (p: Vector3, n: Vector3) => Vector3 | V3; vary?: number }): void {
    const m = this.skinMesh!, nv = m.pos.length / 3, near = new Map<string, Vector3[]>(), key = (v: number) => Math.floor(v / o.gap), order = Array.from({ length: nv }, (_, i) => i).sort((a, b) => hash(a + 13 * (o.seed ?? 0)) - hash(b + 13 * (o.seed ?? 0))), gap = o.gap / Math.sqrt(clamp(this.detail, 0.3, 1.5));
    for (const i of order) {
      if (m.dug[i]) continue;
      const p = new Vector3(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]), n = new Vector3(m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2]), at = this.flesh.place(m.form[i], p.x, p.y, p.z), w = where({ x: p.x, y: p.y, z: p.z, part: at.part, s: at.s, round: at.round, n });
      if (w <= 0 || hash(i * 3.7 + 1) > w) continue;
      let free = true;
      for (let a = -1; a <= 1 && free; a++) for (let b = -1; b <= 1 && free; b++) for (let c = -1; c <= 1 && free; c++) for (const q of near.get(`${key(p.x) + a},${key(p.y) + b},${key(p.z) + c}`) ?? []) if (q.distanceTo(p) < gap) { free = false; break; }
      if (!free) continue;
      const k = `${key(p.x)},${key(p.y)},${key(p.z)}`;
      near.set(k, [...(near.get(k) ?? []), p]);
      const d = o.way ? v3(o.way(p, n)) : this.flow(m.form[i], p, n);
      d.addScaledVector(n, -d.dot(n)).normalize().multiplyScalar(1 - (o.rise ?? 0.35)).addScaledVector(n, o.rise ?? 0.35).normalize();
      const v = 1 + (hash(i * 1.3) - 0.5) * (o.vary ?? 0.5);
      this.lock(p.clone().addScaledVector(n, -o.wide * 0.25), d, { ...o, len: o.len * v, wide: o.wide * v, flat: o.flat ?? new Vector3().crossVectors(n, d) });
    }
  }
  /** Which way the fur lies at a point of a form: along it from its first key to its last. */
  flow(form: number, p: Vector3, n: Vector3): Vector3 {
    const at = (q: Vector3) => this.flesh.place(form, q.x, q.y, q.z).along, e = 0.004, a = at(p), d = new Vector3(at(p.clone().add(new Vector3(e, 0, 0))) - a, at(p.clone().add(new Vector3(0, e, 0))) - a, at(p.clone().add(new Vector3(0, 0, e))) - a);
    d.addScaledVector(n, -d.dot(n));
    return d.lengthSq() > 1e-10 ? d.normalize() : new Vector3(0, -1, 0).addScaledVector(n, n.y).normalize();
  }

  /** A tapering, bent spike: a claw, a horn, a tusk, a spine. `rings` presses that many rings into it. */
  spike(channel: string, pts: (V3 | Vector3)[], r: number, skin: Skin | ((p: Vector3, f: number) => Skin), o: { tip?: number; rings?: number; deep?: number; cols?: number; flat?: number; up?: Vector3; steps?: number } & SweepOpts = {}): void {
    const c = curve(pts.map(v3)), n = o.steps ?? (o.rings ? o.rings * 4 : 7), line = Array.from({ length: n + 1 }, (_, i) => c(i / n));
    sweep(this.sink(channel), line, (f) => { const w = r * lerp(1, o.tip ?? 0.08, Math.pow(f, 1.25)) * (o.rings ? 1 - (o.deep ?? 0.09) * (0.5 + 0.5 * Math.cos(f * o.rings * TAU)) * (1 - f * 0.7) : 1); return [w * (o.flat ?? 1), w]; }, skin, { cols: o.cols ?? this.n(8), caps: true, up: o.up });
  }
  /** A round thing: a nose, a bead, a pad. `r` one half width or three. */
  bead(channel: string, at: V3 | Vector3, r: number | V3, skin: Skin | ((p: Vector3) => Skin), o: { rows?: number; cols?: number; warp?: (p: Vector3) => void; turn?: V3 } = {}): void {
    const s = typeof r === 'number' ? [r, r, r] : r, m = new Matrix4(), t = (o.turn ?? [0, 0, 0]).map((v) => v * DEG);
    if (o.turn) m.makeRotationZ(t[2]).multiply(new Matrix4().makeRotationY(t[1])).multiply(new Matrix4().makeRotationX(t[0]));
    m.scale(new Vector3(s[0], s[1], s[2])).setPosition(v3(at));
    ball(this.sink(channel), m, skin, { rows: o.rows ?? 8, cols: this.n(o.cols ?? 12), warp: o.warp });
  }
  /** Claws in a row at the front of a foot, on both sides: `at` the left foot's, `bone` without its side. */
  claws(bone: string, at: V3[], len: number, r: number, o: { drop?: number; channel?: string; ahead?: V3 } = {}): void {
    this.sides((s, side) => {
      for (const p of at) {
        const a = new Vector3(p[0] * s, p[1], p[2]), d = v3(o.ahead ?? [0, 0, 1]);
        d.x *= s;
        d.normalize();
        this.spike(o.channel ?? 'claw', [a, a.clone().addScaledVector(d, len * 0.6).add(new Vector3(0, len * 0.12, 0)), a.clone().addScaledVector(d, len).add(new Vector3(0, -len * (o.drop ?? 0.45), 0))], r, this.on(side + bone), { steps: 4, cols: 6 });
      }
    });
  }
  /** A hoof on each foot of a pair: `at` the middle of its sole on the left foot, `r` [half width, half length], `h` its height; `cloven` in two. */
  hoof(bone: string, at: V3, r: [number, number], h: number, cloven = false, channel = 'hoof'): void {
    this.sides((s, side) => {
      const skin = this.on(side + bone), cols = this.n(14);
      for (const c of cloven ? [-1, 1] : [0]) {
        const w = cloven ? r[0] * 0.5 : r[0], ox = at[0] * s + c * w * 1.06, rows: [number, number, number][] = [[0.9, 0, 0], [1, 0.02, 0], [1.02, 0.16, 0.0], [0.86, 0.72, -0.14], [0.78, 1, -0.2], [0.5, 1.06, -0.2]], P = new Float32Array((rows.length + 1) * cols * 3), H = new Float32Array(P.length);
        [[0.001, 0, 0] as [number, number, number], ...rows].forEach(([f, y, back], i) => {
          for (let k = 0; k < cols; k++) {
            const q = (k / cols) * TAU, x = Math.cos(q) * w * f * (cloven && Math.cos(q) * c < 0 ? 0.86 : 1), z = (Math.sin(q) > 0 ? 1.1 : 0.85) * Math.sin(q) * r[1] * f, n = (i * cols + k) * 3;
            P.set([ox + x, at[1] + y * h, at[2] + z + back * r[1]], n);
            H.set([x, i ? 0.0001 : -1, z], n);
          }
        });
        addGrid(this.sink(channel), rows.length + 1, cols, P, () => skin, { closed: true, hint: H });
      }
    });
  }
  /** Teeth along a line, pointing `dir`; `size` may differ along it (0 to 1). On the head's bone above, the jaw's below. */
  teeth(line: V3[], n: number, size: number | ((f: number) => number), dir: V3, bone: string, mirrored = true): void {
    const c = curve(line.map(v3)), d = v3(dir).normalize();
    for (const s of mirrored ? [1, -1] : [1])
      for (let i = 0; i < n; i++) {
        const f = n > 1 ? i / (n - 1) : 0.5, p = c(f), z = typeof size === 'number' ? size : size(f);
        if (z <= 0) continue;
        p.x *= s;
        const e = new Vector3(d.x * s, d.y, d.z);
        this.spike('tooth', [p.clone().addScaledVector(e, -z * 0.4), p.clone().addScaledVector(e, z * 0.3), p.clone().addScaledVector(e, z)], z * 0.36, this.on(bone), { steps: 3, cols: 6 });
      }
  }

  // ---- measures of the body, for what is worn ------------------------------------------------------------------------------------------------
  /**
   * The body's outline where a plane cuts it: `n` points round `centre` (which lies inside), `off` out from the skin,
   * from the top round by the animal's left. `limbs` false measures the trunk without its legs, as a girth goes round it.
   */
  ring(centre: V3 | Vector3, normal: V3 | Vector3, n = 24, off = 0, limbs = false, o: RingOptions = {}): RingPoint[] {
    const c = v3(centre), z = v3(normal).normalize(), up = new Vector3(0, 1, 0).addScaledVector(z, -z.y);
    if (up.lengthSq() < 1e-3) up.set(0, 0, 1).addScaledVector(z, -z.z);
    up.normalize();
    // (the animal's left; where the plane is square to that, the way across what is left)
    const x = new Vector3(1, 0, 0).addScaledVector(z, -z.x).addScaledVector(up, -up.x);
    if (x.lengthSq() < 1e-3) x.crossVectors(up, z);
    x.normalize();
    const out: RingPoint[] = [], own = !!o.of || !!o.shut, trunk = !limbs && !own;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, d = up.clone().multiplyScalar(Math.cos(a)).addScaledVector(x, Math.sin(a));
      if (o.tube) { out.push({ p: c.clone().addScaledVector(d, o.tube + off), n: d }); continue; }
      const p = (own ? this.edge(c, d, o) : this.flesh.hit(c, d, 1.5, trunk)) ?? c.clone().addScaledVector(d, own ? 0.01 : 0.05), m = new Vector3();
      this.flesh.normal(p.x, p.y, p.z, m, o.of, trunk);
      // (out from the skin in the ring's own plane)
      const f = m.clone().addScaledVector(z, -m.dot(z));
      if (f.lengthSq() < 0.05 || f.dot(d) < 0.2) f.copy(d);
      f.normalize();
      out.push({ p: p.addScaledVector(f, off), n: f });
    }
    return out;
  }
  /** Where a way out of a point leaves the body (`Flesh.hit`), by `RingOptions`. */
  private edge(c: Vector3, d: Vector3, o: RingOptions, far = 1.5): Vector3 | null {
    const f = (t: number) => this.flesh.at(c.x + d.x * t, c.y + d.y * t, c.z + d.z * t, o.of), way = o.shut ? -1 : 1;
    let t = o.shut ?? 0, v = f(t);
    const inside = v < 0;
    if (o.shut && inside) return this.edge(c, d, { of: o.of }, far);
    for (let i = 0; i < 300; i++) {
      let was = t;
      t += way * clamp(Math.abs(v) * 0.75, 0.0015, 0.03);
      if (t < 0 || t > far) return null;
      if ((v = f(t)) < 0 === inside) continue;
      for (let k = 0; k < 12; k++) { const m = (was + t) / 2; if (f(m) < 0 === inside) was = m; else t = m; }
      return c.clone().addScaledVector(d, t);
    }
    return null;
  }
  private some = new Map<string, Forms>();
  /** The forms that go with some bones and the rest of the limb they are in: `only('Tail1')`, `only('LeftHand')`. For `ring`, `strap` and `shell`, so that they measure that and nothing near it. */
  only(...bones: string[]): Forms {
    const key = bones.join(), was = this.some.get(key);
    if (was) return was;
    const ix = new Set(bones.map((b) => this.skel.index[b])), of = this.flesh.forms, own = new Set(of.filter((q) => q.bones.some((b) => ix.has(b)))), groups = new Set([...own].map((q) => q.group).filter(Boolean)), out = of.filter((q) => own.has(q) || groups.has(q.group));
    // (while the body is still being drawn there is more to come)
    if (this.skinMesh) this.some.set(key, out);
    return out;
  }
  /** The animal's own meshes while it is being dressed: the fur that what is worn lies on. */
  fur: MeshBuilder | null = null;
  private strands: { of: MeshBuilder; all: Strand[] } | null = null;
  /** Kinds of this animal's own (what `coat` is told they are) that give way under what is worn as fur does, besides hair and feathers: spines, plates, a sail, a crest. The species names them where it draws them. */
  yields = new Set<string>();
  /** Where a thing without a place of its own is fast: its point deepest in the skin. */
  private foot(s: Sink, from: number, to: number): Vector3 {
    const p = new Vector3(), out = new Vector3();
    let least = Infinity;
    for (let i = from; i < to; i++) { const d = this.flesh.at(...(p.fromArray(s.pos, i * 3).toArray() as V3)); if (d < least) (least = d), out.copy(p); }
    return out;
  }
  private hair(): Strand[] {
    if (this.strands?.of === this.fur) return this.strands!.all;
    const all: Strand[] = [], p = new Vector3(), put = (s: Sink, from: number, to: number, at: Vector3) => {
      let len = 0, tip = from;
      for (let i = from; i < to; i++) { const d = p.fromArray(s.pos, i * 3).distanceToSquared(at); if (d > len) (len = d), (tip = i); }
      all.push({ s, from, to, at, len: Math.sqrt(len), tip, gone: false });
    };
    // (a feather's vertices have a tag each, "~kind~row~along~across": they are one from where `along` is 0 to where it is 0 again)
    let feather: { s: Sink; from: number; to: number; kind: string; root: Vector3; n: number; past: boolean } | null = null;
    const done = () => { if (feather) put(feather.s, feather.from, feather.to, feather.root.multiplyScalar(1 / (feather.n || 1))); feather = null; };
    for (const t of this.tags) {
      const s = this.fur!.sinks.get(t.sink), on = t.on;
      if (!s) continue;
      if (on[0] !== '~') {
        if (this.yields.has(on)) put(s, t.from, t.to, t.at ?? this.foot(s, t.from, t.to)); else if (t.at && HAIR.has(on)) put(s, t.from, t.to, t.at);
        continue;
      }
      const a = on.indexOf('~', 1), kind = on.slice(1, a), b = on.indexOf('~', a + 1), c = on.indexOf('~', b + 1), first = c === b + 2 && on[b + 1] === '0';
      if (!feather || feather.kind !== kind || feather.to !== t.from || feather.s !== s || (first && feather.past)) { done(); if (!PLUMES.has(kind) && !this.yields.has(kind)) continue; feather = { s, from: t.from, to: t.from, kind, root: new Vector3(), n: 0, past: false }; }
      feather.to = t.to;
      if (first) for (let i = t.from; i < t.to; i++) feather.root.add(p.fromArray(s.pos, i * 3)), feather.n++;
      else feather.past = true;
    }
    done();
    this.strands = { of: this.fur!, all };
    return all;
  }
  /**
   * Fur, spines and the feathers of the body that would stick out through what is worn give way: a lock that grows under
   * it is drawn into the skin, one that only comes over it is laid flat under it, however far it stands off. `pts` are
   * points of the cloth (or of the skin under it) and `near` how far round each of them it reaches; `nor` the ways out of
   * it there, if they are known. `band`: a strap, under which fur is pressed down and comes out again. `strap`, `cover`
   * and `shell` do it by themselves; call it for cloth and plates laid on in another way.
   */
  press(pts: Vector3[], near: number, o: { nor?: Vector3[]; band?: boolean; free?: boolean } = {}): void {
    if (!this.fur || !pts.length) return;
    const low = new Vector3(Infinity, Infinity, Infinity), high = low.clone().negate(), p = new Vector3(), f = this.flesh;
    for (const q of pts) low.min(q), high.max(q);
    low.addScalar(-near);
    high.addScalar(near);
    const some = this.hair().filter((h) => !h.gone && h.at.x + h.len > low.x && h.at.x - h.len < high.x && h.at.y + h.len > low.y && h.at.y - h.len < high.y && h.at.z + h.len > low.z && h.at.z - h.len < high.z);
    if (!some.length) return;
    // the cloth by its places, no thicker than it has to be to be found
    const far = Math.max(near, some.reduce((a, h) => Math.max(a, h.len), 0)) + near, c = (v: number) => Math.floor(v / far) + 512, key = (x: number, y: number, z: number) => (x * 1024 + y) * 1024 + z, cells = new Map<number, number[]>(), kept = new Set<number>(), fine = near * 0.5, g = (v: number) => Math.floor(v / fine) + 4096, Q: number[] = [], n = new Vector3();
    pts.forEach((q, i) => {
      const e = (g(q.x) * 8192 + g(q.y)) * 8192 + g(q.z);
      if (kept.has(e)) return;
      kept.add(e);
      if (o.nor) n.copy(o.nor[i]); else f.normal(q.x, q.y, q.z, n);
      const m = key(c(q.x), c(q.y), c(q.z)), at = cells.get(m);
      if (at) at.push(Q.length); else cells.set(m, [Q.length]);
      Q.push(q.x, q.y, q.z, n.x, n.y, n.z);
    });
    // which place of the cloth a point is over (or under), no higher than `tall`
    const over = (tall: number, wide = near): number => {
      if (p.x < low.x - tall || p.y < low.y - tall || p.z < low.z - tall || p.x > high.x + tall || p.y > high.y + tall || p.z > high.z + tall) return -1;
      const a = c(p.x), b = c(p.y), d = c(p.z);
      let least = wide * wide, best = -1;
      for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
        const at = cells.get(key(a + x, b + y, d + z));
        if (at) for (const i of at) {
          const X = p.x - Q[i], Y = p.y - Q[i + 1], Z = p.z - Q[i + 2], h = X * Q[i + 3] + Y * Q[i + 4] + Z * Q[i + 5];
          if (h > tall || h < -near) continue;
          const l = X * X + Y * Y + Z * Z - 0.9 * h * h;
          if (l < least) (least = l), (best = i);
        }
      }
      return best;
    };
    for (const h of some) {
      const pos = h.s.pos, rooted = over((p.copy(h.at), near));
      if (rooted >= 0 && !o.band && over((p.fromArray(pos, h.tip * 3), h.len)) >= 0) {
        // (as deep as there is flesh)
        n.set(Q[rooted + 3], Q[rooted + 4], Q[rooted + 5]);
        const deep = [0.035, 0.015, 0.006].find((v) => f.at(h.at.x - n.x * v, h.at.y - n.y * v, h.at.z - n.z * v) < -0.003) ?? 0.003;
        p.copy(h.at).addScaledVector(n, -deep);
        for (let i = h.from; i < h.to; i++) (pos[i * 3] = p.x), (pos[i * 3 + 1] = p.y), (pos[i * 3 + 2] = p.z);
        h.gone = true;
        continue;
      }
      // (a long lock has few points along it: what is next to the cloth goes under it too, or it would cross it from one to the other)
      for (let i = h.from, wide = near + h.len * 0.09; i < h.to; i++) {
        const q = over((p.fromArray(pos, i * 3), h.len), wide);
        if (q < 0) continue;
        n.set(Q[q + 3], Q[q + 4], Q[q + 5]);
        if (rooted < 0) {
          // (it grows beside the cloth, not high above it: the fur of a tail that is curled over the back stays as it is)
          const X = h.at.x - Q[q], Y = h.at.y - Q[q + 1], Z = h.at.z - Q[q + 2], up = X * n.x + Y * n.y + Z * n.z;
          if (up > 0.02 + 0.9 * Math.sqrt(Math.max(0, X * X + Y * Y + Z * Z - up * up))) continue;
        }
        // (cloth on something that is no flesh, a tail drawn as a mesh: just under the cloth)
        const top = (p.x - Q[q]) * n.x + (p.y - Q[q + 1]) * n.y + (p.z - Q[q + 2]) * n.z;
        if (o.free || f.at(p.x, p.y, p.z) > top + 0.06) p.addScaledVector(n, -Math.max(0, top + 0.006));
        else for (let e = 0; e < 3; e++) { const d = f.at(p.x, p.y, p.z); if (d < -0.0035) break; p.addScaledVector(n, -d - 0.0045); if (d < 0.02) break; }
        p.toArray(pos, i * 3);
      }
    }
  }
  /**
   * A strap, a collar, a girth: a band of `wide` and `thick` round the body where a plane cuts it. `arc` in degrees leaves
   * it open: [from, to], 0 the top, round by the left. `lie`: each of its edges lies on what is under it, as a collar does
   * on a neck that widens (without it the band stands upright on the highest place). `of` and `shut` as `ring` has them.
   */
  strap(channel: string, centre: V3 | Vector3, normal: V3 | Vector3, o: { wide: number; thick: number; off?: number | ((p: Vector3) => number); cols?: number; limbs?: boolean; arc?: [number, number]; round?: boolean; skin?: (p: Vector3) => Skin; lie?: boolean } & RingOptions): RingPoint[] {
    const n = this.n(o.cols ?? 28), z = v3(normal).normalize(), c = v3(centre), high = o.off ?? 0.002, lift = (p: Vector3) => (typeof high === 'number' ? high : high(p)), rings = [-1, 0, 1].map((k) => this.ring(c.clone().addScaledVector(z, (k * o.wide) / 2), z, n, 0, o.limbs, o));
    // the band lies on the highest of what is under it: it is stiffer than fur
    const lean: number[] = [], base = rings[1].map((_, i) => {
      const q = rings.map((r) => r[i]), d = q.map((e) => e.p.clone().sub(c).addScaledVector(z, -e.p.clone().sub(c).dot(z)).length()), m = d.indexOf(Math.max(...d)), way = q[m].p.clone().sub(c).addScaledVector(z, -q[m].p.clone().sub(c).dot(z)).normalize();
      if (!o.lie) return lean.push(0), { p: c.clone().addScaledVector(way, lerp(d[1], d[m], 0.6)), n: q[1].n };
      // (no steeper than leather bends)
      const up = Math.max(0, d[1] - (d[0] + d[2]) / 2), most = o.wide * 0.9, l = clamp(d[2] - d[0], -most, most);
      return lean.push(l), { p: c.clone().addScaledVector(way, Math.max(d[0] + l / 2, d[2] - l / 2) + up), n: q[1].n };
    });
    if (o.lie) {
      // (from side to side it is drawn tight over what is hollow)
      const far = base.map((q) => q.p.distanceTo(c)), was = lean.slice();
      for (let t = 0; t < 2; t++) far.forEach((d, i) => { const m = (far[(i + 1) % n] + far[(i + n - 1) % n]) / 2; if (m > d) (base[i].p.sub(c).multiplyScalar(m / d).add(c)), (far[i] = m); });
      was.forEach((l, i) => { lean[i] = (l * 2 + was[(i + 1) % n] + was[(i + n - 1) % n]) / 4; });
    }
    const prof: [number, number][] = o.round ? [[-1, 0], [-1, 0.5], [-0.6, 0.9], [0, 1.05], [0.6, 0.9], [1, 0.5], [1, 0]] : [[-1, 0], [-1, 0.8], [-0.86, 1], [0, 1], [0.86, 1], [1, 0.8], [1, 0]];
    const pick = o.arc ? Array.from({ length: n + 1 }, (_, i) => lerp(o.arc![0], o.arc![1], i / n)) : null, cols = pick ? pick.length : n, at = (i: number): RingPoint & { l: number } => {
      if (!pick) return { ...base[i], l: lean[i] };
      const f = (((pick[i] % 360) + 360) % 360) / 360 * n, a = Math.floor(f) % n, b = (a + 1) % n, t = f - Math.floor(f);
      return { p: base[a].p.clone().lerp(base[b].p, t), n: base[a].n.clone().lerp(base[b].n, t).normalize(), l: lerp(lean[a], lean[b], t) };
    };
    const P = new Float32Array(prof.length * cols * 3), H = new Float32Array(P.length), skins: Skin[] = [], w = o.skin ?? (o.limbs || o.of ? this.skinAt : this.trunkAt), under: Vector3[] = [], nor: Vector3[] = [];
    for (let k = 0; k < cols; k++) {
      const q = at(k), s = w(q.p), off = lift(q.p), out = q.n.clone().addScaledVector(z, -q.l / o.wide).normalize();
      prof.forEach(([a, h], i) => {
        const p = q.p.clone().addScaledVector(z, (a * o.wide) / 2).addScaledVector(q.n, (a * q.l) / 2).addScaledVector(out, off + h * o.thick), m = (i * cols + k) * 3;
        P.set([p.x, p.y, p.z], m);
        H.set([out.x, out.y, out.z], m);
        skins[i * cols + k] = s;
      });
      if (this.fur) {
        // (as close to each other as `press` asks for, round a big belly too)
        const e = pick ? at(Math.min(cols - 1, k + 1)) : at((k + 1) % cols), more = Math.max(1, Math.ceil(e.p.distanceTo(q.p) / Math.max(o.wide * 0.6, 0.02)));
        for (let t = 0; t < more; t++) for (const f of [-0.5, 0, 0.5]) under.push(q.p.clone().lerp(e.p, t / more).addScaledVector(z, f * o.wide).addScaledVector(q.n, f * q.l)), nor.push(out);
      }
    }
    addGrid(this.sink(channel), prof.length, cols, P, (i, k) => skins[i * cols + k], { closed: !pick, hint: H });
    if (this.fur) this.press(under, Math.max(o.wide * 0.6, 0.02), { nor, band: true, free: !!o.tube });
    return Array.from({ length: cols }, (_, i) => { const q = at(i); return { p: q.p.clone().addScaledVector(q.n, lift(q.p) + o.thick), n: q.n }; });
  }
  /**
   * Cloth laid over the back: a coat, a saddle blanket, a caparison. It follows `line` (points inside the trunk, from
   * the hips forward), comes `reach` down each side from the top (reference units, along the body) and hangs straight
   * where the body goes away under it. `hem` thickens its edge. Returns the points of its outside: [row][column], from
   * the left hem over the back to the right one.
   *
   * With `over` it lies over the shoulders, the haunches and folded wings as well as the trunk, drawn tight across what is
   * hollow between them, and goes a little with the legs under it, so that they do not come out through it; `to` then ends
   * it level at a height instead of after `reach` (over a hump, round a big belly), and `loose` is how far it stands off
   * where a leg meets the trunk (0.008). `wave` lays folds into it: how far out it swings at a place, `f` along the body and
   * `v` from the spine (0) to the hem (1).
   */
  cover(channel: string, line: V3[], o: { reach: number | ((f: number, side: 1 | -1) => number); off?: number; thick?: number; rows?: number; cols?: number; hang?: boolean; flare?: number; hem?: string; over?: boolean; to?: number | ((f: number, side: 1 | -1) => number); loose?: number; wave?: (f: number, v: number, side: 1 | -1) => number; skin?: (p: Vector3) => Skin }): Vector3[][] {
    const rows = o.rows ?? (o.over ? 22 : 16), half = Math.round((o.cols ?? (o.over ? 30 : 24)) / 2), c = curve(line.map(v3)), off = o.off ?? 0.008, thick = o.thick ?? 0.008, grid: Vector3[][] = [], nor: Vector3[][] = [], skins: Skin[][] = [];
    if (o.over) this.laid(c, rows, half, off, o, grid, nor, skins);
    else for (let i = 0; i <= rows; i++) {
      const f = i / rows, p = c(f), z = c(Math.min(1, f + 0.02)).sub(c(Math.max(0, f - 0.02))).normalize(), ring = this.ring(p, z, 64, off), row: Vector3[] = new Array(half * 2 + 1), nr: Vector3[] = new Array(half * 2 + 1);
      for (const s of [1, -1] as const) {
        const reach = typeof o.reach === 'number' ? o.reach : o.reach(f, s), step = reach / half, path: { p: Vector3; n: Vector3 }[] = [];
        // round the outline from the top; from its widest place straight down
        let widest = 0;
        for (let k = 0; k <= 32; k++) { const q = ring[(64 + s * k) % 64]; path.push(q); if (q.p.x * s > path[widest].p.x * s + 1e-5) widest = k; }
        const line2: { p: Vector3; n: Vector3 }[] = o.hang === false ? path : path.slice(0, widest + 1);
        if (o.hang !== false) { const e = path[widest]; for (let k = 1; k <= 20; k++) { const q = path[Math.min(32, widest + k)], y = e.p.clone().add(new Vector3((o.flare ?? 0.06) * 0.05 * k * s, -0.05 * k, 0)); line2.push({ p: y, n: new Vector3(s, 0, 0).lerp(q.n, 0.1).normalize() }); } }
        let at = 0, k = 0;
        for (let m = 0; m <= half; m++) {
          const want = m * step;
          while (k < line2.length - 2 && at + line2[k + 1].p.distanceTo(line2[k].p) < want) (at += line2[k + 1].p.distanceTo(line2[k].p)), k++;
          const l = line2[k + 1].p.distanceTo(line2[k].p) || 1, t = clamp((want - at) / l, 0, 1), col = half - s * m;
          row[col] = line2[k].p.clone().lerp(line2[k + 1].p, t);
          nr[col] = line2[k].n.clone().lerp(line2[k + 1].n, t).normalize();
        }
      }
      grid.push(row);
      nor.push(nr);
      skins.push(row.map((q, m) => (o.skin ?? this.trunkAt)(q.clone().addScaledVector(nr[m], -off))));
    }
    return this.sewn(channel, grid, nor, skins, thick, o.hem);
  }
  /**
   * A piece of cloth of its own, by its points [row][column]: the corner of a bandana, a bib, a cape, the end of a scarf.
   * It is evened out (`even` times over, 3) and nowhere nearer to the body than `off`; where it hangs clear of it, it
   * stays there. `keep` rows at its start stay as they are (where it is sewn on). Returns the points of its outside.
   */
  cloth(channel: string, grid: Vector3[][], o: { off?: number; thick?: number; even?: number; keep?: number; hem?: string; skin?: (p: Vector3) => Skin; press?: boolean; of?: Forms } = {}): Vector3[][] {
    const off = o.off ?? 0.006, thick = o.thick ?? 0.006, keep = o.keep ?? 0, R = grid.length, C = grid[0].length, m = new Vector3(), n = new Vector3(), f = this.flesh;
    let g = grid.map((r) => r.map((p) => p.clone()));
    const clear = () => { for (let i = keep; i < R; i++) for (const p of g[i]) for (let e = 0; e < 3; e++) { const d = f.at(p.x, p.y, p.z, o.of); if (d >= off - 1e-4) break; p.addScaledVector(f.normal(p.x, p.y, p.z, n, o.of), Math.min(0.05, off - d)); } };
    clear();
    for (let t = 0; t < (o.even ?? 3); t++) {
      g = g.map((r, i) => r.map((p, j) => {
        if (i < keep) return p;
        // (its edges only along themselves, or it would shrink)
        const inI = i > 0 && i < R - 1, inJ = j > 0 && j < C - 1;
        m.set(0, 0, 0);
        let w = 0;
        if (inI) m.add(g[i - 1][j]).add(g[i + 1][j]), (w += 2);
        if (inJ) m.add(r[j - 1]).add(r[j + 1]), (w += 2);
        return w ? p.clone().lerp(m.multiplyScalar(1 / w), 0.5) : p;
      }));
      clear();
    }
    const nor = g.map((r, i) => r.map((_, j) => new Vector3().crossVectors(g[Math.min(R - 1, i + 1)][j].clone().sub(g[Math.max(0, i - 1)][j]), r[Math.min(C - 1, j + 1)].clone().sub(r[Math.max(0, j - 1)]))));
    // (its outside is where the body is not; a corner that has shrunk to a point takes the way of the row before)
    let vote = 0;
    nor.forEach((r, i) => r.forEach((q, j) => { if (q.lengthSq() > 1e-16) q.normalize(); else if (i) q.copy(nor[i - 1][j]); vote += q.dot(f.normal(g[i][j].x, g[i][j].y, g[i][j].z, n)); }));
    if (vote < 0) nor.forEach((r) => r.forEach((q) => q.negate()));
    return this.sewn(channel, g, nor, g.map((r) => r.map((p) => (o.skin ?? this.skinAt)(p))), thick, o.hem, o.press);
  }
  /** Cloth with both its sides and an edge, `thick` out from its points along `nor`; fur gives way under it. */
  private sewn(channel: string, grid: Vector3[][], nor: Vector3[][], skins: Skin[][], thick: number, hem?: string, press = true): Vector3[][] {
    const R = grid.length, nc = grid[0].length, mid = nc >> 1;
    if (this.fur && press) this.press(grid.flat(), Math.min(0.06, Math.max(0.02, grid[0][mid].distanceTo(grid[0][mid + 1] ?? grid[0][mid - 1]), grid[0][mid].distanceTo(grid[1][mid]))), { nor: nor.flat() });
    const put = (sinkName: string, lift: number, sign: number) => {
      const P = new Float32Array(R * nc * 3), H = new Float32Array(P.length);
      for (let i = 0; i < R; i++) for (let k = 0; k < nc; k++) { const p = grid[i][k].clone().addScaledVector(nor[i][k], lift), n = (i * nc + k) * 3; P.set([p.x, p.y, p.z], n); H.set([nor[i][k].x * sign, nor[i][k].y * sign, nor[i][k].z * sign], n); }
      addGrid(this.sink(sinkName), R, nc, P, (i, k) => skins[i][k], { hint: H });
    };
    put(channel, thick, 1);
    put(channel, 0, -1);
    // its edge, all the way round
    const edge: [number, number][] = [];
    for (let i = 0; i < R; i++) edge.push([i, 0]);
    for (let k = 1; k < nc; k++) edge.push([R - 1, k]);
    for (let i = R - 2; i >= 0; i--) edge.push([i, nc - 1]);
    for (let k = nc - 2; k > 0; k--) edge.push([0, k]);
    // (once where some of them lie in one place: a corner)
    const own = edge.filter(([i, k], e) => { const [a, b] = edge[(e + edge.length - 1) % edge.length]; return grid[i][k].distanceToSquared(grid[a][b]) > 1e-9; }), pts = own.map(([i, k]) => grid[i][k].clone().addScaledVector(nor[i][k], thick * 0.5));
    sweep(this.sink(hem ?? channel), pts, thick * (hem ? 1.1 : 0.62), (_p, f) => { const e = own[Math.round(f * own.length) % own.length]; return skins[e[0]][e[1]]; }, { closed: true, cols: 6 });
    return grid.map((r, i) => r.map((p, k) => p.clone().addScaledVector(nor[i][k], thick)));
  }
  /** The places of a cloth for `cover` with `over`. */
  private laid(c: (f: number) => Vector3, rows: number, half: number, off: number, o: Parameters<Kit['cover']>[2], grid: Vector3[][], nor: Vector3[][], skins: Skin[][]): void {
    const { legs, roles } = this.skel, z = c(1).sub(c(0)).normalize();
    // (all its cuts go the same way, or they fan out over a hump; on a back that is nearly level, nearly upright)
    if (Math.abs(z.y) < 0.7) z.set(0, z.y * 0.5, z.z).normalize();
    const up = new Vector3(0, 1, 0).addScaledVector(z, -z.y).normalize(), x = new Vector3().crossVectors(up, z).normalize(), names = [...legs.flatMap((l) => [...l.bones, l.toe]), ...roles.wing.flatMap((w) => ['Left' + w, 'Right' + w])], limb = names.map((b) => this.skel.index[b]), all = new Set(names.length ? this.only(...names) : []), own = this.flesh.forms.filter((q) => !q.group || all.has(q)), nc = half * 2 + 1, share: number[][] = [], q = new Vector3();
    for (let i = 0; i <= rows; i++) {
      const f = i / rows, p = c(f), top = this.flesh.hit(p, up, 1.5, true)?.sub(p).dot(up) ?? 0.05, sides = [1, -1] as const, most = Math.max(...sides.map((s) => (typeof o.reach === 'number' ? o.reach : o.reach(f, s)))) * 1.15;
      // the outline from outside in, from the top down both sides, as far as the cloth can come
      const out = sides.map((s) => {
        const pts: [number, number][] = [];
        let was = top;
        for (let j = 1; j <= 36; j++) {
          const a = (j * 4.25 * Math.PI) / 180, sa = Math.sin(a), ca = Math.cos(a), at = (t: number) => this.flesh.at(p.x + (x.x * sa * s + up.x * ca) * t, p.y + (x.y * sa * s + up.y * ca) * t, p.z + (x.z * sa * s + up.z * ca) * t, own);
          let t = was + 0.05, v = at(t);
          for (let k = 0; v < 0 && k < 4; k++) v = at((t += 0.05));
          for (let k = 0; k < 24 && v > 0.0008 && t > 0.01; k++) v = at((t -= Math.max(0.001, v * 0.9)));
          pts.push([Math.max(0, sa * t), ca * t]);
          was = t;
          if (top - ca * t > most) break;
        }
        return pts;
      });
      // drawn tight over them: across the spine, and down to the widest place of each side
      const cut = (a: [number, number][]) => { let w = 0; a.forEach((e, k) => { if (e[0] > a[w][0]) w = k; }); return a.slice(0, w + 1); }, L = cut(out[0]).map(([u, v]): [number, number] => [-u, v]).reverse(), chain: [number, number][] = [];
      for (const e of [...L, [0, top] as [number, number], ...cut(out[1])]) {
        while (chain.length > 1) { const [a, b] = [chain[chain.length - 2], chain[chain.length - 1]]; if ((b[0] - a[0]) * (e[1] - b[1]) - (b[1] - a[1]) * (e[0] - b[0]) >= 0) chain.pop(); else break; }
        chain.push(e);
      }
      let mid = 0;
      while (mid < chain.length - 2 && chain[mid + 1][0] < 0) mid++;
      const m0 = chain[mid], m1 = chain[mid + 1] ?? m0, start: [number, number] = [0, m1[0] > m0[0] ? lerp(m0[1], m1[1], clamp(-m0[0] / (m1[0] - m0[0]), 0, 1)) : m0[1]], row: Vector3[] = new Array(nc);
      for (const s of sides) {
        const path = [start, ...(s > 0 ? chain.slice(0, mid + 1).reverse() : chain.slice(mid + 1))].map(([u, v]): [number, number] => [Math.abs(u), v]), e = path[path.length - 1], flare = o.flare ?? 0.06;
        for (let k = 1; k <= 30; k++) path.push([e[0] + flare * 0.05 * k, e[1] - 0.05 * k]);
        const len = [0];
        for (let k = 1; k < path.length; k++) len.push(len[k - 1] + Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]));
        let reach = typeof o.reach === 'number' ? o.reach : o.reach(f, s);
        if (o.to !== undefined) {
          const goal = typeof o.to === 'number' ? o.to : o.to(f, s), y = (k: number) => p.y + up.y * path[k][1];
          let k = 1;
          while (k < path.length - 1 && y(k) > goal) k++;
          reach = Math.max(0.03, lerp(len[k - 1], len[k], clamp((y(k - 1) - goal) / (y(k - 1) - y(k) || 1), 0, 1)));
        }
        for (let m = 0, k = 1; m <= half; m++) {
          const want = (m / half) * reach;
          while (k < path.length - 1 && len[k] < want) k++;
          const t = clamp((want - len[k - 1]) / (len[k] - len[k - 1] || 1), 0, 1);
          row[half - s * m] = p.clone().addScaledVector(x, s * lerp(path[k - 1][0], path[k][0], t)).addScaledVector(up, lerp(path[k - 1][1], path[k][1], t));
        }
      }
      grid.push(row);
    }
    const slope = () => {
      nor.length = 0;
      grid.forEach((r, i) => nor.push(r.map((_, k) => {
        const n = new Vector3().crossVectors(grid[Math.min(rows, i + 1)][k].clone().sub(grid[Math.max(0, i - 1)][k]), r[Math.max(0, k - 1)].clone().sub(r[Math.min(nc - 1, k + 1)]));
        return n.lengthSq() > 1e-14 ? n.normalize() : n.copy(up);
      })));
    };
    // and along the body the same way: it evens out, but never into what is under it
    for (let t = 0; t < 4; t++) {
      slope();
      const was = grid.map((r) => r.map((e) => e.clone()));
      for (let i = 1; i < rows; i++) for (let k = 0; k < nc; k++) { q.copy(was[i - 1][k]).add(was[i + 1][k]).multiplyScalar(0.5).sub(was[i][k]); const h = q.dot(nor[i][k]); grid[i][k].addScaledVector(q, 0.6).addScaledVector(nor[i][k], Math.max(0, -h * 0.6)); }
    }
    slope();
    // what moves it: the trunk, and where it lies on a leg some of that, gone over softly
    grid.forEach((r) => { const w: number[] = []; skins.push(r.map((e) => { if (o.skin) return w.push(0), o.skin(e); const a = this.trunkAt(e), b = this.skinAt(e), h = limb.reduce((v, m) => v + b[m], 0); w.push(h); return h > 0.01 ? (a.map((v, m) => lerp(v, b[m], Math.min(0.8, h))) as Skin) : a; })); share.push(w); });
    if (!o.skin) for (let t = 0; t < 2; t++) {
      const was = skins.map((r) => r.slice());
      for (let i = 0; i <= rows; i++) for (let k = 0; k < nc; k++) { const near = [was[i][k], was[i][k], was[Math.max(0, i - 1)][k], was[Math.min(rows, i + 1)][k], was[Math.max(0, i - 2)][k], was[Math.min(rows, i + 2)][k], was[i][Math.max(0, k - 1)], was[i][Math.min(nc - 1, k + 1)]]; skins[i][k] = was[i][k].map((_, m) => near.reduce((a, e) => a + e[m], 0) / near.length) as Skin; }
    }
    const loose = o.loose ?? 0.008;
    grid.forEach((r, i) => r.forEach((e, k) => { const h = Math.max(share[i][k], 0.7 * share[Math.max(0, i - 1)][k], 0.7 * share[Math.min(rows, i + 1)][k]); e.addScaledVector(nor[i][k], off + loose * Math.min(1, 5 * h * (1.1 - h)) + (o.wave ? o.wave(i / rows, Math.abs(k - half) / half, k < half ? 1 : -1) : 0)); }));
    if (o.wave) slope();
  }
  /**
   * Cloth that is the skin itself, `off` out from it, wherever `where` is over 0 (in reference units, about how far inside
   * its edge a place is): it bends as the body does and nothing comes through it, whatever plan the animal is of. A
   * jumper, a sock, a hood. `even` draws it smooth over muscles, wrinkles and curls, as thick cloth lies (so many times
   * gone over, 0). `where` is told the part a place is of and its form (`only(…).includes(form)` for one leg alone).
   * `hem` rolls its edges, `edge` thick. `also` knits another channel into the same cloth, wherever its own `where` is over
   * 0: stripes, a yoke, a pattern. Returns the edges, each a closed line.
   */
  shell(channel: string, off: number | ((p: Vector3, n: Vector3) => number), where: (p: Vector3, part: string, form: Forms[number]) => number, o: { even?: number; hem?: string; edge?: number | [number, number]; press?: boolean; also?: { channel: string; where: (p: Vector3, part: string, form: Forms[number]) => number } } = {}): Seam[][] {
    const m = this.skinMesh!, nv = m.pos.length / 3, s = this.sink(channel), P = (i: number) => new Vector3().fromArray(m.pos, i * 3), N = (i: number) => new Vector3().fromArray(m.nor, i * 3), first = s.count;
    const f = Float32Array.from({ length: nv }, (_, i) => where(P(i), this.flesh.forms[m.form[i]].part, this.flesh.forms[m.form[i]]) || 1e-7), made = new Map<number, number>(), at: Vector3[] = [], nor: Vector3[] = [], skins: Skin[] = [], next = new Map<number, number>(), other: number[] = [];
    const put = (a: number, b: number): number => {
      const key = Math.min(a, b) * nv + Math.max(a, b);
      let i = made.get(key);
      if (i !== undefined) return i;
      const t = a === b ? 0 : f[a] / (f[a] - f[b]), p = P(a).lerp(P(b), t), n = N(a).lerp(N(b), t).normalize(), skin = this.skel.skin({});
      for (let e = 0; e < 4; e++) (skin[m.si[a * 4 + e]] += (1 - t) * m.sw[a * 4 + e]), (skin[m.si[b * 4 + e]] += t * m.sw[b * 4 + e]);
      if (o.also) { const q = this.flesh.forms[m.form[a]]; other.push(o.also.where(p, q.part, q) || 1e-7); }
      // (over feathers, which the skin has been told of since it was meshed)
      p.addScaledVector(n, (typeof off === 'number' ? off : off(p, n)) + Math.max(0, -this.flesh.at(p.x, p.y, p.z)));
      made.set(key, (i = at.length));
      at.push(p);
      nor.push(n);
      skins.push(skin);
      return i;
    };
    const idx: number[] = [];
    for (let t = 0; t < m.idx.length; t += 3) {
      const v = [m.idx[t], m.idx[t + 1], m.idx[t + 2]], poly: number[] = [], cut: number[] = [];
      if (!(f[v[0]] > 0) && !(f[v[1]] > 0) && !(f[v[2]] > 0)) continue;
      for (let e = 0; e < 3; e++) {
        const a = v[e], b = v[(e + 1) % 3];
        if (f[a] > 0) poly.push(put(a, a));
        if (f[a] > 0 !== f[b] > 0) { const c = f[a] > 0 ? put(a, b) : put(b, a); poly.push(c); cut.push(f[a] > 0 ? c : -c - 1); }
      }
      for (let e = 1; e + 1 < poly.length; e++) idx.push(poly[0], poly[e], poly[e + 1]);
      // (the edge runs from where the outline leaves the cloth to where it comes back)
      if (cut.length === 2) next.set(cut.find((c) => c >= 0)!, -cut.find((c) => c < 0)! - 1);
    }
    const n0 = at.length, a = new Vector3(), b = new Vector3();
    if (o.even && n0) {
      const own = at.map((p) => p.clone()), sum = at.map(() => new Vector3()), num = new Uint16Array(n0);
      for (let t = 0; t < o.even; t++) {
        sum.forEach((e) => e.set(0, 0, 0));
        num.fill(0);
        for (let k = 0; k < idx.length; k += 3) for (let e = 0; e < 3; e++) { const i = idx[k + e], j = idx[k + ((e + 1) % 3)]; sum[i].add(at[j]); sum[j].add(at[i]); num[i]++; num[j]++; }
        for (let i = 0; i < n0; i++) if (num[i]) { at[i].lerp(a.copy(sum[i]).multiplyScalar(1 / num[i]), 0.6); const h = a.copy(at[i]).sub(own[i]).dot(nor[i]); if (h < 0) at[i].addScaledVector(nor[i], -h); }
      }
      nor.forEach((n) => n.multiplyScalar(1e-9));
      for (let k = 0; k < idx.length; k += 3) { a.copy(at[idx[k + 1]]).sub(at[idx[k]]).cross(b.copy(at[idx[k + 2]]).sub(at[idx[k]])); for (let e = 0; e < 3; e++) nor[idx[k + e]].add(a); }
      nor.forEach((n) => n.normalize());
    }
    const lay = (to: Sink, i: number) => (to.vertex(at[i], nor[i], (Math.abs(nor[i].x) > 0.55 ? at[i].y : at[i].x) * 5, at[i].z * 5, skins[i]), to.count - 1);
    if (!o.also) {
      for (let i = 0; i < n0; i++) lay(s, i);
      for (const i of idx) s.idx.push(first + i);
    } else {
      // (the same points, cut once more along the edge of the pattern)
      const cuts = new Map<number, number>(), two = [s, this.sink(o.also.channel)].map((to) => ({ to, was: new Map<number, number>() })), get = (n: number, i: number) => { const w = two[n]; let v = w.was.get(i); if (v === undefined) w.was.set(i, (v = lay(w.to, i))); return v; };
      const between = (i: number, j: number) => { const key = Math.min(i, j) * n0 + Math.max(i, j); let c = cuts.get(key); if (c === undefined) { const t = other[i] / (other[i] - other[j]); cuts.set(key, (c = at.length)); at.push(at[i].clone().lerp(at[j], t)); nor.push(nor[i].clone().lerp(nor[j], t).normalize()); skins.push(skins[i].map((v, e) => lerp(v, skins[j][e], t)) as Skin); } return c; };
      for (let k = 0; k < idx.length; k += 3) for (const n of [0, 1]) {
        const poly: number[] = [];
        for (let e = 0; e < 3; e++) { const i = idx[k + e], j = idx[k + ((e + 1) % 3)], own = other[i] > 0 === (n === 1); if (own) poly.push(i); if (other[i] > 0 !== other[j] > 0) poly.push(between(i, j)); }
        for (let e = 1; e + 1 < poly.length; e++) two[n].to.idx.push(get(n, poly[0]), get(n, poly[e]), get(n, poly[e + 1]));
      }
    }
    if (this.fur && o.press !== false && n0) this.press(at, 0.024, { nor });
    const lines: Seam[][] = [];
    while (next.size) {
      const one: number[] = [];
      let i = next.keys().next().value as number;
      while (next.has(i)) { one.push(i); const n = next.get(i)!; next.delete(i); i = n; }
      if (one.length > 8) lines.push(one.map((l) => ({ p: at[l], skin: skins[l] })));
    }
    if (o.hem) for (const l of lines) this.hem(o.hem, l, o.edge ?? 0.006);
    return lines;
  }
  /** A roll along an edge of cloth (`shell`), evened out, `r` thick. */
  hem(channel: string, line: Seam[], r: number | [number, number]): void {
    const n = line.length, w = Math.max(2, Math.round(n / 40)), pts = line.map((_, i) => { const m = new Vector3(); for (let d = -w; d <= w; d++) m.add(line[(i + d + n) % n].p); return m.multiplyScalar(1 / (2 * w + 1)); }), step = Math.max(1, Math.floor(n / 48)), pick = pts.map((_, i) => i).filter((i) => i % step === 0 && n - i >= step);
    sweep(this.sink(channel), pick.map((i) => pts[i]), typeof r === 'number' ? r : () => r, (_p, f) => line[pick[Math.round(f * pick.length) % pick.length]].skin, { closed: true, cols: 8 });
  }
  /** A cord, a rein, a strap of its own through points, each moved as the skin is there (or as `skin` says). `r` its half width, or two of them, or what they are along it (0 to 1). `per`: how many places it is drawn with for each point (4; 1 where the points are close already). */
  cord(channel: string, pts: (V3 | Vector3)[], r: number | [number, number] | ((f: number) => number | [number, number]), skin?: Skin | ((p: Vector3) => Skin), o: SweepOpts & { per?: number } = {}): void {
    const c = curve(pts.map(v3)), n = Math.max(6, Math.round(pts.length * (o.per ?? 4))), line = Array.from({ length: n + 1 }, (_, i) => c(i / n)), rr = Array.isArray(r) ? () => r : r;
    sweep(this.sink(channel), line, rr, skin ?? this.skinAt, { cols: 8, caps: true, ...o });
  }

  /** Where a thing is hung or put, for what is worn and for a game (`Animal.anchor`). */
  anchor(name: string, a: { bone: string; at: V3 | Vector3; up?: V3 | Vector3; ahead?: V3 | Vector3; r?: number }): Anchor {
    const up = v3(a.up ?? [0, 1, 0]).normalize(), ahead = v3(a.ahead ?? [0, 0, 1]);
    ahead.addScaledVector(up, -ahead.dot(up)).normalize();
    return (this.anchors[name] = { bone: a.bone, at: v3(a.at), up, ahead, r: a.r ?? 0.1 });
  }
  /**
   * The places every animal has unless its species has put them itself: `hat` (the top of the skull), `neck` (the
   * middle of a collar inside the neck, `ahead` the way the neck goes), `saddle` (the back over the root bone), `nose`,
   * `mouth` (where a thing is carried), `girth` (the middle of the trunk just behind the forelegs), `tail` (the root of the tail).
   */
  usual(): void {
    this.placed = new Set(Object.keys(this.anchors));
    const { roles } = this.skel, at = (n: string) => this.skel.at[this.skel.index[n]].clone(), put = (n: string, f: () => void) => { if (!this.anchors[n]) try { f(); } catch { /* an animal without one */ } };
    const eye = roles.eye && this.skel.has('Left' + roles.eye) ? at('Left' + roles.eye) : null, head = at(roles.head), mid = eye ? head.clone().lerp(new Vector3(0, eye.y, eye.z), 0.55) : head;
    put('hat', () => { const p = this.flesh.hit(mid, [0, 1, 0]), w = this.flesh.hit(mid, [1, 0, 0]); if (p) this.anchor('hat', { bone: roles.head, at: p, r: w ? w.x : 0.08 }); });
    put('nose', () => { const p = this.flesh.hit([0, eye ? eye.y - 0.02 : head.y, eye ? eye.z : head.z], [0, -0.25, 1]); if (p) this.anchor('nose', { bone: roles.head, at: this.snout(p), up: [0, 0.3, 1], ahead: [0, 0, 1] }); });
    put('mouth', () => { const n = this.anchors.nose; if (n) this.anchor('mouth', { bone: roles.jaw ?? roles.head, at: n.at.clone().add(new Vector3(0, -0.06, -0.05)) }); });
    if (roles.neck.length) put('neck', () => {
      const line = [...roles.neck, roles.head].map(at), c = curve(line), p = c(0.5), d = c(0.62).sub(c(0.38)).normalize(), ring = this.ring(p, d, 12, 0, false, this.throat()), m = ring.reduce((a, r) => a.add(r.p), new Vector3()).multiplyScalar(1 / 12), r = ring.reduce((a, q) => a + q.p.distanceTo(m), 0) / 12;
      this.anchor('neck', { bone: roles.neck[Math.floor(roles.neck.length / 2)], at: m, up: new Vector3(0, d.z, -d.y), ahead: d, r });
    });
    const root = this.skel.names[0];
    put('saddle', () => { const c = this.within(at(root)), p = this.flesh.hit(c, [0, 1, 0], 2, true), w = this.flesh.hit(c, [1, 0, 0], 2, true); if (p) this.anchor('saddle', { bone: root, at: p, r: w ? w.x - c.x : 0.15 }); });
    const fore = this.skel.legs.find((l) => l.kind === 'fore');
    if (fore) put('girth', () => { const e = at(fore.bones[1] ?? fore.bones[0]), c = at(root), ch = at(roles.front[roles.front.length - 1] ?? root), z = e.z - 0.07, t = clamp((z - c.z) / (ch.z - c.z || 1), 0, 1), p = new Vector3(0, lerp(c.y, ch.y, t) - 0.03, z); this.anchor('girth', { bone: root, at: p, r: (this.flesh.hit(p, [1, 0, 0], 2, true) ?? p).x }); });
    if (roles.tail.length) put('tail', () => { const t = this.tail(); this.anchor('tail', { bone: t.bone, at: t.p, ahead: t.d, up: [0, 1, 0.01], r: t.r }); });
  }
  /** The end of a long snout, where a way out of the eyes comes out half way along it; as it is where it is as good as there. */
  private snout(p: Vector3): Vector3 {
    const { roles } = this.skel, head = this.only(roles.head), out = p.clone();
    for (let i = -6; i <= 4; i++) {
      const y = p.y + i * 0.02, q = this.flesh.hit([0, y, p.z + 0.7], [0, 0, -1], 0.72);
      if (q && q.z > out.z && this.flesh.at(q.x, q.y, q.z, head) < 0.01) out.copy(q);
    }
    return out.z - p.z > 0.1 ? out : p;
  }
  /** The places the species has put itself. */
  private placed = new Set<string>();
  /** A joint that lies outside the body (a coiled serpent's root is on the ground between its coils), brought into the flesh over it. */
  private within(p: Vector3): Vector3 {
    if (this.flesh.at(p.x, p.y, p.z) < 0) return p;
    const q = this.flesh.onto(p);
    return q.p.addScaledVector(q.n, -0.02);
  }
  private worn: Anchor | null = null;
  /** Where a collar goes: the neck's place, or as much lower down the neck as it takes to be clear of the chin (`need('neck')` is halfway, whatever is there). */
  collar(): Anchor {
    if (this.worn) return this.worn;
    const a = this.need('neck'), { neck, head } = this.skel.roles;
    if (this.placed.has('neck') || !neck.length) return (this.worn = a);
    const c = curve([...neck, head].map((b) => this.skel.at[this.skel.index[b]].clone())), over = this.skel.names.flatMap((b, i) => (this.skel.isUnder(b, head) ? [i] : [])), own = this.throat();
    for (let f = 0.5; f > 0.14; f -= 0.06) {
      const p = c(f), d = c(f + 0.12).sub(c(Math.max(0, f - 0.12))).normalize(), ring = this.ring(p, d, 12, 0, false, own);
      if ([4, 5, 6].some((i) => { const s = own.of ? this.flesh.weigh(...(ring[i].p.toArray() as V3), undefined, own.of).skin : this.trunkAt(ring[i].p); return over.reduce((v, b) => v + s[b], 0) > 0.3; })) continue;
      if (f === 0.5) break;
      const m = ring.reduce((v, q) => v.add(q.p), new Vector3()).multiplyScalar(1 / 12);
      return (this.worn = { bone: neck[Math.min(neck.length - 1, Math.floor(f * neck.length))], at: m, up: new Vector3(0, d.z, -d.y), ahead: d, r: ring.reduce((v, q) => v + q.p.distanceTo(m), 0) / 12 });
    }
    return (this.worn = a);
  }
  private skull: (Anchor & { dome: number; m: Matrix4 }) | null = null;
  /**
   * Where a hat sits: at the `hat` place, or as near to it as there is room between the ears, horns and eye stalks (a
   * little ahead of them, as on a donkey), and as wide as that room is (`r`, the inside of its brow band; never more than
   * 0.92 of the head). Its middle lies in the plane of the band, tipped as the skull is there; `dome` is how far the skull
   * rises over that plane inside it, `m` stands a thing on it. Call `cap` to press the hair under it.
   */
  crown(): Anchor & { dome: number; m: Matrix4 } {
    if (this.skull) return this.skull;
    const a = this.need('hat'), want = a.r * 0.92, stand: [number, number][] = [], q = new Vector3(), low = a.at.y - want * 0.45, high = a.at.y + want * 1.2, src = this.fur ?? this.mesh;
    const see = (s: Sink, from: number, to: number) => {
      for (let i = from; i < to; i++) {
        q.fromArray(s.pos, i * 3);
        if (q.y < low || q.y > high || Math.abs(q.z - a.at.z) > want * 3 || Math.abs(q.x - a.at.x) > want * 1.1 || (this.flesh.at(q.x, q.y, q.z) < 0.004 + want * 0.04 && q.y < a.at.y + want * 0.1)) continue;
        stand.push([q.x - a.at.x, q.z]);
      }
    };
    for (const t of this.tags) { const s = src.sinks.get(t.sink); if (s && t.on[0] !== '~' && t.on !== 'lid' && !HAIR.has(t.on) && !this.yields.has(t.on)) see(s, t.from, t.to); }
    for (const [n, s] of src.sinks) if (n !== 'coat' && !SOFT.has(n) && !this.tags.some((t) => t.sink === n)) see(s, 0, s.count);
    const room = (z: number) => stand.reduce((m, e) => Math.min(m, Math.hypot(e[0], e[1] - z)), Infinity) - want * 0.08, down = (x: number, z: number): number | null => {
      for (let y = a.at.y + want * 0.9, k = 0; k < 60 && y > a.at.y - want * 1.6; k++) { const d = this.flesh.at(x, y, z); if (d < 0.0012) return y; y -= Math.max(0.0015, d * 0.9); }
      return null;
    };
    // (and no further ahead than over the brows)
    const { eye } = this.skel.roles, e = eye && this.skel.has('Left' + eye) ? this.skel.at[this.skel.index['Left' + eye]] : null, least = want * 0.66;
    const brow = (z: number, top: number) => (e && Math.abs(e.x - a.at.x) < want * 1.5 && e.y < a.at.y + want * 0.3 && e.y > top - want * 1.1 ? Math.max(0, z + least * 0.9 - (e.z + (Math.abs(e.x - a.at.x) > want * 0.75 ? want * 0.3 : 0))) : 0);
    let best = a.at.z, value = -Infinity;
    for (let i = -8; i <= 14; i++) {
      const z = a.at.z + i * want * 0.1, top = down(a.at.x, z);
      if (top === null || top < a.at.y - want * 0.75) continue;
      const v = Math.min(want, room(z)) - Math.abs(z - a.at.z) * (z < a.at.z ? 0.5 : 0.2) - (a.at.y - top) * 0.3 - brow(z, top) * 3;
      if (v > value + 1e-6) (value = v), (best = z);
    }
    const r = clamp(room(best), least, want), mid = down(a.at.x, best) ?? a.at.y, rim: [number, number][] = [];
    for (let i = 0; i < 16; i++) { const t = (i / 16) * TAU, z = r * Math.cos(t), y = down(a.at.x + r * Math.sin(t), best + z); if (y !== null) rim.push([z, y]); }
    // (what stands up out of the skull, or falls away from it, does not tip the hat)
    const some = rim.map((e) => e[1]).sort((u, v) => u - v)[rim.length >> 1] ?? mid, on = rim.filter((e) => Math.abs(e[1] - some) < r * 0.8), mz = on.reduce((s, e) => s + e[0], 0) / (on.length || 1), my = on.reduce((s, e) => s + e[1], 0) / (on.length || 1), var2 = on.reduce((s, e) => s + (e[0] - mz) ** 2, 0) || 1, slope = clamp(on.reduce((s, e) => s + (e[0] - mz) * (e[1] - my), 0) / var2, -0.35, 0.18);
    const fall = on.map((e) => e[1] - e[0] * slope).sort((u, v) => u - v), base = Math.min(mid - r * 0.06, Math.max(mid - r * 0.8, fall[Math.floor(fall.length * 0.2)] ?? mid)), up = new Vector3(0, 1, -slope).normalize(), at = new Vector3(a.at.x, base, best), ahead = new Vector3(0, slope, 1).normalize();
    const m = new Matrix4().makeBasis(new Vector3().crossVectors(up, ahead), up, ahead).setPosition(at);
    return (this.skull = { bone: a.bone, at, up, ahead, r, dome: Math.max(0, mid - base) * up.y, m });
  }
  /** The hair, spines and feathers under a hat give way: over a circle of `r` round a place of the head, square to `up`. */
  cap(at: Vector3 = this.crown().at, r = this.crown().r, up = this.crown().up): void {
    if (!this.fur) return;
    const x = new Vector3(0, 0, 1).addScaledVector(up, -up.z).normalize(), z = new Vector3().crossVectors(x, up), pts: Vector3[] = [], step = Math.max(0.012, r * 0.22);
    for (let u = -r; u <= r; u += step) for (let v = -r; v <= r; v += step) if (u * u + v * v <= r * r * 1.02) pts.push(this.flesh.onto(at.clone().addScaledVector(x, u).addScaledVector(z, v).addScaledVector(up, r * 0.5), true).p);
    this.press(pts, step * 1.3);
  }
  private ends: { c: (f: number) => Vector3; of: Forms; clear: number } | null = null;
  /**
   * A place on the tail, `f` of the way from where it comes clear of the rump (0) to its end (1): its middle, the way it
   * goes there, half its width, its forms alone (for `strap` and `ring`), and the bone that moves it. `tube` is there where the
   * tail is no flesh but a mesh tagged `tail`: hand it on to `strap` with `of`.
   */
  tail(f = 0): { p: Vector3; d: Vector3; r: number; of: Forms; tube?: number; bone: string; skin: Skin } {
    const { tail } = this.skel.roles, wide = (p: Vector3, d: Vector3, of: Forms) => { const q = this.ring(p, d, 8, 0, true, { of }).map((e) => e.p.distanceTo(p)).sort((a, b) => a - b); return (q[3] + q[4]) / 2; };
    if (!tail.length) throw new Error('this animal has no tail');
    if (!this.ends) {
      const js = tail.map((b) => this.skel.at[this.skel.index[b]].clone()), n = js.length, own = this.only(...tail), apart = own.length > 0 || this.tags.some((t) => t.on === 'tail'), of = apart ? own : this.flesh.forms, rest = apart ? this.flesh.forms.filter((q) => !own.includes(q)) : [], last = js[n - 1], way = n > 1 ? last.clone().sub(js[n - 2]) : last.clone().sub(this.skel.at[Math.max(0, this.skel.parent[this.skel.index[tail[0]]])]), on = last.clone().add(way);
      // (its last bone goes on to where the flesh ends; a tail without flesh of its own is where the body tapers off)
      for (let t = 1; t > 0.1 && this.flesh.at(on.x, on.y, on.z, of) > 0; t -= 0.15) on.copy(last).addScaledVector(way, t);
      const c = curve([...js, on]), dir = (v: number) => c(Math.min(1, v + 0.04)).sub(c(Math.max(0, v - 0.04))).normalize();
      let clear = 0;
      if (rest.length) for (; clear < 0.6; clear += 0.03) { const p = c(clear); if (this.flesh.at(p.x, p.y, p.z, rest) > 0.9 * wide(p, dir(clear), of) + 0.004) break; }
      this.ends = { c, of, clear };
    }
    const { c, of, clear } = this.ends, v = lerp(clear, 1, f), p = c(v), d = c(Math.min(1, v + 0.04)).sub(c(Math.max(0, v - 0.04))).normalize(), skin = this.flesh.weigh(p.x, p.y, p.z, undefined, of).skin.slice(), bone = tail.reduce((a, b) => (skin[this.skel.index[b]] > skin[this.skel.index[a]] ? b : a), tail[0]);
    const mesh = this.tags.filter((t) => t.on === 'tail');
    if (mesh.length) {
      const q = new Vector3(), m = new Vector3(), src = this.fur ?? this.mesh, near: Vector3[] = [];
      for (const t of mesh) { const s = src.sinks.get(t.sink); if (s) for (let i = t.from; i < t.to; i++) if (Math.abs(q.fromArray(s.pos, i * 3).sub(p).dot(d)) < 0.012 && q.length() < 0.12) near.push(q.clone().add(p)); }
      if (near.length > 5) {
        near.forEach((e) => m.addScaledVector(e, 1 / near.length));
        const far = near.map((e) => e.distanceTo(m)).sort((a, b) => a - b), r = far[Math.floor(far.length * 0.6)];
        return { p: m, d, r, of, tube: r, bone, skin: this.on(bone) };
      }
    }
    return { p, d, r: wide(p, d, of), of, bone, skin };
  }
  /** A matrix that stands a thing (made at the origin, +Y up, +Z ahead) on an anchor. */
  stand(name: string, o: { up?: number; ahead?: number; left?: number; tilt?: number; scale?: number } = {}): Matrix4 {
    const a = this.need(name), y = a.up, z = a.ahead, x = new Vector3().crossVectors(y, z), m = new Matrix4().makeBasis(x, y, z);
    m.setPosition(a.at.clone().addScaledVector(y, o.up ?? 0).addScaledVector(z, o.ahead ?? 0).addScaledVector(x, o.left ?? 0));
    if (o.tilt) m.multiply(new Matrix4().makeRotationX(o.tilt * DEG));
    return o.scale ? m.scale(new Vector3(o.scale, o.scale, o.scale)) : m;
  }
  need(name: string): Anchor {
    const a = this.anchors[name];
    if (!a) throw new Error(`this animal has no place called ${name}`);
    return a;
  }
}

/** A smooth way through points, by how far along it (0 to 1). */
export function curve(p: Vector3[]): (f: number) => Vector3 {
  const n = p.length, len = [0];
  for (let i = 1; i < n; i++) len.push(len[i - 1] + p[i].distanceTo(p[i - 1]));
  const all = len[n - 1] || 1, tan = (i: number): Vector3 => {
    if (i <= 0) return p[1].clone().sub(p[0]).multiplyScalar(1 / (len[1] || 1));
    if (i >= n - 1) return p[n - 1].clone().sub(p[n - 2]).multiplyScalar(1 / (len[n - 1] - len[n - 2] || 1));
    const h0 = len[i] - len[i - 1] || 1e-6, h1 = len[i + 1] - len[i] || 1e-6;
    return p[i].clone().sub(p[i - 1]).multiplyScalar(h1 / h0).add(p[i + 1].clone().sub(p[i]).multiplyScalar(h0 / h1)).multiplyScalar(1 / (h0 + h1));
  };
  const T = p.map((_, i) => (n > 1 ? tan(i) : new Vector3()));
  return (f) => {
    if (n === 1) return p[0].clone();
    const s = clamp(f, 0, 1) * all;
    let i = 0;
    while (i < n - 2 && s > len[i + 1]) i++;
    const h = len[i + 1] - len[i] || 1e-6, u = (s - len[i]) / h, u2 = u * u, u3 = u2 * u;
    return p[i].clone().multiplyScalar(2 * u3 - 3 * u2 + 1).addScaledVector(T[i], (u3 - 2 * u2 + u) * h).addScaledVector(p[i + 1], -2 * u3 + 3 * u2).addScaledVector(T[i + 1], (u3 - u2) * h);
  };
}
export { otherSide };
