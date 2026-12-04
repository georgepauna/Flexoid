import { Color, DoubleSide, FrontSide, MeshStandardMaterial } from 'three';
import { MatKind } from './parts/types';

const LOOK: Record<MatKind, { roughness: number; metalness: number }> = {
  cloth: { roughness: 0.9, metalness: 0 },
  leather: { roughness: 0.52, metalness: 0.02 },
  metal: { roughness: 0.34, metalness: 0.9 },
  skin: { roughness: 0.62, metalness: 0 },
  hair: { roughness: 0.58, metalness: 0 },
  glass: { roughness: 0.08, metalness: 0.1 },
  plastic: { roughness: 0.35, metalness: 0 },
  eye: { roughness: 0.22, metalness: 0 },
  glow: { roughness: 0.4, metalness: 0 },
  fur: { roughness: 1, metalness: 0 },
};

export function makeMaterial(name: string, kind: MatKind, color: string, opacity = 1): MeshStandardMaterial {
  const look = LOOK[kind];
  const m = new MeshStandardMaterial({
    name,
    color: new Color(color),
    roughness: look.roughness,
    metalness: look.metalness,
    side: kind === 'skin' || kind === 'eye' ? FrontSide : DoubleSide,
  });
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
  return m;
}
