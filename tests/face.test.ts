import { describe, expect, it } from 'vitest';
import { SkinnedMesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import '../src/node';
import { PRESETS, SPEECH_PACE, speechOf } from '../src/index';
import { CLIP_INFO, ClipName, exportGLB, Expression, EXPRESSION_FAMILIES, EXPRESSIONS, EYE_SHAPES, FACE_NAMES, FACE_SHAPES, FACES, faceAt, FaceTrack, Flexoid, FlexoidConfig, GAZE, GLANCES } from '../src/index';

/** The same file with its pictures left out of the JSON: Node decodes none, and three's loader would stop at the first. */
function noPictures(glb: ArrayBuffer): ArrayBuffer {
  const n = new DataView(glb).getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, n)));
  for (const key of ['images', 'textures', 'samplers']) delete json[key];
  for (const m of json.materials ?? []) {
    for (const key of ['normalTexture', 'occlusionTexture', 'emissiveTexture']) delete m[key];
    for (const key of ['baseColorTexture', 'metallicRoughnessTexture']) delete m.pbrMetallicRoughness?.[key];
  }
  let text = JSON.stringify(json);
  while (text.length % 4) text += ' ';
  const head = new TextEncoder().encode(text), rest = new Uint8Array(glb, 20 + n);
  const out = new Uint8Array(20 + head.length + rest.length), view = new DataView(out.buffer);
  out.set(new Uint8Array(glb, 0, 20));
  view.setUint32(8, out.length, true);
  view.setUint32(12, head.length, true);
  out.set(head, 20);
  out.set(rest, 20 + head.length);
  return out.buffer;
}

const shape = (m: SkinnedMesh, name: string) => m.geometry.morphAttributes.position![m.morphTargetDictionary![name]].array as Float32Array;
const part = (f: Flexoid, name: string) => f.getMeshes('body').find((m) => m.name === name)!;
const mm = (f: Flexoid) => (f.rig.dims.hh / 0.235) * f.rig.K * 0.001;

