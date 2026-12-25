import { Texture, type WebGLRenderer } from 'three';

/** src/studio.ts for a renderer of its own: the light of the studio is made there; here is only its name. */
export function studio(_renderer: WebGLRenderer): Texture {
  const t = new Texture();
  t.name = 'studio';
  return t;
}
