#include "floor.h"

namespace fx::parts {

double capped(const Dims& d, const Vec3& p, double wide) { return smoothstep(d.shX - 0.08 - wide, d.shX - 0.065 - wide, abs(p.x)) * smoothstep(d.shoulderY - 0.105 - wide, d.shoulderY - 0.09 - wide, p.y) * (1 - smoothstep(d.shoulderY + 0.045 + wide, d.shoulderY + 0.06 + wide, p.y)); }

namespace {
/** What is meant to be further off than this is worn over the cloth, and not sewn to it. */
constexpr double REACH = 0.014;
/** Past the end of a piece its lie fades out over this much of the tube. */
constexpr double FADE = 0.02;

/** The face of a floor at an angle and a height (held to its ends): its three points, and how much of each. */
struct Hit { std::array<int, 3> i{}; V3 w{}; double past = 0, t = 0; };

Opt<Hit> face(const Floor& f, double theta, double t) {
  const LoftGrid& g = f.grid;
  const int n = static_cast<int>(g.thetas.size());
  int j = 0;
  double u = 0;
  if (g.closed) {
    const double th = mod(mod(theta - g.thetas[0], TAU) + TAU, TAU) + g.thetas[0];
    while (j < n - 1 && g.thetas[j + 1] <= th) j++;
    u = (th - g.thetas[j]) / ((j < n - 1 ? g.thetas[j + 1] : g.thetas[0] + TAU) - g.thetas[j]);
  } else {
    double th = theta;
    while (th < g.thetas[0] - 0.02) th += TAU;
    while (th > g.thetas[n - 1] + 0.02) th -= TAU;
    if (th < g.thetas[0] - 0.02) return std::nullopt;
    while (j < n - 2 && g.thetas[j + 1] <= th) j++;
    u = clamp((th - g.thetas[j]) / (g.thetas[j + 1] - g.thetas[j]), 0, 1);
  }
  // (the last column of a closed grid is drawn twice, so the next one is always there)
  const int j2 = g.closed ? (j + 1) % n : j + 1;
  const auto at = [&](int i) { return g.t[i * n + j] * (1 - u) + g.t[i * n + j2] * u; };
  const double lo = at(0), hi = at(g.rows - 1);
  Hit hit;
  hit.past = t < lo ? lo - t : t > hi ? t - hi : 0;
  hit.t = clamp(t, lo, hi);
  int a = 0, b = g.rows - 1;
  while (b - a > 1) {
    const int m = (a + b) >> 1;
    if (at(m) <= hit.t) a = m;
    else b = m;
  }
  const double v = clamp((hit.t - at(a)) / max(1e-7, at(b) - at(a)), 0, 1);
  const int p = g.base + a * g.vc + j;
  if (u + v <= 1) hit.i = {p, p + 1, p + g.vc}, hit.w = {1 - u - v, u, v};
  else hit.i = {p + g.vc + 1, p + g.vc, p + 1}, hit.w = {u + v - 1, 1 - u, 1 - v};
  return hit;
}
}  // namespace

const Floor* under(const List<Floor>& floors, const Tube& tube, double theta, double t, double off) {
  const Floor* best = nullptr;
  double most = -1;
  for (const Floor& f : floors) {
    if (f.tube != &tube) continue;
    const double o = f.off(theta, t);
    // (asked for past a piece's edges, its gap need not be a number)
    if (!(o <= off + 0.0007 && o >= off - REACH && o >= most)) continue;
    const auto h = face(f, theta, t);
    if (!h || h->past * abs(tube.length) > FADE) continue;
    best = &f, most = o;
  }
  return best;
}

void lay(const List<Floor>& floors, const Tube& tube, double theta, double t, double off, Vec3& p, Skin* skin) {
  const Floor* f = under(floors, tube, theta, t, off);
  if (!f) return;
  const auto h = face(*f, theta, t);
  if (!h) return;
  const Sink& sink = *f->sink;
  const double gone = (h->past * abs(tube.length)) / FADE;
  Vec3 to, a, n;
  for (int k = 0; k < 3; k++) {
    const int o = h->i[k] * 3;
    to.x += sink.pos[o] * h->w[k], to.y += sink.pos[o + 1] * h->w[k], to.z += sink.pos[o + 2] * h->w[k];
  }
  tube.surf(h->t, theta, a, n);
  to.sub(a.addScaledVector(n, f->off(theta, h->t)));
  // (by the shoulder there are two, the body and the round cloth over it: what lies on them is outside both)
  const double near = f->seen ? f->seen(p) : 1, round = f->round ? f->round(p, theta) : 0, deep = to.dot(n);
  // (a face that falls away under it is the edge of something, not cloth to lie on)
  const double share = (deep < 0 ? near * (1 - round) : near) * smoothstep(-0.007, -0.004, deep);
  p.addScaledVector(to, (1 - gone) * share).addScaledVector(n, 0.0005 * round);
  if (!skin || gone > 0 || share < 1) return;
  skin->fill(0);
  for (int k = 0; k < 3; k++) for (int q = 0; q < 4; q++) {
    float& s = (*skin)[sink.si[h->i[k] * 4 + q]];
    s = float(s + sink.sw[h->i[k] * 4 + q] * h->w[k]);
  }
}

void runOn(const Floor& f, Sink& sink, const LoftGrid& grid) {
  const int n = static_cast<int>(grid.thetas.size());
  for (int i = 0; i < grid.rows; i++) for (int j = 0; j < grid.vc; j++) weaveAt(f, grid.thetas[j % n], grid.t[i * n + (j % n)], sink, grid.base + i * grid.vc + j);
}
void weaveAt(const Floor& f, double theta, double t, Sink& sink, int vertex, Vec3* n) {
  const Doubles& uv = f.sink->uv;
  const LoftGrid& g = f.grid;
  const double turn = g.closed ? uv[(g.base + g.vc - 1) * 2] - uv[g.base * 2] : 0;
  const auto h = face(f, theta, t);
  if (!h) return;
  if (n) {
    n->set(0, 0, 0);
    for (int k = 0; k < 3; k++) for (int a = 0, o = h->i[k] * 3; a < 3; a++) n->setComponent(a, n->getComponent(a) + f.sink->nor[o + a] * h->w[k]);
    n->normalize();
  }
  double u = 0, v = 0;
  for (int k = 0; k < 3; k++) u += uv[h->i[k] * 2] * h->w[k], v += uv[h->i[k] * 2 + 1] * h->w[k];
  sink.uv[vertex * 2] = u + turn * floor((theta - g.thetas[0]) / TAU);
  sink.uv[vertex * 2 + 1] = v;
}

namespace {
double value(const Of<double(double theta)>& e, double th, double other) { return e.isFn() ? e(th) : e.orElse(other); }
}  // namespace

Opt<Floor> floorOf(const Tube& tube, Sink& sink, const LoftOpts& o, const LoftGrid& grid) {
  const int n = static_cast<int>(grid.thetas.size());
  const double L = abs(tube.length), sweep = o.theta ? (*o.theta)[1] - (*o.theta)[0] : TAU;
  const auto span = [&](int j) { return (double(grid.t[(grid.rows - 1) * n + j]) - grid.t[j]) * L; };
  if (sweep < 1 || n < 6 || max(span(0), span(n >> 1), span(n >> 2)) < 0.06) return std::nullopt;
  Floor f;
  f.tube = &tube, f.sink = &sink, f.grid = grid;
  if (o.offset.isFn()) f.off = [off = o.offset.fn(), from = o.from, to = o.to](double th, double t) {
    const double a = value(from, th, 0);
    return off(clamp((t - a) / max(1e-4, value(to, th, 1) - a), 0, 1), th, t);
  };
  else f.off = [off = o.offset.orElse(0)](double, double) { return off; };
  return f;
}

LoftOpts laid(const List<Floor>& floors, const Tube& tube, const LoftOpts& own, const Held& held) {
  LoftOpts o = own;
  if (!o.skin) o.skin = held;
  if (o.warp || floors.empty()) return o;
  const double th0 = o.theta ? (*o.theta)[0] : 0, th1 = o.theta ? (*o.theta)[1] : TAU, mid = (th0 + th1) / 2;
  const double a = value(o.from, mid, 0), b = value(o.to, mid, 1), far = (b - a) * abs(tube.length);
  const double own0 = o.offset.isFn() ? o.offset(0.5, mid, (a + b) / 2) : o.offset.orElse(0);
  const Floor* f = under(floors, tube, mid, (a + b) / 2, own0);
  // a piece as big as a garment is one of its own, unless it is the same cloth in another colour
  if (!f || (far > 0.1 && th1 - th0 > 2.6 && own0 - f->off(mid, (a + b) / 2) > 0.0045)) return o;
  const LoftGrid& g = f->grid;
  const int n = static_cast<int>(g.thetas.size());
  constexpr double TURNS[] = {-TAU, 0, TAU};
  for (const double th : g.thetas) for (const double w : TURNS) if (th + w > th0 - 1e-6 && th + w < th1 - 1e-6) o.across.push_back(th + w);
  if (!f->cloth.empty()) {
    const auto rounded = [&](double t) {
      Vec3 p, nr;
      tube.surf(t, mid, p, nr);
      return f->round(p, 0) > 0;
    };
    if (f->round && (rounded(b) || rounded((a + b) / 2))) for (const double th : f->cloth) for (const double w : TURNS) if (th + w > th0 && th + w < th1) o.across.push_back(th + w);
  }
  if (far > 0.03) {
    int j = 0;
    for (int k = 1; k < n; k++) if (abs(sin((g.thetas[k] - mid) / 2)) < abs(sin((g.thetas[j] - mid) / 2))) j = k;
    for (int i = 0; i < g.rows; i++) o.through.push_back(g.t[i * n + j]);
  }
  std::stable_sort(o.across.begin(), o.across.end());
  o.lay = [floors = &floors, tube = &tube, skinned = bool(own.skin)](Vec3& p, double theta, double t, double d, Skin& s) { fx::parts::lay(*floors, *tube, theta, t, d, p, skinned ? nullptr : &s); };
  return o;
}

Doubles crossings(const List<Floor>& floors, const Tube& tube, const Fn<V2(double f)>& path, const Fn<double(double theta, double t)>& off, int n) {
  Doubles own;
  for (int i = 0; i <= n; i++) own.push_back(double(i) / n);
  if (floors.empty()) return own;
  struct Cell { const Floor* f = nullptr; int j = 0, i = 0; bool operator==(const Cell&) const = default; };
  const auto cell = [&](double f) -> Cell {
    const auto [t, th] = path(f);
    const Floor* fl = under(floors, tube, th, t, off(th, t));
    if (!fl) return {};
    const auto h = face(*fl, th, t);
    if (!h) return {};
    const int v = h->i[0] - fl->grid.base - (h->w[0] >= 0 && h->i[1] == h->i[0] + 1 ? 0 : fl->grid.vc + 1);
    return {fl, v % fl->grid.vc, toInt(floor(double(v) / fl->grid.vc))};
  };
  Doubles out;
  // close steps along it, and halving between two that are on different faces
  const int m = max(n * 3, 24);
  Cell last = cell(0);
  for (int i = 1; i <= m; i++) {
    const Cell next = cell(double(i) / m);
    if (last.f && next.f == last.f && (next.j != last.j || next.i != last.i)) {
      double x = double(i - 1) / m, y = double(i) / m;
      for (int k = 0; k < 5; k++) {
        const double z = (x + y) / 2;
        if (cell(z) == last) x = z;
        else y = z;
      }
      out.push_back((x + y) / 2);
    }
    last = next;
  }
  // its own points stay where there is no crossing close by
  const double gap = 0.4 / n;
  Doubles all, both;
  for (int i = 0; i < static_cast<int>(out.size()); i++) if (out[i] > 0.15 / n && out[i] < 1 - 0.15 / n && (!i || out[i] - out[i - 1] > 0.12 / n)) all.push_back(out[i]);
  for (const double f : own) if (f == 0 || f == 1 || std::all_of(all.begin(), all.end(), [&](double g) { return abs(g - f) > gap; })) both.push_back(f);
  both.insert(both.end(), all.begin(), all.end());
  std::stable_sort(both.begin(), both.end());
  return both;
}

}  // namespace fx::parts
