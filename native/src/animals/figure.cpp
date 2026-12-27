#include "figure.h"

#include "../game/pack.h"
#include "../reach.h"

namespace fx::animals {

namespace {
/** Round its mark a blow is looked at in these moments, seconds: what swings is furthest out a little before it or after. */
constexpr double ROUND[] = {-0.04, 0, 0.04, 0.08};
/**
 * How far each blow gets, seen on this body: what a clip says of it in leg lengths does not know how far the head is from the
 * shoulders, and that is a hand's breadth in a sheep and seven metres in a longneck. What goes all round keeps what it says:
 * that is how far the ground shakes, or how wide it lands.
 */
void measure(Animal& animal, AnimalData& d) {
  AnimalFigure one(std::shared_ptr<const AnimalData>(std::shared_ptr<void>(), &d));
  Named<List<Doubles>> at;
  // (of each bone that lands, and of its fellow on the other side, the skin that goes with it and with what hangs on it)
  const auto skin = [&](const Str& bone) {
    const int n = int(d.names.size());
    std::vector<char> on(n, 0);
    Str other = bone;
    if (const size_t i = other.find("Left"); i != Str::npos) other.replace(i, 4, "Right");
    for (int i = 0; i < n; i++) on[i] = d.names[i] == bone || d.names[i] == other || (d.parents[i] >= 0 && on[d.parents[i]]);
    List<Doubles> out(n);
    for (const Animal::Piece& p : animal.pieces()) {
      const auto& g = *p.mesh->geometry;
      for (size_t i = 0; i * 3 < g.position.size(); i++) {
        const int b = g.skinIndex[i * 4];
        if (g.skinWeight[i * 4] > 0.6 && on[b]) for (int k = 0; k < 3; k++) out[b].push_back(g.position[i * 3 + k] - d.at[b * 3 + k]);
      }
    }
    return out;
  };
  for (AnimalKeptClip& c : d.clips) {
    if (!c.blow || !(c.blow->reach > 0) || c.blow->arc >= 360) continue;
    const AnimalBlow blow = *c.blow;
    if (!at.has(blow.bone)) at[blow.bone] = skin(blow.bone);
    const double to = blow.to.value_or(0) * DEG, s = sin(to), k = cos(to);
    double far = 0;
    for (const double t : ROUND) {
      AnimalFigurePlay how;
      how.fade = 0, how.goOn = false, how.at = min(max(0, blow.at + t), c.duration);
      one.play(c.name, how);
      one.update(0);
      one.object->updateMatrixWorld(true);
      const List<Doubles>& all = at[blow.bone];
      for (size_t b = 0; b < all.size(); b++) for (size_t i = 0; i < all[b].size(); i += 3) {
        const Vec3 v = Vec3(all[b][i], all[b][i + 1], all[b][i + 2]).applyMatrix4(one.bones[b]->matrixWorld);
        far = max(far, v.x * s + v.z * k);
      }
    }
    if (far > 0) c.blow->reach = far;
  }
}
}  // namespace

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
  const auto put = [&](List<int>& to, const Str& name) { if (const int i = numbered(name); i >= 0) to.push_back(i); };
  for (const Str& n : roles.front) put(d.gives.front, n);
  for (const Str& n : roles.back) put(d.gives.back, n);
  for (size_t i = 0; i < roles.tail.size() && i < 3; i++) put(d.gives.tail, roles.tail[i]);
  if (!roles.ears.empty()) for (const char* side : {"Left", "Right"}) put(d.gives.ears, side + roles.ears[0]);
  for (const LegDef& l : skel.legs) put(d.gives.legs, l.blade.empty() ? l.bones[0] : l.blade);
  for (const Str& n : animal.species().breaks.hurt) put(d.breaks.hurt, n);
  for (const Str& n : animal.species().breaks.badly) put(d.breaks.badly, n);
  d.body = animalBody(animal, d.height);
  const AnimalAim aim = aimOf(d.body.shapes, skel.at, K);
  d.places.push_back({"aim", aim.bone, aim.at});
  measure(animal, d);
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
  j.field("colors", c.colors).field("wear", c.wear).field("worn", c.worn);
  if (c.stripped) j.field("stripped", true);
  j.field("seed", c.seed);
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
  if (const JsonValue* v = json.find("stripped")) c.stripped = orElse(v->asBool(), false);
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
/** Seconds: a flinch is there, begins to leave, and is over. */
constexpr double FLINCH[] = {0.07, 0.12, 0.5};

}  // namespace

