// Flexoid for a game in C++: people that are made from a description, and figures of them that move. This is all a game
// includes of the library, and it asks for nothing but C++20.
//
//   const auto knight = flexoid::make(*flexoid::preset("Knight"));   // or flexoid::anyone(7), or a configuration as JSON
//   if (!knight) puts(knight.why.c_str());                           // nothing is thrown: an answer says why there is none
//   const auto figure = flexoid::Figure::make(knight->kept);
//   figure->play("Walk");
//   for (;;) {                                                       // each frame
//     for (const flexoid::Mark& m : *figure->update(1 / 60.0)) if (m.kind == "step") …;
//     const auto pose = figure->pose();                              // bones, face, things, eye, hips
//   }
//
// - What there is to draw of a person is in `Person::levels`: meshes packed for the graphics card and pictures as plain pixels.
//   `flexoid_view.h` (native/vulkan) draws them; a game with a renderer of its own finds here what each number means.
// - The library starts no threads. `make` takes a second or so, longer on a phone: call it on a thread of the game's, as many
//   at once as there are. What it gives is plain data and belongs to no thread.
// - Everything is in metres. Up is +Y, a figure looks along +Z, stands on 0, and its left is +X.
// - The same call gives the same numbers on every system, to the last bit.
#pragma once
#include <array>
#include <cstdint>
#include <functional>
#include <memory>
#include <optional>
#include <string>
#include <utility>
#include <vector>

namespace flexoid {

/** What was asked for, or why it cannot be. Look at it before taking what is in it: `if (!answer) … answer.why`. */
template <class T> struct Answer {
  std::optional<T> value;
  /** Why there is nothing, for people to read. */
  std::string why;

  explicit operator bool() const { return value.has_value(); }
  T& operator*() & { return *value; }
  const T& operator*() const& { return *value; }
  /** (the thing itself where nobody keeps the answer, so that `for (… : *figure->update(dt))` has something to go through) */
  T operator*() && { return std::move(*value); }
  T* operator->() { return &*value; }
  const T* operator->() const { return &*value; }
};

// ---- a person ----------------------------------------------------------------------------------------------------------

/**
 * What a clip of work is done at, where that is not as high as it was drawn (`ClipOf::heights`): metres, whoever works there. `height`: from the
 * floor to the top that is worked on: the bench or the anvil under the hammer of `Hammer`, the top of the wood of `Saw`, the anvil of `Forge`
 * (the iron, 2 cm thick, lies on it), the struck end of the chisel of `Chisel` (21 cm over what it cuts), where the edge of `ChopLog` stops in the
 * wood, the table of `Slice` and `Wipe`, what the pot of `Stir` stands on, the desk of `Write`, what the cup of `PourOut` or the pail of
 * `SetDownPail` stands on. `ahead`: how far before the figure's place that is worked on. What is beyond the clip's reach is held to it.
 */
struct Workplace {
  std::optional<double> height;
  std::optional<double> ahead;
};
/** Such a clip, to be baked with a person for one place. */
struct WorkedAt {
  std::string clip;
  Workplace place;
  /** The other way round, left for right; as the person plays it, unless given. */
  std::optional<bool> mirror;
};

/** How a person is to be made. What is not said is as the library has it. */
struct Making {
  /** The levels of detail that are wanted, 0 (close up) to 3 (a crowd): 1, 2 and 3 where none is named. */
  std::vector<double> levels;
  /** Whether the face can move; true, unless given. */
  std::optional<bool> face;
  /** Whether what the outfit keeps (a sword, a pistol) is an object of its own, so that it can be drawn and put away; true, unless given. */
  std::optional<bool> things;
  /** Clips that are baked with it, by name. A `Figure` bakes any other when it is first asked for it, which takes some milliseconds. */
  std::vector<std::string> clips;
  /**
   * Clips that are baked with it both ways round, by name, whether or not `clips` has them too: those a game plays with
   * `Playing::mirror` or `Gesturing::mirror`, and those that go over to the other hand by themselves, as `Drink` does for
   * whoever has the cup in the left one.
   */
  std::vector<std::string> bothWays;
  /** Clips of work that are baked with it for a place of their own, once for each place there is: a smithy with benches 0.7 and 0.9 m high names `Hammer` twice. */
  std::vector<WorkedAt> worked;
  /** The largest side of a picture, in pixels, 32 at the least: a level whose own is larger is made with this. */
  std::optional<double> atlas;
  /** Of props: the style of those who take them in their hands, by name ("faceted"), as a person's configuration has it; drawn in ink, unless given. */
  std::optional<std::string> style;
};

/** What the shapes of a face do to its vertices, as whole numbers of 16 bits. */
struct Shapes {
  /** Which shapes these are: their numbers in the list `faceShapes` gives, which is also the order of `Pose::face`. */
  std::vector<double> of;
  /** Three numbers a vertex and one that is nothing, one shape after another: times `step` they are metres. */
  std::vector<int16_t> at;
  double step = 0;
  /** The same for the normals (the shapes in `turns`) and for the colours of the skin (those in `tints`), at levels 0 and 1 alone. */
  std::vector<double> turns;
  std::vector<int16_t> turn;
  double turnStep = 0;
  std::vector<double> tints;
  std::vector<int16_t> tint;
  double tintStep = 0;
};

/** A mesh, which is one draw. A vertex has 32 bytes in two runs, `at` and `look`: a shadow needs only the first. */
struct Piece {
  /** What it is: "body", the figure itself; "face", where that moves; "glass", what is seen through; "thing", one that is kept on it. */
  std::string kind;
  double vertices = 0;
  /** A vertex is at `min + at * step` metres, in the figure's own space as it was made; a thing's in the thing's own. */
  std::array<double, 3> min{};
  double step = 0;
  /** The other corner of the box round it. */
  std::array<double, 3> max{};
  /** Eight numbers a vertex: where it is (three), one that is nothing, its four bones (a byte each) and how much it hangs on each (a byte each, of 255). */
  std::vector<uint16_t> at;
  /**
   * Eight a vertex, each of 65,535: its normal folded onto a square (octahedral, two), its place in the atlas (two), its
   * colour as light (linear, three), and last the number of its surface, by which lines are drawn between two of them, or for
   * glass how much of it is there.
   */
  std::vector<uint16_t> look;
  /** A place in the atlas is `atlasMin + uv * atlasStep`, where 1 is the whole of a side. */
  std::array<double, 2> atlasMin{};
  std::array<double, 2> atlasStep{};
  /** Three a triangle, seen from outside anticlockwise. */
  std::vector<uint32_t> index;
  /**
   * The vertices of what a head has on, wherever it hangs down to: hair, beard, spectacles, earrings, a mask, a hat with its lappets or its veil.
   * Runs, the first and how many (`View::headless`). The head itself is told by its bones (`Person::head`), and so is a hood with a cape: that is all there is of the shoulders, for what is under it was not kept.
   */
  std::vector<uint32_t> crown;
  /** For a face. */
  std::optional<Shapes> shapes;
};

/** A thing the outfit keeps, by the place it is kept at ("hipL"). */
struct Thing {
  std::string id;
  Piece piece;
};

/** A person at one level of detail. */
struct Level {
  /** 0 to 3. */
  double level = 0;
  /** With those of the things. */
  double triangles = 0;
  /** The body, the face where it moves, and glass where some is worn. */
  std::vector<Piece> pieces;
  std::vector<Thing> things;
  /** The picture all of them share, four bytes a pixel (sRGB), `side` pixels square. */
  std::vector<uint8_t> atlas;
  double side = 0;
  /** Whether that is laid out in blocks (level 0), or in strips that repeat from left to right. */
  bool blocks = false;
  /** At level 0, else empty: how rough (green) and how much of metal (blue) each spot is, and what glows if anything does (sRGB, times 1.4), `small` pixels square, over the whole of the atlas. */
  std::vector<uint8_t> made;
  std::vector<uint8_t> glow;
  double small = 0;
  /** For a style with real surfaces, else empty: its relief as normals, and its roughness and metal, laid out as the atlas is. */
  std::vector<uint8_t> relief;
  std::vector<uint8_t> stuff;
  /**
   * Whether it is of flat triangles (the style "faceted"). Each says what it is at its first corner alone, and all of it is
   * that: its normal, its colour as it is drawn, and where a place in the atlas would be what it is painted by: how it is shaped and how
   * it lies (`facetPicture`; the second of the two is 0 for what has no paint, and the first is how much light of its own that gives then,
   * as a share of its colour). Of its other corners only the place counts; the atlas is white.
   */
  bool faceted = false;
  /** A place in the atlas that is white all round, if it has one, and the number (the last of `Piece::look`, of 128) its skin has, if any is seen: for `patched`. */
  std::optional<std::array<double, 2>> white;
  std::optional<double> skin;
};

/** Where on an animal a wound or a bandage may be, one for each side; metres, in the animal as it was made. For `patched`, which reads them of a `Person`. */
struct WoundPlace {
  std::string where;
  std::string side;
  /** Inside, behind the middle of it; which way the blood runs there; which way it looks out; and what a bandage goes round, where that is another way. */
  std::array<double, 3> mid{};
  std::array<double, 3> down{};
  std::array<double, 3> out{};
  std::optional<std::array<double, 3>> round;
  /** The bones whose skin it may lie on, by their places in `Animal::bones`; and how far from the middle that may be. */
  std::vector<double> bones;
  double reach = 0;
};
/** A person that is made: what there is to draw of it, and what a `Figure` is made from. */
struct Person {
  /** What it is, as JSON, with everything that was left out filled in. */
  std::string config;
  /** How tall it is, and how far from its hips it reaches in any pose, in metres. */
  double height = 0;
  double reach = 0;
  /** How large its hand and its body are against those of an adult of 1.75 m: for props that are made for it alone (`Prop`). */
  double hand = 1;
  double body = 1;
  /** How it takes the light, by its style: "real" surfaces, soft paint ("painted"), ink on plain paint ("inked"), "flat" colour with one hard shadow, or triangles that are flat each by itself ("faceted", `Level::faceted`). */
  std::string surface;
  /** Where each bone turns in the figure as it was made, which is how its meshes are (three numbers a bone in the order of `bones()`, metres): the matrix of a bone (`Pose::bones`) puts the joint to where it is. And the colour of its skin as light: not for an animal. */
  std::vector<double> joints;
  /** The bones that are its head: that one and all that hang on it, by their numbers in `bones()`. */
  std::vector<double> head;
  std::optional<std::array<double, 3>> tone;
  /** Of an animal: where on it wounds and bandages go (`patched`), and how large they are there against those of a person of 1.75 m. */
  std::vector<WoundPlace> places;
  double wound = 1;
  /** In the order they were asked for. */
  std::vector<Level> levels;
  /** What a `Figure` needs, on whichever thread that is to be: some kilobytes, without meshes and pictures. A game may keep it in a file. */
  std::vector<uint8_t> kept;
};

/**
 * All of a person in one call, from its configuration as JSON (`{}` is anybody). The same configuration gives the same person
 * wherever it is asked for, to the last bit. It takes a second or so for the usual three levels: call it on a thread of its
 * own; as many are made at once as there are threads.
 */
Answer<Person> make(const std::string& config, const Making& how = {});

/**
 * Makes somebody who is changed again and again, by a player who goes through hair, faces and colours: each time the very person `make`
 * gives for the same words, but what is as it was is not made again. Another colour, or another cut of hair, is there in a part of the time.
 *
 *     const flexoid::Maker maker;                                  // on a thread of the game's
 *     auto first = maker.make(config);                             // … and then, for every change
 *     auto soon = maker.make(changed, {1});                        // the level that is seen, first
 *     // in the thread that draws: the figure goes on where it is, and the one before is seen until the new one can be
 *     figure->change(soon->kept), people.change(knight, std::move(*soon));
 *     auto all = maker.make(changed);                              // … and all of them, which go on from that
 *
 * It keeps what it has drawn, some megabytes, until it is let go, and may be used on any thread, but on one at a time. A copy is the same maker again.
 */
class Maker {
 public:
  /** `how`: as `make` takes it, for everybody it makes. */
  explicit Maker(const Making& how = {});
  /** `levels`: some of those it was given alone, in the order they are wanted; all of them, unless given. */
  Answer<Person> make(const std::string& config, const std::vector<double>& levels = {}) const;

