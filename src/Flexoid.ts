import { AnimationAction, AnimationClip, AnimationMixer, Bone, BufferAttribute, BufferGeometry, Color, Group, LoopOnce, LoopRepeat, Matrix4, Mesh, MeshStandardMaterial, Object3D, Skeleton, SkinnedMesh } from 'three';
import { BONE_DEFS, BONE_NAMES, BoneName } from './core/bones';
import { MeshBuilder } from './core/builder';
import { BODY_PARAMS, BodyParams, resolveBody } from './core/params';
import { Person, personBody, personColors, personFace, personOf } from './person';
import { buildRig, Rig } from './core/rig';
import { buildBody, DEFAULT_FACE, FaceOptions } from './body/body';
import { eyeTexture, faceTextures, faceTexturesSliced, HeadGrid } from './body/head';
import { Cover, Ctx, getPart, PartDef, SlotId, SLOTS } from './parts/types';
import { uncover } from './parts/tear';
import { bustSpan, INK } from './parts/util';
import { grime } from './core/weather';
import { Condition, CONDITIONS, DEFAULT_PALETTE, FlexoidConfig, Palette, PartSelection } from './config';
import { makeMaterial, weathered } from './materials';
import { shadeFrom, shadeOcclusion } from './core/occlusion';
import { bakeClip, CLIP_INFO, ClipContacts, ClipMark, ClipName, marksPassed } from './anim/clips';
import { gestureBones, GestureOptions, Gestures, halvesOf } from './anim/layer';
import { Stance, stanceOf } from './anim/fit';
import { closedHand, GRIP_NAMES, gripFrame, Hand, HandGrip, HoldOptions } from './hold';
import { Expression, shapeFace } from './expression';
import { bakeGameData, GameBuild, GameData, GameOptions, GamePiece, gameMeshes, gameSettings } from './game/bake';
import './parts/all';

const BODY_CHANNELS = {
  skin: { kind: 'skin', color: '@skin' },
  head: { kind: 'skin', color: '#ffffff' },
  // ears are their own mesh so they can be outlined against the head
  ear: { kind: 'skin', color: '@skin' },
  // the bowl of the ear, in shadow
  earIn: { kind: 'skin', color: '@skin', shade: 0.6 },
  eye: { kind: 'eye', color: '#ffffff' },
} as const;

/**
 * What of a `Worker` a character uses to have its game build made on another thread. A worker
 * whose script is `flexoid/worker` (or calls `serveBuilds`) is one; `localWorker()` is one on this thread.
 */
export interface BuildWorker {
  postMessage(message: unknown): void;
  addEventListener(type: 'message', listener: (e: { data: any }) => void): void;
  removeEventListener(type: 'message', listener: (e: { data: any }) => void): void;
}
/** Requests are told apart by number, so characters can share a worker. */
let asked = 0;

export interface PlayOptions {
  /** Cross-fade time in seconds. */
  fade?: number;
  loop?: boolean;
  speed?: number;
}

/**
 * A customisable, rigged, animated humanoid.
 *
 *   const hero = new Flexoid({ parts: { hat: 'wizard', boots: 'tall' } });
 *   scene.add(hero.object);
 *   hero.play('Walk');
 *   // each frame: hero.update(dt)
 */
export class Flexoid {
  /** Add this to your scene. */
  readonly object = new Group();
  readonly bones = {} as Record<BoneName, Bone>;
  readonly skeleton: Skeleton;
  readonly mixer: AnimationMixer;
  /** The grip points: empty nodes on the hand bones where a held thing goes (see `hold`). */
  readonly grips: Record<Hand, Object3D> = { L: new Object3D(), R: new Object3D() };
  rig!: Rig;
  /** Called from `update` for each moment the playing clip goes through (see `CLIP_INFO[name].marks`): a footfall, the blow landing, the hand on the thing. */
  onMark: ((mark: ClipMark, clip: ClipName) => void) | null = null;

  private person: Person = {};
  private body: BodyParams;
  private palette: Palette;
  private face: FaceOptions;
  private parts: Partial<Record<SlotId, PartSelection>> = {};
  private detail = 1;
  private condition: Condition = 'pristine';
  private faceSize = 1024;
  private faceTicket = 0;
  private meshes = new Map<string, SkinnedMesh>();
  private clips = new Map<string, AnimationClip>();
  private action: AnimationAction | null = null;
  private current: { name: ClipName; opts: PlayOptions } | null = null;
  private rigVersion = 0;
  private headGrid: HeadGrid | null = null;
  private game: GameOptions | null = null;
  private gameStats: GameBuild['stats'] | null = null;
  /** What each slot, and the body, was last built from: its meshes are kept for as long as none of it changes. */
  private built = new Map<string, { def: PartDef | null; sig: string; reads: [string, unknown][]; covers: Cover[]; skirts: Ctx['hung']; keys: string[] }>();
  /** The painted shading of each mesh as it was made; the shadows between pieces are laid over it again at every change. */
  private base = new WeakMap<BufferGeometry, Float32Array>();
  private rigKey = '';
  /** Counts the parts built: a skirt is known by the build it is from (`Ctx.hang`). */
  private builds = 0;
  private data: GameData | null = null;
  private worker: BuildWorker | null = null;
  /** The build a worker is making: its number, and the body it is for. */
  private sent: { id: number; body: BodyParams } | null = null;
  /** The configuration changed after that build was asked for. */
  private stale = false;
  private waiting: { resolve: (f: Flexoid) => void; reject: (e: Error) => void }[] = [];
  private held: Partial<Record<Hand, { object: Object3D; fingers: HandGrip | null }>> = {};
  private live: Expression | null = null;
  private layer: Gestures | null = null;
  private over: { name: ClipName; opts: GestureOptions } | null = null;

