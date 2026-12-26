import { type SkinnedMesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import '../src/node';
import { CLIP_INFO, type ClipName, Flexoid } from '../src';
import { HAMMER_FACE, MALLET_FACE, TAKES } from '../src/anim/chores';
import { placesOf } from '../src/anim/clips';
import { clipOf } from '../src/game/pack';

const v = new Vector3();

describe('a clip of work at a height the world gives', () => {
  it.each([1.6, 1.75, 1.9])('a hammer meets the top it was told and no hand goes into it, for somebody of %s m', (tall) => {
    const f = new Flexoid({ body: { height: tall } }, { faceResolution: 64 }), skin = f.object.getObjectByName('body_skin') as SkinnedMesh;
    const { position, skinIndex, skinWeight } = skin.geometry.attributes, hands = Array.from({ length: position.count }, (_, k) => k).filter((k) => {
      let w = 0;
      for (let e = 0; e < 4; e++) if (/(Hand|Thumb|Index|Middle|Ring|Pinky|Little)/.test(skin.skeleton.bones[skinIndex.getComponent(k, e)].name)) w += skinWeight.getComponent(k, e);
      return w > 0.8;
    });
    expect(hands.length).toBeGreaterThan(100);
    // (the iron on the anvil is 2 cm thick; the chisel is struck on its end, the hands beside the bench it stands on)
    for (const [clip, face, over] of [['Hammer', HAMMER_FACE, 0], ['Forge', MALLET_FACE, 0.02], ['Chisel', MALLET_FACE, 0]] as const)
      for (const [height, ahead] of [[0.6, undefined], [0.7, 0.44], [0.9, undefined], [1.1, undefined]] as const) {
        f.workAt(clip, { height, ahead }).play(clip, { fade: 0 });
        const spot = placesOf(clip, { height, ahead })![0].at, says = `${clip} at ${height}`;
        for (const m of CLIP_INFO[clip].marks!) {
          f.play(clip, { fade: 0, at: m.t }), f.update(0), f.object.updateMatrixWorld(true);
          const at = f.grips.R.localToWorld(new Vector3(0, face.out, face.off));
          expect([at.y - height - over, at.x - spot[0], at.z - spot[2]].map(Math.abs).every((d) => d < 0.015), `${says}: the face at ${at.toArray().map((x) => x.toFixed(3))}, the top at ${spot}`).toBe(true);
        }
        if (clip !== 'Hammer') continue;
        for (let t = 0; t < CLIP_INFO[clip].duration; t += 1 / 20) {
          f.play(clip, { fade: 0, at: t }), f.update(0), f.object.updateMatrixWorld(true);
          expect(Math.min(...hands.map((k) => skin.getVertexPosition(k, v).applyMatrix4(skin.matrixWorld).y)), `${says}: the lowest of the hands at ${t.toFixed(2)} s`).toBeGreaterThan(height - 0.02);
        }
      }
  });

  it('a build keeps a clip for each bench it is told of, and the one drawn', () => {
    const data = Flexoid.gameData({}, { lod: 3 }, 64, [], ['Hammer', { clip: 'Hammer', work: { height: 0.7 } }, { clip: 'Hammer', work: { height: 0.9, ahead: 0.45 } }]);
    const f = Flexoid.fromGameData(data), [drawn, low, high] = data.clips!.map(clipOf);
    expect(f.getClip('Hammer')).toBe(drawn);
    expect(f.workAt('Hammer', { height: 0.9, ahead: 0.45 }).getClip('Hammer')).toBe(high);
    expect(f.workAt('Hammer', { height: 0.7 }).getClip('Hammer')).toBe(low);
    // (one it was not made for is baked, and once)
    const own = f.workAt('Hammer', { height: 0.8 }).getClip('Hammer');
    expect([drawn, low, high]).not.toContain(own);
    expect(f.workAt('Hammer', null).getClip('Hammer')).toBe(drawn);
    expect(f.workAt('Hammer', { height: 0.8 }).getClip('Hammer')).toBe(own);
  });

  it('says from where to where it can be told, and is held to it', () => {
    for (const [name, takes] of Object.entries(TAKES) as [ClipName, (typeof TAKES)[string]][]) {
      expect(CLIP_INFO[name].takes, name).toBe(takes);
      const at = (height: number, ahead?: number) => placesOf(name, { height, ahead });
      expect(at(-5), name).toEqual(at(takes.height[0]));
      expect(at(5), name).toEqual(at(takes.height[1]));
      if (takes.ahead) expect(at(0.8, 5), name).toEqual(at(0.8, takes.ahead[1])), expect(at(0.8, -5), name).toEqual(at(0.8, takes.ahead[0]));
    }
  });
});
