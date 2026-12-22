import { describe, expect, it } from 'vitest';
import { Matrix4, Mesh, Object3D, Scene, Vector3 } from 'three';
import '../src/node';
import { BoneName, CLIP_INFO, ClipName, Flexoid, getProp, makeProp, propPart, propParts } from '../src';
import { CROSSBOW } from '../src/props/ranged';
import { SLUNG_OVER } from '../src/anim/company';
import { hipRoll, withinLimits } from '../src/anim/limits';
import { tossAt } from '../src/works';

const at = (o: Object3D) => o.getWorldPosition(new Vector3());
const way = (o: Object3D, i: number) => new Vector3().setFromMatrixColumn(o.matrixWorld, i).normalize();
/** A character in a clip with its things, put to a moment of it. */
function stage(name: ClipName, body: object = {}, mirror = false) {
  const f = new Flexoid({ body }, { game: { lod: 2 } }), scene = new Scene();
  scene.add(f.object);
  const act = f.play(name, { fade: 0, mirror }), props = f.propsFor(name, { mirror });
  return {
    f, props,
    to(t: number) {
      act.time = t;
      f.update(0);
      for (const p of props) f.propAt(p, t);
      scene.updateMatrixWorld(true);
      return this;
    },
  };
}
const BODIES = [{}, { height: 1.4 }, { height: 2 }];

