#include "gloves.h"

#include "../body/body.h"
#include "../core/math.h"
#include "../core/prims.h"
#include "worlds.h"

namespace fx::parts {

using body::fingers, body::thumb, boots::buckle, boots::strap;
using gloves::X, gloves::Y, gloves::sideBone;

double sleeveGap(Ctx& c) {
  if (c.has("top", "thicksleeves")) return LAYER.outer;
  if (c.has("top", "sleeves") || c.has("top", "armor")) return LAYER.top;
  return 0;
}

// ---- fingers ----------------------------------------------------------------------

Digit digit(const Ctx& c, Finger name, double sgn) {
  const FingerLayout& L = c.rig.fingers[name];
  const bool left = sgn > 0;
  const auto [l0, l1, l2] = L.len;
  const double total = l0 + l1 + l2;
  const double r0 = L.radius;
  const bool isThumb = name == Finger::Thumb;
  const double k = isThumb ? 1.25 : 1;
  const double tc = total - r0 * 0.8;
  Vec3 base = L.base;
  base.x *= sgn;
  Vec3 dir = L.dir;
  dir.x *= sgn;
  const Vec3 bin = Vec3().crossVectors(dir, Y).normalize();
  const Vec3 nrm = Vec3().crossVectors(bin, dir).normalize();
  return {
    .name = name,
    .len = L.len,
    .total = total,
    .r0 = r0,
    .dir = dir,
    .nrm = nrm,
    .bin = bin,
    .base = base,
    .st = {{
      {-0.014 * k * (r0 / 0.0086), r0 * 1.12 * k},
      {0, r0 * 1.1 * k},
      {l0 * 0.5, r0 * (isThumb ? 1.08 : 0.98)},
      {l0 - r0 * 0.5, r0},
      {l0, r0 * 1.05},
      {l0 + r0 * 0.5, r0 * 0.97},
      {l0 + l1 * 0.55, r0 * 0.9},
      {l0 + l1, r0 * 0.95},
      {l0 + l1 + l2 * 0.4, r0 * 0.86},
      {tc, r0 * 0.8},
    }},
    .tc = tc,
    .bones = {left ? LeftHand : RightHand, fingerBone(left, name, Phalanx::Proximal), fingerBone(left, name, Phalanx::Intermediate), fingerBone(left, name, Phalanx::Distal)},
  };
}

double Digit::radius(double s) const {
  if (s <= st[0][0]) return st[0][1];
  for (size_t i = 1; i < st.size(); i++)
    if (s <= st[i][0]) return lerp(st[i - 1][1], st[i][1], (s - st[i - 1][0]) / (st[i][0] - st[i - 1][0]));
  const double q = min(1, (s - tc) / (r0 * 0.8));
  return r0 * 0.8 * sqrt(max(0, 1 - q * q));
}

Skin Digit::skin(double s) const {
  const double l0 = len[0], l1 = len[1];
  Skin w{};
  const double a = smoothstep(-0.007, 0.006, s);
  const double b = smoothstep(l0 - 0.006, l0 + 0.006, s);
  const double d2 = smoothstep(l0 + l1 - 0.005, l0 + l1 + 0.005, s);
  w[bones[0]] = float(1 - a);
  w[bones[1]] = float(a * (1 - b));
  w[bones[2]] = float(a * b * (1 - d2));
  w[bones[3]] = float(a * b * d2);
  return w;
}

Vec3 Digit::on(double s, double angle, double grow) const {
  const double r = radius(s) + grow;
  return base.clone()
    .addScaledVector(dir, s)
    .addScaledVector(nrm, cos(angle) * r * 1.04)
    .addScaledVector(bin, sin(angle) * r * 0.92);
}

void fingerTube(Ctx& c, const Str& channel, const Digit& dg, const List<V2>& st, int cols, Opt<double> rigidAt) {
  List<Vec3> pts;
  List<Skin> skins;
  for (const V2& at : st) {
    pts.push_back(dg.on(at[0], 0, -dg.radius(at[0])));
    skins.push_back(dg.skin(rigidAt.value_or(at[0])));
  }
  sweep(c.m(channel), pts, [&](double f) {
    const auto [s, g] = st[static_cast<size_t>(round(f * (st.size() - 1.0)))];
    const double r = max(0.0004, dg.radius(s) + g);
    return Girth(r * 1.04, r * 0.92);
  }, byIndex(std::move(skins)), {.cols = cols, .up = Y});
}

void fingerSleeve(Ctx& c, const Str& channel, const Digit& dg, double end, double grow) {
  const double k = dg.name == Finger::Thumb ? 1.25 : 1;
  const double start = -0.014 * k * (dg.r0 / 0.0086);
  fingerTube(c, channel, dg, {
    {start, grow},
    {0, grow},
    {end * 0.5, grow},
    {end - 0.0035, grow},
    {end - 0.0012, grow + 0.0011},
    {end, grow + 0.0006},
    {end + 0.0004, -0.0004},
  }, static_cast<int>(max(6, round(8 * c.detail))));
}

void fingerLame(Ctx& c, const Str& channel, const Digit& dg, double a, double b, double grow) {
  fingerTube(c, channel, dg, {
    {a, 0.0008},
    {a + 0.0007, grow + 0.0012},
    {(a + b) / 2, grow + 0.0006},
    {b - 0.0012, grow},
    {b, 0.0008},
  }, 6, (a + b) / 2);
}

void fingerPlates(Ctx& c, const Str& channel, const Digit& dg, double grow) {
  const double l0 = dg.len[0], l1 = dg.len[1], last = l0 + l1 + 0.0015;
  fingerLame(c, channel, dg, dg.name == Finger::Thumb ? l0 * 0.5 : 0.004, l0 - 0.002, grow);
  fingerLame(c, channel, dg, c.facet ? l0 - 0.004 : l0 + 0.002, l0 + l1 - 0.0015, grow);
  if (!c.facet) return fingerLame(c, channel, dg, last, dg.total - dg.r0 * 0.7, grow);
  fingerTube(c, channel, dg, {
    {last - 0.003, -0.002},
    {last - 0.002, grow + 0.0012},
    {dg.total - dg.r0 * 0.8, grow + 0.0006},
    {dg.total, grow},
    {dg.total + grow, -1},
  }, 6, (last + dg.total) / 2);
}

void fingerSeam(Ctx& c, const Str& channel, const Digit& dg, double angle, double grow, double from) {
  const double l0 = dg.len[0], l1 = dg.len[1];
  const double end = dg.total - dg.r0 * 1.1;
  List<Vec3> pts;
  List<Skin> skins;
  for (const double s : {from, l0 - 0.004, l0, l0 + 0.004, l0 + l1 - 0.004, l0 + l1, l0 + l1 + 0.004, end}) {
    if (s < from || s > end) continue;
    pts.push_back(dg.on(s, angle, grow + 0.0002));
    skins.push_back(dg.skin(s));
  }
  sweep(c.m(channel), pts, 0.00085, byIndex(std::move(skins)), {.cols = 3});
}

// ---- hands and cuffs -----------------------------------------------------------------

void hand(Ctx& c, const Str& channel, Side side, double sgn, double off, double grow) {
  c.loft(channel, c.tube("hand", side), {.from = 0, .to = 1, .rows = 20, .offset = off});
  fingers(c, channel, sgn, grow);
  thumb(c, channel, sgn, grow);
}

void fingerSeams(Ctx& c, const Str& channel, double sgn, double grow) {
  for (const Finger f : FINGERS) {
    const Digit dg = digit(c, f, sgn);
    if (f == Finger::Thumb) fingerSeam(c, channel, dg, 20 * DEG, grow, dg.len[0] * 0.5);
    else for (const double a : {-64, 64}) fingerSeam(c, channel, dg, a * DEG, grow);
  }
}

void points(Ctx& c, const Str& channel, Side side, double off) {
  const Tube& h = c.tube("hand", side);
  const double hs = handScale(c);
  for (const double a : {56, 90, 124})
    piping(c, channel, h, [&](double f) -> V2 { return {lerp(h.m("knuckles", -0.014 * hs), h.m("wrist", 0.026 * hs), f), (a - (a - 90) * 0.3 * f) * DEG}; }, off + 0.0002, 0.001, 5);
}

void cuff(Ctx& c, const Str& channel, Side side, double len, const Off& off, double lip, double to) {
  const Tube& arm = c.tube("arm", side);
  const double t0 = arm.m("wrist", -0.018), t1 = arm.m("wrist", 0.006);
  c.loft(channel, arm, {.from = arm.m("wrist", -len), .to = 1, .rows = 30, .offset = [=](double k, double th, double t) { return lerp(off(k, th, t), to, smoothstep(t0, t1, t)); }, .lipStart = lip});
}

namespace {
/** How far a strap stands off what it is round, 0 at its edges and flat between them. */
double strapped(double k) { return pow(max(0, sin(PI * k)), 0.35); }
}  // namespace

void wristStrap(Ctx& c, const Str& strapCh, const Str& buckleCh, Side side, double at, double width, double base, double theta) {
  const Tube& arm = c.tube("arm", side);
  const double t = arm.m("wrist", -at);
  const double dt = width / 2 / arm.length;
  c.loft(strapCh, arm, {.from = t - dt, .to = t + dt, .steps = 3, .offset = [=](double k) { return base + 0.002 * strapped(k); }});
  Vec3 p, n;
  arm.surf(t, theta, p, n);
  const Vec3 along = Vec3().crossVectors(X, n).normalize();
  const Skin skin = skinAt(arm, t);
  buckle(c.m(buckleCh), p.addScaledVector(n, base + 0.0032), n, along, 0.0075, width * 0.7, skin, 0.0012);
  // the loose end, tucked back along the strap
  List<Vec3> pts;
  for (const double d : {0.0, 0.3, 0.6}) {
    arm.surf(t, theta - d, p, n);
    pts.push_back(p.addScaledVector(n, base + 0.003));
  }
  strap(c.m(strapCh), pts, skin, width * 0.4, 0.001, X);
}

LaceRow armRow(const Tube& arm, double t, double theta, double half, double off) {
  LaceRow row;
  row.skin = skinAt(arm, t);
  Vec3 n;
  arm.surf(t, theta - half, row.a, n);
  row.a.addScaledVector(n, off);
  arm.surf(t, theta + half, row.b, n);
  row.b.addScaledVector(n, off);
  arm.surf(t, theta, row.m, row.n);
  row.m.addScaledVector(row.n, off);
  return row;
}

List<Cover> gloveCovers(const Ctx& c, double len, bool hands) {
  const double from = c.t.armL.m("wrist", -len + 0.02);
  List<Cover> out;
  if (len > 0.03) out = {{"armL", from, 1}, {"armR", from, 1}};
  if (hands) out.insert(out.end(), {{"handL", 0, 1}, {"handR", 0, 1}});
  return out;
}

namespace {

/** How far up the arm the plate of the gauntlets goes. */
double gauntletLen(const Ctx& c) { return min(GAUNTLET_LEN, (c.d.wristX - c.d.elbowX) * 0.62); }

void bring() {
  registerPart({
    .id = "short",
    .slot = "gloves",
    .filed = filed("renaissance-modern"),
    .label = "Short gloves",
    .channels = {
      {"main", {.label = "Leather", .color = "#5b4130", .kind = "leather"}},
      {"trim", {.label = "Binding & strap", .color = "#35261b", .kind = "leather"}},
      {"buckle", {.label = "Buckle", .color = "#8f8a78", .kind = "metal"}},
    },
    .build = [](Ctx& c) {
      const double hs = handScale(c);
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& arm = c.tube("arm", side);
        const Tube& h = c.tube("hand", side);
        hand(c, "main", side, sgn);
        fingerSeams(c, "main", sgn);
        points(c, "main", side, PALM);
        // a padded panel over the knuckles, and a reinforced palm
        patch(c, "main", h, h.m("knuckles", -0.026 * hs), h.m("knuckles", -0.002 * hs), 28 * DEG, 152 * DEG, PALM, 0.0022, 4);
        patch(c, "main", h, h.m("wrist", 0.016 * hs), h.m("knuckles", -0.012 * hs), 212 * DEG, 328 * DEG, PALM, 0.0016, 4);
        // flared cuff with a bound edge and a strap across the back of the wrist
        cuff(c, "main", side, 0.05, [](double k) { return LAYER.under + 0.004 * (1 - k) * (1 - k); });
        band(c, "trim", arm, arm.m("wrist", -0.052), arm.m("wrist", -0.041), LAYER.under + 0.0034, 0.0018);
        wristStrap(c, "trim", "buckle", side, 0.016, 0.013, PALM + 0.0022);
      });
    },
    .covers = [](Ctx& c) { return gloveCovers(c, 0.05); },
  });

