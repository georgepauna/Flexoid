#pragma once
#include "types.h"

namespace fx::parts {

/** A slot and, optionally, a tag a part of it must carry. */
struct ClashSide { Str slot, tag; };

/** Two kinds of part that cannot be worn together. */
struct Clash {
  ClashSide a;
  ClashSide b;
  /** The side that comes off when both are asked for: 'a' or 'b'. */
  char drop;
  Str why;
};

/** What the catalogue cannot wear at once, found by looking: everything else is built to go together. */
const List<Clash>& CLASHES();

struct FoundClash { const Clash* clash; Str drop, keep; };
/** The clashes in a set of worn parts (null where a slot is empty), each with the slot that should come off. */
List<FoundClash> findClashes(const Named<const PartDef*>& worn);

}  // namespace fx::parts
