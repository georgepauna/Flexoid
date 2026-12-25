import { describe, expect, it } from 'vitest';
import { Group, Mesh, Scene, Vector3 } from 'three';
import '../src/node';
import { CLIP_INFO, ClipName, Cord, cordOf, cordsOf, Flexoid, listProps, makeProp, packProps, propPackData, PropPack, unpackProps } from '../src';

const run = (c: Cord) => c.points.reduce((sum, p, i) => sum + (i ? p.distanceTo(c.points[i - 1]) : 0), 0);
const end = (c: Cord) => c.points[c.points.length - 1];
/** A clip played through at 60 frames a second with its things in hand; `each` is told of every frame. */
function played(f: Flexoid, name: ClipName, each: (t: number) => void = () => {}, till = CLIP_INFO[name].duration) {
  f.play(name, { fade: 0 });
  const props = f.propsFor(name);
  for (const p of props) f.propAt(p, 0);
  f.update(0);
  for (let t = 0; t < till - 1e-6; t += 1 / 60) {
    f.update(1 / 60);
    for (const p of props) f.propAt(p, Math.min(t + 1 / 60, till));
    each(t + 1 / 60);
  }
  return props;
}
const bare = () => new Flexoid({ body: { height: 1.75 } }, { game: { lod: 2 } });

