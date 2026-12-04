import { Color, DoubleSide, FrontSide, MeshStandardMaterial } from 'three';
import { MatKind } from './parts/types';
import { getTextures, uvRepeat } from './textures';

const LOOK: Record<MatKind, { roughness: number; metalness: number }> = {
  cloth: { roughness: 0.9, metalness: 0 },
  denim: { roughness: 0.9, metalness: 0 },
  knit: { roughness: 0.95, metalness: 0 },
  felt: { roughness: 1, metalness: 0 },
  straw: { roughness: 0.8, metalness: 0 },
  leather: { roughness: 0.52, metalness: 0.02 },
  rubber: { roughness: 0.85, metalness: 0 },
  metal: { roughness: 0.34, metalness: 0.9 },
  skin: { roughness: 0.62, metalness: 0 },
  hair: { roughness: 0.58, metalness: 0 },
  fur: { roughness: 1, metalness: 0 },
  glass: { roughness: 0.08, metalness: 0.1 },
  plastic: { roughness: 0.35, metalness: 0 },
  eye: { roughness: 0.22, metalness: 0 },
  glow: { roughness: 0.4, metalness: 0 },
};

export interface MaterialOptions {
  opacity?: number;
  /** Skip the shared detail textures (flat colour, smallest export). */
  textures?: boolean;
}

/**
 * A PBR material for one colour channel. Detail (weave, grain, pores) comes
 * from small tiling textures shared per kind; the colour stays a plain
 * material colour, so recolouring never touches a texture.
 */
export function makeMaterial(name: string, kind: MatKind, color: string, opts: MaterialOptions | number = {}): MeshStandardMaterial {
  const o = typeof opts === 'number' ? { opacity: opts } : opts;
  const opacity = o.opacity ?? 1;
  const look = LOOK[kind] ?? LOOK.cloth;
  const m = new MeshStandardMaterial({
    name,
    color: new Color(color),
    roughness: look.roughness,
    metalness: look.metalness,
    side: kind === 'skin' || kind === 'eye' ? FrontSide : DoubleSide,
  });
  const tx = o.textures === false ? null : getTextures(kind);
  if (tx) {
    m.map = tx.map;
    m.normalMap = tx.normalMap;
    // glTF convention (see textures.ts); the negative y keeps exports untouched
    m.normalScale.set(tx.bump, -tx.bump);
    m.roughnessMap = tx.orm;
    m.metalnessMap = tx.orm;
    m.aoMap = tx.orm;
    m.aoMapIntensity = 0.8;
    m.roughness = 1;
  }
  if (kind === 'glass' && opacity < 1) {
    m.transparent = true;
    m.opacity = opacity;
    m.depthWrite = false;
  }
  if (kind === 'glow') {
    m.emissive = new Color(color);
    m.emissiveIntensity = 1.4;
  }
  m.userData.kind = kind;
  m.userData.uvRepeat = uvRepeat(kind);
  return m;
}