 private:
  struct Inside;
  std::shared_ptr<Inside> in;
};

// ---- wounds and bandages -----------------------------------------------------------------------------------------------

/** A wound or a bandage on somebody who is already made. */
struct Patch {
  /** "cut": a clean one. "gash": long and torn. "stab": small and deep. "graze": several shallow ones side by side. "bandage": linen round the limb. */
  std::string what;
  /** "head" (the brow), "cheek", "neck", "shoulder", "chest", "belly", "side", "back", "upperArm", "forearm", "thigh" or "shin", of its own left or right, "L" or "R". */
  std::string where;
  std::string side = "L";
  /** A wound that bleeds: red, with runs down the skin, or cloth soaked round it; a bandage with a spot come through. Without it a wound is open, pale and dry. */
  bool bleeds = false;
  /** How large, against the usual: 0.4 to 2. */
  double size = 1;
  /** How far along the limb or the body from the usual place, as a share of its length, down being more: -0.3 to 0.3; and how far round it, in degrees, towards its own left. */
  double along = 0;
  double round = 0;
  /** How a cut lies, in degrees: 0 across the limb, 90 along it. Its `seed` says, unless given; no two seeds have the same edge. */
  std::optional<double> turn;
  double seed = 1;
};
/** What is to be drawn of some of them at one level: meshes like those of the level, on the same bones, with the level's own picture and drawn as it is. */
struct Patched {
  /** At most two: of kind "body", and "face" for what lies where the face moves. */
  std::vector<Piece> pieces;
  double triangles = 0;
  /** Which of them found nothing to lie on, by their numbers in the list: a limb that is missing. */
  std::vector<double> missed;
};
/**
 * Lays wounds and bandages on somebody, or on an animal (`upperArm` and `forearm` are of its foreleg, `thigh` and `shin` of its hind leg), at one of the levels they were made at: cut out of that level's own surface a hair above
 * it, on skin and cloth alike, so that they bend with it. Nothing is made again, and the person stays as it is: to put
 * another on, or to take one off, ask for all it has then. Some milliseconds (`docs/NATIVE.md`), on any thread. The person
 * must have its pieces still.
 */
Answer<Patched> patched(const Person& person, double level, const std::vector<Patch>& patches);
/** What somebody has who is "hurt", or "badly" hurt (all they had when they were hurt, and more), bleeding or dry; nothing for "whole". The same number gives the same wounds. */
Answer<std::vector<Patch>> wounds(const std::string& how, bool bleeds = false, double seed = 1);

/** How somebody drawn by chance is to be dressed: by a world (`worlds`) or by one of the plain themes (`themes`); by neither, by anything there is. */
struct Chance {
  std::optional<std::string> world;
  std::optional<std::string> theme;
};
/** Somebody by chance, as JSON for `make`: the same number gives the same person. */
Answer<std::string> anyone(double seed, const Chance& of = {});

/** The ready-made characters by name, and one of them as JSON for `make`. */
Answer<std::vector<std::string>> presets();
Answer<std::string> preset(const std::string& name);

/** The words `Chance` takes. */
Answer<std::vector<std::string>> worlds();
Answer<std::vector<std::string>> themes();

// ---- what there is to play, and the order of things --------------------------------------------------------------------

/** A moment of a clip, known beforehand: a foot that comes down ("step"), a blow that lands ("strike"), what is let fly ("launch"). `Figure::update` gives a `Mark` as it is passed. */
struct Moment {
  std::string kind;
  /** The bone that does it: for a weapon or a tool the hand that holds it. */
  std::string bone;
  /** Seconds into the clip. */
  double at = 0;
};

/** What a hand has in a clip. */
struct ClipHand {
  /** "L" or "R". */
  std::string hand;
  /** The prop the clip was drawn with, by its id (`props`); empty where it was drawn for no thing in particular. */
  std::string prop;
  /** Those the hand has the same way: a sword, an axe or a club for a blow. */
  std::vector<std::string> also;
};
/** What a clip does to somebody as it lands: for the rules of a game, which need neither a figure nor a picture to read it. */
struct Blow {
  /** What lands: "edge", "point", "weight" (the head of a maul, a shield), "body", or "thrown" for a stone, an arrow or a spell that was sent off; of an animal also "teeth", "claws", "horn", "tusk", "hoof" or "tail". Empty for a clip that is no blow, or of which nothing is said. */
  std::string by;
  /** The bone that lands, or that it leaves from: that of its mark. */
  std::string bone;
  /** Of an animal: "quick", "heavy" or "big", the three that a player has to tell apart by how it winds up. */
  std::string weight;
  /** Seconds into the clip at which it lands, or leaves the hand: its `strike` or `launch`. */
  double at = 0;
  /** Seconds into the clip from which the figure can turn and go again: what is left of it only settles. */
  double free = 0;
  /** How far ahead of the figure's place it gets as it lands, and over how wide an arc: metres for somebody 1.75 m tall with the weapon the clip was drawn with (`Lunge`: a sword), and degrees; for an animal as it is on this one, measured, all but a blow that goes all round (360). Noughts for what is sent off. */
  double reach = 0;
  double arc = 0;
  /** Which way it goes, degrees to the left: 0 ahead, 180 at whoever is behind (an animal's `KickStrike`). */
  double to = 0;
};
/** The other one of an act of two: the clip they play, when they begin it, and where they stand, seen from the one whose clip this is: metres to the left of it and ahead of it (for two of 1.75 m), turned so many degrees to the left of the way it faces. Played the other way round, both of them, `left` and `yaw` are to the right. */
struct ClipOther {
  std::string clip;
  double left = 0;
  double ahead = 0;
  double yaw = 0;
  /** Seconds from the beginning of this clip to that of theirs; under 0 they begin first. */
  double after = 0;
};
/** What somebody else can do about a clip, who faces the one that plays it. */
struct ClipAnswer {
  std::string clip;
  /** "struck": the blow lands. "guard": it is kept off with the arms. "evade": it meets nothing. "answer": a reply. */
  std::string as;
  /** Where a blow lands on them: "Head", "Chest" or "Hips"; else empty. */
  std::string at;
  /** How far ahead they stand, metres for two of 1.75 m, and how far once they have answered: nearer, where they walk up as they do. */
  double ahead = 0;
  double comes = 0;
  /** Seconds from the beginning of this clip to that of theirs; under 0 they begin first. */
  double after = 0;
  /** Where on this one they lay the hand that reaches: "shoulder", "back"; else empty. */
  std::string touch;
};
/** A clip of the library's: what it is called, how long it is, what happens in it when, what goes before and after it, and how the figure is to be moved while it plays. */
struct ClipOf {
  std::string name;
  /** What kind of thing is done in it (`Move`, `Talk`), and what it is called for people. */
  std::string group;
  std::string label;
  double seconds = 0;
  bool loop = false;
  /** Metres a second over the ground for somebody 1.75 m tall, and which way in degrees from straight ahead, to the left. The clip itself stays on the spot. */
  double speed = 0;
  double heading = 0;
  /** For how many seconds from its beginning it goes at that speed: all of `seconds` for a gait, 0.5 for a dodge, which is where it is going then and gets its weight back; 0 for a clip that goes nowhere. */
  double travels = 0;
  /** Degrees to turn the figure over the whole of the clip, to the left. */
  double turn = 0;
  /** Its moments, in order, of the clip as it was drawn: played the other way round, what the left does the right does, at the same times. */
  std::vector<Moment> marks;
  /** The clip whose pose it begins in and the one whose pose it ends in; empty where that is standing easy. The pose of a clip is its first, of one that `holds` its last: `Parry` begins and ends in `Guard`, `GetUp` begins as `Knockdown` ends. */
  std::string from;
  std::string into;
  /** Whether a clip that does not go round ends in a pose to be held (lying dead) and not back on its feet. */
  bool holds = false;
  /** Where the figure is at its end from where it was at its beginning, for somebody 1.75 m tall: metres to its left, up, ahead. Put it there as what plays next begins. Noughts for a clip that ends on its spot. */
  std::array<double, 3> ends{};
  /**
   * The stretch of a clip that does not go round which can be gone round all the same, for as long as the game likes: seconds, both 0 where
   * there is none. The figure is at `loopTo` as it is at `loopFrom`: `play(name, {.fade = 0, .at = loopFrom})` once it is there,
   * or let it go on.
   */
  double loopFrom = 0;
  double loopTo = 0;
  /**
   * From and to which height what it is done at can be, and how far ahead (`Workplace`), for a clip that can be told: metres, those of `Write` for
   * somebody 1.75 m tall. Noughts for one that cannot.
   */
  std::array<double, 2> heights{};
  std::array<double, 2> aheads{};
  /** What it does to somebody: when it lands, how far it gets, and when the figure is free again. `Blow::by` is empty for a clip that is no blow. */
  Blow blow;
  /** For one half of an act of two: whom it is done with, one entry for each clip the other may have. */
  std::vector<ClipOther> with;
  /** What others can do about it: the blow taken, kept off or got away from, the wave waved back. Empty where it is nobody else's business. */
  std::vector<ClipAnswer> answers;
  /** What of the body `Figure::gesture` takes of it by itself ("L", "R", "both", "head", "upper"), for a clip that reads well over a gait; empty for one that is meant for the whole body. */
  std::string gesture;
  /** What of the body `Figure::aim` turns while it plays: "barrel", the trunk with the gun or the crossbow in both hands; "trunk", the trunk with both hands on one thing; "L", "R", "both", an arm or both; empty for one that sends nothing off and strikes nothing with a hand. */
  std::string aims;
  /** The hands that have something in it, the left one first. */
  std::vector<ClipHand> hands;
  /** Every prop it is drawn with, in a hand or beside the figure: what `makeProps` is to be asked for where it is played with `props`. */
  std::vector<std::string> props;
};
Answer<std::vector<ClipOf>> clips();

/** What somebody does who is struck. */
struct Struck {
  std::string clip;
  /** Whether it is played the other way round (`Playing::mirror`, `Gesturing::mirror`). */
  bool mirror = false;
  /** Whether it is laid over what plays (`Figure::gesture`), which goes on under it; else it is played, and breaks that off. */
  bool over = false;
  /** Where the blow came from: "front", "behind", "left" or "right". */
  std::string side;
};
/**
 * The answer to a blow by where it comes from, degrees to the left of the way the one who is struck faces (0 in front, 90 on the
 * left, 180 behind), and by how hard it lands: "light", taken over a walk or a wind-up; "heavy", which breaks off what was being
 * done and costs four steps; "down", off the feet (then as `ClipOf::from` and `into` say: `Fallen`, `GetUp`); "dead". Each begins
 * with the blow: start it as the other one's `strike` is passed.
 */
Answer<Struck> struckFrom(double from, const std::string& how = "light");
/** Something that struck a body: on which bone, which way it was going, how fast (metres a second) and how much of it there is (kilograms; infinity for a wall or the ground). */
struct Impact {
  std::string bone = "Chest";
  std::array<double, 3> dir{};
  double speed = 0;
  double mass = 0;
};
/** The expressions a face can wear, by name. */
Answer<std::vector<std::string>> expressions();
/** The shapes a face is moved by, in the order `Pose::face` and `Shapes::of` number them. */
Answer<std::vector<std::string>> faceShapes();
/**
 * The one picture that all flat triangles (`Level::faceted`) are painted from: 512 pixels by 256, four bytes each, which are shares
 * and no colours (read them as they are, not as sRGB). It wants every smaller size of itself, linear between pixels and sizes, and ends at its sides.
 * How a pixel finds its place in it is in native/vulkan/glsl/paint.glsl; `View` does all of it by itself. The first call draws it, once for
 * all threads: a moment that a game with this look may want to have behind it, as `start`. (Of a game that never calls it, `View::add` does, with the first that is faceted.)
 */
Answer<std::vector<uint8_t>> facetPicture();
/** The bones, in the order a vertex numbers them and `Pose::bones` has them. */
Answer<std::vector<std::string>> bones();

// ---- props -------------------------------------------------------------------------------------------------------------
//
// The library's things for the hands: weapons, tools, vessels, instruments. They are made by themselves, for as many figures
// as there are, all of one call on one picture:
//
//   const auto things = flexoid::makeProps({{.id = "sword"}, {.id = "cup"}, {.id = "sword", .key = "red", .colors = {{"grip", "#8a2b2b"}}}});
//   figure->bring(things->kept);                 // from now on it can take them
//   figure->take("red", "R");                    // … into a hand, by key
//   figure->play("Drink", {.props = true});      // … or as a clip was drawn with them, for as long as it plays
//   figure->pose()->props;                       // where they are, to be drawn with `things->levels`

/** A prop of the library's. */
struct PropOf {
  std::string id;
  /** What it is called for people, what it is in a line, and what it is for ("weapon", "tool", "vessel" …). */
  std::string label;
  std::string about;
  std::string kind;
  /** Its colours, by name. */
  std::vector<std::string> channels;
  /** Its parts that move, by name (`Figure::work`): a lid, a bolt, the bellows of a forge. */
  std::vector<std::string> parts;
};
Answer<std::vector<PropOf>> props();

/** A colour of a prop: which of `PropOf::channels`, and what it is to be, as "#rrggbb". */
struct Coloured {
  std::string channel;
  std::string color;
};
/** A prop that is wanted. */
struct Prop {
  std::string id;
  /** What it goes by, where that is not its id: one prop may be there more than once, a red and a green book. */
  std::string key;
  std::vector<Coloured> colors;
  /** "pristine", "worn", "ragged" or "torn"; worn, unless given. */
  std::string condition;
  /** The size of the hand and of the body it is for, against those of an adult of 1.75 m (`Person::hand`, `Person::body`): 1, unless given. */
  std::optional<double> hand;
  std::optional<double> body;
  /** As one stiff mesh, its parts where they lie at rest and without its smallest pieces: for somebody further off. */
  bool whole = false;
};
/** Where a thing the outfit keeps is now, or a prop, or a part of one. */
struct Placed {
  std::string id;
  /** Whether it is seen: in a bag it is not. */
  bool shown = false;
  /**
   * Three rows of four, from the thing's own space to the figure's. One that is mirrored, for the other hand, has its
   * triangles the other way round. A rope or a net has more than one bone: twelve numbers for each, in the order its
   * vertices number them.
   */
  std::vector<float> at;
  /** How far it is in each of the shapes that bend it, where it has some (a bow's string, a bellows), as `Shapes::of` numbers them. */
  std::vector<float> shapes;
  /** Whether it has cloth that the wind moves (a banner's): the last three of its `shapes`. */
  bool cloth = false;
};
/** The wind, for what has cloth that moves in it. */
struct Wind {
  /** Metres a second: 1 is a day without wind, 5 a breeze, 12 a hard wind. */
  double speed = 1;
  /** The way it blows to: degrees to the left of +Z. */
  double heading = 0;
};
struct Pose;
/** Props that are made. */
struct Props {
  /** In the order they were asked for: their meshes in `Level::things`, by key, and those of their parts by key and part ("crossbow/bolt"); no `pieces`. */
  std::vector<Level> levels;
  /** How each lies when nobody has it, in its own space: for one that is on the ground or on a wall. */
  std::vector<Placed> lying;
  /**
   * How each stands by itself, for one that a figure has set down: upright, with the middle of its foot at the origin; what is driven
   * into the ground (a banner) goes 20 cm under it. One with nothing to stand on is as in `lying`. `alone` makes a pose of it.
   */
  std::vector<Placed> standing;
  /** What `Figure::bring` needs, on whichever thread: some hundred bytes a prop, without meshes and pictures. */
  std::vector<uint8_t> kept;
};
/** Props in one call: some milliseconds each. Of `Making` it takes `levels`, `atlas` and `style`. */
Answer<Props> makeProps(const std::vector<Prop>& of, const Making& how = {});
/**
 * A prop that nobody has, as it is at this moment: a pose with that one thing in it, for `View::pose`. `all` is `Props::standing` (or
 * `lying`). What has no cloth needs this once; a banner once a frame, with the wind and a time that goes on: three numbers are worked
 * out. The wind is told in the thing's own space: its heading less the way the thing is turned.
 *
 *     const auto stands = people.stand(kind, "banner", flex::stood(there, turn));
 *     // each frame
 *     people.pose(stands, *flexoid::alone(things->standing, "banner", {.speed = 5, .heading = 90 - turned}, time));
 */
Answer<Pose> alone(const std::vector<Placed>& all, const std::string& key, const Wind& wind = {}, double time = 0);

// ---- a figure that moves -----------------------------------------------------------------------------------------------

/** Something a clip of work is done at: what it is, for people to read, and where, in the figure's own space (metres to its left, up, ahead). */
struct WorkSpot {
  std::string what;
  std::array<double, 3> at{};
};

/** How a clip is played. */
struct Playing {
  /** Seconds in which it takes over from what plays: 0.25, unless given. */
  std::optional<double> fade;
  /** Whether it goes round; as the clip says, unless given. */
  std::optional<bool> loop;
  /** 1, unless given: 2 is twice as fast. */
  std::optional<double> speed;
  /** Seconds into it at which it begins. */
  std::optional<double> at;
  /** The other way round, left for right; as the figure is, unless given. */
  std::optional<bool> mirror;
  /**
   * Whether it has what the clip was drawn with, out of what it was brought: in the hand from the moment the clip takes it up,
   * on its body or beside it, for as long as this clip plays. What a hand had goes away for it, unless it is that very prop;
   * what the figure was not brought is left out. Else, and unless given, the hands keep what they have.
   */
  std::optional<bool> props;
  /** Props by their keys, to have in place of what the clip was drawn with, where a hand has them the same way (`ClipHand::also`). To name one is to ask for `props`. */
  std::vector<std::string> prefer;
};

/** How a gesture is laid over the clip that plays. */
struct Gesturing {
  std::optional<double> fade;
  std::optional<bool> loop;
  std::optional<double> speed;
  /** What of the body it takes: an arm ("L", "R"), "both" of them, the "head" alone, or everything above the hips ("upper"). As the clip says, unless given, or both arms and the head. */
  std::optional<std::string> part;
  /** Seconds into it at which it stays until it is let go; then it plays on from there. */
  std::optional<double> hold;
  std::optional<bool> mirror;
  /** As in `Playing`, for as long as the gesture is on. */
  std::optional<bool> props;
  std::vector<std::string> prefer;
};

/** A face to wear, and how much of it, 0 to 1 (`Figure::wear`). */
struct Worn {
  std::string face;
  double amount = 1;
};

/** How it is to go about on foot (`Figure::go`). */
struct Going {
  /** The clip it stands in where it does not go: "Idle", unless given. */
  std::optional<std::string> idle;
  /** Past a fast run every step becomes a longer leap, four metres and more; else the fastest is a sprint. Straight ahead alone. */
  std::optional<bool> leaps;
  /** It is moved by the game, at this very speed and this very way, and only the legs are to go with it: else it picks speed up and loses it as a body does. The way may change by any angle at any moment. */
  std::optional<bool> now;
};
/** Where a thing stands: the middle of its foot, and degrees to the left of +Z. */
struct Stood {
  std::array<double, 3> at{};
  double yaw = 0;
};
/** A way in which somebody is carried by somebody else (`Figure::carriedBy`). */
struct CarryOf {
  /** "lap", "arm", "arms", "shoulder", "two" or "beside". */
  std::string how;
  /** What the one who is carried plays, and what whoever carries them does: a clip, or a gesture over their steps. */
  std::string clip;
  std::string by;
  /** The same for the second of two who carry, and how far ahead of the first that one goes, metres. */
  std::string also;
  double ahead = 0;
};
Answer<std::vector<CarryOf>> carries();
/** Where a thing is taken hold of, and which way the handle runs there: in its own space, metres (`Load`). */
struct Handle {
  std::array<double, 3> at{};
  std::array<double, 3> along{0, 1, 0};
};
/** Over the ground, for whoever moves a figure. */
struct Gone {
  /** Metres a second. */
  double speed = 0;
  /** Which way: degrees to the left of the way it faces. */
  double heading = 0;
};
/** The clips `Figure::go` makes its steps of, and the one it stands in: what `Making::clips` is to have for somebody who goes about, so that none has to be baked when it is wanted. */
Answer<std::vector<std::string>> gaits(const Going& how = {});

/** A moment that was passed: a foot that comes down ("step"), a blow that lands. */
struct Mark {
  std::string kind;
  /** The bone that does it. */
  std::string bone;
  std::string clip;
  /** Where in the clip it lies, in seconds: `Figure::time` less this is how long ago it was, at the clip's own speed. */
  double at = 0;
};

/** A figure as it stands at this moment, in its own space: a game puts it where it is in the world. */
struct Pose {
  /** Twelve numbers a bone, three rows of four: from where a vertex was made to where it is. */
  std::vector<float> bones;
  /** How much of each shape of the face there is, 0 to 1, in the order of `faceShapes`; empty where the face does not move. */
  std::vector<float> face;
  /** What the outfit keeps, by the place it is kept at. */
  std::vector<Placed> things;
  /** The props it has: a mesh of `Props::levels` each, by the same name. */
  std::vector<Placed> props;
  /** Of an animal: the places on it to hang something on or to bring something to, by name ("mouth", "neck", "saddle"), +Y out of the body and +Z ahead. */
  std::vector<Placed> places;
  /**
   * Where each hand has what it holds, the left one's twelve numbers and then the right one's: three rows of four, from the
   * space of the thing to the figure's. Of an empty hand, where it would have a handle. A thing for a hand has its origin where
   * the fist is on it: +Y along the handle, out past the thumb (a blade, the head of an axe); +Z ahead, the way the knuckles
   * face (the edge that cuts, a barrel); +X to its own left. The palm lies on its right in a right hand and on its left in a
   * left one, and the fingers close round its front. One mesh serves both hands.
   */
  std::vector<float> grips;
  /** Between its eyes. */
  std::array<double, 3> eye{};
  /** Where its hips are: a ball about them as wide as `Person::reach` has all of it in. */
  std::array<double, 3> hips{};
  /** Whether its left foot and its right one bear its weight; known only where it was told of the ground (`Figure::ground`). */
  std::array<bool, 2> stands{};
};

/**
 * A figure that moves: its clips, its face, its hands. Any number of the same person can be made from one `Person::kept`:
 * the first reads it, and while one of them is there, on whichever thread, the next has what was read and costs a fraction of it.
 *
 * It belongs to the thread that makes it and is asked there alone. It is a handle: a copy is the same figure again, and the
 * last one may be let go on any thread.
 */
class Figure {
 public:
  /** `kept`: what `make` gave with the person. `seed`: what its blinks and glances come of: another for each figure of a scene, and the scene goes the same way every time. */
  static Answer<Figure> make(const std::vector<uint8_t>& kept, double seed = 1);
  /** One that was not made by `make` is no figure, and has only refusals for an answer. */
  Figure() = default;
  explicit operator bool() const { return in != nullptr; }

