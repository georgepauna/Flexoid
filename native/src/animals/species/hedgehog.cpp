#include "../../core/prims.h"
#include "../clips/quadruped.h"
#include "../gait.h"
#include "../prowlers.h"
#include "../wear.h"

namespace fx::animals {

namespace {

using namespace quadruped_clips;
using namespace prowlers;

/** A dome on four short legs. One unit is 28 cm. */
const QuadJoints& JOINTS() {
  static const QuadJoints q{
    .body = {0.24, -0.03}, .loin = {0.246, -0.125}, .hips = {0.218, -0.205}, .chest = {0.223, 0.07},
    .neck = {{0.21, 0.135}, {0.2, 0.168}}, .head = {0.19, 0.2}, .jaw = {0.183, 0.236}, .tail = {{0.148, -0.325}, {0.133, -0.355}, {0.12, -0.38}},
    .fore = {.x = 0.1, .foot = 0.098, .blade = {0.264, 0.105}, .shoulder = {0.164, 0.15}, .elbow = {0.108, 0.085}, .wrist = {0.04, 0.11}, .ball = {0.018, 0.138}},
    .hind = {.x = 0.105, .foot = 0.112, .hip = {0.164, -0.2}, .knee = {0.108, -0.115}, .hock = {0.042, -0.235}, .ball = {0.018, -0.168}},
  };
  return q;
}
/** A hedgehog's upturned snout, a porcupine's blunt one, an echidna's beak. */
const Face& FACE(std::string_view name) {
  static const Named<Face> all{
    {"hedgehog", {
      .skull = {0.064, 0.053, 0.06}, .at = {0.04, 0.03}, .cheek = {.at = {0.038, 0.01, 0.03}, .r = {0.038, 0.035, 0.037}}, .brow = 0.8, .base = 0.072, .long_ = 0.08,
      .muzzle = {{-0.34, 0.02, 0.043, 0.033, 0.034}, {0.22, 0.0125, 0.028, 0.0215, 0.0225}, {0.62, 0.0125, 0.0165, 0.014, 0.0145}, {1, 0.0185, 0.0105, 0.0105, 0.0105}},
      .jaw = {{-0.65, -0.008, 0.033, 0.018}, {0.2, -0.0135, 0.02, 0.0115}, {0.64, -0.0105, 0.011, 0.008}}, .lips = {-0.06, -0.003, 0.003},
      .eye = {0.0345, 0.0425, 0.0775}, .eyeR = 0.0148, .dir = {0.62, 0.06, 1}, .lid = 4, .slant = 8,
      .ear = {.at = {0.053, 0.062, 0}, .way = {0.7, 0.72, -0.06}, .len = 0.037, .wide = 0.036, .face = {0.5, 0, 1}}, .nose = {0.0205, 0.013, 0.004},
    }},
    {"porcupine", {
      .skull = {0.063, 0.054, 0.066}, .at = {0.04, 0.03}, .cheek = {.at = {0.036, 0.008, 0.036}, .r = {0.037, 0.036, 0.042}}, .brow = 0.8, .base = 0.074, .long_ = 0.056,
      .muzzle = {{-0.45, 0.021, 0.047, 0.035, 0.036}, {0.3, 0.0185, 0.0385, 0.032, 0.03}, {0.72, 0.0165, 0.0335, 0.0285, 0.0265}, {1, 0.0175, 0.0255, 0.021, 0.0195}},
      .jaw = {{-0.85, -0.009, 0.036, 0.019}, {0.2, -0.0155, 0.0265, 0.0135}, {0.78, -0.0165, 0.0185, 0.0105}}, .lips = {0.05, -0.006, -0.0085},
      .eye = {0.038, 0.047, 0.0825}, .eyeR = 0.012, .dir = {0.8, 0.04, 1}, .lid = 12, .slant = -2,
      .ear = {.at = {0.056, 0.05, 0.002}, .way = {0.8, 0.55, -0.2}, .len = 0.026, .wide = 0.026, .face = {0.6, 0, 1}}, .nose = {0.0275, 0.0165, 0.001},
    }},
    {"beak", {
      .skull = {0.054, 0.046, 0.055}, .at = {0.036, 0.028}, .cheek = {.at = {0.03, 0.012, 0.026}, .r = {0.032, 0.032, 0.035}}, .brow = 0.5, .base = 0.062, .long_ = 0.132,
      .muzzle = {{-0.2, 0.022, 0.036, 0.03, 0.031}, {0.14, 0.015, 0.019, 0.0175, 0.018}, {0.55, 0.0085, 0.0125, 0.0115, 0.0115}, {1, 0.003, 0.0105, 0.0098, 0.0098}},
      .jaw = {{0.3, 0.002, 0.012, 0.009}, {0.55, -0.0005, 0.0105, 0.0075}, {0.9, -0.005, 0.0085, 0.0062}}, .lips = {0.5, 0.0035, -0.0015},
      .eye = {0.0325, 0.0385, 0.068}, .eyeR = 0.0098, .dir = {0.85, 0.06, 1}, .lid = 8, .slant = 0,
      .ear = {.at = {0.045, 0.04, -0.01}, .way = {0.85, 0.5, -0.2}, .len = 0.014, .wide = 0.012, .face = {0.6, 0, 1}}, .nose = {0.007, 0.0098, 0},
    }},
  };
  const Face* f = all.find(name);
  return f ? *f : all.at("hedgehog");
}
const Build& made(const Traits& t) {
  static const Make make{.joints = [](const Traits&) { return JOINTS(); }, .face = [](const Traits& t) { return FACE(t.options["face"]); }, .big = 1.46};
  return build(t, make);
}
/** The bones that raise the spines: one in every part of the trunk, about its core. */
constexpr const char* QUILLS[] = {"Chest", "Body", "Loin", "Hips"};
/** The ball it rolls up into is there all the time, so much smaller than life, in its middle. */
constexpr double BALL = 40;
/** The spines' length; half as thick as the ball is without its spines, and with them. */
double spineLength(const Traits& t) { return 0.082 * t.body["spines"]; }
double core(const Traits& t) { return 0.194 * (0.55 + 0.45 * t.body["bulk"]); }
double outside(const Traits& t) { return core(t) + (t.options["spines"] == "quills" ? 0.13 * t.body["spines"] : spineLength(t) * 0.86); }

/** Where along a spine one colour ends and the next begins, with what the paint calls each. */
struct Ring { double to; std::string_view on; };
using Rings = List<Ring>;
struct SpineLook { int cols = 5; Opt<Vec3> bend; double fat = 0.3; };
/** A spine from its root, `r` thick, in the colours of what is at `at`. */
template <class F> void spine(Kit& k, const Vec3& root, const Vec3& dir, double len, double r, const Rings& rings, const F& skin, const Vec3& at, const SpineLook& o = {}) {
  const Vec3 up = abs(dir.y) > 0.9 ? Vec3(1, 0, 0) : Vec3(0, 1, 0);
  const auto wide = [&](double f) { return r * (f < o.fat ? lerp(0.72, 1, f / o.fat) : max(0.05, 1 - pow((f - o.fat) / (1 - o.fat), 1.35))); };
  double from = 0;
  for (size_t i = 0; i < rings.size(); i++) {
    const double to = rings[i].to;
    const bool last = i + 1 == rings.size();
    const int n = i == 0 && rings.size() < 3 ? 2 : 1;
    List<double> fs = filled(n + 1, [&](int j) { return lerp(from, to, j / double(n)); });
    if (last) fs.insert(fs.begin() + 1, lerp(from, 1, 0.55));
    const List<Vec3> line = mapped(fs, [&](double f) { return Vec3(root.clone().addScaledVector(dir, len * f).addScaledVector(o.bend ? *o.bend : up, o.bend ? len * f * f : 0)); });
    k.coat(rings[i].on, [&](Sink& sink) {
      sweep(sink, line, [&](double v) { return Girth(wide(lerp(from, to, v))); }, [&](const Vec3&, double v) { return skin(lerp(from, to, v)); }, {.cols = o.cols, .caps = last, .up = up});
    }, at);
    from = to;
  }
}
/** The spines: rows from the brow over the back to the tail, one between two of the row before, none in the face or under the skirt; and the ball. */
void spines(Kit& k, const Build& m) {
  const Traits& t = k.traits;
  const Str kind = k.opt("spines");
  const bool quills = kind == "quills", stout = kind == "stout";
  const QuadJoints& q = m.q;
  const double hs = m.hs, many = 1 / sqrt(clamp(k.detail, 0.35, 1.2)), g = (kind == "short" ? 0.0335 : stout ? 0.052 : 0.046) * many, R = (stout ? 0.0128 : quills ? 0.0088 : 0.0096) * (0.8 + 0.2 / many) * many, len = spineLength(t);
  const double by = k.j("Body")[1], w = k.b("bulk"), rx = 0.23 * w, ry = 0.22, rz = (q.head[1] - q.hips[1]) * 0.5 + 0.12;
  const Vec3 O(0, by - 0.01, lerp(q.hips[1], q.head[1], 0.44));
  const YZ tail = q.tail[0];
  const Rings plain = stout ? Rings{{0.5, "spine"}, {1, "tip"}} : Rings{{0.46, "spine"}, {1, "tip"}};
  const Rings dark{{0.6, "spine"}, {1, "tip"}}, banded{{0.2, "tip"}, {0.36, "spine"}, {0.52, "tip"}, {0.68, "spine"}, {1, "tip"}}, ball{{0.3, "tip"}, {0.45, "spine"}, {0.6, "tip"}, {0.74, "spine"}, {1, "tip"}};
  // where they begin: behind the ears over the brow, and down the flanks to the skirt
  const auto low = [&](double z) { return lerp(by - 0.105, by - 0.06, smoothstep(q.chest[1], q.chest[1] + 0.09, z)); };
  const double face = q.head[1] + (quills ? -0.03 : 0.022) * hs, brow = q.head[0] + 0.052 * hs;
  const int rows = int(round((PI * 0.98 * (rz + ry) * 0.5 * 1.08) / g));
  const auto pairs = mapped(QUILLS, [&](const char* b) { return std::pair<int, int>{k.skel.index[b], k.skel.index[Str("Quill") + b]}; });
  const auto lifted = [&](const Skin& s, double f) { Skin out = s; for (const auto& [a, b] : pairs) { out[b] += s[a] * f; out[a] = s[a] * (1 - f); } return out; };
  for (int i = 1; i <= rows; i++) {
    const double a = (i / double(rows)) * PI * 0.985;
    const int across = int(max(3.0, round((TAU * sin(a) * (rx + ry) * 0.5) / (g * 1.04))));
    for (int j = 0; j < across; j++) {
      const double h = hash(i * 13.1 + j * 7.7), b = ((j + (i % 2) * 0.5 + 0.22 * (h - 0.5)) / across) * TAU - PI, a1 = a + (0.25 * (hash(i * 3.3 + j) - 0.5) * g) / rz;
      if (cos(b) < -0.75) continue;
      const auto at = k.flesh.onto(Vec3(rx * sin(a1) * sin(b), ry * sin(a1) * cos(b), rz * cos(a1)).add(O));
      const Vec3 &p = at.p, &n = at.n;
      if (p.y < low(p.z) + 0.012 * sin(i * 2.1) || p.z > face || (p.z > q.head[1] - 0.055 * hs && p.y < brow) || (p.z < tail[1] + 0.03 && p.y < tail[0] + 0.05)) continue;
      // they lie back and down over the flanks, each a little its own way
      const double back = smoothstep(q.chest[1], q.hips[1] + 0.03, p.z);
      Vec3 d((h - 0.5) * 0.35, -0.5 * abs(n.x) + 0.2 * (hash(i + j * 3.7) - 0.5), -1);
      d.addScaledVector(n, -d.dot(n)).normalize();
      const Vec3 root = p.clone().addScaledVector(n, -0.006);
      const Skin s = k.skinAt(p);
      const auto skin = [&](double f) { return lifted(s, f * f * 0.35 + f * 0.65); };
      if (quills) {
        // short and dark over the shoulders, long and banded over the rump, and a crest of thin ones on the nape
        if (p.z > q.chest[1] + 0.01 && abs(p.x) < 0.06) {
          d.multiplyScalar(0.6).addScaledVector(n, 0.62).normalize();
          spine(k, root, d, 0.19 * (0.8 + 0.4 * h) * k.b("spines"), 0.0052, dark, skin, p, {.cols = 4, .bend = Vec3(0, -0.1, -0.35)});
          continue;
        }
        const double L = lerp(0.1, 0.3, back) * (0.85 + 0.3 * h) * k.b("spines") * lerp(1, 0.55, smoothstep(0.35, 0.95, abs(n.x)) * (1 - 0.4 * back));
        d.multiplyScalar(lerp(0.86, 0.8, back)).addScaledVector(n, lerp(0.34, 0.44, back)).normalize();
        spine(k, root, d, L, R * lerp(0.75, 1.1, back), back > 0.25 ? banded : dark, skin, p, {.cols = back > 0.25 ? 5 : 4, .fat = 0.55});
      } else {
        const double rise = stout ? 0.62 : 0.56;
        d.multiplyScalar(1 - rise).addScaledVector(n, rise).normalize();
        spine(k, root, d, len * (0.86 + 0.28 * h) * (stout ? 1.15 : 1) * lerp(0.74, 1, smoothstep(q.head[1], q.chest[1], p.z)), R, plain, skin, p);
      }
    }
  }
  // the ball: its spines go every way, one like the next
  const Vec3 c = v3(k.j("Ball"));
  const double r0 = core(t), over = outside(t) - r0 + 0.012;
  const int n = int(round((4 * PI * r0 * r0) / (g * g * (quills ? 0.8 : 1.02))));
  const Skin skin = k.on("Ball");
  k.bead("pelt", c, r0 / BALL, skin, {.rows = 14, .cols = 20});
  for (int i = 0; i < n; i++) {
    const double y = 1 - (2 * (i + 0.5)) / n, a = i * 2.399963, s = sqrt(1 - y * y), h = hash(i * 1.9), L = over * (0.94 + 0.1 * h);
    const Vec3 u(s * cos(a), y, s * sin(a)), d = Vec3(hash(i * 3.1) - 0.5, hash(i * 5.3) - 0.5, hash(i * 7.9) - 0.5).multiplyScalar(0.55).add(u).normalize();
    const Vec3 at = k.flesh.onto(c.clone().addScaledVector(u, 0.2)).p;
    spine(k, u.clone().multiplyScalar((r0 - 0.012) / BALL).add(c), d, L / BALL, (R * 1.12) / BALL, quills ? ball : plain, [&](double) { return skin; }, at);
  }
}

// ---- the four a species is made of -----------------------------------------------------------------------------------------------------------------
Skel skeleton(const Traits& t) {
  Skel s = bones(made(t));
  for (const Str b : QUILLS) { const V3 at = s.j(b); s.bone("Quill" + b, b, {0, at[1] - 0.02, at[2]}); }
  return s.bone("Ball", "Body", s.j("Body"));
}

void flesh(Kit& k) {
  const bool beak = k.opt("face") == "beak";
  body(k, made(k.traits), {
    .bands = {{"Hips", -0.108, 0.0, 0.075, 0.08}, {"Hips", -0.05, 0.1, 0.105, 0.152}, {"Loin", 0, 0.138, 0.148, 0.192}, {"Body", 0.01, 0.144, 0.15, 0.2}, {"Chest", 0, 0.128, 0.138, 0.178}, {"Chest", 0.075, 0.075, 0.1, 0.12}},
    .neck = {{{0.1, 0.075, 0.08}, {0.082, 0.062, 0.068}, {0.06, 0.05, 0.05}}},
    .fat = 0.006,
    .leg = 0.96,
    .muscle = 0.92,
    .paw = k.b("paws") * (beak ? 1.05 : 0.92),
    .tail = [](double f) { return lerp(0.02, 0.008, f); },
    .cell = 0.0115,
  });
}

void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  if (p.on == "spine") { p.set(c["spine"]); return; }
  if (p.on == "tip") { p.set(c["tip"]); return; }
  const Build& m = made(t);
  const QuadJoints& q = m.q;
  const Str &pat = t.pattern, &kind = t.options["face"];
  const V3 o = m.h(0, 0, 0), &E = m.F.eye;
  const double hy = o[1], hz = o[2], hs = m.hs, X = abs(p.x) / hs, Y = (p.y - hy) / hs, Z = (p.z - hz) / hs;
  const RGB &coat = c["coat"], &dark = c["dark"], &light = c["light"];
  const bool leg = p.part == "foreleg" || p.part == "hindleg", paw = p.part == "paw", muz = p.part == "muzzle" || p.part == "jaw", face = p.part == "head" || p.part == "cheek" || muz, trunk = p.part == "trunk" || p.part == "neck";
  const double n = noise(p.x, p.y, p.z, 0.045, t.seed) - 0.5, j = face ? 0 : jag(p, 0.05, t.seed), ring = fringe(p, 9, t.seed), pen = strokes(p, 0.03, 0.0085, 0.7, 3), far = (Z - m.F.base) / m.long_;
  // the skin under the spines is dark, and so are the gaps between them
  const double under = trunk ? 1 - edge(p.y, q.body[0] - 0.088 + 0.02 * j, 0.012) : 1;
  p.set(coat).mix(light, 0.35 * pen).mix(dark, 0.35 * edge(n, 0.1, 0.05));
  if (trunk) p.mix(light, 0.35 * p.under(-50 + 20 * j, 10)).mix(c["spine"], 0.92 * (1 - under));
  if (leg || paw) p.mix(c["paws"], leg ? 0.8 * edge(1 - p.y / q.fore.elbow[0] + 0.12 * ring, 0.3, 0.1) : 1);
  if (face) {
    const auto line = [&](const List<V3>& l) { return p.from(mapped(l, [&](const V3& a) { return V3{a[0] * hs, hy + a[1] * hs, hz + a[2] * hs}; }), true) / hs; };
    p.set(coat).mix(light, 0.3 * pen);
    if (pat == "masked") {
      // a pale brow over a dark mask that runs from the eyes to the nose, pale cheeks
      const double mask = max(1 - edge(line({{E[0] + 0.004, E[1] - 0.004, E[2] - 0.004}, {E[0] - 0.012, E[1] - 0.012, E[2] + 0.012}, {0.008, 0.024, m.z(0.9)}}) + 0.002 * ring, lerp(0.019, 0.011, clamp(far, 0, 1)), 0.005), muz ? 0.8 * edge(far, 0.28, 0.12) * edge(Y, 0.006, 0.006) : 0);
      p.mix(light, 0.85 * edge(Y, E[1] + 0.012 + 0.0025 * ring, 0.005)).mix(light, 0.7 * (1 - edge(Y + 0.1 * X, 0.012 + 0.0025 * ring, 0.005))).mix(dark, 0.85 * mask);
    } else if (pat == "pale") {
      p.mix(light, 0.6).mix(c["tan"], 0.5 * (1 - edge(line({E, {0.012, 0.02, m.z(0.8)}}), 0.014, 0.008)));
    } else {
      const bool beak = kind == "beak";
      p.mix(dark, 0.55 * edge(Y, 0.03, 0.02)).mix(dark, muz ? edge(far, beak ? -0.05 : 0.5, 0.15) * (beak ? 0.95 : 0.6) : 0).mix(light, kind == "porcupine" ? 0.7 * (1 - edge(abs(far - 0.25) + 0.06 * ring, 0.14, 0.04)) * edge(Y, -0.004, 0.01) : 0);
    }
  }
  if (p.on == "ear") p.set(coat).mix(dark, 0.3);
  if (p.on == "earIn") p.set(c["earIn"]);
  if (paw && p.ny < -0.5) p.set(c["paws"]).tone(0.85);
  if (face && p.on.empty() && p.cut.empty()) p.mix(c["nose"], 0.85 * (1 - edge(lipLine(p, m), 0.0022, 0.0016)));
  combed(p, m);
}

/** Half as thick as the ball of this one is: kept by its skeleton, for `roll`. */
struct Rolled { double r; };

void parts(Kit& k) {
  const Build& m = made(k.traits);
  const Str kind = k.opt("face");
  const bool beak = kind == "beak";
  const double sk = k.b("brush"), u = 0.96 * k.b("paws") * (beak ? 1.05 : 0.92);
  faceParts(k, m, {.pupil = 0.72, .fang = kind == "hedgehog" ? 0.55 : 0, .whiskers = beak ? 0 : kind == "porcupine" ? 1 : 0.6, .glint = 0.36});
  claws(k, u, 0.016 * k.b("claws"), {.fore = beak ? 1.3 : 1, .thick = beak ? 0.0062 : 0.0036});
  // the skirt, from under the last row of spines down over the tops of the legs
  const double by = k.j("Body")[1], front = m.q.chest[1] + 0.03;
  if (sk > 0) k.shag([&](const ShagAt& q) {
    if ((q.part == "trunk" || q.part == "neck") && (q.y < by - 0.04 || (q.z > front && q.n.z > 0.25)) && q.n.y > -0.75) return 1.0;
    return (q.part == "foreleg" || q.part == "hindleg") && q.y > 0.13 ? 0.9 : 0.0;
  }, {.len = 0.062 * (0.1 + 0.9 * sk), .wide = 0.0165 * (0.9 + 0.1 * sk), .thick = 0.32, .points = 4, .belly = 0.4, .gap = 0.029, .rise = 0.16, .way = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.15, -1, -0.5); }, .vary = 0.5});
  fur(k, m, {.fur = 0.6 * min(1.0, sk), .cheeks = beak ? 0 : 0.8, .back = 0});
  spines(k, m);
  remember(k);
  k.skel.kept.set(Rolled{outside(k.traits)});
}

