#pragma once
#include "../base.h"

namespace fx::game {

/**
 * What lies on what, found in the rest pose for the game build.
 *
 * Everything here is asked with short rays along vertex normals. A vertex is
 * covered when its ray meets, within a few centimetres, the inside of another
 * piece that faces the same way: the shirt over the skin, the boot over the
 * trouser leg. Two fingers side by side face each other, so neither covers
 * the other. Cloth that hangs free (a skirt, a cloak) covers nothing: it
 * swings away.
 *
 * The arrays are somebody else's, and stay where they are while this looks at them.
 */
struct CoverMesh {
  const Floats* pos = nullptr;
  const Floats* nor = nullptr;
  const List<uint32_t>* idx = nullptr;
  /** A number per vertex that is the same within one drawn piece: a piece never covers itself. */
  List<int> piece;
  /** Can hide what is under it (not glass). */
  bool solid = true;
  /** Per vertex: hangs free, so it hides nothing for good. Empty: nothing of it does. */
  List<uint8_t> loose;
  /** Skin indices and weights, four per vertex: a cover that moves with what it covers needs less margin. */
  const List<uint16_t>* si = nullptr;
  const Floats* sw = nullptr;
  /** The same for the meshes of one part: a band on cloth that hangs free is sewn to it, where it is the part's own. -1 where nothing was said. */
  int kin = -1;
};

/** How differently two vertices are skinned, 0 to 2: twice the weight the first has on bones the second has less of, or none. 2 where either says nothing. */
double apart(const CoverMesh& m, int v, const CoverMesh& c, int q);

/** Pieces are numbered below this, so a pair of them makes one key. */
inline constexpr int64_t PAIR = 1 << 20;
/** How many numbers of a triangle `Field.geo` holds. */
inline constexpr int GEO = 13;

/** Every solid triangle in a grid of cells, for rays no longer than a few cells. One thread at a time asks it. */
class Field {
  V3 lo{INF, INF, INF};
  std::array<int, 3> n{1, 1, 1};
  /** By cell the triangles in it, and of each the place of the next in the list that is of another piece. */
  struct In { int t, next; };
  List<int> start;
  List<In> bucket;
  List<int> tPiece;
  /** Per triangle, side by side for the rays: its first corner, the way to the other two, its normal (as long as twice its area) and how steeply at least a ray has to meet it. */
  Doubles geo;
  /** Per triangle a ball that it lies in, its middle and the square of how far it goes: a ray that passes by that need not be held against the triangle, and most do. */
  List<std::array<float, 4>> ball;
  List<int> seen;
  int stamp = 0;
  double h;
  int cell(double x, int a) const { return static_cast<int>(min(double(n[a] - 1), max(0.0, floor((x - lo[a]) / h)))); }
  /** Whether a ray passes by the ball round a triangle. `per`: one through the square of how long its way is. */
  static bool wide(const std::array<float, 4>& o, double ox, double oy, double oz, double dx, double dy, double dz, double per) {
    const double x = o[0] - ox, y = o[1] - oy, z = o[2] - oz, along = x * dx + y * dy + z * dz;
    return x * x + y * y + z * z - along * along * per > o[3];
  }
  /** A ray against one triangle: what `cast` says of it; whether that was enough. */
  template <class Hit> bool against(int t, double ox, double oy, double oz, double dx, double dy, double dz, double far, Hit& hit) const {
    const double* g = geo.data() + size_t(t) * GEO;
    const double gx = g[9], gy = g[10], gz = g[11];
    const double run = gx * dx + gy * dy + gz * dz, lim = g[12];
    if (run < lim && run > -lim) return false;  // grazing: says nothing
    const double tx = ox - g[0], ty = oy - g[1], tz = oz - g[2];
    const double dist = -(tx * gx + ty * gy + tz * gz) / run;
    if (dist < -1e-5 || dist > far) return false;
    // where on the plane of the triangle that is
    const double vx = dy * tz - dz * ty, vy = dz * tx - dx * tz, vz = dx * ty - dy * tx;
    const double u = (vx * g[6] + vy * g[7] + vz * g[8]) / run;
    if (u < -1e-4 || u > 1.0001) return false;
    const double w = -(vx * g[3] + vy * g[4] + vz * g[5]) / run;
    if (w < -1e-4 || u + w > 1.0001) return false;
    if constexpr (std::is_same_v<decltype(hit(0, 0.0, true, 0, 0.0, 0.0)), bool>) return hit(tPiece[t], dist, run > 0, t * 4, u, w);
    else return hit(tPiece[t], dist, run > 0, t * 4, u, w), false;
  }

