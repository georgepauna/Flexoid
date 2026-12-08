import { BufferAttribute, Material, Mesh, Object3D } from 'three';
import { DEG, clamp, lerp, smoothstep as ss } from './core/math';
import { FE, FM, HH, LID_GAP, HeadGrid } from './body/head';

/**
 * A face that moves. Two shapes lie over the head as morph targets, in the
 * built character and in the exported file under the same names:
 *
 *   mouthOpen  the jaw swings down and the lips part
 *   blink      the eyelids close over the eyes
 *
 * `Expression` drives them: set `mouth` and `eyes` yourself, or let `talking`
 * and `blinking` do it. Nothing is rebuilt and no clip is touched.
 */
export const FACE_SHAPES = ['mouthOpen', 'blink'] as const;
export type FaceShape = (typeof FACE_SHAPES)[number];

// the chin drops this far with the mouth wide open, on a life-size head
const JAW_DROP = 0.009;
// the jaw hangs from a hinge in front of the ear, this high above the chin
const JAW_HINGE = FE * HH - 0.012;
// a covered mouth moves this much of the way: enough to see someone speak behind a mask
const QUIET = 0.4;

/** How much of the jaw's swing a point takes. `line` is the height of the mouth line over it, `lens` how far the lips part there. */
function jawWeight(g: HeadGrid, x: number, y: number, z: number, line: number, lens: number): number {
  const U = g.U;
  const zf = (z - g.headZ) / U;
  if (zf <= 0) return 0;
  // the jaw ends at the mouth in front and runs up to its hinge at the side
  const a = Math.atan2(Math.abs(x), z - g.headZ) / DEG;
  const sep = lerp(line, g.chinY + JAW_HINGE * U, ss(35, 85, a));
  const ramp = ss(0, 0.014 * U, sep - y);
  // what hangs from the chin swings with it and comes to rest further down
  return (ramp + (1 - ramp) * lens) * ss(0, 0.03, zf) * ss(-0.09, -0.01, (y - g.chinY) / U);
}

/** The jaw's swing at a point, wide open: down by its distance in front of the hinge, and a little back. */
function jawMove(g: HeadGrid, y: number, z: number, w: number, out: Float32Array, o: number): void {
  const U = g.U;
  const arm = clamp((z - g.headZ) / U / 0.085, 0, 1.2);
  const hang = clamp((g.chinY + JAW_HINGE * U - y) / U / 0.1, 0, 1.2);
  out[o + 1] = -JAW_DROP * U * w * arm;
  out[o + 2] = -0.3 * JAW_DROP * U * w * hang * Math.min(1, arm * 1.5);
}

