#include "cord.h"

#include "core/math.h"
#include "three/scene.h"
#include "userdata.h"

namespace fx {

namespace {

/** The step the points are moved by, seconds; a frame longer than `LONG` is not followed but hung still. */
constexpr double H = 1.0 / 480, LONG = 0.12, G = 9.81;
/** How hard it lies on the ground: the share of its weight that holds it there. */
constexpr double RUB = 0.7;
constexpr double FAST = 90;

double within(double x, double lo, double hi) { return min(max(x, lo), hi); }
/** How many joints a cord moves by. */
int jointsOf(const props::PropCord& def) { return def.points ? toInt(*def.points) : toInt(within(fx::round(def.length / 0.085), 8, 30)); }

}  // namespace

Doubles cordBones(const props::PropCord& def) {
  const int n = 2 * jointsOf(def);
  Doubles out(n + 1);
  for (int i = 0; i <= n; i++) out[i] = (def.length * i) / n;
  return out;
}

List<Cord*> cordsOf(const Object3D* prop) {
  List<Cord*> out;
  for (const auto& cord : saidBy(prop).cords) out.push_back(cord.get());
  return out;
}
Cord* cordOf(const Object3D* prop, std::string_view name) {
  for (const auto& cord : saidBy(prop).cords) if (name.empty() || cord->name == name) return cord.get();
  return nullptr;
}

Cord::Cord(Object3D* object, Str name, const props::PropCord& def, const List<Mesh*>& meshes, const List<Mesh*>& spread, bool mirror)
    : name(std::move(name)), def(def), length(def.length), object(object), mirror(mirror) {
  const int joints = jointsOf(def);
  n = joints + 1 + (def.tip != 0 ? 1 : 0);
  points.resize(n);
  p.resize(n * 3), q.resize(n * 3), s.resize(n * 3);
  seg.resize(n - 1);
  // the weight of each point: thinner towards the end, and what hangs there
  w.resize(n), air.resize(n);
  for (int i = 0; i < n; i++) w[i] = 1 / max(1 - (1 - def.taper) * (double(i) / joints), 0.05);
  load(def.weight);
  for (Mesh* mesh : meshes) take(mesh);
  for (Mesh* mesh : spread) take(mesh, true);
  frames.resize(rings.size() * 12);
  lie();
}

/** How heavy what hangs at the end is, against the whole of the cord. */
void Cord::load(double weight) {
  const int end = n - 1, joints = end - (def.tip != 0 ? 1 : 0);
  w[end] = w[joints] = 1 / max(weight * joints + max(def.taper, 0.05), 0.05);
  heavy = weight;
}

Cord& Cord::tie(Object3D* to, const Vec3& at) {
  if (!to) return untie();
  const bool had = fast.has_value();
  fast = Fast{.object = to, .at = at};
  flight.reset(), lies.reset();
  if (!had && !fresh) farWas = end();
  return *this;
}
Cord& Cord::tie(const Vec3& to) {
  const bool had = fast.has_value();
  fast = Fast{.object = nullptr, .at = to};
  flight.reset(), lies.reset();
  if (!had && !fresh) farWas = end();
  return *this;
}
Cord& Cord::untie() {
  fast.reset(), flight.reset(), lies.reset();
  return *this;
}

Cord& Cord::fly(const Vec3& to, const Throw& o) {
  fast.reset(), lies.reset();
  flight = Flight{.to = to, .from = {}, .way = {}, .t = 0, .len = o.time, .holds = o.holds, .begun = false};
  thrown = true;
  return *this;
}

Cord& Cord::swing(const Opt<Vec3>& way, double much) {
  if (!way || much <= 0) whirled = 0;
  else whirled = min(much, 1), round = way->clone().normalize();
  return *this;
}

Cord& Cord::loose(bool on) {
  thrown = on;
  if (!on) open = 0;
  load(def.weight * (on ? 0.12 : 1));
  return *this;
}

Cord& Cord::back() {
  if (!fast && !thrown) return *this;
  untie();
  loose(false);
  length = def.length;
  open = whirled = 0;
  fresh = true;
  return *this;
}

Cord& Cord::settle() {
  fresh = true;
  return *this;
}

void Cord::update(double dt, const CordAround& around) {
  object->updateWorldMatrix(true, false);
  size = object->matrixWorld.getMaxScaleOnAxis();
  const double m = mirror ? -1 : 1;
  root.set(m * def.at[0], def.at[1], def.at[2]).applyMatrix4(object->matrixWorld);
  way.set(m * def.out[0], def.out[1], def.out[2]).transformDirection(object->matrixWorld);
  const bool has = other && def.other && around.other;
  if (has) hand = *around.other;
  if (held != has) held = has, handWas = hand;
  // (what the other hand has not got is still in the coil)
  if (!thrown && !fast && def.idle) length = held ? def.length : *def.idle;
  if (fast) far = end();
  // (a clip put at another moment, a tab that was away: it is not followed there)
  const double jump = root.distanceTo(rootWas);
  const bool still = dt <= 0 && jump < 1e-4;
  if (fresh) hang(around);
  else if (dt > LONG || (dt <= 0 && !still) || jump > 0.4 * size + 12 * dt) hang(around);
  else if (dt > 0) move(dt, around, def.drag, H);
  else return;
  rootWas = root, wayWas = way, handWas = hand, farWas = far;
  if (around.solids) solidsWas = *around.solids;
  for (int i = 0; i < n; i++) points[i].fromArray(p, i * 3);
  // what is at the end opens as it is swung round, and stays open once it is thrown
  if (def.opens) {
    const props::PropCord::Opens& o = *def.opens;
    const int e = (n - 1) * 3;
    const double speed = hypot(s[e], s[e + 1], s[e + 2]) / size, to = thrown ? (lies ? o.holds : 1) : o.thrown ? 0 : smoothstep(o.from, o.from + 2.5, speed);
    open += (to - open) * (1 - exp(-dt * (thrown ? o.rate : 5)));
  }
  bend(dt);
}

// ---- the chain ---------------------------------------------------------------------

/** Where the end is made fast, in the scene. */
Vec3 Cord::end() const {
  return fast->object ? fast->object->localToWorld(fast->at.clone()) : fast->at;
}

void Cord::measure() {
  const int joints = n - 1 - (def.tip != 0 ? 1 : 0);
  const double l = (length * size) / joints;
  for (int i = 0; i < joints; i++) seg[i] = l;
  if (def.tip != 0) seg[joints] = def.tip * size;
}

/** Let it hang still from where it is: as it lies in the hand at rest, then a second and a half of falling through something thick. */
void Cord::hang(const CordAround& around) {
  fresh = false;
  if (!flight) {
    shape(p);
    for (int i = 0; i < n; i++) Vec3().fromArray(p, i * 3).applyMatrix4(object->matrixWorld).toArray(p, i * 3);
    // (with its end fast somewhere: along the way there)
    if (fast) for (int i = 0; i < n; i++) root.clone().lerp(far, double(i) / (n - 1)).toArray(p, i * 3);
  }
  std::fill(s.begin(), s.end(), 0);
  rootWas = root, wayWas = way, handWas = hand, farWas = far;
  solidsWas = around.solids ? *around.solids : Floats();
  const Opt<Flight> thrownThere = flight;
  flight.reset();
  // (all of it alike: a light end falls no slower than the rest here, or it would be left half way down)
  move(1.5, around, 4, 1.0 / 240, true);
  // (and the last of it by the steps it is moved by, which hold a bend a little otherwise: a whip's light end would make a flick of the difference)
  move(0.5, around, 12, H, true);
  flight = thrownThere;
  std::fill(s.begin(), s.end(), 0);
}

void Cord::move(double dt, const CordAround& around, double drag, double step, bool alike) {
  const int S = toInt(max(1, ceil(dt / step - 1e-6)));
  const double h = dt / S;
  // (the air slows what is light more than what is heavy)
  for (int i = 0; i < n; i++) air[i] = exp(-drag * h * (alike ? 1 : within(w[i], 1.0 / 3, 12)));
  const CordGround level = 0.0;
  const CordGround& under = ground ? ground : around.ground ? around.ground : level;
  const bool tipped = def.tip != 0;
  const double thick = def.thick * size;
  const int last = n - 1, tipOn = tipped ? last - 1 : last;
  Flight* const fly = flight ? &*flight : nullptr;
  if (fly && !fly->begun) {
    fly->begun = true;
    fly->from.fromArray(p, tipOn * 3);
    fly->way.fromArray(p, last * 3).sub(fly->from).normalize();
    // (it comes down on the far side by half of what it is long)
    if (tipped && !(def.opens && def.opens->level)) fly->to.sub(fly->to.clone().sub(fly->from).setY(0).normalize().multiplyScalar(def.tip * size * 0.5));
    if (fly->len == 0) fly->len = within(fly->from.distanceTo(fly->to) / (9 * size), 0.35, 1.3);
  }
  const Floats* solids = around.solids;
  const bool had = solids && solidsWas.size() == solids->size();
  const double stiff = def.stiff;
  // the nearest two points with one between them come together round a bend: as near as it is stiff, 0 limp to 1 a rod
  const double bend = sin((PI / 2) * (0.35 + 0.65 * stiff));
  // (on a line that has run out the other hand has it where that is, not where it had it before)
  const double along = thrown ? (root.distanceTo(hand) * 1.04) / size : orElse(def.other, 0.0);
  const int grip = held && def.other ? toInt(within(fx::round((along / length) * tipOn), 1, last)) : -1;
  // (what is heavy at its end draws a cord out: it is gone over more often)
  const int passes = heavy > 1 ? 3 : heavy > 0.3 || n > 26 ? 2 : 1;
  measure();
  for (int k = 0; k < S; k++) {
    const double f = double(k + 1) / S;
    for (int i = 3; i < n * 3; i += 3) {
      s[i + 1] -= G * size * h;
      const double slow = air[i / 3];
      for (int d = 0; d < 3; d++) s[i + d] *= slow, q[i + d] = p[i + d], p[i + d] += s[i + d] * h;
    }
    const Vec3 start = Vec3().lerpVectors(rootWas, root, f);
    start.toArray(p, 0);
    const Vec3 leaves = Vec3().lerpVectors(wayWas, way, f).normalize();
    int pin = -1;
    if (fly) {
      const double at = fly->t + f * dt, T = fly->len, u = min(at / T, 1);
      // (the way a thing goes that is thrown: level at an even speed, up and down as it falls)
      Vec3 c = Vec3().lerpVectors(fly->from, fly->to, u);
      c.y += 0.5 * G * size * T * T * u * (1 - u);
      if (at <= T || fly->holds) {
        pin = tipOn;
        c.toArray(p, pin * 3);
        if (tipped) {
          // what is at the end goes first, the way it flies, and lies level where it comes to
          Vec3 v = fly->to.clone().sub(fly->from).multiplyScalar(1 / T);
          v.y += 0.5 * G * size * T * (1 - 2 * u) * (1 - 0.8 * u);
          v.normalize();
          v.lerpVectors(fly->way, v, smoothstep(0, 0.3, u)).normalize();
          c.addScaledVector(v, seg[tipOn]).toArray(p, last * 3);
          c.addScaledVector(v, -seg[tipOn]);
          if (u >= 1) lies = v;
        }
      }
      // the line runs out behind it
      const double need = (c.distanceTo(start) * 1.05) / size;
      if (need > length) length = min(need, orElse(def.runs, length)), measure();
    } else if (fast) {
      pin = tipOn;
      Vec3 c = Vec3().lerpVectors(farWas, far, f);
      c.toArray(p, pin * 3);
      if (tipped && lies) c.addScaledVector(*lies, seg[tipOn]).toArray(p, last * 3);
    }
    const bool both = pin >= 0 && tipped && (fly || lies);
    if (grip > 0) Vec3().lerpVectors(handWas, hand, f).toArray(p, grip * 3);
    // whirled: the free end is brought round to stand out from the hand, all of it at one rate
    if (whirled != 0 && !fly && !fast) {
      const int at = max(grip, 0);
      const double gain = 1 - exp(-22 * whirled * h);
      double out = 0;
      for (int i = at + 1; i < n; i++) {
        out += seg[i - 1];
        for (int d = 0; d < 3; d++) p[i * 3 + d] += (p[at * 3 + d] + round[d] * out - p[i * 3 + d]) * gain;
      }
    }
    const auto free = [&](int i) { return i == 0 || i == pin || i == grip || (both && i == last) ? 0 : w[i]; };
    const auto pull = [&](int i) {
      const int A = i * 3, B = A + 3;
      const double wa = free(i), wb = free(i + 1), sum = wa + wb;
      if (sum == 0) return;
      const double dx = p[B] - p[A], dy = p[B + 1] - p[A + 1], dz = p[B + 2] - p[A + 2], len = either(sqrt(dx * dx + dy * dy + dz * dz), 1e-9);
      // (it is a cord: drawn out it holds, and pushed together it gives a little)
      const double g = ((len - seg[i]) / len / sum) * (len < seg[i] ? 0.7 : 1);
      p[A] += dx * g * wa, p[A + 1] += dy * g * wa, p[A + 2] += dz * g * wa;
      p[B] -= dx * g * wb, p[B + 1] -= dy * g * wb, p[B + 2] -= dz * g * wb;
    };
    // it leaves the thing the way it is made fast in it, as far as it is stiff
    if (stiff != 0 && free(1) != 0) {
      const double much = min(1, stiff * 0.25);
      for (int d = 0; d < 3; d++) p[3 + d] += (start[d] + leaves[d] * seg[0] - p[3 + d]) * much;
    }
    for (int i = 1; i < last; i++) {
      const int A = (i - 1) * 3, B = (i + 1) * 3;
      const double wa = free(i - 1), wb = free(i + 1), wm = free(i), least = (seg[i - 1] + seg[i]) * bend;
      const double dx = p[B] - p[A], dy = p[B + 1] - p[A + 1], dz = p[B + 2] - p[A + 2], len = either(sqrt(dx * dx + dy * dy + dz * dz), 1e-9);
      if (len >= least || wa + wb == 0) continue;
      // the outer two apart, and the one between them in towards the line, so that what is stiff straightens and is not only pushed
      const double g = ((least - len) / len / (wa + wb)) * (0.12 + 0.5 * stiff);
      p[A] -= dx * g * wa, p[A + 1] -= dy * g * wa, p[A + 2] -= dz * g * wa;
      p[B] += dx * g * wb, p[B + 1] += dy * g * wb, p[B + 2] += dz * g * wb;
      if (stiff != 0 && wm != 0) for (int d = 0; d < 3; d++) p[i * 3 + d] += ((p[A + d] + p[B + d]) / 2 - p[i * 3 + d]) * 0.2 * stiff;
    }
    for (int pass = 0; pass < passes; pass++) {
      for (int i = 0; i < last; i++) pull(i);
      for (int i = last - 1; i >= 0; i--) pull(i);
    }
    // what it does not go through, and the ground
    double near = 0;
    for (int i = 1; i < n; i++) {
      near += seg[i - 1];
      if (free(i) == 0) continue;
      const int o = i * 3;
      if (solids && near > 0.09 * size)
        for (size_t j = 0; j < solids->size(); j += 7) {
          const double r = (*solids)[j + 6] + thick;
          const auto g = [&](int d) {
            const double to = (*solids)[j + d];
            if (!had) return to;
            const double from = solidsWas[j + d];
            return from + (to - from) * f;
          };
          const double x0 = g(0), y0 = g(1), z0 = g(2), ex = g(3) - x0, ey = g(4) - y0, ez = g(5) - z0;
          const double on = within(((p[o] - x0) * ex + (p[o + 1] - y0) * ey + (p[o + 2] - z0) * ez) / either(ex * ex + ey * ey + ez * ez, 1e-9), 0, 1);
          const double nx = p[o] - x0 - ex * on, ny = p[o + 1] - y0 - ey * on, nz = p[o + 2] - z0 - ez * on, off = nx * nx + ny * ny + nz * nz;
          if (off >= r * r || off < 1e-10) continue;
          const double by = r / sqrt(off) - 1;
          p[o] += nx * by, p[o + 1] += ny * by, p[o + 2] += nz * by;
        }
      const double floor = under(p[o], p[o + 2]) + (i > tipOn || (i == tipOn && tipped) ? max(thick, def.tipThick * size) : thick), deep = floor - p[o + 1];
      if (deep > 0) {
        p[o + 1] = floor;
        // (it lies: held where it is by its weight, as far as that goes)
        const double dx = p[o] - q[o], dz = p[o + 2] - q[o + 2], go = hypot(dx, dz), hold = min(1, (RUB * deep) / either(go, 1e-9));
        p[o] -= dx * hold, p[o + 2] -= dz * hold;
      }
    }
    for (int i = 0; i < n * 3; i += 3) {
      const double vx = (p[i] - q[i]) / h, vy = (p[i + 1] - q[i + 1]) / h, vz = (p[i + 2] - q[i + 2]) / h, over = min(1, (FAST * size) / either(hypot(vx, vy, vz), 1));
      s[i] = vx * over, s[i + 1] = vy * over, s[i + 2] = vz * over;
    }
  }
  if (fly && (fly->t += dt) >= fly->len) {
    if (fly->holds) {
      fast = Fast{.object = nullptr, .at = fly->to};
      far = farWas = fly->to;
    } else {
      lies.reset();
      std::fill(s.begin() + tipOn * 3, s.end(), 0);
      for (double& x : s) x *= 0.4;
    }
    flight.reset();
  }
}

// ---- the mesh ----------------------------------------------------------------------

/** Take a mesh of it as it is drawn, straight along +Z from where the cord begins, and give it a geometry of its own to bend. */
void Cord::take(Mesh* mesh, bool spread) {
  const Geometry& from = *mesh->geometry;
  Piece piece{.pos = from.position, .nor = from.normal, .open = {}, .spread = spread, .mesh = mesh, .ring = {}};
  const Floats &pos = piece.pos, &nor = piece.nor;
  const int nv = from.count();
  const double L = def.length;
  std::unordered_map<int, int> at;
  for (size_t i = 0; i < rings.size(); i++) at[toInt(fx::round(rings[i] * 1e4))] = int(i);
  for (int i = 0; i < nv; i++) {
    // (all that is past the end is on one ring, and stiff; so is what is on the thing's side of its beginning)
    const double z = within(pos[i * 3 + 2], 0, L);
    const auto [r, isNew] = at.try_emplace(toInt(fx::round(z * 1e4)), int(rings.size()));
    if (isNew) rings.push_back(z);
    piece.ring.push_back(r->second);
  }
  if (def.opens && def.opens->to && !spread) {
    Geometry g = from.clone();
    const double m = mirror ? -1 : 1;
    for (int i = 0; i < nv; i++) {
      if (pos[i * 3 + 2] < L) continue;
      const Vec3 v(m * pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2] - L);
      Vec3 c = v;
      def.opens->to(v, c);
      Vec3(m * c.x, c.y, c.z + L).toArray(g.position, i * 3);
    }
    g.computeVertexNormals();
    for (int i = 0; i < nv; i++) if (pos[i * 3 + 2] < L) std::copy_n(&nor[i * 3], 3, &g.normal[i * 3]);
    piece.open = Piece::Open{.pos = std::move(g.position), .nor = std::move(g.normal)};
  }
  mesh->geometry = std::make_shared<Geometry>(from.clone());
  pieces.push_back(std::move(piece));
}