// ---- its own ways ------------------------------------------------------------------------------------------------------------------------------------
using A = ClipContext;

/** The spines raised, `k` of the way. */
void bristle(APose& p, double k) {
  if (!p.skel.has("QuillBody")) return;
  struct Raised { const char* bone; double x; };
  for (const Raised& b : {Raised{"QuillChest", -9}, Raised{"QuillBody", -11}, Raised{"QuillLoin", -13}, Raised{"QuillHips", -16}}) {
    p.turn(b.bone, b.x * k);
    p.scales.set(b.bone, V3{1 + 0.09 * k, 1 + 0.09 * k, 1 + 0.05 * k});
  }
}
/** Rolled up into a ball, `k` of the way: it ducks, the nose goes to the belly and the legs in, and the spines close over them. */
void roll(APose& p, const A& a, double k) {
  const Rolled* round = p.skel.kept.find<Rolled>();
  const double duck = smoothstep(0, 0.45, k), shut = smoothstep(0.3, 0.8, k), full = smoothstep(0.42, 0.86, k), hop = hold(k, 0.1, 0.34, 0.42, 0.72), R = round ? round->r : 0.25, body = p.skel.j("Body")[1];
  // (a little hop: a snout as long as this has to pass under a chin as low as that)
  p.up += 17 * hop;
  p.y += 0.42 * hop;
  p.leg("*", {.up = 0.12 * hop});
  p.spine({.arch = 34 * duck + 34 * shut});
  p.hips(38 * shut);
  p.neck({.up = -34 * duck - 40 * shut}).head({.up = -26 * duck - 50 * shut});
  p.jaw(-4 * shut);
  p.leg("*", {.splay = 0, .free = shut});
  p.leg("F", {.joints = {-30, 80, -60, -40}}).leg("H", {.joints = {60, -90, 60, 40}});
  p.tail({.up = -40 * duck, .curl = -60 * duck});
  p.y += lerp(-0.1 * duck, (R - body) / a.L, shut);
  // (what the ball closes over is drawn in under its spines)
  const auto all = [](double s) { return V3{s, s, s}; };
  const V3 chest = all(1 - 0.5 * shut), loin = all(1 - 0.43 * shut), limb = all(1 - 0.42 * shut);
  p.scales.set("Chest", chest).set("Loin", loin).set("Neck1", limb);
  for (const Str side : {"Left", "Right"}) p.scales.set(side + "UpperArm", limb).set(side + "Thigh", limb);
  p.scales.set("Ball", all(max(0.001, full) * BALL));
  bristle(p, duck);
}
/** One of the plan's clips with its spines up, as much as `k` says. */
AnimalClip raised(std::string_view name, Fn<double(double t)> k) {
  const AnimalClip& plan = QUADRUPED()[name];
  return plan.with({.fn = [first = plan.fn, k](APose& p, double t, double u, const A& a) { first(p, t, u, a); bristle(p, k(t)); }});
}

