// The shapes of three.js r187 that Flexoid uses: a box, a cylinder, a plane, an outline drawn out into a solid, and a curve
// through points. What they work out is worked out as three.js does, step for step (scripts/dev/three-check.ts); options
// nobody here gives are left out. three.js is under the MIT licence, © 2010-2026 three.js authors: native/three/LICENSE.
// @ts-expect-error (a file of plain JavaScript, without types)
import earcut from '../../node_modules/three/src/extras/lib/earcut.js';
import { BufferAttribute, BufferGeometry } from './geometry';
import { Vector2, Vector3 } from './math';

function filled(g: BufferGeometry, indices: number[] | null, position: number[], normal: number[] | null, uv: number[]): void {
  if (indices) g.setIndex(indices);
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  if (normal) g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
}

export class BoxGeometry extends BufferGeometry {
  constructor(width: number = 1, height: number = 1, depth: number = 1) {
    super();
    const indices: number[] = [], vertices: number[] = [], normals: number[] = [], uvs: number[] = [];
    // (a side is told by which axis runs along it, which up it, and which way it looks: 0 x, 1 y, 2 z)
    const side = (u: number, v: number, w: number, udir: number, vdir: number, wide: number, high: number, deep: number): void => {
      const first = vertices.length / 3, p = [0, 0, 0];
      for (let iy = 0; iy < 2; iy++) for (let ix = 0; ix < 2; ix++) {
        p[u] = (ix * wide - wide / 2) * udir, p[v] = (iy * high - high / 2) * vdir, p[w] = deep / 2;
        vertices.push(p[0], p[1], p[2]);
        p[u] = 0, p[v] = 0, p[w] = deep > 0 ? 1 : -1;
        normals.push(p[0], p[1], p[2]);
        uvs.push(ix, 1 - iy);
      }
      indices.push(first, first + 2, first + 1, first + 2, first + 3, first + 1);
    };
    side(2, 1, 0, -1, -1, depth, height, width);
    side(2, 1, 0, 1, -1, depth, height, -width);
    side(0, 2, 1, 1, 1, width, depth, height);
    side(0, 2, 1, 1, -1, width, depth, -height);
    side(0, 1, 2, 1, -1, width, height, depth);
    side(0, 1, 2, -1, -1, width, height, -depth);
    filled(this, indices, vertices, normals, uvs);
  }
}

export class PlaneGeometry extends BufferGeometry {
  constructor(width: number = 1, height: number = 1) {
    super();
    const vertices: number[] = [], normals: number[] = [], uvs: number[] = [];
    for (let iy = 0; iy < 2; iy++) for (let ix = 0; ix < 2; ix++) {
      const x = ix * width - width / 2, y = iy * height - height / 2;
      vertices.push(x, -y, 0), normals.push(0, 0, 1), uvs.push(ix, 1 - iy);
    }
    filled(this, [0, 2, 1, 2, 3, 1], vertices, normals, uvs);
  }
}

export class CylinderGeometry extends BufferGeometry {
  constructor(radiusTop: number = 1, radiusBottom: number = 1, height: number = 1, radialSegments: number = 32, heightSegments: number = 1) {
    super();
    radialSegments = Math.floor(radialSegments), heightSegments = Math.floor(heightSegments);
    const indices: number[] = [], vertices: number[] = [], normals: number[] = [], uvs: number[] = [], half = height / 2, normal = new Vector3(), slope = (radiusBottom - radiusTop) / height, row = radialSegments + 1;
    for (let y = 0; y <= heightSegments; y++) {
      const v = y / heightSegments, radius = v * (radiusBottom - radiusTop) + radiusTop;
      for (let x = 0; x <= radialSegments; x++) {
        const u = x / radialSegments, theta = u * (Math.PI * 2) + 0, sin = Math.sin(theta), cos = Math.cos(theta);
        vertices.push(radius * sin, -v * height + half, radius * cos);
        normal.set(sin, slope, cos).normalize();
        normals.push(normal.x, normal.y, normal.z);
        uvs.push(u, 1 - v);
      }
    }
    for (let x = 0; x < radialSegments; x++) for (let y = 0; y < heightSegments; y++) {
      const a = y * row + x, b = a + row, c = b + 1, d = a + 1;
      if (radiusTop > 0 || y !== 0) indices.push(a, b, d);
      if (radiusBottom > 0 || y !== heightSegments - 1) indices.push(b, c, d);
    }
    const cap = (radius: number, sign: number): void => {
      const centre = vertices.length / 3, rim = centre + radialSegments;
      for (let x = 1; x <= radialSegments; x++) vertices.push(0, half * sign, 0), normals.push(0, sign, 0), uvs.push(0.5, 0.5);
      for (let x = 0; x <= radialSegments; x++) {
        const u = x / radialSegments, theta = u * (Math.PI * 2) + 0, cos = Math.cos(theta), sin = Math.sin(theta);
        vertices.push(radius * sin, half * sign, radius * cos), normals.push(0, sign, 0), uvs.push(cos * 0.5 + 0.5, sin * 0.5 * sign + 0.5);
      }
      for (let x = 0; x < radialSegments; x++) {
        if (sign > 0) indices.push(rim + x, rim + x + 1, centre + x);
        else indices.push(rim + x + 1, rim + x, centre + x);
      }
    };
    if (radiusTop > 0) cap(radiusTop, 1);
    if (radiusBottom > 0) cap(radiusBottom, -1);
    filled(this, indices, vertices, normals, uvs);
  }
}

