#include "ears.h"

#include "../body/head.h"
#include "../core/builder.h"
#include "../core/prims.h"
#include "hair.h"

namespace fx::parts {

using body::earFrame, hair::stand;

namespace {
// (jewellery is worn wherever people have had metal and a stone; nobody out in the waste keeps it in an ear)
constexpr Vec3 DOWN(0, -1, 0);
}  // namespace

Vec3 Lobe::P(double back, double up, double out) const {
  return O.clone().addScaledVector(this->back, back * es).addScaledVector(this->up, up * es).addScaledVector(this->out, out * es);
}

List<Lobe> lobes(Ctx& c) {
  List<Lobe> on;
  if (c.hideEars()) return on;
  for (const double sgn : {1, -1}) {
    if (c.variant == (sgn > 0 ? "right" : "left")) continue;
    Lobe e;
    static_cast<EarFrame&>(e) = earFrame(c, sgn);
    e.sgn = sgn;
    e.hole = e.P(LOBE.back, LOBE.up, (LOBE.front + LOBE.behind) / 2);
    e.front = e.P(LOBE.back, LOBE.up, LOBE.front);
    e.behind = e.P(LOBE.back, LOBE.up, LOBE.behind);
    on.push_back(e);
  }
  return on;
}

void jewel(Sink& sink, double reads, const Fn<void()>& draw, const List<int>& rows, const List<int>& cols) {
  const int g = int(sink.grids.size() / 3);
  draw();
  sink.small.push_back(g), sink.small.push_back(reads);
  for (const int r : rows)
    for (const int v : {g, 0, r}) sink.frame.push_back(v);
  for (const int q : cols)
    for (const int v : {g, 1, q}) sink.frame.push_back(v);
}

namespace {

/** What hangs through the hole swings in it. */
const Skin& swung(Ctx& c, const Lobe& e) { return c.rigid(e.sgn > 0 ? LeftEarring : RightEarring); }

/** Round a turned piece: twelve columns, of which a thinned build keeps six, or four. */
constexpr int ROUND = 12;
const List<int>& six() {
  static const List<int> at{0, 2, 4, 6, 8, 10};
  return at;
}
const List<int>& four() {
  static const List<int> at{0, 3, 6, 9};
  return at;
}

void bring() {
  registerPart({
    .id = "stud",
    .slot = "ears",
    .filed = filed("ancient medieval-modern scifi"),
    .label = "Ear studs",
    .about = "A small stone in a round metal setting on each earlobe; anyone who wears a little jewellery every day.",
    .tags = {"jewel"},
    .variants = ONE_EAR,
    .channels = {{"main", EAR_METAL()}, {"stone", EAR_STONE("#e9e4d6")}},
    .build = [](Ctx& c) {
      const Skin& hd = c.rigid(Head);
      for (const Lobe& e : lobes(c)) {
        const double s = e.U, reads = 0.0086 * s;
        const Vec3 at = e.front.clone().addScaledVector(e.out, -0.0004 * s);
        // a setting on the front of the lobe with the stone proud of it, and the clasp on the post behind
        jewel(c.m("main"), reads, [&] { lathe(c.m("main"), {{0, 0}, {0.0039 * s, 0}, {0.0043 * s, 0.001 * s}, {0.0035 * s, 0.002 * s}, {0, 0.002 * s}}, stand(at, e.out, {1, 1, 1}, e.up), hd, {.cols = ROUND}); }, {2}, six());
        if (!c.torn()) jewel(c.m("stone"), reads, [&] { ball(c.m("stone"), stand(at.clone().addScaledVector(e.out, 0.002 * s), e.out, {0.0031 * s, 0.0024 * s, 0.0031 * s}, e.up), hd, {.rows = 4, .cols = ROUND}); }, {2}, six());
        jewel(c.m("main"), 0.0048 * s, [&] { lathe(c.m("main"), {{0, 0}, {0.0024 * s, 0}, {0.0024 * s, 0.0014 * s}, {0, 0.0014 * s}}, stand(e.behind, e.out.clone().negate(), {1, 1, 1}, e.up), hd, {.cols = ROUND}); });
      }
    },
  });

  registerPart({
    .id = "hoop",
    .slot = "ears",
    .filed = filed("ancient medieval-modern scifi"),
    .label = "Hoop earrings",
    .about = "A plain metal ring through each earlobe, a thumb wide; market women, sailors, fortune tellers, anyone young in town.",
    .tags = {"jewel"},
    .variants = ONE_EAR,
    .channels = {{"main", EAR_METAL()}},
    .build = [](Ctx& c) {
      // (a number of points that six divide: thinned, the ring is six straight runs)
      const int n = c.detail < 1 ? 12 : 18;
      for (const Lobe& e : lobes(c)) {
        const Skin& hd = swung(c, e);
        const double s = e.U, R = 0.0105 * s;
        // The ring goes through the lobe and hangs from it. Its plane is the one the post lies in, turned to the back
        // on its outer side, so that it is a ring from in front and from the side and not a line from either; and it
        // leans out from the top, as a ring does that rests on the neck under the ear.
        const Vec3 flat = Vec3(e.out.x, 0, e.out.z).normalize();
        const double turn = HOOP.turn * DEG * e.sgn;
        const Vec3 w(flat.x * cos(turn) - flat.z * sin(turn), 0, flat.x * sin(turn) + flat.z * cos(turn));
        const Vec3 dn = DOWN.clone().multiplyScalar(cos(HOOP.lean * DEG)).addScaledVector(w, sin(HOOP.lean * DEG));
        const Vec3 across = w.clone().addScaledVector(dn, -w.dot(dn)).normalize();
        const Vec3 C = e.hole.clone().addScaledVector(dn, R);
        List<Vec3> pts;
        for (int i = 0; i < n; i++) pts.push_back(C.clone().addScaledVector(dn, -R * cos((double(i) / n) * TAU)).addScaledVector(across, R * sin((double(i) / n) * TAU)));
        List<int> runs;
        for (int k = 1; k <= 5; k++) runs.push_back((k * n) / 6);
        jewel(c.m("main"), 2 * R, [&] { sweep(c.m("main"), pts, 0.0013 * s, hd, {.closed = true, .cols = c.detail < 1 ? 4 : 6, .up = Vec3().crossVectors(dn, across)}); }, runs);
      }
    },
  });

  registerPart({
    .id = "drop",
    .slot = "ears",
    .filed = filed("ancient medieval-modern scifi"),
    .label = "Drop earrings",
    .about = "A stone shaped like a drop, hung under each earlobe on a short metal link; for an evening, a court or a stage.",
    .tags = {"jewel"},
    .variants = ONE_EAR,
    .channels = {{"main", EAR_METAL()}, {"stone", EAR_STONE("#8a1c2a")}},
    .build = [](Ctx& c) {
      for (const Lobe& e : lobes(c)) {
        const Skin& hd = swung(c, e);
        const double s = e.U, reads = 0.02 * s;
        // A bead on the front of the lobe, a link down past its foot, and a cap that holds the stone at the end of it:
        // all turned on the one plumb line, bottom to top. Thinned, the metal is the cap and a spike up to the lobe,
        // and the stone four faces above its widest and four below.
        const Vec3 top = e.front.clone().addScaledVector(e.out, 0.0012 * s);
        const Mat4 hang = stand(top.clone().addScaledVector(DOWN, 0.0105 * s), Vec3(0, 1, 0), {s, s, s}, e.out);
        jewel(c.m("main"), reads, [&] { lathe(c.m("main"), {{0, -0.0046}, {0.0026, -0.005}, {0.0027, -0.0038}, {0.0012, -0.0006}, {0.0007, 0.0006}, {0.0007, 0.0086}, {0.0019, 0.0091}, {0.0021, 0.0105}, {0.0015, 0.0119}, {0, 0.0125}}, hang, hd, {.cols = ROUND}); }, {2, 4});
        if (!c.torn()) jewel(c.m("stone"), reads, [&] { lathe(c.m("stone"), {{0, -0.0182}, {0.0022, -0.0172}, {0.0041, -0.0142}, {0.0044, -0.0112}, {0.0034, -0.0074}, {0.0021, -0.0042}, {0, -0.0034}}, hang, hd, {.cols = ROUND}); }, {2}, four());
      }
    },
  });

  registerPart({
    .id = "neuraljack",
    .slot = "ears",
    .filed = filed("scifi"),
    .label = "Neural jack",
    .about = "A socket seated in the ear with a lit ring round its port, held by a hook over the top of the ear, and a lead plugged into it that hangs to the jaw with a capped end: the way in for those who work with their eyes shut. Runners, riggers, pilots, anyone who rents out their head. A torn one has lost its lead, and the port is open.",
    .walks = {"rogue", "learned", "labourer", "guard", "performer"},
    .variants = ONE_EAR,
    .channels = {{"main", EAR_METAL("#8d949c")}, {"light", {.label = "Ring", .color = "#45d6ff", .kind = "glow"}}, {"cable", {.label = "Lead", .color = "#23262b", .kind = "rubber"}}},
    .build = [](Ctx& c) {
      const Skin& hd = c.rigid(Head);
      for (const Lobe& e : lobes(c)) {
        const double s = e.U;
        const Vec3 at = e.P(0.004, 0.001, 0.0045);
        const Mat4 seat = stand(at, e.out, {s, s, s}, e.up);
        // the housing: a low drum in the bowl of the ear, a lit ring on its face and the port in the middle of it
        jewel(c.m("main"), 0.019 * s, [&] { lathe(c.m("main"), {{0, 0}, {0.0088, 0}, {0.0094, 0.0012}, {0.0092, 0.0038}, {0.0074, 0.005}, {0.0034, 0.005}, {0.003, 0.0034}, {0, 0.0034}}, seat, hd, {.cols = ROUND}); }, {2}, six());
        jewel(c.m("light"), 0.015 * s, [&] { lathe(c.m("light"), {{0.0042, 0.0049}, {0.0048, 0.0058}, {0.0064, 0.0058}, {0.007, 0.0049}}, seat, hd, {.cols = ROUND}); }, {1}, six());
        // a hook over the top of the ear, down behind it
        const List<Vec3> hook{e.P(0.004, 0.0085, 0.006), e.P(0.001, 0.022, 0.006), e.P(0.006, 0.0335, 0.003), e.P(0.0155, 0.031, -0.003), e.P(0.019, 0.018, -0.006)};
        jewel(c.m("main"), 0.03 * s, [&] { sweep(c.m("main"), hook, 0.0017 * s, hd, {.cols = 5, .caps = true}); });
        if (c.torn()) continue;
        // the lead: a plug in the port, and a hand's breadth of cable let down behind the lobe to a capped end
        const Vec3 tip = at.clone().addScaledVector(e.out, 0.011 * s);
        jewel(c.m("main"), 0.01 * s, [&] { lathe(c.m("main"), {{0, 0.003}, {0.0027, 0.003}, {0.0029, 0.0085}, {0.002, 0.0098}, {0, 0.0098}}, seat, hd, {.cols = ROUND}); }, {2}, six());
        // (it swings from the plug)
        const auto free = [&](const Vec3& p) {
          Skin w = c.rigid(Head);
          const double k = smoothstep(tip.y, tip.y - 0.02 * s, p.y);
          w[Head] = float(1 - k);
          w[e.sgn > 0 ? LeftEarring : RightEarring] = float(k);
          return w;
        };
        const List<Vec3> lead{tip.clone().addScaledVector(e.out, -0.002 * s), tip.clone().addScaledVector(e.out, 0.004 * s).addScaledVector(DOWN, 0.004 * s), e.P(0.006, -0.016, 0.014), e.P(0.011, -0.029, 0.006), e.P(0.013, -0.04, 0.0), e.P(0.012, -0.049, -0.002)};
        jewel(c.m("cable"), 0.05 * s, [&] { sweep(c.m("cable"), lead, 0.0019 * s, free, {.cols = 5, .caps = true}); });
        jewel(c.m("main"), 0.008 * s, [&] { ball(c.m("main"), stand(e.P(0.012, -0.052, -0.002), DOWN, {0.0028 * s, 0.0042 * s, 0.0028 * s}, e.out), free, {.rows = 4, .cols = ROUND}); }, {2}, six());
      }
    },
  });
}

}  // namespace

}  // namespace fx::parts

namespace fx {
void bring_parts_ears() { parts::bring(); }
}  // namespace fx
