#include "beyond.h"

#include "../config.h"
#include "../core/prims.h"
#include "back.h"
#include "bottoms.h"
#include "capes.h"
#include "fixtures.h"
#include "gear.h"
#include "hair.h"
#include "marks.h"
#include "modern.h"
#include "scifi.h"
#include "tops.h"
#include "worlds.h"

/**
 * Further on: light let in under the skin, a kitchen carried on two straps through the rain, a suit for a sea without a
 * surface, one for a rock without a name, sleepers who will wake as old as they lay down, people with a crest where others
 * have hair, and those who are one of eleven thousand and say "we".
 */
namespace fx::parts {

using gear::on, hair::smooth, hair::stand, scifi::block, scifi::strip, tops::Fit;

namespace {

constexpr Vec3 X{1, 0, 0}, Y{0, 1, 0}, Z{0, 0, 1};
constexpr double SQRT1_2 = 0.7071067811865476;

/** `[one, ...more]` */
List<Cover> all(const Cover& one, const List<Cover>& more) {
  List<Cover> l{one};
  l.insert(l.end(), more.begin(), more.end());
  return l;
}

/** What a function makes of each number of a row: `spread(…).map(…)`. */
template <class F> auto mapped(const List<double>& row, const F& make) {
  List<std::decay_t<decltype(make(row[0]))>> out;
  out.reserve(row.size());
  for (const double x : row) out.push_back(make(x));
  return out;
}

/** Lines end to end: `[...a, ...b]`. */
List<Vec3> joined(std::initializer_list<List<Vec3>> lines) {
  List<Vec3> out;
  for (const List<Vec3>& line : lines) out.insert(out.end(), line.begin(), line.end());
  return out;
}

/** The lights of a part, in their colour. */
ChannelDef glowing(const char* color, const char* label = "Lights") { return {.label = label, .color = color, .kind = "glow"}; }

/** The gap of a loft that lies as the fit says, at every place of its own range. */
Off lying(const Ease& fit) { return [fit](double, double th, double t) { return fit(th, t); }; }

/** Rows of scales on a tube, drawn as arcs a row apart and half a step over. */
void scales(Ctx& c, const Str& ch, TubeName tube, double y0, double y1, double mid, double wide, const Fit& off, double step = 0.017) {
  const Tube& tb = c.t[tube];
  const double L = tb.length, rad = tube == TubeName::torso ? 0.15 : tube == TubeName::legL || tube == TubeName::legR ? 0.07 : 0.045;
  const int rows = toInt(max(1, round(((y1 - y0) * L) / step))), n = toInt(max(1, round((wide * 2 * rad) / (step * 1.25))));
  const double da = (wide * 2) / n;
  for (int r = 0; r < rows; r++) {
    const bool odd = r % 2;
    const double y = lerp(y0, y1, (r + 0.5) / rows);
    for (int i = 0; i < n - (odd ? 1 : 0); i++) {
      const double a = mid - wide + (i + 0.5 + (odd ? 0.5 : 0)) * da;
      piping(c, ch, tb, [=](double f) { return V2{y + ((pow(2 * f - 1, 2) - 0.5) * step * 0.8) / L, a + (f - 0.5) * da * 0.92}; }, [=](double th, double tt) { return off(th, tt) - 0.0004; }, 0.0013, 6, 4);
    }
  }
}

struct Wound { double pitch = 0.034, tilt = 0.012, seed = 0; };
/** Long bands wound round a tube, each lap over the one before, and where their edges are, a line. */
void wound(Ctx& c, const Str& ch, const Tube& tube, double a, double b, double len, const Fit& base, const Wound& o = {}) {
  const double pitch = o.pitch / len, tilt = o.tilt / len, n = max(1, round((b - a) / pitch)), p = (b - a) / n;
  c.loft(ch, tube, {.from = a, .to = b, .rows = n * 6, .cols = 36, .offset = [=, seed = o.seed](double, double th, double t) {
    const double x = (t - a - tilt * sin(th + seed)) / p, f = x - floor(x);
    return base(th, t) + 0.0042 * (1 - f) + 0.0004 * sin(th * 7 + floor(x) * 2);
  }});
}

/** Rings of shell on a tube, each over the one below it (`dir`: 1 from the start of the tube on, -1 the other way). */
void segments(Ctx& c, const Str& ch, const Tube& tube, double a, double b, int n, const Fit& base, double h, const Opt<V2>& theta = {}, int dir = 1) {
  for (int i = 0; i < n; i++) {
    const double y0 = lerp(a, b, double(i) / n), y1 = lerp(a, b, (i + 1.18) / n);
    if (c.torn() && c.rand(i * 7 + round(a * 97)) < 0.22) continue;
    c.loft(ch, tube, {
      .from = y0,
      .to = min(y1, b + (b - a) * 0.02),
      .rows = 5,
      .cols = theta ? 18 : 34,
      .theta = theta,
      .offset = [=](double k, double th, double t) { return base(th, t) + h * (dir > 0 ? 1 - 0.75 * k : 0.25 + 0.75 * k); },
      .lipStart = dir > 0 ? 0.003 : 0.001,
      .lipEnd = dir > 0 ? 0.001 : 0.003,
      .tear = false,
    });
  }
}

void bring() {
  registerPart({
    .id = "glowtattoos",
    .slot = "marks",
    .filed = filed("scifi"),
    .label = "Glowing tattoos",
    .about = "Lines of light under the skin, laid like the tracks on a circuit board: out from the spine over the shoulders and down the arms, round the ribs, up the side of the neck to the cheekbone. They follow the pulse, and cost more than the flat.",
    .walks = {"rogue", "performer", "townsfolk"},
    .channels = {{"glow", {.label = "Light", .color = "#3fe0d0", .kind = "glow"}}, {"dead", {.label = "Dark ink", .color = "#20444a", .kind = "cloth"}}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL, &leg = c.t.legL, &head = c.t.head;
      const double H = head.length, e = head.m("eyes"), A = arm.length;
      // a track: legs of a path, each going straight along the limb or across it, with a pad at its end
      const auto track = [&](TubeName tube, double n, const List<V2>& ps, double width = 0.0032, bool pad = true) {
        const Str ch = c.torn() && c.rand(n) < 0.6 ? "dead" : c.ragged() && c.rand(n) < 0.3 ? "dead" : "glow";
        List<Stroke> legs;
        for (size_t i = 1; i < ps.size(); i++) legs.push_back({ps[i - 1][0], ps[i][0], ps[i - 1][1], ps[i][1]});
        skinLines(c, ch, tube, legs, width);
        if (!pad) return;
        const double y = ps.back()[0], a = ps.back()[1], len = c.t[tube].length, r = 0.0056, k = tube == TubeName::torso ? 0.05 : tube == TubeName::head ? 0.075 : 0.13;
        skinPatch(c, ch, tube, y - r / len, y + r / len, {a - k, a + k}, 4);
      };
      for (const double s : {1, -1}) {
        const double n = s > 0 ? 0 : 20, F = FRONT, K = BACK;
        track(TubeName::torso, n + 1, {{t.m("collar", -0.02), F + s * 0.95}, {t.m("collar", -0.05), F + s * 0.62}, {t.m("chest", 0.01), F + s * 0.62}, {t.m("chest", -0.015), F + s * 0.3}});
        track(TubeName::torso, n + 2, {{t.m("chest", 0.04), F + s * 1.1}, {t.m("chest", -0.05), F + s * 1.1}, {t.m("chest", -0.085), F + s * 0.72}, {t.m("waist", 0.0), F + s * 0.72}, {t.m("waist", -0.025), F + s * 0.42}});
        track(TubeName::torso, n + 3, {{t.m("ribs", 0.0), F + s * 1.5}, {t.m("waist", 0.01), F + s * 1.5}, {t.m("waist", -0.03), F + s * 1.05}, {t.m("hips", 0.05), F + s * 1.05}});
        track(TubeName::torso, n + 4, {{t.m("neckBase", -0.01), K + s * 0.16}, {t.m("chest", 0.045), K + s * 0.16}, {t.m("chest", 0.02), K + s * 0.6}, {t.m("chest", -0.05), K + s * 0.6}});
        track(TubeName::torso, n + 5, {{t.m("chest", 0.03), K + s * 0.1}, {t.m("waist", 0.02), K + s * 0.1}, {t.m("waist", -0.01), K + s * 0.5}, {t.m("hips", 0.05), K + s * 0.5}});
        // the neck and the cheek
        track(TubeName::torso, n + 6, {{t.m("neckBase", -0.012), F + s * 1.25}, {t.m("neckMid", 0.012), F + s * 1.25}}, 0.003, false);
        track(TubeName::head, n + 7, {{head.m("chin", 0.02), F + s * 1.3}, {e - 0.035 / H, F + s * 1.3}, {e - 0.022 / H, F + s * 0.98}, {e - 0.022 / H, F + s * 0.78}}, 0.0027);
        track(TubeName::head, n + 8, {{e - 0.05 / H, F + s * 1.12}, {head.m("mouth", 0.0), F + s * 1.12}, {head.m("mouth", -0.012), F + s * 0.86}}, 0.0024);
      }
      c.sides([&](Side side, double, SideBone) {
        const bool left = side == Side::L;
        const TubeName U = left ? TubeName::armL : TubeName::armR, G = left ? TubeName::legL : TubeName::legR;
        const double n = left ? 40 : 60, el = arm.m("elbow"), w = arm.m("wrist", -0.02), up = 90 * DEG;
        track(U, n + 1, {{arm.m("shoulder", 0.02), up}, {arm.m("bicep", 0.01), up}, {arm.m("bicep", 0.035), up - 0.8}, {el - 0.02 / A, up - 0.8}});
        track(U, n + 2, {{arm.m("shoulder", 0.045), up + 0.5}, {el - 0.01 / A, up + 0.5}, {el + 0.02 / A, up + 0.1}, {w, up + 0.1}});
        track(U, n + 3, {{arm.m("shoulder", 0.045), up - 0.45}, {arm.m("bicep", -0.02), up - 0.45}, {arm.m("bicep", 0.0), up - 1.25}, {arm.m("bicep", 0.05), up - 1.25}});
        track(U, n + 4, {{el + 0.03 / A, up - 0.6}, {el + 0.11 / A, up - 0.6}, {el + 0.13 / A, up - 1.15}, {w - 0.03 / A, up - 1.15}});
        for (const double y : {w + 0.0, w - 0.014 / A}) track(U, n + 5, {{y, 0}, {y, TAU}}, 0.0026, false);
        track(G, n + 6, {{leg.m("hip", 0.06), FRONT + 0.2}, {leg.m("knee", -0.12), FRONT + 0.2}, {leg.m("knee", -0.08), FRONT - 0.5}, {leg.m("knee", 0.07), FRONT - 0.5}, {leg.m("knee", 0.1), FRONT + 0.05}, {leg.m("ankle", -0.07), FRONT + 0.05}});
        track(G, n + 7, {{leg.m("hip", 0.1), FRONT - 0.7}, {leg.m("knee", -0.15), FRONT - 0.7}, {leg.m("knee", -0.12), FRONT - 1.2}, {leg.m("knee", 0.14), FRONT - 1.2}});
      });
    },
  });

  registerPart({
    .id = "trayrig",
    .slot = "harness",
    .filed = filed("scifi | modern wasteland"),
    .label = "Street vendor's tray rig",
    .about = "A steel counter hung in front of the belly from two padded straps, with four steaming cups, a stack of bowls, a hot plate that glows and a lit sign over the lot on a bent pole: dinner for the whole shift, wherever the shift happens to stand.",
    .walks = {"labourer", "townsfolk", "traveller"},
    .channels = {
      {"main", {.label = "Counter", .color = "#8d949c", .kind = "metal"}},
      {"side", {.label = "Panels", .color = "#b8402e", .kind = "plastic"}},
      {"strap", {.label = "Straps", .color = "#26282c"}},
      {"bowl", {.label = "Bowls & cups", .color = "#ece6d6", .kind = "plastic"}},
      {"food", {.label = "Soup", .color = "#c97a2c", .kind = "plastic"}},
      {"glow", glowing("#ff7a3c", "Sign & hot plate")},
      {"dark", {.label = "Trim", .color = "#1a1c20", .kind = "rubber"}},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Skin chest = c.rigid(Spine);
      const Ease ease = topEase(c);
      const double G = max(topGap(c), topLayer(c)) + 0.008, y0 = t.m("waist", 0.03);
      const Pt f = on(t, y0, FRONT, G + ease(FRONT, y0));
      const double y = f.p.y, zb = f.p.z + 0.004, W = 0.19, D = 0.24, h = 0.05;
      const auto at = [=](double x, double up, double z) { return Vec3(x, y + up, zb + z); };
      const auto slabAt = [&](const char* ch, double x, double up, double z, double w, double hh, double d) { slab(c.m(ch), {at(x, up, z), Z}, Y, w, hh, d, chest); };
      // the box, its rail and its panels
      slabAt("main", 0, 0, D / 2, W * 2, h, D);
      slabAt("main", 0, h / 2 + 0.004, D / 2, W * 2 + 0.016, 0.008, D + 0.016);
      slabAt("side", 0, -0.002, D + 0.002, W * 1.8, h * 0.7, 0.006);
      for (const double s : {1, -1}) slabAt("side", s * (W + 0.002), -0.002, D / 2, 0.006, h * 0.7, D * 0.84);
      const Vec3 rail[] = {at(-W, h / 2 + 0.03, 0.012), at(-W, h / 2 + 0.03, D), at(W, h / 2 + 0.03, D), at(W, h / 2 + 0.03, 0.012)};
      const auto along = [&](int i, double part) { return rail[i].clone().lerp(rail[i + 1], part); };
      sweep(c.m("main"), {rail[0], along(0, 0.94), along(1, 0.03), along(1, 0.97), along(2, 0.06), rail[3]}, 0.0042, chest, {.cols = 6, .caps = true});
      for (const Vec3& p : {rail[0], rail[1], rail[2], rail[3], along(1, 0.5)}) sweep(c.m("main"), {p.clone().setY(y + h / 2), p}, 0.0036, chest, {.cols = 6});
      // what is for sale
      const auto lie = [=](double x, double z) { return Mat4().makeTranslation(x, y + h / 2 + 0.008, zb + z); };
      for (int i = 0; i < 4; i++) {
        if (c.torn() && i % 2) continue;
        const Mat4 m = lie(-0.135 + (i % 2) * 0.062, 0.075 + (i / 2) * 0.085);
        lathe(c.m("bowl"), {{0, 0.002}, {0.017, 0.002}, {0.02, 0.01}, {0.026, 0.052}, {0.0235, 0.052}, {0.022, 0.044}}, m, chest, {.cols = 14});
        lathe(c.m("food"), {{0.0225, 0.043}, {0, 0.0445}}, m, chest, {.cols = 12});
      }
      const Mat4 plate = lie(0.075, 0.155), pile = lie(0.06, 0.052);
      lathe(c.m("dark"), {{0.066, 0}, {0.066, 0.008}, {0.056, 0.011}}, plate, chest, {.cols = 22});
      lathe(c.m(c.torn() ? "dark" : "glow"), {{0.056, 0.009}, {0, 0.0098}}, plate, chest, {.cols = 22});
      lathe(c.m("main"), {{0.03, 0.012}, {0.05, 0.02}, {0.058, 0.042}, {0.058, 0.058}, {0.055, 0.058}, {0.053, 0.05}}, plate, chest, {.cols = 20});
      lathe(c.m("food"), {{0.0535, 0.049}, {0.02, 0.0505}, {0, 0.0515}}, plate, chest, {.cols = 18});
      for (int i = 0; i < 4; i++) lathe(c.m("bowl"), {{0.012, 0.0 + 0.011 * i}, {0.02, 0.004 + 0.011 * i}, {0.037, 0.022 + 0.011 * i}, {0.039, 0.023 + 0.011 * i}, {0.036, 0.02 + 0.011 * i}}, pile, chest, {.cols = 16});
      // the sign on its pole, with three strokes that are no writing
      if (!c.torn()) {
        const Pt sign{at(W - 0.1, 0.262, D - 0.014), Z};
        sweep(c.m("main"), smooth({at(W - 0.012, h / 2, D - 0.02), at(W - 0.012, 0.21, D - 0.02), at(W - 0.05, 0.245, D - 0.02), at(W - 0.09, 0.248, D - 0.02)}, 5), 0.0046, chest, {.cols = 7, .caps = true});
        slab(c.m("dark"), sign, Y, 0.135, 0.058, 0.016, chest);
        slab(c.m("side"), {sign.p.clone().add(Vec3(0, 0, 0.0085)), sign.n}, Y, 0.124, 0.047, 0.003, chest);
        const auto q = [&](double x, double v) { return sign.p.clone().add(Vec3(x, v, 0.0115)); };
        const List<List<Vec3>> lines{
          {q(-0.048, -0.012), q(-0.034, 0.014), q(-0.02, -0.012)},
          {q(-0.008, 0.013), q(-0.008, -0.013), q(0.012, -0.013)},
          {q(0.024, 0.0), q(0.048, 0.0)},
          {q(0.036, 0.013), q(0.036, -0.013)},
        };
        for (const List<Vec3>& line : lines) sweep(c.m(c.ragged() && line.size() == 3 ? "dark" : "glow"), line, 0.0027, chest, {.cols = 5, .caps = true});
      }
      // the straps: from the back corners over the shoulders and down behind to the belly band
      const auto sk = torsoSkin(c);
      const Dims& d = c.d;
      for (const double s : {1, -1}) {
        List<Pt> k{
          on(t, t.m("waist", 0.045), FRONT + s * 0.7, G + ease(FRONT + s * 0.7, y0)),
          on(t, t.m("chest", 0.02), FRONT + s * 0.56, G + ease(FRONT, t.m("chest"))),
          on(t, t.m("collar", -0.045), FRONT + s * 0.66, G),
          on(t, t.m("collar", 0.0), s > 0 ? 0 : PI, G),
          on(t, t.m("collar", -0.05), BACK - s * 0.6, G),
          on(t, t.m("chest", -0.02), BACK - s * 0.42, G),
          on(t, t.m("waist", 0.03), BACK - s * 0.5, G + ease(BACK, y0)),
        };
        k[3].p.set(s * (d.shX - 0.072), max(k[3].p.y, d.shoulderY + 0.055 + topLayer(c)), -0.004);
        k[3].n.set(0, 1, 0);
        ribbon(c.m("strap"), k, 0.021, 0.006, sk);
        sweep(c.m("main"), {k[0].p.clone().addScaledVector(k[0].n, 0.004), at(s * (W - 0.012), h / 2 + 0.006, 0.03)}, 0.0038, sk, {.cols = 6, .caps = true});
      }
      c.loft("strap", t, {.from = y0 - 0.018 / t.length, .to = y0 + 0.018 / t.length, .cols = 48, .steps = 3, .offset = [=](double, double th, double tt) { return G + ease(th, tt) - 0.002; }, .lipStart = 0.003, .lipEnd = 0.003, .tear = false});
    },
  });

  registerPart({
    .id = "bonetrophies",
    .slot = "belt",
    .filed = filed("prehistoric wasteland | medieval fantasy horror"),
    .label = "Belt of bone trophies",
    .about = "A cord hung with what was left over: small skulls with horns and without, a jaw, long bones tied in pairs, a row of teeth. Everyone who has met the wearer once can say whose they were not.",
    .walks = {"rogue", "guard", "traveller"},
    .channels = {{"main", {.label = "Bone", .color = "#e2d8bd", .kind = "plastic"}}, {"dark", {.label = "Hollows", .color = "#2a1f18", .kind = "felt"}}, {"cord", {.label = "Cord", .color = "#5a4128", .kind = "leather"}}, {"horn", {.label = "Horn", .color = "#6a5138", .kind = "plastic"}}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const gear::Gap gap = waistGap(c);
      const double y0 = t.m("belt", -0.012), L = t.length;
      const auto at = [&](double th, double dy = 0, double o = 0) { return on(t, y0 + dy / L, th, gap(th, y0 + dy / L) + o); };
      for (const double dy : {0.006, -0.006})
        c.loft("cord", t, {.from = y0 + (dy - 0.005) / L, .to = y0 + (dy + 0.005) / L, .cols = 60, .steps = 4, .offset = [=](double k, double th, double tt) { return gap(th, tt) + 0.0045 * sin(PI * k) * (1 + 0.16 * sin(th * 38 + dy * 500)); }, .tear = false});
      // something that hangs from the cord: where it is, how it is skinned, and where its string is tied
      struct Hung { Vec3 p, n; Skin s; Vec3 top; };
      const auto hang = [&](double th, double drop, double o = 0.006) {
        Pt p = at(th, -0.012, o);
        p.p.y -= drop;
        return Hung{p.p, p.n, hipSkin(c, p.p), at(th, -0.004, 0.006).p};
      };
      // a skull the size of a fist: brain case, snout, sockets; with horns if it had them
      const auto skull = [&](double th, double drop, double k, bool horns) {
        const Hung h = hang(th, drop + 0.03 * k, 0.019 * k);
        const Vec3 side = Vec3().crossVectors(Y, h.n).normalize();
        const auto P = [&](double x, double v, double z) { return h.p.clone().addScaledVector(side, x * k).add(Vec3(0, v * k, 0)).addScaledVector(h.n, z * k); };
        sweep(c.m("cord"), {h.top, P(0, 0.024, 0)}, 0.0024, h.s, {.cols = 5});
        ball(c.m("main"), facing(P(0, 0.008, 0), h.n, {0.023 * k, 0.022 * k, 0.019 * k}), h.s, {.rows = 8, .cols = 12, .warp = [](Vec3& q) { q.x *= q.y < 0 ? 1 + 0.35 * q.y : 1; }});
        ball(c.m("main"), facing(P(0, -0.02, 0.004), h.n, {0.0115 * k, 0.025 * k, 0.0115 * k}), h.s, {.rows = 7, .cols = 10, .warp = [](Vec3& q) { q.x *= 1 + 0.25 * q.y; }});
        for (const double s : {1, -1}) {
          ball(c.m("dark"), facing(P(s * 0.0115, 0.0035, 0.0145), h.n.clone().addScaledVector(side, s * 0.55).normalize(), {0.0072 * k, 0.0066 * k, 0.003 * k}), h.s, {.rows = 4, .cols = 9});
          ball(c.m("dark"), facing(P(s * 0.0034, -0.034, 0.0125), h.n, {0.0022 * k, 0.0055 * k, 0.002 * k}), h.s, {.rows = 3, .cols = 6});
          if (horns && !(c.torn() && s > 0)) sweep(c.m("horn"), smooth({P(s * 0.016, 0.019, -0.002), P(s * 0.034, 0.026, 0.0), P(s * 0.043, 0.044, 0.006), P(s * 0.036, 0.06, 0.012)}, 4), [=](double f) { return 0.0062 * k * (1 - 0.85 * f); }, h.s, {.cols = 7, .caps = true});
        }
      };
      skull(FRONT - 0.62, 0.012, 1, true);
      skull(FRONT + 0.72, 0.004, 0.8, false);
      if (!c.torn()) skull(FRONT + 1.5, 0.02, 0.92, true);
      skull(BACK + 0.35, 0.01, 0.85, false);
      const auto bone = [&](double th, double drop, double len, double lean, double r = 0.005) {
        const Hung h = hang(th, drop, 0.012);
        const Vec3 side = Vec3().crossVectors(Y, h.n).normalize(), dir = Vec3(0, -1, 0).addScaledVector(side, lean).normalize(), e = h.p.clone().addScaledVector(dir, len);
        sweep(c.m("cord"), {h.top, h.p.clone().addScaledVector(dir, 0.012)}, 0.0022, h.s, {.cols = 5});
        sweep(c.m("main"), mapped(spread(0, 1, 7), [&](double f) { return h.p.clone().lerp(e, f); }), [=](double f) { return r * (0.8 + 0.7 * pow(abs(2 * f - 1), 4)); }, h.s, {.cols = 7, .caps = true});
        // two knobs at either end
        for (const double s : {-1, 1})
          for (const double x : {1, -1}) ball(c.m("main"), facing((s < 0 ? h.p : e).clone().addScaledVector(side, x * r * 0.9).addScaledVector(dir, s * 0.002), h.n, {r * 1.25, r * 1.25, r * 1.1}), h.s, {.rows = 5, .cols = 7});
      };
      bone(FRONT - 1.12, 0.006, 0.11, 0.1);
      bone(FRONT - 1.2, 0.006, 0.1, -0.14);
      if (!c.ragged()) bone(FRONT + 1.1, 0.006, 0.12, 0.06, 0.0056);
      bone(BACK - 0.5, 0.006, 0.12, 0.12);
      bone(BACK - 0.42, 0.006, 0.105, -0.1);
      // teeth between them, down the middle
      for (int i = 0; i < 7; i++) {
        if (c.ragged() && c.rand(i + 3) < 0.35) continue;
        const Hung h = hang(FRONT + (i - 3) * 0.1, 0.0, 0.006);
        sweep(c.m("main"), {h.p.clone().add(Vec3(0, 0.005, 0)), h.p.clone().add(Vec3(0, -0.012, 0)).addScaledVector(h.n, 0.003), h.p.clone().add(Vec3(0, -0.027 - 0.004 * (i % 2), 0))}, [](double f) { return 0.0052 * (1 - 0.8 * f); }, h.s, {.cols = 6, .caps = true});
      }
    },
  });

  registerPart({
    .id = "cadettunic",
    .slot = "top",
    .filed = filed("scifi"),
    .label = "Cadet's tunic",
    .about = "A plain close tunic in the grey of those who have not been given a colour yet, closed slantwise from the shoulder to the hip, one bar on the collar and room left beside it for others.",
    .walks = {"guard", "learned", "townsfolk"},
    .tags = {"fitted", "longsleeve"},
    .channels = {{"main", {.label = "Tunic", .color = "#8c939c", .kind = "felt"}}, {"yoke", {.label = "Shoulders", .color = "#3b4350", .kind = "felt"}}, {"trim", {.label = "Piping", .color = "#e2a23a"}}, {"pin", {.label = "Bar & badge", .color = "#d8dce0", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top - 0.001, hem = t.m("hips", 0.005), nk = t.m("neckBase", 0.004);
      const Fit fit = [=] { return O; };
      const Line neck = [=] { return nk; };
      bodice(c, "main", hem, neck, O);
      const Line yoke = [&t](double th) { return t.m("chest", 0.035 + 0.02 * near(th, FRONT, 1.1)); };
      c.loft("yoke", t, {.from = yoke, .to = nk, .rows = 18, .cols = 48, .offset = O + 0.0014, .lipStart = 0.002, .tear = false});
      c.loft("yoke", t, {.from = nk - 0.012 / L, .to = t.m("neckMid", 0.006), .cols = 32, .steps = 6, .offset = [=](double k) { return lerp(O + 0.002, 0.0072, smoothstep(0, 0.5, k)); }, .lipEnd = 0.004, .tear = false});
      // the closing: from the throat out to the left shoulder and slantwise down
      const auto closing = [&](double f) {
        const double corner = yoke(FRONT) - 0.002 / L;
        if (f < 0.18) return V2{lerp(nk - 0.004 / L, corner, f / 0.18), FRONT + lerp(0.08, 0.42, f / 0.18)};
        return V2{lerp(corner, hem + 0.004 / L, (f - 0.18) / 0.82), FRONT + lerp(0.42, 0.24, (f - 0.18) / 0.82)};
      };
      piping(c, "trim", t, closing, O + 0.0014, 0.0026, 44, 5);
      piping(c, "trim", t, [&](double f) { const double th = FRONT + f * TAU; return V2{yoke(th), th}; }, O + 0.0012, 0.0022, 72, 5);
      band(c, "yoke", t, hem - 0.001 / L, hem + 0.016 / L, O, 0.0018);
      // a bar on the collar, a plain ring on the breast
      slab(c.m("pin"), on(t, t.m("neckBase", 0.012), FRONT + 0.55, 0.0105), Y, 0.0075, 0.02, 0.003, skinAt(t, nk));
      const Pt b = on(t, t.m("chest", 0.005), FRONT + 0.66, O + 0.001);
      const Skin sb = skinAt(t, t.m("chest"));
      ringOn(c.m("pin"), b, 0.0115, 0.0024, sb);
      if (!c.ragged()) ball(c.m("trim"), facing(b.p, b.n, {0.0045, 0.0045, 0.002}), sb, {.rows = 3, .cols = 8});
      bustLines(c, "ink", fit);
      bodyLines(c, "ink", fit, hem, {.front = 0});
      const double w = arm.m("wrist", -0.006);
      const Fit sl = fitted(c, O - 0.0005, {.tight = 0.003, .slack = 0.003});
      fittedSleeves(c, "main", w, sl, {.ink = "ink", .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        band(c, "yoke", tube, w - 0.05 / AL, w + 0.002 / AL, sl(0, w), 0.0018);
        band(c, "trim", tube, w - 0.056 / AL, w - 0.05 / AL, sl(0, w), 0.0024, {.tear = false});
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.01), c.t.torso.m("neckBase", 0.0)), armCover(c.t.armL.m("wrist", -0.008))); },
  });

  registerPart({
    .id = "tideskin",
    .slot = "top",
    .filed = filed("scifi | fantasy"),
    .label = "Deep-water skin, top",
    .about = "A second skin for a world that is all sea: smooth over the belly, scaled along the flanks and the shoulders, with a fin that lies along each forearm, gills cut through over the ribs and a row of lights by which those below tell one another apart.",
    .walks = {"traveller", "guard", "labourer"},
    .tags = {"skintight", "sleeves"},
    .channels = {{"main", {.label = "Skin", .color = "#1f5d6b", .kind = "rubber"}}, {"belly", {.label = "Belly & throat", .color = "#9cc9c2", .kind = "rubber"}}, {"fin", {.label = "Fins", .color = "#2f8f8f", .kind = "plastic"}}, {"scale", {.label = "Scales", .color = "#0f3a46", .kind = "rubber"}}, {"glow", glowing("#8affd8")}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.under + 0.002, hem = t.m("hips", 0.02), nk = t.m("neckMid", -0.004);
      const Fit F = [=] { return O; };
      const Str g = lit(c, "scale");
      bodice(c, "main", hem, [=] { return nk; }, O);
      c.loft("belly", t, {.from = hem, .to = nk - 0.004 / L, .rows = 34, .cols = 14, .theta = V2{-1, 1}, .warp = [=, &t](Vec3& p, double, double u, double tt) {
        const double f = clamp((tt - hem) / (nk - hem), 0, 1), w = 0.3 + 0.34 * sin(PI * pow(f, 0.8));
        p = on(t, tt, FRONT + u * w, O + 0.0012 * min(1, (1 - abs(u)) * 8)).p;
      }, .tear = false});
      for (const double s : {0.0, PI}) scales(c, "scale", TubeName::torso, hem + 0.012 / L, t.m("chest", -0.02), s, 0.42, F);
      scales(c, "scale", TubeName::torso, t.m("chest", -0.02), t.m("collar", -0.03), BACK, 0.7, F, 0.021);
      // three gills a side, open over the ribs: a lip and the dark behind it
      for (const double s : {1, -1})
        for (int i = 0; i < 3; i++) {
          const double y = t.m("ribs", 0.03 - 0.026 * i), a0 = FRONT + s * 0.72, a1 = FRONT + s * 1.18;
          piping(c, "scale", t, [=](double f) { return V2{y + (0.012 * sin(PI * f) - 0.012 * f) / L, lerp(a0, a1, f)}; }, F, 0.0036, 12, 5);
          piping(c, "belly", t, [=](double f) { return V2{y + (0.005 + 0.012 * sin(PI * f) - 0.012 * f) / L, lerp(a0, a1, f)}; }, F, 0.0026, 12, 5);
        }
      for (const double s : {1, -1})
        for (int i = 0; i < 5; i++) {
          if (c.torn() && i % 2) continue;
          const double y = lerp(t.m("waist", -0.02), t.m("collar", -0.05), i / 4.0), a = FRONT + s * lerp(0.62, 0.74, sin((PI * i) / 4));
          const Pt p = on(t, y, a, O + 0.0008);
          ball(c.m(g), facing(p.p, p.n, {0.0052, 0.0052, 0.0022}), skinAt(t, y), {.rows = 3, .cols = 8});
        }
      const double w = arm.m("wrist", -0.004);
      const Fit sl = fitted(c, O, {.tight = 0.0006, .slack = 0.0002});
      fittedSleeves(c, "main", w, sl, {.lip = 0.002, .neck = [n = t.m("neckBase", 0)] { return n; }});
      c.sides([&](Side side, double, SideBone bone) {
        const Tube& tube = c.tube("arm", side);
        const double el = arm.m("elbow"), out = 90 * DEG;
        scales(c, "scale", side == Side::L ? TubeName::armL : TubeName::armR, arm.m("shoulder", 0.02), el - 0.03 / AL, out, 0.75, sl, 0.015);
        // the fin: from behind the elbow to the wrist, spined
        const double a = 250 * DEG, y0 = el + 0.01 / AL, y1 = w - 0.03 / AL, size = c.torn() && side == Side::R ? 0.6 : 1;
        const auto tall = [=](double f) { return size * 0.055 * pow(max(0, sin(PI * pow(1 - f, 0.62))), 0.8); };
        const Vec3 along = on(tube, y1, a, 0).p.clone().sub(on(tube, y0, a, 0).p).normalize();
        const auto P = [&](double f, double v, double o) {
          const Pt q = on(tube, lerp(y0, y1, f) - (0.5 * v * tall(f)) / AL, a, sl(a, lerp(y0, y1, f)) - 0.002 + v * tall(f));
          return q.p.clone().addScaledVector(Vec3().crossVectors(q.n, along), o);
        };
        const Skin hold = c.rigid(bone("LowerArm"));
        for (const double o : {0.0014, -0.0014}) sheet(c.m("fin"), 5, 20, [&](double u, double v, Vec3& q) { q = P(u, v, o * (1 - 0.7 * v)); }, [&] { return hold; }, Vec3(o > 0 ? 1 : -1, 0, 0));
        for (const double f : {0.12, 0.27, 0.42, 0.58, 0.74})
          if (!(c.ragged() && f == 0.42)) sweep(c.m("scale"), {P(f, 0, 0), P(f, 0.5, 0), P(f, 1.04, 0)}, [](double k) { return 0.0026 * (1 - 0.6 * k); }, hold, {.cols = 5, .caps = true});
        band(c, "belly", tube, w - 0.012 / AL, w + 0.002 / AL, sl(0, w), 0.0018);
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.02), c.t.torso.m("neckBase", 0.004)), armCover(c.t.armL.m("wrist", -0.006))); },
  });

  registerPart({
    .id = "tidelegs",
    .slot = "bottom",
    .filed = filed("scifi | fantasy"),
    .label = "Deep-water skin, legs",
    .about = "The legs of the deep-water skin, scaled down the outside, a long fin on the back of each calf.",
    .walks = {"traveller", "guard", "labourer"},
    .tags = {"trousers"},
    .channels = {{"main", {.label = "Skin", .color = "#1f5d6b", .kind = "rubber"}}, {"belly", {.label = "Inside of the leg", .color = "#9cc9c2", .kind = "rubber"}}, {"fin", {.label = "Fins", .color = "#2f8f8f", .kind = "plastic"}}, {"scale", {.label = "Scales", .color = "#0f3a46", .kind = "rubber"}}, {"glow", glowing("#8affd8")}},
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const double O = LAYER.under + 0.0014, LL = leg.length, end = leg.m("ankle", 0.012), knee = leg.m("knee");
      const Fit F = [=] { return O; };
      const Str g = lit(c, "scale");
      seat(c, "main", O, 0.0);
      trouserLegs(c, "main", end, O, 0.002, finer(leg, knee, 26, 0.14), c.torn());
      c.sides([&](Side side, double sgn, SideBone bone) {
        const Tube& tube = c.tube("leg", side);
        const double o = outer(sgn), inn = outer(-sgn);
        scales(c, "scale", side == Side::L ? TubeName::legL : TubeName::legR, leg.m("hip", 0.0), end - 0.05 / LL, o, 0.62, F, 0.02);
        c.loft("belly", tube, {.from = leg.m("hip", 0.08), .to = end - 0.03 / LL, .rows = 24, .cols = 6, .theta = V2{-1, 1}, .warp = [=, &tube](Vec3& p, double k, double u, double tt) { p = on(tube, tt, inn + u * 0.5 * pow(sin(PI * clamp(k, 0.02, 0.98)), 0.5), O + 0.001).p; }, .tear = false});
        for (int i = 0; i < 6; i++) {
          if (c.torn() && i % 2) continue;
          const double y = lerp(leg.m("hip", 0.06), knee - 0.06 / LL, i / 5.0);
          const Pt p = on(tube, y, FRONT + (o == 0 ? -0.75 : 0.75), O + 0.0008);
          ball(c.m(g), facing(p.p, p.n, {0.005, 0.005, 0.0022}), skinAt(tube, y), {.rows = 3, .cols = 8});
        }
        const double y0 = knee + 0.06 / LL, y1 = leg.m("ankle", -0.04), size = c.torn() && sgn > 0 ? 0.55 : 1;
        const auto tall = [=](double f) { return size * 0.07 * pow(max(0, sin(PI * pow(f, 1.5))), 0.8); };
        const auto P = [&](double f, double v, double x) {
          Vec3 q = on(tube, lerp(y0, y1, f), BACK, O - 0.002 + v * tall(f)).p;
          q.x += x;
          q.y -= 0.45 * v * tall(f);
          return q;
        };
        const Skin hold = c.rigid(bone("LowerLeg"));
        for (const double x : {0.0016, -0.0016}) sheet(c.m("fin"), 5, 22, [&](double u, double v, Vec3& q) { q = P(u, v, x * (1 - 0.7 * v)); }, [&] { return hold; }, Vec3(x > 0 ? 1 : -1, 0, 0));
        for (const double f : {0.3, 0.45, 0.6, 0.74, 0.87})
          if (!(c.ragged() && f == 0.6)) sweep(c.m("scale"), {P(f, 0, 0), P(f, 0.5, 0), P(f, 1.04, 0)}, [](double k) { return 0.003 * (1 - 0.6 * k); }, hold, {.cols = 5, .caps = true});
      });
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt")), legCover(c.t.legL.m("ankle", 0.0))); },
  });

  registerPart({
    .id = "gillmask",
    .slot = "mask",
    .filed = filed("scifi | fantasy"),
    .label = "Gill mask",
    .about = "A mask over the nose and the mouth with a frilled gill on either side of it that opens and shuts by itself, and turns water into something one can live on for the length of a working day.",
    .walks = {"traveller", "guard", "labourer"},
    .tags = {"rigid"},
    .channels = {{"main", {.label = "Mask", .color = "#17414c", .kind = "rubber"}}, {"gill", {.label = "Gills", .color = "#d8705a", .kind = "rubber"}}, {"rim", {.label = "Rims", .color = "#9cc9c2", .kind = "plastic"}}, {"strap", {.label = "Strap", .color = "#0f2a33", .kind = "rubber"}}, {"glow", glowing("#8affd8")}},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, tn = c.t.head.m("nose"), W = 1.12;
      const Skin hd = c.rigid(Head);
      const Ease shell = muzzle(c, 0.0055 * hs, 0.004);
      const Line top = [=](double th) { return tn + 0.06 - 0.09 * smoothstep(24, 62, fromFront(th)); };
      c.loft("main", "head", {.from = 0.05, .to = top, .rows = 12, .cols = 34, .theta = V2{FRONT - W, FRONT + W}, .offset = lying(shell), .lipStart = 0.005, .lipEnd = 0.005, .tear = false});
      piping(c, "rim", "head", [&](double f) { const double th = FRONT + lerp(-W, W, f); return V2{top(th), th}; }, [=](double th, double t) { return shell(th, t) + 0.0005 * hs; }, 0.0032 * hs, 30, 5);
      const Pt n = onHead(c, tn - 0.13, FRONT, (shell(FRONT, tn - 0.13) + 0.0008 * hs) / hs);
      const Mat4 valve = stand(n.p, n.n, {hs, hs, hs}, Y);
      lathe(c.m("rim"), {{0.0175, 0}, {0.019, 0.005}, {0.015, 0.009}, {0.0125, 0.0065}}, valve, hd, {.cols = 16});
      lathe(c.m(lit(c, "main")), {{0.0125, 0.006}, {0, 0.0085}}, valve, hd, {.cols = 12});
      // the gills: a fan of plates standing off each cheek, each with a frill
      for (const double s : {1, -1})
        for (int i = 0; i < 4; i++) {
          if (c.torn() && s < 0 && i > 1) continue;
          const double a = FRONT + s * (0.72 + 0.17 * i);
          const auto P = [&](double f, double v) {
            const double t = lerp(0.1, tn - 0.03 + 0.012 * i, f), out = 0.0005 + v * (0.026 + 0.003 * sin(f * 40)) * sin(PI * clamp(f, 0.03, 0.97));
            return onHead(c, t, a + s * (0.09 + 0.12 * v) * sin(PI * f), (max(shell(a, t), 0.003 * hs) + out * hs) / hs).p;
          };
          sheet(c.m("gill"), 4, 16, [&](double u, double v, Vec3& q) { q = P(u, v); }, [&] { return hd; }, Vec3(-s, 0, 0.6));
          sweep(c.m("rim"), mapped(spread(0, 1, 13), [&](double f) { return P(f, 1); }), 0.0016 * hs, hd, {.cols = 4, .caps = true});
        }
      c.loft("strap", "head", {.from = tn - 0.02, .to = tn + 0.045, .cols = 36, .steps = 3, .theta = V2{FRONT + W + 0.1, FRONT + TAU - W - 0.1}, .offset = [&c, hs](double, double th, double t) { return max(hairOffsetAt(c, t, th), 0) + 0.0036 * hs; }, .tear = false});
    },
  });

