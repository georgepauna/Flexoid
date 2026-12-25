#pragma once
#include "types.h"

/**
 * What the paint has to know of the body it is on: made by a species' `flesh`, asked for by its `paint`, which is told places
 * and traits and nothing of joints. A coat is painted again (another colour, another pattern) with new traits and without the
 * body being built again: `Animal::set` hands on what is kept here, and `Traits::kept` starts afresh.
 */
namespace fx::animals {

/** Keeps something by an animal: one of each type. */
template <class T> T& keep(const Traits& t, T v) { return t.told.set<T>(std::move(v)); }
/** What `keep` was given, null if nothing was. */
template <class T> T* recall(const Traits& t) { return t.told.find<T>(); }

}  // namespace fx::animals
