import { BufferAttribute, BufferGeometry, Matrix4, Mesh, Object3D, Quaternion, Vector3 } from 'three';
import type { PropCord } from './props/base';

/**
 * A rope that moves: the thong of a whip, the line of a grappling hook, a lead rope to a beast's halter, a hose. A
 * prop says it has one (`PropDef.cords`), drawn straight; here it is a chain of points in the scene, and the mesh is
 * bent to go by them.
 *
 *   const cord = cordOf(whip)!;        // or cordsOf(prop), or cordOf(prop, 'rope')
 *   cord.tie(horse, [0, 1.4, 0.9]);    // its far end is fast to a thing of the scene, or to a place in it
 *   cord.fly([0, 3, 4], { holds: true }); // the end is thrown there, the line running out behind it
 *
 * What a `Flexoid` holds is moved by its own `update(dt)`, and hangs over its ground (`object.position.y`), clear of its
 * trunk, head and legs. A thing no flexoid has is moved by whoever has it: `cord.update(dt)` each frame. The points
 * fall, keep their distance from each other, are slowed by the air and by the ground they lie on, and go no nearer
 * together round a bend than the cord is stiff. A frame that was too long to follow (a tab that was away, a clip put
 * at another moment) lets it hang still where it now is; so does `settle()`. The state is each prop's own: two of the
 * same out of one pack move apart from each other.
 */
export interface CordAround {
  /** Where the ground is: a height, or by place. */
  ground?: number | ((x: number, z: number) => number);
  /** What it does not go through: capsules, seven numbers each (one end, the other end, the radius), in the scene. */
  solids?: Float32Array | null;
  /** The middle of the fist of the hand the thing is not in, in the scene: what has the cord part way along where `other` is on. */
  other?: Vector3 | null;
}

/** The step the points are moved by, seconds; a frame longer than `LONG` is not followed but hung still. */
const H = 1 / 480, LONG = 0.12, G = 9.81;
/** How hard it lies on the ground: the share of its weight that holds it there. */
const RUB = 0.7;
const FAST = 90;

const CORDS = new WeakMap<Object3D, Cord[]>();
const NONE: readonly Cord[] = [];
/** The cords of a prop, in the order it has them; none for a thing without. */
export const cordsOf = (prop: Object3D): readonly Cord[] => CORDS.get(prop) ?? NONE;
/** One cord of a prop, by its name (default: the first). */
export const cordOf = (prop: Object3D, name?: string): Cord | null => cordsOf(prop).find((c) => name === undefined || c.name === name) ?? null;

/** How many joints a cord moves by. */
const jointsOf = (def: PropCord): number => def.points ?? Math.min(Math.max(Math.round(def.length / 0.085), 8), 30);
/**
 * A cord as a mesh with bones, for a renderer that bends it on the card (docs/NATIVE.md, "Props"): how far along it each bone
 * is, two a joint. A vertex of the straight mesh hangs on the two bones it is between, and what is past the end on one more.
 * A cord made of a mesh that has its vertices there (one a bone will do) says in `rows` where they are.
 */
export const cordBones = (def: PropCord): number[] => { const n = 2 * jointsOf(def); return Array.from({ length: n + 1 }, (_, i) => (def.length * i) / n); };

const inv = new Matrix4(), v = new Vector3(), a = new Vector3(), b = new Vector3(), t = new Vector3(), up = new Vector3(), x = new Vector3(), y = new Vector3(), c = new Vector3(), was = new Vector3(), turn = new Quaternion();
const smooth = (e0: number, e1: number, at: number) => ((s) => s * s * (3 - 2 * s))(Math.min(Math.max((at - e0) / (e1 - e0), 0), 1));

interface Piece {
  geometry: BufferGeometry;
  /** The straight mesh and its normals, and both as they are when what is at the end has opened (`PropCord.opens`). */
  pos: Float32Array;
  nor: Float32Array;
  open: { pos: Float32Array; nor: Float32Array } | null;
  /** It is the open shape itself (`opens.part`), shown in the place of the other. */
  spread: boolean;
  mesh: Mesh;
  /** Which ring of the cord each vertex is on. */
  ring: Uint16Array;
}

