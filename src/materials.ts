import { Color, DoubleSide, FrontSide, MeshStandardMaterial } from 'three';
import { MatKind } from './parts/types';
import { haired, skinned } from './flesh';
import { realTextures } from './real';
import { photoOf, realOf, STYLES, surfaceKind } from './style';
import { celled } from './cel';
import { facetLit } from './facet/light';
import { getTextures, uvRepeat } from './textures';

const NAIL_BARE = new Color('#f4d3c8');
/** The colour of fingernails that are not painted: the skin's own tone, paler and pinker. */
export const bareNails = (skin: string): string => '#' + new Color(skin).lerp(NAIL_BARE, 0.42).getHexString();

// Painted, matte surfaces: the comic look comes from the inked textures and the
// outlines, so the lighting model stays simple and exports as plain glTF PBR.
const LOOK: Record<MatKind, { roughness: number; metalness: number }> = {
  cloth: { roughness: 0.95, metalness: 0 },
  camo: { roughness: 0.95, metalness: 0 },
  stripe: { roughness: 0.95, metalness: 0 },
  check: { roughness: 1, metalness: 0 },
  braid: { roughness: 1, metalness: 0 },
  denim: { roughness: 0.95, metalness: 0 },
  knit: { roughness: 1, metalness: 0 },
  felt: { roughness: 1, metalness: 0 },
  straw: { roughness: 0.9, metalness: 0 },
  leather: { roughness: 0.7, metalness: 0 },
  rubber: { roughness: 0.85, metalness: 0 },
  metal: { roughness: 0.5, metalness: 0.55 },
  mail: { roughness: 0.58, metalness: 0.45 },
  skin: { roughness: 0.8, metalness: 0 },
  hair: { roughness: 0.7, metalness: 0 },
  fur: { roughness: 1, metalness: 0 },
  glass: { roughness: 0.12, metalness: 0.1 },
  plastic: { roughness: 0.45, metalness: 0 },
  // matte: the catch-light is painted on, and a glossy ball turns white seen from the side
  eye: { roughness: 0.8, metalness: 0 },
  glow: { roughness: 0.4, metalness: 0 },
};

const DUST = new Color('#8f8069');
const RUST = new Color('#6b4630');
const _grey = new Color();

/**
 * What is left of a colour at a wear level (0 pristine … 3 torn): cloth fades
 * and takes on dust, metal dulls toward rust, lights go dim. Skin and hair are
 * left alone.
 */
export function weathered(color: string, kind: MatKind, level: number): Color {
  const c = new Color(color);
  const l = Math.min(3, Math.max(0, Math.round(level)));
  if (!l || kind === 'skin' || kind === 'hair' || kind === 'eye') return c;
  const luma = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  _grey.setRGB(luma, luma, luma);
  if (kind === 'metal' || kind === 'mail') return c.lerp(_grey, [0, 0.1, 0.2, 0.3][l]).lerp(RUST, [0, 0.1, 0.24, 0.38][l]).multiplyScalar([1, 0.93, 0.84, 0.75][l]);
  if (kind === 'glow') return c.lerp(_grey, [0, 0.05, 0.15, 0.3][l]).multiplyScalar([1, 0.9, 0.7, 0.45][l]);
  const k = kind === 'leather' || kind === 'rubber' || kind === 'plastic' || kind === 'glass' ? 0.65 : 1;
  return c.lerp(_grey, k * [0, 0.14, 0.28, 0.4][l]).lerp(DUST, k * [0, 0.07, 0.16, 0.25][l]).multiplyScalar([1, 0.97, 0.92, 0.86][l]);
}

export interface MaterialOptions {
  opacity?: number;
  /** Wear level 0..3: fades the colour and swaps in a more scuffed and stained texture. */
  wear?: number;
  /** `Style.surface`: what the tiles and the shading are (`surfaceKind`): what the material is made of (`real.ts`), soft paint, ink, or flat colour (`cel.ts`). */
  surface?: number;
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
  const wear = Math.min(3, Math.max(0, Math.round(o.wear ?? 0)));
  const m = new MeshStandardMaterial({
    name,
    color: weathered(color, kind, wear),
    roughness: look.roughness,
    metalness: look.metalness,
    side: kind === 'skin' || kind === 'eye' ? FrontSide : DoubleSide,
  });
  const v = o.surface ?? STYLES.inked, how = surfaceKind(v), real = photoOf(v), grain = real > 0, drawn = how === 'painted' || how === 'flat';
  // (hatching gives way in steps, so that a crowd shares a few tiles)
  // (a cartoon has no grain, only what is a pattern or a stain)
  const plain = how === 'faceted' || (how === 'flat' && !wear && kind !== 'stripe' && kind !== 'check' && kind !== 'camo' && kind !== 'mail');
  const tx = o.textures === false || plain ? null : grain ? realTextures(kind, wear) : getTextures(kind, wear, drawn ? (kind === 'hair' || kind === 'fur' ? 0.6 : 0) : 1 - Math.round(realOf(v) * 4) / 4);
  if (tx) m.map = tx.map;
  if (tx?.normalMap) {
    m.normalMap = tx.normalMap;
    m.normalScale.set(1, -1);
    m.roughnessMap = m.metalnessMap = tx.roughnessMap!;
    m.roughness = kind === 'skin' ? 0.56 : 1;
    m.metalness = kind === 'metal' || kind === 'mail' ? 1 : 0;
  }
  if (kind === 'glass' && opacity < 1) {
    m.transparent = true;
    // drawn once, both faces together: three.js draws a pane's back and front apart otherwise, and sets the material up anew for each, every frame
    m.forceSinglePass = true;
    // dusty glass lets less through
    m.opacity = Math.min(1, opacity + 0.06 * wear);
    m.depthWrite = false;
  }
  if (kind === 'glow') {
    m.emissive = weathered(color, kind, wear);
    m.emissiveIntensity = 1.4 * [1, 0.85, 0.55, 0.3][wear];
  }
  if (drawn && kind !== 'glass' && kind !== 'glow') celled(m, how);
  // (what a facet is made of is told by its colour and its tone, not by a gleam)
  if (how === 'faceted') facetLit(m), kind !== 'glass' && ((m.roughness = 1), (m.metalness = 0));
  if (grain && kind === 'skin') skinned(m);
  if (grain && kind === 'hair') haired(m), (m.userData.flows = true);
  // painted shading is baked into the vertex colours (see paintShading); smooth, shiny and lit kinds stay clean
  const paint = kind === 'eye' || kind === 'glass' || kind === 'glow' ? 0 : kind === 'plastic' ? 0.6 : 1;
  if (paint > 0) m.vertexColors = true;
  // (light does by itself most of what the paint is there to say)
  m.userData.paint = paint * (how === 'flat' ? 0.3 : 1 - 0.6 * real);
  m.userData.kind = kind;
  m.userData.wear = wear;
  m.userData.uvRepeat = tx ? tx.repeat : uvRepeat(kind);
  return m;
}
