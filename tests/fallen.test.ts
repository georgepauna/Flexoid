import { Object3D, Quaternion, SkinnedMesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import '../src/node';
import { type BoneName, CLIP_INFO, type ClipName, Flexoid, HELP_UP, REVIVE } from '../src';
import { clips, Figure, make } from '../native/test/flexoid';

// Down and not dead (src/anim/fallen.ts): the falls, lying there alive, getting up alone and with help, and the last fall.

const at = (o: Object3D): Vector3 => (o.updateWorldMatrix(true, false), new Vector3().setFromMatrixPosition(o.matrixWorld));
const show = (f: Flexoid, clip: ClipName, t: number, mirror = false): void => { f.play(clip, { fade: 0, at: Math.min(t, CLIP_INFO[clip].duration - 1e-4), mirror }), f.update(0), f.object.updateMatrixWorld(true); };
const time = (clip: ClipName, kind: string, bone?: string): number => CLIP_INFO[clip].marks!.find((m) => m.kind === kind && (!bone || m.bone === bone))!.t;
/** [the fall, the lie it ends in, getting up from there alone, and helped] */
const WAYS = [['Knockdown', 'Fallen', 'GetUp', 'HelpUpTake'], ['KnockdownFront', 'FallenFront', 'GetUpFront', 'HelpUpTakeFront'], ['KnockdownSide', 'FallenSide', 'GetUpSide', 'HelpUpTakeSide']] as const;
const TAKES = [['HelpUpTake', HELP_UP.back, 'L'], ['HelpUpTakeFront', HELP_UP.front, 'R'], ['HelpUpTakeSide', HELP_UP.side, 'R']] as const;

describe('fallen, and alive', () => {
  it('falls the way it is struck, lies as it fell, and gets up from there', () => {
    const f = new Flexoid({}, { game: { lod: 3 } });
    for (const [fall, lie, up, helped] of WAYS) {
      const { holds, marks, into } = CLIP_INFO[fall];
      expect([holds, into, marks![0].kind, marks![0].t, CLIP_INFO[lie].loop, CLIP_INFO[up].from, CLIP_INFO[helped].from], fall).toEqual([true, lie, 'struck', 0, true, lie, lie]);
      const body = (['Hips', 'Chest', 'Head', 'LeftLowerLeg', 'RightLowerLeg', 'LeftHand', 'RightHand'] as BoneName[]);
      const pose = (clip: ClipName, t: number): Vector3[] => (show(f, clip, t), body.map((b) => at(f.bones[b])));
      const lying = pose(lie, 0);
      for (const [clip, t] of [[fall, 9], [up, 0], [helped, 0]] as [ClipName, number][]) pose(clip, t).forEach((v, i) => expect(v.distanceTo(lying[i]), `${clip} and ${lie}: ${body[i]}`).toBeLessThan(0.05));
      // on the ground, all of it, and what ends standing stands
      expect(Math.max(...lying.map((v) => v.y)), lie).toBeLessThan(0.45);
      for (const clip of [up, helped]) expect(pose(clip, 9)[2].y, `${clip} ends standing`).toBeGreaterThan(1.4);
    }
    const head = (fall: ClipName, mirror = false): Vector3 => (show(f, fall, 9, mirror), at(f.bones.Head));
    expect(head('Knockdown').z).toBeLessThan(-0.8);
    expect(head('KnockdownFront').z).toBeGreaterThan(0.8);
    expect(head('KnockdownSide').x).toBeGreaterThan(0.8);
    expect(head('KnockdownSide', true).x).toBeLessThan(-0.8);
  });

  it('lifts its head and looks round while it lies there', () => {
    const f = new Flexoid({}, { game: { lod: 3 } }), q = new Quaternion();
    for (const [, lie] of WAYS) {
      let low = 9, high = 0, least = 999, most = 0, first: Quaternion | null = null;
      for (let t = 0; t < CLIP_INFO[lie].duration; t += 0.1) {
        show(f, lie, t);
        const y = at(f.bones.Head).y;
        (low = Math.min(low, y)), (high = Math.max(high, y));
        // how far the head is turned from where it lies first, against the chest
        q.copy(f.bones.Chest.getWorldQuaternion(new Quaternion())).invert().multiply(f.bones.Head.getWorldQuaternion(new Quaternion()));
        const turn = (q.angleTo((first ??= q.clone())) * 180) / Math.PI;
        (least = Math.min(least, turn)), (most = Math.max(most, turn));
      }
      expect(high - low, `${lie}: the head comes up`).toBeGreaterThan(0.08);
      expect(most - least, `${lie}: and turns`).toBeGreaterThan(30);
    }
  });

  it('leaves nothing in the ground, falling, lying and getting up', () => {
    const f = new Flexoid({ parts: { top: 'tshirt', bottom: 'jeans' } }, { game: { lod: 3 } }), v = new Vector3();
    const meshes: SkinnedMesh[] = [];
    f.object.traverse((o) => { if (o instanceof SkinnedMesh && o.visible) meshes.push(o); });
    /** The lowest point of the skin, metres. */
    const lowest = (): number => {
      let y = 9;
      for (const m of meshes) for (let i = 0, n = m.geometry.getAttribute('position').count; i < n; i++) y = Math.min(y, m.localToWorld(m.getVertexPosition(i, v)).y);
      return y;
    };
    for (const [clip, times, most] of [
      ['Fallen', [0, 3], 0.03], ['FallenFront', [0, 3, 6], 0.03], ['FallenSide', [0, 3, 6], 0.03], ['KnockdownFront', [1.25], 0.03], ['KnockdownSide', [1.3], 0.03], ['Slain', [1.9], 0.03],
      ['GetUpFront', [0.3, 0.6, 0.9, 1.2, 1.9], 0.05], ['GetUpSide', [0.3, 0.6, 0.9, 1.2, 1.9], 0.05], ['HelpUpTakeFront', [2.6, 3], 0.05], ['HelpUpGive', [1.5, 2.9], 0.05],
    ] as [ClipName, number[], number][]) for (const t of times) show(f, clip, t), expect(lowest(), `${clip} at ${t}`).toBeGreaterThan(-most);
  }, 60000);

  it('goes down for good as a thing let go of, and stays', () => {
    const f = new Flexoid({}, { game: { lod: 3 } }), info = CLIP_INFO.Slain;
    expect([info.holds, info.into, info.marks!.map((m) => [m.kind, m.t])]).toEqual([true, undefined, [['struck', 0], ['land', 1.02]]]);
    // on the knees first, and then over
    show(f, 'Slain', 0.6);
    expect([at(f.bones.LeftLowerLeg).y < 0.12, at(f.bones.RightLowerLeg).y < 0.12, at(f.bones.Head).y > 0.6]).toEqual([true, true, true]);
    show(f, 'Slain', 9);
    expect(at(f.bones.Head).y).toBeLessThan(0.3);
    // told late that somebody is dead, a game has the last pose at once
    const was = at(f.bones.Chest);
    f.play('Slain', { fade: 0, at: info.duration }), f.update(1);
    expect(at(f.bones.Chest).distanceTo(was)).toBeLessThan(1e-3);
  });
});

describe('helped up by another', () => {
  it('has the two hands on each other between the same marks, whatever the size of the two and either way round', () => {
    for (const [take, place, hand] of TAKES) for (const [ha, hb, mirror] of [[1.75, 1.75, false], [1.75, 1.75, true], [1.55, 1.95, false], [1.95, 1.55, false]] as [number, number, boolean][]) {
      const a = new Flexoid({ body: { height: ha } }, { game: { lod: 3 } }), b = new Flexoid({ body: { height: hb } }, { game: { lod: 3 } }), m = mirror ? -1 : 1, of = (h: 'L' | 'R') => (mirror ? (h === 'L' ? 'R' : 'L') : h);
      a.object.position.set(m * place.left, 0, place.ahead);
      a.object.rotation.y = (m * place.yaw * Math.PI) / 180;
      a.play('HelpUpGive', { fade: 0, mirror }), b.play(take, { fade: 0, mirror });
      const [on, off] = [time('HelpUpGive', 'reach', 'LeftHand'), time('HelpUpGive', 'release', 'LeftHand')], bone = hand === 'L' ? 'LeftHand' : 'RightHand';
      expect([time(take, 'reach', bone), time(take, 'release', bone), CLIP_INFO[take].duration], take).toEqual([on, off, CLIP_INFO.HelpUpGive.duration]);
      expect(CLIP_INFO[take].duration).toBeGreaterThan(3.5), expect(CLIP_INFO[take].duration).toBeLessThan(4.5);
      for (let t = 0; t < off; ) {
        a.update(1 / 30), b.update(1 / 30), (t += 1 / 30);
        if (t > on && t < off) expect(at(a.grips[of('L')]).distanceTo(at(b.grips[of(hand)])), `${take} ${ha} ${hb}${mirror ? ' mirrored' : ''} at ${t.toFixed(2)}`).toBeLessThan(0.05);
      }
      expect(CLIP_INFO[take].hands).toBeUndefined();
    }
  }, 60000);

  it('has the one who sits there up by the hand, whatever the size of the two', () => {
    for (const [ha, hb, mirror] of [[1.75, 1.75, false], [1.75, 1.75, true], [1.55, 1.95, false], [1.95, 1.55, false]] as [number, number, boolean][]) {
      const a = new Flexoid({ body: { height: ha } }, { game: { lod: 3 } }), b = new Flexoid({ body: { height: hb } }, { game: { lod: 3 } }), h = mirror ? 'L' : 'R';
      a.object.position.z = CLIP_INFO.HandUpTake.with![0].ahead, a.object.rotation.y = Math.PI;
      a.play('HandUpGive', { fade: 0, mirror }), b.play('HandUpTake', { fade: 0, mirror });
      const [on, off] = [time('HandUpGive', 'reach', 'RightHand'), time('HandUpGive', 'release', 'RightHand')];
      expect([time('HandUpTake', 'reach', 'RightHand'), time('HandUpTake', 'release', 'RightHand')]).toEqual([on, off]);
      for (let t = 0; t < off; ) {
        a.update(1 / 30), b.update(1 / 30), (t += 1 / 30);
        if (t > on && t < off) expect(at(a.grips[h]).distanceTo(at(b.grips[h])), `${ha} ${hb}${mirror ? ' mirrored' : ''} at ${t.toFixed(2)}`).toBeLessThan(0.05);
      }
    }
  }, 60000);

  it('says of each where the other one stands, the one way as the other', () => {
    let n = 0;
    const anybody: string[] = [];
    for (const name of Flexoid.animations) for (const o of CLIP_INFO[name].with ?? []) {
      const back = CLIP_INFO[o.clip as ClipName].with?.find((x) => x.clip === name)!;
      // (somebody who only lies or stands there is no part of it, and says nothing)
      if (!back) { anybody.push(`${name} ${o.clip}`); continue; }
      n++;
      const c = Math.cos((o.yaw * Math.PI) / 180), s = Math.sin((o.yaw * Math.PI) / 180);
      // from the other one's spot, by the way they face, one is back where one began
      expect(o.left + back.left * c + back.ahead * s, `${name} and ${o.clip}`).toBeCloseTo(0, 6);
      expect(o.ahead - back.left * s + back.ahead * c, `${name} and ${o.clip}`).toBeCloseTo(0, 6);
      expect(Math.cos(((o.yaw + back.yaw) * Math.PI) / 180)).toBeCloseTo(1, 9);
      // (of those that go on together to the end; somebody cuffed stands there cuffed for a while yet)
      // (and one loop goes round beside another as it likes)
      if (!name.startsWith('Cuff') && !(CLIP_INFO[name].loop && CLIP_INFO[o.clip as ClipName].loop)) expect(CLIP_INFO[o.clip as ClipName].duration).toBe(CLIP_INFO[name].duration);
    }
    expect(n).toBe(24);
    expect(anybody.sort()).toEqual([...['MendEnd', 'MendHold', 'MendReady'].map((c) => `${c} Fallen`), ...['MendStandEnd', 'MendStandHold', 'MendStandReady'].map((c) => `${c} Idle`), 'SitBedside LieSick', 'StitchHold Fallen', 'TendHold Fallen', 'TendStandHold Idle']);
    expect(CLIP_INFO.ReviveTake.with).toEqual([{ clip: 'ReviveGive', ...REVIVE }]);
    const f = new Flexoid({}, { game: { lod: 3 } }), told = f.getClip('HelpUpTakeSide', true).userData.with;
    expect(told).toEqual([{ clip: 'HelpUpGive', left: -HELP_UP.side.left, ahead: HELP_UP.side.ahead, yaw: -HELP_UP.side.yaw }]);
  });

  it('can be made to last: the stretch in the middle goes round again without a jump', () => {
    const f = new Flexoid({}, { game: { lod: 3 } }), name = Flexoid.animations.filter((n) => CLIP_INFO[n].loops);
    expect(name).toEqual(['HelpUpGive', 'HelpUpTake', 'HelpUpTakeFront', 'HelpUpTakeSide', 'YieldBound', 'BindHands']);
    const bones = Object.values(f.bones).filter((b) => !/Hair|Cape|Coat|Skirt|Lap|Hem|Bend|Fall|Drape|Tail|Pend|Earr|Belt|Gear/.test(b.name));
    for (const n of name) {
      const [from, to] = CLIP_INFO[n].loops!, turned = (t: number) => (show(f, n, t), bones.map((b) => b.quaternion.clone()));
      const a = turned(from), b = turned(to);
      a.forEach((q, i) => expect((q.angleTo(b[i]) * 180) / Math.PI, `${n}: ${bones[i].name}`).toBeLessThan(1));
      // and in between something goes on
      const mid = turned(from + (to - from) / 4);
      expect(Math.max(...a.map((q, i) => (q.angleTo(mid[i]) * 180) / Math.PI)), n).toBeGreaterThan(0.8);
    }
  });

  it('is stretched by a game that plays it again from there, and goes on when it is let', () => {
    const of = clips().find((c) => c.name === 'HelpUpGive')!, other = clips().find((c) => c.name === 'HelpUpTakeFront')!;
    expect([of.loopFrom, of.loopTo, of.with.map((w) => w.clip), other.ends]).toEqual([1, 2.2, ['HelpUpTake', 'HelpUpTakeFront', 'HelpUpTakeSide'], [0, 0, 0.55]]);
    const f = new Figure(make('{}', { levels: [3], clips: ['HelpUpGive'] }).kept, 1), DT = 1 / 60, said: string[] = [];
    f.play('HelpUpGive', { fade: 0 });
    /** Where the hands, the eyes and the hips are. */
    const where = (): number[][] => { const { grips: g, eye, hips } = f.pose(); return [[g[3], g[7], g[11]], [g[15], g[19], g[23]], [...eye], [...hips]]; };
    let before = where(), most = 0, rounds = 0, again = false;
    for (let i = 0; i < 600; i++) {
      if ((again = rounds < 3 && f.time() >= of.loopTo)) f.play('HelpUpGive', { fade: 0, at: of.loopFrom + f.time() - of.loopTo }), rounds++;
      said.push(...f.update(DT).map((m) => `${m.kind} ${m.bone}`));
      const now = where();
      if (again) most = Math.max(most, ...now.map((p, k) => Math.hypot(...p.map((x, j) => x - before[k][j]))));
      before = now;
    }
    expect(rounds).toBe(3);
    expect(most).toBeLessThan(0.01);
    // each moment once: none again for having gone round
    expect(said).toEqual(['step RightFoot', 'step LeftFoot', 'reach RightHand', 'reach LeftHand', 'step RightFoot', 'step LeftFoot', 'release LeftHand', 'step RightFoot']);
  });
});