export class Cord {
  /** Where its points are, in the scene: from where it leaves the thing to its far end (and to the end of what hangs there, `PropCord.tip`). */
  readonly points: Vector3[];
  /** How long it is now, metres in the thing's own measure: `PropCord.length`, or as far as it has run out. */
  length: number;
  /** Its ground, where that is not the one of who has the thing: a height, or by place. */
  ground: number | ((x: number, z: number) => number) | null = null;
  /** The other hand has it, `PropCord.other` metres along (`Flexoid.propAt` says so for a clip). */
  other = false;
  /** How far what is at its end has opened, 0..1 (`PropCord.opens`). It opens as it is swung or flies, and stays so where it was thrown. */
  open = 0;

  private n: number;
  private p: Float64Array;
  private q: Float64Array;
  private s: Float64Array;
  private seg: Float64Array;
  private w: Float64Array;
  private air: Float64Array;
  private pieces: Piece[] = [];
  private rings: number[] = [];
  private frames: Float64Array;
  /** The frame of what is past the end, where something hangs there. */
  private last: Float64Array | null = null;
  private root = new Vector3();
  private rootWas = new Vector3();
  private way = new Vector3();
  private wayWas = new Vector3();
  private hand = new Vector3();
  private handWas = new Vector3();
  private far = new Vector3();
  private farWas = new Vector3();
  private solidsWas = new Float32Array(0);
  private flat = new Vector3(0, 1, 0);
  private fast: { object: Object3D | null; at: Vector3 } | null = null;
  private flight: { to: Vector3; from: Vector3; way: Vector3; t: number; len: number; holds: boolean; begun: boolean } | null = null;
  /** Which way what is at the end lies where it has come to hold. */
  private lies: Vector3 | null = null;
  private thrown = false;
  private heavy = 0;
  private whirled = 0;
  private round = new Vector3();
  private held = false;
  private fresh = true;
  private size = 1;

  constructor(private object: Object3D, readonly name: string, readonly def: PropCord, meshes: Mesh[], spread: Mesh[] = [], private mirror = false) {
    const joints = jointsOf(def);
    this.length = def.length;
    this.n = joints + 1 + (def.tip ? 1 : 0);
    this.points = Array.from({ length: this.n }, () => new Vector3());
    this.p = new Float64Array(this.n * 3);
    this.q = new Float64Array(this.n * 3);
    this.s = new Float64Array(this.n * 3);
    this.seg = new Float64Array(this.n - 1);
    // the weight of each point: thinner towards the end, and what hangs there
    this.w = new Float64Array(this.n);
    this.air = new Float64Array(this.n);
    for (let i = 0; i < this.n; i++) this.w[i] = 1 / Math.max(1 - (1 - (def.taper ?? 1)) * (i / joints), 0.05);
    this.load(def.weight ?? 0);
    for (const mesh of meshes) this.take(mesh);
    for (const mesh of spread) this.take(mesh, true);
    this.frames = new Float64Array(this.rings.length * 12);
    this.lie();
    const list = CORDS.get(object);
    list ? list.push(this) : CORDS.set(object, [this]);
  }

  /** How heavy what hangs at the end is, against the whole of the cord. */
  private load(weight: number): void {
    const end = this.n - 1, joints = end - (this.def.tip ? 1 : 0), w = 1 / Math.max(weight * joints + Math.max(this.def.taper ?? 1, 0.05), 0.05);
    this.w[end] = this.w[joints] = w;
    this.heavy = weight;
  }

  /** The end is fast to something: a thing of the scene (`at`: where on it, in its own frame) or a place in the scene. Null lets go of it. */
  tie(to: Object3D | Vector3 | [number, number, number] | null, at: Vector3 | [number, number, number] = [0, 0, 0]): this {
    const vec = (p: Vector3 | [number, number, number]) => (Array.isArray(p) ? new Vector3(...p) : p.clone());
    const had = !!this.fast;
    this.fast = !to ? null : to instanceof Object3D ? { object: to, at: vec(at) } : { object: null, at: vec(to) };
    this.flight = this.lies = null;
    if (this.fast && !had && !this.fresh) this.end(this.farWas);
    return this;
  }

  /**
   * The end is thrown to a place in the scene, what hangs at it foremost (its middle comes to that place), and is there in `time` seconds (default: by how far it is), the line
   * running out behind it as far as it goes (`PropCord.runs`). With `holds` it is fast there then (a hook that bites);
   * without, it falls where it is.
   */
  fly(to: Vector3 | [number, number, number], o: { time?: number; holds?: boolean } = {}): this {
    this.fast = this.lies = null;
    this.flight = { to: Array.isArray(to) ? new Vector3(...to) : to.clone(), from: new Vector3(), way: new Vector3(), t: 0, len: o.time ?? 0, holds: !!o.holds, begun: false };
    this.thrown = true;
    return this;
  }

