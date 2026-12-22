import { describe, expect, it } from 'vitest';
import { Quaternion, SkinnedMesh, Vector3 } from 'three';
import '../src/node';
import { BONE_NAMES, CLIP_INFO, ClipName, Cloth, Flexoid, FlexoidConfig, LAP_BONES, LAP_TURN, PRESETS, Ragdoll, SlotId } from '../src';

const DT = 1 / 60;
const run = (f: Flexoid, cloth: Cloth, secs: number, each?: () => void) => {
  for (let i = 0; i < secs * 60; i++) (f.update(DT), each?.(), cloth.update(DT), f.object.updateWorldMatrix(true, true));
};
/** A point as the chest sees it: x to its left, y up its spine, z out of its front. */
const fromChest = (f: Flexoid, p: Vector3) => p.clone().sub(f.getBone('Chest').getWorldPosition(new Vector3())).applyQuaternion(f.getBone('Chest').getWorldQuaternion(new Quaternion()).invert());

describe('a cape and a hem as cloth', () => {
  // a robe to the ankles and a cape to the calves
  const f = new Flexoid(PRESETS.Wizard), cloth = new Cloth(f), K = f.rig.K;

  it('hangs down the back at rest, trails when the body goes, and is the same every time', () => {
    expect(cloth.has).toEqual({ cape: true, hem: true, hang: false });
    f.play('Idle', { fade: 0 });
    run(f, cloth, 1.5);
    const P = cloth.points, rest = P[4].clone();
    for (let i = 1; i < 5; i++) expect(P[i].y, `joint ${i} below the one above`).toBeLessThan(P[i - 1].y - 0.1 * K);
    expect(Math.hypot(P[4].x - P[0].x, P[4].z - P[0].z), 'straight down').toBeLessThan(0.2 * K);
    // the bones are where the points are
    expect(f.getBone('Cape4').getWorldPosition(new Vector3()).distanceTo(P[3])).toBeLessThan(0.01);
    // carried through the scene at a run, it streams out behind, and it comes down again when the body stops
    run(f, cloth, 1.5, () => (f.object.position.z += 3.5 * DT));
    expect(P[0].z - P[4].z, 'trails').toBeGreaterThan(0.35 * K);
    expect(P[4].y, 'lifted').toBeGreaterThan(rest.y + 0.08 * K);
    run(f, cloth, 2);
    expect(P[0].z - P[4].z, 'hangs again').toBeLessThan(0.22 * K);
    // the same on a body that stays on the spot and is said to be going
    const g = new Flexoid(PRESETS.Wizard), other = new Cloth(g), twice = new Cloth(new Flexoid(PRESETS.Wizard));
    for (const [h, c] of [[g, other], [(twice as any).flex as Flexoid, twice]] as const) {
      h.play('Run', { fade: 0 });
      c.going.set(0, 0, CLIP_INFO.Run.speed!);
      run(h, c, 1.5);
    }
    expect(other.points[0].z - other.points[4].z).toBeGreaterThan(0.3 * K);
    for (let i = 0; i < 5; i++) expect(other.points[i].distanceTo(twice.points[i])).toBeLessThan(1e-9);
  });

  it('stays out of the back and off the ground through a run, a crouch and a kick, and the hem within its room', () => {
    f.object.position.set(0, 0, 0);
    cloth.reset();
    for (const clip of ['Run', 'Crouch', 'Kick', 'Sit'] as const) {
      f.play(clip, { fade: 0 });
      cloth.going.set(0, 0, CLIP_INFO[clip].speed ?? 0);
      run(f, cloth, 1.2);
      for (let n = 0; n < 30; n++) {
        run(f, cloth, 1 / 60);
        for (let i = 1; i < 5; i++) {
          expect(cloth.points[i].y, `${clip}: joint ${i} over the ground`).toBeGreaterThan(0.02 * K);
          const c = fromChest(f, cloth.points[i]);
          if (c.y > -0.26 * K && c.y < 0.3 * K) expect(c.z, `${clip}: joint ${i} behind the back`).toBeLessThan(-0.1 * K);
        }
        for (const s of ['Left', 'Right'] as const) {
          // the hem's bone is off its shin by no more than the cloth leaves room for
          const off = 2 * Math.acos(Math.min(1, Math.abs(f.getBone(`${s}Hem`).quaternion.w)));
          expect(off, `${clip}: ${s} hem`).toBeLessThan(0.75);
        }
      }
    }
    // switched off, the bones are the clip's again: the hem its shin
    cloth.on = false;
    run(f, cloth, 0.1);
    expect(Math.abs(f.getBone('LeftHem').quaternion.w)).toBeCloseTo(1, 6);
    cloth.on = true;
  });

  it('lies down with a body that lies', () => {
    cloth.going.set(0, 0, 0);
    f.play('Idle', { fade: 0 });
    const doll = new Ragdoll(f);
    run(f, cloth, 0.3, () => doll.update(DT));
    // shoved from behind: down on its front, the cape over its back
    doll.start({ blow: { bone: 'Chest', dir: new Vector3(0, 0, 1), speed: 3 } });
    run(f, cloth, 3.5, () => doll.update(DT));
    const chest = f.getBone('Chest').getWorldPosition(new Vector3()).y;
    for (let i = 1; i < 5; i++) expect(cloth.points[i].y, `joint ${i} down with it`).toBeLessThan(chest + 0.22 * K);
    expect(cloth.points[4].y, 'its end on the ground or on the legs').toBeLessThan(0.3 * K);
  });
});

