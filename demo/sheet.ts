// Dev-only contact sheet: renders many characters / poses / angles into one image.
import * as THREE from 'three';
import { studio } from '../src/studio';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { BearingName, BoneName, CarryId, Cast, CLIP_INFO, ClipProp, cordsOf, HandledKind, Condition, exportGLB, ExportOptions, Expression, FaceName, FaceShape, Flexoid, FlexoidConfig, ClipName, GameOptions, Gestures, HandGrip, InkOptions, Hologram, HologramOptions, PaintHold, PaintHoldOptions, handPads, HandShape, type Hurt, type Patch, PRESETS, InkRenderer, Ragdoll, recolor, Cloth, Locomotion, Planter, PropId, SLEEVED , woundsOf, Workplace } from '../src';
import { flame, stage, StageName } from './stage';
import { forest } from './forest';
import { Load, loadOf, Borne, type BorneWay, Pointer, reachTo, Watcher, REVIVE, spotOf, Toucher, type BodySpotName, Aimer, blow, FirstPerson, makeProp, PROP_IDS, propPart, propSpots, PropPack, propPackData, styleScene } from '../src';
import { clutter, furniture, KINDS, PROPS, SETS } from './props';

/** The palm of a hand turned up and its fingers half open, wherever the clip has brought the arm. */
function palmUp(f: Flexoid, side: 'L' | 'R'): void {
  const word = side === 'L' ? 'Left' : 'Right', s = side === 'L' ? 1 : -1, hand = f.getBone(`${word}Hand` as BoneName), v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize();
  const turn = (along: THREE.Vector3, palm: THREE.Vector3) => { const c = along.clone().cross(palm).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(along, c.clone().cross(along).normalize(), c)); };
  // (at rest the arm goes out to the side, its palm down)
  const by = turn(v(s * 0.75, 0.5, 0.45), v(-s * 0.35, 1, -0.1)).multiply(turn(v(s, 0, 0), v(0, -1, 0)).invert());
  const mesh = f.object.getObjectsByProperty('isSkinnedMesh', true)[0] as THREE.SkinnedMesh, at = mesh.skeleton.bones.indexOf(hand as THREE.Bone), q = new THREE.Quaternion(), rest = new THREE.Quaternion();
  new THREE.Matrix4().copy(mesh.skeleton.boneInverses[at]).invert().decompose(new THREE.Vector3(), rest, new THREE.Vector3());
  hand.parent!.updateWorldMatrix(true, false), hand.parent!.getWorldQuaternion(q);
  hand.quaternion.copy(q.invert().multiply(by).multiply(rest));
  for (const finger of ['Thumb', 'Index', 'Middle', 'Ring', 'Little']) for (const joint of ['Proximal', 'Intermediate', 'Distal']) f.object.traverse((o) => { if (o.name === `${word}${finger}${joint}`) o.quaternion.slerp(new THREE.Quaternion(), 0.72); });
}

const packs = new Map<number, PropPack>();
const packOf = (lod: 1 | 2 | 3) => packs.get(lod) ?? packs.set(lod, new PropPack(propPackData([...PROP_IDS], { lod }))).get(lod)!;

