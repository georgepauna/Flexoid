// How far the arms, the hands and the legs go into a box while it is picked up, carried about and put down.
//   npx tsx scripts/dev/carrybox.ts [preset or all] [w,h,d,mass | all] [box yaw °, as the body sees it]
// Per body and box: the way it is carried, the deepest any part gets into the box (cm at 1.75 m) while lifting, held and
// walking, and putting down, the part that did it, and how far the box was turned between the floor and the arms (°).
import '../../src/node';
import { Object3D, Quaternion, Vector3 } from 'three';
import { BoneName, Carrier, fingerBones, Flexoid, FlexoidConfig, Locomotion, PRESETS } from '../../src';

const DT = 1 / 60;
/** The World view's six, and a sweep beyond them: w, h, d, kg. */
export const BOXES: [number, number, number, number][] = [[0.22, 0.26, 0.22, 3], [0.3, 0.32, 0.3, 9], [0.46, 0.36, 0.36, 12], [0.75, 0.62, 0.5, 9], [0.5, 0.3, 0.34, 28], [0.52, 0.48, 0.44, 40], [0.34, 0.3, 0.3, 14], [0.6, 0.3, 0.4, 16], [0.4, 0.7, 0.4, 10], [0.95, 0.5, 0.45, 8], [0.5, 0.5, 0.8, 12], [0.3, 0.2, 0.6, 15]];
const BODIES: Record<string, FlexoidConfig> = { Scrapper: PRESETS.Scrapper, Orc: PRESETS.Orc, Knight: PRESETS.Knight, child: { age: 'child' }, small: { body: { height: 1.5 }, frame: 'feminine', build: 'slight' } as FlexoidConfig, heavy: { build: 'heavy' } };
/** Capsules of the body that should stay out of a box: from, to, radius (m at 1.75 m). */
const PARTS: [string, BoneName, BoneName, number, 'arm' | 'leg'][] = (['Left', 'Right'] as const).flatMap((s): [string, BoneName, BoneName, number, 'arm' | 'leg'][] => [
  [`${s} upper arm`, `${s}UpperArm`, `${s}LowerArm`, 0.04, 'arm'],
  [`${s} forearm`, `${s}LowerArm`, `${s}Hand`, 0.032, 'arm'],
  [`${s} thigh`, `${s}UpperLeg`, `${s}LowerLeg`, 0.06, 'leg'],
  [`${s} shin`, `${s}LowerLeg`, `${s}Foot`, 0.04, 'leg'],
]);
const a = new Vector3(), b = new Vector3(), p = new Vector3(), inv = new Quaternion();

/** How deep a ball is in a box (over 0: inside), the box at `at` turned `q`, `half` its half sizes. */
function into(point: Vector3, r: number, at: Vector3, q: Quaternion, half: Vector3): number {
  p.copy(point).sub(at).applyQuaternion(inv.copy(q).invert());
  const dx = Math.abs(p.x) - half.x, dy = Math.abs(p.y) - half.y, dz = Math.abs(p.z) - half.z;
  const out = Math.hypot(Math.max(dx, 0), Math.max(dy, 0), Math.max(dz, 0));
  return r - (out > 0 ? out : Math.max(dx, dy, dz));
}

export interface Trial {
  way: string;
  /** Deepest in the box, metres at 1.75 m, and which part: arms and hands, and legs. */
  arms: { up: number; held: number; down: number; part: string };
  legs: { up: number; held: number; down: number; part: string };
  /** How far the box was turned about Y between lying and carried, degrees. */
  turned: number;
}

