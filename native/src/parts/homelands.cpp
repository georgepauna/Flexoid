#include "homelands.h"

#include "../config.h"
#include "../core/prims.h"
#include "back.h"
#include "boots.h"
#include "bottoms.h"
#include "capes.h"
#include "casual.h"
#include "gear.h"
#include "hair.h"
#include "hats.h"
#include "modern.h"

/**
 * What people wear at home, in ten places far from each other: high clogs and a hat of horsehair, a short jacket over a
 * skirt like a bell, a coat stuffed with cotton and one shot through with studs, a kilt of tails, the wide trousers of the
 * plains, boots and eye-guards for the ice, leather shorts for the hay harvest, a bonnet, a fisherman's smock, a coat with
 * its cartridges on the breast and the tall fur cap that goes with it.
 */
namespace fx::parts {

using gear::on;
using hats::gapOf;
using tops::Fit;

namespace {

constexpr Vec3 Y(0, 1, 0), Z(0, 0, 1);
const Mat4& TURN() { static const Mat4 m = xf({0, 0, 0}, {90 * DEG, 0, 0}); return m; }

/** The drawn lines of a garment, called something else. */
ChannelDef inkAs(const Str& label) { ChannelDef d = INK; d.label = label; return d; }

/** `[one, ...more, ...last]` */
List<Cover> all(const Cover& one, const List<Cover>& more, const List<Cover>& last = {}) {
  List<Cover> l{one};
  l.insert(l.end(), more.begin(), more.end());
  l.insert(l.end(), last.begin(), last.end());
  return l;
}

// (the foot stands in the sole, not on it, so the board is no thicker than the toes: what is hollow under it is drawn in shadow round its edge, and what is left between are the teeth)
const BootSpec& TEETH() {
  static const BootSpec s{.off = 0.0022, .top = 0, .sole = 0.0205, .margin = 0.004, .crisp = 0.24, .toe = Toe::Round};
  return s;
}

const BootSpec& SEAL() {
  static const BootSpec s{
    .off = 0.0082,
    .top = 0.3,
    .topFn = [](double th) { return 0.012 * near(th, FRONT, 1.0); },
    .shaftOff = [](double k) { return SHAFT + 0.003 + 0.006 * (1 - k) * (1 - k); },
    .fit = SHAFT + 0.002,
    .throat = 0.03,
    .sole = 0.0052,
    .margin = 0.0006,
    .crisp = 0.5,
    .toe = Toe::Round,
  };
  return s;
}

}  // namespace

void restingHood(Ctx& c, const Str& channel, const Line& neck, double O, const Str& ruff, double size) {
  const Tube& t = c.t.torso;
  const double L = t.length;
  const double w = t.ring(t.m("shoulder")).r[0];
  const int N = 30;
  const double bald = c.ragged() ? 6 + floor(c.rand(5) * 16) : -9;
  Vec3 p, n;
  t.surf(t.m("collar", -0.012), BACK, p, n);
  ball(c.m(channel), xf({0, p.y - 0.004, p.z - 0.044 * size}, {0.5, 0, 0}, {w * 0.86, 0.105 * size, 0.08 * size}), c.rigid(Chest), {
    .rows = 10,
    .cols = 18,
    .warp = [](Vec3& q) {
      if (q.z > 0) q.z *= 0.5;
      q.y -= 0.3 * (1 - q.x * q.x);
    },
  });
  const auto rise = [](double th) { return 0.013 + 0.015 * near(th, BACK, 1.8); };
  c.loft(channel, t, {
    .from = [=](double th) { return neck(th) - 0.036 / L; },
    .to = [=](double th) { return neck(th) + (0.012 + 0.014 * near(th, BACK, 1.6)) / L; },
    .cols = 40,
    .steps = 6,
    .offset = [=](double k, double th) { return O + rise(th) * sqrt(sin(PI * min(1, k * 1.1))); },
    .lipEnd = 0.012,
  });
  if (ruff.empty()) return;
  List<Vec3> pts;
  List<Skin> skins;
  for (int i = 0; i < N; i++) {
    const double th = FRONT + (double(i) / N) * TAU;
    const double tt = neck(th) - (0.03 - 0.028 * near(th, BACK, 1.6)) / L;
    t.surf(tt, th, p, n);
    pts.push_back(p.clone().addScaledVector(n, O + rise(th) + 0.014));
    skins.push_back(skinAt(t, tt));
  }
  sweep(c.m(ruff), pts, [=](double f) { return abs(f * N - bald) < 2 ? 0.012 : 0.024 + 0.0045 * noise1(f * 41); },
    [&](const Vec3&, double f) { return skins[static_cast<int>(round(f * N)) % N]; }, {.closed = true, .cols = 8});
}

namespace {

void bring() {
  registerPart({
    .id = "highclogs",
    .slot = "boots",
    .filed = filed("medieval-modern eastasia"),
    .label = "Clogs on two teeth",
    .about = "A board of light wood under a bare foot, standing on two thin upright blocks, and a cord of cloth that forks from between the toes: it keeps a hem out of the mud, clacks on every step of the bath-house stair and has to be learnt young.",
    .walks = {"townsfolk", "labourer", "performer", "learned", "traveller", "gentry", "rogue"},
    .channels = {{"main", {.label = "Wood", .color = "#c79a62", .kind = "plastic"}}, {"cord", {.label = "Cord", .color = "#8e2430"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      c.sides([&](Side side, double sgn, SideBone) {
        const Shoe sh = shoe(c, side, sgn, TEETH());
        const Skin& hb = c.rigid(sh.footBone);
        const Skin& tb = c.rigid(side == Side::L ? LeftToes : RightToes);
        const double k = sh.ft, toe = sgn > 0 ? 180 - 63 : 63, H = TEETH().sole;
        sole(sh, "main");
        // the hollows: round the heel, between the teeth on either side, round the toes (a worn tooth is down to half at the heel)
        const List<RimPt> edge = rim(sh, 72, TEETH().margin + 0.0006, [](double) { return 0.0058; });
        const int count = static_cast<int>(edge.size());
        const double heel = c.ragged() ? 0.005 : 0.0105;
        const auto dark = [=](double z) { return !(abs(z - 0.082 * k) < 0.0105 * k || abs(z - 0.006 * k) < heel * k); };
        const auto bone = [&](const Vec3& p) { return p.z > 0.108 * k ? tb : hb; };
        int first = 0;
        while (first < count - 1 && !(dark(edge[first].p.z) && !dark(edge[(first + count - 1) % count].p.z))) first++;
        List<Vec3> run;
        for (int i = 0; i <= count; i++) {
          const RimPt& q = edge[(first + i) % count];
          if (i < count && dark(q.p.z)) {
            run.push_back(q.p);
            continue;
          }
          if (run.size() > 1) sweep(c.m("ink"), run, Girth(0.0053, 0.0016), bone, {.cols = 6, .caps = true, .up = Y});
          run.clear();
        }
        const auto at = [&](double z, double deg, double up) {
          Vec3 p, n;
          sh.foot.surf(sh.fz(z), deg * DEG, p, n);
          return p.addScaledVector(n, up);
        };
        const Vec3 post = at(0.1285, toe, 0.004);
        sweep(c.m("cord"), {Vec3(post.x, H - 0.004, post.z), post.clone().add(Vec3(0, 0.003, -0.002))}, 0.0046 * k, tb, {.cols = 7, .caps = true});
        for (const double e : {1, -1}) {
          if (c.torn() && sgn > 0 && e > 0) continue;
          const double end = e > 0 ? 2 : 178;
          List<Vec3> pts;
          for (const double f : spread(0, 1, 9)) pts.push_back(at(lerp(0.129, 0.034, pow(f, 0.85)), lerp(toe, end, pow(f, 1.15)), 0.0052));
          sweep(c.m("cord"), pts, [=](double f) { return (0.0042 + 0.0022 * sin(PI * f)) * k; }, bone, {.cols = 7, .caps = true});
        }
      });
    },
  });

  registerPart({
    .id = "horsehairhat",
    .slot = "hat",
    .filed = filed("medieval-machine eastasia"),
    .label = "Horsehair hat",
    .about = "A wide flat brim and a tall straight crown woven of black horsehair and split bamboo, so fine that the topknot shows through it, tied under the chin with a string of beads: the mark of a man who has passed his examinations, worn indoors and out.",
    .walks = {"learned", "gentry", "traveller"},
    .channels = {{"main", {.label = "Horsehair", .color = "#1b1b20", .kind = "straw"}}, {"ring", {.label = "Bamboo rings", .color = "#3a3636", .kind = "straw"}}, {"bead", {.label = "Beads", .color = "#c98a3a", .kind = "glass"}}, {"cord", {.label = "Ties", .color = "#1b1b20"}}},
    .hat = HatDef{.line = 0.8, .hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double GAP = gapOf(c, lineOf(c));
      const Mat4 m = bandFrame(c, lineOf(c), GAP, {.tilt = -3});
      const double H = 0.142;
      const bool torn = c.torn(), ragged = c.ragged();
      const auto sag = [=](Vec3& p, double a) {
        const double k = max(0, hypot(p.x, p.z) - 1);
        p.y += 0.004 * k - (torn ? 0.05 * k * k * near(a, 0.9, 0.8) : ragged ? 0.02 * k * k * near(a, 2.4, 0.7) : 0);
      };
      brim(c, m, {.r1 = 2.15, .y = [](double r) { return 0.006 + 0.01 * (r - 1); }, .n = 8, .warp = sag, .sweat = "ring", .cols = 44});
      const auto lean = [=](Vec3& p) {
        const double k = p.y / H;
        if (torn) p.x += 0.16 * k * k;
      };
      lathe(c.m("main"), {{1.02, 0.006}, {0.965, 0.05}, {0.92, 0.1}, {0.895, H - 0.003}, {0.87, H}, {0.4, H + 0.001}, {0, H + 0.001}}, m, hd, {.cols = 36, .warp = lean});
      for (const auto& [r, y] : List<V2>{{1.03, 0.012}, {0.93, 0.098}, {0.9, H - 0.004}}) lathe(c.m("ring"), {{r, y - 0.0035}, {r + 0.022, y - 0.001}, {r + 0.022, y + 0.002}, {r, y + 0.0045}}, m, hd, {.cols = 36, .warp = lean});
      for (const double r : {1.4, 1.78, 2.14}) lathe(c.m("ring"), {{r - 0.018, 0.0078 + 0.01 * (r - 1)}, {r, 0.0096 + 0.01 * (r - 1)}, {r + 0.018, 0.0078 + 0.01 * (r - 1)}}, m, hd, {.cols = 44, .warp = sag});
      // the string of beads, from the brim down past the cheeks and under the chin to the breast
      const auto pin = [&](double s) { return Vec3(cos(s > 0 ? 0.35 : PI - 0.35) * 1.12, 0.002, sin(0.35) * 1.12).applyMatrix4(m); };
      const Vec3 jaw = onHead(c, 0.04, FRONT, 0.012).p;
      const Vec3 chin = jaw.clone().add(Vec3(0, -0.012 * hs, 0.004 * hs));
      for (const double s : {1, -1}) sweep(c.m("cord"), {pin(s), onHead(c, 0.3, s > 0 ? FRONT - 1.05 : FRONT + 1.05, 0.012).p, chin}, 0.0018 * hs, hd, {.cols = 5});
      if (torn) return;
      const int n = 15;
      const double drop = ragged ? 0.05 : 0.085;
      const auto hung = [&](double f) {
        Vec3 q = f < 0.5 ? Vec3().lerpVectors(pin(1), chin, smoothstep(0, 1, f * 2)) : Vec3().lerpVectors(chin, pin(-1), smoothstep(0, 1, f * 2 - 1));
        q.y -= drop * hs * pow(sin(PI * f), 0.8);
        q.z += 0.052 * hs * pow(sin(PI * f), 0.7);
        return q;
      };
      List<Vec3> string;
      for (const double f : spread(0.001, 0.999, 25)) string.push_back(hung(f));
      sweep(c.m("cord"), string, 0.0021 * hs, hd, {.cols = 4});
      for (int i = 0; i <= n; i++) {
        if (ragged && c.rand(i) < 0.2) continue;
        ball(c.m("bead"), facing(hung(clamp(double(i) / n, 0.001, 0.999)), Z, (i % 4 == 2 ? 0.0095 : 0.0072) * hs), hd, {.rows = 5, .cols = 8});
      }
    },
  });

  registerPart({
    .id = "bellgown",
    .slot = "top",
    .filed = filed("medieval-machine eastasia"),
    .label = "Short jacket over a bell of a skirt",
    .about = "A jacket that ends just under the breast, crossed over and tied with one long ribbon in a single loop, its sleeves curved like the belly of a jar, and under it a skirt gathered from the armpits that stands out like a bell and hides the feet: she seems to float across the court.",
    .walks = {"gentry", "townsfolk", "performer", "learned"},
    .frame = "feminine",
    .tags = {"skirted", "longsleeve", "widesleeves"},
    .channels = {{"main", {.label = "Skirt", .color = "#b83a4a"}}, {"jacket", {.label = "Jacket", .color = "#e9dcae"}}, {"trim", {.label = "Collar & cuffs", .color = "#4a3a6a"}}, {"white", {.label = "White edge", .color = "#f7f3ea"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length;
      const Tube& arm = c.t.armL;
      const double AL = arm.length, O = LAYER.top + 0.003, waist = t.m("chest", -0.1), J = O + 0.0045;
      underBriefs(c, "main");
      // the skirt's band is tied round the breast, under the jacket
      c.loft("main", t, {.from = waist - 0.006 / L, .to = t.m("chest", -0.01), .rows = 8, .cols = 44, .offset = O, .tear = false});
      const SkirtOpts shape{
        .top = t.sOf(waist), .hem = c.torn() ? 0.2 : 0.022, .offset = O + 0.002, .flare = 0.5, .pleats = 26, .pleatDepth = 0.0075,
        .hemFn = c.ragged() ? HemFn([](double th) { return -0.035 * abs(sin(th * 4)); }) : HemFn(),
        .rows = 26, .cols = 96, .stiff = 0.12, .bloom = 0.075, .clear = 0.04,
      };
      skirt(c, "main", shape);
      skirtLines(c, "ink", shape, spread(0, TAU * (12.0 / 13), 13), {0.0, 0.5}, 0.0045);
      if (!c.ragged()) skirt(c, "white", shape.with({.range = V2{0.93, 0.955}, .extra = 0.0024, .lip = 0}));
      // the jacket: crossed left over right, open in a deep white-edged collar
      const double E = FRONT - 0.42;
      const auto hem = [&t](double th) { return t.m("chest", -0.082 + 0.012 * near(th, FRONT, 1.2)); };
      const auto cross = [=, &t](double th) {
        const double s = th - E;
        return abs(s) < 1.2 ? lerp(hem(FRONT) + 0.02 / L, t.m("neckBase", -0.004), pow(clamp(abs(s) / 0.95, 0, 1), 0.5)) : t.m("neckBase", -0.004);
      };
      const Line nk = [=, &t](double th) { return min(t.m("neckBase", -0.004), cross(th)); };
      c.loft("jacket", t, {.from = hem, .to = nk, .rows = 20, .cols = 56, .offset = J, .lipStart = 0.004, .lipEnd = 0.003});
      const auto edging = [&](const char* ch, double w, double up, double at) {
        piping(c, ch, t, [&](double f) { const double th = E - 1.2 + (f * TAU); return V2{nk(th) + at / L, th}; }, J + up, w, 72, 6);
      };
      edging("trim", 0.0115, 0.0016, 0);
      edging("white", 0.0048, 0.0026, 0.0105);
      c.loft("trim", t, {.from = t.m("neckBase", -0.01), .to = t.m("neckBase", 0.02), .rows = 4, .cols = 30, .theta = V2{E + 1.0, E - 1.0 + TAU}, .offset = [=](double k) { return lerp(J, 0.0095, k); }, .tear = false});
      // the ribbon: one loop, two long ends
      const Pt r0 = on(t, t.m("chest", -0.04), FRONT + 0.16, J + 0.006);
      const Skin ch = skinAt(t, t.m("chest", -0.04));
      const double d = c.torn() ? 0.12 : 0.4;
      ball(c.m("trim"), facing(r0.p, r0.n, {0.0135, 0.0115, 0.008}), ch, {.rows = 5, .cols = 9});
      sweep(c.m("trim"), {r0.p, r0.p.clone().add(Vec3(0.045, 0.014, 0.012)), r0.p.clone().add(Vec3(0.082, 0.0, 0.004)), r0.p.clone().add(Vec3(0.048, -0.018, 0.012)), r0.p}, Girth(0.0135, 0.0022), ch, {.cols = 6, .up = Y});
      const auto zAt = [&](double y) { const double v = clamp((t.sOf(waist) - y) / (t.sOf(waist) - 0.022), 0, 1); return r0.p.z + 0.006 + 0.02 * v + 0.13 * v * v; };
      for (const auto& [x, len] : List<V2>{{-0.008, d}, {0.024, d * 0.86}}) {
        const double y1 = r0.p.y - len;
        List<Vec3> pts;
        for (const double f : spread(0, 1, 7)) {
          const double y = lerp(r0.p.y, y1, f);
          pts.push_back(Vec3(r0.p.x + x * min(1, f * 4) - 0.01 * f, y, zAt(y) + 0.028 * smoothstep(0, 0.4, f)));
        }
        sweep(c.m("trim"), pts, Girth(0.0145, 0.002), ch, {.cols = 6, .caps = true, .up = Vec3(1, 0, 0)});
      }
      strokes(c, "ink", t, J + 0.0005, {
        {t.m("chest", -0.05), t.m("chest", 0.01), BACK, BACK},
        {t.m("chest", -0.06), t.m("chest", -0.02), FRONT + 0.75, FRONT + 0.9},
        {t.m("chest", -0.06), t.m("chest", -0.02), FRONT - 0.95, FRONT - 1.05},
      }, {.width = 0.0018});
      // the sleeves, hanging in a curve from the wrist to the armpit
      const double w = arm.m("wrist", -0.004), s0 = arm.m("shoulder", 0.02);
      const Fit sl = [=](double th, double tt) {
        const double k = clamp((tt - s0) / (w - s0), 0, 1);
        return J - 0.002 + 0.004 * k + 0.062 * pow(max(0, sin(PI * pow(k, 1.25))), 0.9) * pow(near(th, BACK, 1.6), 0.8) + 0.004 * k;
      };
      fittedSleeves(c, "jacket", w, sl, {.ink = "ink", .neck = nk});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        band(c, "trim", tube, w - 0.045 / AL, w - 0.008 / AL, 0, 0.0016, {.offset = [=](double, double th, double tt) { return sl(th, tt) + 0.0012; }});
        band(c, "white", tube, w - 0.009 / AL, w + 0.004 / AL, 0, 0.0016, {.offset = [=](double, double th, double tt) { return sl(th, tt) + 0.0014; }});
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("chest", -0.1), c.t.torso.m("collar", -0.06)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "cottoncoat",
    .slot = "top",
    .filed = filed("medieval-machine eastasia steppe | modern wasteland"),
    .label = "Coat stuffed with cotton",
    .about = "A coat to the knee as thick as a mattress, cotton wadding stitched between two cloths in long channels, shut at the side with knotted loops, a high collar and cuffs of sheepskin: a farmer in it cannot put his arms down, and does not feel January.",
    .walks = {"labourer", "traveller", "guard", "townsfolk"},
    .tags = {"outer", "skirted", "thicksleeves", "padded", "longsleeve"},
    .channels = {{"main", {.label = "Cloth", .color = "#38506a"}}, {"fur", {.label = "Sheepskin", .color = "#e3d6ba", .kind = "fur"}}, {"knot", {.label = "Knots", .color = "#1e2c3a"}}, {"patch", {.label = "Patches", .color = "#6a7a8a"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length;
      const Tube& arm = c.t.armL;
      const double AL = arm.length, O = LAYER.outer + 0.004, waist = t.m("waist", -0.03);
      const int K = 18;
      // a ridge between every two rows of stitches
      const auto pad = [=](double th) { return 0.0048 * sqrt(abs(sin((K * th) / 2))); };
      const auto fit = [=](double th) { return O + pad(th); };
      const Line neck = [&t](double th) { return t.m("neckBase", -0.004 - 0.012 * near(th, FRONT, 0.7)); };
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, [=](double, double th) { return fit(th); }, {}, 26, K * 6);
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - (c.torn() ? 0.26 : 0.4), .offset = O + 0.003, .flare = 0.13, .pleats = K, .pleatDepth = 0.0048, .cols = K * 6, .stiff = 0.15, .bloom = 0.006, .clear = 0.03});
      skirt(c, "main", shape);
      List<Stroke> lines;
      for (const double a : spread(0, TAU * (1 - 1.0 / K), K)) lines.push_back({waist, t.m("chest", 0.05), a, a});
      strokes(c, "ink", t, [=](double th) { return O + 0.0005 + pad(th) * 0.4; }, lines, {.width = 0.0016, .taper = false});
      // the lap: from the throat to under the right arm, and down
      const double E = PI - 0.3, ch = t.m("chest", -0.075);
      const auto edge = [&](double f) { return V2{lerp(neck(FRONT) - 0.008 / L, ch, pow(f, 0.65)), lerp(FRONT, E, f)}; };
      const auto over = [=](double th) { return fit(th) + 0.0016; };
      piping(c, "main", t, edge, over, 0.0062, 30, 6);
      piping(c, "main", t, [=](double f) { return V2{lerp(ch, waist, f), E}; }, over, 0.0062, 10, 6);
      skirt(c, "main", shape.with({.theta = V2{E - 0.05, E + 0.05}, .cols = 2, .extra = 0.0052, .lip = 0}));
      const auto loop = [&](double tt, double th, double dir) {
        const Pt q = on(t, tt, th, fit(th) + 0.007);
        const Skin s = skinAt(t, tt);
        const Vec3 x = Vec3().crossVectors(Y, q.n).normalize().multiplyScalar(dir);
        ball(c.m("knot"), facing(q.p, q.n, {0.0074, 0.0074, 0.006}), s, {.rows = 4, .cols = 8});
        for (const double e : {1, -1}) sweep(c.m("knot"), {q.p, q.p.clone().addScaledVector(x, e * 0.03).addScaledVector(q.n, -0.002)}, 0.003, s, {.cols = 5, .caps = true});
      };
      for (const double f : {0.06, 0.55, 1.0}) if (!(c.ragged() && f == 0.55)) loop(edge(f)[0], edge(f)[1], 1);
      loop(lerp(ch, waist, 0.65), E, 1);
      // the collar, the cuffs and a line of fleece showing at the hem
      const auto fluff = [](double a, double b) { return 0.0026 * noise1(a * 9 + b * 5); };
      c.loft("fur", t, {
        .from = [=](double th) { return neck(th) - 0.008 / L; },
        .to = t.m("neckBase", 0.052),
        .rows = 7,
        .cols = 44,
        .theta = V2{FRONT + 0.1, FRONT + TAU - 0.1},
        .offset = [=](double k, double th) { return lerp(O + 0.002, 0.017, k) + 0.008 * sin(PI * k) + fluff(th, k); },
        .lipEnd = 0.008,
        .tear = false,
      });
      if (!c.torn()) skirt(c, "fur", shape.with({.range = V2{0.965, 1.012}, .extra = 0.0045, .lip = 0.004}));
      const double w = arm.m("wrist", -0.006);
      const Fit cut = fitted(c, O - 0.002, {.tight = 0.006, .slack = 0.012, .folds = 0.004});
      const Fit sl = [=](double th, double tt) { return cut(th, tt) + 0.0032 * sqrt(abs(sin((tt * AL) / 0.0145))); };
      fittedSleeves(c, "main", w, sl, {.neck = neck});
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("arm", side);
        c.loft("fur", tube, {
          .from = w - 0.05 / AL,
          .to = w + 0.006 / AL,
          .rows = 5,
          .cols = 26,
          .offset = [=](double k, double th) { return sl(th, w) + 0.004 + 0.007 * sqrt(max(0, sin(PI * k))) + fluff(th, k * 2); },
          .lipStart = 0.004,
          .lipEnd = 0.005,
          .tear = false,
        });
        if (c.ragged() == (sgn > 0) || c.torn()) patch(c, "patch", tube, arm.m("elbow", -0.035), arm.m("elbow", 0.035), 90 * DEG - 0.7, 90 * DEG + 0.7, [=](double, double th, double tt) { return sl(th, tt) + 0.0022; }, 0.002, 8);
      });
    },
    .covers = coatCovers,
  });

  registerPart({
    .id = "rivetcoat",
    .slot = "top",
    .filed = filed("medieval-machine eastasia steppe"),
    .label = "Studded armour coat",
    .about = "A long coat of thick silk with steel plates riveted out of sight inside it, so that all there is to see is row upon row of gilt studs, faced round every edge with a broad band of another colour, capped at the shoulder and split below for the saddle: what the guard at the inner gate stands in, all day.",
    .walks = {"guard", "gentry"},
    .tags = {"armor", "outer", "skirted", "longsleeve", "thicksleeves"},
    .channels = {{"main", {.label = "Silk", .color = "#2f4a86"}}, {"trim", {.label = "Facings", .color = "#8e2430"}}, {"stud", {.label = "Studs", .color = "#d9b04a", .kind = "metal"}}, {"plate", {.label = "Shoulder plates", .color = "#b08a45", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      c.whole();
      const Tube& t = c.t.torso;
      const double L = t.length;
      const Tube& arm = c.t.armL;
      const double AL = arm.length, O = LAYER.outer + 0.002;
      const Line neck = [&t](double th) { return t.m("neckBase", -0.004 - 0.014 * near(th, FRONT, 0.7)); };
      const LongCoat coat = longCoat(c, {.length = c.torn() ? 0.34 : 0.5, .flare = 0.14, .neck = neck, .O = O});
      const SkirtOpts& shape = coat.shape;
      const Fit& sl = coat.sl;
      const double waist = coat.waist;
      ridge(c, "trim", t, waist, neck(FRONT) - 0.002 / L, FRONT, 0.17, O + 0.0008, 0.0022, 30);
      strokes(c, "ink", t, O + 0.0036, {{waist, neck(FRONT) - 0.006 / L, FRONT, FRONT}}, {.width = 0.002, .taper = false});
      for (const double s : {1, -1}) skirt(c, "trim", shape.with({.theta = s > 0 ? V2{FRONT + 0.005, FRONT + 0.19} : V2{FRONT - 0.19, FRONT - 0.005}, .cols = 4, .range = V2{0, 0.99}, .extra = 0.0026, .lip = 0}));
      skirt(c, "trim", shape.with({.range = V2{0.88, 0.99}, .extra = 0.0026, .lip = 0}));
      c.loft("trim", t, {
        .from = [=](double th) { return neck(th) - 0.024 / L; },
        .to = t.m("neckBase", 0.026),
        .rows = 6,
        .cols = 44,
        .theta = V2{FRONT + 0.05, FRONT + TAU - 0.05},
        .offset = [=](double k) { return lerp(O + 0.0022, 0.0105, smoothstep(0.35, 1, k)); },
        .lipEnd = 0.003,
        .tear = false,
      });
      // the studs: rows round the body, down the skirt, up the edges
      const int rows = 6;
      const auto miss = [&](double i) { return c.torn() ? c.rand(i) < 0.3 : c.ragged() && c.rand(i) < 0.12; };
      for (int r = 0; r < rows; r++) {
        const double tt = lerp(waist + 0.02 / L, t.m("chest", 0.05), double(r) / (rows - 1));
        const int n = 15;
        List<double> angles;
        for (int i = 0; i < n; i++) {
          const double a = ((i + (r % 2) * 0.5) / n) * TAU;
          if (near(a, FRONT, 0.22) == 0 && !miss(r * 20 + i)) angles.push_back(a);
        }
        rivets(c, "stud", t, tt, angles, O + 0.0016, 0.0078);
      }
      rivets(c, "stud", t, neck(BACK) + 0.012 / L, spread(FRONT + 0.4, FRONT + TAU - 0.4, 14), O + 0.0046, 0.0056);
      for (const double s : {1, -1})
        for (int i = 0; i < 5; i++)
          if (!miss(200 + i * s)) rivets(c, "stud", t, lerp(waist + 0.02 / L, neck(FRONT) - 0.02 / L, i / 4.0), {FRONT + s * 0.09}, O + 0.0036, 0.0064);
      skirt(c, "stud", shape.with({
        .sewn = [&](const Sewn& at) {
          for (int r = 0; r < 5; r++)
            for (int i = 0; i < 16; i++) {
              const double a = ((i + (r % 2) * 0.5) / 16) * TAU;
              if (near(a, FRONT, 0.24) != 0 || miss(300 + r * 20 + i)) continue;
              const Stitch q = at(a, 0.12 + r * 0.165, 0.0024);
              ball(c.m("stud"), facing(q.p, q.n, {0.0085, 0.0085, 0.0042}), q.s, {.rows = 4, .cols = 8});
            }
        },
        .unseen = true,
      }));
      // a stiff belt, and the sleeves: studded above, faced at the wrist, a cap of gilt lames at the shoulder
      band(c, "trim", t, t.m("waist", -0.05), t.m("waist", -0.014), O + 0.0012, 0.0044);
      rivets(c, "stud", t, t.m("waist", -0.032), {FRONT - 0.5, FRONT, FRONT + 0.5, 0.2, PI - 0.2, BACK}, O + 0.0062, 0.0095);
      bodyLines(c, "ink", [=] { return O; }, waist + 0.02 / L, {.front = 0});
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const double w = arm.m("wrist", -0.012);
        band(c, "trim", tube, w - 0.06 / AL, w + 0.003 / AL, sl(0, w) + 0.0006, 0.0036);
        for (int r = 0; r < 4; r++) {
          const double tt = lerp(arm.m("bicep", 0.02), w - 0.085 / AL, r / 3.0);
          List<double> angles;
          for (int i = 0; i < 6; i++) if (!miss(500 + r * 7 + i)) angles.push_back(((i + (r % 2) * 0.5) / 6) * TAU);
          rivets(c, "stud", tube, tt, angles, [&](double th, double y) { return sl(th, y) + 0.0014; }, 0.0074);
        }
        if (c.torn() && sgn < 0) return;
        for (int i = 0; i < 4; i++) {
          const double a = arm.m("shoulder", -0.02) + (i * 0.026) / AL;
          c.loft("plate", tube, {.from = a, .to = a + 0.031 / AL, .rows = 3, .cols = 22, .theta = V2{-40 * DEG, 220 * DEG}, .offset = [=](double k, double th, double tt) { return sl(th, tt) + 0.0065 - 0.0012 * i + 0.003 * k; }, .lipEnd = 0.003, .tear = false});
          strokes(c, "ink", tube, [&, i](double th, double tt) { return sl(th, tt) + 0.0104 - 0.0012 * i; }, {{a + 0.03 / AL, a + 0.03 / AL, -38 * DEG, 218 * DEG}}, {.width = 0.0014, .taper = false, .n = 20});
        }
      });
    },
    .covers = coatCovers,
  });

  registerPart({
    .id = "stripkilt",
    .slot = "bottom",
    .filed = filed("ancient-machine africa"),
    .label = "Kilt of strips",
    .about = "A belt of hide hung all round with twisted strips and tails, longer behind than before, that swing apart at every step and close again: runners and dancers wear it, and regiments, each with its own order of light and dark.",
    .walks = {"guard", "performer", "labourer", "traveller", "gentry"},
    .channels = {{"main", {.label = "Strips", .color = "#8a6038", .kind = "fur"}}, {"second", {.label = "Pale strips", .color = "#e3d5b4", .kind = "fur"}}, {"belt", {.label = "Belt", .color = "#4a2f1d", .kind = "leather"}}, {"bead", {.label = "Beads", .color = "#c8442f"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, U = LAYER.under + 0.001, top = t.m("belt", 0.0);
      const Tube& leg = c.t.legL;
      seat(c, "belt", U, 0);
      trouserLegs(c, "belt", leg.m("hip", 0.03), U, 0.004);
      // a short skirt of hide holds them, and carries every strip as the legs move
      const SkirtOpts o{.top = t.sOf(top), .hem = c.d.hipY - (c.torn() ? 0.2 : 0.4), .offset = U + 0.004, .flare = 0.16, .rows = 16, .cols = 48, .lip = 0.002, .clear = 0.026, .unseen = true};
      skirt(c, "belt", o.with({.range = V2{0, 0.4}, .unseen = false}));
      for (const int layer : {0, 1}) {
        const auto strips = [&](const Sewn& at) {
          const int n = 20;
          const std::array<double, 6> fs{0.02, 0.2, 0.45, 0.7, 0.9, 1};
          for (int i = 0; i < n; i++) {
            if (c.ragged() && c.rand(i + layer * 40) < (c.torn() ? 0.4 : 0.2)) continue;
            const double a = ((i + layer * 0.5) / n) * TAU, back = 0.5 - 0.5 * sin(a), len = 0.72 + 0.28 * back + 0.05 * noise1(i * 1.7 + layer * 5);
            List<Stitch> ps;
            for (const double f : fs) ps.push_back(at(a + 0.03 * sin(i * 2.4) * f, f * len, 0.004 + 0.006 * layer + 0.003 * sin(f * 9 + i)));
            const char* ch = layer ? "main" : i % 4 == 3 ? "main" : "second";
            for (int j = 0; j < 5; j++) {
              const Vec3 &p = ps[j].p, &next = ps[j + 1].p;
              sweep(c.m(ch), {p, p.clone().lerp(next, 0.5), next}, [&](double f) {
                const double x = lerp(fs[j], fs[j + 1], f);
                return (0.0092 + 0.0042 * sin(PI * min(1, x * 1.02)) + 0.0009 * sin(x * 60)) * (x > 0.9 ? 1 - 0.65 * ((x - 0.9) / 0.1) : 1);
              }, ps[j].s, {.cols = 6, .caps = true});
            }
          }
        };
        skirt(c, layer ? "main" : "second", o.with({.sewn = strips}));
      }
      c.loft("belt", t, {.from = top - 0.018 / L, .to = top + 0.026 / L, .cols = 44, .steps = 5, .offset = [=](double k) { return U + 0.0095 + 0.005 * pow(max(0, sin(PI * k)), 0.4); }, .tear = false});
      for (int j = 0; j < 2; j++) {
        const double y = j ? 0.014 : -0.008;
        for (int i = 0; i < 30; i++) {
          if (c.ragged() && c.rand(i + 80 + j * 40) < 0.2) continue;
          const Pt q = on(t, top + y / L, (i / 30.0) * TAU, U + 0.0145);
          ball(c.m("bead"), facing(q.p, q.n, {0.0052, 0.0052, 0.0036}), skinAt(t, top), {.rows = 3, .cols = 7});
        }
      }
      strokes(c, "ink", t, U + 0.0148, {{top + 0.003 / L, top + 0.003 / L, 0, TAU}}, {.width = 0.0014, .taper = false});
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", -0.01)), legCover(c.t.legL.m("hip", 0.03))); },
  });

  registerPart({
    .id = "plainstrousers",
    .slot = "bottom",
    .filed = filed("sail-modern americas frontier"),
    .label = "Wide trousers of the plains",
    .about = "Trousers as wide as two skirts, tucked in at the calf, a long woven sash wound round the waist and over it a broad belt set with silver coins that holds the knife at the back: whoever sleeps in the saddle blanket and has never paid for a horse in his life.",
    .walks = {"traveller", "labourer", "rogue", "performer", "guard"},
    .tags = {"trousers", "full"},
    .channels = {{"main", {.label = "Cloth", .color = "#6a6258"}}, {"sash", {.label = "Sash", .color = "#a5342c"}}, {"belt", {.label = "Belt", .color = "#3a261a", .kind = "leather"}}, {"coin", {.label = "Coins", .color = "#d6d2c4", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const double B = LAYER.bottom + 0.0012;
      const Tube& leg = c.t.legL;
      const double L = leg.length;
      const Tube& t = c.t.torso;
      const double TL = t.length, top = seat(c, "main", B), end = leg.m("ankle", -0.1), knee = leg.m("knee");
      // straight and very full, a fold like honeycomb down the outside, bagging over the band
      const auto off = [=](double th, double tt, double sgn) {
        const double k = clamp(tt / end, 0, 1), full = pow(max(0, sin(PI * pow(k, 1.9))), 0.62);
        return B + 0.004 * k + full * (0.03 + 0.005 * sin(th * 5 + sgn)) + 0.009 * full * near(th, BACK, 1.5) + 0.006 * smoothstep(0.75, 0.95, k) * (1 - smoothstep(0.97, 1, k));
      };
      trouserLegs(c, "main", end, [=](double, double th, double tt, double sgn) { return off(th, tt, sgn); }, 0.003, 40);
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const double o = sgn > 0 ? 0 : PI;
        band(c, "main", tube, end - 0.022 / L, end + 0.003 / L, B + 0.002, 0.003);
        List<Stroke> folds;
        for (int i = 1; i <= 4; i++) folds.push_back({end - (0.16 + 0.03 * (i % 2)) / L, end - 0.03 / L, i * 1.4 + sgn * 0.3, i * 1.4 + sgn * 0.2});
        folds.push_back({knee - 0.05 / L, knee + 0.01 / L, BACK - 0.5, BACK + 0.3});
        strokes(c, "ink", tube, [=](double th, double tt) { return off(th, tt, sgn) + 0.0005; }, folds, {.width = 0.0022});
        for (int i = 0; i < 9; i++) {
          if (c.ragged() && c.rand(i + (sgn > 0 ? 0 : 20)) < 0.3) continue;
          const double y = lerp(leg.m("hip", 0.08), end - 0.14 / L, i / 8.0);
          strokes(c, "ink", tube, [=](double th, double tt) { return off(th, tt, sgn) + 0.0006; }, {{y, y + 0.014 / L, o - 0.09, o}, {y, y + 0.014 / L, o + 0.09, o}}, {.width = 0.0018, .taper = false});
        }
      });
      strokes(c, "ink", t, B + 0.0005, {{top - 0.05, top * 0.4, FRONT, FRONT}, {top - 0.05, top * 0.4, BACK, BACK}}, {.width = 0.0017, .taper = false});
      // the sash, and its fringed end at the left hip
      const double s0 = t.m("belt", -0.03), s1 = t.m("waist", -0.02);
      const bool over = c.has("top", "outer") || c.has("top", "skirted");
      c.loft("sash", t, {.from = s0, .to = s1, .rows = 8, .cols = 44, .offset = [=](double k, double th) { return B + 0.0035 + 0.0045 * pow(max(0, sin(PI * k)), 0.35) + 0.0012 * sin(k * 14 + th); }, .tear = false});
      strokes(c, "ink", t, B + 0.0086, {{lerp(s0, s1, 0.35), lerp(s0, s1, 0.42), 0, TAU}, {lerp(s0, s1, 0.68), lerp(s0, s1, 0.62), 0, TAU}}, {.width = 0.0014, .taper = false});
      const double a = 0.42;
      const Pt at = on(t, s0 + 0.012 / TL, a, B + 0.012);
      if (!over && !c.torn()) {
        const Vec3 along = Vec3(-0.42, 0, 0.9).normalize();
        List<Vec3> drop;
        for (const double y : {0.0, 0.08, 0.16, 0.22}) {
          const Pt q = on(t, max(0.02, s0 + (0.012 - y) / TL), a, B + 0.022);
          drop.push_back(Vec3(q.p.x + 0.02 * y, at.p.y - y, q.p.z + 0.03 * y));
        }
        sweep(c.m("sash"), drop, [](double f) { return Girth(0.024 + 0.006 * f, 0.0042); }, [&](const Vec3& p) { return skinAt(t, max(0, t.tOf(p.y))); }, {.cols = 8, .caps = true, .up = along});
        for (int i = 0; i < 6; i++) {
          const Vec3 e = drop[3].clone().addScaledVector(along, lerp(-0.026, 0.026, i / 5.0));
          sweep(c.m("sash"), {e, e.clone().add(Vec3(0, -0.03, 0))}, 0.0028, skinAt(t, 0), {.cols = 5, .caps = true});
        }
      }
      // the belt of coins
      const double b0 = lerp(s0, s1, 0.18), b1 = lerp(s0, s1, 0.78), bm = (b0 + b1) / 2;
      c.loft("belt", t, {.from = b0, .to = b1, .rows = 4, .cols = 44, .offset = [=](double k) { return B + 0.0098 + 0.0025 * pow(max(0, sin(PI * k)), 0.3); }, .tear = false});
      for (int i = 0; i < 12; i++) {
        if (c.ragged() && c.rand(i + 60) < 0.3) continue;
        const Pt q = on(t, bm, FRONT + 0.36 + (i / 11.0) * (TAU - 0.72), B + 0.0118);
        lathe(c.m("coin"), {{0, 0}, {0.0125, 0}, {0.0125, 0.002}, {0.0105, 0.0026}, {0, 0.003}}, facing(q.p, q.n, 1).multiply(TURN()), skinAt(t, bm), {.cols = 12});
      }
      const Pt q = on(t, bm, FRONT, B + 0.0118);
      lathe(c.m("coin"), {{0, 0}, {0.0215, 0}, {0.0215, 0.0026}, {0.018, 0.0036}, {0.0165, 0.0022}, {0.01, 0.0042}, {0, 0.0046}}, facing(q.p, q.n, 1).multiply(TURN()), skinAt(t, bm), {.cols = 18});
      for (const double s : {1, -1}) {
        List<Vec3> chain;
        for (const double f : spread(0, 1, 6)) chain.push_back(on(t, bm, FRONT + s * lerp(0.1, 0.34, f), B + 0.0145).p.add(Vec3(0, -0.006 * sin(PI * f), 0)));
        sweep(c.m("coin"), chain, 0.0022, skinAt(t, bm), {.cols = 5, .caps = true});
      }
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.035)), legCover(c.t.legL.m("ankle", -0.1))); },
  });

  registerPart({
    .id = "furparka",
    .slot = "top",
    .filed = filed("medieval-machine americas steppe"),
    .label = "Skin parka",
    .about = "A coat of hides with the hair turned in, pulled on over the head so that no wind finds an opening, a deep hood lying on the back with a ruff of long fur that frost does not cling to, bands of pale skin let in at the hem and the arms, and fur at every edge: made by one pair of hands to the measure of one body.",
    .walks = {"labourer", "traveller", "townsfolk", "guard", "learned", "gentry", "performer"},
    .tags = {"outer", "ease", "skirted", "sleeves", "thicksleeves"},
    .channels = {{"main", {.label = "Hide", .color = "#8a6a48", .kind = "leather"}}, {"band", {.label = "Bands of pale skin", .color = "#e2d6bd", .kind = "leather"}}, {"fur", {.label = "Fur", .color = "#d9cdb4", .kind = "fur"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length;
      const Tube& arm = c.t.armL;
      const double AL = arm.length, O = LAYER.outer;
      const Line neck = [&t](double th) { return t.m("neckBase", 0.002 - 0.016 * near(th, FRONT, 0.5)); };
      const LongCoat coat = longCoat(c, {.length = c.torn() ? 0.22 : 0.3, .flare = 0.075, .neck = neck, .O = O});
      const SkirtOpts& shape = coat.shape;
      // two bands round the hem and one across the breast, each between two seams
      for (const V2& range : {V2{0.6, 0.68}, V2{0.78, 0.86}}) skirt(c, "band", shape.with({.range = range, .extra = 0.0014, .lip = 0.001}));
      band(c, "band", t, t.m("chest", 0.055), t.m("chest", 0.085), O + 0.0006, 0.0014, {.cols = 44});
      if (!c.torn()) skirt(c, "fur", shape.with({.range = V2{0.95, 1.02}, .extra = 0.009, .lip = 0.004}));
      bodyLines(c, "ink", coat.fit, coat.waist + 0.03 / L, {.front = 0});
      skirtLines(c, "ink", shape, {FRONT + 0.7, FRONT - 0.7, BACK + 0.6, BACK - 0.6}, {0.05, 0.55});
      // the hood thrown back, and the ruff all round the neck
      restingHood(c, "main", neck, O, "fur");
      // the arms: a band above the elbow, fur at the wrist
      const double end = arm.m("wrist", -0.012);
      const Fit sl = fitted(c, O - 0.003, {.tight = 0.003, .slack = 0.007, .folds = 0.004});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const double m = arm.m("bicep", 0.02);
        c.loft("band", tube, {.from = m - 0.014 / AL, .to = m + 0.014 / AL, .cols = 20, .steps = 3, .offset = [=](double, double th, double tt) { return sl(th, tt) + 0.0016; }, .lipStart = 0.001, .lipEnd = 0.001});
        c.loft("fur", tube, {.from = end - 0.03 / AL, .to = end + 0.01 / AL, .cols = 16, .steps = 4, .offset = [=](double k, double th) { return sl(th, end) + (0.007 + 0.005 * noise1(th * 6)) * sqrt(max(0, sin(PI * k))); }});
      });
    },
    .covers = coatCovers,
  });

  registerPart({
    .id = "sealboots",
    .slot = "boots",
    .filed = filed("prehistoric medieval-modern americas steppe"),
    .label = "Sealskin boots",
    .about = "Boots of scraped sealskin to under the knee, the sole one soft piece crimped up all round the toe with the teeth, sewn so close that they do not leak, a pattern of light and dark skin round the shaft and a drawstring at the top: made new every winter, by the only person who can.",
    .walks = {"traveller", "labourer", "townsfolk", "guard", "performer"},
    .tags = {"tall"},
    .channels = {{"main", {.label = "Sealskin", .color = "#5d5a58", .kind = "leather"}}, {"sole", {.label = "Sole", .color = "#c9b28a", .kind = "leather"}}, {"inlay", {.label = "Pale skin", .color = "#eae2d0", .kind = "leather"}}, {"fur", {.label = "Fur", .color = "#e9e4d8", .kind = "fur"}}, {"cord", {.label = "Ties", .color = "#3a2a20", .kind = "leather"}}, {"ink", inkAs("Crimps")}},
    .build = [](Ctx& c) {
      c.sides([&](Side side, double sgn, SideBone) {
        const Shoe sh = shoe(c, side, sgn, SEAL());
        const Tube& tube = c.tube("leg", side);
        const double L = tube.length, top = sh.top;
        upper(sh, "main");
        sole(sh, "sole");
        welt(sh, "sole", 0.0052);
        shaft(sh, "main");
        const double ankle = tube.m("ankle", -0.06);
        const auto off = [=](double tt) { const double k = clamp((tt - top) / (ankle - top), 0, 1); return SHAFT + 0.003 + 0.006 * (1 - k) * (1 - k); };
        // the crimps round the toe
        for (int i = 0; i < 13; i++) {
          const double f = i / 12.0, deg = lerp(8, 172, f), z = 0.118 + 0.034 * sin(PI * f);
          seam(sh, "ink", [&](double g) { return V2{sh.fz(z + 0.006 * g), (deg + (90 - deg) * 0.12 * g) * DEG}; }, 0.0004, 0.0013, 4);
        }
        // two bands of pale skin, steps cut into one of them
        for (const auto& [a, b] : List<V2>{{0.055, 0.085}, {0.13, 0.145}}) c.loft("inlay", tube, {.from = top + a / L, .to = top + b / L, .rows = 3, .cols = 30, .offset = [=](double, double, double tt) { return off(tt) + 0.0012; }, .tear = false});
        if (!c.torn())
          for (int i = 0; i < 12; i++) {
            if (c.ragged() && c.rand(i) < 0.25) continue;
            const double a = (i / 12.0) * TAU;
            c.loft("main", tube, {.from = top + 0.063 / L, .to = top + 0.077 / L, .rows = 2, .cols = 4, .theta = V2{a - 0.12, a + 0.12}, .offset = [=](double, double, double tt) { return off(tt) + 0.0022; }, .tear = false});
          }
        strokes(c, "ink", tube, [&](double, double tt) { return off(tt) + 0.0006; }, {{top + 0.15 / L, tube.m("ankle", -0.07), 90 * DEG, 90 * DEG}, {top + 0.01 / L, tube.m("ankle", -0.07), BACK, BACK}}, {.width = 0.0014, .taper = false});
        // fur turned out at the top, the drawstring under it, and a thong round the ankle
        c.loft("fur", tube, {
          .from = [=](double th) { return top - (0.012 + 0.012 * near(th, FRONT, 1.0)) / L; },
          .to = top + 0.026 / L,
          .rows = 5,
          .cols = 30,
          .offset = [=](double k, double th) { return off(top) - 0.002 + 0.009 * sqrt(max(0, sin(PI * k))) + 0.002 * noise1(th * 9 + k * 3); },
          .lipStart = 0.006,
          .tear = false,
        });
        piping(c, "cord", tube, [=](double f) { return V2{top + 0.037 / L, f * TAU}; }, [&](double, double tt) { return off(tt) + 0.0014; }, 0.0034, 26, 5);
        if (!(c.torn() && sgn > 0)) {
          const Pt q = on(tube, top + 0.037 / L, sgn > 0 ? 0.5 : PI - 0.5, off(top) + 0.005);
          const Skin s = skinAt(tube, top + 0.04 / L);
          ball(c.m("cord"), facing(q.p, q.n, 0.0055), s, {.rows = 4, .cols = 7});
          for (const double e : {1, -1}) sweep(c.m("cord"), {q.p, q.p.clone().add(Vec3(e * 0.004, -0.024, 0)).addScaledVector(q.n, 0.004), q.p.clone().add(Vec3(e * 0.009, -0.05, 0)).addScaledVector(q.n, 0.002)}, 0.0024, s, {.cols = 5, .caps = true});
        }
        for (const double h : {0.026, 0.04}) shaftSeam(sh, "cord", [=](double f) { return V2{h + 0.006 * sin(f * TAU + (sgn > 0 ? 0 : PI)), f * TAU}; }, 0.002, 0.0034, 26);
        collar(sh, "main", 0.002, 0.0002, 24);
      });
    },
    .covers = [](Ctx& c) { return bootCovers(c, SEAL()); },
  });

  registerPart({
    .id = "slitgoggles",
    .slot = "glasses",
    .filed = filed("prehistoric medieval-modern americas steppe"),
    .label = "Snow goggles with a slit",
    .about = "A strip of bone or driftwood hollowed to the bridge of the nose, soot rubbed inside it, one narrow slit for both eyes and a thong round the head: it shuts out the glare off the ice, which blinds a man in a day, and shows him all he needs of the horizon.",
    .walks = {"traveller", "labourer", "guard", "rogue"},
    .channels = {{"main", {.label = "Bone", .color = "#e2d6ba", .kind = "plastic"}}, {"slit", {.label = "Slits", .color = "#15120f"}}, {"strap", {.label = "Thong", .color = "#4a3322", .kind = "leather"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double te = c.t.head.m("eyes"), W = 0.98;
      // a shell bent round the face, standing off the lashes and cut away over the nose
      const auto bow = [=](double th) { const double x = (th - FRONT) / W; return 1 - x * x; };
      const auto hi = [=](double th) { return te + 0.052 + 0.03 * bow(th); };
      const auto lo = [=](double th) { return te - 0.045 - 0.045 * bow(th) + 0.075 * near(th, FRONT, 0.24); };
      const auto off = [=](double th, double tt) { return hs * (0.007 + 0.02 * pow(max(0, bow(th)), 0.6) - 0.05 * pow(abs(tt - te), 1.1)) * (0.35 + 0.65 * sqrt(max(0.02, bow(th)))); };
      c.loft("main", "head", {.from = lo, .to = hi, .rows = 14, .cols = 44, .theta = V2{FRONT - W, FRONT + W}, .offset = [=](double, double th, double tt) { return off(th, tt); }, .lipStart = 0.007 * hs, .lipEnd = 0.007 * hs, .tear = false});
      for (const double s : {1, -1})
        piping(c, "slit", "head", [=](double f) { return V2{te + 0.004 * sin(PI * f), FRONT + s * lerp(0.13, 0.72, f)}; }, [=](double th, double tt) { return off(th, tt) + 0.0004 * hs; },
          [=](double f) { return 0.0042 * hs * pow(max(0.02, sin(PI * clamp(f, 0.02, 0.98))), 0.35); }, 18, 5);
      if (!c.ragged())
        for (const double s : {1, -1})
          for (const auto& [x, r] : List<V2>{{0.32, 0.0022}, {0.46, 0.003}, {0.6, 0.0022}}) {
            const Pt p = onHead(c, te + 0.05, FRONT + s * x, 0);
            ball(c.m("ink"), facing(p.p.clone().addScaledVector(p.n, off(FRONT + s * x, te + 0.05) + 0.0004), p.n, {r * hs, r * hs, 0.0006}), hd, {.rows = 3, .cols = 7});
          }
      if (c.torn()) strokes(c, "ink", "head", [=](double th, double tt) { return off(th, tt) + 0.0006; }, {{te + 0.012, te + 0.06, FRONT + 0.36, FRONT + 0.42}}, {.width = 0.0018});
      // the thong, over the hair and round behind
      const double half = 0.012;
      c.loft("strap", "head", {
        .from = [=] { return te + 0.03 - half; },
        .to = [=] { return te + 0.03 + half; },
        .rows = 2,
        .cols = 44,
        .theta = V2{FRONT + (W - 0.07), FRONT + (TAU - W + 0.07)},
        .offset = [=, &c](double, double th, double tt) { return max(hairOffsetAt(c, tt, th), 0) + 0.0032 + 0.008 * hs * max(near(th, 0.1, 0.3), near(th, PI - 0.1, 0.3)); },
        .tear = false,
      });
    },
  });

  registerPart({
    .id = "leathershorts",
    .slot = "bottom",
    .filed = filed("sail-modern europe"),
    .label = "Leather shorts with a flap",
    .about = "Shorts of soft dark buckskin to above the knee, a broad flap buttoned up in front with stags' horn, leaves stitched on it and down both seams in green, laced at the hem: handed down until they stand up by themselves.",
    .walks = {"labourer", "townsfolk", "performer", "traveller"},
    .tags = {"trousers", "short"},
    .channels = {{"main", {.label = "Buckskin", .color = "#4c3a28", .kind = "leather"}}, {"stitch", {.label = "Needlework", .color = "#7f9a4a"}}, {"horn", {.label = "Horn buttons", .color = "#e2d3b0", .kind = "plastic"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const double B = LAYER.bottom + 0.0012;
      const Tube& leg = c.t.legL;
      const double L = leg.length;
      const Tube& t = c.t.torso;
      const double top = seat(c, "main", B), end = leg.m("knee", -0.075);
      const Fit off = [=](double th, double tt) { return B + 0.012 * pow(clamp(tt / end, 0, 1), 1.6) + 0.002 * sin(th * 3 + 1); };
      trouserLegs(c, "main", end, [=](double, double th, double tt) { return off(th, tt); }, 0.007, 30);
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const double o = sgn > 0 ? 0 : PI;
        // the side seam: a stem with leaves, a slit laced at the hem
        piping(c, "stitch", tube, [&](double f) { return V2{lerp(leg.m("hip", 0.03), end - 0.06 / L, f), o}; }, [=](double th, double tt) { return off(th, tt) + 0.0004; }, 0.0021, 16, 4);
        for (int i = 0; i < 6; i++) {
          if (c.ragged() && c.rand(i + (sgn > 0 ? 0 : 10)) < 0.35) continue;
          const double y = lerp(leg.m("hip", 0.05), end - 0.075 / L, i / 5.0), a = o + (i % 2 ? 0.13 : -0.13);
          const Pt q = on(tube, y, a, off(a, y) + 0.0006);
          ball(c.m("stitch"), facing(q.p, q.n, {0.0058, 0.0125, 0.0014}), skinAt(tube, y), {.rows = 3, .cols = 7});
        }
        strokes(c, "ink", tube, [=](double th, double tt) { return off(th, tt) + 0.0008; }, {{end - 0.05 / L, end - 0.004 / L, o, o}}, {.width = 0.0028, .taper = false});
        if (!c.torn()) {
          const Pt q = on(tube, end - 0.018 / L, o, off(o, end) + 0.004);
          const Skin s = skinAt(tube, end);
          const Vec3 x = Vec3().crossVectors(Y, q.n).normalize();
          ball(c.m("stitch"), facing(q.p, q.n, 0.0052), s, {.rows = 4, .cols = 7});
          for (const double e : {1, -1}) sweep(c.m("stitch"), {q.p, q.p.clone().addScaledVector(x, e * 0.012).add(Vec3(0, -0.018, 0)), q.p.clone().addScaledVector(x, e * 0.016).add(Vec3(0, -0.044, 0))}, 0.0023, s, {.cols = 5, .caps = true});
        }
        strokes(c, "ink", tube, [=](double th, double tt) { return off(th, tt) + 0.0004; }, {{end - 0.012 / L, end - 0.012 / L, 0, TAU}}, {.width = 0.0014, .taper = false, .n = 24});
        legLines(c, "ink", tube, sgn, off, end, {.seam = false});
      });
      band(c, "main", t, top - 0.036, top + 0.002, B, 0.0034);
      // the flap, its two buttons at the corners and leaves on it
      const double y0 = top - 0.15, W = 0.52;
      const auto half = [=](double tt) { return lerp(W * 0.86, W, smoothstep(y0, top - 0.02, tt)); };
      c.loft("main", t, {
        .from = y0,
        .to = top - 0.006,
        .rows = 9,
        .cols = 14,
        .theta = V2{-1, 1},
        .offset = B,
        .lipStart = 0.002,
        .lipEnd = 0.002,
        .warp = [=, &t](Vec3& p, double, double u, double tt) { p = on(t, tt, FRONT + u * half(tt), B + 0.0062).p; },
        .tear = false,
      });
      piping(c, "stitch", t, [&](double f) {
        const double u = f < 0.25 ? -1 : f > 0.75 ? 1 : lerp(-1, 1, (f - 0.25) * 2);
        const double tt = f < 0.25 ? lerp(top - 0.012, y0 + 0.008, f * 4) : f > 0.75 ? lerp(y0 + 0.008, top - 0.012, (f - 0.75) * 4) : y0 + 0.008;
        return V2{tt, FRONT + u * half(tt) * 0.92};
      }, B + 0.0066, 0.0019, 32, 4);
      for (const double s : {1, -1}) {
        if (c.torn() && s < 0) continue;
        const Pt q = on(t, top - 0.024, FRONT + s * W * 0.84, B + 0.0082);
        ball(c.m("horn"), facing(q.p, q.n, {0.0092, 0.0092, 0.0044}), skinAt(t, top), {.rows = 4, .cols = 10});
        if (c.ragged()) continue;
        for (int i = 0; i < 4; i++) {
          const double a = lerp(0.5, 2.5, i / 3.0);
          const Pt v = on(t, top - 0.082 + 0.02 * sin(a), FRONT + s * (0.13 + 0.09 * cos(a) + 0.05), B + 0.0068);
          ball(c.m("stitch"), facing(v.p, v.n, {0.0066, 0.0098, 0.0014}), skinAt(t, top - 0.08), {.rows = 3, .cols = 7});
        }
      }
      for (const double s : {1, -1}) strokes(c, "ink", t, B + 0.0005, {{top - 0.045, top - 0.12, FRONT + s * 0.85, FRONT + s * 1.1}}, {.width = 0.0018, .taper = false});
      strokes(c, "ink", t, B + 0.0005, {{top - 0.05, top * 0.35, BACK, BACK}}, {.width = 0.0017, .taper = false});
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.035)), legCover(c.t.legL.m("knee", -0.095))); },
  });

  registerPart({
    .id = "chestbraces",
    .slot = "harness",
    .filed = filed("sail-modern europe"),
    .label = "Braces with a bar across",
    .about = "Two broad braces of leather or loden over the shoulders, joined across the breast by a bar with a stag, a flower or a heart worked on it, buttoned to the shorts before and crossed behind: they hold up nothing that needs holding.",
    .walks = {"labourer", "townsfolk", "performer", "traveller"},
    .channels = {{"main", {.label = "Leather", .color = "#4c3a28", .kind = "leather"}}, {"edge", {.label = "Edges", .color = "#7f9a4a"}}, {"badge", {.label = "Badge", .color = "#e2d3b0", .kind = "plastic"}}},
    .build = [](Ctx& c) {
      const Dims& d = c.d;
      const Tube& t = c.t.torso;
      const double L = t.length, gap = topGap(c) + 0.0032, yW = d.hipY + 0.092 - d.shoulderY;
      const auto skin = torsoSkin(c);
      const List<V2> keys{{-86, yW}, {-85, -0.27}, {-78, -0.11}, {-64, -0.045}, {-50, 0.004}, {-24, 0.046}, {22, 0.05}, {52, 0.004}, {60, -0.09}, {63, -0.24}, {64, yW}};
      for (const double sgn : {1, -1}) {
        if (c.torn() && sgn < 0) continue;
        const List<Pt> pts = modern::overShoulder(c, sgn, keys, gap);
        const int n = static_cast<int>(pts.size());
        // (drawn as three cords side by side: the strap and its two edges)
        ribbon(c.m("main"), pts, 0.0165, 0.0034, skin);
        for (const double e : {1, -1}) {
          List<Vec3> edge;
          for (int i = 0; i < n; i++) {
            const Vec3 up = Vec3().crossVectors(pts[min(n - 1, i + 1)].p.clone().sub(pts[max(0, i - 1)].p), pts[i].n).normalize();
            edge.push_back(pts[i].p.clone().addScaledVector(up, e * 0.0148).addScaledVector(pts[i].n, 0.0028));
          }
          sweep(c.m("edge"), edge, 0.0019, [&](const Vec3& p) { return skin(p); }, {.cols = 4});
        }
        for (const Pt& q : {pts.front(), pts.back()}) ball(c.m("badge"), facing(q.p.clone().addScaledVector(q.n, 0.0045).add(Vec3(0, 0.012, 0)), q.n, {0.0085, 0.0085, 0.004}), skin(q.p), {.rows = 4, .cols = 9});
      }
      if (c.torn()) return;
      // the bar, and what is on it
      const double y = t.m("chest", -0.035), W = 0.52;
      const auto bar = [=](double e) { return [=](double th) { return y + (e * (0.021 + 0.007 * near(th, FRONT, 0.4))) / L; }; };
      const Ease ease = torsoEase(c);
      const auto off = [=](double th, double tt) { return gap + 0.002 + ease(th, tt); };
      c.loft("main", t, {.from = bar(-1), .to = bar(1), .rows = 5, .cols = 18, .theta = V2{FRONT - W, FRONT + W}, .offset = [=](double, double th, double tt) { return off(th, tt); }, .lipStart = 0.002, .lipEnd = 0.002, .tear = false});
      for (const double e : {1, -1}) piping(c, "edge", t, [=](double f) { const double th = FRONT + lerp(-W, W, f); return V2{bar(e * 0.88)(th), th}; }, [=](double th, double tt) { return off(th, tt) + 0.0006; }, 0.0019, 18, 4);
      if (c.ragged()) return;
      const Pt q = on(t, y, FRONT, off(FRONT, y) + 0.0012);
      const Skin s = skin(q.p);
      lathe(c.m("badge"), {{0, 0}, {0.0165, 0}, {0.0165, 0.0018}, {0.014, 0.0028}, {0, 0.003}}, facing(q.p, q.n, 1).multiply(TURN()), s, {.cols = 18});
      for (int i = 0; i < 6; i++) {
        const double a = (i / 6.0) * TAU;
        ball(c.m("edge"), facing(q.p.clone().add(Vec3(cos(a) * 0.0082, sin(a) * 0.0082, 0.0034)), q.n, {0.0044, 0.0044, 0.0016}), s, {.rows = 3, .cols = 7});
      }
      for (const double e : {1, -1})
        for (const double x : {0.24, 0.36}) {
          const Pt v = on(t, y, FRONT + e * x, off(FRONT, y) + 0.0014);
          ball(c.m("edge"), facing(v.p, v.n, {0.0062, 0.0092, 0.0015}), skin(v.p), {.rows = 3, .cols = 7});
        }
    },
  });

  registerPart({
    .id = "flatbonnet",
    .slot = "hat",
    .filed = filed("renaissance-modern europe"),
    .label = "Flat wool bonnet",
    .about = "A flat round bonnet knitted in one piece and felted, pulled over to one side, a band of chequers round the brow, a red bobble on top and a feather held by a badge: what goes with the kilt, over the hill or up the high street behind a drum.",
    .walks = {"labourer", "guard", "traveller", "townsfolk", "performer"},
    .channels = {
      {"main", {.label = "Wool", .color = "#27345a", .kind = "knit"}},
      {"band", {.label = "Band", .color = "#f0eadb", .kind = "knit"}},
      {"dice", {.label = "Chequers", .color = "#a5282a", .kind = "knit"}},
      {"bobble", {.label = "Bobble", .color = "#b8342a", .kind = "fur"}},
      {"badge", {.label = "Badge", .color = "#c9ccd0", .kind = "metal"}},
      {"feather", {.label = "Feather", .color = "#4a3b2e", .kind = "fur"}},
    },
    .hat = HatDef{.hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double GAP = gapOf(c, lineOf(c));
      const Mat4 m = bandFrame(c, lineOf(c), GAP, {.tilt = -5, .roll = 5});
      const bool torn = c.torn(), ragged = c.ragged();
      // pulled over to the wearer's right
      const auto flop = [=](Vec3& p, double a) {
        const double k = smoothstep(0.03, 0.075, p.y), r = hypot(p.x, p.z);
        p.x -= 0.2 * k;
        p.y += 0.03 * k * (cos(a) * r) * 0.9 - (ragged ? 0.01 * k * sin(a * 3) : 0);
        if (torn) p.y -= 0.014 * k * near(a, 2.6, 1.0);
      };
      lathe(c.m("main"), {{1.02, 0.03}, {1.22, 0.046}, {1.36, 0.062}, {1.34, 0.074}, {1.1, 0.086}, {0.6, 0.095}, {0, 0.097}}, m, hd, {.cols = 38, .warp = flop});
      lathe(c.m("band"), {{1.02, -0.002}, {1.045, 0.001}, {1.05, 0.032}, {1.03, 0.037}}, m, hd, {.cols = 38});
      const int n = 20;
      for (int i = 0; i < n; i++)
        for (const int r : {0, 1}) {
          if (ragged && c.rand(i + r * 30) < 0.2) continue;
          const double a = ((i + r * 0.5) / n) * TAU, w = (TAU / n) * 0.25;
          lathe(c.m("dice"), {{1.052, 0.004 + r * 0.014}, {1.055, 0.017 + r * 0.014}}, m, hd, {.cols = 2, .arc = V2{a - w, a + w}});
        }
      const auto at = [&](double x, double y, double z) {
        Vec3 p(x, y, z);
        flop(p, atan2(z, x));
        return p.applyMatrix4(m);
      };
      if (!torn) ball(c.m("bobble"), facing(at(0.001, 0.102, 0), Y, 0.0165 * hs), hd, {.rows = 7, .cols = 11, .warp = [](Vec3& p) { p.multiplyScalar(1 + 0.08 * sin(p.x * 11) * sin(p.y * 9 + p.z * 7)); }});
      // the badge over the left brow, the feather behind it, two ribbons at the nape
      const double a = FRONT - 0.72;
      const Vec3 p = Vec3(cos(a) * 1.075, 0.022, sin(a) * 1.075).applyMatrix4(m);
      const Vec3 out = Vec3(cos(a), 0.05, sin(a)).normalize();
      const auto by = [&](const Vec3& from, double x, double y, double z) { return from.clone().add(Vec3(x, y, z).multiplyScalar(hs)); };
      if (!ragged) sweep(c.m("feather"), {p, by(p, 0.012, 0.045, -0.006), by(p, 0.026, 0.098, -0.026), by(p, 0.03, 0.14, -0.052)}, [=](double f) { return Girth((0.004 + 0.0115 * pow(sin(PI * min(1, f * 0.85 + 0.12)), 0.6)) * hs, 0.0024 * hs); }, hd, {.cols = 7, .caps = true, .up = Z});
      lathe(c.m("badge"), {{0.012 * hs, 0}, {0.0165 * hs, 0.002 * hs}, {0.0165 * hs, 0.004 * hs}, {0.0115 * hs, 0.005 * hs}, {0.0105 * hs, 0.002 * hs}}, facing(p, out, 1).multiply(TURN()), hd, {.cols = 16});
      ball(c.m("badge"), facing(p.clone().addScaledVector(out, 0.002 * hs), out, {0.0072 * hs, 0.0072 * hs, 0.0034 * hs}), hd, {.rows = 4, .cols = 9});
      for (const double s : {1, -1}) {
        if (torn && s < 0) continue;
        const Vec3 b = Vec3(s * 0.12, 0.004, -1.05).applyMatrix4(m);
        sweep(c.m("main"), {b, by(b, s * 0.006, -0.035, -0.012), by(b, s * 0.014, -0.082, -0.006)}, Girth(0.0078 * hs, 0.0014 * hs), hd, {.cols = 5, .caps = true, .up = Vec3(1, 0, 0)});
      }
    },
  });

  registerPart({
    .id = "fishersmock",
    .slot = "top",
    .filed = filed("steam-modern europe"),
    .label = "Fisherman's smock",
    .about = "A square smock of canvas dyed with bark, the same before as behind so that it can go on in the dark, a wide neck, sleeves cut off short of the wrist where a wet cuff would chafe, and two deep pockets that smell of what was in them.",
    .walks = {"labourer", "traveller", "townsfolk"},
    .tags = {"ease", "sleeves", "outer"},
    .channels = {{"main", {.label = "Canvas", .color = "#a2492f"}}, {"pocket", {.label = "Pockets", .color = "#9a432b"}}, {"ink", inkAs("Stitching")}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length;
      const Tube& arm = c.t.armL;
      const double AL = arm.length, O = LAYER.outer - 0.002, hem = t.m("hips", -0.03), chest = t.m("chest");
      const Ease ease = torsoEase(c, 0.55);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt) + 0.008 * smoothstep(chest, hem, tt); };
      const Line neck = [&t](double th) { return t.m("neckBase", -0.012 - 0.016 * near(th, FRONT, 1.3) - 0.01 * near(th, 0, 0.9) - 0.01 * near(th, PI, 0.9)); };
      c.loft("main", t, {
        .from = [=](double th) { return hem + (0.016 * near(th, 0, 0.4) + 0.016 * near(th, PI, 0.4)) / L; },
        .to = neck,
        .rows = 34,
        .cols = 44,
        .offset = [=](double, double th, double tt) { return fit(th, tt); },
        .lipStart = 0.007,
        .lipEnd = 0.005,
      });
      const StrokeOpts st{.width = 0.0014, .taper = false};
      for (const double e : {0.012, 0.02}) piping(c, "ink", t, [&](double f) { return V2{neck(f * TAU) - e / L, f * TAU}; }, [=](double th, double tt) { return fit(th, tt) + 0.0003; }, 0.0009, 48, 3);
      const Fit sewn = [=](double th, double tt) { return fit(th, tt) + 0.0004; };
      strokes(c, "ink", t, sewn, {{hem + 0.026 / L, hem + 0.026 / L, 0.3, PI - 0.3}, {hem + 0.026 / L, hem + 0.026 / L, PI + 0.3, TAU - 0.3}}, st);
      strokes(c, "ink", t, sewn, {{hem, hem + 0.07 / L, 0, 0}, {hem, hem + 0.07 / L, PI, PI}}, {.width = 0.0026, .taper = false});
      // two deep patch pockets, a strap of canvas between the neck and each shoulder
      for (const double s : {1, -1}) {
        const double mid = FRONT + s * 0.56, a = t.m("waist", -0.13), b = t.m("waist", 0.01), drop = c.torn() && s > 0 ? 0.35 : 0;
        c.loft("pocket", t, {
          .from = a,
          .to = [=](double th) { return b - drop * 0.12 * smoothstep(mid - 0.4, mid + 0.4, th); },
          .rows = 8,
          .cols = 12,
          .theta = V2{mid - 0.42, mid + 0.42},
          .offset = [=](double k, double th, double tt) { return fit(th, tt) + 0.0022 + 0.004 * k * k; },
          .lipStart = 0.002,
          .lipEnd = 0.004,
          .tear = false,
        });
        piping(c, "ink", t, [=](double f) {
          const double u = f < 0.33 ? -1 : f > 0.67 ? 1 : lerp(-1, 1, (f - 0.33) / 0.34);
          const double tt = f < 0.33 ? lerp(b - 0.004 / L, a + 0.007 / L, f / 0.33) : f > 0.67 ? lerp(a + 0.007 / L, b - 0.004 / L, (f - 0.67) / 0.33) : a + 0.007 / L;
          return V2{tt, mid + u * 0.375};
        }, [=](double th, double tt) { return fit(th, tt) + 0.0032 + 0.004 * pow((tt - a) / (b - a), 2); }, 0.0009, 30, 3);
      }
      bodyLines(c, "ink", fit, hem + 0.05 / L, {.front = 0});
      const double end = arm.m("wrist", -0.075), elbow = arm.m("elbow");
      const Fit sl = fitted(c, O - 0.002, {.tight = 0.006, .slack = 0.011});
      const Fit wide = [=](double th, double tt) { return sl(th, tt) + 0.008 * smoothstep(elbow, end, tt); };
      fittedSleeves(c, "main", end, wide, {.lip = 0.006, .ink = "ink", .neck = neck});
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("arm", side);
        strokes(c, "ink", tube, [=](double th, double tt) { return wide(th, tt) + 0.0004; }, {{end - 0.022 / AL, end - 0.022 / AL, 0, TAU}}, st);
        if (c.ragged() && sgn < 0) patch(c, "pocket", tube, arm.m("elbow", -0.03), arm.m("elbow", 0.035), 20 * DEG, 100 * DEG, [=](double, double th, double tt) { return wide(th, tt) + 0.0008; }, 0.002, 8);
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", -0.01), c.t.torso.m("collar", -0.045)), armCover(c.t.armL.m("wrist", -0.09))); },
  });

  registerPart({
    .id = "cartridgecoat",
    .slot = "top",
    .filed = filed("sail-machine steppe europe mideast"),
    .label = "Coat with cartridge loops",
    .about = "A long close coat of fine wool, nipped in at the waist and flaring to the shin for the saddle, cut open on the breast over a shirt with a standing collar, and on each side of the opening a row of little tubes that each once held powder for one shot: now they are silver, and empty, and nobody would be seen without them.",
    .walks = {"guard", "gentry", "performer", "traveller", "rogue"},
    .tags = {"outer", "skirted", "thicksleeves", "longsleeve"},
    .channels = {
      {"main", {.label = "Wool", .color = "#2a2a30", .kind = "felt"}},
      {"shirt", {.label = "Shirt", .color = "#a5282a"}},
      {"tube", {.label = "Cartridges", .color = "#d6d2c4", .kind = "metal"}},
      {"belt", {.label = "Belt", .color = "#1c1714", .kind = "leather"}},
      {"trim", {.label = "Braid", .color = "#b9b4a6", .kind = "metal"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length;
      const Tube& arm = c.t.armL;
      const double AL = arm.length, O = LAYER.outer, waist = t.m("waist", -0.03);
      // the opening: a wedge from the collar down to the waist
      const auto open = [=, &t](double tt) { return lerp(0.05, 0.62, pow(clamp((tt - waist - 0.05 / L) / (t.m("neckBase", -0.01) - waist), 0, 1), 1.25)); };
      const Line neck = [=, &t](double th) {
        const double a = abs(mod(th - FRONT + PI * 3, TAU) - PI), topT = t.m("neckBase", -0.012);
        if (a >= 0.6) return topT;
        double lo = waist + 0.05 / L, hi = topT;
        for (int i = 0; i < 14; i++) {
          const double m = (lo + hi) / 2;
          if (open(m) < a) lo = m;
          else hi = m;
        }
        return lo;
      };
      c.loft("shirt", t, {.from = waist, .to = t.m("neckBase", 0.0), .rows = 16, .cols = 18, .theta = V2{FRONT - 0.85, FRONT + 0.85}, .offset = LAYER.top - 0.001, .tear = false});
      c.loft("shirt", t, {.from = t.m("neckBase", -0.02), .to = t.m("neckBase", 0.034), .rows = 5, .cols = 40, .offset = [](double k) { return lerp(LAYER.top, 0.0078, smoothstep(0.2, 0.7, k)); }, .lipEnd = 0.003, .tear = false});
      strokes(c, "ink", t, LAYER.top - 0.0004, {{waist + 0.08 / L, t.m("neckBase", 0.0), FRONT, FRONT}}, {.width = 0.0018, .taper = false});
      for (int i = 0; i < 4; i++) {
        const double tt = lerp(waist + 0.1 / L, t.m("neckBase", -0.018), i / 3.0);
        const Pt q = on(t, tt, FRONT, LAYER.top + 0.001);
        if (!(c.ragged() && i == 1)) ball(c.m("trim"), facing(q.p, q.n, {0.0048, 0.0048, 0.0034}), skinAt(t, tt), {.rows = 3, .cols = 7});
      }
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, O, {}, 44, 150);
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - (c.torn() ? 0.36 : 0.58), .offset = O, .flare = 0.24, .pleats = 4, .pleatDepth = 0.012, .cols = 48, .bloom = 0.005});
      const Fit sl = fitted(c, O - 0.003, {.tight = 0.003, .slack = 0.007, .folds = 0.004});
      skirt(c, "main", shape);
      fittedSleeves(c, "main", arm.m("wrist", -0.012), sl, {.ink = "ink", .neck = neck});
      piping(c, "trim", t, [&](double f) {
        const double a = lerp(-1, 1, f), tt = lerp(waist + 0.05 / L, t.m("neckBase", -0.012), min(1, abs(a) * 1.0));
        return V2{tt, FRONT + sign(either(a, 1)) * open(tt)};
      }, O + 0.0014, 0.0042, 48, 6);
      skirtLines(c, "ink", shape, {FRONT, BACK - 0.35, BACK + 0.35, 0.3, PI - 0.3}, {0.02, 0.96});
      // eight tubes a side, in a slanting pocket of loops
      for (const double s : {1, -1}) {
        const double y0 = t.m("chest", -0.045), y1 = t.m("chest", 0.012), tilt = 0.02 / L, a0 = 0.46, a1 = 1.02;
        const auto lift = [=](double u) { return tilt * u; };
        const auto along = [=](double th) { return (abs(th - FRONT) - a0) / (a1 - a0); };
        c.loft("main", t, {
          .from = [=](double th) { return y0 + lift(along(th)) + 0.006 / L; },
          .to = [=](double th) { return y0 + lift(along(th)) + 0.034 / L; },
          .rows = 3,
          .cols = 26,
          .theta = s > 0 ? V2{FRONT + a0 - 0.05, FRONT + a1 + 0.05} : V2{FRONT - a1 - 0.05, FRONT - a0 + 0.05},
          .offset = [=](double, double th) { return O + 0.0024 + 0.004 * pow(abs(sin(along(th) * PI * 7 + PI / 2)), 0.7); },
          .lipStart = 0.002,
          .lipEnd = 0.002,
          .tear = false,
        });
        for (int i = 0; i < 8; i++) {
          if (c.rand(i + (s > 0 ? 0 : 20)) < (c.torn() ? 0.5 : c.ragged() ? 0.25 : 0)) continue;
          const double u = i / 7.0, a = FRONT + s * lerp(a0, a1, u);
          const Pt p0 = on(t, y0 + lift(u), a, O + 0.0035), p1 = on(t, y1 + lift(u), a, O + 0.0035);
          const Skin sk = skinAt(t, y0);
          sweep(c.m("tube"), {p0.p, p0.p.clone().lerp(p1.p, 0.5), p1.p}, 0.0052, sk, {.cols = 8, .caps = true});
          ball(c.m("trim"), facing(p1.p.clone().add(Vec3(0, 0.0035, 0)), Y, {0.0046, 0.0046, 0.0046}), sk, {.rows = 4, .cols = 7});
        }
      }
      // a narrow belt hung with silver tongues
      band(c, "belt", t, waist - 0.004 / L, waist + 0.02 / L, O + 0.001, 0.0032);
      const double wm = waist + 0.008 / L;
      const Pt mid = on(t, wm, FRONT, O + 0.0052);
      ball(c.m("tube"), facing(mid.p, mid.n, {0.0185, 0.0125, 0.0036}), skinAt(t, wm), {.rows = 4, .cols = 12});
      for (const double a : {FRONT - 0.5, FRONT - 0.72, FRONT + 0.5, FRONT + 0.72}) {
        if (c.ragged() && a > FRONT + 0.6) continue;
        const Pt q = on(t, wm, a, O + 0.0062);
        const Skin s = skinAt(t, wm);
        sweep(c.m("belt"), {q.p, q.p.clone().add(Vec3(0, -0.05, 0)).addScaledVector(q.n, 0.007), q.p.clone().add(Vec3(0, -0.085, 0)).addScaledVector(q.n, 0.0105)}, Girth(0.0062, 0.0014), s, {.cols = 5, .caps = true, .up = Vec3().crossVectors(Y, q.n).normalize()});
        ball(c.m("tube"), facing(q.p.clone().add(Vec3(0, -0.088, 0)).addScaledVector(q.n, 0.011), q.n, {0.0075, 0.013, 0.0026}), s, {.rows = 4, .cols = 8});
      }
      bodyLines(c, "ink", [=] { return O; }, waist + 0.02 / L, {.front = 0});
      // the sleeves run long and are turned back
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const double w = arm.m("wrist", -0.012);
        c.loft("shirt", tube, {.from = w - 0.075 / AL, .to = w + 0.004 / AL, .rows = 5, .cols = 24, .offset = [=](double k, double th) { return sl(th, w) + 0.0016 + 0.007 * (1 - k); }, .lipStart = 0.004, .tear = false});
        piping(c, "trim", tube, [=](double f) { return V2{w - 0.073 / AL, f * TAU}; }, [=](double th) { return sl(th, w) + 0.0095; }, 0.0024, 24, 5);
      });
    },
    .covers = coatCovers,
  });

  registerPart({
    .id = "tallfurcap",
    .slot = "hat",
    .filed = filed("medieval-machine steppe europe mideast"),
    .label = "Tall fur cap",
    .about = "A high round cap of curled lambskin, a little wider above than below, a crown of cloth with a cross of braid let into the top: never taken off to anybody, given away to nobody, and knocked off a head only once.",
    .walks = {"guard", "traveller", "gentry", "performer", "rogue", "labourer"},
    .channels = {{"main", {.label = "Lambskin", .color = "#1f1c1c", .kind = "fur"}}, {"top", {.label = "Cloth top", .color = "#a5282a"}}, {"trim", {.label = "Braid", .color = "#d3a83f", .kind = "metal"}}},
    .hat = HatDef{.hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double GAP = gapOf(c, lineOf(c));
      const Mat4 m = bandFrame(c, lineOf(c), GAP, {.tilt = -6, .roll = c.ragged() ? 6.0 : 0});
      const double H = 0.15;
      const auto lean = [=, torn = c.torn()](Vec3& p) {
        const double k = clamp(p.y / H, 0, 1);
        p.z -= 0.09 * k;
        if (!torn) return;
        p.x += 0.2 * k * k;
        p.y -= 0.03 * k * near(atan2(p.z, p.x), 0.4, 1.2);
      };
      const auto curl = [](double a, double y) { return 0.02 * sin(a * 13 + y * 90) * sin(y * 150 + a * 5); };
      lathe(c.m("main"), {{1.0, -0.006}, {1.09, -0.002}, {1.13, 0.02}, {1.15, 0.06}, {1.19, 0.105}, {1.21, 0.135}, {1.16, H}, {1.04, H - 0.002}}, m, hd, {.cols = 60, .warp = [&](Vec3& p, double a) {
        const double r = 1 + curl(a, p.y);
        p.x *= r;
        p.z *= r;
        lean(p);
      }});
      lathe(c.m("top"), {{1.05, H - 0.004}, {0.7, H + 0.004}, {0.3, H + 0.007}, {0, H + 0.007}}, m, hd, {.cols = 34, .warp = lean});
      // the curls, big enough to see
      for (int r = 0; r < 4; r++)
        for (int i = 0; i < 15; i++) {
          if (c.ragged() && c.rand(r * 15 + i) < 0.12) continue;
          const double a = ((i + (r % 2) * 0.5) / 15) * TAU, y = 0.018 + r * 0.035, R = lerp(1.13, 1.2, r / 3.0);
          Vec3 p(cos(a) * R, y, sin(a) * R);
          lean(p);
          p.applyMatrix4(m);
          ball(c.m("main"), facing(p, Vec3(cos(a), 0, sin(a)), {0.0135 * hs, 0.0125 * hs, 0.0068 * hs}), hd, {.rows = 4, .cols = 8});
        }
      for (const double a : {0.78, 0.78 + PI / 2}) {
        List<Vec3> braid;
        for (const double x : spread(-0.98, 0.98, 9)) {
          Vec3 p(cos(a) * x, H + 0.0085 - 0.0105 * x * x, sin(a) * x);
          lean(p);
          braid.push_back(p.applyMatrix4(m));
        }
        sweep(c.m("trim"), braid, 0.0026 * hs, hd, {.cols = 5});
      }
    },
  });
}