  /**
   * Be somebody else from now on, who was made meanwhile (`Person::kept`): mostly the same one with other hair, another face or another colour (`Maker`).
   * Whatever plays goes on from the moment it is at, with its gestures, its face, what it holds and where it stands. For another body
   * the clips are baked anew, some milliseconds each, unless they came with the person. `View::change` is the same for what is drawn.
   */
  Answer<bool> change(const std::vector<uint8_t>& kept) const;

  /** Play a clip of the library's in place of the one before; how many seconds it takes. */
  Answer<double> play(const std::string& clip, const Playing& how = {}) const;
  /**
   * What a clip is done at from now on (`Workplace`): where everything then is, as this figure plays the clip. Say it before the clip is played; one that
   * plays goes on at the new place. The clip is baked for it here and now, some milliseconds, unless it was baked with the person
   * (`Making::worked`) or this figure was told the same before: each place is baked once and kept. `{}` is the clip as it was drawn.
   * A prop the figure was brought stands there as it was made (an anvil 0.76 m high): what is to be higher or lower is the game's own.
   *
   *     figure.workAt("Hammer", {.height = 0.9});
   *     figure.play("Hammer");   // the face of the hammer is at 0.9 m at its `strike`
   */
  Answer<std::vector<WorkSpot>> workAt(const std::string& clip, const Workplace& place = {}) const;
  /** Lay a clip's arms over what plays: a wave while it walks. */
  Answer<bool> gesture(const std::string& clip, const Gesturing& how = {}) const;
  /**
   * Go on foot, at so many metres a second (0: stand) and any way: `heading` is in degrees to the left of the way it faces, 90 to
   * its left, 180 or -180 straight back, and its chest and its head stay on what is before it. The steps are made for that
   * speed and that way out of the gaits (`gaits`) that lie next to them. Call it when either changes, or every frame; it goes
   * on until a clip is played, and begins again after that with the next call. `pace` and `pause` are for clips, not for this.
   *
   *     figure.go(3, 90);
   *     // each frame
   *     figure.update(dt);
   *     const Gone at = *figure.going();   // it gets round and up to speed as fast as a body does: move it at this
   */
  Answer<bool> go(double speed, double heading = 0, const Going& how = {}) const;
  /** The speed and the way its feet are drawn for since the last `update`: what a game moves it by, for as long as that update was. */
  Answer<Gone> going() const;
  /** Let the gestures go: all of them, or those that have something of a part of the body (`Gesturing::part`). */
  Answer<bool> letGo(const std::string& part = "") const;
  /**
   * A knock that whatever plays goes on under, a clip, its steps, a gesture: the chest gives way, the head stays behind and is thrown
   * after it, and in half a second both are back. For a hit on somebody who is not to be interrupted; nothing is let go of and no
   * mark is lost. `from`: the side it came from, degrees to the left of the way it faces (0 in front, 180 behind). `much`: 0.5
   * for a tap, 1 for a hard one. Several add up.
   */
  Answer<bool> jolt(double from = 0, double much = 1) const;
  /** Everything stops, and it stands as it was made. */
  Answer<bool> stop() const;
  /** How many seconds into its clip it is. */
  Answer<double> time() const;