OwnClips clips() {
  OwnClips all{
    {"RollUp", clip("Roll up", "tricks", 1.1, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      roll(p, a, ramp(t, 0.05, 0.85));
      p.blink(ramp(t, 0.1, 0.25));
      p.roll += 4 * ring(t - 0.8, 3, 0.3) * ramp(t, 0.8, 0.85) * (1 - ramp(t, 1, 1.1));
      tidy(p, a);
    }, {.into = "Rolled", .marks = {{"shut", 0.75}}})},
    {"Rolled", clip("Rolled up", "tricks", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      roll(p, a, 1);
      // it breathes, and once in a while it shakes itself tight
      const double b = BALL * (1 + 0.018 * wave(u * 2) + 0.03 * hold(t, 2.5, 2.6, 2.7, 3));
      p.scales.set("Ball", V3{b, b, b});
      p.roll += 2.2 * wave(u) + 2 * hold(t, 2.5, 2.6, 2.7, 3) * wave(t * 7);
      p.blink(1);
    })},
    {"Unroll", clip("Unroll", "tricks", 1.7, false, [](APose& p, double t, double, const A& a) {
      // a crack at first, and a nose in it; then the rest
      const double k = 1 - keys(t, {{0, 0}, {0.35, 0.36}, {0.8, 0.4}, {1.5, 1}, {1.7, 1}});
      carried(p, a);
      roll(p, a, k);
      p.head({.up = 5 * hold(t, 0.5, 0.7, 1, 1.3) * wave(t * 4), .left = 9 * hold(t, 0.4, 0.6, 0.9, 1.2) * wave(t * 1.6)});
      p.blink(1 - ramp(t, 0.7, 0.9));
      tidy(p, a);
    }, {.into = "Idle"})},
    // (once round is as far as the ball is round: 11.6 leg lengths)
    {"RollAlong", clip("Roll along", "tricks", 0.95, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      roll(p, a, 1);
      p.up -= 360 * u;
      p.blink(1);
      tidy(p, a);
    }, {.tempo = false, .speed = 12.2})},
    {"Bristle", clip("Bristle", "tricks", 1.8, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // it hisses and jerks at whoever it is, brow first
      const double k = keys(t, {{0, 0}, {0.16, 1.15}, {0.3, 1}, {1.3, 1}, {1.7, 0}}), j = hold(t, 0.5, 0.56, 0.6, 0.72) + hold(t, 0.95, 1.01, 1.05, 1.17);
      bristle(p, k + 0.35 * j);
      p.y -= 0.1 * k - 0.24 * j;
      p.up -= 2 * k - 4 * j;
      p.leg("*", {.up = 0.1 * j});
      p.spine({.arch = 18 * k});
      p.neck({.up = -13 * k}).head({.up = -8 * k});
      p.jaw(5 * j);
      p.ears({.back = 26 * k});
      p.blink(0.6 * k);
    }, {.marks = {{"jab", 0.56}}})},
    {"Snuffle", clip("Snuffle along", "tricks", "stalk", true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      stride(p, a.gaits["stalk"], u);
      p.muzzle = {.k = 1, .y = 0.1 + 0.05 * wave(u * 2), .pitch = -26};
      p.neck({.left = 15 * wave(u)}).head({.up = 3 * wave(u * 9), .left = 9 * wave(u + 0.07), .tilt = 5 * wave(u + 0.2)});
      p.ears({.back = 5 * wave(u * 2)});
      p.breathe(u * 4, 0.5);
      p.blink(0.8 * hold(u, 0.34, 0.42, 0.46, 0.58));
    })},
    {"OnItsBack", clip("On its back", "tricks", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // it rocks on its spines and has not quite worked out how to get up
      p.roll += 180 + 13 * wave(u) + 4 * wave(u * 3);
      p.lie = 1;
      p.sink = -0.24;
      bristle(p, -0.7);
      p.spine({.arch = 16});
      p.neck({.up = -24 + 6 * wave(u * 2), .left = 12 * wave(u + 0.2)}).head({.up = -10, .left = 10 * wave(u + 0.1)});
      struct Foot { const char* id; bool fore; double at; };
      for (const Foot& f : {Foot{"FL", true, 0}, Foot{"HR", false, 0.3}, Foot{"FR", true, 0.5}, Foot{"HL", false, 0.8}}) {
        const double w = wave(t * 1.5 + f.at), v = wave(t * 1.5 + f.at + 0.2);
        p.leg(f.id, {.splay = 12, .free = 1, .joints = f.fore ? List<double>{10 + 24 * w, 14 + 14 * v, -16, -24} : List<double>{8 + 22 * w, -12 - 14 * v, 14, 10}});
      }
      p.tail({.wave = 10, .at = t});
      p.blink(blinks(t, 0.8, 1.05, 2.9));
    })},
  };
  all.take(CURLED());
  all.take({
    {"Jump", JUMP()},
    {"Dig", DIG()},
    {"Rattle", clip("Rattle", "tricks", 2, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // tail to the enemy: quills up and shaking, and a hind foot that stamps
      const double s = wave(t * 9), st = pow(max(0.0, wave(u * 3)), 2);
      bristle(p, 1.25);
      for (const char* b : {"QuillLoin", "QuillHips", "QuillBody"}) p.turn(b, 1.6 * wave(t * 9 + 0.2), 2.6 * s);
      p.up -= 7;
      p.y -= 0.05;
      p.hips(-8, 5 * wave(u), 1.2 * s);
      p.leg(int(floor(u * 3)) % 2 ? "HL" : "HR", {.up = 0.16 * st});
      p.tail({.up = 30, .left = 12 * s});
      p.neck({.up = -8, .left = 24 * wave(u)}).head({.up = -4, .left = 16 * wave(u)});
      p.ears({.back = 22});
      p.blink(blinks(t, 0.9));
    })},
    {"Call", clip("Huff and squeak", "voice", 1.7, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // four puffs and a squeak
      double puff = 0;
      for (double at : {0.15, 0.4, 0.65, 0.9}) puff += hold(t, at, at + 0.05, at + 0.07, at + 0.2);
      const double k = hold(t, 1.05, 1.18, 1.35, 1.6);
      bristle(p, 0.5 * puff);
      p.up += 3 * k;
      p.y += 0.05 * puff;
      p.spine({.arch = 10 * puff - 6 * k});
      p.neck({.up = -4 * puff + 16 * k}).head({.up = -6 * puff + 14 * k});
      p.jaw(4 * puff + 20 * k);
      p.ears({.back = 12 * k});
      p.blink(0.6 * k + 0.2 * puff);
    }, {.marks = {{"call", 1.1}}})},
    // (it falls on its side over an arm as thick as itself)
    {"Die", QUADRUPED()["Die"].with({.fn = [](APose& p, double t, double u, const A& a) {
      QUADRUPED()["Die"].fn(p, t, u, a);
      p.y += 0.08 * hold(t, 0, 0.35, 0.5, 0.9);
    }})},
    {"Alert", raised("Alert", [](double) { return 0.35; })},
    {"Scared", raised("Scared", [](double t) { return 1 + 0.06 * wave(t * 6); })},
    {"Threaten", raised("Threaten", [](double t) { return 1.1 + 0.08 * wave(t * 5); })},
    {"Hurt", raised("Hurt", [](double t) { return hold(t, 0, 0.08, 0.4, 0.75); })},
    {"Attack", clip("Jab with its spines", "fight", 0.95, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // down, and up and ahead with the brow lowered
      const double w = hold(t, 0, 0.24, 0.27, 0.42), v = clamp((t - 0.3) / 0.3, 0, 1), h = 4 * v * (1 - v), s = hold(t, 0.28, 0.44, 0.52, 0.92);
      bristle(p, hold(t, 0.05, 0.25, 0.6, 0.95) * 1.2);
      p.y += -0.2 * w + 0.3 * h - 0.08 * hold(t, 0.56, 0.64, 0.68, 0.9);
      p.z += -0.1 * w + 0.32 * s;
      p.leg("*", {.up = 0.24 * h, .ahead = 0.32 * s});
      p.spine({.arch = 22 * max(w, s)});
      p.neck({.up = -30 * max(w, s)}).head({.up = -20 * s});
      p.ears({.back = 30 * s});
      p.blink(0.7 * s);
      tidy(p, a);
    }, {.marks = {{"bite", 0.45}}})},
  });
  return all;
}

