// A scene on the platform of a shut underground station at night: one who waits, one with a case, and one who has
// come for it. It is here for what a scene asks of a fight and of a place that changes: a blow that is ducked, a thing
// swung and knocked out of the hand, a tackle, lamps that flicker and go out, slow motion, a cut to black and a train.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ClipContacts, ClipName, FaceName, FlexoidConfig, GestureOptions, Sight } from '../../src';
import { clearView, closeUp, handled, handTurn, hanging, overShoulder } from '../../src';
import { at, Cue, faceOf, Place, Player, say, Shot, shot, Show } from './cues';
import type { Staged } from './scenes';
import { box, cyl, floor, group, lit, mat, StageSet, wall } from './set';
import { drawn } from './stage';

const SUIT = { top: { id: 'suit', colors: { main: '#17171b', shirt: '#f1f1ee', tie: '#f1f1ee', buttons: '#0c0c0e' } }, bottom: { id: 'slacks', colors: { main: '#17171b', belt: '#0c0c0e' } }, boots: { id: 'oxfords', colors: { main: '#0e0d0e', cap: '#0a090a', welt: '#1a1819' } } };
const BALD: FlexoidConfig = { age: 'adult', features: 'broad', build: 'athletic', body: { height: 1.9, shoulders: 1.14 }, colors: { skin: '#d9b7a0', hair: '#8a8580', eyes: '#8a9aa6' }, face: { lines: 'heavy', mouth: 'smile', eyes: 'narrow', brows: 'thin' } };
export const STATION_CAST: Record<string, FlexoidConfig> = {
  // who was asked to be here, and would sooner not be
  marcus: { features: 'square', build: 'athletic', body: { height: 1.88 }, colors: { skin: '#c89a78', hair: '#1c1714', eyes: '#4a5a62' }, face: { stubble: 'heavy', brows: 'thick', lines: 'heavy', eyes: 'narrow' }, parts: { hair: 'short', top: { id: 'jacket', colors: { main: '#1b1b1e', trim: '#101012', shirt: '#25272c', panel: '#141416', zip: '#6d7074' } }, bottom: { id: 'jeans', colors: { main: '#23262c', belt: '#15120f' } }, boots: { id: 'combat', colors: { main: '#17181a', cap: '#1f2023' } }, arms: { id: 'watch', colors: { strap: '#141112', dial: '#e9e4d6' } } } },
  // who has the case, and knows what is in it
  evelyn: { features: 'fine', build: 'slight', frame: 'feminine', body: { height: 1.7 }, colors: { skin: '#ecc9ae', hair: '#d8ba6c', eyes: '#56788a' }, face: { lashes: 'full', lines: 'light', brows: 'thin' }, parts: { hair: 'ponytail', top: { id: 'coat', colors: { main: '#6c1f2c', trim: '#4c1620', shirt: '#1f1c20', buttons: '#2a2326' } }, bottom: { id: 'slacks', colors: { main: '#1f1c20' } }, boots: { id: 'tall', colors: { main: '#171415', cuff: '#1f1b1c' } }, gloves: { id: 'short', colors: { main: '#171415', trim: '#0f0d0e', buckle: '#3a3638' } } } },
  // who has come for it: in his gloves, and (the same man, for the second half) without them
  man: { ...BALD, parts: { hair: null, ...SUIT, gloves: { id: 'short', colors: { main: '#121113', trim: '#0b0a0b', buckle: '#2c2a2b' } } } },
  bare: { ...BALD, parts: { hair: null, ...SUIT } },
};
export const STATION_NAMES: Record<string, string> = { marcus: 'Marcus', evelyn: 'Evelyn', man: 'Man in Black', bare: 'Man in Black', pa: 'Announcer' };

/** The station along its track (x): where the platform ends, its back wall and its edge, how deep the track lies, the far platform and its wall, and the ceiling. */
export const ST = { x0: -18, x1: 18, back: -2.8, edge: 1.5, pit: 1.1, far: 4.5, wall: 7.6, h: 3.4, track: 3.0 };
/** The pillars along the platform, and the lamps between them. */
export const PILLARS = [-13.2, -8.8, -4.4, 0, 4.4, 8.8, 13.2], PILLAR = { z: -0.4, w: 0.6 }, LAMPS = [-11, -6.6, -2.2, 2.2, 6.6, 11];
/** The train: how long a car is, how wide and high, where its doors are along a car and how wide, and where its front stops. */
const TRAIN = { car: 11, cars: 3, w: 2.8, h: 2.5, doors: [-2.75, 2.75], door: 1.3, high: 2.0, stop: 10.05 };

const CONCRETE = mat('#5a5f5c'), DARK = mat('#2a2d2c'), WET = mat('#3a4240', 0.28), GRAVEL = mat('#232524'), RAIL = mat('#6a6f72', 0.4, 0.7), STEEL = mat('#8a9296', 0.4, 0.6), BLACK = mat('#151617', 0.5), YELLOW = mat('#a8923a', 0.6);
const BENCH = mat('#3f5a52', 0.5, 0.3), SILVER = mat('#cdd3d6', 0.35, 0.3), SILVERDARK = mat('#8d9499', 0.4, 0.3), PAPER = mat('#b9b4a4'), LEATHER = mat('#121113', 0.6);
const BODY = mat('#2c3338', 0.45, 0.5), STRIPE = mat('#7a3a2a', 0.6), GLASS = mat('#050607', 0.08, 0.3), SEAT = mat('#4a3f3a');

/** Many boxes of one stuff as one mesh (a mesh each is a draw call each): tiles, sleepers, the sides of a train. */
type Box = [w: number, h: number, d: number, x: number, y: number, z: number];
const boxes = (m: THREE.Material, list: Box[]): THREE.Mesh => {
  const o = new THREE.Mesh(mergeGeometries(list.map(([w, h, d, x, y, z]) => new THREE.BoxGeometry(w, h, d).translate(x, y, z))), m);
  o.castShadow = o.receiveShadow = true;
  return o;
};
/** Wall tiles, drawn: small and cream once, some gone darker, grime running down from a green band over them, the wall bare above. */
const tiles = (wide: number): THREE.Material => {
  const N = 1024, tw = N / 32, th = N / 37, top = N - 18 * th;
  const tex = drawn(N, N, (g) => {
    g.fillStyle = '#3f4543';
    g.fillRect(0, 0, N, N);
    for (let y = 0; y < 18; y++) for (let x = 0; x < 32; x++) {
      const k = (x * 7 + y * 13 + ((x * y) % 5)) % 11;
      g.fillStyle = y === 0 ? '#2b443b' : k === 0 ? '#6f7566' : k === 3 ? '#8d927f' : k === 7 ? '#9aa08c' : '#a3a892';
      g.fillRect(x * tw + 1.5, top + y * th + 1.5, tw - 3, th - 3);
    }
    // what has run down them, and the damp that comes up from the floor
    for (let i = 0; i < 14; i++) {
      g.fillStyle = i % 3 ? '#0000002a' : '#1c2a2338';
      g.fillRect((i * 131) % N, top + (i % 4) * th, 8 + (i % 3) * 9, 140 + ((i * 53) % 300));
    }
    const damp = g.createLinearGradient(0, N - 170, 0, N);
    damp.addColorStop(0, '#00000000');
    damp.addColorStop(1, '#0d14126e');
    g.fillStyle = damp;
    g.fillRect(0, N - 170, N, 170);
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(wide / 3.4, 1);
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 });
};
/** Words that light up: a board's. */
const sign = (text: string, color: string, w: number, h: number): THREE.Mesh => {
  const tex = drawn(512, Math.round((512 * h) / w), (g) => {
    const H = (512 * h) / w;
    g.fillStyle = '#0a0b0a';
    g.fillRect(0, 0, 512, H);
    g.font = `700 ${Math.round(H * 0.56)}px ui-monospace, Consolas, monospace`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = color;
    g.fillText(text, 256, H * 0.54, 480);
  });
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  o.userData.noInk = true;
  return o;
};

