import { describe, expect, it } from 'vitest';
import { ACESFilmicToneMapping, AgXToneMapping, Box3, BufferGeometry, Vector3, DirectionalLight, Group, Line, Material, Mesh, MeshBasicMaterial, MeshStandardMaterial, NeutralToneMapping, NoToneMapping, Object3D, Points, ReinhardToneMapping, Scene, ShaderChunk, ShaderLib, ShaderMaterial, SkinnedMesh, Sprite, WebGLRenderer } from 'three';
import '../src/node';
import { BONE_NAMES, catalogueText, describeCatalogue, exportGLB, Flexoid, FlexoidConfig, getPart, heldShader, InkRenderer, inkRole, inkRoles, listParts, PaintHold, PRESETS, SLOTS, unAces, validateConfig } from '../src';
import { MeshBuilder, rigid, sweep } from '../src/core/builder';
import { BODIES, check } from './kit';
import { standoff, through } from '../scripts/dev/through';

describe('look', () => {
  it('bakes painted shading into vertex colours, as bytes', () => {
    const f = new Flexoid(PRESETS.Outlaw);
    const top = f.getMeshes('top').find((m) => m.name === 'top_main')!;
    const col = top.geometry.getAttribute('color');
    expect(col, 'cloth carries vertex colours').toBeTruthy();
    expect(col.normalized && col.array instanceof Uint8Array).toBe(true);
    let lo = 255, hi = 0;
    for (let i = 0; i < col.array.length; i++) {
      lo = Math.min(lo, col.array[i]);
      hi = Math.max(hi, col.array[i]);
    }
    // some of it in shadow, some of it lit, none of it black
    expect(hi).toBeGreaterThan(215);
    expect(lo).toBeLessThan(170);
    expect(lo).toBeGreaterThan(30);
    expect((top.material as any).vertexColors).toBe(true);
    // lenses are not painted
    const lens = f.getMeshes('glasses').find((m) => m.name === 'glasses_lens')!;
    expect(lens.geometry.getAttribute('color')).toBeUndefined();
    f.dispose();
  });

  it('paints the face coarse on request and refines it later', async () => {
    const f = new Flexoid({ colors: { skin: '#c08a64' }, face: { brows: 'thin' } }, { faceResolution: 128 });
    const head = () => f.getMeshes('body').find((m) => m.name === 'body_head')!.material as any;
    expect(head().map.image.width).toBe(128);
    expect(await f.refineFace(256, 50)).toBe(true);
    expect(head().map.image.width).toBe(256);
    // the fine face stays through a change that leaves the head alone
    f.setPart('hat', 'wizard').setPartColor('hat', 'main', '#223344');
    expect(head().map.image.width).toBe(256);
    // a refinement overtaken by a change is dropped, and the new face starts coarse again
    const late = f.refineFace(512, 1);
    f.setColor('skin', '#70442b');
    expect(await late).toBe(false);
    expect(head().map.image.width).toBe(128);
    f.dispose();
  });

  it('straps gear outside whatever is worn under it', () => {
    const r = (f: Flexoid, name: string) => {
      const m = f.getMeshes(name.split('_')[0] as any).find((x) => x.name === name)!;
      const p = m.geometry.getAttribute('position');
      let far = 0;
      for (let i = 0; i < p.count; i++) far = Math.max(far, Math.hypot(p.getX(i), p.getZ(i)));
      return far;
    };
    const bare = new Flexoid({ parts: { bottom: 'jeans', belt: 'heavy' } });
    const coat = new Flexoid({ parts: { bottom: 'jeans', top: 'coat', belt: 'heavy' } });
    expect(r(coat, 'belt_main')).toBeGreaterThan(r(bare, 'belt_main') + 0.008);
    bare.dispose();
    coat.dispose();
  });

  it('mends cloth, mends skin where there is no cloth, and leaves plate alone', () => {
    const names = (cfg: FlexoidConfig) => {
      const f = new Flexoid(cfg);
      const n = f.getMeshes('wear').map((m) => m.name);
      f.dispose();
      return n;
    };
    expect(names({ parts: { top: 'longsleeve', bottom: 'jeans', wear: 'patched' } })).toContain('wear_main');
    expect(names({ parts: { wear: 'stitched' } })).toContain('wear_thread');
    expect(names({ parts: { top: 'plate', bottom: 'plate', wear: 'patched' } })).toEqual([]);
  });

  it('hangs earrings from the lobes: in both ears or in one, one size in every ear, none under what covers the ears', () => {
    // where a slot's meshes are: the box round them
    const box = (f: Flexoid, slot: 'ears' | 'body', name?: RegExp) => {
      const b = { x: [Infinity, -Infinity], y: [Infinity, -Infinity], z: [Infinity, -Infinity], n: 0 };
      for (const m of f.getMeshes(slot)) {
        if (name && !name.test(m.name)) continue;
        const p = m.geometry.getAttribute('position');
        for (let i = 0; i < p.count; i++, b.n++) for (const [k, v] of [['x', p.getX(i)], ['y', p.getY(i)], ['z', p.getZ(i)]] as const) b[k] = [Math.min(b[k][0], v), Math.max(b[k][1], v)];
      }
      return b;
    };
    const worn = (ears: unknown, more: Partial<FlexoidConfig> = {}) => new Flexoid({ ...more, parts: { hair: 'bun', bottom: 'jeans', ears, ...more.parts } } as FlexoidConfig);
    // jewels that hang in the lobe or through it, and one thing that is seated in the ear itself
    const JEWELS = ['stud', 'hoop', 'drop', 'earspools'];
    expect(listParts('ears').map((p) => p.id).sort()).toEqual([...JEWELS, 'neuraljack'].sort());
    expect(listParts('ears', 'wasteland')).toEqual([]);
    for (const { id, channels, variants } of listParts('ears')) {
      const hung = JEWELS.includes(id);
      expect(channels.main.kind, id).toBe('metal');
      expect(Object.keys(variants!), id).toEqual(['left', 'right']);
      const both = worn(id), b = box(both, 'ears'), ear = box(both, 'body', /^body_ear$/);
      check(both, id);
      // one in each ear, the same on both sides, hung from the foot of the ear and no higher than its middle
      expect(b.x[0] + b.x[1], id).toBeCloseTo(0, 4);
      expect(b.x[1], id).toBeGreaterThan(0.06);
      if (hung) expect(b.y[1], id).toBeLessThan((ear.y[0] + ear.y[1]) / 2);
      expect(b.y[1], id).toBeGreaterThan(ear.y[0]);
      expect(b.y[0], id).toBeGreaterThan(ear.y[0] - 0.035);
      // the left ear is the one at +x
      for (const side of ['left', 'right'] as const) {
        const one = worn({ id, variant: side }), o = box(one, 'ears');
        expect(side === 'left' ? o.x[0] : -o.x[1], `${id} ${side}`).toBeGreaterThan(0.05);
        expect(o.n, `${id} ${side}`).toBe(b.n / 2);
        expect(one.toJSON().parts!.ears).toEqual({ id, variant: side });
        one.dispose();
      }
      // a jewel is made in one size: on a small ear and a big one it is as wide and as long (its stone, or the ring; a post is as long as the lobe is thick), and hangs where the lobe is
      const [small, big] = [0.75, 1.3].map((earSize) => worn({ id, variant: 'left' }, { body: { earSize } })), jewel = channels.stone ? /stone/ : /main/, s = box(small, 'ears', jewel), l = box(big, 'ears', jewel);
      if (hung) for (const k of ['x', 'y', 'z'] as const) expect(l[k][1] - l[k][0], `${id} ${k}`).toBeCloseTo(s[k][1] - s[k][0], 3);
      if (hung) expect(l.y[1], id).toBeLessThan(s.y[1] - 0.004);
      small.dispose();
      big.dispose();
      // a helm over the ears: nothing is drawn, and the earrings are still what the character has
      const helm = worn(id, { parts: { hat: 'knight' } });
      expect(helm.getMeshes('ears'), id).toEqual([]);
      expect(helm.toJSON().parts!.ears, id).toBe(id);
      helm.dispose();
      both.dispose();
    }
    // a stone is lost from a setting that has been through enough, the metal is not
    const torn = worn('drop', { condition: 'torn' });
    expect(torn.getMeshes('ears').map((m) => m.name)).toEqual(['ears_main']);
    torn.dispose();
  });

  it('gives a hairstyle sliders of its own', () => {
    const made = (hair: any, more: FlexoidConfig = {}) => new Flexoid({ ...more, parts: { top: 'tee', bottom: 'jeans', ...more.parts, hair } });
    /** The box round the hair, and what it weighs in vertices. */
    const size = (f: Flexoid) => {
      const b = new Box3();
      f.object.traverse((o: any) => o.isMesh && o.name.startsWith('hair_') && (o.geometry.computeBoundingBox(), b.union(o.geometry.boundingBox)));
      return b;
    };
    // longer hair comes further down, and stays on the back; nothing said is the cut as it is
    const cut = made('long'), same = made({ id: 'long', shape: { length: 1 } }), longer = made({ id: 'long', shape: { length: 1.5 } });
    expect(size(same)).toEqual(size(cut));
    expect(same.toJSON().parts!.hair).toBe('long');
    expect(size(longer).min.y).toBeLessThan(size(cut).min.y - 0.08);
    expect(longer.toJSON().parts!.hair).toEqual({ id: 'long', shape: { length: 1.5 } });
    // the slider is moved on the figure as it stands, and a hat over fuller hair is made again with it
    const hatted = made({ id: 'afro' }, { parts: { hat: 'headband' } }), girth = () => size(hatted).getSize(new Vector3()).x, was = girth();
    hatted.setPart('hair', { id: 'afro', shape: { volume: 1.6 } });
    expect(girth()).toBeGreaterThan(was + 0.03);
    // a value past its end is brought back, a name the style has not is dropped, and the check of a config says so
    const odd = made({ id: 'buzz', shape: { volume: 9, wave: 2, length: NaN } });
    expect(odd.toJSON().parts!.hair).toEqual({ id: 'buzz', shape: { volume: 1.8 } });
    const { config, changes } = validateConfig({ parts: { bottom: 'jeans', hair: { id: 'buzz', shape: { volume: 9, wave: 2 } }, top: { id: 'tee', shape: { length: 2 } } } });
    expect(config.parts).toEqual({ bottom: 'jeans', hair: { id: 'buzz', shape: { volume: 1.8 } }, top: 'tee' });
    expect(changes.map((c) => c.path).sort()).toEqual(['parts.hair.shape.volume', 'parts.hair.shape.wave', 'parts.top.shape.length']);
    // every style has some, each with its ends round its base, and builds with all of them at either
    for (const p of listParts('hair')) {
      const sliders = Object.entries(p.shape!);
      expect(sliders.length, p.id).toBeGreaterThan(0);
      for (const [k, s] of sliders) expect(s.min <= s.base && s.base <= s.max, `${p.id} ${k}`).toBe(true);
      const end = { shape: Object.fromEntries(sliders.map(([k, s], i) => [k, i % 2 ? s.min : s.max])) };
      const f = made({ id: p.id, ...end });
      check(f, `${p.id} ${JSON.stringify(end)}`);
      f.dispose();
    }
    expect(describeCatalogue().slots.find((s) => s.id === 'hair')!.parts.find((p) => p.id === 'bob')!.shape!.wave).toMatchObject({ min: 0, default: 0 });
    for (const f of [cut, same, longer, hatted, odd]) f.dispose();
  });

  it('makes a top another way when asked by name: sleeves rolled to the elbow, and half sleeves to what else is worn', () => {
    // the bind pose holds the arms out along x: how far out a slot's meshes go, and how thick they are past the forearm's middle
    const out = (f: Flexoid, slot: 'top' | 'arms') => {
      let far = 0, thick = 0;
      for (const m of f.getMeshes(slot)) {
        const p = m.geometry.getAttribute('position');
        for (let i = 0; i < p.count; i++) {
          far = Math.max(far, Math.abs(p.getX(i)));
          if (Math.abs(p.getX(i)) > 0.5) thick = Math.max(thick, Math.abs(p.getZ(i)));
        }
      }
      return { far, thick };
    };
    const made = (top: string, variant?: string, condition?: FlexoidConfig['condition']) => new Flexoid({ parts: { top: { id: top, variant }, bottom: 'jeans', arms: 'watch' }, condition });
    const ends: number[] = [];
    for (const [top, longer] of [['shirt', false], ['peasant', false], ['tunic', true]] as const) {
      const plain = made(top), rolled = made(top, 'rolled');
      const a = out(plain, 'top').far, b = out(rolled, 'top').far;
      // a long sleeve comes up to the elbow, a short one down to it
      if (longer) expect(b, top).toBeGreaterThan(a + 0.03);
      else expect(b, top).toBeLessThan(a - 0.03);
      ends.push(b);
      expect(rolled.toJSON().parts!.top, top).toEqual({ id: top, variant: 'rolled' });
      // the watch of a shirt with sleeves sits over the cuff, and on the skin under a rolled one
      if (top === 'shirt') expect(out(rolled, 'arms').thick).toBeLessThan(out(plain, 'arms').thick - 0.005);
      plain.dispose();
      rolled.dispose();
      for (const condition of ['ragged', 'torn'] as const) {
        const f = made(top, 'rolled', condition);
        check(f, `${top} rolled, ${condition}`);
        f.dispose();
      }
    }
    // the three end at one place
    expect(Math.max(...ends) - Math.min(...ends)).toBeLessThan(0.01);
    // a name the part does not offer is dropped, here and by the check of a config, which says so
    const odd = new Flexoid({ parts: { top: { id: 'shirt', variant: 'cuffed' }, hair: { id: 'short', variant: 'rolled' } } });
    expect(odd.toJSON().parts).toMatchObject({ top: 'shirt', hair: 'short' });
    odd.dispose();
    const good = { parts: { bottom: 'jeans', top: { id: 'tunic', variant: 'rolled' } } };
    expect(validateConfig(good)).toEqual({ config: good, changes: [] });
    const { config, changes } = validateConfig({ parts: { bottom: 'jeans', top: { id: 'shirt', variant: 'cuffed' }, hair: { id: 'short', variant: 'rolled' } } });
    expect(config.parts).toEqual({ bottom: 'jeans', top: 'shirt', hair: 'short' });
    expect(changes.map((c) => c.path)).toEqual(['parts.top.variant', 'parts.hair.variant']);
    // and the catalogue says which parts are made another way
    const tops = describeCatalogue().slots.find((s) => s.id === 'top')!.parts;
    expect(tops.filter((p) => p.variants).map((p) => p.id).sort()).toEqual(['openshirt', 'peasant', 'shirt', 'trailjacket', 'tunic', 'tunica']);
    expect(tops.find((p) => p.id === 'shirt')!.variants).toEqual({ rolled: 'Sleeves rolled to the elbow' });
    expect(catalogueText()).toContain('variant "rolled"');
    // to the other parts a rolled shirt has half sleeves, the shirt itself still long ones
    expect(getPart('top', 'shirt')!.tags).toContain('sleeves');
    expect(getPart('top', 'shirt')!.variants!.rolled.tags).toEqual(['ease', 'sleeved', 'halfsleeves']);
    // a shirt worn ragged rolls them of itself, and is the same to the rest: asked for nothing, it says nothing
    const plain = made('shirt'), used = made('shirt', undefined, 'ragged'), asked = made('shirt', 'rolled', 'ragged');
    expect(out(used, 'top')).toEqual(out(asked, 'top'));
    asked.dispose();
    expect(out(used, 'arms').thick).toBeLessThan(out(plain, 'arms').thick - 0.005);
    expect(used.toJSON().parts!.top).toBe('shirt');
    // and goes from the one to the other in place as a fresh build has it
    plain.setCondition('ragged');
    expect(out(plain, 'arms')).toEqual(out(used, 'arms'));
    plain.dispose();
    used.dispose();
  });

  it('stripes a tunic down the middle when asked: one broad stripe before and behind, where there were two narrow ones', () => {
    // how much of the stripe's cloth lies within a hand of the middle line, in front and behind
    const middle = (variant?: string) => {
      const f = new Flexoid({ parts: { top: { id: 'tunica', variant } } }), mesh = f.getMeshes('top').find((m) => m.name === 'top_stripe')!, p = mesh.geometry.getAttribute('position');
      let on = 0;
      for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < 0.05) on++;
      const share = on / p.count;
      f.dispose();
      return share;
    };
    expect(middle()).toBeLessThan(0.05);
    expect(middle('broad')).toBeGreaterThan(0.5);
  });

  it('wears a bib over the shirt, and under a coat', () => {
    // how far the front of a piece stands out at the breastbone, a hand over the waist
    const front = (f: Flexoid, name: string) => {
      const p = f.getMeshes(name.split('_')[0] as never).find((m) => m.name === name)!.geometry.getAttribute('position'), y = f.rig.dims.chestY - 0.08;
      let z = -1;
      for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < 0.05 && Math.abs(p.getY(i) - y) < 0.015) z = Math.max(z, p.getZ(i));
      return z;
    };
    for (const bottom of ['overalls', 'waders'])
      for (const [top, over] of [['tee', true], ['longsleeve', true], ['tunic', false]] as const) {
        const f = new Flexoid({ parts: { top, bottom } }), d = front(f, 'bottom_main') - front(f, 'top_main');
        if (over) expect(d, `${bottom} over ${top}`).toBeGreaterThan(0.001);
        else expect(d, `${bottom} under ${top}`).toBeLessThan(0);
        f.dispose();
      }
  });

  it('lets clothes share the shoulder with the arm, as the skin does', () => {
    const f = new Flexoid({ parts: { top: 'longsleeve' } });
    // (at the shoulder the arm's skin is on the bone that points with it, `TURN_BONES`, and the trunk's beside the joint on the collar bone)
    const arm = BONE_NAMES.indexOf('LeftDeltoid');
    const chest = [BONE_NAMES.indexOf('Chest'), BONE_NAMES.indexOf('LeftShoulder')];
    let shared = 0;
    for (const m of f.getMeshes('top')) {
      const si = m.geometry.getAttribute('skinIndex');
      const sw = m.geometry.getAttribute('skinWeight');
      for (let i = 0; i < si.count; i++) {
        let a = 0, c = 0;
        for (let k = 0; k < 4; k++) {
          const b = si.getComponent(i, k), w = sw.getComponent(i, k);
          if (b === arm) a += w;
          if (chest.includes(b)) c += w;
        }
        if (a > 0.2 && c > 0.2) shared++;
      }
    }
    expect(shared).toBeGreaterThan(20);
    f.dispose();
  });

  it('keeps the seat of the trousers under the tails of a jacket, standing and in a stride', () => {
    // (behind, the tails move by the share of the thighs that the seat under them has: with the thighs alone, a cheek came through)
    for (const [top, bottom, body] of [['parka', 'cargo', {}], ['suit', 'jeans', { hips: 1.3, belly: 0.6, seat: 1.5 }]] as const) {
      const f = new Flexoid({ body, parts: { top, bottom } }, { faceResolution: 64 });
      for (const clip of ['TPose', 'Walk', 'Run'] as const) {
        const t = through(f, clip, clip === 'TPose' ? [0] : [0.15, 0.4, 0.65, 0.9], 10);
        expect(t.rays, `${top}, ${clip}: the tails are there`).toBeGreaterThan(300);
        expect(t.by[2], `${top} over ${bottom}, ${clip}: through the back (${t.where})`).toBe(0);
      }
      f.dispose();
    }
  });

  it('hangs a coat and a robe from the belt in one line over trousers, close round the hip joints', () => {
    // (room for the thighs all the way up to the joints was a shelf of 5 to 8 cm right round under the belt. With the
    // cloth close, the top end of a trouser seam that did not move as its leg does came through it on thick legs)
    const thick = { height: 1.98, shoulders: 1.3, chest: 1.3, waist: 1.14, belly: 0.12, arms: 1.5, legs: 1.24 };
    for (const [top, bottom, body] of [['coat', 'cargo', {}], ['robe', 'jeans', thick]] as const) {
      const f = new Flexoid({ body, parts: { top, bottom } }, { faceResolution: 64 });
      f.play('TPose', { fade: 0 });
      f.mixer.setTime(0);
      // at the sides and the front corners, from the hip joints to 8 cm under them
      const [least, most] = standoff(f, [0, -0.02, -0.04, -0.06, -0.08], [0, 30, 60, 120, 150, 180]);
      expect(least, `${top} over ${bottom}: outside the trousers`).toBeGreaterThan(0.004);
      expect(most, `${top} over ${bottom}: no shelf under the belt`).toBeLessThan(0.04);
      const t = through(f, 'Idle', [0.25, 0.75], 10);
      expect(t.by[1] + t.by[3], `${top} over ${bottom}, standing at ease: through the sides (${t.where})`).toBe(0);
      f.dispose();
    }
  });
});

