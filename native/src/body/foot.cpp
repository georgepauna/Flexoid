#include "foot.h"

#include "../core/builder.h"
#include "../core/math.h"
#include "../parts/types.h"
#include "hand.h"

namespace fx::body {
using parts::Ctx;
namespace {

/** Toe layout, life-size, left foot: [offset outwards from the foot axis, z where it leaves the foot, length, radius]. */
constexpr int MANY = 5;
constexpr V4 TOES[MANY] = {
  {-0.0295, 0.15, 0.05, 0.0125},
  {-0.008, 0.151, 0.046, 0.0088},
  {0.0098, 0.147, 0.042, 0.0084},
  {0.0265, 0.141, 0.037, 0.008},
  {0.0415, 0.133, 0.031, 0.0074},
};
/** A toe along its length: [where, in lengths from where it leaves the foot; its girth; how high its middle is], the last two in radii. */
List<V3> toeKeys(int i) {
  return {{-0.5, 1.12, 1.5}, {-0.1, 1.1, 1.36}, {0.25, 0.92, 1.12}, {0.5, i ? 1.0 : 0.96, i ? 1.12 : 1.0}, {0.72, i ? 0.98 : 1.06, 0.93}, {1 - TOES[i][3] / TOES[i][2], 0.96, 0.9}};
}
// a toe is wider than it is high, squarer than round, and splayed a little outwards from the foot's axis; its tip is a round of this many radii
constexpr double TOE_HIGH = 0.9, TOE_WIDE = 1.14, TOE_SQUARE = 2.5, TOE_SPLAY = 0.16, TOE_TIP = 0.96;
/** How much room two toes leave between them where each is as wide as it gets, life-size. */
constexpr double TOE_GAP = 0.003;
/** Where the foot's own skin ends, when its front is the toes' (life-size z). */
constexpr double TOE_CUT = 0.097;

/** Where the toes leave the foot, at a given offset outwards from the foot axis. */
double toeLine(double u) { return 0.151 - 0.018 * smoothstep(-0.008, 0.0415, u) * smoothstep(-0.008, 0.0415, u); }

/** How high the root of a toe stands at a place on the foot, life-size (offset outwards, z): 0 where there is none. */
double toeRoot(double u, double z) {
  double top = 0;
  for (const auto& [u0, z0, len, r] : TOES) {
    const double q = (z - z0) / len, x = (u - u0) / (TOE_WIDE * 1.12 * r);
    if (q >= -0.5 && abs(x) < 1) top = max(top, r * (lerp(1.5, 1.36, clamp((q + 0.5) / 0.4, 0, 1)) + TOE_HIGH * 1.12 * sqrt(1 - x * x)));
  }
  return top;
}
/** How high the toes' roots stand across the foot where they leave it, from one toe's to the next's (life-size). */
double toeRoof(double u) {
  const auto top = [](int i) { return TOES[i][3] * (1.36 + TOE_HIGH * 1.1); };
  for (int i = 1; i < MANY; i++) if (u < TOES[i][0]) return lerp(top(i - 1), top(i), clamp((u - TOES[i - 1][0]) / (TOES[i][0] - TOES[i - 1][0]), 0, 1));
  return top(MANY - 1);
}

}  // namespace

Fn<void(Vec3&)> bareFoot(Ctx& c, double sgn, bool blunt) {
  const double ft = c.d.footLen / 0.272, cx = c.d.hipX * sgn;
  return [=](Vec3& p) {
    const double z = p.z / ft;
    const double u = ((p.x - cx) * sgn) / ft;
    // forefoot thins towards the toes
    p.y *= 1 - 0.36 * smoothstep(0.09, 0.15, z);
    // blunt, slanted front
    const double a = toeLine(u) - 0.012;
    if (blunt && z > 0.1) {
      const double most = (toeRoof(u) + 0.002) * ft, root = toeRoot(u, min(z, toeLine(u))) * ft;
      if (p.y > most) p.y = lerp(p.y, most, smoothstep(a - 0.03, a - 0.004, z));
      if (root != 0 && p.y > 0.5 * root) p.y = max(p.y, root + 0.001);
      if (z > a) p.z = (a + 0.014 * tanh((z - a) / 0.014)) * ft;
    }
    if (p.y < 0) p.y = 0;
  };
}

void toes(Ctx& c, const Str& channel, Side side, double sgn) {
  const double ft = c.d.footLen / 0.272;
  const Tube& foot = c.tube("foot", side);
  const double cx = c.d.hipX * sgn;
  for (int i = 0; i < MANY; i++) {
    const auto [u, z0, len, r0] = TOES[i];
    const double r = r0 * ft;
    // distance along the toe, radius, centre height
    List<V3> st;
    for (const auto& [q, k, y] : toeKeys(i)) st.push_back({q * len * ft, r * k, r * y});
    const double tc = 1 - r0 / len;
    for (const double k : {0.45, 0.75, 0.93}) st.push_back({(tc * len + r0 * TOE_TIP * k) * ft, r * TOE_TIP * sqrt(1 - k * k), r * 0.9});
    List<Vec3> pts;
    for (const auto& [q, girth, y] : st) pts.push_back(Vec3(cx + sgn * (u * ft + q * u * TOE_SPLAY), y, z0 * ft + q));
    const int n = static_cast<int>(st.size());
    const auto at = [=](double f) { return static_cast<int>(min(n - 1, max(0, round(f * (n - 1))))); };
    sweep(c.m(channel), pts, [&](double f) { return Girth(st[at(f)][1] * TOE_HIGH, st[at(f)][1] * TOE_WIDE); }, [&](const Vec3& p, double) {
      Skin skin{};
      foot.skin(clamp(foot.tOf(p.z), 0, 1), skin);
      return skin;
    }, {.cols = static_cast<int>(max(6, round(8 * c.detail))), .caps = true, .up = Vec3(0, 1, 0)});
  }
}

ToeCut toeCut(Ctx& c) {
  const double ft = c.d.footLen / 0.272;
  return {.t = c.rig.tubes.footL.tOf(TOE_CUT * ft), .behind = [=](const Vec3& p) { return p.z < (TOE_CUT + 0.001) * ft; }};
}

namespace {

/** A toe of the left foot: its radius and length, where it leaves the foot (the middle of it), and its skin. */
struct ToeForm {
  double r, len, x, z;
  int i;
  double u, ft, tc, pw;
  List<V3> K;

