#include "otherfolk.h"

#include "../body/body.h"
#include "../config.h"
#include "../core/prims.h"
#include "../three/shapes.h"
#include "capes.h"
#include "hair.h"
#include "worlds.h"

// What other peoples have and people do not: tusks, horns, a tail. They are worn like anything else (a slot each), so a
// body stays a body and one with horns can be anybody. Colours follow the skin where it is skin. (Pointed ears are a
// slider of the body, `earPoint`; wings are in `historic.cpp`.)

namespace fx::parts {

namespace {

constexpr Vec3 X(1, 0, 0), Y(0, 1, 0);

const List<Str> EVERYBODY{"guard", "labourer", "rogue", "traveller", "townsfolk", "gentry", "learned", "performer"};

/** A smooth line through a few points. */
List<Vec3> along(List<Vec3> pts, int n) { return CatmullRomCurve3(std::move(pts)).getPoints(n); }

/** Where a line of points is at a place between two of them, and which way it goes there. */
struct Spot { Vec3 p, way; };
Spot spotOn(const List<Vec3>& line, double at) {
  const int i = int(floor(at));
  return {line[i].clone().lerp(line[i + 1], at - i), line[i + 1].clone().sub(line[i]).normalize()};
}

void bring() {
  registerPart({
    .id = "tusks",
    .slot = "marks",
    .filed = filed("prehistoric-wasteland fantasy"),
    .label = "Tusks",
    .about = "Two teeth of the lower jaw that never stopped growing: they stand up over the upper lip from the corners of the mouth, thick at the root, yellow with age, one of them ringed with bronze where it once split. Nobody who has them thinks anything of it.",
    .walks = EVERYBODY,
    .channels = {{"main", {.label = "Tusks", .color = "#e8dcb8", .kind = "plastic"}}, {"ring", {.label = "Ring", .color = "#b08a45", .kind = "metal"}}},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const Tube& head = c.t.head;
      const Vec3 m = body::faceInfo(c).mouth;
      for (const double s : {1, -1}) {
        // out of the lower lip, forward and up along the cheek
        const double th = FRONT - s * 0.3;
        const bool stub = c.torn() && s < 0;
        const auto at = [&](double dy, double out, double dx = 0) {
          Vec3 p, n;
          head.surf(head.tOf(m.y + dy * hs), th - s * dx, p, n);
          return p.addScaledVector(n, out * hs);
        };
        List<Vec3> pts = along({at(-0.012, -0.004), at(-0.006, 0.0075), at(0.012, 0.0105, 0.05), at(0.03, 0.0085, 0.09), at(0.044, 0.0065, 0.1)}, 12);
        if (stub) pts.resize(6);
        sweep(c.m("main"), pts, [=](double f) { return (stub ? 0.0088 - 0.002 * f : 0.0088 * pow(1 - f, 0.62) + 0.0012) * hs; }, hd, {.cols = 9, .caps = true});
        if (s > 0 && !c.ragged()) ball(c.m("ring"), facing(pts[5], pts[6].clone().sub(pts[4]).normalize(), {0.0098 * hs, 0.0098 * hs, 0.0038 * hs}), hd, {.rows = 4, .cols = 11});
      }
    },
  });