interface Cell {
  config?: FlexoidConfig | string;
  /** Seed of another colourway of the same outfit. */
  recolor?: number;
  /** Colours for the parts worn in these slots, over what the config (or its colourway) gives them: `{ top: { main: '#7a2f2f' } }`. */
  dye?: Record<string, Record<string, string>>;
  /** Overrides the config's condition. */
  condition?: Condition;
  anim?: ClipName;
  time?: number;
  yaw?: number;
  pitch?: number;
  dist?: number;
  y?: number;
  label?: string;
  /** The style it is shown in (`FlexoidConfig.style`), whatever the config says. */
  style?: FlexoidConfig['style'];
  wire?: boolean;
  /** Test props in the hands (see props.ts). */
  /** On a `stage`: a flame over this hand, whose palm is turned up under it, and its light. */
  flame?: 'L' | 'R';
  hold?: { L?: string; R?: string; fingers?: boolean | 'pinch' };
  /** A plain thing of a handled kind (`KINDS` in props.ts, `handledAs`) stood before the figure, taken by a hand through a cast, and looked at `after` seconds on (3). */
  takes?: { kind: HandledKind; hand?: 'L' | 'R'; after?: number; at?: [number, number, number] };
  /** The figure in a cast, standing (sitting, lying) in the cell's clip with `over` laid on it, watches a point of the scene, and is looked at `after` seconds on (2): `trunk` as `Performer.watch` takes it. */
  watches?: { at: [number, number, number]; trunk?: number; after?: number };
  /** The things the cell's clip was drawn with, as the library makes them for this body (`Flexoid.propsFor`), in the hands that have them; a list names props to have instead where the clip takes them (`prefer`). */
  props?: boolean | PropId[];
  /** With `props`: they are taken out of a pack of props baked at this level (`PropPack`; one pack a level for the whole sheet, of every prop the library has). */
  pack?: 1 | 2 | 3;
  /** With `props`: a thing that would stand in the world (a pot on its stove, `ClipProp.stands`) is put in the hand that is on it instead. */
  inHand?: boolean;
  /** The outfit's own kept things: `out` makes them objects left on their carry points, `take` puts one in a hand before the clip plays (`{ "R": "hipL" }`). */
  out?: CarryId[];
  take?: { L?: CarryId; R?: CarryId };
  /** Test props put where the clip will find them, before it plays: `kept` on carry points (`{ "pocketR": "phone" }`), `has` in the hands with the fingers left to the clip (a small thing, `userData.pinch`, between two of them). */
  kept?: Partial<Record<CarryId, string>>;
  has?: { L?: string; R?: string };
  /** Things of the library put in the hands as `Flexoid.hold` takes them when nothing is said (the fist closed on a handle, a pinch, or the hand left to the clip), whatever clip plays: to look at a grip. */
  holds?: { L?: PropId; R?: PropId };
  /** With `holds`: the fist closed on it whatever the thing says of itself (a cup, which a clip has in fingers of its own). */
  fist?: boolean;
  /** Show it the way a game gets it: exported to GLB, loaded back with three's GLTFLoader, and played with a plain mixer; an object passes `ExportOptions`. */
  glb?: boolean | ExportOptions;
  /** A gesture laid over the clip (its arms and head), and how far into it. */
  over?: ClipName;
  overTime?: number;
  /** With a clip that sits: the chair, the wheel, the mount it sits on, built from its contacts. */
  seat?: boolean;
  /** The clip the other way round, left for right (a left-hander's). */
  mirror?: boolean;
  /** What a work clip is done at, from `SETS` in props.ts: 'stove', 'board', 'table', 'desk'. */
  set?: string;
  /** What the character is told its work clip is done at (`Flexoid.workAt`): `{ "height": 0.4 }` is a hearth under the pot of `Stir`. The `set` is drawn there. */
  work?: Workplace;
  /** A second figure facing this one from `apart` metres ahead, as `RESPONSES` stands the two: in its own clip at the cell's `time` (or its own), with the clip's things, told `work` if its clip is done at a place. */
  with?: { config?: FlexoidConfig | string; anim: ClipName; apart: number; yaw?: number; time?: number; work?: Workplace };
  /** A thing that several carry (`Load`), the cell's own one not among them: who has which handle, where they stand and what they play; `lies`: who lies on it; `second` of `beside.borne` two stands `ahead` too. */
  load?: { prop: 'stretcher' | 'bucket'; lies?: FlexoidConfig; bearers: { config?: FlexoidConfig; anim: ClipName; over?: ClipName; mirror?: boolean; time?: number; at: [left: number, up: number, ahead: number, yaw: number]; has: [handle: number, hand: 'L' | 'R', how?: 'hand' | 'shoulder'][] }[] };
  /** The other of a clip for two, where the cell's clip says that one stands (`ClipInfo.with`), in its own clip at the cell's `time`, with that clip's things; `touch`: the hands of each on the body of the other (`Toucher`). `at`: it stands there instead (to the left, ahead, turned to the left), `time`: so far into its clip; `lay`: hands laid on a spot, the first one's or (`by: 'them'`) the other's; `borne`: carried by the first one, that way (`Borne`). */
  beside?: { config?: FlexoidConfig | string; anim: ClipName; touch?: boolean; at?: [left: number, ahead: number, yaw: number]; high?: number; time?: number; borne?: BorneWay; second?: { config?: FlexoidConfig; ahead: number }; lay?: { by?: 'them'; hand: 'L' | 'R'; on: BodySpotName; side?: 'L' | 'R'; weight?: number; meet?: number }[] };
  /**
   * The moving face, held still: `mouth` and `eyes` 0..1, an expression by name (`as`, and how much of it), where the
   * eyes look (`look`, each -1..1: to the character's left, up), single shapes by hand (`shapes`), the face the
   * cell's clip asks for at the cell's time (`act`), a line and how many seconds into it (`say`), or
   * faces that come in their own time, so far into it (`wear`).
   */
  face?: { mouth?: number; eyes?: number; as?: FaceName; amount?: number; side?: 'L' | 'R'; look?: [number, number]; shapes?: Partial<Record<FaceShape, number>>; mood?: FaceName; act?: boolean | number; say?: [string, number]; wear?: [{ face: FaceName; amount?: number }[], over: number, at: number] };
  /**
   * An expression with the body language that goes with it (`BODY_LANGUAGE`), settled: `express: 'ashamed'`. Or a
   * bearing alone (`bearing: 'slump'`). `side` as the face's.
   */
  express?: FaceName;
  bearing?: BearingName;
  /** With `head`: `yaw` and `pitch` are counted from where the head faces, not from the figure's front. */
  faceOn?: boolean;
  /** Aim at the face wherever the pose has put the head, from this many head heights away, instead of `y` and `dist`. */
  head?: number;
  /** With `head`: how far up the head it aims, in head heights over its bone (0.36: the bridge of the nose; 0.12 is the mouth). */
  headAt?: number;
  /** Seen from between the figure's own eyes, as `FirstPerson` has it (with `game: { only: 'arms' }`): `yaw` and `pitch` are where they look (degrees to its left, down), `fov` the upright angle of view. */
  eyes?: boolean;
  /** The gun in its hands put on a line (`Aimer`), over whatever plays: degrees to its left, up, and leant over. */
  aim?: { yaw?: number; pitch?: number; lean?: number };
  /** What the clip sends off or strikes with put on a line (`Pointer`), the head turned to a place (`Watcher`), degrees to its left and up; and a hand to a point in the figure's space. */
  point?: [yaw: number, pitch: number];
  watch?: [yaw: number, pitch: number, chest?: number];
  /** The `watch` as a look that takes its time (`Watcher.turn`), so many seconds, seen so far into it. */
  turns?: [over: number, at: number];
  reach?: Partial<Record<'L' | 'R', [number, number, number]>>;
  /** With `eyes`: the gun in its hands, worked as the clip works it (`FirstPerson`), seen by the camera that carries the view. `yaw` and `pitch` then say nothing. `thing`: what the clip handles beside it. */
  gun?: PropId;
  handles?: PropId;
  /** A thing of the library's by itself, no figure: its moving parts `at` so much of their way (0..1), `yaw` 0 from its front (+Z), `dist` in its own lengths (1.6). `through`: from its `eye` spot along its sight line instead. */
  lone?: { id: PropId; at?: Record<string, number>; pack?: 1 | 2 | 3 | 'near'; whole?: boolean; through?: boolean };
  /** The wind in the cloth of every thing there is, `t` seconds on (`blow`). */
  wind?: { speed: number; heading?: number; t?: number };
  /** Aim at a hand wherever the pose has put it, from this many hand lengths away (`handDist`, default 4), instead of `y` and `dist`; `yaw` and `pitch` are the figure's. */
  hand?: 'L' | 'R';
  /** Aims at the middle of the library's thing in that hand (`props`), from the side it faces (its +Z) wherever the clip has turned it, `handDist` hand lengths away; `yaw` and `pitch` turn from there. With `"hide": "^body|^hair"` and the like for what is in the way. */
  thing?: 'L' | 'R';
  handDist?: number;
  /** Both hands shaped so, over whatever the clip does with the fingers (`HandShape` in `src/handling.ts`: `curl`, `thumb`, `oppose`, `flat`, `span`). */
  fingers?: HandShape;
  /** What a game puts round its people (props.ts), to see what the ink pass makes of it; 'marked' is the same with the wall marked `noInk`. */
  clutter?: boolean | 'marked';
  /** Hold the paint against the light (PaintHold), to see what it does under a hard sun; the sheet's own `paint` is for every cell that does not say. */
  paint?: boolean | PaintHoldOptions;
  /** Shown as a hologram (Hologram): `true` or its options, at 0 seconds unless they say when. */
  hologram?: boolean | HologramOptions;
  /** Wounds and bandages on it (`Flexoid.patch`): the patches, or how hurt it is and whether it bleeds. */
  patches?: Patch[] | { how: Hurt; bleeds?: boolean; seed?: number };
  /** The game-ready build (one mesh, one texture) instead of the full one; an object passes `GameOptions`, a list of them gives it levels. */
  game?: boolean | GameOptions | GameOptions[];
  /** Of a `game` given as a list: the level changed to once the clip, the face and the hands are set, as a game changes it by distance (a list: one after the other). */
  level?: number | number[];
  /** Have the game build made in a worker, as a page that must not stall would. */
  worker?: boolean;
  /** Everything in one grey, lit from the upper left of the view: the sculpt without its paint. `'parts'`: each mesh in a tint of its own, to see which of two surfaces it is that shows. `'flat'`: every triangle with its own shade, to see the mesh. `'soft'`: more light from all round. `'lamp'`: lit from where the camera stands, so that every form darkens as it turns away, the way modelling programs show a sculpt. */
  clay?: boolean | 'parts' | 'flat' | 'soft' | 'lamp';
  /** The camera's angle of view, degrees (30): a small one from as much further off shows a head without the big nose of a close lens. */
  fov?: number;
  /** The camera turned about its own line of sight, degrees: a head held to one side, as a reference picture has it. */
  roll?: number;
  /** Overrides the config's detail. */
  detail?: number;
  /** Gone limp at `time` of the clip and shown `after` seconds on: `blow` is the bone struck, the way and the speed (m/s), `velocity` the whole body's. */
  doll?: { after: number; blow?: [BoneName, number, number, number, number]; velocity?: [number, number, number]; up?: number };
  /**
   * Cape and hem as cloth (`Cloth`) instead of as baked: the clip is run up to `time` over `over` seconds (2) with the
   * cloth going along, as if the body went at the clip's speed (`going: false` for on the spot), in a `wind` (m/s in the
   * scene), the figure turning `turn` degrees a second about itself meanwhile.
   */
  cloth?: boolean | { over?: number; going?: boolean; wind?: [number, number, number]; turn?: number };
  /**
   * Led as a `Performer` is by a game whose server says where everybody is: given its place `hz` times a second (10)
   * along a straight way at `speed` m/s (1.3; `heading` degrees off +z), facing `face` degrees if given (else the way
   * it goes), the way ending dead after `stop` seconds if given; shown `after` seconds on, back in the middle of the cell.
   */
  led?: { after: number; speed?: number; hz?: number; heading?: number; face?: number; stop?: number };
  /**
   * The figure getting about as a game moves it, feet planted (`Locomotion`, `Planter`): at `speed` m/s (0 stands),
   * turning `turn` degrees a second, shown after `time` seconds; the turn stops after `until` seconds if given. It
   * is shown where the sheet stands it, turned as it has turned. `from`: the speed it is at the start, changing to
   * `speed` from `at` seconds on (0); `jump`: a jump asked for at so many seconds, that high (metres; 0: its gait's own); `top` as `LocomotionOptions`;
   * `heading`: the way it goes, degrees to the left of the way it faces, or each with the second it is asked for; `free`: with no `Planter`.
   */
  walk?: { speed?: number; turn?: number; time: number; until?: number; from?: number; at?: number; jump?: [at: number, height: number]; top?: 'leaps' | 'sprint'; heading?: number | [at: number, heading: number][]; free?: boolean; slope?: [up: number, aside: number]; steps?: [rise: number, run: number] };
}
interface Spec {
  cols: number;
  w: number;
  h: number;
  cells: Cell[];
  bg?: string;
  /** A game's light in place of the page's own: 'aces' for ACES Filmic tone mapping (otherwise Neutral) and its exposure, the lamp's strength and place, the room's strength. */
  tone?: 'aces';
  exposure?: number;
  key?: number;
  keyPos?: [number, number, number];
  env?: number;
  /** Lit and shot as a photographer's portrait: the studio round it (`studio`), everything drawn four times as fine and brought down. */
  photo?: boolean;
  /** Every cell lit and inked as its own style asks (`styleScene`), as the page does. */
  styled?: boolean;
  /** With `styled`: a place to stand in instead of the plain floor (`forest.ts`; `stage.ts`, for the faceted look). */
  stage?: 'forest' | StageName;
  /** The outline pass's options, or false for none. */
  ink?: InkOptions | false;
  /** Hold the paint in every cell that does not say otherwise. */
  paint?: boolean | PaintHoldOptions;
}

