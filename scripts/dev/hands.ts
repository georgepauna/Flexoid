// Where one arm goes into the other: for each clip, the deepest that a forearm, a palm or the fingers of one side are
// inside those of the other (cm on a 1.75 m figure), with the two pieces and the moment. A touch is 0; a hand laid on
// an arm is meant to be near it. Over about a centimetre and a half it shows.
//   npx tsx scripts/dev/hands.ts              every clip that goes deeper than 1 cm, deepest first
//   npx tsx scripts/dev/hands.ts Idle Guard   these, whatever they do
import '../../src/node';
import { Vector3 } from 'three';
import { BoneName, CLIP_INFO, ClipName, Flexoid } from '../../src';

type Piece = [name: string, from: string, to: string, r: number];
const PIECES: Piece[] = [['upper arm', 'UpperArm', 'LowerArm', 0.042], ['forearm', 'LowerArm', 'Hand', 0.034], ['palm', 'Hand', 'MiddleProximal', 0.016], ['fingers', 'MiddleProximal', 'MiddleDistal', 0.012], ['thumb', 'ThumbProximal', 'ThumbDistal', 0.012]];
// forearm against forearm and upper arm is how arms fold; what shows is a hand through something
const COUNTS = (a: string, b: string) => !(a === 'upper arm' && b === 'upper arm');
const _d1 = new Vector3(), _d2 = new Vector3(), _r = new Vector3();
/** The least distance between two segments. */
function apart(p1: Vector3, q1: Vector3, p2: Vector3, q2: Vector3): number {
  _d1.subVectors(q1, p1), _d2.subVectors(q2, p2), _r.subVectors(p1, p2);
  const a = _d1.lengthSq(), e = _d2.lengthSq(), f = _d2.dot(_r), c = _d1.dot(_r), b = _d1.dot(_d2), den = a * e - b * b;
  let s = den > 1e-9 ? Math.min(Math.max((b * f - c * e) / den, 0), 1) : 0;
  let t = e > 1e-9 ? (b * s + f) / e : 0;
  if (t < 0) (t = 0), (s = Math.min(Math.max(-c / a, 0), 1));
  else if (t > 1) (t = 1), (s = Math.min(Math.max((b - c) / a, 0), 1));
  return _d1.multiplyScalar(s).add(p1).distanceTo(_d2.multiplyScalar(t).add(p2));
}

const only = process.argv.slice(2) as ClipName[];
const f = new Flexoid({ style: { motion: Number(process.env.STYLE ?? 0.7) } }, { faceResolution: 64 }); // STYLE=0: as the clips move in that style (`style.ts`)
if (process.env.WORK) for (const name of only) f.workAt(name, JSON.parse(process.env.WORK)); // WORK='{"height":0.4}': the clips named done at that (`Flexoid.workAt`)
const K = f.rig.K, at = (b: string) => f.bones[b as BoneName].getWorldPosition(new Vector3());
const rows: { name: string; deep: number; what: string; t: number; share: number }[] = [];
for (const name of only.length ? only : Flexoid.animations) {
  if (name === 'TPose') continue;
  const action = f.play(name, { fade: 0 }), d = CLIP_INFO[name].duration, n = Math.max(2, Math.round(d * 15));
  let deep = 0, what = '', when = 0, inside = 0;
  for (let i = 0; i <= n; i++) {
    action.time = Math.min((i / n) * d, d - 1e-4);
    f.update(0);
    f.object.updateMatrixWorld(true);
    const ends = (side: string) => PIECES.map(([, from, to]) => [at(side + from), at(side + to)] as const);
    const L = ends('Left'), R = ends('Right');
    let here = 0;
    PIECES.forEach(([a, , , ra], i) => PIECES.forEach(([b, , , rb], j) => {
      if (!COUNTS(a, b)) return;
      const into = (ra + rb) * K - apart(L[i][0], L[i][1], R[j][0], R[j][1]);
      if (into > here) here = into;
      if (into > deep) (deep = into), (what = `left ${a} in right ${b}`), (when = action.time);
    }));
    if (here > 0.01 * K) inside++;
  }
  rows.push({ name, deep: (deep / K) * 100, what, t: when, share: inside / (n + 1) });
}
rows.sort((a, b) => b.deep - a.deep);
for (const r of rows) if (only.length || r.deep > 1) console.log(`${r.name.padEnd(18)} ${r.deep.toFixed(1).padStart(5)} cm  at ${r.t.toFixed(2).padStart(5)}  ${(r.share * 100).toFixed(0).padStart(3)}% of the clip  ${r.what}`);
