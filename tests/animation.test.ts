import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AnimationMixer, Box3, CylinderGeometry, Group, Mesh, MeshStandardMaterial, Object3D, Quaternion, Scene, SkinnedMesh, Vector3 } from 'three';
import '../src/node';
import * as FLEXOID from '../src/index';
import { BOTTLE, BOW, ClipProp, clipsOf, placesOf, describeProps, eyeOf, mouthOf, gripFrame, GAUGE, SCANNER, TELESCOPE, getProp, listProps, makeProp, PROP_IDS, PROP_KINDS, PropId, Locomotion, mannerOf, bakeClip, clipMotion, flight, GRAVITY, HELD_UP, late, LEG, LIMITS, massCentre, rise, weightFaults, BONE_NAMES, CLIP_GROUPS, CLIP_INFO, ClipName, exportGLB, fingerBones, Flexoid, FlexoidConfig, gestureBones, Gestures, GRIP_NAMES, HandGrip, LEADS, lowerBody, marksPassed, PRESETS, randomPerson, reachEnd, reachTo, RESPONSES, struckFrom, upperBody, propHandling, propSpots, Pose } from '../src';
import { BODIES } from './kit';
import { HANG_BONES } from '../src';
import { armTurn, TURN_BONES } from '../src/index';

const DEG = Math.PI / 180;
const HANGS: readonly string[] = HANG_BONES;

describe('animation', () => {
  it.each(Object.keys(BODIES))('bakes every clip with finite, loopable keys, on the %s body', (body) => {
    const f = new Flexoid({ body: BODIES[body] });
    for (const name of Flexoid.animations) {
      const clip = f.getClip(name);
      expect(clip.duration).toBeCloseTo(CLIP_INFO[name].duration, 5);
      for (const track of clip.tracks) {
        for (const v of track.values) if (!isFinite(v)) throw new Error(`${name}: ${track.name} has a non-finite key`);
        if (CLIP_INFO[name].loop) {
          const n = track.getValueSize();
          const first = Array.from(track.values.slice(0, n));
          const last = Array.from(track.values.slice(-n));
          first.forEach((v, i) => expect(Math.abs(Math.abs(v) - Math.abs(last[i])), `${name}: ${track.name} loops`).toBeLessThan(1e-4));
        }
      }
    }
  });

  it('files every clip in a group and has the staples games ask for', () => {
    for (const name of Flexoid.animations) expect(CLIP_GROUPS, name).toContain(CLIP_INFO[name].group);
    for (const group of CLIP_GROUPS) expect(Flexoid.animations.some((n) => CLIP_INFO[n].group === group), group).toBe(true);
    for (const name of ['Idle', 'Walk', 'Run', 'Jump', 'Sneak', 'Climb', 'Talk', 'Nod', 'Point', 'PickUp', 'Interact', 'Give', 'Punch', 'Hit', 'Die'] as const) {
      expect(Flexoid.animations, name).toContain(name);
    }
    for (const name of ['WalkBack', 'StrafeLeft', 'StrafeRight', 'Sprint', 'TurnLeft', 'TurnRight', 'Land', 'Roll', 'Crawl', 'Swim', 'Hang', 'Mantle'] as const) {
      expect(Flexoid.animations, name).toContain(name);
    }
    for (const name of ['Slash', 'Stab', 'Parry', 'Knockdown', 'GetUp', 'AimPistol', 'AimRifle', 'Reload', 'Chop', 'Mine', 'Fish', 'Eat', 'Drive', 'Ride'] as const) {
      expect(Flexoid.animations, name).toContain(name);
    }
    expect(Flexoid.animations.length).toBeGreaterThan(110);
  });

  it('says how the character moves while a clip plays', () => {
    for (const name of Flexoid.animations) {
      const info = CLIP_INFO[name];
      if (info.heading !== undefined) expect(info.speed, `${name}: a heading goes with a speed`).toBeGreaterThan(0);
      if (info.holds || info.ends || info.turn) expect(info.loop, `${name}: ends somewhere else, so it cannot loop`).toBe(false);
    }
    expect(CLIP_INFO.Walk.heading ?? 0).toBe(0);
    expect(CLIP_INFO.WalkBack.heading).toBe(180);
    expect(CLIP_INFO.StrafeLeft.heading).toBe(90);
    expect(CLIP_INFO.StrafeRight.heading).toBe(-90);
    expect(CLIP_INFO.TurnLeft.turn).toBe(90);
    expect(CLIP_INFO.TurnRight.turn).toBe(-90);
    expect(CLIP_INFO.Mantle.ends?.[1]).toBeGreaterThan(1.5);
    expect(CLIP_INFO.Sprint.speed!).toBeGreaterThan(CLIP_INFO.Run.speed!);
  });

  it('dodges over ground the feet hold on to, and stands where it is going before it ends', () => {
    const ways: [ClipName, number | undefined][] = [['DodgeBack', 180], ['DodgeLeft', 90], ['DodgeRight', -90], ['DodgeBackLeft', 135], ['DodgeBackRight', -135], ['DodgeAheadLeft', 45], ['DodgeAheadRight', -45], ['DodgeRoll', undefined]];
    const p = new Vector3();
    for (const f of [new Flexoid({}, { faceResolution: 64 }), new Flexoid({ body: { height: 1.52 } }, { faceResolution: 64 })]) for (const [name, heading] of ways) {
      const info = CLIP_INFO[name], h = ((heading ?? 0) * Math.PI) / 180, K = f.rig.K;
      expect([info.speed! * info.travels!, info.travels, info.heading, info.into], name).toEqual([5, 0.5, heading, 'Guard']);
      expect(info.marks!.some((m) => (m.kind === 'land' || m.kind === 'step') && m.t <= info.travels!), name).toBe(true);
      const action = f.play(name, { fade: 0 }), held: Partial<Record<'Left' | 'Right', Vector3>> = {};
      let stood = 0;
      // (the frames the clip has: between two of them a foot that leaves the ground is on its way up)
      for (let i = 0; i <= Math.round(info.duration * 60); i++) {
        action.time = Math.min(i / 60, info.duration - 1e-6);
        f.update(0);
        f.object.updateMatrixWorld(true);
        const way = info.speed! * Math.min(i / 60, info.travels!);
        for (const side of ['Left', 'Right'] as const) {
          f.bones[`${side}Toes`].getWorldPosition(p).divideScalar(K);
          if (p.y > 0.03) { delete held[side]; continue; }
          p.set(p.x + Math.sin(h) * way, 0, p.z + Math.cos(h) * way);
          expect((held[side] ??= p.clone()).distanceTo(p), `${name}: the ${side} foot at ${(i / 60).toFixed(2)} s`).toBeLessThan(0.02);
          stood++;
        }
      }
      expect(stood, name).toBeGreaterThan(50);
    }
  });

  it('gives way to a blow on the side it comes from, over a run as well, and lands on its feet when it is thrown', () => {
    const f = new Flexoid({}, { faceResolution: 64 }), head = new Vector3(), was = new Vector3(), hips = new Vector3();
    const at = (bone: 'Head' | 'Hips' | 'LeftToes' | 'RightToes', to: Vector3) => (f.object.updateMatrixWorld(true), f.bones[bone].getWorldPosition(to).divideScalar(f.rig.K));
    // [the clip, mirrored, how far the head has to be gone after 0.12 s, to the left and ahead]
    const ways: [ClipName, boolean, number, number][] = [['Hit', false, 0, -1], ['HitBehind', false, 0, 1], ['HitSide', false, 1, 0], ['HitSide', true, -1, 0]];
    for (const [name, mirror, left, ahead] of ways) {
      const info = CLIP_INFO[name];
      expect([info.gesture, info.marks![0].kind, info.marks![0].t], name).toEqual(['upper', 'struck', 0]);
      expect(info.duration, name).toBeLessThanOrEqual(0.8);
      const run = f.play('Run', { fade: 0 });
      run.time = 0.2, run.timeScale = 0;
      f.update(0), at('Head', was), at('Hips', hips);
      const foot = at('LeftToes', new Vector3());
      f.gesture(name, { mirror, fade: 0 });
      for (let i = 0; i < 12; i++) f.update(0.01);
      at('Head', head).sub(was);
      expect(head.x * left + head.z * ahead, `${name}${mirror ? ' mirrored' : ''}: the head gives way`).toBeGreaterThan(0.06);
      expect(at('Hips', new Vector3()).distanceTo(hips) + at('LeftToes', new Vector3()).distanceTo(foot), `${name}: the legs run on`).toBeLessThan(0.002);
      f.gesture(null, { fade: 0 });
    }
    // harder ones, played: from every side the head goes the way the blow does, and what a game is told to play is that
    const from: [number, string, boolean, number, number][] = [[0, 'front', false, 0, -1], [180, 'behind', false, 0, 1], [-90, 'right', false, 1, 0], [90, 'left', true, -1, 0]];
    for (const how of ['light', 'heavy', 'down', 'dead'] as const) for (const [deg, side, mirror, left, ahead] of from) for (const by of [-44, 0, 44, 360]) {
      const a = struckFrom(deg + by, how);
      expect(a, `${how} from ${deg + by}`).toEqual({ clip: a.clip, mirror, over: how === 'light', side });
      if (by || a.over) continue;
      expect([CLIP_INFO[a.clip].marks![0].kind, CLIP_INFO[a.clip].marks![0].t], a.clip).toEqual(['struck', 0]);
      const act = f.play(a.clip, { fade: 0, mirror });
      act.time = 0, f.update(0), at('Head', was);
      act.time = how === 'heavy' ? 0.25 : CLIP_INFO[a.clip].duration - 0.01, act.timeScale = 0, f.update(0), at('Head', head).sub(was);
      // (`Slain` drops on its knees first and goes over aside, whichever side it was: ahead only by a little)
      expect(head.x * left + head.z * ahead, `${a.clip}${mirror ? ' mirrored' : ''} from ${side}`).toBeGreaterThan(how === 'heavy' ? 0.15 : a.clip === 'Slain' && side === 'behind' ? 0 : 0.6);
    }
    // held by the feet: neither goes anywhere, whatever the rest does
    const rooted = f.play('Rooted', { fade: 0 }), stood = { LeftToes: new Vector3(), RightToes: new Vector3() }, now = new Vector3();
    for (let i = 0; i <= 34; i++) {
      rooted.time = Math.min(i / 10, CLIP_INFO.Rooted.duration - 1e-4), f.update(0);
      for (const toes of ['LeftToes', 'RightToes'] as const) if (!i) at(toes, stood[toes]); else expect(at(toes, now).distanceTo(stood[toes]), `Rooted: ${toes} at ${i / 10} s`).toBeLessThan(0.01);
    }
    for (const [name, heading] of [['KnockedBack', 180], ['PulledIn', 0]] as const) {
      const info = CLIP_INFO[name], land = info.marks!.find((m) => m.kind === 'land')!.t, way = Math.cos((heading * Math.PI) / 180) * info.speed!;
      expect([info.speed! > 0, info.heading, info.marks![0].kind, info.marks![0].t, land < info.travels!], name).toEqual([true, heading, 'struck', 0, true]);
      const thrown = f.play(name, { fade: 0 }), low = (t: number) => (thrown.time = t, f.update(0), Math.min(at('LeftToes', now).y, at('RightToes', now).y));
      expect(low(0.25), `${name}: off the ground`).toBeGreaterThan(0.1);
      expect(low(land), `${name}: on it again, the heel first`).toBeLessThan(0.075);
      // (the foot it lands on stays where it came down while the body still travels)
      const down = at('RightToes', new Vector3()).z + way * land;
      thrown.time = info.travels!, f.update(0);
      expect(Math.abs(at('RightToes', now).z + way * info.travels! - down), `${name}: the foot holds the ground`).toBeLessThan(0.03);
      thrown.time = info.duration - 1e-4, f.update(0);
      expect(at('Hips', now).y, `${name}: ends standing`).toBeGreaterThan(0.85);
    }
  });

  it('gets up from where a knockdown leaves the body', () => {
    const f = new Flexoid(PRESETS.Adventurer);
    const pose = (name: 'Knockdown' | 'Die' | 'GetUp', at: 'start' | 'end') => {
      const clip = f.getClip(name);
      return clip.tracks.map((tr) => {
        const n = tr.getValueSize();
        return Array.from(at === 'start' ? tr.values.slice(0, n) : tr.values.slice(-n));
      });
    };
    const up = pose('GetUp', 'start');
    const names = f.getClip('GetUp').tracks.map((tr) => tr.name);
    for (const from of ['Knockdown', 'Die'] as const) {
      const down = pose(from, 'end');
      names.forEach((track, i) => {
        // the cape and the arms settle their own way; the body, legs and where it lies must agree
        if (!/^(Hips|Spine|Chest|.*UpperLeg|.*LowerLeg)\./.test(track)) return;
        const same = track.endsWith('.position') ? Math.hypot(...up[i].map((v, k) => v - down[i][k])) : 1 - Math.abs(up[i].reduce((s, v, k) => s + v * down[i][k], 0));
        expect(same, `${from} → GetUp: ${track}`).toBeLessThan(track.endsWith('.position') ? 0.03 : 0.01);
      });
    }
  });

  it('leaves out keys a player can put back, without moving anything', () => {
    const f = new Flexoid(PRESETS.Adventurer);
    for (const name of ['Idle', 'Run', 'Slash', 'Swim'] as const) {
      const full = bakeClip(name, f.rig, 0);
      const lean = bakeClip(name, f.rig);
      const keys = (c: typeof full) => c.tracks.reduce((s, tr) => s + tr.times.length, 0);
      expect(keys(lean), name).toBeLessThan(keys(full) * (name === 'Idle' ? 0.7 : 1));
      lean.tracks.forEach((tr, i) => {
        const ref = full.tracks[i];
        expect(tr.name).toBe(ref.name);
        expect(tr.times[tr.times.length - 1]).toBeCloseTo(ref.times[ref.times.length - 1], 5);
        const n = tr.getValueSize();
        const a = (tr as any).createInterpolant();
        for (let k = 0; k < ref.times.length; k++) {
          const got = a.evaluate(ref.times[k]);
          if (n === 4) {
            let dot = 0;
            for (let s = 0; s < 4; s++) dot += got[s] * ref.values[k * 4 + s];
            // within a fifth of a degree of the frame it replaces, and what only swings within half a degree
            expect(1 - Math.abs(dot), `${name}: ${tr.name} at ${ref.times[k]}`).toBeLessThan(HANGS.includes(tr.name.split('.')[0]) ? 1e-5 : 2e-6);
          } else {
            for (let s = 0; s < n; s++) expect(Math.abs(got[s] - ref.values[k * n + s])).toBeLessThan(0.002);
          }
        }
      });
    }
  });

  it('sends hands where a clip reaches for them', () => {
    for (const body of [BODIES.default, BODIES.chibi]) {
      const f = new Flexoid({ body });
      const at = (bone: 'LeftHand' | 'RightHand' | 'LeftLowerLeg' | 'Head') => f.bones[bone].getWorldPosition(f.bones.Root.position.clone());
      const h = f.getBody().height;
      // clapping: the wrists meet and part
      f.play('Clap', { fade: 0 });
      let near = Infinity;
      let far = 0;
      for (let i = 0; i < 24; i++) {
        f.update(1 / 30);
        f.object.updateMatrixWorld(true);
        const d = at('LeftHand').distanceTo(at('RightHand')) / h;
        near = Math.min(near, d);
        far = Math.max(far, d);
      }
      expect(near).toBeLessThan(0.06);
      expect(far).toBeGreaterThan(0.14);
      // kneeling: a hand rests on the raised knee
      f.play('Kneel', { fade: 0 });
      f.update(0.5);
      f.object.updateMatrixWorld(true);
      expect(at('LeftHand').distanceTo(at('LeftLowerLeg')) / h).toBeLessThan(0.12);
      // saluting: the hand comes up beside the head
      f.play('Salute', { fade: 0 });
      f.update(0.9);
      f.object.updateMatrixWorld(true);
      expect(at('RightHand').distanceTo(at('Head')) / h).toBeLessThan(0.2);
      expect(at('RightHand').y).toBeGreaterThan(at('Head').y - 0.05 * h);
    }
  });

  const TOWNSFOLK: FlexoidConfig[] = [{}, { body: BODIES.chibi }, { age: 'elder', build: 'heavy' }, { frame: 'feminine', build: 'slight' }];

  it('stands a crowd about quietly: arms by the sides or hands together, and less going on than in Idle', () => {
    const CALM = ['Stand', 'StandEasy', 'HandsClasped'] as const;
    for (const name of CALM) expect(CLIP_INFO[name], name).toMatchObject({ group: 'Basics', loop: true });
    for (const config of TOWNSFOLK) {
      const f = new Flexoid(config, { faceResolution: 64 });
      const h = f.getBody().height;
      const at = (bone: (typeof BONE_NAMES)[number]) => f.bones[bone].getWorldPosition(new Vector3());
      // over one loop: how far apart the hands get, how far each wanders, whether the feet stay, and where the hips are over them
      const watch = (name: ClipName) => {
        const N = 48;
        const box = [0, 1].map(() => ({ lo: new Vector3().setScalar(Infinity), hi: new Vector3().setScalar(-Infinity) }));
        const stood: Vector3[] = [];
        const seen = { apart: 0, wander: 0, feet: 0, lean: 0, ahead: Infinity, low: Infinity, high: -Infinity };
        f.play(name, { fade: 0 });
        for (let i = 0; i < N; i++) {
          f.update(i ? CLIP_INFO[name].duration / N : 0);
          f.object.updateMatrixWorld(true);
          const hands = [at('LeftHand'), at('RightHand')];
          const feet = [at('LeftFoot'), at('RightFoot')];
          if (!i) stood.push(...feet);
          hands.forEach((p, k) => (box[k].lo.min(p), box[k].hi.max(p)));
          seen.apart = Math.max(seen.apart, hands[0].distanceTo(hands[1]) / h);
          feet.forEach((p, k) => (seen.feet = Math.max(seen.feet, p.distanceTo(stood[k]) / h)));
          seen.lean += (at('Hips').x - (feet[0].x + feet[1].x) / 2) / h / N;
          for (const p of hands) {
            seen.ahead = Math.min(seen.ahead, (p.z - at('Hips').z) / h);
            seen.low = Math.min(seen.low, (p.y - at('Hips').y) / h);
            seen.high = Math.max(seen.high, (p.y - at('Chest').y) / h);
          }
        }
        seen.wander = Math.max(...box.map((b) => b.hi.distanceTo(b.lo))) / h;
        return seen;
      };
      const idle = watch('Idle');
      const calm = Object.fromEntries(CALM.map((name) => [name, watch(name)]));
      for (const name of CALM) {
        expect(calm[name].apart, `${name}: the hands nearer the body than Idle's`).toBeLessThan(idle.apart - 0.02);
        expect(calm[name].wander, `${name}: the hands hardly move`).toBeLessThan(idle.wander * 0.8);
        expect(calm[name].feet, `${name}: the feet stay where they are`).toBeLessThan(0.002);
      }
      // Idle has its weight on the right leg, StandEasy on the left, Stand on both: a crowd need not all lean one way
      expect(idle.lean).toBeLessThan(-0.02);
      expect(calm.StandEasy.lean).toBeGreaterThan(0.02);
      expect(Math.abs(calm.Stand.lean)).toBeLessThan(0.012);
      // clasped: the wrists together all the way round, in front of the hips and below the chest
      expect(calm.HandsClasped.apart).toBeLessThan(0.1);
      expect(calm.HandsClasped.ahead).toBeGreaterThan(0.03);
      expect(calm.HandsClasped.low).toBeGreaterThan(-0.1);
      expect(calm.HandsClasped.high).toBeLessThan(-0.05);
      f.dispose();
    }
  });

  it('talks and listens for a camera on the face: the hands under the chest, clear of the lap on a seat, a listener on one leg who nods', () => {
    const QUIET = ['TalkLow', 'TalkClasped', 'Listen'] as const, N = 24;
    for (const name of QUIET) expect(CLIP_INFO[name], name).toMatchObject({ group: 'Talk', loop: true, gesture: 'both' });
    // a slight body and a heavy one, whose hands are held further out
    for (const config of [{}, { body: { waist: 1.4, belly: 0.9 } }]) {
      const f = new Flexoid(config, { faceResolution: 64 });
      const K = f.rig.K, at = (bone: string) => f.bones[bone as (typeof BONE_NAMES)[number]].getWorldPosition(new Vector3());
      const hands = () => ['Left', 'Right'].flatMap((S) => ['Hand', 'MiddleProximal', 'IndexDistal', 'MiddleDistal', 'LittleDistal', 'ThumbDistal'].map((b) => at(S + b)));
      // how near a point is to the line of a thigh, hip to knee
      const thigh = (p: Vector3) => Math.min(...['Left', 'Right'].map((S) => {
        const A = at(`${S}UpperLeg`), ab = at(`${S}LowerLeg`).sub(A);
        return p.distanceTo(A.addScaledVector(ab, Math.min(1, Math.max(0, p.clone().sub(A).dot(ab) / ab.lengthSq()))));
      }));
      const over = (name: ClipName, seated: boolean) => {
        const seen = { high: -Infinity, lap: Infinity, lean: 0, nod: [Infinity, -Infinity] };
        f.stop(), f.gesture(null, { fade: 0 });
        const action = seated ? (f.play('Sit', { fade: 0 }), f.gesture(name, { fade: 0 })!) : f.play(name, { fade: 0 });
        for (let i = 0; i < N; i++) {
          action.time = (i / N) * CLIP_INFO[name].duration;
          f.update(0);
          f.object.updateMatrixWorld(true);
          for (const p of hands()) (seen.high = Math.max(seen.high, (p.y - at('Chest').y) / K)), (seen.lap = Math.min(seen.lap, thigh(p) / K));
          seen.lean += (at('Hips').x - (at('LeftFoot').x + at('RightFoot').x) / 2) / K / N;
          const pitch = -Math.asin(new Vector3(0, 0, 1).applyQuaternion(f.bones.Head.getWorldQuaternion(new Quaternion())).y) * (180 / Math.PI);
          (seen.nod[0] = Math.min(seen.nod[0], pitch)), (seen.nod[1] = Math.max(seen.nod[1], pitch));
        }
        return seen;
      };
      // Talk's hand is up at the shoulder; these stay under the chest joint, the fingers with them
      expect(over('Talk', false).high).toBeGreaterThan(0.2);
      for (const name of QUIET) {
        expect(over(name, false).high, `${name}: no part of a hand as high as the chest`).toBeLessThan(-0.015);
        // over a seat no finger is nearer a thigh's line than fingers at rest on it are (Sit's own: 5 cm)
        expect(over(name, true).lap, `${name}: over the lap`).toBeGreaterThan(0.05);
      }
      const listen = over('Listen', false);
      expect(listen.lean, 'the weight on the left leg').toBeGreaterThan(0.05);
      expect(listen.nod[1] - listen.nod[0], 'it nods, a little').toBeGreaterThan(4);
      expect(listen.nod[1] - listen.nod[0]).toBeLessThan(14);
      f.dispose();
    }
  });

  it('mends a machine with one hand braced on it, and argues with a finger, open hands and a chop', () => {
    expect(CLIP_INFO.Repair).toMatchObject({ group: 'Work', loop: true, hands: { R: { grip: 'handle' }, L: { grip: 'fixed' } } });
    expect(CLIP_INFO.Argue).toMatchObject({ group: 'Talk', loop: true, gesture: 'both' });
    expect(CLIP_INFO.Argue.hands).toBeUndefined();
    for (const config of TOWNSFOLK) {
      const f = new Flexoid(config, { faceResolution: 64 });
      const h = f.getBody().height;
      const at = (bone: (typeof BONE_NAMES)[number]) => f.bones[bone].getWorldPosition(new Vector3());
      const put = (name: ClipName, u: number) => {
        f.play(name, { fade: 0 });
        f.update(u * CLIP_INFO[name].duration);
        f.object.updateMatrixWorld(true);
      };
      const span = (pts: Vector3[]) => pts.reduce((hi, p) => hi.max(p), new Vector3().setScalar(-Infinity)).distanceTo(pts.reduce((lo, p) => lo.min(p), new Vector3().setScalar(Infinity))) / h;
      // the wrench goes round a bolt: the hand travels, the far end of the wrench stays on the bolt, and the other hand stays on the machine
      const hand: Vector3[] = [];
      const jaw: Vector3[] = [];
      const braced: Vector3[] = [];
      for (let i = 0; i <= 20; i++) {
        put('Repair', (i / 20) * 0.55);
        const grip = f.grips.R.getWorldPosition(new Vector3());
        hand.push(grip);
        jaw.push(new Vector3(0, 0.16 * f.rig.K, 0).applyQuaternion(f.grips.R.getWorldQuaternion(new Quaternion())).add(grip));
      }
      for (let i = 0; i < 20; i++) {
        put('Repair', i / 20);
        braced.push(f.grips.L.getWorldPosition(new Vector3()));
        expect(braced[i].y, 'the work is at chest height').toBeGreaterThan(at('Chest').y - 0.06 * h);
        expect(braced[i].z - at('Chest').z, 'and at arm\'s length').toBeGreaterThan(0.15 * h);
      }
      expect(span(hand)).toBeGreaterThan(0.05);
      expect(span(jaw)).toBeLessThan(0.02);
      expect(span(braced)).toBeLessThan(0.02);
      // the jab: the right hand far out in front with one finger, the left fist on the hip
      put('Argue', 0.07);
      expect((at('RightHand').z - at('Chest').z) / h).toBeGreaterThan(0.22);
      expect(at('LeftHand').distanceTo(at('Hips')) / h).toBeLessThan(0.17);
      const bend = (finger: 'Index' | 'Middle') => 2 * Math.acos(Math.min(1, Math.abs(f.bones[`Right${finger}Proximal`].quaternion.w)));
      expect(bend('Index')).toBeLessThan(0.2);
      expect(bend('Middle')).toBeGreaterThan(1);
      // both hands thrown wide
      put('Argue', 0.55);
      expect(at('LeftHand').distanceTo(at('RightHand')) / h).toBeGreaterThan(0.4);
      // the edge of a hand on the other palm, twice, lifted between
      const over = [0.79, 0.84, 0.9].map((u) => (put('Argue', u), { apart: at('LeftHand').distanceTo(at('RightHand')) / h, up: (at('RightHand').y - at('LeftHand').y) / h }));
      for (const blow of [over[0], over[2]]) {
        expect(blow.apart).toBeLessThan(0.1);
        expect(over[1].up - blow.up).toBeGreaterThan(0.05);
      }
      f.dispose();
    }
  });

  it('cooks, cleans and writes with the hands on their things, on a small body as on a tall one', () => {
    for (const name of ['Stir', 'Slice', 'Sweep', 'Wipe', 'Write', 'TakeNotes', 'Lever', 'Prune', 'Dig'] as const) expect(CLIP_INFO[name], name).toMatchObject({ group: 'Work', loop: true });
    expect(CLIP_INFO.Stir.hands).toMatchObject({ R: { grip: 'handle' }, L: { grip: 'fixed' } });
    expect(CLIP_INFO.Sweep.hands).toMatchObject({ R: { grip: 'handle' }, L: { grip: 'support' } });
    expect(CLIP_INFO.TakeNotes).toMatchObject({ gesture: 'both', hands: { L: { grip: 'item' }, R: { grip: 'item' } } });
    // the ones done at a thing with its own size say where it is, in metres whoever does them (what is only the far end of a rope is not one)
    expect(Flexoid.animations.filter((n) => CLIP_INFO[n].world?.some((w) => !w.end))).toEqual(['Push', 'Stir', 'Slice', 'ChopLog', 'Hoe', 'Mow', 'Saw', 'Sweep', 'Forge', 'Chainsaw', 'Drill', 'Jackhammer', 'Thresh', 'Lay', 'Snip', 'Pump', 'Milk', 'HangWash', 'Cycle', 'Measure', 'Pitch', 'Wipe', 'Lever', 'PourOut', 'OfferCup', 'Prune', 'ShoulderSack', 'SetDownSack', 'SetDownPail', 'TakeUpPail', 'TugSack', 'PlantShield', 'AimBehind', 'ShootBehind', 'TakeUpShield', 'SetSnare', 'Span', 'Ramrod', 'SwapCell', 'SetBeacon', 'Auction', 'MimeWall', 'Fold', 'Shear', 'Iron', 'Spin', 'Stamp', 'PaintPicture', 'GrindQuern', 'WashClothes', 'Dust', 'Churn', 'Plough', 'Bore', 'Plane', 'File', 'Weave', 'ThrowPot', 'Pan', 'SetTrap', 'Pole', 'Steer', 'CastLots', 'Serve', 'Swing', 'Peer', 'ChalkUp', 'BearStretcher', 'PlantFlag', 'PushOff', 'Console', 'ClaspArm', 'FistBump', 'Plunge', 'ListenChest', 'PickLitter']);
    const place = (name: ClipName, i: number) => new Vector3(...CLIP_INFO[name].world![i].at);
    for (const config of [{ body: { height: 1.52 }, frame: 'feminine' }, { body: { height: 1.98 }, build: 'heavy' }] as FlexoidConfig[]) {
      const f = new Flexoid(config, { faceResolution: 64 });
      const K = f.rig.K;
      const who = `${f.getBody().height} m`;
      const put = (name: ClipName, t: number) => {
        f.play(name, { fade: 0 }).time = t;
        f.mixer.update(0);
        f.object.updateMatrixWorld(true);
      };
      const grip = (h: 'L' | 'R') => f.grips[h].getWorldPosition(new Vector3());
      const turn = (h: 'L' | 'R') => f.grips[h].getWorldQuaternion(new Quaternion());
      // a point of the thing in a hand, in the grip's own axes
      const end = (h: 'L' | 'R', x: number, y: number, z: number) => new Vector3(x, y, z).applyQuaternion(turn(h)).add(grip(h));
      // the point of a pen of 3.5 cm below the two fingertips that have it
      const pen = () => end('R', 0, -0.035, 0).add(new Vector3().fromArray(f.grips.R.userData.pinch.at as number[]).applyQuaternion(turn('R')));
      const over = (name: ClipName, from: number, to: number, fn: () => void) => {
        for (let i = 0; i <= 12; i++) (put(name, from + ((to - from) * i) / 12), fn());
      };
      // one hand stays on the pot's handle, and the bowl of a spoon of 23 cm goes round inside a pot of 26
      const round: Vector3[] = [];
      over('Stir', 0, 2.2, () => {
        expect(grip('L').distanceTo(place('Stir', 1)), `${who}: the pot's handle`).toBeLessThan(0.006);
        const bowl = end('R', 0, 0.23, 0);
        round.push(bowl);
        expect(Math.hypot(bowl.x, bowl.z - 0.42), `${who}: the spoon in the pot`).toBeLessThan(0.11);
        expect(Math.abs(bowl.y - 0.85), `${who}: and under its rim`).toBeLessThan(0.03);
      });
      expect(Math.max(...round.map((b) => b.x)) - Math.min(...round.map((b) => b.x)), `${who}: round the pot`).toBeGreaterThan(0.1);
      // the knife comes down onto the board at each cut and is clear of it between; the other hand has what is cut
      const edge = (t: number) => (put('Slice', t), end('R', 0, 0.08, 0.032).y);
      const cuts = CLIP_INFO.Slice.marks!.map((m) => m.t);
      expect(cuts.length).toBe(5);
      for (const [i, t] of cuts.entries()) {
        expect(Math.abs(edge(t) - 0.925), `${who}: cut ${i}`).toBeLessThan(0.012);
        if (i) expect(edge((t + cuts[i - 1]) / 2), `${who}: lifted before cut ${i}`).toBeGreaterThan(0.95);
        expect(Math.abs(grip('L').y - 0.98), `${who}: the hand on what is cut`).toBeLessThan(0.006);
      }
      // the cloth goes over the table and stays on it; the other hand leans on the table
      const cloth: Vector3[] = [];
      over('Wipe', 0, 3.3, () => {
        cloth.push(grip('R'));
        expect(Math.abs(grip('R').y - 0.925), `${who}: the cloth on the table`).toBeLessThan(0.012);
        expect(grip('L').distanceTo(place('Wipe', 1).setY(0.93)), `${who}: the hand leaned on`).toBeLessThan(0.008);
      });
      expect(Math.max(...cloth.map((c) => c.x)) - Math.min(...cloth.map((c) => c.x)), `${who}: over the table`).toBeGreaterThan(0.2);
      // the broom's head is 1.17 m down the stick from the upper fist: on the floor from where a stroke begins to where it ends, and the lower fist on the stick
      const head = () => end('R', 0, -1.17, 0);
      const flat = (a: Vector3, b: Vector3) => Math.hypot(a.x - b.x, a.z - b.z);
      put('Sweep', 0);
      expect(flat(head(), place('Sweep', 0)), `${who}: a stroke begins`).toBeLessThan(0.03);
      put('Sweep', 0.62);
      expect(flat(head(), place('Sweep', 1)), `${who}: and ends`).toBeLessThan(0.03);
      over('Sweep', 0.2, 0.6, () => expect(Math.abs(head().y - 0.03), `${who}: the bristles on the floor`).toBeLessThan(0.006));
      over('Sweep', 0, 2.5, () => {
        const d = end('R', 0, -1, 0).sub(grip('R'));
        const l = grip('L').sub(grip('R'));
        expect(l.addScaledVector(d, -l.dot(d)).length(), `${who}: the lower fist on the stick`).toBeLessThan(0.004);
      });
      // at a desk as big as its seat: a hand on the paper, the pen's point on it along a line and lifted to come back
      const c = f.contacts('Write')!;
      expect(Object.keys(c).sort()).toEqual(['back', 'depth', 'desk', 'feet', 'hands', 'seat']);
      expect(c.desk![1]).toBeCloseTo(0.74 * K, 3);
      expect(c.hands.L[1] - c.desk![1], `${who}: the hand on the desk`).toBeCloseTo(0.025 * K, 3);
      for (const t of [0.3, 0.9, 1.4, 2.4, 3.1]) {
        put('Write', t);
        const tip = pen();
        expect(tip.y - c.desk![1], `${who}: the pen on the paper at ${t}`).toBeGreaterThan(0);
        expect(tip.y - c.desk![1], `${who}: the pen on the paper at ${t}`).toBeLessThan(0.008);
        expect(Math.abs(tip.x - c.desk![0]), `${who}: on the sheet`).toBeLessThan(0.105 * K);
        expect(Math.abs(tip.z - c.desk![2]), `${who}: on the sheet`).toBeLessThan(0.145 * K);
      }
      put('Write', 1.72);
      expect(pen().y - c.desk![1], `${who}: lifted to come back`).toBeGreaterThan(0.012);
      // the way a palm faces, in the axes of a grip point: what lies on an open hand has that hand flat under it
      const bone = (n: string) => f.getBone(n as never).getWorldPosition(new Vector3());
      const palm = (h: 'L' | 'R', inGrip: 'L' | 'R' = h) => {
        const S = h === 'L' ? 'Left' : 'Right', at = bone(S + 'Hand');
        return bone(S + 'IndexProximal').sub(at).cross(bone(S + 'LittleProximal').sub(at)).normalize().multiplyScalar(h === 'L' ? -1 : 1).applyQuaternion(turn(inGrip).invert());
      };
      // standing: the board lies on the flat of the left hand, its paper's face 1 cm under the grip point, and the pen's point is on that face while it writes
      const FACE = -0.0096;
      for (const t of [2.3, 2.9, 3.5, 3.8]) {
        put('TakeNotes', t);
        const on = pen().sub(grip('L')).applyQuaternion(turn('L').invert());
        expect(Math.abs(on.z - FACE), `${who}: the pen on the board at ${t}`).toBeLessThan(0.006);
        expect(Math.abs(on.x - 0.05), `${who}: on its sheet`).toBeLessThan(0.095);
        expect(Math.abs(on.y - 0.01), `${who}: on its sheet`).toBeLessThan(0.13);
        expect(palm('L').z, `${who}: the palm under the board at ${t}`).toBeGreaterThan(Math.cos(10 * DEG));
        // the hand that writes lies on the paper by its edge: no finger of it goes through the board
        for (const finger of ['Ring', 'Little']) for (const joint of ['Intermediate', 'Distal']) {
          expect(bone(`Right${finger}${joint}`).sub(grip('L')).applyQuaternion(turn('L').invert()).z - FACE, `${who}: the ${finger} finger on the paper at ${t}`).toBeGreaterThan(0.003);
        }
      }
      put('TakeNotes', 0.8);
      expect(pen().sub(grip('L')).applyQuaternion(turn('L').invert()).z - FACE, `${who}: the pen off the board for a look up`).toBeGreaterThan(0.013);
      // a book lies open on the left palm with the right under its other half, the pages to the reader's eyes; the right hand comes over to turn one
      for (const t of [0.5, 2, 3]) {
        put('Read', t);
        expect(palm('L').z, `${who}: the left palm under the book at ${t}`).toBeGreaterThan(Math.cos(10 * DEG));
        expect(palm('R', 'L').z, `${who}: the right palm under it at ${t}`).toBeGreaterThan(Math.cos(12 * DEG));
        const right = grip('R').sub(grip('L')).applyQuaternion(turn('L').invert());
        expect(right.x, `${who}: under its right half`).toBeGreaterThan(0.07);
        expect(Math.abs(right.z - 0.014), `${who}: against its back`).toBeLessThan(0.012);
        const eyes = bone('Head').add(new Vector3(0, 0.08 * K, 0.08 * K)).sub(grip('L')).normalize().applyQuaternion(turn('L').invert());
        expect(eyes.z, `${who}: the pages to the eyes`).toBeGreaterThan(0.75);
      }
      put('Read', 4.0);
      expect(grip('R').sub(grip('L')).applyQuaternion(turn('L').invert()).z, `${who}: the hand over the page it turns`).toBeGreaterThan(0.04);
      // a spade of a metre by its crossbar: the other fist stays on the shaft, which goes out along the knuckles, and the blade is in the ground when it is driven
      const off = (axis: Vector3) => {
        const d = axis.applyQuaternion(turn('R')), l = grip('L').sub(grip('R'));
        return l.addScaledVector(d, -l.dot(d)).length();
      };
      over('Dig', 0, 2, () => expect(off(new Vector3(0, 0, 1)), `${who}: the lower fist on the spade`).toBeLessThan(0.035));
      put('Dig', 0.57);
      expect(end('R', 0, 0, 1).y, `${who}: the blade in the ground`).toBeLessThan(-0.1);
      put('Dig', 1.4);
      expect(end('R', 0, 0, 1).y, `${who}: and lifted to throw`).toBeGreaterThan(0.6);
      // a pry bar under the hand: the other hand on it too, and its claw, 72 cm out and to the back of the hand, stays where the clip says the edge is
      over('Lever', 0, 3.6, () => {
        expect(off(new Vector3(0, 1, 0)), `${who}: the other hand on the bar`).toBeLessThan(0.015);
        expect(end('R', -0.098, 0.724, 0).distanceTo(place('Lever', 0)), `${who}: the claw under the edge`).toBeLessThan(0.012);
      });
      const fist = (t: number) => (put('Lever', t), grip('R').y);
      expect(fist(CLIP_INFO.Lever.marks![1].t), `${who}: the bar borne down`).toBeLessThan(fist(0) - 0.15);
      // a kettle hung from the fist, its spout 16.5 cm out and 11 down: over the mouth of the cup in the other hand while it pours
      over('Pour', 1.5, 2.9, () => {
        const spout = end('R', 0, 0.165, 0.11), mouth = end('L', 0, 0.057, 0);
        expect(Math.hypot(spout.x - mouth.x, spout.z - mouth.z), `${who}: the spout over the cup`).toBeLessThan(0.035);
        expect(spout.y - mouth.y, `${who}: and above its rim`).toBeGreaterThan(0.02);
        expect(spout.y - mouth.y, `${who}: not far above`).toBeLessThan(0.1);
      });
      // shears across each shoot as they close on it: their crossing, 8 cm out of the fist, on the place the clip names, the blades' plane square
      // to the way the shoot lies; the other hand has the shoot by its end, on its line and nearer than the cut
      const lies = new Vector3(0, -0.25, 0.97).normalize();
      CLIP_INFO.Prune.marks!.filter((m) => m.kind === 'strike').forEach((m, i) => {
        over('Prune', m.t - 0.12, m.t + 0.06, () => {
          expect(end('R', -0.002, 0.08, 0).distanceTo(place('Prune', i)), `${who}: the blades on shoot ${i}`).toBeLessThan(0.008);
          expect(Math.abs(new Vector3(0, 0, 1).applyQuaternion(turn('R')).dot(lies)), `${who}: and across it`).toBeGreaterThan(Math.cos(5 * DEG));
          const l = grip('L').sub(place('Prune', i)), along = l.dot(lies);
          expect(l.addScaledVector(lies, -along).length(), `${who}: the other hand on shoot ${i}`).toBeLessThan(0.008);
          expect(along, `${who}: by its end`).toBeLessThan(-0.05);
        });
      });
      const left = (t: number) => (put('Prune', t), grip('L'));
      expect(left(CLIP_INFO.Prune.marks!.find((m) => m.kind === 'release')!.t).distanceTo(place('Prune', 0)), `${who}: the cutting taken away to be dropped`).toBeGreaterThan(0.2);
      // and for the other hand, the pot's handle is on the other side
      if (K > 1) expect((f.getClip('Stir', true).userData.world as { at: number[] }[])[1].at).toEqual([-0.18, 0.945, 0.42]);
      f.dispose();
    }
  });

  it('plays and keeps feet on the floor', () => {
    const f = new Flexoid(PRESETS.Adventurer);
    f.play('Walk', { fade: 0 });
    for (let i = 0; i < 40; i++) {
      f.update(1 / 30);
      f.object.updateMatrixWorld(true);
      for (const side of ['Left', 'Right'] as const) {
        const y = f.bones[`${side}Foot`].getWorldPosition(f.bones.Root.position.clone()).y;
        expect(y).toBeGreaterThan(0.03);
        expect(y).toBeLessThan(0.45);
      }
    }
  });
});

