// src/game/lend.ts without the materials three.js draws shadows with.
import type { BufferGeometry, Material, Mesh, SkinnedMesh } from 'three';
import { copyOf, type GameBuild, type GameData, gameMeshes } from '../../src/game/data';

const lent = new Map<GameData, GameBuild>();
const users = new Map<BufferGeometry, number>();
export function meshesOf(data: GameData, share: boolean): GameBuild {
  if (!share) return gameMeshes(data);
  let b = lent.get(data);
  if (!b) lent.set(data, (b = gameMeshes(data)));
  for (const g of [b.opaque, b.glass, b.face, ...b.things]) if (g) users.set(g.geometry, (users.get(g.geometry) ?? 0) + 1);
  return b;
}
export function handBack(g: BufferGeometry): boolean {
  const n = users.get(g);
  if (n === undefined) return true;
  if (n > 1) { users.set(g, n - 1); return false; }
  users.delete(g);
  // (what nobody shows any more is let go of: there is no garbage collector here to see that by itself)
  for (const [data, b] of lent) if ([b.opaque, b.glass, b.face, ...b.things].some((m) => m && m.geometry === g)) { lent.delete(data); break; }
  return true;
}
export function shadowSort(_mesh: SkinnedMesh): void {}
export const firstOf = (mesh: Mesh): Material => copyOf.get(mesh.material as Material) ?? (mesh.material as Material);