  registerPart({
    .id = "horns",
    .slot = "hat",
    .filed = filed("prehistoric-wasteland fantasy horror"),
    .label = "Horns",
    .about = "A pair of ridged horns that rise from the temples through the hair, sweep back over the head and turn up again at the points. They are sharpened by some, gilded by others, and hell to get a jersey over.",
    .walks = EVERYBODY,
    .channels = {{"main", {.label = "Horn", .color = "#4a3b30", .kind = "plastic"}}, {"tip", {.label = "Tips", .color = "#1f1a17", .kind = "plastic"}}, {"ridge", {.label = "Ridges", .color = "#6a5848", .kind = "plastic"}}},
    .hat = HatDef{.hair = "keep"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, t = 0.87;
      const Skin& hd = c.rigid(Head);
      for (const double s : {1, -1}) {
        const double th = FRONT - s * 52 * DEG;
        const Vec3 root = onHead(c, t, th, 0.001).p;
        const double over = hairOffsetAt(c, t, th);
        const auto V = [&](double x, double y, double z) { return root.clone().add(Vec3(s * x * hs, y * hs, z * hs)); };
        const List<Vec3> all = along({V(-0.004, -0.006, -0.002), V(0.01, 0.026 + over / hs, 0.008), V(0.032, 0.07, -0.012), V(0.05, 0.1, -0.058), V(0.06, 0.114, -0.11), V(0.068, 0.142, -0.148), V(0.074, 0.184, -0.162)}, 24);
        // the horn to where the tip begins, or to where it is broken off
        const bool broken = c.torn() && s < 0;
        const double last = double(all.size()) - 1;
        const int tip = 17, end = broken ? 12 : tip + 1;
        const auto r = [=](double f) { return (0.0205 * pow(1 - f, 0.72) + 0.0016) * hs; };
        sweep(c.m("main"), List<Vec3>(all.begin(), all.begin() + end + 1), [&](double f) { return r((f * end) / last); }, hd, {.cols = 10, .caps = true});
        if (!broken) sweep(c.m("tip"), List<Vec3>(all.begin() + tip, all.end()), [&](double f) { return r((tip + f * (last - tip)) / last) + 0.0008 * (1 - f) * hs; }, hd, {.cols = 9, .caps = true});
        // rings of growth, closer together towards the root
        for (const double f : {0.14, 0.24, 0.35, 0.47, 0.6}) {
          const double g = f * last;
          if ((broken && floor(g) + 1 >= end + 1) || (c.ragged() && f == 0.35)) continue;
          const Spot ring = spotOn(all, g);
          const double q = r(f) * 1.13;
          ball(c.m("ridge"), facing(ring.p, ring.way, {q, q, 0.0052 * hs}), hd, {.rows = 4, .cols = 12});
        }
      }
    },
  });