describe('ink in a game scene', () => {
  const geo = new BufferGeometry();
  const solid = () => new Mesh(geo, new MeshStandardMaterial());
  const sheer = (opts: ConstructorParameters<typeof MeshBasicMaterial>[0] = { transparent: true, opacity: 0.4 }) => new Mesh(geo, new MeshBasicMaterial(opts));

  it('inks what is solid, and leaves out what is see-through or no mesh at all', () => {
    expect(inkRole(solid())).toBe('ink');
    // blended, or drawn without writing depth: a blob shadow, glass, a beam, a decal
    expect(inkRole(sheer())).toBe('skip');
    expect(inkRole(sheer({ transparent: true }))).toBe('skip');
    expect(inkRole(sheer({ depthWrite: false, polygonOffset: true }))).toBe('skip');
    // a label, sparks, a wire
    for (const o of [new Sprite(), new Points(geo), new Line(geo)]) expect(inkRole(o), o.type).toBe('skip');
    // a mesh of several materials is see-through only if all of them are
    expect(inkRole(new Mesh(geo, [new MeshStandardMaterial(), new MeshBasicMaterial({ transparent: true })]))).toBe('ink');
    expect(inkRole(new Mesh(geo, [new MeshBasicMaterial({ depthWrite: false }), new MeshBasicMaterial({ transparent: true })]))).toBe('skip');
    // cut out by its texture is still solid
    expect(inkRole(new Mesh(geo, new MeshStandardMaterial({ alphaTest: 0.5 })))).toBe('ink');
  });

  it('does as an object says: no ink, ink after all, one surface with another', () => {
    // a solid thing without ink still hides the lines behind it; a see-through one is simply not there
    const floor = solid();
    floor.userData.noInk = true;
    expect(inkRole(floor)).toBe('mask');
    const pane = sheer();
    pane.userData.noInk = true;
    expect(inkRole(pane)).toBe('skip');
    // a see-through thing that asks for its lines gets them
    const bottle = sheer();
    bottle.userData.noInk = false;
    expect(inkRole(bottle)).toBe('ink');
    const visor = sheer();
    visor.userData.ink = 'helmet';
    expect(inkRole(visor)).toBe('ink');
    // sparks: solid, and nothing behind them has a line round them; so is what hangs under what says it
    const sparks = new Group().add(solid());
    sparks.userData.noInk = 'clear';
    expect(inkRoles(sparks).get(sparks.children[0] as Mesh)).toBe('clear');
  });

  it('keeps every part of a figure inked, glass and all, live and in a file', async () => {
    let glass = 0;
    for (const name of ['Mechanic', 'Wizard', 'Biker', 'Detective']) {
      const f = new Flexoid(PRESETS[name], { faceResolution: 64 });
      const scene = new Scene().add(f.object);
      const roles = inkRoles(scene);
      let meshes = 0;
      f.object.traverse((o) => void (o instanceof SkinnedMesh && meshes++));
      expect(roles.size, name).toBe(meshes);
      for (const [o, role] of roles) {
        expect(role, `${name} ${o.name}`).toBe('ink');
        if (((o as Mesh).material as MeshStandardMaterial).transparent) glass++;
      }
      if (name === 'Mechanic') {
        // in a file the lens is a blended material on a node with a skin: a loader makes a skinned mesh of it, which is what keeps it inked
        const glb = await exportGLB(f, { animations: 'none' });
        const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, new DataView(glb).getUint32(12, true))));
        const blended = new Set<number>(json.materials.flatMap((m: { alphaMode?: string }, i: number) => (m.alphaMode === 'BLEND' ? [i] : [])));
        const lenses = json.nodes.filter((n: { mesh?: number }) => n.mesh !== undefined && json.meshes[n.mesh].primitives.some((p: { material: number }) => blended.has(p.material)));
        expect(lenses.length).toBeGreaterThan(0);
        for (const n of lenses) expect(n.skin, n.name).toBeDefined();
      }
      f.dispose();
    }
    expect(glass, 'a lens among them').toBeGreaterThan(0);
  });

  it('does to a mesh what its own shader does: bends it, and leaves out what that leaves out', () => {
    const ink = new InkRenderer({ getPixelRatio: () => 1 } as WebGLRenderer), of = (m: Mesh) => (ink as unknown as { inkMaterial(o: Mesh, id: number): ShaderMaterial }).inkMaterial(m, 3);
    const wall = solid(), plain = of(wall), uGone = { value: 2 };
    expect('INK_WORLD' in plain.defines).toBe(false);
    ink.bend(wall.material, { pars: 'uniform float uGone;', cut: 'if (distance(inkWorld, cameraPosition) < uGone) discard;', uniforms: { uGone } });
    const cut = of(wall), main = (s: string) => s.slice(s.indexOf('void main'));
    expect(cut).not.toBe(plain);
    expect('INK_WORLD' in cut.defines).toBe(true);
    // (the caller's own uniform, before anything is written; the vertices are where they were)
    expect(cut.uniforms.uGone).toBe(uGone);
    expect(main(cut.fragmentShader).indexOf('discard;\n}')).toBeLessThan(main(cut.fragmentShader).indexOf('gl_FragColor'));
    for (const stage of [cut.vertexShader, cut.fragmentShader]) expect(stage.match(/uniform float uGone;/g)?.length).toBe(1);
    expect(of(wall)).toBe(cut);
    // bent as well, with something only a vertex can have
    ink.bend(wall.material, { pars: 'attribute float sway; varying float vSway;', code: 'vSway = sway; transformed.x += sway;', cutPars: 'varying float vSway;', cut: 'if (vSway > 0.5) discard;' });
    const both = of(wall);
    expect(both.vertexShader).toContain('transformed.x += sway;');
    expect(both.fragmentShader).toContain('varying float vSway;');
    expect(both.fragmentShader).not.toContain('attribute');
    // only bent: nothing of it is in the other stage
    ink.bend(wall.material, { pars: 'attribute float sway;', code: 'transformed.x += sway;' });
    expect(of(wall).fragmentShader).toBe(plain.fragmentShader);
    expect(() => ink.bend(wall.material, { cut: 'discard;', uniforms: { uCut: { value: 1 } } })).toThrow(/uCut/);
    ink.bend(wall.material, null);
    expect(of(wall).fragmentShader).toBe(plain.fragmentShader);
    ink.dispose();
  });

  it('promises a finish the depth, and gives Direct3D no loop to warn of', () => {
    const ink = new InkRenderer({ getPixelRatio: () => 1 } as WebGLRenderer, { finish: { code: 'rgb *= 1.0 - 0.5 * smoothstep(20.0, 60.0, lin(texture2D(tDepth, vUv).x));' } });
    const { fragmentShader: s, uniforms } = (ink as unknown as { post: ShaderMaterial }).post, at = s.indexOf('void main'), stroke = s.slice(s.indexOf('float stroke('), at);
    for (const has of ['uniform sampler2D tDepth;', 'float lin(float d)', 'varying vec2 vUv;']) expect(s.slice(0, at).split(has).length, has).toBe(2);
    for (const has of ['vec4 col = ', 'float edge = ', 'vec3 rgb = ', '0.5 * smoothstep(20.0']) expect(s.slice(at).split(has).length, has).toBe(2);
    expect(uniforms.tDepth.value.isDepthTexture).toBe(true);
    // (one way out of what has loops with textures looked up in them, and that at its end: warning X3595)
    expect(stroke.match(/\breturn\b/g)?.length).toBe(1);
    expect(stroke.trimEnd().endsWith('return edge;\n}')).toBe(true);
    ink.dispose();
  });

  it('reads a whole scene: no ink on a group covers what is in it, and what is hidden is not there', () => {
    const scene = new Scene();
    const level = new Group();
    level.userData.noInk = true;
    const wall = solid();
    const window = sheer();
    const sign = solid();
    sign.userData.noInk = false;
    const room = new Group().add(wall, window, sign);
    level.add(room);
    const crate = solid();
    const beam = sheer({ transparent: true, depthWrite: false });
    const gone = solid();
    gone.visible = false;
    const inside = solid();
    gone.add(inside);
    const label = new Sprite();
    crate.add(label);
    scene.add(level, crate, beam, gone, new DirectionalLight());
    const roles = inkRoles(scene);
    expect(roles.get(wall)).toBe('mask');
    expect(roles.get(window)).toBe('skip');
    expect(roles.get(sign)).toBe('ink');
    expect(roles.get(crate)).toBe('ink');
    expect(roles.get(beam)).toBe('skip');
    expect(roles.get(label)).toBe('skip');
    // only what is drawn is listed
    expect(roles.size).toBe(6);
    expect(roles.has(gone) || roles.has(inside)).toBe(false);
  });
});

