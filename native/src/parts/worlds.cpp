#include "worlds.h"

namespace fx::parts {
namespace {

List<Str> split(std::string_view s, char by) {
  List<Str> out{Str()};
  for (char c : s) { if (c == by) out.emplace_back(); else out.back() += c; }
  return out;
}
/** The words of a text, with nothing for two blanks in a row. */
List<Str> words(std::string_view s) {
  List<Str> out = split(s, ' ');
  std::erase_if(out, [](const Str& w) { return w.empty(); });
  return out;
}
template <size_t N> int indexIn(const std::array<std::string_view, N>& all, std::string_view one) {
  for (size_t i = 0; i < N; i++) if (all[i] == one) return static_cast<int>(i);
  return -1;
}

/** The eras a word names: one, or a stretch of time (`medieval-steam`). */
List<Era> span(const List<Str>& all) {
  List<Era> out;
  for (const Str& w : all) {
    const List<Str> ab = split(w, '-');
    const int i = indexIn(ERAS, ab[0]), j = ab.size() > 1 && !ab[1].empty() ? indexIn(ERAS, ab[1]) : i;
    if (i < 0 || j < i) throw Refused("no era \"" + w + "\"");
    for (int k = i; k <= j; k++) if (!includes(out, ERAS[k])) out.emplace_back(ERAS[k]);
  }
  return out;
}
World world(Str label, std::string_view eras, std::string_view cultures = "", std::string_view genres = "") { return {std::move(label), span(words(eras)), words(cultures), words(genres)}; }

}  // namespace

const Named<World>& WORLDS() {
  static const Named<World> all = {
    {"stoneage", world("Stone age", "prehistoric")},
    {"classical", world("Classical antiquity", "ancient", "mediterranean")},
    {"nile", world("Kingdoms of the Nile", "ancient", "nile")},
    {"firstcities", world("The first cities", "ancient", "mideast")},
    {"ironage", world("Iron-age Europe", "ancient", "europe")},
    {"medieval", world("Medieval Europe", "medieval", "europe")},
    {"norse", world("The Norse north", "medieval", "norse")},
    {"fantasy", world("Fantasy realm", "medieval-renaissance", "europe", "fantasy")},
    {"caravan", world("Desert cities and caravans", "medieval-sail", "mideast")},
    {"steppe", world("Riders of the steppe", "medieval-renaissance", "steppe")},
    {"eastasia", world("Feudal East Asia", "medieval-sail", "eastasia")},
    {"southasia", world("Kingdoms of South Asia", "medieval-sail", "southasia")},
    {"southseas", world("The south seas", "medieval-steam", "southseas")},
    {"africa", world("Kingdoms south of the desert", "medieval-sail", "africa")},
    {"americas", world("First peoples of the Americas", "medieval-steam", "americas")},
    {"renaissance", world("Renaissance cities", "renaissance", "europe mediterranean")},
    {"sail", world("Age of sail", "sail", "europe")},
    // the settlers brought their tailors with them
    {"frontier", world("Frontier", "steam", "frontier europe")},
    {"gaslight", world("Gaslight and industry", "steam", "europe")},
    {"gothic", world("Gothic horror", "steam", "europe", "horror")},
    {"interwar", world("Between the wars", "machine")},
    {"modern", world("Present day", "modern")},
    {"scifi", world("Sci-fi", "scifi")},
    {"wasteland", world("Wasteland", "wasteland")},
  };
  return all;
}
const List<WorldId>& WORLD_IDS() {
  static const List<WorldId> ids = [] { List<WorldId> out; for (const auto& [id, w] : WORLDS()) out.push_back(id); return out; }();
  return ids;
}

const World& worldNamed(const WorldId& id) {
  if (const World* w = WORLDS().find(id)) return *w;
  const Str why = id == "alien" ? " (nobody there is a person; the people who go there are those of \"scifi\")" : "";
  throw Refused("no world \"" + id + "\"" + why + ". The worlds: " + join(WORLD_IDS(), ", "));
}

Filed filed(std::string_view text) {
  if (const size_t bar = text.find('|'); bar != text.npos) {
    Filed out = filed(text.substr(0, bar));
    for (const Str& more : split(text.substr(bar + 1), '|')) out.also.push_back(filed(more));
    return out;
  }
  Filed out;
  List<Str> eras;
  const auto put = [](Said<Str>& in, const Str& w) { if (!in) in = Said<Str>(); in->push_back(w); };
  for (const Str& w : words(text)) {
    if (indexIn(CULTURES, w) >= 0) put(out.cultures, w);
    else if (indexIn(GENRES, w) >= 0) put(out.genres, w);
    else eras.push_back(w);
  }
  if (!eras.empty()) out.eras = span(eras);
  return out;
}

Opt<Asked> asked(const Among& among) {
  if (among.theme) {
    Asked a{.allGenres = true};
    if (*among.theme == "historic") a.eras.assign(HISTORIC.begin(), HISTORIC.end());
    else a.eras = {*among.theme};
    return a;
  }
  if (!among.setting) return std::nullopt;
  const Setting& s = *among.setting;
  const World* w = s.world ? &worldNamed(*s.world) : nullptr;
  if (!w && !s.era && !s.culture && !s.genres) return std::nullopt;
  Asked a;
  if (s.era) a.eras = *s.era;
  else if (w) a.eras = w->eras;
  if (s.culture) a.cultures = *s.culture;
  else if (w) a.cultures = w->cultures;
  if (s.genres) {
    if (*s.genres == List<Str>{"all"}) a.allGenres = true;
    else a.genres = *s.genres;
  } else if (w) a.genres = w->genres;
  return a;
}

namespace {

template <class A, class B> bool meet(const A& a, const B& b) { return std::any_of(a.begin(), a.end(), [&](const auto& x) { return includes(b, x); }); }

bool fits(const Filed& f, const Asked& a) {
  if (f.eras && !a.eras.empty() && !meet(*f.eras, a.eras)) return false;
  if (f.cultures && (a.own ? !*a.own || !includes(*f.cultures, **a.own) : !a.cultures.empty() && !meet(*f.cultures, a.cultures))) return false;
  return a.allGenres || !f.genres || std::all_of(f.genres->begin(), f.genres->end(), [&](const Genre& g) { return includes(a.genres, g); });
}

/** What the filings of a thing name between them, in the order of `order`. */
template <size_t N> Opt<List<Str>> all(const Filed& f, Said<Str> Filed::*k, const std::array<std::string_view, N>& order) {
  List<Str> found, out;
  for (const Filed* g : filings(f)) {
    const Said<Str>& each = g->*k;
    if (each) found.insert(found.end(), each->begin(), each->end());
    else if (k == &Filed::eras) return std::nullopt;
  }
  if (found.empty()) return std::nullopt;
  for (std::string_view x : order) if (includes(found, x)) out.emplace_back(x);
  return out;
}

}  // namespace

bool belongs(const Filed& f, const Opt<Asked>& among) {
  if (!among) return true;
  return fits(f, *among) || std::any_of(f.also.begin(), f.also.end(), [&](const Filed& g) { return fits(g, *among); });
}
List<const Filed*> filings(const Filed& f) {
  List<const Filed*> out{&f};
  for (const Filed& g : f.also) out.push_back(&g);
  return out;
}
Opt<List<Era>> erasIn(const Filed& f) { return all(f, &Filed::eras, ERAS); }
Opt<List<Culture>> culturesIn(const Filed& f) { return all(f, &Filed::cultures, CULTURES); }
Opt<List<Genre>> genresIn(const Filed& f) { return all(f, &Filed::genres, GENRES); }

Opt<List<Theme>> themesOf(const Opt<List<Era>>& eras) {
  if (!eras) return std::nullopt;
  List<Theme> out;
  for (std::string_view t : THEMES) if (t == "historic" ? meet(*eras, HISTORIC) : includes(*eras, t)) out.emplace_back(t);
  return out;
}
Opt<List<Era>> erasOf(const Opt<List<Theme>>& themes) {
  if (!themes) return std::nullopt;
  List<Era> out;
  for (std::string_view e : ERAS) if (includes(*themes, includes(HISTORIC, e) ? std::string_view("historic") : e)) out.emplace_back(e);
  return out;
}

Str labelOf(const Among& among) {
  if (among.theme) return Str(THEME_LABELS[*among.theme]);
  const Opt<Asked> a = asked(among);
  if (!a) return "Everything";
  const Setting& s = *among.setting;
  if (s.world && !s.era && !s.culture && !s.genres) return WORLDS().at(*s.world).label;
  List<Str> names;
  for (const Era& e : a->eras) names.emplace_back(ERA_LABELS[e]);
  for (const Culture& c : a->cultures) names.emplace_back(CULTURE_LABELS[c]);
  if (!a->allGenres) for (const Genre& g : a->genres) names.emplace_back(GENRE_LABELS[g]);
  return names.empty() ? "Everything" : join(names, ", ");
}

}  // namespace fx::parts
