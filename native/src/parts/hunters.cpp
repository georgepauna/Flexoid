#include "hunters.h"

#include "../config.h"
#include "../core/prims.h"
#include "africa.h"
#include "back.h"
#include "capes.h"
#include "gear.h"
#include "hair.h"
#include "hats.h"
#include "historic.h"
#include "lie.h"
#include "marks.h"
#include "util.h"
#include "worlds.h"

/**
 * More of the stone age, for those who hunt, gather, knap flint and speak with the dead: a mantle with the skull of the
 * beast on its shoulder, strings of shells carried a month's walk from the sea, paint, a cap and bands of hide, a net
 * bag of bark, bracelets of bone. (The rest of that world is in prehistoric.)
 */
namespace fx::parts {

using gear::on;
using hats::dome, hats::gapOf;

namespace {

constexpr Vec3 X{1, 0, 0}, Y{0, 1, 0}, Z{0, 0, 1};
const ChannelDef HIDE{.label = "Hide", .color = "#9a7650", .kind = "leather"}, FUR{.label = "Fur", .color = "#5f4a38", .kind = "fur"}, THONG{.label = "Thongs", .color = "#3f2c1e", .kind = "leather"}, BONE{.label = "Bone", .color = "#e0d6bd", .kind = "plastic"};
/** One of these under a name of its own. */
ChannelDef as(ChannelDef channel, const char* label) {
  channel.label = label;
  return channel;
}

/** Half the height of a round of paint of half-width `w` at a distance `x` from its middle, as a share of its radius. */
double roundOff(double x, double w) { return sqrt(max(0, 1 - pow(x / w, 2))); }

void worn() {
  registerPart({
    .id = "skullmantle",
    .slot = "cape",
    .filed = filed("prehistoric"),
    .label = "Fur mantle with a skull",
    .about = "A heavy mantle of dark fur to the knee, a pale ruff round the shoulders, and on the right shoulder the bare skull of a stag looking out ahead with the stumps and first tines of its antlers: whoever wears it is asked before anybody else, and answers last.",
    .walks = {"learned", "gentry", "performer"},
    .channels = {{"main", FUR}, {"ruff", {.label = "Pale ruff", .color = "#a08c6e", .kind = "fur"}}, {"lining", as(HIDE, "Hide side")}, {"bone", as(BONE, "Skull & antlers")}, {"dark", {.label = "Eye holes", .color = "#2a211a", .kind = "felt"}}, {"tie", as(THONG, "Thong")}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, wild = c.torn() ? 2 : c.ragged() ? 1.4 : 1;
      const auto by = [byHeight = capeSkin(c)](const Vec3& p) { return byHeight(p.y); };
      const Cloak k = cloak(c, "main", "lining", {.hemY = c.d.ankleY + c.d.legL * 0.44, .hemW = 0.33, .folds = 2, .foldDepth = 0.018, .lean = 0.07, .hemFn = [=](double a) { return 1 - 0.035 * wild * (0.5 + noise1(a * 6 + 2)) - 0.02 * wild * noise1(a * 19); }, .cols = 34});
      // the fur in long locks, row over row
      for (int r = 0; r < 4; r++) for (int i = 0; i < 13; i++) {
        if (c.ragged() && c.rand(r * 17 + i) < (c.torn() ? 0.4 : 0.15)) continue;
        const double a = lerp(-0.93, 0.93, (i + (r % 2 ? 0.75 : 0.3)) / 13.2), v0 = 0.12 + r * 0.22, len = 0.17 + 0.04 * noise1(i * 1.7 + r * 3), lean = 0.03 * noise1(i * 2.9 + r);
        const auto lock = [&](double f) { return k.point(a + lean * f, min(0.985, v0 + len * f), -0.006 - 0.012 * sin(PI * f)); };
        sweep(c.m("main"), {lock(0), lock(0.45), lock(1)}, [](double f) { return Girth(0.019 * pow(max(0, sin(PI * lerp(0.28, 0.97, f))), 0.6), 0.0075 * (1 - 0.7 * f)); }, by, {.cols = 5, .caps = true, .up = X});
      }
      const auto pile = [](double th, double f) { return 0.024 + 0.009 * noise1(th * 8 + f * 5) + 0.005 * noise1(th * 27); };
      c.loft("ruff", "torso", {
        .from = [=, edge = k.edge](double th) { return edge(th) - (0.02 + 0.02 * max(0, -sin(th))) / L; },
        .to = t.m("neckBase", 0.02),
        .cols = 32,
        .steps = 7,
        .warp = [=, yoke = k.yoke](Vec3& p, double f, double th, double tt) { p = yoke(tt, th, pile(th, f) * pow(max(0, sin(PI * f)), 0.45) - 0.004); },
      });
      for (int i = 0; i < 20; i++) {
        if (c.torn() && i % 4 == 1) continue;
        const double th = (i / 20.0) * TAU + 0.1, tt = k.edge(th) - (0.012 + 0.02 * max(0, -sin(th))) / L;
        const Vec3 a = k.yoke(tt, th, 0.013), b = k.yoke(tt - 0.036 / L, th + 0.05, 0.004);
        sweep(c.m("ruff"), {a, a.clone().lerp(b, 0.6), b}, [](double f) { return 0.0125 * (1 - 0.8 * f); }, skinAt(t, tt), {.cols = 5, .caps = true});
      }
      // the skull on the right shoulder: brain case, the long nose tapering ahead and down, the eye sockets, the teeth, the antlers
      const double s = c.d.hs;
      const Vec3 rest = k.yoke(t.m("shoulder", -0.012), 180 * DEG - 0.32, 0.03);
      const Skin sk = skinAt(t, t.m("shoulder", -0.02));
      const Mat4 turn = xf({0, 0, 0}, {20 * DEG, -12 * DEG, 0});
      const auto at = [&](double x, double y, double z) { return rest.clone().addScaledVector(Vec3(x, y, z).applyAxisAngle(X, 20 * DEG).applyAxisAngle(Y, -12 * DEG), s); };
      const auto put = [&](double x, double y, double z, const V3& r) { return turn.clone().scale(Vec3(r).multiplyScalar(s)).setPosition(at(x, y, z)); };
      ball(c.m("bone"), put(0, 0.022, -0.012, {0.038, 0.034, 0.05}), sk, {.rows = 9, .cols = 14});
      sweep(c.m("bone"), {at(0, 0.02, 0.02), at(0, 0.014, 0.06), at(0, 0.006, 0.1), at(0, -0.002, 0.135)}, [&](double f) { return Girth((0.033 - 0.018 * f + 0.004 * smoothstep(0.75, 1, f)) * s, (0.024 - 0.013 * f) * s); }, sk, {.cols = 10, .caps = true, .up = X});
      for (const double e : {1, -1}) {
        ball(c.m("dark"), facing(at(e * 0.0315, 0.027, 0.028), Vec3(e, 0.25, 0.3).normalize(), {0.0125 * s, 0.0115 * s, 0.005 * s}), sk, {.rows = 4, .cols = 10});
        List<Vec3> socket;
        for (const double q : spread(0, TAU * (11 / 12.0), 12)) socket.push_back(at(e * (0.0335 - 0.002 * cos(q)), 0.027 + 0.0135 * sin(q), 0.028 + 0.0145 * cos(q)));
        sweep(c.m("bone"), socket, 0.003 * s, sk, {.closed = true, .cols = 5});
        ball(c.m("dark"), put(e * 0.0075, 0.0075, 0.131, {0.005, 0.0055, 0.011}), sk, {.rows = 4, .cols = 7});
        for (int i = 0; i < 5; i++) {
          if (c.ragged() && c.rand(i + (e > 0 ? 0 : 7)) < 0.35) continue;
          ball(c.m("bone"), put(e * (0.022 - 0.0016 * i), -0.007 - 0.001 * i, 0.044 + 0.0115 * i, {0.0042, 0.0062, 0.0052}), sk, {.rows = 4, .cols = 6});
        }
        if (c.torn() && e < 0) continue;
        const List<Vec3> beam{at(e * 0.018, 0.05, -0.012), at(e * 0.036, 0.09, -0.022), at(e * 0.066, 0.135, -0.03), at(e * 0.074, 0.18, -0.012)};
        sweep(c.m("bone"), beam, [&](double f) { return (0.0098 - 0.0066 * f) * s; }, sk, {.cols = 7, .caps = true});
        ball(c.m("bone"), facing(beam[0], beam[1].clone().sub(beam[0]).normalize(), {0.0135 * s, 0.0135 * s, 0.0055 * s}), sk, {.rows = 4, .cols = 9});
        for (const int i : {1, 2}) {
          if (c.ragged() && i == 2 && e > 0) continue;
          const auto [x, y, z] = i == 1 ? V3{0.004, 0.022, 0.052} : V3{0.012, 0.03, 0.044};
          sweep(c.m("bone"), {beam[i], beam[i].clone().add(Vec3(e * x * 0.6 * s, y * 0.4 * s, z * 0.65 * s)), beam[i].clone().add(Vec3(e * x * s, y * s, z * s))}, [&](double f) { return (0.0066 - 0.0048 * f) * s; }, sk, {.cols = 6, .caps = true});
        }
      }
      if (c.torn()) return;
      // the thong it hangs shut by, with a bone pin through its knot
      const Skin& chest = c.rigid(Chest);
      const Vec3 tie = k.yoke(k.edge(FRONT) + 0.004 / L, FRONT, 0.026);
      const auto by3 = [&](double x, double y, double z) { return tie.clone().add(Vec3(x, y, z)); };
      ball(c.m("tie"), facing(tie, Z, {0.0115, 0.0105, 0.008}), chest, {.rows = 4, .cols = 8});
      for (const double e : {1, -1}) {
        sweep(c.m("tie"), {tie, by3(e * 0.05, 0.016, -0.004)}, 0.0044, chest, {.cols = 5});
        sweep(c.m("tie"), {tie, by3(e * 0.012, -0.03, 0.004), by3(e * 0.017, -0.062, 0.002)}, 0.0034, chest, {.cols = 5, .caps = true});
      }
      sweep(c.m("bone"), {by3(-0.032, 0.006, 0.007), by3(0, 0, 0.0095), by3(0.034, -0.007, 0.007)}, [](double f) { return 0.0042 - 0.0026 * f; }, chest, {.cols = 6, .caps = true});
    },
  });

  registerPart({
    .id = "shellbeads",
    .slot = "neck",
    .filed = filed("prehistoric | medieval-steam southseas"),
    .label = "Strings of shells",
    .about = "Three strings of small shells, each pierced with a flint and rubbed with ochre until it is red in its folds, the lowest with one great scallop hanging from it: the sea is a month away, and every shell has passed through twenty hands.",
    .walks = {"townsfolk", "labourer", "performer", "learned", "gentry", "traveller", "guard", "rogue"},
    .channels = {{"main", as(THONG, "Thong")}, {"shell", {.label = "Shells", .color = "#e6d8bc", .kind = "plastic"}}, {"red", {.label = "Ochred shells", .color = "#b5613c", .kind = "plastic"}}, {"ink", as(INK, "Slits & ribs")}},
    .build = [](Ctx& c) {
      const int rows = c.torn() ? 1 : 3;
      for (int j = 0; j < rows; j++) {
        const bool lowest = j == rows - 1;
        const Loop l = loop(c, {.low = c.d.shoulderY + 0.016 - 0.042 * j, .r = 0.005, .heavy = 2, .n = 40 + 6 * j});
        const int N = static_cast<int>(l.pts.size());
        drawLoop(c, "main", l, 0.0017, 4);
        for (int i = 0; i < N; i += 2) {
          const Vec3 &p = l.pts[i], &n = l.out[i];
          const double front = abs(mod(i - l.low + N * 1.5, N) - N / 2.0);
          const Vec3 a = l.pts[(i + 1) % N].clone().sub(l.pts[(i + N - 1) % N]).normalize();
          if (front > N * 0.38 || (lowest && front < 1) || (c.ragged() && c.rand(i + j * 50) < 0.3)) continue;
          // every third one a snail's whorl, the others cowrie-like, lying across the string
          const Skin s = hangs(c, p);
          if ((i / 2 + j) % 3 == 0) {
            ball(c.m("red"), facing(p, n, {0.0078, 0.0068, 0.0058}), s, {.rows = 5, .cols = 8});
            ball(c.m("red"), facing(p.clone().addScaledVector(a, 0.0072), n, 0.0042), s, {.rows = 4, .cols = 6});
          } else cowrie(c, p, n, Vec3().crossVectors(n, a).normalize(), s, 0.98);
        }
        if (!lowest) continue;
        // the scallop: a fan with ribs
        const Vec3 &p = l.pts[l.low], n = l.out[l.low].clone().setX(0).normalize(), plumb(0, -1, 0), down = plumb.clone().addScaledVector(n, -plumb.dot(n)).normalize();
        const Skin s = hangs(c, p);
        constexpr double R = 0.03;
        const auto P = [&](double q, double r, double o) { return p.clone().addScaledVector(down, 0.006 + r * cos(q)).addScaledVector(X, r * sin(q)).addScaledVector(n, o); };
        for (int i = 0; i < 9; i++) {
          if (c.torn() && i > 5) continue;
          const double q = lerp(-64, 64, i / 8.0) * DEG, r = R * (1 - 0.1 * abs(i / 4.0 - 1));
          sweep(c.m("shell"), {P(q, 0.001, 0.003), P(q, r * 0.5, 0.0095), P(q, r, 0.003)}, [](double f) { return Girth(0.0012 + 0.0042 * f, 0.0022 + 0.0006 * f); }, s, {.cols = 6, .caps = true, .up = Vec3().crossVectors(n, P(q, 1, 0).sub(p).normalize()).normalize()});
        }
        ball(c.m("shell"), facing(P(0, 0.002, 0.003), n, {0.0085, 0.0055, 0.0038}), s, {.rows = 4, .cols = 8});
      }
    },
  });

  registerPart({
    .id = "bodypaint",
    .slot = "marks",
    .filed = filed("prehistoric | medieval-steam southseas africa"),
    .label = "Body paint",
    .about = "White clay and ochre laid on for a dance or a burial: rows of dots over the brow and under the eyes, a white hand printed on the breast, broken lines down the arms and rings round the shins. It takes a morning, and a friend.",
    .walks = {"performer", "learned", "guard", "labourer", "townsfolk", "traveller", "rogue", "gentry"},
    .channels = {{"main", {.label = "Clay", .color = "#ebe3d2"}}, {"ochre", {.label = "Ochre", .color = "#b2492a"}}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL, &leg = c.t.legL, &head = c.t.head;
      const double L = t.length, H = head.length, e = head.m("eyes"), brow = head.m("brow");
      // a dot on the face, `r` high and `r / squash` radians wide
      const auto dot = [&](const char* channel, double at, double th, double r, double squash) {
        if (c.ragged() && c.rand(round(at * 997 + th * 331)) < (c.torn() ? 0.5 : 0.25)) return;
        const double w = r / squash;
        skinPatch(c, channel, TubeName::head, [=](double a) { return at - (r * roundOff(a - th, w)) / H; }, [=](double a) { return at + (r * roundOff(a - th, w)) / H; }, {th - w * 0.98, th + w * 0.98}, 8);
      };
      // the face: an arch of dots over the brow, a row under each eye, a bar of ochre down the nose's root and over the chin
      for (int i = 0; i < 9; i++) {
        const double f = i / 4.0 - 1;
        dot(i % 2 ? "ochre" : "main", brow + (0.036 - 0.02 * f * f) / H, FRONT + f * 0.72, 0.0052, 0.085);
      }
      for (const double s : {1, -1}) for (int i = 0; i < 4; i++) dot("main", e - (0.033 + 0.004 * i) / H, FRONT + s * (0.36 + 0.16 * i), 0.0046, 0.085);
      skinPatch(c, "ochre", TubeName::head, head.m("chin", 0.006), head.m("mouth", -0.017), {FRONT - 0.075, FRONT + 0.075}, 4);
      // a hand on the breast: palm, four fingers and the thumb
      const double HX = FRONT - 0.42, HY = t.m("chest", 0.0);
      const auto blob = [&](double x, double y, double w, double h, double lean = 0) {
        const double a0 = HX + x / 0.13, hw = w / 0.13;
        skinPatch(c, "main", TubeName::torso, [=](double a) { return HY + (y + lean * (a - a0) - h * roundOff(a - a0, hw)) / L; }, [=](double a) { return HY + (y + lean * (a - a0) + h * roundOff(a - a0, hw)) / L; }, {a0 - hw * 0.98, a0 + hw * 0.98}, 8);
      };
      if (!c.has("top")) {
        blob(0, 0, 0.027, 0.026);
        constexpr double fingers[] = {-0.021, -0.0075, 0.0065, 0.0205};
        for (int i = 0; i < 4; i++) blob(fingers[i], 0.05 - 0.007 * abs(i - 1.4), 0.0056, 0.024 - 0.002 * abs(i - 1.4));
        blob(0.0365, 0.008, 0.0105, 0.0085, 0.02);
      }
      // the limbs
      c.sides([&](Side side, double, SideBone) {
        const TubeName A = side == Side::L ? TubeName::armL : TubeName::armR, G = side == Side::L ? TubeName::legL : TubeName::legR;
        for (const int k : {0, 1}) for (int i = 0; i < 4; i++) {
          if (c.ragged() && c.rand(i + k * 5) < 0.35) continue;
          const double at = k ? arm.m("elbow", 0.045 + i * 0.034) : arm.m("bicep", -0.05 + i * 0.034);
          for (const double th : {55 * DEG, 85 * DEG}) skinPatch(c, k ? "ochre" : "main", A, at - 0.0115 / arm.length, at + 0.0115 / arm.length, {th - 0.075, th + 0.075}, 3);
        }
        constexpr double wide = 0.0052;
        for (int i = 0; i < 3; i++) {
          if (c.torn() && i == 1) continue;
          const double at = leg.m("knee", 0.09 + i * 0.045);
          skinPatch(c, i % 2 ? "ochre" : "main", G, at - wide / leg.length, at + wide / leg.length, {0, TAU}, 24);
        }
        skinLines(c, "ochre", A, {{arm.m("wrist", -0.02), arm.m("wrist", -0.02), 0, TAU}}, 0.0028);
      });
    },
  });

  registerPart({
    .id = "hidecap",
    .slot = "hat",
    .filed = filed("prehistoric ancient"),
    .label = "Hide cap",
    .about = "A cap of soft hide in four pieces drawn together at the crown, sewn with sinew along every seam, a flap of fur turned down over each ear and its thong tied up out of the way: for a wind off the ice.",
    .walks = {"labourer", "traveller", "guard", "townsfolk", "learned", "rogue"},
    .channels = {{"main", HIDE}, {"fur", FUR}, {"tie", THONG}, {"ink", INK}},
    .hat = HatDef{.line = 0.7, .hair = "tuck", .hidesEars = true},
    .build = [](Ctx& c) {
      const Skin& hd = c.rigid(Head);
      const double hs = c.d.hs, line = lineOf(c), g = gapOf(c, line - 0.03) + 0.0035;
      dome(c, "main", line - 0.012, [=](double k, double th) { return g + 0.0022 * hs * abs(sin(2 * (th - 45 * DEG))) + 0.0012 * noise1(th * 6 + k * 4); }, {}, 40, 14);
      // the seams, whipped with sinew
      for (int i = 0; i < 4; i++) for (int j = 0; j < 7; j++) {
        if (c.ragged() && c.rand(i * 9 + j) < 0.3) continue;
        const double th = (i * 90 + 45) * DEG, at = lerp(line + 0.02, 0.965, j / 6.0), w = 0.07 / max(0.25, sin(acos(min(1, at)) + 0.35));
        piping(c, "ink", "head", [&](double f) { return V2{at + 0.012 * (f - 0.5), th + w * (f - 0.5) * 2}; }, g + 0.0014, 0.0013 * hs, 3, 4);
      }
      // the band of fur, down over each ear in a flap
      const auto low = [=, torn = c.torn()](double th) {
        const double s = max(near(th, 0, 0.62), near(th, PI, 0.62));
        return line - 0.02 - 0.3 * pow(s, 0.6) * (torn && cos(th) < 0 ? 0.35 : 1) + 0.01 * noise1(th * 9);
      };
      c.loft("fur", "head", {.from = low, .to = line + 0.035, .rows = 7, .cols = 56, .offset = [=](double k, double th) { return g + (0.004 + 0.006 * noise1(th * 11 + k * 7)) * hs + 0.0065 * hs * sqrt(max(0, sin(PI * lerp(0.08, 1, k)))); }, .lipStart = 0.006, .tear = false});
      if (c.torn()) return;
      // a thong from flap to flap over the crown, and its knot
      for (const bool right : {false, true}) piping(c, "tie", "head", [&](double f) { return V2{min(0.995, lerp(line - 0.08, 1, sin(PI * (right ? 1 - f / 2 : f / 2)))), right ? PI - 0.02 : 0.02}; }, g + 0.0085 * hs, 0.0026 * hs, 14, 5);
      Vec3 p, n;
      c.t.head.surf(0.995, FRONT, p, n);
      const Vec3 q = p.clone().addScaledVector(Y, g + 0.011 * hs);
      ball(c.m("tie"), hair::stand(q, Y, {0.008 * hs, 0.0062 * hs, 0.007 * hs}), hd, {.rows = 4, .cols = 8});
      for (const double s : {1, -1}) sweep(c.m("tie"), {q, q.clone().add(Vec3(s * 0.018 * hs, 0.004 * hs, 0.006 * hs)), q.clone().add(Vec3(s * 0.034 * hs, -0.009 * hs, 0.011 * hs))}, 0.0023 * hs, hd, {.cols = 5, .caps = true});
    },
  });

  registerPart({
    .id = "barkbag",
    .slot = "back",
    .filed = filed("prehistoric | medieval-machine americas southseas"),
    .label = "Net bag of bark fibre",
    .about = "A bag of cord twisted from the inner bark of a lime tree and looped into an open net, hung from one shoulder down the back, with what the morning gave showing through it: roots, a fistful of nuts, two eggs in moss.",
    .walks = {"labourer", "townsfolk", "traveller", "learned"},
    .channels = {{"main", {.label = "Bark cord", .color = "#a8824f", .kind = "straw"}}, {"strap", {.label = "Woven strap", .color = "#7d5d38", .kind = "straw"}}, {"root", {.label = "Roots", .color = "#c58a4e", .kind = "plastic"}}, {"leaf", {.label = "Leaves", .color = "#6c8a48"}}, {"egg", {.label = "Eggs", .color = "#e4dccb", .kind = "plastic"}}},
    .build = [](Ctx& c) {
      baldric(c, "strap", "strap", 0.011);
      const Skin& chest = c.rigid(Chest);
      const double k = 0.95 + 0.05 * c.d.hs, R = 0.082 * k, H = 0.128 * k;
      const Vec3 o(-0.055 * k, c.d.spineY + 0.055, -back::stand(c) - 0.075 * k);
      const auto P = [&](double a, double v, double off = 0) {
        const double y = lerp(H, -H, v), w = sqrt(max(0, 1 - pow((v - 0.58) / 0.66, 2))) * lerp(0.62, 1, smoothstep(0, 0.35, v)), z = sin(a) * (R * 0.82 * w + off);
        return o.clone().add(Vec3(cos(a) * (R * w + off), y, z > 0 ? z * 0.72 : z));
      };
      // the mesh: two families of cords that cross, each a slanting line round the bag
      constexpr int n = 13;
      for (const double s : {1, -1}) for (int i = 0; i < n; i++) {
        if (c.ragged() && c.rand(i + (s > 0 ? 0 : 20)) < (c.torn() ? 0.35 : 0.12)) continue;
        const double a0 = (double(i) / n) * TAU;
        List<Vec3> cord;
        for (const double v : spread(0.02, 0.985, 15)) cord.push_back(P(a0 + s * v * 2.5, v));
        sweep(c.m("main"), cord, 0.0026 * k, chest, {.cols = 5});
      }
      List<Vec3> mouth;
      for (const double a : spread(0, TAU * (23 / 24.0), 24)) mouth.push_back(P(a, 0.012, 0.0015));
      sweep(c.m("strap"), mouth, 0.006 * k, chest, {.closed = true, .cols = 6});
      // what is in it: roots like fingers, a leaf or two, two eggs
      struct Root { double x, y, z, lean; };
      constexpr Root roots[] = {{-0.02, -0.06, 0.02, 0.5}, {0.025, -0.03, -0.012, -0.35}, {-0.028, 0.01, -0.02, 0.15}, {0.012, 0.03, 0.02, -0.7}};
      for (int i = 0; i < (c.torn() ? 2 : 4); i++) {
        const Root& r = roots[i];
        const Vec3 u = Vec3(sin(r.lean), cos(r.lean), 0.15).normalize(), q = o.clone().add(Vec3(r.x * k, r.y * k, r.z * k));
        const auto at = [&](double f) { return q.clone().addScaledVector(u, f * k); };
        sweep(c.m("root"), {at(-0.062), at(-0.02).add(Vec3(0.005, 0, 0)), at(0.025), at(0.058)}, [&](double f) { return 0.0185 * k * pow(max(0.02, sin(PI * lerp(0.2, 0.96, f))), 0.8); }, chest, {.cols = 8, .caps = true});
      }
      for (const auto& [x, y, z] : {V3{0.034, -0.082, -0.022}, V3{-0.006, -0.094, -0.03}}) ball(c.m("egg"), xf({o.x + x * k, o.y + y * k, o.z + z * k}, {0.3, 0, 0.5}, {0.0195 * k, 0.026 * k, 0.0195 * k}), chest, {.rows = 7, .cols = 10});
      for (int i = 0; i < 7; i++) {
        if (c.ragged() && i % 2) continue;
        const double a = 0.4 + i * 0.9, l = (0.05 + 0.025 * c.rand(i + 40)) * k;
        const Vec3 q = P(a, 0.04, -0.03 * k), u = Vec3(cos(a) * 0.5, 1, sin(a) * 0.4).normalize();
        sweep(c.m("leaf"), {q.clone().addScaledVector(u, -0.03 * k), q.clone().addScaledVector(u, l * 0.5), q.clone().addScaledVector(u, l).add(Vec3(0, -0.01 * k, -0.012 * k))}, [&](double f) { return Girth(0.012 * k * pow(max(0, sin(PI * lerp(0.2, 0.98, f))), 0.7), 0.0018 * k); }, chest, {.cols = 5, .caps = true, .up = Vec3(-sin(a), 0, cos(a))});
      }
      // the cords that gather it up to the strap
      const Pt top = onTorso(c, 254 * DEG, o.y + H + 0.075 * k, 0.02);
      const Skin up = torsoSkin(c)(top.p);
      for (const double a : {0.5, 2.0, 3.5, 5.0}) {
        const Vec3 q = P(a, 0.012, 0.0015);
        sweep(c.m("main"), {q, q.clone().lerp(top.p, 0.55).add(Vec3(0, 0, -0.012 * k)), top.p.clone().addScaledVector(top.n, 0.004)}, 0.0036 * k, [&](const Vec3& p) { return p.y > o.y + H + 0.03 ? up : chest; }, {.cols = 5, .caps = true});
      }
    },
  });

  registerPart({
    .id = "bonebracelets",
    .slot = "arms",
    .filed = filed("prehistoric ancient | wasteland"),
    .label = "Bone bracelets",
    .about = "Short lengths of bird bone strung side by side on two thongs into a cuff on each wrist, a disc of antler scratched with a sun on the left one: they click when the hands work, and a mother always knows where hers is.",
    .walks = {"townsfolk", "labourer", "performer", "learned", "gentry", "guard", "traveller", "rogue"},
    .channels = {{"main", as(BONE, "Bones")}, {"thong", THONG}, {"disc", {.label = "Antler disc", .color = "#c9b285", .kind = "plastic"}}, {"ink", as(INK, "Scratches")}},
    .build = [](Ctx& c) {
      const Tube& arm = c.t.armL;
      const double AL = arm.length, g = armGapH(c, true) + 0.0055;
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const double at = arm.m("wrist", -0.04), half = 0.021 / AL;
        const Skin s = skinAt(tube, at);
        constexpr int n = 15;
        for (int i = 0; i < n; i++) {
          // (on the left two are left out for the disc)
          if ((c.ragged() && c.rand(i + (sgn > 0 ? 0 : 30)) < (c.torn() ? 0.4 : 0.2)) || (sgn > 0 && (i == 3 || i == 4))) continue;
          const double th = ((i + 0.5) / n) * TAU;
          List<Vec3> bone;
          for (const double f : {-1.0, -0.82, 0.0, 0.82, 1.0}) bone.push_back(on(tube, at + half * f, th, g).p);
          sweep(c.m("main"), bone, [](double f) { return 0.0053 + 0.0011 * pow(abs(2 * f - 1), 3); }, s, {.cols = 7, .caps = true});
        }
        for (const double f : {-0.5, 0.5}) piping(c, "thong", tube, [&](double q) { return V2{at + half * f, q * TAU}; }, g - 0.0035, 0.0034, 26, 5);
        if (sgn < 0 || c.torn()) return;
        const Pt q = on(tube, at, (4.0 / n) * TAU, g + 0.003);
        const Mat4 m = facing(q.p, q.n);
        constexpr double R = 0.0185, H = 0.0044;
        ball(c.m("disc"), facing(q.p, q.n, {R, R, H}), s, {.rows = 5, .cols = 16});
        const auto D = [&](double r, double a) { return Vec3(cos(a) * r, sin(a) * r, H * sqrt(max(0, 1 - pow(r / R, 2))) + 0.0002).applyMatrix4(m); };
        List<Vec3> sun;
        for (const double a : spread(0, TAU * (11 / 12.0), 12)) sun.push_back(D(0.0058, a));
        sweep(c.m("ink"), sun, 0.0009, s, {.closed = true, .cols = 4});
        for (int i = 0; i < 8; i++) {
          const double a = (i / 8.0) * TAU;
          sweep(c.m("ink"), {D(0.0082, a), D(0.0132, a)}, 0.0009, s, {.cols = 4});
        }
      });
    },
  });