  /**
   * It is whirled: from the hand that swings it, it stands out that way (a direction in the scene) as far as `much` says,
   * 0 not at all to 1. To be said again every frame, the way going round; what the rope makes of it, it makes itself: it
   * comes round after the way and hangs a little under it. `Flexoid.propAt` does it for a clip that whirls one. Null: no more.
   */
  swing(way: Vector3 | null, much = 1): this {
    if (!way || much <= 0) this.whirled = 0;
    else (this.whirled = Math.min(much, 1)), this.round.copy(way).normalize();
    return this;
  }

  /** What it has at its end is let go of (the stone of a sling), or with `false` is there again. */
  loose(on = true): this {
    this.thrown = on;
    if (!on) this.open = 0;
    this.load((this.def.weight ?? 0) * (on ? 0.12 : 1));
    return this;
  }

  /** Whether the end is on its way somewhere (`fly`), or fast to something. */
  get flying(): boolean {
    return !!this.flight;
  }
  get tied(): boolean {
    return !!this.fast;
  }

  /** It is as it was before it was tied or thrown: its own length, its end free, hanging still from the next update. */
  back(): this {
    if (!this.fast && !this.thrown) return this;
    this.fast = this.flight = this.lies = null;
    this.loose(false);
    this.length = this.def.length;
    this.open = this.whirled = 0;
    this.fresh = true;
    return this;
  }

  /** It hangs still, from the next update on, wherever it is then. */
  settle(): this {
    this.fresh = true;
    return this;
  }

  /** Move it by a frame. What a `Flexoid` holds is moved by the flexoid. */
  update(dt: number, around: CordAround = {}): void {
    const { object, def } = this;
    object.updateWorldMatrix(true, false);
    this.size = object.matrixWorld.getMaxScaleOnAxis();
    const m = this.mirror ? -1 : 1, [ox, oy, oz] = def.out ?? [0, 0, 1];
    this.root.set(m * def.at[0], def.at[1], def.at[2]).applyMatrix4(object.matrixWorld);
    this.way.set(m * ox, oy, oz).transformDirection(object.matrixWorld);
    const hand = this.other && def.other !== undefined ? around.other ?? null : null;
    if (hand) this.hand.copy(hand);
    if (this.held !== !!hand) (this.held = !!hand), this.handWas.copy(this.hand);
    // (what the other hand has not got is still in the coil)
    if (!this.thrown && !this.fast && def.idle !== undefined) this.length = this.held ? def.length : def.idle;
    if (this.fast) this.end(this.far);
    // (a clip put at another moment, a tab that was away: it is not followed there)
    const jump = this.root.distanceTo(this.rootWas), still = dt <= 0 && jump < 1e-4;
    if (this.fresh) this.hang(around);
    else if (dt > LONG || (dt <= 0 && !still) || jump > 0.4 * this.size + 12 * dt) this.fresh = true, this.hang(around);
    else if (dt > 0) this.move(dt, around, def.drag ?? 0.35);
    else return;
    this.rootWas.copy(this.root), this.wayWas.copy(this.way), this.handWas.copy(this.hand), this.farWas.copy(this.far);
    if (around.solids) this.solidsWas.length === around.solids.length ? this.solidsWas.set(around.solids) : (this.solidsWas = around.solids.slice());
    this.points.forEach((p, i) => p.fromArray(this.p, i * 3));
    // what is at the end opens as it is swung round, and stays open once it is thrown
    if (def.opens) {
      const e = (this.n - 1) * 3, from = def.opens.from ?? 2, speed = Math.hypot(this.s[e], this.s[e + 1], this.s[e + 2]) / this.size, to = this.thrown ? (this.lies ? def.opens.holds ?? 1 : 1) : def.opens.thrown ? 0 : smooth(from, from + 2.5, speed);
      this.open += (to - this.open) * (1 - Math.exp(-dt * (this.thrown ? def.opens.rate ?? 9 : 5)));
    }
    this.bend(dt);
  }

  // ---- the chain ---------------------------------------------------------------------

  /** Where the end is made fast, in the scene. */
  private end(out: Vector3): Vector3 {
    const { object, at } = this.fast!;
    out.copy(at);
    if (object) object.updateWorldMatrix(true, false), out.applyMatrix4(object.matrixWorld);
    return out;
  }

  private measure(): void {
    const joints = this.n - 1 - (this.def.tip ? 1 : 0), l = (this.length * this.size) / joints;
    for (let i = 0; i < joints; i++) this.seg[i] = l;
    if (this.def.tip) this.seg[joints] = this.def.tip * this.size;
  }