/** A part in colours of its own. */
PartChoice dyed(const char* id, Named<Str> colors) { return PartSelection{.id = id, .colors = std::move(colors)}; }

}  // namespace

const Named<FlexoidConfig>& HOMELAND_PRESETS() {
  static const Named<FlexoidConfig> all{
    // one can tell the time by them on the bridge
    {"Clogwalker", {
      .age = "adult", .build = "average", .features = "round",
      .body = {{"height", 1.68}},
      .colors = {{"skin", "#e2b893"}, {"hair", "#17130f"}, {"eyes", "#33261c"}, {"mouth", "#a5655a"}},
      .face = {.mouth = "neutral"},
      .parts = {{"hair", "bun"}, {"top", dyed("kimono", {{"main", "#4a5a4a"}})}, {"bottom", "briefs"}, {"boots", "highclogs"}, {"cape", "leafcloak"}, {"hat", "kasa"}},
    }},
    // passed second in the province, and mentions the province
    {"Hatscholar", {
      .age = "adult", .build = "slight", .features = "long",
      .body = {{"height", 1.72}},
      .colors = {{"skin", "#e6c09c"}, {"hair", "#14110f"}, {"eyes", "#2e231b"}, {"mouth", "#a0665a"}},
      .face = {.mouth = "neutral"},
      .parts = {{"hair", "bun"}, {"beard", "goatee"}, {"hat", "horsehairhat"}, {"top", dyed("changshan", {{"main", "#e9e6dc"}, {"trim", "#c9c4b4"}, {"buttons", "#8a8a84"}})}, {"bottom", dyed("salwar", {{"main", "#efece2"}, {"band", "#cfc9b8"}})}, {"boots", "clothshoes"}},
    }},
    // floats over a court full of puddles
    {"Belllady", {
      .age = "adult", .build = "slight", .frame = "feminine", .features = "heart",
      .body = {{"height", 1.62}},
      .colors = {{"skin", "#eccaa8"}, {"hair", "#14110f"}, {"eyes", "#2e231b"}, {"mouth", "#b85a5a"}},
      .face = {.mouth = "smile", .brows = "thin"},
      .parts = {{"hair", "chignon"}, {"top", "bellgown"}, {"bottom", "briefs"}, {"boots", "clothshoes"}},
    }},
    // is under there somewhere
    {"Winterfarmer", {
      .age = "adult", .build = "average", .features = "broad",
      .body = {{"height", 1.66}},
      .colors = {{"skin", "#d3a077"}, {"hair", "#1a1512"}, {"eyes", "#33261c"}, {"mouth", "#965c4e"}},
      .face = {.mouth = "smile"},
      .parts = {{"hair", "short"}, {"hat", "ushanka"}, {"top", "cottoncoat"}, {"bottom", dyed("trousers", {{"main", "#38404a"}})}, {"boots", "feltboots"}, {"gloves", dyed("mittens", {{"main", "#6a5a48"}})}},
    }},
    // has not moved since the hour of the rat
    {"Gatewarden", {
      .age = "adult", .build = "athletic", .features = "square",
      .body = {{"height", 1.8}},
      .colors = {{"skin", "#dcae86"}, {"hair", "#15110f"}, {"eyes", "#2e231b"}, {"mouth", "#94594c"}},
      .face = {.mouth = "neutral", .brows = "thick"},
      .parts = {{"hair", "bun"}, {"beard", "goatee"}, {"hat", "plumehelm"}, {"top", "rivetcoat"}, {"bottom", "trousers"}, {"boots", "feltboots"}, {"hip", "scabbard"}},
    }},
    // the ground knows when this one is dancing
    {"Tailkilt", {
      .age = "adult", .build = "athletic", .features = "even",
      .body = {{"height", 1.83}},
      .colors = {{"skin", "#5d3a26"}, {"hair", "#0f0c0b"}, {"eyes", "#2a1c14"}, {"mouth", "#5a342a"}},
      .face = {.mouth = "smile"},
      .parts = {{"hair", "buzz"}, {"hat", "featherband"}, {"bottom", "stripkilt"}, {"neck", "beadcollar"}, {"legs", "anklets"}, {"back", "hideshield"}},
    }},
    // the horse is borrowed, in a manner of speaking
    {"Plainsdrover", {
      .age = "adult", .build = "average", .features = "hawk",
      .body = {{"height", 1.76}},
      .colors = {{"skin", "#b98056"}, {"hair", "#1f1712"}, {"eyes", "#4a3a26"}, {"mouth", "#7f4e3e"}},
      .face = {.mouth = "smile", .brows = "thick"},
      .parts = {{"hair", "long"}, {"beard", "moustache"}, {"hat", dyed("cowboy", {{"main", "#2a2622"}})}, {"top", PartSelection{.id = "openshirt", .variant = "tucked", .colors = {{"main", "#e9e2d0"}}}}, {"neck", "neckerchief"}, {"bottom", "plainstrousers"}, {"boots", "tall"}},
    }},
    // reads the ice as others read a letter
    {"Icereader", {
      .age = "adult", .build = "average", .features = "round",
      .body = {{"height", 1.65}},
      .colors = {{"skin", "#c48f68"}, {"hair", "#14110f"}, {"eyes", "#2e231b"}, {"mouth", "#8d5848"}},
      .face = {.mouth = "neutral"},
      .parts = {{"hair", "long"}, {"glasses", "slitgoggles"}, {"top", "furparka"}, {"bottom", "hideleggings"}, {"boots", "sealboots"}, {"gloves", dyed("mittens", {{"main", "#7a6248"}})}},
    }},
    // is up before the cows, and lets them know
    {"Haymaker", {
      .age = "adult", .build = "athletic", .features = "square",
      .body = {{"height", 1.8}},
      .colors = {{"skin", "#dfac88"}, {"hair", "#b08a52"}, {"eyes", "#5d7f92"}, {"mouth", "#a5645a"}},
      .face = {.mouth = "smile"},
      .parts = {{"hair", "short"}, {"beard", "moustache"}, {"hat", dyed("feathered", {{"main", "#4a5a3a"}, {"feather", "#d9d2c0"}})}, {"top", PartSelection{.id = "openshirt", .variant = "tucked", .colors = {{"main", "#f1ece0"}}}}, {"harness", "chestbraces"}, {"bottom", "leathershorts"}, {"boots", "lowshoes"}},
    }},
    // comes with the hill attached
    {"Hillpiper", {
      .age = "adult", .build = "heavy", .features = "broad",
      .body = {{"height", 1.81}},
      .colors = {{"skin", "#e6b99c"}, {"hair", "#a4552e"}, {"eyes", "#5a7a86"}, {"mouth", "#a8655a"}},
      .face = {.mouth = "smile", .brows = "thick"},
      .parts = {{"hair", "tousled"}, {"beard", "full"}, {"hat", "flatbonnet"}, {"top", "peasant"}, {"bottom", "kilt"}, {"hip", "sporran"}, {"boots", "buckled"}},
    }},
    // can tell what the sea will do, and does not say
    {"Smockfisher", {
      .age = "elder", .build = "average", .features = "heavy",
      .body = {{"height", 1.74}},
      .colors = {{"skin", "#cf9470"}, {"hair", "#d6d2c8"}, {"eyes", "#5a7686"}, {"mouth", "#94594c"}},
      .face = {.mouth = "neutral"},
      .parts = {{"hair", "short"}, {"beard", "full"}, {"hat", dyed("beanie", {{"main", "#27345a"}})}, {"top", "fishersmock"}, {"bottom", dyed("trousers", {{"main", "#33394a"}})}, {"boots", "wellies"}},
    }},
    // sixteen shots, and has never needed the second
    {"Passrider", {
      .age = "adult", .build = "athletic", .features = "hawk",
      .body = {{"height", 1.8}},
      .colors = {{"skin", "#cf9f7c"}, {"hair", "#1c1512"}, {"eyes", "#4a5a4a"}, {"mouth", "#8d5a4c"}},
      .face = {.mouth = "neutral", .brows = "thick"},
      .parts = {{"hair", "short"}, {"beard", "moustache"}, {"hat", "tallfurcap"}, {"top", "cartridgecoat"}, {"bottom", dyed("trousers", {{"main", "#26242a"}})}, {"boots", "tall"}, {"hip", "dagger"}},
    }},
  };
  return all;
}

}  // namespace fx::parts

namespace fx { void bring_parts_homelands() { parts::bring(); } }
