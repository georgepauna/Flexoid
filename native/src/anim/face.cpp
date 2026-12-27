#include "face.h"
#include "facing.h"

namespace fx::anim {
namespace {

/** A short loop's face takes several rounds of it, so that a walk is not the same glance once a second. Times are in rounds, also where it takes one round (0.5: half-way through the clip); rows without `over` are in seconds. */
FaceRows over(double rounds, std::initializer_list<FaceRow> rows) { return {rows, rounds}; }

// where the eyes go: to the character's left and up, each -1 to 1
constexpr V2 DOWN{0, -0.8}, UP{0, 0.8}, HAND{-0.4, -0.7};
/** No wandering: the eyes are on one thing. */
constexpr FaceMore FIXED{.dart = 0};

/** A blow given: set, the face of it from just before it lands, and what is left after. */
FaceRows blow(std::string_view hit, std::string_view set = "focus", std::string_view after = "stern") {
  return {
    {0, set, FIXED},
    {{"strike", -0.13}, hit, {.ease = 0.04}},
    {{"strike", 0.22}, after},
  };
}
/** The three parts of a big blow: the face sets, is held with something working in it, and lets go. */
FaceRows wound(std::string_view first, std::string_view then) { return {{0, first, FIXED}, {0.2, then, {.dart = 0, .ease = 0.12}}}; }
FaceRows held(std::string_view face, std::string_view more) { return {{0.2, face, FIXED}, {0.9, more, {.amount = 0.75, .dart = 0, .ease = 0.2}}, {1.5, face, {.dart = 0, .ease = 0.2}}}; }
FaceRows letOut(std::string_view hit, std::string_view was, std::string_view after, std::string_view kind = "strike") { return {{0, was, FIXED}, {{kind, -0.05}, hit, {.ease = 0.04}}, {{kind, 0.25}, after}}; }
/** A stroke of work, over and over: eyes on the work, the effort as the tool comes down, breath out after. */
FaceRows stroke(std::string_view hit, double y = -0.6) {
  return {
    {0, "focus", {.look = V2{0, y}}},
    {{"strike", -0.18}, hit, {.look = V2{0, y}, .ease = 0.05}},
    {{"strike", 0.02}, hit, {.look = V2{0, y}, .blink = true}},
    {{"strike", 0.2}, "puff", {.look = V2{0, y}}},
  };
}
/** A thing taken from where it is kept: the eyes go to the place while the hand is at it; where the place is out of sight they go up and away, the hand feeling for it. */
FaceRows taking(const Opt<V2>& look, std::string_view after = "calm", double lead = 0.4) {
  return {
    {0, "neutral"},
    {{"reach", -lead}, look ? "focus" : "doubt", {.amount = 0.6, .look = look.value_or(V2{0.35, 0.55})}},
    {{"take", 0.22}, after, {.amount = 0.6, .look = look ? Opt<V2>(HAND) : std::nullopt}},
  };
}
/** The same for a thing put back. */
FaceRows putting(const Opt<V2>& look, std::string_view after = "calm", double lead = 0.4) {
  return {
    {0, "neutral"},
    {{"stow", -lead}, look ? "focus" : "doubt", {.amount = 0.6, .look = look.value_or(V2{0.35, 0.55})}},
    {{"release", 0.22}, after, {.amount = 0.6}},
  };
}
/** Eyes going along a line of print and back to the start of the next: with which face, and how far down. */
struct Line { std::string_view face; double y; };
FaceRows lines(double from, double each, std::initializer_list<Line> faces) {
  FaceRows out;
  int i = 0;
  for (const auto& [face, y] : faces) {
    for (int k = 0; k < 3; k++) out.rows.push_back({from + (i + k / 3.0) * each, face, {.amount = 0.6, .look = V2{k == 0 ? 0.4 : k == 1 ? 0 : -0.4, y}, .dart = 0, .blink = k == 0 && i > 0 && i % 2 == 0}});
    i++;
  }
  return out;
}
/** Rows one after the other. */
FaceRows joined(std::initializer_list<FaceRows> all) {
  FaceRows out;
  for (const FaceRows& f : all) out.rows.insert(out.rows.end(), f.rows.begin(), f.rows.end());
  return out;
}

void standing(Named<FaceRows>& f) {
  // ---- standing about ----
  f["TPose"] = {{0, "neutral", FIXED}};
  f["Idle"] = {{1.55, "curious", {.amount = 0.6, .look = V2{0.6, 0.1}}}, {2.6, "smile", {.amount = 0.5, .look = V2{0.3, 0.1}}}, {3.3, "calm"}, {5.15, "curious", {.amount = 0.5, .look = V2{-0.6, 0.1}}}, {6.2, "bored", {.amount = 0.4, .look = V2{-0.3, 0}}}, {7, "calm", {.blink = true}}};
  f["SitDown"] = {{0, "calm", {.look = V2{-0.8, -0.4}}}, {0.6, "focus", {.amount = 0.4, .look = DOWN}}, {1.15, "breath", {.ease = 0.15}}, {1.5, "calm"}};
  f["StandUp"] = {{0, "calm"}, {0.25, "focus", {.amount = 0.5, .look = DOWN}}, {0.6, "effort", {.amount = 0.4}}, {1.2, "breath"}, {1.5, "calm"}};
  f["Sit"] = {{0.85, "curious", {.amount = 0.6, .look = V2{-0.6, 0.1}}}, {1.9, "calm", {.look = V2{-0.3, 0}}}, {2.95, "smile", {.amount = 0.5, .look = V2{0.6, 0.1}}}, {4.75, "bored", {.amount = 0.7, .look = V2{0, -0.4}}}, {6.3, "calm", {.blink = true}}};
  f["Crouch"] = {{0.25, "focus", {.look = V2{0.7, 0.1}}}, {1.85, "wary", {.look = V2{0.3, -0.3}}}, {3.05, "focus", {.look = V2{-0.7, 0.1}, .dart = 0}}, {4.3, "doubt", {.amount = 0.5, .look = V2{-0.4, 0.2}}}, {5.3, "wary", {.dart = 2, .blink = true}}};
  f["KneelBoth"] = {{0, "calm", {.look = V2{0, -0.4}}}, {1.9, "peace", {.ease = 0.6}}, {3.45, "calm", {.look = V2{0.3, 0.1}, .ease = 0.4}}, {5.6, "sad", {.amount = 0.4, .look = V2{0, -0.5}, .ease = 0.6}}};
  f["SitFloorCross"] = over(1, {{0, "calm"}, {0.34, "content", {.amount = 0.5, .look = V2{0, -0.3}}}, {0.7, "ponder", {.amount = 0.5}}});
  f["SitKnees"] = {{0.45, "smile", {.amount = 0.4, .look = V2{0.5, 0.1}}}, {2.65, "calm", {.look = V2{0, -0.4}}}, {4.45, "curious", {.amount = 0.5, .look = V2{-0.6, 0.2}}}, {5.8, "calm", {.look = V2{-0.3, 0.1}}}, {6.7, "bored", {.amount = 0.4, .blink = true}}};
  f["Wounded"] = {{0, "pain", {.amount = 0.7, .look = V2{0, -0.4}, .ease = 0.15}}, {0.45, "effort", {.amount = 0.6}}, {{"step", -0.05, 1}, "wince", {.amount = 0.9, .ease = 0.05}}, {{"step", 0.3, 1}, "pain", {.amount = 0.8}}};
  f["Skip"] = over(2, {{0, "smile"}, {0.5, "grin", {.amount = 0.8}}, {1, "smile", {.look = V2{0.4, 0.2}}}, {1.5, "whistle", {.amount = 0.6}}});
  f["Faint"] = {{0, "tired", {.ease = 0.2}}, {0.5, "pain", {.amount = 0.4, .look = V2{0, 0.3}}}, {1.0, "ooh", {.amount = 0.5, .look = V2{0, 0.8}, .ease = 0.2}}, {1.4, "out", {.dart = 0, .ease = 0.3}}};
  f["BannerShoulder"] = {{0, "proud", {.amount = 0.6}}, {2.1, "calm", {.look = V2{-0.4, 0.1}}}, {4.2, "stern", {.amount = 0.6, .look = V2{0.2, 0}}}};
  f["BannerSet"] = {{0, "focus", {.look = V2{0, -0.4}}}, {{"strike", -0.24}, "effort", {.ease = 0.06}}, {{"strike", 0.12}, "strain", {.ease = 0.08}}, {1.6, "puff"}, {2.1, "proud", {.look = V2{0, 0.6}}}};
  f["BannerTake"] = {{0, "focus", {.look = V2{0, -0.5}}}, {0.62, "strain", {.ease = 0.1}}, {1.02, "effort", {.ease = 0.06}}, {1.4, "puff", {.amount = 0.6}}, {2.0, "proud", {.amount = 0.6}}};
  f["ChopReady"] = {{0, "calm", {.look = V2{0.2, -0.2}}}, {0.25, "focus", {.look = V2{0.2, -0.2}, .dart = 0}}};
  f["ChopEnd"] = {{0, "puff", {.amount = 0.7}}, {0.3, "calm", {.look = V2{0.2, -0.2}, .blink = true}}};
  f["MineReady"] = {{0, "calm", {.look = V2{0, -0.5}}}, {0.25, "focus", {.look = V2{0, -0.5}, .dart = 0}}};
  f["MineEnd"] = {{0, "puff"}, {0.35, "calm", {.look = V2{0, -0.4}, .blink = true}}};
  f["GatherReady"] = {{0, "curious", {.look = V2{0, -0.8}}}, {0.35, "calm", {.look = V2{0, -0.7}}}};
  f["GatherEnd"] = {{0, "calm", {.look = V2{0, -0.4}}}, {0.3, "smile", {.amount = 0.5}}};
  f["SkinReady"] = {{0, "calm", {.look = V2{0, -0.7}}}, {0.6, "focus", {.look = V2{0, -0.6}, .dart = 0}}};
  f["Skin"] = over(1, {{0, "focus", {.look = V2{0, -0.6}, .dart = 0}}, {0.5, "strain", {.amount = 0.45, .look = V2{0, -0.6}}}, {0.75, "ooh", {.amount = 0.3, .look = V2{0.2, -0.6}, .blink = true}}, {0.92, "focus", {.amount = 0.8, .look = V2{0.1, -0.6}, .dart = 0}}});
  f["SkinEnd"] = {{0, "focus", {.look = V2{0, -0.6}}}, {0.5, "effort", {.amount = 0.4}}, {1.1, "calm"}};
  f["KneelArmedReady"] = {{0, "calm", {.look = V2{0, 0.1}}}, {0.4, "stern", {.amount = 0.8, .look = V2{0, 0.2}}}};
  f["KneelArmedHold"] = {{0, "stern", {.amount = 0.8, .look = V2{0, 0.2}}}, {2.2, "brave", {.look = V2{0, 0.3}}}, {4.4, "calm", {.look = V2{0, 0.2}, .blink = true}}};
  f["KneelArmedEnd"] = {{0, "stern", {.amount = 0.8, .look = V2{0, 0.2}}}, {0.3, "effort", {.amount = 0.4}}, {0.6, "calm"}};
  f["Fainted"] = {{0, "out", FIXED}, {3, "asleep", {.amount = 0.8, .dart = 0, .ease = 1}}};
  f["FaintWalk"] = {{0, "tired", {.look = V2{0, -0.4}}}, {0.5, "dazed", {.amount = 0.8, .look = V2{0, 0.3}}}, {1.25, "out", {.dart = 0, .ease = 0.25}}};
  f["RiseWeak"] = {{0, "out", FIXED}, {0.35, "dazed", {.ease = 0.3}}, {1.0, "effort", {.amount = 0.6}}, {2.1, "pain", {.amount = 0.5, .look = V2{0, -0.5}}}, {3.1, "effort", {.ease = 0.15}}, {3.8, "tired", {.look = V2{0, -0.4}}}, {4.05, "strain", {.ease = 0.15}}, {5.3, "puff"}, {5.9, "tired", {.look = V2{0, -0.3}}}};
  f["WeakStand"] = {{0, "tired", {.look = V2{0, -0.4}}}, {1.2, "dazed", {.amount = 0.7, .look = V2{0, 0.2}}}, {3.0, "worried", {.ease = 0.1}}, {3.9, "tired", {.look = V2{0, -0.4}}}, {5.4, "puff", {.amount = 0.6}}};
  f["WeakWalk"] = over(1, {{0, "tired", {.look = V2{0, -0.4}}}, {0.42, "dazed", {.amount = 0.6, .look = V2{0, 0.1}, .blink = true}}, {0.76, "puff", {.amount = 0.5, .look = V2{0, -0.2}}}});
  f["HurtStand"] = {{0, "pain", {.amount = 0.5}}, {1.6, "stern", {.amount = 0.8}}, {4.0, "wince", {.ease = 0.06}}, {4.8, "pain", {.amount = 0.7}}, {6.2, "puff", {.amount = 0.6}}};
  f["HurtWalk"] = {{0, "pain", {.amount = 0.6}}, {0.5, "stern", {.amount = 0.8}}}, f["HoldStiff"] = over(1, {{0, "stern", {.amount = 0.8}}, {0.5, "pain", {.amount = 0.5}}});
  f["HoldSide"] = {{0, "stern", {.amount = 0.6}}, {0.95, "wince", {.amount = 0.7, .look = V2{0, -0.6}, .ease = 0.08}}, {2.1, "pain", {.amount = 0.4}}, {3.4, "puff", {.amount = 0.4}}};
  f["HungryIdle"] = {{0, "curious", {.amount = 0.4}}, {1.7, "sad", {.amount = 0.5, .look = V2{0, -0.7}}}, {2.8, "worried", {.amount = 0.6, .look = V2{0, -0.7}}}, {4.6, "hopeful", {.amount = 0.7}}, {6.4, "puff", {.amount = 0.4}}};
  f["CastFails"] = {{0, "focus", FIXED}, {0.17, "shock", {.dart = 0, .ease = 0.05}}, {0.36, "worried", {.look = V2{0, -0.4}}}}, f["CastStaffFails"] = {{0, "focus", FIXED}, {0.17, "shock", {.dart = 0, .ease = 0.05}}, {0.36, "worried", {.look = V2{0.2, 0}}}};
  for (const char* n : {"Arm", "Side", "Thigh"}) {
    const V2 look = n[0] == 'A' ? V2{0.4, -0.5} : V2{0, -0.7};
    const Str name = Str("Bandage") + n;
    f[name + "Ready"] = {{0, "pain", {.amount = 0.5, .look = look}}, {0.3, "focus", {.look = look}}};
    f[name + "Hold"] = over(1, {{0, "focus", {.look = look}}, {0.5, "pain", {.amount = 0.5, .look = look}}});
    f[name + "End"] = {{0, "effort", {.look = look, .ease = 0.06}}, {0.2, "wince", {.look = look, .ease = 0.06}}, {0.55, "puff"}};
  }
  f["TendHold"] = over(1, {{0, "focus", {.look = V2{0, -0.4}}}, {0.54, "worried", {.amount = 0.5, .look = V2{0, -0.4}, .blink = true}}});
  f["StitchHold"] = over(1, {{0, "focus", {.look = V2{0, -0.5}}}, {0.48, "strain", {.amount = 0.4, .look = V2{0, -0.5}, .blink = true}}});
  f["TendStandHold"] = over(1, {{0, "focus", {.look = V2{0, -0.4}}}, {0.54, "kind", {.amount = 0.6, .look = V2{0, 0.1}, .blink = true}}});
  f["LieStill"] = {{0, "pain", {.amount = 0.6}}, {0.68, "wince", {.ease = 0.05}}, {1.4, "pain", {.amount = 0.9}}, {2.95, "wince", {.ease = 0.05}}, {3.7, "puff"}};
  f["HoldStill"] = {{0, "pain", {.amount = 0.4}}, {0.68, "wince", {.ease = 0.05}}, {1.4, "pain", {.amount = 0.7}}, {2.95, "wince", {.ease = 0.05}}, {3.7, "puff"}};
  f["Hide"] = {{0.45, "fear", {.amount = 0.5, .look = V2{0.7, 0.3}, .dart = 0}}, {1.4, "focus", {.look = V2{0.5, 0.2}, .dart = 0}}, {2.2, "wary", {.look = V2{0, -0.2}}}, {3.05, "focus", {.look = V2{-0.7, 0.3}, .dart = 0, .blink = true}}, {4.4, "fear", {.amount = 0.4, .look = V2{-0.5, 0.2}}}, {5.5, "wary", {.dart = 0.1, .blink = true}}};
  f["Drunk"] = over(2, {{0, "dazed", {.look = V2{0.3, -0.3}, .dart = 0}}, {0.5, "smile", {.amount = 0.6, .look = V2{0.5, 0}}}, {1, "dazed", {.look = V2{-0.4, -0.3}, .dart = 0}}, {1.5, "tired", {.amount = 0.7, .blink = true}}});
  f["Wake"] = {{0, "asleep"}, {0.6, "tired", {.ease = 0.4}}, {1.3, "effort", {.amount = 0.4}}, {2.2, "tired"}, {2.7, "asleep", {.amount = 0.7, .ease = 0.2}}, {3.9, "dazed", {.amount = 0.5}}, {4.3, "calm", {.look = V2{0.5, 0}}}};
  f["Cuff"] = {{0, "stern", {.look = DOWN, .dart = 0}}, {{"reach", -0.1}, "focus", {.look = DOWN, .dart = 0}}, {1.8, "stern", {.look = V2{0, 0.1}}}, {2.6, "calm"}};
  f["Cuffed"] = {{0, "sad", {.amount = 0.6, .look = DOWN}}, {0.8, "wary", {.amount = 0.5, .look = V2{0.5, 0.2}}}, {2.2, "strain", {.amount = 0.5, .look = DOWN, .dart = 0}}, {4, "tired", {.amount = 0.6, .look = DOWN, .blink = true}}, {4.65, "doubt", {.amount = 0.5, .look = V2{-0.5, 0.1}}}};
  f["SearchBody"] = over(1, {{0, "focus", {.look = DOWN, .dart = 0}}, {0.56, "ooh", {.amount = 0.4, .look = DOWN}}, {0.68, "focus", {.look = V2{0, -0.3}}}, {0.88, "wary", {.look = V2{0.5, 0}}}});
  f["Dragged"] = over(2, {{0, "asleep"}, {1.1, "dazed", {.amount = 0.5}}, {1.9, "pain", {.amount = 0.35}}, {2.5, "asleep", {.amount = 0.9}}});
  f["Drag"] = over(4, {{0, "strain", {.amount = 0.8, .look = DOWN}}, {1, "effort", {.look = DOWN}}, {1.8, "puff"}, {2.5, "strain", {.look = DOWN}}, {3.4, "breath"}});
  f["BearStandard"] = {{0, "stern", {.look = V2{0, 0.1}}}, {1.25, "calm", {.look = V2{0.5, 0.1}}}, {2.65, "focus", {.look = V2{0, 0.2}, .blink = true}}, {3.85, "stern", {.look = V2{-0.5, 0.1}}}};
  f["WaveFlag"] = over(3, {{0, "grin", {.look = UP}}, {1.2, "effort", {.amount = 0.4}}, {2, "smile", {.look = V2{0.4, 0.3}}}});
  f["Toast"] = {{0, "smile", {.amount = 0.6}}, {0.6, "grin", {.look = V2{0, 0.2}, .talk = true}}, {1.6, "smile"}, {2.3, "calm"}};
  f["RollDice"] = {{0, "focus", {.look = HAND}}, {0.9, "effort", {.amount = 0.4, .look = DOWN}}, {{"launch", 0.1}, "curious", {.look = DOWN, .dart = 0}}, {1.9, "grin", {.look = DOWN}}, {2.3, "calm"}};
  f["Greet"] = {{0, "calm"}, {0.4, "kind", {.look = V2{0, -0.15}}}, {1.0, "peace", {.look = DOWN, .ease = 0.2}}, {2.0, "smile", {.amount = 0.6, .ease = 0.3}}};
  f["Kowtow"] = over(1, {{0, "calm", {.look = V2{0, -0.4}}}, {0.1, "worried", {.amount = 0.5, .look = DOWN, .dart = 0}}, {0.38, "peace", {.ease = 0.5}}, {0.7, "worried", {.amount = 0.4, .look = DOWN, .ease = 0.5}}});
  f["Knead"] = over(1, {{0, "focus", {.amount = 0.5, .look = DOWN, .dart = 0}}, {0.3, "effort", {.amount = 0.5, .look = DOWN, .dart = 0}}, {0.7, "calm", {.look = DOWN}}});
  f["ScrubFloor"] = over(1, {{0, "effort", {.amount = 0.5, .look = DOWN, .dart = 0}}, {0.45, "puff", {.amount = 0.6, .look = V2{-0.3, -0.8}}}, {0.6, "tired", {.amount = 0.5, .look = DOWN}}, {0.8, "effort", {.amount = 0.6, .look = DOWN, .dart = 0}}});
  f["CarryTray"] = {{0.75, "kind", {.amount = 0.6, .look = V2{0.6, 0}}}, {2.45, "focus", {.amount = 0.4, .look = V2{-0.3, -0.5}, .dart = 0}}, {3.85, "smile", {.amount = 0.4, .look = V2{-0.5, 0}}}, {5.5, "calm", {.blink = true}}};
  f["Announce"] = over(1, {{0, "cheer", {.amount = 0.6, .look = V2{0.5, 0.1}, .talk = true}}, {0.22, "proud", {.amount = 0.6, .look = V2{0.3, 0.2}, .talk = true}}, {0.5, "kind", {.amount = 0.6, .look = V2{-0.5, 0.1}, .talk = true}}, {0.72, "cheer", {.amount = 0.8, .look = V2{-0.3, 0.2}, .talk = true}}, {0.92, "smile", {.amount = 0.5, .look = V2{0, 0.1}}}});
  f["Weigh"] = {{0, "calm", {.look = HAND}}, {0.7, "focus", {.amount = 0.6, .look = V2{-0.3, -0.5}, .dart = 0}}, {{"reach", 0.1}, "curious", {.amount = 0.6, .look = V2{-0.3, -0.5}, .dart = 0}}, {3.0, "smug", {.amount = 0.5, .look = V2{-0.3, -0.4}}}, {3.8, "calm", {.look = V2{0, 0}}}};
  f["FanSelf"] = over(2, {{0, "breath", {.amount = 0.6, .look = V2{0.3, 0.4}, .ease = 0.3}}, {0.6, "bored", {.amount = 0.7, .look = V2{-0.4, 0.2}}}, {1.2, "puff", {.amount = 0.5, .look = V2{0, 0.5}, .ease = 0.2}}, {1.6, "peace", {.amount = 0.6, .ease = 0.3}}});
  f["Pet"] = {{0, "curious", {.amount = 0.6, .look = V2{-0.2, -0.6}}}, {0.5, "kind", {.look = DOWN}}, {{"reach", 0.2}, "smile", {.amount = 0.7, .look = DOWN, .dart = 0}}, {2.4, "cheer", {.amount = 0.5, .look = DOWN}}, {3.2, "kind", {.amount = 0.6, .look = V2{-0.2, -0.5}}}};
  f["Haggle"] = over(1, {{0, "curious", {.amount = 0.6, .look = V2{0.2, 0}, .talk = true}}, {0.25, "smug", {.amount = 0.5, .talk = true}}, {0.5, "disgust", {.amount = 0.6, .look = V2{-0.4, 0.2}, .dart = 0}}, {0.62, "shout", {.amount = 0.5, .talk = true, .ease = 0.1}}, {0.86, "kind", {.amount = 0.5, .look = V2{0.2, 0}, .talk = true}}});
  f["Preach"] = over(1, {{0, "kind", {.amount = 0.5, .look = V2{0, 0.1}}}, {0.14, "cheer", {.amount = 0.7, .look = V2{0, 0.5}, .talk = true}}, {0.3, "shout", {.amount = 0.5, .look = V2{0.3, 0.3}, .talk = true}}, {0.5, "stern", {.amount = 0.7, .look = V2{0.5, 0}, .talk = true}}, {0.66, "stern", {.amount = 0.6, .look = V2{-0.5, 0}, .talk = true}}, {0.84, "peace", {.amount = 0.8, .look = V2{0, -0.5}, .blink = true}}});
  f["Lecture"] = over(1, {{0, "focus", {.amount = 0.5, .look = V2{0.4, 0.1}, .talk = true}}, {0.2, "proud", {.amount = 0.5, .look = V2{-0.2, 0.1}, .talk = true}}, {0.42, "calm", {.look = V2{0, 0.3}}}, {0.52, "kind", {.amount = 0.6, .look = V2{-0.5, 0}, .talk = true}}, {0.84, "curious", {.amount = 0.5, .look = V2{0.3, 0.1}}}});
  f["Deal"] = over(3, {{0, "focus", {.amount = 0.5, .look = HAND, .dart = 0}}, {0.4, "calm", {.look = V2{0.6, -0.2}}}, {1.0, "focus", {.amount = 0.5, .look = HAND, .dart = 0}}, {1.4, "smug", {.amount = 0.4, .look = V2{0, -0.1}}}, {2.0, "focus", {.amount = 0.5, .look = HAND, .dart = 0}}, {2.4, "calm", {.look = V2{0.2, -0.2}}}});
  f["Grind"] = {{0, "focus", {.amount = 0.5, .look = DOWN, .dart = 0}}, {1.2, "effort", {.amount = 0.4, .look = DOWN, .dart = 0}}, {1.7, "calm", {.look = DOWN}}, {2.7, "effort", {.amount = 0.4, .look = DOWN, .dart = 0}}};
  f["PlayLute"] = {{0, "focus", {.amount = 0.5, .look = V2{0.6, -0.5}, .dart = 0}}, {0.8, "calm", {.look = V2{0.5, -0.4}}}, {1.6, "smile", {.amount = 0.6, .look = V2{-0.2, 0.1}}}, {2.4, "peace", {.amount = 0.6, .ease = 0.3}}, {3.1, "smile", {.amount = 0.4, .look = V2{0.2, 0.05}, .blink = true}}, {3.6, "focus", {.amount = 0.4, .look = V2{0.6, -0.5}}}};
  f["Fiddle"] = {{0, "focus", {.amount = 0.5, .look = V2{0.5, -0.5}, .dart = 0}}, {0.9, "peace", {.amount = 0.6, .ease = 0.3}}, {1.8, "smile", {.amount = 0.5, .look = V2{-0.3, 0.1}}}, {2.6, "focus", {.amount = 0.4, .look = V2{0.5, -0.4}, .blink = true}}};
  f["Smoke"] = {{0, "calm", {.look = V2{0.3, -0.1}}}, {0.9, "focus", {.amount = 0.4, .look = V2{0.2, -0.5}, .dart = 0}}, {1.6, "sip", {.amount = 0.6, .look = V2{0, 0.1}}}, {3.0, "peace", {.amount = 0.6, .ease = 0.4}}, {3.6, "breath", {.amount = 0.5, .look = V2{-0.2, 0.3}}}, {5.0, "calm", {.look = V2{-0.4, 0.1}, .blink = true}}};
  f["Conduct"] = over(2, {{0, "focus", {.amount = 0.6, .look = V2{0.3, 0.1}, .dart = 0}}, {0.5, "effort", {.amount = 0.3, .look = V2{-0.4, 0.1}}}, {1, "proud", {.amount = 0.5, .look = V2{0.4, 0.15}}}, {1.5, "peace", {.amount = 0.5, .ease = 0.3}}});
  f["PresentArms"] = {{0, "stern", {.look = V2{0, 0.05}, .dart = 0}}, {0.5, "focus", {.amount = 0.5, .look = V2{0, 0.15}, .dart = 0}}, {2.8, "stern", {.look = V2{0, 0.05}, .dart = 0, .blink = true}}};
  f["ReadMap"] = {{0, "focus", {.look = V2{0, -0.75}, .dart = 0}}, {0.8, "curious", {.look = V2{0.6, 0.2}}}, {2.3, "focus", {.look = V2{0, -0.75}, .dart = 0}}, {3.2, "smile", {.amount = 0.4, .look = V2{0, 0.1}}}, {5.4, "calm", {.look = V2{0.1, -0.6}, .blink = true}}};
  f["Drum"] = {{0, "smile", {.amount = 0.5, .look = V2{0.3, 0.1}}}, {0.9, "focus", {.amount = 0.5, .look = V2{0.5, -0.2}, .dart = 0}}, {1.7, "proud", {.amount = 0.5, .look = V2{-0.3, 0.1}}}, {2.5, "peace", {.amount = 0.6, .ease = 0.3}}};
  f["Photograph"] = {{0, "curious", {.amount = 0.6, .look = V2{0, 0.1}}}, {{"reach", -0.3}, "focus", {.look = V2{0, 0}, .dart = 0}}, {1.6, "breath", {.look = V2{0, 0}, .dart = 0, .ease = 0.15}}, {2.3, "smile", {.amount = 0.5, .look = V2{0, 0}}}, {3.3, "calm", {.look = V2{0, 0.1}}}};
  f["BlowWhistle"] = {{0, "stern", {.look = V2{0, 0.1}}}, {0.42, "breath", {.ease = 0.1}}, {0.7, "puff", {.look = V2{0, 0.1}, .dart = 0, .ease = 0.05}}, {1.5, "stern", {.look = V2{0, 0.1}, .ease = 0.15}}};
  f["BlowDart"] = {{0, "focus", {.look = V2{0, 0}}}, {0.8, "breath", {.look = V2{0, 0.05}, .dart = 0, .ease = 0.1}}, {{"launch", -0.04}, "puff", {.look = V2{0, 0.05}, .dart = 0, .ease = 0.04}}, {{"launch", 0.25}, "focus", FIXED}, {2, "calm"}};
  f["BlowHorn"] = {{0, "focus", {.amount = 0.5, .look = V2{-0.3, -0.4}}}, {0.9, "breath", {.ease = 0.15}}, {1.3, "puff", {.look = V2{0, 0.2}, .dart = 0, .ease = 0.08}}, {2.9, "breath", {.ease = 0.15}}, {3.4, "proud", {.amount = 0.6, .look = V2{0, 0.1}}}};
  f["PlayPipe"] = over(1, {{0, "puff", {.amount = 0.6, .look = V2{0, -0.4}, .dart = 0}}, {0.3, "peace", {.amount = 0.7, .ease = 0.3}}, {0.6, "puff", {.amount = 0.6, .look = V2{0.4, -0.1}}}, {0.85, "kind", {.amount = 0.5, .look = V2{-0.3, -0.3}}}});
  f["Sing"] = over(1, {{0, "calm", {.look = V2{0, 0.1}}}, {0.1, "cheer", {.amount = 0.7, .look = V2{0, 0.3}, .talk = true}}, {0.4, "kind", {.look = V2{0.3, 0}, .talk = true}}, {0.58, "cheer", {.amount = 0.9, .look = V2{0, 0.4}, .dart = 0, .talk = true}}, {0.8, "peace", {.amount = 0.7, .talk = true, .ease = 0.3}}, {0.93, "smile", {.amount = 0.5}}});
  f["Jeer"] = {{0, "angry", {.amount = 0.5}}, {0.35, "disgust", {.amount = 0.6}}, {0.72, "shout", {.ease = 0.06}}, {2.05, "smug", {.amount = 0.8}}, {2.5, "calm"}};
  f["PickFruit"] = {{0, "curious", {.look = V2{-0.3, 0.6}}}, {0.7, "focus", {.look = V2{-0.3, 0.8}, .dart = 0}}, {{"reach", 0.1}, "effort", {.amount = 0.4, .look = V2{-0.3, 0.8}, .dart = 0}}, {2.0, "smile", {.amount = 0.6, .look = V2{-0.3, -0.5}}}, {3.0, "calm"}};
  f["Feed"] = over(1, {{0, "calm", {.look = V2{0.3, -0.5}}}, {0.3, "kind", {.amount = 0.6, .look = V2{-0.5, -0.6}}}, {0.6, "smile", {.amount = 0.5, .look = V2{-0.6, -0.7}, .dart = 0.2}}});
  f["Bless"] = {{0, "calm"}, {0.8, "kind", {.look = V2{0, -0.2}, .talk = true}}, {2.9, "peace", {.ease = 0.4}}, {3.6, "calm"}};
  f["TieBoot"] = {{0, "calm", {.look = DOWN}}, {1.2, "focus", {.look = DOWN, .dart = 0}}, {2.2, "effort", {.amount = 0.5, .look = DOWN}}, {3.2, "calm", {.look = DOWN}}, {3.9, "calm"}};
  f["KickBall"] = {{0, "focus", {.look = DOWN}}, {{"strike", -0.12}, "effort", {.look = DOWN, .ease = 0.05}}, {{"strike", 0.12}, "ooh", {.amount = 0.6, .look = V2{0, 0.2}}}, {1.0, "smile", {.amount = 0.5}}};
  f["Squat"] = {{0.35, "curious", {.amount = 0.5, .look = V2{0.6, 0.1}}}, {1.7, "calm", {.look = V2{0.3, 0}}}, {2.5, "bored", {.amount = 0.5, .look = V2{0, -0.5}}}, {4.25, "curious", {.amount = 0.5, .look = V2{-0.6, 0}}}, {6.55, "calm", {.blink = true}}};
  f["Wash"] = {{0, "calm", {.look = V2{0, -0.6}}}, {0.9, "focus", {.amount = 0.5, .look = V2{0, -0.8}}}, {2.2, "asleep", {.amount = 0.9, .ease = 0.15}}, {2.8, "puff", {.amount = 0.6}}, {3.2, "asleep", {.amount = 0.9, .ease = 0.1}}, {4.1, "breath", {.ease = 0.2}}, {4.7, "calm", {.blink = true}}};
  f["Kneel"] = {{0, "calm", {.look = DOWN}}, {1.4, "peace", {.ease = 0.5}}, {2.85, "kind", {.amount = 0.6, .look = V2{0.1, 0.2}, .ease = 0.3}}, {4.9, "calm", {.look = DOWN, .blink = true}}, {5.8, "peace", {.ease = 0.4}}};
  f["Sleep"] = over(3, {{0, "asleep"}, {1.2, "peace", {.ease = 1}}, {2, "asleep", {.ease = 1}}, {2.6, "out", {.amount = 0.5, .ease = 0.8}}});
  // awake on its back: the eyes go about the ceiling and come back
  f["Lie"] = over(2, {{0, "calm"}, {0.35, "bored", {.amount = 0.5, .look = V2{0.4, 0.5}}}, {0.6, "calm", {.blink = true}}, {0.95, "peace", {.amount = 0.6, .ease = 0.6}}, {1.3, "curious", {.amount = 0.5, .look = V2{-0.5, 0.3}}}, {1.5, "calm"}, {1.8, "tired", {.amount = 0.5}}});
  f["SitGround"] = {{0.55, "curious", {.amount = 0.6, .look = V2{0.6, 0.2}}}, {1.8, "smile", {.amount = 0.5, .look = V2{0.3, 0.1}}}, {2.8, "calm", {.look = V2{0, -0.2}}}, {4.65, "curious", {.amount = 0.5, .look = V2{-0.5, 0.4}}}, {6.1, "tired", {.amount = 0.5}}, {7, "calm", {.blink = true}}};
  f["Lean"] = {{0, "bored"}, {0.45, "curious", {.amount = 0.5, .look = V2{0.7, 0}}}, {1.6, "smug", {.look = V2{0.4, 0}}}, {2.6, "bored", {.look = V2{0, -0.3}}}, {4.25, "smug", {.amount = 0.6, .look = V2{-0.6, 0}}}, {6.65, "calm", {.look = V2{0.1, -0.2}, .blink = true}}};
  f["ArmsCrossed"] = {{0.25, "stern", {.look = V2{-0.5, 0}}}, {1.5, "doubt", {.amount = 0.6, .look = V2{-0.2, 0}}}, {2.25, "smug", {.amount = 0.7, .look = V2{0.5, 0}}}, {4.55, "bored", {.look = V2{0, -0.4}, .blink = true}}, {6.1, "stern", {.amount = 0.7}}};
  f["HandsOnHips"] = {{0, "proud"}, {0.35, "smile", {.amount = 0.6, .look = V2{0.5, 0.1}}}, {2.65, "stern", {.amount = 0.7}}, {4.15, "proud", {.look = V2{-0.6, 0.1}}}, {5.4, "doubt", {.amount = 0.5, .look = V2{-0.3, 0}}}, {6.5, "calm", {.blink = true}}};
  f["Wait"] = {{0, "bored"}, {0.45, "doubt", {.amount = 0.6, .look = V2{0.7, 0.1}}}, {2, "bored", {.look = V2{0, 0.3}}}, {3.9, "stern", {.amount = 0.6, .look = V2{0.3, -0.8}, .dart = 0}}, {5.75, "puff", {.amount = 0.7, .ease = 0.2}}, {6.4, "tired", {.blink = true}}, {6.75, "doubt", {.amount = 0.6, .look = V2{-0.7, 0.1}}}};
  f["CheckWatch"] = {{0, "bored"}, {0.6, "focus", {.look = V2{-0.1, -0.75}, .dart = 0, .ease = 0.15}}, {1.3, "doubt", {.amount = 0.6, .look = V2{-0.1, -0.75}, .dart = 0}}, {2.3, "bored", {.ease = 0.25}}};
  f["Stretch"] = {{0, "tired"}, {0.5, "strain", {.amount = 0.7, .ease = 0.3}}, {1.5, "yawn", {.amount = 0.7, .ease = 0.3}}, {2.3, "peace", {.ease = 0.2}}, {2.9, "smile", {.amount = 0.7}}};
  f["Meditate"] = over(3, {{0, "peace", {.ease = 0.6}}, {1.1, "asleep", {.amount = 0.7, .ease = 1.2}}, {1.9, "peace", {.ease = 1.2}}, {2.6, "calm", {.amount = 0.5, .ease = 0.8}}});
  f["Stand"] = {{0, "neutral"}, {1.05, "curious", {.amount = 0.5, .look = V2{0.5, 0.1}}}, {2.2, "calm", {.look = V2{0.2, 0}}}, {3.5, "neutral", {.look = V2{0, -0.2}}}, {5.45, "calm", {.look = V2{-0.5, 0.1}}}, {6.6, "stern", {.amount = 0.4, .look = V2{-0.2, 0}}}, {7.9, "calm", {.blink = true}}};
  f["StandEasy"] = {{0.65, "calm", {.look = V2{-0.6, 0.1}}}, {2, "smile", {.amount = 0.5, .look = V2{-0.3, 0}}}, {3.05, "bored", {.amount = 0.5, .look = V2{0, -0.4}}}, {5.05, "curious", {.amount = 0.5, .look = V2{0.5, 0.2}}}, {7.45, "calm", {.blink = true}}};
  f["AtEase"] = {{1.05, "calm", {.look = V2{0.5, 0}}}, {2.4, "proud", {.amount = 0.5}}, {3.5, "stern", {.amount = 0.5}}, {5.05, "calm", {.look = V2{-0.5, 0}}}, {7, "stern", {.amount = 0.4, .blink = true}}};
  f["Captive"] = {{0, "sad", {.amount = 0.6, .look = DOWN}}, {0.55, "wary", {.amount = 0.6, .look = V2{-0.6, 0.2}}}, {1.9, "strain", {.amount = 0.5, .look = DOWN, .dart = 0}}, {3.8, "tired", {.amount = 0.6, .look = DOWN, .blink = true}}, {4.45, "wary", {.amount = 0.5, .look = V2{0.5, 0.1}}}};
  f["HandsClasped"] = {{0.85, "kind", {.amount = 0.6, .look = V2{0.4, 0}}}, {2.85, "calm", {.look = DOWN}}, {3.6, "proud", {.amount = 0.6}}, {4.45, "calm", {.look = V2{-0.4, 0.1}}}, {6.7, "kind", {.amount = 0.4, .blink = true}}};
}

void moving(Named<FaceRows>& f) {
  // ---- getting about on foot ----
  f["Walk"] = over(10, {{0, "calm"}, {2.5, "curious", {.amount = 0.6, .look = V2{0.8, 0.1}}}, {3.6, "calm"}, {5, "smile", {.amount = 0.6}}, {6.5, "calm"}, {7.6, "curious", {.amount = 0.6, .look = V2{-0.8, 0.15}}}, {8.5, "calm"}, {9.3, "whistle", {.amount = 0.6}}});
  f["Amble"] = over(6, {{0, "calm"}, {1.2, "curious", {.amount = 0.5, .look = V2{0.7, 0.1}}}, {2.2, "calm"}, {3.1, "smile", {.amount = 0.5, .look = V2{-0.5, 0.1}}}, {4.2, "calm", {.blink = true}}, {5.1, "curious", {.amount = 0.5, .look = V2{-0.7, 0.2}}}});
  f["Saunter"] = over(8, {{0, "calm"}, {1.6, "curious", {.amount = 0.6, .look = V2{0.8, 0.1}}}, {2.8, "calm"}, {4, "whistle", {.amount = 0.6}}, {5.4, "smile", {.amount = 0.6, .look = V2{-0.6, 0.1}}}, {6.8, "curious", {.amount = 0.4, .look = V2{-0.8, 0.05}}}});
  f["Stride"] = over(10, {{0, "focus", {.amount = 0.6}}, {2.5, "calm"}, {4, "stern", {.amount = 0.5}}, {5.5, "breath", {.amount = 0.6}}, {7, "focus", {.amount = 0.6, .look = V2{0.5, 0.05}}}, {8.4, "calm"}});
  f["Jog"] = over(8, {{0, "breath"}, {2, "puff", {.amount = 0.6}}, {3, "breath"}, {4.5, "focus"}, {5.5, "puff", {.amount = 0.6}}, {6.5, "smile", {.amount = 0.5}}});
  f["Run"] = over(8, {{0, "breath"}, {1.5, "effort", {.amount = 0.5}}, {2.5, "puff"}, {3.5, "breath"}, {4.5, "focus"}, {5.5, "puff"}, {6.5, "effort", {.amount = 0.6}}});
  f["Sprint"] = over(8, {{0, "effort"}, {2, "strain", {.amount = 0.8}}, {3, "puff"}, {4, "effort"}, {5.5, "shout", {.amount = 0.5}}, {6.3, "strain", {.amount = 0.7}}, {7.2, "puff"}});
  f["Dash"] = over(8, {{0, "effort", {.amount = 0.8}}, {1.5, "puff"}, {2.5, "focus"}, {4, "effort", {.amount = 0.7}}, {5, "breath"}, {6, "strain", {.amount = 0.6}}, {7, "puff"}});
  f["Bounding"] = over(6, {{0, "effort"}, {1.4, "focus"}, {2.5, "delight", {.amount = 0.6}}, {3.6, "effort"}, {4.6, "puff"}, {5.4, "focus"}});
  f["Soaring"] = over(6, {{0, "effort"}, {1.2, "delight", {.amount = 0.8}}, {2.4, "focus"}, {3.4, "effort"}, {4.4, "shout", {.amount = 0.6}}, {5.2, "delight", {.amount = 0.6}}});
  f["March"] = over(2, {{0, "stern", {.amount = 0.6, .dart = 0}}, {1, "focus", {.amount = 0.4, .dart = 0}}});
  f["Wade"] = over(2, {{0, "effort", {.amount = 0.4, .look = V2{0, -0.3}, .dart = 0}}, {0.6, "breath", {.amount = 0.4, .look = V2{0.2, -0.1}}}, {1.2, "doubt", {.amount = 0.4, .look = V2{-0.2, -0.5}, .blink = true}}});
  f["Balance"] = over(2, {{0, "focus", {.amount = 0.7, .look = V2{0, -0.8}, .dart = 0}}, {0.7, "ooh", {.amount = 0.4, .look = V2{0, -0.8}, .dart = 0}}, {0.95, "focus", {.amount = 0.6, .look = V2{0, -0.75}, .dart = 0}}, {1.5, "smile", {.amount = 0.3, .look = V2{0, -0.7}, .blink = true}}});
  f["Stroll"] = over(2, {{0, "calm", {.look = V2{0.7, 0.05}}}, {0.4, "curious", {.amount = 0.5, .look = V2{0.8, 0.15}}}, {0.75, "smile", {.amount = 0.4}}, {1.06, "calm", {.look = V2{-0.7, 0.05}}}, {1.44, "whistle", {.amount = 0.5, .look = V2{-0.5, 0.2}}}, {1.75, "calm", {.blink = true}}});
  f["Sneak"] = over(4, {{0, "wary", {.look = V2{0.8, 0}, .dart = 2}}, {1, "wary", {.look = V2{-0.8, 0}, .dart = 2}}, {1.9, "focus", FIXED}, {2.6, "fear", {.amount = 0.45, .look = V2{0.6, 0.2}}}, {3, "wary", {.look = V2{0.5, -0.4}}}, {3.6, "focus"}});
  f["Push"] = over(4, {{0, "effort"}, {1, "strain"}, {2, "puff"}, {2.6, "effort"}, {3.4, "strain", {.amount = 0.8}}});
  f["Pull"] = over(4, {{0, "strain", {.amount = 0.8}}, {1, "effort"}, {1.8, "puff"}, {2.5, "strain"}, {3.4, "breath"}});
  f["Barrow"] = over(6, {{0, "effort", {.amount = 0.4}}, {1.4, "focus", {.look = V2{0, -0.3}}}, {2.6, "puff", {.amount = 0.5}}, {3.6, "focus"}, {4.7, "effort", {.amount = 0.5, .look = V2{0, -0.4}}}, {5.5, "breath"}});
  f["Carry"] = over(6, {{0, "effort", {.amount = 0.5}}, {1.5, "puff", {.amount = 0.7}}, {2.5, "focus"}, {3.5, "effort", {.amount = 0.6}}, {4.6, "breath"}, {5.4, "focus", {.look = DOWN}}});
  f["WalkBack"] = over(5, {{0, "wary", FIXED}, {1.5, "focus"}, {2.4, "wary", {.look = V2{0.6, -0.3}}}, {3, "worried", {.amount = 0.6}}, {4, "wary", {.look = V2{-0.6, -0.3}}}, {4.5, "focus"}});
  f["StrafeLeft"] = over(6, {{0, "focus", FIXED}, {1.5, "wary", {.look = V2{0.8, 0}}}, {2.3, "focus", FIXED}, {4, "stern", {.look = V2{0.5, 0}}}, {5, "focus"}});
  f["StrafeRight"] = over(6, {{0, "focus", FIXED}, {1.5, "wary", {.look = V2{-0.8, 0}}}, {2.3, "focus", FIXED}, {4, "stern", {.look = V2{-0.5, 0}}}, {5, "focus"}});
  // whoever is faced is kept in sight, whichever way it goes
  for (const auto& [name, def] : FACING()) {
    if (*def.speed < 2) f[name] = over(5, {{0, "focus", FIXED}, {3.2, "wary", FIXED}});
    else if (*def.speed < 5) f[name] = over(7, {{0, "focus", FIXED}, {4.4, "stern", {.amount = 0.7}}});
    else f[name] = over(8, {{0, "effort", FIXED}, {5, "stern", {.amount = 0.8}}});
  }
  // the eyes are round before the body is
  f["TurnLeft"] = {{0, "calm", {.look = V2{1, 0}}}, {0.35, "curious", {.amount = 0.5, .look = V2{0.6, 0}, .blink = true}}, {0.62, "calm"}};
  f["TurnRight"] = {{0, "calm", {.look = V2{-1, 0}}}, {0.35, "curious", {.amount = 0.5, .look = V2{-0.6, 0}, .blink = true}}, {0.62, "calm"}};
  // the right leg is the bad one: it hurts as the weight comes onto it
  f["Limp"] = {{0, "pain", {.amount = 0.5, .ease = 0.15}}, {0.4, "effort", {.amount = 0.5}}, {{"step", -0.06, 1}, "wince", {.amount = 0.8, .ease = 0.05}}, {{"step", 0.3, 1}, "pain", {.amount = 0.7}}};
  f["Shamble"] = over(3, {{0, "dazed", {.look = V2{0.2, -0.2}, .dart = 0}}, {1.2, "out", {.amount = 0.4, .ease = 0.4}}, {1.8, "dazed", {.look = V2{-0.4, 0.1}, .dart = 0}}, {2.5, "tired"}});

  // ---- over and through things ----
  f["Jump"] = {{0, "focus", {.look = V2{0, 0.3}}}, {{"leap", -0.16}, "effort", {.ease = 0.05}}, {{"leap", 0.08}, "ooh", {.amount = 0.7}}, {{"land", -0.03}, "wince", {.amount = 0.6, .look = DOWN, .ease = 0.03}}, {{"land", 0.28}, "breath"}, {1.6, "calm"}};
  f["JumpHigh"] = {{0, "focus", {.look = V2{0, 0.3}}}, {{"leap", -0.16}, "effort", {.ease = 0.05}}, {{"leap", 0.08}, "ooh", {.amount = 0.7}}, {{"land", -0.03}, "wince", {.amount = 0.6, .look = DOWN, .ease = 0.03}}, {{"land", 0.28}, "breath"}, {1.6, "calm"}};
  f["Hop"] = {{0, "calm"}, {{"leap", -0.12}, "effort", {.amount = 0.6, .look = V2{0, -0.4}}}, {{"leap", 0.06}, "grin", {.amount = 0.6}}, {{"land", -0.02}, "effort", {.amount = 0.4}}, {{"land", 0.22}, "calm"}};
  f["HopHigh"] = {{0, "focus", {.look = V2{0, 0.3}}}, {{"leap", -0.14}, "effort", {.amount = 0.9}}, {{"leap", 0.1}, "delight", {.amount = 0.8, .look = V2{0, 0.2}}}, {{"land", -0.12}, "focus", {.look = V2{0, -0.5}}}, {{"land", 0.02}, "wince", {.amount = 0.4, .ease = 0.04}}, {{"land", 0.3}, "breath"}};
  f["Leap"] = {{0, "effort", {.look = V2{0, -0.2}}}, {{"leap", 0.03}, "shout", {.amount = 0.7, .ease = 0.05}}, {{"land", -0.03}, "wince", {.amount = 0.5, .ease = 0.03}}, {{"land", 0.18}, "breath"}};
  f["LeapHigh"] = {{0, "focus", {.look = V2{0, 0.2}}}, {{"leap", -0.04}, "strain", {.amount = 0.8, .ease = 0.05}}, {{"leap", 0.14}, "shout", {.amount = 0.7}}, {{"land", -0.14}, "focus", {.look = V2{0, -0.5}}}, {{"land", 0.01}, "wince", {.amount = 0.6, .ease = 0.03}}, {{"land", 0.24}, "puff"}};
  f["Bound"] = {{0, "strain", {.amount = 0.8}}, {{"leap", 0.03}, "shout", {.ease = 0.05}}, {{"land", -0.03}, "effort", {.ease = 0.03}}, {{"land", 0.16}, "puff"}};
  f["Soar"] = {{0, "strain", {.amount = 0.8}}, {{"leap", 0.03}, "grin", {.ease = 0.05}}, {{"land", -0.03}, "effort", {.ease = 0.03}}, {{"land", 0.16}, "puff"}};
  f["BoundHigh"] = {{0, "strain", {.amount = 0.9}}, {{"leap", 0.06}, "shout", {.ease = 0.05}}, {{"land", -0.16}, "focus", {.look = V2{0, -0.5}}}, {{"land", 0.01}, "strain", {.amount = 0.8, .ease = 0.03}}, {{"land", 0.2}, "puff"}};
  f["SoarHigh"] = {{0, "strain", {.amount = 0.9}}, {{"leap", 0.06}, "shout", {.ease = 0.05}}, {{"land", -0.16}, "focus", {.look = V2{0, -0.5}}}, {{"land", 0.01}, "strain", {.amount = 0.8, .ease = 0.03}}, {{"land", 0.2}, "puff"}};
  f["Climb"] = over(4, {{0, "effort", {.amount = 0.6, .look = UP}}, {1, "puff", {.look = V2{0, 0.6}}}, {1.8, "effort", {.look = UP}}, {2.6, "strain", {.amount = 0.6, .look = V2{0, 0.7}}}, {3.2, "worried", {.look = V2{0.2, -1}}}, {3.6, "focus", {.look = UP}}});
  f["Fall"] = over(3, {{0, "shock", {.look = DOWN}}, {1, "fear", {.dart = 3}}, {1.8, "shout", {.look = DOWN}}, {2.5, "fear"}});
  f["Dodge"] = {{0, "surprise", {.amount = 0.7, .ease = 0.03}}, {0.28, "focus", FIXED}, {0.7, "wary"}};
  // out of the way of a blow: startled into it, the eyes back on whoever struck before the feet are down
  for (const char* name : {"DodgeBack", "DodgeLeft", "DodgeRight", "DodgeBackLeft", "DodgeBackRight", "DodgeAheadLeft", "DodgeAheadRight"})
    f[name] = {{0, "surprise", {.amount = 0.7, .ease = 0.03}}, {0.14, "focus", FIXED}, {{"land", -0.03}, "effort", {.amount = 0.8, .ease = 0.04}}, {0.82, "wary", FIXED}};
  f["DodgeRoll"] = {{0, "focus", {.look = DOWN, .ease = 0.03}}, {0.1, "wince", {.amount = 0.8, .ease = 0.04}}, {0.46, "effort", {.amount = 0.7, .ease = 0.05}}, {0.84, "wary", FIXED}};
  f["Land"] = {{0, "focus", {.look = DOWN}}, {{"land", -0.03}, "wince", {.amount = 0.7, .ease = 0.03}}, {0.42, "breath"}, {0.68, "calm"}};
  f["Roll"] = {{0, "focus", {.look = DOWN}}, {0.15, "wince", {.amount = 0.8, .ease = 0.04}}, {0.72, "effort", {.amount = 0.6}}, {0.95, "focus"}};
  f["Slide"] = {{0, "effort", {.amount = 0.7}}, {0.25, "wince", {.amount = 0.5}}, {0.6, "focus", FIXED}, {1.1, "effort", {.amount = 0.6}}};
  f["Crawl"] = over(3, {{0, "effort", {.amount = 0.6}}, {1, "wary", {.look = V2{0, 0.5}}}, {1.6, "puff"}, {2.3, "focus", {.look = V2{0, 0.3}}}});
  // a breath to each stroke
  f["Swim"] = {{0, "puff"}, {0.5, "breath", {.ease = 0.05}}, {0.85, "focus"}};
  f["Tread"] = over(3, {{0.8, "puff"}, {1.4, "wary", {.look = V2{0.8, 0}}}, {1.8, "wary", {.look = V2{-0.8, 0}}}, {2.3, "breath"}});
  f["Hang"] = over(2, {{0, "strain", {.amount = 0.7, .look = UP}}, {0.5, "worried", {.look = V2{0.2, -1}}}, {0.85, "effort", {.look = UP}}, {1.4, "puff"}, {1.7, "strain", {.look = UP}}});
  f["Mantle"] = {{0, "effort", {.look = UP}}, {0.4, "strain", {.ease = 0.1}}, {1, "effort", {.amount = 0.6}}, {1.4, "breath"}};
  f["ClimbUp"] = {{0, "focus", {.look = V2{0, 0.9}}}, {{"leap", -0.1}, "strain", {.look = UP, .ease = 0.05}}, {{"land", 0}, "effort", {.amount = 0.6}}, {1.2, "breath"}};
  f["Vault"] = {{0, "focus", {.look = V2{0, -0.4}}}, {{"leap", 0}, "effort", {.ease = 0.04}}, {{"reach", 0.12}, "grin", {.amount = 0.6}}, {{"land", -0.02}, "effort", {.amount = 0.5}}};
  f["Flip"] = {{0, "focus"}, {{"leap", -0.16}, "effort", {.ease = 0.05}}, {{"leap", 0.1}, "shout", {.amount = 0.6}}, {{"land", -0.03}, "effort", {.amount = 0.7, .ease = 0.03}}, {{"land", 0.25}, "proud"}, {1.45, "grin", {.amount = 0.7}}};
  f["Fly"] = over(3, {{0, "proud", {.look = V2{0, -0.3}}}, {0.8, "grin"}, {1.5, "focus", {.look = V2{0.5, -0.5}}}, {2, "smile"}, {2.6, "cheer", {.amount = 0.5}}});
}

void telling(Named<FaceRows>& f) {
  // ---- talk ----
  f["Wave"] = over(2, {{0, "smile"}, {0.5, "grin"}, {1.1, "smile", {.talk = true}}, {1.6, "laugh", {.amount = 0.5}}});
  f["Bow"] = {{0, "calm"}, {0.55, "peace", {.look = DOWN, .ease = 0.2}}, {1.9, "calm", {.ease = 0.2}}, {2.5, "smile", {.amount = 0.6}}};
  f["Talk"] = over(3, {{0, "calm", {.talk = true}}, {0.5, "curious", {.talk = true}}, {0.9, "smile", {.talk = true}}, {1.4, "doubt", {.amount = 0.5, .look = V2{0.4, 0.4}}}, {1.7, "calm", {.talk = true}}, {2.1, "stern", {.amount = 0.6, .talk = true}}, {2.55, "grin", {.amount = 0.6, .talk = true}}});
  f["TalkLow"] = over(3, {{0.45, "kind", {.amount = 0.7, .talk = true}}, {0.95, "curious", {.amount = 0.7, .talk = true}}, {1.35, "calm", {.amount = 0.6, .look = V2{-0.4, -0.3}}}, {1.6, "calm", {.talk = true}}, {2.05, "smile", {.amount = 0.6, .talk = true}}, {2.5, "doubt", {.amount = 0.5, .talk = true}}, {2.8, "calm", {.talk = true}}});
  f["TalkClasped"] = over(2, {{0, "calm", {.talk = true}}, {0.08, "curious", {.amount = 0.7, .talk = true, .ease = 0.15}}, {0.42, "calm", {.amount = 0.6, .look = DOWN}}, {0.54, "kind", {.amount = 0.7, .talk = true}}, {0.85, "calm", {.talk = true}}, {1.07, "stern", {.amount = 0.5, .talk = true}}, {1.45, "calm", {.look = V2{0.4, 0.3}}}, {1.56, "smile", {.amount = 0.6, .talk = true}}});
  // the face follows what is said a moment before the head nods to it
  f["Listen"] = over(2, {{0.1, "curious", {.amount = 0.6, .dart = 0}}, {0.3, "calm", {.blink = true}}, {0.55, "kind", {.amount = 0.6}}, {0.78, "calm", {.look = V2{0.3, -0.3}}}, {0.88, "calm", FIXED}, {1.1, "doubt", {.amount = 0.5, .dart = 0}}, {1.4, "curious", {.amount = 0.5}}, {1.55, "smile", {.amount = 0.5, .blink = true}}, {1.8, "calm", FIXED}});
  f["Nod"] = {{0, "calm"}, {0.25, "smile", {.amount = 0.5, .blink = true}}, {1.1, "calm"}};
  f["ShakeHead"] = {{0, "stern", {.amount = 0.6}}, {0.3, "bored", {.blink = true}}, {0.9, "doubt", {.amount = 0.5}}, {1.35, "stern", {.amount = 0.5}}};
  f["Shrug"] = {{0, "neutral"}, {0.3, "doubt", {.ease = 0.1}}, {1.35, "calm"}};
  f["Point"] = {{0, "focus", FIXED}, {0.45, "ooh", {.amount = 0.6, .dart = 0}}, {1, "stern", {.amount = 0.6, .talk = true}}, {1.6, "calm"}};
  f["Clap"] = over(5, {{0, "smile"}, {1.5, "grin"}, {3, "laugh", {.amount = 0.6}}, {4, "cheer", {.amount = 0.6}}, {4.6, "grin"}});
  f["Salute"] = {{0, "stern", FIXED}, {0.5, "focus", {.amount = 0.6, .dart = 0}}, {1.3, "proud", FIXED}, {1.7, "calm"}};
  f["ThumbsUp"] = {{0, "smile"}, {0.4, "grin"}, {1.5, "smile", {.amount = 0.6}}};
  f["Beckon"] = {{0, "curious"}, {0.4, "smile", {.talk = true}}, {1.3, "grin", {.amount = 0.5}}, {1.8, "calm"}};
  f["Halt"] = {{0, "stern"}, {0.25, "shout", {.amount = 0.8, .ease = 0.05}}, {0.8, "stern", FIXED}, {1.5, "wary"}};
  f["Handshake"] = {{0, "smile", {.amount = 0.6}}, {{"reach", -0.05}, "grin", {.amount = 0.7, .look = V2{-0.2, -0.5}}}, {1, "smile", {.talk = true}}, {{"release", 0.1}, "calm"}};
  f["HighFive"] = {{0, "grin", {.look = V2{-0.3, 0.5}}}, {{"reach", -0.06}, "laugh", {.amount = 0.8, .ease = 0.04}}, {1.05, "grin"}};
  // says a thing, then listens
  f["Phone"] = over(3, {{0, "calm", {.look = V2{0.5, 0.2}, .talk = true}}, {0.5, "curious", {.look = V2{0.3, 0.5}}}, {1, "smile", {.talk = true}}, {1.5, "worried", {.look = V2{0, -0.4}}}, {2, "stern", {.talk = true}}, {2.45, "laugh", {.amount = 0.5}}, {2.75, "calm", {.talk = true}}});
  f["Argue"] = over(2, {{0, "angry", {.talk = true}}, {0.4, "shout", {.talk = true}}, {0.75, "disgust", {.amount = 0.7}}, {1.05, "angry", {.talk = true}}, {1.45, "rage", {.amount = 0.7, .talk = true}}, {1.8, "stern"}});
  f["Comfort"] = {{0, "worried"}, {{"reach", -0.1}, "kind", {.look = V2{0, -0.3}, .ease = 0.2}}, {1.3, "kind", {.talk = true}}, {{"release", 0.2}, "calm"}};
  f["Hug"] = {{0, "smile"}, {{"reach", -0.1}, "peace", {.ease = 0.2}}, {{"release", -0.05}, "smile"}, {2.9, "calm"}};

  // ---- feelings ----
  f["Dance"] = over(4, {{0, "grin"}, {0.8, "laugh", {.amount = 0.6}}, {1.4, "whistle"}, {2, "smile", {.look = V2{0.6, 0}}}, {2.5, "ooh", {.amount = 0.6}}, {3, "grin", {.look = V2{-0.6, 0}}}, {3.6, "cheer", {.amount = 0.6}}});
  f["Cheer"] = {{{"leap", -0.06}, "cheer", {.ease = 0.05}}, {{"land", 0.06}, "grin"}};
  // eyes up and away; then it comes to them
  f["Think"] = {{0.3, "doubt", {.amount = 0.6, .look = V2{0.6, 0.7}}}, {2.25, "focus", {.look = V2{0, -0.5}}}, {3.75, "curious", {.look = V2{0.7, 0.8}}}, {4.6, "ooh", {.amount = 0.5, .look = V2{0.5, 0.6}}}, {5.45, "smile", {.amount = 0.5, .look = V2{0.3, 0.3}}}, {6.4, "calm", {.look = V2{0.4, 0.4}, .blink = true}}};
  // the eyes are at each side before the head is
  f["LookAround"] = {{1.1, "curious", {.look = V2{0.5, 0.2}}}, {2.25, "focus", {.look = V2{-0.8, 0}, .blink = true}}, {3.6, "wary", {.look = V2{-0.5, 0.2}}}, {4.75, "focus", {.look = V2{0.8, 0}, .blink = true}}};
  f["Laugh"] = {{0, "laugh"}, {1.7, "grin"}, {2.15, "laugh"}, {3.7, "cheer", {.amount = 0.6}}, {4.25, "smile", {.amount = 0.8}}};
  f["Sad"] = {{0, "sad", {.look = DOWN}}, {1.05, "tired", {.look = V2{0.3, -0.6}}}, {2.85, "sad", {.look = V2{0, -0.9}}}, {3.4, "cry", {.amount = 0.45, .ease = 0.3}}, {4.6, "breath", {.amount = 0.6, .look = DOWN, .blink = true}}};
  // the stamp
  f["Angry"] = {{0, "angry"}, {{"step", -0.09}, "rage", {.ease = 0.05}}, {0.7, "angry"}, {1.1, "disgust", {.amount = 0.6}}};
  f["Startled"] = {{0, "shock", {.ease = 0.02}}, {0.5, "surprise"}, {0.95, "wary", {.dart = 2}}};
  f["Cry"] = {{0.1, "cry"}, {1.35, "sad", {.look = DOWN}}, {1.7, "cry", {.amount = 0.9}}, {2.75, "pain", {.amount = 0.5}}, {3.3, "sad", {.amount = 0.8, .look = DOWN}}, {3.65, "cry", {.amount = 0.7}}, {4.1, "sad"}};
  f["Facepalm"] = {{0, "bored"}, {0.4, "tired", {.ease = 0.1}}, {0.7, "wince", {.amount = 0.5, .ease = 0.15}}, {1.8, "bored"}, {2.15, "doubt", {.amount = 0.5}}};
  f["Yawn"] = {{0, "tired"}, {0.6, "yawn", {.ease = 0.3}}, {2, "tired", {.ease = 0.2}}, {2.6, "bored"}};
  f["Scared"] = {{0, "fear", {.dart = 3}}, {0.85, "shock", {.amount = 0.5, .look = V2{0.6, 0.3}}}, {2.05, "shock", {.look = V2{0.4, 0.2}, .ease = 0.05}}, {2.4, "cry", {.amount = 0.4}}, {3.3, "fear", {.amount = 0.8, .dart = 3}}};
  f["Shiver"] = {{0, "cold"}, {1.5, "puff", {.amount = 0.6}}, {2.55, "cold", {.look = V2{0.3, 0}}}, {3.7, "wince", {.amount = 0.4}}};
  f["Tired"] = over(2, {{0, "tired"}, {0.5, "puff"}, {0.9, "tired", {.look = V2{0, -0.7}}}, {1.5, "breath"}});
  f["Flex"] = {{0, "proud"}, {0.5, "effort", {.amount = 0.8, .ease = 0.15}}, {1.6, "smug"}, {2.2, "grin", {.amount = 0.6}}};
  f["Taunt"] = {{0, "smug"}, {0.5, "grin", {.talk = true}}, {1.3, "laugh", {.amount = 0.7}}, {1.8, "smug"}};
  f["Defeat"] = {{0, "shock", {.amount = 0.5}}, {0.5, "sad", {.look = DOWN, .ease = 0.3}}, {1.8, "cry", {.amount = 0.5, .look = DOWN, .ease = 0.4}}};
  f["HandsUp"] = {{0, "surprise", {.amount = 0.7}}, {0.6, "fear", {.amount = 0.6, .dart = 0}}, {1.8, "wary", {.dart = 2}}, {2.7, "worried"}};
}

void handling(Named<FaceRows>& f) {
  // ---- things handled ----
  f["PickUp"] = {{0, "calm", {.look = DOWN}}, {{"reach", -0.2}, "focus", {.amount = 0.6, .look = V2{0, -1}}}, {{"reach", 0.3}, "calm", {.look = V2{0, -0.4}}}, {1.6, "smile", {.amount = 0.5}}};
  f["Lift"] = {{0, "focus", {.look = V2{0, -0.9}}}, {{"reach", 0}, "strain", {.ease = 0.1}}, {1.1, "effort", {.amount = 0.6}}};
  f["BowDeep"] = {{0, "calm"}, {0.5, "peace", {.look = DOWN, .ease = 0.2}}, {2.3, "calm", {.ease = 0.3}}};
  f["FistSalute"] = {{0, "calm"}, {0.3, "stern", {.look = V2{0, 0.1}, .dart = 0}}, {0.55, "proud", {.amount = 0.7, .look = V2{0, 0.15}, .dart = 0}}, {1.6, "stern", {.amount = 0.6}}, {2.2, "calm"}};
  f["CountFingers"] = {{0, "curious", {.amount = 0.5, .look = V2{-0.3, -0.6}}}, {0.6, "focus", {.amount = 0.6, .look = V2{-0.2, -0.7}, .dart = 0, .talk = true}}, {1.9, "doubt", {.amount = 0.5, .look = V2{-0.2, -0.7}, .talk = true}}, {2.8, "focus", {.amount = 0.5, .look = V2{-0.2, -0.7}}}, {3.2, "smile", {.amount = 0.6, .look = V2{0, 0.1}}}, {4.1, "calm"}};
  f["HandOnHeart"] = {{0, "calm"}, {0.4, "smile", {.amount = 0.5}}, {1.0, "peace", {.look = DOWN, .ease = 0.2}}, {2.0, "smile", {.amount = 0.6}}, {2.7, "calm"}};
  f["Peek"] = {{0, "wary", {.look = V2{-0.5, 0}, .dart = 0}}, {1.0, "focus", {.look = V2{-0.8, 0}, .dart = 0}}, {1.7, "wary", {.look = V2{-0.9, 0.05}, .dart = 0.1}}, {2.6, "focus", {.look = V2{-0.2, 0}, .blink = true}}, {3.3, "calm"}};
  f["OpenDoor"] = {{0, "calm", {.look = V2{-0.2, -0.5}, .dart = 0}}, {{"reach", 0.1}, "focus", {.amount = 0.4, .look = V2{-0.1, -0.2}, .dart = 0}}, {1.3, "curious", {.look = V2{0, 0.1}}}, {{"release", 0.2}, "calm"}};
  f["Knock"] = {{0, "calm"}, {0.4, "focus", {.amount = 0.5}}, {1.3, "curious", {.look = V2{0.4, 0.1}}}, {1.95, "calm"}};
  f["Swipe"] = {{0, "calm"}, {{"reach", -0.1}, "focus", {.look = V2{-0.2, -0.25}, .dart = 0}}, {{"release", -0.25}, "wary", {.amount = 0.4, .look = V2{-0.2, -0.1}, .dart = 0}}, {{"release", 0.1}, "calm"}};
  f["PressButton"] = {{0, "focus", {.amount = 0.4}}, {{"reach", -0.05}, "focus", {.look = V2{-0.2, -0.2}, .dart = 0}}, {{"release", 0.1}, "calm"}};
  f["PullLever"] = {{0, "focus", {.amount = 0.5, .look = V2{-0.2, 0.4}}}, {{"strike", -0.4}, "strain", {.ease = 0.1}}, {{"strike", 0.25}, "focus", {.amount = 0.5}}, {{"release", 0.05}, "calm"}};
  f["WarmHands"] = over(1, {{0, "calm", {.look = V2{0, -0.5}}}, {0.45, "smile", {.amount = 0.4, .look = V2{0, -0.5}}}, {0.6, "strain", {.amount = 0.3}}, {0.85, "calm", {.look = V2{0.3, -0.4}}}});
  f["Whistle"] = {{0, "calm"}, {0.4, "focus", {.amount = 0.6}}, {0.78, "strain", {.amount = 0.5, .ease = 0.06}}, {1.7, "smile", {.amount = 0.4}}, {2.2, "calm"}};
  f["Attention"] = over(1, {{0, "stern", {.amount = 0.6, .dart = 0}}, {0.5, "calm", {.dart = 0}}});
  f["Sneeze"] = {{0, "calm"}, {0.3, "doubt", {.amount = 0.7}}, {0.8, "strain", {.amount = 0.6}}, {1.12, "shout", {.ease = 0.03}}, {1.45, "bored", {.amount = 0.5}}, {2.2, "calm"}};
  f["Cough"] = {{0, "calm"}, {0.4, "strain", {.amount = 0.7, .ease = 0.06}}, {1.9, "doubt", {.amount = 0.4}}, {2.4, "calm"}};
  f["Shout"] = {{0, "calm"}, {0.3, "focus", {.amount = 0.6}}, {0.8, "shout", {.ease = 0.06}}, {1.85, "strain", {.amount = 0.3}}, {2.3, "calm"}};
  f["Whisper"] = {{0, "wary", {.look = V2{0.7, 0}}}, {0.55, "focus", {.look = V2{-0.7, 0}}}, {1.1, "smile", {.amount = 0.4, .look = V2{-0.8, 0}}}, {2.7, "calm"}};
  f["Count"] = {{0, "calm"}, {0.4, "focus", {.look = V2{0.3, -0.1}}}, {1.5, "doubt", {.amount = 0.4, .look = V2{-0.1, -0.1}}}, {2.5, "focus", {.look = V2{-0.3, -0.1}}}, {3.0, "smile", {.amount = 0.5}}};
  f["Curtsy"] = {{0, "calm"}, {0.5, "smile", {.amount = 0.5}}, {1.1, "calm", {.look = V2{0, -0.6}}}, {2.2, "smile", {.amount = 0.7}}};
  f["TellBeads"] = over(6, {{0, "calm", {.look = V2{0, -0.7}, .dart = 0}}, {1.5, "focus", {.amount = 0.3, .look = V2{0, -0.7}, .dart = 0}}, {3, "calm", {.look = V2{0.1, -0.6}, .blink = true}}, {4.5, "kind", {.amount = 0.4, .look = V2{0, -0.7}, .dart = 0}}});
  f["Pray"] = over(1, {{0, "calm", {.look = V2{0, -0.7}, .dart = 0}}, {0.5, "focus", {.amount = 0.3, .look = V2{0, -0.7}, .dart = 0}}});
  f["Interact"] = {{0, "focus", {.amount = 0.5}}, {{"reach", -0.05}, "focus", {.look = V2{-0.2, -0.3}, .dart = 0}}, {{"release", 0.1}, "calm"}};
  f["ShowPapers"] = {{0, "neutral"}, {{"reach", -0.3}, "stern", {.amount = 0.6, .look = V2{0, 0.05}, .dart = 0}}, {{"reach", 0.5}, "bored", {.amount = 0.5, .look = V2{0, 0.05}}}, {2.4, "calm", {.look = V2{-0.3, -0.4}, .blink = true}}};
  f["Give"] = {{0, "smile", {.amount = 0.6}}, {{"release", -0.45}, "smile", {.look = V2{-0.3, -0.5}, .talk = true}}, {{"release", 0.2}, "kind"}};
  f["Take"] = {{0, "curious"}, {{"reach", -0.05}, "smile", {.look = V2{-0.3, -0.5}}}, {1.3, "grin", {.amount = 0.5, .look = HAND}}, {1.7, "calm"}};
  f["Drink"] = {{0, "calm"}, {0.6, "sip", {.ease = 0.1}}, {1.9, "breath", {.amount = 0.8}}, {2.3, "smile", {.amount = 0.6}}};
  f["Swig"] = {{0, "calm", {.look = V2{-0.3, -0.5}, .dart = 0}}, {{"reach", -0.25}, "sip", {.ease = 0.1}}, {2.5, "breath"}, {3.0, "curious", {.amount = 0.6, .look = V2{-0.45, -0.7}, .dart = 0}}, {3.55, "smug", {.amount = 0.5}}};
  // watches it go
  f["Bat"] = {{0, "focus", FIXED}, {{"strike", -0.2}, "effort", {.ease = 0.04}}, {{"strike", 0.25}, "curious", {.look = V2{0, 0.4}, .dart = 0}}, {2.05, "calm"}};
  f["Throw"] = {{0, "focus", FIXED}, {{"launch", -0.15}, "effort", {.ease = 0.04}}, {{"launch", 0.2}, "curious", {.look = V2{0, 0.3}, .dart = 0}}, {1.1, "calm"}};
  // the mouth opens as the hand comes up to it
  f["Eat"] = {{0.5, "bite", {.look = HAND, .ease = 0.1}}, {0.95, "chew"}, {1.2, "neutral"}, {1.45, "chew"}, {1.7, "neutral"}, {1.95, "chew"}, {2.15, "smile", {.amount = 0.5, .look = HAND}}};
  f["Read"] = joined({lines(0, 1.5, {{"calm", -0.7}, {"curious", -0.78}, {"smile", -0.86}}), {{4.5, "calm", {.look = V2{0.4, -0.6}, .blink = true}}}});
  f["Type"] = over(5, {{0, "focus", {.look = V2{0, -0.3}, .dart = 0.5}}, {2, "focus", {.look = V2{0, -0.9}}}, {2.6, "focus", {.look = V2{0, -0.3}}}, {3.5, "doubt", {.amount = 0.6, .look = V2{0, -0.3}}}, {4.2, "smile", {.amount = 0.5, .look = V2{0, -0.3}}}});
  f["Catch"] = {{0, "focus", {.look = V2{0, 0.6}, .dart = 0}}, {{"reach", -0.08}, "effort", {.amount = 0.6}}, {{"reach", 0.2}, "grin", {.amount = 0.7, .look = DOWN}}, {1, "smile"}};
  f["Search"] = over(3, {{0, "focus", {.look = V2{0.3, -0.9}}}, {0.7, "curious", {.look = V2{-0.3, -0.9}}}, {1.3, "doubt", {.look = DOWN}}, {2, "ooh", {.amount = 0.6, .look = V2{0.2, -0.9}}}, {2.5, "focus", {.look = V2{-0.2, -0.9}}}});
  f["GlovesOff"] = {{0, "calm"}, {0.6, "focus", {.amount = 0.5, .look = V2{0, -0.8}}}, {2.15, "calm", {.look = V2{0, 0.1}}}, {2.8, "focus", {.amount = 0.5, .look = V2{0, -0.8}}}, {3.5, "smug", {.amount = 0.5}}, {4.3, "calm"}};
  // eyes on the road, and now and then on a mirror
  f["Drive"] = over(3, {{0, "focus", {.dart = 0.5}}, {0.7, "calm", {.look = V2{0.8, 0.3}}}, {0.9, "focus"}, {1.6, "calm", {.look = V2{-0.7, 0}}}, {1.8, "focus"}, {2.4, "whistle", {.amount = 0.7}}, {2.8, "calm"}});
  f["Ride"] = over(8, {{2.5, "grin"}, {4, "effort", {.amount = 0.5}}, {6, "shout", {.amount = 0.5}}, {6.6, "focus"}});
}

void working(Named<FaceRows>& f) {
  // ---- tools and work ----
  f["Chop"] = stroke("effort");
  f["ChopLog"] = stroke("effort");
  f["Mine"] = stroke("strain");
  f["Dig"] = {{{"strike", -0.1}, "effort", {.look = DOWN}}, {{"strike", 0.3}, "strain", {.amount = 0.7, .look = DOWN}}, {{"launch", 0.1}, "puff"}, {1.7, "focus", {.look = DOWN}}};
  f["Hammer"] = {{{"strike", -0.1}, "effort", {.amount = 0.6, .look = V2{0, -0.7}, .ease = 0.04}}, {{"strike", 0.01}, "effort", {.amount = 0.6, .look = V2{0, -0.7}, .blink = true}}, {{"strike", 0.14}, "focus", {.look = V2{0, -0.7}, .dart = 0}}};
  f["Chisel"] = {{{"strike", -0.1}, "effort", {.amount = 0.6, .look = V2{0, -0.7}, .ease = 0.04}}, {{"strike", 0.01}, "effort", {.amount = 0.6, .look = V2{0, -0.7}, .blink = true}}, {{"strike", 0.14}, "focus", {.look = V2{0, -0.7}, .dart = 0}}};
  f["Repair"] = over(2, {{0, "focus", {.look = DOWN}}, {0.5, "doubt", {.look = V2{0.3, -0.8}}}, {0.9, "effort", {.amount = 0.6, .look = DOWN}}, {1.3, "focus", {.look = DOWN}}, {1.7, "smile", {.amount = 0.5, .look = DOWN}}});
  // the eyes follow the spoon round, go to the rim for the knocks, and shut over the smell of it
  f["Stir"] = {{0, "calm", {.look = V2{0, -0.8}, .dart = 0.3}}, {1.2, "focus", {.amount = 0.5, .look = DOWN}}, {{"strike", -0.3}, "focus", {.look = V2{-0.4, -0.7}, .dart = 0}}, {{"strike", 0.02, 1}, "calm", {.look = V2{-0.4, -0.7}, .blink = true}}, {3.35, "peace", {.amount = 0.8, .ease = 0.2}}, {3.8, "smile", {.amount = 0.5, .look = DOWN}}};
  // eyes on the blade and the fingers, a blink as it is pushed aside, a breath, and on
  f["Slice"] = {{0, "focus", {.look = V2{0.1, -0.85}, .dart = 0}}, {{"strike", 0, 2}, "effort", {.amount = 0.35, .look = V2{0.1, -0.85}, .dart = 0}}, {{"strike", 0.2, 4}, "calm", {.look = V2{-0.3, -0.8}, .blink = true}}, {2.5, "breath", {.amount = 0.5, .look = V2{0.2, -0.8}}}, {2.9, "focus", {.look = V2{0.1, -0.85}}}};
  // nobody's favourite: the eyes on the dust, a puff as the stroke ends, and a look over what is still to do
  f["Hoe"] = over(2, {{0, "focus", {.look = V2{0, -0.8}, .dart = 0}}, {0.45, "effort", {.amount = 0.5, .look = V2{0, -0.85}, .dart = 0}}, {0.8, "breath", {.amount = 0.4, .look = V2{0.1, -0.7}}}, {1.3, "tired", {.amount = 0.4, .look = V2{0.4, -0.3}, .blink = true}}, {1.7, "focus", {.look = V2{0, -0.8}}}});
  f["Paddle"] = over(1, {{0, "effort", {.amount = 0.4, .look = V2{0.4, -0.5}, .dart = 0}}, {0.3, "effort", {.amount = 0.6, .look = V2{0.3, -0.4}, .dart = 0}}, {0.55, "breath", {.amount = 0.4, .look = V2{0, 0.1}}}, {0.8, "calm", {.look = V2{0.1, 0.15}, .blink = true}}});
  f["Paint"] = over(1, {{0, "focus", {.amount = 0.5, .look = V2{0.5, -0.8}, .dart = 0}}, {0.3, "calm", {.look = V2{-0.1, 0.1}}}, {0.5, "focus", {.amount = 0.6, .look = V2{-0.2, 0.5}, .dart = 0}}, {0.7, "whistle", {.amount = 0.5, .look = V2{-0.3, -0.1}}}, {0.9, "calm", {.look = V2{-0.4, 0.4}, .blink = true}}});
  f["Sow"] = over(1, {{0, "calm", {.look = V2{0.4, -0.7}}}, {0.3, "focus", {.amount = 0.4, .look = V2{0.2, -0.2}}}, {0.5, "effort", {.amount = 0.3, .look = V2{-0.5, -0.3}}}, {0.75, "calm", {.look = V2{-0.4, -0.4}, .blink = true}}});
  f["Haul"] = over(1, {{0, "effort", {.amount = 0.6, .look = V2{0, 0.5}, .dart = 0}}, {0.3, "strain", {.amount = 0.5, .look = V2{0, 0.45}, .dart = 0}}, {0.5, "effort", {.amount = 0.6, .look = V2{0, 0.5}, .dart = 0}}, {0.8, "strain", {.amount = 0.6, .look = V2{0, 0.45}, .blink = true}}});
  f["Plant"] = over(1, {{0, "calm", {.look = V2{0.6, -0.6}}}, {0.2, "focus", {.amount = 0.5, .look = V2{0.05, -0.85}, .dart = 0}}, {0.56, "effort", {.amount = 0.3, .look = V2{0, -0.85}, .dart = 0}}, {0.86, "smile", {.amount = 0.4, .look = V2{0, -0.7}, .blink = true}}});
  f["Weld"] = over(1, {{0, "focus", {.amount = 0.8, .look = V2{0.1, -0.85}, .dart = 0}}, {0.4, "effort", {.amount = 0.3, .look = V2{-0.1, -0.85}, .dart = 0}}, {0.7, "wince", {.amount = 0.3, .look = V2{-0.2, -0.8}, .blink = true}}, {0.8, "doubt", {.amount = 0.5, .look = V2{-0.1, -0.6}}}, {0.92, "focus", {.amount = 0.6, .look = V2{0.1, -0.8}}}});
  f["Forge"] = over(1, {{0, "effort", {.amount = 0.6, .look = V2{0, -0.7}, .dart = 0}}, {0.7, "focus", {.amount = 0.7, .look = V2{0.3, -0.7}, .dart = 0}}, {0.93, "breath", {.amount = 0.3, .look = V2{0, -0.7}, .blink = true}}});
  f["Sew"] = over(1, {{0, "focus", {.amount = 0.7, .look = V2{0, -0.85}, .dart = 0}}, {0.3, "calm", {.look = V2{-0.35, -0.5}}}, {0.7, "focus", {.amount = 0.5, .look = V2{0, -0.85}, .dart = 0, .blink = true}}});
  f["Row"] = over(1, {{0, "breath", {.amount = 0.5, .look = V2{0, -0.2}}}, {0.08, "effort", {.amount = 0.7, .look = V2{0, -0.1}, .dart = 0}}, {0.5, "breath", {.amount = 0.5, .look = V2{0.2, 0}, .blink = true}}, {0.75, "calm", {.look = V2{-0.2, -0.1}}}});
  f["Wring"] = over(1, {{0, "calm", {.look = V2{0, -0.85}}}, {0.12, "effort", {.amount = 0.6, .look = V2{0, -0.85}, .dart = 0}}, {0.42, "breath", {.amount = 0.3, .look = V2{0, -0.85}}}, {0.55, "effort", {.amount = 0.7, .look = V2{0, -0.85}, .dart = 0}}, {0.82, "calm", {.look = V2{0, -0.8}, .blink = true}}});
  f["Chainsaw"] = over(1, {{0, "focus", {.amount = 0.6, .look = V2{-0.1, -0.7}, .dart = 0}}, {0.1, "strain", {.amount = 0.5, .look = V2{-0.1, -0.75}, .dart = 0}}, {0.66, "breath", {.amount = 0.4, .look = V2{-0.1, -0.7}}}, {0.76, "curious", {.amount = 0.5, .look = V2{-0.1, -0.5}, .blink = true}}});
  f["Drill"] = over(1, {{0, "focus", {.amount = 0.6, .look = V2{-0.3, -0.2}, .dart = 0}}, {0.14, "effort", {.amount = 0.5, .look = V2{-0.3, -0.2}, .dart = 0}}, {0.72, "calm", {.look = V2{-0.3, -0.2}, .blink = true}}});
  f["Jackhammer"] = over(1, {{0, "focus", {.amount = 0.6, .look = V2{0, -0.9}, .dart = 0}}, {0.08, "strain", {.amount = 0.7, .look = V2{0, -0.9}, .dart = 0}}, {0.68, "effort", {.amount = 0.6, .look = V2{0, -0.8}}}, {0.9, "breath", {.amount = 0.5, .look = V2{0, -0.8}, .blink = true}}});
  f["Thresh"] = stroke("effort");
  f["Lay"] = over(1, {{0, "focus", {.look = V2{-0.3, -0.7}, .dart = 0}}, {0.33, "focus", {.amount = 0.8, .look = V2{0.2, -0.7}, .dart = 0}}, {0.52, "effort", {.amount = 0.3, .look = V2{0.15, -0.75}, .dart = 0}}, {0.85, "breath", {.amount = 0.3, .look = V2{0.3, -0.5}, .blink = true}}});
  f["Snip"] = over(1, {{0, "focus", {.look = V2{-0.1, -0.85}, .dart = 0}}, {0.62, "calm", {.look = V2{0.25, -0.8}, .blink = true}}, {0.9, "focus", {.amount = 0.7, .look = V2{-0.1, -0.85}}}});
  f["Pump"] = over(1, {{0, "effort", {.amount = 0.55, .look = V2{0, -0.3}, .dart = 0}}, {0.48, "breath", {.amount = 0.4, .look = V2{0, -0.2}, .blink = true}}});
  f["Milk"] = over(4, {{0, "calm", {.look = V2{0.3, -0.6}}}, {1.3, "focus", {.amount = 0.5, .look = V2{0, -0.8}}}, {2.4, "calm", {.look = V2{0.5, -0.3}, .blink = true}}, {3.3, "breath", {.amount = 0.3, .look = V2{0.2, -0.7}}}});
  f["HangWash"] = over(1, {{0, "calm", {.look = V2{0.5, -0.8}}}, {0.2, "focus", {.amount = 0.6, .look = V2{-0.1, 0.5}, .dart = 0}}, {0.5, "calm", {.look = V2{0.3, 0.45}}}, {0.78, "breath", {.amount = 0.3, .look = V2{0.4, -0.5}, .blink = true}}});
  f["Measure"] = over(1, {{0, "focus", {.look = V2{0.1, -0.85}, .dart = 0}}, {0.24, "focus", {.amount = 0.8, .look = V2{-0.3, -0.85}, .dart = 0}}, {0.6, "calm", {.look = V2{0.1, -0.8}, .blink = true}}, {0.9, "focus", {.amount = 0.7, .look = V2{0.1, -0.85}}}});
  f["Pitch"] = over(1, {{0, "focus", {.look = DOWN}}, {0.14, "effort", {.look = DOWN}}, {0.36, "strain", {.amount = 0.7, .look = V2{0.2, 0.1}}}, {0.62, "puff", {.look = V2{0.35, 0.6}}}, {0.84, "breath", {.amount = 0.3, .look = DOWN, .blink = true}}});
  f["Curl"] = over(1, {{0, "focus", {.look = V2{0, -0.1}, .dart = 0}}, {0.2, "effort", {.amount = 0.6}}, {0.4, "breath", {.amount = 0.4, .blink = true}}, {0.7, "effort", {.amount = 0.7}}, {0.9, "breath", {.amount = 0.4}}});
  f["Cycle"] = over(8, {{0, "focus", {.look = V2{0, 0.2}}}, {2.2, "effort", {.amount = 0.5, .look = V2{0, 0.2}}}, {4, "puff", {.amount = 0.5}}, {5.2, "focus", {.look = V2{0.4, 0.2}}}, {6.5, "grin", {.amount = 0.5}}});
  f["Fry"] = over(1, {{0, "calm", {.look = V2{-0.1, -0.8}}}, {0.3, "whistle", {.amount = 0.5, .look = V2{-0.1, -0.8}}}, {0.55, "focus", {.amount = 0.8, .look = V2{-0.1, -0.7}, .dart = 0}}, {0.7, "ooh", {.amount = 0.5, .look = V2{-0.1, -0.3}}}, {0.84, "smile", {.amount = 0.5, .look = V2{-0.1, -0.8}, .blink = true}}});
  f["RollDough"] = over(1, {{0, "calm", {.look = V2{0, -0.85}}}, {0.2, "effort", {.amount = 0.35, .look = V2{0, -0.85}, .dart = 0}}, {0.6, "breath", {.amount = 0.3, .look = V2{0, -0.8}, .blink = true}}});
  f["Reap"] = over(1, {{0, "calm", {.look = V2{0.2, -0.7}}}, {0.3, "focus", {.amount = 0.5, .look = V2{0.1, -0.8}, .dart = 0}}, {0.52, "effort", {.amount = 0.5, .look = V2{0, -0.8}, .dart = 0}}, {0.72, "breath", {.amount = 0.4, .look = V2{0.5, -0.6}, .blink = true}}});
  f["Mow"] = over(2, {{0, "calm", {.look = V2{-0.5, -0.6}}}, {0.25, "effort", {.amount = 0.4, .look = V2{0, -0.7}, .dart = 0}}, {0.7, "breath", {.amount = 0.4, .look = V2{0.4, -0.6}}}, {1.3, "puff", {.amount = 0.4, .look = V2{-0.4, -0.5}, .blink = true}}, {1.7, "focus", {.look = V2{-0.6, -0.5}}}});
  f["Saw"] = over(3, {{0, "focus", {.look = V2{-0.2, -0.85}, .dart = 0}}, {0.8, "effort", {.amount = 0.4, .look = V2{-0.2, -0.85}, .dart = 0}}, {1.7, "strain", {.amount = 0.35, .look = V2{-0.2, -0.8}}}, {2.4, "breath", {.amount = 0.4, .look = V2{-0.1, -0.8}, .blink = true}}});
  f["Sweep"] = over(2, {{0, "bored", {.amount = 0.6, .look = V2{0.5, -0.7}}}, {0.2, "effort", {.amount = 0.3, .look = V2{0.2, -0.8}}}, {0.35, "puff", {.amount = 0.5, .look = V2{-0.1, -0.8}}}, {0.75, "tired", {.amount = 0.5, .look = V2{0.5, -0.6}}}, {1.2, "effort", {.amount = 0.3, .look = V2{0.2, -0.8}}}, {1.4, "calm", {.look = V2{0.7, -0.3}}}, {1.75, "breath", {.amount = 0.5, .look = V2{0.6, -0.5}, .blink = true}}});
  // the eyes go with the cloth, narrow at the spot that will not come off, and are pleased when it does
  f["Wipe"] = {{0, "calm", {.look = V2{-0.2, -0.8}}}, {0.9, "whistle", {.amount = 0.6, .look = V2{-0.4, -0.75}}}, {1.7, "doubt", {.amount = 0.6, .look = V2{-0.2, -0.85}, .dart = 0}}, {2.1, "effort", {.amount = 0.5, .look = V2{-0.2, -0.85}, .dart = 0}}, {3.0, "smile", {.amount = 0.5, .look = V2{-0.2, -0.8}, .blink = true}}};
  // eyes along each line; before the last they come up and away for the word, and it is found
  f["Write"] = joined({lines(0, 1.8, {{"focus", -0.8}}), lines(1.8, 1.65, {{"calm", -0.82}}), {{3.45, "doubt", {.amount = 0.7, .look = V2{0.5, 0.5}, .ease = 0.2}}, {3.95, "curious", {.amount = 0.6, .look = V2{0.3, 0.6}}}, {4.15, "smile", {.amount = 0.4, .look = V2{0, -0.8}, .blink = true}}}, lines(4.3, 1.5, {{"focus", -0.84}})});
  // up at what is noted and back down to the board, a line, a tick, and up again
  f["TakeNotes"] = {{0, "curious", {.look = V2{0, 0.1}, .dart = 0.4, .ease = 0.15}}, {0.9, "doubt", {.amount = 0.5, .look = V2{0.2, 0.15}}}, {1.6, "focus", {.look = V2{0.25, -0.75}, .dart = 0, .blink = true}}, {2.2, "focus", {.amount = 0.7, .look = V2{0.15, -0.8}, .dart = 0}}, {3.6, "calm", {.look = V2{0.05, -0.8}}}, {4.5, "smug", {.amount = 0.5, .look = V2{0.1, -0.8}}}, {4.9, "calm", {.look = V2{0, -0.2}}}};
  // set, and borne down on twice: the second time with everything, held, and let go with a breath
  f["Lever"] = {{0, "focus", {.look = V2{0.6, -0.6}, .dart = 0.2}}, {{"strike", -0.28}, "effort", {.amount = 0.8, .look = V2{0.6, -0.6}, .ease = 0.06}}, {{"strike", 0.12}, "focus", {.look = V2{0.6, -0.65}, .blink = true}}, {{"strike", -0.34, 1}, "effort", {.look = V2{0.6, -0.6}, .ease = 0.06}}, {{"strike", -0.04, 1}, "strain", {.look = V2{0.5, -0.5}, .dart = 0, .ease = 0.05}}, {2.62, "puff", {.ease = 0.12}}, {3.1, "doubt", {.amount = 0.5, .look = V2{0.6, -0.6}}}};
  f["Prune"] = {{0, "focus", {.amount = 0.6, .look = V2{0.25, -0.5}, .dart = 0.2}}, {{"strike", -0.3}, "focus", {.look = V2{0.2, -0.55}, .dart = 0, .ease = 0.08}}, {{"strike", 0.06}, "calm", {.look = V2{0.2, -0.5}, .blink = true}}, {1.3, "calm", {.look = V2{0.75, -0.8}, .ease = 0.12}}, {1.75, "curious", {.amount = 0.5, .look = V2{-0.2, -0.3}, .dart = 0.3}}, {{"strike", -0.3, 1}, "focus", {.look = V2{-0.15, -0.35}, .dart = 0, .ease = 0.08}}, {{"strike", 0.08, 1}, "smile", {.amount = 0.4, .look = V2{-0.15, -0.3}, .blink = true}}, {3.1, "calm", {.look = V2{0.5, -0.7}, .ease = 0.2}}};
  // both arms full: set, a breath, a look over the top of it at the way ahead
  f["CarryArms"] = over(4, {{0, "effort", {.amount = 0.5, .look = V2{0, -0.25}}}, {1.1, "puff", {.amount = 0.5}}, {1.9, "focus", {.amount = 0.5, .look = V2{0.25, 0.1}}}, {2.8, "effort", {.amount = 0.45, .blink = true}}, {3.4, "breath"}});
  // the eyes on the sack before the knees give, set for the heave, everything in it, and a breath out once it lies
  f["TugSack"] = {{0, "angry", {.look = V2{0, 0.35}, .dart = 0}}, {0.22, "effort", {.look = V2{0, -0.3}, .ease = 0.06}}, {0.58, "strain", {.look = V2{0, -0.4}, .dart = 0}}, {1.3, "puff", {.look = V2{0, 0.3}, .blink = true, .ease = 0.1}}, {1.62, "effort", {.look = V2{0, -0.3}, .ease = 0.06}}, {1.95, "strain", {.look = V2{0, -0.4}, .dart = 0}}, {2.78, "breath", {.look = V2{0, 0.3}, .ease = 0.12}}, {3.0, "angry", {.amount = 0.8, .look = V2{0, 0.35}}}};
  f["SetDownPail"] = {{0, "effort", {.amount = 0.4, .look = V2{-0.4, -0.5}}}, {0.5, "focus", {.amount = 0.6, .look = V2{-0.5, -0.85}, .dart = 0}}, {{"release", -0.1}, "puff", {.amount = 0.6, .look = V2{-0.5, -0.8}, .blink = true, .ease = 0.1}}, {1.7, "breath", {.look = V2{0, -0.2}}}, {2.15, "calm"}};
  f["TakeUpPail"] = {{0, "calm", {.look = V2{-0.5, -0.7}}}, {0.4, "focus", {.amount = 0.6, .look = V2{-0.5, -0.85}, .dart = 0}}, {{"reach", 0.1}, "effort", {.amount = 0.8, .look = V2{-0.3, -0.6}, .dart = 0, .ease = 0.06}}, {1.5, "puff", {.amount = 0.5, .blink = true, .ease = 0.12}}, {2.05, "effort", {.amount = 0.35, .look = V2{0, -0.15}}}};
  f["ShoulderSack"] = {{0, "calm", {.look = DOWN}}, {0.38, "focus", {.look = V2{-0.2, -0.9}, .dart = 0}}, {0.68, "effort", {.amount = 0.8, .look = V2{-0.2, -0.8}, .dart = 0, .ease = 0.06}}, {0.98, "strain", {.look = V2{0, -0.2}, .dart = 0, .ease = 0.05}}, {1.56, "puff", {.blink = true, .ease = 0.12}}, {2.15, "effort", {.amount = 0.4, .look = V2{0, -0.1}}}};
  // braced to get it off, the eyes on where it goes down, a breath out over it and up with a lighter face
  f["SetDownSack"] = {{0, "effort", {.amount = 0.5, .look = V2{-0.3, -0.5}}}, {0.28, "strain", {.amount = 0.7, .look = V2{-0.2, -0.8}, .dart = 0, .ease = 0.06}}, {1.12, "puff", {.look = DOWN, .blink = true, .ease = 0.1}}, {1.7, "breath"}, {2.1, "calm"}};
  f["CarryShoulder"] = over(4, {{0, "effort", {.amount = 0.5, .look = V2{0, -0.1}}}, {1, "puff", {.amount = 0.5}}, {1.8, "focus", {.amount = 0.5, .look = V2{0.3, 0}}}, {2.7, "effort", {.amount = 0.4, .blink = true}}, {3.4, "breath"}});
  f["CarryCrook"] = over(4, {{0, "calm", {.look = V2{0.1, -0.05}}}, {0.8, "curious", {.amount = 0.5, .look = V2{-0.45, -0.5}}}, {1.6, "calm", {.look = V2{0.15, 0}}}, {2.7, "smile", {.amount = 0.35, .look = V2{0.3, 0.1}, .blink = true}}, {3.4, "calm"}});
  f["StrikeLight"] = over(1, {{0, "focus", {.look = V2{0, -0.7}, .dart = 0}}, {0.13, "effort", {.amount = 0.4, .look = V2{0, -0.7}, .ease = 0.05}}, {0.2, "focus", {.look = V2{0, -0.7}}}, {0.53, "effort", {.amount = 0.5, .look = V2{0, -0.7}, .ease = 0.05}}, {0.62, "breath", {.ease = 0.1}}, {0.76, "puff", {.amount = 0.6, .look = V2{0, -0.8}, .dart = 0}}, {0.94, "curious", {.look = V2{0, -0.7}}}});
  f["Spray"] = over(3, {{0, "focus", {.look = V2{0, -0.45}}}, {0.7, "effort", {.amount = 0.5, .look = V2{0.35, -0.45}}}, {1.5, "wary", {.look = V2{0, -0.3}, .blink = true}}, {2.2, "stern", {.look = V2{-0.35, -0.45}}}});
  // a weight at the side: set, a look down at it, eased, a breath out
  f["CarryHung"] = over(4, {{0, "effort", {.amount = 0.35, .look = V2{0, -0.15}}}, {0.9, "focus", {.amount = 0.5, .look = V2{-0.5, -0.7}}}, {1.7, "calm", {.look = V2{0.1, -0.1}}}, {2.6, "tired", {.amount = 0.4, .blink = true}}, {3.3, "calm"}});
  // the eyes on the cup before the kettle is over it, and on the stream; pleased with it after
  f["Pour"] = {{0, "calm", {.look = V2{0.1, -0.5}}}, {0.8, "focus", {.amount = 0.7, .look = V2{0.05, -0.85}, .dart = 0}}, {{"launch", 1.2}, "curious", {.amount = 0.5, .look = V2{0.05, -0.85}, .dart = 0}}, {3.05, "smile", {.amount = 0.6, .look = V2{0.05, -0.8}, .blink = true}}, {3.5, "peace", {.amount = 0.7, .ease = 0.25}}, {4.1, "calm"}};
  f["PourJug"] = {{0, "calm", {.look = V2{0.1, -0.5}}}, {0.8, "focus", {.amount = 0.7, .look = V2{0.05, -0.85}, .dart = 0}}, {{"launch", 1.2}, "curious", {.amount = 0.5, .look = V2{0.05, -0.85}, .dart = 0}}, {3.05, "smile", {.amount = 0.6, .look = V2{0.05, -0.8}, .blink = true}}, {3.5, "peace", {.amount = 0.7, .ease = 0.25}}, {4.1, "calm"}};
  f["PourOut"] = {{0, "calm", {.look = V2{0.1, -0.4}}}, {0.7, "focus", {.amount = 0.7, .look = V2{-0.1, -0.7}, .dart = 0}}, {{"launch", 1.2}, "curious", {.amount = 0.5, .look = V2{-0.1, -0.7}, .dart = 0}}, {3.05, "smile", {.amount = 0.6, .look = V2{-0.05, -0.5}, .blink = true}}, {3.5, "kind", {.amount = 0.6, .look = V2{0, 0.1}, .ease = 0.2}}, {4.0, "calm"}};
  f["OfferCup"] = {{0, "smile", {.amount = 0.5, .look = V2{0, 0.1}}}, {0.7, "calm", {.look = V2{0.15, -0.6}}}, {1.5, "curious", {.amount = 0.6, .look = V2{0.15, -0.7}, .dart = 0}}, {3.1, "smile", {.amount = 0.7, .look = V2{0.1, -0.6}, .blink = true}}, {3.6, "kind", {.look = V2{0, 0.15}, .ease = 0.15}}, {4.1, "calm"}};
  // the eyes have it before anything moves, narrowed; at the glass the brow comes down on it. Something is made out, then lost on the way round and found again, nearer; it is looked after with the bare eye, and the face lets go
  f["Binoculars"] = {{0, "curious", {.amount = 0.7, .look = V2{0, 0.1}, .dart = 0}}, {{"reach", 0.3}, "focus", {.look = V2{0, 0}, .dart = 0}}, {3.4, "wary", {.amount = 0.5, .look = V2{0, 0}, .dart = 0}}, {4.7, "curious", {.look = V2{0.3, 0.1}}}, {5.3, "calm"}};
  f["ReadCompass"] = {{0, "calm", {.look = V2{-0.2, -0.6}, .dart = 0}}, {0.6, "focus", {.amount = 0.6, .look = V2{-0.1, -0.8}, .dart = 0}}, {2.4, "doubt", {.amount = 0.5, .look = V2{-0.1, -0.8}, .dart = 0}}, {3.7, "curious", {.look = V2{0.1, 0.1}}}, {4.5, "calm"}};
  f["Text"] = {{0, "focus", {.amount = 0.4, .look = V2{-0.1, -0.8}, .dart = 0}}, {3.4, "curious", {.look = V2{-0.1, -0.8}, .dart = 0}}, {4.5, "smile", {.amount = 0.6, .look = V2{0.5, 0.2}, .dart = 0}}};
  f["Examine"] = {{0, "calm", {.look = V2{-0.2, 0.1}, .dart = 0}}, {0.5, "curious", {.look = V2{-0.1, 0.1}, .dart = 0}}, {{"reach", 0.2}, "focus", {.amount = 0.8, .look = V2{0, 0.05}, .dart = 0.1}}, {3.5, "doubt", {.amount = 0.7, .look = V2{0, 0.05}, .dart = 0}}, {4.05, "smile", {.amount = 0.4}}, {4.9, "calm"}};
  f["Inject"] = {{0, "calm", {.look = V2{0.4, -0.5}, .dart = 0}}, {0.8, "focus", {.look = V2{0.6, -0.6}, .dart = 0}}, {{"reach", -0.1}, "strain", {.amount = 0.6, .look = V2{0.6, -0.6}, .dart = 0, .ease = 0.08}}, {2.8, "breath"}, {3.5, "calm"}};
  f["ReadGauge"] = {{0, "calm", {.look = V2{-0.3, 0.3}, .dart = 0}}, {0.5, "curious", {.look = V2{-0.2, 0.75}, .dart = 0}}, {{"reach", 0.3}, "focus", {.amount = 0.7, .look = V2{-0.15, 0.8}, .dart = 0.1}}, {2.5, "focus", {.look = V2{-0.1, -0.1}, .dart = 0, .blink = true}}, {3.2, "doubt", {.amount = 0.8, .look = V2{-0.1, -0.12}, .dart = 0}}, {3.95, "focus", {.look = V2{-0.1, -0.12}, .dart = 0, .blink = true}}, {4.35, "smug", {.amount = 0.5, .look = V2{-0.1, -0.12}}}, {5.0, "calm"}};
  f["Spyglass"] = {{0, "curious", {.amount = 0.7, .look = V2{-0.5, 0.12}, .dart = 0}}, {0.45, "focus", {.look = V2{-0.2, 0.05}, .dart = 0}}, {{"reach", 0.5}, "wary", {.amount = 0.5, .look = V2{0, 0}, .dart = 0}}, {2.35, "focus", {.look = V2{0.15, 0}, .dart = 0.1, .blink = true}}, {3.7, "surprise", {.amount = 0.45, .look = V2{0, 0}, .dart = 0, .ease = 0.1}}, {4.05, "focus", {.look = V2{0, 0}, .dart = 0}}, {4.55, "doubt", {.amount = 0.6, .look = V2{0.1, 0.1}, .blink = true}}, {5.3, "calm"}};
  // nothing; nothing; a bite?
  f["Fish"] = over(3, {{0, "bored", {.look = V2{0, -0.3}}}, {0.8, "calm"}, {1.4, "tired"}, {2, "curious", {.look = V2{0, -0.5}, .dart = 0}}, {2.4, "focus", {.look = V2{0, -0.5}, .dart = 0}}, {2.75, "bored"}});
  f["Gather"] = {{0, "calm", {.look = V2{0, -0.6}}}, {{"reach", -0.15}, "focus", {.look = V2{0, -1}}}, {{"reach", 0.3}, "smile", {.amount = 0.5, .look = HAND}}, {{"release", 0}, "calm"}};
  f["Water"] = over(2, {{0, "calm", {.look = DOWN}}, {0.5, "smile", {.amount = 0.6, .look = DOWN}}, {1, "whistle", {.look = V2{0.2, -0.6}}}, {1.5, "kind", {.amount = 0.6, .look = DOWN}}});
}

void fighting(Named<FaceRows>& f) {
  // ---- a fight ----
  f["Attack"] = blow("shout", "angry");
  f["Guard"] = over(3, {{0, "stern", FIXED}, {1, "focus", FIXED}, {1.9, "angry", {.amount = 0.5, .dart = 0}}, {2.5, "wary"}});
  f["Punch"] = blow("effort");
  f["Kick"] = blow("shout");
  f["Block"] = {{0, "effort", {.amount = 0.6, .dart = 0}}, {0.6, "wince", {.amount = 0.6}}, {1.3, "focus", FIXED}, {1.86, "wince", {.amount = 0.8, .ease = 0.05}}, {2.2, "strain", {.amount = 0.6}}};
  f["Hit"] = {{0, "wince", {.ease = 0.02}}, {0.3, "pain", {.amount = 0.7, .ease = 0.1}}, {0.55, "angry", {.amount = 0.6}}};
  f["HitHead"] = {{0, "wince", {.ease = 0.02}}, {0.25, "dazed"}, {0.6, "pain", {.amount = 0.5}}};
  // the wind goes out
  f["HitGut"] = {{0, "shock", {.amount = 0.7, .ease = 0.02}}, {0.15, "pain", {.look = DOWN}}, {0.6, "puff"}, {0.8, "wince", {.amount = 0.5}}};
  f["Stagger"] = {{0, "wince", {.ease = 0.02}}, {0.3, "dazed"}, {0.95, "pain", {.amount = 0.5}}, {1.2, "angry", {.amount = 0.5}}};
  f["Stumble"] = {{0, "surprise", {.ease = 0.03}}, {0.4, "fear", {.amount = 0.6, .look = DOWN}}, {1, "breath"}, {1.25, "wary"}};
  f["StaggerSide"] = {{0, "wince", {.ease = 0.02}}, {0.3, "pain", {.amount = 0.7}}, {0.95, "dazed", {.amount = 0.6}}, {1.2, "stern"}};
  f["Shove"] = blow("effort", "angry", "disgust");
  f["Tackle"] = blow("effort", "angry", "breath");
  f["Duck"] = {{0, "surprise", {.amount = 0.6, .ease = 0.03}}, {0.15, "wince", {.amount = 0.6}}, {0.6, "wary", {.look = UP}}};
  f["Die"] = {{0, "shock", {.ease = 0.02}}, {0.3, "pain"}, {{"land", -0.1}, "wince", {.ease = 0.04}}, {{"land", 0.3}, "out", {.dart = 0, .ease = 0.4}}};
  f["Slash"] = blow("shout", "angry");
  f["CutAcross"] = blow("effort", "angry");
  f["CutBack"] = blow("snarl", "stern");
  f["CutDown"] = blow("shout", "angry");
  f["HewAcross"] = blow("effort", "rage");
  f["BladeParry"] = {{0, "wary", FIXED}, {{"struck", -0.05}, "wince", {.amount = 0.6, .blink = true, .ease = 0.03}}, {0.3, "focus", FIXED}};
  f["Riposte"] = blow("snarl", "focus", "stern");
  f["ReverseStab"] = blow("snarl", "focus", "stern");
  f["CutQuick"] = blow("effort", "angry");
  f["HewQuick"] = blow("shout", "rage");
  f["StaffQuick"] = blow("effort", "focus", "stern");
  f["StabQuick"] = blow("effort");
  f["PunchQuick"] = blow("effort");
  f["CastQuick"] = {{0, "focus", FIXED}, {{"launch", -0.08}, "shout", {.ease = 0.04}}, {{"launch", 0.25}, "stern", {.dart = 0}}};
  f["BurstQuick"] = {{0, "strain", {.amount = 0.6}}, {{"launch", -0.08}, "shout", {.ease = 0.04}}, {{"launch", 0.3}, "stern", {.dart = 0}}};
  f["ChannelQuick"] = over(3, {{0, "strain", {.amount = 0.6}}, {1.6, "effort"}, {2.3, "focus", FIXED}});
  f["BackStab"] = {{0, "focus", FIXED}, {{"strike", -0.14}, "effort", {.amount = 0.8, .ease = 0.05}}, {{"strike", 0.12}, "snarl", {.amount = 0.7, .dart = 0}}, {{"release", 0.05}, "focus", {.look = V2{0.3, 0}, .blink = true}}};
  f["TwinCut"] = {{0, "focus", FIXED}, {0.25, "effort", {.ease = 0.08}}, {0.42, "snarl", {.ease = 0.06}}, {0.58, "shout", {.ease = 0.05}}, {0.9, "stern", {.amount = 0.7}}};
  f["HewBack"] = blow("snarl", "angry");
  f["HewDown"] = blow("shout", "rage");
  f["StaffSweep"] = blow("effort", "focus", "stern");
  f["StaffButt"] = blow("snarl", "focus", "stern");
  f["StaffDown"] = blow("shout", "focus", "stern");
  f["Stab"] = blow("effort", "focus", "angry");
  f["Lunge"] = blow("effort", "focus", "stern");
  f["ShieldBash"] = blow("effort", "focus", "angry");
  f["SpearThrust"] = blow("effort", "focus", "stern");
  // in three parts: set, held in with the eyes on whom it is meant for, and out
  f["SmashReady"] = wound("angry", "strain"), f["SmashHold"] = held("strain", "rage"), f["SmashStrike"] = letOut("rage", "strain", "puff");
  f["GreatSlashReady"] = wound("stern", "strain"), f["GreatSlashHold"] = held("strain", "angry"), f["GreatSlashStrike"] = letOut("rage", "strain", "puff");
  f["LungeReady"] = wound("stern", "focus"), f["LungeHold"] = held("focus", "stern"), f["LungeStrike"] = letOut("effort", "focus", "stern");
  f["SpearThrustReady"] = wound("focus", "stern"), f["SpearThrustHold"] = held("stern", "effort"), f["SpearThrustStrike"] = letOut("effort", "stern", "stern");
  f["ShieldBashReady"] = wound("focus", "angry"), f["ShieldBashHold"] = held("angry", "focus"), f["ShieldBashStrike"] = letOut("effort", "angry", "angry");
  f["TackleReady"] = wound("angry", "rage"), f["TackleHold"] = held("rage", "angry"), f["TackleStrike"] = letOut("effort", "rage", "breath");
  f["ThrowReady"] = wound("curious", "focus"), f["ThrowHold"] = held("focus", "effort"), f["ThrowStrike"] = letOut("effort", "focus", "curious", "launch");
  f["ShootReady"] = {{0, "focus"}, {{"reach", 0}, "effort", {.amount = 0.5}}, {0.95, "focus", FIXED}}, f["ShootHold"] = held("focus", "effort"), f["ShootStrike"] = {{0, "focus", FIXED}, {{"launch", 0.03}, "calm", {.ease = 0.06}}, {{"launch", 0.25}, "curious"}};
  f["CastReady"] = wound("focus", "strain"), f["CastHold"] = held("strain", "focus"), f["CastRelease"] = letOut("shout", "strain", "stern", "launch");
  f["CastHighReady"] = wound("focus", "strain"), f["CastHighHold"] = held("strain", "ooh"), f["CastHighRelease"] = letOut("shout", "strain", "proud", "launch");
  f["CastStaffReady"] = wound("stern", "focus"), f["CastStaffHold"] = held("focus", "strain"), f["CastStaffRelease"] = letOut("shout", "focus", "stern", "launch");
  f["CastBroken"] = {{0, "shock", {.ease = 0.02}}, {0.16, "wince", {.ease = 0.05}}, {0.62, "pain", {.amount = 0.7, .look = V2{0, -0.7}}}, {1.05, "worried", {.look = V2{0, -0.7}}}, {1.45, "angry", {.amount = 0.6}}};
  f["ChargeLow"] = over(1, {{0, "focus", {.look = V2{0, -0.5}}}, {0.5, "curious", {.amount = 0.5, .look = V2{0, -0.5}}}});
  f["ChargeMid"] = over(1, {{0, "strain", {.amount = 0.6, .look = V2{0, -0.1}}}, {0.5, "focus", FIXED}});
  f["ChargeFull"] = over(1, {{0, "strain", FIXED}, {0.3, "rage", {.amount = 0.7, .dart = 0}}, {0.7, "effort", FIXED}}), f["ChargeRelease"] = letOut("shout", "effort", "breath", "launch");
  f["CastGroundReady"] = {{0, "focus", {.look = V2{0, -0.3}, .dart = 0}}, {0.2, "stern", {.look = V2{0, -0.3}, .dart = 0, .ease = 0.12}}};
  f["CastGroundHold"] = held("stern", "strain"), f["CastGroundRelease"] = letOut("effort", "stern", "proud", "launch");
  f["WardReady"] = {{0, "wary", {.dart = 0, .ease = 0.03}}, {0.12, "effort", {.dart = 0, .ease = 0.05}}}, f["WardHold"] = held("effort", "wince"), f["WardEnd"] = {{0, "effort", FIXED}, {0.2, "puff"}, {0.4, "wary"}};
  f["MendReady"] = {{0, "worried", {.look = V2{0, -0.5}}}, {0.7, "focus", {.look = V2{0, -0.5}}}};
  f["MendHold"] = over(2, {{0, "focus", {.look = V2{0, -0.4}}}, {0.8, "kind", {.amount = 0.6, .look = V2{0, -0.4}, .blink = true}}, {1.5, "strain", {.amount = 0.4, .look = V2{0, -0.4}}}});
  f["MendEnd"] = {{0, "kind", {.look = V2{0, -0.4}}}, {0.5, "effort", {.amount = 0.4}}, {1.1, "relieved"}};
  f["MendStandReady"] = {{0, "kind", {.look = V2{0, 0.1}}}, {0.35, "focus", {.look = V2{0, -0.4}}}};
  f["MendStandHold"] = over(2, {{0, "focus", {.look = V2{0, -0.3}}}, {0.7, "kind", {.amount = 0.6, .look = V2{0, 0.2}, .blink = true}}, {1.4, "focus", {.amount = 0.6, .look = V2{0, -0.3}}}});
  f["MendStandEnd"] = {{0, "kind", {.look = V2{0, 0.1}}}, {0.4, "smile", {.amount = 0.6, .look = V2{0, 0.1}}}};
  // (at ease with it, and never quite off the watch: the eyes go where the head is about to)
  f["CarryBlade"] = {{0.7, "wary", {.look = V2{-0.6, 0}}}, {1.6, "stern", {.amount = 0.5, .look = V2{-0.3, -0.2}, .blink = true}}, {2.2, "focus", {.amount = 0.6, .look = V2{0.6, 0.1}}}, {3.6, "calm", {.look = V2{0, 0}}}, {4.4, "stern", {.amount = 0.4}}};
  f["CarryReversed"] = {{0.5, "focus", {.look = V2{-0.6, 0}}}, {1.7, "wary", {.amount = 0.5, .look = V2{-0.3, -0.2}, .blink = true}}, {2.2, "focus", {.amount = 0.6, .look = V2{0.6, 0.1}}}, {3.6, "calm", {.look = V2{0, 0}}}, {4.4, "stern", {.amount = 0.4}}};
  f["RaiseShield"] = over(1, {{0, "wary", FIXED}, {0.32, "focus", {.look = V2{0.3, 0}}}, {0.52, "stern", {.amount = 0.6, .dart = 0}}, {0.8, "wary", {.look = V2{-0.3, 0}, .blink = true}}});
  f["BraceShield"] = {{0, "focus", FIXED}, {0.12, "effort", {.amount = 0.8, .dart = 0}}, {{"struck", -0.03}, "wince", {.blink = true, .ease = 0.03}}, {0.5, "strain", {.ease = 0.1}}, {1, "stern"}};
  f["AimCrossbow"] = over(2, {{0, "focus", FIXED}, {0.8, "stern", {.amount = 0.6, .dart = 0}}, {1.4, "focus", {.amount = 0.7, .dart = 0}}});
  f["ShootCrossbow"] = {{0, "focus", FIXED}, {{"launch", 0.02}, "wince", {.amount = 0.4, .ease = 0.03}}, {0.3, "curious", {.amount = 0.6, .look = V2{0, 0.1}, .dart = 0}}, {0.75, "focus", FIXED}};
  f["PlantShield"] = {{0, "focus", {.look = V2{0, -0.5}, .dart = 0}}, {{"release", -0.36}, "effort", {.ease = 0.06}}, {{"release", 0.05}, "wary", {.look = V2{0.2, 0.1}}}, {1.25, "focus", FIXED}};
  f["AimBehind"] = over(2, {{0, "focus", FIXED}, {0.8, "wary", {.amount = 0.6, .dart = 0}}, {1.4, "focus", {.amount = 0.7, .dart = 0}}});
  f["ShootBehind"] = {{0, "focus", FIXED}, {{"launch", 0.02}, "wince", {.amount = 0.4, .ease = 0.03}}, {0.3, "stern", FIXED}, {0.6, "focus", FIXED}};
  f["TakeUpShield"] = {{0, "wary", {.look = V2{0.2, 0}}}, {0.25, "focus", {.look = V2{0, -0.6}, .dart = 0}}, {{"reach", 0.08}, "effort", {.ease = 0.06}}, {0.9, "stern"}, {1.3, "wary", {.look = V2{-0.2, 0}}}};
  f["SlingQuick"] = {{0, "focus", FIXED}, {{"launch", -0.12}, "strain", {.ease = 0.05}}, {{"launch", 0.15}, "stern", {.look = V2{0, 0.2}, .dart = 0}}};
  f["Lob"] = {{0, "focus", FIXED}, {{"launch", -0.12}, "effort", {.ease = 0.04}}, {{"launch", 0.15}, "glee", {.amount = 0.5, .look = V2{0, 0.3}, .dart = 0}}, {0.95, "focus"}};
  f["SetSnare"] = {{0, "focus", {.look = V2{0, -0.7}, .dart = 0}}, {{"reach", -0.04}, "effort", {.amount = 0.6, .ease = 0.06}}, {{"release", 0.05}, "wary", {.look = V2{0.5, 0}}}, {1.35, "stern", {.look = V2{-0.4, 0}}}};
  f["CarryShield"] = {{0.7, "focus", {.amount = 0.6, .look = V2{-0.6, 0}}}, {1.7, "calm", {.look = V2{-0.2, -0.1}, .blink = true}}, {2.2, "wary", {.look = V2{0.6, 0.1}}}, {3.6, "stern", {.amount = 0.5, .look = V2{0, 0}}}};
  f["CarryStaff"] = {{0.7, "calm", {.look = V2{-0.6, 0.1}}}, {1.8, "curious", {.amount = 0.4, .look = V2{-0.4, 0.2}, .blink = true}}, {2.2, "calm", {.look = V2{0.6, 0.1}}}, {3.6, "focus", {.amount = 0.4, .look = V2{0, 0}}}};
  f["CarryGreat"] = {{0.7, "stern", {.look = V2{-0.6, 0}}}, {1.6, "effort", {.amount = 0.35, .look = V2{-0.3, -0.1}}}, {2.2, "stern", {.amount = 0.7, .look = V2{0.6, 0}, .blink = true}}, {3.6, "puff", {.amount = 0.5, .look = V2{0, 0}}}, {4.3, "smug", {.amount = 0.4}}};
  f["CarryCrossbow"] = {{0.7, "wary", {.look = V2{-0.6, 0.1}}}, {1.6, "focus", {.amount = 0.6, .look = V2{-0.4, 0}, .blink = true}}, {2.2, "wary", {.amount = 0.7, .look = V2{0.6, 0.1}}}, {3.6, "focus", {.amount = 0.5, .look = V2{0.1, -0.4}}}, {4.3, "calm"}};
  f["ShieldGuard"] = over(3, {{0, "wary", FIXED}, {0.9, "focus", FIXED}, {1.8, "stern", {.amount = 0.6, .dart = 0}}, {2.5, "wary"}});
  f["ShieldBlock"] = {{0, "focus", FIXED}, {{"struck", -0.05}, "wince", {.amount = 0.7, .blink = true, .ease = 0.03}}, {0.3, "strain", {.amount = 0.6}}, {0.6, "stern"}};
  f["HoldTorch"] = {{0, "wary"}, {0.65, "curious", {.amount = 0.6, .look = V2{0.6, 0}}}, {2.25, "focus", {.look = V2{0.4, -0.3}, .dart = 0}}, {3.25, "wary", {.look = V2{-0.3, 0}, .blink = true}}, {4.15, "doubt", {.amount = 0.6, .look = V2{-0.7, 0.1}}}, {5.4, "calm", {.look = V2{-0.1, -0.1}}}};
  f["RaiseLantern"] = {{0, "smile", {.amount = 0.8}}, {1.0, "curious", {.amount = 0.7, .look = V2{0.5, 0.1}}}, {2.4, "wonder", {.amount = 0.5, .look = V2{0.3, 0.2}, .dart = 0}}, {3.4, "wary", {.amount = 0.6, .look = V2{-0.4, 0}, .blink = true}}, {4.5, "focus", {.amount = 0.6, .look = V2{-0.5, 0}}}, {5.4, "smile", {.amount = 0.8, .look = V2{0, 0}, .blink = true}}};
  f["Strum"] = {{0, "calm", {.look = V2{-0.3, -0.5}}}, {1.1, "focus", {.look = V2{-0.4, -0.6}, .dart = 0}}, {2.2, "smile", {.amount = 0.5, .look = V2{0.2, 0.1}}}, {3.1, "calm", {.look = V2{0.5, 0.2}, .blink = true}}, {3.7, "focus", {.amount = 0.6, .look = V2{-0.3, -0.5}}}};
  f["Umbrella"] = {{0, "calm", {.look = V2{0, -0.2}}}, {0.85, "bored", {.amount = 0.5, .look = V2{-0.4, -0.2}}}, {2.75, "doubt", {.amount = 0.6, .look = V2{0.3, 0.7}}}, {3.9, "wince", {.amount = 0.3, .look = V2{0.2, 0.8}, .blink = true}}, {4.7, "calm", {.look = V2{0.1, -0.2}}}};
  f["SpearGuard"] = over(3, {{0, "wary", FIXED}, {0.9, "focus", FIXED}, {1.8, "stern", {.amount = 0.6, .dart = 0}}, {2.5, "wary"}});
  f["StaffStrike"] = blow("effort", "focus", "stern");
  f["GreatSlash"] = {{0, "stern"}, {0.3, "strain", {.ease = 0.15}}, {{"strike", -0.13}, "rage", {.ease = 0.04}}, {{"strike", 0.25}, "puff"}, {1.35, "stern", {.amount = 0.6}}};
  f["Smash"] = {{0, "angry"}, {0.3, "strain", {.ease = 0.15}}, {{"strike", -0.15}, "rage", {.ease = 0.04}}, {{"strike", 0.25}, "puff"}, {1.45, "stern"}};
  f["Parry"] = {{0, "focus", FIXED}, {{"struck", -0.04}, "effort", {.amount = 0.7, .blink = true, .ease = 0.03}}, {0.45, "stern"}};
  f["Uppercut"] = blow("rage", "focus", "smug");
  f["Roundhouse"] = {{0, "focus", FIXED}, {{"strike", -0.15}, "shout", {.ease = 0.04}}, {{"strike", 0.2}, "effort", {.amount = 0.5}}, {0.95, "stern"}};
  f["KnockdownFront"] = {{0, "surprise", {.ease = 0.02}}, {0.12, "shock"}, {{"land", -0.05}, "wince", {.ease = 0.03}}, {{"land", 0.3}, "dazed", {.ease = 0.3}}};
  f["KnockdownSide"] = {{0, "shock", {.ease = 0.02}}, {0.2, "pain"}, {{"land", -0.05}, "wince", {.ease = 0.03}}, {{"land", 0.3}, "dazed", {.ease = 0.3}}};
  f["Fallen"] = {{0, "dazed"}, {1.5, "pain", {.amount = 0.7}}, {2.4, "worried", {.look = V2{0.3, 0.1}}}, {3.4, "plead", {.look = V2{-0.3, 0.1}}}, {4.7, "wince", {.ease = 0.1}}, {5.4, "pain", {.amount = 0.6}}, {7.2, "tired"}};
  f["FallenFront"] = {{0, "dazed"}, {1.4, "strain", {.amount = 0.6}}, {2.6, "worried"}, {3.5, "plead"}, {5, "wince", {.ease = 0.1}}, {5.8, "pain", {.amount = 0.6}}, {8, "tired"}};
  f["FallenSide"] = {{0, "dazed"}, {1.5, "strain", {.amount = 0.6}}, {2.7, "plead"}, {4.6, "pain", {.amount = 0.6}}, {5.9, "wince", {.ease = 0.1}}, {7.4, "tired"}};
  f["GetUpSide"] = {{0, "dazed"}, {0.35, "pain", {.amount = 0.6}}, {0.9, "effort"}, {1.5, "breath"}};
  f["Yield"] = {{0, "wary"}, {0.15, "fear", {.amount = 0.6}}, {0.7, "worried", {.look = DOWN}}, {1.25, "plead", {.look = V2{0, 0.4}}}};
  f["YieldHold"] = {{0, "plead", {.amount = 0.6, .look = V2{0, 0.4}}}, {3.1, "worried", {.look = DOWN}}, {5, "wary", {.look = V2{0.6, 0.1}}}, {6.4, "worried", {.look = V2{0, 0.4}}}, {8.6, "plead", {.amount = 0.5, .look = V2{0, 0.3}, .blink = true}}};
  f["YieldHard"] = {{0, "stern", {.look = V2{0, 0.3}, .dart = 0}}, {2.6, "glare", {.look = V2{0, 0.3}, .dart = 0}}, {4.2, "wary", {.look = V2{-0.5, 0}}}, {5.5, "defiant", {.look = V2{0, 0.3}, .dart = 0}}, {8.4, "glare", {.amount = 0.7, .look = V2{0, 0.3}, .dart = 0}}};
  f["YieldAfraid"] = {{0, "fear", {.amount = 0.7, .look = DOWN}}, {1.8, "dread", {.look = DOWN}}, {3.35, "plead", {.look = V2{0, 0.7}, .ease = 0.1}}, {4.05, "fear", {.look = DOWN, .blink = true, .ease = 0.06}}, {6.5, "dread", {.amount = 0.8, .look = V2{-0.4, -0.3}}}};
  f["YieldBound"] = {{0, "worried", {.look = DOWN}}, {{"struck", 0}, "wince", {.amount = 0.6, .look = V2{0.4, -0.3}, .ease = 0.08}}, {1.4, "worried", {.look = DOWN}}, {2.8, "pain", {.amount = 0.6, .look = DOWN, .ease = 0.08}}, {3.2, "sad", {.amount = 0.6, .look = DOWN}}};
  f["YieldKept"] = {{0, "sad", {.amount = 0.6, .look = DOWN}}, {0.75, "worried", {.look = V2{0.4, 0.4}}}, {2.7, "sad", {.amount = 0.6, .look = DOWN}}, {3.9, "strain", {.amount = 0.5, .look = DOWN, .dart = 0}}, {5.7, "wary", {.look = V2{-0.5, 0.2}}}, {7.4, "tired", {.amount = 0.6, .look = DOWN}}};
  f["BindHands"] = {{0, "stern", {.look = DOWN}}, {{"reach", -0.1}, "focus", {.look = DOWN, .dart = 0}}, {2.7, "effort", {.amount = 0.6, .look = DOWN}}, {{"release", 0}, "stern"}};
  f["YieldRise"] = {{0, "worried"}, {0.5, "effort", {.amount = 0.5}}, {1.2, "wary"}};
  f["FleeRun"] = {{0, "panic"}, {1.4, "fear", {.look = V2{0.6, 0}}}, {1.9, "terror", {.look = V2{0.9, 0}}}, {2.6, "panic", {.ease = 0.1}}};
  f["FleeCaught"] = {{0, "shock", {.ease = 0.03}}, {0.35, "terror", {.look = V2{0.7, 0}}}, {1.0, "plead"}};
  // nobody is at home in the eyes: wide, on one thing and at once on the next, never on what it is
  f["StarvedIdle"] = {{0, "ravenous", FIXED}, {1.2, "numb", {.look = V2{-0.5, 0}, .dart = 0}}, {2.6, "ravenous", FIXED}, {4.3, "snarl", {.amount = 0.4, .dart = 0}}, {5.2, "pain", {.amount = 0.5, .ease = 0.1}}, {6.4, "ravenous", {.look = V2{0.5, 0.1}, .dart = 0}}};
  f["StarvedWalk"] = over(4, {{0, "ravenous", FIXED}, {1.4, "numb", {.look = V2{-0.4, -0.2}, .dart = 0}}, {2.3, "ravenous", FIXED}, {3.2, "snarl", {.amount = 0.35, .dart = 0}}});
  f["StarvedRun"] = over(4, {{0, "ravenous", FIXED}, {1.75, "rage", {.amount = 0.5, .dart = 0, .ease = 0.06}}, {2.8, "numb", {.amount = 0.5, .dart = 0}}});
  f["StarvedGrab"] = {{0, "ravenous", FIXED}, {{"strike", -0.12}, "snarl", {.dart = 0, .ease = 0.05}}, {0.72, "ravenous", FIXED}};
  f["StarvedGrabReady"] = wound("ravenous", "snarl"), f["StarvedGrabHold"] = held("snarl", "ravenous");
  f["StarvedGrabStrike"] = {{0, "snarl", FIXED}, {{"strike", 0.02}, "grit", {.dart = 0, .ease = 0.04}}, {0.63, "ravenous", FIXED}};
  f["StarvedBite"] = {{0, "ravenous", FIXED}, {0.24, "snarl", {.dart = 0, .ease = 0.12}}, {{"strike", -0.24}, "rage", {.dart = 0, .ease = 0.07}}, {{"strike", 0}, "grit", {.dart = 0, .ease = 0.03}}, {1.52, "ravenous", FIXED}};
  f["StarvedBiteReady"] = wound("ravenous", "snarl"), f["StarvedBiteHold"] = held("snarl", "ravenous");
  f["StarvedBiteStrike"] = {{0, "snarl", FIXED}, {{"strike", -0.24}, "rage", {.dart = 0, .ease = 0.07}}, {{"strike", 0}, "grit", {.dart = 0, .ease = 0.03}}, {1.02, "ravenous", FIXED}};
  f["StarvedEatDown"] = {{0, "ravenous", {.look = DOWN, .dart = 0}}, {0.45, "bite", {.amount = 0.6, .look = DOWN, .dart = 0}}};
  f["StarvedEat"] = {{0, "chew", {.look = DOWN, .dart = 0}}, {0.75, "bite", {.amount = 0.6, .look = DOWN, .dart = 0, .ease = 0.08}}, {1.05, "chew", {.look = DOWN, .dart = 0}}, {1.7, "bite", {.amount = 0.6, .look = DOWN, .dart = 0, .ease = 0.08}}, {2.0, "chew", {.look = DOWN, .dart = 0}}, {3.1, "wary", {.look = V2{0.5, 0.4}, .ease = 0.08}}, {3.65, "snarl", {.amount = 0.4, .look = V2{-0.4, 0.4}, .ease = 0.08}}, {4.15, "bite", {.amount = 0.6, .look = DOWN, .dart = 0, .ease = 0.1}}};
  f["StarvedEatUp"] = {{0, "chew", {.look = DOWN, .dart = 0}}, {0.12, "wary", {.look = V2{0, 0.5}, .ease = 0.06}}, {0.6, "ravenous", FIXED}};
  // the one before the face is seen first, and is somebody's own; the rest comes after, and most of it does not yet
  f["StarvedReturn"] = {{0, "chew", {.look = DOWN, .dart = 0}}, {1.0, "numb", {.look = DOWN, .dart = 0}}, {2.0, "stunned", {.amount = 0.7, .look = V2{-0.2, -0.3}, .dart = 0}}, {2.65, "troubled", {.look = V2{-0.2, -0.4}}}, {3.3, "breath", {.look = DOWN, .blink = true}}, {4.3, "dazed", {.look = V2{-0.4, -0.1}, .blink = true}}, {4.95, "lost", {.look = V2{0, 0.1}, .dart = 0, .ease = 0.3}}, {5.6, "hurt", {.amount = 0.6, .look = V2{0, 0.1}, .dart = 0, .ease = 0.3}}};
  f["StarvedDazed"] = {{0, "lost", FIXED}, {1.2, "puzzled", {.amount = 0.6, .look = V2{0.6, 0.1}, .blink = true}}, {3.6, "lost", {.look = V2{-0.6, 0.1}}}, {5.3, "troubled", {.look = DOWN, .blink = true}}, {7.3, "dazed", {.amount = 0.5, .look = V2{0, 0.1}, .blink = true}}, {8.4, "worried", {.amount = 0.5, .dart = 0}}};
  f["KneesUp"] = {{0, "worried", {.amount = 0.5, .dart = 0}}, {0.35, "weary", {.look = DOWN, .blink = true}}, {1.45, "effort", {.amount = 0.6, .look = DOWN}}, {2.6, "breath", {.blink = true}}, {3.05, "puzzled", {.amount = 0.5}}};
  f["HandUpGive"] = {{0, "kind", {.look = DOWN}}, {1.5, "effort", {.amount = 0.5, .look = DOWN}}, {2.55, "relieved"}, {3.1, "kind"}};
  f["HandUpTake"] = {{0, "worried", {.amount = 0.5}}, {0.4, "hopeful", {.look = V2{0, 0.5}}}, {1.55, "effort", {.amount = 0.6}}, {2.6, "grateful"}, {3.15, "relieved", {.amount = 0.6}}};
  f["HelpUpGive"] = {{0, "worried", {.look = DOWN}}, {0.9, "focus", {.look = DOWN}}, {2.3, "kind"}, {2.8, "effort", {.amount = 0.7}}, {3.7, "relieved"}};
  f["HelpUpTake"] = {{0, "pain", {.amount = 0.7}}, {0.7, "relieved", {.amount = 0.6}}, {1.5, "wince", {.amount = 0.6}}, {2.3, "hopeful"}, {2.8, "effort"}, {3.6, "grateful"}};
  f["HelpUpTakeFront"] = {{0, "pain", {.amount = 0.7}}, {0.7, "relieved", {.amount = 0.6}}, {1.5, "wince", {.amount = 0.6}}, {2.3, "strain", {.amount = 0.6}}, {2.8, "effort"}, {3.6, "grateful"}};
  f["HelpUpTakeSide"] = {{0, "pain", {.amount = 0.7}}, {0.7, "relieved", {.amount = 0.6}}, {1.5, "wince", {.amount = 0.6}}, {2.3, "strain", {.amount = 0.6}}, {2.8, "effort"}, {3.6, "grateful"}};
  f["Slain"] = {{0, "shock", {.ease = 0.02}}, {0.3, "numb", {.dart = 0, .ease = 0.2}}, {{"land", 0}, "out", {.dart = 0, .ease = 0.3}}};
  f["Knockdown"] = {{0, "shock", {.ease = 0.02}}, {0.2, "pain"}, {{"land", -0.05}, "wince", {.ease = 0.03}}, {{"land", 0.3}, "dazed", {.ease = 0.3}}};
  f["GetUp"] = {{0, "dazed"}, {0.4, "pain", {.amount = 0.6}}, {0.9, "effort"}, {1.4, "angry", {.amount = 0.6}}};
  f["GetUpFront"] = {{0, "out", {.amount = 0.6}}, {0.4, "wince", {.amount = 0.6}}, {1, "strain", {.amount = 0.7}}, {1.6, "breath"}};
  f["HitBehind"] = {{0, "surprise", {.ease = 0.02}}, {0.1, "wince", {.ease = 0.04}}, {0.36, "pain", {.amount = 0.7, .ease = 0.1}}, {0.56, "angry", {.amount = 0.6}}};
  f["HitSide"] = {{0, "wince", {.ease = 0.02}}, {0.3, "pain", {.amount = 0.7, .ease = 0.1}}, {0.55, "angry", {.amount = 0.6}}};
  f["Rooted"] = {{0, "worried", {.look = DOWN}}, {0.4, "strain", {.look = DOWN, .ease = 0.1}}, {1.08, "puff", {.look = DOWN}}, {1.5, "effort", {.look = DOWN}}, {1.8, "strain", {.look = DOWN, .ease = 0.1}}, {2.36, "puff", {.look = DOWN}}, {2.8, "fear", {.amount = 0.6, .look = V2{0.4, 0.1}}}};
  // nobody at home: the eyes on nothing, and once they nearly fall shut
  f["Dazed"] = {{0, "blank", {.dart = 0}}, {2.4, "numb", {.look = DOWN, .dart = 0, .ease = 0.6}}, {3.9, "blank", {.look = V2{0, 0.2}, .dart = 0, .blink = true, .ease = 0.3}}};
  f["WoundedStand"] = {{0, "pain", {.amount = 0.7, .look = V2{0, -0.4}}}, {0.7, "tired", {.look = V2{0, 0.2}}}, {2.2, "pain", {.amount = 0.6}}, {2.95, "wince", {.ease = 0.05}}, {3.5, "pain", {.amount = 0.9}}, {4.4, "puff"}};
  f["KnockedBack"] = {{0, "wince", {.ease = 0.02}}, {0.16, "shock", {.ease = 0.05}}, {{"land", -0.03}, "strain", {.ease = 0.04}}, {0.85, "pain", {.amount = 0.6}}, {1.15, "angry", {.amount = 0.6}}};
  f["PulledIn"] = {{0, "shock", {.ease = 0.02}}, {0.24, "fear", {.look = DOWN, .ease = 0.08}}, {{"land", -0.03}, "strain", {.ease = 0.04}}, {0.9, "puff"}, {1.15, "wary"}};
  // seeing stars: the eyes go round
  f["Stunned"] = {{0, "dazed", {.look = V2{0.7, 0.4}, .dart = 0}}, {0.5, "dazed", {.look = V2{-0.4, 0.7}, .dart = 0}}, {1, "out", {.amount = 0.5, .look = V2{-0.7, -0.3}, .dart = 0}}, {1.5, "dazed", {.look = V2{0.4, -0.6}, .dart = 0}}};
}

void fromAfar(Named<FaceRows>& f) {
  // ---- from a distance ----
  f["WandCast"] = {{0, "focus", FIXED}, {0.25, "stern", {.amount = 0.7, .ease = 0.2}}, {{"launch", -0.1}, "shout", {.ease = 0.04}}, {{"launch", 0.3}, "stern"}, {1.35, "calm"}};
  // ---- ropes, wheels and water, and what is done with others ----
  f["Lead"] = over(1, {{0, "calm"}, {0.55, "content", {.amount = 0.4}}});
  f["ClimbRope"] = over(1, {{0, "effort", {.amount = 0.7, .look = V2{0, 0.6}, .dart = 0}}, {0.45, "strain", {.amount = 0.6, .look = V2{0, 0.5}, .dart = 0}}});
  f["Rappel"] = over(1, {{0, "focus", {.look = V2{-0.3, -0.6}, .dart = 0}}, {0.3, "effort", {.amount = 0.6, .look = V2{-0.2, -0.5}, .dart = 0}}, {0.5, "wary", {.look = V2{-0.2, -0.7}, .dart = 0}}});
  f["ZipLine"] = over(3, {{0, "glee", {.look = V2{0, -0.1}}}, {1.6, "grin", {.look = V2{0, 0.1}}}});
  f["Parachute"] = over(1, {{0, "awe", {.amount = 0.5, .look = V2{0.4, -0.5}}}, {0.4, "focus", {.look = V2{-0.4, -0.5}}}, {0.75, "content", {.amount = 0.6, .look = V2{0, -0.4}}}});
  f["Ski"] = over(2, {{0, "focus", {.look = V2{0, 0.1}, .dart = 0.4}}, {0.8, "effort", {.amount = 0.4, .look = V2{0, 0.1}}}, {1.3, "grin", {.amount = 0.6, .look = V2{0, 0.1}}}});
  f["Skate"] = over(3, {{0, "focus", {.look = V2{0, 0.2}}}, {1.4, "breath", {.amount = 0.4, .look = V2{0, 0.2}}}, {2.2, "content", {.amount = 0.6, .look = V2{0, 0.2}}}});
  f["Dive"] = {{0, "focus", {.look = V2{0, -0.4}, .dart = 0}}, {0.36, "effort", {.look = V2{0, 0.2}, .dart = 0, .ease = 0.1}}, {0.95, "puff", {.ease = 0.1}}, {2.1, "breath", {.amount = 0.7}}};
  f["RidePillion"] = over(8, {{0, "content"}, {2.6, "grin"}, {4.4, "alarm", {.amount = 0.4}}, {5.2, "laugh", {.amount = 0.6}}, {6.6, "smile"}});
  f["Mount"] = {{0, "focus", {.look = V2{-0.6, 0}, .dart = 0}}, {0.78, "effort", {.amount = 0.7, .dart = 0}}, {1.8, "content"}};
  f["Dismount"] = {{0, "focus", {.look = V2{0, -0.4}}}, {0.7, "effort", {.amount = 0.4, .look = V2{-0.2, -0.6}, .dart = 0}}, {1.6, "calm"}};
  f["DriveCart"] = over(3, {{0, "calm", {.look = V2{0, 0.05}}}, {0.7, "peer", {.amount = 0.6, .look = V2{0.2, 0.1}}}, {1.55, "shout", {.amount = 0.4}}, {1.75, "content", {.amount = 0.6}}});
  f["Waltz"] = over(3, {{0, "smile"}, {1.4, "content", {.look = V2{0.2, 0.1}}}, {2.4, "fond"}});
  f["WaltzFollow"] = over(3, {{0, "content", {.look = V2{0.3, 0.15}}}, {1.2, "smile"}, {2.2, "laugh", {.amount = 0.5}}});
  f["RingDance"] = over(2, {{0, "laugh", {.amount = 0.6}}, {0.7, "grin"}, {1.3, "smile"}});
  f["FolkDance"] = over(2, {{0, "grin"}, {0.8, "effort", {.amount = 0.4}}, {1.2, "laugh", {.amount = 0.7}}});
  f["Auction"] = over(1, {{0, "call", {.look = V2{0.3, 0}}}, {0.34, "eager", {.look = V2{-0.3, 0}}}, {0.62, "call", {.amount = 0.9}}, {0.8, "stern", {.look = V2{-0.2, -0.4}, .dart = 0}}, {0.9, "grin", {.amount = 0.7}}});
  f["Dress"] = over(1, {{0, "calm"}, {0.1, "focus", {.amount = 0.4, .look = V2{0, -0.7}}}, {0.27, "wince", {.amount = 0.4, .blink = true}}, {0.42, "calm", {.look = V2{0, 0.1}}}, {0.5, "focus", {.amount = 0.4, .look = V2{0, -0.7}}}, {0.82, "content", {.look = V2{0, 0.1}}}});
  f["CarryBody"] = over(2, {{0, "effort", {.amount = 0.6}}, {0.7, "puff", {.amount = 0.5}}, {1.2, "focus", {.amount = 0.6, .look = V2{0.3, 0}}}, {1.6, "puff", {.amount = 0.6}}});
  f["CarriedBody"] = over(1, {{0, "asleep"}, {0.5, "dazed", {.amount = 0.4}}});
  f["SitLap"] = over(1, {{0, "content", {.amount = 0.7}}, {0.12, "curious", {.amount = 0.6, .look = V2{-0.4, -0.1}}}, {0.39, "smile", {.amount = 0.7, .look = V2{0.4, 0.4}}}, {0.61, "content", {.look = V2{0, -0.4}}}, {0.83, "calm", {.blink = true}}});
  f["OnArm"] = over(1, {{0, "content", {.amount = 0.6}}, {0.11, "curious", {.amount = 0.6, .look = V2{0.5, 0.1}}}, {0.43, "fond", {.amount = 0.7, .look = V2{-0.2, 0.3}}}, {0.7, "interest", {.amount = 0.5, .look = V2{0.4, -0.1}}}});
  f["HoldChild"] = over(1, {{0, "calm", {.look = V2{0.1, 0}}}, {0.18, "fond", {.look = V2{0.6, -0.1}}}, {0.6, "smile", {.amount = 0.5, .look = V2{0, 0}}}, {0.85, "calm", {.blink = true}}});
  f["InArms"] = over(1, {{0, "asleep"}, {0.55, "peace", {.ease = 1}}});
  f["BearInArms"] = over(1, {{0, "effort", {.amount = 0.4}}, {0.16, "worried", {.amount = 0.7, .look = V2{-0.4, -0.6}}}, {0.58, "focus", {.amount = 0.5, .look = V2{0, 0}}}, {0.84, "breath", {.amount = 0.4, .blink = true}}});
  f["BorneByTwo"] = over(1, {{0, "asleep"}, {0.5, "peace", {.amount = 0.8, .ease = 1}}});
  f["BearShoulders"] = over(1, {{0, "effort", {.amount = 0.5, .look = V2{0.2, -0.3}}}, {0.4, "breath", {.amount = 0.5, .look = V2{0, -0.7}}}, {0.7, "focus", {.amount = 0.6, .look = V2{0.2, 0}}}});
  f["LeanOn"] = over(1, {{0, "weary", {.look = V2{0, -0.7}}}, {0.35, "wince", {.amount = 0.6, .look = V2{0, -0.6}}}, {0.55, "weary", {.look = V2{0.1, -0.5}, .blink = true}}, {0.8, "breath", {.amount = 0.5, .look = V2{0, -0.7}}}});
  f["BearLegs"] = over(1, {{0, "effort", {.amount = 0.5}}, {0.45, "breath", {.amount = 0.5, .look = V2{0.2, -0.2}}}, {0.7, "focus", {.amount = 0.6}}});
  f["BearPole"] = over(1, {{0, "effort", {.amount = 0.4, .look = V2{0, -0.2}}}, {0.24, "calm", {.look = V2{0.2, -0.4}}}, {0.6, "breath", {.amount = 0.4}}, {0.8, "focus", {.amount = 0.5, .blink = true}}});
  f["PropUp"] = over(1, {{0, "focus", {.amount = 0.5}}, {0.22, "worried", {.amount = 0.6, .look = V2{-0.6, -0.1}}}, {0.57, "effort", {.amount = 0.4, .look = V2{0, 0}}}, {0.8, "calm", {.blink = true}}});
  f["StandGrave"] = over(1, {{0, "sad", {.amount = 0.6, .look = V2{0, -0.7}}}, {0.12, "grief", {.amount = 0.5, .look = V2{-0.1, -0.8}, .ease = 0.8}}, {0.215, "sad", {.amount = 0.5, .look = V2{0, -0.5}, .blink = true, .ease = 0.6}}, {0.31, "grief", {.amount = 0.7, .look = V2{0.1, -0.7}, .ease = 1}}, {0.4, "calm", {.look = V2{0.4, 0.2}, .ease = 0.5}}, {0.47, "lost", {.amount = 0.6, .look = V2{0.2, 0}, .ease = 0.6}}, {0.525, "grief", {.amount = 0.6, .look = V2{0, -0.7}, .ease = 0.8}}, {0.59, "tearful", {.amount = 0.6, .look = V2{0, -0.6}, .blink = true}}, {0.65, "grief", {.amount = 0.8, .look = V2{0, -0.8}, .ease = 0.8}}, {0.775, "calm", {.look = V2{-0.4, 0.2}, .blink = true, .ease = 0.5}}, {0.85, "weary", {.amount = 0.6, .look = V2{-0.1, -0.4}, .ease = 0.8}}, {0.93, "sad", {.amount = 0.6, .look = V2{0, -0.7}, .ease = 0.8}}});
  f["SitCold"] = over(1, {{0, "cold", {.amount = 0.5, .look = V2{0, -0.4}}}, {0.055, "wary", {.amount = 0.5, .look = V2{0.4, 0.1}}}, {0.11, "cold", {.look = V2{0, -0.5}}}, {0.17, "weary", {.amount = 0.7, .look = V2{0, -0.6}, .ease = 0.6}}, {0.24, "cold", {.amount = 0.6, .look = V2{0.1, -0.6}}}, {0.34, "wary", {.amount = 0.6, .look = V2{-0.5, 0.1}, .blink = true}}, {0.375, "cold", {.look = V2{-0.2, -0.3}}}, {0.46, "weary", {.look = V2{0, -0.6}, .ease = 0.8}}, {0.61, "puff", {.amount = 0.7, .look = V2{0, -0.7}}}, {0.64, "cold", {.amount = 0.6, .look = V2{0, -0.7}}}, {0.655, "puff", {.amount = 0.7, .look = V2{0, -0.7}}}, {0.69, "calm", {.look = V2{0, -0.5}, .blink = true, .ease = 0.5}}, {0.755, "wary", {.amount = 0.6, .look = V2{0.6, 0.1}}}, {0.825, "cold", {.amount = 0.7, .look = V2{0.1, -0.3}}}, {0.9, "weary", {.look = V2{0, -0.6}, .ease = 0.8}}});
  f["LieSick"] = over(1, {{0, "sick", {.amount = 0.5, .look = V2{0, -0.2}}}, {0.2, "weary", {.look = V2{0.4, 0}, .blink = true, .ease = 0.6}}, {0.36, "fond", {.amount = 0.4, .look = V2{0.5, 0}, .ease = 0.6}}, {0.5, "weary", {.look = V2{0.3, -0.2}, .ease = 0.6}}, {0.62, "pain", {.amount = 0.35, .look = V2{0, 0.2}, .ease = 0.4}}, {0.74, "asleep", {.amount = 0.8, .ease = 0.9}}, {0.9, "sick", {.amount = 0.5, .look = V2{0, 0.1}, .ease = 0.6}}});
  f["LastBreath"] = {{0, "sick", {.amount = 0.5, .look = V2{0, 0}}}, {1.6, "weary", {.look = V2{0.2, 0}, .ease = 0.8}}, {4.4, "weary", {.look = V2{0, 0.2}, .ease = 0.6}}, {5.5, "pain", {.amount = 0.4, .look = V2{0, 0.3}, .ease = 0.4}}, {6.9, "peace", {.amount = 0.8, .look = V2{0, 0.1}, .dart = 0, .ease = 0.9}}, {9.2, "out", {.look = V2{0, 0}, .dart = 0, .ease = 1}}};
  f["SitBedside"] = over(1, {{0, "sad", {.amount = 0.5, .look = V2{0.4, -0.5}}}, {0.14, "worried", {.amount = 0.6, .look = V2{0.4, -0.5}}}, {0.27, "calm", {.look = V2{0, -0.4}, .blink = true, .ease = 0.5}}, {0.4, "grief", {.amount = 0.6, .look = V2{-0.1, -0.7}, .ease = 0.8}}, {0.5, "fond", {.amount = 0.5, .look = V2{0.5, -0.5}, .ease = 0.6}}, {0.6, "weary", {.amount = 0.6, .look = V2{0.4, -0.5}, .blink = true, .ease = 0.5}}, {0.72, "fond", {.amount = 0.6, .look = V2{0.5, -0.4}, .ease = 0.6}}, {0.88, "sad", {.amount = 0.5, .look = V2{0.4, -0.5}, .ease = 0.6}}});
  f["LowerRope"] = over(4, {{0, "effort", {.amount = 0.6, .look = V2{0, -0.7}, .dart = 0.2}}, {1.3, "sad", {.amount = 0.6, .look = V2{0, -0.8}, .ease = 0.4}}, {2.6, "strain", {.amount = 0.45, .look = V2{0, -0.7}}}, {3.3, "breath", {.amount = 0.5, .look = V2{0, -0.7}}}});
  f["PileStone"] = over(1, {{0, "sad", {.amount = 0.6, .look = V2{0, -0.6}}}, {0.1, "calm", {.look = V2{-0.6, -0.7}}}, {0.27, "effort", {.amount = 0.4, .look = V2{-0.2, -0.6}}}, {0.45, "focus", {.amount = 0.5, .look = V2{0, -0.7}}}, {0.72, "sad", {.amount = 0.7, .look = V2{0, -0.8}, .blink = true, .ease = 0.5}}});
  f["TakeSlow"] = {{0, "wary", {.look = V2{-0.1, -0.4}, .dart = 0.4}}, {1.35, "plead", {.look = V2{0, 0.4}, .dart = 0.2, .ease = 0.3}}, {2.2, "ravenous", {.amount = 0.5, .look = V2{-0.1, -0.5}, .dart = 0}}, {3.3, "relieved", {.look = V2{0, 0.3}, .ease = 0.4}}, {4.4, "ravenous", {.amount = 0.6, .look = V2{0, -0.8}, .ease = 0.3}}};
  f["EatHungry"] = over(1, {{0, "ravenous", {.look = V2{0, -0.8}, .dart = 0}}, {0.05, "bite", {.look = V2{0, -0.8}, .ease = 0.06}}, {0.13, "chew", {.look = V2{0, -0.7}, .dart = 0.2}}, {0.21, "bite", {.look = V2{0, -0.8}, .ease = 0.06}}, {0.3, "chew", {.look = V2{0, -0.7}}}, {0.37, "bite", {.look = V2{0, -0.8}, .ease = 0.06}}, {0.47, "chew", {.look = V2{0, -0.5}}}, {0.6, "wary", {.amount = 0.6, .look = V2{0.5, 0.2}}}, {0.74, "chew", {.look = V2{-0.3, 0}}}, {0.86, "relieved", {.amount = 0.5, .blink = true, .ease = 0.3}}});
  f["WalkLaden"] = over(6, {{0, "effort", {.amount = 0.6, .look = V2{0, -0.3}}}, {1.6, "puff", {.amount = 0.6, .look = V2{0, -0.4}}}, {2.4, "strain", {.amount = 0.5, .look = V2{0, 0.2}}}, {4, "weary", {.look = V2{0, -0.4}, .blink = true}}, {5.1, "puff", {.amount = 0.5, .look = V2{0, 0.1}}}});
  f["PlayGround"] = over(1, {{0, "curious", {.amount = 0.6, .look = V2{-0.3, -0.6}}}, {0.1, "smile", {.amount = 0.4, .look = V2{0, -0.5}}}, {0.25, "focus", {.amount = 0.5, .look = V2{0.1, -0.6}}}, {0.4, "interest", {.amount = 0.6, .look = V2{0, 0.1}}}, {0.48, "focus", {.amount = 0.6, .look = V2{-0.1, -0.7}}}, {0.7, "smile", {.amount = 0.7, .look = V2{-0.1, -0.6}}}, {0.84, "curious", {.look = V2{-0.5, 0.4}, .blink = true}}, {0.94, "calm", {.look = V2{-0.2, -0.5}}}});
  f["MimeWall"] = over(1, {{0, "puzzled"}, {0.3, "amazed", {.amount = 0.7, .look = V2{0, 0.5}}}, {0.55, "wary", {.look = V2{-0.4, 0}}}, {0.8, "alarm", {.amount = 0.5}}});
  f["Fold"] = {{0, "calm", {.look = V2{0.2, -0.7}}}, {1.5, "focus", {.look = V2{0, -0.7}}}, {3.5, "content", {.look = V2{0, -0.5}}}};
  f["Shear"] = over(2, {{0, "focus", {.look = V2{0, -0.7}, .dart = 0}}, {0.6, "effort", {.amount = 0.5, .look = V2{0, -0.7}, .dart = 0}}, {1.55, "breath", {.amount = 0.4, .look = V2{0, -0.6}}}});
  f["Iron"] = over(1, {{0, "calm", {.look = V2{-0.2, -0.75}}}, {0.3, "focus", {.amount = 0.5, .look = V2{0, -0.75}, .dart = 0}}, {0.62, "breath", {.amount = 0.4, .look = V2{0.1, -0.7}, .blink = true}}});
  f["Spin"] = over(1, {{0, "focus", {.look = V2{0.2, -0.7}, .dart = 0}}, {0.3, "calm", {.look = V2{0.2, 0.05}}}, {0.62, "content", {.amount = 0.5, .look = V2{0.15, 0.1}, .blink = true}}});
  f["Knit"] = over(1, {{0, "calm", {.look = V2{0, -0.75}, .dart = 0.2}}, {0.44, "interest", {.amount = 0.6, .look = V2{0.3, 0.1}}}, {0.58, "smile", {.amount = 0.5, .look = V2{0.3, 0.1}}}, {0.78, "focus", {.amount = 0.4, .look = V2{0, -0.75}, .dart = 0}}});
  f["Comb"] = over(1, {{0, "calm", {.look = V2{0.1, -0.1}}}, {0.33, "wince", {.amount = 0.4, .blink = true}}, {0.45, "calm", {.look = V2{-0.2, 0}}}, {0.75, "content", {.amount = 0.6}}});
  f["Shave"] = over(1, {{0, "focus", {.look = V2{0.3, -0.1}, .dart = 0}}, {0.3, "focus", {.amount = 0.7, .look = V2{0.35, -0.1}, .dart = 0}}, {0.55, "strain", {.amount = 0.3, .look = V2{0.3, -0.5}, .dart = 0}}, {0.78, "calm", {.look = V2{-0.4, -0.5}, .blink = true}}});
  f["RingBell"] = over(4, {{0, "calm", {.look = V2{0.2, 0.05}}}, {1.5, "call", {.look = V2{-0.3, 0.1}, .talk = true}}, {2.8, "stern", {.amount = 0.4, .look = V2{0.3, 0.05}}}});
  f["Cradle"] = over(1, {{0, "tender", {.amount = 0.7, .look = V2{0.4, -0.75}}}, {0.3, "hush", {.amount = 0.6, .look = V2{0.4, -0.75}}}, {0.55, "calm", {.look = V2{-0.2, 0.1}, .blink = true}}, {0.8, "fond", {.amount = 0.5, .look = V2{0.4, -0.75}}}});
  f["Stamp"] = over(1, {{0, "bored", {.amount = 0.6, .look = V2{-0.4, -0.7}}}, {0.42, "effort", {.amount = 0.4, .look = V2{0, -0.75}, .dart = 0}}, {0.66, "calm", {.look = V2{0.2, -0.7}, .blink = true}}});
  f["PaintPicture"] = {{0, "focus", {.look = V2{0, -0.7}, .dart = 0}}, {1.5, "focus", {.amount = 0.8, .look = V2{0, -0.1}, .dart = 0}}, {5.4, "doubt", {.amount = 0.6, .look = V2{0, -0.1}, .dart = 0.4}}, {6.5, "content", {.look = V2{0, -0.1}}}, {8.2, "calm", {.look = V2{0, -0.7}, .blink = true}}};
  f["SipTea"] = {{0, "calm", {.look = V2{0, 0.05}}}, {0.9, "kiss", {.amount = 0.4, .look = V2{0, -0.6}, .dart = 0}}, {2.5, "content", {.amount = 0.7, .look = V2{0.2, 0.05}, .blink = true}}, {4, "interest", {.amount = 0.4, .look = V2{0.2, 0}}}};
  f["GrindQuern"] = over(4, {{0, "effort", {.amount = 0.4, .look = V2{0, -0.8}, .dart = 0}}, {1.2, "breath", {.amount = 0.4, .look = V2{0, -0.7}}}, {2.2, "effort", {.amount = 0.55, .look = V2{0, -0.8}, .dart = 0}}, {3.3, "puff", {.amount = 0.5, .look = V2{0.1, -0.7}, .blink = true}}});
  f["WashClothes"] = over(1, {{0, "effort", {.amount = 0.5, .look = V2{0, -0.8}, .dart = 0}}, {0.42, "strain", {.amount = 0.35, .look = V2{0, -0.8}, .dart = 0}}, {0.68, "puff", {.amount = 0.6, .look = V2{0, -0.7}, .blink = true}}});
  f["Dust"] = over(1, {{0, "whistle", {.amount = 0.5, .look = V2{-0.2, 0.2}}}, {0.45, "focus", {.amount = 0.6, .look = V2{0, 0.35}, .dart = 0}}, {0.75, "calm", {.look = V2{-0.1, 0.2}, .blink = true}}});
  f["Churn"] = over(4, {{0, "effort", {.amount = 0.35, .look = V2{0, -0.7}, .dart = 0}}, {1.2, "breath", {.amount = 0.4, .look = V2{0.1, -0.6}}}, {2.1, "calm", {.look = V2{0.4, 0}, .blink = true}}, {3.1, "puff", {.amount = 0.4, .look = V2{0, -0.7}}}});
  f["Plough"] = over(4, {{0, "effort", {.amount = 0.4, .look = V2{0, -0.4}, .dart = 0}}, {1.3, "steady", {.amount = 0.5, .look = V2{0, 0}}}, {2.4, "breath", {.amount = 0.5, .look = V2{0.1, -0.4}, .blink = true}}});
  f["Winnow"] = over(3, {{0, "steady", {.amount = 0.5, .look = V2{0, -0.6}}}, {1.1, "calm", {.look = V2{0, -0.4}, .blink = true}}, {2.1, "puff", {.amount = 0.4, .look = V2{0, -0.6}}}});
  f["Bore"] = over(2, {{0, "effort", {.amount = 0.5, .look = V2{0, -0.75}, .dart = 0}}, {1.0, "focus", {.amount = 0.6, .look = V2{0, -0.75}, .dart = 0}}, {1.6, "breath", {.amount = 0.4, .look = V2{0.1, -0.7}, .blink = true}}});
  f["Plane"] = over(3, {{0, "focus", {.amount = 0.6, .look = V2{0, -0.7}, .dart = 0}}, {1.1, "effort", {.amount = 0.4, .look = V2{0, -0.7}, .dart = 0}}, {2.2, "puff", {.amount = 0.4, .look = V2{0.1, -0.7}, .blink = true}}});
  f["File"] = over(3, {{0, "focus", {.amount = 0.6, .look = V2{0, -0.75}, .dart = 0}}, {1.2, "steady", {.amount = 0.6, .look = V2{0, -0.75}, .dart = 0}}, {2.3, "breath", {.amount = 0.4, .look = V2{0.1, -0.7}, .blink = true}}});
  f["Weave"] = over(1, {{0, "focus", {.amount = 0.5, .look = V2{0.3, -0.3}, .dart = 0.2}}, {0.4, "calm", {.look = V2{0, -0.4}, .blink = true}}, {0.7, "focus", {.amount = 0.4, .look = V2{-0.3, -0.4}, .dart = 0.2}}});
  f["ThrowPot"] = over(1, {{0, "focus", {.amount = 0.7, .look = V2{0, -0.75}, .dart = 0}}, {0.45, "calm", {.look = V2{0, -0.7}, .blink = true}}, {0.72, "smile", {.amount = 0.4, .look = V2{0.1, -0.5}}}});
  f["Pan"] = over(1, {{0, "focus", {.amount = 0.5, .look = V2{0, -0.75}, .dart = 0}}, {0.6, "steady", {.amount = 0.6, .look = V2{0, -0.7}}}, {0.76, "interest", {.amount = 0.8, .look = V2{0, -0.7}}}, {0.92, "calm", {.look = V2{0, -0.7}, .blink = true}}});
  f["SetTrap"] = over(1, {{0, "calm", {.look = V2{0, -0.6}}}, {0.2, "effort", {.amount = 0.7, .look = V2{0, -0.75}, .dart = 0}}, {0.5, "wince", {.amount = 0.6, .look = V2{0, -0.75}, .dart = 0}}, {0.72, "breath", {.amount = 0.6, .look = V2{0, -0.6}, .blink = true}}});
  f["Atlatl"] = over(1, {{0, "focus", {.amount = 0.6, .look = V2{0, 0.1}, .dart = 0}}, {0.3, "effort", {.amount = 0.8, .look = V2{0, 0.1}, .dart = 0}}, {0.6, "steady", {.amount = 0.5, .look = V2{0, 0.05}}}});
  f["Falcon"] = over(1, {{0, "calm", {.look = V2{0.5, 0}}}, {0.2, "interest", {.amount = 0.5, .look = V2{-0.3, 0.2}}}, {0.38, "wince", {.amount = 0.5, .look = V2{0.5, 0}}}, {0.62, "fond", {.amount = 0.6, .look = V2{0.45, -0.05}}}});
  f["Pole"] = over(1, {{0, "calm", {.look = V2{0, 0}}}, {0.36, "effort", {.amount = 0.4, .look = V2{0.1, -0.1}}}, {0.8, "breath", {.amount = 0.4, .look = V2{0, 0}, .blink = true}}});
  f["Steer"] = over(1, {{0, "steady", {.amount = 0.4, .look = V2{0, 0.05}}}, {0.28, "calm", {.look = V2{0.1, 0.5}}}, {0.45, "steady", {.amount = 0.4, .look = V2{0, 0}}}, {0.72, "calm", {.look = V2{-0.4, 0}, .blink = true}}});
  f["Couch"] = over(8, {{0, "focus", {.amount = 0.8, .dart = 0}}, {3, "effort", {.amount = 0.6, .dart = 0}}, {5, "rage", {.amount = 0.5, .dart = 0}}});
  f["ShoulderFire"] = {{0, "focus", {.amount = 0.7, .dart = 0}}, {{"launch", -0.12}, "wince", {.amount = 0.7, .dart = 0}}, {{"launch", 0.4}, "steady", {.look = V2{0, 0.1}}}, {2.2, "calm"}};
}

void atLeisure(Named<FaceRows>& f) {
  // ---- rites, play and the crafts ----
  f["SwingCenser"] = over(2, {{0, "peace", {.amount = 0.7, .look = V2{0, -0.2}}}, {1, "calm", {.look = V2{0.1, -0.3}, .blink = true}}});
  f["CastLots"] = {{0, "peace", {.amount = 0.8}}, {1.2, "focus", {.look = V2{0, -0.5}, .dart = 0}}, {2.5, "curious", {.look = V2{0, -0.7}}}, {3.95, "surprise", {.amount = 0.4, .look = V2{0.1, -0.7}, .dart = 0}}, {5.1, "stern", {.amount = 0.6, .look = V2{0, -0.6}}}};
  f["Shake"] = over(3, {{0, "smile", {.amount = 0.6}}, {1, "grin", {.amount = 0.5, .look = V2{0.3, 0.1}}}, {2, "peace", {.amount = 0.6, .blink = true}}});
  f["HoldRegalia"] = over(1, {{0, "stern", {.amount = 0.6, .look = V2{-0.2, 0.05}}}, {0.45, "calm", {.look = V2{0.2, 0.05}, .blink = true}}, {0.8, "proud", {.amount = 0.5, .look = V2{0, 0.1}}}});
  f["Serve"] = {{0, "focus", FIXED}, {{"strike", -0.75}, "focus", {.look = V2{0, 0.6}, .dart = 0}}, {{"strike", -0.12}, "effort", {.look = V2{0, 0.6}, .dart = 0, .ease = 0.05}}, {{"strike", 0.3}, "focus", {.look = V2{0, 0.1}}}, {2.8, "calm"}};
  f["Swing"] = {{0, "focus", {.amount = 0.7, .look = V2{0, -0.5}, .dart = 0}}, {{"strike", -0.18}, "effort", {.amount = 0.7, .look = V2{0, -0.5}, .dart = 0, .ease = 0.05}}, {{"strike", 0.3}, "curious", {.look = V2{0.4, 0.3}, .dart = 0}}, {2.8, "content"}};
  f["PressBar"] = over(1, {{0, "breath", {.amount = 0.6}}, {0.12, "effort", {.amount = 0.8, .dart = 0}}, {0.36, "wince", {.amount = 0.6, .dart = 0}}, {0.56, "effort", {.amount = 0.6}}, {0.84, "puff", {.amount = 0.6}}});
  f["PlayTrumpet"] = over(1, {{0, "breath", {.ease = 0.1}}, {0.08, "puff", {.look = V2{0, 0.2}, .dart = 0, .ease = 0.06}}, {0.88, "peace", {.amount = 0.5, .blink = true}}});
  f["Signal"] = over(1, {{0, "focus", {.amount = 0.5, .look = V2{0, 0.1}}}, {0.4, "calm", {.look = V2{0.1, 0.1}, .blink = true}}, {0.6, "focus", {.amount = 0.5}}, {0.86, "calm", {.look = V2{-0.2, 0}, .blink = true}}});
  f["Blow"] = {{0, "focus", {.amount = 0.5, .look = V2{0, -0.5}}}, {0.6, "puff", {.look = V2{0, -0.4}, .dart = 0}}, {2.4, "breath", {.look = V2{0, -0.5}}}, {2.8, "curious", {.amount = 0.4, .look = V2{0, -0.6}, .blink = true}}, {3.4, "puff", {.look = V2{0, -0.4}, .dart = 0}}, {5.1, "breath", {.look = V2{0, -0.5}}}, {5.7, "content", {.amount = 0.6, .look = V2{0.1, -0.6}, .blink = true}}, {7.2, "calm", {.look = V2{0, -0.6}}}};
  f["Plunge"] = {{0, "resolve", {.look = V2{0, -0.5}}}, {0.8, "worried", {.look = V2{0.5, 0}}}, {1.5, "resolve", {.look = V2{0, -0.4}}}, {{"strike", -0.12}, "wince", {.dart = 0, .ease = 0.06}}, {3.0, "worried", {.amount = 0.7, .look = V2{0, 0.1}}}, {3.7, "surprise", {.amount = 0.6, .look = V2{0, 0.2}}}};
  f["SkipRope"] = over(8, {{0, "smile", {.amount = 0.7, .look = V2{0, 0.1}}}, {3, "grin", {.amount = 0.6}}, {5.5, "effort", {.amount = 0.3, .look = V2{0, 0.1}, .blink = true}}});
  f["FlyKite"] = over(1, {{0, "smile", {.amount = 0.6, .look = V2{0, 0.6}, .dart = 0.4}}, {0.32, "effort", {.amount = 0.3, .look = V2{-0.2, 0.7}}}, {0.6, "delight", {.amount = 0.7, .look = V2{0.2, 0.6}, .blink = true}}});
  f["PlayBagpipes"] = over(1, {{0, "puff", {.amount = 0.8, .look = V2{0, 0.1}, .dart = 0}}, {0.28, "breath", {.amount = 0.5}}, {0.5, "puff", {.amount = 0.8, .blink = true}}, {0.78, "breath", {.amount = 0.5}}});
  f["PlayAccordion"] = over(1, {{0, "content", {.amount = 0.7, .look = V2{-0.2, -0.3}}}, {0.25, "peace", {.amount = 0.7, .look = V2{0.3, 0}}}, {0.5, "smile", {.amount = 0.6, .look = V2{-0.1, 0.1}, .blink = true}}, {0.8, "content", {.amount = 0.8, .look = V2{0.2, -0.2}}}});
  f["ListenChest"] = {{0, "intent", {.amount = 0.5, .look = V2{0.3, -0.4}, .dart = 0.3}}, {2.3, "calm", {.look = V2{0, -0.4}, .blink = true}}, {2.9, "intent", {.amount = 0.6, .look = V2{-0.4, -0.3}, .dart = 0.3}}, {5.3, "calm", {.look = V2{0, -0.3}, .blink = true}}};
  f["Dowse"] = over(1, {{0, "focus", {.look = V2{0, -0.8}, .dart = 0.15}}, {0.4, "focus", {.look = V2{0.1, -0.8}, .blink = true}}, {0.48, "surprise", {.amount = 0.45, .look = V2{0, -0.8}}}, {0.62, "smile", {.amount = 0.5, .look = V2{0, -0.6}}}, {0.9, "focus", {.look = V2{0, -0.8}, .blink = true}}});
  f["PickLitter"] = over(1, {{0, "calm", {.look = V2{0.1, -0.7}}}, {0.18, "focus", {.look = V2{0.1, -0.8}, .dart = 0.1}}, {0.37, "disgust", {.amount = 0.35, .look = V2{0, -0.6}}}, {0.66, "calm", {.look = V2{-0.3, -0.7}, .blink = true}}, {0.82, "tired", {.amount = 0.4, .look = V2{0.2, -0.5}}}});
  f["BlowLeaves"] = over(2, {{0, "calm", {.look = V2{-0.2, -0.6}, .dart = 0.4}}, {1, "bored", {.amount = 0.5, .look = V2{0.2, -0.6}, .blink = true}}});
  f["PlayPanpipes"] = over(1, {{0, "puff", {.amount = 0.5, .look = V2{0, -0.3}, .dart = 0}}, {0.3, "peace", {.amount = 0.7, .ease = 0.3}}, {0.56, "puff", {.amount = 0.5, .look = V2{0.3, -0.1}}}, {0.86, "kind", {.amount = 0.5, .look = V2{-0.3, -0.2}}}});
  f["Game"] = over(1, {{0, "focus", {.amount = 0.6, .dart = 0.4}}, {0.34, "grin", {.amount = 0.5, .dart = 0.4}}, {0.61, "surprise", {.amount = 0.6, .dart = 0, .ease = 0.06}}, {0.72, "effort", {.amount = 0.4, .dart = 0.4}}, {0.88, "smile", {.amount = 0.6, .blink = true}}});
  f["Drip"] = over(2, {{0, "focus", {.amount = 0.6, .look = V2{0.1, -0.5}, .dart = 0}}, {0.72, "curious", {.amount = 0.5, .look = V2{0.1, -0.5}, .blink = true}}});
  f["Peer"] = {{0, "focus", {.amount = 0.6, .look = V2{0, -0.3}, .dart = 0}}, {3.4, "curious", {.amount = 0.6, .look = V2{0, -0.3}, .dart = 0}}, {4.9, "surprise", {.amount = 0.4}}, {5.8, "doubt", {.amount = 0.6, .look = V2{0.4, 0.3}}}, {6.9, "calm", {.look = V2{0, -0.4}, .blink = true}}};
  f["ChalkUp"] = {{0, "calm", {.look = V2{0.3, 0.1}}}, {0.9, "focus", {.amount = 0.5, .look = V2{0, 0.05}}}, {2.05, "calm", {.look = V2{-0.2, 0.05}, .blink = true}}, {3.4, "focus", {.amount = 0.5, .look = V2{-0.3, 0.05}}}, {4.95, "kind", {.amount = 0.7, .look = V2{0.2, 0}}}, {6.4, "smile", {.amount = 0.5, .blink = true}}};
  f["BearStretcher"] = over(6, {{0, "effort", {.amount = 0.4}}, {1.4, "focus", {.look = V2{0, -0.5}}}, {2.8, "sorry", {.amount = 0.5, .look = V2{0, -0.6}}}, {4.2, "focus"}, {5.4, "breath", {.amount = 0.5}}});
  f["Protest"] = over(1, {{0, "shout", {.ease = 0.06}}, {0.16, "angry", {.amount = 0.6}}, {0.24, "shout", {.ease = 0.06}}, {0.38, "angry", {.amount = 0.6}}, {0.48, "shout", {.ease = 0.06}}, {0.74, "breath", {.ease = 0.1}}});
  f["PlantFlag"] = {{0, "focus", {.amount = 0.6, .look = V2{0, -0.3}}}, {{"strike", -0.15}, "effort", {.ease = 0.05}}, {1.45, "effort", {.amount = 0.8}}, {2.1, "breath", {.amount = 0.6}}, {2.9, "proud", {.look = V2{0, 0.6}}}, {4.4, "smile", {.amount = 0.7, .look = V2{0, 0.4}, .blink = true}}};
  f["Float"] = over(1, {{0, "awe", {.amount = 0.5, .look = V2{0.4, 0.2}}}, {0.3, "content", {.amount = 0.6, .look = V2{-0.2, 0.3}, .blink = true}}, {0.62, "calm", {.look = V2{-0.5, -0.2}}}, {0.85, "peace", {.amount = 0.5}}});
  f["PushOff"] = {{0, "focus", {.amount = 0.6, .look = V2{0, 0.4}}}, {{"leap", -0.35}, "effort", {.look = V2{0, 0.5}, .dart = 0, .ease = 0.08}}, {{"leap", 0.3}, "focus", {.amount = 0.6, .look = V2{0, 0.6}, .dart = 0}}, {2.7, "content", {.amount = 0.6}}};
  f["MagWalk"] = over(4, {{0, "focus", {.amount = 0.6, .look = V2{0, -0.4}}}, {1.1, "effort", {.amount = 0.4, .look = V2{0, -0.2}}}, {2.2, "focus", {.amount = 0.5, .look = V2{0.2, 0.1}, .blink = true}}, {3.2, "breath", {.amount = 0.4, .look = V2{0, -0.4}}}});
  f["JetHover"] = over(2, {{0, "focus", {.amount = 0.6, .look = V2{0, -0.5}}}, {0.8, "effort", {.amount = 0.3, .look = V2{-0.3, -0.4}}}, {1.4, "focus", {.amount = 0.6, .look = V2{0.2, 0}, .blink = true}}});
  f["JetDash"] = over(4, {{0, "effort", {.amount = 0.6, .look = V2{0, 0.3}, .dart = 0}}, {2.2, "focus", {.amount = 0.8, .look = V2{0, 0.3}, .blink = true}}});
  f["Teleport"] = {{0, "wince", {.ease = 0.02}}, {{"land", 0.14}, "alarm", {.amount = 0.6, .ease = 0.1}}, {0.9, "breath", {.amount = 0.7}}, {1.5, "curious", {.look = V2{0, -0.7}, .blink = true}}, {2.35, "content", {.amount = 0.6}}};
  f["Stasis"] = over(2, {{0, "asleep", {.ease = 1.5}}, {7, "peace", {.amount = 0.6, .ease = 1.5}}});
  f["Levitate"] = over(2, {{0, "peace", {.ease = 0.6}}, {0.7, "asleep", {.amount = 0.7, .ease = 1.2}}, {1.4, "peace", {.ease = 1.2}}});
  f["Console"] = over(1, {{0, "focus", {.amount = 0.6, .look = V2{0.3, -0.5}}}, {0.27, "focus", {.amount = 0.6, .look = V2{0.3, 0.1}, .blink = true}}, {0.46, "curious", {.amount = 0.5, .look = V2{-0.2, -0.4}}}, {0.6, "ponder", {.amount = 0.6, .look = V2{-0.1, 0.1}}}, {0.76, "content", {.amount = 0.4, .look = V2{0.2, -0.4}, .blink = true}}});
  f["Hack"] = over(1, {{0, "focus", {.amount = 0.7, .look = V2{-0.2, -0.6}, .dart = 0.4}}, {0.3, "doubt", {.amount = 0.5, .look = V2{-0.2, -0.6}, .dart = 0.4}}, {0.62, "alarm", {.amount = 0.4, .look = V2{-0.5, 0.1}}}, {0.8, "focus", {.amount = 0.7, .look = V2{-0.2, -0.6}, .blink = true}}});
  f["OpenHand"] = {{0, "calm", {.dart = 0.3}}, {0.5, "kind", {.amount = 0.4, .dart = 0}}, {1.2, "kind", {.amount = 0.7, .look = V2{0, 0.3}, .dart = 0}}, {2.2, "smile", {.amount = 0.4, .blink = true}}};
  f["ClaspArm"] = {{0, "smile", {.amount = 0.6}}, {{"reach", -0.05}, "grin", {.amount = 0.7}}, {1.1, "smile", {.amount = 0.8, .talk = true}}, {{"release", 0.1}, "content"}};
  f["SweepBow"] = {{0, "smile", {.amount = 0.4}}, {0.7, "proud", {.amount = 0.5, .look = V2{0, 0.1}}}, {1.3, "peace", {.look = V2{0, -0.6}, .ease = 0.2}}, {2.1, "smile", {.amount = 0.7, .look = V2{0, 0.6}}}, {3.2, "content", {.amount = 0.5, .blink = true}}};
  f["TipHat"] = {{0, "calm"}, {{"reach", -0.1}, "smile", {.amount = 0.6}}, {0.85, "smile", {.amount = 0.7, .look = V2{0, 0.4}, .dart = 0}}, {1.5, "content", {.amount = 0.5, .blink = true}}};
  f["FistBump"] = {{0, "smile", {.look = V2{-0.2, -0.2}}}, {{"reach", -0.05}, "grin", {.ease = 0.05}}, {1.1, "smile", {.amount = 0.7}}};
  f["FlickSalute"] = {{0, "calm"}, {0.45, "smug", {.amount = 0.6, .dart = 0}}, {0.9, "grin", {.amount = 0.6, .ease = 0.08}}, {1.4, "smile", {.amount = 0.5, .blink = true}}};
  f["Span"] = {{0, "focus", {.look = V2{0, -0.7}, .dart = 0}}, {{"reach", 0.1}, "strain", {.look = V2{0, -0.6}, .dart = 0}}, {{"release", 0.05}, "breath", {.amount = 0.4, .look = V2{-0.2, -0.5}, .blink = true}}, {2.1, "focus", {.look = V2{0, -0.7}, .dart = 0}}, {2.9, "stern"}};
  f["Ramrod"] = {{0, "focus", {.look = V2{0, -0.5}}}, {0.8, "focus", {.look = V2{0, 0.4}, .dart = 0}}, {1.5, "effort", {.amount = 0.7, .look = V2{0, -0.4}, .dart = 0}}, {2.4, "focus", {.look = V2{0, 0.3}, .dart = 0}}, {3.6, "stern"}};
  f["SwapCell"] = {{0, "focus", {.look = V2{0, -0.1}, .dart = 0}}, {{"release", -0.12}, "effort", {.amount = 0.5, .look = V2{0, -0.1}, .dart = 0}}, {{"release", 0.2}, "proud", {.amount = 0.35}}};
  f["SetBeacon"] = {{0, "focus", {.look = V2{-0.1, -0.7}, .dart = 0}}, {{"reach", 0.12}, "wary", {.amount = 0.6}}, {2.3, "calm"}};
  f["Scry"] = over(1, {{0, "awe", {.amount = 0.5, .look = V2{0, -0.55}, .dart = 0}}, {0.4, "focus", {.look = V2{0, -0.6}, .dart = 0}}, {0.68, "wary", {.amount = 0.7, .look = V2{0, 0.1}}}, {0.92, "awe", {.amount = 0.4, .look = V2{0, -0.5}, .dart = 0}}});
  f["Dribble"] = over(1, {{0, "focus", {.amount = 0.8, .look = V2{0.3, 0}}}, {0.5, "wary", {.amount = 0.6, .look = V2{-0.3, 0.05}}}});
  f["Juggle"] = over(1, {{0, "focus", {.amount = 0.6, .look = V2{0, 0.45}, .dart = 0}}, {0.5, "amused", {.amount = 0.5, .look = V2{0, 0.45}, .dart = 0}}});
}

void shooting(Named<FaceRows>& f) {
  // ---- throwing, shooting and casting ----
  f["Sling"] = {{0, "focus", FIXED}, {0.6, "effort", {.amount = 0.5, .ease = 0.3}}, {{"launch", -0.15}, "strain", {.ease = 0.05}}, {{"launch", 0.25}, "stern", {.look = V2{0, 0.2}, .dart = 0}}, {2.8, "calm"}};
  f["Lasso"] = {{0, "focus", FIXED}, {{"launch", -0.15}, "effort", {.ease = 0.05}}, {{"launch", 0.2}, "focus", {.look = V2{0, 0.1}, .dart = 0}}, {3.6, "strain", {.ease = 0.15}}, {4.8, "grin", {.amount = 0.6}}};
  f["ThrowHook"] = {{0, "focus", {.look = V2{-0.3, -0.4}, .dart = 0}}, {1.9, "effort", {.look = V2{0, 0.6}, .dart = 0}}, {{"launch", 0.25}, "focus", {.look = V2{0, 0.8}, .dart = 0}}, {3.8, "effort", {.amount = 0.6, .look = V2{0, 0.6}, .dart = 0}}, {4.7, "calm"}};
  f["Hose"] = over(1, {{0, "effort", {.amount = 0.7, .look = V2{0, 0.1}, .dart = 0}}, {0.5, "strain", {.amount = 0.5, .look = V2{0, 0.1}, .dart = 0}}});
  f["CastNet"] = {{0, "focus"}, {{"launch", -0.3}, "effort", {.ease = 0.1}}, {{"launch", 0.25}, "focus", {.look = V2{0, -0.2}, .dart = 0}}, {2.7, "calm"}};
  f["Crack"] = {{0, "focus", FIXED}, {0.4, "effort", {.amount = 0.6, .ease = 0.15}}, {{"strike", -0.25}, "strain", {.ease = 0.05}}, {{"strike", 0.15}, "stern"}, {1.6, "calm"}};
  f["ThrowSpear"] = {{0, "focus", FIXED}, {0.3, "effort", {.amount = 0.6, .ease = 0.15}}, {{"launch", -0.12}, "strain", {.ease = 0.04}}, {{"launch", 0.2}, "stern", {.look = V2{0, 0.25}, .dart = 0}}, {1.3, "calm"}};
  f["Cast"] = {{0, "focus", FIXED}, {0.3, "strain", {.amount = 0.6, .ease = 0.2}}, {{"launch", -0.1}, "shout", {.ease = 0.04}}, {{"launch", 0.3}, "stern"}, {1.5, "calm"}};
  // one breath held, and let go with the string
  f["Shoot"] = {{0, "focus"}, {{"reach", 0}, "effort", {.amount = 0.5}}, {1, "focus", FIXED}, {{"launch", 0}, "calm", {.dart = 0, .blink = true}}, {{"launch", 0.3}, "curious", FIXED}, {2.1, "smug", {.amount = 0.6}}};
  f["AimPistol"] = over(2, {{0, "focus", FIXED}, {0.8, "stern", FIXED}, {1.4, "angry", {.amount = 0.5, .dart = 0}}});
  f["FirePistol"] = {{0, "wince", {.amount = 0.5, .ease = 0.02}}, {0.15, "focus", FIXED}};
  f["AimProne"] = over(2, {{0, "focus", FIXED}, {0.9, "stern", FIXED}, {1.5, "focus", {.amount = 0.7, .dart = 0}}});
  f["AimKneel"] = over(2, {{0, "focus", FIXED}, {0.8, "stern", FIXED}, {1.4, "focus", {.amount = 0.7, .dart = 0}}});
  f["AimRifle"] = over(2, {{0, "focus", FIXED}, {0.8, "stern", FIXED}, {1.4, "focus", {.amount = 0.7, .dart = 0}}});
  f["DropProne"] = {{0, "stern"}, {0.3, "effort"}, {0.9, "strain", {.amount = 0.6}}, {1.35, "focus", {.dart = 0}}};
  f["RiseProne"] = {{0, "focus", {.dart = 0}}, {0.25, "effort"}, {0.9, "strain", {.amount = 0.6}}, {1.5, "stern"}};
  f["FireProne"] = over(8, {{0, "effort", {.amount = 0.5, .dart = 0}}, {3, "stern", {.amount = 0.6, .dart = 0}}, {5, "focus", {.amount = 0.7, .dart = 0}}, {7, "effort", FIXED}});
  f["FireKneel"] = over(8, {{0, "effort", {.amount = 0.6, .dart = 0}}, {3, "stern", {.amount = 0.6, .dart = 0}}, {5, "effort", {.amount = 0.7, .dart = 0}}, {7, "effort", FIXED}});
  f["FireRifle"] = over(8, {{0, "effort", {.amount = 0.6, .dart = 0}}, {3, "rage", {.amount = 0.6, .dart = 0}}, {5, "shout", {.amount = 0.7, .dart = 0}}, {7, "effort", FIXED}});
  f["Rack"] = {{0, "focus", FIXED}, {0.16, "effort", {.amount = 0.5, .dart = 0, .ease = 0.05}}, {0.5, "stern", FIXED}};
  f["AimGun"] = over(2, {{0, "focus", FIXED}, {0.8, "stern", FIXED}, {1.4, "focus", {.amount = 0.7, .dart = 0}}});
  f["FireGun"] = over(8, {{0, "effort", {.amount = 0.6, .dart = 0}}, {3, "rage", {.amount = 0.6, .dart = 0}}, {5, "shout", {.amount = 0.7, .dart = 0}}, {7, "effort", FIXED}});
  f["LeanLeft"] = over(2, {{0, "focus", FIXED}, {0.7, "wary", {.dart = 0.4}}, {1.3, "stern", FIXED}});
  f["LeanRight"] = over(2, {{0, "focus", FIXED}, {0.7, "wary", {.dart = 0.4}}, {1.3, "stern", FIXED}});
  f["BlindFire"] = over(6, {{0, "wince", {.amount = 0.8}}, {2, "alarm", {.amount = 0.6}}, {4, "strain", {.amount = 0.7}}});
  f["ThrowGun"] = {{0, "focus", {.look = V2{0.4, -0.6}}}, {{"reach", -0.1}, "effort", {.amount = 0.4, .look = V2{0, -0.4}}}, {{"launch", -0.25}, "strain", FIXED}, {{"launch", 0.15}, "stern", FIXED}};
  f["RadioGun"] = over(1, {{0, "focus", {.look = V2{-0.5, 0.1}, .talk = true}}, {0.35, "stern", {.look = V2{-0.2, 0}, .talk = true}}, {0.675, "wary", {.look = V2{-0.7, 0.1}}}, {0.825, "focus", {.talk = true}}});
  f["KickDoor"] = {{0, "focus", FIXED}, {{"strike", -0.2}, "strain", FIXED}, {{"strike", 0.15}, "rage", {.amount = 0.6, .dart = 0}}, {{"step", 0.1}, "stern", FIXED}};
  f["PlantCharge"] = {{0, "focus", {.look = V2{0, -0.3}}}, {{"reach", 0}, "effort", {.amount = 0.5, .dart = 0}}, {1.2, "focus", {.look = V2{0.1, -0.2}}}, {1.7, "wary"}};
  f["DownFall"] = {{0, "shock", {.ease = 0.02}}, {0.25, "pain"}, {{"land", -0.03}, "wince", {.ease = 0.03}}, {1, "strain", {.dart = 0.3}}};
  f["DownAim"] = over(1, {{0, "strain", {.amount = 0.8, .dart = 0.3}}, {0.32, "pain", {.amount = 0.6, .look = V2{0, -0.4}}}, {0.55, "stern", FIXED}, {0.8, "wince", {.amount = 0.5, .dart = 0.2}}});
  f["DownFire"] = {{0, "effort", {.dart = 0, .ease = 0.02}}, {0.18, "strain", FIXED}};
  f["DownDrag"] = over(2, {{0, "strain", FIXED}, {0.6, "pain", {.amount = 0.8}}, {1.1, "effort", {.look = V2{0.6, 0}}}, {1.7, "wince", {.amount = 0.5, .dart = 0.2}}});
  f["DownRise"] = {{0, "pain", {.look = V2{0, -0.5}}}, {0.5, "strain"}, {1.3, "effort", {.amount = 0.7}}, {2.0, "stern", {.amount = 0.7}}};
  f["ReviveGive"] = {{0, "worried", {.look = V2{0, -0.5}}}, {{"reach", 0}, "focus", {.look = V2{0, -0.4}}}, {{"release", 0}, "calm", {.look = V2{0, -0.2}}}, {{"reach", 0, 2}, "effort", {.amount = 0.6}}, {{"release", 0, 1}, "smile", {.amount = 0.6}}};
  f["ReviveTake"] = {{0, "pain", {.look = V2{0.7, 0.3}}}, {{"struck", 0}, "wince", {.ease = 0.03}}, {1.9, "breath", {.look = V2{0.5, 0.3}}}, {{"reach", 0}, "effort", {.amount = 0.6}}, {{"release", 0}, "brave", {.look = V2{0.6, 0.1}}}};
  f["ViewIdle"] = over(2, {{0, "focus", FIXED}, {1.2, "stern", FIXED}});
  f["ViewRaise"] = {{0, "focus", FIXED}, {0.12, "stern", FIXED}};
  f["ViewLower"] = {{0, "focus", FIXED}, {0.12, "stern", FIXED}};
  f["ViewAim"] = {{0, "focus", FIXED}, {0.12, "stern", FIXED}};
  f["ViewUnaim"] = {{0, "focus", FIXED}, {0.12, "stern", FIXED}};
  f["ViewFire"] = {{0, "focus", FIXED}, {0.12, "stern", FIXED}};
  f["ViewFireAim"] = {{0, "focus", FIXED}, {0.12, "stern", FIXED}};
  f["ViewRack"] = {{0, "focus", FIXED}, {0.12, "stern", FIXED}};
  f["ViewRackAim"] = {{0, "focus", FIXED}, {0.12, "stern", FIXED}};
  f["ViewReload"] = {{0, "focus", {.look = V2{0, -0.5}}}, {{"stow", 0}, "effort", {.amount = 0.4}}, {1.8, "stern", FIXED}};
  f["ViewReloadEmpty"] = {{0, "worried", {.amount = 0.4}}, {{"reach", 0}, "focus", {.look = V2{0, -0.5}}}, {{"stow", 0, 1}, "stern", FIXED}};
  f["ViewShellIn"] = {{0, "focus", FIXED}, {0.12, "stern", FIXED}};
  f["ViewShell"] = {{0, "focus", FIXED}, {0.12, "stern", FIXED}};
  f["ViewShellOut"] = {{0, "focus", FIXED}, {0.12, "stern", FIXED}};
  f["ViewSprintIn"] = {{0, "focus", FIXED}, {0.12, "stern", FIXED}};
  f["ViewSprint"] = over(3, {{0, "effort", {.amount = 0.5}}, {1.4, "focus", FIXED}});
  f["ViewSprintOut"] = {{0, "focus", FIXED}, {0.12, "stern", FIXED}};
  f["ViewMelee"] = blow("effort");
  f["ViewThrow"] = {{0, "focus", {.look = V2{0.2, -0.5}}}, {{"launch", -0.15}, "effort", FIXED}, {{"launch", 0.2}, "stern"}};
  f["ViewInject"] = {{0, "focus", {.look = V2{0, -0.5}}}, {{"reach", -0.05}, "wince", {.ease = 0.04}}, {1.2, "stern"}};
  f["ViewPlant"] = {{0, "focus"}, {{"reach", 0}, "effort", {.amount = 0.4}}, {1.3, "focus", FIXED}};
  f["ReloadPistol"] = {{0, "focus", {.look = V2{0, -0.4}}}, {{"reach", 0}, "effort", {.amount = 0.35, .look = V2{0.1, -0.7}}}, {{"release", 0.1}, "stern", {.look = V2{0, -0.5}}}, {1.4, "focus", FIXED}};
  f["Reload"] = {{0, "focus", {.look = V2{0, -0.7}}}, {{"reach", 0}, "effort", {.amount = 0.4, .look = V2{0.2, -0.8}}}, {{"release", 0.2}, "stern"}, {1.5, "focus", FIXED}};
  f["Channel"] = over(3, {{0, "strain", {.amount = 0.6}}, {1, "peace", {.amount = 0.8, .ease = 0.3}}, {1.6, "effort"}, {2.3, "focus", FIXED}});
  f["Summon"] = {{0, "focus"}, {0.5, "strain", {.ease = 0.3}}, {{"launch", -0.15}, "shout", {.ease = 0.05}}, {{"launch", 0.3}, "ooh"}, {2.3, "proud"}};
}

void kept(Named<FaceRows>& f) {
  // ---- from where the body keeps things, and back ----
  f["DrawCut"] = {{0, "stern", FIXED}, {{"take", 0.08}, "angry", {.amount = 0.8, .ease = 0.08}}, {{"strike", 0.3}, "stern", FIXED}};
  f["DrawSword"] = {{0, "stern", FIXED}, {{"take", 0}, "angry", {.amount = 0.7}}, {1, "focus", FIXED}};
  // the point is looked into its scabbard
  f["SheatheSword"] = {{0, "stern"}, {{"stow", -0.45}, "focus", {.amount = 0.6, .look = V2{0.5, -0.9}}}, {{"release", 0}, "calm"}, {1.9, "proud", {.amount = 0.6}}};
  f["DrawDagger"] = {{0, "wary"}, {{"take", 0}, "angry", {.amount = 0.6}}, {0.75, "focus", FIXED}};
  f["SheatheDagger"] = {{0, "stern"}, {{"stow", -0.4}, "focus", {.amount = 0.6, .look = V2{-0.45, -0.9}}}, {{"release", 0}, "calm"}, {1.4, "smug", {.amount = 0.4}}};
  f["DrawPistol"] = {{0, "wary"}, {{"take", 0}, "focus", FIXED}, {0.7, "stern", FIXED}};
  f["HolsterPistol"] = {{0, "stern"}, {{"stow", -0.3}, "calm", {.look = V2{-0.4, -0.9}}}, {{"release", 0.1}, "calm"}, {1.2, "smug", {.amount = 0.5}}};
  f["DrawBack"] = {{0, "stern"}, {{"reach", -0.15}, "effort", {.amount = 0.5}}, {{"take", 0.2}, "angry", {.amount = 0.7}}, {1.2, "focus", FIXED}};
  f["SheatheBack"] = {{0, "stern"}, {{"stow", -0.5}, "doubt", {.amount = 0.6, .look = V2{0.3, 0.5}}}, {{"release", 0}, "calm"}, {2, "smile", {.amount = 0.4}}};
  f["DrawDaggers"] = {{0, "wary"}, {{"take", 0}, "snarl", {.amount = 0.6}}, {0.75, "focus", FIXED}};
  f["SheatheDaggers"] = {{0, "stern"}, {{"stow", -0.4}, "focus", {.amount = 0.6, .look = V2{0, -1}}}, {{"release", 0}, "calm"}, {1.4, "smug", {.amount = 0.4}}};
  f["DrawAxe"] = {{0, "wary"}, {{"take", 0}, "angry", {.amount = 0.6}}, {0.85, "focus", FIXED}};
  f["StowAxe"] = {{0, "stern"}, {{"stow", -0.4}, "focus", {.amount = 0.5, .look = V2{-0.5, -0.9}}}, {{"release", 0}, "calm"}, {1.5, "calm", {.amount = 0.6}}};
  f["DrawShield"] = {{0, "wary"}, {{"reach", -0.15}, "effort", {.amount = 0.4}}, {{"take", 0.15}, "stern"}, {1, "focus", FIXED}};
  f["StowShield"] = {{0, "calm"}, {{"stow", -0.5}, "doubt", {.amount = 0.5, .look = V2{0.5, -0.4}}}, {{"release", 0}, "effort", {.amount = 0.3}}, {1.85, "calm"}};
  f["DrawStaff"] = {{0, "calm"}, {{"reach", -0.15}, "focus", {.amount = 0.5, .look = V2{-0.5, -0.8}}}, {{"take", 0.2}, "stern"}, {1.1, "calm", FIXED}};
  f["StowStaff"] = {{0, "calm"}, {{"stow", -0.4}, "doubt", {.amount = 0.5, .look = V2{-0.5, -0.6}}}, {{"release", 0}, "calm"}, {1.7, "smile", {.amount = 0.3}}};
  f["DrawCrossbow"] = {{0, "wary"}, {{"reach", -0.15}, "effort", {.amount = 0.5}}, {{"take", 0.2}, "stern"}, {1.2, "focus", {.look = V2{0.2, -0.7}}}, {1.42, "wary", FIXED}};
  f["StowCrossbow"] = {{0, "stern"}, {{"stow", -0.5}, "doubt", {.amount = 0.6, .look = V2{-0.35, 0.5}}}, {{"release", 0}, "effort", {.amount = 0.3}}, {2, "calm"}};
  f["BeltTake"] = taking(V2{-0.5, -1}, "calm", 0.2);
  f["BeltPut"] = putting(V2{-0.5, -1});
  f["SlateTake"] = {{0, "neutral"}, {{"reach", -0.3}, "focus", {.amount = 0.5, .look = V2{-0.5, -1}}}, {{"take", 0.2}, "calm", {.amount = 0.5, .look = V2{-0.3, -0.6}}}, {{"take", 0.62}, "curious", {.amount = 0.6, .look = V2{-0.15, -0.85}, .dart = 0.2}}};
  f["SlatePut"] = {{0, "focus", {.amount = 0.4, .look = V2{-0.15, -0.85}}}, {{"stow", -0.7}, "doubt", {.amount = 0.5, .look = V2{-0.5, -1}}}, {{"release", 0.2}, "calm", {.amount = 0.6}}};
  // turned over in the hand
  f["HoldItem"] = over(2, {{0, "curious", {.look = HAND}}, {0.6, "calm", {.look = HAND}}, {1, "smile", {.amount = 0.5}}, {1.5, "doubt", {.amount = 0.6, .look = HAND}}});
  f["PocketTake"] = taking(V2{-0.5, -1});
  f["PocketPut"] = putting(V2{-0.5, -1});
  f["BackPocketTake"] = taking({});
  f["BackPocketPut"] = putting({});
  f["BreastPocketTake"] = taking(V2{0.25, -1});
  f["BreastPocketPut"] = putting(V2{0.25, -1}, "smile");
  f["CoatPocketTake"] = taking(V2{-0.5, -1});
  f["CoatPocketPut"] = putting(V2{-0.5, -1});
  f["PouchTake"] = taking(V2{-0.5, -1}, "smile");
  f["PouchPut"] = putting(V2{-0.5, -1});
  f["BagTake"] = taking(V2{-0.7, -0.9}, "curious");
  f["BagPut"] = putting(V2{-0.7, -0.9});
  f["PackTake"] = taking({}, "smile");
  f["PackPut"] = putting({});
}

}  // namespace

const Named<FaceRows>& FACES() {
  static const Named<FaceRows> all = [] {
    Named<FaceRows> f;
    standing(f), moving(f), telling(f), handling(f), working(f), fighting(f), fromAfar(f), atLeisure(f), shooting(f), kept(f);
    return f;
  }();
  return all;
}

FaceTrack clipFace(const Str& name, const ClipInfo& info) {
  const FaceRows* said = FACES().find(name);
  if (!said) throw Refused(name + ": nothing says what its face does (anim/face.cpp)");
  const double rounds = said->rounds.value_or(1), len = info.duration * rounds;
  if (rounds > 1 && !info.loop) throw Refused(name + ": only a loop's face can take several rounds");
  FaceTrack track;
  for (const auto& [when, face, more] : said->rows) {
    double t = when.t;
    if (when.mark.empty()) {
      if (said->rounds) t *= info.duration;
    } else {
      int left = when.which;
      const auto mark = std::find_if(info.marks.begin(), info.marks.end(), [&, kind = when.mark](const ClipMark& m) { return m.kind == kind && left-- == 0; });
      if (mark == info.marks.end()) throw Refused(name + ": its face waits for a '" + Str(when.mark) + "' the clip does not have");
      t = mark->t + when.t;
    }
    if (t < 0 || t >= len) t = info.loop ? mod(mod(t, len) + len, len) : min(max(t, 0), len);
    track.keys.push_back({.t = round(t * 1000) / 1000, .face = Str(face), .amount = more.amount, .look = more.look, .dart = more.dart, .talk = more.talk, .blink = more.blink, .ease = more.ease});
  }
  std::stable_sort(track.keys.begin(), track.keys.end(), [](const FaceKey& a, const FaceKey& b) { return a.t < b.t; });
  if (rounds > 1) track.rounds = rounds;
  return track;
}

FaceTrack mirrorFace(FaceTrack track) {
  for (FaceKey& k : track.keys) if (k.look) (*k.look)[0] = -(*k.look)[0];
  return track;
}

}  // namespace fx::anim