describe('things in hands', () => {
  /** A grip point's place and axes in the character's space, at a moment of a clip. */
  const gripAt = (f: Flexoid, hand: 'L' | 'R', clip?: ClipName, t = 0) => {
    if (clip) {
      f.play(clip, { fade: 0 });
      f.mixer.setTime(t);
    } else f.stop();
    f.object.updateMatrixWorld(true);
    const m = f.grips[hand].matrixWorld;
    const axis = (i: number) => new Vector3().setFromMatrixColumn(m, i).normalize();
    return { at: new Vector3().setFromMatrixPosition(m), x: axis(0), y: axis(1), z: axis(2) };
  };

  it('has a grip point in each fist, a thing facing the same way in either', () => {
    for (const [name, body] of Object.entries(BODIES)) {
      const f = new Flexoid({ body });
      const L = gripAt(f, 'L');
      const R = gripAt(f, 'R');
      for (const hand of ['L', 'R'] as const) {
        const grip = f.grips[hand];
        expect(grip.name).toBe(GRIP_NAMES[hand]);
        expect(grip.parent, name).toBe(f.bones[hand === 'L' ? 'LeftHand' : 'RightHand']);
        // inside the hand: nearer the wrist than the fingertips are
        expect(grip.position.length(), name).toBeLessThan(f.rig.dims.handLen * f.rig.K);
        expect(grip.position.y, `${name}: on the palm side`).toBeLessThan(0);
        expect(Object.keys(grip.userData.closed), name).toEqual(fingerBones(hand));
      }
      // in the T-pose the handle runs out past the thumb, which is forward, and the thing faces along the fingers
      for (const g of [L, R]) expect(g.y.z, name).toBeGreaterThan(0.9);
      expect(L.z.x, name).toBeGreaterThan(0.9);
      expect(R.z.x, name).toBeLessThan(-0.9);
      // one is the mirror image of the other
      expect(R.at.x, name).toBeCloseTo(-L.at.x, 5);
      expect(R.at.y, name).toBeCloseTo(L.at.y, 5);
      expect(R.y.x, name).toBeCloseTo(-L.y.x, 5);
      expect(R.y.z, name).toBeCloseTo(L.y.z, 5);
      f.dispose();
    }
    // forearms level and thumbs on top, both hands hold a thing the way the character itself stands: up, ahead, left
    const f = new Flexoid();
    for (const hand of ['L', 'R'] as const) {
      const g = gripAt(f, hand, 'AimPistol', 0.5);
      if (hand === 'R') {
        expect(g.y.y).toBeGreaterThan(0.99);
        expect(g.z.z).toBeGreaterThan(0.99);
        expect(g.x.x).toBeGreaterThan(0.99);
      }
    }
  });

  it('holds a thing with the fingers closed round it whatever plays, and lets it go', () => {
    const f = new Flexoid(PRESETS.Smith);
    const plain = new Flexoid(PRESETS.Smith);
    const hammer = new Group();
    const fingers = (g: Flexoid, hand: 'L' | 'R') => fingerBones(hand).map((b) => g.bones[b].quaternion.toArray().map((v) => +v.toFixed(4)));
    f.play('Walk', { fade: 0 });
    plain.play('Walk', { fade: 0 });
    f.update(0.2);
    plain.update(0.2);
    expect(fingers(f, 'R')).toEqual(fingers(plain, 'R'));
    expect(f.hold(hammer, 'R')).toBe(f);
    expect(hammer.parent).toBe(f.grips.R);
    expect(f.holding('R')).toBe(hammer);
    expect(f.holding('L')).toBe(null);
    const closed = fingerBones('R').map((b) => (f.grips.R.userData.closed[b] as number[]).map((v) => +v.toFixed(4)));
    for (let i = 0; i < 12; i++) {
      f.update(1 / 30);
      plain.update(1 / 30);
      expect(fingers(f, 'R'), 'the hand that holds stays closed').toEqual(closed);
      expect(fingers(f, 'L'), 'the other hand is left to the clip').toEqual(fingers(plain, 'L'));
    }
    expect(fingers(f, 'R')).not.toEqual(fingers(plain, 'R'));
    // other proportions: it is still held, in a hand of another size
    const reach = f.grips.R.position.length();
    f.setBody({ hands: 1.3 });
    plain.setBody({ hands: 1.3 });
    expect(hammer.parent).toBe(f.grips.R);
    expect(f.grips.R.position.length()).toBeGreaterThan(reach * 1.2);
    // moved to the other hand, then put down: the fingers go back to what the clip does
    f.hold(hammer, 'L');
    expect(f.holding('R')).toBe(null);
    expect(hammer.parent).toBe(f.grips.L);
    expect(f.release('L')).toBe(hammer);
    expect(hammer.parent).toBe(null);
    expect(f.release('L')).toBe(null);
    f.update(1 / 30);
    plain.update(1 / 30);
    for (const hand of ['L', 'R'] as const) expect(fingers(f, hand), hand).toEqual(fingers(plain, hand));
    // an open hand on request: a thing lying on the palm
    f.hold(hammer, 'R', { fingers: false });
    f.update(1 / 30);
    plain.update(1 / 30);
    expect(fingers(f, 'R')).toEqual(fingers(plain, 'R'));
  });

  it('closes the fist as far as the thing in it is thick, and has a thick thing against the palm', () => {
    const f = new Flexoid({}, { faceResolution: 64 });
    const fist = (id: PropId) => FLEXOID.fistOn(f.rig, 'R', f.prop(id).userData.girth);
    // a prop says what the fist is on: measured where the hand takes it, or as it says (a pistol's grip, not its guard)
    expect(f.prop('broom').userData.girth.map((v: number) => +v.toFixed(3))).toEqual([-0.013, 0.013, -0.013, 0.013]);
    const guard = f.prop('pistol').userData.girth as number[];
    expect(guard[3] - guard[2]).toBeCloseTo(0.042, 3);
    expect(f.prop('pen').userData.girth).toBeUndefined();
    // the thinner the thing the further the fingers close, and none of them is left open on a handle
    const curls = (['scalpel', 'broom', 'bottle', 'medbottle', 'cup'] as PropId[]).map((id) => fist(id).curl);
    for (let i = 1; i < curls.length; i++) expect(curls[i], `${i}`).toBeLessThan(curls[i - 1]);
    expect(curls[0]).toBeGreaterThan(0.85);
    expect(curls[4]).toBeGreaterThan(0.35);
    expect(curls[4]).toBeLessThan(0.55);
    // a handle is at the grip point, where the clips have it; a cup is off it, against the palm, the same way in either hand
    f.hold(f.prop('broom'), 'R');
    expect(f.holding('R')!.position.length()).toBe(0);
    const cup = f.prop('cup');
    f.hold(cup, 'R');
    expect(cup.position.x).toBeGreaterThan(0.012);
    expect(cup.position.x).toBeLessThan(0.025);
    f.hold(cup, 'L');
    expect(cup.position.x).toBeLessThan(-0.012);
    // a thing of the game's own is measured when it is taken, and may be told
    const stick = new Mesh(new CylinderGeometry(0.008, 0.008, 0.3));
    f.hold(stick, 'R');
    expect(stick.userData.girth[1] - stick.userData.girth[0]).toBeCloseTo(0.016, 2);
    const thin = fingerBones('R').map((b) => f.getBone(b).quaternion.clone());
    f.hold(stick, 'R', { thick: 0.06 });
    expect(fingerBones('R').some((b, i) => f.getBone(b).quaternion.angleTo(thin[i]) > 0.3)).toBe(true);
  });

  it('keeps the files that register things by being imported, whatever a bundler makes of them', () => {
    // (twenty-eight things were gone from every built page while `src/props` was not on this list, and in no test)
    const { sideEffects } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { sideEffects: string[] };
    for (const dir of ['parts', 'props']) expect(sideEffects, dir).toContain(`./src/${dir}/*.ts`);
  });

  it('makes the things the work clips were drawn with, for the hand that has them', () => {
    // every prop of the library builds: a group named for it, one mesh a colour channel, of a size a hand has (a rod, a pike), and says what it is for
    for (const def of listProps()) {
      expect(PROP_KINDS, def.id).toContain(def.kind);
      const g = makeProp(def.id);
      expect(g.name).toBe(def.id);
      expect(g.userData.prop).toBe(def.id);
      expect(!!g.userData.pinch, def.id).toBe(!!def.pinch);
      // (a part that moves has meshes of its own in its node, in the thing's channels, and so has a cord)
      const meshes: Mesh[] = [];
      g.traverse((o) => (o as Mesh).isMesh && meshes.push(o as Mesh));
      expect([...new Set(meshes.map((c) => c.userData.channel))].sort(), def.id).toEqual(Object.keys(def.channels).sort());
      if (!def.moves && !def.cords) expect(g.children.map((c) => c.name).sort(), def.id).toEqual(Object.keys(def.channels).map((ch) => `${def.id}_${ch}`).sort());
      for (const mesh of meshes) {
        const p = mesh.geometry.getAttribute('position');
        expect(p.count, mesh.name).toBeGreaterThan(3);
        for (let i = 0; i < p.count; i++) expect(Math.hypot(p.getX(i), p.getY(i), p.getZ(i)), mesh.name).toBeLessThan(3.1);
        expect(mesh.geometry.getAttribute('skinIndex'), mesh.name).toBeUndefined();
      }
    }
    // the first thirty-one stay first and in their order: a pack of props made earlier names them by it
    expect(describeProps().map((p) => p.id).slice(0, 31)).toEqual(['broom', 'spoon', 'knife', 'cloth', 'pen', 'board', 'book', 'sheet', 'key', 'keys', 'wrench', 'cup', 'slate', 'hammer', 'mallet', 'spade', 'prybar', 'kettle', 'shears', 'bucket', 'basket', 'lantern', 'sack', 'grainsack', 'datapad', 'pot', 'telescope', 'gauge', 'bottle', 'scanner', 'trivet']);
    const arms = listProps({ kind: 'weapon', age: 'historic' }).map((p) => p.id);
    expect(arms).toContain('sword');
    expect(arms).not.toContain('pistol');
    expect(arms).not.toContain('broom');
    expect(describeProps().find((p) => p.id === 'pistol')).toMatchObject({ kind: 'weapon', ages: ['modern', 'scifi', 'wasteland'], eras: ['modern', 'scifi', 'wasteland'] });
    // the list of ids is every prop there is, the last one registered too
    expect(PROP_IDS).toEqual(describeProps().map((p) => p.id));
    // (a cup is in the fist, which opens as wide as it is; a spyglass is left to the clip that puts it to the eye)
    expect(describeProps().find((p) => p.id === 'cup')).toMatchObject({ grip: 'handle', fingers: true, channels: { main: { kind: 'metal' } } });
    expect(describeProps().find((p) => p.id === 'telescope')).toMatchObject({ grip: 'handle', fingers: false });
    // what has a bail says that it hangs
    expect(describeProps().filter((p) => p.hangs).map((p) => p.id)).toEqual(['bucket', 'basket', 'lantern', 'oillamp', 'milkpail', 'seedbag', 'paintcan', 'minelamp', 'suitcase', 'briefcase', 'shoppingbag', 'tote', 'toolbox', 'jerrycan', 'extinguisher', 'handbag', 'oxybottle', 'hurricane', 'amphora', 'firstaid', 'prayerbeads', 'ropecoil', 'cablecoil', 'lasso', 'grapplinghook', 'climbingrope', 'castnet', 'lunchbox', 'clothesiron', 'spindle', 'feedbucket', 'eggbasket', 'creel', 'fishstring', 'gamebird', 'rabbit', 'plumbline', 'pulleyblock', 'saddlebag', 'fightnet', 'censer', 'samplebag', 'astrolabe', 'biocanister', 'cashbox', 'fuelrod', 'tetherreel', 'containmentjar', 'chamberpot', 'quipu', 'crabpot', 'anchor', 'shopsign', 'hoop', 'surfboard', 'puppet']);
    // in a colour of the caller's, and the other way round for the other hand
    const colour = (g: Group, name: string) => ((g.getObjectByName(name) as Mesh).material as MeshStandardMaterial).color.getHex();
    expect(colour(makeProp('pen', { colors: { main: '#aa2222' } }), 'pen_main')).not.toBe(colour(makeProp('pen'), 'pen_main'));
    const middle = (g: Group) => new Box3().setFromObject(g).getCenter(new Vector3());
    expect(middle(makeProp('board')).x).toBeCloseTo(0.05, 3);
    expect(middle(makeProp('board', { mirror: true })).x).toBeCloseTo(-0.05, 3);
    // the clips that were drawn with one say so, for a hand that has it in the way the prop is made to be had
    const named = Flexoid.animations.flatMap((name) => (['L', 'R'] as const).filter((h) => CLIP_INFO[name].hands?.[h]?.prop).map((h) => [name, h, CLIP_INFO[name].hands![h]!.prop!] as const));
    expect(named).toEqual(expect.arrayContaining([['Sweep', 'R', 'broom'], ['Stir', 'R', 'spoon'], ['Slice', 'R', 'knife'], ['Wipe', 'R', 'cloth'], ['Write', 'R', 'pen'], ['TakeNotes', 'L', 'board'], ['TakeNotes', 'R', 'pen'], ['Repair', 'R', 'wrench'], ['Drink', 'R', 'cup'], ['Read', 'L', 'book'], ['Dig', 'R', 'spade'], ['Hammer', 'R', 'hammer'], ['Lever', 'R', 'prybar'], ['Pour', 'R', 'kettle'], ['Pour', 'L', 'cup'], ['Prune', 'R', 'shears'], ['CarryHung', 'R', 'bucket'], ['CarryShoulder', 'R', 'sack'], ['ShoulderSack', 'R', 'sack'], ['SetDownSack', 'R', 'sack'], ['CarryArms', 'R', 'grainsack'], ['TugSack', 'R', 'grainsack']]));
    expect(named).toContainEqual(['Spyglass', 'R', 'telescope']);
    expect(named).toContainEqual(['ReadGauge', 'R', 'gauge']);
    expect(named).toContainEqual(['Swig', 'R', 'bottle']);
    expect(named).toContainEqual(['PourOut', 'R', 'kettle']);
    expect(named).toContainEqual(['OfferCup', 'R', 'cup']);
    expect(named).toContainEqual(['SetDownPail', 'R', 'bucket']);
    expect(named).toContainEqual(['TakeUpPail', 'R', 'bucket']);
    expect(named.length).toBeGreaterThanOrEqual(44);
    // (a thing that stays where it is, with the hand only on it, is one the clip's world names: the pot of `Stir`;
    // one that is in no hand but borne on the body, the arms round it, is one the clip says is borne: the sack of `CarryArms`)
    for (const [name, h, id] of named) {
      const grip = CLIP_INFO[name].hands![h]!.grip;
      if (grip === 'fixed') expect(CLIP_INFO[name].world!.some((w) => w.prop === id), `${name}: ${id}`).toBe(true);
      else if (CLIP_INFO[name].borne?.prop === id) expect(grip, `${name}: ${id}`).toBe('support');
      else expect(getProp(id)!.grip, `${name}: ${id}`).toBe(grip);
    }
    expect(clipsOf('pen').map((c) => c.clip).sort()).toEqual(['Measure', 'TakeNotes', 'Write']);
    expect(clipsOf('key').map((c) => c.clip)).toEqual(['Give', 'Take']);
    expect(clipsOf('trivet')).toEqual([]);
    // a clip drawn with one thing can be played with another that is had the same way: the caller says which it prefers
    expect(clipsOf('slate').map((c) => [c.clip, c.hand])).toEqual([['TakeNotes', 'L']]);
    expect(clipsOf('datapad').map((c) => [c.clip, c.hand])).toEqual([['Read', 'L'], ['TakeNotes', 'L']]);
    // a datapad's screen is a mesh of its own, where the board has its paper: the pen that writes on the one writes on the other
    const screen = new Box3().setFromObject(makeProp('datapad').getObjectByName('datapad_glow')!);
    expect(Math.abs(screen.max.z + 0.0096), 'the face the pen is on').toBeLessThan(0.001);
    expect([screen.min.x, screen.max.x, screen.min.y, screen.max.y].map((v) => Math.round(v * 1000))).toEqual([12, 100, -40, 76]);
    expect(makeProp('datapad', { condition: 'torn' }).children.map((m) => m.name)).toEqual(makeProp('datapad').children.map((m) => m.name));
    expect(clipsOf('prybar').map((c) => c.clip).sort()).toEqual(['Attack', 'BladeParry', 'CarryBlade', 'CutAcross', 'CutBack', 'CutDown', 'CutQuick', 'Lever', 'Riposte', 'StabQuick']);
    expect(clipsOf('kettle').map((c) => c.clip).sort()).toEqual(['CarryHung', 'Pour', 'PourOut']);
    expect(clipsOf('lantern').map((c) => [c.clip, c.hand])).toEqual([['RaiseLantern', 'R'], ['CarryHung', 'R']]);
    // made for a body: its hands' size, its outfit's wear, and for the hands that play the clip
    const small = new Flexoid({ body: { height: 1.52, hands: 0.9 }, condition: 'ragged' }, { faceResolution: 64 });
    const usual = new Flexoid({}, { faceResolution: 64 });
    const thick = (g: Group) => new Box3().setFromObject(g.getObjectByName('broom_handle')!).getSize(new Vector3()).x;
    expect(thick(small.prop('broom'))).toBeLessThan(thick(usual.prop('broom')) * 0.9);
    expect(new Box3().setFromObject(small.prop('broom')).getSize(new Vector3()).y, 'a broom as long for anyone').toBeCloseTo(new Box3().setFromObject(usual.prop('broom')).getSize(new Vector3()).y, 2);
    expect(usual.propsFor('Walk')).toEqual([]);
    expect(usual.propsFor('Give')).toEqual([]);
    expect(usual.propsFor('Sweep').map((p) => [p.id, p.hand, p.hold.fingers])).toEqual([['broom', 'R', true]]);
    // the pot of `Stir` is the world's: it comes with where it stands, the rim's middle and the stove top where the clip says they are
    {
      const scene = new Group().add(usual.object), stir = usual.propsFor('Stir'), pot = stir[0];
      expect(stir.map((p) => [p.id, p.hand, !!p.stands])).toEqual([['pot', 'L', true], ['spoon', 'R', false]]);
      expect(clipsOf('pot').map((c) => [c.clip, c.hand])).toEqual([['Stir', 'L']]);
      expect(pot.stands!.position).toEqual(CLIP_INFO.Stir.world![1].at);
      const [rim, , top] = CLIP_INFO.Stir.world!.map((w) => new Vector3(...w.at));
      const boxOf = (p: ClipProp, mesh: string) => (scene.updateMatrixWorld(true), new Box3().setFromObject(p.object.getObjectByName(mesh)!));
      // (what is in it lies round the pot's own middle; the handle is out to the side of the hand that has it)
      const check = (p: ClipProp, side: number, why: string) => {
        const box = boxOf(p, 'pot_main'), middle = boxOf(p, 'pot_fill').getCenter(new Vector3());
        expect(box.min.y, why).toBeCloseTo(top.y, 2);
        expect(Math.abs(box.max.y - rim.y), why).toBeLessThan(0.006);
        expect(Math.hypot(middle.x - side * rim.x, middle.z - rim.z), why).toBeLessThan(0.004);
        expect(side > 0 ? box.max.x : -box.min.x, why).toBeGreaterThan(0.22);
      };
      usual.standProp(pot);
      expect(pot.object.parent).toBe(scene);
      check(pot, 1, 'stood beside the figure');
      // in the hand that is on its handle it stands in the same place, level, all the way round the clip
      usual.play('Stir', { fade: 0 });
      for (const p of stir) usual.hold(p.object, p.hand, p.hold);
      expect(pot.object.parent).toBe(usual.grips.L);
      for (let i = 0; i < 12; i++) {
        usual.update(1 / 3);
        check(pot, 1, `in the hand, ${i}`);
      }
      // let go, it stays where it stood; and it stands with the figure wherever that is
      for (const p of stir) usual.release(p.hand);
      expect(pot.object.parent).toBe(scene);
      check(pot, 1, 'let go');
      usual.object.position.set(3, 0, -2);
      usual.standProp(pot);
      expect(boxOf(pot, 'pot_fill').getCenter(new Vector3()).x).toBeCloseTo(3, 2);
      usual.object.position.set(0, 0, 0);
      // the other way round for a left-hander, pot and place
      usual.setLeftHanded(true);
      const left = usual.propsFor('Stir')[0];
      expect([left.hand, !!left.object.userData.mirrored, left.stands!.position[0]]).toEqual(['R', true, -CLIP_INFO.Stir.world![1].at[0]]);
      usual.standProp(left);
      check(left, -1, 'for a left-hander');
      usual.setLeftHanded(false);
      scene.remove(usual.object);
      for (const p of [pot, left]) p.object.removeFromParent();
    }
    // told a hearth, the clip is done there: the places it says, the pot it stands and the fist with the spoon are all that much lower
    {
      const fist = () => (usual.play('Stir', { fade: 0 }), usual.update(1), usual.object.updateMatrixWorld(true), usual.grips.R.getWorldPosition(new Vector3()).y);
      const drawn = usual.getClip('Stir'), high = fist(), was = CLIP_INFO.Stir.world!;
      usual.workAt('Stir', { height: 0.4 });
      const low = usual.getClip('Stir'), world = low.userData.world as { at: number[] }[];
      expect(low).not.toBe(drawn);
      expect([usual.workOf('Stir'), low.userData.work]).toEqual([{ height: 0.4 }, { height: 0.4 }]);
      expect(world.map((w, i) => +(w.at[1] - was[i].at[1]).toFixed(3))).toEqual([-0.4, -0.4, -0.4]);
      expect(placesOf('Stir', { height: 0.4 })).toEqual(world);
      expect(usual.propsFor('Stir')[0].stands!.position[1]).toBeCloseTo(was[1].at[1] - 0.4, 3);
      expect(high - fist(), 'the fist with the spoon').toBeGreaterThan(0.33);
      expect(high - fist()).toBeLessThan(0.47);
      // a pot of the game's own: wider and deeper, and no handle to hold
      usual.workAt('Stir', { height: 0.66, across: 0.34, deep: 0.2, handle: false });
      const own = usual.getClip('Stir').userData.world as { at: number[]; prop?: string }[];
      expect(own[0].at[1]).toBeCloseTo(0.86, 3);
      expect(own.some((w) => w.prop === 'pot'), 'nothing of the library to stand').toBe(false);
      expect(usual.propsFor('Stir').map((p) => p.id)).toEqual(['spoon']);
      // a pot further ahead, as far as an arm has it; and over an open fire: a trivet under it, the middle of the fire named, the toes out of it
      expect([placesOf('Stir', { ahead: 0.5 })![0].at[2], placesOf('Stir', { ahead: 2 })![0].at[2], placesOf('Stir', { ahead: 0 })![0].at[2], placesOf('Stir')![0].at[2]]).toEqual([0.5, 0.6, 0.34, 0.42]);
      expect(placesOf('Stir', { ahead: 0.5 })!.map((w) => w.prop)).toEqual([undefined, 'pot', undefined]);
      for (const [fire, height, who] of [[1.15, 0.4, usual], [0.5, 0.4, usual], [1.4, 0.8, usual], [1.15, 0.4, small], [1.15, 0.8, new Flexoid({ body: { height: 1.98 } }, { faceResolution: 64 })]] as [number, number, Flexoid][]) {
        const scene = new Group().add(who.object), what = `a fire of ${fire} m under a pot at ${height}, ${who.getBody().height} m`;
        who.workAt('Stir', { height, fire });
        const places = placesOf('Stir', { height, fire })!, [rim, , stand, pit] = places, z = rim.at[2];
        // the middle of the fire is half its width and the feet's room ahead, and the pot in it where an arm has it there
        expect([pit.at[0], pit.at[1], pit.at[2]], what).toEqual([0, 0, +(fire / 2 + 0.34).toFixed(3)]);
        expect(z, what).toBe(Math.min(0.6, pit.at[2]));
        expect([stand.prop, stand.made, stand.at], what).toEqual(['trivet', { tall: height, across: 0.26 }, [0, height, z]]);
        const things = who.propsFor('Stir'), trivet = things[2];
        expect(things.map((p) => [p.id, !!p.stands, !!p.world]), what).toEqual([['pot', true, false], ['spoon', false, false], ['trivet', true, true]]);
        expect(trivet.stands!.position).toEqual([0, height, z]);
        // it stands from the floor to the floor of the pot, under the pot's middle, and stays the world's
        who.play('Stir', { fade: 0 });
        for (const p of things) who.propAt(p);
        who.update(0.6);
        scene.updateMatrixWorld(true);
        expect([trivet.object.parent === scene, things[0].object.parent === scene, things[1].object.parent === who.grips.R], what).toEqual([true, true, true]);
        const iron = new Box3().setFromObject(trivet.object), pot = new Box3().setFromObject(things[0].object.getObjectByName('pot_main')!);
        expect(Math.abs(iron.min.y), what).toBeLessThan(0.006);
        expect(Math.abs(iron.max.y - height), what).toBeLessThan(0.006);
        expect(Math.abs(pot.min.y - height), `${what}: the pot on it`).toBeLessThan(0.006);
        expect(trivet.object.getWorldPosition(new Vector3()).distanceTo(new Vector3(0, height, z)), what).toBeLessThan(1e-6);
        // the spoon is in the pot and the hand on its handle, and no toe is over the edge of the fire
        const bowl = things[1].object.localToWorld(new Vector3(0, 0.23, 0));
        expect(Math.hypot(bowl.x, bowl.z - z), `${what}: the spoon's bowl from the middle of the pot`).toBeLessThan(0.11);
        expect(who.grips.L.getWorldPosition(new Vector3()).distanceTo(new Vector3(...places[1].at)), `${what}: the hand on the handle`).toBeLessThan(0.012);
        const skin = who.object.getObjectByName('body_skin') as SkinnedMesh, at = new Vector3();
        let toes = -1;
        for (let i = 0; i < skin.geometry.getAttribute('position').count; i += 3) if (skin.getVertexPosition(i, at).y < 0.12 * who.rig.K) toes = Math.max(toes, at.z);
        expect(toes, `${what}: the toes`).toBeGreaterThan(0.1);
        expect(toes, `${what}: the toes`).toBeLessThan(pit.at[2] - fire / 2);
        for (const p of things) p.object.removeFromParent();
        scene.remove(who.object);
      }
      // (a trivet is made to measure, and is no hand's)
      expect(new Box3().setFromObject(makeProp('trivet', { tall: 0.7, across: 0.4 })).getSize(new Vector3()).y).toBeCloseTo(0.7, 1);
      expect(clipsOf('trivet')).toEqual([]);
      usual.workAt('Stir', null);
      expect([usual.workOf('Stir'), usual.getClip('Stir').userData.work]).toEqual([null, undefined]);
      expect(fist()).toBeCloseTo(high, 3);
      // the desk that stands there, and what a hammer comes down on
      usual.workAt('Write', { height: 0.7 });
      expect(usual.contacts('Write')!.desk![1]).toBeCloseTo(0.7, 3);
      usual.workAt('Write', null);
      expect(usual.contacts('Write')!.desk![1]).toBeCloseTo(0.74 * usual.rig.K, 3);
      const head = (h?: number) => {
        usual.workAt('Hammer', h ? { height: h } : null).play('Hammer', { fade: 0 });
        let least = Infinity;
        for (let t = 0; t < CLIP_INFO.Hammer.duration; t += 1 / 30) usual.update(1 / 30), usual.object.updateMatrixWorld(true), (least = Math.min(least, usual.grips.R.getWorldPosition(new Vector3()).y));
        return least;
      };
      expect(head(1.0) - head(), 'the fist at its lowest, on a bench a quarter of a metre higher').toBeGreaterThan(0.18);
      usual.workAt('Hammer', null);
      // the edge of the axe stops in a log on the ground as high as it was told, as far ahead as the clip says, and the other fist stays on the haft
      for (const [who, height] of [[usual, undefined], [usual, 0.25], [usual, 0.6], [new Flexoid({ body: { height: 1.55 } }, { faceResolution: 64 }), undefined]] as [Flexoid, number | undefined][]) {
        who.workAt('ChopLog', height ? { height } : null).play('ChopLog', { fade: 0 });
        who.update(CLIP_INFO.ChopLog.marks![0].t + 0.02), who.object.updateMatrixWorld(true);
        const edge = who.grips.R.localToWorld(new Vector3(0, 0.6, 0.138)), down = who.grips.R.localToWorld(new Vector3(0, 0, 1)).sub(who.grips.R.getWorldPosition(new Vector3())), off = who.grips.R.worldToLocal(who.grips.L.getWorldPosition(new Vector3()));
        expect([edge.y, edge.z], `the edge at ${height}`).toEqual([expect.closeTo(height ?? 0.4, 1.7), expect.closeTo(0.8, 1.7)]);
        expect(down.y, 'straight down').toBeLessThan(-0.9);
        expect(Math.hypot(off.x, off.z), 'the left fist off the haft').toBeLessThan(0.025);
      }
      usual.workAt('ChopLog', null);
      expect(usual.propsFor('Hammer', { prefer: ['mallet'] }).map((p) => [p.id, p.hand])).toEqual([['mallet', 'R']]);
      usual.play('Idle', { fade: 0 });
    }
    expect(usual.propsFor('Drink').map((p) => [p.id, p.hand, p.hold.fingers])).toEqual([['cup', 'R', true]]);
    expect(usual.propsFor('TakeNotes', { prefer: ['slate'] }).map((p) => p.id)).toEqual(['slate', 'pen']);
    expect(usual.propsFor('Attack').map((p) => p.id)).toEqual([]);
    expect(usual.propsFor('Attack', { prefer: ['prybar', 'slate'] }).map((p) => [p.id, p.hand])).toEqual([['prybar', 'R']]);
    expect(usual.propsFor('Sweep', { prefer: ['prybar'] }).map((p) => p.id)).toEqual(['broom']);
    // what is carried hanging is held to hang, a kettle too; the same kettle in the clip that tips it is not
    expect(usual.propsFor('CarryHung').map((p) => [p.id, p.hand, p.hold.fingers, p.hold.hangs])).toEqual([['bucket', 'R', true, true]]);
    expect(usual.propsFor('CarryHung', { prefer: ['kettle'] }).map((p) => [p.id, p.hold.hangs])).toEqual([['kettle', true]]);
    expect(usual.propsFor('CarryHung', { mirror: true, prefer: ['lantern'] }).map((p) => [p.id, p.hand])).toEqual([['lantern', 'L']]);
    expect(usual.propsFor('Pour').map((p) => [p.id, p.hold.hangs])).toEqual([['cup', undefined], ['kettle', undefined]]);
    const notes = small.propsFor('TakeNotes');
    expect(notes.map((p) => [p.id, p.hand, p.hold.fingers])).toEqual([['board', 'L', false], ['pen', 'R', 'pinch']]);
    small.play('TakeNotes', { fade: 0 });
    for (const p of notes) small.hold(p.object, p.hand, p.hold);
    for (const p of notes) expect(p.object.parent, p.id).toBe(small.grips[p.hand]);
    for (const p of notes) small.release(p.hand);
    // a left-hander has them the other way round, and so are they
    small.setLeftHanded(true);
    const left = small.propsFor('TakeNotes');
    expect(left.map((p) => [p.id, p.hand, !!p.object.userData.mirrored])).toEqual([['board', 'R', true], ['pen', 'L', true]]);
    expect(middle(left[0].object).x).toBeLessThan(-0.04);
    expect(small.propsFor('TakeNotes', { mirror: false }).map((p) => p.hand)).toEqual(['L', 'R']);
    // held with nothing said, a prop is held its own way: a key between two fingers, a sheet on the open hand, a wrench in the fist
    usual.play('Idle', { fade: 0 });
    const settle = () => {
      for (let i = 0; i < 15; i++) usual.update(1 / 30);
    };
    const curl = (id: PropId, opts?: { fingers: boolean | 'pinch' }) => {
      usual.hold(usual.prop(id), 'R', opts);
      settle();
      const q = usual.getBone('RightRingProximal').quaternion.clone();
      usual.release('R');
      settle();
      return q;
    };
    expect(curl('key').angleTo(curl('key', { fingers: 'pinch' }))).toBeLessThan(0.02);
    expect(curl('key').angleTo(curl('key', { fingers: true }))).toBeGreaterThan(0.1);
    expect(curl('sheet').angleTo(curl('sheet', { fingers: false }))).toBeLessThan(0.02);
    expect(curl('wrench').angleTo(curl('wrench', { fingers: true }))).toBeLessThan(0.02);
    expect(curl('wrench').angleTo(curl('sheet'))).toBeGreaterThan(0.3);
    small.dispose();
    usual.dispose();
  });

  it('puts a hand telescope to the eye, wherever a body has its eyes', () => {
    expect(CLIP_INFO.Spyglass).toMatchObject({ group: 'Act', loop: false, gesture: 'upper', sized: true, hands: { R: { prop: 'telescope', grip: 'handle' } }, marks: [{ t: 1, kind: 'reach', bone: 'RightHand' }] });
    expect(clipsOf('telescope')).toEqual([{ clip: 'Spyglass', hand: 'R' }]);
    for (const config of [{}, { age: 'child' }, { body: { headSize: 1.15, eyeSpacing: 1.1, height: 1.95 } }, { sex: 'female', body: { height: 1.6, faceWidth: 0.92 } }, { age: 'elder', body: { stoop: 1 } }] as FlexoidConfig[]) {
      const f = new Flexoid(config, { faceResolution: 64 }), who = `${config.age ?? ''} ${f.getBody().height} m`;
      const K = f.rig.K, at = eyeOf(f.rig);
      // the eye the rig says is the eye that is drawn: the middle of the left one, and how far forward it comes
      const drawn = (f.object.getObjectByName('body_eye') as Mesh).geometry.getAttribute('position');
      const box = new Box3();
      for (let i = 0; i < drawn.count; i++) if (drawn.getX(i) > 0) box.expandByPoint(new Vector3().fromBufferAttribute(drawn, i));
      const mid = box.getCenter(new Vector3());
      expect(Math.abs(mid.x / K - at.x), `${who}: how far from the middle the eye is`).toBeLessThan(0.004);
      expect(Math.abs(mid.y / K - at.y), `${who}: the eye's height`).toBeLessThan(0.003);
      expect(Math.abs(box.max.z / K - at.z), `${who}: how far forward the eye is`).toBeLessThan(0.006);
      for (const mirror of [false, true]) {
        const [glass] = f.propsFor('Spyglass', { mirror }), side = mirror ? 1 : -1;
        expect([glass.id, glass.hand]).toEqual(['telescope', mirror ? 'L' : 'R']);
        f.hold(glass.object, glass.hand, glass.hold);
        f.play('Spyglass', { fade: 0, mirror });
        const head = f.object.getObjectByName('Head')!;
        const eye = new Vector3(side * at.x, at.y, at.z).sub(f.rig.joints.Head).multiplyScalar(K);
        for (let t = 0; t <= 5.8; t += 0.2) {
          f.mixer.setTime(t);
          f.object.updateMatrixWorld(true);
          const end = glass.object.localToWorld(new Vector3(0, TELESCOPE.eye, 0)), far = glass.object.localToWorld(new Vector3(0, -TELESCOPE.far, 0));
          const to = head.worldToLocal(end.clone()).multiply(head.getWorldScale(new Vector3())).sub(eye);
          const off = far.sub(end).normalize().angleTo(new Vector3(0, 0, 1).applyQuaternion(head.getWorldQuaternion(new Quaternion()))) / DEG;
          // at the eye from the moment the clip marks until the head comes off it: a finger short of the eye, along the line the head faces
          if (t >= 1.05 && t <= 4.45) {
            expect(to.length(), `${who}${mirror ? ', left-handed' : ''}: the eyepiece from the eye at ${t.toFixed(1)}`).toBeLessThan(0.016);
            expect(to.z, `${who}: the eyepiece is before the eye at ${t.toFixed(1)}`).toBeGreaterThan(0.008);
            expect(off, `${who}${mirror ? ', left-handed' : ''}: the glass off the line of sight at ${t.toFixed(1)}`).toBeLessThan(1.5);
            // and level, for a bent back too: the head is lifted out of the stoop to it
            expect(Math.abs(Math.asin(far.y)) / DEG, `${who}: the glass off level at ${t.toFixed(1)}`).toBeLessThan(3);
          }
          // and down at the side before and after, its eyepiece forward
          if (t < 0.25 || t > 5.5) expect(end.y, `${who}: the glass at the side at ${t.toFixed(1)}`).toBeLessThan(0.62 * f.getBody().height);
        }
        f.release(glass.hand);
      }
      f.dispose();
    }
  });

  it('stops the eyepiece at what is worn before the eye: a lens, the cup of a goggle, a visor, and not at the brim of a hat', () => {
    expect(CLIP_INFO.Spyglass.toEye).toBe(true);
    expect(new Flexoid({}).beforeEye).toEqual([0, 0]);
    // a brim that comes down to the height of the eye a hand's breadth ahead of it is not before the eye; a glass in one eye is before that one
    expect(new Flexoid({ parts: { hat: 'kettle' } }).beforeEye).toEqual([0, 0]);
    const [left, right] = new Flexoid({ parts: { glasses: 'monocle' } }).beforeEye;
    expect([left, right > 0]).toEqual([0, true]);
    for (const [parts, least, most] of [[{ glasses: 'round' }, 0.008, 0.02], [{ glasses: 'square' }, 0.008, 0.02], [{ glasses: 'goggles' }, 0.014, 0.03], [{ hat: 'motorcycle' }, 0.03, 0.08]] as [FlexoidConfig['parts'], number, number][]) {
      for (const who of [{}, { age: 'child' }, { body: { headSize: 1.15, eyeSpacing: 1.1, height: 1.95 } }] as FlexoidConfig[]) {
        const f = new Flexoid({ ...who, parts }, { faceResolution: 64 }), what = `${JSON.stringify(parts)} ${who.age ?? ''} ${f.getBody().height} m`;
        const K = f.rig.K, at = eyeOf(f.rig), before = f.beforeEye;
        expect(Math.min(...before), `${what}: how far it stands before the eyes`).toBeGreaterThan(least);
        expect(Math.max(...before), `${what}: how far it stands before the eyes`).toBeLessThan(most);
        expect(Math.abs(before[0] - before[1]), `${what}: the two eyes`).toBeLessThan(0.004);
        // nothing of the part is further out under the eyepiece than was measured
        for (const mirror of [false, true]) {
          const [glass] = f.propsFor('Spyglass', { mirror }), side = mirror ? 1 : -1, stands = before[mirror ? 0 : 1];
          f.hold(glass.object, glass.hand, glass.hold);
          f.play('Spyglass', { fade: 0, mirror });
          const head = f.object.getObjectByName('Head')!;
          const eye = new Vector3(side * at.x, at.y, at.z).sub(f.rig.joints.Head).multiplyScalar(K);
          for (let t = 1.2; t <= 4.4; t += 0.4) {
            f.mixer.setTime(t);
            f.object.updateMatrixWorld(true);
            const end = glass.object.localToWorld(new Vector3(0, TELESCOPE.eye, 0));
            const to = head.worldToLocal(end).multiply(head.getWorldScale(new Vector3())).sub(eye);
            expect(to.z - stands, `${what}${mirror ? ', left-handed' : ''}: the eyepiece from what is worn at ${t.toFixed(1)}`).toBeGreaterThan(0);
            expect(to.z - stands, `${what}${mirror ? ', left-handed' : ''}: the eyepiece from what is worn at ${t.toFixed(1)}`).toBeLessThan(0.006);
            expect(Math.hypot(to.x, to.y), `${what}: the eyepiece off the line of sight at ${t.toFixed(1)}`).toBeLessThan(0.006);
          }
          f.release(glass.hand);
        }
        f.dispose();
      }
    }
    // the clip is this outfit's: baked again when spectacles go on or come off while it plays, as it was for a bare eye once they are off
    const f = new Flexoid({});
    f.play('Spyglass', { fade: 0 });
    const bare = f.getClip('Spyglass'), wave = f.getClip('Wave');
    const hand = (clip: typeof bare) => Array.from(clip.tracks.find((t) => t.name.startsWith('RightUpperArm.'))!.values);
    f.setPart('glasses', 'goggles');
    expect(f.beforeEye[1]).toBeGreaterThan(0.014);
    expect(f.getClip('Spyglass')).not.toBe(bare);
    expect(hand(f.getClip('Spyglass'))).not.toEqual(hand(bare));
    expect(f.getClip('Wave')).toBe(wave);
    f.setPart('glasses', null);
    expect(hand(f.getClip('Spyglass'))).toEqual(hand(bare));
    // the palm of `Facepalm` comes down on the glasses and not through them: as much further from the face as they stand before it
    expect(Flexoid.animations.filter((name) => CLIP_INFO[name].toEye)).toEqual(['Photograph', 'Facepalm', 'Spyglass', 'Binoculars']);
    const palm = (parts: FlexoidConfig['parts']) => {
      const g = new Flexoid({ parts });
      g.play('Facepalm', { fade: 0 });
      g.mixer.setTime(1.2);
      g.object.updateMatrixWorld(true);
      const head = g.object.getObjectByName('Head')!, at = head.worldToLocal(g.object.getObjectByName('RightHand')!.getWorldPosition(new Vector3())).multiply(head.getWorldScale(new Vector3()));
      const before = Math.max(...g.beforeEye);
      g.dispose();
      return { at, before };
    };
    const skin = palm({}), lens = palm({ glasses: 'goggles' });
    expect(lens.at.z - skin.at.z).toBeGreaterThan(lens.before - 0.004);
    expect(lens.at.z - skin.at.z).toBeLessThan(lens.before + 0.004);
    // a pose knows when a clip has asked (`bakeClip` refuses one that asks and does not say `toEye`: it would not be baked again)
    const pose = new Pose();
    pose.lens = [0.01, 0.02];
    expect([pose.askedEye, pose.beforeEye(), pose.beforeEye('L'), pose.askedEye]).toEqual([false, 0.02, 0.01, true]);
    f.dispose();
    // a game build says what is before the eyes, and a character made from it brings the glass to there: with the clip that came along, or one it bakes
    const config: FlexoidConfig = { parts: { glasses: 'goggles' } }, full = new Flexoid(config);
    for (const clips of [['Spyglass'], []] as ClipName[][]) {
      const data = Flexoid.gameData(config, { lod: 2 }, undefined, [], clips), made = Flexoid.fromGameData(data);
      expect(data.beforeEye).toEqual(full.beforeEye);
      expect(made.beforeEye).toEqual(full.beforeEye);
      const mine = hand(made.getClip('Spyglass')), theirs = hand(full.getClip('Spyglass'));
      expect(Math.max(...mine.map((v, i) => Math.abs(v - theirs[i])))).toBeLessThan(1e-4);
      made.dispose();
    }
    full.dispose();
  });

  it('puts a bottle to the lips, wherever a body has its mouth', () => {
    expect(CLIP_INFO.Swig).toMatchObject({ group: 'Act', loop: false, gesture: 'upper', sized: true, hands: { R: { prop: 'bottle', grip: 'handle', mouth: true } }, marks: [{ t: 0.9, kind: 'reach', bone: 'RightHand' }] });
    expect(clipsOf('bottle')).toEqual([{ clip: 'Swig', hand: 'R' }, { clip: 'Lob', hand: 'R' }]);
    // one that is done for has lost its cork
    expect(makeProp('bottle', { condition: 'ragged' }).getObjectByName('bottle_trim')).toBeDefined();
    expect(makeProp('bottle', { condition: 'torn' }).getObjectByName('bottle_trim')).toBeUndefined();
    for (const config of [{}, { age: 'child' }, { sex: 'female', body: { height: 1.6, faceWidth: 0.92 } }, { age: 'elder', body: { stoop: 1 } }] as FlexoidConfig[]) {
      const f = new Flexoid(config, { faceResolution: 64 }), who = `${config.age ?? ''} ${f.getBody().height} m`;
      const K = f.rig.K, at = mouthOf(f.rig);
      // the mouth the rig says is the mouth that is drawn: the front of the lips where they meet
      const drawn = (f.object.getObjectByName('body_head') as Mesh).geometry.getAttribute('position');
      let front = -1;
      for (let i = 0; i < drawn.count; i++) if (Math.abs(drawn.getX(i)) < 0.004 * K && Math.abs(drawn.getY(i) / K - at.y) < 0.002) front = Math.max(front, drawn.getZ(i) / K);
      expect(Math.abs(front - at.z), `${who}: how far forward the lips are`).toBeLessThan(0.003);
      const head = f.object.getObjectByName('Head')!, lips = at.clone().sub(f.rig.joints.Head).multiplyScalar(K);
      for (const mirror of [false, true]) {
        const [bottle] = f.propsFor('Swig', { mirror }), hand = mirror ? 'L' : 'R', left = mirror ? ', left-handed' : '';
        expect([bottle.id, bottle.hand]).toEqual(['bottle', hand]);
        f.hold(bottle.object, bottle.hand, bottle.hold);
        const own = gripFrame(f.rig, hand).quaternion;
        const seen = () => {
          f.object.updateMatrixWorld(true);
          const mouth = bottle.object.localToWorld(new Vector3(0, BOTTLE.mouth, 0)), foot = bottle.object.localToWorld(new Vector3(0, -BOTTLE.foot, 0));
          const fist = new Vector3(0, 1, 0).applyQuaternion(f.bones[`${mirror ? 'Left' : 'Right'}Hand`].getWorldQuaternion(new Quaternion()).multiply(own));
          return { to: head.worldToLocal(mouth.clone()).multiply(head.getWorldScale(new Vector3())).sub(lips), off: fist.angleTo(mouth.clone().sub(foot)) / DEG, up: Math.asin((mouth.y - foot.y) / mouth.distanceTo(foot)) / DEG, y: mouth.y };
        };
        f.play('Swig', { fade: 0, mirror });
        let tipped = -90;
        for (let t = 0; t <= 4.1; t += 0.1) {
          f.mixer.setTime(Math.min(t, 4.09));
          const { to, off, up, y } = seen();
          // at the lips from the moment the clip marks until it comes away: just before them, and along the fist that has it by the neck
          if (t >= 0.95 && t <= 2.25) {
            expect(to.length(), `${who}${left}: the bottle's mouth from the lips at ${t.toFixed(1)}`).toBeLessThan(0.008);
            expect(to.z, `${who}${left}: the bottle's mouth is before the lips at ${t.toFixed(1)}`).toBeGreaterThan(0.001);
            expect(off, `${who}${left}: the bottle off the fist's own line at ${t.toFixed(1)}`).toBeLessThan(3);
            tipped = Math.max(tipped, -up);
          }
          // and mouth up wherever else it is, so that nothing runs out; loose in the fist no further than a neck can lie in one
          if (t <= 0.85 || t >= 2.45) {
            expect(up, `${who}${left}: the bottle's mouth over its foot at ${t.toFixed(1)}`).toBeGreaterThan(20);
            expect(off, `${who}${left}: the bottle off the fist's own line at ${t.toFixed(1)}`).toBeLessThan(32);
          }
          if (t < 0.25 || t > 3.95) expect(y, `${who}: the bottle at the side at ${t.toFixed(1)}`).toBeLessThan(0.58 * f.getBody().height);
        }
        // its foot goes up over its mouth for the swallows (less for a back that is bent: the head is back already)
        expect(tipped, `${who}${left}: how far the bottle is tipped`).toBeGreaterThan(config.body?.stoop ? 22 : 38);
        // over a walk the head and the back are the swig's, and the bottle is at the lips all the same
        f.stop();
        f.play('Walk', { fade: 0 }).time = 0.4;
        f.gesture('Swig', { fade: 0, mirror })!.time = 1.6;
        f.update(0);
        const walking = seen();
        expect(walking.to.length(), `${who}${left}: the bottle's mouth from the lips over a walk`).toBeLessThan(0.008);
        expect(walking.off, `${who}${left}: the bottle off the fist's own line over a walk`).toBeLessThan(3);
        f.stop();
        f.release(bottle.hand);
      }
      f.dispose();
    }
  });

  it('holds a gauge up and turns its dial to the eye that reads it', () => {
    expect(CLIP_INFO.ReadGauge).toMatchObject({ group: 'Act', loop: false, gesture: 'upper', hands: { R: { prop: 'gauge', grip: 'handle' } }, marks: [{ t: 1.1, kind: 'reach', bone: 'RightHand' }, { t: 3.05, kind: 'reach', bone: 'RightHand' }] });
    expect(CLIP_INFO.ReadGauge.sized).toBeUndefined();
    expect(clipsOf('gauge')).toEqual([{ clip: 'ReadGauge', hand: 'R' }]);
    // a scanner is read the same way, its screen where the dial is: asked for, it is what the clip is played with
    expect(CLIP_INFO.ReadGauge.hands!.R!.also).toEqual(['scanner']);
    expect(clipsOf('scanner')).toEqual([{ clip: 'ReadGauge', hand: 'R' }]);
    expect(SCANNER.face).toEqual(GAUGE.face);
    const lit = makeProp('scanner');
    expect(lit.children.map((m) => m.name).sort()).toEqual(['scanner_glow', 'scanner_handle', 'scanner_lines', 'scanner_main', 'scanner_trim']);
    // the screen is a flat lit pane of the size it says, its middle at that point and its face just at it
    const pane = new Box3().setFromObject(lit.getObjectByName('scanner_glow')!), mid = pane.getCenter(new Vector3()), size = pane.getSize(new Vector3());
    expect([mid.x, mid.y]).toEqual([expect.closeTo(SCANNER.face[0], 4), expect.closeTo(SCANNER.face[1], 4)]);
    expect(pane.max.z).toBeCloseTo(SCANNER.face[2], 4);
    expect([size.x, size.y]).toEqual([expect.closeTo(SCANNER.w, 4), expect.closeTo(SCANNER.h, 4)]);
    expect(new Box3().setFromObject(lit).max.y).toBeCloseTo(SCANNER.top, 3);
    for (const [i, config] of ([{}, { age: 'child' }, { body: { headSize: 1.15, height: 1.95 } }] as FlexoidConfig[]).entries()) {
      const f = new Flexoid(config, { faceResolution: 64 }), who = `${config.age ?? ''} ${f.getBody().height} m`;
      const K = f.rig.K, at = eyeOf(f.rig), head = f.object.getObjectByName('Head')!;
      for (const mirror of [false, true]) {
        // (the scanner on every other one)
        const what = (i + +mirror) % 2 ? 'scanner' : 'gauge';
        const [gauge] = f.propsFor('ReadGauge', { mirror, prefer: what === 'scanner' ? ['scanner'] : [] }), side = mirror ? 1 : -1;
        expect([gauge.id, gauge.hand]).toEqual([what, mirror ? 'L' : 'R']);
        f.hold(gauge.object, gauge.hand, gauge.hold);
        f.play('ReadGauge', { fade: 0, mirror });
        for (let t = 1.2; t <= 4.7; t += 0.25) {
          f.mixer.setTime(t);
          f.object.updateMatrixWorld(true);
          const eye = head.localToWorld(new Vector3(side * at.x, at.y, at.z).sub(f.rig.joints.Head).multiplyScalar(K).divide(head.getWorldScale(new Vector3())));
          const dial = gauge.object.localToWorld(new Vector3(...GAUGE.face)), to = eye.clone().sub(dial);
          const q = gauge.object.getWorldQuaternion(new Quaternion());
          // the dial is square to the eye on the hand's side from the moment it is up until it goes down, the shake included
          expect(new Vector3(0, 0, 1).applyQuaternion(q).angleTo(to) / DEG, `${who}${mirror ? ', left-handed' : ''}: the dial off the eye at ${t.toFixed(2)}`).toBeLessThan(2);
          // held up it is over the eyes; read, it is before the face and a little under them, the right way up
          if (t < 2.3) expect(dial.y - eye.y, `${who}: the dial over the eye at ${t.toFixed(2)}`).toBeGreaterThan(0.1);
          if (t > 3.1) {
            expect(dial.y - eye.y, `${who}: the dial under the eye at ${t.toFixed(2)}`).toBeLessThan(0);
            expect(dial.y - eye.y, `${who}: the dial under the eye at ${t.toFixed(2)}`).toBeGreaterThan(-0.14);
            expect(to.length(), `${who}: the dial from the eye at ${t.toFixed(2)}`).toBeGreaterThan(0.13);
            expect(to.length(), `${who}: the dial from the eye at ${t.toFixed(2)}`).toBeLessThan(0.32);
            expect(new Vector3(0, 1, 0).applyQuaternion(q).y, `${who}: the gauge upright at ${t.toFixed(2)}`).toBeGreaterThan(Math.cos(30 * DEG));
          }
        }
        f.release(gauge.hand);
      }
      f.dispose();
    }
  });

  it('carries a pail at the side, clear of the leg, and lets it hang straight down over any gait', () => {
    const down = (o: Object3D) => new Vector3(0, 0, 1).applyQuaternion(o.getWorldQuaternion(new Quaternion())).angleTo(new Vector3(0, -1, 0)) / DEG;
    expect(CLIP_INFO.CarryHung).toMatchObject({ group: 'Act', loop: true, gesture: 'R', sized: true, hands: { R: { prop: 'bucket', grip: 'handle', hangs: true, also: expect.arrayContaining(['basket', 'lantern', 'kettle', 'suitcase']) } } });
    for (const config of [{}, { age: 'child' }, { body: { height: 1.98 }, build: 'heavy' }] as FlexoidConfig[]) {
      const f = new Flexoid(config, { faceResolution: 64 }), who = `${f.getBody().height} m`;
      const [pail] = f.propsFor('CarryHung');
      f.hold(pail.object, pail.hand, pail.hold);
      // standing: the fist is far enough out for a pail of 27 cm to hang beside the knee, and the clip's own wrist has it plumb
      f.play('CarryHung', { fade: 0 });
      for (const t of [0, 1.3, 2.6]) {
        f.update(t ? 1.3 : 0);
        const fist = f.grips.R.getWorldPosition(new Vector3()), knee = f.getBone('RightLowerLeg').getWorldPosition(new Vector3());
        expect(knee.x - fist.x, `${who}: the fist out from the knee at ${t}`).toBeGreaterThan(0.155);
        expect(down(f.grips.R), `${who}: the fist has it plumb at ${t}`).toBeLessThan(2);
        expect(down(pail.object), `${who}: the pail hangs at ${t}`).toBeLessThan(0.1);
        expect(fist.y - 0.41, `${who}: its foot off the ground`).toBeGreaterThan(0.05);
      }
      // over a run the trunk leans and the arm with it: the fist is no longer plumb, the pail still is
      f.play('Run', { fade: 0 });
      f.gesture('CarryHung', { fade: 0 });
      let off = 0;
      for (let i = 0; i < 20; i++) {
        f.update(1 / 30);
        off = Math.max(off, down(f.grips.R));
        expect(down(pail.object), `${who}: the pail in a run`).toBeLessThan(0.1);
      }
      expect(off, `${who}: the arm leans with the run`).toBeGreaterThan(8);
      // held without it, a thing goes with the hand
      f.hold(pail.object, 'R', { hangs: false });
      f.update(1 / 30);
      expect(down(pail.object), `${who}: held fast`).toBeCloseTo(down(f.grips.R), 3);
      // and a game with a mixer of its own does the same by hand
      FLEXOID.hangPlumb(pail.object);
      expect(down(pail.object), `${who}: hung by hand`).toBeLessThan(0.1);
      // taken from where it stood, it comes round to hanging as it comes into the hand: no jump when it is there
      const floor = new Group();
      f.release('R');
      floor.add(pail.object);
      pail.object.position.set(-0.4, 0.41, 0.2);
      pail.object.quaternion.setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2);
      f.hold(pail.object, 'R', { ease: 0.3 });
      for (let i = 1; i <= 12; i++) {
        f.update(1 / 30);
        if (i >= 8) expect(down(pail.object), `${who}: taken, frame ${i}`).toBeLessThan(i < 10 ? 3 : 0.1);
      }
      f.dispose();
    }
  });

  it('carries a sack over the shoulder: the fist at the collarbone, the sack on the back, and it stays there over a gait', () => {
    expect(CLIP_INFO.CarryShoulder).toMatchObject({ group: 'Act', loop: true, gesture: 'R', hands: { R: { prop: 'sack', grip: 'handle' } } });
    expect(CLIP_INFO.CarryShoulder.sized).toBeUndefined();
    for (const config of [{}, { age: 'child' }, { body: { height: 1.98 }, build: 'heavy' }] as FlexoidConfig[]) {
      const f = new Flexoid(config, { faceResolution: 64 }), who = `${f.getBody().height} m`, K = f.rig.K;
      const [sack] = f.propsFor('CarryShoulder');
      f.hold(sack.object, sack.hand, sack.hold);
      // where the fist is, and every point of the sack from the shoulder joint, as the chest has them
      const seen = () => {
        f.object.updateMatrixWorld(true);
        const chest = f.getBone('Chest'), at = chest.getWorldPosition(new Vector3()), turn = chest.getWorldQuaternion(new Quaternion()).invert();
        const local = (v: Vector3) => v.sub(at).applyQuaternion(turn), joint = local(f.getBone('RightUpperArm').getWorldPosition(new Vector3()));
        const pts: Vector3[] = [];
        sack.object.traverse((o) => {
          const pos = (o as Mesh).geometry?.getAttribute('position');
          for (let i = 0; pos && i < pos.count; i++) pts.push(local(new Vector3().fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld)).sub(joint));
        });
        return { fist: local(f.grips.R.getWorldPosition(new Vector3())), joint, up: new Vector3(0, 1, 0).applyQuaternion(f.grips.R.getWorldQuaternion(new Quaternion()).premultiply(turn)), pts };
      };
      f.play('CarryShoulder', { fade: 0 });
      f.update(1);
      const stood = seen();
      // the fist is where the clip asks, in front of the collarbone: level with the shoulder joint and inside it
      expect(stood.fist.distanceTo(new Vector3(-0.112 * K, 0.179 * K, 0.208 * K)), `${who}: the fist`).toBeLessThan(0.012);
      expect(Math.abs(stood.fist.y - stood.joint.y), `${who}: level with the shoulder`).toBeLessThan(0.05 * K);
      expect(stood.fist.x - stood.joint.x, `${who}: inside the shoulder`).toBeGreaterThan(0.03);
      // the neck goes up from it and back over the shoulder
      expect(stood.up.angleTo(new Vector3(0, Math.sin(19 * DEG), -Math.cos(19 * DEG))) / DEG, `${who}: the neck's way`).toBeLessThan(2);
      const over = stood.pts.filter((q) => Math.abs(q.z) < 0.03 && q.x > -0.05 * K && q.x < 0.1 * K), bulk = stood.pts.filter((q) => q.y < -0.12);
      // it passes over the top of the shoulder, clear of the joint, and all of it below that is behind the back, not in it
      expect(Math.min(...over.map((q) => q.y)), `${who}: over the shoulder`).toBeGreaterThan(0.045 * K);
      expect(bulk.length).toBeGreaterThan(100);
      expect(Math.max(...bulk.map((q) => q.z)), `${who}: on the back`).toBeLessThan(-0.1 * K);
      expect(Math.max(...bulk.map((q) => q.z)), `${who}: on the back`).toBeGreaterThan(-0.14 * K);
      // 36 cm wide whoever carries it
      expect(Math.max(...bulk.map((q) => q.x)) - Math.min(...bulk.map((q) => q.x)), `${who}: its width`).toBeCloseTo(0.356, 1);
      // over a run it is where it was on the chest
      f.play('Run', { fade: 0 });
      f.gesture('CarryShoulder', { fade: 0 });
      for (let i = 0; i < 12; i++) {
        f.update(1 / 30);
        const now = seen();
        expect(now.fist.distanceTo(stood.fist), `${who}: the fist in a run`).toBeLessThan(0.015);
        expect(now.up.angleTo(stood.up) / DEG, `${who}: the sack in a run`).toBeLessThan(3);
      }
      f.dispose();
    }
    // for the left shoulder it is made the other way round
    const f = new Flexoid({}, { faceResolution: 64 });
    expect(f.propsFor('CarryShoulder', { mirror: true }).map((p) => [p.id, p.hand])).toEqual([['sack', 'L']]);
    f.dispose();
  });

  it('draws the string of a bow with the other hand while an arrow is on it', () => {
    expect(CLIP_INFO.Shoot.hands).toMatchObject({ L: { prop: 'bow', grip: 'handle' }, R: { grip: 'item', from: 0.5, to: 1.65 } });
    for (const mirror of [false, true]) {
      const f = new Flexoid({}, { faceResolution: 64 }), [bow] = f.propsFor('Shoot', { mirror }), who = mirror ? 'mirrored' : 'as drawn';
      new Group().add(f.object);
      expect([bow.id, bow.hand, bow.strung], who).toEqual(['bow', mirror ? 'R' : 'L', [0.5, 1.65]]);
      const cord = bow.object.getObjectByName('bow_cord') as Mesh, shaft = bow.object.getObjectByName('bow_arrow') as Mesh;
      const at = (t: number) => {
        f.play('Shoot', { fade: 0, mirror });
        f.mixer.setTime(t);
        f.propAt(bow, t).update(0);
        f.object.updateMatrixWorld(true);
        return cord.morphTargetInfluences![0];
      };
      // braced and bare before the nocking and after the loose; at full draw the nock is at the string hand, the arrow shown
      expect([at(0.3), shaft.visible], `${who}: before`).toEqual([0, false]);
      const full = at(1.5), nock = bow.object.localToWorld(new Vector3(...propSpots('bow', { mirror })!.nock).add(new Vector3(0, 0, full * BOW.reach)));
      expect(full, `${who}: drawn`).toBeGreaterThan(0.7);
      expect(shaft.visible, who).toBe(true);
      expect(nock.distanceTo(f.grips[mirror ? 'L' : 'R'].getWorldPosition(new Vector3())), `${who}: the nock at the hand`).toBeLessThan(0.07);
      expect([at(1.7), shaft.visible], `${who}: after`).toEqual([0, false]);
    }
  });

  it('takes a sack up from the floor onto the shoulder and stands it there again, and carries a tied one in both arms', () => {
    expect(CLIP_INFO.ShoulderSack).toMatchObject({ group: 'Act', loop: false, hands: { R: { prop: 'sack', grip: 'handle', from: 0.5 } }, world: [{ prop: 'sack', at: [-0.12, 0.478, 0.27] }] });
    expect(CLIP_INFO.SetDownSack).toMatchObject({ group: 'Act', loop: false, hands: { R: { prop: 'sack', grip: 'handle', to: 1.22 } }, world: CLIP_INFO.ShoulderSack.world });
    expect(CLIP_INFO.CarryArms).toMatchObject({ group: 'Act', loop: true, gesture: 'both', sized: true, hands: { R: { prop: 'grainsack', grip: 'support' }, L: { grip: 'support' } }, borne: { prop: 'grainsack', bone: 'Chest', spot: 'foot' } });
    expect(clipsOf('sack').map((c) => c.clip).sort()).toEqual(['CarryShoulder', 'SetDownSack', 'ShoulderSack']);
    expect(clipsOf('grainsack').map((c) => c.clip).sort()).toEqual(['CarryArms', 'TugSack']);
    // a sack says where its foot is and which way is up when it stands, for any body it is made for: as far under the fist
    for (const body of [0.86, 1, 1.14]) {
      const s = propSpots('sack', { body })!;
      expect(new Vector3(...s.foot).dot(new Vector3(...s.up)), `a sack for a body of ${body}`).toBeCloseTo(-0.478, 4);
    }
    expect(propSpots('sack', { mirror: true })!.crest[0]).toBe(-propSpots('sack')!.crest[0]);
    expect(Object.keys(propSpots('grainsack')!)).toEqual(['foot', 'up', 'crest', 'earL', 'earR', 'middle', 'shoulderL', 'shoulderR']);
    expect(propSpots('broom')).toBeNull();
    // and as a thing of the world: it is put down on its foot, hangs by its middle, has no grasp (a fist has it by its neck, as `hold` does)
    expect(propHandling('grainsack')).toMatchObject({ base: [0, -0.54, 0], up: [0, 1, 0], spots: { grip: [0, 0, 0], crest: [0, 0.04, 0] } });
    expect(propHandling('grainsack')!.weight![1]).toBeCloseTo(-0.32, 6);
    expect(propHandling('grainsack')!.grasps).toBeUndefined();
    expect(propHandling('broom')).toBeNull();
    const poseAt = (f: Flexoid, clip: ClipName, t: number, mirror = false) => {
      f.play(clip, { fade: 0, mirror });
      f.mixer.setTime(t);
      f.object.updateMatrixWorld(true);
      return BONE_NAMES.map((b) => f.getBone(b).quaternion.clone());
    };
    // (what hangs swings on over the end of a clip: it is near where the next one has it, not on it)
    const apart = (a: Quaternion[], b: Quaternion[]) => Math.max(...a.map((q, i) => q.angleTo(b[i]) / (HANGS.includes(BONE_NAMES[i]) ? 30 : 1))) / DEG;
    for (const [config, mirror] of [[{}, false], [{ age: 'child' }, false], [{ body: { height: 1.98 }, build: 'heavy' }, true]] as [FlexoidConfig, boolean][]) {
      const f = new Flexoid(config, { faceResolution: 64 }), who = `${f.getBody().height} m`, scene = new Group().add(f.object);
      for (const clip of ['ShoulderSack', 'SetDownSack'] as const) {
        const [sack] = f.propsFor(clip, { mirror });
        expect([sack.id, sack.hand, sack.from, sack.to], `${who}: ${clip}`).toEqual(['sack', mirror ? 'L' : 'R', clip === 'ShoulderSack' ? 0.5 : undefined, clip === 'ShoulderSack' ? undefined : 1.22]);
        // before it is taken and after it is left it stands before the feet: its foot on the floor (the bulge of its
        // bottom under it, as a full sack's is flattened by what it stands on), all of it in front of the toes
        f.standProp(sack);
        scene.updateMatrixWorld(true);
        const box = new Box3().setFromObject(sack.object, true), stood = sack.object.getWorldPosition(new Vector3()), turn = sack.object.getWorldQuaternion(new Quaternion());
        expect(sack.object.localToWorld(new Vector3(...propSpots('sack', { body: f.rig.K / 0.9632, mirror })!.foot)).y, `${who}: its foot`).toBeCloseTo(0, 3);
        expect(box.min.y, `${who}: its bottom`).toBeGreaterThan(-0.045);
        expect(box.max.y, `${who}: its top`).toBeGreaterThan(0.55);
        expect(box.min.z, `${who}: before the toes`).toBeGreaterThan(0.17);
        // the moment the clip says the hand has it (or lets it go) the fist is on its neck, whoever it is, and
        // the sack in it is the way it stands: it does not jump as it goes from the floor to the hand or back
        poseAt(f, clip, sack.from ?? sack.to!, mirror);
        expect(f.grips[sack.hand].getWorldPosition(new Vector3()).distanceTo(stood), `${who}: ${clip}, the fist on its neck`).toBeLessThan(0.006);
        f.hold(sack.object, sack.hand, sack.hold);
        scene.updateMatrixWorld(true);
        expect(sack.object.getWorldPosition(new Vector3()).distanceTo(stood), `${who}: ${clip}, taken where it stands`).toBeLessThan(0.006);
        expect(sack.object.getWorldQuaternion(new Quaternion()).angleTo(turn) / DEG, `${who}: ${clip}, as it stands`).toBeLessThan(1);
        f.release(sack.hand);
        // `propAt` says the same by the clip's time: it stands, is in the hand from the take or to the leave, and stands again
        const at = sack.from ?? sack.to!, up = clip === 'ShoulderSack';
        for (const [t, held] of [[0, !up], [at - 0.01, !up], [at, up], [2.3, up], [0, !up]] as [number, boolean][]) {
          f.propAt(sack, t);
          expect([f.holding(sack.hand) === sack.object, sack.object.parent === (held ? f.grips[sack.hand] : scene)], `${who}: ${clip} at ${t}`).toEqual([held, true]);
          if (!held) expect(sack.object.getWorldPosition(new Vector3()).distanceTo(stood), `${who}: ${clip} at ${t}, where it stands`).toBeLessThan(1e-6);
        }
        f.release(sack.hand);
        sack.object.removeFromParent();
      }
      // the one ends and the other starts as `CarryShoulder` has it: the three go one into the next without a fade
      const carry = poseAt(f, 'CarryShoulder', 0, mirror);
      expect(apart(poseAt(f, 'ShoulderSack', 2.6, mirror), carry), `${who}: up into the carry`).toBeLessThan(0.5);
      expect(apart(poseAt(f, 'SetDownSack', 0, mirror), carry), `${who}: down out of the carry`).toBeLessThan(0.5);
      // in both arms it is in no hand: borne on the chest, its foot before the belt and a forearm under it, its tuft under the chin
      const [tied] = f.propsFor('CarryArms', { mirror });
      expect([tied.id, tied.borne?.bone, !!tied.stands], who).toEqual(['grainsack', 'Chest', false]);
      // so is what is carried as the sack is, and the crate of `Carry`, which is made only when asked for
      expect(f.propsFor('CarryArms', { mirror, prefer: ['parcel'] }).map((q) => [q.id, q.borne?.bone]), who).toEqual([['parcel', 'Chest']]);
      expect(f.propsFor('Carry', { mirror }).length, who).toBe(0);
      expect(f.propsFor('Carry', { mirror, prefer: ['crate'] }).map((q) => [q.id, q.borne?.bone]), who).toEqual([['crate', 'Chest']]);
      f.propAt(tied, 1);
      expect(tied.object.parent).toBe(f.getBone('Chest'));
      expect(f.holding(tied.hand)).toBeNull();
      poseAt(f, 'CarryArms', 1, mirror);
      const K = f.rig.K, s = mirror ? -1 : 1, foot = tied.object.localToWorld(new Vector3(...propSpots('grainsack')!.foot)), box = new Box3().setFromObject(tied.object, true);
      const under = f.grips[mirror ? 'R' : 'L'].getWorldPosition(new Vector3()), hips = f.getBone('Hips').getWorldPosition(new Vector3());
      expect(Math.abs(foot.x - s * 0.01 * K), `${who}: before the middle`).toBeLessThan(0.02);
      expect(foot.z - hips.z, `${who}: before the belly`).toBeGreaterThan(0.22 * K);
      expect(Math.abs(foot.y - hips.y), `${who}: its foot at the belt`).toBeLessThan(0.16);
      expect(Math.hypot(under.x - foot.x, under.z - foot.z), `${who}: a hand under its foot`).toBeLessThan(0.09);
      if (K > 0.9) expect(box.max.y, `${who}: its tuft under the chin`).toBeLessThan(f.getBone('Head').getWorldPosition(new Vector3()).y - 0.02);
      // it goes with the chest over a walk
      const on = () => (scene.updateMatrixWorld(true), f.getBone('Chest').worldToLocal(tied.object.localToWorld(new Vector3(0, -0.3, 0))));
      const was = on();
      f.play('Walk', { fade: 0 });
      f.gesture('CarryArms', { fade: 0, mirror });
      for (let i = 0; i < 8; i++) (f.update(1 / 20), expect(on().distanceTo(was), `${who}: borne over a walk`).toBeLessThan(1e-6));
      f.dispose();
    }
  });

  it('carries a basket on the arm: its hoop over the forearm before the elbow, hanging plumb and clear of the body, standing and over a walk', () => {
    expect(CLIP_INFO.CarryCrook).toMatchObject({ group: 'Act', loop: true, gesture: 'R', sized: true, hands: { R: { prop: 'basket', grip: 'support' } }, borne: { prop: 'basket', bone: 'RightLowerArm', spot: 'crook', hangs: true } });
    expect(RESPONSES.CarryCrook).toEqual([]);
    expect(clipsOf('basket').map((c) => c.clip).sort()).toEqual(['CarryCrook', 'CarryHung']);
    for (const [config, mirror] of [[{}, false], [{ age: 'child' }, false], [{ body: { height: 1.98 }, build: 'heavy' }, true]] as [FlexoidConfig, boolean][]) {
      const f = new Flexoid(config, { faceResolution: 64 }), who = `${f.getBody().height} m`, scene = new Group().add(f.object), K = f.rig.K;
      const [basket] = f.propsFor('CarryCrook', { mirror }), side = mirror ? 'Left' : 'Right', arm = f.getBone(`${side}LowerArm`), hand = f.getBone(`${side}Hand`);
      expect([basket.id, basket.hand, basket.borne?.bone, !!basket.borne?.hangs, !!basket.stands], who).toEqual(['basket', mirror ? 'L' : 'R', `${side}LowerArm`, true, false]);
      f.propAt(basket, 0);
      expect(basket.object.parent).toBe(arm);
      expect(f.holding(basket.hand)).toBeNull();
      const spot = new Vector3(...basket.borne!.hangs!), place = new Vector3(...basket.borne!.position);
      const hangs = (when: string) => {
        scene.updateMatrixWorld(true);
        // straight down, its point in the crook where the clip has it on the forearm
        expect(new Vector3(0, 0, 1).applyQuaternion(basket.object.getWorldQuaternion(new Quaternion())).y, `${who}: plumb ${when}`).toBeLessThan(-0.99999);
        expect(basket.object.localToWorld(spot.clone()).distanceTo(arm.localToWorld(place.clone())), `${who}: on the forearm ${when}`).toBeLessThan(1e-6);
      };
      f.play('CarryCrook', { fade: 0, mirror });
      for (const t of [0, 1, 2.5]) {
        f.mixer.setTime(t);
        f.update(0);
        hangs(`at ${t}`);
        const elbow = arm.getWorldPosition(new Vector3()), wrist = hand.getWorldPosition(new Vector3()), top = basket.object.getWorldPosition(new Vector3());
        const along = wrist.clone().sub(elbow).normalize(), far = top.clone().sub(elbow).dot(along), on = elbow.clone().addScaledVector(along, far);
        // the hoop's top lies on the forearm a hand's breadth before the elbow, the arm through the hoop and the hand higher than the elbow, so it stays there
        expect(far / K, `${who}: before the elbow at ${t}`).toBeGreaterThan(0.05);
        expect(far / K, `${who}: before the elbow at ${t}`).toBeLessThan(0.09);
        expect(top.y - on.y, `${who}: the hoop over the arm at ${t}`).toBeGreaterThan(0.03);
        expect(top.distanceTo(on), `${who}: the hoop on the arm at ${t}`).toBeLessThan(0.065);
        expect(wrist.y - elbow.y, `${who}: the forearm up at ${t}`).toBeGreaterThan(0.02);
        const through = new Vector3(1, 0, 0).applyQuaternion(basket.object.getWorldQuaternion(new Quaternion()));
        expect(Math.abs(through.dot(along.clone().setY(0).normalize())), `${who}: the arm through the hoop at ${t}`).toBeGreaterThan(0.95);
        // its rim, 33 cm across, is clear of the trunk, its foot, 23 cm across, of the thigh on that side, and that foot is over the knee
        const rim = basket.object.localToWorld(new Vector3(0, 0, 0.19)), foot = basket.object.localToWorld(new Vector3(...propSpots('basket')!.foot));
        for (const [bone, of, r] of [['Hips', rim, 0.165 + 0.09 * K], ['Spine', rim, 0.165 + 0.12 * K], [`${side}UpperLeg`, foot, 0.115 + 0.08 * K]] as const) {
          const b = f.getBone(bone).getWorldPosition(new Vector3());
          expect(Math.hypot(of.x - b.x, of.z - b.z), `${who}: clear of ${bone} at ${t}`).toBeGreaterThan(r);
        }
        expect(foot.y, `${who}: over the knee at ${t}`).toBeGreaterThan(f.getBone(`${side}LowerLeg`).getWorldPosition(new Vector3()).y + 0.1 * K);
      }
      // over a walk it is the arm alone, and the basket still hangs from it
      f.play('Walk', { fade: 0 });
      f.gesture('CarryCrook', { fade: 0, mirror });
      for (let i = 0; i < 12; i++) (f.update(1 / 15), hangs(`over a walk, step ${i}`));
      // taken off the arm it is let go of: nothing turns it any more
      scene.add(basket.object);
      basket.object.quaternion.identity();
      f.update(1 / 15);
      expect(basket.object.quaternion.angleTo(new Quaternion())).toBe(0);
      f.dispose();
    }
  });

  it('two tug at a sack that stands between them: a fist each in a shoulder of it, whoever they are', () => {
    expect(CLIP_INFO.TugSack).toMatchObject({ group: 'Act', loop: true, hands: { R: { prop: 'grainsack', grip: 'fixed' } }, world: [{ prop: 'grainsack', at: [0, 0.54, 0.46] }, { at: [-0.075, 0.47, 0.46] }] });
    expect(CLIP_INFO.TugSack.gesture).toBeUndefined();
    // the other one stands across the sack, turned to the first, and hauls when the first eases
    expect(RESPONSES.TugSack).toMatchObject([{ clip: 'TugSack', as: 'join', apart: 0.92, after: 0.75 }]);
    const big: FlexoidConfig = { body: { height: 1.98 }, build: 'heavy' }, spots = propSpots('grainsack')!;
    for (const [a, b, mirror] of [[{}, PRESETS.Farmer, false], [big, { age: 'child' }, false], [PRESETS.Knight, big, true]] as [FlexoidConfig, FlexoidConfig, boolean][]) {
      const scene = new Group(), one = new Flexoid(a, { faceResolution: 64 }), two = new Flexoid(b, { faceResolution: 64 }), who = `${one.getBody().height} m and ${two.getBody().height} m`;
      scene.add(one.object, two.object);
      two.object.position.z = RESPONSES.TugSack[0].apart;
      two.object.rotation.y = Math.PI;
      // the sack the one would stand there is where the other's would be: there is one, with its foot on the floor
      const [sack] = one.propsFor('TugSack', { mirror }), [same] = two.propsFor('TugSack', { mirror }), hand = mirror ? 'L' : 'R', s = mirror ? -1 : 1;
      expect([sack.id, sack.hand, !!sack.stands, sack.from, sack.to], who).toEqual(['grainsack', hand, true, undefined, undefined]);
      one.standProp(sack);
      two.standProp(same);
      scene.updateMatrixWorld(true);
      expect(same.object.getWorldPosition(new Vector3()).distanceTo(sack.object.getWorldPosition(new Vector3())), who).toBeLessThan(1e-6);
      same.object.removeFromParent();
      const box = new Box3().setFromObject(sack.object, true);
      expect(Math.abs(box.min.y), `${who}: its foot on the floor`).toBeLessThan(0.006);
      expect(box.max.y, `${who}: its tuft`).toBeCloseTo(0.61, 1);
      const mine = sack.object.localToWorld(new Vector3(s * spots.shoulderR[0], spots.shoulderR[1], 0)), theirs = sack.object.localToWorld(new Vector3(s * spots.shoulderL[0], spots.shoulderL[1], 0));
      one.play('TugSack', { fade: 0, mirror });
      two.play('TugSack', { fade: 0, mirror });
      let low = Infinity, high = 0;
      for (let t = 0; t < 3.2; t += 0.1) {
        one.mixer.setTime(t);
        two.mixer.setTime((t + 3.2 - RESPONSES.TugSack[0].after) % 3.2);
        scene.updateMatrixWorld(true);
        // each fist stays in its shoulder of the sack through the heaves, the two clear of each other, and no head meets the other
        const fa = one.grips[hand].getWorldPosition(new Vector3()), fb = two.grips[hand].getWorldPosition(new Vector3());
        expect(fa.distanceTo(mine), `${who}: the one's fist at ${t.toFixed(1)}`).toBeLessThan(0.012);
        expect(fb.distanceTo(theirs), `${who}: the other's fist at ${t.toFixed(1)}`).toBeLessThan(0.012);
        expect(one.getBone('Head').getWorldPosition(new Vector3()).distanceTo(two.getBone('Head').getWorldPosition(new Vector3())), `${who}: heads at ${t.toFixed(1)}`).toBeGreaterThan(0.36);
        // (a haul is the body sat back on its heels with the trunk reared up: how far the hips go down says how far)
        const hips = one.getBone('Hips').getWorldPosition(new Vector3()).y;
        (low = Math.min(low, hips)), (high = Math.max(high, hips));
      }
      expect(mine.distanceTo(theirs), who).toBeCloseTo(0.15, 3);
      expect(high - low, `${who}: sat back in a haul`).toBeGreaterThan(0.07 * one.rig.K);
      one.dispose();
      two.dispose();
    }
  });

  it('pours into a cup that is not its own: one on a table, or one that another holds out, the spout over its mouth', () => {
    expect(CLIP_INFO.PourOut).toMatchObject({ group: 'Act', loop: false, hands: { R: { prop: 'kettle', grip: 'handle' } }, world: [{ at: [-0.04, 1.077, 0.45] }, { at: [-0.04, 0.975, 0.45] }] });
    expect(CLIP_INFO.PourOut.hands!.L).toBeUndefined();
    expect(CLIP_INFO.OfferCup).toMatchObject({ group: 'Act', loop: false, hands: { R: { prop: 'cup', grip: 'handle' } }, world: [{ at: [0.04, 1.077, 0.33] }] });
    // a table of another height is told, and the cup's mouth is 10.2 cm over what it stands on: as the cup says of itself
    expect(placesOf('PourOut', { height: 0.75 })!.map((p) => p.at)).toEqual([[-0.04, 0.852, 0.45], [-0.04, 0.75, 0.45]]);
    // and a cup that is held out is held at the height told: the same one, for the two to meet
    expect(placesOf('OfferCup', { height: 0.75 })!.map((p) => p.at)).toEqual([[0.04, 0.852, 0.33]]);
    expect(propSpots('cup')).toEqual({ foot: [0, -0.045, 0], up: [0, 1, 0], mouth: [0, 0.057, 0] });
    expect(propSpots('kettle')).toEqual({ foot: [0, 0, 0.235], up: [0, 0, -1], spout: [0, 0.165, 0.11] });
    // whoever holds the cup out stands before the pourer, turned to them, and has it out a moment before the kettle comes
    expect(RESPONSES.PourOut).toMatchObject([{ clip: 'OfferCup', as: 'join', apart: 0.78, after: -0.15 }]);
    expect(RESPONSES.OfferCup).toMatchObject([{ clip: 'PourOut', as: 'join', apart: 0.78, after: 0.15 }]);
    const spout = new Vector3(...propSpots('kettle')!.spout), mouth = new Vector3(...propSpots('cup')!.mouth), big: FlexoidConfig = { body: { height: 1.98 }, build: 'heavy' };
    // while the water runs the tip of the spout is over the mouth, inside its rim and a hand's breadth up
    const over = (tip: Vector3, m: Vector3, who: string) => {
      expect(Math.hypot(tip.x - m.x, tip.z - m.z), `${who}: over the mouth`).toBeLessThan(0.028);
      expect(tip.y - m.y, `${who}: above it`).toBeGreaterThan(0.03);
      expect(tip.y - m.y, `${who}: above it`).toBeLessThan(0.13);
    };
    for (const [config, height, mirror] of [[{}, undefined, false], [PRESETS.Knight, 0.75, false], [big, 0.6, true], [{ age: 'child' }, 0.9, false]] as [FlexoidConfig, number | undefined, boolean][]) {
      const f = new Flexoid(config, { faceResolution: 64 }), who = `${f.getBody().height} m at ${height ?? 'the usual'}`;
      if (height) f.workAt('PourOut', { height });
      const [kettle] = f.propsFor('PourOut', { mirror }), at = placesOf('PourOut', height ? { height } : undefined)![0].at;
      expect([kettle.id, kettle.hand, !!kettle.stands], who).toEqual(['kettle', mirror ? 'L' : 'R', false]);
      f.propAt(kettle).play('PourOut', { fade: 0, mirror });
      for (const t of [1.6, 2.2, 2.8]) {
        f.mixer.setTime(t);
        f.object.updateMatrixWorld(true);
        over(kettle.object.localToWorld(spout.clone()), new Vector3(mirror ? -at[0] : at[0], at[1], at[2]), `${who} at ${t}`);
      }
      f.dispose();
    }
    // (as drawn the cup is held for grown bodies: where one of the two is a child both are told a lower one)
    for (const [a, b, mirror, height] of [[PRESETS.Farmer, PRESETS.Scrapper, false, undefined], [big, { age: 'child' }, false, 0.8], [{ age: 'child' }, PRESETS.Knight, true, 0.8]] as [FlexoidConfig, FlexoidConfig, boolean, number | undefined][]) {
      const scene = new Group(), one = new Flexoid(a, { faceResolution: 64 }), two = new Flexoid(b, { faceResolution: 64 }), who = `${one.getBody().height} m pours for ${two.getBody().height} m`;
      scene.add(one.object, two.object);
      if (height) (one.workAt('PourOut', { height }), two.workAt('OfferCup', { height }));
      two.object.position.z = RESPONSES.PourOut[0].apart;
      two.object.rotation.y = Math.PI;
      const [kettle] = one.propsFor('PourOut', { mirror }), [cup] = two.propsFor('OfferCup', { mirror });
      expect([cup.id, cup.hand, !!cup.stands], who).toEqual(['cup', mirror ? 'L' : 'R', false]);
      one.propAt(kettle).play('PourOut', { fade: 0, mirror });
      two.propAt(cup).play('OfferCup', { fade: 0, mirror });
      for (const t of [1.6, 2.2, 2.8]) {
        one.mixer.setTime(t);
        two.mixer.setTime(t - RESPONSES.PourOut[0].after);
        scene.updateMatrixWorld(true);
        // the cup that is held out is where the spout comes, and upright
        over(kettle.object.localToWorld(spout.clone()), cup.object.localToWorld(mouth.clone()), `${who} at ${t}`);
        expect(cup.object.localToWorld(mouth.clone()).y, `${who}: the mouth at ${t}`).toBeCloseTo((height ?? 0.975) + 0.102, 1);
        expect(new Vector3(0, 1, 0).transformDirection(cup.object.matrixWorld).y, `${who}: the cup upright at ${t}`).toBeGreaterThan(0.99);
      }
      one.dispose();
      two.dispose();
    }
  });

  it('sets a pail down beside the foot and takes one up from there: on the floor, or on what was told', () => {
    expect(CLIP_INFO.SetDownPail).toMatchObject({ group: 'Act', loop: false, hands: { R: { prop: 'bucket', grip: 'handle', hangs: true, to: 1.15 } }, marks: [{ t: 1.15, kind: 'release' }], world: [{ prop: 'bucket', at: [-0.37, 0.41, 0.1] }, { at: [-0.37, 0, 0.1] }] });
    expect(CLIP_INFO.TakeUpPail).toMatchObject({ group: 'Act', loop: false, hands: { R: { prop: 'bucket', grip: 'handle', hangs: true, from: 0.8 } }, marks: [{ t: 0.8, kind: 'reach' }], world: CLIP_INFO.SetDownPail.world });
    expect(placesOf('SetDownPail', { height: 0.45 })!.map((p) => p.at)).toEqual([[-0.37, 0.86, 0.1], [-0.37, 0.45, 0.1]]);
    expect(propSpots('bucket')).toEqual({ foot: [0, 0, 0.41], up: [0, 0, -1] });
    const big: FlexoidConfig = { body: { height: 1.98 }, build: 'heavy' }, foot = new Vector3(...propSpots('bucket')!.foot);
    for (const [config, height, mirror] of [[{}, undefined, false], [big, undefined, true], [{ age: 'child' }, undefined, false], [PRESETS.Knight, 0.45, false], [PRESETS.Farmer, 0.8, true]] as [FlexoidConfig, number | undefined, boolean][]) {
      const scene = new Group(), f = new Flexoid(config, { faceResolution: 64 }), who = `${f.getBody().height} m, on ${height ?? 'the floor'}`, hand = mirror ? 'L' : 'R', top = height ?? 0;
      scene.add(f.object);
      const carried = f.getClip('CarryHung'), at = (clip: ClipName, t: number) => (f.play(clip, { fade: 0, mirror }), f.mixer.setTime(t), scene.updateMatrixWorld(true), f.grips[hand].getWorldPosition(new Vector3()));
      expect(carried).toBeTruthy();
      const hung = at('CarryHung', 0);
      for (const clip of ['SetDownPail', 'TakeUpPail'] as const) {
        if (height) f.workAt(clip, { height });
        const [pail] = f.propsFor(clip, { mirror }), place = placesOf(clip, height ? { height } : undefined)![0].at, fist = new Vector3(mirror ? -place[0] : place[0], place[1], place[2]);
        expect([pail.id, pail.hand, pail.hold.hangs, !!pail.stands, pail.from, pail.to], who).toEqual(['bucket', hand, true, true, clip === 'TakeUpPail' ? 0.8 : undefined, clip === 'SetDownPail' ? 1.15 : undefined]);
        // where it stands: its foot on what it stands on, upright, the grip of its bail where the clip says the fist has it
        f.standProp(pail);
        scene.updateMatrixWorld(true);
        expect(pail.object.localToWorld(foot.clone()).distanceTo(new Vector3(fist.x, top, fist.z)), `${who}: its foot`).toBeLessThan(1e-6);
        expect(pail.object.getWorldPosition(new Vector3()).distanceTo(fist), `${who}: its bail`).toBeLessThan(1e-6);
        // the fist is on the bail as it is let go, and as it is taken; and the pail goes from the hand to where it stands, or the other way, at that moment
        const moment = clip === 'SetDownPail' ? 1.15 : 0.8;
        expect(at(clip, moment).distanceTo(fist), `${who}: the fist of ${clip} at the bail`).toBeLessThan(0.01);
        for (const [t, held] of clip === 'SetDownPail' ? [[0.5, true], [1.1, true], [1.2, false], [2.3, false]] as const : [[0.3, false], [0.75, false], [0.85, true], [2.3, true]] as const) {
          at(clip, t);
          f.propAt(pail, t);
          scene.updateMatrixWorld(true);
          expect(f.holding(hand) === pail.object, `${who}: ${clip} has it at ${t}`).toBe(held);
          if (!held) expect(pail.object.getWorldPosition(new Vector3()).distanceTo(fist), `${who}: it stands at ${t}`).toBeLessThan(1e-6);
        }
        f.release(hand);
        pail.object.removeFromParent();
        // one goes out of the stance of `CarryHung` and the other into it
        expect(at(clip, clip === 'SetDownPail' ? 0 : 2.4).distanceTo(hung), `${who}: ${clip} meets CarryHung`).toBeLessThan(0.012);
        // and the body goes down to a pail on the floor, not to one that stands high
        const hips = (t: number) => (at(clip, t), f.getBone('Hips').getWorldPosition(new Vector3()).y);
        if (!height) expect(hips(0) - hips(moment), `${who}: down to it`).toBeGreaterThan(0.2 * f.rig.K);
        else if (height > 0.7) expect(hips(0) - hips(moment), `${who}: no need to stoop`).toBeLessThan(0.05);
      }
      f.dispose();
    }
  });

  it('says what the hands have hold of, clip by clip', () => {
    const GRIPS = ['handle', 'item', 'support', 'fixed'];
    let n = 0;
    for (const name of Flexoid.animations) {
      const hands = CLIP_INFO[name].hands;
      if (!hands) continue;
      n++;
      for (const use of Object.values(hands)) {
        expect(GRIPS, name).toContain(use.grip);
        expect(use.thing.length, name).toBeGreaterThan(2);
        expect(use.from ?? 0, name).toBeLessThan(use.to ?? CLIP_INFO[name].duration);
        expect(use.to ?? 0, name).toBeLessThanOrEqual(CLIP_INFO[name].duration);
      }
    }
    expect(n).toBeGreaterThan(25);
    for (const name of ['Chop', 'Mine', 'Dig', 'Hammer', 'Attack', 'Slash', 'AimPistol', 'AimRifle', 'Drink'] as const) expect(CLIP_INFO[name].hands?.R?.grip, name).toBe('handle');
    expect(CLIP_INFO.Shoot.hands?.L?.grip).toBe('handle');
    expect(CLIP_INFO.Idle.hands).toBeUndefined();
    // the same travels with the baked clip
    const f = new Flexoid();
    expect(f.getClip('Chop').userData.hands).toEqual(CLIP_INFO.Chop.hands);
    expect(f.getClip('Walk').userData).toMatchObject({ loop: true, speed: CLIP_INFO.Walk.speed, group: 'Move' });
  });

  for (const [bodyName, body] of [['default', BODIES.default], ['chibi', BODIES.chibi]] as const)
    it(`points a held tool where the work is, without moving a bone for it: ${bodyName}`, () => {
      const f = new Flexoid({ body });
      // only clips drawn for a tool turn the grip; the rest leave it as the hand holds a thing by itself
      const turned = Flexoid.animations.filter((n) => f.getClip(n).tracks.some((t) => t.name.includes('Grip')));
      for (const name of ['Attack', 'Slash', 'Stab', 'Smash', 'Chop', 'Mine', 'Dig', 'Hammer', 'Lever', 'Pour', 'Prune', 'CarryHung', 'CarryShoulder', 'Spyglass', 'ReadGauge', 'Swig', 'AimPistol', 'AimRifle', 'Reload', 'Drink', 'Water', 'Fish'] as const) expect(turned, name).toContain(name);
      for (const name of ['Idle', 'Walk', 'Run', 'Punch', 'Wave'] as const) expect(turned, name).not.toContain(name);
      for (const name of turned) {
        const clip = f.getClip(name);
        expect(clip.tracks.filter((t) => !t.name.includes('Grip')).length, `${name}: one track a bone and the hips' place, as before`).toBe(BONE_NAMES.length);
        for (const t of clip.tracks.filter((t) => t.name.includes('Grip'))) expect(t.name).toMatch(/^(Left|Right)Grip\.quaternion$/);
      }
      const what = (clip: string) => `${bodyName}: ${clip}`;
      // a thrust: the point at the target; a pistol: level and straight ahead
      expect(gripAt(f, 'R', 'Stab', 0.4).y.z, what('Stab')).toBeGreaterThan(0.97);
      const pistol = gripAt(f, 'R', 'AimPistol', 1);
      expect(pistol.z.z, what('AimPistol')).toBeGreaterThan(0.99);
      expect(pistol.y.y, what('AimPistol')).toBeGreaterThan(0.99);
      expect(gripAt(f, 'R', 'FirePistol', 0.05).z.y, what('FirePistol kicks up')).toBeGreaterThan(0.2);
      // a long gun lies in both hands
      for (const [clip, t] of [['AimRifle', 1], ['FireRifle', 0.05]] as const) {
        const R = gripAt(f, 'R', clip, t);
        const L = gripAt(f, 'L', clip, t);
        const to = L.at.clone().sub(R.at);
        expect(to.clone().normalize().dot(R.z), what(clip)).toBeGreaterThan(0.999);
        expect(R.y.y, what(clip)).toBeGreaterThan(0.9);
      }
      // a pick: behind the head at the top of the swing, in the face ahead at the bottom
      const up = gripAt(f, 'R', 'Mine', 0.55);
      expect(up.y.z, what('Mine, wound up')).toBeLessThan(-0.5);
      expect(up.at.clone().addScaledVector(up.y, 0.7 * f.rig.K).z, what('Mine, wound up')).toBeLessThan(up.at.z);
      const down = gripAt(f, 'R', 'Mine', 0.8);
      expect(down.y.z, what('Mine, struck')).toBeGreaterThan(0.8);
      expect(down.y.y, what('Mine, struck')).toBeLessThan(0);
      // a maul ends in the ground ahead, a spade starts with its blade there, a cup stays upright until it is tipped
      const smash = gripAt(f, 'R', 'Smash', 1.0);
      expect(smash.at.y + smash.y.y * 0.8 * f.rig.K, what('Smash')).toBeLessThan(0.25 * f.rig.K);
      // (the spade is a metre for anyone and held by its crossbar: its shaft runs out along the knuckles)
      const dig = gripAt(f, 'R', 'Dig', 0);
      expect(dig.z.y, what('Dig')).toBeLessThan(-0.5);
      expect(dig.at.y + dig.z.y, what('Dig')).toBeLessThan(0.15);
      expect(gripAt(f, 'R', 'Drink', 0).y.y, what('Drink')).toBeGreaterThan(0.99);
      expect(gripAt(f, 'R', 'Drink', 1.3).y.z, what('Drink')).toBeLessThan(-0.5);
      // and back to rest when a clip that does not turn it takes over (a blade still in its scabbard lies as the scabbard
      // does, whatever the hand: where a hand can come round to its thing it does, and the grip is left hardly turned)
      gripAt(f, 'R', 'DrawSword', 0);
      const rest = new Quaternion().copy(f.grips.R.quaternion);
      f.stop();
      f.play('Idle', { fade: 0 });
      f.update(0.1);
      expect(f.grips.R.quaternion.angleTo(new Flexoid({ body }).grips.R.quaternion), what('rest')).toBeLessThan(1e-4);
      expect(rest.angleTo(f.grips.R.quaternion), what('was turned')).toBeGreaterThan(0.1);
      f.dispose();
    });

  it('leaves a thing where it was let go, and takes it from where it stood: nothing jumps out of a hand or into one', () => {
    const f = new Flexoid({}, { game: { lod: 2 } }), scene = new Scene(), marks = [new Vector3(), new Vector3(0, 0.3, 0), new Vector3(0, 0, 0.3)];
    scene.add(f.object);
    let seen = 0;
    for (const name of Flexoid.animations) {
      const info = CLIP_INFO[name], props = info.group === 'View' ? [] : f.propsFor(name);
      if (!props.some((p) => p.stands && (p.from !== undefined || p.to !== undefined))) continue;
      const act = f.play(name, { fade: 0 });
      const where = (t: number) => {
        act.time = t;
        f.update(0);
        for (const p of props) f.propAt(p, t);
        scene.updateMatrixWorld(true);
        return props.map((p) => marks.map((v) => p.object.localToWorld(v.clone())));
      };
      props.forEach((p, i) => {
        if (p.stands) for (const t of [p.from, p.to]) {
          if (t === undefined || t < 0.02 || t > info.duration - 0.02) continue;
          const a = where(t - 0.005)[i], b = where(t + 0.005)[i];
          expect(Math.max(...a.map((v, j) => v.distanceTo(b[j]))), `${name}: the ${p.id} at ${t.toFixed(2)} s`).toBeLessThan(0.03);
          seen++;
        }
      });
      for (const p of props) p.object.removeFromParent();
    }
    expect(seen).toBeGreaterThan(6);
  });

  it('writes the grip points, the closed hand and the tool tracks into the exported file', async () => {
    const f = new Flexoid(PRESETS.Farmer);
    const glb = await exportGLB(f, { animations: ['Idle', 'Chop'] });
    const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, new DataView(glb).getUint32(12, true))));
    const index = (name: string) => json.nodes.findIndex((n: { name: string }) => n.name === name);
    for (const hand of ['L', 'R'] as const) {
      const grip = json.nodes[index(GRIP_NAMES[hand])];
      expect(grip, GRIP_NAMES[hand]).toBeDefined();
      expect(json.nodes[index(hand === 'L' ? 'LeftHand' : 'RightHand')].children).toContain(index(GRIP_NAMES[hand]));
      expect(grip.rotation.length).toBe(4);
      expect(Object.keys(grip.extras.closed)).toEqual(fingerBones(hand));
      for (const skin of json.skins) expect(skin.joints, 'a grip point is no bone').not.toContain(index(GRIP_NAMES[hand]));
    }
    const [idle, chop] = json.animations;
    const targets = (a: { channels: { target: { node: number } }[] }) => a.channels.map((c) => c.target.node);
    expect(targets(chop)).toContain(index('RightGrip'));
    expect(targets(idle)).not.toContain(index('RightGrip'));
    expect(chop.extras.hands).toEqual(CLIP_INFO.Chop.hands);
    expect(idle.extras.loop).toBe(true);
    // a loaded character is a plain tree of named nodes: the same helper closes its hand
    const root = new Object3D();
    const hand = new Object3D();
    const grip = new Object3D();
    grip.name = 'RightGrip';
    grip.userData.closed = json.nodes[index('RightGrip')].extras.closed;
    const bones = fingerBones('R').map((name) => Object.assign(new Object3D(), { name }));
    hand.add(grip, ...bones);
    root.add(hand);
    const held = new HandGrip(root, 'R');
    held.apply();
    bones.forEach((b) => expect(b.quaternion.toArray().map((v) => +v.toFixed(4)), b.name).toEqual((grip.userData.closed[b.name] as number[]).map((v) => +v.toFixed(4))));
    held.release();
    bones.forEach((b) => expect(b.quaternion.w, b.name).toBe(1));
  });
});