  /** Let it hang still from where it is: as it lies in the hand at rest, then a second and a half of falling through something thick. */
  private hang(around: CordAround): void {
    this.fresh = false;
    if (!this.flight) {
      this.shape(this.p);
      for (let i = 0; i < this.n; i++) v.fromArray(this.p, i * 3).applyMatrix4(this.object.matrixWorld).toArray(this.p, i * 3);
      // (with its end fast somewhere: along the way there)
      if (this.fast) for (let i = 0; i < this.n; i++) v.copy(this.root).lerp(this.far, i / (this.n - 1)).toArray(this.p, i * 3);
    }
    this.s.fill(0);
    this.rootWas.copy(this.root), this.wayWas.copy(this.way), this.handWas.copy(this.hand), this.farWas.copy(this.far);
    this.solidsWas = around.solids ? around.solids.slice() : new Float32Array(0);
    const flight = this.flight;
    this.flight = null;
    // (all of it alike: a light end falls no slower than the rest here, or it would be left half way down)
    this.move(1.5, around, 4, 1 / 240, true);
    // (and the last of it by the steps it is moved by, which hold a bend a little otherwise: a whip's light end would make a flick of the difference)
    this.move(0.5, around, 12, H, true);
    this.flight = flight;
    this.s.fill(0);
  }

