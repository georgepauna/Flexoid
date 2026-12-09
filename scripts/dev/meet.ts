import '../../src/node';
import { Vector3 } from 'three';
import { Rooms, meeting } from '../../src/world/room';
import type { Room } from '../../src/world/contact';

// What two flexoids make of each other as one walks at the other with its path more and more to one side.
//   npx tsx scripts/dev/meet.ts [speed=1.4] [other's speed=0] [mass=70] [other's mass=70]
const [speed = 1.4, theirs = 0, mass = 70, mass2 = 70] = process.argv.slice(2).map(Number);
const room = (x: number, z: number, vz: number, m: number): Room => ({ at: new Vector3(x, 0, z), radius: 0.28, height: 1.75, going: new Vector3(0, 0, vz), mass: m });
const f = (n: number, w = 6) => n.toFixed(2).padStart(w);

console.log(`a walks +z at ${speed} m/s (${mass} kg) at b, who ${theirs ? `comes at ${theirs} m/s` : 'stands'} (${mass2} kg); offset is b's x`);
console.log('offset  seen   overlap  told    a aside  b aside  a slowest  a turn  a lean  b turn  a pivot  nearest  time');
for (let off = 0; off <= 0.66; off += 0.06) {
  const a = room(0, -2, speed, mass), b = room(off, 0, -theirs, mass2);
  const seen = meeting(a, b, 3);
  const rooms = new Rooms(), ma = rooms.add(a), mb = rooms.add(b);
  mb.planted = !theirs;
  mb.yaw = Math.PI;
  let told = '-', slowest = 1, turn = 0, lean = 0, bturn = 0, yaw = 0, nearest = 9, time = 0;
  const shove = [new Vector3(), new Vector3()], dt = 1 / 60;
  for (let t = 0; t < 4 && a.at.z < 1.5; t += dt) {
    a.going.set(Math.sin(yaw) * speed, 0, Math.cos(yaw) * speed);
    ma.yaw = yaw;
    // each goes as it means to, as far as the last frame let it; then they are kept out of each other
    [ma, mb].forEach((m, i) => m.room.at.addScaledVector(m.room.going, m.slow * dt).addScaledVector(shove[i].multiplyScalar(Math.exp(-dt / 0.15)), dt));
    rooms.update(dt);
    [ma, mb].forEach((m, i) => (m.room.at.add(m.push), shove[i].add(m.shove)));
    yaw += ma.pivot;
    for (const e of ma.events) told = e.kind;
    slowest = Math.min(slowest, ma.slow);
    if (Math.abs(ma.turn) > Math.abs(turn)) turn = ma.turn;
    if (Math.abs(ma.lean) > Math.abs(lean)) lean = ma.lean;
    if (Math.abs(mb.turn) > Math.abs(bturn)) bturn = mb.turn;
    nearest = Math.min(nearest, Math.hypot(a.at.x - b.at.x, a.at.z - b.at.z));
    time = t;
  }
  console.log(`${f(off)}  ${seen.kind.padEnd(6)} ${f(seen.overlap)}   ${told.padEnd(6)} ${f(a.at.x, 8)} ${f(b.at.x - off, 8)} ${f(slowest, 9)} ${f(turn, 8)} ${f(lean, 7)} ${f(bturn, 7)} ${f((yaw * 180) / Math.PI, 8)} ${f(nearest, 8)} ${a.at.z >= 1.5 ? f(time) : '  held'}`);
}
