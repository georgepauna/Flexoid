import { AnimationClip, QuaternionKeyframeTrack, VectorKeyframeTrack } from 'three';
import type { GameData } from './bake';

/**
 * A baked clip as plain arrays, to keep with the build of the character it was baked for (`GameData.clips`): its name,
 * which way round it is, its tracks by the bone and the property each moves (`Hips.position`, `Spine.quaternion`) with
 * the number of keys each has, the times of all of them one after the other and their values likewise (three numbers
 * a key for a position, four for a quaternion), and what the clip says of itself (`AnimationClip.userData`: its
 * marks, a seated clip's contacts).
 */
export interface ClipData {
  name: string;
  mirror: boolean;
  duration: number;
  tracks: string[];
  keys: number[];
  times: Float32Array;
  values: Float32Array;
  info: Record<string, unknown>;
}

const sizeOf = (track: string) => (track.endsWith('.quaternion') ? 4 : 3);

/** A clip as plain arrays. */
export function clipData(clip: AnimationClip, mirror = !!clip.userData?.mirrored): ClipData {
  const join = (of: (t: AnimationClip['tracks'][number]) => ArrayLike<number>) => {
    const out = new Float32Array(clip.tracks.reduce((n, t) => n + of(t).length, 0));
    let at = 0;
    for (const t of clip.tracks) out.set(of(t), at), (at += of(t).length);
    return out;
  };
  return { name: clip.name, mirror, duration: clip.duration, tracks: clip.tracks.map((t) => t.name), keys: clip.tracks.map((t) => t.times.length), times: join((t) => t.times), values: join((t) => t.values), info: clip.userData ?? {} };
}

/** The clip of such arrays: its tracks are views into them, not copies. */
export function clipOf(d: ClipData): AnimationClip {
  let at = 0, to = 0;
  const tracks = d.tracks.map((name, i) => {
    const n = d.keys[i], size = sizeOf(name);
    const track = new (size === 4 ? QuaternionKeyframeTrack : VectorKeyframeTrack)(name, d.times.subarray(at, at + n), d.values.subarray(to, to + n * size));
    at += n;
    to += n * size;
    return track;
  });
  const clip = new AnimationClip(d.name, d.duration, tracks);
  clip.userData = d.info;
  return clip;
}

/** The kinds of array a game build holds, by the name each goes under in a packed block. */
const KINDS = { f32: Float32Array, u8: Uint8Array, u16: Uint16Array, u32: Uint32Array } as const;
type Kind = keyof typeof KINDS;
const MAGIC = 0x47584c46; // 'FLXG'
const VERSION = 1;
const kindOf = (a: unknown): Kind | null => (Object.keys(KINDS) as Kind[]).find((k) => a instanceof KINDS[k]) ?? null;
const pad4 = (n: number) => (n + 3) & ~3;

/**
 * A game build as one block of bytes, to keep in a file or send to a client: everything `Flexoid.gameData` made, the
 * configuration it was made from included, so `Flexoid.fromGameData(unpackGame(bytes))` is that character with nothing
 * built. The further levels a build carries and the clips kept with it are in the block with it. Twelve bytes of head (`FLXG`, a version, the length of what follows), the build as JSON with a place and a
 * length where each array was, then the arrays as they are, each on a multiple of four bytes. Nothing is compressed:
 * the atlas is most of it and packs to a fraction with gzip or brotli, which is the transport's to do.
 */
export function packGame(d: GameData): Uint8Array {
  const arrays: ArrayBufferView[] = [];
  let size = 0;
  const lay = (v: unknown): unknown => {
    const kind = kindOf(v);
    if (kind) {
      const a = v as ArrayBufferView & { length: number }, at = size;
      arrays.push(a);
      size = pad4(size + a.byteLength);
      return { $: kind, at, n: a.length };
    }
    if (typeof v === 'number' && !Number.isFinite(v)) return { $: 'n', v: String(v) };
    if (Array.isArray(v)) return v.map(lay);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, lay(x)]));
    return v;
  };
  const head = new TextEncoder().encode(JSON.stringify(lay(d)));
  const body = pad4(12 + head.length);
  const out = new Uint8Array(body + size);
  const view = new DataView(out.buffer);
  view.setUint32(0, MAGIC, true);
  view.setUint32(4, VERSION, true);
  view.setUint32(8, head.length, true);
  out.set(head, 12);
  let at = body;
  for (const a of arrays) {
    out.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), at);
    at = pad4(at + a.byteLength);
  }
  return out;
}

/**
 * The game build of a packed block. Its arrays are views into the block, not copies (a block that does not begin on
 * a multiple of four bytes of its buffer, as a file read in Node may not, is copied once first): keep the block for
 * as long as the build is in use, and hand `bytes.buffer` over with it when it goes to another thread.
 */
export function unpackGame(bytes: ArrayBuffer | Uint8Array): GameData {
  let b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (b.byteOffset & 3) b = b.slice();
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b.byteLength < 12 || view.getUint32(0, true) !== MAGIC) throw new Error('Not a packed game build (see packGame)');
  if (view.getUint32(4, true) !== VERSION) throw new Error(`A packed game build of version ${view.getUint32(4, true)}: this reads version ${VERSION}. Pack it again`);
  const length = view.getUint32(8, true), body = b.byteOffset + pad4(12 + length);
  const raise = (v: any): unknown => {
    if (Array.isArray(v)) return v.map(raise);
    if (!v || typeof v !== 'object') return v;
    if (v.$ === 'n') return Number(v.v);
    if (v.$ in KINDS) return new KINDS[v.$ as Kind](b.buffer as ArrayBuffer, body + v.at, v.n);
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, raise(x)]));
  };
  return raise(JSON.parse(new TextDecoder().decode(b.subarray(12, 12 + length)))) as GameData;
}