/** Its points as it lies when nothing moves it, in the thing's own frame. */
void Cord::shape(Doubles& out) const {
  const double m = mirror ? -1 : 1;
  const int joints = n - 1 - (def.tip != 0 ? 1 : 0);
  for (int i = 0; i <= joints; i++) {
    V3 r;
    if (def.rest) r = def.rest(double(i) / joints);
    else for (int d = 0; d < 3; d++) r[d] = def.at[d] + (def.out[d] * def.length * i) / joints;
    out[i * 3] = m * r[0], out[i * 3 + 1] = r[1], out[i * 3 + 2] = r[2];
  }
  if (def.tip != 0) {
    const int e = joints * 3;
    const Vec3 d = Vec3(out[e] - out[e - 3], out[e + 1] - out[e - 2], out[e + 2] - out[e - 1]).normalize();
    out[e + 3] = out[e] + d.x * def.tip, out[e + 4] = out[e + 1] + d.y * def.tip, out[e + 5] = out[e + 2] + d.z * def.tip;
  }
}

/** Bend it to how it lies at rest: what a thing nobody moves is drawn as. */
void Cord::lie() {
  const Mat4 m = object->matrixWorld;
  object->matrixWorld.identity();
  shape(p);
  for (int i = 0; i < n; i++) points[i].fromArray(p, i * 3);
  flat.set(0, 1, 0);
  bend(1);
  object->matrixWorld = m;
}

