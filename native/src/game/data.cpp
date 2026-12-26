#include "data.h"

#include "../facet/light.h"
#include "../three/math.h"
#include "pack.h"

namespace fx::game {

GameSettings gameSettings(const GameOptions& o, double detail, bool faceted) {
  const bool arms = o.only == Str("arms");
  GameSettings set;
  const int lod = set.lod = orElse(o.lod, arms ? 0 : 1);
  if (lod == 0) set.triangles = 0, set.tolerance = 0.0002, set.atlas = 2048, set.detail = detail, set.lines = Lines::Ink, set.sharp = true, set.thing = 0, set.smallest = 0;
  else if (lod == 2) set.triangles = 5000, set.atlas = 512, set.thing = 250, set.smallest = 0.012;
  else if (lod == 3) set.triangles = 2500, set.atlas = 256, set.thing = 120, set.smallest = 0.03;
  // (a third of the picture is arms, but only a tenth of the figure is: half the side holds them as finely, and in one picture)
  if (arms && lod == 0) set.atlas = 1024, set.sharp = false;
  // (a flat triangle hides nothing: a knight of fewer than 3,500 has no helmet left)
  if (faceted) set.triangles = std::array{0, 8000, 5000, 3500}[lod], set.thing = 0, set.atlas = 4, set.lines = Lines::None, set.sharp = false, set.detail = detail;
  const auto over = [](auto& to, const auto& given) { if (given) to = *given; };
  over(set.triangles, o.triangles), over(set.tolerance, o.tolerance), over(set.atlas, o.atlas), over(set.bones, o.bones), over(set.detail, o.detail);
  over(set.lines, o.lines), over(set.sharp, o.sharp), over(set.face, o.face), over(set.thing, o.thing), over(set.smallest, o.smallest), over(set.hatch, o.hatch);
  over(set.oneSurface, o.oneSurface), over(set.channels, o.channels), over(set.only, o.only);
  return set;
}

List<const GameData*> levelsOf(const GameData& data) {
  List<const GameData*> builds{&data};
  for (const GameData& d : data.further) builds.push_back(&d);
  for (const GameData* d : builds) if (!d->source) throw Refused("This game build does not say what it was made from (it is from before `source`): make it again with Flexoid.gameData");
  return builds;
}

void fits(const GameData& data, const Str& skeleton) {
  const auto of = [](const GameData& d) { return d.source ? jsonOf(d.source->config) + "\n" + join(d.source->out) : Str(); };
  const auto check = [&](const GameData& d) {
    if (d.source && d.source->skeleton != skeleton) throw Refused("The game build given is of another body than this configuration makes");
    if (of(d) != of(data)) throw Refused("The further levels of the game build given are of another character than the first");
  };
  check(data);
  for (const GameData& d : data.further) check(d);
}

List<uint16_t> tintGame(const GameArrays& a, const Named<Str>& colors) {
  if (!a.channels) throw Refused("This game build does not say which vertices are of which channel: make it with `channels: true`");
  List<uint16_t> out = a.color;
  const size_t size = out.size() / (a.position.size() / 3);
  Color to;
  for (const auto& [key, color] : colors) {
    const GameChannel* ch = a.channels->find(key);
    if (!ch) continue;
    to.set(color);
    const V3 now{to.r, to.g, to.b}, had{ch->color[0] * ch->grey, ch->color[1] * ch->grey, ch->color[2] * ch->grey};
    for (size_t r = 0; r < ch->at.size(); r += 2)
      for (size_t v = ch->at[r] * size, end = v + ch->at[r + 1] * size; v < end; v += size) {
        // the shade is what is over the channel's colour; of a part of the colour that is all but nothing it is read off the others
        V3 is{a.color[v] / 65535.0, a.color[v + 1] / 65535.0, a.color[v + 2] / 65535.0}, shade, as;
        if (ch->drawn) is = facet::ungreyed(is[0], is[1], is[2]);
        double sum = 0;
        int said = 0;
        for (int c = 0; c < 3; c++) {
          shade[c] = had[c] > 0.004 ? is[c] / had[c] : -1;
          if (shade[c] >= 0) sum += shade[c], said++;
        }
        const double mean = said ? sum / said : 1;
        for (int c = 0; c < 3; c++) as[c] = (shade[c] < 0 ? mean : shade[c]) * now[c] * ch->grey;
        if (ch->drawn) as = facet::greyed(as[0], as[1], as[2]);
        for (int c = 0; c < 3; c++) out[v + c] = static_cast<uint16_t>(max(0.0, min(65535.0, round(as[c] * 65535))));
      }
  }
  return out;
}

}  // namespace fx::game