  registerPart({
    .id = "long",
    .slot = "gloves",
    .filed = filed("renaissance-modern"),
    .label = "Long gloves",
    .tags = {"cuffed"},
    .channels = {
      {"main", {.label = "Fabric", .color = "#27262c", .kind = "cloth"}},
      {"trim", {.label = "Hem", .color = "#3d3a47", .kind = "cloth"}},
      {"button", {.label = "Buttons", .color = "#cfc8b8", .kind = "plastic"}},
    },
    .build = [](Ctx& c) {
      const double len = longLen(c);
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& arm = c.tube("arm", side);
        hand(c, "main", side, sgn, PALM - 0.0008, GROW - 0.0006);
        fingerSeams(c, "main", sgn, GROW - 0.0006);
        points(c, "main", side, PALM - 0.0008);
        // the sleeve gathers a little at the wrist and the elbow
        const double wr = arm.m("wrist", -0.012);
        const double el = arm.m("elbow");
        const double L = arm.length;
        const auto fold = [L](double t, double at, double th) { return 0.0014 * exp(-pow(((t - at) * L) / 0.022, 2)) * cos(((t - at) * L) / 0.0075 + sin(th * 3)); };
        cuff(c, "main", side, len, [=](double, double th, double t) { return LAYER.under - 0.002 + fold(t, wr, th) + fold(t, el, th); }, 0.004, PALM);
        band(c, "trim", arm, arm.m("wrist", -len - 0.002), arm.m("wrist", -len + 0.016), LAYER.under - 0.001, 0.0022);
        // the seam down the inside of the arm, and three buttons closing the wrist
        piping(c, "main", arm, [&](double f) -> V2 { return {lerp(arm.m("wrist", -len + 0.018), arm.m("wrist", -0.004), f), PALMSIDE}; }, LAYER.under - 0.0018, 0.0011, 12);
        for (int i = 0; i < 3; i++) {
          const double t = arm.m("wrist", -0.018 - i * 0.017);
          Vec3 p, n;
          arm.surf(t, PALMSIDE + 0.24, p, n);
          stud(c.m("button"), p.addScaledVector(n, LAYER.under - 0.0016), n, 0.0034, skinAt(arm, t), 0.0022, 3);
        }
      });
    },
    .covers = [](Ctx& c) { return gloveCovers(c, longLen(c)); },
  });

  registerPart({
    .id = "gauntlets",
    .slot = "gloves",
    .filed = filed("medieval renaissance europe"),
    .label = "Gauntlets",
    .tags = {"cuffed"},
    .channels = {
      {"main", {.label = "Plate", .color = "#8b9299", .kind = "metal"}},
      {"trim", {.label = "Trim & rivets", .color = "#84703f", .kind = "metal"}},
      {"leather", {.label = "Glove", .color = "#2b2420", .kind = "leather"}},
    },
    .build = [](Ctx& c) {
      const double hs = handScale(c);
      const double len = gauntletLen(c);
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& arm = c.tube("arm", side);
        const Tube& h = c.tube("hand", side);
        const double L = arm.length;
        const Skin& hb = c.rigid(sideBone(side, "Hand"));
        // a leather glove carries the plates
        hand(c, "leather", side, sgn, PALM, underPlates(c));
        // three lames over the back of the hand, then one plate across the knuckles
        c.loft("main", h, {
          .from = h.m("wrist", 0.004 * hs),
          .to = h.m("knuckles", -0.017 * hs),
          .cols = 10,
          .steps = 9,
          .theta = V2{-16 * DEG, 196 * DEG},
          .offset = [](double k) { return 0.0046 + 0.0026 * (1 - mod(k * 3 + 1e-6, 1)); },
          .lipStart = 0.003,
          .lipEnd = 0.003,
        });
        c.loft("main", h, {
          .from = h.m("knuckles", -0.022 * hs),
          .to = h.m("knuckles", 0.008 * hs),
          .cols = 10,
          .steps = 4,
          .theta = V2{-4 * DEG, 184 * DEG},
          .offset = [](double k) { return 0.0058 + 0.0042 * pow(max(0, sin(PI * k)), 0.6); },
          .lipStart = 0.003,
          .lipEnd = 0.003,
        });
        for (const Finger f : FINGERS) {
          const Digit dg = digit(c, f, sgn);
          fingerPlates(c, "main", dg, 0.0034);
          // a gadling on each knuckle
          if (f != Finger::Thumb) stud(c.m("trim"), dg.on(-0.002, 0, 0.0085), dg.nrm, 0.0058 * hs, hb, 0.0042, 3);
        }
        // flared cuff that swallows any sleeve
        const double span = len + 0.014;
        const double flare = max(LAYER.outer, sleeveGap(c)) + 0.016;
        c.loft("main", arm, {
          .from = arm.m("wrist", -len),
          .to = arm.m("wrist", 0.014),
          .steps = 12,
          .offset = [=](double k) {
            const double x = -len + span * k;
            return x < -0.024 ? lerp(flare, flare - 0.01, (x + len) / (len - 0.024)) : lerp(flare - 0.01, 0.009, smoothstep(-0.024, 0.012, x));
          },
          .lipStart = 0.008,
        });
        band(c, "trim", arm, arm.m("wrist", -len - 0.004), arm.m("wrist", -len) + 0.02 / L, flare, 0.005, {.steps = 4});
        // (the cuff in flat triangles stands out of its own curve by more than the ring is thick)
        band(c, "trim", arm, arm.m("wrist", -0.04), arm.m("wrist", -0.022), flare - (c.facet ? 0.006 : 0.012), 0.004, {.steps = 4});
        // a ridge along the back of the cuff and a ring of rivets under its rim
        piping(c, "main", arm, [&](double f) -> V2 { return {lerp(arm.m("wrist", -len + 0.022), arm.m("wrist", -0.042), f), gloves::BACK}; }, [&](double, double t) { return lerp(flare, flare - 0.01, (t - arm.m("wrist", -len)) / ((len - 0.024) / L)) + 0.0006; }, 0.0028, 4);
        const double tr = arm.m("wrist", -len + 0.03);
        for (int i = 0; i < 6; i++) {
          Vec3 p, n;
          arm.surf(tr, (30 + i * 60) * DEG, p, n);
          stud(c.m("trim"), p.addScaledVector(n, flare - 0.0025), n, 0.0036, skinAt(arm, tr), 0.0022, 3);
        }
      });
    },
    .covers = [](Ctx& c) { return gloveCovers(c, gauntletLen(c) - 0.03); },
  });

  registerPart({
    .id = "fingerless",
    .slot = "gloves",
    .filed = filed("modern wasteland"),
    .label = "Fingerless gloves",
    // (it lies on the bare hand, which is drawn without what would come through it)
    .tags = {"onhand"},
    .channels = {
      {"main", {.label = "Leather", .color = "#29292c", .kind = "leather"}},
      {"pad", {.label = "Knuckle guard", .color = "#46484d", .kind = "rubber"}},
      {"strap", {.label = "Wrist strap", .color = "#1b1b1d", .kind = "cloth"}},
    },
    .build = [](Ctx& c) {
      const double hs = handScale(c);
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& h = c.tube("hand", side);
        const Tube& arm = c.tube("arm", side);
        const Skin& hb = c.rigid(sideBone(side, "Hand"));
        c.loft("main", h, {.from = 0, .to = h.m("knuckles", 0.007 * hs), .rows = 30, .offset = PALM, .lipEnd = 0.003});
        cuff(c, "main", side, 0.04, [](double k) { return LAYER.under - 0.001 + 0.002 * (1 - k); }, 0.004);
        // each finger keeps the first joint of its sleeve, hemmed short of the knuckle; the rest is bare
        List<Vec3> guard;
        for (const Finger f : FINGERS) {
          const Digit dg = digit(c, f, sgn);
          fingerSleeve(c, "main", dg, dg.len[0] * (f == Finger::Thumb ? 0.9 : 0.6), GROW);
          if (f == Finger::Thumb) continue;
          // a moulded guard: a dome on each knuckle, joined by a bar
          const Vec3 top = dg.on(-0.004 * hs, 0, PALM + 0.0012);
          guard.push_back(top);
          ball(c.m("pad"), facing(top, dg.nrm, {0.0086 * hs, 0.0098 * hs, 0.0046 * hs}), hb, {.rows = 4, .cols = 8});
        }
        strap(c.m("pad"), guard, hb, 0.0066 * hs, 0.0022, X, {.cols = 6});
        // stitched palm pad, a seam round the back of the hand, and a velcro strap at the wrist
        patch(c, "main", h, h.m("wrist", 0.014 * hs), h.m("knuckles", -0.012 * hs), 210 * DEG, 330 * DEG, PALM, 0.0018, 4);
        piping(c, "main", h, [&](double f) -> V2 { return {h.m("wrist", (0.03 + 0.026 * sin(PI * f)) * hs), lerp(42, 138, f) * DEG}; }, PALM + 0.0002, 0.001, 8);
        const double tw = arm.m("wrist", -0.014);
        const double dt = 0.0095 / arm.length;
        c.loft("strap", arm, {.from = tw - dt, .to = tw + dt, .steps = 3, .offset = [](double k) { return PALM + 0.0018 + 0.0016 * strapped(k); }});
        // the tab laps over itself on the back of the wrist
        List<Vec3> tab;
        for (const double a : {0.55, 0.2, -0.15, -0.5}) {
          Vec3 p, n;
          arm.surf(tw, gloves::BACK + a, p, n);
          tab.push_back(p.addScaledVector(n, PALM + 0.0042));
        }
        strap(c.m("strap"), tab, skinAt(arm, tw), 0.0078, 0.0011, X);
      });
    },
    .covers = [](Ctx& c) { return gloveCovers(c, 0.04, false); },
  });

  registerPart({
    .id = "mittens",
    .slot = "gloves",
    .filed = filed("prehistoric medieval-modern"),
    .label = "Mittens",
    .channels = {
      {"main", {.label = "Wool", .color = "#8a3d35", .kind = "knit"}},
      {"fur", {.label = "Fur cuff", .color = "#d6cebd", .kind = "fur"}},
      {"stripe", {.label = "Stripes", .color = "#cfc7b4", .kind = "knit"}},
    },
    .build = [](Ctx& c) {
      const double hs = handScale(c);
      const auto& d = c.d;
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& arm = c.tube("arm", side);
        const Tube& h = c.tube("hand", side);
        const double off = 0.0075;
        c.loft("main", h, {.from = 0, .to = 1, .rows = 20, .offset = off});
        // one soft pocket for all four fingers; it curls with the middle finger
        const Digit mid = digit(c, Finger::Middle, sgn);
        const double l0 = mid.len[0], l1 = mid.len[1];
        const double knuckle = (d.wristX + 0.091 * hs) * sgn;
        const auto pocket = [&](const Vec3& p) {
          const double s = (p.x - knuckle) * sgn;
          const double a = smoothstep(-0.014, 0.012, s);
          const double b = smoothstep(l0 - 0.012, l0 + 0.012, s);
          const double e = smoothstep(l0 + l1 - 0.01, l0 + l1 + 0.01, s);
          Skin w{};
          w[mid.bones[0]] = float(1 - a);
          w[mid.bones[1]] = float(a * (1 - b));
          w[mid.bones[2]] = float(a * b * (1 - e));
          w[mid.bones[3]] = float(a * b * e);
          return w;
        };
        const V3 centre{(d.wristX + 0.118 * hs) * sgn, d.shoulderY - 0.001 * hs, -0.001 * hs};
        ball(c.m("main"), xf(centre, {0, 0, 0}, {0.071 * hs, 0.0215 * hs, 0.05 * hs}), pocket, {
          .rows = 12,
          .cols = 16,
          .warp = [](Vec3& p) { p.set(spow(p.x, 0.8), spow(p.y, 0.9), spow(p.z, 0.72)); },
        });
        thumb(c, "main", sgn, 0.0062 * hs);
        // the seam round the edge of the pocket, where back and palm are knitted together
        List<Vec3> seam;
        List<Skin> skins;
        for (int i = 0; i <= 12; i++) {
          const double a = lerp(-74, 74, i / 12.0) * DEG;
          seam.push_back(Vec3(centre[0] + sgn * 0.0715 * hs * spow(cos(a), 0.8), centre[1], centre[2] - 0.0505 * hs * spow(sin(a), 0.72)));
          skins.push_back(pocket(seam.back()));
        }
        sweep(c.m("main"), seam, 0.0016, byIndex(std::move(skins)), {.cols = 4});
        // two stripes round the hand
        for (const double x : {0.03, 0.05}) band(c, "stripe", h, h.m("wrist", (x - 0.006) * hs), h.m("wrist", (x + 0.006) * hs), off + 0.0002, 0.0012, {.steps = 3});
        const double seed = sgn > 0 ? 3 : 51;
        const double base = max(0.01, sleeveGap(c) + 0.004);
        c.loft("fur", arm, {
          .from = arm.m("wrist", -0.05),
          .to = arm.m("wrist", 0.012),
          .cols = 20,
          .steps = 7,
          .offset = [=](double k, double th) { return base + (0.014 + 0.009 * noise1(th * 5 + seed + k * 3)) * sqrt(max(0, sin(PI * k))); },
        });
        c.loft("main", arm, {.from = arm.m("wrist", -0.03), .to = 1, .rows = 30, .offset = 0.009});
      });
    },
    .covers = [](Ctx& c) { return gloveCovers(c, 0.04); },
  });

  registerPart({
    .id = "boxing",
    .slot = "gloves",
    .filed = filed("modern"),
    .label = "Boxing gloves",
    .channels = {
      {"main", {.label = "Glove", .color = "#7c2a26", .kind = "leather"}},
      {"cuff", {.label = "Cuff", .color = "#d5d0c4", .kind = "leather"}},
      {"laces", {.label = "Laces", .color = "#d9d4c8"}},
      {"trim", {.label = "Piping", .color = "#241c1a", .kind = "leather"}},
    },
    .build = [](Ctx& c) {
      const double hs = handScale(c);
      const auto& d = c.d;
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& arm = c.tube("arm", side);
        const Skin& hb = c.rigid(sideBone(side, "Hand"));
        // the fist: padded over the knuckles, flatter underneath, narrowing to the wrist
        const Mat4 fist = xf({(d.wristX + 0.083 * hs) * sgn, d.shoulderY - 0.008 * hs, 0.002}, {0, 0, 0}, {0.088 * hs, 0.058 * hs, 0.066 * hs});
        const auto shape = [&](Vec3& p) {
          p.set(spow(p.x, 0.78), spow(p.y, 0.85), spow(p.z, 0.82));
          const double k = smoothstep(0.25, -1, p.x * sgn);
          p.y *= 1 - 0.34 * k;
          p.z *= 1 - 0.34 * k;
          if (p.y < 0) p.y *= 0.82;
          // the grip crease across the palm
          p.y += 0.07 * exp(-pow((p.x * sgn - 0.18) / 0.1, 2)) * smoothstep(0, -0.5, p.y);
        };
        ball(c.m("main"), fist, hb, {.rows = 14, .cols = 18, .warp = shape});
        // the thumb, stitched to the side of the fist
        ball(c.m("main"), xf({(d.wristX + 0.074 * hs) * sgn, d.shoulderY - 0.016 * hs, 0.06 * hs}, {0, -sgn * 20 * DEG, 0}, {0.052 * hs, 0.03 * hs, 0.028 * hs}), hb, {.rows = 8, .cols = 12});
        // piping round the fist where the back panel meets the palm
        List<Vec3> ring;
        for (int i = 0; i < 22; i++) {
          const double a = (i / 22.0) * PI * 2;
          Vec3 p(cos(a), -0.12, sin(a));
          p.normalize();
          shape(p);
          ring.push_back(p.multiplyScalar(1 + 0.006).applyMatrix4(fist));
        }
        sweep(c.m("trim"), ring, 0.0017, hb, {.closed = true, .cols = 4});
        // strapped cuff with a bound edge
        const double base = max(0.011, sleeveGap(c) + 0.003);
        const auto bulge = [](double k) { return 0.011 * pow(sin(PI * min(1, 0.15 + k * 0.85)), 0.5); };
        c.loft("cuff", arm, {.from = arm.m("wrist", -0.09), .to = arm.m("wrist", 0.012), .steps = 8, .offset = [=](double k) { return base + bulge(k); }, .lipStart = 0.008});
        band(c, "trim", arm, arm.m("wrist", -0.093), arm.m("wrist", -0.081), base + 0.0045, 0.002, {.steps = 3});
        band(c, "trim", arm, arm.m("wrist", -0.012), arm.m("wrist", 0.004), base + 0.006, 0.0025, {.steps = 3});
        // laced up the inside of the wrist
        List<LaceRow> rows;
        for (int i = 0; i < 5; i++) {
          const double k = i / 4.0;
          const double t = arm.m("wrist", lerp(-0.024, -0.072, k));
          const double off = base + bulge((arm.sOf(t) - arm.sOf(arm.m("wrist", -0.09))) / 0.102) + 0.0006;
          rows.push_back(armRow(arm, t, PALMSIDE, 0.24, off));
        }
        lacing(c, "laces", "trim", rows, {.r = 0.0019, .eye = 0.0034, .lift = 0.0034, .bow = 0.02});
      });
    },
    .covers = [](Ctx& c) { return gloveCovers(c, 0.09); },
  });

  registerPart({
    .id = "bracers",
    .slot = "gloves",
    .filed = filed("prehistoric ancient medieval renaissance wasteland"),
    .label = "Bracers",
    .tags = {"cuffed"},
    .channels = {
      {"main", {.label = "Leather", .color = "#4c3525", .kind = "leather"}},
      {"trim", {.label = "Buckles & rivets", .color = "#857a5c", .kind = "metal"}},
      {"strap", {.label = "Straps & edging", .color = "#2c2018", .kind = "leather"}},
      {"laces", {.label = "Laces", .color = "#6d5a41", .kind = "leather"}},
    },
    .build = [](Ctx& c) {
      const BracerSpan s = bracerSpan(c);
      // worn over a shirt sleeve, or snug on a bare forearm
      const double base = max(0.008, sleeveGap(c) + 0.007);
      c.sides([&](Side side, double, SideBone) {
        const Tube& arm = c.tube("arm", side);
        const double t0 = arm.m("wrist", -s.len);
        const double t1 = arm.m("wrist", -s.end);
        const auto gap = [=](double t) {
          const double k = (t - t0) / (t1 - t0);
          return base + 0.005 * (1 - k) * (1 - k);
        };
        const Off all = [=](double, double, double t) { return gap(t); };
        c.loft("main", arm, {.from = t0, .to = t1, .steps = 10, .offset = all, .lipStart = 0.006, .lipEnd = 0.006});
        // rolled edges, and a raised panel tooled down the back of the forearm
        band(c, "strap", arm, t0 - 0.003, t0 + (t1 - t0) * 0.07, gap(t0) + 0.0005, 0.0024, {.steps = 3});
        band(c, "strap", arm, t1 - (t1 - t0) * 0.07, t1 + 0.003, gap(t1) + 0.0005, 0.0024, {.steps = 3});
        patch(c, "main", arm, lerp(t0, t1, 0.14), lerp(t0, t1, 0.86), 48 * DEG, 132 * DEG, all, 0.0026, 5);
        for (const double e : {-1, 1}) piping(c, "strap", arm, [&](double f) -> V2 { return {lerp(t0, t1, lerp(0.12, 0.88, f)), (90 + e * 50) * DEG}; }, [&](double, double t) { return gap(t) + 0.0004; }, 0.0012, 6);
        // two straps buckled on the outside of the arm, each riveted to the leather
        for (const double f : {0.3, 0.68}) {
          const double t = lerp(t0, t1, f);
          const double dt = 0.0085 / arm.length;
          c.loft("strap", arm, {.from = t - dt, .to = t + dt, .steps = 3, .offset = [=](double k) { return gap(t) + 0.0006 + 0.0022 * strapped(k); }});
          Vec3 p, n;
          arm.surf(t, 12 * DEG, p, n);
          const Skin skin = skinAt(arm, t);
          buckle(c.m("trim"), p.addScaledVector(n, gap(t) + 0.004), n, Vec3().crossVectors(X, n).normalize(), 0.008, 0.0105, skin, 0.0013);
          for (const double a : {150, 205}) {
            arm.surf(t, a * DEG, p, n);
            stud(c.m("trim"), p.addScaledVector(n, gap(t) + 0.0026), n, 0.003, skin, 0.0018, 3);
          }
        }
        // laced closed along the inside of the arm
        List<LaceRow> rows;
        for (int i = 0; i < 6; i++) {
          const double t = lerp(t0, t1, lerp(0.9, 0.1, i / 5.0));
          rows.push_back(armRow(arm, t, PALMSIDE, 0.2, gap(t) + 0.0005));
        }
        lacing(c, "laces", "trim", rows, {.r = 0.0017, .eye = 0.003, .lift = 0.003});
      });
    },
    .covers = [](Ctx& c) -> List<Cover> {
      const BracerSpan s = bracerSpan(c);
      const Tube& a = c.t.armL;
      const double from = a.m("wrist", -s.len + 0.02), to = a.m("wrist", -s.end - 0.02);
      return {{"armL", from, to}, {"armR", from, to}};
    },
  });
}

}  // namespace

}  // namespace fx::parts

namespace fx { void bring_parts_gloves() { parts::bring(); } }
