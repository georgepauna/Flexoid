// The light way in, for a game that shows figures and makes none (src/play.ts). The builds were made beforehand
// (`Flexoid::gameData`, `packGame`, by a program or in a tool of the game's), and what makes them is not asked for: no
// wardrobe, no props, no bake, no clips of the library's. The figure of a build does here what it does as a `Flexoid`:
//
//   const auto figure = PlayFigure::fromGameData(std::make_shared<const game::GameData>(game::unpackGame(bytes)), true);
//   figure->bones[Head]->quaternion = …;       // a motion of your own, or figure->play("Walk") of a build that has the clip
//   figure->expression().face = "grin";
//   figure->hold(sword, Hand::R);
//   figure->update(dt);                        // every frame, after the bones are turned
//
// It must stay light: it brings along no more than what it includes here. (What a page has beside it for three.js, the ink's
// pass, the hologram and the paint's shaders, belongs to the renderer.)
#pragma once
#include "figure.h"
#include "game/pack.h"

namespace fx {

/** A clip that came with the build, or one of the game's own. */
struct PlayClipOptions : StartOptions {
  /** A clip of the build's, the other way round, left for right: where the build has it so. Left out, the way it is there. */
  Opt<bool> mirror = {};
};

/**
 * The figure of a game build that is made (`Flexoid::gameData`), as `Flexoid::fromGameData` gives it, less all that
 * would make it another: it is not changed (`setPart`, `setColor`, `setBody`), and what the build was made without
 * it does not have. That is a face that moves (make the build with `.face = true`), a sword that is drawn (with the
 * things out: `Flexoid::ALL_OUT`) and the library's clips (name them: `Flexoid::gameData(config, game, {}, Flexoid::ALL_OUT, {"Walk"})`).
 */
class PlayFigure : public Figure {
 public:
  /** `share`: figures made so of the same `data` show the same geometry, materials and texture (see `Flexoid::fromGameData`). */
  explicit PlayFigure(const std::shared_ptr<const game::GameData>& data, bool share = false);
  /** The same by the name `Flexoid` has for it. */
  static std::unique_ptr<PlayFigure> fromGameData(const std::shared_ptr<const game::GameData>& data, bool share = false) { return std::make_unique<PlayFigure>(data, share); }

  /** The names of the clips that came with the build (`GameData.clips`). */
  List<Str> clipNames() const;
  /** A clip that came with the build, or null. `mirror`: the one for that side; left out, the one that is there. */
  ClipPtr getClip(const Str& name, Opt<bool> mirror = {}) const;

  /**
   * Play a clip in place of the one before: one that came with the build, by its name, or an `AnimationClip` of the
   * game's own, whose tracks go by the names of the bones (`Hips.position`, `Spine.quaternion`). A clip of the
   * library's has its moments told (`onMark`), its thing drawn and put away (`handling`) and its face worn, as with a
   * `Flexoid`. A clip loops unless it says that it does not (`userData->loop`, which the library's have), or `loop` does.
   */
  ActionPtr play(const Str& name, const PlayClipOptions& opts = {});
  ActionPtr play(const char* name, const PlayClipOptions& opts = {}) { return play(Str(name), opts); }
  ActionPtr play(const ClipPtr& clip, const PlayClipOptions& opts = {});

  /** The clip that plays (one that has run out is still it, held at its end). */
  const Opt<Str>& playing() const { return current; }
  /** How many seconds into it that clip is; 0 where none plays. */
  double clipTime() const { return action ? action->time : 0; }
  void stop() override;
  /** A frame further, `dt` in seconds: the clip, then body language, the hands on what they hold, and the face. Call it once a frame, after the bones are turned where the motion is your own. */
  void update(double dt);

 protected:
  /** (every level a build has is at hand from the start) */
  void build() override;

 private:
  /** By name, and by the name with a `~` the other way round. */
  Named<ClipPtr> clips;
  Opt<Str> current;
};

}  // namespace fx
