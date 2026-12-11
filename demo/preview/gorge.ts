// A scene at a toll bridge over a gorge: a small keeper, a traveller who pays, and a very large one who will not.
// It is here for what a scene asks of a place that is not level and does not stay as it is: a narrow way with
// nothing beside it, two hands on a lever that moves, a piece of the ground that goes, and a body that falls.
import * as THREE from 'three';
import type { ClipName, FaceName, FlexoidConfig, GestureOptions, Sight } from '../../src';
import { handled } from '../../src';
import { at, Cue, Place, say, shot, Show } from './cues';
import type { Staged } from './scenes';
import { box, cyl, floor, group, lit, mat, StageSet } from './set';

export const GORGE_CAST: Record<string, FlexoidConfig> = {
  // the keeper: small, old, and not in a hurry
  wren: { age: 'elder', features: 'fine', build: 'slight', frame: 'feminine', body: { height: 1.5 }, colors: { skin: '#d9b494', hair: '#c9c6be', eyes: '#4a5a4a' }, face: { lines: 'heavy' }, parts: { hair: 'bun', hat: { id: 'kerchief', colors: { main: '#8a3b2f' } }, top: { id: 'peasant', colors: { main: '#8a7a5e' } }, bottom: { id: 'longskirt', colors: { main: '#4f4a40' } }, boots: 'clogs', cape: { id: 'shawl', colors: { main: '#5a6a58' } }, hip: 'keys', harness: 'waistapron' } },
  // a pedlar who has crossed before
  tam: { features: 'long', build: 'average', body: { height: 1.74 }, colors: { skin: '#c99a72', hair: '#4a3626', eyes: '#3a2a20' }, face: { stubble: 'light' }, parts: { hair: 'short', hat: 'straw', top: { id: 'tunic', colors: { main: '#6a7f8a' } }, bottom: { id: 'breeches', colors: { main: '#5a4a38' } }, boots: 'wrapped', back: 'backpack', neck: 'bandana' } },
  // a sellsword who has never paid for anything
  gord: { features: 'heavy', build: 'heavy', body: { height: 2.15 }, colors: { skin: '#b98a66', hair: '#3a2a1e', eyes: '#4a3a2a' }, face: { brows: 'thick', lines: 'heavy' }, parts: { hair: 'long', beard: 'full', hat: 'viking', top: { id: 'hauberk' }, bottom: { id: 'breeches', colors: { main: '#3f3a34' } }, boots: 'fur', cape: 'furcloak', back: 'axe', arms: 'bracer', belt: 'heavy' } },
};
export const GORGE_NAMES: Record<string, string> = { wren: 'Wren', tam: 'Tam', gord: 'Gord', gorge: 'Far below' };

/** The bridge: half its length, its width, how deep the gorge is, and the leaf that drops (from where to where along it). */
export const SPAN = { half: 3.5, wide: 1.6, deep: -9, leaf: [0.25, 2.0] as const };
/** The lever by the bridge head: where its foot is, how long it is, and how it leans before and after (radians, towards the bridge). */
const LEVER = { x: -4.0, z: -1.15, long: 0.95, from: 0.17, to: -0.12 };
/** The top of the till the tolls go in. */
const TILL = new THREE.Vector3(-5.5, 1.21, -1.0);

const ROCK = mat('#5d5560'), ROCKDARK = mat('#3f3a46'), GRASS = mat('#6a7354'), PLANK = mat('#8a6a48'), BEAM = mat('#5e4630'), ROPE = mat('#b7a47c'), IRON = mat('#3a3d42', 0.5, 0.6), HUT = mat('#7a6650'), THATCH = mat('#9a8450'), LEATHER = mat('#7a4a2a');
const MIST = new THREE.MeshBasicMaterial({ color: '#a892a8', transparent: true, opacity: 0.5, depthWrite: false });

