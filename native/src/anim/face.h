#pragma once
#include "gait.h"

namespace fx::anim {

/**
 * What each clip asks of the face while it plays: which expression from when, where the eyes go, whether the mouth
 * works at words (`EXPRESSIONS`, `FaceKey` in expression.h).
 *
 * EVERY clip has an entry in `FACES`: when a clip is added, say in face.cpp what its face does. A face is not one look
 * held: it changes as the clip goes, at the clip's own moments.
 * In a loop the last look runs on into the first, so a loop's rows need not begin at 0.
 */

/**
 * When a look begins: seconds into the clip, or one of the clip's marks and seconds from it (`{"strike", -0.12}`;
 * a third number takes the second or a later mark of that kind). In a face spread `over` several rounds of a loop,
 * a number of rounds (2.5: half-way through the third).
 */
struct FaceWhen {
  double t = 0;
  /** Which kind of mark that is counted from; empty: from the start. */
  std::string_view mark{};
  int which = 0;
  constexpr FaceWhen(double t) : t(t) {}
  constexpr FaceWhen(std::string_view mark, double after = 0, int which = 0) : t(after), mark(mark), which(which) {}
};
/** What there is to say of a look besides its name: the rest of a `FaceKey`. */
struct FaceMore {
  Opt<double> amount{};
  Opt<V2> look{};
  Opt<double> dart{};
  bool talk = false, blink = false;
  Opt<double> ease{};
};
struct FaceRow {
  FaceWhen when;
  /** An expression's name. */
  std::string_view face;
  FaceMore more{};
};
/** The rows of one clip. */
struct FaceRows {
  List<FaceRow> rows;
  /** Said where the times are in rounds of the loop: how many rounds they go over. */
  Opt<double> rounds;
  FaceRows() = default;
  FaceRows(std::initializer_list<FaceRow> rows, Opt<double> rounds = {}) : rows(rows), rounds(rounds) {}
};

/** What each clip asks of the face, as it was written down; `clipFace` gives it the clip's own times. */
const Named<FaceRows>& FACES();

/** The face a clip wears while it plays, in the clip's own seconds: its marks looked up, a loop's keys wrapped round it. */
FaceTrack clipFace(const Str& name, const ClipInfo& info);

/** A face track for the clip baked the other way round: the eyes go to the other side. */
FaceTrack mirrorFace(FaceTrack track);

}  // namespace fx::anim