/** An outline of straight lines. (three.js has curves in it as well; nobody here draws one.) */
export class Path {
  constructor(public corners: Vector2[] = []) {}
  getPoints(): Vector2[] {
    const points: Vector2[] = [];
    let last: Vector2 | null = null;
    for (let i = 1; i < this.corners.length; i++) {
      const v1 = this.corners[i - 1], v2 = this.corners[i];
      // (the ends of a line as three.js works them out: a nought may lose its minus)
      for (const p of [new Vector2((v2.x - v1.x) * 0 + v1.x, (v2.y - v1.y) * 0 + v1.y), new Vector2(v2.x, v2.y)]) {
        if (last !== null && last.x === p.x && last.y === p.y) continue;
        points.push(p), (last = p);
      }
    }
    return points;
  }
}
export class Shape extends Path { holes: Path[] = []; }

function clockwise(contour: Vector2[]): boolean {
  let a = 0;
  for (let p = contour.length - 1, q = 0; q < contour.length; p = q++) a += contour[p].x * contour[q].y - contour[q].x * contour[p].y;
  return a * 0.5 < 0;
}
function dropDoubleEnd(points: Vector2[]): void {
  const l = points.length;
  if (l > 2 && points[l - 1].x === points[0].x && points[l - 1].y === points[0].y) points.pop();
}
function triangulate(contour: Vector2[], holes: Vector2[][]): number[] {
  const flat: number[] = [], starts: number[] = [];
  dropDoubleEnd(contour);
  for (const p of contour) flat.push(p.x, p.y);
  let at = contour.length;
  for (const h of holes) dropDoubleEnd(h);
  for (const h of holes) { starts.push(at), (at += h.length); for (const p of h) flat.push(p.x, p.y); }
  return earcut(flat, starts, 2) as number[];
}
function mergeOverlappingPoints(points: Vector2[]): void {
  const THRESHOLD = 1e-10;
  const THRESHOLD_SQ = THRESHOLD * THRESHOLD;
  let prevPos = points[0];
  for (let i = 1; i <= points.length; i ++) {
    const currentIndex = i % points.length;
    const currentPos = points[currentIndex];
    const dx = currentPos.x - prevPos.x;
    const dy = currentPos.y - prevPos.y;
    const distSq = dx * dx + dy * dy;
    const scalingFactorSqrt = Math.max(
      Math.abs(currentPos.x),
      Math.abs(currentPos.y),
      Math.abs(prevPos.x),
      Math.abs(prevPos.y)
    );
    const thresholdSqScaled = THRESHOLD_SQ * scalingFactorSqrt * scalingFactorSqrt;
    if (distSq <= thresholdSqScaled) {
      points.splice(currentIndex, 1);
      i --;
      continue;
    }
    prevPos = currentPos;
  }
}