  private move(dt: number, around: CordAround, drag: number, step = H, alike = false): void {
    const { n, p, q, s, seg, w, def, size } = this, S = Math.max(1, Math.ceil(dt / step - 1e-6)), h = dt / S;
    // (the air slows what is light more than what is heavy)
    const air = this.air;
    for (let i = 0; i < n; i++) air[i] = Math.exp(-drag * h * (alike ? 1 : Math.min(Math.max(w[i], 1 / 3), 12)));
    const ground = this.ground ?? around.ground ?? 0, thick = def.thick * size, last = n - 1, tipOn = def.tip ? last - 1 : last;
    const fly = this.flight;
    if (fly && !fly.begun) {
      fly.begun = true;
      fly.from.fromArray(p, tipOn * 3);
      fly.way.fromArray(p, last * 3).sub(fly.from).normalize();
      // (it comes down on the far side by half of what it is long)
      if (def.tip && !def.opens?.level) fly.to.sub(c.copy(fly.to).sub(fly.from).setY(0).normalize().multiplyScalar(def.tip * size * 0.5));
      if (!fly.len) fly.len = Math.min(Math.max(fly.from.distanceTo(fly.to) / (9 * size), 0.35), 1.3);
    }
    const solids = around.solids ?? null, sw = this.solidsWas, stiff = def.stiff ?? 0;
    // the nearest two points with one between them come together round a bend: as near as it is stiff, 0 limp to 1 a rod
    const bend = Math.sin((Math.PI / 2) * (0.35 + 0.65 * stiff));
    // (on a line that has run out the other hand has it where that is, not where it had it before)
    const far = this.thrown ? (this.root.distanceTo(this.hand) * 1.04) / size : def.other ?? 0, grip = this.held && def.other !== undefined ? Math.min(Math.max(Math.round((far / this.length) * tipOn), 1), last) : -1;
    // (what is heavy at its end draws a cord out: it is gone over more often)
    const passes = this.heavy > 1 ? 3 : this.heavy > 0.3 || n > 26 ? 2 : 1;
    this.measure();
    for (let k = 0; k < S; k++) {
      const f = (k + 1) / S;
      for (let i = 3; i < n * 3; i += 3) {
        s[i + 1] -= G * size * h;
        const slow = air[i / 3];
        for (let d = 0; d < 3; d++) (s[i + d] *= slow), (q[i + d] = p[i + d]), (p[i + d] += s[i + d] * h);
      }
      a.lerpVectors(this.rootWas, this.root, f);
      a.toArray(p, 0);
      b.lerpVectors(this.wayWas, this.way, f).normalize();
      let pin = -1;
      if (fly) {
        const at = fly.t + f * dt, T = fly.len, u = Math.min(at / T, 1);
        // (the way a thing goes that is thrown: level at an even speed, up and down as it falls)
        c.lerpVectors(fly.from, fly.to, u);
        c.y += 0.5 * G * size * T * T * u * (1 - u);
        if (at <= T || fly.holds) {
          (pin = tipOn), c.toArray(p, pin * 3);
          if (def.tip) {
            // what is at the end goes first, the way it flies, and lies level where it comes to
            v.copy(fly.to).sub(fly.from).multiplyScalar(1 / T), (v.y += 0.5 * G * size * T * (1 - 2 * u) * (1 - 0.8 * u)), v.normalize();
            v.lerpVectors(fly.way, v, smooth(0, 0.3, u)).normalize();
            c.addScaledVector(v, seg[tipOn]).toArray(p, last * 3), c.addScaledVector(v, -seg[tipOn]);
            if (u >= 1) (this.lies ??= new Vector3()).copy(v);
          }
        }
        // the line runs out behind it
        const need = (c.distanceTo(a) * 1.05) / size;
        if (need > this.length) (this.length = Math.min(need, def.runs ?? this.length)), this.measure();
      } else if (this.fast) {
        pin = tipOn;
        c.lerpVectors(this.farWas, this.far, f).toArray(p, pin * 3);
        if (def.tip && this.lies) c.addScaledVector(this.lies, seg[tipOn]).toArray(p, last * 3);
      }
      const both = pin >= 0 && !!def.tip && (!!fly || !!this.lies);
      if (grip > 0) t.lerpVectors(this.handWas, this.hand, f).toArray(p, grip * 3);
      // whirled: the free end is brought round to stand out from the hand, all of it at one rate
      if (this.whirled && !fly && !this.fast) {
        const at = Math.max(grip, 0), gain = 1 - Math.exp(-22 * this.whirled * h);
        let far = 0;
        for (let i = at + 1; i < n; i++) {
          far += seg[i - 1];
          for (let d = 0; d < 3; d++) p[i * 3 + d] += (p[at * 3 + d] + this.round.getComponent(d) * far - p[i * 3 + d]) * gain;
        }
      }
      const free = (i: number) => (i === 0 || i === pin || i === grip || (both && i === last) ? 0 : w[i]);
      const pull = (i: number) => {
        const A = i * 3, B = A + 3, wa = free(i), wb = free(i + 1), sum = wa + wb;
        if (!sum) return;
        const dx = p[B] - p[A], dy = p[B + 1] - p[A + 1], dz = p[B + 2] - p[A + 2], len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9;
        // (it is a cord: drawn out it holds, and pushed together it gives a little)
        const g = ((len - seg[i]) / len / sum) * (len < seg[i] ? 0.7 : 1);
        p[A] += dx * g * wa, p[A + 1] += dy * g * wa, p[A + 2] += dz * g * wa;
        p[B] -= dx * g * wb, p[B + 1] -= dy * g * wb, p[B + 2] -= dz * g * wb;
      };
      // it leaves the thing the way it is made fast in it, as far as it is stiff
      if (stiff && free(1)) {
        const much = Math.min(1, stiff * 0.25);
        for (let d = 0; d < 3; d++) p[3 + d] += (a.getComponent(d) + b.getComponent(d) * seg[0] - p[3 + d]) * much;
      }
      for (let i = 1; i < last; i++) {
        const A = (i - 1) * 3, B = (i + 1) * 3, wa = free(i - 1), wb = free(i + 1), wm = free(i), least = (seg[i - 1] + seg[i]) * bend;
        const dx = p[B] - p[A], dy = p[B + 1] - p[A + 1], dz = p[B + 2] - p[A + 2], len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9;
        if (len >= least || !(wa + wb)) continue;
        // the outer two apart, and the one between them in towards the line, so that what is stiff straightens and is not only pushed
        const g = ((least - len) / len / (wa + wb)) * (0.12 + 0.5 * stiff);
        p[A] -= dx * g * wa, p[A + 1] -= dy * g * wa, p[A + 2] -= dz * g * wa;
        p[B] += dx * g * wb, p[B + 1] += dy * g * wb, p[B + 2] += dz * g * wb;
        if (stiff && wm) for (let d = 0; d < 3; d++) p[i * 3 + d] += ((p[A + d] + p[B + d]) / 2 - p[i * 3 + d]) * 0.2 * stiff;
      }
      for (let k = 0; k < passes; k++) {
        for (let i = 0; i < last; i++) pull(i);
        for (let i = last - 1; i >= 0; i--) pull(i);
      }
      // what it does not go through, and the ground
      let near = 0;
      for (let i = 1; i < n; i++) {
        near += seg[i - 1];
        if (!free(i)) continue;
        const o = i * 3;
        if (solids && near > 0.09 * size)
          for (let j = 0; j < solids.length; j += 7) {
            const r = solids[j + 6] + thick, had = sw.length === solids.length, g = (d: number) => (had ? sw[j + d] + (solids[j + d] - sw[j + d]) * f : solids[j + d]);
            const x0 = g(0), y0 = g(1), z0 = g(2), ex = g(3) - x0, ey = g(4) - y0, ez = g(5) - z0;
            const along = Math.min(Math.max(((p[o] - x0) * ex + (p[o + 1] - y0) * ey + (p[o + 2] - z0) * ez) / (ex * ex + ey * ey + ez * ez || 1e-9), 0), 1);
            const nx = p[o] - x0 - ex * along, ny = p[o + 1] - y0 - ey * along, nz = p[o + 2] - z0 - ez * along, off = nx * nx + ny * ny + nz * nz;
            if (off >= r * r || off < 1e-10) continue;
            const by = r / Math.sqrt(off) - 1;
            p[o] += nx * by, p[o + 1] += ny * by, p[o + 2] += nz * by;
          }
        const floor = (typeof ground === 'number' ? ground : ground(p[o], p[o + 2])) + (i > tipOn || (i === tipOn && def.tip) ? Math.max(thick, (def.tipThick ?? 0) * size) : thick), deep = floor - p[o + 1];
        if (deep > 0) {
          p[o + 1] = floor;
          // (it lies: held where it is by its weight, as far as that goes)
          const dx = p[o] - q[o], dz = p[o + 2] - q[o + 2], go = Math.hypot(dx, dz), hold = Math.min(1, (RUB * deep) / (go || 1e-9));
          p[o] -= dx * hold, p[o + 2] -= dz * hold;
        }
      }
      for (let i = 0; i < n * 3; i += 3) {
        const vx = (p[i] - q[i]) / h, vy = (p[i + 1] - q[i + 1]) / h, vz = (p[i + 2] - q[i + 2]) / h, over = Math.min(1, (FAST * size) / (Math.hypot(vx, vy, vz) || 1));
        s[i] = vx * over, s[i + 1] = vy * over, s[i + 2] = vz * over;
      }
    }
    if (fly && (fly.t += dt) >= fly.len) {
      if (fly.holds) (this.fast = { object: null, at: fly.to }), this.far.copy(fly.to), this.farWas.copy(fly.to);
      else (this.lies = null), this.s.fill(0, tipOn * 3), this.s.forEach((_, i) => (this.s[i] *= 0.4));
      this.flight = null;
    }
  }