describe('cloth that hangs from the hips, where the thighs are lifted under it', () => {
  const turn = (q: Quaternion) => 2 * Math.acos(Math.min(1, Math.abs(q.w)));
  const at = (f: Flexoid, clip: ClipName, t: number) => (f.stop(), f.play(clip, { fade: 0 }), f.mixer.setTime(t), f.object.updateMatrixWorld(true));
  // (the bones that lay cloth on a leg; `Bend` and `Fall` are the knee's and the plumb line's)
  const LAPS = LAP_BONES.filter((b) => !b.endsWith('Bend') && !b.endsWith('Fall'));
  /**
   * How far the cloth in front of the left thigh is off the thigh's skin (or off the trousers on it, `under`), least and
   * most, in metres at 1.75 m: each point of it against the nearest of what is under it, both from the thigh's own line.
   * From 45 % of the way down: above that is the fold of the hip.
   */
  const off = (f: Flexoid, slot: SlotId, under?: SlotId): [number, number, number] => {
    const K = f.rig.K, hip = f.getBone('LeftUpperLeg').getWorldPosition(new Vector3()), ax = f.getBone('LeftLowerLeg').getWorldPosition(new Vector3()).sub(hip);
    const len = ax.length(), up = new Vector3(0, 1, 0).addScaledVector(ax.normalize(), -ax.y).normalize(), side = new Vector3().crossVectors(ax, up), v = new Vector3();
    const about = (m: SkinnedMesh, bones: RegExp, least: number) => {
      const out: number[][] = [], si = m.geometry.getAttribute('skinIndex'), sw = m.geometry.getAttribute('skinWeight');
      for (let i = 0; i < si.count; i++) {
        let w = 0;
        for (let k = 0; k < 4; k++) if (bones.test(BONE_NAMES[si.getComponent(i, k)])) w += sw.getComponent(i, k);
        if (w < least) continue;
        m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).sub(hip);
        out.push([v.dot(ax), Math.atan2(v.dot(side), v.dot(up)), Math.hypot(v.dot(side), v.dot(up)), v.dot(side)]);
      }
      return out;
    };
    const skin = (under ? (f.getMeshes(under) as SkinnedMesh[]) : [f.getMeshes('body').find((m) => m.name === 'body_skin') as SkinnedMesh]).flatMap((m) => about(m, /^LeftUpperLeg$/, 0.5));
    let n = 0, lo = Infinity, hi = -Infinity;
    for (const m of f.getMeshes(slot) as SkinnedMesh[]) for (const [t, th, r, s] of about(m, /^Left(UpperLeg|Lap)$/, 0.6)) {
      if (t < 0.45 * len || t > 0.8 * len || Math.abs(s) > 0.04 * K || Math.abs(th) > 1.5) continue;
      let gap = 0, best = Infinity;
      for (const [bt, bth, br] of skin) {
        const d = Math.hypot(bt - t, (bth - th) * br);
        if (d < best) (best = d, gap = r - br);
      }
      if (best < 0.02 * K) (n++, (lo = Math.min(lo, gap / K)), (hi = Math.max(hi, gap / K)));
    }
    return [n, lo, hi];
  };

  it('is left as it hangs while a figure stands, walks and kneels, and is turned onto the legs in a seat, a squat and on the back', () => {
    const f = new Flexoid({ parts: { top: 'robe' } }, { faceResolution: 64 });
    f.workAt('Stir', { height: 0.4 });
    const through = (clip: ClipName, each: (what: string) => void) => {
      const d = f.getClip(clip).duration;
      for (let i = 0; i <= 16; i++) (at(f, clip, (d * i) / 16), each(`${clip} at ${((d * i) / 16).toFixed(2)}`));
    };
    for (const clip of ['Idle', 'Walk', 'Kneel', 'TPose'] as const) through(clip, (what) => {
      for (const b of [...LAPS, 'LeftFall', 'RightFall'] as const) expect(turn(f.getBone(b).quaternion), `${what}: ${b}`).toBeLessThan(1e-6);
    });
    // a hem that hangs from the hip goes most of the way with its shin and not all of it
    at(f, 'Walk', 0);
    let lag = 0;
    through('Walk', () => (lag = Math.max(lag, turn(f.getBone('LeftHem').quaternion) / Math.max(0.2, turn(f.getBone('LeftLowerLeg').quaternion)))));
    expect(lag).toBeGreaterThan(0.15);
    expect(lag).toBeLessThan(0.25);
    // both thighs lifted: all of the turn (and more where the knees are apart: the cloth sags between them), the hem the shin's, the knee's piece half way
    // (a crouch has its thighs a little short of level: nearly all of it)
    for (const clip of ['Sit', 'Write', 'Stir', 'Sleep', 'Drive', 'Crouch'] as const) through(clip, (what) => {
      const all = clip === 'Crouch' ? 0.9 : 0.99;
      for (const b of LAPS) expect(turn(f.getBone(b).quaternion), `${what}: ${b}`).toBeGreaterThan(LAP_TURN * all);
      for (const S of ['Left', 'Right'] as const) {
        const knee = turn(f.getBone(`${S}LowerLeg`).quaternion);
        expect(turn(f.getBone(`${S}Hem`).quaternion), `${what}: ${S} hem`).toBeLessThan(0.21 * (1 - all) * knee + 1e-3);
        // (half way from the thigh to what hangs in front below the knee)
        const below = f.getBone(`${S}LowerLeg`).quaternion.clone().multiply(f.getBone(`${S}Hem`).quaternion).multiply(f.getBone(`${S}Fall`).quaternion);
        expect(Math.abs(turn(f.getBone(`${S}Bend`).quaternion) / turn(below) - 0.5), `${what}: ${S} knee`).toBeLessThan(0.01);
      }
    });
    // in front, what hangs from a lifted knee hangs plumb where the shin goes back under the thigh (the haunches, feet under
    // a chair), and is the shin's where the shin is plumb or ahead of it (a chair, a car's seat)
    const lean = (bone: 'Fall' | 'LowerLeg') => {
      const q = f.getBone(`Left${bone}`).getWorldQuaternion(new Quaternion()), front = new Vector3(0, 0, 1).applyQuaternion(q), up = new Vector3(0, 1, 0).applyQuaternion(q);
      return Math.atan2(-front.y, up.y);
    };
    for (const clip of ['Stir', 'Write'] as const) through(clip, (what) => {
      expect(lean('LowerLeg'), `${what}: the shin goes back`).toBeGreaterThan(0.1);
      expect(Math.abs(lean('Fall')), `${what}: the cloth before it is plumb`).toBeLessThan(0.02);
    });
    for (const clip of ['Sit', 'Drive'] as const) through(clip, (what) => expect(Math.abs(lean('Fall') - Math.min(lean('LowerLeg'), 0)), what).toBeLessThan(0.02));
    // with the knee near the ground a hem has no room to hang: seated on the ground it stays with the shin
    through('SitGround', (what) => expect(turn(f.getBone('LeftFall').quaternion), what).toBeLessThan(0.02));
    // one thigh lifted and the other not, the cloth is a sheet drawn from the one to the other: never all of the turn
    // down onto the leg, and in a run held up off it by no more than a sheet pulled tight is
    for (const clip of ['Run', 'Sprint', 'Kick'] as const) through(clip, (what) => {
      for (const b of LAPS) {
        const q = f.getBone(b).quaternion, down = 2 * Math.asin(q.x * Math.sign(q.w));
        expect(down, `${what}: ${b}`).toBeLessThan(LAP_TURN - 1e-3);
        expect(down, `${what}: ${b}, held up`).toBeGreaterThan(-0.6);
      }
    });
    f.dispose();
  });

  it('leaves out a long skirt that a gown covers to the hem, and cuts it narrow under one that is torn off above it', () => {
    // how many corners the skirt is drawn with, and how far from the middle its hem stands
    const skirt = (top: string | null, bottom: string, condition: FlexoidConfig['condition'] = 'pristine') => {
      const f = new Flexoid({ frame: 'feminine', condition, parts: { top, bottom } }, { faceResolution: 64 });
      let n = 0, wide = 0;
      for (const m of f.getMeshes('bottom') as SkinnedMesh[]) {
        const p = m.geometry.getAttribute('position');
        n += p.count;
        for (let i = 0; i < p.count; i++) if (p.getY(i) < 0.3 * f.rig.K) wide = Math.max(wide, Math.hypot(p.getX(i), p.getZ(i)));
      }
      f.dispose();
      return { n, wide };
    };
    for (const bottom of ['longskirt', 'hitched']) {
      const plain = skirt('shirt', bottom);
      for (const gown of ['tubedress', 'seergown', 'peplos', 'robe']) expect(skirt(gown, bottom), `${bottom} under ${gown}`).toMatchObject({ wide: 0 });
      // a tunic ends far above it, a closed coat a hand above its hem
      const seen = skirt('checkedtunic', bottom).wide, coat = skirt('greatcoat', bottom).wide;
      expect(seen, `${bottom} under a tunic`).toBeGreaterThan(plain.wide * 0.8);
      expect(coat, `${bottom} under a greatcoat`).toBeGreaterThan(plain.wide * 0.5);
      expect(coat, `${bottom} under a greatcoat`).toBeLessThan(seen);
      const torn = skirt('stola', bottom, 'torn');
      expect(torn.wide, `${bottom} under a torn stola`).toBeGreaterThan(0);
      expect(torn.wide, `${bottom} under a torn stola`).toBeLessThan(skirt('shirt', bottom, 'torn').wide * 0.9);
    }
  });

  it('lies on the thighs of whoever sits or squats in it: a long skirt, an apron on it, a robe, a short dress on a child', () => {
    const WHO: [string, FlexoidConfig, SlotId, number, SlotId?][] = [
      ['a long skirt', { frame: 'feminine', parts: { top: 'shirt', bottom: 'longskirt' } }, 'bottom', 0.035],
      ['a waist apron on it', { frame: 'feminine', parts: { top: 'shirt', bottom: 'longskirt', harness: 'waistapron' } }, 'harness', 0.035],
      // (the thighs under trousers are not drawn: the apron is measured off the trousers)
      ['a bib apron over jeans', { parts: { top: 'shirt', bottom: 'jeans', harness: 'apron' } }, 'harness', 0.03, 'bottom'],
      ['a robe', { build: 'heavy', parts: { top: 'robe' } }, 'top', 0.04],
      // a short full skirt stands off as its cut does: it keeps half of that
      ['a dress on a child', { age: 'child', parts: { top: 'dress' } }, 'top', 0.075],
    ];
    for (const [what, config, slot, most, under] of WHO) {
      const f = new Flexoid(config, { faceResolution: 64 });
      f.workAt('Stir', { height: 0.4 });
      for (const clip of ['Sit', 'Write', 'Stir'] as const) {
        at(f, clip, 1);
        const [n, lo, hi] = off(f, slot, under);
        expect(n, `${what}, ${clip}: cloth over the thigh`).toBeGreaterThan(8);
        expect(lo, `${what}, ${clip}: outside the leg`).toBeGreaterThan(under ? 0.003 : 0.004);
        expect(hi, `${what}, ${clip}: down on it`).toBeLessThan(most);
      }
      // no point of it is on more than a leg's own bones and the hips': the four a vertex may have
      for (const m of f.getMeshes(slot) as SkinnedMesh[]) {
        const si = m.geometry.getAttribute('skinIndex'), sw = m.geometry.getAttribute('skinWeight');
        let laid = 0;
        for (let i = 0; i < si.count; i++) {
          let sum = 0, lap = 0;
          for (let k = 0; k < 4; k++) {
            sum += sw.getComponent(i, k);
            if ((LAPS as readonly string[]).includes(BONE_NAMES[si.getComponent(i, k)])) lap += sw.getComponent(i, k);
          }
          expect(sum, `${what}: ${m.name} vertex ${i}`).toBeCloseTo(1, 4);
          if (lap > 0.5) laid++;
        }
        if (m.name.endsWith('_main')) expect(laid, `${what}: ${m.name} has cloth that comes down`).toBeGreaterThan(20);
      }
      f.dispose();
    }
  });

  it('is left on the shin by a `Cloth` where it lies on it: a seated hem does not swing', () => {
    const f = new Flexoid(PRESETS.Wizard), cloth = new Cloth(f);
    for (const [clip, most] of [['Sit', 0.01], ['Crouch', 0.03]] as const) {
      f.play(clip, { fade: 0 });
      run(f, cloth, 1);
      run(f, cloth, 0.5, () => {
        for (const S of ['Left', 'Right'] as const) expect(turn(f.getBone(`${S}Hem`).quaternion), `${clip}: ${S} hem`).toBeLessThan(most);
      });
    }
    // and swings again on a body that walks
    f.play('Walk', { fade: 0 });
    let swing = 0;
    run(f, cloth, 2, () => (swing = Math.max(swing, turn(f.getBone('LeftHem').quaternion))));
    expect(swing).toBeGreaterThan(0.1);
    f.dispose();
  });
});