const spec: Spec = (window as any).__SPEC ?? JSON.parse(decodeURIComponent(location.hash.slice(1)));
const rows = Math.ceil(spec.cells.length / spec.cols);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(spec.photo ? 2 : 1);
renderer.setSize(spec.cols * spec.w, rows * spec.h);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = spec.photo ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
renderer.toneMapping = spec.tone === 'aces' ? THREE.ACESFilmicToneMapping : THREE.NeutralToneMapping;
renderer.toneMappingExposure = spec.exposure ?? 1;
document.body.appendChild(renderer.domElement);
const pmrem = new THREE.PMREMGenerator(renderer);
const env = spec.photo ? studio(renderer) : pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const ink = new InkRenderer(renderer, spec.ink || {});
ink.enabled = spec.ink !== false;
ink.setSize(spec.w, spec.h);
renderer.setScissorTest(true);
let builder: Worker | undefined;
for (const [i, cell] of spec.cells.entries()) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(spec.bg ?? '#aab3bd');
  scene.environment = env;
  scene.environmentIntensity = spec.env ?? 1.05;
  const key = new THREE.DirectionalLight(0xffffff, spec.key ?? 1.15);
  key.position.set(...(spec.keyPos ?? [3.5, 4.2, 2.5]));
  key.castShadow = true;
  // (the page's own shadows, or a sheet shows a face another light fell on)
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -2.2, right: 2.2, top: 3.2, bottom: -1, near: 0.5, far: 12 });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.01;
  // (a large lamp: soft edges, and no shadow that begins a finger's breadth from what throws it)
  if (spec.photo) Object.assign(key.shadow, { radius: 7, normalBias: 0.0022, bias: -0.0006 });
  scene.add(key);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(3, 48), new THREE.MeshStandardMaterial({ color: '#8f99a3', roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  ground.userData.noInk = true;
  scene.add(ground);
  if (typeof cell.config === 'string' && !PRESETS[cell.config]) throw new Error(`no such preset: ${cell.config}`);
  let cfg: FlexoidConfig = typeof cell.config === 'string' ? PRESETS[cell.config] : (cell.config ?? {});
  if (cell.recolor !== undefined) cfg = recolor(cfg, cell.recolor);
  if (cell.dye) {
    const parts: Record<string, unknown> = { ...cfg.parts };
    for (const [slot, colors] of Object.entries(cell.dye)) {
      const part = parts[slot] as string | { id: string; colors?: Record<string, string> } | undefined;
      if (part) parts[slot] = typeof part === 'string' ? { id: part, colors } : { ...part, colors: { ...part.colors, ...colors } };
    }
    cfg = { ...cfg, parts: parts as FlexoidConfig['parts'] };
  }
  if (cell.style !== undefined) cfg = { ...cfg, style: cell.style };
  if (cell.condition) cfg = { ...cfg, condition: cell.condition };
  if (cell.detail !== undefined) cfg = { ...cfg, detail: cell.detail };
  const things: { L?: THREE.Object3D; R?: THREE.Object3D } = {};
  const f = new Flexoid(cfg, cell.game ? { game: cell.game, worker: cell.worker ? (builder ??= new Worker(new URL('../src/worker.ts', import.meta.url), { type: 'module' })) : undefined } : {});
  await f.ready;
  (window as any).__f = f;
  if (cell.work && cell.anim) f.workAt(cell.anim, cell.work);
  if (cell.patches) for (const p of f.patch(Array.isArray(cell.patches) ? cell.patches : woundsOf(cell.patches.how, cell.patches))) console.warn('found nothing to lie on:', JSON.stringify(p));
  if (cell.glb) {
    const gltf = await new GLTFLoader().parseAsync(await exportGLB(f, { ...(cell.glb === true ? {} : cell.glb), animations: cell.anim ? (cell.over ? [cell.anim, cell.over] : [cell.anim]) : 'none', face: !!cell.face }), '');
    gltf.scene.traverse((o: any) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    scene.add(gltf.scene);
    (window as any).__gltf = gltf;
    const mixer = new THREE.AnimationMixer(gltf.scene);
    if (cell.anim) mixer.clipAction(gltf.animations[0]).play();
    mixer.update(cell.time ?? 0);
    if (cell.anim && cell.over) {
      new Gestures(mixer).play(gltf.animations[1], { fade: 0 }).time = cell.overTime ?? 0;
      mixer.update(0);
    }
    for (const hand of ['L', 'R'] as const) {
      const prop = cell.hold?.[hand] ?? '';
      if (!PROPS[prop]) continue;
      gltf.scene.getObjectByName(hand === 'L' ? 'LeftGrip' : 'RightGrip')!.add(PROPS[prop]());
      if (cell.hold?.fingers !== false) new HandGrip(gltf.scene, hand, cell.hold?.fingers === 'pinch' ? 'pinch' : 'closed').apply();
    }
  } else {
    scene.add(f.object);
    for (const id of cell.out ?? []) f.thing(id);
    for (const hand of ['L', 'R'] as const) {
      const thing = cell.take?.[hand] && f.thing(cell.take[hand]!);
      // as a clip's own take has it: a handle in the closed fist, a slate on the hand as the clip shapes it
      if (thing) f.hold(thing, hand, { fingers: !SLEEVED.includes(thing.name) });
      // a thing of the library's, taken as `hold` takes it when nothing is said
      const lib = cell.holds?.[hand];
      if (lib) f.hold(f.prop(lib), hand, cell.fist ? { fingers: true } : {});
      const has = PROPS[cell.has?.[hand] ?? '']?.();
      if (has) f.hold(has, hand, { fingers: has.userData.pinch ? 'pinch' : false });
    }
    for (const [id, prop] of Object.entries(cell.kept ?? {})) if (PROPS[prop] && f.carry[id as CarryId]) f.stow(PROPS[prop](), id as CarryId);
    const cloth = cell.cloth ? new Cloth(f) : null, how = typeof cell.cloth === 'object' ? cell.cloth : {};
    if (cloth && how.wind) cloth.wind.set(...how.wind);
    if (cell.anim && cloth) {
      const info = CLIP_INFO[cell.anim], time = cell.time ?? 0, over = how.over ?? 2, n = Math.round(over * 60), dur = f.getClip(cell.anim).duration;
      f.play(cell.anim, { fade: 0, mirror: cell.mirror });
      // a loop comes round to the moment; a one-shot waits in its first frame and then plays up to it
      const from = info.loop ? (((time - over) % dur) + dur) % dur : 0, wait = info.loop ? 0 : Math.max(0, n - Math.round(time * 60));
      f.update(from);
      for (let i = 0; i < n; i++) {
        if (how.turn) f.object.rotation.y += (how.turn * Math.PI) / 180 / 60;
        const yaw = f.object.rotation.y, sp = how.going === false ? 0 : info.speed ?? 0, head = ((info.heading ?? 0) * Math.PI) / 180;
        cloth.going.set(Math.sin(yaw + head) * sp, 0, Math.cos(yaw + head) * sp);
        f.update(i < wait ? 0 : info.loop ? 1 / 60 : Math.min(1 / 60, Math.max(0, time - (i - wait) / 60)));
        cloth.update(1 / 60);
      }
    } else if (cell.anim) {
      f.play(cell.anim, { fade: 0, mirror: cell.mirror });
      f.update(cell.time ?? 0);
      if (cell.over) {
        f.gesture(cell.over, { fade: 0, mirror: cell.mirror })!.time = cell.overTime ?? 0;
        f.update(0);
      }
    }
    if (cell.walk) {
      const w = cell.walk, go = new Locomotion(f, { top: w.top }), slope = (w.slope ?? [0, 0]).map((a) => Math.tan((a * Math.PI) / 180)), land = (x: number, z: number) => (w.steps ? Math.floor(z / w.steps[1]) * w.steps[0] : z * slope[0] + x * slope[1]), line = (x: number, z: number) => (w.steps ? (z / w.steps[1] - 0.5) * w.steps[0] : land(x, z)), feet = new Planter(f, { ground: land });
      if (w.steps) go.stride = (2 * w.steps[1] * ((w.speed ?? 0) > 2 ? 2 : 1)) / (go.speedOf((w.speed ?? 0) > 2 ? 'Run' : 'Walk') * CLIP_INFO[(w.speed ?? 0) > 2 ? 'Run' : 'Walk'].duration);
      for (let t = 0, asked = false; t < w.time; t += 1 / 60) {
        if (w.jump && !asked && t >= w.jump[0]) (asked = true), go.jump(w.jump[1] || undefined);
        if (w.heading !== undefined) go.heading = typeof w.heading === 'number' ? w.heading : w.heading.filter(([at]) => t >= at).at(-1)![1];
        const speed = go.update(1 / 60, w.from !== undefined && t < (w.at ?? 0) ? w.from : (w.speed ?? 0));
        f.object.position.y = go.rise + line(f.object.position.x, f.object.position.z);
        if (t < (w.until ?? Infinity)) f.object.rotation.y += ((w.turn ?? 0) * Math.PI) / 180 / 60;
        f.object.position.x += (Math.sin(f.object.rotation.y + (go.way * Math.PI) / 180) * speed) / 60;
        f.object.position.z += (Math.cos(f.object.rotation.y + (go.way * Math.PI) / 180) * speed) / 60;
        f.update(1 / 60);
        feet.on = !go.airborne;
        if (!w.free) feet.update(1 / 60);
      }
      if (w.steps) {
        const [rise, run] = w.steps, z = f.object.position.z, y = f.object.position.y - go.rise, i0 = Math.floor(z / run);
        for (let i = i0 - 5; i <= i0 + 5; i++) {
          const box = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.6, run), new THREE.MeshStandardMaterial({ color: '#8f99a3', roughness: 1 }));
          box.position.set(0, i * rise - y - 0.3, (i + 0.5) * run - z);
          box.receiveShadow = true;
          ground.visible = false;
          scene.add(box);
        }
      }
      f.object.position.set(0, go.rise, 0);
      ground.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(-slope[1], 1, -slope[0]).normalize());
    }
    if (cell.doll) {
      const doll = new Ragdoll(f), { blow, velocity, after, up } = cell.doll;
      doll.start({ velocity: velocity && new THREE.Vector3(...velocity), blow: blow && { bone: blow[0], dir: new THREE.Vector3(blow[1], blow[2], blow[3]), speed: blow[4] } });
      for (let t = 0; t < after; t += 1 / 60) (doll.update(1 / 60), cloth?.update(1 / 60));
      // and getting up again: `up` seconds into the clip `lies()` names, the first 0.35 s of it faded out of the doll
      if (up !== undefined) {
        const lies = doll.lies();
        f.object.position.copy(lies.at);
        f.object.rotation.set(0, lies.yaw, 0);
        f.play(lies.clip, { fade: 0 });
        doll.release(0.35);
        for (let t = 0; t <= up; t += 1 / 60) (f.update(t ? 1 / 60 : 0), doll.update(t ? 1 / 60 : 0), cloth?.update(t ? 1 / 60 : 0));
      }
    }
    if (cell.led) {
      const { after, speed = 1.3, hz = 10, heading = 0, face, stop = Infinity } = cell.led, cast = new Cast(), p = cast.add(f), every = Math.round(60 / hz), a = (heading * Math.PI) / 180;
      for (let i = 0; i < Math.round(after * 60); i++) {
        const far = speed * Math.min(i / 60, stop);
        if (i % every === 0) p.lead(Math.sin(a) * far, Math.cos(a) * far, face === undefined ? null : (face * Math.PI) / 180);
        cast.update(1 / 60);
      }
      f.object.position.set(0, 0, 0);
    }
    if (cell.takes) {
      // a thing of the game's own, of a handled kind, taken from where it stands before the figure and had for a while
      const { kind, hand = 'R', after = 3, at = [hand === 'R' ? -0.18 : 0.18, 0.95, 0.42] } = cell.takes, cast = new Cast(), p = cast.add(f), thing = KINDS[kind]();
      thing.position.set(at[0], at[1], at[2]);
      scene.add(thing);
      p.take(hand, thing);
      for (let i = 0; i < Math.round(after * 60); i++) cast.update(1 / 60);
    }
    if (cell.watches && cell.anim) {
      const { at, trunk, after = 2 } = cell.watches, cast = new Cast(), p = cast.add(f);
      p.stand(cell.anim, 0);
      if (cell.over) p.gesture(cell.over, { fade: 0 });
      p.watch(new THREE.Vector3(at[0], at[1], at[2]), { trunk });
      for (let i = 0; i < Math.round(after * 60); i++) cast.update(1 / 60);
    }
    for (const hand of ['L', 'R'] as const) {
      const prop = cell.hold?.[hand] ?? '';
      if (PROPS[prop]) f.hold(PROPS[prop](), hand, { fingers: cell.hold?.fingers });
    }
    // the things of the clip, and of a gesture laid over it
    const roped: { p: ClipProp; over: boolean }[] = [];
    if (cell.props) for (const name of new Set([cell.anim, cell.over])) if (name) for (const p of f.propsFor(name, { ...(cell.mirror === undefined ? {} : { mirror: cell.mirror }), ...(Array.isArray(cell.props) ? { prefer: cell.props } : {}), ...(cell.pack ? { pack: packOf(cell.pack) } : {}) })) p.world || (things[p.hand] = p.object), cell.inHand && !p.borne && !p.world ? f.hold(p.object, p.hand, p.hold) : (roped.push(...(cordsOf(p.object).length ? [{ p, over: name === cell.over && name !== cell.anim }] : [])), f.propAt(p, name === cell.over ? cell.overTime ?? 0 : cell.time ?? 0));
    // (a rope goes by what was before: with one in hand the clip is played up to the moment, a loop from a while before it)
    if (roped.length && cell.anim && !cell.cloth && !cell.walk) {
      const info = CLIP_INFO[cell.anim], T = f.getClip(cell.anim).duration, time = cell.time ?? 0, from = info.loop ? time - 2 : 0, n = Math.max(1, Math.round((time - from) * 60));
      f.play(cell.anim, { fade: 0, mirror: cell.mirror });
      f.update(((from % T) + T) % T);
      const over = cell.over ? f.gesture(cell.over, { fade: 0, mirror: cell.mirror }) : null;
      for (let i = 0; i <= n; i++) {
        const t = from + ((time - from) * i) / n, o = over ? (((cell.overTime ?? 0) - (time - t)) % over.getClip().duration + over.getClip().duration) % over.getClip().duration : 0;
        if (over) (over.time = o), (over.timeScale = 0);
        for (const r of roped) f.propAt(r.p, r.over ? o : ((t % T) + T) % T);
        f.update(i ? (time - from) / n : 0);
      }
    }
  }
  if (cell.seat && cell.anim && CLIP_INFO[cell.anim].seat) {
    // from the file's own numbers when it is shown as a game gets it
    const contacts = cell.glb ? (window as any).__gltf.animations[0].userData.contacts : f.contacts(cell.anim)!;
    scene.add(furniture(CLIP_INFO[cell.anim].seat!, contacts));
  }
  if (cell.set && SETS[cell.set]) {
    const set = SETS[cell.set](cell.work);
    if (cell.set === 'desk') set.scale.setScalar(f.rig.K); // a desk is as big as its seat, and that as who sits on it; the rest have their own size
    if (cell.set === 'desk' && cell.work?.height) set.position.y = (f.contacts(cell.anim!)?.desk?.[1] ?? 0.74 * f.rig.K) - 0.74 * f.rig.K;
    scene.add(set);
  }
  if (cell.beside) {
    const o = new Flexoid(typeof cell.beside.config === 'string' ? PRESETS[cell.beside.config] : (cell.beside.config ?? {}), cell.game ? { game: cell.game } : {});
    const [left, ahead, yaw] = cell.beside.at ?? [], by = cell.beside.at ? { left: left!, ahead: ahead!, yaw: yaw! } : (CLIP_INFO[cell.anim ?? 'Idle'].with?.find((w) => w.clip === cell.beside!.anim) ?? REVIVE);
    o.object.position.set(by.left, cell.beside.high ?? 0, by.ahead);
    o.object.rotation.y = (by.yaw * Math.PI) / 180;
    o.play(cell.beside.anim, { fade: 0 });
    o.update(cell.beside.time ?? cell.time ?? 0);
    if (cell.beside.borne) {
      const s = cell.beside.second && new Flexoid(cell.beside.second.config ?? {});
      if (s) s.object.position.z = cell.beside.second!.ahead, s.play('Idle', { fade: 0 }), s.gesture('BearLegs', { fade: 0 }), s.update(1), scene.add(s.object);
      new Borne(o).on(f, cell.beside.borne, 1, s ?? null).update();
    }
    if (cell.beside.touch) new Toucher(f, o).update(), new Toucher(o, f).update();
    if (cell.beside.lay) {
      const mine = new Toucher(f, o), theirs = new Toucher(o, f);
      for (const l of cell.beside.lay) (l.by ? theirs : mine).hold(l.hand, spotOf(l.on, l.side ?? 'L', (l.by ? f : o).rig), l.weight ?? 1, undefined, l.meet);
      mine.update(), theirs.update();
    }
    for (const p of o.propsFor(cell.beside.anim)) o.propAt(p, cell.time ?? 0);
    scene.add(o.object);
  }
  if (cell.load) {
    f.object.visible = false;
    const load = new Load(loadOf(cell.load.prop));
    for (const b of cell.load.bearers) {
      const o = new Flexoid(b.config ?? {});
      o.object.position.set(b.at[0], b.at[1], b.at[2]), (o.object.rotation.y = (b.at[3] * Math.PI) / 180);
      o.play(b.anim, { fade: 0, mirror: b.mirror });
      if (b.over) o.gesture(b.over, { fade: 0, mirror: b.mirror });
      o.update(b.time ?? 0), scene.add(o.object);
      for (const [i, hand, how] of b.has) load.by(i, o, hand, how);
    }
    const thing = makeProp(cell.load.prop);
    thing.matrixAutoUpdate = false, thing.matrix.copy(load.update()), scene.add(thing);
    if (cell.load.lies) {
      const o = new Flexoid(cell.load.lies), [x, y, z] = propSpots(cell.load.prop)!.lies ?? [0, 0, 0];
      // (as it lies in `Lie`: its back on the ground, its head behind)
      o.play('Lie', { fade: 0 }), o.update(0.5);
      o.object.matrixAutoUpdate = false, o.object.matrix.copy(thing.matrix).multiply(new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0)).setPosition(x, y, z)), scene.add(o.object);
    }
  }
  if (cell.with) {
    const o = new Flexoid(typeof cell.with.config === 'string' ? PRESETS[cell.with.config] : (cell.with.config ?? {}));
    await o.ready;
    if (cell.with.work) o.workAt(cell.with.anim, cell.with.work);
    o.object.position.z = cell.with.apart;
    o.object.rotation.y = ((cell.with.yaw ?? 180) * Math.PI) / 180;
    o.play(cell.with.anim, { fade: 0 });
    o.update(cell.with.time ?? cell.time ?? 0);
    for (const p of o.propsFor(cell.with.anim)) o.propAt(p, cell.with.time ?? cell.time ?? 0);
    scene.add(o.object);
  }
  if (cell.clutter) {
    const things = clutter();
    if (cell.clutter === 'marked') things.getObjectByName('wall')!.userData.noInk = true;
    scene.add(things);
  }
  if (cell.express || cell.bearing) {
    const face = f.expression;
    face.blinking = face.wandering = false;
    face.side = cell.face?.side ?? 'L';
    if (cell.express) f.express(cell.express, { body: true });
    f.bearing.as = cell.bearing ?? null;
    face.settle();
    f.bearing.settle(face);
    f.object.updateMatrixWorld(true);
  }
  if (cell.face) {
    // a game build is baked again for its face: before the paint is held, and a worker's build waited for
    const face = cell.glb ? new Expression((window as any).__gltf.scene) : f.expression;
    await f.ready;
    face.blinking = face.wandering = false;
    face.mouth = cell.face.mouth ?? 0;
    face.eyes = cell.face.eyes ?? 0;
    face.face = cell.face.as ?? cell.express ?? null;
    face.amount = cell.face.amount ?? 1;
    face.side = cell.face.side ?? 'L';
    face.mood = cell.face.mood ?? 'neutral';
    if (cell.face.look) [face.look.x, face.look.y] = cell.face.look;
    Object.assign(face.shapes, cell.face.shapes ?? {});
    face.acting = cell.face.act !== undefined && cell.face.act !== false;
    if (cell.face.act !== undefined && cell.face.act !== false && cell.anim) face.act(cell.glb ? (window as any).__gltf.animations[0] : f.getClip(cell.anim), cell.time ?? 0, CLIP_INFO[cell.anim].loop, cell.face.act === true ? 0 : cell.face.act);
    face.settle();
    if (cell.face.wear) {
      const [faces, over, at] = cell.face.wear;
      face.wear(faces, over);
      for (let t = 0; t < at; t += 1 / 60) face.update(1 / 60);
    }
    // in the middle of a line: its words, and how far into it
    if (cell.face.say) {
      face.say(cell.face.say[0]);
      for (let t = 0; t < cell.face.say[1]; t += 1 / 60) face.update(1 / 60);
    }
  }
  if (cell.fingers) for (const hand of ['L', 'R'] as const) for (const [name, q] of Object.entries(handPads(f.rig, hand, cell.fingers).q)) f.getBone(name as BoneName).quaternion.fromArray(q);
  for (const level of [cell.level ?? []].flat()) f.setLevel(level);
  const cam0 = { x: Math.sin(((cell.yaw ?? 20) * Math.PI) / 180), z: Math.cos(((cell.yaw ?? 20) * Math.PI) / 180) };
  const paint = cell.paint ?? spec.paint;
  if (paint) new PaintHold(paint === true ? {} : paint).add(cell.glb ? (window as any).__gltf.scene : f.object);
  if (cell.hologram) new Hologram({ time: 0, flicker: 0, ...(cell.hologram === true ? {} : cell.hologram) }).add(cell.glb ? (window as any).__gltf.scene : f.object);
  if ((cell as any).hide) scene.traverse((o: any) => { if (o.isMesh && new RegExp((cell as any).hide).test(o.name)) o.visible = false; });
  if (cell.wire) scene.traverse((o: any) => { if (o.isMesh && !o.userData.noInk) o.material.wireframe = true; });
  const h = f.rig.params.height;
  const cam = new THREE.PerspectiveCamera(cell.fov ?? 30, spec.w / spec.h, 0.05, 50);
  let yaw = ((cell.yaw ?? 20) * Math.PI) / 180;
  let pitch = ((cell.pitch ?? 8) * Math.PI) / 180;
  let dist = (cell.dist ?? 2.4) * h;
  let ty = (cell.y ?? 0.52) * h;
  let tx = ((cell as any).x ?? 0) * h;
  let tz = ((cell as any).z ?? 0) * h;
  if (cell.hand) {
    const len = f.rig.dims.handLen * f.rig.K, bone = f.getBone(cell.hand === 'L' ? 'LeftHand' : 'RightHand');
    bone.updateWorldMatrix(true, false);
    const at = bone.localToWorld(new THREE.Vector3((cell.hand === 'L' ? 0.55 : -0.55) * len, -0.15 * len, 0));
    [tx, ty, tz, dist] = [at.x, at.y, at.z, (cell.handDist ?? 4) * len];
    key.target.position.copy(at);
    key.position.copy(at).add(new THREE.Vector3(...(spec.keyPos ?? [3.5, 4.2, 2.5])));
    const sc = key.shadow.camera;
    sc.left = sc.bottom = -0.45; sc.right = sc.top = 0.45; sc.near = 1; sc.far = 12;
    sc.updateProjectionMatrix();
    scene.add(key.target);
  }
  const thing = cell.thing && things[cell.thing];
  if (thing) {
    // the middle of the thing in that hand, from the side it faces (its +Z), wherever the clip has turned it
    thing.updateWorldMatrix(true, true);
    const at = new THREE.Box3().setFromObject(thing).getCenter(new THREE.Vector3()), fw = new THREE.Vector3(0, 0, 1).transformDirection(thing.matrixWorld);
    [tx, ty, tz, dist] = [at.x, at.y, at.z, (cell.handDist ?? 4) * f.rig.dims.handLen * f.rig.K];
    yaw += Math.atan2(fw.x, fw.z);
    pitch += Math.asin(Math.max(-1, Math.min(1, fw.y)));
  }
  if (cell.head) {
    const hh = f.rig.dims.hh * f.rig.K;
    const bone = (cell.glb ? (window as any).__gltf.scene : f.object).getObjectByName('Head') as THREE.Object3D;
    bone.updateWorldMatrix(true, false);
    const at = bone.localToWorld(new THREE.Vector3(0, (cell.headAt ?? 0.36) * hh, 0.1 * hh));
    [tx, ty, tz, dist] = [at.x, at.y, at.z, cell.head * hh];
    if (cell.faceOn) {
      // from in front of the face wherever the clip has turned it
      const fw = new THREE.Vector3(0, 0, 1).transformDirection(bone.matrixWorld);
      yaw += Math.atan2(fw.x, fw.z);
      pitch += Math.asin(Math.max(-1, Math.min(1, fw.y)));
    }
    // (the lamp's shadow map fitted to the head: spread over the whole figure its texels are streaks along a neck this close)
    key.target.position.copy(at);
    key.position.copy(at).add(new THREE.Vector3(...(spec.keyPos ?? [3.5, 4.2, 2.5])));
    const sc = key.shadow.camera;
    sc.left = sc.bottom = -0.45; sc.right = sc.top = 0.45; sc.near = 1; sc.far = 12;
    sc.updateProjectionMatrix();
    scene.add(key.target);
  }
  // the sculpt alone: grey clay under a lamp from the upper left, no paint
  if (cell.clay) {
    const clay = new THREE.MeshStandardMaterial({ color: '#c9c9c9', roughness: 0.75, flatShading: cell.clay === 'flat' });
    const tints = ['#c9c9c9', '#d9a78f', '#8fb4d9', '#a5d08f', '#d6cf86', '#c39ad6'];
    let nth = 0;
    f.object.traverse((o: any) => {
      if (!o.isMesh) return;
      o.material = cell.clay === 'parts' ? new THREE.MeshStandardMaterial({ color: tints[nth++ % tints.length], roughness: 0.75 }) : clay;
      if (cell.wire) o.material = new THREE.MeshBasicMaterial({ color: '#30343a', wireframe: true });
    });
    // (`soft`: more light from all round and less from the lamp, the way a modeller's reference picture is lit)
    scene.environmentIntensity = cell.clay === 'soft' ? 0.5 : 0.28;
    key.intensity = cell.clay === 'soft' ? 1.3 : 2.6;
    // (no cast shadows: at this size their edges are streaks, and read as faults in the form)
    key.castShadow = false;
    key.position.set(1.6 * cam0.x - 1.3 * cam0.z, 1.5 + ty, 1.6 * cam0.z + 1.3 * cam0.x);
    key.target.position.set(0, ty, 0);
    scene.add(key.target);
    if (cell.clay === 'lamp') {
      scene.environmentIntensity = 0.3;
      key.intensity = 2.9;
      key.position.set(3 * cam0.x - 0.35 * cam0.z, ty + 3 * Math.tan(pitch) + 1.2, 3 * cam0.z + 0.35 * cam0.x);
    }
    if (cell.clay === 'soft') {
      // (and some from below, as off a table top, or the underside of a nose or a jaw is black)
      const fill = new THREE.DirectionalLight('#ffffff', 0.7);
      fill.position.set(cam0.x, ty - 1.2, cam0.z);
      fill.target.position.set(0, ty, 0);
      scene.add(fill, fill.target);
    }
  }
  // (a narrower lens stands further off, and shows the same)
  dist *= Math.tan((15 * Math.PI) / 180) / Math.tan(((cell.fov ?? 30) * Math.PI) / 360);
  cam.position.set(tx + Math.sin(yaw) * Math.cos(pitch) * dist, ty + Math.sin(pitch) * dist, tz + Math.cos(yaw) * Math.cos(pitch) * dist);
  cam.lookAt(tx, ty, tz);
  if (cell.aim) {
    f.object.updateMatrixWorld(true);
    const aimer = new Aimer(f);
    Object.assign(aimer, cell.aim);
    aimer.update();
  }
  if (cell.point) {
    const p = new Pointer(f);
    [p.yaw, p.pitch] = cell.point;
    p.on = true;
    for (let i = 0; i < 3; i++) p.update(1);
  }
  if (cell.watch) {
    const w = new Watcher(f), [y, p, chest = 0] = cell.watch, D = Math.PI / 180;
    w.on = f.eyePoint(new THREE.Vector3()).add(new THREE.Vector3(Math.sin(y * D) * Math.cos(p * D), Math.sin(p * D), Math.cos(y * D) * Math.cos(p * D)).multiplyScalar(4));
    w.chest = chest;
    if (cell.turns) {
      const to = w.on, [over, at] = cell.turns;
      (w.on = null), (f.expression.wandering = f.expression.blinking = false);
      w.turn(to, over), f.expression.lookAt(to, false, true);
      for (let t = 0; t < at; t += 1 / 60) f.expression.update(1 / 60), w.update(1 / 60);
    } else {
      for (let i = 0; i < 3; i++) w.update(1);
      f.expression.lookAt(w.on);
    }
  }
  for (const [hand, at] of Object.entries(cell.reach ?? {}) as ['L' | 'R', [number, number, number]][]) reachTo(f, hand, f.object.localToWorld(new THREE.Vector3(...at)), 1, { wrist: true });
  if (cell.lone) {
    const { id, at = {}, pack, whole, through } = cell.lone, one = pack ? new PropPack(propPackData([{ id, whole }], pack === 'near' ? { lod: 0, atlas: 1024, sharp: false } : { lod: pack })).make(id)! : makeProp(id);
    f.object.visible = ground.visible = false;
    for (const [name, k] of Object.entries(at)) propPart(one, name, k)!.visible = true;
    scene.add(one);
    const box = new THREE.Box3().setFromObject(one), mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()).length();
    dist = (cell.dist ?? 1.6) * size;
    [tx, ty, tz] = [mid.x + ((cell as any).x ?? 0) * size, mid.y + (cell.y ?? 0) * size, mid.z + ((cell as any).z ?? 0) * size];
    cam.near = 0.005;
    cam.updateProjectionMatrix();
    cam.position.set(tx + Math.sin(yaw) * Math.cos(pitch) * dist, ty + Math.sin(pitch) * dist, tz + Math.cos(yaw) * Math.cos(pitch) * dist);
    cam.lookAt(tx, ty, tz);
    const eye = through && propSpots(id)!.eye;
    if (eye) cam.position.fromArray(eye), cam.lookAt(eye[0], eye[1], eye[2] + 1);
  }
  if (cell.wind) scene.traverse((o) => { if (o.userData.prop) blow(o, cell.wind!, cell.wind!.t ?? 0); });
  if (cell.eyes && (cell.gun || cell.handles)) {
    const view = new FirstPerson(f), near = { lod: 0 as const, atlas: 1024, sharp: false };
    const packed = (id: PropId) => new PropPack(propPackData([{ id, condition: 'pristine' }], near)).make(id)!;
    if (cell.gun) view.take(packed(cell.gun));
    view.play(cell.anim!, { fade: 0, ...(cell.handles ? { thing: packed(cell.handles) } : {}) });
    view.onLeave = (thing, at) => {
      at.decompose(thing.position, thing.quaternion, thing.scale);
      scene.add(thing);
    };
    cam.near = 0.01;
    cam.updateProjectionMatrix();
    cam.position.set(0, 1.6, 0);
    cam.rotation.set(0, Math.PI, 0);
    cam.add(view.object);
    scene.add(cam);
    cam.updateMatrixWorld(true);
    view.update(0);
    // (step by step, for what is let go on the way to be let go where it was)
    for (let t = 0; t < (cell.time ?? 0) - 1e-6; ) {
      const dt = Math.min(1 / 30, (cell.time ?? 0) - t);
      view.update(dt);
      t += dt;
    }
    ground.visible = false;
  } else if (cell.eyes) {
    const eye = f.eyePoint();
    cam.near = 0.01;
    cam.updateProjectionMatrix();
    cam.position.copy(eye);
    yaw = ((cell.yaw ?? 0) * Math.PI) / 180;
    pitch = ((cell.pitch ?? 0) * Math.PI) / 180;
    cam.lookAt(eye.x + Math.sin(yaw) * Math.cos(pitch), eye.y - Math.sin(pitch), eye.z + Math.cos(yaw) * Math.cos(pitch));
    ground.visible = false;
  }
  if (cell.roll) cam.rotateZ((cell.roll * Math.PI) / 180);
  const cx = (i % spec.cols) * spec.w;
  const cy = (rows - 1 - Math.floor(i / spec.cols)) * spec.h;
  renderer.setViewport(cx, cy, spec.w, spec.h);
  renderer.setScissor(cx, cy, spec.w, spec.h);
  if (spec.styled) {
    const rim = new THREE.DirectionalLight(0xdfe8ff, 0.7);
    rim.position.set(-3, 2.5, -3);
    scene.add(rim);
    styleScene(f.getStyle(), { renderer, scene, key, rim, ink });
    if (spec.stage && spec.stage !== 'forest') {
      ground.visible = false;
      stage(spec.stage, scene, key, rim, cam);
      if (cell.flame) {
        const hand = f.getBone(cell.flame === 'L' ? 'LeftMiddleProximal' : 'RightMiddleProximal'), fire = flame(0.3 * h / 1.75), lamp = new THREE.PointLight('#ff9a4a', 1.6, 3, 1.6);
        palmUp(f, cell.flame);
        hand.updateWorldMatrix(true, false);
        fire.position.setFromMatrixPosition(hand.matrixWorld).y += 0.055 * h;
        lamp.position.copy(fire.position).y += 0.1;
        scene.add(fire, lamp);
      }
    }
    if (spec.stage === 'forest') {
      ground.visible = false;
      const wood = forest(f.getStyle());
      scene.add(wood.group);
      wood.dress(scene, key, rim);
      const lamp = f.object.getObjectByName('hurricane_glow');
      if (lamp) {
        lamp.updateWorldMatrix(true, false);
        wood.light(new THREE.Box3().setFromObject(lamp).getCenter(new THREE.Vector3()));
      }
    }
  }
  ink.render(scene, cam);
  if (cell.label) {
    const d = document.createElement('div');
    d.textContent = cell.label;
    d.style.cssText = `position:absolute;left:${cx + 6}px;top:${Math.floor(i / spec.cols) * spec.h + 4}px;font:12px monospace;color:#111;background:#fffa;padding:1px 4px`;
    document.body.appendChild(d);
  }
}
(window as any).__done = true;