describe('the moments of a clip', () => {
  const HZ = 120;
  const TRACKED = ['LeftFoot', 'RightFoot', 'LeftToes', 'RightToes', 'LeftHand', 'RightHand', 'RightShoulder', 'Hips', 'Head'] as const;
  type Tracked = (typeof TRACKED)[number];
  const body = new Flexoid({}, { faceResolution: 64 });
  const seen = new Map<ClipName, Record<Tracked, Vector3>[]>();
  /** Where the feet, the hands and the hips are through a clip, 120 times a second, in metres at 1.75 m. */
  const watch = (name: ClipName) => {
    if (!seen.has(name)) {
      const action = body.play(name, { fade: 0 });
      const n = Math.round(CLIP_INFO[name].duration * HZ);
      const frames: Record<Tracked, Vector3>[] = [];
      for (let i = 0; i <= n; i++) {
        action.time = Math.min(i / HZ, CLIP_INFO[name].duration - 1e-4);
        body.mixer.update(0);
        body.object.updateMatrixWorld(true);
        frames.push(Object.fromEntries(TRACKED.map((b) => [b, body.bones[b].getWorldPosition(new Vector3()).divideScalar(body.rig.K)])) as Record<Tracked, Vector3>);
      }
      seen.set(name, frames);
    }
    return seen.get(name)!;
  };
  const frame = (name: ClipName, t: number) => watch(name)[clampIndex(name, Math.round(t * HZ))];
  const clampIndex = (name: ClipName, i: number) => Math.max(0, Math.min(watch(name).length - 1, i));
  /** A foot's height off the floor: its lower end, the ankle, or the ball when the heel is up. */
  const sole = (fr: Record<Tracked, Vector3>, side: 'Left' | 'Right') => Math.min(fr[`${side}Foot`].y - 0.085, fr[`${side}Toes`].y - 0.03);
  /** When a bone is fastest: in the whole clip, or in the `within` seconds either side of `about`. */
  const fastest = (name: ClipName, bone: Tracked, about = 0, within = Infinity) => {
    const frames = watch(name);
    const from = Math.max(1, Math.round((about - within) * HZ));
    let best = from;
    const v = (i: number) => frames[i][bone].distanceTo(frames[i - 1][bone]);
    for (let i = from + 1; i < frames.length && i <= (about + within) * HZ; i++) if (v(i) > v(best)) best = i;
    return best / HZ;
  };
  const marks = (name: ClipName, kind?: string) => (CLIP_INFO[name].marks ?? []).filter((m) => !kind || m.kind === kind);
  /** How far apart two times of a clip are, round the loop if it is one. */
  const apart = (name: ClipName, a: number, b: number) => {
    const d = Math.abs(a - b);
    return CLIP_INFO[name].loop ? Math.min(d, CLIP_INFO[name].duration - d) : d;
  };

  it('are in order, on bones that exist, and travel with the baked clip', () => {
    const KINDS = ['step', 'leap', 'land', 'strike', 'launch', 'struck', 'reach', 'release', 'take', 'stow'];
    let marked = 0;
    for (const name of Flexoid.animations) {
      const info = CLIP_INFO[name];
      if (!info.marks) continue;
      marked++;
      expect(info.marks.length, name).toBeGreaterThan(0);
      info.marks.forEach((m, i) => {
        expect(KINDS, `${name}: ${m.kind}`).toContain(m.kind);
        expect(BONE_NAMES, `${name}: ${m.bone}`).toContain(m.bone);
        expect(m.t, `${name}: ${m.kind} inside the clip`).toBeGreaterThanOrEqual(0);
        expect(m.t, `${name}: ${m.kind} inside the clip`).toBeLessThan(info.duration);
        if (i) expect(m.t, `${name}: in order`).toBeGreaterThanOrEqual(info.marks![i - 1].t);
      });
    }
    expect(marked).toBeGreaterThan(50);
    // every gait says when its feet come down, every attack when it counts
    for (const name of Flexoid.animations) {
      const info = CLIP_INFO[name];
      if (info.group === 'Move') expect(marks(name, 'step').length, `${name}: footfalls`).toBeGreaterThan(0);
    }
    for (const name of ['Attack', 'Punch', 'Kick', 'Slash', 'Stab', 'Smash', 'Uppercut', 'Roundhouse', 'Chop', 'Mine', 'Hammer'] as const) expect(marks(name, 'strike').length, `${name}: one blow`).toBe(1);
    for (const name of ['Throw', 'Cast', 'Shoot', 'FirePistol', 'FireRifle', 'Summon'] as const) expect(marks(name, 'launch').length, `${name}: one shot`).toBe(1);
    for (const name of ['Hit', 'HitHead', 'HitGut', 'HitBehind', 'HitSide', 'KnockedBack', 'PulledIn', 'Knockdown', 'Die', 'Parry'] as const) expect(marks(name, 'struck').length, `${name}: the blow it answers`).toBe(1);
    // what a game measured off the motion by hand before the marks were there
    expect(marks('Punch', 'strike')[0].t).toBeCloseTo(0.24, 1);
    expect(marks('Smash', 'strike')[0].t).toBeCloseTo(0.92, 1);
    expect(marks('Hit', 'struck')[0].t).toBe(0);
    expect(marks('Knockdown', 'struck')[0].t).toBe(0);
    expect(body.getClip('Walk').userData.marks).toEqual(CLIP_INFO.Walk.marks);
    expect(body.getClip('Idle').userData.marks).toBeUndefined();
  });

  it('put a footfall where a foot comes down, and nowhere else', () => {
    // lying, sitting, in the water, in the air or on a ladder there is no floor to come down on
    const NO_FLOOR: ClipName[] = ['Float', 'PushOff', 'JetHover', 'JetDash', 'Stasis', 'Levitate', 'ClimbRope', 'Rappel', 'ZipLine', 'Parachute', 'Dive', 'Mount', 'Dismount', 'SitFloorCross', 'RidePillion', 'DriveCart', 'CarriedBody', 'Sleep', 'Lie', 'Sit', 'SitGround', 'Meditate', 'Crouch', 'Kneel', 'Drive', 'Ride', 'Cycle', 'Crawl', 'Swim', 'Tread', 'Hang', 'Fly', 'Fall', 'Climb', 'Mantle', 'Die', 'Knockdown', 'KnockdownFront', 'KnockdownSide', 'Slain', 'Fallen', 'FallenFront', 'FallenSide', 'GetUp', 'DropProne', 'RiseProne', 'Gather'];
    for (const name of Flexoid.animations) {
      if (name === 'TPose' || NO_FLOOR.includes(name)) continue;
      const info = CLIP_INFO[name];
      const frames = watch(name);
      const n = frames.length - 1;
      for (const side of ['Left', 'Right'] as const) {
        const floor = Math.min(...frames.map((fr) => sole(fr, side)));
        const y = (i: number) => sole(frames[i], side) - floor;
        // seen: down through 15 mm after having been above 40 mm; a loop is gone round twice so that a foot in the air at the start is seen to land
        let up = y(0) > 0.04;
        const falls: number[] = [];
        for (let k = 0; k <= (info.loop ? 2 * n : n); k++) {
          const i = info.loop ? k % n : k;
          if (!up && y(i) > 0.04) up = true;
          else if (up && y(i) < 0.015) {
            up = false;
            // (one that ends in the next step of its gait: that step is the gait's to tell)
            if (info.loop ? k >= n : !(info.from && k > n - 4)) falls.push(i / HZ);
          }
        }
        const told = marks(name).filter((m) => (m.kind === 'step' && m.bone === `${side}Foot`) || m.kind === 'land');
        for (const t of falls) expect(Math.min(1, ...told.map((m) => apart(name, m.t, t))), `${name}: the ${side.toLowerCase()} foot comes down at ${t.toFixed(2)}`).toBeLessThan(0.1);
        // told: at the mark the foot is down, and it was in the air on the way there
        for (const m of marks(name, 'step').filter((m) => m.bone === `${side}Foot`)) {
          const at = Math.round(m.t * HZ);
          // (a leap out of a gait begins as the foot that was last in the air comes down)
          if (!m.t && info.from) continue;
          const before = Array.from({ length: 36 }, (_, k) => y(info.loop ? (((at - k) % n) + n) % n : Math.max(0, at - k)));
          expect(Math.min(y(clampIndex(name, at)), y(clampIndex(name, at + 6))), `${name}: the ${side.toLowerCase()} foot is down at ${m.t}`).toBeLessThan(0.025);
          expect(Math.max(...before), `${name}: the ${side.toLowerCase()} foot was lifted before ${m.t}`).toBeGreaterThan(0.012);
        }
      }
    }
  });

  const cordsOfClip = (name: ClipName) => (['L', 'R'] as const).some((h) => getProp(CLIP_INFO[name].hands?.[h]?.prop ?? '')?.cords);
  it('land a blow just as the fist, the foot or the tool is fastest, and let fly as the hand is', () => {
    for (const name of Flexoid.animations) {
      for (const m of marks(name)) {
        // a spade is pushed in, a bar borne down on and shears squeezed, not swung; a shot, a spell held overhead and a loosed string are no swing of the hand either
        if (name === 'Dig' || name === 'Lever' || name === 'Prune' || name === 'Plunge' || !(m.kind === 'strike' || (m.kind === 'launch' && (name === 'Throw' || name === 'Cast')))) continue;
        // (what is at the end of a rope gets there when the rope does, after the hand: a whip, a noose, a hook, a net)
        if (cordsOfClip(name)) continue;
        // where one bone has several blows in a clip (a knife on a board, a spoon on a rim), each is the fastest moment of its own stroke:
        // of the time nearer to it than to the next, and a quarter of a second at most
        const others = marks(name).filter((o) => o !== m && o.kind === m.kind && o.bone === m.bone);
        const peak = others.length ? fastest(name, m.bone as Tracked, m.t, Math.min(0.25, ...others.map((o) => apart(name, o.t, m.t) / 2))) : fastest(name, m.bone as Tracked);
        expect(m.t - peak, `${name}: ${m.kind} at ${m.t}, ${m.bone} fastest at ${peak.toFixed(2)}`).toBeGreaterThanOrEqual(0);
        expect(m.t - peak, `${name}: ${m.kind} at ${m.t}, ${m.bone} fastest at ${peak.toFixed(2)}`).toBeLessThan(0.1);
      }
    }
    // (a plunger is leant on: what its mark says is that the bar is home, a breath after it was still well up)
    for (const m of marks('Plunge', 'strike')) {
      const y = (t: number) => frame('Plunge', t).RightHand.y, low = Math.min(...watch('Plunge').map((fr) => fr.RightHand.y));
      expect(y(m.t) - low, 'Plunge: the bar is home, the wrist settling on it').toBeLessThan(0.02);
      expect(y(m.t - 0.15) - y(m.t), 'Plunge: and was not before').toBeGreaterThan(0.05);
    }
    // (and a tall shield is borne down into the ground: it came from well over it, and has not moved any more when it is let go)
    const into = 0.56, [left] = marks('PlantShield', 'release'), grip = (t: number) => frame('PlantShield', t).LeftHand;
    expect(grip(into - 0.15).y - grip(into).y, 'PlantShield: it came down').toBeGreaterThan(0.1);
    expect(grip(into).distanceTo(grip(left.t)), 'PlantShield: and stays').toBeLessThan(0.02);
    // a thrust lands with the arm or the leg all but straight
    for (const name of ['Punch', 'Stab', 'Kick'] as const) {
      const m = marks(name, 'strike')[0];
      const out = watch(name).map((fr) => fr[m.bone as Tracked].distanceTo(fr.Hips));
      expect(out[Math.round(m.t * HZ)], `${name}: reach at the blow`).toBeGreaterThan(0.9 * Math.max(...out));
    }
  });

  it('leave the ground at a leap and are back on it at a landing', () => {
    const feet = (name: ClipName, t: number) => {
      const fr = frame(name, t);
      const floor = (side: 'Left' | 'Right') => Math.min(...watch(name).map((x) => sole(x, side)));
      return [sole(fr, 'Left') - floor('Left'), sole(fr, 'Right') - floor('Right')];
    };
    for (const name of ['Jump', 'Flip', 'Vault', 'Cheer'] as const) {
      const [off] = marks(name, 'leap');
      const [on] = marks(name, 'land');
      expect(on.t, name).toBeGreaterThan(off.t);
      expect(Math.min(...feet(name, off.t - 0.08)), `${name}: a foot on the ground before the leap`).toBeLessThan(0.04);
      expect(Math.min(...feet(name, (off.t + on.t) / 2)), `${name}: both feet in the air`).toBeGreaterThan(0.1);
      expect(Math.max(...feet(name, on.t + 0.04)), `${name}: both feet down after the landing`).toBeLessThan(0.04);
    }
    expect(Math.min(...feet('Land', 0)), 'Land starts in the air').toBeGreaterThan(0.1);
    expect(Math.max(...feet('Land', marks('Land', 'land')[0].t + 0.04))).toBeLessThan(0.04);
    // a fall ends with the body on the ground: the hips are down, and were well up a third of a second before
    for (const name of ['Knockdown', 'Die'] as const) {
      const [on] = marks(name, 'land');
      expect(frame(name, on.t).Hips.y, `${name}: down`).toBeLessThan(0.25);
      expect(frame(name, on.t - 0.33).Hips.y, `${name}: still falling`).toBeGreaterThan(0.45);
      expect(frame(name, on.t + 0.3).Hips.y - frame(name, on.t).Hips.y, `${name}: and stays down`).toBeLessThan(0.05);
    }
  });

  it('say when a hand takes a thing and lets it go, as the hands entry does', () => {
    for (const name of Flexoid.animations) {
      for (const side of ['L', 'R'] as const) {
        const use = CLIP_INFO[name].hands?.[side];
        const bone = side === 'L' ? 'LeftHand' : 'RightHand';
        // a thing kept on the body is in the hand from the moment it leaves its place to the moment it is back there
        if (use?.from) expect(marks(name).some((m) => (m.kind === 'reach' || m.kind === 'take') && m.bone === bone && m.t === use.from), `${name}: taken at ${use.from}`).toBe(true);
        if (use?.to) expect(marks(name).some((m) => (m.kind === 'release' || m.kind === 'launch' || m.kind === 'stow') && m.bone === bone && m.t === use.to), `${name}: let go at ${use.to}`).toBe(true);
      }
    }
    // the hand is where the thing is: at the floor for what is picked up, as far out as it goes on a switch
    expect(frame('PickUp', marks('PickUp', 'reach')[0].t).RightHand.y, 'the wrist, a hand above the floor').toBeLessThan(0.25);
    const out = watch('Interact').map((fr) => fr.RightHand.z);
    expect(out[Math.round(marks('Interact', 'reach')[0].t * HZ)]).toBeGreaterThan(Math.max(...out) - 0.05);
    // and the palms are together at a clap
    for (const m of marks('Clap', 'reach')) {
      const gap = (t: number) => frame('Clap', t).LeftHand.distanceTo(frame('Clap', t).RightHand);
      expect(gap(m.t), `Clap at ${m.t}`).toBeLessThan(gap(m.t + 0.1) - 0.1);
    }
  });

  it('tell a game what it went through, live and from a file', async () => {
    const walk = CLIP_INFO.Walk;
    const kinds = (list: { kind: string; bone: string }[]) => list.map((m) => `${m.kind} ${m.bone}`);
    expect(kinds(marksPassed(walk, 0, 0.1))).toEqual(['step LeftFoot']);
    expect(marksPassed(walk, 0.1, 0.5)).toEqual([]);
    expect(kinds(marksPassed(walk, 0.5, 0.6))).toEqual(['step RightFoot']);
    // a mark belongs to the step that arrives at it, not to the one after: on the frame that shows it, also when fixed steps add up a hair short
    const half = walk.duration / 2;
    expect(kinds(marksPassed(walk, 0.3, half)), 'up to and including').toEqual(['step RightFoot']);
    expect(marksPassed(walk, half, half + 0.03)).toEqual([]);
    expect(kinds(marksPassed(walk, 0.3, half - 1e-9))).toEqual(['step RightFoot']);
    expect(marksPassed(walk, half - 1e-9, half + 0.03)).toEqual([]);
    // stepped through at any fixed rate, round and round, each mark is told once a round
    for (const hz of [10, 24, 30, 60]) {
      let t = 0;
      const told: string[] = [];
      for (let i = 0; i < hz * 6; i++) {
        let next = t + 1 / hz;
        if (next >= walk.duration) next -= walk.duration;
        told.push(...kinds(marksPassed(walk, t, next)));
        t = next;
      }
      const rounds = 6 / walk.duration;
      for (const k of ['step LeftFoot', 'step RightFoot']) expect(Math.abs(told.filter((x) => x === k).length - rounds), `${k} at ${hz} a second`).toBeLessThan(1.01);
      told.forEach((k, i) => i && expect(k, `${hz} a second: left and right by turns`).not.toBe(told[i - 1]));
    }
    // a loop that lands on its start exactly: the mark there is told once, by the step that begins there
    const even = { duration: 1, marks: [{ t: 0, kind: 'step' as const, bone: 'LeftFoot' as const }, { t: 0.5, kind: 'step' as const, bone: 'RightFoot' as const }] };
    expect([marksPassed(even, 0, 0.25), marksPassed(even, 0.25, 0.5), marksPassed(even, 0.5, 0.75), marksPassed(even, 0.75, 0), marksPassed(even, 0, 0.25)].map((m) => m.length)).toEqual([1, 1, 0, 0, 1]);
    expect(kinds(marksPassed(walk, 1.0, 0.02)), 'round the loop').toEqual(['step LeftFoot']);
    expect(kinds(marksPassed(walk, 0.4, 0.1)), 'round the loop').toEqual(['step RightFoot', 'step LeftFoot']);
    expect(marksPassed(walk, 0.3, 0.3)).toEqual([]);
    expect(marksPassed(CLIP_INFO.Idle, 0, 6)).toEqual([]);
    // live: the callback hears each footfall of a walk once, and the one blow of a punch
    const f = new Flexoid({}, { faceResolution: 64 });
    const heard: string[] = [];
    f.onMark = (m, clip) => heard.push(`${clip} ${m.kind} ${m.bone}`);
    f.play('Walk', { fade: 0 });
    for (let i = 0; i < 60; i++) f.update(1 / 30);
    expect(heard).toEqual(['Walk step LeftFoot', 'Walk step RightFoot', 'Walk step LeftFoot', 'Walk step RightFoot']);
    heard.length = 0;
    f.play('Punch', { fade: 0 });
    for (let i = 0; i < 45; i++) f.update(1 / 30);
    expect(heard).toEqual(['Punch strike RightHand']);
    // from a file: the marks are in each animation's extras, and the same helper reads them off a loaded clip
    const glb = await exportGLB(f, { animations: ['Walk', 'Punch', 'Idle'] });
    const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, new DataView(glb).getUint32(12, true))));
    const [w, p, idle] = json.animations;
    expect(w.extras.marks).toEqual(CLIP_INFO.Walk.marks);
    expect(p.extras.marks).toEqual(CLIP_INFO.Punch.marks);
    expect(idle.extras.marks).toBeUndefined();
    expect(kinds(marksPassed({ duration: w.extras.duration, userData: w.extras }, 0.5, 0.6))).toEqual(['step RightFoot']);
    f.dispose();
  });
});