  /**
   * What a clip depends on in a body. `skeleton` is the same for two characters
   * exactly when their skeletons are: clips baked for one fit the other
   * unchanged. The lengths are what `fitClip` needs to carry a clip over to a
   * body of other proportions.
   */
  get stance(): Stance {
    return stanceOf(this.rig);
  }

  /** The options of a game build, every one filled in, or null for the full build. */
  get gameOptions(): Readonly<Required<GameOptions>> | null {
    return this.game ? gameSettings(this.game, this.detail) : null;
  }

  /**
   * `game` builds the character game-ready instead: one skinned mesh with one
   * texture (plus one for glass), thinned to a triangle budget, with what is
   * hidden under clothes left out. See `GameOptions`.
   *
   * `worker` has a game build made on another thread. Nothing then blocks: a
   * change returns at once, the character stays as it was, skeleton and all,
   * until the new build arrives, and `ready` tells when it has. The skeleton
   * and the clips are there from the start; the first mesh is not.
   */
  constructor(config: FlexoidConfig = {}, opts: { faceResolution?: number; game?: GameOptions | boolean; worker?: BuildWorker } = {}) {
    if (opts.worker && !opts.game) throw new Error('A worker makes game builds: pass `game` as well (the full build changes in place)');
    if (opts.game) {
      this.game = opts.game === true ? {} : { ...opts.game };
      // the face is painted at the size of its square in the atlas
      const set = gameSettings(this.game);
      this.faceSize = set.sharp ? Math.min(1024, set.atlas / 2) : Math.round(set.atlas * 0.3125);
    }
    if (opts.faceResolution) this.faceSize = opts.faceResolution;
    this.object.name = 'Flexoid';
    for (const [name] of BONE_DEFS) {
      const b = new Bone();
      b.name = name;
      this.bones[name] = b;
    }
    for (const [name, parent] of BONE_DEFS) if (parent) this.bones[parent].add(this.bones[name]);
    this.object.add(this.bones.Root);
    for (const hand of ['L', 'R'] as const) {
      this.grips[hand].name = GRIP_NAMES[hand];
      this.bones[hand === 'L' ? 'LeftHand' : 'RightHand'].add(this.grips[hand]);
    }
    this.skeleton = new Skeleton(
      BONE_NAMES.map((n) => this.bones[n]),
      BONE_NAMES.map(() => new Matrix4()),
    );
    this.mixer = new AnimationMixer(this.object);
    this.person = personOf(config);
    this.body = resolveBody(config.body, personBody(this.person));
    this.palette = { ...DEFAULT_PALETTE, ...personColors(this.person), ...config.colors };
    this.face = { ...DEFAULT_FACE, ...personFace(this.person), ...config.face };
    this.detail = config.detail ?? 1;
    this.condition = config.condition ?? 'pristine';
    this.applyParts(config.parts ?? {});
    if (opts.worker) {
      this.worker = opts.worker;
      this.worker.addEventListener('message', this.onBuilt);
    }
    this.rebuild();
  }

  /**
   * A game build of a configuration as plain arrays, with no scene made: what a
   * worker computes (`serveBuilds`) and a character with a `worker` shows.
   */
  static gameData(config: FlexoidConfig, game: GameOptions | boolean = true, faceResolution?: number): GameData {
    const f = new Flexoid(config, { game: game || true, faceResolution });
    const data = f.data!;
    f.dispose();
    return data;
  }

  /**
   * Resolves once the character shown is the one configured: at once, unless a
   * worker is still building. Rejects if that build failed.
   */
  get ready(): Promise<this> {
    if (!this.sent) return Promise.resolve(this);
    return new Promise((resolve, reject) => this.waiting.push({ resolve: resolve as (f: Flexoid) => void, reject }));
  }

  // ---- configuration ---------------------------------------------------------

  /** Replace the whole look. Missing sections fall back to defaults. */
  setConfig(config: FlexoidConfig): this {
    this.person = personOf(config);
    this.body = resolveBody(config.body, personBody(this.person));
    this.palette = { ...DEFAULT_PALETTE, ...personColors(this.person), ...config.colors };
    this.face = { ...DEFAULT_FACE, ...personFace(this.person), ...config.face };
    this.detail = config.detail ?? 1;
    this.condition = config.condition ?? 'pristine';
    this.parts = {};
    this.applyParts(config.parts ?? {});
    return this.rebuild();
  }