describe("paint under a game's light", () => {
  const fragment = ShaderLib.physical.fragmentShader;
  const NAMES = ['uPaintExposure', 'uPaintHold', 'uPaintLevel', 'uPaintShade', 'uPaintShine', 'uPaintTone'];
  // what a renderer does with a material: hand it its shader as it compiles, and tell it that it is about to be drawn
  const compile = (m: Material) => {
    const shader = { uniforms: {} as Record<string, { value: number }>, vertexShader: '', fragmentShader: fragment };
    m.onBeforeCompile(shader as never, null as never);
    return shader;
  };
  const draw = (m: Material, renderer: { toneMapping: number; toneMappingExposure: number }) => (m.onBeforeRender as (...a: unknown[]) => void)(renderer);
  const materials = (root: Object3D): Material[] => {
    const all = new Set<Material>();
    root.traverse((o) => void [(o as Mesh).material ?? []].flat().forEach((m) => all.add(m)));
    return [...all];
  };

  it('leaves a character alone until it is asked, and lets go of it again', () => {
    const f = new Flexoid(PRESETS.Mechanic);
    const mats = materials(f.object);
    expect(mats.length).toBeGreaterThan(8);
    const plain = new MeshStandardMaterial().customProgramCacheKey();
    for (const m of mats) {
      expect(m.onBeforeCompile, m.name).toBe(Material.prototype.onBeforeCompile);
      expect(m.onBeforeRender, m.name).toBe(Material.prototype.onBeforeRender);
      expect(compile(m).fragmentShader, m.name).toBe(fragment);
    }
    const versions = mats.map((m) => m.version);
    const paint = new PaintHold().add(f.object);
    expect(new Set(paint.materials)).toEqual(new Set(mats));
    mats.forEach((m, i) => {
      // compiled anew, and never with the program of a material that is not held
      expect(m.version, m.name).toBe(versions[i] + 1);
      expect(m.customProgramCacheKey(), m.name).not.toBe(plain);
      expect(m.customProgramCacheKey(), m.name).toBe(mats[0].customProgramCacheKey());
      expect(Object.keys(compile(m).uniforms).sort(), m.name).toEqual(NAMES);
    });
    // asked again, as after a rebuild, it does nothing to what it holds already
    paint.add(f.object);
    expect(mats.map((m) => m.version)).toEqual(versions.map((v) => v + 1));
    expect(paint.materials.length).toBe(mats.length);

    // a change draws again only what it touches: what is kept stays held, what is thrown away is let go of and given back
    // as it was, and the new materials are held when the character is added again
    f.setPart('hat', 'beanie');
    const changed = materials(f.object);
    const kept = mats.filter((m) => changed.includes(m));
    const gone = mats.filter((m) => !changed.includes(m));
    expect(kept.length).toBeGreaterThan(8);
    expect(gone.length).toBeGreaterThan(0);
    expect(changed.length).toBeGreaterThan(kept.length);
    expect(new Set(paint.materials)).toEqual(new Set(kept));
    for (const m of gone) expect(m.onBeforeCompile, m.name).toBe(Material.prototype.onBeforeCompile);
    for (const m of changed) if (!kept.includes(m)) expect(m.customProgramCacheKey(), m.name).toBe(plain);
    const held = kept.map((m) => m.version);
    expect(new Set(paint.add(f.object).materials)).toEqual(new Set(changed));
    expect(kept.map((m) => m.version)).toEqual(held);

    // a new body draws everything again: all of it is let go of
    f.setBody({ height: 0.7 });
    expect(paint.materials).toEqual([]);
    const rebuilt = materials(f.object);
    expect(rebuilt.some((m) => changed.includes(m))).toBe(false);
    expect(new Set(paint.add(f.object).materials)).toEqual(new Set(rebuilt));
    for (const m of changed) expect(m.onBeforeCompile, m.name).toBe(Material.prototype.onBeforeCompile);

    paint.remove(f.object);
    expect(paint.materials).toEqual([]);
    rebuilt.forEach((m) => {
      expect(m.onBeforeCompile, m.name).toBe(Material.prototype.onBeforeCompile);
      expect(m.onBeforeRender, m.name).toBe(Material.prototype.onBeforeRender);
      expect(m.customProgramCacheKey(), m.name).toBe(plain);
    });
    // let go of by hand, a material is compiled anew as well
    const one = new MeshStandardMaterial();
    const v = one.version;
    paint.add(one).remove(one);
    expect(one.version).toBe(v + 2);
  });

  it("holds the paint in three's own standard shader, and leaves one it does not know as it is", () => {
    // what the added lines go by is still where three had it
    expect(fragment).toContain('vec4 diffuseColor');
    expect(fragment).toContain('ReflectedLight reflectedLight');
    expect(ShaderChunk.metalnessmap_fragment).toContain('float metalnessFactor');
    expect(ShaderChunk.roughnessmap_fragment).toContain('float roughnessFactor');
    for (const anchor of ['#include <lights_fragment_end>', '#include <aomap_fragment>', '#include <opaque_fragment>', '#include <tonemapping_fragment>']) expect(fragment.split(anchor).length, anchor).toBe(2);

    const held = heldShader(fragment);
    const at = (text: string) => {
      expect(held.split(text).length, text).toBe(2);
      return held.indexOf(text);
    };
    // the light is pulled in where it has all been added up, before anything is made of it
    expect(at('lit > 1.0 ? uPaintHold : uPaintShade')).toBeGreaterThan(at('#include <lights_fragment_end>'));
    expect(at('lit > 1.0 ? uPaintHold : uPaintShade')).toBeLessThan(at('#include <aomap_fragment>'));
    // and the tone mapping is made up for where the colour is written out, before it is mapped
    expect(at('paintUnAces(paintNeutral(gl_FragColor.rgb')).toBeGreaterThan(at('#include <opaque_fragment>'));
    expect(at('paintUnAces(paintNeutral(gl_FragColor.rgb')).toBeLessThan(at('#include <tonemapping_fragment>'));
    for (const name of NAMES) expect(held, name).toContain(`uniform float ${name};`);
    expect(held.replace(/^[\s\S]*?#define STANDARD/, '#define STANDARD').length).toBeGreaterThan(fragment.length);
    expect(heldShader(held)).toBe(held);
    const other = 'void main() { gl_FragColor = vec4(1.0); }';
    expect(heldShader(other)).toBe(other);

    // a material with a hook of its own keeps it
    const m = new MeshStandardMaterial();
    let own = 0;
    m.onBeforeCompile = (shader) => {
      own++;
      shader.fragmentShader = '// mine\n' + shader.fragmentShader;
    };
    const paint = new PaintHold().add(m);
    const shader = compile(m);
    expect(own).toBe(1);
    expect(shader.fragmentShader).toContain('// mine');
    expect(shader.fragmentShader).toContain('uPaintHold');
    // only three's standard materials are held, and each by one holder at a time
    const basic = new MeshBasicMaterial();
    const standard = new MeshStandardMaterial();
    paint.add(new Group().add(new Mesh(new BufferGeometry(), [basic, standard]), new Sprite()));
    expect(paint.materials).toEqual([m, standard]);
    expect(basic.onBeforeCompile).toBe(Material.prototype.onBeforeCompile);
    const second = new PaintHold({ hold: 0.2 }).add(m);
    expect(paint.materials).toEqual([standard]);
    expect(second.materials).toEqual([m]);
    expect(compile(m).fragmentShader.split('uniform float uPaintHold;').length).toBe(2);
    expect(own).toBe(2);
  });

  it('follows its fields, and the renderer it is drawn by', () => {
    const m = new MeshStandardMaterial();
    const paint = new PaintHold().add(m);
    const u = compile(m).uniforms;
    draw(m, { toneMapping: ACESFilmicToneMapping, toneMappingExposure: 0.7 });
    expect([u.uPaintHold.value, u.uPaintShade.value, u.uPaintLevel.value, u.uPaintShine.value]).toEqual([0.6, 0.5, 2, 0.3]);
    expect([u.uPaintTone.value, u.uPaintExposure.value]).toEqual([1, 0.7]);
    // a tone mapping it cannot undo is left to do its work
    for (const toneMapping of [NoToneMapping, NeutralToneMapping, AgXToneMapping, ReinhardToneMapping]) {
      draw(m, { toneMapping, toneMappingExposure: 1 });
      expect(u.uPaintTone.value, String(toneMapping)).toBe(0);
    }
    // a game that maps its tones in a pass of its own says so
    paint.tone = 'aces';
    paint.exposure = 1.3;
    draw(m, { toneMapping: NoToneMapping, toneMappingExposure: 1 });
    expect([u.uPaintTone.value, u.uPaintExposure.value]).toEqual([1, 1.3]);
    paint.tone = false;
    paint.level = 0.4;
    paint.shine = 1;
    draw(m, { toneMapping: ACESFilmicToneMapping, toneMappingExposure: 1 });
    expect([u.uPaintTone.value, u.uPaintLevel.value, u.uPaintShine.value]).toEqual([0, 0.4, 1]);
    // let go of, it hears no more
    paint.remove();
    paint.level = 3;
    draw(m, { toneMapping: ACESFilmicToneMapping, toneMappingExposure: 1 });
    expect(u.uPaintLevel.value).toBe(0.4);
  });

  it('pulls the light towards its level: less of a hard sun, more of the shade', () => {
    const paint = new PaintHold();
    expect(paint.shown(paint.level)).toBeCloseTo(paint.level);
    const lights = [0.02, 0.1, 0.25, 0.7, 1.3, 2, 3, 5, 9];
    lights.forEach((light, i) => {
      const shown = paint.shown(light);
      // nearer the level than the light was, on the same side of it, and in the same order
      expect(Math.abs(Math.log(shown / paint.level)), String(light)).toBeLessThanOrEqual(Math.abs(Math.log(light / paint.level)) * 0.61);
      expect(Math.sign(shown - paint.level), String(light)).toBe(Math.sign(light - paint.level));
      if (i) expect(shown, String(light)).toBeGreaterThan(paint.shown(lights[i - 1]));
    });
    // a sun side five times as bright as the shade comes out a little over twice as bright
    expect(paint.shown(1.3) / paint.shown(0.25)).toBeLessThan(2.4);
    // holding nothing changes nothing, and holding everything leaves the level whatever the light
    const none = new PaintHold({ hold: 0, shade: 0 });
    const all = new PaintHold({ hold: 1, shade: 1, level: 1.5 });
    for (const light of lights) {
      expect(none.shown(light), String(light)).toBeCloseTo(light);
      expect(all.shown(light), String(light)).toBeCloseTo(1.5);
    }
    // at night the paint stays lit unless the level comes down with the light
    expect(paint.shown(0.1)).toBeGreaterThan(0.4);
    paint.level = 0.2;
    expect(paint.shown(0.1)).toBeLessThan(0.15);
  });

  it("gives three's ACES tone mapping what it takes to show a colour as it is", () => {
    // three's own numbers, read out of its shader: a change there shows here
    const src = ShaderChunk.tonemapping_pars_fragment;
    const numbers = (from: string, to: string): number[] => {
      const start = src.indexOf(from);
      expect(start, from).toBeGreaterThan(-1);
      return src.slice(start, src.indexOf(to, start)).replace(/\/\/.*$/gm, '').match(/-?\d*\.\d+/g)!.map(Number);
    };
    const IN = numbers('ACESInputMat = mat3(', ');');
    const OUT = numbers('ACESOutputMat = mat3(', ');');
    const FIT = numbers('vec3 RRTAndODTFit', 'return a / b');
    expect([IN.length, OUT.length, FIT.length]).toEqual([9, 9, 5]);
    expect(src).toContain('color *= toneMappingExposure / 0.6;');
    // a GLSL mat3 is written in columns
    const mul = (m: number[], v: number[]) => [0, 1, 2].map((i) => m[i] * v[0] + m[3 + i] * v[1] + m[6 + i] * v[2]);
    const fit = (v: number) => (v * (v + FIT[0]) - FIT[1]) / (v * (FIT[2] * v + FIT[3]) + FIT[4]);
    const aces = (c: number[]) => mul(OUT, mul(IN, c.map((x) => x / 0.6)).map(fit));
    // what it does to a colour, left to itself: a skin tone comes out greyer than it went in
    const spread = (c: number[]) => Math.max(...c) - Math.min(...c);
    expect(spread(aces([0.8, 0.45, 0.3]))).toBeLessThan(spread([0.8, 0.45, 0.3]) * 0.75);
    for (const c of [[0, 0, 0], [0.02, 0.02, 0.02], [0.5, 0.5, 0.5], [0.8, 0.45, 0.3], [0.9, 0.2, 0.1], [0.05, 0.3, 0.6], [0.2, 0.6, 0.1], [0, 0.8, 0], [0.95, 0.9, 0.8]] as [number, number, number][]) {
      const back = aces(unAces(c));
      c.forEach((x, i) => expect(back[i], `${c} [${i}]`).toBeCloseTo(x, 3));
    }
    // paint asks for nothing a target cannot hold; only a pure colour takes less than nothing of the others, which a float target keeps
    expect(Math.min(...unAces([0.9, 0.2, 0.1]))).toBeGreaterThan(0);
    expect(Math.min(...unAces([0, 0.8, 0]))).toBeLessThan(0);
  });

  it('is no part of what is exported', async () => {
    const f = new Flexoid(PRESETS.Farmer);
    const file = async () => {
      const glb = await exportGLB(f, { animations: 'none' });
      return JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, new DataView(glb).getUint32(12, true))));
    };
    const before = await file();
    new PaintHold().add(f.object);
    expect(await file()).toEqual(before);
  });
});