describe('somewhere to sit', () => {
  const SITS: ClipName[] = ['Sit', 'SitGround', 'Drive', 'Ride'];
  const SIDES = ['L', 'R'] as const;
  // the body with every slider at its largest is left out: Drive folds its arms up before its face (docs/STATUS.md)
  const PEOPLE: Record<string, FlexoidConfig> = {
    default: {},
    smallest: { body: BODIES.smallest },
    chibi: { body: BODIES.chibi },
    child: { age: 'child' },
    'heavy elder': { age: 'elder', build: 'heavy' },
    'slight woman': { frame: 'feminine', build: 'slight' },
  };
  const everyone = (fn: (f: Flexoid, who: string) => void) => {
    for (const [who, config] of Object.entries(PEOPLE)) {
      const f = new Flexoid(config, { faceResolution: 64 });
      fn(f, who);
      f.dispose();
    }
  };
  const put = (f: Flexoid, name: ClipName, time = 0) => {
    f.play(name, { fade: 0 }).time = time;
    f.mixer.update(0);
    f.object.updateMatrixWorld(true);
  };
  /** Where a clip puts the bare skin at a time, in the character's space. */
  const skinIn = (f: Flexoid, name: ClipName, time = 0): Vector3[] => {
    put(f, name, time);
    const m = f.getMeshes('body').find((x) => x.name === 'body_skin')!;
    return Array.from({ length: m.geometry.getAttribute('position').count }, (_, i) => m.localToWorld(m.getVertexPosition(i, new Vector3())));
  };
  const lowest = (pts: Vector3[]) => pts.reduce((y, p) => Math.min(y, p.y), Infinity);
  const grip = (f: Flexoid, side: 'L' | 'R') => f.object.getObjectByName(GRIP_NAMES[side])!.getWorldPosition(new Vector3());
  const bone = (f: Flexoid, name: (typeof BONE_NAMES)[number]) => f.bones[name].getWorldPosition(new Vector3());

  it('says which clips sit and on what, and nothing of a clip that stands', () => {
    expect(Flexoid.animations.filter((n) => CLIP_INFO[n].seat).sort()).toEqual([...SITS, 'Write', 'Knit', 'ThrowPot', 'Row', 'Milk', 'Cycle', 'SitFloorCross', 'RidePillion', 'DriveCart', 'Couch'].sort()); // and one at a desk, which has a test of its own, one on a thwart, one behind a rider
    expect(SITS.map((n) => CLIP_INFO[n].seat!.on)).toEqual(['chair', 'ground', 'chair', 'saddle']);
    for (const n of SITS) expect(CLIP_INFO[n].seat!.thing.length, n).toBeGreaterThan(10);
    expect(SITS.filter((n) => CLIP_INFO[n].seat!.wheel)).toEqual(['Drive']);
    const f = new Flexoid({}, { faceResolution: 64 });
    expect(f.contacts('Walk')).toBeNull();
    expect(f.contacts('Idle')).toBeNull();
    const keys = (n: ClipName) => Object.keys(f.contacts(n)!).sort();
    expect(keys('Sit')).toEqual(['back', 'depth', 'feet', 'hands', 'seat']);
    expect(keys('Drive')).toEqual(['back', 'depth', 'feet', 'hands', 'seat', 'wheel']);
    expect(keys('SitGround')).toEqual(['feet', 'hands', 'seat']);
    expect(keys('Ride')).toEqual(['bounce', 'feet', 'girth', 'hands', 'seat']);
    // a clip baked by hand carries them too
    expect(bakeClip('Sit', f.rig).userData.contacts).toEqual(f.contacts('Sit'));
    expect(bakeClip('Walk', f.rig).userData.contacts).toBeUndefined();
    f.dispose();
  });

  it('puts a chair under the thighs and its back behind the body, whatever the body', () => {
    everyone((f, who) => {
      const K = f.rig.K;
      for (const name of ['Sit', 'Drive'] as const) {
        const what = `${who} ${name}`;
        const c = f.contacts(name)!;
        const skin = skinIn(f, name);
        const hips = bone(f, 'Hips');
        expect(Math.hypot(c.seat[0] - hips.x, c.seat[2] - hips.z), `${what}: under the hips`).toBeLessThan(0.002);
        expect(c.seat[1], what).toBeLessThan(hips.y);
        expect(c.seat[1], what).toBeGreaterThan(0.2 * K);
        // what lies over the seat rests on it: its lowest point is the seat's top
        const over = skin.filter((p) => Math.abs(p.x) < 0.3 * K && p.z > c.back![2] - 0.02 && p.z < c.seat[2] + 0.7 * c.depth!);
        expect(Math.abs(lowest(over) - c.seat[1]), `${what}: the seat against the skin`).toBeLessThan(0.012);
        // the back is the hindmost of the trunk, well above the seat
        const trunk = skin.filter((p) => Math.abs(p.x) < 0.1 * K && p.y > c.seat[1] + 0.1 * K && p.y < c.seat[1] + 0.6 * K);
        expect(Math.abs(trunk.reduce((z, p) => Math.min(z, p.z), Infinity) - c.back![2]), `${what}: the back against the skin`).toBeLessThan(0.012);
        expect(c.back![1], what).toBeGreaterThan(c.seat[1] + 0.2 * K);
        expect(c.back![2], what).toBeLessThan(c.seat[2]);
        // a seat this deep stops at the back of the calves
        const shins = skin.filter((p) => p.y < c.seat[1] - 0.03 * K && p.y > 0.12 * K);
        expect(shins.reduce((z, p) => Math.min(z, p.z), Infinity), `${what}: the calves before the seat's edge`).toBeGreaterThan(c.seat[2] + c.depth! - 0.012);
        expect(c.depth!, what).toBeGreaterThan(0.2 * K);
      }
    });
  });

  it('finds the soles of both feet and the grip of both hands', () => {
    everyone((f, who) => {
      const K = f.rig.K;
      for (const name of SITS) {
        const what = `${who} ${name}`;
        const on = CLIP_INFO[name].seat!.on;
        const c = f.contacts(name)!;
        const skin = skinIn(f, name);
        // (to the nearest corner of the skin: those of a sole are a centimetre apart)
        const off = (pt: number[]) => skin.reduce((d, p) => Math.min(d, Math.hypot(p.x - pt[0], p.y - pt[1], p.z - pt[2])), Infinity);
        for (const side of SIDES) {
          const { heel, ball } = c.feet[side];
          expect(off(heel), `${what} ${side}: under the ankle, on the sole`).toBeLessThan(0.008);
          expect(off(ball), `${what} ${side}: under the ball, on the sole`).toBeLessThan(0.008);
          expect(ball[2], `${what} ${side}: toes ahead`).toBeGreaterThan(heel[2]);
          const g = grip(f, side);
          if (on === 'ground') g.y = 0;
          expect(g.distanceTo(new Vector3(...c.hands[side])), `${what} ${side}: the grip`).toBeLessThan(0.002);
        }
        expect(c.feet.L.heel[0], `${what}: the left foot is on the left`).toBeGreaterThan(c.feet.R.heel[0]);
        if (on === 'saddle') {
          // in the stirrups, off the ground, one each side of the mount
          for (const side of SIDES) {
            expect(c.feet[side].ball[1], what).toBeGreaterThan(0.1 * K);
            expect(c.feet[side].ball[1], what).toBeLessThan(c.seat[1] - 0.15 * K);
            expect(Math.abs(c.feet[side].ball[0]), what).toBeGreaterThan(c.girth! / 2);
          }
          expect(c.feet.L.ball[1], what).toBeCloseTo(c.feet.R.ball[1], 3);
        } else {
          // the left foot flat on the floor, the right one out on its heel or on the pedal
          expect(c.feet.L.heel[1], what).toBeCloseTo(0, 3);
          expect(c.feet.L.ball[1], what).toBeCloseTo(0, 3);
          expect(c.feet.R.heel[1], what).toBeGreaterThanOrEqual(0);
          expect(c.feet.R.heel[1], what).toBeLessThan(0.05 * K);
          expect(c.feet.R.ball[2], what).toBeGreaterThan(c.feet.L.ball[2]);
        }
        if (on === 'ground') {
          expect(c.seat[1], what).toBe(0);
          for (const side of SIDES) {
            expect(c.hands[side][1], `${what} ${side}: the floor under the palm`).toBe(0);
            expect(Math.abs(grip(f, side).y), `${what} ${side}: and the palm near it`).toBeLessThan(0.11 * K);
            expect(c.hands[side][2], `${what} ${side}: behind the hips`).toBeLessThan(c.seat[2]);
          }
        }
      }
    });
  });

  it('fits a wheel to both hands all the way round the loop', () => {
    everyone((f, who) => {
      const K = f.rig.K;
      const c = f.contacts('Drive')!;
      const w = c.wheel!;
      expect(Math.abs(w.at[0]), `${who}: on the middle line`).toBeLessThan(0.005);
      expect(w.at[1], `${who}: above the lap`).toBeGreaterThan(c.seat[1] + 0.25 * K);
      expect(w.at[2], `${who}: before the driver`).toBeGreaterThan(c.seat[2] + 0.3 * K);
      expect(w.radius, who).toBeGreaterThan(0.05);
      expect(w.radius, who).toBeLessThan(0.15);
      const turn = [Infinity, -Infinity];
      for (let i = 0; i < 24; i++) {
        put(f, 'Drive', (i / 24) * CLIP_INFO.Drive.duration);
        for (const side of SIDES) {
          const g = grip(f, side);
          expect(Math.abs(Math.hypot(g.x - w.at[0], g.y - w.at[1]) - w.radius), `${who} ${side} at ${i}/24: on the rim`).toBeLessThan(0.015);
          expect(Math.abs(g.z - w.at[2]), `${who} ${side} at ${i}/24: in the wheel's plane`).toBeLessThan(0.01);
          expect(Math.sign(g.x - w.at[0]), `${who} ${side}: on its own side`).toBe(side === 'L' ? 1 : -1);
        }
        const a = Math.atan2(grip(f, 'L').y - w.at[1], grip(f, 'L').x - w.at[0]);
        turn[0] = Math.min(turn[0], a);
        turn[1] = Math.max(turn[1], a);
      }
      expect(turn[1] - turn[0], `${who}: the wheel is turned`).toBeGreaterThan(0.6);
    });
  });

  it('puts a saddle under the trunk and between the knees, and says how far it goes up and down', () => {
    everyone((f, who) => {
      const K = f.rig.K;
      const c = f.contacts('Ride')!;
      // (the middle of the body alone: the tops of the thighs beside it go with the legs, down the mount's flanks)
      const crotch = (time: number) => lowest(skinIn(f, 'Ride', time).filter((p) => Math.abs(p.x) < 0.025 * K && Math.abs(p.z - c.seat[2]) < 0.2 * K));
      const lows = Array.from({ length: 14 }, (_, i) => crotch((i / 14) * CLIP_INFO.Ride.duration));
      expect(Math.abs(lows[0] - c.seat[1]), `${who}: the saddle against the skin`).toBeLessThan(0.025);
      expect(Math.abs((Math.max(...lows) - Math.min(...lows)) / 2 - c.bounce!), `${who}: up and down`).toBeLessThan(0.004);
      expect(c.bounce!, who).toBeGreaterThan(0.01);
      // the legs round the knees stand clear of a back this wide, and leave little more room than that
      const skin = skinIn(f, 'Ride');
      const inner = SIDES.map((side) => {
        const name = side === 'L' ? 'Left' : 'Right';
        const knee = bone(f, `${name}LowerLeg`);
        const reach = 0.2 * knee.distanceTo(bone(f, `${name}UpperLeg`));
        return skin.filter((p) => p.distanceTo(knee) < reach).reduce((x, p) => Math.min(x, Math.abs(p.x)), Infinity);
      });
      const room = inner[0] + inner[1];
      expect(room - c.girth!, `${who}: the knees clear of the mount`).toBeGreaterThan(-0.01);
      expect(room - c.girth!, `${who}: and close to it`).toBeLessThan(0.05);
      expect(c.girth!, who).toBeLessThan(bone(f, 'LeftLowerLeg').x - bone(f, 'RightLowerLeg').x);
    });
  });

  it('comes from the bare body alone, the same every time, and grows with it', () => {
    const of = (config: FlexoidConfig) => {
      const f = new Flexoid(config, { faceResolution: 64 });
      const all = Object.fromEntries(SITS.map((n) => [n, f.contacts(n)!]));
      f.dispose();
      return all;
    };
    const bare = of({});
    expect(of({}), 'twice the same').toEqual(bare);
    expect(of({ parts: PRESETS.Knight.parts, colors: { skin: '#70442b' } }), 'clothes and colours change nothing').toEqual(bare);
    const child = of({ age: 'child' });
    expect(child.Sit.seat[1]).toBeLessThan(bare.Sit.seat[1] - 0.08);
    expect(child.Sit.depth!).toBeLessThan(bare.Sit.depth!);
    expect(child.Ride.seat[1]).toBeLessThan(bare.Ride.seat[1] - 0.1);
    expect(child.Ride.girth!).toBeLessThan(bare.Ride.girth!);
    expect(child.Drive.wheel!.at[1]).toBeLessThan(bare.Drive.wheel!.at[1] - 0.1);
    // every number is one, on bodies of every sort
    const numbers = (v: unknown): number[] => (typeof v === 'number' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(numbers) : []);
    for (const config of [{ body: BODIES.largest }, { body: BODIES.smallest }, ...[11, 12, 13, 14].map((seed) => randomPerson(seed))]) {
      const all = numbers(of(config));
      expect(all.length).toBeGreaterThan(80);
      expect(all.every(Number.isFinite), JSON.stringify(config.body ?? config)).toBe(true);
    }
  });

  it('travels with the exported file', async () => {
    const f = new Flexoid(PRESETS.Farmer, { faceResolution: 64 });
    const names: ClipName[] = [...SITS, 'Walk'];
    const glb = await exportGLB(f, { animations: names });
    const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, new DataView(glb).getUint32(12, true))));
    for (const [i, name] of names.entries()) {
      const extras = json.animations[i].extras;
      expect(json.animations[i].name).toBe(name);
      expect(extras.seat, name).toEqual(CLIP_INFO[name].seat);
      expect(extras.contacts, name).toEqual(f.contacts(name) ?? undefined);
    }
    f.dispose();
  });
});