 public:
  /** Per triangle: its mesh and three vertices. */
  List<int> tri;
  /** Per triangle: 1 when it is cloth that hangs free. */
  List<uint8_t> free;
  bool ok = false;

  /** `only`: by piece whether a ray can meet it at all; the rest is only counted. */
  Field(const List<CoverMesh>& meshes, double h, const List<uint8_t>* only = nullptr);

  /**
   * Every triangle of another piece that the ray from `o` along `d` meets up to
   * `far` away: its piece, the distance, whether it is met from behind (it
   * faces the way the ray goes), its place in `tri`, and where on it: the
   * shares of its second and third corner. `hit(int piece, double t, bool behind, int tri, double u, double w)`;
   * where that gives back a truth, the ray ends with the first `true`. `me`: the piece whose own triangles are passed over,
   * or whether those of a piece are, as a function of it. What is nearer than `from` need not be told.
   * `enough(double at)`: asked before what is further off than `at`; the ray ends there if so.
   */
  template <class Me, class Hit, class Enough = std::nullptr_t> void cast(double ox, double oy, double oz, double dx, double dy, double dz, double far, Me&& me, Hit&& hit, Enough&& enough = nullptr) {
    if (!ok) return;
    const auto passed = [&](int piece) { if constexpr (std::is_convertible_v<Me, int>) return piece == me; else return me(piece); };
    const int nx = n[0], ny = n[1], nz = n[2];
    const double lx = lo[0], ly = lo[1], lz = lo[2];
    const int now = ++stamp;
    const double per = 1 / either(dx * dx + dy * dy + dz * dz, 1);
    // from cell to cell along the ray: how far off the next wall is each way, and how far apart they are
    int X = static_cast<int>(floor((ox - lx) / h)), Y = static_cast<int>(floor((oy - ly) / h)), Z = static_cast<int>(floor((oz - lz) / h));
    double toX = dx != 0 ? (lx + (dx > 0 ? X + 1 : X) * h - ox) / dx : INF, toY = dy != 0 ? (ly + (dy > 0 ? Y + 1 : Y) * h - oy) / dy : INF, toZ = dz != 0 ? (lz + (dz > 0 ? Z + 1 : Z) * h - oz) / dz : INF;
    const double onX = abs(h / dx), onY = abs(h / dy), onZ = abs(h / dz);
    for (double at = 0; at <= far;) {
      if constexpr (!std::is_same_v<std::decay_t<Enough>, std::nullptr_t>) if (enough(at)) return;
      const int cell = X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz ? -1 : X + nx * (Y + ny * Z);
      if (toX <= toY && toX <= toZ) at = toX, toX += onX, X += dx > 0 ? 1 : -1;
      else if (toY <= toZ) at = toY, toY += onY, Y += dy > 0 ? 1 : -1;
      else at = toZ, toZ += onZ, Z += dz > 0 ? 1 : -1;
      if (cell < 0) continue;
      for (int k = start[cell], e = start[cell + 1]; k < e;) {
        const auto [t, next] = bucket[k];
        // (most of what is round a corner is of its own piece)
        if (passed(tPiece[t])) { k = next; continue; }
        k++;
        if (wide(ball[t], ox, oy, oz, dx, dy, dz, per) || seen[t] == now) continue;
        seen[t] = now;
        if (against(t, ox, oy, oz, dx, dy, dz, far, hit)) return;
      }
    }
  }