  /**
   * Make this someone else: an age, a build, a frame, a kind of face, or several at once. The sliders go to what
   * such a person starts from (with a new kind of face alone, only those of the face: the body stays as it was set),
   * and with a new age the face lines and (to and from grey) the hair follow.
   */
  setPerson(person: Person): this {
    const was = this.person;
    this.person = { ...was, ...person };
    const base = personBody(this.person);
    const faceOnly = this.person.age === was.age && this.person.build === was.build && this.person.frame === was.frame;
    this.body = faceOnly ? { ...this.body, ...Object.fromEntries(BODY_PARAMS.filter((p) => p.group === 'Face').map((p) => [p.key, base[p.key]])) } : base;
    if (this.person.frame !== was.frame) this.face = { ...this.face, lashes: personFace(this.person).lashes ?? DEFAULT_FACE.lashes };
    if (this.person.age !== was.age) {
      this.face = { ...this.face, lines: DEFAULT_FACE.lines, ...personFace(this.person) };
      const grey = personColors({ age: 'elder' }).hair!;
      if (this.person.age === 'elder') this.palette.hair = grey;
      else if (this.palette.hair === grey) this.palette.hair = DEFAULT_PALETTE.hair;
    }
    return this.rebuild();
  }
  getPerson(): Person {
    return { ...this.person };
  }

  /** Change body sliders, e.g. setBody({ height: 1.9, shoulders: 1.2 }). */
  setBody(params: Partial<BodyParams>): this {
    this.body = resolveBody({ ...this.body, ...params });
    return this.rebuild();
  }

  /** Wear a part, or pass null to take the slot off. */
  setPart(slot: SlotId, part: string | PartSelection | null): this {
    this.applyParts({ [slot]: part });
    return this.rebuild();
  }

  /** Recolour one channel of a worn part. No geometry is rebuilt. */
  setPartColor(slot: SlotId, channel: string, color: string): this {
    const sel = this.parts[slot];
    if (!sel) return this;
    sel.colors = { ...sel.colors, [channel]: color };
    // in the game build colour lives in the vertex colours of the one mesh
    if (this.game) return this.rebuild();
    const mat = this.findMaterial(`${slot}_${channel}`);
    if (mat) this.tint(mat, color);
    return this;
  }

  /** Change skin / hair / eyes / brows / mouth colour. */
  setColor(key: keyof Palette, color: string): this {
    this.palette[key] = color;
    return this.refreshColors();
  }

  setFace(face: Partial<FaceOptions>): this {
    this.face = { ...this.face, ...face };
    return this.rebuild();
  }

  /** How used the outfit is, or with a slot, that one piece (null: follow the outfit again). */
  setCondition(condition: Condition | null, slot?: SlotId): this {
    if (slot) {
      const sel = this.parts[slot];
      if (!sel) return this;
      if (condition) sel.condition = condition;
      else delete sel.condition;
    } else this.condition = condition ?? 'pristine';
    return this.rebuild();
  }
  /** The condition a slot is built with (without a slot: the outfit's). */
  getCondition(slot?: SlotId): Condition {
    return (slot && this.parts[slot]?.condition) || this.condition;
  }

  setDetail(detail: number): this {
    this.detail = detail;
    return this.rebuild();
  }

  getPart(slot: SlotId): PartSelection | null {
    return this.parts[slot] ?? null;
  }
  getBody(): BodyParams {
    return { ...this.body };
  }
  getPalette(): Palette {
    return { ...this.palette };
  }
  getFace(): FaceOptions {
    return { ...this.face };
  }

  /** The current look as plain JSON. Feed it back to `new Flexoid(json)`. */
  toJSON(): FlexoidConfig {
    const parts: FlexoidConfig['parts'] = {};
    for (const s of SLOTS) {
      const sel = this.parts[s];
      if (!sel) parts[s] = null;
      else if ((sel.colors && Object.keys(sel.colors).length) || sel.condition) {
        const out: PartSelection = { id: sel.id };
        if (sel.colors && Object.keys(sel.colors).length) out.colors = { ...sel.colors };
        if (sel.condition) out.condition = sel.condition;
        parts[s] = out;
      } else parts[s] = sel.id;
    }
    return { ...this.person, body: { ...this.body }, colors: { ...this.palette }, face: { ...this.face }, parts, condition: this.condition, detail: this.detail };
  }

  /** A bone to parent props to (weapons in a hand, a pet on a shoulder…). */
  getBone(name: BoneName): Bone {
    return this.bones[name];
  }

  // ---- animation ---------------------------------------------------------------

  /** Names of the built-in animations. */
  static get animations(): ClipName[] {
    return Object.keys(CLIP_INFO) as ClipName[];
  }

  /** Baked clip for this character's proportions (cached). */
  getClip(name: ClipName): AnimationClip {
    const key = name + '#' + this.rigVersion;
    let clip = this.clips.get(key);
    if (!clip) {
      clip = bakeClip(name, this.rig);
      this.clips.set(key, clip);
    }
    return clip;
  }

  /**
   * Where this body touches what it sits on in a seated clip (`Sit`, `SitGround`, `Drive`, `Ride`): the seat's top, the
   * backrest, the soles, the grip points, the wheel. In the character's own space; `object.localToWorld` takes a point to the scene.
   * Null for a clip that does not sit. The same numbers are in the baked clip (`getClip(name).userData.contacts`) and in an exported file.
   */
  contacts(name: ClipName): ClipContacts | null {
    return (this.getClip(name).userData.contacts as ClipContacts | undefined) ?? null;
  }