describe('gestures over a gait', () => {
  const snap = (f: Flexoid) => ({ hips: f.bones.Hips.position.clone(), q: Object.fromEntries(BONE_NAMES.map((b) => [b, f.bones[b].quaternion.clone()])) });
  /** Degrees between two turns. Not `angleTo`: an arc cosine near 1 makes 0.05 degrees out of rounding. */
  const angle = (a: Quaternion, b: Quaternion) => {
    const d = a.clone().normalize().invert().multiply(b.clone().normalize());
    return (2 * Math.atan2(Math.hypot(d.x, d.y, d.z), Math.abs(d.w)) * 180) / Math.PI;
  };
  /** The pose with a clip at a time, and perhaps a gesture over it at a time of its own. */
  const pose = (f: Flexoid, base: ClipName, baseTime: number, over?: ClipName, overTime = 0) => {
    f.stop();
    f.play(base, { fade: 0 }).time = baseTime;
    if (over) f.gesture(over, { fade: 0 })!.time = overTime;
    f.update(0);
    return snap(f);
  };
  const PARTS = ['L', 'R', 'both', 'head', 'upper'] as const;

  it('names the clips whose arms and head read over a gait, and which of them', () => {
    const named = Flexoid.animations.filter((n) => CLIP_INFO[n].gesture);
    expect(named.length).toBe(143);
    for (const n of named) {
      expect(PARTS, n).toContain(CLIP_INFO[n].gesture);
      expect(CLIP_INFO[n].speed, `${n}: a gait is what is under a gesture, not one`).toBeUndefined();
      expect(CLIP_INFO[n].seat, n).toBeUndefined();
    }
    expect(CLIP_INFO.Wave.gesture).toBe('R');
    expect(CLIP_INFO.Phone.gesture).toBe('both');
    expect(CLIP_INFO.Nod.gesture).toBe('head');
    for (const n of ['Walk', 'Bow', 'Kick', 'Sit', 'Die', 'AimRifle', 'Punch'] as const) expect(CLIP_INFO[n].gesture, n).toBeUndefined();
    // a one-armed gesture leaves the other hand to the gait: nothing is held in it
    for (const n of named) if (CLIP_INFO[n].gesture === 'R') expect(CLIP_INFO[n].hands?.L, n).toBeUndefined();
    const f = new Flexoid({}, { faceResolution: 64 });
    expect(f.getClip('Wave').userData.gesture).toBe('R');
    expect(f.getClip('Walk').userData.gesture).toBeUndefined();
    f.dispose();
  });

  it('splits a clip into the arms and head, and the rest', () => {
    const f = new Flexoid({}, { faceResolution: 64 });
    const bone = (track: { name: string }) => track.name.slice(0, track.name.lastIndexOf('.'));
    for (const name of ['Wave', 'Chop', 'Walk'] as const) {
      const clip = f.getClip(name);
      for (const part of PARTS) {
        const up = upperBody(clip, part);
        const low = lowerBody(clip, part);
        const mine = new Set(gestureBones(part));
        expect(up.tracks.length + low.tracks.length, `${name} ${part}`).toBe(clip.tracks.length);
        expect(up.tracks.every((t) => mine.has(bone(t)) && clip.tracks.includes(t)), `${name} ${part}: its own bones, the clip's own tracks`).toBe(true);
        expect(low.tracks.every((t) => !mine.has(bone(t)) && clip.tracks.includes(t)), `${name} ${part}: the rest`).toBe(true);
        expect(up.tracks.map(bone).sort(), `${name} ${part}: all of them`).toEqual([...mine].filter((b) => clip.tracks.some((t) => bone(t) === b)).sort());
        expect(up.duration).toBe(clip.duration);
        expect(upperBody(clip, part), 'the same clip when asked again').toBe(up);
        expect(up.userData).toMatchObject({ of: name, part, duration: CLIP_INFO[name].duration });
      }
    }
    // the trunk, the hips, the legs and the cape are never a gesture's
    const all = gestureBones('both');
    for (const b of ['Root', 'Hips', 'Spine', 'Chest', 'LeftUpperLeg', 'RightFoot', 'Cape1']) expect(all, b).not.toContain(b);
    for (const b of ['Neck', 'Head', 'LeftShoulder', 'RightHand', 'LeftIndexDistal', 'RightGrip']) expect(all, b).toContain(b);
    // (what hangs from the head goes with it, on both sides)
    const onHead = HANG_BONES.filter((b) => /Tail|Earring/.test(b));
    expect(gestureBones('R').filter((b) => b.startsWith('Left')).sort()).toEqual(['LeftEarring', 'LeftTail']);
    expect(gestureBones('head')).toEqual(['Neck', 'Head', ...onHead]);
    expect(gestureBones('L').length).toBe(gestureBones('R').length);
    // by default a clip is split as it says itself, and a tool's grip track goes with its hand
    expect(upperBody(f.getClip('Wave'))).toBe(upperBody(f.getClip('Wave'), 'R'));
    expect(upperBody(f.getClip('Walk'))).toBe(upperBody(f.getClip('Walk'), 'both'));
    expect(upperBody(f.getClip('Chop'), 'both').tracks.some((t) => bone(t) === 'RightGrip')).toBe(true);
    expect(lowerBody(f.getClip('Walk')).tracks.some((t) => t.name === 'Hips.position')).toBe(true);
    f.dispose();
  });

  it('lays a wave over a walk: the legs and the trunk are the walk\'s, the arm and the head the wave\'s', () => {
    const f = new Flexoid({}, { faceResolution: 64 });
    const cases: [ClipName, number, ClipName, number][] = [['Walk', 0.3, 'Wave', 1.0], ['Run', 0.2, 'Phone', 1.3], ['Sneak', 0.5, 'Nod', 0.6], ['Walk', 0.8, 'Read', 2], ['StrafeLeft', 0.3, 'AimPistol', 1]];
    for (const [base, baseTime, over, overTime] of cases) {
      const what = `${over} over ${base}`;
      const under = pose(f, base, baseTime);
      const alone = pose(f, over, overTime);
      const both = pose(f, base, baseTime, over, overTime);
      expect(f.gesturing, what).toBe(over);
      const mine = new Set(gestureBones(CLIP_INFO[over].gesture));
      expect(both.hips.distanceTo(under.hips), `${what}: the hips`).toBeLessThan(1e-6);
      for (const b of BONE_NAMES) expect(angle(both.q[b], (mine.has(b) ? alone : under).q[b]), `${what}: ${b}`).toBeLessThan(0.05);
      // and it is not the same thing either way
      expect(angle(alone.q.RightUpperLeg, under.q.RightUpperLeg) + angle(alone.q.Spine, under.q.Spine), `${what}: the two differ below`).toBeGreaterThan(3);
    }
    // a part of one's own choosing: the whole of both arms for a wave, or only the head
    const under = pose(f, 'Walk', 0.3);
    const alone = pose(f, 'Wave', 1.0);
    f.stop();
    f.play('Walk', { fade: 0 }).time = 0.3;
    f.gesture('Wave', { fade: 0, part: 'both' })!.time = 1.0;
    f.update(0);
    expect(angle(f.bones.LeftUpperArm.quaternion, alone.q.LeftUpperArm)).toBeLessThan(0.05);
    expect(angle(alone.q.LeftUpperArm, under.q.LeftUpperArm)).toBeGreaterThan(10);
    f.dispose();
  });

  it('comes in and goes out without a jerk, and the legs never notice', () => {
    const f = new Flexoid({}, { faceResolution: 64 });
    const twin = new Flexoid({}, { faceResolution: 64 });
    const DT = 1 / 60;
    const hand = (x: Flexoid) => x.bones.RightHand.getWorldPosition(new Vector3());
    const step = () => {
      f.update(DT);
      twin.update(DT);
      f.object.updateMatrixWorld(true);
      twin.object.updateMatrixWorld(true);
    };
    f.play('Walk', { fade: 0 });
    twin.play('Walk', { fade: 0 });
    for (let i = 0; i < 20; i++) step();
    f.gesture('Wave', { loop: false });
    expect(f.gesturing).toBe('Wave');
    let last = hand(f);
    let furthest = 0;
    let jerk = 0;
    const frames = Math.round((CLIP_INFO.Wave.duration + 0.5) / DT);
    for (let i = 0; i < frames; i++) {
      step();
      const now = hand(f);
      jerk = Math.max(jerk, now.distanceTo(last));
      furthest = Math.max(furthest, now.distanceTo(hand(twin)));
      last = now;
      for (const b of ['Hips', 'Spine', 'Chest', 'LeftUpperLeg', 'RightLowerLeg', 'LeftFoot', 'LeftUpperArm', 'LeftHand'] as const) {
        expect(angle(f.bones[b].quaternion, twin.bones[b].quaternion), `${b} at frame ${i}`).toBeLessThan(0.05);
      }
      // a sixtieth of a second in, the arm has barely left the walk; a quarter of a second in, it is the wave's
      if (i === 0) expect(now.distanceTo(hand(twin)), 'starts from the walk').toBeLessThan(0.02);
      if (i === 30) expect(now.distanceTo(hand(twin)), 'the arm is up').toBeGreaterThan(0.3);
    }
    expect(furthest, 'the hand went up to wave').toBeGreaterThan(0.6);
    // the hand goes 11 cm a frame in the wave by itself and 4 in the walk; dropped in without a fade it jumps 30
    expect(jerk, 'no jump from one frame to the next').toBeLessThan(0.16);
    // it did not loop, so it has let go by itself and the arm is the walk's again
    expect(f.gesturing).toBeNull();
    expect(hand(f).distanceTo(hand(twin))).toBeLessThan(1e-4);
    for (const b of BONE_NAMES) expect(angle(f.bones[b].quaternion, twin.bones[b].quaternion), b).toBeLessThan(0.01);
    // a pose held to its last frame starts to let go a fade before its end, so as to be gone as it ends
    f.gesture('Guard', { loop: false });
    const end = Math.round(CLIP_INFO.Guard.duration / DT);
    for (let i = 0; i <= end; i++) {
      step();
      if (i === end >> 1) expect(hand(f).distanceTo(hand(twin)), 'fists up half way through').toBeGreaterThan(0.3);
    }
    expect(f.gesturing).toBeNull();
    expect(hand(f).distanceTo(hand(twin)), 'and down again as the clip ends').toBeLessThan(0.01);
    f.dispose();
    twin.dispose();
  });

  it('stays through a change of gait and a change of body, and ends when told', () => {
    const f = new Flexoid({}, { faceResolution: 64 });
    const run = (seconds: number) => {
      for (let i = 0; i < Math.round(seconds * 60); i++) f.update(1 / 60);
    };
    f.play('Walk', { fade: 0 });
    const talk = f.gesture('Talk')!;
    run(CLIP_INFO.Talk.duration * 2 + 0.5);
    expect(f.gesturing, 'a loop goes on').toBe('Talk');
    f.play('Run');
    run(0.5);
    expect(f.gesturing, 'a new gait leaves it').toBe('Talk');
    const alone = pose(new Flexoid({}, { faceResolution: 64 }), 'Talk', talk.time);
    expect(angle(f.bones.RightLowerArm.quaternion, alone.q.RightLowerArm)).toBeLessThan(0.05);
    // another gesture takes its place
    f.gesture('Guard');
    expect(f.gesturing).toBe('Guard');
    run(0.5);
    expect(talk.isRunning(), 'the first has let go').toBe(false);
    // a body of other proportions: the gesture is still there, where it was
    const guard = f.gesture('Guard', { fade: 0 })!;
    run(0.4);
    const t = guard.time;
    f.setBody({ height: 1.5, armLength: 1.1 });
    expect(f.gesturing).toBe('Guard');
    f.update(0);
    const again = pose(new Flexoid({ body: { height: 1.5, armLength: 1.1 } }, { faceResolution: 64 }), 'Guard', t);
    expect(angle(f.bones.LeftLowerArm.quaternion, again.q.LeftLowerArm)).toBeLessThan(0.05);
    // told to end, it gives the arms back to the gait
    f.gesture(null);
    expect(f.gesturing).toBeNull();
    run(0.3);
    const under = snap(f);
    const base = pose(new Flexoid({ body: { height: 1.5, armLength: 1.1 } }, { faceResolution: 64 }), 'Run', f.mixer.existingAction(f.getClip('Run'))!.time);
    for (const b of BONE_NAMES) expect(angle(under.q[b], base.q[b]), `${b}: the run's again`).toBeLessThan(0.05);
    // and stop() ends everything: the T-pose
    f.gesture('Wave', { fade: 0 });
    f.update(0.1);
    f.stop();
    expect(f.gesturing).toBeNull();
    f.update(0.1);
    for (const b of BONE_NAMES) expect(angle(f.bones[b].quaternion, new Quaternion()), b).toBeLessThan(1e-3);
    // with nothing under it, a gesture plays over the pose the body is in
    f.gesture('Salute', { fade: 0 })!.time = 1;
    f.update(0);
    expect(angle(f.bones.RightUpperArm.quaternion, new Quaternion())).toBeGreaterThan(20);
    expect(angle(f.bones.LeftUpperLeg.quaternion, new Quaternion())).toBeLessThan(1e-3);
    f.dispose();
  });

  it('holds a gesture at the moment asked for until it is let go', () => {
    const f = new Flexoid({}, { faceResolution: 64 });
    f.play('Idle', { fade: 0 });
    const salute = f.gesture('Salute', { fade: 0, hold: 0.8 })!;
    // long past its own length, it is still there, at that moment of it, the hand up
    for (let i = 0; i < Math.round((CLIP_INFO.Salute.duration + 2) * 60); i++) f.update(1 / 60);
    expect(f.gesturing).toBe('Salute');
    expect(salute.time).toBeCloseTo(0.8, 5);
    const hand = () => f.getBone('RightHand').getWorldPosition(new Vector3()).y;
    const up = hand();
    expect(up).toBeGreaterThan(1.3);
    // let go, it plays out from there (the arm comes down the way the clip takes it down), and then it is over
    f.gesture(null);
    for (let i = 0; i < 30; i++) f.update(1 / 60);
    expect(f.gesturing).toBe('Salute');
    expect(salute.time).toBeCloseTo(1.3, 1);
    for (let i = 0; i < 90; i++) f.update(1 / 60);
    expect(f.gesturing).toBeNull();
    expect(hand()).toBeLessThan(up - 0.3);
    // dropped with no fade, a held one is gone at once
    f.gesture('Salute', { fade: 0, hold: 0.8 });
    for (let i = 0; i < 120; i++) f.update(1 / 60);
    f.gesture(null, { fade: 0 });
    expect(f.gesturing).toBeNull();
    f.update(1 / 60);
    expect(hand()).toBeLessThan(up - 0.3);
    // without it, the same gesture is over when it has played
    f.gesture('Salute', { fade: 0 });
    for (let i = 0; i < Math.round((CLIP_INFO.Salute.duration + 1) * 60); i++) f.update(1 / 60);
    expect(f.gesturing).toBeNull();
    f.dispose();
  });

  it('tells a game the moments of the arms it plays, and leaves the footfalls to the gait', () => {
    const f = new Flexoid({}, { faceResolution: 64 });
    const heard: string[] = [];
    f.onMark = (m, clip) => heard.push(`${clip} ${m.kind} ${m.bone}`);
    f.play('Walk', { fade: 0 });
    f.gesture('Throw', { fade: 0 });
    for (let i = 0; i < Math.round(CLIP_INFO.Throw.duration * 60) + 6; i++) f.update(1 / 60);
    expect(heard.filter((h) => h.startsWith('Throw'))).toEqual(['Throw launch RightHand']);
    expect(heard.filter((h) => h.startsWith('Walk')).slice(0, 3)).toEqual(['Walk step LeftFoot', 'Walk step RightFoot', 'Walk step LeftFoot']);
    f.dispose();
  });

  it('works on any mixer, and a file says which clips are gestures', async () => {
    const f = new Flexoid(PRESETS.Farmer, { faceResolution: 64 });
    // a game's own mixer on the same bones, playing clips as a loaded file has them: by bone name
    const mixer = new AnimationMixer(f.object);
    const walk = bakeClip('Walk', f.rig);
    const wave = bakeClip('Wave', f.rig);
    const base = mixer.clipAction(walk);
    base.play();
    base.time = 0.3;
    const gestures = new Gestures(mixer);
    expect(gestures.current).toBeNull();
    const action = gestures.play(wave, { fade: 0 });
    action.time = 1.0;
    expect(gestures.current).toMatchObject({ clip: wave, part: 'R' });
    // (what is handed back is the arm's own action: the head has one of its own, kept in time with it)
    expect(action.getClip().userData).toMatchObject({ of: 'Wave', part: 'R' });
    expect(action.getClip().tracks.length).toBeLessThan(upperBody(wave, 'R').tracks.length);
    gestures.update(0);
    mixer.update(0);
    const both = snap(f);
    mixer.stopAllAction();
    const under = pose(f, 'Walk', 0.3);
    const alone = pose(f, 'Wave', 1.0);
    f.stop();
    const mine = new Set(gestureBones('R'));
    for (const b of BONE_NAMES) expect(angle(both.q[b], (mine.has(b) ? alone : under).q[b]), b).toBeLessThan(0.05);
    // let go at once
    base.play();
    gestures.play(wave, { fade: 0 });
    gestures.stop(0);
    expect(gestures.current).toBeNull();
    expect(mixer.clipAction(upperBody(wave)).isRunning()).toBe(false);
    mixer.stopAllAction();
    const glb = await exportGLB(f, { animations: ['Walk', 'Wave', 'Nod'] });
    const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, new DataView(glb).getUint32(12, true))));
    expect(json.animations.map((a: { extras: { gesture?: string } }) => a.extras.gesture)).toEqual([undefined, 'R', 'head']);
    // in the file a track is a channel on a node: every bone a gesture takes over is a node of that name
    const nodes = new Set(json.nodes.map((n: { name: string }) => n.name));
    for (const b of gestureBones('both')) expect(nodes.has(b), b).toBe(true);
    f.dispose();
  });
});