// ---- what it wears, or has stuck on it ---------------------------------------------------------------------------------------------------------------
/** A place among the tips of the spines: so many degrees to the left of the middle of the back, so far ahead. */
RingPoint ontop(Kit& k, double deg, double z, double high = 1) {
  const V3 b = k.j("Body");
  const double a = (deg * PI) / 180, up = high * (k.opt("spines") == "quills" ? 0.055 : spineLength(k.traits) * 0.62);
  const auto o = k.flesh.onto(Vec3(0.24 * sin(a) * k.b("bulk"), b[1] + 0.24 * cos(a), b[2] + z), true);
  return {o.p.clone().addScaledVector(o.n, up), o.n};
}
/** A lobed leaf with its veins and its stalk, lying at a place and turned so far round; curled a little, as they are when they are dry. */
void leaf(Kit& k, std::string_view ch, const RingPoint& at, double len, double turn, const Skin& skin, std::string_view vein) {
  const Mat4 m = frameAt(at.p, at.n).multiply(Mat4().makeRotationY(turn)).multiply(Mat4().makeRotationX(-0.12));
  const double R = len * 0.5;
  const auto curled = [&](double x, double z) { return R * 0.32 * ((x * x) / (R * R)) + R * 0.14 * sin((z / R) * 2.4); };
  // (the point is ahead: five lobes on either side of it, the stalk behind)
  const auto outline = [&](double a) { const double b = abs(mod(a - PI / 2 + PI * 3, TAU) - PI), f = b / PI; return R * lerp(1.12, 0.82, f) * lerp(0.62, 1, pow(abs(cos(f * PI * 3.5)), 0.7)) * (0.74 + 0.26 * abs(cos(b))) * (f > 0.93 ? 0.7 : 1); };
  plate(k, ch, m, outline, R * 0.035, skin, {.cols = 44, .wave = [&](const Vec3& p) { return curled(p.x, p.z); }});
  const auto P = [&](double x, double z) { return in(m, x * R, curled(x * R, z * R) + R * 0.05, z * R); };
  k.cord(vein, {P(0, -1.25), P(0, -0.7), P(0, 0), P(0, 0.92)}, Girth(R * 0.05, R * 0.02), skin, {.cols = 4});
  for (int g : {1, -1}) for (const V3& v : {V3{-0.35, 0.5, -0.12}, V3{0.05, 0.52, 0.42}, V3{0.42, 0.28, 0.76}}) {
    const double z = v[0], x = v[1], e = v[2];
    k.cord(vein, {P(0, z), P(g * x * 0.55, lerp(z, e, 0.45)), P(g * x, e)}, Girth(R * 0.03, R * 0.014), skin, {.cols = 4});
  }
}

