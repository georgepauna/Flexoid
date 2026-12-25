#include "everyday.h"

#include "../config.h"
#include "../core/prims.h"
#include "back.h"
#include "bottoms.h"
#include "capes.h"
#include "gear.h"
#include "hair.h"
#include "hats.h"
#include "lie.h"
#include "modern.h"
#include "pockets.h"
#include "tops.h"

/**
 * What people wear to work: aprons, a flat cap, scrubs, and the one-piece suits and vest of a crew that
 * keeps a station running. Filed under the worlds they fit, not under one.
 */
namespace fx::parts {

using gear::on;
using hair::stand;
using hats::gapOf;
using tops::Fit;

namespace {

constexpr Vec3 Y{0, 1, 0}, Z{0, 0, 1};

/** `[one, ...more]`. */
List<Cover> all(const Cover& one, const List<Cover>& more) {
  List<Cover> l{one};
  l.insert(l.end(), more.begin(), more.end());
  return l;
}
/** `{ ...a, ...b }`. */
template <class T> Named<T> both(Named<T> a, const Named<T>& b) { return a.take(b); }

/** The gap of what lies on a garment of this fit, `more` over it: for a piece of its own, and for a line along it. */
Off along(const Fit& fit, double more = 0) { return [=](double, double th, double tt) { return fit(th, tt) + more; }; }
Over over(const Fit& fit, double more = 0) { return [=](double th, double tt) { return fit(th, tt) + more; }; }
/** The gap of a strip sewn on there: `up` off the cloth at its edges, and rounded to `high` over that. */
Off sewnOn(const Fit& fit, double up, double high) {
  return [=](double k, double th, double tt) { return fit(th, tt) + up + high * sqrt(max(0, sin(PI * k))); };
}

double offFront(double th) { return abs(angDiff(th, FRONT)); }

}  // namespace

// ---- aprons -----------------------------------------------------------------------

void apron(Ctx& c, const ApronOpts& o) {
  const Tube& t = c.t.torso;
  const Dims& d = c.d;
  const double L = t.length;
  const gear::Gap gap = waistGap(c, false);
  const Ease ease = topEase(c);
  const double waist = t.m("belt", 0.055);
  const double base = gap(FRONT, waist);
  const double y0 = t.sOf(waist);
  const double R = 14, w = o.wrap;
  const V2 sweep{FRONT - w, FRONT + w};
  const double hemY = d.hipY - o.len;
  // Over a long skirt, a dress or coat tails the panel is a piece of that same shape, a little further out, so it
  // lies on the cloth however that flares and swings; over anything shorter it hangs clear of it. The top's counts first.
  Opt<Hung> skirted;
  for (const Hung& s : c.skirts())
    if (s.shape.hem < hemY + 0.06 && (!skirted || (s.slot == "top" && skirted->slot != "top"))) skirted = s;
  const bool isShort = !skirted && (!c.skirts().empty() || c.has("top", "skirted"));
  const double G = base + 0.0045 + (isShort ? 0.012 : 0);
  SkirtOpts panel;
  double v0 = 0, v1 = 1;
  if (skirted) {
    const SkirtOpts& under = skirted->shape;
    const double len = under.top - under.hem;
    v0 = clamp((under.top - y0) / len, 0, 0.5);
    v1 = clamp((under.top - hemY) / len, v0 + 0.2, 1);
    // a shirt's tail or a jerkin's hem may hang over a skirt as far as the hips: the panel goes over that as well
    const double hipT = t.m("hips"), hips = t.sOf(hipT);
    Fn<double(double, double)> tails;
    if (skirted->slot == "bottom" && c.wears("top")) tails = [=, &t](double th, double y) { return (gap(th, max(t.tOf(y), hipT)) - 0.001) * smoothstep(hips - 0.075, hips - 0.015, y); };
    // on the skirt's own rows and columns: its folds are the panel's folds, and neither shows through the other
    panel = under.with({.theta = sweep, .cols = 18, .extra = under.extra + 0.0055, .lip = 0.004, .on = skirted->lines, .over = tails});
    // the skirt may start lower than the apron is tied
    if (under.top < y0 - 0.004) c.loft("main", "torso", {.from = t.tOf(under.top) - 0.004 / L, .to = waist, .cols = 14, .steps = 3, .theta = sweep, .offset = [=, out = under.offset + 0.0055](double, double th, double tt) { return max(gap(th, tt) + 0.004, out); }});
  } else {
    // a shorter skirt that keeps room at the crease of the hip has it higher up than the panel would: the panel keeps it too
    Opt<double> crease;
    for (const Hung& s : c.skirts())
      if (s.slot == "top") {
        crease = s.shape.crease;
        break;
      }
    panel = {.top = y0, .hem = hemY, .offset = G, .flare = isShort ? 0.14 : 0.03, .theta = sweep, .hemFn = [w](double th) { return -0.045 * pow(offFront(th) / w, 4); }, .rows = R, .cols = 18, .lip = 0.004, .bloom = isShort ? 0.01 : 0, .clear = isShort ? 0.05 : 0.03, .crease = crease};
  }
  // how far out the panel is where the ties cross it
  const double face = skirted ? max(G, skirted->shape.offset + panel.extra + 0.002) : G;
  const auto part = [&](double f0, double f1) { return V2{lerp(v0, v1, f0), lerp(v0, v1, f1)}; };
  const double len = max(0.1, (panel.top - panel.hem) * (v1 - v0));
  skirt(c, "main", panel.with({.range = skirted ? Opt<V2>(part(0, 1)) : std::nullopt}));
  // bound edges, and a doubled hem while there is one
  for (const double s : {1, -1}) skirt(c, "tie", panel.with({.theta = V2{FRONT + s * w - 0.035, FRONT + s * w + 0.035}, .cols = 2, .range = part(0.5 / R, c.ragged() ? 0.6 : 0.93), .extra = panel.extra + 0.0016, .lip = 0}));
  if (!c.ragged()) skirt(c, "ink", panel.with({.theta = V2{FRONT - w + 0.1, FRONT + w - 0.1}, .rows = (R * 5) / (v1 - v0), .cols = 10, .range = part(1 - 0.03 / len, 1 - 0.0265 / len), .extra = panel.extra + 0.0014, .lip = 0}));
  skirtLines(c, "ink", panel, {FRONT - w * 0.55, FRONT + w * 0.62}, part(0.1, 0.45), 0.007);
  if (o.pocket) {
    const double pw = min(0.42, w * 0.5);
    const double p0 = 0.1 / len, p1 = min(0.86, p0 + 0.12 / len);
    skirt(c, "pocket", panel.with({.theta = V2{FRONT - pw, FRONT + pw}, .cols = 8, .range = part(p0, p1), .extra = panel.extra + 0.0024, .lip = 0}));
    skirt(c, "ink", panel.with({.theta = V2{FRONT - pw, FRONT + pw}, .rows = (R * 5) / (v1 - v0), .cols = 6, .range = part(p0 + 0.006 / len, p0 + 0.0095 / len), .extra = panel.extra + 0.0036, .lip = 0}));
    skirtLines(c, "ink", panel.with({.extra = panel.extra + 0.0024}), {FRONT}, part(p0 + 0.012 / len, p1 - 0.004 / len), 0.004);
  }

  double bibTop = waist;
  const bool dressed = c.wears("top");
  const double topFront = dressed ? frontLayer(c) : 0;
  const Fit B = [=](double th, double tt) { return (dressed ? topFront + ease(th, tt) : LAYER.under) + 0.0045; };
  if (o.bib) {
    const double bw0 = min(w, 0.9), bw1 = 0.5;
    bibTop = t.m("chest", 0.04);
    c.loft("main", "torso", {.from = waist - 0.012 / L, .to = [=](double th) { return lerp(bibTop, waist, smoothstep(bw1, bw0, offFront(th))); }, .rows = 30, .cols = 16, .theta = V2{FRONT - bw0, FRONT + bw0}, .offset = along(B), .lipEnd = 0.004});
    c.loft("tie", "torso", {.from = bibTop - 0.013 / L, .to = bibTop + 0.002 / L, .cols = 10, .steps = 3, .theta = V2{FRONT - bw1 - 0.02, FRONT + bw1 + 0.02}, .offset = [=](double k, double th, double tt) { return B(th, tt) + 0.0008 + 0.0016 * sin(PI * k); }});
    // a strap from each corner of the bib up to the neck and round behind it
    const double hi = t.m("neckBase", -0.006);
    const double g = frontLayer(c) + 0.0065;
    const double gBack = (c.has("top", "open") ? frontLayer(c) : c.has("top", "lowneck") ? 0 : c.wears("top") ? frontLayer(c) : 0) + 0.004;
    const double bare0 = t.m("neckBase", -0.034), bare1 = t.m("neckBase", -0.014);
    List<Pt> pts;
    const double a0 = bw1 - 0.06;
    for (int i = 0; i <= 44; i++) {
      const double th = FRONT + a0 + ((TAU - 2 * a0) * i) / 44;
      const double rise = smoothstep(a0, a0 + 0.62, offFront(th));
      const double tt = lerp(bibTop - 0.006 / L, hi, rise);
      pts.push_back(on(t, tt, th, lerp(g + ease(th, tt), lerp(gBack, 0.004, smoothstep(bare0, bare1, tt)), smoothstep(0.55, 0.98, rise))));
    }
    ribbon(c.m("tie"), pts, 0.0085, 0.002, torsoSkin(c));
    strokes(c, "ink", "torso", over(B, 0.0008), {{waist + 0.03 / L, bibTop - 0.03 / L, FRONT - bw0 + 0.14, FRONT - bw1 + 0.06}, {waist + 0.03 / L, bibTop - 0.03 / L, FRONT + bw0 - 0.14, FRONT + bw1 - 0.06}}, {.width = 0.0014, .taper = false, .n = 8});
  }
  if (!o.rivets.empty()) {
    if (o.bib) rivets(c, o.rivets, "torso", bibTop - 0.016 / L, {FRONT - 0.33, FRONT + 0.33}, over(B, 0.003), 0.006);
    rivets(c, o.rivets, "torso", waist, {FRONT - w + 0.09, FRONT + w - 0.09}, face + 0.0045, 0.006);
  }

  // ties round the waist: over the panel in front, on the body behind
  const Fit tie = [=](double th, double tt) { return gap(th, tt) + 0.0016 + (face + 0.0012 - base) * (1 - smoothstep(w - 0.05, w + 0.3, offFront(th))); };
  band(c, "tie", "torso", waist - 0.013 / L, waist + 0.011 / L, 0, 0, {.offset = sewnOn(tie, 0, 0.0022)});
  // a bow at the back: a knot, two loops, two ends hanging; a torn apron is tied with what is left
  const Skin sk = skinAt(t, waist);
  const Pt k = on(t, waist, BACK, tie(BACK, waist) + 0.004);
  const Mat4 m = frame(k, Y);
  const auto at = [&](double x, double y, double z) { return Vec3(x, y, z).applyMatrix4(m); };
  ball(c.m("tie"), facing(k.p, k.n, {0.011, 0.012, 0.007}), sk, {.rows = 5, .cols = 8});
  if (!c.torn())
    for (const double s : {1, -1}) ball(c.m("tie"), facing(at(s * 0.024, 0.004, -0.001), k.n, {0.019, 0.01, 0.0045}, s * 0.3), sk, {.rows = 5, .cols = 10});
  const Fn<Skin(const Vec3& p)> skin = torsoSkin(c);
  for (const double s : {1, -1}) {
    const double end = (c.ragged() ? 0.05 : 0.095) + 0.02 * s;
    List<Pt> pts;
    for (int i = 0; i <= 5; i++) pts.push_back(onTorso(c, BACK + s * (0.04 + 0.05 * (i / 5.0)), y0 - 0.006 - (end * i) / 5, tie(BACK, waist) + 0.003));
    ribbon(c.m("tie"), pts, 0.0065, 0.0016, skin);
  }
}

// ---- caps -------------------------------------------------------------------------

void peak(Ctx& c, const Str& channel, double t0, double gap, const PeakOpts& o) {
  const double r1 = o.r1, reach = o.reach * DEG, thick = 0.0034, droop = o.droop.value_or(0.016);
  const auto yAt = [&](double r) { return -0.006 - o.slope * (r - 1); };
  List<V2> prof;
  for (int i = 0; i <= 5; i++) prof.push_back({lerp(0.97, r1, i / 5.0), yAt(lerp(0.97, r1, i / 5.0)) - thick});
  prof.push_back({r1 + 0.012, yAt(r1) - thick / 2});
  for (int i = 5; i >= 0; i--) prof.push_back({lerp(0.97, r1, i / 5.0), yAt(lerp(0.97, r1, i / 5.0))});
  lathe(c.m(channel), prof, bandFrame(c, t0, gap - 0.003, {.lift = o.lift}), c.rigid(Head), {
    .cols = 18,
    .arc = V2{FRONT - reach, FRONT + reach},
    // rounded off towards the temples, and curved down at the sides
    .warp = [&](Vec3& p, double a) {
      const double r = hyp(p.x, p.z);
      const double rr = 0.97 + (r - 0.97) * pow(max(0, cos(((a - FRONT) / reach) * 90 * DEG)), 0.5);
      p.x = cos(a) * rr;
      p.z = sin(a) * rr;
      p.y -= droop * p.x * p.x * clamp((rr - 0.97) / 0.4, 0, 1);
    },
  });
}

namespace {

/** The channels of a cloth apron, its cloth in this colour. */
Named<ChannelDef> apronChannels(const Str& cloth = "#d8d1bd") {
  return {
    {"main", {.label = "Cloth", .color = cloth, .kind = "cloth"}},
    {"tie", {.label = "Ties & binding", .color = "#b3a88d", .kind = "cloth"}},
    {"pocket", {.label = "Pocket", .color = "#cbc3ad", .kind = "cloth"}},
    {"ink", INK},
  };
}
const Named<ChannelDef>& JUMPSUIT() {
  static const Named<ChannelDef> channels{
    {"main", {.label = "Suit", .color = "#5f7d95", .kind = "cloth"}},
    {"panel", {.label = "Flanks, collar & cuffs", .color = "#2f3d4c", .kind = "cloth"}},
    {"ink", INK},
  };
  return channels;
}
const Named<ChannelDef>& COVERALL() {
  static const Named<ChannelDef> channels{
    {"main", {.label = "Cloth", .color = "#56708a", .kind = "cloth"}},
    {"pocket", {.label = "Pockets, collar & knees", .color = "#485f77", .kind = "cloth"}},
    {"band", {.label = "Reflective bands", .color = "#d9dde0", .kind = "plastic"}},
    {"metal", {.label = "Zip & snaps", .color = "#a9adb3", .kind = "metal"}},
    {"ink", INK},
  };
  return channels;
}
const Named<ChannelDef>& HAZMAT() {
  static const Named<ChannelDef> channels{
    {"main", {.label = "Suit", .color = "#e2c21f", .kind = "rubber"}},
    {"tape", {.label = "Taped seams", .color = "#4a4d52", .kind = "rubber"}},
    {"seal", {.label = "Collar & cuffs", .color = "#22242a", .kind = "rubber"}},
    {"ink", INK},
  };
  return channels;
}

double hazmatEnd(Ctx& c) { return c.t.legL.m("ankle", -0.03); }
/** A strip of tape lying on a tube, between two heights at one angle or round it between two angles. */
void taped(Ctx& c, const AnyTube& tube, double t0, double t1, double th0, double th1, const Fit& off, int cols = 2) {
  c.loft("tape", tube.in(c), {.from = min(t0, t1), .to = max(t0, t1), .rows = 12, .cols = cols, .theta = V2{th0, th1}, .offset = along(off, 0.0009)});
}

void bringAprons() {
  registerPart({
    .id = "apron",
    .slot = "harness",
    .label = "Bib apron",
    .about = "A cloth bib apron on a strap round the neck, tied in a bow at the back, with a pocket across the front; cooks, millers, potters, gardeners, shopkeepers.",
    .walks = {"labourer", "townsfolk"},
    .tags = {"apron"},
    .channels = apronChannels(),
    .build = [](Ctx& c) { apron(c, {.bib = true, .len = 0.36, .wrap = 0.95, .pocket = true}); },
  });

  registerPart({
    .id = "waistapron",
    .slot = "harness",
    .label = "Waist apron",
    .about = "A short apron tied round the waist with a pocket across the front; innkeepers, waiters, bakers, market sellers.",
    .walks = {"townsfolk", "labourer"},
    .tags = {"apron"},
    .channels = apronChannels("#e4dfd2"),
    .build = [](Ctx& c) { apron(c, {.bib = false, .len = 0.26, .wrap = 1.2, .pocket = true}); },
  });

  registerPart({
    .id = "smithapron",
    .slot = "harness",
    .filed = filed("ancient medieval-modern wasteland"),
    .label = "Leather apron",
    .about = "A long, heavy leather apron with riveted corners; smiths, farriers, tanners, welders.",
    .walks = {"labourer"},
    .tags = {"apron"},
    .channels = {
      {"main", {.label = "Hide", .color = "#6a4a33", .kind = "leather"}},
      {"tie", {.label = "Straps", .color = "#3a2a1e", .kind = "leather"}},
      {"metal", {.label = "Rivets", .color = "#8d8f93", .kind = "metal"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) { apron(c, {.bib = true, .len = 0.47, .wrap = 0.88, .rivets = "metal"}); },
  });
}

void bringCaps() {
  registerPart({
    .id = "flatcap",
    .slot = "hat",
    .filed = filed("steam machine europe | modern wasteland"),
    .label = "Flat cap",
    .about = "A low wool cap pulled forward onto a short peak; farm hands, dockers, carters, old men.",
    .walks = {"labourer", "townsfolk", "traveller"},
    .channels = {
      {"main", {.label = "Tweed", .color = "#6b5d4a", .kind = "felt"}},
      {"brim", {.label = "Peak", .color = "#5a4d3c", .kind = "felt"}},
      {"band", {.label = "Sweatband", .color = "#2a231c", .kind = "leather"}},
      {"button", {.label = "Button", .color = "#5a4d3c", .kind = "felt"}},
    },
    .hat = HatDef{.hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const double t0 = lineOf(c) - 0.03;
      const double GAP = gapOf(c, t0);
      // cut wide and low, and pulled forward until the crown rests on the peak
      const auto fwd = [](double th) { return smoothstep(125, 15, fromFront(th)); };
      const auto swell = [](double k) { return pow(sin(PI * clamp(k * 1.25, 0, 1)), 0.65); };
      dome(
        c, "main", t0, [=](double k, double th) { return GAP + 0.0015 + (0.008 + 0.012 * fwd(th)) * hs * swell(k); },
        [=](Vec3& p, double k, double th) {
          const double b = swell(k);
          p.z += 0.04 * hs * b * fwd(th);
          p.y -= 0.013 * hs * b * fwd(th) + 0.006 * hs * smoothstep(0.55, 1, k);
        },
        40, 16);
      c.loft("band", "head", {.from = t0 + 0.001, .to = t0 + 0.04, .cols = 32, .steps = 2, .offset = GAP - 0.004});
      // (a peak that slopes off the brow is seen from in front as a band across it, and read as a fringe: it lies nearly
      // level under the crown, and a finger's breadth of it shows)
      peak(c, "brim", t0, GAP, {.r1 = 1.42, .reach = 50, .slope = 0.022, .droop = 0.012, .lift = 0.002});
      // the button where the panels meet
      Vec3 p, n;
      c.t.head.surf(1, 0, p, n);
      ball(c.m("button"), facing(p.add(Vec3(0, GAP - 0.006 * hs + 0.002, 0)), Y, {0.0085 * hs, 0.0085 * hs, 0.004 * hs}), c.rigid(Head), {.rows = 4, .cols = 8});
    },
  });

  registerPart({
    .id = "minerscap",
    .slot = "hat",
    .filed = filed("steam machine europe frontier | wasteland"),
    .label = "Miner's cap",
    .about = "A soft cloth cap with a stiff leather front and a small oil lamp hooked on it, the flame at the spout; pitmen, tunnellers, cave guides before the helmet.",
    .walks = {"labourer"},
    .channels = {
      {"main", {.label = "Cloth", .color = "#4a4640", .kind = "cloth"}},
      {"brim", {.label = "Peak & lamp plate", .color = "#2b241d", .kind = "leather"}},
      {"band", {.label = "Sweatband", .color = "#2a231c", .kind = "leather"}},
      {"lamp", {.label = "Lamp", .color = "#b08a45", .kind = "metal"}},
      {"flame", {.label = "Flame", .color = "#ffc75a", .kind = "glow"}},
    },
    .hat = HatDef{.hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double t0 = lineOf(c) - 0.03;
      const double GAP = gapOf(c, t0);
      // a round crown with a little slack in it, gathered into a band
      dome(
        c, "main", t0 + 0.035, [=](double k) { return GAP + 0.001 + 0.009 * hs * pow(sin(PI * clamp(k * 1.15, 0, 1)), 0.7); },
        [=](Vec3& q, double k) { q.y -= 0.005 * hs * smoothstep(0.6, 1, k); }, 40, 14);
      c.loft("main", "head", {.from = t0, .to = t0 + 0.05, .cols = 36, .steps = 2, .offset = GAP + 0.003});
      c.loft("band", "head", {.from = t0 + 0.001, .to = t0 + 0.04, .cols = 32, .steps = 2, .offset = GAP - 0.004});
      peak(c, "brim", t0, GAP + 0.003, {.r1 = 1.3, .reach = 46, .slope = 0.03, .droop = 0.01, .lift = 0.001});
      // the stiff plate the lamp hangs on, stitched to the front of the crown
      const Pt at = onHead(c, t0 + 0.105, FRONT, 0);
      const Vec3 out = at.n.clone().setY(at.n.y * 0.35).normalize();
      const Vec3 side = Vec3().crossVectors(Y, out).normalize();
      const Vec3 up = Vec3().crossVectors(out, side);
      const Vec3 base = at.p.clone().addScaledVector(at.n, GAP + 0.008 * hs);
      const auto F = [&](double x, double y, double z) { return base.clone().addScaledVector(side, x * hs).addScaledVector(up, y * hs).addScaledVector(out, z * hs); };
      box(c.m("brim"), facing(F(0, -0.004, 0.002), out, {1, 1, 1}), {0.03 * hs, 0.036 * hs, 0.003 * hs}, hd);
      if (c.torn()) return;  // the lamp is lost down the pit, the plate and its hook stay
      // the lamp: a small can with a hinged lid, a hook at the back, a spout up and forward with the wick burning at its end
      const double r = 0.014 * hs;
      lathe(c.m("lamp"), {{0, 0}, {0.9, 0}, {1, 0.12}, {1, 0.78}, {0.8, 0.9}, {0.86, 0.94}, {0.5, 1.06}, {0.14, 1.1}, {0.14, 1.22}, {0, 1.24}}, stand(F(0, -0.02, 0.02), up, {r, 0.03 * hs, r}), hd, {.cols = 12});
      sweep(c.m("lamp"), {F(0, 0.012, 0.012), F(0, 0.022, 0.006), F(0, 0.02, 0.001)}, Girth(0.0028 * hs, 0.0012 * hs), hd, {.cols = 4, .caps = true, .up = side});
      const Vec3 tip = F(0, 0.012, 0.062);
      sweep(c.m("lamp"), {F(0, -0.012, 0.03), F(0, 0, 0.048), tip}, [&](double f) { return Girth((0.0058 - 0.002 * f) * hs); }, hd, {.cols = 8, .caps = true});
      ball(c.m("flame"), stand(tip.clone().addScaledVector(up, 0.002 * hs), up.clone().addScaledVector(out, 0.25).normalize(), {0.0055 * hs, 0.02 * hs, 0.0055 * hs}), hd, {.rows = 6, .cols = 8, .warp = [](Vec3& q) {
        q.x *= 1 - 0.75 * max(0, q.y);
        q.z *= 1 - 0.75 * max(0, q.y);
      }});
    },
  });

  registerPart({
    .id = "utilitycap",
    .slot = "hat",
    .filed = filed("modern scifi wasteland"),
    .label = "Utility cap",
    .about = "A flat-topped work cap with a short peak, an ear flap turned up round the back and a badge; station crew, mechanics, militia.",
    .walks = {"labourer", "townsfolk", "guard"},
    .channels = {
      {"main", {.label = "Crown", .color = "#4d5a66", .kind = "cloth"}},
      {"brim", {.label = "Peak", .color = "#3f4a55", .kind = "cloth"}},
      {"panel", {.label = "Turn-up", .color = "#3f4a55", .kind = "cloth"}},
      {"badge", {.label = "Badge", .color = "#d9a441", .kind = "plastic"}},
      {"band", {.label = "Sweatband", .color = "#1b1d22", .kind = "cloth"}},
    },
    .hat = HatDef{.hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double t0 = lineOf(c) - 0.035;
      const double GAP = gapOf(c, t0);
      const Mat4 m = bandFrame(c, t0, GAP);
      // straight sides and a flat top with a stitched edge
      lathe(c.m("main"), {{0.99, -0.003}, {1.012, 0}, {1.03, 0.04}, {1.036, 0.076}, {1.02, 0.086}, {0.97, 0.09}, {0.5, 0.093}, {0, 0.094}}, m, hd, {.cols = 36});
      // the flap that folds down over the ears, worn turned up round the back
      lathe(c.m("panel"), {{1.036, 0.002}, {1.05, 0.004}, {1.056, 0.04}, {1.048, 0.046}, {1.036, 0.046}}, m, hd, {.cols = 28, .arc = V2{FRONT + 64 * DEG, FRONT + 296 * DEG}});
      c.loft("band", "head", {.from = t0 + 0.001, .to = t0 + 0.04, .cols = 32, .steps = 2, .offset = GAP - 0.004});
      peak(c, "brim", t0, GAP, {.r1 = 1.5, .reach = 54, .slope = 0.02, .droop = 0.012});
      if (!c.torn()) box(c.m("badge"), facing(Vec3(0, 0.05, 1.05).applyMatrix4(m), Z), {0.03 * hs, 0.02 * hs, 0.003}, hd);
    },
  });

  registerPart({
    .id = "peaked",
    .slot = "hat",
    .filed = filed("steam machine europe | modern wasteland"),
    .label = "Peaked cap",
    .about = "A stiff round cap with a coloured band, a glossy peak, a cord across it and a badge; station masters, postmen, conductors, harbour officers.",
    .walks = {"townsfolk", "guard", "learned"},
    .channels = {
      {"main", {.label = "Crown", .color = "#27324a", .kind = "felt"}},
      {"panel", {.label = "Cap band & piping", .color = "#7a1f2a", .kind = "cloth"}},
      {"brim", {.label = "Peak", .color = "#17171a", .kind = "leather"}},
      {"badge", {.label = "Badge, cord & buttons", .color = "#d9b441", .kind = "metal"}},
      {"band", {.label = "Sweatband", .color = "#1b1d22", .kind = "leather"}},
    },
    .hat = HatDef{.hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double t0 = lineOf(c) - 0.035;
      const double GAP = gapOf(c, t0);
      const Mat4 m = bandFrame(c, t0, GAP);
      // a straight band, and over it a crown cut wider than the head that stands up at the front
      lathe(c.m("panel"), {{0.99, -0.003}, {1.014, 0}, {1.024, 0.038}, {1.0, 0.043}}, m, hd, {.cols = 36});
      const auto rise = [](Vec3& p) { p.y += 0.02 * smoothstep(-1.1, 1.1, p.z) * smoothstep(0.036, 0.07, p.y); };
      lathe(c.m("main"), {{1.0, 0.034}, {1.035, 0.04}, {1.13, 0.06}, {1.155, 0.072}, {1.13, 0.082}, {0.9, 0.088}, {0.45, 0.09}, {0, 0.09}}, m, hd, {.cols = 36, .warp = rise});
      lathe(c.m("panel"), {{1.15, 0.0685}, {1.166, 0.0725}, {1.15, 0.0765}}, m, hd, {.cols = 36, .warp = rise});
      c.loft("band", "head", {.from = t0 + 0.001, .to = t0 + 0.04, .cols = 32, .steps = 2, .offset = GAP - 0.004});
      peak(c, "brim", t0, GAP, {.r1 = 1.44, .reach = 52, .slope = 0.05, .droop = 0.014, .lift = 0.004});
      // the cord over the peak, buttoned at each end (a ragged cap has lost it), and the badge on the front of the crown
      const auto at = [&](double a, double r, double y) { return Vec3(cos(a) * r, y, sin(a) * r).applyMatrix4(m); };
      if (!c.ragged()) {
        lathe(c.m("badge"), {{1.026, 0.005}, {1.04, 0.0095}, {1.026, 0.014}}, m, hd, {.cols = 14, .arc = V2{FRONT - 58 * DEG, FRONT + 58 * DEG}});
        for (const double s : {1, -1}) ball(c.m("badge"), facing(at(FRONT + s * 60 * DEG, 1.035, 0.0095), Vec3(s * 0.9, 0, 0.45).normalize(), {0.0075 * hs, 0.0075 * hs, 0.004 * hs}), hd, {.rows = 3, .cols = 8});
      }
      if (!c.torn()) ball(c.m("badge"), facing(at(FRONT, 1.105, 0.062), Vec3(0, 0.25, 1).normalize(), {0.016 * hs, 0.02 * hs, 0.0045 * hs}), hd, {.rows = 4, .cols = 8, .warp = [](Vec3& q) { if (q.y < 0) q.x *= 1 + 0.55 * q.y; }});
    },
  });

  registerPart({
    .id = "eyeshade",
    .slot = "hat",
    .filed = filed("steam machine europe frontier | modern wasteland"),
    .label = "Eyeshade",
    .about = "A band round the head with a green see-through peak over the eyes; clerks, telegraphists, bookkeepers, card dealers.",
    .walks = {"learned", "townsfolk"},
    .channels = {
      {"main", {.label = "Shade", .color = "#2f8a5a", .kind = "glass", .opacity = 0.6}},
      {"band", {.label = "Band", .color = "#3a2a1e", .kind = "leather"}},
    },
    .hat = HatDef{.hair = "keep"},
    .build = [](Ctx& c) {
      const double t0 = c.t.head.m("hatLine") - 0.028;
      // the band goes round over the hair; the shade stands out from the forehead, clear of the eyes
      const Ease onHair = [&c](double th, double t) { return hairOffsetAt(c, t, th) + 0.0015; };
      hoop(c, "band", t0, t0 + 0.034, onHair, 0.0018, 36);
      double gap = 0.004;
      for (const double d : {-0.6, -0.3, 0.0, 0.3, 0.6}) gap = max(gap, onHair(FRONT + d, t0) + 0.002);
      if (c.torn()) return;
      peak(c, "main", t0, gap, {.r1 = c.ragged() ? 1.42 : 1.52, .reach = 60, .slope = 0.028, .droop = 0.012, .lift = 0.012});
    },
  });

  registerPart({
    .id = "garters",
    .slot = "arms",
    .filed = filed("steam-modern wasteland"),
    .label = "Sleeve garters",
    .about = "A sprung band round each upper arm that holds a shirt sleeve up off the wrist; clerks, telegraphists, barmen, card dealers.",
    .walks = {"learned", "townsfolk", "performer"},
    .channels = {
      {"main", {.label = "Bands", .color = "#1c1917", .kind = "cloth"}},
      {"metal", {.label = "Clasps", .color = "#b9a36a", .kind = "metal"}},
    },
    .build = [](Ctx& c) {
      const Tube& arm = c.t.armL;
      c.sides([&](Side side, double sgn, SideBone) {
        // a torn pair has lost one
        if (c.torn() && sgn < 0) return;
        const Tube& tube = c.tube("arm", side);
        const double g = armGap(c) - 0.0015;
        const double t = arm.m("bicep", 0.03);
        const double hw = 0.0075 / tube.length;
        gear::strap(c, "main", tube, t - hw, t + hw, g, 0.003);
        if (c.ragged()) return;
        box(c.m("metal"), frame(on(tube, t, 60 * DEG, g + 0.003), Y), {0.011, 0.018, 0.003}, skinAt(tube, t));
      });
    },
  });
}

void bringSuits() {
  registerPart({
    .id = "scrubs",
    .slot = "top",
    .filed = filed("modern scifi"),
    .label = "Scrub top",
    .about = "A loose V-necked tunic with short sleeves and three pockets; nurses, medics, orderlies, lab hands.",
    .walks = {"learned", "labourer", "townsfolk"},
    .keeps = BREAST_POCKET,
    .tags = {"ease", "halfsleeves"},
    .channels = {{"main", {.label = "Fabric", .color = "#4f9d98"}}, {"trim", {.label = "Neck binding & pockets", .color = "#42857f"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length;
      const Line neck = vneck(c, 0.07, 0.55);
      const double hem = t.m("hips", 0.005);
      const Ease ease = torsoEase(c, 0.34);
      const Fit fit = [=](double th, double tt) { return LAYER.top + 0.001 + ease(th, tt); };
      bodice(c, "main", hem, neck, along(fit));
      band(c, "main", "torso", hem, hem + 0.02 / L, LAYER.top + 0.0015, 0.002);
      collarTrim(c, "trim", neck, LAYER.top + 0.001, 0.012);
      bodyLines(c, "ink", fit, hem);
      // a pocket on the left of the chest, two more at the hips
      patch(c, "trim", "torso", t.m("chest", -0.085), t.m("chest", -0.005), FRONT - 0.74, FRONT - 0.26, along(fit), 0.0022, 5);
      breastPocket(c, t.m("chest", -0.005), FRONT - 0.5, fit(FRONT - 0.5, t.m("chest", -0.005)));
      for (const double s : {1, -1}) patch(c, "trim", "torso", hem + 0.022 / L, t.m("belt", 0.06), min(FRONT + s * 0.22, FRONT + s * 0.98), max(FRONT + s * 0.22, FRONT + s * 0.98), along(fit), 0.0022, 6);
      const double end = c.t.armL.m("bicep", 0.04);
      const Fit sl = fitted(c, LAYER.top + 0.0005, {.tight = 0.0015, .slack = 0});
      fittedSleeves(c, "main", end, sl, {.ink = "ink", .neck = neck});
      cuffs(c, "main", end, sl(0, end) + 0.0005, 0.016, 0.002);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.005), c.t.torso.m("collar", -0.02)), armCover(c.t.armL.m("bicep", 0.04))); },
  });

  registerPart({
    .id = "jumpsuit",
    .slot = "top",
    .filed = filed("scifi"),
    .label = "Crew jumpsuit",
    .about = "The top of a fitted one-piece crew suit: a stand collar, a front zip, darker flanks, a name strip; station and ship crew of every trade. Wear the jumpsuit legs with it.",
    .walks = {"labourer", "townsfolk", "learned", "guard", "traveller"},
    .tags = {"ease", "sleeves", "onepiece"},
    .channels = both(JUMPSUIT(), {{"patch", {.label = "Name strip & arm patch", .color = "#d9d4c4", .kind = "cloth"}}, {"metal", {.label = "Zip", .color = "#a9adb3", .kind = "metal"}}}),
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top + 0.0005;
      const Ease ease = torsoEase(c, 0.2);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      const double hem = t.m("hips", 0.012);
      const Line neck = [at = t.m("neckBase", -0.012)] { return at; };
      bodice(c, "main", hem, neck, along(fit));
      // darker panels down the flanks, carried on by the stripe of the legs
      for (const double side : {0.0, PI}) patch(c, "panel", "torso", hem + 0.006 / L, t.m("chest", 0.03), side - 0.4, side + 0.4, along(fit), 0.0016, 12);
      // a stand collar, the zip from hem to throat
      c.loft("panel", "torso", {.from = t.m("neckBase", -0.022), .to = t.m("neckBase", 0.02), .cols = 24, .steps = 5, .theta = V2{FRONT + 0.14, FRONT + TAU - 0.14}, .offset = [=](double k) { return lerp(O + 0.001, 0.0075, k); }, .lipEnd = 0.004});
      const double zipTop = t.m("neckBase", -0.03);
      piping(c, "metal", "torso", [&](double f) { return V2{lerp(hem + 0.006 / L, zipTop, f), FRONT}; }, over(fit, 0.0006), 0.003, 16, 4);
      strokes(c, "ink", "torso", over(fit, 0.0006), {{hem + 0.006 / L, zipTop, FRONT - 0.06, FRONT - 0.045}, {hem + 0.006 / L, zipTop, FRONT + 0.06, FRONT + 0.045}}, {.width = 0.0014, .taper = false, .n = 12});
      // an elastic waist, a yoke seam across the chest and the back
      const double w = t.m("waist");
      band(c, "panel", "torso", w - 0.024 / L, w + 0.012 / L, 0, 0, {.offset = sewnOn(fit, -0.0006, 0.003)});
      const double yoke = t.m("chest", 0.065);
      strokes(c, "ink", "torso", over(fit, 0.0008), {{yoke, yoke, FRONT + 0.09, FRONT + 1.0}, {yoke, yoke, FRONT - 0.09, FRONT - 1.0}, {yoke, yoke, BACK - 1.0, BACK + 1.0}}, {.width = 0.0016, .taper = false, .n = 12});
      bodyLines(c, "ink", fit, hem, {.front = 0.5, .armpit = false});
      // a name strip on the left of the chest
      if (!c.torn()) patch(c, "patch", "torso", t.m("chest", 0.005), t.m("chest", 0.032), FRONT - 0.68, FRONT - 0.26, along(fit), 0.0016, 3);
      const double wrist = arm.m("wrist", -0.012);
      const Fit sl = fitted(c, LAYER.top, {.tight = 0.003, .slack = 0.005, .folds = 0.0035});
      fittedSleeves(c, "main", wrist, sl, {.ink = "ink", .neck = neck});
      if (!c.ragged()) cuffs(c, "panel", wrist, sl(0, wrist) + 0.0005, 0.04, 0.003);
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const double b0 = arm.m("bicep", 0.035);
        band(c, "panel", tube, b0, b0 + 0.016 / AL, 0, 0, {.steps = 3, .offset = sewnOn(sl, 0.0006, 0.0012)});
        // the patch of the crew on the left shoulder
        if (sgn > 0 && !c.ragged()) patch(c, "patch", tube, arm.m("shoulder", 0.075), arm.m("shoulder", 0.125), 90 * DEG - 0.5, 90 * DEG + 0.5, along(sl), 0.0016, 4);
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.012), c.t.torso.m("neckBase", -0.03)), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "jumpsuit",
    .slot = "bottom",
    .filed = filed("scifi"),
    .label = "Crew jumpsuit legs",
    .about = "The legs of the crew jumpsuit: slim, with a dark stripe down the outside and a cuff at the ankle.",
    .walks = {"labourer", "townsfolk", "learned", "guard", "traveller"},
    .keeps = both(FRONT_POCKETS, SEAT_POCKETS),
    .tags = {"trousers", "onepiece"},
    .channels = JUMPSUIT(),
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const double L = leg.length, U = LAYER.bottom + 0.001;
      const double top = seat(c, "main", U);
      tailoring(c, "main", top, U, {.ink = "ink"});
      const double end = leg.m("ankle", -0.035), knee = leg.m("knee", 0.01);
      const Ease fold = creases(leg, knee, BACK, 0.0035);
      const Off off = [=](double k, double th, double tt) { return U + 0.0005 + 0.003 * smoothstep(0.08, 0.45, k) * (1 - smoothstep(0.75, 1, k)) + (tt > 0 ? fold(th, tt) : 0); };
      const Fit fit = [=](double th, double tt) { return off(tt / end, th, tt); };
      const Fn<double(double t)> rows = finer(leg, knee, 26, 0.14);
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        c.loft("main", tube, {.from = 0, .to = end, .rows = rows, .offset = off, .lipEnd = 0.006});
        legLines(c, "ink", tube, sgn, fit, end, {.stack = true});
        // the stripe down the outside, a seam above each knee, a cuff
        c.loft("panel", tube, {.from = leg.m("hip", 0.035), .to = end - 0.047 / L, .rows = rows, .cols = 4, .theta = V2{outer(sgn) - 0.3, outer(sgn) + 0.3}, .offset = along(fit, 0.0012)});
        strokes(c, "ink", tube, over(fit, 0.0007), {{leg.m("knee", -0.075), leg.m("knee", -0.075), FRONT - 1.15, FRONT + 1.15}}, {.width = 0.0016, .taper = false, .n = 10});
        if (!c.ragged()) band(c, "panel", tube, end - 0.045 / L, end + 0.002 / L, U + 0.001, 0.0035);
      });
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.035)), legCover(c.t.legL.m("ankle", -0.035))); },
  });

  registerPart({
    .id = "coverall",
    .slot = "top",
    .filed = filed("modern scifi wasteland"),
    .label = "Work coverall",
    .about = "The top of a roomy boiler suit: an open collar, a zip, flapped chest pockets, reflective bands; mechanics, haulers, dock and maintenance crews. Wear the coverall legs with it.",
    .walks = {"labourer"},
    .keeps = BREAST_POCKETS,
    .tags = {"ease", "sleeves", "onepiece"},
    .channels = COVERALL(),
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top + 0.0015;
      const Ease ease = torsoEase(c, 0.36);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      const double hem = t.m("hips", 0.012);
      const Line neck = vneck(c, 0.05, 0.5);
      bodice(c, "main", hem, neck, along(fit));
      // a collar lying open, the zip from the hem to the V
      collarTrim(c, "pocket", neck, O + 0.001, 0.024);
      const double zipTop = neck(FRONT) - 0.008 / L;
      piping(c, "metal", "torso", [&](double f) { return V2{lerp(hem + 0.006 / L, zipTop, f), FRONT}; }, over(fit, 0.0006), 0.003, 14, 4);
      strokes(c, "ink", "torso", over(fit, 0.0006), {{hem + 0.006 / L, zipTop, FRONT - 0.06, FRONT - 0.045}, {hem + 0.006 / L, zipTop, FRONT + 0.06, FRONT + 0.045}}, {.width = 0.0014, .taper = false, .n = 12});
      // chest pockets with snapped flaps; a ragged suit has lost a snap
      for (const double s : {1, -1}) {
        const double a0 = FRONT + s * 0.27, a1 = FRONT + s * 0.8;
        patch(c, "pocket", "torso", t.m("chest", -0.085), t.m("chest", -0.005), min(a0, a1), max(a0, a1), along(fit), 0.0026, 5);
        patch(c, "pocket", "torso", t.m("chest", -0.022), t.m("chest", 0.008), min(a0, a1) - 0.02, max(a0, a1) + 0.02, along(fit, 0.0022), 0.002, 3);
        breastPocket(c, t.m("chest", -0.005), (a0 + a1) / 2, fit((a0 + a1) / 2, t.m("chest", -0.005)));
        if (!(c.ragged() && s < 0)) rivets(c, "metal", "torso", t.m("chest", -0.014), {FRONT + s * 0.535}, over(fit, 0.0046), 0.005);
      }
      // a sewn-in belt, the cloth gathered into it at the back
      const double w = t.m("waist");
      band(c, "pocket", "torso", w - 0.026 / L, w + 0.012 / L, 0, 0, {.offset = sewnOn(fit, -0.0006, 0.0028)});
      List<Stroke> gathers;
      for (int i = 0; i < 7; i++) {
        const double a = BACK - 0.75 + i * 0.25;
        gathers.push_back({w + 0.014 / L, w + (0.036 + 0.012 * (i % 3)) / L, a, a + 0.03});
        gathers.push_back({w - 0.028 / L, w - (0.048 + 0.012 * ((i + 1) % 3)) / L, a + 0.1, a + 0.07});
      }
      strokes(c, "ink", "torso", over(fit, 0.0005), gathers, {.width = 0.0019});
      bodyLines(c, "ink", fit, hem, {.front = 0.9, .back = false});
      // a reflective band across the shoulder blades, one round each upper arm
      c.loft("band", "torso", {.from = t.m("chest", 0.02), .to = t.m("chest", 0.05), .cols = 14, .steps = 3, .theta = V2{BACK - 1.05, BACK + 1.05}, .offset = sewnOn(fit, 0.0008, 0.0012)});
      const double wrist = arm.m("wrist", -0.012);
      const Fit sl = fitted(c, LAYER.top + 0.001, {.tight = 0.002, .slack = 0.006, .folds = 0.004});
      fittedSleeves(c, "main", wrist, sl, {.ink = "ink", .neck = neck});
      if (!c.ragged()) cuffs(c, "main", wrist, sl(0, wrist) + 0.0005, 0.035, 0.003);
      c.sides([&](Side side, double, SideBone) {
        const double b0 = arm.m("bicep", 0.02);
        band(c, "band", c.tube("arm", side), b0, b0 + 0.028 / AL, 0, 0, {.steps = 3, .offset = sewnOn(sl, 0.0008, 0.0012)});
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.012), c.t.torso.m("collar", -0.03)), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "coverall",
    .slot = "bottom",
    .filed = filed("modern scifi wasteland"),
    .label = "Work coverall legs",
    .about = "The legs of the work coverall: baggy, with thigh pockets, doubled knees and a reflective band on each shin.",
    .walks = {"labourer"},
    .keeps = both(FRONT_POCKETS, SEAT_POCKETS),
    .tags = {"bulky", "onepiece"},
    .channels = COVERALL(),
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const double L = leg.length;
      const double top = c.t.torso.m("belt", 0.035);
      const Off seatOff = [=](double, double, double tt) { return LAYER.bottom + 0.001 + 0.006 * (1 - smoothstep(0.3, 0.62, tt / top)); };
      c.loft("main", "torso", {.from = 0, .to = top, .rows = 60, .offset = seatOff, .lipEnd = 0.006});
      tailoring(c, "main", top, seatOff, {.front = true, .ink = "ink"});
      const double end = leg.m("ankle", -0.03), knee = leg.m("knee", 0.01);
      const Ease fold = creases(leg, knee, BACK, 0.004);
      // cut straight and roomy, breaking on the boot
      const Off loose = [=](double k, double th, double tt) { return LAYER.bottom + 0.004 + (0.003 + 0.006 * sin(PI * pow(k, 0.7))) * smoothstep(0, 0.3, k) + (tt > 0 ? fold(th, tt) : 0); };
      const Fit fit = [=](double th, double tt) { return loose(tt / end, th, tt); };
      const Fn<double(double t)> rows = finer(leg, knee, 26, 0.14);
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        c.loft("main", tube, {.from = 0, .to = end, .rows = rows, .offset = loose, .lipEnd = 0.006});
        legLines(c, "ink", tube, sgn, fit, end, {.stack = true});
        // a bellows pocket on each thigh under a flap; a torn suit has lost one flap
        const double o = outer(sgn);
        patch(c, "pocket", tube, leg.m("hip", 0.13), leg.m("hip", 0.235), o - 0.52, o + 0.52, along(fit), 0.0045, 5);
        if (!(c.torn() && sgn > 0)) patch(c, "pocket", tube, leg.m("hip", 0.118), leg.m("hip", 0.158), o - 0.56, o + 0.56, along(fit, 0.004), 0.002, 3);
        // doubled knees, a reflective band below them, a stitched hem
        patch(c, "pocket", tube, leg.m("knee", -0.075), leg.m("knee", 0.07), FRONT - 0.85, FRONT + 0.85, along(fit), 0.0022, 8);
        const double b0 = leg.m("knee", 0.11);
        band(c, "band", tube, b0, b0 + 0.03 / L, 0, 0, {.steps = 3, .offset = sewnOn(fit, 0.0008, 0.0012)});
        if (!c.ragged()) band(c, "main", tube, end - 0.03 / L, end + 0.002 / L, LAYER.bottom + 0.0055, 0.002);
      });
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.035)), legCover(c.t.legL.m("ankle", -0.03))); },
  });
}

