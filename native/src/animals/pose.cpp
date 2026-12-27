#include "pose.h"

namespace fx::animals {
namespace {

const Vec3 X{1, 0, 0}, Y{0, 1, 0}, Z{0, 0, 1}, ONE{1, 1, 1};
/** A turn about an axis, in degrees. */
Quat about(const Vec3& axis, double deg) { Quat q; q.setFromAxisAngle(axis, deg * DEG); return q; }

}  // namespace

APose& APose::turn(std::string_view bone, double x, double y, double z) {
  if (!skel.has(bone) || (x == 0 && y == 0 && z == 0)) return *this;
  Quat* q = turns.get(bone);
  if (!q) turns.set(bone, Quat()), q = turns.get(bone);
  q->multiply(about(Y, y)).multiply(about(X, x)).multiply(about(Z, z));
  return *this;
}
APose& APose::both(std::string_view name, double x, double y, double z) {
  return turn("Left" + Str(name), x, y, z).turn("Right" + Str(name), x, -y, -z);
}
APose& APose::spread(const List<Str>& bones, const Turn& t) {
  const double sum = max(1.0, double(bones.size()));
  for (const Str& b : bones) turn(b, -t.up / sum, t.left / sum, -t.tilt / sum);
  return *this;
}
APose& APose::level(double much) {
  double up = this->up;
  for (const auto* chain : {&skel.roles.front, &skel.roles.neck})
    for (const Str& b : *chain) if (const Quat* q = turns.get(b)) up -= (2 * atan2(q->x, q->w)) / DEG;
  return head({.up = -up * much});
}
APose& APose::spine(const Spine& o) {
  const auto& [front, back, neck_, head_, jaw_, tail_, ears_, eye_, lid_, wing_] = skel.roles;
  const double a = o.arch / 2, l = o.left / 2, t = o.twist / 2, f = double(front.size()), b = double(back.size());
  for (const Str& e : front) turn(e, a / f, l / f, t / f);
  for (const Str& e : back) turn(e, -a / b, -l / b, -t / b);
  return *this;
}
APose& APose::tail(const Tail& o) {
  const List<Str>& t = skel.roles.tail;
  const int n = static_cast<int>(t.size());
  for (int i = 0; i < n; i++) {
    const double root = i == 0 ? 1 : 0, s = sin(TAU * (o.at - (o.turns * i) / max(1, n))) * o.wave * (0.5 + 0.5 * (double(i) / max(1, n - 1)));
    turn(t[i], o.up * root + o.curl / n + sin(TAU * (o.at - (o.turns * i) / max(1, n))) * o.dip, -(o.left * root + o.sweep / n + s), 0);
  }
  return *this;
}
APose& APose::look(double left, double up) {
  if (!skel.roles.eye.empty()) for (const char* s : {"Left", "Right"}) turn(s + skel.roles.eye, -up, left);
  return *this;
}
APose& APose::ears(const Ears& o, char side) {
  if (skel.roles.ears.empty()) return *this;
  const Str& e = skel.roles.ears[0];
  if (side != 'R') turn("Left" + e, -o.back, o.turn * 1, -o.out * 1);
  if (side != 'L') turn("Right" + e, -o.back, o.turn * -1, -o.out * -1);
  return *this;
}
bool APose::means(std::string_view id, int leg) const {
  const LegDef& l = skel.legs[leg];
  return id == "*" || l.id == id || (id.size() == 1 && l.kind == (id == "F" ? "fore" : id == "H" ? "hind" : "mid"));
}
APose& APose::leg(std::string_view id, const LegSet& o) {
  for (size_t i = 0; i < legs.size(); i++) {
    if (!means(id, static_cast<int>(i))) continue;
    LegPose& g = legs.data()[i].second;
    if (o.out) g.out = *o.out;
    if (o.up) g.up = *o.up;
    if (o.ahead) g.ahead = *o.ahead;
    if (o.flat) g.flat = *o.flat;
    if (o.tip) g.tip = *o.tip;
    if (o.curl) g.curl = *o.curl;
    if (o.flex) g.flex = *o.flex;
    if (o.lay) g.lay = *o.lay;
    if (o.splay) g.splay = *o.splay;
    if (o.toe) g.toe = *o.toe;
    if (o.free) g.free = *o.free;
    if (!o.joints.empty()) g.joints = o.joints;
  }
  return *this;
}
APose& APose::shift(std::string_view id, const LegShift& o) {
  for (size_t i = 0; i < legs.size(); i++) {
    if (!means(id, static_cast<int>(i))) continue;
    LegPose& g = legs.data()[i].second;
    if (o.out) g.out += *o.out;
    if (o.up) g.up += *o.up;
    if (o.ahead) g.ahead += *o.ahead;
    if (o.tip) g.tip += *o.tip;
    if (o.flex) g.flex += *o.flex;
    if (o.splay) g.splay += *o.splay;
    if (o.toe) g.toe += *o.toe;
  }
  return *this;
}
APose& APose::toward(const APose& o, double k) {
  if (k <= 0) return *this;
  const auto go = [k](double& a, double b) { a = lerp(a, b, k); };
  go(x, o.x), go(y, o.y), go(z, o.z), go(up, o.up), go(left, o.left), go(roll, o.roll), go(lie, o.lie), go(sink, o.sink), go(draft, o.draft), go(gape, o.gape), go(shut, o.shut);
  for (auto& [id, l] : legs) {
    const LegPose& m = *o.legs.find(id);
    go(l.out, m.out), go(l.up, m.up), go(l.ahead, m.ahead), go(l.flat, m.flat), go(l.tip, m.tip), go(l.curl, m.curl), go(l.flex, m.flex), go(l.lay, m.lay), go(l.splay, m.splay), go(l.toe, m.toe), go(l.free, m.free);
    l.joints.resize(std::max(l.joints.size(), m.joints.size()), 0.0);
    for (size_t i = 0; i < l.joints.size(); i++) go(l.joints[i], i < m.joints.size() ? m.joints[i] : 0.0);
  }
  for (auto& [b, q] : turns) { const Quat* t = o.turns.get(b); q.slerp(t ? *t : Quat(), k); }
  for (const auto& [b, q] : o.turns) if (!turns.get(b)) { Quat own; turns.set(b, own.slerp(q, k)); }
  const V3 one{1, 1, 1};
  for (auto& [b, s] : scales) { const V3* t = o.scales.get(b); for (int i = 0; i < 3; i++) go(s[i], (t ? *t : one)[i]); }
  for (const auto& [b, t] : o.scales) if (!scales.get(b)) { V3 s = one; for (int i = 0; i < 3; i++) go(s[i], t[i]); scales.set(b, s); }
  if (muzzle || o.muzzle) {
    const double a = muzzle ? muzzle.k : 0, b = o.muzzle ? o.muzzle.k : 0;
    if (!muzzle) muzzle = o.muzzle;
    muzzle.k = lerp(a, b, k);
  }
  return *this;
}
APose& APose::breathe(double at, double much) {
  const double s = sin(TAU * at) * much;
  y += 0.004 * s;
  spine({.arch = 1.1 * s});
  neck({.up = 1.4 * s});
  return *this;
}

Solver::Solver(const Skel& skel, double jawOpen, double lidShut, const Probes* probes) : skel(skel), jawOpen(jawOpen), lidShut(lidShut), probes(probes) {
  const List<Vec3>& at = skel.at;
  const List<int>& parent = skel.parent;
  for (size_t i = 0; i < at.size(); i++) off.push_back(parent[i] < 0 ? at[i] : at[i].clone().sub(at[parent[i]]));
  world.resize(at.size());
  for (const LegDef& def : skel.legs) {
    LegRest l;
    l.def = &def;
    for (const Str& b : def.bones) l.bones.push_back(skel.index[b]);
    l.toe = skel.index[def.toe];
    List<Vec3>& v = l.v;
    for (size_t i = 0; i < l.bones.size(); i++) v.push_back(at[i + 1 < l.bones.size() ? l.bones[i + 1] : l.toe].clone().sub(at[l.bones[i]]));
    for (size_t i = 1; i < v.size(); i++) {
      Vec3 n = Vec3().crossVectors(v[i - 1], v[i]);
      const double s = n.length() / (v[i - 1].length() * v[i].length());
      // (joints down a leg bend one way and the other in turn; one that is all but straight goes by its neighbour, or by what the leg says)
      if (def.axis) {
        Vec3 own = def.axis;
        own.multiplyScalar(i % 2 ? 1 : -1);
        l.axis.push_back(s > 0.05 && abs(n.dot(own)) > 0.5 * n.length() ? n.normalize().multiplyScalar(sign(n.dot(own))) : own);
      } else l.axis.push_back(s > 0.02 ? n.normalize() : !l.axis.empty() ? l.axis.back().clone().negate() : Vec3(1, 0, 0));
      const double d = Vec3().crossVectors(v[i - 1], v[i]).dot(l.axis[i - 1]);
      l.bent.push_back(atan2(d, v[i - 1].dot(v[i])));
    }
    l.hang = parent[l.bones[0]];
    l.ball = at[l.toe];
    for (size_t i = 0; i + 1 < v.size(); i++) l.fold.push_back(i < def.fold.size() ? def.fold[i] : 1);
    for (const Vec3& e : v) l.length += e.length();
    legs.push_back(std::move(l));
  }
  if (legs.empty()) L = either(at[0].y, 1);
  else {
    double sum = 0;
    for (const LegRest& l : legs) sum = sum + (at[l.bones[0]].y - l.ball.y);
    L = sum / double(legs.size());
  }
}

/** The bones carried on from the root by their own turns. */
void Solver::walk(const AFrame& f) {
  const List<int>& parent = skel.parent;
  for (size_t i = 0; i < parent.size(); i++) {
    Where& w = world[i];
    const int up = parent[i];
    const Opt<V3>& s = f.scale[i];
    const Vec3 size = s ? Vec3(*s) : ONE;
    w.scaled = false;
    if (up < 0) {
      w.p = f.root;
      w.q = f.q[i];
      if (s) w.m.compose(w.p, w.q, size), w.scaled = true;
      continue;
    }
    const Where& u = world[up];
    if (s || u.scaled) w.m.compose(off[i], f.q[i], size).premultiply(u.scaled ? u.m : Mat4().compose(u.p, u.q, ONE)), w.scaled = true;
    if (u.scaled) w.p.copy(off[i]).applyMatrix4(u.m);
    else w.p.copy(off[i]).applyQuaternion(u.q).add(u.p);
    w.q.copy(u.q).multiply(f.q[i]);
  }
}
Vec3& Solver::carry(int bone, Vec3& v) const {
  const Where& w = world[bone];
  return w.scaled ? v.applyMatrix4(w.m) : v.applyQuaternion(w.q).add(w.p);
}
/** The lowest the trunk comes, by its probes. */
double Solver::lowest() const {
  if (!probes) return world[0].p.y - L * 0.3;
  const Probes& pr = *probes;
  double low = INF;
  Vec3 v;
  for (size_t i = 0; i < pr.at.size() / 3; i++) {
    double y = 0;
    for (int k = 0; k < 4; k++) {
      const double w = pr.sw[i * 4 + k];
      if (w == 0) continue;
      const int b = pr.si[i * 4 + k];
      const Vec3& r = skel.at[b];
      y += w * carry(b, v.set(pr.at[i * 3] - r.x, pr.at[i * 3 + 1] - r.y, pr.at[i * 3 + 2] - r.z)).y;
    }
    if (y < low) low = y;
  }
  return low;
}

AFrame Solver::solve(APose& p) {
  AFrame f;
  f.root = skel.at[0].clone().add(Vec3(p.x * L, p.y * L, p.z * L));
  f.q.resize(skel.names.size());
  f.scale.resize(skel.names.size());
  for (const auto& [b, q] : p.turns) f.q[skel.index[b]] = q;
  for (const auto& [b, s] : p.scales) if (skel.has(b)) f.scale[skel.index[b]] = s;
  f.q[0].premultiply(about(Z, p.roll)).premultiply(about(X, -p.up)).premultiply(about(Y, p.left));
  const Str &jaw = skel.roles.jaw, &lid = skel.roles.lid;
  if (!jaw.empty()) f.q[skel.index[jaw]].multiply(about(X, p.gape - jawOpen));
  if (!lid.empty() && p.shut != 0) for (const double g : {1.0, -1.0}) {
    const auto [x, y, z] = skel.lidAxis;
    f.q[skel.index[(g > 0 ? "Left" : "Right") + lid]].multiply(Quat().setFromAxisAngle({x, y * g, z * g}, p.shut * lidShut * DEG));
  }
  // the shoulder blades go with the forelegs
  for (size_t i = 0; i < legs.size(); i++) {
    const Str& b = legs[i].def->blade;
    const LegPose& g = p.legs.data()[i].second;
    if (!b.empty()) f.q[skel.index[b]].multiply(about(X, -clamp(g.ahead * 26 * (1 - g.free), -18, 18)));
  }
  walk(f);
  if (p.lie > 0) {
    const double y = f.root.y - lowest() - p.sink * L;
    f.root.y = lerp(f.root.y, y, clamp(p.lie, 0, 1));
    walk(f);
  }
  if (p.muzzle && p.muzzle.k > 0) stoop(f, p, p.muzzle);
  for (size_t i = 0; i < legs.size(); i++) leg(legs[i], p.legs.data()[i].second, f, p.through);
  walk(f);
  if (!p.through) lay(f);
  if (p.draft != 0) f.root.y -= p.draft * L, walk(f);
  return f;
}

/** The neck, and the forehand if it must, brought down until the muzzle is where it is asked. */
void Solver::stoop(AFrame& f, APose& p, const APose::Muzzle& m) {
  if (!nose) return;
  List<int> neck;
  for (const Str& n : skel.roles.neck) neck.push_back(skel.index[n]);
  const int head = skel.index[skel.roles.head];
  const Vec3 root = f.root;
  const List<Quat> q = f.q;
  // (most of it at the root of the neck, where it hangs on the shoulders)
  Doubles w;
  double sum = 0;
  for (size_t i = 0; i < neck.size(); i++) w.push_back(1.5 - double(i) / max(1, static_cast<int>(neck.size())));
  for (double e : w) sum += e;
  sum = either(sum, 1);
  const auto put = [&](double bend, double bow, double k) -> double {
    f.root = root;
    f.root.y -= 0.24 * bow * L * k;
    f.root.z -= 0.05 * bow * L * k;
    f.q[0].copy(q[0]).multiply(about(X, 20 * bow * k));
    for (size_t i = 0; i < neck.size(); i++) f.q[neck[i]].copy(q[neck[i]]).multiply(about(X, ((bend * w[i]) / sum) * k));
    f.q[head] = q[head];
    walk(f);
    const Quat want = world[skel.parent[head]].q.clone().invert().multiply(about(X, -m.pitch)).multiply(q[head]);
    f.q[head].slerp(want, k);
    walk(f);
    Vec3 tail = nose->at;
    return carry(nose->bone, tail).y;
  };
  const double goal = m.y * L, most = m.bend ? *m.bend : 45 + 35 * double(neck.size());
  double bow = 0, bend = 0, low = INF;
  int hit = -1;
  // (the first bend that gets there: a long neck curled on past its lowest point comes up again)
  for (int i = 0; i <= 18 && hit < 0; i++) {
    const double v = (most * i) / 18, y = put(v, 0, 1);
    if (y <= goal) hit = i;
    if (y < low) low = y, bend = v;
  }
  if (hit > 0) {
    double a = (most * (hit - 1)) / 18, b = (most * hit) / 18;
    for (int i = 0; i < 8; i++) { const double c = (a + b) / 2; if (put(c, 0, 1) > goal) a = c; else b = c; }
    bend = (a + b) / 2;
  } else if (hit < 0) {
    double a = 0, b = 1;
    for (int i = 0; i < 12; i++) { const double c = (a + b) / 2; if (put(bend, c, 1) > goal) a = c; else b = c; }
    bow = (a + b) / 2;
  }
  put(bend, bow, clamp(m.k, 0, 1));
  const double wide = bow * clamp(m.k, 0, 1);
  for (size_t i = 0; i < legs.size(); i++) if (legs[i].def->kind == "fore") p.legs.data()[i].second.out += 0.2 * wide;
}

/** A tail does not go into the ground: each bone of it that would is turned up until its end lies on it. */
void Solver::lay(AFrame& f) {
  List<int> t;
  for (const Str& e : skel.roles.tail) t.push_back(skel.index[e]);
  const int n = static_cast<int>(t.size());
  if (!n || world[t[0]].p.y > 3 * L) return;
  for (int i = 0; i < n; i++) {
    const Where w = world[t[i]];
    if (i == n - 1 && n < 2) break;
    const Vec3 long_ = i < n - 1 ? off[t[i + 1]] : off[t[n - 1]];
    const double l = either(long_.length(), 1e-6);
    Vec3 d = long_.clone().applyQuaternion(w.q);
    const auto thick = [&](int j) { return j < static_cast<int>(tailThick.size()) ? tailThick[j] : 0.02; };
    const double low = i < n - 1 ? thick(i + 1) : 0.5 * thick(i), want = min(0.96, (low - w.p.y) / l), y = d.y / l;
    if (y >= want) continue;
    // (one that hangs nearly straight down is laid out behind, or it would change sides in a moment as it swings)
    const double flat = hypot(d.x, d.z) / l;
    Vec3 to = Vec3(0, 0, -0.5 * (1 - smoothstep(0, 0.5, flat))).applyQuaternion(world[skel.parent[t[0]]].q).setY(0);
    to.x += d.x / l;
    to.z += d.z / l;
    if (to.lengthSq() < 1e-8) to.set(0, 0, -1);
    to.normalize().multiplyScalar(sqrt(max(0, 1 - want * want))).setY(want);
    const Quat turn = Quat().setFromUnitVectors(d.multiplyScalar(1 / l), to), up = world[skel.parent[t[i]]].q;
    f.q[t[i]].premultiply(up.clone().invert().multiply(turn).multiply(up));
    walk(f);
  }
}

void Solver::leg(const LegRest& l, const LegPose& g, AFrame& f, bool through) {
  const Where &up = world[l.hang];
  const Vec3 at = world[l.bones[0]].p;
  const int m = static_cast<int>(l.v.size());
  const double side = l.def->side;
  const Quat back = up.q.clone().invert();
  const Vec3 target(l.ball.x + g.out * side * L, l.ball.y + g.up * L, l.ball.z + g.ahead * L);
  // everything in the space of the bone the leg hangs on
  const Vec3 to = target.clone().sub(at).applyQuaternion(back);
  const List<Vec3>& v = l.v;
  List<Quat> q(m);
  const double lay = clamp(g.lay, 0, 1);
  const Vec3 last = v[m - 1];
  const int n = lay > 0 && m > 2 ? m - 1 : m;
  const Vec3 flat = Vec3(sin(g.toe * DEG * side), 0, cos(g.toe * DEG)).applyQuaternion(back).multiplyScalar(last.length());
  Doubles bends(m);
  const auto chain = [&](const Vec3& end, int count) -> Vec3 {
    // folded by `k` in every joint, how far is the end?
    const auto bend = [&](double k) {
      for (int i = 0; i < count - 1; i++) {
        const double more = l.fold[i] * k + (i == count - 2 && count == m ? g.flex * DEG : 0);
        bends[i] = clamp(more, -l.bent[i] + 0.04, PI * 0.94 - l.bent[i]);
      }
    };
    const auto reach = [&]() {
      Vec3 e = v[count - 1];
      for (int i = count - 2; i >= 0; i--) e.applyAxisAngle(l.axis[i], bends[i]).add(v[i]);
      return e;
    };
    const double far = end.length();
    double a = -2, b = 3.2;
    for (int i = 0; i < 26; i++) { const double k = (a + b) / 2; bend(k); if (reach().length() > far) a = k; else b = k; }
    bend((a + b) / 2);
    Vec3 e = reach();
    q[0].setFromUnitVectors(e.clone().normalize(), end.clone().normalize());
    if (g.splay != 0) q[0].premultiply(Quat().setFromAxisAngle(end.clone().normalize(), -g.splay * side * DEG));
    for (int i = 0; i < count - 1; i++) q[i + 1].setFromAxisAngle(l.axis[i], bends[i]);
    return e.applyQuaternion(q[0]);
  };
  Vec3 end = chain(to, m);
  if (n < m) {
    // the last long bone lies on the ground, and the leg is brought to its upper end instead
    Quat whole;
    for (const Quat& e : q) whole.multiply(e);
    const Vec3 own = last.clone().applyQuaternion(whole), way = own.clone().normalize().lerp(flat.clone().normalize(), lay).normalize().multiplyScalar(last.length());
    const Vec3 e = chain(to.clone().sub(way), n);
    Quat above;
    for (int i = 0; i < n; i++) above.multiply(q[i]);
    q[m - 1].copy(above.clone().invert()).multiply(Quat().setFromUnitVectors(last.clone().applyQuaternion(above).normalize(), way.clone().normalize())).multiply(above);
    end = e.clone().add(way);
  }
  f.short_[l.def->id] = g.free >= 1 ? 0 : (end.distanceTo(to) / L) * (1 - g.free);
  const double free = clamp(g.free, 0, 1);
  const auto joint = [&](int i) { return i < static_cast<int>(g.joints.size()) ? g.joints[i] : 0.0; };
  if (free > 0) for (int i = 0; i < m; i++) q[i].slerp(Quat().setFromAxisAngle(X, -joint(i) * DEG).premultiply(i ? Quat() : Quat().setFromAxisAngle(Z, g.splay * side * DEG)), free);
  if (free > 0 && !through) {
    // (a leg that is only swung does not go into the ground either: all of it is turned up at the hip until its foot lies there)
    Vec3 e = v[m - 1];
    for (int i = m - 2; i >= 0; i--) e.applyQuaternion(q[i + 1]).add(v[i]);
    e.applyQuaternion(q[0]).applyQuaternion(up.q);
    const double far = either(e.length(), 1), low = clamp((l.ball.y * 0.8 - at.y) / far, -1, 0.9);
    if (e.y / far < low) {
      Vec3 to2(e.x, 0, e.z);
      if (to2.lengthSq() < 1e-6) to2.set(side, 0, 0).applyQuaternion(up.q).setY(0);
      to2.normalize().multiplyScalar(sqrt(1 - low * low)).setY(low);
      q[0].premultiply(back.clone().multiply(Quat().setFromUnitVectors(e.multiplyScalar(1 / far), to2)).multiply(up.q));
    }
  }
  for (int i = 0; i < m; i++) f.q[l.bones[i]] = q[i];
  // the foot: as the ground has it, or hanging from the leg
  Quat ground = up.q;
  for (const Quat& x : q) ground.multiply(x);
  const Quat level = Quat().setFromAxisAngle(Y, g.toe * side * DEG).multiply(Quat().setFromAxisAngle(X, g.tip * DEG));
  const Quat hang = Quat().setFromAxisAngle(X, lerp(g.curl, -joint(m), free) * DEG);
  const double on = clamp(g.flat, 0, 1) * (1 - free);
  f.q[l.toe].copy(hang).slerp(ground.invert().multiply(level), on);
}

// ---- shapes of time ---------------------------------------------------------------------------------------------------------------------------
double waterline(const Skel& skel, double L, double at) {
  const Vec3& n = skel.at[skel.index[skel.roles.neck.empty() ? skel.roles.head : skel.roles.neck[0]]];
  return lerp(n.y, skel.at[0].y, at) / L;
}
double submerged(const Skel& skel, double L) {
  double top = -INF;
  for (const Vec3& v : skel.at) top = max(top, v.y);
  return (1.4 * top) / L;
}
double keys(double t, const V2* k, int n) {
  if (t <= k[0][0]) return k[0][1];
  if (t >= k[n - 1][0]) return k[n - 1][1];
  int i = 0;
  while (t > k[i + 1][0]) i++;
  const auto slope = [&](int j) -> double {
    if (j <= 0 || j >= n - 1) return 0;
    const double a = (k[j][1] - k[j - 1][1]) / (k[j][0] - k[j - 1][0]), b = (k[j + 1][1] - k[j][1]) / (k[j + 1][0] - k[j][0]);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  const double h = k[i + 1][0] - k[i][0], u = (t - k[i][0]) / h, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * k[i][1] + (u3 - 2 * u2 + u) * h * slope(i) + (-2 * u3 + 3 * u2) * k[i + 1][1] + (u3 - u2) * h * slope(i + 1);
}

}  // namespace fx::animals
