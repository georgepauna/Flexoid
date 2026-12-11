// A scene of the preview played headless from the top, with stand-in actors (the bodies, not the Workshop's level of
// detail): each performer's changes of state as they come, and anyone still on the way after 8 s, which is a walk
// that will not arrive. A check for the acting API that the tests do not make: npx tsx scripts/dev/scene-run.ts [name]
// (`breakfast` if none is named; the names are `SCENES` in demo/preview/scenes.ts).
// With --bends, every joint that leaves what a body bends to (`src/anim/limits.ts`) on the way, by how much and when.
// With --cameras, every shot that does not hold still: how far its aim and its camera went to and fro over what a pan
// or a track from where it began to where it ended takes (a shot that follows a head as it nods or shakes does that).
// With --pause, the scene is paused every 0.7 s (a frame of no time, `cast.update(0)`), and every moment at which that
// moves a bone or the camera is listed: a paused picture is the picture that was played.
import '../../src/node';
import * as THREE from 'three';
import { Cast, Flexoid, solidWorld, Strain, withinLimits } from '../../src';
import { Player, Show } from '../../demo/preview/cues';
import { SCENES } from '../../demo/preview/scenes';

// (textures are drawn on nothing: a canvas whose context takes every call)
const any: unknown = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : any), apply: () => any, set: () => true });
(globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => any }) };
const asked = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'breakfast', def = SCENES.find((d) => d.name === asked);
if (!def) throw new Error(`${asked}: no such scene (${SCENES.map((d) => d.name).join(', ')})`);
const flat = def.set(), cast = new Cast({ terrain: solidWorld(flat.solids, flat.ground) }), CASTING = def.casting;
const players: Player[] = Object.keys(CASTING).map((name) => {
  const flex = new Flexoid(CASTING[name]), root = new THREE.Group();
  root.add(flex.object);
  flat.root.add(root);
  const actor = { flex, root, play: (n: never, o: never) => flex.play(n, o), bone: (b: never, out = new THREE.Vector3()) => flex.getBone(b).getWorldPosition(out) };
  return { name, actor: actor as never, body: cast.add(flex, { root, play: (n, o) => flex.play(n, o) }) };
});
const scene = def.stage(flat);
scene.furnish?.(Object.fromEntries(players.map((p) => [p.name, p])));
const show = new Show(cast, players, scene.sheet, scene.length, scene.begin);
const last: Record<string, string> = {}, since: Record<string, number> = {};
const f2 = (v: number) => v.toFixed(2);
const DT = 1 / 30;
let stuck = 0;
const bends = process.argv.includes('--bends'), worst = new Map<string, Strain & { t: number; frames: number }>();
const before = new Map<string, [THREE.Vector3, THREE.Vector3] | null>();
const note = (key: string, st: Strain) => {
  const was = worst.get(key);
  worst.set(key, !was || st.over > was.over ? { ...st, t: show.time, frames: (was?.frames ?? 0) + 1 } : { ...was, frames: was.frames + 1 });
};
const cameras = process.argv.includes('--cameras'), DEG = 180 / Math.PI;
type Held = { name: string; t: number; fov: number; aim0: THREE.Vector3; aim: THREE.Vector3; from0: THREE.Vector3; from: THREE.Vector3; turned: number; gone: number };
const shots: Held[] = [];
let held: Held | null = null, shot = -2;
const filmed = () => {
  const v = show.view, aim = v.at.clone().sub(v.from).normalize();
  if (v.shot !== shot || !held) shots.push((held = { name: v.name, t: show.time, fov: v.fov, aim0: aim.clone(), aim, from0: v.from.clone(), from: v.from.clone(), turned: 0, gone: 0 }));
  shot = v.shot;
  held.turned += held.aim.angleTo(aim) * DEG;
  held.gone += held.from.distanceTo(v.from);
  held.aim.copy(aim);
  held.from.copy(v.from);
};
const named = new Map(players.map((p) => [p.body, p.name]));
const pause = process.argv.includes('--pause'), seen = () => {
  flat.root.updateMatrixWorld(true);
  const m = new Map<string, THREE.Vector3>([['camera', show.view.from.clone()], ['its aim', show.view.at.clone()]]);
  for (const p of players) for (const [name, b] of Object.entries(p.actor.flex.bones)) m.set(`${p.name} ${name}`, b.getWorldPosition(new THREE.Vector3()));
  return m;
};
let frames = 0, paused = 0;
cast.on((e) => void (e.kind === 'short' && console.log(f2(show.time).padStart(6), (named.get(e.who) ?? '?').padEnd(7), `${e.hand} short by ${f2(e.by)}`)));
while (show.time < scene.length) {
  show.update(DT);
  if (pause && ++frames % 21 === 0) {
    const was = seen();
    show.update(0);
    const moved = [...seen()].map(([k, v]): [string, number] => [k, v.distanceTo(was.get(k)!)]).filter(([, d]) => d > 5e-4).sort((a, b) => b[1] - a[1]);
    if (moved.length) paused++, console.log(f2(show.time).padStart(6), `paused: ${moved.length} moved,`, moved.slice(0, 3).map(([k, d]) => `${k} ${(d * 100).toFixed(1)} cm`).join(', '));
  }
  if (cameras) filmed();
  for (const p of players) {
    if (bends) {
      for (const st of withinLimits(p.actor.flex, 1)) note(`${p.name} ${st.joint} ${st.what}`, st);
      // and what is inside every range and still not how a body does it: an elbow lifted over its shoulder with the hand
      // hanging under it, a trunk bowed to a thing that is over the shoulder, a trunk leant back or far aside
      const f = p.actor.flex, K = f.rig.params.height / 1.75, at = (b: string) => f.getBone(b as never).getWorldPosition(new THREE.Vector3());
      const odd = (what: string, value: number, max: number) => value > max && note(`${p.name} ${what}`, { joint: p.name, what, value, range: { joint: '', what, min: 0, max }, over: value - max });
      const hips = at('Hips'), up = at('Neck').sub(hips), yaw = p.body.yaw, fwd = Math.atan2(up.x * Math.sin(yaw) + up.z * Math.cos(yaw), up.y) * 57.3, aside = Math.atan2(up.x * Math.cos(yaw) - up.z * Math.sin(yaw), up.y) * 57.3;
      for (const hand of ['L', 'R'] as const) {
        const side = hand === 'L' ? 'Left' : 'Right', S = at(`${side}UpperArm`), E = at(`${side}LowerArm`), W = at(`${side}Hand`), arm = (p.body as never as { arms: Record<string, { on: unknown; at: THREE.Vector3; weight: number; live: boolean }> }).arms[hand];
        // (an elbow that goes round faster than its hand moves has jumped from one side to another)
        const key = p.name + hand, el = E.clone().sub(S), wr = W.clone().sub(S), was = before.get(key);
        before.set(key, arm.live ? [el, wr] : null);
        // (and an elbow, or the middle of a forearm, inside the ribs: the barrel a clip's arms are kept out of)
        const chest = f.getBone('Chest'), back = chest.getWorldQuaternion(new THREE.Quaternion()).invert(), cp = chest.getWorldPosition(new THREE.Vector3());
        const wide = f.rig.dims.shX * 0.86 * K, thick = (0.105 * (f.rig.params.chest ?? 1) + 0.03 * (f.rig.params.bust ?? 0)) * K;
        const into = (c: THREE.Vector3) => {
          const q = c.clone().sub(cp).applyQuaternion(back);
          if (q.y < -0.45 * K || q.y > 0.16 * K) return 0;
          const deep = (q.z < 0 ? 0.85 : 1) * thick, e = Math.hypot(q.x / wide, q.z / deep);
          return e < 1 ? (1 - e) * deep : 0;
        };
        odd(`${hand} arm inside the trunk, cm`, (Math.max(into(E), into(E.clone().lerp(W, 0.5))) * 100) / K, 1.5);
        if (!arm.live) continue;
        if (was) odd(`${hand} elbow jumps, cm a frame`, ((el.distanceTo(was[0]) - 1.5 * wr.distanceTo(was[1])) * 100) / K, 6);
        odd(`${hand} elbow over shoulder, cm`, Math.min(E.y - S.y, E.y - W.y) * 100 / K, 4);
        if (arm.on && arm.weight > 0.5 && arm.at.y > S.y + 0.16 * K) odd(`${hand} bow to a thing overhead`, fwd, 20);
        // (one who sits or lies on the ground leans as that has it: it is a reach from the feet that should not lean the trunk)
        if (hips.y - p.body.at.y > 0.5 * K) odd(`${hand} bow`, fwd, 50), odd(`${hand} lean back`, -fwd, 12), odd(`${hand} lean aside`, Math.abs(aside), 22);
      }
    }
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
for (const [key, w] of [...worst].sort((a, b) => b[1].over - a[1].over))
  console.log(`   ${key.padEnd(40)} ${w.value.toFixed(0).padStart(5)}  (${w.range.min.toFixed(0)} to ${w.range.max.toFixed(0)})  ${w.over.toFixed(0).padStart(3)} over at ${f2(w.t)}, ${w.frames} frames`);
let unsteady = 0;
for (const h of shots) {
  const fro = h.turned - h.aim0.angleTo(h.aim) * DEG, about = h.gone - h.from0.distanceTo(h.from);
  if (fro < 1 && about < 0.05) continue;
  unsteady++;
  console.log(`   ${f2(h.t).padStart(6)} ${h.name.padEnd(26)} its aim goes ${fro.toFixed(1)}° to and fro (it sees ${h.fov.toFixed(0)}°), the camera ${(about * 100).toFixed(0)} cm`);
}
console.log('end', f2(show.time), 'stuck', stuck, ...(bends ? ['bends', worst.size] : []), ...(cameras ? ['unsteady shots', unsteady, 'of', shots.length] : []), ...(pause ? ['moved in a pause', paused] : []));
