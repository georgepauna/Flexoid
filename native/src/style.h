// How realistic or how drawn a character is (src/style.ts).
#pragma once
#include "core/params.h"
#include "ink.h"

namespace fx {

/**
 * How realistic or how drawn a character is: one dial from 0 (a person as a camera sees one) to 1 (a cartoon), with
 * the house style, a hand-inked comic, at 0.7. The dial moves several things at once, and each can be set apart.
 * It has four stops, each a look of its own (`STYLES`), and between two of them it goes from the one to the other.
 *
 * A fifth look, `faceted`, stands beside the dial and not on it: any part of a style can be 2 (`FACETED`) in place of a
 * number from 0 to 1. Then `shape` is a person's body and a face with planes, `surface` big flat triangles, a tone each
 * (`facet/`), `lines` none at all, and `motion` nearly a person's.
 */
struct Style {
  /** Proportions: a person's at 0, a storybook's big head and big eyes at 0.35, a comic hero's broad shoulders and big hands at 0.7, a cartoon's round eyes on a head a quarter of the figure at 1. */
  double shape = 0.7;
  /** What things are made of: skin with pores, woven cloth, brushed metal and wet eyes at 0, soft paint at 0.35, paint and hatching at 0.7, flat colour with one hard shadow at 1. */
  double surface = 0.7;
  /** Folds and seams: modelled in the cloth and sewn up to 0.4, with a thin soft outline from 0.28; drawn with the pen at 0.7, and only the few that matter at 1. */
  double lines = 0.7;
  /** How it moves: a person's narrower stance, straighter legs and hanging arms at 0, the comic's broad poses at 0.7. */
  double motion = 0.7;
  bool operator==(const Style&) const = default;
};
/** Its parts one by one: what is left out is as the house style has it. */
struct SomeStyle {
  Opt<double> shape = {};
  Opt<double> surface = {};
  Opt<double> lines = {};
  Opt<double> motion = {};
  bool operator==(const SomeStyle&) const = default;
};

/** What a part of a style is in the look of big flat triangles, which is no place on the dial. */
inline constexpr double FACETED = 2;
/** The stops of the dial: `STYLES.inked`. */
inline constexpr struct Styles {
  double realistic = 0, semirealistic = 0.35, inked = 0.7, cartoon = 1, faceted = FACETED;
  /** A stop by its name; none for a word that is no stop. */
  constexpr Opt<double> operator[](std::string_view name) const {
    return name == "realistic" ? Opt<double>(realistic) : name == "semirealistic" ? Opt<double>(semirealistic) : name == "inked" ? Opt<double>(inked) : name == "cartoon" ? Opt<double>(cartoon) : name == "faceted" ? Opt<double>(faceted) : std::nullopt;
  }
} STYLES;
using StyleName = Str;
inline constexpr std::array<std::string_view, 5> STYLE_NAMES = {"realistic", "semirealistic", "inked", "cartoon", "faceted"};
/** What a stop is, in a sentence; empty for a word that is none. */
std::string_view styleAbout(std::string_view name);

/** A name, a place on the dial, or its parts one by one (2 is `faceted`). */
struct StyleOption {
  std::variant<double, StyleName, SomeStyle> v;
  StyleOption(double place) : v(place) {}
  StyleOption(const char* name) : v(StyleName(name)) {}
  StyleOption(StyleName name) : v(std::move(name)) {}
  StyleOption(std::string_view name) : v(StyleName(name)) {}
  StyleOption(SomeStyle parts) : v(parts) {}
  StyleOption(const Style& s) : v(SomeStyle{s.shape, s.surface, s.lines, s.motion}) {}
  bool operator==(const StyleOption&) const = default;
};

/** Every part of a style, from any way of saying it; the house style for what makes no sense. */
Style resolveStyle(const Opt<StyleOption>& s = {});
/** A style as a configuration says it: nothing for the house style, a number (or `faceted`) where its parts agree. */
Opt<StyleOption> styleJSON(const Style& s);
/** How real a part of a style is, 1 to 0: 0 from the house style on. */
double realOf(double v);
/** How far it is a storybook's, 0 to 1: all of it at 0.35, none at 0 and in the house style. */
double storyOf(double v);
/** How far a head is a person's and not the comic's, 0 to 1, for a style's `shape`: all of it where it is real or faceted, none in a storybook. */
double naturalOf(double v);
/** How far the poses of the clips are drawn in towards a person's, for a style's `motion`: in the faceted look most of the way. */
double calmOf(double v);
/** How far it is a cartoon's, 0 to 1: nothing up to the house style, half of it in a storybook. */
double toonOf(double v);
/** What surfaces are made of at a place on the dial: what cannot be half one thing changes there. */
enum class SurfaceKind : uint8_t { real, painted, inked, flat, faceted };
SurfaceKind surfaceKind(double v);
/** How real a surface is, 1 to 0: 0 from where it is paint. */
double photoOf(double v);
/** Folds are modelled and seams sewn from here down, and the pen draws them from here up: a line half as black is only dirt. */
bool modelled(const Style& s);

/** How the brightness of a scene is brought onto a screen: evenly for what is drawn, as film does it for what is real. */
enum class ToneMapping : uint8_t { Neutral, ACESFilmic };

/** How a scene is lit and drawn for a style. */
struct SceneLook {
  ToneMapping toneMapping = ToneMapping::Neutral;
  double exposure = 1;
  /** The lamp's strength, the light from behind, and what comes from all round. */
  double key = 0;
  double rim = 0;
  double sky = 0;
  /** Whether the ink is drawn round things. */
  bool ink = true;
  /** How the ink is drawn, where it is not as the scene has it. */
  Opt<InkOptions> pen;
  /** The studio stands round the scene (studio.h), for metal and wet eyes to have something to mirror, and shadows are softer and begin where things touch: with a real surface. */
  bool studio = false;
};
/**
 * The light and the ink that go with a style, for a renderer to set: a comic is lit evenly, so that its paint is seen;
 * a real surface is told by one strong lamp and what falls dark beside it.
 */
SceneLook styleScene(const StyleOption& style);

/** The sliders of a body as a style has them: at 0.7 as they are, at each of the other stops with proportions of its own, and between two stops on the way from the one to the other. */
BodyParams styledBody(const BodyParams& p, double shape);

}  // namespace fx