  // ---- the mesh ----------------------------------------------------------------------

  /** Take a mesh of it as it is drawn, straight along +Z from where the cord begins, and give it a geometry of its own to bend. */
  private take(mesh: Mesh, spread = false): void {
    const from = mesh.geometry, geometry = from.clone(), pos = Float32Array.from(from.getAttribute('position').array), nor = Float32Array.from(from.getAttribute('normal').array), nv = pos.length / 3, L = this.def.length;
    const ring = new Uint16Array(nv), at = new Map<number, number>(this.rings.map((z, i) => [Math.round(z * 1e4), i]));
    for (let i = 0; i < nv; i++) {
      // (all that is past the end is on one ring, and stiff; so is what is on the thing's side of its beginning)
      const z = Math.min(Math.max(pos[i * 3 + 2], 0), L), key = Math.round(z * 1e4);
      let r = at.get(key);
      if (r === undefined) at.set(key, (r = this.rings.length)), this.rings.push(z);
      ring[i] = r;
    }
    let open: Piece['open'] = null;
    if (this.def.opens?.to && !spread) {
      const g = from.clone(), p = g.getAttribute('position'), m = this.mirror ? -1 : 1;
      for (let i = 0; i < nv; i++) if (pos[i * 3 + 2] >= L) this.def.opens.to!(v.set(m * p.getX(i), p.getY(i), p.getZ(i) - L), c.copy(v)), p.setXYZ(i, m * c.x, c.y, c.z + L);
      g.computeVertexNormals();
      open = { pos: p.array.slice() as Float32Array, nor: g.getAttribute('normal').array.slice() as Float32Array };
      for (let i = 0; i < nv; i++) if (pos[i * 3 + 2] < L) open.nor.set(nor.subarray(i * 3, i * 3 + 3), i * 3);
      g.dispose();
    }
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
    mesh.geometry = geometry;
    this.pieces.push({ geometry, pos, nor, open, ring, spread, mesh });
  }

