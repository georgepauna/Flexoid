import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { Balancer, Contact } from '../src';

const blow = (bone: Contact['bone'], speed: number, mass = Infinity, dir = new Vector3(0, 0, -1)): Contact => ({ bone, at: new Vector3(), blow: { dir, speed, mass } });

describe('keeping its feet', () => {
  it('takes a little standing, steps for more, and goes down for more than steps can catch', () => {
    const kinds = [0.4, 1.2, 2, 4].map((speed) => new Balancer({ height: 1.75 }).hit(blow('Chest', speed))!.kind);
    expect(kinds).toEqual(['lean', 'step', 'step', 'fall']);
    // the flinch is the one for the place, and a harder one is a stagger
    expect(new Balancer({ height: 1.75 }).hit(blow('Head', 1.1))).toMatchObject({ kind: 'step', clip: 'HitHead' });
    expect(new Balancer({ height: 1.75 }).hit(blow('Hips', 1.4))).toMatchObject({ kind: 'step', clip: 'HitGut' });
    expect(new Balancer({ height: 1.75 }).hit(blow('Chest', 2))).toMatchObject({ kind: 'step', clip: 'Stagger' });
  });

  it('is swept off its feet by less, knocked out by the head, and a hand gives', () => {
    expect(new Balancer({ height: 1.75 }).hit(blow('LeftLowerLeg', 1.6))!.kind).toBe('fall');
    expect(new Balancer({ height: 1.75 }).hit(blow('LeftHand', 3))!.kind).toBe('step');
    const head = new Balancer({ height: 1.75 }).hit(blow('Head', 5))!, chest = new Balancer({ height: 1.75 }).hit(blow('Chest', 5))!;
    expect(head.kind).toBe('fall');
    if (head.kind === 'fall' && chest.kind === 'fall') {
      expect(head.out).toBeGreaterThan(chest.out);
      // thrown the way the blow went, and up a little
      expect(chest.velocity.z).toBeLessThan(-2);
      expect(chest.velocity.y).toBeGreaterThan(0.5);
    }
  });

  it('gives less to a small body, and takes less from a light thing', () => {
    expect(new Balancer({ height: 1.75 }).hit(blow('Chest', 2.1))!.kind).toBe('step');
    expect(new Balancer({ height: 1.2 }).hit(blow('Chest', 2.1))!.kind).toBe('fall');
    // a ball of 5 kg at a speed that a wall would knock it down with
    expect(new Balancer({ height: 1.75 }).hit(blow('Chest', 4, 5))!.kind).toBe('lean');
    expect(new Balancer({ height: 1.75 }).hit(blow('Chest', 4, 70))!.kind).toBe('fall');
  });

  it('leans with a small blow and comes back, is carried by a larger one and stops', () => {
    const b = new Balancer({ height: 1.75 });
    b.hit(blow('Chest', 0.5));
    let most = 0, moved = 0;
    for (let i = 0; i < 120; i++) {
      moved += b.update(1 / 60).carry.length() / 60;
      most = Math.max(most, b.tilt(0).back);
    }
    // hit from the front (the blow goes to -Z), a body facing +Z goes back with it
    expect(most).toBeGreaterThan(2);
    expect(most).toBeLessThanOrEqual(16);
    expect(moved).toBe(0);
    expect(Math.abs(b.tilt(0).back)).toBeLessThan(0.3);
    expect(b.state).toBe('steady');
    b.hit(blow('Chest', 1.8));
    expect(b.state).toBe('stepping');
    const at = new Vector3();
    for (let i = 0; i < 180; i++) at.addScaledVector(b.update(1 / 60).carry, 1 / 60);
    expect(b.state).toBe('steady');
    expect(at.z).toBeLessThan(-0.3);
    expect(at.z).toBeGreaterThan(-0.9);
  });

  it('leans against a wind and is walked off by a gale', () => {
    const calm = new Balancer({ height: 1.75 }), gale = new Balancer({ height: 1.75 });
    let stepped = false;
    for (let i = 0; i < 180; i++) {
      calm.shove(new Vector3(2, 0, 0), 1 / 60);
      gale.shove(new Vector3(14, 0, 0), 1 / 60);
      calm.update(1 / 60);
      stepped ||= gale.update(1 / 60).stepped;
    }
    expect(calm.state).toBe('steady');
    expect(Math.abs(calm.tilt(0).aside)).toBeGreaterThan(1);
    expect(stepped).toBe(true);
  });

  it('lands a drop by its height and the speed it comes in with', () => {
    const land = (drop: number, speed: number) => new Balancer({ height: 1.75 }).land(drop, speed);
    expect([land(0.4, 0), land(1, 0), land(1, 3.5), land(2.4, 0), land(2.4, 3.5), land(4, 3.5)]).toEqual(['none', 'knees', 'roll', 'down', 'roll', 'down']);
    const b = new Balancer({ height: 1.75 });
    b.land(4, 0);
    b.down();
    expect(b.canRise).toBe(false);
    for (let i = 0; i < 300; i++) b.update(1 / 60);
    expect(b.canRise).toBe(true);
    b.rise();
    b.up();
    expect(b.state).toBe('steady');
  });

  it('steps the way it is thrown: back, forward, or to either side', () => {
    // facing +Z: struck from in front, from behind, on its right side, on its left
    const step = (x: number, z: number) => new Balancer({ height: 1.75 }).hit(blow('Chest', 1.8, Infinity, new Vector3(x, 0, z)), 0.5, 0);
    expect(step(0, -1)).toMatchObject({ kind: 'step', clip: 'Stagger' });
    expect(step(0, 1)).toMatchObject({ kind: 'step', clip: 'Stumble' });
    expect(step(1, 0)).toMatchObject({ kind: 'step', clip: 'StaggerSide', mirror: false });
    expect(step(-1, 0)).toMatchObject({ kind: 'step', clip: 'StaggerSide', mirror: true });
  });
});
