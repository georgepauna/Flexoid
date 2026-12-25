// three.js is under the MIT licence, © 2010-2026 three.js authors: native/src/three/LICENSE.
#include "shapes.h"

#include <deque>
#include <span>

namespace fx {

namespace {

/** Lists of doubles as they are gathered, which become a geometry at the end. */
struct Filled {
  List<int> indices;
  Doubles vertices, normals, uvs;
  int count() const { return static_cast<int>(vertices.size() / 3); }
  void vertex(double x, double y, double z, double nx, double ny, double nz, double u, double v) {
    vertices.insert(vertices.end(), {x, y, z});
    normals.insert(normals.end(), {nx, ny, nz});
    uvs.insert(uvs.end(), {u, v});
  }
  Geometry geometry() const {
    Geometry g;
    if (!indices.empty()) g.setIndex(indices);
    g.position.assign(vertices.begin(), vertices.end());
    g.normal.assign(normals.begin(), normals.end());
    g.uv.assign(uvs.begin(), uvs.end());
    return g;
  }
};

}  // namespace

Geometry boxGeometry(double width, double height, double depth) {
  Filled f;
  // (a side is told by which axis runs along it, which up it, and which way it looks: 0 x, 1 y, 2 z)
  const auto side = [&](int u, int v, int w, double udir, double vdir, double wide, double high, double deep) {
    const int first = f.count();
    for (int iy = 0; iy < 2; iy++) for (int ix = 0; ix < 2; ix++) {
      V3 p{}, n{};
      p[u] = (ix * wide - wide / 2) * udir, p[v] = (iy * high - high / 2) * vdir, p[w] = deep / 2;
      n[w] = deep > 0 ? 1 : -1;
      f.vertex(p[0], p[1], p[2], n[0], n[1], n[2], ix, 1 - iy);
    }
    f.indices.insert(f.indices.end(), {first, first + 2, first + 1, first + 2, first + 3, first + 1});
  };
  side(2, 1, 0, -1, -1, depth, height, width);
  side(2, 1, 0, 1, -1, depth, height, -width);
  side(0, 2, 1, 1, 1, width, depth, height);
  side(0, 2, 1, 1, -1, width, depth, -height);
  side(0, 1, 2, 1, -1, width, height, depth);
  side(0, 1, 2, -1, -1, width, height, -depth);
  return f.geometry();
}

Geometry planeGeometry(double width, double height) {
  Filled f;
  for (int iy = 0; iy < 2; iy++) for (int ix = 0; ix < 2; ix++) {
    const double x = ix * width - width / 2, y = iy * height - height / 2;
    f.vertex(x, -y, 0, 0, 0, 1, ix, 1 - iy);
  }
  f.indices = {0, 2, 1, 2, 3, 1};
  return f.geometry();
}

Geometry cylinderGeometry(double radiusTop, double radiusBottom, double height, int radialSegments, int heightSegments) {
  Filled f;
  const double half = height / 2, slope = (radiusBottom - radiusTop) / height;
  const int row = radialSegments + 1;
  for (int y = 0; y <= heightSegments; y++) {
    const double v = double(y) / heightSegments, radius = v * (radiusBottom - radiusTop) + radiusTop;
    for (int x = 0; x <= radialSegments; x++) {
      const double u = double(x) / radialSegments, theta = u * (PI * 2) + 0, s = sin(theta), c = cos(theta);
      Vec3 normal(s, slope, c);
      normal.normalize();
      f.vertex(radius * s, -v * height + half, radius * c, normal.x, normal.y, normal.z, u, 1 - v);
    }
  }
  for (int x = 0; x < radialSegments; x++) for (int y = 0; y < heightSegments; y++) {
    const int a = y * row + x, b = a + row, c = b + 1, d = a + 1;
    if (radiusTop > 0 || y != 0) f.indices.insert(f.indices.end(), {a, b, d});
    if (radiusBottom > 0 || y != heightSegments - 1) f.indices.insert(f.indices.end(), {b, c, d});
  }
  const auto cap = [&](double radius, double sign) {
    const int centre = f.count(), rim = centre + radialSegments;
    for (int x = 1; x <= radialSegments; x++) f.vertex(0, half * sign, 0, 0, sign, 0, 0.5, 0.5);
    for (int x = 0; x <= radialSegments; x++) {
      const double u = double(x) / radialSegments, theta = u * (PI * 2) + 0, c = cos(theta), s = sin(theta);
      f.vertex(radius * s, half * sign, radius * c, 0, sign, 0, c * 0.5 + 0.5, s * 0.5 * sign + 0.5);
    }
    for (int x = 0; x < radialSegments; x++) {
      if (sign > 0) f.indices.insert(f.indices.end(), {rim + x, rim + x + 1, centre + x});
      else f.indices.insert(f.indices.end(), {rim + x + 1, rim + x, centre + x});
    }
  };
  if (radiusTop > 0) cap(radiusTop, 1);
  if (radiusBottom > 0) cap(radiusBottom, -1);
  return f.geometry();
}

List<Vec2> Path::getPoints() const {
  List<Vec2> points;
  for (size_t i = 1; i < corners.size(); i++) {
    const Vec2 &v1 = corners[i - 1], &v2 = corners[i];
    // (the ends of a line as three.js works them out: a nought may lose its minus)
    for (const Vec2& p : {Vec2((v2.x - v1.x) * 0 + v1.x, (v2.y - v1.y) * 0 + v1.y), Vec2(v2.x, v2.y)}) {
      if (!points.empty() && points.back().x == p.x && points.back().y == p.y) continue;
      points.push_back(p);
    }
  }
  return points;
}

// Triangles that fill an outline: mapbox/earcut 3.0.2, step for step, for points of two numbers.
//
// ISC License. Copyright (c) 2024, Mapbox
//
// Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted,
// provided that the above copyright notice and this permission notice appear in all copies.
//
// THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL
// IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
// INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
// ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF
// THIS SOFTWARE.
namespace {

class Earcut {
  struct Node {
    int i;  // which vertex it is
    double x, y;
    Node *prev = nullptr, *next = nullptr;    // in the ring
    int z = 0;                                // its place on a curve that fills the plane
    Node *prevZ = nullptr, *nextZ = nullptr;  // along that
    bool steiner = false;
  };
  const Doubles& data;
  std::deque<Node> nodes;
  double minX = 0, minY = 0, invSize = 0;

