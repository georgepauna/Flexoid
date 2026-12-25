#pragma once
#include "data.h"

namespace fx::game {

/** A game build somebody wants: what `Flexoid::gameData` is given. */
struct BuildRequest {
  FlexoidConfig config;
  GameOptions game;
  int face = 0;
  List<CarryId> out;
};
/** What came of it: the build, or why there is none. */
struct BuildReply {
  std::shared_ptr<const GameData> data;
  Str error;
};

/**
 * Who makes game builds for characters that are not to wait for them (`Flexoid::Options.worker`): `threadWorker()` on a
 * thread of its own, `localWorker()` on this one. `done` is called on the thread that asked, from `turn()` (host.h), which
 * a game calls once a frame. Characters may share a worker; it does what it is asked in the order it is asked.
 */
struct BuildWorker {
  virtual ~BuildWorker() = default;
  virtual void build(BuildRequest wanted, std::function<void(const BuildReply&)> done) = 0;
};

/** What a request comes to, made here and now. */
BuildReply answer(const BuildRequest& wanted);

/** Builds on a thread of its own, which ends with the last who has the worker. */
std::shared_ptr<BuildWorker> threadWorker();

/**
 * A stand-in for a worker that builds on this thread, a moment later: for tests, and where another thread is not
 * to be had. The build blocks as it would without one; everything else behaves as with a real worker.
 */
std::shared_ptr<BuildWorker> localWorker();

}  // namespace fx::game
