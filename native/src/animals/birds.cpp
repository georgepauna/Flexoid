#include "birds.h"

// The skeleton of a bird, and what the pose of one on two legs needs. What it is covered with is in `birds_build.cpp`.
namespace fx::animals::birds {

namespace {

const Vec3 X(1, 0, 0), Y(0, 1, 0), Z(0, 0, 1);

V3 mid(const YZ& p) { return {0, p[0], p[1]}; }
double angleOf(const YZ& a, const YZ& b) { return atan2(b[1] - a[1], -(b[0] - a[0])) / DEG; }
const Named<V2>& toesOf(const BirdJoints& q) {
  static const Named<V2> usual{{"In", {0.095, -36}}, {"Mid", {0.125, -2}}, {"Out", {0.1, 34}}, {"Back", {0.055, 168}}};
  return q.toes.empty() ? usual : q.toes;
}

Quat turnTo(double up, double left, double tilt) {
  return Quat().setFromAxisAngle(Y, left * DEG).multiply(Quat().setFromAxisAngle(X, -up * DEG)).multiply(Quat().setFromAxisAngle(Z, -tilt * DEG));
}
Quat turnOf(const APose& p, std::string_view bone) { const Quat* q = p.turns.get(bone); return q ? *q : Quat(); }

}  // namespace

BirdInfo& birdOf(const Skel& s) {
  BirdInfo* i = s.kept.find<BirdInfo>();
  if (!i) throw Refused("not a skeleton that bird() made");
  return *i;
}
void dangle(Skel& s, const Named<double>& bones) { birdOf(s).loose.take(bones); }
const List<Str>& QUILLS() {
  static const List<Str> all{"Quill1", "Quill2", "Quill3", "Quill4", "Quill5"};
  return all;
}

Skel bird(const BirdJoints& q, const BirdWays& ways, int fans) {
  Skel s;
  s.bone("Body", nullptr, mid(q.body)).bone("Hips", "Body", mid(q.hips)).bone("Chest", "Body", mid(q.chest));
  const List<Str> neck = filled(static_cast<int>(q.neck.size()), [](int i) { return "Neck" + std::to_string(i + 1); });
  for (size_t i = 0; i < neck.size(); i++) s.bone(neck[i], i ? neck[i - 1] : "Chest", mid(q.neck[i]));
  s.bone("Head", neck.empty() ? "Chest" : neck.back(), mid(q.head)).bone("Jaw", "Head", mid(q.jaw)).pair("Eye", "Head", q.eye).pair("Lid", "Head", q.eye);
  const List<Str> tail = filled(static_cast<int>(q.tail.size()) - 1, [](int i) { return "Tail" + std::to_string(i + 1); });
  for (size_t i = 0; i < tail.size(); i++) s.bone(tail[i], i ? tail[i - 1] : "Hips", mid(q.tail[i]));
  for (int i = 1; i <= fans; i++) s.pair("Fan" + std::to_string(i), "Tail1", mid(q.tail[0]));
  const auto& l = q.leg;
  const auto& w = q.wing;
  // (from where the leg hangs to where it stands)
  const auto joint = [&](const YZ& p) { return V3{lerp(l.x, orElse(l.foot, l.x), clamp((l.hip[0] - p[0]) / (l.hip[0] - l.ball[0]), 0, 1)), p[0], p[1]}; };
  s.pair("Thigh", "Hips", joint(l.hip)).pair("Shin", "Thigh", joint(l.knee)).pair("Foot", "Shin", joint(l.hock)).pair("Toe", "Foot", joint(l.ball));
  const auto [bx, by, bz] = s.j("LeftToe");
  for (const std::string_view name : TOES) {
    const V2* d = toesOf(q).find(name);
    if (!d) continue;
    const Str t(name);
    const auto at = [&, &bx = bx, &by = by, &bz = bz](double f, double h) { return V3{bx + sin((*d)[1] * DEG) * (*d)[0] * f, by * h, bz + cos((*d)[1] * DEG) * (*d)[0] * f}; };
    s.pair("Toe" + t, "Toe", at(0.12, 0.95)).pair("Tip" + t, "Toe" + t, at(0.55, 0.85));
  }
  for (const int g : {1, -1}) {
    const Str side = g > 0 ? "Left" : "Right";
    s.legs.push_back({.id = g > 0 ? "L" : "R", .side = g, .kind = "hind", .bones = {side + "Thigh", side + "Shin", side + "Foot"}, .toe = side + "Toe", .fold = {0.85, 1}, .axis = {1, 0, 0}});
  }
  const V3 shoulder{w.x[0], w.shoulder[0], w.shoulder[1]}, elbow{w.x[1], w.elbow[0], w.elbow[1]}, wrist{w.x[2], w.wrist[0], w.wrist[1]}, tip{w.x[3], w.tip[0], w.tip[1]};
  const V3 half{(w.x[2] + w.x[3]) / 2, (w.wrist[0] + w.tip[0]) / 2, (w.wrist[1] + w.tip[1]) / 2};
  s.pair("Arm", "Chest", shoulder).pair("Forearm", "Arm", elbow).pair("Hand", "Forearm", wrist);
  s.pair("Quill1", "Arm", shoulder).pair("Quill2", "Forearm", elbow).pair("Quill3", "Hand", wrist).pair("Quill4", "Hand", half).pair("Quill5", "Hand", tip);
  s.roles = {.front = {"Chest"}, .back = {"Hips"}, .neck = neck, .head = "Head", .jaw = "Jaw", .tail = tail, .eye = "Eye", .lid = "Lid", .wing = {"Arm", "Forearm", "Hand"}};
  const double slope = atan2(q.chest[0] - q.hips[0], q.chest[1] - q.hips[1]) / DEG, back = -90 + slope;
  s.kept.set(BirdInfo{
    .joints = q, .ways = ways, .beak = mid(q.beak), .slope = slope,
    .rest = {.arm = angleOf(w.shoulder, w.elbow), .fore = angleOf(w.elbow, w.wrist), .hand = angleOf(w.wrist, w.tip), .quills = w.lie ? *w.lie : Five{back - 2, back + 3, back + 9, back + 12, back + 15}},
    .fans = fans,
  });
  return s;
}

BirdJoints shapedBird(const BirdJoints& q, const BirdShape& k) {
  const auto& l = q.leg;
  const double up = (k.legs - 1) * (l.hip[0] - l.ball[0]), c = cos(k.stance * DEG), s = sin(k.stance * DEG);
  // about the hip, where the trunk is balanced
  const auto T = [&](const YZ& p) { const double a = p[0] - l.hip[0], b = (p[1] - l.hip[1]) * k.trunk; return YZ{l.hip[0] + up + a * c + b * s, l.hip[1] + b * c - a * s}; };
  const auto grow = [](const YZ& p, const YZ& from, const YZ& to, double by, double turn = 0) {
    const double a = (p[0] - from[0]) * by, b = (p[1] - from[1]) * by, C = cos(turn), S = sin(turn);
    return YZ{to[0] + a * C + b * S, to[1] + b * C - a * S};
  };
  const YZ n0 = q.neck.empty() ? q.head : q.neck[0], n1 = T(n0);
  const auto N = [&](const YZ& p) { return grow(p, n0, n1, k.neck, k.stance * 0.45 * DEG); };
  const YZ h1 = N(q.head);
  const auto H = [&](const YZ& p) { return grow(p, q.head, h1, k.head); };
  const YZ t1 = T(q.tail[0]), s1 = T(q.wing.shoulder), eye = H({q.eye[1], q.eye[2]});
  const auto W = [&](const YZ& p) { return grow(p, q.wing.shoulder, s1, k.wing, k.stance * DEG); };
  const auto L = [&](const YZ& p) { return YZ{l.ball[0] + (p[0] - l.ball[0]) * k.legs, p[1]}; };
  BirdJoints out{
    .body = T(q.body), .hips = T(q.hips), .chest = T(q.chest), .neck = mapped(q.neck, N), .head = h1, .jaw = H(q.jaw), .beak = H(q.beak), .eye = {q.eye[0] * k.head, eye[0], eye[1]},
    .tail = mapped(q.tail, [&](const YZ& p) { return grow(p, q.tail[0], t1, k.tail, k.stance * DEG); }),
    .leg = {.x = l.x * k.wide, .hip = L(l.hip), .knee = L(l.knee), .hock = L(l.hock), .ball = l.ball},
    .toes = toesOf(q),
    .wing = {.x = q.wing.x, .shoulder = s1, .elbow = W(q.wing.elbow), .wrist = W(q.wing.wrist), .tip = W(q.wing.tip), .lie = q.wing.lie},
  };
  if (l.foot) out.leg.foot = *l.foot * k.wide;
  for (auto& [name, d] : out.toes) d[0] = d[0] * k.toes;
  for (double& x : out.wing.x) x = x * k.wide;
  if (out.wing.lie) for (double& a : *out.wing.lie) a = a + k.stance;
  return out;
}

TrunkFrame trunk(const Kit& k, double scale) {
  const V3 body = k.j("Body");
  const double a = birdOf(k.skel).slope * DEG;
  return {.by = body[1], .bz = body[2], .c = cos(a), .s = sin(a), .scale = scale};
}

// ---- what two legs need that four do not -------------------------------------------------------------------------------------------------------
ChestAt chestOf(const APose& p, double L) {
  const Skel& s = p.skel;
  const Vec3 root = s.at[0].clone().add(Vec3(p.x, p.y, p.z).multiplyScalar(L));
  const Quat rootQ = turnTo(p.up, p.left, -p.roll).multiply(turnOf(p, s.names[0]));
  return {.at = s.where("Chest").clone().sub(s.at[0]).applyQuaternion(rootQ).add(root), .q = rootQ * turnOf(p, "Chest"), .root = root, .rootQ = rootQ};
}

void neckTo(APose& p, double L, const Vec3& to, const Gaze& look, double k) {
  if (k <= 0) return;
  const Skel& s = p.skel;
  const List<Str> names = listOf<Str>(s.roles.neck, "Head");
  const int n = static_cast<int>(names.size()) - 1;
  const auto [at, q, root, rootQ] = chestOf(p, L);
  const List<Vec3> off = mapped(names, [&](const Str& b, int i) { return s.where(b) - s.where(i ? names[i - 1] : "Chest"); });
  List<Quat> was = mapped(names, [&](const Str& b) { return turnOf(p, b); });
  const Vec3 P0 = off[0].clone().applyQuaternion(q).add(at);
  Vec3 head = P0;
  Quat Q = q;
  for (int i = 0; i <= n; i++) {
    if (i) head.add(off[i].clone().applyQuaternion(Q));
    Q.multiply(was[i]);
  }
  const Quat face = Q.slerp(turnTo(look.up, look.left, look.tilt), k);
  const Vec3 D = head.lerp(to, k).sub(P0);
  if (!n) { p.turns.set("Head", q.clone().invert().multiply(face)); return; }
  // in the plane of the neck: how long each piece is and how it lies at rest (0 up, 90 ahead) …
  Doubles long_, rest;
  for (int i = 1; i <= n; i++) long_.push_back(hypot(off[i].y, off[i].z)), rest.push_back(atan2(off[i].z, off[i].y));
  // (one of two pieces bends to one side only, the one it is bent to as it stands, or it would go from one side to the other in a moment)
  const double t = look.arch ? *look.arch : n == 2 ? either(sign(rest[1] - rest[0]), 1) : smoothstep(12, 60, -look.up) - smoothstep(75, 140, abs(look.left));
  const int m = n - 1;
  const double joints = max(1, m), most = min(118.0, lerp(400, 270, abs(t)) / joints) * DEG, wavy = either(cos((PI * 0.5) / joints), 1);
  // … and how much each joint bends, `g` from straight (-1) over as it stands (0) to all it can (1)
  struct Bent { double y = 0, z = 0; Doubles a; } c;
  const auto bend = [&](double g) {
    double a = 0;
    c.y = c.z = 0;
    c.a.resize(n);
    for (int i = 0; i < n; i++) {
      if (i) a += (rest[i] - rest[i - 1]) * (1 - abs(t)) * (1 + min(g, 0.0)) + max(g, 0.0) * most * lerp((-cos((PI * (i - 0.5)) / m) / wavy) * (m > 1 ? 1 : -1), sign(t), abs(t));
      c.y += cos(a) * long_[i];
      c.z += sin(a) * long_[i];
      c.a[i] = a;
    }
  };
  const double far = D.length();
  double lo = -1, hi = 1;
  for (int i = 0; i < 22; i++) {
    const double g = (lo + hi) / 2;
    bend(g);
    (hypot(c.y, c.z) > far ? lo : hi) = g;
  }
  bend((lo + hi) / 2);
  const double end = atan2(c.z, c.y);
  const Vec3 e = D.clone().normalize();
  Vec3 x = X.clone().applyQuaternion(q);
  x.addScaledVector(e, -x.dot(e));
  if (x.lengthSq() < 1e-6) x.set(0, 0, -1).applyQuaternion(q);
  x.normalize();
  const Quat F = Quat().setFromRotationMatrix(Mat4().makeBasis(x, e, Vec3().crossVectors(x, e)));
  List<Quat> W;
  List<Vec3> axis;
  for (int i = 0; i < n; i++) {
    W.push_back(F * Quat().setFromAxisAngle(X, c.a[i] - end - rest[i]));
    axis.push_back(off[i + 1].clone().setX(0).normalize());
  }
  // the head's turn about the neck is shared out along it
  const Quat r = W[n - 1].clone().invert().multiply(face);
  const double w0 = 2 * atan2(r.x * axis[n - 1].x + r.y * axis[n - 1].y + r.z * axis[n - 1].z, r.w), w = w0 - TAU * round(w0 / TAU), screw = w * (1 - smoothstep(2.5, 3.1, abs(w)));
  for (int i = 0; i < n; i++) W[i].multiply(Quat().setFromAxisAngle(axis[i], (screw * (i + 1)) / (n + 1)));
  const double mix = smoothstep(0, 0.35, k);
  for (int i = 0; i <= n; i++) {
    const Quat own = (i ? W[i - 1] : q).clone().invert().multiply(i < n ? W[i] : face);
    p.turns.set(names[i], was[i].slerp(own, mix).normalize());
  }
}

Vec3 headAt(const APose& p, const HeadMove& o) {
  const double N = neckLength(p.skel);
  return p.skel.where("Head").clone().add(Vec3(o.left * N, o.up * N, o.ahead * N));
}
double neckLength(const Skel& s) {
  double sum = 0;
  const Vec3* last = nullptr;
  const auto on = [&](std::string_view bone) { const Vec3& at = s.where(bone); if (last) sum += at.distanceTo(*last); last = &at; };
  for (const Str& b : s.roles.neck) on(b);
  on("Head");
  return sum;
}
void bow(APose& p, double L, double down, double sink) {
  const Skel& s = p.skel;
  const Vec3& hip = s.where("LeftThigh");
  const double y = (hip.y - s.at[0].y) / L, z = (hip.z - s.at[0].z) / L, c = cos(down * DEG), n = sin(down * DEG);
  p.up -= down;
  p.y += y - (y * c - z * n) - sink;
  p.z += z - (z * c + y * n) - 0.34 * n;
}

void beakTo(APose& p, double L, double k, double over, double pitch, const BeakTo& o) {
  if (k <= 0) return;
  const Skel& s = p.skel;
  const Vec3 hang = (Vec3(birdOf(s).beak) - s.where("Head")).applyQuaternion(turnTo(-pitch, o.look, 0));
  const Vec3& first = s.where(s.roles.neck.empty() ? "Head" : s.roles.neck[0]);
  const double N = neckLength(s) * 0.93, py = p.y, pz = p.z, pup = p.up, y = over * L - hang.y;
  // where the root of the neck comes to be, the trunk tipped and let down so far
  const auto reach = [&](double d, double sink) {
    p.y = py, p.z = pz, p.up = pup;
    bow(p, L, d, sink);
    const ChestAt c = chestOf(p, L);
    return (first - s.where("Chest")).applyQuaternion(c.q).add(c.at);
  };
  double d = 0, sink = 0;
  Vec3 a = reach(0, 0);
  while (a.y - y > N * 0.94 && d < 62) d += 3, a = reach(d, 0);
  while (a.y - y > N * 0.94 && sink < 0.45) sink += 0.03, a = reach(d, sink);
  const double dy = a.y - y, dz = sqrt(max(0.0, N * N - dy * dy)) * o.ahead;
  const Vec3 to(a.x + o.left * L, y, a.z + max(dz, N * 0.12));
  reach(d * k, sink * k);
  neckTo(p, L, to, {.up = -pitch, .left = o.look}, k);
}

}  // namespace fx::animals::birds
