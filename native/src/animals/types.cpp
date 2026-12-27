#include "types.h"

#include "kit.h"

namespace fx::animals {

const List<AnimalGroup>& ANIMAL_GROUPS() {
  static const List<AnimalGroup> all{"pets", "farm", "forest", "savanna", "jungle", "cold", "water", "air", "small", "old", "tales"};
  return all;
}
const Named<Str>& ANIMAL_GROUP_LABELS() {
  static const Named<Str> all{{"pets", "At home"}, {"farm", "On the farm"}, {"forest", "Woods and hills"}, {"savanna", "Savanna and desert"}, {"jungle", "Jungle and swamp"}, {"cold", "Ice and snow"}, {"water", "In the water"}, {"air", "In the air"}, {"small", "Small things"}, {"old", "Long ago"}, {"tales", "Out of stories"}};
  return all;
}
const List<WearSlot>& WEAR_SLOTS() {
  static const List<WearSlot> all{"head", "face", "neck", "body", "back", "feet", "tail"};
  return all;
}
const Named<Str>& WEAR_SLOT_LABELS() {
  static const Named<Str> all{{"head", "Head"}, {"face", "Face"}, {"neck", "Neck"}, {"body", "Body"}, {"back", "Back"}, {"feet", "Feet"}, {"tail", "Tail"}};
  return all;
}
const List<ClipKind>& CLIP_KINDS() {
  static const List<ClipKind> all{"stand", "move", "rest", "eat", "voice", "feel", "fight", "tricks", "air", "water"};
  return all;
}
const Named<Str>& CLIP_KIND_LABELS() {
  static const Named<Str> all{{"stand", "Standing about"}, {"move", "Getting about"}, {"rest", "Rest"}, {"eat", "Food and drink"}, {"voice", "Voice"}, {"feel", "Feelings"}, {"fight", "Hunt and fight"}, {"tricks", "Its own ways"}, {"air", "In the air"}, {"water", "In the water"}};
  return all;
}

Manner Manner::with(const Manner& o) const {
  Manner m = *this;
  const auto over = [](auto& own, const auto& other) { if (other) own = other; };
  over(m.neck, o.neck), over(m.head, o.head), over(m.tail, o.tail), over(m.tailRun, o.tailRun), over(m.curl, o.curl), over(m.wag, o.wag), over(m.wagRate, o.wagRate);
  over(m.graze, o.graze), over(m.bow, o.bow), over(m.bend, o.bend), over(m.low, o.low), over(m.tempo, o.tempo);
  return m;
}
AnimalClip AnimalClip::with(const ClipMore& o) const {
  AnimalClip c = *this;
  if (o.label) c.label = *o.label;
  if (o.kind) c.kind = *o.kind;
  if (o.length) c.length = *o.length;
  if (o.strides) c.strides = o.strides;
  if (o.loop) c.loop = *o.loop;
  if (o.fn) c.fn = o.fn;
  if (o.tempo) c.tempo = *o.tempo;
  if (o.speed) c.speed = o.speed;
  if (!o.speedOf.empty()) c.speedOf = o.speedOf;
  if (o.heading) c.heading = o.heading;
  if (o.travels) c.travels = o.travels;
  if (!o.like.empty()) c.like = o.like;
  if (!o.into.empty()) c.into = o.into;
  if (!o.from.empty()) c.from = o.from;
  if (o.blow) c.blow = o.blow;
  if (!o.marks.empty()) c.marks = o.marks;
  return c;
}
AnimalClip clipOf(const Str& label, const ClipKind& kind, const ClipLength& length, bool loop, ClipFn fn, const ClipMore& more) {
  return AnimalClip{.label = label, .kind = kind, .length = length, .loop = loop, .fn = std::move(fn)}.with(more);
}

namespace {
/** What has been registered, in the order it came; each stays where it is, also one that another of its name has taken the place of: an animal may be made of it. */
template <class T> struct Register {
  List<std::shared_ptr<T>> all, before;
  std::unordered_map<Str, size_t> of;
  T& put(T d) {
    const auto [it, first] = of.try_emplace(d.id, all.size());
    if (first) all.emplace_back(); else before.push_back(all[it->second]);
    return *(all[it->second] = std::make_shared<T>(std::move(d)));
  }
  T* find(std::string_view id) const { const auto it = of.find(Str(id)); return it == of.end() ? nullptr : all[it->second].get(); }
};
Register<SpeciesDef>& species() { static Register<SpeciesDef> all; return all; }
Register<WearDef>& wear() { static Register<WearDef> all; return all; }
}  // namespace

const SpeciesDef& registerSpecies(SpeciesDef d) {
  for (WearDef w : d.wear) {
    if (w.for_.empty()) w.for_ = {d.id};
    registerWear(std::move(w));
  }
  return species().put(std::move(d));
}
void registerWear(WearDef d) { wear().put(std::move(d)); }
void registerWear(List<WearDef> ds) { for (WearDef& d : ds) wear().put(std::move(d)); }
const SpeciesDef& getSpecies(std::string_view id) {
  if (const SpeciesDef* d = species().find(id)) return *d;
  throw Refused("no such animal: " + Str(id) + " (there are " + join(mapped(species().all, [](const auto& s) { return s->id; }), ", ") + ")");
}
List<const SpeciesDef*> listSpecies() { return mapped(species().all, [](const auto& s) -> const SpeciesDef* { return s.get(); }); }
const WearDef& getWear(std::string_view id) {
  if (const WearDef* d = wear().find(id)) return *d;
  throw Refused("no such thing for an animal to wear: " + Str(id));
}
List<const WearDef*> wearFor(std::string_view of) {
  const SpeciesDef& s = getSpecies(of);
  List<const WearDef*> out;
  for (const auto& w : wear().all) if (!includes(s.bare, w->slot) && (w->for_.empty() || includes(w->for_, s.id) || includes(w->for_, s.plan)) && !(includes(w->not_, s.id) || includes(w->not_, s.plan))) out.push_back(w.get());
  return out;
}

}  // namespace fx::animals