describe('things that are worked by their parts', () => {
  it('has every part a clip works on the thing it works it on, and a hand for what is held', () => {
    for (const [name, info] of Object.entries(CLIP_INFO))
      for (const w of info.works ?? []) {
        const ids = w.prop ? [w.prop] : [];
        for (const id of ids) {
          expect(Object.keys(getProp(id)!.moves ?? {}), `${name} ${id}`).toContain(w.part);
          const things = [...(info.world ?? []).map((p) => p.prop), ...(['L', 'R'] as const).flatMap((h) => [info.hands?.[h]?.prop, ...(info.hands?.[h]?.also ?? [])])];
          expect(things, `${name} has no ${id}`).toContain(id);
          if (w.held?.length) expect(getProp(id)!.moves![w.part].hand, `${name} ${id} ${w.part}`).toBeTruthy();
        }
        for (const [t] of w.keys ?? []) expect(t).toBeLessThanOrEqual(info.duration + 1e-6);
      }
  });

  it('has the pole of the bellows under the hands all the way down and up', () => {
    for (const body of BODIES) {
      const s = stage('Pump', body), thing = s.props.find((p) => p.id === 'bellows')!.object;
      for (const t of [0, 0.2, 0.4, 0.62, 0.9, 1.2, 1.6]) {
        s.to(t);
        const pole = propParts(thing).pole, hands = at(s.f.grips.L).add(at(s.f.grips.R)).multiplyScalar(0.5);
        // the bar is 60 cm from the pivot, whichever way the pole has turned
        const pivot = at(pole), out = hands.clone().sub(pivot);
        expect(out.length(), `${JSON.stringify(body)} ${t}`).toBeCloseTo(0.6, 1);
        const box = new Vector3(0, 0, 0);
        let near = Infinity;
        pole.traverse((o) => {
          const p = (o as Mesh).geometry?.getAttribute('position');
          for (let i = 0; p && i < p.count; i++) near = Math.min(near, box.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).distanceTo(hands));
        });
        expect(near, `${JSON.stringify(body)} ${t}`).toBeLessThan(0.05);
      }
    }
  });

  it('draws the ramrod out of its pipes with the hand, runs it down the barrel, and puts it back', () => {
    for (const mirror of [false, true]) {
      const s = stage('Ramrod', {}, mirror), musket = s.props.find((p) => p.id === 'musket')!.object, rod = propParts(musket).ramrod, home = s.to(0) && rod.position.clone(), hand = s.f.grips[mirror ? 'L' : 'R'];
      const along = (o: Object3D) => new Vector3().setFromMatrixPosition(new Matrix4().copy(musket.matrixWorld).invert().multiply(o.matrixWorld));
      const reach = (t: number) => (s.to(t), at(hand).distanceTo(at(rod)));
      const held = reach(0.7);
      for (const t of [0.6, 0.9, 1.1, 1.4, 1.7, 1.9, 2.2, 2.6, 3.0, 3.3]) {
        expect(reach(t), `${t}`).toBeCloseTo(held, 2);
        // as straight as it was
        expect(way(rod, 2).dot(way(musket, 2)), `${t}`).toBeGreaterThan(0.995);
      }
      // over the muzzle, in the line of the barrel, then most of its length down it
      s.to(1.2);
      const high = along(rod);
      s.to(1.72);
      const low = along(rod);
      expect(Math.abs(high.x) + Math.abs(low.x)).toBeLessThan(0.02);
      expect(high.y).toBeGreaterThan(home.y + 0.025);
      expect(high.z - low.z).toBeGreaterThan(0.45);
      // no jump out of the pipes or into them
      for (const t of [0.45, 3.42]) {
        s.to(t - 0.004);
        const before = at(rod);
        s.to(t + 0.004);
        expect(at(rod).distanceTo(before), `${t}`).toBeLessThan(0.02);
      }
      s.to(3.8);
      expect(rod.position.distanceTo(home)).toBeLessThan(1e-6);
    }
  });

  it('spans the crossbow: its string under both hands to the nut, then the bolt from the belt into the groove', () => {
    for (const body of BODIES) {
      const s = stage('Span', body), bow = s.props.find((p) => p.id === 'crossbow')!.object, parts = propParts(bow);
      s.to(0.3);
      expect(parts.bolt.visible).toBe(false);
      const string = (t: number) => {
        s.to(t);
        const inv = new Matrix4().copy(bow.matrixWorld).invert();
        return (['L', 'R'] as const).map((h) => at(s.f.grips[h]).applyMatrix4(inv));
      };
      for (const t of [0.7, 1, 1.3]) for (const p of string(t)) expect(Math.abs(p.y - 0.079), `${JSON.stringify(body)} ${t}`).toBeLessThan(0.03);
      // (on the string all the way: down at the middle of the bow, then back with it to the nut)
      for (const [t, z] of [[0.68, CROSSBOW.slack], [1.4, CROSSBOW.nut]]) for (const p of string(t)) expect(Math.abs(p.z - z), `${JSON.stringify(body)} ${t}`).toBeLessThan(0.03);
      const [a, b] = [string(0.7)[0].z, string(1.38)[0].z];
      expect(a - b).toBeGreaterThan(0.3);
      s.to(2.2);
      expect(parts.bolt.visible).toBe(true);
      expect(at(parts.bolt).distanceTo(at(s.f.grips.R))).toBeLessThan(0.2);
      s.to(2.8);
      const lies = at(parts.bolt);
      s.to(3.2);
      expect(parts.bolt.visible && at(parts.bolt).distanceTo(lies)).toBeLessThan(1e-6);
    }
  });

  it('bends what bends without moving it: the leather of the bellows and the string of the bow', () => {
    for (const [id, part] of [['bellows', 'breath'], ['crossbow', 'slack']] as const) {
      const thing = makeProp(id);
      const bent = () => {
        const out: number[] = [];
        thing.traverse((o) => { const m = o as Mesh, i = m.morphTargetDictionary?.[part]; if (i !== undefined) out.push(m.morphTargetInfluences![i]); });
        return out;
      };
      expect(bent().length, id).toBeGreaterThan(0);
      propPart(thing, part, 0.4);
      for (const k of bent()) expect(k).toBeCloseTo(0.4, 5);
    }
  });

  it('takes one cell out of its socket and puts the other into it', () => {
    const s = stage('SwapCell'), cells = s.props.filter((p) => p.id === 'powercell'), port = s.props.find((p) => p.id === 'cellport')!.object, lamp = propParts(port).lamp;
    expect(cells.length).toBe(2);
    const [spent, fresh] = [cells.find((p) => p.hand === 'R')!, cells.find((p) => p.hand === 'L')!];
    s.to(0.2);
    const socket = at(spent.object);
    expect(lamp.visible).toBe(false);
    expect(at(fresh.object).distanceTo(socket)).toBeGreaterThan(0.3);
    s.to(1);
    expect(at(spent.object).distanceTo(socket)).toBeGreaterThan(0.2);
    s.to(2);
    expect(at(fresh.object).distanceTo(socket)).toBeLessThan(0.03);
    expect(lamp.visible).toBe(true);
  });

  it('takes the pushed cart along, its wheels turning', () => {
    const s = stage('Push'), cart = s.props.find((p) => p.id === 'minecart')!.object;
    s.to(0.1);
    const a = at(cart), wheel = propParts(cart).back.quaternion.clone();
    s.f.object.position.set(0, 0, 2);
    s.to(0.5);
    expect(at(cart).z - a.z).toBeCloseTo(2, 5);
    expect(wheel.angleTo(propParts(cart).back.quaternion)).toBeGreaterThan(0.3);
  });
});

