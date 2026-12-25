// (after three.js r187, MIT, © 2010-2026 three.js authors: native/src/three/LICENSE)
#include "mixer.h"

#include "scene.h"

namespace fx {

namespace three {

/** The values of a track between its keys. */
struct Interpolant {
  const Floats &times, &values;
  int size;
  bool turns;
  /** Where the values go: the first place of a binding. */
  Doubles& out;
  int cached = 0;

  void copy(int index) { for (int i = 0; i < size; i++) out[i] = values[index * size + i]; }
  void evaluate(double t) {
    const int n = int(times.size());
    int i = cached;
    // (the key after `t`: most often that of the last time or the next one, or else it is searched for)
    if (!(i > 0 && i < n && t >= times[i - 1] && t < times[i])) {
      if (i > 0 && i + 1 < n && t >= times[i] && t < times[i + 1]) i++;
      else {
        int from = 0, to = n;
        while (from < to) {
          const int mid = (from + to) / 2;
          if (t < times[mid]) to = mid;
          else from = mid + 1;
        }
        i = from;
      }
      cached = i;
    }
    if (i == 0) return copy(0);
    if (i == n) return copy(n - 1);
    const double t0 = times[i - 1], t1 = times[i], w1 = (t - t0) / (t1 - t0), w0 = 1 - w1;
    const int at = i * size;
    if (turns) Quat::slerpFlat(out, 0, values, at - size, values, at, w1);
    else for (int k = 0; k < size; k++) out[k] = double(values[at - size + k]) * w0 + double(values[at + k]) * w1;
  }
};

/** What moves one property of one bone: the values of every clip on it, by their weights. */
struct Binding {
  enum Property : uint8_t { position, quaternion, scale, none };
  Str name;
  Object3D* node;
  Property property;
  int size;
  /** The value that comes in, two that are gathered in turn (this frame's and the last's), and what was there before. */
  Doubles buffer;
  double weight = 0;
  int users = 0, references = 0;

