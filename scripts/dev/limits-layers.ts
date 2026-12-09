// What `limits.ts --doll` and `--layers` run: the rag doll over a sweep of falls, and each run-time layer through what it does.
import '../../src/node';
import { Object3D, Vector3 } from 'three';
import { BoneName, Carrier, CLIP_INFO, ClipName, Flexoid, FlexoidConfig, Ladder, LadderClimb, leanTrunk, Ledge, LedgeClimb, Locomotion, Planter, PRESETS, Ragdoll, Strain, Terrain, turnChest, turnHead, withinLimits } from '../../src';

const DT = 1 / 60;
const BODIES = ['Orc', 'Scrapper', 'Knight'], CLIPS: ClipName[] = ['Idle', 'Walk', 'Run'], BONES: BoneName[] = ['Head', 'Chest', 'Hips', 'LeftLowerLeg'];
const DIRS: [number, number, number][] = [[0, 0, -1], [0, 0, 1], [1, 0, 0], [-1, 0, 0], [0.7, 0, -0.7], [-0.7, 0, 0.7], [0.5, 0.5, -0.7]];

export interface Sweep {
  falls: number; out: number; outAtRest: number; frames: number; framesOut: number; unrested: number; restMean: number; restMost: number; side: number; sunk: number; under: number; underFrames: number; underAtRest: number; off: number; offFrames: number; offWhere: string; offBy: Record<string, number>; offAtRest: number; pops: number; popWhere: string[]; standing: string[];
  worst: [string, { over: number; falls: number; frames: number; where: string }][];
}
/** Every `nth` of the 252 falls (three bodies, three clips, four bones struck, seven ways), each followed until it lies still. */
export function dollSweep(nth = 1, slack = 0.5, Doll: typeof Ragdoll = Ragdoll): Sweep {
  const r: Sweep = { falls: 0, out: 0, outAtRest: 0, frames: 0, framesOut: 0, unrested: 0, restMean: 0, restMost: 0, side: 0, sunk: 0, under: 0, underFrames: 0, underAtRest: 0, off: 0, offFrames: 0, offWhere: '', offBy: {}, offAtRest: 0, pops: 0, popWhere: [], standing: [], worst: [] };
  const worst = new Map<string, { over: number; falls: number; frames: number; where: string }>();
  let k = 0;
  const v = new Vector3();
  for (const body of BODIES) {
    const f = new Flexoid(PRESETS[body], { faceResolution: 64 });
    for (const clip of CLIPS) for (const bone of BONES) for (const dir of DIRS) {
      if (k++ % nth) continue;
      const doll = new Doll(f);
      f.object.position.set(0, 0, 0);
      f.object.rotation.set(0, 0, 0);
      f.play(clip, { fade: 0, at: 0.13 * (k % 7) });
      for (let i = 0; i < 6; i++) (f.update(DT), doll.update(DT));
      doll.start({ blow: { bone, dir: new Vector3(...dir), speed: 3 + (k % 3) } });
      const seen = new Set<string>(), where = `${body} ${clip} ${bone} ${dir.join(',')}`;
      let rest = -1, any = false, last: Strain[] = [];
      // a bone that jumps while its point does not: the skeleton laid another way from one frame to the next
      const was = doll.points.map(() => new Vector3()), gap = doll.points.map(() => new Vector3());
      for (let i = 1; i <= 360 && rest < 0; i++) {
        f.update(DT);
        doll.update(DT);
        last = withinLimits(f, slack);
        r.frames++;
        if (last.length) (r.framesOut++, (any = true));
        for (const s of last) {
          const key = `${s.joint.replace(/left |right /, '')} ${s.what}`, w = worst.get(key) ?? { over: 0, falls: 0, frames: 0, where: '' };
          w.frames++;
          if (!seen.has(key)) (seen.add(key), w.falls++);
          if (s.over > w.over) (w.over = s.over), (w.where = where);
          worst.set(key, w);
        }
        let far = 0, pop = 0, deep = 0;
        doll.points.forEach((p, n) => {
          r.sunk = Math.max(r.sunk, p.radius - p.at.y);
          if (p.bone === 'Head') return;
          const off = f.getBone(p.bone).getWorldPosition(v).distanceTo(p.at);
          deep = Math.max(deep, p.radius - v.y);
          far = Math.max(far, off);
          if (off > 0.04) r.offBy[p.bone.replace(/Left|Right/, '')] = (r.offBy[p.bone.replace(/Left|Right/, '')] ?? 0) + 1;
          if (off > r.off) (r.off = off), (r.offWhere = `${p.bone} at ${(i * DT).toFixed(2)} s of ${where} [${k - 1}]`);
          v.sub(p.at);
          if (i > 1) pop = Math.max(pop, v.distanceTo(gap[n]));
          gap[n].copy(v);
        });
        if (pop > 0.08) (r.pops++, r.popWhere.length < 12 && r.popWhere.push(`${k - 1}@${(i * DT).toFixed(2)}:${(pop * 100).toFixed(0)}`));
        r.under = Math.max(r.under, deep);
        if (deep > 0.03) r.underFrames++;
        if (doll.atRest) r.underAtRest = Math.max(r.underAtRest, deep);
        if (far > 0.04) r.offFrames++;
        if (doll.atRest) r.offAtRest = Math.max(r.offAtRest, far);
        if (doll.atRest) rest = i * DT;
      }
      r.falls++;
      if (any) r.out++;
      if (last.length) r.outAtRest++;
      if (rest < 0) r.unrested++;
      else (r.restMean += rest), (r.restMost = Math.max(r.restMost, rest));
      const P = (name: BoneName) => doll.points.find((p) => p.bone === name)!.at;
      if (Math.abs(P('LeftUpperArm').clone().sub(P('RightUpperArm')).cross(P('Neck').clone().sub(P('Chest'))).normalize().y) < 0.6) r.side++;
      // a shin or a forearm left standing on its knee or its elbow: nothing limp stays so
      for (const [low, high] of [['LeftLowerLeg', 'LeftFoot'], ['RightLowerLeg', 'RightFoot'], ['LeftLowerArm', 'LeftHand'], ['RightLowerArm', 'RightHand']] as [BoneName, BoneName][]) {
        const up = P(high).clone().sub(P(low));
        if (up.y / up.length() > 0.8) r.standing.push(`${k - 1}:${high}`);
      }
      doll.release(0);
      f.update(0);
    }
  }
  r.restMean /= Math.max(1, r.falls - r.unrested);
  r.worst = [...worst.entries()].sort((a, b) => b[1].over - a[1].over);
  return r;
}

