// What the other areas do not have of a garment and of a prop: worn, ragged and torn, in every variant, with each slider at both
// ends, on other bodies, with a limb missing, over and under other clothes and at the levels a game draws. Node's half, line for
// line the same and with the reasons, is native/test/deep.ts.
//   python native/port.py check deep --match '^top jacket ' --leaves parts/tops --as NAME --jobs 2
#include "../Flexoid.h"
#include "../game/data.h"
#include "../parts/types.h"
#include "../props/index.h"
#include "../three/scene.h"
#include "../userdata.h"
#include "areas.h"

namespace fx::test {

namespace {
using parts::PartDef;
using Hashes = List<std::pair<Str, Str>>;

// ---- garments -------------------------------------------------------------------------------------------------------------
using Worn = Named<PartChoice>;
struct Case { Str name; FlexoidConfig config; };

/** What a garment is tried with: a few outfits a slot, of the first files' clothes alone. The last is worn ragged, all of it. */
const Named<Worn>& outfits(std::string_view slot) {
  static const Named<Named<Worn>> OUTFITS{
    {"hair", {{"cap", {{"hat", "cap"}, {"top", "coat"}, {"neck", "scarf"}}}, {"hood", {{"cape", "hooded"}, {"top", "tee"}}}, {"plate", {{"top", "plate"}, {"cape", "classic"}}}}},
    {"beard", {{"scarf", {{"top", "coat"}, {"neck", "scarf"}}}, {"hood", {{"cape", "hooded"}, {"top", "robe"}}}, {"plate", {{"top", "plate"}, {"hat", "knight"}}}}},
    {"hat", {{"long", {{"hair", "long"}, {"top", "coat"}, {"neck", "scarf"}}}, {"hood", {{"hair", "bun"}, {"cape", "hooded"}, {"top", "tee"}}}, {"afro", {{"hair", "afro"}, {"beard", "full"}, {"top", "plate"}}}}},
    {"glasses", {{"cap", {{"hat", "cap"}, {"hair", "long"}}}, {"hood", {{"hair", "bob"}, {"cape", "hooded"}, {"neck", "scarf"}}}, {"knight", {{"hat", "knight"}}}}},
    {"top", {{"hood", {{"cape", "hooded"}, {"neck", "scarf"}, {"bottom", "jeans"}, {"belt", "utility"}}}, {"skirt", {{"bottom", "longskirt"}, {"harness", "bandolier"}, {"boots", "tall"}}}, {"cargo", {{"bottom", "cargo"}, {"cape", "classic"}, {"back", "backpack"}, {"hair", "long"}}}}},
    {"bottom", {{"coat", {{"top", "coat"}, {"boots", "tall"}, {"belt", "utility"}}}, {"hood", {{"top", "tunic"}, {"cape", "hooded"}, {"neck", "scarf"}, {"boots", "sneakers"}}}, {"plate", {{"top", "plate"}, {"legs", "wraps"}, {"boots", "combat"}}}}},
    {"boots", {{"cargo", {{"bottom", "cargo"}, {"top", "coat"}}}, {"skirt", {{"bottom", "longskirt"}, {"top", "tee"}}}, {"jeans", {{"bottom", "jeans"}, {"legs", "shinguards"}}}}},
    {"gloves", {{"coat", {{"top", "coat"}}}, {"plate", {{"top", "plate"}, {"arms", "bracer"}}}, {"longsleeve", {{"top", "longsleeve"}, {"arms", "wraps"}}}}},
    {"cape", {{"coat", {{"top", "coat"}, {"neck", "scarf"}, {"belt", "utility"}}}, {"plate", {{"top", "plate"}, {"back", "backpack"}, {"hair", "long"}}}, {"dress", {{"top", "dress"}, {"harness", "bandolier"}}}}},
    {"neck", {{"hood", {{"top", "coat"}, {"cape", "hooded"}}}, {"plate", {{"top", "plate"}, {"hair", "long"}}}, {"hoodie", {{"top", "hoodie"}, {"harness", "straps"}}}}},
    {"back", {{"coat", {{"top", "coat"}, {"cape", "classic"}}}, {"hood", {{"top", "plate"}, {"cape", "hooded"}, {"neck", "scarf"}}}, {"robe", {{"top", "robe"}, {"harness", "bandolier"}}}}},
    {"belt", {{"coat", {{"top", "coat"}, {"bottom", "cargo"}}}, {"robe", {{"top", "robe"}, {"cape", "classic"}}}, {"skirt", {{"top", "tee"}, {"bottom", "skirt"}, {"harness", "bandolier"}}}}},
    {"harness", {{"coat", {{"top", "coat"}, {"neck", "scarf"}}}, {"plate", {{"top", "plate"}, {"cape", "classic"}}}, {"dress", {{"top", "dress"}, {"belt", "utility"}}}}},
    {"arms", {{"coat", {{"top", "coat"}}}, {"plate", {{"top", "plate"}}}, {"longsleeve", {{"top", "longsleeve"}}}}},
    {"legs", {{"cargo", {{"bottom", "cargo"}, {"boots", "tall"}}}, {"robe", {{"top", "robe"}}}, {"jeans", {{"bottom", "jeans"}, {"boots", "sneakers"}, {"top", "coat"}}}}},
    {"mask", {{"hood", {{"cape", "hooded"}, {"neck", "scarf"}, {"top", "coat"}}}, {"cap", {{"hat", "cap"}, {"hair", "long"}}}, {"beard", {{"beard", "long"}, {"hair", "bun"}}}}},
    {"shoulders", {{"coat", {{"top", "coat"}, {"neck", "scarf"}}}, {"plate", {{"top", "plate"}, {"cape", "classic"}}}, {"tunic", {{"top", "tunic"}, {"harness", "bandolier"}}}}},
    {"hip", {{"coat", {{"top", "coat"}, {"belt", "utility"}, {"bottom", "jeans"}}}, {"plate", {{"top", "plate"}, {"bottom", "plate"}}}, {"robe", {{"top", "robe"}, {"cape", "classic"}}}}},
    {"wear", {{"coat", {{"top", "coat"}, {"bottom", "cargo"}}}, {"tee", {{"top", "tee"}, {"bottom", "shorts"}}}, {"dress", {{"top", "dress"}, {"hat", "cap"}, {"boots", "tall"}}}}},
    {"falseleg", {{"cargo", {{"bottom", "cargo"}, {"boots", "tall"}}}, {"skirt", {{"bottom", "longskirt"}, {"boots", "sneakers"}}}, {"coat", {{"top", "coat"}, {"bottom", "jeans"}}}}},
    {"falsehand", {{"coat", {{"top", "coat"}}}, {"tee", {{"top", "tee"}, {"arms", "bracer"}}}, {"plate", {{"top", "plate"}}}}},
    {"aid", {{"coat", {{"top", "coat"}, {"bottom", "jeans"}}}, {"hood", {{"top", "robe"}, {"cape", "hooded"}, {"neck", "scarf"}}}, {"plate", {{"top", "plate"}}}}},
    {"ears", {{"cap", {{"hat", "cap"}, {"hair", "long"}}}, {"hood", {{"hair", "bun"}, {"cape", "hooded"}, {"neck", "scarf"}}}, {"knight", {{"hat", "knight"}}}}},
    {"marks", {{"tee", {{"top", "tee"}, {"bottom", "shorts"}}}, {"dress", {{"top", "dress"}, {"boots", "tall"}}}, {"coat", {{"top", "coat"}, {"bottom", "jeans"}}}}},
  };
  return OUTFITS.at(slot);
}
/** What the clothes on a limb look like where it ends. */
constexpr std::string_view ON_LIMBS[] = {"top", "bottom", "boots", "gloves", "arms", "legs", "hip", "falseleg", "falsehand", "aid"};

/** A garment alone: on a slot for a missing limb with that limb missing. */
FlexoidConfig alone(const PartDef& p, FlexoidConfig more = {}, PartSelection sel = {}) {
  if (!more.missing && p.slot == "falseleg") more.missing = Missing{.leg = Hand::L};
  if (!more.missing && p.slot == "falsehand") more.missing = Missing{.hand = Hand::R};
  sel.id = p.id;
  more.parts[p.slot] = std::move(sel);
  return more;
}
/** What is worn besides has to be there: a program linked without it would dress the figure in less, and say it differs. */
void there(const FlexoidConfig& config) {
  for (const auto& [slot, choice] : config.parts) if (!parts::getPart(slot, choice->id)) throw Refused("not brought with these leaves: " + slot + " " + choice->id);
}
Str yes(bool x) { return x ? "yes" : "no"; }
/** What of a figure is a garment's own, channel by channel, and the rest. */
void figure(Hashes& of, const PartDef& p, const Case& at) {
  there(at.config);
  Flexoid f(at.config, {.faceResolution = 64});
  Named<Pieces> by;
  f.object->traverse([&](const Object3D* o) {
    const auto* m = dynamic_cast<const SkinnedMesh*>(o);
    if (!m) return;
    Pieces& to = by[startsWith(m->name, p.slot + "_") ? m->name.substr(p.slot.size() + 1) : "rest"];
    geometry(to.add(m->name), *m->geometry);
  });
  for (const auto& [id, k] : f.carry) {
    const Vec3& v = k.node->position;
    const Quat& q = k.node->quaternion;
    by["carry"].keep(join(List<Str>{k.id, Str(boneName(k.bone)), k.slot, k.holds, yes(k.thing), yes(k.filled), yes(k.inside)}, " "))
      .keep(Doubles{v.x, v.y, v.z}).keep(Doubles{q.x, q.y, q.z, q.w}).keep(Doubles(k.pull.begin(), k.pull.end()));
  }
  for (const auto& [k, pieces] : by) of.push_back({at.name + "/" + k, pieces.hash()});
}
/** A game build, array by array: the lines `person` makes of it (area_people.cpp), one after the other. */
void game(Hashes& of, const Str& at, const FlexoidConfig& config, const game::GameOptions& o, bool all) {
  there(config);
  for (const Str& l : person(at, *gameBuild(config, o, all))) {
    const size_t mesh = l.find(' '), first = l.find(':') < l.find(' ', mesh + 1) ? mesh : l.find(' ', mesh + 1);
    const Str of_ = first == mesh ? at + "/" : at + "/" + l.substr(mesh + 1, first - mesh - 1) + "/";
    for (size_t i = first; i != Str::npos;) {
      const size_t end = l.find(' ', i + 1), colon = l.find(':', i);
      of.push_back({of_ + l.substr(i + 1, colon - i - 1), l.substr(colon + 1, end == Str::npos ? end : end - colon - 1)});
      i = end;
    }
  }
}

template <class T> Str list(const Opt<List<T>>& l) { return l ? "[" + join(*l) + "]" : "-"; }
template <class T> Str num(const Opt<T>& x) { return x ? text(double(*x)) : "-"; }
Str num(double x) { return text(x); }
Str files(const parts::Filed& f) {
  const auto one = [](const parts::Filed& a) { return list<Str>(a.eras) + " " + list<Str>(a.cultures) + " " + list<Str>(a.genres); };
  Str out = one(f);
  for (const parts::Filed& a : f.also) out += " | " + one(a);
  return out;
}
void channels(List<Str>& out, const Named<parts::ChannelDef>& all) {
  for (const auto& [k, c] : all) out.push_back("channel " + k + ": " + c.label + ", " + c.color + " " + c.kind + " " + num(c.opacity) + " " + yes(c.ink));
}
/** All a garment says of itself in words and numbers, a line each. */
List<Str> garment(const PartDef& p) {
  List<Str> tags;
  for (const Str& t : p.tags) if (t != "weapon") tags.push_back(t);
  List<Str> out{p.label, "filed " + files(p.filed), "themes " + list<Str>(p.themes), "tags " + join(tags)};
  for (const auto& [k, holds] : p.keeps) out.push_back("keeps " + k + ": " + holds);
  for (const auto& [k, v] : p.variants) out.push_back("variant " + k + ": " + v.label + ", " + list<Str>(v.tags) + " from " + num(v.from));
  for (const auto& [k, s] : p.shape) out.push_back("slider " + k + ": " + s.label + ", " + num(s.min) + " to " + num(s.max) + ", " + num(s.base) + ": " + s.about);
  channels(out, p.channels);
  if (p.hat) out.push_back("hat " + num(p.hat->line) + " " + p.hat->hair + " " + yes(p.hat->hidesEars) + " " + num(p.hat->low) + " " + (p.hat->band ? num((*p.hat->band)[0]) + "," + num((*p.hat->band)[1]) : Str("-")));
  else out.push_back("no hat");
  return out;
}
/** And what of it `parts/about` may have filled in: it can only be compared once that is there. */
List<Str> table(const PartDef& p) {
  if (p.about.empty()) throw Refused("nothing said about it: it is in parts/about, which is not brought with these leaves");
  List<Str> out{p.about, "walks " + list<Str>(p.walks), "frame " + p.frame};
  if (p.tagged("weapon")) out.push_back("weapon");
  return out;
}
Str words(const List<Str>& all) {
  Pieces p;
  for (const Str& l : all) p.add(l);
  return p.hash();
}

/** One line: its name and what fills it. */
void job(List<Job>& out, const Str& name, Fn<void(Hashes& of)> make) {
  out.push_back({{name}, [=] {
    Hashes of;
    make(of);
    return List<Str>{line(name, of)};
  }});
}

void garments(List<Job>& out) {
  for (const std::string_view slot : parts::SLOTS)
    for (const PartDef* def : parts::listParts(slot)) {
      const Str name = Str(slot) + " " + def->id + " ";
      const PartDef& p = *def;
      // (what of a definition the cases need is looked at now; it is made when its line is asked for)
      const auto cases = [&](const char* group, List<Case> all) {
        if (!all.empty()) job(out, name + group, [def, all = std::move(all)](Hashes& of) { for (const Case& c : all) figure(of, *def, c); });
      };
      job(out, name + "says", [def](Hashes& of) { of.push_back({"words", words(garment(*def))}); });
      List<Case> all;
      for (const std::string_view c : CONDITIONS) all.push_back({Str(c), alone(p, {.condition = Str(c)})});
      cases("wear", std::move(all));
      all.clear();
      for (const auto& [variant, v] : p.variants) for (const char* c : {"pristine", "torn"}) all.push_back({variant + "-" + c, alone(p, {.condition = c}, {.variant = variant})});
      cases("variants", std::move(all));
      all.clear();
      for (const auto& [k, s] : p.shape) {
        all.push_back({k + "-least", alone(p, {}, {.shape = Named<double>{{k, s.min}}})});
        all.push_back({k + "-most", alone(p, {}, {.shape = Named<double>{{k, s.max}}})});
      }
      cases("sliders", std::move(all));
      if (slot == "hair" || slot == "beard") cases("styles", {{"realistic", alone(p, {.style = "realistic"})}, {"cartoon", alone(p, {.style = "cartoon"})}});
      if (!p.keeps.empty() || slot == "aid") cases("mirror", {{"mirror", alone(p, {}, {.mirror = true})}, {"empty", alone(p, {}, {.filled = false})}, {"both", alone(p, {.condition = "torn"}, {.filled = false, .mirror = true})}});
      cases("bodies", {
        {"woman", alone(p, {.build = "slight", .frame = "feminine", .body = {{"height", 1.55}, {"bust", 0.9}}})},
        {"big", alone(p, {.build = "heavy", .body = {{"height", 1.98}}, .condition = "ragged"})},
        {"child", alone(p, {.age = "child"})},
      });
      if (includes(ON_LIMBS, slot)) cases("limbs", {
        {"high", alone(p, {.missing = Missing{.leg = Hand::R, .legAt = "thigh", .hand = Hand::L, .handAt = "forearm"}})},
        {"low", alone(p, {.condition = "torn", .missing = Missing{.leg = Hand::L, .legAt = "shin", .hand = Hand::R, .handAt = "wrist"}})},
      });
      all.clear();
      for (const auto& [with, worn] : outfits(slot)) all.push_back({with, alone(p, {.parts = worn})});
      all.back().config.condition = "ragged";
      cases("outfits", std::move(all));
      job(out, name + "levels", [def](Hashes& of) {
        game(of, "1", alone(*def), {.lod = 1, .face = true}, false);
        game(of, "2", alone(*def, {.condition = "worn"}), {.lod = 2}, true);
        game(of, "3", alone(*def, {.condition = "ragged"}), {.lod = 3}, false);
      });
    }
}

// ---- props ----------------------------------------------------------------------------------------------------------------
Str triple(const V3& a) { return "[" + num(a[0] + 0) + "," + num(a[1] + 0) + "," + num(a[2] + 0) + "]"; }
Str triple(const Opt<V3>& a) { return a ? triple(*a) : "-"; }
void pieces(Hashes& of, const Str& at, const Str& id, const props::PropOptions& o) {
  for (const props::PropPiece& q : props::propPieces(id, o)) {
    Pieces all;
    geometry(all, q.geometry);
    const Sink& s = *q.sink;
    all.keep(doubles(s.grids)).keep(doubles(s.frame)).keep(doubles(s.pos)).keep(doubles(s.nor)).keep(doubles(s.uv));
    of.push_back({at + "/" + (q.part.empty() ? "" : q.part + "/") + q.channel, all.hash()});
  }
}
/** A thing as it is in a scene: where each of its nodes is, whether it is shown, how far it is bent. */
Str scene(Object3D* g) {
  Pieces out;
  g->updateMatrixWorld(true);
  g->traverse([&](const Object3D* o) {
    out.keep(o->name + " " + yes(o->visible)).keep(Doubles(o->matrixWorld.elements.begin(), o->matrixWorld.elements.end()));
    if (const auto* m = dynamic_cast<const Mesh*>(o); m && !m->morphTargetInfluences.empty()) out.keep(m->morphTargetInfluences);
  });
  return out.hash();
}
/** All a prop says of itself, a line each; and what its cords do with a few points. */
List<Str> thing(const Str& id) {
  const props::PropDef& p = *props::getProp(id);
  List<Str> out{p.label, "about " + p.about, "kind " + p.kind, "filed " + files(p.filed), "ages " + list<Str>(p.ages),
    "grip " + p.grip + " " + yes(p.pinch) + " " + yes(p.wide) + " " + yes(p.hangs) + " " + num(p.tall) + " " + (p.thick ? num(p.thick->x1 * 2) + "," + num(p.thick->z1 * 2) : Str("-"))};
  channels(out, p.channels);
  if (p.draws) out.push_back("draws " + num(p.draws->reach) + " " + triple(p.draws->nock) + " " + join(p.draws->with));
  for (const auto& [k, m] : p.moves) out.push_back("move " + k + ": " + m.about + ", " + triple(m.at) + " " + triple(m.slide) + " " + triple(m.turn) + " " + yes(m.loose) + " " + yes(bool(m.shift)) + " " + (m.hand ? triple(m.hand->at) + " " + triple(m.hand->up) + " " + triple(m.hand->fwd) : Str("-")));
  for (const auto& [k, c] : p.cords) {
    out.push_back("cord " + k + ": " + c.about + ", " + triple(c.at) + " " + triple(c.out) + " " + join(List<Str>{num(c.length), num(c.thick), num(c.points), num(c.taper), num(c.weight), num(c.stiff), num(c.drag), num(c.tip), num(c.tipThick), num(c.runs), num(c.other), num(c.idle)}, " "));
    if (c.opens) out.push_back("opens " + c.opens->part + " " + num(c.opens->from) + " " + yes(c.opens->thrown) + " " + num(c.opens->rate) + " " + yes(c.opens->level) + " " + num(c.opens->holds));
    if (c.opens && c.opens->to) for (int i = 0; i < 24; i++) {
      const Vec3 q(0.05 * sin(i * 1.7), 0.05 * cos(i * 2.3), -0.2 + i * 0.03);
      Vec3 r = q;
      c.opens->to(q, r);
      out.push_back("to " + std::to_string(i) + " " + triple(V3{r.x, r.y, r.z}));
    }
    if (c.rest) for (int i = 0; i <= 10; i++) out.push_back("rest " + std::to_string(i) + " " + triple(c.rest(i / 10.0)));
  }
  const std::pair<const char*, props::PropOptions> sized[] = {{"usual", {}}, {"small", {.hand = 0.85, .body = 1.2}}, {"mirror", {.mirror = true}}};
  for (const auto& [name, o] : sized) if (const auto spots = props::propSpots(id, o)) for (const auto& [k, s] : *spots) out.push_back(Str("spot ") + name + " " + k + " " + triple(s));
  return out;
}
/** What a made prop is: its meshes with the shapes they can take, where they are, and what it says of itself. */
void made(Hashes& of, const Str& at, const Str& id, const props::PropOptions& o) {
  const auto g = props::makeProp(id, o);
  Pieces all, own;
  g->traverse([&](const Object3D* x) {
    const auto* m = dynamic_cast<const Mesh*>(x);
    if (!m) return;
    geometry(all.add(m->name), *m->geometry);
    for (const Morph& s : m->geometry->morphs) all.add(s.name).add(s.position);
  });
  of.push_back({at + "/meshes", all.hash()});
  of.push_back({at + "/scene", scene(g.get())});
  const UserData& u = saidBy(g.get());
  own.keep(yes(u.pinch) + " [" + join(u.bends) + "] " + (u.strung ? num(u.strung->reach) + " " + triple(u.strung->nock) + " [" + join(u.strung->with) + "]" : Str("-")));
  own.keep(u.girth ? Doubles{u.girth->x0, u.girth->x1, u.girth->z0, u.girth->z1} : Doubles());
  of.push_back({at + "/says", own.hash()});
}
void things(List<Job>& out) {
  for (const Str& id : props::PROP_IDS()) {
    const Str name = "prop " + id + " ";
    job(out, name + "says", [id](Hashes& of) { of.push_back({"words", words(thing(id))}); });
    job(out, name + "wear", [id](Hashes& of) {
      for (const std::string_view c : CONDITIONS) for (const bool plain : {false, true}) pieces(of, Str(c) + (plain ? "-plain" : ""), id, {.condition = Str(c), .plain = plain});
    });
    job(out, name + "sizes", [id](Hashes& of) {
      pieces(of, "small", id, {.hand = 0.83, .body = 0.75, .tall = 0.7, .across = 0.3});
      pieces(of, "big", id, {.hand = 1.17, .body = 1.2, .condition = "torn", .tall = 1.1});
    });
    job(out, name + "made", [id](Hashes& of) {
      made(of, "usual", id, {});
      made(of, "mirror", id, {.hand = 1.1, .condition = "pristine", .mirror = true});
    });
    if (!props::getProp(id)->moves.empty()) job(out, name + "moves", [id](Hashes& of) {
      for (const auto& [part, way] : props::getProp(id)->moves) {
        const auto g = props::makeProp(id);
        for (const auto& [when, k] : {std::pair{"rest", 0.0}, {"half", 0.5}, {"end", 1.0}}) {
          props::propPart(g.get(), part, k);
          of.push_back({part + "/" + when, scene(g.get())});
        }
      }
    });
  }
}
}  // namespace

List<Job> area_deep() {
  List<Job> out;
  garments(out);
  things(out);
  for (const std::string_view slot : parts::SLOTS)
    for (const PartDef* p : parts::listParts(slot)) job(out, Str(slot) + " " + p->id + " about", [p](Hashes& of) { of.push_back({"words", words(table(*p))}); });
  return out;
}

}  // namespace fx::test