  /**
   * The clip that plays goes on at another speed from where it is, with nothing begun again: a blow at `b` seconds of a
   * clip of `l` falls `w` seconds from now at the speed `b / w`, and what comes after it takes `r` at `(l - b) / r`. 0 has it
   * stand still. Whether a clip plays.
   */
  Answer<bool> pace(double speed) const;
  /** The same for the gestures: for all of them, or for those that have something of a part of the body. Whether there is one. */
  Answer<bool> paceGesture(double speed, const std::string& part = "") const;
  /**
   * The clip stays as it is until `resume`: from now on, or from the moment it comes to `at` seconds: an arm drawn back that
   * waits. It comes there to the moment, however long the steps are; a mark that lies behind it is told when it has gone on,
   * one right there as it arrives. One that is past `at` already stays where it is, and one that goes round comes round to
   * it. The face, the gestures and a cross-fade go on meanwhile. Whether a clip plays.
   */
  Answer<bool> pause(const std::optional<double>& at = {}) const;
  /** What was paused goes on from there. Whether something was. */
  Answer<bool> resume() const;

  /** Wear an expression whatever plays, so much of it (0 to 1), and with the body too if `body`. */
  Answer<bool> express(const std::string& face, double amount = 1, bool body = false) const;
  /**
   * Wear one face or several at once, each with its amount, and take so many seconds to get there: `wear({{"grief", 0.8}, {"angry", 0.3}}, 4)`
   * comes over four seconds, evenly from the face there is, and the same however long a frame is. Said once. The body stays as `express` left it.
   */
  Answer<bool> wear(const std::vector<Worn>& faces, double seconds = 0) const;
  /** Wear what the clip asks for again: soon, or in so many seconds. */
  Answer<bool> atEase(double seconds = 0) const;
  /** Say something: the mouth works at it, for so many seconds, or as long as it takes. How long that is. */
  Answer<double> say(const std::string& text, const std::optional<double>& seconds = {}) const;
  /** Speak without words, for as long as this is on. */
  Answer<bool> talk(bool on) const;
  /** Look at a point in its own space, with the eyes. */
  Answer<bool> lookAt(const std::array<double, 3>& at) const;
  /** Look where it will again. */
  Answer<bool> lookAway() const;

