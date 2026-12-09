// The breakfast scene played headless from the top, with stand-in actors (the bodies, not the Workshop's level of
// detail): each performer's changes of state as they come, and anyone still on the way after 8 s, which is a walk
// that will not arrive. A check for the acting API that the tests do not make: npx tsx scripts/dev/scene-run.ts
import '../../src/node';
import * as THREE from 'three';
import { Cast, Flexoid, solidWorld } from '../../src';
import { breakfast, CASTING } from '../../demo/preview/breakfast';
import { Player, Show } from '../../demo/preview/cues';
import { Flat } from '../../demo/preview/flat';

// (textures are drawn on nothing: a canvas whose context takes every call)
const any: unknown = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : any), apply: () => any, set: () => true });
(globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => any }) };
const flat = new Flat(), cast = new Cast({ terrain: solidWorld(flat.solids) });
const players: Player[] = Object.keys(CASTING).map((name) => {
  const flex = new Flexoid(CASTING[name]), root = new THREE.Group();
  root.add(flex.object);
  flat.root.add(root);
  const actor = { flex, root, play: (n: never, o: never) => flex.play(n, o), bone: (b: never, out = new THREE.Vector3()) => flex.getBone(b).getWorldPosition(out) };
  return { name, actor: actor as never, body: cast.add(flex, { root, play: (n, o) => flex.play(n, o) }) };
});
const scene = breakfast(flat);
scene.furnish(Object.fromEntries(players.map((p) => [p.name, p])));
const show = new Show(cast, players, scene.sheet, scene.length, scene.begin);
const last: Record<string, string> = {}, since: Record<string, number> = {};
const f2 = (v: number) => v.toFixed(2);
const DT = 1 / 30;
let stuck = 0;
const named = new Map(players.map((p) => [p.body, p.name]));
cast.on((e) => void (e.kind === 'short' && console.log(f2(show.time).padStart(6), (named.get(e.who) ?? '?').padEnd(7), `${e.hand} short by ${f2(e.by)}`)));
while (show.time < scene.length) {
  show.update(DT);
  for (const p of players) {
    const b = p.body, s = `${b.state}${b.seat ? ' seated' : ''}${b.busy ? ' busy' : ''}`;
    if (s !== last[p.name]) {
      console.log(f2(show.time).padStart(6), p.name.padEnd(7), s.padEnd(22), `at ${f2(b.at.x)} ${f2(b.at.z)}`);
      last[p.name] = s;
      since[p.name] = show.time;
    } else if (b.state === 'going' && show.time - since[p.name] > 8) {
      console.log(f2(show.time).padStart(6), p.name.padEnd(7), 'STUCK going', `at ${f2(b.at.x)} ${f2(b.at.z)}`);
      since[p.name] = show.time;
      stuck++;
    }
  }
}
console.log('end', f2(show.time), 'stuck', stuck);