 public:
  List<int> triangles;

  Earcut(const Doubles& data, const List<int>& holes) : data(data) {
    const int outerLen = holes.empty() ? static_cast<int>(data.size()) : holes[0] * 2;
    Node* outer = linkedList(0, outerLen, true);
    if (!outer || outer->next == outer->prev) return;
    if (!holes.empty()) outer = eliminateHoles(holes, outer);
    // a shape that is not too simple is looked through along the curve
    if (data.size() > 80 * 2) {
      minX = data[0], minY = data[1];
      double maxX = minX, maxY = minY;
      for (int i = 2; i < outerLen; i += 2) {
        const double x = data[i], y = data[i + 1];
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
      invSize = max(maxX - minX, maxY - minY);
      invSize = invSize != 0 ? 32767 / invSize : 0;
    }
    linked(outer, 0);
  }

 private:
  static double area(const Node* p, const Node* q, const Node* r) { return (q->y - p->y) * (r->x - q->x) - (q->x - p->x) * (r->y - q->y); }
  static bool equals(const Node* a, const Node* b) { return a->x == b->x && a->y == b->y; }
  static int sign(double v) { return v > 0 ? 1 : v < 0 ? -1 : 0; }

  double signedArea(int start, int end) const {
    double sum = 0;
    for (int i = start, j = end - 2; i < end; i += 2) {
      sum += (data[j] - data[i]) * (data[i + 1] + data[j + 1]);
      j = i;
    }
    return sum;
  }
  Node* insertNode(int i, double x, double y, Node* last) {
    nodes.push_back({i, x, y});
    Node* p = &nodes.back();
    if (!last) p->prev = p->next = p;
    else {
      p->next = last->next;
      p->prev = last;
      last->next->prev = p;
      last->next = p;
    }
    return p;
  }
  static void removeNode(Node* p) {
    p->next->prev = p->prev;
    p->prev->next = p->next;
    if (p->prevZ) p->prevZ->nextZ = p->nextZ;
    if (p->nextZ) p->nextZ->prevZ = p->prevZ;
  }
  /** A ring of these points, turning the way that is asked for. */
  Node* linkedList(int start, int end, bool clockwise) {
    Node* last = nullptr;
    if (clockwise == (signedArea(start, end) > 0)) for (int i = start; i < end; i += 2) last = insertNode(i / 2, data[i], data[i + 1], last);
    else for (int i = end - 2; i >= start; i -= 2) last = insertNode(i / 2, data[i], data[i + 1], last);
    if (last && equals(last, last->next)) {
      removeNode(last);
      last = last->next;
    }
    return last;
  }
  /** Takes out points that are double or on a straight line. */
  static Node* filterPoints(Node* start, Node* end = nullptr) {
    if (!start) return start;
    if (!end) end = start;
    Node* p = start;
    bool again;
    do {
      again = false;
      if (!p->steiner && (equals(p, p->next) || area(p->prev, p, p->next) == 0)) {
        removeNode(p);
        p = end = p->prev;
        if (p == p->next) break;
        again = true;
      } else p = p->next;
    } while (again || p != end);
    return end;
  }
  void push(const Node* a, const Node* b, const Node* c) { triangles.insert(triangles.end(), {a->i, b->i, c->i}); }

  /** Cuts one ear after another off a ring. */
  void linked(Node* ear, int pass) {
    if (!ear) return;
    if (!pass && invSize != 0) indexCurve(ear);
    Node* stop = ear;
    while (ear->prev != ear->next) {
      Node *prev = ear->prev, *next = ear->next;
      if (invSize != 0 ? isEarHashed(ear) : isEar(ear)) {
        push(prev, ear, next);
        removeNode(ear);
        // (the next corner is left out: fewer slivers)
        ear = next->next;
        stop = next->next;
        continue;
      }
      ear = next;
      // all the way round, and no ear left
      if (ear == stop) {
        if (!pass) linked(filterPoints(ear), 1);
        else if (pass == 1) linked(cureLocalIntersections(filterPoints(ear)), 2);
        else if (pass == 2) splitEarcut(ear);
        break;
      }
    }
  }

  static bool pointInTriangle(double ax, double ay, double bx, double by, double cx, double cy, double px, double py) {
    return (cx - px) * (ay - py) >= (ax - px) * (cy - py) && (ax - px) * (by - py) >= (bx - px) * (ay - py) && (bx - px) * (cy - py) >= (cx - px) * (by - py);
  }
  /** Whether a corner of the ring lies in the ear a, b, c. */
  static bool within(const Node* a, const Node* b, const Node* c, const Node* p, double x0, double y0, double x1, double y1) {
    return p->x >= x0 && p->x <= x1 && p->y >= y0 && p->y <= y1 && !(a->x == p->x && a->y == p->y) && pointInTriangle(a->x, a->y, b->x, b->y, c->x, c->y, p->x, p->y) && area(p->prev, p, p->next) >= 0;
  }
  static bool isEar(const Node* ear) {
    const Node *a = ear->prev, *b = ear, *c = ear->next;
    if (area(a, b, c) >= 0) return false;
    const double x0 = min(a->x, b->x, c->x), y0 = min(a->y, b->y, c->y), x1 = max(a->x, b->x, c->x), y1 = max(a->y, b->y, c->y);
    for (const Node* p = c->next; p != a; p = p->next) if (within(a, b, c, p, x0, y0, x1, y1)) return false;
    return true;
  }
  bool isEarHashed(const Node* ear) const {
    const Node *a = ear->prev, *b = ear, *c = ear->next;
    if (area(a, b, c) >= 0) return false;
    const double x0 = min(a->x, b->x, c->x), y0 = min(a->y, b->y, c->y), x1 = max(a->x, b->x, c->x), y1 = max(a->y, b->y, c->y);
    const int minZ = zOrder(x0, y0), maxZ = zOrder(x1, y1);
    const auto hit = [&](const Node* p) { return p != a && p != c && within(a, b, c, p, x0, y0, x1, y1); };
    const Node *p = ear->prevZ, *n = ear->nextZ;
    // both ways along the curve at once, and then whichever is left
    while (p && p->z >= minZ && n && n->z <= maxZ) {
      if (hit(p)) return false;
      p = p->prevZ;
      if (hit(n)) return false;
      n = n->nextZ;
    }
    for (; p && p->z >= minZ; p = p->prevZ) if (hit(p)) return false;
    for (; n && n->z <= maxZ; n = n->nextZ) if (hit(n)) return false;
    return true;
  }

  static bool onSegment(const Node* p, const Node* q, const Node* r) { return q->x <= max(p->x, r->x) && q->x >= min(p->x, r->x) && q->y <= max(p->y, r->y) && q->y >= min(p->y, r->y); }
  static bool intersects(const Node* p1, const Node* q1, const Node* p2, const Node* q2) {
    const int o1 = sign(area(p1, q1, p2)), o2 = sign(area(p1, q1, q2)), o3 = sign(area(p2, q2, p1)), o4 = sign(area(p2, q2, q1));
    if (o1 != o2 && o3 != o4) return true;
    if (o1 == 0 && onSegment(p1, p2, q1)) return true;
    if (o2 == 0 && onSegment(p1, q2, q1)) return true;
    if (o3 == 0 && onSegment(p2, p1, q2)) return true;
    if (o4 == 0 && onSegment(p2, q1, q2)) return true;
    return false;
  }
  static bool locallyInside(const Node* a, const Node* b) {
    return area(a->prev, a, a->next) < 0 ? area(a, b, a->next) >= 0 && area(a, a->prev, b) >= 0 : area(a, b, a->prev) < 0 || area(a, a->next, b) < 0;
  }
  static bool intersectsPolygon(const Node* a, const Node* b) {
    const Node* p = a;
    do {
      if (p->i != a->i && p->next->i != a->i && p->i != b->i && p->next->i != b->i && intersects(p, p->next, a, b)) return true;
      p = p->next;
    } while (p != a);
    return false;
  }
  static bool middleInside(const Node* a, const Node* b) {
    const Node* p = a;
    bool inside = false;
    const double px = (a->x + b->x) / 2, py = (a->y + b->y) / 2;
    do {
      if (((p->y > py) != (p->next->y > py)) && p->next->y != p->y && (px < (p->next->x - p->x) * (py - p->y) / (p->next->y - p->y) + p->x)) inside = !inside;
      p = p->next;
    } while (p != a);
    return inside;
  }
  static bool isValidDiagonal(const Node* a, const Node* b) {
    return a->next->i != b->i && a->prev->i != b->i && !intersectsPolygon(a, b) &&
           ((locallyInside(a, b) && locallyInside(b, a) && middleInside(a, b) && (area(a->prev, a, b->prev) != 0 || area(a, b->prev, b) != 0)) ||
            (equals(a, b) && area(a->prev, a, a->next) > 0 && area(b->prev, b, b->next) > 0));
  }

  Node* cureLocalIntersections(Node* start) {
    Node* p = start;
    do {
      Node *a = p->prev, *b = p->next->next;
      if (!equals(a, b) && intersects(a, p, p->next, b) && locallyInside(a, b) && locallyInside(b, a)) {
        push(a, p, b);
        removeNode(p);
        removeNode(p->next);
        p = start = b;
      }
      p = p->next;
    } while (p != start);
    return filterPoints(p);
  }
  void splitEarcut(Node* start) {
    Node* a = start;
    do {
      for (Node* b = a->next->next; b != a->prev; b = b->next) {
        if (a->i == b->i || !isValidDiagonal(a, b)) continue;
        Node* c = splitPolygon(a, b);
        a = filterPoints(a, a->next);
        c = filterPoints(c, c->next);
        linked(a, 0);
        linked(c, 0);
        return;
      }
      a = a->next;
    } while (a != start);
  }

  static Node* getLeftmost(Node* start) {
    Node *p = start, *leftmost = start;
    do {
      if (p->x < leftmost->x || (p->x == leftmost->x && p->y < leftmost->y)) leftmost = p;
      p = p->next;
    } while (p != start);
    return leftmost;
  }
  /** Joins every hole to the ring round it. */
  Node* eliminateHoles(const List<int>& holes, Node* outer) {
    List<Node*> queue;
    for (size_t i = 0; i < holes.size(); i++) {
      Node* list = linkedList(holes[i] * 2, i + 1 < holes.size() ? holes[i + 1] * 2 : static_cast<int>(data.size()), false);
      if (list == list->next) list->steiner = true;
      queue.push_back(getLeftmost(list));
    }
    std::stable_sort(queue.begin(), queue.end(), [](const Node* a, const Node* b) {
      if (a->x != b->x) return a->x < b->x;
      if (a->y != b->y) return a->y < b->y;
      return (a->next->y - a->y) / (a->next->x - a->x) < (b->next->y - b->y) / (b->next->x - b->x);
    });
    for (Node* hole : queue) outer = eliminateHole(hole, outer);
    return outer;
  }
  Node* eliminateHole(Node* hole, Node* outer) {
    Node* bridge = findHoleBridge(hole, outer);
    if (!bridge) return outer;
    Node* reverse = splitPolygon(bridge, hole);
    filterPoints(reverse, reverse->next);
    return filterPoints(bridge, bridge->next);
  }
  static bool sectorContainsSector(const Node* m, const Node* p) { return area(m->prev, m, p->prev) < 0 && area(p->next, m, m->next) < 0; }
  static Node* findHoleBridge(const Node* hole, Node* outer) {
    Node *p = outer, *m = nullptr;
    const double hx = hole->x, hy = hole->y;
    double qx = -INF;
    // what a ray to the left of the hole's leftmost point meets first
    if (equals(hole, p)) return p;
    do {
      if (equals(hole, p->next)) return p->next;
      if (hy <= p->y && hy >= p->next->y && p->next->y != p->y) {
        const double x = p->x + (hy - p->y) * (p->next->x - p->x) / (p->next->y - p->y);
        if (x <= hx && x > qx) {
          qx = x;
          m = p->x < p->next->x ? p : p->next;
          if (x == hx) return m;
        }
      }
      p = p->next;
    } while (p != outer);
    if (!m) return nullptr;
    // a corner that is in the way of the line from there to the hole takes its place, the one nearest to the ray first
    const Node* stop = m;
    const double mx = m->x, my = m->y;
    double tanMin = INF;
    p = m;
    do {
      if (hx >= p->x && p->x >= mx && hx != p->x && pointInTriangle(hy < my ? hx : qx, hy, mx, my, hy < my ? qx : hx, hy, p->x, p->y)) {
        const double tan = fx::abs(hy - p->y) / (hx - p->x);
        if (locallyInside(p, hole) && (tan < tanMin || (tan == tanMin && (p->x > m->x || (p->x == m->x && sectorContainsSector(m, p)))))) {
          m = p;
          tanMin = tan;
        }
      }
      p = p->next;
    } while (p != stop);
    return m;
  }
  /** A line from the one to the other: it parts a ring in two, or makes one of a ring and a hole. */
  Node* splitPolygon(Node* a, Node* b) {
    nodes.push_back({a->i, a->x, a->y});
    Node* a2 = &nodes.back();
    nodes.push_back({b->i, b->x, b->y});
    Node *b2 = &nodes.back(), *an = a->next, *bp = b->prev;
    a->next = b;
    b->prev = a;
    a2->next = an;
    an->prev = a2;
    b2->next = a2;
    a2->prev = b2;
    bp->next = b2;
    b2->prev = bp;
    return b2;
  }

  int zOrder(double px, double py) const {
    const auto spread = [](int32_t v) {
      v = (v | (v << 8)) & 0x00FF00FF;
      v = (v | (v << 4)) & 0x0F0F0F0F;
      v = (v | (v << 2)) & 0x33333333;
      return (v | (v << 1)) & 0x55555555;
    };
    return spread(toInt((px - minX) * invSize)) | (spread(toInt((py - minY) * invSize)) << 1);
  }
  void indexCurve(Node* start) const {
    Node* p = start;
    do {
      if (p->z == 0) p->z = zOrder(p->x, p->y);
      p->prevZ = p->prev;
      p->nextZ = p->next;
      p = p->next;
    } while (p != start);
    p->prevZ->nextZ = nullptr;
    p->prevZ = nullptr;
    sortLinked(p);
  }
  /** Simon Tatham's merge sort of a linked list. */
  static void sortLinked(Node* list) {
    int numMerges, inSize = 1;
    do {
      Node *p = list, *tail = nullptr;
      list = nullptr;
      numMerges = 0;
      while (p) {
        numMerges++;
        Node* q = p;
        int pSize = 0;
        for (int i = 0; i < inSize; i++) {
          pSize++;
          q = q->nextZ;
          if (!q) break;
        }
        int qSize = inSize;
        while (pSize > 0 || (qSize > 0 && q)) {
          Node* e;
          if (pSize != 0 && (qSize == 0 || !q || p->z <= q->z)) e = p, p = p->nextZ, pSize--;
          else e = q, q = q->nextZ, qSize--;
          if (tail) tail->nextZ = e;
          else list = e;
          e->prevZ = tail;
          tail = e;
        }
        p = q;
      }
      tail->nextZ = nullptr;
      inSize *= 2;
    } while (numMerges > 1);
  }
};

}  // namespace

List<int> earcut(const Doubles& data, const List<int>& holes) { return std::move(Earcut(data, holes).triangles); }

namespace {

bool clockwise(const List<Vec2>& contour) {
  double a = 0;
  for (size_t p = contour.size() - 1, q = 0; q < contour.size(); p = q++) a += contour[p].x * contour[q].y - contour[q].x * contour[p].y;
  return a * 0.5 < 0;
}
void dropDoubleEnd(List<Vec2>& points) {
  if (points.size() > 2 && points.back().x == points[0].x && points.back().y == points[0].y) points.pop_back();
}
/** (An outline that ends where it began loses that point here, for whoever goes on with it as well.) */
List<int> triangulate(List<Vec2>& contour, std::span<List<Vec2>> holes) {
  Doubles flat;
  List<int> starts;
  dropDoubleEnd(contour);
  for (const Vec2& p : contour) flat.insert(flat.end(), {p.x, p.y});
  int at = static_cast<int>(contour.size());
  for (List<Vec2>& h : holes) {
    dropDoubleEnd(h);
    starts.push_back(at), at += static_cast<int>(h.size());
    for (const Vec2& p : h) flat.insert(flat.end(), {p.x, p.y});
  }
  return earcut(flat, starts);
}
void mergeOverlappingPoints(List<Vec2>& points) {
  constexpr double THRESHOLD = 1e-10, THRESHOLD_SQ = THRESHOLD * THRESHOLD;
  Vec2 prev = points[0];
  for (int i = 1; i <= static_cast<int>(points.size()); i++) {
    const int at = i % static_cast<int>(points.size());
    const Vec2 now = points[at];
    const double dx = now.x - prev.x, dy = now.y - prev.y, distSq = dx * dx + dy * dy;
    const double scale = max(abs(now.x), abs(now.y), abs(prev.x), abs(prev.y));
    if (distSq <= THRESHOLD_SQ * scale * scale) {
      points.erase(points.begin() + at);
      i--;
      continue;
    }
    prev = now;
  }
}

/** Which way a corner goes, and how far, as the outline is drawn in or out by one. */
Vec2 getBevelVec(const Vec2& in, const Vec2& prev, const Vec2& next) {
  constexpr double EPSILON = std::numeric_limits<double>::epsilon();
  double x, y, shrink;
  const double px = in.x - prev.x, py = in.y - prev.y, nx = next.x - in.x, ny = next.y - in.y, lensq = px * px + py * py;
  if (abs(px * ny - py * nx) > EPSILON) {
    const double pl = sqrt(lensq), nl = sqrt(nx * nx + ny * ny);
    const double psx = prev.x - py / pl, psy = prev.y + px / pl, nsx = next.x - ny / nl, nsy = next.y + nx / nl;
    const double sf = ((nsx - psx) * ny - (nsy - psy) * nx) / (px * ny - py * nx);
    x = psx + px * sf - in.x;
    y = psy + py * sf - in.y;
    const double far = x * x + y * y;
    if (far <= 2) return Vec2(x, y);
    shrink = sqrt(far / 2);
  } else {
    // (a corner on a straight line, or one that turns back)
    const bool same = px > EPSILON ? nx > EPSILON : px < -EPSILON ? nx < -EPSILON : fx::sign(py) == fx::sign(ny);
    x = same ? -py : px;
    y = same ? px : py;
    shrink = same ? sqrt(lensq) : sqrt(lensq / 2);
  }
  return Vec2(x / shrink, y / shrink);
}

}  // namespace

Geometry extrudeGeometry(const Shape& shape, const ExtrudeOptions& o) {
  const bool bevelled = o.bevelEnabled;
  const double depth = o.depth, thick = bevelled ? o.bevelThickness : 0, size = bevelled ? o.bevelSize.value_or(thick - 0.1) : 0, offset = bevelled ? o.bevelOffset : 0;
  const int rings = bevelled ? o.bevelSegments : 0;
  // the outline first, then the holes
  List<List<Vec2>> outlines{shape.getPoints()};
  for (const Path& h : shape.holes) outlines.push_back(h.getPoints());
  if (!clockwise(outlines[0])) {
    std::reverse(outlines[0].begin(), outlines[0].end());
    for (size_t h = 1; h < outlines.size(); h++) if (clockwise(outlines[h])) std::reverse(outlines[h].begin(), outlines[h].end());
  }
  List<Vec2> vertices, moves;
  for (List<Vec2>& of : outlines) {
    mergeOverlappingPoints(of);
    const size_t n = of.size();
    for (size_t i = 0; i < n; i++) vertices.push_back(of[i]), moves.push_back(getBevelVec(of[i], of[(i + n - 1) % n], of[(i + 1) % n]));
  }
  const auto moved = [&](int i, double by) { return Vec2(vertices[i].x + moves[i].x * by, vertices[i].y + moves[i].y * by); };
  const int count = static_cast<int>(vertices.size());
  Doubles held, position, uv;
  const auto hold = [&](const Vec2& p, double z) { held.insert(held.end(), {p.x, p.y, z}); };
  struct Lift { double z, by; };
  const auto ring = [&](int b) { const double t = double(b) / rings; return Lift{thick * cos((t * PI) / 2), size * sin((t * PI) / 2) + offset}; };
  List<int> faces;
  if (rings == 0) faces = triangulate(outlines[0], std::span(outlines).subspan(1));
  else {
    List<List<Vec2>> inner;
    for (int b = 0; b < rings; b++) {
      const auto [z, by] = ring(b);
      for (int i = 0; i < count; i++) hold(moved(i, by), -z);
      if (b) continue;
      int at = 0;
      for (const List<Vec2>& of : outlines) {
        List<Vec2>& in = inner.emplace_back();
        for (size_t i = 0; i < of.size(); i++) in.push_back(moved(at++, by));
      }
    }
    faces = triangulate(inner[0], std::span(inner).subspan(1));
  }
  for (const double z : {0.0, depth}) for (int i = 0; i < count; i++) hold(bevelled ? moved(i, size + offset) : vertices[i], z);
  for (int b = rings - 1; b >= 0; b--) {
    const auto [z, by] = ring(b);
    for (int i = 0; i < count; i++) hold(moved(i, by), depth + z);
  }
  const auto vertex = [&](int i) { position.insert(position.end(), {held[i * 3], held[i * 3 + 1], held[i * 3 + 2]}); };
  const auto lid = [&](int a, int b, int c) { for (const int i : {a, b, c}) vertex(i), uv.insert(uv.end(), {held[i * 3], held[i * 3 + 1]}); };
  const int last = count * (1 + rings * 2);
  for (size_t i = 0; i < faces.size(); i += 3) lid(faces[i + 2], faces[i + 1], faces[i]);
  for (size_t i = 0; i < faces.size(); i += 3) lid(faces[i] + last, faces[i + 1] + last, faces[i + 2] + last);
  int from = 0;
  for (const List<Vec2>& of : outlines) {
    const int n = static_cast<int>(of.size());
    for (int i = n - 1; i >= 0; i--) {
      const int k = i == 0 ? n - 1 : i - 1;
      for (int s = 0; s < 1 + rings * 2; s++) {
        const int a = from + i + count * s, b = from + k + count * s, c = b + count, d = a + count;
        const int along = abs(held[a * 3 + 1] - held[b * 3 + 1]) < abs(held[a * 3] - held[b * 3]) ? 0 : 1;
        for (const int v : {a, b, d, b, c, d}) vertex(v), uv.insert(uv.end(), {held[v * 3 + along], 1 - held[v * 3 + 2]});
      }
    }
    from += n;
  }
  Geometry g;
  g.position.assign(position.begin(), position.end());
  g.uv.assign(uv.begin(), uv.end());
  g.computeVertexNormals();
  return g;
}

Vec3 CatmullRomCurve3::getPoint(double t) const {
  const int l = static_cast<int>(points.size());
  const double p = (l - (closed ? 0 : 1)) * t;
  int at = toInt(floor(p));
  double weight = p - at;
  if (closed) at += at > 0 ? 0 : (std::abs(at) / l + 1) * l;
  else if (weight == 0 && at == l - 1) at = l - 2, weight = 1;
  Vec3 p0, p3;
  if (closed || at > 0) p0 = points[(at - 1) % l];
  else p0.subVectors(points[0], points[1]).add(points[0]);
  const Vec3 &p1 = points[at % l], &p2 = points[(at + 1) % l];
  if (closed || at + 2 < l) p3 = points[(at + 2) % l];
  else p3.subVectors(points[l - 1], points[l - 2]).add(points[l - 1]);
  double dt0 = 0, dt1 = 0, dt2 = 0;
  if (curveType != CurveType::catmullrom) {
    const double by = curveType == CurveType::chordal ? 0.5 : 0.25;
    dt0 = pow(p0.distanceToSquared(p1), by), dt1 = pow(p1.distanceToSquared(p2), by), dt2 = pow(p2.distanceToSquared(p3), by);
    if (dt1 < 1e-4) dt1 = 1;
    if (dt0 < 1e-4) dt0 = dt1;
    if (dt2 < 1e-4) dt2 = dt1;
  }
  const auto along = [&](double x0, double x1, double x2, double x3) {
    double t1, t2;
    if (curveType == CurveType::catmullrom) t1 = tension * (x2 - x0), t2 = tension * (x3 - x1);
    else {
      t1 = (x1 - x0) / dt0 - (x2 - x0) / (dt0 + dt1) + (x2 - x1) / dt1;
      t2 = (x2 - x1) / dt1 - (x3 - x1) / (dt1 + dt2) + (x3 - x2) / dt2;
      t1 *= dt1, t2 *= dt1;
    }
    const double w2 = weight * weight, w3 = w2 * weight;
    return x1 + t1 * weight + (-3 * x1 + 3 * x2 - 2 * t1 - t2) * w2 + (2 * x1 - 2 * x2 + t1 + t2) * w3;
  };
  return Vec3(along(p0.x, p1.x, p2.x, p3.x), along(p0.y, p1.y, p2.y, p3.y), along(p0.z, p1.z, p2.z, p3.z));
}

double CatmullRomCurve3::getLength() const {
  double sum = 0;
  Vec3 last = getPoint(0);
  for (int p = 1; p <= 200; p++) {
    const Vec3 now = getPoint(double(p) / 200);
    sum += now.distanceTo(last), last = now;
  }
  return sum;
}
List<Vec3> CatmullRomCurve3::getPoints(int divisions) const {
  List<Vec3> out;
  for (int d = 0; d <= divisions; d++) out.push_back(getPoint(double(d) / divisions));
  return out;
}
Vec3 CatmullRomCurve3::getTangent(double t) const {
  const Vec3 a = getPoint(max(0, t - 0.0001));
  Vec3 tangent = getPoint(min(1, t + 0.0001));
  tangent.sub(a).normalize();
  return tangent;
}

}  // namespace fx
