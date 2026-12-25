// Game builds, at every level: array by array, so that a difference says where it is.
#include "../game/data.h"
#include "../presets.h"
#include "areas.h"

namespace fx::test {

namespace {
/** `JSON.stringify(d.carry ?? null)`, with the fields as a part's point has them. */
Str carryJson(const Opt<List<KeptData>>& all) {
  Json j;
  if (!all) return j.null().out;
  j.openList();
  for (const KeptData& k : *all) {
    j.open().field("id", k.id).field("bone", boneName(k.bone)).field("at", k.at).field("q", k.q).field("holds", k.holds).field("pull", k.pull).field("thing", k.thing);
    if (k.inside) j.field("inside", true);
    j.field("slot", k.slot).field("filled", k.filled).close();
  }
  return j.closeList().out;
}
Str mesh(const Str& name, const game::GameArrays& a) {
  List<std::pair<Str, Str>> of{{"position", hash({a.position})}, {"normal", hash({a.normal})}};
  if (a.uv) of.push_back({"uv", hash({*a.uv})});
  if (a.inkId) of.push_back({"inkId", hash({*a.inkId})});
  of.push_back({"color", hash({a.color})});
  of.push_back({"skinIndex", hash({a.skinIndex})});
  of.push_back({"skinWeight", hash({a.skinWeight})});
  Pieces index;
  of.push_back({"index", index.index(a.index, a.wide()).hash()});
  // (the hash of a hash: `line` writes the one of what it is given, and is given one here)
  const auto shapes = [&](const char* what, const Opt<Named<Floats>>& all) {
    if (!all) return;
    Pieces p;
    for (const auto& [shape, offsets] : *all) p.add(shape).add(offsets);
    of.push_back({what, hash({p.hash()})});
  };
  shapes("shapes", a.shapes);
  shapes("turns", a.turns);
  shapes("tints", a.tints);
  return line(name, of);
}
}  // namespace

List<Str> person(const Str& at, const game::GameData& d) {
  List<std::pair<Str, Str>> of{{"skeleton", hash({d.source->skeleton})}, {"atlas", hash({d.atlas})}};
  const auto picture = [&](const char* what, const Opt<List<uint8_t>>& p) { if (p) of.push_back({what, hash({*p})}); };
  picture("made", d.made);
  picture("glow", d.glow);
  picture("relief", d.relief);
  picture("stuff", d.stuff);
  const Str carry = carryJson(d.carry);
  of.push_back({"carry", hash({carry})});
  List<Str> out{line(at, of), mesh(at + " opaque", d.opaque)};
  if (d.face) out.push_back(mesh(at + " face", *d.face));
  if (d.glass) out.push_back(mesh(at + " glass", *d.glass));
  if (d.things) for (const game::GameThing& t : *d.things) out.push_back(mesh(at + " " + t.id, t.arrays));
  return out;
}
List<Str> personNames(const Str& at) {
  List<Str> out{at, at + " opaque", at + " face", at + " glass"};
  for (const CarryId& id : CARRY_IDS()) out.push_back(at + " " + id);
  return out;
}

List<Job> area_people() {
  List<Job> out;
  int i = 0;
  for (const auto& [name, config] : PRESETS()) {
    if (i++ % 40) continue;
    for (int lod = 0; lod < 4; lod++) {
      const Str at = name + " " + std::to_string(lod);
      out.push_back({personNames(at), [=, &config = config] { return person(at, *gameBuild(config, {.lod = lod, .face = true}, true)); }});
    }
  }
  return out;
}

}  // namespace fx::test