void apple(Kit& k) {
  const Skin s = k.on("Body");
  const double r = 0.068;
  const RingPoint o = ontop(k, 9, 0.0);
  const Vec3 up = o.n.clone().add(Vec3(0.25, 0.3, -0.5)).normalize();
  const Mat4 m = frameAt(o.p.clone().addScaledVector(o.n, r * 0.62), up);
  turned(k, "skin", m, sized({{0.001, -0.74}, {0.16, -0.86}, {0.42, -0.86}, {0.74, -0.58}, {0.96, -0.1}, {1.0, 0.22}, {0.86, 0.6}, {0.56, 0.8}, {0.28, 0.76}, {0.1, 0.6}, {0.001, 0.52}}, r), s, 24, [&](Vec3& q, double a) { const double f = 1 + 0.03 * cos(a * 5) * clamp(-q.y / r + 0.3, 0, 1); q.x *= f; q.z *= f; });
  k.cord("stem", {in(m, 0, 0.5 * r, 0), in(m, 0.03 * r, 0.8 * r, 0.02 * r), in(m, 0.14 * r, 1.12 * r, 0.06 * r)}, Girth(r * 0.05, r * 0.085), s, {.cols = 6});
  k.lock(in(m, 0.04 * r, 0.82 * r, 0), Vec3(-0.8, 0.42, 0.45).transformDirection(m), {.len = r * 1.15, .wide = r * 0.3, .thick = 0.22, .droop = 0.3, .flat = Vec3(0.3, 1, 0.2).transformDirection(m), .skin = s, .points = 5, .sink = "leaf", .belly = 0.45});
  // the leaf it lay on came along
  leaf(k, "leaf", ontop(k, 42, -0.02, 1.25), 0.13, 0.6, s, "stem");
}