  /** Some triangles, for rays that all go by the same few: their balls side by side, four at a time, from `at` on. */
  struct Few {
    V3 at{};
    List<int> of;
    std::vector<std::array<std::array<float, 4>, 4>> balls;
  };
  /** The triangles in a box that are not of a piece passed over, for rays that stay in it: `among` them is quicker than one `cast` after another. */
  template <class Me> void gather(const V3& low, const V3& high, Me&& passed, Few& out) {
    out.of.clear(), out.balls.clear();
    if (!ok) return;
    out.at = low;
    const int now = ++stamp;
    std::array<int, 3> a{}, b{};
    for (int k = 0; k < 3; k++) a[k] = cell(low[k], k), b[k] = cell(high[k], k);
    for (int z = a[2]; z <= b[2]; z++) for (int y = a[1]; y <= b[1]; y++) for (int k = start[a[0] + n[0] * (y + n[1] * z)], e = start[b[0] + n[0] * (y + n[1] * z) + 1]; k < e;) {
      const auto [t, next] = bucket[k];
      if (passed(tPiece[t])) { k = next; continue; }
      k++;
      if (std::exchange(seen[t], now) == now) continue;
      const auto& o = ball[t];
      double off = 0;
      for (int q = 0; q < 3; q++) { const double d = max(0.0, max(low[q] - o[q], o[q] - high[q])); off += d * d; }
      if (off > o[3]) continue;
      const size_t i = out.of.size() & 3;
      if (!i) for (auto& row : out.balls.emplace_back()) row = {0, 0, 0, -1};
      auto& four = out.balls.back();
      for (int q = 0; q < 3; q++) four[q][i] = float(o[q] - low[q]);
      four[3][i] = o[3];
      out.of.push_back(t);
    }
  }
  template <class Hit> void among(const Few& some, double ox, double oy, double oz, double dx, double dy, double dz, double far, Hit&& hit) const {
    const float per = float(1 / either(dx * dx + dy * dy + dz * dz, 1)), px = float(ox - some.at[0]), py = float(oy - some.at[1]), pz = float(oz - some.at[2]), qx = float(dx), qy = float(dy), qz = float(dz);
    for (size_t i = 0; i < some.of.size(); i += 4) {
      const auto& [X, Y, Z, R] = some.balls[i / 4];
      std::array<float, 4> by;
      for (int k = 0; k < 4; k++) {
        const float x = X[k] - px, y = Y[k] - py, z = Z[k] - pz, along = x * qx + y * qy + z * qz;
        by[k] = x * x + y * y + z * z - along * along * per - R[k];
      }
      for (size_t k = 0; k < 4 && i + k < some.of.size(); k++) if (by[k] <= 0 && against(some.of[i + k], ox, oy, oz, dx, dy, dz, far, hit)) return;
    }
  }

  /** Whether a ray meets a triangle well inside it, and where: what `cast` would say of it. */
  struct Hit { double t; bool behind, met; };
  Hit meets(int t, double ox, double oy, double oz, double dx, double dy, double dz) const {
    const double* g = geo.data() + size_t(t) * GEO;
    const double run = g[9] * dx + g[10] * dy + g[11] * dz;
    if (run < g[12] && run > -g[12]) return {0, false, false};
    const double tx = ox - g[0], ty = oy - g[1], tz = oz - g[2], dist = -(tx * g[9] + ty * g[10] + tz * g[11]) / run;
    const double vx = dy * tz - dz * ty, vy = dz * tx - dx * tz, vz = dx * ty - dy * tx;
    const double u = (vx * g[6] + vy * g[7] + vz * g[8]) / run, w = -(vx * g[3] + vy * g[4] + vz * g[5]) / run;
    return {dist, run > 0, u > 1e-9 && w > 1e-9 && u + w < 1 - 1e-9};
  }
};

using PieceSet = std::unordered_set<int>;

/**
 * Of the given pieces (thin ones: line work), those that lie on another
 * surface: a fifth of their vertices have one within `touch` along the normal.
 */
PieceSet lyingOn(Field& field, const List<CoverMesh>& meshes, const PieceSet& thin, double touch, double share = 0.2);
/** The same, for whoever asks it again of others: what lies under a corner is looked for once. */
class Lying {
  Field& field;
  const List<CoverMesh>& meshes;
  double touch;
  /** By corner, all meshes behind one another: where in one list the pieces under it begin, how many of them first; -1 where nobody has looked. */
  List<int> at, pool;

