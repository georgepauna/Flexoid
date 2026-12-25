#include "rodents.h"
#include "clips/quadruped.h"

namespace fx::animals::rodents {

using hoppers::cutAs, hoppers::note, hoppers::noted, hoppers::path, hoppers::rise, hoppers::riseOf, hoppers::tuck, hoppers::whiskers;
using quadruped_clips::carried, quadruped_clips::graze, quadruped_clips::QUADRUPED;

// ---- the body -----------------------------------------------------------------------------------------------------------------------------------
const Rec<SliderDef>& RODENT_SLIDERS() {
  static const Rec<SliderDef> all{
    {"legs", {"Legs", 0.7, 1.8}},
    {"trunk", {"Length", 0.75, 1.4}},
    {"bulk", {"Bulk", 0.7, 1.6}},
    {"haunch", {"Haunches", 0.75, 1.25}},
    {"head", {"Head", 0.7, 1.5}},
    {"muzzle", {"Muzzle", 0, 2}},
    {"blunt", {"Blunt muzzle", 0, 1.6, 0}},
    {"cheeks", {"Cheeks", 0.7, 1.7}},
    {"eyes", {"Eyes", 0.6, 1.4}},
    {"ears", {"Ears", 0.3, 1.6}},
    {"teeth", {"Teeth", 0, 2}},
    {"limbs", {"Leg thickness", 0.8, 1.8}},
    {"hands", {"Hands", 0.7, 1.5}},
    {"feet", {"Hind feet", 0.7, 1.5}},
    {"heels", {"Heels off the ground", 0, 1, 0}},
    {"tail", {"Tail length", 0.4, 1.4}},
    {"bush", {"Tail width", 0.6, 1.5}},
    {"fur", {"Fur", 0, 2, 0.4}},
  };
  return all;
}
double headOf(const Traits& t, const RodentForm& F) { return F.head * t.body["head"] * (1 + 0.18 * t.toon); }
double tipOf(const Traits& t) { return 0.112 + 0.032 * t.body["muzzle"]; }

namespace {

V3 eyeAt(const Traits& t) {
  const double b = min(1.0, t.body["blunt"]);
  return {lerp(0.0365, 0.0425, b), lerp(0.047, 0.052, b), lerp(0.078, 0.07, b)};
}
/** The way the left ear goes up. */
V3 earWay(const Traits& t) {
  const Str& ears = t.options["ears"];
  return ears == "small" ? V3{0.5, 0.74, -0.42} : ears == "petal" ? V3{0.92, 0.12, -0.12} : V3{0.62, 0.86, -0.2};
}

}  // namespace

Skel rodentSkeleton(const Traits& t, const RodentForm& F) {
  const auto& b = t.body;
  const double hs = headOf(t, F), up = b["heels"];
  QuadJoints J = F.joints;
  J.tail = F.tail(t).line;
  J.hind.hock = {lerp(J.hind.hock[0], 0.088, up), lerp(J.hind.hock[1], J.hind.ball[1] - 0.135, up)};
  J.hind.ball[1] -= 0.055 * up;
  QuadJoints q = shaped(J, {.legs = b["legs"], .trunk = b["trunk"], .tail = b["tail"], .head = hs, .wide = 0.55 + 0.45 * b["bulk"]});
  q.eye = {};
  q.ear = {};
  const Skel s = quadruped(q);
  const Kit::Local h{{0, q.head[0], q.head[1]}, hs};
  Skel out;
  // (a back that folds and stretches like a spring has a joint more in the ribs and in the waist)
  struct Extra { const char* name; const char* of; double at; };
  static constexpr Extra more[] = {{"Ribs", "Chest", 0.5}, {"Waist", "Hips", 0.5}};
  for (size_t i = 0; i < s.names.size(); i++) {
    Str on = s.parent[i] < 0 ? Str() : s.names[s.parent[i]];
    for (const Extra& m : more) if (s.names[i] == m.of) {
      out.bone(m.name, on, s.at[s.parent[i]].clone().lerp(s.at[i], m.at).toArray());
      on = m.name;
    }
    out.bone(s.names[i], on, s.at[i].toArray());
  }
  const double e = b["ears"], pz = tipOf(t);
  const V3 w = earWay(t), eye = eyeAt(t);
  out.pair("Eye", "Head", h(eye[0], eye[1], eye[2])).pair("Lid", "Head", h(eye[0], eye[1], eye[2]));
  out.pair("Ear", "Head", h(EAR[0], EAR[1], EAR[2])).pair("Ear2", "Ear", h(EAR[0] + w[0] * 0.036 * e, EAR[1] + w[1] * 0.036 * e, EAR[2] + w[2] * 0.036 * e));
  out.bone("Nose", "Head", h(0, 0.014, pz - 0.022)).pair("Pouch", "Head", h(0.026, 0.004, 0.044));
  const V3 paw = out.j("LeftPaw");
  out.pair("Fingers", "Paw", {paw[0], paw[1] - 0.004, paw[2] + 0.014});
  out.legs = s.legs;
  // (the hock gives as much as the knee, or the long foot never leaves the ground)
  for (LegDef& l : out.legs) if (l.kind == "hind") l.fold = {1, 0.95};
  out.roles = s.roles;
  out.roles.front = {"Ribs", "Chest"};
  out.roles.back = {"Loin", "Waist", "Hips"};
  out.roles.ears = {"Ear", "Ear2"};
  out.roles.eye = "Eye";
  out.roles.lid = "Lid";
  if (F.more) F.more(out, t);
  return out;
}

const Notes& notes(const Traits& t) { return noted<Notes>(t); }

void rodentFlesh(Kit& k, const RodentForm& F) {
  Flesh& f = k.flesh;
  const Traits& t = k.traits;
  const auto& b = t.body;
  const double hs = headOf(t, F), w = b["bulk"], fat = 0.012 * b["fur"], bl = min(1.0, b["blunt"]), box = max(0.0, b["blunt"] - 1), big = max(0.0, w - 1), hq = b["haunch"], ft = b["feet"], hd = b["hands"], pz = tipOf(t);
  const Kit::Local h = k.local("Head", hs);
  const TailForm tf = F.tail(t);
  const List<Str>& names = k.skel.roles.tail;
  List<V3> tail = mapped(names, [&](const Str& n) { return k.j(n); });
  const YZ z0 = tf.line[0], end = tf.line.back();
  const double ty = tail[0][1], tz = tail[0][2];
  tail.push_back({0, ty + (end[0] - z0[0]) * b["tail"], tz + (end[1] - z0[1]) * b["tail"]});
  const V3 body = k.j("Body"), hips = k.j("Hips"), chest = k.j("Chest"), loin = k.j("Loin"), shoulder = k.j("LeftUpperArm");
  const double by = body[1], bz = body[2], hy = hips[1], hz = hips[2], cy = chest[1], cz = chest[2], ly = loin[1], lz = loin[2], sy = shoulder[1], sz = shoulder[2];
  note<Notes>(t, {.hs = hs, .h = h, .flesh = &f, .tip = pz, .eye = k.j("LeftEye"), .back = ly, .belly = by - 0.1, .fore = cz, .tail = tail, .tf = tf});
  f.cell = 0.0112;
  // the trunk: a pear with its big end behind, highest over the loin
  f.tube({.part = "trunk", .bones = {"Hips", "Waist", "Loin", "Body", "Ribs", "Chest"}, .keys = {
    {{0, ty + 0.026, tz + 0.055}, {0.068 * w + fat, 0.066 + 0.4 * fat}},
    {{0, hy - 0.022, hz - 0.006}, {0.102 * w + fat + 0.02 * big, 0.108 + fat, 0.108 * sqrt(w) + fat}},
    {{0, ly - 0.047, lz}, {0.113 * w + fat + 0.03 * big, 0.12 + fat, 0.118 * sqrt(w) + fat}},
    {{0, by - 0.045, bz}, {0.107 * w + fat + 0.03 * big, 0.113 + fat, 0.113 * sqrt(w) + fat}},
    {{0, cy - 0.016, cz}, {0.09 * w + fat + 0.02 * big, 0.095 + fat, 0.095 * sqrt(w) + fat}},
    {{0, sy + 0.014, sz + 0.004}, {0.062 * w + fat, 0.07, 0.07 * w + fat}},
  }, .k = 0.05});
  // hardly a neck: the breast runs up into the cheeks
  const V3 n1 = k.j("Neck1"), n2 = k.j("Neck2");
  f.tube({.part = "neck", .bones = {"Chest", "Neck1", "Neck2", "Head"}, .keys = {
    {{0, n1[1] - 0.042, n1[2] - 0.045}, {0.078 * w + fat, 0.082 + 0.5 * fat}},
    {{0, n2[1] - 0.02, n2[2] - 0.012}, {0.066 * w + 1.3 * fat, 0.066 + fat, 0.072 + 1.4 * fat}},
    {h(0, 0.028, 0.012), {0.05 * hs, 0.05 * hs}},
  }, .k = 0.045});
  f.ball({.part = "neck", .at = {0, sy + 0.022, sz + 0.012}, .r = {0.062 * w + fat, 0.066 + fat, 0.052 + fat}, .k = 0.04});

  // the head: a wedge from the side, from a round skull down to the nose; a blunt one keeps its depth to the end
  f.tube({.part = "head", .bones = {"Head"}, .keys = {
    {h(0, lerp(0.0125, 0.0215, bl), pz - 0.012), {lerp(0.0155, 0.0285, bl) * hs + 0.004 * box * hs, lerp(0.0155, 0.0275, bl) * hs + 0.006 * box * hs}},
    {h(0, lerp(0.0225, 0.0285, bl) + 0.004 * box, lerp(0.092, 0.099, bl)), {lerp(0.0265, 0.036, bl) * hs, (lerp(0.0275, 0.0385, bl) + 0.004 * box) * hs, lerp(0.025, 0.035, bl) * hs}},
    {h(0, 0.036, 0.056), {0.0455 * hs, 0.0475 * hs, 0.043 * hs}},
    {h(0, 0.037, 0.012), {0.053 * hs, 0.053 * hs, 0.05 * hs}},
    {h(0, 0.03, -0.02), {0.049 * hs, 0.047 * hs}},
  }, .k = 0.022 * hs});
  f.tube({.part = "chin", .bones = {"Jaw"}, .keys = {
    {h(0, -0.004, 0.046), {0.032 * hs, 0.026 * hs}},
    {h(0, lerp(-0.0055, -0.0125, bl), 0.08), {lerp(0.0215, 0.027, bl) * hs, lerp(0.0165, 0.02, bl) * hs}},
    {h(0, lerp(-0.0055, -0.0155, bl), pz - lerp(0.028, 0.02, bl)), {lerp(0.0115, 0.019, bl) * hs, lerp(0.0095, 0.0145, bl) * hs}},
  }, .k = 0.014 * hs});
  f.both([&] {
    f.ball({.part = "cheek", .bone = "LeftPouch", .at = h(0.0275, 0.005, 0.043), .r = {0.029 * hs * b["cheeks"] + 0.5 * fat, 0.035 * hs * (0.4 + 0.6 * b["cheeks"]) + 0.5 * fat, 0.04 * hs}, .k = 0.024 * hs, .turn = {16, 0, 0}});
    // (what fills the hollow between the lip and the cheek)
    f.ball({.part = "head", .bone = "Head", .at = h(lerp(0.0125, 0.018, bl), 0.0125, lerp(0.09, 0.094, bl)), .r = {lerp(0.018, 0.0225, bl) * hs, 0.022 * hs, 0.034 * hs}, .k = 0.02 * hs});
    // the pads the whiskers stand in, that go up and down with every breath
    f.ball({.part = "lip", .bone = "Nose", .at = h(lerp(0.0095, 0.0155, bl), lerp(0.0065, 0.0075, bl), pz - 0.008), .r = {lerp(0.0145, 0.0205, bl) * hs, lerp(0.0135, 0.02, bl) * hs, 0.0185 * hs}, .k = 0.008 * hs});
    const V3 eye = eyeAt(t);
    f.ball({.part = "head", .bone = "Head", .at = h(eye[0] - 0.007, eye[1] + 0.019, eye[2] - 0.01), .r = {0.016 * hs, 0.009 * hs, 0.024 * hs}, .k = 0.018 * hs, .turn = {18, 0, -26}});
    const V3 e = k.j("LeftEye");
    const double er = 0.0195 * hs * b["eyes"];
    f.dig({.cut = "socket", .at = {e[0] + 0.007 * hs, e[1], e[2] + 0.003 * hs}, .r = {er * 0.92, er, er * 1.02}, .k = 0.009 * hs});
  });
  f.crease({h(0, 0.013, pz + 0.018), h(0, 0.002, pz + 0.014), h(0, -0.01, pz)}, 0.0035 * hs, 0.007 * hs);
  const double lip = lerp(-0.003, -0.0065, bl);
  f.mouth({.corner = h(0, lip + 0.0025, lerp(0.082, 0.088, bl)), .tip = h(0, lip - 0.002, pz + 0.02), .open = 7, .gap = 0.0034 * hs});
  cutAs(f, "lips");

  f.both([&] {
    const V3 sh = k.j("LeftUpperArm"), el = k.j("LeftForearm"), wr = k.j("LeftHand"), ba = k.j("LeftPaw"), hp = k.j("LeftThigh"), kn = k.j("LeftShin"), ho = k.j("LeftFoot"), bt = k.j("LeftToe");
    const double thin = (0.6 + 0.4 * w + 0.14 * b["fur"]) * b["limbs"];
    f.limb("fore", 0.034, [&] {
      f.tube({.part = "foreleg", .bones = {"LeftBlade", "LeftUpperArm", "LeftForearm", "LeftHand", "LeftPaw"}, .keys = {
        {{sh[0] * 0.8, sh[1] + 0.045, sh[2] - 0.045}, {0.034 * w, 0.054}},
        {{sh[0], sh[1] - 0.01, sh[2] - 0.03}, {0.034 * w, 0.045}},
        {{el[0], el[1], el[2] + 0.015}, {0.0255 * thin, 0.031}},
        {{(el[0] + wr[0]) / 2, (el[1] + wr[1]) / 2 - 0.006, (el[2] + wr[2]) / 2 + 0.008}, {0.0195 * thin, 0.0215}},
        {{wr[0], wr[1], wr[2]}, {0.0148 * thin, 0.0158}},
        {{ba[0], ba[1] + 0.004, ba[2] - 0.006}, {0.0162 * hd, 0.0118}},
      }, .k = 0.018, .side = {1, 0, 0}});
      f.ball({.part = "paw", .bone = "LeftPaw", .at = {ba[0], ba[1] - 0.004, ba[2] + 0.004}, .r = {0.0195 * hd, 0.0128, 0.02 * hd}, .k = 0.012});
    });
    f.limb("hind", 0.034, [&] {
      // the haunch: a wheel on the thigh
      f.ball({.part = "haunch", .bone = "LeftThigh", .at = {hp[0] + 0.003, lerp(hp[1], kn[1], 0.5) - 0.014 * hq, lerp(hp[2], kn[2], 0.5) + 0.002}, .r = {0.06 * w * (0.7 + 0.3 * hq) + 0.6 * fat, 0.09 * hq + 0.5 * fat, 0.112 * hq}, .k = 0.03, .turn = {14, 0, 0}});
      f.tube({.part = "hindleg", .bones = {"LeftThigh", "LeftShin", "LeftFoot"}, .keys = {
        {{hp[0] * 0.82, hp[1] - 0.004, hp[2] + 0.02}, {0.046 * w, 0.062 * hq}},
        {{kn[0], lerp(hp[1], kn[1], 0.6), lerp(hp[2], kn[2], 0.6)}, {0.046 * w, 0.06 * hq}},
        {{kn[0], kn[1] - 0.012, kn[2] - 0.024}, {0.037 * w, 0.042}},
        {{lerp(kn[0], ho[0], 0.55), lerp(kn[1], ho[1], 0.55), lerp(kn[2], ho[2], 0.55)}, {0.026 * thin, 0.029}},
        {{ho[0], ho[1] + 0.004, ho[2] + 0.004}, {0.0185 * thin, 0.0195}},
      }, .k = 0.018, .side = {1, 0, 0}});
      // the long narrow foot, on its sole from the heel to the toes
      const double heel = ho[1] > 0.05 ? ho[1] : 0.022;
      f.tube({.part = "foot", .bones = {"LeftFoot", "LeftToe"}, .keys = {
        {{ho[0], heel, ho[2] - 0.004}, {0.0175 * thin, 0.0205}},
        {{lerp(ho[0], bt[0], 0.45), lerp(heel, 0.0195, 0.55), lerp(ho[2], bt[2], 0.45)}, {0.0165 * thin * ft, 0.0175}},
        {{bt[0], 0.0185, bt[2] - 0.004}, {0.021 * ft, 0.0165}},
        {{bt[0], 0.0155, bt[2] + 0.016 * ft}, {0.0215 * ft, 0.0125}},
      }, .k = 0.012, .side = {1, 0, 0}});
    });
    // where the haunch lies on the flank, the shoulder on the ribs
    f.crease({{hp[0] - 0.01, hp[1] + 0.085 * hq, hp[2] + 0.03}, {kn[0] + 0.02, kn[1] + 0.08 * hq, kn[2] - 0.018}, {kn[0] + 0.026, kn[1] + 0.012, kn[2] + 0.034 * hq}, {kn[0] + 0.01, kn[1] - 0.05 * hq, kn[2] + 0.024}}, 0.009, 0.0065);
    f.crease({{sh[0], sh[1] + 0.08, sh[2] - 0.08}, {sh[0] + 0.03, sh[1] + 0.02, sh[2] - 0.08}, {el[0] + 0.03, el[1] + 0.01, el[2] - 0.028}}, 0.01, 0.0055);
  });
  // the tail: of a bare one only the root is flesh, the rest is drawn ring by ring (`rodentTail`)
  const int N = int(tail.size()) - 1, to = tf.kind == "bare" || tf.kind == "thin" ? min(2, N) : N;
  const bool bare = tf.kind == "bare" || tf.kind == "thin", blade = tf.kind == "paddle";
  TubeForm tube{.part = blade ? "paddle" : "tail", .bones = {"Hips"}, .k = 0.02, .e = blade ? 2.6 : 2};
  tube.bones.insert(tube.bones.end(), names.begin(), names.begin() + min(int(names.size()), max(1, to)));
  const V2 root = tf.r(0);
  tube.keys.push_back({{0, ty + 0.012, tz + 0.034}, {root[0] * 1.25, root[1] * 1.25}});
  for (int i = 0; i <= to; i++) tube.keys.push_back({tail[i], tf.r(double(i) / N)});
  f.limb("tail", bare ? 0.016 : 0.024, [&] { f.tube(tube); });
  f.finer('y', 0, 0.04, 1.8);
  f.finer('y', h(0, -0.026, 0)[1], h(0, 0.08, 0)[1], 1.6);
  f.finer('z', h(0, 0, 0.07)[2], h(0, 0, pz + 0.02)[2], 2);
}

double alongLine(const List<V3>& line, double x, double y, double z) {
  double m = INF, at = 0, all = 0;
  for (size_t i = 1; i < line.size(); i++) {
    const V3 &a = line[i - 1], &b = line[i], d{b[0] - a[0], b[1] - a[1], b[2] - a[2]};
    const double l2 = either(pow(d[0], 2) + pow(d[1], 2) + pow(d[2], 2), 1e-9), l = sqrt(l2);
    const double w = clamp(((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / l2, 0, 1);
    const double e = hypot(x - a[0] - d[0] * w, y - a[1] - d[1] * w, z - a[2] - d[2] * w);
    if (e < m) m = e, at = all + w * l;
    all += l;
  }
  return at / all;
}

// ---- what is not skin -----------------------------------------------------------------------------------------------------------------------------
const Rec<ChannelLook>& RODENT_CHANNELS() {
  static const Rec<ChannelLook> all{{"whisker", {.kind = "hair", .color = "#efe8da", .ink = false}}, {"eyeWhite", {"eye", "eyes"}}, {"pupil", {"eye", "pupil"}}, {"lash", {"eye", "#2a1a14"}}, {"tooth", {"plastic", "teeth"}}, {"claw", {"leather", "claws"}}, {"nose", {"rubber", "nose"}}};
  return all;
}

namespace {

/** A finger or a toe on the left foot, from its root to its tip. */
struct Digit { V3 from, to; };
/** Fingers or toes: little sausages with a pad at the end and a claw on it. */
void digits(Kit& k, const Str& bone, const List<Digit>& all, double r, double claw) {
  k.sides([&](int s, const Str& side) {
    const Skin skin = k.on(side + bone);
    for (const Digit& g : all) {
      const Vec3 p(g.from[0] * s, g.from[1], g.from[2]), q(g.to[0] * s, g.to[1], g.to[2]), m = p.clone().lerp(q, 0.55).add(Vec3(0, r * 0.75, 0));
      const Curve c = curve({p, m, q});
      k.coat("toe", [&](Sink& sink) {
        sweep(sink, mapped(List<double>{0, 0.2, 0.42, 0.62, 0.8, 0.92, 1}, c), [&](double f) { return Girth(r * (0.94 - 0.2 * sin(PI * min(1.0, f * 1.25)) + 0.12 * smoothstep(0.7, 0.95, f))); }, skin, {.cols = k.n(7), .caps = true});
      });
      if (claw > 0) {
        const Vec3 d = q.clone().sub(m).setY(0).normalize();
        k.spike("claw", {q.clone().addScaledVector(d, r * 0.3).add(Vec3(0, r * 0.35, 0)), q.clone().addScaledVector(d, r * 0.9 + claw * 0.55).add(Vec3(0, r * 0.35, 0)), q.clone().addScaledVector(d, r * 0.9 + claw).add(Vec3(0, -r * 0.55, 0))}, r * 0.52, skin, {.cols = 6, .steps = 4});
      }
    }
  });
}
/** The bare tail, a cord of small rings, or a thin one in short fur. */
void rodentTail(Kit& k) {
  const Notes& N = notes(k.traits);
  const TailForm& tf = N.tf;
  if (tf.kind != "bare" && tf.kind != "thin") return;
  const bool ringed = tf.kind == "bare";
  const Curve c = curve(N.tail);
  const int n = ringed ? k.n(34) * 3 : k.n(30);
  const auto skin = k.chain(k.skel.roles.tail);
  const double from = 0.02;
  k.coat("tail", [&](Sink& s) {
    sweep(s, filled(n + 1, [&](int i) { return c(lerp(from, 1, double(i) / n)); }), [&](double f) {
      const V2 r = tf.r(lerp(from, 1, f));
      const double g = ringed ? (int(round(f * n)) % 3 == 0 ? 0.9 : 1.03) : 1;
      return Girth(r[1] * g, r[0] * g);
    }, [&](const Vec3& p) { return skin(p); }, {.cols = k.n(9), .caps = true, .up = Vec3(1, 0, 0)});
  });
}

}  // namespace

void rodentParts(Kit& k, const RodentLook& o) {
  const Notes& N = notes(k.traits);
  const Traits& t = k.traits;
  const auto& b = t.body;
  const Kit::Local& h = N.h;
  const double hs = N.hs, pz = N.tip, bl = min(1.0, b["blunt"]), box = max(0.0, b["blunt"] - 1);
  const Skin head = k.on("Head"), jaw = k.on("Jaw");
  hoppers::eyes(k, {.at = k.j("LeftEye"), .r = 0.0185 * b["eyes"] * hs, .dir = {1, 0.22, 0.62}, .iris = 1, .pupil = 0.62, .lid = o.lid, .slant = o.slant, .rim = 0.16, .glint = 0.34, .lash = 0.06, .low = 56});
  // the ears: thin round shells
  const double e = b["ears"], L = 0.092 * e * o.ear.long_, R = 0.046 * e * o.ear.wide, widest = o.ear.point ? 0.36 : 0.5;
  const Vec3 l = Vec3(earWay(t)).normalize();
  const auto at = [&](double v, double out = 0) { return h(EAR[0] + (l.x * L * v + out) * 1, EAR[1] - 0.008 + l.y * L * v, EAR[2] + l.z * L * v); };
  k.ear({.line = {at(0), at(0.3, 0.002), at(0.65, 0.002), at(1)}, .face = {0.52, 0.12, 1}, .wide = [&](double v) {
    if (v < widest) return hs * lerp(0.5 * R, R, sin((min(1.0, v / widest) * PI) / 2));
    return hs * (o.ear.point ? R * max(0.05, pow(1 - pow((v - 0.36) / 0.64, 1.7), 0.85)) : R * sqrt(max(0.003, 1 - pow((v - 0.5) / 0.5, 2))));
  }, .cup = o.ear.cup, .thick = 0.0042 * hs, .rows = 14});
  // the nose, split below, on its own bone
  k.bead("nose", h(0, lerp(0.0165, 0.0235, bl) + 0.003 * box, pz + lerp(0.0035, 0.0125, bl)), {lerp(0.0078, 0.0115, bl) * hs, lerp(0.0064, 0.0078, bl) * hs, 0.0072 * hs}, k.on("Nose"), {.rows = 10, .cols = 16, .warp = [](Vec3& p) {
    p.x *= 0.72 + 0.32 * p.y;
    if (p.z > 0) p.z -= 0.4 * exp(-pow((abs(p.x) - 0.5) / 0.2, 2) - pow((p.y + 0.1) / 0.35, 2));
  }});
  // two pairs of chisels
  if (b["teeth"] > 0) {
    const double z = pz + lerp(-0.012, -0.002, bl), y = lerp(-0.0035, -0.0075, bl), T = b["teeth"];
    const auto chisel = [&](int s, double y0, double z0, double len, double w, const Skin& skin, int d) {
      k.bead("tooth", h(s * w * 1.02, y0 + (d * len) / 2, z0), {w * hs, (len / 2) * hs, w * 0.62 * hs}, skin, {.rows = 7, .cols = 9, .warp = [d](Vec3& p) {
        const double m = either(max(abs(p.x), abs(p.z)), 1);
        p.x = clamp(p.x * (1 + 0.25 * (1 - m)), -0.92, 0.92);
        if (p.y * d > 0.35) p.y = d * min(0.86, abs(p.y)), p.z += 0.16;
      }});
    };
    for (int s : {1, -1}) {
      chisel(s, y + 0.004, z, 0.0125 * T + 0.004, 0.0036 + 0.0008 * T, head, -1);
      chisel(s, y - 0.0145, z - 0.0085, 0.0085 * T + 0.004, 0.003 + 0.0006 * T, jaw, 1);
    }
  }
  k.cord("tongue", {h(0, lerp(-0.006, -0.011, bl), 0.078), h(0, lerp(-0.006, -0.011, bl), pz - 0.03), h(0, lerp(-0.0065, -0.0125, bl), pz - 0.018)}, Girth(0.0022 * hs, 0.0062 * hs), jaw);
  if (o.whiskers > 0) {
    List<V3> hairs{{0.0065, 0.42, 0.092}, {0.003, 0.18, 0.108}, {-0.0015, -0.06, 0.104}, {-0.006, -0.3, 0.084}};
    for (V3& hair : hairs) hair[2] *= o.whiskers;
    whiskers(k, h, hs, {lerp(0.021, 0.032, bl), 0.0075, pz - 0.006}, hairs, 0.34, 0.0013);
  }
  // hands with four fingers, feet with five toes: where each begins, how long it is and where it ends
  static const List<V3> FINGERS{{-0.0135, 0.029, -0.02}, {-0.0048, 0.0385, -0.0062}, {0.0048, 0.0385, 0.0075}, {0.0135, 0.03, 0.0205}};
  static const List<V3> TOES{{-0.0165, 0.026, -0.0235}, {-0.0088, 0.041, -0.0112}, {0, 0.0445, 0.0005}, {0.0088, 0.041, 0.0122}, {0.0165, 0.026, 0.0245}};
  const V3 paw = k.j("LeftPaw"), toe = k.j("LeftToe");
  const double hd = b["hands"], ft = b["feet"], y = 0.0095;
  digits(k, "Fingers", mapped(FINGERS, [&](const V3& g) { return Digit{{paw[0] + g[0] * hd, y, paw[2] + 0.01}, {paw[0] + g[2] * hd, y * 0.72, paw[2] + 0.006 + g[1] * hd}}; }), 0.0061 * hd, o.claws);
  digits(k, "Toe", mapped(TOES, [&](const V3& g) { return Digit{{toe[0] + g[0] * ft, y, toe[2] + 0.012}, {toe[0] + g[2] * ft, y * 0.76, toe[2] + 0.012 + g[1] * ft}}; }), 0.0069 * ft, o.claws * 1.15);
  if (o.web) k.sides([&](int s, const Str& side) {
    const auto roots = mapped(TOES, [&](const V3& g) { return Vec3((toe[0] + g[0] * ft) * s, y, toe[2] + 0.012); });
    const auto tips = mapped(TOES, [&](const V3& g) { return Vec3((toe[0] + g[2] * ft) * s, y * 0.7, toe[2] + 0.012 + g[1] * ft); });
    constexpr int R = 5, C = 17;
    const Skin skin = k.on(side + "Toe");
    for (int up : {1, -1}) {
      Floats P(R * C * 3), H(P.size());
      for (int i = 0; i < R; i++) for (int j = 0; j < C; j++) {
        const double q = (double(j) / (C - 1)) * 4;
        const int n = min(3, int(floor(q)));
        const double f = q - n, v = lerp(0.05, o.web * (1 - 0.16 * sin(PI * f)), double(i) / (R - 1));
        const Vec3 p = roots[n].clone().lerp(tips[n], v).lerp(roots[n + 1].clone().lerp(tips[n + 1], v), f);
        Vec3(p.x, p.y - 0.0015 * sin(PI * f) + 0.0012 * up, p.z).toArray(P, (i * C + j) * 3);
        H[(i * C + j) * 3 + 1] = float(up);
      }
      k.coat("web", [&](Sink& sink) { addGrid(sink, R, C, P, [&](int, int) -> const Skin& { return skin; }, {.hint = &H}); });
    }
  });
  rodentTail(k);
  // (as `Kit.usual` has it, but measured smaller: a blanket cut by it ends over the haunches, that would come through)
  const V3 B = k.j("Body"), C = k.j("Chest");
  const double gz = k.j("LeftForearm")[2] - 0.07;
  const V3 g{0, lerp(B[1], C[1], clamp((gz - B[2]) / (C[2] - B[2]), 0, 1)) - 0.03, gz};
  const Opt<Vec3> wall = k.flesh.hit(g, {1, 0, 0}, 2, true);
  k.anchor("girth", {.bone = k.skel.names[0], .at = g, .r = 0.78 * (wall ? wall->x : 0.11)});
}

void brush(Kit& k, const BrushOptions& o) {
  const Notes& N = notes(k.traits);
  const List<V3>& tail = N.tail;
  const auto hair = [&](double f) { return N.tf.hair ? N.tf.hair(f) : 0.05; };
  const Curve c = curve(tail);
  const auto skin = k.chain(k.skel.roles.tail);
  double len = 0;
  for (size_t i = 1; i < tail.size(); i++) len += hypot(tail[i][1] - tail[i - 1][1], tail[i][2] - tail[i - 1][2]);
  const int rows = int(round(len / (o.gap * 0.8)));
  for (int i = 1; i <= rows; i++) {
    const double f = double(i) / rows, L = hair(f);
    const Vec3 p = c(f), d = c(min(1.0, f + 0.02)).sub(c(max(0.0, f - 0.02))).normalize(), up = Vec3(1, 0, 0).cross(d).normalize();
    const V2 r = N.tf.r(f);
    const double a = r[0], b = r[1], m = max(4.0, round(((a + b) * PI) / o.gap));
    if (L < 0.008) continue;
    for (int j = 0; j < m; j++) {
      const double id = i * 57 + j * 13 + o.seed, q = ((j + 0.5 * (i % 2) + 0.5 * (hash(id) - 0.5)) / m) * PI * 2, side = sin(q), top = cos(q);
      const Vec3 out = Vec3(side, 0, 0).addScaledVector(up, top), root = p.clone().add(Vec3(side * a * 0.8, 0, 0)).addScaledVector(up, top * b * 0.8).addScaledVector(d, (hash(id + 3) - 0.5) * o.gap);
      // (the hair of a tail parts to its two sides more than up and down)
      const double flat = 1 - o.flat * abs(top), rise = o.rise * flat * (0.8 + 0.4 * hash(id + 5));
      const Vec3 way = d.clone().multiplyScalar(1 - rise).addScaledVector(out, rise).normalize();
      k.lock(root, way, {.len = L * (0.75 + 0.5 * hash(id + 7)) * (0.75 + 0.25 * flat), .wide = o.wide * (0.8 + 0.4 * hash(id + 9)), .thick = o.thick, .droop = 0.02, .curl = 0.12 * (hash(id + 11) - 0.5), .flat = Vec3().crossVectors(out, d), .skin = skin(root), .points = 3, .on = "brush"});
    }
  }
  // the end: a spray of them
  const Vec3 tip = c(1), d = tip.clone().sub(c(0.94)).normalize();
  const double L = hair(1);
  if (L > 0.012) for (int j = 0; j < 9; j++) {
    const double q = (double(j) / 9) * PI * 2, s = j ? 0.3 : 0;
    k.lock(c(0.985), d.clone().add(Vec3(sin(q) * s, 0, 0)).addScaledVector(Vec3(1, 0, 0).cross(d), cos(q) * s), {.len = L * (j ? 1 : 1.2), .wide = o.wide, .thick = 0.5, .skin = skin(tip), .points = 3, .on = "brush"});
  }
}

void rodentFur(Kit& k) {
  const Kit::Local& h = notes(k.traits).h;
  const double fur = k.b("fur"), bz = k.j("LeftFoot")[2];
  if (fur < 0.12) return;
  using Way = Fn<Vec3(const Vec3& p, const Vec3& n)>;
  const auto locks = [&](double len, Way way) {
    return ShagOptions{.len = (0.018 + 0.026 * fur) * len, .wide = 0.0085 + 0.0036 * fur, .thick = 0.34, .droop = 0.1, .points = 3, .gap = 0.0205 + 0.003 * fur, .rise = 0.13 + 0.12 * min(1.2, fur), .way = std::move(way)};
  };
  k.shag([&](const ShagAt& q) { return q.part == "cheek" && q.n.z < 0.3 && abs(q.n.x) > 0.3 && q.y < h(0, 0.03, 0)[1] ? 0.85 : 0; }, locks(0.9, [](const Vec3& p) { return Vec3(sign(p.x) * 0.5, -0.6, -0.9); }));
  k.shag([](const ShagAt& q) { return q.part == "neck" && q.n.z * 0.8 - q.n.y * 0.6 > 0.25 && q.s < 0.8 ? 0.8 : q.part == "trunk" && q.s > 0.93 && q.n.y < 0.4 ? 0.7 : 0; }, locks(1.15, [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.35, -1, 0.1); }));
  k.shag([](const ShagAt& q) { return q.part == "haunch" && q.n.z < -0.35 && q.y < 0.17 ? 0.8 : q.part == "trunk" && q.s < 0.14 ? 0.55 : 0; }, locks(1, [] { return Vec3(0, -1, -0.45); }));
  k.shag([&](const ShagAt& q) { return q.part == "trunk" && q.round < -52 && q.s > 0.3 && q.z > bz ? 0.65 : 0; }, locks(1, [] { return Vec3(0, -0.5, -1); }));
  if (fur > 0.9) {
    // so thick that the whole outline is of it
    ShagOptions coat = locks(1.1, {});
    coat.gap *= 1.25;
    coat.rise = 0.16 + 0.06 * fur;
    coat.seed = 4;
    k.shag([](const ShagAt& q) { return q.part == "trunk" || (q.part == "neck" && q.s < 0.85) || (q.part == "haunch" && q.n.z > -0.4) ? 0.9 : 0; }, coat);
    ShagOptions cap = locks(1, [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.5, 0.15, -1); });
    cap.len = 0.024 * fur;
    cap.wide = 0.0095;
    cap.gap = 0.018;
    cap.rise = 0.2;
    cap.seed = 5;
    k.shag([&](const ShagAt& q) { return q.part == "head" && q.z < h(0, 0, 0.05)[2] && q.n.y > -0.2 ? 0.75 : 0; }, cap);
  }
}

// ---- the paint ------------------------------------------------------------------------------------------------------------------------------------
Where whereOf(const Spot& p, const Traits& t) {
  const Notes& N = notes(t);
  const double hs = N.hs;
  const V3 o = N.h(0, 0, 0);
  const std::string_view P = p.part;
  const bool tail = P == "tail" || P == "paddle" || p.on == "tail" || p.on == "brush", trunk = P == "trunk" || P == "neck";
  const double wild = (noise(p.x, p.y, p.z, 0.026, t.seed) - 0.5) * 2, fine = (noise(p.x, p.y, p.z, 0.009, t.seed + 3) - 0.5) * 2, nape = P == "neck" ? 0.6 * p.ny - 0.8 * p.nz : 0;
  return {
    .N = N, .u = abs(p.x) / hs, .v = (p.y - o[1]) / hs, .z = (p.z - o[2]) / hs,
    .head = (P == "head" || P == "cheek" || P == "lip" || P == "chin") && !tail, .trunk = trunk && !tail, .fore = P == "foreleg" || P == "paw", .hind = P == "foot" || P == "hindleg" || P == "haunch", .tail = tail,
    .ear = p.on == "ear" || p.on == "earIn", .wild = wild, .fine = fine,
    // how much a place is underneath, with the ragged line fur has between two colours
    .low = P == "neck" ? 1 - edge(nape + 0.22 * wild, -0.3, 0.1) : P == "trunk" ? p.under(-30 + 14 * wild + 14 * jag(p, 0.045, t.seed), 5) : 0,
    .back = edge(p.y + 0.018 * wild, N.back, 0.06), .tailAt = tail ? alongLine(N.tail, 0, p.y, p.z) : 0,
    .eyeD = hypot(abs(p.x) - N.eye[0], (p.y - N.eye[1]) * 1.05, p.z - N.eye[2]) / (hs * t.body["eyes"]),
  };
}
void bareFeet(Spot& p, const Colors& c, const Where& W, double high, const RGB& tone) {
  if (p.on == "toe" || p.on == "web") {
    p.set(tone).tone(p.on == "web" ? 0.82 : 1);
    p.on = "skin";
    return;
  }
  if (!(W.fore || W.hind) || p.part == "haunch") return;
  const double k = 1 - edge(p.y + 0.006 * W.wild + 0.004 * W.fine, high, 0.004);
  p.mix(tone, k);
  if (k > 0.5) {
    // (the creases over the joints, and pads under the foot)
    if (p.part == "foot") p.mix(c["dark"], 0.16 * (1 - edge(abs(mod(p.along / 0.017, 1) - 0.5), 0.08, 0.08)));
    p.on = "skin";
  }
}
void rodentFace(Spot& p, const Colors& c, const Traits& t, const Where& W, bool dots) {
  const Notes& N = W.N;
  const double u = W.u, v = W.v, z = W.z, hs = N.hs, pz = N.tip, bl = min(1.0, t.body["blunt"]);
  if (p.on == "earIn") {
    p.set(c["earIn"]).tone(0.94 + 0.1 * W.fine * 0.5).mix(c["dark"], 0.25 * (1 - edge(hypot(u - EAR[0], v - EAR[1], z - EAR[2]), 0.03 * t.body["ears"], 0.03)));
    return;
  }
  if (p.on == "tail" && N.tf.kind == "bare") {
    const double f = W.tailAt * 34;
    const RGB* own = c.find("tail");
    p.set(own ? *own : c["skin"]).mix(c["dark"], 0.3 * (1 - edge(abs(f - round(f)), 0.17, 0.1)) + 0.18 * edge(p.ny, 0.2, 0.5));
    p.on = "skin";
    return;
  }
  if (W.head && p.on.empty()) {
    const double lip = lerp(-0.003, -0.0065, bl), f = z - lerp(0.082, 0.088, bl), off = abs(v - lip - 0.0025 + (0.0045 * f) / (pz - 0.065)), d = f < 0 ? hypot(off, f) - 0.0017 : off - 0.0017 - 0.061 * f;
    const double deep = p.cut == "lips" || d < 0.0025 ? -N.flesh->at(p.x, p.y, p.z) / hs : 0;
    p.mix(c["lips"], 0.9 * max(1 - edge(d, 0.0027, 0.0008), edge(deep, 0.0022, 0.001), z > pz - 0.004 && v < lerp(0.013, 0.02, bl) && v > lip - 0.002 ? 1 - edge(u, 0.0018, 0.0012) : 0));
    if (deep > 0) p.mix(c["mouth"], edge(deep, 0.0065, 0.002)).tone(1 - 0.6 * edge(deep, 0.026, 0.02));
    // (where the whiskers stand)
    if (p.part == "lip" && dots) for (const V2& row : {V2{0.0125, 0}, V2{0.0075, 0.003}, V2{0.0025, 0}}) for (double dz : {0.0, 0.007}) p.mix(c["dark"], 0.6 * (1 - edge(hypot(z - pz + 0.004 + dz + row[1] * 0.5, v - row[0]), 0.0011, 0.0008)) * edge(u, lerp(0.013, 0.02, bl), 0.004));
  }
  if (p.on == "lid") p.mix(c["dark"], 0.22);
  // (the pen leaves alone what has no way to go along)
  if (p.on.empty() && (p.part == "lip" || p.part == "paw" || p.part == "cheek" || p.part == "chin" || (p.part == "trunk" && (p.s > 0.97 || p.s < 0.03)) || (p.part == "head" && p.s < 0.12))) p.on = "skin";
}

// ---- how it holds itself --------------------------------------------------------------------------------------------------------------------------------
double snap(double t, std::initializer_list<V2> k, double quick) {
  double v = (*k.begin())[1];
  for (const V2* e = k.begin() + 1; e != k.end(); e++) v = lerp(v, (*e)[1], smoothstep((*e)[0], (*e)[0] + quick, t));
  return v;
}

namespace {

const Vec3 X(1, 0, 0), Y(0, 1, 0), Z(0, 0, 1);
/** Those that graze off the ground and hold nothing: the cavies. */
bool grazer(const ClipContext& a) { return a.body["heels"] > 0.5 || a.options["ears"] == "petal"; }
/** How far one may tip up on all fours before its rump is on the ground: a fat one hardly (0 to 1). */
double lean(const ClipContext& a) { return clamp(1 - 2.6 * (a.body["bulk"] - 1), 0.15, 1); }

}  // namespace

void stood(APose& p, const ClipContext& a, double run) {
  carried(p, a, run);
  p.leg("H", {.lay = 1 - min(1.0, 1.6 * a.body["heels"])});
  // (a stub is no tail to be laid on the ground)
  if (tailKind(a) == Tail::stub) p.through = true;
}
void clear(APose& p, const ClipContext& a) {
  const Skel& s = p.skel;
  const double w = a.body["bulk"], fat = 0.012 * a.body["fur"], big = max(0.0, w - 1), r = sqrt(w);
  struct Barrel { const char* bone; double dy, rx, ry; };
  double low = INF;
  for (const Barrel& b : {Barrel{"Hips", -0.022, 0.102, 0.108}, Barrel{"Loin", -0.047, 0.113, 0.118}, Barrel{"Chest", -0.016, 0.09, 0.095}}) {
    const V3 j = s.j(b.bone);
    for (int i = 0; i < 9; i++) {
      const double q = ((i - 4) / 4.0) * 1.9;
      low = min(low, point(p, b.bone, {sin(q) * (b.rx * w + fat + 0.02 * big), j[1] + b.dy - cos(q) * (b.ry * r + fat), j[2]}).y);
    }
  }
  if (low < 0.004) p.y += (0.004 - low) / legOf(s);
}
void tailAs(APose& p, double k, const Fn<double(double f)>& up, const Fn<double(double f)>& side) {
  const Skel& s = p.skel;
  const List<Str>& t = s.roles.tail;
  const int n = int(t.size());
  if (!n) return;
  const Quat H = bone(p, "Hips").q;
  const Vec3 left = X.clone().applyQuaternion(H);
  const Quat q = up ? H.clone().invert().multiply(Quat().setFromAxisAngle(Y, atan2(-left.z, left.x))) : Quat();
  Quat last;
  for (int i = 0; i < n; i++) {
    const double f = n > 1 ? double(i) / (n - 1) : 0;
    const int j = max(0, min(i, n - 2));
    const Vec3 &a = s.where(t[j]), &e = s.where(j + 1 < n ? t[j + 1] : t[i]);
    const double rest = n > 1 ? atan2(e.y - a.y, a.z - e.z) / D : 0;
    const Quat at = q.clone().multiply(Quat().setFromAxisAngle(Y, -(side ? side(f) : 0.0) * D)).multiply(Quat().setFromAxisAngle(X, up ? (up(f) - rest) * D : 0.0));
    const Quat* was = p.turns.get(t[i]);
    Quat turn = was ? *was : Quat();
    p.turns.set(t[i], turn.multiply(Quat().slerp(last.clone().invert().multiply(at), k)));
    last = at;
  }
}
Tail tailKind(const ClipContext& a) {
  const Str& o = a.options["tail"];
  return o == "long" || o == "tuft" ? Tail::cord : o == "plume" || o == "brush" || o == "bush" ? Tail::plume : o == "stub" ? Tail::stub : Tail::flat;
}
void restTail(APose& p, const ClipContext& a, double u, double k) {
  const Tail q = tailKind(a);
  const List<Str>& t = p.skel.roles.tail;
  const auto loose = [u](double f) { return 40 * sin(PI * 1.3 * f + 0.4 + 0.5 * wave(u)) * f + 8 * wave(u) * f; };
  const auto still = [u](double f) { return 10 * wave(u) * f; };
  if ((q == Tail::cord || q == Tail::flat) && k > 0.98 && !p.lie && !p.muzzle && bone(p, t[0]).p.y < 3 * legOf(p.skel)) {
    // (laid on the ground here and not by the solver, that takes a tail for as thick as the rump it comes out of)
    const int n = int(t.size());
    const Str& kind = a.options["tail"];
    const double thick = kind == "paddle" ? 0.017 : kind == "short" ? 0.025 * a.body["bush"] : q == Tail::cord ? 0.013 : 0.018;
    List<double> up;
    double y = bone(p, t[0]).p.y;
    for (int i = 0; i < n; i++) {
      const int j = min(i, n - 2);
      const double l = n > 1 ? p.skel.where(t[j]).distanceTo(p.skel.where(t[j + 1])) : 0.03, s = clamp((thick - y) / (l * (i < n - 2 ? 1.9 : 1)), -0.66, 0.4);
      up.push_back(asin(s) / D);
      y += s * l;
    }
    p.through = true;
    const auto lies = [&](double f) { return up[size_t(round(f * (n - 1)))]; };
    if (q == Tail::cord) tailAs(p, k, lies, loose);
    else tailAs(p, k, lies, still);
    return;
  }
  if (q == Tail::cord) tailAs(p, k, [](double f) { return -42 * (1 - f) + 2; }, loose);
  else if (q == Tail::flat) tailAs(p, k, [](double f) { return -34 * pow(1 - f, 2); }, still);
  else if (q == Tail::plume) {
    // (it stays upright whatever the trunk does, close behind the back of one that sits up)
    const Quat H = bone(p, "Hips").q;
    const Vec3 fw = Z.clone().applyQuaternion(H), back = X.clone().applyQuaternion(H).cross(Y);
    const double lift = atan2(fw.y, fw.dot(back)) / D;
    int i = 0;
    for (double w : {0.5, 0.35, 0.15}) p.turn(t[i++], w * lift * k, 0, 0);
    p.tail({.up = 3 * wave(u), .curl = 8 * wave(u + 0.1), .wave = 2, .at = u});
  }
}
void runTail(APose& p, const ClipContext& a, double u, double up, double much) {
  const Tail q = tailKind(a);
  const double high = a.options["tail"] == "brush" ? 62 : up;
  if (q != Tail::stub) tailAs(p, q == Tail::plume ? 0.92 : 1, [&](double f) { return high + much * wave(u - 0.35 * f) * (0.4 + f); }, [&](double f) { return 5 * wave(u - 0.5 * f) * f; });
}
void flick(APose& p, const ClipContext& a, double k, double side) {
  const List<Str>& t = p.skel.roles.tail;
  const int n = int(t.size());
  const bool plume = tailKind(a) == Tail::plume;
  // (what lies on the ground can only go up)
  if (k || side) for (int i = 0; i < n; i++) p.turn(t[i], plume ? (i < n * 0.4 ? -20 * k : 16 * k) : i ? -4 * abs(k) : 34 * abs(k), side * (i ? 0.35 : 1), 0);
}
double span(const Skel& s, std::string_view id) {
  struct Spans { Named<double> of; };
  return s.kept.get<Spans>([&] {
    Spans m;
    for (const LegDef& l : s.legs) {
      const auto j = mapped(listOf<Str>(l.bones, l.toe), [&](const Str& b) { return s.where(b); });
      double all = 0;
      for (size_t i = 1; i < j.size(); i++) all += j[i].distanceTo(j[i - 1]);
      m.of.emplace_back(l.id, 0.96 * all);
    }
    return m;
  }).of.at(id);
}

namespace {

const LegDef& legBy(const Skel& s, std::string_view id) {
  for (const LegDef& l : s.legs) if (l.id == id) return l;
  throw Refused("no leg by the name " + Str(id));
}
/** A hand off the ground that hangs by the wrist, `k` of the way, and what its fingers hold. */
void drop(APose& p, std::string_view id, double k, double curl, double grip) {
  LegPose& g = p.legs[id];
  g.flat = min(g.flat, 1 - ramp(k, 0, 0.4));
  g.curl = curl * k;
  if (grip) p.turn(id == "FL" ? "LeftFingers" : "RightFingers", grip * k);
}

}  // namespace

void reach(APose& p, std::string_view id, const Vec3& at, double k) {
  const Vec3 sh = bone(p, legBy(p.skel, id).bones[0]).p;
  Vec3 d = at - sh;
  const double most = span(p.skel, id), far = d.length();
  // (nor nearer than it folds)
  if (far > most) d.multiplyScalar(most / far);
  else if (far < 0.27 * most) d.lengthSq() > 1e-8 ? d.setLength(0.27 * most) : d.set(0, -0.27 * most, 0);
  put(p, id, sh + d, k);
}
void hands(APose& p, double k, const HandsAt& o, std::string_view only) {
  if (k < 0.01) return;
  const Skel& s = p.skel;
  const V3 arm = s.j("LeftUpperArm");
  const double A = span(s, "FL");
  const Quat c = bone(p, "Chest").q;
  const Vec3 mid = point(p, "Chest", {0, arm[1], arm[2]}), left = X.clone().applyQuaternion(c), up = o.own ? Y.clone().applyQuaternion(c) : Y, on = left.clone().cross(up).normalize();
  for (const auto& [id, g] : {std::pair("FL", 1), std::pair("FR", -1)}) if (only.empty() || only == id) {
    reach(p, id, mid.clone().addScaledVector(left, o.out * A * g).addScaledVector(up, o.up * A).addScaledVector(on, o.ahead * A), k);
    drop(p, id, k, o.curl, o.grip);
  }
}
Vec3 onHead(const APose& p, double x, double y, double z) {
  const V3 o = p.skel.j("Head");
  const double hs = p.skel.j("LeftEar")[0] / EAR[0];
  return point(p, "Head", {o[0] + x * hs, o[1] + y * hs, o[2] + z * hs});
}
double muzzleOf(const ClipContext& a) { return 0.112 + 0.032 * a.body["muzzle"]; }
void toFace(APose& p, std::string_view id, const V3& at, double k, double curl, double grip) {
  reach(p, id, onHead(p, at[0] * (id == "FL" ? 1 : -1), at[1], at[2]), k);
  drop(p, id, k, curl, grip);
}
void haunches(APose& p, const ClipContext&, double k, double deg, double high) {
  tilt(p, deg * k);
  p.z += 0.42 * k * (deg / 50);
  p.y += (high - 0.16) * k;
  p.hips(20 * k);
  p.spine({.arch = (18 - 14 * min(1.0, high)) * k});
  p.neck({.up = -0.36 * deg * k}).head({.up = -0.4 * deg * k});
  p.leg("H", {.out = 0.08 * k, .lay = max(p.legs["HL"].lay, ramp(k, 0, 0.5)) * (1 - ramp(high, 0.5, 1.6) * k), .splay = 10 * k});
}
void loaf(APose& p, const ClipContext&, double k) {
  const double d = ramp(k, 0, 1);
  p.lie = d;
  p.sink = 0.02 * d;
  p.leg("H", {.out = 0.06 * d, .ahead = 0.1 * d, .lay = 1});
  p.leg("F", {.out = -0.05 * d, .up = 0.02 * d, .ahead = 0.36 * d, .lay = d});
}
void ball(APose& p, const ClipContext& a, double k) {
  const double d = ramp(k, 0, 1);
  const Tail q = tailKind(a);
  p.lie = d;
  p.sink = 0.02 * d;
  p.roll -= 16 * d;
  p.leg("H", {.out = -0.02 * d, .ahead = 0.42 * d, .lay = 1});
  p.leg("F", {.out = -0.12 * d, .up = 0.03 * d, .ahead = 0.2 * d, .lay = d});
  p.spine({.arch = 18 * d, .left = 74 * d});
  p.neck({.up = -18 * d, .left = 38 * d}).head({.up = -12 * d, .left = 30 * d, .tilt = 16 * d});
  if (q == Tail::cord) tailAs(p, d, [] { return -4; }, [](double f) { return 24 + 190 * f; });
  else if (q == Tail::plume) tailAs(p, d, [](double f) { return 14 * (1 - f); }, [](double f) { return 70 + 130 * f; });
  else if (q == Tail::flat) tailAs(p, d, [] { return -4; }, [](double f) { return 20 + 60 * f; });
}
void fallen(APose& p, const ClipContext& a, double k) {
  const Skel& s = p.skel;
  const V3 hips = s.j("Hips"), arm = s.j("LeftUpperArm");
  const double f = ramp(k, 0, 0.6), by = hips[1], bz = hips[2], cx = arm[0], cz = arm[2], w = s.j("LeftThigh")[0], A = span(s, "HL"), bulk = a.body["bulk"], fur = a.body["fur"];
  p.roll += 82 * k;
  p.y += 0.5 * sin(PI * clamp(k, 0, 1));
  p.spine({.arch = 10 * k, .left = -10 * k});
  settle(p, ramp(k, 0, 0.75), {{"Hips", {-w - 0.066 * bulk - 0.008 * fur, by - 0.04, bz + 0.07}}, {"Loin", {-0.113 * bulk - 0.012 * fur, by, bz + 0.1}}, {"Chest", {-cx - 0.042 * bulk, by, cz}}}, -0.05);
  struct Foot { const char* id; double side, y, z; };
  for (const Foot& h : {Foot{"HL", w, -0.34, 0.5}, Foot{"HR", -w, -0.46, 0.34}}) {
    reach(p, h.id, point(p, "Hips", {h.side, by + h.y * lerp(-0.2, 1, ramp(k, 0.5, 1)) * A, bz + h.z * A}), f);
    LegPose& g = p.legs[h.id];
    g.flat = 1 - f;
    g.lay *= 1 - f;
    g.curl = 30 * f;
  }
  hands(p, f, {.out = 0.24, .up = -0.5, .ahead = 0.5, .curl = 50, .own = true});
  // (a flat tail comes down on its flat)
  if (tailKind(a) == Tail::flat) p.turn(s.roles.tail[0], 0, 0, -78 * k);
}
void bristle(APose& p, double k) { if (k > 0.01) p.scales.set(p.skel.roles.tail[0], {1 + 0.4 * k, 1 + 0.4 * k, 1}); }
void stuffed(APose& p, double k, std::string_view only) {
  for (const char* side : {"Left", "Right"}) if (k > 0.004 && (only.empty() || only == side)) p.scales.set(Str(side) + "Pouch", {1 + 0.75 * k, 1 + 0.6 * k, 1 + 0.55 * k});
}

// ---- how it goes ------------------------------------------------------------------------------------------------------------------------------------------
namespace {

void handStep(APose& p, std::string_view id, const Step& s, double half, double mid, double lift, double flex) {
  LegPose& g = p.legs[id];
  const double v = max(0.0, s.air);
  g.ahead += s.way * half + mid;
  if (s.on >= 0) g.tip = 40 * smoothstep(0.62, 1, s.on);
  else {
    g.up += lift * pow(sin(PI * pow(v, 0.8)), 1.2);
    g.flat = 1 - smoothstep(0, 0.3, v) * (1 - smoothstep(0.55, 1, v));
    g.tip = 40 * (1 - smoothstep(0, 0.3, v));
    g.flex = flex * sin(PI * v);
    g.curl = 50 * sin(PI * pow(v, 0.65));
  }
}
/** A foot off the ground, that rises with the joint it hangs from, `k` of what that is over where it stands. */
void hang(APose& p, std::string_view id, double k) {
  const Str& b = legBy(p.skel, id).bones[0];
  if (k > 0) p.legs[id].up += k * max(0.0, (bone(p, b).p.y - p.skel.where(b).y) / legOf(p.skel));
}
/** When in the stride a foot comes down. */
double beatOf(const Gait& g, const Str& id) { const double* b = g.beats.find(id); return b ? *b : 0; }

}  // namespace

void trip(APose& p, const ClipContext& a, double u, const Gait& g, const TripWay& o) {
  const double half = (g.stride * g.down * o.much) / 2, high = min(1.0, 1.6 * a.body["heels"]);
  for (const LegDef& l : p.skel.legs) {
    Step s = step(u, beatOf(g, l.id), g.down);
    const bool fore = l.kind == "fore";
    s.way *= o.way;
    if (!fore && high < 0.5) sole(p, l.id, s, {.half = half, .mid = o.at[1], .lift = g.lift.b * o.much, .out = o.out, .roll = 0.5, .curl = 20});
    else handStep(p, l.id, s, half, o.at[fore ? 0 : 1], g.lift[fore ? 0 : 1] * o.much, fore ? 34 : 12);
  }
}
void bound(APose& p, const ClipContext& a, double u, const Gait& g, const BoundWay& o) {
  p.leg("H", {.lay = 1 - min(1.0, 1.6 * a.body["heels"])});
  if (tailKind(a) == Tail::stub) p.through = true;
  const double off = 1 - o.fly, land = off - o.hind, h = 0.5 * riseOf(g.time, o.fly), v = (4 * h - o.tall) / o.fly, vd = (4 * h + o.tall) / o.fly, v1 = (u - off) / o.fly;
  handStep(p, "FL", step(u, 0, o.fore), g.stride * o.fore * 0.5, o.at[0], o.lift[0], 40);
  handStep(p, "FR", step(u, 0.08, o.fore), g.stride * o.fore * 0.5, o.at[0], o.lift[0], 40);
  const bool stands = p.legs["HL"].lay < 0.5;
  for (const auto& [id, d] : {std::pair("HL", 0.0), std::pair("HR", 0.02)}) {
    if (stands) handStep(p, id, step(u, land + d, o.hind), g.stride * o.hind * 0.5, -0.12, 0.2, 10);
    else sole(p, id, step(u, land + d, o.hind), {.half = g.stride * o.hind * 0.5, .mid = o.at[1], .lift = o.lift[1], .out = 0.14, .roll = 0.12, .curl = 24});
  }
  const double y = u > off ? o.tall * (1 - v1) + 4 * h * v1 * (1 - v1) : path(u, {{0, 0, -vd}, {land * 0.42, -0.5 * o.deep, 0}, {land * 0.9, -0.12, 0}, {land + o.hind * 0.42, -o.deep, 0}, {off, o.tall, v}});
  tilt(p, o.pitch * cos(2 * PI * (u - 0.46)));
  const double bent = 0.1 * o.arch + 1.1 * o.arch * cos(2 * PI * (u - land + 0.1));
  p.spine({.arch = bent});
  p.hips(0.25 * bent);
  // (the back goes up as it bends, and not the shoulders and the hips down)
  double over = 0;
  for (const char* b : {"LeftUpperArm", "LeftThigh"}) over += (bone(p, b).p.y - p.skel.where(b).y) / legOf(p.skel) / 2;
  p.y += y - over;
  clear(p, a);
  // (what is in the air goes up with the body it hangs from)
  struct Foot { const char* id; double down, beat; };
  for (const Foot& f : {Foot{"FL", o.fore, 0}, Foot{"FR", o.fore, 0.08}, Foot{"HL", o.hind, land}, Foot{"HR", o.hind, land + 0.02}}) {
    const Step s = step(u, f.beat, f.down);
    if (s.on < 0) hang(p, f.id, ramp(s.air, 0, 0.12) * (1 - ramp(s.air, 0.97, 1)));
    // (the hind feet left behind, stretched out)
    if (s.on < 0 && f.id[0] == 'H') p.legs[f.id].ahead -= o.trail * (stands ? 0.25 : 1) * hold(s.air, 0, 0.2, 0.26, 0.62);
  }
}
double vault(double t, const ClipContext& a, const Leap& o, double most) {
  const double T = o.on - o.off, h = min(most, rise(a, T));
  return path(t, {{0, 0, 0}, {o.low, -o.crouch, 0}, {o.off, o.tall, (4 * h + o.land - o.tall) / T}, {o.on, o.land, (o.land - o.tall - 4 * h) / T}, {o.sunk, -o.sink, 0}, {o.rest, 0, 0}});
}
void fly(APose& p, double t, const Leap& o, double kick) {
  const double T = o.on - o.off, v = clamp((t - o.off) / T, 0, 1), air = hold(t, o.off - 0.02, o.off + 0.18 * T, o.on - 0.25 * T, o.on), early = hold(t, o.off - 0.14, o.off, o.on - 0.1, o.on - 0.02);
  // (the hands are off first and down first)
  p.leg("F", {.up = 0.3 * early * (1 - v), .ahead = 0.34 * early * (1 - v) + 0.3 * hold(v, 0.4, 0.8, 1, 1.4) * (1 - ramp(t, o.on, o.on + 0.16)), .flat = 1 - air, .curl = 50 * early * (1 - ramp(v, 0.5, 0.9)), .flex = 30 * early * (1 - ramp(v, 0.4, 0.8))});
  p.leg("H", {.up = 0.24 * hold(v, 0.2, 0.55, 0.7, 0.98), .ahead = -kick * hold(t, o.off - 0.1, o.off + 0.06, o.off + 0.2 * T, o.on - 0.15 * T) + 0.2 * hold(v, 0.6, 0.94, 1, 2) * (1 - ramp(t, o.on, o.on + 0.2)), .flat = 1 - air, .tip = 30 * hold(t, o.off - 0.08, o.off, o.off, o.off + 0.1), .curl = 30 * air, .lay = 1 - hold(t, o.off - 0.13, o.off - 0.02, o.on - 0.14 * T, o.on)});
  for (const char* id : {"FL", "FR"}) hang(p, id, hold(t, o.off - 0.1, o.off - 0.01, o.on - 0.03, o.on + 0.01));
  for (const char* id : {"HL", "HR"}) hang(p, id, hold(t, o.off - 0.01, o.off + 0.05, o.on - 0.03, o.on + 0.01));
}

namespace {

/** Round on the spot, to its left (`way` 1): every foot along a circle about the root. */
void turning(APose& p, double u, const ClipContext& a, int way) {
  stood(p, a);
  const Skel& s = p.skel;
  const Vec3& o = s.at[0];
  const double L = legOf(s), A = 26;
  const Gait& g = a.gaits["walk"];
  for (const LegDef& l : s.legs) {
    const Step q = step(u, beatOf(g, l.id), 0.62);
    const Vec3& r = s.where(l.toe);
    const double x = r.x - o.x, z = r.z - o.z, w = q.way * A * way * D, c = cos(w), n = sin(w), v = max(0.0, q.air);
    LegPose& leg = p.legs[l.id];
    leg.out += ((x * c + z * n - x) * l.side) / L;
    leg.ahead += (z * c - x * n - z) / L;
    leg.toe += (w / D) * l.side;
    leg.up += 0.2 * sin(PI * v);
    leg.curl = 26 * sin(PI * v);
  }
  p.y += 0.02 * wave(u * 2);
  p.spine({.left = way * 24.0});
  p.neck({.left = 16.0 * way}).head({.up = 3 * wave(u * 2), .left = 12.0 * way});
  restTail(p, a, 0, 0.8);
}
/** The neck, the ears and the tail of one that has nothing left in it. */
void limp(APose& p, const ClipContext& a, double k) {
  p.neck({.up = 8 * k, .tilt = -14 * k}).head({.up = 4 * k, .tilt = -8 * k});
  p.jaw(8 * k);
  ears(p, {.back = 18 * k});
  if (tailKind(a) == Tail::cord) p.tail({.sweep = 30 * k});
}

}  // namespace

AnimalClip alive(const AnimalClip& c) {
  const bool timed = c.length.gait.empty();
  const double len = timed ? c.length.seconds : 1, n = max(1.0, round(len * 3.2)), bursts = max(1.0, round(len / 2.2)), sideways = max(1.0, round(n / 3));
  AnimalClip lively = c;
  lively.fn = [=, fn = c.fn](APose& p, double t, double u, const ClipContext& a) {
    fn(p, t, u, a);
    const double w = (t / len) * n, k = timed ? 0.3 + 0.7 * smoothstep(-0.2, 0.5, wave((t / len) * bursts)) : 0.5;
    p.turn("Nose", -11 * k * max(0.0, wave(w)) + 5 * k * max(0.0, -wave(w)), 3 * k * wave((t / len) * sideways));
  };
  return lively;
}
void nibble(APose& p, const ClipContext& a, double t, double k, double turn) {
  const double z = muzzleOf(a), y = -0.034;
  toFace(p, "FL", {0.017, y + 0.004 * wave(turn), z + 0.012 + 0.004 * wave(turn + 0.25)}, k, 16, 30);
  toFace(p, "FR", {0.017, y - 0.004 * wave(turn), z + 0.012 - 0.004 * wave(turn + 0.25)}, k, 16, 30);
  p.jaw((5 + 4.5 * wave(t * 6)) * k);
  p.head({.up = 1.4 * wave(t * 6 + 0.2) * k});
}
void climbing(APose& p, double u, const ClipContext& a, int way, double much) {
  stood(p, a);
  const Skel& s = p.skel;
  const double L = legOf(s), A = span(s, "FL"), B = span(s, "HL");
  // (the wall: so far before its belly, or behind its back when it hangs head down)
  p.up += way > 0 ? 82 : -78;
  p.y += (way > 0 && tailKind(a) == Tail::plume ? 0.84 : 0.64) / L;
  p.x += 0.12 * wave(u + 0.1);
  p.spine({.arch = 5 + 9 * wave(u * 2), .left = 9 * wave(u)});
  p.neck({.up = way > 0 ? 6.0 : 22.0, .left = -5 * wave(u)}).head({.up = way > 0 ? 6.0 : 26.0, .left = 6 * wave(u + 0.1)});
  p.z += 0.06 * wave(u * 2);
  const double belly = 0.155 * pow(a.body["bulk"], 0.7);
  for (const LegDef& l : s.legs) {
    const bool fore = l.kind == "fore";
    const Step q = step(u, l.id == "FL" ? 0 : l.id == "HR" ? 0.08 : l.id == "FR" ? 0.5 : 0.58, 0.62);
    const Vec3 hip = bone(p, l.bones[0]).p;
    const double v = max(0.0, q.air);
    // along the wall the way it goes, out from it while a hand is off
    reach(p, l.id, Vec3(hip.x * (fore ? 1.5 : 2.2), hip.y + way * (fore ? 0.18 * A : -0.42 * B) + way * 0.36 * A * q.way * much, s.at[0].z + p.z * L + way * (belly - 0.2 * A * sin(PI * v) * much)));
    LegPose& g = p.legs[l.id];
    g.flat = g.lay = g.toe = 0;
    g.curl = fore ? -34 + 60 * sin(PI * v) : 6 + 20 * sin(PI * v);
    g.splay = fore ? 40 : 70;
  }
  ears(p, {.back = 12 + 6 * wave(u * 2)});
  if (tailKind(a) != Tail::stub) tailAs(p, 0.9, [&](double f) { return (way > 0 ? -84 : 84) + 10 * wave(u * 2 - 0.4 * f); }, [&](double f) { return 20 * wave(u - 0.5 * f) * f; });
}

const Clips& RODENT_CLIPS() {
  using A = const ClipContext&;
  static const Clips all{
    {"Idle", clip("Sit about", "stand", 6, true, [](APose& p, double t, double u, A a) {
      stood(p, a);
      p.breathe(u * 14, 0.5);
      // it looks in jerks, lifts its nose to smell, and is still between
      const double l = snap(t, {{0, 0}, {0.7, 16}, {2.1, -12}, {3.5, -18}, {4.6, 6}, {5.5, 0}}), n = snap(t, {{0, 0}, {1.2, 9}, {2.1, -4}, {2.9, 7}, {3.5, 0}, {4.9, -5}, {5.6, 0}});
      p.x += 0.02 * wave(u);
      p.up += 2.5 * hold(t, 1.2, 1.35, 2, 2.15) + 2 * hold(t, 2.9, 3, 3.4, 3.55);
      p.neck({.up = 0.6 * n, .left = 0.45 * l}).head({.up = n, .left = 0.6 * l, .tilt = 0.25 * l});
      ear(p, 'L', {.back = 6 * wave(u), .turn = 24 * hold(t, 0.6, 0.7, 1.5, 1.7)});
      ear(p, 'R', {.back = 5 * wave(u + 0.3), .turn = 22 * hold(t, 3.4, 3.5, 4.3, 4.5)});
      restTail(p, a, u);
      p.blink(blinks(t, 2.05, 4.55));
    })},
    {"LookAround", clip("Look about", "stand", 7, true, [](APose& p, double t, double u, A a) {
      stood(p, a);
      const double k = hold(t, 0.2, 0.55, 5.9, 6.5), l = snap(t, {{0, 0}, {0.8, 48}, {1.9, 30}, {2.7, -44}, {4.1, -26}, {4.7, 10}, {5.8, 0}}, 0.16);
      haunches(p, a, 0.42 * k, 40);
      p.spine({.left = 0.2 * l});
      p.neck({.left = 0.5 * l}).head({.up = snap(t, {{0, 0}, {1.4, 8}, {2.6, 0}, {3.6, 12}, {4.7, 0}}), .left = 0.45 * l, .tilt = 0.12 * l});
      hands(p, min(1.0, 2 * k), {.out = 0.2, .up = -0.42, .ahead = 0.5}, "FL");
      hands(p, min(1.0, 2 * k), {.out = 0.2, .up = -0.58, .ahead = 0.42}, "FR");
      ears(p, {.back = -8 * k});
      ear(p, 'L', {.turn = 26 * hold(t, 2.6, 2.75, 4, 4.3)});
      ear(p, 'R', {.turn = 26 * hold(t, 0.75, 0.9, 1.8, 2.1)});
      restTail(p, a, u);
      p.breathe(u * 16, 0.4);
      p.blink(blinks(t, 2.7, 4.75));
    })},
    {"Alert", clip("Up, all ears", "stand", 4, true, [](APose& p, double t, double u, A a) {
      stood(p, a);
      haunches(p, a, 1, 60, 0.32);
      const double l = snap(t, {{0, 0}, {1.5, 14}, {2.8, 0}}, 0.1);
      p.neck({.up = 8, .left = 0.4 * l}).head({.up = 2, .left = 0.6 * l});
      hands(p, 1, {.out = 0.19, .up = -0.36, .ahead = 0.52, .curl = 62});
      ears(p, {.back = -14});
      ear(p, 'R', {.turn = 24 * hold(t, 2.2, 2.3, 3.1, 3.3)});
      restTail(p, a, 0);
      p.breathe(u * 12, 0.35);
      p.blink(blinks(t, 1.5));
    })},
    {"Walk", clip("Trip along", "move", "walk", true, [](APose& p, double, double u, A a) {
      carried(p, a, 0.3);
      trip(p, a, u, a.gaits["walk"]);
      p.y += 0.03 * cos(4 * PI * (u - 0.12)) - 0.02;
      p.x += 0.03 * wave(u + 0.02);
      p.roll -= 2 * wave(u + 0.02);
      p.spine({.left = 6 * cos(2 * PI * u)});
      p.neck({.up = -4 + 3 * wave(u * 2), .left = -3 * cos(2 * PI * u)}).head({.up = 4 - 2 * wave(u * 2), .left = 4 * wave(u)});
      ears(p, {.back = 4 + 4 * wave(u * 2)});
      if (tailKind(a) == Tail::plume) p.tail({.up = -14 + 4 * wave(u * 2), .curl = -20, .wave = 5, .at = u});
      else tailAs(p, 1, [](double f) { return -30 * (1 - f) + 6 * f; }, [u](double f) { return 16 * wave(u - 0.7 * f) * (0.3 + f); });
    })},
    {"Trot", clip("Scurry", "move", "trot", true, [](APose& p, double, double u, A a) {
      carried(p, a, 0.7);
      trip(p, a, u, a.gaits["trot"]);
      p.y += 0.045 * cos(4 * PI * (u - 0.46)) - 0.06;
      p.up -= 2;
      p.roll -= 1.5 * wave(u);
      p.spine({.left = 5 * cos(2 * PI * u)});
      p.neck({.up = -6}).head({.up = 8 + 2 * wave(u * 2)});
      ears(p, {.back = 16 + 6 * wave(u * 2)});
      runTail(p, a, u * 2, 6, 5);
    })},
    {"Canter", clip("Bound along", "move", "canter", true, [](APose& p, double, double u, A a) {
      carried(p, a, 0.8);
      bound(p, a, u, a.gaits["canter"], {.fly = 0.32, .arch = 22, .pitch = 9, .hind = 0.3, .fore = 0.17, .deep = 0.03, .lift = {0.28, 0.1}});
      p.level(0.8);
      ears(p, {.back = 16 + 12 * wave(u - 0.05)});
      runTail(p, a, u, 14, 20);
    })},
    {"Run", clip("Dash", "move", "gallop", true, [](APose& p, double, double u, A a) {
      carried(p, a, 1);
      bound(p, a, u, a.gaits["gallop"], {.fly = 0.36, .arch = 25, .pitch = 7, .hind = 0.24, .fore = 0.12, .deep = 0.02, .lift = {0.3, 0.1}});
      p.neck({.up = -8}).level(0.84);
      ears(p, {.back = 40 + 14 * wave(u - 0.05)});
      runTail(p, a, u, 8, 16);
      p.blink(0.08);
    })},
    {"WalkBack", clip("Back away", "move", "walk", true, [](APose& p, double, double u, A a) {
      carried(p, a);
      trip(p, a, 1 - u, a.gaits["walk"], {.much = 0.5});
      p.y -= 0.05;
      p.neck({.up = 4}).head({.up = -2 + 2 * wave(u * 2)});
      ears(p, {.back = 14});
      restTail(p, a, 0, 0.8);
    }, {.speed = -0.5})},
    {"TurnLeft", clip("Turn on the spot, left", "move", "walk", true, [](APose& p, double, double u, A a) { turning(p, u, a, 1); })},
    {"TurnRight", clip("Turn on the spot, right", "move", "walk", true, [](APose& p, double, double u, A a) { turning(p, u, a, -1); })},
    {"Sneak", clip("Creep", "move", "stalk", true, [](APose& p, double, double u, A a) {
      carried(p, a, 0.5);
      trip(p, a, u, a.gaits["stalk"], {.at = {0.14, 0.05}});
      p.y -= 0.16;
      p.up -= 3;
      p.x += 0.05 * wave(u + 0.1);
      p.spine({.arch = -10, .left = 7 * cos(2 * PI * u)});
      p.neck({.up = -10, .left = 4 * wave(u)}).head({.up = 14 + 3 * wave(u * 2), .left = 5 * wave(u + 0.1)});
      ear(p, 'L', {.back = -6 + 8 * wave(u), .turn = 10});
      ear(p, 'R', {.back = -6 - 8 * wave(u), .turn = 10});
      if (tailKind(a) != Tail::stub) tailAs(p, 1, [](double f) { return -26 * (1 - f) + 4; }, [u](double f) { return 14 * wave(u - 0.6 * f) * f; });
    })},
    {"Jump", clip("Jump", "move", 0.86, false, [](APose& p, double t, double, A a) {
      stood(p, a, ramp(t, 0.1, 0.25));
      const double T = 0.32;
      const Leap o{.low = 0.16, .off = 0.25, .on = 0.57, .sunk = 0.64, .rest = 0.86, .crouch = 0.2, .sink = 0.2, .tall = 0.42, .land = 0.16};
      const auto at = [&](double v) { return o.off + v * T; };
      p.y += vault(t, a, o, 0.8);
      p.up += keys(t, {{0, 0}, {0.16, -4}, {at(0.05), 26}, {at(0.5), 3}, {at(0.95), -20}, {at(1) + 0.1, -4}, {o.rest, 0}});
      p.spine({.arch = keys(t, {{0, 0}, {0.16, 18}, {at(0.06), -26}, {at(0.5), 8}, {at(0.95), 26}, {at(1) + 0.09, 16}, {o.rest, 0}})});
      fly(p, t, o, 0.35);
      p.level(0.75);
      ears(p, {.back = 6 + 34 * hold(t, at(-0.15), at(0.25), at(0.6), at(1.5))});
      const double k = hold(t, 0.12, at(0.1), at(0.9), o.rest);
      if (tailKind(a) != Tail::stub) tailAs(p, k, [&](double f) { return keys(t, {{at(0), -20}, {at(0.5), 18}, {at(1), 60}, {o.rest, 20}}) * (0.4 + 0.6 * f); });
      restTail(p, a, 0, 1 - k);
    }, {.marks = {{"leap", 0.25}, {"land", 0.57}}})},
    {"Swim", clip("Swim", "water", 0.9, true, [](APose& p, double, double u, A a) {
      stood(p, a);
      p.through = true;
      p.draft = waterline(p.skel, a.L);
      p.up += 7;
      p.y += 0.03 * wave(u * 2);
      p.spine({.left = 5 * wave(u)});
      p.neck({.up = 9}).head({.up = 3 - 2 * wave(u * 2)});
      // the hands folded under the chin, the hind feet that kick by turns, the tail that steers
      hands(p, 1, {.out = 0.18, .up = -0.5, .ahead = 0.42, .curl = 60});
      for (const auto& [id, d] : {std::pair("HL", 0.0), std::pair("HR", 0.5)}) {
        const double s = wave(u + d), c = wave(u + d + 0.25), R = span(p.skel, id);
        const Vec3 h = bone(p, d ? "RightThigh" : "LeftThigh").p;
        reach(p, id, Vec3(h.x * 1.12, h.y - R * (0.33 - 0.11 * c), h.z - R * (0.36 - 0.26 * s)));
        LegPose& g = p.legs[id];
        g.lay = g.flat = 0;
        g.curl = 20 + 34 * max(0.0, s);
      }
      const bool oar = a.options["tail"] == "paddle";
      tailAs(p, 1, [&](double f) { return oar ? 26 * wave(u - 0.4 * f) : 2; }, [&](double f) { return (oar ? 0 : 26) * wave(u - 0.7 * f) * (0.3 + f); });
      ears(p, {.back = 16});
    }, {.speed = 1.4})},

    {"SitDown", clip("Sit up", "rest", 0.8, false, [](APose& p, double t, double, A a) {
      stood(p, a);
      const double k = keys(t, {{0, 0}, {0.5, 1.05}, {0.8, 1}});
      haunches(p, a, k);
      hands(p, min(1.0, max(0.0, 2.6 * k - 0.1)));
      restTail(p, a, 0);
    }, {.into = "Sit"})},
    {"Sit", clip("Sit up on its haunches", "rest", 6, true, [](APose& p, double t, double u, A a) {
      stood(p, a);
      haunches(p, a, 1);
      const double l = snap(t, {{0, 0}, {0.9, 20}, {2.3, -16}, {3.9, -26}, {5.1, 0}});
      p.neck({.left = 0.45 * l}).head({.up = snap(t, {{0, 0}, {1.4, 8}, {2.3, 0}, {4.4, 10}, {5.1, 0}}), .left = 0.6 * l, .tilt = 0.3 * l});
      hands(p, 1, {.up = -0.24 + 0.07 * hold(t, 3, 3.1, 3.4, 3.6)});
      ear(p, 'L', {.turn = 24 * hold(t, 2.2, 2.3, 3.2, 3.4)});
      ear(p, 'R', {.turn = 24 * hold(t, 0.8, 0.9, 1.8, 2)});
      restTail(p, a, u);
      p.breathe(u * 14, 0.4);
      p.blink(blinks(t, 0.92, 3.92));
    })},
    {"StandUp", clip("Down on all fours", "rest", 0.7, false, [](APose& p, double t, double, A a) {
      stood(p, a);
      const double k = keys(t, {{0, 1}, {0.5, -0.04}, {0.7, 0}});
      haunches(p, a, k);
      hands(p, min(1.0, max(0.0, 2.8 * k)));
      restTail(p, a, 0);
    }, {.into = "Idle"})},
    {"LieDown", clip("Settle down", "rest", 1.4, false, [](APose& p, double t, double, A a) {
      stood(p, a);
      loaf(p, a, ramp(t, 0.15, 1.1));
      p.roll += 3 * wave(t * 1.8) * hold(t, 0.4, 0.7, 0.9, 1.3);
      ears(p, {.back = 10 * ramp(t, 0.6, 1.3)});
      restTail(p, a, 0);
    }, {.into = "Lie"})},
    {"Lie", clip("Lie like a loaf", "rest", 6, true, [](APose& p, double t, double u, A a) {
      stood(p, a);
      loaf(p, a, 1);
      p.breathe(u * 12, 0.8);
      const double l = snap(t, {{0, 0}, {1.6, 12}, {3.4, -8}, {5, 0}}, 0.3);
      p.neck({.left = 0.6 * l}).head({.left = 0.5 * l, .tilt = 0.3 * l});
      ear(p, 'L', {.back = 10, .turn = 22 * hold(t, 2.2, 2.35, 3.2, 3.5)});
      ear(p, 'R', {.back = 10 + 4 * wave(u)});
      restTail(p, a, 0);
      p.blink(max(0.25 + 0.6 * hold(t, 3.8, 4.4, 5, 5.6), blinks(t, 1.4)));
    })},
    {"FallAsleep", clip("Roll itself up", "rest", 2.4, false, [](APose& p, double t, double, A a) {
      stood(p, a);
      const double k = keys(t, {{0, 0}, {1.7, 1.03}, {2.1, 1}, {2.4, 1}});
      if (k < 1) loaf(p, a, 1 - k);
      restTail(p, a, 0, max(0.0, 1 - k));
      ball(p, a, min(1.0, k));
      p.lie = 1;
      p.blink(keys(t, {{0, 0.25}, {0.6, 0.7}, {0.9, 0.3}, {1.9, 1}}));
    }, {.into = "Sleep"})},
    {"Sleep", clip("Sleep in a ball", "rest", 5, true, [](APose& p, double t, double u, A a) {
      stood(p, a);
      ball(p, a, 1);
      p.breathe(u * 3, 2.2);
      p.blink(1);
      ears(p, {.back = 26});
      ear(p, 'L', {.turn = 14 * hold(t, 3, 3.05, 3.1, 3.3)});
    })},
    {"GetUp", clip("Get up", "rest", 1.1, false, [](APose& p, double t, double, A a) {
      stood(p, a);
      loaf(p, a, 1 - ramp(t, 0.05, 0.8));
      p.up += 7 * hold(t, 0.1, 0.4, 0.5, 1);
      restTail(p, a, 0);
      ears(p, {.back = 10 * (1 - ramp(t, 0, 0.5))});
    }, {.into = "Idle"})},

    {"EatStart", clip("Pick something up", "eat", 1.1, false, [](APose& p, double t, double, A a) {
      stood(p, a);
      if (grazer(a)) {
        graze(p, a, ramp(t, 0.1, 0.9), 0.06);
        restTail(p, a, 0);
        return;
      }
      // the nose finds it, both hands take it, and up
      const double d = hold(t, 0, 0.32, 0.45, 0.72), k = ramp(t, 0.42, 0.98);
      haunches(p, a, k, 40);
      if (d > 0) p.muzzle = {.k = d, .y = 0.12, .pitch = -40, .bend = a.manner.bend};
      p.up -= 5 * d;
      nibble(p, a, 0, min(1.0, 2 * k));
      restTail(p, a, 0);
    }, {.into = "Eat"})},
    {"Eat", clip("Eat out of its hands", "eat", 4, true, [](APose& p, double t, double u, A a) {
      stood(p, a);
      if (grazer(a)) {
        graze(p, a, 1, 0.05 + 0.2 * hold(t, 2.3, 2.5, 3.3, 3.7));
        p.jaw(6 + 6 * wave(t * 3));
        p.neck({.left = 8 * wave(u)}).head({.up = 2.5 * wave(t * 3 + 0.2), .left = 7 * wave(u + 0.05), .tilt = 3 * wave(u * 2)});
      } else {
        haunches(p, a, 1, 40);
        // it goes round in the hands, a corner at a time
        const double l = snap(t, {{0, 0}, {1.7, 14}, {2.9, 0}}, 0.14);
        p.neck({.left = 0.4 * l}).head({.up = snap(t, {{0, -4}, {1.7, 6}, {2.9, -4}}), .left = 0.6 * l});
        nibble(p, a, t, 1, snap(t, {{0, 0}, {0.9, 0.5}, {2.2, 1}, {3.3, 1.5}}, 0.25) * (2 / 1.5));
      }
      ear(p, 'L', {.turn = 22 * hold(t, 1.6, 1.7, 2.6, 2.8)});
      ear(p, 'R', {.back = 5 * wave(u)});
      restTail(p, a, u);
      p.breathe(u * 8, 0.35);
      p.blink(blinks(t, 0.7, 2.95));
    })},
    {"EatEnd", clip("Done", "eat", 0.9, false, [](APose& p, double t, double, A a) {
      stood(p, a);
      if (grazer(a)) {
        graze(p, a, 1 - ramp(t, 0.05, 0.8), 0.06);
        p.jaw(6 * max(0.0, wave(t * 4)) * (1 - ramp(t, 0.6, 0.9)));
        restTail(p, a, 0);
        return;
      }
      const double k = 1 - ramp(t, 0.25, 0.8);
      haunches(p, a, k, 40);
      nibble(p, a, t, min(1.0, 2.6 * k));
      p.jaw(5 * max(0.0, wave(t * 5)) * (1 - ramp(t, 0.6, 0.9)));
      restTail(p, a, 0);
    }, {.into = "Idle"})},
    {"Drink", clip("Drink", "eat", 3, true, [](APose& p, double t, double u, A a) {
      stood(p, a);
      graze(p, a, 1, 0.05);
      p.jaw(5 + 4 * wave(t * 5));
      p.head({.up = 1.2 * wave(t * 5)});
      p.breathe(u * 6, 0.35);
      ear(p, 'L', {.back = 6});
      ear(p, 'R', {.back = 4, .turn = 24 * hold(t, 1.6, 1.7, 2.3, 2.5)});
      restTail(p, a, u);
      p.blink(blinks(t, 1.2));
    })},
    {"Sniff", clip("Sniff about", "eat", 3, true, [](APose& p, double t, double u, A a) {
      stood(p, a);
      graze(p, a, 0.92, 0.17 + 0.05 * wave(u * 3));
      p.neck({.left = 18 * wave(u)}).head({.up = 5 + 3 * wave(t * 5), .left = 13 * wave(u + 0.06)});
      p.spine({.left = 8 * wave(u)});
      ears(p, {.back = 2});
      p.breathe(t * 4, 0.3);
      restTail(p, a, u);
      p.blink(blinks(t, 1.8));
    })},

    {"Yawn", clip("Yawn", "voice", 2.2, false, [](APose& p, double t, double, A a) {
      stood(p, a);
      const double k = hold(t, 0.25, 0.9, 1.3, 1.9);
      tilt(p, 6 * k);
      p.y -= 0.08 * k;
      p.leg("F", {.ahead = 0.08 * k});
      p.neck({.up = 8 * k}).head({.up = 15 * k, .tilt = 6 * k});
      p.jaw(40 * hold(t, 0.35, 0.9, 1.35, 1.7));
      ears(p, {.back = 26 * k});
      restTail(p, a, 0);
      p.blink(hold(t, 0.45, 0.8, 1.4, 1.9));
      p.breathe(0.25 * k, 1.6);
    })},
    {"Happy", clip("Hop for joy", "feel", 1.4, true, [](APose& p, double t, double u, A a) {
      stood(p, a);
      // straight up off all fours, twice, thrown a little round each time
      const double half = 0.7, q = mod(t, half), s = t < half ? 1 : -1, T = 0.27, v = hold(q, 0.18, 0.2 + 0.4 * T, 0.2 + 0.6 * T, 0.2 + T);
      const Leap o{.low = 0.11, .off = 0.2, .on = 0.2 + T, .sunk = 0.28 + T, .rest = half, .crouch = 0.14, .sink = 0.14, .tall = 0.24, .land = 0.12};
      p.y += vault(q, a, o, 0.42);
      p.left += 16 * s * v;
      p.roll += 9 * s * v;
      p.up += 12 * hold(q, 0.12, 0.22, 0.24, 0.36) - 7 * hold(q, 0.3, 0.42, 0.44, 0.6);
      fly(p, q, o, 0.1);
      p.spine({.left = 18 * s * v});
      p.neck({.up = 5}).head({.up = 8 * v, .tilt = -14 * s * v});
      ears(p, {.back = 10 + 24 * wave(u * 2 - 0.2)});
      const auto sweep = [u](double f) { return 30 * wave(u - 0.4 * f) * f; };
      if (tailKind(a) == Tail::stub) p.tail({.left = 24 * wave(u * 6)});
      else if (tailKind(a) == Tail::plume) tailAs(p, 0.8, {}, sweep);
      else tailAs(p, 0.8, [u](double f) { return 20 * wave(u * 2 - 0.3 * f); }, sweep);
      p.jaw(6 * v);
      p.blink(0.25);
    })},
    {"Scared", clip("Press itself flat", "feel", 2.4, true, [](APose& p, double t, double u, A a) {
      stood(p, a);
      p.lie = 0.94;
      p.leg("F", {.ahead = 0.24, .lay = 0.7});
      p.spine({.arch = -4});
      p.neck({.up = -14}).head({.up = 13 + 1.2 * wave(u * 26), .left = 4 * wave(u)});
      p.x += 0.012 * wave(u * 26);
      ears(p, {.back = 58, .out = 8});
      p.breathe(u * 14, 1);
      if (tailKind(a) == Tail::plume) p.tail({.up = 12, .curl = 60});
      else tailAs(p, 1, [] { return -8; }, [](double f) { return -70 * f; });
      p.blink(blinks(t, 1.3));
    })},
    {"ShakeOff", clip("Shake itself", "feel", 1.2, false, [](APose& p, double t, double, A a) {
      stood(p, a);
      const double k = hold(t, 0.05, 0.2, 0.7, 0.95);
      const auto f = [&](double d) { return k * wave((t - d) * 7); };
      p.y -= 0.06 * k;
      p.head({.tilt = 30 * f(0)}).neck({.up = -5 * k, .tilt = 14 * f(0.03)});
      p.spine({.twist = 11 * f(0.08)});
      p.hips(0, 0, 9 * f(0.16));
      ear(p, 'L', {.back = 14 * k, .out = 16 * k + 18 * f(0.05)});
      ear(p, 'R', {.back = 14 * k, .out = 16 * k - 18 * f(0.05)});
      restTail(p, a, 0);
      p.tail({.left = 22 * f(0.2), .wave = 12 * k, .at = t * 7});
      p.blink(hold(t, 0.02, 0.18, 0.75, 0.95));
    })},
    {"Stretch", clip("Stretch", "feel", 2.4, false, [](APose& p, double t, double, A a) {
      stood(p, a);
      const double f = hold(t, 0.1, 0.65, 1.1, 1.55), b = hold(t, 1.25, 1.65, 1.85, 2.3);
      p.up -= 12 * f - 7 * b;
      p.y += 0.06 * f + 0.06 * b;
      p.z += -0.12 * f + 0.5 * b;
      p.shift("F", {.ahead = 0.26 * f + 0.45 * b});
      p.spine({.arch = -24 * f - 14 * b});
      p.leg("H", {.lay = 1 - ramp(b, 0, 0.6)});
      p.hips(-14 * f);
      p.neck({.up = 14 * f + 8 * b}).level(0.4);
      p.jaw(20 * hold(t, 0.45, 0.75, 1, 1.35));
      ears(p, {.back = 22 * f});
      restTail(p, a, 0, 1 - 0.8 * f);
      if (tailKind(a) != Tail::stub) tailAs(p, 0.8 * f, [] { return 34; });
      p.blink(hold(t, 0.4, 0.7, 1.1, 1.5));
    })},

    {"Threaten", clip("Stand up to somebody", "fight", 2, true, [](APose& p, double t, double u, A a) {
      stood(p, a);
      haunches(p, a, 1, 56, 0.2);
      p.z += 0.05 * wave(u * 2);
      p.neck({.up = 2}).head({.up = -6 + 1 * wave(u * 20), .left = 7 * wave(u)});
      // both fists up and the teeth to be seen, that chatter
      for (const auto& [id, d] : {std::pair("FL", 0.0), std::pair("FR", 0.4)}) hands(p, 1, {.out = 0.42, .up = 0.02 + 0.1 * wave(u * 2 + d), .ahead = 0.68, .curl = 6, .grip = 40}, id);
      p.jaw(12 + 5 * wave(t * 8));
      ears(p, {.back = 34});
      restTail(p, a, 0);
      if (tailKind(a) == Tail::plume) bristle(p, 1);
      p.breathe(u * 8, 0.7);
      p.blink(0.12);
    })},
    {"Attack", clip("Leap and bite", "fight", 0.9, false, [](APose& p, double t, double, A a) {
      stood(p, a);
      const double w = hold(t, 0, 0.2, 0.23, 0.36), s = hold(t, 0.22, 0.36, 0.44, 0.84);
      p.z += -0.24 * w + 0.75 * s;
      p.y += -0.1 * w - 0.04 * s;
      p.up += -4 * w + 4 * s;
      p.spine({.arch = 20 * w - 16 * s});
      p.leg("H", {.tip = 24 * s, .lay = 1 - 0.9 * s});
      p.neck({.up = 6 * w - 6 * s}).head({.up = 9 * w + 5 * s, .tilt = 10 * s});
      for (const auto& [id, d] : {std::pair("FL", 0.0), std::pair("FR", 0.04)}) p.leg(id, {.up = 0.45 * hold(t, 0.2 + d, 0.3 + d, 0.36 + d, 0.52 + d), .ahead = -0.05 * w + 0.72 * s, .flat = 1 - hold(t, 0.2, 0.28, 0.4, 0.52), .curl = 20 * s});
      p.jaw(36 * hold(t, 0.16, 0.31, 0.36, 0.41) + 7 * hold(t, 0.4, 0.45, 0.65, 0.84));
      ears(p, {.back = 44 * max(w, s)});
      restTail(p, a, 0, 1 - s);
      if (tailKind(a) != Tail::stub) tailAs(p, s, [] { return 14; });
    }, {.marks = {{"bite", 0.38}}})},
    {"Hurt", clip("Hit", "fight", 0.65, false, [](APose& p, double t, double, A a) {
      stood(p, a);
      const double k = keys(t, {{0, 0}, {0.07, 1}, {0.2, 0.7}, {0.5, -0.05}, {0.65, 0}});
      p.x -= 0.16 * k;
      p.z -= 0.1 * k;
      p.y -= 0.05 * k;
      p.roll += 9 * k;
      p.spine({.arch = 14 * k, .left = 18 * k});
      p.neck({.up = 8 * k, .left = 12 * k}).head({.up = 8 * k, .tilt = 14 * k});
      p.jaw(24 * hold(t, 0, 0.06, 0.2, 0.34));
      ears(p, {.back = 40 * k});
      restTail(p, a, 0);
      p.tail({.up = 20 * k});
      p.blink(0.85 * hold(t, 0, 0.1, 0.2, 0.42));
    })},
    {"Die", clip("Fall and lie dead", "fight", 1.5, false, [](APose& p, double t, double, A a) {
      stood(p, a);
      p.up += 12 * lean(a) * hold(t, 0, 0.18, 0.28, 0.6);
      p.jaw(20 * hold(t, 0.02, 0.1, 0.3, 0.5));
      clear(p, a);
      fallen(p, a, max(0.0, keys(t, {{0.18, 0}, {0.72, 1.05}, {0.85, 0.98}, {1, 1}})));
      limp(p, a, ramp(t, 0.4, 1.1));
      p.head({.tilt = 5 * ring(t - 0.76, 2.6, 0.35)});
      p.blink(ramp(t, 0.8, 1.15));
    }, {.into = "Dead", .marks = {{"fall", 0.72}}})},
    {"Dead", clip("Lie dead", "fight", 1, true, [](APose& p, double, double, A a) {
      stood(p, a);
      fallen(p, a, 1);
      limp(p, a, 1);
      p.blink(1);
    })},

    {"Upright", clip("Stand on its hind legs", "tricks", 5, true, [](APose& p, double t, double u, A a) {
      stood(p, a);
      haunches(p, a, 1, 68, 0.62);
      p.y += 0.02 * wave(u * 2);
      const double l = snap(t, {{0, 0}, {0.6, 42}, {1.9, -20}, {2.7, -46}, {4.2, 0}}, 0.16);
      p.spine({.left = 0.15 * l});
      p.neck({.up = 4, .left = 0.45 * l}).head({.up = snap(t, {{0, 4}, {1.2, 14}, {1.9, 4}, {3.3, 16}, {4.2, 4}}), .left = 0.5 * l});
      hands(p, 1, {.out = 0.18, .up = -0.4 + 0.04 * wave(u * 2), .ahead = 0.48, .curl = 66});
      ear(p, 'L', {.back = -8, .turn = 24 * hold(t, 2.6, 2.7, 4, 4.2)});
      ear(p, 'R', {.back = -8, .turn = 24 * hold(t, 0.55, 0.65, 1.7, 1.9)});
      restTail(p, a, 0);
      p.breathe(u * 12, 0.35);
      p.blink(blinks(t, 1.95, 4.25));
    })},
    {"SniffAir", clip("Smell what is in the wind", "tricks", 3, true, [](APose& p, double t, double u, A a) {
      stood(p, a);
      haunches(p, a, 0.62, 44);
      const double w = wave(u * 2);
      p.z += 0.06;
      p.neck({.up = 14 + 3 * w, .left = 12 * wave(u)}).head({.up = 16 + 5 * w + 2 * wave(t * 6), .left = 9 * wave(u + 0.06)});
      hands(p, 1, {.up = -0.44, .ahead = 0.55, .curl = 58}, "FL");
      hands(p, 1, {.up = -0.56, .ahead = 0.45, .curl = 62}, "FR");
      ears(p, {.back = 8});
      restTail(p, a, u);
      p.breathe(t * 5, 0.5);
      p.blink(max(0.3, blinks(t, 1.7)));
    })},
    {"WashFace", clip("Wash its face", "tricks", 3.2, true, [](APose& p, double t, double u, A a) {
      stood(p, a);
      // the hands licked, then both drawn down over the face from behind the ears, again and again
      const double w = hold(t, 0.6, 0.85, 2.85, 3.1), lick = 1 - w, H = 2.5, z = muzzleOf(a);
      haunches(p, a, 1, 46);
      const double s0 = 0.5 + 0.5 * cos(2 * PI * H * (t - 0.85));
      p.neck({.up = -5}).head({.up = -8 - 12 * w * (1 - s0) + 3 * lick * wave(t * 6.25), .tilt = 5 * wave(u * 2) * w});
      for (const auto& [id, d] : {std::pair("FL", 0.0), std::pair("FR", 0.04)}) {
        const double q = 0.5 + 0.5 * cos(2 * PI * H * (t - 0.85 - d));
        // (over the face, a hand's thickness off it: an egg about the skull)
        const Vec3 way(lerp(0.34, 0.62, q), lerp(-0.1, 0.8, q), lerp(1, 0.28, q));
        const double l = 1 / hypot(way.x / 0.056, way.y / 0.057, way.z / (z - 0.045)) + 0.021;
        toFace(p, id, {lerp(0.009, way.x * l, w), lerp(-0.018 + 0.006 * wave(t * 6.25 + d * 4), 0.034 + way.y * l, w), lerp(z + 0.012, 0.045 + way.z * l, w)}, 1, 14);
      }
      p.jaw(7 * lick * (0.6 + 0.4 * wave(t * 6.25)));
      ears(p, {.back = 10 + 30 * w * s0});
      restTail(p, a, u);
      p.blink(w * (0.35 + 0.65 * s0));
    })},
    {"StuffCheeks", clip("Fill its cheeks", "tricks", 4.2, false, [](APose& p, double t, double, A a) {
      stood(p, a);
      // one thing after the other, pushed in with both hands: left, right, left, right
      const double k = keys(t, {{0, 0}, {0.45, 1.04}, {0.6, 1}, {3.7, 1}, {4.15, 0}}), z = muzzleOf(a);
      const int n = int(floor(clamp((t - 0.6) / 0.75, 0, 3.999))), s = n % 2 ? -1 : 1;
      const double q = clamp((t - 0.6) / 0.75, 0, 4) - n, go = t > 0.6 && t < 3.6 ? 1 : 0, push = go * hold(q, 0.42, 0.62, 0.74, 0.96);
      const auto full = [&](int first) {
        double m = 0;
        for (int i = first; i < 4; i += 2) m += 0.5 * ramp(t, 0.6 + 0.75 * (i + 0.5), 0.6 + 0.75 * (i + 0.82));
        return m;
      };
      haunches(p, a, k, 42);
      p.neck({.up = 2 * push}).head({.up = 9 * push - 3, .left = -7 * s * push, .tilt = 9 * s * push});
      const double low = go * (1 - hold(q, 0.2, 0.44, 0.8, 1.02));
      for (const auto& [id, d] : {std::pair("FL", 0.0), std::pair("FR", 0.003)}) toFace(p, id, {0.012 + 0.012 * low, lerp(-0.016, -0.055, low) + d, z + 0.012 - 0.016 * push + 0.02 * low}, min(1.0, 1.2 * k), 18, 26);
      p.jaw(24 * go * hold(q, 0.32, 0.5, 0.62, 0.8) + 4 * max(0.0, wave(t * 7)) * (1 - push) * k);
      stuffed(p, full(0), "Left");
      stuffed(p, full(1), "Right");
      ears(p, {.back = 10 * push});
      restTail(p, a, 0);
      p.blink(0.6 * push);
    }, {.into = "Stuffed"})},
    {"Stuffed", clip("Sit with full cheeks", "tricks", 3, true, [](APose& p, double t, double u, A a) {
      stood(p, a);
      stuffed(p, 1 + 0.05 * wave(u * 3));
      const double l = snap(t, {{0, 0}, {0.8, 16}, {1.9, -12}, {2.6, 0}});
      p.neck({.left = 0.4 * l}).head({.up = 3, .left = 0.6 * l, .tilt = 0.3 * l});
      p.jaw(2 + 2 * max(0.0, wave(t * 5)) * hold(t, 1, 1.1, 1.7, 1.8));
      p.breathe(u * 7, 0.45);
      restTail(p, a, u);
      p.blink(blinks(t, 0.85, 2.0));
    })},
    {"Scratch", clip("Scratch behind its ear", "tricks", 2.4, true, [](APose& p, double t, double, A a) {
      stood(p, a);
      // on three feet, the head held down to the hind foot that goes like a drum
      const double k = hold(t, 0.15, 0.45, 1.95, 2.3), w = wave(t * 7.5) * hold(t, 0.4, 0.55, 1.8, 2);
      p.roll -= 9 * k;
      p.x -= 0.14 * k;
      p.up += 10 * lean(a) * k;
      p.spine({.arch = 14 * k, .left = 34 * k});
      clear(p, a);
      p.neck({.up = -8 * k, .left = 14 * k}).head({.up = -8 * k, .left = 6 * k, .tilt = 30 * k + 1.5 * w});
      reach(p, "HL", onHead(p, 0.062, 0.05, -0.012 + 0.016 * w).addScaledVector(Y, (-0.02 + 0.012 * w) * 1.4), k);
      LegPose& g = p.legs["HL"];
      g.lay = g.flat = 1 - ramp(k, 0, 0.35);
      g.curl = 30 * k;
      g.splay = 26 * k;
      p.legs["HR"].lay = 1;
      ear(p, 'L', {.back = 26 * k, .out = 14 * k + 5 * w});
      restTail(p, a, 0);
      p.blink(0.75 * k);
    })},
    {"Freeze", clip("Freeze", "tricks", 4, true, [](APose& p, double t, double u, A a) {
      stood(p, a);
      // caught in the middle of a step: nothing moves but one ear and the heart
      p.up += 4;
      p.x -= 0.05;
      p.leg("FL", {.up = 0.32, .ahead = 0.26, .flat = 0, .curl = 58, .flex = 20});
      p.neck({.up = 10}).head({.up = -4});
      p.breathe(u * 16, 0.25);
      ear(p, 'L', {.back = -12});
      ear(p, 'R', {.back = -10, .turn = 30 * hold(t, 1.9, 1.96, 2.9, 2.98)});
      p.look(0, 3 * hold(t, 2, 2.05, 2.6, 2.7));
      restTail(p, a, 0);
    })},
    {"Hurry", clip("Rush and check", "tricks", "walk", true, [](APose& p, double t, double, A a) {
      carried(p, a, 0.6);
      // in fits and starts: four steps of the scurry's length in a time that runs now fast, now slow, the root going evenly on under it
      const Gait& g = a.gaits["trot"];
      const double N = 4, warp = (0.27 / (4 * PI)) * sin(4 * PI * t), slip = N * g.stride * warp, fast = cos(4 * PI * t), v = N * (t + warp);
      trip(p, a, v, g);
      p.z += slip;
      p.shift("*", {.ahead = slip});
      p.y += 0.04 * cos(4 * PI * (v - 0.46)) - 0.09 - 0.04 * fast + (1 - lean(a)) * (a.body["heels"] > 0.4 ? -0.05 : 0.13);
      p.up += -1 - 4 * fast;
      p.spine({.left = 5 * cos(2 * PI * v)});
      p.neck({.up = 2 - 9 * fast}).head({.up = 4 + 5 * fast, .left = 10 * wave(t) * max(0.0, -fast)});
      ears(p, {.back = 14 + 18 * fast});
      runTail(p, a, v, 8 + 8 * fast, 6);
    }, {.strides = 8})},
    {"Gnaw", clip("Gnaw at something", "tricks", 2.4, true, [](APose& p, double t, double u, A a) {
      stood(p, a);
      // the head on one side, both hands against the wood, the chisels going, and a chip spat out now and then
      haunches(p, a, 0.8, 44);
      const double spit = hold(t, 1.75, 1.85, 1.95, 2.15), k = 1 - spit;
      p.z += 0.12 + 0.03 * wave(t * 5) * k;
      p.neck({.up = -4, .left = 10}).head({.up = -8 + 5 * wave(t * 5) * k, .left = -8 - 26 * spit, .tilt = 34 * k - 6 * spit});
      hands(p, 1, {.out = 0.32, .up = 0.12, .ahead = 0.86, .curl = -30});
      p.jaw((11 + 10 * wave(t * 5)) * k + 14 * spit);
      p.spine({.arch = 3 * wave(t * 5 + 0.1) * k});
      ears(p, {.back = 16 + 4 * wave(t * 5)});
      restTail(p, a, u);
      p.blink(0.35 * k);
    }, {.marks = {{"bite", 0.15}}})},
    {"Climb", clip("Climb up", "tricks", 1, true, [](APose& p, double, double u, A a) { climbing(p, u, a, 1); })},
    {"ClimbDown", clip("Climb down head first", "tricks", 0.9, true, [](APose& p, double, double u, A a) { climbing(p, u, a, -1); })},
    {"Burrow", clip("Dig", "tricks", 2.2, true, [](APose& p, double t, double u, A a) {
      stood(p, a);
      // the hands go like a mill; now and then both hind feet throw the earth out behind
      const double kick = hold(t, 1.6, 1.75, 1.8, 2.02), go = 1 - hold(t, 1.45, 1.6, 1.98, 2.15), w = u * 12;
      // (nose in the hole, rump in the air; it comes up a little to kick)
      p.up -= 17 - 5 * kick;
      p.y += -0.04 + 0.03 * wave(w * 2) * go + 0.1 * kick;
      p.z += 0.02 - 0.05 * kick;
      p.spine({.arch = 20 - 26 * kick});
      p.neck({.up = -16 + 8 * kick}).head({.up = 8 + 3 * wave(w * 2) * go, .left = 9 * wave(u)});
      for (const auto& [id, d] : {std::pair("FL", 0.0), std::pair("FR", 0.5)}) {
        const double s = wave(w + d), c = wave(w + d + 0.25);
        p.leg(id, {.out = -0.08, .up = go * (0.14 + 0.26 * max(0.0, c)), .ahead = lerp(0.1, 0.3 + 0.4 * s, go), .flat = 1 - 0.8 * go, .curl = go * (24 - 26 * s)});
      }
      p.leg("H", {.out = 0.1, .up = 0.16 * kick + 0.24 * sin(PI * 0.8 * kick), .ahead = 0.16 - 0.95 * kick, .flat = 1 - kick, .curl = 30 * kick, .lay = 1 - kick});
      clear(p, a);
      ears(p, {.back = 26 + 4 * wave(w * 2)});
      if (tailKind(a) != Tail::plume) restTail(p, a, 0);
      p.tail({.up = 22 * kick - (tailKind(a) == Tail::plume ? 14 : 0)});
      p.blink(0.35);
    })},
  };
  return all;
}
OwnClips rodentClips(const OwnClips& own) {
  OwnClips all;
  for (const Clips* plan : {&QUADRUPED(), &RODENT_CLIPS()}) for (const auto& [name, c] : *plan) all[name] = c;
  all.take(own);
  for (auto& [name, c] : all) if (c && name != "Stand") c = alive(*c);
  return all;
}
const Named<Gait>& RODENT_GAITS() {
  static const Named<Gait> all{
    {"walk", {.time = 2.1, .stride = 2.2, .down = 0.6, .lift = {0.2, 0.18}}},
    {"trot", {.time = 1.65, .stride = 3.2, .down = 0.42, .lift = {0.24, 0.22}}},
    {"canter", {.time = 1.95, .stride = 6.2, .down = 0.3}},
    {"gallop", {.time = 1.96, .stride = 9}},
    {"stalk", {.time = 3.2, .stride = 1.5, .down = 0.72, .lift = {0.15, 0.13}}},
  };
  return all;
}

// ---- for what they wear ---------------------------------------------------------------------------------------------------------------------------
Tailor::Tailor(Kit& k) : k(k), sh(k.j("LeftUpperArm")), el(k.j("LeftForearm")), n1(k.j("Neck1")), fat(0.012 * k.b("fur")) {
  const double hq = k.b("haunch"), w = k.b("bulk");
  hp = Vec3(k.j("LeftThigh"));
  kn = Vec3(k.j("LeftShin"));
  dir = Vec3(k.j("Head")).sub(Vec3(k.j("Chest"))).normalize();
  top = Vec3(sh.x * 0.8, sh.y + 0.045, sh.z - 0.045);
  c = Vec3(hp.x + 0.003, lerp(hp.y, kn.y, 0.5) - 0.014 * hq, lerp(hp.z, kn.z, 0.5) + 0.002);
  r = Vec3(0.06 * w * (0.7 + 0.3 * hq) + 0.6 * fat, 0.09 * hq + 0.5 * fat, 0.112 * hq);
}
double Tailor::arm(const Vec3& p) const {
  const auto from = [&](const Vec3& a, const Vec3& b) {
    Vec3 q = Vec3(abs(p.x), p.y, p.z).sub(a);
    const Vec3 d = b - a;
    return q.addScaledVector(d, -clamp(q.dot(d) / d.lengthSq(), 0, 1)).length();
  };
  return min(from(top, sh) - 0.038, from(sh, el) - 0.028) - 0.5 * fat;
}
double Tailor::haunch(const Vec3& p) const { return (Vec3(abs(p.x), p.y, p.z).sub(c).divide(r).length() - 1) * 0.1; }
Edges Tailor::front(double off, double from, double to) const {
  const Vec3 o(0, sh.y + 0.02, sh.z - 0.02);
  return hoppers::along(k, filled(6, [&](int i) {
    const double a = (72 + 106 * lerp(from, to, i / 5.0)) * D;
    return orElse(k.flesh.hit(o, {0, cos(a), sin(a)}, 1, true), o);
  }), off, 24, true);
}
Vec3 Tailor::side(double z, double deg) const {
  const Vec3 B(k.j("Body")), L(k.j("Loin")), C(k.j("Chest"));
  const double y = z > B.z ? lerp(B.y, C.y, clamp((z - B.z) / (C.z - B.z), 0, 1)) : lerp(B.y, L.y, clamp((B.z - z) / (B.z - L.z), 0, 1));
  const Vec3 o(0, y - 0.045, z);
  return orElse(k.flesh.hit(o, {sin(deg * D), cos(deg * D), 0}, 1, true), o);
}
Mat4 crownAt(const Kit& k, double z, double y, double tip, double roll) {
  const Notes& N = notes(k.traits);
  return Mat4().makeTranslation(Vec3(N.h(0, y, z))).multiply(Mat4().makeRotationX(tip * D)).multiply(Mat4().makeRotationZ(roll * D)).scale(Vec3(N.hs, N.hs, N.hs));
}
void mop(Kit& k) {
  const double y = notes(k.traits).h(0, 0.06, 0)[1];
  tuck(k, [y](const Vec3& p, std::string_view part) { return part == "head" ? p.y - y : -1; });
}
void dot(Kit& k, std::string_view channel, const Vec3& p, const Vec3& n, const Two& r, const Skin& skin, double lift) {
  const bool upright = abs(n.y) < 0.9;
  const Vec3 y = (upright ? Y : Z).clone().addScaledVector(n, -(upright ? n.y : n.z)).normalize(), x = Vec3().crossVectors(y, n);
  sheet(k.sink(channel), 1, 12, [&](double u, double v, Vec3& out) { out = p.clone().addScaledVector(n, lift).addScaledVector(x, cos(u * 2 * PI) * v * r.a).addScaledVector(y, sin(u * 2 * PI) * v * r.b); }, [&] { return skin; }, n, true);
}
void slab(Kit& k, std::string_view channel, const List<V2>& line, double high, const Mat4& m, const Skin& skin, const SlabOptions& o) {
  const int n = int(line.size());
  V2 c{0, 0};
  for (const V2& p : line) c = {c[0] + p[0] / n, c[1] + p[1] / n};
  double widest = -INF;
  for (const V2& p : line) widest = max(widest, hypot(p[0] - c[0], p[1] - c[1]));
  const Vec3 up = Vec3(0, 1, 0).transformDirection(m);
  const double e = orElse(o.round, high * 0.18), inset = 1 - e / widest;
  const auto at = [&](int i, double f, double y) {
    const V2& p = line[((i % n) + n) % n];
    const double foot = y < high / 2 && o.foot ? o.foot(p[0], p[1]) * f : 0;
    return Vec3(Vec3(lerp(c[0], p[0], f), y + foot, lerp(c[1], p[1], f)).applyMatrix4(m));
  };
  for (int s : {1, -1}) sheet(k.sink(channel), 2, n, [&](double u, double v, Vec3& out) { out = at(int(round(u * n)), v * inset, s > 0 ? high : 0); }, [&] { return skin; }, up * double(s), true);
  const V2 ys[4] = {{inset, 0}, {1, e}, {1, high - e}, {inset, high}};
  Floats P(4 * n * 3), H(P.size());
  const Vec3 mid = Vec3(c[0], high / 2, c[1]).applyMatrix4(m);
  for (int r = 0; r < 4; r++) for (int i = 0; i < n; i++) {
    const Vec3 q = at(i, ys[r][0], ys[r][1]);
    q.toArray(P, (r * n + i) * 3);
    (q - mid).toArray(H, (r * n + i) * 3);
  }
  addGrid(k.sink(o.rim.empty() ? channel : std::string_view(o.rim)), 4, n, P, [&](int, int) -> const Skin& { return skin; }, {.closed = true, .hint = &H});
}

}  // namespace fx::animals::rodents