  /**
   * Three rows of four for each ring of its meshes, in the order they were taken, and last for what is past its end: from the
   * mesh as it was drawn, straight, to where it is now, in the thing's own space (of a mirrored thing: the other way round, as
   * the rest of its meshes are). `spread`: for the open shape that comes in the place of the other (`opens.part`), which is
   * drawn together across the cord while it opens.
   */
  rows(spread = false): Float64Array {
    const n = this.rings.length, out = new Float64Array((n + 1) * 12), wide = spread ? this.wide() : 1, m = this.mirror ? -1 : 1;
    for (let i = 0; i <= n; i++) {
      const F = i < n ? this.frames : (this.last ?? this.frames), o = i < n ? i * 12 : this.last ? 0 : (n - 1) * 12, z = i < n ? this.rings[i] : this.def.length, k = i < n ? 1 : wide;
      for (let d = 0; d < 3; d++) (out[i * 12 + d * 4] = m * F[o + 3 + d] * k), (out[i * 12 + d * 4 + 1] = F[o + 6 + d] * k), (out[i * 12 + d * 4 + 2] = F[o + 9 + d]), (out[i * 12 + d * 4 + 3] = F[o + d] - F[o + 9 + d] * z);
    }
    return out;
  }
  /** How far across the cord the open shape is spread. */
  private wide(): number {
    return 0.12 + 0.88 * smooth(0.1, 1, this.open);
  }

  /** What it has on the graphics card, let go of; it is there again when it is next drawn. */
  dispose(): void {
    for (const p of this.pieces) p.geometry.dispose();
  }

  /** Its points as it lies when nothing moves it, in the thing's own frame. */
  private shape(out: Float64Array): void {
    const { def, n } = this, m = this.mirror ? -1 : 1, joints = n - 1 - (def.tip ? 1 : 0), [ox, oy, oz] = def.out ?? [0, 0, 1];
    for (let i = 0; i <= joints; i++) {
      const r = def.rest?.(i / joints) ?? [def.at[0] + (ox * def.length * i) / joints, def.at[1] + (oy * def.length * i) / joints, def.at[2] + (oz * def.length * i) / joints];
      out[i * 3] = m * r[0], out[i * 3 + 1] = r[1], out[i * 3 + 2] = r[2];
    }
    if (def.tip) {
      const e = joints * 3, d = v.set(out[e] - out[e - 3], out[e + 1] - out[e - 2], out[e + 2] - out[e - 1]).normalize();
      out[e + 3] = out[e] + d.x * def.tip, out[e + 4] = out[e + 1] + d.y * def.tip, out[e + 5] = out[e + 2] + d.z * def.tip;
    }
  }

  /** Bend it to how it lies at rest: what a thing nobody moves is drawn as. */
  private lie(): void {
    const o = this.object, m = o.matrixWorld.clone();
    o.matrixWorld.identity();
    this.shape(this.p);
    this.points.forEach((p, i) => p.fromArray(this.p, i * 3));
    this.flat.set(0, 1, 0);
    this.bend(1);
    o.matrixWorld.copy(m);
  }