  registerPart({
    .id = "prospectorsuit",
    .slot = "top",
    .filed = filed("scifi"),
    .label = "Asteroid prospector's suit",
    .about = "The top of a pressure suit that has been its owner's only good investment: patched at the elbow with another suit, scorched along one side, hung with sample tubes and a reel of line, and the number of the claim painted over twice.",
    .walks = {"labourer", "traveller", "rogue"},
    .tags = {"bulky", "thicksleeves", "longsleeve"},
    .channels = {
      {"main", {.label = "Cloth", .color = "#a88d5c"}},
      {"second", {.label = "Patches", .color = "#6c7278"}},
      {"ring", {.label = "Rings", .color = "#8c8f92", .kind = "metal"}},
      {"joint", {.label = "Bellows & straps", .color = "#33312e", .kind = "rubber"}},
      {"box", {.label = "Chest pack", .color = "#c65a2a", .kind = "plastic"}},
      {"tube", {.label = "Sample tubes", .color = "#b8d8d0", .kind = "glass", .opacity = 0.6}},
      {"rock", {.label = "Samples", .color = "#7a5a3a", .kind = "felt"}},
      {"glow", glowing("#ffc04a")},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top + 0.009, hem = t.m("hips", 0.01), nk = t.m("neckBase", 0.008);
      const Str g = lit(c, "ring");
      const Fit fit = [=](double th, double tt) { return O + 0.007 * sin(PI * clamp((tt - hem) / (nk - hem), 0, 1)) + 0.0025 * sin(th * 5 + tt * 24); };
      c.loft("main", t, {.from = hem, .to = nk, .rows = 40, .cols = 48, .offset = lying(fit), .lipStart = 0.006});
      // quilting: two seams round the trunk; the neck ring; the belt ring
      const double low = t.m("waist", 0.02), high = t.m("ribs", 0.04);
      strokes(c, "ink", t, [=](double th, double tt) { return fit(th, tt) + 0.0004; }, {{low, low, 0, TAU}, {high, high, 0, TAU}}, {.width = 0.0018, .taper = false, .n = 44});
      const List<V2> collar{{0.0, 0.02}, {0.004, 0.031}, {0.014, 0.031}, {0.018, 0.023}, {0.026, 0.023}, {0.03, 0.029}, {0.038, 0.027}, {0.04, 0.016}};
      Doubles ks;
      for (const V2& p : collar) ks.push_back(p[0] / 0.04);
      c.loft("ring", t, {.from = nk - 0.012 / L, .to = nk + 0.028 / L, .cols = 40, .ks = ks, .offset = [collar](double k) {
        const double y = k * 0.04;
        int i = 0;
        while (i < static_cast<int>(collar.size()) && !(collar[i][0] >= y - 1e-6)) i++;
        if (i == static_cast<int>(collar.size())) i = 0;
        const V2 a = collar[std::max(0, i - 1)], b = collar[i];
        return lerp(a[1], b[1], b[0] > a[0] ? (y - a[0]) / (b[0] - a[0]) : 0) - 0.004;
      }, .tear = false});
      band(c, "ring", t, hem - 0.004 / L, hem + 0.022 / L, 0, 0, {.steps = 5, .offset = [=](double k, double th, double tt) { return fit(th, tt) + 0.0055 * pow(sin(PI * k), 0.4); }, .tear = false});
      // straps and the pack on the chest: a dial, three switches, a lamp, two hoses round the ribs
      const Fit G = [=](double th, double tt) { return fit(th, tt) + 0.001; };
      const auto sk = torsoSkin(c);
      for (const double s : {1, -1}) {
        List<Pt> k{
          on(t, t.m("waist", 0.05), FRONT + s * 0.66, G(FRONT, t.m("waist"))),
          on(t, t.m("chest", 0.02), FRONT + s * 0.56, G(FRONT, t.m("chest"))),
          on(t, t.m("collar", -0.045), FRONT + s * 0.68, O + 0.004),
          on(t, t.m("collar", 0.0), s > 0 ? 0 : PI, O + 0.006),
          on(t, t.m("collar", -0.05), BACK - s * 0.62, O + 0.004),
          on(t, t.m("chest", -0.03), BACK - s * 0.5, G(BACK, t.m("chest"))),
        };
        k[3].p.set(s * (c.d.shX - 0.075), max(k[3].p.y, c.d.shoulderY + 0.056 + O), -0.004);
        k[3].n.set(0, 1, 0);
        if (!(c.torn() && s < 0)) ribbon(c.m("joint"), k, 0.016, 0.0044, sk);
      }
      const double cy = t.m("chest", -0.045), front = G(FRONT, cy);
      const Pt pack = on(t, cy, FRONT, front + 0.012);
      const Skin sc = skinAt(t, cy);
      const auto q = [&](double x, double y, double z = 0.0195) { return Pt{pack.p.clone().add(Vec3(x, y, 0)).addScaledVector(pack.n, z), pack.n}; };
      block(c.m("box"), pack, Y, 0.16, 0.1, 0.038, sc, 0.9);
      lathe(c.m("ring"), {{0.021, 0}, {0.021, 0.006}, {0.0175, 0.008}, {0.017, 0.005}, {0, 0.005}}, stand(q(-0.045, 0.012).p, pack.n, {1, 1, 1}, Y), sc, {.cols = 18});
      sweep(c.m(g), {q(-0.045, 0.012, 0.026).p, q(-0.037, 0.022, 0.026).p}, 0.0018, sc, {.cols = 4, .caps = true});
      for (int i = 0; i < 3; i++) {
        slab(c.m("joint"), q(0.004 + 0.021 * i, 0.02), Y, 0.013, 0.02, 0.006, sc);
        slab(c.m("ring"), q(0.004 + 0.021 * i, i == 1 ? 0.014 : 0.026, 0.024), Y, 0.006, 0.008, 0.007, sc);
      }
      lamp(c, q(0.026, -0.022), Y, 0.055, 0.017, sc, "joint", g, 0.004);
      for (const double s : {1, -1}) {
        port(c.m("ring"), q(s * 0.05, -0.05, 0.004).p, Vec3(0, -1, 0.15).normalize(), 0.0115, 0.016, sc, 10);
        if (c.torn() && s > 0) continue;
        const List<Vec3> hose{
          q(s * 0.05, -0.064, 0.006).p,
          on(t, t.m("waist", 0.025), FRONT + s * 0.6, front + 0.02).p,
          on(t, t.m("waist", 0.03), FRONT + s * 1.2, front + 0.014).p,
          on(t, t.m("ribs", 0.0), FRONT + s * 1.9, front + 0.01).p,
          on(t, t.m("chest", -0.04), FRONT + s * 2.5, front + 0.008).p,
        };
        sweep(c.m("joint"), smooth(hose, 8), [](double f) { return 0.0085 * (1 + 0.09 * sin(f * 190)); }, sk, {.cols = 8, .caps = true});
      }
      // patches: one on the flank, stitched, one over the shoulder blade
      const Fit patched = [=](double th, double tt) { return fit(th, tt) + 0.0016; };
      c.loft("second", t, {.from = t.m("waist", -0.045), .to = t.m("waist", 0.035), .rows = 6, .cols = 9, .theta = V2{FRONT - 1.35, FRONT - 0.72}, .offset = lying(patched), .tear = false});
      c.loft("second", t, {.from = t.m("chest", -0.03), .to = t.m("chest", 0.045), .rows = 6, .cols = 9, .theta = V2{BACK + 0.18, BACK + 0.9}, .offset = lying(patched), .tear = false});
      for (int i = 0; i < 5; i++) {
        const double a = FRONT - 1.3 + 0.13 * i;
        strokes(c, "ink", t, [=](double th, double tt) { return patched(th, tt) + 0.0004; }, {{t.m("waist", -0.05), t.m("waist", -0.038), a, a}, {t.m("waist", 0.028), t.m("waist", 0.042), a, a}}, {.width = 0.0016, .taper = false, .n = 3});
      }
      // sample tubes in loops on the left of the belly
      for (int i = 0; i < 4; i++) {
        if (c.ragged() && i == 2) continue;
        const double a = FRONT + 0.72 + 0.17 * i, y = t.m("waist", -0.035);
        const Pt p = on(t, y, a, fit(a, y) + 0.0105);
        const Skin s = skinAt(t, y);
        const auto up = [&](double v) { return p.p.clone().add(Vec3(0, v, 0)); };
        sweep(c.m("tube"), {up(-0.034), up(0.026)}, 0.0088, s, {.cols = 10, .caps = true});
        ball(c.m("rock"), facing(up(-0.018), p.n, {0.0062, 0.011, 0.0062}), s, {.rows = 5, .cols = 7});
        sweep(c.m("ring"), {up(0.026), up(0.036)}, 0.0096, s, {.cols = 10, .caps = true});
      }
      band(c, "joint", t, t.m("waist", -0.042), t.m("waist", -0.026), 0, 0, {.cols = 12, .steps = 2, .theta = V2{FRONT + 0.6, FRONT + 1.36}, .offset = [=](double, double th, double tt) { return fit(th, tt) + 0.0205; }, .tear = false});
      // arms: cloth between rings, bellows at the elbow, one elbow from another suit
      const double w = arm.m("wrist", -0.004), el = arm.m("elbow");
      const Fit sl = fitted(c, O - 0.001, {.tight = 0.006, .slack = 0.008, .folds = 0.002});
      fittedSleeves(c, "main", w, sl, {.ink = "ink", .neck = [=] { return nk; }});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const bool left = side == Side::L;
        const Fit over = [=](double th, double y) { return sl(th, y) + 0.0006; };
        bellows(c, left ? "joint" : "second", tube, el - 0.045 / AL, el + 0.05 / AL, over, 0.0055, 0.016);
        bellows(c, "joint", tube, arm.m("shoulder", 0.045), arm.m("shoulder", 0.085), over, 0.005, 0.014);
        band(c, "ring", tube, w - 0.03 / AL, w + 0.004 / AL, 0, 0, {.steps = 6, .offset = [=](double k, double th, double y) { return sl(th, y) + 0.006 * pow(sin(PI * k), 0.3); }, .tear = false});
        if (!left) return;
        // a small box on the left forearm, its lamp towards the wearer
        const double at = el + 0.1 / AL, out = 120 * DEG;
        const Pt p = on(tube, at, out, sl(2, el) + 0.007);
        const Vec3 up = on(tube, el, out, 0).p.clone().sub(on(tube, w, out, 0).p).normalize();
        const Skin s = skinAt(tube, at);
        block(c.m("box"), p, up, 0.045, 0.07, 0.016, s, 0.9);
        lamp(c, {p.p.clone().addScaledVector(p.n, 0.0085), p.n}, up, 0.03, 0.036, s, "joint", g, 0.002);
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.015), c.t.torso.m("neckBase", 0.0)), armCover(c.t.armL.m("wrist", -0.008))); },
  });

  registerPart({
    .id = "prospectorhelm",
    .slot = "hat",
    .filed = filed("scifi"),
    .label = "Prospector's helmet",
    .about = "A dented iron pot of a helmet with a small square window behind bars, two lamps on brackets and a crack in the glass mended with resin: outside air has been trying to get in for nineteen years.",
    .walks = {"labourer", "traveller", "rogue"},
    .tags = {"closed", "sealed"},
    .channels = {
      {"main", {.label = "Shell", .color = "#b98a3c", .kind = "metal"}},
      {"ring", {.label = "Rings, bars & brackets", .color = "#77797b", .kind = "metal"}},
      {"glass", {.label = "Window", .color = "#a8d4d8", .kind = "glass", .opacity = 0.34}},
      {"dark", {.label = "Hoses & seals", .color = "#26241f", .kind = "rubber"}},
      {"glow", glowing("#ffe2a0", "Lamps")},
    },
    .hat = HatDef{.hair = "tuck", .hidesEars = true},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, y0 = 0.17, y1 = c.t.head.m("brow") + 0.13, A = 0.86;
      const Skin hd = c.rigid(Head);
      const Fit S = [=, egg = eggShell(c, 0.058)](double th, double t) { return min(egg(th, t), 0.075 * hs); };
      const auto P = [&](double t, double th, double o = 0) {
        const Pt q = onHead(c, t, th, 0);
        return q.p.clone().addScaledVector(q.n, S(th, t) + o * hs);
      };
      // the shell, open at the window
      c.loft("main", "head", {.from = 0.02, .to = 1, .rows = 26, .cols = 52, .theta = V2{FRONT + A, FRONT + TAU - A}, .offset = lying(S), .tear = false});
      c.loft("main", "head", {.from = y1, .to = 1, .rows = 10, .cols = 20, .theta = V2{FRONT - A, FRONT + A}, .offset = lying(S), .tear = false});
      c.loft("main", "head", {.from = 0.02, .to = y0, .rows = 4, .cols = 20, .theta = V2{FRONT - A, FRONT + A}, .offset = lying(S), .tear = false});
      c.loft("glass", "head", {.from = y0, .to = y1, .rows = 12, .cols = 20, .theta = V2{FRONT - A, FRONT + A}, .offset = [=](double, double th, double t) { return S(th, t) - 0.003 * hs; }, .tear = false});
      const int N = 9;
      const List<Vec3> rim = joined({
        mapped(spread(-1, 1, N), [&](double u) { return P(y0, FRONT + u * A); }),
        mapped(spread(0.12, 0.88, 7), [&](double v) { return P(lerp(y0, y1, v), FRONT + A); }),
        mapped(spread(1, -1, N), [&](double u) { return P(y1, FRONT + u * A); }),
        mapped(spread(0.88, 0.12, 7), [&](double v) { return P(lerp(y0, y1, v), FRONT - A); }),
      });
      sweep(c.m("ring"), rim, Girth(0.0085 * hs, 0.0085 * hs), hd, {.closed = true, .cols = 7});
      for (const double u : c.ragged() ? Doubles{-0.36, 0.36} : Doubles{-0.36, 0.0, 0.36})
        sweep(c.m("ring"), mapped(spread(0, 1, 9), [&](double v) { return P(lerp(y0, y1, v), FRONT + u * A, 0.012 * pow(sin(PI * v), 0.5)); }), 0.0042 * hs, hd, {.cols = 6});
      // rivets round the window, a ridge over the crown, the neck ring with its hoses
      for (int i = 0; i < static_cast<int>(rim.size()); i += 2)
        if (!(c.torn() && c.rand(i) < 0.4)) ball(c.m("main"), facing(rim[i].clone().add(Vec3(0, 0, 0.006 * hs)), Z, 0.0042 * hs), hd, {.rows = 4, .cols = 7});
      sweep(c.m("ring"), joined({
        mapped(spread(y1 + 0.04, 1, 8), [&](double t) { return P(t, FRONT, 0.002); }),
        mapped(spread(0.98, 0.12, 14), [&](double t) { return P(t, BACK, 0.002); }),
      }), Girth(0.014 * hs, 0.006 * hs), hd, {.cols = 6, .caps = true, .up = X});
      piping(c, "ring", "head", [](double f) { return V2{0.035, f * TAU}; }, [=](double th, double t) { return S(th, t) - 0.004 * hs; }, 0.0115 * hs, 60, 8);
      for (const double s : {1, -1}) {
        lathe(c.m("ring"), {{0.034, -0.004}, {0.034, 0.008}, {0.026, 0.014}, {0.012, 0.015}, {0, 0.015}}, stand(P(0.46, FRONT + s * 1.62), Vec3(s, 0, 0), {hs, hs, hs}, Y), hd, {.cols = 18});
        if (c.torn() && s < 0) continue;
        // the lamps, up beside the brow, looking forward
        const Vec3 b = P(y1 + 0.02, FRONT + s * 1.18, 0.024), ahead = Vec3(0, -0.05, 1).normalize();
        const Mat4 m = stand(b, ahead, {hs, hs, hs}, Y);
        sweep(c.m("ring"), {P(y1 - 0.08, FRONT + s * 1.3, 0), P(y1 - 0.03, FRONT + s * 1.24, 0.018), b}, 0.006 * hs, hd, {.cols = 6});
        lathe(c.m("ring"), {{0, -0.03}, {0.012, -0.028}, {0.02, -0.01}, {0.022, 0.012}, {0.019, 0.013}, {0.018, 0.009}}, m, hd, {.cols = 14});
        lathe(c.m(lit(c, "dark", s > 0 ? 3 : 5)), {{0.018, 0.009}, {0, 0.012}}, m, hd, {.cols = 12});
        const List<Vec3> hose{P(0.2, FRONT + s * 1.62, 0.004), P(0.1, FRONT + s * 1.9, 0.022), P(0.07, FRONT + s * 2.5, 0.02), P(0.1, FRONT + s * 2.95, 0.006)};
        sweep(c.m("dark"), smooth(hose, 6), [=](double f) { return 0.0095 * hs * (1 + 0.08 * sin(f * 120)); }, hd, {.cols = 8, .caps = true});
      }
      // the mended crack
      if (c.ragged()) {
        const double t = lerp(y0, y1, 0.66), a = FRONT + 0.42;
        for (const auto& [dt, da] : {V2{0.12, 0.2}, V2{-0.16, 0.12}, V2{0.03, -0.3}, V2{-0.08, -0.16}})
          sweep(c.m("dark"), {P(t, a, -0.001), P(t + dt * 0.5, a + da * 0.6, -0.001), P(t + dt, a + da, -0.001)}, [=](double f) { return 0.0016 * hs * (1 - 0.7 * f); }, hd, {.cols = 4});
      }
    },
  });

  registerPart({
    .id = "fincrest",
    .slot = "hat",
    .filed = filed("scifi fantasy | horror"),
    .label = "Fin on the head",
    .about = "A sail of skin on seven spines from the brow to the nape, and a smaller one behind each ear: raised for joy, for anger and for rain. It takes the place of hair.",
    .walks = {"townsfolk", "learned", "guard", "rogue", "performer"},
    .channels = {{"main", {.label = "Skin of the fin", .color = "#d9764a", .kind = "plastic"}}, {"spine", {.label = "Spines", .color = "#7a3426", .kind = "plastic"}}, {"spot", {.label = "Spots", .color = "#f2c46a", .kind = "plastic"}}},
    .hat = HatDef{.hair = "hide"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, brow = c.t.head.m("brow") + 0.12, total = 1 - brow + 0.72;
      const Skin hd = c.rigid(Head);
      const int N = 7;
      // from the brow over the crown to the nape: the place on the head at `f` of the way
      const auto arc = [=](double f) {
        const double s = f * total;
        return s < 1 - brow ? V2{brow + s, FRONT} : V2{1 - (s - (1 - brow)), BACK};
      };
      const auto P = [&](double f, double v, double x) {
        const V2 place = arc(clamp(f, 0, 1));
        const Pt q = onHead(c, min(place[0], 0.999), place[1], 0);
        const double k = mod(f * (N - 1), 1), notch = 1 - 0.2 * sin(PI * k), tear = c.torn() && f > 0.32 && f < 0.5 ? 0.45 : 1;
        const double h = 0.088 * pow(sin(PI * lerp(0.1, 0.94, pow(f, 0.85))), 0.8) * notch * tear;
        const Vec3 up = q.n.clone().lerp(Vec3(0, 0.75, -0.66), 0.35 * v).normalize();
        return q.p.clone().addScaledVector(up, (-0.003 + v * h) * hs).add(Vec3(x * hs, 0, 0));
      };
      for (const double x : {0.0022, -0.0022}) sheet(c.m("main"), 6, 66, [&](double u, double v, Vec3& q) { q = P(u, v, x * (1 - 0.7 * v)); }, [&] { return hd; }, Vec3(x > 0 ? 1 : -1, 0, 0));
      for (int i = 0; i < N; i++) {
        if (c.ragged() && i == 4) continue;
        const double f = double(i) / (N - 1);
        sweep(c.m("spine"), mapped(spread(0, 1.07, 6), [&](double v) { return P(f, v, 0); }), [=](double k) { return 0.0056 * hs * (1 - 0.7 * k); }, hd, {.cols = 6, .caps = true});
      }
      for (int i = 0; i < N - 1; i++)
        for (const double s : {1, -1}) ball(c.m("spot"), facing(P((i + 0.5) / (N - 1), 0.46, s * 0.0022), Vec3(s, 0, 0), {0.0075 * hs, 0.0075 * hs, 0.0014 * hs}), hd, {.rows = 3, .cols = 9});
      // the small ones behind the ears
      for (const double s : {1, -1}) {
        if (c.torn() && s < 0) continue;
        const auto E = [&](double f, double v) {
          const Pt q = onHead(c, lerp(0.24, 0.62, f), FRONT + s * 1.98, 0);
          const double k = mod(f * 3, 1), h = 0.046 * sin(PI * lerp(0.12, 0.92, f)) * (1 - 0.22 * sin(PI * k));
          return q.p.clone().addScaledVector(q.n.clone().add(Vec3(0, 0.1, -0.55)).normalize(), (-0.002 + v * h) * hs);
        };
        for (const double o : {1, -1}) sheet(c.m("main"), 4, 18, [&](double u, double v, Vec3& q) { q = E(u, v).add(Vec3(0, 0, o * 0.0014 * hs * (1 - 0.6 * v))); }, [&] { return hd; }, Vec3(0, 0, o));
        for (int i = 0; i < 4; i++) sweep(c.m("spine"), {E(i / 3.0, 0), E(i / 3.0, 0.5), E(i / 3.0, 1.08)}, [=](double k) { return 0.0036 * hs * (1 - 0.7 * k); }, hd, {.cols = 5, .caps = true});
      }
    },
  });

  registerPart({
    .id = "ridgecrest",
    .slot = "hat",
    .filed = filed("scifi fantasy | horror"),
    .label = "Bony ridges on the head",
    .about = "Plates of horn in three rows, from the bridge of the nose over the crown and down to the nape, the middle one the tallest: a people that settles most things by leaning forward.",
    .walks = {"guard", "labourer", "rogue", "learned", "townsfolk"},
    .channels = {{"main", {.label = "Plates", .color = "#8a6a52", .kind = "plastic"}}, {"edge", {.label = "Edges", .color = "#c9ad88", .kind = "plastic"}}},
    .hat = HatDef{.hair = "hide"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, brow = c.t.head.m("brow") + 0.015;
      const Skin hd = c.rigid(Head);
      // a row of `n` plates `off` beside the middle, from a place on the forehead to `back` behind the crown; `gone` are missing
      const auto row = [&](double off, int n, double from, double back, double size, const List<int>& gone) {
        const double total = 1 - from + back;
        for (int i = 0; i < n; i++) {
          if (includes(gone, i)) continue;
          const double f = double(i) / (n - 1), s = f * total;
          const bool front = s < 1 - from;
          const double t = front ? from + s : 1 - (s - (1 - from)), beside = off / max(0.35, sin(PI * clamp(t, 0.1, 0.9))), th = front ? FRONT - beside : BACK + beside;
          const Pt q = onHead(c, min(t, 0.985), th, -0.002);
          const double k = size * (0.62 + 0.55 * sin(PI * pow(f, 0.75)));
          const auto near = [&](double d) { return onHead(c, clamp(front ? t + d : t - d, 0.02, 0.985), th, 0).p; };
          const Vec3 dir = near(0.05).sub(near(-0.03)).normalize();
          const auto P = [&](double a, double h) { return q.p.clone().addScaledVector(dir, a * k * hs).addScaledVector(q.n, h * k * hs); };
          // a plate: broad at the foot, an edge along the top that leans back
          sweep(c.m("main"), {P(-1.0, 0), P(-0.4, 0.5), P(0.35, 0.62), P(1.15, 0.42)}, [=](double f) { return Girth((0.62 * sin(PI * lerp(0.1, 0.86, f)) + 0.05) * k * hs, (0.6 * sin(PI * lerp(0.12, 0.9, f)) + 0.05) * k * hs); }, hd, {.cols = 8, .caps = true, .up = q.n});
          sweep(c.m("edge"), {P(-0.55, 0.72), P(0.0, 1.08), P(0.6, 1.12), P(1.2, 0.75)}, [=](double f) { return 0.13 * k * hs * sin(PI * lerp(0.15, 0.9, f)); }, hd, {.cols = 6, .caps = true, .up = q.n});
        }
      };
      row(0, 10, brow, 0.68, 0.0235, c.torn() ? List<int>{3, 6} : c.ragged() ? List<int>{6} : List<int>{});
      for (const double s : {1, -1}) row(s * 0.42, 7, brow + 0.16, 0.42, 0.0155, c.torn() && s > 0 ? List<int>{2, 3} : List<int>{});
      // knuckles of bone over the brows
      for (const double s : {1, -1})
        for (int i = 0; i < 4; i++) {
          const Pt q = onHead(c, brow + 0.012 + 0.02 * sin(i), FRONT + s * (0.24 + 0.17 * i), 0);
          ball(c.m("main"), facing(q.p, q.n, {0.0115 * hs, 0.0072 * hs, 0.0058 * hs}, s * 0.25), hd, {.rows = 5, .cols = 8});
        }
    },
  });

  registerPart({
    .id = "cryowraps",
    .slot = "top",
    .filed = filed("scifi"),
    .label = "Cold-sleep wraps, top",
    .about = "Wide bands of pale cloth wound round the trunk and the arms, with a woven cooling line between them and a few round pads where the wires were: what one wakes up in, after a hundred and forty years, with nobody about.",
    .walks = {"traveller", "learned", "labourer", "townsfolk"},
    .tags = {"skintight", "sleeves"},
    .channels = {{"main", {.label = "Bands", .color = "#dfe6e8"}}, {"line", {.label = "Cooling line", .color = "#5fb4c9", .kind = "rubber"}}, {"pad", {.label = "Pads", .color = "#c3cbd0", .kind = "plastic"}}, {"glow", glowing("#9ae8ff")}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.under + 0.0012, hem = t.m("hips", 0.02), top = t.m("chest", 0.05);
      const Fit F = [=] { return O; };
      const Str g = lit(c, "pad");
      wound(c, "main", t, hem, top, L, F, {.pitch = 0.044, .tilt = 0.014});
      // the cooling line, down the front in loops, and the pads
      piping(c, "line", t, [=](double f) { return V2{lerp(top - 0.02 / L, hem + 0.03 / L, f), FRONT + 0.52 * sin(f * 15)}; }, O + 0.0022, 0.0056, 90, 8);
      for (const V2& pad : {V2{t.m("chest", -0.005), FRONT + 0.6}, V2{t.m("chest", -0.03), FRONT - 0.78}, V2{t.m("waist", 0.02), FRONT + 0.95}}) {
        const Pt p = on(t, pad[0], pad[1], O + 0.003);
        lathe(c.m("pad"), {{0.017, 0}, {0.016, 0.0035}, {0.007, 0.0045}, {0.006, 0.008}, {0, 0.0085}}, stand(p.p, p.n, {1, 1, 1}, Y), skinAt(t, pad[0]), {.cols = 14});
      }
      if (!c.torn()) {
        const Pt p = on(t, t.m("chest", 0.02), BACK, O + 0.008);
        const Skin s = skinAt(t, t.m("chest"));
        block(c.m("pad"), p, Y, 0.05, 0.06, 0.014, s, 0.9);
        lamp(c, {p.p.clone().addScaledVector(p.n, 0.0072), p.n}, Y, 0.03, 0.01, s, "line", g, 0.002);
      }
      c.sides([&](Side side, double sgn, SideBone bone) {
        const Tube& tube = c.tube("arm", side);
        // one end has come undone and hangs from the elbow
        const bool undone = c.ragged() && sgn > 0;
        const double w = arm.m("wrist", -0.002), from = undone ? arm.m("elbow", 0.03) : arm.m("shoulder", 0.035);
        wound(c, "main", tube, from, w, AL, F, {.pitch = 0.031, .tilt = 0.008, .seed = sgn > 0 ? 3.0 : 5.0});
        piping(c, "line", tube, [=](double f) { return V2{lerp(from + 0.02 / AL, w - 0.02 / AL, f), 90 * DEG + 0.5 * sin(f * 13)}; }, O + 0.002, 0.0048, 50, 7);
        if (!undone) return;
        const Pt q = on(tube, from, 300 * DEG, O + 0.004);
        ribbon(c.m("main"), {q, {q.p.clone().add(Vec3(0.012, -0.05, -0.01)), q.n}, {q.p.clone().add(Vec3(0.006, -0.12, -0.004)), q.n}}, 0.013, 0.002, c.rigid(bone("LowerArm")));
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.02), c.t.torso.m("chest", 0.03)), c.ragged() ? List<Cover>{} : armCover(c.t.armL.m("wrist", -0.006))); },
  });

  registerPart({
    .id = "cryolegs",
    .slot = "bottom",
    .filed = filed("scifi"),
    .label = "Cold-sleep wraps, legs",
    .about = "The same pale bands from the waist to the ankles, over short trunks, the cooling line wound in with them.",
    .walks = {"traveller", "learned", "labourer", "townsfolk"},
    .tags = {"trousers"},
    .channels = {{"main", {.label = "Bands", .color = "#dfe6e8"}}, {"line", {.label = "Cooling line", .color = "#5fb4c9", .kind = "rubber"}}},
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const double O = LAYER.under + 0.0008, LL = leg.length, end = leg.m("ankle", 0.008);
      const Fit F = [=] { return O + 0.0004; };
      const double top = seat(c, "main", O + 0.001, 0.0);
      trouserLegs(c, "main", leg.m("hip", 0.09), O + 0.001, 0.002, 14, false);
      band(c, "main", c.t.torso, top - 0.05, top + 0.004, O + 0.0012, 0.0022);
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const double a = leg.m("hip", 0.075), stop = c.torn() && sgn > 0 ? leg.m("knee", -0.02) : end;
        wound(c, "main", tube, a, stop, LL, F, {.pitch = 0.043, .tilt = 0.011, .seed = sgn > 0 ? 7.0 : 9.0});
        piping(c, "line", tube, [=](double f) { return V2{lerp(a + 0.02 / LL, stop - 0.03 / LL, f), FRONT + (outer(sgn) == 0 ? -0.35 : 0.35) + 0.42 * sin(f * 17)}; }, O + 0.0022, 0.0054, 80, 8);
      });
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt")), legCover(c.t.legL.m("hip", 0.09))); },
  });

  registerPart({
    .id = "arenarig",
    .slot = "harness",
    .filed = filed("scifi wasteland"),
    .label = "Arena fighter's rig",
    .about = "One arm in plate up to the ear, the rest bare: a great lamed shoulder with a number on it, held by two straps that meet in a lit boss on the breastbone, which goes dark when the referee says so.",
    .walks = {"guard", "performer", "rogue"},
    .tags = {"armor"},
    .channels = {{"main", {.label = "Plate", .color = "#8a3a2c", .kind = "metal"}}, {"edge", {.label = "Edges & boss", .color = "#c9a24e", .kind = "metal"}}, {"strap", {.label = "Straps", .color = "#2c2420", .kind = "leather"}}, {"number", {.label = "Number", .color = "#efe6d2", .kind = "plastic"}}, {"glow", glowing("#ff5a3a")}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const Dims& d = c.d;
      const double G = topGap(c) + 0.004, AL = arm.length;
      const auto sk = torsoSkin(c);
      const Str g = lit(c, "strap");
      // straps: from the boss up over both shoulders, round under each arm, and behind to a ring
      const Pt boss = on(t, t.m("chest", -0.015), FRONT, G + 0.004), rear = on(t, t.m("chest", 0.0), BACK, G + 0.004);
      const Ease ease = topEase(c);
      const auto y = [&](double f) { return t.m("chest", lerp(-0.02, -0.075, sin(PI * f))); };
      for (const double s : {1, -1}) {
        List<Pt> up{
          boss,
          on(t, t.m("chest", 0.05), FRONT + s * 0.42, G),
          on(t, t.m("collar", -0.035), FRONT + s * 0.76, G),
          on(t, t.m("collar", 0.0), s > 0 ? 0 : PI, G),
          on(t, t.m("collar", -0.045), BACK - s * 0.7, G),
          on(t, t.m("chest", 0.04), BACK - s * 0.32, G),
          rear,
        };
        up[3].p.set(s * (d.shX - 0.07), max(up[3].p.y, d.shoulderY + 0.05 + topLayer(c)), -0.004);
        up[3].n.set(0, 1, 0);
        ribbon(c.m("strap"), up, 0.017, 0.005, sk);
        const auto round = [&](double f) { return FRONT + s * lerp(0.06, PI - 0.06, f); };
        if (!(c.torn() && s > 0)) ribbon(c.m("strap"), mapped(spread(0, 1, 9), [&](double f) { return on(t, y(f), round(f), G + ease(round(f), y(f))); }), 0.016, 0.005, sk);
        for (const double f : {0.3, 0.7})
          if (!(c.ragged() && f > 0.5)) button(c, "edge", y(f), round(f), G + ease(round(f), y(f)) + 0.004, 0.008);
      }
      const Mat4 m = stand(boss.p, boss.n, {1, 1, 1}, Y);
      const Skin sb = skinAt(t, t.m("chest"));
      lathe(c.m("edge"), {{0.044, -0.002}, {0.044, 0.007}, {0.037, 0.013}, {0.03, 0.012}, {0.028, 0.008}}, m, sb, {.cols = 24});
      lathe(c.m(g), {{0.028, 0.008}, {0.014, 0.012}, {0, 0.013}}, m, sb, {.cols = 18});
      for (int i = 0; i < 3; i++) {
        const double w = 90 * DEG + (i / 3.0) * TAU;
        const auto e = [&](double r) { return boss.p.clone().add(Vec3(cos(w) * r, sin(w) * r, 0)).addScaledVector(boss.n, 0.0135); };
        sweep(c.m("edge"), {e(0.006), e(0.032)}, 0.0034, sb, {.cols = 5, .caps = true});
      }
      ringOn(c.m("edge"), rear, 0.024, 0.005, sb);
      // the shoulder: five lames down the right arm and a guard that stands beside the neck
      const Tube& tube = c.tube("arm", Side::R);
      const double g0 = (c.has("top", "thicksleeves") ? LAYER.outer : max(LAYER.top, topGap(c))) + 0.01, a0 = arm.m("shoulder", -0.03), up = 90 * DEG;
      for (int i = 0; i < 5; i++) {
        if (c.torn() && i == 3) continue;
        const double y0 = a0 + (0.034 * i) / AL, y1 = y0 + 0.052 / AL, w = 1.75 - 0.08 * i, h = 0.017 - 0.0024 * i;
        // lower towards its two ends
        const auto bow = [=](double th) { return 1 - 0.5 * pow(abs(th - up) / w, 4); };
        c.loft("main", tube, {.from = y0, .to = y1, .rows = 6, .cols = 24, .theta = V2{up - w, up + w}, .offset = [=](double k, double th) { return g0 + h * (0.45 + 0.55 * sin(PI * lerp(0.15, 0.7, k))) * bow(th) + 0.004 * k; }, .lipStart = 0.003, .lipEnd = 0.005, .tear = false});
        piping(c, "edge", tube, [=](double f) { return V2{y1 - 0.002 / AL, up + lerp(-w, w, f)}; }, [=](double th) { return g0 + h * 0.86 * bow(th) + 0.0045; }, 0.0032, 26, 5);
      }
      for (int i = 0; i < 2; i++) {
        const double y0 = arm.m("elbow", 0.02 + 0.05 * i), y1 = y0 + 0.062 / AL;
        c.loft("main", tube, {.from = y0, .to = y1, .rows = 5, .cols = 20, .theta = V2{up - 1.5, up + 1.5}, .offset = [=](double k) { return g0 - 0.004 + 0.007 * sin(PI * lerp(0.2, 0.7, k)); }, .lipStart = 0.003, .lipEnd = 0.004, .tear = false});
        band(c, "strap", tube, y0 + 0.02 / AL, y0 + 0.036 / AL, g0 - 0.006, 0.003, {.tear = false});
      }
      if (!c.torn()) {
        const Skin sh = c.rigid(Chest);
        const auto guard = [&](double u, double v) {
          const double a = lerp(-1.0, 1.15, u), x = -(d.shX - 0.052 + 0.034 * v), z = -0.012 + 0.092 * sin(a), y = d.shoulderY + 0.045 + topLayer(c) + v * 0.082 * pow(cos(a * 0.92), 0.7);
          return Vec3(x + 0.02 * (1 - cos(a)), y, z);
        };
        for (const double o : {1, -1}) sheet(c.m("main"), 5, 16, [&](double u, double v, Vec3& q) { q = guard(u, v).add(Vec3(o * 0.0026, 0, 0)); }, [&] { return sh; }, Vec3(o, 0, 0));
        sweep(c.m("edge"), mapped(spread(0, 1, 17), [&](double u) { return guard(u, 1); }), 0.0042, sh, {.cols = 6, .caps = true});
      }
      // the number: two strokes and a bar on the big lame
      for (const V2& line : {V2{-0.3, -0.3}, V2{-0.05, -0.05}, V2{0.14, 0.4}})
        piping(c, "number", tube, [=](double f) { return V2{a0 + lerp(0.006, 0.026, f) / AL, up + lerp(line[0], line[1], f)}; }, g0 + 0.0155, 0.0036, 5, 5);
    },
  });

  registerPart({
    .id = "arenahelm",
    .slot = "hat",
    .filed = filed("scifi wasteland"),
    .label = "Arena fighter's helmet",
    .about = "A closed helmet with a slit in the shape of a T that shines from inside and a blade of metal over the crown like half a wheel: the crowd in the ninety-first row has to know who that is.",
    .walks = {"guard", "performer", "rogue"},
    .tags = {"closed"},
    .channels = {{"main", {.label = "Helmet", .color = "#8a3a2c", .kind = "metal"}}, {"edge", {.label = "Crest & edges", .color = "#c9a24e", .kind = "metal"}}, {"dark", {.label = "Slit", .color = "#141316", .kind = "rubber"}}, {"glow", glowing("#ff5a3a")}},
    .hat = HatDef{.hair = "hide", .hidesEars = true},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, eye = c.t.head.m("eyes");
      const Skin hd = c.rigid(Head);
      const Fit F = [=, egg = eggShell(c, 0.034), nose = noseClear(c)](double th, double t) { return max(egg(th, t), nose(th, t) + 0.012 * hs); };
      // a keel down the front of the lower half
      const Fit keel = [=](double th, double t) { return 0.006 * hs * near(th, FRONT, 0.5) * smoothstep(0.55, 0.2, t); };
      const Line low = [](double th) { return 0.03 + 0.05 * smoothstep(60, 150, fromFront(th)); };
      c.loft("main", "head", {.from = low, .to = 1, .rows = 32, .cols = 64, .offset = [=](double, double th, double t) { return F(th, t) + keel(th, t); }, .lipStart = 0.008, .tear = false});
      piping(c, "edge", "head", [&](double f) { const double th = f * TAU; return V2{low(th) + 0.012, th}; }, [=](double th, double t) { return F(th, t) + 0.001 * hs + keel(th, t); }, 0.0048 * hs, 70, 5);
      // the slit: a dark T, a lit one in it, a raised edge
      const Str g = lit(c, "dark");
      const auto slit = [&](const Str& ch, double k, double o) {
        const double half = 0.92 * (0.9 + 0.1 * k);
        c.loft(ch, "head", {
          .from = [=](double th) { return eye - 0.035 * k - 0.045 * abs(th - FRONT) * k; },
          .to = [=](double th) { return eye + 0.04 * k + 0.02 * abs(th - FRONT); },
          .rows = 5,
          .cols = 22,
          .theta = V2{FRONT - half, FRONT + half},
          .offset = [=](double, double th, double t) { return F(th, t) + keel(th, t) + o * hs; },
          .tear = false,
        });
        c.loft(ch, "head", {.from = 0.09 + 0.02 * (1 - k), .to = eye - 0.02, .rows = 8, .cols = 4, .theta = V2{FRONT - 0.13 * k, FRONT + 0.13 * k}, .offset = [=](double, double th, double t) { return F(th, t) + keel(th, t) + (o + 0.0003) * hs; }, .tear = false});
      };
      slit("edge", 1.3, 0.0012);
      slit("dark", 1.0, 0.0024);
      if (!c.torn()) slit(g, 0.55, 0.0034);
      for (const double s : {1, -1}) {
        for (int i = 0; i < 4; i++)
          if (!(c.ragged() && i == 1)) piping(c, "dark", "head", [=](double f) { return V2{lerp(0.13, 0.27, f) + 0.012 * i, FRONT + s * (0.42 + 0.15 * i)}; }, [=](double th, double t) { return F(th, t) - 0.0004 * hs; }, 0.0032 * hs, 6, 5);
        const double at = eye - 0.02, th = FRONT + s * 1.66;
        const Pt q = onHead(c, at, th, 0);
        lathe(c.m("edge"), {{0.027, -0.004}, {0.027, 0.005}, {0.019, 0.01}, {0, 0.011}}, stand(q.p.clone().addScaledVector(q.n, F(th, at)), Vec3(s, 0, 0), {hs, hs, hs}, Y), hd, {.cols = 16});
      }
      // the crest: half a wheel on its edge
      const double from = eye + 0.2, total = 1 - from + 0.62;
      const auto C = [&](double f, double v, double x) {
        const double s = f * total;
        const bool front = s < 1 - from;
        const double t = min(front ? from + s : 1 - (s - (1 - from)), 0.999), th = front ? FRONT : BACK;
        const Pt q = onHead(c, t, th, 0);
        const double h = 0.066 * pow(sin(PI * lerp(0.06, 0.95, f)), 0.65) * (c.torn() && f > 0.55 ? 0.35 : 1);
        return q.p.clone().addScaledVector(q.n, F(th, t) + (-0.004 + v * h) * hs).add(Vec3(x * hs, 0, 0));
      };
      for (const double x : {0.005, -0.005}) sheet(c.m("edge"), 5, 44, [&](double u, double v, Vec3& q) { q = C(u, v, x * (1 - 0.75 * v)); }, [&] { return hd; }, Vec3(x > 0 ? 1 : -1, 0, 0));
      sweep(c.m("edge"), mapped(spread(0, 1, 36), [&](double f) { return C(f, 1, 0); }), 0.0026 * hs, hd, {.cols = 5, .caps = true});
      for (int i = 1; i < 8; i++)
        for (const double s : {1, -1}) sweep(c.m("main"), {C(i / 8.0, 0.15, s * 0.0052), C(i / 8.0, 0.85, s * 0.0028)}, 0.0022 * hs, hd, {.cols = 4, .caps = true});
    },
  });

  registerPart({
    .id = "hivesuit",
    .slot = "top",
    .filed = filed("scifi | horror"),
    .label = "Hive worker's suit, top",
    .about = "Rings of brown shell over a black quilt, the same for all of them, with bars of light on the breast for the number and a hump of tanks between the shoulders. There is no name in it, and no pocket for anything of one's own.",
    .walks = {"labourer", "guard"},
    .tags = {"armor", "thicksleeves"},
    .channels = {{"main", {.label = "Shell", .color = "#8a6a2c", .kind = "plastic"}}, {"dark", {.label = "Quilt", .color = "#1f1c18", .kind = "rubber"}}, {"plate", {.label = "Breast & hump", .color = "#5e4720", .kind = "plastic"}}, {"glow", glowing("#ffb52e")}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double AL = arm.length, O = LAYER.top, hem = t.m("hips", 0.015), nk = t.m("neckMid", -0.004), root = t.m("neckBase", -0.004);
      const Fit F = [=] { return O; };
      const Str g = lit(c, "dark");
      bodice(c, "dark", hem, [=] { return nk; }, O);
      bellows(c, "dark", t, root, nk, [=](double, double tt) { return lerp(O, 0.006, smoothstep(root, nk, tt)); }, 0.005, 0.012);
      segments(c, "main", t, hem, t.m("chest", -0.07), 6, F, 0.0085);
      // the breast: two shells that meet in a keel, bars of light on the left one
      c.loft("plate", t, {
        .from = t.m("chest", -0.085),
        .to = [&t](double th) { return t.m("collar", -0.02 - 0.035 * near(th, FRONT, 0.5)); },
        .rows = 14,
        .cols = 48,
        .offset = [=](double k, double th) { return O + 0.0075 + 0.006 * sin(PI * k) + 0.007 * near(th, FRONT, 0.35); },
        .lipStart = 0.005,
        .lipEnd = 0.005,
        .tear = false,
      });
      for (int i = 0; i < 5; i++) strip(c, i == 2 ? "dark" : g, t, [=, &t](double f) { return V2{t.m("chest", lerp(-0.035, 0.012, f)), FRONT + 0.4 + 0.085 * i}; }, O + 0.0142, 0.0036, 6, 0.0026);
      // the hump: three shells down the spine, breathing holes along it
      for (int i = 0; i < 3; i++) {
        if (c.torn() && i == 2) continue;
        const double y = t.m("chest", 0.045 - 0.052 * i), w = 0.098 - 0.014 * i;
        const Pt p = on(t, y, BACK, O + 0.014);
        const Skin s = skinAt(t, y);
        ball(c.m("plate"), facing(p.p, p.n.clone().add(Vec3(0, 0.25, 0)).normalize(), {w, 0.047, 0.043 - 0.006 * i}), s, {.rows = 9, .cols = 16});
        for (const double x : {-1, 1}) {
          const Vec3 q = p.p.clone().add(Vec3(x * w * 0.5, -0.012, 0)).addScaledVector(p.n, 0.0345 - 0.005 * i);
          ball(c.m(i == 1 ? g : "dark"), facing(q, p.n.clone().add(Vec3(x * 0.4, 0.1, 0)).normalize(), {0.0085, 0.0085, 0.0045}), s, {.rows = 4, .cols = 9});
        }
      }
      const double w = arm.m("wrist", -0.006), el = arm.m("elbow");
      const Fit sl = fitted(c, O - 0.002, {.tight = 0.003, .slack = 0.003});
      fittedSleeves(c, "dark", w, sl, {.neck = [n = t.m("neckBase", 0)] { return n; }});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        segments(c, "main", tube, arm.m("shoulder", -0.03), arm.m("shoulder", 0.075), 3, [=](double th, double y) { return sl(th, y) + 0.004 * max(0, sin(th)); }, 0.0095, V2{90 * DEG - 1.7, 90 * DEG + 1.7}, -1);
        segments(c, "main", tube, arm.m("bicep", 0.02), el - 0.03 / AL, 2, sl, 0.0065, {}, -1);
        segments(c, "main", tube, el + 0.035 / AL, w - 0.004 / AL, 4, sl, 0.0075, {}, -1);
        for (const double s : {0.35, -0.35}) {
          const Pt p = on(tube, el - 0.002 / AL, 270 * DEG + s, sl(0, el) + 0.003);
          ball(c.m("plate"), facing(p.p, p.n, {0.017, 0.022, 0.009}), skinAt(tube, el), {.rows = 5, .cols = 9});
        }
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.015), c.t.torso.m("neckBase", 0.0)), armCover(c.t.armL.m("wrist", -0.008))); },
  });

  registerPart({
    .id = "hivelegs",
    .slot = "bottom",
    .filed = filed("scifi | horror"),
    .label = "Hive worker's suit, legs",
    .about = "The same rings of shell down each leg, with a cap on the knee and black quilting where they bend.",
    .walks = {"labourer", "guard"},
    .tags = {"trousers", "armor"},
    .channels = {{"main", {.label = "Shell", .color = "#8a6a2c", .kind = "plastic"}}, {"dark", {.label = "Quilt", .color = "#1f1c18", .kind = "rubber"}}, {"plate", {.label = "Knees & belt", .color = "#5e4720", .kind = "plastic"}}, {"glow", glowing("#ffb52e")}},
    .build = [](Ctx& c) {
      const Tube &leg = c.t.legL, &t = c.t.torso;
      const double B0 = LAYER.bottom - 0.002, LL = leg.length, end = leg.m("ankle", 0.004), knee = leg.m("knee");
      const Fit F = [=] { return B0; };
      const Str g = lit(c, "dark");
      const double top = seat(c, "dark", B0);
      trouserLegs(c, "dark", end, B0, 0.003, finer(leg, knee, 26, 0.14), c.torn());
      band(c, "plate", t, top - 0.05, top + 0.002, B0, 0.0075);
      c.loft("plate", t, {.from = t.m("hips", -0.045), .to = top - 0.03, .rows = 6, .cols = 12, .theta = V2{FRONT - 0.5, FRONT + 0.5}, .lipStart = 0.004, .warp = [=, &t](Vec3& p, double k, double th, double tt) {
        const double u = (th - FRONT) / 0.5;
        p = on(t, tt, FRONT + u * lerp(0.2, 0.6, k), B0 + 0.0085).p;
      }, .tear = false});
      strip(c, g, t, [=](double f) { return V2{top - 0.024, FRONT + lerp(-0.24, 0.24, f)}; }, B0 + 0.0085, 0.0036, 8, 0.003);
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const double o = outer(sgn);
        segments(c, "main", tube, leg.m("hip", 0.035), knee - 0.055 / LL, 5, F, 0.0085, V2{o - 2.1, o + 2.1}, -1);
        segments(c, "main", tube, knee + 0.055 / LL, end - 0.02 / LL, 6, F, 0.0078, {}, -1);
        bellows(c, "dark", tube, knee - 0.05 / LL, knee + 0.05 / LL, F, 0.0034, 0.013);
        panel(c, "plate", tube, knee - 0.045 / LL, knee + 0.045 / LL, FRONT - 0.72, FRONT + 0.72, B0 + 0.003, {.thick = 0.009, .bevel = 0.012, .rows = 6, .cols = 8});
        if (lost(c, sgn > 0 ? 1 : 2)) return;
        const Pt p = on(tube, knee, FRONT, B0 + 0.0125);
        ball(c.m(g), facing(p.p, p.n, {0.0085, 0.0085, 0.0035}), skinAt(tube, knee), {.rows = 4, .cols = 9});
      });
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.035)), legCover(c.t.legL.m("ankle", -0.004))); },
  });

  registerPart({
    .id = "hivehelm",
    .slot = "hat",
    .filed = filed("scifi | horror"),
    .label = "Hive worker's helmet",
    .about = "A smooth brown helmet with two great faceted eyes, a mouth of plates and a pair of jointed feelers that lean towards whoever is giving the orders.",
    .walks = {"labourer", "guard"},
    .tags = {"closed", "sealed"},
    .channels = {{"main", {.label = "Shell", .color = "#8a6a2c", .kind = "plastic"}}, {"plate", {.label = "Jaw & crest", .color = "#5e4720", .kind = "plastic"}}, {"eye", {.label = "Eyes", .color = "#ffb52e", .kind = "glow"}}, {"facet", {.label = "Facets", .color = "#3a2a10", .kind = "rubber"}}, {"dark", {.label = "Joints", .color = "#1f1c18", .kind = "rubber"}}},
    .hat = HatDef{.hair = "hide", .hidesEars = true},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, eye = c.t.head.m("eyes");
      const Skin hd = c.rigid(Head);
      const Fit F = [=, egg = eggShell(c, 0.033), nose = noseClear(c)](double th, double t) { return max(egg(th, t), nose(th, t) + 0.01 * hs) + 0.014 * hs * near(th, FRONT, 0.6) * smoothstep(0.5, 0.15, t); };
      const auto P = [&](double t, double th, double o = 0) {
        const Pt q = onHead(c, t, th, 0);
        return q.p.clone().addScaledVector(q.n, F(th, t) + o * hs);
      };
      c.loft("main", "head", {.from = 0.05, .to = 1, .rows = 30, .cols = 60, .offset = lying(F), .lipStart = 0.007, .tear = false});
      // the eyes: big ovals raked back, dark lattice over the light
      for (const double s : {1, -1}) {
        const double a = FRONT + s * 0.72, y = eye + 0.03;
        const auto E = [&](double u, double v, double o) { return P(y + 0.17 * v + 0.05 * u, a + s * 0.42 * u, 0.0025 + o + 0.013 * (1 - min(1, u * u + v * v))); };
        sheet(c.m(c.torn() && s > 0 ? "facet" : "eye"), 6, 26, [&](double u, double v, Vec3& q) { q = E(v * cos(u * TAU), v * sin(u * TAU), 0); }, [&] { return hd; }, Vec3(s * 0.6, 0, 1));
        List<Vec3> rim = mapped(spread(0, TAU, 31), [&](double w) { return E(cos(w), sin(w), 0.001); });
        rim.pop_back();
        sweep(c.m("plate"), rim, 0.0046 * hs, hd, {.closed = true, .cols = 6});
        for (int i = -2; i <= 2; i++)
          for (const double dir : {1, -1}) {
            const double k = i * 0.36, h = sqrt(max(0, 1 - k * k)) * 0.95, r = SQRT1_2;
            sweep(c.m("facet"), mapped(spread(-h, h, 9), [&](double q) { return E(k * r + dir * q * r, q * r - dir * k * r, 0.0006); }), 0.0011 * hs, hd, {.cols = 4});
          }
      }
      // the jaw: plates that shut sideways, slits between them
      for (const double s : {1, -1})
        for (int i = 0; i < 3; i++) {
          if (c.ragged() && s < 0 && i == 1) continue;
          c.loft("plate", "head", {
            .from = 0.075,
            .to = 0.33 - 0.03 * i,
            .rows = 6,
            .cols = 5,
            .theta = s > 0 ? V2{FRONT + 0.03 + 0.2 * i, FRONT + 0.2 + 0.2 * i} : V2{FRONT - 0.2 - 0.2 * i, FRONT - 0.03 - 0.2 * i},
            .offset = [=](double k, double th, double t) { return F(th, t) + (0.004 + 0.007 * sin(PI * k)) * hs; },
            .lipStart = 0.003,
            .lipEnd = 0.003,
            .tear = false,
          });
        }
      // three ridges over the crown, and the feelers
      for (const double x : {-0.3, 0.0, 0.3})
        sweep(c.m("plate"), joined({
          mapped(spread(eye + 0.24, 0.94, 7), [&](double t) { return P(t, FRONT - x * 1.2, 0.001); }),
          mapped(spread(0.9, 0.3, 9), [&](double t) { return P(t, BACK + x * 1.2, 0.001); }),
        }), [=](double f) { return Girth(0.0088 * hs, 0.0045 * hs * (0.4 + sin(PI * clamp(f, 0.05, 0.95)))); }, hd, {.cols = 6, .caps = true, .up = X});
      for (const double s : {1, -1}) {
        const Vec3 b = P(eye + 0.26, FRONT + s * 0.42, 0.002);
        const auto from = [&](double x, double y, double z) { return b.clone().add(Vec3(s * x * hs, y * hs, z * hs)); };
        const Vec3 knee = from(0.03, 0.062, 0.012), tip = from(0.052, 0.075, 0.1);
        ball(c.m("dark"), facing(b, Vec3(s * 0.4, 0.7, 0.5).normalize(), 0.0105 * hs), hd, {.rows = 6, .cols = 9});
        sweep(c.m("plate"), {b, knee}, 0.0048 * hs, hd, {.cols = 6, .caps = true});
        if (c.torn() && s < 0) continue;
        ball(c.m("dark"), facing(knee, Y, 0.0068 * hs), hd, {.rows = 5, .cols = 8});
        sweep(c.m("main"), mapped(spread(0, 1, 9), [&](double f) { return knee.clone().lerp(tip, f).add(Vec3(0, 0.012 * hs * sin(PI * f), 0)); }), [=](double f) { return 0.0044 * hs * (1 + 0.2 * sin(f * 40)) * (1 - 0.4 * f); }, hd, {.cols = 6, .caps = true});
        ball(c.m("eye"), facing(tip, Z, 0.0062 * hs), hd, {.rows = 5, .cols = 8});
      }
    },
  });
}

