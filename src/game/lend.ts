import { BasicDepthPacking, BufferGeometry, Material, Mesh, MeshDepthMaterial, MeshDistanceMaterial, REVISION, RGBADepthPacking, SkinnedMesh } from 'three';
import { GameBuild, GameData, gameMeshes } from './bake';

/** The meshes of builds that several characters show together, by the data they are of. */
const lent = new WeakMap<GameData, GameBuild>();
/** How many characters show a geometry that is lent. */
const users = new WeakMap<BufferGeometry, number>();

/** The meshes of a build for one character: its own, or with `share` those every character made of the same data has. */
export function meshesOf(data: GameData, share: boolean): GameBuild {
  if (!share) return gameMeshes(data);
  let b = lent.get(data);
  if (!b) lent.set(data, (b = gameMeshes(data)));
  for (const g of [b.opaque, b.glass, b.face, ...b.things]) if (g) users.set(g.geometry, (users.get(g.geometry) ?? 0) + 1);
  return b;
}

/** One character is done with a geometry. True if it was the last (or the geometry was its own): then it is to be disposed of. */
export function handBack(g: BufferGeometry): boolean {
  const n = users.get(g);
  if (n === undefined) return true;
  if (n > 1) return void users.set(g, n - 1), false;
  users.delete(g);
  return true;
}

/** What draws shadows, one for each sort of mesh (skinned, by how many shapes it has). */
const depths = new Map<number, [MeshDepthMaterial, MeshDistanceMaterial]>();
/**
 * Give a skinned mesh the shadow materials of its sort. three.js draws every shadow with one material, and a material
 * remembers whether what it drew last was skinned and had shapes: where the next differs, its program is looked up
 * again, all its parameters and a key as long as a page, at every mesh of every frame. With one for each sort nothing
 * ever differs. (What is cut out by its texture is left to three.js, which makes a material for that.)
 */
export function shadowSort(mesh: SkinnedMesh): void {
  const m = mesh.material as Material, shapes = mesh.geometry.morphAttributes.position?.length ?? 0;
  if (m.alphaTest > 0) return;
  let pair = depths.get(shapes);
  // (until r182 a shadow map was a picture with the depth packed into its colours)
  if (!pair) depths.set(shapes, (pair = [new MeshDepthMaterial({ depthPacking: parseInt(REVISION) < 182 ? RGBADepthPacking : BasicDepthPacking }), new MeshDistanceMaterial()]));
  [mesh.customDepthMaterial, mesh.customDistanceMaterial] = pair;
}

/** The materials that are a figure's own over again, for its face and its things: which one each is a copy of. */
export const copyOf = new WeakMap<Material, Material>();
/** A mesh's material, or the one it is a copy of. */
export const firstOf = (mesh: Mesh): Material => copyOf.get(mesh.material as Material) ?? (mesh.material as Material);