  /** The mesh goes by the points: every ring of it square to the curve through them. */
  private bend(dt: number): void {
    const { n, def, rings, frames, points } = this, joints = n - 1 - (def.tip ? 1 : 0), L = def.length;
    inv.copy(this.object.matrixWorld).invert();
    const P = points.map((p) => p.clone().applyMatrix4(inv));
    const at = (i: number) => P[Math.min(Math.max(i, 0), n - 1)];
    // the first ring stands as the thing has it, and each next one is turned as little as the curve asks
    const m = this.mirror ? -1 : 1, [ox, oy, oz] = def.out ?? [0, 0, 1];
    was.set(m * ox, oy, oz).normalize();
    x.set(1, 0, 0).applyQuaternion(turn.setFromUnitVectors(t.set(0, 0, 1), was));
    const order = rings.map((z, i) => [z, i] as const).sort((p, q) => p[0] - q[0]);
    for (const [z, r] of order) {
      const u = (z / L) * joints, i = Math.min(Math.floor(u), joints - 1), k = u - i, p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
      // Catmull-Rom through the points, and which way it goes there
      const k2 = k * k, k3 = k2 * k;
      for (let d = 0; d < 3; d++) {
        const A = i ? p0.getComponent(d) : 2 * p1.getComponent(d) - p2.getComponent(d), B = p1.getComponent(d), C = p2.getComponent(d), D = i + 2 < n ? p3.getComponent(d) : 2 * C - B;
        c.setComponent(d, 0.5 * (2 * B + (C - A) * k + (2 * A - 5 * B + 4 * C - D) * k2 + (3 * B - A - 3 * C + D) * k3));
        t.setComponent(d, 0.5 * (C - A + 2 * (2 * A - 5 * B + 4 * C - D) * k + 3 * (3 * B - A - 3 * C + D) * k2));
      }
      if (t.lengthSq() < 1e-14) t.copy(was);
      t.normalize();
      x.applyQuaternion(turn.setFromUnitVectors(was, t));
      x.addScaledVector(t, -x.dot(t)).normalize();
      y.crossVectors(t, x);
      was.copy(t);
      c.toArray(frames, r * 12), x.toArray(frames, r * 12 + 3), y.toArray(frames, r * 12 + 6), t.toArray(frames, r * 12 + 9);
    }
    // what is at the end has its own +Y as near up as it goes, and comes round to that and does not jump
    const end = (this.last = def.tip || def.opens ? new Float64Array(12) : null);
    if (end) {
      t.copy(P[n - 1]).sub(P[n - 2]).normalize();
      v.copy(t).transformDirection(this.object.matrixWorld);
      // (a net comes to lie flat: its middle over its rim)
      if (def.opens?.level && this.open > 0) v.lerp(up.set(0, -1, 0), smooth(0, 0.8, this.open)).normalize(), t.copy(v).transformDirection(inv);
      up.set(0, 1, 0).addScaledVector(v, -v.y);
      const sure = up.length();
      this.flat.addScaledVector(v, -v.dot(this.flat));
      if (this.flat.lengthSq() < 1e-6) this.flat.set(v.y, v.z, v.x).addScaledVector(v, -(v.y * v.x + v.z * v.y + v.x * v.z));
      this.flat.normalize();
      if (sure > 0.05) this.flat.lerp(up.multiplyScalar(1 / sure), 1 - Math.exp(-14 * dt * sure)).addScaledVector(v, -v.dot(this.flat)).normalize();
      y.copy(this.flat).transformDirection(inv);
      y.addScaledVector(t, -y.dot(t)).normalize();
      x.crossVectors(y, t);
      P[joints].toArray(end, 0), x.toArray(end, 3), y.toArray(end, 6), t.toArray(end, 9);
    }
    const lo = a.set(Infinity, Infinity, Infinity), hi = b.set(-Infinity, -Infinity, -Infinity);
    for (const piece of this.pieces) {
      const { pos, nor, ring, open, geometry, mesh, spread } = piece, other = !!def.opens?.part, wide = spread ? this.wide() : 1;
      if (other) mesh.visible = spread ? this.open > 0.2 : this.open <= 0.2;
      const P0 = geometry.getAttribute('position'), N0 = geometry.getAttribute('normal'), outP = P0.array as Float32Array, outN = N0.array as Float32Array, k = open ? this.open : 0;
      for (let i = 0; i < pos.length; i += 3) {
        const past = pos[i + 2] >= L && end, F = past ? end! : frames, o = past ? 0 : ring[i / 3] * 12;
        let px = pos[i], py = pos[i + 1], pz = pos[i + 2], nx = nor[i], ny = nor[i + 1], nz = nor[i + 2];
        if (k) (px += (open!.pos[i] - px) * k), (py += (open!.pos[i + 1] - py) * k), (pz += (open!.pos[i + 2] - pz) * k), (nx += (open!.nor[i] - nx) * k), (ny += (open!.nor[i + 1] - ny) * k), (nz += (open!.nor[i + 2] - nz) * k);
        if (wide < 1 && past) (px *= wide), (py *= wide);
        const l = pz < 0 ? pz : pz > L ? pz - L : 0;
        for (let d = 0; d < 3; d++) {
          const at = F[o + d] + F[o + 3 + d] * px + F[o + 6 + d] * py + F[o + 9 + d] * l;
          outP[i + d] = at;
          outN[i + d] = F[o + 3 + d] * nx + F[o + 6 + d] * ny + F[o + 9 + d] * nz;
          if (at < lo.getComponent(d)) lo.setComponent(d, at);
          if (at > hi.getComponent(d)) hi.setComponent(d, at);
        }
      }
      P0.needsUpdate = N0.needsUpdate = true;
    }
    for (const { geometry } of this.pieces) {
      const s = geometry.boundingSphere ?? (geometry.computeBoundingSphere(), geometry.boundingSphere!);
      s.center.addVectors(lo, hi).multiplyScalar(0.5);
      s.radius = hi.distanceTo(lo) / 2;
      geometry.boundingBox = null;
    }
  }
}