function getBevelVec(inPt: Vector2, inPrev: Vector2, inNext: Vector2): Vector2 {
  let v_trans_x: number, v_trans_y: number, shrink_by: number;
  const v_prev_x = inPt.x - inPrev.x,
    v_prev_y = inPt.y - inPrev.y;
  const v_next_x = inNext.x - inPt.x,
    v_next_y = inNext.y - inPt.y;
  const v_prev_lensq = (v_prev_x * v_prev_x + v_prev_y * v_prev_y);
  const collinear0 = (v_prev_x * v_next_y - v_prev_y * v_next_x);
  if (Math.abs(collinear0) > Number.EPSILON) {
    const v_prev_len = Math.sqrt(v_prev_lensq);
    const v_next_len = Math.sqrt(v_next_x * v_next_x + v_next_y * v_next_y);
    const ptPrevShift_x = (inPrev.x - v_prev_y / v_prev_len);
    const ptPrevShift_y = (inPrev.y + v_prev_x / v_prev_len);
    const ptNextShift_x = (inNext.x - v_next_y / v_next_len);
    const ptNextShift_y = (inNext.y + v_next_x / v_next_len);
    const sf = ((ptNextShift_x - ptPrevShift_x) * v_next_y -
        (ptNextShift_y - ptPrevShift_y) * v_next_x) /
      (v_prev_x * v_next_y - v_prev_y * v_next_x);
    v_trans_x = (ptPrevShift_x + v_prev_x * sf - inPt.x);
    v_trans_y = (ptPrevShift_y + v_prev_y * sf - inPt.y);
    const v_trans_lensq = (v_trans_x * v_trans_x + v_trans_y * v_trans_y);
    if (v_trans_lensq <= 2) {
      return new Vector2(v_trans_x, v_trans_y);
    } else {
      shrink_by = Math.sqrt(v_trans_lensq / 2);
    }
  } else {
    let direction_eq = false; // assumes: opposite
    if (v_prev_x > Number.EPSILON) {
      if (v_next_x > Number.EPSILON) {
        direction_eq = true;
      }
    } else {
      if (v_prev_x < -Number.EPSILON) {
        if (v_next_x < -Number.EPSILON) {
          direction_eq = true;
        }
      } else {
        if (Math.sign(v_prev_y) === Math.sign(v_next_y)) {
          direction_eq = true;
        }
      }
    }
    if (direction_eq) {
      v_trans_x = -v_prev_y;
      v_trans_y = v_prev_x;
      shrink_by = Math.sqrt(v_prev_lensq);
    } else {
      v_trans_x = v_prev_x;
      v_trans_y = v_prev_y;
      shrink_by = Math.sqrt(v_prev_lensq / 2);
    }
  }
  return new Vector2(v_trans_x / shrink_by, v_trans_y / shrink_by);
}

const movements = (outline: Vector2[]): Vector2[] => outline.map((p, i) => getBevelVec(p, outline[(i + outline.length - 1) % outline.length], outline[(i + 1) % outline.length]));

export interface ExtrudeOptions { depth?: number; bevelEnabled?: boolean; bevelThickness?: number; bevelSize?: number; bevelOffset?: number; bevelSegments?: number; curveSegments?: number }
export class ExtrudeGeometry extends BufferGeometry {
  constructor(shape: Shape, options: ExtrudeOptions = {}) {
    super();
    const depth = options.depth ?? 1, bevelled = options.bevelEnabled ?? true, thick = bevelled ? options.bevelThickness ?? 0.2 : 0, size = bevelled ? options.bevelSize ?? thick - 0.1 : 0, offset = bevelled ? options.bevelOffset ?? 0 : 0, rings = bevelled ? options.bevelSegments ?? 3 : 0;
    let contour = shape.getPoints();
    const holes = shape.holes.map((h) => h.getPoints());
    if (!clockwise(contour)) {
      contour = contour.reverse();
      for (let h = 0; h < holes.length; h++) if (clockwise(holes[h])) holes[h] = holes[h].reverse();
    }
    mergeOverlappingPoints(contour);
    for (const h of holes) mergeOverlappingPoints(h);
    const vertices: Vector2[] = [...contour], moves = movements(contour);
    for (const h of holes) vertices.push(...h), moves.push(...movements(h));
    const moved = (i: number, by: number): Vector2 => new Vector2(vertices[i].x + moves[i].x * by, vertices[i].y + moves[i].y * by);
    const count = vertices.length, held: number[] = [], position: number[] = [], uv: number[] = [];
    const ring = (b: number): { z: number; by: number } => { const t = b / rings; return { z: thick * Math.cos((t * Math.PI) / 2), by: size * Math.sin((t * Math.PI) / 2) + offset }; };
    let faces: number[];
    if (rings === 0) faces = triangulate(contour, holes);
    else {
      const inner: Vector2[][] = [];
      for (let b = 0; b < rings; b++) {
        const { z, by } = ring(b);
        for (let i = 0; i < count; i++) { const p = moved(i, by); held.push(p.x, p.y, -z); }
        if (b === 0) { let at = 0; for (const o of [contour, ...holes]) inner.push(o.map((_, i) => moved(at + i, by))), (at += o.length); }
      }
      faces = triangulate(inner[0], inner.slice(1));
    }
    for (const z of [0, depth]) for (let i = 0; i < count; i++) { const p = bevelled ? moved(i, size + offset) : vertices[i]; held.push(p.x, p.y, z); }
    for (let b = rings - 1; b >= 0; b--) { const { z, by } = ring(b); for (let i = 0; i < count; i++) { const p = moved(i, by); held.push(p.x, p.y, depth + z); } }
    const vertex = (i: number): void => { position.push(held[i * 3], held[i * 3 + 1], held[i * 3 + 2]); };
    const lid = (a: number, b: number, c: number): void => { for (const i of [a, b, c]) vertex(i), uv.push(held[i * 3], held[i * 3 + 1]); };
    const last = count * (1 + rings * 2);
    for (let i = 0; i < faces.length; i += 3) lid(faces[i + 2], faces[i + 1], faces[i]);
    for (let i = 0; i < faces.length; i += 3) lid(faces[i] + last, faces[i + 1] + last, faces[i + 2] + last);
    let from = 0;
    for (const outline of [contour, ...holes]) {
      for (let i = outline.length - 1; i >= 0; i--) {
        const k = i === 0 ? outline.length - 1 : i - 1;
        for (let s = 0; s < 1 + rings * 2; s++) {
          const a = from + i + count * s, b = from + k + count * s, c = b + count, d = a + count, along = Math.abs(held[a * 3 + 1] - held[b * 3 + 1]) < Math.abs(held[a * 3] - held[b * 3]) ? 0 : 1;
          for (const v of [a, b, d, b, c, d]) vertex(v), uv.push(held[v * 3 + along], 1 - held[v * 3 + 2]);
        }
      }
      from += outline.length;
    }
    filled(this, null, position, null, uv);
    this.computeVertexNormals();
  }
}

