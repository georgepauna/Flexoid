#pragma once
#include "base.h"

namespace fx::props {

struct CordTubeOpts { double step = 0.045; int cols = 6; bool caps = true; };
/**
 * A length of cord, straight along +Z from `from` to `to`, `r` thick (a radius, or by how far along it is, 0..1), with a
 * ring every `step` metres to bend at: rings a build that thins its meshes leaves where they are.
 */
void cordTube(Sink& sink, const Skin& sk, const Of<Girth(double f)>& r, double from, double to, const CordTubeOpts& o = {});

/** A line laid in turns beside the thing, for a cord nobody moves: it leaves `at` along +Y (`way` -1: along -Y) and winds about a place `r` ahead (+Z) of it, each turn `step` further to its left. */
Fn<V3(double u)> coiled(const V3& at, double r, double length, double step = 0.014, int way = 1);

struct TurnsOpts { double r = 0, drop = 0; int n = 0; double thick = 0; };
/**
 * Turns of rope hung from the fist, in the plane of the fist and the forearm: `n` of them `r` across the middle (a radius),
 * the lowest `drop` under the fist (+Z), each a little off the last: side by side through the fist, spread where they hang.
 */
void turns(Sink& sink, const Skin& sk, double hand, const TurnsOpts& o);

struct NetOpts { int mesh = 0; double cord = 0, lead = 0; };
/** A net gathered in the fist that spreads when it is thrown: what it is (`def` with its id, label, about, kind, ages and channels), how many cords go round each way, how thick they and their leads are. */
void netOf(PropDef def, const NetOpts& o);

}  // namespace fx::props
