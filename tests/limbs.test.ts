import { describe, expect, it } from 'vitest';
import { AnimationMixer, Box3, Object3D, SkinnedMesh, Vector3 } from 'three';
import '../src/node';
import { BONE_NAMES, catalogueText, CONDITIONS, configSchema, describeCatalogue, exportGLB, Flexoid, FlexoidConfig, listParts, LIMB_SLOTS, Missing, PRESETS, randomConfig, randomPerson, THEMES, validateConfig, withinLimits } from '../src';

const DRESSED = { hair: 'short', top: 'longsleeve', bottom: 'jeans', boots: 'combat', gloves: 'short' };
const PEOPLE: FlexoidConfig[] = [{}, { age: 'child' }, { build: 'heavy' }, { frame: 'feminine', build: 'average' }];
const _p = new Vector3();

/** The vertices of a figure as posed, in metres, with the bone each hangs on most: all of them, or those of the meshes whose name starts with `prefix`. */
function posed(f: Flexoid, prefix = ''): { p: Vector3; bone: string }[] {
  f.object.updateMatrixWorld(true);
  const out: { p: Vector3; bone: string }[] = [];
  f.object.traverse((o) => {
    if (!(o instanceof SkinnedMesh) || !o.name.startsWith(prefix)) return;
    const g = o.geometry, si = g.getAttribute('skinIndex'), used = new Set<number>();
    for (let i = 0; i < g.index!.count; i++) used.add(g.index!.getX(i));
    for (const v of used) out.push({ p: o.applyBoneTransform(v, _p.fromBufferAttribute(g.getAttribute('position'), v)).clone().applyMatrix4(o.matrixWorld), bone: BONE_NAMES[si.getX(v)] });
  });
  return out;
}
const on = (f: Flexoid, bones: RegExp, prefix = '') => posed(f, prefix).filter((v) => bones.test(v.bone)).length;