void leaves(Kit& k) {
  const Skin s = k.on("Body");
  struct Fallen { double deg, z, len, turn; const char* ch; };
  static const Fallen heap[] = {{8, 0.085, 0.13, 0.5, "orange"}, {-34, 0.02, 0.13, -0.9, "red"}, {38, 0.0, 0.145, 2.2, "gold"}, {-6, -0.09, 0.125, 3.6, "red"}, {-60, -0.08, 0.125, 1.3, "gold"}, {64, 0.08, 0.115, -0.5, "red"}, {58, -0.115, 0.125, 4.4, "orange"}, {-66, 0.075, 0.11, 2.7, "orange"}};
  for (const Fallen& f : heap) leaf(k, f.ch, ontop(k, f.deg, f.z, 1.2 + 0.12 * sin(f.turn * 3)), f.len, f.turn, s, "vein");
}

void scarf(Kit& k) {
  // (on one that rolls up it slips under the spines at the nape, and goes in with the neck)
  const Anchor& a = k.need("neck");
  const double r = a.r;
  const bool rigid = k.skel.has("Ball");
  const Skin nape = k.on("Neck1");
  StrapOptions look{.wide = r * (rigid ? 0.36 : 0.52), .thick = r * 0.2, .round = true, .skin = k.skinAt};
  if (rigid) look.skin = [&](const Vec3&) { return nape; };
  const List<RingPoint> round_ = k.strap("wool", a.at, rigid ? Vec3(0, 0.62, 1) : a.ahead, look);
  const RingPoint& knot = round_[int(round(round_.size() * 0.42))];
  const Skin sk = rigid ? nape : k.skinAt(knot.p);
  const Vec3 c = knot.p.clone().addScaledVector(knot.n, r * 0.12);
  const Mat4 km = frameAt(c, knot.n, UP);
  pad(k, "wool", km, {r * 0.23, r * 0.17, r * 0.26}, sk, 0.3);
  k.cord("stripe", filled(9, [&](int i) { const double b = (i / 8.0 - 0.5) * 2.4; return in(km, sin(b) * r * 0.25, cos(b) * r * 0.18, 0); }), r * 0.035, sk, {.cols = 5});
  // two ends hang over the chest, one shorter
  struct End { double side, len; };
  for (const End& end : {End{1, 1.05}, End{-0.7, 0.78}}) {
    const auto at = [&](double f) {
      const Vec3 q = c.clone().add(Vec3(end.side * r * (0.1 + 0.34 * f), -end.len * r * f, r * 0.05));
      const auto o = k.flesh.onto(q);
      return Vec3(q.x, q.y, max(q.z, o.p.z + o.n.z * r * 0.14 + r * 0.02));
    };
    constexpr double bits = 6;
    const double t = r * 0.055;
    const auto w = [&](double f) { return r * (0.13 + 0.09 * min(1.0, f * 3)); };
    const auto skin = [&](const Vec3&, double f) { return rigid ? nape : k.trunkAt(at(f)); };
    for (int i = 0; i < bits; i++) {
      const List<Vec3> line = mapped(List<double>{0, 0.34, 0.67, 1}, [&](double v) { return at((i + v) / bits); });
      sweep(k.sink(i % 2 ? "stripe" : "wool"), line, [&](double v) { return Girth(w((i + v) / bits), t * (i % 2 ? 0.94 : 1)); }, skin, {.cols = 8, .caps = true, .up = {1, 0, 0}});
    }
    const Vec3 e = at(1), d = e.clone().sub(at(0.85)).normalize();
    const Skin s = rigid ? nape : k.trunkAt(e);
    for (int i = 0; i < 6; i++) {
      const double x = i / 5.0 - 0.5;
      k.cord(i % 2 ? "stripe" : "wool", {e.clone().add(Vec3(x * 1.75 * w(1), 0, 0)), e.clone().add(Vec3(x * 2.1 * w(1), 0, 0)).addScaledVector(d, r * (0.17 + 0.04 * hash(i)))}, Girth(r * 0.028, r * 0.02), s, {.cols = 4});
    }
  }
}

void nightcap(Kit& k) {
  const HatPlace c = crown(k);
  const double r = c.r;
  const Mat4 m = c.at(0, -0.02, 0.02);
  const auto P = [&](double x, double y, double z) { return in(m, x * r, y * r, z * r); };
  // a cone that stands up a little, tips over to the left and hangs down beside the ear
  const Curve line = curve({P(0, 0, 0), P(0.02, 0.38, -0.06), P(0.18, 0.82, -0.16), P(0.6, 1.12, -0.2), P(1.08, 0.98, -0.1), P(1.36, 0.5, 0.02), P(1.42, 0.02, 0.08)});
  constexpr double bits = 9;
  const auto wide = [&](double f) { return Girth(r * (0.86 * pow(1 - f, 0.8) * (1 + 0.05 * sin(f * 26)) + 0.07)); };
  for (int i = 0; i < bits; i++) {
    const List<Vec3> way = mapped(List<double>{0, 0.33, 0.67, 1}, [&](double v) { return line((i + v) / bits); });
    sweep(k.sink(i % 2 ? "stripe" : "flannel"), way, [&](double v) { return wide((i + v) / bits); }, c.skin, {.cols = k.n(18), .caps = true, .up = {0, 0, 1}});
  }
  sweep(k.sink("brim"), filled(28, [&](int i) { const double a = (i / 28.0) * TAU; return P(cos(a) * 0.93, 0.0, sin(a) * 0.95); }), Girth(r * 0.145), c.skin, {.closed = true, .cols = 10});
  for (int i = 0; i < 28; i++) {
    const double a = (i / 28.0) * TAU;
    const auto rib = [&](double e, double y) { return P(cos(a) * (0.93 + e), y, sin(a) * (0.95 + e)); };
    k.cord("stripe", {rib(0.075, 0.13), rib(0.15, 0), rib(0.075, -0.13)}, r * 0.016, c.skin, {.cols = 4});
  }
  const Vec3 e = line(1);
  k.bead("tassel", e, r * 0.13, c.skin, {.rows = 7, .cols = 10});
  for (int i = 0; i < 9; i++) {
    const double a = i * 2.4, q = sqrt((i + 0.5) / 9);
    k.lock(e.clone().add(Vec3(cos(a) * q * r * 0.07, -r * 0.05, sin(a) * q * r * 0.07)), Vec3(cos(a) * q * 0.35, -1, sin(a) * q * 0.35), {.len = r * 0.42, .wide = r * 0.055, .thick = 0.8, .skin = c.skin, .points = 3, .sink = "tassel", .belly = 0.6});
  }
}

