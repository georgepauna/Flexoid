import { describe, expect, it } from 'vitest';
import '../src/node';
import { PerspectiveCamera, Frustum, Matrix4, SkinnedMesh, Vector3 } from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { CLIP_INFO, ClipName, cullFigure, Flexoid, PRESETS } from '../src';
import { toSRGB } from '../src/textures';

const meshesOf = (o: any): SkinnedMesh[] => {
  const out: SkinnedMesh[] = [];
  o.traverse((m: any) => m.isSkinnedMesh && out.push(m));
  return out;
};
/** How far the furthest of a mesh's points is outside its sphere, as they are posed now. */
const outside = (m: SkinnedMesh, step: number): number => {
  const c = m.boundingSphere!.center.clone(), v = new Vector3();
  let far = 0;
  for (let i = 0; i < m.geometry.getAttribute('position').count; i += step) far = Math.max(far, m.getVertexPosition(i, v).distanceTo(c));
  return far - m.boundingSphere!.radius;
};
const seen = (o: any): number => {
  const cam = new PerspectiveCamera(40, 1, 0.1, 50);
  cam.position.set(0, 1, 6);
  cam.updateMatrixWorld();
  const f = new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  o.updateMatrixWorld(true);
  return meshesOf(o).filter((m) => !m.frustumCulled || f.intersectsObject(m)).length;
};

describe('what the camera does not see', () => {
  it.each([1, 2, 3])('is known in every pose of every clip, %i of 3', (lot) => {
    const f = new Flexoid(PRESETS.Knight, { faceResolution: 64, game: { lod: 3 } });
    f.object.position.set(3, 0, -2);
    f.object.rotation.y = 1;
    const bad: string[] = [];
    for (const name of (Object.keys(CLIP_INFO) as ClipName[]).filter((_, i) => i % 3 === lot - 1)) {
      const a = f.play(name, { fade: 0 }), long = a.getClip().duration;
      for (const k of [0.05, 0.4, 0.75]) {
        a.time = k * long;
        f.update(0);
        f.object.updateMatrixWorld(true);
        for (const m of meshesOf(f.object)) if (outside(m, 7) > 0) bad.push(`${name} at ${k}: ${m.name}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('is a figure beside the picture, and a copy of it once that has been asked for', () => {
    const f = new Flexoid(PRESETS.Farmer, { faceResolution: 64 }), all = meshesOf(f.object).length;
    f.play('Walk');
    f.update(0.2);
    expect(seen(f.object)).toBe(all);
    for (const m of meshesOf(f.object)) expect(outside(m, 41)).toBeLessThan(0);
    f.object.position.x = 9;
    expect(seen(f.object)).toBe(0);
    // where its hips are counts, not where it was put
    f.object.position.x = 0;
    f.bones.Hips.position.x = 9;
    expect(seen(f.object)).toBe(0);
    const twin = clone(f.object);
    twin.position.x = 9;
    expect(seen(twin)).toBe(all);
    expect(seen(cullFigure(twin))).toBe(0);
  });
});

it('a painted byte that is looked up is the one that would be worked out', () => {
  for (let i = -5; i <= 5010; i++) expect(toSRGB(i / 5000), `${i / 5000}`).toBe(Math.round(255 * Math.pow(Math.min(1, Math.max(0, i / 5000)), 1 / 2.2)));
});
