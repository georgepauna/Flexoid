// What a character plays, and the things its clips are drawn with: the other half of Flexoid.cpp.
#include "Flexoid.h"

#include "anim/clips.h"
#include "anim/fit.h"
#include "cord.h"
#include "game/pack.h"
#include "game/props.h"
#include "json.h"
#include "props/index.h"
#include "userdata.h"

namespace fx {

using anim::CLIP_INFO, anim::ClipPlace, anim::Workplace;

namespace {
/** The clips of a character, for another to take its own from. */
struct Lender : anim::ClipSource {
  Flexoid* of;
  std::weak_ptr<int> alive;
  Lender(Flexoid* of, std::weak_ptr<int> alive) : of(of), alive(std::move(alive)) {}
  anim::Stance stance() const override { return alive.expired() ? anim::Stance{} : of->stance(); }
  ClipPtr getClip(const Str& name, bool mirror) const override { return alive.expired() ? nullptr : of->getClip(name, mirror); }
};
const Flexoid* ownerOf(const anim::ClipSource* source) {
  const Lender* own = dynamic_cast<const Lender*>(source);
  return own ? own->of : nullptr;
}

const Workplace NOWHERE{};
/** A workplace as a word, for a clip to be kept by. */
Str worded(const Workplace& w) {
  Str s;
  for (const Opt<double>& v : {w.height, w.deep, w.across, w.ahead, w.fire}) s += (v ? text(*v) : "") + ",";
  return s + (w.handle ? *w.handle ? "with," : "without," : ",") + w.gun;
}

using Things = List<std::weak_ptr<Object3D>>;
bool has(const Things& all, const Object3D* o) {
  return std::any_of(all.begin(), all.end(), [&](const auto& w) { return w.lock().get() == o; });
}
void take(Things& all, const Object3D* o) {
  std::erase_if(all, [&](const auto& w) { const auto s = w.lock(); return !s || s.get() == o; });
}
void put(Things& all, const std::shared_ptr<Object3D>& o) {
  take(all, o.get());
  all.push_back(o);
}

/** The turn of a thing that has its +Y along `up` and its +Z along `fwd`. */
Quat turned(const Opt<V3>& up, const Opt<V3>& fwd) {
  const Vec3 y = Vec3(up ? *up : V3{0, 1, 0}).normalize(), z = Vec3(fwd ? *fwd : V3{0, 0, 1}).normalize();
  return Quat().setFromRotationMatrix(Mat4().makeBasis(Vec3().crossVectors(y, z), y, z));
}
bool within(const V2& w, double t) { return t >= w[0] && t < w[1]; }
}  // namespace

// ---- animation -------------------------------------------------------------------

List<Str> Flexoid::animations() { return anim::CLIP_NAMES(); }

ClipPtr Flexoid::getClip(const Str& name, Opt<bool> asked) {
  const bool mirror = asked ? *asked : mirrors(name);
  const Str key = clipKey(name, mirror);
  if (const Baked* had = clips.find(key)) return had->clip;
  ClipPtr clip = ownClip(name, mirror);
  if (!clip) clip = borrowed(name, mirror);
  if (!clip) {
    const Workplace* at = work.find(name);
    clip = anim::bakeClip(name, rig, {.kept = kept, .mirror = mirror, .swept = swept, .aid = aid, .work = at ? Opt<Workplace>(*at) : std::nullopt, .beforeEye = beforeEye(), .calm = calm()});
  }
  clips[key] = {name, mirror, clip};
  return clip;
}

List<game::ClipData> Flexoid::clipData(const List<ClipWish>& names) {
  List<game::ClipData> all;
  for (const auto& [name, way, place] : names) {
    const bool mirror = way ? *way : mirrors(name);
    const Workplace* had = work.find(name);
    const Workplace was = had ? *had : NOWHERE;
    if (place) work[name] = *place;
    all.push_back(game::clipData(*getClip(name, mirror), mirror));
    if (!place) continue;
    if (was != NOWHERE) work[name] = was;
    else std::erase_if(work, [&](const auto& w) { return w.first == name; });
  }
  return all;
}

/** What a kept clip goes by: its name, which way round it is, and what its work is done at where it was baked for that. */
Str Flexoid::ownKey(const Str& name, bool mirror, const Workplace* work) { return name + (mirror ? "~" : "") + (work ? "@" + worded(*work) : ""); }
/** A clip that came with the build, while it is still of this body, of where this outfit keeps its things, of its walking aid and of what the work is done at. */
ClipPtr Flexoid::ownClip(const Str& name, bool mirror) const {
  if (!own || own->rig != rigVersion || own->kept != keptVersion || own->aid != aidVersion || own->eyes != eyes) return nullptr;
  const ClipPtr* clip = own->clips.find(ownKey(name, mirror, work.find(name)));
  if (!clip) return nullptr;
  const anim::ClipData* says = (*clip)->userData.get();
  return (says ? says->calm : 0) == calm() ? *clip : nullptr;
}

void Flexoid::workAt(const Str& name, const Opt<Workplace>& place) {
  const Workplace now = place ? *place : NOWHERE, *was = work.find(name);
  if (now == (was ? *was : NOWHERE)) return;
  if (now != NOWHERE) work[name] = now;
  else std::erase_if(work, [&](const auto& w) { return w.first == name; });
  rebake();
}
void Flexoid::armed(const Str& gun) {
  bool changed = false;
  for (const Str& name : anim::ARMED()) {
    const Workplace* had = work.find(name);
    Workplace now = had ? *had : NOWHERE;
    if (now.gun == gun) continue;
    now.gun = gun;
    changed = true;
    if (now != NOWHERE) work[name] = now;
    else std::erase_if(work, [&](const auto& w) { return w.first == name; });
  }
  if (changed) rebake();
}
Opt<Workplace> Flexoid::workOf(const Str& name) const {
  const Workplace* at = work.find(name);
  return at ? Opt<Workplace>(*at) : std::nullopt;
}

void Flexoid::clipsFrom(std::shared_ptr<const anim::ClipSource> source) {
  const Flexoid* owner = ownerOf(source.get());
  if (owner == this) source = nullptr, owner = nullptr;
  if (source == lent || (owner && owner == ownerOf(lent.get()))) return;
  lent = std::move(source);
  lentVersion++;
  rebake();
}
std::shared_ptr<const anim::ClipSource> Flexoid::asSource() { return std::make_shared<Lender>(this, alive); }

ClipPtr Flexoid::borrowed(const Str& name, bool mirror) const {
  const anim::ClipInfo& info = CLIP_INFO().at(name);
  if (!lent || aid || info.carry || info.seat || !info.world.empty() || info.sized || work.has(name) || (anim::swings(name) && anim::hangs(kept))) return nullptr;
  const ClipPtr clip = lent->getClip(name, mirror);
  if (!clip) return nullptr;
  const anim::ClipData* says = clip->userData.get();
  // (one that brings a hand to the eye is the other's only where the two wear as much before their eyes)
  if (info.toEye && (says && says->beforeEye ? *says->beforeEye : V2{0, 0}) != beforeEye()) return nullptr;
  // (nor is one that moves in another style)
  return (says ? says->calm : 0) == calm() ? anim::fitClip(clip, lent->stance(), stance()) : nullptr;
}
/** A clip is baked for the skeleton and, if it takes a thing from the body or is a gait that swings what hangs at a hip, for where this outfit keeps its things; and for the walking aid, if there is one. */
Str Flexoid::clipKey(const Str& name, bool mirror) const {
  const anim::ClipInfo& info = CLIP_INFO().at(name);
  const double c = calm();
  const Workplace* at = work.find(name);
  return name + (mirror ? "~" : "") + (c ? "=" + text(c) : "") + "#" + std::to_string(rigVersion) + "/" + std::to_string(lentVersion) + (info.carry || anim::swings(name) ? "." + std::to_string(keptVersion) : "")
    + (aid ? "&" + std::to_string(aidVersion) : "") + (info.toEye ? "^" + std::to_string(eyes[0]) + "," + std::to_string(eyes[1]) : "") + (at ? "@" + worded(*at) : "");
}
/** `live`: for what is about to play, which also goes by what the hands have now. */
bool Flexoid::mirrors(const Str& name, const Opt<bool>& asked, bool live) const {
  if (asked) return *asked;
  // (a hand on a walking aid does nothing else: what one hand does, the free one does)
  const Opt<Hand> aided = aid && !held[aid->hand] ? Opt<Hand>(aid->hand) : std::nullopt;
  const bool usual = anim::isHanded(name) ? (aided ? *aided == Hand::R : leftHanded) : aided && anim::actingHand(name, rig) == aided;
  const Opt<ClipCarry>& use = CLIP_INFO().at(name).carry;
  // a weapon is drawn by the hand that fights with it, wherever it hangs
  if (use && std::none_of(use->holds.begin(), use->holds.end(), [](const Str& h) { return nearHand(h); })) return usual;
  const auto there = [&](bool mirror) {
    if (!use) return true;
    const ClipCarry u = mirror ? mirrorUse(*use) : *use;
    return std::any_of(u.points.begin(), u.points.end(), [&](const CarryId& id) { return std::any_of(kept.begin(), kept.end(), [&](const Kept& k) { return k.id == id && includes(u.holds, k.holds); }); });
  };
  // a thing in one hand is held, handed over and put away with that hand, if the outfit has the place on its side;
  // what was lifted off the belt is also used with it, and what is in a hand is eaten or drunk from with that hand
  if (live && !held.L != !held.R) {
    const Hand one = held.L ? Hand::L : Hand::R;
    Opt<Hand> own = anim::mouthHand(name);
    if (!own) own = anim::itemHand(name, includes(HUNG, held[one]->object->name));
    if (own) {
      const bool other = one != *own;
      if (there(other) || !there(!other)) return other;
    }
  }
  // a pocket is gone into with the hand on whose side the outfit has it: the usual hand, unless only the other has one
  return there(usual) || !there(!usual) ? usual : !usual;
}

void Flexoid::setLeftHanded(bool on) {
  if (on == leftHanded) return;
  leftHanded = on;
  rebuild();
  rebake();
}

Opt<anim::ClipContacts> Flexoid::contacts(const Str& name) {
  const ClipPtr clip = getClip(name);
  return clip->userData ? clip->userData->contacts : std::nullopt;
}

ActionPtr Flexoid::play(const Str& name, const PlayOptions& opts) {
  const bool apart = unmix();
  const bool mirror = mirrors(name, opts.mirror, true);
  const ClipPtr clip = getClip(name, mirror);
  makeReady(name, mirror);
  const ActionPtr next = start(clip, opts.loop ? *opts.loop : CLIP_INFO().at(name).loop, opts, apart);
  current = Current{name, opts};
  // (played again, it is its own: no longer one that a rebake replaced)
  renew(next, nullptr);
  return next;
}

ActionPtr Flexoid::mix(const List<MixPart>& parts, double fade) {
  double sum = 0;
  const MixPart* most = nullptr;
  for (const MixPart& p : parts) {
    sum += p.weight;
    if (!most || p.weight > most->weight) most = &p;
  }
  List<Mixed> list;
  for (const MixPart& p : parts) {
    if (!(p.weight > 1e-4 * sum)) continue;
    const bool mirror = mirrors(p.name, p.mirror, true);
    list.push_back({.action = mixer.clipAction(getClip(p.name, mirror)), .name = p.name, .mirror = p.mirror, .weight = p.weight / sum, .time = p.time});
  }
  if (list.empty()) return action;
  const List<Mixed> before = mixed;
  const auto in = [](const List<Mixed>& all, const ActionPtr& a) { return std::any_of(all.begin(), all.end(), [&](const Mixed& m) { return m.action == a; }); };
  if (!action || std::none_of(list.begin(), list.end(), [&](const Mixed& l) { return l.action == action || in(before, l.action); })) {
    PlayOptions o;
    o.mirror = most->mirror, o.at = most->time, o.fade = fade;
    play(most->name, o);
  }
  // (it stays with the one it goes by until another has clearly more)
  const ActionPtr was = action;
  double top = -INF;
  for (const Mixed& l : list) top = max(top, l.weight);
  auto lead = std::find_if(list.begin(), list.end(), [&](const Mixed& l) { return l.action == was && l.weight > 0.8 * top; });
  if (lead == list.end()) lead = std::find_if(list.begin(), list.end(), [&](const Mixed& l) { return l.weight == top; });
  // how much of the body they have together: all of it, or what they have come to by now
  const auto gone = [&](const ActionPtr& a) { std::erase_if(blend, [&](const Blend& b) { return b.action == a; }); };
  const Opt<Blend> own = blendOf(was.get()) ? Opt<Blend>(*blendOf(was.get())) : std::nullopt;
  double w = own ? own->w : 1;
  for (const Mixed& l : list) if (const Blend* b = l.action != was ? blendOf(l.action.get()) : nullptr) w += b->w, gone(l.action);
  if (own) {
    gone(was);
    if (w < 1) blend.push_back({lead->action, w, 1, own->to ? own->rate : (1 - w) / max(fade, 1e-3)});
  }
  for (const Mixed& b : before) if (!in(list, b.action)) b.action->stop();
  if (before.empty() && !in(list, was)) was->stop();
  for (const Mixed& l : list) {
    AnimationAction& a = *l.action;
    if (a.isRunning() || (l.action == was && !before.empty()) || in(before, l.action)) continue;
    const bool loop = CLIP_INFO().at(l.name).loop;
    a.reset();
    a.setLoop(loop ? LoopRepeat : LoopOnce, INF);
    a.clampWhenFinished = !loop;
    a.time = l.time;
    a.play();
    renew(l.action, nullptr);
  }
  mixed = list;
  action = lead->action;
  stays.reset();
  if (!current || current->name != lead->name || current->opts.mirror != lead->mirror) {
    current = Current{lead->name, {}};
    current->opts.mirror = lead->mirror;
  }
  return action;
}
/** A mix is over: each of it goes on by itself, with what it had of the body, for whatever comes next to send out. Says whether there was one. */
bool Flexoid::unmix() {
  if (mixed.empty()) return false;
  const List<Mixed> were = std::exchange(mixed, {});
  const Blend* of = blendOf(action.get());
  const double w = of ? of->w : 1;
  for (const Mixed& m : were) {
    m.action->timeScale = m.rate;
    const Blend out{m.action, w * m.weight, 0, 0};
    if (Blend* b = blendOf(m.action.get())) *b = out;
    else blend.push_back(out);
  }
  return true;
}

ActionPtr Flexoid::gesture(const Str& name, const GestureOptions& opts) {
  if (!layer) layer = std::make_shared<anim::Gestures>(mixer);
  const bool mirror = mirrors(name, opts.mirror, true);
  const ClipPtr clip = getClip(name, mirror);
  makeReady(name, mirror);
  // (what was laid and has let go is not asked for again)
  const auto all = layer->all();
  std::erase_if(laid, [&](const Laid& l) { return l.clip == clip || std::none_of(all.begin(), all.end(), [&](const auto& p) { return p.clip == l.clip; }); });
  laid.push_back({clip, name, opts});
  const ActionPtr action = layer->play(clip, opts);
  renew(action, nullptr);
  return action;
}
void Flexoid::letGo(const GestureOptions& opts) {
  if (layer) layer->stop(opts.fade, opts.part);
}
bool Flexoid::paceGesture(double speed, const Str& part) { return layer && layer->pace(speed, part); }

Opt<Str> Flexoid::playing() const { return current ? Opt<Str>(current->name) : std::nullopt; }
bool Flexoid::clipMirrored() const {
  return action && action->getClip()->userData && action->getClip()->userData->mirrored;
}
Opt<Str> Flexoid::gesturing() const {
  const auto over = layer ? layer->current() : std::nullopt;
  if (over) for (const Laid& l : laid) if (l.clip == over->clip) return l.name;
  return {};
}
List<Str> Flexoid::gestures() const {
  List<Str> names;
  if (layer) for (const auto& over : layer->all()) for (const Laid& l : laid) if (l.clip == over.clip) names.push_back(l.name);
  return names;
}
List<ActionPtr> Flexoid::gestureActions() const {
  List<ActionPtr> actions;
  if (layer) for (const auto& over : layer->all()) actions.push_back(over.action);
  return actions;
}

void Flexoid::stop() {
  mixed.clear();
  if (layer) layer->stop(0);
  laid.clear();
  current.reset();
  Figure::stop();
}

void Flexoid::update(double dt) {
  const ActionPtr action = this->action;
  const double from = action ? action->time : 0;
  struct Over { anim::Gestures::Playing of; double from; };
  List<Over> overs;
  if (layer) for (const auto& l : layer->all()) overs.push_back({l, l.action->time});
  if (layer) layer->update(dt);
  cross(dt);
  if (!mixed.empty()) {
    const Blend* of = blendOf(action.get());
    const double w = of ? of->w : 1;
    for (Mixed& m : mixed) {
      AnimationAction& a = *m.action;
      const double len = a.getClip()->duration;
      // (how fast it goes, for when it is left to itself)
      if (dt > 0) m.rate = min(mod(mod(m.time - a.time, len) + len, len) / dt, 3);
      a.time = m.time;
      a.timeScale = 0;
      a.setEffectiveWeight(w * m.weight);
    }
  }
  stay(dt);
  mixer.update(dt);
  if (const double square = layer ? layer->square() : 0; square != 0 || (carriage && carriage->square != 0)) bearing().square = square;
  limber(dt);
  // the face is the gesture's while one is laid over, else the clip's
  look(dt, !overs.empty() ? overs.back().of.action.get() : action.get());
  // the marks are the baked clip's own: those of a clip played the other way round are on the other side
  if (action && current) passed(*action, from, Str(current->name));
  // of a gesture, the moments of the arms it plays
  for (const Over& o : overs) {
    Opt<Str> name;
    for (const Laid& l : laid) if (l.clip == o.of.clip) name = l.name;
    if (name) passed(*o.of.action, o.from, *name, [&](const anim::ClipMark& mark) { return includes(anim::gestureBones(o.of.part), boneName(mark.bone)); });
  }
}

/** A clip that will take the outfit's own thing has it made beforehand, so the part is not redrawn in the middle of the move. */
void Flexoid::makeReady(const Str& name, bool mirror) {
  const anim::ClipInfo& info = CLIP_INFO().at(name);
  if (!handling || !info.carry) return;
  const ClipPtr clip = getClip(name, mirror);
  if (!clip->userData || !clip->userData->carried || !std::any_of(info.marks.begin(), info.marks.end(), [](const auto& m) { return m.kind == "take"; })) return;
  const ClipCarried& use = *clip->userData->carried;
  const auto make = [&](const ClipTaken& u) {
    if (const Carry* at = u.given ? carry.find(u.point) : nullptr; at && at->filled) thing(u.point);
  };
  make(use);
  if (use.other) make(*use.other);
}

bool Flexoid::playsOne(bool toEye) const {
  List<Str> names = gestures();
  if (current) names.push_back(current->name);
  return std::any_of(names.begin(), names.end(), [&](const Str& name) { const anim::ClipInfo& info = CLIP_INFO().at(name); return toEye ? info.toEye : info.carry.has_value(); });
}

/** Proportions changed: what plays, and a gesture laid over it, is baked again for the new skeleton and goes on from where it was. */
void Flexoid::rebake() {
  struct Over { Laid of; double time, speed; ActionPtr was; };
  List<Over> overs;
  if (layer) for (const auto& l : layer->all()) for (const Laid& o : laid) if (o.clip == l.clip) overs.push_back({o, l.action->time, l.action->timeScale, l.action});
  const Opt<Current> base = current;
  const ActionPtr was = action;
  if (!base && overs.empty()) return;
  // (at the speed it has come to since it was asked for, and paused where it was)
  const double t = action ? action->time : 0;
  const Opt<double> speed = timed() ? Opt<double>(timed()->timeScale) : std::nullopt;
  const Opt<Stays> stood = stays;
  mixed.clear();
  if (layer) layer->stop(0);
  mixer.stopAllAction();
  blend.clear();
  std::erase_if(clips, [&](const auto& e) {
    const Baked& b = e.second;
    if (e.first == clipKey(b.name, b.mirror)) return false;
    for (const ClipPtr& half : anim::halvesOf(b.clip)) mixer.uncacheClip(half);
    mixer.uncacheClip(b.clip);
    return true;
  });
  action = nullptr;
  if (base) {
    PlayOptions o = base->opts;
    o.fade = 0;
    if (speed) o.speed = speed;
    const ActionPtr a = play(base->name, o);
    current->opts = o;
    a->time = min(t, a->getClip()->duration);
    if (stood) stays = Stays{stood->at, false};
    if (was && was != a) renew(was, a);
  }
  laid.clear();
  for (const Over& over : overs) {
    GestureOptions o = over.of.opts;
    o.fade = 0, o.speed = over.speed;
    const ActionPtr a = gesture(over.of.name, o);
    a->time = over.time;
    if (over.was != a) renew(over.was, a);
  }
}
/** `now` plays on for `was`; or (null) `was` is its own again. */
void Flexoid::renew(const ActionPtr& was, const ActionPtr& now) {
  std::erase_if(renewals, [&](const auto& r) { const auto a = r.first.lock(); return !a || a == was; });
  if (now) renewals.push_back({was, now});
}
ActionPtr Flexoid::renewed(ActionPtr a) const {
  for (;;) {
    const auto n = std::find_if(renewals.begin(), renewals.end(), [&](const auto& r) { return r.first.lock() == a; });
    if (!a || n == renewals.end()) return a;
    a = n->second;
  }
}

// ---- the things of a clip --------------------------------------------------------

/** (a prop of the library is held its own way: a key between two fingers, a sheet on the open hand) */
Opt<Figure::Known> Flexoid::known(Object3D* object) {
  const Str& id = saidBy(object).prop;
  const props::PropDef* prop = id.empty() ? nullptr : props::getProp(id);
  return prop ? Opt<Known>(Known{props::propFingers(*prop), prop->hangs}) : std::nullopt;
}

bool Flexoid::feeds(Hand hand) const {
  const auto use = [&](const ClipPtr& clip) { return clip && clip->userData && clip->userData->hands[hand] && clip->userData->hands[hand]->mouth; };
  if (action && use(action->getClip())) return true;
  if (layer) for (const auto& l : layer->all()) if (l.part != letter(other(hand)) && use(l.clip)) return true;
  return false;
}

std::shared_ptr<Group> Flexoid::prop(const Str& id, const PropAsked& opts) {
  return props::makeProp(id, {.hand = handSize(rig), .body = rig.K / 0.9632, .surface = style.surface, .colors = opts.colors, .condition = opts.condition ? *opts.condition : condition, .mirror = opts.mirror, .tall = opts.tall, .across = opts.across});
}

List<ClipProp> Flexoid::propsFor(const Str& name, const PropsFor& opts) {
  const anim::ClipInfo* found = CLIP_INFO().find(name);
  if (!found) return {};
  const anim::ClipInfo& info = *found;
  const bool mirror = mirrors(name, opts.mirror);
  const Workplace* told = work.find(name);
  const double s = mirror ? -1 : 1;
  List<ClipProp> out;
  const auto worked = [&](const Str& id) {
    List<anim::GunWork> works;
    for (const anim::GunWork& w : info.works) if (!w.prop.empty() && w.prop == id) works.push_back(w);
    return works;
  };
  const auto preferred = [&](const List<Str>& also) -> const Str* {
    for (const Str& id : opts.prefer) if (includes(also, id)) return &id;
    return nullptr;
  };
  // the thing itself: the pack's, or made as ever
  const auto made = [&](const Str& id) -> std::shared_ptr<Object3D> {
    if (opts.pack) {
      const Str* asked = opts.keys.find(id);
      if (const Opt<Str> key = opts.pack->keyFor(id, handSize(rig), asked ? Opt<Str>(*asked) : std::nullopt))
        if (std::shared_ptr<Group> g = opts.pack->make(*key, {.mirror = mirror})) return g;
    }
    if (opts.only) return nullptr;
    const Named<Str>* colors = opts.colors.find(id);
    return prop(id, {.colors = colors ? *colors : Named<Str>{}, .condition = opts.condition, .mirror = mirror});
  };
  const auto stood = [&](const ClipPlace& place) {
    const Quat q = turned(place.up, place.fwd);
    return ClipProp::Stands{placed(place, s), {q.x, s * q.y, s * q.z, q.w}};
  };
  // what is let go of and had again: each thing of its own, its ways through the air as they were baked for this body
  for (size_t i = 0; i < info.tossed.size(); i++) {
    const anim::ClipToss& toss = info.tossed[i];
    const Str* liked = preferred(toss.also);
    const Str id = liked ? *liked : toss.prop;
    const ClipPtr clip = getClip(name, mirror);
    const Hand hand = clip->userData->tossed[i].hand;
    const Opt<props::Spots> spots = props::propSpots(id, {.hand = handSize(rig), .mirror = mirror});
    const V3 *at = spots ? spots->find("middle") : nullptr, *edge = spots ? spots->find("side") : nullptr;
    const V3 middle = at ? *at : V3{0, 0, 0}, side = edge ? *edge : middle;
    ClipProp p{.id = id, .hand = hand, .object = made(id)};
    p.hold.fingers = props::propFingers(*props::getProp(id));
    p.tossed = ClipProp::Toss{hand, clip->userData->ways[i], middle, hypot(side[0] - middle[0], side[1] - middle[1], side[2] - middle[2]), info.duration, info.loop};
    if (p.object) out.push_back(std::move(p));
  }
  for (const Hand drawn : {Hand::L, Hand::R}) {
    const Opt<anim::HandUse>& use = info.hands[drawn];
    if (!use) continue;
    const Str* liked = preferred(use->also);
    const Str& id = liked ? *liked : use->prop;
    const props::PropDef* def = id.empty() ? nullptr : props::getProp(id);
    if (!def || std::any_of(info.tossed.begin(), info.tossed.end(), [&](const auto& x) { return x.prop == def->id || includes(x.also, def->id); })) continue;
    const bool fixed = use->grip == "fixed";
    // a thing of the world's: where the clip has it stand, the other way round with the clip (none is made where the game said the thing is its own: `Workplace`)
    // (and a thing the clip takes up from the world or leaves in it: where it stands before, or after)
    Opt<ClipPlace> place;
    if (fixed || use->from || use->to) for (const ClipPlace& w : anim::placesOf(name, told)) if (w.prop == def->id && (w.hand ? *w.hand : drawn) == drawn) { place = w; break; }
    if (fixed && !place && told) continue;
    ClipProp p{.id = def->id, .hand = mirror ? other(drawn) : drawn, .object = made(def->id)};
    if (!p.object) continue;
    p.hold.fingers = props::propFingers(*def);
    if (use->hangs || def->hangs) p.hold.hangs = true;
    p.from = use->from, p.to = use->to;
    if (place) p.stands = stood(*place), p.goes = place->goes;
    // (a thing that is drawn by the other hand: from when that hand is on it to when it lets go)
    // (and a cord the other hand has part of the way along: as long as that hand has it)
    const Opt<anim::HandUse>& pull = info.hands[other(drawn)];
    if (pull && (def->draws || std::any_of(def->cords.begin(), def->cords.end(), [](const auto& c) { return c.second.other.has_value(); })) && (pull->from || !def->draws)) p.strung = V2{orElse(pull->from, 0), orElse(pull->to, INF)};
    cordEnds(p, name, mirror);
    p.works = worked(def->id);
    borneOn(p, name, mirror);
    out.push_back(std::move(p));
  }
  // what only stands in the world, made to the measure the place gives: the trivet under a pot over an open fire (the pack's own only where nothing is to be made)
  for (const ClipPlace& place : anim::placesOf(name, told)) {
    if (place.prop.empty() || (info.hands.L && info.hands.L->prop == place.prop) || (info.hands.R && info.hands.R->prop == place.prop)) continue;
    const double k = place.body ? rig.K / 0.9632 : 1;
    PropAsked asked{.condition = opts.condition, .mirror = mirror};
    if (const Named<Str>* colors = opts.colors.find(place.prop)) asked.colors = *colors;
    if (place.made && place.made->tall) asked.tall = *place.made->tall * k;
    if (place.made && place.made->across) asked.across = *place.made->across * k;
    ClipProp p{.id = place.prop, .hand = mirror ? Hand::R : Hand::L, .object = opts.only ? made(place.prop) : prop(place.prop, asked)};
    if (!p.object) continue;
    p.hold.fingers = Fingers::open;
    p.world = true;
    p.stands = stood(place), p.goes = place.goes;
    p.works = worked(place.prop);
    cordEnds(p, name, mirror);
    out.push_back(std::move(p));
  }
  return out;
}

/** Where a place of a clip is for this body, the other way round with `s` -1: one of the body's grows with it (`ClipPlace.body`). */
V3 Flexoid::placed(const ClipPlace& place, double s) const {
  const double k = place.body ? rig.K / 0.9632 : 1;
  return {s * place.at[0] * k, place.at[1] * k, place.at[2] * k};
}

/** Where a clip has the far ends of a thing's cords, if it says so (`ClipPlace.end`). */
void Flexoid::cordEnds(ClipProp& p, const Str& name, bool mirror) const {
  const props::PropDef* def = props::getProp(p.id);
  if (!def || def->cords.empty()) return;
  if (const Opt<anim::ClipWhirl>& w = CLIP_INFO().at(name).whirl; w && def->cords.has(w->cord)) {
    p.whirl = ClipProp::Whirl{*w, mirror};
  }
  for (const ClipPlace& w : anim::placesOf(name, work.find(name)))
    if (!w.end.empty() && def->cords.has(w.end)) p.cords.push_back({.name = w.end, .at = {(mirror ? -1 : 1) * w.at[0], w.at[1], w.at[2]}, .from = w.from, .time = w.time, .holds = w.holds, .lets = w.lets, .again = w.again});
}

/** Where a clip's thing is borne on this body, if the clip has it borne (`ClipInfo.borne`): the prop's own point at the place, the other way round with the clip. */
void Flexoid::borneOn(ClipProp& p, const Str& name, bool mirror) const {
  const anim::ClipInfo& info = CLIP_INFO().at(name);
  if (!info.borne) return;
  const anim::ClipInfo::Borne& b = *info.borne;
  // (the thing the clip was drawn with, or one that is carried as it is: any the hand takes instead that has the point)
  if (b.prop != p.id && !(info.hands.L && includes(info.hands.L->also, p.id)) && !(info.hands.R && includes(info.hands.R->also, p.id))) return;
  const Opt<props::Spots> spots = props::propSpots(p.id, {.hand = handSize(rig), .body = rig.K / 0.9632});
  const V3* spot = spots ? spots->find(b.spot) : nullptr;
  if (!spot) return;
  const Quat q = turned(b.up, b.fwd);
  const double s = mirror ? -1 : 1, K = rig.K;
  const Bone bone = mirror && b.bone == RightLowerArm ? LeftLowerArm : b.bone;
  const V4 turn{q.x, s * q.y, s * q.z, q.w};
  // (what hangs is placed every frame: the place on the bone, and the thing's own point that is there)
  if (b.hangs) {
    p.borne = ClipProp::Borne{bone, {s * b.at[0] * K, b.at[1] * K, b.at[2] * K}, turn, V3{s * (*spot)[0], (*spot)[1], (*spot)[2]}};
    return;
  }
  const Vec3 at = Vec3(b.at).multiplyScalar(K).sub(Vec3(*spot).applyQuaternion(q));
  p.borne = ClipProp::Borne{.bone = bone, .position = {s * at.x, at.y, at.z}, .quaternion = turn, .hangs = {}};
}

void Flexoid::propAt(const ClipProp& p, double t) {
  if (p.strung && saidBy(p.object.get()).strung) said(p.object.get()).strung->on = within(*p.strung, t);
  if (p.strung || !p.cords.empty() || p.whirl) cordsAt(p, t);
  if (p.tossed) return tossedAt(p, t);
  putProp(p, t);
  // (its parts once it is where it is: what a hand has of it is placed in the thing's own space)
  if (!p.works.empty()) workParts(p.object.get(), p.works, t, grips, other(p.hand));
}

/** The thing itself where it is at `t`: in the hand, on the body, or stood where the clip has it. */
void Flexoid::putProp(const ClipProp& p, double t) {
  Object3D* object = p.object.get();
  if (p.borne) {
    if (object->parent != getBone(p.borne->bone)) bearProp(p);
    return;
  }
  const auto stand = [&] {
    if (has(stood, object) && object->parent) return;
    put(stood, p.object);
    standProp(p);
  };
  if (p.world) return stand();
  const bool timed = p.from || p.to, mine = holding(p.hand) == object;
  if (!p.stands || (timed && within({orElse(p.from, -INF), orElse(p.to, INF)}, t))) {
    take(stood, object);
    if (!mine) hold(object, p.hand, p.hold);
    return;
  }
  if (mine) release(p.hand);
  stand();
}

/** A thing the clip lets go of and has again: in the hand that has it, or on its way there. */
void Flexoid::tossedAt(const ClipProp& p, double t) {
  const auto& [hand, ways, middle, r, duration, loop] = *p.tossed;
  if (ways.empty()) return;
  Object3D* thing = p.object.get();
  const Tossed is = tossAt(hand, ways, t, duration, loop);
  const Opt<Hand> had = holding(Hand::L) == thing ? Opt<Hand>(Hand::L) : holding(Hand::R) == thing ? Opt<Hand>(Hand::R) : std::nullopt;
  if (!is.way) {
    if (had == Opt<Hand>(is.hand)) return;
    if (had) release(*had);
    return hold(thing, is.hand, p.hold);
  }
  if (had) release(*had);
  if (thing->parent != object.get()) object->add(p.object);
  fx::tossed(*is.way, is.u, middle, r, thing->position, thing->quaternion);
  thing->scale.set(1, 1, 1);
}

/** The cords of a clip's thing, `t` seconds into it: in the other hand while that has them, their ends fast where the clip has them, or thrown there when it is time. */
void Flexoid::cordsAt(const ClipProp& p, double t) {
  if (p.strung) for (Cord* c : cordsOf(p.object.get())) if (c->def.other)
    c->other = within(*p.strung, t) || std::any_of(p.cords.begin(), p.cords.end(), [&](const auto& e) { return e.name == c->name && e.again && within(*e.again, t); });
  if (p.whirl) {
    const anim::Whirled w = anim::whirlAt(*p.whirl, t);
    object->updateWorldMatrix(true, false);
    if (Cord* cord = cordOf(p.object.get(), p.whirl->cord)) cord->swing(w.much ? Opt<Vec3>(Vec3((p.whirl->mirrored ? -1 : 1) * w.way[0], w.way[1], w.way[2]).transformDirection(object->matrixWorld)) : std::nullopt, w.much);
  }
  if (p.cords.empty()) return;
  std::erase_if(told, [](const Told& t) { return t.object.expired(); });
  auto had = std::find_if(told.begin(), told.end(), [&](const Told& t) { return t.object.lock() == p.object; });
  if (had == told.end()) had = told.insert(told.end(), Told{p.object, {}});
  for (const ClipProp::End& e : p.cords) {
    Cord* cord = cordOf(p.object.get(), e.name);
    const bool now = t >= orElse(e.from, -INF);
    if (!cord || now == includes(had->ends, e.name)) continue;
    if (now) had->ends.push_back(e.name);
    else std::erase(had->ends, e.name);
    if (!now) cord->back();
    else if (e.lets) cord->loose();
    // (what is fast somewhere goes on being where that is seen from the character: it leads the beast with it)
    else if (!e.from) cord->tie(object.get(), Vec3(e.at));
    else cord->fly(object->localToWorld(Vec3(e.at)), {.time = orElse(e.time, 0), .holds = e.holds});
  }
}

void Flexoid::bearProp(const ClipProp& p) {
  if (!p.borne) return;
  p.object->position.fromArray(p.borne->position);
  p.object->quaternion.fromArray(p.borne->quaternion);
  p.object->scale.set(1, 1, 1);
  getBone(p.borne->bone)->add(p.object);
  if (!cordsOf(p.object.get()).empty()) put(roped, p.object);
  if (p.borne->hangs) {
    std::erase_if(hung, [&](const Hanging& h) { return h.object.lock() == p.object; });
    hung.push_back({p.object, *p.borne});
    settleHung();
  }
}

List<Object3D*> Flexoid::corded() {
  List<Object3D*> all = Figure::corded();
  std::erase_if(roped, [](const auto& w) { const auto o = w.lock(); return !o || !o->parent; });
  for (const auto& w : roped) {
    Object3D* o = w.lock().get();
    if (o != holding(Hand::L) && o != holding(Hand::R)) all.push_back(o);
  }
  return all;
}

void Flexoid::settleWorn() {
  if (!hung.empty()) settleHung();
}
/** What hangs from a bone it is borne on, by its hoop: plumb under its place there, whatever the bone has just done. One that has been taken off the bone is let go of. */
void Flexoid::settleHung() {
  std::erase_if(hung, [&](const Hanging& h) { const auto o = h.object.lock(); return !o || o->parent != getBone(h.borne.bone); });
  for (const Hanging& h : hung) hangPlumb(h.object.lock().get(), Quat().fromArray(h.borne.quaternion), h.borne.position, h.borne.hangs);
}

void Flexoid::standProp(const ClipProp& p) {
  Object3D* parent = object->parent;
  if (!p.stands || (!parent && !p.goes)) return;
  object->updateMatrix();
  p.object->position.fromArray(p.stands->position);
  p.object->quaternion.fromArray(p.stands->quaternion);
  p.object->scale.set(1, 1, 1);
  // (what goes with the character is the character's own)
  if (p.goes) {
    object->add(p.object);
    return;
  }
  p.object->updateMatrix();
  p.object->applyMatrix4(object->matrix);
  parent->add(p.object);
  if (!cordsOf(p.object.get()).empty()) put(roped, p.object);
}

}  // namespace fx