describe('expressions', () => {
  it('are mixes of the shapes a face has, no two the same', () => {
    expect(EXPRESSIONS.neutral).toEqual({});
    for (const name of FACE_NAMES)
      for (const [shape, by] of Object.entries(EXPRESSIONS[name])) {
        expect(FACE_SHAPES, name).toContain(shape);
        expect(shape.startsWith('look'), `${name}: where the eyes go is not part of a face`).toBe(false);
        expect(by, `${name}: ${shape}`).toBeGreaterThan(0);
        expect(by, `${name}: ${shape}`).toBeLessThanOrEqual(1);
      }
    const mix = (n: (typeof FACE_NAMES)[number]) => JSON.stringify(Object.entries(EXPRESSIONS[n]).sort());
    expect(new Set(FACE_NAMES.map(mix)).size).toBe(FACE_NAMES.length);
  });

  it('have names a file can hold, and each its one family', () => {
    for (const name of FACE_NAMES) expect(name, 'lower case, and short of sixteen bytes').toMatch(/^[a-z]{1,15}$/);
    const listed = Object.values(EXPRESSION_FAMILIES).flat();
    expect(listed).toEqual(FACE_NAMES);
    for (const [family, names] of Object.entries(EXPRESSION_FAMILIES)) expect(names.length, family).toBeGreaterThan(2);
    // where the eyes go under one is a place eyes can go
    for (const [name, g] of Object.entries(GLANCES)) {
      expect(FACE_NAMES, name).toContain(name);
      for (const v of g.look ?? []) expect(Math.abs(v), name).toBeLessThanOrEqual(1);
      expect(g.hold ?? 0.75, name).toBeGreaterThan(0);
      expect(g.hold ?? 0.75, name).toBeLessThanOrEqual(1);
      expect(g.dart ?? 1, name).toBeGreaterThanOrEqual(0);
      expect(g.blinks ?? 1, name).toBeGreaterThanOrEqual(0);
    }
  });

  it('smile with the cheeks: they come up and out, and the corners of the mouth level off', () => {
    for (const config of [{}, { features: 'fine', frame: 'feminine' }, { features: 'heavy' }, { age: 'child' }] as FlexoidConfig[]) {
      const f = new Flexoid(config, { faceResolution: 64 }), face = f.expression, what = JSON.stringify(config);
      const u = mm(f), head = part(f, 'body_head'), g = (f as any).headGrid, s = shape(head, 'smile'), normals = head.geometry.morphAttributes.normal!;
      // of the grid: a vertex of the mesh, by row and by the column nearest a place across the face
      const vertex = (i: number, x: number) => {
        let best = 0, d = Infinity;
        for (let j = 0; j < g.cols; j++) if (Math.abs(g.ang[j]) < 90 && Math.abs(g.X[i * g.cols + j] - x) < d) (d = Math.abs(g.X[i * g.cols + j] - x)), (best = j);
        return g.base + i * (g.cols + 1) + best;
      };
      const w = g.mouth.w, corner = vertex(g.row.lineU, w), middle = vertex(g.row.lineU, 0);
      expect(s[corner * 3 + 1] / u, `${what}: a corner up, mm`).toBeGreaterThan(3);
      expect(s[corner * 3 + 1] / u, `${what}: and no hook, mm`).toBeLessThan(9);
      expect(s[corner * 3] / u, `${what}: and out, mm`).toBeGreaterThan(2);
      expect(s[middle * 3 + 1], `${what}: the middle less`).toBeLessThan(0.6 * s[corner * 3 + 1]);
      // the ball of the cheek, between the mouth and the eye: out of the face by more than anything beside the mouth
      let ball = 0;
      for (let i = g.row.base; i < g.row.eyeLo; i++) for (let j = 0; j < g.cols; j++) if (Math.abs(g.ang[j]) < 90) ball = Math.max(ball, s[(g.base + i * (g.cols + 1) + j) * 3 + 2]);
      expect(ball / u, `${what}: the cheek comes forward, mm`).toBeGreaterThan(3);
      // and it is lit as it stands
      expect(normals.map((a) => a.name), what).toEqual(head.geometry.morphAttributes.position!.map((a) => a.name));
      expect(Math.max(...(normals.find((a) => a.name === 'smile')!.array as Float32Array)), what).toBeGreaterThan(0.1);
      // blown out, the cheeks stand to the side
      const puff = shape(head, 'puff');
      expect(Math.max(...puff.filter((_, i) => i % 3 === 0)) / u, `${what}: puffed, mm`).toBeGreaterThan(5);
      void face;
      f.dispose();
    }
  });

  it('have a mouth with an inside: shut it is one line, and open the upper teeth stay with the skull and the lower go with the jaw', () => {
    const f = new Flexoid({}, { faceResolution: 64 });
    void f.expression;
    const u = mm(f), head = part(f, 'body_head'), g = (f as any).headGrid, at = head.geometry.getAttribute('position'), open = shape(head, 'mouthOpen');
    const v = (row: number, j: number) => g.base + row * (g.cols + 1) + j, mid = g.cols / 2;
    let past = 0;
    for (let j = 0; j < g.cols; j++) {
      if (Math.abs(g.ang[j]) >= 90) continue;
      if (Math.abs(g.X[g.row.lineM * g.cols + j]) < g.mouth.w) {
        expect(at.getY(v(g.row.lineU, j)) - at.getY(v(g.row.lineL, j)), 'shut lips meet').toBeCloseTo(0, 6);
        for (let i = g.row.lineL + 1; i < g.row.lineU; i++) expect(at.getZ(v(i, j)), 'and the mouth is behind them').toBeLessThanOrEqual(at.getZ(v(g.row.lineU, j)) + 1e-6);
      } else {
        // (past the corners those rows are skin, one above the other: out of order they would lie folded, and show as a slit)
        past++;
        for (let i = g.row.lineL; i < g.row.lineU; i++) for (const k of [0, 1]) expect(at.getY(v(i + 1, j)) + k * open[v(i + 1, j) * 3 + 1] - at.getY(v(i, j)) - k * open[v(i, j) * 3 + 1], `row ${i}, column ${j}`).toBeGreaterThan(-1e-7);
      }
    }
    expect(past).toBeGreaterThan(20);
    expect(Math.abs(open[v(g.row.bitU, mid) * 3 + 1]) / u, 'the upper teeth, mm').toBeLessThan(0.1);
    expect(-open[v(g.row.bitL, mid) * 3 + 1] / u, 'the lower teeth, mm').toBeGreaterThan(9);
    f.dispose();
  });

  it('give way to words: lips that meet for an m or a b meet, whatever the face holds them at', () => {
    const f = new Flexoid({}, { faceResolution: 64 }), face = f.expression;
    face.blinking = face.wandering = face.acting = false;
    face.face = 'laugh';
    face.settle();
    const wide = face.shown.shapes.mouthOpen, seen: number[] = [];
    expect(face.shown.shapes.bare, 'a laugh shows its teeth').toBeGreaterThan(0.4);
    for (let t = 0, end = face.say('Mama, a bomb, a map'); t < end; t += 1 / 60) face.update(1 / 60), seen.push(face.shown.shapes.mouthOpen);
    expect(Math.min(...seen) / wide, 'shut for the m').toBeLessThan(0.35);
    expect(Math.max(...seen.slice(20)) / wide, 'and open for the a').toBeGreaterThan(0.6);
    for (let t = 0; t < 2; t += 1 / 60) face.update(1 / 60);
    expect(face.shown.shapes.mouthOpen, 'then the laugh again').toBeCloseTo(wide, 2);
    // a smile that reaches the eyes
    face.face = 'smile';
    face.settle();
    expect(face.shown.shapes.squint).toBeGreaterThan(0.1);
    f.dispose();
  });

  it('are worn on the side of the face: a brow cocked, a corner up, one eye shut, the eyes aside', () => {
    const f = new Flexoid({}, { faceResolution: 64 });
    const face = f.expression, u = mm(f), head = part(f, 'body_head'), at = head.geometry.getAttribute('position');
    face.blinking = face.wandering = face.acting = false;
    // the shapes of one side move that side: the character's left is +X
    const reach = (name: string, left: boolean, axis = 1) => {
      const s = shape(head, name);
      let most = 0;
      for (let i = 0; i < at.count; i++) if (at.getX(i) > 0 === left && Math.abs(at.getX(i)) > 4 * u) most = Math.max(most, axis < 0 ? Math.hypot(s[i * 3], s[i * 3 + 1], s[i * 3 + 2]) : s[i * 3 + axis]);
      return most / u;
    };
    expect(reach('browLeft', true), 'a brow cocked goes up, millimetres').toBeGreaterThan(4);
    expect(reach('browLeft', false), 'and the other one does not').toBeLessThan(0.5);
    expect(reach('browRight', false)).toBeGreaterThan(4);
    expect(reach('smirkLeft', true), 'a corner of the mouth up').toBeGreaterThan(4);
    expect(reach('smirkLeft', false)).toBeLessThan(1.5);
    expect(reach('winkLeft', false, -1), 'a wink is one eye').toBeLessThan(0.2);
    expect(reach('winkLeft', true, -1)).toBeGreaterThan(3);
    expect(reach('winkRight', true, -1)).toBeLessThan(0.2);

    const wear = (name: (typeof FACE_NAMES)[number], side: 'L' | 'R' = 'L') => {
      face.face = name;
      face.side = side;
      face.settle();
      return face.shown;
    };
    expect(wear('wink').shapes.winkLeft).toBe(1);
    expect(face.shown.shapes.winkRight).toBe(0);
    expect(face.shown.shapes.smirkLeft).toBeCloseTo(EXPRESSIONS.wink.smirkLeft, 5);
    // a face of the other side: the same wink, with the other eye
    expect(wear('wink', 'R').shapes.winkRight).toBe(1);
    expect(face.shown.shapes.winkLeft).toBe(0);
    expect(face.shown.shapes.smirkRight).toBeCloseTo(EXPRESSIONS.wink.smirkLeft, 5);
    expect(face.shown.shapes.browLeft, 'the brow that was the right one').toBeCloseTo(EXPRESSIONS.wink.browRight, 5);
    // lids that are shut are shut once: a wink under a blink lets go
    face.eyes = 1;
    face.settle();
    expect(face.shown.shapes.blink).toBe(1);
    expect(face.shown.shapes.winkRight).toBe(0);
    face.eyes = 0;

    // eyes that an expression sends off: down in shame, aside when it would rather not say, to the face's own side
    expect(wear('ashamed').look.y).toBeCloseTo(GLANCES.ashamed!.look![1], 3);
    expect(wear('evasive').look.x).toBeCloseTo(GLANCES.evasive!.look![0], 3);
    expect(wear('evasive', 'R').look.x).toBeCloseTo(-GLANCES.evasive!.look![0], 3);
    // less of the expression, less of the look
    face.amount = 0.5;
    expect(wear('ashamed').look.y).toBeCloseTo(0.5 * GLANCES.ashamed!.look![1], 3);
    face.amount = 1;
    // not where the eyes are kept on a point, nor where it is not wanted
    f.play('TPose', { fade: 0 });
    f.update(0);
    f.object.updateMatrixWorld(true);
    face.lookAt(f.getBone('Head').localToWorld(face.eyeAt.clone()).add(new Vector3(0, 0, 1)));
    expect(Math.abs(wear('ashamed').look.y)).toBeLessThan(0.01);
    face.lookAt(null);
    face.glancing = false;
    expect(Math.abs(wear('ashamed').look.y)).toBeLessThan(0.01);
    face.glancing = true;

    // and they come back now and then to whoever is there
    const live = new Expression(f.object, 5);
    live.blinking = false;
    live.face = 'evasive';
    let away = 0, here = 0;
    for (let i = 0; i < 60 * 40; i++) {
      live.update(1 / 60);
      if (live.shown.look.x > 0.45) away++;
      else if (live.shown.look.x < 0.3) here++;
    }
    expect(away, 'mostly away').toBeGreaterThan(here);
    expect(here, 'and back at times').toBeGreaterThan(60);
    f.dispose();
  });

  it('keep the iris in front of the white wherever the eyes look, and the lids off the ball however they narrow', () => {
    for (const config of [{}, { body: { eyeSize: 1.3, eyeSpacing: 1.15 } }, { face: { eyes: 'narrow' as const }, body: { eyeSize: 0.75 } }]) {
      const f = new Flexoid(config, { faceResolution: 64 });
      const face = f.expression;
      face.blinking = face.wandering = face.acting = false;
      const what = JSON.stringify(config), u = mm(f), K = f.rig.K, g = (f as any).headGrid;
      const R = g.eye.radius * K, centre = (x: number): Vector3 => (x > 0 ? g.eye.centreL : g.eye.centreR).clone().multiplyScalar(K);
      const eye = part(f, 'body_eye'), at = eye.geometry.getAttribute('position');
      const turn = EYE_SHAPES.map((n) => shape(eye, n));
      const iris: number[] = [], white: number[] = [];
      for (let i = 0; i < at.count; i++) (turn.some((s) => s[i * 3] || s[i * 3 + 1] || s[i * 3 + 2]) ? iris : white).push(i);
      expect(iris.length, `${what}: points of the iris`).toBeGreaterThan(40);
      expect(white.length, `${what}: points of the white`).toBeGreaterThan(40);
      const p = new Vector3(), w = new Vector3(), C = new Vector3();
      // (a shape is a straight line, a turning eye goes round: half-way the iris is a little inside the ball, and the white is under that)
      for (const [x, y, tight] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0.5, 0, 0], [-0.5, 0.5, 0], [-0.5, -0.5, 0], [1, 1, 0], [-1, -1, 1], [0.5, -0.5, 1], [-0.75, -0.5, 1], [1, 0, 1], [0, 0, 1]]) {
        // as the driver has them: a look, and an iris drawn small that turns with the eye
        face.look.x = x;
        face.look.y = y;
        face.shapes.irisSmall = tight;
        face.settle();
        const by = EYE_SHAPES.map((n) => face.shown.shapes[n]);
        for (const i of iris) {
          p.fromBufferAttribute(at, i);
          C.copy(centre(p.x));
          for (let k = 0; k < by.length; k++) p.x += turn[k][i * 3] * by[k], (p.y += turn[k][i * 3 + 1] * by[k]), (p.z += turn[k][i * 3 + 2] * by[k]);
          const d = p.distanceTo(C);
          // (not proud of the ball either: a lid's edge lies a tenth of a millimetre over it)
          expect((d - R) / u, `${what}: the iris stays on the ball at ${x}, ${y}, small ${tight}, mm`).toBeLessThan(0.08);
          // the white straight under it
          let best = -1, under = 0;
          for (const j of white) {
            w.fromBufferAttribute(at, j).sub(C);
            const along = (w.x * (p.x - C.x) + w.y * (p.y - C.y) + w.z * (p.z - C.z)) / (w.length() * d);
            if (along > best) (best = along), (under = w.length());
          }
          expect((d - under) / u, `${what}: the iris over the white at ${x}, ${y}, small ${tight}, mm`).toBeGreaterThan(0.12);
        }
      }
      // lids that narrow or widen go round the ball as lids that shut do, also on their way to shutting
      const head = part(f, 'body_head'), pos = head.geometry.getAttribute('position');
      const blink = shape(head, 'blink'), squint = shape(head, 'squint'), wide = shape(head, 'wide');
      const q = new Vector3();
      for (let i = 0; i < pos.count; i++) {
        if (!squint[i * 3 + 1] && !wide[i * 3 + 1] && !squint[i * 3 + 2] && !wide[i * 3 + 2]) continue;
        p.fromBufferAttribute(pos, i);
        C.copy(centre(p.x));
        // (the skin of a lid, that is: the under side of its edge is turned in onto the ball, and the dark is behind it)
        if (p.distanceTo(C) < R + 0.2 * u) continue;
        // (as the driver mixes them: what narrows or widens lets go as the lids shut)
        for (const [b, s, o] of [[0, 1, 0], [0, 0.5, 0], [0, 0, 1], [0, 0, 0.5], [0.3, 1, 0], [0.6, 1, 0], [0.5, 0, 1], [0.3, 0.6, 0.4]]) {
          q.fromBufferAttribute(pos, i);
          for (let k = 0; k < 3; k++) q.setComponent(k, q.getComponent(k) + blink[i * 3 + k] * b + squint[i * 3 + k] * s * (1 - b) + wide[i * 3 + k] * o * (1 - b));
          expect(q.distanceTo(C) / u, `${what}: lid clear of the eyeball at blink ${b}, squint ${s}, wide ${o}`).toBeGreaterThan(R / u - 0.05);
        }
      }
      f.dispose();
    }
  });
});

