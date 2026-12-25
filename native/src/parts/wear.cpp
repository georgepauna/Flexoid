#include "wear.h"

#include "gear.h"

namespace fx::parts {

using wear::Gap;

/**
 * Wear and tear: the mends a hard life leaves on an outfit. Patches sewn on
 * with thread that does not match, rips stitched shut, tape wound round
 * whatever is coming apart. Like gear, each piece measures what is worn under
 * it. Where there is no cloth the same mends go on the skin (a plaster, a
 * stitched cut, a bandage); nothing is put on plate, or where strapped gear
 * already has the place.
 */

void ticks(Ctx& c, const Str& thread, const Tube& tube, const Gap& gap, const List<Stroke>& list) {
  strokes(c, thread, tube, [&](double th, double t) { return gap(th, t) + 0.0012; }, list, {.width = 0.0012, .taper = false, .n = 2});
}

void sewnPatch(Ctx& c, const Str& cloth, const Str& thread, const Tube& tube, double t, double theta, double w, double h, double r, const Gap& gap) {
  const double L = tube.length;
  const double t0 = t - h / 2 / L, t1 = t + h / 2 / L;
  const double a0 = theta - w / 2, a1 = theta + w / 2;
  patch(c, cloth, tube, t0, t1, a0, a1, [gap](double, double th, double tt) { return gap(th, tt); }, 0.0026, 4);
  const auto top = [&](double th, double tt) { return gap(th, tt) + 0.0022; };
  const double e = 0.0055 / L;
  const double ea = 0.0055 / r;
  List<Stroke> list;
  const int nw = max(3, toInt(round((w * r) / 0.013)));
  const int nh = max(3, toInt(round(h / 0.013)));
  // stitches straddle the edge, each a little askew
  for (int i = 0; i < nw; i++) {
    const double a = a0 + ((i + 0.5) / nw) * (a1 - a0);
    const double sk = (i % 2 ? 0.25 : -0.2) * ea;
    list.push_back({t0 - e, t0 + e * 0.7, a - sk, a + sk}), list.push_back({t1 - e * 0.7, t1 + e, a + sk, a - sk});
  }
  for (int i = 0; i < nh; i++) {
    const double tt = t0 + ((i + 0.5) / nh) * (t1 - t0);
    const double sk = (i % 2 ? 0.25 : -0.2) * e;
    list.push_back({tt - sk, tt + sk, a0 - ea, a0 + ea * 0.7}), list.push_back({tt + sk, tt - sk, a1 - ea * 0.7, a1 + ea});
  }
  ticks(c, thread, tube, top, list);
}

void mend(Ctx& c, const Str& tear, const Str& thread, const Tube& tube, double t0, double a0, double t1, double a1, double r, const Gap& gap) {
  const double L = tube.length;
  const double len = hyp((t1 - t0) * L, (a1 - a0) * r);
  strokes(c, tear, tube, [&](double th, double t) { return gap(th, t) + 0.0004; }, {{t0, t1, a0, a1}}, {.width = 0.0019, .taper = true});
  const int n = max(3, toInt(round(len / 0.012)));
  // across the tear: turn its direction a quarter
  const double ux = ((t1 - t0) * L) / len, ua = ((a1 - a0) * r) / len;
  List<Stroke> list;
  for (int i = 0; i < n; i++) {
    const double f = (i + 0.5) / n;
    const double t = t0 + (t1 - t0) * f, a = a0 + (a1 - a0) * f;
    const double s = 0.0062 * (i % 2 ? 1 : 0.8);
    const double lean = (i % 2 ? 0.3 : -0.25) * s;
    list.push_back({t + (-ua * s + ux * lean) / L, t + (ua * s + ux * lean) / L, a + (ux * s) / r, a - (ux * s) / r});
  }
  ticks(c, thread, tube, gap, list);
}

void taped(Ctx& c, const Str& channel, const Tube& tube, double t, double gap, int turns, double width) {
  const double L = tube.length;
  for (int i = 0; i < turns; i++) {
    const double tc = t + ((i - double(turns - 1) / 2) * width * 0.8) / L;
    gear::strap(c, channel, tube, tc - width / 2 / L, tc + width / 2 / L, gap + i * 0.0009, 0.0022);
  }
}

Unworn free(Ctx& c) {
  const PartDef* legs = c.wears("legs");
  return {.armsFree = !c.wears("arms"), .kneesFree = !legs || legs->id == "thighrig", .thighsFree = !legs || !(legs->id == "thighrig" || legs->id == "scavenger")};
}

Cloth cloth(Ctx& c) {
  const PartDef* top = c.wears("top");
  const bool armour = c.has("top", "armor");
  const bool plate = c.has("bottom", "armor");
  const Ease ease = topEase(c);
  const double tl = topLayer(c);
  const bool skirted = c.has("top", "skirted");
  const auto k = [](double g) -> Gap { return [=] { return g; }; };
  // gear already strapped to a limb has the place
  const auto [armsFree, kneesFree, thighsFree] = free(c);
  // sewn flat into cloth; on bare skin it has to clear the muscle
  const auto lie = [](double g) { return g > BARE ? g - 0.0012 : g; };
  Cloth out;
  if (!armour) out.torso = top && top->id != "crop" ? Gap([=](double th, double t) { return tl + ease(th, t) + 0.0035; }) : k(BARE + 0.001);
  if (!(plate || skirted || !thighsFree)) out.thigh = k(lie(legGap(c)));
  if (!(plate || !kneesFree)) out.shin = k(lie(legGap(c, true)));
  if (!(armour || !armsFree)) out.upper = k(lie(armGap(c))), out.fore = k(lie(armGap(c, true)));
  return out;
}

void patches(Ctx& c, bool few) {
  const Cloth g = cloth(c);
  const Tube& leg = c.t.legL;
  const Tube& arm = c.t.armL;
  const Tube& torso = c.t.torso;
  if (g.shin || g.thigh) {
    // the left knee went first
    if (g.shin) sewnPatch(c, "main", "thread", c.tube("leg", Side::L), leg.m("knee", 0.012), 90 * DEG, 1.5, 0.105, 0.058, g.shin);
    if (g.thigh) sewnPatch(c, "odd", "thread", c.tube("leg", Side::R), leg.m("hip", 0.2), 132 * DEG, 0.85, 0.075, 0.08, g.thigh);
    if (g.shin && !few && shinGap(c) <= legGap(c, true)) sewnPatch(c, "main", "thread", c.tube("leg", Side::R), leg.m("knee", 0.19), 60 * DEG, 1.0, 0.06, 0.05, g.shin);
  }
  // the right elbow, from the back
  if (g.fore) sewnPatch(c, "main", "thread", c.tube("arm", Side::R), arm.m("elbow", 0.004), 180 * DEG, 1.7, 0.092, 0.042, g.fore);
  if (g.upper && !few) sewnPatch(c, "odd", "thread", c.tube("arm", Side::L), arm.m("shoulder", 0.115), 60 * DEG, 1.25, 0.058, 0.05, g.upper);
  if (g.torso) sewnPatch(c, few ? "main" : "odd", "thread", torso, torso.m("waist", 0.03), FRONT + 0.78, 0.5, 0.072, 0.14, g.torso);
}

void mends(Ctx& c, bool few) {
  const Cloth g = cloth(c);
  const Tube& leg = c.t.legL;
  const Tube& arm = c.t.armL;
  const Tube& torso = c.t.torso;
  if (g.torso) {
    mend(c, "tear", "thread", torso, torso.m("chest", -0.035), FRONT - 0.95, torso.m("chest", 0.035), FRONT - 0.55, 0.14, g.torso);
    if (!few) mend(c, "tear", "thread", torso, torso.m("waist", 0.0), FRONT + 0.5, torso.m("waist", 0.075), FRONT + 0.72, 0.13, g.torso);
  }
  if (g.thigh) mend(c, "tear", "thread", c.tube("leg", Side::L), leg.m("hip", 0.15), 60 * DEG, leg.m("hip", 0.25), 82 * DEG, 0.08, g.thigh);
  if (g.shin && shinGap(c) <= legGap(c, true) && !few) mend(c, "tear", "thread", c.tube("leg", Side::R), leg.m("knee", 0.1), 110 * DEG, leg.m("knee", 0.19), 96 * DEG, 0.052, g.shin);
  if (g.upper) mend(c, "tear", "thread", c.tube("arm", Side::R), arm.m("shoulder", 0.07), 40 * DEG, arm.m("shoulder", 0.15), 70 * DEG, 0.05, g.upper);
  if (g.fore && !few) mend(c, "tear", "thread", c.tube("arm", Side::L), arm.m("elbow", 0.07), 95 * DEG, arm.m("elbow", 0.16), 80 * DEG, 0.04, g.fore);
}

void tapes(Ctx& c, bool few) {
  const Tube& leg = c.t.legL;
  const Tube& arm = c.t.armL;
  const bool skirted = c.has("top", "skirted");
  const auto [armsFree, kneesFree, thighsFree] = free(c);
  const auto shorts = [&] { const PartDef* bottom = c.wears("bottom"); return bottom && bottom->id == "shorts"; };
  if (!skirted && thighsFree && !shorts()) taped(c, "tape", c.tube("leg", Side::L), leg.m("hip", 0.27), legGap(c), 3);
  if (kneesFree && shinGap(c) <= legGap(c, true)) taped(c, "tape", c.tube("leg", Side::R), leg.m("knee", 0.15), legGap(c, true), 2);
  if (armsFree) taped(c, "tape", c.tube("arm", Side::R), arm.m("shoulder", 0.16), armGap(c), 2, 0.022);
  if (!few && armsFree && !c.has("gloves", "cuffed")) taped(c, "tape", c.tube("arm", Side::L), arm.m("elbow", 0.11), armGap(c, true), 3, 0.02);
}

namespace {

void bring() {
  registerPart({
    .id = "patched",
    .slot = "wear",
    .label = "Patches",
    .channels = {{"main", PATCH_A}, {"odd", PATCH_B}, {"thread", THREAD}},
    .build = [](Ctx& c) { patches(c); },
  });

  registerPart({
    .id = "stitched",
    .slot = "wear",
    .label = "Stitched tears",
    .channels = {{"tear", TEAR}, {"thread", THREAD}},
    .build = [](Ctx& c) { mends(c); },
  });

  registerPart({
    .id = "taped",
    .slot = "wear",
    .label = "Tape",
    .channels = {{"tape", TAPE}},
    .build = [](Ctx& c) { tapes(c); },
  });

  registerPart({
    .id = "battered",
    .slot = "wear",
    .label = "Battered: all of it",
    .channels = {{"main", PATCH_A}, {"odd", PATCH_B}, {"tear", TEAR}, {"thread", THREAD}, {"tape", TAPE}},
    .build = [](Ctx& c) {
      patches(c, true);
      mends(c, true);
      tapes(c, true);
    },
  });
}

}  // namespace

}  // namespace fx::parts

namespace fx {
void bring_parts_wear() { parts::bring(); }
}  // namespace fx