  Binding(Str called, Object3D* root, int size) : name(std::move(called)), size(size), buffer(size * 6) {
    const size_t dot = name.rfind('.');
    node = root->getObjectByName(std::string_view(name).substr(0, dot));
    const std::string_view what = std::string_view(name).substr(dot + 1);
    property = !node ? none : what == "quaternion" ? quaternion : what == "position" ? position : what == "scale" ? scale : none;
  }
  void get(int at) {
    if (property == quaternion) node->quaternion.toArray(buffer, at);
    else if (property == position) node->position.toArray(buffer, at);
    else if (property == scale) node->scale.toArray(buffer, at);
  }
  void set(int at) {
    if (property == quaternion) node->quaternion.fromArray(buffer, at);
    else if (property == position) node->position.fromArray(buffer, at);
    else if (property == scale) node->scale.fromArray(buffer, at);
  }
  void mix(int to, int from, double t) {
    if (property == quaternion) return Quat::slerpFlat(buffer, to, buffer, to, buffer, from, t);
    const double s = 1 - t;
    for (int i = 0; i < size; i++) buffer[to + i] = buffer[to + i] * s + buffer[from + i] * t;
  }
  void accumulate(int turn, double w) {
    const int to = turn * size + size;
    if (weight == 0) {
      std::copy_n(buffer.begin(), size, buffer.begin() + to);
      weight = w;
    } else {
      weight += w;
      mix(to, 0, w / weight);
    }
  }
  void apply(int turn) {
    const int n = size, at = turn * n + n;
    const double w = weight;
    weight = 0;
    if (w < 1) mix(at, n * 3, 1 - w);
    for (int i = n; i < n + n; i++) if (buffer[i] != buffer[i + n]) return set(at);
  }
  void save() {
    get(size * 3);
    for (int i = size; i < size * 3; i++) buffer[i] = buffer[size * 3 + i % size];
    weight = 0;
  }
  void restore() { set(size * 3); }
};

}  // namespace three

AnimationClip::AnimationClip(Str name, double duration, List<KeyframeTrack> all) : name(std::move(name)), duration(duration), tracks(std::move(all)) {
  if (duration >= 0) return;
  this->duration = 0;
  for (const KeyframeTrack& t : tracks) this->duration = max(this->duration, double(t.times.back()));
}

/** (as three.js has it, with the times and the values as 32-bit floats) */
double AnimationAction::Ramp::at(double time) const {
  const double t0 = fround(start), t1 = fround(end), v0 = fround(from), v1 = fround(to);
  if (!(time < t1)) return v1;
  if (time < t0) return v0;
  const double w1 = (time - t0) / (t1 - t0), w0 = 1 - w1;
  return fround(v0 * w0 + v1 * w1);
}

AnimationAction& AnimationAction::play() { mixer->activate(this); return *this; }
AnimationAction& AnimationAction::stop() { mixer->deactivate(this); return reset(); }
AnimationAction& AnimationAction::reset() {
  paused = false, enabled = true, time = 0, loops = -1, startTime.reset();
  return stopFading().stopWarping();
}
AnimationAction& AnimationAction::crossFadeFrom(AnimationAction& out, double duration, bool warp) {
  out.fadeOut(duration);
  fadeIn(duration);
  if (warp) {
    const double here = clip->duration, there = out.clip->duration;
    out.restoreTimeScale = out.timeScale;
    restoreTimeScale = timeScale;
    out.warp(1, there / here, duration);
    this->warp(here / there, 1, duration);
  }
  return *this;
}
AnimationAction& AnimationAction::warp(double from, double to, double duration) {
  warping = Ramp{from / timeScale, to / timeScale, mixer->time, mixer->time + duration};
  return *this;
}
AnimationAction& AnimationAction::fade(double duration, double from, double to) {
  fading = Ramp{from, to, mixer->time, mixer->time + duration};
  return *this;
}

void AnimationAction::update(double now, double dt, double way, int turn) {
  if (!enabled) { weigh(now); return; }
  if (startTime) {
    const double running = (now - *startTime) * way;
    if (running < 0 || way == 0) dt = 0;
    else startTime.reset(), dt = way * running;
  }
  dt *= pace(now);
  const double at = advance(dt), w = weigh(now);
  if (w > 0) for (size_t j = 0; j < interpolants.size(); j++) {
    interpolants[j]->evaluate(at);
    bindings[j]->accumulate(turn, w);
  }
}
double AnimationAction::weigh(double now) {
  double w = 0;
  if (enabled) {
    w = weight;
    if (fading) {
      const double v = fading->at(now);
      w *= v;
      if (now > fround(fading->end)) {
        stopFading();
        if (v == 0) enabled = false;
      }
    }
  }
  effectiveWeight = w;
  return w;
}
double AnimationAction::pace(double now) {
  double s = 0;
  if (!paused) {
    s = timeScale;
    if (warping) {
      s *= warping->at(now);
      if (now > fround(warping->end)) {
        if (s == 0) paused = true;
        else {
          if (restoreTimeScale) s = *restoreTimeScale;
          timeScale = s;
        }
        stopWarping();
      }
    }
  }
  effectiveTimeScale = s;
  return s;
}
double AnimationAction::advance(double dt) {
  const double duration = clip->duration;
  double to = time + dt, gone = loops;
  if (dt == 0) return to;
  if (loop == LoopOnce) {
    if (gone == -1) loops = 0;
    if (to >= duration) to = duration;
    else if (to < 0) to = 0;
    else { time = to; return to; }
    finish(to, dt < 0 ? -1 : 1);
    return to;
  }
  if (gone == -1 && dt >= 0) gone = 0;
  if (to >= duration || to < 0) {
    const double passed = floor(to / duration);
    to -= duration * passed;
    gone += abs(passed);
    if (repetitions - gone <= 0) {
      to = dt > 0 ? duration : 0;
      finish(to, dt > 0 ? 1 : -1);
    } else {
      loops = gone, time = to;
      mixer->tell({MixerEventType::loop, this, 0, passed});
    }
  } else loops = gone, time = to;
  return to;
}
void AnimationAction::finish(double at, int direction) {
  if (clampWhenFinished) paused = true;
  else enabled = false;
  time = at;
  mixer->tell({MixerEventType::finished, this, direction, 0});
}

void AnimationMixer::tell(const MixerEvent& e) {
  // (whoever hears of it may take himself off the list, or others)
  const List<Listener> all = listeners;
  for (const Listener& l : all) if (l.type == e.type) l.hear(e);
}
std::shared_ptr<AnimationAction> AnimationMixer::clipAction(const std::shared_ptr<AnimationClip>& clip) {
  if (auto there = existingAction(clip)) return there;
  auto a = std::make_shared<AnimationAction>(this, clip);
  know(a);
  return a;
}
std::shared_ptr<AnimationAction> AnimationMixer::existingAction(const AnimationClip* clip) const {
  const auto it = byClip.find(clip);
  return it == byClip.end() ? nullptr : it->second;
}
void AnimationMixer::know(const std::shared_ptr<AnimationAction>& a) {
  a->bindings.clear(), a->interpolants.clear();
  for (const KeyframeTrack& t : a->clip->tracks) {
    auto it = std::find_if(bindings.begin(), bindings.end(), [&](const auto& b) { return b->name == t.name; });
    if (it == bindings.end()) it = bindings.insert(bindings.end(), std::make_shared<three::Binding>(t.name, root, t.getValueSize()));
    (*it)->references++;
    a->bindings.push_back(*it);
    a->interpolants.push_back(std::make_shared<three::Interpolant>(three::Interpolant{t.times, t.values, (*it)->size, t.turns(), (*it)->buffer}));
  }
  a->known = true;
  byClip[a->clip.get()] = a;
  actions.push_back(a);
}
void AnimationMixer::swap(const AnimationAction* a, int to) {
  const auto from = std::find_if(actions.begin(), actions.end(), [&](const auto& b) { return b.get() == a; });
  std::swap(*from, actions[to]);
}
void AnimationMixer::activate(AnimationAction* a) {
  if (a->active) return;
  if (!a->known) know(a->shared_from_this());
  for (const auto& b : a->bindings) if (b->users++ == 0) b->save();
  swap(a, playing++);
  a->active = true;
}
void AnimationMixer::deactivate(AnimationAction* a) {
  if (!a->active) return;
  for (const auto& b : a->bindings) if (--b->users == 0) b->restore();
  swap(a, --playing);
  a->active = false;
}
AnimationMixer& AnimationMixer::stopAllAction() {
  for (int i = playing - 1; i >= 0; i--) actions[i]->stop();
  return *this;
}
AnimationMixer& AnimationMixer::update(double dt) {
  dt *= timeScale;
  const int n = playing;
  const double now = (time += dt), way = sign(dt);
  const int which = (turn ^= 1);
  for (int i = 0; i < n && i < int(actions.size()); i++) {
    // (held: whoever hears that it is over may have the mixer forget it)
    const std::shared_ptr<AnimationAction> a = actions[i];
    a->update(now, dt, way, which);
  }
  for (const auto& b : bindings) if (b->users > 0) b->apply(which);
  return *this;
}
AnimationMixer& AnimationMixer::setTime(double to) {
  time = 0;
  for (const auto& a : actions) a->time = 0;
  return update(to);
}
void AnimationMixer::uncacheClip(const AnimationClip* clip) {
  const std::shared_ptr<AnimationAction> a = existingAction(clip);
  if (!a) return;
  deactivate(a.get());
  swap(a.get(), int(actions.size()) - 1);
  actions.pop_back();
  byClip.erase(clip);
  a->known = false;
  for (const auto& b : a->bindings) if (--b->references == 0) std::erase(bindings, b);
}

}  // namespace fx
