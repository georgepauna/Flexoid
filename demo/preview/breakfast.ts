// The example scene: two collectors call on three flatmates at breakfast. Who is in it, where they stand, and the cue
// sheet: every line of it is a call a game could make. It is here to try the acting API on something with a shape:
// people who come in, go to places, sit down and get up, look at each other, take things, hand them over and put them
// down, say lines and are filmed doing it.
import * as THREE from 'three';
import type { BoneName, ClipName, FaceName, FlexoidConfig, GesturePart, Sight } from '../../src';
import { clearView, closeUp, hanging, overShoulder, spot, twoShot } from '../../src';
import { at, Cue, Place, Player, say, Shot, shot, Show } from './cues';
import { COUNTER, Flat, ROOM, TABLE } from './flat';

export const CASTING: Record<string, FlexoidConfig> = {
  // the one who talks: lean, greying, at his ease
  marlow: {
    features: 'long',
    build: 'athletic',
    body: { height: 1.84 },
    colors: { skin: '#d2a27c', hair: '#6b6258', eyes: '#56708c' },
    face: { brows: 'thick', lines: 'heavy', mouth: 'smile' },
    parts: { hair: 'quiff', beard: 'moustache', top: { id: 'suit', colors: { main: '#3d4a5e', tie: '#8a3b2a' } }, bottom: { id: 'slacks', colors: { main: '#3d4a5e' } }, boots: { id: 'oxfords', colors: { main: '#3a2416' } }, arms: 'watch' },
  },
  // the one who does not: big, slow, armed
  fenn: {
    features: 'heavy',
    build: 'heavy',
    body: { height: 1.9 },
    colors: { skin: '#8e5d3e', hair: '#16110e', eyes: '#3a2a20' },
    face: { brows: 'thick', eyes: 'narrow', lines: 'light' },
    parts: { hair: 'buzz', beard: 'goatee', top: { id: 'coat', colors: { main: '#4b4e44', shirt: '#d8d4c8' } }, neck: { id: 'tie', colors: { main: '#2c2f38' } }, bottom: { id: 'slacks', colors: { main: '#2f3136' } }, boots: 'oxfords', hip: 'holster' },
  },
  // at the table with his breakfast
  dex: {
    features: 'round',
    build: 'slight',
    body: { height: 1.74 },
    colors: { skin: '#e3b693', hair: '#7a4a26', eyes: '#4a6a3a' },
    face: { eyes: 'round', lines: 'none' },
    parts: { hair: 'spiky', top: { id: 'hoodie', colors: { main: '#c8742e' } }, bottom: 'jeans', boots: 'sneakers' },
  },
  // on the couch with his phone
  ollie: {
    features: 'fine',
    build: 'average',
    body: { height: 1.78 },
    colors: { skin: '#a8714c', hair: '#1c1512', eyes: '#3a2a20' },
    face: { stubble: 'light', lines: 'none' },
    parts: { hair: 'long', hat: { id: 'beanie', colors: { main: '#5c3f6a' } }, top: { id: 'tee', colors: { main: '#6f9a6a' } }, bottom: 'joggers', boots: 'hightops', glasses: 'round' },
  },
  // by the wall, wishing she were somewhere else
  sam: {
    features: 'heart',
    build: 'slight',
    frame: 'feminine',
    body: { height: 1.66 },
    colors: { skin: '#e8c2a0', hair: '#2a1c14', eyes: '#5a4632' },
    face: { lashes: 'full', eyes: 'tall', lines: 'none' },
    parts: { hair: 'bob', top: { id: 'flannel', colors: { main: '#7a2f35' } }, bottom: { id: 'jeans', colors: { main: '#2e3a4a' } }, boots: 'sneakers' },
  },
};
export const NAMES: Record<string, string> = { marlow: 'Marlow', fenn: 'Fenn', dex: 'Dex', ollie: 'Ollie', sam: 'Sam', door: '' };

