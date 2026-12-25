// Clips, and how they are played on a tree of bones, one over the other: three.js's AnimationMixer and AnimationAction
// (r187), for tracks of a bone's `position`, `quaternion` and `scale`, with the same arithmetic in the same order: which
// action comes first, how a fade is worked out, what a bone goes back to when nothing moves it. (MIT: native/src/three/LICENSE)
#pragma once
#include "math.h"

namespace fx {

struct Object3D;                     // scene.h
namespace anim { struct ClipData; }  // what a baked clip says of itself: its ClipInfo, and what baking found out

/** Values over time for one property of one bone (`Hips.quaternion`), both as 32-bit floats. */
struct KeyframeTrack {
  Str name;
  Floats times, values;
  KeyframeTrack() = default;
  KeyframeTrack(Str name, Floats times, Floats values) : name(std::move(name)), times(std::move(times)), values(std::move(values)) {}
  KeyframeTrack clone() const { return *this; }
  int getValueSize() const { return static_cast<int>(values.size() / times.size()); }
  /** Whether it turns the bone, and is mixed as turns are. */
  bool turns() const { return endsWith(name, ".quaternion"); }
};
using QuaternionKeyframeTrack = KeyframeTrack;
using VectorKeyframeTrack = KeyframeTrack;

struct AnimationClip {
  Str name;
  double duration = 0;
  List<KeyframeTrack> tracks;
  /** three.js's `userData`: null where nothing was said. */
  std::shared_ptr<anim::ClipData> userData;
  AnimationClip() = default;
  /** A duration under nought: that of the longest track. */
  AnimationClip(Str name, double duration, List<KeyframeTrack> tracks);
};

inline constexpr int LoopOnce = 2200, LoopRepeat = 2201;

namespace three { struct Binding; struct Interpolant; }
class AnimationMixer;

/** One clip as it is played by a mixer, which has to outlive it. */
class AnimationAction : public std::enable_shared_from_this<AnimationAction> {
 public:
  int loop = LoopRepeat;
  double time = 0, timeScale = 1, weight = 1, repetitions = INF;
  bool paused = false, enabled = true, clampWhenFinished = false;

  AnimationAction(AnimationMixer* mixer, std::shared_ptr<AnimationClip> clip) : mixer(mixer), clip(std::move(clip)) {}
  AnimationAction& play();
  AnimationAction& stop();
  AnimationAction& reset();
  bool isRunning() const { return enabled && !paused && timeScale != 0 && !startTime && active; }
  bool isScheduled() const { return active; }
  AnimationAction& startAt(double t) { startTime = t; return *this; }
  AnimationAction& setLoop(int mode, double times) { loop = mode, repetitions = times; return *this; }
  AnimationAction& setEffectiveWeight(double w) { weight = w, effectiveWeight = enabled ? w : 0; return stopFading(); }
  double getEffectiveWeight() const { return effectiveWeight; }
  AnimationAction& fadeIn(double duration) { return fade(duration, 0, 1); }
  AnimationAction& fadeOut(double duration) { return fade(duration, 1, 0); }
  AnimationAction& crossFadeFrom(AnimationAction& out, double duration, bool warp = false);
  AnimationAction& crossFadeTo(AnimationAction& next, double duration, bool warp = false) { return next.crossFadeFrom(*this, duration, warp); }
  AnimationAction& stopFading() { fading.reset(); return *this; }
  AnimationAction& setEffectiveTimeScale(double s) { timeScale = s, effectiveTimeScale = paused ? 0 : s; return stopWarping(); }
  double getEffectiveTimeScale() const { return effectiveTimeScale; }
  AnimationAction& setDuration(double duration) { timeScale = clip->duration / duration; return stopWarping(); }
  AnimationAction& syncWith(const AnimationAction& a) { time = a.time, timeScale = a.timeScale; return stopWarping(); }
  AnimationAction& halt(double duration) { return warp(effectiveTimeScale, 0, duration); }
  AnimationAction& warp(double from, double to, double duration);
  AnimationAction& stopWarping() { warping.reset(), restoreTimeScale.reset(); return *this; }
  AnimationMixer* getMixer() const { return mixer; }
  const std::shared_ptr<AnimationClip>& getClip() const { return clip; }

