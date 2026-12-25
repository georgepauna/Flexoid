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
  enum { waiting, made, dropped } state = waiting;
  BuildReply reply;
};

class ThreadWorker : public BuildWorker {
  /** What both threads have, for as long as either of them asks: whoever waits may outlive the worker. */
  struct Shared {
    std::mutex lock;
    std::condition_variable news;
    std::deque<std::shared_ptr<Order>> orders;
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
      order->reply = std::move(reply), order->state = with.ended ? Order::dropped : Order::made;
    }
  }
  /** Looks once a turn whether it is made. */
  static void wait(std::shared_ptr<Shared> with, std::shared_ptr<Order> order) {
    nextTurn([with = std::move(with), order = std::move(order)] {
      {
        const std::lock_guard lock(with->lock);
        if (order->state == Order::dropped) return;
        if (order->state == Order::waiting) return wait(with, order);
      }
      order->done(order->reply);
    });
  }

 public:
  ThreadWorker() : thread([with = with] { serve(*with); }) {}
  /** What it has not begun is dropped; what it is at has to be finished, since a build cannot be broken off. */
  ~ThreadWorker() override {
    {
      const std::lock_guard lock(with->lock);
      with->ended = true;
      for (const auto& o : with->orders) o->state = Order::dropped;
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