  registerPart({
    .id = "tail",
    .slot = "back",
    .filed = filed("prehistoric-wasteland fantasy horror"),
    .label = "Tail",
    .about = "A long supple tail in the colour of the skin, out over the belt behind, down to the knee and up again in a hook to a tuft: it says what its owner would rather not, and it has a stool of its own in every tavern that wants the custom.",
    .walks = EVERYBODY,
    .channels = {{"main", {.label = "Tail", .color = "@skin", .kind = "cloth"}}, {"tuft", {.label = "Tuft", .color = "@hair", .kind = "hair"}}, {"ring", {.label = "Rings", .color = "#b08a45", .kind = "metal"}}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Skin& hips = c.rigid(Hips);
      const double y0 = c.d.hipY + 0.075, k = c.d.hipY / 0.93, g = topGap(c);
      Vec3 p, n;
      t.surf(t.tOf(y0), BACK, p, n);
      const auto V = [&](double x, double y, double z) { return Vec3(x * k, y0 + y * k, p.z - z * k); };
      // out over whatever is worn, clear of a skirt that swings behind
      List<Vec3> way{V(0, 0.0, -0.02), V(0, 0.006, g + 0.03), V(0.004, -0.03, g + 0.09), V(0.014, -0.13, g + 0.145), V(0.022, -0.245, g + 0.2), V(0.014, -0.335, g + 0.29), V(-0.014, -0.35, g + 0.39), V(-0.045, -0.28, g + 0.465), V(-0.06, -0.165, g + 0.485), V(-0.05, -0.06, g + 0.445)};
      // (over a skirt or a robe: clear of its cloth by a hand, and what follows as far out again)
      if (const Sewn cloth = overCloth(c)) {
        double off = 0;
        for (size_t i = 2; i < way.size(); i++) {
          Vec3& q = way[i];
          off = max(off, q.z - cloth(BACK, q.y).p.z + 0.075);
          q.z -= off;
        }
      }
      List<Vec3> pts = along(way, 34);
      if (c.torn()) pts.resize(26);
      const int N = int(pts.size()) - 1;
      const auto thick = [](double f) { return 0.0235 * pow(1 - 0.72 * f, 1.1); };
      sweep(c.m("main"), pts, [=](double f) { return (thick(f) + 0.001) * k; }, hips, {.cols = 11, .caps = true});
      const Vec3 e = pts[N], dir = e.clone().sub(pts[N - 1]).normalize();
      if (!c.torn()) for (const auto& [a, w, l] : List<V3>{{0, 0, 0.115}, {1.2, 0.3, 0.09}, {2.5, 0.32, 0.095}, {3.8, 0.3, 0.085}, {5.1, 0.32, 0.1}}) {
        const Vec3 out = X.clone().multiplyScalar(cos(a)).addScaledVector(Vec3().crossVectors(dir, X).normalize(), sin(a));
        const Vec3 mid = e.clone().addScaledVector(dir, l * 0.45 * k).addScaledVector(out, w * 0.075 * k), end = e.clone().addScaledVector(dir, l * k).addScaledVector(out, w * 0.05 * k).addScaledVector(Y, -0.008);
        sweep(c.m("tuft"), {e.clone().addScaledVector(dir, -0.02), mid, end}, [=](double f) { return (0.0058 + 0.0125 * sin(PI * min(1, f * 1.15 + 0.08))) * (1 - 0.75 * f) * k; }, hips, {.cols = 7, .caps = true});
      }
      if (!c.ragged()) for (const double f : {0.52, 0.57}) {
        const Spot ring = spotOn(pts, f * N);
        const double r = (thick(f) + 0.0036) * k;
        ball(c.m("ring"), facing(ring.p, ring.way, {r, r, 0.0068 * k}), hips, {.rows = 4, .cols = 12});
      }
    },
  });
}

/** A part in colours of its own. */
PartChoice dyed(const char* id, Named<Str> colors) { return PartSelection{.id = id, .colors = std::move(colors)}; }

}  // namespace

const Named<FlexoidConfig>& OTHERFOLK_PRESETS() {
  static const Named<FlexoidConfig> all{
    // keeps the door of a house where nobody makes trouble twice
    {"Tuskdoorman", {
      .age = "adult", .build = "heavy", .features = "heavy",
      .body = {{"height", 1.94}, {"shoulders", 1.2}, {"arms", 1.22}, {"jaw", 1.2}, {"earPoint", 0.5}, {"noseSize", 1.25}, {"hands", 1.15}},
      .colors = {{"skin", "#83a06a"}, {"hair", "#1a1613"}, {"eyes", "#a8642a"}, {"mouth", "#5b3a35"}},
      .face = {.mouth = "neutral", .brows = "thick", .lines = "light"},
      .parts = {{"hair", "topknot"}, {"marks", "tusks"}, {"top", dyed("gambeson", {{"main", "#6a3a30"}})}, {"bottom", "breeches"}, {"boots", "tall"}, {"belt", "heavy"}},
    }},
    // reads the stars for a living and other people's letters for pleasure
    {"Hornedseer", {
      .age = "adult", .build = "slight", .frame = "feminine", .features = "long",
      .body = {{"height", 1.74}, {"earPoint", 0.8}},
      .colors = {{"skin", "#b5606a"}, {"hair", "#1c1420"}, {"eyes", "#e0b040"}, {"mouth", "#6a2430"}},
      .face = {.mouth = "smile", .brows = "thin", .eyes = "narrow", .lashes = "full"},
      .parts = {{"hair", "long"}, {"hat", "horns"}, {"back", "tail"}, {"top", dyed("robe", {{"main", "#2a2440"}, {"trim", "#c9a44e"}})}, {"bottom", "briefs"}, {"boots", "elf"}, {"neck", "necklace"}},
    }},
  };
  return all;
}

}  // namespace fx::parts

namespace fx { void bring_parts_otherfolk() { parts::bring(); } }