  play(name: ClipName, opts: PlayOptions = {}): AnimationAction {
    const clip = this.getClip(name);
    const next = this.mixer.clipAction(clip);
    const loop = opts.loop ?? CLIP_INFO[name].loop;
    next.reset();
    next.setLoop(loop ? LoopRepeat : LoopOnce, Infinity);
    next.clampWhenFinished = !loop;
    next.timeScale = opts.speed ?? 1;
    const fade = opts.fade ?? 0.25;
    if (this.action && this.action !== next && fade > 0) {
      next.play();
      this.action.crossFadeTo(next, fade, false);
    } else {
      if (this.action && this.action !== next) this.action.stop();
      next.play();
    }
    this.action = next;
    this.current = { name, opts };
    return next;
  }

  /**
   * Lay a clip's arms and head over whatever plays, the trunk and the legs going on as they were: `gesture('Wave')` while
   * `Walk` plays. Which of it is laid over is the clip's own `gesture` in `CLIP_INFO` (one arm, both, or the head alone; the
   * neck and the head come with an arm), or `opts.part`. A gesture that does not loop hands the arms back as it ends;
   * `gesture(null)` ends one that does. `play` leaves a gesture alone, `stop` ends it.
   */
  gesture(name: ClipName | null, opts: GestureOptions = {}): AnimationAction | null {
    this.layer ??= new Gestures(this.mixer);
    if (!name) {
      this.layer.stop(opts.fade);
      this.over = null;
      return null;
    }
    this.over = { name, opts };
    return this.layer.play(this.getClip(name), opts);
  }

  /** The gesture laid over what plays, while it has not begun to let go. */
  get gesturing(): ClipName | null {
    return this.layer?.current && this.over ? this.over.name : null;
  }

  stop(): void {
    this.layer?.stop(0);
    this.over = null;
    this.mixer.stopAllAction();
    this.action = null;
    this.current = null;
    this.resetPose();
  }

  /** Advance animation; call once per frame with the frame time in seconds. */
  update(dt: number): void {
    const action = this.action;
    const from = action ? action.time : 0;
    const over = this.layer?.current;
    const overFrom = over ? over.action.time : 0;
    this.layer?.update(dt);
    this.mixer.update(dt);
    this.settleHands();
    this.live?.update(dt);
    if (this.onMark && action && this.current) for (const mark of marksPassed(CLIP_INFO[this.current.name], from, action.time)) this.onMark(mark, this.current.name);
    // of a gesture, the moments of the arms it plays
    if (this.onMark && over && this.over) {
      for (const mark of marksPassed(CLIP_INFO[this.over.name], overFrom, over.action.time)) if (gestureBones(over.part).includes(mark.bone)) this.onMark(mark, this.over.name);
    }
  }

  // ---- the face at run time ------------------------------------------------------

  /**
   * The moving face: `expression.talking = true`, `expression.mouth = 0.6`, `expression.eyes = 1`, and it
   * blinks by itself. The first use lays two shapes over the head, `mouthOpen` and `blink` (see
   * `expression.ts`); a character that never asks for it is built without them.
   */
  get expression(): Expression {
    if (!this.live) {
      // a game build is baked once more, with the shapes (`GameOptions.face`); from a worker they come when that build does
      if (!this.game) this.layFace();
      else if (!this.game.face) {
        this.game = { ...this.game, face: true };
        this.rebuild();
      }
      this.live = new Expression(this.object);
    }
    return this.live;
  }

  private layFace(): void {
    const head = this.meshes.get('body_head');
    if (!this.headGrid || !head) return;
    const of = (slot: string) => [...this.meshes].filter(([key]) => key.startsWith(slot + '_')).map(([, mesh]) => mesh);
    shapeFace(this.headGrid, this.rig.K, { head, beard: of('beard'), worn: [...of('hat'), ...of('mask')] });
  }

  // ---- things in hands ---------------------------------------------------------

  /**
   * Put something in a hand: it is parented to that hand's grip point (see `hold.ts` for which way a thing
   * should face) and the fingers close round it whatever clip plays. Clips drawn for a tool turn the grip
   * point themselves, so the thing points where the work is.
   */
  hold(object: Object3D, hand: Hand = 'R', opts: HoldOptions = {}): this {
    for (const h of ['L', 'R'] as const) if (this.held[h]?.object === object || h === hand) this.release(h);
    object.position.set(0, 0, 0);
    object.quaternion.identity();
    this.grips[hand].add(object);
    this.held[hand] = { object, fingers: opts.fingers === false ? null : new HandGrip(this.object, hand) };
    this.settleHands();
    return this;
  }

  /** Let go of what a hand holds; it is returned, taken off the character. */
  release(hand: Hand): Object3D | null {
    const h = this.held[hand];
    if (!h) return null;
    h.fingers?.release();
    h.object.removeFromParent();
    delete this.held[hand];
    return h.object;
  }

  /** What a hand holds, if anything. */
  holding(hand: Hand): Object3D | null {
    return this.held[hand]?.object ?? null;
  }

  private settleHands(): void {
    for (const hand of ['L', 'R'] as const) this.held[hand]?.fingers?.apply();
  }

  /** Back to the T-pose. */
  resetPose(): void {
    for (const n of BONE_NAMES) {
      const b = this.bones[n];
      b.quaternion.identity();
      b.scale.set(1, 1, 1);
    }
    this.placeBones();
    this.settleHands();
  }

  // ---- building ----------------------------------------------------------------

