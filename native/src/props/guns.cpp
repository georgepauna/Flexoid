#include "../three/shapes.h"
#include "gundata.h"

// Guns that work, for whoever looks at one from behind it: six archetypes of today and no maker's, in the frame the
// long guns and the pistol have (`arms.cpp`), with what moves on them as nodes of their own (`PropDef.moves`,
// `propPart`) and the points a hand, an eye, a flash and a spent case need by name (`spots`). And what is thrown and
// stuck to a door beside them.
//
// The parts are named alike on all of them: `magazine`, `bolt` (the slide of the sidearm), `handle` (what cocks it:
// the charging handle, the pump), `trigger`, and `shell` on the pump gun. So are the spots, metres in the gun's own
// frame (grip in the fist at the origin, +Y up, +Z the muzzle's way, +X its left):
//
//   muzzle              where the shot leaves
//   port, throw         the ejection port, and the way a case goes out of it (a direction)
//   magazine            the middle of the magazine where a hand has it; `well` its mouth, `out` the way it leaves (a direction)
//   fore                where the other hand is; `forward` the way that hand's own line lies there (a direction)
//   handle              what is pulled to cock it, where the other hand takes it
//   eye, look           the eye behind the sights, and the way it looks through them (a direction): the sight line
//   butt                the middle of the butt plate
//
// What is drawn for a figure some way off (`PropDraw.plain`) is without screws, grooves and bevels: whatever draws a
// piece here is given the `PropDraw` itself, and asks it.

