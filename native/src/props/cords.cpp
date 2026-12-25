#include "cords.h"

#include "arms.h"
#include "house.h"

// Things with a rope to them: what cracks, leads, whirls, is thrown and is let out. The rope is drawn straight along +Z
// in a frame of its own and moves by itself (`PropDef.cords`, `cord.h`).

namespace fx::props {

namespace {

/** A line of `n` points, each by its place in it. */
template <class F> List<Vec3> points(int n, F at) {
  List<Vec3> out;
  for (int i = 0; i < n; i++) out.push_back(at(i));
  return out;
}

/** The lines of a grid that a build which thins its meshes leaves where they are. */
void keep(Sink& sink, int grid, int rows) { for (int i = 0; i < rows; i++) sink.frame.insert(sink.frame.end(), {grid, 0, i}); }
int gridsIn(const Sink& sink) { return static_cast<int>(sink.grids.size() / 3); }

}  // namespace

void cordTube(Sink& sink, const Skin& sk, const Of<Girth(double f)>& r, double from, double to, const CordTubeOpts& o) {
  const int n = int(max(2.0, round((to - from) / o.step)));
  const List<Vec3> pts = points(n + 1, [&](int i) { return Vec3(0, 0, from + ((to - from) * i) / n); });
  const int grid = gridsIn(sink);
  sweep(sink, pts, r, sk, {.cols = o.cols, .caps = o.caps});
  keep(sink, grid, n + 1 + (o.caps ? 2 : 0));
}

Fn<V3(double u)> coiled(const V3& at, double r, double length, double step, int way) {
  return [=](double u) -> V3 {
    const double a = (u * length) / r, w = r * (1 - 0.12 * u);
    return {at[0] + (step * a) / TAU, at[1] + way * w * sin(a), at[2] + r - w * cos(a)};
  };
}

void turns(Sink& sink, const Skin& sk, double hand, const TurnsOpts& o) {
  const double R = o.r, drop = o.drop, cy = drop - R - 0.008;
  const Mat4 at = hung(drop);
  for (int i = 0; i < o.n; i++) {
    const double dx = ((i % 3) - 1) * o.thick * 1.2 * hand, dr = (i / 3 - 0.5) * o.thick * 2.4;
    const List<Vec3> pts = points(20, [&](int j) {
      const double a = (j / 20.0) * TAU, low = 0.5 - 0.5 * cos(a - PI / 2);
      return Vec3(dx * (1 + 1.2 * low) + 0.4 * o.thick * sin(3 * a + i), cy + (R + dr * low) * sin(a) - o.thick * low * (i % 2), (R + dr * low) * cos(a)).applyMatrix4(at);
    });
    sweep(sink, pts, o.thick, sk, {.closed = true, .cols = 5});
  }
}

namespace {
constexpr struct { double drop = 0.56, r = 0.094, line = 0.075, wide = 1.25, sag = 0.3; } NET;
}

void netOf(PropDef def, const NetOpts& o) {
  def.grip = "handle";
  def.thick = 0.03;
  def.hangs = true;
  def.build = [o](const PropDraw& d) {
    const ToSink& m = d.m;
    const auto& part = d.part;
    const Skin& sk = d.sk;
    const double hand = d.hand;
    const int worn = d.worn;
    const double DROP = NET.drop, R = NET.r, TOP = NET.line, C = o.cord, LD = o.lead, LONG = DROP - TOP - 0.03;
    const int N = o.mesh, LOBES = 5;
    const ToSink net = part("net");
    // the hand line: three turns in the fist and an end
    for (int i = 0; i < 3; i++) sweep(m("main"), points(12, [&](int j) { return Vec3(0.021 * hand * cos((j / 12.0) * TAU), 0.024 * (i - 1), 0.012 + 0.03 * sin((j / 12.0) * TAU)); }), 0.005, sk, {.closed = true, .cols = 5});
    sweep(m("main"), {Vec3(0.018, 0.03, 0.03), Vec3(0.046, 0.045, 0.09), Vec3(0.05, 0.04, 0.17)}, 0.005, sk, {.cols = 5, .caps = true});
    cordTube(net("main"), sk, 0.0062, 0, TOP + 0.02, {.step = 0.02});
    // gathered: thin at the top, widest a quarter of the way up from the foot, drawn in a little by the weights (v: 0 the foot, 1 the top)
    const auto rad = [&](double v, double a) { return (0.013 * hand + (R - 0.013) * pow(sin(PI * pow(1 - v, 0.62) * 0.86), 1.3)) * (1 + 0.13 * cos(LOBES * a + 2.2 * v) * (1 - v)); };
    const auto P = [&](double v, double a, double out = 0) { return Vec3((rad(v, a) + out) * cos(a), (rad(v, a) + out) * sin(a), TOP + (1 - v) * LONG); };
    Vec3 hint;
    sheet(net("shade"), 18, 30, [&](double u, double v, Vec3& q) { q = P(1 - v, u * TAU, v > 0.99 ? -rad(0, u * TAU) * 0.7 : 0); hint.set(cos(u * TAU), sin(u * TAU), 0); }, [&](const Vec3&) { return sk; }, [&](const Vec3&) { return hint; }, true);
    // the mesh: cords wound down both ways over the folds, a few gone where it is rent
    for (int i = 0; i < N; i++)
      for (int s : {1, -1}) {
        if (worn >= 2 && s > 0 && (i == 3 || i == 4)) continue;
        sweep(net("main"), points(15, [&](int j) { return P(1 - (j / 14.0) * 0.97, (double(i) / N) * TAU + s * (j / 14.0) * 2.4, 0.003); }), 0.0038 * C, sk, {.cols = 5, .caps = true});
      }
    // the rim rope and its weights, bunched at the foot
    sweep(net("main"), points(20, [&](int j) { return P(0.035 + 0.02 * sin(j * 1.9), (j / 20.0) * TAU, 0.004); }), 0.005, sk, {.closed = true, .cols = 5});
    for (int i = 0; i < 10; i++) {
      if (worn >= 3 && i % 3 == 1) continue;
      ball(net("trim"), Mat4().makeScale(0.011 * LD, 0.011 * LD, 0.015 * LD).setPosition(P(0.012 + 0.012 * (i % 2), (i / 10.0) * TAU + 0.2, 0.006)), sk, {.rows = 5, .cols = 7});
    }
    // and spread: a shallow bell of the same cords from its middle to the rim, the weights spaced along that
    const ToSink wide = part("spread");
    const double W = NET.wide;
    const auto S = [&](double f, double a) { return Vec3(W * f * cos(a), W * f * sin(a), TOP + NET.sag * pow(f, 1.7) * (1 + 0.12 * sin(3 * a + 1))); };
    cordTube(wide("main"), sk, 0.0062, 0, TOP + 0.02, {.step = 0.02});
    const int M = int(round((N * 20) / 9.0));
    for (int i = 0; i < M; i++)
      for (int s : {1, -1}) {
        if (worn >= 2 && s > 0 && i > 5 && i < 9) continue;
        sweep(wide("main"), points(11, [&](int j) { const double f = 0.03 + 0.97 * pow(j / 10.0, 0.8); return S(f, (double(i) / M) * TAU + s * 1.25 * f); }), 0.0042 * C, sk, {.cols = 4});
      }
    sweep(wide("main"), points(36, [&](int j) { return S(1, (j / 36.0) * TAU); }), 0.0075 * C, sk, {.closed = true, .cols = 5});
    for (int i = 0; i < 24; i++) {
      if (worn >= 3 && i % 3 == 1) continue;
      ball(wide("trim"), Mat4().makeScale(0.015 * LD, 0.015 * LD, 0.019 * LD).setPosition(S(1, (i / 24.0) * TAU).add(Vec3(0, 0, 0.008))), sk, {.rows = 4, .cols = 6});
    }
  };
  def.spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, NET.drop}}, {"up", {0, 0, -1}}}; };
  def.cords = {
    {"net", {
      .about = "the net, on the hand line it hangs by", .at = {0, 0, 0.012}, .length = NET.line, .thick = 0.006, .points = 6, .weight = 3, .stiff = 0.1, .drag = 1.2, .tip = NET.drop - NET.line, .tipThick = 0.06, .runs = 6,
      .opens = PropCord::Opens{.part = "spread", .thrown = true, .rate = 5, .level = true},
    }},
  };
  reg(std::move(def));
}

