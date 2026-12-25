#pragma once
#include "materials.h"
#include "three/scene.h"

namespace fx {

struct HologramOptions {
  /** The light it is made of. */
  Str color = "#7fe8ff";
  /** How much of what is behind it shows through, 0..1. */
  double sheer = 0.45;
  /** What is left of its own colours, 0..1: 0 is one light in all its shades, 1 the character as painted. */
  double own = 0.15;
  /** How bright it is. It is lit by itself, and takes no light from the scene. */
  double glow = 1;
  /** How far apart its lines are, in metres of the world. */
  double lines = 0.012;
  /** How fast the lines climb, in metres a second. */
  double drift = 0.03;
  /** How restless it is, 0..1: a bad line flickers. 0 holds still. */
  double flicker = 0.25;
  /** The moment it is drawn at, in seconds, for a picture that has to come out the same twice or a game with a clock of its own. Left out, the host's clock (`now`). */
  Opt<double> time = {};
};

/** What a shader draws a hologram by, as it is now: the uniforms of the TypeScript's, whose GLSL (src/hologram.ts) goes into three.js's own shader and is no use anywhere else. */
struct HologramLight {
  Color color;
  double sheer = 0, own = 0, glow = 1, lines = 1, drift = 0, flicker = 0, time = 0;
};

/**
 * Shows a figure as a picture made of light: one colour in all its shades, in lines that climb, thick at the edges, with
 * the room to be seen through it, no shadow, and no ink round it.
 *
 *   Hologram holo;
 *   holo.add(flexoid.object.get());   // or a thing, or a whole table of small people
 *   holo.flicker = 1;                 // the line is bad
 *   holo.remove();                    // and here they are in person
 *
 * It says what is one and with which numbers it is drawn; who draws asks it, for each material (`holds`, `light`).
 */
class Hologram {
 public:
  Color color;
  double sheer, own, glow, lines, drift, flicker;
  Opt<double> time;

  explicit Hologram(const HologramOptions& o = {});

  /** The materials held now. (A rebuilt character throws its materials away: they are let go of with it.) */
  List<std::shared_ptr<Material>> materials() const;
  bool holds(const Material* m) const;
  /**
   * Show everything under an object as a hologram. What is held already stays as it is: after a character has changed,
   * add it again for its new materials.
   */
  Hologram& add(Object3D* what);
  /** Let go of what is under an object: it is drawn as before. */
  Hologram& remove(Object3D* what);
  /** Let go of everything. */
  Hologram& remove();
  /** What it is drawn by at this moment: `update` in TypeScript, which puts it into the shaders. */
  HologramLight light() const;

 private:
  struct Shown { std::weak_ptr<Object3D> object; bool castShadow; Str noInk; };
  List<std::weak_ptr<Material>> held;
  List<Shown> shown;
  void back(const Shown& s);
  void drop(const Material* m);
};

}  // namespace fx