namespace fx::props {
namespace {

Fn<Spots(const SpotsFor&)> points(const GunId& id) {
  return [id](const SpotsFor&) -> Spots {
    const Gun& g = GUNS().at(id);
    return {{"muzzle", g.muzzle}, {"port", g.port}, {"throw", {-0.86, 0.48, -0.17}}, {"magazine", g.magazine}, {"well", g.well}, {"out", g.out}, {"fore", g.fore}, {"forward", g.isLong ? V3{0, 0, 1} : V3{0, 1, 0}}, {"handle", g.handle}, {"eye", g.eye}, {"look", {0, 0, 1}}, {"butt", g.butt}};
  };
}

// ---- what they are made of ----------------------------------------------------------------------

struct BlockOpts { double x = 0, bevel = 0.0022; List<Line> holes; Mat4 m = EDGE; };
/** A block cut to an outline (z forward and y up), `wide` across, its edges taken off all round by `bevel`: what light runs along when a gun is held under one's nose. */
void block(Sink& sink, const PropDraw& d, const Line& pts, double wide, const BlockOpts& o = {}) {
  const auto corners = [](const Line& line) {
    List<Vec2> out;
    for (const auto& [x, y] : line) out.emplace_back(x, y);
    return out;
  };
  const double b = min(o.bevel, wide * 0.4);
  Shape shape(corners(pts));
  for (const Line& h : o.holes) shape.holes.emplace_back(corners(h));
  Mat4 m = xf({o.x, 0, 0}) * o.m;
  m.multiply(Mat4().makeTranslation(0, 0, b - wide / 2));
  if (d.plain) {
    m.multiply(Mat4().makeTranslation(0, 0, -b));
    addGeometry(sink, extrudeGeometry(shape, {.depth = wide, .bevelEnabled = false, .curveSegments = 1}), &m, d.sk);
    return;
  }
  addGeometry(sink, extrudeGeometry(shape, {.depth = max(1e-4, wide - 2 * b), .bevelEnabled = true, .bevelThickness = b, .bevelSize = b, .bevelOffset = -b, .bevelSegments = 1, .curveSegments = 1}), &m, d.sk);
}
Line rect(double z0, double z1, double y0, double y1) { return {{z0, y0}, {z1, y0}, {z1, y1}, {z0, y1}}; }
struct BarOpts { double x = 0; Opt<double> r1; int segs = 12; };
/** Along the barrel: a rod or a tube's outside. */
void bar(Sink& sink, const PropDraw& d, double r, double z0, double z1, double y = Y, const BarOpts& o = {}) { cyl(sink, xf({o.x, y, (z0 + z1) / 2}, {90 * DEG, 0, 0}), orElse(o.r1, r), r, z1 - z0, d.sk, d.plain ? 6 : o.segs); }
/** A tube one sees through, open at both ends. */
void tube(Sink& sink, const PropDraw& d, double r, double thick, double z0, double z1, double y, int cols = 16) {
  lathe(sink, {{r - thick, z0}, {r, z0}, {r, z1}, {r - thick, z1}, {r - thick, z0}}, xf({0, y, 0}, {90 * DEG, 0, 0}), d.sk, {.cols = d.plain ? 8 : cols});
}
void screw(Sink& sink, const PropDraw& d, double x, double y, double z, double r = 0.0035) {
  if (!d.plain) cyl(sink, xf({x, y, z}, {0, 0, 90 * DEG}), r, r, 0.0025, d.sk, 8);
}

/** The pistol grip in the fist: raked, swelling to the palm, ribbed at the front between the fingers. */
void grip(const PropDraw& d) {
  const double k = d.hand;
  block(d.m("grip"), d, {{-0.024, 0.036}, {0.026, 0.036}, {0.02, 0.012}, {0.014, -0.02}, {0.008, -0.05}, {0.004, -0.066}, {-0.034, -0.06}, {-0.032, -0.03}, {-0.025, 0}}, 0.027 * k, {.bevel = 0.006});
  for (int i = 0; i < 4 && !d.plain; i++) box(d.m("grip"), xf({0, 0.004 - i * 0.015, 0.0175 - i * 0.0042}, {-14 * DEG, 0, 0}), {0.02 * k, 0.006, 0.004}, d.sk);
}
/** The guard round a trigger, under the action. */
void guard(Sink& sink, const PropDraw& d, double z0 = 0.03, double z1 = 0.108, double y = 0.034) {
  sweep(sink, {Vec3(0, y, z0), Vec3(0, y - 0.026, z0 + 0.012), Vec3(0, y - 0.032, (z0 + z1) / 2), Vec3(0, y - 0.026, z1 - 0.008), Vec3(0, y, z1)}, Girth(0.0055, 0.0028), d.sk, {.cols = 4, .up = Vec3(1, 0, 0)});
}
void pull(const PropDraw& d, double z = 0.07, double y = 0.034) {
  sweep(d.part("trigger")("trim"), {Vec3(0, y + 0.004, z), Vec3(0, y - 0.01, z + 0.004), Vec3(0, y - 0.022, z + 0.001), Vec3(0, y - 0.027, z + 0.005)}, Girth(0.0035, 0.0025), d.sk, {.cols = 4, .caps = true, .up = Vec3(1, 0, 0)});
}
/** A rail with its teeth, for a sight. */
void rail(Sink& sink, const PropDraw& d, double z0, double z1, double y) {
  block(sink, d, rect(z0, z1, y - 0.003, y + 0.002), 0.017, {.bevel = 0.001});
  const int n = int(round((z1 - z0) / 0.0125));
  for (int i = 0; i < n && !d.plain; i++) box(sink, xf({0, y + 0.0035, z0 + (i + 0.5) * ((z1 - z0) / n)}), {0.0205, 0.004, 0.0065}, d.sk);
}
/** An open sight with a lit dot in its window: what is looked through is a frame and nothing, so there is no glass to draw. */
void dot(const PropDraw& d, double z, double line, double foot) {
  block(d.m("main"), d, rect(z - 0.026, z + 0.03, foot, foot + 0.012), 0.03);
  // the window: a hood round it, stood on the foot
  const double w = 0.0185, h = 0.017;
  const Line out{{-w - 0.0045, line - h - 0.003}, {w + 0.0045, line - h - 0.003}, {w + 0.0045, line + h - 0.003}, {w - 0.002, line + h + 0.0045}, {-w + 0.002, line + h + 0.0045}, {-w - 0.0045, line + h - 0.003}};
  const Line window{{-w, line - h}, {w, line - h}, {w, line + h - 0.004}, {w - 0.004, line + h}, {-w + 0.004, line + h}, {-w, line + h - 0.004}};
  block(d.m("main"), d, out, 0.03, {.bevel = 0.0015, .holes = List<Line>{window}, .m = xf({0, 0, z + 0.006}) * FLAT});
  for (int s : {-1, 1}) screw(d.m("trim"), d, s * 0.0155, foot + 0.006, z - 0.012);
  cyl(d.m("trim"), xf({-0.0245, line - 0.006, z + 0.006}, {0, 0, 90 * DEG}), 0.005, 0.005, 0.005, d.sk, 10);
  // the dot, on the line itself: a hair's breadth across from where the eye is
  cyl(d.m("dot"), xf({0, line, z + 0.012}, {90 * DEG, 0, 0}), 0.0011, 0.0011, 0.0004, d.sk, 8);
}
/** The port on the right side: dark inside, a lip round it, the bolt in it (a part that moves). (`length`: TypeScript's `long`) */
void port(const PropDraw& d, double x, double y, double z, double length = 0.062, double tall = 0.017) {
  box(d.m("grip"), xf({-x, y, z}), {0.0022, tall, length}, d.sk);
  for (int s : {-1, 1}) box(d.m("main"), xf({-x - 0.0005, y + s * (tall / 2 + 0.0015), z}), {0.004, 0.003, length + 0.006}, d.sk);
  Sink& b = d.part("bolt")("trim");
  block(b, d, rect(z - length / 2 + 0.001, z + length / 2 - 0.001, y - tall / 2 + 0.0015, y + tall / 2 - 0.0015), 0.004, {.x = -x - 0.0006, .bevel = 0.001});
  for (int i = 0; i < 3 && !d.plain; i++) box(b, xf({-x - 0.0028, y, z - 0.016 + i * 0.006}), {0.001, tall - 0.006, 0.002}, d.sk);
}
/** The brass that shows at the top of a magazine that is out. (`length`: TypeScript's `long`) */
void rounds(Sink& sink, const PropDraw& d, double y, double z, double r = 0.0045, double length = 0.036) {
  if (!d.plain) for (const auto& [x, u] : Line{{0.0025, 0}, {-0.0025, -0.006}}) bar(sink, d, r, z - length / 2, z + length / 2, y + u, {.x = x, .r1 = r * 0.55, .segs = 8});
}
/** A case for a magazine: along a line down from the well, ribbed on both sides. */
void box0(const PropDraw& d, const Line& spine, double deep, double wide, int ribs = 4) {
  Sink& s = d.part("magazine")("mag");
  const V2 a = spine[0];
  const int n = int(spine.size());
  const auto side = [&](double k) {
    Line out;
    for (int i = 0; i < n; i++) {
      const auto [z, y] = spine[i];
      const V2 p = spine[std::max(0, i - 1)], q = spine[std::min(n - 1, i + 1)];
      const double l = hypot(q[0] - p[0], q[1] - p[1]);
      out.push_back({z - ((q[1] - p[1]) / l) * k * deep * 0.5, y + ((q[0] - p[0]) / l) * k * deep * 0.5});
    }
    return out;
  };
  block(s, d, joined({side(1), reversed(side(-1))}), wide, {.bevel = 0.0025});
  const V2 e = spine[n - 1], p = spine[n - 2];
  const double turn = atan2(e[0] - p[0], -(e[1] - p[1]));
  // the foot, and the ribs down its sides
  box(s, xf({0, e[1], e[0]}, {-turn, 0, 0}), {wide + 0.005, 0.009, deep + 0.006}, d.sk);
  for (int i = 1; i <= ribs && !d.plain; i++) {
    const double f = (double(i) / (ribs + 1)) * (n - 1);
    const int k = std::min(n - 2, int(floor(f)));
    const double t = f - k, z = spine[k][0] + (spine[k + 1][0] - spine[k][0]) * t, y = spine[k][1] + (spine[k + 1][1] - spine[k][1]) * t;
    const double lean = atan2(spine[k + 1][0] - spine[k][0], -(spine[k + 1][1] - spine[k][1]));
    box(s, xf({0, y, z}, {-lean, 0, 0}), {wide + 0.0025, 0.005, deep * 0.72}, d.sk);
  }
  rounds(d.part("magazine")("brass"), d, a[1] + 0.005, a[0]);
}
/** A fore-end of slots: what the other hand is on. */
void foreEnd(const PropDraw& d, double z0, double z1, double y0, double y1, double wide) {
  const double mid = (y0 + y1) / 2;
  const int n = int(max(2, round((z1 - z0) / 0.05)));
  block(d.m("frame"), d, {{-wide / 2, y0 + 0.01}, {-wide / 2 + 0.01, y0}, {wide / 2 - 0.01, y0}, {wide / 2, y0 + 0.01}, {wide / 2, y1 - 0.008}, {wide / 2 - 0.008, y1}, {-wide / 2 + 0.008, y1}, {-wide / 2, y1 - 0.008}}, z1 - z0, {.bevel = 0.002, .m = xf({0, 0, (z0 + z1) / 2}) * FLAT});
  for (int i = 0; i < n && !d.plain; i++) {
    const double z = z0 + ((i + 0.5) * (z1 - z0)) / n;
    for (int s : {-1, 1}) block(d.m("grip"), d, {{z - 0.016, mid - 0.004}, {z - 0.012, mid - 0.0075}, {z + 0.012, mid - 0.0075}, {z + 0.016, mid - 0.004}, {z + 0.016, mid + 0.004}, {z + 0.012, mid + 0.0075}, {z - 0.012, mid + 0.0075}, {z - 0.016, mid + 0.004}}, 0.003, {.x = s * (wide / 2 - 0.0002), .bevel = 0.0008});
  }
}
/** The end of the barrel: a cage of slots, dark inside. */
void brake(const PropDraw& d, double r, double z0, double z1, double y = Y) {
  bar(d.m("trim"), d, r, z0, z1, y, {.segs = 12});
  for (int i = 0; i < 3 && !d.plain; i++) for (int a : {0, 1, 2}) box(d.m("grip"), xf({sin(a * TAU / 3 + 0.5) * r * 0.8, y + cos(a * TAU / 3 + 0.5) * r * 0.8, z0 + ((i + 1) * (z1 - z0)) / 4}, {0, 0, -(a * TAU / 3 + 0.5)}), {r * 0.9, r * 0.5, (z1 - z0) * 0.14}, d.sk);
  bar(d.m("grip"), d, r * 0.5, z1 - 0.001, z1 + 0.0006, y, {.segs = 10});
}
constexpr double SLIDE_RAIL = 0.103;

using Channels = Named<ChannelDef>;
/** One set of channels with another over it: `{ ...a, ...b }`. */
Channels over(Channels a, const Channels& b) { a.take(b); return a; }
Channels CHANNELS() {
  return {
    {"main", {.label = "Receiver & barrel", .color = "#41454b", .kind = "metal"}},
    {"frame", {.label = "Fore-end & stock", .color = "#4a4d45", .kind = "plastic"}},
    {"grip", {.label = "Grips & recesses", .color = "#1f2124", .kind = "rubber"}},
    {"trim", {.label = "Bare metal", .color = "#8b9096", .kind = "metal"}},
    {"mag", {.label = "Magazine", .color = "#54575a", .kind = "metal"}},
    {"brass", {.label = "Cartridges", .color = "#c79a45", .kind = "metal"}},
  };
}
/** The same without a magazine. */
Channels NO_BOX() {
  Channels out = CHANNELS();
  std::erase_if(out, [](const auto& c) { return c.first == "mag"; });
  return out;
}
Channels DOT() { return {{"dot", {.label = "Dot of the sight", .color = "#ff3b2a", .kind = "glow"}}}; }

/** A receiver in two halves with its pins, the hump behind it that the stock goes into, and the well a magazine goes up in. */
void receiver(const PropDraw& d, double z1, const V3& well, double wide = 0.036) {
  const auto& [w0, w1, wy] = well;
  block(d.m("main"), d, {{-0.062, 0.058}, {z1, 0.058}, {z1, 0.092}, {z1 - 0.008, 0.099}, {-0.05, 0.099}, {-0.062, 0.09}}, wide);
  block(d.m("main"), d, {{-0.066, 0.03}, {w0 - 0.012, 0.031}, {w0 - 0.006, wy}, {w1 + 0.004, wy + 0.004}, {w1 + 0.01, 0.034}, {z1 - 0.004, 0.046}, {z1 - 0.004, 0.058}, {-0.066, 0.058}}, wide - 0.004);
  for (int s : {-1, 1}) {
    screw(d.m("trim"), d, s * (wide / 2 - 0.0015), 0.046, -0.045);
    screw(d.m("trim"), d, s * (wide / 2 - 0.0015), 0.048, z1 - 0.022);
  }
  // the selector over the thumb, the catch of the magazine before the trigger
  cyl(d.m("trim"), xf({wide / 2 - 0.001, 0.047, 0.008}, {0, 0, 90 * DEG}), 0.006, 0.006, 0.004, d.sk, 10);
  box(d.m("trim"), xf({wide / 2 + 0.001, 0.047, 0.016}, {-20 * DEG, 0, 0}), {0.003, 0.004, 0.017}, d.sk);
  box(d.m("trim"), xf({-wide / 2 + 0.001, 0.04, w0 - 0.022}), {0.004, 0.008, 0.012}, d.sk);
  guard(d.m("main"), d);
  grip(d);
  pull(d);
}
/** The T of a charging handle over the stock. */
void tee(const PropDraw& d, double z, double y) {
  Sink& s = d.part("handle")("trim");
  block(s, d, rect(z - 0.006, z + 0.05, y - 0.004, y + 0.004), 0.012, {.bevel = 0.001});
  block(s, d, {{z - 0.012, y - 0.005}, {z + 0.002, y - 0.005}, {z + 0.002, y + 0.004}, {z - 0.012, y + 0.004}}, 0.044, {.bevel = 0.0015});
}

// ---- what is thrown -----------------------------------------------------------------------------

/** The moves of everything with a fuse. */
Named<PropMove> THROWN() {
  return {
    {"pin", {.about = "the pin with its ring, drawn out to the left", .at = {0.012, 0.052, 0}, .slide = V3{0.05, 0.004, 0}}},
    {"lever", {.about = "the lever, sprung off", .at = {0, 0.062, 0.006}, .slide = V3{0, 0.02, 0.02}, .turn = V3{75, 0, 0}}},
  };
}
/** The fuse every one of them has: its body and cap, the lever down the front of the thing (`r` from its middle, down to `foot`), the pin through it with its ring on the left. Drawn from where the thing ends (`top`). */
void fuse(const PropDraw& d, double r, double foot, double top = 0.04) {
  cyl(d.m("trim"), xf({0, top + 0.004, 0}), 0.0105, 0.012, 0.012, d.sk, 10);
  block(d.m("trim"), d, {{-0.008, 0.046}, {0.012, 0.046}, {0.012, 0.06}, {0.004, 0.064}, {-0.008, 0.062}}, 0.014);
  if (d.worn < 3) {
    sweep(d.part("lever")("lever"), {Vec3(0, 0.0655, -0.006), Vec3(0, 0.066, 0.01), Vec3(0, 0.056, r - 0.004), Vec3(0, 0.036, r + 0.0045), Vec3(0, foot, r + 0.0045)}, Girth(0.0065, 0.0012), d.sk, {.cols = 4, .caps = true, .up = Vec3(1, 0, 0)});
    cyl(d.part("pin")("ring"), xf({0.002, 0.054, 0.006}, {0, 0, 90 * DEG}), 0.0014, 0.0014, 0.026, d.sk, 6);
    lathe(d.part("pin")("ring"), {{0.0105, -0.0012}, {0.0125, 0}, {0.0105, 0.0012}, {0.0095, 0}, {0.0105, -0.0012}}, xf({0.0175, 0.0445, 0.006}, {0, 0, 90 * DEG}), d.sk, {.cols = d.plain ? 6 : 14});
  }
}
Fn<Spots(const SpotsFor&)> thrown(double y0, double y1) {
  return [=](const SpotsFor&) -> Spots { return {{"top", {0, y1, 0}}, {"foot", {0, y0, 0}}, {"up", {0, 1, 0}}, {"pin", {0.03, 0.05, 0.006}}}; };
}
Channels FUSE() { return {{"trim", {.label = "Fuse", .color = "#8d9499", .kind = "metal"}}, {"lever", {.label = "Lever", .color = "#6f7568", .kind = "metal"}}, {"ring", {.label = "Pin & ring", .color = "#c9c2a8", .kind = "metal"}}}; }

}  // namespace
}  // namespace fx::props

