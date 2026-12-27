import { type Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import '../src/node';
import { CLIP_INFO, type ClipName, Flexoid } from '../src';

// Spells held as long as a game's rules say (src/anim/spells.ts, and the casts in parts.ts): how they join, how soon they are off, where they go.

const at = (o: Object3D): Vector3 => (o.updateWorldMatrix(true, false), new Vector3().setFromMatrixPosition(o.matrixWorld));
const show = (f: Flexoid, clip: ClipName, t: number): void => { f.play(clip, { fade: 0, at: Math.min(t, CLIP_INFO[clip].duration - 1e-4) }), f.update(0), f.object.updateMatrixWorld(true); };
const BODY = ['Hips', 'Chest', 'Head', 'LeftHand', 'RightHand', 'LeftFoot', 'RightFoot'] as const;
const tall = (height: number): Flexoid => new Flexoid({ body: { height } }, { game: { lod: 3 } });
const mark = (clip: ClipName, kind: string): number => CLIP_INFO[clip].marks!.find((m) => m.kind === kind)!.t;

describe('spells', () => {
  const f = tall(1.75);
  const pose = (clip: ClipName, t: number): Vector3[] => (show(f, clip, t), BODY.map((b) => at(f.bones[b])));

  it('goes from the beginning into the loop and from the loop into the end without a jump', () => {
    for (const [name, end] of [['Cast', 'Release'], ['CastHigh', 'Release'], ['CastStaff', 'Release'], ['CastGround', 'Release'], ['Ward', 'End'], ['Mend', 'End'], ['MendStand', 'End']]) {
      const [ready, hold, last] = [`${name}Ready`, `${name}Hold`, `${name}${end}`] as ClipName[];
      expect([CLIP_INFO[ready].holds, CLIP_INFO[ready].into, CLIP_INFO[hold].loop, CLIP_INFO[last].from]).toEqual([true, hold, true, hold]);
      for (const [a, ta, b] of [[ready, 9, hold], [hold, 9, hold], [hold, 0, last]] as [ClipName, number, ClipName][]) {
        const to = pose(b, 0);
        pose(a, ta).forEach((v, i) => expect(v.distanceTo(to[i]), `${a} to ${b}: ${BODY[i]}`).toBeLessThan(0.05));
      }
    }
    const from = pose('ChargeFull', 0);
    pose('ChargeRelease', 0).forEach((v, i) => expect(v.distanceTo(from[i]), `ChargeFull to ChargeRelease: ${BODY[i]}`).toBeLessThan(0.05));
  });

  it('is off within a quarter of a second of being let go, and a ward stands within a fifth', () => {
    for (const clip of ['CastRelease', 'CastHighRelease', 'CastStaffRelease', 'CastGroundRelease', 'ChargeRelease'] as const) expect(mark(clip, 'launch'), clip).toBeLessThanOrEqual(0.25);
    const held = pose('WardHold', 0);
    pose('WardReady', 0.2).forEach((v, i) => expect(v.distanceTo(held[i]), BODY[i]).toBeLessThan(0.05));
  });

  it('grows in three steps nobody takes for one another: before the belly, wide of the breast, over the head', () => {
    const [low, mid, full] = (['ChargeLow', 'ChargeMid', 'ChargeFull'] as const).map((clip) => {
      expect([CLIP_INFO[clip].gesture, CLIP_INFO[clip].squares, CLIP_INFO[clip].loop]).toEqual(['upper', true, true]);
      const [, chest, head, l, r] = pose(clip, 0.3);
      return { up: (l.y + r.y) / 2, apart: Math.abs(l.x - r.x), chest: chest.y, head: head.y };
    });
    expect(low.up).toBeLessThan(low.chest - 0.05);
    expect(mid.apart).toBeGreaterThan(low.apart + 0.2);
    expect(mid.up).toBeGreaterThan(low.up + 0.15);
    expect(full.up).toBeGreaterThan(full.head + 0.15);
  });

  it('points at a spot on the ground four to eight metres ahead as it is set down there', () => {
    for (const height of [1.6, 1.75, 1.9]) {
      const g = height === 1.75 ? f : tall(height);
      show(g, 'CastGroundRelease', mark('CastGroundRelease', 'launch'));
      const from = at(g.bones.RightUpperArm), hand = at(g.bones.RightHand), way = hand.clone().sub(from);
      expect(way.y).toBeLessThan(0);
      const spot = from.clone().addScaledVector(way, -from.y / way.y);
      expect(spot.z, `${height}: ${spot.z}`).toBeGreaterThan(4);
      expect(spot.z, `${height}: ${spot.z}`).toBeLessThan(8);
      expect(Math.abs(spot.x), `${height}: ${spot.x} aside`).toBeLessThan(1);
    }
  });

  it('has both hands on the breast of the one who is mended, lying or standing, whatever the size of the two', () => {
    const middle = (g: Flexoid, side: 'Left' | 'Right') => at(g.bones[`${side}Hand`]).lerp(at(g.bones[`${side}MiddleProximal`]), 0.8);
    for (const clip of ['MendHold', 'MendStandHold'] as const) for (const [mends, mended] of [[1.75, 1.75], [1.9, 1.6], [1.6, 1.9]]) {
      const [w] = CLIP_INFO[clip].with!, a = tall(mends), b = tall(mended);
      b.object.position.set(w.left, 0, w.ahead), b.object.rotation.y = (w.yaw * Math.PI) / 180;
      for (const t of [0, 0.5, 1, 1.5]) {
        show(a, clip, t), show(b, w.clip as ClipName, t);
        // (the trunk from the lowest ribs to the neck, as a line, and how thick a breast is about it)
        const low = at(b.bones.Spine), high = at(b.bones.Neck), k = (mended / 1.75) * 0.125, line = high.clone().sub(low);
        for (const side of ['Left', 'Right'] as const) {
          const hand = middle(a, side), u = Math.min(Math.max(hand.clone().sub(low).dot(line) / line.lengthSq(), 0), 1), far = hand.distanceTo(low.clone().addScaledVector(line, u)) - k;
          expect(far, `${clip}, ${mends} mends ${mended}: ${side} at ${t}: ${far}`).toBeLessThan(0.1);
          expect(far, `${clip}, ${mends} mends ${mended}: ${side} at ${t}: ${far}`).toBeGreaterThan(-0.05);
        }
      }
    }
  });
});
