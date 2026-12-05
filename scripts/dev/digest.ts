// A fingerprint of what the presets, a set of random characters and every clip build, to show that a change
// leaves existing configs alone:  npx tsx scripts/dev/digest.ts > after.txt  on both sides, then diff.
import '../../src/node';
import { createHash } from 'node:crypto';
import { MeshStandardMaterial, SkinnedMesh } from 'three';
import { Flexoid, FlexoidConfig, PRESETS, randomConfig, THEMES } from '../../src';

function digest(config: FlexoidConfig, clips = false): string {
  const f = new Flexoid(config, { faceResolution: 64 });
  const h = createHash('sha1');
  const meshes: SkinnedMesh[] = [];
  f.object.traverse((o) => (o as SkinnedMesh).isSkinnedMesh && meshes.push(o as SkinnedMesh));
  for (const m of meshes.sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const mat = m.material as MeshStandardMaterial;
    h.update(`${m.name} ${mat.color.getHexString()} ${mat.roughness} ${mat.metalness} ${mat.opacity}`);
    for (const [name, attr] of Object.entries(m.geometry.attributes).sort()) h.update(name).update(new Uint8Array(attr.array.buffer, attr.array.byteOffset, attr.array.byteLength));
    const index = m.geometry.index!.array;
    h.update(new Uint8Array(index.buffer, index.byteOffset, index.byteLength));
  }
  for (const b of f.skeleton.bones) h.update(b.name + b.position.toArray().join(',') + b.quaternion.toArray().join(','));
  if (clips) {
    for (const name of Flexoid.animations) {
      const c = createHash('sha1');
      // the bones only: a grip point's own track (a tool turned in the hand) moves none of them
      for (const t of f.getClip(name).tracks) if (!t.name.includes('Grip')) c.update(t.name).update(new Uint8Array(t.times.buffer)).update(new Uint8Array(t.values.buffer));
      console.log(`clip ${name} ${c.digest('hex').slice(0, 12)}`);
    }
  }
  const s = f.stats();
  f.dispose();
  return `${h.digest('hex').slice(0, 12)} ${s.triangles} tris`;
}

for (const [name, preset] of Object.entries(PRESETS)) console.log(`preset ${name} ${digest(preset)}`);
for (let seed = 1; seed <= 6; seed++) {
  console.log(`random ${seed} ${digest(randomConfig(seed))} ${JSON.stringify(randomConfig(seed)).length}`);
  for (const theme of THEMES) console.log(`random ${seed} ${theme} ${digest(randomConfig(seed, { theme }))}`);
}
console.log(`default ${digest({}, true)}`);