namespace fx {
void bring_props_guns() {
  using namespace props;

  reg({
    .id = "carbine",
    .label = "Carbine",
    .about = "A short automatic rifle of today: a straight stock on a tube, a slotted fore-end, a curved magazine, an open dot sight on a rail. The magazine, the bolt, the charging handle and the trigger move. `AimRifle`, the `View` clips.",
    .kind = "weapon",
    .filed = filed("modern"),
    .channels = over(CHANNELS(), DOT()),
    .grip = "handle",
    .thick = FistGirth(0.027, 0.04),
    .build = [](const PropDraw& d) {
      receiver(d, 0.215, {0.128, 0.186, 0.004});
      port(d, 0.0185, Y + 0.004, 0.115);
      rail(d.m("main"), d, -0.045, 0.21, SLIDE_RAIL);
      foreEnd(d, 0.217, 0.45, 0.044, 0.1, 0.044);
      rail(d.m("main"), d, 0.222, 0.445, SLIDE_RAIL);
      bar(d.m("main"), d, 0.0095, 0.45, 0.575);
      block(d.m("main"), d, rect(0.462, 0.485, 0.055, 0.092), 0.02);
      // the front sight, folded down before the dot
      block(d.m("main"), d, {{0.4, 0.108}, {0.44, 0.108}, {0.436, 0.118}, {0.404, 0.118}}, 0.014);
      brake(d, 0.0125, 0.572, 0.62);
      box0(d, {{0.157, 0.03}, {0.16, -0.02}, {0.172, -0.08}, {0.196, -0.142}}, 0.052, 0.022);
      tee(d, -0.06, 0.0985);
      dot(d, 0.05, 0.146, 0.107);
      // the stock on its tube, its toe cut away
      bar(d.m("main"), d, 0.0145, -0.24, -0.06, 0.072);
      for (int i = 0; i < 4; i++) box(d.m("grip"), xf({0, 0.0575, -0.09 - i * 0.018}), {0.008, 0.004, 0.006}, d.sk);
      block(d.m("frame"), d, {{-0.15, 0.09}, {-0.292, 0.092}, {-0.292, -0.028}, {-0.272, -0.03}, {-0.236, 0.028}, {-0.155, 0.05}}, 0.032, {.holes = List<Line>{Line{{-0.262, 0.035}, {-0.272, 0.01}, {-0.276, 0.048}, {-0.25, 0.05}}}});
      block(d.m("grip"), d, rect(-0.302, -0.29, -0.026, 0.092), 0.034);
      if (d.worn >= 2) for (double z : {-0.2, 0.3}) box(d.m("grip"), xf({0, 0.07, z}), {0.047, z < 0 ? 0.05 : 0.062, 0.024}, d.sk);
    },
    .moves = GUNS().at("carbine").moves,
    .spots = points("carbine"),
  });

  reg({
    .id = "compactsmg",
    .label = "Compact submachine gun",
    .about = "A short submachine gun of today: a closed box of a receiver, a straight thin magazine ahead of the trigger, a cocking knob on the left over a short fore-end, a folding frame of a stock and an open dot sight. The magazine, the bolt, the knob and the trigger move. `AimRifle`, the `View` clips.",
    .kind = "weapon",
    .filed = filed("modern"),
    .channels = over(CHANNELS(), DOT()),
    .grip = "handle",
    .thick = FistGirth(0.027, 0.04),
    .build = [](const PropDraw& d) {
      receiver(d, 0.225, {0.142, 0.186, -0.012}, 0.038);
      port(d, 0.0195, Y + 0.004, 0.12, 0.05, 0.016);
      foreEnd(d, 0.222, 0.375, 0.042, 0.088, 0.042);
      block(d.m("main"), d, {{0.215, 0.085}, {0.375, 0.085}, {0.37, 0.1}, {0.215, 0.1}}, 0.03);
      box(d.m("grip"), xf({0.0152, 0.097, 0.232}), {0.002, 0.007, 0.12}, d.sk);
      rail(d.m("main"), d, -0.045, 0.36, SLIDE_RAIL);
      // the stop a hand on so short a fore-end wants before the muzzle
      block(d.m("frame"), d, {{0.352, 0.045}, {0.374, 0.045}, {0.37, 0.022}, {0.36, 0.016}}, 0.024);
      bar(d.m("main"), d, 0.0085, 0.37, 0.4);
      bar(d.m("trim"), d, 0.0115, 0.395, 0.43);
      bar(d.m("grip"), d, 0.005, 0.4295, 0.4306);
      box0(d, {{0.165, 0.02}, {0.165, -0.06}, {0.167, -0.19}}, 0.034, 0.02, 6);
      Sink& h = d.part("handle")("trim");
      cyl(h, xf({0.025, 0.098, 0.25}, {0, 0, 90 * DEG}), 0.004, 0.004, 0.022, d.sk, 8);
      cyl(h, xf({0.036, 0.098, 0.25}, {0, 0, 90 * DEG}), 0.007, 0.0065, 0.012, d.sk, 10);
      dot(d, 0.05, 0.146, 0.107);
      block(d.m("main"), d, rect(-0.078, -0.06, 0.035, 0.09), 0.034);
      if (d.worn < 3) {
        for (const auto& [y0, y1] : Line{{0.082, 0.082}, {0.045, 0.02}}) sweep(d.m("main"), {Vec3(0, y0, -0.07), Vec3(0, (y0 + y1) / 2, -0.16), Vec3(0, y1, -0.262)}, Girth(0.0055, 0.0055), d.sk, {.cols = 6});
        block(d.m("grip"), d, {{-0.272, -0.002}, {-0.258, 0}, {-0.256, 0.096}, {-0.27, 0.1}}, 0.03);
      }
    },
    .moves = GUNS().at("compactsmg").moves,
    .spots = points("compactsmg"),
  });

  reg({
    .id = "lmg",
    .label = "Light machine gun",
    .about = "A belt-fed light machine gun of today: a deep receiver under a hinged cover, the belt in a box hung under it, a heavy barrel with a carrying handle, a folded bipod, an open dot sight. The box, the bolt, the cocking handle on the left and the trigger move. `AimRifle`, the `View` clips.",
    .kind = "weapon",
    .filed = filed("modern"),
    .channels = over(over(CHANNELS(), {{"mag", {.label = "Belt box", .color = "#5a6048", .kind = "plastic"}}}), DOT()),
    .grip = "handle",
    .thick = FistGirth(0.027, 0.04),
    .build = [](const PropDraw& d) {
      block(d.m("main"), d, {{-0.075, 0.03}, {0.115, 0.03}, {0.125, 0.012}, {0.215, 0.012}, {0.225, 0.034}, {0.27, 0.036}, {0.27, 0.086}, {-0.075, 0.086}}, 0.046);
      // the cover over the feed, its hinge and its catch
      block(d.m("main"), d, {{-0.045, 0.086}, {0.24, 0.086}, {0.236, 0.104}, {0.1, 0.112}, {-0.03, 0.112}, {-0.045, 0.102}}, 0.05);
      cyl(d.m("trim"), xf({0, 0.092, 0.246}, {0, 0, 90 * DEG}), 0.005, 0.005, 0.054, d.sk, 8);
      box(d.m("trim"), xf({0, 0.1, -0.05}), {0.02, 0.012, 0.01}, d.sk);
      rail(d.m("main"), d, -0.03, 0.11, 0.1155);
      port(d, 0.0235, 0.05, 0.13, 0.055, 0.016);
      guard(d.m("main"), d);
      grip(d);
      pull(d);
      for (int s : {-1, 1}) for (double z : {-0.055, 0.01, 0.25}) screw(d.m("trim"), d, s * 0.0225, 0.05, z);
      foreEnd(d, 0.272, 0.47, 0.036, 0.09, 0.05);
      bar(d.m("main"), d, 0.0135, 0.27, 0.74, Y + 0.004);
      bar(d.m("main"), d, 0.0075, 0.44, 0.6, 0.048);
      block(d.m("main"), d, rect(0.58, 0.61, 0.042, 0.095), 0.026);
      // the front sight on its post, the carrying handle laid over to the left
      block(d.m("main"), d, {{0.585, 0.093}, {0.606, 0.093}, {0.6, 0.128}, {0.591, 0.128}}, 0.007);
      sweep(d.m("main"), {Vec3(0, 0.088, 0.485), Vec3(0.03, 0.106, 0.48), Vec3(0.05, 0.11, 0.45), Vec3(0.052, 0.11, 0.36)}, Girth(0.0048, 0.0048), d.sk, {.cols = 6});
      bar(d.m("grip"), d, 0.0095, 0.35, 0.455, 0.11, {.x = 0.052});
      // the bipod, folded back under the barrel
      for (int s : {-1, 1}) if (d.worn < 2 || s > 0) {
        sweep(d.m("trim"), {Vec3(s * 0.012, 0.046, 0.62), Vec3(s * 0.024, 0.03, 0.55), Vec3(s * 0.028, 0.024, 0.44)}, Girth(0.005, 0.005), d.sk, {.cols = 6, .caps = true});
        box(d.m("grip"), xf({s * 0.028, 0.023, 0.432}), {0.012, 0.012, 0.02}, d.sk);
      }
      brake(d, 0.0165, 0.725, 0.78, Y + 0.004);
      // the box, its lid and its ribs, and the end of the belt going up into the feed on the right
      Sink& b = d.part("magazine")("mag");
      Sink& br = d.part("magazine")("brass");
      block(b, d, {{0.105, 0}, {0.235, 0}, {0.238, -0.095}, {0.225, -0.108}, {0.115, -0.108}, {0.102, -0.095}}, 0.072, {.x = -0.01, .bevel = 0.004});
      block(b, d, rect(0.1, 0.24, -0.004, 0.006), 0.076, {.x = -0.01});
      for (int s : {-1, 1}) for (double z : {0.135, 0.17, 0.205}) block(b, d, rect(z - 0.007, z + 0.007, -0.092, -0.016), 0.004, {.x = -0.01 + s * 0.037});
      for (int i = 0; i < 5; i++) {
        const double a = i / 4.0, x = -0.05 + 0.028 * a * a, y = 0.004 + 0.074 * a;
        bar(br, d, 0.0055, 0.135, 0.185, y, {.x = x, .segs = 8});
        bar(br, d, 0.0035, 0.185, 0.2, y, {.x = x, .r1 = 0.0012, .segs = 8});
        box(d.part("magazine")("trim"), xf({x - 0.001, y, 0.15}), {0.011, 0.013, 0.007}, d.sk);
      }
      Sink& h = d.part("handle")("trim");
      box(h, xf({0.026, 0.068, 0.235}), {0.012, 0.01, 0.026}, d.sk);
      cyl(h, xf({0.043, 0.068, 0.235}, {0, 0, 90 * DEG}), 0.0065, 0.0055, 0.026, d.sk, 10);
      dot(d, 0.03, 0.166, 0.119);
      // a solid stock, hollowed under
      block(d.m("frame"), d, {{-0.075, 0.088}, {-0.32, 0.094}, {-0.32, -0.032}, {-0.29, -0.034}, {-0.235, 0.02}, {-0.12, 0.034}, {-0.075, 0.032}}, 0.038, {.bevel = 0.004});
      block(d.m("grip"), d, rect(-0.332, -0.318, -0.03, 0.094), 0.042);
      for (int i = 0; i < 3; i++) for (int s : {-1, 1}) box(d.m("grip"), xf({s * 0.0188, 0.062, -0.17 - i * 0.03}), {0.0015, 0.03, 0.01}, d.sk);
    },
    .moves = GUNS().at("lmg").moves,
    .spots = points("lmg"),
  });

  reg({
    .id = "pumpgun",
    .label = "Pump shotgun",
    .about = "A pump-action shotgun of today in black furniture: a pistol-gripped stock, a ribbed pump on the tube under the barrel, spare cartridges in a rack on the left of the receiver, a ghost ring and a post to aim by. The pump, the bolt and the trigger move, and `shell` is one cartridge for the hand. `AimRifle`, `Rack`, the `View` clips.",
    .kind = "weapon",
    .filed = filed("modern"),
    .channels = over(NO_BOX(), {{"brass", {.label = "Cartridge heads", .color = "#c79a45", .kind = "metal"}}, {"shell", {.label = "Cartridges", .color = "#a83226", .kind = "plastic"}}, {"dot", {.label = "Post", .color = "#ff7a3a", .kind = "glow"}}}),
    .grip = "handle",
    .thick = FistGirth(0.027, 0.04),
    .build = [](const PropDraw& d) {
      block(d.m("main"), d, {{-0.065, 0.034}, {0.205, 0.03}, {0.215, 0.036}, {0.215, 0.088}, {0.2, 0.096}, {-0.03, 0.096}, {-0.065, 0.082}}, 0.037, {.bevel = 0.004});
      port(d, 0.019, Y + 0.002, 0.11, 0.07, 0.02);
      block(d.m("grip"), d, rect(0.1, 0.185, 0.0285, 0.032), 0.022, {.bevel = 0.0008});
      guard(d.m("main"), d);
      grip(d);
      pull(d);
      for (int s : {-1, 1}) for (double z : {0.02, 0.06}) screw(d.m("trim"), d, s * 0.018, 0.046, z);
      bar(d.m("main"), d, 0.0125, 0.21, 0.72, Y + 0.004, {.segs = 14});
      bar(d.m("grip"), d, 0.0088, 0.7195, 0.7208, Y + 0.004);
      bar(d.m("main"), d, 0.0125, 0.21, 0.63, 0.04);
      bar(d.m("trim"), d, 0.0138, 0.61, 0.645, 0.04);
      block(d.m("main"), d, rect(0.592, 0.608, 0.03, 0.088), 0.022);
      // the pump, ribbed for the hand
      Sink& p = d.part("handle")("frame");
      Sink& g = d.part("handle")("grip");
      block(p, d, {{-0.02, 0.028}, {-0.012, 0.018}, {0.012, 0.018}, {0.02, 0.028}, {0.0215, 0.046}, {0.0175, 0.058}, {-0.0175, 0.058}, {-0.0215, 0.046}}, 0.18, {.bevel = 0.004, .m = xf({0, 0, 0.36}) * FLAT});
      for (int i = 0; i < 9; i++) box(g, xf({0, 0.0315, 0.29 + i * 0.0175}), {0.0445, 0.022, 0.005}, d.sk);
      for (int s : {-1, 1}) box(d.part("handle")("trim"), xf({s * 0.0135, 0.041, 0.245}), {0.003, 0.009, 0.07}, d.sk);
      // four to hand on the left side
      box(d.m("grip"), xf({0.0195, 0.064, 0.09}), {0.003, 0.044, 0.112}, d.sk);
      for (int i = 0; i < 4; i++) if (d.worn < 2 || i != 2) {
        const double z = 0.05 + i * 0.026;
        cyl(d.m("shell"), xf({0.031, 0.064, z}), 0.0098, 0.0098, 0.05, d.sk, 10);
        cyl(d.m("brass"), xf({0.031, 0.036, z}), 0.0102, 0.0106, 0.013, d.sk, 10);
      }
      // the ring to look through and the post at the muzzle: the eye, the middle of the one and the top of the other in a line
      const double line = GUNS().at("pumpgun").eye[1];
      rail(d.m("main"), d, -0.02, 0.09, 0.0985);
      tube(d.m("main"), d, 0.0105, 0.0026, -0.004, 0.003, line);
      box(d.m("main"), xf({0, 0.106, 0}), {0.012, 0.006, 0.016}, d.sk);
      block(d.m("main"), d, {{0.688, 0.084}, {0.712, 0.084}, {0.707, line - 0.004}, {0.698, line - 0.004}}, 0.007);
      box(d.m("dot"), xf({0, line - 0.002, 0.702}), {0.003, 0.004, 0.005}, d.sk);
      block(d.m("frame"), d, {{-0.065, 0.08}, {-0.3, 0.07}, {-0.3, -0.055}, {-0.28, -0.058}, {-0.2, -0.002}, {-0.1, 0.028}, {-0.065, 0.034}}, 0.036, {.bevel = 0.005});
      block(d.m("grip"), d, {{-0.32, -0.052}, {-0.298, -0.054}, {-0.298, 0.07}, {-0.318, 0.068}}, 0.038, {.bevel = 0.004});
      // the one for the hand, lying the way it goes in
      const ToSink s = d.part("shell");
      bar(s("shell"), d, 0.0098, 0.112, 0.165, 0.018, {.segs = 10});
      bar(s("brass"), d, 0.0104, 0.1, 0.113, 0.018, {.segs = 10});
    },
    .moves = GUNS().at("pumpgun").moves,
    .spots = points("pumpgun"),
  });

  reg({
    .id = "marksman",
    .label = "Marksman rifle",
    .about = "A long self-loading rifle of today: a heavy barrel out of a long slotted fore-end, a straight box magazine, a stock with a raised cheek piece, a telescopic sight one looks through, with a cross in it. The magazine, the bolt, the charging handle and the trigger move. `AimRifle`, `AimProne`, the `View` clips.",
    .kind = "weapon",
    .filed = filed("modern"),
    .channels = over(CHANNELS(), {{"frame", {.label = "Fore-end & stock", .color = "#6d6650", .kind = "plastic"}}}),
    .grip = "handle",
    .thick = FistGirth(0.027, 0.04),
    .build = [](const PropDraw& d) {
      receiver(d, 0.225, {0.13, 0.2, -0.004}, 0.04);
      port(d, 0.0205, Y + 0.004, 0.125, 0.07, 0.019);
      rail(d.m("main"), d, -0.045, 0.225, SLIDE_RAIL);
      foreEnd(d, 0.227, 0.52, 0.042, 0.1, 0.046);
      bar(d.m("main"), d, 0.0115, 0.52, 0.72);
      block(d.m("main"), d, rect(0.53, 0.552, 0.052, 0.09), 0.022);
      brake(d, 0.0155, 0.715, 0.78);
      box0(d, {{0.165, 0.026}, {0.167, -0.03}, {0.176, -0.112}}, 0.062, 0.025, 3);
      tee(d, -0.05, 0.0985);
      // the glass: a tube that is hollow, wider at both ends, on two rings; the cross is on the sight line
      const double y = GUNS().at("marksman").eye[1];
      if (d.plain) for (const auto& [r, a, b] : List<V3>{{0.0225, -0.055, -0.02}, {0.0195, -0.02, 0.075}, {0.0245, 0.075, 0.115}}) bar(d.m("main"), d, r, a, b, y);
      else lathe(d.m("main"), {{0.0195, -0.055}, {0.0225, -0.055}, {0.0225, -0.028}, {0.0195, -0.012}, {0.0195, 0.066}, {0.0245, 0.084}, {0.0245, 0.115}, {0.0225, 0.115}, {0.0225, 0.086}, {0.0175, 0.066}, {0.0175, -0.012}, {0.0195, -0.03}, {0.0195, -0.055}}, xf({0, y, 0}, {90 * DEG, 0, 0}), d.sk, {.cols = 24});
      for (double z : {0.002, 0.054}) {
        block(d.m("trim"), d, rect(z - 0.009, z + 0.009, 0.105, y - 0.016), 0.024);
        tube(d.m("trim"), d, 0.0218, 0.0032, z - 0.008, z + 0.008, y);
        for (int s : {-1, 1}) screw(d.m("main"), d, s * 0.012, 0.114, z, 0.004);
      }
      cyl(d.m("main"), xf({0, y + 0.024, 0.028}), 0.008, 0.009, 0.014, d.sk, 12);
      cyl(d.m("main"), xf({-0.024, y, 0.028}, {0, 0, 90 * DEG}), 0.008, 0.009, 0.014, d.sk, 12);
      if (!d.plain) for (const auto& [w, h] : Line{{0.036, 0.0004}, {0.0004, 0.036}}) box(d.m("grip"), xf({0, y, 0.075}), {w, h, 0.0005}, d.sk);
      if (!d.plain) for (int s : {-1, 1}) box(d.m("grip"), xf({s * 0.013, y, 0.075}), {0.0095, 0.0014, 0.0006}, d.sk);
      box(d.m("grip"), xf({0, y - 0.013, 0.075}), {0.0014, 0.0095, 0.0006}, d.sk);
      // the stock, with the piece a cheek lies on
      bar(d.m("main"), d, 0.0145, -0.2, -0.06, 0.072);
      block(d.m("frame"), d, {{-0.12, 0.088}, {-0.315, 0.09}, {-0.315, -0.036}, {-0.29, -0.038}, {-0.22, 0.024}, {-0.12, 0.045}}, 0.034, {.bevel = 0.003, .holes = List<Line>{Line{{-0.285, 0.06}, {-0.285, 0.022}, {-0.268, 0.022}, {-0.24, 0.048}, {-0.235, 0.06}}}});
      block(d.m("frame"), d, {{-0.13, 0.092}, {-0.27, 0.092}, {-0.275, 0.108}, {-0.262, 0.114}, {-0.14, 0.114}, {-0.128, 0.106}}, 0.03, {.bevel = 0.005});
      block(d.m("grip"), d, rect(-0.332, -0.313, -0.034, 0.09), 0.037, {.bevel = 0.003});
      if (d.worn >= 2) for (double z : {0.33, 0.44}) box(d.m("grip"), xf({0, 0.071, z}), {0.049, 0.062, 0.022}, d.sk);
    },
    .moves = GUNS().at("marksman").moves,
    .spots = points("marksman"),
  });

  reg({
    .id = "sidearm",
    .label = "Service pistol",
    .about = "A self-loading pistol of today with a moulded frame: a squared slide with grooves front and back, a rail under the muzzle, three dots to aim by, the magazine in the grip. The magazine, the slide (`bolt`) and the trigger move. `AimPistol`, `FirePistol`, the `View` clips.",
    .kind = "weapon",
    .filed = filed("modern"),
    .channels = {{"main", {.label = "Slide", .color = "#3a3d42", .kind = "metal"}}, {"frame", {.label = "Frame", .color = "#2c2e31", .kind = "plastic"}}, {"grip", {.label = "Grip & recesses", .color = "#1f2124", .kind = "rubber"}}, {"trim", {.label = "Barrel & trigger", .color = "#8b9096", .kind = "metal"}}, {"mag", {.label = "Magazine", .color = "#54575a", .kind = "metal"}}, {"brass", {.label = "Cartridges", .color = "#c79a45", .kind = "metal"}}, {"dot", {.label = "Dots of the sights", .color = "#c8f08a", .kind = "glow"}}},
    .grip = "handle",
    .thick = FistGirth(0.029, 0.042),
    .build = [](const PropDraw& d) {
      const double k = d.hand;
      // the grip, with the well in it, a beaver tail over the web of the hand, panels at the sides
      block(d.m("frame"), d, {{-0.036, 0.046}, {-0.044, 0.04}, {-0.024, 0.026}, {-0.025, -0.01}, {-0.035, -0.058}, {0.004, -0.066}, {0.0165, -0.008}, {0.022, 0.03}, {0.152, 0.034}, {0.152, 0.047}}, 0.026 * k, {.bevel = 0.0045});
      for (int s : {-1, 1}) block(d.m("grip"), d, {{-0.018, 0.012}, {0.009, 0.014}, {0.005, -0.022}, {-0.004, -0.052}, {-0.027, -0.048}, {-0.02, -0.014}}, 0.003, {.x = s * 0.0128 * k, .bevel = 0.001});
      for (int i = 0; i < 5 && !d.plain; i++) box(d.m("grip"), xf({0, 0.006 - i * 0.0115, 0.0165 - i * 0.0028}, {-13 * DEG, 0, 0}), {0.018 * k, 0.005, 0.0035}, d.sk);
      for (int i = 0; i < 3; i++) box(d.m("frame"), xf({0, 0.0325, 0.107 + i * 0.013}), {0.0215, 0.005, 0.007}, d.sk);
      guard(d.m("frame"), d, 0.026, 0.094, 0.033);
      pull(d, 0.05, 0.032);
      box(d.m("trim"), xf({0.0138 * k, 0.038, 0.016}), {0.0025, 0.005, 0.03}, d.sk);
      // the barrel inside, seen through the port and when the slide is back
      bar(d.m("trim"), d, 0.0075, 0.02, 0.163, 0.062);
      bar(d.m("grip"), d, 0.0045, 0.1628, 0.1638, 0.062);
      box(d.m("trim"), xf({0, 0.066, 0.07}), {0.017, 0.016, 0.036}, d.sk);
      // the slide: two walls and a roof, open at the port and at the nose
      const ToSink s = d.part("bolt");
      const double W = 0.027;
      block(s("main"), d, {{-0.044, 0.047}, {0.05, 0.047}, {0.05, 0.079}, {-0.038, 0.079}, {-0.044, 0.073}}, W, {.bevel = 0.003});
      block(s("main"), d, rect(0.09, 0.158, 0.071, 0.079), W, {.bevel = 0.003});
      for (int x : {-1, 1}) block(s("main"), d, rect(0.088, 0.158, 0.047, 0.075), 0.0055, {.x = x * (W / 2 - 0.00275), .bevel = 0.0015});
      block(s("main"), d, rect(0.048, 0.092, 0.047, 0.079), 0.006, {.x = W / 2 - 0.003, .bevel = 0.002});
      block(s("main"), d, rect(0.048, 0.092, 0.047, 0.057), 0.006, {.x = -W / 2 + 0.003, .bevel = 0.002});
      for (int x : {-1, 1}) {
        for (int i = 0; i < 6 && !d.plain; i++) box(s("grip"), xf({x * W / 2, 0.063, -0.036 + i * 0.0068}, {10 * DEG, 0, 0}), {0.0012, 0.022, 0.0026}, d.sk);
        for (int i = 0; i < 4 && !d.plain; i++) box(s("grip"), xf({x * W / 2, 0.063, 0.122 + i * 0.0068}, {10 * DEG, 0, 0}), {0.0012, 0.02, 0.0026}, d.sk);
      }
      // the sights: a notch with a dot either side of it and a post with one, all three in the line
      const double line = GUNS().at("sidearm").eye[1];
      for (int x : {-1, 1}) {
        box(s("grip"), xf({x * 0.0065, line - 0.0035, -0.032}), {0.0075, 0.0085, 0.009}, d.sk);
        cyl(s("dot"), xf({x * 0.0065, line - 0.0025, -0.0366}, {90 * DEG, 0, 0}), 0.0012, 0.0012, 0.0006, d.sk, 8);
      }
      box(s("grip"), xf({0, line - 0.006, -0.032}), {0.018, 0.005, 0.009}, d.sk);
      box(s("grip"), xf({0, line - 0.0045, 0.148}), {0.0036, 0.009, 0.008}, d.sk);
      cyl(s("dot"), xf({0, line - 0.0022, 0.1438}, {90 * DEG, 0, 0}), 0.0013, 0.0013, 0.0006, d.sk, 8);
      // the magazine, up in the grip: its foot is what shows until it comes out
      const ToSink g = d.part("magazine");
      const V3 out = GUNS().at("sidearm").out;
      const double a = atan2(out[2], -out[1]);
      box(g("mag"), xf({0, -0.018, -0.0055}, {-a, 0, 0}), {0.0145, 0.094, 0.026}, d.sk);
      block(g("mag"), d, {{-0.038, -0.0665}, {0.0075, -0.0745}, {0.009, -0.0655}, {-0.0365, -0.0575}}, 0.028 * k, {.bevel = 0.002});
      rounds(g("brass"), d, 0.03, 0.0045, 0.0048, 0.024);
    },
    .moves = GUNS().at("sidearm").moves,
    .spots = points("sidearm"),
  });

  // ---- what is thrown, and what is stuck to a door ------------------------------------------------

  reg({
    .id = "fraggrenade",
    .label = "Fragmentation grenade",
    .about = "A round steel hand grenade of today: a smooth shell with a seam and a yellow band under its neck, a lever down its front, a pin with a ring. In the fist, the fuse past the thumb. The pin and the lever move. `ViewThrow`, `ThrowGun`.",
    .kind = "weapon",
    .filed = filed("modern"),
    .channels = over({{"main", {.label = "Shell", .color = "#4d5638", .kind = "metal"}}, {"band", {.label = "Band", .color = "#d9b23a", .kind = "plastic"}}}, FUSE()),
    .grip = "handle",
    .thick = 0.054,
    .build = [](const PropDraw& d) {
      lathe(d.m("main"), {{0, -0.034}, {0.012, -0.033}, {0.022, -0.026}, {0.0275, -0.013}, {0.0285, -0.001}, {0.0278, 0.0005}, {0.0285, 0.002}, {0.0265, 0.015}, {0.02, 0.027}, {0.0125, 0.035}}, xf(), d.sk, {.cols = d.plain ? 9 : 18});
      lathe(d.m("band"), {{0.0222, 0.0245}, {0.0186, 0.0295}}, xf(), d.sk, {.cols = d.plain ? 9 : 18});
      fuse(d, 0.0275, -0.012);
    },
    .moves = THROWN(),
    .spots = thrown(-0.034, 0.066),
  });

  reg({
    .id = "smokegrenade",
    .label = "Smoke grenade",
    .about = "A smoke grenade: a plain can with a rolled rim at both ends and a broad coloured band, vents round its top, a lever down its front, a pin with a ring. In the fist, the fuse past the thumb. The pin and the lever move. `ViewThrow`, `ThrowGun`.",
    .kind = "weapon",
    .filed = filed("modern"),
    .channels = over({{"main", {.label = "Can", .color = "#6f7872", .kind = "metal"}}, {"band", {.label = "Band", .color = "#d8d6cc", .kind = "plastic"}}}, FUSE()),
    .grip = "handle",
    .thick = 0.05,
    .build = [](const PropDraw& d) {
      lathe(d.m("main"), {{0, -0.071}, {0.022, -0.071}, {0.0262, -0.069}, {0.0262, -0.066}, {0.0248, -0.064}, {0.0248, 0.03}, {0.0262, 0.032}, {0.0262, 0.035}, {0.022, 0.0365}, {0, 0.0365}}, xf(), d.sk, {.cols = d.plain ? 9 : 18});
      lathe(d.m("band"), {{0.0252, -0.022}, {0.0254, -0.021}, {0.0254, 0.009}, {0.0252, 0.01}}, xf(), d.sk, {.cols = d.plain ? 9 : 18});
      for (int i = 0; i < 4; i++) cyl(d.m("trim"), xf({cos((i / 4.0) * TAU + 0.8) * 0.0165, 0.037, sin((i / 4.0) * TAU + 0.8) * 0.0165}), 0.0035, 0.0035, 0.0012, d.sk, 8);
      fuse(d, 0.0245, -0.045, 0.037);
    },
    .moves = THROWN(),
    .spots = thrown(-0.071, 0.066),
  });

  reg({
    .id = "flashgrenade",
    .label = "Flash grenade",
    .about = "A flash grenade: a slim charge in a six-sided steel cage with two rows of holes, a cap at each end, a lever down its front, a pin with a ring. In the fist, the fuse past the thumb. The pin and the lever move. `ViewThrow`, `ThrowGun`.",
    .kind = "weapon",
    .filed = filed("modern"),
    .channels = over({{"main", {.label = "Cage", .color = "#3a3d42", .kind = "metal"}}, {"band", {.label = "Charge", .color = "#b9bdb8", .kind = "metal"}}}, FUSE()),
    .grip = "handle",
    .thick = 0.043,
    .build = [](const PropDraw& d) {
      for (double y : {-0.066, 0.029}) cyl(d.m("main"), xf({0, y, 0}, {0, 30 * DEG, 0}), 0.0235, 0.0235, 0.014, d.sk, 6);
      cyl(d.m("band"), xf({0, -0.018, 0}), 0.0155, 0.0155, 0.09, d.sk, 12);
      // six sides, each a plate with two holes
      const Line plate{{-0.0106, -0.06}, {0.0106, -0.06}, {0.0106, 0.023}, {-0.0106, 0.023}};
      const List<Line> holes = d.plain ? List<Line>() : List<Line>{circle(0, -0.039, 0.0068, 10), circle(0, 0.003, 0.0068, 10)};
      for (int i = 0; i < 6; i++) block(d.m("main"), d, plate, 0.0032, {.bevel = 0.0007, .holes = holes, .m = Mat4().makeRotationY((i / 6.0) * TAU).multiply(Mat4().makeTranslation(0, 0, 0.0188))});
      fuse(d, 0.02, -0.045, 0.037);
    },
    .moves = THROWN(),
    .spots = thrown(-0.073, 0.066),
  });

  reg({
    .id = "breachcharge",
    .label = "Breaching charge",
    .about = "A charge to open a door with: a flat plate with a sticky face, two wrapped blocks strapped to it and between them a box with a switch and a lamp, wires over it, and a handle across the back. The fist on the handle, the face away from it (+Z). The switch moves; the lamp is a channel of its own. `ViewPlant`, `PlantCharge`.",
    .kind = "weapon",
    .filed = filed("modern"),
    .channels = {{"main", {.label = "Plate", .color = "#3b3f3a", .kind = "plastic"}}, {"block", {.label = "Blocks", .color = "#b8a67c", .kind = "cloth"}}, {"strap", {.label = "Straps & handle", .color = "#1f2124", .kind = "rubber"}}, {"trim", {.label = "Box", .color = "#5c6166", .kind = "metal"}}, {"wire", {.label = "Wires", .color = "#c23a2c", .kind = "plastic"}}, {"lamp", {.label = "Lamp", .color = "#ff3b2a", .kind = "glow"}}},
    .grip = "handle",
    .thick = 0.026,
    .build = [](const PropDraw& d) {
      const double F = CHARGE_FACE;
      block(d.m("main"), d, {{-0.1, -0.13}, {0.1, -0.13}, {0.11, -0.12}, {0.11, 0.12}, {0.1, 0.13}, {-0.1, 0.13}, {-0.11, 0.12}, {-0.11, -0.12}}, 0.012, {.bevel = 0.002, .m = xf({0, 0, F - 0.008}) * FLAT});
      box(d.m("block"), xf({0, 0, F - 0.001}), {0.2, 0.24, 0.002}, d.sk);
      for (int s : {-1, 1}) {
        block(d.m("block"), d, {{s * 0.07 - 0.028, -0.105}, {s * 0.07 + 0.028, -0.105}, {s * 0.07 + 0.028, 0.105}, {s * 0.07 - 0.028, 0.105}}, 0.03, {.bevel = 0.005, .m = xf({0, 0, F - 0.028}) * FLAT});
        for (double y : {-0.055, 0.055}) box(d.m("strap"), xf({s * 0.07, y, F - 0.0285}), {0.062, 0.018, 0.0325}, d.sk);
      }
      // the handle over the middle, a foot at each end of it
      cyl(d.m("strap"), xf(), 0.013, 0.013, 0.1, d.sk, 10);
      for (double y : {-0.052, 0.052}) block(d.m("strap"), d, {{-0.012, y - 0.007}, {0.012, y - 0.007}, {F - 0.012, y - 0.012}, {F - 0.012, y + 0.012}, {0.012, y + 0.007}, {-0.012, y + 0.007}}, 0.022, {.bevel = 0.003});
      // the box over it, its lamp and its switch, the wires to both blocks
      block(d.m("trim"), d, {{-0.03, 0.062}, {0.03, 0.062}, {0.03, 0.112}, {-0.03, 0.112}}, 0.034, {.bevel = 0.003, .m = xf({0, 0, F - 0.03}) * FLAT});
      cyl(d.m("lamp"), xf({0.016, 0.099, F - 0.048}, {90 * DEG, 0, 0}), 0.0045, 0.005, 0.005, d.sk, 10);
      cyl(d.part("switch")("trim"), xf({-0.008, 0.088, F - 0.055}, {70 * DEG, 0, 0}), 0.0028, 0.0035, 0.02, d.sk, 8);
      for (int s : {-1, 1}) if (d.worn < 3 || s > 0) sweep(d.m("wire"), {Vec3(s * 0.024, 0.075, F - 0.046), Vec3(s * 0.04, 0.066, F - 0.058), Vec3(s * 0.055, 0.03, F - 0.052), Vec3(s * 0.066, 0.012, F - 0.043)}, Girth(0.0022, 0.0022), d.sk, {.cols = 6, .caps = true});
    },
    .moves = {{"switch", {.about = "the switch on the box, thrown", .at = {-0.008, 0.08, 0.02}, .turn = V3{-50, 0, 0}}}},
    .spots = [](const SpotsFor&) -> Spots { return {{"face", {0, 0, CHARGE_FACE}}, {"foot", {0, -0.13, CHARGE_FACE - 0.03}}, {"up", {0, 1, 0}}, {"lamp", {0.016, 0.099, CHARGE_FACE - 0.05}}, {"switch", {-0.008, 0.094, CHARGE_FACE - 0.06}}}; },
  });
}
}  // namespace fx