const _before = new Vector3(), _after = new Vector3();
/** A curve through points, open or closed, that neither loops nor has a cusp ('centripetal'), or the plain one with a tension. */
export class CatmullRomCurve3 {
  constructor(public points: Vector3[] = [], public closed: boolean = false, public curveType: 'centripetal' | 'chordal' | 'catmullrom' = 'centripetal', public tension: number = 0.5) {}
  getPoint(t: number, point: Vector3 = new Vector3()): Vector3 {
    const { points } = this, l = points.length, p = (l - (this.closed ? 0 : 1)) * t;
    let at = Math.floor(p), weight = p - at;
    if (this.closed) at += at > 0 ? 0 : (Math.floor(Math.abs(at) / l) + 1) * l;
    else if (weight === 0 && at === l - 1) (at = l - 2), (weight = 1);
    const p0 = this.closed || at > 0 ? points[(at - 1) % l] : _before.subVectors(points[0], points[1]).add(points[0]), p1 = points[at % l], p2 = points[(at + 1) % l];
    const p3 = this.closed || at + 2 < l ? points[(at + 2) % l] : _after.subVectors(points[l - 1], points[l - 2]).add(points[l - 1]);
    let dt0 = 0, dt1 = 0, dt2 = 0;
    if (this.curveType !== 'catmullrom') {
      const pow = this.curveType === 'chordal' ? 0.5 : 0.25;
      dt0 = Math.pow(p0.distanceToSquared(p1), pow), dt1 = Math.pow(p1.distanceToSquared(p2), pow), dt2 = Math.pow(p2.distanceToSquared(p3), pow);
      if (dt1 < 1e-4) dt1 = 1;
      if (dt0 < 1e-4) dt0 = dt1;
      if (dt2 < 1e-4) dt2 = dt1;
    }
    const along = (x0: number, x1: number, x2: number, x3: number): number => {
      let t1: number, t2: number;
      if (this.curveType === 'catmullrom') (t1 = this.tension * (x2 - x0)), (t2 = this.tension * (x3 - x1));
      else {
        t1 = (x1 - x0) / dt0 - (x2 - x0) / (dt0 + dt1) + (x2 - x1) / dt1;
        t2 = (x2 - x1) / dt1 - (x3 - x1) / (dt1 + dt2) + (x3 - x2) / dt2;
        t1 *= dt1, t2 *= dt1;
      }
      const w2 = weight * weight, w3 = w2 * weight;
      return x1 + t1 * weight + (-3 * x1 + 3 * x2 - 2 * t1 - t2) * w2 + (2 * x1 - 2 * x2 + t1 + t2) * w3;
    };
    return point.set(along(p0.x, p1.x, p2.x, p3.x), along(p0.y, p1.y, p2.y, p3.y), along(p0.z, p1.z, p2.z, p3.z));
  }
  /** How long it is, by two hundred straight pieces. */
  getLength(): number {
    let sum = 0, last = this.getPoint(0);
    for (let p = 1; p <= 200; p++) { const now = this.getPoint(p / 200); sum += now.distanceTo(last), (last = now); }
    return sum;
  }
  getPoints(divisions: number = 5): Vector3[] { const out: Vector3[] = []; for (let d = 0; d <= divisions; d++) out.push(this.getPoint(d / divisions)); return out; }
  getTangent(t: number, tangent: Vector3 = new Vector3()): Vector3 {
    const a = this.getPoint(Math.max(0, t - 0.0001)), b = this.getPoint(Math.min(1, t + 0.0001));
    return tangent.copy(b).sub(a).normalize();
  }
}