/** One box picked up by one body, carried standing, walking and round a bend, and put down. `yaw`: how the box lies, as the body sees it. */
export function carryTrial(config: FlexoidConfig, [w, h, d, mass]: number[], yaw = 0): Trial {
  const f = new Flexoid(config), arms = new Carrier(f), go = new Locomotion(f), K = f.rig.K, size = new Vector3(w, h, d), half = size.clone().multiplyScalar(0.5);
  const thing = new Object3D(), root = f.object;
  thing.position.set(0, h / 2, 1.5);
  thing.rotation.y = (yaw * Math.PI) / 180;
  thing.updateMatrixWorld(true);
  f.play('Idle', { fade: 0 });
  const yaw0 = thing.rotation.y, what = { kind: 'carry' as const, size, mass, at: thing.position.clone(), yaw: yaw0 };
  // walked up to from the origin: it stands where the carrier says, square to the side it came to
  const stand = Carrier.stand(what, new Vector3(), f.rig.params.height);
  root.position.copy(stand.at);
  root.rotation.y = stand.yaw;
  root.updateMatrixWorld(true);
  const out: Trial = { way: '', arms: { up: -9, held: -9, down: -9, part: '' }, legs: { up: -9, held: -9, down: -9, part: '' }, turned: 0 };
  let stage: 'up' | 'held' | 'down' = 'up', heading = stand.yaw, speed = 0, worstA = -9, worstL = -9;
  let n = 0;
  const frame = () => {
    n++;
    const set = arms.update(DT);
    if (stage === 'held') {
      go.stride = arms.stride;
      speed = go.update(DT, Math.min(go.speedOf('Walk'), go.speedOf('Walk') * arms.pace * arms.stride));
      root.rotation.y = heading;
      root.position.x += Math.sin(heading) * speed * DT;
      root.position.z += Math.cos(heading) * speed * DT;
    }
    f.update(DT);
    arms.pose();
    root.updateMatrixWorld(true);
    thing.updateMatrixWorld(true);
    if (arms.way === 'hand') return set;
    for (const [name, from, to, r, kind] of PARTS) {
      f.getBone(from).getWorldPosition(a);
      f.getBone(to).getWorldPosition(b);
      let deepest = -9;
      for (let i = 0; i <= 8; i++) deepest = Math.max(deepest, into(p.copy(a).lerp(b, i / 8).clone(), r * K, thing.position, thing.quaternion, half));
      const o = kind === 'arm' ? out.arms : out.legs;
      o[stage] = Math.max(o[stage], deepest / K);
      if (process.env.DEBUG && kind === 'arm' && deepest > 0.02 * K) console.log(`  ${(n * DT).toFixed(2)} ${stage} ${name} ${(deepest * 100).toFixed(1)}`);
      if (kind === 'arm' ? deepest > worstA : deepest > worstL) (kind === 'arm' ? (worstA = deepest) : (worstL = deepest)), (o.part = `${name} ${stage}`);
    }
    // the hands: the wrist and every finger joint
    for (const hand of ['L', 'R'] as const) {
      let deepest = into(f.getBone(hand === 'L' ? 'LeftHand' : 'RightHand').getWorldPosition(a).clone(), 0.02 * K, thing.position, thing.quaternion, half);
      for (const bone of fingerBones(hand)) deepest = Math.max(deepest, into(f.getBone(bone).getWorldPosition(a).clone(), 0.008 * K, thing.position, thing.quaternion, half));
      out.arms[stage] = Math.max(out.arms[stage], deepest / K);
      if (deepest > worstA) (worstA = deepest), (out.arms.part = `${hand} hand ${stage}`);
      if (process.env.DEBUG && deepest > 0.02 * K) console.log(`  ${(n * DT).toFixed(2)} ${stage} ${hand} hand ${(deepest * 100).toFixed(1)}`);
    }
    return set;
  };
  out.way = arms.take(thing, what);
  for (let i = 0; i < 300 && arms.busy; i++) frame();
  out.turned = (new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw0).angleTo(thing.quaternion) * 180) / Math.PI;
  stage = 'held';
  for (let i = 0; i < 30; i++) frame();
  // a walk straight on, and round a bend
  for (let i = 0; i < 150; i++) frame();
  for (let i = 0; i < 120; i++) (heading += 1.2 * DT), frame();
  go.reset();
  f.play('Idle', { fade: 0.2 });
  for (let i = 0; i < 30; i++) (speed = 0), frame();
  stage = 'down';
  arms.put();
  for (let i = 0; i < 300 && arms.thing; i++) frame();
  return out;
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('scripts/dev/carrybox.ts')) {
  const [who = 'Scrapper', what = 'all', yaw = '0'] = process.argv.slice(2);
  const cm = (v: number) => (v < -0.5 ? '   -' : (v * 100).toFixed(1).padStart(4));
  console.log('body      box w h d kg              way    arms: up held down  worst              legs: up held down  worst              turned');
  for (const name of who === 'all' ? Object.keys(BODIES) : [who]) {
    const config = BODIES[name] ?? PRESETS[name];
    for (const box of what === 'all' ? BOXES : [what.split(',').map(Number)]) {
      const t = carryTrial(config, box, +yaw);
      if (t.way === 'hand') continue;
      console.log(`${name.padEnd(9)} ${box.join(' ').padEnd(24)} ${t.way.padEnd(5)}  ${cm(t.arms.up)} ${cm(t.arms.held)} ${cm(t.arms.down)}  ${t.arms.part.padEnd(22)} ${cm(t.legs.up)} ${cm(t.legs.held)} ${cm(t.legs.down)}  ${t.legs.part.padEnd(22)} ${t.turned.toFixed(0)}°`);
    }
  }
}