  // What follows is laid over whatever plays, a clip, a gesture or its steps, from the next `update` on until it is called off.
  // Points are in the figure's own space, as everywhere: a game that has it at `at` and turned by `yaw` turns a place of its world back by that.
  /**
   * Turn the head to a point, and keep it there while the point or the figure moves: call it again when either has. It goes 85 degrees
   * to either side of the chest, 40 up and 46 down, and is there in 0.16 s; what comes to be behind is let go of. `chest`, 0 to 1:
   * how much the chest helps with what is more than 30 degrees to a side (not while it aims, which has the trunk). The eyes
   * go to the point too, unless `lookAt` has sent them elsewhere. One that lies turns its head on the ground.
   * `seconds`: a look that takes its time. The eyes are there first, the head and the neck come after them and the chest last, and all are
   * there when it is over. Another point more than 30 cm off is another look, and one that moves less is still the same, so this may be said every frame.
   */
  Answer<bool> watch(const std::array<double, 3>& at, double chest = 0, double seconds = 0) const;
  Answer<bool> watchOff(double seconds = 0) const;
  /**
   * Aim, by degrees to the left of where it faces and up from the level, or at a point. What of the body goes there the clip says that
   * has it (`ClipOf::aims`): the barrel of a gun or a crossbow, the arm a spell or a stone leaves, both hands on a bow, the
   * arm that strikes. While a clip or a gesture is on that has nothing to aim, this only waits: it can stay set through a
   * fight. Up and down a body aims 40 and 60 degrees with a gun, and further with an arm; to its left 60 and to its
   * right 15 with a gun, for that is as far as a waist goes: turn the figure to what is further round.
   */
  Answer<bool> aim(double yaw, double pitch) const;
  Answer<bool> aimAt(const std::array<double, 3>& at) const;
  Answer<bool> aimOff() const;
  /** By how many degrees the body fell short of the line in the last `update`. */
  Answer<double> aimShort() const;
  /**
   * Bring a hand ("L" or "R") to a point: its wrist, the bone the hand turns on, is there when `weight` is 1, and so much of the
   * way for less, which is how it is eased in and out. The elbow stays on the side the clip has it, and no joint goes further than
   * it goes: past the arm's length the arm is straight toward the point.
   */
  Answer<bool> reach(const std::string& hand, const std::array<double, 3>& at, double weight = 1) const;
  Answer<bool> reachOff(const std::string& hand) const;
  /**
   * Lean over whatever plays, from now on, in degrees: the trunk from the waist, `back` and `aside` (to its left), and the
   * shoulders turned to its left (`turn`) and leant to it (`lean`). `Footing::tilt` and `Pushed` say how much; all 0 is upright again.
   */
  Answer<bool> bend(double back, double aside = 0, double turn = 0, double lean = 0) const;
  /**
   * The one it is with, in a clip for two (`ClipOf::with` says which clips those are, and where the other stands): its hands go where that
   * one's body really is, however tall and broad either is. Both have to be told by `place` where they stand, and the other
   * is updated first. Asked for once: it holds until `withOff`, and does nothing while the two are in no such clips. It is said by the
   * one whose hands go to the other: who helps, holds or binds, and in a `Give` and `Take` the one who takes. Where both do the same
   * (`Handshake`, `HighFive`) one of the two says it, and both hands go halfway.
   *
   *     helper.with(fallen);
   *     // each frame
   *     fallen.place(there, yaw), helper.place(beside, turned);
   *     fallen.update(dt), helper.update(dt);
   */
  Answer<bool> with(const Figure& other) const;
  Answer<bool> withOff() const;
  /**
   * Lay a hand ("L" or "R") on somebody else, whatever either of them does: on "hand" (hand in hand), "forearm", "upperArm", "shoulder",
   * "chest", "belly", "back", "head", "forehead", "cheek", "thigh" or "shin", on their left or on their right. It lies there with
   * its palm, the fingers round what is under them; a hand that is taken is turned to it, palm to palm. `weight` is how much of the way
   * it goes, 0 to 1, which is how it is eased in and out. Both are told by `place` where they stand, and the other is updated first.
   * A hand on a hand that does not get there is met by it, as a child holds up its own: by `meet` metres at most (0: it lies still, and is
   * taken from the side that faces the one who takes it: how a hand is held at a bed).
   * So the other's `pose` is taken after this one's `update` as well.
   */
  Answer<bool> touch(const std::string& hand, const Figure& other, const std::string& where, const std::string& side = "L", double weight = 1, double meet = 0.35) const;
  Answer<bool> touchOff(const std::string& hand) const;
  /** How far that hand was from its spot in the last `update`, in metres: they stand too far apart, or one is too tall for the other. */
  Answer<double> touchShort(const std::string& hand) const;
  /**
   * Be carried by somebody, whatever the size of either: on a "lap", on an "arm", in both "arms", over the "shoulder", by "two" (`also`
   * is the one who goes ahead with the legs), or go "beside" them, an arm over their shoulders. The game plays the clips that
   * `carries` names; this puts the one who is carried where the other's body has room for them, and lays the hands of both on each
   * other. `weight` 0 to 1 is how much of the way it is from where `place` has it, which is how somebody is taken up and set down.
   * Whoever carries is told by `place` where they stand and is updated first, the one who is carried after them; `carriedAt` then
   * says where that one is to be drawn, and the bearers' `pose` is taken after that `update` as well. It holds until `carriedOff`.
   *
   *     child.play("OnArm"), mother.play("Walk"), mother.gesture("HoldChild");
   *     child.carriedBy(mother, "arm");
   *     // each frame
   *     mother.place(there, yaw), mother.update(dt), child.update(dt);
   *     const auto at = child.carriedAt();
   */
  Answer<bool> carriedBy(const Figure& by, const std::string& how, double weight = 1, const Figure* also = nullptr) const;
  Answer<bool> carriedOff() const;
  /** Where it is, carried or not: as the last `update` left it, or as `place` has it. */
  Answer<Stood> carriedAt() const;
  /** How far the hands were from their places in the last `update`, metres: its own left and right, and the bearer's. One is too tall for the other. */
  Answer<std::array<double, 4>> carriedShort() const;
  /**
   * The ground it stands on, wherever it goes: how high it is at a place of the game's world, x and z in metres. `from` is the height
   * the foot is at that asks: a floor more than a step above that is another storey, or a wall. Asked some ten times an `update`, and
   * only in there. `place` has to say where the figure is, before every `update`. A foot is then put where the ground is, its
   * sole laid to a slope, on a flight of stairs wholly on a tread, and stays where it was put; the hips go along evenly.
   * The game moves the figure as evenly as it wants it to go: over stairs up the line through the middles of the treads, over
   * one step in a ramp as long as a stride. Its bones stay in the figure's own space.
   *
   *     figure.ground([&](double x, double z, double from) { return land.height(x, z); });
   *     // each frame
   *     figure.place({x, land.height(x, z), z}, yaw);      // yaw: degrees to the left of +Z, about +Y
   *     figure.update(dt);
   */
  Answer<bool> ground(const std::function<double(double x, double z, double from)>& height) const;
  Answer<bool> place(const std::array<double, 3>& at, double yaw) const;
  Answer<bool> groundOff() const;

