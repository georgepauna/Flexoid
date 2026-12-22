import { describe, expect, it } from 'vitest';
import { Quaternion, SkinnedMesh, Vector3 } from 'three';
import '../src/node';
import { bakeClip, BONE_NAMES, CLIP_INFO, ClipName, Cloth, Flexoid, FlexoidConfig, gestureBones, HANG_BONES } from '../src';
import { BODIES } from './kit';

const DT = 1 / 60;
const B = { hair: 'short', top: 'tee', bottom: 'jeans', boots: 'ankle' };
const make = (parts: Record<string, string>, more: FlexoidConfig = {}) => new Flexoid({ ...more, parts: { ...B, ...parts } } as FlexoidConfig);
const mesh = (f: Flexoid, name: string) => f.object.getObjectByName(name) as SkinnedMesh;
/** The vertices of a mesh where the skeleton has them now. */
const points = (m: SkinnedMesh) => Array.from({ length: m.geometry.getAttribute('position').count }, (_, i) => m.localToWorld(m.getVertexPosition(i, new Vector3())));
const pose = (f: Flexoid, clip: ClipName, time: number) => (f.play(clip, { fade: 0 }), f.update(time), f.object.updateWorldMatrix(true, true));
const world = (f: Flexoid, bone: string) => f.getBone(bone as 'Head').getWorldPosition(new Vector3());
/** How far a hanging bone is turned from its rest, degrees. */
const turned = (f: Flexoid, bone: string) => (f.getBone(bone as 'Head').quaternion.angleTo(new Quaternion()) * 180) / Math.PI;