  private applyParts(parts: NonNullable<FlexoidConfig['parts']>): void {
    for (const key in parts) {
      const slot = key as SlotId;
      if (!SLOTS.includes(slot)) continue;
      const v = parts[slot];
      const sel: PartSelection | null = typeof v === 'string' ? { id: v } : v ? { id: v.id, colors: v.colors ? { ...v.colors } : undefined } : null;
      if (sel && typeof v === 'object' && v && v.condition && CONDITIONS.includes(v.condition)) sel.condition = v.condition;
      if (sel && sel.id !== 'none' && getPart(slot, sel.id)) this.parts[slot] = sel;
      else delete this.parts[slot];
    }
  }

  private resolveColor(spec: string): string {
    if (!spec.startsWith('@')) return spec;
    const k = spec.slice(1) as keyof Palette;
    return this.palette[k] ?? (k === 'brows' ? this.palette.hair : '#ff00ff');
  }

  private bodyColor(channel: keyof typeof BODY_CHANNELS): string {
    const cd = BODY_CHANNELS[channel] as { color: string; shade?: number };
    const col = this.resolveColor(cd.color);
    return cd.shade ? '#' + new Color(col).multiplyScalar(cd.shade).getHexString() : col;
  }

  private tint(mat: MeshStandardMaterial, color: string): void {
    mat.color.copy(weathered(color, mat.userData.kind, mat.userData.wear ?? 0));
    if (mat.userData.kind === 'glow') mat.emissive.copy(mat.color);
  }

  /** The face and the eyes are painted: skin tone, lips, brows and iris live in their own textures. */
  private paintFace(m: MeshStandardMaterial, channel: 'head' | 'eye'): void {
    const before = m.map;
    if (channel === 'eye') {
      m.map = eyeTexture(this.resolveColor('@eyes'), this.headGrid?.eye.iris);
    } else if (this.headGrid) {
      // a face painted finer since (`refineFace`) is what this gives back, for as long as it is the same face
      const tex = faceTextures(this.headGrid, this.faceColors(), this.face, this.faceSize);
      m.map = tex.map;
      m.normalMap = tex.normalMap;
      m.normalScale.set(0.5, -0.5);
    }
    if (m.map !== before) m.needsUpdate = true;
  }

  private faceColors() {
    return { skin: this.resolveColor('@skin'), brows: this.resolveColor('@brows'), mouth: this.resolveColor('@mouth') };
  }

  /**
   * Side of the painted face texture, in pixels (default 1024). Painting a
   * fine face takes a moment, so an interactive editor can keep this low
   * while sliders move and call `refineFace` when they stop.
   */
  setFaceResolution(px: number): this {
    if (px !== this.faceSize && !this.game) {
      this.faceSize = px;
      const m = this.findMaterial('body_head');
      if (m) this.paintFace(m, 'head');
    }
    return this;
  }

  /**
   * Paint the face at `px` a little at a time (about `budget` ms per slice,
   * between frames) and swap it in when it is ready. Resolves false if the
   * character changed in the meantime, so the result was dropped.
   */
  refineFace(px = 1024, budget = 8): Promise<boolean> {
    const grid = this.headGrid;
    if (!grid || this.game) return Promise.resolve(false);
    const colors = this.faceColors();
    const job = faceTexturesSliced(grid, colors, this.face, px);
    const ticket = ++this.faceTicket;
    return new Promise((resolve) => {
      const tick = () => {
        if (ticket !== this.faceTicket || grid.key !== this.headGrid?.key || JSON.stringify(colors) !== JSON.stringify(this.faceColors())) return resolve(false);
        const tex = job.step(budget);
        if (!tex) return void setTimeout(tick, 0);
        const m = this.findMaterial('body_head');
        if (m && m.map !== tex.map) {
          m.map = tex.map;
          m.normalMap = tex.normalMap;
          m.needsUpdate = true;
        }
        resolve(true);
      };
      tick();
    });
  }

  private findMaterial(name: string): MeshStandardMaterial | null {
    return (this.meshes.get(name)?.material as MeshStandardMaterial | undefined) ?? null;
  }

  private refreshColors(): this {
    if (this.game) return this.rebuild();
    for (const key of this.meshes.keys()) this.recolor(key);
    return this;
  }

  /** Give the mesh `<owner>_<channel>` the colour the configuration has for it now. */
  private recolor(key: string): void {
    const m = this.findMaterial(key);
    if (!m) return;
    const cut = key.indexOf('_');
    const owner = key.slice(0, cut);
    const channel = key.slice(cut + 1);
    if (owner === 'body' && (channel === 'head' || channel === 'eye')) this.paintFace(m, channel);
    else if (owner === 'body') this.tint(m, this.bodyColor(channel as keyof typeof BODY_CHANNELS));
    else {
      const sel = this.parts[owner as SlotId]!;
      const def = getPart(owner as SlotId, sel.id)!;
      this.tint(m, this.resolveColor(sel.colors?.[channel] ?? def.channels[channel].color));
    }
  }

  private placeBones(): void {
    const { joints, K } = this.rig;
    for (const [name, parent] of BONE_DEFS) {
      const b = this.bones[name];
      const j = joints[name];
      if (parent) b.position.copy(j).sub(joints[parent]).multiplyScalar(K);
      else b.position.copy(j).multiplyScalar(K);
    }
  }