  /** What props there are for it from now on: `Props::kept`. What it has already it keeps. */
  Answer<bool> bring(const std::vector<uint8_t>& kept) const;
  /**
   * Take a thing the outfit keeps ("hipL"), or a prop it was brought by its key, into a hand ("L" or "R"); and put it back
   * where it is kept, or a prop there where nothing hangs. A clip that draws or stows a thing does that by itself.
   */
  Answer<bool> take(const std::string& thing, const std::string& hand = "R") const;
  Answer<bool> putBack(const std::string& hand, const std::string& thing) const;
  /**
   * Close a hand, whatever the clip does with its fingers, round something of the game's own: a handle that is so many metres
   * across (its X) and deep (its Z). `Pose::grips` says where that is: what is thicker than a fist is hollow lies against the
   * palm. What the outfit keeps and the hand had goes back to its place.
   */
  Answer<bool> grasp(const std::string& hand, const std::array<double, 2>& thick = {0.03, 0.03}) const;
  /** The hand lets go of what it has, and is the clip's again. A thing of the outfit's goes back to its place, a prop is gone. */
  Answer<bool> open(const std::string& hand) const;
  /** A part of a prop it has, so much of its way (0 to 1): a crossbow that stays spanned, a lid that is up. A clip that was given its `props` works them itself. Whether the prop has such a part. */
  Answer<bool> work(const std::string& prop, const std::string& part, double much) const;
  /**
   * Where a prop it has stands, or would if it were let down as it is: the middle of its foot, and how it is turned, in the game's world where
   * `place` has said where the figure is. Asked at the `release` of a clip that sets one down (`BannerSet`, `SetDownPail`): one of the
   * game's own then stands there (`Props::standing`), and takes the place of the clip's.
   */
  Answer<Stood> standsAt(const std::string& prop) const;
  /** The wind where it is, for the cloth of what it carries: from now on. Told in the game's world, where `place` has said how it is turned. Nobody has to: then there is hardly any. */
  Answer<bool> wind(const Wind& wind) const;

  /** So many seconds further: once a frame. What was passed on the way is given back. */
  Answer<std::vector<Mark>> update(double dt) const;
  /** As it stands now. */
  Answer<Pose> pose() const;

 private:
  struct Inside;
  std::shared_ptr<Inside> in;
  Inside& inside() const;
  friend class Load;
};

// ---- animals -----------------------------------------------------------------------------------------------------------
//
// An animal is made as a person is, from a few words of JSON, and what is made of it is a `Person` as well: `flexoid_view.h`
// draws the two alike. What moves is an `Animal` in place of a `Figure`:
//
//   const auto ram = flexoid::makeAnimal(R"({"species": "sheep", "wear": {"neck": "bell"}})");
//   const auto one = flexoid::Animal::make(ram->kept);
//   one->play("Attack");
//   for (const flexoid::Mark& m : *one->update(1 / 60.0)) if (m.kind == "butt") …;
//   const auto pose = one->pose();                                 // bones, eye, hips, places

/** What may be set from one number to another: how long a neck is. */
struct SliderOf {
  std::string name;
  std::string label;
  double min = 0;
  double max = 0;
  /** What it is where neither the breed nor the configuration says it. */
  double usual = 1;
};
/** What may be one of several: its ears "up" or "floppy". The first is what it is where nobody says. */
struct ChoiceOf {
  std::string name;
  std::string label;
  std::vector<std::string> values;
};
/** A kind of animal, and all there is to say of one in its configuration: `{"species", "breed", "size", "body": {slider: number}, "options": {choice: value}, "pattern", "colors": {name: "#rrggbb"}, "wear": {slot: id}, "worn": 0 to 3, "stripped": true, "seed", "style"}`. */
struct AnimalOf {
  std::string species;
  std::string label;
  std::string about;
  /** Where it belongs: "farm", "forest", "water" … */
  std::string group;
  /** The first is the usual one. */
  std::vector<std::string> breeds;
  std::vector<SliderOf> sliders;
  std::vector<ChoiceOf> options;
  std::vector<std::string> patterns;
  /** The names of its colours. */
  std::vector<std::string> colors;
  /** What it can play; a breed may have some of its own besides. */
  std::vector<std::string> clips;
  /**
   * What `"stripped": true` makes of it, for a game in which somebody has worked on it: "skinned" (flesh from behind the head to the wrists
   * and the hocks; colours `flesh`, `fat`, `sinew`), "plucked" (a bird; colour `plucked`), or "" where it changes nothing. It is a body of
   * its own on the same bones: make it beforehand, let the `Animal` that lies there go on, and draw the other with its pose.
   */
  std::string stripped;
};
Answer<std::vector<AnimalOf>> animals();

/**
 * All of an animal in one call, from its configuration as JSON. Of `Making` it takes `levels`, `atlas` (256 at the least) and `clips`: those
 * that are kept with it, and an `Animal` can play no others; where none is named, every one it has, one to three megabytes.
 * It has 8,000, 4,000 and 2,000 triangles at levels 1, 2 and 3, and a quarter of that where it is less than half a metre high.
 * Its faces, hands and things are nothing, and `Person::hand` and `Person::body` say nothing of it.
 */
Answer<Person> makeAnimal(const std::string& config, const Making& how = {});

/** A part of an animal that can be hit: all that is nearer than `radius` to the line from one point to the other. */
struct HitShape {
  /** "head", "neck", "body", "legs", "tail" or "wing". */
  std::string name;
  /** The bone it goes with, and which that is in `Animal::bones` and `Pose::bones`: that matrix puts the two points to where they are now. */
  std::string bone;
  int index = 0;
  /** In the animal as it was made, metres. */
  std::array<double, 3> from{};
  std::array<double, 3> to{};
  double radius = 0;
};
/** A way an animal has of going ahead: metres a second, and the radius of the tightest circle it goes round at that, metres. */
struct GaitOf {
  std::string clip;
  double speed = 0;
  double circle = 0;
};
/** What the rules of a game ask of an animal's body. Its lock-on point is the place "aim" in every `Pose`. */
struct AnimalBody {
  /** As it stands, metres: how high, horns and all; from its nose to the end of its tail; and from side to side, the gap it goes through. */
  double height = 0;
  double length = 0;
  double width = 0;
  /** So far over `Pose::hips` a bar hangs clear of it. */
  double bar = 0;
  /** (of every clip it has, whether that was kept or not) */
  std::vector<GaitOf> gaits;
  std::vector<HitShape> shapes;
};

/** How an animal plays a clip. */
struct AnimalPlaying {
  /** Seconds in which it takes over from what plays: 0.25, unless given. */
  std::optional<double> fade;
  /** Whether it goes round; as the clip says, unless given. */
  std::optional<bool> loop;
  std::optional<double> speed;
  /** Seconds into it at which it begins. */
  std::optional<double> at;
  /** Whether a clip that ends in another (`ClipOf::into`: it lies down, and lies) goes on into that by itself, where that was kept too; true, unless given. */
  std::optional<bool> goOn;
};

/**
 * An animal that moves. Any number of the same can be made from one `Person::kept`, and they share their clips: the first
 * takes some milliseconds, the next a fraction of one. As with a `Figure`: it belongs to the thread that makes it, and a copy
 * is the same animal again.
 */
class Animal {
 public:
  /** `kept`: what `makeAnimal` gave with it. */
  static Answer<Animal> make(const std::vector<uint8_t>& kept);
  Animal() = default;
  explicit operator bool() const { return in != nullptr; }

