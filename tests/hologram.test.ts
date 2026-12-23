import { describe, expect, it } from 'vitest';
import { Material, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, ShaderLib } from 'three';
import { Flexoid, Hologram, hologramShader, inkRole, PRESETS } from '../src';

const fragment = ShaderLib.physical.fragmentShader;
const NAMES = ['uHoloColor', 'uHoloDrift', 'uHoloFlicker', 'uHoloGlow', 'uHoloLines', 'uHoloOwn', 'uHoloSheer', 'uHoloTime'];
const meshes = (root: Object3D): Mesh[] => { const all: Mesh[] = []; root.traverse((o) => void ((o as Mesh).material && all.push(o as Mesh))); return all; };
const materials = (root: Object3D): Material[] => [...new Set(meshes(root).flatMap((m) => m.material as Material | Material[]))];
// what a renderer does with a material: hand it its shader as it compiles, and tell it that it is about to be drawn
const compile = (m: Material) => {
  const shader = { uniforms: {} as Record<string, { value: any }>, vertexShader: '', fragmentShader: fragment };
  m.onBeforeCompile(shader as never, null as never);
  return shader;
};
const draw = (m: Material) => (m.onBeforeRender as (...a: unknown[]) => void)({});

describe('hologram', () => {
  it('shows a character as one, without a shadow or ink, and gives it back as it was', () => {
    const f = new Flexoid(PRESETS.Diver), all = meshes(f.object), mats = materials(f.object);
    const before = all.map((m) => [m.castShadow, m.userData.noInk, inkRole(m)]), keys = mats.map((m) => m.customProgramCacheKey());
    expect(before.some(([cast]) => cast)).toBe(true);
    const holo = new Hologram().add(f.object);
    expect(new Set(holo.materials)).toEqual(new Set(mats));
    for (const m of all) expect([m.castShadow, m.userData.noInk], m.name).toEqual([false, true]);
    for (const m of mats) {
      expect(Object.keys(compile(m).uniforms).sort(), m.name).toEqual(NAMES);
      expect(m.customProgramCacheKey(), m.name).toContain('hologram');
    }
    // asked again it does nothing to what it holds
    const versions = mats.map((m) => m.version);
    holo.add(f.object);
    expect(mats.map((m) => m.version)).toEqual(versions);

    holo.remove();
    expect(holo.materials).toEqual([]);
    expect(all.map((m) => [m.castShadow, m.userData.noInk, inkRole(m)])).toEqual(before);
    expect(mats.map((m) => m.customProgramCacheKey())).toEqual(keys);
    for (const m of mats) expect(compile(m).fragmentShader, m.name).toBe(fragment);
    f.dispose();
  });

  it('lets go of what a change throws away, and takes in what is new when asked again', () => {
    const f = new Flexoid(PRESETS.Mechanic), was = materials(f.object), holo = new Hologram().add(f.object);
    f.setPart('hat', 'beanie');
    const now = materials(f.object), gone = was.filter((m) => !now.includes(m));
    expect(gone.length).toBeGreaterThan(0);
    for (const m of gone) expect(m.onBeforeCompile, m.name).toBe(Material.prototype.onBeforeCompile);
    expect(new Set(holo.add(f.object).materials)).toEqual(new Set(now));
    // of two people one may stay
    const g = new Flexoid(PRESETS.Street);
    holo.add(g.object).remove(f.object);
    expect(new Set(holo.materials)).toEqual(new Set(materials(g.object)));
    f.dispose();
    g.dispose();
  });

  it('is drawn as its fields say, at the moment it is told', () => {
    const m = new MeshStandardMaterial(), holo = new Hologram({ color: '#ff0000', sheer: 0.2, lines: 0, time: 2 }).add(new Mesh(undefined, m)), u = compile(m).uniforms;
    draw(m);
    expect([u.uHoloColor.value.r, u.uHoloColor.value.g, u.uHoloSheer.value, u.uHoloTime.value]).toEqual([1, 0, 0.2, 2]);
    // (no lines at all is no division by nothing)
    expect(u.uHoloLines.value).toBeGreaterThan(0);
    holo.time = 5;
    holo.color.set('#00ff00');
    draw(m);
    expect([u.uHoloColor.value.r, u.uHoloTime.value]).toEqual([0, 5]);
    // with nothing said it goes by the page's clock
    holo.time = undefined;
    draw(m);
    const t = u.uHoloTime.value;
    expect(t).toBeGreaterThan(0);
    expect(t).toBeLessThan(3600);
  });

  it('leaves a shader it does not know, and what is no figure\'s material, alone', () => {
    expect(hologramShader('void main() {}')).toBe('void main() {}');
    const drawn = hologramShader(fragment);
    expect(drawn).not.toBe(fragment);
    expect(hologramShader(drawn)).toBe(drawn);
    // what the lines go by in three's shader is there
    for (const name of ['vViewPosition', 'diffuseColor', 'totalEmissiveRadiance', '#include <normal_fragment_begin>']) expect(fragment, name).toContain(name);
    const floor = new Mesh(undefined, new MeshBasicMaterial());
    floor.castShadow = true;
    expect(new Hologram().add(floor).materials).toEqual([]);
    expect([floor.castShadow, floor.userData.noInk]).toEqual([true, undefined]);
  });
});
