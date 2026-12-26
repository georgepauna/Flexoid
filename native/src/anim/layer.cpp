#include "layer.h"
#include "clips.h"
#include <map>
#include <mutex>

namespace fx::anim {

namespace {

bool isHang(Bone b) { return includes(HANG_BONES, b); }

struct Parts {
  // (what hangs from the ears and the back of the head is the head's, what hangs round the neck the chest's; a belt's is the hips')
  List<Str> head, l, r, both, upper;
  Parts() {
    head = {"Neck", "Head"};
    List<Str> neck;
    for (const Bone b : HANG_BONES) {
      const Str& name = boneName(b);
      if (name.find("Tail") != Str::npos || name.find("Earring") != Str::npos) head.push_back(name);
      if (startsWith(name, "Pendant")) neck.push_back(name);
    }
    const auto arm = [](std::string_view side) {
      List<Str> out;
      for (const Bone b : BONES()) {
        const Str& name = boneName(b);
        // (the cloth that hangs on a leg is the leg's)
        const bool leg = name.find("Leg") != Str::npos || name.find("Foot") != Str::npos || name.find("Toes") != Str::npos || includes(CLOTH_BONES, b) || includes(LAP_BONES, b);
        if (startsWith(name, side) && !leg && !includes(HELPER_BONES, b) && !isHang(b)) out.push_back(name);
      }
      out.push_back(Str(side) + "Grip");
      return out;
    };
    const auto joined = [](std::initializer_list<List<Str>> lists) {
      List<Str> out;
      for (const auto& list : lists) for (const Str& s : list) if (!includes(out, s)) out.push_back(s);
      return out;
    };
    const List<Str> left = arm("Left"), right = arm("Right");
    l = joined({head, left});
    r = joined({head, right});
    both = joined({head, left, right});
    // what hangs on the body and a hand moves (a scabbard laid level) goes with the hands that find it
    List<Str> gear;
    for (const Bone b : HELPER_BONES) gear.push_back(boneName(b));
    upper = joined({head, left, right, {"Spine", "Chest"}, neck, gear});
  }
  const List<Str>& of(const GesturePart& part) const {
    if (part == "head") return head;
    if (part == "L") return l;
    if (part == "R") return r;
    if (part == "both") return both;
    if (part == "upper") return upper;
    throw Refused("no such part of a gesture: " + part);
  }
};
const Parts& PARTS() {
  static const Parts parts;
  return parts;
}

/** What was made of each clip, for as long as that is there. */
struct Halves {
  std::mutex lock;
  std::map<std::weak_ptr<const AnimationClip>, Named<ClipPtr>, std::owner_less<>> of;
};
Halves& halves() {
  static Halves made;
  return made;
}

/** A part of a clip as a clip of its own, by its key: the tracks of the bones `has` says yes to. */
template <class F> ClipPtr cut(const ClipPtr& clip, const GesturePart& part, const Str& key, F has) {
  Halves& all = halves();
  const std::lock_guard held(all.lock);
  std::erase_if(all.of, [](const auto& e) { return e.first.expired(); });
  ClipPtr& out = all.of[clip][key];
  if (!out) {
    // a track is `<bone>.<property>`
    List<KeyframeTrack> tracks;
    for (const KeyframeTrack& t : clip->tracks) if (has(t.name.substr(0, t.name.rfind('.')))) tracks.push_back(t);
    out = std::make_shared<AnimationClip>(clip->name + ":" + key, clip->duration, std::move(tracks));
    out->userData = clip->userData ? std::make_shared<ClipData>(*clip->userData) : std::make_shared<ClipData>();
    out->userData->of = clip->name;
    out->userData->part = part;
  }
  return out;
}

ClipPtr half(const ClipPtr& clip, const GesturePart& part, bool upper) {
  const List<Str>& bones = PARTS().of(part);
  return cut(clip, part, (upper ? "upper:" : "lower:") + part, [&](const Str& bone) { return includes(bones, bone) == upper; });
}

/** One side of a gesture as a clip of its own: its arms (and for 'upper' the trunk), or its neck and head. Null where the clip has no such tracks. */
ClipPtr piece(const ClipPtr& clip, const GesturePart& part, bool head) {
  const Parts& parts = PARTS();
  const List<Str>& bones = parts.of(part);
  const ClipPtr out = cut(clip, part, (head ? "head:" : "arms:") + part, [&](const Str& bone) { return includes(bones, bone) && includes(parts.head, bone) == head; });
  return out->tracks.empty() ? nullptr : out;
}

/** What a clip says of itself as a gesture, or both arms. */
GesturePart partOf(const ClipPtr& clip) { return clip->userData && !clip->userData->gesture.empty() ? clip->userData->gesture : "both"; }

/** The arms a part of a gesture takes. */
std::string_view armsOf(const GesturePart& part) { return part == "L" ? "L" : part == "R" ? "R" : part == "head" ? "" : "LR"; }

constexpr double FULL = 1e4;
double ease(double x) { return x * x * (3 - 2 * x); }

}  // namespace

const List<Str>& gestureBones(const GesturePart& part) { return PARTS().of(part); }

ClipPtr upperBody(const ClipPtr& clip, GesturePart part) { return half(clip, part.empty() ? partOf(clip) : part, true); }

ClipPtr lowerBody(const ClipPtr& clip, const GesturePart& part) { return half(clip, part, false); }

List<ClipPtr> halvesOf(const ClipPtr& clip) {
  Halves& all = halves();
  const std::lock_guard held(all.lock);
  List<ClipPtr> out;
  if (const auto it = all.of.find(clip); it != all.of.end()) for (const auto& [key, made] : it->second) out.push_back(made);
  return out;
}

bool gesturesClash(const GesturePart& a, const GesturePart& b) {
  if (a == "upper" || b == "upper") return true;
  const std::string_view of = armsOf(a), with = armsOf(b);
  if (of.empty() && with.empty()) return true;
  return std::any_of(of.begin(), of.end(), [&](char side) { return with.find(side) != with.npos; });
}

Opt<Gestures::Playing> Gestures::current() const {
  const List<Playing> now = all();
  if (now.empty()) return {};
  return now.back();
}

List<Gestures::Playing> Gestures::all() const {
  List<Playing> out;
  for (const auto& l : layers) if (!l->out) out.push_back({l->clip, l->action, l->part});
  return out;
}

Gestures::ActionPtr Gestures::play(const ClipPtr& clip, const GestureOptions& opts) {
  const GesturePart part = opts.part.empty() ? partOf(clip) : opts.part;
  const bool loop = opts.loop.value_or(clip->userData && clip->userData->loop);
  std::shared_ptr<Layer> layer;
  for (const auto& l : layers) if (l->clip == clip && l->part == part) { layer = l; break; }
  for (const auto& l : layers) if (l != layer && gesturesClash(l->part, part)) l->out = true;
  if (layer) std::erase(layers, layer);
  else {
    layer = std::make_shared<Layer>();
    const ClipPtr a = piece(clip, part, false), h = piece(clip, part, true);
    if (a) layer->arms = mixer.clipAction(a);
    if (h) layer->head = mixer.clipAction(h);
    layer->clip = clip, layer->part = part;
    if (clip->userData) for (const ClipMark& m : clip->userData->marks) if (includes(PARTS().of(part), boneName(m.bone))) layer->last = max(layer->last, m.t);
    // (a clip with nothing of the part in it is played whole, as it always was)
    layer->action = layer->arms ? layer->arms : layer->head ? layer->head : mixer.clipAction(upperBody(clip, part));
    if (!layer->arms && !layer->head) layer->arms = layer->action;
  }
  layers.push_back(layer);
  layer->out = false;
  layer->fade = opts.fade.value_or(0.25);
  layer->hold.reset();
  if (opts.hold && !loop) layer->hold = max(0, min(*opts.hold, clip->duration));
  for (const ActionPtr& action : {layer->arms, layer->head}) {
    if (!action) continue;
    action->reset();
    action->setLoop(loop ? LoopRepeat : LoopOnce, INF);
    action->clampWhenFinished = true;
    action->timeScale = opts.speed.value_or(1);
    action->play();
  }
  if (layer->fade <= 0) update(0);
  else weigh(*layer);
  return layer->action;
}

namespace {
/** Whether a gesture has something of a part of the body; any has, where none is named. */
bool has(const GesturePart& of, const GesturePart& part) { return part.empty() || of == part || gesturesClash(of, part); }
}  // namespace

bool Gestures::pace(double speed, const GesturePart& part) {
  if (!(speed >= 0 && speed < INF)) throw Refused("a gesture goes at a speed of 0 or more, not " + text(speed));
  bool any = false;
  for (const auto& l : layers) {
    if (l->out || !has(l->part, part)) continue;
    any = true;
    for (const ActionPtr& h : {l->arms, l->head}) if (h) h->timeScale = speed;
  }
  return any;
}

void Gestures::stop(Opt<double> fade, const GesturePart& part) {
  for (const auto& l : layers) {
    if (!has(l->part, part)) continue;
    if (fade) l->fade = *fade;
    // (one that is held goes on from where it was held, and lets go as it ends)
    if (l->hold && !l->out && !(fade && *fade == 0)) {
      l->hold.reset();
      for (const ActionPtr& h : {l->arms, l->head}) if (h) h->paused = false;
    } else l->out = true;
  }
  if (fade && *fade == 0) update(0);
}

void Gestures::update(double dt) {
  for (const auto& l : layers) {
    AnimationAction& a = *l->action;
    // the head keeps time with the arms, wherever a caller has put them
    if (l->head && l->head != l->action) l->head->time = a.time;
    // (one that is held comes to that moment and no further, until it is let go: a mark right behind it would be told twice)
    if (l->hold && a.time + dt * mixer.timeScale * a.timeScale >= *l->hold) {
      for (const ActionPtr& h : {l->arms, l->head}) if (h) h->time = *l->hold, h->paused = true;
    }
    // a gesture that ends starts to let go in time to be gone as it does, or, played fast, once its last mark is told: it is then gone a little after
    else if (!l->out && a.loop == LoopOnce && a.time >= max(l->clip->duration - l->fade * abs(a.timeScale), l->last)) l->out = true;
  }
  // one head: the last gesture that has one and is not letting go
  std::shared_ptr<Layer> owner;
  for (const auto& l : layers) if (!l->out && l->head) owner = l;
  for (const auto& l : layers) {
    const auto to = [&](double now, bool on, double fade) { return fade > 0 ? max(0, min(1, now + ((on ? 1 : -1) * dt) / fade)) : on ? 1.0 : 0.0; };
    l->level = to(l->level, !l->out, l->fade);
    // (a head handed over to a gesture that came after goes in the time that one comes in)
    l->nod = to(l->nod, l == owner, l == owner || l->out || !owner ? l->fade : owner->fade);
    weigh(*l);
    if (l->out && l->level == 0 && l->nod == 0) for (const ActionPtr& h : {l->arms, l->head}) if (h) h->stop();
  }
  std::erase_if(layers, [](const auto& l) { return l->out && l->level == 0 && l->nod == 0; });
}

void Gestures::weigh(Layer& l) {
  if (l.arms) l.arms->setEffectiveWeight(weight(l.level));
  if (l.head) l.head->setEffectiveWeight(weight(l.nod));
}

double Gestures::square() const {
  double w = 0;
  for (const auto& l : layers) if (l->part == "upper" && l->clip->userData && l->clip->userData->squares) w += weight(l->level);
  return w / (1 + w);
}

/** The weight that gives a gesture this share (0..1) of its bones over actions that weigh 1 together. */
double Gestures::weight(double level) {
  const double e = ease(level);
  return e >= 1 - 1 / FULL ? FULL : e / (1 - e);
}

}  // namespace fx::anim
