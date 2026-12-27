#pragma once
#include "../base.h"

namespace fx {

/**
 * Whole numbers from nought up, each with something said of it, in one stretch of memory: for what is asked some
 * hundred thousand times, where a map would take a piece of the heap for each. Nothing is taken out, and it is in no order.
 */
template <class V> class Flat {
  struct One { int64_t key = -1; V value{}; };
  List<One> all;
  size_t many = 0;
  int shift = 64;
  size_t home(int64_t key) const { return size_t(uint64_t(key) * 0x9E3779B97F4A7C15u >> shift); }
  void wide(size_t size) {
    List<One> was(size);
    was.swap(all);
    for (shift = 64; (size_t(1) << (64 - shift)) < size;) shift--;
    for (One& o : was) if (o.key >= 0) all[place(o.key)] = std::move(o);
  }
  size_t place(int64_t key) const {
    size_t i = home(key);
    while (all[i].key >= 0 && all[i].key != key) i = (i + 1) & (all.size() - 1);
    return i;
  }

 public:
  /** `expected`: how many there will be, about. */
  explicit Flat(size_t expected = 0) { size_t size = 16; while (size < 2 * expected) size *= 2; wide(size); }
  bool empty() const { return !many; }
  /** What is said of a number, null where nothing is. */
  const V* find(int64_t key) const { const One& o = all[place(key)]; return o.key < 0 ? nullptr : &o.value; }
  /** The same, said now where nothing was, and whether that was so. It holds until the next is put in. */
  std::pair<V&, bool> put(int64_t key, const V& value) {
    if (2 * (many + 1) > all.size()) wide(all.size() * 2);
    One& o = all[place(key)];
    const bool fresh = o.key < 0;
    if (fresh) o.key = key, o.value = value, many++;
    return {o.value, fresh};
  }
};

}  // namespace fx
