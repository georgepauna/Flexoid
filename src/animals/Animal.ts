import { AnimationAction, AnimationClip, AnimationMixer, Bone, BufferAttribute, BufferGeometry, DataTexture, FrontSide, Group, LoopOnce, LoopRepeat, Matrix4, MeshStandardMaterial, Object3D, Quaternion, QuaternionKeyframeTrack, Skeleton, SkinnedMesh, Sphere, Vector3, VectorKeyframeTrack } from 'three';
import { MeshBuilder, paintShading, Sink } from '../core/builder';
import { clamp, lerp } from '../core/math';
import { shadeOcclusion } from '../core/occlusion';
import { FigureSphere } from '../cull';
import { makeMaterial } from '../materials';
import { resolveStyle, type Style, type StyleOption, styleJSON, STYLES, surfaceKind, toonOf } from '../style';
import { uvRepeat } from '../textures';
import { CLIP_PLANS } from './clips';
import { Flesh, FleshMesh } from './flesh';
import { Gait, GAITS, gaitSpeed, gaitTime } from './gait';
import { CHANNELS, Kit } from './kit';
import { Atlas, edge, layOut, Paint, paintCoat, rgb, RGB, Spot, strokes } from './paint';
import { AFrame, APose, Probes, Solver } from './pose';
import type { Skel } from './skel';
import { bareAt, barePaint, strip, strippedAs, underneath } from './stripped';
import { thinSkin } from './thin';
import { type AnimalBlow, AnimalClip, AnimalConfig, BreedDef, ChannelLook, ClipContext, getSpecies, getWear, Manner, SpeciesDef, Traits, WEAR_SLOTS, WearSlot } from './types';

/** Colours of what is dug out of a body, where the species has none of that name. */
const CUTS: Record<string, string> = { mouth: '#5e2529', nostril: '#1c1413', ear: '#6b4038', socket: '#2a1c18' };

/** What a clip says of itself once it is made for one animal: seconds and metres a second as it plays. */
export interface AnimalClipInfo {
  name: string;
  label: string;
  kind: string;
  loop: boolean;
  duration: number;
  /** Metres a second over the ground, 0 on the spot; which way, degrees to its left of straight ahead (left out: ahead, or back under 0); and for how long from its beginning, where that is not all of it. */
  speed: number;
  heading?: number;
  travels?: number;
  /** The clip it goes on in by itself, and the one whose pose it begins in where that is not standing. */
  into?: string;
  from?: string;
  /** What it does to somebody: its seconds as it plays, its reach in metres. */
  blow?: AnimalBlow;
  marks: Record<string, number>;
}
interface Built {
  config: AnimalConfig;
  def: SpeciesDef;
  breed: BreedDef;
  traits: Traits;
  colors: Record<string, string>;
  skel: Skel;
  flesh: Flesh;
  kit: Kit;
  skin: FleshMesh;
  /** What the skin was made of: its traits and its detail. */
  of: string;
  atlas: Atlas;
  /** Metres to a unit. */
  K: number;
  solver: Solver;
  /** Whether its hide or its feathers are off, and which. */
  bare: 'skinned' | 'plucked' | null;
}
/** The skin that was made last, whosever it is. */
let drawn: Pick<Built, 'def' | 'of' | 'skin'> | null = null;

/** Every clip a kind of animal has, or a breed of it: its plan's, with its own over them. */
export function clipTable(def: SpeciesDef, breed?: BreedDef): Record<string, AnimalClip> {
  const plan = CLIP_PLANS[def.plan];
  if (!plan) throw new Error(`${def.id}: no clips for the plan ${def.plan} (import '../clips/${def.plan}' in its file)`);
  const all: Record<string, AnimalClip | null> = { ...plan, ...def.clips, ...breed?.clips };
  const has = Object.entries(all).filter((e): e is [string, AnimalClip] => !!e[1]);
  // (what is laid over a clip of its own goes round as that does)
  return Object.fromEntries(has.map(([n, c]) => {
    const own = c.like ? all[c.like] : null;
    return [n, own ? { ...c, length: own.length, tempo: own.tempo, strides: typeof own.length === 'string' ? (own.strides ?? 1) * (c.strides ?? 1) : undefined } : c];
  }));
}

export interface AnimalPlay {
  /** Seconds to cross over from what plays (0.25). */
  fade?: number;
  speed?: number;
  /** Go on into the clip a one-shot ends in (true). */
  goOn?: boolean;
}