/** A suit against what is in the air, and what a doctor has round the neck. */
void bringHazards() {
  registerPart({
    .id = "hazmat",
    .slot = "top",
    .filed = filed("modern scifi wasteland"),
    .label = "Hazard suit top",
    .about = "The top of a loose sealed suit of coated cloth: a storm flap taped down over the zip, a high collar ring, every seam taped and the cuffs sealed at the wrist, gathered on elastic at the waist: a spill, a plague ward, a reactor hall, a crime scene. Wear the hazard suit legs and hood with it.",
    .walks = {"labourer", "learned", "guard"},
    .tags = {"ease", "sleeves", "onepiece"},
    .channels = HAZMAT(),
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top + 0.004;
      const Ease ease = torsoEase(c, 0.5);
      const double w = t.m("waist");
      // baggy over whatever is under it, pulled in a little where the elastic is
      const Fit fit = [=, s0 = t.m("chest", -0.01), s1 = t.m("chest", -0.1)](double th, double tt) { return O + ease(th, tt) + 0.008 * smoothstep(s0, s1, tt) - 0.006 * exp(-pow(((tt - w) * L) / 0.03, 2)); };
      const double hem = t.m("hips", 0.012);
      const Line neck = [&t](double th) { return t.m("neckBase", -0.006 - 0.008 * near(th, FRONT, 1.2)); };
      bodice(c, "main", hem, neck, along(fit));
      c.loft("seal", "torso", {.from = [=](double th) { return neck(th) - 0.012 / L; }, .to = [=](double th) { return neck(th) + 0.028 / L; }, .steps = 4, .offset = [=](double k) { return O + 0.001 + 0.004 * sin(PI * k); }, .lipEnd = 0.004});
      // the storm flap over the zip, taped down both edges; a torn suit has it hanging open at the top
      const double top = neck(FRONT) - (c.torn() ? 0.09 : 0.014) / L;
      c.loft("main", "torso", {.from = hem + 0.004 / L, .to = top, .rows = 14, .cols = 4, .theta = V2{FRONT - 0.1, FRONT + 0.1}, .offset = along(fit, 0.0026), .lipStart = 0.002, .lipEnd = 0.002});
      for (const double s : {1, -1}) taped(c, "torso", hem + 0.004 / L, top, FRONT + s * 0.1 - 0.035, FRONT + s * 0.1 + 0.035, [=](double th, double tt) { return fit(th, tt) + 0.0022; });
      // tape over the shoulder seams and the side seams, and a blank label on the breast
      for (const double a : {0.0, PI}) taped(c, "torso", hem + 0.01 / L, t.m("chest", -0.07), a - 0.04, a + 0.04, fit);
      if (!c.ragged()) patch(c, "seal", "torso", t.m("chest", -0.06), t.m("chest", -0.005), FRONT + 0.34, FRONT + 0.68, along(fit), 0.0016, 4);
      List<Stroke> gathers;
      for (int i = 0; i < 16; i++) {
        const double a = (i + 0.5) * (TAU / 16);
        if (offFront(a) < 0.2) continue;
        gathers.push_back({w + 0.012 / L, w + (0.034 + 0.012 * (i % 3)) / L, a, a + 0.03});
        gathers.push_back({w - 0.012 / L, w - (0.034 + 0.012 * ((i + 1) % 3)) / L, a + 0.08, a + 0.05});
      }
      strokes(c, "ink", "torso", over(fit, 0.0005), gathers, {.width = 0.0019});
      bodyLines(c, "ink", fit, hem, {.front = 0.9, .back = false});
      const double wrist = arm.m("wrist", -0.006);
      const Fit sl = fitted(c, O - 0.001, {.tight = 0.001, .slack = 0.014, .folds = 0.006});
      fittedSleeves(c, "main", wrist, sl, {.ink = "ink", .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        band(c, "seal", tube, wrist - 0.04 / AL, wrist + 0.002 / AL, 0, 0, {.steps = 3, .offset = sewnOn(sl, 0.0008, 0.002)});
        taped(c, tube, wrist - 0.062 / AL, wrist - 0.04 / AL, 0, TAU, sl, 16);
        taped(c, tube, arm.m("bicep", -0.02), arm.m("bicep", 0.0), 0, TAU, sl, 16);
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.012), c.t.torso.m("collar", -0.01)), armCover(c.t.armL.m("wrist", -0.006))); },
  });

  registerPart({
    .id = "stethoscope",
    .slot = "neck",
    .filed = filed("modern scifi wasteland"),
    .label = "Stethoscope",
    .about = "A stethoscope slung round the back of the neck, the chest piece down one side and the ear tubes down the other; doctors, nurses, ship and field medics.",
    .walks = {"learned"},
    .channels = {
      {"main", {.label = "Tubing", .color = "#22252b", .kind = "rubber"}},
      {"metal", {.label = "Chest piece & ear tubes", .color = "#b9bdc2", .kind = "metal"}},
      {"tips", {.label = "Ear tips & diaphragm", .color = "#e6e2d6", .kind = "plastic"}},
    },
    .build = [](Ctx& c) {
      // laid round the nape, its two ends hanging down the front by their own weight
      const Loop l = loop(c, {.low = c.d.shoulderY - 0.1, .r = 0.006, .heavy = 3, .n = 36, .open = 0.15});
      drawLoop(c, "main", l, 0.0046);
      const Vec3 R = l.pts.front(), Lf = l.pts.back();
      const Drop hr = drop(c, R, 0.14, 0.006), hl = drop(c, Lf, 0.09, 0.006);
      const auto at = [](const Vec3& p, const Drop& h, double x, double y, double z = 0) { return p.clone().addScaledVector(h.down, y).addScaledVector(h.n, z).add(Vec3(x, 0, 0)); };
      // the chest piece on the left: a stem, a drum, the pale diaphragm facing out (lost from a torn one)
      if (!c.torn()) {
        const Skin s = hangs(c, Lf);
        const Vec3 p = at(Lf, hl, 0, 0.05, 0.002);
        sweep(c.m("metal"), {at(Lf, hl, 0, -0.004), at(Lf, hl, 0, 0.022), at(Lf, hl, 0, 0.04, 0.004)}, 0.0032, s, {.cols = 5, .caps = true});
        lathe(c.m("metal"), {{0, 0}, {0.55, 0}, {1, 0.25}, {1, 0.8}, {0.88, 1}, {0, 1}}, stand(p, hl.n, {0.023, 0.012, 0.023}), s, {.cols = 14});
        lathe(c.m("tips"), {{0, 0.9}, {0.8, 0.9}, {0.74, 1.1}, {0, 1.14}}, stand(p, hl.n, {0.023, 0.012, 0.023}), s, {.cols = 14});
      }
      // the ear tubes on the right: sprung apart from a yoke, bent in at the tips
      const Skin s = hangs(c, R);
      for (const double k : {1, -1}) {
        if (c.ragged() && k < 0) continue;
        const double w = 0.026 * k;
        sweep(c.m("metal"), {at(R, hr, 0, -0.004), at(R, hr, 0.3 * w, 0.024), at(R, hr, w, 0.072), at(R, hr, 0.98 * w, 0.1, 0.002)}, 0.0034, s, {.cols = 5, .caps = true});
        ball(c.m("tips"), facing(at(R, hr, 0.88 * w, 0.108, 0.003), Y, 0.008), s, {.rows = 5, .cols = 8});
      }
    },
  });

  registerPart({
    .id = "hazmat",
    .slot = "bottom",
    .filed = filed("modern scifi wasteland"),
    .label = "Hazard suit legs",
    .about = "The legs of the hazard suit: loose coated cloth to the ankle, taped down the outside of each leg and round the knee, with a sealed cuff that goes over the boot.",
    .walks = {"labourer", "learned", "guard"},
    .tags = {"bulky", "onepiece"},
    .channels = HAZMAT(),
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const double B = LAYER.bottom + 0.001, LL = leg.length;
      seat(c, "main", B + 0.004);
      const double end = hazmatEnd(c), knee = leg.m("knee", 0.01);
      const Ease fold = creases(leg, knee, BACK, 0.005);
      const Fit off = [=](double th, double t) { return B + 0.008 + 0.007 * smoothstep(0, knee, t) + 0.002 * sin(th * 3 + t * 9) + (t > 0 ? fold(th, t) : 0); };
      trouserLegs(c, "main", end, [=](double, double th, double t) { return off(th, t); }, 0.005, finer(leg, knee, 28, 0.14), c.torn());
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const double o = outer(sgn);
        legLines(c, "ink", tube, sgn, off, end, {.stack = true});
        taped(c, tube, leg.m("knee", -0.24), end - 0.05 / LL, o - 0.07, o + 0.07, off);
        if (!c.ragged()) taped(c, tube, leg.m("knee", 0.07), leg.m("knee", 0.095), 0, TAU, off, 18);
        band(c, "seal", tube, end - 0.045 / LL, end + 0.002 / LL, 0, 0, {.steps = 3, .offset = sewnOn(off, 0.0008, 0.002)});
      });
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.035)), legCover(hazmatEnd(c))); },
  });

  registerPart({
    .id = "hazmathood",
    .slot = "hat",
    .filed = filed("modern scifi wasteland"),
    .label = "Hazard hood",
    .about = "The hood of the hazard suit: coated cloth over the whole head and down onto the collar, with a wide clear window taped in before the face and a round filter low at one side of it.",
    .walks = {"labourer", "learned", "guard"},
    .channels = {{"main", HAZMAT().at("main")}, {"tape", HAZMAT().at("tape")}, {"visor", {.label = "Window", .color = "#bfe3ea", .kind = "glass", .opacity = 0.34}}, {"filter", {.label = "Filter", .color = "#22242a", .kind = "rubber"}}, {"ink", INK}},
    .hat = HatDef{.line = 0.7, .hair = "hide", .hidesEars = true},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const double line = lineOf(c);
      const double g = gapOf(c, line - 0.03) + 0.012 * hs;
      const double W = 0.92, TOP = 0.74, LOW = 0.27;
      // it stands off the head and hangs in a few folds: over the crown, down to the collar all round, open only for the window
      const auto loose = [=](double k, double th) { return g + 0.006 * hs * sin(th * 5 + 1) * (1 - k) + (0.03 - 0.014 * near(th, FRONT, 1.4)) * hs * pow(1 - k, 1.5); };
      const auto inWin = [=](double th) { return smoothstep(0, 0.22, near(th, FRONT, W + 0.14)); };
      dome(c, "main", [=](double th) { return lerp(0.04, TOP, inWin(th)); }, loose, {}, 44, 22);
      c.loft("main", "head", {.from = 0.0, .to = LOW, .rows = 6, .cols = 22, .theta = V2{FRONT - W - 0.14, FRONT + W + 0.14}, .offset = [=](double k, double th) { return g + 0.02 * hs * near(th, FRONT, 1.2) * (1 - 0.4 * k); }, .lipEnd = 0.003});
      // its skirt, lying on the collar and the shoulders behind and at the sides
      const Tube& t = c.t.torso;
      c.loft("main", "torso", {.from = t.m("neckBase", -0.035), .to = t.m("neckBase", 0.09), .rows = 6, .cols = 26, .theta = V2{FRONT + 0.8, FRONT + TAU - 0.8}, .offset = [=](double k, double th) { return LAYER.outer + 0.006 + 0.012 * (1 - k) + 0.003 * sin(th * 7) * (1 - k); }, .lipStart = 0.004});
      const auto win = [=](double th) { return g + 0.016 * hs * pow(near(th, FRONT, 1.3), 0.7); };
      c.loft("visor", "head", {.from = LOW - 0.01, .to = TOP + 0.01, .rows = 8, .cols = 20, .theta = V2{FRONT - W - 0.04, FRONT + W + 0.04}, .offset = [=](double, double th) { return win(th); }});
      // the tape round the window
      const double r = 0.0048 * hs;
      const auto edge = [=](double th) { return win(th) + 0.002; };
      for (const double tt : {LOW, TOP}) piping(c, "tape", "head", [&](double f) { return V2{tt, FRONT - W + 2 * W * f}; }, edge, r, 20, 4);
      for (const double s : {1, -1}) piping(c, "tape", "head", [&](double f) { return V2{lerp(LOW, TOP, f), FRONT + s * W}; }, edge, r, 8, 4);
      if (c.torn()) return;
      // the filter: a short drum on the cheek of the hood
      const Pt at = onHead(c, LOW - 0.08, FRONT + 0.5, (g + 0.022 * hs) / hs);
      List<V2> drum{{0, 0.02}, {0.9, 0.02}, {1, 0.016}, {1, 0}, {0.8, -0.006}, {0.8, -0.02}, {0, -0.02}};
      for (V2& p : drum) p = {p[0] * 0.026 * hs, p[1] * hs};
      lathe(c.m("filter"), drum, facing(at.p, at.n), c.rigid(Head), {.cols = 12});
    },
  });
}

