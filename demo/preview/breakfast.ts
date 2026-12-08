// The example scene: two collectors call on three flatmates at breakfast. Who is in it, where they stand, and the cue
// sheet: every line of it is a call a game could make. It is here to try the acting API on something with a shape:
// people who come in, go to places, look at each other, handle things, say lines and are filmed doing it.
import * as THREE from 'three';
import type { BoneName, ClipName, FaceName, FlexoidConfig, GesturePart, Sight } from '../../src';
import { at, Cue, Place, Player, say, shot, Show } from './cues';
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
/** Where people stand: x, z, and the way they face. */
const MARK = {
  marlowOut: [DOOR_X, -3.55, 0],
  fennOut: [DOOR_X, -4.4, 0],
  marlowTable: [TABLE.x + 0.3, TABLE.z - TABLE.d / 2 - 0.3],
  fennCouch: [-1.3, -0.15],
  fennCounter: [COUNTER.x + 0.05, COUNTER.z + COUNTER.d / 2 + 0.36],
  marlowDoor: [DOOR_X, -1.75],
  fennDoor: [DOOR_X + 0.15, -0.9],
  dex: [TABLE.x + TABLE.w / 2 + 0.32, TABLE.z, -HALF],
  ollie: [-ROOM.x + 0.52, 0.95, HALF],
  sam: [2.75, 1.25, -HALF],
} as const;

// ---- places for the camera and for eyes ----
const vec = () => new THREE.Vector3();
/** Someone's eyes, or a little above or below them. */
const eyes = (who: string, up = 0): Place => ((o) => (s: Show) => s.who[who].body.eyes(o).setY(o.y + up))(vec());
const bone = (who: string, name: BoneName, up = 0): Place => ((o) => (s: Show) => s.who[who].actor.bone(name, o).setY(o.y + up))(vec());
const resolve = (p: Place, s: Show, out: THREE.Vector3) => (Array.isArray(p) ? out.set(p[0], p[1], p[2]) : typeof p === 'function' ? out.copy(p(s)) : out.copy(p));
/** A point between two places. */
const mid = (a: Place, b: Place, k = 0.5): Place => ((o, q) => (s: Show) => resolve(a, s, o).lerp(resolve(b, s, q), k))(vec(), vec());
/** Over someone's shoulder at someone else: behind the first one's head, to a side and a little up. */
const over = (of: string, on: string, side = 0.3, back = 0.6, up = 0.1): Place =>
  ((o, q) => (s: Show) => {
    const a = s.who[of].body.eyes(o), b = s.who[on].body.eyes(q), d = q.sub(a).setY(0).normalize();
    return a.addScaledVector(d, -back).add(new THREE.Vector3(d.z * side, up, -d.x * side));
  })(vec(), vec());