describe('things that are let go of and had again', () => {
  const tossed = (Object.keys(CLIP_INFO) as ClipName[]).filter((n) => CLIP_INFO[n].tossed);

  it('leave the hand and come to a hand where it is, without a jump', () => {
    for (const name of tossed)
      for (const body of BODIES)
        for (const mirror of [false, true]) {
          const s = stage(name, body, mirror), T = CLIP_INFO[name].duration, balls = s.props.filter((p) => p.tossed);
          expect(balls.length).toBe(CLIP_INFO[name].tossed!.length);
          let was: Vector3[] | null = null;
          for (let t = 0; t < T + 1e-6; t += 1 / 120) {
            s.to(t % T);
            const now = balls.map((b) => at(b.object));
            // (nothing in either goes faster than 8 m/s)
            now.forEach((p, i) => was && expect(p.distanceTo(was[i]), `${name} ${i} at ${t.toFixed(2)}`).toBeLessThan(0.08));
            now.forEach((p) => expect(p.y).toBeGreaterThan(0.02));
            was = now;
          }
        }
  });

  it('are in one hand or in the air, never two in a hand', () => {
    for (const name of tossed) {
      const all = CLIP_INFO[name].tossed!, T = CLIP_INFO[name].duration;
      for (let t = 0; t < T; t += 0.01) {
        const hands = all.map((b) => tossAt(b, t, T, true)).filter((x): x is { hand: 'L' | 'R' } => 'hand' in x).map((x) => x.hand);
        expect(new Set(hands).size, `${name} at ${t.toFixed(2)}`).toBe(hands.length);
      }
    }
  });

  it('go up under their own weight, and down to the floor and back', () => {
    const s = stage('Juggle'), ball = s.props.filter((p) => p.tossed)[0];
    const y = (t: number) => new Vector3(...ball.tossed!.middle).applyMatrix4((s.to(t), ball.object.matrixWorld)).y;
    expect(y(0.27)).toBeGreaterThan(y(0.02) + 0.25);
    // the middle of a throw of 0.54 s: 9.8 m/s2 off a straight line
    expect(y(0.27) - (y(0.001) + y(0.539)) / 2).toBeCloseTo(0.125 * 9.8 * 0.54 * 0.54, 1);
    const d = stage('Dribble'), b = d.props.find((p) => p.tossed)!;
    let low = Infinity;
    for (let t = 0.14; t < 0.44; t += 0.005) { d.to(t); low = Math.min(low, new Vector3(...b.tossed!.middle).applyMatrix4(b.object.matrixWorld).y); }
    expect(low).toBeGreaterThan(0.1);
    expect(low).toBeLessThan(0.17);
  });
});

describe('bodies that fold up', () => {
  it('sits cross-legged on the floor: the knees out and low, each foot past the middle before the other shin', () => {
    for (const body of BODIES) {
      const s = stage('SitFloorCross', body).to(0), p = (n: BoneName) => at(s.f.getBone(n)), K = s.f.rig.K, who = JSON.stringify(body);
      expect(hipRoll(s.f.getBone('LeftUpperLeg').quaternion, false), who).toBeGreaterThan(65); // further than a straight hip goes
      expect(p('LeftLowerLeg').x, who).toBeGreaterThan(0.2 * K);
      expect(p('RightLowerLeg').x, who).toBeLessThan(-0.2 * K);
      expect(p('LeftFoot').x, who).toBeLessThan(0);
      expect(p('RightFoot').x, who).toBeGreaterThan(0);
      expect(p('LeftFoot').z - p('RightFoot').z, who).toBeGreaterThan(0.05 * K);
      expect(withinLimits(s.f), who).toEqual([]);
      expect(p('LeftLowerLeg').y, who).toBeLessThan(0.4 * K);
      expect(s.f.contacts('SitFloorCross')!.seat[1], who).toBeCloseTo(0, 3);
    }
  });

  it('carries somebody over the shoulder: the belly on it, the legs before the chest, the arm round them', () => {
    const carrier = stage('CarryBody'), slung = stage('CarriedBody');
    slung.f.object.position.set(0, 0, SLUNG_OVER);
    slung.f.object.rotation.y = Math.PI;
    for (const t of [0, 1, 2, 3]) {
      carrier.to(t), slung.to(t);
      const c = (n: BoneName) => at(carrier.f.getBone(n)), o = (n: BoneName) => at(slung.f.getBone(n)), shoulder = c('RightUpperArm');
      expect(o('Hips').y - shoulder.y).toBeGreaterThan(0.08);
      expect(o('Hips').y - shoulder.y).toBeLessThan(0.2);
      expect(Math.abs(o('Hips').x - shoulder.x)).toBeLessThan(0.08);
      expect(o('Head').y).toBeLessThan(o('Hips').y);
      expect(o('Head').z).toBeLessThan(c('Chest').z - 0.2);
      for (const side of ['Left', 'Right'] as const) expect(o(`${side}LowerLeg`).z).toBeGreaterThan(c('Chest').z + 0.08);
      // the hand is on the far side of the thighs from the chest
      expect(c('RightHand').z).toBeGreaterThan(o('LeftLowerLeg').z + 0.08);
      expect(c('RightHand').y).toBeGreaterThan(o('LeftLowerLeg').y);
      expect(c('Head').distanceTo(o('Chest'))).toBeGreaterThan(0.2);
    }
  });
});
