// What the definitions say, field by field: every kind of animal, what animals wear, the clips of each plan, every garment,
// preset, thing and clip. Node's half, line for line the same, is native/test/definitions.ts: there it says what counts as
// the same (a field that is not there and one that is empty or as it usually is). It goes through whatever a definition has;
// here each field is written down, so a new one belongs here too.
//   python native/port.py check definitions --match '^species ' --as NAME --jobs 2      (`dump`: and what both have there)
#include "../anim/clips.h"
#include "../animals/clips/index.h"
#include "../animals/types.h"
#include "../handling.h"
#include "../hold.h"
#include "../parts/everyday.h"
#include "../presets.h"
#include "../props/index.h"
#include "notes.h"

namespace fx::test {

namespace {
template <class T> concept Plain = std::is_arithmetic_v<T> || std::is_same_v<T, Hand> || std::is_same_v<T, Bone> || std::is_convertible_v<const T&, std::string_view>;
template <class T> concept Perhaps = requires(const T& v) { v.has_value(); };
template <class T> concept ByName = requires(const T& v) { v.begin()->first; v.begin()->second; };
template <class T> concept Row = !Plain<T> && !ByName<T> && requires(const T& v) { v.begin(); v.size(); };
template <class T> using Each = std::decay_t<decltype(*std::declval<const T&>().begin())>;

/** A word, a number, or a row of them. */
template <class T> Str worded(const T& v) {
  if constexpr (std::is_same_v<T, bool>) return v ? "true" : "false";
  else if constexpr (std::is_arithmetic_v<T>) return text(static_cast<double>(v));
  else if constexpr (std::is_same_v<T, Hand>) return letter(v);
  else if constexpr (std::is_same_v<T, Bone>) return Str(boneName(v));
  else if constexpr (Plain<T>) return Str(std::string_view(v));
  else {
    List<Str> all;
    for (const auto& x : v) all.push_back(worded(x));
    return join(all);
  }
}

using animals::OwnClips;

/** The fields of a definition, each with the lines that tell it. */
class Told {
  std::map<Str, List<Str>> of;