  /** What was kept for it to play: name, `group`, `label`, `seconds`, `loop`, `speed`, `heading` and `travels` for this very animal, `marks` (without a bone), `from`, `into` and `blow`. The rest says nothing. */
  Answer<std::vector<ClipOf>> clips() const;
  /** Its bones by name, in the order of `Pose::bones`. They are other ones for other species. */
  Answer<std::vector<std::string>> bones() const;
  /** How large it is, how fast and how tight it goes, and what of it can be hit. */
  Answer<AnimalBody> body() const;

  /** Play a clip in place of the one before; how many seconds it takes. */
  Answer<double> play(const std::string& clip, const AnimalPlaying& how = {}) const;
  /** The clip that plays, which may be one that it went on into; empty for none. */
  Answer<std::string> playing() const;
  /** How many seconds into its clip it is. */
  Answer<double> time() const;
  /** The clip that plays goes on at another speed from where it is; 0 has it stand still. Whether one plays. */
  Answer<bool> pace(double speed) const;
  /**
   * How badly it is off, from now on: "whole", "hurt" (it breathes hard as it stands) or "badly" (it limps, and holds itself
   * low). What plays goes over into the clip for that from the same moment of its round, and so does what is played later:
   * "Walk" is then `WalkBadly`, which `playing` says and whose speed `clips` has. Those clips are kept with it as any other:
   * `IdleHurt`, `IdleBadly`, `WalkBadly`, `RunBadly`. Where one is not there, the clip that was asked for plays. And what breaks
   * off this kind when it is hurt is gone, at once and at every level: horns and slabs of the gatebreaker.
   */
  Answer<bool> condition(const std::string& how) const;
  /**
   * It flinches from a blow, half a second long, over whatever plays, which goes on, and its feet with it: from so many degrees to
   * its left (0: from the front, 180: from behind), and how hard: 1 as a rule, 1.5 at the most.
   */
  Answer<bool> flinch(double from = 0, double much = 1) const;
  /** Everything stops, and it stands as it was made. */
  Answer<bool> stop() const;

  /**
   * Look at a point in its own space, with its eyes, its head and its neck, over whatever plays and until it is told otherwise: a
   * long neck comes round 100 degrees, one that has none turns its head by 35. What is behind it is let go of.
   */
  Answer<bool> watch(const std::array<double, 3>& at) const;
  Answer<bool> watchOff() const;

  /** So many seconds further: once a frame. The marks of its clip that were passed on the way are given back. */
  Answer<std::vector<Mark>> update(double dt) const;
  /** As it stands now: `Pose::bones`, `eye`, `hips` (its first bone) and `places`. */
  Answer<Pose> pose() const;

 private:
  struct Inside;
  std::shared_ptr<Inside> in;
  Inside& inside() const;
};

// ---- bodies among each other -------------------------------------------------------------------------------------------

/** A body among others: an upright capsule that goes where it is going. `Crowd` and `steer` are arithmetic with these, and need no figure. */
struct Body {
  /** Which one it is, by a number of the game's own: `Crowd` knows it again by that. */
  int who = 0;
  /** The middle of its feet, and where it means to go, metres a second (not what a push has made of that). */
  std::array<double, 3> at{};
  std::array<double, 3> going{};
  /** Which way it faces, degrees to its left as in `Figure::place`: which shoulder gives way. Left out: the way it goes. */
  std::optional<double> yaw;
  double radius = 0.3;
  double height = 1.75;
  /** Kilograms: of two the lighter gives way more. Infinity is not moved at all. */
  double mass = 70;
  /** It stands its ground, and is pushed like one four times as heavy; it takes no part, as it lies on the ground. */
  bool planted = false;
  bool away = false;
};
/** Two that met, told to each of them once. */
struct Met {
  /** The other one. */
  int with = 0;
  /** "brush": the shoulders just touch; "slide": each is pushed aside, and slips past a little slower; "bump": all but head on. */
  std::string kind;
  /** How fast they came together, metres a second; where, and which way the other one is. */
  double speed = 0;
  std::array<double, 3> at{};
  std::array<double, 3> normal{};
  /** What it was for this one: for `Footing::hit`. */
  Impact impact;
};
/** What the others make of a body in this frame. */
struct Pushed {
  int who = 0;
  /** Metres to move it by now, so that no two are in each other. */
  std::array<double, 3> push{};
  /** A speed that a bump gives it, metres a second, in that one frame: the game lets it die away. */
  std::array<double, 3> shove{};
  /** How much of its own speed it keeps, 0 to 1; and degrees to turn it to its left by, now: two that meet off centre roll round each other. */
  double slow = 1;
  double pivot = 0;
  /** What shows of it, degrees: the last two of `Figure::bend`. */
  double turn = 0;
  double lean = 0;
  std::vector<Met> met;
};
/**
 * Bodies kept out of each other: who gives way, by how much, and who runs into whom. One for a scene, asked once a frame
 * with everybody who is there; whoever is not named any more is forgotten.
 *
 *     Crowd crowd;
 *     const auto all = crowd.update(dt, bodies);            // in the order of `bodies`
 *     for (const Pushed& p : *all) { move(p.who, p.push), slowTo(p.who, p.slow), figure(p.who).bend(0, 0, p.turn, p.lean); }
 */
class Crowd {
 public:
  Crowd();
  Answer<std::vector<Pushed>> update(double dt, const std::vector<Body>& bodies) const;