  /** The skinned meshes of one slot (or of the body), e.g. to add outlines or swap materials. */
  getMeshes(owner: SlotId | 'body'): SkinnedMesh[] {
    return [...this.meshes].filter(([k]) => k.startsWith(owner + '_')).map(([, m]) => m);
  }

  /**
   * The skeleton for a body. It follows the body sliders alone: a change of
   * clothes leaves it, and the clip playing, as they are. True if it changed.
   */
  private fit(body: BodyParams): boolean {
    const key = JSON.stringify(body);
    if (key === this.rigKey) return false;
    this.rigKey = key;
    this.rig = buildRig(body);
    this.rigVersion++;
    const { joints, K } = this.rig;
    this.placeBones(); // a running clip is re-baked for it (`rebake`) and takes over again
    for (const hand of ['L', 'R'] as const) {
      const grip = this.grips[hand];
      const at = gripFrame(this.rig, hand);
      grip.position.copy(at.position);
      grip.quaternion.copy(at.quaternion);
      grip.userData.closed = closedHand(this.rig, hand);
      this.held[hand]?.fingers?.refresh();
    }
    BONE_NAMES.forEach((n, i) => this.skeleton.boneInverses[i].makeTranslation(-joints[n].x * K, -joints[n].y * K, -joints[n].z * K));
    this.built.clear();
    return true;
  }

  /** Proportions changed: what plays (a clip, a gesture over it) is baked again for the new skeleton and goes on from where it was. */
  private rebake(): void {
    const over = this.layer?.current && this.over ? { ...this.over, time: this.layer.current.action.time } : null;
    if (!this.current && !over) return;
    const t = this.action ? this.action.time : 0;
    const base = this.current;
    this.layer?.stop(0);
    this.mixer.stopAllAction();
    for (const [key, clip] of this.clips) {
      if (!key.endsWith('#' + this.rigVersion)) {
        for (const half of halvesOf(clip)) this.mixer.uncacheClip(half);
        this.mixer.uncacheClip(clip);
        this.clips.delete(key);
      }
    }
    this.action = null;
    if (base) {
      const a = this.play(base.name, { ...base.opts, fade: 0 });
      a.time = Math.min(t, a.getClip().duration);
    }
    if (over) this.gesture(over.name, { ...over.opts, fade: 0 })!.time = over.time;
  }

  /** Have the worker build the current configuration; one build at a time, the newest configuration next. */
  private ask(): void {
    if (this.sent) {
      this.stale = true;
      return;
    }
    this.stale = false;
    const sent = (this.sent = { id: ++asked, body: this.body });
    // sent when the caller is done, so several changes made in a row are one build
    queueMicrotask(() => {
      if (this.sent !== sent) return;
      this.stale = false;
      sent.body = { ...this.body };
      this.worker!.postMessage({ flexoid: 'build', id: sent.id, config: this.toJSON(), game: this.game, face: this.faceSize });
    });
  }

  private onBuilt = (e: { data: any }): void => {
    const m = e.data;
    if (!this.sent || m?.flexoid !== 'built' || m.id !== this.sent.id) return;
    const { body } = this.sent;
    this.sent = null;
    if (m.data) {
      // skeleton, meshes and clip change together, so the character is whole at every frame
      const newRig = this.fit(body);
      this.show(m.data);
      if (newRig) this.rebake();
    }
    if (this.stale) return this.ask();
    const waiting = this.waiting.splice(0);
    if (m.data) for (const w of waiting) w.resolve(this);
    else {
      const error = new Error(`The build failed in the worker: ${m.error}`);
      for (const w of waiting) w.reject(error);
      if (!waiting.length) console.error(error);
    }
  };

  /** Put a game build in the scene in place of the one before. */
  private show(data: GameData): void {
    const built = gameMeshes(data);
    this.data = data;
    this.gameStats = built.stats;
    for (const [key, m] of [['game_opaque', built.opaque], ['game_glass', built.glass]] as const) {
      if (m) this.place(key, m.geometry, m.material);
      else this.drop(key);
    }
    this.live?.refresh();
  }

  private drop(key: string): void {
    const mesh = this.meshes.get(key);
    if (!mesh) return;
    this.object.remove(mesh);
    this.disposeMesh(mesh);
    this.meshes.delete(key);
  }

