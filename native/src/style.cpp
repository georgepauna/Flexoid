#include "style.h"

namespace fx {

std::string_view styleAbout(std::string_view name) {
  if (name == "realistic") return "Natural proportions, skin with pores, woven cloth with modelled folds, no ink.";
  if (name == "semirealistic") return "A storybook: a big head and big warm eyes, soft paint, a thin brown outline.";
  if (name == "inked") return "The house style: a hand-inked comic with heroic proportions.";
  if (name == "cartoon") return "A cartoon: a very big head, round white eyes, flat colour with one hard shadow, a bold clean outline.";
  if (name == "faceted") return "Big flat triangles: a person's proportions cut into planes, each one patch of colour, with no lines and no shine.";
  return {};
}

static constexpr double INKED = STYLES.inked;
static double num(const Opt<double>& v, double other) { return v && std::isfinite(*v) ? (*v == FACETED ? *v : min(1.0, max(0.0, *v))) : other; }
Style resolveStyle(const Opt<StyleOption>& s) {
  if (s) if (const auto* parts = std::get_if<SomeStyle>(&s->v)) return {.shape = num(parts->shape, INKED), .surface = num(parts->surface, INKED), .lines = num(parts->lines, INKED), .motion = num(parts->motion, INKED)};
  const auto* name = s ? std::get_if<StyleName>(&s->v) : nullptr;
  const double v = name ? orElse(STYLES[*name], INKED) : num(s ? Opt<double>(std::get<double>(s->v)) : std::nullopt, INKED);
  return {.shape = v, .surface = v, .lines = v, .motion = v};
}
Opt<StyleOption> styleJSON(const Style& s) {
  if (s.shape == s.surface && s.surface == s.lines && s.lines == s.motion) return s.shape == INKED ? Opt<StyleOption>() : s.shape == FACETED ? StyleOption("faceted") : StyleOption(s.shape);
  return StyleOption(s);
}
double realOf(double v) { return max(0.0, 1 - v / INKED); }
double storyOf(double v) { return max(0.0, 1 - abs(v - STYLES.semirealistic) / STYLES.semirealistic); }
double naturalOf(double v) { return v == FACETED ? 1 : realOf(v) * (1 - storyOf(v)); }
double calmOf(double v) { return v == FACETED ? 0.85 : realOf(v); }
double toonOf(double v) { return v == FACETED ? 0 : max(0.5 * storyOf(v), (v - INKED) / (1 - INKED)); }
SurfaceKind surfaceKind(double v) { return v < 0.28 ? SurfaceKind::real : v < 0.5 ? SurfaceKind::painted : v < 0.85 ? SurfaceKind::inked : v == FACETED ? SurfaceKind::faceted : SurfaceKind::flat; }
double photoOf(double v) { return surfaceKind(v) == SurfaceKind::real ? realOf(v) : 0; }
bool modelled(const Style& s) { return s.lines <= 0.4; }

static Opt<InkOptions> penOf(SurfaceKind kind) {
  if (kind == SurfaceKind::painted) return InkOptions{.color = "#2e1a10", .thickness = 0.7, .silhouette = 1.7, .creases = 0.15, .valleys = 0.25};
  if (kind == SurfaceKind::flat) return InkOptions{.color = "#24140d", .thickness = 1.25, .silhouette = 2, .creases = 0.1, .valleys = 0};
  return std::nullopt;
}
SceneLook styleScene(const StyleOption& style) {
  const Style s = resolveStyle(style);
  const SurfaceKind kind = surfaceKind(s.surface);
  const double r = photoOf(s.surface);
  const auto mix = [&](double a, double b) { return a + (b - a) * r; };
  // (paint has its light and shade from the lamp; flat colour, from where the lamp is and is not)
  const V3 light = kind == SurfaceKind::painted ? V3{1.9, 1.3, 0.8} : kind == SurfaceKind::flat ? V3{1.5, 0, 0.95} : kind == SurfaceKind::faceted ? V3{2.2, 0.9, 0.62} : V3{mix(1.15, 2.6), mix(0.7, 1.2), mix(1.05, 0.85)};
  // (flat triangles are told apart by the light on them: one lamp that is strong against what comes from all round)
  const SurfaceKind drawn = surfaceKind(s.lines);
  return {
    .toneMapping = r ? ToneMapping::ACESFilmic : ToneMapping::Neutral,
    .exposure = 1,
    .key = light[0],
    .rim = light[1],
    .sky = light[2],
    .ink = drawn != SurfaceKind::real && drawn != SurfaceKind::faceted,
    .pen = penOf(drawn),
    .studio = r != 0,
  };
}

namespace {

/** What the everyday build has in the house style, what a person has for that, how much of what departs from it is kept. */
struct Proportion { double usual, there, keep; };
using Proportions = Named<Proportion>;
/** A person's proportions, by slider. */
const Proportions& NATURAL() {
  static const Proportions all = {
    {"shoulders", {0.9, 0.88, 0.7}},
    {"chest", {0.93, 0.88, 0.75}},
    {"waist", {1.02, 1.05, 0.95}},
    {"arms", {0.82, 0.78, 0.7}},
    {"legs", {0.9, 0.86, 0.8}},
    {"hands", {0.86, 0.8, 0.5}},
    {"feet", {0.9, 0.82, 0.5}},
    {"headSize", {1, 0.97, 0.6}},
    {"eyeSize", {1, 0.8, 0.45}},
    {"forearms", {1, 0.88, 0.8}},
    {"neckLength", {1, 1.04, 1}},
    {"jaw", {1, 0.97, 0.8}},
    {"lips", {1, 0.96, 0.8}},
    {"eyeSpacing", {1, 0.885, 1}},
    {"mouthWidth", {1, 0.885, 1}},
  };
  return all;
}
/** A storybook's: slight, with the head of a child on it and eyes to match. */
const Proportions& STORY() {
  static const Proportions all = Proportions(NATURAL()).take({
    {"headSize", {1, 1.28, 1}},
    {"eyeSize", {1, 1.36, 0.7}},
    {"neckLength", {1, 0.85, 1}},
    {"legLength", {1, 0.85, 1}},
    {"shoulders", {0.9, 0.82, 0.7}},
    {"chest", {0.93, 0.86, 0.8}},
    {"hands", {0.86, 0.9, 0.6}},
    {"feet", {0.9, 0.98, 0.6}},
    {"faceWidth", {1, 1.0, 0.7}},
    {"jaw", {1, 0.94, 0.8}},
    {"chin", {1, 0.86, 0.8}},
    {"cheeks", {1, 1.08, 0.6}},
    {"noseSize", {1, 0.72, 0.8}},
    {"noseBridge", {0, -0.3, 1}},
    {"lips", {1, 0.8, 0.8}},
    {"eyeSpacing", {1, 1.04, 1}},
    {"mouthWidth", {1, 1.14, 1}},
    {"earSize", {1, 1.1, 1}},
  });
  return all;
}
/** A cartoon's: all head, hands and feet. */
const Proportions& TOON() {
  static const Proportions all = Proportions(STORY()).take({
    {"headSize", {1, 1.62, 1.1}},
    {"eyeSize", {1, 1.32, 0.5}},
    {"neckLength", {1, 0.62, 1}},
    {"legLength", {1, 0.78, 1}},
    {"shoulders", {0.9, 0.8, 0.9}},
    {"arms", {0.82, 0.84, 1}},
    {"legs", {0.9, 0.9, 1}},
    {"forearms", {1, 0.9, 1}},
    {"hands", {0.86, 1.12, 0.6}},
    {"feet", {0.9, 1.22, 0.6}},
    {"faceWidth", {1, 1.05, 0.7}},
    {"jaw", {1, 1.12, 1}},
    {"chin", {1, 0.8, 1}},
    {"cheeks", {1, 1.3, 1}},
    {"noseSize", {1, 1.1, 1}},
    {"noseWidth", {1, 1.15, 1}},
    {"noseBridge", {0, -0.6, 1}},
    {"eyeSpacing", {1, 1.1, 1}},
    {"mouthWidth", {1, 1.3, 1}},
    {"earSize", {1, 1.25, 1}},
  });
  return all;
}

/**
 * The faceted look's: a grown person's, a little longer in the leg and stronger in the bone than the camera's, since a
 * form that is cut into planes loses its fulness first: a head an eighth of the figure, small eyes, a jaw with a corner.
 */
const Proportions& FACET() {
  static const Proportions all = Proportions(NATURAL()).take({
    {"shoulders", {0.9, 0.86, 0.75}},
    {"headSize", {1, 0.93, 0.6}},
    {"legLength", {1, 1.03, 1}},
    {"neckLength", {1, 1.08, 1}},
    {"jaw", {1, 1.04, 0.85}},
    {"noseSize", {1, 0.86, 0.9}},
    {"eyeSize", {1, 0.78, 0.45}},
    {"hands", {0.86, 0.82, 0.5}},
  });
  return all;
}

}  // namespace

BodyParams styledBody(const BodyParams& p, double shape) {
  if (shape == INKED) return p;
  const auto at = [&](const Proportions& table) {
    BodyParams out = p;
    for (const auto& [k, of] : table) out[k] = of.there + (p[k] - of.usual) * of.keep;
    return out;
  };
  if (shape == FACETED) return at(FACET());
  const std::pair<double, BodyParams> stops[] = {{0, at(NATURAL())}, {STYLES.semirealistic, at(STORY())}, {INKED, p}, {1, at(TOON())}};
  int n = 0;
  while (n < 2 && !(shape < stops[n + 1].first)) n++;
  const auto& [v0, a] = stops[n];
  const auto& [v1, b] = stops[n + 1];
  const double f = (shape - v0) / (v1 - v0);
  BodyParams out = p;
  for (const ParamSpec& s : BODY_PARAMS) out.*s.field = f >= 1 ? b.*s.field : a.*s.field + (b.*s.field - a.*s.field) * f;
  return out;
}

}  // namespace fx
