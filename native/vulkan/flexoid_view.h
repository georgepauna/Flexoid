// Draws people with Vulkan. A game makes them on any thread (`flexoid::make`), hands them over, stands them as often as it likes,
// poses each as its `Figure` says, and draws them in a frame of its own beside whatever else it has (flex/flex_stage.h says how a
// frame goes).
//
//   flexoid::View people(gpu, stage, target);
//   const auto person = flexoid::make(*flexoid::preset("Knight"));          // on a thread of its own: it takes seconds
//   const auto figure = flexoid::Figure::make(person->kept);
//   const auto knight = people.add(std::move(*person));
//   const auto there = people.stand(knight, flex::stood({2, 0, -5}, 0.6f));
//   figure->play("Walk");
//   … each frame: figure->update(dt); people.pose(there, *figure->pose()); people.prepare(cmd); …
//
// Props are handed over the same way, once for everybody who has something of them:
//
//   auto things = flexoid::makeProps({{.id = "sword"}, {.id = "cup"}});
//   figure->bring(things->kept), figure->take("sword");
//   const auto bag = people.add(std::move(*things));
//   people.props(there, bag);                                               // what `Pose::props` names is drawn from it
//   const auto lies = people.stand(bag, "cup", flex::stood({1, 0.8f, -5})); // … and one that nobody has, on a table
//
// A game that burns, wets or freezes its people writes that in GLSL (glsl/surface.glsl says how) and has it made into a header of
// its own, with `flexoid::SURFACED` in it:
//
//   flexoid::View people(gpu, stage, target, {.surface = &flexoid::SURFACED, .surfaceBytes = sizeof(Burnt)});
//   people.wear(there, &burnt, {.holes = true});                            // until it is told again; nullptr: nothing more
//
// Everything here is called from the thread that records the frame.
#pragma once
#include "flex/flex_stage.h"
#include "flexoid.h"
#include <memory>

namespace flexoid {

/** What was drawn in the last frame, and what it takes. */
struct Drawing {
  uint32_t figures = 0, seen = 0, draws = 0, triangles = 0, shadeDraws = 0, shadeTriangles = 0;
  /** How many of them were drawn at each level. */
  uint32_t at[4] = {};
  /** Bytes on the card: what is drawn from, and the pictures. */
  uint64_t meshes = 0, pictures = 0;
  /** Props that nobody has, and how many of them are seen. */
  uint32_t apart = 0, apartSeen = 0;
  /** Levels that are still on their way there. */
  uint32_t coming = 0;
  /** Figures whose wounds and bandages are still being cut for the level they are seen at. */
  uint32_t laying = 0;
};
/** A shader's words, and how many bytes they are. */
struct Code { const uint32_t* words; size_t bytes; constexpr Code(const uint32_t* w, size_t b) : words(w), bytes(b) {} };
/** The shaders of figures with a surface text of a game's in them, as `shaders.mjs --surface` writes them; those written for an older view are refused. */
struct SurfaceShaders { Code figure, shade, hull, few, fewInk, solid, solidInk, glass, glassInk, cut, line, lineInk, facet, facetFew, facetFewInk, facetSolid, facetSolidInk, pane, paneInk; };
struct ViewOptions {
  /** The most figures that are drawn in a frame, those that are seen largest; 0 leaves it to the quality (10, 16, 30, 60, 120). */
  int people = 0;
  /** Bytes that are sent to the card in one frame at the most, but always one level of somebody. */
  uint32_t sent = 8u << 20;
  /** Bytes of pictures and meshes on the card past which fine levels that nobody has been seen at for a while are let go. They come again when they are wanted. */
  uint64_t held = 384ull << 20;
  /** For figures that `wear` something, and how many bytes a block of it has (a multiple of 16, at most 16384, laid out as std140 says). Without, nothing is made for them. */
  const SurfaceShaders* surface = nullptr;
  uint32_t surfaceBytes = 0;
};

/** What somebody's surface asks of the renderer. Each costs something, and is said only where it is so. */
struct Wear {
  /** It has only what the surface text calls common (`SURFACE_FEW`): it is drawn by the smaller shader, which on a handheld is far quicker. */
  bool few = false;
  /** It has holes: its shadow is to have them too. (It is a draw more of each mesh.) */
  bool holes = false;
  /** It is seen through: it is drawn with the glass, over all that is solid, and never shows its own inside. */
  bool through = false;
  /** There is a line round all of it. */
  bool line = false;
  /** What it holds has it on too, and not only what the outfit keeps in its place. (Of a prop that nobody has it is always so.) */
  bool props = false;
};

class View {
 public:
  /** A person that was handed over, or a bag of props, and a figure or a prop that stands somewhere. 0 is none. */
  using Kind = uint32_t;
  using One = uint32_t;

  View(flex::Gpu& gpu, flex::Stage& stage, const flex::Target& target, const ViewOptions& options = {});
  ~View();
  View(const View&) = delete;
  View& operator=(const View&) = delete;
  /** Another quality or another picture to draw into (the stage has been told its quality). */
  void target(const flex::Target& target);