export class Gorge extends StageSet {
  /** The leaf of the bridge, hung by the edge nearer the keeper; the lever that lets it go; and the pedlar's toll. */
  readonly leaf = group();
  readonly lever = group();
  readonly grip = group();
  readonly purse = group();
  /** The leaf is down: there is nothing to stand on where it was. */
  open = false;

  constructor() {
    super();
    const S = SPAN, root = this.root, top = -0.03;
    this.sky = '#8a6f86';
    this.light = 0.8;
    // nothing under the bridge but the bridge; and to whoever is down in the gorge its sides are walls
    this.ground = { ground: (x, z, from) => (from !== undefined && from < -0.6 ? S.deep : Math.abs(x) >= S.half || (Math.abs(z) <= S.wide / 2 && !(this.open && x > S.leaf[0] && x < S.leaf[1])) ? 0 : S.deep) };
    for (const sx of [-1, 1]) {
      // the two sides of the gorge, grass on top, and a ledge of darker rock under each
      const bank = box(ROCK, 30, 14, 90, sx * (S.half + 15), -7, 0), turf = floor(GRASS, 30, 90, sx * (S.half + 15), 0.002, 0), ledge = box(ROCKDARK, 1.2, 6, 90, sx * (S.half - 0.4), -9, 0);
      root.add(bank, turf, ledge);
      // two beams the length of it, and its posts and ropes
      root.add(box(BEAM, S.half * 2 + 0.6, 0.16, 0.14, 0, top - 0.14, sx * (S.wide / 2 - 0.2)));
      for (let x = -S.half; x <= S.half + 0.01; x += 1.75) root.add(cyl(BEAM, 0.045, 0.055, 1.1, x, 0.5, sx * (S.wide / 2 + 0.02), 8));
      for (const y of [0.55, 0.98]) root.add(box(ROPE, S.half * 2, 0.03, 0.03, 0, y, sx * (S.wide / 2 + 0.02)));
    }
    // mist in the gorge: what falls is gone before it is down
    for (const [y, o] of [[-2.6, 0.16], [-3.4, 0.22], [-4.2, 0.3], [-5.0, 0.4], [-5.8, 0.55], [-6.6, 0.9]] as const) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(S.half * 2 + 1.4, 90), MIST.clone());
      (m.material as THREE.MeshBasicMaterial).opacity = o;
      m.rotation.x = -Math.PI / 2;
      m.position.y = y;
      m.userData.noInk = true;
      root.add(m);
    }
    // the planks: those of the leaf hang on it, by the edge nearer the keeper
    this.leaf.position.set(S.leaf[0], 0, 0);
    for (let x = -S.half + 0.125; x < S.half; x += 0.25) {
      const mine = x > S.leaf[0] && x < S.leaf[1], plank = box(PLANK, 0.22, 0.06, S.wide, mine ? x - S.leaf[0] : x, top, 0);
      (mine ? this.leaf : root).add(plank);
    }
    this.leaf.add(box(IRON, 0.05, 0.05, S.wide + 0.1, 0.02, top - 0.05, 0));
    // the lever: an iron bar in a block, its grip at the top
    const L = LEVER;
    this.grip.position.y = L.long;
    this.lever.add(cyl(IRON, 0.022, 0.028, L.long, 0, L.long / 2, 0, 8), this.grip.add(cyl(LEATHER, 0.03, 0.03, 0.2, 0, 0, 0, 8)));
    this.lever.position.set(L.x, 0.14, L.z);
    root.add(this.leaf, this.lever, box(BEAM, 0.3, 0.28, 0.24, L.x, 0.14, L.z), box(IRON, 0.02, 0.02, 1.2, L.x + 0.1, 0.04, L.z + 0.6));
    this.solid(L.x, L.z, 0.3, 0.3, 0.24);
    // the keeper's hut, its lamp, the till on its post, and the board that says what it costs: two coppers
    const hut = { x: -7.2, z: -2.6 };
    root.add(
      box(HUT, 2.4, 2.0, 2.2, hut.x, 1.0, hut.z),
      box(THATCH, 2.9, 0.5, 2.7, hut.x, 2.2, hut.z),
      box(THATCH, 2.0, 0.4, 1.9, hut.x, 2.6, hut.z),
      box(lit('#f2b25a', 0.9), 0.6, 0.5, 0.04, hut.x + 0.3, 1.3, hut.z + 1.12),
      box(BEAM, 0.8, 1.7, 0.05, hut.x - 0.7, 0.85, hut.z + 1.12),
      cyl(BEAM, 0.05, 0.06, 1.0, TILL.x, 0.5, TILL.z, 8),
      box(BEAM, 0.34, 0.2, 0.26, TILL.x, 1.08, TILL.z),
      box(IRON, 0.36, 0.03, 0.28, TILL.x, 1.19, TILL.z),
      cyl(BEAM, 0.05, 0.06, 2.2, -4.9, 1.1, -2.4, 8),
      box(PLANK, 0.7, 0.5, 0.05, -4.9, 1.9, -2.4),
    );
    for (const dx of [-0.15, 0.15]) root.add(cyl(mat('#b8703a', 0.4, 0.7), 0.1, 0.1, 0.02, -4.9 + dx, 1.9, -2.36, 14).rotateX(Math.PI / 2));
    this.solid(hut.x, hut.z, 2.4, 2.0, 2.2);
    this.solid(TILL.x, TILL.z, 0.34, 1.2, 0.26);
    // a purse with two coppers in it, held by its neck
    this.purse.add(cyl(LEATHER, 0.012, 0.03, 0.05, 0, -0.035, 0, 8), cyl(ROPE, 0.014, 0.014, 0.012, 0, -0.008, 0, 8));
    handled(this.purse, { grasps: [{ handle: [0, 0, 0], thick: 0.02, either: true, round: true }], base: [0, -0.06, 0] });
    this.home(this.purse, root, new THREE.Vector3(TILL.x, TILL.y + 0.06, TILL.z));
    this.reset();
  }

  /** The lever as far over as `u` of its throw, and the leaf as far down as `v` of its fall. */
  throw(u: number, v = 0): void {
    this.lever.rotation.z = -(LEVER.from + (LEVER.to - LEVER.from) * u);
    this.leaf.rotation.z = -1.5 * v;
  }

  override reset(): void {
    super.reset();
    this.open = false;
    this.throw(0);
  }
}