void acorn(Kit& k) {
  const HatPlace c = crown(k);
  const double r = c.r;
  const Mat4 m = c.at(0, 0.0, 0.03);
  const auto wide = [&](double y) { return r * 1.02 * sqrt(max(0.0, 1 - pow(clamp((y + 0.12) / 0.8, 0, 1), 2))); };
  List<V2> prof = mapped(List<double>{-0.14, 0, 0.2, 0.4, 0.55, 0.64}, [&](double y) { return V2{wide(y), y * r}; });
  prof.push_back({0.001, 0.68 * r});
  turned(k, "cup", m, prof, c.skin, 28);
  hoop(k, "rim", moved(m, 0, -r * 0.14, 0), r * 1.0, r * 0.07, c.skin);
  // scales in rows, one between two of the row before
  for (int i = 0; i < 5; i++) {
    const double y = 0.5 - 0.135 * i;
    const int n = int(round(9 + 3.2 * i));
    for (int j = 0; j < n; j++) {
      const double a = ((j + (i % 2) / 2.0) / n) * TAU, q = wide(y) * 0.99;
      Vec3 d = i < 2 ? Vec3(cos(a), -0.55 - 0.3 * i, sin(a)) : Vec3(cos(a) * (0.15 + 0.3 * y), -1, sin(a) * (0.15 + 0.3 * y));
      k.lock(in(m, cos(a) * q, y * r, sin(a) * q), d.transformDirection(m), {.len = r * 0.24, .wide = r * 0.115, .thick = 0.4, .flat = Vec3(cos(a), 0.4, sin(a)).transformDirection(m), .skin = c.skin, .points = 3, .sink = "scale", .belly = 0.4});
    }
  }
  k.cord("rim", {in(m, 0, 0.62 * r, 0), in(m, 0.02 * r, 0.85 * r, -0.02 * r), in(m, 0.12 * r, 1.08 * r, -0.1 * r)}, Girth(r * 0.075, r * 0.1), c.skin, {.cols = 7});
  leaf(k, "leaf", {in(m, -r * 0.12, r * 0.72, 0), Vec3(-0.35, 1, 0.25).normalize()}, r * 1.05, 2.5, c.skin, "rim");
}

void specs(Kit& k) {
  const Build& m = made(k.traits);
  const Face& F = m.F;
  const double hs = m.hs, R = max(F.eyeR * hs * 1.35, 0.021 * hs), eye = k.j("LeftEye")[1];
  const Skin s = k.on("Head");
  const auto top = [&](double f) {
    const auto on = k.flesh.hit({0, m.h(0, F.at[0], 0)[1] - 0.012, m.h(0, 0, m.z(f))[2]}, {0, 1, 0}, 0.3, true);
    return on ? *on : v3(m.h(0, F.muzzle[1].up + F.muzzle[1].over, m.z(f)));
  };
  // as far up the nose as they can sit and still be under the eyes
  double seat = 0.66;
  for (double f : {0.3, 0.38, 0.46, 0.54, 0.62}) if (top(f).y < eye + R * 0.2) { seat = f; break; }
  const Vec3 mid = top(seat), tilt = Vec3(0, 0.22, 1).normalize();
  const double w = R * 1.22, y = mid.y - R * 0.3;
  k.sides([&](int g) {
    const Vec3 c(g * w, y, mid.z + R * 0.1);
    const Mat4 f = frameAt(c, tilt.clone().add(Vec3(g * 0.16, 0, 0)).normalize(), UP);
    hoop(k, "wire", f, R, R * 0.075, s);
    turned(k, "lens", f, {{R * 0.98, -R * 0.02}, {R * 0.6, R * 0.06}, {0.001, R * 0.09}}, s, 18);
    // the arms go back over the cheeks to the ears
    const V3& e = F.ear.at;
    const auto side = [&](double x, double yy, double zz) { const auto o = k.flesh.onto(m.h(g * x, yy, zz), true); return Vec3(o.p.clone().addScaledVector(o.n, R * 0.09)); };
    const Vec3 by = side(F.skull[0] * 1.02, F.eye[1] + 0.012, F.eye[2] - 0.026);
    const Vec3 on = side(F.skull[0] * 1.05, lerp(F.eye[1] + 0.01, e[1], 0.5), F.at[1] + 0.02);
    const Vec3 ear = side(e[0], e[1] - 0.02, e[2] - 0.012);
    k.cord("wire", {c.clone().add(Vec3(g * R * 0.98, R * 0.12, 0)), by, on, ear}, R * 0.065, s, {.cols = 5});
  });
  k.cord("wire", {{-w + R * 0.8, y + R * 0.55, mid.z + R * 0.16}, {0, mid.y + R * 0.12, mid.z + R * 0.12}, {w - R * 0.8, y + R * 0.55, mid.z + R * 0.16}}, R * 0.075, s, {.cols = 6});
}

List<WearDef> wardrobe() {
  return {
    {.id = "hedgehog-apple", .label = "Apple", .about = "Stuck on the spines, for later. How it got there is nobody's business.", .slot = "back",
     .channels = {{"skin", {"plastic", "#c8352b"}}, {"stem", {"straw", "#5b3d25"}}, {"leaf", {"felt", "#5f8f3a"}}}, .for_ = {"hedgehog"}, .build = apple},
    {.id = "hedgehog-leaves", .label = "Autumn leaves", .about = "It went through the heap, and the heap came with it.", .slot = "back",
     .channels = {{"red", {"felt", "#b8432a"}}, {"orange", {"felt", "#d9822b"}}, {"gold", {"felt", "#dcb045"}}, {"vein", {"straw", "#6b4226"}}}, .for_ = {"hedgehog"}, .build = leaves},
    {.id = "hedgehog-scarf", .label = "Scarf", .about = "Knitted in stripes on two matches, with fringes. It is the only warm thing it can get into.", .slot = "neck",
     .channels = {{"wool", {"knit", "#b23a34"}}, {"stripe", {"knit", "#f0dfb8"}}}, .for_ = {"hedgehog", "raccoon", "badger"}, .build = scarf},
    {.id = "hedgehog-nightcap", .label = "Nightcap", .about = "Striped flannel with a tassel, for sleeping from November to March.", .slot = "head",
     .channels = {{"flannel", {"cloth", "#4f6f94"}}, {"stripe", {"cloth", "#e9e2cf"}}, {"brim", {"knit", "#e9e2cf"}}, {"tassel", {"hair", "#d8a83e"}}}, .for_ = {"hedgehog", "raccoon", "badger"}, .build = nightcap},
    {.id = "hedgehog-acorn", .label = "Acorn cup", .about = "With its stalk still on. It fits as if it had been made for this, and who says it was not.", .slot = "head",
     .channels = {{"cup", {"straw", "#8a6238"}}, {"scale", {"straw", "#a87c49"}}, {"rim", {"straw", "#5d3f24"}}, {"leaf", {"felt", "#7c9a3f"}}}, .for_ = {"hedgehog", "raccoon", "badger"}, .build = acorn},
    {.id = "hedgehog-specs", .label = "Reading glasses", .about = "Round, of wire, and too far down the nose.", .slot = "face",
     .channels = {{"wire", {"metal", "#b98f3e"}}, {"lens", {"glass", "#e8f2f2", 0.22}}}, .for_ = {"hedgehog", "raccoon", "badger"}, .build = specs},
  };
}