/** An animal is not cut into flat triangles yet: among faceted people it is softly painted, which has the least gloss and no lines. */
export const coatStyle = (s?: StyleOption | null): Style => { const own = resolveStyle(s); return surfaceKind(own.surface) === 'faceted' ? { ...own, surface: STYLES.semirealistic } : own; };

/**
 * An animal: made from a small JSON (`AnimalConfig`), one seamless skin on a skeleton of its own, with a painted coat,
 * whatever it wears, and clips baked for its own proportions.
 *
 *   const dog = new Animal({ species: 'dog', breed: 'shepherd', wear: { neck: 'collar' } });
 *   scene.add(dog.object);
 *   dog.play('Walk');
 *   // each frame
 *   dog.update(dt);
 */
export class Animal {
  /** Stands on the ground at the origin, facing +Z, in metres. */
  object = new Group();
  bones: Record<string, Bone> = {};
  skeleton = new Skeleton([]);
  mixer = new AnimationMixer(this.object);
  /** Empty objects that go with the body, to hang things on: `hat`, `neck`, `saddle`, `nose`, `mouth`, `girth`, `tail` and the species' own. +Y out of the body, +Z ahead. */
  anchors: Record<string, Object3D> = {};
  /** The clip that plays. */
  current: string | null = null;
  private built!: Built;
  private action: AnimationAction | null = null;
  private clips = new Map<string, AnimationClip>();
  private infos = new Map<string, AnimalClipInfo>();
  private coat: DataTexture | null = null;
  /** Everything it is drawn with: the body first, then its own pieces, then what it wears; and what each but the body was drawn into, with its grids (for the game build). */
  meshes: SkinnedMesh[] = [];
  readonly sinks = new Map<SkinnedMesh, Sink>();
  /** The coat's extra meshes with what each vertex of them is, for painting again. */
  private extras: { mesh: SkinnedMesh; tags: Kit['tags']; shade: Float32Array; pos: Float32Array }[] = [];

  constructor(config: AnimalConfig) {
    this.mixer.addEventListener('finished', (e) => {
      const into = this.goOn && e.action === this.action && this.current ? this.info(this.current).into : undefined;
      if (into) this.play(into, { fade: 0.08 });
    });
    this.build(config);
  }
  private goOn = true;

  get config(): AnimalConfig {
    return this.built.config;
  }
  get species(): SpeciesDef {
    return this.built.def;
  }
  /** Metres to a unit of the space it is modelled in. */
  get scale(): number {
    return this.built.K;
  }
  /** How long its legs are, in metres: what its gaits are measured by. */
  get leg(): number {
    return this.built.solver.L * this.built.K;
  }
  /** The config as given, to be made again from. */
  toJSON(): AnimalConfig {
    return JSON.parse(JSON.stringify(this.built.config));
  }
  /** Changed: what differs is built or painted again, and what plays goes on. A colour is only painted, and so are a pattern and a seed where the body does not go by them (`shapedBy`). */
  set(change: Partial<AnimalConfig>): this {
    const { built } = this, next = { ...built.config, ...change }, worn = Object.values({ ...built.breed.wear, ...built.config.wear }), by = [built.def, ...worn.flatMap((w) => (w ? [getWear(typeof w === 'string' ? w : w.id)] : []))].flatMap((d) => d.shapedBy ?? []);
    const shape = (c: AnimalConfig) => JSON.stringify([c.species, c.breed, c.size, c.body, c.options, c.style, c.detail, c.wear, c.worn, !!c.stripped, by.map((k) => c[k])]);
    if (shape(next) !== shape(this.built.config)) {
      const { current, action } = this, time = action?.time ?? 0;
      this.build(next);
      if (current && this.clipNames.includes(current)) (this.play(current, { fade: 0 }), this.action && (this.action.time = time), this.update(0));
    } else {
      this.built.config = next;
      const t = Animal.traits(next);
      if (this.built.bare) t.traits = underneath(this.built.def, t.traits);
      // (the body is the same one, and what its species keeps by it still holds)
      t.traits.body = this.built.traits.body;
      this.built.traits = this.built.kit.traits = t.traits;
      this.built.colors = t.colors;
      this.paint();
      for (const m of this.meshes) {
        const look = m.userData.look as ChannelLook | undefined;
        if (look && !m.userData.worn) (m.material as MeshStandardMaterial).color.set(t.colors[m.name] ?? t.colors[look.color] ?? look.color);
      }
    }
    return this;
  }

