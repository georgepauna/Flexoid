#pragma once
#include "../Flexoid.h"

namespace fx::world {

/**
 * The moving parts of a gun (or a grenade, a charge) as a clip has them `t` seconds in (`ClipInfo.works`): every part
 * at rest, what the clip moves so far of its way, and what it puts in the other hand there, at that hand's grip point
 * (`grip`; the magazine stays a child of the gun and is only moved, so nothing changes hands in the scene). `works` is
 * empty for a clip that says nothing: all at rest. `empty`: the bolt stays back, where the clip does not send it home.
 * Safe to call every frame; a thing with no such parts is left alone.
 */
void workGun(Object3D* gun, const List<anim::GunWork>& works, double t, Object3D* grip = nullptr, bool empty = false);

/**
 * The view of who plays: their own arms before their own eyes. `arms` is a character built with `.game = {{.only = "arms"}}`
 * (any other works too, and has a trunk in the way); `object` goes onto the camera, and keeps the point between the
 * character's eyes on the camera and the way it faces on the camera's own, whatever clip plays.
 *
 *     Flexoid arms(config, {.game = {{.only = "arms"}}});
 *     FirstPerson view(arms);
 *     camera->add(view.object);
 *     view.take(pack.make("carbine"));      // the clips are baked for this gun as they are first played
 *     view.play("ViewRaise");
 *     view.update(dt);                      // every frame, in place of arms.update(dt)
 *
 * In the sights (`ViewAim` and the clips that stay there) the gun is moved the last millimetres that the arms leave, so
 * that its sight line is the camera's own axis: the dot is the middle of the picture. What the game adds of its own,
 * sway, bob and recoil, it adds to `object` (its position and rotation are left alone).
 */
class FirstPerson {
 public:
  /** For the camera. Its own place and turn are the game's to use. */
  const std::shared_ptr<Group> object = std::make_shared<Group>();
  /** The gun has fired its last: its bolt stays back until `ViewReloadEmpty` sends it home. The game's to set. */
  bool empty = false;
  Flexoid& arms;
  /** What a clip let go of, and where it was at that moment, in the scene. It is off the hand by then. */
  Fn<void(const std::shared_ptr<Object3D>& thing, const Mat4& at, const Str& clip)> onLeave;

  explicit FirstPerson(Flexoid& arms);

  /** The gun in the hands from now on (null: none), one of `GUN_IDS`, made by the library or out of a pack. The one before is given back. What plays goes on with it: play `ViewRaise` to bring it up. */
  std::shared_ptr<Object3D> take(std::shared_ptr<Object3D> gun);

  /**
   * Play a clip (the `View` ones; any other plays as it is). `thing` is what the clip handles beside the gun: a grenade
   * for `ViewThrow`, the injector for `ViewInject`, the charge for `ViewPlant`; it is in its hand from when to when the
   * clip has it there, and the gun is out of sight in a clip that has the gun's hand for it. As the clip lets go of it
   * `onLeave` hands it over with where it was in the scene, for the game to throw, or to stick to the door.
   */
  ActionPtr play(const Str& name, const PlayOptions& opts = {}, std::shared_ptr<Object3D> thing = {});
  void update(double dt);
  /** Seconds into what plays. */
  double time() const { return arms.clipTime(); }
  /** Takes the arms and the gun apart again: they are the caller's to dispose of. */
  void dispose();

 private:
  struct Handled { std::shared_ptr<Object3D> object; Hand hand; double from, to; bool done = false; };
  struct Now { Str name; bool mirror; };

  std::shared_ptr<Object3D> gun;
  Opt<Handled> thing;
  Opt<Now> now;

  void settle(double t);
  void place(double sighted = 0);
  void drop();
};

}  // namespace fx::world
