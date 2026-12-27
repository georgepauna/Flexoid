#include "house.h"

#include "../three/shapes.h"

// The things of a house and its yard: what is cooked, cleaned, written and carried with.

namespace fx::props {

/** (written so, the two rods of a hoop part only where the fist is) */
List<Vec3> bail(double half, double rise, int n) {
  List<Vec3> out;
  for (int i = 0; i <= n; i++) {
    const double a = (double(i) / n) * PI, c = cos(a), s = sin(a);
    out.emplace_back(0, half * sign(c) * pow(abs(c), 0.8), rise * (1 - pow(s, 0.6)));
  }
  return out;
}

void pail(const ToSink& m, const Skin& sk, const Mat4& at, int worn, double k) {
  const double H = PAIL.h * k, R0 = PAIL.r0 * k, R1 = PAIL.r1 * k;
  const auto r = [&](double y) { return R0 + ((R1 - R0) * y) / H; };
  // a groove between each two staves, and one chipped at the rim when it is worn
  const auto stave = [&](Vec3& q, double a) {
    const int i = int(round((a / TAU) * 24)), n = i / 2;
    if (i % 2 && hyp(q.x, q.z) > R0 - 0.02 * k) q.x *= 0.965, q.z *= 0.965;
    if (worn >= 2 && n == 4 && q.y > H - 0.01) q.y -= 0.02;
    if (worn >= 3 && n == 9 && q.y > H - 0.01) q.y -= 0.035;
  };
  lathe(m("main"), {{0, 0}, {R0, 0}, {R1, H}, {R1 - 0.012, H}, {R0 - 0.008, 0.02}, {0, 0.02}}, at, sk, {.cols = 24, .warp = stave});
  for (const auto& [y, w] : Line{{0.045 * k, 0.02}, {0.185 * k, 0.022}}) lathe(m("trim"), {{r(y) + 0.001, y}, {r(y) + 0.005, y}, {r(y + w) + 0.005, y + w}, {r(y + w) + 0.001, y + w}}, at, sk, {.cols = 12});
  lathe(m("water"), {{0, H - 0.05}, {r(H - 0.05) - 0.011, H - 0.05}}, at, sk, {.cols = 12});
}

SackLines sackLines(double k) {
  SackLines s;
  s.G = xf({0, 0, 0}, {PI / 2 - SLUNG, 0, 0});
  s.J = {-0.1 * k, -0.01 * k, -0.2 * k};
  s.crest = {s.J[0] + 0.05 * k, s.J[1] + 0.052 * k, s.J[2]};
  s.back = s.J[2] - 0.102 * k - 0.012;
  s.LONG = 0.478 + 0.042 * k;
  return s;
}

namespace {

/** A key: held by its bow at the origin, the bit `len` out along +Y and turned to +X. */
void keyShape(Sink& sink, const Skin& sk, double len, const Mat4& m = FLAT, double z = 0) {
  const double w = 0.0028, bow = 0.011, a = asin(w / bow) / DEG;
  const Line pts = joined({
    arc(0, 0, bow, 90 + a, 450 - a, 10),
    {{w, len - 0.014}, {0.011, len - 0.014}, {0.011, len - 0.009}, {0.007, len - 0.009}, {0.007, len - 0.005}, {0.011, len - 0.005}, {0.011, len}, {-w, len}},
  });
  cut(sink, sk, pts, 0.0026, {.z = z, .holes = {circle(0, -0.001, 0.0055, 8)}, .m = m});
}

/** Lines of writing down a page: `n` of them from `top`, `gap` apart, on the face at `z`. */
void written(Sink& sink, const Skin& sk, double x, double top, double w, int n, double gap, double z) {
  for (int i = 0; i < n; i++) box(sink, xf({x - (i % 3 == 2 ? w * 0.15 : 0), top - i * gap, z}), {w * (i % 3 == 2 ? 0.7 : 1), 0.0035, 0.0006}, sk);
}

/** A tied sack from its foot up: how high, half its width, half its thickness; and how high its cord is (its grip point). */
constexpr V3 TIED[] = {{0, 0.128, 0.084}, {0.035, 0.168, 0.118}, {0.12, 0.183, 0.136}, {0.24, 0.177, 0.132}, {0.34, 0.156, 0.114}, {0.42, 0.12, 0.086}, {0.48, 0.074, 0.054}, {0.52, 0.036, 0.03}, {0.54, 0.027, 0.024}, {0.565, 0.034, 0.027}, {0.59, 0.052, 0.032}, {0.612, 0.058, 0.026}};
constexpr double TIE = GRAINSACK.tie;

/** The cooking pot from its own middle: x out to its handle, y up from the plane of its rim, z across; in the grip's axes the hand on the handle has (the left, palm down: +Y to the pot, +X up). */
constexpr struct { double rim = 0.13, deep = 0.15, handle = 0.18; } POT;
Mat4 potAt() { return Mat4().makeBasis(Vec3(0, -1, 0), Vec3(1, 0, 0), Vec3(0, 0, 1)).setPosition(0.005, 0.18, 0); }

/** A flame: a ball drawn up to a point. */
void flame(Vec3& q) { if (q.y > 0) q.x *= 1 - 0.6 * q.y, q.z *= 1 - 0.6 * q.y; }

/** What the first of them are for, made before there were kinds, and where those belong that are not of any age. */
constexpr struct { std::string_view id, kind, at; } KINDS[] = {
  {"broom", "tool", ""}, {"spoon", "tool", ""}, {"knife", "tool", ""}, {"cloth", "tool", ""}, {"pen", "writing", "modern scifi wasteland"}, {"board", "writing", "modern scifi wasteland"},
  {"book", "writing", ""}, {"sheet", "writing", ""}, {"key", "token", ""}, {"keys", "token", ""}, {"wrench", "tool", "modern scifi wasteland"}, {"cup", "vessel", ""},
  {"slate", "writing", "medieval-machine"}, {"hammer", "tool", ""}, {"mallet", "tool", ""}, {"spade", "tool", ""}, {"prybar", "tool", "steam-modern scifi wasteland"}, {"kettle", "vessel", ""},
  {"shears", "tool", ""}, {"bucket", "vessel", ""}, {"basket", "load", ""}, {"lantern", "light", ""}, {"sack", "load", ""}, {"grainsack", "load", ""}, {"datapad", "device", "scifi"},
  {"pot", "vessel", ""}, {"telescope", "device", "sail-machine wasteland"}, {"gauge", "device", "modern scifi wasteland"}, {"bottle", "vessel", ""}, {"scanner", "device", "scifi"}, {"trivet", "stand", ""},
};

}  // namespace
}  // namespace fx::props