describe('the face a clip asks for', () => {
  it('is said for every clip: looks of a face in order, at moments the clip has, and more than one', () => {
    const names = Object.keys(CLIP_INFO) as ClipName[];
    expect(Object.keys(FACES).sort()).toEqual([...names].sort());
    const asked = new Set<string>();
    for (const name of names) {
      const info = CLIP_INFO[name], track = info.face!;
      expect(track, name).toBeDefined();
      const rounds = track.rounds ?? 1, len = info.duration * rounds;
      expect(Number.isInteger(rounds) && rounds >= 1, `${name}: whole rounds`).toBe(true);
      if (rounds > 1) expect(info.loop, `${name}: only a loop goes round`).toBe(true);
      expect(track.keys.length, name).toBeGreaterThan(0);
      track.keys.forEach((k, i) => {
        expect(FACE_NAMES, name).toContain(k.face);
        asked.add(k.face);
        expect(k.t, `${name}: key ${i} in the clip`).toBeGreaterThanOrEqual(0);
        expect(k.t, `${name}: key ${i} in the clip`).toBeLessThan(len);
        // each look is there long enough to be seen
        if (i) expect(k.t - track.keys[i - 1].t, `${name}: key ${i} after the one before`).toBeGreaterThan(0.05);
        if (k.amount !== undefined) expect(k.amount > 0 && k.amount <= 1, `${name}: amount`).toBe(true);
        if (k.look) for (const v of k.look) expect(Math.abs(v), `${name}: look`).toBeLessThanOrEqual(1);
        if (k.dart !== undefined) expect(k.dart >= 0 && k.dart <= 3, `${name}: dart`).toBe(true);
        if (k.ease !== undefined) expect(k.ease > 0 && k.ease <= 1.5, `${name}: ease`).toBe(true);
      });
      // a face is not one look held: it changes as the clip goes
      if (name !== 'TPose') expect(new Set(track.keys.map((k) => k.face)).size, `${name}: different looks`).toBeGreaterThan(1);
      // no key says again what the one before it said (in a loop the last runs on into the first)
      const said = (k: (typeof track.keys)[number]) => JSON.stringify({ ...k, t: 0, blink: false });
      track.keys.forEach((k, i) => (i || (info.loop && track.keys.length > 1)) && expect(said(k), `${name}: key ${i} says something new`).not.toBe(said(track.keys[(i || track.keys.length) - 1])));
    }
    // (the clips wear a part of the table: the rest is a story's, to ask for by name)
    expect(asked.size).toBeGreaterThan(40);
    // a blow's face is on at the blow, a wince at the moment of being struck
    const punch = CLIP_INFO.Punch, hit = punch.marks!.find((m) => m.kind === 'strike')!.t;
    expect(faceAt(punch.face, hit, false)!.face).toBe('effort');
    expect(faceAt(punch.face, 0, false)!.face).toBe('focus');
    expect(faceAt(CLIP_INFO.Hit.face, 0, false)!.face).toBe('wince');
    // a walk's face takes ten rounds of the walk
    expect(CLIP_INFO.Walk.face!.rounds).toBe(10);
    expect(faceAt(CLIP_INFO.Walk.face, 2.6 * CLIP_INFO.Walk.duration)!.look![0]).toBeGreaterThan(0.5);
  });

  it('goes with the baked clip, the other way round in a mirrored one', () => {
    const f = new Flexoid({}, { faceResolution: 64 });
    const clip = f.getClip('PocketTake', false), other = f.getClip('PocketTake', true);
    expect(clip.userData.face).toEqual(CLIP_INFO.PocketTake.face);
    const down = (c: typeof clip) => (c.userData.face as FaceTrack).keys.find((k) => k.look && k.look[1] < -0.9)!.look!;
    // the right hand goes to the right pocket, and the eyes with it; the left-handed way, to the left
    expect(down(clip)[0]).toBeLessThan(0);
    expect(down(other)[0]).toBe(-down(clip)[0]);
    expect(down(other)[1]).toBe(down(clip)[1]);
    f.dispose();
  });

  it('is worn as the clip plays, eased, and that of a loop over its rounds', () => {
    const f = new Flexoid({}, { faceResolution: 64 });
    const face = f.expression;
    face.blinking = face.wandering = false;
    f.play('Punch', { fade: 0 });
    const strike = CLIP_INFO.Punch.marks!.find((m) => m.kind === 'strike')!.t;
    let t = 0;
    const until = (to: number) => {
      for (; t < to - 1e-6; t += 1 / 60) f.update(1 / 60);
    };
    until(0.08);
    expect(face.shown.shapes.stretch, 'set: not yet').toBeLessThan(0.1);
    expect(face.shown.shapes.browDown, 'set: the brows are down').toBeGreaterThan(0.2);
    until(strike + 0.05);
    expect(face.shown.shapes.stretch, 'the blow: teeth set').toBeGreaterThan(0.6);
    expect(part(f, 'body_head').morphTargetInfluences![part(f, 'body_head').morphTargetDictionary!.stretch]).toBe(face.shown.shapes.stretch);
    until(CLIP_INFO.Punch.duration + 0.5);
    expect(face.shown.shapes.stretch, 'after: let go').toBeLessThan(0.1);
    // told not to act, the face is its own again
    face.acting = false;
    f.play('Laugh', { fade: 0 });
    for (let i = 0; i < 60; i++) f.update(1 / 60);
    expect(Math.max(...Object.values(face.shown.shapes))).toBeLessThan(0.02);
    // one expression held goes before the clip's, and a mood is what the face rests in
    face.acting = true;
    face.face = 'angry';
    for (let i = 0; i < 60; i++) f.update(1 / 60);
    expect(face.shown.shapes.browDown).toBeGreaterThan(0.95);
    expect(face.shown.shapes.smile).toBeLessThan(0.05);
    face.face = null;
    face.mood = 'sad';
    f.play('TPose', { fade: 0 });
    for (let i = 0; i < 90; i++) f.update(1 / 60);
    expect(face.shown.shapes.browSad).toBeCloseTo(EXPRESSIONS.sad.browSad, 2);
    f.dispose();

    // a loop whose face takes three rounds
    const g = new Flexoid({}, { faceResolution: 64 });
    const own = new Expression(g.object, 5);
    own.blinking = own.wandering = false;
    const clip = { duration: 1, userData: { face: { rounds: 3, keys: [{ t: 0, face: 'smile' }, { t: 1.5, face: 'angry' }, { t: 2.5, face: 'neutral', blink: true }] } satisfies FaceTrack } };
    const seen: string[] = [], lids: number[] = [];
    for (let i = 0; i < 6 * 60; i++) {
      own.act(clip, (i / 60) % 1);
      own.update(1 / 60);
      seen.push(own.shown.shapes.browDown > 0.5 ? 'angry' : own.shown.shapes.smile > 0.4 ? 'smile' : '-');
      lids.push(own.shown.eyes);
    }
    const at = (s: number) => seen[Math.round(s * 60)];
    expect([at(1.2), at(2.2), at(2.95), at(3.6), at(5.2)]).toEqual(['smile', 'angry', '-', 'smile', 'angry']);
    // the key that asks for a blink gets one as it begins
    expect(Math.max(...lids.slice(0, 150))).toBe(0);
    expect(Math.max(...lids.slice(150, 170))).toBe(1);
    // and where everyone has to see the same, the round is said
    own.act(clip, 0.7, true, 1);
    own.settle();
    expect(own.shown.shapes.browDown).toBeCloseTo(EXPRESSIONS.angry.browDown, 5);
    own.act(clip, 0.7, true, 3);
    own.settle();
    expect(own.shown.shapes.smile).toBeCloseTo(EXPRESSIONS.smile.smile, 5);
    g.dispose();
  });

  it('comes back out of an exported file, for the same driver', async () => {
    const f = new Flexoid({}, { faceResolution: 64 });
    const glb = await exportGLB(f, { animations: ['Punch', 'Walk'], face: true });
    const gltf = await new GLTFLoader().parseAsync(noPictures(glb), '');
    const punch = gltf.animations.find((a) => a.name === 'Punch')!;
    expect(punch.userData.face).toEqual(CLIP_INFO.Punch.face);
    expect((gltf.animations.find((a) => a.name === 'Walk')!.userData.face as FaceTrack).rounds).toBe(10);
    expect(Expression.has(gltf.scene)).toBe(true);
    const face = new Expression(gltf.scene, 2);
    face.blinking = face.wandering = false;
    face.act(punch, CLIP_INFO.Punch.marks!.find((m) => m.kind === 'strike')!.t, false);
    face.settle();
    expect(face.shown.shapes.stretch).toBeCloseTo(EXPRESSIONS.effort.stretch, 5);
    const head = gltf.scene.getObjectByName('body_head') as SkinnedMesh;
    expect(head.morphTargetInfluences![head.morphTargetDictionary!.stretch]).toBeCloseTo(EXPRESSIONS.effort.stretch, 5);
    f.dispose();
  });
});

