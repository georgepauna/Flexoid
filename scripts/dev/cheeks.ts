// The seat of a bare body from the side, by the Seat slider:  npx tsx scripts/dev/cheeks.ts [seat,seat,...] [body as JSON]
// Prints, in reference centimetres: where the cheeks are fullest (over the hip joints, behind the trunk's axis, out from
// the middle), and how far they stand out behind the line from the small of the back to the back of the thigh.
import '../../src/node';
import { Flexoid } from '../../src';

const seats = (process.argv[2] ?? '1,1.3,1.6').split(',').map(Number);
const body = process.argv[3] ? JSON.parse(process.argv[3]) : {};
for (const seat of seats) {
  const f = new Flexoid({ body: { ...body, seat } }, { faceResolution: 64 });
  const { K, dims } = f.rig, pos = f.getMeshes('body').find((m) => m.name === 'body_skin')!.geometry.getAttribute('position');
  // the outline from the side: the hindmost point of the skin within 6 mm of each height
  const pts: number[][] = [];
  for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getX(i)) < 0.2 * K) pts.push([Math.abs(pos.getX(i)) / K, pos.getY(i) / K - dims.hipY, pos.getZ(i) / K]);
  const back = (y: number) => pts.reduce((b, p) => (Math.abs(p[1] - y) < 0.006 && p[2] < b[2] ? p : b), [0, y, 0]);
  let peak = back(0), small = back(0.08);
  for (let y = -0.1; y <= 0.08; y += 0.0025) if (back(y)[2] < peak[2]) peak = back(y);
  for (let y = 0.08; y <= 0.24; y += 0.0025) if (back(y)[2] > small[2]) small = back(y);
  const thigh = back(-0.16);
  const line = thigh[2] + ((small[2] - thigh[2]) * (peak[1] - thigh[1])) / (small[1] - thigh[1]);
  const cm = (v: number) => (100 * v).toFixed(1).padStart(5);
  console.log(`seat ${seat.toFixed(2)}: fullest ${cm(peak[1])} over the hip joints, ${cm(-peak[2])} behind, ${cm(peak[0])} out; small of the back ${cm(-small[2])}, thigh ${cm(-thigh[2])}; stands out ${cm(line - peak[2])}`);
}
