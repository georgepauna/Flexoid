// The fingerprint of what is made (scripts/dev/hash.ts): the first 12 hex digits of the SHA-256 of arrays and words, one after
// the other. With FLEX_DUMP the numbers themselves go into that folder, by the hash, for `native/port.py dump`.
#pragma once
#include "../base.h"

namespace fx::test {

/** An array or a text, looked at where it lies: whatever it is taken from has to stay there until it is hashed. */
struct Data {
  const void* at;
  size_t bytes;
  /** How `native/port.py` reads it back: f float, d double, B byte, H 16 bits, I 32, i 32 with a sign, s text. */
  char kind;
  Data(const Floats& a) : Data(a.data(), a.size() * 4, 'f') {}
  Data(const Doubles& a) : Data(a.data(), a.size() * 8, 'd') {}
  Data(const std::vector<uint8_t>& a) : Data(a.data(), a.size(), 'B') {}
  Data(const std::vector<uint16_t>& a) : Data(a.data(), a.size() * 2, 'H') {}
  Data(const std::vector<uint32_t>& a) : Data(a.data(), a.size() * 4, 'I') {}
  Data(const std::vector<int32_t>& a) : Data(a.data(), a.size() * 4, 'i') {}
  Data(const Str& s) : Data(s.data(), s.size(), 's') {}
  Data(const void* at, size_t bytes, char kind) : at(at), bytes(bytes), kind(kind) {}
};

Str hash(const List<Data>& all);

/** A list of numbers that is one of doubles in TypeScript (`number[]`). */
template <class T> Doubles doubles(const std::vector<T>& a) { return Doubles(a.begin(), a.end()); }

/** Pieces that are gathered from here and there: what is not kept elsewhere is kept here until they are hashed. */
class Pieces {
  List<std::shared_ptr<const void>> kept;
 public:
  List<Data> all;
  Pieces& add(const Data& d) { all.push_back(d); return *this; }
  template <class T> Pieces& keep(T made) { auto p = std::make_shared<const T>(std::move(made)); kept.push_back(p); return add(*p); }
  /** Another array of 16 bits where the numbers are kept in 32. */
  Pieces& index(const std::vector<uint32_t>& ix, bool wide) { return wide ? add(ix) : keep(std::vector<uint16_t>(ix.begin(), ix.end())); }
  Str hash() const { return test::hash(all); }
};

}  // namespace fx::test