  /** A config with everything that was left out filled in: the same animal, however the library's own breeds change later. */
  static whole(c: AnimalConfig): AnimalConfig {
    const { breed, traits: t, colors } = Animal.traits(c), id = c.breed ?? Object.keys(getSpecies(c.species).breeds)[0];
    return {
      species: c.species, breed: id, size: c.size ?? 1, body: t.body, options: t.options, ...(t.pattern ? { pattern: t.pattern } : {}), colors, wear: { ...breed.wear, ...c.wear },
      worn: c.worn ?? 0, ...(c.stripped ? { stripped: true } : {}), seed: t.seed, ...styleJSON(resolveStyle(c.style)), detail: c.detail ?? 1,
    };
  }
  private static traits(c: AnimalConfig): { def: SpeciesDef; breed: BreedDef; traits: Traits; colors: Record<string, string> } {
    const def = getSpecies(c.species), names = Object.keys(def.breeds), id = c.breed ?? names[0], breed = def.breeds[id];
    if (!breed) throw new Error(`no such ${c.species}: ${id} (there are ${names.join(', ')})`);
    const body: Record<string, number> = {}, options: Record<string, string> = {};
    for (const [k, s] of Object.entries(def.sliders)) body[k] = clamp(c.body?.[k] ?? breed.body?.[k] ?? s.def ?? 1, Math.min(s.min, breed.body?.[k] ?? s.min), Math.max(s.max, breed.body?.[k] ?? s.max));
    for (const [k, o] of Object.entries(def.options ?? {})) { const v = c.options?.[k] ?? breed.options?.[k] ?? o.values[0]; options[k] = o.values.includes(v) ? v : o.values[0]; }
    const pattern = c.pattern ?? breed.pattern ?? def.patterns?.[0] ?? '';
    return { def, breed, traits: { body, options, pattern, seed: c.seed ?? 1, toon: toonOf(coatStyle(c.style).shape) }, colors: { ...def.colors, ...breed.colors, ...c.colors } };
  }