namespace {

// (`length` is what TypeScript calls `long`)
constexpr struct { double top = 0.215, length = 2.15, fall = 0.3; } WHIP;
constexpr struct { double length = 1.75, hook = 0.085; } LEAD;
constexpr struct { double length = 0.66, pouch = 0.1; V3 stone{0, 0.011, 0.05}; double r = 0.0235; } SLING;
constexpr struct { double r = 0.15, drop = 0.32, length = 1.5, hand = 1.12, noose = 0.74, shut = 0.055, open = 0.32; } LASSO;
constexpr struct { double r = 0.13, drop = 0.28, length = 1.75, hand = 1.05, head = 0.24; } HOOK;
constexpr struct { double length = 2.7, r = 0.033, back = -0.17; } HOSE;
constexpr struct { double length = 1.02, off = 1.2, hand = 0.2; } REIN;

/** From the coil in the fist out past the thumb and down beside it: how the end of a line lies while nobody has it. */
Fn<V3(double u)> overThumb(const V3& at, double length) {
  return [=](double u) -> V3 {
    const double s = u * length, b = min(s, 0.12), a = (b / 0.12) * PI;
    return {at[0], at[1] + 0.038 * (1 - cos(a)), at[2] + 0.038 * sin(a) * 0.4 + max(0, s - 0.09)};
  };
}

/** How far to the side a noose is at `z` along it, against its widest. (TypeScript's `round`) */
double roundOf(double z) { return sqrt(max(0, 1 - pow((z - LASSO.noose / 2) / (LASSO.noose / 2), 2))); }

}  // namespace
}  // namespace fx::props

