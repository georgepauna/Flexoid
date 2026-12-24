import { describe, expect, it } from 'vitest';
import { Matrix4, Quaternion, Vector3 } from 'three';
import '../src/node';
import { BoneName, CLIP_INFO, clampArm, clampFoot, clampNeck, clampSpine, ClipName, Flexoid, JOINT_LIMITS, leanTrunk, Ledge, LedgeClimb, Locomotion, Planter, PRESETS, Ragdoll, strains, Terrain, turnChest, turnHead, withinLimits, easeWrist, forearmTakes, handEnd, handTo, WRIST_EASY } from '../src';

const rx = (deg: number) => new Quaternion().setFromAxisAngle({ x: 1, y: 0, z: 0 } as never, (deg * Math.PI) / 180);
const ry = (deg: number) => new Quaternion().setFromAxisAngle({ x: 0, y: 1, z: 0 } as never, (deg * Math.PI) / 180);
const rz = (deg: number) => new Quaternion().setFromAxisAngle({ x: 0, y: 0, z: 1 } as never, (deg * Math.PI) / 180);

const DEG = Math.PI / 180;
describe('what a body bends to', () => {
  it('reads a joint as anatomy names it, and says when it is out', () => {
    const q: Record<string, Quaternion> = { LeftLowerArm: ry(-170), RightLowerLeg: rx(-20), Neck: ry(60), Head: ry(60), LeftFoot: rx(-70) };
    const out = strains((bone) => q[bone] ?? new Quaternion());
    const find = (joint: string, what: string) => out.find((s) => s.joint === joint && s.what === what);
    // an elbow folded past its fold, a knee bent backwards, a head turned past the shoulder, a shin too far over its foot
    expect(find('left elbow', 'flex')!.over).toBeCloseTo(8, 0);
    expect(find('right knee', 'flex')!.over).toBeCloseTo(17, 0);
    expect(find('neck', 'turn')!.over).toBeCloseTo(25, 0);
    expect(find('left ankle', 'point')!.over).toBeCloseTo(28, 0);
    expect(out.length).toBe(4);
    expect(strains(() => new Quaternion())).toEqual([]);
  });

  it('brings what is asked into the range, softly, and leaves alone what is well inside', () => {
    const inside = (q: Record<string, Quaternion>) => strains((bone) => q[bone] ?? new Quaternion(), 0.01);
    // a back folded double and wrung, a head turned right round
    const spine = rx(80), chest = rx(70).multiply(ry(50)), neck = ry(80), head = ry(70).multiply(rx(-60));
    expect(clampSpine(spine, chest)).toBe(true);
    expect(clampNeck(neck, head)).toBe(true);
    expect(inside({ Spine: spine, Chest: chest, Neck: neck, Head: head })).toEqual([]);
    // an arm wrenched up behind the back, the elbow bent the wrong way and sideways, the wrist folded over
    const collar = rz(-60), upper = ry(-80).multiply(rx(150)), lower = ry(-30).multiply(rz(40)), hand = rz(120).multiply(rx(140));
    expect(clampArm(true, collar, upper, lower, hand)).toBe(true);
    expect(inside({ RightShoulder: collar, RightUpperArm: upper, RightLowerArm: lower, RightHand: hand })).toEqual([]);
    const foot = rz(70).multiply(ry(90)), toes = rx(-140);
    expect(clampFoot(foot, toes)).toBe(true);
    expect(inside({ LeftFoot: foot, LeftToes: toes })).toEqual([]);
    // an easy pose is not touched
    const a = rx(20), b = rx(15).multiply(ry(10)), a0 = a.clone(), b0 = b.clone();
    expect(clampSpine(a, b)).toBe(false);
    expect(a.angleTo(a0) + b.angleTo(b0)).toBeLessThan(1e-6);
    // and a little further asked is a little further given: no corner where the range begins to hold
    const bent = [60, 80, 85, 90, 100, 130].map((deg) => {
      const s = rx(deg / 2), c = rx(deg / 2);
      clampSpine(s, c);
      return (s.multiply(c).angleTo(new Quaternion()) * 180) / Math.PI;
    });
    for (let i = 1; i < bent.length; i++) expect(bent[i]).toBeGreaterThan(bent[i - 1]);
    expect(bent[5]).toBeLessThanOrEqual(JOINT_LIMITS.find((r) => r.joint === 'spine' && r.what === 'bend')!.max);
  });

  it.each([1, 2, 3])('no clip bends a body as a body does not bend, %i of 3', { timeout: 60_000 }, (lot) => {
    const f = new Flexoid({}, { faceResolution: 64 });
    const out: string[] = [];
    for (const name of Flexoid.animations.filter((_, i) => i % 3 === lot - 1)) {
      if (name === 'TPose') continue;
      const action = f.play(name, { fade: 0 }), d = CLIP_INFO[name].duration, n = Math.max(2, Math.round(d * 5));
      let worst = 0, what = '';
      for (let i = 0; i <= n; i++) {
        action.time = Math.min((i / n) * d, d - 1e-4);
        f.update(0);
        const s = strains((bone) => f.getBone(bone).quaternion, 1.5)[0];
        if (s && s.over > worst) (worst = s.over), (what = `${name}: ${s.joint} ${s.what} ${s.value.toFixed(0)} at ${action.time.toFixed(2)}`);
      }
      if (what) out.push(what);
    }
    expect(out).toEqual([]);
  });

  it('a body gone limp falls and lies as a body can', { timeout: 60_000 }, () => {
    const DT = 1 / 60, v = new Vector3();
    // knocked over backwards standing, sideways by the head and tripped at a run, and forwards by the hips walking: a slight body and a heavy one
    const falls: [string, ClipName, BoneName, [number, number, number], number][] = [['Scrapper', 'Idle', 'Chest', [0, 0, -1], 4], ['Scrapper', 'Run', 'LeftLowerLeg', [0.7, 0, -0.7], 4], ['Orc', 'Run', 'Head', [1, 0, 0], 5], ['Orc', 'Walk', 'Hips', [0, 0, 1], 4]];
    const made = new Map<string, Flexoid>();
    for (const [body, clip, bone, dir, speed] of falls) {
      const f = made.get(body) ?? new Flexoid(PRESETS[body], { faceResolution: 64 }), doll = new Ragdoll(f), name = `${body} ${clip} ${bone}`;
      made.set(body, f);
      f.object.position.set(0, 0, 0);
      f.play(clip, { fade: 0 });
      for (let i = 0; i < 8; i++) (f.update(DT), doll.update(DT));
      doll.start({ blow: { bone, dir: new Vector3(...dir), speed } });
      let rest = -1;
      for (let i = 1; i <= 360 && rest < 0; i++) {
        f.update(DT);
        doll.update(DT);
        // falling too: no joint is ever further round than it goes
        const out = withinLimits(f)[0];
        expect(out && `${out.joint} ${out.what} ${out.value.toFixed(0)}`, `${name} at ${(i * DT).toFixed(2)} s`).toBeUndefined();
        if (doll.atRest) rest = i * DT;
      }
      expect(rest, `${name}: at rest`).toBeGreaterThan(0.5);
      expect(rest, `${name}: at rest`).toBeLessThan(5.5);
      // and the heap is the skeleton's own: every joint on its point, on the ground and not in it
      for (const p of doll.points) {
        if (p.bone === 'Head') continue;
        f.getBone(p.bone).getWorldPosition(v);
        expect(v.distanceTo(p.at), `${name}: ${p.bone} on its point`).toBeLessThan(0.03);
        expect(v.y, `${name}: ${p.bone} out of the ground`).toBeGreaterThan(p.radius - 0.02);
      }
      expect(doll.points[0].at.y, `${name}: lying`).toBeLessThan(0.3 * f.rig.K);
      doll.release(0);
      f.update(0);
    }
  });

  it('what is laid over a clip stays in the ranges with it', { timeout: 60_000 }, () => {
    const DT = 1 / 60, said = (f: Flexoid) => withinLimits(f).map((s) => `${s.joint} ${s.what} ${s.value.toFixed(0)}`);
    // the chest and the head turned and the trunk leant as far as a game turns them, over a clip that turns them itself
    const f = new Flexoid({}, { faceResolution: 64 });
    const action = f.play('LookAround', { fade: 0 }), d = CLIP_INFO.LookAround.duration;
    let turned = 0;
    for (const k of [1, -1]) for (let i = 0; i <= 30; i++) {
      action.time = Math.min((i / 30) * d, d - 1e-4);
      f.update(0);
      const clip = f.getBone('Head').quaternion.clone();
      (leanTrunk(f, f.object, 16 * k, 16 * k), turnChest(f, f.object, 30 * k, 10 * k), turnHead(f, f.object, 65 * k, 20 * k));
      expect(said(f), `LookAround at ${action.time.toFixed(2)}`).toEqual([]);
      turned = Math.max(turned, (clip.angleTo(f.getBone('Head').quaternion) * 180) / Math.PI);
    }
    // (and it is still turned: held back at the end of the range, not left out)
    expect(turned).toBeGreaterThan(50);
    (leanTrunk(f, f.object, 0), turnChest(f, f.object, 0), turnHead(f, f.object, 0));
    // a run down a steep slope: the ankles
    const go = new Locomotion(f), terrain: Terrain = { ground: (_x, z) => -0.35 * z }, feet = new Planter(f, terrain), root = f.object.position;
    for (let i = 0; i < 240; i++) {
      root.z += go.update(DT, go.speedOf('Run')) * DT;
      root.y = terrain.ground(0, root.z);
      f.update(DT);
      feet.update(DT);
      if (i > 30) expect(said(f), `down the slope, frame ${i}`).toEqual([]);
    }
    // a heavy body's hands on an edge lower than the clip was drawn for: the wrists
    const orc = new Flexoid(PRESETS.Orc, { faceResolution: 64 }), climb = new LedgeClimb(orc);
    const ledge: Ledge = { kind: 'ledge', a: new Vector3(-1, 0.6, 3), b: new Vector3(1, 0.6, 3), inward: new Vector3(0, 0, 1), depth: 2 };
    orc.play('Idle', { fade: 0 });
    expect(climb.start(ledge, new Vector3(0.2, 0, 2.5))).toBe('vault');
    for (let i = 0; i < 600 && !climb.done; i++) {
      climb.update(DT);
      orc.object.position.copy(climb.at);
      orc.object.rotation.y = climb.yaw;
      orc.update(DT);
      climb.pose();
      expect(said(orc), `vault, frame ${i}`).toEqual([]);
    }
    expect(climb.done).toBe(true);
  });

  it('a hand is turned over by the forearm, a wrist that may give bends only as far as it bends easily, and a hand on its way bends no further than where it is going', () => {
    // the forearm takes the whole of the hand's turn about its own length; the hand is where it was
    const lower = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.7), hand = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 1.3).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 0.3));
    const was = lower.clone().multiply(hand);
    forearmTakes(lower, hand);
    expect(lower.clone().multiply(hand).angleTo(was)).toBeLessThan(1e-6);
    expect(Math.abs(Math.atan2(hand.x, hand.w)), 'no turn about its length is left in the wrist').toBeLessThan(1e-4);
    expect(2 * Math.acos(Math.abs(hand.w))).toBeCloseTo(0.3, 3);
    // a bend past what a wrist takes easily comes off a hand that may give
    const far = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 80 * DEG);
    expect(easeWrist(true, far)).toBe(true);
    expect((2 * Math.acos(Math.abs(far.w))) / DEG).toBeLessThan(WRIST_EASY.bend + 1);
    // a hand sent somewhere with a turn: half way there the wrist is bent no further than at the end of it
    const f = new Flexoid(PRESETS.Scrapper);
    f.play('Idle');
    f.update(0.3);
    f.object.updateWorldMatrix(true, true);
    const bent = () => (2 * Math.acos(Math.min(1, Math.abs(f.getBone('RightHand').quaternion.w)))) / DEG;
    // (palm down over something up and ahead, the fingers pointing on: a hand laid on a shelf)
    const to = new Vector3(-0.3, 1.5, 0.5), turn = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3(0, -0.2, -1).normalize(), new Vector3(0, 1, -0.2).normalize(), new Vector3(1, 0, 0)));
    handTo(f, 'R', to, 1, { turn });
    const there = bent();
    let most = 0;
    for (let w = 0.1; w < 1; w += 0.1) handTo(f, 'R', to, w, { turn }), (most = Math.max(most, bent()));
    handEnd(f, 'R');
    expect(most).toBeLessThan(Math.max(there, 25) + 8);
    f.dispose();
  });
});
