#include "figure.h"

#include "../game/pack.h"
#include "../reach.h"

namespace fx::animals {

AnimalData animalData(Animal& animal, const List<Str>& clips, const AnimalConfig* config) {
  const auto in = animal.inside();
  const Skel& skel = in.skel;
  const double K = animal.scale();
  const Roles& roles = skel.roles;
  const auto numbered = [&](const Str& name) { return skel.index[name]; };
  AnimalData d;
  d.config = Animal::whole(config ? *config : animal.config());
  for (const Str& name : clips.empty() ? animal.clipNames() : clips) {
    AnimalKeptClip& c = d.clips.emplace_back();
    static_cast<AnimalClipInfo&>(c) = animal.info(name);
    const auto clip = animal.getClip(name);
    c.data = {.name = clip->name, .mirror = false, .duration = clip->duration};
    for (const KeyframeTrack& t : clip->tracks) {
      c.data.tracks.push_back(t.name), c.data.keys.push_back(int(t.times.size()));
      c.data.times.insert(c.data.times.end(), t.times.begin(), t.times.end());
      c.data.values.insert(c.data.values.end(), t.values.begin(), t.values.end());
    }
  }
  for (const Animal::Piece& p : animal.pieces()) {
    const Floats& pos = p.mesh->geometry->position;
    for (size_t i = 1; i < pos.size(); i += 3) d.height = max(d.height, pos[i]);
    d.reach = max(d.reach, reachOf(*p.mesh, animal.skeleton->bones[0]) + p.more);
  }
  d.names = skel.names, d.parents = skel.parent;
  for (const Vec3& p : skel.at) d.at.insert(d.at.end(), {p.x * K, p.y * K, p.z * K});
  for (const auto& [name, o] : animal.anchors) d.places.push_back({name, numbered(in.kit.anchors.find(name)->bone), o->position.toArray(), o->quaternion.toArray()});
  d.look.neck = mapped(roles.neck, numbered);
  d.look.head = max(0, numbered(roles.head));
  Vec3 from;
  if (!roles.eye.empty()) for (const char* side : {"Left", "Right"}) if (const int i = numbered(side + roles.eye); i >= 0) d.look.eyes.push_back(i);
  if (!d.look.eyes.empty()) {
    for (const int e : d.look.eyes) from.add(skel.at[e]);
    from.multiplyScalar(1.0 / double(d.look.eyes.size())).sub(skel.at[d.look.head]).multiplyScalar(K);
  } else if (const Anchor* nose = in.kit.anchors.find("nose")) from.copy(nose->at).sub(skel.at[d.look.head]).multiplyScalar(K);
  d.look.from = from.toArray();
  return d;
}

// ---- a config as JSON ------------------------------------------------------------------------------------------------------------------------
void writeJson(Json& j, const WearPick& w) {
  if (w.colors.empty()) j.value(w.id);
  else j.open().field("id", w.id).field("colors", w.colors).close();
}
void writeJson(Json& j, const AnimalConfig& c) {
  j.open().field("species", c.species);
  if (!c.breed.empty()) j.field("breed", c.breed);
  j.field("size", c.size).field("body", c.body).field("options", c.options).field("pattern", c.pattern);
  j.field("colors", c.colors).field("wear", c.wear).field("worn", c.worn).field("seed", c.seed);
  if (const auto style = styleJSON(resolveStyle(c.style))) j.field("style", style->v);
  j.field("detail", c.detail).close();
}
AnimalConfig animalConfigOf(const JsonValue& json) {
  const JsonValue* kind = json.find("species");
  if (!kind || !kind->asString()) throw Refused("An animal is an object with its species: { \"species\": \"sheep\" }");
  AnimalConfig c;
  const auto number = [&](std::string_view name, double& to) { if (const JsonValue* v = json.find(name)) to = orElse(v->asNumber(), to); };
  const auto word = [&](std::string_view name, Str& to) { if (const JsonValue* v = json.find(name)) to = orElse(v->asString(), to); };
  const auto words = [](const JsonValue* v, Rec<Str>& to) { if (v) for (const auto& [k, x] : v->fields) if (const auto w = x.asString()) to[k] = *w; };
  word("species", c.species), word("breed", c.breed);
  number("size", c.size), number("worn", c.worn), number("seed", c.seed), number("detail", c.detail);
  if (const JsonValue* v = json.find("body")) for (const auto& [k, x] : v->fields) if (const auto n = x.asNumber()) c.body[k] = *n;
  words(json.find("options"), c.options), words(json.find("colors"), c.colors);
  if (const JsonValue* v = json.find("pattern")) c.pattern = v->asString();
  if (const JsonValue* v = json.find("wear")) for (const auto& [slot, x] : v->fields) {
    WearPick& w = c.wear[slot];
    if (const auto id = x.asString()) w.id = *id;
    else if (const JsonValue* id = x.find("id")) w.id = orElse(id->asString(), Str()), words(x.find("colors"), w.colors);
  }
  if (const JsonValue* v = json.find("style")) {
    const auto part = [&](std::string_view n) { const auto* x = v->find(n); return x ? x->asNumber() : std::nullopt; };
    if (const auto place = v->asNumber()) c.style = *place;
    else if (const auto stop = v->asString()) c.style = *stop;
    else if (v->isObject()) c.style = SomeStyle{.shape = part("shape"), .surface = part("surface"), .lines = part("lines"), .motion = part("motion")};
  }
  return c;
}

// ---- it moves --------------------------------------------------------------------------------------------------------------------------------
namespace {

/** How far a head turns to something by itself, and how much more each bone of a neck lets it (three of them at the most), degrees; and the eyes on top of that. */
constexpr double TURNS = 35, BENDS = 22, EYES = 25;
/** Further round than this it is behind, and let go of; and looked at again once it is less than the other. */
constexpr double LOST = 135, FOUND = 115;
/** Seconds: how fast the head is there, and the eyes before it; and how long a clip has to hold its head another way until that counts as where it looks: a nod stays a nod. */
constexpr double HEAD = 0.12, EYE = 0.03, KEPT = 0.3;

/** The marks a clip has come to between two moments of it, in their order; gone round, if the second is the smaller: those to the end, then those from the start (`marksPassed` in anim/gait.h, for people). */
List<std::pair<Str, double>> marksPassed(const Named<double>& marks, double from, double to) {
  List<std::pair<Str, double>> out;
  if (from == to) return out;
  const double lo = from > 0 ? from + 1e-6 : -1;
  List<std::pair<Str, double>> all(marks.begin(), marks.end());
  std::stable_sort(all.begin(), all.end(), [](const auto& a, const auto& b) { return a.second < b.second; });
  if (to > from) {
    for (const auto& m : all) if (m.second > lo && m.second <= to + 1e-6) out.push_back(m);
    return out;
  }
  for (const auto& m : all) if (m.second > lo) out.push_back(m);
  if (to > 0) for (const auto& m : all) if (m.second <= to + 1e-6) out.push_back(m);
  return out;
}
/** The turn from where a head that is turned so looks to a way that is asked for, and how far that is. */
double arc(const Quat& head, const Vec3& way, Quat& out) {
  out.setFromUnitVectors(Vec3(0, 0, 1).applyQuaternion(head), way);
  return 2 * acos(min(1.0, abs(out.w)));
}

}  // namespace

AnimalFigure::AnimalFigure(std::shared_ptr<const AnimalData> kept) : data(std::move(kept)) {
  const Doubles& at = data->at;
  const auto place = [&](int i) { return Vec3(at[i * 3], at[i * 3 + 1], at[i * 3 + 2]); };
  List<Joint*> list;
  List<Mat4> inverses;
  for (int i = 0; i < int(data->names.size()); i++) {
    const int up = data->parents[i];
    const auto& b = bones.emplace_back(std::make_shared<Joint>());
    b->name = data->names[i];
    b->position = place(i);
    if (up >= 0) b->position.sub(place(up));
    inverses.push_back(Mat4().makeTranslation(-at[i * 3], -at[i * 3 + 1], -at[i * 3 + 2]));
    list.push_back(b.get());
  }
  for (size_t i = 0; i < bones.size(); i++) {
    if (data->parents[i] < 0) object->add(bones[i]);
    else bones[data->parents[i]]->add(bones[i]);
  }
  for (const AnimalData::Place& p : data->places) {
    const auto& o = places.emplace_back(std::make_shared<Object3D>());
    o->name = "at_" + p.name;
    o->position = Vec3(p.at);
    o->quaternion = Quat(p.turn);
    bones[p.bone]->add(o);
  }
  object->updateMatrixWorld(true);
  skeleton = std::make_shared<Skeleton>(list, inverses);
  mixer.addEventListener(MixerEventType::finished, [this](const MixerEvent& e) { if (e.action == action.get()) over = true; });
}

const AnimalKeptClip& AnimalFigure::clip(std::string_view name) const {
  for (const AnimalKeptClip& c : data->clips) if (c.name == name) return c;
  throw Refused("the " + data->config.species + " was not kept with a clip \"" + Str(name) + "\" (it has " + join(mapped(data->clips, [](const AnimalKeptClip& c) { return c.name; }), ", ") + ")");
}

AnimationAction& AnimalFigure::play(const Str& name, const AnimalFigurePlay& o) {
  const AnimalKeptClip& c = clip(name);
  const auto next = mixer.clipAction(game::clipOf(c.data)), was = action;
  goOn = o.goOn;
  over = false;
  next->reset();
  next->setLoop(orElse(o.loop, c.loop) ? LoopRepeat : LoopOnce, INF);
  next->clampWhenFinished = true;
  next->timeScale = o.speed;
  next->enabled = true;
  next->setEffectiveWeight(1);
  next->time = o.at;
  next->play();
  if (was && was != next) {
    if (o.fade > 0) was->crossFadeTo(*next, o.fade, false);
    else was->stop();
  }
  action = next;
  current = c.name;
  return *next;
}
bool AnimalFigure::pace(double speed) {
  if (!action) return false;
  action->timeScale = speed;
  return true;
}
void AnimalFigure::stop() {
  bare();
  mixer.stopAllAction();
  action = nullptr;
  current.clear();
  over = false;
  watched.reset(), kept.reset();
  turn.identity();
  glance.identity();
}

List<AnimalMark> AnimalFigure::update(double dt) {
  const auto was = action;
  const Str name = current;
  const double from = was ? was->time : 0;
  bare();
  mixer.update(dt);
  List<AnimalMark> passed;
  if (was) for (const auto& [kind, at] : marksPassed(clip(name).marks, from, was->time)) passed.push_back({kind, name, at});
  if (over) {
    over = false;
    const AnimalKeptClip& c = clip(name);
    if (goOn && !c.into.empty() && !c.loop && std::any_of(data->clips.begin(), data->clips.end(), [&](const AnimalKeptClip& x) { return x.name == c.into; })) {
      AnimalFigurePlay o;
      o.fade = 0.08;
      play(c.into, o);
    }
  }
  look(dt);
  return passed;
}

/** What is at `v` from a bone's joint, as the bone has it now, in the figure's own space. */
Vec3 AnimalFigure::from(int bone, Vec3 v) const {
  for (int i = bone; i >= 0; i = data->parents[i]) v.multiply(bones[i]->scale).applyQuaternion(bones[i]->quaternion).add(bones[i]->position);
  return v;
}
/** How a bone is turned in the figure's own space. */
Quat AnimalFigure::turned(int bone) const {
  Quat out;
  for (int i = bone; i >= 0; i = data->parents[i]) out.premultiply(bones[i]->quaternion);
  return out;
}
/** A bone turned by `by`, which is said in the figure's own space. */
void AnimalFigure::lay(int bone, const Quat& by) {
  Quat up = turned(data->parents[bone]), q = bones[bone]->quaternion;
  own.push_back(q);
  q.premultiply(up).premultiply(by).premultiply(up.invert());
  bones[bone]->quaternion = q;
}
/** The bones that were turned as the clip has them again: it does not write one that stays as it is. */
void AnimalFigure::bare() {
  const auto& [neck, head, eyes, at] = data->look;
  List<int> all = neck;
  all.push_back(head);
  all.insert(all.end(), eyes.begin(), eyes.end());
  for (size_t i = 0; i < own.size(); i++) bones[all[i]]->quaternion = own[i];
  own.clear();
}
/** Neck, head and eyes to what is watched, over whatever plays: each bone of the neck takes its share, and the eyes are there first. */
void AnimalFigure::look(double dt) {
  const AnimalData::Look& by = data->look;
  if (!watched && 1 - abs(turn.w) < 1e-9 && 1 - abs(glance.w) < 1e-9) {
    turn.identity(), glance.identity();
    kept.reset();
    return;
  }
  Quat q = turned(by.head);
  if (!kept) kept = q;
  else kept->slerp(q, 1 - exp(-dt / KEPT));
  Quat to;
  Vec3 way;
  if (watched) {
    way.copy(*watched).sub(eye());
    const double far = way.length();
    if (far > 1e-6) {
      way.multiplyScalar(1 / far);
      const double angle = arc(*kept, way, q) / DEG, most = TURNS + BENDS * min(3, int(by.neck.size()));
      lost = angle > (lost ? FOUND : LOST);
      if (!lost) to.slerp(q, angle > most ? most / angle : 1);
    }
  }
  turn.slerp(to, 1 - exp(-dt / HEAD));
  // (what the head has not come to yet, or cannot, is the eyes')
  to.identity();
  if (watched && !lost && way.lengthSq() > 0) {
    const double angle = arc(Quat(*kept).premultiply(turn), way, q) / DEG;
    to.slerp(q, angle > EYES ? EYES / angle : 1);
  }
  glance.slerp(to, 1 - exp(-dt / EYE));
  const Quat each = Quat().slerp(turn, 1.0 / double(by.neck.size() + 1));
  for (const int b : by.neck) lay(b, each);
  lay(by.head, each);
  for (const int b : by.eyes) lay(b, glance);
}

}  // namespace fx::animals
