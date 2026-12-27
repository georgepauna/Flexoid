#include <charconv>
#include <cmath>
#include <iterator>

#include "../dinosaurs.h"
#include "../keep.h"
#include "../oldreptiles.h"

namespace fx::animals {

using namespace oldreptiles;
using dinosaurs::Toe, dinosaurs::toes, dinosaurs::claws;
using quadruped_clips::carried, quadruped_clips::lie, quadruped_clips::wag;

namespace {

/**
 * A flying reptile. It stands on four legs, on its hands, with the long finger that carries its wing folded up along
 * the arm: so it is of the plan of the four-legged, and every walk and rest of theirs is its own.
 *
 * **The wing** is drawn spread and kept folded. Its bones lie in one plane, which stands beside the body as it is
 * modelled and is turned out level in the air; `phi` and `open` say which way each of them goes in that plane, folded
 * and spread (degrees: 0 down the leg, which is out along the wing, 90 back). From the arm and the finger hang ribs
 * (`RibE`, `RibW`, `RibM`, `Rib1`…), bones that only the skin of the wing knows: each holds the trailing edge where it
 * is. A place of the skin is worked out on the wing as it is in the air, with the bones that hold it there, and then
 * carried back to where those bones have it when it stands. `wings` opens them in a clip.
 */

// ---- its shape ---------------------------------------------------------------------------------------------------------------------------------------
struct Bill { double ridge = 1.5, keel = 1.9, wide = 1; List<Lip> rows; };
const Rec<Bill>& BILLS() {
  static const Rec<Bill> all{
      {"spear", {.ridge = 1.35, .wide = 1, .rows = {L(0.045, -0.02, 0.036, 0.044, 0.03), L(0.1, -0.023, 0.028, 0.037, 0.028), L(0.2, -0.028, 0.0185, 0.026, 0.022), L(0.32, -0.03, 0.0115, 0.016, 0.015), L(0.43, -0.027, 0.004, 0.005, 0.0055)}}},
      {"fangs", {.ridge = 1.7, .wide = 1, .rows = {L(0.04, -0.018, 0.035, 0.038, 0.027), L(0.1, -0.021, 0.026, 0.03, 0.022), L(0.18, -0.024, 0.018, 0.021, 0.0165), L(0.25, -0.023, 0.0105, 0.0125, 0.0115), L(0.292, -0.019, 0.003, 0.004, 0.005)}}},
      {"comb", {.ridge = 1.7, .wide = 0.92, .rows = {L(0.04, -0.018, 0.031, 0.036, 0.024), L(0.12, -0.026, 0.0195, 0.025, 0.018), L(0.22, -0.022, 0.0125, 0.016, 0.014), L(0.33, 0.002, 0.0095, 0.0105, 0.0105), L(0.42, 0.042, 0.0045, 0.005, 0.0055)}}},
      {"blunt", {.ridge = 2.2, .wide = 1.32, .rows = {L(0.012, -0.022, 0.062, 0.036, 0.03), L(0.06, -0.023, 0.059, 0.033, 0.027), L(0.1, -0.021, 0.046, 0.026, 0.021), L(0.13, -0.017, 0.026, 0.0155, 0.013), L(0.145, -0.014, 0.006, 0.005, 0.005)}}},
      {"stork", {.ridge = 1.3, .wide = 1.12, .rows = {L(0.045, -0.022, 0.043, 0.058, 0.042), L(0.13, -0.028, 0.035, 0.053, 0.04), L(0.26, -0.035, 0.0235, 0.039, 0.031), L(0.41, -0.039, 0.0135, 0.021, 0.019), L(0.54, -0.036, 0.004, 0.005, 0.006)}}},
      {"hook", {.ridge = 1.3, .wide = 1, .rows = {L(0.04, -0.018, 0.037, 0.058, 0.034), L(0.1, -0.026, 0.0295, 0.055, 0.037), L(0.17, -0.036, 0.0195, 0.038, 0.031), L(0.23, -0.046, 0.0105, 0.021, 0.0175), L(0.272, -0.053, 0.003, 0.005, 0.005)}}},
      // a keel over its tip and one under it, to part the water with
      {"keel", {.ridge = 1.5, .keel = 1.6, .wide = 1, .rows = {L(0.045, -0.018, 0.036, 0.042, 0.03), L(0.13, -0.023, 0.026, 0.033, 0.025), L(0.23, -0.027, 0.02, 0.025, 0.022), L(0.34, -0.028, 0.0165, 0.02, 0.0185), L(0.405, -0.027, 0.011, 0.014, 0.0135), L(0.43, -0.026, 0.004, 0.006, 0.006)}}},
  };
  return all;
}
using Bones = Rec<double>;
struct Crest { List<V3> foot, edge; };
struct Geo {
  double tau = 0, hs = 1;
  At H;
  List<Lip> rows;
  Str bill;
  double w = 1;
  /** A place along the trunk (`a`) and up from its middle (`u`). */
  Fn<YZ(double a, double u)> tr;
  /** Which way every bone of the wing goes in its plane, folded and spread; how much a rib grows on the way; how long it is, spread. */
  Bones phi, open;
  double grow = 1;
  Bones ribs;
  /** The legs as they stand, for `trail`: which way thigh, shin and foot go. */
  V3 legs{};
  List<Toe> toes, fingers;
  double span = 0;
  /** Over 0 where the neck's angle round it (`Spot.round`) goes up its back, under 0 where it goes up its front, as on all that stands steep. */
  double nape = 1;
  V2 bare{};
  Opt<Crest> crest;
  double vane = 0;
};
Geo& geoOf(const Skel& s) { return *s.kept.find<Geo>(); }
/** A way in the plane of the wing. */
Vec3 way(double phi) { return V(0, -cos(phi * D), -sin(phi * D)); }
double phiOf(const YZ& a, const YZ& b) { return atan2(-(b[1] - a[1]), -(b[0] - a[0])) / D; }
constexpr const char* FINGER[] = {"Wing1", "Wing2", "Wing3", "Wing4"};
bool starts(std::string_view name, std::string_view with) { return name.substr(0, with.size()) == with; }
/** The left wing spread, the legs trailing: where its bones then have a place of it. */
struct Spread {
  const Skel& s;
  /** By a bone's place in the skeleton: from places as they are modelled to where they are spread. */
  List<Mat4> m;
  Vec3 at(const Str& bone, const Vec3& from) const { const int i = s.index["Left" + bone]; return s.at[i].clone().add(from).applyMatrix4(m[i]); }
};
Spread spreadOf(const Skel& s);

Skel skeleton(const Traits& t) {
  const Rec<double>& b = t.body;
  const double A = b["arms"], w = b["bulk"], hs = b["head"] * (1 + 0.12 * t.toon), d = 0.225 * b["trunk"], G = lerp(1, w, 0.8);
  const double sy = 0.03 + 0.47 * A, sine = clamp((sy - (0.03 + 0.375 * b["legs"])) / d, -0.1, 0.8), cosine = sqrt(1 - sine * sine), tau = asin(sine) / D, hy = sy - d * sine, my = (sy + hy) / 2, h2 = d / 2, T = b["trunk"];
  const auto tr = [=](double a, double u) { return YZ{my + a * sine + u * cosine, a * cosine - u * sine}; };
  const auto mid = [](const YZ& p) { return V3{0, p[0], p[1]}; };
  const auto out = [](double x, const YZ& p) { return V3{x, p[0], p[1]}; };
  Skel s;
  s.bone("Body", nullptr, mid(tr(0, 0.02))).bone("Loin", "Body", mid(tr(-0.055 * T, 0.02))).bone("Hips", "Loin", mid(tr(-0.1 * T, 0.018))).bone("Chest", "Body", mid(tr(0.062 * T, 0.02)));
  // the neck: out of the chest, up, and over towards the head
  constexpr int n = 5;
  const double long_ = 0.068 * b["neck"], up = b["rise"];
  List<YZ> neck{tr(h2 + 0.03, 0.032)};
  for (int i = 0; i < n; i++) {
    const double f = double(i) / (n - 1), a = lerp(lerp(24, 60, up), lerp(34, 78, up), sin(PI * min(1, f * 0.8 + 0.1))) - 22 * smoothstep(0.55, 1, f);
    const YZ at = neck[i];
    neck.push_back({at[0] + sin(a * D) * long_, at[1] + cos(a * D) * long_});
  }
  const YZ head = neck.back();
  neck.pop_back();
  const List<Str> names = filled(n, [](int i) { return "Neck" + std::to_string(i + 1); });
  for (int i = 0; i < n; i++) s.bone(names[i], i ? names[i - 1] : "Chest", mid(neck[i]));
  constexpr double nod = 7;
  const At H = [=](double x, double y, double z) { const double S = sin(nod * D), C = cos(nod * D); return V3{x * hs, head[0] + (y * C - z * S) * hs, head[1] + (y * S + z * C) * hs}; };
  const Bill& B = BILLS()[t.options["bill"]];
  const double z0 = B.rows[0].z, depth = b["depth"];
  const List<Lip> rows = mapped(B.rows, [&](const Lip& r) { return Lip{z0 + (r.z - z0) * b["beak"], r.y * lerp(1, depth, 0.6), r.w * lerp(1, depth, 0.25), r.up * depth, r.dn * depth}; });
  const V3 eye = H(0.0365 * B.wide, 0.024, 0.026);
  s.bone("Head", names[n - 1], mid(head)).bone("Jaw", "Head", H(0, -0.026, -0.002)).pair("Eye", "Head", eye).pair("Lid", "Head", eye);
  const double zm = lerp(z0, rows.back().z, 0.5);
  s.bone("Catch", "Jaw", H(0, lipAt(rows, zm).y - 0.004, zm));
  // the tail: a stump, or a long rod with a vane at its end
  const bool vane = t.options["tail"] == "vane";
  const int tn = vane ? 7 : 2;
  const double tl = (vane ? 0.62 : 0.085) * b["tail"];
  List<Str> tail;
  for (int i = 0; i < tn; i++) {
    const double f = double(i) / tn;
    const YZ q = tr(-h2 - 0.035 - tl * f * (vane ? 0.985 : 1), 0.012 - (vane ? 0.05 * sin(PI * 0.5 * f) * tl : 0.2 * f * tl));
    const Str name = "Tail" + std::to_string(i + 1);
    s.bone(name, i ? tail[i - 1] : "Hips", mid(q));
    tail.push_back(name);
  }

  // the arm: down from the shoulder to the hand it walks on
  const double l = (sy - 0.03) / 0.475;
  Bones ph{{"UpperArm", 47}, {"Forearm", -27}, {"Hand", -7}}, len{{"UpperArm", 0.147 * l}, {"Forearm", 0.186 * l}, {"Hand", 0.211 * l}};
  const auto go = [&](const YZ& p, const char* m) { const Vec3 q = way(ph[m]).multiplyScalar(len[m]); return YZ{p[0] + q.y, p[1] + q.z}; };
  const YZ sh = tr(h2, 0), el = go(sh, "UpperArm"), wr = go(el, "Forearm");
  YZ kn = go(wr, "Hand");
  const double sx = 0.058 + 0.022 * G, ex = sx + 0.05, wx = sx + 0.052, kx = sx + 0.05;
  kn[0] = 0.03;
  s.pair("Fin", "Chest", out(sx, sh)).pair("UpperArm", "Fin", out(sx, sh)).pair("Elbow", "UpperArm", out(ex, el)).pair("Forearm", "Elbow", out(ex, el)).pair("Wrist", "Forearm", out(wx, wr)).pair("Hand", "Wrist", out(wx, wr)).pair("Paw", "Hand", out(kx, kn));
  // the finger folded up behind the arm, past the elbow, and back over the hips from there
  const double F = 0.84 * b["wing"], fx = kx + 0.016;
  const YZ root{kn[0] + 0.022, kn[1] - 0.026};
  List<YZ> at{root};
  const double p1 = phiOf(root, {el[0], el[1] - 0.052});
  static constexpr double share[] = {0.36, 0.29, 0.21, 0.14}, bent[] = {0, 13, 11, 10};
  double p = p1;
  for (int i = 0; i < 4; i++) {
    if (i) p = at[i][0] > el[0] - 0.03 ? p - (at[i][0] > el[0] + 0.02 ? bent[i] : 9) : p1;
    ph[FINGER[i]] = p;
    len[FINGER[i]] = share[i] * F;
    at.push_back(go(at[i], FINGER[i]));
  }
  for (int i = 0; i < 4; i++) s.pair(FINGER[i], i ? FINGER[i - 1] : "Hand", out(fx, at[i]));
  // the ribs: how long, and which way they go, folded and in the air
  const double c = 1.2 * b["chord"] * lerp(1, l, 0.4), wing = lerp(1, b["wing"], 0.5);
  const Bones ribs{{"RibE", 0.275 * c}, {"RibW", 0.335 * c}, {"RibM", 0.36 * c}, {"Rib1", 0.31 * c * wing}, {"Rib2", 0.22 * c * wing}, {"Rib3", 0.12 * c * wing}};
  constexpr double grow = 1 / 0.5;
  // (folded, a rib lies between the finger and the arm: past the finger the skin would be inside out)
  ph["RibE"] = 92;
  ph["RibW"] = min(ph["Wing1"] - 14, 148);
  ph["RibM"] = ph["Wing1"] + 4;
  ph["Rib1"] = max(ph["Wing1"], ph["Wing2"]) + 3;
  ph["Rib2"] = max(ph["Wing2"], ph["Wing3"]) + 3;
  ph["Rib3"] = max(ph["Wing3"], ph["Wing4"]) + 3;
  const Bones open{{"UpperArm", 20}, {"Forearm", -20}, {"Hand", -7}, {"Wing1", 6}, {"Wing2", 15}, {"Wing3", 25}, {"Wing4", 36}, {"RibE", 92}, {"RibW", 97}, {"RibM", 100}, {"Rib1", 106}, {"Rib2", 113}, {"Rib3", 122}};
  s.pair("RibE", "UpperArm", out(ex, el)).pair("RibW", "Forearm", out(wx, wr)).pair("RibM", "Hand", out(fx, root)).pair("Rib1", "Wing1", out(fx, at[1])).pair("Rib2", "Wing2", out(fx, at[2])).pair("Rib3", "Wing3", out(fx, at[3]));

  // the hind legs, flat on their long feet
  const YZ hip = tr(-h2, 0);
  const double hx = 0.034 + 0.02 * G, ank = 0.05 + 0.012 * hs, hl = hip[0] - ank, kz = hip[1] + 0.51 * hl * tan(25 * D);
  const YZ knee{ank + 0.49 * hl, kz}, hock{ank, kz - 0.49 * hl * tan(33 * D)}, ball{0.022, hock[1] + 0.084};
  s.pair("Thigh", "Hips", out(hx, hip)).pair("Shin", "Thigh", out(hx + 0.022, knee)).pair("Foot", "Shin", out(hx + 0.02, hock)).pair("Toe", "Foot", out(hx + 0.026, ball));
  for (int g : {1, -1}) {
    const Str side = g > 0 ? "Left" : "Right", e = g > 0 ? "L" : "R";
    s.legs.push_back({.id = "F" + e, .side = g, .kind = "fore", .bones = {side + "UpperArm", side + "Forearm", side + "Hand"}, .toe = side + "Paw", .blade = side + "Fin", .fold = {1, 0.3}, .axis = {-1, 0, 0}});
    s.legs.push_back({.id = "H" + e, .side = g, .kind = "hind", .bones = {side + "Thigh", side + "Shin", side + "Foot"}, .toe = side + "Toe", .fold = {1, 0.7}, .axis = {1, 0, 0}});
  }
  s.roles = {.front = {"Chest"}, .back = {"Loin", "Hips"}, .neck = names, .head = "Head", .jaw = "Jaw", .tail = tail, .eye = "Eye", .lid = "Lid"};
  const double f = lerp(0.8, 1, G) * lerp(1, A, 0.3), cr = b["crest"], beak = b["beak"];
  const auto toe = [&](const char* name, double a, double long2, double r) { return Toe{name, a, long2 * f, r * f}; };
  const Str C = t.options["crest"];
  Opt<Crest> crest;
  if (C == "long") crest = Crest{.foot = {{0, 0.02, 0.13}, {0, 0.036, 0.05}, {0, 0.02, -0.03}}, .edge = {{0, 0.03, 0.15}, {0, 0.075 + 0.02 * cr, 0.04}, {0, 0.09 + 0.1 * cr, -0.05 - 0.13 * cr}, {0, 0.06 + 0.17 * cr, -0.05 - 0.36 * cr}, {0, 0.05 + 0.12 * cr, -0.05 - 0.27 * cr}, {0, 0.03 + 0.03 * cr, -0.05 - 0.08 * cr}, {0, 0.0, -0.045}}};
  if (C == "sail") crest = Crest{.foot = {{0, 0.01, 0.19}, {0, 0.03, 0.08}, {0, 0.034, 0.02}, {0, 0.0, -0.045}}, .edge = {{0, 0.02, 0.2}, {0, 0.04 + 0.13 * cr, 0.175}, {0, 0.05 + 0.33 * cr, 0.135}, {0, 0.05 + 0.41 * cr, 0.07}, {0, 0.04 + 0.37 * cr, -0.05 - 0.05 * cr}, {0, 0.03 + 0.23 * cr, -0.05 - 0.14 * cr}, {0, 0.02 + 0.1 * cr, -0.05 - 0.15 * cr}, {0, 0.0 + 0.03 * cr, -0.05 - 0.16 * cr}, {0, -0.012, -0.045}}};
  if (C == "knob") crest = Crest{.foot = {{0, 0.025, 0.03 + 0.09 * beak}, {0, 0.036, 0.05}, {0, 0.02, -0.03}}, .edge = {{0, 0.03, 0.03 + 0.1 * beak}, {0, 0.045 + 0.04 * cr, 0.03 + 0.055 * beak}, {0, 0.045 + 0.062 * cr, 0.02}, {0, 0.03 + 0.045 * cr, -0.05}, {0, 0.01, -0.05}}};
  Geo& g = s.kept.set(Geo{
      .tau = tau, .hs = hs, .H = H, .rows = rows, .bill = t.options["bill"], .w = G, .tr = tr, .phi = ph, .open = open, .grow = grow, .ribs = ribs, .legs = {phiOf(hip, knee), phiOf(knee, hock), phiOf(hock, ball)},
      .toes = {toe("A", -13, 0.052, 0.0088), toe("B", 1, 0.057, 0.0092), toe("C", 14, 0.054, 0.009), toe("D", 27, 0.046, 0.0084)},
      .fingers = {toe("A", 22, 0.05, 0.0105), toe("B", 62, 0.053, 0.0105), toe("C", 108, 0.047, 0.01)},
      .bare = {el[0] + 0.02, knee[0] + 0.008}, .crest = crest, .vane = vane ? 0.15 * b["vane"] : 0,
  });
  g.span = spreadOf(s).at("Wing4", way(ph["Wing4"]).multiplyScalar(len["Wing4"])).x;
  return s;
}

// ---- the wing, opened and shut -------------------------------------------------------------------------------------------------------------------------
struct Wing {
  /** How far the arm is stretched out, 0 as it stands to 1, and the finger (as the arm, if nothing is said). */
  double open = 1;
  Opt<double> finger;
  /** The whole wing up (over 0) or down about the body's length, degrees; ahead (over 0) or back; its front edge up. */
  double lift = 0, sweep = 0, pitch = 0;
  /** Bent up (over 0) or down against what is before it: at the elbow, the wrist, the root of the finger and along it. */
  V4 bend{};
  /** The trailing edge up (over 0) or down. */
  double billow = 0;
  /** Folded or stretched further in its own plane than `open` has it, degrees: upper arm, forearm, hand (over 0 back). */
  V3 more{};
  /** The three small fingers curled. */
  double paw = -26;
  /** So much of all this over what the leg does otherwise. */
  double k = 1;
};
Quat qa(const Vec3& axis, double deg) { return Quat().setFromAxisAngle(axis, deg * D); }
/** The turns of the left wing's bones for a pose of it. */
Named<Quat> turnsOf(const Geo& g, const Wing& o) {
  const double a = o.open, f = o.finger.value_or(a), ribs = min(a, f);
  Bones by;
  for (const auto& e : g.open) {
    const Str& n = e.first;
    const bool rib = starts(n, "Rib");
    by[n] = (e.second - g.phi[n]) * (starts(n, "Wing") || (rib && n[3] >= '1' && n[3] <= '3') ? f : rib ? ribs : a) + (n == "UpperArm" ? o.more[0] : n == "Forearm" ? o.more[1] : n == "Hand" ? o.more[2] : 0);
  }
  // (what is bent goes along with what is before it: turned about the line ahead of the wing, and that about the line out along it)
  const Vec3 wing = V(0, sin(g.tau * D), cos(g.tau * D)), up = V(0, cos(g.tau * D), -sin(g.tau * D));
  Named<Quat> out{{"Fin", qa(wing, o.lift).multiply(qa(up, o.sweep)).multiply(qa(X, -g.tau * a - o.pitch)).multiply(qa(Z, 90 * a)).multiply(qa(X, by["UpperArm"]))}};
  // on what each bone of the wing hangs, as far as turning in its plane goes; how much it is bent; and the bone that is turned for it
  struct Hung { const char *name, *on; double bend; const char* turned; };
  for (const Hung& e : {Hung{"Forearm", "UpperArm", o.bend[0], "Elbow"}, Hung{"Hand", "Forearm", o.bend[1], "Wrist"}, Hung{"Wing1", "Hand", o.bend[2], "Wing1"}, Hung{"Wing2", "Wing1", o.bend[3], "Wing2"}, Hung{"Wing3", "Wing2", o.bend[3] * 1.1, "Wing3"}, Hung{"Wing4", "Wing3", o.bend[3] * 1.2, "Wing4"},
                        Hung{"RibE", "UpperArm", 0, "RibE"}, Hung{"RibW", "Forearm", 0, "RibW"}, Hung{"RibM", "Hand", 0, "RibM"}, Hung{"Rib1", "Wing1", 0, "Rib1"}, Hung{"Rib2", "Wing2", 0, "Rib2"}, Hung{"Rib3", "Wing3", 0, "Rib3"}}) {
    const std::string_view name = e.name;
    Quat q = qa(X, by[name] - by[e.on]);
    if (e.bend) q.premultiply(qa(way(-90 - by[e.on]), e.bend));
    if (starts(name, "Rib") && o.billow) q.premultiply(qa(way(-by[e.on]), o.billow * (name == "RibE" ? 0.6 : 1)));
    out.emplace_back(e.turned, q);
  }
  return out;
}
/** Both wings, or one `side` ('L', 'R'): said once a frame. The arms are taken off the ground and spread. */
void wings(APose& p, const Wing& o, char side = 0) {
  const Geo& g = geoOf(p.skel);
  if (o.k <= 0) return;
  // (the solver knows nothing of the bones between the arm's own: it would lift an arm out of the ground that is nowhere near it)
  p.through = true;
  const Named<Quat> q = turnsOf(g, o);
  const double ribs = min(o.open, o.finger.value_or(o.open)), s = lerp(1, g.grow, smoothstep(0, 1, ribs) * o.k);
  for (char e : {'L', 'R'}) {
    if (side && side != e) continue;
    const Str S = e == 'L' ? "Left" : "Right";
    for (const auto& v : q) give(p, S + v.first, e == 'L' ? v.second : mirrored(v.second), o.k);
    if (s > 1.001) for (const auto& n : g.ribs) p.scales.set(S + n.first, {s, s, s});
    p.leg(e == 'L' ? "FL" : "FR", {.splay = 0, .free = o.k, .joints = {0, 0, 0, o.paw}});
  }
}
List<double> trailing(const Geo& g, double drop, double draw = 0) {
  const double thigh = 90 - g.tau - 12 - drop - 60 * draw - g.legs[0], shin = 90 - g.tau + 8 - drop * 0.7 + 40 * draw - g.legs[1], foot = 90 - g.tau - drop * 0.5 - g.legs[2];
  return {-thigh, -(shin - thigh), -(foot - shin), 26};
}
/** The legs stretched out behind, as in the air; `drop` degrees down from there. */
void trail(APose& p, double k, double drop = 0, double splay = 20) {
  p.leg("H", {.splay = splay * k, .free = k, .joints = trailing(geoOf(p.skel), drop)});
}
Spread spreadOf(const Skel& s) {
  const Geo& g = geoOf(s);
  Named<Quat> q = turnsOf(g, {.open = 1});
  const List<double> j = trailing(g, 0);
  q.emplace_back("Thigh", qa(Z, 20).multiply(qa(X, -j[0])));
  q.emplace_back("Shin", qa(X, -j[1]));
  q.emplace_back("Foot", qa(X, -j[2]));
  Spread out{s, {}};
  for (size_t i = 0; i < s.names.size(); i++) {
    const bool left = starts(s.names[i], "Left");
    const Str n = left ? s.names[i].substr(4) : "";
    const Quat* own = left ? q.find(n) : nullptr;
    const double z = left && g.ribs.has(n) ? g.grow : 1;
    const int up = s.parent[i];
    Vec3 at = s.at[i];
    if (up >= 0) at.sub(s.at[up]);
    Mat4 m = Mat4().compose(at, own ? *own : Quat(), V(z, z, z));
    if (up >= 0) m.premultiply(out.m[up]);
    out.m.push_back(m);
  }
  for (size_t i = 0; i < s.names.size(); i++) out.m[i].multiply(Mat4().makeTranslation(-s.at[i].x, -s.at[i].y, -s.at[i].z));
  return out;
}

Skin other(const Skel& s, const Skin& a) {
  Skin o{};
  for (size_t i = 0; i < s.names.size(); i++) if (a[i]) o[s.index[starts(s.names[i], "Left") ? "Right" + s.names[i].substr(4) : s.names[i]]] = a[i];
  return o;
}
/** `x.toFixed(digits)`: what is just half way goes away from nought (`printf` takes the even one). */
Str fixed(double x, int digits) {
  double size = abs(x);
  if (mod(std::ldexp(size, digits + 1), 2) == 1) size = std::nextafter(size, INF);
  char s[64];
  return (x < 0 ? "-" : "") + Str(s, std::to_chars(s, s + sizeof s, size, std::chars_format::fixed, digits).ptr);
}
/** The skin of both wings, by panels from rib to rib. */
void web(Kit& k) {
  const Skel& s = k.skel;
  const Geo& g = geoOf(s);
  const Spread spread = spreadOf(s);
  const auto at = [&](const Str& n, const Vec3& from) { return spread.at(n, from); };
  const auto J = [&](const Str& n) { return at(n, V(0, 0, 0)); };
  const auto rib = [&](const Str& n) { return Vec3(at(n, way(g.phi[n]).multiplyScalar(g.ribs[n] / g.grow)).sub(J(n))); };
  const Vec3 up = V(0, cos(g.tau * D), -sin(g.tau * D)), ahead = V(0, sin(g.tau * D), cos(g.tau * D)), tip = at("Wing4", way(g.phi["Wing4"]).multiplyScalar(0.14 * 0.84 * k.b("wing"))), fin = J("Fin");
  const int nv = k.n(13);
  /** A place of the wing in the air, with what moves it, back to where it is kept. */
  struct Back { Vec3 p, n; Skin skin; Mat4 m; };
  const auto back = [&](const Vec3& P, const Vec3& n, const Named<double>& w) {
    // (four bones at the most have a say, as in the mesh)
    Named<double> top;
    for (const auto& e : w) if (e.second > 0.004) top.push_back(e);
    std::stable_sort(top.begin(), top.end(), [](const auto& a, const auto& b) { return a.second > b.second; });
    if (top.size() > 4) top.resize(4);
    double sum = 0;
    for (const auto& e : top) sum += e.second;
    Mat4 M = Mat4().multiplyScalar(0);
    for (auto& e : top) {
      const auto& m = spread.m[s.index[e.first]].elements;
      for (int i = 0; i < 16; i++) M.elements[i] += (m[i] * e.second) / sum;
      e.second = e.second / sum;
    }
    const Mat4 I = M.clone().invert();
    return Back{P.clone().applyMatrix4(I), n.clone().transformDirection(I), s.skin(top), M};
  };
  struct At2 { Vec3 p; Named<double> w; double v = 0; Opt<Vec3> to; };
  // (`rest`: the place is given as it is kept, where the lines that hold it lie close together, and is where that comes to in the air)
  const auto put = [&](int rows, int cols, const auto& place, bool rest = false) {
    List<At2> all;
    for (int i = 0; i <= rows; i++) for (int j = 0; j <= cols; j++) {
      At2 q = place(i, j);
      if (rest) {
        q.p.applyMatrix4(back(q.p, up, q.w).m);
        if (q.to) q.p.lerp(*q.to, lerp(0.5, 1, smoothstep(0.5, 1, double(j) / cols)));
      }
      all.push_back(std::move(q));
    }
    const int many = int(all.size()), C = cols + 1;
    const auto out = [&](const auto& where) {
      return filled(many, [&](int c) {
        const int i = c / C, j = c % C;
        const Vec3 a = where(i * C + min(cols, j + 1)).clone().sub(where(i * C + max(0, j - 1))), b = where(min(rows, i + 1) * C + j).clone().sub(where(max(0, i - 1) * C + j));
        return Vec3(a.clone().cross(b));
      });
    };
    List<Vec3> N = out([&](int i) -> const Vec3& { return all[i].p; });
    const Doubles way2 = mapped(N, [&](const Vec3& n) { return (n.lengthSq() < 1e-14 ? up : n).dot(up) < 0 ? -1.0 : 1.0; });
    for (int i = 0; i < many; i++) { if (N[i].lengthSq() < 1e-14) N[i] = up; N[i].normalize().multiplyScalar(way2[i]); }
    const List<Back> kept = filled(many, [&](int i) { return back(all[i].p, N[i], all[i].w); });
    List<Vec3> still = out([&](int i) -> const Vec3& { return kept[i].p; });
    k.sides([&](int e) {
      for (int face : {1, -1}) {
        Sink& sink = k.sink("web");
        const int from = sink.count();
        Floats P(many * 3), H(P.size());
        List<Skin> S;
        List<Vec3> R;
        sink.relief = 0.25;
        sink.ownShade = true;
        for (int i = 0; i < many; i++) {
          const At2& q = all[i];
          const Back r = back(q.p.clone().addScaledVector(N[i], face * 0.0016), N[i], q.w);
          Vec3 n = kept[i].n;
          // (the way out of it, between the one that is right in the air and the one that is right folded: the bones shear what they share)
          if (rest && still[i].lengthSq() > 1e-14) n.addScaledVector(still[i].normalize(), way2[i] * 0.7).normalize();
          n.multiplyScalar(face);
          V(q.p.x * e, q.p.y, q.p.z).toArray(P, i * 3);
          V(N[i].x * e * face, N[i].y * face, N[i].z * face).toArray(H, i * 3);
          R.push_back(V(r.p.x * e, r.p.y, r.p.z));
          R.push_back(V(n.x * e, n.y, n.z));
          S.push_back(e > 0 ? r.skin : other(s, r.skin));
        }
        addGrid(sink, rows + 1, C, P, [&](int i, int j) -> const Skin& { return S[i * C + j]; }, {.hint = &H});
        // (made as it is in the air, which is the way it is seen, and only then put where it is kept)
        for (int i = 0; i < many; i++) R[i * 2].toArray(sink.pos, (from + i) * 3), R[i * 2 + 1].toArray(sink.nor, (from + i) * 3);
        for (int i = 0; i < many; i++) {
          const At2& q = all[i];
          k.tags.push_back({.sink = "web", .from = from + i, .to = from + i + 1, .on = "web~" + fixed(q.p.x, 4) + "~" + fixed(q.p.clone().sub(fin).dot(ahead), 4) + "~" + fixed(q.v, 3) + "~" + std::to_string(face)});
        }
      }
    });
  };
  const double cut = k.b("scallop");
  const auto camber = [](double v, double c) { return 0.055 * c * sin(PI * pow(v, 0.7)); };
  const auto soft = [](double v) { return smoothstep(0, 0.55, v); };
  const auto half = [](double f) { return 0.5 * (1 - smoothstep(0, 0.35, f)); };
  struct Panel { const char *bone, *a, *b; };
  static constexpr Panel panels[] = {{"UpperArm", "RibE", "RibW"}, {"Forearm", "RibE", "RibW"}, {"Hand", "RibW", "RibM"}, {"Wing1", "RibM", "Rib1"}, {"Wing2", "Rib1", "Rib2"}, {"Wing3", "Rib2", "Rib3"}, {"Wing4", "Rib3", nullptr}};
  for (int i0 = 1; i0 < 7; i0++) {
    // (where two panels meet they are moved by the same bones, half and half, or they come apart as the finger bends)
    const Str bone = panels[i0].bone, a = panels[i0].a, b = panels[i0].b ? panels[i0].b : bone, was = Str("Left") + panels[i0 - 1].bone, next = "Left" + (i0 < 6 ? panels[i0 + 1].bone : bone);
    const bool last = !panels[i0].b;
    const Vec3 A = J(bone), ra = rib(a), B = last ? tip : J(b), rb = last ? V(0, 0, 0) : rib(b);
    const int nc = max(5, k.n(fx::round(A.distanceTo(B) / 0.026)));
    put(nv, nc, [&](int i, int j) {
      const double f = double(j) / nc, v = double(i) / nv, e = v * (1 - (last ? 0 : 0.09 * cut * pow(4 * f * (1 - f), 0.8)) * v), h = soft(v);
      const Vec3 r = ra.clone().lerp(rb, f);
      Named<double> w{{"Left" + bone, (1 - h) * (1 - half(f) - half(1 - f))}, {was, (1 - h) * half(f)}};
      w[next] += (1 - h) * half(1 - f);
      w["Left" + a] += h * (1 - f);
      w["Left" + b] += h * f;
      return At2{.p = A.clone().lerp(B, f).addScaledVector(r, e).addScaledVector(up, camber(v, r.length())), .w = std::move(w), .v = v};
    });
  }
  // the inner panel: from the upper arm back to the thigh, along the side of the body
  const auto j0 = [&](const char* n) { return v3(s.j(Str("Left") + n)); };
  const Vec3 S0 = j0("UpperArm"), E0 = j0("Forearm"), W0 = j0("Hand"), T0 = j0("Thigh"), K0 = j0("Shin"), R0 = way(g.phi["RibE"]).multiplyScalar(g.ribs["RibE"] / g.grow);
  List<Vec3> along{S0};
  for (double a : {0.3, -0.1, -0.7}) {
    const YZ q = g.tr(a * 0.1125 * k.b("trunk"), 0.0);
    Vec3 p = k.flesh.hit({0, q[0], q[1]}, {1, 0, 0}, 0.5, true).value_or(V(0.06, q[0], q[1]));
    along.push_back(p.multiply(V(0.93, 1, 1)));
  }
  along.push_back(T0.clone().lerp(K0, 0.3).add(V(0.008, 0, 0)));
  along.push_back(T0.clone().lerp(K0, 0.72).add(V(0.008, 0, 0)));
  const Curve line = curve(along);
  const Vec3 knee = T0.clone().lerp(K0, 0.72).applyMatrix4(spread.m[s.index["LeftThigh"]]), e1 = J("Forearm"), re = rib("RibE");
  const int nc = k.n(10);
  put(nv, nc, [&](int i, int j) {
    const double f = double(j) / nc, v = double(i) / nv, e = v * (1 - 0.1 * cut * pow(4 * f * (1 - f), 0.8) * v), h = soft(v), t = smoothstep(0.62, 0.95, v);
    const Skin sk = k.trunkAt(line(v));
    Named<double> w;
    for (size_t n = 0; n < s.names.size(); n++) if (sk[n] > 0.01) w[s.names[n]] = sk[n] * (1 - f) * (1 - t);
    w["LeftThigh"] = (1 - f) * t;
    w["LeftUpperArm"] = f * (1 - h) * (1 - half(1 - f));
    w["LeftForearm"] = f * (1 - h) * half(1 - f);
    w["LeftRibE"] = f * h;
    Vec3 L1 = line(e), to = L1;
    if (!(v < 0.62)) to.lerp(knee, smoothstep(0.62, 1, v));
    to.lerp(e1.clone().addScaledVector(re, e), f).addScaledVector(up, camber(v, lerp(0.18, re.length(), f)) * sin(PI * f * 0.5));
    return At2{.p = L1.lerp(E0.clone().addScaledVector(R0, e), f), .w = std::move(w), .v = v, .to = to};
  }, true);
  // before the arm: from the root of the neck to the wrist
  const YZ q0 = g.tr(0.1125 * k.b("trunk") + 0.045, 0.012);
  Vec3 n0 = k.flesh.hit({0, q0[0], q0[1]}, {1, 0, 0}, 0.5).value_or(V(0.05, q0[0], q0[1]));
  n0.multiply(V(0.9, 1, 1));
  const double l1 = S0.distanceTo(E0), l2 = E0.distanceTo(W0), split = l1 / (l1 + l2);
  const auto arm = [&](double f) { return f < split ? Vec3(S0.clone().lerp(E0, f / split)) : Vec3(E0.clone().lerp(W0, (f - split) / (1 - split))); };
  const Curve front = curve({n0, S0.clone().lerp(W0, 0.3).lerp(E0, 0.12).add(V(0.012, 0, 0.012)), S0.clone().lerp(W0, 0.7).lerp(E0, 0.12).add(V(0.008, 0, 0.004)), W0.clone().add(V(0, 0, 0.006))});
  const int na = k.n(18);
  put(5, na, [&](int i, int j) {
    const double f = double(j) / na, v = i / 5.0, t = smoothstep(split - 0.16, split + 0.16, f), c = v * (1 - smoothstep(0.0, 0.3, f));
    return At2{.p = arm(f).lerp(front(f), v), .w = {{"LeftUpperArm", (1 - c) * (1 - t)}, {"LeftForearm", (1 - c) * t}, {"Chest", c}}, .v = -v};
  }, true);
  // the finger itself, bone after bone with a knuckle between
  k.sides([&](int e, const Str& side) {
    static constexpr double thick[] = {1, 0.76, 0.56, 0.4, 0.14};
    const double fr = 0.0145 * lerp(0.8, 1, k.b("wing")) * lerp(1, g.w, 0.4);
    List<Vec3> ends = filled(4, [&](int i) { return j0(FINGER[i]); });
    ends.push_back(ends[3].clone().addScaledVector(way(g.phi["Wing4"]), 0.14 * 0.84 * k.b("wing")));
    for (int i = 0; i < 4; i++) {
      const Skin sk = k.on(side + FINGER[i]);
      const double r0 = fr * thick[i], r1 = fr * thick[i + 1];
      const List<Vec3> way3 = filled(11, [&](int j) { return Vec3(ends[i].clone().lerp(ends[i + 1], j / 10.0).multiply(V(e, 1, 1))); });
      k.coat("finger", [&](Sink& sink) {
        sweep(sink, way3, [&](double f) { return lerp(r0, r1, f) * (1 + 0.42 * exp(-pow(f / 0.09, 2)) + (i < 3 ? 0.3 * exp(-pow((1 - f) / 0.07, 2)) : 0) - 0.12 * sin(PI * f)); }, sk, {.cols = k.n(9), .caps = true});
      });
    }
  });
}

// ---- its flesh ---------------------------------------------------------------------------------------------------------------------------------------------
void flesh(Kit& k) {
  Flesh& f = k.flesh;
  Geo& g = geoOf(k.skel);
  const At& H = g.H;
  const double hs = g.hs, G = g.w, T = k.b("trunk"), B = BILLS()[g.bill].wide, zb = clamp((k.b("beak") - 0.45) / 0.55, 0, 1), depth = k.b("depth");
  const bool blunt = g.bill == "blunt";
  const auto at = [&](double a, double u) { const YZ q = g.tr(a * T, u); return V3{0, q[0], q[1]}; };
  f.cell = 0.0102;
  f.tube({.part = "trunk", .bones = {"Hips", "Loin", "Body", "Chest"}, .keys = {
    {at(-0.158, 0.004), {0.03 * G, 0.032 * G, 0.032 * G}},
    {at(-0.112, 0.004), {0.056 * G, 0.052 * G, 0.054 * G}},
    {at(-0.045, 0.002), {0.07 * G, 0.062 * G, 0.072 * G}},
    {at(0.03, 0), {0.085 * G, 0.072 * G, 0.092 * G}},
    {at(0.098, 0.002), {0.082 * G, 0.066 * G, 0.09 * G}},
    {at(0.142, 0.014), {0.056 * G, 0.052 * G, 0.06 * G}},
  }, .k = 0.04});
  const List<Str>& neck = k.skel.roles.neck;
  const List<V3> nk = mapped(neck, [&](const Str& n) { return k.j(n); });
  const auto nr = [&](double v) { return lerp(0.05 * G, 0.03 * lerp(1, hs, 0.8) * B, pow(v, 0.7)) * k.b("nape"); };
  f.tube({.part = "neck", .bones = listOf<Str>("Chest", neck, "Head"), .keys = listOf<TubeKey>(
    TubeKey{at(0.12, 0.018), {0.054 * G, 0.054 * G, 0.058 * G}},
    mapped(nk, [&](const V3& p, int i) { const double r = nr((i + 0.3) / double(nk.size())); return TubeKey{p, {r * 0.88, r, r * 1.08}}; }),
    TubeKey{H(0, -0.004, -0.012), {0.031 * hs * B, 0.033 * hs, 0.034 * hs}}), .k = 0.03});
  {
    int i = 0;
    while (f.forms[i]->part != "neck") i++;
    const V3 &a = nk[2], &b = nk[3];
    const double l = hypot(b[1] - a[1], b[2] - a[2]);
    g.nape = f.place(i, 0, a[1] + (0.02 * (b[2] - a[2])) / l, a[2] - (0.02 * (b[1] - a[1])) / l).round < 0 ? -1 : 1;
    // for the paint, which has only the traits to go by
    keep(k.traits, g);
  }
  // the head: a case for the eyes, drawn out into the bill
  f.tube({.part = "head", .bones = {"Head"}, .keys = {
    {H(0, -0.002, -0.044), {0.024 * hs * B, 0.026 * hs, 0.024 * hs}},
    {H(0, 0.006, -0.012), {0.0385 * hs * B, 0.04 * hs, 0.034 * hs}},
    {H(0, 0.006, 0.028), {0.04 * hs * B, 0.038 * hs, blunt ? 0.026 * hs : 0.03 * hs}},
    {H(0, 0.0, 0.03 + 0.045 * zb), {0.03 * hs * B, 0.031 * hs * depth, 0.018 * hs}},
    {H(0, -0.004, 0.03 + 0.09 * zb), {0.017 * hs * B, lerp(0.013, 0.02, zb) * hs * depth, 0.01 * hs}},
  }, .k = 0.014 * hs});
  const double er = 0.0185 * hs * k.b("eyes");
  const V3 e = k.j("LeftEye");
  const Lip& lp = g.rows[0];
  f.tube({.part = "jaw", .bones = {"Jaw"}, .keys = {
    {H(0, lp.y - 0.012, -0.012), {0.027 * hs * B, 0.012 * hs, 0.018 * hs}},
    {H(0, lp.y - 0.014, 0.03), {lp.w * 0.84 * hs, 0.008 * hs, lp.dn * (blunt ? 0.5 : 0.72) * hs}},
    {H(0, lp.y - 0.014, 0.03 + 0.055 * zb), {lp.w * 0.55 * hs, 0.006 * hs, lp.dn * (blunt ? 0.25 : 0.5) * hs}},
  }, .k = 0.01 * hs});
  f.both([&] {
    // the brow over the eye, the cheek under it, the hollow it sits in
    f.tube({.part = "brow", .bones = {"Head"}, .keys = {{{e[0] * 0.8, e[1] + er * 0.82, e[2] - er * 1.25}, 0.0075 * hs}, {{e[0] * 0.98, e[1] + er * 1.1, e[2] + er * 0.1}, 0.0095 * hs}, {{e[0] * 0.78, e[1] + er * 0.72, e[2] + er * 1.5}, 0.007 * hs}}, .k = 0.008 * hs});
    f.ball({.part = "cheek", .bone = "Head", .at = H(0.028 * B, -0.014, 0.004), .r = {0.017 * hs, 0.022 * hs, 0.03 * hs}, .k = 0.012 * hs});
    f.dig({.cut = "socket", .at = {e[0] + er * 0.25, e[1], e[2]}, .r = er * 1.02, .k = 0.005 * hs});
  });

  // the arms: a thick upper arm, all the muscle of the flight at its root
  const auto J = [&](const char* n) { return k.j(Str("Left") + n); };
  const auto mix = [](const V3& a, const V3& b, double v, double x = 0, double y = 0, double z = 0) { return V3{lerp(a[0], b[0], v) + x, lerp(a[1], b[1], v) + y, lerp(a[2], b[2], v) + z}; };
  const double q = G * lerp(1, k.b("arms"), 0.35), s2 = lerp(0.82, 1, G) * lerp(1, k.b("arms"), 0.35);
  f.both([&] {
    const V3 sh = J("UpperArm"), el = J("Forearm"), wr = J("Hand"), kn = J("Paw");
    f.limb("fore", 0.034, [&] {
      f.tube({.part = "arm", .bones = {"Chest", "LeftUpperArm", "LeftForearm", "LeftHand"}, .keys = {
        {{sh[0] * 0.72, sh[1] + 0.008, sh[2] + 0.004}, {0.036 * q, 0.044 * q}},
        {mix(sh, el, 0.3, 0, 0, 0.006), {0.034 * q, 0.043 * q}},
        {mix(sh, el, 0.72), {0.026 * q, 0.031 * q}},
        {el, {0.0235 * s2, 0.026 * s2}},
        {mix(el, wr, 0.26, 0, 0, -0.002), {0.0235 * s2, 0.0275 * s2}},
        {mix(el, wr, 0.68), {0.017 * s2, 0.0195 * s2}},
        {wr, {0.0215 * s2, 0.021 * s2}},
        {mix(wr, kn, 0.3), {0.0158 * s2, 0.0165 * s2}},
        {mix(wr, kn, 0.72, 0, 0, -0.002), {0.0158 * s2, 0.0168 * s2}},
        {{kn[0] + 0.003, kn[1] + 0.009, kn[2] - 0.008}, {0.0205 * s2, 0.019 * s2, 0.021 * s2}},
      }, .k = 0.014});
      // the point of the elbow, and the small bone at the wrist that holds the front of the wing
      f.ball({.part = "arm", .bone = "LeftForearm", .at = {el[0], el[1] + 0.004, el[2] - 0.013 * s2}, .r = 0.0165 * s2, .k = 0.012});
      f.ball({.part = "arm", .bone = "LeftHand", .at = {wr[0], wr[1] - 0.004, wr[2] + 0.013 * s2}, .r = {0.012 * s2, 0.016 * s2, 0.012 * s2}, .k = 0.01});
      toes(k, f, {kn[0], 0.017, kn[2]}, "LeftPaw", g.fingers);
    });
    const V3 hp = J("Thigh"), ke = J("Shin"), ho = J("Foot"), ba = J("Toe");
    const double h = G * lerp(1, k.b("legs"), 0.3), i2 = lerp(0.82, 1, G) * lerp(1, k.b("legs"), 0.3);
    f.limb("hind", 0.03, [&] {
      f.tube({.part = "leg", .bones = {"Hips", "LeftThigh", "LeftShin", "LeftFoot", "LeftToe"}, .keys = {
        {{hp[0] * 0.8, hp[1] + 0.006, hp[2]}, {0.032 * h, 0.044 * h}},
        {mix(hp, ke, 0.4, 0, 0, -0.006), {0.031 * h, 0.041 * h}},
        {mix(hp, ke, 0.8, 0, 0, -0.004), {0.0235 * h, 0.028 * h}},
        {ke, {0.021 * i2, 0.0235 * i2}},
        {mix(ke, ho, 0.3, 0, 0, -0.006), {0.0195 * i2, 0.0255 * i2}},
        {mix(ke, ho, 0.72), {0.0135 * i2, 0.0155 * i2}},
        {ho, {0.0155 * i2, 0.018 * i2}},
        {mix(ho, ba, 0.5, 0, -0.002, 0), {0.0165 * i2, 0.0145 * i2}},
        {{ba[0], ba[1] - 0.002, ba[2]}, {0.022 * i2, 0.014 * i2}},
      }, .k = 0.013, .side = {1, 0, 0}});
      f.ball({.part = "leg", .bone = "LeftFoot", .at = {ho[0], ho[1] - 0.012, ho[2] - 0.012 * i2}, .r = {0.013 * i2, 0.014 * i2, 0.014 * i2}, .k = 0.012});
      toes(k, f, {ba[0], 0.015, ba[2]}, "LeftToe", g.toes);
    });
  });
  // the tail
  const List<Str>& tail = k.skel.roles.tail;
  const int tn = int(tail.size());
  const V3 e1 = k.j(tail[tn - 1]), e0 = k.j(tail[tn - 2]), far{0, 2 * e1[1] - e0[1], 2 * e1[2] - e0[2]};
  f.tube({.part = "tail", .bones = listOf<Str>("Hips", tail), .keys = listOf<TubeKey>(
    TubeKey{at(-0.12, 0.006), {0.036 * G, 0.034 * G}},
    mapped(tail, [&](const Str& n, int i) { return TubeKey{k.j(n), tn > 3 ? lerp(0.024, 0.0095, pow(double(i) / tn, 0.55)) * G : lerp(0.024, 0.014, double(i) / tn) * G}; }),
    TubeKey{far, tn > 3 ? 0.0088 : 0.008 * G}), .k = 0.022});
}

// ---- what is not skin --------------------------------------------------------------------------------------------------------------------------------------------
void parts(Kit& k) {
  const Geo& g = geoOf(k.skel);
  const At& H = g.H;
  const List<Lip>& rows = g.rows;
  const V3 e = k.j("LeftEye");
  const Bill& B = BILLS()[g.bill];
  const double hs = g.hs, er = 0.0185 * hs * k.b("eyes"), zt = rows.back().z, z0 = rows[0].z, T = k.b("teeth");
  const Skin head = k.on("Head");
  k.eye({.at = e, .r = er, .dir = g.bill == "blunt" ? V3{0.8, 0.12, 0.6} : V3{1, 0.06, 0.42}, .iris = 0.86, .pupil = 0.5, .shape = "round", .lid = 12 + 10 * (k.b("grim") - 1), .slant = 10 * (k.b("grim") - 0.6), .rim = 0.24});
  bill(k, H, rows, {.ridge = B.ridge, .keel = B.keel, .from = max(0.004, z0 - 0.02)});
  // the nostril, long, before the eye
  if (g.bill != "blunt") k.sides([&](int s) { const double z = lerp(z0, zt, 0.17); const Lip q = lipAt(rows, z); k.bead("nostril", H(q.w * 0.79 * s, q.y + q.up * 0.5, z), {0.0032 * hs, 0.0048 * hs, 0.017 * hs * lerp(1, k.b("beak"), 0.5)}, head, {.rows = 5, .cols = 8, .turn = {6, -9.0 * s, 0}}); });
  else k.sides([&](int s) { k.bead("nostril", H(0.014 * s, -0.001, 0.128), {0.0045 * hs, 0.0035 * hs, 0.0045 * hs}, head, {.rows = 5, .cols = 8}); });
  if (g.bill == "fangs" || g.bill == "keel") {
    const bool fangs = g.bill == "fangs";
    const double long_ = fangs ? 0.042 : 0.026, a = z0 + (fangs ? 0.045 : 0.09);
    const int n = fangs ? 5 : 6;
    const auto size = [&](double f) { return long_ * T * lerp(0.5, 1, pow(f, 0.8)); };
    pegs(k, H, rows, "Head", a, zt - 0.014, n, size, {.out = 0.42, .lean = 0.7, .thick = 0.17});
    pegs(k, H, rows, "Jaw", a + 0.02, zt - 0.03, n - 1, size, {.out = 0.5, .lean = 0.75, .thick = 0.17});
    // a keel over the end of its bill and one under it
    if (!fangs) for (int s : {1, -1}) {
      const auto at = [&](double f, double u) { const double z = lerp(0.24, zt - 0.002, f); const Lip q = lipAt(rows, z); return v3(H(0, s > 0 ? q.y + q.up * 0.7 + u : q.y - q.dn * 0.7 - u, z)); };
      const double h = 0.062 * k.b("depth") * k.b("crest") * (s > 0 ? 1 : 0.86);
      blade(k, "crest", filled(9, [&](int i) { return at(i / 8.0, 0); }), filled(9, [&](int i) { return at(i / 8.0, h * pow(sin(PI * pow(i / 8.0, 1.25)), 0.75)); }), [&](double f, double v) { return 0.0088 * hs * (1 - 0.75 * v * v) * pow(sin(PI * clamp(f, 0.05, 0.95)), 0.4); }, k.on(s > 0 ? "Head" : "Jaw"), {.n = 26, .rows = 8});
    }
  }
  // bristles by the hundred on the lower half: two combs that stand up past the upper one, a light and a dark tooth in turn
  if (g.bill == "comb") k.sides([&](int s) {
    const int n = 2 * int(fx::round(38 * sqrt(k.detail)));
    constexpr int R = 5;
    const double a = z0 + 0.05;
    const Skin sk = k.on("Jaw");
    for (int face : {1, -1}) k.coat("comb", [&](Sink& sink) {
      Floats P((R + 1) * (n + 1) * 3), Q(P.size());
      for (int i = 0; i <= R; i++) for (int j = 0; j <= n; j++) {
        const double f = double(j) / n, v = double(i) / R, z = lerp(a, zt - 0.008, f);
        const Lip q = lipAt(rows, z);
        const double l = 0.05 * T * pow(sin(PI * lerp(0.1, 0.93, f)), 0.6) * (j % 2 ? 1 : 0.8);
        const int c = (i * (n + 1) + j) * 3;
        v3(H((q.w * 0.9 + l * 0.42 * sin(v * 1.9) + face * 0.0012) * s, q.y - 0.004 + l * v, z + l * 0.25 * v)).toArray(P, c);
        V(s * face, 0, 0).toArray(Q, c);
      }
      addGrid(sink, R + 1, n + 1, P, [&](int, int) -> const Skin& { return sk; }, {.hint = &Q});
    });
  });
  if (g.bill == "blunt") {
    pegs(k, H, rows, "Head", 0.05, 0.13, 6, [&](double) { return 0.0085 * T; }, {.out = 0.1, .lean = 0.1, .thick = 0.3});
    pegs(k, H, rows, "Jaw", 0.055, 0.125, 6, [&](double) { return 0.0075 * T; }, {.out = 0.1, .lean = 0.1, .thick = 0.3});
  }
  const double t1 = lerp(z0, zt, 0.25), t2 = lerp(z0, zt, 0.42);
  k.cord("tongue", {H(0, rows[0].y - 0.006, z0 - 0.01), H(0, lipAt(rows, t1).y - 0.004, t1), H(0, lipAt(rows, t2).y - 0.003, t2)}, [&](double f) { return Girth(0.0035 * hs, lipAt(rows, lerp(z0, zt, 0.42 * f)).w * 0.5 * hs * (1 - 0.6 * f * f)); }, SkinAt(k.on("Jaw")));
  if (g.crest) {
    const auto c = [&](const List<V3>& p) { return mapped(p, [&](const V3& q) { return v3(H(q[0], q[1], q[2])); }); };
    const bool sail = k.opt("crest") == "sail";
    blade(k, "crest", c(g.crest->foot), c(g.crest->edge), [&](double f, double v) { return hs * (sail ? 0.0095 : 0.013) * pow(max(0, 1 - pow(v, 2.5)), 0.7) * pow(sin(PI * clamp(0.02 + 0.96 * f, 0, 1)), 0.45) * (1 + (sail ? 0.8 * exp(-pow(f / 0.2, 2)) : 0)); }, head, {.n = 44, .rows = 14});
  }
  claws(k, "Paw", {k.j("LeftPaw")[0], 0.017, k.j("LeftPaw")[2]}, g.fingers, 0.021, "claw", 0.4);
  claws(k, "Toe", {k.j("LeftToe")[0], 0.015, k.j("LeftToe")[2]}, g.toes, 0.0155, "claw", 0.4);
  web(k);
  // the vane at the end of a long tail: it steers with it
  if (g.vane) {
    const List<Str>& t = k.skel.roles.tail;
    const size_t n = t.size();
    const Vec3 a = v3(k.j(t[n - 2])), b = v3(k.j(t[n - 1])), d = b.clone().sub(a).normalize(), up = V(0, d.z, -d.y).multiplyScalar(-1), c = a.clone().lerp(b, 0.75);
    const auto P = [&](double x, double y) { return Vec3(c.clone().addScaledVector(d, x * g.vane).addScaledVector(up, y * g.vane)); };
    const auto sk = k.chain({t[n - 2], t[n - 1]});
    for (int s : {1, -1}) blade(k, "vane", {P(-0.42, 0), P(0.3, 0), P(1.0, 0)}, {P(-0.42, 0.0), P(-0.02, 0.2 * s), P(0.32, 0.42 * s), P(0.68, 0.3 * s), P(1.02, 0)}, [](double f, double v) { return 0.0062 * (1 - v * v) * pow(sin(PI * clamp(f, 0.04, 0.96)), 0.4); }, [&](const Vec3& p, double, double) { return sk(p); }, {.n = 22, .rows = 8});
  }
  // its fuzz: longer down the back of the neck and at the breast
  const double F = k.b("fuzz");
  if (F > 0.05) {
    const List<V3> nape = mapped(k.skel.roles.neck, [&](const Str& n) { return k.j(n); });
    const auto down = [&](const Vec3& p, const Vec3&) {
      const auto far = [&](int j) { return hypot(nape[j][1] - p.y, nape[j][2] - p.z); };
      const int n = int(nape.size());
      int i = 0;
      for (int j = 1; j < n; j++) if (far(j) < far(i)) i = j;
      const V3 &a = nape[max(0, i - 1)], &b = nape[min(n - 1, i + 1)];
      return V(p.x * 1.5, a[1] - b[1], a[2] - b[2]);
    };
    k.shag([&](const ShagAt& q) { return q.part == "neck" && q.round * g.nape > 25 && q.s > 0.12 ? 0.9 : 0; }, {.len = 0.044 * F, .wide = 0.0078, .thick = 0.4, .droop = 0.05, .gap = 0.021, .rise = 0.4, .seed = 3, .way = down});
    k.shag([&](const ShagAt& q) { return (q.part == "neck" && q.round * g.nape < -20 && q.s < 0.55) || (q.part == "trunk" && q.s > 0.72 && q.round < 25) ? 0.85 : 0; }, {.len = 0.04 * F, .wide = 0.0092, .thick = 0.4, .droop = 0.15, .gap = 0.026, .rise = 0.3, .seed = 8, .way = [](const Vec3&, const Vec3&) { return V(0, -1, -0.35); }});
    if (F > 1.25) k.shag([&](const ShagAt& q) { return q.part == "head" && q.z < e[2] - er * 1.3 ? 0.9 : q.part == "cheek" ? 0.7 : 0; }, {.len = 0.03 * F, .wide = 0.0078, .thick = 0.4, .gap = 0.019, .rise = 0.5, .seed = 5, .way = [&](const Vec3& p, const Vec3&) { return V(p.x * 6, (p.y - e[1]) * 4, -0.4); }});
  }
  fish(k, "Catch", 0.17 * lerp(1, hs, 0.6), {.turn = {0, 90, 0}});
  // where things are worn
  const YZ c = g.tr(0.0, 0.0);
  const Vec3 up = V(0, cos(g.tau * D), -sin(g.tau * D));
  if (const auto sad = k.flesh.hit({0, c[0], c[1]}, up, 0.5, true)) k.anchor("saddle", {.bone = "Body", .at = *sad, .up = up, .ahead = {0, sin(g.tau * D), cos(g.tau * D)}, .r = 0.08 * g.w});
  const Lip lp = lipAt(rows, lerp(z0, zt, 0.32));
  k.anchor("nose", {.bone = "Head", .at = H(0, lipAt(rows, zt - 0.004).y, zt), .up = {0, 0.3, 1}, .ahead = {0, 0, 1}, .r = 0.02 * hs});
  k.anchor("mouth", {.bone = "Jaw", .at = H(0, lp.y, lp.z), .r = lp.w * hs});
}

// ---- its coat -------------------------------------------------------------------------------------------------------------------------------------------------------
double tri(double v) { return 1 - abs((v - floor(v)) * 2 - 1); }
/** What a place of the wing is tagged with: how far out it is and how far back, how far from the bone to the edge, and which face of it. */
V4 spot(std::string_view on) {
  V4 out{};
  const char *c = on.data() + 4, *end = on.data() + on.size();
  for (double& v : out) c = std::from_chars(c, end, v).ptr + 1;
  return out;
}
void paintWing(Spot& p, const Rec<RGB>& c, const Traits& t, const Geo& g) {
  const V4 at = spot(p.on);
  const double x = at[0], a = at[1], v = at[2], face = at[3], sd = t.seed, f = clamp(x / g.span, 0, 1), n = cloud(x, a, 0, 0.13, sd);
  const Str& pat = t.pattern;
  const RGB &web = c["web"], &mark = c["wingMark"], &ink = c["wingInk"];
  // lighter where the light comes through, darker by the arm; fibres that fan out to the edge
  p.set(c["wing"]).mix(web, 0.8 * smoothstep(0.32, 0.62, n) * smoothstep(0, 0.3, abs(v)));
  if (face < 0) p.mix(web, 0.45).tone(1.08);
  const double lane = a * 0.35 + x + 0.06 * noise(x, a, 0, 0.1, sd), l = tri(lane / 0.034);
  if (v > 0.08) p.mix(ink, 0.26 * smoothstep(0.72, 0.95, l) * smoothstep(0.08, 0.35, v));
  if (pat == "banded") p.mix(mark, 0.88 * edge(tri(v * 1.5 + 0.36 + 0.1 * noise(x, a, 1, 0.12, sd)), 0.62, 0.1) * smoothstep(0.2, 0.3, v));
  else if (pat == "spotted") { const Cell q = cells(x + 5, a + 5, 0.5, 0.085, sd, 0.6); p.mix(mark, 0.9 * (1 - edge(q.d, 0.26 + 0.12 * q.id, 0.08)) * smoothstep(0.12, 0.22, abs(v))); }
  else if (pat == "eyed") { const double cx = 0.6 * g.span, r = hypot((x - cx) / 0.15, (a + 0.05) / 0.115); if (face > 0) p.mix(mark, 1 - edge(r, 1, 0.1)).mix(web, 1 - edge(r, 0.7, 0.1)).mix(ink, 1 - edge(r, 0.42, 0.1)); }
  else if (pat == "tipped") p.mix(mark, edge(f + 0.1 * (noise(x, a, 2, 0.05, sd) - 0.5), 0.62, 0.05));
  p.mix(ink, 0.5 * (1 - smoothstep(0.0, 0.12, v)) * (v >= 0 ? 1 : 0)).mix(ink, 0.55 * smoothstep(0.93, 1, v));
}
void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Geo& g = *recall<Geo>(t);
  const Str& pat = t.pattern;
  const V3 h0 = g.H(0, 0, 0);
  const double hs = g.hs, sd = t.seed, dy = (p.y - h0[1]) / hs, dz = (p.z - h0[2]) / hs, S = sin(7 * D), C = cos(7 * D), hy = dy * C + dz * S, hz = dz * C - dy * S, zt = g.rows.back().z, z0 = g.rows[0].z;
  if (starts(p.on, "web~")) return paintWing(p, c, t, g);
  if (p.on == "finger") return void(p.set(c["finger"]).tone(0.95 + 0.1 * noise(p.x, p.y, p.z, 0.03, sd)));
  if (p.on == "bill" || p.on == "billLow") {
    const double f = (hz - z0) / (zt - z0), n = noise(p.x * 2, p.y * 2, p.z, 0.05, sd);
    p.set(c["beak"]).mix(c["beakTip"], smoothstep(0.42, 0.95, f + 0.12 * (n - 0.5)));
    p.mix(c["coat"], 0.85 * (1 - edge(f + 0.05 * (n - 0.5), p.on == "bill" ? 0.05 : 0.02, 0.06)));
    if (p.on == "billLow") p.mix(c["pouch"], 0.7 * (1 - smoothstep(0.1, 0.5, f)));
    if (p.on == "bill") p.mix(c["ink"], 0.3 * edge(tri(f * 5 + 0.2 + 0.5 * n), 0.86, 0.08) * (1 - f));
    return;
  }
  if (p.on == "comb") return void(p.set(c["bristle"]).mix(c["beakTip"], 0.75 * edge(tri(((hz - 0.25 * max(0, hy + 0.02)) / (zt - z0 - 0.058)) * 38), 0.6, 0.5)));
  if (p.on == "palate") return void(p.set(c["mouth"]).mix(c["beakTip"], 0.6 * smoothstep(0.6, 1, (hz - z0) / (zt - z0))));
  if (starts(p.on, "crest")) {
    const double n = noise(p.x, p.y, p.z, 0.05, sd), r = hypot(hy, hz - 0.05);
    p.set(c["crest"]);
    if (t.options["crest"] == "sail") { const double a = atan2(hy + 0.02, 0.2 - hz) / D; p.mix(c["crestMark"], edge(tri(a / 26 + 0.3 * (n - 0.5)), 0.56, 0.08) * edge(r, 0.09, 0.04)); }
    else p.mix(c["crestMark"], edge(tri(r / 0.11 + 0.25 * (n - 0.5) + 0.35), 0.6, 0.08) * edge(r, 0.1, 0.03));
    if (p.on == "crestRim") p.mix(c["ink"], 0.25);
    return;
  }
  if (starts(p.on, "vane")) {
    p.set(c["crest"]).mix(c["crestMark"], edge(tri(p.z / 0.045 + 0.2), 0.55, 0.1));
    if (p.on == "vaneRim") p.mix(c["crestMark"], 0.7);
    return;
  }
  const bool head = p.part == "head" || p.part == "brow" || p.part == "cheek" || p.part == "jaw" || p.on == "lid";
  const double n = cloud(p.x, p.y, p.z, 0.08, sd), rd = p.part == "neck" ? p.round * g.nape : p.round;
  const double back = head ? smoothstep(0.012, 0.035, hy + 0.012 * (n - 0.5)) : smoothstep(18, 62, rd + 40 * (n - 0.5)), belly = head ? (p.part == "jaw" ? 1 : smoothstep(-0.006, -0.024, hy)) : smoothstep(-8, -40, rd + 34 * (n - 0.5));
  p.set(c["coat"]);
  if (p.part == "arm" || p.part == "toe" || p.part == "leg") {
    // bare below the elbow and the knee, wrinkled like a glove
    const bool bare = p.part == "toe" || p.y < g.bare[p.part == "arm" ? 0 : 1] + 0.03 * (n - 0.5);
    p.mix(c["back"], 0.4 * smoothstep(0.1, 0.8, p.nz * -0.5 + 0.5));
    if (bare) {
      p.set(c["finger"]).mix(c["skinLight"], 0.35 * smoothstep(0.4, 0.7, n));
      const Cell q = cells(p.x, p.y, p.z, 0.0165, 5, 0.8);
      p.mix(c["ink"], 0.3 * (1 - edge(q.d2 - q.d, 0.1, 0.09)));
      p.on = "skin";
    }
    return;
  }
  p.mix(c["back"], back).mix(c["belly"], belly);
  if (pat == "banded") { const double u = p.part == "neck" ? p.along / 0.075 : p.part == "trunk" ? p.along / 0.085 + 0.4 : -1; if (u >= 0 && !head) p.mix(c["mark"], edge(tri(u + 0.5 * (n - 0.5)), 0.6, 0.1) * smoothstep(-30, 10, rd)); }
  if (pat == "spotted" && !head) { const Cell q = cells(p.x, p.y, p.z, 0.05, sd, 0.7); p.mix(c["mark"], (1 - edge(q.d, 0.24 + 0.12 * q.id, 0.08)) * smoothstep(-20, 10, rd)); }
  if (pat == "tipped" && !head) p.mix(c["mark"], p.part == "neck" ? edge(p.s, 0.45 + 0.1 * (n - 0.5), 0.05) : 0);
  if (head) {
    // a mask from the bill through the eye
    constexpr double ey = 0.024;
    const double d = abs(hy - ey + 0.15 * (hz - 0.026) * (hz > 0.026 ? 1 : -0.6)) - (0.019 + 0.05 * max(0, 0.02 - hz));
    p.mix(c["mask"], 1 - edge(d + 0.004 * (n - 0.5), 0, 0.006));
    if (p.on == "lid") return void(p.set(c["mask"]).tone(1.12 - 0.25 * edge(tri(p.y / (0.0085 * hs)), 0.62, 0.3)));
    if (p.part == "jaw") p.mix(c["pouch"], 0.7);
  }
}

// ---- how it goes about things --------------------------------------------------------------------------------------------------------------------------------------------
constexpr double HIGH = 0.5;
struct Flight { double up = 0, bank = 0, drop = 0, neck = 0, head = 0, left = 0, tilt = 0; };
/** In the air, `k` of the way from standing: the trunk level, the legs out behind, the neck drawn back a little and the head ahead. How high is the caller's; the clips keep it `HIGH` leg lengths over where it stands. */
void flight(APose& p, double k, const Flight& o = {}) {
  const Geo& g = geoOf(p.skel);
  if (k > 0.01) p.through = true;
  p.y += HIGH * k;
  p.up += (-g.tau + 3 + o.up) * k;
  p.roll += o.bank * k;
  trail(p, k, o.drop);
  p.neck({.up = (g.tau * 0.45 - 50 + o.neck) * k, .left = o.left * 0.6 * k}).level(0.92 * k);
  p.head({.up = o.head * k, .left = o.left * 0.4 * k, .tilt = o.tilt * k});
  p.tail({.up = (g.tau * 0.1 - 2) * k});
}
/** One beat of the wings, `u` 0 to 1: down slow and wide, up quicker with the hand drawn in, the tips always late. */
Wing beat(double u, double much = 1, double mid = 4) {
  constexpr double d = 0.56;
  const double v = u - floor(u);
  const bool dn = v < d;
  const double f = dn ? v / d : (v - d) / (1 - d), e = 0.5 - 0.5 * cos(PI * f), h = dn ? 1 - e : e, s = sin(PI * f);
  return {.open = dn ? 1 : 1 - 0.17 * s * much, .finger = dn ? 1 : 1 - 0.14 * s * much, .lift = mid + much * lerp(-31, 40, h), .sweep = much * (dn ? lerp(-3, 10, e) : lerp(10, -3, e)), .pitch = much * (dn ? -7 * s : 9 * s), .bend = dn ? V4{4 * s * much, 6 * s * much, 9 * s * much, 6 * s * much} : V4{-12 * s * much, -14 * s * much, -12 * s * much, -8 * s * much}, .billow = dn ? 12 * s * much : -9 * s * much};
}
/** A long tail kept off the ground, where the hips come down over it or the trunk stands up by `deg`. */
void holdUp(APose& p, double deg) {
  if (geoOf(p.skel).vane) p.tail({.up = deg});
}
/** Down on its belly with the wings folded away beside it, `k` of the way: the elbows up behind, the hands flat ahead, the fingers along its sides. */
void tuck(APose& p, double k) {
  const Geo& g = geoOf(p.skel);
  const auto at = [&](const char* n) -> const Vec3& { return p.skel.where(Str("Left") + n); };
  constexpr double a = 0.1;
  const double l1 = at("Forearm").distanceTo(at("UpperArm")), l2 = at("Hand").distanceTo(at("Forearm")), l3 = at("Paw").distanceTo(at("Hand")), up = g.tau - 9, high = 0.095 * lerp(1, g.w, 0.8), el = acos(clamp((0.24 * high) / l1, 0, 0.5)) / D;
  const auto now = [&](const char* n) { return g.phi[n] + (g.open[n] - g.phi[n]) * a; };
  lie(p, k);
  p.up -= up * k;
  holdUp(p, 13 * k);
  // (how far down the hand has to go from a shoulder that is as high as the breast is deep)
  const double drop = 0.76 * high - 0.03, fore = acos(clamp((drop * 0.75) / l2, 0.05, 0.9)) / D, hand = acos(clamp((drop * 0.25) / l3, 0.02, 0.9)) / D, over = 41;
  wings(p, {.open = a, .finger = 0.14, .lift = 3, .pitch = over + up - 0.1 * g.tau, .more = {over + el - now("UpperArm"), over - fore - now("Forearm"), over - hand - now("Hand")}, .paw = 2 - hand, .k = smoothstep(0.45, 1, k)});
}
/** The bill opened and shut on what it runs along. */
double nibble(double t) { return 5 + 5 * wave(t * 5); }
/** Up on its hind legs, `k` of the way, its arms free: the trunk stands over the feet. */
void rear(APose& p, double k, double up = 26) {
  holdUp(p, up * k);
  const Vec3 &h = p.skel.where("LeftThigh"), &f = p.skel.where("LeftToe"), &r = p.skel.at[0];
  double legs = 0;
  for (const LegDef& l : p.skel.legs) legs = legs + p.skel.where(l.bones[0]).y - p.skel.where(l.toe).y;
  const double L0 = legs / double(p.skel.legs.size()), a = up * D, dy = r.y - h.y, dz = r.z - h.z;
  // (the hips stay over the middle of the feet, and the root goes where the trunk then has it)
  p.up += up * k;
  p.z += (((f.z - 0.02 + (dz * cos(a) - dy * sin(a))) - r.z) / L0) * k;
  p.y += (((h.y - 0.02 + (dy * cos(a) + dz * sin(a))) - r.y) / L0) * k;
}
/** Asleep: the neck laid down in a bend, the bill along the ground beside a hand. */
void doze(APose& p, double k) {
  p.neck({.up = -62 * k, .left = 34 * k}).head({.up = 40 * k, .left = 14 * k, .tilt = 6 * k});
}
/** Lying dead on its breast in its open wings, `k` of the way; `w` of it in the wings. */
void sprawl(APose& p, double k, double w = 1) {
  const Geo& g = geoOf(p.skel);
  const double d = clamp(k, 0, 1);
  lie(p, d);
  p.sink = 0.03 * d;
  p.up -= (g.tau - 1) * k;
  holdUp(p, 4 * d);
  trail(p, smoothstep(0, 0.42, d), 4, 38);
  p.y += 0.11 * sin(PI * smoothstep(0, 0.8, d));
  for (int o : {0, 1}) wings(p, {.open = lerp(0.5, 0.62 + 0.16 * o, d), .finger = lerp(0.35, 0.42 + 0.3 * o, d), .lift = lerp(34, 90 * (0.38 - 0.16 * o) - 14, k), .sweep = lerp(0, -8 - 12 * o, d), .pitch = lerp(12, g.tau * (0.38 - 0.16 * o) + 3, d), .bend = {lerp(4, 6, d), lerp(4, 3, d), 2, 1}, .paw = -20, .k = w}, o ? 'R' : 'L');
  p.neck({.up = -58 * k, .left = -16 * k}).head({.up = 34 * k, .left = -8 * k, .tilt = 62 * smoothstep(0.5, 1, d)});
  p.jaw(11 * d);
}
constexpr double FLAP = 0.95;
OwnClips own() {
  return {
      // (a thing of skin and hollow bones, with its wings for forelegs: it falls as `Die` has it)
      {"KnockedDown", std::nullopt}, {"DieRunning", std::nullopt},
      {"Idle", clip("Stand", "stand", 6, true, [](APose& p, double t, double u, const ClipContext& a) {
         carried(p, a);
         p.breathe(u * 2);
         p.x += 0.02 * wave(u);
         p.roll -= 1.2 * wave(u);
         p.neck({.up = 2.5 * wave(u + 0.2), .left = 5 * wave(u + 0.05)}).head({.left = 10 * hold(t, 1.0, 1.2, 2.2, 2.5) - 12 * hold(t, 3.4, 3.6, 4.6, 5.0), .tilt = 6 * hold(t, 1.05, 1.3, 2.1, 2.5) - 5 * hold(t, 3.5, 3.7, 4.6, 5)});
         // it claps its bill, and settles a wing
         p.jaw(7 * hold(t, 2.6, 2.68, 2.7, 2.78) + 6 * hold(t, 2.84, 2.9, 2.92, 3.0));
         for (int s : {-1, 1}) spin(p, s < 0 ? "LeftWing1" : "RightWing1", Z, s * (1.5 * wave(u * 2) + 5 * hold(t, 4.9, 5.0, 5.05, 5.4)));
         wag(p, t, 4, 0.5);
         p.blink(blinks(t, 0.9, 3.4, 5.2));
       })},
      {"Call", clip("Shriek and clatter", "voice", 2.4, false, [](APose& p, double t, double, const ClipContext& a) {
         carried(p, a);
         // the head thrown back, a shriek, then the two halves of the bill clapped together on the way down
         const double k = hold(t, 0.1, 0.4, 1.05, 1.4), c = hold(t, 1.15, 1.3, 1.95, 2.2);
         p.neck({.up = 24 * k - 6 * c, .left = 6 * wave(t * 1.2) * k}).head({.up = 26 * k - 8 * c, .tilt = 8 * c * wave(t * 1.3)});
         p.up += 4 * k;
         p.jaw(30 * hold(t, 0.26, 0.42, 0.95, 1.12) + 2 * k * wave(t * 11) + 13 * c * max(0, wave(t * 6)));
         p.spine({.arch = -6 * k});
         p.tail({.up = 8 * k});
         p.blink(0.7 * k);
       }, {.into = "Idle", .marks = {{"call", 0.3}, {"clatter", 1.25}}})},
      {"Run", clip("Run in leaps", "move", "bound", true, [](APose& p, double, double u, const ClipContext& a) {
         carried(p, a, 1);
         p.neck({.up = -14}).head({.up = 6});
         stride(p, a.gaits["bound"], u);
         p.level(0.7);
         p.tail({.at = u, .turns = 0.4, .dip = 6});
         p.jaw(5);
       })},

      // ---- lying down: what the four-legged do, with the wings put away
      {"LieDown", clip("Lie down", "rest", 1.8, false, [](APose& p, double t, double, const ClipContext& a) {
         carried(p, a);
         const double f = hold(t, 0, 0.6, 0.7, 1.5);
         tuck(p, ramp(t, 0.2, 1.6));
         p.neck({.up = -12 * f}).level(0.5);
       }, {.into = "Lie"})},
      {"Lie", clip("Lie", "rest", 6, true, [](APose& p, double t, double u, const ClipContext& a) {
         carried(p, a);
         tuck(p, 1);
         p.breathe(u * 2, 1.2);
         p.neck({.up = 3 * wave(u + 0.3), .left = 12 * wave(u)}).head({.left = 10 * wave(u), .tilt = 5 * wave(u + 0.2)}).level(0.6);
         p.jaw(6 * hold(t, 3.2, 3.28, 3.3, 3.4) + 6 * hold(t, 3.45, 3.52, 3.54, 3.65));
         p.blink(blinks(t, 0.7, 2.9, 4.8));
       }, {.into = "Sleep"})},
      {"FallAsleep", clip("Fall asleep", "rest", 2.6, false, [](APose& p, double t, double, const ClipContext& a) {
         carried(p, a);
         tuck(p, 1);
         doze(p, keys(t, {{0, 0}, {0.7, 0.35}, {1.1, 0.2}, {2.2, 1}}));
         p.blink(keys(t, {{0, 0}, {0.6, 0.7}, {1, 0.3}, {1.8, 1}}));
       }, {.into = "Sleep"})},
      {"Sleep", clip("Sleep", "rest", 5, true, [](APose& p, double, double u, const ClipContext& a) {
         carried(p, a);
         tuck(p, 1);
         doze(p, 1);
         p.breathe(u, 2.2);
         p.blink(1);
       })},
      {"GetUp", clip("Get up", "rest", 1.5, false, [](APose& p, double t, double, const ClipContext& a) {
         carried(p, a);
         tuck(p, 1 - ramp(t, 0.1, 1.25));
         p.up += 6 * hold(t, 0.2, 0.6, 0.7, 1.3);
         p.level(0.5);
       }, {.into = "Idle"})},
      {"Die", clip("Fall and lie dead", "fight", 2.4, false, [](APose& p, double t, double, const ClipContext& a) {
         carried(p, a);
         // up on its hind legs once more, the wings half open, and down on its face in the middle of them
         const double r = hold(t, 0, 0.45, 0.65, 1.15), f = keys(t, {{0.7, 0}, {1.3, 1.02}, {1.45, 0.985}, {1.6, 1}});
         rear(p, r * (1 - f), 24);
         p.roll += 9 * r * wave(t * 1.1);
         sprawl(p, clamp(f, 0, 1.02), hold(t, 0.05, 0.4, 3, 4));
         p.neck({.up = 22 * r * (1 - f), .left = 12 * r}).head({.up = 20 * r});
         p.jaw(24 * hold(t, 0.1, 0.4, 0.8, 1.3));
         p.blink(ramp(t, 1.2, 1.7));
       }, {.into = "Dead", .marks = {{"fall", 1.3}}})},
      {"Dead", clip("Lie dead", "fight", 1, true, [](APose& p, double, double, const ClipContext& a) {
         carried(p, a);
         sprawl(p, 1);
         p.blink(1);
       })},
      {"Swim", clip("Swim", "water", 1.1, true, [](APose& p, double, double u, const ClipContext& a) {
         carried(p, a);
         // it sits on the water as a duck does, the wings folded over its back, and paddles with its hind feet
         const Geo& g = geoOf(p.skel);
         p.through = true;
         p.up += 10 - g.tau + 1.5 * wave(u * 2);
         p.y += 0.02 * wave(u * 2) - 0.1;
         p.roll += 3 * wave(u);
         wings(p, {.open = 0.1, .finger = 0.2, .lift = 10 + 3 * wave(u + 0.2), .pitch = 28 + g.tau, .more = {92, -6, -30}, .paw = 20});
         for (int o : {0, 1}) { const double s = u + 0.5 * o; p.leg(o ? "HR" : "HL", {.up = 0.3 + 0.12 * wave(s + 0.25), .ahead = -0.16 + 0.24 * wave(s), .flat = 0, .curl = 34 + 20 * wave(s), .flex = 40 + 26 * wave(s + 0.1)}); }
         p.neck({.up = 6 + 3 * wave(u * 2 + 0.2)}).level(0.85);
         p.draft = waterline(p.skel, a.L, 1.3);
       }, {.speed = 0.9})},

      // ---- in the air
      {"TakeOff", clip("Vault into the air", "air", 2.1, false, [](APose& p, double t, double, const ClipContext& a) {
         carried(p, a);
         // it does not run and it does not jump as a bird does: the hind legs throw it forward over its hands, and the arms, which are the strong ones, throw it up
         const double crouch = hold(t, 0.05, 0.42, 0.5, 0.66), over = hold(t, 0.46, 0.64, 0.68, 0.86), k = ramp(t, 0.72, 1.25), off = ramp(t, 0.76, 0.86), rise = ramp(t, 0.6, 1.0);
         p.y += -0.24 * crouch + 0.2 * over * (1 - k) + 0.34 * hold(t, 0.72, 1.05, 1.2, 2.1);
         p.z += -0.1 * crouch + 0.2 * rise * (1 - k);
         p.up += -5 * crouch - 6 * over + 22 * hold(t, 0.76, 1.0, 1.1, 1.8);
         p.leg("H", {.up = 0.36 * ramp(t, 0.6, 0.78), .ahead = -0.3 * ramp(t, 0.58, 0.78), .flat = 1 - ramp(t, 0.58, 0.66), .tip = 46 * hold(t, 0.48, 0.6, 0.62, 0.7)});
         p.neck({.up = 8 * crouch + 6 * over}).head({.up = 6 * over});
         flight(p, k, {.drop = 24 * (1 - ramp(t, 1.0, 1.6))});
         if (k < 0.02) p.through = t > 0.55;
         if (t > 0.74) {
           // out to the sides and up as the hands leave, then two beats: the last ends as Fly begins
           constexpr double T0 = 1.12, T = 2.1 - T0;
           const double w = ramp(t, 0.76, 1.12);
           Wing f = t < T0 ? Wing{.open = w, .finger = pow(w, 1.5), .lift = lerp(-44, 44, w), .pitch = 6 * (1 - w)} : beat((t - T0) / T, lerp(1.2, 1, ramp(t, 1.5, 2.1)));
           f.k = off;
           wings(p, f);
         }
         p.jaw(8 * hold(t, 0.6, 0.75, 0.85, 1.1));
         p.blink(blinks(t, 0.5, 1.7));
       }, {.into = "Fly", .marks = {{"hind", 0.62}, {"leave", 0.8}}})},
      {"Fly", clip("Fly", "air", FLAP, true, [](APose& p, double, double u, const ClipContext& a) {
         carried(p, a);
         p.y += 0.12 * sin(TAU * (u - 0.3));
         flight(p, 1, {.up = 2 * sin(TAU * (u - 0.1)), .neck = 3 * wave(u + 0.2)});
         wings(p, beat(u));
       }, {.speed = 9})},
      {"Soar", clip("Soar in a circle", "air", 7, true, [](APose& p, double t, double u, const ClipContext& a) {
         carried(p, a);
         const double l = keys(t, {{0, 0}, {1, 0}, {1.5, 22}, {2.8, 18}, {3.4, -26}, {4.8, -20}, {5.6, 0}, {7, 0}});
         flight(p, 1, {.up = 1 + 1.4 * wave(u * 2), .bank = -15 - 3 * wave(u), .neck = 3 * wave(u + 0.2), .left = 8 + l, .tilt = -10});
         wings(p, {.open = 0.96, .finger = 0.98, .lift = 5 + 2.4 * wave(u * 2), .sweep = 3, .bend = {1, 2, 5 + 2 * wave(u * 3), 5 + 2 * wave(u * 3 + 0.1)}, .billow = 5 + 2 * wave(u * 4)}, 'L');
         wings(p, {.open = 1, .lift = 7 + 2.4 * wave(u * 2 + 0.15), .sweep = 3, .bend = {1, 2, 6 + 2 * wave(u * 3 + 0.3), 6 + 2 * wave(u * 3 + 0.4)}, .billow = 6 + 2 * wave(u * 4 + 0.3)}, 'R');
         p.tail({.left = -8 + 3 * wave(u * 2)});
         p.blink(blinks(t, 1.5, 3.4, 5.6));
       }, {.speed = 7})},
      {"Glide", clip("Glide", "air", 5, true, [](APose& p, double t, double u, const ClipContext& a) {
         carried(p, a);
         const double s = wave(u);
         flight(p, 1, {.up = -4 + 1.2 * wave(u * 2), .bank = 4 * s, .left = 9 * hold(t, 1.2, 1.5, 2.3, 2.7), .tilt = -3 * s});
         for (int g : {1, -1}) wings(p, {.open = 1, .lift = 3 + 3 * s * g + 1.2 * wave(u * 3), .sweep = -5, .bend = {0, 1, 4 + 1.5 * wave(u * 4 + 0.1 * g), 4 + 1.5 * wave(u * 4 + 0.2 * g)}, .billow = 4 + 2 * wave(u * 5 + 0.15 * g)}, g > 0 ? 'L' : 'R');
         p.blink(blinks(t, 1.4, 3.6));
       }, {.speed = 10})},
      {"Land", clip("Land", "air", 2.2, false, [](APose& p, double t, double, const ClipContext& a) {
         carried(p, a);
         // it stands up against its own wings, comes down on its hind feet, and then goes down on its hands and puts the wings away
         const double k = 1 - ramp(t, 0.25, 0.95), brake = hold(t, 0.1, 0.55, 0.85, 1.15), hit = hold(t, 0.95, 1.1, 1.16, 1.5), arms = 1 - ramp(t, 1.25, 1.62), stands = hold(t, 0.7, 1.0, 1.12, 1.55);
         p.y += 0.12 * hold(t, 0.1, 0.5, 0.5, 0.95) - 0.1 * hit;
         rear(p, stands, 30);
         p.up += 16 * brake * (1 - stands);
         flight(p, k, {.drop = 30 * brake});
         p.through = t < 1.0 || arms > 0.001;
         p.leg("H", {.free = min(p.legs["HL"].free, 1 - ramp(t, 0.6, 0.95))});
         if (arms > 0.001) {
           Wing f = t < 0.95 ? beat(t / 0.475, lerp(1, 1.15, brake), 8) : Wing{.open = 1, .lift = keys(t, {{0.95, 46}, {1.15, 20}, {1.4, -14}, {1.62, -40}})};
           const double s = 1 - ramp(t, 1.05, 1.5);
           f.open = f.open * lerp(0.0, 1, 1 - ramp(t, 1.15, 1.6));
           f.finger = f.finger.value_or(1) * s;
           f.k = arms;
           f.sweep = 10 * brake;
           wings(p, f);
         }
         p.neck({.up = 6 * brake - 8 * hit}).head({.up = 4 * brake});
         p.tail({.up = -14 * brake});
         p.blink(blinks(t, 1.12));
       }, {.into = "Idle", .marks = {{"touch", 1.0}, {"hands", 1.5}}})},
      {"SkimFish", clip("Skim the water for a fish", "air", 5, false, [](APose& p, double t, double, const ClipContext& a) {
         carried(p, a);
         // low over it with the lower half of the bill in the water; a snatch, the fish thrown round and swallowed head first
         const double down = hold(t, 0.4, 1.1, 1.85, 2.15), snap = hold(t, 1.8, 1.9, 1.95, 2.35), up = hold(t, 2.3, 2.7, 3.6, 4.2), has = hold(t, 1.88, 1.92, 3.62, 3.72), toss = clamp((t - 3.0) / 0.5, 0, 1), gulp = hold(t, 3.6, 3.75, 3.8, 4.2);
         flight(p, 1, {.up = 3 * up - 2 * down + 2 * wave(t / FLAP - 0.1) * (1 - down), .neck = -38 * down + 20 * up, .head = -24 * down + 34 * up - 14 * snap});
         p.y -= 0.24 * down;
         const double m = 1 - 0.72 * down;
         Wing f = beat(t, m, lerp(4, 17, down));
         f.open = lerp(f.open, 1, down);
         wings(p, f);
         p.jaw(24 * hold(t, 0.8, 1.05, 1.82, 1.9) + 7 * has * (1 - gulp) + 20 * hold(t, 2.95, 3.08, 3.45, 3.62) + 6 * gulp * wave(t * 5));
         show(p, "Catch", has);
         if (has > 0) {
           spin(p, "Catch", Y, 84 * smoothstep(0.2, 0.8, toss));
           if (toss > 0 && toss < 1) p.turn("Catch", -30 * sin(PI * toss));
           p.turn("Catch", 0, 0, 10 * wave(t * 7) * (1 - toss));
         }
         p.neck({.up = 8 * gulp});
         p.blink(max(blinks(t, 0.6), 0.9 * hold(t, 1.78, 1.88, 2.0, 2.2), 0.6 * gulp));
       }, {.into = "Fly", .marks = {{"water", 1.0}, {"snap", 1.88}, {"swallow", 3.65}}})},

      // ---- on the ground
      {"FoldWings", clip("Stretch both wings and fold them away", "tricks", 5.2, false, [](APose& p, double t, double, const ClipContext& a) {
         carried(p, a);
         const double k = hold(t, 0.3, 0.95, 4.0, 4.7), o = hold(t, 0.55, 1.4, 2.7, 3.3), l = hold(t, 0.5, 1.4, 2.75, 3.6), sh = hold(t, 1.7, 1.9, 2.4, 2.65), r = hold(t, 0.55, 1.4, 2.95, 4.0), ex = hold(t, 0.2, 0.32, 0.36, 0.6);
         p.y -= 0.1 * ex;
         rear(p, k, 20);
         // open wide and up, a shake to the tips, then the left is put away, and the right after it
         for (char e : {'L', 'R'}) { const double w = e == 'L' ? l : r; wings(p, {.open = w, .finger = pow(w, 1.6), .lift = lerp(-16, 26, w) + 7 * sh * wave(t * 5), .pitch = 8 * o, .bend = {4 * o, 6 * o, 7 * o + 5 * sh * wave(t * 5 - 0.1), 6 * o + 6 * sh * wave(t * 5 - 0.2)}, .billow = 7 * sh * wave(t * 5 - 0.3), .k = hold(t, 0.32, 0.6, 3.9, 4.55)}, e); }
         p.neck({.up = 12 * o, .left = 16 * hold(t, 2.8, 3.1, 3.4, 3.7) - 20 * hold(t, 3.5, 3.8, 4.1, 4.5)}).head({.up = 16 * hold(t, 0.8, 1.3, 1.9, 2.4), .left = 14 * hold(t, 2.8, 3.1, 3.4, 3.7) - 16 * hold(t, 3.5, 3.8, 4.1, 4.5)}).level(0.4 * k);
         p.jaw(22 * hold(t, 0.9, 1.3, 1.6, 2.0));
         p.tail({.left = 12 * sh * wave(t * 5)});
         p.blink(max(0.85 * hold(t, 0.9, 1.3, 1.7, 2), blinks(t, 3.5, 4.6)));
       }, {.into = "Idle"})},
      {"Threaten", clip("Stand up and spread its wings at somebody", "fight", 3, true, [](APose& p, double t, double u, const ClipContext& a) {
         carried(p, a);
         rear(p, 1, 24 + 2 * wave(u));
         p.x += 0.03 * wave(u);
         // the crest held up to be seen, the wings half open behind it
         p.neck({.up = -10 + 4 * wave(u * 2), .left = 8 * wave(u)}).head({.up = -4 + 5 * wave(u * 2 + 0.2), .left = 12 * wave(u + 0.1), .tilt = 7 * wave(u + 0.3)}).level(0.7);
         p.jaw(17 + 4 * wave(t * 9) + 10 * hold(t, 1.2, 1.35, 1.7, 1.95));
         for (int g : {1, -1}) wings(p, {.open = 0.72, .finger = 0.5 + 0.06 * wave(u * 2 + 0.05 * g), .lift = 24 + 6 * wave(u * 2 + 0.06 * g), .pitch = 14, .bend = {6, 6, 6, 3}, .billow = 5 * wave(u * 6 + 0.2 * g)}, g > 0 ? 'L' : 'R');
         p.tail({.up = 10, .wave = 5, .at = u});
         p.breathe(u * 3, 1.2);
         p.blink(0.1);
       })},
      {"Attack", clip("Stab with the bill", "fight", 1.5, false, [](APose& p, double t, double, const ClipContext& a) {
         carried(p, a);
         const double back = hold(t, 0.0, 0.36, 0.42, 0.56), go = hold(t, 0.42, 0.58, 0.66, 1.05);
         p.z += -0.1 * back + 0.24 * go;
         p.y += 0.02 * back - 0.13 * go;
         p.up += 9 * back - 8 * go;
         p.neck({.up = 26 * back - 48 * go}).head({.up = -34 * back + 34 * go});
         p.jaw(24 * hold(t, 0.4, 0.52, 0.58, 0.64) + 12 * hold(t, 0.9, 1.0, 1.05, 1.15));
         p.leg("FR", {.up = 0.16 * hold(t, 0.42, 0.5, 0.5, 0.6), .ahead = 0.26 * ramp(t, 0.42, 0.6) * (1 - ramp(t, 0.95, 1.3)), .flex = 30 * hold(t, 0.42, 0.5, 0.5, 0.6)});
         p.tail({.up = 12 * go});
         p.blink(0.7 * hold(t, 0.54, 0.6, 0.66, 0.85));
       }, {.into = "Idle", .marks = {{"hit", 0.62}}})},
      {"Preen", clip("Preen a wing", "tricks", 6, true, [](APose& p, double t, double u, const ClipContext& a) {
         carried(p, a);
         // round to its left side: the wing held a little open, the bill run down it from the shoulder outward, a shake
         const double k = hold(t, 0.3, 1.1, 4.6, 5.3), run = keys(t, {{1.1, 0}, {2.0, 1}, {2.3, 0.2}, {3.2, 1}, {3.5, 0.3}, {4.4, 1}, {5, 1}}), sh = hold(t, 4.9, 5.1, 5.4, 5.8);
         p.neck({.up = (-6 - 12 * run) * k, .left = (92 + 8 * run) * k}).head({.up = (-20 - 14 * run) * k + 3 * k * wave(t * 5), .left = (46 + 6 * run) * k, .tilt = 12 * k});
         p.neck({.tilt = 7 * sh * wave(t * 6)}).head({.tilt = 8 * sh * wave(t * 6 - 0.1)});
         p.jaw(k * max(0, nibble(t)));
         p.spine({.left = 9 * k});
         p.x -= 0.05 * k;
         p.roll += 2.5 * k;
         spin(p, "LeftWing1", Z, -14 * k);
         spin(p, "LeftWing1", X, 16 * k);
         p.breathe(u * 3, 0.7);
         p.blink(max(0.55 * k, blinks(t, 0.4, 5.6)));
       })},
      {"Perch", clip("Sit wrapped in its wings", "rest", 7, true, [](APose& p, double t, double u, const ClipContext& a) {
         carried(p, a);
         // back on its heels, the arms crossed before it and the wings round it like a cloak
         rear(p, 1, 30);
         p.y -= 0.16;
         holdUp(p, 16);
         p.leg("H", {.splay = 10});
         const double s = wave(u * 2), r = hold(t, 3.8, 4.1, 4.5, 5.0);
         for (int g : {1, -1}) wings(p, {.open = 0.2, .finger = 0.2, .lift = -14 - 1.5 * s + 6 * r * wave(t * 4), .sweep = 12, .more = {-34, 0, 14.0 + 2 * g}, .paw = 30}, g > 0 ? 'L' : 'R');
         p.neck({.up = -12 + 2 * s, .left = 16 * hold(t, 1, 1.4, 2.4, 2.9)}).head({.up = -12, .left = 16 * hold(t, 0.95, 1.3, 2.4, 2.8), .tilt = 6 * r * wave(t * 4)}).level(0.7);
         p.breathe(u * 2, 1.2);
         p.blink(max(0.35, blinks(t, 1.1, 2.6, 4.2, 6)));
       })},
  };
}

// ---- what it wears ------------------------------------------------------------------------------------------------------------------------------------------------------------
/** A matrix for what sits on one of its eyes: `d` the way the left one looks. */
Vec3 onSide(const Vec3& d, int s) { return V(d.x * s, d.y, d.z); }

void aviator(Kit& k) {
  const Geo& g = geoOf(k.skel);
  const At& H = g.H;
  const Skin sk = k.on("Head");
  const double hs = g.hs, B = BILLS()[g.bill].wide, er = 0.0185 * k.b("eyes"), S = sin(7 * D), C = cos(7 * D);
  const V3 h = H(0, 0, 0);
  const auto front = [&](double y) { return 0.024 - er * 1.45 + 0.04 * smoothstep(0.024 + er * 0.7, 0.024 + er * 1.5, y); };
  k.shell("leather", 0.0042 * hs, [&](const Vec3& p, std::string_view part) {
    if (part == "jaw") return -1.0;
    // (its place in the frame of the head, in the head's own measures)
    const double dy = (p.y - h[1]) / hs, dz = (p.z - h[2]) / hs, y = dy * C + dz * S, z = dz * C - dy * S;
    return hs * min((part == "brow" ? 0.02 - er * 1.4 : front(y)) - z, z + 0.058 - 0.25 * max(0, y), y + 0.03 + 0.2 * max(0, z));
  }, {.even = 2, .hem = "fleece", .edge = 0.0068 * hs});
  // the flaps over its ears, stitched round, and the strap under the chin with its buckle
  const Vec3 low = k.flesh.hit(H(0, 0, -0.02), {0, -1, 0.1}, 0.3).value_or(v3(H(0, -0.05, -0.02)));
  k.sides([&](int s) {
    const auto at = [&](double y, double z, double o) { Vec3 p = k.flesh.hit(H(0, y, z), {double(s), 0, 0}, 0.4).value_or(v3(H(0.03 * B * s, y, z))); return Vec3(p.add(V(o * hs * s, 0, 0))); };
    const List<Vec3> ring2 = filled(17, [&](int i) { const double a = (i / 16.0) * TAU; return at(-0.006 + 0.0165 * cos(a), -0.03 + 0.013 * sin(a), 0.0058); });
    k.bead("leather", at(-0.006, -0.03, 0.001), {0.006 * hs, 0.021 * hs, 0.017 * hs}, sk, {.rows = 8, .cols = 16});
    stitch(k, "seam", ring2, 0.0011 * hs, 0.0075 * hs, sk);
    k.bead("metal", at(-0.006, -0.03, 0.0072), {0.0022 * hs, 0.0042 * hs, 0.0042 * hs}, sk, {.rows = 5, .cols = 10});
    const Vec3 a = at(-0.028, -0.02, 0.004), b = at(-0.045, -0.018, 0.004);
    k.cord("leather", {a, V(b.x, lerp(a.y, low.y, 0.6), b.z), V(low.x + 0.012 * hs * s, low.y - 0.003 * hs, low.z), V(low.x - 0.001 * s, low.y - 0.005 * hs, low.z)}, Girth(0.006 * hs, 0.0018 * hs), SkinAt(sk), {.up = X});
  });
  buckle(k, "metal", V(low.x + 0.006 * hs, low.y - 0.0065 * hs, low.z), V(0.2, -1, 0), X, 0.0062 * hs, sk);
}
void goggles(Kit& k) {
  const Geo& g = geoOf(k.skel);
  const At& H = g.H;
  const V3 e = k.j("LeftEye");
  const double hs = g.hs, er = 0.0185 * hs * k.b("eyes");
  const Skin sk = k.on("Head");
  const bool blunt = g.bill == "blunt";
  const Vec3 d = (blunt ? V(0.8, 0.12, 0.6) : V(1, 0.08, 0.34)).normalize();
  k.sides([&](int s) {
    const Mat4 m = stand(V(e[0] * s, e[1], e[2]), onSide(d, s), Y, er);
    round(k, "rubber", m, {{1.36, -0.55}, {1.62, -0.3}, {1.6, 0.2}, {1.5, 0.62}, {1.32, 0.66}, {1.3, 0.2}}, sk, {.cols = 26});
    round(k, "brass", m, {{1.3, 0.58}, {1.56, 0.6}, {1.62, 0.72}, {1.62, 0.9}, {1.5, 1.04}, {1.36, 1.06}, {1.27, 0.98}, {1.27, 0.7}}, sk, {.cols = 28});
    round(k, "glass", m, {{1.34, 0.9}, {1.28, 1.06}, {1.05, 1.22}, {0.7, 1.34}, {0.35, 1.4}, {0.02, 1.41}}, sk, {.cols = 24});
    // a wing nut on each side of the rim
    for (double a : {70.0, -110.0}) k.bead("brass", V(sin(a * D) * 1.64, 0.82, cos(a * D) * 1.64).applyMatrix4(m), er * 0.2, sk, {.rows = 5, .cols = 8});
  });
  // the bridge over the root of the bill, the strap round the back of the head
  const auto over = [&](double x, double o) {
    const Vec3 c = v3(H(0, 0.0, blunt ? 0.034 : 0.05));
    Vec3 p = k.flesh.hit(c, V(x, 1, 0), 0.4).value_or(c.clone().add(V(0, 0.03 * hs, 0)));
    return Vec3(p.addScaledVector(V(x, 1, 0).normalize(), o * hs));
  };
  const Vec3 rim = V(0, 0.8, 1.6).applyMatrix4(stand(v3(e), d, Y, er));
  k.cord("strap", {rim, over(0.7, 0.006), over(0, 0.005), over(-0.7, 0.006), V(-rim.x, rim.y, rim.z)}, Girth(0.0062 * hs, 0.0022 * hs), SkinAt(sk), {.up = Z});
  const List<RingPoint> back = k.strap("strap", H(0, 0.018, -0.016), {0, 1, -0.12}, {.wide = 0.0135 * hs, .thick = 0.0034 * hs, .off = 0.0062 * hs, .arc = V2{100, 260}, .skin = [&](const Vec3&) { return sk; }, .of = k.only({"Head"})});
  const int middle = int(floor(double(back.size()) * 0.3));
  buckle(k, "brass", back[middle].p, back[middle].n, back[middle + 1].p.clone().sub(back[middle].p), 0.0068 * hs, sk);
  // (from where the strap ends to the rim of the glass)
  k.sides([&](int s) {
    const Vec3 a = back[s > 0 ? 0 : back.size() - 1].p, b = V(0, 0.55, -1.5).applyMatrix4(stand(V(e[0] * s, e[1], e[2]), onSide(d, s), Z, er));
    k.cord("strap", {a, a.clone().lerp(b, 0.5).add(V(0.002 * hs * s, 0, 0)), b}, Girth(0.0066 * hs, 0.002 * hs), SkinAt(sk), {.up = X});
  });
}
void streamer(Kit& k) {
  const Anchor c = k.collar();
  const double r = c.r, w = clamp(r * 1.0, 0.018, 0.05), l = max(0.2, 5.2 * r);
  const Skin sk = k.on(c.bone);
  const Vec3& z = c.ahead;
  struct Turn2 { double o, t, h; };
  for (const Turn2& q : {Turn2{0.36, 0, 0.3}, Turn2{-0.42, 0.22, 0.36}}) k.strap("wool", c.at.clone().addScaledVector(z, q.o * w), z.clone().add(V(q.t * 0.6, 0, 0)).normalize(), {.wide = w * 0.95, .thick = w * q.h, .round = true, .lie = true});
  const List<RingPoint> ring0 = k.ring(c.at, z, 24, w * 0.3);
  const RingPoint& nape = ring0[0].n.z < 0.4 ? ring0[2] : ring0[12];
  const Vec3 &n = nape.n, x = Vec3().crossVectors(z, n).normalize();
  // the knot at the nape, and two ends that stream out behind it
  k.bead("wool", nape.p.clone().addScaledVector(n, w * 0.15), {w * 0.62, w * 0.5, w * 0.62}, sk, {.rows = 8, .cols = 14});
  struct End { double out, long_, ph; };
  for (const End& q : {End{0.32, 1, 0}, End{-0.42, 0.8, 1.6}}) {
    const auto at = [&](double f, double u) { return Vec3(nape.p.clone().addScaledVector(z, -l * q.long_ * f).addScaledVector(n, w * (0.25 + 1.5 * f + 0.55 * sin(f * 8.5 + q.ph) * smoothstep(0, 0.3, f)) + u * w * 0.1 * sin(f * 11 + q.ph)).addScaledVector(x, w * q.out * (0.25 + 1.6 * f) + u * w * lerp(0.42, 0.72, smoothstep(0, 0.25, f)))); };
    static constexpr double cut[] = {0, 0.52, 0.62, 0.72, 0.82, 1};
    constexpr int cols = 5;
    for (int i = 0; i < 5; i++) {
      const int nr = i ? 3 : 14;
      k.cloth(i % 2 ? "stripe" : "wool", filled(nr + 1, [&](int a) { return filled(cols + 1, [&](int b) { return at(lerp(cut[i], cut[i + 1], double(a) / nr), (double(b) / cols) * 2 - 1); }); }), {.off = 0.006, .thick = w * 0.16, .even = 0, .skin = [&](const Vec3&) { return sk; }});
    }
    for (int i = 0; i < 6; i++) { const double u = (i / 5.0) * 2 - 1; k.cord("stripe", {at(0.99, u * 0.92), at(1.06, u * 0.98), at(1.12, u * 1.06)}, w * 0.075, SkinAt(sk), {.cols = 5}); }
  }
}
void basket(Kit& k) {
  const Geo& g = geoOf(k.skel);
  const Anchor a = k.need("saddle");
  const Skin sk = k.on("Body");
  const double T = k.b("trunk"), S = 0.085 * lerp(1, g.w, 0.7) * lerp(1, T, 0.5);
  const Vec3 axis = V(0, sin(g.tau * D), cos(g.tau * D));
  const auto c = [&](double q) { const YZ at = g.tr(q * T, 0); return V3{0, at[0], at[1]}; };
  // it leans a little ahead of the back: level enough on foot, level enough in the air
  const double lean = 0.3 * g.tau * D;
  const Mat4 m = stand(a.at.clone().addScaledVector(a.up, S * 0.2), a.up.clone().applyAxisAngle(X, lean), axis, S);
  k.cover("pad", {c(-0.085), c(-0.03), c(0.03), c(0.085)}, {.reach = 0.092 * g.w, .off = 0.004, .thick = 0.007, .hang = false, .hem = "strap"});
  for (double q : {-0.052, 0.05}) {
    const List<RingPoint> st = k.strap("strap", c(q), axis, {.wide = 0.02, .thick = 0.0045, .off = 0.0125});
    const int i = int(fx::round(double(st.size()) * 0.19));
    buckle(k, "metal", st[i].p, st[i].n, st[i + 1].p.clone().sub(st[i].p), 0.0105, k.trunkAt(st[i].p));
  }
  // two bolsters it stands on, the floor, and the weave: stakes, and between them withies in and out
  for (int s : {1, -1}) wire(k, "strap", m, {{0.44 * s, -0.12, -0.8}, {0.48 * s, -0.1, 0}, {0.44 * s, -0.12, 0.8}}, 0.13 * S, sk, {.cols = 9});
  constexpr int N = 28, rows = 7;
  constexpr double H = 0.98;
  const auto side = [&](double q, double h, double o = 0) {
    constexpr double e = 2.7;
    const double cq = cos(q), sq = sin(q), r = pow(pow(abs(cq), e) + pow(abs(sq), e), -1 / e), wd = 0.94 + 0.16 * h - 0.05 * sin(PI * h) + o;
    return V3{cq * r * 0.76 * wd, h * H * (1 + 0.1 * pow(abs(sq * r), 4)), sq * r * 0.98 * wd};
  };
  round(k, "dark", m, {{0.02, 0.0}, {0.6, 0.0}, {0.99, 0.02}, {0.99, 0.09}, {0.6, 0.1}, {0.02, 0.1}}, sk, {.cols = 36, .warp = [&](Vec3& p) { const double r = either(hypot(p.x, p.z), 1); const V3 q = side(atan2(p.z, p.x), 0); p.set(q[0] * r, p.y, q[2] * r); }});
  for (bool inside : {false, true}) {
    constexpr int R = 5, C = 48;
    Floats P((R + 1) * C * 3), Q(P.size());
    for (int i = 0; i <= R; i++) for (int j = 0; j < C; j++) {
      const double q = (double(j) / C) * TAU;
      const int w = (i * C + j) * 3;
      v3(side(q, double(i) / R, inside ? -0.05 : 0)).applyMatrix4(m).toArray(P, w);
      V(cos(q), 0, sin(q)).transformDirection(m).multiplyScalar(inside ? -1 : 1).toArray(Q, w);
    }
    addGrid(k.sink("dark"), R + 1, C, P, [&](int, int) -> const Skin& { return sk; }, {.closed = true, .hint = &Q});
  }
  for (int i = 0; i < rows; i++) wire(k, i == 3 ? "dark" : "wicker", m, filled(N * 2, [&](int j) { return side((double(j) / (N * 2)) * TAU, (i + 0.65) / (rows + 0.3), 0.018 + 0.028 * cos(j * PI * 0.5 + i * PI)); }), 0.062 * S, sk, {.n = N * 3, .cols = 5, .closed = true});
  for (double h : {1.0, 1.05}) wire(k, "wicker", m, filled(40, [&](int j) { V3 p = side((j / 40.0) * TAU, 1, 0.0 + 0.045 * cos(j * 2.2 + h * 30)); p[1] += 0.045 * sin(j * 2.2 + h * 30); return p; }), 0.075 * S, sk, {.n = 120, .cols = 6, .closed = true});
  // a cushion to sit on
  k.bead("cushion", V(0, 0.3, -0.1).applyMatrix4(m), {0.58 * S, 0.22 * S, 0.68 * S}, sk, {.rows = 10, .cols = 20, .turn = {0, 0, 0}});
  k.bead("metal", V(0, 0.52, -0.1).applyMatrix4(m), 0.055 * S, sk, {.rows = 5, .cols = 8});
  // sacks of sand over the side, each on its rope
  k.sides([&](int s) {
    struct Sack { double z, l; };
    for (const Sack& e : {Sack{0.5, 0.52}, Sack{-0.42, 0.62}}) {
      const double x = abs(side(atan2(e.z / 0.98, 0.76), 1, 0.05)[0]) * s;
      const auto P = [&](double dx, double y) { return V3{x + dx * s, y, e.z}; };
      const V3 o = P(0.12, e.l - 0.2), knot = P(0.12, e.l + 0.11);
      wire(k, "rope", m, {P(-0.12, 0.98), P(0.0, 1.1), P(0.07, 0.95), P(0.1, e.l + 0.18)}, 0.026 * S, sk, {.cols = 6});
      round(k, "sack", m.clone().multiply(Mat4().makeTranslation(o[0], o[1], o[2])), {{0.01, -0.13}, {0.1, -0.12}, {0.155, -0.04}, {0.15, 0.1}, {0.1, 0.24}, {0.045, 0.3}, {0.05, 0.34}, {0.085, 0.4}, {0.02, 0.4}}, sk, {.cols = 14});
      wire(k, "rope", m, filled(10, [&](int i) { const double w = (i / 10.0) * TAU; return V3{knot[0] + 0.052 * cos(w), knot[1], knot[2] + 0.052 * sin(w)}; }), 0.018 * S, sk, {.n = 14, .cols = 5, .closed = true});
    }
  });
}
void lamps(Kit& k) {
  const Geo& g = geoOf(k.skel);
  const Vec3 a = v3(k.j("LeftHand")), b = v3(k.j("LeftPaw")), d = b.clone().sub(a).normalize(), at = a.clone().lerp(b, 0.36), out = V(0.62, 0, 1).addScaledVector(d, -d.z).normalize();
  const double u = 0.0215 * lerp(0.82, 1, g.w) * lerp(1, k.b("arms"), 0.35);
  k.sides([&](int s, const Str& side) {
    const auto M = [&](const Vec3& p) { return Vec3(p.clone().multiply(V(s, 1, 1))); };
    const Skin sk = k.on(side + "Hand");
    const Vec3 c = M(at), n = M(out);
    Vec3 p = k.flesh.hit(c, n, 0.2).value_or(c.clone().addScaledVector(n, u * 0.8));
    for (double q : {-0.62, 0.62}) k.strap("strap", c.clone().addScaledVector(d, q * u), M(d), {.wide = u * 0.42, .thick = u * 0.14, .cols = 20, .skin = [&](const Vec3&) { return sk; }, .of = k.only({side + "Hand"})});
    const Mat4 m = stand(p.addScaledVector(n, u * 0.02), n, Y, u);
    round(k, "case", m, {{0.02, -0.3}, {0.86, -0.3}, {0.96, -0.1}, {0.96, 0.3}, {0.8, 0.46}, {0.86, 0.6}, {0.74, 0.62}, {0.66, 0.4}}, sk, {.cols = 22});
    round(k, s > 0 ? "port" : "starboard", m, {{0.72, 0.45}, {0.72, 0.7}, {0.62, 0.98}, {0.4, 1.16}, {0.02, 1.22}}, sk, {.cols = 18});
    // a cage over the glass
    for (double w : {0.0, 90.0}) { const double C = cos(w * D), S = sin(w * D); wire(k, "case", m, {{0.82 * C, 0.55, 0.82 * S}, {0.76 * C, 0.95, 0.76 * S}, {0.42 * C, 1.26, 0.42 * S}, {-0.42 * C, 1.26, -0.42 * S}, {-0.76 * C, 0.95, -0.76 * S}, {-0.82 * C, 0.55, -0.82 * S}}, 0.055 * u, sk, {.cols = 5}); }
  });
}
void windsock(Kit& k) {
  const Geo& g = geoOf(k.skel);
  const List<Str>& t = k.skel.roles.tail;
  const Vec3 a = v3(k.j(t[t.size() - 2])), b = v3(k.j(t.back())), d = b.clone().sub(a).normalize(), end = b.clone().addScaledVector(d, b.distanceTo(a));
  const Skin sk = k.on(t.back());
  const double u = 0.036 * lerp(0.9, 1.1, g.w - 0.5), far = g.vane ? 0.75 * g.vane : 0;
  const Kit::TailAt w = k.tail(g.vane ? 0.55 : 0.62);
  const List<RingPoint> q = k.strap("strap", w.p, w.d, {.wide = u * 0.45, .thick = u * 0.13, .cols = 18, .skin = [&](const Vec3&) { return sk; }, .of = w.of, .tube = w.tube});
  const Mat4 m = stand(end.clone().addScaledVector(d, u * 0.75 + far), d, Y, u);
  const auto sag = [](Vec3& p) { const double f = max(0, p.y) / 6; p.z -= 1.5 * f * f; p.x += 0.34 * sin(f * 6.5) * f; };
  const auto R = [](double y) { return lerp(1.02, 0.5, pow(y / 6, 0.8)) * (1 + 0.06 * sin(y * 2.4)); };
  static constexpr double rings[] = {0, 1.2, 2.4, 3.6, 4.8, 6};
  for (int i = 0; i < 5; i++) {
    constexpr int n = 5;
    List<V2> rows;
    for (int j = 0; j <= n; j++) { const double y = lerp(rings[i], rings[i + 1], double(j) / n); rows.push_back({R(y), y}); }
    for (int j = n; j >= 0; j--) { const double y = lerp(rings[i], rings[i + 1], double(j) / n); rows.push_back({R(y) - 0.06, y}); }
    round(k, i % 2 ? "white" : "cloth", m, rows, sk, {.cols = 24, .warp = sag});
  }
  wire(k, "hoop", m, filled(16, [](int i) { return V3{1.04 * cos((i / 16.0) * TAU), 0, 1.04 * sin((i / 16.0) * TAU)}; }), 0.065 * u, sk, {.n = 36, .cols = 7, .closed = true});
  for (int i = 0; i < 4; i++) {
    const double f = ((i + 0.5) / 4) * TAU;
    const Vec3 h = V(1.04 * cos(f), 0, 1.04 * sin(f)).applyMatrix4(m);
    Vec3 near = q[int(fx::round(((i + 0.5) / 4) * double(q.size()))) % q.size()].p;
    for (const RingPoint& r : q) if (r.p.distanceTo(h) < near.distanceTo(h)) near = r.p;
    k.cord("rope", {near, near.clone().lerp(h, 0.5), h}, u * 0.04, SkinAt(sk), {.cols = 5});
  }
}

List<WearDef> wardrobe() {
  return {
      {.id = "pterosaur-aviator", .label = "Aviator cap", .about = "Leather with a fleece edge and a slit for the crest. The pilot and the machine are one and the same.", .slot = "head",
       .channels = {{"leather", {.kind = "leather", .color = "#7a4726"}}, {"fleece", {.kind = "knit", .color = "#ecd9b0"}}, {"seam", {.kind = "cloth", .color = "#e9c98a"}}, {"metal", {.kind = "metal", .color = "#c9a04c"}}},
       .build = aviator},
      {.id = "pterosaur-goggles", .label = "Flying goggles", .about = "Two amber glasses in brass, one for each side of the head: nobody ever looked so far in two directions at once.", .slot = "face",
       .channels = {{"strap", {.kind = "leather", .color = "#4a2f24"}}, {"brass", {.kind = "metal", .color = "#cf9f45"}}, {"rubber", {.kind = "rubber", .color = "#2c2624"}}, {"glass", {.kind = "glass", .color = "#e0901f", .opacity = 0.13}}},
       .build = goggles},
      {.id = "pterosaur-streamer", .label = "Flying scarf", .about = "Knitted long, so that one can see from the ground which way it is going.", .slot = "neck",
       .channels = {{"wool", {.kind = "knit", .color = "#c23b32"}}, {"stripe", {.kind = "knit", .color = "#f1e3bf"}}},
       .build = streamer},
      {.id = "pterosaur-basket", .label = "Passenger basket", .about = "Room for one, or for two who like each other. Hold on to your hat on the first step: there is only the one.", .slot = "back",
       .channels = {{"wicker", {.kind = "straw", .color = "#d3a35a"}}, {"dark", {.kind = "straw", .color = "#8a5a2c"}}, {"strap", {.kind = "leather", .color = "#5b3526"}}, {"metal", {.kind = "metal", .color = "#c9a04c"}}, {"pad", {.kind = "cloth", .color = "#3f6f86"}}, {"cushion", {.kind = "cloth", .color = "#c8483a"}}, {"sack", {.kind = "cloth", .color = "#d9c49a"}}, {"rope", {.kind = "cloth", .color = "#efe0bd"}}},
       .build = basket},
      {.id = "pterosaur-lamps", .label = "Navigation lights", .about = "Red to port, green to starboard. After dark it has right of way over nearly everything.", .slot = "feet",
       .channels = {{"strap", {.kind = "leather", .color = "#3b3733"}}, {"case", {.kind = "metal", .color = "#c7ccd0"}}, {"port", {.kind = "glow", .color = "#ff3a2e"}}, {"starboard", {.kind = "glow", .color = "#33e36a"}}},
       .build = lamps},
      {.id = "pterosaur-windsock", .label = "Windsock", .about = "Orange and white, on a hoop. If it hangs down there is no wind, if it stands out there is, if it is gone there was.", .slot = "tail",
       .channels = {{"cloth", {.kind = "cloth", .color = "#ee6a26"}}, {"white", {.kind = "cloth", .color = "#f6efe0"}}, {"hoop", {.kind = "metal", .color = "#b9bfc4"}}, {"strap", {.kind = "leather", .color = "#4a3a30"}}, {"rope", {.kind = "cloth", .color = "#e9dfc6"}}},
       .build = windsock},
  };
}

// ---- the species ----------------------------------------------------------------------------------------------------------------------------------------------------------------
SpeciesDef pterosaur() {
  // (a small one leaps quicker, and not so high)
  const Named<Gait> small{{"bound", {.time = 0.64, .lift = {0.2, 0.19}, .flex = {40, 26}}}};
  return {
    .id = "pterosaur",
    .label = "Flying reptile",
    .about = "Skin and one long finger, and it flies. On the ground it walks on its folded wings, and takes off by vaulting over them.",
    .group = "old",
    .plan = "quadruped",
    .scale = 1.9,
    .sliders = {
        {"bulk", {.label = "Build", .min = 0.75, .max = 1.4}},
        {"trunk", {.label = "Body length", .min = 0.85, .max = 1.25}},
        {"neck", {.label = "Neck length", .min = 0.5, .max = 2.4}},
        {"rise", {.label = "Neck held up", .min = 0, .max = 1.3, .def = 0.8}},
        {"nape", {.label = "Neck thickness", .min = 0.8, .max = 1.5}},
        {"arms", {.label = "Arms", .min = 0.7, .max = 1.6}},
        {"legs", {.label = "Hind legs", .min = 0.7, .max = 1.6}},
        {"wing", {.label = "Wing finger", .min = 0.55, .max = 1.35}},
        {"chord", {.label = "Wing depth", .min = 0.65, .max = 1.35}},
        {"scallop", {.label = "Edge of the wing", .min = 0, .max = 2}},
        {"head", {.label = "Head", .min = 0.7, .max = 1.6}},
        {"beak", {.label = "Bill length", .min = 0.6, .max = 1.5}},
        {"depth", {.label = "Bill depth", .min = 0.75, .max = 1.4}},
        {"teeth", {.label = "Teeth", .min = 0.4, .max = 1.6}},
        {"crest", {.label = "Crest", .min = 0.4, .max = 1.4}},
        {"eyes", {.label = "Eyes", .min = 0.7, .max = 1.7}},
        {"grim", {.label = "Grim", .min = 0.4, .max = 1.8}},
        {"tail", {.label = "Tail", .min = 0.6, .max = 1.3}},
        {"vane", {.label = "Tail vane", .min = 0.5, .max = 1.5}},
        {"fuzz", {.label = "Fuzz", .min = 0, .max = 2}},
    },
    .options = {
        {"bill", {.label = "Bill", .values = {"spear", "fangs", "comb", "blunt", "stork", "hook", "keel"}}},
        {"crest", {.label = "Crest", .values = {"none", "long", "sail", "knob"}}},
        {"tail", {.label = "Tail", .values = {"stub", "vane"}}},
    },
    .patterns = {"plain", "banded", "spotted", "eyed", "tipped"},
    .colors = {{"coat", "#b98a55"}, {"back", "#7a4f34"}, {"belly", "#f0dfb8"}, {"mark", "#5d3626"}, {"mask", "#4a2c26"}, {"finger", "#8a5c46"}, {"skinLight", "#b88465"}, {"beak", "#e6b04e"}, {"beakTip", "#8d3f2a"}, {"pouch", "#e08a5a"}, {"crest", "#d8492e"}, {"crestMark", "#f3c65a"}, {"wing", "#a65f45"}, {"web", "#d58f5e"}, {"wingMark", "#6a3329"}, {"wingInk", "#5a2d27"}, {"light", "#f3cf9a"}, {"ink", "#2c1a18"}, {"eyes", "#f0c23a"}, {"mouth", "#b8404a"}, {"bristle", "#f3e4c4"}, {"claws", "#3a2a26"}},
    .breeds = {
        {"longcrest", {.label = "Long-crest", .about = "A blade of a head: as much crest behind as bill before. It steers with the one and fishes with the other.", .options = {{"bill", "spear"}, {"crest", "long"}}}},
        {"vanetail", {.label = "Vane-tail", .about = "Teeth like a rake and a rudder on a stick. It has been gone since before the salt was dry on you.", .size = 0.42, .body = {{"bulk", 0.92}, {"arms", 0.74}, {"legs", 0.82}, {"neck", 0.62}, {"rise", 0.35}, {"head", 1.12}, {"wing", 1.12}, {"chord", 0.86}, {"tail", 1.1}, {"eyes", 1.2}, {"fuzz", 0.9}, {"grim", 1.2}}, .options = {{"bill", "fangs"}, {"crest", "none"}, {"tail", "vane"}}, .pattern = "banded", .colors = {{"coat", "#4f7f86"}, {"back", "#28505c"}, {"belly", "#e9e3cb"}, {"mark", "#1f3d49"}, {"mask", "#1d3542"}, {"finger", "#3d5c62"}, {"skinLight", "#6c9294"}, {"beak", "#f0a23c"}, {"beakTip", "#7c2f2a"}, {"pouch", "#e07b4a"}, {"crest", "#ef7b2e"}, {"crestMark", "#273c4a"}, {"wing", "#4b7079"}, {"web", "#8bb0a8"}, {"wingMark", "#27454f"}, {"wingInk", "#20363f"}, {"light", "#d5e6d2"}, {"eyes", "#f4d04a"}}, .manner = {.tempo = 0.78}, .gaits = small}},
        {"tower", {.label = "Sky tower", .about = "As tall as a giraffe and as light as a piano stool. It walks through a herd and picks out the one it likes.", .size = 1.8, .body = {{"bulk", 1.02}, {"arms", 1.5}, {"legs", 1.52}, {"neck", 2.1}, {"rise", 1.12}, {"nape", 1.05}, {"head", 1.42}, {"beak", 1.12}, {"depth", 1.05}, {"crest", 0.9}, {"wing", 0.92}, {"chord", 0.72}, {"eyes", 0.78}, {"fuzz", 0.8}, {"grim", 1.5}}, .options = {{"bill", "stork"}, {"crest", "knob"}}, .pattern = "tipped", .colors = {{"coat", "#d9cdb6"}, {"back", "#8f8a80"}, {"belly", "#f6efde"}, {"mark", "#c4553a"}, {"mask", "#c4553a"}, {"finger", "#77706a"}, {"skinLight", "#a09890"}, {"beak", "#e8c65a"}, {"beakTip", "#5b4a3a"}, {"pouch", "#e2703f"}, {"crest", "#e0502f"}, {"crestMark", "#8c2a22"}, {"wing", "#8d857c"}, {"web", "#c3b7a2"}, {"wingMark", "#4c4a4c"}, {"wingInk", "#4a4442"}, {"light", "#efe6d2"}, {"eyes", "#f7a531"}}}},
        {"sailcrest", {.label = "Sail-crest", .about = "It put up a sail and waited for the ladies. On windy days it is somewhere else.", .size = 0.85, .body = {{"bulk", 0.98}, {"arms", 1.0}, {"legs", 1.0}, {"neck", 0.95}, {"rise", 0.75}, {"head", 1.08}, {"crest", 1.05}, {"wing", 0.95}, {"chord", 1.05}, {"eyes", 1.08}, {"grim", 0.7}}, .options = {{"bill", "hook"}, {"crest", "sail"}}, .pattern = "eyed", .colors = {{"coat", "#6d5a94"}, {"back", "#40356a"}, {"belly", "#efe0d8"}, {"mark", "#2f2850"}, {"mask", "#2c2752"}, {"finger", "#584a74"}, {"skinLight", "#8d7cab"}, {"beak", "#f2b84b"}, {"beakTip", "#3b2f55"}, {"pouch", "#ef7f6a"}, {"crest", "#f08a3c"}, {"crestMark", "#2fa3a0"}, {"wing", "#5d4b86"}, {"web", "#a886b4"}, {"wingMark", "#2fa3a0"}, {"wingInk", "#352b5a"}, {"light", "#e2c8d8"}, {"eyes", "#ffcf4a"}}}},
        {"combtooth", {.label = "Comb-tooth", .about = "Three hundred bristles, all below. It walks about in warm water with its mouth open and calls that work.", .size = 0.62, .body = {{"bulk", 0.92}, {"arms", 1.02}, {"legs", 1.06}, {"neck", 1.35}, {"rise", 0.9}, {"nape", 0.92}, {"head", 1.0}, {"beak", 1.1}, {"wing", 0.9}, {"chord", 0.95}, {"eyes", 0.95}, {"fuzz", 0.85}, {"grim", 0.5}}, .options = {{"bill", "comb"}, {"crest", "none"}}, .pattern = "tipped", .colors = {{"coat", "#f0a39a"}, {"back", "#e07a78"}, {"belly", "#fde3d6"}, {"mark", "#d8565c"}, {"mask", "#b5404c"}, {"finger", "#a85a62"}, {"skinLight", "#d28a8a"}, {"beak", "#efd3b0"}, {"beakTip", "#33262b"}, {"pouch", "#e8837a"}, {"wing", "#e58b84"}, {"web", "#f9c3b2"}, {"wingMark", "#3a2a30"}, {"wingInk", "#8a3f48"}, {"light", "#ffe2d2"}, {"eyes", "#f6e05a"}}}},
        {"fuzzface", {.label = "Fuzz-face", .about = "All mouth, eyes and fluff. It comes out at dusk, eats what buzzes, and is back in bed before the owls are up.", .size = 0.24, .body = {{"bulk", 1.12}, {"trunk", 0.92}, {"arms", 0.74}, {"legs", 0.82}, {"neck", 0.5}, {"rise", 0.55}, {"nape", 1.3}, {"head", 1.5}, {"eyes", 1.65}, {"wing", 1.0}, {"chord", 1.12}, {"tail", 0.8}, {"fuzz", 1.9}, {"grim", 0.4}}, .options = {{"bill", "blunt"}, {"crest", "none"}}, .pattern = "spotted", .colors = {{"coat", "#a47a52"}, {"back", "#6d4c34"}, {"belly", "#ecd3a4"}, {"mark", "#50341f"}, {"mask", "#5a3b28"}, {"finger", "#6b4a38"}, {"skinLight", "#94705a"}, {"beak", "#7c5a44"}, {"beakTip", "#4a3226"}, {"pouch", "#e9b98a"}, {"wing", "#7f5b45"}, {"web", "#bd9270"}, {"wingMark", "#4b3227"}, {"wingInk", "#46302a"}, {"light", "#e6c79a"}, {"eyes", "#ff9d2e"}}, .manner = {.tempo = 0.66}, .gaits = small}},
        {"keelbill", {.label = "Keel-bill", .about = "A keel above and a keel below: it ploughs the sea at full speed and does not even slow down for lunch.", .size = 1.25, .body = {{"bulk", 0.98}, {"arms", 0.95}, {"legs", 0.82}, {"neck", 0.95}, {"rise", 0.6}, {"head", 1.2}, {"beak", 1.05}, {"wing", 1.28}, {"chord", 0.8}, {"eyes", 0.95}, {"fuzz", 0.7}, {"grim", 1.6}}, .options = {{"bill", "keel"}, {"crest", "none"}}, .pattern = "tipped", .colors = {{"crest", "#f2c14a"}, {"crestMark", "#23262c"}, {"coat", "#e8e9e4"}, {"back", "#39424c"}, {"belly", "#ffffff"}, {"mark", "#2b323b"}, {"mask", "#22282f"}, {"finger", "#4d5560"}, {"skinLight", "#7c8790"}, {"beak", "#e4572e"}, {"beakTip", "#23262c"}, {"pouch", "#f0a04a"}, {"wing", "#5c6873"}, {"web", "#a9b4b8"}, {"wingMark", "#22282f"}, {"wingInk", "#2b323b"}, {"light", "#f4f6f2"}, {"eyes", "#f3d23c"}}}},
        {"hatchling", {.label = "Hatchling", .about = "An hour old and it can already fly. Landing is on Thursday.", .size = 0.24, .body = {{"bulk", 1.08}, {"trunk", 0.9}, {"arms", 0.8}, {"legs", 0.86}, {"neck", 0.62}, {"rise", 0.8}, {"nape", 1.15}, {"head", 1.5}, {"beak", 0.62}, {"depth", 1.12}, {"crest", 0.55}, {"eyes", 1.6}, {"wing", 0.72}, {"chord", 1.0}, {"scallop", 0.6}, {"fuzz", 1.6}, {"grim", 0.4}}, .options = {{"bill", "spear"}, {"crest", "knob"}}, .pattern = "spotted", .colors = {{"coat", "#d9b27a"}, {"back", "#a8794c"}, {"belly", "#fbeccb"}, {"mark", "#8a5c38"}, {"mask", "#a06a45"}, {"finger", "#a97a5c"}, {"skinLight", "#cfa284"}, {"beak", "#f3c878"}, {"beakTip", "#c2744a"}, {"pouch", "#f0a77a"}, {"crest", "#ef8a5a"}, {"crestMark", "#f7d38a"}, {"wing", "#c48a68"}, {"web", "#e8b98e"}, {"wingMark", "#94593f"}, {"wingInk", "#8a5a45"}, {"light", "#ffe6c2"}, {"eyes", "#5a3a1c"}}, .manner = {.tempo = 0.68}, .gaits = small}},
    },
    .skeleton = skeleton,
    .jawOpen = 0,
    .lidShut = 80,
    .flesh = flesh,
    .paint = paint,
    .fur = FurLook{.len = 0.032, .gap = 0.0105, .much = 0.36, .dark = 0.32, .light = 0.2},
    .parts = parts,
    .channels = {{"claw", {.kind = "leather", .color = "claws"}}, {"tooth", {.kind = "plastic", .color = "#fbf3dc", .ink = false}}, {"nostril", {.kind = "rubber", .color = "#2c1a18"}}, {"fish", {.kind = "metal", .color = "#9fc3cf"}}, {"fishFin", {.kind = "skin", .color = "#5f8ea3"}}, {"fishEye", {.kind = "eye", .color = "#141414"}}},
    .fine = [](double, double y, double z, Kit& k) { const V3 h = k.j("Head"); return hypot(y - h[1], z - h[2]) < 0.09 * k.b("head") ? 1.6 : 1.0; },
    .manner = {.neck = 0, .head = 0, .tail = 0, .tailRun = 6, .wag = 4, .wagRate = 0.5, .graze = 58, .tempo = 0.95},
    .gaits = {{"bound", {.lift = {0.26, 0.24}, .flex = {52, 30}}}, {"canter", {.lift = {0.24, 0.22}, .flex = {56, 30}}}},
    .clips = own(),
    .wear = wardrobe(),
  };
}

}  // namespace
}  // namespace fx::animals

namespace fx {
void bring_animals_species_pterosaur() {
  bring_animals_clips_quadruped();
  bring_animals_dinosaurs();
  animals::registerSpecies(animals::pterosaur());
}
}  // namespace fx