  ToeForm(Ctx& c, int i) : i(i) {
    ft = c.d.footLen / 0.272;
    u = TOES[i][0];
    r = TOES[i][3] * ft, len = TOES[i][2] * ft, K = toeKeys(i), tc = len - r, pw = 2 / TOE_SQUARE;
    x = c.d.hipX + u * ft;
    z = TOES[i][1] * ft;
  }
  V2 at(double s) const {
    const double x = s / len;
    if (x <= K[0][0]) return {K[0][1], K[0][2]};
    for (size_t j = 1; j < K.size(); j++)
      if (x <= K[j][0]) {
        const double w = smoothstep(K[j - 1][0], K[j][0], x);
        return {lerp(K[j - 1][1], K[j][1], w), lerp(K[j - 1][2], K[j][2], w)};
      }
    // the round of the tip
    return {TOE_TIP * sqrt(max(0, 1 - pow((s - tc) / (TOE_TIP * r), 2))), 0.9};
  }
  // no wider towards the toe beside it than half way there, less the gap: two toes lie beside each other and not in each other
  double room(int j) const { return j < 0 || j >= MANY ? INF : ((abs(TOES[j][0] - u) - TOE_GAP) / 2) * ft; }
  /** The point `s` metres along it and at the angle `a` round it: 0 its top, pi its pad, a quarter turn the big toe's side. */
  Vec3 on(double s, double a) const {
    const auto [k, h] = at(s);
    const double ca = cos(a), sa = sin(a);
    const double wide = min(TOE_WIDE * k * r, room(sa > 0 ? i - 1 : i + 1));
    return Vec3(x + s * u * TOE_SPLAY - wide * sign(sa) * pow(abs(sa), pw), max(0, r * (h + TOE_HIGH * k * sign(ca) * pow(abs(ca), pw))), z + s);
  }
};

// the rows of the forefoot. Of the foot's own skin: [life-size z, how much of its size], the first drawn in to close inside the foot.
// Formed by the toes, behind the knuckles and on them: [toe radii from where the toe leaves the foot, how much of the toe's form, the same at the foot's two edges, how far round the corners are].
// And the web, where the toes part: toe radii along, and how far round the corners
constexpr int FOOTS = 3, KNUCKLES = 2;
constexpr V2 FOOT_ROWS[FOOTS] = {{0.08, 0.82}, {0.094, 1}, {0.11, 1}};
constexpr V4 KNUCKLE_ROWS[KNUCKLES] = {{-1.5, 0.5, 0.25, 40}, {-0.4, 0.9, 0.7, 50}};
constexpr V2 WEB = {0.6, 72};

}  // namespace

Stretch toeBox(Ctx& c, const Str& channel, Side side) {
  const double ft = c.d.footLen / 0.272, cx = c.d.hipX;
  const Tube &tube = c.rig.tubes.footL, &own = c.tube("foot", side);
  // built as the left foot, in the rig's space, and mirrored for the right
  Cage cage;
  const auto shape = bareFoot(c, 1, false);
  List<ToeForm> F;
  for (int i = 0; i < MANY; i++) F.push_back(ToeForm(c, i));
  const auto add = [&](const Vec3& v) {
    Skin s{};
    own.skin(clamp(own.tOf(v.z), 0, 1), s);
    return cage.add(v, s);
  };
  // a point of the foot's own skin: `zeta` across it (-1 the big toe's edge, 1 the little toe's), on top or underneath
  const auto onFoot = [&](double z, double zeta, bool top, double size = 1) {
    const Ring ring = tube.ring(tube.tOf(z));
    const double e = top ? ring.e : ring.eb, k = pow(max(0, 1 - pow(abs(zeta), e)), 1 / e);
    Vec3 out(ring.c.x + size * zeta * (zeta >= 0 ? ring.r[0] : ring.r[1]), ring.c.y + size * (top ? ring.r[2] : -ring.r[3]) * k, z);
    shape(out);
    return out;
  };
  // the twenty-four columns round it: eleven over the top (corner, toe, corner, …), the little toe's edge, eleven underneath, the big toe's edge
  constexpr int COLS = 24, OUTER = 11, INNER = 23;
  const auto TOP = [](int k) { return k; };
  const auto BOTTOM = [](int k) { return 22 - k; };
  const Ring wide = tube.ring(tube.tOf(0.13 * ft));
  const auto zetaOf = [&](double x) { return clamp((x - cx) / (x >= cx ? wide.r[0] : wide.r[1]), -0.97, 0.97); };
  const auto edge = [&](int f, double way) { return F[f].on(0, (-way * PI) / 2).x; };
  Doubles zeta;
  for (int f = 0; f < 5; f++) {
    zeta.push_back(zetaOf(f ? (edge(f - 1, 1) + edge(f, -1)) / 2 : lerp(F[0].x, edge(0, -1), 0.8)));
    zeta.push_back(zetaOf(F[f].x));
  }
  zeta.push_back(zetaOf(lerp(F[4].x, edge(4, 1), 0.8)));
  const auto zetaAt = [&](int col) { return col == INNER ? -1 : col == OUTER ? 1 : zeta[col < OUTER ? col : 22 - col]; };
  // a column's point where the toes give the form: `k` toe radii along, corners at `deg` round
  const auto formed = [&](int col, double k, double deg) -> Vec3 {
    const double A = (deg * PI) / 180;
    const bool top = col < OUTER;
    const int i = top ? col : 22 - col;
    if (col == INNER) return F[0].on(k * F[0].r, PI / 2);
    if (col == OUTER) return F[4].on(k * F[4].r, -PI / 2);
    const int f = i >> 1;
    const double a = top ? A : PI - A;
    if (i & 1) return F[f].on(k * F[f].r, top ? 0 : PI);
    if (i == 0) return F[0].on(k * F[0].r, a);
    if (i == 10) return F[4].on(k * F[4].r, -a);
    return F[f - 1].on(k * F[f - 1].r, -a).add(F[f].on(k * F[f].r, a)).multiplyScalar(0.5);
  };
  Doubles far;
  for (int col = 0; col < COLS; col++) far.push_back(formed(col, KNUCKLE_ROWS[0][0], KNUCKLE_ROWS[0][3]).z);
  const double zLast = FOOT_ROWS[FOOTS - 1][0] * ft;
  List<List<int>> rows;
  for (int i = 0; i < FOOTS + 1 + KNUCKLES; i++) {
    List<int> row;
    for (int col = 0; col < COLS; col++) {
      const bool top = col < OUTER, atSide = col == OUTER || col == INNER;
      Vec3 p;
      if (i < FOOTS) p = onFoot(FOOT_ROWS[i][0] * ft, zetaAt(col), top, FOOT_ROWS[i][1]);
      else if (i == FOOTS) p = onFoot((zLast + far[col]) / 2, zetaAt(col), top);
      else {
        const auto [k, w, ws, deg] = KNUCKLE_ROWS[i - FOOTS - 1];
        p = formed(col, k, deg);
        const Vec3 q = onFoot(min(p.z, 0.15 * ft), zetaAt(col), top);
        p.lerp(q, 1 - (atSide ? ws : w));
      }
      row.push_back(add(p));
    }
    rows.push_back(std::move(row));
  }
  for (size_t i = 0; i + 1 < rows.size(); i++) for (int col = 0; col < COLS; col++) cage.face({rows[i][col], rows[i][(col + 1) % COLS], rows[i + 1][(col + 1) % COLS], rows[i + 1][col]});
  cage.face(rows[0]);

  // At the web every toe has its own ring of eight, and two toes side by side do not share a point: the gap between
  // them ends in a wall of its own, from the top of the foot to the sole. (Toes lie close: a gap that closed in one
  // edge, as the wide one between two fingers does, would be a slit, and that folds.) The wall stands square across
  // the gap, half way between where the one toe's ring would be and the other's. `web`: the ring's points column by
  // column, two at a corner between toes, the way round.
  const double kw = WEB[0], A = (WEB[1] * PI) / 180;
  const auto ring0 = [&](int f) { return F[f].z + kw * F[f].r; };
  const auto atZ = [&](int f, double a, double z) { return add(F[f].on(z - F[f].z, a)); };
  const auto at = [&](int f, double a) { return atZ(f, a, ring0(f)); };
  Doubles wall;
  for (int f = 1; f <= 4; f++) wall.push_back((ring0(f - 1) + ring0(f)) / 2);
  List<List<int>> web;
  for (int col = 0; col < COLS; col++) {
    const bool top = col < OUTER;
    const int i = top ? col : 22 - col, f = i >> 1;
    const double a = top ? A : PI - A;
    if (col == INNER) web.push_back({at(0, PI / 2)});
    else if (col == OUTER) web.push_back({at(4, -PI / 2)});
    else if (i & 1) web.push_back({at(f, top ? 0 : PI)});
    else if (i == 0 || i == 10) web.push_back({at(f - (i ? 1 : 0), i ? -a : a)});
    else {
      const int one = top ? atZ(f - 1, -a, wall[f - 1]) : atZ(f, a, wall[f - 1]);
      const int two = top ? atZ(f, a, wall[f - 1]) : atZ(f - 1, -a, wall[f - 1]);
      web.push_back({one, two});
    }
  }
  const List<int>& knuckles = rows.back();
  for (int col = 0; col < COLS; col++) {
    cage.face({knuckles[col], knuckles[(col + 1) % COLS], web[(col + 1) % COLS][0], web[col].back()});
    if (web[col].size() > 1) cage.face({knuckles[col], web[col][1], web[col][0]});
  }
  // (the sides of two toes at the gap between them, and the wall across it)
  List<std::array<int, 2>> flank;
  for (int f = 1; f <= 4; f++) {
    const int a = atZ(f - 1, -PI / 2, wall[f - 1]);
    const int b = atZ(f, PI / 2, wall[f - 1]);
    flank.push_back({a, b});
  }
  for (int k = 0; k < 4; k++) {
    const auto [a, b] = flank[k];
    const List<int> &over = web[TOP(2 * k + 2)], &under = web[BOTTOM(2 * k + 2)];
    cage.face({over[0], over[1], b, a});
    cage.face({a, b, under[0], under[1]});
  }
  for (int i = 0; i < MANY; i++) {
    const ToeForm& f = F[i];
    List<int> last = {web[TOP(2 * i + 1)][0], web[TOP(2 * i)].back(), i ? flank[i - 1][1] : web[INNER][0], web[BOTTOM(2 * i)][0], web[BOTTOM(2 * i + 1)][0], web[BOTTOM(2 * i + 2)].back(), i < 4 ? flank[i][0] : web[OUTER][0], web[TOP(2 * i + 2)][0]};
    // (its first loop clear of the walls either side of it, which a short toe beside a long one has far along it)
    const auto past = [&](int k) { return (k >= 0 && k < 4 ? wall[k] : 0) - f.z; };
    const double tc = f.len - f.r, clear = max(past(i - 1), past(i)) + 0.5 * f.r;
    for (const double s : {max(0.3 * f.len, clear), 0.54 * f.len, tc, tc + 0.5 * f.r, tc + 0.84 * f.r}) {
      List<int> loop;
      for (int k = 0; k < 8; k++) loop.push_back(add(f.on(s, (k * PI) / 4)));
      for (int k = 0; k < 8; k++) cage.face({last[k], last[(k + 1) % 8], loop[(k + 1) % 8], loop[k]});
      last = std::move(loop);
    }
    cage.face(last);
  }
  Cage skin = cage.orient().smooth(KEEP);
  Sink& sink = c.m(channel);
  const int from = static_cast<int>(sink.idx.size());
  // (the sole stands on the ground)
  for (Vec3& v : skin.p) if (v.y < 0) v.y = 0;
  skin.emit(sink, side == Side::R);
  return {from, static_cast<int>(sink.idx.size())};
}

}  // namespace fx::body