/** (its tail is under the spines, and all the fur it has is the skirt) */
Rec<SliderDef> ownSliders() {
  Rec<SliderDef> all;
  for (const auto& [name, s] : sliders({{"brush", {"Skirt", 0.4, 1.8}}, {"spines", {"Spines", 0.6, 1.5}}})) if (name != "tail" && name != "fur") all[name] = s;
  return all;
}

SpeciesDef hedgehog() {
  Rec<ChannelLook> channels = PROWL_CHANNELS();
  channels["pelt"] = {"leather", "spine"};
  return {
    .id = "hedgehog",
    .label = "Hedgehog",
    .about = "A nose under a dome of spines, that turns into a ball when it has had enough. With the porcupine and the echidna, who had the same idea.",
    .group = "forest",
    .plan = "quadruped",
    .scale = 0.3,
    .sliders = ownSliders(),
    .options = {{"face", {"Face", {"hedgehog", "porcupine", "beak"}}}, {"spines", {"Spines", {"short", "quills", "stout"}}}},
    .patterns = {"masked", "pale", "dark"},
    .colors = {{"coat", "#a47c55"}, {"dark", "#4b3527"}, {"light", "#e9d5b2"}, {"tan", "#c39c6e"}, {"spine", "#4a3628"}, {"tip", "#ead9b6"}, {"eyes", "#2a1810"}, {"nose", "#1d1614"}, {"earIn", "#d69f86"}, {"mouth", "#7a3338"}, {"paws", "#8a6148"}, {"claws", "#3d2c22"}, {"whisker", "#d9cbb4"}},
    .breeds = {
      {"hedgehog", {.label = "Hedgehog", .about = "Snuffles through the leaves at night, and thinks nobody can hear it."}},
      {"white", {.label = "White hedgehog", .about = "Cream spines, a pink nose and a snowy face: the one kept at home.", .size = 0.86, .body = {{"bulk", 0.98}, {"ears", 1.12}, {"eyes", 1.08}, {"spines", 0.92}, {"muzzle", 0.86}, {"cheeks", 1.08}}, .pattern = "pale", .colors = {{"coat", "#f1e6d4"}, {"dark", "#cdb49c"}, {"light", "#fffaf0"}, {"tan", "#e6d3ba"}, {"spine", "#a08a78"}, {"tip", "#fbf5e8"}, {"nose", "#c98380"}, {"earIn", "#eab5a5"}, {"paws", "#dcaa98"}, {"claws", "#c9a794"}, {"eyes", "#451d1c"}}}},
      {"desert", {.label = "Desert hedgehog", .about = "Long ears against the heat, long legs against the sand.", .size = 0.9, .body = {{"legs", 1.45}, {"bulk", 0.86}, {"ears", 2}, {"muzzle", 1.12}, {"head", 1.05}, {"spines", 0.9}, {"cheeks", 0.88}, {"eyes", 1.08}, {"brush", 0.8}}, .colors = {{"coat", "#d9bc90"}, {"dark", "#4a392d"}, {"light", "#f7ecd6"}, {"tan", "#e2c79c"}, {"spine", "#6b5240"}, {"tip", "#f0dfbb"}, {"earIn", "#e8b99c"}, {"paws", "#8f6d53"}}}},
      {"hoglet", {.label = "Hoglet", .about = "Its spines are still soft, and it has not found out yet what they are for.", .size = 0.5, .body = {{"legs", 0.9}, {"trunk", 0.86}, {"bulk", 0.95}, {"head", 1.28}, {"muzzle", 0.7}, {"ears", 0.95}, {"eyes", 1.25}, {"spines", 0.68}, {"paws", 1.12}, {"claws", 0.6}, {"cheeks", 1.08}, {"brush", 0.8}}, .colors = {{"coat", "#c09a72"}, {"dark", "#6a4d39"}, {"spine", "#6d5442"}, {"tip", "#f3e7cc"}}}},
      {"porcupine", {.label = "Porcupine", .about = "Banded quills as long as an arm that rise, rattle, and make their point.", .size = 2.3, .body = {{"legs", 1.15}, {"bulk", 1.02}, {"trunk", 1.1}, {"head", 0.96}, {"ears", 0.9}, {"claws", 1.2}, {"cheeks", 1.05}, {"eyes", 0.95}}, .options = {{"face", "porcupine"}, {"spines", "quills"}}, .pattern = "dark", .colors = {{"coat", "#4a3b32"}, {"dark", "#251d19"}, {"light", "#d9cbb2"}, {"tan", "#6e5746"}, {"spine", "#2a201b"}, {"tip", "#f0e6d0"}, {"earIn", "#6b4d41"}, {"nose", "#3a2a25"}, {"paws", "#2c221d"}, {"claws", "#b09a80"}}}},
      {"echidna", {.label = "Echidna", .about = "It lays eggs, it has a beak, it is spiny all over, and it does not care what you call that.", .size = 1.35, .body = {{"legs", 0.92}, {"bulk", 1.06}, {"claws", 2.1}, {"paws", 1.25}, {"spines", 1.0}, {"brush", 1.35}, {"cheeks", 0.9}, {"head", 0.95}}, .options = {{"face", "beak"}, {"spines", "stout"}}, .pattern = "dark", .colors = {{"coat", "#6b4a34"}, {"dark", "#2e211a"}, {"light", "#c7a47a"}, {"tan", "#8a6446"}, {"spine", "#5a3d29"}, {"tip", "#f0d69c"}, {"nose", "#1f1917"}, {"earIn", "#4a342a"}, {"paws", "#33261f"}, {"claws", "#cdb793"}}}},
    },
    .skeleton = skeleton,
    .jawOpen = 9,
    .lidShut = 100,
    .flesh = flesh,
    .paint = paint,
    .parts = parts,
    .channels = channels,
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] - 0.01 && y > k.j("Head")[1] - 0.09 ? 2.0 : 1.0; },
    .manner = {.neck = 0, .head = 0, .tail = 0, .tailRun = 0, .wag = 2, .wagRate = 0.3, .graze = 40, .low = true, .tempo = 1.1},
    // it trundles: many small steps, and no great leaps
    .gaits = {
      {"walk", {.time = 1.5, .stride = 1.35, .roll = 3.4}},
      {"stalk", {.stride = 1, .carry = -0.12}},
      {"trot", {.time = 1.5, .stride = 1.75, .flex = {40, 14}, .curl = 34}},
      {"canter", {.time = 1.5, .stride = 2.2, .flex = {40, 18}, .curl = 34, .arch = {.much = 6, .at = 0}}},
      {"gallop", {.time = 1.35, .stride = 2.7, .flex = {36, 20}, .curl = 34, .tip = 30, .bob = {.much = 0.09, .times = 1, .at = 0.88}, .arch = {.much = 10, .at = 0.93}}},
    },
    .clips = clips(),
    .wear = wardrobe(),
    // (cloth over spines is a sieve)
    .bare = {"body", "tail"},
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_hedgehog() {
  bring_animals_clips_quadruped();
  animals::registerSpecies(animals::hedgehog());
}
}  // namespace fx