describe('a tube swept along a path', () => {
  const v = (x: number, y: number, z = 0) => new Vector3(x, y, z), arch = (n: number, from: number, to: number, lean = 0) => Array.from({ length: n + 1 }, (_, i) => { const a = from + ((to - from) * i) / n; return v(Math.cos(a), Math.sin(a), lean * Math.sin(a * 2)); });
  const paths: [string, Vector3[], boolean][] = [
    ['the bail of a pail', arch(12, 0, Math.PI), false],
    ['a bail that leans', arch(12, 0, Math.PI, 0.2), false],
    ['a stick that leans one way and then the other', [v(0, 0), v(0.1, 1), v(0, 2), v(-0.1, 3)], false],
    ['straight up, and then away', [v(0, 0), v(0, 1), v(0, 2), v(0, 2.8, 0.6), v(0.4, 3.2, 1.2)], false],
    ['a cross bar', [v(-1, 0), v(0, 0), v(1, 0)], false],
    ['a ring that stands', arch(16, 0, Math.PI * 2 * (15 / 16)).slice(0, 16), true],
    ['a ring that lies', arch(16, 0, Math.PI * 2 * (15 / 16)).slice(0, 16).map((p) => v(p.x, 0, p.y)), true],
  ];
  for (const [what, pts, closed] of paths)
    it(`is as thick between two rows as at them: ${what}`, () => {
      // (a row that is turned half round against the last one wrings the wall between them to a thread, which stood in every pail's bail for a month)
      const b = new MeshBuilder(), r = 0.05, cols = 8, sink = b.sink('x');
      sweep(sink, pts, r, rigid('Hips'), { cols, closed });
      const P = sink.pos, at = (row: number, j: number) => new Vector3().fromArray(P as unknown as number[], (row * (cols + 1) + j) * 3), rows = P.length / 3 / (cols + 1); // (the seam is there twice)
      for (let i = 0; i + 1 < rows; i++) {
        const mid = pts[i % pts.length].clone().add(pts[(i + 1) % pts.length]).multiplyScalar(0.5);
        for (let j = 0; j < cols; j++) expect(at(i, j).add(at(i + 1, j)).multiplyScalar(0.5).distanceTo(mid), `row ${i}, corner ${j}`).toBeGreaterThan(r * 0.68);
      }
    });
});