describe('eyes that look', () => {
  it('go to a point of the scene as far as they turn, let go past that, and leave a clip its own look', () => {
    const f = new Flexoid({}, { faceResolution: 64 });
    const face = f.expression;
    face.blinking = face.wandering = face.acting = false;
    f.play('TPose', { fade: 0 });
    f.update(0);
    f.object.updateMatrixWorld(true);
    const eyes = f.getBone('Head').localToWorld(face.eyeAt.clone());
    // (the eyes are in the head, in front of its joint and above it)
    expect(eyes.y).toBeGreaterThan(f.getBone('Head').getWorldPosition(new Vector3()).y + 0.04 * f.rig.K);
    const look = (x: number, y: number, firm = false) => {
      face.lookAt(eyes.clone().add(new Vector3(x, y, 1)), firm);
      for (let i = 0; i < 30; i++) face.update(1 / 60);
      return face.shown;
    };
    // to the character's own left, which is +X
    const side = Math.atan(0.3) / GAZE.side;
    expect(look(0.3, 0).look.x).toBeCloseTo(side, 2);
    expect(face.shown.shapes.lookLeft).toBeCloseTo(side, 2);
    expect(face.shown.shapes.lookRight).toBe(0);
    expect(look(-0.3, 0).shapes.lookRight).toBeCloseTo(side, 2);
    expect(look(0, 0.15).shapes.lookUp).toBeCloseTo(Math.atan(0.15) / GAZE.up, 2);
    expect(look(0, -0.2).shapes.lookDown).toBeCloseTo(Math.atan(0.2) / GAZE.down, 2);
    // lids go with the eyes: down with a look down, up with a look up
    expect(face.shown.shapes.blink).toBeGreaterThan(0.15);
    expect(look(0, 0.15).shapes.wide).toBeGreaterThan(0.15);
    // behind the shoulder: they give up, and look ahead
    expect(Math.abs(look(2, 0).look.x)).toBeLessThan(0.01);
    // not taken up again at the very edge, but well inside it
    expect(Math.abs(look(Math.tan(1.3 * GAZE.side), 0).look.x)).toBeLessThan(0.01);
    expect(look(0.2, 0).look.x).toBeGreaterThan(0.4);
    face.lookAt(null);
    for (let i = 0; i < 30; i++) face.update(1 / 60);
    expect(Math.abs(face.shown.look.x)).toBeLessThan(0.01);
    // told where to look without a point
    face.look.x = -0.5;
    face.look.y = 0.25;
    for (let i = 0; i < 30; i++) face.update(1 / 60);
    expect(face.shown.shapes.lookRight).toBeCloseTo(0.5, 3);
    expect(face.shown.shapes.lookUp).toBeCloseTo(0.25, 3);
    face.look.x = face.look.y = 0;

    // a clip that sends the eyes somewhere has them, unless the point is to be held whatever plays
    face.acting = true;
    const clip = { duration: 2, userData: { face: { keys: [{ t: 0, face: 'calm', look: [-0.8, 0] }] } satisfies FaceTrack } };
    face.act(clip, 0.5);
    expect(look(0.3, 0).look.x).toBeCloseTo(-0.8, 2);
    expect(look(0.3, 0, true).look.x).toBeCloseTo(side, 2);
    f.dispose();
  });

  it('move about by themselves in small jumps, and rest between them', () => {
    const f = new Flexoid({}, { faceResolution: 64 });
    void f.expression;
    const face = new Expression(f.object, 11);
    face.blinking = false;
    const xs: number[] = [], ys: number[] = [];
    for (let i = 0; i < 40 * 60; i++) {
      face.update(1 / 60);
      xs.push(face.shown.look.x);
      ys.push(face.shown.look.y);
    }
    expect(Math.max(...xs.map(Math.abs))).toBeLessThanOrEqual(1);
    expect(Math.max(...xs.map(Math.abs)), 'they go somewhere').toBeGreaterThan(0.2);
    expect(Math.max(...ys.map(Math.abs)), 'less up and down than sideways').toBeLessThan(Math.max(...xs.map(Math.abs)));
    const moving = xs.filter((x, i) => i && Math.hypot(x - xs[i - 1], ys[i] - ys[i - 1]) > 0.004).length;
    expect(moving / xs.length, 'at rest most of the time').toBeLessThan(0.25);
    // a jump is quick: begun and over within a tenth of a second
    const starts = xs.filter((x, i) => i > 1 && Math.hypot(x - xs[i - 1], ys[i] - ys[i - 1]) > 0.02 && Math.hypot(xs[i - 1] - xs[i - 2], ys[i - 1] - ys[i - 2]) <= 0.004).length;
    expect(starts, 'jumps in forty seconds').toBeGreaterThan(8);
    expect(starts).toBeLessThan(70);
    // with the lids shut nothing narrows or widens them
    face.wandering = false;
    face.shapes.squint = 1;
    face.shapes.wide = 1;
    face.eyes = 1;
    face.settle();
    expect([face.shown.shapes.blink, face.shown.shapes.squint, face.shown.shapes.wide]).toEqual([1, 0, 0]);
    // another person's eyes go elsewhere
    const other = new Expression(f.object, 12);
    other.blinking = false;
    const theirs: number[] = [];
    for (let i = 0; i < 10 * 60; i++) other.update(1 / 60), theirs.push(other.shown.look.x);
    expect(theirs).not.toEqual(xs.slice(0, 600));
    f.dispose();
  });
});