  registerPart({
    .id = "hidebands",
    .slot = "arms",
    .filed = filed("prehistoric ancient | wasteland"),
    .label = "Hide arm bands",
    .about = "A strip of hide with the fur left on tied round each upper arm, the ends of the thong hanging, and a longer guard of bare hide laced over the inside of the left forearm, where the bowstring comes home.",
    .walks = {"guard", "labourer", "traveller", "rogue", "performer"},
    .channels = {{"main", HIDE}, {"fur", FUR}, {"thong", THONG}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& arm = c.t.armL;
      const double AL = arm.length, u = armGap(c) + 0.0015, w = armGapH(c, true) + 0.0012;
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const double b = arm.m("bicep", 0.0);
        const Skin s = skinAt(tube, b);
        constexpr double OUT = 78 * DEG;
        if (!(c.torn() && sgn < 0)) {
          c.loft("fur", tube, {.from = b - 0.02 / AL, .to = b + 0.02 / AL, .cols = 32, .steps = 6, .offset = [=](double k, double th) { return u + 0.001 + (0.005 + 0.0045 * noise1(th * 7 + k * 6 + sgn)) * sqrt(max(0, sin(PI * k))); }, .tear = false});
          piping(c, "thong", tube, [&](double f) { return V2{b, f * TAU}; }, u + 0.0068, 0.003, 28, 5);
          const Pt q = on(tube, b, OUT, u + 0.0105);
          ball(c.m("thong"), facing(q.p, q.n, {0.0085, 0.0075, 0.006}), s, {.rows = 4, .cols = 8});
          for (const double e : {1, -1}) {
            const double len = 0.062 + 0.012 * e;
            sweep(c.m("thong"), {q.p, q.p.clone().addScaledVector(Z, e * 0.012).add(Vec3(0, -0.02, 0)).addScaledVector(q.n, 0.004), q.p.clone().addScaledVector(Z, e * 0.018).add(Vec3(0, -len, 0)).addScaledVector(q.n, -0.002)}, 0.0025, s, {.cols = 5, .caps = true});
          }
        }
        if (sgn < 0) return;
        // the guard, open along the outside, its two edges drawn together over the arm
        const double lo = arm.m("elbow", 0.055), hi = arm.m("wrist", -0.03);
        constexpr double gap = 0.42;
        c.loft("main", tube, {.from = [=](double th) { return lo + (0.006 * noise1(th * 4 + 2)) / AL; }, .to = [=](double th) { return hi - (0.006 * noise1(th * 5 + 8)) / AL; }, .rows = 10, .cols = 30, .theta = V2{OUT + gap, OUT + TAU - gap}, .offset = w + 0.002, .lipStart = 0.004, .lipEnd = 0.004});
        for (int i = 0; i < 5; i++) {
          if (c.ragged() && i == 2) continue;
          const double a = lerp(lo + 0.012 / AL, hi - 0.012 / AL, i / 4.0);
          piping(c, "thong", tube, [&](double f) { return V2{a + (0.013 * (f - 0.5)) / AL, OUT + lerp(-1, 1, f) * (gap + 0.09)}; }, w + 0.0042, 0.0024, 6, 5);
        }
        for (const double f : {0.3, 0.62}) ridge(c, "ink", tube, lerp(lo, hi, f) - 0.0008 / AL, lerp(lo, hi, f) + 0.0008 / AL, OUT + PI, 1.1, w + 0.0021, 0.0006, 2);
      });
    },
  });
}

}  // namespace