const Named<List<Str>>& conditions(AnimalCondition c) {
  static const Named<List<Str>> whole, hurt{{"Stand", {"IdleHurt"}}, {"Idle", {"IdleHurt"}}},
      badly{{"Stand", {"IdleBadly", "IdleHurt"}}, {"Idle", {"IdleBadly", "IdleHurt"}}, {"Walk", {"WalkBadly"}}, {"Trot", {"WalkBadly"}}, {"Canter", {"RunBadly", "WalkBadly"}}, {"Run", {"RunBadly", "WalkBadly"}}};
  return c == AnimalCondition::hurt ? hurt : c == AnimalCondition::badly ? badly : whole;
}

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

/** What it plays for a clip as it is off now. */
Str AnimalFigure::as(const Str& name) const {
  if (const List<Str>* others = conditions(state).find(name)) for (const Str& n : *others) for (const AnimalKeptClip& c : data->clips) if (c.name == n) return n;
  return name;
}
void AnimalFigure::condition(AnimalCondition to) {
  state = to;
  // (nothing is built again: what hangs on a bone of no size is not there)
  const auto size = [&](const List<int>& some, double k) { for (const int b : some) bones[b]->scale.set(k, k, k); };
  size(data->breaks.hurt, to == AnimalCondition::whole ? 1 : 0), size(data->breaks.badly, to == AnimalCondition::badly ? 0 : 1);
  if (!action || current.empty() || as(asked) == current) return;
  const double at = action->time / clip(current).duration;
  AnimalFigurePlay o = how;
  o.fade = 0.35, o.speed = action->timeScale, o.at = at * clip(as(asked)).duration;
  play(Str(asked), o);
}
void AnimalFigure::flinch(double from, double much) { struck.push_back({from * DEG, clamp(much, 0, 1.5), 0}); }
AnimationAction& AnimalFigure::play(const Str& wanted, const AnimalFigurePlay& o) {
  const Str name = as(wanted);
  const AnimalKeptClip& c = clip(name);
  asked = wanted, how = o;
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
  asked.clear(), struck.clear();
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
  jolt(dt);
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
  own.push_back({bone, q});
  q.premultiply(up).premultiply(by).premultiply(up.invert());
  bones[bone]->quaternion = q;
}
/** The bones that were turned as the clip has them again: it does not write one that stays as it is. */
void AnimalFigure::bare() {
  for (size_t i = own.size(); i--;) bones[own[i].first]->quaternion = own[i].second;
  own.clear();
}
/** What is left of the blows: the trunk gives way under them, and the head and the neck more; the ears go back, the tail in. */
void AnimalFigure::jolt(double dt) {
  if (struck.empty()) return;
  double ahead = 0, left = 0, all = 0;
  for (Struck& s : struck) {
    s.t += dt;
    const double k = s.much * smoothstep(0, FLINCH[0], s.t) * (1 - smoothstep(FLINCH[1], FLINCH[2], s.t));
    ahead += k * cos(s.from), left += k * sin(s.from), all += k;
  }
  std::erase_if(struck, [](const Struck& s) { return !(s.t < FLINCH[2]); });
  if (all <= 0) return;
  if (all > 1.5) ahead *= 1.5 / all, left *= 1.5 / all, all = 1.5;
  const auto& [front, back, tail, ears, legs] = data->gives;
  const double fore = max(0.0, ahead), hind = max(0.0, -ahead);
  const List<Quat> stood = mapped(legs, [&](int b) { return turned(b); });
  give(front, 5 * fore + 2 * hind, -7 * left, 5 * left);
  give(back, 9 * hind, 6 * left, 0);
  for (size_t i = 0; i < legs.size(); i++) {
    own.push_back({legs[i], bones[legs[i]]->quaternion});
    bones[legs[i]]->quaternion = turned(data->parents[legs[i]]).invert().multiply(stood[i]);
  }
  // (from the front the neck is drawn back and the chin in; from behind the rump goes under and the muzzle flies up; from a side the head goes away from it)
  List<int> up = data->look.neck;
  up.push_back(data->look.head);
  give(up, 22 * hind, -24 * left, 10 * left);
  give(data->look.neck, 30 * fore, 0, 0);
  give({data->look.head}, -34 * fore, 0, 0);
  for (const int b : ears) give({b}, 24 * all, 0, 0);
  give(tail, 24 * all, 0, 0);
}
/** A chain of bones turned over its length: so many degrees up (what points ahead), to the left, and over onto its right side. */
void AnimalFigure::give(const List<int>& chain, double up, double left, double over) {
  if (chain.empty()) return;
  const Quat by = Quat().setFromAxisAngle({0, 1, 0}, left * DEG).multiply(Quat().setFromAxisAngle({1, 0, 0}, -up * DEG)).multiply(Quat().setFromAxisAngle({0, 0, 1}, over * DEG));
  const Quat each = Quat().slerp(by, 1.0 / double(chain.size()));
  for (const int b : chain) if (data->parents[b] >= 0) lay(b, each);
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