/** Where every vertex of the head grid goes for each shape at full strength: offsets in reference space, rows × cols. */
export function headShapes(g: HeadGrid): Record<FaceShape, Float32Array> {
  const { rows, cols, P, X, row, U } = g;
  const mouthOpen = new Float32Array(rows * cols * 3);
  const blink = new Float32Array(rows * cols * 3);
  const at = (i: number, j: number) => (i * cols + j) * 3;

  for (let j = 0; j < cols; j++) {
    const sM = X[row.lineM * cols + j] / g.mouth.w;
    const lens = Math.abs(g.ang[j]) < 90 && Math.abs(sM) < 1 ? Math.pow(1 - sM * sM, 0.8) : 0;
    const yL = P[at(row.lineL, j) + 1], yU = P[at(row.lineU, j) + 1];
    const weigh = (i: number, lower: boolean) => jawWeight(g, P[at(i, j)], P[at(i, j) + 1], P[at(i, j) + 2], lower ? yL : yU, lower ? lens : 0);
    for (let i = 0; i < rows; i++) {
      const o = at(i, j);
      // the row between the lips is the inside of the mouth: it goes half the way, and back into the dark
      const w = i === row.lineM ? (weigh(row.lineL, true) + weigh(row.lineU, false)) / 2 : weigh(i, i <= row.lineL);
      if (w > 0) jawMove(g, P[o + 1], P[o + 2], w, mouthOpen, o);
      if (i === row.lineM) mouthOpen[o + 2] -= 0.008 * U * lens;
    }
  }

  // ---- eyelids: the upper one comes down round the eyeball to meet the lower, which rises a little ----
  const R = g.eye.radius;
  const RL = R + LID_GAP * U;
  for (let j = 0; j < cols; j++) {
    if (Math.abs(g.ang[j]) >= 90) continue;
    const xe = X[row.lidU * cols + j];
    if (Math.abs((Math.abs(xe) - g.eye.xc) / g.eye.w) >= 1) continue;
    const C = xe >= 0 ? g.eye.centreL : g.eye.centreR;
    const ball = (x: number, y: number, r: number) => {
      const rr = r * r - (x - C.x) * (x - C.x) - (y - C.y) * (y - C.y);
      return rr > 0 ? C.z + Math.sqrt(rr) : -Infinity;
    };
    const yU = P[at(row.lidU, j) + 1], yL = P[at(row.lidL, j) + 1];
    const yM = lerp(yL, yU, 0.18);
    // where a point of a lid ends up in depth: on the lid's own sphere where the eyeball is behind it, and far enough
    // out that it clears the ball on the way there (a shape moves in a straight line, and an eyeball is round)
    const clear = (x: number, y: number, z: number, y1: number, z1: number) => {
      for (const t of [0.25, 0.5, 0.75]) z1 = Math.max(z1, z + (ball(x, y + (y1 - y) * t, R) + 0.0003 * U - z) / t);
      return z1;
    };
    const settle = (x: number, y: number, z: number, y1: number) => clear(x, y, z, y1, Math.max(z, ball(x, y1, RL)));
    const edge = (i: number) => settle(P[at(i, j)], P[at(i, j) + 1], P[at(i, j) + 2], yM);
    const zU = edge(row.lidU), zL = edge(row.lidL);
    for (let i = row.eyeLo + 1; i < row.eyeHi; i++) {
      const o = at(i, j);
      const x = P[o], y = P[o + 1], z = P[o + 2];
      let y1 = yM, z1: number;
      if (i > row.lidL && i < row.lidU) {
        // the dark of the open eye folds away between the two edges
        z1 = lerp(zL, zU, (i - row.lidL) / (row.lidU - row.lidL)) - 0.0003 * U;
        // (the under side of a lid's edge lies on the ball, in front of it: that goes round the ball as the edge does)
        if (z > ball(x, y, R)) z1 = clear(x, y, z, y1, z1);
      } else {
        // the edge of a lid travels whole, lashes and all; the skin unfolds from under the brow
        if (i >= row.lidU) y1 = y + (yM - yU) * (1 - Math.pow((i - row.lidU) / (row.eyeHi - row.lidU), 1.7));
        else y1 = y + (yM - yL) * (1 - Math.pow((row.lidL - i) / (row.lidL - row.eyeLo), 1.7));
        z1 = settle(x, y, z, y1);
      }
      blink[o + 1] = y1 - y;
      blink[o + 2] = z1 - z;
    }
  }
  return { mouthOpen, blink };
}

/** The meshes of a character that carry face shapes, by slot: what the shapes are laid over. */
export interface FaceMeshes {
  /** The head: "body_head". */
  head: Mesh;
  /** Hair on the jaw, which goes where the jaw goes. */
  beard: Mesh[];
  /** Hats and masks: what lies close on the jaw rides on it (a chin strap, a cloth mask); a shell that stands clear stays as it is. */
  worn: Mesh[];
}

function setShapes(mesh: Mesh, shapes: Partial<Record<FaceShape, Float32Array>>): void {
  const geo = mesh.geometry;
  const list = FACE_SHAPES.filter((n) => shapes[n]).map((n) => {
    const attr = new BufferAttribute(shapes[n]!, 3);
    attr.name = n;
    return attr;
  });
  if (list.length) {
    geo.morphAttributes.position = list;
    geo.morphTargetsRelative = true;
  } else delete geo.morphAttributes.position;
  mesh.updateMorphTargets();
  if (!list.length) {
    // three keeps the old lists otherwise
    (mesh as any).morphTargetInfluences = undefined;
    (mesh as any).morphTargetDictionary = undefined;
  }
}

/**
 * Lay the face shapes over a built character. `K` is the character's scale (geometry is reference space × K).
 * Returns how far the mouth opens: 1, or less when something covers it.
 */