const HALF = Math.PI / 2, DOOR_X = (ROOM.door.x0 + ROOM.door.x1) / 2;
/** Where people stand or sit: x, z, and the way they face. */
const MARK = {
  marlowOut: [DOOR_X, -3.55, 0],
  fennOut: [DOOR_X, -4.4, 0],
  // (a chair pulled out from the table: he sits down on it, and gets up from it when the talk turns)
  marlowChair: [TABLE.x + 0.3, TABLE.z - TABLE.d / 2 - 0.52, 0],
  fennCouch: [-1.3, -0.15],
  // (at arm's length from the cupboard, clear of its door as it swings; and up at the counter, within reach of what is in it)
  fennCounter: [COUNTER.x + 0.05, COUNTER.z + COUNTER.d / 2 + 0.37],
  fennCase: [COUNTER.x + 0.05, COUNTER.z + COUNTER.d / 2 + 0.2],
  marlowDoor: [DOOR_X, -1.75],
  fennDoor: [DOOR_X + 0.15, -0.9],
  dex: [TABLE.x + TABLE.w / 2 + 0.32, TABLE.z, -HALF],
  ollie: [-ROOM.x + 0.52, 0.95, HALF],
  sam: [2.75, 1.25, -HALF],
} as const;
/** Where the cup is put down by the one it was handed to. */
const CUP_DOWN = new THREE.Vector3(TABLE.x + 0.16, TABLE.h, TABLE.z - 0.25);

// ---- places for the camera and for eyes ----
const vec = () => new THREE.Vector3();
/** Someone's eyes, or a little above or below them. */
const eyes = (who: string, up = 0): Place => ((o) => (s: Show) => s.who[who].body.eyes(o).setY(o.y + up))(vec());
const bone = (who: string, name: BoneName, up = 0): Place => ((o) => (s: Show) => s.who[who].actor.bone(name, o).setY(o.y + up))(vec());
const resolve = (p: Place, s: Show, out: THREE.Vector3) => (Array.isArray(p) ? out.set(p[0], p[1], p[2]) : typeof p === 'function' ? out.copy(p(s)) : out.copy(p));
/** A point between two places. */
const mid = (a: Place, b: Place, k = 0.5): Place => ((o, q) => (s: Show) => resolve(a, s, o).lerp(resolve(b, s, q), k))(vec(), vec());
// ---- shots that frame whoever is in them, wherever and however tall they are at that moment ----
type Frame = NonNullable<Shot['frame']>;
const close = (who: string, opts?: Parameters<typeof closeUp>[1]): Frame => (s, out) => clearView(s.cast, closeUp(s.who[who].body, opts, out));
const past = (of: string, on: string, opts?: Parameters<typeof overShoulder>[2]): Frame => (s, out) => overShoulder(s.who[of].body, s.who[on].body, opts, out);
const both = (a: string, b: string, opts?: Parameters<typeof twoShot>[2]): Frame => (s, out) => clearView(s.cast, twoShot(s.who[a].body, s.who[b].body, opts, out));