namespace fx {
void bring_props_house() {
  using namespace props;

  reg({
    .id = "broom",
    .label = "Broom",
    .about = "A long-handled broom: `Sweep` holds it near the top of its stick, the bristles 1.17 m down from the fist.",
    .channels = {{"handle", {.label = "Stick", .color = "#b98b4e", .kind = "plastic"}}, {"head", {.label = "Head", .color = "#7a4f2c", .kind = "plastic"}}, {"bristle", {.label = "Bristles", .color = "#c9a45a", .kind = "straw"}}, {"band", {.label = "Binding", .color = "#4a3524", .kind = "leather"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.013 * d.hand;
      rod(d.m("handle"), d.sk, r, -1.055, 0.1);
      ball(d.m("handle"), xf({0, 0.1, 0}, {0, 0, 0}, {r, r * 0.8, r}), d.sk, {.rows = 4, .cols = 8});
      box(d.m("head"), xf({0, -1.075, 0}), {0.3, 0.045, 0.055}, d.sk);
      // bristles in bundles, splayed a little; a worn broom has lost the ends of some
      for (int i = 0; i < 6; i++) {
        const double x = -0.125 + i * 0.05, less = d.worn >= 2 && i % 3 == 1 ? 0.03 : 0;
        cyl(d.m("bristle"), xf({x, -1.146 + less / 2, 0}, {0, 0, (i - 2.5) * 0.03}, {1, 1, 0.8}), 0.021, 0.028, 0.1 - less, d.sk, 6);
      }
      box(d.m("band"), xf({0, -1.108, 0}), {0.304, 0.012, 0.05}, d.sk);
    },
  });

  reg({
    .id = "spoon",
    .label = "Wooden spoon",
    .about = "A long cooking spoon: `Stir` has its bowl 23 cm from the fist, down in the pot.",
    .channels = {{"main", {.label = "Wood", .color = "#b98b4e", .kind = "plastic"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      rod(d.m("main"), d.sk, 0.0085 * d.hand, -0.07, 0.205, {.r1 = 0.0065, .flat = 0.8});
      ball(d.m("main"), xf({0, 0.232, 0.003}, {0, 0, 0}, {0.023, 0.031, 0.009}), d.sk, {.rows = 6, .cols = 10, .warp = [](Vec3& q) { if (q.z > 0) q.z *= 0.35; }});
    },
  });

  reg({
    .id = "knife",
    .label = "Kitchen knife",
    .about = "A cook's knife, its edge to +Z: `Slice` brings it down on the board.",
    .channels = {{"handle", {.label = "Handle", .color = "#2e2a26", .kind = "plastic"}}, {"blade", {.label = "Blade", .color = "#b9c0c6", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      rod(d.m("handle"), d.sk, 0.0105 * d.hand, -0.07, 0.05, {.segs = 8, .flat = 1.5});
      for (double y : {-0.035, 0.015}) ball(d.m("blade"), xf({0, y, 0}, {0, 0, 0}, {0.0125 * d.hand, 0.004, 0.004}), d.sk, {.rows = 3, .cols = 6});
      // the spine runs straight to the point, the edge curves up to it
      cut(d.m("blade"), d.sk, {{-0.008, 0.05}, {0.032, 0.05}, {0.032, 0.165}, {0.027, 0.205}, {0.014, 0.236}, {-0.008, 0.25}}, 0.003, {.m = EDGE});
    },
  });

  reg({
    .id = "cloth",
    .label = "Cloth",
    .about = "A rag or a dishcloth, flat under the palm: `Wipe` takes it over the table.",
    .channels = {{"main", {.label = "Cloth", .color = "#d8cfb4"}}, {"stripe", {.label = "Stripes", .color = "#b2452f"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      // a soft square with a ripple in it, lying in the plane the palm presses on
      const auto lay = [&](const char* ch, double y, double hy, double t) {
        ball(d.m(ch), xf({0.0125, y, 0.03}, {0, 0, 0}, {t, hy, 0.088}), d.sk, {.rows = 6, .cols = 12, .warp = [&](Vec3& q) {
          q.y = sign(q.y) * pow(abs(q.y), 0.55);
          q.z = sign(q.z) * pow(abs(q.z), 0.55);
          q.x += 0.25 * sin((q.y * hy + y) * 60) * sin(q.z * 4);
          if (d.worn >= 2 && q.y > 0.6 && q.z > 0.6) q.y -= 0.25, q.z -= 0.2;
        }});
      };
      lay("main", 0, 0.068, 0.009);
      for (double y : {-0.04, 0.04}) lay("stripe", y, 0.007, 0.0097);
    },
  });

  reg({
    .id = "pen",
    .label = "Pen",
    .about = "A pen or a pencil in the fingertips, point down: `Write` and `TakeNotes`.",
    .channels = {{"main", {.label = "Barrel", .color = "#27425e", .kind = "plastic"}}, {"tip", {.label = "Point & clip", .color = "#c9a94e", .kind = "metal"}}},
    .grip = "item",
    .pinch = true,
    .build = [](const PropDraw& d) {
      rod(d.m("main"), d.sk, 0.0042, -0.024, 0.108, {.segs = 6});
      ball(d.m("main"), xf({0, 0.108, 0}, {0, 0, 0}, {0.0042, 0.003, 0.0042}), d.sk, {.rows = 3, .cols = 6});
      rod(d.m("tip"), d.sk, 0.0008, -0.035, -0.024, {.r1 = 0.0042, .segs = 6});
      box(d.m("tip"), xf({0, 0.09, 0.0048}), {0.002, 0.034, 0.0016}, d.sk);
    },
  });

  reg({
    .id = "board",
    .label = "Clipboard",
    .about = "A clipboard, a pad or a slate lying on the open left hand: its back on the palm, its face to +Z and its top to +Y. `TakeNotes`.",
    .channels = {{"main", {.label = "Board", .color = "#7a5433", .kind = "plastic"}}, {"paper", {.label = "Paper", .color = "#ebe5d2"}}, {"clip", {.label = "Clip", .color = "#aeb6bd", .kind = "metal"}}, {"lines", {.label = "Writing", .color = "#3b3f4a", .kind = "felt"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      // its back on the palm, the hand under its left half
      const double z = -PALM * d.hand;
      box(d.m("main"), xf({0.05, 0.02, z + 0.003}), {0.22, 0.31, 0.006}, d.sk);
      box(d.m("paper"), xf({0.05, 0.008, z + 0.0072}), {0.19, 0.262, 0.0024}, d.sk);
      box(d.m("clip"), xf({0.05, 0.158, z + 0.0095}), {0.085, 0.024, 0.007}, d.sk);
      cyl(d.m("clip"), xf({0.05, 0.168, z + 0.0135}, {0, 0, 90 * DEG}), 0.0045, 0.0045, 0.06, d.sk, 6);
      written(d.m("lines"), d.sk, 0.045, 0.105, 0.15, 6, 0.036, z + 0.0086);
    },
  });

  reg({
    .id = "book",
    .label = "Book",
    .about = "A ledger or a logbook, open on the left hand: its spine on the palm, its pages to +Z and their tops to +Y. `Read`.",
    .channels = {{"main", {.label = "Cover", .color = "#6b2f2a", .kind = "leather"}}, {"paper", {.label = "Pages", .color = "#ebe5d2"}}, {"lines", {.label = "Writing", .color = "#3b3f4a", .kind = "felt"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      // open: two halves leaning up from the spine, a block of pages on each; the hand is under the spine, a little below its middle
      const double y = 0.03, z = -PALM * d.hand;
      for (int s : {-1, 1}) {
        const Mat4 half = xf({s * 0.002, y, z}, {0, s * -8 * DEG, 0});
        box(d.m("main"), half * xf({s * 0.071, 0, 0.0025}), {0.142, 0.212, 0.005}, d.sk);
        box(d.m("paper"), half * xf({s * 0.067, 0, 0.0105}), {0.132, 0.198, 0.011}, d.sk);
        const Mat4 page = half * xf({s * 0.067, 0.07, 0.0164});
        for (int i = 0; i < 6; i++) box(d.m("lines"), page * xf({i == 5 ? -0.012 : 0, i * -0.027, 0}), {i == 5 ? 0.08 : 0.104, 0.0035, 0.0006}, d.sk);
      }
      box(d.m("main"), xf({0, y, z + 0.003}), {0.012, 0.212, 0.006}, d.sk);
    },
  });

  reg({
    .id = "sheet",
    .label = "Sheet of paper",
    .about = "A loose sheet, a letter or a slip, lying along the fingers of the open hand with its writing away from the palm: handed over with `Give` and `Take`.",
    .channels = {{"paper", {.label = "Paper", .color = "#ebe5d2"}}, {"lines", {.label = "Writing", .color = "#3b3f4a", .kind = "felt"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      // (as a phone out of a pocket lies: flat to the palm, its length along the fingers, over the tips of fingers that are a little curled)
      const Mat4 lie = onPalm();
      box(d.m("paper"), lie, {0.15, 0.21, 0.0014}, d.sk);
      // (written through: whichever hand it is passed to, the side that shows has its lines)
      for (int i = 0; i < 6; i++) box(d.m("lines"), lie * xf({i == 5 ? -0.016 : 0, 0.075 - i * 0.028, 0}), {i == 5 ? 0.078 : 0.11, 0.0035, 0.002}, d.sk);
    },
  });

  reg({
    .id = "key",
    .label = "Key",
    .about = "One key, held by its bow between thumb and forefinger, the bit out past the thumb.",
    .channels = {{"main", {.label = "Metal", .color = "#b08d57", .kind = "metal"}}},
    .grip = "item",
    .pinch = true,
    .build = [](const PropDraw& d) { keyShape(d.m("main"), d.sk, 0.056); },
  });

  reg({
    .id = "keys",
    .label = "Ring of keys",
    .about = "A ring of keys held by the ring, the keys hanging from it.",
    .channels = {{"main", {.label = "Keys", .color = "#b08d57", .kind = "metal"}}, {"ring", {.label = "Ring", .color = "#8d949b", .kind = "metal"}}},
    .grip = "item",
    .pinch = true,
    .build = [](const PropDraw& d) {
      const double R = 0.017;
      List<Vec3> hoop;
      for (const Vec3& p : ring(0, R, 12)) hoop.emplace_back(p.x, p.z - R, 0);
      sweep(d.m("ring"), hoop, 0.0013, d.sk, {.closed = true, .cols = 5});
      // three keys of different lengths, fanned out under the ring (a ragged bunch has lost one)
      int i = 0;
      for (const auto& [a, len, z] : List<V3>{{-24, 0.05, -0.003}, {4, 0.058, 0}, {27, 0.046, 0.003}}) {
        if (d.worn >= 2 && i++ == 2) continue;
        const Mat4 at = Mat4().makeTranslation(0, -R, 0) * Mat4().makeRotationZ((180 + a) * DEG) * Mat4().makeTranslation(0, R + 0.008, 0);
        keyShape(d.m("main"), d.sk, len, at, z);
      }
    },
  });

  reg({
    .id = "wrench",
    .label = "Wrench",
    .about = "A spanner, open jaw up and a ring at the other end: `Repair`, and a blow with `Attack`.",
    .channels = {{"main", {.label = "Steel", .color = "#9aa3ad", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double w = 0.0105 * d.hand, cy = 0.17, r = 0.027, jaw = 0.0095, a = acos(jaw / r) / DEG;
      cut(d.m("main"), d.sk, {{-w, -0.062}, {w, -0.062}, {w * 0.9, cy - r * 0.8}, {-w * 0.9, cy - r * 0.8}}, 0.007);
      // the open jaw, set at a slant as a spanner's is
      const Mat4 head = Mat4().makeTranslation(0, cy, 0) * Mat4().makeRotationZ(-15 * DEG);
      cut(d.m("main"), d.sk, joined({arc(0, 0, r, 180 - a, 360 + a, 12), {{jaw, 0.004}, {-jaw, 0.004}}}), 0.0105, {.m = head});
      cut(d.m("main"), d.sk, circle(0, -0.078, 0.019, 12), 0.0105, {.holes = {circle(0, -0.078, 0.0095, 8)}});
    },
  });

  reg({
    .id = "cup",
    .label = "Cup",
    .about = "A tin cup or a mug without an ear, held round, its mouth up: `Drink`.",
    .channels = {{"main", {.label = "Cup", .color = "#d9d4c4", .kind = "metal"}}, {"rim", {.label = "Rim", .color = "#2f4a6b", .kind = "metal"}}, {"drink", {.label = "Drink", .color = "#6b4a2b", .kind = "plastic"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double k = clamp(d.hand, 0.88, 1.1);
      const Mat4 at = xf({0, 0, 0}, {0, 0, 0}, {k, 1, k});
      LatheOpts wall{.cols = 12};
      if (d.worn >= 3) wall.warp = [](Vec3& q, double a) { q.x *= 1 - 0.12 * max(0.0, cos(a - 1)) * (q.y > 0 ? 1 : 0.3); };
      lathe(d.m("main"), {{0, -0.045}, {0.029, -0.045}, {0.033, -0.038}, {0.0355, 0.056}, {0.033, 0.056}, {0.031, -0.034}, {0, -0.036}}, at, d.sk, wall);
      sweep(d.m("rim"), ring(0.057, 0.0345 * k, 12), 0.0026, d.sk, {.closed = true, .cols = 5});
      lathe(d.m("drink"), {{0.0318, 0.034}, {0, 0.034}}, at, d.sk, {.cols = 12});
    },
    // what it stands on, the way that is up, and the middle of its mouth: where it is filled (`PourOut`, `OfferCup`)
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, -0.045, 0}}, {"up", {0, 1, 0}}, {"mouth", {0, 0.057, 0}}}; },
  });

  reg({
    .id = "slate",
    .label = "Slate",
    .about = "A writing slate in a wooden frame, chalked with a tally: it lies on the open left hand as the clipboard does, for `TakeNotes` where there is no paper.",
    .channels = {{"main", {.label = "Frame", .color = "#8a6a45", .kind = "plastic"}}, {"face", {.label = "Slate", .color = "#3a4046", .kind = "plastic"}}, {"lines", {.label = "Chalk", .color = "#e6e2d4", .kind = "felt", .ink = false}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      // where the clipboard is, and its face as far under the grip point as the board's paper: the pen of `TakeNotes` writes on either
      const double z = -PALM * d.hand, f = z + 0.0084;
      box(d.m("face"), xf({0.05, 0.02, z + 0.0042}), {0.186, 0.256, 0.0084}, d.sk);
      for (int s : {-1, 1}) {
        box(d.m("main"), xf({0.05 + s * 0.093, 0.02, z + 0.006}), {0.026, 0.282, 0.012}, d.sk);
        box(d.m("main"), xf({0.05, 0.02 + s * 0.128, z + 0.006}), {0.16, 0.026, 0.012}, d.sk);
      }
      // a tally in fives, a stroke across each four, and a line of writing under it (a worn slate has been wiped over half of it)
      const auto stroke = [&](double x, double y, double len, double turn = 0) { box(d.m("lines"), xf({x, y, f + 0.0003}, {0, 0, turn}), {0.004, len, 0.0006}, d.sk); };
      for (int row = 0; row < 3; row++) {
        for (int g = 0; g < (row == 2 ? 1 : 2); g++) {
          if (d.worn >= 2 && row == 1 && g == 1) continue;
          const double x = -0.012 + g * 0.068, y = 0.092 - row * 0.05;
          for (int i = 0; i < 4; i++) stroke(x + i * 0.011, y, 0.03);
          stroke(x + 0.0165, y, 0.052, -58 * DEG);
        }
      }
      written(d.m("lines"), d.sk, 0.05, -0.062, 0.13, 2, 0.022, f + 0.0003);
    },
  });

  reg({
    .id = "hammer",
    .label = "Hammer",
    .about = "A hammer, its face to +Z and a wedge behind it: `Hammer`, and a blow with `Attack`.",
    .channels = {{"handle", {.label = "Handle", .color = "#a57a45", .kind = "plastic"}}, {"head", {.label = "Head", .color = "#6f767d", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      rod(d.m("handle"), d.sk, 0.0125 * d.hand, -0.085, 0.222, {.r1 = 0.0105, .flat = 1.3});
      const double y = 0.205;
      box(d.m("head"), xf({0, y, 0.004}), {0.032, 0.04, 0.05}, d.sk);
      cyl(d.m("head"), xf({0, y, 0.042}, {90 * DEG, 0, 0}), 0.0215, 0.019, 0.028, d.sk, 8);
      // the wedge of a cross peen, thinning to an edge that lies across the handle
      cut(d.m("head"), d.sk, {{-0.021, y - 0.02}, {-0.021, y + 0.02}, {-0.066, y + 0.006}, {-0.066, y - 0.006}}, 0.032, {.m = EDGE});
    },
  });

  reg({
    .id = "mallet",
    .label = "Mallet",
    .about = "A heavy hammer with a block of a head, banded at both ends, its faces to +Z and -Z: a smith's, a mason's, a cooper's. It reads at a distance where the small hammer does not. `Hammer` with `prefer`, and a blow with `Attack`.",
    .channels = {{"handle", {.label = "Handle", .color = "#a57a45", .kind = "plastic"}}, {"head", {.label = "Head", .color = "#5f666d", .kind = "metal"}}, {"trim", {.label = "Bands & wedge", .color = "#2e3136", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      rod(d.m("handle"), d.sk, 0.0135 * d.hand, -0.09, 0.27, {.r1 = 0.0125, .flat = 1.25});
      const double y = 0.262;
      // a block longer than it is thick, its two faces a little proud and chamfered, a band behind each
      box(d.m("head"), xf({0, y, 0}), {0.062, 0.068, 0.118}, d.sk);
      for (int s : {-1, 1}) {
        box(d.m("trim"), xf({0, y, s * 0.046}), {0.068, 0.074, 0.014}, d.sk);
        box(d.m("head"), xf({0, y, s * 0.066}), {0.052, 0.058, 0.016}, d.sk);
      }
      // the wedge that holds the head on, standing out of its top
      box(d.m("trim"), xf({0, y + 0.036, 0}), {0.012, 0.008, 0.03}, d.sk);
    },
  });

  reg({
    .id = "spade",
    .label = "Spade",
    .about = "A spade of a metre, held by the crossbar at its top: the bar lies in the fist (along Y), the shaft goes out along the knuckles (+Z) to the blade, whose face, the side the earth lies on, is to -X. `Dig`.",
    .channels = {{"handle", {.label = "Shaft", .color = "#a57a45", .kind = "plastic"}}, {"blade", {.label = "Blade", .color = "#7d858c", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0135 * d.hand;
      // standing on its point as it is drawn here: up the shaft is -Z, the blade's width along Y
      const Mat4 up = Mat4().makeBasis(Vec3(0, 1, 0), Vec3(0, 0, -1), Vec3(-1, 0, 0));
      rod(d.m("handle"), d.sk, r * 1.1, -0.07, 0.07);
      for (double y : {-0.07, 0.07}) ball(d.m("handle"), xf({0, y, 0}, {0, 0, 0}, {r * 1.25, r * 0.9, r * 1.25}), d.sk, {.rows = 4, .cols = 8});
      cyl(d.m("handle"), up * xf({0, -0.37, 0}), r * 1.15, r, 0.74, d.sk, 8);
      // the socket the shaft goes into, and a blade with a step at each shoulder for the foot
      cyl(d.m("blade"), up * xf({0, -0.745, 0}), r * 1.3, r * 1.6, 0.1, d.sk, 8);
      const Line chip = d.worn >= 2 ? Line{{0.03, -0.98}, {0.012, -0.966}} : Line{};
      cut(d.m("blade"), d.sk, joined({{{-0.095, -0.75}, {0.095, -0.75}, {0.1, -0.89}, {0.062, -0.972}}, chip, {{0, -1}, {-0.062, -0.972}, {-0.1, -0.89}}}), 0.006, {.z = 0.004, .m = up});
      box(d.m("blade"), up * xf({0, -0.85, 0.0085}), {0.016, 0.2, 0.005}, d.sk);
    },
  });

  reg({
    .id = "prybar",
    .label = "Pry bar",
    .about = "An iron bar with a hooked claw at its far end, 72 cm out past the thumb and turned to -X (the back of a right hand laid on the bar), and a chisel end by the fist: `Lever` sets the claw under a thing and bears down on the bar; a blow with `Attack`.",
    .channels = {{"main", {.label = "Iron", .color = "#4f565e", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0105 * d.hand;
      rod(d.m("main"), d.sk, r, -0.085, 0.62, {.segs = 6});
      // the gooseneck: round the bend it flattens and widens to a claw
      List<Vec3> neck;
      for (const auto& [y, x] : Line{{0.62, 0}, {0.655, 0.004}, {0.688, 0.018}, {0.712, 0.042}, {0.722, 0.07}, {0.724, 0.098}}) neck.emplace_back(-x, y, 0);
      sweep(d.m("main"), neck, [&](double f) { return Girth(r * (1 + 0.9 * f), r * (1 - 0.72 * f)); }, d.sk, {.cols = 6, .caps = true, .up = Vec3(0, 0, 1)});
      box(d.m("main"), xf({0.007, -0.118, 0}, {0, 0, -12 * DEG}), {0.0075, 0.075, 0.027}, d.sk);
    },
  });

  reg({
    .id = "kettle",
    .label = "Kettle",
    .about = "A kettle hung from the fist by the handle over its top: it hangs to +Z (down the forearm of an arm that hangs), its spout to +Y, the tip of the spout 16.5 cm ahead of the fist and 11 cm under it. `Pour`.",
    .channels = {{"main", {.label = "Kettle", .color = "#3f464d", .kind = "metal"}}, {"handle", {.label = "Handle & knob", .color = "#7a4a2a", .kind = "plastic"}}, {"trim", {.label = "Rim & spout tip", .color = "#b9863f", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double DROP = 0.235;
      const Mat4 at = hung(DROP);
      LatheOpts belly{.cols = 14};
      if (d.worn >= 3) belly.warp = [](Vec3& q, double a) { q.x *= 1 - 0.14 * max(0.0, cos(a - 2.2)) * (q.y < 0.09 ? 1 : 0); };
      lathe(d.m("main"), {{0, 0}, {0.068, 0}, {0.088, 0.012}, {0.095, 0.046}, {0.087, 0.086}, {0.062, 0.112}, {0.045, 0.118}}, at, d.sk, belly);
      lathe(d.m("main"), {{0.047, 0.118}, {0.044, 0.127}, {0.014, 0.138}, {0, 0.138}}, at, d.sk, {.cols = 14});
      lathe(d.m("trim"), {{0.044, 0.116}, {0.049, 0.116}, {0.049, 0.122}, {0.044, 0.122}}, at, d.sk, {.cols = 14});
      ball(d.m("handle"), xf({0, 0, DROP - 0.148}, {0, 0, 0}, {0.013, 0.013, 0.012}), d.sk, {.rows = 5, .cols = 8});
      // the handle: up from a lug at the front and one at the back, flat along the top where the fist has it
      List<Vec3> over;
      for (int i = 0; i < 13; i++) {
        const double a = (i / 12.0) * PI, c = cos(a), s = sin(a);
        over.emplace_back(0, 0.076 * sign(c) * pow(abs(c), 0.7), DROP - 0.1 - 0.135 * pow(s, 0.55));
      }
      sweep(d.m("handle"), over, [](double f) { return 0.0062 + 0.003 * pow(sin(f * PI), 4); }, d.sk, {.cols = 6});
      for (int s : {-1, 1}) box(d.m("main"), xf({0, s * 0.074, DROP - 0.1}), {0.016, 0.012, 0.022}, d.sk);
      // the spout, out of the body's front and up to the height of the lid
      List<Vec3> spout;
      for (const auto& [y, h] : Line{{0.082, 0.04}, {0.112, 0.056}, {0.136, 0.084}, {0.153, 0.11}, {0.165, 0.125}}) spout.emplace_back(0, y, DROP - h);
      sweep(d.m("main"), {spout.begin(), spout.begin() + 4}, [](double f) { return 0.02 - 0.009 * f; }, d.sk, {.cols = 8});
      sweep(d.m("trim"), {spout.begin() + 3, spout.end()}, 0.0105, d.sk, {.cols = 8});
    },
    // what it stands on, the way that is up, and the tip of its spout: where the water leaves it
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, 0.235}}, {"up", {0, 0, -1}}, {"spout", {0, 0.165, 0.11}}}; },
  });

  reg({
    .id = "shears",
    .label = "Pruning shears",
    .about = "One-hand pruning shears, both handles in the fist and the blades out past the thumb, a little open: what is cut goes between them 8 cm from the fist, across the plane they lie in (the grip's Z). `Prune`.",
    .channels = {{"blade", {.label = "Blades", .color = "#aab2b8", .kind = "metal"}}, {"handle", {.label = "Handles", .color = "#a83a2c", .kind = "plastic"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0062 * d.hand;
      // one handle against the palm (-X), the other under the fingers, bowed; each goes on past the bolt as the blade of the other side
      const auto haft = [&](const Line& pts) {
        List<Vec3> line;
        for (const auto& [x, y] : pts) line.emplace_back(x, y, 0);
        sweep(d.m("handle"), line, [&](double f) { return r * (0.8 + 0.3 * sin(f * PI)); }, d.sk, {.cols = 6, .caps = true, .up = Vec3(0, 0, 1)});
      };
      haft({{-0.005, 0.038}, {-0.011, 0.015}, {-0.0125, -0.03}, {-0.012, -0.075}});
      haft({{0.005, 0.038}, {0.013, 0.012}, {0.0155, -0.03}, {0.012, -0.075}});
      cyl(d.m("blade"), xf({0, 0.045, 0}, {90 * DEG, 0, 0}), 0.0058, 0.0058, 0.011, d.sk, 8);
      cyl(d.m("blade"), xf({0.0005, 0.022, 0}, {0, 0, 90 * DEG}), 0.0024, 0.0024, 0.018, d.sk, 6);
      // the cutting blade, broad with a curved back, and the hook it closes past
      cut(d.m("blade"), d.sk, {{-0.007, 0.038}, {0.009, 0.04}, {0.017, 0.058}, {0.0175, 0.08}, {0.011, 0.104}, {0.006, 0.106}, {0.006, 0.085}, {0.003, 0.062}, {-0.003, 0.052}}, 0.0028, {.z = 0.0015});
      cut(d.m("blade"), d.sk, {{0.007, 0.038}, {-0.009, 0.041}, {-0.016, 0.058}, {-0.017, 0.08}, {-0.012, 0.1}, {-0.007, 0.101}, {-0.009, 0.082}, {-0.006, 0.064}, {0.002, 0.052}}, 0.0028, {.z = -0.0015});
    },
  });

  reg({
    .id = "bucket",
    .label = "Bucket",
    .about = "A wooden pail with two iron hoops, hung from the fist by its bail: it hangs to +Z, 41 cm from the fist to its foot, 27 cm across at the rim. The water in it is a mesh of its own (`bucket_water`): hide it for an empty pail. `CarryHung`.",
    .channels = {{"main", {.label = "Staves", .color = "#9a6f3f", .kind = "plastic"}}, {"trim", {.label = "Hoops & bail", .color = "#4a4f55", .kind = "metal"}}, {"handle", {.label = "Grip", .color = "#6e4a2a", .kind = "plastic"}}, {"water", {.label = "Water", .color = "#6f9fb8", .kind = "glass", .opacity = 0.75}}},
    .grip = "handle",
    .hangs = true,
    .build = [](const PropDraw& d) {
      const double H = PAIL.h, R1 = PAIL.r1, RISE = 0.15, DROP = H + RISE;
      pail(d.m, d.sk, hung(DROP), d.worn);
      // the bail, from an ear at the front to one at the back, and the wooden grip the fist has at its top
      sweep(d.m("trim"), bail(R1 + 0.004, RISE), 0.0035, d.sk, {.cols = 5});
      for (int s : {-1, 1}) box(d.m("trim"), xf({0, s * (R1 + 0.003), RISE + 0.012}), {0.02, 0.008, 0.036}, d.sk);
      cyl(d.m("handle"), xf(), 0.0125 * d.hand, 0.0125 * d.hand, 0.095, d.sk, 8);
    },
    // what it stands on and the way that is up
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, 0.41}}, {"up", {0, 0, -1}}}; },
  });

  reg({
    .id = "basket",
    .label = "Basket",
    .about = "A round wicker basket with a hoop handle over its top, hung from the fist: it hangs to +Z, 36 cm from the fist to its foot, 33 cm across. What is in it is a mesh of its own (`basket_fruit`): hide it for an empty basket. `CarryHung` (preferred) has it in the fist; `CarryCrook` has the hoop over the forearm, in the crook of the elbow.",
    .channels = {{"main", {.label = "Wicker", .color = "#b8904f", .kind = "straw"}}, {"trim", {.label = "Rim & handle", .color = "#8a6234", .kind = "straw"}}, {"fruit", {.label = "Fruit", .color = "#b8402e", .kind = "plastic"}}},
    .grip = "handle",
    .hangs = true,
    .build = [](const PropDraw& d) {
      const double H = 0.17, R0 = 0.115, R1 = 0.165, RISE = 0.19, DROP = H + RISE;
      const Mat4 at = hung(DROP);
      // woven: a rib every two centimetres up the side, and the stakes it is woven round showing as facets
      Line side = {{0, 0}, {R0, 0}};
      for (int i = 0; i <= 8; i++) {
        const double y = 0.008 + (i / 8.0) * (H - 0.016);
        side.push_back({R0 + ((R1 - R0) * y) / H + (i % 2 ? 0.006 : 0), y});
      }
      side = joined({side, {{R1 - 0.012, H - 0.004}, {R0 - 0.006, 0.014}, {0, 0.014}}});
      LatheOpts wall{.cols = 16};
      if (d.worn >= 2) wall.warp = [&](Vec3& q, double a) { if (q.y > H - 0.03 && cos(a - 1.1) > 0.9) q.y -= d.worn >= 3 ? 0.03 : 0.014; };
      lathe(d.m("main"), side, at, d.sk, wall);
      List<Vec3> rim = ring(H, R1 - 0.002, 16);
      for (Vec3& q : rim) q.applyMatrix4(at);
      sweep(d.m("trim"), rim, 0.0085, d.sk, {.closed = true, .cols = 6});
      // the hoop: two rods side by side, bound where the fist has them
      for (double x : {-0.006, 0.006}) {
        List<Vec3> hoop = bail(R1 - 0.004, RISE);
        for (Vec3& q : hoop) q.setX(x * (1 - 0.5 * exp(-q.z * 30)));
        sweep(d.m("trim"), hoop, 0.0055, d.sk, {.cols = 5});
      }
      cyl(d.m("trim"), xf(), 0.0118 * d.hand, 0.0118 * d.hand, 0.085, d.sk, 8);
      // a heap of apples, the top ones over the rim
      for (const auto& [x, y, z, rr] : List<V4>{{0, 0.095, 0, 0.05}, {0.085, 0.1, 0.02, 0.046}, {-0.07, 0.1, 0.055, 0.047}, {-0.06, 0.098, -0.07, 0.048}, {0.05, 0.1, -0.08, 0.045}, {0.04, 0.102, 0.09, 0.044}, {0.01, 0.15, 0.03, 0.045}, {-0.02, 0.148, -0.045, 0.043}})
        ball(d.m("fruit"), at * xf({x, y, z}, {0, 0, 0}, {rr, rr * 0.92, rr}), d.sk, {.rows = 5, .cols = 8});
    },
    // (`crook`: where a forearm lies that has the hoop over it, under the hoop's top by the arm's own thickness)
    .spots = [](const SpotsFor& o) -> Spots { return {{"foot", {0, 0, 0.36}}, {"up", {0, 0, -1}}, {"crook", {0, 0, 0.012 + 0.036 * o.body}}}; },
  });

  reg({
    .id = "lantern",
    .label = "Lantern",
    .about = "A square lantern, a candle behind four panes under a peaked roof, hung from the fist by a wire bail: it hangs to +Z, 37 cm from the fist to its foot. The flame is a mesh of its own (`lantern_glow`): hide it for a lantern that is out. `CarryHung` (preferred).",
    .channels = {{"main", {.label = "Frame", .color = "#4f4a42", .kind = "metal"}}, {"glass", {.label = "Panes", .color = "#f0dea0", .kind = "glass", .opacity = 0.4}}, {"glow", {.label = "Flame", .color = "#ffc24a", .kind = "glow"}}, {"handle", {.label = "Grip", .color = "#6e4a2a", .kind = "plastic"}}},
    .grip = "handle",
    .hangs = true,
    .build = [](const PropDraw& d) {
      const double R = 0.062, H = 0.17, TOP = H + 0.062, RISE = 0.135, DROP = TOP + RISE;
      // square to the hand: a pane to the front, one to each side
      const Mat4 at = hung(DROP) * xf({0, 0, 0}, {0, 45 * DEG, 0});
      lathe(d.m("main"), {{0, 0}, {R * 1.14, 0}, {R * 1.14, 0.012}, {R * 0.92, 0.018}, {0, 0.018}}, at, d.sk, {.cols = 4});
      LatheOpts roof{.cols = 4};
      if (d.worn >= 2) roof.warp = [](Vec3& q) { q.y += 0.2 * q.x; };
      lathe(d.m("main"), {{R * 0.92, H - 0.006}, {R * 1.18, H - 0.004}, {R * 1.14, H + 0.006}, {R * 0.44, H + 0.04}, {R * 0.44, H + 0.052}, {R * 0.58, H + 0.055}, {0, TOP}}, at, d.sk, roof);
      for (int i = 0; i < 4; i++) {
        const double a = (i / 4.0) * TAU, x = cos(a) * R, z = sin(a) * R;
        sweep(d.m("main"), {Vec3(x, 0.012, z).applyMatrix4(at), Vec3(x, H - 0.003, z).applyMatrix4(at)}, 0.0048, d.sk, {.cols = 4});
      }
      // three panes left when it is torn: the one to the front is out
      LatheOpts panes{.cols = 4};
      if (d.worn >= 3) panes.arc = V2{TAU / 4, TAU};
      lathe(d.m("glass"), {{R * 0.92, 0.016}, {R * 0.92, H - 0.005}}, at, d.sk, panes);
      lathe(d.m("main"), {{0.012, 0.018}, {0.012, 0.05}, {0, 0.05}}, at, d.sk, {.cols = 6});
      ball(d.m("glow"), at * xf({0, 0.082, 0}, {0, 0, 0}, {0.016, 0.032, 0.016}), d.sk, {.rows = 6, .cols = 8, .warp = flame});
      // the bail, from a lug at each side of the roof up to a wooden grip
      sweep(d.m("main"), bail(R * 1.05, RISE + 0.05), 0.003, d.sk, {.cols = 5});
      for (int s : {-1, 1}) box(d.m("main"), xf({0, s * R * 1.05, RISE + 0.052}), {0.012, 0.006, 0.02}, d.sk);
      cyl(d.m("handle"), xf(), 0.011 * d.hand, 0.011 * d.hand, 0.08, d.sk, 8);
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, 0.367}}, {"up", {0, 0, -1}}}; },
  });

  reg({
    .id = "sack",
    .label = "Sack",
    .about = "A filled sack of grain slung over a shoulder, the fist on its gathered neck in front of the collarbone: the neck goes back over the shoulder along +Y and the sack hangs down the back, 36 cm wide and half a metre long. How far its neck reaches over the shoulder goes with the size of the body it is made for (`body`). `CarryShoulder`.",
    .channels = {{"main", {.label = "Sackcloth", .color = "#b59a6a", .kind = "felt"}}, {"stripe", {.label = "Stripes", .color = "#4f5f7c", .kind = "felt"}}, {"trim", {.label = "Cord & seams", .color = "#6e5a3c", .kind = "straw"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      // drawn as it lies on the one who carries it (x to the left, y up, z ahead, from the fist), then turned into the grip
      const double k = d.body;
      const SackLines lines = sackLines(k);
      const V3& J = lines.J;
      const V3& crest = lines.crest;
      const double back = lines.back, LONG = lines.LONG;
      const auto D = [&](double x, double y, double z) { return lines.D(x, y, z); };
      (void)J;
      // the sack from its bottom up: how far under the top of the shoulder, half its width, half its thickness
      const List<V3> rows = {{LONG, 0.125, 0.06}, {LONG - 0.035, 0.165, 0.095}, {LONG - 0.1, 0.178, 0.11}, {LONG - 0.18, 0.172, 0.108}, {LONG - 0.27, 0.155, 0.094}, {LONG - 0.35, 0.125, 0.074}, {LONG - 0.42, 0.09, 0.05}, {LONG - 0.48, 0.06, 0.034}};
      // (it hangs from where the neck crosses the shoulder, its bottom swung in toward the spine)
      const auto mid = [&](double low) { return crest[0] + 0.075 * (low / LONG); };
      const auto lie = [&](double rv) { return back - rv; };
      List<Vec3> path;
      Line radii;
      for (const auto& [low, ru, rv] : rows) path.push_back(D(mid(low), crest[1] - low, lie(rv))), radii.push_back({ru, rv});
      // the neck: up behind the shoulder, over its top, down the front of the collarbone into the fist, and the mouth out of the fist's other side
      struct Neck { double x, y, z, ru, rv; };
      const List<Neck> neck = {
        {crest[0] - 0.012 * k, crest[1] - 0.002, crest[2] - 0.075 * k, 0.05, 0.03},
        {crest[0] - 0.006 * k, crest[1] + 0.019, crest[2] - 0.046 * k, 0.047, 0.028},
        {crest[0], crest[1] + 0.027, crest[2] - 0.012 * k, 0.044, 0.027},
        {-0.03 * k, 0.03 * k + 0.022, -0.13 * k, 0.036, 0.024},
        {-0.006, 0.021, -0.058, 0.02, 0.019},
        {0, 0, 0, 0.0155 * d.hand, 0.0155 * d.hand},
        {0.002, -0.012, 0.038, 0.027, 0.021},
        {0.004, -0.028 - (d.worn >= 3 ? 0.012 : 0), 0.08, 0.046, 0.024},
      };
      for (const auto& [x, y, z, ru, rv] : neck) path.push_back(D(x, y, z)), radii.push_back({ru, rv});
      const int n = int(path.size()) - 1;
      sweep(d.m("main"), path, [&](double f) { return Girth(radii[int(round(f * n))]); }, d.sk, {.cols = 12, .caps = true, .up = Vec3(1, 0, 0)});
      // the two corners of the bottom seam, pulled out into ears
      const auto [d0, w0, t0] = rows[0];
      for (int s : d.worn >= 3 ? List<int>{1} : List<int>{-1, 1})
        sweep(d.m("main"), {D(mid(d0) + s * (w0 - 0.01), crest[1] - d0 + 0.03, lie(t0)), D(mid(d0) + s * (w0 + 0.03), crest[1] - d0 - 0.012, lie(t0) - 0.006)}, [](double f) { return 0.026 - 0.016 * f; }, d.sk, {.cols = 6, .caps = true});
      // a point of its cloth, as `sweep` lays it: `x` to the side of the row's middle, on the side that shows
      const auto skin = [&](int i, double x, double off = 0.002) {
        const Vec3 tan = path[i + 1].clone().sub(path[max(i - 1, 0)]).normalize(), bin = tan.clone().cross(Vec3(1, 0, 0)).normalize(), nrm = bin.clone().cross(tan);
        const auto [ru, rv] = radii[i];
        const double c = clamp(x / ru, -1, 1);
        return path[i].clone().addScaledVector(nrm, c * (ru + off)).addScaledVector(bin, sqrt(1 - c * c) * (rv + off));
      };
      // three stripes down the side that shows, the seam round its edge, and a patch sewn on when it is worn
      for (double x : {-0.05, 0.0, 0.05}) {
        List<Vec3> line;
        for (int i = 1; i <= 6; i++) line.push_back(skin(i, x * min(1.0, radii[i][0] / 0.14)));
        sweep(d.m("stripe"), line, Girth(x != 0 ? 0.006 : 0.011, 0.0025), d.sk, {.cols = 6, .up = Vec3(1, 0, 0)});
      }
      for (int s : {-1, 1}) {
        List<Vec3> seam;
        for (int i = 0; i <= 7; i++) seam.push_back(skin(i, s * 9, 0.001));
        sweep(d.m("trim"), seam, 0.004, d.sk, {.cols = 5, .caps = true});
      }
      struct Patch { int i; double x, w; };
      List<Patch> patches;
      if (d.worn >= 2) patches.push_back({3, 0.105, 0.075});
      if (d.worn >= 3) patches.push_back({2, -0.1, 0.055});
      for (const auto& [i, x, w] : patches) {
        const Vec3 c = skin(i, x), nrm = skin(i, x + 0.01).sub(skin(i, x - 0.01)).cross(skin(i + 1, x).sub(skin(i - 1, x))).normalize();
        box(d.m("trim"), Mat4().compose(c, Quat().setFromUnitVectors(Vec3(0, 0, 1), nrm).multiply(Quat().setFromAxisAngle(Vec3(0, 0, 1), 0.3)), Vec3(1, 1, 1)), {w, w * 0.85, 0.006}, d.sk);
      }
      // the cord that ties the neck, behind the fist, and its two ends
      const Vec3 tie = D(neck[3].x, neck[3].y, neck[3].z), way = D(neck[2].x, neck[2].y, neck[2].z).sub(tie).normalize(), side(1, 0, 0), over = way.clone().cross(side).normalize();
      List<Vec3> cord;
      for (int i = 0; i < 10; i++) cord.push_back(tie.clone().addScaledVector(side, cos((i / 10.0) * TAU) * 0.023).addScaledVector(over, sin((i / 10.0) * TAU) * 0.022));
      sweep(d.m("trim"), cord, 0.0045, d.sk, {.closed = true, .cols = 5});
      for (int s : {-1, 1}) sweep(d.m("trim"), {tie.clone().addScaledVector(side, 0.02 * s), tie.clone().addScaledVector(side, 0.03 * s).add(D(0, -0.03, 0.012)), tie.clone().addScaledVector(side, 0.034 * s).add(D(0, -0.07, 0.016))}, 0.0035, d.sk, {.cols = 5, .caps = true});
    },
    .spots = [](const SpotsFor& o) -> Spots {
      const double k = o.body;
      const SackLines lines = sackLines(k);
      const V3& crest = lines.crest;
      const auto mid = [&](double low) { return crest[0] + 0.075 * (low / lines.LONG); };
      return {
        // what it stands on, the way that is up then, the top of the bend of its neck and the middle of its bulk
        {"foot", lines.D(mid(lines.LONG), crest[1] - lines.LONG, lines.back - 0.06).toArray()},
        {"up", Vec3(0, 1, 0).transformDirection(lines.G).toArray()},
        {"crest", lines.D(crest[0] - 0.003 * k, crest[1] + 0.024, crest[2] - 0.03 * k).toArray()},
        {"middle", lines.D(mid(0.27), crest[1] - 0.27, lines.back - 0.094).toArray()},
      };
    },
  });

  reg({
    .id = "grainsack",
    .label = "Tied sack",
    .about = "A full sack of grain tied shut, as it stands: 37 cm wide and 61 cm to the tuft over its cord, the cloth, stripes and cord of the slung `sack`. Its grip point is the cord round its neck, the sack below it along -Y: it hangs from a fist by the neck, stands on its foot 54 cm under that, and is carried in both arms against the belly, borne on the chest (`CarryArms`).",
    .channels = {{"main", {.label = "Sackcloth", .color = "#b59a6a", .kind = "felt"}}, {"stripe", {.label = "Stripes", .color = "#4f5f7c", .kind = "felt"}}, {"trim", {.label = "Cord & seams", .color = "#6e5a3c", .kind = "straw"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      // (a worn one has slumped a little to one side, and its tuft hangs over)
      const double slump = d.worn >= 2 ? 0.02 : 0.008;
      List<Vec3> path;
      for (int i = 0; i < int(std::size(TIED)); i++) path.emplace_back(slump * sin((TIED[i][0] / 0.6) * 2.6), TIED[i][0] - TIE, i > 8 && d.worn >= 2 ? 0.012 * (i - 8) : 0);
      const int n = int(path.size()) - 1;
      sweep(d.m("main"), path, [&](double f) { const V3& at = TIED[int(round(f * n))]; return Girth(at[1], at[2]); }, d.sk, {.cols = 12, .caps = true, .up = Vec3(1, 0, 0)});
      // the two corners of the bottom seam, pulled out into ears (down to the floor it stands on and no further)
      for (int s : d.worn >= 3 ? List<int>{1} : List<int>{-1, 1}) sweep(d.m("main"), {Vec3(s * 0.118, 0.034 - TIE, 0), Vec3(s * 0.162, 0.012 - TIE, 0.004)}, [](double f) { return 0.027 - 0.016 * f; }, d.sk, {.cols = 6, .caps = true});
      // a point of its cloth: `x` to the side of the row's middle, on its face (`face` 1: the one turned away from whoever carries it) or its back
      const auto skin = [&](int i, double x, int face, double off = 0.002) {
        const auto& [y, ru, rv] = TIED[i];
        const double c = clamp(x / ru, -1, 1);
        return path[i].clone().add(Vec3(c * (ru + off), 0, face * sqrt(1 - c * c) * (rv + off)));
      };
      // three stripes down each face, the seam up each edge, and a patch sewn on when it is worn
      for (int face : {-1, 1})
        for (double x : {-0.052, 0.0, 0.052}) {
          List<Vec3> line;
          for (int i = 1; i <= 6; i++) line.push_back(skin(i, x * min(1.0, TIED[i][1] / 0.15), face));
          sweep(d.m("stripe"), line, Girth(x != 0 ? 0.006 : 0.011, 0.0025), d.sk, {.cols = 6, .up = Vec3(1, 0, 0)});
        }
      for (int s : {-1, 1}) {
        List<Vec3> seam;
        for (int i = 0; i <= 7; i++) seam.push_back(skin(i, s * 9, 1, 0.001));
        sweep(d.m("trim"), seam, 0.004, d.sk, {.cols = 5, .caps = true});
      }
      struct Patch { int i; double x, w; };
      List<Patch> patches;
      if (d.worn >= 2) patches.push_back({3, 0.1, 0.075});
      if (d.worn >= 3) patches.push_back({2, -0.1, 0.055});
      for (const auto& [i, x, w] : patches) box(d.m("trim"), Mat4().compose(skin(i, x, 1), Quat().setFromAxisAngle(Vec3(0, 1, 0), x * 4).multiply(Quat().setFromAxisAngle(Vec3(0, 0, 1), 0.3)), Vec3(1, 1, 1)), {w, w * 0.85, 0.006}, d.sk);
      // the cord round its neck, and its two ends hanging down the face
      List<Vec3> cord;
      for (int i = 0; i < 10; i++) cord.push_back(Vec3(cos((i / 10.0) * TAU) * 0.031, 0, sin((i / 10.0) * TAU) * 0.028).add(path[8]));
      sweep(d.m("trim"), cord, 0.0048, d.sk, {.closed = true, .cols = 5});
      for (int s : {-1, 1}) sweep(d.m("trim"), {Vec3(0.012 * s, 0, 0.028).add(path[8]), Vec3(0.03 * s, -0.035, 0.05).add(path[8]), Vec3(0.036 * s, -0.08, 0.072).add(path[8])}, 0.0036, d.sk, {.cols = 5, .caps = true});
    },
    .spots = [](const SpotsFor&) -> Spots {
      // what it stands on and the way that is up, its neck above the cord, the two ears of its foot, the middle of its
      // bulk, and its two shoulders under the neck: a fistful of cloth each for two who have a hand on it
      const V2& at = GRAINSACK.shoulder;
      return {{"foot", {0, -TIE, 0}}, {"up", {0, 1, 0}}, {"crest", {0, 0.04, 0}}, {"earL", {0.152, 0.016 - TIE, 0}}, {"earR", {-0.152, 0.016 - TIE, 0}}, {"middle", {0, 0.22 - TIE, 0}}, {"shoulderL", {at[0], at[1], 0}}, {"shoulderR", {-at[0], at[1], 0}}};
    },
  });

  reg({
    .id = "datapad",
    .label = "Datapad",
    .about = "A hand slate with a lit screen in rubber bumpers, 10 by 14 cm: it lies on the open left hand as the clipboard does, its back on the palm, its screen to +Z and its top to +Y, the fingers under it and the thumb at its left edge. `TakeNotes` writes on it; `SlateTake` takes the one in the hip `datapad` sleeve. The screen is a mesh of its own (`datapad_glow`): hide it for one that is off.",
    .channels = {{"main", {.label = "Case", .color = "#17181b", .kind = "plastic"}}, {"trim", {.label = "Bumpers", .color = "#5c626b", .kind = "plastic"}}, {"glow", {.label = "Screen", .color = "#45d6ff", .kind = "glow"}}, {"lines", {.label = "Readout", .color = "#0d3444", .kind = "felt"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      // its screen as far under the grip point as the clipboard's paper, so the pen of `TakeNotes` writes on it
      const double W = DATAPAD.w, H = DATAPAD.h, T = DATAPAD.deep, cx = DATAPAD.at[0], cy = DATAPAD.at[1], z = -PALM * d.hand, f = z + T;
      box(d.m("main"), xf({cx, cy, z + T / 2}), {W, H, T}, d.sk);
      // a bumper round each corner, and a ribbed rail down the edge the thumb lies on (a torn one has lost a corner)
      for (int sx : {-1, 1})
        for (int sy : {-1, 1}) {
          if (d.worn >= 3 && sx > 0 && sy > 0) continue;
          box(d.m("trim"), xf({cx + sx * (W / 2 - 0.003), cy + sy * (H / 2 - 0.008), z + T / 2 + 0.001}), {0.012, 0.022, T + 0.003}, d.sk);
          box(d.m("trim"), xf({cx + sx * (W / 2 - 0.01), cy + sy * (H / 2 - 0.002), z + T / 2 + 0.001}), {0.026, 0.01, T + 0.003}, d.sk);
        }
      for (int i = 0; i < 5; i++) box(d.m("trim"), xf({cx - W / 2 + 0.0035, cy + (i - 2) * 0.014, z + T / 2 + 0.0008}), {0.009, 0.008, T + 0.0022}, d.sk);
      // the screen, lit, with what is on it: a title bar, lines of readout, a small bar chart
      box(d.m("glow"), xf({cx + 0.004, cy + 0.003, f + 0.0003}), {W - 0.016, H - 0.026, 0.0006}, d.sk);
      const auto on = [&](double x, double y, double w, double h) { box(d.m("lines"), xf({x + w / 2, y, f + 0.0008}), {w, h, 0.0005}, d.sk); };
      on(0.016, cy + 0.056, 0.05, 0.007);
      on(0.076, cy + 0.056, 0.016, 0.007);
      int row = 0, bar = 0;
      for (double len : {0.07, 0.052, 0.064, 0.034}) on(0.016, cy + 0.04 - row++ * 0.011, len, 0.0035);
      for (double up : {0.012, 0.022, 0.016, 0.028, 0.019}) on(0.02 + bar++ * 0.015, cy - 0.046 + up / 2, 0.009, up);
      on(0.016, cy - 0.021, 0.078, 0.0016);
      if (d.worn >= 2) {
        // a cracked screen: a star from where it was dropped on a corner
        const V2 o{cx + 0.026, cy + 0.03};
        Line star = {{20, 0.05}, {75, 0.034}, {140, 0.07}, {200, 0.09}, {255, 0.06}, {310, 0.03}};
        star.resize(d.worn >= 3 ? 6 : 4);
        for (const auto& [turn, len] : star) {
          const double a = turn * DEG, l = min(len, 0.5 * (len + 0.02));
          box(d.m("main"), xf({o[0] - (sin(a) * l) / 2, o[1] + (cos(a) * l) / 2, f + 0.0011}, {0, 0, a}), {0.0011, l, 0.0004}, d.sk);
        }
      }
    },
  });

  reg({
    .id = "pot",
    .label = "Cooking pot",
    .about = "A deep iron pot, 26 cm across and 15 cm high, with something in it: held level by the stub handle at its rim in the left hand, palm down, while the other stirs (`Stir`). The middle of its rim is 18 cm along +Y and its floor stands 15.5 cm under the fist (-X). It stands on a stove: put it in the scene before the hand takes it and it stays there when the hand lets go.",
    .channels = {{"main", {.label = "Pot", .color = "#34383d", .kind = "metal"}}, {"handle", {.label = "Handle", .color = "#6e4526", .kind = "leather"}}, {"trim", {.label = "Rim & rivets", .color = "#8d8f8a", .kind = "metal"}}, {"fill", {.label = "What is in it", .color = "#b5702c", .kind = "plastic"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const Mat4 M = potAt();
      const double R = POT.rim, H = POT.deep;
      LatheOpts wall{.cols = 14};
      if (d.worn >= 3) wall.warp = [](Vec3& q, double a) { q.x *= 1 - 0.1 * max(0.0, cos(a - 3.9)) * (q.y < -0.03 ? 1 : 0); };
      // the wall from the middle of the floor up, over the rolled rim and down the inside
      lathe(d.m("main"), {{0, -H}, {0.104, -H}, {0.123, -H + 0.014}, {0.135, -0.095}, {0.135, -0.03}, {R + 0.002, -0.004}, {R - 0.002, 0.003}, {R - 0.008, -0.002}, {R - 0.008, -0.09}, {0.112, -H + 0.02}, {0, -H + 0.012}}, M, d.sk, wall);
      // a hoop round the belly and one under the rim, as it was forged; three rivets where the handle's plate is on
      lathe(d.m("main"), {{0.1345, -0.101}, {0.138, -0.094}, {0.1345, -0.087}}, M, d.sk, wall);
      lathe(d.m("trim"), {{R + 0.003, -0.022}, {R + 0.0075, -0.02}, {R + 0.0075, -0.008}, {R + 0.003, -0.006}}, M, d.sk, {.cols = 14});
      box(d.m("main"), M * xf({0.139, -0.02, 0}), {0.012, 0.04, 0.062}, d.sk);
      for (const auto& [y, z] : Line{{-0.008, -0.02}, {-0.008, 0.02}, {-0.032, 0}}) ball(d.m("trim"), M * xf({0.146, y, z}, {0, 0, 0}, {0.004, 0.0055, 0.0055}), d.sk, {.rows = 3, .cols = 5});
      // the handle: an iron tang out of the plate, a turned wooden grip on it where the fist is, a knob at its end
      cyl(d.m("main"), M * xf({0.19, -0.005, 0}, {0, 0, 90 * DEG}), 0.0062, 0.0062, 0.1, d.sk, 6);
      if (d.worn < 3) cyl(d.m("handle"), M * xf({POT.handle + 0.004, -0.005, 0}, {0, 0, 90 * DEG}, {1.18, 1, 1}), 0.0118 * d.hand, 0.0128 * d.hand, 0.088, d.sk, 10);
      cyl(d.m("trim"), M * xf({0.148, -0.005, 0}, {0, 0, 90 * DEG}), 0.0105, 0.0105, 0.01, d.sk, 8);
      ball(d.m("trim"), M * xf({0.238, -0.005, 0}, {0, 0, 0}, {0.012, 0.0135, 0.0135}), d.sk, {.rows = 4, .cols = 6});
      // an ear on the far side to lift it by, gone from one that has seen too much
      if (d.worn < 3) {
        List<Vec3> ear = {{-0.132, -0.03, -0.034}, {-0.158, -0.016, -0.033}, {-0.168, -0.012, 0}, {-0.158, -0.016, 0.033}, {-0.132, -0.03, 0.034}};
        for (Vec3& p : ear) p.applyMatrix4(M);
        sweep(d.m("main"), ear, 0.0068, d.sk, {.cols = 6});
      }
      // what is in it, to four fifths, with three lumps showing
      lathe(d.m("fill"), {{R - 0.0085, -0.034}, {0.07, -0.031}, {0, -0.033}}, M, d.sk, {.cols = 14});
      for (const auto& [x, z, r] : List<V3>{{0.05, 0.062, 0.017}, {-0.068, 0.018, 0.021}, {0.012, -0.076, 0.015}}) ball(d.m("fill"), M * xf({x, -0.034, z}, {0, 0, 0}, {r, r * 0.55, r}), d.sk, {.rows = 3, .cols = 6});
    },
  });

  reg({
    .id = "telescope",
    .label = "Hand telescope",
    .about = "A stout brass spyglass of two draws, 30 cm drawn out, held round its leather-bound barrel: the eyepiece ends 16 cm out past the thumb (+Y), the big glass 14 cm the other way. `Spyglass` brings the eyepiece to the eye.",
    .channels = {{"main", {.label = "Tubes", .color = "#b98a35", .kind = "metal"}}, {"wrap", {.label = "Binding", .color = "#5a3622", .kind = "leather"}}, {"trim", {.label = "Rings & eyepiece", .color = "#3d3226", .kind = "metal"}}, {"glass", {.label = "Glass", .color = "#9fd0da", .kind = "glass"}}},
    .grip = "handle",
    // (`Spyglass` has the hand round it and puts its eyepiece to the eye to the millimetre: the fist is the clip's)
    .wide = true,
    .build = [](const PropDraw& d) {
      const double E = TELESCOPE.eye, F = -TELESCOPE.far;
      const Mat4 I;
      // a knock in the bell of one that has been dropped too often
      LatheOpts tubes{.cols = 10};
      if (d.worn >= 3) tubes.warp = [](Vec3& q, double a) { if (q.y < -0.1) q.x *= 1 - 0.16 * max(0.0, cos(a - 2.2)); };
      // the tubes, from inside the bell round its lip and up the outside: the barrel, and two draws that step in to the eye
      lathe(d.m("main"), {{0.0262, F + 0.018}, {0.028, F}, {0.0325, F}, {0.0325, F + 0.011}, {0.029, F + 0.02}, {0.0248, F + 0.045}, {0.0248, 0.05}, {0.0195, 0.052}, {0.0195, 0.106}, {0.0152, 0.108}, {0.0152, E - 0.016}}, I, d.sk, tubes);
      // the binding the hand is on, with two welts to hold it by: gone from one that has seen too much
      if (d.worn < 3) lathe(d.m("wrap"), {{0.025, -0.07}, {0.0266, -0.068}, {0.0266, -0.036}, {0.028, -0.033}, {0.0266, -0.03}, {0.0266, 0.012}, {0.028, 0.015}, {0.0266, 0.018}, {0.0266, 0.038}, {0.025, 0.04}}, I, d.sk, {.cols = 10});
      // a ring at each end of the barrel and one where the first draw stops; the eyepiece, a cup with a hole in it
      for (double y : {-0.078, 0.046}) lathe(d.m("trim"), {{0.0252, y - 0.006}, {0.0284, y - 0.005}, {0.0284, y + 0.005}, {0.0252, y + 0.006}}, I, d.sk, {.cols = 10});
      lathe(d.m("trim"), {{0.0198, 0.098}, {0.0216, 0.099}, {0.0216, 0.106}, {0.0198, 0.107}}, I, d.sk, {.cols = 10});
      lathe(d.m("trim"), {{0.0154, E - 0.025}, {0.0205, E - 0.02}, {0.0205, E - 0.004}, {0.0175, E}, {0.0082, E}, {0.007, E - 0.007}}, I, d.sk, {.cols = 10});
      // the big glass, a little way inside the bell and bellied out, and the small one in the eyepiece
      lathe(d.m("glass"), {{0, F + 0.012}, {0.014, F + 0.0138}, {0.0264, F + 0.0185}}, I, d.sk, {.cols = 10});
      lathe(d.m("glass"), {{0.0074, E - 0.0065}, {0, E - 0.0056}}, I, d.sk, {.cols = 8});
    },
  });

  reg({
    .id = "gauge",
    .label = "Hand gauge",
    .about = "A hand instrument: a round dial 9 cm across in a drum on a turned grip, a needle over nine marks, and a capped probe on top, 27 cm from pommel to probe. Held in the fist by the grip, the dial above the thumb and facing +Z. `ReadGauge` holds it up and reads it.",
    .channels = {{"main", {.label = "Case", .color = "#3b4a4f", .kind = "metal"}}, {"handle", {.label = "Grip", .color = "#7a4a2a", .kind = "plastic"}}, {"trim", {.label = "Bezel & probe", .color = "#c29a45", .kind = "metal"}}, {"face", {.label = "Dial", .color = "#ece4cf"}}, {"lines", {.label = "Marks & needle", .color = "#1d1a17", .kind = "felt"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double C = GAUGE.face[1], Z = GAUGE.face[2], R = GAUGE.r, g = 0.0165 * d.hand;
      // a drum whose face is to +Z: the lathes below are turned about that line through the dial's middle
      const Mat4 D = xf({0, C, 0}, {90 * DEG, 0, 0}), I;
      // the grip, swelling to the palm, a pommel under it and a collar where it meets the case
      lathe(d.m("handle"), {{g * 0.8, -0.052}, {g, -0.03}, {g * 1.06, 0}, {g * 0.94, 0.034}, {g * 0.8, 0.05}}, I, d.sk, {.cols = 8});
      lathe(d.m("trim"), {{0, -0.062}, {g * 0.95, -0.06}, {g * 1.1, -0.055}, {g * 0.82, -0.05}}, I, d.sk, {.cols = 8});
      lathe(d.m("trim"), {{g * 0.84, 0.048}, {g * 1.12, 0.052}, {g * 1.12, 0.06}, {g * 0.84, 0.066}}, I, d.sk, {.cols = 8});
      // the case: a closed back, a wall, and a lip that turns in over the dial
      lathe(d.m("main"), {{0, -0.016}, {R * 0.86, -0.016}, {R + 0.004, -0.011}, {R + 0.004, Z - 0.006}, {R + 0.001, Z - 0.006}}, D, d.sk, {.cols = 14});
      lathe(d.m("trim"), {{R + 0.0045, Z - 0.007}, {R + 0.007, Z - 0.004}, {R + 0.006, Z + 0.004}, {R - 0.001, Z + 0.006}, {R - 0.004, Z + 0.001}}, D, d.sk, {.cols = 14});
      lathe(d.m("face"), {{R - 0.003, Z}, {0, Z}}, D, d.sk, {.cols = 14});
      // nine marks round three quarters of the dial, every other one long, and the boss the needle turns on
      for (int i = 0; i < 9; i++) {
        const bool tall = i % 2 == 0;
        const double a = (225 - i * 33.75) * DEG, r = R - (tall ? 0.0125 : 0.0105);
        box(d.m("lines"), xf({r * cos(a), C + r * sin(a), Z + 0.0012}, {0, 0, a - 90 * DEG}), {tall ? 0.0036 : 0.0026, tall ? 0.011 : 0.007, 0.0016}, d.sk);
      }
      // the needle, well up the scale; on one that is done for it has dropped to the stop
      const double n = (d.worn >= 3 ? 236 : 62) * DEG;
      box(d.m("lines"), xf({0.0115 * cos(n), C + 0.0115 * sin(n), Z + 0.0035}, {0, 0, n - 90 * DEG}), {0.0034, 0.041, 0.0016}, d.sk);
      lathe(d.m("lines"), {{0.0062, Z + 0.001}, {0.0062, Z + 0.0052}, {0, Z + 0.006}}, D, d.sk, {.cols = 8});
      // the probe on top: a stem out of a boss on the case, and a slotted cap (knocked off one that is torn)
      const double T = C + R + 0.004;
      lathe(d.m("trim"), {{0.0105, T - 0.004}, {0.0105, T + 0.006}, {0.0052, T + 0.009}, {0.0052, T + (d.worn >= 3 ? 0.02 : 0.034)}}, I, d.sk, {.cols = 8});
      if (d.worn < 3) {
        lathe(d.m("main"), {{0.0052, T + 0.034}, {0.013, T + 0.036}, {0.013, GAUGE.top - 0.004}, {0.009, GAUGE.top}, {0, GAUGE.top}}, I, d.sk, {.cols = 8});
        for (double y : {T + 0.041, T + 0.047}) lathe(d.m("lines"), {{0.0134, y - 0.0013}, {0.0138, y}, {0.0134, y + 0.0013}}, I, d.sk, {.cols = 8});
      }
    },
  });

  reg({
    .id = "bottle",
    .label = "Bottle",
    .about = "A stout dark bottle with a long neck, 32 cm, held by the neck: its mouth 10 cm out past the thumb (+Y), its belly under the fist, a paper label on its front (+Z) and its cork on a cord. `Swig` puts the mouth to the lips.",
    .channels = {{"main", {.label = "Bottle", .color = "#2c4a33", .kind = "glass"}}, {"label", {.label = "Label", .color = "#e3d6b4"}}, {"lines", {.label = "Print", .color = "#5a2b20", .kind = "felt"}}, {"trim", {.label = "Cork & cord", .color = "#b08a56", .kind = "plastic"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double M = BOTTLE.mouth, F = -BOTTLE.foot, n = 0.0152 * clamp(d.hand, 0.9, 1.1);
      const Mat4 I;
      // from the pushed-up foot round the belly, in over the shoulder, up the neck the fist is on, round the lip and down the bore
      lathe(d.m("main"), {{0, F + 0.014}, {0.026, F + 0.006}, {0.04, F}, {0.0465, F + 0.008}, {0.047, -0.1}, {0.044, -0.083}, {0.031, -0.062}, {n * 1.3, -0.047}, {n * 1.08, -0.02}, {n, 0.03}, {n, M - 0.016}, {n + 0.004, M - 0.014}, {n + 0.004, M - 0.004}, {n + 0.002, M}, {0.0098, M}, {0.009, M - 0.03}}, I, d.sk, {.cols = 12});
      // the label, round the front of the belly: what is left of it on one that has been about
      const double half = (d.worn >= 3 ? 22 : d.worn >= 2 ? 48 : 62) * DEG, mid = (d.worn >= 3 ? 108 : 90) * DEG;
      lathe(d.m("label"), {{0.0468, -0.192}, {0.0478, -0.19}, {0.0478, -0.122}, {0.0468, -0.12}}, I, d.sk, {.cols = 8, .arc = V2{mid - half, mid + half}});
      // its print: a broad bar and two lines under it
      for (const auto& [y, h, w] : List<V3>{{-0.142, 0.012, 0.8}, {-0.162, 0.004, 0.62}, {-0.172, 0.004, 0.62}}) lathe(d.m("lines"), {{0.0482, y - h / 2}, {0.0485, y}, {0.0482, y + h / 2}}, I, d.sk, {.cols = 6, .arc = V2{mid - half * w, mid + half * w}});
      // the cork, out and hanging by its cord from under the lip, behind (lost from one that is done for)
      if (d.worn < 3) {
        sweep(d.m("trim"), ring(M - 0.02, n + 0.0016, 10), 0.0016, d.sk, {.closed = true, .cols = 4});
        sweep(d.m("trim"), {Vec3(0, M - 0.02, -n - 0.002), Vec3(0.003, M - 0.024, -n - 0.011), Vec3(0.004, M - 0.03, -n - 0.014)}, 0.0013, d.sk, {.cols = 4});
        lathe(d.m("trim"), {{0, -0.011}, {0.0078, -0.011}, {0.0092, 0.009}, {0, 0.009}}, xf({0.004, M - 0.04, -n - 0.014}, {14 * DEG, 0, 8 * DEG}), d.sk, {.cols = 8});
      }
    },
  });

  reg({
    .id = "scanner",
    .label = "Hand scanner",
    .about = "A hand scanner: a lit screen 7 by 5 cm in a boxy head with bumpers at its corners, on a ribbed grip, three keys under the screen, a sensor dome and a stub aerial on top, 26 cm from butt to aerial, and light enough to go into a pack of props whole. Held in the fist by the grip, the screen above the thumb and facing +Z, its middle where the gauge has its dial. `ReadGauge` with `prefer` holds it up and reads it. The screen is a mesh of its own (`scanner_glow`): hide it for one that is off.",
    .channels = {{"main", {.label = "Case", .color = "#2f373d", .kind = "plastic"}}, {"handle", {.label = "Grip", .color = "#141619", .kind = "plastic"}}, {"trim", {.label = "Bumpers, keys & sensor", .color = "#d9862b", .kind = "plastic"}}, {"glow", {.label = "Screen", .color = "#72f7b4", .kind = "glow"}}, {"lines", {.label = "Readout", .color = "#0d3a2b", .kind = "felt"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double C = SCANNER.face[1], Z = SCANNER.face[2], W = SCANNER.w, H = SCANNER.h, top = SCANNER.top, g = 0.0165 * d.hand;
      // what is drawn on a face of it lies there as a flat piece: a mark is two triangles, and the whole of it is within what a pack of props gives a thing
      const auto flat = [&](const char* ch, double x, double y, double z, double w, double h, double turn = 0) {
        const Mat4 at = xf({x, y, z}, {0, 0, turn});
        addGeometry(d.m(ch), planeGeometry(w, h), &at, d.sk);
      };
      // the grip: a rubber sleeve with three ribs for the fingers, closed under the fist, and a neck up into the head
      Line ribs = {{0, -0.058}, {g * 1.04, -0.056}};
      for (int i = 0; i < 3; i++) ribs.push_back({g * 0.94, -0.044 + i * 0.031}), ribs.push_back({g * 1.1, -0.028 + i * 0.031});
      ribs.push_back({g * 0.88, 0.05});
      lathe(d.m("handle"), ribs, Mat4(), d.sk, {.cols = 8});
      lathe(d.m("main"), {{g * 0.86, 0.049}, {g * 1.05, 0.052}, {g * 1.3, 0.064}, {g * 1.3, 0.07}}, xf({0, 0, 0}, {0, 0, 0}, {1.25, 1, 0.9}), d.sk, {.cols = 8});
      // the head: a box with a hump for the cells behind and a clip on that; the screen stands a little proud of its face, which is the frame round it
      const double y0 = C - H / 2 - 0.017, y1 = C + H / 2 + 0.01, mid = (y0 + y1) / 2, wide = W + 0.02, f = Z - 0.0016;
      box(d.m("main"), xf({0, mid, (f - 0.012) / 2}), {wide, y1 - y0, f + 0.012}, d.sk);
      box(d.m("main"), xf({0, mid - 0.004, -0.0165}), {wide - 0.03, y1 - y0 - 0.024, 0.011}, d.sk);
      box(d.m("trim"), xf({0, mid + 0.002, -0.0235}), {0.014, 0.04, 0.004}, d.sk);
      // a bumper on each corner (one that is done for has lost one) and three keys under the screen
      for (int sx : {-1, 1})
        for (int sy : {-1, 1}) {
          if (d.worn >= 3 && sx < 0 && sy > 0) continue;
          box(d.m("trim"), xf({sx * (wide / 2 - 0.004), sy > 0 ? y1 - 0.008 : y0 + 0.008, (f - 0.012) / 2}), {0.012, 0.02, f + 0.0155}, d.sk);
        }
      for (double x : {-0.022, 0.0, 0.022}) flat("trim", x, y0 + 0.007, f + 0.0006, 0.013, 0.006);
      // on top: the sensor under its dome, to the side the thing is held up to, and a stub aerial (snapped off a torn one)
      box(d.m("main"), xf({-0.014, y1 + 0.004, 0}), {0.046, 0.009, 0.022}, d.sk);
      lathe(d.m("trim"), {{0.0125, 0}, {0.0115, 0.006}, {0, 0.013}}, xf({-0.018, y1 + 0.008, 0}), d.sk, {.cols = 8});
      rod(d.m("main"), d.sk, 0.0042, y1, d.worn >= 3 ? y1 + 0.022 : top - 0.008, {.x = 0.03, .r1 = 0.0022, .segs = 6});
      if (d.worn < 3) box(d.m("trim"), xf({0.03, top - 0.004, 0}), {0.008, 0.008, 0.008}, d.sk);
      // the screen, lit, and what is on it: a title bar, a trace with one tall spike, a row of blocks under it
      box(d.m("glow"), xf({0, C, f + 0.0008}), {W, H, 0.0016}, d.sk);
      const auto on = [&](double x, double y, double w, double h) { flat("lines", x + w / 2, y, Z + 0.0005, w, h); };
      on(-0.032, C + 0.019, 0.026, 0.004);
      on(0.022, C + 0.019, 0.01, 0.004);
      const Line trace = {{-0.032, 0}, {-0.02, 0.002}, {-0.014, -0.004}, {-0.008, 0.013}, {-0.002, -0.01}, {0.004, 0.004}, {0.013, 0}, {0.019, 0.003}, {0.032, 0.001}};
      for (size_t i = 1; i < trace.size(); i++) {
        const auto [ax, ay] = trace[i - 1];
        const auto [bx, by] = trace[i];
        flat("lines", (ax + bx) / 2, C + 0.001 + (ay + by) / 2, Z + 0.0005, hyp(bx - ax, by - ay) + 0.0012, 0.0019, atan2(by - ay, bx - ax));
      }
      int block = 0;
      for (double w : {0.012, 0.007, 0.016, 0.009}) on(-0.032 + block++ * 0.017, C - 0.019, w, 0.0045);
      if (d.worn >= 2) {
        // a cracked screen: a star from the corner it came down on
        const V2 o{0.02, C - 0.008};
        Line star = {{15, 0.022}, {70, 0.03}, {130, 0.05}, {200, 0.016}, {300, 0.014}, {245, 0.02}};
        star.resize(d.worn >= 3 ? 6 : 4);
        for (const auto& [turn, len] : star) {
          const double a = turn * DEG;
          flat("main", o[0] - (sin(a) * len) / 2, o[1] + (cos(a) * len) / 2, Z + 0.0008, 0.0011, len, a);
        }
      }
    },
  });

  reg({
    .id = "trivet",
    .label = "Trivet",
    .about = "An iron ring on three splayed legs that stands in an open fire with a pot on it, made to measure: as high as it is told (`tall`, 0.4 m) and for a pot as wide as it is told (`across`, 0.26 m). It is in no hand: its origin is the middle of the top of its ring, where the floor of the pot is, +Y up, one leg to +Z and two to the cook's side. `Stir` told a `fire` has its pot on one (`propsFor` gives it, to stand: `ClipProp.world`).",
    .channels = {{"main", {.label = "Iron", .color = "#2e3135", .kind = "metal"}}, {"trim", {.label = "Rivets & feet", .color = "#6f716e", .kind = "metal"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const Mat4 I;
      const double H = d.tall, R = 0.4 * d.across, F = R + 0.012 + clamp(0.3 * H, 0.04, 0.2);
      // the ring, a flat bar on edge under the floor of the pot
      lathe(d.m("main"), {{R - 0.02, -0.011}, {R + 0.012, -0.011}, {R + 0.012, 0}, {R - 0.02, 0}, {R - 0.02, -0.011}}, I, d.sk, {.cols = 14});
      // how far out a leg is at a height: straight from under the ring to its foot
      const auto out = [&](double y) { return R + 0.03 + (F - R - 0.03) * clamp((-0.02 - y) / (H - 0.03), 0, 1); };
      for (int k = 0; k < 3; k++) {
        const double a = k * TAU / 3;
        const auto at = [&](double r, double y) { return Vec3(r * sin(a), y, r * cos(a)); };
        // a leg: forged out of the ring, down to a foot that is turned out flat; one of a trivet that has seen too much is bent in
        const double knee = d.worn >= 3 && k == 1 ? -0.035 : 0;
        sweep(d.m("main"), {at(R + 0.002, -0.0055), at(R + 0.03, -0.02), at(out(-H / 2) + knee, -H / 2), at(F, -H + 0.012), at(F + 0.03, -H + 0.006)}, [](double f) { return 0.011 - 0.003 * f; }, d.sk, {.cols = 4, .caps = true});
        ball(d.m("trim"), xf({(R + 0.004) * sin(a), 0.001, (R + 0.004) * cos(a)}, {0, 0, 0}, {0.0065, 0.004, 0.0065}), d.sk, {.rows = 3, .cols = 6});
        ball(d.m("trim"), xf({(F + 0.026) * sin(a), -H + 0.005, (F + 0.026) * cos(a)}, {0, a, 0}, {0.013, 0.005, 0.02}), d.sk, {.rows = 3, .cols = 6});
      }
      // a hoop round the legs of a tall one, a third of the way down, so that they do not spread
      if (H > 0.3) {
        const double r = out(-H * 0.38) + 0.006, y = -H * 0.38;
        lathe(d.m("main"), {{r - 0.004, y - 0.006}, {r + 0.004, y - 0.006}, {r + 0.004, y + 0.006}, {r - 0.004, y + 0.006}, {r - 0.004, y - 0.006}}, I, d.sk, {.cols = 12});
      }
    },
  });

  reg({
    .id = "waxtablet",
    .label = "Wax tablet",
    .about = "A writing tablet of two wooden leaves hinged with thongs, each hollowed and filled with dark wax that a stylus scratches and smooths again: it lies open on the left hand as the clipboard does, the hand under its left leaf, for `TakeNotes` in an age before paper; the `stylus` goes with it.",
    .kind = "writing",
    .filed = filed("ancient medieval"),
    .channels = {{"main", {.label = "Wood", .color = "#9a7446", .kind = "plastic"}}, {"face", {.label = "Wax", .color = "#2f2a26", .kind = "plastic"}}, {"lines", {.label = "Writing", .color = "#b9a98a", .kind = "felt"}}, {"cord", {.label = "Thongs", .color = "#6a4a30", .kind = "leather"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      // where the clipboard is, the wax as far under the grip point as the board's paper: two leaves side by side, 2 mm between them
      const double z = -PALM * d.hand, f = z + 0.0084, W = 0.112, H = 0.17;
      for (int s : {-1, 1}) {
        const double x = 0.05 + s * (W / 2 + 0.001);
        box(d.m("main"), xf({x, 0.02, z + 0.0035}), {W, H, 0.007}, d.sk);
        for (int k : {-1, 1}) {
          box(d.m("main"), xf({x + k * (W / 2 - 0.006), 0.02, z + 0.0055}), {0.012, H, 0.011}, d.sk);
          box(d.m("main"), xf({x, 0.02 + k * (H / 2 - 0.006), z + 0.0055}), {W - 0.02, 0.012, 0.011}, d.sk);
        }
        box(d.m("face"), xf({x, 0.02, z + 0.0076}), {W - 0.022, H - 0.022, 0.0016}, d.sk);
        // lines scratched in the wax: the left leaf full, the right one half written (smoothed over when it is worn)
        written(d.m("lines"), d.sk, x, 0.02 + H / 2 - 0.03, W - 0.04, s < 0 ? 6 : d.worn >= 2 ? 1 : 3, 0.02, f + 0.0003);
      }
      for (double y : {-0.035, 0.075}) cyl(d.m("cord"), xf({0.05, y, z + 0.008}, {0, 0, 90 * DEG}), 0.0028, 0.0028, 0.022, d.sk, 5);
    },
  });

  reg({
    .id = "stylus",
    .label = "Stylus",
    .about = "A bronze stylus in the fingertips, point down: a point to scratch wax with and a flat end to smooth it out again. `TakeNotes` with the `waxtablet`, and `Write`.",
    .kind = "writing",
    .filed = filed("ancient medieval"),
    .channels = {{"main", {.label = "Bronze", .color = "#a8813e", .kind = "metal"}}},
    .grip = "item",
    .pinch = true,
    .build = [](const PropDraw& d) {
      rod(d.m("main"), d.sk, 0.0026, -0.02, 0.092, {.segs = 6});
      rod(d.m("main"), d.sk, 0.0006, -0.035, -0.02, {.r1 = 0.0026, .segs = 6});
      for (double y : {0.03, 0.036}) rod(d.m("main"), d.sk, 0.0036, y, y + 0.003, {.segs = 6});
      box(d.m("main"), xf({0, 0.1, 0}), {0.011, 0.018, 0.0016}, d.sk);
    },
  });

  for (const auto& [id, kind, at] : KINDS) {
    PropDef* def = DEFS().get(Str(id));
    if (def->kind.empty()) def->kind = kind;
    if (at.empty()) continue;
    PropDef again = *def;
    again.filed = filed(at);
    reg(std::move(again));
  }

  reg({
    .id = "cleaver",
    .label = "Cleaver",
    .about = "A butcher's cleaver: a broad square blade with a hole in its corner to hang it by, its edge to +Z as the `knife` has its own. `Slice`, `Attack`.",
    .kind = "tool",
    .channels = {{"handle", {.label = "Handle", .color = "#5a3d28", .kind = "plastic"}}, {"blade", {.label = "Blade", .color = "#b9c0c6", .kind = "metal"}}, {"trim", {.label = "Rivets", .color = "#8f6f24", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      rod(d.m("handle"), d.sk, 0.0115 * d.hand, -0.075, 0.05, {.segs = 8, .flat = 1.5});
      for (double y : {-0.04, 0.015}) ball(d.m("trim"), xf({0, y, 0}, {0, 0, 0}, {0.0135 * d.hand, 0.004, 0.004}), d.sk, {.rows = 3, .cols = 6});
      const Line nick = d.worn >= 2 ? Line{{0.062, 0.14}, {0.056, 0.15}, {0.062, 0.16}} : Line{};
      cut(d.m("blade"), d.sk, joined({{{-0.014, 0.05}, {0.058, 0.055}, {0.062, 0.1}}, nick, {{0.062, 0.22}, {0.05, 0.235}, {-0.014, 0.235}}}), 0.0042, {.holes = {circle(-0.001, 0.214, 0.006, 8)}, .m = EDGE});
    },
  });

  reg({
    .id = "mop",
    .label = "Mop",
    .about = "A string mop on a long stick, held as the `broom` is with its head of wet strands 1.17 m down from the fist. `Sweep`.",
    .kind = "tool",
    .filed = filed("steam-modern scifi wasteland"),
    .channels = {{"handle", {.label = "Stick", .color = "#b98b4e", .kind = "plastic"}}, {"head", {.label = "Clamp", .color = "#6f767c", .kind = "metal"}}, {"bristle", {.label = "Strands", .color = "#d9d4c4", .kind = "cloth"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.013 * d.hand;
      rod(d.m("handle"), d.sk, r, -1.03, 0.1);
      ball(d.m("handle"), xf({0, 0.1, 0}, {0, 0, 0}, {r, r * 0.8, r}), d.sk, {.rows = 4, .cols = 8});
      box(d.m("head"), xf({0, -1.04, 0}), {0.12, 0.03, 0.035}, d.sk);
      // strands hanging and splaying from the clamp; fewer and shorter on a mop that is worn out
      const int n = d.worn >= 3 ? 5 : 9;
      for (int i = 0; i < n; i++) {
        const double x = ((i + 0.5) / n - 0.5) * 0.11, len = 0.13 - (d.worn >= 2 && i % 2 ? 0.035 : 0), out = (i + 0.5) / n - 0.5;
        sweep(d.m("bristle"), {Vec3(x, -1.05, 0), Vec3(x + out * 0.05, -1.05 - len * 0.55, 0.012 * sin(i * 2.1)), Vec3(x + out * 0.13, -1.05 - len, 0.02 * sin(i * 1.3))}, 0.008, d.sk, {.cols = 5, .caps = true});
      }
    },
  });

  reg({
    .id = "oillamp",
    .label = "Oil lamp",
    .about = "A storm lamp: a round tank, a glass chimney in a frame of two tubes and a vented cap, hung from the fist by a wire bail: it hangs to +Z, 36.5 cm from the fist to its foot. The flame is a mesh of its own (`oillamp_glow`): hide it for a lamp that is out. `CarryHung`.",
    .kind = "light",
    .filed = filed("steam-modern wasteland"),
    .channels = {{"main", {.label = "Tank & frame", .color = "#3f5a6a", .kind = "metal"}}, {"glass", {.label = "Chimney", .color = "#f0e6c0", .kind = "glass", .opacity = 0.4}}, {"glow", {.label = "Flame", .color = "#ffc24a", .kind = "glow"}}, {"handle", {.label = "Grip", .color = "#6e4a2a", .kind = "plastic"}}},
    .grip = "handle",
    .hangs = true,
    .build = [](const PropDraw& d) {
      const double TOP = 0.235, RISE = 0.13, DROP = TOP + RISE;
      const Mat4 at = hung(DROP);
      LatheOpts tank{.cols = 12}, chimney{.cols = 10};
      if (d.worn >= 2) tank.warp = [](Vec3& q) { if (q.y < 0.05 && q.x > 0.03) q.x *= 0.86; };
      if (d.worn >= 3) chimney.arc = V2{TAU / 5, TAU};
      lathe(d.m("main"), {{0, 0}, {0.06, 0}, {0.066, 0.02}, {0.052, 0.05}, {0.03, 0.058}, {0.034, 0.07}, {0.03, 0.076}, {0, 0.076}}, at, d.sk, tank);
      lathe(d.m("glass"), {{0.03, 0.076}, {0.048, 0.112}, {0.045, 0.16}, {0.028, 0.2}}, at, d.sk, chimney);
      lathe(d.m("main"), {{0.029, 0.198}, {0.037, 0.203}, {0.031, 0.222}, {0.013, TOP - 0.002}, {0, TOP}}, at, d.sk, {.cols = 10});
      ball(d.m("glow"), at * xf({0, 0.108, 0}, {0, 0, 0}, {0.012, 0.026, 0.012}), d.sk, {.rows = 6, .cols = 8, .warp = flame});
      // the frame: a tube up each side from the tank to the cap, where the bail is hooked on
      for (int s : {-1, 1}) {
        sweep(d.m("main"), {Vec3(0, s * 0.058, DROP - 0.03), Vec3(0, s * 0.07, DROP - 0.11), Vec3(0, s * 0.062, DROP - 0.17), Vec3(0, s * 0.036, DROP - 0.212)}, 0.0055, d.sk, {.cols = 5});
        box(d.m("main"), xf({0, s * 0.05, DROP - 0.205}), {0.01, 0.03, 0.012}, d.sk);
      }
      sweep(d.m("main"), bail(0.062, DROP - 0.2), 0.003, d.sk, {.cols = 5});
      cyl(d.m("handle"), xf(), 0.011 * d.hand, 0.011 * d.hand, 0.08, d.sk, 8);
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, 0.365}}, {"up", {0, 0, -1}}}; },
  });

  reg({
    .id = "milkpail",
    .label = "Milk pail",
    .about = "A tin pail with a rolled rim, wider at the top than at the foot, hung from the fist by its bail as the `bucket` is: it hangs to +Z, 41 cm from the fist to its foot. The milk in it is a mesh of its own (`milkpail_milk`): hide it for an empty pail. `CarryHung`, `SetDownPail`, `TakeUpPail`.",
    .kind = "vessel",
    .filed = filed("steam-modern wasteland"),
    .channels = {{"main", {.label = "Tin", .color = "#aab2b8", .kind = "metal"}}, {"trim", {.label = "Rim, hoop & bail", .color = "#7d858b", .kind = "metal"}}, {"handle", {.label = "Grip", .color = "#6e4a2a", .kind = "plastic"}}, {"milk", {.label = "Milk", .color = "#f2efe4", .kind = "plastic"}}},
    .grip = "handle",
    .hangs = true,
    .build = [](const PropDraw& d) {
      const double H = 0.26, R0 = 0.092, R1 = 0.122, RISE = 0.15, DROP = H + RISE;
      const Mat4 at = hung(DROP);
      const auto r = [&](double y) { return R0 + ((R1 - R0) * y) / H; };
      LatheOpts wall{.cols = 20};
      if (d.worn >= 2) wall.warp = [](Vec3& q, double a) { if (q.y > 0.06 && q.y < 0.18 && abs(a - 1) < 0.5) q.x *= 0.9, q.z *= 0.9; };
      lathe(d.m("main"), {{0, 0}, {R0, 0}, {R1, H}, {R1 - 0.006, H}, {R0 - 0.005, 0.012}, {0, 0.012}}, at, d.sk, wall);
      for (const auto& [y, w] : Line{{0.006, 0.012}, {H - 0.012, 0.016}}) lathe(d.m("trim"), {{r(y) + 0.001, y}, {r(y) + 0.006, y + w / 2}, {r(y + w) + 0.001, y + w}}, at, d.sk, {.cols = 16});
      lathe(d.m("milk"), {{0, H - 0.06}, {r(H - 0.06) - 0.007, H - 0.06}}, at, d.sk, {.cols = 12});
      sweep(d.m("trim"), bail(R1 + 0.004, RISE), 0.0032, d.sk, {.cols = 5});
      for (int s : {-1, 1}) box(d.m("trim"), xf({0, s * (R1 + 0.003), RISE + 0.012}), {0.018, 0.008, 0.032}, d.sk);
      cyl(d.m("handle"), xf(), 0.0125 * d.hand, 0.0125 * d.hand, 0.095, d.sk, 8);
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, 0.41}}, {"up", {0, 0, -1}}}; },
  });

  reg({
    .id = "poker",
    .label = "Fire poker",
    .about = "An iron fire poker: a ring to hold it by under the fist, 55 cm of square bar out past the thumb, a point and a hook at its end to turn a log with (the hook to +Z). `Attack`.",
    .kind = "tool",
    .filed = filed("ancient medieval-modern wasteland"),
    .channels = {{"main", {.label = "Iron", .color = "#3a3d41", .kind = "metal"}}, {"trim", {.label = "Burnt end", .color = "#6e4a3a", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      rod(d.m("main"), d.sk, 0.0075 * d.hand, -0.07, 0.5, {.segs = 4});
      List<Vec3> eye;
      for (int i = 0; i < 9; i++) eye.emplace_back(0, -0.092 + 0.022 * cos((i / 8.0) * TAU), 0.022 * sin((i / 8.0) * TAU));
      sweep(d.m("main"), eye, 0.005, d.sk, {.cols = 5});
      // the end that lives in the fire: the point, and the hook beside it (burnt off short when it is done for)
      rod(d.m("trim"), d.sk, 0.002, 0.5, d.worn >= 3 ? 0.53 : 0.57, {.r1 = 0.0075 * d.hand, .segs = 4});
      if (d.worn < 3) sweep(d.m("trim"), {Vec3(0, 0.48, 0.004), Vec3(0, 0.5, 0.03), Vec3(0, 0.485, 0.05), Vec3(0, 0.455, 0.052)}, 0.0048, d.sk, {.cols = 4, .caps = true});
    },
  });

  reg({
    .id = "scissors",
    .label = "Scissors",
    .about = "A pair of scissors, the two loops of its handles in the fist and the blades out past the thumb, a little open: what is cut goes between them 8 cm from the fist, as with the `shears`. `Prune`.",
    .kind = "tool",
    .channels = {{"blade", {.label = "Blades", .color = "#b9c0c6", .kind = "metal"}}, {"handle", {.label = "Handles", .color = "#2b2e33", .kind = "plastic"}}},
    .grip = "handle",
    .thick = FistGirth(0.03, 0.008),
    .build = [](const PropDraw& d) {
      const double r = 0.0042 * d.hand;
      for (int s : {-1, 1}) {
        // a loop for the thumb and one for the fingers, each on the shank of the blade across from it
        List<Vec3> loop;
        for (int i = 0; i < 12; i++) loop.emplace_back(s * 0.016 + 0.013 * cos((i / 12.0) * TAU), -0.035 + 0.02 * sin((i / 12.0) * TAU), 0);
        sweep(d.m("handle"), loop, r, d.sk, {.closed = true, .cols = 5});
        sweep(d.m("blade"), {Vec3(s * 0.012, -0.016, 0), Vec3(s * 0.006, 0.01, 0), Vec3(0, 0.03, 0)}, 0.0034, d.sk, {.cols = 5, .caps = true});
        cut(d.m("blade"), d.sk, {{-s * 0.002, 0.026}, {s * 0.007, 0.034}, {s * 0.011, 0.07}, {s * 0.004, 0.135}, {s * 0.001, 0.07}}, 0.002, {.z = s * 0.0011});
      }
      cyl(d.m("handle"), xf({0, 0.03, 0}, {90 * DEG, 0, 0}), 0.0042, 0.0042, 0.007, d.sk, 8);
    },
  });

  reg({
    .id = "teapot",
    .label = "Teapot",
    .about = "A round china teapot hung from the fist by the cane handle over its top, as the `kettle` is: it hangs to +Z, its spout to +Y, the tip of the spout 16.5 cm ahead of the fist and 11 cm under it, a band of colour round its shoulder (chipped at the spout when it is old). `Pour`, `PourOut`.",
    .kind = "vessel",
    .channels = {{"main", {.label = "China", .color = "#ece6d6", .kind = "plastic"}}, {"handle", {.label = "Handle", .color = "#b08a56", .kind = "plastic"}}, {"trim", {.label = "Band & knob", .color = "#2f5a8a", .kind = "plastic"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double DROP = 0.235;
      const Mat4 at = hung(DROP);
      lathe(d.m("main"), {{0, 0}, {0.05, 0}, {0.058, 0.006}, {0.088, 0.04}, {0.09, 0.066}, {0.074, 0.098}, {0.046, 0.112}}, at, d.sk, {.cols = 14});
      lathe(d.m("main"), {{0.047, 0.112}, {0.044, 0.119}, {0.02, 0.128}, {0, 0.129}}, at, d.sk, {.cols = 14});
      lathe(d.m("trim"), {{0.0885, 0.078}, {0.0905, 0.074}, {0.0835, 0.09}, {0.0815, 0.09}}, at, d.sk, {.cols = 14});
      ball(d.m("trim"), xf({0, 0, DROP - 0.137}, {0, 0, 0}, {0.011, 0.011, 0.01}), d.sk, {.rows = 5, .cols = 8});
      List<Vec3> over;
      for (int i = 0; i < 13; i++) {
        const double a = (i / 12.0) * PI, c = cos(a), s = sin(a);
        over.emplace_back(0, 0.07 * sign(c) * pow(abs(c), 0.7), DROP - 0.1 - 0.135 * pow(s, 0.55));
      }
      sweep(d.m("handle"), over, 0.0052, d.sk, {.cols = 6});
      for (int s : {-1, 1}) ball(d.m("main"), xf({0, s * 0.068, DROP - 0.102}, {0, 0, 0}, {0.008, 0.008, 0.01}), d.sk, {.rows = 3, .cols = 6});
      // the spout: an S from low on the belly up to the height of the lid (its lip chipped back on an old one)
      List<Vec3> spout;
      for (const auto& [y, h] : Line{{0.076, 0.03}, {0.108, 0.048}, {0.132, 0.08}, {0.151, 0.108}, {d.worn >= 2 ? 0.158 : 0.165, d.worn >= 2 ? 0.118 : 0.125}}) spout.emplace_back(0, y, DROP - h);
      sweep(d.m("main"), spout, [](double f) { return 0.019 - 0.01 * f; }, d.sk, {.cols = 8});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, 0.235}}, {"up", {0, 0, -1}}, {"spout", {0, 0.165, 0.11}}}; },
  });

  reg({
    .id = "scrubbrush",
    .label = "Scrubbing brush",
    .about = "A scrubbing brush under the palm: a wooden back 16 cm long with rounded ends, stiff pale bristles below it (splayed and thin on an old one). `ScrubFloor` (preferred), `Wipe`.",
    .kind = "tool",
    .channels = {{"main", {.label = "Wood", .color = "#a5763f"}}, {"trim", {.label = "Bristles", .color = "#d9cfa0", .kind = "straw"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      // the back, rounded at its ends, under the palm; the bristles out of its other face in rows
      ball(d.m("main"), xf({0.011, 0, 0.03}, {0, 0, 0}, {0.008, 0.08, 0.03}), d.sk, {.rows = 6, .cols = 10, .warp = [](Vec3& q) {
        q.y = sign(q.y) * pow(abs(q.y), 0.6);
        q.x = sign(q.x) * pow(abs(q.x), 0.5);
      }});
      const double splay = d.worn >= 2 ? 0.2 : 0.06;
      for (int i = -3; i <= 3; i++)
        for (int j : {-1, 0, 1}) {
          if (d.worn >= 3 && (i * 7 + j * 3 + 20) % 5 == 0) continue;
          box(d.m("trim"), xf({0.028, i * 0.02, 0.03 + j * 0.017}, {i * splay * 0.3, 0, -j * splay}), {0.02, 0.017, 0.014}, d.sk);
        }
    },
  });

  reg({
    .id = "towel",
    .label = "Towel",
    .about = "A towel folded in four, a band of colour near each end: under the palm it wipes (`Wipe`), on the open hand it is handed over (`Give`, `Take`).",
    .kind = "tool",
    .channels = {{"main", {.label = "Towel", .color = "#e9e4d6"}}, {"stripe", {.label = "Bands", .color = "#3f6f8f"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const auto lay = [&](const char* ch, double y, double hy, double t, double z = 0.06) {
        ball(d.m(ch), xf({0.014, y, 0.03}, {0, 0, 0}, {t, hy, z}), d.sk, {.rows = 6, .cols = 12, .warp = [&](Vec3& q) {
          q.y = sign(q.y) * pow(abs(q.y), 0.4);
          q.z = sign(q.z) * pow(abs(q.z), 0.4);
          q.x = sign(q.x) * pow(abs(q.x), 0.6) + (d.worn >= 2 ? 0.2 * sin(q.y * 5) * sin(q.z * 4) : 0);
        }});
      };
      lay("main", 0, 0.095, 0.013);
      for (double y : {-0.066, 0.066}) lay("stripe", y, 0.008, 0.0136, 0.0605);
      // the fold shows as a second edge along one side
      lay("main", 0, 0.093, 0.006, 0.064);
    },
  });
}
}  // namespace fx
