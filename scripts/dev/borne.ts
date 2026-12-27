// How deep two bodies are in each other while the one carries the other: npx tsx scripts/dev/borne.ts [way ...]
import '../../src/node';
import { Vector3 } from 'three';
import { Borne, BORNE_WAYS, bodySpot, type BorneWay, type BodySpot, Flexoid } from '../../src';

const TUBES: [BodySpot['on'], number, number][] = [['torso', 0.02, 0.95], ['head', 0.15, 0.95], ['armL', 0.05, 0.95], ['armR', 0.05, 0.95], ['legL', 0.05, 0.93], ['legR', 0.05, 0.93]];
type Point = { on: string; t: number; round: number; at: Vector3; n: Vector3 };
/** The bare skin of a figure as it is this moment, as points with the way out of it. */
export function skinOf(f: Flexoid, only?: string[]): Point[] {
  const out: Point[] = [];
  for (const [on, a, b] of TUBES) if (!only || only.includes(on)) for (let i = 0; i <= 14; i++) for (let round = 0; round < 360; round += 30) {
    const at = new Vector3(), n = new Vector3(), t = a + ((b - a) * i) / 14;
    bodySpot(f, { on, t, round }, at, n), out.push({ on, t, round, at, n });
  }
  return out;
}
/** The deepest that points of `mine` are under the skin of `theirs`, metres, and where. */
export function deepest(mine: Point[], theirs: Point[]): { deep: number; mine?: Point; theirs?: Point } {
  let worst: { deep: number; mine?: Point; theirs?: Point } = { deep: 0 };
  for (const m of mine) {
    let near: Point | undefined, far = 0.15 ** 2;
    for (const o of theirs) { const d = o.at.distanceToSquared(m.at); if (d < far) (far = d), (near = o); }
    if (!near) continue;
    const deep = -near.n.dot(m.at.clone().sub(near.at));
    if (deep > worst.deep) worst = { deep, mine: m, theirs: near };
  }
  return worst;
}
const say = (p?: Point) => (p ? `${p.on} ${p.t.toFixed(2)} ${p.round}` : '');
if (process.argv[1].replace(/\\/g, '/').endsWith('dev/borne.ts')) {
  const ways = (process.argv.length > 2 ? process.argv.slice(2) : Object.keys(BORNE_WAYS)) as BorneWay[];
  const make = (height: number, more = {}) => new Flexoid({ body: { height, ...more } }, { game: { lod: 3 } });
  for (const way of ways) for (const [a, b] of way === 'lap' || way === 'arm' ? [[1.75, 1.0], [1.65, 0.9], [1.85, 1.2]] : [[1.75, 1.7], [1.65, 1.8], [1.85, 1.3]]) {
    const by = make(a), who = make(b), borne = new Borne(who), { clip, by: does } = BORNE_WAYS[way];
    if (way === 'lap') by.play(does, { fade: 0 }); else by.play('Idle', { fade: 0 }), by.gesture(does, { fade: 0 });
    who.play(clip, { fade: 0 }), borne.on(by, way);
    let worst = { deep: 0 } as ReturnType<typeof deepest>, when = 0, last: Vector3 | null = null, fast = 0, short = [0, 0, 0, 0];
    for (let i = 0; i <= 40; i++) {
      by.update(i ? 0.25 : 0), who.update(i ? 0.25 : 0), borne.update();
      by.object.updateWorldMatrix(true, true), who.object.updateWorldMatrix(true, true);
      // (their hands lie on each other, and the arms that hold are round what they hold)
      const d = deepest(skinOf(who, ['torso', 'head', 'legL', 'legR']), skinOf(by, ['torso', 'head', 'legL', 'legR']));
      if (d.deep > worst.deep) (worst = d), (when = i * 0.25);
      if (last) fast = Math.max(fast, last.distanceTo(borne.at)); last = borne.at.clone();
      short = short.map((s, k) => Math.max(s, borne.short[k]));
    }
    console.log(way, a, b, 'deepest', (worst.deep * 100).toFixed(1), 'cm at', when, say(worst.mine), 'in', say(worst.theirs), '| goes', (fast * 100).toFixed(1), 'cm in 0.25 s | hands short', short.map((s) => (s * 100).toFixed(1)).join(' '));
  }
}
