import { describe, expect, it } from 'vitest';
import { SkinnedMesh } from 'three';
import '../src/node';
import { BODY_PARAMS, BodyParams, BONE_NAMES, CLIP_GROUPS, CLIP_INFO, exportGLB, Flexoid, FlexoidConfig, listParts, PRESETS, randomConfig, SLOTS } from '../src';

const BODIES: Record<string, Partial<BodyParams>> = {
  default: {},
  smallest: Object.fromEntries(BODY_PARAMS.map((p) => [p.key, p.min])),
  largest: Object.fromEntries(BODY_PARAMS.map((p) => [p.key, p.max])),
  chibi: { height: 1.2, headSize: 1.6, legLength: 0.8, belly: 0.6 },
};

function check(f: Flexoid, what: string): void {
  let meshes = 0;
  f.object.traverse((o) => {
    if (!(o instanceof SkinnedMesh)) return;
    meshes++;
    const g = o.geometry;
    const pos = g.getAttribute('position');
    const nor = g.getAttribute('normal');
    const sw = g.getAttribute('skinWeight');
    const si = g.getAttribute('skinIndex');
    expect(pos.count, `${what}: ${o.name} has vertices`).toBeGreaterThan(0);
    for (let i = 0; i < pos.count; i++) {
      const ok = isFinite(pos.getX(i)) && isFinite(pos.getY(i)) && isFinite(pos.getZ(i)) && isFinite(nor.getX(i)) && isFinite(nor.getY(i)) && isFinite(nor.getZ(i));
      if (!ok) throw new Error(`${what}: ${o.name} vertex ${i} is not finite`);
      const n = Math.hypot(nor.getX(i), nor.getY(i), nor.getZ(i));
      if (Math.abs(n - 1) > 1e-3) throw new Error(`${what}: ${o.name} normal ${i} has length ${n}`);
      const w = sw.getX(i) + sw.getY(i) + sw.getZ(i) + sw.getW(i);
      if (Math.abs(w - 1) > 1e-4) throw new Error(`${what}: ${o.name} weights of vertex ${i} sum to ${w}`);
      if (Math.max(si.getX(i), si.getY(i), si.getZ(i), si.getW(i)) >= f.skeleton.bones.length) throw new Error(`${what}: ${o.name} bone index out of range`);
    }
    const idx = g.index!;
    expect(idx.count % 3, `${what}: ${o.name} index count`).toBe(0);
    for (let i = 0; i < idx.count; i++) if (idx.getX(i) >= pos.count) throw new Error(`${what}: ${o.name} index out of range`);
    expect(Array.isArray(o.material), `${what}: ${o.name} has one material`).toBe(false);
  });
  expect(meshes).toBeGreaterThan(0);
}

describe('catalogue', () => {
  it('has parts in every slot', () => {
    for (const slot of SLOTS) expect(listParts(slot).length, slot).toBeGreaterThan(1);
  });

  for (const slot of SLOTS) {
    it(`every ${slot} builds a valid mesh on every body`, () => {
      for (const part of listParts(slot)) {
        for (const [bodyName, body] of Object.entries(BODIES)) {
          const f = new Flexoid({ body, parts: { [slot]: part.id } });
          check(f, `${slot}/${part.id} on ${bodyName}`);
          expect(f.getMeshes(slot).length, `${slot}/${part.id} on ${bodyName} produced geometry`).toBeGreaterThan(0);
          f.dispose();
        }
      }
    });
  }

  it('builds at low and high detail', () => {
    for (const detail of [0.6, 1.6]) {
      const f = new Flexoid({ ...PRESETS.Knight, detail });
      check(f, `detail ${detail}`);
      f.dispose();
    }
  });
});

describe('configuration', () => {
  it('round-trips through JSON', () => {
    for (const [name, preset] of Object.entries(PRESETS)) {
      const a = new Flexoid(preset);
      const json = JSON.parse(JSON.stringify(a.toJSON())) as FlexoidConfig;
      const b = new Flexoid(json);
      expect(b.toJSON(), name).toEqual(a.toJSON());
      expect(b.stats(), name).toEqual(a.stats());
    }
  });

  it('presets only reference parts that exist', () => {
    for (const [name, preset] of Object.entries(PRESETS)) {
      const f = new Flexoid(preset);
      for (const slot of SLOTS) {
        const want = preset.parts?.[slot];
        const id = typeof want === 'string' ? want : (want?.id ?? null);
        expect(f.getPart(slot)?.id ?? null, `${name}.${slot}`).toBe(id);
      }
    }
  });

  it('random characters are repeatable and valid', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const cfg = randomConfig(seed);
      expect(randomConfig(seed)).toEqual(cfg);
      const f = new Flexoid(cfg);
      check(f, `random ${seed}`);
      f.dispose();
    }
  });

  it('swaps parts and recolours in place', () => {
    const f = new Flexoid();
    f.setPart('hat', 'wizard');
    expect(f.getPart('hat')?.id).toBe('wizard');
    f.setPartColor('hat', 'main', '#ff0000');
    expect(f.toJSON().parts?.hat).toEqual({ id: 'wizard', colors: { main: '#ff0000' } });
    f.setPart('hat', null);
    expect(f.getPart('hat')).toBeNull();
    expect(f.getMeshes('hat')).toEqual([]);
    f.setBody({ height: 99 });
    expect(f.getBody().height).toBe(2.3);
  });
});

describe('animation', () => {
  it('bakes every clip with finite, loopable keys', () => {
    for (const body of Object.values(BODIES)) {
      const f = new Flexoid({ body });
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
    }
  });

  it('files every clip in a group and has the set a story game asks for', () => {
    for (const name of Flexoid.animations) expect(CLIP_GROUPS, name).toContain(CLIP_INFO[name].group);
    for (const group of CLIP_GROUPS) expect(Flexoid.animations.some((n) => CLIP_INFO[n].group === group), group).toBe(true);
    for (const name of ['Idle', 'Walk', 'Run', 'Jump', 'Sneak', 'Climb', 'Talk', 'Nod', 'Point', 'PickUp', 'Interact', 'Give', 'Punch', 'Hit', 'Die'] as const) {
      expect(Flexoid.animations, name).toContain(name);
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

describe('export', () => {
  it('writes a GLB with one skeleton, skinned meshes and all animations', async () => {
    const f = new Flexoid(PRESETS.Knight);
    f.play('Run', { fade: 0 });
    f.update(0.2);
    const before = f.bones.LeftUpperLeg.quaternion.clone();
    const glb = await exportGLB(f);
    expect(f.bones.LeftUpperLeg.quaternion.equals(before), 'pose restored after export').toBe(true);
    const view = new DataView(glb);
    expect(view.getUint32(0, true)).toBe(0x46546c67); // "glTF"
    const jsonLen = view.getUint32(12, true);
    const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, jsonLen)));
    expect(json.animations.length).toBe(Flexoid.animations.length - 1);
    expect(json.skins.length).toBeGreaterThan(0);
    for (const skin of json.skins) expect(skin.joints.length).toBe(BONE_NAMES.length);
    const joints = new Set<number>(json.skins.flatMap((s: { joints: number[] }) => s.joints));
    expect(joints.size, 'all meshes share one set of joints').toBe(BONE_NAMES.length);
    const names = json.nodes.map((n: { name: string }) => n.name);
    for (const bone of ['Hips', 'Head', 'LeftHand', 'RightFoot']) expect(names).toContain(bone);
    expect(json.meshes.length).toBeGreaterThan(5);
  });
});
