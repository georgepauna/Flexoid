#include "letters.h"

namespace fx {

/**
 * Letters without what stands on or under them: what Unicode's decomposition (NFD) does to them, written out, since
 * there are no tables of Unicode's here. Each word is a letter and every letter there is that is made on it.
 */
static constexpr std::string_view MADE[] = {
  ";; aÀÁÂÃÄÅàáâãäåĀāĂăĄąǍǎǞǟǠǡǺǻȀȁȂȃȦȧḀḁẠạẢảẤấẦầẨẩẪẫẬậẮắẰằẲẳẴẵẶặÅ bḂḃḄḅḆḇ cÇçĆćĈĉĊċČčḈḉ dĎďḊḋḌḍḎḏḐḑḒḓ",
  "eÈÉÊËèéêëĒēĔĕĖėĘęĚěȄȅȆȇȨȩḔḕḖḗḘḙḚḛḜḝẸẹẺẻẼẽẾếỀềỂểỄễỆệ fḞḟ gĜĝĞğĠġĢģǦǧǴǵḠḡ hĤĥȞȟḢḣḤḥḦḧḨḩḪḫẖ iÌÍÎÏìíîïĨĩĪīĬĭĮįİǏǐȈȉȊȋḬḭḮḯỈỉỊị jĴĵǰ kĶķǨǩḰḱḲḳḴḵK",
  "lĹĺĻļĽľḶḷḸḹḺḻḼḽ mḾḿṀṁṂṃ nÑñŃńŅņŇňǸǹṄṅṆṇṈṉṊṋ oÒÓÔÕÖòóôõöŌōŎŏŐőƠơǑǒǪǫǬǭȌȍȎȏȪȫȬȭȮȯȰȱṌṍṎṏṐṑṒṓỌọỎỏỐốỒồỔổỖỗỘộỚớỜờỞởỠỡỢợ pṔṕṖṗ rŔŕŖŗŘřȐȑȒȓṘṙṚṛṜṝṞṟ",
  "sŚśŜŝŞşŠšȘșṠṡṢṣṤṥṦṧṨṩ tŢţŤťȚțṪṫṬṭṮṯṰṱẗ uÙÚÛÜùúûüŨũŪūŬŭŮůŰűŲųƯưǓǔǕǖǗǘǙǚǛǜȔȕȖȗṲṳṴṵṶṷṸṹṺṻỤụỦủỨứỪừỬửỮữỰự vṼṽṾṿ wŴŵẀẁẂẃẄẅẆẇẈẉẘ xẊẋẌẍ yÝýÿŶŷŸȲȳẎẏẙỲỳỴỵỶỷỸỹ",
  "zŹźŻżŽžẐẑẒẓẔẕ",
};

/** The bytes the letter that begins with this one has in UTF-8. */
static size_t lengthOf(char c) {
  const auto b = static_cast<uint8_t>(c);
  return b < 0xc0 ? 1 : b < 0xe0 ? 2 : b < 0xf0 ? 3 : 4;
}

/** The plain letter of each letter with a mark. */
static std::unordered_map<std::string_view, char> plainLetters() {
  std::unordered_map<std::string_view, char> plain;
  for (const std::string_view line : MADE) {
    char letter = 0;
    for (size_t i = 0; i < line.size();) {
      if (line[i] == ' ') { letter = 0, i++; continue; }
      if (!letter) { letter = line[i++]; continue; }
      const size_t n = lengthOf(line[i]);
      plain[line.substr(i, n)] = letter;
      i += n;
    }
  }
  return plain;
}

Str unmarked(std::string_view text) {
  static const auto plain = plainLetters();
  Str out;
  for (size_t i = 0; i < text.size();) {
    const std::string_view c = text.substr(i, lengthOf(text[i]));
    const auto made = plain.find(c);
    // (and the mark by itself, an acute, whichever it was)
    if (made != plain.end()) out += made->second, out += "\u0301";
    else out += c;
    i += c.size();
  }
  return out;
}

}  // namespace fx