const Named<FlexoidConfig>& HUNTER_PRESETS() {
  static const Named<FlexoidConfig> all{
    // asked before anybody else
    {"Bonespeaker", {
      .age = "elder",
      .build = "slight",
      .features = "hawk",
      .body = {{"height", 1.68}},
      .colors = {{"skin", "#8d5d3f"}, {"hair", "#a9a49c"}, {"eyes", "#4d3522"}, {"mouth", "#6d3f35"}},
      .face = {.brows = "thick", .eyes = "narrow", .lines = "heavy"},
      .parts = {
        {"hair", "long"},
        {"beard", "full"},
        {"marks", "bodypaint"},
        {"cape", "skullmantle"},
        {"neck", "toothnecklace"},
        {"bottom", "hideskirt"},
        {"boots", "hideboots"},
        {"arms", "bonebracelets"},
        {"hip", "hidepouch"},
      },
    }},
    // knows forty plants, and which one is for you
    {"Rootgatherer", {
      .age = "adult",
      .build = "average",
      .frame = "feminine",
      .features = "round",
      .body = {{"height", 1.61}},
      .colors = {{"skin", "#a06d49"}, {"hair", "#241a14"}, {"eyes", "#3d2a1c"}, {"mouth", "#7e463c"}},
      .face = {.mouth = "smile", .brows = "soft"},
      .parts = {
        {"hair", "braid"},
        {"hat", "hidecap"},
        {"neck", "shellbeads"},
        {"top", "furwrap"},
        {"bottom", "hideskirt"},
        {"boots", "hideshoes"},
        {"back", "barkbag"},
        {"arms", "bonebracelets"},
      },
    }},
    // three days behind the herd
    {"Bowstring", {
      .age = "adult",
      .build = "athletic",
      .features = "lean",
      .body = {{"height", 1.77}},
      .colors = {{"skin", "#b07a52"}, {"hair", "#3a2718"}, {"eyes", "#54402a"}, {"mouth", "#84503f"}},
      .face = {.mouth = "neutral", .brows = "thick"},
      .parts = {
        {"hair", "tousled"},
        {"marks", "warpaint"},
        {"top", "hidetunic"},
        {"bottom", "loincloth"},
        {"boots", "hideboots"},
        {"arms", "hidebands"},
        {"back", "quiver"},
        {"neck", "toothnecklace"},
      },
    }},
  };
  return all;
}

}  // namespace fx::parts

namespace fx {
void bring_parts_hunters() { parts::worn(); }
}  // namespace fx