describe('what hangs', () => {
  it('lies round the neck and down the chest, on what is worn there', () => {
    for (const [who, body] of Object.entries({ default: {}, bust: { bust: 0.8, height: 1.68 }, largest: BODIES.largest })) {
      for (const top of ['tee', 'bomber']) {
        const f = make({ neck: 'dogtags', top }, { body }), K = f.rig.K;
        f.object.updateWorldMatrix(true, true);
        const tags = points(mesh(f, 'neck_tag'));
        const cloth = points(mesh(f, 'top_main')).filter((p) => p.z > 0);
        let near = Infinity, low = Infinity;
        for (const p of tags) low = Math.min(low, p.y);
        // the lowest of it is before the chest and close to the cloth: neither in it nor off it
        for (const p of tags) if (p.y < low + 0.03 * K) for (const q of cloth) if (Math.hypot(q.x - p.x, q.y - p.y) < 0.02 * K) near = Math.min(near, p.z - q.z);
        expect(near, `${who} in a ${top}: not in the cloth`).toBeGreaterThan(-0.012 * K);
        expect(near, `${who} in a ${top}: on the cloth`).toBeLessThan(0.03 * K);
        const mid = tags.reduce((s, p) => s + p.x, 0) / tags.length;
        expect(Math.abs(mid), `${who}: in the middle`).toBeLessThan(0.01 * K);
      }
    }
  });

  it('hangs plumb from a body that leans, and lies on one that stands', () => {
    const f = make({ neck: 'tie', hair: 'ponytail', ears: 'drop', hip: 'potions' }, { body: { bust: 0.6 } });
    pose(f, 'Idle', 0.5);
    for (const b of HANG_BONES) expect(turned(f, b), `${b} at rest`).toBeLessThan(32);
    // bent over, the pendant and what is below it point at the ground; the chest leans well over
    pose(f, 'Bow', 1.1);
    const rest = f.rig.joints.PendantTip.clone().sub(f.rig.joints.Pendant).normalize();
    const down = rest.clone().applyQuaternion(f.getBone('Pendant').getWorldQuaternion(new Quaternion()));
    const stiff = rest.clone().applyQuaternion(f.getBone('Chest').getWorldQuaternion(new Quaternion()));
    expect(stiff.y, 'the chest leans').toBeGreaterThan(-0.8);
    expect(down.y, 'the pendant hangs').toBeLessThan(-0.9);
    expect(down.y).toBeLessThan(stiff.y - 0.1);
  });

  it('gives way to a thigh that comes up under it', () => {
    for (const body of [{}, BODIES.largest]) {
      const f = make({ hip: 'potions' }, { body });
      pose(f, 'Idle', 0.5);
      expect(turned(f, 'LeftBelt')).toBeLessThan(25);
      pose(f, 'Sit', 1);
      expect(turned(f, 'LeftBelt'), 'on the lap').toBeGreaterThan(45);
      // what hangs is over the line of the thigh, not in it
      const hip = world(f, 'LeftUpperLeg'), knee = world(f, 'LeftLowerLeg'), way = knee.clone().sub(hip), flask = points(mesh(f, 'hip_glass'));
      const mid = flask.reduce((s, p) => s.add(p), new Vector3()).divideScalar(flask.length);
      const u = Math.min(1, Math.max(0, mid.clone().sub(hip).dot(way) / way.lengthSq()));
      expect(mid.y, 'over the thigh').toBeGreaterThan(hip.clone().addScaledVector(way, u).y + 0.03 * f.rig.K);
    }
  });

  it('is in every clip, within its reach, and goes round in a loop', () => {
    const f = make({}), W = 'Walk Run Jump Dance Sit Crouch Sleep Roll Flip Swim Bow'.split(' ') as ClipName[];
    for (const name of W) {
      const clip = bakeClip(name, f.rig);
      for (const b of HANG_BONES) {
        const t = clip.tracks.find((x) => x.name === `${b}.quaternion`);
        if (!t) continue;
        const n = t.values.length / 4, q = new Quaternion(), was = new Quaternion();
        for (let i = 0; i < n; i++) {
          q.fromArray(t.values as unknown as number[], i * 4);
          expect(Number.isFinite(q.x + q.y + q.z + q.w), `${name}: ${b}`).toBe(true);
          expect((q.angleTo(new Quaternion()) * 180) / Math.PI, `${name}: ${b} key ${i}`).toBeLessThan(114);
          // (a clip is played at any rate: no key is a jump)
          if (i && t.times[i] - t.times[i - 1] < 0.05) expect((q.angleTo(was) * 180) / Math.PI, `${name}: ${b} from key ${i - 1}`).toBeLessThan(75);
          was.copy(q);
        }
        if (CLIP_INFO[name].loop) expect(q.angleTo(new Quaternion().fromArray(t.values as unknown as number[], 0)), `${name}: ${b} comes round`).toBeLessThan(0.02);
      }
    }
    expect(bakeClip('TPose', f.rig).tracks.some((t) => HANG_BONES.some((b) => t.name.startsWith(`${b}.`) && t.values.some((v, i) => i % 4 < 3 && Math.abs(v) > 1e-4)))).toBe(false);
  });

  it('swings by how the body really goes, with a `Cloth`', () => {
    const f = make({ neck: 'amulet', hair: 'ponytail', hip: 'lantern' }), cloth = new Cloth(f), g = make({ neck: 'amulet', hair: 'ponytail', hip: 'lantern' });
    const run = (secs: number, v = 0, after?: () => void) => { for (let i = 0; i < secs * 60; i++) (f.update(DT), g.update(DT), (f.object.position.z += v * DT), cloth.update(DT), after?.()); };
    expect(cloth.has).toEqual({ cape: false, hem: false, hang: true });
    f.play('Idle', { fade: 0 });
    g.play('Idle', { fade: 0 });
    run(2);
    // standing still it hangs as the clip has it
    for (const b of ['Pendant', 'RightBelt', 'Tail'] as const) expect((f.getBone(b).quaternion.angleTo(g.getBone(b).quaternion) * 180) / Math.PI, b).toBeLessThan(6);
    // it stays behind as the body sets off, and swings on when that stops
    let most = 0, back = 0;
    run(1.5, 4);
    run(1, 4, () => (back += turned(f, 'Tail') / 60));
    expect(back, 'the hair trails').toBeGreaterThan(15);
    run(0.5, 0, () => (most = Math.max(most, turned(f, 'RightBelt'))));
    expect(most, 'the lantern swings on').toBeGreaterThan(15);
    // a jump across the scene is no swing, and it comes to rest
    run(3);
    const still = f.getBone('Pendant').quaternion.clone();
    f.object.position.x += 20;
    run(1 / 60);
    expect((f.getBone('Pendant').quaternion.angleTo(still) * 180) / Math.PI).toBeLessThan(5);
    // switched off, the bones are their clip's again
    cloth.on = false;
    run(1 / 30);
    for (const b of HANG_BONES) expect(f.getBone(b).quaternion.angleTo(g.getBone(b).quaternion), b).toBeLessThan(1e-3);
  });

  it('goes with the part of the body it hangs on when a gesture is laid over a gait', () => {
    const L = gestureBones('L'), upper = gestureBones('upper'), head = gestureBones('head');
    for (const b of ['Tail', 'TailTip', 'LeftTail', 'RightTail', 'LeftEarring', 'RightEarring']) for (const p of [L, upper, head]) expect(p, b).toContain(b);
    for (const b of ['Pendant', 'PendantTip']) (expect(upper).toContain(b), expect(L).not.toContain(b));
    for (const b of ['BeltFront', 'LeftBelt', 'RightBelt']) for (const p of [L, upper, head, gestureBones('both')]) expect(p, b).not.toContain(b);
    for (const b of HANG_BONES) expect(BONE_NAMES).toContain(b);
  });

  it('has the tri-lens optics before the eyes, a tube to each', () => {
    for (const body of [{}, BODIES.largest, { headSize: 1.2, bust: 0.5 }]) {
      const f = make({ glasses: 'optics' }, { body });
      f.object.updateWorldMatrix(true, true);
      const hs = f.rig.dims.hs, K = f.rig.K, eyes = points(mesh(f, 'body_eye')), tubes = points(mesh(f, 'glasses_main'));
      for (const s of [1, -1]) {
        const e = eyes.filter((p) => p.x * s > 0), lo = e.reduce((m, p) => m.min(p), new Vector3(9, 9, 9)), hi = e.reduce((m, p) => m.max(p), new Vector3(-9, -9, -9)), c = lo.clone().add(hi).multiplyScalar(0.5);
        // what stands out furthest in front on this side is a ring about the line the eye looks along
        const front = tubes.filter((p) => p.x * s > 0.012 * K && p.z > hi.z + 0.02 * hs * K);
        expect(front.length, 'a tube').toBeGreaterThan(10);
        const a = front.reduce((m, p) => m.min(p), new Vector3(9, 9, 9)), z = front.reduce((m, p) => m.max(p), new Vector3(-9, -9, -9));
        expect(Math.abs((a.x + z.x) / 2 - c.x), 'across').toBeLessThan(0.012 * hs * K);
        expect(Math.abs((a.y + z.y) / 2 - c.y), 'up').toBeLessThan(0.014 * hs * K);
      }
    }
  });
});