describe('a hand taken to a point', () => {
  it('puts the grip point there over a clip, keeps the turn of the hand and the side of the elbow, and gives the arm back', () => {
    const f = new Flexoid(PRESETS.Outlaw);
    f.play('Handshake');
    f.update(1);
    f.object.updateMatrixWorld(true);
    const grip = () => f.grips.R.getWorldPosition(new Vector3());
    const local = () => (['RightUpperArm', 'RightLowerArm', 'RightHand'] as const).map((n) => f.getBone(n).quaternion.clone());
    const clip = local(), was = grip(), turn = f.getBone('RightHand').getWorldQuaternion(new Quaternion());
    const elbow = f.getBone('RightLowerArm').getWorldPosition(new Vector3());
    const to = was.clone().add(new Vector3(0.06, 0.1, -0.08));
    expect(reachTo(f, 'R', to)).toBeLessThan(1e-4);
    expect(grip().distanceTo(to)).toBeLessThan(1e-4);
    expect(f.getBone('RightHand').getWorldQuaternion(new Quaternion()).angleTo(turn)).toBeLessThan(1e-4);
    expect(f.getBone('RightLowerArm').getWorldPosition(new Vector3()).distanceTo(elbow), 'the elbow goes along, not round').toBeLessThan(0.12);
    // drawn in close, the elbow folds as an elbow does: about its hinge, and down and back, not up in front of the hand
    const near = was.clone().add(new Vector3(0, 0, -0.25).applyQuaternion(f.object.quaternion));
    expect(reachTo(f, 'R', near)).toBeLessThan(1e-4);
    const fold = f.getBone('RightLowerArm').quaternion;
    expect(Math.hypot(fold.x, fold.z), 'a hinge').toBeLessThan(1e-6);
    expect(Math.abs(fold.y)).toBeGreaterThan(0.3);
    const at = f.getBone('RightLowerArm').getWorldPosition(new Vector3());
    expect(at.z, 'behind the hand').toBeLessThan(f.getBone('RightHand').getWorldPosition(new Vector3()).z);
    expect(at.y, 'under the shoulder').toBeLessThan(f.getBone('RightUpperArm').getWorldPosition(new Vector3()).y - 0.1 * f.rig.K);
    // drawn in further the wrist would be in the chest: the hand stops short of it, and the distance left is told
    expect(reachTo(f, 'R', was.clone().add(new Vector3(0, 0, -0.38).applyQuaternion(f.object.quaternion)))).toBeGreaterThan(0.02);
    // on a clip that stands still the mixer writes nothing: part of the way stays part of the way, frame after frame
    for (let i = 0; i < 4; i++) {
      f.update(0);
      reachTo(f, 'R', to, 0.5);
      expect(grip().distanceTo(was.clone().lerp(to, 0.5))).toBeLessThan(1e-4);
    }
    // out of reach: a straight arm toward it, and the distance left told
    const far = was.clone().add(new Vector3(0, 0, 3).applyQuaternion(f.object.quaternion));
    expect(reachTo(f, 'R', far)).toBeGreaterThan(2);
    reachEnd(f, 'R');
    // (the same numbers, not the same turn: `angleTo` of a quaternion a hair off unit length with itself is not 0)
    const off = (q: Quaternion, r: Quaternion) => Math.hypot(q.x - r.x, q.y - r.y, q.z - r.z, q.w - r.w);
    local().forEach((q, i) => expect(off(q, clip[i])).toBeLessThan(1e-6));
    // once the clip moves on, the arm is the clip's again: as on a figure that never reached
    reachTo(f, 'R', to);
    f.update(0.2);
    reachEnd(f, 'R');
    const g = new Flexoid(PRESETS.Outlaw);
    g.play('Handshake');
    g.update(1);
    g.update(0.2);
    const plain = (['RightUpperArm', 'RightLowerArm', 'RightHand'] as const).map((n) => g.getBone(n).quaternion);
    local().forEach((q, i) => expect(off(q, plain[i])).toBeLessThan(1e-6));
  });
});