describe('a limb missing', () => {
  it('builds every false leg, hand and aid on several bodies, either side, at every wear level', () => {
    const legs = listParts('falseleg'), hands = listParts('falsehand'), aids = listParts('aid');
    expect([legs.length, hands.length, aids.length]).toEqual([5, 6, 5]);
    let n = 0;
    for (const who of PEOPLE) {
      for (let i = 0; i < 6; i++) {
        const missing: Missing = { leg: (i + n) % 2 ? 'L' : 'R', legAt: i % 3 ? 'shin' : 'thigh', hand: i % 2 ? 'R' : 'L', handAt: i % 4 < 2 ? 'wrist' : 'forearm' };
        const f = new Flexoid({ ...who, missing, condition: CONDITIONS[(i + n) % 4], parts: { ...DRESSED, falseleg: legs[i % 5].id, falsehand: hands[i].id, aid: aids[i % 5].id } });
        for (const slot of LIMB_SLOTS) expect(f.getMeshes(slot).length, `${JSON.stringify(who)} ${f.getPart(slot)!.id}`).toBeGreaterThan(0);
        for (const v of posed(f)) if (!isFinite(v.p.x + v.p.y + v.p.z)) throw new Error('a vertex is not finite');
        expect(f.toJSON().missing).toEqual(missing);
        f.dispose();
        n++;
      }
    }
  });

  it('takes the limb away: no skin, boot, trouser leg or glove past the stump, and nothing gone on the other side', () => {
    for (const side of ['L', 'R'] as const) {
      const S = side === 'L' ? 'Left' : 'Right', O = side === 'L' ? 'Right' : 'Left';
      const whole = new Flexoid({ parts: DRESSED });
      const f = new Flexoid({ parts: DRESSED, missing: { leg: side, hand: side } });
      const past = new RegExp(`^${S}(Foot|Toes|Hand|Thumb|Index|Middle|Ring|Little)`);
      expect(on(whole, past)).toBeGreaterThan(500);
      expect(on(f, past)).toBe(0);
      expect(on(f, new RegExp(`^${S}`), 'boots_')).toBe(0);
      expect(on(f, new RegExp(`^${S}`), 'gloves_')).toBe(0);
      const other = new RegExp(`^${O}(LowerLeg|Foot|Toes|LowerArm|Hand|Thumb|Index|Middle|Ring|Little)`);
      expect(on(f, other)).toBe(on(whole, other));
      // the trouser leg ends at the stump: nothing of it is as low as the other knee's shin
      const low = (x: Flexoid, s: string) => Math.min(...posed(x, 'bottom_').filter((v) => v.bone === `${s}LowerLeg`).map((v) => v.p.y));
      expect(low(f, S)).toBeGreaterThan(low(f, O) + 0.15);
      // above the knee nothing is left on the lower leg, and on the forearm the sleeve is cut too
      f.setMissing({ leg: side, legAt: 'thigh', hand: side, handAt: 'forearm' });
      expect(on(f, new RegExp(`^${S}(LowerLeg|Foot|Toes|Hand)`))).toBe(0);
      const far = (x: Flexoid) => Math.max(...posed(x, 'top_').filter((v) => v.bone === `${S}LowerArm`).map((v) => Math.abs(v.p.x)));
      expect(far(f)).toBeLessThan(far(whole) - 0.05);
      // and back again it is the figure it was
      f.setMissing(null);
      expect(on(f, /./)).toBe(on(whole, /./));
      whole.dispose();
      f.dispose();
    }
  });

  it('stands a false leg on the floor in Idle and in the middle of a step', () => {
    for (const who of PEOPLE) {
      for (const id of ['pegleg', 'scrapleg', 'pylon', 'blade', 'cyberleg']) {
        for (const legAt of ['shin', 'thigh'] as const) {
          const f = new Flexoid({ ...who, missing: { leg: 'L', legAt }, parts: { bottom: 'shorts', falseleg: id } });
          const height = new Box3().setFromPoints(posed(f).map((v) => v.p)).max.y;
          const tip = () => Math.min(...posed(f, 'falseleg_').map((v) => v.p.y)) / height;
          expect(Math.abs(tip()), `${id} ${legAt} at rest`).toBeLessThan(0.004);
          f.play('Idle');
          f.update(0.5);
          expect(Math.abs(tip()), `${id} ${legAt} ${JSON.stringify(who)} in Idle`).toBeLessThan(0.012);
          // the lowest it gets over a stride is the floor, as for the foot it stands in for
          f.play('Walk');
          let low = Infinity;
          for (let t = 0; t < 1.2; t += 0.04) {
            f.update(t === 0 ? 0 : 0.04);
            low = Math.min(low, tip());
          }
          expect(Math.abs(low), `${id} ${legAt} ${JSON.stringify(who)} in Walk`).toBeLessThan(0.02);
          f.dispose();
        }
      }
    }
  });

  it('stands a cane, a crutch and a staff on the floor in Idle, in the hand that suits, closed on it', () => {
    for (const who of PEOPLE) {
      for (const [id, missing, hand] of [['cane', null, 'R'], ['cane', { leg: 'R' }, 'L'], ['crutch', { leg: 'R' }, 'R'], ['crutch', { leg: 'L' }, 'L'], ['elbowcrutch', { leg: 'L', hand: 'L' }, 'R'], ['stick', null, 'R'], ['crook', { leg: 'R' }, 'L']] as const) {
        const f = new Flexoid({ ...who, ...(missing ? { missing } : {}), parts: { ...DRESSED, aid: id } });
        const S = hand === 'L' ? 'Left' : 'Right';
        expect(on(f, new RegExp(`^${S}Hand$`), 'aid_'), `${id} in the ${S} hand`).toBeGreaterThan(0);
        expect(on(f, /./, 'aid_')).toBe(on(f, new RegExp(`^${S}Hand$`), 'aid_'));
        f.play('Idle');
        f.update(0.5);
        const height = new Box3().setFromPoints(posed(f).map((v) => v.p)).max.y;
        expect(Math.abs(Math.min(...posed(f, 'aid_').map((v) => v.p.y)) / height), `${id} ${JSON.stringify(who)}`).toBeLessThan(0.02);
        // the fingers are round the handle, and the other hand's are the clip's
        const curl = (s: string) => 2 * Math.acos(Math.min(1, Math.abs(f.getBone(`${s}IndexProximal` as never).quaternion.w)));
        expect(curl(S)).toBeGreaterThan(0.8);
        f.setPart('aid', { id, mirror: true });
        expect(on(f, new RegExp(`^${S}Hand$`), 'aid_')).toBe(0);
        f.dispose();
      }
    }
  });

  it('walks its aid in the clip itself: the foot of it stands while the body goes over it and is lifted on, and a run carries it', () => {
    for (const [who, id] of [[{}, 'cane'], [{ age: 'elder' }, 'stick'], [{ build: 'heavy' }, 'crook'], [{ missing: { leg: 'R' } }, 'crutch']] as [FlexoidConfig, string][]) {
      const f = new Flexoid({ ...who, parts: { ...DRESSED, aid: id } });
      const height = new Box3().setFromPoints(posed(f).map((v) => v.p)).max.y, what = `${id} ${JSON.stringify(who)}`;
      // (the clip on a mixer of its own: nothing the live figure does is in it)
      const lows = (name: 'Walk' | 'Limp' | 'Run') => {
        const mixer = new AnimationMixer(f.object), clip = f.getClip(name), n = Math.round(clip.duration * 30), out: number[] = [];
        mixer.clipAction(clip).play();
        for (let i = 0; i < n; i++) {
          mixer.setTime(i / 30);
          out.push(Math.min(...posed(f, 'aid_').map((v) => v.p.y)) / height);
          if (i % 5 === 0) expect(withinLimits(f).map((s) => `${s.joint} ${s.what}`), `${what} ${name} frame ${i}`).toEqual([]);
        }
        mixer.stopAllAction();
        mixer.uncacheRoot(f.object);
        return out;
      };
      for (const name of ['Walk', 'Limp'] as const) {
        const low = lows(name);
        expect(Math.min(...low), `${what} ${name}: not under the floor`).toBeGreaterThan(-0.008);
        expect(low.filter((y) => y < 0.004).length, `${what} ${name}: frames it stands`).toBeGreaterThan(5);
        expect(Math.max(...low), `${what} ${name}: lifted on`).toBeGreaterThan(0.012);
      }
      expect(Math.min(...lows('Run')), `${what}: carried in a run`).toBeGreaterThan(0.03);
      f.dispose();
    }
  });

  it('keeps its aid on the floor where it sits and talks, and does with the free hand what one hand does', () => {
    for (const id of ['cane', 'stick']) {
      const f = new Flexoid({ parts: { ...DRESSED, aid: id } });
      const height = new Box3().setFromPoints(posed(f).map((v) => v.p)).max.y;
      for (const [name, stands] of [['Talk', true], ['Wave', true], ['Sit', false], ['Kneel', false], ['Bow', false]] as const) {
        const clip = f.getClip(name);
        f.play(name, { fade: 0 });
        for (let i = 0; i <= 6; i++) {
          f.mixer.setTime((clip.duration * i) / 6.5);
          const low = Math.min(...posed(f, 'aid_').map((v) => v.p.y)) / height;
          expect(low, `${id} ${name} at ${i}: not under the floor`).toBeGreaterThan(-0.012);
          if (stands) expect(low, `${id} ${name} at ${i}: on it`).toBeLessThan(0.012);
        }
      }
      // a wave is the right hand's, which has the aid: this one waves with the left; a turn is nobody's hand
      expect(f.getClip('Wave').userData.mirrored, `${id}: Wave`).toBe(true);
      expect(f.getClip('Drink').userData.mirrored, `${id}: Drink`).toBe(true);
      expect(!!f.getClip('TurnLeft').userData.mirrored).toBe(false);
      expect(!!f.getClip('Walk').userData.mirrored).toBe(false);
      f.play('Wave', { fade: 0 });
      f.mixer.setTime(1.2);
      f.object.updateMatrixWorld(true);
      const y = (bone: string) => f.getBone(bone as never).getWorldPosition(new Vector3()).y;
      expect(y('LeftHand'), `${id}: the free hand is the one up`).toBeGreaterThan(y('RightHand') + 0.3 * height);
      // with the aid in the other hand the clip is as it is written, and without one too
      f.setPart('aid', { id, mirror: true });
      expect(!!f.getClip('Wave').userData.mirrored).toBe(false);
      f.setPart('aid', null);
      expect(!!f.getClip('Wave').userData.mirrored).toBe(false);
      f.dispose();
    }
  });

  it('holds nothing in a hand that is gone, and holds as ever in a false one', () => {
    const f = new Flexoid({ missing: { hand: 'R' }, parts: DRESSED });
    const thing = new Object3D();
    expect(f.hold(thing, 'R').holding('R')).toBe(null);
    expect(f.hold(thing, 'L').holding('L')).toBe(thing);
    f.release('L');
    f.setPart('falsehand', 'hook');
    expect(f.hold(thing, 'R').holding('R')).toBe(thing);
    expect(thing.parent).toBe(f.grips.R);
    // a hand with fingers has them on the finger bones; a carved one is in one piece
    f.setPart('falsehand', 'cyberhand');
    expect(on(f, /^RightIndex/, 'falsehand_')).toBeGreaterThan(0);
    f.setPart('falsehand', 'woodhand');
    expect(on(f, /^Right(Thumb|Index|Middle|Ring|Little)/, 'falsehand_')).toBe(0);
    expect(on(f, /^RightHand$/, 'falsehand_')).toBeGreaterThan(100);
    f.dispose();
  });

  it('is a game build at every level, and a file', async () => {
    const config: FlexoidConfig = { missing: { leg: 'R', hand: 'L', handAt: 'forearm' }, parts: { ...DRESSED, top: 'coat', cape: 'classic', falseleg: 'pylon', falsehand: 'hook', aid: 'elbowcrutch' } };
    const full = new Flexoid(config);
    const box = new Box3().setFromPoints(posed(full).map((v) => v.p));
    for (const lod of [0, 1, 2, 3] as const) {
      const g = new Flexoid(config, { game: { lod } });
      const pts = posed(g);
      // nothing where the foot and the hand were, and the false leg and the crutch still reach the floor
      expect(pts.filter((v) => /^(Left(Index|Thumb|Middle)|Right(Foot|Toes))/.test(v.bone) && !(v.p.y < 0.2)).length, `lod ${lod}`).toBe(0);
      const low = new Box3().setFromPoints(pts.map((v) => v.p)).min.y;
      expect(Math.abs(low - box.min.y), `lod ${lod}`).toBeLessThan(0.02);
      expect(pts.filter((v) => v.p.y < 0.05 && v.p.x < -0.02 && v.bone.startsWith('Right')).length, `lod ${lod}: the foot and the tip`).toBeGreaterThan(3);
      g.dispose();
    }
    const glb = (await exportGLB(full, { animations: ['Idle', 'Limp'] })) as ArrayBuffer;
    const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, new DataView(glb).getUint32(12, true))));
    const names: string[] = json.nodes.map((n: { name?: string }) => n.name ?? '');
    for (const part of ['falseleg_main', 'falseleg_foot', 'falsehand_main', 'aid_main']) expect(names, part).toContain(part);
    expect(names.some((n) => n.startsWith('boots_'))).toBe(true);
    full.dispose();
  });

  it('is in the catalogue, the schema and the validation, and in nobody by chance', () => {
    const cat = describeCatalogue();
    expect(cat.missing.map((m) => m.key)).toEqual(['leg', 'legAt', 'hand', 'handAt']);
    for (const slot of LIMB_SLOTS) for (const p of cat.slots.find((s) => s.id === slot)!.parts) expect(p.about.length, p.id).toBeGreaterThan(30);
    expect(catalogueText('historic')).toMatch(/pegleg[^]*## Missing limbs/);
    for (const theme of THEMES) for (const slot of LIMB_SLOTS) expect(listParts(slot, theme).length, `${slot} in ${theme}`).toBeGreaterThan(0);
    // asked for only on request
    const plain = configSchema('modern') as any, asked = configSchema('modern', { limbs: true }) as any;
    expect(plain.properties.missing).toBeUndefined();
    expect(plain.properties.parts.properties.falseleg).toBeUndefined();
    expect(asked.properties.missing.properties.leg.enum).toEqual(['none', 'L', 'R']);
    expect(asked.properties.parts.properties.falseleg.properties.id.enum).toEqual(['pylon', 'blade', 'none']);
    expect(asked.required).toContain('missing');

    const good: FlexoidConfig = { missing: { leg: 'L', legAt: 'thigh' }, parts: { bottom: 'jeans', falseleg: 'pegleg', aid: { id: 'crutch', mirror: true } } };
    expect(validateConfig(good)).toEqual({ config: good, changes: [] });
    const fixed = validateConfig({ missing: { leg: 'left', legAt: 'hip', hand: 'none', handAt: 'forearm', arm: 'R' }, parts: { bottom: 'jeans', falseleg: 'Peg leg', falsehand: 'hook' } });
    expect(fixed.config.missing).toEqual({ leg: 'L' });
    expect(fixed.config.parts).toEqual({ bottom: 'jeans', falseleg: 'pegleg', falsehand: null });
    expect(fixed.changes.map((c) => c.path).sort()).toEqual(['missing.arm', 'missing.handAt', 'missing.leg', 'missing.legAt', 'parts.falsehand', 'parts.falseleg']);
    expect(validateConfig({ parts: { bottom: 'jeans', falseleg: 'blade' } }).config.parts!.falseleg).toBe(null);
    expect(validateConfig({ missing: { leg: 'R' }, parts: { bottom: 'jeans', falseleg: 'cyberleg' } }, 'historic').config.parts!.falseleg).toBe(null);

    for (const config of Object.values(PRESETS)) {
      expect(config.missing).toBeUndefined();
      for (const slot of LIMB_SLOTS) expect(config.parts?.[slot] ?? null).toBe(null);
    }
    for (let seed = 1; seed <= 40; seed++) {
      for (const theme of THEMES) {
        for (const c of [randomConfig(seed, { theme }), randomPerson(seed, { theme, walk: 'labourer' })]) {
          expect(c.missing).toBeUndefined();
          for (const slot of LIMB_SLOTS) expect(c.parts?.[slot] ?? null).toBe(null);
        }
        // asked for, it is the same character with a limb gone and what that world wears there
        const m = randomConfig(seed, { theme, missing: true }), was = randomConfig(seed, { theme });
        expect(m.missing!.leg || m.missing!.hand).toBeTruthy();
        expect({ ...m, missing: undefined, parts: { ...m.parts, falseleg: undefined, falsehand: undefined, aid: undefined } }).toEqual({ ...was, missing: undefined, parts: { ...was.parts, falseleg: undefined, falsehand: undefined, aid: undefined } });
        expect(validateConfig(m, theme).changes.filter((c) => /missing|false|aid/.test(c.path))).toEqual([]);
        expect(randomPerson(seed, { theme, walk: 'guard', missing: { hand: 'L' } }).missing).toEqual({ hand: 'L', handAt: 'wrist' });
      }
    }
  });
});