describe('a line said', () => {
  it('a text is the sounds that are heard, with rests where it stops', () => {
    const { sounds, length } = speechOf('Oh no, Bob.');
    // o (the h after it is breath), a rest, n o, a longer rest, b o b
    expect(sounds.map((s) => (s.open > 0.5 && s.round > 0.5 ? 'o' : s.open ? 'c' : s.round ? 'm' : '_')).join('')).toBe('oc_co_mom');
    expect(length).toBeCloseTo(sounds.reduce((sum, s) => sum + s.len, 0), 9);
    expect(sounds[5].len).toBeGreaterThan(sounds[2].len);
    expect(speechOf('(sighs) [aside]').sounds).toEqual([]);
    expect(speechOf('…').sounds).toEqual([]);
    expect(speechOf('Mm').sounds).toHaveLength(1);
    expect(speechOf('Élan').sounds[0]).toMatchObject(speechOf('e').sounds[0]);
    // letters that are written together for one sound are said as one: a hush with the lips forward, the tongue at the teeth, a long vowel
    for (const [two, one] of [['sh', 's'], ['th', 't'], ['oo', 'o'], ['ee', 'e']]) {
      expect(speechOf(two).sounds, two).toHaveLength(1);
      expect(speechOf(two).sounds[0], two).not.toMatchObject(speechOf(one).sounds[0]);
    }
    expect(speechOf('sh').sounds[0].round).toBeGreaterThan(0.4);
    expect(speechOf('oo').sounds[0].len).toBeGreaterThan(speechOf('o').sounds[0].len);
    expect(speechOf('station').sounds).toHaveLength(speechOf('stasun').sounds.length);
  });

  it('the mouth makes the shapes of the words for as long as they take, and rests', () => {
    const f = new Flexoid(PRESETS.Scrapper), e = f.expression;
    e.wandering = e.blinking = e.acting = false;
    const run = (seconds: number) => {
      const rows: { t: number; open: number; round: number; wide: number }[] = [];
      for (let t = 0; t < seconds; t += 1 / 60) (e.update(1 / 60), rows.push({ t, open: e.shown.shapes.mouthOpen, round: e.shown.shapes.pucker, wide: e.shown.shapes.stretch }));
      return rows;
    };
    const most = (rows: ReturnType<typeof run>, k: 'open' | 'round' | 'wide') => Math.max(...rows.map((r) => r[k]));
    const text = 'Oh no, you too.', len = e.say(text);
    expect(len).toBeCloseTo(speechOf(text).length * SPEECH_PACE, 9);
    expect(e.speaking).toBe(true);
    const said = run(len);
    expect(most(said, 'open')).toBeGreaterThan(0.3);
    expect(most(said, 'round')).toBeGreaterThan(0.5);
    // shut at the comma, between two openings
    const comma = said.filter((r) => r.t > 0.35 * len && r.t < 0.6 * len);
    expect(Math.min(...comma.map((r) => r.open))).toBeLessThan(0.05);
    const after = run(0.4);
    expect(e.speaking).toBe(false);
    expect(after[after.length - 1].open).toBeLessThan(0.01);
    expect(after[after.length - 1].round).toBeLessThan(0.01);
    // a line with no round sound in it rounds nothing, and is wide where an e is
    e.say('He said, eh.');
    const flat = run(1.2);
    expect(most(flat, 'round')).toBeLessThan(0.1);
    expect(most(flat, 'wide')).toBeGreaterThan(0.15);
    // the time can be given, and a line broken off
    expect(e.say('Hello there', 3)).toBe(3);
    expect(e.say('')).toBe(0);
    expect(e.speaking).toBe(false);
    f.dispose();
  });
});