describe('what a clip brings about in someone else', () => {
  it('says for every clip what a second flexoid can do to it, timed to the moments of both', () => {
    const when = (name: ClipName, ...kinds: string[]) => CLIP_INFO[name].marks?.find((m) => kinds.includes(m.kind))?.t;
    for (const name of Flexoid.animations) expect(RESPONSES[name], `${name}: looked at, even if it takes nobody else`).toBeInstanceOf(Array);
    expect(LEADS.length).toBeGreaterThan(30);
    for (const lead of LEADS)
      for (const r of RESPONSES[lead]) {
        const what = `${lead} → ${r.clip}`;
        expect(Flexoid.animations, what).toContain(r.clip);
        expect(r.clip, what).not.toBe('TPose');
        expect(r.apart, what).toBeGreaterThan(0.4);
        expect(Number.isFinite(r.after), what).toBe(true);
        if (r.as !== 'struck') continue;
        // the blow and the blow taken are the same moment
        expect(when(lead, 'strike', 'launch'), `${what}: a blow`).toBeDefined();
        expect(when(r.clip, 'struck'), `${what}: a blow taken`).toBeDefined();
        expect(r.after + when(r.clip, 'struck')!, what).toBeCloseTo(when(lead, 'strike', 'launch')!, 6);
      }
    // every blow of a fight can land, and can come to nothing
    for (const name of Flexoid.animations) {
      if (CLIP_INFO[name].group !== 'Fight' || when(name, 'strike') === undefined) continue;
      expect(RESPONSES[name].some((r) => r.as === 'struck'), `${name}: lands`).toBe(true);
      expect(RESPONSES[name].some((r) => r.as === 'guard' || r.as === 'evade'), `${name}: kept off or got away from`).toBe(true);
    }
    expect(RESPONSES.Punch.filter((r) => r.as === 'struck').map((r) => r.at).sort()).toEqual(['Chest', 'Chest', 'Head', 'Head', 'Hips']);
    // the hand that takes is there when the hand that gives lets go
    expect(RESPONSES.Give.find((r) => r.clip === 'Take')!.after).toBeCloseTo(0.6, 6);
    expect(RESPONSES.Handshake[0]).toMatchObject({ clip: 'Handshake', as: 'join', after: 0 });
    expect(RESPONSES.Idle).toEqual([]);
  });
});

