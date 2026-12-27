import { describe, expect, it } from 'vitest';
import { AnimationClip, AnimationMixer, Box3, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, Quaternion, Raycaster, SkinnedMesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import '../src/node';
import { BONE_NAMES, CARRY_NAMES, CarryId, carryPoints, catalogueText, CLIP_INFO, ClipName, describeCatalogue, exportClips, exportGLB, fingerBones, Flexoid, FlexoidConfig, gestureBones, getPart, gripFrame, HandGrip, handSize, HANG_BONES, HELPER_BONES, HUNG, isHanded, ITEM, itemHand, listParts, makeProp, marksPassed, mirrorCarry, SLEEVED, SlotId, SLOTS, validateConfig } from '../src';
import { BODIES, check } from './kit';

/** (what hangs swings on over the end of a clip: it is in no pose) */
const HANGS: readonly string[] = HANG_BONES;

describe('things kept on the body', () => {
  const PEOPLE: Record<string, FlexoidConfig> = {
    child: { age: 'child' },
    elder: { age: 'elder' },
    slight: { build: 'slight' },
    heavy: { build: 'heavy' },
    bust: { frame: 'feminine', build: 'heavy' },
    hero: { build: 'heroic', parts: { cape: 'classic' } },
  };
  const ARMED = { hip: 'scabbard', back: 'sword', belt: 'gunbelt' };
  const DEG = Math.PI / 180;
  const world = (o: Object3D) => o.getWorldPosition(new Vector3());
  /** A clip at a time, by the mixer alone: nothing is handed over. */
  const at = (f: Flexoid, clip: ClipName, t: number, opts: { mirror?: boolean } = {}) => {
    f.stop();
    f.play(clip, { fade: 0, ...opts });
    f.mixer.setTime(t);
    f.object.updateMatrixWorld(true);
  };
  /** How far a hand's grip point is from a carry point, in metres at 1.75 m. */
  const miss = (f: Flexoid, hand: 'L' | 'R', id: CarryId) => world(f.grips[hand]).distanceTo(world(f.carry[id]!.node)) / f.rig.K;
  const markAt = (name: ClipName, kind: string) => CLIP_INFO[name].marks!.find((m) => m.kind === kind)!.t;
  const angle = (a: Quaternion, b: Quaternion) => {
    const d = a.clone().normalize().invert().multiply(b.clone().normalize());
    return (2 * Math.atan2(Math.hypot(d.x, d.y, d.z), Math.abs(d.w)) * 180) / Math.PI;
  };
  const read = (glb: ArrayBuffer) => JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, new DataView(glb).getUint32(12, true))));
  /** The same file with its pictures left out of the JSON: Node decodes none, and three's loader would stop at the first. */
  const noPictures = (glb: ArrayBuffer): ArrayBuffer => {
    const n = new DataView(glb).getUint32(12, true);
    const json = read(glb);
    for (const key of ['images', 'textures', 'samplers']) delete json[key];
    for (const m of json.materials ?? []) {
      for (const key of ['normalTexture', 'occlusionTexture', 'emissiveTexture']) delete m[key];
      for (const key of ['baseColorTexture', 'metallicRoughnessTexture']) delete m.pbrMetallicRoughness?.[key];
    }
    let text = JSON.stringify(json);
    while (text.length % 4) text += ' ';
    const head = new TextEncoder().encode(text), rest = new Uint8Array(glb, 20 + n);
    const out = new Uint8Array(20 + head.length + rest.length), view = new DataView(out.buffer);
    out.set(new Uint8Array(glb, 0, 20));
    view.setUint32(8, out.length, true);
    view.setUint32(12, head.length, true);
    out.set(head, 20);
    out.set(rest, 20 + head.length);
    return out.buffer;
  };
  const DRAWS = [
    ['DrawSword', 'SheatheSword', 'Guard', 'hipL'],
    ['DrawPistol', 'HolsterPistol', 'AimPistol', 'thighR'],
    ['DrawBack', 'SheatheBack', 'Guard', 'backR'],
  ] as const;
  // the dagger hangs in the hip slot as the scabbard does: it is worn in an outfit of its own
  const DAGGER = ['DrawDagger', 'SheatheDagger', 'Guard', 'hipR'] as const;

  it('says in the catalogue what a part keeps, keeps nothing on a bare body, and has the points follow the outfit', () => {
    const bare = new Flexoid({});
    expect(bare.carry).toEqual({});
    expect(carryPoints(bare.object)).toEqual({});
    const cat = describeCatalogue();
    let carriers = 0;
    for (const slot of SLOTS)
      for (const def of listParts(slot)) {
        // (and says nothing of one that keeps nothing)
        const told = cat.slots.find((s) => s.id === slot)!.parts.find((p) => p.id === def.id)!;
        expect(told.keeps, `${slot} ${def.id}`).toEqual(def.keeps);
        if (def.keeps) carriers++;
      }
    expect(carriers).toBeGreaterThanOrEqual(36);
    const f = new Flexoid({ parts: { hip: 'scabbard' } });
    const node = f.carry.hipL!.node;
    f.setPart('hip', 'holster');
    expect(Object.keys(f.carry)).toEqual(['hipR']);
    expect(node.parent, 'gone with the scabbard').toBeNull();
    f.setPart('hip', null);
    expect(f.carry).toEqual({});
    expect(f.object.getObjectByName(CARRY_NAMES.hipR)).toBeUndefined();
  });

  // (a test to a body: every carrier on all four is more building than one test has time for beside the others)
  // (every body in three lots: a test has 60 s, and there are more pockets with every batch of clothes)
  const LOTS = Object.keys(BODIES).flatMap((body) => [1, 2, 3].map((lot) => [body, lot] as const));
  it.each(LOTS)('gives a carry point where the outfit keeps a thing, and nowhere else, on the %s body, %i of 3', (bodyName, lot) => {
    const body = BODIES[bodyName];
    let n = 0;
    for (const slot of SLOTS)
      for (const def of listParts(slot)) {
        if (!def.keeps || n++ % 3 !== lot - 1) continue;
        // a part with pockets alone at the two ends of the sliders, where a place would come off the body: there are many of them
        const pockets = Object.values(def.keeps).every((holds) => holds === ITEM);
        if (pockets && bodyName !== 'smallest' && bodyName !== 'largest') continue;
        const what = `${def.id} on ${bodyName}`;
        const f = new Flexoid({ body, parts: { [slot]: def.id } }, { faceResolution: 64 });
        f.object.updateMatrixWorld(true);
        expect(Object.keys(f.carry).sort(), what).toEqual(Object.keys(def.keeps).sort());
        for (const [id, holds] of Object.entries(def.keeps) as [CarryId, string][]) {
          const c = f.carry[id]!;
          // a pocket, a pouch or a bag is a place with nothing of its own in it, gone into and not drawn from
          const own = holds !== ITEM;
          expect(c, what).toMatchObject({ id, slot, holds, thing: own, filled: own });
          expect(c.node.name, what).toBe(CARRY_NAMES[id]);
          expect(c.node.parent, what).toBe(f.bones[c.bone]);
          expect(c.node.userData.carry, what).toEqual({ id, slot, holds, pull: c.pull, thing: own, filled: own, ...(own ? {} : { inside: true }) });
          // on the body, and on the side its name says (left is +X)
          const p = world(c.node);
          expect(p.distanceTo(world(f.bones[c.bone])) / f.rig.K, `${what}: by its bone`).toBeLessThan(0.6);
          if (/[LR]$/.test(id)) expect(Math.sign(p.x), `${what}: ${id} on its side`).toBe(id.endsWith('L') ? 1 : -1);
          // the way out is as long as the thing sits deep; what hangs on the belt is only lifted off
          expect(Math.hypot(...c.pull) / f.rig.K, `${what}: a way out`).toBeGreaterThan(HUNG.includes(holds) ? 0.03 : 0.05);
        }
        // found again from the nodes alone, as on a character loaded from a file
        const found = carryPoints(f.object);
        expect(Object.keys(found).sort(), what).toEqual(Object.keys(def.keeps).sort());
        for (const id of Object.keys(found) as CarryId[]) expect(found[id]!.node, what).toBe(f.carry[id]!.node);
        f.dispose();
      }
  });

  it('wears a scabbard empty, and hands the sword over as a thing of its own', () => {
    const f = new Flexoid({ parts: { hip: 'scabbard' } });
    const full = f.stats().triangles;
    const empty = new Flexoid({ parts: { hip: { id: 'scabbard', filled: false } } });
    check(empty, 'an empty scabbard');
    expect(empty.stats().triangles, 'no sword drawn in it').toBeLessThan(full);
    expect(empty.carry.hipL).toMatchObject({ holds: 'sword', thing: true, filled: false });
    expect(empty.toJSON().parts!.hip).toEqual({ id: 'scabbard', filled: false });
    // the sword as an object: on its carry point, the scabbard drawn empty behind it
    const sword = f.thing('hipL')!;
    expect(sword.name).toBe('sword');
    expect(sword.children.map((m) => m.name).sort()).toEqual(['sword_grip', 'sword_metal']);
    expect(sword.parent).toBe(f.carry.hipL!.node);
    expect(f.carry.hipL!.filled).toBe(false);
    expect(f.carry.hipL!.node.userData.carry.filled).toBe(false);
    expect(f.stats().triangles).toBe(empty.stats().triangles);
    expect(f.thing('hipL'), 'asked twice, the same thing').toBe(sword);
    expect(f.toJSON().parts!.hip, 'the outfit is what it was').toBe('scabbard');
    // made in the frame a held thing has: the hand at the origin, the blade out past the thumb along +Y
    const box = new Box3();
    for (const m of sword.children as Mesh[]) {
      m.geometry.computeBoundingBox();
      box.union(m.geometry.boundingBox!);
    }
    expect(box.max.y / f.rig.K, 'a blade').toBeGreaterThan(0.5);
    expect(box.min.y / f.rig.K, 'a pommel').toBeGreaterThan(-0.12);
    expect(Math.max(-box.min.x, box.max.x) / f.rig.K, 'flat').toBeLessThan(0.03);
    // so on the carry point it hangs hilt up, and its way out is back up the blade
    f.object.updateMatrixWorld(true);
    expect(new Vector3(0, 1, 0).applyQuaternion(f.carry.hipL!.node.getWorldQuaternion(new Quaternion())).y).toBeLessThan(-0.7);
    expect(f.carry.hipL!.pull[1] / f.rig.K).toBeLessThan(-0.4);
    // into a hand and back
    f.hold(sword, 'R');
    expect(f.holding('R')).toBe(sword);
    expect(sword.parent).toBe(f.grips.R);
    f.stow('R', 'hipL');
    expect(f.holding('R')).toBeNull();
    expect(sword.parent).toBe(f.carry.hipL!.node);
    expect(sword.position.length() + sword.quaternion.angleTo(new Quaternion())).toBe(0);
    // it is of the outfit still: coloured with its part, and given back to it
    const metal = sword.children.find((m) => m.name === 'sword_metal') as Mesh;
    const was = (metal.material as MeshStandardMaterial).color.getHex();
    f.setPartColor('hip', 'metal', '#c03020');
    expect((f.thing('hipL')!.children.find((m) => m.name === 'sword_metal') as Mesh).material).toHaveProperty('color');
    expect(((f.thing('hipL')!.children.find((m) => m.name === 'sword_metal') as Mesh).material as MeshStandardMaterial).color.getHex()).not.toBe(was);
    f.thing('hipL', false);
    expect(f.carry.hipL!.filled).toBe(true);
    expect(f.carry.hipL!.node.children).toHaveLength(0);
    expect(f.stats().triangles).toBe(full);
    // a torn scabbard has lost its sword: the place is there, the thing is not
    const torn = new Flexoid({ condition: 'torn', parts: { hip: 'scabbard' } });
    expect(torn.carry.hipL).toMatchObject({ thing: false, filled: false });
    expect(torn.thing('hipL')).toBeNull();
    for (const x of [f, empty, torn]) x.dispose();
  });

  it('puts the hand on the handle as it takes the thing and as it puts it back, on every body', () => {
    for (const [who, person] of Object.entries(PEOPLE)) {
      const f = new Flexoid({ ...person, parts: { ...person.parts, ...ARMED } });
      f.handling = false;
      for (const [draw, away, , id] of DRAWS) {
        const what = `${who}: ${draw}`;
        expect(f.getClip(draw).userData.carry, what).toEqual({ hand: 'R', point: id, holds: f.carry[id]!.holds, given: true });
        expect(f.getClip(away).userData.carry, what).toEqual(f.getClip(draw).userData.carry);
        at(f, draw, markAt(draw, 'reach'));
        expect(miss(f, 'R', id), `${what}: the hand closes on it`).toBeLessThan(0.03);
        at(f, draw, markAt(draw, 'take'));
        expect(miss(f, 'R', id), `${what}: taken where it is`).toBeLessThan(0.008);
        at(f, away, markAt(away, 'stow'));
        expect(miss(f, 'R', id), `${what}: put back where it belongs`).toBeLessThan(0.008);
        // out along the way the thing leaves by, as far as the arm goes with it, and well clear by the end
        at(f, draw, markAt(draw, 'take') + 0.12);
        const out = world(f.grips.R).sub(world(f.carry[id]!.node));
        const way = new Vector3(...f.carry[id]!.pull).normalize().applyQuaternion(f.carry[id]!.node.getWorldQuaternion(new Quaternion()));
        expect(out.length() / f.rig.K, `${what}: on its way`).toBeGreaterThan(0.04);
        expect(out.normalize().dot(way), `${what}: out the way it sits`).toBeGreaterThan(0.9);
        at(f, draw, CLIP_INFO[draw].duration - 1e-3);
        expect(miss(f, 'R', id), `${what}: drawn`).toBeGreaterThan(0.3);
      }
      f.dispose();
      // a pistol at the hip is found there too: the clip takes the first of its places the outfit has
      for (const part of ['holster', 'blaster']) {
        const g = new Flexoid({ ...person, parts: { ...person.parts, hip: part } });
        g.handling = false;
        expect(g.getClip('DrawPistol').userData.carry, `${who}: ${part}`).toMatchObject({ point: 'hipR', given: true });
        at(g, 'DrawPistol', markAt('DrawPistol', 'take'));
        expect(miss(g, 'R', 'hipR'), `${who}: ${part}`).toBeLessThan(0.008);
        at(g, 'HolsterPistol', markAt('HolsterPistol', 'stow'));
        expect(miss(g, 'R', 'hipR'), `${who}: ${part}`).toBeLessThan(0.008);
        g.dispose();
      }
    }
  });

  it('draws from a quiet stand into the pose the thing is used from, and puts it away from there', () => {
    const f = new Flexoid({ parts: ARMED });
    f.handling = false;
    const BODY = BONE_NAMES.filter((b) => !b.startsWith('Cape') && !HANGS.includes(b));
    const snap = (clip: ClipName, t: number) => {
      at(f, clip, t);
      return { q: BODY.map((b) => f.bones[b].quaternion.clone()), hips: f.bones.Hips.position.clone(), grip: f.grips.R.quaternion.clone() };
    };
    const apart = (a: ReturnType<typeof snap>, b: ReturnType<typeof snap>) => Math.max(...a.q.map((q, i) => angle(q, b.q[i])), a.hips.distanceTo(b.hips) * 1000, angle(a.grip, b.grip));
    for (const [draw, away, ready] of [...DRAWS, DAGGER]) {
      expect(CLIP_INFO[draw], draw).toMatchObject({ loop: false, into: ready, carry: { hand: 'R' } });
      expect(CLIP_INFO[away], away).toMatchObject({ loop: false, from: ready, carry: CLIP_INFO[draw].carry });
      expect(CLIP_INFO[draw].from, 'from standing easy').toBeUndefined();
      expect(CLIP_INFO[away].into, 'to standing easy').toBeUndefined();
      const start = snap(ready, 0);
      // degrees of any joint, millimetres of the hips, degrees of the thing in the hand
      expect(apart(snap(draw, CLIP_INFO[draw].duration - 1e-4), start), `${draw} ends in ${ready}`).toBeLessThan(0.5);
      expect(apart(snap(away, 0), start), `${away} starts in ${ready}`).toBeLessThan(0.5);
      expect(apart(snap(draw, 0), snap(away, CLIP_INFO[away].duration - 1e-4)), `${away} ends as ${draw} starts`).toBeLessThan(0.5);
      // standing easy: both feet under the body, the hands down by the thighs
      at(f, draw, 0);
      for (const hand of ['LeftHand', 'RightHand'] as const) expect(world(f.bones[hand]).y / f.rig.K, `${draw}: ${hand}`).toBeLessThan(1);
      // the marks: the hand on it, then out; home, then let go
      expect(CLIP_INFO[draw].marks!.filter((m) => m.bone === 'RightHand').map((m) => m.kind).slice(0, 2), draw).toEqual(['reach', 'take']);
      expect(CLIP_INFO[away].marks!.filter((m) => m.bone === 'RightHand').map((m) => m.kind), away).toEqual(['stow', 'release']);
      expect(CLIP_INFO[draw].hands!.R, draw).toMatchObject({ grip: 'handle', from: markAt(draw, 'take') });
      expect(CLIP_INFO[away].hands!.R, away).toMatchObject({ grip: 'handle', to: markAt(away, 'stow') });
    }
    // putting away is the slower, more careful of the two
    for (const [draw, away] of [...DRAWS, DAGGER]) expect(CLIP_INFO[away].duration, away).toBeGreaterThan(CLIP_INFO[draw].duration * 1.3);
    // the other hand comes to the pistol as it comes level, and leaves it first
    at(f, 'DrawPistol', CLIP_INFO.DrawPistol.hands!.L!.from!);
    expect(world(f.bones.LeftHand).distanceTo(world(f.bones.RightHand)) / f.rig.K).toBeLessThan(0.12);
    at(f, 'DrawPistol', CLIP_INFO.DrawPistol.hands!.L!.from! - 0.2);
    expect(world(f.bones.LeftHand).distanceTo(world(f.bones.RightHand)) / f.rig.K).toBeGreaterThan(0.3);
    f.dispose();
  });

  // what else a fighter wears: the draw, its way back, the pose it is carried or used in, what is worn, and the hand and the place of each thing it takes
  const ARMS: [ClipName, ClipName, ClipName, FlexoidConfig['parts'], ['L' | 'R', CarryId, string][]][] = [
    ['DrawAxe', 'StowAxe', 'Guard', { hip: 'hatchet' }, [['R', 'hipR', 'axe']]],
    ['DrawSword', 'SheatheSword', 'Guard', { hip: 'mace' }, [['R', 'hipL', 'mace']]],
    ['DrawDaggers', 'SheatheDaggers', 'Guard', { hip: 'daggers' }, [['R', 'hipR', 'dagger'], ['L', 'hipL', 'dagger']]],
    ['DrawShield', 'StowShield', 'CarryShield', { back: 'shield' }, [['L', 'backL', 'shield']]],
    ['DrawStaff', 'StowStaff', 'CarryStaff', { back: 'staff' }, [['R', 'backR', 'staff']]],
    ['DrawCrossbow', 'StowCrossbow', 'CarryCrossbow', { back: 'crossbow' }, [['R', 'backR', 'crossbow']]],
  ];
  it.each(ARMS)('takes and puts back what else a fighter wears, on every body: %s', (draw, away, ready, parts, takes) => {
    for (const [who, person] of Object.entries(PEOPLE)) {
      const f = new Flexoid({ ...person, parts: { ...person.parts, ...parts } }, { faceResolution: 64 });
      f.handling = false;
      const when = (name: ClipName, kind: string, hand: 'L' | 'R') => CLIP_INFO[name].marks!.find((m) => m.kind === kind && m.bone === (hand === 'L' ? 'LeftHand' : 'RightHand'))!.t;
      const [first, other] = takes.map(([hand, point, holds]) => ({ hand, point, holds, given: true }));
      for (const name of [draw, away]) expect(f.getClip(name).userData.carry, `${who}: ${name}`).toEqual({ ...first, ...(other ? { other } : {}) });
      for (const [hand, id] of takes) {
        const what = `${who}: ${draw} ${hand}`;
        at(f, draw, when(draw, 'reach', hand));
        expect(miss(f, hand, id), `${what}: the hand closes on it`).toBeLessThan(0.03);
        at(f, draw, when(draw, 'take', hand));
        expect(miss(f, hand, id), `${what}: taken where it is`).toBeLessThan(0.01);
        at(f, away, when(away, 'stow', hand));
        expect(miss(f, hand, id), `${what}: put back where it belongs`).toBeLessThan(0.01);
        at(f, draw, when(draw, 'take', hand) + 0.12);
        const out = world(f.grips[hand]).sub(world(f.carry[id]!.node));
        const way = new Vector3(...f.carry[id]!.pull).normalize().applyQuaternion(f.carry[id]!.node.getWorldQuaternion(new Quaternion()));
        expect(out.length() / f.rig.K, `${what}: on its way`).toBeGreaterThan(0.015);
        expect(out.normalize().dot(way), `${what}: out the way it sits`).toBeGreaterThan(0.8);
        at(f, draw, CLIP_INFO[draw].duration - 1e-3);
        expect(miss(f, hand, id), `${what}: drawn`).toBeGreaterThan(0.25);
      }
      // out of a quiet stand into the pose it is carried or used in, and home from there
      expect(CLIP_INFO[draw]).toMatchObject({ loop: false, gesture: 'upper', into: ready });
      expect(CLIP_INFO[away]).toMatchObject({ loop: false, gesture: 'upper', from: ready });
      const held = (name: ClipName, t: number) => (at(f, name, t), takes.map(([hand]) => [world(f.grips[hand]), f.grips[hand].getWorldQuaternion(new Quaternion())] as const));
      const want = held(ready, 0);
      for (const got of [held(draw, CLIP_INFO[draw].duration - 1e-4), held(away, 0)]) got.forEach(([p, q], i) => {
        expect(p.distanceTo(want[i][0]) / f.rig.K, `${who}: ${draw}, ${away}: as in ${ready}`).toBeLessThan(0.01);
        expect(angle(q, want[i][1]), `${who}: ${draw}, ${away}: as in ${ready}`).toBeLessThan(1.5);
      });
      f.dispose();
    }
    // and played, each hand has its own at its mark, the part is drawn without it, and all is as it was in the end
    const f = new Flexoid({ parts }, { faceResolution: 64 }), full = f.stats().triangles;
    const play = (name: ClipName) => { f.play(name, { fade: 0 }); for (let t = 0; t < CLIP_INFO[name].duration; t += 1 / 30) f.update(1 / 30); };
    play(draw);
    for (const [hand, id] of takes) expect(f.holding(hand), `${draw}: in the ${hand} hand`).toBe(f.thing(id)), expect(f.carry[id]!.filled).toBe(false);
    if (takes.length === 1) expect(f.holding(takes[0][0] === 'L' ? 'R' : 'L'), 'and nothing in the other').toBeNull();
    play(away);
    for (const [hand, id] of takes) expect(f.holding(hand), away).toBeNull(), expect(f.thing(id)!.parent, away).toBe(f.carry[id]!.node), f.thing(id, false);
    expect(f.stats().triangles).toBe(full);
    f.dispose();
  });

  it('keeps a weapon that is out where it is by the body, whichever way the legs go', () => {
    const f = new Flexoid({});
    const limb = (a: Vector3, b: Vector3, p: Vector3) => { const ab = b.clone().sub(a); return a.clone().addScaledVector(ab, Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / ab.lengthSq()))).distanceTo(p); };
    // from where to where along the grip the thing is, metres
    for (const [stance, hand, from, to] of [['CarryBlade', 'R', 0.05, 0.75], ['CarryStaff', 'R', -0.6, 0.9], ['CarryGreat', 'R', -0.2, 0.9], ['CarryShield', 'L', -0.25, 0.25]] as const)
      for (const gait of ['Walk', 'Run', 'StrafeLeft', 'StrafeRight'] as const) {
        const what = `${stance} over ${gait}`, ways: Vector3[] = [];
        f.stop(), f.play(gait, { fade: 0 }), f.gesture(stance, { fade: 0 });
        for (let t = 0; t < 2 * CLIP_INFO[gait].duration; t += 1 / 30) {
          f.update(1 / 30), f.object.updateMatrixWorld(true);
          const o = world(f.grips[hand]), y = new Vector3(0, 1, 0).applyQuaternion(f.grips[hand].getWorldQuaternion(new Quaternion()));
          ways.push(y.clone().applyQuaternion(f.bones.Chest.getWorldQuaternion(new Quaternion()).invert()));
          for (let d = from; d <= to; d += 0.05) {
            const p = o.clone().addScaledVector(y, d * f.rig.K);
            for (const s of ['Left', 'Right'] as const) {
              expect(limb(world(f.bones[`${s}UpperLeg`]), world(f.bones[`${s}LowerLeg`]), p) / f.rig.K, `${what} at ${t.toFixed(2)}: a thigh`).toBeGreaterThan(0.09);
              expect(limb(world(f.bones[`${s}LowerLeg`]), world(f.bones[`${s}Foot`]), p) / f.rig.K, `${what} at ${t.toFixed(2)}: a shin`).toBeGreaterThan(0.08);
            }
            expect(limb(world(f.bones.Hips), world(f.bones.Chest), p) / f.rig.K, `${what} at ${t.toFixed(2)}: the trunk`).toBeGreaterThan(0.14);
          }
        }
        const middle = ways.reduce((a, b) => a.add(b), new Vector3()).normalize();
        const most = Math.max(...ways.map((w) => (w.angleTo(middle) * 180) / Math.PI));
        // (to the shoulders, which turn with a stride)
        expect(most, `${what}: at a steady angle`).toBeLessThan(4);
      }
    f.dispose();
  });

  it('hands the thing from the body to the hand at the take, and back at the stow', () => {
    const f = new Flexoid({ parts: { hip: 'scabbard' } }, { faceResolution: 64 });
    const heard: string[] = [];
    f.onMark = (m, clip) => heard.push(`${clip} ${m.kind} ${m.bone}`);
    /** Play on to a moment of the clip, a frame at a time. */
    const upTo = (action: { time: number }, until: number) => {
      while (action.time < until - 1e-6) f.update(1 / 30);
    };
    // made beforehand, so the scabbard is not drawn again in the middle of the move
    const draw = f.play('DrawSword', { fade: 0 });
    const sword = f.carry.hipL!.node.children[0];
    expect(sword?.name).toBe('sword');
    expect(f.holding('R')).toBeNull();
    upTo(draw, markAt('DrawSword', 'take') - 0.05);
    expect(f.holding('R'), 'not before the take').toBeNull();
    upTo(draw, CLIP_INFO.DrawSword.duration - 0.05);
    expect(f.holding('R')).toBe(sword);
    expect(sword.parent).toBe(f.grips.R);
    f.play('Guard', { fade: 0 });
    for (let i = 0; i < 30; i++) f.update(1 / 30);
    expect(f.holding('R'), 'it stays in the hand').toBe(sword);
    const away = f.play('SheatheSword', { fade: 0 });
    upTo(away, markAt('SheatheSword', 'stow') - 0.05);
    expect(f.holding('R'), 'not before the stow').toBe(sword);
    upTo(away, CLIP_INFO.SheatheSword.duration - 0.05);
    expect(f.holding('R')).toBeNull();
    expect(sword.parent).toBe(f.carry.hipL!.node);
    // the hand's moments, and a footfall for each step into the guard and out of it
    expect(heard).toEqual(['DrawSword step LeftFoot', 'DrawSword reach RightHand', 'DrawSword take RightHand', 'DrawSword step RightFoot', 'SheatheSword step RightFoot', 'SheatheSword stow RightHand', 'SheatheSword release RightHand', 'SheatheSword step LeftFoot']);
    f.stop();
    // told to leave things alone, it only says when
    f.thing('hipL', false);
    f.handling = false;
    heard.length = 0;
    upTo(f.play('DrawSword', { fade: 0 }), CLIP_INFO.DrawSword.duration - 0.05);
    expect(heard).toEqual(['DrawSword step LeftFoot', 'DrawSword reach RightHand', 'DrawSword take RightHand', 'DrawSword step RightFoot']);
    expect(f.holding('R')).toBeNull();
    expect(f.carry.hipL!.filled).toBe(true);
    f.stop();
    f.handling = true;
    f.dispose();
    // nothing comes out of a scabbard worn empty, unless something was put there
    const empty = new Flexoid({ parts: { hip: { id: 'scabbard', filled: false } } }, { faceResolution: 64 });
    const drawn = (x: Flexoid) => {
      x.play('DrawSword', { fade: 0 });
      for (let t = 0; t < 1; t += 1 / 30) x.update(1 / 30);
      const got = x.holding('R');
      x.stop();
      return got;
    };
    expect(drawn(empty)).toBeNull();
    expect(empty.carry.hipL!.node.children).toHaveLength(0);
    const own = new Group();
    empty.stow(own, 'hipL');
    expect(own.parent).toBe(empty.carry.hipL!.node);
    expect(drawn(empty), 'a sword of your own').toBe(own);
    empty.dispose();
    // no scabbard at all: the hand goes where a sword usually hangs, and takes nothing
    const bare = new Flexoid({}, { faceResolution: 64 });
    expect(bare.getClip('DrawSword').userData.carry).toEqual({ hand: 'R', point: 'hipL', holds: 'sword', given: false });
    expect(drawn(bare)).toBeNull();
    at(bare, 'DrawSword', markAt('DrawSword', 'take'));
    const grip = world(bare.grips.R).divideScalar(bare.rig.K), hips = world(bare.bones.Hips).divideScalar(bare.rig.K);
    expect(grip.x, 'at the left hip').toBeGreaterThan(0.08);
    expect(Math.abs(grip.y - hips.y)).toBeLessThan(0.12);
    bare.dispose();
  });

  it('plays the other way round for a left hand, with what is kept worn on the other side', () => {
    for (const name of ['DrawSword', 'SheatheBack', 'Guard', 'Punch', 'Slash', 'AimPistol', 'Chop'] as const) expect(isHanded(name), name).toBe(true);
    for (const name of ['Idle', 'Walk', 'Run', 'Sit', 'Jump', 'Clap'] as const) expect(isHanded(name), name).toBe(false);
    const right = new Flexoid({ parts: ARMED });
    const left = new Flexoid({ leftHanded: true, parts: ARMED });
    right.handling = left.handling = false;
    expect(left.isLeftHanded).toBe(true);
    expect(left.toJSON().leftHanded).toBe(true);
    expect('leftHanded' in right.toJSON()).toBe(false);
    expect(Object.keys(left.carry).sort()).toEqual(['backL', 'hipR', 'thighL']);
    check(left, 'left-handed');
    // the same outfit in a mirror: as many triangles, each mesh on the other side
    expect(left.stats()).toEqual(right.stats());
    const middle = (f: Flexoid, slot: string) => {
      const box = new Box3();
      for (const m of f.getMeshes(slot as SlotId)) {
        m.geometry.computeBoundingBox();
        box.union(m.geometry.boundingBox!);
      }
      return box.getCenter(new Vector3());
    };
    for (const slot of ['hip', 'back', 'belt']) {
      const a = middle(right, slot), b = middle(left, slot);
      expect(b.x, slot).toBeCloseTo(-a.x, 4);
      expect(b.y, slot).toBeCloseTo(a.y, 4);
      expect(b.z, slot).toBeCloseTo(a.z, 4);
    }
    for (const [draw, away, ready, id] of DRAWS) {
      const other = mirrorCarry(id);
      const clip = left.getClip(draw);
      expect(clip.name, 'under its own name').toBe(draw);
      expect(clip.userData.mirrored).toBe(true);
      expect(clip.userData.carry).toEqual({ hand: 'L', point: other, holds: left.carry[other]!.holds, given: true });
      const says = clip.userData as { marks: { kind: string; bone: string }[]; hands: { L?: unknown; R?: unknown } };
      expect(says.marks.filter((m) => m.kind === 'take').map((m) => m.bone)).toEqual(['LeftHand']);
      expect(says.hands.L, draw).toEqual(CLIP_INFO[draw].hands!.R);
      expect(says.hands.R, draw).toEqual(CLIP_INFO[draw].hands!.L);
      expect(right.getClip(draw).userData.mirrored).toBeUndefined();
      // every moment of it is the right-hander's in a mirror
      for (const name of [draw, away, ready])
        for (let t = 0; t < CLIP_INFO[name].duration; t += 0.17) {
          at(right, name, t);
          at(left, name, t);
          for (const [a, b] of [['RightHand', 'LeftHand'], ['LeftHand', 'RightHand'], ['Head', 'Head'], ['LeftFoot', 'RightFoot']] as const) {
            const p = world(right.bones[a]);
            expect(world(left.bones[b]).distanceTo(p.setX(-p.x)), `${name} at ${t.toFixed(2)}: ${b}`).toBeLessThan(1e-4);
          }
        }
      at(left, draw, markAt(draw, 'take'));
      expect(miss(left, 'L', other), `${draw}: the left hand on it`).toBeLessThan(0.008);
    }
    // what has no hand in it is played as it is
    expect(left.getClip('Walk').userData.mirrored).toBeUndefined();
    expect(left.getClip('Walk').tracks[5].values).toEqual(right.getClip('Walk').tracks[5].values);
    // one clip the other way round on request, either way
    expect(left.getClip('DrawSword', false).userData).toMatchObject({ carry: { hand: 'R', point: 'hipL', given: false } });
    expect(right.getClip('Slash', true).userData.mirrored).toBe(true);
    expect(right.play('Slash', { mirror: true, fade: 0 }).getClip()).toBe(right.getClip('Slash', true));
    right.stop();
    // back to the right hand
    left.setLeftHanded(false);
    expect(Object.keys(left.carry).sort()).toEqual(['backR', 'hipL', 'thighR']);
    expect(middle(left, 'hip').x).toBeCloseTo(middle(right, 'hip').x, 4);
    expect(left.getClip('DrawSword').userData.mirrored).toBeUndefined();
    // and one part alone worn the other way round, whatever the hand
    const cross = new Flexoid({ parts: { hip: { id: 'scabbard', mirror: true } } });
    expect(Object.keys(cross.carry)).toEqual(['hipR']);
    expect(cross.toJSON().parts!.hip).toEqual({ id: 'scabbard', mirror: true });
    expect(cross.getClip('DrawSword').userData.carry).toMatchObject({ hand: 'R', point: 'hipL', given: false });
    for (const x of [right, left, cross]) x.dispose();
  });

  it('lays the scabbard level for the blade, which leaves and comes home at the hip and never dangles', () => {
    for (const who of [{}, { age: 'child' }, { age: 'elder' }, { build: 'heavy' }] as FlexoidConfig[]) {
      const f = new Flexoid({ ...who, parts: { hip: 'scabbard' } });
      const what = JSON.stringify(who);
      const K = f.rig.K;
      const blade = () => new Vector3(0, 1, 0).applyQuaternion(f.grips.R.getWorldQuaternion(new Quaternion()));
      const low = (why: string) => expect((world(f.grips.R).y - world(f.bones.Chest).y) / K, `${what}: ${why}`).toBeLessThan(0.05);
      for (const name of ['DrawSword', 'SheatheSword'] as const) {
        let last: Quaternion[] | null = null, most = 0, tilt = 0;
        // putting away, from when the point is at the mouth: on the way there it is lowered in front, point down
        const [from, to] = name === 'DrawSword' ? [markAt(name, 'reach'), CLIP_INFO[name].duration] : [markAt(name, 'stow') - 0.5, markAt(name, 'stow')];
        for (let t = 0; t < CLIP_INFO[name].duration; t += 1 / 30) {
          at(f, name, t);
          // a hand that flips over from one frame to the next, on a forearm that does not, is what shows as a blade that dangles
          const q = [f.bones.RightHand, f.bones.RightLowerArm].map((b) => b.getWorldQuaternion(new Quaternion()));
          if (last) most = Math.max(most, angle(last[0], q[0]) - angle(last[1], q[1]));
          last = q;
          tilt = Math.max(tilt, angle(new Quaternion(), f.bones.LeftHipGear.quaternion));
          // steep in a scabbard that hangs is -0.84; level, and swung round to the guard, it never points down
          if (t >= from && t <= to) expect(blade().y, `${what} ${name} at ${t.toFixed(2)}: the blade does not hang`).toBeGreaterThan(-0.6);
          if (name === 'SheatheSword' && t <= to) {
            // home from the guard the hilt stays low and the elbow under its shoulder, and once the point is down it is not brought across the chest
            expect((world(f.grips.R).y - world(f.bones.Chest).y) / K, `${what} at ${t.toFixed(2)}: the hilt on the way home`).toBeLessThan(0.05);
            expect((world(f.bones.RightLowerArm).y - world(f.bones.RightUpperArm).y) / K, `${what} at ${t.toFixed(2)}: the elbow on the way home`).toBeLessThan(-0.08);
            if (t >= 0.45) expect(blade().y, `${what} at ${t.toFixed(2)}: the point is down`).toBeLessThan(-0.25);
          }
        }
        expect(most, `${what} ${name}: the hand turns with its arm`).toBeLessThan(20);
        expect(tilt, `${what} ${name}: the scabbard is laid level`).toBeGreaterThan(25);
        for (const t of [0, CLIP_INFO[name].duration - 1e-4]) {
          at(f, name, t);
          expect(angle(new Quaternion(), f.bones.LeftHipGear.quaternion), `${what} ${name}: it hangs as it did at ${t.toFixed(1)}`).toBeLessThan(0.5);
        }
      }
      // the hilt at the height of the hip, not of the chin: as the blade starts out, as its point clears, and as it finds the mouth again
      at(f, 'DrawSword', markAt('DrawSword', 'take'));
      low('taken');
      at(f, 'DrawSword', markAt('DrawSword', 'take') + 0.3);
      low('clear');
      at(f, 'SheatheSword', markAt('SheatheSword', 'stow') - 0.4);
      low('at the mouth');
      // and in the guard it is before the breastbone, clear of the face of someone who stoops
      at(f, 'DrawSword', CLIP_INFO.DrawSword.duration - 1e-4);
      low('in the guard');
      expect((world(f.bones.Head).y - world(f.grips.R).y) / K, `${what}: the hilt under the chin`).toBeGreaterThan(0.14);
      // the other hand is on the scabbard while it is level
      at(f, 'SheatheSword', markAt('SheatheSword', 'stow') - 0.2);
      expect(world(f.bones.LeftHand).distanceTo(world(f.carry.hipL!.node)) / K, `${what}: the left hand holds it`).toBeLessThan(0.3);
      f.dispose();
    }
  });

  it('leans a staff on the back out at its foot, so that it stays out of a robe while the hips swing under it', () => {
    for (const [frame, build] of [['feminine', 'heavy'], ['feminine', 'heroic'], ['masculine', 'slight']] as const) {
      const f = new Flexoid({ frame, build, parts: { top: 'robe', back: 'staff' } }), K = f.rig.K;
      f.play('Idle', { fade: 0 }), f.update(0);
      for (const by of [0, 1.1]) {
        f.update(by), f.object.updateMatrixWorld(true);
        const cloth: Mesh[] = [], staff: Vector3[] = [];
        for (const m of [...f.getMeshes('back'), ...f.getMeshes('top')] as Mesh[]) {
          if (!/^(back_(main|metal)|top_)/.test(m.name)) continue;
          const g = m.geometry.clone(), at = g.getAttribute('position'), v = new Vector3();
          for (let i = 0; i < at.count; i++) {
            m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld), at.setXYZ(i, v.x, v.y, v.z);
            if (m.name.startsWith('back') && v.y < f.rig.dims.spineY * K) staff.push(v.clone());
          }
          g.boundingSphere = null;
          if (m.name.startsWith('top')) cloth.push(new Mesh(g, new MeshBasicMaterial({ side: DoubleSide })));
        }
        expect(staff.length).toBeGreaterThan(50);
        // seen from behind, no point of it lies under the cloth
        const from = new Vector3(), ahead = new Vector3(0, 0, 1);
        for (const v of staff) {
          const [hit] = new Raycaster(from.set(v.x, v.y, -2), ahead).intersectObjects(cloth, false);
          if (hit) expect((hit.point.z - v.z) / K, `${frame} ${build} at ${by} s, ${(v.y / K).toFixed(2)} m up`).toBeGreaterThan(0.003);
        }
      }
      f.dispose();
    }
  });

  it('draws the back blade up its tray and lifts it out beside the head, and lays it back the same way', () => {
    const near = (p: Vector3, a: Vector3, b: Vector3) => {
      const ab = b.clone().sub(a);
      return a.clone().addScaledVector(ab, Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / ab.lengthSq()))).distanceTo(p);
    };
    for (const who of [{}, { age: 'child' }, { age: 'elder' }, { build: 'heavy' }] as FlexoidConfig[]) {
      const f = new Flexoid({ ...who, parts: { back: 'sword', hair: 'long' } }, { faceResolution: 64 });
      const what = JSON.stringify(who);
      const K = f.rig.K, d = f.rig.dims;
      const carry = f.carry.backR!;
      expect(carry.bone, what).toBe('BackGear');
      // free once the point is over the rim of the cup: no arm is long enough to pull the whole blade out behind a shoulder
      const pull = -carry.pull[1] / K;
      expect(pull, what).toBeGreaterThan(0.25);
      expect(pull, what).toBeLessThan(0.36);
      const head = () => f.bones.Head.localToWorld(new Vector3(0, (d.crownY + d.chinY) / 2 - d.headY, d.headZ * 0.5).multiplyScalar(K));
      for (const name of ['DrawBack', 'SheatheBack'] as const) {
        const inHand = (t: number) => (name === 'DrawBack' ? t >= markAt(name, 'take') : t < markAt(name, 'stow'));
        const times: number[] = [];
        for (let t = 0; t < CLIP_INFO[name].duration; t += 1 / 60) times.push(t);
        let free = false, tilt = 0;
        // put away, the same is asked from the stow backwards
        for (const t of name === 'DrawBack' ? times : times.reverse()) {
          at(f, name, t);
          const when = `${what} ${name} at ${t.toFixed(2)}`;
          const h = head();
          const node = inHand(t) ? f.grips.R : carry.node;
          const o = world(node), up = new Vector3(0, 1, 0).applyQuaternion(node.getWorldQuaternion(new Quaternion()));
          // beside the head and never through it: the hand, the forearm, and the blade from the guard to the point
          expect(world(f.bones.RightHand).distanceTo(h) / K, `${when}: the hand and the head`).toBeGreaterThan(0.24);
          expect(near(h, world(f.bones.RightLowerArm), world(f.bones.RightHand)) / K, `${when}: the forearm and the head`).toBeGreaterThan(0.24);
          expect(near(h, o.clone().addScaledVector(up, 0.07 * K), o.clone().addScaledVector(up, 0.78 * K)) / K, `${when}: the blade and the head`).toBeGreaterThan(0.2);
          tilt = Math.max(tilt, angle(new Quaternion(), f.bones.BackGear.quaternion));
          if (!inHand(t) || free) continue;
          // in the hand with its point still in the cup: the hilt is on the scabbard's line and the blade lies along it
          const c = world(carry.node), cy = new Vector3(0, 1, 0).applyQuaternion(carry.node.getWorldQuaternion(new Quaternion()));
          const along = -o.clone().sub(c).dot(cy) / K;
          expect(o.clone().sub(c).addScaledVector(cy, along * K).length() / K, `${when}: the hilt is on the scabbard's line`).toBeLessThan(0.012);
          expect((Math.acos(Math.min(1, up.dot(cy))) * 180) / Math.PI, `${when}: the blade lies along it`).toBeLessThan(6);
          if (along > pull - 0.012) free = true;
        }
        expect(free, `${what} ${name}: the point comes over the rim of the cup on that line`).toBe(true);
        // the scabbard is tugged over the shoulder for the hand, and hangs as it did before and after
        expect(tilt, `${what} ${name}`).toBeGreaterThan(12);
        for (const t of [0, CLIP_INFO[name].duration - 1e-4]) {
          at(f, name, t);
          expect(angle(new Quaternion(), f.bones.BackGear.quaternion), `${what} ${name}: it hangs as it did at ${t.toFixed(1)}`).toBeLessThan(0.5);
        }
      }
      f.dispose();
    }
  });

  const HANG = [['canteen', 'hipR', 'R', 'RightHipGear'], ['radio', 'hipL', 'L', 'LeftHipGear'], ['flashlight', 'hipL', 'L', 'LeftHipGear'], ['keys', 'hipL', 'L', 'LeftHipGear'], ['wrench', 'hipR', 'R', 'RightHipGear'], ['tools', 'hipR', 'R', 'RightHipGear', 'wrench'], ['potions', 'hipL', 'L', 'LeftHipGear', 'flask']] as const;
  it.each(HANG.map(([part], k) => [part, k] as const))('takes what hangs on the belt with the hand of its side, lifts it off and hangs it back: %s', (_, k) => {
    const [part, id, hand, bone, holds = part] = HANG[k];
    expect(getPart('hip', part)!.keeps, part).toEqual({ [id]: holds });
    for (const [who, person] of Object.entries({ plain: {}, ...PEOPLE } as Record<string, FlexoidConfig>)) {
      const f = new Flexoid({ ...person, parts: { ...person.parts, top: 'tee', bottom: 'jeans', hip: part } }, { faceResolution: 64 });
      const what = `${part} on ${who}`;
      const K = f.rig.K;
      f.handling = false;
      expect(f.carry[id], what).toMatchObject({ holds, thing: true, filled: true, bone });
      // the clip is the one for the hand on whose side it hangs
      expect(f.getClip('BeltTake').userData.carry, what).toEqual({ hand, point: id, holds, given: true });
      expect(f.getClip('BeltPut').userData.carry, what).toEqual({ hand, point: id, holds, given: true });
      expect(!!f.getClip('BeltTake').userData.mirrored, what).toBe(hand === 'L');
      const lower = (hand === 'L' ? 'Left' : 'Right') + 'LowerArm' as 'LeftLowerArm';
      at(f, 'BeltTake', 0);
      const rest = f.bones[lower].getWorldQuaternion(new Quaternion());
      at(f, 'BeltTake', markAt('BeltTake', 'reach'));
      expect(miss(f, hand, id), `${what}: the hand closes on it`).toBeLessThan(0.02);
      at(f, 'BeltTake', markAt('BeltTake', 'take'));
      expect(miss(f, hand, id), `${what}: taken where it hangs`).toBeLessThan(0.008);
      at(f, 'BeltPut', markAt('BeltPut', 'stow'));
      expect(miss(f, hand, id), `${what}: hung back where it belongs`).toBeLessThan(0.008);
      // off along its way out, and at the end in the fist of an arm that hangs as it did
      at(f, 'BeltTake', markAt('BeltTake', 'take') + 0.2);
      const out = world(f.grips[hand]).sub(world(f.carry[id]!.node));
      const way = new Vector3(...f.carry[id]!.pull).normalize().applyQuaternion(f.carry[id]!.node.getWorldQuaternion(new Quaternion()));
      expect(out.length() / K, `${what}: on its way`).toBeGreaterThan(0.025);
      expect(out.normalize().dot(way), `${what}: off the way it hangs`).toBeGreaterThan(0.85);
      at(f, 'BeltTake', CLIP_INFO.BeltTake.duration - 1e-3);
      expect(miss(f, hand, id), `${what}: clear of the belt`).toBeGreaterThan(0.1);
      expect(angle(rest, f.bones[lower].getWorldQuaternion(new Quaternion())), `${what}: the arm hangs again`).toBeLessThan(4);
      expect(angle(new Quaternion(), f.bones[(hand === 'L' ? 'LeftIndexProximal' : 'RightIndexProximal') as 'LeftIndexProximal'].quaternion), `${what}: closed on it`).toBeGreaterThan(30);
      // the thing lies as it hangs while the hand lifts it, and has its top to the front once the arm hangs
      const top = () => new Vector3(0, 1, 0).applyQuaternion(f.grips[hand].getWorldQuaternion(new Quaternion()));
      at(f, 'BeltTake', markAt('BeltTake', 'take'));
      expect(top().dot(new Vector3(0, 1, 0).applyQuaternion(f.carry[id]!.node.getWorldQuaternion(new Quaternion()))), `${what}: as it hangs while it is taken`).toBeGreaterThan(0.98);
      expect(top().y, `${what}: upright`).toBeGreaterThan(0.8);
      at(f, 'BeltTake', CLIP_INFO.BeltTake.duration - 1e-3);
      expect(top().z, `${what}: its top to the front in the hand`).toBeGreaterThan(0.6);
      // nothing is drawn over it, so nothing is held aside, and what hangs is at rest in the clip
      at(f, 'BeltTake', markAt('BeltTake', 'take'));
      for (const b of HELPER_BONES) expect(angle(new Quaternion(), f.bones[b].quaternion), `${what}: ${b}`).toBeLessThan(0.01);
      f.dispose();
    }
  });

  it('takes what hangs on the belt into the hand at its mark, and lets it swing in a gait', () => {
    expect(CLIP_INFO.BeltTake).toMatchObject({ loop: false, gesture: 'upper', carry: { hand: 'R', points: ['hipR'], holds: HUNG } });
    expect(CLIP_INFO.BeltPut).toMatchObject({ loop: false, gesture: 'upper', carry: { hand: 'R', points: ['hipR'], holds: HUNG } });
    // the thing goes into the hand at `take` and back on the belt at `stow`, with what held it left behind
    const f = new Flexoid({ parts: { top: 'tee', bottom: 'jeans', hip: 'canteen' } }, { faceResolution: 64 });
    const full = f.stats().triangles;
    const play = (name: ClipName, to: number) => {
      f.play(name, { fade: 0 });
      for (let t = 0; t < to; t += 1 / 30) f.update(1 / 30);
    };
    play('BeltTake', markAt('BeltTake', 'take') - 0.06);
    expect(f.holding('R')).toBeNull();
    play('BeltTake', CLIP_INFO.BeltTake.duration);
    const canteen = f.holding('R')!;
    expect(canteen.name).toBe('canteen');
    expect(canteen.children.map((m) => m.name).sort()).toEqual(['canteen_cap', 'canteen_flask', 'canteen_main']);
    expect(f.carry.hipR!.filled).toBe(false);
    expect(f.stats().triangles, 'the strap stays on the belt').toBeLessThan(full);
    expect(f.getMeshes('hip').map((m) => m.name)).toContain('hip_strap');
    play('BeltPut', CLIP_INFO.BeltPut.duration);
    expect(f.holding('R')).toBeNull();
    expect(canteen.parent).toBe(f.carry.hipR!.node);
    f.thing('hipR', false);
    expect(f.stats().triangles).toBe(full);
    f.stop();
    // the keys and the wrench are the library's props drawn into their parts: out of the part comes the same thing, in
    // the part's colours, and what held it stays on the belt
    for (const [part, id, names, left] of [['keys', 'hipL', ['keys_fob', 'keys_keys', 'keys_metal'], ['hip_chain', 'hip_metal', 'hip_tab']], ['wrench', 'hipR', ['wrench_main'], ['hip_loop', 'hip_ring']]] as const) {
      const g = new Flexoid({ parts: { top: 'tee', bottom: 'jeans', hip: part } }, { faceResolution: 64 });
      g.setPartColor('hip', part === 'keys' ? 'keys' : 'main', '#ff0000');
      const all = g.stats().triangles, prop = makeProp(part, { hand: handSize(g.rig) });
      const tris = (o: Object3D) => { let n = 0; o.traverse((m) => { if (m instanceof Mesh) n += m.geometry.index!.count / 3; }); return n; };
      const thing = g.thing(id)!;
      expect(thing.name).toBe(part);
      expect(thing.children.map((m) => m.name).sort(), part).toEqual(names);
      expect(g.getMeshes('hip').map((m) => m.name).sort(), part).toEqual(left);
      expect(((thing.getObjectByName(`${part}_${part === 'keys' ? 'keys' : 'main'}`) as Mesh).material as MeshStandardMaterial).color.getHexString(), part).toBe('ff0000');
      // the prop itself, and on the keys the part's fob besides
      if (part === 'wrench') expect(tris(thing)).toBe(tris(prop));
      else expect(tris(thing)).toBeGreaterThan(tris(prop));
      expect(g.stats().triangles, part).toBe(all - tris(thing));
      g.dispose();
    }
    // in a gait it swings on its bone: out from the hip and back with each step, and not in a stand
    f.handling = false;
    let most = 0, least = 9;
    for (let u = 0; u < 1; u += 1 / 24) {
      at(f, 'Walk', u * CLIP_INFO.Walk.duration);
      const by = angle(new Quaternion(), f.bones.RightHipGear.quaternion);
      most = Math.max(most, by);
      least = Math.min(least, by);
      expect(angle(new Quaternion(), f.bones.LeftHipGear.quaternion), 'nothing hangs on the other').toBeLessThan(0.01);
      // out from the hip, never into it: the bottom of the canteen no nearer the middle than at rest
      const low = new Vector3(0, -0.1 * f.rig.K, 0).applyQuaternion(f.bones.RightHipGear.quaternion);
      expect(low.x, 'away from the hip').toBeLessThan(1e-4);
    }
    expect(most, 'it swings, enough to be seen across a street').toBeGreaterThan(5.5);
    expect(most, 'and no more').toBeLessThan(7.5);
    expect(least, 'and comes back').toBeLessThan(0.3);
    let run = 0;
    for (let u = 0; u < 1; u += 1 / 24) (at(f, 'Run', u * CLIP_INFO.Run.duration), (run = Math.max(run, angle(new Quaternion(), f.bones.RightHipGear.quaternion))));
    expect(run, 'twice as far at a run').toBeGreaterThan(12);
    expect(run).toBeLessThan(14.5);
    for (const name of ['Idle', 'Sit', 'Wave'] as const) {
      at(f, name, 0.4);
      expect(angle(new Quaternion(), f.bones.RightHipGear.quaternion), name).toBeLessThan(0.01);
    }
    // the gaits are baked again for what hangs there now
    f.setPart('hip', 'scabbard');
    let swung = 0;
    for (let u = 0; u < 1; u += 1 / 24) {
      at(f, 'Walk', u * CLIP_INFO.Walk.duration);
      swung = Math.max(swung, angle(new Quaternion(), f.bones.LeftHipGear.quaternion));
      expect(angle(new Quaternion(), f.bones.RightHipGear.quaternion)).toBeLessThan(0.01);
    }
    expect(swung, 'a scabbard swings with the leg').toBeGreaterThan(3);
    f.setPart('hip', null);
    at(f, 'Walk', 0.3);
    for (const b of ['LeftHipGear', 'RightHipGear'] as const) expect(angle(new Quaternion(), f.bones[b].quaternion)).toBeLessThan(0.01);
    f.dispose();
    // a left-hander wears these where everybody does, and takes them with the hand on that side
    const left = new Flexoid({ leftHanded: true, parts: { hip: 'canteen' } }, { faceResolution: 64 });
    expect(Object.keys(left.carry)).toEqual(['hipR']);
    expect(left.getClip('BeltTake').userData.carry).toEqual({ hand: 'R', point: 'hipR', holds: 'canteen', given: true });
    // and uses them with the hand that took them: with nothing in a hand the left one drinks, with the canteen in the right one that one does
    expect(left.play('Drink', { fade: 0 }).getClip().userData.mirrored, 'a cup of the game\'s').toBe(true);
    left.play('BeltTake', { fade: 0 });
    left.update(0.5);
    expect(left.holding('R')?.name).toBe('canteen');
    expect(left.play('Drink', { fade: 0 }).getClip().userData.mirrored, 'the canteen').toBeUndefined();
    expect(left.play('BeltPut', { fade: 0 }).getClip().userData.mirrored).toBeUndefined();
    left.dispose();
    // with nothing on the belt the hand goes where a canteen hangs
    const bare = new Flexoid({}, { faceResolution: 64 });
    expect(bare.getClip('BeltTake').userData.carry).toEqual({ hand: 'R', point: 'hipR', holds: 'canteen', given: false });
    bare.dispose();
  });

  it('takes a slate out of its sleeve with the hand of its side onto the flat of that hand, and slides it back', () => {
    for (const name of ['SlateTake', 'SlatePut'] as const) expect(CLIP_INFO[name], name).toMatchObject({ loop: false, gesture: 'upper', carry: { hand: 'R', points: ['hipR'], holds: SLEEVED } });
    expect(getPart('hip', 'datapad')!.keeps).toEqual({ hipL: 'datapad' });
    const turn = (o: Object3D) => o.getWorldQuaternion(new Quaternion());
    const middle = (o: Object3D) => {
      const box = new Box3();
      for (const m of o.children as Mesh[]) box.union(m.geometry.boundingBox ?? (m.geometry.computeBoundingBox(), m.geometry.boundingBox!));
      return box.getCenter(new Vector3());
    };
    // a left-hander has it on the right hip, for the hand that does not write, and the slate is the make for that hand
    for (const [who, person] of Object.entries({ plain: {}, left: { leftHanded: true }, ...PEOPLE } as Record<string, FlexoidConfig>)) {
      const f = new Flexoid({ ...person, parts: { ...person.parts, top: 'tee', bottom: 'jeans', hip: 'datapad' } }, { faceResolution: 64 });
      const K = f.rig.K, hand = person.leftHanded ? 'R' : 'L', id = person.leftHanded ? 'hipR' : 'hipL', S = hand === 'L' ? 'Left' : 'Right';
      f.handling = false;
      expect(f.carry[id], who).toMatchObject({ holds: 'datapad', thing: true, filled: true, bone: 'Hips' });
      for (const name of ['SlateTake', 'SlatePut'] as const) {
        expect(f.getClip(name).userData.carry, `${who} ${name}`).toEqual({ hand, point: id, holds: 'datapad', given: true });
        expect(!!f.getClip(name).userData.mirrored, `${who} ${name}`).toBe(hand === 'L');
      }
      const bone = (n: string) => f.getBone(n as never).getWorldPosition(new Vector3());
      // the way the palm faces, in the axes of the grip point: the slate's back is to the grip's -Z
      const palm = () => {
        const a = bone(S + 'Hand');
        return bone(S + 'IndexProximal').sub(a).cross(bone(S + 'LittleProximal').sub(a)).normalize().multiplyScalar(hand === 'L' ? -1 : 1).applyQuaternion(turn(f.grips[hand]).invert());
      };
      // the hand goes in behind it where it stands and has it as the sleeve does: nothing turns in the hand on the way out
      at(f, 'SlateTake', markAt('SlateTake', 'reach'));
      expect(miss(f, hand, id), `${who}: the hand comes to it`).toBeLessThan(0.02);
      at(f, 'SlateTake', markAt('SlateTake', 'take'));
      expect(miss(f, hand, id), `${who}: taken where it stands`).toBeLessThan(0.008);
      expect(angle(turn(f.grips[hand]), turn(f.carry[id]!.node)), `${who}: as the sleeve has it`).toBeLessThan(2);
      expect(palm().z, `${who}: the hand behind it`).toBeGreaterThan(0.6);
      at(f, 'SlateTake', markAt('SlateTake', 'take') + 0.2);
      const out = world(f.grips[hand]).sub(world(f.carry[id]!.node));
      expect(out.length() / K, `${who}: on its way`).toBeGreaterThan(0.025);
      expect(out.normalize().dot(new Vector3(...f.carry[id]!.pull).normalize().applyQuaternion(turn(f.carry[id]!.node))), `${who}: up out of the sleeve`).toBeGreaterThan(0.95);
      expect(angle(turn(f.grips[hand]), turn(f.carry[id]!.node)), `${who}: still as the sleeve has it`).toBeLessThan(2);
      at(f, 'SlatePut', markAt('SlatePut', 'stow'));
      expect(miss(f, hand, id), `${who}: slid back where it belongs`).toBeLessThan(0.008);
      expect(angle(turn(f.grips[hand]), turn(f.carry[id]!.node)), `${who}: as the sleeve takes it`).toBeLessThan(2);
      // at the end it lies on the flat of the open hand before the body, its face to the eyes
      at(f, 'SlateTake', CLIP_INFO.SlateTake.duration - 1e-3);
      const grip = world(f.grips[hand]), held = turn(f.grips[hand]);
      expect(palm().z, `${who}: the palm flat under it`).toBeGreaterThan(Math.cos(12 * DEG));
      expect(bone('Head').add(new Vector3(0, 0.08 * K, 0.08 * K)).sub(grip).normalize().applyQuaternion(held.clone().invert()).z, `${who}: its face to the eyes`).toBeGreaterThan(0.85);
      expect((grip.z - bone('Chest').z) / K, `${who}: before the body`).toBeGreaterThan(0.2);
      expect(angle(new Quaternion(), f.bones[(S + 'IndexProximal') as 'LeftIndexProximal'].quaternion), `${who}: on an open hand`).toBeLessThan(15);
      // which is how the clip that writes on one has it, and where the clip that puts it away begins
      at(f, 'TakeNotes', 2.6);
      expect(angle(held, turn(f.grips[hand])), `${who}: as TakeNotes holds one`).toBeLessThan(3);
      expect(grip.distanceTo(world(f.grips[hand])) / K, `${who}: where TakeNotes holds one`).toBeLessThan(0.07);
      at(f, 'SlatePut', 0);
      expect(angle(held, turn(f.grips[hand])), `${who}: put away from there`).toBeLessThan(1);
      // out of the sleeve comes the library's datapad in the part's colours, with its middle over the fingers of the hand that takes it
      const all = f.stats().triangles, thing = f.thing(id)!;
      expect(thing.name, who).toBe('datapad');
      expect(thing.children.map((m) => m.name).sort(), who).toEqual(['datapad_glow', 'datapad_metal', 'datapad_trim']);
      expect(!!thing.userData.mirrored, who).toBe(hand === 'R');
      expect(middle(thing).x / K * (hand === 'L' ? 1 : -1), `${who}: the hand under its near half`).toBeGreaterThan(0.04);
      expect(world(thing).distanceTo(world(f.carry[id]!.node)), `${who}: in its sleeve until a hand takes it`).toBeLessThan(1e-6);
      expect(f.getMeshes('hip').map((m) => m.name).sort(), who).toEqual(['hip_main', 'hip_metal']);
      expect(f.stats().triangles, who).toBeLessThan(all);
      f.dispose();
    }
    // played, the slate goes onto the hand at `take`, is written on and read with that hand under it, and goes back at `stow`
    const f = new Flexoid({ parts: { top: 'tee', bottom: 'jeans', hip: 'datapad' } }, { faceResolution: 64 });
    const play = (name: ClipName, to: number) => {
      const action = f.play(name, { fade: 0 });
      for (let t = 0; t < to; t += 1 / 30) f.update(1 / 30);
      return action;
    };
    play('SlateTake', markAt('SlateTake', 'take') - 0.06);
    expect(f.holding('L')).toBeNull();
    play('SlateTake', CLIP_INFO.SlateTake.duration);
    const slate = f.holding('L')!;
    expect(slate.name).toBe('datapad');
    expect(f.holding('R')).toBeNull();
    expect(f.carry.hipL!.filled).toBe(false);
    for (const name of ['TakeNotes', 'Read'] as const) expect(f.play(name, { fade: 0 }).getClip().userData.mirrored, name).toBeUndefined();
    expect(f.propsFor('TakeNotes', { prefer: ['datapad'] }).map((p) => [p.id, p.hand, p.hold.fingers])).toEqual([['datapad', 'L', false], ['pen', 'R', 'pinch']]);
    expect(play('SlatePut', CLIP_INFO.SlatePut.duration).getClip().userData.mirrored).toBe(true);
    expect(f.holding('L')).toBeNull();
    expect(slate.parent).toBe(f.carry.hipL!.node);
    f.stop();
    // a dead screen is no mesh of its own; worn on the other hip by choice it is the other hand's; with no sleeve the hand goes where one is worn
    f.setCondition('ragged');
    expect(f.thing('hipL')!.children.map((m) => m.name).sort()).toEqual(['datapad_metal', 'datapad_trim']);
    f.setPart('hip', { id: 'datapad', mirror: true });
    expect(Object.keys(f.carry)).toContain('hipR');
    expect(f.getClip('SlateTake').userData.carry).toEqual({ hand: 'R', point: 'hipR', holds: 'datapad', given: true });
    f.dispose();
    const bare = new Flexoid({}, { faceResolution: 64 });
    expect(bare.getClip('SlateTake').userData.carry).toEqual({ hand: 'R', point: 'hipR', holds: 'datapad', given: false });
    bare.dispose();
  });

  it('draws a dagger at the hip of the hand that fights with it: the hand turned over onto the hilt, the blade with the fist as it comes over, clear of the other arm', () => {
    /** The nearest two stretches come to each other. */
    const between = (p1: Vector3, q1: Vector3, p2: Vector3, q2: Vector3) => {
      const d1 = q1.clone().sub(p1), d2 = q2.clone().sub(p2), r = p1.clone().sub(p2);
      const a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r), c = d1.dot(r), b = d1.dot(d2), den = a * e - b * b;
      let s = den > 1e-9 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0, t = (b * s + f) / e;
      if (t < 0) (t = 0), (s = Math.min(1, Math.max(0, -c / a)));
      else if (t > 1) (t = 1), (s = Math.min(1, Math.max(0, (b - c) / a)));
      return p1.addScaledVector(d1, s).distanceTo(p2.addScaledVector(d2, t));
    };
    const [draw, away, , id] = DAGGER;
    const up = (o: Object3D) => new Vector3(0, 1, 0).applyQuaternion(o.getWorldQuaternion(new Quaternion()));
    for (const [who, person] of Object.entries({ ...PEOPLE, left: { leftHanded: true } as FlexoidConfig })) {
      const f = new Flexoid({ ...person, parts: { ...person.parts, hip: 'dagger' } }, { faceResolution: 64 });
      f.handling = false;
      const K = f.rig.K, left = who === 'left', H = left ? 'L' : 'R', at_ = left ? mirrorCarry(id) : id;
      const hand = f.bones[left ? 'LeftHand' : 'RightHand'], other = [f.bones[left ? 'RightLowerArm' : 'LeftLowerArm'], f.bones[left ? 'RightHand' : 'LeftHand']];
      const own = gripFrame(f.rig, H).quaternion;
      /** The fist's own line: where a thing in it points when nothing turns it. */
      const fist = () => new Vector3(0, 1, 0).applyQuaternion(hand.getWorldQuaternion(new Quaternion()).multiply(own));
      expect(f.getClip(draw).userData.carry, who).toEqual({ hand: H, point: at_, holds: 'dagger', given: true });
      expect(f.getClip(away).userData.carry, who).toEqual(f.getClip(draw).userData.carry);
      at(f, draw, markAt(draw, 'reach'));
      expect(miss(f, H, at_), `${who}: the hand closes on it`).toBeLessThan(0.03);
      // on the hilt, and along it thumb to the guard: the hand is turned over, and a forearm turns that far
      for (const [clip, kind] of [[draw, 'take'], [away, 'stow']] as const) {
        at(f, clip, markAt(clip, kind));
        expect(miss(f, H, at_), `${who} ${clip}: on the hilt`).toBeLessThan(0.008);
        expect(fist().angleTo(up(f.carry[at_]!.node)) / DEG, `${who} ${clip}: the fist along it`).toBeLessThan(8);
      }
      // out along the sheath, its own length
      at(f, draw, markAt(draw, 'take') + 0.1);
      const out = world(f.grips[H]).sub(world(f.carry[at_]!.node));
      const way = new Vector3(...f.carry[at_]!.pull).normalize().applyQuaternion(f.carry[at_]!.node.getWorldQuaternion(new Quaternion()));
      expect(out.length() / K, `${who}: on its way`).toBeGreaterThan(0.04);
      expect(out.normalize().dot(way), `${who}: out the way it sits`).toBeGreaterThan(0.9);
      at(f, draw, CLIP_INFO[draw].duration - 1e-3);
      expect(miss(f, H, at_), `${who}: drawn`).toBeGreaterThan(0.3);
      // in the guard a blade is canted in the fist; no further than that, and a little, on the way there and back
      const cant = fist().angleTo(up(f.grips[H])) / DEG;
      expect(cant, `${who}: canted in the guard`).toBeLessThan(50);
      for (const clip of [draw, away]) {
        let before: Quaternion | null = null;
        for (let i = 0; i <= Math.round(CLIP_INFO[clip].duration * 30); i++) {
          const t = Math.min(i / 30, CLIP_INFO[clip].duration - 1e-4), when = `${who} ${clip} at ${t.toFixed(2)}`;
          at(f, clip, t);
          const q = hand.getWorldQuaternion(new Quaternion());
          // (a hand goes over onto a hilt fast, and no faster: degrees in a thirtieth of a second)
          if (before) expect(angle(before, q), `${when}: the hand turns`).toBeLessThan(55);
          before = q;
          if (clip === draw ? t < markAt(draw, 'take') : t > markAt(away, 'stow')) continue;
          const g = world(f.grips[H]), blade = up(f.grips[H]);
          expect(fist().angleTo(blade) / DEG, `${when}: the blade with the fist`).toBeLessThan(cant + 12);
          // from the guard of the dagger to its point, against the other forearm
          expect(between(g.clone().addScaledVector(blade, 0.05 * K), g.clone().addScaledVector(blade, 0.274 * K), world(other[0]), world(other[1])) / K, `${when}: clear of the other arm`).toBeGreaterThan(0.1);
        }
      }
      f.dispose();
    }
    // the front of a coat is held back off it, as off a holster there
    const coat = new Flexoid({ parts: { top: 'labcoat', bottom: 'jeans', hip: 'dagger' } }, { faceResolution: 64 });
    const turn = (b: 'LeftSkirt' | 'RightSkirt') => angle(new Quaternion(), coat.bones[b].quaternion);
    for (const name of [draw, away]) {
      let far = 0;
      for (let t = 0; t < CLIP_INFO[name].duration; t += 1 / 30) {
        at(coat, name, t);
        far = Math.max(far, turn('RightSkirt'));
        expect(turn('LeftSkirt'), `${name}: the other front hangs`).toBeLessThan(0.01);
      }
      expect(far, `${name}: the front goes back`).toBeGreaterThan(100);
      for (const t of [0, CLIP_INFO[name].duration - 1e-4]) {
        at(coat, name, t);
        expect(turn('RightSkirt'), `${name}: it hangs at ${t.toFixed(1)}`).toBeLessThan(0.5);
      }
    }
    coat.dispose();
    // over a walk and a run the hand still finds the hilt, and the thing is handed over at the take and back at the stow
    const f = new Flexoid({ parts: { hip: 'dagger' } }, { faceResolution: 64 });
    f.handling = false;
    for (const gait of ['Walk', 'Run'] as const) for (const phase of [0, 0.3, 0.6]) {
      f.stop();
      f.play(gait, { fade: 0 }).time = phase * CLIP_INFO[gait].duration;
      f.gesture(draw, { fade: 0 })!.time = markAt(draw, 'take');
      f.update(0);
      f.object.updateMatrixWorld(true);
      expect(miss(f, 'R', id), `over ${gait} at ${phase}`).toBeLessThan(0.008);
    }
    f.stop();
    f.handling = true;
    const upTo = (action: { time: number }, until: number) => {
      while (action.time < until - 1e-6) f.update(1 / 30);
    };
    const heard: string[] = [];
    f.onMark = (m, clip) => heard.push(`${clip} ${m.kind} ${m.bone}`);
    const drawing = f.play(draw, { fade: 0 });
    const dagger = f.carry.hipR!.node.children[0];
    expect(dagger?.name).toBe('dagger');
    upTo(drawing, markAt(draw, 'take') - 0.05);
    expect(f.holding('R'), 'not before the take').toBeNull();
    upTo(drawing, CLIP_INFO[draw].duration - 0.05);
    expect(f.holding('R')).toBe(dagger);
    const putting = f.play(away, { fade: 0 });
    upTo(putting, markAt(away, 'stow') - 0.05);
    expect(f.holding('R'), 'not before the stow').toBe(dagger);
    upTo(putting, CLIP_INFO[away].duration - 0.05);
    expect(f.holding('R')).toBeNull();
    expect(dagger.parent).toBe(f.carry.hipR!.node);
    // a step with each foot into the guard, and one with each out of it
    expect(heard).toEqual([`${draw} step LeftFoot`, `${draw} reach RightHand`, `${draw} take RightHand`, `${draw} step RightFoot`, `${away} step RightFoot`, `${away} stow RightHand`, `${away} release RightHand`, `${away} step LeftFoot`]);
    f.dispose();
    // no dagger worn: the hand goes where one usually hangs, and takes nothing
    const bare = new Flexoid({}, { faceResolution: 64 });
    expect(bare.getClip(draw).userData.carry).toEqual({ hand: 'R', point: 'hipR', holds: 'dagger', given: false });
    bare.dispose();
  });

  it('makes room with the body: the weight goes onto the other foot, the feet stay, and the other arm does its part', () => {
    for (const who of [{}, { age: 'child' }, { build: 'heavy' }] as FlexoidConfig[]) {
      const f = new Flexoid({ ...who, parts: { top: 'tee', bottom: 'jeans', belt: 'gunbelt' } }, { faceResolution: 64 });
      const what = JSON.stringify(who);
      const K = f.rig.K;
      const pose = () => ({ hips: world(f.bones.Hips), left: world(f.bones.LeftHand), feet: [world(f.bones.LeftFoot), world(f.bones.RightFoot)] });
      for (const name of ['PocketTake', 'BackPocketTake', 'DrawPistol'] as const) {
        at(f, name, 0);
        const rest = pose();
        at(f, name, markAt(name, 'reach'));
        const there = pose();
        // onto the left foot, which frees the hip the right hand goes to
        expect((there.hips.x - rest.hips.x) / K, `${what} ${name}: the hips go across`).toBeGreaterThan(0.012);
        expect(there.left.distanceTo(rest.left) / K, `${what} ${name}: the other arm moves`).toBeGreaterThan(0.03);
        if (name !== 'DrawPistol') for (const i of [0, 1]) expect(there.feet[i].distanceTo(rest.feet[i]) / K, `${what} ${name}: the feet stay`).toBeLessThan(0.004);
      }
      // a take ends as the thing is held, squarely on both feet again
      at(f, 'PocketTake', CLIP_INFO.PocketTake.duration - 1e-4);
      const end = world(f.bones.Hips);
      at(f, 'HoldItem', 0);
      expect(end.distanceTo(world(f.bones.Hips)) / K, `${what}: the take ends where HoldItem begins`).toBeLessThan(0.003);
      // the hand that takes the pistol's other side is up before the chest while the first is still at the holster
      at(f, 'DrawPistol', markAt('DrawPistol', 'take'));
      const chest = world(f.bones.Chest), left = world(f.bones.LeftHand);
      expect((left.z - chest.z) / K, `${what}: the other hand waits before the body`).toBeGreaterThan(0.1);
      expect(Math.abs(left.y - chest.y) / K, `${what}: at the height of the chest`).toBeLessThan(0.2);
      f.dispose();
    }
  });

  it('leaves the front of a coat that reaches the calf to the shin below the knee: seated, it hangs from the knee', () => {
    for (const who of [{}, { age: 'child' }, { build: 'heavy' }, { frame: 'feminine' }] as FlexoidConfig[]) {
      const f = new Flexoid({ ...who, parts: { top: 'duster', bottom: 'jeans' } }, { faceResolution: 64 }), K = f.rig.K, what = JSON.stringify(who);
      const m = f.getMeshes('top').find((x) => x.name === 'top_main') as SkinnedMesh;
      const p = m.geometry.getAttribute('position'), si = m.geometry.getAttribute('skinIndex'), sw = m.geometry.getAttribute('skinWeight');
      // the cloth of the fronts from 15 cm under the knee down: on the hem's bones, with the fifth a thigh has of it there on the bone a hand sweeps
      const low: number[] = [], kneeY = world(f.bones.LeftLowerLeg).y;
      for (let i = 0; i < p.count; i++) {
        if (p.getY(i) > kneeY - 0.15 * K || p.getZ(i) < 0.03 * K) continue;
        low.push(i);
        let hem = 0, skirt = 0;
        for (let k = 0; k < 4; k++) {
          const bone = BONE_NAMES[si.getComponent(i, k)];
          if (bone.endsWith('Hem')) hem += sw.getComponent(i, k);
          if (bone.endsWith('Skirt')) skirt += sw.getComponent(i, k);
        }
        expect(hem, `${what}: on the hem's bone`).toBeGreaterThan(0.7);
        expect(skirt, `${what}: and little on the thigh's`).toBeLessThan(0.25);
      }
      expect(low.length, what).toBeGreaterThan(30);
      // seated, all of it is under the knee: on the thigh's bone it stood out ahead of the knee, as high as the thigh
      at(f, 'Sit', 1);
      const knee = world(f.bones.LeftLowerLeg).y, v = new Vector3();
      for (const i of low) expect((m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).y - knee) / K, `${what}: under the seated knee`).toBeLessThan(-0.05);
      f.dispose();
    }
  });

  it('holds the front of an open coat back off the pocket or the holster under it, and lets it fall again', () => {
    const skirts = ['LeftSkirt', 'RightSkirt'] as const;
    /** How much of a slot's cloth each of the two bones under a coat's fronts carries, and on which side of the body. */
    const onSkirts = (f: Flexoid) => {
      const out = { LeftSkirt: 0, RightSkirt: 0, wrong: 0 };
      for (const m of f.getMeshes('top')) {
        const si = m.geometry.getAttribute('skinIndex'), sw = m.geometry.getAttribute('skinWeight'), pos = m.geometry.getAttribute('position');
        for (let i = 0; i < si.count; i++) for (let k = 0; k < 4; k++) for (const b of skirts) {
          if (si.getComponent(i, k) !== BONE_NAMES.indexOf(b) || sw.getComponent(i, k) < 1e-4) continue;
          out[b] += sw.getComponent(i, k);
          if (pos.getX(i) * (b === 'LeftSkirt' ? 1 : -1) < 0) out.wrong++;
        }
      }
      return out;
    };
    const turn = (f: Flexoid, b: (typeof skirts)[number]) => angle(new Quaternion(), f.bones[b].quaternion);
    // the two bones hang on the thighs: cloth on them goes with the leg until a hand moves it
    for (const side of ['Left', 'Right'] as const) expect(new Flexoid().bones[`${side}Skirt`].parent!.name).toBe(`${side}UpperLeg`);
    for (const top of ['tee', 'tunic', 'robe', 'parka']) {
      const f = new Flexoid({ parts: { top, bottom: 'jeans' } }, { faceResolution: 64 });
      const on = onSkirts(f);
      expect(on.LeftSkirt + on.RightSkirt, `${top}: nothing of it is on those bones`).toBe(0);
      at(f, 'PocketTake', markAt('PocketTake', 'take'));
      for (const b of skirts) expect(turn(f, b), `${top}: ${b} stays`).toBeLessThan(0.01);
      f.dispose();
    }
    for (const [top, who] of [...['labcoat', 'coat'].flatMap((top) => [{}, { age: 'child' }, { build: 'heavy' }].map((who) => [top, who])), ['duster', {}]] as [string, FlexoidConfig][]) {
      const f = new Flexoid({ ...who, parts: { top, bottom: 'jeans', belt: 'gunbelt' } }, { faceResolution: 64 });
      const what = `${top} ${JSON.stringify(who)}`;
      const on = onSkirts(f);
      for (const b of skirts) expect(on[b], `${what}: its front is on ${b}`).toBeGreaterThan(20);
      expect(on.wrong, `${what}: each front on the bone of its own side`).toBe(0);
      // past the side for the holster on the thigh, to the side for the trouser pocket, part of the way for the seat
      for (const [name, least, most] of [['PocketTake', 100, 120], ['PocketPut', 100, 120], ['BackPocketTake', 50, 70], ['DrawPistol', 140, 160], ['HolsterPistol', 140, 160]] as const) {
        let far = 0;
        for (let t = 0; t < CLIP_INFO[name].duration; t += 1 / 30) {
          at(f, name, t);
          far = Math.max(far, turn(f, 'RightSkirt'));
          expect(turn(f, 'LeftSkirt'), `${what} ${name}: the other front hangs`).toBeLessThan(0.01);
        }
        expect(far, `${what} ${name}: the front goes back`).toBeGreaterThan(least);
        expect(far, `${what} ${name}: and no further`).toBeLessThan(most);
        for (const t of [0, CLIP_INFO[name].duration - 1e-4]) {
          at(f, name, t);
          expect(turn(f, 'RightSkirt'), `${what} ${name}: it hangs at ${t.toFixed(1)}`).toBeLessThan(0.5);
        }
      }
      // it is back before the hand is at the pocket, and stays back until the hand is out
      at(f, 'PocketTake', markAt('PocketTake', 'reach'));
      expect(turn(f, 'RightSkirt'), `${what}: clear as the hand comes`).toBeGreaterThan(95);
      at(f, 'PocketTake', markAt('PocketTake', 'take'));
      expect(turn(f, 'RightSkirt'), `${what}: clear as it takes`).toBeGreaterThan(95);
      // nothing else moves them: a walk, a wave, a take from a place that is not under the front
      for (const name of ['Walk', 'Sit', 'Wave', 'BreastPocketTake'] as const) for (const t of [0.2, 0.6]) {
        at(f, name, t);
        for (const b of skirts) expect(turn(f, b), `${what} ${name}: ${b} at rest`).toBeLessThan(0.01);
      }
      f.dispose();
    }
    // what hangs at the hip is under the front as a pocket is: the scabbard's side for the sword, the holster's for the pistol
    for (const [hip, b, o, names] of [['scabbard', 'LeftSkirt', 'RightSkirt', ['DrawSword', 'SheatheSword']], ['holster', 'RightSkirt', 'LeftSkirt', ['DrawPistol', 'HolsterPistol']]] as const) {
      const f = new Flexoid({ parts: { top: 'labcoat', bottom: 'jeans', hip } }, { faceResolution: 64 });
      for (const name of names) {
        let far = 0;
        for (let t = 0; t < CLIP_INFO[name].duration; t += 1 / 30) {
          at(f, name, t);
          far = Math.max(far, turn(f, b));
          expect(turn(f, o), `${hip} ${name}: the other front hangs`).toBeLessThan(0.01);
        }
        expect(far, `${hip} ${name}: the front goes back`).toBeGreaterThan(100);
        expect(far, `${hip} ${name}: and no further`).toBeLessThan(120);
        for (const t of [0, CLIP_INFO[name].duration - 1e-4]) {
          at(f, name, t);
          expect(turn(f, b), `${hip} ${name}: it hangs at ${t.toFixed(1)}`).toBeLessThan(0.5);
        }
      }
      // back before the blade's point comes to the mouth
      if (hip === 'scabbard') {
        at(f, 'SheatheSword', markAt('SheatheSword', 'stow') - 0.5);
        expect(turn(f, b), 'clear as the point comes').toBeGreaterThan(95);
      }
      f.dispose();
    }
    // the other hand's coat front for a left-hander, and a body with no pocket there still clears the place the hand goes to
    const left = new Flexoid({ leftHanded: true, parts: { top: 'labcoat', bottom: 'jeans' } }, { faceResolution: 64 });
    at(left, 'PocketTake', markAt('PocketTake', 'take'));
    expect(turn(left, 'LeftSkirt')).toBeGreaterThan(95);
    expect(turn(left, 'RightSkirt')).toBeLessThan(0.01);
    left.setPart('bottom', 'kilt');
    expect(left.carry.pocketL).toBeUndefined();
    at(left, 'PocketTake', markAt('PocketTake', 'take'));
    expect(turn(left, 'LeftSkirt')).toBeGreaterThan(95);
    // the coat off, the same clip leaves the bones alone
    left.setPart('top', 'tee');
    at(left, 'PocketTake', markAt('PocketTake', 'take'));
    expect(turn(left, 'LeftSkirt')).toBeLessThan(0.01);
    left.dispose();
  });

  it('draws over a walk and a run with the trunk going with the arm, so the hand still finds the hilt', () => {
    for (const [draw, away] of [...DRAWS, DAGGER]) for (const name of [draw, away]) expect(CLIP_INFO[name].gesture, name).toBe('upper');
    expect(gestureBones('upper').sort()).toEqual([...gestureBones('both'), 'Spine', 'Chest', 'Pendant', 'PendantTip', ...HELPER_BONES].sort());
    const f = new Flexoid({ parts: { hip: 'scabbard', back: 'sword' } }, { faceResolution: 64 });
    f.handling = false;
    const legs = BONE_NAMES.filter((b) => /Leg|Foot|Toes|Hips/.test(b));
    for (const gait of ['Walk', 'Run'] as const)
      for (const phase of [0, 0.3, 0.6]) {
        const lay = (over: ClipName | null, t = 0) => {
          f.stop();
          f.play(gait, { fade: 0 }).time = phase * CLIP_INFO[gait].duration;
          if (over) f.gesture(over, { fade: 0 })!.time = t;
          f.update(0);
          f.object.updateMatrixWorld(true);
          return legs.map((b) => f.bones[b].quaternion.clone());
        };
        const alone = lay(null);
        for (const [draw, id] of [['DrawSword', 'hipL'], ['DrawBack', 'backR']] as const) {
          const under = lay(draw, markAt(draw, 'take'));
          expect(miss(f, 'R', id), `${draw} over ${gait} at ${phase}`).toBeLessThan(0.008);
          under.forEach((q, i) => expect(angle(q, alone[i]), `${draw} over ${gait}: ${legs[i]} is the gait's`).toBeLessThan(0.01));
        }
      }
    f.dispose();
  });

  it('writes the carry points, a thing that is out and what the clips are for into the file', async () => {
    const f = new Flexoid({ parts: ARMED });
    const sword = f.thing('hipL')!;
    const names = ['Idle', 'DrawSword', 'SheatheSword', 'DrawPistol', 'Guard'] as const;
    const glb = await exportGLB(f, { animations: [...names] });
    const json = read(glb);
    const index = (name: string) => json.nodes.findIndex((n: { name: string }) => n.name === name);
    for (const id of Object.keys(f.carry) as CarryId[]) {
      const node = json.nodes[index(CARRY_NAMES[id])];
      expect(node, id).toBeDefined();
      expect(json.nodes[index(f.carry[id]!.bone)].children, `${id} on its bone`).toContain(index(CARRY_NAMES[id]));
      expect(node.extras.carry, id).toEqual(JSON.parse(JSON.stringify(f.carry[id]!.node.userData.carry)));
      expect(node.rotation, id).toHaveLength(4);
      for (const skin of json.skins) expect(skin.joints, 'a carry point is no bone').not.toContain(index(CARRY_NAMES[id]));
    }
    // the sword is a node of its own on its carry point, one mesh a colour; the pistol is still part of the costume
    const kept = json.nodes[index(CARRY_NAMES.hipL)];
    expect(kept.extras.carry.filled).toBe(false);
    expect(kept.children.map((c: number) => json.nodes[c].name)).toEqual(['sword']);
    expect(json.nodes[index('sword')].children.map((c: number) => json.nodes[c].name).sort()).toEqual(['sword_grip', 'sword_metal']);
    for (const m of ['sword_grip', 'sword_metal']) expect(json.nodes[index(m)].mesh, m).toBeGreaterThanOrEqual(0);
    expect(json.nodes[index(CARRY_NAMES.thighR)].children).toBeUndefined();
    const clip = (name: string) => json.animations.find((a: { name: string }) => a.name === name);
    for (const name of ['DrawSword', 'SheatheSword', 'DrawPistol'] as const) {
      expect(clip(name).extras.carry, name).toEqual(f.getClip(name).userData.carry);
      expect(clip(name).extras.marks, name).toEqual(CLIP_INFO[name].marks);
      expect(clip(name).extras.hands, name).toEqual(CLIP_INFO[name].hands);
      expect(clip(name).extras.gesture, name).toBe('upper');
    }
    expect(clip('DrawSword').extras).toMatchObject({ into: 'Guard', carry: { hand: 'R', point: 'hipL', holds: 'sword', given: true } });
    expect(clip('SheatheSword').extras.from).toBe('Guard');
    expect(clip('DrawPistol').extras.carry.point).toBe('thighR');
    expect(clip('Idle').extras.carry).toBeUndefined();
    // the sword turns in the hand through the draw: its track is in the file
    expect(clip('DrawSword').channels.some((c: { target: { node: number } }) => c.target.node === index('RightGrip'))).toBe(true);
    // loaded by three, the same helper finds them (Node decodes no pictures, so the file is read without them)
    const loaded = await new GLTFLoader().parseAsync(noPictures(glb), '');
    const found = carryPoints(loaded.scene);
    expect(Object.keys(found).sort()).toEqual(Object.keys(f.carry).sort());
    for (const id of Object.keys(found) as CarryId[]) {
      const { node, bone, ...said } = found[id]!;
      expect(bone, id).toBe(f.carry[id]!.bone);
      expect(said, id).toEqual(JSON.parse(JSON.stringify(f.carry[id]!.node.userData.carry)));
      expect(node.position.distanceTo(f.carry[id]!.node.position), id).toBeLessThan(1e-5);
    }
    expect(found.hipL!.node.children[0].name).toBe('sword');
    const drawn = loaded.animations.find((a) => a.name === 'DrawSword')!;
    expect(drawn.userData.carry).toEqual(f.getClip('DrawSword').userData.carry);
    expect(marksPassed(drawn, 0.38, 0.42).map((m) => m.kind)).toEqual(['take']);
    // a left-hander's file has the clips for the left hand, under the usual names
    const left = new Flexoid({ leftHanded: true, parts: { hip: 'scabbard' } });
    const other = read(await exportGLB(left, { animations: ['DrawSword', 'Walk'] }));
    expect(other.animations[0].extras).toMatchObject({ mirrored: true, carry: { hand: 'L', point: 'hipR' } });
    expect(other.animations[1].extras.mirrored).toBeUndefined();
    expect(other.nodes.some((n: { name: string }) => n.name === CARRY_NAMES.hipR)).toBe(true);
    // a file of clips to share is of no outfit: no carry points in it, nothing in a hand
    f.hold(sword, 'R');
    const shared = await new GLTFLoader().parseAsync(await exportClips(f, { animations: ['DrawSword'] }), '');
    expect(carryPoints(shared.scene)).toEqual({});
    expect(shared.scene.getObjectByName('sword')).toBeUndefined();
    expect(shared.scene.getObjectByName('RightGrip')).toBeDefined();
    expect(sword.visible && f.carry.hipL!.node.visible, 'as it was').toBe(true);
    for (const x of [f, left]) x.dispose();
  });

  it('takes left-handed, an empty carrier and one worn the other way round in a config, and repairs them', () => {
    const good = { leftHanded: true, parts: { bottom: 'jeans', hip: { id: 'scabbard', filled: false, mirror: false } } };
    expect(validateConfig(good)).toEqual({ config: good, changes: [] });
    const { config, changes } = validateConfig({ leftHanded: 'yes', parts: { bottom: 'jeans', top: { id: 'tee', filled: false }, hip: { id: 'scabbard', filled: 'no', mirror: true }, back: { id: 'sword', filled: true } } });
    expect(config).toEqual({ parts: { bottom: 'jeans', top: 'tee', hip: { id: 'scabbard', mirror: true }, back: 'sword' } });
    expect(changes.map((c) => c.path).sort()).toEqual(['leftHanded', 'parts.hip.filled', 'parts.top.filled']);
    expect(catalogueText()).toMatch(/- scabbard: .*\(keeps sword at hipL\)/);
    const f = new Flexoid(good);
    expect(f.toJSON()).toMatchObject({ leftHanded: true, parts: { hip: { id: 'scabbard', filled: false, mirror: false } } });
    // the scabbard stays where the config has it; the jeans have their pockets
    expect(Object.keys(f.carry).sort()).toEqual(['hipL', 'pocketL', 'pocketR', 'seatL', 'seatR']);
    f.dispose();
  });

  /** The clips into a pocket, a pouch or a bag: an outfit that has the place, the place, and the hand that goes into it. */
  const POCKETS = [
    ['Pocket', { bottom: 'jeans' }, 'pocketR', 'R'],
    ['BackPocket', { bottom: 'jeans' }, 'seatR', 'R'],
    ['BreastPocket', { top: 'shirt' }, 'breastL', 'R'],
    ['CoatPocket', { top: 'suit' }, 'insideL', 'R'],
    ['Pouch', { belt: 'utility' }, 'pouchR', 'R'],
    ['Bag', { back: 'messenger' }, 'sideL', 'L'],
    ['Pack', { back: 'backpack' }, 'packR', 'R'],
  ] as const;
  const pair = (name: string) => [`${name}Take`, `${name}Put`] as [ClipName, ClipName];
  /** Play on to a moment of the clip, a frame at a time, so that its marks are heard. */
  const upTo = (f: Flexoid, action: { time: number }, until: number) => {
    while (action.time < until - 1e-6) f.update(1 / 30);
  };

  it('has a place for a small thing in a pocket, a pouch or a bag, with nothing of its own in it', () => {
    const f = new Flexoid({ parts: { top: 'shirt', bottom: 'jeans', back: 'messenger' } });
    expect(Object.keys(f.carry).sort()).toEqual(['breastL', 'pocketL', 'pocketR', 'seatL', 'seatR', 'sideL']);
    for (const c of Object.values(f.carry)) {
      expect(c, c!.id).toMatchObject({ holds: ITEM, inside: true, thing: false, filled: false });
      expect(c!.node.children, c!.id).toHaveLength(0);
      expect(f.thing(c!.id), 'the outfit has nothing to hand over').toBeNull();
    }
    expect(f.thingsOut()).toEqual([]);
    expect([f.carry.pocketR!.bone, f.carry.seatL!.bone, f.carry.sideL!.bone, f.carry.breastL!.bone]).toEqual(['Hips', 'Hips', 'Hips', 'Chest']);
    // what is put in one is out of sight, and seen again in a hand
    const phone = new Group();
    f.stow(phone, 'pocketR');
    expect(phone.parent).toBe(f.carry.pocketR!.node);
    expect(phone.visible).toBe(false);
    f.hold(phone, 'R');
    expect(phone.visible).toBe(true);
    f.stow('R', 'seatL');
    expect(phone.parent).toBe(f.carry.seatL!.node);
    expect(phone.visible).toBe(false);
    // what the game had hidden itself stays hidden
    const secret = new Group();
    secret.visible = false;
    f.stow(secret, 'breastL');
    f.hold(secret, 'L');
    expect(secret.visible).toBe(false);
    // a left-hander's pockets are where everyone's are; what keeps a weapon goes to the other side as before
    const left = new Flexoid({ leftHanded: true, parts: { top: 'shirt', back: 'messenger', hip: 'scabbard' } });
    expect(Object.keys(left.carry).sort()).toEqual(['breastL', 'hipR', 'sideL']);
    // and a part is worn the other way round where the config says so
    const cross = new Flexoid({ parts: { top: { id: 'shirt', mirror: true } } });
    expect(Object.keys(cross.carry)).toEqual(['breastR']);
    // the catalogue tells them from what a part keeps of its own; only that can be worn empty
    expect(catalogueText()).toMatch(/- jeans: .*\(a place for a small thing at pocketL, pocketR, seatL, seatR\)/);
    expect(catalogueText()).toMatch(/- scabbard: .*\(keeps sword at hipL\) /);
    const { config, changes } = validateConfig({ parts: { bottom: { id: 'jeans', filled: false, mirror: true } } });
    expect(config).toEqual({ parts: { bottom: { id: 'jeans', mirror: true } } });
    expect(changes.map((c) => c.path)).toEqual(['parts.bottom.filled']);
    for (const x of [f, left, cross]) x.dispose();
  });

  it('puts the hand into the pocket as the pocket lies, and brings it out by the mouth, on every body', () => {
    for (const [who, person] of Object.entries(PEOPLE))
      for (const [name, parts, id, hand] of POCKETS) {
        const [take, put] = pair(name);
        const what = `${who}: ${name}`;
        const f = new Flexoid({ ...person, parts: { ...person.parts, ...parts } });
        f.handling = false;
        expect(f.getClip(take).userData.carry, what).toEqual({ hand, point: id, holds: ITEM, given: true });
        expect(f.getClip(put).userData.carry, what).toEqual(f.getClip(take).userData.carry);
        const place = () => f.carry[id]!.node.getWorldQuaternion(new Quaternion());
        at(f, take, markAt(take, 'take'));
        expect(miss(f, hand, id), `${what}: the hand on the thing`).toBeLessThan(0.004);
        // palm to the body and fingers down the way in, as far as the wrist goes
        expect(angle(f.grips[hand].getWorldQuaternion(new Quaternion()), place()), `${what}: lying as the pocket lies`).toBeLessThan(22);
        at(f, put, markAt(put, 'stow'));
        expect(miss(f, hand, id), `${what}: back in its place`).toBeLessThan(0.004);
        // out along the hand's own length, so the fingers leave by the mouth and not through the cloth
        at(f, take, markAt(take, 'take') + 0.25);
        const out = world(f.grips[hand]).sub(world(f.carry[id]!.node));
        const way = new Vector3(...f.carry[id]!.pull).normalize().applyQuaternion(place());
        // a breast pocket takes the fingers only, so its way out is shorter than 5 cm
        expect(out.length() / f.rig.K, `${what}: on its way out`).toBeGreaterThan(Math.min(0.05, 0.9 * new Vector3(...f.carry[id]!.pull).length()));
        expect(out.normalize().dot(way), `${what}: by the mouth`).toBeGreaterThan(0.97);
        at(f, take, CLIP_INFO[take].duration - 1e-3);
        expect(miss(f, hand, id), `${what}: out`).toBeGreaterThan(0.25);
        f.dispose();
      }
    // where the outfit has no such place the hand goes where one usually is, and the clip says so
    const bare = new Flexoid({});
    expect(bare.getClip('PocketTake').userData.carry).toEqual({ hand: 'R', point: 'pocketR', holds: ITEM, given: false });
    at(bare, 'PocketTake', markAt('PocketTake', 'take'));
    const grip = world(bare.grips.R).divideScalar(bare.rig.K), hips = world(bare.bones.Hips).divideScalar(bare.rig.K);
    // by the hip wherever the hips are: the weight is on the other foot while the hand is in
    expect(grip.x - hips.x, 'by the right hip').toBeLessThan(-0.08);
    expect(Math.abs(grip.y - hips.y)).toBeLessThan(0.2);
    bare.dispose();
  });

  it('takes a thing out to where it is held before the belly, and puts it away from there', () => {
    const f = new Flexoid({ parts: { top: 'suit', bottom: 'jeans', belt: 'utility', back: 'backpack' } });
    f.handling = false;
    const BODY = BONE_NAMES.filter((b) => !b.startsWith('Cape') && !HANGS.includes(b));
    const snap = (clip: ClipName, t: number) => {
      at(f, clip, t, { mirror: false });
      return { q: BODY.map((b) => f.bones[b].quaternion.clone()), hips: f.bones.Hips.position.clone() };
    };
    const apart = (a: ReturnType<typeof snap>, b: ReturnType<typeof snap>) => Math.max(...a.q.map((q, i) => angle(q, b.q[i])), a.hips.distanceTo(b.hips) * 1000);
    expect(CLIP_INFO.HoldItem).toMatchObject({ loop: true, gesture: 'R', hands: { R: { grip: 'item' } } });
    expect(CLIP_INFO.HoldItem.carry).toBeUndefined();
    const held = snap('HoldItem', 0);
    for (const [name, , id] of POCKETS) {
      const [take, put] = pair(name);
      // drawn for the right hand: the bag on the right hip, which the messenger's is not
      const point = id === 'sideL' ? 'sideR' : id;
      expect(CLIP_INFO[take], take).toMatchObject({ loop: false, into: 'HoldItem', gesture: 'upper', carry: { hand: 'R', points: [point], holds: [ITEM] } });
      expect(CLIP_INFO[put], put).toMatchObject({ loop: false, from: 'HoldItem', gesture: 'upper', carry: CLIP_INFO[take].carry });
      expect(apart(snap(take, CLIP_INFO[take].duration - 1e-4), held), `${take} ends in HoldItem`).toBeLessThan(0.5);
      expect(apart(snap(put, 0), held), `${put} starts in HoldItem`).toBeLessThan(0.5);
      expect(apart(snap(take, 0), snap(put, CLIP_INFO[put].duration - 1e-4)), `${put} ends as ${take} starts`).toBeLessThan(0.5);
      // the marks: the hand on it, then out with it; home, then let go. The thing is in the fingers between them
      expect(CLIP_INFO[take].marks!.map((m) => `${m.kind} ${m.bone}`), take).toEqual(['reach RightHand', 'take RightHand']);
      expect(CLIP_INFO[put].marks!.map((m) => `${m.kind} ${m.bone}`), put).toEqual(['stow RightHand', 'release RightHand']);
      expect(CLIP_INFO[take].hands, take).toEqual({ R: { thing: expect.any(String), grip: 'item', from: markAt(take, 'take') } });
      expect(CLIP_INFO[put].hands, put).toEqual({ R: { thing: expect.any(String), grip: 'item', from: 0, to: markAt(put, 'stow') } });
      expect(CLIP_INFO[put].duration, 'putting away takes longer').toBeGreaterThan(CLIP_INFO[take].duration);
      expect(isHanded(take) && isHanded(put), name).toBe(true);
    }
    // held up where it can be seen: the hand before the belly, open under the thing, and the eyes on it
    at(f, 'HoldItem', 1);
    const hand = world(f.bones.RightHand).divideScalar(f.rig.K), chest = world(f.bones.Chest).divideScalar(f.rig.K);
    expect(hand.z - chest.z, 'out in front').toBeGreaterThan(0.2);
    expect(Math.abs(hand.x - chest.x), 'before the body').toBeLessThan(0.2);
    expect(new Vector3(0, 0, 1).applyQuaternion(f.bones.Head.getWorldQuaternion(new Quaternion())).y, 'looking down at it').toBeLessThan(-0.2);
    f.dispose();
  });

  it('hands a thing of the game\'s own from the pocket to the hand and back, a small one between two fingers', () => {
    const f = new Flexoid({ parts: { top: 'tee', bottom: 'jeans' } }, { faceResolution: 64 });
    const heard: string[] = [];
    f.onMark = (m, clip) => heard.push(`${clip} ${m.kind}`);
    const phone = new Group();
    f.stow(phone, 'pocketR');
    const take = f.play('PocketTake', { fade: 0 });
    upTo(f, take, markAt('PocketTake', 'take') - 0.05);
    expect(f.holding('R'), 'not before the take').toBeNull();
    expect(phone.visible).toBe(false);
    upTo(f, take, CLIP_INFO.PocketTake.duration - 0.05);
    expect(f.holding('R')).toBe(phone);
    expect(phone.parent).toBe(f.grips.R);
    expect(phone.visible, 'seen as it comes out').toBe(true);
    expect(phone.position.length(), 'in the palm').toBe(0);
    // the fingers are the clip's own: open under a thing that fills the hand
    const curl = () => angle(new Quaternion(), f.bones.RightMiddleProximal.quaternion);
    const open = curl();
    expect(open).toBeLessThan(45);
    f.play('HoldItem', { fade: 0 });
    for (let i = 0; i < 20; i++) f.update(1 / 30);
    expect(f.holding('R')).toBe(phone);
    const put = f.play('PocketPut', { fade: 0 });
    upTo(f, put, markAt('PocketPut', 'stow') - 0.05);
    expect(f.holding('R'), 'not before the stow').toBe(phone);
    upTo(f, put, CLIP_INFO.PocketPut.duration - 0.05);
    expect(f.holding('R')).toBeNull();
    expect(phone.parent).toBe(f.carry.pocketR!.node);
    expect(phone.visible, 'out of sight again').toBe(false);
    expect(heard).toEqual(['PocketTake reach', 'PocketTake take', 'PocketPut stow', 'PocketPut release']);
    // an empty pocket gives nothing
    f.carry.pocketR!.node.remove(phone);
    f.stop();
    upTo(f, f.play('PocketTake', { fade: 0 }), CLIP_INFO.PocketTake.duration - 0.05);
    expect(f.holding('R')).toBeNull();
    f.stop();
    // a coin, a key, a note says it is small: it comes out between thumb and forefinger, at the fingertips
    const coin = new Group();
    coin.userData.pinch = true;
    f.stow(coin, 'pocketR');
    upTo(f, f.play('PocketTake', { fade: 0 }), CLIP_INFO.PocketTake.duration - 0.05);
    expect(f.holding('R')).toBe(coin);
    const pinch = f.grips.R.userData.pinch as { fingers: Record<string, number[]>; at: number[] };
    expect(Object.keys(pinch.fingers)).toEqual(fingerBones('R'));
    expect(coin.position.toArray()).toEqual(pinch.at);
    expect(coin.position.length() / f.rig.K, 'out at the fingertips').toBeGreaterThan(0.04);
    f.object.updateMatrixWorld(true);
    const tips = (['Thumb', 'Index'] as const).map((n) => world(f.bones[`Right${n}Distal`]));
    for (const tip of tips) expect(tip.distanceTo(world(coin)) / f.rig.K, 'between the two fingertips').toBeLessThan(0.045);
    expect(tips[0].distanceTo(tips[1]) / f.rig.K, 'which are together').toBeLessThan(0.06);
    expect(curl(), 'the rest of the hand curled out of the way').toBeGreaterThan(open + 15);
    // by hand too, and on a character loaded from a file
    f.release('R');
    f.hold(coin, 'L', { fingers: 'pinch' });
    expect(coin.position.toArray()).toEqual((f.grips.L.userData.pinch as typeof pinch).at);
    expect(new HandGrip(f.object, 'L', 'pinch').pinchAt.toArray()).toEqual(coin.position.toArray());
    f.dispose();
  });

  it('lies over a mouth no hand goes into flat, hooks its fingers in, and looks at a place low at the hip', () => {
    // how far a hand's fingers are bent at the knuckle, and how far its head looks down
    const bent = (f: Flexoid, hand: 'L' | 'R') => angle(f.bones[`${hand === 'L' ? 'Left' : 'Right'}MiddleProximal`].quaternion, new Quaternion());
    const down = (f: Flexoid) => -new Vector3(0, 0, 1).applyQuaternion(f.bones.Head.getWorldQuaternion(new Quaternion())).y;
    // the way a hand's fingers point in its grip frame, which leans 18 degrees across the palm
    const along = new Vector3(0, Math.sin(Math.PI / 10), Math.cos(Math.PI / 10));
    for (const [who, person] of Object.entries(PEOPLE)) {
      const f = new Flexoid({ ...person, parts: { ...person.parts, top: 'shirt', bottom: 'jeans', belt: 'utility', back: 'messenger' } }, { faceResolution: 64 });
      f.handling = false;
      // a pocket on the breast, a small pouch on the front of the belt and the corner of the bag; a trouser pocket takes the hand flat
      for (const [name, id, hand, over] of [['BreastPocket', 'breastL', 'R', true], ['Pouch', 'pouchR', 'R', true], ['Bag', 'sideL', 'L', true], ['Pocket', 'pocketR', 'R', false]] as const) {
        const [take] = pair(name);
        const what = `${who}: ${name}`;
        const place = f.carry[id]!;
        const way = new Vector3(...place.pull).normalize();
        at(f, take, markAt(take, 'reach') - 0.06);
        const q = place.node.getWorldQuaternion(new Quaternion());
        // the way out against the hand's own length: across it over a mouth, back along it out of a pocket
        expect(way.dot(along), `${what}: the way out`)[over ? 'toBeGreaterThan' : 'toBeLessThan'](over ? -0.75 : -0.99);
        expect(bent(f, hand), `${what}: the fingers`)[over ? 'toBeGreaterThan' : 'toBeLessThan'](over ? 30 : 15);
        if (over) {
          // the knuckles stay over the mouth, and what is taken comes up
          expect(way.clone().applyQuaternion(q).y, `${what}: up out of it`).toBeGreaterThan(0.7);
          expect(world(f.bones[`${hand === 'L' ? 'Left' : 'Right'}MiddleProximal`]).y, `${what}: the knuckles over it`).toBeGreaterThan(world(place.node).y);
        }
        // the eyes are on a place at the hip before the hand has the thing
        if (name !== 'BreastPocket') expect(down(f), `${what}: looking down at it`).toBeGreaterThan(0.2);
      }
      f.dispose();
    }
    // a pouch at the side of the hip is gone down into as a pocket is, and so is one big enough for the hand
    for (const parts of [{ hip: 'pouches' }, { belt: 'toolbelt' }] as const) {
      const f = new Flexoid({ parts }, { faceResolution: 64 });
      const k = f.carry.pouchR ?? f.carry.pouchL!;
      expect(new Vector3(...k.pull).normalize().dot(along), Object.values(parts)[0]).toBeLessThan(-0.99);
      f.dispose();
    }
  });

  it('goes into a place on one side with the hand of that side, and keeps the thing in the hand that took it', () => {
    // a bag on the left hip is gone into with the left hand, whoever wears it; a breast pocket with the hand across from it
    const f = new Flexoid({ parts: { top: 'shirt', bottom: 'jeans', back: 'messenger' } }, { faceResolution: 64 });
    const left = new Flexoid({ leftHanded: true, parts: { top: 'shirt', bottom: 'jeans', back: 'messenger' } }, { faceResolution: 64 });
    const carried = (clip: AnimationClip) => clip.userData.carry as { hand: string; point: string };
    const says = (x: Flexoid, name: ClipName) => [carried(x.getClip(name)).hand, carried(x.getClip(name)).point, !!x.getClip(name).userData.mirrored];
    expect(says(f, 'PocketTake')).toEqual(['R', 'pocketR', false]);
    expect(says(left, 'PocketTake')).toEqual(['L', 'pocketL', true]);
    expect(says(f, 'BackPocketPut')).toEqual(['R', 'seatR', false]);
    expect(says(left, 'BackPocketPut')).toEqual(['L', 'seatL', true]);
    for (const x of [f, left]) {
      expect(says(x, 'BagTake'), 'the bag is on the left').toEqual(['L', 'sideL', true]);
      expect(says(x, 'BagPut')).toEqual(['L', 'sideL', true]);
      expect(says(x, 'BreastPocketTake'), 'the pocket is on the left breast').toEqual(['R', 'breastL', false]);
      const marks = x.getClip('BagTake').userData.marks as { kind: string; bone: string }[];
      expect(marks.map((m) => m.bone)).toEqual(['LeftHand', 'LeftHand']);
      expect((x.getClip('BagTake').userData.hands as { L?: unknown }).L).toEqual(CLIP_INFO.BagTake.hands!.R);
    }
    // a weapon is still drawn by the hand that fights with it
    expect(isHanded('HoldItem')).toBe(true);
    expect(f.getClip('HoldItem').userData.mirrored).toBeUndefined();
    expect(left.getClip('HoldItem').userData.mirrored).toBe(true);
    // which clips go with the hand that has the thing: one hand's alone, with a loose thing in it from the start
    expect(Flexoid.animations.filter((n) => itemHand(n)).sort()).toEqual(['HoldItem', 'Phone', 'Text', 'ReadCompass', 'Give', 'ShowPapers', 'Throw', 'ThrowReady', 'ThrowHold', 'ThrowStrike', 'RollDice', 'CarryTray', 'Deal', 'SlatePut', 'Swipe', 'Dribble', 'Scry', 'CastLots', 'ChalkUp', ...POCKETS.map(([name]) => `${name}Put`)].sort());
    // (a ball of crystal lies on the left palm, and the right hand goes over it)
    for (const n of Flexoid.animations) if (itemHand(n)) expect(itemHand(n), n).toBe(n === 'Scry' ? 'L' : 'R');
    const orb = new Group();
    for (const [hand, mirror] of [['L', false], ['R', true]] as const) {
      f.hold(orb, hand);
      expect(f.play('Scry', { fade: 0 }).getClip(), `an orb in ${hand}`).toBe(f.getClip('Scry', mirror));
      expect(f.play('Dribble', { fade: 0 }).getClip(), `a ball in ${hand}`).toBe(f.getClip('Dribble', !mirror));
      f.release(hand);
    }
    // out of the bag with the left hand: held in the left, and put in the left trouser pocket
    const phone = new Group();
    f.stow(phone, 'sideL');
    upTo(f, f.play('BagTake', { fade: 0 }), CLIP_INFO.BagTake.duration - 0.05);
    expect(f.holding('L')).toBe(phone);
    expect(f.holding('R')).toBeNull();
    expect(f.play('HoldItem', { fade: 0 }).getClip(), 'held where it is').toBe(f.getClip('HoldItem', true));
    const put = f.play('PocketPut', { fade: 0 });
    expect(put.getClip().userData.carry).toMatchObject({ hand: 'L', point: 'pocketL' });
    upTo(f, put, CLIP_INFO.PocketPut.duration - 0.05);
    expect(phone.parent).toBe(f.carry.pocketL!.node);
    expect(f.holding('L')).toBeNull();
    // with the hands empty again, the usual hand
    expect(f.play('HoldItem', { fade: 0 }).getClip()).toBe(f.getClip('HoldItem'));
    expect(carried(f.play('PocketPut', { fade: 0 }).getClip()).hand).toBe('R');
    // in the left hand, to a place only the right can go into: the clip stays as it is, and a game passes it over first
    f.stop();
    f.hold(phone, 'L');
    expect(f.play('BreastPocketPut', { fade: 0 }).getClip().userData.carry).toMatchObject({ hand: 'R', point: 'breastL' });
    expect(f.play('Give', { fade: 0 }).getClip().userData.mirrored, 'handed over by the hand that has it').toBe(true);
    // a thing in each hand, or a say of the game's own: no guessing
    f.hold(new Group(), 'R');
    expect(f.play('HoldItem', { fade: 0 }).getClip()).toBe(f.getClip('HoldItem'));
    expect(f.play('HoldItem', { fade: 0, mirror: true }).getClip()).toBe(f.getClip('HoldItem', true));
    // a left-hander's right hand took from the breast pocket: held in the right
    f.stop();
    left.stow(phone, 'breastL');
    upTo(left, left.play('BreastPocketTake', { fade: 0 }), CLIP_INFO.BreastPocketTake.duration - 0.05);
    expect(left.holding('R')).toBe(phone);
    expect(left.play('HoldItem', { fade: 0 }).getClip().userData.mirrored).toBeUndefined();
    for (const x of [f, left]) x.dispose();
  });

  it('turns the head down to the bag at the hip and to a breast pocket while the hand is there', () => {
    const f = new Flexoid({ parts: { top: 'shirt', bottom: 'jeans', back: 'messenger' } }, { faceResolution: 64 });
    const face = () => new Vector3(0, 0, 1).applyQuaternion(f.bones.Head.getWorldQuaternion(new Quaternion()));
    for (const [name, mark, least] of [['BagTake', 'reach', 30], ['BagPut', 'stow', 34], ['BreastPocketTake', 'reach', 28], ['BreastPocketPut', 'stow', 32]] as const) {
      at(f, name, markAt(name, mark) - 0.06);
      const d = face();
      expect((Math.asin(-d.y) * 180) / Math.PI, `${name}: the face is turned down`).toBeGreaterThan(least);
      // the bag hangs at the left hip, round to the back: the face is turned to that side as well
      if (name.startsWith('Bag')) expect(d.x, `${name}: and to the bag`).toBeGreaterThan(0.45);
      at(f, name, CLIP_INFO[name].duration - 0.02);
      expect(Math.abs(face().x), `${name}: ahead again at the end`).toBeLessThan(0.2);
    }
    f.dispose();
  });

  it('goes into a pocket over a walk and a run, and writes the places and the clips into the file', async () => {
    const f = new Flexoid({ parts: { top: 'shirt', bottom: 'jeans', belt: 'utility', back: 'backpack' } }, { faceResolution: 64 });
    f.handling = false;
    for (const gait of ['Walk', 'Run'] as const)
      for (const phase of [0, 0.3, 0.6])
        for (const [take, id] of [['PocketTake', 'pocketR'], ['BackPocketTake', 'seatR'], ['BreastPocketTake', 'breastL'], ['PouchTake', 'pouchR'], ['PackTake', 'packR']] as const) {
          f.stop();
          f.play(gait, { fade: 0 }).time = phase * CLIP_INFO[gait].duration;
          f.gesture(take, { fade: 0 })!.time = markAt(take, 'take');
          f.update(0);
          f.object.updateMatrixWorld(true);
          expect(miss(f, 'R', id), `${take} over ${gait} at ${phase}`).toBeLessThan(0.008);
        }
    f.stop();
    f.handling = true;
    // the game's own thing in a pocket goes into the file where it is, and its place says it is inside
    const names = ['PocketTake', 'PocketPut', 'HoldItem', 'PackTake'] as const;
    const glb = await exportGLB(f, { animations: [...names] });
    const json = read(glb);
    const index = (name: string) => json.nodes.findIndex((n: { name: string }) => n.name === name);
    for (const id of Object.keys(f.carry) as CarryId[]) {
      const node = json.nodes[index(CARRY_NAMES[id])];
      expect(node.extras.carry, id).toEqual(JSON.parse(JSON.stringify(f.carry[id]!.node.userData.carry)));
      expect(node.extras.carry, id).toMatchObject({ holds: ITEM, inside: true, thing: false, filled: false });
      expect(json.nodes[index(f.carry[id]!.bone)].children, `${id} on its bone`).toContain(index(CARRY_NAMES[id]));
    }
    const clip = (name: string) => json.animations.find((a: { name: string }) => a.name === name);
    for (const name of names) {
      expect(clip(name).extras.hands, name).toEqual(CLIP_INFO[name].hands);
      expect(clip(name).extras.marks, name).toEqual(CLIP_INFO[name].marks);
      expect(clip(name).extras.carry, name).toEqual(f.getClip(name).userData.carry);
    }
    expect(clip('PocketTake').extras).toMatchObject({ into: 'HoldItem', gesture: 'upper', carry: { hand: 'R', point: 'pocketR', holds: ITEM, given: true } });
    expect(clip('PocketPut').extras.from).toBe('HoldItem');
    // both ways of holding a thing loosely are on the grip point: closed round a handle, and a small thing in two fingers
    expect(Object.keys(json.nodes[index('RightGrip')].extras.pinch.fingers)).toEqual(fingerBones('R'));
    expect(json.nodes[index('RightGrip')].extras.pinch.at).toHaveLength(3);
    // loaded by three and played by a plain mixer, the hand is on the place at the take
    const loaded = await new GLTFLoader().parseAsync(noPictures(glb), '');
    const found = carryPoints(loaded.scene);
    expect(Object.keys(found).sort()).toEqual(Object.keys(f.carry).sort());
    expect(found.pocketR).toMatchObject({ holds: ITEM, inside: true, bone: 'Hips' });
    const mixer = new AnimationMixer(loaded.scene);
    for (const [name, id] of [['PocketTake', 'pocketR'], ['PackTake', 'packR']] as const) {
      mixer.stopAllAction();
      const taken = loaded.animations.find((a) => a.name === name)!;
      mixer.clipAction(taken).play();
      mixer.setTime(markAt(name, 'take'));
      loaded.scene.updateMatrixWorld(true);
      expect(world(loaded.scene.getObjectByName('RightGrip')!).distanceTo(world(found[id]!.node)) / f.rig.K, `${name} from the file`).toBeLessThan(0.008);
      expect(marksPassed(taken, markAt(name, 'take') - 0.02, markAt(name, 'take') + 0.02).map((m) => m.kind)).toEqual(['take']);
    }
    // the pinch on a loaded character: the same helper, the same fingers
    const grip = new HandGrip(loaded.scene, 'R', 'pinch');
    grip.apply();
    expect(grip.pinchAt.length()).toBeGreaterThan(0);
    // the game build has the places too
    const game = new Flexoid({ parts: { top: 'shirt', bottom: 'jeans' } }, { game: true, faceResolution: 64 });
    await game.ready;
    expect(Object.keys(game.carry).sort()).toEqual(['breastL', 'pocketL', 'pocketR', 'seatL', 'seatR']);
    const packed = read(await exportGLB(game, { animations: ['PocketTake'] }));
    expect(packed.nodes.find((n: { name: string }) => n.name === CARRY_NAMES.pocketR).extras.carry).toMatchObject({ holds: ITEM, inside: true });
    expect(packed.animations[0].extras.carry).toEqual({ hand: 'R', point: 'pocketR', holds: ITEM, given: true });
    for (const x of [f, game]) x.dispose();
  });
});