export function breakfast(flat: Flat): { length: number; sheet: Cue[]; begin: (show: Show) => void; furnish: (players: Record<string, Player>) => void } {
  const P = (s: Show, who: string) => s.who[who];
  const B = (s: Show, who: string) => s.who[who].body;
  const face = (s: Show, who: string, name: FaceName | null, amount = 1) => ((e) => ((e.face = name), (e.amount = amount)))(P(s, who).actor.flex.expression);
  const gesture = (s: Show, who: string, name: ClipName | null, opts: { part?: GesturePart; loop?: boolean; fade?: number; mirror?: boolean; then?: () => void } = {}) => B(s, who).gesture(name, opts);
  const watch = (s: Show, who: string, on: Sight | string | null, firm = false) => B(s, who).watch(typeof on === 'string' ? B(s, on) : on, { firm });
  const door = new THREE.Vector3(DOOR_X, 1.5, -ROOM.z);
  /** The bat on the couch, where a hand would take it. */
  const bat: Place = ((o) => () => flat.bat.getWorldPosition(o))(vec());
  /** What is sat on: each says where (`handled(thing, { seats })`), and is where the scene puts it. */
  const sat = {} as Record<'dex' | 'marlow' | 'couch', THREE.Object3D>;

  /** Chairs and a couch for those who sit, made to their measure, and what of them is solid. */
  const furnish = (players: Record<string, Player>) => {
    const sits = (who: string) => players[who].actor.flex.contacts('Sit')!;
    const stand = (o: THREE.Object3D, m: readonly number[]) => (flat.home(o, flat.root, new THREE.Vector3(m[0], 0, m[1]), new THREE.Euler(0, m[2] ?? 0, 0)), flat.put(o), o);
    sat.dex = stand(flat.chair(sits('dex')), MARK.dex);
    // (the couch has room at its far end, past the bat: for whoever needs to sit down when it is over)
    const seat = sits('ollie');
    sat.couch = stand(flat.couch(seat), MARK.ollie);
    // (the bat lies along the couch at his left, its grip nearest him)
    sat.couch.add(flat.bat);
    flat.bat.position.set(0.36, seat.seat[1] + 0.036, seat.seat[2] + 0.2);
    flat.bat.rotation.set(0, 0, -HALF);
    // a chair that stands pulled out from the table, for the one who walks up to it: once he sits he draws it in
    // under the table, and it is solid where it is then
    const c = sits('marlow');
    sat.marlow = stand(flat.chair(c, 0.2), MARK.marlowChair);
    const back = (c.back ? c.back[2] : c.seat[2] - 0.15) - 0.03, front = c.seat[2] + (c.depth ?? 0.35);
    const couchFront = MARK.ollie[0] + seat.seat[2] + (seat.depth ?? 0.35) + 0.04;
    flat.solids.push(
      { at: new THREE.Vector3(MARK.dex[0] + 0.1, 0, MARK.dex[1]), size: new THREE.Vector3(0.6, 0.9, 0.5) },
      { on: sat.marlow, at: [0, 0, (back + front) / 2], size: [0.46, c.seat[1], front - back] },
      { at: new THREE.Vector3((couchFront - ROOM.x) / 2, 0, 0.4), size: new THREE.Vector3(couchFront + ROOM.x, seat.seat[1], 2.4) },
    );
  };

  const begin = (s: Show) => {
    // everyone with nothing in hand and nothing to do, and the set as the scene finds it: the chair back where it
    // stood, the burger on its plate, the case in the cupboard
    s.cast.reset();
    flat.reset();
    for (const p of Object.values(s.who)) {
      const e = p.actor.flex.expression;
      p.actor.flex.gesture(null, { fade: 0 });
      e.face = null;
      e.amount = 1;
    }
    // (a pistol that was out goes back where it is kept)
    const gun = P(s, 'fenn').actor.flex.thing('hipR');
    if (gun) P(s, 'fenn').actor.flex.stow(gun, 'hipR');
    const stand = (who: string, m: readonly number[], stance: ClipName) => B(s, who).place(m[0], m[1], m[2] ?? 0).stand(stance, 0);
    stand('marlow', MARK.marlowOut, 'Idle');
    stand('fenn', MARK.fennOut, 'Stand');
    stand('sam', MARK.sam, 'Wait');
    // (those the scene finds seated are seated at a stroke: Ollie at the near end of the couch)
    B(s, 'dex').sit(sat.dex, { now: true });
    B(s, 'ollie').sit(sat.couch, { now: true, seat: 0 });
    P(s, 'marlow').actor.flex.expression.mood = 'calm';
    P(s, 'fenn').actor.flex.expression.mood = 'stern';
    // breakfast: a burger in one's hand, a phone in another's (in hand at a stroke, and still in the set)
    B(s, 'dex').take('R', flat.burger, { now: true });
    gesture(s, 'dex', 'Eat', { part: 'R', loop: true, fade: 0 });
    B(s, 'ollie').take('R', flat.phone, { now: true, hold: { fingers: false } });
    gesture(s, 'ollie', 'Phone', { part: 'R', loop: true, fade: 0 });
  };

  const sheet: Cue[] = [
    // ---- 1. breakfast, and a knock ----
    shot(0, { name: 'the flat', from: [0.5, 1.8, 5.8], at: [0.05, 0.9, -0.3], fov: 42, to: { from: [0.5, 1.7, 5.3] } }),
    // (a nod at what he reads, over the arm that holds the phone: two gestures at once)
    at(0.5, (s) => gesture(s, 'ollie', 'Nod')),
    say(1.5, 'door', '(A knock at the door.)', 1.6),
    at(1.6, (s) => {
      for (const who of ['dex', 'ollie', 'sam']) watch(s, who, door);
      face(s, 'dex', 'wary');
      face(s, 'sam', 'worried');
      face(s, 'ollie', 'curious', 0.7);
      gesture(s, 'dex', null);
      B(s, 'dex').put('R', flat.plateTop, { ease: 0.55, look: false });
    }),
    at(2.3, (s) => gesture(s, 'ollie', null)),
    // ---- 2. they come in ----
    at(3.0, (s) => s.move(0.8, (u) => (flat.door.rotation.y = -1.85 * u))),
    shot(3.1, { name: 'the door', from: [-0.5, 1.05, 0.7], at: [DOOR_X, 1.45, -ROOM.z], fov: 36, to: { at: [DOOR_X + 0.5, 1.5, -1.6] } }),
    // (he walks to the chair, turns his back to it and sits: one call, and the look at Dex goes on through it)
    at(3.5, (s) => (B(s, 'marlow').sit(sat.marlow), watch(s, 'marlow', 'dex'))),
    at(4.2, (s) => (B(s, 'fenn').goTo(MARK.fennCouch[0], MARK.fennCouch[1], { face: B(s, 'ollie') }), watch(s, 'fenn', 'ollie'))),
    say(4.4, 'marlow', 'Morning, all. Don’t get up.'),
    at(4.4, (s) => {
      face(s, 'marlow', 'smile', 0.6);
      for (const who of ['dex', 'sam']) watch(s, who, 'marlow');
      watch(s, 'ollie', 'fenn');
      face(s, 'ollie', 'worried');
    }),
    shot(6.4, { name: 'the room', from: [1.2, 1.5, 4.3], at: mid(eyes('marlow', -0.45), eyes('dex', -0.2), 0.5), fov: 34, lag: 0.5 }),
    // ---- 3. at the table ----
    shot(9.0, { name: 'Dex', frame: close('dex', { side: 22 }) }),
    say(9.1, 'dex', 'We, uh… we weren’t expecting anybody.'),
    at(9.1, (s) => face(s, 'dex', 'worried')),
    shot(11.9, { name: 'Marlow', frame: past('dex', 'marlow') }),
    say(12.0, 'marlow', 'Nobody ever is.'),
    at(13.2, (s) => (watch(s, 'marlow', flat.burger), face(s, 'marlow', 'curious', 0.8))),
    say(13.4, 'marlow', 'Is that breakfast?'),
    shot(13.6, { name: 'the burger', from: [TABLE.x + 0.95, 1.12, TABLE.z + 0.75], at: [TABLE.x + 0.36, TABLE.h + 0.05, TABLE.z - 0.14], fov: 22, to: { from: [TABLE.x + 0.85, 1.08, TABLE.z + 0.62] } }),
    say(14.8, 'dex', 'It’s… yeah. It’s a burger.'),
    shot(16.9, { name: 'Marlow helps himself', from: [TABLE.x - 0.75, 1.25, TABLE.z + 1.55], at: mid(eyes('marlow', -0.2), bone('dex', 'Head'), 0.3), fov: 30, lag: 0.4 }),
    say(17.0, 'marlow', 'May I?'),
    // (the hand goes to it, has it, it is eaten, and a while after it is put back: no cue at a guessed time)
    at(17.2, (s) => {
      const down = () => B(s, 'marlow').put('R', flat.plateTop, { ease: 0.6 });
      const eat = () => gesture(s, 'marlow', 'Eat', { part: 'R', loop: false, then: () => s.wait(1.6, down) });
      B(s, 'marlow').take('R', flat.burger, { ease: 0.7, then: () => (watch(s, 'marlow', 'dex'), face(s, 'marlow', null), s.wait(0.4, eat)) });
    }),
    at(19.0, (s) => face(s, 'dex', 'sad', 0.6)),
    say(20.9, 'marlow', 'Mm. Now that is a good burger.'),
    at(20.9, (s) => face(s, 'marlow', 'smile', 0.8)),
    // ---- 4. the other one goes to the cupboard ----
    at(21.2, (s) => (B(s, 'fenn').goTo(MARK.fennCounter[0], MARK.fennCounter[1], { face: Math.PI }), watch(s, 'fenn', 'sam'), watch(s, 'sam', 'fenn'), face(s, 'sam', 'fear', 0.6))),
    shot(21.8, { name: 'Fenn crosses', from: [1.5, 1.35, 2.9], at: eyes('fenn', -0.3), fov: 36, lag: 0.25 }),
    at(23.1, (s) => watch(s, 'fenn', null)),
    shot(24.8, { name: 'something to drink', frame: both('marlow', 'dex', { fov: 34 }) }),
    say(24.9, 'marlow', 'And something to wash it down.'),
    at(25.0, (s) => watch(s, 'marlow', flat.cup)),
    at(26.2, (s) => (watch(s, 'marlow', 'dex', true), face(s, 'dex', 'fear', 0.5))),
    // (Dex takes the cup and hands it across: it changes hands when both hands are there, it is drunk from, and put down)
    at(26.7, (s) => {
      const drink = () => gesture(s, 'marlow', 'Drink', { then: () => B(s, 'marlow').put('L', CUP_DOWN, { ease: 0.6 }) });
      B(s, 'dex').take('R', flat.cup, { then: () => B(s, 'dex').give('R', B(s, 'marlow'), { hand: 'L', then: () => s.wait(0.5, drink) }) });
    }),
    shot(28.6, { name: 'Dex watches', frame: close('dex', { size: 'face', side: 18 }), to: { fov: 20 } }),
    // ---- 5. the case ----
    shot(30.6, { name: 'the cupboard', from: [3.08, 1.62, -0.9], at: [2.0, 1.45, -2.35], fov: 44 }),
    at(30.7, (s) => {
      const fenn = B(s, 'fenn');
      let held = true;
      // the hand is on the handle while the door swings (what it reaches for moves, and it goes along) and lets go half way
      const swing = (u: number) => ((flat.cupboard.rotation.y = -1.9 * u), held && u > 0.5 && ((held = false), fenn.reach('R', null, { ease: 0.4 })));
      const open = () => (watch(s, 'fenn', flat.bag), s.move(0.7, (u) => ((flat.lid.rotation.y = -1.95 * u), (flat.glow.intensity = 2.4 * u))), fenn.reach('R', null, { ease: 0.6 }));
      const clasp = () => fenn.reach('R', spot(flat.bag, 'clasp'), { ease: 0.45, then: open });
      // (laid flat on its back, its handle to him: straight down from the cupboard onto the counter, the hand not home in between)
      const lay = () => fenn.put('R', flat.counterSpot, { ease: 0.9, lie: 'flat', face: fenn, then: () => s.wait(0.4, clasp) });
      // (in the hand the case hangs from its handle; it is drawn out of the cupboard, as far as clears its shelf, before it comes down)
      const lift = () => fenn.take('R', flat.bag, { ease: 0.6, keep: hanging, way: new THREE.Vector3(0, 0, 1), by: 0.2, then: lay });
      watch(s, 'fenn', flat.handle);
      // (the door open, he steps up to the counter for it)
      fenn.reach('R', flat.handle, { ease: 0.6, then: () => s.move(0.8, swing, () => s.wait(0.2, () => fenn.goTo(MARK.fennCase[0], MARK.fennCase[1], { face: Math.PI, then: lift }))) });
    }),
    shot(35.6, { name: 'what is in it', from: [3.95, 1.2, -2.2], at: [2.05, 1.27, -1.9], fov: 34, to: { from: [3.7, 1.22, -2.2] } }),
    at(36.0, (s) => face(s, 'fenn', 'ooh', 0.8)),
    at(37.1, (s) => face(s, 'fenn', 'smile', 0.7)),
    say(37.7, 'marlow', 'We happy?'),
    at(37.7, (s) => watch(s, 'marlow', 'fenn')),
    at(38.6, (s) => gesture(s, 'fenn', 'Nod')),
    say(38.8, 'fenn', 'We’re happy.'),
    at(40.0, (s) => (s.move(0.5, (u) => ((flat.lid.rotation.y = -1.95 * (1 - u)), (flat.glow.intensity = 2.4 * (1 - u)))), face(s, 'fenn', null), watch(s, 'fenn', null))),
    // ---- 6. the rest of it ----
    // (he gets up, and the shot that has him goes up with him)
    at(40.0, (s) => (B(s, 'marlow').rise(), watch(s, 'marlow', 'dex', true), face(s, 'marlow', 'stern'))),
    shot(40.2, { name: 'Marlow gets up', frame: past('dex', 'marlow', { size: 'bust' }), lag: 0.3 }),
    say(41.3, 'marlow', 'Now. About the rest of it.'),
    say(43.5, 'dex', 'Look, I can explain…'),
    at(43.5, (s) => face(s, 'dex', 'worried')),
    // (a hand up and a shake of the head, together)
    at(44.6, (s) => (gesture(s, 'marlow', 'Halt'), gesture(s, 'marlow', 'ShakeHead'))),
    say(44.9, 'marlow', 'Did I ask you to explain?'),
    // ---- 7. the one on the couch ----
    shot(46.8, { name: 'Ollie', from: [-0.7, 1.25, 1.7], at: mid(eyes('ollie', -0.12), bat, 0.3), fov: 36, to: { from: [-0.9, 1.2, 1.5] } }),
    at(46.9, (s) => (B(s, 'ollie').reach('L', flat.bat, { ease: 1.1 }), watch(s, 'ollie', 'marlow'), face(s, 'ollie', 'wary'))),
    at(47.7, (s) => B(s, 'fenn').turnTo(B(s, 'ollie'), () => (B(s, 'fenn').play('DrawPistol'), watch(s, 'fenn', 'ollie', true), face(s, 'fenn', 'stern')))),
    shot(48.7, { name: 'Fenn', frame: past('ollie', 'fenn', { size: 'waist' }) }),
    say(49.6, 'fenn', 'Don’t.'),
    at(49.7, (s) => (B(s, 'ollie').reach('L', null, { ease: 0.25 }), gesture(s, 'ollie', 'HandsUp', { part: 'both', loop: false }), watch(s, 'ollie', 'fenn'), face(s, 'ollie', 'fear'), face(s, 'sam', 'shock', 0.7), watch(s, 'sam', 'fenn'))),
    shot(50.4, { name: 'hands up', frame: close('ollie', { size: 'waist', side: -20 }) }),
    shot(51.4, { name: 'Sam', frame: close('sam', { side: 15 }) }),
    // ---- 8. tomorrow ----
    shot(52.3, { name: 'he does not look round', frame: close('marlow', { size: 'face', side: -18 }) }),
    at(52.3, (s) => face(s, 'marlow', 'smug')),
    say(52.4, 'marlow', 'Fenn’s the patient one. I’m not.'),
    at(54.8, (s) => (gesture(s, 'marlow', 'Point'), face(s, 'marlow', 'stern'), face(s, 'dex', 'fear'))),
    shot(54.9, { name: 'the two of them', frame: both('marlow', 'dex') }),
    say(55.2, 'marlow', 'Tomorrow. All of it.'),
    at(55.5, (s) => gesture(s, 'dex', 'Scared', { part: 'both', loop: true })),
    // ---- 9. they go ----
    say(57.5, 'marlow', 'For the road.'),
    // (with the hand on its side of him)
    at(57.3, (s) => (B(s, 'marlow').take('L', flat.burger, { ease: 0.6, then: () => s.wait(0.6, () => (B(s, 'marlow').goTo(MARK.marlowDoor[0], MARK.marlowDoor[1], { face: B(s, 'dex') }), watch(s, 'marlow', null))) }), face(s, 'marlow', 'smile', 0.6))),
    at(57.5, (s) => B(s, 'fenn').play('HolsterPistol')),
    shot(58.6, { name: 'out', from: [2.4, 1.7, 4.6], at: [-0.6, 1.05, -0.8], fov: 34, to: { at: [-1.2, 1.1, -1.6] } }),
    at(58.6, (s) => (gesture(s, 'ollie', null), face(s, 'ollie', 'dazed'))),
    // (he turns to the counter, and when he has turned takes the case, and when he has it goes)
    at(59.2, (s) => B(s, 'fenn').turnTo(Math.PI, () => (watch(s, 'fenn', flat.bag), B(s, 'fenn').take('R', flat.bag, { ease: 0.6, keep: hanging, then: () => (watch(s, 'fenn', null), face(s, 'fenn', null), s.wait(0.4, () => B(s, 'fenn').goTo(MARK.fennDoor[0], MARK.fennDoor[1]))) })))),
    at(60.8, (s) => (watch(s, 'sam', 'fenn'), face(s, 'sam', 'fear'))),
    say(62.6, 'marlow', 'Enjoy your breakfast.'),
    at(62.6, (s) => (watch(s, 'marlow', 'dex'), face(s, 'marlow', 'grin', 0.7))),
    at(64.3, (s) => (B(s, 'marlow').goTo(DOOR_X, -4.6), watch(s, 'marlow', null), face(s, 'marlow', null))),
    at(64.9, (s) => B(s, 'fenn').goTo(DOOR_X, -3.7)),
    at(67.5, (s) => s.move(0.8, (u) => (flat.door.rotation.y = -1.85 * (1 - u)))),
    // ---- 10. and are gone ----
    shot(67.7, { name: 'after', from: [0.5, 1.7, 5.3], at: [0.05, 0.9, -0.3], fov: 42, to: { from: [0.5, 1.8, 5.8] } }),
    at(67.9, (s) => {
      gesture(s, 'dex', 'Facepalm', { part: 'R' });
      face(s, 'dex', 'tired');
      face(s, 'sam', 'puff');
      face(s, 'ollie', 'dazed');
      for (const who of ['dex', 'ollie', 'sam']) watch(s, who, null);
    }),
    // (and the one who stood through it all goes to the couch and sits down, at the end of it nobody sits on)
    at(68.6, (s) => B(s, 'sam').sit(sat.couch, { then: () => face(s, 'sam', 'tired') })),
    say(70.4, 'ollie', 'He took your burger.'),
    at(70.4, (s) => watch(s, 'ollie', 'dex')),
  ];
  return { length: 77, sheet, begin, furnish };
}