describe('a body with weight', () => {
  it('knows where the weight is, how a thrown body flies and how a stopped limb settles', () => {
    const f = new Flexoid();
    f.object.updateMatrixWorld(true);
    const at = new Vector3();
    const c = massCentre((b) => f.bones[b].getWorldPosition(at).clone());
    // standing in the T-pose: on the midline, over the feet, a little above the hip joints
    expect(Math.abs(c.x)).toBeLessThan(0.005);
    expect(Math.abs(c.z)).toBeLessThan(0.06);
    expect(c.y / f.rig.K).toBeGreaterThan(0.95);
    expect(c.y / f.rig.K).toBeLessThan(1.15);
    // half a second in the air is 31 cm up, whatever the clip would like
    expect(rise(0.5) * LEG).toBeCloseTo((GRAVITY * 0.25) / 8, 6);
    expect(flight(0.25, 0, 0.5, 0, 0)).toBeCloseTo(rise(0.5), 6);
    expect(flight(0, 0, 0.5, 0.1, 0.3)).toBeCloseTo(0.1, 6);
    expect(flight(0.5, 0, 0.5, 0.1, 0.3)).toBeCloseTo(0.3, 6);
    // falling all the way, at 1 g
    const h = 1e-3;
    expect(((flight(0.3 + h, 0, 0.5, 0, 0) + flight(0.3 - h, 0, 0.5, 0, 0) - 2 * flight(0.3, 0, 0.5, 0, 0)) / (h * h)) * LEG).toBeCloseTo(-GRAVITY, 3);
    const stops = (t: number) => FLEXOID.settle(t);
    expect(stops(0)).toBe(0);
    expect(Math.abs(stops(0.1))).toBeGreaterThan(0.3);
    expect(Math.abs(stops(1.5))).toBeLessThan(0.01);
    expect(late((t) => t * 2, 0.1)(0.5)).toBeCloseTo(0.8, 6);
    f.dispose();
  });

  // every clip is held to what a body can do: the list of faults says in words what it could not
  for (const group of CLIP_GROUPS)
    it(`moves as a body with weight can: ${group}`, () => {
      const f = new Flexoid();
      for (const name of Flexoid.animations) if (name !== 'TPose' && CLIP_INFO[name].group === group) expect(weightFaults(f, name), name).toEqual([]);
      f.dispose();
    });

  it('lets what hangs come round with its loop, also where it is thrown from side to side', () => {
    const f = new Flexoid();
    // (left to itself the front of a belt hangs on one side on one round of these and on the other on the next, and so does a tail in the third)
    for (const name of ['RunAheadRight', 'RunRight', 'FireRifle'] as const) {
      const { tracks, duration } = f.play(name).getClip();
      for (const bone of HANG_BONES) {
        const t = tracks.find((o) => o.name === `${bone}.quaternion`), n = t?.times.length ?? 0;
        if (!t || n < 2) continue;
        const [a, b] = [n - 2, n - 1].map((i) => new Quaternion().fromArray(t.values, i * 4));
        expect(a.angleTo(b) / (t.times[n - 1] - t.times[n - 2]), `${name}: ${bone} at ${duration} s`).toBeLessThan(20);
      }
    }
    f.dispose();
  });

  it('excuses only clips that something else holds up, and says what', () => {
    for (const [name, why] of Object.entries(HELD_UP)) {
      expect(Flexoid.animations, name).toContain(name);
      expect(why.length, name).toBeGreaterThan(3);
    }
    expect(HELD_UP.Idle).toBeUndefined();
    expect(HELD_UP.Run).toBeUndefined();
    // a run is a row of leaps: both feet are off the ground in every step, and it comes down no faster than it may
    const f = new Flexoid();
    const run = clipMotion(f, 'Run');
    expect(run.worst.air).toBeGreaterThan(0.05);
    expect(run.worst.fall).toBeLessThan(LIMITS.fall * GRAVITY);
    expect(clipMotion(f, 'Walk').worst.air).toBe(0);
    f.dispose();
  });
});

describe('getting about', () => {
  it('gives the old and the heavy a shorter stride, and says so in the baked clip', () => {
    const adult = new Flexoid(), elder = new Flexoid({ age: 'elder' }), heavy = new Flexoid({ build: 'heavy' });
    expect(mannerOf(adult.rig.params)).toEqual({ old: 0, heavy: 0, young: 0 });
    expect(mannerOf(elder.rig.params).old).toBeGreaterThan(0.6);
    expect(mannerOf(heavy.rig.params).heavy).toBeGreaterThan(0.8);
    expect(mannerOf(new Flexoid({ age: 'child' }).rig.params).young).toBeGreaterThan(0.8);
    for (const gait of ['Walk', 'Jog', 'Run', 'Sprint'] as const) {
      expect(adult.getClip(gait).userData.speed).toBeCloseTo(CLIP_INFO[gait].speed!, 6);
      expect(elder.getClip(gait).userData.speed).toBeLessThan(CLIP_INFO[gait].speed! * 0.9);
      expect(heavy.getClip(gait).userData.speed).toBeLessThan(CLIP_INFO[gait].speed! * 0.95);
    }
    // and the feet do not slide at the speed the clip gives, on any of them
    for (const f of [elder, heavy]) expect(weightFaults(f, 'Walk')).toEqual([]);
  });

  it('goes from a stroll to a sprint in step, and leaps out of a run and back into it', () => {
    const f = new Flexoid(), go = new Locomotion(f);
    const step = (want: number, time: number) => {
      for (let t = 0; t < time; t += 1 / 60) (go.update(1 / 60, want), f.update(1 / 60));
    };
    step(0, 0.2);
    expect(go.clip).toBe('Idle');
    expect(go.speed).toBe(0);
    const seen = new Set<string>();
    // the speed it gives is the speed asked for, through every gait
    for (let want = 0.8; want <= 5.6; want += 0.2) {
      step(want, 0.3);
      seen.add(go.clip);
      expect(Math.abs(go.speed - want)).toBeLessThan(0.02);
    }
    expect([...seen]).toEqual(['Saunter', 'Walk', 'Stride', 'Jog', 'Run', 'Dash']);
    // a leap out of the run: off the ground within a third of a second, and the run again in under a second and a half
    step(3.5, 1);
    expect(go.clip).toBe('Run');
    go.leap();
    let up = -1, back = -1;
    for (let t = 0; t < 2 && back < 0; t += 1 / 60) {
      go.update(1 / 60, 3.5);
      f.update(1 / 60);
      if (go.airborne && up < 0) up = t;
      if (up >= 0 && !go.busy) back = t;
    }
    expect(up).toBeGreaterThan(0);
    expect(up).toBeLessThan(0.4);
    expect(back).toBeGreaterThan(up + 0.3);
    expect(back).toBeLessThan(1.5);
    expect(go.clip).toBe('Run');
    // standing, it is the jump on the spot
    step(0, 0.5);
    go.leap();
    step(0, 0.1);
    expect(go.clip).toBe('Jump');
    expect(go.speed).toBe(0);
  });

  it('a leap that has further to fly is up for as long as that takes at the speed it goes, and as much higher as that asks', () => {
    const f = new Flexoid(), go = new Locomotion(f, { top: 'sprint' }), DT = 1 / 120;
    const fly = (far?: (air: number) => number) => {
      for (let t = 0; t < 1.5; t += DT) (go.update(DT, 6.8), f.update(DT));
      expect(go.clip).toBe('Sprint');
      const In = go.leapIn()!;
      go.leap(far?.(In.air));
      const hips = () => (f.object.updateMatrixWorld(true), f.bones.Hips.getWorldPosition(new Vector3()).y + go.rise);
      let t = 0, way = 0, low = NaN, rise = 0, drops = 0, was = 0, vy = 0, fast = 0, done = false;
      for (let i = 0; i < 360 && !done; i++) {
        const speed = go.update(DT, 6.8), y = (go.rise - was) / DT;
        f.update(DT);
        if (go.airborne) (t += DT), (way += speed * DT), (low = isNaN(low) ? hips() : low), (rise = Math.max(rise, hips() - low)), (fast = Math.max(fast, speed));
        if (go.airborne && y < 0 && vy < 0) drops = Math.max(drops, (vy - y) / DT);
        (was = go.rise), (vy = go.airborne ? y : 0);
        done = t > 0 && !go.busy;
      }
      expect(done).toBe(true);
      expect(go.rise).toBe(0);
      return { t, way, rise, fast, drops, In };
    };
    const own = fly(), far = fly((air) => 1.4 * air), most = fly((air) => 3 * air);
    // as its clip has it: as far as the gait leaps, and no higher than the clip
    expect(own.way).toBeGreaterThan(0.9 * own.In.air);
    expect(own.way).toBeLessThan(1.1 * own.In.air);
    // further: as far as asked, in as much longer, at the speed it ran
    expect(far.way / own.way).toBeGreaterThan(1.33);
    expect(far.way / own.way).toBeLessThan(1.47);
    expect(far.fast).toBeCloseTo(own.fast, 6);
    // and higher by what a thing thrown for that long goes over one thrown for the clip's time, coming down as one does
    expect(far.rise - own.rise).toBeGreaterThan((9.81 / 8) * (far.t ** 2 - own.t ** 2) - 0.05);
    expect(far.rise - own.rise).toBeLessThan((9.81 / 8) * (far.t ** 2 - own.t ** 2) + 0.05);
    expect(far.drops).toBeLessThan(9.81);
    // no further than a body throws itself
    expect(most.way).toBeGreaterThan(0.95 * most.In.most);
    expect(most.way).toBeLessThan(1.05 * most.In.most);
    expect(most.In.most / most.In.air).toBeCloseTo(1.6, 6);
  });

  it('is one movement from a creep to its fastest: the steps grow with the speed, no joint leaps, and the feet stay where they come down', () => {
    for (const top of ['leaps', 'sprint'] as const) {
      const f = new Flexoid(PRESETS.Scrapper, { faceResolution: 64 }), go = new Locomotion(f, { top }), DT = 1 / 60, K = f.rig.params.height / 1.75;
      const JOINTS = ['Hips', 'Chest', 'LeftUpperLeg', 'LeftLowerLeg', 'RightUpperLeg', 'RightLowerLeg', 'LeftUpperArm', 'RightUpperArm'] as const;
      const was = JOINTS.map(() => new Quaternion()), toe = [new Vector3(), new Vector3()], at = new Vector3();
      const steps: number[] = [];
      let slid = 0, n = 0;
      expect(go.most).toBeGreaterThan((top === 'leaps' ? 9 : 7) * K);
      for (let i = 0; i < 60 * 10; i++) {
        const speed = go.update(DT, (i / 600) * go.most);
        f.object.position.z += speed * DT;
        f.update(DT);
        f.object.updateMatrixWorld(true);
        JOINTS.forEach((b, k) => {
          const q = f.bones[b].quaternion, turned = (2 * Math.acos(Math.min(1, Math.abs(q.dot(was[k]))))) / DT / (Math.PI / 180);
          if (i) expect(turned, `${b} at ${speed.toFixed(1)} m/s`).toBeLessThan(700 + 260 * speed);
          was[k].copy(q);
        });
        (['LeftToes', 'RightToes'] as const).forEach((b, k) => {
          f.bones[b].getWorldPosition(at);
          if (i > 30 && at.y < 0.025 * K && toe[k].y < 0.025 * K) (slid += Math.abs(at.z - toe[k].z) / DT), n++;
          toe[k].copy(at);
        });
        const In = go.leapIn();
        if (In && i % 60 === 59) steps.push(In.step);
      }
      expect(slid / n).toBeLessThan(0.35);
      steps.forEach((s, i) => i && expect(s, `step ${i} of ${steps.map((x) => x.toFixed(2))}`).toBeGreaterThan(steps[i - 1] * 0.98));
      // four metres a step in leaps, a man's sprint otherwise
      if (top === 'leaps') expect(steps.at(-1)).toBeGreaterThan(3.8 * K);
      else expect(steps.at(-1)).toBeLessThan(2.6 * K);
      expect(go.clip).toBe(top === 'leaps' ? 'Soaring' : 'Sprint');
    }
  });

  it('jumps as high as it is told to at any speed, and goes on in step', () => {
    const f = new Flexoid(PRESETS.Scrapper, { faceResolution: 64 }), go = new Locomotion(f), DT = 1 / 120, K = f.rig.params.height / 1.75;
    const mass = () => massCentre((b) => f.bones[b].getWorldPosition(new Vector3())).y + go.rise, heard: string[] = [];
    f.onMark = (m) => heard.push(m.kind);
    for (const speed of [0, 0.7, 1.4, 3.7, 6.6, 8.6]) {
      for (const height of [0.25, 0.6, 1.2]) {
        for (let t = 0; t < 1.6; t += DT) (go.update(DT, speed * K), f.update(DT));
        heard.length = 0;
        go.jump(height * K);
        let up = 0, asked = 0, off = NaN, peak = -Infinity, back = false;
        for (let i = 0; i < 480 && !back; i++) {
          const v = go.update(DT, speed * K);
          f.update(DT);
          f.object.updateMatrixWorld(true);
          if (!go.airborne && !up) asked += DT;
          if (go.airborne) {
            const y = mass();
            if (!up) off = y;
            (up += DT), (peak = Math.max(peak, y));
          }
          if (speed) expect(v).toBeCloseTo(speed * K, 6);
          back = up > 0 && !go.busy;
        }
        const what = `${height} m at ${speed} m/s`;
        expect(back, what).toBe(true);
        // off the ground soon, up for as long as a thing thrown that high is, and that high
        expect(asked, what).toBeLessThan(speed === 0.7 ? 0.65 : 0.5);
        expect(Math.abs(up - Math.sqrt((8 * height) / 9.81)), what).toBeLessThan(speed ? 0.02 : 0.07);
        expect(Math.abs(peak - off - height * K), what).toBeLessThan(0.05);
        expect(heard.filter((k) => k === 'leap').length, what).toBe(1);
        expect(heard.filter((k) => k === 'land').length, what).toBe(1);
      }
    }
  });
});

describe('several gestures at once', () => {
  it('each has an arm of its own, the head goes with the last, and one that wants a taken arm sends the other away', async () => {
    const { gesturesClash } = await import('../src');
    const f = new Flexoid(PRESETS.Scrapper);
    const angle = (a: Quaternion, b: Quaternion) => ((d) => (2 * Math.atan2(Math.hypot(d.x, d.y, d.z), Math.abs(d.w)) * 180) / Math.PI)(a.clone().invert().multiply(b));
    const q = (b: 'LeftLowerArm' | 'RightLowerArm' | 'Head') => f.bones[b].quaternion.clone();
    const under = () => (f.stop(), (f.play('Walk', { fade: 0 }).time = 0.3));
    const alone = (name: ClipName, part: 'L' | 'R' | 'head', bone: Parameters<typeof q>[0]) => {
      under();
      f.gesture(name, { part, fade: 0, loop: true })!.time = 1;
      f.update(0);
      return q(bone);
    };
    const phone = alone('Phone', 'L', 'LeftLowerArm'), phoneHead = alone('Phone', 'L', 'Head'), wave = alone('Wave', 'R', 'RightLowerArm'), waveHead = alone('Wave', 'R', 'Head');
    const point = alone('Point', 'R', 'RightLowerArm'), nod = alone('Nod', 'head', 'Head');
    expect(angle(phoneHead, waveHead)).toBeGreaterThan(1);
    expect(angle(wave, point)).toBeGreaterThan(5);

    under();
    f.gesture('Phone', { part: 'L', fade: 0, loop: true })!.time = 1;
    f.gesture('Wave', { part: 'R', fade: 0, loop: true })!.time = 1;
    f.update(0);
    expect(f.gestures).toEqual(['Phone', 'Wave']);
    expect(f.gesturing).toBe('Wave');
    expect(angle(q('LeftLowerArm'), phone)).toBeLessThan(0.2);
    expect(angle(q('RightLowerArm'), wave)).toBeLessThan(0.2);
    expect(angle(q('Head'), waveHead)).toBeLessThan(0.2);
    // a nod over both: the arms stay, the head is the nod's
    f.gesture('Nod', { fade: 0, loop: true })!.time = 1;
    f.update(0);
    expect(f.gestures).toEqual(['Phone', 'Wave', 'Nod']);
    expect(angle(q('Head'), nod)).toBeLessThan(0.2);
    expect(angle(q('RightLowerArm'), wave)).toBeLessThan(0.2);
    // the nod ended: the head goes back to the wave
    f.gesture(null, { part: 'head', fade: 0 });
    f.update(0);
    expect(f.gestures).toEqual(['Phone', 'Wave']);
    expect(angle(q('Head'), waveHead)).toBeLessThan(0.2);
    // one that wants the right arm sends the wave away and leaves the phone
    f.gesture('Point', { part: 'R', fade: 0, loop: true })!.time = 1;
    f.update(0);
    expect(f.gestures).toEqual(['Phone', 'Point']);
    expect(angle(q('RightLowerArm'), point)).toBeLessThan(0.2);
    expect(angle(q('LeftLowerArm'), phone)).toBeLessThan(0.2);
    // let go by part, and of everything
    f.gesture(null, { part: 'R', fade: 0 });
    f.update(0);
    expect(f.gestures).toEqual(['Phone']);
    expect(angle(q('Head'), phoneHead)).toBeLessThan(0.2);
    f.gesture(null, { fade: 0 });
    expect(f.gestures).toEqual([]);
    expect(f.gesturing).toBeNull();

    expect(gesturesClash('L', 'R')).toBe(false);
    expect(gesturesClash('L', 'head')).toBe(false);
    expect(gesturesClash('L', 'both')).toBe(true);
    expect(gesturesClash('head', 'head')).toBe(true);
    expect(gesturesClash('upper', 'head')).toBe(true);
    f.dispose();
  });

  it('one comes in over another without the first one jumping', () => {
    const f = new Flexoid(PRESETS.Scrapper);
    f.play('Idle', { fade: 0 });
    f.gesture('Phone', { part: 'L', fade: 0, loop: true });
    for (let i = 0; i < 30; i++) f.update(1 / 60);
    const was = f.bones.LeftLowerArm.quaternion.clone(), head = f.bones.Head.quaternion.clone();
    f.gesture('Wave', { part: 'R', loop: true });
    f.update(1 / 60);
    // the left arm goes on as it was, and the head has only begun to go over to the wave
    expect(was.angleTo(f.bones.LeftLowerArm.quaternion)).toBeLessThan(0.03);
    expect(head.angleTo(f.bones.Head.quaternion)).toBeLessThan(0.05);
    f.dispose();
  });
});

describe('clips asked for one right after the other', () => {
  it('none leaps in, and all that went before are out when the last one is in', () => {
    const f = new Flexoid(PRESETS.Scrapper), hips = () => f.bones.Hips.position.clone();
    f.play('Idle', { fade: 0 });
    for (let i = 0; i < 20; i++) f.update(1 / 60);
    const idle = f.mixer.existingAction(f.getClip('Idle'))!;
    // a turn, a stance and a crouch in the same frame: the body is still where the first had it
    const was = hips();
    const a = f.play('TurnLeft', { fade: 0.25 }), b = f.play('Stand', { fade: 0.25 }), c = f.play('Crouch', { fade: 0.2 });
    f.update(0);
    expect(hips().distanceTo(was)).toBeLessThan(1e-4);
    let last = was, most = 0;
    for (let i = 0; i < 12; i++) {
      f.update(1 / 60);
      most = Math.max(most, hips().distanceTo(last));
      last = hips();
      // they have the whole of the body between them, no more and no less
      const sum = [idle, a, b, c].reduce((s, x) => s + (x.isRunning() ? x.getEffectiveWeight() : 0), 0);
      expect(sum).toBeCloseTo(1, 5);
    }
    // in the time the last one asked for, it is all there is
    expect(c.getEffectiveWeight()).toBe(1);
    for (const x of [idle, a, b]) expect(x.isRunning()).toBe(false);
    // (the hips go down into the crouch a little a frame, not at a stroke)
    expect(most).toBeLessThan(0.06);
    // one asked for again while it is going out comes back from as much as it still has
    f.play('Stand', { fade: 0.2 });
    for (let i = 0; i < 6; i++) f.update(1 / 60);
    const again = f.play('Crouch', { fade: 0.2 });
    f.update(0);
    expect(again.getEffectiveWeight()).toBeCloseTo(0.5, 1);
    f.dispose();
  });
});

describe('a shoulder under an arm turned far from where it was built', () => {
  const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
  const turned = (ahead: number, up: number, roll: number): Quaternion =>
    new Quaternion().setFromAxisAngle(Y, -ahead * DEG).multiply(new Quaternion().setFromAxisAngle(Z, up * DEG)).multiply(new Quaternion().setFromAxisAngle(X, roll * DEG));

  it('takes an arm\'s turn apart: where it points, and half of its turn about its own length', () => {
    const swing = new Quaternion(), half = new Quaternion(), other = new Quaternion(), otherHalf = new Quaternion();
    // hanging, held out and turned, overhead with the palm to the front and with the palms together, ahead, behind
    for (const [ahead, up, roll] of [[0, 0, 0], [0, -75, 15], [0, 0, -96], [0, 80, -90], [0, 90, -180], [30, 60, -150], [80, 10, -85], [-65, 20, 110]]) {
      const q = turned(ahead, up, roll), what = `${ahead}/${up}/${roll}`;
      armTurn(q, false, swing, half);
      expect(Math.abs(swing.x), `${what}: the first has no turn about the arm`).toBeLessThan(1e-9);
      expect(Math.abs(half.y) + Math.abs(half.z), `${what}: the second is nothing else`).toBe(0);
      expect(swing.clone().multiply(half).multiply(half).angleTo(q), `${what}: together they are the arm's`).toBeLessThan(1e-6);
      // counted from what an arm does there: the palm to the front overhead is a quarter turn, and half of that is taken
      expect(2 * Math.acos(Math.min(1, Math.abs(half.w))) / DEG, `${what}: half a turn that a shoulder makes`).toBeLessThan(100);
      // a right arm is the left one in a mirror
      armTurn(new Quaternion(q.x, -q.y, -q.z, q.w), true, other, otherHalf);
      expect(other.angleTo(new Quaternion(swing.x, -swing.y, -swing.z, swing.w)), `${what}: mirrored`).toBeLessThan(1e-6);
      expect(otherHalf.angleTo(half), `${what}: mirrored`).toBeLessThan(1e-6);
    }
    // overhead the palm to the front is the turn nearest by, whichever of its two names the rotation comes under
    armTurn(turned(0, 85, -90), false, swing, half);
    const same = turned(0, 85, -90);
    armTurn(same.set(-same.x, -same.y, -same.z, -same.w), false, other, otherHalf);
    expect(half.x).toBeCloseTo(-Math.sin(22.5 * DEG), 6);
    expect(otherHalf.x).toBeCloseTo(half.x, 6);
  });

  it('has the shoulder\'s bones in every clip, and never has them jump', () => {
    const f = new Flexoid();
    const sampled = (track: unknown) => (track as { createInterpolant(): { evaluate(t: number): number[] } }).createInterpolant();
    for (const name of ['Idle', 'Jump', 'Cheer', 'Hang', 'Mantle', 'Swim', 'Climb', 'Wave', 'Flex', 'Yawn', 'Hammer', 'Sprint', 'Dance'] as const) {
      const clip = f.getClip(name), track = (bone: string) => clip.tracks.find((t) => t.name === `${bone}.quaternion`)!;
      const a = new Quaternion(), b = new Quaternion(), swing = new Quaternion(), half = new Quaternion();
      for (const [cap, twist, arm] of TURN_BONES) {
        const caps = track(cap), halves = track(twist), arms = track(arm);
        expect(caps && halves, `${name}: ${cap} and ${twist} are baked`).toBeTruthy();
        // at each of the arm's keys they are what it makes them (to the degree or two by which a loop's end is eased into its start, and keys are thinned, bone by bone)
        const capAt = sampled(caps), halfAt = sampled(halves);
        for (let i = 0; i < arms.times.length; i++) {
          armTurn(a.fromArray(arms.values, i * 4), arm[0] === 'R', swing, half);
          expect(swing.angleTo(b.fromArray(capAt.evaluate(arms.times[i]))), `${name}: ${cap} at ${arms.times[i]}`).toBeLessThan(0.04);
          expect(half.angleTo(b.fromArray(halfAt.evaluate(arms.times[i]))), `${name}: ${twist} at ${arms.times[i]}`).toBeLessThan(0.04);
        }
        // A thirtieth of a second apart it is never far from where it was (the fastest is `Mantle`, where the arm turns over as
        // the body comes up on it: 35 degrees). But an arm taken right round, as a crawl stroke takes it, has turned once
        // about its own length when it is back, and half of that cannot come back to where it began: it jumps once in
        // the stroke, where the arm is up and behind the head and the skin is wrung as far one way as the other.
        const armAt = sampled(arms), up = new Vector3();
        let jumps = 0;
        for (let t = 1 / 30; t <= clip.duration; t += 1 / 30) {
          a.fromArray(halfAt.evaluate(t - 1 / 30));
          if (a.angleTo(b.fromArray(halfAt.evaluate(t))) / DEG < 60) continue;
          jumps++;
          up.set(arm[0] === 'R' ? -1 : 1, 0, 0).applyQuaternion(a.fromArray(armAt.evaluate(t)));
          expect(name, `${twist} jumps at ${t.toFixed(2)}`).toBe('Swim');
          expect(up.y, `${name}: ${twist} jumps at ${t.toFixed(2)} with the arm up`).toBeGreaterThan(0.6);
          expect(up.z, `${name}: ${twist} jumps at ${t.toFixed(2)} with the arm behind`).toBeLessThan(0);
        }
        expect(jumps, `${name}: ${twist}`).toBe(name === 'Swim' ? 1 : 0);
      }
    }
  });

  it('keeps them with an arm that anything else has turned', () => {
    const f = new Flexoid();
    f.play('Idle');
    f.update(0.3);
    // a hand taken somewhere after the clip has had its say
    f.bones.LeftUpperArm.quaternion.copy(turned(20, 70, -80));
    f.bones.RightUpperArm.quaternion.copy(turned(20, 70, -80)).set(f.bones.RightUpperArm.quaternion.x, -f.bones.RightUpperArm.quaternion.y, -f.bones.RightUpperArm.quaternion.z, f.bones.RightUpperArm.quaternion.w);
    f.object.updateMatrixWorld(true);
    const world = new Quaternion(), arm = new Quaternion();
    for (const [cap, twist, upper] of TURN_BONES) {
      expect(f.bones[cap].quaternion.clone().multiply(f.bones[twist].quaternion).multiply(f.bones[twist].quaternion).angleTo(f.bones[upper].quaternion), upper).toBeLessThan(1e-6);
      expect(Math.abs(f.bones[cap].quaternion.x), cap).toBeLessThan(1e-9);
      // the half-way bone, turned on by as much again, is where the arm is
      f.bones[twist].getWorldQuaternion(world).multiply(f.bones[twist].quaternion);
      expect(world.angleTo(f.bones[upper].getWorldQuaternion(arm)), twist).toBeLessThan(1e-5);
    }
  });

  it('leaves the root of a raised and turned arm its girth, and lifts the trunk beside the joint with the collar bone', () => {
    const f = new Flexoid({ parts: {} });
    f.object.updateMatrixWorld(true);
    const skin = f.object.getObjectByName('body_skin') as SkinnedMesh, pos = skin.geometry.getAttribute('position');
    const J = f.bones.LeftUpperArm.getWorldPosition(new Vector3()), p = new Vector3(), w = new Vector3(), at = new Vector3();
    // the skin round the joint: a ring of the arm where it leaves the trunk
    const ring: number[] = [];
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i);
      const r = Math.hypot(p.y - J.y, p.z - J.z);
      if (Math.abs(p.x - J.x) < 0.012 && r > 0.03 && r < 0.075) ring.push(i);
    }
    expect(ring.length).toBeGreaterThan(100);
    // overhead with the palms to the front, thrown up in a leap, and held out with the forearm up: each a quarter turn about the arm or more
    for (const [name, t] of [['Cheer', 0.5], ['Jump', 0.93], ['Flex', 0.8]] as const) {
      f.play(name, { fade: 0 });
      f.update(t);
      f.object.updateMatrixWorld(true);
      skin.skeleton.update();
      f.bones.LeftUpperArm.getWorldPosition(at);
      let sum = 0, least = 9;
      for (const i of ring) {
        const k = skin.localToWorld(skin.getVertexPosition(i, w)).distanceTo(at) / p.fromBufferAttribute(pos, i).distanceTo(J);
        (sum += k), (least = Math.min(least, k));
      }
      // (shared straight between the chest and the arm's own bone it kept half to three quarters, and a fifth at the worst place)
      expect(sum / ring.length, `${name}: the ring round the joint, against how far from it it was built`).toBeGreaterThan(0.85);
      expect(least, `${name}: nowhere fallen in`).toBeGreaterThan(0.7);
    }
    // the top of the shoulder beside the joint goes with the collar bone, the base of the neck does not
    const si = skin.geometry.getAttribute('skinIndex'), sw = skin.geometry.getAttribute('skinWeight'), collar = f.skeleton.bones.indexOf(f.bones.LeftShoulder);
    const share = (i: number) => [0, 1, 2, 3].reduce((s, k) => s + (si.getComponent(i, k) === collar ? sw.getComponent(i, k) : 0), 0);
    let beside = 0, n = 0, neck = 0;
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i);
      if (p.y < J.y + 0.02 || Math.abs(p.z) > 0.03) continue;
      if (p.x > J.x - 0.055 && p.x < J.x - 0.04) (beside += share(i)), n++;
      if (p.x > 0 && p.x < J.x - 0.1) neck = Math.max(neck, share(i));
    }
    expect(n).toBeGreaterThan(3);
    expect(beside / n).toBeGreaterThan(0.5);
    expect(neck).toBe(0);
  });
});