describe('a rope that moves', () => {
  it('hangs from where it is made fast, as long as it is, and lies on the ground', () => {
    const whip = makeProp('whip'), cord = cordOf(whip)!, scene = new Scene();
    scene.add(whip);
    whip.position.set(0, 1, 0);
    for (let i = 0; i < 30; i++) cord.update(1 / 60);
    expect(run(cord)).toBeCloseTo(cord.def.length, 1);
    expect(Math.min(...cord.points.map((p) => p.y))).toBeGreaterThan(-1e-3);
    expect(end(cord).y).toBeLessThan(0.1);
    expect(cord.points[0].distanceTo(new Vector3(...cord.def.at).add(whip.position))).toBeLessThan(1e-6);
    // moved in one go it is not dragged through the room: it hangs where it now is
    whip.position.set(5, 3, 0);
    cord.update(1 / 60);
    expect(end(cord).distanceTo(new Vector3(5, end(cord).y, 0))).toBeLessThan(0.5);
    expect(end(cord).y).toBeCloseTo(3 + cord.def.at[1] - cord.def.length, 0);
    // and its mesh is where its points are
    const mesh = whip.children.find((c) => c.name === 'whip_thong_fall') as Mesh, at = mesh.geometry.getAttribute('position'), v = new Vector3();
    let low = Infinity;
    for (let i = 0; i < at.count; i++) low = Math.min(low, v.fromBufferAttribute(at, i).applyMatrix4(whip.matrixWorld).y);
    expect(Math.abs(low - Math.min(...cord.points.map((p) => p.y)))).toBeLessThan(0.02);
  });

  it('lies the same whatever nobody does to it, and every cord of the library says how', () => {
    const roped = listProps().filter((p) => p.cords);
    expect(roped.length).toBeGreaterThan(7);
    for (const def of roped) {
      const g = makeProp(def.id), again = makeProp(def.id);
      expect(cordsOf(g).map((c) => c.name)).toEqual(Object.keys(def.cords!));
      for (const [i, o] of g.children.entries()) {
        const p = (o as Mesh).geometry?.getAttribute('position');
        if (!p) continue;
        expect([...p.array].every(Number.isFinite), `${def.id} ${o.name}`).toBe(true);
        expect([...p.array]).toEqual([...((again.children[i] as Mesh).geometry.getAttribute('position').array)]);
      }
    }
    expect(cordsOf(makeProp('broom'))).toEqual([]);
  });

  it('left alone hangs still, all of its length down', () => {
    for (const def of listProps().filter((p) => p.cords)) {
      const g = makeProp(def.id), scene = new Scene();
      scene.add(g);
      g.position.y = 3;
      for (const cord of cordsOf(g)) {
        cord.update(0);
        const was = cord.points.map((p) => p.clone());
        let quick = 0;
        for (let i = 0; i < 90; i++) {
          cord.update(1 / 60);
          quick = Math.max(quick, ...cord.points.map((p, j) => p.distanceTo(was[j]) * 60));
          was.forEach((p, j) => p.copy(cord.points[j]));
        }
        // (a light end sways a little; it does not make a flick by itself)
        expect(quick, `${def.id} ${cord.name}`).toBeLessThan(0.7);
        expect(run(cord), `${def.id} ${cord.name}`).toBeLessThan((cord.length + (cord.def.tip ?? 0)) * 1.04);
      }
    }
  });

  it('is as true to a small body and to a big one, and to a figure out of a game build', () => {
    for (const f of [new Flexoid({ body: { height: 1.25, headSize: 1.2 } }, { game: { lod: 2 } }), new Flexoid({ body: { height: 2.05, shoulders: 1.1 } }, { game: { lod: 2 } })]) {
      const place = CLIP_INFO.ThrowHook.world![0];
      const [p] = played(f, 'ThrowHook'), cord = cordOf(p.object)!;
      expect(cord.tied).toBe(true);
      expect(cord.points.every((q) => Number.isFinite(q.x + q.y + q.z))).toBe(true);
      expect(end(cord).distanceTo(new Vector3(...place.at))).toBeLessThan(0.8);
    }
  });

  it('goes on down a whip to its end, which outruns the hand', () => {
    const f = bare(), hand = new Vector3(), was = new Vector3(), tip = new Vector3();
    let quick = 0, crack = 0, at = 0, cord: Cord | null = null;
    played(f, 'Crack', (t) => {
      cord ??= cordOf(f.holding('R')!);
      f.grips.R.getWorldPosition(hand);
      if (t > 0.1) {
        quick = Math.max(quick, hand.distanceTo(was) * 60);
        const v = end(cord!).distanceTo(tip) * 60;
        if (v > crack) (crack = v), (at = t);
      }
      was.copy(hand), tip.copy(end(cord!));
    });
    expect(crack).toBeGreaterThan(3 * quick);
    expect(Math.abs(at - CLIP_INFO.Crack.marks!.find((m) => m.kind === 'strike')!.t)).toBeLessThan(0.3);
  });

  it('is fast where a clip has its end, on either side, and to what the game ties it to', () => {
    for (const mirror of [false, true]) {
      const f = bare();
      f.object.position.set(2, 0, 1);
      f.play('Lead', { fade: 0, mirror });
      const [p] = f.propsFor('Lead', { mirror });
      f.propAt(p, 0);
      for (let i = 0; i < 20; i++) f.update(1 / 60);
      const cord = cordOf(p.object, 'rope')!, ring = CLIP_INFO.Lead.world![0].at, tied = cord.points[cord.points.length - 2];
      expect(tied.distanceTo(new Vector3(2 + (mirror ? -1 : 1) * ring[0], ring[1], 1 + ring[2]))).toBeLessThan(1e-6);
      const horse = new Group();
      horse.position.set(2, 1.2, -0.4);
      cord.tie(horse, [0, 0.1, 0]);
      for (let i = 0; i < 20; i++) (f.propAt(p, i / 60), f.update(1 / 60));
      expect(cord.points[cord.points.length - 2].distanceTo(new Vector3(2, 1.3, -0.4))).toBeLessThan(1e-6);
    }
  });

  it('runs out behind what is thrown, which comes to its place and holds there, and is back on its coil after', () => {
    for (const name of ['ThrowHook', 'Lasso'] as const) {
      const f = bare(), place = CLIP_INFO[name].world![0], mark = new Vector3(...place.at), lands = place.from! + place.time!;
      let out = 0;
      const [p] = played(f, name, (t) => {
        const c = cordOf(p0())!;
        if (t < place.from! - 0.05) expect(c.flying, `${name} ${t}`).toBe(false);
        out = Math.max(out, c.length);
      });
      function p0() { return f.holding('L')!; }
      const cord = cordOf(p.object)!, n = cord.points.length;
      expect(lands).toBeLessThan(CLIP_INFO[name].duration);
      expect(cord.tied).toBe(true);
      expect(cord.points[n - 1].clone().add(cord.points[n - 2]).multiplyScalar(0.5).distanceTo(mark), name).toBeLessThan(0.15);
      expect(out).toBeGreaterThan(cord.def.length + 1);
      f.propAt(p, 0);
      f.update(1 / 60);
      expect(cord.tied || cord.flying).toBe(false);
      expect(cord.length).toBeLessThanOrEqual(cord.def.length);
    }
  });

  it('stands out from the hand that whirls it, and opens; let go, a sling has no stone', () => {
    const f = bare(), grip = new Vector3();
    let level = 0, n = 0;
    const [p] = played(f, 'Sling', (t) => {
      if (t < 1.2 || t > 1.9) return;
      f.grips.R.getWorldPosition(grip);
      const e = end(cordOf(f.holding('R')!)!);
      level += Math.abs(e.y - grip.y) / e.distanceTo(grip), n++;
    });
    expect(level / n).toBeLessThan(0.45);
    expect(cordOf(p.object)!.open).toBeGreaterThan(0.95);
    const g = bare();
    let open = 0;
    played(g, 'Lasso', (t) => t < 2.5 && (open = Math.max(open, cordOf(g.holding('L')!)!.open)));
    expect(open).toBeGreaterThan(0.9);
  });

  it('comes out of a pack as one mesh of its own on the pack\'s material, each moving by itself', () => {
    const pack = new PropPack(unpackProps(packProps(propPackData(['whip', { id: 'castnet', key: 'net', whole: true }, 'bola'], { lod: 1 }))));
    const a = pack.make('whip')!, b = pack.make('whip', { mirror: true })!, scene = new Scene();
    scene.add(a, b);
    a.position.y = b.position.y = 1.2;
    b.position.x = 3;
    const [ma, mb] = [a, b].map((g) => g.children.find((c) => c.name === 'whip_thong') as Mesh);
    expect(ma.material).toBe(pack.material);
    expect(ma.geometry).not.toBe(mb.geometry);
    for (let i = 0; i < 20; i++) cordOf(a)!.update(1 / 60), cordOf(b)!.update(1 / 60);
    // (its rings are all still there to bend at, thinned as it is)
    const rings = new Set([...Array(ma.geometry.getAttribute('position').count).keys()].map((i) => ma.geometry.getAttribute('position').getZ(i).toFixed(3)));
    expect(rings.size).toBeGreaterThan(20);
    expect(end(cordOf(b)!).x).toBeGreaterThan(2);
    let gone = 0;
    ma.geometry.addEventListener('dispose', () => gone++);
    a.removeFromParent();
    expect(gone).toBe(1);
    const net = pack.make('net')!;
    expect(net.children.map((c) => [c.name, c.visible])).toEqual([['net', true], ['net_net', true], ['net_spread', false]]);
    // (and one that is nothing but its cords)
    const bola = pack.make('bola')!;
    expect(bola.children.map((c) => c.name)).toEqual(['bola_strings']);
    expect(cordOf(bola)).toBeTruthy();
    pack.dispose();
  });
});
