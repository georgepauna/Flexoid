import { BackSide, Color, Mesh, MeshBasicMaterial, PlaneGeometry, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, Texture, WebGLRenderer } from 'three';

/**
 * A photographer's studio as an environment: a dark room with a large soft window of light ahead to one side, a weaker
 * one opposite, two strips behind for the edges of the hair and a pale floor. It is what eyes and wet lips mirror and
 * what fills the shadows on a face; `Scene.environment` for characters in a realistic style.
 */
export function studio(renderer: WebGLRenderer): Texture {
  const scene = new Scene();
  const room = new Mesh(
    new SphereGeometry(20, 32, 16),
    new ShaderMaterial({
      side: BackSide,
      vertexShader: 'varying vec3 v; void main() { v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec3 v; void main() { float y = normalize(v).y; vec3 wall = mix(vec3(0.20, 0.19, 0.18), vec3(0.30, 0.31, 0.33), smoothstep(-0.2, 0.9, y)); gl_FragColor = vec4(mix(vec3(0.24, 0.21, 0.185), wall, smoothstep(-0.35, -0.1, y)), 1.0); }',
    }),
  );
  scene.add(room);
  const lamp = (x: number, y: number, z: number, w: number, h: number, power: number, tint: string) => {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(tint).multiplyScalar(power), toneMapped: false }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    scene.add(m);
  };
  lamp(5.5, 4.5, 6.5, 5, 6, 9, '#fff4e6');
  lamp(-8, 1.5, 5, 5, 7, 1.6, '#dfe9ff');
  lamp(-6, 4, -7, 1.6, 8, 7, '#eef3ff');
  lamp(7, 3, -7, 1.6, 8, 5, '#fff1e0');
  lamp(0, 11, 0, 7, 7, 1.4, '#ffffff');
  const pmrem = new PMREMGenerator(renderer), map = pmrem.fromScene(scene, 0.012, 0.1, 50).texture;
  scene.traverse((o) => {
    const m = o as Mesh;
    if (m.isMesh) m.geometry.dispose(), (m.material as MeshBasicMaterial).dispose();
  });
  return map;
}
