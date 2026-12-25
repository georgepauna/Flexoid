#include "serve.h"

#include <condition_variable>
#include <deque>
#include <mutex>
#include <thread>

#include "../Flexoid.h"
#include "../host.h"
#include "pack.h"

namespace fx::game {

BuildReply answer(const BuildRequest& wanted) {
  try {
    const Opt<int> face = wanted.face ? Opt<int>(wanted.face) : std::nullopt;
    return {.data = std::make_shared<const GameData>(Flexoid::gameData(wanted.config, wanted.game, face, {.ids = wanted.out})), .error = {}};
  } catch (const std::exception& e) {
    return {.data = nullptr, .error = e.what()};
  }
}

namespace {
/** A build somebody waits for, from the one thread to the other. */
struct Order {
  BuildRequest wanted;
  /** Only the thread that asked calls it. */
  std::function<void(const BuildReply&)> done;
  BuildReply reply;
  bool made = false, given = false;
  /** What the same thread asked for before this, for as long as it has not been given it. */
  std::weak_ptr<Order> before;
};

class ThreadWorker : public BuildWorker {
  /** What both threads have, for as long as either of them asks: whoever waits may outlive the worker. */
  struct Shared {
    std::mutex lock;
    std::condition_variable news;
    std::deque<std::shared_ptr<Order>> orders;
    std::unordered_map<std::thread::id, std::weak_ptr<Order>> last;
    bool ended = false;
  };
  std::shared_ptr<Shared> with = std::make_shared<Shared>();
  std::thread thread;

  static void serve(Shared& with) {
    std::unique_lock lock(with.lock);
    for (;;) {
      with.news.wait(lock, [&] { return with.ended || !with.orders.empty(); });
      if (with.ended) return;
      const std::shared_ptr<Order> order = std::move(with.orders.front());
      with.orders.pop_front();
      lock.unlock();
      BuildReply reply = answer(order->wanted);
      lock.lock();
      order->reply = std::move(reply), order->made = true;
    }
  }
  /** Looks once a turn whether it is made. (Two may be finished between one look and the next: the one asked for first is given first.) */
  static void wait(std::shared_ptr<Shared> with, std::shared_ptr<Order> order) {
    nextTurn([with = std::move(with), order = std::move(order)] {
      {
        const std::lock_guard lock(with->lock);
        if (with->ended) return;
        const std::shared_ptr<Order> before = order->before.lock();
        if (!order->made || (before && !before->given)) return wait(with, order);
        order->given = true;
      }
      order->done(order->reply);
    });
  }

 public:
  ThreadWorker() : thread([with = with] { serve(*with); }) {}
  /** Nobody is answered any more. What it is at has to be finished first, since a build cannot be broken off. */
  ~ThreadWorker() override {
    {
      const std::lock_guard lock(with->lock);
      with->ended = true;
      with->orders.clear();
    }
    with->news.notify_one();
    thread.join();
  }
  void build(BuildRequest wanted, std::function<void(const BuildReply&)> done) override {
    auto order = std::make_shared<Order>();
    order->wanted = std::move(wanted), order->done = std::move(done);
    {
      const std::lock_guard lock(with->lock);
      std::weak_ptr<Order>& last = with->last[std::this_thread::get_id()];
      order->before = std::exchange(last, order);
      with->orders.push_back(order);
    }
    with->news.notify_one();
    wait(with, std::move(order));
  }
};

struct LocalWorker : BuildWorker {
  void build(BuildRequest wanted, std::function<void(const BuildReply&)> done) override {
    nextTurn([wanted = std::move(wanted), done = std::move(done)] { done(answer(wanted)); });
  }
};
}  // namespace

std::shared_ptr<BuildWorker> threadWorker() { return std::make_shared<ThreadWorker>(); }
std::shared_ptr<BuildWorker> localWorker() { return std::make_shared<LocalWorker>(); }

}  // namespace fx::game
