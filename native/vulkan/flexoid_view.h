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
};
struct ViewOptions {
  /** The most figures that are drawn in a frame, those that are seen largest; 0 leaves it to the quality (10, 16, 30, 60, 120). */
  int people = 0;
  /** Bytes that are sent to the card in one frame at the most, but always one level of somebody. */
  uint32_t sent = 8u << 20;
  /** Bytes of pictures and meshes on the card past which fine levels that nobody has been seen at for a while are let go. They come again when they are wanted. */
  uint64_t held = 384ull << 20;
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

  /** Takes a person over (`std::move` it, and nothing is copied), with the levels it was made with. It is seen as soon as its coarsest level is on the card. */
  Kind add(Person p);
  /** Takes props over (`makeProps`). */
  Kind add(Props p);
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
  /** How it stands, until it is told again. One that was never told stands as it was made, without its things. */
  void pose(One o, const Pose& p);
  /** How much of the light from all round comes to it: 1 out of doors, less in a room. */
  void open(One o, float much);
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