  private build(config: AnimalConfig): void {
    const t = Animal.traits(config), { def, breed, colors } = t, bare = config.stripped ? strippedAs(def) : null, traits = bare ? underneath(def, t.traits) : t.traits, detail = clamp(config.detail ?? 1, 0.2, 2), style = coatStyle(config.style), K = def.scale * (breed.size ?? 1) * (config.size ?? 1);
    this.clear();
    const skel = def.skeleton(traits), flesh = new Flesh(skel), kit = new Kit(skel, flesh, traits, detail);
    def.flesh(kit);
    // (the skin goes by the traits alone: an animal that changes its clothes, or is made again in others, has it already)
    const of = JSON.stringify([traits, detail]), made = [this.built, drawn].find((b) => b && b.def === def && b.of === of), skin = flesh.mesh(detail, made?.skin);
    drawn = { def, of, skin };
    kit.skinMesh = skin;
    const size = [256, 512, 1024, 2048].find((s) => s >= 1024 * Math.min(1, detail)) ?? 1024, atlas = layOut(skin, size, def.fine && ((x, y, z) => def.fine!(x, y, z, kit)));
    def.parts(kit);
    kit.usual();
    if (bare) strip(kit, bare);
    const own = (kit.fur = kit.mesh), dress: { slot: WearSlot; id: string; mesh: MeshBuilder; looks: Record<string, ChannelLook>; colors: Record<string, string> }[] = [], wear = { ...breed.wear, ...config.wear };
    for (const slot of WEAR_SLOTS) {
      const w = wear[slot];
      if (!w) continue;
      const pick = typeof w === 'string' ? { id: w } : w, d = getWear(pick.id);
      kit.mesh = new MeshBuilder();
      d.build(kit);
      dress.push({ slot, id: d.id, mesh: kit.mesh, looks: d.channels, colors: ('colors' in pick && pick.colors) || {} });
    }
    kit.mesh = own;
    kit.fur = null;

    // the bones
    const bones = skel.names.map((n, i) => {
      const b = new Bone();
      b.name = n;
      const up = skel.parent[i];
      b.position.copy(skel.at[i]);
      if (up >= 0) b.position.sub(skel.at[up]);
      b.position.multiplyScalar(K);
      return b;
    });
    bones.forEach((b, i) => (skel.parent[i] < 0 ? this.object.add(b) : bones[skel.parent[i]].add(b)));
    this.object.updateMatrixWorld(true);
    this.skeleton = new Skeleton(bones, skel.at.map((p) => new Matrix4().makeTranslation(-p.x * K, -p.y * K, -p.z * K)));
    this.bones = Object.fromEntries(skel.names.map((n, i) => [n, bones[i]]));

    // the pieces, shaded together, then brought to size
    const kind = surfaceKind(style.surface), shadeBy = kind === 'flat' ? 0.3 : kind === 'real' ? 0.6 : 0.9, pieces: { geometry: BufferGeometry; sink?: Sink; name: string; material: MeshStandardMaterial; look?: ChannelLook; tags?: Kit['tags']; worn?: boolean; ink: string }[] = [];
    const body = new BufferGeometry();
    body.setAttribute('position', new BufferAttribute(atlas.pos.slice(), 3));
    body.setAttribute('normal', new BufferAttribute(atlas.nor, 3));
    body.setAttribute('uv', new BufferAttribute(atlas.uv, 2));
    body.setAttribute('color', new BufferAttribute(paintShading(atlas.pos, atlas.nor, atlas.idx, atlas.pos.length / 3, shadeBy), 3));
    body.setAttribute('skinIndex', new BufferAttribute(atlas.si, 4));
    body.setAttribute('skinWeight', new BufferAttribute(atlas.sw, 4));
    body.setIndex(new BufferAttribute(atlas.pos.length / 3 > 65535 ? atlas.idx : new Uint16Array(atlas.idx), 1));
    const hide = makeMaterial('coat', 'fur', '#ffffff', { surface: style.surface, textures: false });
    hide.side = FrontSide;
    hide.vertexColors = true;
    pieces.push({ geometry: body, name: 'body', material: hide, ink: 'coat' });
    const make = (mesh: MeshBuilder, looks: Record<string, ChannelLook>, names: Record<string, string>, prefix: string, worn: number) => {
      for (const [channel, sink] of mesh.sinks) {
        const isCoat = !prefix && kit.tags.some((t) => t.sink === channel), look = looks[channel] ?? CHANNELS[channel];
        if (!isCoat && !look) throw new Error(`${def.id}: nothing says how the channel "${channel}"${prefix && ` of ${prefix}`} looks`);
        const m = isCoat ? makeMaterial(channel, 'hair', '#ffffff', { surface: style.surface }) : makeMaterial(prefix + channel, look.kind, names[channel] ?? names[look.color] ?? look.color, { surface: style.surface, wear: worn, opacity: look.opacity });
        const g = geometryOf(sink, uvRepeat(isCoat ? 'hair' : look.kind), m.vertexColors ? shadeBy * (isCoat ? 0.8 : 1) : 0);
        if (g) pieces.push({ geometry: g, sink, name: prefix + channel, material: m, look: isCoat ? undefined : look, tags: isCoat ? kit.tags.filter((t) => t.sink === channel) : undefined, worn: !!prefix, ink: isCoat ? 'coat' : prefix + channel });
      }
    };
    make(own, def.channels ?? {}, colors, '', 0);
    for (const d of dress) make(d.mesh, d.looks, d.colors, d.slot + '_', config.worn ?? 0);
    shadeOcclusion(pieces.map((p) => p.geometry), 1, kind === 'flat' ? 0.35 : 0.9);
    for (const p of pieces) {
      const pos = p.geometry.getAttribute('position').array as Float32Array, was = p.tags ? pos.slice() : null;
      for (let i = 0; i < pos.length; i++) pos[i] *= K;
      p.geometry.boundingSphere = new Sphere(new Vector3(0, 0.5 * K, 0), 2.5 * K);
      const mesh = new SkinnedMesh(p.geometry, p.material);
      mesh.name = p.name;
      mesh.castShadow = mesh.receiveShadow = true;
      if (p.look?.ink === false) mesh.userData.noInk = 'clear';
      else mesh.userData.ink = p.ink;
      // (locks lie on each other everywhere: the hollows between them are all of the coat, and drawn they are dirt)
      if (p.tags) mesh.userData.inkValleys = false;
      if (p.look) mesh.userData.look = p.look;
      if (p.worn) mesh.userData.worn = true;
      mesh.bind(this.skeleton, new Matrix4());
      mesh.boundingSphere = new FigureSphere(mesh, bones[0]);
      this.object.add(mesh);
      this.meshes.push(mesh);
      if (p.sink) this.sinks.set(mesh, p.sink);
      if (p.tags) this.extras.push({ mesh, tags: p.tags, shade: (p.geometry.getAttribute('color').array as Float32Array).slice(), pos: was! });
    }
    for (const [name, a] of Object.entries(kit.anchors)) {
      const o = new Object3D();
      o.name = 'at_' + name;
      o.position.copy(a.at).sub(skel.at[skel.index[a.bone]]).multiplyScalar(K);
      o.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(a.up, a.ahead), a.up, a.ahead));
      this.bones[a.bone].add(o);
      this.anchors[name] = o;
    }

    const probes = probesOf(skin, flesh, skel);
    const solver = new Solver(skel, def.jawOpen ?? 0, def.lidShut ?? 78, probes);
    // (how thick the tail is at each joint; at its root that would be the rump, so no joint counts for much more than the next)
    solver.tailThick = skel.roles.tail.map((b) => { const [x, y, z] = skel.j(b), side = flesh.hit([x, y, z], [1, 0, 0], 0.5); return side ? Math.max(0.004, side.x - x) : 0.02; });
    for (let i = solver.tailThick.length - 2; i >= 0; i--) solver.tailThick[i] = Math.min(solver.tailThick[i], 1.7 * solver.tailThick[i + 1] + 0.004);
    if (kit.anchors.nose) { const n = kit.anchors.nose, b = skel.index[n.bone]; solver.nose = { bone: b, at: n.at.clone().sub(skel.at[b]) }; }
    this.built = { config, def, breed, traits, colors, skel, flesh, kit, skin, of, atlas, K, solver, bare };
    this.paint();
    flesh.forget();
  }

  /** The skin in so many triangles and its coat on so many pixels a side, for the game build: laid out as the body's own mesh is, with the shading that mesh has. */
  coarser(triangles: number, size: number): { atlas: Atlas; color: Float32Array; coat: DataTexture } {
    const { def, flesh, kit, skin, atlas: own, K } = this.built, thin = thinSkin(skin, triangles), atlas = layOut(thin, size, def.fine && ((x, y, z) => def.fine!(x, y, z, kit)));
    const shade = this.meshes[0].geometry.getAttribute('color').array as Float32Array, by = new Float32Array(skin.pos.length), color = new Float32Array(atlas.pos.length);
    own.of.forEach((v, i) => { for (let e = 0; e < 3; e++) by[v * 3 + e] = shade[i * 3 + e]; });
    atlas.of.forEach((v, i) => { const o = thin.from ? thin.from[v] : v; for (let e = 0; e < 3; e++) color[i * 3 + e] = by[o * 3 + e]; });
    const coat = paintCoat(flesh, thin, atlas, this.painter());
    flesh.forget();
    for (let i = 0; i < atlas.pos.length; i++) atlas.pos[i] *= K;
    return { atlas, color, coat };
  }

  /** What the coat is painted with. */
  private painter(): Paint {
    const { def, traits, colors, kit, config, bare } = this.built, c: Record<string, RGB> = {}, kind = surfaceKind(coatStyle(config.style).surface), fur = def.fur === undefined ? {} : def.fur;
    for (const k in colors) c[k] = rgb(colors[k]);
    // the pen: strokes that lie along the fur, dark ones and a few light ones; a photograph has finer ones and no black
    const f = { len: 0.055, gap: 0.013, much: 0.34, dark: 0.4, light: 0.2, ...fur }, real = kind === 'real', soft = kind === 'painted' ? 0.45 : real ? 0.5 : 1, small = real ? 0.4 : 1;
    const pen = (p: Spot) => {
      if (!fur || p.on || kind === 'flat') return;
      const a = strokes(p, f.len * small, f.gap * small, real ? 0.8 : f.much, 1), b = strokes(p, f.len * 0.8 * small, f.gap * 1.3 * small, real ? 0.6 : f.much * 0.6, 7);
      if (b) p.mix([1, 0.97, 0.9], b * f.light * soft);
      if (a) p.tone(1 - a * f.dark * soft);
    };
    return (p) => {
      // (asked first: a coat's paint may lay the place's own measures anew, for its strokes)
      const w = bare ? bareAt(p, kit, bare) : 0;
      p.set([0.6, 0.6, 0.6]);
      if (w < 1) def.paint(p, c, traits);
      if (p.cut !== null) {
        const own = c[p.cut] ?? (CUTS[p.cut] ? rgb(CUTS[p.cut]) : null);
        if (own) return void p.set(own);
      }
      for (const r of kit.rims) {
        const d = Math.hypot(p.x - r.at[0], p.y - r.at[1], p.z - r.at[2]) - r.r;
        if (d < r.wide * 1.6) p.mix(c.rim ?? [0.1, 0.07, 0.06], 1 - edge(d, r.wide, r.wide * 0.7));
      }
      if (w < 1) pen(p);
      if (bare && w > 0) barePaint(p, bare, w, c);
    };
  }
  /** The coat painted, on the skin and on what has its colours. */
  private paint(): void {
    const { flesh, skin, atlas } = this.built, paint = this.painter();
    this.coat = paintCoat(flesh, skin, atlas, paint, this.coat ?? undefined);
    const body = this.meshes[0].material as MeshStandardMaterial;
    if (body.map !== this.coat) (body.map = this.coat), (body.needsUpdate = true);
    const p = new Spot(), n = new Vector3();
    for (const { mesh, tags, shade, pos } of this.extras) {
      const col = mesh.geometry.getAttribute('color') as BufferAttribute, nor = mesh.geometry.getAttribute('normal').array as Float32Array, out = col.array as Float32Array, lin = (v: number) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
      const ask = (x: number, y: number, z: number, on: string) => {
        Object.assign(p, { x, y, z, nx: n.x, ny: n.y, nz: n.z, on, cut: null });
        flesh.placed(x, y, z, p);
        paint(p);
      };
      for (const t of tags) {
        let far = 1e-6;
        if (t.at) {
          n.set(0, 1, 0);
          flesh.normal(t.at.x, t.at.y, t.at.z, n);
          ask(t.at.x, t.at.y, t.at.z, t.on);
          for (let i = t.from; i < t.to; i++) far = Math.max(far, Math.hypot(pos[i * 3] - t.at.x, pos[i * 3 + 1] - t.at.y, pos[i * 3 + 2] - t.at.z));
        }
        const root: RGB = [...p.c];
        for (let i = t.from; i < t.to; i++) {
          let k = 1;
          if (t.at) k = lerp(1, t.tip, Math.hypot(pos[i * 3] - t.at.x, pos[i * 3 + 1] - t.at.y, pos[i * 3 + 2] - t.at.z) / far), (p.c = [...root]);
          else n.set(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]), ask(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], t.on);
          for (let e = 0; e < 3; e++) out[i * 3 + e] = lin(clamp(p.c[e] * k, 0, 1)) * shade[i * 3 + e];
        }
      }
      col.needsUpdate = true;
    }
  }

  // ---- clips ---------------------------------------------------------------------------------------------------------------------------------
  /** Every clip this animal has: its plan's, with its own over them. */
  private get table(): Record<string, AnimalClip> {
    return clipTable(this.built.def, this.built.breed);
  }
  get clipNames(): string[] {
    return Object.keys(this.table);
  }
  get gaits(): Record<string, Gait> {
    const own = this.built.def.gaits ?? {}, bred = this.built.breed.gaits ?? {};
    return Object.fromEntries([...new Set([...Object.keys(GAITS), ...Object.keys(own), ...Object.keys(bred)])].map((k) => [k, { ...GAITS.walk, ...GAITS[k as 'walk'], ...own[k], ...bred[k] }]));
  }
  private clipDef(name: string): AnimalClip {
    const d = this.table[name];
    if (!d) throw new Error(`the ${this.built.def.id} has no clip ${name}`);
    return d;
  }
  private get manner(): Manner {
    return { ...this.built.def.manner, ...this.built.breed.manner };
  }
  /** What a clip is and does on this animal, without baking it. */
  info(name: string): AnimalClipInfo {
    let i = this.infos.get(name);
    if (!i) {
      const d = this.clipDef(name), leg = this.leg, m = this.manner, g = typeof d.length === 'string' ? this.gaits[d.length] : null;
      if (typeof d.length === 'string' && !g) throw new Error(`${name}: no gait ${d.length}`);
      const own = typeof d.length === 'number' ? d.length : 1, duration = g ? gaitTime(g, leg) * (d.strides ?? 1) : d.tempo === false ? own : (own * clamp(Math.pow(leg / 0.5, 0.25), 0.55, 1.5)) / (m.tempo ?? 1);
      const k = duration / own, share = typeof d.speed === 'number' ? d.speed : undefined;
      this.infos.set(name, (i = {
        name, label: d.label, kind: d.kind, loop: d.loop, duration, speed: g ? gaitSpeed(g, leg) * (share ?? (/^Turn/.test(name) ? 0 : 1)) : typeof d.speed === 'string' ? this.info(d.speed).speed : ((share ?? 0) * leg) / (d.travels ? k : 1), into: d.into,
        marks: Object.fromEntries(Object.entries(d.marks ?? {}).map(([m, t]) => [m, (t / own) * duration])),
        ...(d.heading ? { heading: d.heading } : {}), ...(d.travels ? { travels: d.travels * k } : {}), ...(d.from ? { from: d.from } : {}),
        ...(d.blow ? { blow: { ...d.blow, at: d.blow.at * k, free: d.blow.free * k, reach: d.blow.reach * leg } } : {}),
      }));
    }
    return i;
  }
  private context(d: AnimalClip): ClipContext {
    const { solver, traits } = this.built;
    return { leg: this.leg, L: solver.L, manner: this.manner, gaits: this.gaits, length: typeof d.length === 'number' ? d.length : 1, body: traits.body, options: traits.options,
      own: (name, p, u) => { const c = this.clipDef(name), v = ((u % 1) + 1) % 1, b = this.context(c); (c.raw ?? c.fn)(p, v * b.length, typeof c.length === 'string' && c.strides ? (v * c.strides) % 1 : v, b); },
      lasts: (name) => this.info(name).duration,
    };
  }
  /** One moment of a clip (`u` 0 to 1), solved: for checks and for tools. */
  frame(name: string, u: number): AFrame {
    const d = this.clipDef(name), a = this.context(d), p = new APose(this.built.skel);
    d.fn(p, u * a.length, typeof d.length === 'string' && d.strides ? (u * d.strides) % 1 : u, a);
    return this.built.solver.solve(p);
  }
  /** What the frames are made on: the skeleton as it stands, the body, and the solver (`bone` says where a bone was in the last frame). */
  get inside(): { skel: Skel; flesh: Flesh; kit: Kit; solver: Solver; skin: FleshMesh; traits: Traits; colors: Record<string, string> } {
    return this.built;
  }
  /** A clip baked for this body. */
  getClip(name: string): AnimationClip {
    let clip = this.clips.get(name);
    if (clip) return clip;
    const i = this.info(name), { skel, K } = this.built, n = Math.max(i.loop ? 24 : 12, Math.round(i.duration * 30)), still = i.name === 'Stand', count = still ? 1 : n, times = Float32Array.from({ length: count + 1 }, (_, k) => (k / count) * i.duration);
    const frames: AFrame[] = [];
    for (let k = 0; k <= count; k++) frames.push(k === count && i.loop ? frames[0] : this.frame(name, k / count));
    const tracks: (VectorKeyframeTrack | QuaternionKeyframeTrack)[] = [], root = new Float32Array((count + 1) * 3);
    frames.forEach((f, k) => root.set([f.root.x * K, f.root.y * K, f.root.z * K], k * 3));
    tracks.push(new VectorKeyframeTrack(`${skel.names[0]}.position`, times as unknown as number[], root as unknown as number[]));
    skel.names.forEach((b, j) => {
      const v = new Float32Array((count + 1) * 4), last = new Quaternion();
      let moves = false, turned = false;
      frames.forEach((f, k) => {
        const q = f.q[j].clone().normalize();
        if (k && q.dot(last) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
        if (Math.abs(q.w) < 0.9999995) turned = true;
        if (k && Math.abs(q.dot(frames[0].q[j])) < 0.9999995) moves = true;
        last.copy(q);
        v.set([q.x, q.y, q.z, q.w], k * 4);
      });
      const s = frames.map((f) => f.scale[j]);
      const big = Math.max(1, ...s.flatMap((x) => x ?? []));
      if (big > 1.3) this.stretched(j, big);
      if (s.some(Boolean)) tracks.push(new VectorKeyframeTrack(`${b}.scale`, times as unknown as number[], s.flatMap((x) => x ?? [1, 1, 1])));
      if (!turned) return;
      tracks.push(moves ? new QuaternionKeyframeTrack(`${b}.quaternion`, times as unknown as number[], v as unknown as number[]) : new QuaternionKeyframeTrack(`${b}.quaternion`, [0], [...v.slice(0, 4)]));
    });
    clip = new AnimationClip(name, i.duration, tracks);
    clip.userData = { label: i.label, kind: i.kind, loop: i.loop, speed: i.speed, marks: i.marks, ...(i.into ? { into: i.into } : {}) };
    this.clips.set(name, clip);
    return clip;
  }
  /** A clip makes a bone, with all that hangs on it, up to `big` times as long: what is drawn on it is not to be left out as if it were small. */
  private stretched(bone: number, big: number): void {
    const { skel, K } = this.built, under = skel.names.map((_, i) => { let b = i; while (b >= 0 && b !== bone) b = skel.parent[b]; return b >= 0; }), at = skel.at[bone];
    for (const mesh of this.meshes) {
      const g = mesh.geometry, p = g.getAttribute('position'), si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight');
      let far = 0;
      for (let i = 0; i < p.count; i++) for (let k = 0; k < 4; k++) if (sw.getComponent(i, k) > 0 && under[si.getComponent(i, k)]) { far = Math.max(far, Math.hypot(p.getX(i) - at.x * K, p.getY(i) - at.y * K, p.getZ(i) - at.z * K)); break; }
      const s = mesh.boundingSphere as FigureSphere;
      s.more = Math.max(s.more, far * (big - 1));
    }
  }
  play(name: string, o: AnimalPlay = {}): AnimationAction {
    const clip = this.getClip(name), next = this.mixer.clipAction(clip), fade = o.fade ?? 0.25, was = this.action;
    this.goOn = o.goOn !== false;
    next.reset();
    next.setLoop(this.info(name).loop ? LoopRepeat : LoopOnce, Infinity);
    next.clampWhenFinished = true;
    next.timeScale = o.speed ?? 1;
    next.enabled = true;
    next.setEffectiveWeight(1);
    next.play();
    if (was && was !== next) {
      if (fade > 0) was.crossFadeTo(next, fade, false);
      else was.stop();
    }
    this.action = next;
    this.current = name;
    return next;
  }
  update(dt: number): void {
    this.mixer.update(dt);
  }

  /** Empty of meshes and bones, for what comes next. */
  private clear(): void {
    this.mixer.stopAllAction();
    for (const c of this.clips.values()) this.mixer.uncacheClip(c);
    this.clips.clear();
    this.infos.clear();
    this.action = null;
    for (const m of this.meshes) m.geometry.dispose(), (m.material as MeshStandardMaterial).dispose();
    this.meshes = [];
    this.sinks.clear();
    this.extras = [];
    this.coat?.dispose();
    this.coat = null;
    this.anchors = {};
    this.object.clear();
    this.skeleton.dispose();
  }
  dispose(): void {
    this.clear();
    this.object.removeFromParent();
  }
}