 private:
  struct Inside;
  std::shared_ptr<Inside> in;
};
/**
 * The way to go for one who sees the others coming: `want`, metres a second, bent round whoever is in the way within `ahead`
 * seconds, and held back where there is no getting round. `care`: at 1 it passes clear, at a half it brushes, at a third it slides past.
 */
Answer<std::array<double, 3>> steer(const Body& me, const std::vector<Body>& others, const std::array<double, 3>& want, double care = 1, double ahead = 1.6);

/** What a body does about a blow. */
struct Upset {
  /**
   * "none": it is down already, or nothing came at it; "lean": taken standing, `Footing::tilt` shows it; "step": a step or two to catch it: play `clip` while
   * `Footing::update` says how it is carried along; "fall": off its feet, at `velocity`: play a fall (`struckFrom` with "down"), then `Footing::down`.
   */
  std::string kind;
  std::string clip;
  bool mirror = false;
  std::array<double, 3> velocity{};
  /** Seconds it lies before it tries to rise. */
  double out = 0;
};
/** How a body is carried along by what it has not caught yet: metres a second, on top of its own; and whether it takes a step for that now. */
struct Carried {
  std::array<double, 3> carry{};
  bool stepped = false;
};
/** How the trunk shows a push: the first two of `Figure::bend`. */
struct Tilt {
  double back = 0;
  double aside = 0;
};
/**
 * A body that keeps its feet, or does not: what blows, a wind and a drop make of it, by its height and weight. It moves nothing and plays
 * nothing: it says what happens, and the game does it. One for each body; a copy is the same one again.
 *
 *     Footing feet(1.75);
 *     const auto u = feet.hit({.bone = "Chest", .dir = {0, 0, -1}, .speed = 3, .mass = 20}, 0.5, yaw);
 *     if (u->kind == "step") figure.play(u->clip, {.mirror = u->mirror});
 *     // each frame
 *     const auto m = feet.update(dt);                         // move it by m->carry * dt
 *     const auto t = feet.tilt(yaw); figure.bend(t->back, t->aside);
 */
class Footing {
 public:
  /** Metres and kilograms; without a mass it has what goes with the height, 70 at 1.75. */
  explicit Footing(double height = 1.75, std::optional<double> mass = {});
  /** A blow. `braced`: how set it was for it, 1 standing square, 0 in the air. `yaw`: which way it faces, degrees, for the way the steps go. */
  Answer<Upset> hit(const Impact& by, double braced = 0.5, std::optional<double> yaw = {}) const;
  /** A steady push, a wind, metres a second squared, for `dt` seconds. */
  Answer<bool> shove(const std::array<double, 3>& accel, double dt) const;
  /** A drop of so many metres, at so much speed over the ground: "none", "knees" (`Land`), "roll" (`Roll`) or "down". */
  Answer<std::string> land(double drop, double speed = 0) const;
  Answer<Carried> update(double dt) const;
  Answer<Tilt> tilt(double yaw) const;
  /** "steady", "stepping", "falling", "limp" or "rising". */
  std::string state() const;
  /** It lies on the ground; whether it has lain for long enough; it gets up; it stands again. */
  void down() const;
  bool canRise() const;
  void rise() const;
  void up() const;

 private:
  struct Inside;
  std::shared_ptr<Inside> in;
};

/**
 * A thing between several who carry it: it is where their hands have it, all of them taken together, and then each hand goes to its
 * own handle. A tall one and a small one bear it aslant, and up a hill it rises with whoever goes ahead. The game draws it where `update` says.
 *
 *     const auto bier = Load::make("stretcher");           // or Load::make({handles}) for a thing of the game's own
 *     bier->by(0, a, "R", "shoulder"), bier->by(1, b, "L", "shoulder"), bier->by(2, c, "R", "shoulder"), bier->by(3, d, "L", "shoulder");
 *     // each frame, once all four are told by `place` where they are and have been updated; their `pose` is taken after this
 *     const auto rows = bier->update();
 */
class Load {
 public:
  /** One of the library's props: the "stretcher" by the ends of its poles (0 behind right, 1 behind left, 2 ahead right, 3 ahead left; ahead is the way it goes), the "bucket" by its bail for two (0, 1). */
  static Answer<Load> make(const std::string& prop);
  /** Anything else, by its handles, those behind first; `up` is its own way up, and one that `hangs` stays plumb whoever holds it higher. */
  static Answer<Load> make(const std::vector<Handle>& handles, const std::array<double, 3>& up = {0, 1, 0}, bool hangs = false);
  std::vector<Handle> handles() const;
  /** Somebody has a handle in a hand ("L" or "R"), "hand", or the pole on that shoulder with the hand on it, "shoulder". `weight` 0 to 1 is how much it is theirs, which is how it is taken and let go. */
  Answer<bool> by(int handle, const Figure& who, const std::string& hand, const std::string& how = "hand", double weight = 1) const;
  Answer<bool> leave(int handle) const;
  /** Where it is in the game's world, three rows of four as in `Placed::at`. While nobody has it, it stays where it was. */
  Answer<std::array<float, 12>> update() const;
  /** How far the hand at a handle was from it in the last `update`, metres. */
  Answer<double> shortBy(int handle) const;

 private:
  struct Inside;
  std::shared_ptr<Inside> in;
};

// ---- as JSON -----------------------------------------------------------------------------------------------------------

/**
 * Any of these as JSON, and back. What was not said is left out, and stays as it is by itself when it is read; `read` is false
 * for a text that is no JSON object, and leaves what it was given alone. (Meshes and pictures are written as lists of numbers,
 * many times their size: what a game keeps of a person in a file is its `config` and its `kept`.)
 */
std::string json(const Workplace& o);
std::string json(const WorkedAt& o);
std::string json(const WorkSpot& o);
std::string json(const Making& o);
std::string json(const Shapes& o);
std::string json(const Piece& o);
std::string json(const Thing& o);
std::string json(const Level& o);
std::string json(const Person& o);
std::string json(const Patch& o);
std::string json(const Patched& o);
std::string json(const Chance& o);
std::string json(const Moment& o);
std::string json(const ClipHand& o);
std::string json(const ClipOther& o);
std::string json(const ClipAnswer& o);
std::string json(const Blow& o);
std::string json(const ClipOf& o);
std::string json(const Struck& o);
std::string json(const Impact& o);
std::string json(const Body& o);
std::string json(const Met& o);
std::string json(const Pushed& o);
std::string json(const Upset& o);
std::string json(const Carried& o);
std::string json(const Tilt& o);
std::string json(const PropOf& o);
std::string json(const Coloured& o);
std::string json(const Prop& o);
std::string json(const Props& o);
std::string json(const Playing& o);
std::string json(const Gesturing& o);
std::string json(const Going& o);
std::string json(const Gone& o);
std::string json(const Mark& o);
std::string json(const Placed& o);
std::string json(const Wind& o);
std::string json(const Stood& o);
std::string json(const CarryOf& o);
std::string json(const Handle& o);
std::string json(const Pose& o);
std::string json(const SliderOf& o);
std::string json(const ChoiceOf& o);
std::string json(const AnimalOf& o);
std::string json(const AnimalPlaying& o);
std::string json(const WoundPlace& o);
std::string json(const HitShape& o);
std::string json(const GaitOf& o);
std::string json(const AnimalBody& o);
bool read(const std::string& text, Workplace& o);
bool read(const std::string& text, WorkedAt& o);
bool read(const std::string& text, WorkSpot& o);
bool read(const std::string& text, Making& o);
bool read(const std::string& text, Shapes& o);
bool read(const std::string& text, Piece& o);
bool read(const std::string& text, Thing& o);
bool read(const std::string& text, Level& o);
bool read(const std::string& text, Person& o);
bool read(const std::string& text, Patch& o);
bool read(const std::string& text, Patched& o);
bool read(const std::string& text, Chance& o);
bool read(const std::string& text, Moment& o);
bool read(const std::string& text, ClipHand& o);
bool read(const std::string& text, ClipOther& o);
bool read(const std::string& text, ClipAnswer& o);
bool read(const std::string& text, Blow& o);
bool read(const std::string& text, ClipOf& o);
bool read(const std::string& text, Struck& o);
bool read(const std::string& text, Impact& o);
bool read(const std::string& text, Body& o);
bool read(const std::string& text, Met& o);
bool read(const std::string& text, Pushed& o);
bool read(const std::string& text, Upset& o);
bool read(const std::string& text, Carried& o);
bool read(const std::string& text, Tilt& o);
bool read(const std::string& text, PropOf& o);
bool read(const std::string& text, Coloured& o);
bool read(const std::string& text, Prop& o);
bool read(const std::string& text, Props& o);
bool read(const std::string& text, Playing& o);
bool read(const std::string& text, Gesturing& o);
bool read(const std::string& text, Mark& o);
bool read(const std::string& text, Placed& o);
bool read(const std::string& text, Pose& o);
bool read(const std::string& text, SliderOf& o);
bool read(const std::string& text, ChoiceOf& o);
bool read(const std::string& text, AnimalOf& o);
bool read(const std::string& text, AnimalPlaying& o);
bool read(const std::string& text, WoundPlace& o);
bool read(const std::string& text, HitShape& o);
bool read(const std::string& text, GaitOf& o);
bool read(const std::string& text, AnimalBody& o);

// ---- the library itself ------------------------------------------------------------------------------------------------

/** Makes the library ready, once for all threads. The first call of anything does it otherwise: a moment that a game may want to have behind it. */
void start();
/**
 * For a thread that is done with the library. What it keeps there so as not to work it out twice (painted faces, fitted
 * hands) goes as the thread ends, and nothing has to be called for that: this gives back nothing sooner. What was handed out
 * stays in any case.
 */
void leave();

}  // namespace flexoid