const HALF = Math.PI / 2;
const vec = () => new THREE.Vector3();
const eyes = (who: string, up = 0): Place => ((o) => (s: Show) => s.who[who].body.eyes(o).setY(o.y + up))(vec());

export function gorge(set: Gorge): Staged {
  const B = (s: Show, who: string) => s.who[who].body;
  const face = (s: Show, who: string, name: FaceName | null, amount = 1) => ((e) => ((e.face = name), (e.amount = amount)))(s.who[who].actor.flex.expression);
  const gesture = (s: Show, who: string, name: ClipName | null, opts: GestureOptions & { mirror?: boolean; then?: () => void } = {}) => B(s, who).gesture(name, opts);
  const watch = (s: Show, who: string, on: Sight | string | null, firm = false) => B(s, who).watch(typeof on === 'string' ? B(s, on) : on, { firm });
  /** Where the keeper stands at her lever, and where on the bridge the big one is stopped: on the leaf. */
  const POST = { x: LEVER.x - 0.3, z: LEVER.z }, STOP = 1.15;

  const begin = (s: Show) => {
    s.cast.reset();
    set.reset();
    for (const p of Object.values(s.who)) {
      const e = p.actor.flex.expression;
      p.actor.flex.gesture(null, { fade: 0 });
      p.actor.flex.object.visible = true;
      e.face = null;
      e.amount = 1;
    }
    B(s, 'wren').place(POST.x, POST.z, HALF).stand('HandsClasped', 0);
    B(s, 'tam').place(2.0, 0, -HALF);
    B(s, 'gord').place(10.5, 0.1, -HALF).stand('Idle', 0);
    B(s, 'tam').take('R', set.purse, { now: true });
    s.who.wren.actor.flex.expression.mood = 'calm';
    s.who.gord.actor.flex.expression.mood = 'stern';
    watch(s, 'wren', 'tam');
    // what falls is told of as it goes, and when it is down
    s.hear((e, who) => who === 'gord' && (e.kind === 'fell' ? fallen(s) : e.kind === 'landed' && down(s)));
  };

  type Part = (s: Show) => void;
  const part = (steps: [number, Part][]): Part => (s) => steps.forEach(([dt, run]) => (dt > 0 ? s.wait(dt, () => run(s)) : run(s)));

  // ---- 4. after ----
  const down: Part = part([
    [0, (s) => ((s.who.gord.actor.flex.object.visible = false), s.speak('gorge', '(a splash, a long way down)', 1.6))],
    [0.5, (s) => (B(s, 'wren').reach('L', null, { ease: 0.5 }), B(s, 'wren').reach('R', null, { ease: 0.5 }), watch(s, 'wren', null), face(s, 'wren', null))],
    [1.0, (s) => (s.cut({ name: 'she looks', from: [-0.6, 1.5, 3.6], at: [-2.2, 0.7, 0], fov: 38 }), B(s, 'wren').goTo(-1.3, 0, { face: HALF, then: () => after(s) }))],
  ]);
  const after: Part = part([
    [0.2, (s) => (watch(s, 'wren', new THREE.Vector3(1.1, -6, 0)), B(s, 'wren').stand('HandsOnHips'))],
    [1.0, (s) => (s.speak('wren', "He'll climb out by spring. They always do."), s.cut({ name: 'down there', from: [-3.9, 2.5, 0.1], at: [1.1, -1.2, 0], fov: 42 }))],
    [4.2, (s) => (s.cut({ name: 'next', from: [0.6, 1.25, 2.0], at: eyes('wren', -0.12), fov: 30 }), watch(s, 'wren', new THREE.Vector3(9, 1.4, 0)), face(s, 'wren', 'smile', 0.6))],
    [5.2, (s) => (s.speak('wren', 'Next!'), B(s, 'wren').stand('HandsClasped'), gesture(s, 'wren', 'Beckon'))],
    // (and the leaf is wound up again)
    [6.0, (s) => s.move(1.6, (u) => set.throw(1 - u, 1 - u), () => (set.open = false))],
  ]);
  // ---- 3. the bridge collects ----
  const fallen: Part = part([
    [0, (s) => (s.cut({ name: 'he goes', from: [1.6, 0.9, 6.2], at: [1.1, -1.2, 0], fov: 44 }), face(s, 'gord', 'surprise'), watch(s, 'wren', 'gord'))],
    [0.25, (s) => s.speak('gord', 'Oh.', 0.8)],
  ]);
  const pull: Part = (s) => {
    const wren = B(s, 'wren');
    let on = 0;
    // both hands on it, then it is thrown: the hands go with the grip, and the leaf goes when the bar is over
    const thrown = () => ++on === 2 && s.wait(0.25, () => (face(s, 'wren', 'effort'), s.move(0.4, (u) => set.throw(u * u), () => ((set.open = true), s.move(0.45, (v) => set.throw(1, v * v))))));
    s.cut({ name: 'the lever', from: [-3.2, 1.25, -3.6], at: [-4.2, 0.95, -1.15], fov: 34 });
    wren.reach('R', set.grip, { ease: 0.5, then: thrown });
    wren.reach('L', set.grip, { ease: 0.55, then: thrown });
    watch(s, 'wren', set.grip);
  };
  const refuse: Part = part([
    [0.3, (s) => (B(s, 'gord').stand('ArmsCrossed'), s.cut({ name: 'the big one', from: [-1.2, 0.7, 0.45], at: eyes('gord', -0.4), fov: 42 }))],
    [1.0, (s) => (s.speak('gord', "I don't pay tolls."), watch(s, 'gord', 'wren'))],
    [3.2, (s) => (s.cut({ name: 'everybody pays', from: [-2.6, 1.3, 1.6], at: eyes('wren', -0.1), fov: 28 }), s.speak('wren', 'Everybody pays.'), gesture(s, 'wren', null))],
    [5.4, (s) => (s.cut({ name: 'who collects', from: [-3.4, 1.4, 0.4], at: eyes('gord', -0.25), fov: 22 }), s.speak('gord', 'And who collects? You?'), B(s, 'gord').stand('HandsOnHips'), gesture(s, 'gord', 'Laugh', { loop: true }), face(s, 'gord', 'laugh'))],
    [8.0, (s) => (s.cut({ name: 'the bridge does', from: [-2.6, 1.3, 1.6], at: eyes('wren', -0.1), fov: 28 }), s.speak('wren', 'No. The bridge does.'), face(s, 'wren', 'smile', 0.5))],
    [9.6, (s) => pull(s)],
  ]);
  // ---- 2. one who will not ----
  const comes: Part = part([
    [0, (s) => (B(s, 'gord').goTo(STOP, 0, { straight: true, face: -HALF, then: () => refuse(s) }), s.cut({ name: 'somebody big', from: [-3.2, 1.1, 0.25], at: eyes('gord', -0.55), fov: 24 }))],
    [0.6, (s) => (watch(s, 'wren', 'gord'), face(s, 'wren', null))],
    [4.2, (s) => (s.speak('wren', "Toll's two coppers."), gesture(s, 'wren', 'Halt', { hold: 0.8 }))],
  ]);
  // ---- 1. one who pays ----
  const paid: Part = part([
    [0.4, (s) => (s.speak('wren', 'And mind the fourth plank.'), B(s, 'tam').goTo(-11, 0.6, { straight: true }), watch(s, 'tam', null), watch(s, 'wren', 'tam'))],
    // (into the till with it, and back to her lever)
    [0.5, (s) => {
      const wren = B(s, 'wren'), back = () => wren.goTo(POST.x, POST.z, { face: HALF });
      wren.goTo(TILL.x + 0.08, TILL.z + 0.4, { straight: true, face: TILL, then: () => wren.put(wren.flexoid.holding('L') ? 'L' : 'R', TILL, { ease: 0.6, then: back, fail: back }) });
    }],
    [3.0, (s) => comes(s)],
  ]);
  const pays: Part = part([
    [0, (s) => (s.cut({ name: 'the toll', from: [-4.75, 1.3, 3.4], at: [-4.75, 1.0, 0.2], fov: 34 }), s.speak('tam', 'Two? It was one last year.'), watch(s, 'tam', 'wren'))],
    [2.4, (s) => (s.speak('wren', 'Last year it was a worse bridge.'), gesture(s, 'wren', 'Shrug'))],
    [4.8, (s) => (gesture(s, 'tam', 'Nod'), B(s, 'tam').give('R', B(s, 'wren'), { ease: 0.6, then: () => paid(s) }))],
  ]);

  const sheet: Cue[] = [
    shot(0, { name: 'the gorge', from: [3.5, 3.4, 12.5], at: [0, 0, 0], fov: 40, to: { from: [1.5, 2.2, 9.5], at: [-1.5, 0.6, 0] }, over: 6 }),
    at(0.6, (s) => B(s, 'tam').goTo(-4.25, 0.1, { straight: true, face: B(s, 'wren'), then: () => pays(s) })),
    at(2.4, (s) => B(s, 'wren').goTo(-5.25, 0.3, { straight: true, face: -HALF * 3 })),
    say(3.0, 'wren', "Toll's two coppers."),
  ];
  return { length: 52, sheet, begin };
}