/** The mesh of one channel, in the animal's own units. */
function geometryOf(s: Sink, repeat: number, shade: number): BufferGeometry | null {
  if (!s.idx.length) return null;
  const g = new BufferGeometry(), nv = s.count;
  g.setAttribute('position', new BufferAttribute(new Float32Array(s.pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(s.nor), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(s.uv.map((v) => v * repeat)), 2));
  if (shade > 0) g.setAttribute('color', new BufferAttribute(paintShading(s.pos, s.nor, s.idx, nv, shade), 3));
  g.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(s.si), 4));
  g.setAttribute('skinWeight', new BufferAttribute(new Float32Array(s.sw), 4));
  g.setIndex(new BufferAttribute(nv > 65535 ? new Uint32Array(s.idx) : new Uint16Array(s.idx), 1));
  return g;
}

/** Points of the trunk, the neck and the head, for a body that lies down. */
function probesOf(m: FleshMesh, flesh: Flesh, skel: Skel): Probes {
  const off = new Set([...skel.roles.tail, ...skel.legs.flatMap((l) => [...l.bones, l.toe])].map((n) => skel.index[n])), own: number[] = [];
  for (let v = 0; v < m.form.length; v++) if (!flesh.forms[m.form[v]].group && !off.has(m.si[v * 4])) own.push(v);
  const step = Math.max(1, Math.floor(own.length / 420)), pick = own.filter((_, i) => i % step === 0), out: Probes = { at: new Float32Array(pick.length * 3), si: new Uint16Array(pick.length * 4), sw: new Float32Array(pick.length * 4) };
  pick.forEach((v, i) => { for (let c = 0; c < 3; c++) out.at[i * 3 + c] = m.pos[v * 3 + c]; for (let c = 0; c < 4; c++) (out.si[i * 4 + c] = m.si[v * 4 + c]), (out.sw[i * 4 + c] = m.sw[v * 4 + c]); });
  return out;
}