export class Station extends StageSet {
  /** What is handled: the case, and a pair of gloves once they are off. */
  readonly case = group();
  readonly gloves = group();
  readonly paper = box(PAPER, 0.3, 0.006, 0.42);
  /** The bench by the wall, once it is made to the measure of whoever sits on it (`furnish`). */
  seat: THREE.Group | null = null;
  readonly train = group();
  private leaves = [group(), group()];
  private tubes: { glow: THREE.MeshStandardMaterial; lamp: THREE.PointLight | null }[] = [];
  private beam = new THREE.SpotLight(0xfff0d8, 0, 34, 0.7, 0.7, 1.3);
  private eyes = lit('#fff4dc', 0);
  private board: THREE.Mesh[] = [];
  private dial: THREE.MeshBasicMaterial | null = null;
  private hand = group();
  /** How bright the lamps are as a whole (`lamps`), and how much the train's own light adds. */
  private lampsOn = 1;
  flood = 0;

  constructor() {
    super();
    const S = ST, root = this.root, len = S.x1 - S.x0, deep = S.edge - S.back, farDeep = S.wall - S.far;
    this.sky = '#050607';
    this.ground = { ground: (_x, z) => (z > S.edge && z < S.far ? -S.pit : 0) };
    // the two platforms, the track between them, the walls and what is overhead
    root.add(
      box(CONCRETE, len, S.pit, deep, 0, -S.pit / 2, (S.back + S.edge) / 2), floor(WET, len, deep, 0, 0.003, (S.back + S.edge) / 2),
      box(CONCRETE, len, S.pit, farDeep, 0, -S.pit / 2, (S.far + S.wall) / 2), floor(WET, len, farDeep, 0, 0.003, (S.far + S.wall) / 2),
      floor(GRAVEL, len + 60, S.far - S.edge, 0, -S.pit, (S.edge + S.far) / 2),
      boxes(mat('#d8d6c8', 0.6), [[len, 0.03, 0.14, 0, 0.004, S.edge - 0.07], [len, 0.03, 0.14, 0, 0.004, S.far + 0.07]]),
      boxes(YELLOW, [[len, 0.012, 0.1, 0, 0.004, S.edge - 0.55], [len, 0.012, 0.1, 0, 0.004, S.far + 0.55]]),
      boxes(RAIL, [-0.72, 0.72].map((dz): Box => [len + 60, 0.14, 0.07, 0, -S.pit + 0.15, S.track + dz])),
      boxes(DARK, Array.from({ length: Math.ceil((len + 60) / 0.8) }, (_, i): Box => [0.24, 0.1, 2.3, S.x0 - 30 + i * 0.8, -S.pit + 0.05, S.track])),
      wall(tiles(len), len, S.h, 0, S.h / 2, S.back, 0), wall(tiles(len), len, S.h, 0, S.h / 2, S.wall, Math.PI),
    );
    const roof = floor(DARK, len + 60, S.wall - S.back, 0, S.h, (S.back + S.wall) / 2);
    roof.rotation.x = Math.PI / 2;
    root.add(roof);
    // the ends: a wall across each platform, and the mouth of the tunnel over the track, with nothing behind it
    for (const x of [S.x0, S.x1]) {
      const yaw = x < 0 ? Math.PI / 2 : -Math.PI / 2;
      root.add(wall(CONCRETE, deep, S.h, x, S.h / 2, (S.back + S.edge) / 2, yaw), wall(CONCRETE, farDeep, S.h, x, S.h / 2, (S.far + S.wall) / 2, yaw), box(DARK, 0.4, 0.5, S.far - S.edge, x, S.h - 0.25, S.track));
    }
    // pillars on both platforms: concrete, tiled to above the head
    const tiled = mat('#bdbba4', 0.5), band = mat('#2f4a40', 0.6), col: Box[] = [], til: Box[] = [], bnd: Box[] = [], P = PILLAR;
    for (const x of PILLARS) for (const z of [P.z, S.far + 1.1]) {
      col.push([P.w, S.h, P.w, x, S.h / 2, z]);
      til.push([P.w + 0.03, 1.72, P.w + 0.03, x, 0.86, z]);
      bnd.push([P.w + 0.05, 0.1, P.w + 0.05, x, 1.77, z], [P.w + 0.05, 0.12, P.w + 0.05, x, 0.06, z]);
      if (z === P.z) this.solid(x, z, P.w, S.h, P.w);
    }
    root.add(boxes(CONCRETE, col), boxes(tiled, til), boxes(band, bnd));
    // the lamps: a housing and a tube each, and a light in those over where the scene is played
    const housings: Box[] = [];
    LAMPS.forEach((x, i) => {
      for (const z of [0.35, S.far + 1.6]) {
        const glow = lit('#d9f0cf', 1.6), near = z < S.edge, lamp = near && i >= 2 ? new THREE.PointLight(0xd2ecc6, 0, 11, 1.5) : null;
        housings.push([1.5, 0.07, 0.24, x, S.h - 0.05, z]);
        root.add(box(glow, 1.3, 0.05, 0.1, x, S.h - 0.11, z));
        lamp?.position.set(x, S.h - 0.45, z);
        if (lamp) root.add(lamp);
        if (near) this.tubes.push({ glow, lamp });
        else glow.emissiveIntensity = 0.5;
      }
    });
    root.add(boxes(DARK, housings));
    // the clock over the platform: three minutes to twelve, and a second hand that cannot get on
    const face = (this.dial = new THREE.MeshBasicMaterial({ map: drawn(256, 256, (g) => {
      g.fillStyle = '#e4dfcc';
      g.beginPath();
      g.arc(128, 128, 124, 0, 7);
      g.fill();
      g.strokeStyle = '#1a1b1a';
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        g.lineWidth = i % 3 ? 6 : 12;
        g.beginPath();
        g.moveTo(128 + Math.sin(a) * 96, 128 - Math.cos(a) * 96);
        g.lineTo(128 + Math.sin(a) * 116, 128 - Math.cos(a) * 116);
        g.stroke();
      }
      const hand = (a: number, l: number, w: number) => (g.lineWidth = w, g.beginPath(), g.moveTo(128, 128), g.lineTo(128 + Math.sin(a) * l, 128 - Math.cos(a) * l), g.stroke());
      hand((11.95 / 12) * Math.PI * 2, 62, 13);
      hand((57 / 60) * Math.PI * 2, 92, 9);
    }), toneMapped: false }));
    const clock = group(cyl(BLACK, 0.34, 0.34, 0.16, 0, 0, 0, 24), box(BLACK, 0.05, 0.6, 0.05, 0, 0.6, 0));
    clock.children[0].rotation.z = Math.PI / 2;
    for (const sx of [-1, 1]) {
      const dial = new THREE.Mesh(new THREE.CircleGeometry(0.3, 24), face);
      dial.position.x = sx * 0.082;
      dial.rotation.y = (sx * Math.PI) / 2;
      dial.userData.noInk = true;
      clock.add(dial);
    }
    this.hand.add(box(mat('#a8281e'), 0.012, 0.27, 0.012, 0, 0.115, 0));
    this.hand.position.x = 0.09;
    clock.add(this.hand);
    clock.position.set(-1.3, S.h - 0.9, 0.55);
    // the board: what is due, and nothing is
    const hung = group(box(BLACK, 0.14, 0.42, 1.7, 0, 0, 0), box(BLACK, 0.04, 0.5, 0.04, 0, 0.45, -0.6), box(BLACK, 0.04, 0.5, 0.04, 0, 0.45, 0.6));
    for (const sx of [-1, 1]) {
      const words = sign('NO SERVICE', '#f0a030', 1.56, 0.3);
      words.position.x = sx * 0.072;
      words.rotation.y = (sx * Math.PI) / 2;
      hung.add(words);
      this.board.push(words);
    }
    hung.position.set(6.1, S.h - 0.72, 0.5);
    root.add(clock, hung);
    // puddles where the roof leaks
    for (const [x, z, r] of [[1.1, 0.6, 0.5], [3.4, -1.5, 0.34], [-3.2, 0.2, 0.6], [6.0, 0.9, 0.42]]) {
      const pool = new THREE.Mesh(new THREE.CircleGeometry(r, 20), mat('#1c2221', 0.05));
      pool.rotation.x = -Math.PI / 2;
      pool.scale.z = 0.7;
      pool.position.set(x, 0.006, z);
      pool.userData.noInk = true;
      pool.receiveShadow = true;
      root.add(pool);
    }
    // a small case of ribbed metal, carried by its handle in the right hand: the handle lies in the fist, the case on
    // the handle's +Z side. A left hand that steadies it lies over its top corner, the fingers down its front and the
    // thumb behind. It stands on its far end and lies flat on a side
    handled(this.case, { grasps: [{ handle: [0, 0, 0], thick: 0.02, either: true, round: true, arc: 100, hand: 'R' }, { fingers: [0.044, -0.125, 0.05], thumb: [-0.044, -0.125, 0.075], palm: [0, 0, -1], flat: true, hand: 'L' }], weight: [0, 0, 0.17], mass: 4, box: { at: [0, 0, 0.17], size: [0.09, 0.38, 0.27] }, base: [0, 0, 0.305], up: [0, 0, -1], lies: { flat: { base: [-0.045, 0, 0.17], up: [1, 0, 0] } }, spots: { front: [0.05, 0, 0.17] } });
    this.case.add(
      box(SILVER, 0.084, 0.38, 0.27, 0, 0, 0.17), box(BLACK, 0.006, 0.384, 0.274, 0, 0, 0.17),
      boxes(SILVERDARK, [0.09, 0.135, 0.18, 0.225].flatMap((z): Box[] => [[0.006, 0.35, 0.02, 0.044, 0, z], [0.006, 0.35, 0.02, -0.044, 0, z]])),
      boxes(BLACK, [-1, 1].flatMap((sy): Box[] => [[0.09, 0.03, 0.03, 0, sy * 0.178, 0.292], [0.09, 0.03, 0.03, 0, sy * 0.178, 0.048], [0.014, 0.014, 0.04, 0, sy * 0.055, 0.018]])),
      boxes(STEEL, [-1, 1].map((sy): Box => [0.03, 0.04, 0.02, 0.03, sy * 0.115, 0.045])),
      cyl(BLACK, 0.011, 0.011, 0.125, 0, 0, 0, 8),
    );
    // a pair of gloves, held by the cuffs
    handled(this.gloves, { weight: [0, 0, 0.09], grasps: [{ handle: [0, 0, 0], thick: 0.022, either: true, round: true }] });
    this.gloves.add(boxes(LEATHER, [[0.022, 0.095, 0.11, 0.008, 0, 0.04], [0.02, 0.09, 0.105, -0.012, 0.006, 0.045], ...[-0.033, -0.011, 0.011, 0.033].map((y): Box => [0.02, 0.019, 0.075, 0.008, y, 0.13]), ...[-0.03, -0.01, 0.01, 0.03].map((y): Box => [0.018, 0.018, 0.07, -0.012, y + 0.006, 0.13])]));
    this.home(this.case, root, new THREE.Vector3(1.2, 0.6, -2.2));
    this.home(this.gloves, root, new THREE.Vector3(0, -3, 0));
    this.home(this.paper, root, new THREE.Vector3(-6, 0.01, 0.9));
    this.paper.castShadow = false;
    this.build();
    root.add(this.train);
    this.reset();
  }

  /** The train: cars of dark steel, every window black, two doors a side that slide apart, and inside, lit, nobody. */
  private build(): void {
    const T = TRAIN, w = T.w, h = T.h, near = -w / 2, body: Box[] = [], dark: Box[] = [], glass: Box[] = [], stripe: Box[] = [], inside: Box[] = [], seats: Box[] = [], left: Box[] = [], right: Box[] = [];
    const cream = lit('#d8d2bc', 0.55), strip = lit('#f4f6ea', 1.4);
    for (let c = 0; c < T.cars; c++) {
      const cx = -T.car / 2 - c * (T.car + 0.5), x0 = cx - T.car / 2, x1 = cx + T.car / 2, gaps = T.doors.map((d) => [cx + d - T.door / 2, cx + d + T.door / 2]);
      dark.push([T.car - 0.3, 0.55, w - 0.3, cx, -0.3, 0], [2.2, 0.5, 2.3, cx - 3.4, -0.72, 0], [2.2, 0.5, 2.3, cx + 3.4, -0.72, 0], [T.car, 0.08, w, cx, 0, 0], [0.5, 1.6, w - 0.8, x0 - 0.25, 1.0, 0]);
      body.push([T.car, 0.16, w, cx, h, 0], [T.car, 0.12, w - 0.6, cx, h + 0.13, 0], [T.car, h, 0.08, cx, h / 2, w / 2], [0.08, h, w, x0, h / 2, 0], [0.08, h, w, x1, h / 2, 0]);
      // the near side, between its doors and over them
      const ends = [x0, ...gaps.flat(), x1];
      for (let i = 0; i < ends.length; i += 2) {
        const a = ends[i], b = ends[i + 1], mid = (a + b) / 2, l = b - a;
        body.push([l, h, 0.08, mid, h / 2, near]);
        stripe.push([l, 0.13, 0.1, mid, 0.98, near]);
        glass.push([l - 0.5, 0.82, 0.1, mid, 1.6, near]);
      }
      for (const [a, b] of gaps) {
        const mid = (a + b) / 2;
        body.push([T.door, h - T.high, 0.08, mid, (h + T.high) / 2, near]);
        left.push([T.door / 2, T.high, 0.05, mid - T.door / 4, T.high / 2 + 0.04, near + 0.02]);
        right.push([T.door / 2, T.high, 0.05, mid + T.door / 4, T.high / 2 + 0.04, near + 0.02]);
        inside.push([0.04, h - 0.3, 0.04, mid, h / 2, 0]);
      }
      inside.push([T.car - 0.2, h - 0.2, 0.02, cx, h / 2, w / 2 - 0.06]);
      seats.push([T.car - 1.4, 0.46, 0.5, cx, 0.27, w / 2 - 0.34]);
    }
    // the front: a flat nose, a windscreen as black as the rest, two lights low down
    body.push([0.5, h - 0.25, w, 0.25, (h - 0.25) / 2, 0]);
    glass.push([0.06, 0.78, w - 0.7, 0.5, 1.62, 0]);
    dark.push([0.08, 0.26, 1.2, 0.5, 2.2, 0], [0.3, 0.3, w - 0.2, 0.45, -0.1, 0]);
    for (const z of [-0.85, 0.85]) {
      const eye = cyl(this.eyes, 0.15, 0.15, 0.06, 0.52, 0.62, z, 14);
      eye.rotation.z = Math.PI / 2;
      this.train.add(eye);
    }
    const door = (list: Box[]) => group(boxes(BODY, list), boxes(GLASS, list.map(([bw, , , x, , z]): Box => [bw - 0.2, 0.8, 0.07, x, 1.55, z])));
    this.leaves = [door(left), door(right)];
    this.beam.position.set(0.6, 1.0, 0);
    this.beam.target.position.set(12, -0.4, -2.2);
    this.train.add(boxes(BODY, body), boxes(BLACK, dark), boxes(GLASS, glass), boxes(STRIPE, stripe), boxes(cream, inside.slice(-T.cars)), boxes(STEEL, inside.slice(0, -T.cars)), boxes(SEAT, seats), ...this.leaves, this.beam, this.beam.target);
    for (let c = 0; c < T.cars; c++) this.train.add(box(strip, T.car - 1.2, 0.04, 0.3, -T.car / 2 - c * (T.car + 0.5), h - 0.12, 0));
    this.train.position.z = ST.track;
  }

  /** A bench of painted steel against the wall, to a seated body's measure: three sit on it, the first at its own origin. */
  bench(c: ClipContacts, x: number, places = 3, pitch = 0.66): THREE.Group {
    const from = (c.back ? c.back[2] : c.seat[2] - 0.15) - 0.03, to = c.seat[2] + (c.depth ?? 0.35), y = c.seat[1], w = (places - 1) * pitch + 0.7, mid = ((places - 1) * pitch) / 2, top = c.back ? c.back[1] + 0.1 : y + 0.4;
    const slats: Box[] = [0, 1, 2, 3].map((i): Box => [w, 0.035, (to - from) / 4 - 0.02, mid, y - 0.018, from + ((i + 0.5) * (to - from)) / 4]);
    for (const i of [0, 1, 2]) slats.push([w, 0.075, 0.03, mid, y + 0.16 + i * ((top - y - 0.16) / 2.2), from - 0.01 - i * 0.012]);
    const frames: Box[] = [-0.3, mid, w - 0.4].flatMap((fx): Box[] => [[0.05, y - 0.03, 0.05, fx, (y - 0.03) / 2, from + 0.05], [0.05, y - 0.03, 0.05, fx, (y - 0.03) / 2, to - 0.05], [0.05, 0.04, to - from, fx, y - 0.055, (from + to) / 2], [0.05, top - y + 0.05, 0.04, fx, (top + y) / 2, from - 0.04]]);
    const g = handled(group(boxes(BENCH, slats), boxes(BLACK, frames)), { seats: Array.from({ length: places }, (_, i) => ({ at: [i * pitch, c.seat[1], c.seat[2]] as [number, number, number] })) });
    const z = ST.back + 0.1 - from;
    this.home(g, this.root, new THREE.Vector3(x, 0, z));
    this.put(g);
    this.solid(x + mid, z + (from + to) / 2, w, y, to - from);
    return (this.seat = g);
  }

  /**
   * The lamps: how bright each burns (0 out, 1 on), by its place in `LAMPS`. The place is as light as they make it,
   * and the board goes out with the last of them.
   */
  lamps(of: (i: number) => number): void {
    let sum = 0;
    this.tubes.forEach((t, i) => {
      const v = Math.max(0, of(i));
      sum += v;
      t.glow.emissiveIntensity = 1.6 * v;
      if (t.lamp) t.lamp.intensity = 16 * v;
    });
    this.lampsOn = sum / this.tubes.length;
    this.shine();
  }
  private shine(): void {
    // an eye gets used to the dark: one lamp of six is more than a sixth of the light
    const on = Math.sqrt(this.lampsOn), seen = Math.min(1, on * 1.6 + this.flood);
    this.light = 0.3 * on + 0.5 * this.flood;
    this.rim = 0.35 * on + 0.4 * this.flood;
    for (const b of this.board) (b.material as THREE.MeshBasicMaterial).color.setScalar(seen);
    this.dial?.color.setScalar(0.04 + 0.96 * seen);
  }
  /** The train with its front at `x` along the track (out of sight: null), its lights on. */
  arrive(x: number | null): void {
    this.train.visible = x !== null;
    this.train.position.x = x ?? -80;
    // its lights are seen from far up the tunnel, and fill the place as it comes in
    this.flood = x === null ? 0 : THREE.MathUtils.clamp((x + 44) / 40, 0, 1);
    this.eyes.emissiveIntensity = x === null ? 0 : 3;
    this.beam.intensity = x === null ? 0 : 90;
    this.shine();
  }
  /** The doors as far open as `u`. */
  doors(u: number): void {
    this.leaves[0].position.x = -(TRAIN.door / 2 - 0.04) * u;
    this.leaves[1].position.x = (TRAIN.door / 2 - 0.04) * u;
  }
  /** The second hand: it starts for the next second and falls back. */
  tick(u: number): void {
    this.hand.rotation.x = -(42 / 60) * Math.PI * 2 - 0.1 * Math.sin(Math.min(1, u * 3) * Math.PI);
  }

  override reset(): void {
    super.reset();
    this.arrive(null);
    this.doors(0);
    this.tick(0);
    this.lamps(() => 1);
  }
}

