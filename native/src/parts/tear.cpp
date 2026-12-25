#include "tear.h"

#include "../core/math.h"
#include "types.h"

namespace fx::parts {

double softness(std::string_view kind) {
  static const std::map<std::string_view, double> SOFT{{"cloth", 1}, {"camo", 1}, {"stripe", 1}, {"check", 1}, {"braid", 1}, {"denim", 0.9}, {"knit", 1}, {"felt", 0.85}, {"straw", 0.8}, {"fur", 0.6}, {"leather", 0.45}};
  const auto it = SOFT.find(kind);
  return it == SOFT.end() ? 0 : it->second;
}

namespace {
/** Slots whose cloth tears without being asked. */
bool AUTO(std::string_view slot) { return slot == "top" || slot == "bottom" || slot == "cape"; }
double softOf(const PartDef* part, const Str& channel) {
  const ChannelDef* d = part ? part->channels.find(channel) : nullptr;
  return softness(d ? std::string_view(d->kind) : "cloth");
}

double hash(int i, int seed) {
  uint32_t h = uint32_t(imul(i ^ int32_t(0x9e3779b9u), int32_t(0x85ebca6bu)) ^ imul(seed + 1, int32_t(0xc2b2ae35u)));
  h ^= h >> 15;
  h = uint32_t(imul(int32_t(h), 0x2c1b3c6d));
  h ^= h >> 13;
  return h / 4294967296.0;
}
double turn(double theta) {
  const double x = mod(theta / TAU, 1);
  return x < 0 ? x + 1 : x;
}
/** n teeth per turn, each a V of its own depth: 0..1. */
double teeth(double theta, int n, int seed) {
  const double x = turn(theta) * n;
  const int i = toInt(floor(x));
  return hash(i % n, seed) * (1 - abs(2 * (x - i) - 1));
}
double wrap(double d) {
  d = mod(mod(d, TAU) + TAU, TAU);
  return d > PI ? d - TAU : d;
}
double spow(double a, double q) { return sign(a) * pow(abs(a), q); }
bool on(const Tube& tube, char side) { return !tube.name.empty() && tube.name.back() == side; }
}  // namespace

Fn<double(double theta)> ragged(int seed, double cols, int rips) {
  const int coarse = toInt(max(2, round(cols / 9)));
  const int fine = toInt(max(3, round(cols / 3.2)));
  Doubles at;
  for (int i = 0; i < rips; i++) at.push_back(TAU * hash(i, seed + 31));
  const double w = max(0.2, (TAU / cols) * 2.2);
  return [=](double theta) {
    double v = 0.1 + 0.5 * pow(teeth(theta, coarse, seed), 1.2) + 0.4 * teeth(theta + 0.37, fine, seed + 7);
    for (const double a : at) v = max(v, 1.15 * max(0, 1 - abs(wrap(theta - a)) / w));
    return v;
  };
}

void Tears::exempt(Sink& sink, int from, int to) {
  if (to > from) done.push_back({&sink, from, to, true, {}});
}

Opt<Tears::Layered> Tears::layered() const {
  const Tube& torso = c->t.torso;
  const double L = torso.length;
  Doubles hems;
  for (const Edge& e : edges) if (e.tube == &torso && !e.atEnd) hems.push_back(e.edge((e.sweep[0] + e.sweep[1]) / 2));
  if (hemAt || hems.empty()) return std::nullopt;
  const auto least = [](const Doubles& all) { double m = INF; for (const double x : all) m = min(m, x); return m; };
  double most = -INF;
  for (const double h : hems) most = max(most, h);
  Doubles real;
  for (const double h : hems) if ((h - floor) * L <= 0.02) real.push_back(h);
  if (real.size() == hems.size() && (most - least(hems)) * L <= 0.02) return std::nullopt;
  return real.empty() ? Layered{std::nullopt, true} : Layered{least(real), false};
}

Opt<Limb> Tears::limb(const Tube& tube) const {
  const auto& t = c->t;
  if (&tube == &t.torso) return Limb::torso;
  if (&tube == &t.armL || &tube == &t.armR) return Limb::arm;
  if (&tube == &t.legL || &tube == &t.legR) return Limb::leg;
  return std::nullopt;
}
int Tears::seed(const Tube& tube, int n) const {
  const auto& t = c->t;
  const Tube* all[] = {&t.torso, &t.armL, &t.armR, &t.legL, &t.legR};
  int at = -1;
  for (int i = 0; i < 5 && at < 0; i++) if (all[i] == &tube) at = i;
  return at * 100 + n;
}

void Tears::draw(const Str& channel, const Tube& tube, const LoftOpts& o, Sink& sink, const Fn<void(const LoftOpts& o)>& run) {
  const PartDef* part = c->part;
  const auto limb = this->limb(tube);
  const double soft = part ? softOf(part, channel) : 0;
  const double L = tube.length;
  const double mid = o.theta ? ((*o.theta)[0] + (*o.theta)[1]) / 2 : 1.5 * PI;
  const auto fromAt = [from = o.from](double th) { return from.isFn() ? from(th) : from.orElse(0); };
  const auto toAt = [to = o.to](double th) { return to.isFn() ? to(th) : to.orElse(1); };
  const double span = (toAt(mid) - fromAt(mid)) * L;
  if (part && limb == Limb::torso && soft != 0 && span > 0.12) floor = min(floor, fromAt(mid));
  if (!part || off || c->condition < 2 || !limb || soft == 0 || (o.tear && !*o.tear) || (!AUTO(part->slot) && !(o.tear && *o.tear))) return run(o);
  const bool torn = c->condition >= 3;
  const int cols = toInt(round(orElse(o.cols, 16) * (o.theta ? 1.25 : 1.4)));
  const Fn<double(double theta, double t)> offAt = [offset = o.offset, fromAt, toAt](double th, double t) { return offset.isFn() ? offset((t - fromAt(th)) / either(toAt(th) - fromAt(th), 1), th, t) : offset.orElse(0); };
  LoftOpts out = o;
  bool changed = false;

  // the free hem: the lower edge on the body, the far end on a limb
  const bool atEnd = limb != Limb::torso;
  const double lip = !atEnd ? o.lipStart : o.lipEnd;
  const Fn<double(double theta)> mine = !atEnd ? Fn<double(double)>(fromAt) : Fn<double(double)>(toAt);
  const bool other = limb == Limb::torso && hemAt && abs(mine(mid) - *hemAt) * L > 0.006;
  if (lip != 0 && !other && span > (limb == Limb::torso ? 0.12 : 0.07) && !kept[static_cast<int>(*limb)] && std::none_of(edges.begin(), edges.end(), [&](const Edge& x) { return x.tube == &tube && abs(x.edge(mid) - mine(mid)) * L < 0.006; })) {
    const int s = toInt(fx::floor(c->rand(seed(tube, 1)) * 1e6));
    const double jag = (torn ? (limb == Limb::arm ? 0.05 : limb == Limb::leg ? 0.065 : 0.05) : limb == Limb::leg ? 0.036 : 0.03) * soft;
    // one sleeve, one trouser leg comes off short
    const char side = c->rand(limb == Limb::arm ? 41 : 43) < 0.5 ? 'L' : 'R';
    const double off = torn && limb != Limb::torso && on(tube, side) && span > (limb == Limb::arm ? 0.2 : 0.45) ? span * lerp(limb == Limb::arm ? 0.28 : 0.2, limb == Limb::arm ? 0.5 : 0.4, c->rand(limb == Limb::arm ? 42 : 44)) * min(1, soft * 1.4) : 0;
    const auto rag = ragged(s, cols, torn && limb == Limb::torso ? 2 : torn ? 1 : 0);
    const double most = max(0, span * 0.6 - off);
    Edge e;
    e.id = static_cast<int>(edges.size());
    e.tube = &tube, e.atEnd = atEnd, e.edge = mine;
    e.depth = [=](double th) { return (off + min(most, jag * rag(th))) / L; };
    e.max = (off + min(most, jag * 1.15)) / L;
    e.off = offAt(mid, mine(mid)), e.offAt = offAt;
    if (o.warp) e.warp = [warp = o.warp, fromAt, toAt](Vec3& p, double th, double t) { warp(p, (t - fromAt(th)) / either(toAt(th) - fromAt(th), 1), th, t); };
    e.channel = channel, e.sweep = o.theta ? *o.theta : V2{0, TAU};
    edges.push_back(std::move(e));
    if (limb == Limb::torso) hem = true;
  }
  // every layer and trim that reaches into a torn hem ends at the same ragged line
  const double m = 0.035 / L;
  List<const Edge*> starts, ends;
  List<int> used;
  for (const Edge& e : edges) {
    if (e.tube != &tube) continue;
    if (!(!e.atEnd ? fromAt(mid) > e.edge(mid) - m && fromAt(mid) < e.edge(mid) + e.max : toAt(mid) < e.edge(mid) + m && toAt(mid) > e.edge(mid) - e.max)) continue;
    used.push_back(e.id);
    (e.atEnd ? ends : starts).push_back(&e);
  }
  if (!starts.empty()) out.tearStart = [starts, fromAt](double th) {
    double all = 0;
    for (const Edge* e : starts) all = max(all, e->edge(th) + e->depth(th) - fromAt(th));
    return all;
  };
  if (!ends.empty()) out.tearEnd = [ends, toAt](double th) {
    double all = 0;
    for (const Edge* e : ends) all = max(all, toAt(th) - (e->edge(th) - e->depth(th)));
    return all;
  };
  if (!used.empty()) changed = true;

  // holes: decided by the first long piece on this limb, cut through every layer after it
  if (span > 0.2 && !includes(holed, &tube)) {
    holed.push_back(&tube);
    punch(tube, *limb, fromAt(mid), toAt(mid), soft, torn, offAt);
  }
  List<Hole> mineHoles;
  for (const Hole& h : holes) if (h.tube == &tube) mineHoles.push_back(h);
  if (!mineHoles.empty()) {
    for (const Hole& h : mineHoles) out.holes.push_back(h);
    changed = true;
    // enough rows that a hole has an edge to be cut along
    if (o.ks) {
      /* explicit rows: leave them */
    } else if (o.from.isFn() || o.to.isFn() || (o.steps && *o.steps != 0)) {
      if (o.steps && *o.steps != 0) out.steps = round(*o.steps * 1.5);
      else out.rows = round(o.rows.orElse(12) * 1.6);
    } else {
      out.rows = [rows = o.rows, mineHoles](double t) { return (rows.isFn() ? rows(t) : rows.orElse(16)) * (std::any_of(mineHoles.begin(), mineHoles.end(), [&](const Hole& h) { return abs(t - h.t) < h.reach * 1.6; }) ? 3.2 : 1); };
    }
  }
  if (!changed) return run(o);
  out.cols = cols;
  const int i0 = static_cast<int>(sink.idx.size());
  run(out);
  done.push_back({&sink, i0, static_cast<int>(sink.idx.size()), false, used});
}

void Tears::punch(const Tube& tube, Limb limb, double from, double to, double soft, bool torn, const Fn<double(double theta, double t)>& offAt) {
  const double L = tube.length;
  const auto r = [&](int n) { return c->rand(seed(tube, n)); };
  const auto add = [&](double t, double theta, double h, double w, int n) {
    // well inside the piece, or the hole would run into its hem
    if (t - (h * 1.5) / L < from + 0.03 / L || t + (h * 1.5) / L > to - 0.03 / L) return;
    const int s = toInt(fx::floor(r(n) * 1e6));
    const double hh = (h * (0.8 + 0.4 * soft)) / L;
    Hole hole;
    hole.t = t;
    hole.half = [=](double th) -> double {
      const double d = abs(wrap(th - theta)) / w;
      return d >= 1 ? 0 : hh * pow(1 - d * d, 0.6) * (0.62 + 0.76 * teeth(th * 3 + 0.9, 11, s));
    };
    hole.tube = &tube, hole.theta = theta, hole.reach = hh * 1.4, hole.off = offAt(theta, t);
    holes.push_back(std::move(hole));
  };
  if (limb == Limb::leg) {
    const char first = c->rand(45) < 0.5 ? 'L' : 'R';
    const bool here = on(tube, first);
    const double knee = tube.m("knee", 0.012);
    if (torn || here) add(knee, 90 * (PI / 180) + (r(2) - 0.5) * 0.3, torn && here ? 0.05 : 0.032, torn && here ? 0.85 : 0.6, 3);
    if (torn && !here) add(tube.m("hip", lerp(0.13, 0.2, r(4))), (r(5) < 0.5 ? 60 : 125) * (PI / 180), 0.03, 0.42, 6);
  } else if (limb == Limb::arm) {
    const char first = c->rand(46) < 0.5 ? 'L' : 'R';
    if (torn && on(tube, first)) add(tube.m("elbow", 0.004), PI + (r(2) - 0.5) * 0.3, 0.034, 0.75, 3);
  } else {
    const double lo = max(from, tube.m("belt", 0.03));
    const double hi = min(to, tube.m("chest", -0.02));
    if (hi - lo < 0.08 / L) return;
    // off the centre front, where the fastenings are
    const auto sideOf = [&](int n) { return r(n) < 0.5 ? 1.0 : -1.0; };
    add(lerp(lo, hi, lerp(0.12, 0.4, r(2))), 90 * (PI / 180) + sideOf(3) * lerp(0.55, 1.0, r(4)), torn ? 0.034 : 0.022, torn ? 0.34 : 0.24, 5);
    if (!torn) return;
    add(lerp(lo, hi, lerp(0.5, 0.85, r(6))), 270 * (PI / 180) + sideOf(7) * lerp(0.3, 0.9, r(8)), 0.03, 0.3, 9);
    add(lerp(lo, hi, lerp(0.55, 0.95, r(10))), 90 * (PI / 180) + sideOf(3) * -lerp(0.7, 1.25, r(11)), 0.024, 0.26, 12);
  }
}

const HemRag* Tears::hemRag(const Str& channel, double cols, int n) {
  const PartDef* part = c->part;
  if (!part || off || c->condition < 2) return nullptr;
  auto [it, fresh] = rags.try_emplace(n);
  if (fresh) {
    const double soft = softOf(part, channel);
    const int more = toInt(round(cols * 1.5));
    if (soft != 0) it->second = HemRag{ragged(toInt(fx::floor(c->rand(700 + n) * 1e6)), more, c->torn() ? 3 : 1), (c->torn() ? 0.13 : 0.04) * soft, more};
  }
  return it->second ? &*it->second : nullptr;
}

/** Where a point lies on a tube: t, theta, and how far outside the surface. */
Opt<V3> Tears::locate(const Tube& tube, Limb limb, const Vec3& p) const {
  if (limb != Limb::torso && (on(tube, 'L') ? p.x < 0 : p.x > 0)) return std::nullopt;
  const double s = limb == Limb::leg ? c->d.hipY - p.y : p.dot(tube.axis);
  const double t = tube.tOf(s);
  if (t < -0.02 || t > 1.02) return std::nullopt;
  const Ring ring = tube.ring(clamp(t, 0, 1));
  Vec3 q = p.clone().sub(ring.c);
  const double x = q.dot(tube.u);
  const double y = q.dot(tube.v);
  const double rx = either(x >= 0 ? ring.r[0] : ring.r[1], 1e-6);
  const double ry = either(y >= 0 ? ring.r[2] : ring.r[3], 1e-6);
  const double e = y >= 0 ? ring.e : ring.eb;
  double theta = atan2(spow(y / ry, e / 2), spow(x / rx, e / 2));
  if (theta < 0) theta += TAU;
  q = tube.point(ring, theta).sub(ring.c);
  return V3{t, theta, hyp(x, y) - hyp(q.dot(tube.u), q.dot(tube.v))};
}

bool Tears::gone(const Vec3& p, const List<int>* cut, bool hard) const {
  List<const Tube*> tubes;
  for (const Edge& e : edges) if (!includes(tubes, e.tube)) tubes.push_back(e.tube);
  for (const Hole& h : holes) if (!includes(tubes, h.tube)) tubes.push_back(h.tube);
  for (const Tube* tube : tubes) {
    const Limb limb = *this->limb(*tube);
    const auto at = locate(*tube, limb, p);
    if (!at || (*at)[2] > (limb == Limb::leg ? 0.06 : 0.12)) continue;
    const auto [t, theta, out] = *at;
    const double m = 0.035 / tube->length;
    for (const Edge& e : edges) {
      if (e.tube != tube || (cut && includes(*cut, e.id)) || (hard && out > e.off + 0.011)) continue;
      const double edge = e.edge(theta);
      const double d = e.depth(theta);
      if (e.atEnd ? t > edge - d && t < edge + m : t < edge + d && t > edge - m) return true;
    }
    if (!cut) for (const Hole& h : holes) if (h.tube == tube && !(hard && out > h.off + 0.011) && abs(t - h.t) < h.half(theta)) return true;
  }
  return false;
}

void Tears::fray(MeshBuilder& b) {
  for (int k = 0; k < static_cast<int>(edges.size()); k++) {
    const Edge& e = edges[k];
    Sink& sink = b.sink(e.channel);
    const int i0 = static_cast<int>(sink.idx.size());
    const double sgn = e.atEnd ? 1 : -1;
    const int count = c->torn() ? 8 : 4;
    for (int i = 0; i < count; i++) {
      const auto r = [&](int j) { return c->rand(900 + k * 97 + i * 7 + j); };
      const double theta = lerp(e.sweep[0], e.sweep[1], (i + 0.15 + 0.7 * r(0)) / count);
      const double t = e.edge(theta) - sgn * e.depth(theta);
      if (t < 0.02 || t > 0.98) continue;
      Vec3 p, q, n, dir;
      e.tube->surf(t, theta, p, n);
      e.tube->surf(t + sgn * 0.02, theta, q, dir);
      dir.copy(q).sub(p).normalize();
      Vec3 at = p.clone().addScaledVector(n, e.offAt(theta, t) + 0.001);
      // a sleeve that hangs wide takes its threads with it
      if (e.warp) e.warp(at, theta, t);
      at.addScaledVector(dir, -0.004);
      const double len = lerp(0.018, 0.05, r(1)) * (c->torn() ? 1.25 : 1);
      // across the hem, so a thread can lean either way
      const Vec3 side = Vec3().crossVectors(n, dir).multiplyScalar((r(2) - 0.5) * 0.9);
      List<Vec3> pts;
      for (const double f : {0.0, 0.35, 0.7, 1.0}) pts.push_back(at.clone().addScaledVector(dir, len * f).addScaledVector(side, len * f * f).addScaledVector(n, 0.004 * sin(PI * f) - 0.003 * f));
      Skin skin{};
      e.tube->skin(t, skin);
      sweep(sink, pts, [](double f) { return Girth(0.0016 * (1 - 0.6 * f)); }, skin, {.cols = 4});
    }
    exempt(sink, i0, static_cast<int>(sink.idx.size()));
  }
}

void Tears::clip(MeshBuilder& b) {
  if (edges.empty() && holes.empty()) return;
  for (auto& [channel, made] : b.sinks) {
    Sink& sink = *made;
    const bool hard = softOf(c->part, channel) == 0;
    List<const Done*> safe;
    for (const Done& d : done) if (d.sink == &sink) safe.push_back(&d);
    const List<int>& idx = sink.idx;
    const Doubles& pos = sink.pos;
    List<int> out;
    for (int i = 0; i < static_cast<int>(idx.size()); i += 3) {
      const Done* mine = nullptr;
      for (const Done* d : safe) if (i >= d->from && i < d->to) { mine = d; break; }
      if (!(mine && mine->exempt)) {
        const int a = idx[i] * 3, b2 = idx[i + 1] * 3, c2 = idx[i + 2] * 3;
        const Vec3 p((pos[a] + pos[b2] + pos[c2]) / 3, (pos[a + 1] + pos[b2 + 1] + pos[c2 + 1]) / 3, (pos[a + 2] + pos[b2 + 2] + pos[c2 + 2]) / 3);
        if (gone(p, mine ? &mine->edges : nullptr, hard)) continue;
      }
      for (int k = 0; k < 3; k++) out.push_back(idx[i + k]);
    }
    sink.idx = std::move(out);
  }
}

List<Cover> Tears::exposed() const {
  List<Cover> out;
  for (const Edge& e : edges) {
    const double L = e.tube->length;
    double lo = INF, hi = -INF;
    for (int i = 0; i < 24; i++) {
      const double th = (double(i) / 24) * TAU;
      const double edge = e.edge(th);
      const double far = e.atEnd ? edge - e.depth(th) : edge + e.depth(th);
      lo = min(lo, edge, far);
      hi = max(hi, edge, far);
    }
    out.push_back({e.tube->name, lo - 0.015 / L, hi + 0.015 / L});
  }
  for (const Hole& h : holes) out.push_back({h.tube->name, h.t - h.reach - 0.012 / h.tube->length, h.t + h.reach + 0.012 / h.tube->length});
  return out;
}

List<Cover> uncover(const List<Cover>& covers, const List<Cover>& open) {
  List<Cover> out = covers;
  for (const Cover& o : open) {
    List<Cover> next;
    for (const Cover& c : out) {
      if (c.tube != o.tube || o.to <= c.from || o.from >= c.to) {
        next.push_back(c);
        continue;
      }
      if (o.from > c.from) next.push_back({c.tube, c.from, o.from});
      if (o.to < c.to) next.push_back({c.tube, o.to, c.to});
    }
    out = std::move(next);
  }
  return out;
}

}  // namespace fx::parts