/** A vest full of pockets. */
void bringVest() {
  registerPart({
    .id = "workvest",
    .slot = "harness",
    .filed = filed("modern scifi wasteland"),
    .label = "Utility vest",
    .about = "A sleeveless vest covered in pockets, worn open over anything, with reflective strips; technicians, surveyors, loaders, fishers.",
    .walks = {"labourer", "townsfolk", "traveller", "learned"},
    .channels = {
      {"main", {.label = "Shell", .color = "#6d7466", .kind = "cloth"}},
      {"pocket", {.label = "Pockets", .color = "#5a6055", .kind = "cloth"}},
      {"trim", {.label = "Binding", .color = "#2c2f2b", .kind = "cloth"}},
      {"band", {.label = "Reflective strips", .color = "#d9dde0", .kind = "plastic"}},
      {"metal", {.label = "Snaps & ring", .color = "#a9adb3", .kind = "metal"}},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Dims& d = c.d;
      const double L = t.length;
      const Ease ease = topEase(c);
      const double G = topGap(c) + 0.0045;
      // cut away for the arms and to a V at the neck, worn open
      const Line line = [&t](double th) { return t.m("collar", 0.012 - 0.125 * (near(th, 0, 1.0) + near(th, PI, 1.0)) - 0.1 * max(0, 1 - offFront(th) / 0.8) - 0.012 * near(th, BACK, 0.9)); };
      const Fit fit = [=, s0 = t.m("chest", -0.02), s1 = t.m("chest", 0.05)](double th, double tt) { return G + ease(th, tt) + 0.007 * (near(th, 0, 1.25) + near(th, PI, 1.25)) * smoothstep(s0, s1, tt); };
      const double open = 0.1;
      const V2 round{FRONT + open, FRONT + TAU - open};
      const double hem = t.m("belt", 0.025);
      c.loft("main", "torso", {.from = hem, .to = line, .rows = 34, .theta = round, .offset = along(fit), .lipStart = 0.006, .lipEnd = 0.006});
      frontEdges(c, "trim", hem, line, open, G + 0.0006, max(0, topGap(c) - 0.003), ease);
      // bound all round
      const Off bound = [=](double k, double th, double tt) { return fit(th, tt) + 0.0006 + 0.0016 * sin(PI * k); };
      c.loft("trim", "torso", {.from = [=](double th) { return line(th) - 0.01 / L; }, .to = [=](double th) { return line(th) + 0.003 / L; }, .steps = 3, .theta = round, .offset = bound});
      band(c, "trim", "torso", hem, hem + 0.012 / L, 0, 0, {.steps = 3, .theta = round, .offset = bound});
      // a reflective strip across the shoulder blades and one on each side of the chest
      const auto strip = [&](double y0, double y1, double a0, double a1) { c.loft("band", "torso", {.from = t.tOf(y0), .to = t.tOf(y1), .cols = toInt(max(4, fx::round(((a1 - a0) / TAU) * 44))), .steps = 3, .theta = V2{a0, a1}, .offset = sewnOn(fit, 0.0008, 0.0012)}); };
      strip(d.chestY + 0.02, d.chestY + 0.05, BACK - 1.0, BACK + 1.0);
      for (const double s : {1, -1})
        if (!(c.torn() && s < 0)) strip(d.chestY + 0.035, d.chestY + 0.06, min(FRONT + s * 0.2, FRONT + s * 0.78), max(FRONT + s * 0.2, FRONT + s * 0.78));
      // pockets: two bellows pouches low down, one on the chest, a flat map pocket on the back
      const Fn<Skin(const Vec3& p)> sk = torsoSkin(c);
      const auto place = [&](double th, double y, double w, double h, double dep) {
        const Pt a = onTorso(c, th, y, fit(th, t.tOf(y)) + dep * 0.12);
        pouch(c, "pocket", "pocket", "metal", a, Y, w, h, dep, sk(a.p));
      };
      const double low = t.sOf(hem) + 0.062;
      for (const double s : {1, -1})
        if (!(c.torn() && s > 0)) place(FRONT + s * 0.52, low, 0.085, 0.085, 0.022);
      place(FRONT - 0.47, d.chestY - 0.03, 0.07, 0.07, 0.018);
      patch(c, "pocket", "torso", t.tOf(low - 0.045), t.tOf(d.chestY - 0.02), BACK - 0.72, BACK + 0.72, along(fit), 0.003, 6);
      rings(c, "trim", "torso", {t.tOf(d.chestY - 0.03)}, over(fit, 0.0034), 0.0016, BACK - 0.68, BACK + 0.68);
      // a ring on the right of the chest to clip things to
      const Pt r = onTorso(c, FRONT + 0.47, d.chestY - 0.015, fit(FRONT + 0.47, t.tOf(d.chestY - 0.015)) + 0.003);
      box(c.m("trim"), frame(r, Y), {0.018, 0.03, 0.003}, sk(r.p));
      box(c.m("metal"), frame({r.p.clone().add(Vec3(0, -0.02, 0)), r.n}, Y, 0.002), {0.022, 0.016, 0.004}, sk(r.p));
    },
  });
}