const HALF = Math.PI / 2;
/** How long the scene is: what follows what decides when each thing happens, and it comes to this. */
const LENGTH = 132;
const vec = () => new THREE.Vector3();
type Frame = NonNullable<Shot['frame']>;
const close = (who: string, opts?: Parameters<typeof closeUp>[1]): Frame => (s, out) => clearView(s.cast, closeUp(s.who[who].body, opts, out));
const past = (of: string, on: string, opts?: Parameters<typeof overShoulder>[2]): Frame => (s, out) => overShoulder(s.who[of].body, s.who[on].body, opts, out);

export function station(set: Station): Staged {
  const B = (s: Show, who: string) => s.who[who].body;
  const face = (s: Show, who: string, name: FaceName | null, amount = 1) => ((e) => ((e.face = name), (e.amount = amount)))(s.who[who].actor.flex.expression);
  const gesture = (s: Show, who: string, name: ClipName | null, opts: GestureOptions & { mirror?: boolean; then?: () => void } = {}) => B(s, who).gesture(name, opts);
  /** Who has their eyes on whom: the man who has come is two of the cast, and whoever watched the one watches the other from where they change over. */
  const eyed: Record<string, string | null> = {};
  const watch = (s: Show, who: string, on: Sight | string | null, firm = false) => ((eyed[who] = typeof on === 'string' ? on : null), B(s, who).watch(typeof on === 'string' ? B(s, on) : on, { firm }));
  /** Where each stands: Marcus against his pillar and off it, the one who comes before the next pillar (and under the lamp that is going, on his way). */
  const LEAN = { x: PILLAR.w / 2 + 0.16, z: PILLAR.z }, OFF = { x: 0.85, z: -0.3 }, HALT = { x: 4.4 - PILLAR.w / 2 - 0.34, z: PILLAR.z }, UNDER = { x: 7.3, z: 0.25 }, BENCH_X = 1.2;
  /** The fight: where he stands for it, his back a hand from the tiles; Marcus in his face; where Marcus nurses his hand; and where the other gets to on his way to the case. */
  const TILES = 4.4 - PILLAR.w / 2 - 0.015, STOP = { x: TILES - 0.2, z: PILLAR.z }, BLOW = { x: STOP.x - 0.7, z: PILLAR.z }, BACK = { x: 3.0, z: 0.25 }, GRAB = { x: 2.1, z: -1.6 };
  /** Far down the platform, where the steps come from; and up the tunnel, where the train does. Where she on the bench is looked at from: his side who waits with her, and his who has come. */
  const DOWN = new THREE.Vector3(14, 1.4, 0.4), TUNNEL = new THREE.Vector3(-20, 1.2, ST.track);
  const OURS: [number, number, number] = [0.2, 1.2, -1.05], HIS: [number, number, number] = [2.55, 1.2, -0.85];
  const eve = (from: [number, number, number], fov: number, name: string, up = 0): Shot => ({ name, from, at: faceOf('evelyn', up), fov });
  /** The man who has come for the case: in his gloves until they are off, then the same man without. */
  let mib = 'man';
  const hide = (s: Show, who: string, on: boolean) => void (s.who[who].actor.flex.object.visible = !on);
  /** The elbow of a hand at one's own face: under it. */
  const UNDER_IT = new THREE.Vector3(-0.25, -1, 0.2);
  /** Someone's left wrist, to look at. */
  const wrist = (s: Show, who: string): Sight => ((o) => () => s.who[who].actor.flex.getBone('LeftHand').getWorldPosition(o))(vec());
  /** A point before someone's face, for a hand of their own: as far down as the nose (`0`) or the chin (`1`), `dx` to their left (as it is now, where it moves), and so far out. */
  const onFace = (s: Show, who: string, down: number, dx: number | (() => number) = 0, out = 0.085): Sight => ((o) => () => {
    const f = s.who[who].actor.flex;
    return f.getBone('Head').localToWorld(o.copy(f.expression.eyeAt).lerp(f.mouthAt, 0.6 + 0.7 * down).setX(typeof dx === 'number' ? dx : dx()).setZ(o.z + out));
  })(vec());
  /**
   * She has the case on her lap: it stands on her thighs, its handle up, her right hand on the handle and her left
   * over its top corner. Drawn in (`close` to 1), it leans back against her. It goes with her hips and stands upright
   * whatever her pelvis leans, sat back or bowed to get up (`LAP`: its foot from the hips, and how tall it is).
   */
  const UPRIGHT = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, -1, 0)));
  const LAP = { foot: new THREE.Vector3(0, 0.026, 0.228), tall: 0.305 }, ACROSS = new THREE.Vector3(1, 0, 0), lapped = { on: false, close: 0 };
  const lap = (s: Show) => {
    const e = B(s, 'evelyn'), hips = e.flexoid.getBone('Hips'), drawn = new THREE.Quaternion().setFromAxisAngle(ACROSS, -0.12 * lapped.close);
    // (how the hips are turned on her, undone)
    const level = hips.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(e.root.getWorldQuaternion(new THREE.Quaternion()));
    if (set.case.parent !== hips) (s.cast.free(set.case), hips.add(set.case));
    set.case.position.set(0, LAP.tall, 0).applyQuaternion(drawn).add(LAP.foot).setZ(set.case.position.z - 0.035 * lapped.close).applyQuaternion(level);
    set.case.quaternion.copy(level).multiply(drawn).multiply(UPRIGHT);
  };
  const hold = (s: Show, ease = 0.4) => {
    const e = B(s, 'evelyn');
    lapped.on = true;
    lapped.close = 0;
    lap(s);
    e.reach('R', set.case, { ease });
    e.reach('L', set.case, { ease });
  };
  /** And by its handle, hanging from her hand. */
  const inHand = (s: Show) => {
    const e = B(s, 'evelyn');
    e.reach('L', null, { ease: 0.2 });
    e.reach('R', null, { ease: 0.2 });
    lapped.on = false;
    set.root.attach(set.case);
    e.take('R', set.case, { now: true, keep: hanging });
  };
  /** How a hand of their own lies there: the way its fingers run and the way the back of it faces, as their head has them (x to their left, z out of the face). */
  const lying = (s: Show, who: string, hand: 'L' | 'R', fingers: [number, number, number], back: [number, number, number]) => ((q, h, a, b) => () => {
    s.who[who].actor.flex.getBone('Head').getWorldQuaternion(h);
    return handTurn(hand, a.set(...fingers).applyQuaternion(h), b.set(...back).applyQuaternion(h), q);
  })(new THREE.Quaternion(), new THREE.Quaternion(), vec(), vec());
  /** Lines said one after another, each when the one before is out: who, the words, what else happens as it begins, and the pause after it. No words: a beat that long. */
  type Line = [who: string, text: string, also?: ((s: Show) => void) | null, gap?: number];
  const talk = (s: Show, lines: Line[], then?: () => void, i = 0): void => {
    if (i >= lines.length) return void then?.();
    const [who, text, also, gap = 0.45] = lines[i];
    also?.(s);
    s.wait((text ? s.speak(who, text) : 0) + gap, () => talk(s, lines, then, i + 1));
  };
  /** The lamps as the scene has them: all burning (one of them badly), all out, or the one over the bench alone. */
  let power: 'on' | 'out' | 'one' = 'on', since = 0;
  const hash = (n: number) => ((Math.sin(n * 127.1) * 43758.5453) % 1 + 1) % 1;
  const lamps = (s: Show) => {
    const t = s.time, beat = Math.floor(t * 14);
    set.lamps((i) => {
      if (power === 'out') return 0;
      // one that is on its way out, and the others with a twitch now and then
      const bad = i === 4 ? hash(beat * 0.37 + 1.7) < 0.3 : hash(beat * 0.61 + i * 9.1) < 0.025;
      if (power === 'on') return bad ? 0.25 : 1;
      // coming back on: it catches twice before it holds
      const dt = t - since, lit = dt > 0.9 || (dt > 0.05 && dt < 0.14) || (dt > 0.3 && dt < 0.36) || (dt > 0.62 && dt < 0.72);
      return i === 3 && lit ? 1 : 0;
    });
    set.tick((t % 1.2) / 1.2);
  };

  const begin = (s: Show) => {
    s.cast.reset();
    set.reset();
    for (const p of Object.values(s.who)) {
      const e = p.actor.flex.expression;
      p.actor.flex.gesture(null, { fade: 0 });
      p.actor.flex.object.visible = true;
      e.face = null;
      e.amount = 1;
      e.mood = 'neutral';
    }
    mib = 'man';
    for (const who of Object.keys(eyed)) eyed[who] = null;
    power = 'on';
    B(s, 'marcus').place(LEAN.x, LEAN.z, HALF).stand('Lean', 0);
    B(s, 'evelyn').place(BENCH_X, ST.back + 1.1, 0).sit(set.seat!, { now: true });
    hold(s, 0);
    B(s, 'man').place(14.5, 0.6, -HALF).stand('Stand', 0);
    B(s, 'bare').place(-16.5, -2.1, HALF).stand('Stand', 0);
    hide(s, 'bare', true);
    s.who.marcus.actor.flex.expression.mood = 'bored';
    s.who.evelyn.actor.flex.expression.mood = 'wary';
    for (const m of ['man', 'bare']) s.who[m].actor.flex.expression.mood = 'calm';
    watch(s, 'evelyn', DOWN);
    // the lamps and the clock go on as long as the scene does; a newspaper is blown along the platform
    s.move(LENGTH, () => (lamps(s), lapped.on && lap(s)));
    s.move(9, (u) => {
      const k = u * 9;
      set.paper.position.set(-6 + 7.5 * u, 0.02 + 0.16 * Math.abs(Math.sin(k * 2.1)) * (1 - u), 0.9 - 0.5 * u);
      set.paper.rotation.set(k * 2.1, 0.6 * k, 0.3 * Math.sin(k));
    });
  };

  type Part = (s: Show) => void;
  const part = (steps: [number, Part][]): Part => (s) => steps.forEach(([dt, run]) => (dt > 0 ? s.wait(dt, () => run(s)) : run(s)));

  // ---- 7. the last train ----
  const home: Part = (s) => {
    const e = B(s, 'evelyn'), from = e.at.clone(), yaw = e.yaw;
    talk(s, [
      ['pa', 'Final destination.', (s) => s.cut({ name: 'the doors', from: [1.4, 1.5, -2.2], at: [2.0, 1.2, ST.edge], fov: 40 }), 1.6],
      ['pa', 'Welcome home, Marcus.', null, 0.3],
      ['', '', (s) => (s.cut({ name: 'welcome home', frame: close('marcus', { size: 'face', side: -18 }) }), face(s, 'marcus', 'surprise', 0.5), watch(s, 'marcus', new THREE.Vector3(2, 1.6, ST.track)), s.wait(0.45, () => face(s, 'marcus', 'fear', 0.55))), 1.4],
      // (she steps away from him: backwards, her eyes on him)
      ['', '', (s) => (face(s, 'marcus', 'worried'), s.cut({ name: 'she steps away', from: [3.5, 1.5, -0.7], at: [0.9, 1.25, 0.45], fov: 36 }), watch(s, 'evelyn', 'marcus'), s.move(2.6, (u) => e.lead(from.x - 1.5 * u, from.z + 0.45 * u, yaw))), 1.5],
      ['marcus', 'Evelyn…', (s) => (watch(s, 'marcus', 'evelyn'), B(s, 'marcus').turnTo(B(s, 'evelyn'))), 0.9],
      ['evelyn', "I'm sorry.", (s) => (s.cut({ name: 'sorry', frame: close('evelyn', { size: 'face', side: 14 }) }), face(s, 'evelyn', 'sad', 0.8)), 0.7],
      ['', '', (s) => (s.cut({ name: 'the doors close', from: [1.3, 1.45, -1.6], at: [1.8, 1.2, ST.edge], fov: 36 }), s.move(2.2, (u) => set.doors(1 - u))), 1.2],
      // CUT TO BLACK
      ['', '(a single metallic sound)', (s) => (s.black = 1), 2.4],
    ]);
  };
  const train: Part = part([
    [0, (s) => (s.cut({ name: 'the last train', from: [2.4, 1.45, ST.back - 3.4], at: [1.2, 1.25, ST.track], fov: 52, to: { from: [2.4, 2.55, ST.back - 3.4] }, over: 8 }), s.move(7.5, (u) => set.arrive(TRAIN.stop - 58 * (1 - u) * (1 - u))))],
    [3.2, (s) => (B(s, 'marcus').goTo(1.75, 0.5, { pace: 0.8, straight: true, face: 0 }), B(s, 'evelyn').goTo(0.95, 0.25, { pace: 0.8, straight: true, face: 0 }), watch(s, 'marcus', null), watch(s, 'evelyn', null))],
    [8.2, (s) => s.move(1.5, (u) => set.doors(u))],
    [10.2, (s) => home(s)],
  ]);
  // ---- 6. one lamp ----
  const reveal: Part = (s) => {
    const m = B(s, 'marcus');
    talk(s, [
      ['marcus', 'Did we get it?', (s) => s.cut({ name: 'did we get it', from: [3.5, 0.7, 0.3], at: faceOf('marcus', 0.05), fov: 30 })],
      ['evelyn', 'Yes.', (s) => watch(s, 'evelyn', 'marcus')],
      // (his hand comes down off his jaw before he gets up)
      ['marcus', 'Good.', () => m.reach('R', null, { ease: 0.45 }), 0.5],
      // (up from the floor, and the back of a hand across his lip)
      ['', '', (s) => (s.cut({ name: 'he gets up', from: [3.9, 1.3, 0.9], at: [2.1, 1.05, -1.6], fov: 38 }), m.stand('Idle'), m.play('GetUp', { at: 0.62, then: () => wipe(s) })), 3.4],
      ['marcus', "What's inside?", (s) => (watch(s, 'marcus', 'evelyn'), m.turnTo(B(s, 'evelyn')))],
      ['', '', (s) => (s.cut({ name: 'a long pause', frame: close('evelyn', { size: 'face', side: 16 }) }), face(s, 'evelyn', 'worried', 0.6)), 2.2],
      ['evelyn', "You really don't want to know."],
      ['', '', (s) => (s.cut({ name: 'he stares', frame: close('marcus', { size: 'face', side: -14 }) }), face(s, 'marcus', 'doubt', 0.7)), 1.5],
      ['marcus', 'I hate when people say that.', null, 0.5],
      // (a rumble: both turn to the tunnel)
      ['', '(a low rumble, growing)', (s) => (s.cut({ name: 'the tunnel', from: [1.3, 1.5, 1.35], at: [2.2, 1.35, -1.5], fov: 40 }), face(s, 'marcus', null), face(s, 'evelyn', null), watch(s, 'marcus', TUNNEL), watch(s, 'evelyn', TUNNEL), m.turnTo(-HALF), B(s, 'evelyn').turnTo(-HALF)), 2.0],
    ], () => train(s));
  };
  const wipe = (s: Show) => {
    const m = B(s, 'marcus');
    face(s, 'marcus', 'wince', 0.7);
    // (the back of the hand to the lip, its fingers across the mouth, and drawn along it in one move)
    let dx = 0.01;
    const done = () => (m.reach('R', null, { ease: 0.45 }), face(s, 'marcus', null));
    m.reach('R', onFace(s, 'marcus', 0.55, () => dx, 0.05), { ease: 0.35, grasp: false, pole: UNDER_IT, turn: lying(s, 'marcus', 'R', [0.8, 0.55, 0.1], [0, 0.2, -1]), then: () => s.move(0.55, (u) => (dx = 0.01 - 0.07 * u), done) });
  };
  // ---- 5. dark ----
  const dark: Part = part([
    // the lamps go, and what is heard is all there is; meanwhile everyone is put where the one lamp will find them
    [0, (s) => {
      power = 'out';
      s.black = 1;
      s.cut({ name: 'the dark', from: [4.7, 1.35, 1.3], at: [2.1, 0.85, -1.6], fov: 40 });
      const m = B(s, 'marcus'), e = B(s, 'evelyn');
      for (const who of ['man', 'bare']) (hide(s, who, true), B(s, who).halt().place(who === 'man' ? -15.5 : -16.5, -2.1, HALF).stand('Stand', 0));
      m.halt().place(2.6, -1.55, 0.3).stand('SitGround', 0);
      // (a hand to his jaw: the palm on it, the fingers up along the cheek)
      m.reach('R', onFace(s, 'marcus', 0.6, -0.09, -0.01), { ease: 0, grasp: false, pole: UNDER_IT, turn: lying(s, 'marcus', 'R', [-0.15, 0.95, -0.25], [-0.85, 0, 0.5]) });
      watch(s, 'marcus', 'evelyn');
      face(s, 'marcus', 'pain', 0.8);
      e.halt().place(1.7, -1.45, 0.7).stand('Idle', 0);
      inHand(s);
      watch(s, 'evelyn', DOWN);
      face(s, 'evelyn', 'wary');
      s.speak('', '(something heavy, and the bench)', 1.3);
    }],
    [1.5, (s) => s.speak('', '(somebody gasps)', 1.0)],
    [2.7, (s) => s.speak('', '(metal scrapes on concrete)', 1.5)],
    // one lamp comes back
    [5.4, (s) => ((power = 'one'), (since = s.time), (s.black = 0), s.cut({ name: 'one lamp', from: [4.7, 1.35, 1.3], at: [2.1, 0.85, -1.6], fov: 40, to: { from: [4.0, 1.25, 0.95] }, over: 6 }))],
    [7.6, (s) => reveal(s)],
  ]);
  // ---- 4. the fight ----
  const tackle: Part = (s) => {
    const m = B(s, 'marcus'), x = B(s, mib), way = vec().subVectors(x.at, m.at).setY(0), far = way.length() - 0.95 * (m.flexoid.rig.K / 0.9632);
    face(s, 'marcus', 'effort');
    s.cut({ name: 'the tackle', from: [0.9, 1.0, 0.7], at: faceOf(mib, -0.45), fov: 46, shake: 0.09, lag: 0.08 });
    // a run of a step or two, and into him with all he has: the other goes over backwards, and the bench is behind him
    m.goTo(m.at.x + (way.x / way.length()) * far, m.at.z + (way.z / way.length()) * far, { pace: 'Run', straight: true, then: () => {
      m.play('Tackle');
      s.wait(0.48, () => (x.play('Knockdown'), face(s, mib, 'shock')));
      s.wait(0.84, () => dark(s));
    } });
  };
  const clang: Part = part([
    // the case is out of her hand, and goes spinning for the edge: slowly, for as long as it takes to see it
    [0, (s) => {
      const from = set.case.getWorldPosition(vec()), to = new THREE.Vector3(4.7, 0.05, ST.edge - 0.16), turn = set.case.rotation.clone();
      s.speak('', '(CLANG)', 1.0);
      s.slow(0.3, 0.45);
      B(s, mib).point('R', null, { ease: 0.2 });
      B(s, mib).play('StaggerSide', { mirror: true });
      face(s, mib, 'pain');
      s.cast.free(set.case);
      set.root.attach(set.case);
      s.move(2.3, (u) => {
        const k = 1 - (1 - u) * (1 - u), fall = Math.min(1, u * 5);
        set.case.position.lerpVectors(from, to, k).setY(THREE.MathUtils.lerp(from.y, 0.05, fall * fall) + 0.1 * Math.sin(Math.min(1, u * 5) * Math.PI));
        set.case.rotation.set(THREE.MathUtils.lerp(turn.x, 0, fall), turn.y + 9 * k, THREE.MathUtils.lerp(turn.z, HALF, fall));
      });
    }],
    [0.2, (s) => s.cut({ name: 'the case', from: [5.5, 0.09, ST.edge - 0.3], at: () => set.case.getWorldPosition(vec()), fov: 40, lag: 0.1, shake: 0.02 })],
    [0.35, (s) => (face(s, 'evelyn', 'fear'), B(s, 'evelyn').goTo(0.1, -1.7, { pace: 'Run', straight: true, face: B(s, mib) }), B(s, 'marcus').turnTo(B(s, mib)))],
    // he has seen where it went, and turns to go after it: into the one who is coming at him
    [1.4, (s) => (face(s, mib, 'angry'), watch(s, mib, set.case), B(s, mib).turnTo(set.case))],
    [1.75, (s) => tackle(s)],
  ]);
  const swing: Part = part([
    [0, (s) => (face(s, 'evelyn', 'effort'), B(s, 'evelyn').play('Attack'), s.cut({ name: 'the swing', from: [0.5, 1.45, 0.3], at: faceOf(mib, -0.3), fov: 42, shake: 0.06, lag: 0.1 }))],
    [0.54, (s) => clang(s)],
  ]);
  const fight: Part = (s) => {
    const m = B(s, 'marcus'), e = B(s, 'evelyn'), x = B(s, mib), fist = vec();
    let up = false, there = false;
    const meet = () => up && there && swing(s);
    // a blow without a word: he is under it before it is there, his gloves let fall, and it finds the tiles behind him
    s.cut({ name: 'the punch', from: [2.3, 1.55, 2.5], at: [3.3, 1.45, -0.4], fov: 40, to: { at: [3.9, 1.4, -0.4] }, over: 0.3, shake: 0.07 });
    x.play('Duck');
    drop(s);
    face(s, 'marcus', 'angry');
    s.wait(0.11, () => m.play('Punch'));
    s.wait(0.35, () => {
      m.reach('R', s.who.marcus.actor.flex.grips.R.getWorldPosition(fist).setX(TILES - 0.05), { ease: 0.03, grasp: false });
      s.speak('', '(CRACK)', 0.8);
      s.cut({ name: 'the tiles', from: [3.3, 1.85, 0.6], at: [TILES - 0.12, fist.y + 0.02, PILLAR.z], fov: 22, shake: 0.04 });
      face(s, 'marcus', 'pain');
      face(s, mib, 'smug');
    });
    // he backs off it with his hand to him; the other has seen where the case is, and goes past him for it
    s.wait(0.95, () => (m.reach('R', null, { ease: 0.3 }), m.goTo(BACK.x, BACK.z, { straight: true, face: x, facing: true }), watch(s, 'marcus', mib), face(s, 'marcus', 'wince')));
    s.wait(1.2, () => {
      watch(s, mib, set.case);
      s.cut({ name: 'he goes for it', from: [0.4, 1.5, 0.9], at: [2.0, 1.2, -1.5], fov: 46, shake: 0.05 });
      x.goTo(GRAB.x, GRAB.z, { pace: 1.8, straight: true, face: e, then: () => (x.point('R', set.case, { hand: 'open', palm: 'in', ease: 0.35 }), (there = true), meet()) });
    });
    // she is up off the bench, the case come up with her as she bows to rise, and has it by its handle
    watch(s, 'evelyn', mib);
    lapped.on = false;
    e.flexoid.getBone('Chest').attach(set.case);
    e.rise({ then: () => {
      set.root.attach(set.case);
      e.reach('L', null, { ease: 0.25 });
      e.take('R', set.case, { ease: 0.22, then: () => e.turnTo(x, () => ((up = true), meet())) });
    } });
  };
  /** His gloves fall where he stood. */
  const drop = (s: Show) => {
    const from = set.gloves.getWorldPosition(vec()), turn = set.gloves.getWorldQuaternion(new THREE.Quaternion()), flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.7, HALF));
    s.cast.free(set.gloves);
    set.root.attach(set.gloves);
    s.move(0.42, (u) => (set.gloves.position.set(from.x - 0.08 * u, THREE.MathUtils.lerp(from.y, 0.02, u * u), from.z + 0.2 * u), set.gloves.quaternion.slerpQuaternions(turn, flat, u)));
  };
  // ---- 3. the one who has come for it ----
  let said = false, near = false;
  /** Between someone's hands, and a little over them. */
  const hands = (who: () => string, up = 0): Place => ((o, r) => (s: Show) => ((g) => g.L.getWorldPosition(o).lerp(g.R.getWorldPosition(r), 0.5).setY(o.y + up))(s.who[who()].actor.flex.grips))(vec(), vec());
  const gloves: Part = part([
    // finger by finger, as one who has all night: seen begun, his hand held up and a fingertip at a time tugged loose
    [0, (s) => (s.cut({ name: 'the gloves', from: [2.72, 1.42, 0.15], at: hands(() => mib, 0.1), fov: 24, lag: 0.3 }), gesture(s, mib, 'GlovesOff'), watch(s, mib, null))],
    // (the cut away, as the first is drawn off, is where one man's hands become the other's: the same clip, further on)
    [1.74, (s) => (s.cut(eve(HIS, 30, 'she watches', -0.1)), face(s, 'evelyn', 'fear', 0.5))],
    [2.0, (s) => {
      const was = B(s, 'man'), now = B(s, 'bare');
      now.place(STOP.x, STOP.z, was.yaw).stand('Stand', 0);
      hide(s, 'bare', false);
      hide(s, 'man', true);
      gesture(s, 'man', null, { fade: 0 });
      was.place(-15.5, -2.1, HALF);
      mib = 'bare';
      for (const who of Object.keys(eyed)) if (eyed[who] === 'man') watch(s, who, 'bare');
      now.take('L', set.gloves, { now: true, keep: hanging });
      const off = gesture(s, mib, 'GlovesOff', { fade: 0 });
      if (off) off.time = 2.3;
    }],
    // and seen done: the second comes off in the hand that has the first, and the hand out of it is bare
    [2.72, (s) => s.cut({ name: 'bare hands', from: [2.72, 1.42, 0.15], at: hands(() => mib, -0.05), fov: 25, lag: 0.3 })],
    [3.9, (s) => (watch(s, mib, 'evelyn'), face(s, mib, 'smile', 0.6))],
  ]);
  let told = false, came = false;
  // (over his shoulder who waits: the other stops three metres off, and smiles)
  const confront: Part = (s) => (s.cut({ name: 'good evening', frame: past('marcus', 'man') }), watch(s, 'man', 'marcus'), (told = true), came && greet(s));
  const greet: Part = (s) => {
    const m = B(s, 'marcus');
    said = near = false;
    talk(s, [
      ['', '', (s) => face(s, 'man', 'smile', 0.7), 1.1],
      ['man', 'Good evening, Marcus.'],
      ['marcus', "It's actually been a terrible evening.", (s) => s.cut({ name: 'a terrible evening', frame: close('marcus', { size: 'bust', side: -20 }) })],
      ['man', "I'm here for the case.", (s) => (s.cut({ name: 'the case, please', frame: close('man', { size: 'bust', side: 16 }) }), watch(s, 'man', 'evelyn'))],
      ['', '', (s) => (s.cut(eve(HIS, 34, 'she holds it', -0.2)), s.move(0.6, (u) => (lapped.close = u)), face(s, 'evelyn', 'fear', 0.6), watch(s, 'evelyn', 'man')), 1.0],
      ['evelyn', 'You told me nobody else would be coming.'],
      ['man', 'I lied.', (s) => s.cut({ name: 'I lied', frame: close('man', { size: 'face', side: 10 }) }), 1.2],
      ['marcus', "At least he's honest about that.", (s) => (s.cut({ name: 'honest', frame: close('marcus', { size: 'bust', side: -20 }) }), watch(s, 'marcus', 'evelyn'), face(s, 'marcus', 'smug', 0.5)), 0.6],
      ['', '', (s) => (watch(s, 'marcus', 'man'), face(s, 'marcus', null), gloves(s)), 4.0],
      ['bare', 'Give me the case, Evelyn. We can all go home.', (s) => s.cut({ name: 'go home', from: [2.3, 1.45, -1.5], at: faceOf('bare', -0.2), fov: 26 })],
      ['evelyn', "You killed three people for what's inside.", (s) => (s.cut(eve(HIS, 30, 'three people', -0.1)), face(s, 'evelyn', 'angry', 0.6))],
      ['bare', 'Four, actually.', (s) => (s.cut({ name: 'four', frame: close('bare', { size: 'face', side: 10 }) }), face(s, 'bare', 'smile', 0.5)), 1.5],
      // (he strolls up as he says it, and is within a blow when it is said)
      ['marcus', 'You really need to work on your customer service.', (s) => (s.cut({ name: 'customer service', from: [1.6, 1.45, 2.3], at: [2.6, 1.3, -0.4], fov: 42, to: { from: [2.3, 1.45, 2.4], at: [3.3, 1.35, -0.4] }, over: 2.6, shake: 0.02 }), watch(s, 'bare', 'marcus'), face(s, 'marcus', 'smile', 0.4), m.goTo(BLOW.x, BLOW.z, { pace: 1.1, straight: true, face: HALF, then: () => ((near = true), said && fight(s)) })), 0.25],
    ], () => ((said = true), near && fight(s)));
  };
  const arrival: Part = (s) => {
    const m = B(s, 'marcus'), x = B(s, 'man'), feet: Place = ((o) => () => o.copy(x.at).setY(0.14))(vec()), low: Place = ((o) => () => o.copy(x.at).add(vec().set(-2.0, 0.07, 0.25)))(vec());
    told = came = false;
    s.speak('', '(steps, far down the platform. Slow. Coming nearer.)', 2.4);
    s.cut({ name: 'the shoes', from: low, at: feet, fov: 34, lag: 0 });
    // as far as the lamp that is going, and there he stands to be looked at
    x.goTo(UNDER.x, UNDER.z, { pace: 1.05, straight: true, face: -HALF });
    s.wait(4.2, () => talk(s, [
      ['', '', (s) => (s.cut({ name: 'he sees', frame: close('marcus', { size: 'face', side: -24 }) }), face(s, 'marcus', 'wary')), 1.3],
      ['marcus', 'We have a problem.', (s) => (s.cut({ name: 'a problem', from: [2.7, 1.5, 0.7], at: [0.7, 1.52, -0.35], fov: 30 }), m.stand('Idle'), m.goTo(OFF.x, OFF.z, { straight: true, face: HALF }))],
      ['evelyn', 'How big?', (s) => (s.cut(eve(OURS, 32, 'how big', -0.12)), watch(s, 'evelyn', 'marcus'))],
      ['marcus', 'Bald.', (s) => s.cut({ name: 'bald', from: [4.6, 1.72, 1.15], at: faceOf('man', -0.04), fov: 19 }), 0.5],
      // (she shuts her eyes on it; and he comes on)
      ['', '', (s) => (s.cut(eve(OURS, 21, 'oh')), face(s, 'evelyn', 'asleep'), watch(s, 'evelyn', null), x.goTo(HALT.x, HALT.z, { pace: 1.05, face: -HALF, then: () => ((came = true), told && greet(s)) })), 0.8],
      ['evelyn', "Oh, for God's sake.", (s) => face(s, 'evelyn', 'tired', 0.7), 0.3],
      ['', '', (s) => (face(s, 'evelyn', 'wary'), watch(s, 'evelyn', 'man'), watch(s, 'marcus', 'man')), 0],
    ], () => confront(s)));
  };
  // ---- 2. two who wait ----
  const wait: Part = (s) => {
    talk(s, [
      // (he is found behind his pillar, with his eyes on his watch)
      ['', '', (s) => (s.cut({ name: 'the pillar', from: [-1.7, 1.45, 2.9], at: [0.5, 1.3, -0.5], fov: 36, to: { from: [2.5, 1.45, 3.3], at: [0.9, 1.2, -1.3] }, over: 4.5 }), s.wait(1.4, () => (gesture(s, 'marcus', 'CheckWatch'), watch(s, 'marcus', wrist(s, 'marcus'), true))), s.wait(3.7, () => watch(s, 'marcus', null))), 5.2],
      ['marcus', "You're late."],
      ['evelyn', "I'm three minutes early.", (s) => watch(s, 'evelyn', 'marcus')],
      ['marcus', "That's what makes it late.", (s) => (s.cut({ name: 'late', frame: close('marcus', { size: 'bust', side: -30 }) })), 0.3],
      // (she looks at him, and is not impressed)
      ['', '', (s) => (s.cut(eve(OURS, 32, 'unimpressed', -0.12)), face(s, 'evelyn', 'bored')), 1.4],
      ['evelyn', 'Do you always talk this much?'],
      ['marcus', "Only when I'm nervous.", (s) => (s.cut({ name: 'nervous', frame: close('marcus', { size: 'bust', side: -30 }) }), watch(s, 'marcus', 'evelyn'))],
      ['evelyn', 'Are you nervous?', (s) => (s.cut(eve(OURS, 32, 'are you', -0.12)), face(s, 'evelyn', 'curious', 0.6)), 0.3],
      // (he looks down the platform)
      ['', '', (s) => (s.cut({ name: 'down the platform', from: [3.3, 1.5, 0.45], at: faceOf('marcus', -0.08), fov: 30 }), watch(s, 'marcus', DOWN), face(s, 'evelyn', 'wary')), 1.5],
      ['marcus', 'Not yet.', null, 0.7],
    ], () => arrival(s));
  };

  // ---- 1. the station ----
  const sheet: Cue[] = [
    shot(0, { name: 'the station', from: [-1.5, 1.75, 7.3], at: [0.9, 1.3, -0.8], fov: 44, to: { from: [-1.0, 1.6, 4.9] }, over: 7.4 }),
    say(1.8, 'pa', 'The last train is approaching platform two. Please stand clear.'),
    say(5.6, '', '(the voice breaks up, and is gone)', 1.4),
    at(7.4, (s) => wait(s)),
  ];
  const furnish = (players: Record<string, Player>) => void set.bench(players.evelyn.actor.flex.contacts('Sit')!, BENCH_X);
  return { length: LENGTH, sheet, begin, furnish };
}
