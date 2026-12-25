#include "marks.h"

#include "../body/body.h"
#include "../core/builder.h"

namespace fx::parts {

using body::skinForm;

List<V2> bare(Ctx& c, TubeName tube, double lo, double hi) {
  const std::string_view name = TUBE_NAMES[int(tube)];
  List<V2> out{{lo, hi}};
  for (const Cover& cv : c.under()) {
    if (cv.tube != name) continue;
    List<V2> left;
    for (const auto& [a, b] : out) {
      if (cv.to <= a || cv.from >= b) {
        left.push_back({a, b});
        continue;
      }
      if (cv.from > a) left.push_back({a, cv.from});
      if (cv.to < b) left.push_back({cv.to, b});
    }
    out = left;
  }
  return out;
}

void skinLines(Ctx& c, const Str& channel, TubeName tube, const List<Stroke>& list, double width) {
  const std::string_view name = TUBE_NAMES[int(tube)];
  const Tube& tb = c.t[tube];
  const auto form = skinForm(c, tube);
  const auto line = [&](double t0, double t1, double a0, double a1, bool ring) {
    // (short runs: the line keeps to a round limb and to the swell of a muscle)
    const int n = ring ? (tube == TubeName::torso ? 44 : 28) : max(6, toInt(round((abs(t1 - t0) * tb.length + abs(a1 - a0) * 0.06) / 0.008)));
    List<Vec3> pts;
    List<Skin> skins;
    for (int i = 0; i < n + (ring ? 0 : 1); i++) {
      const double t = lerp(t0, t1, double(i) / n), th = lerp(a0, a1, double(i) / n);
      Vec3 p, nor;
      tb.surf(t, th, p, nor);
      form(p, th, t);
      pts.push_back(p.addScaledVector(nor, ON_SKIN));
      skins.push_back(skinAt(tb, t));
    }
    sweep(c.m(channel), pts, width, [&](const Vec3&, double f) { return skins[min(int(skins.size()) - 1, toInt(round(f * n)))]; }, {.closed = ring, .cols = 4, .caps = !ring});
  };
  for (const auto& [t0, t1, a0, a1] : list) {
    const double lo = min(t0, t1), hi = max(t0, t1);
    if (hi - lo < 1e-6) {
      bool covered = false;
      for (const Cover& cv : c.under()) covered = covered || (cv.tube == name && cv.from < lo + 1e-4 && cv.to > lo - 1e-4);
      if (!covered) line(t0, t1, a0, a1, abs(abs(a1 - a0) - TAU) < 1e-6);
      continue;
    }
    for (const auto& [a, b] : bare(c, tube, lo, hi)) {
      if (b - a < 0.012) continue;
      const double f0 = (a - t0) / (t1 - t0), f1 = (b - t0) / (t1 - t0);
      line(lerp(t0, t1, f0), lerp(t0, t1, f1), lerp(a0, a1, f0), lerp(a0, a1, f1), false);
    }
  }
}

void skinPatch(Ctx& c, const Str& channel, TubeName tube, const Of<double(double theta)>& from, const Of<double(double theta)>& to, const V2& theta, double cols) {
  const std::string_view name = TUBE_NAMES[int(tube)];
  const Tube* tb = &c.t[tube];
  const auto form = skinForm(c, tube);
  const double lo = min(from(theta[0]), from(theta[1])), hi = max(to(theta[0]), to(theta[1]));
  for (const Cover& cv : c.under())
    if (cv.tube == name && cv.from < hi && cv.to > lo) return;
  // (each point is put on the skin as the body has it, and then a hair over it; rows close enough to keep to a kneecap)
  c.loft(channel, *tb, {
    .from = from,
    .to = to,
    .cols = cols,
    .steps = max(3, min(18, toInt(round(((hi - lo) * tb->length) / 0.005)))),
    .theta = theta,
    .warp = [=](Vec3& p, double, double th, double t) {
      Vec3 q, n;
      tb->surf(t, th, q, n);
      form(q, th, t);
      p = q.addScaledVector(n, ON_SKIN + 0.0005);
    },
    .tear = false,
  });
}

namespace {

/** A ring round a tube at `t`. */
Stroke ring(double t) { return {t, t, 0, TAU}; }

}  // namespace

void seams(Ctx& c, const Str& channel) {
  const Tube &t = c.t.torso, &arm = c.t.armL, &leg = c.t.legL, &head = c.t.head;
  // the trunk: the breastbone, the belly plate, the collar, and where the hips take the legs
  skinLines(c, channel, TubeName::torso, {
    {t.m("collar", -0.04), t.m("waist", 0.02), FRONT, FRONT},
    ring(t.m("waist", 0.02)),
    ring(t.m("neckBase", -0.012)),
    {t.m("chest", 0.03), t.m("chest", 0.03), FRONT - 1.25, FRONT + 1.25},
    {t.m("collar", -0.03), t.m("hips", 0.06), BACK, BACK},
    {t.m("hips", 0.035), t.m("hips", -0.07), FRONT - 1.15, FRONT - 0.5},
    {t.m("hips", 0.035), t.m("hips", -0.07), FRONT + 1.15, FRONT + 0.5},
  });
  c.sides([&](Side side, double, SideBone) {
    const TubeName A = side == Side::L ? TubeName::armL : TubeName::armR, G = side == Side::L ? TubeName::legL : TubeName::legR;
    skinLines(c, channel, A, {ring(arm.m("shoulder", 0.045)), ring(arm.m("elbow", -0.022)), ring(arm.m("elbow", 0.026)), ring(arm.m("wrist", -0.022)), {arm.m("shoulder", 0.045), arm.m("elbow", -0.022), 90 * DEG, 90 * DEG}});
    skinLines(c, channel, G, {ring(leg.m("thigh", -0.06)), ring(leg.m("knee", -0.04)), ring(leg.m("knee", 0.045)), ring(leg.m("ankle", -0.05)), {leg.m("knee", 0.045), leg.m("ankle", -0.05), FRONT, FRONT}});
  });
  // the face plate: from under each eye down the cheek to the jaw, and a line across under the hair
  const double e = head.m("eyes"), m = head.m("mouth");
  for (const double s : {-1, 1}) skinLines(c, channel, TubeName::head, {{e - 0.016 / head.length, m - 0.03 / head.length, FRONT + s * 0.52, FRONT + s * 0.44}}, 0.0018);
}

namespace {

void bring() {
  registerPart({
    .id = "panels",
    .slot = "marks",
    .filed = filed("scifi"),
    .label = "Panel seams",
    .about = "The seams of a body that was made and not born: a line round every joint where one shell meets the next, one down the breastbone and one across the belly where the trunk opens, and on the face a line from under each eye down to the jaw. With a pale or a grey skin it is an android; the clothes hide most of it, as they are meant to.",
    .walks = {"labourer", "guard", "learned", "townsfolk", "performer", "rogue"},
    .channels = {{"main", {.label = "Seams", .color = "#2b3138", .kind = "plastic"}}},
    .build = [](Ctx& c) { seams(c, "main"); },
  });

  registerPart({
    .id = "joints",
    .slot = "marks",
    .filed = filed("scifi"),
    .label = "Exposed joints",
    .about = "A made body whose shells stop short of the joints: at the elbows, the wrists, the knees, the ankles and round the waist the dark ribbed sleeve of the workings shows between them, with every seam of the shells drawn as well. A cheaper android than the one with a whole skin, a labourer, a soldier, a thing nobody was meant to take for a person.",
    .walks = {"labourer", "guard", "rogue", "performer"},
    .channels = {{"main", {.label = "Seams", .color = "#2b3138", .kind = "plastic"}}, {"joint", {.label = "Joints", .color = "#3a4048", .kind = "rubber"}}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL, &leg = c.t.legL;
      seams(c, "main");
      // the sleeve at a joint, and two ribs round it
      const auto band = [&](TubeName tube, double a, double b, double cols) {
        skinPatch(c, "joint", tube, a, b, {0, TAU}, cols);
        skinLines(c, "main", tube, {ring(lerp(a, b, 0.34)), ring(lerp(a, b, 0.66))}, 0.0016);
      };
      band(TubeName::torso, t.m("waist", -0.028), t.m("waist", 0.02), 48);
      c.sides([&](Side side, double, SideBone) {
        const TubeName A = side == Side::L ? TubeName::armL : TubeName::armR, G = side == Side::L ? TubeName::legL : TubeName::legR;
        band(A, arm.m("elbow", -0.022), arm.m("elbow", 0.026), 20);
        band(A, arm.m("wrist", -0.04), arm.m("wrist", -0.022), 16);
        band(G, leg.m("knee", -0.04), leg.m("knee", 0.045), 28);
        band(G, leg.m("ankle", -0.075), leg.m("ankle", -0.05), 18);
      });
    },
  });

  registerPart({
    .id = "warpaint",
    .slot = "marks",
    .filed = filed("prehistoric ancient medieval renaissance wasteland"),
    .label = "War paint",
    .about = "Paint put on with two fingers before a fight or a feast: two bars across each cheek and one down the brow, two bands round each upper arm and two slashes over each side of the chest. Ochre, woad, soot or engine grease; what the clothes cover does not show.",
    .walks = {"guard", "rogue", "labourer", "performer", "traveller"},
    .channels = {{"main", {.label = "Paint", .color = "#a3262a", .kind = "cloth"}}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL, &head = c.t.head;
      const double H = head.length, L = t.length;
      const double e = head.m("eyes"), br = head.m("brow");
      for (const double s : {-1, 1}) {
        const auto cheek = [&](double a, double b) { return s > 0 ? V2{FRONT + a, FRONT + b} : V2{FRONT - b, FRONT - a}; };
        skinPatch(c, "main", TubeName::head, e - 0.034 / H, e - 0.022 / H, cheek(0.4, 0.86), 6);
        skinPatch(c, "main", TubeName::head, e - 0.054 / H, e - 0.042 / H, cheek(0.46, 0.8), 6);
        // the slashes lean down towards the breastbone
        const auto lean = [&](double y) { return [at = t.m("chest", y), L](double th) { return at + (0.045 / L) * abs(th - FRONT); }; };
        skinPatch(c, "main", TubeName::torso, lean(0.0), lean(0.02), cheek(0.2, 0.8), 8);
        skinPatch(c, "main", TubeName::torso, lean(-0.04), lean(-0.02), cheek(0.25, 0.7), 8);
      }
      skinPatch(c, "main", TubeName::head, br + 0.012 / H, br + 0.05 / H, {FRONT - 0.07, FRONT + 0.07}, 3);
      c.sides([&](Side side, double, SideBone) {
        for (const double x : {0.0, 0.036}) skinPatch(c, "main", side == Side::L ? TubeName::armL : TubeName::armR, arm.m("bicep", x - 0.011), arm.m("bicep", x + 0.011), {0, TAU}, 20);
      });
    },
  });
}

}  // namespace

}  // namespace fx::parts

namespace fx {
void bring_parts_marks() { parts::bring(); }
}  // namespace fx
