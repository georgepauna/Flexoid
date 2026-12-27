import '../../src/node';
import { Vector3 } from 'three';
import { Flexoid, Locomotion, PRESETS } from '../../src';
const DEG = Math.PI / 180, SIDES = ['Left', 'Right'] as const;
const bodies: [string, any][] = [['usual', {}], ['small', { body: { height: 1.45 } }], ['tall heavy', { body: { height: 2, waist: 1.5, belly: 0.8 } }], ['old', { body: { stoop: 0.8 } }], ['Knight', (PRESETS as any).Knight]];
for (const [who, config] of bodies) {
  const f = new Flexoid(config, { faceResolution: 64 }), K = f.rig.K, p = new Vector3();
  const rows: [number, string][] = [];
  for (const speed of [1.3, 3, 4.5, 6]) for (let h = -165; h <= 180; h += 15) {
    const go = new Locomotion(f, { top: 'sprint', fit: true }), DT = 1 / 120;
    go.heading = h; f.object.position.set(0, 0, 0);
    const at = SIDES.map(() => ({ on: '', p: new Vector3() }));
    let worst = 0, dip = 0;
    for (let i = 0; i < 330; i++) {
      const v = go.update(DT, speed); f.update(DT);
      f.object.position.x += Math.sin(go.way * DEG) * v * DT; f.object.position.z += Math.cos(go.way * DEG) * v * DT;
      f.object.updateMatrixWorld(true);
      if (i < 150) continue;
      SIDES.forEach((side, k) => {
        const foot = at[k]; let on = '';
        for (const end of ['Toes', 'Foot'] as const) { f.bones[`${side}${end}`].getWorldPosition(p); const y = p.y - f.rig.joints[`${side}${end}`].y * K; dip = Math.min(dip, y); if (y < 0.004 * K && (on = end)) break; }
        if (on && on !== foot.on) foot.p.copy(p); foot.on = on;
        if (on) worst = Math.max(worst, Math.hypot(p.x - foot.p.x, p.z - foot.p.z));
      });
    }
    rows.push([worst * 100, `${speed}@${h}: ${(worst * 100).toFixed(1)} cm, sinks ${(-dip * 100).toFixed(1)}, goes ${go.speed.toFixed(1)}`]);
  }
  rows.sort((a, b) => b[0] - a[0]);
  console.log(who, '| over 3 cm:', rows.filter((r) => r[0] > 3).length, 'of', rows.length, '|', rows.slice(0, 4).map((r) => r[1]).join(' | '));
}
