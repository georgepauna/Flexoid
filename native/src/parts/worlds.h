// Where a part, a preset or a thing belongs (src/parts/worlds.ts).
//
// Where a part, a preset or a thing belongs: when (an era), where or in whose tradition (a culture), and in what kind
// of story (a genre). The three do not depend on one another. A world is a name for a few of them, for menus and for
// `randomConfig`. The ids are a convention shared with libraries that make the rest of such a world: keep the spellings
// (`tests/words.json` is the list, the same file in each of them: a word is changed in all or in none).
#pragma once
#include "../base.h"

namespace fx {

/** A word and what stands beside it. */
struct Word { std::string_view key, value; };
/** A table that never changes of words and what stands beside each, a `Record<Era, string>`: `ERA_LABELS["sail"]`; empty for a word it does not have. */
template <std::size_t N> struct Words {
  std::array<Word, N> all{};
  constexpr Words(const Word (&w)[N]) { for (std::size_t i = 0; i < N; i++) all[i] = w[i]; }
  constexpr std::string_view operator[](std::string_view key) const { for (const Word& w : all) if (w.key == key) return w.value; return {}; }
  constexpr auto begin() const { return all.begin(); }
  constexpr auto end() const { return all.end(); }
};

/**
 * A list that may not have been said at all, which is something else than an empty one: an `Opt<List<T>>` that is written
 * `{"guard", "rogue"}`. `{}` is the empty list; `std::nullopt` is what was not said.
 */
template <class T> struct Said : Opt<List<T>> {
  using Base = Opt<List<T>>;
  Said() : Base(List<T>()) {}
  Said(std::nullopt_t) {}
  Said(std::initializer_list<T> l) : Base(List<T>(l)) {}
  Said(List<T> l) : Base(std::move(l)) {}
  Said(Base l) : Base(std::move(l)) {}
};

}  // namespace fx