namespace fx {
void bring_props_cords() {
  using namespace props;

  reg({
    .id = "whip",
    .label = "Whip",
    .about = "A drover's whip of plaited hide: a stiff bound handle 32 cm long in the fist, a thong of 2.15 m that is thick where it leaves the handle and thins all the way down, and a light cord at its end that makes the noise. The thong is a cord (`cordOf(whip)`): it goes as the hand does. `Crack`.",
    .kind = "weapon",
    .filed = filed("ancient medieval-modern wasteland"),
    .channels = {{"main", {.label = "Thong", .color = "#5b3a24", .kind = "leather"}}, {"grip", {.label = "Handle", .color = "#2f2119", .kind = "leather"}}, {"trim", {.label = "Bindings", .color = "#a8873f", .kind = "metal"}}, {"fall", {.label = "End cord", .color = "#c9b48a", .kind = "straw"}}},
    .grip = "handle",
    .thick = 0.029,
    .build = [](const PropDraw& d) {
      const double r = 0.0138 * d.hand;
      bound(d.m("grip"), d.m("grip"), d.sk, r, -0.1, 0.08, 5);
      ball(d.m("grip"), xf({0, -0.108, 0}, {0, 0, 0}, {r * 1.5, r * 1.3, r * 1.5}), d.sk, {.rows = 5, .cols = 8});
      for (double y : {-0.092, 0.084}) cyl(d.m("trim"), xf({0, y, 0}), r + 0.0028, r + 0.0028, 0.012, d.sk, 8);
      // on past the fist, thinner, to where the thong is plaited out of it
      rod(d.m("main"), d.sk, r * 0.92, 0.08, WHIP.top, {.r1 = r * 0.8});
      cyl(d.m("trim"), xf({0, WHIP.top - 0.012, 0}), r * 0.98, r * 0.98, 0.012, d.sk, 8);
      const ToSink thong = d.part("thong");
      const double L = WHIP.length - (d.worn >= 3 ? WHIP.fall : 0);
      cordTube(thong("main"), d.sk, [&](double f) { return 0.0108 * d.hand * (1 - f) + 0.0042; }, 0, WHIP.length - WHIP.fall, {.step = 0.05});
      if (L > WHIP.length - WHIP.fall) cordTube(thong("fall"), d.sk, 0.0034, WHIP.length - WHIP.fall - 0.02, L, {.step = 0.05, .cols = 4});
      // the knot between the two
      ball(thong("fall"), xf({0, 0, WHIP.length - WHIP.fall}, {0, 0, 0}, {0.0072, 0.0072, 0.012}), d.sk, {.rows = 4, .cols = 6});
    },
    .cords = {
      {"thong", {.about = "the thong, from the top of the handle to the cord at its end", .at = {0, WHIP.top - 0.004, 0}, .out = {0, 1, 0}, .length = WHIP.length, .thick = 0.007, .points = 30, .taper = 0.1, .stiff = 0.12, .drag = 0.3, .rest = coiled({0, WHIP.top - 0.004, 0}, 0.13, WHIP.length)}},
    },
  });

  reg({
    .id = "leadrope",
    .label = "Lead rope",
    .about = "A lead rope of soft plaited cord in the fist: 1.75 m of it out behind the little finger to a brass snap for the ring of a halter, and a tail of half a metre past the thumb. Its end is the beast's: `cordOf(rope).tie(horse, [0, 1.3, 0.6])`, a place on it; `Lead` has it fast behind the right shoulder until then.",
    .kind = "tool",
    .filed = filed("ancient medieval-modern wasteland"),
    .channels = {{"main", {.label = "Rope", .color = "#a8894f", .kind = "straw"}}, {"wrap", {.label = "Binding", .color = "#6a3a2a", .kind = "leather"}}, {"trim", {.label = "Snap", .color = "#b0893e", .kind = "metal"}}},
    .grip = "handle",
    .thick = 0.026,
    .build = [](const PropDraw& d) {
      rod(d.m("main"), d.sk, 0.0092 * d.hand, -0.062, 0.062);
      const ToSink rope = d.part("rope");
      const double L = LEAD.length;
      cordTube(rope("main"), d.sk, 0.0092, 0, L);
      // the snap: its eye bound into the rope, the swivel and the hook
      cyl(rope("wrap"), xf({0, 0, L - 0.035}, {PI / 2, 0, 0}), 0.0118, 0.0118, 0.05, d.sk, 8);
      cyl(rope("trim"), xf({0, 0, L + 0.012}, {PI / 2, 0, 0}), 0.009, 0.009, 0.024, d.sk, 8);
      sweep(rope("trim"), points(11, [&](int i) { const double a = (i / 10.0) * 1.72 * PI; return Vec3(0.0165 * sin(a), 0, L + 0.05 - 0.026 * cos(a)); }), 0.0046, d.sk, {.cols = 6, .caps = true});
      const ToSink tail = d.part("tail");
      cordTube(tail("main"), d.sk, 0.0092, 0, 0.5);
      cyl(tail("wrap"), xf({0, 0, 0.47}, {PI / 2, 0, 0}), 0.0118, 0.0118, 0.03, d.sk, 8);
      if (d.worn >= 2) for (int s : {-1, 0, 1}) sweep(tail("main"), {Vec3(0, 0, 0.485), Vec3(s * 0.009, 0.004 * s, 0.535)}, 0.0034, d.sk, {.cols = 4, .caps = true});
    },
    .cords = {
      {"rope", {.about = "the rope to the beast's halter, out behind the little finger", .at = {0, -0.058, 0}, .out = {0, -1, 0}, .length = LEAD.length, .thick = 0.0092, .weight = 0.12, .stiff = 0.05, .drag = 0.8, .tip = LEAD.hook, .tipThick = 0.012, .rest = coiled({0, -0.058, 0}, 0.11, LEAD.length, 0.02, -1)}},
      {"tail", {.about = "its end, past the thumb", .at = {0, 0.058, 0}, .out = {0, 1, 0}, .length = 0.5, .thick = 0.0092, .stiff = 0.05, .drag = 0.8, .rest = overThumb({0, 0.058, 0}, 0.5)}},
    },
  });

  reg({
    .id = "sling",
    .label = "Sling",
    .about = "A shepherd's sling: two plaited strings of 66 cm from the fist to a leather pouch with a round stone in it. It swings from the fist and stands out as it is whirled; let go (`cordOf(sling).loose()`, which `Sling` does at its `launch`) the stone is gone and the pouch hangs open. The stone in the air is the game's.",
    .kind = "weapon",
    .filed = filed("prehistoric ancient medieval"),
    .channels = {{"main", {.label = "Strings", .color = "#b59a68", .kind = "straw"}}, {"pouch", {.label = "Pouch", .color = "#6d4a2f", .kind = "leather"}}, {"stone", {.label = "Stone", .color = "#8d8a83", .kind = "plastic"}}},
    .grip = "handle",
    .thick = 0.02,
    .build = [](const PropDraw& d) {
      rod(d.m("main"), d.sk, 0.0062 * d.hand, -0.06, 0.05);
      ball(d.m("main"), xf({0, -0.066, 0}, {0, 0, 0}, {0.011, 0.012, 0.011}), d.sk, {.rows = 4, .cols = 6});
      const ToSink s = d.part("strings");
      const double L = SLING.length;
      const auto& [cx, cy, cz] = SLING.stone;
      // the two strings, together at the fist and either side of the stone at the pouch
      for (int side : {-1, 1}) {
        const int n = 15;
        const List<Vec3> pts = points(n + 1, [&](int i) { const double f = double(i) / n; return Vec3(side * (0.0055 + 0.0165 * pow(f, 5)), 0, f * (L + 0.012)); });
        const int grid = gridsIn(s("main"));
        sweep(s("main"), pts, 0.0044, d.sk, {.cols = 5, .caps = true});
        keep(s("main"), grid, n + 3);
      }
      ball(s("pouch"), xf({0, -0.004, L + cz}, {0, 0, 0}, {0.028, 0.0215, SLING.pouch / 2}), d.sk, {.rows = 7, .cols = 10});
      if (d.worn < 3) ball(s("stone"), xf({cx, cy, L + cz}, {0, 0, 0}, SLING.r), d.sk, {.rows = 7, .cols = 9});
    },
    .cords = {
      {"strings", {
        .about = "its two strings and the pouch at their end", .at = {0, 0.044, 0}, .out = {0, 1, 0}, .length = SLING.length, .thick = 0.006, .points = 14, .weight = 1.6, .stiff = 0.02, .drag = 0.4, .tip = SLING.pouch, .tipThick = 0.02,
        .opens = PropCord::Opens{
          // (the stone draws together to nothing inside the leather, and the leather falls flat)
          .to = [](const Vec3& p, Vec3& o) {
            const auto& [x, y, z] = SLING.stone;
            if (abs(hypot(p.x - x, p.y - y, p.z - z) - SLING.r) < 0.0009 && p.y > -0.02) o.set(x, -0.004, z);
            else o.set(p.x * 0.8, -0.004 + (p.y + 0.004) * 0.22, p.z);
          },
          .thrown = true, .rate = 45,
        },
        .rest = overThumb({0, 0.044, 0}, SLING.length),
      }},
    },
  });

  reg({
    .id = "lasso",
    .label = "Lasso",
    .about = "A lasso of stiff rope: a coil hung from one fist and out of it the line that the other hand has, with a running noose at its end that opens as it is whirled. Thrown (`cordOf(lasso).fly(at, { holds: true })`), it runs out to 9 m off the coil. `Lasso`; hung from a fist (`CarryHung`), the noose is drawn up beside the coil.",
    .kind = "tool",
    .filed = filed("sail-modern frontier|wasteland"),
    .channels = {{"main", {.label = "Rope", .color = "#c7a669", .kind = "straw"}}, {"trim", {.label = "Honda & bindings", .color = "#6b4527", .kind = "leather"}}},
    .grip = "handle",
    .thick = 0.036,
    .hangs = true,
    .build = [](const PropDraw& d) {
      turns(d.m("main"), d.sk, d.hand, {.r = LASSO.r, .drop = LASSO.drop, .n = d.worn >= 3 ? 4 : 6, .thick = 0.0088});
      for (int s : {-1, 1}) cyl(d.m("trim"), xf({0, s * 0.056, 0.01}), 0.0185 * d.hand, 0.0185 * d.hand, 0.018, d.sk, 8);
      const ToSink line = d.part("line");
      const double L = LASSO.length;
      cordTube(line("main"), d.sk, 0.0072, 0, L + 0.01);
      // the noose, drawn up, and the eye it runs through
      sweep(line("main"), points(30, [&](int i) { const double a = (i / 30.0) * TAU, z = LASSO.noose * (0.5 - 0.5 * cos(a)); return Vec3(LASSO.shut * sin(a), 0, L + z); }), 0.0072, d.sk, {.closed = true, .cols = 5});
      cyl(line("trim"), xf({0, 0, L}, {PI / 2, 0, 0}, {1.3, 1, 1}), 0.0125, 0.0125, 0.034, d.sk, 8);
    },
    .cords = {
      {"line", {
        .about = "the line off the coil and the noose at its end", .at = {0, 0.05, 0.004}, .out = {0, 1, 0}, .length = LASSO.length, .thick = 0.0072, .points = 20, .weight = 0.5, .stiff = 0.1, .drag = 0.5, .tip = LASSO.noose, .tipThick = 0.012, .runs = 9, .other = LASSO.hand, .idle = 0.2,
        .opens = PropCord::Opens{.to = [](const Vec3& p, Vec3& o) { o.set(p.x + sign(p.x) * (LASSO.open - LASSO.shut) * roundOf(p.z), p.y, p.z); }, .rate = 8, .holds = 0.45},
        .rest = overThumb({0, 0.05, 0.004}, 0.2),
      }},
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, LASSO.drop}}, {"up", {0, 0, -1}}}; },
  });

  reg({
    .id = "grapplinghook",
    .label = "Grappling hook",
    .about = "A grappling hook on its line: a coil hung from one fist, and at the end of the line that the other hand swings an iron shank with a ring and four claws. Thrown (`cordOf(hook).fly(at, { holds: true })`), it runs out to 14 m off the coil. `ThrowHook`; hung from a fist (`CarryHung`), the iron hangs beside the coil.",
    .kind = "tool",
    .filed = filed("medieval-modern wasteland"),
    .channels = {{"main", {.label = "Line", .color = "#8d7b58", .kind = "straw"}}, {"trim", {.label = "Bindings", .color = "#4b3a28", .kind = "straw"}}, {"iron", {.label = "Iron", .color = "#4a4e53", .kind = "metal"}}},
    .grip = "handle",
    .thick = 0.034,
    .hangs = true,
    .build = [](const PropDraw& d) {
      turns(d.m("main"), d.sk, d.hand, {.r = HOOK.r, .drop = HOOK.drop, .n = 6, .thick = 0.0078});
      for (int s : {-1, 1}) cyl(d.m("trim"), xf({0, s * 0.055, 0.01}), 0.0175 * d.hand, 0.0175 * d.hand, 0.022, d.sk, 8);
      const ToSink line = d.part("line");
      const double L = HOOK.length;
      Sink& iron = line("iron");
      cordTube(line("main"), d.sk, 0.0064, 0, L + 0.005);
      cyl(line("trim"), xf({0, 0, L - 0.03}, {PI / 2, 0, 0}), 0.0105, 0.0105, 0.05, d.sk, 7);
      // ring, shank, and the claws: out from the foot of the shank and back towards the line, each drawn to a point
      sweep(iron, points(10, [&](int i) { return Vec3(0.017 * sin((i / 10.0) * TAU), 0, L + 0.018 - 0.017 * cos((i / 10.0) * TAU)); }), 0.0048, d.sk, {.closed = true, .cols = 5});
      sweep(iron, {Vec3(0, 0, L + 0.032), Vec3(0, 0, L + 0.12), Vec3(0, 0, L + HOOK.head - 0.02)}, 0.0098, d.sk, {.cols = 7, .caps = true});
      cyl(iron, xf({0, 0, L + HOOK.head - 0.034}, {PI / 2, 0, 0}), 0.0165, 0.0165, 0.03, d.sk, 8);
      for (int k = 0; k < (d.worn >= 3 ? 3 : 4); k++) {
        const double a = k * 0.25 * TAU + TAU / 8;
        List<Vec3> claw;
        for (const auto& [r, z] : Line{{0.004, HOOK.head - 0.028}, {0.036, HOOK.head - 0.008}, {0.072, HOOK.head - 0.026}, {0.094, HOOK.head - 0.066}, {0.1, HOOK.head - 0.108}}) claw.emplace_back(r * cos(a), r * sin(a), L + z);
        sweep(iron, claw, [](double f) { return 0.0096 * (1 - 0.72 * f * f); }, d.sk, {.cols = 6, .caps = true});
      }
    },
    .cords = {
      {"line", {.about = "the line off the coil and the iron at its end", .at = {0, 0.05, 0.004}, .out = {0, 1, 0}, .length = HOOK.length, .thick = 0.0064, .points = 20, .weight = 2.2, .stiff = 0.03, .drag = 0.25, .tip = HOOK.head, .tipThick = 0.07, .runs = 14, .other = HOOK.hand, .idle = 0.2, .rest = overThumb({0, 0.05, 0.004}, 0.2)}},
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, HOOK.drop}}, {"up", {0, 0, -1}}}; },
  });

  reg({
    .id = "climbingrope",
    .label = "Climbing rope",
    .about = "A climber's rope of bright sheathed cord, coiled and bound at the top with its own end and a steel snap link through it: it hangs from the fist to +Z, its foot 42 cm down. `CarryHung`.",
    .kind = "load",
    .filed = filed("modern scifi wasteland"),
    .channels = {{"main", {.label = "Rope", .color = "#d2452f", .kind = "cloth"}}, {"fleck", {.label = "Binding", .color = "#2f6fa8", .kind = "cloth"}}, {"trim", {.label = "Snap link", .color = "#b9c0c6", .kind = "metal"}}},
    .grip = "handle",
    .thick = 0.038,
    .hangs = true,
    .build = [](const PropDraw& d) {
      turns(d.m("main"), d.sk, d.hand, {.r = 0.2, .drop = 0.42, .n = d.worn >= 3 ? 6 : 9, .thick = 0.0066});
      // bound round under the fist, the end tucked through and hanging
      for (int i = 0; i < 5; i++) for (int s : {-1, 1}) cyl(d.m("fleck"), xf({0, s * (0.05 + 0.0128 * i), 0.012 + 0.003 * i}, {s * 0.07 * i, 0, 0}), (0.0205 + 0.0008 * i) * d.hand, (0.0205 + 0.0008 * i) * d.hand, 0.0118, d.sk, 9);
      sweep(d.m("fleck"), {Vec3(0.014, 0.1, 0.03), Vec3(0.034, 0.108, 0.1), Vec3(0.038, 0.1, 0.18), Vec3(0.034, 0.094, 0.25)}, 0.0066, d.sk, {.cols = 6, .caps = true});
      // the snap link on the binding
      sweep(d.m("trim"), points(14, [](int i) { const double a = (i / 14.0) * TAU; return Vec3(-0.03 - 0.004 * cos(a), -0.086 + 0.02 * sin(a) * (1 + 0.25 * cos(a)), 0.062 - 0.044 * cos(a)); }), 0.0048, d.sk, {.closed = true, .cols = 6});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, 0.42}}, {"up", {0, 0, -1}}}; },
  });

  reg({
    .id = "firehose",
    .label = "Fire hose",
    .about = "A fire hose under water: a brass branch with a lever and a black nozzle, one fist round its handle and the other hand on it 27 cm ahead, the water out past the thumb; and 2.7 m of thick woven hose behind the fist, which lies on the ground and drags. Its far end is the pump's: `cordOf(hose).tie(pump)`. `Hose`; the jet is the game's.",
    .kind = "tool",
    .filed = filed("steam-scifi"),
    .channels = {{"main", {.label = "Hose", .color = "#c9b98c", .kind = "cloth"}}, {"stripe", {.label = "Stripe", .color = "#a8322a", .kind = "cloth"}}, {"brass", {.label = "Branch", .color = "#b98f3c", .kind = "metal"}}, {"grip", {.label = "Nozzle & handle", .color = "#26282b", .kind = "rubber"}}},
    .grip = "handle",
    .thick = 0.036,
    .build = [](const PropDraw& d) {
      const double hand = d.hand;
      // the branch: a coupling, the handle the fist is on, the body with its lever, and the nozzle
      cyl(d.m("brass"), xf({0, HOSE.back + 0.03, 0}), 0.041, 0.041, 0.062, d.sk, 10);
      for (double y : {0.006, 0.054}) cyl(d.m("brass"), xf({0, HOSE.back + y, 0}), 0.045, 0.045, 0.012, d.sk, 10);
      for (int k = 0; k < 3; k++) box(d.m("brass"), xf({0.046 * cos(k * TAU / 3 + 0.5), HOSE.back + 0.03, 0.046 * sin(k * TAU / 3 + 0.5)}), {0.013, 0.02, 0.013}, d.sk);
      cyl(d.m("brass"), xf({0, -0.088, 0}), 0.0205 * hand, 0.034, 0.036, d.sk, 10);
      rod(d.m("grip"), d.sk, 0.018 * hand, -0.072, 0.07, {.segs = 10});
      lathe(d.m("brass"), {{0.018 * hand, 0.068}, {0.03, 0.082}, {0.036, 0.1}, {0.036, 0.2}, {0.031, 0.222}, {0.029, 0.34}}, FLAT, d.sk, {.cols = 10});
      ball(d.m("brass"), xf({0, 0.148, 0}, {0, 0, 0}, {0.042, 0.034, 0.042}), d.sk, {.rows = 6, .cols = 10});
      // the lever over the valve, laid back: open
      for (int s : {-1, 1}) sweep(d.m("grip"), {Vec3(s * 0.043, 0.148, 0), Vec3(s * 0.045, 0.12, 0.034), Vec3(s * 0.03, 0.088, 0.062)}, 0.006, d.sk, {.cols = 5, .caps = true});
      cyl(d.m("grip"), xf({0, 0.088, 0.062}, {0, 0, PI / 2}), 0.0075, 0.0075, 0.066, d.sk, 6);
      cyl(d.m("grip"), xf({0, 0.365, 0}), 0.036, 0.031, 0.06, d.sk, 10);
      for (double y : {0.342, 0.366, 0.39}) cyl(d.m("brass"), xf({0, y, 0}), 0.0375, 0.0375, 0.006, d.sk, 10);
      const ToSink hose = d.part("hose");
      const double L = HOSE.length, r = HOSE.r;
      cordTube(hose("main"), d.sk, r, 0, L, {.step = 0.06, .cols = 9});
      // the woven stripe down either side (gone where it has been dragged over years of kerbs)
      if (d.worn < 3) for (int s : {-1, 1}) {
        const int n = int(round(L / 0.06)), g = gridsIn(hose("stripe"));
        sweep(hose("stripe"), points(n + 1, [&](int i) { return Vec3(s * (r - 0.001), 0, (double(i) / n) * L); }), Girth(0.0085, 0.003), d.sk, {.cols = 5, .up = Vec3(0, 1, 0)});
        keep(hose("stripe"), g, n + 1);
      }
    },
    .cords = {
      {"hose", {
        .about = "the hose behind the branch", .at = {0, HOSE.back, 0}, .out = {0, -1, 0}, .length = HOSE.length, .thick = HOSE.r, .points = 26, .stiff = 0.6, .drag = 2.5,
        .rest = [](double u) -> V3 { const double s = u * HOSE.length, a = max(0, s - 0.1) / 0.34, w = 0.34 + 0.004 * a; return {0.012 * a, HOSE.back - min(s, 0.1) - w * sin(a), w - w * cos(a)}; },
      }},
    },
  });

  reg({
    .id = "reins",
    .label = "Reins",
    .about = "A pair of leather reins held in both hands: from the left fist one goes ahead to the bit, and the other across to the right hand (20 cm along it) and from there to the bit on that side; the ends hang down over the withers. Where the bit is, is the mount's: `cordOf(reins, 'near').tie(horse, …)` and `'off'`. `DriveCart`, `Ride`.",
    .kind = "tool",
    .filed = filed("ancient medieval-modern wasteland"),
    .channels = {{"main", {.label = "Leather", .color = "#4a2f1f", .kind = "leather"}}, {"trim", {.label = "Buckles", .color = "#b0893e", .kind = "metal"}}},
    .grip = "handle",
    .thick = 0.02,
    .build = [](const PropDraw& d) {
      rod(d.m("main"), d.sk, 0.0075 * d.hand, -0.05, 0.05);
      const auto strap = [&](const char* name, double L, bool buckle) {
        const ToSink s = d.part(name);
        const int n = int(round(L / 0.05)), g = gridsIn(s("main"));
        sweep(s("main"), points(n + 1, [&](int i) { return Vec3(0, 0, (double(i) / n) * L); }), Girth(0.0092, 0.0034), d.sk, {.cols = 6, .caps = true, .up = Vec3(0, 1, 0)});
        keep(s("main"), g, n + 3);
        if (buckle) box(s("trim"), xf({0, 0, L - 0.07}), {0.026, 0.011, 0.02}, d.sk);
      };
      strap("near", REIN.length, true);
      strap("off", REIN.off, true);
      strap("ends", d.worn >= 3 ? 0.26 : 0.42, false);
    },
    .cords = {
      {"near", {.about = "the rein on the side of the hand that has them", .at = {0, -0.046, 0}, .out = {0, 0, 1}, .length = REIN.length, .thick = 0.006, .points = 14, .stiff = 0.02, .drag = 1, .rest = coiled({0, -0.046, 0}, 0.09, REIN.length, 0.02, -1)}},
      {"off", {.about = "the rein on the other side, through the other hand", .at = {0, -0.046, 0}, .out = {0, 0, 1}, .length = REIN.off, .thick = 0.006, .points = 18, .stiff = 0.02, .drag = 1, .other = REIN.hand, .rest = coiled({0.012, -0.046, 0}, 0.115, REIN.off, 0.02, -1)}},
      {"ends", {.about = "their ends, over the thumb", .at = {0, 0.046, 0}, .out = {0, 1, 0}, .length = 0.42, .thick = 0.006, .points = 8, .stiff = 0.05, .drag = 1.5, .rest = overThumb({0, 0.046, 0}, 0.42)}},
    },
  });

  netOf({
    .id = "castnet",
    .label = "Casting net",
    .about = "A round casting net gathered up and hung from the fist by its middle, the hand line in a few turns at the top: the folds swell towards the foot, where the lead weights of its rim hang together. It hangs to +Z, its foot 56 cm from the fist, and swings there. A worn one is rent, and a torn one has lost weights. Thrown (`cordOf(castnet).fly(at)`, which `CastNet` does) it spreads to 2.5 m across on its way and lies flat, the line in the hand still. `CarryHung`, `CastNet`.",
    .kind = "load",
    .filed = filed("prehistoric ancient medieval-modern wasteland"),
    .channels = {{"main", {.label = "Cords", .color = "#b9a67c", .kind = "straw"}}, {"shade", {.label = "Folds", .color = "#6f6248", .kind = "cloth"}}, {"trim", {.label = "Weights", .color = "#6a6e72", .kind = "metal"}}},
  }, {.mesh = 9, .cord = 1, .lead = 1});
}
}  // namespace fx
