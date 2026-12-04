import { Color, DoubleSide, FrontSide, MeshStandardMaterial } from 'three';
import { MatKind } from './parts/types';
import { getTextures, uvRepeat } from './textures';

// Painted, matte surfaces: the comic look comes from the inked textures and the
// outlines, so the lighting model stays simple and exports as plain glTF PBR.
const LOOK: Record<MatKind, { roughness: number; metalness: number }> = {
  cloth: { roughness: 0.95, metalness: 0 },
  denim: { roughness: 0.95, metalness: 0 },
  knit: { roughness: 1, metalness: 0 },
  felt: { roughness: 1, metalness: 0 },
  straw: { roughness: 0.9, metalness: 0 },
  leather: { roughness: 0.7, metalness: 0 },
  rubber: { roughness: 0.85, metalness: 0 },
  metal: { roughness: 0.5, metalness: 0.55 },
  skin: { roughness: 0.8, metalness: 0 },
  hair: { roughness: 0.7, metalness: 0 },
  fur: { roughness: 1, metalness: 0 },
  glass: { roughness: 0.12, metalness: 0.1 },
  plastic: { roughness: 0.45, metalness: 0 },
  // matte: the catch-light is painted on, and a glossy ball turns white seen from the side
  eye: { roughness: 0.8, metalness: 0 },
  glow: { roughness: 0.4, metalness: 0 },
};

export interface MaterialOptions {
  opacity?: number;
  /** Skip the shared detail textures (flat colour, smallest export). */
  textures?: boolean;
}

/**
 * A material for one colour channel. The hand-inked look comes from a small
 * tiling texture shared per kind; the colour stays a plain material colour,
 * so recolouring never touches a texture.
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
  if (tx) m.map = tx.map;
  if (kind === 'glass' && opacity < 1) {
    m.transparent = true;
    m.opacity = opacity;
    m.depthWrite = false;
  }
  if (kind === 'glow') {
    m.emissive = new Color(color);
    m.emissiveIntensity = 1.4;
  }
  // painted shading is baked into the vertex colours (see paintShading); smooth, shiny and lit kinds stay clean
  const paint = kind === 'eye' || kind === 'glass' || kind === 'glow' ? 0 : kind === 'plastic' ? 0.6 : 1;
  if (paint > 0) m.vertexColors = true;
  m.userData.paint = paint;
  m.userData.kind = kind;
  m.userData.uvRepeat = uvRepeat(kind);
  return m;
}