void bring() {
  bringAprons();
  bringCaps();
  bringSuits();
  bringHazards();
  bringVest();
}

/** A part in colours of its own. */
PartChoice dyed(const char* id, Named<Str> colors) { return PartSelection{.id = id, .colors = std::move(colors)}; }

}  // namespace

// ---- ordinary people --------------------------------------------------------------

const Named<EverydayPreset>& EVERYDAY_PRESETS() {
  static const Named<EverydayPreset> presets{
    {"Banker", {
      .theme = "historic",
      .walk = "gentry",
      .about = "A stout banker of the age of steam in a dark frock coat and a bowler hat, who has never once been in a hurry.",
      .config = {
        .age = "adult", .build = "heavy", .frame = "masculine", .features = "heavy",
        .colors = {{"skin", "#eec1a0"}, {"hair", "#5a4a3a"}, {"eyes", "#56708c"}},
        .face = {.mouth = "frown", .brows = "thick", .lines = "light"},
        .parts = {{"hair", "balding"}, {"beard", "moustache"}, {"hat", "bowler"}, {"top", dyed("coat", {{"main", "#26262b"}})}, {"bottom", dyed("trousers", {{"main", "#3a3a40"}})}, {"boots", "lowshoes"}, {"neck", "jabot"}},
        .condition = "pristine",
      },
    }},
    {"Miller", {
      .theme = "historic",
      .walk = "labourer",
      .about = "A stout miller, floured to the elbows, in a bib apron and a flat cap.",
      .config = {
        .age = "adult", .build = "heavy", .frame = "masculine", .features = "round",
        .colors = {{"skin", "#eec1a0"}, {"hair", "#b0733a"}, {"eyes", "#56708c"}},
        .face = {.mouth = "smile", .brows = "thick", .stubble = "light"},
        .parts = {
          {"hair", "balding"},
          {"beard", "chops"},
          {"hat", dyed("flatcap", {{"main", "#bdb39c"}, {"brim", "#a89e88"}})},
          {"top", dyed("peasant", {{"main", "#e2dccb"}, {"jerkin", "#8a6b47"}})},
          {"bottom", dyed("breeches", {{"main", "#6e5a44"}})},
          {"boots", "buckled"},
          {"harness", "apron"},
          {"hip", "pouches"},
        },
        .condition = "worn",
      },
    }},
    {"Pitman", {
      .theme = "historic",
      .walk = "labourer",
      .about = "A coal miner coming off shift, black to the eyes: a cloth cap with an oil lamp hooked on its front, a waistcoat over rolled sleeves, heavy boots.",
      .config = {
        .age = "adult", .build = "slight", .frame = "masculine", .features = "broad",
        .colors = {{"skin", "#e3b596"}, {"hair", "#2e2620"}, {"eyes", "#6d8296"}},
        .face = {.mouth = "neutral", .brows = "thick", .stubble = "heavy"},
        .parts = {
          {"hair", "short"},
          {"beard", "moustache"},
          {"hat", "minerscap"},
          {"top", dyed("vest", {{"main", "#3d3a36"}, {"shirt", "#b9b2a2"}})},
          {"bottom", dyed("trousers", {{"main", "#4a443c"}})},
          {"boots", dyed("workboots", {{"main", "#2b241d"}})},
          {"neck", dyed("bandana", {{"main", "#8a2f28"}})},
        },
        .condition = "ragged",
      },
    }},
    {"Farmer", {
      .theme = "historic",
      .walk = "labourer",
      .about = "A farm woman in a straw hat, a laced shirt, a long skirt and a waist apron, a kerchief at her throat.",
      .config = {
        .age = "adult", .build = "average", .frame = "feminine", .features = "broad",
        .colors = {{"skin", "#d39c75"}, {"hair", "#3a2618"}, {"eyes", "#4a3222"}},
        .face = {.mouth = "smile", .brows = "soft"},
        .parts = {
          {"hair", "ponytail"},
          {"hat", "straw"},
          {"top", dyed("peasant", {{"main", "#d8cfb4"}, {"jerkin", "#5f7045"}})},
          {"bottom", dyed("longskirt", {{"main", "#7a5a3c"}})},
          {"boots", "ankle"},
          {"harness", dyed("waistapron", {{"main", "#c9c0a6"}})},
          {"neck", dyed("bandana", {{"main", "#a8433a"}})},
        },
        .condition = "worn",
      },
    }},
    {"Smith", {
      .theme = "historic",
      .walk = "labourer",
      .about = "A blacksmith stripped to a leather apron, thick-armed and bearded, bracers on his forearms.",
      .config = {
        .age = "adult", .build = "heavy", .frame = "masculine", .features = "square",
        .body = {{"arms", 1.22}, {"shoulders", 1.06}},
        .colors = {{"skin", "#96603f"}, {"hair", "#16110e"}, {"eyes", "#3a2618"}},
        .face = {.mouth = "neutral", .brows = "thick", .lines = "heavy"},
        .parts = {{"hair", "buzz"}, {"beard", "full"}, {"bottom", dyed("breeches", {{"main", "#4a4038"}})}, {"boots", "tall"}, {"gloves", "bracers"}, {"harness", "smithapron"}, {"belt", "heavy"}},
        .condition = "worn",
      },
    }},
    {"Innkeeper", {
      .theme = "historic",
      .walk = "townsfolk",
      .about = "A broad, cheerful innkeeper in a waistcoat and a long skirt, an apron tied over them and a purse at her belt.",
      .config = {
        .age = "adult", .build = "heavy", .frame = "feminine", .features = "round",
        .colors = {{"skin", "#f6d7c0"}, {"hair", "#7a4a26"}, {"eyes", "#4d7a4a"}},
        .face = {.mouth = "smile", .brows = "soft"},
        .parts = {{"hair", "bun"}, {"top", dyed("vest", {{"main", "#6b2f3a"}, {"shirt", "#efe8d8"}})}, {"bottom", dyed("longskirt", {{"main", "#3f4a5c"}})}, {"boots", "buckled"}, {"harness", "waistapron"}, {"hip", "pouches"}},
        .condition = "pristine",
      },
    }},
    {"Carter", {
      .theme = "historic",
      .walk = "traveller",
      .about = "An old carter, thin and bent, in a patched tunic, a flat cap and a scarf, a lantern at his belt.",
      .config = {
        .age = "elder", .build = "slight", .frame = "masculine", .features = "lean",
        .colors = {{"skin", "#b97d56"}, {"eyes", "#6b5a3a"}},
        .face = {.mouth = "neutral", .brows = "worried"},
        .parts = {
          {"hair", "short"},
          {"beard", "moustache"},
          {"hat", "flatcap"},
          {"top", dyed("tunic", {{"main", "#5c6b4a"}})},
          {"bottom", dyed("breeches", {{"main", "#5a4a3a"}})},
          {"boots", "tall"},
          {"gloves", "short"},
          {"neck", dyed("scarf", {{"main", "#8a3f32"}})},
          {"hip", "lantern"},
          {"wear", "patched"},
        },
        .condition = "ragged",
      },
    }},
    {"Technician", {
      .theme = "scifi",
      .walk = "labourer",
      .about = "A station technician in a work coverall and a vest of pockets, a tool belt, a utility cap and safety glasses.",
      .config = {
        .age = "adult", .build = "average", .frame = "feminine", .features = "round",
        .colors = {{"skin", "#70442b"}, {"hair", "#16110e"}, {"eyes", "#3a2618"}},
        .face = {.mouth = "neutral", .brows = "soft"},
        .parts = {{"hair", "bun"}, {"hat", "utilitycap"}, {"glasses", "safety"}, {"top", "coverall"}, {"bottom", "coverall"}, {"boots", "workboots"}, {"gloves", "work"}, {"harness", "workvest"}, {"belt", "toolbelt"}, {"hip", "tools"}},
        .condition = "worn",
      },
    }},
    {"Tender", {
      .theme = "scifi",
      .walk = "labourer",
      .about = "An old hydroponics tender in a green crew jumpsuit and a stained apron, gloves on, a tablet at her hip.",
      .config = {
        .age = "elder", .build = "average", .frame = "feminine", .features = "lean",
        .colors = {{"skin", "#e8b592"}, {"hair", "#f3efe6"}, {"eyes", "#4d7a4a"}},
        .face = {.mouth = "smile", .brows = "soft"},
        .parts = {
          {"hair", "bob"},
          {"top", dyed("jumpsuit", {{"main", "#6f8f5a"}, {"panel", "#3f5a3a"}})},
          {"bottom", dyed("jumpsuit", {{"main", "#6f8f5a"}, {"panel", "#3f5a3a"}})},
          {"boots", "runner"},
          {"gloves", "work"},
          {"harness", dyed("apron", {{"main", "#b9b89a"}, {"tie", "#8f8e74"}, {"pocket", "#aead90"}})},
          {"hip", "datapad"},
        },
        .condition = "worn",
      },
    }},
    {"Medic", {
      .theme = "scifi",
      .walk = "learned",
      .about = "A slight young medic in scrubs, examination gloves on, a pass round his neck and a display at one eye.",
      .config = {
        .age = "adult", .build = "slight", .frame = "masculine", .features = "long",
        .colors = {{"skin", "#d39c75"}, {"hair", "#d9a760"}, {"eyes", "#56708c"}},
        .face = {.mouth = "neutral", .brows = "thin"},
        .parts = {{"hair", "short"}, {"glasses", "hud"}, {"top", "scrubs"}, {"bottom", dyed("slacks", {{"main", "#42857f"}})}, {"boots", "runner"}, {"gloves", "latex"}, {"neck", "lanyard"}, {"arms", "wristcomp"}, {"hip", "datapad"}},
        .condition = "pristine",
      },
    }},
    {"Clerk", {
      .theme = "scifi",
      .walk = "townsfolk",
      .about = "A heavy, balding records clerk in a grey crew jumpsuit, a headset on and a slate at his hip.",
      .config = {
        .age = "adult", .build = "heavy", .frame = "masculine", .features = "heavy",
        .colors = {{"skin", "#4c2d1c"}, {"hair", "#16110e"}, {"eyes", "#3a2618"}},
        .face = {.mouth = "neutral", .brows = "soft", .eyes = "sleepy"},
        .parts = {
          {"hair", "balding"},
          {"beard", "goatee"},
          {"hat", "commset"},
          {"top", dyed("jumpsuit", {{"main", "#8a8f96"}, {"panel", "#4a4f57"}})},
          {"bottom", dyed("jumpsuit", {{"main", "#8a8f96"}, {"panel", "#4a4f57"}})},
          {"boots", "runner"},
          {"neck", "lanyard"},
          {"hip", "datapad"},
        },
        .condition = "pristine",
      },
    }},
    {"Hauler", {
      .theme = "scifi",
      .walk = "labourer",
      .about = "A cargo hauler in an orange coverall under a lifting frame, hard hat, knee pads and heavy gloves.",
      .config = {
        .age = "adult", .build = "athletic", .frame = "masculine", .features = "square",
        .colors = {{"skin", "#b97d56"}, {"hair", "#3a2618"}, {"eyes", "#4a3222"}},
        .face = {.mouth = "neutral", .brows = "thick", .stubble = "heavy"},
        .parts = {
          {"hair", "buzz"},
          {"hat", "hardhat"},
          {"top", dyed("coverall", {{"main", "#c9742b"}, {"pocket", "#a85f22"}})},
          {"bottom", dyed("coverall", {{"main", "#c9742b"}, {"pocket", "#a85f22"}})},
          {"boots", "magboots"},
          {"gloves", "work"},
          {"harness", "exoframe"},
          {"legs", "kneepads"},
          {"belt", "utility"},
          {"wear", "battered"},
        },
        .condition = "worn",
      },
    }},
    {"Shopkeeper", {
      .theme = "modern",
      .walk = "townsfolk",
      .about = "An elderly grocer, balding, with a moustache and round glasses, a green apron over shirt and trousers.",
      .config = {
        .age = "elder", .build = "average", .frame = "masculine", .features = "round",
        .colors = {{"skin", "#eec1a0"}, {"eyes", "#6f7a80"}},
        .face = {.mouth = "smile", .brows = "thick"},
        .parts = {
          {"hair", "balding"},
          {"beard", "moustache"},
          {"glasses", "round"},
          {"top", dyed("shirt", {{"main", "#dfe6ee"}})},
          {"bottom", dyed("slacks", {{"main", "#4a4640"}})},
          {"boots", "oxfords"},
          {"harness", dyed("apron", {{"main", "#3f5a45"}, {"tie", "#2f4434"}, {"pocket", "#37503d"}})},
          {"arms", "watch"},
        },
        .condition = "pristine",
      },
    }},
    {"Surgeon", {
      .theme = "modern",
      .walk = "learned",
      .about = "A surgeon scrubbed and gowned for the theatre: a green gown tied at the back, a cap, a mask, thin gloves, hands held where they touch nothing.",
      .config = {
        .age = "adult", .build = "average", .frame = "masculine", .features = "long",
        .colors = {{"skin", "#c99a72"}, {"hair", "#2a2422"}, {"eyes", "#3a4a5a"}},
        .face = {.mouth = "neutral", .brows = "thick", .lines = "light"},
        .parts = {
          {"hair", "short"},
          {"hat", "scrubcap"},
          {"mask", dyed("surgical", {{"main", "#bfe0dc"}})},
          {"top", "surgeongown"},
          {"bottom", dyed("slacks", {{"main", "#4f9d98"}})},
          {"boots", dyed("sneakers", {{"main", "#f1efe8"}})},
          {"gloves", dyed("latex", {{"main", "#e9e2c8"}})},
        },
        .condition = "pristine",
      },
    }},
    {"Cleaner", {
      .theme = "modern",
      .walk = "labourer",
      .about = "A cleaner on the early shift: a blue tabard bound in white over a polo shirt, dark trousers, trainers, rubber gloves and a headband.",
      .config = {
        .age = "adult", .build = "average", .frame = "feminine", .features = "round",
        .colors = {{"skin", "#b9825c"}, {"hair", "#2a1d14"}, {"eyes", "#3a2618"}},
        .face = {.mouth = "neutral", .brows = "thin", .lines = "light"},
        .parts = {
          {"hair", "bun"},
          {"hat", dyed("headband", {{"main", "#e6e9ec"}})},
          {"top", dyed("polo", {{"main", "#d9dde0"}})},
          {"bottom", dyed("slacks", {{"main", "#2b2e33"}})},
          {"boots", "sneakers"},
          {"harness", "tabard"},
          {"gloves", dyed("latex", {{"main", "#e0c23a"}})},
        },
      },
    }},
    {"Postie", {
      .theme = "modern",
      .walk = "traveller",
      .about = "A postal carrier on the round: a cap, a pale uniform shirt with shoulder straps, shorts in any weather, trainers and a bag across the body.",
      .config = {
        .age = "adult", .build = "slight", .frame = "masculine", .features = "long",
        .colors = {{"skin", "#e0b18c"}, {"hair", "#8a5a32"}, {"eyes", "#3a4a5a"}},
        .face = {.mouth = "smile", .brows = "thin"},
        .parts = {
          {"hair", "short"},
          {"hat", dyed("cap", {{"main", "#27405e"}, {"brim", "#1f334b"}})},
          {"top", dyed("dutyshirt", {{"main", "#a9c1dc"}, {"trim", "#8fa9c6"}})},
          {"bottom", dyed("shorts", {{"main", "#27405e"}, {"band", "#1f334b"}})},
          {"boots", "sneakers"},
          {"back", dyed("messenger", {{"main", "#a8322c"}, {"flap", "#8c2a25"}})},
          {"arms", "watch"},
        },
      },
    }},
    {"Airliner", {
      .theme = "modern",
      .walk = "gentry",
      .about = "An airline captain walking to the gate: a peaked cap with a gold band, a white shirt with dark shoulder straps, a dark tie, navy trousers and polished shoes.",
      .config = {
        .age = "adult", .build = "average", .frame = "masculine", .features = "square",
        .colors = {{"skin", "#c99a72"}, {"hair", "#5a5a5c"}, {"eyes", "#3a4a5a"}},
        .face = {.mouth = "smile", .brows = "thick", .lines = "light"},
        .parts = {
          {"hair", "short"},
          {"hat", dyed("peaked", {{"main", "#1b2238"}, {"panel", "#c9a44a"}})},
          {"top", dyed("dutyshirt", {{"main", "#eef0f2"}, {"trim", "#1b2238"}})},
          {"bottom", dyed("slacks", {{"main", "#1b2238"}})},
          {"boots", dyed("oxfords", {{"main", "#17181b"}})},
          {"neck", dyed("tie", {{"main", "#1b2238"}})},
          {"arms", "watch"},
        },
      },
    }},
    {"Doctor", {
      .theme = "modern",
      .walk = "learned",
      .about = "A family doctor at the end of a long surgery: a white coat over a shirt, round glasses, a stethoscope slung round her neck.",
      .config = {
        .age = "adult", .build = "average", .frame = "feminine", .features = "long",
        .colors = {{"skin", "#e8c3a4"}, {"hair", "#6b4a2e"}, {"eyes", "#4d6a4a"}},
        .face = {.mouth = "neutral", .brows = "thin", .lashes = "full"},
        .parts = {
          {"hair", "bob"},
          {"glasses", "round"},
          {"top", dyed("labcoat", {{"shirt", "#8fb0c9"}})},
          {"bottom", dyed("slacks", {{"main", "#3a3f4a"}})},
          {"boots", dyed("loafers", {{"main", "#3a2a20"}})},
          {"neck", "stethoscope"},
          {"arms", "watch"},
        },
        .condition = "pristine",
      },
    }},
    {"Nurse", {
      .theme = "modern",
      .walk = "learned",
      .about = "A nurse in blue scrubs and trainers, hair in a bun, a pass round her neck and a watch on her wrist.",
      .config = {
        .age = "adult", .build = "average", .frame = "feminine", .features = "heart",
        .colors = {{"skin", "#96603f"}, {"hair", "#16110e"}, {"eyes", "#3a2618"}},
        .face = {.mouth = "smile", .brows = "thin"},
        .parts = {{"hair", "bun"}, {"top", dyed("scrubs", {{"main", "#5b8fc7"}, {"trim", "#4a78a8"}})}, {"bottom", dyed("slacks", {{"main", "#4f7fb3"}})}, {"boots", "sneakers"}, {"neck", "lanyard"}, {"arms", "watch"}},
        .condition = "pristine",
      },
    }},
    {"Driver", {
      .theme = "modern",
      .walk = "labourer",
      .about = "A heavy-set lorry driver in a checked overshirt, jeans, a cap and sunglasses, keys on his belt.",
      .config = {
        .age = "adult", .build = "heavy", .frame = "masculine", .features = "heavy",
        .colors = {{"skin", "#e8b592"}, {"hair", "#7a4a26"}, {"eyes", "#56708c"}},
        .face = {.mouth = "neutral", .brows = "thick", .stubble = "heavy"},
        .parts = {{"hair", "short"}, {"hat", "cap"}, {"glasses", "aviator"}, {"top", "flannel"}, {"bottom", "jeans"}, {"boots", "workboots"}, {"hip", "keys"}, {"arms", "watch"}},
        .condition = "worn",
      },
    }},
    {"Schoolkid", {
      .theme = "modern",
      .walk = "townsfolk",
      .about = "A ten-year-old on the way to school: pigtails, a yellow hoodie, jeans, trainers and a rucksack.",
      .config = {
        .age = "child", .frame = "feminine",
        .colors = {{"skin", "#b97d56"}, {"hair", "#3a2618"}, {"eyes", "#4a3222"}},
        .face = {.mouth = "smile"},
        .parts = {{"hair", "pigtails"}, {"top", dyed("hoodie", {{"main", "#d9a441"}})}, {"bottom", "jeans"}, {"boots", "sneakers"}, {"back", "backpack"}},
        .condition = "pristine",
      },
    }},
    {"Pensioner", {
      .theme = "modern",
      .walk = "townsfolk",
      .about = "A small, stooped old woman in a sweater, a long skirt and a scarf, white hair in a bun, round glasses.",
      .config = {
        .age = "elder", .build = "slight", .frame = "feminine", .features = "long",
        .colors = {{"skin", "#f6d7c0"}, {"hair", "#f3efe6"}, {"eyes", "#56708c"}},
        .face = {.mouth = "smile", .brows = "thin"},
        .parts = {{"hair", "bun"}, {"glasses", "round"}, {"top", dyed("longsleeve", {{"main", "#8a5a6b"}})}, {"bottom", dyed("longskirt", {{"main", "#4f4a44"}})}, {"boots", "ankle"}, {"neck", dyed("scarf", {{"main", "#5f7d95"}})}},
        .condition = "worn",
      },
    }},
    {"Trader", {
      .theme = "wasteland",
      .walk = "townsfolk",
      .about = "A wasteland market trader: a big woman in a long coat and a scarf, pouches on a wrapped belt, a pack on her back.",
      .config = {
        .age = "adult", .build = "heavy", .frame = "feminine", .features = "round",
        .colors = {{"skin", "#70442b"}, {"hair", "#16110e"}, {"eyes", "#3a2618"}},
        .face = {.mouth = "smile", .brows = "thick"},
        .parts = {
          {"hair", "afro"},
          {"glasses", "aviator"},
          {"top", dyed("coat", {{"main", "#6b5a48"}})},
          {"bottom", "jeans"},
          {"boots", "tall"},
          {"neck", dyed("scarf", {{"main", "#b0733a"}})},
          {"belt", "wrap"},
          {"hip", "pouches"},
          {"back", "backpack"},
        },
        .condition = "worn",
      },
    }},
    {"Grower", {
      .theme = "wasteland",
      .walk = "labourer",
      .about = "An old grower who keeps a patch of the wasteland green: straw hat, checked shirt, bib overalls, rubber boots.",
      .config = {
        .age = "elder", .build = "slight", .frame = "masculine", .features = "hawk",
        .colors = {{"skin", "#d39c75"}, {"eyes", "#6b5a3a"}},
        .face = {.mouth = "neutral", .brows = "thick"},
        .parts = {{"hair", "balding"}, {"beard", "full"}, {"hat", "straw"}, {"top", "flannel"}, {"bottom", "overalls"}, {"boots", "wellies"}, {"gloves", "work"}, {"hip", "canteen"}, {"wear", "patched"}},
        .condition = "ragged",
      },
    }},
    {"Cook", {
      .theme = "modern",
      .walk = "labourer",
      .about = "A kitchen cook in whites: a double-breasted coat, a tall pleated hat, a waist apron and check-dark trousers.",
      .config = {
        .age = "adult", .build = "heavy", .frame = "masculine", .features = "round",
        .colors = {{"skin", "#e0ac86"}, {"hair", "#2a1d14"}, {"eyes", "#4a3222"}},
        .face = {.mouth = "smile", .brows = "thick", .stubble = "light"},
        .parts = {{"hair", "buzz"}, {"hat", "toque"}, {"top", "chefcoat"}, {"bottom", dyed("slacks", {{"main", "#33363c"}})}, {"boots", dyed("workboots", {{"main", "#26282b"}})}, {"harness", dyed("waistapron", {{"main", "#e9e6dc"}})}},
        .condition = "worn",
      },
    }},
    {"Baker", {
      .theme = "modern",
      .walk = "labourer",
      .about = "A baker at four in the morning, flour to the elbows: a white cap tied at the back, a tee, a bib apron, pale trousers.",
      .config = {
        .age = "adult", .build = "average", .frame = "feminine", .features = "round",
        .colors = {{"skin", "#c98f66"}, {"hair", "#3a2418"}, {"eyes", "#3a2618"}},
        .face = {.mouth = "smile", .brows = "soft", .lashes = "full"},
        .parts = {
          {"hair", "bun"},
          {"hat", dyed("scrubcap", {{"main", "#f1efe8"}, {"trim", "#e0ddd2"}})},
          {"top", dyed("tee", {{"main", "#f1efe8"}})},
          {"bottom", dyed("slacks", {{"main", "#cfc9b8"}})},
          {"boots", dyed("sneakers", {{"main", "#e8e4da"}})},
          {"harness", dyed("apron", {{"main", "#e9e6dc"}, {"tie", "#d6d2c6"}, {"pocket", "#dedacd"}})},
        },
        .condition = "worn",
      },
    }},
    {"Waiter", {
      .theme = "modern",
      .walk = "townsfolk",
      .about = "A slight, quick waiter in a black waistcoat over a white shirt, a long dark apron tied at the waist.",
      .config = {
        .age = "adult", .build = "slight", .frame = "masculine", .features = "fine",
        .colors = {{"skin", "#c9966a"}, {"hair", "#1c1512"}, {"eyes", "#3a2a1c"}},
        .face = {.mouth = "smile", .brows = "thin"},
        .parts = {
          {"hair", "quiff"},
          {"top", dyed("vest", {{"main", "#1c1c20"}, {"shirt", "#f1efe8"}})},
          {"bottom", dyed("slacks", {{"main", "#1c1c20"}})},
          {"boots", dyed("workboots", {{"main", "#17181b"}})},
          {"harness", dyed("waistapron", {{"main", "#26262b"}})},
        },
        .condition = "pristine",
      },
    }},
    {"Watchman", {
      .theme = "modern",
      .walk = "guard",
      .about = "A heavy night watchman at a gate: a grey uniform shirt, a peaked cap, a torch and a radio on his belt.",
      .config = {
        .age = "adult", .build = "heavy", .frame = "masculine", .features = "heavy",
        .colors = {{"skin", "#7a4a2c"}, {"hair", "#16110e"}, {"eyes", "#3a2618"}},
        .face = {.mouth = "neutral", .brows = "thick", .eyes = "sleepy", .stubble = "light"},
        .parts = {
          {"hair", "buzz"},
          {"hat", dyed("peaked", {{"main", "#2b2e33"}})},
          {"top", dyed("dutyshirt", {{"main", "#8d9399"}})},
          {"bottom", dyed("slacks", {{"main", "#2b2e33"}})},
          {"boots", dyed("workboots", {{"main", "#1b1c1f"}})},
          {"belt", dyed("utility", {{"main", "#17181b"}, {"pouch", "#202227"}})},
          {"hip", "radio"},
        },
        .condition = "worn",
      },
    }},
    {"Manager", {
      .theme = "modern",
      .walk = "townsfolk",
      .about = "Somebody who runs the floor of an office or a shop: a blazer over an open-necked shirt, chinos, polished shoes and a lanyard.",
      .config = {
        .age = "adult", .build = "average", .features = "even",
        .colors = {{"skin", "#c99a78"}, {"hair", "#3a2a1c"}, {"eyes", "#4a5a6a"}},
        .face = {.mouth = "smile", .brows = "thick"},
        .parts = {{"hair", "short"}, {"top", "blazer"}, {"bottom", "chinos"}, {"boots", "oxfords"}, {"neck", "lanyard"}, {"glasses", "round"}},
      },
    }},
    {"Teacher", {
      .theme = "modern",
      .walk = "learned",
      .about = "A teacher on an ordinary school day: a blouse with full sleeves tucked into dark trousers, flat shoes, hair up.",
      .config = {
        .age = "adult", .build = "slight", .frame = "feminine", .features = "fine",
        .colors = {{"skin", "#e0b494"}, {"hair", "#6a4a30"}, {"eyes", "#4a6a4a"}},
        .face = {.mouth = "smile", .brows = "thin", .lashes = "full"},
        .parts = {{"hair", "bun"}, {"top", "blouse"}, {"bottom", dyed("slacks", {{"main", "#2c3344"}})}, {"boots", "oxfords"}},
      },
    }},
    {"Daytripper", {
      .theme = "modern",
      .walk = "traveller",
      .about = "Somebody out for a day at the sea: a yellow sundress, a wide straw hat, a bag over the shoulder.",
      .config = {
        .age = "adult", .build = "average", .frame = "feminine", .features = "round",
        .colors = {{"skin", "#a8714a"}, {"hair", "#1c1512"}, {"eyes", "#3a2618"}},
        .face = {.mouth = "smile", .brows = "soft", .lashes = "full"},
        .parts = {{"hair", "ponytail"}, {"hat", "straw"}, {"top", "sundress"}, {"bottom", "briefs"}, {"boots", "hightops"}, {"back", "messenger"}},
      },
    }},
    {"Warden", {
      .theme = "modern",
      .walk = "guard",
      .about = "An air-raid warden of the last great war: a belted trench coat, a steel helmet, stout boots, and a torch on the belt.",
      .config = {
        .age = "elder", .build = "average", .features = "long",
        .colors = {{"skin", "#e0b494"}, {"hair", "#b9b3a6"}, {"eyes", "#56708c"}},
        .face = {.mouth = "frown", .brows = "thick", .lines = "heavy"},
        .parts = {{"hair", "balding"}, {"beard", "moustache"}, {"hat", "steelhelmet"}, {"top", dyed("trenchcoat", {{"main", "#4a5340"}, {"trim", "#3f4736"}})}, {"bottom", "slacks"}, {"boots", "workboots"}, {"hip", "flashlight"}},
      },
    }},
    {"Footballer", {
      .theme = "modern",
      .walk = "performer",
      .about = "A player in the shirt of a side nobody has heard of: stripes, shorts, trainers, and a headband against the sweat.",
      .config = {
        .age = "adult", .build = "athletic", .features = "square",
        .colors = {{"skin", "#b9825a"}, {"hair", "#1c1512"}, {"eyes", "#3a2618"}},
        .face = {.mouth = "smile", .brows = "thick"},
        .parts = {{"hair", "short"}, {"hat", "headband"}, {"top", "jersey"}, {"bottom", dyed("shorts", {{"main", "#1f2328"}, {"band", "#f1efe8"}})}, {"boots", dyed("sneakers", {{"main", "#1f2328"}, {"accent", "#c2302c"}})}},
      },
    }},
    {"Blackbelt", {
      .theme = "modern",
      .walk = "performer",
      .about = "Somebody who has trained on the mat for twenty years: a heavy white jacket and trousers, bare feet, a black belt.",
      .config = {
        .age = "adult", .build = "slight", .frame = "feminine", .features = "long",
        .colors = {{"skin", "#e2b996"}, {"hair", "#16110e"}, {"eyes", "#2e2018"}},
        .face = {.mouth = "neutral", .brows = "thin", .lashes = "full"},
        .parts = {{"hair", "ponytail"}, {"top", "gi"}, {"bottom", "gipants"}},
      },
    }},
    {"Coach", {
      .theme = "modern",
      .walk = "learned",
      .about = "The coach on the touchline: a track jacket zipped to the chin, track pants, a cap, and a whistle that is never far.",
      .config = {
        .age = "elder", .build = "heavy", .features = "round",
        .colors = {{"skin", "#d8a98a"}, {"hair", "#8f8a80"}, {"eyes", "#56708c"}},
        .face = {.mouth = "frown", .brows = "thick", .lines = "light"},
        .parts = {{"hair", "balding"}, {"hat", "cap"}, {"top", dyed("tracktop", {{"main", "#1f6b4a"}, {"trim", "#174f37"}})}, {"bottom", dyed("joggers", {{"main", "#2b2e33"}, {"rib", "#232629"}})}, {"boots", "sneakers"}},
      },
    }},
    {"Bosun", {
      .theme = "modern",
      .walk = "labourer",
      .about = "A boatswain ashore between ships: a pea coat with the collar up over a roll-neck, a knitted cap, sea boots, and a voice that carries the length of a quay.",
      .config = {
        .age = "adult", .build = "heavy", .features = "heavy",
        .colors = {{"skin", "#c9966e"}, {"hair", "#6a6a6a"}, {"eyes", "#56708c"}},
        .face = {.mouth = "neutral", .brows = "thick", .lines = "light"},
        .parts = {{"hair", "short"}, {"beard", "full"}, {"hat", dyed("beanie", {{"main", "#2b3442"}})}, {"top", "peacoat"}, {"bottom", dyed("slacks", {{"main", "#2a2d33"}})}, {"boots", dyed("wellies", {{"main", "#1d1f22"}})}},
      },
    }},
    {"Rating", {
      .theme = "modern",
      .walk = "guard",
      .about = "A rating of a navy of the last century: a serge jumper with its broad collar, bell-bottoms and a round cap with a ribbon.",
      .config = {
        .age = "adult", .build = "athletic", .features = "square",
        .colors = {{"skin", "#d9a982"}, {"hair", "#3a2a1c"}, {"eyes", "#56708c"}},
        .face = {.mouth = "neutral", .brows = "soft"},
        .parts = {{"hair", "short"}, {"hat", "sailorcap"}, {"top", "sailorjumper"}, {"bottom", "bellbottoms"}, {"boots", dyed("oxfords", {{"main", "#17171b"}})}},
      },
    }},
    {"Conscript", {
      .theme = "modern",
      .walk = "guard",
      .about = "A conscript of the middle of the last century: a wool field tunic, canvas webbing with its pouches, a side cap and nailed boots.",
      .config = {
        .age = "adult", .build = "average", .features = "round",
        .colors = {{"skin", "#e0b494"}, {"hair", "#6a4a2c"}, {"eyes", "#56708c"}},
        .face = {.mouth = "neutral", .brows = "soft"},
        .parts = {{"hair", "short"}, {"hat", "sidecap"}, {"top", "fieldtunic"}, {"bottom", dyed("slacks", {{"main", "#6b6a47"}})}, {"boots", "combat"}, {"harness", "webbing"}},
      },
    }},
    {"Sentry", {
      .theme = "modern",
      .walk = "guard",
      .about = "A sentry on a winter night: a greatcoat with its collar up, a steel helmet, a scarf, thick gloves, and a long wait for the relief.",
      .config = {
        .age = "adult", .build = "heavy", .features = "long",
        .colors = {{"skin", "#d8a98a"}, {"hair", "#2a1c12"}, {"eyes", "#4a3222"}},
        .face = {.mouth = "frown", .brows = "thick", .stubble = "light"},
        .parts = {{"hair", "short"}, {"hat", "steelhelmet"}, {"top", "greatcoat"}, {"bottom", dyed("slacks", {{"main", "#5a6068"}})}, {"boots", "combat"}, {"neck", "scarf"}, {"gloves", "short"}, {"harness", "webbing"}},
      },
    }},
    {"Commuter", {
      .theme = "modern",
      .walk = "townsfolk",
      .about = "A commuter on a cold morning: a quilted jacket over a roll-neck, jeans, a scarf and a messenger bag.",
      .config = {
        .age = "adult", .build = "average", .frame = "feminine", .features = "heart",
        .colors = {{"skin", "#a8714a"}, {"hair", "#1c1512"}, {"eyes", "#3a2618"}},
        .face = {.mouth = "neutral", .brows = "soft"},
        .parts = {{"hair", "bun"}, {"top", dyed("puffer", {{"main", "#3d6a8a"}})}, {"bottom", "jeans"}, {"boots", "ankle"}, {"neck", dyed("scarf", {{"main", "#c9b27a"}})}, {"back", "messenger"}},
      },
    }},
    {"Jogger", {
      .theme = "modern",
      .walk = "townsfolk",
      .about = "A runner out before work: a polo shirt, striped leggings, running shoes, her hair tied back.",
      .config = {
        .age = "adult", .build = "slight", .frame = "feminine", .features = "fine",
        .colors = {{"skin", "#eec1a0"}, {"hair", "#b0733a"}, {"eyes", "#56708c"}},
        .face = {.mouth = "smile", .brows = "soft"},
        .parts = {{"hair", "ponytail"}, {"top", dyed("polo", {{"main", "#d9dde2"}, {"trim", "#c2532f"}})}, {"bottom", "leggings"}, {"boots", "sneakers"}, {"hip", "fannypack"}},
      },
    }},
    {"Forester", {
      .theme = "modern",
      .walk = "guard",
      .about = "A ranger of a park or a forest: a stiff flat-brimmed hat, a uniform shirt with a shield, field trousers and boots that have walked the boundary.",
      .config = {
        .age = "adult", .build = "athletic", .features = "long",
        .colors = {{"skin", "#c99872"}, {"hair", "#4a3222"}, {"eyes", "#4a5a3a"}},
        .face = {.mouth = "neutral", .brows = "soft", .lines = "light"},
        .parts = {{"hair", "short"}, {"hat", "campaignhat"}, {"top", dyed("dutyshirt", {{"main", "#8f9a78"}})}, {"bottom", dyed("cargo", {{"main", "#4f5a3f"}})}, {"boots", dyed("workboots", {{"main", "#4a3626"}})}},
      },
    }},
    {"Aviator", {
      .theme = "modern",
      .walk = "traveller",
      .about = "A flier of the days of open cockpits: a leather helmet with its flaps down, goggles, a short leather jacket, a white scarf and tall boots.",
      .config = {
        .age = "adult", .build = "slight", .frame = "feminine", .features = "heart",
        .colors = {{"skin", "#e2b896"}, {"hair", "#7a4a26"}, {"eyes", "#56708c"}},
        .face = {.mouth = "smile", .brows = "thin", .lashes = "full"},
        .parts = {
          {"hair", "bob"},
          {"hat", "flyingcap"},
          {"glasses", "goggles"},
          {"top", dyed("bomber", {{"main", "#5a3c26"}})},
          {"bottom", dyed("cargo", {{"main", "#8a7a58"}})},
          {"boots", dyed("tall", {{"main", "#3a2a1e"}})},
          {"neck", dyed("scarf", {{"main", "#efe9d8"}})},
        },
      },
    }},
    {"Riotguard", {
      .theme = "modern",
      .walk = "guard",
      .about = "One of a line across a street: a helmet with its visor down, a vest over a dark shirt, pads at the elbows and the knees, heavy gloves.",
      .config = {
        .age = "adult", .build = "athletic", .features = "heavy",
        .colors = {{"skin", "#b98a66"}, {"hair", "#2a1d14"}, {"eyes", "#3a4a5a"}},
        .face = {.mouth = "neutral", .brows = "thick"},
        .parts = {
          {"hair", "buzz"},
          {"hat", "riothelmet"},
          {"top", dyed("dutyshirt", {{"main", "#232a3a"}})},
          {"bottom", dyed("slacks", {{"main", "#1b2030"}})},
          {"boots", dyed("combat", {{"main", "#1b1c1f"}})},
          {"harness", "stabvest"},
          {"belt", dyed("utility", {{"main", "#17181b"}, {"pouch", "#202227"}})},
          {"gloves", "tactical"},
          {"arms", "elbowpads"},
          {"legs", "kneebraces"},
        },
      },
    }},
    {"Constable", {
      .theme = "modern",
      .walk = "guard",
      .about = "A constable on the beat: a peaked cap, a pale uniform shirt with shoulder straps and a shield, a stab vest over it, dark trousers and a loaded belt.",
      .config = {
        .age = "adult", .build = "athletic", .frame = "masculine", .features = "square",
        .colors = {{"skin", "#c98f66"}, {"hair", "#2a1d14"}, {"eyes", "#4a3222"}},
        .face = {.mouth = "neutral", .brows = "thick"},
        .parts = {
          {"hair", "buzz"},
          {"hat", dyed("peaked", {{"main", "#1f2a44"}})},
          {"top", "dutyshirt"},
          {"bottom", dyed("slacks", {{"main", "#1f2a44"}})},
          {"boots", dyed("combat", {{"main", "#1b1c1f"}})},
          {"harness", "stabvest"},
          {"belt", dyed("utility", {{"main", "#17181b"}, {"pouch", "#202227"}})},
          {"hip", "radio"},
        },
      },
    }},
    {"Firefighter", {
      .theme = "modern",
      .walk = "labourer",
      .about = "A firefighter in turnout gear: a helmet with a long neck brim, a heavy banded coat and overtrousers, rubber boots and work gloves, an air cylinder on her back.",
      .config = {
        .age = "adult", .build = "athletic", .frame = "feminine", .features = "broad",
        .colors = {{"skin", "#eec1a0"}, {"hair", "#8a4a2a"}, {"eyes", "#56708c"}},
        .face = {.mouth = "neutral", .brows = "soft"},
        .parts = {{"hair", "bun"}, {"hat", "firehelmet"}, {"top", "turnout"}, {"bottom", "turnouttrousers"}, {"boots", dyed("wellies", {{"main", "#1d1e20"}})}, {"gloves", "work"}, {"back", "breathingset"}},
        .condition = "worn",
      },
    }},
    {"Paramedic", {
      .theme = "modern",
      .walk = "learned",
      .about = "An ambulance paramedic: a green uniform shirt and cargo trousers, latex gloves, a radio at the hip and a bag over the shoulder.",
      .config = {
        .age = "adult", .build = "average", .frame = "masculine", .features = "even",
        .colors = {{"skin", "#8a5a3a"}, {"hair", "#16110e"}, {"eyes", "#3a2618"}},
        .face = {.mouth = "smile", .brows = "soft", .stubble = "light"},
        .parts = {
          {"hair", "short"},
          {"top", dyed("dutyshirt", {{"main", "#3f7a5c"}, {"trim", "#366b50"}, {"strip", "#e9edf0"}, {"buttons", "#24483a"}})},
          {"bottom", dyed("cargo", {{"main", "#356a50"}, {"pocket", "#2f5e47"}})},
          {"boots", dyed("workboots", {{"main", "#26282b"}})},
          {"gloves", dyed("latex", {{"main", "#6f9fd0"}})},
          {"hip", "radio"},
          {"back", dyed("messenger", {{"main", "#2f5e47"}})},
        },
      },
    }},
    {"Soldier", {
      .theme = "modern",
      .walk = "guard",
      .about = "An infantry soldier off the line: a field jacket with four pockets, cargo trousers, combat boots, a beret and dog tags.",
      .config = {
        .age = "adult", .build = "athletic", .frame = "masculine", .features = "lean",
        .colors = {{"skin", "#d39c75"}, {"hair", "#3a2618"}, {"eyes", "#6b5a3a"}},
        .face = {.mouth = "neutral", .brows = "thick", .stubble = "heavy"},
        .parts = {
          {"hair", "buzz"},
          {"hat", dyed("beret", {{"main", "#4a2a26"}})},
          {"top", "fieldjacket"},
          {"bottom", dyed("cargo", {{"main", "#5b634a"}, {"pocket", "#525a42"}})},
          {"boots", "combat"},
          {"neck", "dogtags"},
          {"belt", dyed("utility", {{"main", "#3a3f31"}, {"pouch", "#4c533e"}})},
        },
        .condition = "worn",
      },
    }},
    {"Potter", {
      .theme = "ancient",
      .walk = "labourer",
      .about = "A potter from the street of kilns: a pinned linen tunic gone grey with slip, a cloth apron at the waist, bare arms and sandals.",
      .config = {
        .age = "adult", .build = "athletic", .frame = "masculine", .features = "broad",
        .colors = {{"skin", "#c48f63"}, {"hair", "#1e1611"}, {"eyes", "#3a2a1c"}},
        .face = {.mouth = "smile", .brows = "thick", .stubble = "light"},
        .parts = {{"hair", "short"}, {"beard", "full"}, {"top", dyed("chiton", {{"main", "#d6cdb8"}, {"trim", "#8a5a3a"}})}, {"bottom", "briefs"}, {"boots", "sandals"}, {"harness", dyed("waistapron", {{"main", "#9a8468"}})}, {"arms", "wraps"}},
        .condition = "worn",
      },
    }},
    {"Matron", {
      .theme = "ancient",
      .walk = "townsfolk",
      .about = "The mistress of a town house on her way to the market: a long saffron peplos with a pale border, a shawl, a necklace and her hair pinned up.",
      .config = {
        .age = "adult", .build = "heavy", .frame = "feminine", .features = "round",
        .colors = {{"skin", "#e2b48e"}, {"hair", "#3a2416"}, {"eyes", "#4a3a2a"}, {"mouth", "#a8524a"}},
        .face = {.mouth = "smile", .brows = "thin", .lashes = "full"},
        .parts = {
          {"hair", "bun"},
          {"top", dyed("peplos", {{"main", "#d9a23a"}, {"trim", "#f3ead0"}})},
          {"bottom", "briefs"},
          {"boots", dyed("calcei", {{"main", "#8a5a3a"}})},
          {"cape", dyed("shawl", {{"main", "#7a3a4a"}})},
          {"neck", "necklace"},
          {"ears", "drop"},
        },
      },
    }},
    {"Philosopher", {
      .theme = "ancient",
      .walk = "learned",
      .about = "An old teacher who holds his lessons in the colonnade: a plain undyed tunic, a worn wool mantle over one shoulder, a long beard and bare shins.",
      .config = {
        .age = "elder", .build = "slight", .frame = "masculine", .features = "long",
        .colors = {{"skin", "#dcae88"}, {"hair", "#cfcabd"}, {"eyes", "#56708c"}},
        .face = {.mouth = "neutral", .brows = "thick"},
        .parts = {{"hair", "balding"}, {"beard", "long"}, {"top", dyed("chiton", {{"main", "#e2dccb"}, {"trim", "#8f8672"}})}, {"bottom", "briefs"}, {"boots", "sandals"}, {"cape", dyed("mantle", {{"main", "#a8997a"}, {"trim", "#6f5f48"}})}},
        .condition = "worn",
      },
    }},
    {"Weaver", {
      .theme = "ancient",
      .walk = "labourer",
      .about = "A weaver from a workshop by the river: a narrow sheath of pleated linen with a faded sash, a bead collar for feast days and bare feet in sandals.",
      .config = {
        .age = "adult", .build = "slight", .frame = "feminine", .features = "fine",
        .colors = {{"skin", "#a8703f"}, {"hair", "#16110e"}, {"eyes", "#2e2018"}, {"mouth", "#8a4238"}},
        .face = {.mouth = "neutral", .brows = "thin", .lashes = "full"},
        .parts = {{"hair", "plaits"}, {"top", dyed("kalasiris", {{"sash", "#3f7a8a"}, {"trim", "#c9a44a"}})}, {"bottom", "briefs"}, {"boots", "sandals"}, {"neck", "usekh"}, {"arms", "bracer"}},
      },
    }},
    {"Crofter", {
      .theme = "ancient",
      .walk = "labourer",
      .about = "A farmer from the round houses below the hill fort: a checked wool tunic and trousers bound to the shin, mud to the ankle, a pointed sheepskin cap against the wind.",
      .config = {
        .age = "adult", .build = "average", .frame = "masculine", .features = "broad",
        .colors = {{"skin", "#dba783"}, {"hair", "#8a5a34"}, {"eyes", "#56708c"}},
        .face = {.mouth = "neutral", .brows = "thick", .stubble = "heavy", .lines = "light"},
        .parts = {{"hair", "bowl"}, {"hat", "skincap"}, {"top", dyed("checkedtunic", {{"main", "#9a7a4a"}, {"trim", "#cdbf9a"}})}, {"bottom", dyed("checkedtrousers", {{"main", "#6d6a58"}})}, {"boots", "hideshoes"}},
        .condition = "worn",
      },
    }},
    {"Spinner", {
      .theme = "ancient",
      .walk = "townsfolk",
      .about = "A woman of the farm with wool to spin before dark: a green checked dress pinned on both shoulders over a linen shift, her hair in two plaits, a shawl for the walk to the well.",
      .config = {
        .age = "adult", .build = "average", .frame = "feminine", .features = "round",
        .colors = {{"skin", "#eec1a0"}, {"hair", "#b8863a"}, {"eyes", "#5a7a8a"}, {"mouth", "#b06a5a"}},
        .face = {.mouth = "smile", .brows = "thin", .lashes = "full"},
        .parts = {{"hair", "plaits"}, {"top", "tubedress"}, {"bottom", "briefs"}, {"boots", "hideshoes"}, {"cape", dyed("shawl", {{"main", "#7a5a44"}})}},
      },
    }},
    {"Cattlethief", {
      .theme = "ancient",
      .walk = "rogue",
      .about = "Somebody from over the ridge who knows the ford and the dogs by name: a fleece jerkin laced over bare arms, blue paint on the face, checked trousers, a knife at the hip.",
      .config = {
        .age = "adult", .build = "athletic", .frame = "masculine", .features = "lean",
        .colors = {{"skin", "#dba783"}, {"hair", "#5a3a22"}, {"eyes", "#4a6a5a"}},
        .face = {.mouth = "smile", .brows = "angry", .eyes = "narrow", .stubble = "light"},
        .parts = {
          {"hair", "long"},
          {"top", "fleecejerkin"},
          {"bottom", dyed("checkedtrousers", {{"main", "#5a5a4a"}, {"strip", "#8a7a5a"}})},
          {"boots", "hideshoes"},
          {"hip", "dagger"},
          {"arms", "armlets"},
          {"marks", dyed("warpaint", {{"main", "#3a5f8a"}})},
        },
        .condition = "worn",
      },
    }},
    {"Salttrader", {
      .theme = "ancient",
      .walk = "traveller",
      .about = "A trader who walks salt down from the mines to the coast and tin back again: a heavy checked cloak that is a blanket at night, a bedroll, a tunic faded by three summers.",
      .config = {
        .age = "adult", .build = "slight", .frame = "masculine", .features = "long",
        .colors = {{"skin", "#c99a72"}, {"hair", "#3a2a1e"}, {"eyes", "#5a4a3a"}},
        .face = {.mouth = "neutral", .brows = "thick", .lines = "light"},
        .parts = {{"hair", "short"}, {"beard", "full"}, {"top", dyed("checkedtunic", {{"main", "#5f7088"}, {"trim", "#b8a888"}})}, {"bottom", dyed("checkedtrousers", {{"main", "#7a6a52"}})}, {"boots", "hideshoes"}, {"cape", "checkedcloak"}},
        .condition = "worn",
      },
    }},
    {"Netmender", {
      .theme = "historic",
      .walk = "labourer",
      .about = "A fisherman from the boat sheds at the head of the fjord: a brown wool tunic, trousers bound to the knee, a square-cornered hood up against the rain and a long knife for the nets.",
      .config = {
        .age = "adult", .build = "average", .frame = "masculine", .features = "broad",
        .colors = {{"skin", "#dba783"}, {"hair", "#b8863a"}, {"eyes", "#56708c"}},
        .face = {.mouth = "neutral", .brows = "thick", .lines = "light"},
        .parts = {
          {"hair", "short"},
          {"beard", "full"},
          {"hat", dyed("cornerhood", {{"main", "#4d5a4a"}, {"tie", "#8a5a34"}})},
          {"top", dyed("braidtunic", {{"main", "#7a5f43"}, {"trim", "#cdbd92"}})},
          {"bottom", "boundtrousers"},
          {"boots", "flapshoes"},
          {"hip", "seax"},
        },
        .condition = "worn",
      },
    }},
    {"Keykeeper", {
      .theme = "historic",
      .walk = "townsfolk",
      .about = "The woman of the farm, who has the keys to every chest on it: a green apron dress held by two oval brooches with beads strung between them, a pleated linen shift, a silk cap from the market tied under the chin.",
      .config = {
        .age = "adult", .build = "average", .frame = "feminine", .features = "round",
        .colors = {{"skin", "#eec1a0"}, {"hair", "#a8622c"}, {"eyes", "#5a7a8a"}, {"mouth", "#b06a5a"}},
        .face = {.mouth = "smile", .brows = "thin", .lashes = "full"},
        .parts = {{"hair", "bun"}, {"hat", "silkcap"}, {"top", dyed("aprondress", {{"main", "#4a6b50"}, {"trim", "#e2c67e"}})}, {"bottom", "briefs"}, {"boots", "flapshoes"}, {"hip", "housekeys"}},
      },
    }},
    {"Exile", {
      .theme = "historic",
      .walk = "rogue",
      .about = "Outlawed for three winters over a horse and a harsh word: a padded coat somebody else was stabbed in, a square-cornered hood pulled forward, a long knife, arm rings to buy a passage with.",
      .config = {
        .age = "adult", .build = "athletic", .frame = "masculine", .features = "lean",
        .colors = {{"skin", "#cf9c76"}, {"hair", "#3a2a1e"}, {"eyes", "#5a6a5a"}},
        .face = {.mouth = "frown", .brows = "angry", .eyes = "narrow", .stubble = "heavy"},
        .parts = {
          {"hair", "long"},
          {"hat", dyed("cornerhood", {{"main", "#3f3a36"}, {"trim", "#7a6a4e"}, {"tie", "#5a4a3a"}})},
          {"top", dyed("paddedcoat", {{"main", "#5f5546"}})},
          {"bottom", dyed("boundtrousers", {{"main", "#4a443c"}, {"strip", "#7d7260"}})},
          {"boots", "flapshoes"},
          {"hip", "seax"},
          {"arms", "armrings"},
        },
        .condition = "ragged",
      },
    }},
    {"Furtrader", {
      .theme = "historic",
      .walk = "traveller",
      .about = "Back from two years on the eastern rivers with a bale of furs, wide trousers and a way of saying the names of cities: a lapped coat bound with woven bands, a cap edged with marten.",
      .config = {
        .age = "adult", .build = "average", .frame = "masculine", .features = "long",
        .colors = {{"skin", "#d9a27a"}, {"hair", "#8a5a34"}, {"eyes", "#5a4a3a"}},
        .face = {.mouth = "smile", .brows = "thick", .lines = "light"},
        .parts = {
          {"hair", "long"},
          {"beard", "plaited"},
          {"hat", dyed("furcap", {{"main", "#35506a"}})},
          {"top", dyed("lapcoat", {{"main", "#8a5a2c"}, {"trim", "#e6cf96"}})},
          {"bottom", "baggytrousers"},
          {"boots", "flapshoes"},
          {"back", "furbale"},
        },
      },
    }},
    {"Knapper", {
      .theme = "prehistoric",
      .walk = "labourer",
      .about = "The one who makes the blades: a hide shirt with a fur collar, bound leggings, hide wraps on hands cut a hundred times, a pouch of flakes at the hip.",
      .config = {
        .age = "adult", .build = "athletic", .frame = "masculine", .features = "broad",
        .colors = {{"skin", "#b07a52"}, {"hair", "#241810"}, {"eyes", "#3a2a1c"}},
        .face = {.mouth = "neutral", .brows = "thick", .stubble = "heavy"},
        .parts = {{"hair", "long"}, {"beard", "full"}, {"top", "hideshirt"}, {"bottom", "hideleggings"}, {"boots", "hideboots"}, {"gloves", "handwraps"}, {"belt", "wrap"}, {"hip", "pouches"}},
        .condition = "worn",
      },
    }},
    {"Forager", {
      .theme = "prehistoric",
      .walk = "townsfolk",
      .about = "Out at first light for roots, nuts and eggs: a hide over one shoulder, a wrap to the knee, hide boots and a string of teeth her brother gave her.",
      .config = {
        .age = "adult", .build = "average", .frame = "feminine", .features = "heart",
        .colors = {{"skin", "#a8744c"}, {"hair", "#1c140e"}, {"eyes", "#3a2a1c"}, {"mouth", "#8a4238"}},
        .face = {.mouth = "smile", .brows = "thick", .lashes = "full"},
        .parts = {{"hair", "braid"}, {"hat", "featherband"}, {"top", "hidetunic"}, {"bottom", "hideskirt"}, {"boots", "hideboots"}, {"neck", "toothnecklace"}, {"hip", "pouches"}},
      },
    }},
    {"Rugseller", {
      .theme = "historic",
      .walk = "townsfolk",
      .about = "A seller from the carpet row of the bazaar with two of them roped across his back: a striped gown under a big shawl, baggy trousers, a tasselled cap and slippers with turned-up toes.",
      .config = {
        .age = "adult", .build = "heavy", .frame = "masculine", .features = "round",
        .colors = {{"skin", "#b98258"}, {"hair", "#1c1512"}, {"eyes", "#3a2818"}},
        .face = {.mouth = "smile", .brows = "thick", .lines = "light"},
        .parts = {{"hair", "short"}, {"beard", "moustache"}, {"hat", "fez"}, {"top", dyed("stripedgown", {{"main", "#c9d0c4"}, {"stripe", "#3a5a6a"}, {"sash", "#a8432e"}})}, {"bottom", "salwar"}, {"boots", "curlslippers"}, {"back", "rugroll"}},
      },
    }},
    {"Wellwoman", {
      .theme = "historic",
      .walk = "labourer",
      .about = "A woman of the village at the edge of the sand, on her way from the well: a long dark dress with a panel of red cross-stitch on the breast and bands of it down the skirt, a head cloth and flat shoes.",
      .config = {
        .age = "adult", .build = "average", .frame = "feminine", .features = "fine",
        .colors = {{"skin", "#b07a52"}, {"hair", "#1a1210"}, {"eyes", "#3a2818"}, {"mouth", "#a0584a"}},
        .face = {.mouth = "neutral", .brows = "soft", .lashes = "full"},
        .parts = {
          {"hair", "bun"},
          {"hat", dyed("keffiyeh", {{"main", "#e6ddc6"}, {"trim", "#c8433a"}, {"cord", "#26293a"}})},
          {"top", "yokedress"},
          {"bottom", "briefs"},
          {"boots", dyed("curlslippers", {{"main", "#6a4a30"}, {"trim", "#3a2a1c"}, {"tuft", "#6a4a30"}})},
        },
      },
    }},
    {"Muleteer", {
      .theme = "historic",
      .walk = "traveller",
      .about = "A young driver of pack animals: an embroidered waistcoat over a loose shirt, breeches baggy to the knee and close at the shin, a head cloth and a curved dagger in the belt that has only ever cut melons.",
      .config = {
        .age = "adult", .build = "slight", .frame = "masculine", .features = "lean",
        .colors = {{"skin", "#a8714a"}, {"hair", "#16110e"}, {"eyes", "#4a3018"}},
        .face = {.mouth = "smile", .brows = "soft"},
        .parts = {{"hair", "short"}, {"hat", "veilturban"}, {"top", dyed("yelek", {{"main", "#4a5a3a"}})}, {"bottom", "shinbreeches"}, {"boots", "lowshoes"}, {"hip", "girdledagger"}},
        .condition = "worn",
      },
    }},
    {"Loomwoman", {
      .theme = "historic",
      .walk = "labourer",
      .about = "A weaver from the terraces of the high mountains: a dark wrapped dress held at the shoulders by two silver pins, a broad figured belt, one of her own blankets pinned round her shoulders, sandals.",
      .config = {
        .age = "adult", .build = "average", .frame = "feminine", .features = "broad",
        .colors = {{"skin", "#a86b42"}, {"hair", "#15100d"}, {"eyes", "#2e2018"}, {"mouth", "#8f4a3c"}},
        .face = {.mouth = "smile", .brows = "soft", .lines = "light"},
        .parts = {{"hair", "plaits"}, {"top", "pinneddress"}, {"bottom", "briefs"}, {"boots", "sandals"}, {"cape", "wovenblanket"}},
      },
    }},
    {"Maizegrower", {
      .theme = "historic",
      .walk = "labourer",
      .about = "A farmer coming down from the maize field with the first cobs in a pack basket: a short woven tunic, a knitted cap with flaps over the ears, bare legs, sandals.",
      .config = {
        .age = "adult", .build = "average", .frame = "masculine", .features = "round",
        .colors = {{"skin", "#9c5f3a"}, {"hair", "#15100d"}, {"eyes", "#2a1c14"}},
        .face = {.mouth = "smile", .brows = "thick", .lines = "light"},
        .parts = {{"hair", "short"}, {"hat", "flapcap"}, {"top", dyed("steptunic", {{"main", "#c9b48c"}, {"band", "#6a3a2a"}, {"figure", "#e6dcc0"}})}, {"bottom", "briefs"}, {"boots", "sandals"}, {"back", "packbasket"}},
        .condition = "worn",
      },
    }},
    {"Canoeman", {
      .theme = "historic",
      .walk = "traveller",
      .about = "A trader who goes from lake to lake by canoe: a fringed hide shirt, leggings of dark cloth with a beaded breechcloth, moccasins, a beaded bag of tobacco and flint at the belt.",
      .config = {
        .age = "adult", .build = "athletic", .frame = "masculine", .features = "long",
        .colors = {{"skin", "#a5683f"}, {"hair", "#15100d"}, {"eyes", "#2e2018"}},
        .face = {.mouth = "neutral", .brows = "thick"},
        .parts = {{"hair", "long"}, {"hat", dyed("headband", {{"main", "#a83428"}})}, {"top", "fringedshirt"}, {"bottom", "flapleggings"}, {"boots", "moccasins"}, {"hip", "beadbag"}},
        .condition = "worn",
      },
    }},
    {"Marketweaver", {
      .theme = "historic",
      .walk = "townsfolk",
      .about = "A woman selling cloth in a mountain market: a banded wool skirt with a long sash, a white blouse, a knitted cap and a blanket with stepped diamonds round her shoulders against the wind.",
      .config = {
        .age = "elder", .build = "heavy", .frame = "feminine", .features = "round",
        .colors = {{"skin", "#a3663f"}, {"hair", "#8f8a84"}, {"eyes", "#2e2018"}, {"mouth", "#8a4a3c"}},
        .face = {.mouth = "smile", .brows = "soft", .lines = "heavy"},
        .parts = {
          {"hair", "plaits"},
          {"hat", dyed("flapcap", {{"main", "#6a3a6a"}, {"band", "#d9822e"}})},
          {"top", dyed("embshirt", {{"main", "#efe8d8"}})},
          {"bottom", "bandskirt"},
          {"boots", "moccasins"},
          {"cape", dyed("wovenblanket", {{"main", "#c94a3a"}, {"band", "#26364f"}})},
        },
      },
    }},
    {"Feltmaker", {
      .theme = "historic",
      .walk = "townsfolk",
      .about = "A woman of the tents who beats and rolls the felt for the walls: a long vest bound with braid over a plain gown, a cloth round her hair, a string of coral, felt boots.",
      .config = {
        .age = "adult", .build = "heavy", .frame = "feminine", .features = "round",
        .body = {{"height", 1.6}},
        .colors = {{"skin", "#bd8558"}, {"hair", "#1c1410"}, {"eyes", "#33241a"}, {"mouth", "#9a4a3e"}},
        .face = {.mouth = "smile", .brows = "soft", .lines = "light"},
        .parts = {
          {"hair", "braid"},
          {"hat", dyed("kerchief", {{"main", "#e6d9b8"}})},
          {"top", dyed("feltvest", {{"main", "#3f5a3c"}, {"gown", "#c98f3f"}})},
          {"bottom", "briefs"},
          {"boots", "feltboots"},
          {"neck", PartSelection{.id = "coralbeads"}},
        },
      },
    }},
    {"Maremilker", {
      .theme = "historic",
      .walk = "labourer",
      .about = "A herdsman up before the light to milk the mares: a sheepskin coat worn thin at the elbows, a fur hat with the flaps tied up, riding trousers, old felt boots.",
      .config = {
        .age = "adult", .build = "average", .features = "broad",
        .body = {{"height", 1.71}},
        .colors = {{"skin", "#b57d50"}, {"hair", "#1a130e"}, {"eyes", "#2e2018"}},
        .face = {.mouth = "neutral", .brows = "thick", .eyes = "narrow", .stubble = "light"},
        .parts = {{"hair", "short"}, {"hat", "ushanka"}, {"top", dyed("sheepcoat", {{"main", "#c9a878"}, {"sash", "#3f5a7a"}})}, {"bottom", "ridingtrousers"}, {"boots", "feltboots"}},
        .condition = "worn",
      },
    }},
    {"Horsethief", {
      .theme = "historic",
      .walk = "rogue",
      .about = "A young rider who comes home with more horses than he left with: a short crossed jacket, trousers faced with hide, a bow case, a shaggy felt cloak that hides all of it.",
      .config = {
        .age = "adult", .build = "slight", .features = "lean",
        .body = {{"height", 1.74}},
        .colors = {{"skin", "#c08a5e"}, {"hair", "#15100c"}, {"eyes", "#3a2a1c"}},
        .face = {.mouth = "smile", .brows = "angry", .eyes = "narrow"},
        .parts = {
          {"hair", "ponytail"},
          {"top", dyed("ridingjacket", {{"main", "#4a4a3c"}, {"trim", "#a57a3e"}})},
          {"bottom", dyed("ridingtrousers", {{"main", "#3a322c"}})},
          {"boots", dyed("feltboots", {{"main", "#3a2a20"}, {"scroll", "#6a5a40"}})},
          {"cape", "feltcloak"},
          {"hip", "bowcase"},
        },
        .condition = "worn",
      },
    }},
    {"Postrider", {
      .theme = "historic",
      .walk = "traveller",
      .about = "A rider of the relay post, forty miles to the next change of horses: a wrapped coat tied tight, a pointed cap, a plaque belt that says let this one pass, a bag of letters.",
      .config = {
        .age = "adult", .build = "athletic", .frame = "feminine", .features = "fine",
        .body = {{"height", 1.67}},
        .colors = {{"skin", "#c69468"}, {"hair", "#17110d"}, {"eyes", "#2e2018"}, {"mouth", "#9a4a3e"}},
        .face = {.mouth = "neutral", .brows = "thin"},
        .parts = {
          {"hair", "braid"},
          {"hat", dyed("pointedcap", {{"main", "#c4622a"}, {"fur", "#3a2c22"}})},
          {"top", dyed("deel", {{"main", "#2f6a5a"}})},
          {"bottom", "ridingtrousers"},
          {"boots", "feltboots"},
          {"belt", "plaquebelt"},
          {"back", "satchel"},
        },
      },
    }},
    {"Wellsinger", {
      .theme = "historic",
      .walk = "townsfolk",
      .about = "A woman of the dry country on her way to the well: a skirt sewn with little mirrors, a short jacket tied at the side, bangles on both arms, hoops in her ears.",
      .config = {
        .age = "adult", .build = "average", .frame = "feminine", .features = "even",
        .body = {{"height", 1.61}},
        .colors = {{"skin", "#8a5533"}, {"hair", "#120d0b"}, {"eyes", "#2e2018"}, {"mouth", "#8f3f36"}},
        .face = {.mouth = "smile", .brows = "soft", .lashes = "full"},
        .parts = {{"hair", "braid"}, {"top", dyed("tiedjacket", {{"main", "#e0a02e"}, {"trim", "#7a1f3a"}, {"print", "#7a1f3a"}})}, {"bottom", "mirrorskirt"}, {"boots", "workedshoes"}, {"arms", "bangles"}, {"ears", "hoop"}},
      },
    }},
    {"Snakecharmer", {
      .theme = "historic",
      .walk = "performer",
      .about = "A street performer with a flute, a basket and a very old snake: a short printed jacket, bunched trousers, a tight turban in two colours, no shoes.",
      .config = {
        .age = "adult", .build = "slight", .features = "lean",
        .body = {{"height", 1.7}},
        .colors = {{"skin", "#7a4a2c"}, {"hair", "#120d0b"}, {"eyes", "#2a1c14"}},
        .face = {.mouth = "smile", .brows = "thick", .stubble = "light", .lines = "light"},
        .parts = {{"hair", "short"}, {"beard", "moustache"}, {"hat", dyed("plumeturban", {{"main", "#a8322f"}, {"second", "#d9a24a"}})}, {"top", "tiedjacket"}, {"bottom", dyed("bunchtrousers", {{"main", "#c9a86a"}})}, {"neck", "toothnecklace"}},
        .condition = "worn",
      },
    }},
    {"Eldesthandmaid", {
      .theme = "historic",
      .walk = "learned",
      .about = "The woman who keeps the keys, the accounts and the secrets of a great house: a white court coat with a green sash, narrow trousers bunched at the ankle, worked shoes, two gold bangles too many.",
      .config = {
        .age = "elder", .build = "average", .frame = "feminine", .features = "round",
        .body = {{"height", 1.6}},
        .colors = {{"skin", "#9a653f"}, {"hair", "#8f8a84"}, {"eyes", "#2e2018"}, {"mouth", "#8f4a40"}},
        .face = {.mouth = "neutral", .brows = "thin", .lines = "heavy"},
        .parts = {{"hair", "bun"}, {"top", dyed("courtcoat", {{"sash", "#2f6a4f"}, {"sprig", "#8a4a86"}})}, {"bottom", "bunchtrousers"}, {"boots", "workedshoes"}, {"arms", "bangles"}, {"hip", "housekeys"}},
      },
    }},
    {"Hillbandit", {
      .theme = "historic",
      .walk = "rogue",
      .about = "Somebody who lives above the pass and takes a tenth of what comes through it: a quilted coat with half its nails gone, a punch dagger, a hide shield, a tight dark turban.",
      .config = {
        .age = "adult", .build = "athletic", .features = "hawk",
        .body = {{"height", 1.77}},
        .colors = {{"skin", "#94603b"}, {"hair", "#15100d"}, {"eyes", "#4a3a22"}},
        .face = {.mouth = "neutral", .brows = "angry", .eyes = "narrow", .stubble = "heavy"},
        .parts = {
          {"hair", "long"},
          {"beard", "full"},
          {"hat", dyed("plumeturban", {{"main", "#2f3a44"}, {"second", "#6a5a40"}})},
          {"top", dyed("studcoat", {{"main", "#4a4a34"}, {"sash", "#8a3a26"}})},
          {"bottom", dyed("bunchtrousers", {{"main", "#b8a27a"}})},
          {"boots", "workedshoes"},
          {"back", "bossshield"},
          {"hip", "punchdagger"},
        },
        .condition = "worn",
      },
    }},
    {"Cattleherd", {
      .theme = "historic",
      .walk = "labourer",
      .about = "A herder of the dry grassland with a hundred head of long-horned cattle to find water for: a striped cotton smock, wide breeches, hide sandals, a straw hat bound in red leather, a gourd of milk at the hip.",
      .config = {
        .age = "adult", .build = "slight", .features = "lean",
        .body = {{"height", 1.8}},
        .colors = {{"skin", "#5a3a26"}, {"hair", "#1a1512"}, {"eyes", "#2a1c12"}},
        .face = {.mouth = "neutral", .brows = "soft", .lines = "light"},
        .parts = {{"hair", "buzz"}, {"hat", "herdhat"}, {"top", "stripsmock"}, {"bottom", "drawbreeches"}, {"boots", "hidesandals"}, {"hip", "gourdflask"}},
        .condition = "worn",
      },
    }},
    {"Indigodyer", {
      .theme = "historic",
      .walk = "townsfolk",
      .about = "A dyer from the pits behind the market, blue to the elbows on working days: two printed cloths wrapped and tied, a head wrap to match, sandals, bangles that ring when she haggles.",
      .config = {
        .age = "adult", .build = "average", .frame = "feminine", .features = "round",
        .body = {{"height", 1.65}},
        .colors = {{"skin", "#4a2e1f"}, {"hair", "#120d0b"}, {"eyes", "#24170f"}, {"mouth", "#7a3a34"}},
        .face = {.mouth = "smile", .brows = "thin", .lashes = "full"},
        .parts = {
          {"hair", "bun"},
          {"hat", dyed("headwrap", {{"main", "#27406b"}, {"trim", "#f0e4c0"}})},
          {"top", dyed("tiedcloth", {{"main", "#27406b"}, {"second", "#c8641f"}, {"figure", "#e9e2cf"}, {"dot", "#8fb0d8"}, {"trim", "#e9e2cf"}})},
          {"bottom", "briefs"},
          {"boots", "hidesandals"},
          {"arms", "bangles"},
          {"ears", "hoop"},
        },
      },
    }},
    {"Nightpoacher", {
      .theme = "historic",
      .walk = "rogue",
      .about = "Somebody who hunts in the king's forest after dark and trusts to the charms sewn on their shirt: mud-dyed cotton, wide breeches, sandals that leave no print worth following, a cloth round the head.",
      .config = {
        .age = "adult", .build = "slight", .features = "hawk",
        .body = {{"height", 1.73}},
        .colors = {{"skin", "#3f281b"}, {"hair", "#120d0b"}, {"eyes", "#24170f"}},
        .face = {.mouth = "neutral", .brows = "angry", .eyes = "narrow", .stubble = "light"},
        .parts = {
          {"hair", "buzz"},
          {"hat", dyed("headwrap", {{"main", "#4a3a2a"}, {"trim", "#7a5a34"}})},
          {"top", "charmshirt"},
          {"bottom", dyed("drawbreeches", {{"main", "#6a5a40"}, {"trim", "#4a3a2a"}})},
          {"boots", "hidesandals"},
          {"hip", "gourdflask"},
        },
        .condition = "ragged",
      },
    }},
    {"Masquedancer", {
      .theme = "historic",
      .walk = "performer",
      .about = "A dancer at the yam festival, on their feet since yesterday: a skirt of dyed palm fibre, flat bead collars, bangles, bells at the ankles, and nothing that could slow a turn.",
      .config = {
        .age = "adult", .build = "athletic", .features = "broad",
        .body = {{"height", 1.77}},
        .colors = {{"skin", "#4f3222"}, {"hair", "#120d0b"}, {"eyes", "#24170f"}},
        .face = {.mouth = "smile", .brows = "soft"},
        .parts = {{"hair", "buzz"}, {"bottom", "fibreskirt"}, {"neck", "beadcollar"}, {"arms", "bangles"}, {"legs", "anklebells"}},
      },
    }},
    {"Netfisher", {
      .theme = "historic",
      .walk = "labourer",
      .about = "Somebody who fishes the lagoon with a throwing net and mends it in the evenings: a bark-cloth kilt gone soft with salt, plaited sandals for the reef, an eye shade of palm leaf against the glare.",
      .config = {
        .age = "adult", .build = "average", .features = "lean",
        .body = {{"height", 1.74}},
        .colors = {{"skin", "#8a5534"}, {"hair", "#17110e"}, {"eyes", "#2a1c12"}},
        .face = {.mouth = "smile", .brows = "soft", .eyes = "narrow", .stubble = "light", .lines = "light"},
        .parts = {{"hair", "short"}, {"hat", "leafvisor"}, {"bottom", "barkkilt"}, {"boots", "cordsandals"}, {"neck", "toothnecklace"}},
        .condition = "worn",
      },
    }},
    {"Barkbeater", {
      .theme = "historic",
      .walk = "townsfolk",
      .about = "A maker of bark cloth, heard all over the village from sunrise to noon: a wrapped cloth of her own stamping, plaited sandals, flowers in her hair because it is market day.",
      .config = {
        .age = "adult", .build = "heavy", .frame = "feminine", .features = "round",
        .body = {{"height", 1.66}},
        .colors = {{"skin", "#94603c"}, {"hair", "#120d0b"}, {"eyes", "#2a1c12"}, {"mouth", "#93453c"}},
        .face = {.mouth = "smile", .brows = "soft", .lashes = "full"},
        .parts = {{"hair", "long"}, {"hat", "flowerwreath"}, {"top", "barkwrap"}, {"bottom", "briefs"}, {"boots", "cordsandals"}},
      },
    }},
    {"Wreckpicker", {
      .theme = "historic",
      .walk = "rogue",
      .about = "Somebody who is always first on the reef when a ship goes onto it: a cloak of dry leaves that is as good as not being there, a kilt, a paddle on the back, a wavy dagger that came off a dead man.",
      .config = {
        .age = "adult", .build = "slight", .features = "hawk",
        .body = {{"height", 1.71}},
        .colors = {{"skin", "#7a4a2c"}, {"hair", "#17110e"}, {"eyes", "#24170f"}},
        .face = {.mouth = "neutral", .brows = "angry", .eyes = "narrow", .stubble = "heavy"},
        .parts = {{"hair", "long"}, {"bottom", dyed("barkkilt", {{"main", "#b39a70"}, {"roll", "#5a4632"}})}, {"cape", "leafcloak"}, {"boots", "cordsandals"}, {"hip", dyed("wavydagger", {{"strap", "#4a3a2a"}})}},
        .condition = "ragged",
      },
    }},
    {"Drumdancer", {
      .theme = "historic",
      .walk = "performer",
      .about = "A dancer waiting for the drums: a skirt of leaves picked this morning, more leaves tied under the knees, a garland to the waist, a wreath, and oil on the shoulders.",
      .config = {
        .age = "adult", .build = "athletic", .features = "even",
        .body = {{"height", 1.79}},
        .colors = {{"skin", "#a36d45"}, {"hair", "#120d0b"}, {"eyes", "#2a1c12"}},
        .face = {.mouth = "smile", .brows = "thick"},
        .parts = {{"hair", "curls"}, {"hat", "flowerwreath"}, {"bottom", "leafskirt"}, {"neck", "flowergarland"}, {"legs", "leafanklets"}, {"arms", "tuskarmlet"}},
      },
    }},
    {"Reedcutter", {
      .theme = "ancient",
      .walk = "labourer",
      .about = "Somebody who cuts papyrus in the marsh up to the waist in water, with an eye out for hippopotamus: a short kilt of raw linen, a cloth bag tied over the hair, a sickle at the belt.",
      .config = {
        .age = "adult", .build = "athletic", .features = "broad",
        .body = {{"height", 1.72}},
        .colors = {{"skin", "#8f5a34"}, {"hair", "#17110d"}, {"eyes", "#2a1c12"}},
        .face = {.mouth = "smile", .brows = "thick", .stubble = "light", .lines = "light"},
        .parts = {{"hair", "short"}, {"hat", "bagkerchief"}, {"bottom", "fieldcloth"}, {"boots", "reedsandals"}, {"hip", "sickle"}},
        .condition = "worn",
      },
    }},
    {"Beerbrewer", {
      .theme = "ancient",
      .walk = "townsfolk",
      .about = "A brewer who feeds a whole street of tomb builders on barley beer thick enough to chew: a sheath with a bead net kept for the feast of the drunken goddess, which is today, and a lotus over her brow.",
      .config = {
        .age = "adult", .build = "heavy", .frame = "feminine", .features = "round",
        .body = {{"height", 1.61}},
        .colors = {{"skin", "#9a6338"}, {"hair", "#15100d"}, {"eyes", "#2e2018"}, {"mouth", "#93433a"}},
        .face = {.mouth = "open", .brows = "soft", .lashes = "full"},
        .parts = {{"hair", "long"}, {"hat", "lotusband"}, {"top", "netdress"}, {"bottom", "briefs"}, {"boots", "reedsandals"}, {"arms", "bangles"}},
      },
    }},
    {"Tombrobber", {
      .theme = "ancient",
      .walk = "rogue",
      .about = "Somebody who helped to build the tomb and remembers the way in: a torn linen shirt grey with chalk dust, a winged jewel round the neck that was meant to be worn by somebody else, for ever.",
      .config = {
        .age = "adult", .build = "slight", .features = "hawk",
        .body = {{"height", 1.68}},
        .colors = {{"skin", "#a06c40"}, {"hair", "#1a130f"}, {"eyes", "#2a1c12"}},
        .face = {.mouth = "neutral", .brows = "worried", .eyes = "narrow", .stubble = "heavy"},
        .parts = {{"hair", "buzz"}, {"top", "linenshirt"}, {"bottom", "fieldcloth"}, {"boots", "reedsandals"}, {"neck", "wingedpectoral"}},
        .condition = "ragged",
      },
    }},
    {"Bargepilot", {
      .theme = "ancient",
      .walk = "traveller",
      .about = "A pilot on the grain barges who knows every sandbank between the sea and the first falls by its first name: a pleated linen gown tied with a red sash, a cloth over the hair, sandals carried more than worn.",
      .config = {
        .age = "elder", .build = "average", .features = "long",
        .body = {{"height", 1.75}},
        .colors = {{"skin", "#84502c"}, {"hair", "#b8b0a4"}, {"eyes", "#2a1c12"}},
        .face = {.mouth = "smile", .brows = "thick", .eyes = "narrow", .lines = "heavy"},
        .parts = {{"hat", "bagkerchief"}, {"top", "pleatedgown"}, {"bottom", "briefs"}, {"boots", "reedsandals"}},
      },
    }},
    {"Tabletscribe", {
      .theme = "ancient",
      .walk = "townsfolk",
      .about = "A scribe who writes letters at the city gate for people who cannot, and improves them: a long red tunic with rosettes, a cap with a rolled brim, clay tablets and a cut reed at the hip, a seal on a string of beads.",
      .config = {
        .age = "adult", .build = "slight", .features = "fine",
        .body = {{"height", 1.7}},
        .colors = {{"skin", "#b98256"}, {"hair", "#1a130f"}, {"eyes", "#3a2a1c"}},
        .face = {.mouth = "smile", .brows = "soft", .lines = "light"},
        .parts = {{"hair", "short"}, {"beard", "full"}, {"hat", "rollcap"}, {"top", "tasseltunic"}, {"bottom", "briefs"}, {"boots", "heelsandals"}, {"hip", "tabletpouch"}, {"neck", "sealstring"}},
      },
    }},
    {"Brickcarrier", {
      .theme = "ancient",
      .walk = "labourer",
      .about = "Somebody who has carried mud brick up the same tower for eleven years and has never been told how high it is going to be: a fringed kilt pale with dust, a striped cloth wound round the brow, bare feet.",
      .config = {
        .age = "adult", .build = "athletic", .features = "square",
        .body = {{"height", 1.74}},
        .colors = {{"skin", "#9a653c"}, {"hair", "#17110d"}, {"eyes", "#2a1c12"}},
        .face = {.mouth = "neutral", .brows = "thick", .stubble = "heavy", .lines = "light"},
        .parts = {{"hair", "curls"}, {"hat", "browcloth"}, {"bottom", dyed("fringekilt", {{"main", "#b9a078"}, {"trim", "#5a5f6a"}})}},
        .condition = "worn",
      },
    }},
    {"Donkeydriver", {
      .theme = "ancient",
      .walk = "traveller",
      .about = "A driver of forty black donkeys who takes tin to the mountains and brings silver back, six weeks each way: a blue tunic with a tasselled hem, a broad girdle with a dagger in it, laced boots for the passes.",
      .config = {
        .age = "adult", .build = "heavy", .features = "heavy",
        .body = {{"height", 1.71}},
        .colors = {{"skin", "#a8734a"}, {"hair", "#2a1f18"}, {"eyes", "#3a2a1c"}},
        .face = {.mouth = "smile", .brows = "thick", .lines = "light"},
        .parts = {
          {"hair", "short"},
          {"beard", "full"},
          {"hat", dyed("rollcap", {{"main", "#4a4038"}, {"brim", "#2f2824"}, {"curl", "#5f5348"}})},
          {"top", dyed("tasseltunic", {{"main", "#3a5f7a"}})},
          {"bottom", "briefs"},
          {"boots", "lacedboots"},
          {"belt", "broadgirdle"},
        },
        .condition = "worn",
      },
    }},
    {"Sealthief", {
      .theme = "ancient",
      .walk = "rogue",
      .about = "Somebody who sells houses that belong to other people, with their own seals on the deed to prove it: a kilt with a fringe worth more than they are, a cloth round the brow down to the eyes, two strings of borrowed names.",
      .config = {
        .age = "adult", .build = "slight", .frame = "feminine", .features = "heart",
        .body = {{"height", 1.66}},
        .colors = {{"skin", "#ad7648"}, {"hair", "#1a120e"}, {"eyes", "#2e2018"}},
        .face = {.mouth = "smile", .brows = "thin", .eyes = "narrow"},
        .parts = {
          {"hair", "ponytail"},
          {"hat", dyed("browcloth", {{"main", "#3f6a5a"}})},
          {"top", dyed("tasseltunic", {{"main", "#4a5f48"}})},
          {"bottom", "briefs"},
          {"boots", "heelsandals"},
          {"belt", dyed("broadgirdle", {{"main", "#6a4a2f"}})},
          {"neck", "sealstring"},
        },
      },
    }},
    {"Letterbearer", {
      .theme = "ancient",
      .walk = "traveller",
      .about = "Somebody who runs letters between two cities and knows every spring on the way: a short tunic, a wide straw hat against the noon, a bag at the hip, and sandals strapped to the knee that are the envy of the harbour.",
      .config = {
        .age = "adult", .build = "slight", .features = "lean",
        .body = {{"height", 1.74}, {"legs", 1.05}},
        .colors = {{"skin", "#c08a60"}, {"hair", "#2a1c12"}, {"eyes", "#4a3222"}},
        .face = {.mouth = "smile", .brows = "soft", .stubble = "light"},
        .parts = {{"hair", "curls"}, {"hat", "straw"}, {"top", "tunica"}, {"bottom", "briefs"}, {"boots", "strapsandals"}, {"back", "scrip"}},
        .condition = "worn",
      },
    }},
    {"Honeygatherer", {
      .theme = "prehistoric",
      .walk = "labourer",
      .about = "Somebody who climbs for wild honey and is stung less than the others, nobody knows why: a shirt and a skirt of soft hide, a pouch at the hip with a coal in moss for the smoke, a string of teeth for luck.",
      .config = {
        .age = "adult", .build = "slight", .frame = "feminine", .features = "fine",
        .body = {{"height", 1.6}},
        .colors = {{"skin", "#a8703f"}, {"hair", "#1c130d"}, {"eyes", "#3a2414"}, {"mouth", "#8f4a3a"}},
        .face = {.mouth = "smile", .brows = "soft", .lashes = "full"},
        .parts = {{"hair", "braid"}, {"top", "hideshirt"}, {"bottom", "hideskirt"}, {"boots", "moccasins"}, {"neck", "toothnecklace"}, {"hip", "hidepouch"}},
      },
    }},
    {"Mountainporter", {
      .theme = "historic",
      .walk = "labourer",
      .about = "A porter on the pass who has carried everything over it once, a magistrate and a bronze bell among it: a crossed robe hitched over trousers, a wide straw hat, straw sandals over split-toed socks and three more pairs on the bundle.",
      .config = {
        .age = "adult", .build = "heavy", .features = "square",
        .body = {{"height", 1.66}, {"legs", 1.1}},
        .colors = {{"skin", "#c9966a"}, {"hair", "#15110e"}, {"eyes", "#2e2018"}},
        .face = {.mouth = "smile", .brows = "thick", .lines = "light"},
        .parts = {{"hair", "topknot"}, {"hat", "kasa"}, {"top", "haori"}, {"bottom", "trousers"}, {"boots", "strawsandals"}, {"back", "bedroll"}, {"belt", "wrap"}},
        .condition = "worn",
      },
    }},
    {"Lifeguard", {
      .theme = "modern",
      .walk = "performer",
      .about = "Somebody on a high chair at the edge of the sea who has blown the whistle at the same three children all morning: a vest, short trunks, dark glasses, a cap, flip-flops, nose the colour of a boiled crab.",
      .config = {
        .age = "adult", .build = "athletic", .features = "even",
        .body = {{"height", 1.84}},
        .colors = {{"skin", "#d59a70"}, {"hair", "#c9a060"}, {"eyes", "#5a8aa0"}},
        .face = {.mouth = "smile", .brows = "soft", .stubble = "light"},
        .parts = {{"hair", "tousled"}, {"hat", "cap"}, {"glasses", "shades"}, {"top", dyed("tank", {{"main", "#c0392b"}})}, {"bottom", dyed("shorts", {{"main", "#c0392b"}})}, {"boots", "flipflops"}, {"arms", "watch"}},
      },
    }},
  };
  return presets;
}

}  // namespace fx::parts

namespace fx { void bring_parts_everyday() { parts::bring(); } }