describe('catalogue', () => {
  it('has parts in every slot', () => {
    for (const slot of SLOTS) expect(listParts(slot).length, slot).toBeGreaterThan(1);
  });

  // (twenty parts to a test: a slot that keeps growing would otherwise outgrow the time a test has)
  const RUN = 20;
  for (const slot of SLOTS) for (let from = 0, all = listParts(slot); from < all.length; from += RUN) {
    it(`every ${slot} builds a valid mesh, on the usual body and on an extreme one${all.length > RUN ? ` (${from + 1} to ${Math.min(all.length, from + RUN)})` : ''}`, () => {
      // every part on the default body, and on one of the others in turn: between them the parts of a slot see every body
      const others = Object.keys(BODIES).filter((b) => b !== 'default');
      for (const [j, part] of all.slice(from, from + RUN).entries()) {
        const i = from + j;
        for (const [bodyName, body] of [['default', BODIES.default], [others[i % others.length], BODIES[others[i % others.length]]]] as const) {
          // a false limb is worn where a limb is gone
          const missing = slot === 'falseleg' ? { leg: 'L' as const } : slot === 'falsehand' ? { hand: 'R' as const } : undefined;
          const f = new Flexoid({ body, parts: { [slot]: part.id }, missing });
          check(f, `${slot}/${part.id} on ${bodyName}`);
          expect(f.getMeshes(slot).length, `${slot}/${part.id} on ${bodyName} produced geometry`).toBeGreaterThan(0);
          f.dispose();
        }
      }
    });
  }

  it('builds at low and high detail', () => {
    for (const detail of [0.6, 1.6]) {
      const f = new Flexoid({ ...PRESETS.Knight, detail });
      check(f, `detail ${detail}`);
      f.dispose();
    }
  });
});

describe('names', () => {
  it('gives every part of a slot and every thing an id of its own', async () => {
    // a second part under an id replaces the first without a word (the registry is a map, and a module read again
    // must be able to say its parts again), so it is the sources that are counted
    const { readdirSync, readFileSync } = await import('node:fs');
    const twice = (dir: string, re: RegExp) => {
      const seen = new Map<string, string>(), out: string[] = [];
      for (const file of readdirSync(dir).filter((f) => f.endsWith('.ts'))) {
        for (const m of readFileSync(`${dir}/${file}`, 'utf8').matchAll(re)) {
          const key = m.slice(1).reverse().join(' ');
          if (seen.has(key)) out.push(`${key}: ${seen.get(key)} and ${file}`);
          seen.set(key, file);
        }
      }
      return out;
    };
    expect(twice('src/parts', /^(?:registerPart|register)\(\{\r?\n  id: '(\w+)',\r?\n  slot: '(\w+)'/gm)).toEqual([]);
    expect(twice('src/props', /^reg\(\{\r?\n  id: '(\w+)'/gm)).toEqual([]);
  });
});
