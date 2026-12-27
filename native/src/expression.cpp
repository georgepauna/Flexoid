#include "expression.h"

#include "host.h"
#include "letters.h"
#include "three/scene.h"

namespace fx {
namespace {

/** How far of the jaw's whole drop the mouth opens at the loudest syllable of `talking`. */
constexpr double SPEECH = 0.56;

constexpr Sound SHUT{.open = 0, .round = 0.1, .wide = 0, .len = 0.6, .shut = true}, TONGUE{0.2, 0, 0.2, 0.5}, HISS{0.14, 0, 0.35, 0.55};
constexpr Sound SAID_E{0.48, 0, 0.5, 0.9}, SAID_I{0.26, 0, 0.7, 0.8}, SAID_U{0.3, 0.95, 0, 0.9}, SAID_W{0.2, 1, 0, 0.5}, SAID_F{0.08, 0, 0.25, 0.6};
constexpr Sound rest(double len) { return {0, 0, 0, len}; }

/** The sound of a letter. (By letter, not by phoneme: a spelling is near enough for a mouth seen from across a room, in most languages written in Latin letters.) */
Opt<Sound> soundOf(char letter) {
  switch (letter) {
    case 'a': return Sound{0.85, 0, 0.15, 1};
    case 'e': return SAID_E;
    case 'i': case 'y': return SAID_I;
    case 'o': return Sound{0.62, 0.7, 0, 1};
    case 'u': return SAID_U;
    case 'w': return SAID_W;
    case 'r': return Sound{0.22, 0.35, 0, 0.5};
    case 'm': case 'b': case 'p': return SHUT;
    case 'f': case 'v': return SAID_F;
    case 's': case 'z': case 't': case 'c': case 'j': case 'x': return HISS;
    case 'l': case 'n': case 'd': case 'k': case 'g': case 'q': return TONGUE;
    case 'h': return Sound{0.3, 0, 0.1, 0.4};
    default: return {};
  }
}

// letters that are one sound together, where a mouth shows the difference: the lips pushed out for sh, the tongue at
// the teeth for th, one long vowel for two letters (as English spells them, and near enough where others do)
struct Letters { std::string_view letters; List<Sound> sounds; };
const List<Letters>& GROUPS() {
  static constexpr Sound HUSH{0.16, 0.55, 0, 0.6}, TEETH{0.16, 0, 0.3, 0.55}, LONG_U{0.3, 0.95, 0, 1.1}, LONG_I{0.26, 0, 0.75, 1};
  static const List<Letters> all = {{"tion", {HUSH, SAID_U, TONGUE}}, {"sch", {HUSH}}, {"sh", {HUSH}}, {"ch", {HUSH}}, {"th", {TEETH}}, {"ph", {SAID_F}}, {"wh", {SAID_W}}, {"ck", {TONGUE}}, {"ng", {TONGUE}}, {"oo", {LONG_U}}, {"ee", {LONG_I}}, {"ea", {LONG_I}}};
  return all;
}

/** The text without what stands in brackets, a space in its place. */
Str unbracketed(const Str& text) {
  Str out;
  for (size_t i = 0; i < text.size(); i++) {
    const size_t end = text[i] == '(' ? text.find(')', i) : text[i] == '[' ? text.find(']', i) : Str::npos;
    if (end == Str::npos) out += text[i];
    else out += ' ', i = end;
  }
  return out;
}

/** The letter that begins at a place of a text in UTF-8, all its bytes. */
std::string_view letterAt(std::string_view text, size_t i) {
  size_t n = 1;
  while (i + n < text.size() && (text[i + n] & 0xc0) == 0x80) n++;
  return text.substr(i, n);
}

/** What the mouth does at a letter: its sound, or the lips at rest for a space or a stop; nothing for what is not heard. */
Opt<Sound> heard(std::string_view ch) {
  static constexpr std::array<std::string_view, 25> SPACES = {" ", "\t", "\n", "\v", "\f", "\r", "\u00a0", "\u1680", "\u2000", "\u2001", "\u2002", "\u2003", "\u2004", "\u2005", "\u2006", "\u2007", "\u2008", "\u2009", "\u200a", "\u2028", "\u2029", "\u202f", "\u205f", "\u3000", "\ufeff"};
  static constexpr std::array<std::string_view, 6> BREATHS = {",", ";", ":", "\u2013", "\u2014", "-"};
  static constexpr std::array<std::string_view, 4> STOPS = {".", "!", "?", "\u2026"};
  if (ch.size() == 1) if (const Opt<Sound> s = soundOf(ch[0])) return s;
  if (ch >= "0" && ch <= "9") return SAID_E;
  if (includes(SPACES, ch)) return rest(0.35);
  if (includes(BREATHS, ch)) return rest(1.6);
  if (includes(STOPS, ch)) return rest(2.6);
  return {};
}

}  // namespace

Speech speechOf(const Str& text) {
  List<Sound> sounds;
  Str said = unmarked(unbracketed(text));
  for (char& c : said) if (c >= 'A' && c <= 'Z') c += 'a' - 'A';
  std::string_view was;
  const auto add = [&](const Sound& s) {
    Sound* last = sounds.empty() ? nullptr : &sounds.back();
    if (last && s.open == 0 && last->open == 0 && !s.shut && !last->shut) last->len = max(last->len, s.len);
    else sounds.push_back(s);
  };
  for (size_t i = 0; i < said.size();) {
    const Letters* group = nullptr;
    for (const Letters& g : GROUPS()) if (startsWith(std::string_view(said).substr(i), g.letters)) { group = &g; break; }
    const std::string_view ch = group ? group->letters : letterAt(said, i);
    i += ch.size();
    // (a letter written twice is said once, and a rest after a rest is the longer of the two)
    if (ch == was) continue;
    if (group) for (const Sound& s : group->sounds) add(s), was = ch;
    else if (const Opt<Sound> s = heard(ch)) add(*s), was = ch;
  }
  const auto silent = [](const Sound& s) { return s.open == 0 && s.round == 0; };
  while (!sounds.empty() && silent(sounds.back())) sounds.pop_back();
  sounds.erase(sounds.begin(), std::find_if_not(sounds.begin(), sounds.end(), silent));
  double length = 0;
  for (const Sound& s : sounds) length += s.len;
  return {std::move(sounds), length};
}

// ---- expressions ---------------------------------------------------------------------------------------------------

const Named<Mix>& EXPRESSIONS() {
  using enum FaceShape;
  struct Share { FaceShape shape; double much; };
  struct Row { std::string_view name; List<Share> mix; };
  static const Row rows[] = {
    {"neutral", {}},
    // ---- at ease ----
    {"calm", {{smile, 0.12}, {blink, 0.06}}},
    {"content", {{smile, 0.35}, {blink, 0.3}, {squint, 0.2}}},
    {"smile", {{smile, 0.7}, {squint, 0.25}}},
    {"warm", {{smile, 0.65}, {browSad, 0.3}, {squint, 0.45}, {blink, 0.1}}},
    {"fond", {{smile, 0.5}, {browSad, 0.6}, {blink, 0.3}, {squint, 0.25}}},
    {"tender", {{smile, 0.3}, {browSad, 0.85}, {blink, 0.15}, {squint, 0.2}}},
    {"kind", {{browSad, 0.6}, {smile, 0.4}, {blink, 0.12}}},
    {"grateful", {{smile, 0.45}, {browSad, 0.65}, {blink, 0.5}, {browUp, 0.3}}},
    {"polite", {{smile, 0.35}, {browUp, 0.4}, {press, 0.35}}},
    {"greet", {{smile, 0.75}, {browUp, 0.6}, {wide, 0.1}, {mouthOpen, 0.1}}},
    {"grin", {{smile, 1}, {bare, 0.8}, {squint, 0.3}, {browUp, 0.15}}},
    {"chuckle", {{smile, 0.85}, {mouthOpen, 0.32}, {squint, 0.6}, {blink, 0.3}, {browUp, 0.1}}},
    {"laugh", {{smile, 1}, {mouthOpen, 0.75}, {squint, 0.6}, {blink, 0.55}, {browUp, 0.3}}},
    {"cheer", {{smile, 0.8}, {mouthOpen, 0.85}, {browUp, 0.6}, {wide, 0.2}}},
    {"delight", {{smile, 0.9}, {mouthOpen, 0.45}, {browUp, 0.7}, {wide, 0.35}, {squint, 0.15}}},
    {"glee", {{smile, 1}, {mouthOpen, 0.5}, {squint, 0.75}, {browUp, 0.5}}},
    {"eager", {{smile, 0.6}, {browUp, 0.5}, {wide, 0.3}, {mouthOpen, 0.12}}},
    {"relish", {{smile, 0.8}, {bare, 0.35}, {squint, 0.5}, {browDown, 0.35}}},
    {"hopeful", {{browUp, 0.5}, {browSad, 0.45}, {smile, 0.3}, {wide, 0.15}}},
    {"relieved", {{browUp, 0.3}, {browSad, 0.4}, {blink, 0.45}, {mouthOpen, 0.15}, {smile, 0.3}}},
    {"flattered", {{smile, 0.5}, {browUp, 0.5}, {browSad, 0.3}, {blink, 0.2}}},
    {"dreamy", {{smile, 0.25}, {blink, 0.4}, {browUp, 0.25}}},
    {"proud", {{smile, 0.4}, {browUp, 0.3}, {blink, 0.18}}},
    {"triumph", {{smile, 0.9}, {bare, 0.4}, {mouthOpen, 0.3}, {browDown, 0.3}, {squint, 0.3}}},
    {"smug", {{smile, 0.5}, {squint, 0.3}, {blink, 0.22}, {browDown, 0.3}}},
    // ---- with a twist: one corner, one brow ----
    {"smirk", {{smirkLeft, 1}, {squint, 0.2}}},
    {"amused", {{smile, 0.45}, {smirkLeft, 0.5}, {squint, 0.45}, {browUp, 0.3}}},
    {"wry", {{smirkLeft, 0.8}, {browRight, 0.7}, {blink, 0.2}}},
    {"rueful", {{smirkLeft, 0.55}, {browSad, 0.7}, {blink, 0.3}, {press, 0.4}}},
    {"dry", {{smirkLeft, 0.3}, {press, 0.45}, {browLeft, 0.55}, {blink, 0.25}}},
    {"deadpan", {{press, 0.5}, {browUp, 0.3}, {blink, 0.2}}},
    {"stifle", {{press, 0.9}, {smile, 0.55}, {puff, 0.4}, {squint, 0.45}, {browUp, 0.3}}},
    {"sly", {{smirkLeft, 0.7}, {squint, 0.55}, {browDown, 0.3}, {blink, 0.15}}},
    {"tease", {{smile, 0.5}, {smirkLeft, 0.5}, {browLeft, 0.8}, {squint, 0.2}}},
    {"wink", {{winkLeft, 1}, {smile, 0.5}, {smirkLeft, 0.45}, {browRight, 0.3}}},
    // ---- a mind at work ----
    {"listen", {{browUp, 0.3}, {wide, 0.1}}},
    {"intent", {{browDown, 0.35}, {wide, 0.25}}},
    {"interest", {{browUp, 0.5}, {smile, 0.2}, {wide, 0.2}}},
    {"curious", {{browUp, 0.55}, {wide, 0.25}}},
    {"intrigued", {{browLeft, 0.9}, {squint, 0.25}, {smirkLeft, 0.3}}},
    {"thinking", {{browDown, 0.3}, {press, 0.5}, {squint, 0.2}, {browLeft, 0.25}}},
    {"ponder", {{browDown, 0.4}, {pucker, 0.5}, {squint, 0.25}}},
    {"consider", {{browLeft, 0.5}, {pucker, 0.35}, {pout, 0.4}, {squint, 0.2}}},
    {"puzzled", {{browDown, 0.55}, {browLeft, 0.7}, {squint, 0.3}, {mouthOpen, 0.1}, {pucker, 0.2}}},
    {"confused", {{browSad, 0.55}, {browLeft, 0.75}, {mouthOpen, 0.18}, {squint, 0.1}}},
    {"doubt", {{browUp, 0.7}, {frown, 0.6}, {pucker, 0.25}}},
    {"skeptic", {{browLeft, 1}, {squint, 0.4}, {press, 0.5}, {frown, 0.3}}},
    {"recall", {{browUp, 0.3}, {blink, 0.3}, {smile, 0.08}}},
    {"realise", {{browUp, 0.8}, {wide, 0.6}, {mouthOpen, 0.15}, {irisSmall, 0.2}}},
    {"reading", {{blink, 0.25}, {browDown, 0.22}}},
    {"peer", {{squint, 0.8}, {browDown, 0.5}, {stretch, 0.25}}},
    {"rote", {{blink, 0.32}, {frown, 0.1}}},
    {"blank", {{blink, 0.1}, {mouthOpen, 0.05}}},
    // ---- on guard, and caught out ----
    {"wary", {{browDown, 0.3}, {browSad, 0.3}, {wide, 0.35}, {frown, 0.15}}},
    {"guarded", {{browDown, 0.3}, {press, 0.65}, {blink, 0.1}}},
    {"suspicious", {{browDown, 0.6}, {squint, 0.7}, {browLeft, 0.4}, {press, 0.4}}},
    {"evasive", {{smile, 0.2}, {press, 0.55}, {browUp, 0.35}, {blink, 0.15}}},
    {"uneasy", {{browSad, 0.6}, {press, 0.45}, {wide, 0.15}, {frown, 0.15}}},
    {"nervous", {{browSad, 0.6}, {browUp, 0.4}, {stretch, 0.45}, {bare, 0.35}, {wide, 0.3}, {smile, 0.12}}},
    {"hesitant", {{browSad, 0.45}, {browUp, 0.3}, {mouthOpen, 0.12}, {pout, 0.3}}},
    {"caught", {{press, 0.9}, {browUp, 0.5}, {wide, 0.3}}},
    {"sheepish", {{smile, 0.4}, {press, 0.5}, {browUp, 0.5}, {browSad, 0.5}}},
    {"shy", {{smile, 0.35}, {browSad, 0.35}, {blink, 0.35}}},
    {"abashed", {{browSad, 0.7}, {press, 0.65}, {smile, 0.2}, {blink, 0.3}}},
    {"sorry", {{browSad, 0.9}, {browUp, 0.4}, {press, 0.4}, {frown, 0.2}}},
    {"guilty", {{browSad, 0.75}, {press, 0.5}, {frown, 0.3}, {blink, 0.25}}},
    {"ashamed", {{browSad, 0.9}, {frown, 0.45}, {press, 0.4}, {blink, 0.3}}},
    {"hush", {{pucker, 0.5}, {browUp, 0.4}, {squint, 0.25}}},
    // ---- low ----
    {"sad", {{browSad, 0.9}, {frown, 0.8}, {blink, 0.18}}},
    {"wistful", {{smile, 0.15}, {browSad, 0.55}, {blink, 0.35}, {browUp, 0.15}}},
    {"letdown", {{browSad, 0.5}, {frown, 0.55}, {blink, 0.3}, {press, 0.35}}},
    {"hurt", {{browSad, 0.8}, {browDown, 0.35}, {frown, 0.4}, {squint, 0.35}, {press, 0.3}}},
    {"troubled", {{browSad, 0.4}, {browDown, 0.45}, {frown, 0.25}, {blink, 0.12}}},
    {"worried", {{browSad, 0.75}, {frown, 0.3}, {wide, 0.15}}},
    {"concern", {{browSad, 0.6}, {browDown, 0.3}, {press, 0.25}, {squint, 0.15}}},
    {"pity", {{browSad, 0.85}, {frown, 0.3}, {squint, 0.25}, {press, 0.3}}},
    {"plead", {{browSad, 1}, {browUp, 0.5}, {wide, 0.35}, {mouthOpen, 0.12}}},
    {"lost", {{browSad, 0.5}, {browUp, 0.35}, {mouthOpen, 0.12}, {wide, 0.2}}},
    {"grief", {{browSad, 1}, {blink, 0.4}, {press, 0.75}, {frown, 0.4}, {pucker, 0.15}}},
    {"brave", {{browSad, 0.8}, {smile, 0.3}, {press, 0.5}, {blink, 0.2}}},
    {"tearful", {{browSad, 0.9}, {squint, 0.4}, {frown, 0.5}, {pout, 0.5}, {blink, 0.25}}},
    {"cry", {{browSad, 1}, {frown, 0.8}, {stretch, 0.6}, {mouthOpen, 0.3}, {bare, 0.3}, {squint, 0.7}, {blink, 0.6}}},
    {"sob", {{browSad, 1}, {frown, 0.6}, {stretch, 0.8}, {mouthOpen, 0.5}, {bare, 0.4}, {squint, 0.9}, {blink, 0.8}}},
    {"despair", {{browSad, 1}, {frown, 0.7}, {mouthOpen, 0.2}, {blink, 0.35}, {stretch, 0.3}}},
    {"dread", {{browSad, 0.8}, {browUp, 0.3}, {wide, 0.5}, {frown, 0.3}, {press, 0.3}, {irisSmall, 0.3}}},
    {"resigned", {{browSad, 0.5}, {blink, 0.45}, {press, 0.35}, {browUp, 0.2}}},
    {"tired", {{blink, 0.5}, {browSad, 0.3}, {frown, 0.2}}},
    {"weary", {{blink, 0.62}, {browSad, 0.5}, {frown, 0.3}, {mouthOpen, 0.08}}},
    {"numb", {{blink, 0.3}, {mouthOpen, 0.1}, {frown, 0.12}}},
    {"bored", {{blink, 0.38}, {frown, 0.25}, {browDown, 0.1}}},
    {"pout", {{pout, 1}, {browSad, 0.4}, {browDown, 0.15}}},
    {"sulk", {{pout, 0.8}, {browDown, 0.5}, {frown, 0.3}, {blink, 0.15}}},
    // ---- eyes shut ----
    {"asleep", {{blink, 1}, {mouthOpen, 0.07}, {browSad, 0.1}}},
    {"peace", {{blink, 1}, {smile, 0.2}}},
    {"out", {{blink, 1}, {mouthOpen, 0.18}, {browSad, 0.25}}},
    {"yawn", {{mouthOpen, 1}, {blink, 0.9}, {squint, 0.5}, {browUp, 0.35}, {pucker, 0.25}}},
    {"savour", {{smile, 0.4}, {blink, 0.85}, {browUp, 0.3}, {press, 0.3}}},
    // ---- set, and hot ----
    {"firm", {{browDown, 0.35}, {press, 0.6}, {smile, 0.12}}},
    {"resolve", {{press, 0.8}, {browDown, 0.4}, {squint, 0.25}}},
    {"stern", {{browDown, 0.5}, {frown, 0.2}}},
    {"focus", {{browDown, 0.45}, {squint, 0.3}, {frown, 0.12}}},
    {"grim", {{browDown, 0.55}, {frown, 0.55}, {press, 0.65}, {blink, 0.12}}},
    {"warn", {{browDown, 0.55}, {browSad, 0.25}, {wide, 0.35}, {press, 0.3}}},
    {"reproach", {{browDown, 0.25}, {browSad, 0.4}, {press, 0.45}, {frown, 0.25}}},
    {"blame", {{browDown, 0.7}, {browSad, 0.35}, {frown, 0.5}, {squint, 0.3}}},
    {"defiant", {{browDown, 0.5}, {press, 0.6}, {pout, 0.4}, {wide, 0.15}}},
    {"stubborn", {{browDown, 0.6}, {pout, 0.5}, {press, 0.3}}},
    {"miffed", {{browDown, 0.4}, {pucker, 0.6}, {blink, 0.3}, {browLeft, 0.3}}},
    {"indignant", {{browUp, 0.5}, {browDown, 0.3}, {mouthOpen, 0.3}, {wide, 0.3}, {frown, 0.3}}},
    {"impatient", {{browDown, 0.5}, {press, 0.45}, {blink, 0.2}, {frown, 0.25}, {browLeft, 0.35}}},
    {"fedup", {{blink, 0.4}, {browUp, 0.55}, {press, 0.4}, {frown, 0.3}}},
    {"annoyed", {{browDown, 0.6}, {squint, 0.35}, {press, 0.45}, {sneer, 0.15}}},
    {"bitter", {{browDown, 0.4}, {squint, 0.5}, {sneer, 0.3}, {frown, 0.4}, {smirkLeft, 0.2}}},
    {"contempt", {{smirkLeft, 0.6}, {sneer, 0.5}, {blink, 0.35}, {browLeft, 0.45}}},
    {"scorn", {{sneer, 0.8}, {smirkLeft, 0.6}, {squint, 0.4}, {mouthOpen, 0.08}, {browDown, 0.3}}},
    {"disgust", {{sneer, 1}, {browDown, 0.55}, {squint, 0.45}, {frown, 0.5}}},
    {"appalled", {{browUp, 0.5}, {browDown, 0.4}, {wide, 0.5}, {sneer, 0.5}, {mouthOpen, 0.25}, {frown, 0.4}}},
    {"glare", {{browDown, 0.9}, {wide, 0.4}, {press, 0.4}, {irisSmall, 0.35}}},
    {"menace", {{browDown, 0.8}, {smile, 0.4}, {bare, 0.5}, {squint, 0.5}, {irisSmall, 0.4}}},
    {"seethe", {{browDown, 1}, {squint, 0.6}, {press, 1}, {sneer, 0.25}, {irisSmall, 0.3}}},
    {"angry", {{browDown, 1}, {squint, 0.4}, {frown, 0.5}, {sneer, 0.35}}},
    {"snarl", {{sneer, 1}, {bare, 0.4}, {browDown, 0.9}, {mouthOpen, 0.22}, {stretch, 0.4}, {squint, 0.4}}},
    {"rage", {{browDown, 1}, {sneer, 0.6}, {bare, 0.6}, {stretch, 0.6}, {mouthOpen, 0.6}, {squint, 0.3}, {irisSmall, 0.4}}},
    {"command", {{browDown, 0.5}, {mouthOpen, 0.4}, {stretch, 0.2}, {wide, 0.15}}},
    {"shout", {{browDown, 0.7}, {mouthOpen, 0.9}, {bare, 0.4}, {stretch, 0.3}, {sneer, 0.2}, {squint, 0.2}}},
    // (out of their mind with hunger: nobody at home behind it)
    {"ravenous", {{wide, 0.8}, {irisSmall, 0.9}, {browDown, 0.35}, {mouthOpen, 0.34}, {bare, 0.45}, {stretch, 0.2}}},
    // ---- taken aback ----
    {"oh", {{browUp, 0.6}, {wide, 0.3}, {mouthOpen, 0.15}, {pucker, 0.3}}},
    {"surprise", {{browUp, 1}, {wide, 1}, {mouthOpen, 0.32}, {pucker, 0.4}, {irisSmall, 0.45}}},
    {"startled", {{browUp, 0.9}, {wide, 0.9}, {mouthOpen, 0.15}, {stretch, 0.3}, {irisSmall, 0.6}}},
    {"amazed", {{browUp, 1}, {wide, 0.8}, {mouthOpen, 0.5}, {smile, 0.3}}},
    {"wonder", {{browUp, 0.5}, {wide, 0.4}, {mouthOpen, 0.15}, {smile, 0.2}}},
    {"awe", {{browUp, 0.7}, {browSad, 0.3}, {wide, 0.6}, {mouthOpen, 0.3}}},
    {"disbelief", {{browLeft, 0.6}, {browDown, 0.3}, {mouthOpen, 0.25}, {squint, 0.2}, {wide, 0.1}}},
    {"stunned", {{wide, 0.6}, {mouthOpen, 0.14}, {browUp, 0.2}, {irisSmall, 0.3}}},
    {"shock", {{browUp, 1}, {browSad, 0.3}, {wide, 1}, {mouthOpen, 0.8}, {pucker, 0.2}, {irisSmall, 1}}},
    {"alarm", {{browUp, 0.6}, {browDown, 0.3}, {wide, 0.8}, {mouthOpen, 0.35}, {irisSmall, 0.5}}},
    {"urgent", {{browDown, 0.3}, {browSad, 0.5}, {wide, 0.5}, {mouthOpen, 0.3}, {stretch, 0.25}}},
    {"steady", {{wide, 0.6}, {browSad, 0.7}, {browUp, 0.3}, {press, 0.85}, {irisSmall, 0.4}}},
    {"fear", {{browUp, 0.7}, {browSad, 0.9}, {wide, 1}, {stretch, 0.7}, {bare, 0.4}, {mouthOpen, 0.2}, {irisSmall, 0.8}}},
    {"panic", {{browSad, 0.9}, {browUp, 0.5}, {wide, 0.9}, {mouthOpen, 0.4}, {stretch, 0.4}, {irisSmall, 0.7}}},
    {"horror", {{browUp, 0.6}, {browSad, 1}, {wide, 1}, {mouthOpen, 0.55}, {bare, 0.3}, {stretch, 0.5}, {sneer, 0.2}, {irisSmall, 1}}},
    {"terror", {{browUp, 0.8}, {browSad, 1}, {wide, 1}, {mouthOpen, 0.9}, {bare, 0.35}, {stretch, 0.8}, {irisSmall, 1}}},
    // ---- the body at work ----
    {"effort", {{browDown, 0.75}, {squint, 0.6}, {stretch, 0.85}, {bare, 0.6}, {sneer, 0.2}}},
    {"strain", {{browDown, 1}, {squint, 0.85}, {blink, 0.35}, {stretch, 1}, {bare, 0.9}, {sneer, 0.3}}},
    {"grit", {{browDown, 0.6}, {browSad, 0.3}, {squint, 0.6}, {stretch, 0.5}, {bare, 0.7}}},
    {"puff", {{puff, 1}, {pucker, 0.45}, {press, 0.2}, {browSad, 0.35}, {blink, 0.12}}},
    {"breath", {{mouthOpen, 0.22}, {browSad, 0.15}}},
    {"sigh", {{blink, 0.6}, {mouthOpen, 0.12}, {pucker, 0.35}, {puff, 0.3}, {browUp, 0.3}, {browSad, 0.2}}},
    {"cold", {{stretch, 0.65}, {bare, 0.55}, {browSad, 0.6}, {squint, 0.35}}},
    {"sleepy", {{blink, 0.7}, {browUp, 0.3}, {mouthOpen, 0.06}}},
    {"dizzy", {{blink, 0.4}, {browSad, 0.4}, {browLeft, 0.3}, {mouthOpen, 0.2}, {squint, 0.2}}},
    {"ill", {{browSad, 0.6}, {blink, 0.45}, {frown, 0.35}, {mouthOpen, 0.1}, {squint, 0.2}}},
    {"sick", {{browSad, 0.6}, {sneer, 0.3}, {frown, 0.5}, {puff, 0.4}, {blink, 0.3}, {press, 0.4}}},
    {"sour", {{pucker, 0.6}, {squint, 0.8}, {browDown, 0.6}, {sneer, 0.4}, {blink, 0.3}}},
    // ---- struck ----
    {"wince", {{browDown, 0.8}, {browSad, 0.4}, {squint, 1}, {blink, 0.75}, {stretch, 0.9}, {bare, 0.7}, {sneer, 0.3}}},
    {"pain", {{browSad, 0.8}, {browDown, 0.5}, {squint, 0.8}, {blink, 0.45}, {stretch, 0.7}, {mouthOpen, 0.5}, {bare, 0.5}, {sneer, 0.2}}},
    {"dazed", {{blink, 0.45}, {mouthOpen, 0.18}, {browSad, 0.5}, {browUp, 0.2}}},
    // ---- the mouth at something ----
    {"whistle", {{pucker, 1}, {puff, 0.25}, {browUp, 0.3}}},
    {"ooh", {{pucker, 0.7}, {mouthOpen, 0.25}, {browUp, 0.6}, {wide, 0.3}}},
    {"kiss", {{pucker, 1}, {blink, 0.7}, {browUp, 0.15}, {pout, 0.3}}},
    {"sip", {{pucker, 0.8}, {blink, 0.3}}},
    {"chew", {{pucker, 0.35}, {puff, 0.35}, {mouthOpen, 0.04}, {squint, 0.1}}},
    {"bite", {{mouthOpen, 0.6}, {browUp, 0.2}}},
    {"sing", {{mouthOpen, 0.5}, {browUp, 0.5}, {browSad, 0.3}, {pucker, 0.2}}},
    {"call", {{mouthOpen, 0.7}, {browUp, 0.5}, {pucker, 0.2}, {wide, 0.15}}},
  };
  static const Named<Mix> all = [] {
    Named<Mix> m;
    for (const Row& row : rows) {
      Mix mix{};
      for (const Share& s : row.mix) mix[s.shape] = s.much;
      m.emplace_back(row.name, mix);
    }
    return m;
  }();
  return all;
}

const List<FaceName>& FACE_NAMES() {
  static const List<FaceName> all = [] {
    List<FaceName> names;
    for (const auto& [name, mix] : EXPRESSIONS()) names.push_back(name);
    return names;
  }();
  return all;
}

const Named<List<FaceName>>& EXPRESSION_FAMILIES() {
  // the expressions by kind, in the order of the table: each family runs from the name given here to the next one's
  static constexpr struct { std::string_view family, first; } from[] = {
    {"at ease", "neutral"},
    {"with a twist", "smirk"},
    {"a mind at work", "listen"},
    {"on guard", "wary"},
    {"low", "sad"},
    {"eyes shut", "asleep"},
    {"set and hot", "firm"},
    {"taken aback", "oh"},
    {"the body", "effort"},
    {"struck", "wince"},
    {"the mouth", "whistle"},
  };
  static const Named<List<FaceName>> all = [] {
    const auto& names = FACE_NAMES();
    const auto starts = [&](size_t i) { return i < std::size(from) ? std::find(names.begin(), names.end(), from[i].first) : names.end(); };
    Named<List<FaceName>> f;
    for (size_t i = 0; i < std::size(from); i++) f.emplace_back(from[i].family, List<FaceName>(starts(i), starts(i + 1)));
    return f;
  }();
  return all;
}

const Named<Glance>& GLANCES() {
  static constexpr struct { std::string_view name; Glance glance; } rows[] = {
    {"dreamy", {.look = V2{0.3, 0.5}, .hold = 0.85, .dart = 0.4}},
    {"relish", {.dart = 0.4}},
    {"sly", {.look = V2{0.6, 0}, .hold = 0.7}},
    {"listen", {.dart = 0.4}},
    {"intent", {.dart = 0.2}},
    {"thinking", {.look = V2{0.5, 0.45}, .hold = 0.8, .dart = 0.5}},
    {"ponder", {.look = V2{-0.35, -0.5}, .hold = 0.8, .dart = 0.4}},
    {"consider", {.look = V2{0.4, -0.2}, .hold = 0.6}},
    {"puzzled", {.look = V2{0.5, -0.15}, .hold = 0.6, .dart = 1.3}},
    {"confused", {.dart = 1.8}},
    {"skeptic", {.look = V2{0.5, 0}, .hold = 0.8, .dart = 0.5}},
    {"recall", {.look = V2{0.45, 0.4}, .hold = 0.8, .dart = 0.4}},
    {"realise", {.dart = 0, .blinks = 0.3}},
    {"reading", {.look = V2{0, -0.7}, .hold = 1, .dart = 0.6}},
    {"peer", {.dart = 0.3}},
    {"rote", {.dart = 0, .blinks = 0.6}},
    {"blank", {.dart = 0, .blinks = 0.3}},
    {"suspicious", {.look = V2{0.55, 0}, .hold = 0.85, .dart = 0.4}},
    {"evasive", {.look = V2{0.7, -0.15}, .hold = 0.75, .dart = 1.5}},
    {"uneasy", {.dart = 2}},
    {"nervous", {.dart = 3, .blinks = 2}},
    {"hesitant", {.look = V2{0.3, -0.3}, .hold = 0.5}},
    {"caught", {.look = V2{0.2, -0.6}, .hold = 0.9, .blinks = 0.5}},
    {"sheepish", {.look = V2{0.6, -0.2}, .hold = 0.6}},
    {"shy", {.look = V2{0.4, -0.5}, .hold = 0.7}},
    {"abashed", {.look = V2{0.2, -0.7}, .hold = 0.85}},
    {"sorry", {.dart = 0.4}},
    {"guilty", {.look = V2{0.5, -0.5}, .hold = 0.8}},
    {"ashamed", {.look = V2{0, -0.8}, .hold = 0.95}},
    {"wistful", {.look = V2{0.4, 0.1}, .hold = 0.85, .dart = 0.3}},
    {"letdown", {.look = V2{0.2, -0.4}, .hold = 0.6}},
    {"hurt", {.look = V2{0.5, -0.2}, .hold = 0.6}},
    {"troubled", {.look = V2{0.15, -0.55}, .hold = 0.7}},
    {"concern", {.dart = 0.4}},
    {"plead", {.dart = 0.3}},
    {"lost", {.dart = 2.2}},
    {"grief", {.look = V2{0.1, -0.7}, .hold = 0.9, .dart = 0.3}},
    {"tearful", {.look = V2{0, -0.4}, .hold = 0.5}},
    {"despair", {.look = V2{0, -0.5}, .hold = 0.8, .dart = 0.3}},
    {"dread", {.dart = 0.3, .blinks = 0.5}},
    {"resigned", {.look = V2{0.2, -0.5}, .hold = 0.7}},
    {"weary", {.look = V2{0, -0.3}, .hold = 0.6, .dart = 0.5}},
    {"numb", {.dart = 0, .blinks = 0.25}},
    {"sulk", {.look = V2{0.7, -0.2}, .hold = 0.85}},
    {"firm", {.dart = 0.3}},
    {"resolve", {.dart = 0.2}},
    {"warn", {.dart = 0.2}},
    {"reproach", {.dart = 0, .blinks = 0.5}},
    {"miffed", {.look = V2{0.6, 0.1}, .hold = 0.6}},
    {"fedup", {.look = V2{0.3, 0.9}, .hold = 0.5}},
    {"bitter", {.look = V2{0.6, -0.1}, .hold = 0.6}},
    {"contempt", {.look = V2{0, -0.3}, .hold = 0.8, .dart = 0.3}},
    {"glare", {.dart = 0, .blinks = 0.3}},
    {"menace", {.dart = 0, .blinks = 0.3}},
    {"seethe", {.dart = 0.2, .blinks = 0.5}},
    {"wonder", {.dart = 0.5}},
    {"awe", {.look = V2{0, 0.5}, .hold = 1, .dart = 0.3, .blinks = 0.4}},
    {"ravenous", {.dart = 0, .blinks = 0.1}},
    {"stunned", {.dart = 0, .blinks = 0}},
    {"steady", {.dart = 0.3}},
    {"panic", {.dart = 3, .blinks = 1.5}},
    {"horror", {.dart = 0, .blinks = 0}},
    {"terror", {.dart = 0, .blinks = 0}},
    {"sleepy", {.look = V2{0, -0.3}, .hold = 0.8, .dart = 0.3}},
    {"dizzy", {.dart = 2.5}},
    {"ill", {.look = V2{0, -0.3}, .hold = 0.7, .dart = 0.5}},
    {"sick", {.look = V2{0.3, -0.5}, .hold = 0.7}},
  };
  static const Named<Glance> all = [] {
    Named<Glance> g;
    for (const auto& row : rows) g.emplace_back(row.name, row.glance);
    return g;
  }();
  return all;
}

const FaceKey* faceAt(const FaceTrack* track, double time, bool loop) {
  if (!track || track->keys.empty()) return nullptr;
  const FaceKey* at = loop ? &track->keys.back() : &track->keys.front();
  for (const FaceKey& key : track->keys) if (key.t <= time + 1e-6) at = &key;
  return at;
}

namespace {

/** The shapes an expression is mixed of: those of the head, and the small iris. */
constexpr int MIXED = HEAD_SHAPE_COUNT + 1;
constexpr FaceShape mixed(int k) { return k < HEAD_SHAPE_COUNT ? static_cast<FaceShape>(k) : FaceShape::irisSmall; }

/** The same shape as a face of the other side wears it: those of one side have each their twin of the other. */
constexpr FaceShape other(FaceShape s) {
  using enum FaceShape;
  switch (s) {
    case browLeft: return browRight;
    case browRight: return browLeft;
    case smirkLeft: return smirkRight;
    case smirkRight: return smirkLeft;
    case winkLeft: return winkRight;
    case winkRight: return winkLeft;
    default: return s;
  }
}

}  // namespace

Expression::Expression(Object3D* root, Opt<double> seed) : root(root) {
  chance = toUint(seed ? *seed : anySeed());
  if (!chance) chance = 1;
  lid.wait = 0.5 + 3.5 * rand();
  refresh();
}

// a small repeatable source of chance, so two people do not blink together and a test can
double Expression::rand() {
  const uint32_t s = chance += 0x6d2b79f5;
  uint32_t t = (s ^ s >> 15) * (1 | s);
  t = (t + (t ^ t >> 7) * (61 | t)) ^ t;
  return (t ^ t >> 14) / 4294967296.0;
}

bool Expression::has(Object3D* root) {
  bool found = false;
  root->traverse([&](Object3D* o) {
    if (const Mesh* mesh = dynamic_cast<const Mesh*>(o)) for (const auto& [name, at] : mesh->morphTargetDictionary) found = found || includes(FACE_SHAPES, name);
  });
  return found;
}

void Expression::refresh() {
  targets.clear();
  head = nullptr;
  root->traverse([&](Object3D* o) {
    if (o->name == "Head" && !head) head = o;
    Mesh* mesh = dynamic_cast<Mesh*>(o);
    if (!mesh) return;
    Target t{mesh, {}};
    for (int k = 0; k < FACE_SHAPE_COUNT; k++) {
      const int* at = mesh->morphTargetDictionary.find(FACE_SHAPES[k]);
      t.at[k] = at ? *at : -1;
    }
    if (std::any_of(t.at.begin(), t.at.end(), [](int i) { return i >= 0; })) targets.push_back(t);
  });
  show();
}

void Expression::blink() {
  if (lid.t < 0) lid.t = 0;
}

double Expression::say(const Str& text, Opt<double> seconds) {
  auto [sounds, length] = speechOf(text);
  line.reset();
  if (sounds.empty()) return 0;
  const double len = seconds ? *seconds : length * SPEECH_PACE;
  line = Line{std::move(sounds), 0, len / length};
  return len;
}

void Expression::wear(const List<Worn>& faces, double over) {
  face = faces.empty() ? Opt<FaceName>() : Opt<FaceName>(faces[0].face), amount = faces.empty() ? 1 : faces[0].amount;
  also.clear(), way.reset();
  for (size_t i = 1; i < faces.size(); i++) also.push_back({faces[i].face, clamp(faces[i].amount, 0, 1)});
  if (over > 0) way = Way{worn, 0, over};
}

void Expression::lookAt(const Opt<Vec3>& point, bool firm, bool far) {
  target = point;
  this->firm = firm, this->far = far;
}

void Expression::act(const ActedClip& clip, double time, bool loop, Opt<double> round) {
  const FaceTrack* track = acting && clip.clip ? clip.face : nullptr;
  auto& p = playing;
  if (clip.clip != p.clip) p.clip = clip.clip, p.round = 0;
  else if (time < p.time - 1e-4) p.round++;
  if (round) p.round = max(0, floor(*round));
  p.time = time;
  const double rounds = loop && track && track->rounds ? either(*track->rounds, 1) : 1;
  const FaceKey* key = faceAt(track, mod(p.round, rounds) * (clip.clip ? clip.duration : 0) + time, loop);
  if (key == cued) return;
  // a new look on the face is often begun with a blink
  if (key && (key->blink || (cue && key->face != cue->face && rand() < 0.35))) blink();
  cued = key;
  if (key) cue = *key;
  else cue.reset();
}

void Expression::settle() {
  update(0, true);
}

void Expression::update(double dt, bool now) {
  using S = FaceShape;
  if (!on && !now) return;
  // ---- the expression: the one held, else the clip's, over the mood ----
  const FaceName name = face ? *face : cue ? cue->face : FaceName("neutral");
  const double much = clamp(face ? amount : cue ? cue->amount.value_or(1) : 1, 0, 1);
  const Mix &ask = EXPRESSIONS().at(name), &rest = EXPRESSIONS().at(mood);
  const double own = name == "neutral" ? 0 : much;
  double held = own;
  if (face) for (const Worn& a : also) held += a.face == "neutral" ? 0 : a.amount;
  held = min(1, held);
  // (one that was given its time goes evenly from the face there was)
  if (now) way.reset();
  if (way) way->t += dt;
  const double k0 = way ? clamp(way->t / way->over, 0, 1) : 1, come = way ? k0 * k0 * k0 * (10 - 15 * k0 + 6 * k0 * k0) : 1;
  const double tau = face || !cue ? 0.08 : cue->ease.value_or(0.08);
  for (int k = 0; k < MIXED; k++) {
    const S from = side == Side::R ? other(mixed(k)) : mixed(k);
    double sum = ask[from] * own;
    if (face) for (const Worn& a : also) sum += EXPRESSIONS().at(a.face)[from] * a.amount;
    const double goal = sum + rest[from] * (1 - held), was = way ? way->from[k] : worn[k];
    if (way) {
      worn[k] = static_cast<float>(was + (goal - was) * come);
      continue;
    }
    // (a face lets go more slowly than it takes hold)
    worn[k] = static_cast<float>(now ? goal : was + (goal - was) * (1 - exp(-dt / (goal > was ? tau : 1.8 * tau + 0.05))));
  }
  if (way && way->t >= way->over) way.reset();
  const auto worn = [&](S s) { return this->worn[s == S::irisSmall ? HEAD_SHAPE_COUNT : static_cast<int>(s)] + shapes[s]; };

  // ---- words: a syllable is one opening of the mouth; a few of them, then the lips rest ----
  double say = 0, round = 0, wide = 0, shutLips = 0;
  if (line) {
    line->t += dt;
    double t = line->t / line->pace;
    size_t i = 0;
    while (i < line->sounds.size() && t >= line->sounds[i].len) t -= line->sounds[i++].len;
    if (i == line->sounds.size()) line.reset();
    else {
      const Sound& s = line->sounds[i];
      say = SPEECH * 1.25 * s.open, round = s.round, wide = s.wide, shutLips = s.shut ? 1 : 0;
    }
    syllable.t = syllable.len = syllable.left = 0;
  } else if (talking || (cue && cue->talk)) {
    auto& s = syllable;
    s.t += dt;
    while (s.t >= s.len) {
      s.t -= s.len;
      if (s.left > 0) {
        s.left--;
        s.len = 0.12 + 0.12 * rand();
        s.peak = SPEECH * (0.3 + 0.7 * rand());
      } else {
        s.left = 2 + floor(5 * rand());
        s.len = 0.12 + 0.3 * rand();
        s.peak = 0;
      }
    }
    const double e = sin((PI * s.t) / s.len);
    say = s.peak * e * e;
  } else syllable.t = syllable.len = syllable.left = 0;
  const double quickly = dt > 0 ? 1 - exp(-dt / 0.035) : 0;
  said += (say - said) * quickly;
  lips.round += (round - lips.round) * quickly;
  lips.wide += (wide - lips.wide) * quickly;
  lips.shut += (shutLips - lips.shut) * quickly;
  lips.talk += ((line ? 1 : 0) - lips.talk) * quickly;

  // ---- lids: shut fast, open slower ----
  double lids = 0;
  auto& l = lid;
  const Glance* glance = glancing && held > 0 ? GLANCES().find(name) : nullptr;
  if (l.t < 0 && blinking) {
    l.wait -= dt * (glance ? glance->blinks.value_or(1) : 1);
    if (l.wait <= 0) l.t = 0;
  }
  if (l.t >= 0) {
    l.t += dt;
    if (l.t < 0.06) lids = l.t / 0.06;
    else if (l.t < 0.09) lids = 1;
    else if (l.t < 0.21) lids = 1 - smoothstep(0.09, 0.21, l.t);
    else {
      l.t = -1;
      // now and then two in a row
      l.wait = rand() < 0.15 ? 0.12 : 1.8 + 4 * rand();
    }
  }

  // ---- eyes: where they are told to look, or the point they hold; and about that, small jumps of their own ----
  auto& z = gaze;
  const bool sent = cue && cue->look;
  double tx = sent ? (*cue->look)[0] : look.x, ty = sent ? (*cue->look)[1] : look.y;
  bool hold = false;
  if (target && head && (firm || !sent)) {
    // the point as the head sees it: so far to its left, so far up
    const Vec3 v = target->clone().applyMatrix4(head->matrixWorld.clone().invert()).sub(eyeAt);
    const double yaw = atan2(v.x, v.z), pitch = atan2(v.y, hyp(v.x, v.z));
    const double x = yaw / GAZE.side, y = pitch / (pitch > 0 ? GAZE.up : GAZE.down);
    // (a point they cannot reach is let go, and taken up again once it is well within reach)
    z.lost = !far && max(abs(x), abs(y)) > (z.lost ? 1.15 : 1.6);
    if (!z.lost) tx = x, ty = y, hold = true;
  }
  const double dart = cue && cue->dart ? *cue->dart : glance ? glance->dart.value_or(1) : 1;
  const V2* aside = !hold && !sent && glance && glance->look ? &*glance->look : nullptr;
  // (eyes that an expression sends off go there as it begins)
  if (z.of != name) {
    z.of = name, z.away = true;
    if (aside) z.wait = max(z.wait, 0.7);
  }
  if (aside && z.away) tx += (side == Side::R ? -1 : 1) * (*aside)[0] * held * come, ty += (*aside)[1] * held * come;
  if (wandering && dart > 0) {
    z.wait -= dt * (hold ? 0.6 : 1) * max(0.5, dart);
    if (z.wait <= 0) {
      // and come back now and then to whoever is there
      if (aside) z.away = rand() < glance->hold.value_or(0.75);
      // mostly back to where they were looking, or near it; now and then well aside
      const double r = rand(), far = (hold ? 0.12 : r < 0.4 ? 0 : r < 0.85 ? 0.3 : 0.7) * min(1.5, dart), a = rand() * 2 * PI;
      z.ox = far * cos(a);
      z.oy = 0.5 * far * sin(a);
      const double r1 = rand(), r2 = rand();
      z.wait = 0.5 + 2.6 * r1 * r2 + (far == 0 ? 0.8 : 0);
      // a long jump takes a blink with it
      if (far > 0.5 && rand() < 0.5) blink();
    }
  } else z.ox = z.oy = 0, z.away = true;
  double gx = clamp(tx + z.ox, -1, 1), gy = clamp(ty + z.oy, -1, 1);
  // (as far to the side as they go, eyes do not also go as far up as they go)
  const double far = hyp(gx, gy) / 1.15, quick = now ? 1 : 1 - exp(-dt / 0.028);
  if (far > 1) gx /= far, gy /= far;
  z.x += (gx - z.x) * quick;
  z.y += (gy - z.y) * quick;

  // ---- together ----
  auto& o = shown.shapes;
  shown.mouth = max(clamp(mouth, 0, 1), said);
  shown.eyes = max(clamp(eyes, 0, 1), lids);
  shown.look = {z.x, z.y};
  // (the mouth of an expression is the least it is open: words open it further, but for the sounds that shut the lips;
  // and a mouth held wide gives some of that up while there is a line to say, or the words are lost in it)
  const double part = (1 - 0.95 * lips.shut) * (1 - 0.45 * lips.talk), held0 = worn(S::mouthOpen) * part;
  o[S::mouthOpen] = clamp(max(held0, shown.mouth, held0 + 0.6 * said), 0, 1);
  // the upper lid goes down with eyes that look down, and up with eyes that look up
  const double shut = clamp(max(worn(S::blink) + 0.3 * max(0, -z.y), shown.eyes), 0, 1);
  o[S::blink] = shut;
  // (lids that shut, shut: what holds them apart or narrows them lets go as they do)
  // (and an eye that winks is shut by the wink alone: under a blink it lets go too)
  o[S::winkLeft] = clamp(worn(S::winkLeft), 0, 1) * (1 - shut);
  o[S::winkRight] = clamp(worn(S::winkRight), 0, 1) * (1 - shut);
  const double open = (1 - shut) * (1 - max(o[S::winkLeft], o[S::winkRight]));
  // (cheeks that a smile pushes up take the lower lids with them: one that does not reach the eyes is put on)
  const double glad = clamp(max(worn(S::smile), 0.6 * max(worn(S::smirkLeft), worn(S::smirkRight))), 0, 1);
  o[S::squint] = clamp(worn(S::squint) + 0.25 * glad * (1 - clamp(worn(S::squint), 0, 1)), 0, 1) * open;
  o[S::wide] = clamp(worn(S::wide) + 0.35 * max(0, z.y), 0, 1) * open;
  for (S s : {S::smile, S::frown, S::stretch, S::pucker, S::sneer, S::browUp, S::browDown, S::browSad, S::browLeft, S::browRight, S::smirkLeft, S::smirkRight, S::puff, S::irisSmall}) o[s] = clamp(worn(s), 0, 1);
  // (a mouth that opens lets the air out)
  o[S::puff] *= 1 - smoothstep(0.05, 0.35, o[S::mouthOpen]);
  // (lips pressed together, or pushed out, give as the mouth opens to speak)
  o[S::press] = clamp(worn(S::press), 0, 1) * (1 - 0.7 * said);
  o[S::pout] = clamp(worn(S::pout), 0, 1) * (1 - 0.5 * said);
  // (a smile that opens shows its teeth: the upper lip goes up off them as the jaw goes down)
  o[S::bare] = clamp((worn(S::bare) + 0.75 * glad * smoothstep(0.02, 0.3, o[S::mouthOpen])) * (1 - 0.95 * lips.shut), 0, 1);
  // (a line's own lips over the expression's: round for an o, wide for an e)
  o[S::pucker] = clamp(o[S::pucker] + 0.75 * lips.round, 0, 1);
  o[S::stretch] = clamp(o[S::stretch] + 0.5 * lips.wide, 0, 1);
  o[S::lookLeft] = max(0, z.x) + shapes[S::lookLeft];
  o[S::lookRight] = max(0, -z.x) + shapes[S::lookRight];
  o[S::lookUp] = max(0, z.y) + shapes[S::lookUp];
  o[S::lookDown] = max(0, -z.y) + shapes[S::lookDown];
  // a small iris turns with the eye
  o[S::irisSmallLeft] = o[S::irisSmall] * o[S::lookLeft];
  o[S::irisSmallRight] = o[S::irisSmall] * o[S::lookRight];
  o[S::irisSmallUp] = o[S::irisSmall] * o[S::lookUp];
  o[S::irisSmallDown] = o[S::irisSmall] * o[S::lookDown];
  show();
}

void Expression::show() {
  for (const Target& t : targets)
    for (int k = 0; k < FACE_SHAPE_COUNT; k++) if (t.at[k] >= 0) t.mesh->morphTargetInfluences[t.at[k]] = shown.shapes[k];
}

}  // namespace fx