/** A part in colours of its own. */
PartChoice dyed(const char* id, Named<Str> colors) { return PartSelection{.id = id, .colors = std::move(colors)}; }

}  // namespace

const Named<FlexoidConfig>& BEYOND_PRESETS() {
  static const Named<FlexoidConfig> presets{
    // paid for the arms with the first job, and for the face with the second
    {"Lightrunner", {
      .age = "adult",
      .build = "athletic",
      .frame = "feminine",
      .features = "fine",
      .colors = {{"skin", "#b07a5a"}, {"hair", "#2f3a6a"}, {"eyes", "#6fd8c8"}},
      .parts = {
        {"hair", "sidecut"},
        {"top", "asymcoat"},
        {"bottom", "cargo"},
        {"boots", "platforms"},
        {"gloves", "fingerless"},
        {"marks", "glowtattoos"},
        {"ears", "neuraljack"},
      },
    }},
    // the broth has been going since before the arcology
    {"Noodleseller", {
      .age = "elder",
      .build = "average",
      .features = "round",
      .colors = {{"skin", "#dcae84"}, {"hair", "#8a857c"}, {"eyes", "#3a2a1c"}},
      .parts = {
        {"hair", "short"},
        {"beard", "goatee"},
        {"hat", "kasa"},
        {"top", dyed("dutyshirt", {{"main", "#4a5560"}})},
        {"bottom", "techpants"},
        {"boots", "runner"},
        {"harness", "trayrig"},
      },
    }},
    // counts them at night, aloud
    {"Bonecollector", {
      .age = "adult",
      .build = "heroic",
      .features = "heavy",
      .colors = {{"skin", "#c08a64"}, {"hair", "#3a2618"}, {"eyes", "#5a5a48"}},
      .parts = {
        {"hair", "mohawk"},
        {"beard", "plaited"},
        {"top", "scrapcuirass"},
        {"bottom", "cargo"},
        {"boots", "wrapped"},
        {"belt", "bonetrophies"},
        {"shoulders", "tire"},
        {"arms", "wraps"},
        {"marks", "warpaint"},
      },
    }},
    // will have a ship. Has been told how many say so
    {"Cadet", {
      .age = "adult",
      .build = "athletic",
      .frame = "feminine",
      .features = "even",
      .colors = {{"skin", "#8d5c3c"}, {"hair", "#17110d"}, {"eyes", "#2c1e14"}},
      .parts = {{"hair", "puffs"}, {"top", "cadettunic"}, {"bottom", dyed("techpants", {{"main", "#3b4350"}})}, {"boots", "ankle"}},
    }},
    // has not been dry for eleven years, and does not miss it
    {"Tidewalker", {
      .age = "adult",
      .build = "athletic",
      .features = "long",
      .colors = {{"skin", "#7fb0a4"}, {"hair", "#1f4a52"}, {"eyes", "#c9e08a"}},
      .parts = {{"hair", "buzz"}, {"top", "tideskin"}, {"bottom", "tidelegs"}, {"boots", "fins"}, {"mask", "gillmask"}},
    }},
    // one more rock. This one. This one has it
    {"Claimstaker", {
      .age = "elder",
      .build = "average",
      .features = "lean",
      .colors = {{"skin", "#d9a582"}, {"hair", "#a69c8c"}, {"eyes", "#6a7a7a"}},
      .parts = {
        {"hair", "balding"},
        {"beard", "full"},
        {"hat", "prospectorhelm"},
        {"top", "prospectorsuit"},
        {"bottom", dyed("eva", {{"main", "#a88d5c"}})},
        {"boots", "magboots"},
        {"gloves", "eva"},
        {"belt", "techbelt"},
      },
    }},
    // raises it when pleased, and at the word tariff
    {"Fincrested", {
      .age = "adult",
      .build = "slight",
      .features = "fine",
      .colors = {{"skin", "#e0a27c"}, {"hair", "#7a3426"}, {"eyes", "#f2c46a"}},
      .parts = {{"hair", nullptr}, {"hat", "fincrest"}, {"top", "envoyrobe"}, {"bottom", "slacks"}, {"boots", "ankle"}},
    }},
    // has settled it. Ask the other one, when that one can talk
    {"Ridgebrow", {
      .age = "adult",
      .build = "heroic",
      .features = "broad",
      .colors = {{"skin", "#9a7458"}, {"hair", "#3a2a1e"}, {"eyes", "#d0a040"}},
      .parts = {
        {"hair", nullptr},
        {"beard", "goatee"},
        {"hat", "ridgecrest"},
        {"top", "mercrig"},
        {"bottom", "techpants"},
        {"boots", "magboots"},
        {"gloves", "bracers"},
        {"belt", "techbelt"},
      },
    }},
    // asks what year it is, and then does not ask anything for some time
    {"Coldsleeper", {
      .age = "adult",
      .build = "slight",
      .features = "hawk",
      .colors = {{"skin", "#d8cfd0"}, {"hair", "#c9ccd0"}, {"eyes", "#7fa0b4"}},
      .parts = {{"hair", "buzz"}, {"top", "cryowraps"}, {"bottom", "cryolegs"}},
    }},
    // ninety-one fights, and the crowd still cannot say the name
    {"Arenachampion", {
      .age = "adult",
      .build = "heroic",
      .features = "square",
      .colors = {{"skin", "#a8704c"}, {"hair", "#1c130e"}, {"eyes", "#6a4a2a"}},
      .parts = {
        {"hair", "buzz"},
        {"hat", "arenahelm"},
        {"bottom", "cargo"},
        {"boots", "sabatons"},
        {"gloves", "handwraps"},
        {"belt", "heavy"},
        {"harness", "arenarig"},
      },
    }},
    // we have been asked to be here
    {"Hiveworker", {
      .age = "adult",
      .build = "average",
      .features = "even",
      .colors = {{"skin", "#b9a68a"}, {"hair", "#2a2018"}, {"eyes", "#3a2a1c"}},
      .parts = {{"hair", "buzz"}, {"hat", "hivehelm"}, {"top", "hivesuit"}, {"bottom", "hivelegs"}, {"boots", "magboots"}, {"gloves", "eva"}},
    }},
  };
  return presets;
}

}  // namespace fx::parts

namespace fx { void bring_parts_beyond() { parts::bring(); } }
