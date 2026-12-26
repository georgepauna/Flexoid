import { describe, expect, it } from 'vitest';
import { Object3D, Vector3 } from 'three';
import '../src/node';
import { Aimer, CLIP_INFO, ClipName, Flexoid, GUN_IDS, handOnGun, Locomotion, makeProp, REVIVE, withinLimits } from '../src';

const at = (o: Object3D, v: readonly number[] = [0, 0, 0]) => (o.updateWorldMatrix(true, false), new Vector3(...v).applyMatrix4(o.matrixWorld));
const D = Math.PI / 180;
const line = (yaw: number, pitch: number) => new Vector3(Math.sin(yaw * D) * Math.cos(pitch * D), Math.sin(pitch * D), Math.cos(yaw * D) * Math.cos(pitch * D));

describe('a gun held on its target', () => {
  it('has the other hand on it in every clip that aims, whichever gun it is', () => {
    const f = new Flexoid({ body: { height: 1.8 } }, { game: { lod: 3 } });
    for (const id of GUN_IDS) {
      const gun = makeProp(id);
      f.armed(id).hold(gun, 'R', { fingers: false });
      for (const clip of ['AimGun', 'FireGun', 'LeanLeft', 'LeanRight', 'BlindFire'] as const) {
        f.play(clip, { fade: 0 });
        f.update(0.05);
        expect(at(gun, handOnGun(id, 'fore').p.toArray()).distanceTo(at(f.grips.L)), `${id} ${clip}`).toBeLessThan(0.03);
      }
      f.release('R');
    }
  });

  it('points where it is told over a gait, exactly while the waist can follow, and says by how much it cannot', () => {
    const f = new Flexoid({}, { game: { lod: 3 } }), gun = makeProp('carbine'), aim = new Aimer(f);
    f.object.rotation.y = 0.8;
    f.hold(gun, 'R', { fingers: false });
    const off = (yaw: number, pitch: number) => (f.object.updateMatrixWorld(true), new Vector3(0, 0, 1).transformDirection(gun.matrixWorld).angleTo(line(yaw, pitch).transformDirection(f.object.matrixWorld)) / D);
    for (const gait of ['Idle', 'Walk', 'Sneak', 'WalkBack', 'StrafeLeft', 'StrafeRight', 'Run'] as ClipName[]) {
      f.play(gait, { fade: 0 });
      f.gesture('AimGun', { fade: 0 });
      let alone = 0;
      for (const [yaw, pitch, lean] of [[0, 0, 0], [0, 20, 0], [0, -40, 0], [45, 0, 0], [0, 0, 20], [0, 0, -20]]) {
        for (let i = 0; i < 8; i++) {
          f.update(1 / 15);
          aim.release();
          alone = Math.max(alone, off(0, 0));
          Object.assign(aim, { yaw, pitch, lean });
          aim.update();
          expect(off(yaw, pitch), `${gait} ${yaw}/${pitch}/${lean}`).toBeLessThan(0.05 + 1.05 * aim.short);
          expect(aim.short, `${gait} ${yaw}/${pitch}/${lean}`).toBeLessThan(1);
          expect(at(gun, handOnGun('carbine', 'fore').p.toArray()).distanceTo(at(f.grips.L))).toBeLessThan(0.03);
          // (over the gait itself, which has its own answer for its legs, the trunk stays a trunk)
          expect(withinLimits(f).filter((s) => s.joint === 'spine' && s.over > 0.5), gait).toEqual([]);
        }
      }
      // (over a walk the trunk is kept square by itself, `ClipInfo.squares`, and a degree is what is left)
      expect(alone, `${gait}: there is something to take out`).toBeGreaterThan(gait === 'Walk' || gait === 'WalkBack' ? 1 : 3);
    }
    // straight up is not for a waist: it stops, and says so
    Object.assign(aim, { yaw: 0, pitch: 85, lean: 0 });
    f.update(0.01), aim.update();
    expect(aim.short).toBeGreaterThan(20);
    expect(Math.abs(off(0, 85) - aim.short)).toBeLessThan(1);
    // let go of, the trunk is the clip's again
    const own = f.getBone('Chest').quaternion.clone();
    aim.release();
    expect(f.getBone('Chest').quaternion.angleTo(own)).toBeGreaterThan(0.2);
    const once = f.getBone('Chest').quaternion.clone();
    aim.weight = 0;
    aim.update();
    expect(f.getBone('Chest').quaternion.angleTo(once)).toBeLessThan(1e-6);
  });

  it('goes with the walk of a `Locomotion`, and leans to either side', () => {
    const f = new Flexoid({}, { game: { lod: 3 } }), gun = makeProp('carbine'), aim = new Aimer(f), go = new Locomotion(f), head: number[] = [];
    f.hold(gun, 'R', { fingers: false });
    f.gesture('AimGun', { fade: 0 });
    for (const lean of [-22, 0, 22]) {
      for (let i = 0; i < 30; i++) go.update(1 / 30, 1.4), f.update(1 / 30), (aim.lean = lean), aim.update();
      head.push(f.eyePoint(new Vector3(), false).x);
      f.object.updateMatrixWorld(true);
      expect(new Vector3(0, 0, 1).transformDirection(gun.matrixWorld).angleTo(new Vector3(0, 0, 1)) / D).toBeLessThan(0.2);
    }
    expect(head[2] - head[1]).toBeGreaterThan(0.1);
    expect(head[1] - head[0]).toBeGreaterThan(0.1);
    const eyes = (clip: ClipName) => (f.gesture(null, { fade: 0 }), aim.release(), f.play(clip, { fade: 0 }), f.update(0), f.eyePoint(new Vector3(), false).x);
    expect(eyes('LeanLeft') - eyes('AimGun')).toBeGreaterThan(0.25);
    expect(eyes('LeanRight') - eyes('AimGun')).toBeLessThan(-0.25);
  });

  it('says its moments as the view clips do, where one sees what the other shows', () => {
    const of = (n: ClipName) => CLIP_INFO[n].marks!.filter((m) => m.kind !== 'step');
    expect(of('ThrowGun')).toEqual(of('ViewThrow'));
    expect(of('PlantCharge')).toEqual(of('ViewPlant'));
  });
});