export function breakfast(flat: Flat): { length: number; sheet: Cue[]; begin: (show: Show) => void; furnish: (players: Record<string, Player>) => void } {
  const P = (s: Show, who: string) => s.who[who];
  const face = (s: Show, who: string, name: FaceName | null, amount = 1) => ((e) => ((e.face = name), (e.amount = amount)))(P(s, who).actor.flex.expression);
  const gesture = (s: Show, who: string, name: ClipName | null, opts: { part?: GesturePart; loop?: boolean; fade?: number } = {}) => P(s, who).actor.flex.gesture(name, opts);
  const watch = (s: Show, who: string, on: Sight | string | null, firm = false) => P(s, who).body.watch(typeof on === 'string' ? P(s, on).body : on, { firm });
  const take = (s: Show, who: string, hand: 'L' | 'R', thing: THREE.Object3D) => (P(s, who).actor.flex.hold(thing, hand), P(s, who).body.reach(hand, null));
  const put = (s: Show, who: string, hand: 'L' | 'R', thing: THREE.Object3D, where?: THREE.Vector3, turn?: THREE.Euler) => (P(s, who).actor.flex.release(hand), flat.put(thing, where, turn), P(s, who).body.reach(hand, null, { ease: 0.5 }));
  const door = new THREE.Vector3(DOOR_X, 1.5, -ROOM.z);
  /** The bat on the couch, where a hand would take it. */
  const bat: Place = ((o) => () => flat.bat.getWorldPosition(o))(vec());

  /** Chairs under those who sit, made to their measure, and what of that is solid. */
  const furnish = (players: Record<string, Player>) => {
    const dex = players.dex, ollie = players.ollie;
    dex.actor.root.add(flat.chair(dex.actor.flex.contacts('Sit')!));
    const seat = ollie.actor.flex.contacts('Sit')!;
    ollie.actor.root.add(flat.couch(seat), flat.bat);
    // (the bat lies along the couch at his left, its grip nearest him)
    flat.bat.position.set(0.36, seat.seat[1] + 0.036, seat.seat[2] + 0.2);
    flat.bat.rotation.set(0, 0, -HALF);
    flat.solids.push({ at: new THREE.Vector3(MARK.dex[0] + 0.1, 0, MARK.dex[1]), size: new THREE.Vector3(0.6, 0.9, 0.5) }, { at: new THREE.Vector3(-ROOM.x + 0.5, 0, 0.4), size: new THREE.Vector3(1.0, 0.9, 2.4) });
  };

  const begin = (s: Show) => {
    flat.reset();
    for (const p of Object.values(s.who)) {
      const f = p.actor.flex, e = f.expression;
      f.gesture(null, { fade: 0 });
      for (const h of ['L', 'R'] as const) (f.release(h), p.body.reach(h, null, { ease: 0 }));
      p.body.watch(null);
      e.face = null;
      e.amount = 1;
      e.talking = false;
    }
    // (a pistol that was out goes back where it is kept)
    const gun = P(s, 'fenn').actor.flex.thing('hipR');
    if (gun) P(s, 'fenn').actor.flex.stow(gun, 'hipR');
    const stand = (who: string, m: readonly number[], stance: ClipName, fixed = false) => {
      const b = P(s, who).body;
      b.fixed = fixed;
      b.place(m[0], m[1], m[2] ?? 0);
      b.stand(stance, 0);
    };
    stand('marlow', MARK.marlowOut, 'Idle');
    stand('fenn', MARK.fennOut, 'Stand');
    stand('dex', MARK.dex, 'Sit', true);
    stand('ollie', MARK.ollie, 'Sit', true);
    stand('sam', MARK.sam, 'Wait');
    P(s, 'marlow').actor.flex.expression.mood = 'calm';
    P(s, 'fenn').actor.flex.expression.mood = 'stern';
    // breakfast: a burger in one's hand, a phone in another's
    P(s, 'dex').actor.flex.hold(flat.burger, 'R');
    gesture(s, 'dex', 'Eat', { part: 'R', loop: true, fade: 0 });
    P(s, 'ollie').actor.flex.hold(flat.phone, 'R', { fingers: false });
    gesture(s, 'ollie', 'Phone', { part: 'R', loop: true, fade: 0 });
  };

  const sheet: Cue[] = [
    // ---- 1. breakfast, and a knock ----
    shot(0, { name: 'the flat', from: [0.5, 1.8, 5.8], at: [0.05, 0.9, -0.3], fov: 42, to: { from: [0.5, 1.7, 5.3] } }),
    say(1.5, 'door', '(A knock at the door.)', 1.6),
    at(1.6, (s) => {
      for (const who of ['dex', 'ollie', 'sam']) watch(s, who, door);
      face(s, 'dex', 'wary');
      face(s, 'sam', 'worried');
      face(s, 'ollie', 'curious', 0.7);
      gesture(s, 'dex', null);
      P(s, 'dex').body.reach('R', flat.homeOf(flat.burger), { ease: 0.55 });
    }),
    at(2.25, (s) => put(s, 'dex', 'R', flat.burger)),
    at(2.3, (s) => gesture(s, 'ollie', null)),
    // ---- 2. they come in ----
    at(3.0, (s) => s.move(0.8, (u) => (flat.door.rotation.y = -1.85 * u))),
    shot(3.1, { name: 'the door', from: [-0.5, 1.05, 0.7], at: [DOOR_X, 1.45, -ROOM.z], fov: 36, to: { at: [DOOR_X + 0.5, 1.5, -1.6] } }),
    at(3.5, (s) => (P(s, 'marlow').body.goTo(MARK.marlowTable[0], MARK.marlowTable[1], { face: P(s, 'dex').body }), watch(s, 'marlow', 'dex'))),
    at(4.2, (s) => (P(s, 'fenn').body.goTo(MARK.fennCouch[0], MARK.fennCouch[1], { face: P(s, 'ollie').body }), watch(s, 'fenn', 'ollie'))),
    say(4.4, 'marlow', 'Morning, all. Don’t get up.', 2),
    at(4.4, (s) => {
      face(s, 'marlow', 'smile', 0.6);
      for (const who of ['dex', 'sam']) watch(s, who, 'marlow');
      watch(s, 'ollie', 'fenn');
      face(s, 'ollie', 'worried');
    }),
    shot(6.4, { name: 'the room', from: [1.2, 1.5, 4.3], at: mid(eyes('marlow', -0.45), eyes('dex', -0.2), 0.5), fov: 34, lag: 0.5 }),
    // ---- 3. at the table ----
    shot(8.3, { name: 'Dex', from: [TABLE.x + 0.05, 1.32, TABLE.z - 0.3], at: eyes('dex', 0.06), fov: 24 }),
    say(8.4, 'dex', 'We, uh… we weren’t expecting anybody.', 2.3),
    at(8.4, (s) => face(s, 'dex', 'worried')),
    shot(10.9, { name: 'Marlow', from: over('dex', 'marlow', 0.34, 0.45, 0.3), at: eyes('marlow', -0.05), fov: 26 }),
    say(11.0, 'marlow', 'Nobody ever is.', 1.5),
    at(12.6, (s) => (watch(s, 'marlow', flat.burger), face(s, 'marlow', 'curious', 0.8))),
    say(12.8, 'marlow', 'Is that breakfast?', 1.4),
    shot(13.0, { name: 'the burger', from: [TABLE.x + 0.95, 1.12, TABLE.z + 0.75], at: [TABLE.x + 0.36, TABLE.h + 0.05, TABLE.z - 0.14], fov: 22, to: { from: [TABLE.x + 0.85, 1.08, TABLE.z + 0.62] } }),
    say(14.4, 'dex', 'It’s… yeah. It’s a burger.', 1.6),
    shot(16.1, { name: 'Marlow helps himself', from: [TABLE.x - 0.75, 1.25, TABLE.z + 1.55], at: mid(eyes('marlow', -0.3), bone('dex', 'Head'), 0.3), fov: 30, lag: 0.4 }),
    say(16.2, 'marlow', 'May I?', 0.9),
    at(16.3, (s) => P(s, 'marlow').body.reach('R', flat.burger, { ease: 0.7 })),
    at(17.05, (s) => (take(s, 'marlow', 'R', flat.burger), watch(s, 'marlow', 'dex'), face(s, 'marlow', null))),
    at(17.5, (s) => gesture(s, 'marlow', 'Eat', { part: 'R', loop: false })),
    at(18.2, (s) => face(s, 'dex', 'sad', 0.6)),
    say(20.1, 'marlow', 'Mm. Now that is a good burger.', 2.1),
    at(20.1, (s) => face(s, 'marlow', 'smile', 0.8)),
    // ---- 4. the other one goes to the cupboard ----
    at(20.4, (s) => (P(s, 'fenn').body.goTo(MARK.fennCounter[0], MARK.fennCounter[1], { face: Math.PI }), watch(s, 'fenn', 'sam'), watch(s, 'sam', 'fenn'), face(s, 'sam', 'fear', 0.6))),
    shot(21.0, { name: 'Fenn crosses', from: [1.5, 1.35, 2.9], at: eyes('fenn', -0.3), fov: 36, lag: 0.25 }),
    at(22.3, (s) => (P(s, 'marlow').body.reach('R', flat.homeOf(flat.burger), { ease: 0.6 }), watch(s, 'fenn', null))),
    at(22.95, (s) => put(s, 'marlow', 'R', flat.burger)),
    shot(24.2, { name: 'something to drink', from: [2.4, 1.55, 0.8], at: mid(eyes('marlow', -0.2), [TABLE.x, TABLE.h, TABLE.z - 0.2], 0.3), fov: 40 }),
    say(24.3, 'marlow', 'And something to wash it down.', 1.9),
    at(24.4, (s) => (P(s, 'marlow').body.reach('R', flat.cup, { ease: 0.65 }), watch(s, 'marlow', flat.cup))),
    at(25.1, (s) => (take(s, 'marlow', 'R', flat.cup), watch(s, 'marlow', 'dex', true))),
    at(25.5, (s) => gesture(s, 'marlow', 'Drink', { part: 'R' })),
    shot(26.3, { name: 'Dex watches', from: [TABLE.x - 0.35, 1.22, TABLE.z + 0.12], at: eyes('dex', -0.03), fov: 20, to: { fov: 17 } }),
    at(26.3, (s) => face(s, 'dex', 'fear', 0.5)),
    at(28.5, (s) => P(s, 'marlow').body.reach('R', flat.homeOf(flat.cup), { ease: 0.6 })),
    at(29.15, (s) => put(s, 'marlow', 'R', flat.cup)),
    // ---- 5. the case ----
    shot(28.7, { name: 'the cupboard', from: [3.08, 1.62, -0.9], at: [2.0, 1.45, -2.35], fov: 44 }),
    at(28.8, (s) => (P(s, 'fenn').body.reach('R', flat.handle, { ease: 0.6 }), watch(s, 'fenn', flat.handle))),
    at(29.5, (s) => (s.move(0.7, (u) => (flat.cupboard.rotation.y = -1.9 * u)), P(s, 'fenn').body.reach('R', null, { ease: 0.5 }))),
    at(30.4, (s) => (P(s, 'fenn').body.reach('R', flat.bag, { ease: 0.6 }), watch(s, 'fenn', flat.bag))),
    at(31.05, (s) => (take(s, 'fenn', 'R', flat.bag), watch(s, 'fenn', flat.counterTop.at))),
    at(31.8, (s) => P(s, 'fenn').body.reach('R', flat.counterTop.at, { ease: 0.7 })),
    at(32.55, (s) => put(s, 'fenn', 'R', flat.bag, flat.counterTop.at, flat.counterTop.turn)),
    at(33.3, (s) => P(s, 'fenn').body.reach('R', () => flat.bag.localToWorld(new THREE.Vector3(0.05, 0.1, 0.06)), { ease: 0.45 })),
    at(33.8, (s) => (watch(s, 'fenn', flat.bag), s.move(0.7, (u) => ((flat.lid.rotation.y = -1.95 * u), (flat.glow.intensity = 2.4 * u))), P(s, 'fenn').body.reach('R', null, { ease: 0.6 }))),
    shot(33.9, { name: 'what is in it', from: [3.95, 1.2, -2.2], at: [2.05, 1.27, -1.9], fov: 34, to: { from: [3.7, 1.22, -2.2] } }),
    at(34.3, (s) => face(s, 'fenn', 'ooh', 0.8)),
    at(35.4, (s) => face(s, 'fenn', 'smile', 0.7)),
    say(36.0, 'marlow', 'We happy?', 1.1),
    at(36.0, (s) => watch(s, 'marlow', 'fenn')),
    at(37.0, (s) => gesture(s, 'fenn', 'Nod')),
    say(37.2, 'fenn', 'We’re happy.', 1.2),
    at(38.4, (s) => (s.move(0.5, (u) => ((flat.lid.rotation.y = -1.95 * (1 - u)), (flat.glow.intensity = 2.4 * (1 - u)))), face(s, 'fenn', null), watch(s, 'fenn', null))),
    // ---- 6. the rest of it ----
    shot(38.6, { name: 'Marlow, closer', from: over('dex', 'marlow', 0.26, 0.35, 0.22), at: eyes('marlow', -0.03), fov: 22, to: { fov: 19 } }),
    at(38.6, (s) => (watch(s, 'marlow', 'dex', true), face(s, 'marlow', 'stern'))),
    say(38.9, 'marlow', 'Now. About the rest of it.', 2),
    say(41.0, 'dex', 'Look, I can explain…', 1.4),
    at(41.0, (s) => face(s, 'dex', 'worried')),
    at(42.0, (s) => gesture(s, 'marlow', 'Halt')),
    say(42.3, 'marlow', 'Did I ask you to explain?', 1.7),
    // ---- 7. the one on the couch ----
    shot(43.7, { name: 'Ollie', from: [-0.7, 1.25, 1.7], at: mid(eyes('ollie', -0.12), bat, 0.3), fov: 36, to: { from: [-0.9, 1.2, 1.5] } }),
    at(43.8, (s) => (P(s, 'ollie').body.reach('L', () => flat.bat.getWorldPosition(new THREE.Vector3()), { ease: 1.1 }), watch(s, 'ollie', 'marlow'), face(s, 'ollie', 'wary'))),
    at(44.6, (s) => P(s, 'fenn').body.turnTo(P(s, 'ollie').body)),
    at(45.5, (s) => (P(s, 'fenn').body.play('DrawPistol'), watch(s, 'fenn', 'ollie', true), face(s, 'fenn', 'stern'))),
    shot(45.6, { name: 'Fenn', from: over('ollie', 'fenn', 0.5, 0.9, -0.15), at: eyes('fenn', -0.2), fov: 30 }),
    say(46.5, 'fenn', 'Don’t.', 0.8),
    at(46.6, (s) => (P(s, 'ollie').body.reach('L', null, { ease: 0.25 }), gesture(s, 'ollie', 'HandsUp', { part: 'both', loop: false }), watch(s, 'ollie', 'fenn'), face(s, 'ollie', 'fear'), face(s, 'sam', 'shock', 0.7), watch(s, 'sam', 'fenn'))),
    shot(47.3, { name: 'hands up', from: [-1.2, 1.05, 1.25], at: eyes('ollie', -0.02), fov: 24 }),
    shot(48.1, { name: 'Sam', from: [1.75, 1.45, 0.75], at: eyes('sam', -0.03), fov: 24 }),
    // ---- 8. tomorrow ----
    shot(48.9, { name: 'he does not look round', from: over('dex', 'marlow', 0.3, 0.42, 0.2), at: eyes('marlow', -0.03), fov: 21 }),
    at(48.9, (s) => face(s, 'marlow', 'smug')),
    say(49.0, 'marlow', 'Fenn’s the patient one. I’m not.', 2.3),
    at(51.5, (s) => (gesture(s, 'marlow', 'Point'), face(s, 'marlow', 'stern'), face(s, 'dex', 'fear'))),
    shot(51.6, { name: 'the two of them', from: [1.95, 1.2, 2.35], at: mid(eyes('marlow', -0.2), eyes('dex'), 0.5), fov: 30 }),
    say(51.9, 'marlow', 'Tomorrow. All of it.', 1.7),
    at(52.2, (s) => gesture(s, 'dex', 'Scared', { part: 'both', loop: true })),
    // ---- 9. they go ----
    at(54.0, (s) => (P(s, 'marlow').body.reach('R', flat.burger, { ease: 0.6 }), face(s, 'marlow', 'smile', 0.6), watch(s, 'marlow', flat.burger))),
    say(54.2, 'marlow', 'For the road.', 1.1),
    at(54.2, (s) => P(s, 'fenn').body.play('HolsterPistol')),
    at(54.65, (s) => take(s, 'marlow', 'R', flat.burger)),
    shot(55.3, { name: 'out', from: [2.4, 1.7, 4.6], at: [-0.6, 1.05, -0.8], fov: 34, to: { at: [-1.2, 1.1, -1.6] } }),
    at(55.3, (s) => (P(s, 'marlow').body.goTo(MARK.marlowDoor[0], MARK.marlowDoor[1], { face: P(s, 'dex').body }), watch(s, 'marlow', null), gesture(s, 'ollie', null), face(s, 'ollie', 'dazed'))),
    at(55.9, (s) => (P(s, 'fenn').body.turnTo(Math.PI), P(s, 'fenn').body.reach('R', flat.bag, { ease: 0.6 }), watch(s, 'fenn', flat.bag))),
    at(56.9, (s) => (take(s, 'fenn', 'R', flat.bag), watch(s, 'fenn', null), face(s, 'fenn', null))),
    at(57.3, (s) => P(s, 'fenn').body.goTo(MARK.fennDoor[0], MARK.fennDoor[1])),
    at(57.5, (s) => (watch(s, 'sam', 'fenn'), face(s, 'sam', 'fear'))),
    say(59.3, 'marlow', 'Enjoy your breakfast.', 1.5),
    at(59.3, (s) => (watch(s, 'marlow', 'dex'), face(s, 'marlow', 'grin', 0.7))),
    at(61.0, (s) => (P(s, 'marlow').body.goTo(DOOR_X, -4.6), watch(s, 'marlow', null), face(s, 'marlow', null))),
    at(61.6, (s) => P(s, 'fenn').body.goTo(DOOR_X, -3.7)),
    at(64.2, (s) => s.move(0.8, (u) => (flat.door.rotation.y = -1.85 * (1 - u)))),
    // ---- 10. and are gone ----
    shot(64.4, { name: 'after', from: [0.5, 1.7, 5.3], at: [0.05, 0.9, -0.3], fov: 42, to: { from: [0.5, 1.8, 5.8] } }),
    at(64.6, (s) => {
      gesture(s, 'dex', 'Facepalm', { part: 'R' });
      face(s, 'dex', 'tired');
      face(s, 'sam', 'puff');
      face(s, 'ollie', 'dazed');
      for (const who of ['dex', 'ollie', 'sam']) watch(s, who, null);
    }),
    say(66.2, 'ollie', 'He took your burger.', 1.5),
    at(66.2, (s) => watch(s, 'ollie', 'dex')),
  ];
  return { length: 69, sheet, begin, furnish };
}