namespace fx::parts {

using Era = Str;
using Culture = Str;
using Genre = Str;
using WorldId = Str;
using Theme = Str;

/** When, oldest first; the last two are what may come. */
inline constexpr std::array<std::string_view, 10> ERAS = {"prehistoric", "ancient", "medieval", "renaissance", "sail", "steam", "machine", "modern", "scifi", "wasteland"};
inline constexpr Words ERA_LABELS({
  {"prehistoric", "Stone age"}, {"ancient", "Ancient world"}, {"medieval", "Middle ages"}, {"renaissance", "Renaissance"}, {"sail", "Age of sail"},
  {"steam", "Age of steam"}, {"machine", "Machine age"}, {"modern", "Present day"}, {"scifi", "Sci-fi"}, {"wasteland", "Wasteland"},
});
inline constexpr Words ERA_ABOUT({
  {"prehistoric", "Before towns: hide, fur, bone and stone."},
  {"ancient", "The first cities and the old empires, to the fall of the last of them."},
  {"medieval", "Castle, abbey, village and market town: mail, wool, the long bow."},
  {"renaissance", "Pike and shot, merchants and printers: doublet, ruff, morion, buff coat."},
  {"sail", "Ocean ships, colonies, powder and wigs: tricorn, breeches, line coat, to the last wars fought in line."},
  {"steam", "Railways, mills, gaslight, the settling of new country: top hat, crinoline, duster, bib overalls."},
  {"machine", "Motor cars, wireless, aeroplanes, the two great wars and the years between: cloche, greatcoat, flying cap."},
  {"modern", "The world as it is now."},
  {"scifi", "What is to come."},
  {"wasteland", "After the fall."},
});

/** Where, or whose tradition. A part with none is worn in any of them. */
inline constexpr std::array<std::string_view, 12> CULTURES = {"europe", "norse", "mediterranean", "nile", "mideast", "steppe", "eastasia", "southasia", "southseas", "africa", "americas", "frontier"};
inline constexpr Words CULTURE_LABELS({
  {"europe", "Europe"}, {"norse", "The north"}, {"mediterranean", "Mediterranean"}, {"nile", "The Nile"}, {"mideast", "Desert cities"}, {"steppe", "The steppe"},
  {"eastasia", "East Asia"}, {"southasia", "South Asia"}, {"southseas", "The south seas"}, {"africa", "South of the desert"}, {"americas", "First peoples of the Americas"}, {"frontier", "Frontier"},
});
inline constexpr Words CULTURE_ABOUT({
  {"europe", "Western and central Europe, and the tailored dress that went out from it."},
  {"norse", "The cold coasts of the north: fur, iron, long halls."},
  {"mediterranean", "Greece, Rome and the shores after them."},
  {"nile", "The river kingdoms."},
  {"mideast", "The Middle East and North Africa: robes and headcloths."},
  {"steppe", "The grasslands of inner Asia: riders, felt, laced armour."},
  {"eastasia", "Wrapped robes, lacquer, straw hats."},
  {"southasia", "Draped and wrapped cloth."},
  {"southseas", "South-east Asia and the Pacific."},
  {"africa", "Africa south of the Sahara: printed and dyed cloth."},
  {"americas", "Hide, beadwork, woven wool."},
  {"frontier", "Settlers in new country: ranch, mining camp, a hat and a gun belt."},
});

/** What kind of story. The other way round from an era or a culture: a part with a genre is offered only where that genre is asked for. */
inline constexpr std::array<std::string_view, 2> GENRES = {"fantasy", "horror"};
inline constexpr Words GENRE_LABELS({{"fantasy", "Fantasy"}, {"horror", "Horror"}});
inline constexpr Words GENRE_ABOUT({
  {"fantasy", "Magic and other peoples: a staff that glows, pointed shoes, wings."},
  {"horror", "What should be dead and is not: the bandages of the mummy, the vampire."},
});

struct World {
  Str label;
  List<Era> eras;
  /** The cultures that are at home in it together; none listed, and every culture is, each person keeping to one. */
  List<Culture> cultures;
  List<Genre> genres;
};

/**
 * The worlds, oldest first. The ids are the shared ones, with one left out on purpose: `alien`, which a library of
 * buildings has for what was not built by people. Everybody here is a person, so there is nobody to dress for it, and
 * as a world it would hold the people of `scifi` under another name.
 */
const Named<World>& WORLDS();
const List<WorldId>& WORLD_IDS();

/** The world of that name. One that is not there is refused: answered with the whole library, a game would get every age at once and never hear why. */
const World& worldNamed(const WorldId& id);

/**
 * The six kinds of world the library began with, still taken wherever a world is asked for. `historic` is the five eras
 * from the middle ages to the machine age together; each of the others is the era of the same name. A theme leaves no
 * culture and no genre out.
 */
inline constexpr std::array<std::string_view, 6> THEMES = {"prehistoric", "ancient", "historic", "modern", "scifi", "wasteland"};
inline constexpr Words THEME_LABELS({{"prehistoric", "Stone age"}, {"ancient", "Ancient world"}, {"historic", "Historic & fantasy"}, {"modern", "Present day"}, {"scifi", "Sci-fi"}, {"wasteland", "Wasteland"}});
inline constexpr std::array<std::string_view, 5> HISTORIC = {"medieval", "renaissance", "sail", "steam", "machine"};

/** Where something is filed. Left out: any era, any culture, every story. */
struct Filed {
  Said<Era> eras = std::nullopt;
  Said<Culture> cultures = std::nullopt;
  Said<Genre> genres = std::nullopt;
  /** Filed a second time, where it is at home on other terms: the dress of one tradition in its own day, and anybody's now. */
  List<Filed> also = {};
};

/**
 * A filing in words: `filed("medieval-steam eastasia")`, `filed("medieval renaissance fantasy")`. Eras, stretches of
 * eras, cultures and genres in any order; a word that is none of them is an error. A bar parts two filings of one
 * thing: `filed("steam machine europe | modern")` is a top hat, Europe's in the age of steam and anyone's today.
 */
Filed filed(std::string_view words);

/** What is asked for is said in one word or in several, or not at all. */
struct OneOrMore : Said<Str> {
  OneOrMore() : Said<Str>(std::nullopt) {}
  OneOrMore(std::nullopt_t) : Said<Str>(std::nullopt) {}
  OneOrMore(const char* one) : Said<Str>(List<Str>{Str(one)}) {}
  OneOrMore(const Str& one) : Said<Str>(List<Str>{one}) {}
  OneOrMore(std::initializer_list<Str> l) : Said<Str>(l) {}
  OneOrMore(List<Str> l) : Said<Str>(std::move(l)) {}
};

/**
 * What is asked for: a world by name, or an era, a culture and genres apart (each one or several; given beside a world
 * they take the place of the world's own). No genre asked means none; `"all"` leaves none out. A world that is not in
 * `WORLD_IDS` is an error wherever it is asked for; what is left out asks for none.
 */
struct Setting {
  Opt<WorldId> world = {};
  OneOrMore era = {};
  OneOrMore culture = {};
  OneOrMore genres = {};
};
/** A theme, as always, or a `Setting`. Nothing: the whole library. */
struct Among {
  Opt<Theme> theme;
  Opt<Setting> setting;
  Among() = default;
  Among(std::nullopt_t) {}
  Among(const char* theme) : Among(Str(theme)) {}
  Among(const Str& theme) { if (!theme.empty()) this->theme = theme; }
  Among(std::string_view theme) : Among(Str(theme)) {}
  Among(const Opt<Theme>& theme) { if (theme && !theme->empty()) this->theme = theme; }
  Among(const Setting& setting) : setting(setting) {}
};

struct Asked {
  /** Empty: any era. */
  List<Era> eras;
  /** Empty: any culture. */
  List<Culture> cultures;
  List<Genre> genres;
  /** Every genre: none is left out. */
  bool allGenres = false;
  /** One person's culture, where the cultures are not named: only that one's dress and what anyone wears (said, and `std::nullopt` in it: only what anyone wears). */
  Opt<Opt<Culture>> own;
};

/** What a theme or a `Setting` comes to; none where nothing is asked, and an error where a world is asked that is not there. */
Opt<Asked> asked(const Among& among);

/** Whether something filed as `f` belongs among what is asked. */
bool belongs(const Filed& f, const Opt<Asked>& among);
inline bool belongs(const Filed& f, const Asked& among) { return belongs(f, Opt<Asked>(among)); }
inline bool belongs(const Filed& f, const Among& among) { return belongs(f, asked(among)); }

/** Every filing of a thing, and all the eras, cultures and genres they name between them. No eras where one of the filings leaves the era open: it is of any. */
List<const Filed*> filings(const Filed& f);
Opt<List<Era>> erasIn(const Filed& f);
Opt<List<Culture>> culturesIn(const Filed& f);
Opt<List<Genre>> genresIn(const Filed& f);

/** The themes of a set of eras, and back: for what was written before there were eras, and for what still reads themes. */
Opt<List<Theme>> themesOf(const Opt<List<Era>>& eras);
Opt<List<Era>> erasOf(const Opt<List<Theme>>& themes);

/** A short name for what is asked, for a heading: the world's label, a theme's, or the eras and cultures by name. */
Str labelOf(const Among& among);

}  // namespace fx::parts
