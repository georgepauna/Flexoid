#pragma once
#include "types.h"

/**
 * What the paint has to know of the body it is on: made by a species' `flesh`, asked for by its `paint`. `Traits.kept` alone
 * would not do: a coat is painted again (another colour, another pattern) with new traits and without being built again, so
 * what is kept lies beside them as well, by the sliders, the choices and the style the body was built from.
 */
namespace fx::animals {

namespace keeping {
Str keyOf(std::string_view id, const Traits& t);
void put(const Str& key, std::shared_ptr<void> what);
std::shared_ptr<void> get(const Str& key);
}  // namespace keeping

/** Keeps something by an animal; `id` says whose it is (one name to a type and a species). */
template <class T> T& keep(std::string_view id, const Traits& t, T v) {
  const auto made = std::make_shared<T>(std::move(v));
  keeping::put(keeping::keyOf(id, t), made);
  return *t.kept.set<std::shared_ptr<T>>(made);
}
/** What `keep` was given for a body like this one, null if nothing was. It is asked for at every place of a coat: only the first time it is looked for. */
template <class T> T* recall(std::string_view id, const Traits& t) {
  return t.kept.get<std::shared_ptr<T>>([&] { return std::static_pointer_cast<T>(keeping::get(keeping::keyOf(id, t))); }).get();
}

}  // namespace fx::animals