  /**
   * Regenerate the meshes from the current configuration. With a worker this
   * only asks for them: see `ready`.
   */
  rebuild(): this {
    if (this.worker) {
      // the first skeleton at once, so clips can be played while the first meshes are on their way
      if (!this.rigKey) this.fit(this.body);
      this.ask();
      return this;
    }
    const newRig = this.fit(this.body);
    const K = this.rig.K;

    const c = new Ctx(this.rig);
    c.detail = this.game ? gameSettings(this.game, this.detail).detail : this.detail;
    const pieces: GamePiece[] | null = this.game ? [] : null;
    const worn: [SlotId, PartDef, PartSelection][] = [];
    for (const slot of SLOTS) {
      const sel = this.parts[slot];
      const def = sel && getPart(slot, sel.id);
      if (sel && def) {
        worn.push([slot, def, sel]);
        c.worn[slot] = def;
      }
    }
    const hat = c.worn.hat?.hat;
    if (hat) {
      const mode = hat.hair ?? 'tuck';
      c.hideHair = mode === 'hide';
      c.hatLine = mode === 'tuck' ? (hat.line ?? this.rig.tubes.head.m('hatLine')) : null;
      c.hideEars = !!hat.hidesEars;
    }
    // a mask that covers the whole head (a balaclava) treats hair the way a hat does
    const hood = c.worn.mask?.hat;
    if (hood) {
      if (hood.hair === 'hide') {
        c.hideHair = true;
        c.hatLine = null;
      }
      c.hideEars ||= !!hood.hidesEars;
    }

    if (c.worn.cape?.tags?.includes('hood-up')) {
      c.hoodUp = true;
      if (!c.hideHair && c.hatLine === null) c.hatLine = this.rig.tubes.head.m('ears', -0.02);
    }

    const seen = new Set<string>();
    const covers: Cover[] = [];
    // A part is drawn again only when it changed or something it asked about the outfit did (`Ctx.reads`);
    // the game build is baked from every piece each time
    const keep = !pieces;
    if (!keep) this.built.clear();
    const stays = new Set<string>(['body']);
    // How a part lies over a bust goes by the top's tags and the part's slot. That is worked out here and noted
    // for a part only if it drew where it matters: the hat and the boots do not go by the top for it
    const bust = this.rig.bust;
    if (bust) bust.asked = () => c.reads.set('bust', bust.span);
    let last: SlotId | null = null;
    for (const [slot, def, sel] of worn) {
      if (slot === 'hair' && c.hideHair) continue;
      last = slot;
      const level = slot === 'hair' || slot === 'beard' ? 0 : Math.max(0, CONDITIONS.indexOf(sel.condition ?? this.condition));
      stays.add(slot);
      const sig = `${def.id} ${level} ${c.detail}`;
      if (bust) bust.span = c.quiet(() => bustSpan(c, slot));
      const kept = this.built.get(slot);
      if (kept && kept.def === def && kept.sig === sig && c.same(kept.reads)) {
        covers.push(...kept.covers);
        c.hung.push(...kept.skirts);
        for (const key of kept.keys) {
          seen.add(key);
          this.recolor(key);
        }
        continue;
      }
      c.reads = new Map();
      c.b = new MeshBuilder();
      c.build = ++this.builds;
      const hung = c.hung.length;
      c.begin(def, level);
      def.build(c);
      const redo = c.tears.layered;
      if (c.tears.conflict || redo) {
        // a skirt hangs from the hem that was torn: build again with that hem whole;
        // a shirt under a jacket has a hem of its own: build again with only the lowest one torn
        c.b = new MeshBuilder();
        c.hung.length = hung;
        c.begin(def, level, c.tears.conflict || !!redo?.keep, redo?.at ?? null);
        def.build(c);
      }
      c.tears.fray(c.b);
      c.tears.clip(c.b);
      const own = def.covers ? uncover(def.covers(c), c.tears.exposed()) : [];
      covers.push(...own);
      const keys = this.commit(slot, c.b, K, seen, (ch) => {
        const cd = def.channels[ch];
        if (!cd) throw new Error(`Part ${def.id} draws into unknown channel "${ch}"`);
        // skin and hair a part draws (a bare arm in a torn sleeve, a fur-less scalp) stay as they are
        return makeMaterial(`${slot}_${ch}`, cd.kind ?? 'cloth', this.resolveColor(sel.colors?.[ch] ?? cd.color), { opacity: cd.opacity ?? 1, wear: cd.color.startsWith('@') ? 0 : level });
      }, level, SLOTS.indexOf(slot) * 13 + 1, pieces, (ch) => def.channels[ch] === INK);
      if (keep) this.built.set(slot, { def, sig, reads: [...c.reads], covers: own, skirts: c.hung.slice(hung), keys });
    }
    for (const slot of this.built.keys()) if (!stays.has(slot)) this.built.delete(slot);
    // the body, less what the clothes cover; over a bust it is drawn as the last thing worn lies
    c.reads = new Map();
    if (bust) bust.span = last ? c.quiet(() => bustSpan(c, last!)) : 0;
    const bodySig = JSON.stringify([this.face, covers, c.detail, bust?.span]);
    const keptBody = this.built.get('body');
    if (keptBody && keptBody.sig === bodySig && c.same(keptBody.reads)) {
      for (const key of keptBody.keys) {
        seen.add(key);
        this.recolor(key);
      }
    } else {
      c.b = new MeshBuilder();
      c.begin(null, 0);
      this.headGrid = buildBody(c, this.face, covers);
      const keys = this.commit('body', c.b, K, seen, (ch) => {
        const cd = BODY_CHANNELS[ch as keyof typeof BODY_CHANNELS];
        if (ch === 'head' || ch === 'eye') {
          const m = makeMaterial(`body_${ch}`, cd.kind, '#ffffff', { textures: false });
          this.paintFace(m, ch);
          return m;
        }
        return makeMaterial(`body_${ch}`, cd.kind, this.bodyColor(ch as keyof typeof BODY_CHANNELS));
      }, 0, 0, pieces);
      if (keep) this.built.set('body', { def: null, sig: bodySig, reads: [...c.reads], covers: [], skirts: [], keys });
    }
    // from here on the torso's surface is that of what is worn on it
    if (bust) {
      bust.span = c.worn.top ? bustSpan(c, 'top') : 0;
      bust.asked = undefined;
    }
    if (pieces) {
      // the same painted pieces as ever, then hidden parts out, thinned, and welded into one mesh
      shadeOcclusion(pieces.map((p) => p.geometry), K);
      const set = gameSettings(this.game!, this.detail);
      // the moving face is laid on the pieces as on the meshes of a full build; the bake carries it to the vertices it leaves
      const head = pieces.find((p) => p.key === 'body_head');
      if (set.face && this.headGrid && head) {
        const of = (slot: string) => pieces.filter((p) => p.key.startsWith(slot + '_')).map((p) => new Mesh(p.geometry, p.material));
        shapeFace(this.headGrid, K, { head: new Mesh(head.geometry, head.material), beard: of('beard'), worn: [...of('hat'), ...of('mask')] });
      }
      const data = bakeGameData(pieces, K, set);
      for (const p of pieces) {
        p.geometry.dispose();
        p.material.dispose();
      }
      this.show(data);
    } else {
      for (const key of [...this.meshes.keys()]) if (!seen.has(key)) this.drop(key);
      // contact shadows between the pieces, over the shading each was painted with
      shadeFrom([...this.meshes.values()].map((m) => m.geometry), (g) => this.base.get(g), K);
      if (this.live) {
        this.layFace();
        this.live.refresh();
      }
    }
    if (newRig) this.rebake();
    return this;
  }

