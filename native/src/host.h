// What the library takes from whoever runs it (src/host.ts): a clock, dice, something done later. It has no clock and no
// dice of its own, the game has those, and what is to be done later waits until the game gives it its turn.
#pragma once
#include "base.h"

namespace fx {

/** From here on `anySeed` gives other seeds. */
void shake(double n);
/** A seed nobody chose. */
int anySeed();

/** What time it is, for `now`. */
void setClock(double ms);
/** Milliseconds on a clock that only goes forward. */
double now();

/** Something that will be there later. Whoever has a copy sees it come. */
template <class T> struct Later {
  struct State { bool done = false; Opt<T> value; Opt<Str> error; };
  std::shared_ptr<State> state = std::make_shared<State>();
  bool done() const { return state->done; }
  const Opt<T>& value() const { return state->value; }
  const Opt<Str>& error() const { return state->error; }
};
/** `how` is given what to call when it is there, and what to call when it went wrong. */
template <class T> Later<T> later(const std::function<void(std::function<void(T)> done, std::function<void(Str)> failed)>& how) {
  Later<T> l;
  how([s = l.state](T v) { s->value = std::move(v), s->done = true; }, [s = l.state](Str e) { s->error = std::move(e), s->done = true; });
  return l;
}
template <class T> Later<T> atOnce(T v) {
  Later<T> l;
  l.state->value = std::move(v), l.state->done = true;
  return l;
}

/** Run when whoever is calling is done, before anything else. */
void soon(std::function<void()> f);
/** Run once what is waiting has had its turn: a frame drawn. */
void nextTurn(std::function<void()> f);
/** Do what has been put off: once a frame, on the thread that put it off. */
void turn();

/** Say that something went wrong where nobody is waiting to hear it. */
void complain(Str what);
/** What went wrong so far, for the game to look at; it is empty again after. */
List<Str> complaints();

/** Text (it is UTF-8 here) as bytes, and back. */
std::vector<uint8_t> bytesOf(std::string_view text);
Str textOf(const std::vector<uint8_t>& bytes);

}  // namespace fx