describe('down but alive', () => {
  it('starts and ends each of its clips where the next one is', () => {
    const f = new Flexoid({}, { game: { lod: 3 } });
    const pose = (clip: ClipName, t: number) => {
      f.play(clip, { fade: 0 });
      f.update(t);
      f.object.updateMatrixWorld(true);
      return (['Hips', 'Chest', 'Head', 'LeftHand', 'RightHand', 'LeftFoot', 'RightFoot'] as const).map((b) => at(f.bones[b]));
    };
    const near = (a: Vector3[], b: Vector3[], what: string, most = 0.04) => a.forEach((v, i) => expect(v.distanceTo(b[i]), `${what}: ${i}`).toBeLessThan(most));
    const down = pose('DownAim', 0), stood = pose('GetUp', CLIP_INFO.GetUp.duration);
    near(pose('DownFall', CLIP_INFO.DownFall.duration), down, 'shot down');
    for (const clip of ['DownFire', 'DownRise', 'ReviveTake'] as const) near(pose(clip, 0), down, clip);
    for (const clip of ['DownRise', 'ReviveTake', 'ReviveGive'] as const) near(pose(clip, CLIP_INFO[clip].duration), stood, `${clip} ends standing`, 0.06);
  });

  it('keeps the pistol level on what is ahead, dragging along with the foot and the hand on their spots of the ground', () => {
    const f = new Flexoid({}, { game: { lod: 3 } }), gun = makeProp('sidearm'), clip = f.getClip('DownDrag'), v = clip.userData.speed as number, dt = 1 / 60;
    f.hold(gun, 'R', { fingers: false });
    f.play('DownDrag', { fade: 0 });
    f.update(0);
    // (backwards: on the ground a foot goes ahead of the body as fast as that goes back)
    let still = 0, slid = 0, last = at(f.bones.RightFoot);
    for (let i = 0; i < 96; i++) {
      f.update(dt);
      const now = at(f.bones.RightFoot), step = now.z - last.z;
      if (step > 0 && now.y < 0.12) still++, (slid = Math.max(slid, Math.abs(step - v * f.rig.K * dt)));
      last = now;
      expect(new Vector3(0, 0, 1).transformDirection((f.object.updateMatrixWorld(true), gun.matrixWorld)).angleTo(new Vector3(0, 0, 1)) / D).toBeLessThan(2);
    }
    expect(still).toBeGreaterThan(50);
    expect(slid).toBeLessThan(0.002);
  });

  it('is brought up by the hand of the one who gives, at the same marks, whatever the size of the two', () => {
    for (const [ha, hb] of [[1.75, 1.75], [1.6, 1.9], [1.9, 1.6]]) {
      const a = new Flexoid({ body: { height: ha } }, { game: { lod: 3 } }), b = new Flexoid({ body: { height: hb } }, { game: { lod: 3 } });
      a.object.position.set(REVIVE.left, 0, REVIVE.ahead);
      a.object.rotation.y = (REVIVE.yaw * Math.PI) / 180;
      a.play('ReviveGive', { fade: 0 });
      b.play('ReviveTake', { fade: 0 });
      const time = (n: ClipName, kind: string, bone: string) => CLIP_INFO[n].marks!.filter((m) => m.kind === kind && m.bone === bone).pop()!.t;
      const [on, off] = [time('ReviveGive', 'reach', 'LeftHand'), time('ReviveGive', 'release', 'LeftHand')];
      expect([time('ReviveTake', 'reach', 'LeftHand'), time('ReviveTake', 'release', 'LeftHand')]).toEqual([on, off]);
      expect(CLIP_INFO.ReviveTake.duration).toBe(CLIP_INFO.ReviveGive.duration);
      for (let t = 0; t < off; t += 1 / 30) {
        a.update(1 / 30), b.update(1 / 30);
        if (t > on && t < off - 0.05) expect(at(a.grips.L).distanceTo(at(b.grips.L)), `${ha} ${hb} at ${t.toFixed(2)}`).toBeLessThan(0.06);
        // the needle is at the chest
        if (Math.abs(t - 1.5) < 0.02) expect(at(a.grips.R).distanceTo(at(b.bones.Chest)), `${ha} ${hb}`).toBeLessThan(0.4);
      }
    }
  });
});