 private:
  friend class AnimationMixer;
  /** One number on its way to another. */
  struct Ramp { double from, to, start, end; double at(double time) const; };
  AnimationMixer* mixer;
  std::shared_ptr<AnimationClip> clip;
  List<std::shared_ptr<three::Binding>> bindings;
  List<std::shared_ptr<three::Interpolant>> interpolants;
  /** Whether the mixer knows it: one that was forgotten is made known again when it is played. */
  bool known = false, active = false;
  double loops = -1;
  Opt<double> startTime;
  Opt<Ramp> fading, warping;
  Opt<double> restoreTimeScale;
  double effectiveWeight = 1, effectiveTimeScale = 1;

  AnimationAction& fade(double duration, double from, double to);
  void update(double time, double dt, double way, int turn);
  double weigh(double time);
  double pace(double time);
  double advance(double dt);
  void finish(double time, int direction);
};

enum class MixerEventType : uint8_t { finished, loop };
struct MixerEvent { MixerEventType type; AnimationAction* action; int direction; double loopDelta; };

class AnimationMixer {
 public:
  double time = 0, timeScale = 1;
  explicit AnimationMixer(Object3D* root) : root(root) {}
  AnimationMixer(const AnimationMixer&) = delete;
  AnimationMixer& operator=(const AnimationMixer&) = delete;

  /** Gives a number, by which it can be taken away again. */
  int addEventListener(MixerEventType type, Fn<void(const MixerEvent&)> hear) { listeners.push_back({++heard, type, std::move(hear)}); return heard; }
  void removeEventListener(int number) { std::erase_if(listeners, [&](const Listener& l) { return l.number == number; }); }
  Object3D* getRoot() const { return root; }

  /** The action of a clip on this body: asked twice, the same one. */
  std::shared_ptr<AnimationAction> clipAction(const std::shared_ptr<AnimationClip>& clip);
  /** Null if the clip was never asked for. */
  std::shared_ptr<AnimationAction> existingAction(const AnimationClip* clip) const;
  std::shared_ptr<AnimationAction> existingAction(const std::shared_ptr<AnimationClip>& clip) const { return existingAction(clip.get()); }
  AnimationMixer& stopAllAction();
  AnimationMixer& update(double dt);
  AnimationMixer& setTime(double time);
  void uncacheClip(const AnimationClip* clip);
  void uncacheClip(const std::shared_ptr<AnimationClip>& clip) { uncacheClip(clip.get()); }

 private:
  friend class AnimationAction;
  struct Listener { int number; MixerEventType type; Fn<void(const MixerEvent&)> hear; };
  Object3D* root;
  int turn = 0, playing = 0, heard = 0;
  /** Every action there is, those that play first: the order they are worked out in, which is that of three.js. */
  List<std::shared_ptr<AnimationAction>> actions;
  /** In the order they came to be. */
  List<std::shared_ptr<three::Binding>> bindings;
  std::unordered_map<const AnimationClip*, std::shared_ptr<AnimationAction>> byClip;
  List<Listener> listeners;

  void tell(const MixerEvent& e);
  void know(const std::shared_ptr<AnimationAction>& a);
  /** An action changes places with another in the list. */
  void swap(const AnimationAction* a, int to);
  void activate(AnimationAction* a);
  void deactivate(AnimationAction* a);
};

// (some write them by the folder they come from)
namespace three { using fx::AnimationAction, fx::AnimationClip, fx::AnimationMixer, fx::KeyframeTrack, fx::MixerEvent; }

}  // namespace fx