 public:
  void put(const Str& at, const Str& what) { of[at.substr(0, at.find('.'))].push_back(at + " " + what); }
  /** A field at its place, unless it is empty. */
  template <class T> void is(const Str& at, const T& v) {
    if constexpr (std::is_same_v<T, bool>) { if (v) put(at, "true"); }
    else if constexpr (Plain<T>) { if (const Str word = worded(v); !word.empty()) put(at, word); }
    else if constexpr (Perhaps<T>) {
      using Of = std::decay_t<decltype(*v)>;
      if (!v) return;
      // (a list that may also not be there says something when it is empty)
      if constexpr (Row<Of>) if constexpr (Plain<Each<Of>>) { if (v->empty()) return put(at, "[]"); }
      is(at, *v);
    } else if constexpr (ByName<T>) {
      List<Str> names;
      for (const auto& [k, x] : v) names.push_back(k);
      // (the order of an animal's clips is told by `has`)
      if constexpr (!std::is_same_v<T, OwnClips>) if (!names.empty()) put(at, "{" + join(names) + "}");
      for (const auto& [k, x] : v) {
        if constexpr (Perhaps<std::decay_t<decltype(x)>>) if (!x) { put(at + "." + k, "none"); continue; }
        is(at + "." + k, x);
      }
    } else if constexpr (Row<T>) {
      if constexpr (Plain<Each<T>>) { if (v.size()) put(at, worded(v)); }
      else { size_t i = 0; for (const auto& x : v) is(at + "." + std::to_string(i++), x); }
    } else tell(*this, at, v);
  }
  /** The same where what it usually is goes without saying. */
  template <class T, class U> void is(const Str& at, const T& v, const U& usual) {
    if constexpr (Perhaps<T>) { if (v) is(at, *v, usual); }
    else if (const Str word = worded(v); word != worded(usual)) put(at, word);
  }
  void to(Notes& notes) { for (auto& [key, lines] : of) std::sort(lines.begin(), lines.end()), notes.say(key, lines); }
};
/** The fields of what is at a place (none: of the definition itself), one after another. */
struct In {
  Told& t;
  Str at;
  template <class... T> const In& operator()(const char* name, const T&... v) const { return t.is(at.empty() ? Str(name) : at + "." + name, v...), *this; }
};
Job told(const Str& name, Fn<void(Told&)> all) { return job(name, [=](Notes& to) { Told t; all(t), t.to(to); }); }

// ---- animals ---------------------------------------------------------------------------------------------------------------
using namespace animals;
void tell(Told& t, const Str& at, const SliderDef& s) { In{t, at}("label", s.label)("min", s.min)("max", s.max)("def", s.def, 1); }
void tell(Told& t, const Str& at, const OptionDef& o) { In{t, at}("label", o.label)("values", o.values); }
void tell(Told& t, const Str& at, const ChannelLook& c) { In{t, at}("kind", c.kind, "cloth")("color", c.color)("opacity", c.opacity, 1)("ink", c.ink, true); }
void tell(Told& t, const Str& at, const WearPick& w) { In{t, at}("id", w.id)("colors", w.colors); }
void tell(Told& t, const Str& at, const Manner& m) {
  In{t, at}("neck", m.neck)("head", m.head)("tail", m.tail)("tailRun", m.tailRun)("curl", m.curl)("wag", m.wag)("wagRate", m.wagRate)("graze", m.graze)("bow", m.bow)("bend", m.bend)("low", m.low)("tempo", m.tempo);
}
void tell(Told& t, const Str& at, const Gait& g) {
  const In in{t, at};
  const auto two = [&](const char* name, const Two& v) { if (v) in(name, V2{v[0], v[1]}); };
  const auto beat = [&](const char* name, const Gait::Beat& b) { if (b) In{t, at + "." + name}("much", b.much)("times", b.times)("at", b.at); };
  const auto once = [&](const char* name, const Gait::Once& o) { if (o) In{t, at + "." + name}("much", o.much)("at", o.at); };
  in("time", g.time, 0)("stride", g.stride, 0)("down", g.down, 0)("beats", g.beats);
  two("lift", g.lift), two("ahead", g.ahead), two("flex", g.flex);
  in("curl", g.curl)("tip", g.tip)("out", g.out)("carry", g.carry)("sway", g.sway)("roll", g.roll)("bend", g.bend);
  beat("bob", g.bob), beat("nod", g.nod), once("pitch", g.pitch), once("arch", g.arch);
}
void tell(Told& t, const Str& at, const AnimalBlow& b) { In{t, at}("at", b.at)("bone", b.bone)("by", b.by)("free", b.free)("reach", b.reach)("arc", b.arc)("to", b.to)("weight", b.weight); }
void tell(Told& t, const Str& at, const AnimalClip& c) {
  In{t, at}("label", c.label)("kind", c.kind)("length", c.length.isGait() ? c.length.gait : text(c.length.seconds))("strides", c.strides, 0)("like", c.like)("loop", c.loop)("tempo", c.tempo, true)("speed", c.speed)("speed", c.speedOf)("heading", c.heading)("travels", c.travels)("into", c.into)("from", c.from)("blow", c.blow)("marks", c.marks);
}
void tell(Told& t, const Str& at, const BreedDef& b) {
  In{t, at}("label", b.label)("about", b.about)("size", b.size, 1)("body", b.body)("options", b.options)("pattern", b.pattern)("colors", b.colors)("manner", b.manner)("clips", b.clips)("gaits", b.gaits)("wear", b.wear);
}
/** (whom a species' own is for is told by the wear's own line: here each kind has added itself to a copy) */
void tell(Told& t, const Str& at, const WearDef& w) {
  if (at.empty()) t.is("for", w.for_);
  In{t, at}("id", w.id)("label", w.label)("about", w.about)("slot", w.slot)("channels", w.channels)("not", w.not_)("shapedBy", w.shapedBy);
}
void tell(Told& t, const Str& at, const FurLook& f) { In{t, at}("len", f.len, 0.055)("gap", f.gap, 0.013)("much", f.much, 0.34)("dark", f.dark, 0.4)("light", f.light, 0.2); }
void tell(Told& t, const Str& at, const SpeciesDef& s) {
  // (its clips over those of its plan: some say those once more, which makes no difference)
  OwnClips clips;
  if (const Clips* plan = CLIP_PLANS().find(s.plan)) for (const auto& [name, clip] : *plan) clips[name] = clip;
  clips.take(s.clips);
  In{t, at}("id", s.id)("label", s.label)("about", s.about)("group", s.group)("plan", s.plan)("scale", s.scale)("sliders", s.sliders)("options", s.options)("patterns", s.patterns)
    ("colors", s.colors)("breeds", s.breeds)("jawOpen", s.jawOpen, 0)("lidShut", s.lidShut, 78)("fur", s.fur)("channels", s.channels)("manner", s.manner)
    ("breaks.hurt", s.breaks.hurt)("breaks.badly", s.breaks.badly)("gaits", s.gaits)("clips", clips)("wear", s.wear)("bare", s.bare)("under.body", s.under.body)("under.options", s.under.options)("shapedBy", s.shapedBy);
  if (!s.fur) t.put("fur", "none");
  // which clips each breed has in the end
  for (const auto& [name, breed] : s.breeds) {
    OwnClips has = clips;
    has.take(breed.clips);
    List<Str> names;
    for (const auto& [k, clip] : has) if (clip) names.push_back(k);
    t.is("has." + name, names);
  }
}

// ---- garments and things ---------------------------------------------------------------------------------------------------
using namespace parts;
void tell(Told& t, const Str& at, const Filed& f) { In{t, at}("eras", f.eras)("cultures", f.cultures)("genres", f.genres)("also", f.also); }
void tell(Told& t, const Str& at, const ChannelDef& c) { In{t, at}("label", c.label)("color", c.color)("kind", c.kind, "cloth")("opacity", c.opacity, 1)("ink", c.ink, true); }
void tell(Told& t, const Str& at, const PartVariant& v) { In{t, at}("label", v.label)("tags", v.tags)("from", v.from); }
void tell(Told& t, const Str& at, const PartShape& s) { In{t, at}("label", s.label)("min", s.min)("max", s.max)("base", s.base)("about", s.about); }
void tell(Told& t, const Str& at, const HatDef& h) { t.put(at, "there"), In{t, at}("line", h.line)("hair", h.hair, "tuck")("hidesEars", h.hidesEars)("low", h.low)("band", h.band); }
void tell(Told& t, const Str& at, const PartDef& p) {
  tell(t, at, p.filed);
  In{t, at}("id", p.id)("slot", p.slot)("label", p.label)("about", p.about)("walks", p.walks)("frame", p.frame)("keeps", p.keeps)("tags", p.tags)
    ("variants", p.variants)("shape", p.shape)("channels", p.channels)("hat", p.hat)("themes", p.themes)("shaped", p.shaped);
}

void tell(Told& t, const Str& at, const props::PropDraws& d) { In{t, at}("reach", d.reach)("nock", d.nock)("with", d.with); }
void tell(Told& t, const Str& at, const props::PropMove::InHand& h) { In{t, at}("at", h.at)("up", h.up)("fwd", h.fwd); }
void tell(Told& t, const Str& at, const props::PropMove& m) { In{t, at}("about", m.about)("at", m.at)("slide", m.slide)("turn", m.turn)("loose", m.loose)("hand", m.hand)("bends", bool(m.shift)); }
void tell(Told& t, const Str& at, const props::PropCord::Opens& o) { t.put(at, "there"), In{t, at}("part", o.part)("from", o.from, 2)("thrown", o.thrown)("rate", o.rate, 9)("level", o.level)("holds", o.holds, 1); }
void tell(Told& t, const Str& at, const props::PropCord& c) {
  List<V3> rest;
  if (c.rest) for (const double u : {0.0, 0.5, 1.0}) rest.push_back(c.rest(u));
  In{t, at}("about", c.about)("at", c.at)("out", c.out, V3{0, 0, 1})("length", c.length)("thick", c.thick)("points", c.points)("taper", c.taper, 1)("weight", c.weight, 0)("stiff", c.stiff, 0)("drag", c.drag, 0.35)
    ("tip", c.tip, 0)("tipThick", c.tipThick, 0)("runs", c.runs)("other", c.other)("idle", c.idle)("opens", c.opens)("rest", rest);
}
void tell(Told& t, const Str& at, const Grasp& g) {
  In{t, at}("hand", g.hand())("round", g.round());
  if (const SpotGrasp* s = g.spot()) In{t, at}("thumb", s->thumb)("fingers", s->fingers)("palm", s->palm)("flat", s->flat);
  if (const HandleGrasp* h = g.handle()) In{t, at}("handle", h->handle)("along", h->along, V3{0, 1, 0})("front", h->front, V3{0, 0, 1})("thick", h->thick, 0.03)("either", h->either)("arc", h->arc, 180);
}
void tell(Told& t, const Str& at, const Handling::Box& b) { In{t, at}("at", b.at)("size", b.size); }
void tell(Told& t, const Str& at, const Handling::Lie& l) { In{t, at}("base", l.base)("up", l.up); }
void tell(Told& t, const Str& at, const Handling::Seat& s) { In{t, at}("at", s.at)("turn", s.turn, 0)("tuck", s.tuck, 0); }
void tell(Told& t, const Str& at, const Handling& h) {
  In{t, at}("grasps", h.grasps)("mouth", h.mouth)("tip", h.tip)("base", h.base)("up", h.up)("level", h.level)("weight", h.weight)("mass", h.mass)("box", h.box)("lies", h.lies)("spots", h.spots)("seats", h.seats)("hangs", h.hangs);
}
void tell(Told& t, const Str& at, const props::PropDef& p) {
  tell(t, at, p.filed);
  In{t, at}("id", p.id)("label", p.label)("about", p.about)("kind", p.kind)("ages", p.ages)("channels", p.channels)("grip", p.grip)("pinch", p.pinch)
    ("wide", p.wide)("hangs", p.hangs)("tall", p.tall)("draws", p.draws)("moves", p.moves)("cords", p.cords);
  if (p.thick) t.is("thick", std::array{p.thick->x0, p.thick->x1, p.thick->z0, p.thick->z1});
  // (where it only gives points, what a function gives)
  if (p.spots) t.is("spots", p.spots({.hand = 1, .body = 1})), t.is("spotsSmall", p.spots({.hand = 0.8, .body = 0.7}));
  if (const auto how = handlingOf(props::makeProp(p.id).get())) t.is("handling", *how);
}
Job preset(const Str& name) {
  return told("preset " + name, [=](Told& t) {
    t.is("config", ordered(jsonOf(PRESETS().at(name))));
    if (const EverydayPreset* day = EVERYDAY_PRESETS().find(name)) In{t, ""}("theme", day->theme)("walk", day->walk)("about", day->about);
    for (const PresetGroup& g : PRESET_GROUPS()) if (includes(g.names, name)) { In{t, ""}("world", g.world)("age", g.theme)("group", g.label)("everyday", includes(g.everyday, name)); break; }
  });
}

// ---- clips -----------------------------------------------------------------------------------------------------------------
void tell(Told& t, const Str& at, const anim::HandUse& h) { In{t, at}("thing", h.thing)("grip", h.grip)("from", h.from)("to", h.to)("mouth", h.mouth)("prop", h.prop)("also", h.also)("hangs", h.hangs); }
void tell(Told& t, const Str& at, const anim::SeatInfo& s) { In{t, at}("on", s.on)("thing", s.thing)("wheel", s.wheel)("desk", s.desk); }
void tell(Told& t, const Str& at, const anim::ClipPlace::Made& m) { t.put(at, "there"), In{t, at}("tall", m.tall)("across", m.across); }
void tell(Told& t, const Str& at, const anim::ClipPlace& p) {
  In{t, at}("thing", p.thing)("at", p.at)("prop", p.prop)("up", p.up)("fwd", p.fwd)("end", p.end)("from", p.from)("time", p.time)("holds", p.holds)("lets", p.lets)("again", p.again)("made", p.made)("body", p.body)("hand", p.hand)("goes", p.goes);
}
void tell(Told& t, const Str& at, const anim::ClipWhirl& w) { In{t, at}("cord", w.cord)("from", w.from)("to", w.to)("turns", w.turns)("round", w.round)("leaves", w.leaves); }
void tell(Told& t, const Str& at, const anim::Workplace& w) { t.put(at, "there"), In{t, at}("height", w.height)("deep", w.deep)("across", w.across)("handle", w.handle)("ahead", w.ahead)("fire", w.fire)("gun", w.gun); }
void tell(Told& t, const Str& at, const anim::GunWork& w) { In{t, at}("prop", w.prop)("hand", w.hand)("part", w.part)("keys", w.keys)("held", w.held)("gone", w.gone); }
void tell(Told& t, const Str& at, const anim::ClipToss::Flight& f) { In{t, at}("from", f.from)("to", f.to)("into", f.into)("bounce", f.bounce)("spin", f.spin, 0); }
void tell(Told& t, const Str& at, const anim::ClipToss& c) { In{t, at}("prop", c.prop)("also", c.also)("hand", c.hand)("ways", c.ways); }
void tell(Told& t, const Str& at, const anim::ClipInfo::Borne& b) { In{t, at}("prop", b.prop)("bone", b.bone)("spot", b.spot)("at", b.at)("up", b.up)("fwd", b.fwd)("hangs", b.hangs); }
void tell(Told& t, const Str& at, const anim::ClipMark& m) { In{t, at}("t", m.t)("kind", m.kind)("bone", m.bone); }
void tell(Told& t, const Str& at, const anim::ClipTakes& o) { In{t, at}("height", o.height)("ahead", o.ahead); }
void tell(Told& t, const Str& at, const anim::BlowInfo& o) { In{t, at}("free", o.free)("reach", o.reach)("arc", o.arc)("by", o.by); }
void tell(Told& t, const Str& at, const anim::ClipOther& o) { In{t, at}("clip", o.clip)("left", o.left)("ahead", o.ahead)("yaw", o.yaw); }
void tell(Told& t, const Str& at, const ClipCarry& c) { In{t, at}("hand", c.hand)("points", c.points)("holds", c.holds)("both", c.both); }
void tell(Told& t, const Str& at, const FaceKey& k) { In{t, at}("t", k.t)("face", k.face)("amount", k.amount)("look", k.look)("dart", k.dart)("talk", k.talk)("blink", k.blink)("ease", k.ease); }
void tell(Told& t, const Str& at, const FaceTrack& f) { In{t, at}("keys", f.keys)("rounds", f.rounds); }
void tell(Told& t, const Str& at, const anim::ClipInfo& c) {
  const auto& [left, right, leftFirst] = c.hands;
  if (left && right && !left->prop.empty() && !right->prop.empty() && left->prop != right->prop) t.is("first", leftFirst ? "L" : "R");
  In{t, at}("label", c.label)("group", c.group)("duration", c.duration)("loop", c.loop)("holds", c.holds)("speed", c.speed)("heading", c.heading)("travels", c.travels)("turn", c.turn)("ends", c.ends)("loops", c.loops)("takes", c.takes)("blow", c.blow)("with", c.with)("hands.L", left)("hands.R", right)
    ("seat", c.seat)("world", c.world)("whirl", c.whirl)("tossed", c.tossed)("work", c.work)("borne", c.borne)("sized", c.sized)("toEye", c.toEye)("gesture", c.gesture)("squares", c.squares)("marks", c.marks)("carry", c.carry)
    ("from", c.from)("into", c.into)("paced", c.paced)("fine", c.fine)("mirrored", c.mirrored)("armed", c.armed)("works", c.works)("face", c.face)("body", c.body);
}

void tell(Told& t, const Str& at, const World& w) { In{t, at}("label", w.label)("eras", w.eras)("cultures", w.cultures)("genres", w.genres); }
void words(Told& t) {
  const auto all = [&](const Str& key, const auto& words) { for (const auto& [id, w] : words) t.is(key + "." + Str(id), w); };
  all("animalGroups", ANIMAL_GROUP_LABELS()), all("wearSlots", WEAR_SLOT_LABELS()), all("clipKinds", CLIP_KIND_LABELS()), all("eras", ERA_LABELS.all), all("eraAbout", ERA_ABOUT.all), all("cultures", CULTURE_LABELS.all);
  all("cultureAbout", CULTURE_ABOUT.all), all("genres", GENRE_LABELS.all), all("genreAbout", GENRE_ABOUT.all), all("themes", THEME_LABELS.all), all("walks", WALK_LABELS.all), all("walkAbout", WALK_ABOUT.all), all("slots", SLOT_LABELS.all), all("slotAbout", SLOT_ABOUT.all);
  t.put("propKinds", worded(List<std::string_view>(std::begin(props::PROP_KINDS), std::end(props::PROP_KINDS))));
}
/** A definition by itself, which stays where it is. */
template <class T> Job of(const Str& name, const T* def) { return told(name, [=](Told& t) { tell(t, "", *def); }); }
}  // namespace

List<Job> area_definitions() {
  List<Job> out{told("words", words)};
  out.push_back(told("worlds", [](Told& t) { for (const auto& [id, w] : WORLDS()) t.is(id, w); }));
  out.push_back(told("gaits", [](Told& t) { for (const auto& [k, g] : GAITS()) t.is(k, g); }));
  std::map<Str, const Clips*> plans;
  for (const auto& [plan, clips] : CLIP_PLANS()) plans[plan] = &clips;
  for (const auto& [plan, clips] : plans) out.push_back(told("plan " + plan, [clips = clips](Told& t) {
    List<Str> names;
    for (const auto& [k, c] : *clips) names.push_back(k), t.is(k, c);
    t.is("names", names);
  }));
  List<const WearDef*> wears;
  for (const SpeciesDef* s : listSpecies()) {
    out.push_back(of("species " + s->id, s));
    for (const WearDef* w : wearFor(s->id)) if (!includes(wears, w)) wears.push_back(w);
  }
  for (const WearDef* w : wears) out.push_back(of("wear " + w->id, w));
  for (const std::string_view slot : SLOTS) for (const PartDef* p : listParts(slot)) out.push_back(of("part " + Str(slot) + " " + p->id, p));
  for (const auto& p : PRESETS()) out.push_back(preset(p.first));
  for (const props::PropDef& p : props::DEFS().all) out.push_back(of("prop " + p.id, &p));
  for (const auto& [n, info] : anim::CLIP_INFO()) out.push_back(of("clip " + n, &info));
  return out;
}

}  // namespace fx::test