export function shapeFace(g: HeadGrid, K: number, meshes: FaceMeshes): number {
  const { rows, cols, P, row, U } = g;
  const vc = cols + 1;
  const ref = headShapes(g);

  // the skin of the lower face, to tell what lies on it from what stands off it
  const skin: number[] = [];
  for (let i = 0; i <= row.base; i++) for (let j = 0; j < cols; j++) if (Math.abs(g.ang[j]) < 100) skin.push(P[(i * cols + j) * 3], P[(i * cols + j) * 3 + 1], P[(i * cols + j) * 3 + 2]);
  const off = (x: number, y: number, z: number): number => {
    let best = Infinity;
    for (let k = 0; k < skin.length; k += 3) {
      const d = (skin[k] - x) * (skin[k] - x) + (skin[k + 1] - y) * (skin[k + 1] - y) + (skin[k + 2] - z) * (skin[k + 2] - z);
      if (d < best) best = d;
    }
    return Math.sqrt(best) / U;
  };

  // is the mouth behind something? Look out from five places along the lips: a microphone hides one, a mask all of them
  const lips: number[] = [];
  for (const at of [0, -0.4, 0.4, -0.8, 0.8]) {
    let best = cols / 2;
    for (let j = 0; j < cols; j++) if (Math.abs(g.ang[j]) < 90 && Math.abs(g.X[row.lineM * cols + j] / g.mouth.w - at) < Math.abs(g.X[row.lineM * cols + best] / g.mouth.w - at)) best = j;
    lips.push((row.lineM * cols + best) * 3);
  }
  const hidden = lips.map(() => false);
  for (const mesh of meshes.worn) {
    const mat = mesh.material as Material;
    if (mat.transparent || mat.opacity < 1 || !mesh.geometry.index) continue;
    const pos = mesh.geometry.getAttribute('position').array, idx = mesh.geometry.index.array;
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
      const d = (pos[b + 1] - pos[c + 1]) * (pos[a] - pos[c]) + (pos[c] - pos[b]) * (pos[a + 1] - pos[c + 1]);
      if (Math.abs(d) < 1e-14) continue;
      for (let k = 0; k < lips.length; k++) {
        if (hidden[k]) continue;
        const x = P[lips[k]] * K, y = P[lips[k] + 1] * K;
        const u = ((pos[b + 1] - pos[c + 1]) * (x - pos[c]) + (pos[c] - pos[b]) * (y - pos[c + 1])) / d;
        const v = ((pos[c + 1] - pos[a + 1]) * (x - pos[c]) + (pos[a] - pos[c]) * (y - pos[c + 1])) / d;
        if (u >= 0 && v >= 0 && u + v <= 1 && u * pos[a + 2] + v * pos[b + 2] + (1 - u - v) * pos[c + 2] > P[lips[k] + 2] * K) hidden[k] = true;
      }
    }
  }
  // then it only stirs
  const open = hidden.filter(Boolean).length >= 4 ? QUIET : 1;

  // ---- the head ----
  const count = meshes.head.geometry.getAttribute('position').count;
  const own = {} as Record<FaceShape, Float32Array>;
  for (const name of FACE_SHAPES) {
    const out = (own[name] = new Float32Array(count * 3));
    const k = name === 'mouthOpen' ? K * open : K;
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < vc; j++) {
        const from = (i * cols + (j % cols)) * 3, to = (g.base + i * vc + j) * 3;
        out[to] = ref[name][from] * k;
        out[to + 1] = ref[name][from + 1] * k;
        out[to + 2] = ref[name][from + 2] * k;
      }
  }
  setShapes(meshes.head, own);

  // ---- what rides on the jaw ----
  const line = g.chinY + FM * HH * U;
  const ride = (mesh: Mesh, hair: boolean) => {
    const pos = mesh.geometry.getAttribute('position');
    const out = new Float32Array(pos.count * 3);
    let far = 0;
    for (let v = 0; v < pos.count; v++) {
      const x = pos.getX(v) / K, y = pos.getY(v) / K, z = pos.getZ(v) / K;
      let w = jawWeight(g, x, y, z, line, 0);
      if (w <= 0) continue;
      // within a finger's breadth of the skin it goes all the way; a helmet's chin bar does not go at all
      if (!hair) w *= 1 - ss(0.012, 0.03, off(x, y, z));
      if (w <= 1e-4) continue;
      jawMove(g, y, z, w * K * open, out, v * 3);
      far = Math.max(far, -out[v * 3 + 1]);
    }
    // what moves less than a millimetre is left as it is: a shape costs memory in every copy of the mesh
    setShapes(mesh, far > 0.001 * U * K ? { mouthOpen: out } : {});
  };
  for (const mesh of meshes.beard) ride(mesh, true);
  for (const mesh of meshes.worn) ride(mesh, false);
  return open;
}