  /** One skinned mesh per material channel, named like its material: "hat_main", "body_skin". */
  private commit(owner: string, b: MeshBuilder, K: number, seen: Set<string>, material: (channel: string) => MeshStandardMaterial, wear = 0, seed = 0, pieces: GamePiece[] | null = null, ink?: (channel: string) => boolean): string[] {
    const keys: string[] = [];
    const mats = new Map<string, MeshStandardMaterial>();
    const mat = (channel: string) => {
      let m = mats.get(channel);
      if (!m) mats.set(channel, (m = material(channel)));
      return m;
    };
    for (const { channel, geometry, sink } of b.build(K, (ch) => mat(ch).userData.uvRepeat ?? 1, (ch) => mat(ch).userData.paint ?? 0)) {
      const key = `${owner}_${channel}`;
      seen.add(key);
      keys.push(key);
      if (wear && mat(channel).userData.wear) grime(geometry, K, wear, seed);
      if (pieces) pieces.push({ key, geometry, material: mat(channel), sink, ink: ink?.(channel) ?? false });
      else {
        // the painted shading is kept as it is; the mesh carries it with the shadows laid over, as bytes
        const col = geometry.getAttribute('color');
        if (col) {
          this.base.set(geometry, col.array as Float32Array);
          geometry.setAttribute('color', new BufferAttribute(new Uint8Array(col.array.length), 3, true));
        }
        this.place(key, geometry, mat(channel));
      }
    }
    return keys;
  }

  /** Put a geometry in the scene under a name, in place of the mesh that had it before. */
  private place(key: string, geometry: BufferGeometry, material: MeshStandardMaterial): void {
    let mesh = this.meshes.get(key);
    if (mesh) {
      this.disposeMesh(mesh);
      mesh.geometry = geometry;
      mesh.material = material;
      // the face shapes of a game build come with its geometry and go with it (three keeps the old lists otherwise)
      mesh.updateMorphTargets();
      if (!geometry.morphAttributes.position) mesh.morphTargetInfluences = mesh.morphTargetDictionary = undefined;
    } else {
      mesh = new SkinnedMesh(geometry, material);
      mesh.name = key;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      // skin and face are one surface: no ink line where they meet
      if (key === 'body_skin' || key === 'body_head') mesh.userData.ink = 'skin';
      // the face has its lines painted on
      if (key === 'body_head' || key === 'body_ear' || key === 'body_earIn') mesh.userData.inkValleys = false;
      mesh.bind(this.skeleton, new Matrix4());
      this.object.add(mesh);
      this.meshes.set(key, mesh);
    }
  }

  private disposeMesh(mesh: SkinnedMesh): void {
    mesh.geometry.dispose();
    const m = mesh.material as MeshStandardMaterial;
    // a game build's atlas is its own and goes with it; tiles and painted faces are shared between characters
    if (mesh.name.startsWith('game_')) for (const t of new Set([m.map, m.roughnessMap, m.emissiveMap])) t?.dispose();
    m.dispose();
  }

  /** Triangle and vertex totals of the current build; for a game build, also what it was made from. */
  stats(): { triangles: number; vertices: number; meshes: number; game?: GameBuild['stats'] } {
    let triangles = 0;
    let vertices = 0;
    for (const m of this.meshes.values()) {
      triangles += (m.geometry.index?.count ?? 0) / 3;
      vertices += m.geometry.getAttribute('position').count;
    }
    return { triangles, vertices, meshes: this.meshes.size, ...(this.gameStats ? { game: this.gameStats } : {}) };
  }

  dispose(): void {
    this.worker?.removeEventListener('message', this.onBuilt);
    this.sent = null;
    for (const w of this.waiting.splice(0)) w.resolve(this);
    this.mixer.stopAllAction();
    for (const mesh of this.meshes.values()) this.disposeMesh(mesh);
    this.meshes.clear();
    this.skeleton.dispose();
    this.object.clear();
  }
}