 public:
  Lying(Field& field, const List<CoverMesh>& meshes, double touch) : field(field), meshes(meshes), touch(touch) {}
  PieceSet of(const PieceSet& thin, double share = 0.2);
};

struct Touch {
  List<int> tri;
  Floats at;
};
inline constexpr int TOUCH = 3;

/** How often piece P was found over piece Q, looking out from Q and in from P, keyed by the pair (`P * PAIR + Q`). */
using Over = std::unordered_map<int64_t, int>;

struct CoverResult {
  /** Per mesh and triangle: 1 where every corner is covered and away from any edge of the cover. */
  List<List<uint8_t>> hidden;
  /** Per mesh and vertex: how many layers lie over it (0: bare). */
  List<List<uint8_t>> layers;
  /** Per mesh and vertex: how far above it the nearest of those layers lies (infinite when bare), and which mesh that is and which of its vertices is there (-1 when bare). */
  List<Floats> gap;
  List<List<int>> by;
  List<List<int>> at;
  Over over;
  /**
   * Per mesh and vertex: the pieces of other meshes straight under it and those over it, the nearest `TOUCH`
   * of them, nearest first. Each as the triangle of it the ray met, by its place in the field's `tri` (-1: no
   * more), and three numbers: the shares of that triangle's second and third corner there, and how far off
   * it is. Under a vertex so is a surface that faces the other way: the far face of the wall it is a face of.
   * Not pieces of the vertex's own mesh: one colour through another shows, and the locks of one head of hair
   * run through each other as they are made. Not a surface drawn in the same place (two garments that each
   * bring the same briefs). And nothing has cloth that hangs free over it, nor has that anything under it: a
   * skirt over a skirt keeps its order by both thinning alike, and a price on one of them only sets them apart.
   * But for the other face of its own sheet (a cloak's lining, which is not made alike: half the rows): each of
   * the two is under the other. And for hanging cloth of its own part that it lies on (`kin`): the band round a
   * skirt is rolled under the hem, and with its edge row thinned away it ends inside the skirt, its lower half
   * behind the cloth.
   */
  List<Touch> under;
  List<Touch> above;
  /**
   * Per mesh and vertex: 1 where it faces another surface from close by, a fifth of `reach` off or less: the
   * underside of a strap that lies on a shirt, and the shirt under it. Nothing covers the strap's, so it is drawn,
   * and nobody sees it.
   */
  List<List<uint8_t>> down;
};

/**
 * `reach`: how far above a point a cover may lie. A covered triangle is hidden
 * for good only if nothing bare of its own surface is near, which keeps a
 * strip under every hem, neckline and gap for the moment things slide:
 * `margin[0]` wide under a cover that moves with it, `margin[1]` under one that
 * hangs on other bones. Pieces in `skip` are not there at all.
 *
 * `far`: a cover that goes where the point goes (most of its weight on the same bones) is also one from here to
 * `far` away, where nothing nearer is: the tails of a thick coat stand a finger further off the seat than `reach`,
 * and a seat that is kept under them is thinned by itself and comes through them in a stride. It is no layer lying
 * on the point: nothing is said of it in `over`, `under` and `above`.
 */
CoverResult findCovered(Field& field, const List<CoverMesh>& meshes, double reach, V2 margin, const PieceSet& skip, double far);
inline CoverResult findCovered(Field& field, const List<CoverMesh>& meshes, double reach, V2 margin, const PieceSet& skip = {}) { return findCovered(field, meshes, reach, margin, skip, reach); }

/** The same for whoever asks again with others to skip: a ray is sent a second time only where one of those that come or go is on it. */
class Covers {
 public:
  Covers(Field& field, const List<CoverMesh>& meshes, double reach, V2 margin, double far);
  ~Covers();
  const CoverResult& without(const PieceSet& skip);
  /** What was found last. */
  const CoverResult& result() const;
  /** How often what is said of a mesh was worked out: as long as that is the same, so is what is said. */
  int turn(int mesh) const;

 private:
  friend CoverResult findCovered(Field&, const List<CoverMesh>&, double, V2, const PieceSet&, double);
  struct Own;
  std::unique_ptr<Own> own;
};

/**
 * After thinning, two layers that lay a few millimetres apart are two coarse
 * polygons with their corners in different places, and the lower one comes
 * through. This lifts every piece clear of the pieces that were under it in
 * the full build, working from the skin outwards: it returns, per mesh and
 * vertex, how far to move along the normal. `meshes` are the thinned ones and
 * `full` is the field of the same meshes before thinning, which says what the
 * order was at each spot; `gap` is what to leave between two layers, `most`
 * how far apart they are looked for. `sunk` is how far each vertex would go
 * inwards if nothing lay under it (`tuck` in the bake): what is returned has
 * that in it, so a layer that goes down takes the layers on it down with it,
 * and is itself held up by what it lies on.
 */
List<Floats> settle(const List<CoverMesh>& meshes, Field& full, const Over& over, double cell, double gap, double most, const List<Floats>* sunk = nullptr);

}  // namespace fx::game