// a small repeatable source of chance, so two people do not blink together and a test can
function chance(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Drives the face shapes of one character: a Flexoid (`flexoid.expression`) or a file exported with its face
 * and loaded back (`new Expression(gltf.scene)`). Call `update(dt)` once a frame, after the animation.
 */
export class Expression {
  /** How far the mouth is open, 0 to 1: set it from the loudness of a voice, or leave it at 0 and use `talking`. */
  mouth = 0;
  /** How far the eyes are shut, 0 to 1: 1 asleep, 0.3 narrowed. Blinks come on top. */
  eyes = 0;
  /** Speak without a voice: the mouth works at words, with rests between them, for as long as this is true. */
  talking = false;
  /** Blink every few seconds. */
  blinking = true;

  private targets: { mesh: Mesh; mouth: number; blink: number }[] = [];
  private rand: () => number;
  private said = 0; // the mouth as the talking has it now
  private syllable = { t: 0, len: 0, peak: 0, left: 0 };
  private lid = { wait: 0, t: -1 };

  constructor(
    private root: Object3D,
    seed?: number,
  ) {
    let s = seed ?? 0;
    if (seed === undefined) for (const ch of root.uuid) s = (Math.imul(s, 31) + ch.charCodeAt(0)) | 0;
    this.rand = chance(s);
    this.lid.wait = 0.5 + 3.5 * this.rand();
    this.refresh();
  }

  /** True if anything under this object carries a face shape. */
  static has(root: Object3D): boolean {
    let found = false;
    root.traverse((o) => {
      const d = (o as Mesh).morphTargetDictionary;
      if (d && FACE_SHAPES.some((n) => n in d)) found = true;
    });
    return found;
  }

  /** Find the meshes again: after the character was rebuilt, or the loaded tree changed. */
  refresh(): void {
    this.targets = [];
    this.root.traverse((o) => {
      const mesh = o as Mesh;
      const d = mesh.morphTargetDictionary;
      if (!mesh.isMesh || !d || !mesh.morphTargetInfluences) return;
      const mouth = d.mouthOpen ?? -1, blink = d.blink ?? -1;
      if (mouth >= 0 || blink >= 0) this.targets.push({ mesh, mouth, blink });
    });
    this.show(this.shown.mouth, this.shown.eyes);
  }

  /** What is on the face now. */
  readonly shown = { mouth: 0, eyes: 0 };

  /** Blink now. */
  blink(): void {
    if (this.lid.t < 0) this.lid.t = 0;
  }

  update(dt: number): void {
    // ---- words: a syllable is one opening of the mouth; a few of them, then the lips rest ----
    let say = 0;
    if (this.talking) {
      const s = this.syllable;
      s.t += dt;
      while (s.t >= s.len) {
        s.t -= s.len;
        if (s.left > 0) {
          s.left--;
          s.len = 0.12 + 0.12 * this.rand();
          s.peak = 0.3 + 0.7 * this.rand();
        } else {
          s.left = 2 + Math.floor(5 * this.rand());
          s.len = 0.12 + 0.3 * this.rand();
          s.peak = 0;
        }
      }
      const e = Math.sin((Math.PI * s.t) / s.len);
      say = s.peak * e * e;
    } else this.syllable.t = this.syllable.len = this.syllable.left = 0;
    this.said += (say - this.said) * (1 - Math.exp(-dt / 0.035));

    // ---- lids: shut fast, open slower ----
    let lids = 0;
    const l = this.lid;
    if (l.t < 0 && this.blinking) {
      l.wait -= dt;
      if (l.wait <= 0) l.t = 0;
    }
    if (l.t >= 0) {
      l.t += dt;
      if (l.t < 0.06) lids = l.t / 0.06;
      else if (l.t < 0.09) lids = 1;
      else if (l.t < 0.21) lids = 1 - ss(0.09, 0.21, l.t);
      else {
        l.t = -1;
        // now and then two in a row
        l.wait = this.rand() < 0.15 ? 0.12 : 1.8 + 4 * this.rand();
      }
    }
    this.show(Math.max(clamp(this.mouth, 0, 1), this.said), Math.max(clamp(this.eyes, 0, 1), lids));
  }

  private show(mouth: number, eyes: number): void {
    this.shown.mouth = mouth;
    this.shown.eyes = eyes;
    for (const t of this.targets) {
      const inf = t.mesh.morphTargetInfluences!;
      if (t.mouth >= 0) inf[t.mouth] = mouth;
      if (t.blink >= 0) inf[t.blink] = eyes;
    }
  }
}