double Cord::wide() const { return 0.12 + 0.88 * smoothstep(0.1, 1, open); }

Doubles Cord::rows(bool spread) const {
  const int count = int(rings.size());
  const double m = mirror ? -1 : 1;
  Doubles out((count + 1) * 12);
  for (int i = 0; i <= count; i++) {
    const double* F = i < count ? &frames[i * 12] : last ? last->data() : &frames[(count - 1) * 12];
    const double z = i < count ? rings[i] : def.length, k = i < count || !spread ? 1 : wide();
    for (int d = 0; d < 3; d++) {
      double* row = &out[i * 12 + d * 4];
      row[0] = m * F[3 + d] * k, row[1] = F[6 + d] * k, row[2] = F[9 + d], row[3] = F[d] - F[9 + d] * z;
    }
  }
  return out;
}

/** The mesh goes by the points: every ring of it square to the curve through them. */
void Cord::bend(double dt) {
  const int joints = n - 1 - (def.tip != 0 ? 1 : 0);
  const double L = def.length;
  const Mat4 inv = object->matrixWorld.clone().invert();
  List<Vec3> P = points;
  for (Vec3& v : P) v.applyMatrix4(inv);
  const auto at = [&](int i) -> const Vec3& { return P[min(max(i, 0), n - 1)]; };
  // the first ring stands as the thing has it, and each next one is turned as little as the curve asks
  const double m = mirror ? -1 : 1;
  Vec3 was = Vec3(m * def.out[0], def.out[1], def.out[2]).normalize();
  Vec3 x = Vec3(1, 0, 0).applyQuaternion(Quat().setFromUnitVectors(Vec3(0, 0, 1), was)), y, t, c;
  List<int> order(rings.size());
  std::iota(order.begin(), order.end(), 0);
  std::stable_sort(order.begin(), order.end(), [&](int a, int b) { return rings[a] < rings[b]; });
  for (const int r : order) {
    const double u = (rings[r] / L) * joints;
    const int i = min(toInt(floor(u)), joints - 1);
    const double k = u - i, k2 = k * k, k3 = k2 * k;
    const Vec3 &p0 = at(i - 1), &p1 = at(i), &p2 = at(i + 1), &p3 = at(i + 2);
    // Catmull-Rom through the points, and which way it goes there
    for (int d = 0; d < 3; d++) {
      const double A = i ? p0[d] : 2 * p1[d] - p2[d], B = p1[d], C = p2[d], D = i + 2 < n ? p3[d] : 2 * C - B;
      c[d] = 0.5 * (2 * B + (C - A) * k + (2 * A - 5 * B + 4 * C - D) * k2 + (3 * B - A - 3 * C + D) * k3);
      t[d] = 0.5 * (C - A + 2 * (2 * A - 5 * B + 4 * C - D) * k + 3 * (3 * B - A - 3 * C + D) * k2);
    }
    if (t.lengthSq() < 1e-14) t = was;
    t.normalize();
    x.applyQuaternion(Quat().setFromUnitVectors(was, t));
    x.addScaledVector(t, -x.dot(t)).normalize();
    y.crossVectors(t, x);
    was = t;
    c.toArray(frames, r * 12), x.toArray(frames, r * 12 + 3), y.toArray(frames, r * 12 + 6), t.toArray(frames, r * 12 + 9);
  }
  // what is at the end has its own +Y as near up as it goes, and comes round to that and does not jump
  std::array<double, 12> end{};
  const bool ended = def.tip != 0 || def.opens;
  if (ended) {
    t = P[n - 1].clone().sub(P[n - 2]).normalize();
    Vec3 v = t.clone().transformDirection(object->matrixWorld);
    // (a net comes to lie flat: its middle over its rim)
    if (def.opens && def.opens->level && open > 0) {
      v.lerp(Vec3(0, -1, 0), smoothstep(0, 0.8, open)).normalize();
      t = v.clone().transformDirection(inv);
    }
    Vec3 up = Vec3(0, 1, 0).addScaledVector(v, -v.y);
    const double sure = up.length();
    flat.addScaledVector(v, -v.dot(flat));
    if (flat.lengthSq() < 1e-6) flat.set(v.y, v.z, v.x).addScaledVector(v, -(v.y * v.x + v.z * v.y + v.x * v.z));
    flat.normalize();
    if (sure > 0.05) {
      flat.lerp(up.multiplyScalar(1 / sure), 1 - exp(-14 * dt * sure));
      flat.addScaledVector(v, -v.dot(flat)).normalize();
    }
    y = flat.clone().transformDirection(inv);
    y.addScaledVector(t, -y.dot(t)).normalize();
    x.crossVectors(y, t);
    P[joints].toArray(end, 0), x.toArray(end, 3), y.toArray(end, 6), t.toArray(end, 9);
    last = end;
  }
  Vec3 lo(INF, INF, INF), hi(-INF, -INF, -INF);
  for (const auto& [pos, nor, opened, spread, mesh, ring] : pieces) {
    const double across = spread ? wide() : 1, k = opened ? open : 0;
    if (def.opens && !def.opens->part.empty()) mesh->visible = spread ? open > 0.2 : open <= 0.2;
    Floats &outP = mesh->geometry->position, &outN = mesh->geometry->normal;
    for (size_t i = 0; i < pos.size(); i += 3) {
      const bool past = pos[i + 2] >= L && ended;
      const double* F = past ? end.data() : &frames[ring[i / 3] * 12];
      double px = pos[i], py = pos[i + 1], pz = pos[i + 2], nx = nor[i], ny = nor[i + 1], nz = nor[i + 2];
      if (k != 0) {
        px += (opened->pos[i] - px) * k, py += (opened->pos[i + 1] - py) * k, pz += (opened->pos[i + 2] - pz) * k;
        nx += (opened->nor[i] - nx) * k, ny += (opened->nor[i + 1] - ny) * k, nz += (opened->nor[i + 2] - nz) * k;
      }
      if (across < 1 && past) px *= across, py *= across;
      const double l = pz < 0 ? pz : pz > L ? pz - L : 0;
      for (int d = 0; d < 3; d++) {
        const double there = F[d] + F[3 + d] * px + F[6 + d] * py + F[9 + d] * l;
        outP[i + d] = float(there);
        outN[i + d] = float(F[3 + d] * nx + F[6 + d] * ny + F[9 + d] * nz);
        if (there < lo[d]) lo[d] = there;
        if (there > hi[d]) hi[d] = there;
      }
    }
  }
  for (const Piece& piece : pieces) {
    Geometry& g = *piece.mesh->geometry;
    g.boundingSphere = Sphere{.center = Vec3().addVectors(lo, hi).multiplyScalar(0.5), .radius = hi.distanceTo(lo) / 2};
    g.boundingBox.reset();
  }
}

}  // namespace fx