  /** Takes a person over (`std::move` it, and nothing is copied), with the levels it was made with. It is seen as soon as its coarsest level is on the card. (The first that is `faceted` waits for `facetPicture`, unless the game has called that before.) */
  Kind add(Person p);
  /** Takes props over (`makeProps`). */
  Kind add(Props p);
  /**
   * A person is somebody else from now on (`Maker`), and so is everybody of that kind who stands: other hair, another colour, another body.
   * Whoever it was is drawn until all that is seen of the new one is on the card, with their wounds cut anew, so that nothing is ever missing.
   * False for what is no person. Several may be handed over quicker than they are sent: the last is always seen.
   */
  bool change(Kind k, Person p);
  /** Whether the next frame still has whoever it was before. Where this says no is the moment for `Figure::change`: then body and pose change in one frame. */
  bool changing(Kind k) const;
  /** Lets it go, and every figure of it that stands; of props, those that stand, and what figures had of them. */
  void forget(Kind k);

  One stand(Kind k, const flex::M4& where);
  /** A prop that nobody has, by its key, as `Props::lying` has it. `pose` has it otherwise: it goes by `Pose::props` then. */
  One stand(Kind props, const std::string& key, const flex::M4& where);
  /** What the props of a figure are drawn from (`Pose::props`), beside those it was given before: where two have a prop by the same name, it is that of the later. */
  void props(One o, Kind props);
  void move(One o, const flex::M4& where);
  void remove(One o);
  void show(One o, bool shown);
  /**
   * Its head, and all that is on it or hangs from it (hair and beard, a helmet, a mask, spectacles, earrings), is not drawn, until it is told
   * otherwise; its shadow stays whole. (The cape of a hood stays on the shoulders, as a collar does: there is nothing under it.) For a picture from its own eyes: `Pose` says where these are, and what is left ends at the neck.
   * It is a draw of its own for each of its meshes, and the first who is so has a list of the triangles that are left sent, some
   * tens of kilobytes for each level. Of a prop that nobody has it says nothing.
   */
  void headless(One o, bool on);
  /**
   * Holds it at a level, whatever the quality and however small it is in the picture, until -1 lets go: 0 is the finest there is, for a face in a close shot;
   * with it goes what it has in its hands. For the few that a shot is about, three or four at once: each kind of person costs the card its finest pictures and
   * mesh (`Drawing::pictures`, `meshes`), and each figure its triangles and a larger shader. It must have been made with that level (`Making::levels`), else it is at
   * the nearest there is. The level is sent as soon as this is said, whether it is seen or not, so say it some frames before the cut and see `ready`. In a crowd it is never the one that is
   * left out. The quality still says all else: the lines, the shadows' sharpness, whether there is a finish.
   */
  void hold(One o, int level);
  /** Whether the level that it is to be seen at, and that of what it holds, is on the card. */
  bool ready(One o) const;
  /** How it stands, until it is told again. One that was never told stands as it was made, without its things. */
  void pose(One o, const Pose& p);
  /** How much of the light from all round comes to it: 1 out of doors, less in a room. */
  void open(One o, float much);
  /**
   * What befalls its surface, until it is told again; nullptr: nothing. `block` is copied, `ViewOptions::surfaceBytes` of it, for the
   * game's surface text to read. `when` is for what spreads over a body: four numbers for each bone, in the order of `flexoid::bones`, which say
   * how the time goes over what hangs on it. A place x, y, z of the figure as it was made is come to after x * a + y * b + z * c + d,
   * in seconds as the text counts them, blended between the bones as they move the skin: 0, 0, 0 and a time has all of a bone come to
   * at once. After those of the bones there may be four for each of `Pose::things` and then for each of `Pose::props`, for places in
   * their own space; what has none is come to with the first bone, which is on the ground under the figure.
   */
  void wear(One o, const void* block, const Wear& how = {}, const std::vector<float>& when = {});
  /**
   * The wounds and bandages it has from now on (`Patch`, `wounds`), all of them; none: it is whole. The figure is not made again: they are cut out
   * of its surface on a thread beside, some milliseconds for each level it comes to be seen at, and meanwhile it has what it had.
   * Everybody of one kind with the same ones is drawn from one mesh of them. False for what is no person.
   */
  bool patch(One o, std::vector<Patch> all);
  /** The picture that the surface text may read. It has to stay for as long as it is drawn from. */
  void picture(VkImageView view, VkSampler sampler);
  /** How many pixels high it was in the last frame, 0 where it was not seen: who is small or out of sight need not be posed every frame. */
  float seen(One o) const;

  /** Sends what is new and finds what is seen: once a frame after `stage.begin`, outside of any pass. */
  void prepare(VkCommandBuffer cmd);
  /** What throws a shadow into map `k`, between `shadeBegin` and `shadeEnd`. */
  void shade(VkCommandBuffer cmd, int k);
  /** All that is solid; and after everything solid of the game's, what is seen through. */
  void draw(VkCommandBuffer cmd);
  void glass(VkCommandBuffer cmd);
  const Drawing& drawing() const;

 private:
  struct Inside;
  std::unique_ptr<Inside> in;
};

}  // namespace flexoid
