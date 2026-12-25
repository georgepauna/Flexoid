#include "../limbs.h"

#include "../body/body.h"
#include "../core/prims.h"
#include "../hold.h"
#include "../three/shapes.h"
#include "gear.h"
#include "things.h"
#include "types.h"
#include "util.h"
#include "worlds.h"

/**
 * What is worn in place of a leg or a hand that is missing (`FlexoidConfig::missing`), and what is leant on. A false limb
 * is built on the stump (`c.stump`): a cup over its closed end, and from there whatever the world it comes from
 * makes. Everything hangs on the bones the limb had, so every clip plays: what stands on the floor ends where the
 * sole was, under the ankle; a hand with fingers has them on the finger bones and closes on what it holds.
 */
namespace fx::parts {
namespace {

constexpr Vec3 X(1, 0, 0), Z(0, 0, 1);
const ChannelDef GLOW{.label = "Lights", .color = "#45d6ff", .kind = "glow"};

/** A frame with its origin at `a` and +Y towards `b`. */
Mat4 along(const Vec3& a, const Vec3& b) {
  const Vec3 y = b.clone().sub(a).normalize();
  Vec3 x, z;
  x.crossVectors(y, abs(y.z) > 0.9 ? X : Z).normalize();
  z.crossVectors(x, y);
  return Mat4().makeBasis(x, y, z).setPosition(a);
}

/** The rows of the grid drawn last that a game build keeps however far it thins: a thin bar is cheap to take away, and what stood on it would be left in the air. */
void hold(Sink& sink, std::initializer_list<int> rows) {
  const int grid = static_cast<int>(sink.grids.size()) / 3 - 1;
  for (const int row : rows) sink.frame.insert(sink.frame.end(), {grid, 0, row});
}

/** A bar turned on a lathe from `a` to `b`: `profile` is (radius, share of the length) from `a`, closed at both ends. */
void turned(Sink& sink, const Vec3& a, const Vec3& b, const List<V2>& profile, const Skin& skin, int cols = 10) {
  const double L = a.distanceTo(b);
  List<V2> bar{{0, 0}};
  for (const auto& [r, k] : profile) bar.push_back({r, k * L});
  bar.push_back({0, L});
  lathe(sink, bar, along(a, b), skin, {.cols = cols});
  hold(sink, {1, static_cast<int>(profile.size())});
}
void rod(Sink& sink, const Vec3& a, const Vec3& b, double r, const Skin& skin, int cols = 8) { turned(sink, a, b, {{r, 0}, {r, 1}}, skin, cols); }

/** A bar bent through points, round or flat (`r` as the half width across and the one through it, `up` the way its flat faces). */
void curved(Sink& sink, const List<Vec3>& pts, const Of<Girth(double f)>& r, const Skin& skin, int n = 24, const Vec3& up = X, int cols = 8) {
  sweep(sink, CatmullRomCurve3(pts).getPoints(n), r, skin, {.cols = cols, .caps = true, .up = up});
  // with its caps the sweep has a row before the first point and one after the last
  const auto row = [&](double share) { return 1 + static_cast<int>(round(share)); };
  hold(sink, {1, row(n / 4.0), row(n / 2.0), row((3 * n) / 4.0), n + 1});
}

/**
 * The cup a false limb is worn in: a sleeve over the last of the limb, clear of what is worn on it, closed over the
 * end of the stump. Returns the lowest point of its closed end, where what stands on it begins.
 */
Vec3 socket(Ctx& c, const Str& channel, const Stump& st, double gap, double height, double lip = 0.004) {
  const LoftOpts o{.from = st.t - height / abs(st.tube->length), .to = st.t, .cols = 18, .steps = 5, .offset = gap, .lipStart = lip};
  c.loft(channel, *st.tube, o);
  stumpCap(c.m(channel), st, o, c.n(18));
  return st.centre.clone().addScaledVector(st.dir, stumpReach(st.r + gap));
}

/** A strap round the cup, `back` metres up from the cut, with its buckle at the front. */
void strap(Ctx& c, const Str& channel, const Str& buckle, const Stump& st, double gap, double back, double width = 0.016) {
  const double L = abs(st.tube->length);
  band(c, channel, *st.tube, st.t - (back + width / 2) / L, st.t - (back - width / 2) / L, gap + 0.001, 0.003);
  rivets(c, buckle, *st.tube, st.t - back / L, {FRONT - 0.25, FRONT + 0.25}, gap + 0.004, 0.006);
}

struct LegSite {
  const Stump& st;
  double gap;
  /** Where what stands on the floor begins: under the cup, or at the hinge where the knee was. */
  Vec3 top;
  Vec3 ankle;
  /** Where the sole was, under the ankle. */
  Vec3 floor;
  /** Stiff on the lower leg, and on the foot. */
  Skin lower, foot;
};

/** The cup of a false leg, and with the leg gone above the knee a strut down to a hinge where the knee was: the leg bends there as it always did. */
Opt<LegSite> legSite(Ctx& c, const Str& cup, const Str& strut, const Str& hinge) {
  const Stump* st = c.stump("leg");
  if (!st) return {};
  c.whole();
  const bool left = st->side == Side::L;
  const double gap = legGap(c, st->at == "shin") + 0.005;
  Vec3 top = socket(c, cup, *st, gap, st->at == "shin" ? 0.085 : 0.12).addScaledVector(st->dir, -0.012);
  const Vec3 ankle = c.J(left ? LeftFoot : RightFoot);
  if (st->at == "thigh") {
    const Vec3 knee = c.J(left ? LeftLowerLeg : RightLowerLeg);
    const Skin& thigh = c.rigid(left ? LeftUpperLeg : RightUpperLeg);
    rod(c.m(strut), top, knee, 0.021, thigh);
    cyl(c.m(hinge), Mat4().makeRotationZ(PI / 2).setPosition(knee), 0.033, 0.033, 0.078, thigh, 14);
    top = knee;
  }
  return LegSite{*st, gap, top, ankle, Vec3(ankle.x, 0, ankle.z), c.rigid(left ? LeftLowerLeg : RightLowerLeg), c.rigid(left ? LeftFoot : RightFoot)};
}

/** Nothing of a foot goes under the floor. */
void onFloor(Vec3& p) { if (p.y < 0) p.y = 0; }

/** A foot in the shape of the one that is gone, on its own bones: it rolls from heel to toe as a foot does. */
void footShell(Ctx& c, const Str& channel, Side side, double offset) {
  c.loft(channel, c.tube("foot", side), {.rows = 26, .cols = 20, .offset = offset, .warp = [](Vec3& p) { onFloor(p); }});
}

void bringLegs() {
  registerPart({
    .id = "pegleg",
    .slot = "falseleg",
    .filed = filed("prehistoric ancient medieval-machine wasteland"),
    .label = "Peg leg",
    .about = "A turned wooden peg with an iron tip, in a leather cup strapped over the stump; sailors, old soldiers, beggars.",
    .walks = List<Str>{},
    .tags = {"peg"},
    .channels = {
      {"main", {.label = "Wood", .color = "#8a5a32", .kind = "leather"}},
      {"cup", {.label = "Cup", .color = "#4a3220", .kind = "leather"}},
      {"strap", {.label = "Straps", .color = "#2e2018", .kind = "leather"}},
      {"metal", {.label = "Iron", .color = "#7d7b78", .kind = "metal"}},
    },
    .build = [](Ctx& c) {
      const auto s = legSite(c, "cup", "main", "metal");
      if (!s) return;
      strap(c, "strap", "metal", s->st, s->gap, 0.06);
      // a hard life loses a strap
      if (!c.torn()) strap(c, "strap", "metal", s->st, s->gap, 0.024);
      turned(c.m("main"), s->floor, s->top, {{0.017, 0}, {0.0185, 0.07}, {0.021, 0.45}, {0.028, 0.78}, {0.036, 0.86}, {0.03, 0.9}, {0.04, 0.95}, {0.042, 1}}, s->lower, 12);
      turned(c.m("metal"), s->floor.clone().setY(-0.0005), s->floor.clone().setY(0.03), {{0.0195, 0}, {0.0205, 1}}, s->lower, 10);
    },
  });

  registerPart({
    .id = "scrapleg",
    .slot = "falseleg",
    .filed = filed("wasteland"),
    .label = "Scrap leg",
    .about = "A length of pipe bolted to a block of tyre tread, in a cup cut from a tyre and taped on; wasteland survivors.",
    .walks = List<Str>{},
    .tags = {"peg"},
    .channels = {
      {"main", {.label = "Pipe", .color = "#7b6a58", .kind = "metal"}},
      {"cup", {.label = "Cup", .color = "#2b2a28", .kind = "rubber"}},
      {"tape", {.label = "Tape", .color = "#b9b29c", .kind = "cloth"}},
      {"foot", {.label = "Tread", .color = "#222120", .kind = "rubber"}},
    },
    .build = [](Ctx& c) {
      const auto s = legSite(c, "cup", "main", "main");
      if (!s) return;
      const Stump& st = s->st;
      const double L = abs(st.tube->length);
      for (const double back : c.ragged() ? List<double>{0.05} : List<double>{0.062, 0.03}) band(c, "tape", *st.tube, st.t - (back + 0.011) / L, st.t - (back - 0.011) / L, s->gap + 0.001, 0.002);
      const Vec3 base(s->floor.x, 0.035, s->floor.z);
      rod(c.m("main"), base, s->top, 0.017, s->lower, 8);
      // a brace welded on, and the bolt through the block
      rod(c.m("main"), base + Vec3(0, 0.02, 0.035), s->top.clone().lerp(base, 0.45), 0.008, s->lower, 6);
      cyl(c.m("main"), Mat4().makeRotationZ(PI / 2).setPosition(base.x, 0.03, base.z), 0.008, 0.008, 0.09, s->lower, 8);
      block(c.m("foot"), Mat4(), {s->floor.x, 0.02, s->floor.z + 0.008}, {0.036, 0.02, 0.05}, s->lower, {.k = 0.86});
    },
  });

  registerPart({
    .id = "pylon",
    .slot = "falseleg",
    .filed = filed("modern"),
    .label = "Prosthetic leg",
    .about = "A moulded socket on a steel pylon with a rubber foot that rolls from heel to toe; anyone today.",
    .walks = List<Str>{},
    .tags = {"foot"},
    .channels = {
      {"main", {.label = "Socket", .color = "#d8cfc0", .kind = "plastic"}},
      {"metal", {.label = "Pylon", .color = "#aeb4ba", .kind = "metal"}},
      {"foot", {.label = "Foot", .color = "#3a3a3d", .kind = "rubber"}},
    },
    .build = [](Ctx& c) {
      const auto s = legSite(c, "main", "metal", "metal");
      if (!s) return;
      const Stump& st = s->st;
      band(c, "metal", *st.tube, st.t - 0.012 / abs(st.tube->length), st.t, s->gap + 0.001, 0.0025);
      turned(c.m("metal"), s->ankle.clone().setY(s->ankle.y - 0.02), s->top, {{0.025, 0}, {0.025, 0.07}, {0.0135, 0.1}, {0.0135, 0.88}, {0.021, 0.9}, {0.024, 1}}, s->lower, 10);
      ball(c.m("metal"), Mat4().makeScale(0.028, 0.024, 0.03).setPosition(s->ankle), s->foot, {.rows = 6, .cols = 10});
      footShell(c, "foot", st.side, 0.002);
    },
  });

  registerPart({
    .id = "blade",
    .slot = "falseleg",
    .filed = filed("modern scifi"),
    .label = "Running blade",
    .about = "A sprung carbon blade, curved like a C, under a dark socket; runners, and anyone who likes the look.",
    .walks = List<Str>{},
    .tags = {"blade"},
    .channels = {
      {"main", {.label = "Socket", .color = "#2a2c30", .kind = "plastic"}},
      {"blade", {.label = "Blade", .color = "#3c4149", .kind = "plastic"}},
      {"sole", {.label = "Sole", .color = "#d9482b", .kind = "rubber"}},
      {"metal", {.label = "Fittings", .color = "#aeb4ba", .kind = "metal"}},
    },
    .build = [](Ctx& c) {
      const auto s = legSite(c, "main", "metal", "metal");
      if (!s) return;
      const double x = s->floor.x, z = s->floor.z;
      const auto at = [&](double y, double dz) { return Vec3(x, y, z + dz); };
      const Vec3 top = s->top;
      // down the back of where the calf was, forward under the ankle, and up at the toe: it stands under the ankle, so a shin that leans does not dig the toe in
      curved(c.m("blade"), {top, at(top.y - 0.05, -0.03), at(s->ankle.y + 0.15, -0.062), at(0.08, -0.05), at(0.022, -0.022), at(0.0085, 0.012), at(0.03, 0.07)}, Girth(0.029, 0.0045), s->lower, 30);
      cyl(c.m("metal"), Mat4().setPosition(top.clone().setY(top.y - 0.012)), 0.024, 0.02, 0.034, s->lower, 10);
      block(c.m("sole"), Mat4(), {x, 0.0035, z + 0.008}, {0.03, 0.0035, 0.03}, s->lower);
    },
  });

  registerPart({
    .id = "cyberleg",
    .slot = "falseleg",
    .filed = filed("scifi"),
    .label = "Cybernetic leg",
    .about = "A machine leg in the shape of the one it replaces: plates over dark joints, a lit seam down the shin; spacers, soldiers, anyone who can pay.",
    .walks = List<Str>{},
    .tags = {"foot"},
    .channels = {
      {"main", {.label = "Plates", .color = "#c9ced6", .kind = "metal"}},
      {"joint", {.label = "Joints", .color = "#26282d", .kind = "rubber"}},
      {"glow", GLOW},
    },
    .build = [](Ctx& c) {
      const Stump* st = c.stump("leg");
      if (!st) return;
      c.whole();
      const Tube& leg = *st->tube;
      const double L = abs(leg.length);
      const double gap = legGap(c, st->at == "shin") + 0.005;
      const char* lit = c.torn() && c.rand(3) < 0.7 ? "joint" : "glow";
      socket(c, "main", *st, gap, 0.05);
      band(c, lit, leg, st->t - 0.03 / L, st->t - 0.018 / L, gap + 0.001, 0.002);
      // the leg itself, dark, and plates over it
      c.loft("joint", leg, {.from = st->t, .to = leg.m("ankle"), .rows = 30, .cols = 16});
      footShell(c, "joint", st->side, 0.0005);
      const auto plate = [&](double from, double to, double mid, double half, int cols = 12) { c.loft("main", leg, {.from = from, .to = to, .rows = 30, .cols = cols, .theta = V2{mid - half, mid + half}, .offset = 0.007, .lipStart = 0.005, .lipEnd = 0.005}); };
      const double shin = max(st->t + 0.02 / L, leg.m("knee", 0.06));
      plate(shin, leg.m("ankle", -0.06), FRONT, 105 * DEG);
      if (!c.torn()) plate(leg.m("knee", 0.08), leg.m("calf", 0.11), BACK, 62 * DEG, 8);
      ridge(c, lit, leg, shin + 0.03 / L, leg.m("ankle", -0.09), FRONT, 0.09, 0.0075, 0.0025);
      if (st->at == "thigh") {
        c.loft("main", leg, {.from = st->t + 0.02 / L, .to = leg.m("knee", -0.06), .rows = 30, .cols = 16, .offset = 0.007, .lipStart = 0.005, .lipEnd = 0.005});
        Vec3 knee, n;
        leg.surf(leg.m("knee"), FRONT, knee, n);
        ball(c.m("main"), Mat4().makeScale(0.04, 0.045, 0.02).setPosition(knee), c.rigid(st->side == Side::L ? LeftLowerLeg : RightLowerLeg), {.rows = 6, .cols = 10});
      }
      // the foot, plated on its own bones, with the ankle left dark
      const Tube& foot = c.tube("foot", st->side);
      c.loft("main", foot, {.from = foot.m("arch", -0.01), .to = 1, .rows = 26, .cols = 20, .offset = 0.005, .lipStart = 0.004, .warp = [](Vec3& p) { onFloor(p); }});
      c.loft("main", foot, {.from = 0, .to = foot.m("ankle", -0.03), .rows = 26, .cols = 20, .offset = 0.005, .lipEnd = 0.004, .warp = [](Vec3& p) { onFloor(p); }});
    },
  });
}

// ---- hands ------------------------------------------------------------------------------

struct HandSite {
  const Stump& st;
  double sgn, gap;
  /** The wrist joint, and the scale of this hand against the reference one. */
  Vec3 wrist;
  double hd;
  /** Stiff on the hand bone, and on the forearm. */
  Skin hand, fore;
  /** A point of the hand, from the wrist: out along it, up off its back, forward to the thumb's side (life-size metres). */
  Vec3 at(double out, double up, double fwd = 0) const { return Vec3(wrist.x + out * sgn * hd, wrist.y + up * hd, wrist.z + fwd * hd); }
};

/** The cup of a false hand. With the arm gone half way up the forearm, `bar` draws a bar on to where the wrist was. */
Opt<HandSite> handSite(Ctx& c, const Str& cup, const char* bar) {
  const Stump* st = c.stump("hand");
  if (!st) return {};
  c.whole();
  const bool left = st->side == Side::L;
  const double gap = armGap(c, true) + 0.004;
  const Vec3 top = socket(c, cup, *st, gap, st->at == "wrist" ? 0.055 : 0.07, 0.003).addScaledVector(st->dir, -0.008);
  const HandSite s{*st, st->sgn, gap, c.J(left ? LeftHand : RightHand), c.d.handLen / 0.172, c.rigid(left ? LeftHand : RightHand), c.rigid(left ? LeftLowerArm : RightLowerArm)};
  if (st->at == "forearm" && bar) rod(c.m(bar), top, s.at(0.004, 0), 0.015, s.fore);
  return s;
}

/** A hook bent round the grip point from the wrist, in the plane the fingers would close in: a handle held there lies in its bend. */
List<Vec3> hookCurve(const HandSite& s, double dz = 0, double R = 0.036, double to = -170) {
  List<Vec3> pts{s.at(0.006, 0, dz), s.at(0.04, 0.004, dz)};
  for (double a = 105; a >= to; a -= 25) pts.push_back(s.at(GRIP_AT[0] + R * cos(a * DEG), GRIP_AT[1] + R * sin(a * DEG), dz));
  return pts;
}

/** A hand in the shape of the one that is gone: the palm and the five fingers, puffed out by `grow`. `stiff`: carved in one piece, on the hand bone alone. */
void handShell(Ctx& c, const Str& channel, const HandSite& s, double grow, bool stiff = false) {
  Sink& sink = c.m(channel);
  const int from = sink.count();
  c.loft(channel, c.tube("hand", s.st.side), {.rows = 150, .cols = 28, .offset = grow});
  body::thumb(c, channel, s.sgn, grow);
  body::fingers(c, channel, s.sgn, grow);
  if (!stiff) return;
  const int bone = s.st.side == Side::L ? LeftHand : RightHand;
  for (int v = from; v < sink.count(); v++)
    for (int k = 0; k < 4; k++) {
      sink.si[v * 4 + k] = k ? 0 : bone;
      sink.sw[v * 4 + k] = k ? 0 : 1;
    }
}

/** Thinner from `at` of the way on, by `by` of itself at the end. */
double drawnOut(double f, double at, double by) { return f < at ? 1 : 1 - by * ((f - at) / (1 - at)); }

void bringHands() {
  registerPart({
    .id = "hook",
    .slot = "falsehand",
    .filed = filed("ancient medieval-machine wasteland"),
    .label = "Hook",
    .about = "An iron hook on a boss, in a leather cup strapped to the forearm; sailors, pirates, old soldiers.",
    .walks = List<Str>{},
    .tags = {"hook"},
    .channels = {
      {"main", {.label = "Hook", .color = "#7d7b78", .kind = "metal"}},
      {"cup", {.label = "Cup", .color = "#4a3220", .kind = "leather"}},
      {"strap", {.label = "Strap", .color = "#2e2018", .kind = "leather"}},
    },
    .build = [](Ctx& c) {
      const auto s = handSite(c, "cup", "main");
      if (!s) return;
      const double hd = s->hd;
      strap(c, "strap", "main", s->st, s->gap, 0.035, 0.013);
      turned(c.m("main"), s->at(-0.026, 0), s->at(0.012, 0), {{0.027 * hd, 0}, {0.029 * hd, 0.5}, {0.02 * hd, 1}}, s->fore, 12);
      curved(c.m("main"), hookCurve(*s), [=](double f) { return 0.0072 * hd * (f < 0.8 ? 1 : 1 - 0.8 * ((f - 0.8) / 0.2)); }, s->hand, 30, Z);
    },
  });

  registerPart({
    .id = "splithook",
    .slot = "falsehand",
    .filed = filed("modern scifi"),
    .label = "Split hook",
    .about = "Two steel fingers that open and close against a rubber band, on a moulded cuff; working people today.",
    .walks = List<Str>{},
    .tags = {"hook"},
    .channels = {
      {"main", {.label = "Cuff", .color = "#d8cfc0", .kind = "plastic"}},
      {"metal", {.label = "Hooks", .color = "#aeb4ba", .kind = "metal"}},
      {"rubber", {.label = "Band", .color = "#8a5a3a", .kind = "rubber"}},
    },
    .build = [](Ctx& c) {
      const auto s = handSite(c, "main", "metal");
      if (!s) return;
      const double hd = s->hd;
      turned(c.m("metal"), s->at(-0.026, 0), s->at(0.014, 0), {{0.026 * hd, 0}, {0.026 * hd, 0.6}, {0.017 * hd, 1}}, s->fore, 12);
      for (const double dz : {-0.009, 0.009}) curved(c.m("metal"), hookCurve(*s, dz, 0.032, -120), [=](double f) { return 0.0056 * hd * (f < 0.85 ? 1 : 1 - 0.6 * ((f - 0.85) / 0.15)); }, s->hand, 26, Z, 6);
      cyl(c.m("rubber"), Mat4().makeRotationZ(PI / 2).setPosition(s->at(0.034, 0.003)), 0.0105 * hd, 0.0105 * hd, 0.012, s->hand, 8);
    },
  });

  registerPart({
    .id = "woodhand",
    .slot = "falsehand",
    .filed = filed("prehistoric ancient medieval-machine"),
    .label = "Carved hand",
    .about = "A hand carved from one piece of wood, fingers and all, in a leather cup; it holds nothing, but fills a glove or a sleeve.",
    .walks = List<Str>{},
    .tags = {"stiff"},
    .channels = {
      {"main", {.label = "Wood", .color = "#8a5a32", .kind = "leather"}},
      {"cup", {.label = "Cup", .color = "#4a3220", .kind = "leather"}},
      {"metal", {.label = "Studs", .color = "#7d7b78", .kind = "metal"}},
    },
    .build = [](Ctx& c) {
      const auto s = handSite(c, "cup", "main");
      if (!s) return;
      strap(c, "cup", "metal", s->st, s->gap, 0.03, 0.012);
      handShell(c, "main", *s, 0.0008, true);
    },
  });

  registerPart({
    .id = "ironhand",
    .slot = "falsehand",
    .filed = filed("medieval renaissance wasteland"),
    .label = "Iron hand",
    .about = "A hand of riveted iron plates with jointed fingers that close on a hilt, on a leather cuff; a knight or a mercenary who kept fighting.",
    .walks = List<Str>{},
    .tags = {"grips"},
    .channels = {
      {"main", {.label = "Plates", .color = "#8d8f94", .kind = "metal"}},
      {"cup", {.label = "Cuff", .color = "#4a3220", .kind = "leather"}},
      {"trim", {.label = "Rivets", .color = "#b79a54", .kind = "metal"}},
    },
    .build = [](Ctx& c) {
      const auto s = handSite(c, "cup", "main");
      if (!s) return;
      const Stump& st = s->st;
      const Tube& arm = *st.tube;
      const double L = abs(arm.length);
      band(c, "main", arm, st.t - 0.02 / L, st.t, s->gap + 0.001, 0.004);
      rivets(c, "trim", arm, st.t - 0.01 / L, {0, 1.05, 2.1, 3.14, 4.19, 5.24}, s->gap + 0.005, 0.004);
      handShell(c, "main", *s, 0.003);
      // a rivet on each knuckle
      for (const double dz : {-0.03, -0.01, 0.011, 0.031}) ball(c.m("trim"), Mat4().makeScale(0.0045, 0.003, 0.0045).setPosition(s->at(0.09, 0.0155, dz)), s->hand, {.rows = 3, .cols = 6});
    },
  });

  registerPart({
    .id = "prosthand",
    .slot = "falsehand",
    .filed = filed("modern"),
    .label = "Prosthetic hand",
    .about = "A powered hand in a smooth glove, its fingers opening and closing, on a pale moulded cuff; anyone today.",
    .walks = List<Str>{},
    .tags = {"grips"},
    .channels = {
      {"main", {.label = "Hand", .color = "#cfa98c", .kind = "plastic"}},
      {"cuff", {.label = "Cuff", .color = "#e9e6df", .kind = "plastic"}},
      {"metal", {.label = "Wrist", .color = "#aeb4ba", .kind = "metal"}},
    },
    .build = [](Ctx& c) {
      const auto s = handSite(c, "cuff", nullptr);
      if (!s) return;
      const Stump& st = s->st;
      const Tube& arm = *st.tube;
      const bool high = st.at == "forearm";
      if (high) c.loft("cuff", arm, {.from = st.t, .to = arm.m("wrist", -0.012), .rows = 30, .cols = 16, .offset = 0.002});
      band(c, "metal", arm, arm.m("wrist", -0.022), arm.m("wrist", -0.008), high ? 0.003 : s->gap + 0.001, 0.003);
      handShell(c, "main", *s, 0.0006);
    },
  });

  registerPart({
    .id = "cyberhand",
    .slot = "falsehand",
    .filed = filed("scifi"),
    .label = "Cybernetic hand",
    .about = "A machine hand: plated fingers on dark joints, a plate over the back with a light in it; spacers, soldiers, anyone who can pay.",
    .walks = List<Str>{},
    .tags = {"grips"},
    .channels = {
      {"main", {.label = "Plates", .color = "#c9ced6", .kind = "metal"}},
      {"joint", {.label = "Joints", .color = "#26282d", .kind = "rubber"}},
      {"glow", GLOW},
    },
    .build = [](Ctx& c) {
      const auto s = handSite(c, "main", nullptr);
      if (!s) return;
      const Stump& st = s->st;
      const Tube& arm = *st.tube;
      const double hd = s->hd;
      const bool high = st.at == "forearm";
      const char* lit = c.torn() && c.rand(3) < 0.7 ? "joint" : "glow";
      if (high) {
        c.loft("joint", arm, {.from = st.t, .to = arm.m("wrist", -0.008), .rows = 30, .cols = 16, .offset = 0.001});
        c.loft("main", arm, {.from = st.t + 0.02 / abs(arm.length), .to = arm.m("wrist", -0.035), .rows = 30, .cols = 12, .theta = V2{FRONT - 2, FRONT + 2}, .offset = 0.006, .lipStart = 0.004, .lipEnd = 0.004});
      }
      band(c, lit, arm, arm.m("wrist", -0.02), arm.m("wrist", -0.01), high ? 0.002 : s->gap + 0.001, 0.002);
      // the palm dark, the fingers plated, and a plate over the back of the hand
      c.loft("joint", c.tube("hand", st.side), {.rows = 150, .cols = 28, .offset = 0.001});
      body::thumb(c, "main", s->sgn, 0.0014);
      body::fingers(c, "main", s->sgn, 0.0014);
      ball(c.m("main"), Mat4().makeScale(0.036 * hd, 0.007 * hd, 0.034 * hd).setPosition(s->at(0.05, 0.0125, 0.002)), s->hand, {.rows = 6, .cols = 10, .warp = [](Vec3& p) { p.multiplyScalar(1 / max(abs(p.x), abs(p.z), 0.78)); }});
      ball(c.m(lit), Mat4().makeScale(0.011 * hd, 0.004 * hd, 0.011 * hd).setPosition(s->at(0.05, 0.0185, 0.002)), s->hand, {.rows = 4, .cols = 8});
    },
  });
}

// ---- something to lean on ---------------------------------------------------------------

/** The hand a walking aid is in (`aidHand`), and the frame it is drawn in (`aidFrame`: a part with the tag `staff` is held on its shaft). */
struct AidSite {
  AidFrame f;
  /** Stiff in the hand that has it. */
  Skin hand;
  /** The scale of that hand. */
  double hd;
  /** How far under the grip point the floor is in `Idle`: where a tip stands. */
  double reach;
  /** From the grip point, as the hand stands in `Idle`: `down` metres to the floor, `in` towards the body, `fwd` along the handle, forward. */
  Vec3 at(double down, double in = 0, double fwd = 0) const { return f.grip.clone().addScaledVector(f.down, down).addScaledVector(f.inward, in).addScaledVector(f.fwd, fwd); }
  /** The place under the arm, where a crutch's rest goes. */
  Vec3 armpit() const { return f.shoulder.clone().addScaledVector(f.down, 0.1).addScaledVector(f.inward, 0.05); }
};

AidSite aidSite(Ctx& c) {
  c.whole();
  Missing gone;
  if (const Stump* st = c.stump("leg")) gone.leg = st->side;
  if (const Stump* st = c.stump("hand")) gone.hand = st->side;
  const Side side = aidHand(gone, c.part ? c.part->tags : List<Str>{}, c.mirrored);
  const AidFrame f = aidFrame(c.rig, side, c.part && c.part->tagged("staff"));
  return {f, c.rigid(side == Side::L ? LeftHand : RightHand), f.hd, f.reach};
}

void bringAids() {
  registerPart({
    .id = "cane",
    .slot = "aid",
    .label = "Cane",
    .about = "A walking cane with a curved handle, a collar and a tipped foot, in the hand away from a bad leg; the old, the lame, a gentleman.",
    .walks = List<Str>{},
    .tags = {"cane"},
    .channels = {
      {"main", {.label = "Shaft", .color = "#4a2f1c", .kind = "leather"}},
      {"handle", {.label = "Handle", .color = "#2a1c14", .kind = "leather"}},
      {"trim", {.label = "Collar & tip", .color = "#b79a54", .kind = "metal"}},
    },
    .build = [](Ctx& c) {
      const AidSite s = aidSite(c);
      curved(c.m("handle"), {s.at(0.02, 0, -0.066), s.at(0.004, 0, -0.045), s.at(0, 0, 0), s.at(0.002, 0, 0.045), s.at(0.012, 0, 0.068)}, 0.0135 * s.hd, s.hand, 16);
      turned(c.m("main"), s.at(0.006), s.at(s.reach - 0.02), {{0.0115, 0}, {0.0115, 0.1}, {0.0088, 1}}, s.hand, 10);
      turned(c.m("trim"), s.at(0.03), s.at(0.05), {{0.0128, 0}, {0.0128, 1}}, s.hand, 10);
      turned(c.m("trim"), s.at(s.reach - 0.035), s.at(s.reach), {{0.0098, 0}, {0.0105, 1}}, s.hand, 10);
    },
  });

  registerPart({
    .id = "stick",
    .slot = "aid",
    .filed = filed("prehistoric ancient medieval-machine wasteland"),
    .label = "Walking staff",
    .about = "A rough staff to its keeper's brow, held on the shaft: a burl at its head, a binding where the hand has it, an iron foot; an elder, a wanderer, a pilgrim.",
    .walks = List<Str>{},
    .tags = {"staff"},
    .channels = {
      {"main", {.label = "Wood", .color = "#6b4a2b", .kind = "leather"}},
      {"wrap", {.label = "Binding", .color = "#33261c", .kind = "leather"}},
      {"trim", {.label = "Foot", .color = "#6f6a60", .kind = "metal"}},
    },
    .build = [](Ctx& c) {
      const AidSite s = aidSite(c);
      const double hd = s.hd, top = 0.42 * (s.reach / 1.09), g = top / (top + s.reach);
      // a branch, a little crooked, thinned where the hand has worn it: through the fist and down to its foot
      const auto thick = [=](double f) { return (f < g ? 0.019 - 0.0045 * (f / g) : 0.0145 + 0.002 * sin(PI * min(1, (f - g) / 0.3)) - 0.0025 * ((f - g) / (1 - g))) * hd; };
      curved(c.m("main"), {s.at(-top, 0.014, -0.012), s.at(-top * 0.5, -0.009, 0.01), s.at(-0.09), s.at(0.09), s.at(s.reach * 0.55, 0.009, -0.008), s.at(s.reach - 0.03)}, thick, s.hand, 32);
      ball(c.m("main"), Mat4().makeScale(0.03 * hd, 0.036 * hd, 0.031 * hd).setPosition(s.at(-top - 0.012, 0.016, -0.014)), s.hand, {.rows = 6, .cols = 8, .warp = [](Vec3& p) { p.multiplyScalar(1 + 0.16 * sin(5 * p.x + 2) * sin(4 * p.y)); }});
      // the binding is gone from one that has seen too much
      if (!c.torn()) turned(c.m("wrap"), s.at(-0.072), s.at(c.ragged() ? 0.04 : 0.068), {{0.0152 * hd, 0}, {0.0166 * hd, 0.08}, {0.0166 * hd, 0.92}, {0.0152 * hd, 1}}, s.hand, 10);
      turned(c.m("trim"), s.at(s.reach - 0.07), s.at(s.reach), {{0.0145, 0}, {0.0152, 0.15}, {0.0152, 0.7}, {0.0105, 1}}, s.hand, 10);
    },
  });

  registerPart({
    .id = "crook",
    .slot = "aid",
    .filed = filed("ancient medieval-steam"),
    .label = "Shepherd's crook",
    .about = "A shepherd's crook, taller than its keeper: a long straight shaft held below the head, a horn hook turned forward at the top, a collar under it and an iron foot.",
    .walks = List<Str>{},
    .tags = {"staff"},
    .channels = {
      {"main", {.label = "Shaft", .color = "#7a5a36", .kind = "leather"}},
      {"hook", {.label = "Crook", .color = "#d6c8a2", .kind = "leather"}},
      {"trim", {.label = "Collar & foot", .color = "#8b8372", .kind = "metal"}},
    },
    .build = [](Ctx& c) {
      const AidSite s = aidSite(c);
      const double hd = s.hd, top = 0.5 * (s.reach / 1.09), r = 0.066, g = top / (top + s.reach);
      turned(c.m("main"), s.at(-top), s.at(s.reach - 0.03), {{0.0152 * hd, 0}, {0.0146 * hd, g}, {0.0125 * hd, 1}}, s.hand, 10);
      // the crook: up out of the collar, round forward and down, its end turned out again (swept square to the plane it bends in)
      List<Vec3> bend{s.at(-top + 0.012), s.at(-top - 0.02)};
      for (const double a : {180, 140, 100, 60, 20, -20, -55}) bend.push_back(s.at(-top - 0.05 - r * sin(a * DEG), 0, r + r * cos(a * DEG)));
      bend.push_back(s.at(-top - 0.05 + r * 1.02, 0, r * 2.02));
      bend.push_back(s.at(-top - 0.05 + r * 0.98, 0, r * 2.45));
      curved(c.m("hook"), bend, [=](double f) { return (0.0148 - 0.0055 * f * f) * hd; }, s.hand, 36, s.at(0, 1).sub(s.f.grip).normalize());
      turned(c.m("trim"), s.at(-top - 0.012), s.at(-top + 0.03), {{0.0172 * hd, 0}, {0.0182 * hd, 0.3}, {0.0172 * hd, 1}}, s.hand, 10);
      turned(c.m("trim"), s.at(s.reach - 0.06), s.at(s.reach), {{0.0135, 0}, {0.0142, 0.15}, {0.0142, 0.7}, {0.01, 1}}, s.hand, 10);
    },
  });

  registerPart({
    .id = "crutch",
    .slot = "aid",
    .filed = filed("prehistoric ancient medieval-machine wasteland"),
    .label = "Crutch",
    .about = "A wooden crutch: two rails from a padded rest under the arm, a grip between them, one leg to the ground; on the side of a missing or a bad leg.",
    .walks = List<Str>{},
    .tags = {"crutch"},
    .channels = {
      {"main", {.label = "Wood", .color = "#8a5a32", .kind = "leather"}},
      {"pad", {.label = "Padding", .color = "#6e2f26", .kind = "cloth"}},
      {"tip", {.label = "Tip", .color = "#2b2a28", .kind = "rubber"}},
    },
    .build = [](Ctx& c) {
      const AidSite s = aidSite(c);
      const double join = 0.2;
      const auto rest = [&](double fwd) { return s.armpit().add(s.at(0, 0, fwd).sub(s.f.grip)); };
      for (const double z : {-1, 1}) curved(c.m("main"), {rest(0.056 * z), rest(0.056 * z).lerp(s.at(0, 0, 0.052 * z), 0.5), s.at(0, 0, 0.05 * z), s.at(join * 0.6, 0, 0.034 * z), s.at(join, 0, 0.011 * z)}, 0.0105, s.hand, 20, X, 6);
      rod(c.m("main"), s.at(0, 0, -0.054), s.at(0, 0, 0.054), 0.0135 * s.hd, s.hand);
      turned(c.m("main"), s.at(join - 0.05), s.at(s.reach - 0.02), {{0.016, 0}, {0.016, 0.12}, {0.0125, 1}}, s.hand, 10);
      turned(c.m("tip"), s.at(s.reach - 0.04), s.at(s.reach), {{0.015, 0}, {0.018, 1}}, s.hand, 10);
      // the rest under the arm, wrapped; the wrapping is gone from one that has seen too much
      rod(c.m("main"), rest(-0.072), rest(0.072), 0.014, s.hand);
      if (!c.torn()) turned(c.m("pad"), rest(-0.062), rest(0.062), {{0.017, 0}, {0.021, 0.2}, {0.021, 0.8}, {0.017, 1}}, s.hand, 10);
    },
  });

  registerPart({
    .id = "elbowcrutch",
    .slot = "aid",
    .filed = filed("modern scifi"),
    .label = "Elbow crutch",
    .about = "A light metal crutch with a moulded grip and a cuff round the forearm; on the side of a missing or a bad leg.",
    .walks = List<Str>{},
    .tags = {"crutch"},
    .channels = {
      {"main", {.label = "Tube", .color = "#b9bec4", .kind = "metal"}},
      {"grip", {.label = "Grip", .color = "#2b2d31", .kind = "rubber"}},
      {"cuff", {.label = "Cuff", .color = "#3a4a66", .kind = "plastic"}},
    },
    .build = [](Ctx& c) {
      const AidSite s = aidSite(c);
      const double hd = s.hd;
      // the tube stands behind the hand, the grip sticks forward out of it, and the cuff round the forearm is open to the front
      const double back = -0.058, r = 0.052 * hd;
      // (on the forearm's own line, 0.2 from the grip point towards the elbow, and the two axes across it: forward and to the palm's side)
      const Vec3 mid(s.f.grip.x - 0.2 * s.f.sgn, s.f.wrist.y, s.f.wrist.z);
      const Vec3 u = Vec3(0, s.f.fwd.y, s.f.fwd.z).normalize(), v = Vec3().crossVectors(X, u);
      const auto on = [&](double a) { return mid.clone().addScaledVector(u, r * cos(a * DEG)).addScaledVector(v, r * sin(a * DEG)); };
      turned(c.m("grip"), s.at(0, 0, back + 0.008), s.at(0, 0, 0.062), {{0.0125 * hd, 0}, {0.0145 * hd, 0.3}, {0.014 * hd, 0.9}, {0.016 * hd, 1}}, s.hand, 10);
      curved(c.m("main"), {on(180), on(180).lerp(s.at(0, 0, back), 0.55).addScaledVector(u, -0.012), s.at(0, 0, back), s.at(0.08, 0, back + 0.004), s.at(s.reach - 0.02, 0, back + 0.03)}, 0.0105, s.hand, 24);
      turned(c.m("grip"), s.at(s.reach - 0.045, 0, back + 0.03), s.at(s.reach, 0, back + 0.03), {{0.0125, 0}, {0.019, 1}}, s.hand, 10);
      List<Vec3> ring;
      for (int a = 35; a <= 325; a += 29) ring.push_back(on(a));
      curved(c.m("cuff"), ring, Girth(0.022, 0.0042), s.hand, 28, X, 6);
    },
  });
}

}  // namespace
}  // namespace fx::parts

namespace fx {
void bring_parts_limbs() {
  parts::bringLegs();
  parts::bringHands();
  parts::bringAids();
}
}  // namespace fx