type Found = (Strain & { when: string })[];
/** The worst of each joint's turns that leave their range while `run` goes through its frames, `seen` called on each. */
function watch(f: Flexoid, run: (seen: (when: string) => void) => void): Found {
  const worst = new Map<string, Strain & { when: string }>();
  run((when) => {
    for (const s of withinLimits(f)) {
      const key = `${s.joint} ${s.what}`, was = worst.get(key);
      if (!was || s.over > was.over) worst.set(key, { ...s, when });
    }
  });
  return [...worst.values()].sort((a, b) => b.over - a.over);
}
const LAYER_BODIES: [string, FlexoidConfig][] = [['Scrapper', PRESETS.Scrapper], ['Orc', PRESETS.Orc], ['small', { body: { height: 1.45 } }]];

/** Each layer through what it does, on three bodies, and what it leaves out of range at its worst. */
export function layers(): [string, Found][] {
  const out: [string, Found][] = [];
  for (const [body, config] of LAYER_BODIES) {
    const make = () => new Flexoid(config, { faceResolution: 64 });
    // the feet planted: walking and running up, down and across a slope
    for (const [name, gx, gz] of [['down a slope of 0.35', 0, -0.35], ['up it', 0, 0.35], ['across it', 0.35, 0]] as [string, number, number][]) for (const gait of ['Walk', 'Run'] as const) {
      const f = make(), go = new Locomotion(f), terrain: Terrain = { ground: (x, z) => gx * x + gz * z }, feet = new Planter(f, terrain), root = f.object;
      out.push([`${body}: Planter, ${gait} ${name}`, watch(f, (seen) => {
        for (let i = 0; i < 360; i++) {
          root.position.z += go.update(DT, go.speedOf(gait)) * DT;
          root.position.y = terrain.ground(root.position.x, root.position.z);
          f.update(DT);
          feet.update(DT);
          if (i > 30) seen(`at ${(i * DT).toFixed(2)} s`);
        }
      })]);
    }
    // carrying: the World view's loads, picked up, carried round a bend and put down
    for (const [name, w, h, d, mass] of [['tin', 0.22, 0.26, 0.22, 3], ['pail', 0.3, 0.32, 0.3, 9], ['box', 0.46, 0.36, 0.36, 12], ['big box', 0.75, 0.62, 0.5, 9], ['sack', 0.5, 0.3, 0.34, 28], ['heavy crate', 0.52, 0.48, 0.44, 40]] as [string, number, number, number, number][]) {
      const f = make(), arms = new Carrier(f), go = new Locomotion(f), root = f.object, thing = new Object3D(), size = new Vector3(w, h, d);
      thing.position.set(0, h / 2, 1.5);
      thing.updateMatrixWorld(true);
      f.play('Idle', { fade: 0 });
      const what = { kind: 'carry' as const, size, mass, at: thing.position.clone(), yaw: 0 }, stand = Carrier.stand(what, new Vector3(), f.rig.params.height);
      root.position.copy(stand.at);
      root.rotation.y = stand.yaw;
      root.updateMatrixWorld(true);
      let heading = stand.yaw, walking = false, t = 0, stage = 'taking';
      out.push([`${body}: Carrier, the ${name}`, watch(f, (seen) => {
        const frame = () => {
          arms.update(DT);
          if (walking) {
            go.stride = arms.stride;
            const speed = go.update(DT, Math.min(go.speedOf('Walk'), go.speedOf('Walk') * arms.pace * arms.stride));
            root.rotation.y = heading;
            root.position.x += Math.sin(heading) * speed * DT;
            root.position.z += Math.cos(heading) * speed * DT;
          }
          f.update(DT);
          arms.pose();
          root.updateMatrixWorld(true);
          seen(`${stage}, at ${((t += DT)).toFixed(2)} s (${arms.way})`);
        };
        arms.take(thing, what);
        for (let i = 0; i < 300 && arms.busy; i++) frame();
        (stage = 'held'), (walking = true);
        for (let i = 0; i < 150; i++) frame();
        for (let i = 0; i < 120; i++) (heading += 1.2 * DT), frame();
        go.reset();
        f.play('Idle', { fade: 0.2 });
        walking = false;
        for (let i = 0; i < 30; i++) frame();
        stage = 'putting down';
        arms.put();
        for (let i = 0; i < 300 && arms.thing; i++) frame();
      })]);
    }
    // a ladder, up and then down again
    {
      const l: Ladder = { kind: 'ladder', base: new Vector3(1, 0, 2), facing: new Vector3(0, 0, 1), top: 2.8, spacing: 0.28, first: 0.28, width: 0.46, over: 1 };
      for (const turn of [0, 200]) {
        const f = make(), climb = new LadderClimb(f, l);
        climb.start();
        out.push([`${body}: LadderClimb, ${turn ? 'up and down again' : 'up and off at the top'}`, watch(f, (seen) => {
          for (let i = 0; i < 1500 && !climb.done; i++) {
            climb.update(DT, turn && i >= turn ? -1 : 1);
            f.object.position.copy(climb.at);
            f.object.rotation.y = climb.yaw;
            f.update(DT);
            climb.pose();
            seen(`at ${(i * DT).toFixed(2)} s, ${climb.at.y.toFixed(2)} m up`);
          }
        })]);
      }
    }
    // ledges of every height there is a way onto
    for (const h of [0.3, 0.6, 0.8, 1, 1.25, 1.5, 1.8, 2.1, 2.4]) {
      const ledge: Ledge = { kind: 'ledge', a: new Vector3(-1, h, 3), b: new Vector3(1, h, 3), inward: new Vector3(0, 0, 1), depth: 2 };
      const f = make(), climb = new LedgeClimb(f);
      f.play('Idle', { fade: 0 });
      const way = climb.start(ledge, new Vector3(0.2, 0, 2.5));
      if (!way) continue;
      out.push([`${body}: LedgeClimb, ${h} m (${way})`, watch(f, (seen) => {
        for (let i = 0; i < 600 && !climb.done; i++) {
          climb.update(DT);
          f.object.position.copy(climb.at);
          f.object.rotation.y = climb.yaw;
          f.update(DT);
          climb.pose();
          seen(`at ${(i * DT).toFixed(2)} s`);
        }
      })]);
    }
    // the chest and the head turned, and the trunk leant, as far as the World view turns and leans them, over clips that turn them too
    for (const clip of ['Idle', 'LookAround', 'Walk', 'Run', 'Talk', 'Dance', 'Punch'] as ClipName[]) {
      const f = make(), d = CLIP_INFO[clip].duration, action = f.play(clip, { fade: 0 });
      for (const [name, lay] of [
        ['turnChest ±30, leant ±10', (k: number) => turnChest(f, f.object, 30 * k, 10 * k)], ['turnHead ±65, down ±20', (k: number) => turnHead(f, f.object, 65 * k, 20 * k)],
        ['leanTrunk ±16 back, ±16 aside', (k: number) => leanTrunk(f, f.object, 16 * k, 16 * k)],
        ['all three', (k: number) => (leanTrunk(f, f.object, 16 * k, 16 * k), turnChest(f, f.object, 30 * k, 10 * k), turnHead(f, f.object, 65 * k, 20 * k))],
      ] as [string, (k: number) => void][]) {
        const found = watch(f, (seen) => {
          for (const k of [1, -1]) for (let i = 0; i <= 40; i++) {
            action.time = Math.min((i / 40) * d, d - 1e-4);
            f.update(0);
            lay(k);
            seen(`${k > 0 ? '+' : '-'} at ${action.time.toFixed(2)} s`);
          }
          (leanTrunk(f, f.object, 0), turnChest(f, f.object, 0), turnHead(f, f.object, 0));
        });
        out.push([`${body}: ${name} over ${clip}`, found]);
      }
    }
  }
  return out;
}
