#include "gundata.h"

namespace fx::props {

namespace {
PropMove trigger(double z = 0.07, double y = 0.034) { return {.about = "the trigger, pulled", .at = {0, y, z}, .turn = V3{22, 0, 0}}; }
PropMove bolt(double z, double back, double y = Y) { return {.about = "the bolt behind the ejection port, back", .at = {0, y, z}, .slide = V3{0, 0, -back}}; }
PropMove magazine(const V3& at, const V3& out, const char* about = "the magazine, down out of its well") { return {.about = about, .at = at, .slide = V3{out[0] * 0.2, out[1] * 0.2, out[2] * 0.2}}; }
}  // namespace

const Named<Gun>& GUNS() {
  static const Named<Gun> guns = {
    {"carbine", {
      .isLong = true, .muzzle = {0, Y, 0.62}, .port = {-0.021, Y + 0.004, 0.115}, .magazine = {0, -0.075, 0.176}, .well = {0, 0.01, 0.15}, .out = {0, -0.985, 0.17}, .fore = {0, 0.04, 0.35}, .handle = {0, 0.098, -0.06}, .eye = {0, 0.146, -0.11}, .butt = {0, 0.05, -0.3},
      .moves = {{"magazine", magazine({0, -0.05, 0.165}, {0, -0.985, 0.17})}, {"bolt", bolt(0.115, 0.07)}, {"handle", {.about = "the charging handle over the stock, back", .at = {0, 0.098, -0.055}, .slide = V3{0, 0, -0.07}}}, {"trigger", trigger()}},
    }},
    {"compactsmg", {
      .isLong = true, .muzzle = {0, Y, 0.43}, .port = {-0.021, Y + 0.004, 0.12}, .magazine = {0, -0.1, 0.165}, .well = {0, 0, 0.165}, .out = {0, -1, 0}, .fore = {0, 0.036, 0.3}, .handle = {0.036, 0.098, 0.25}, .eye = {0, 0.146, -0.11}, .butt = {0, 0.055, -0.27},
      .moves = {{"magazine", magazine({0, -0.07, 0.165}, {0, -1, 0})}, {"bolt", bolt(0.12, 0.06)}, {"handle", {.about = "the cocking knob on the left over the fore-end, back", .at = {0.02, 0.098, 0.25}, .slide = V3{0, 0, -0.07}}}, {"trigger", trigger()}},
    }},
    {"lmg", {
      .isLong = true, .muzzle = {0, Y + 0.004, 0.78}, .port = {-0.026, 0.05, 0.13}, .magazine = {-0.01, -0.124, 0.17}, .well = {0, 0.012, 0.17}, .out = {-0.1, -0.995, 0}, .fore = {0, 0.036, 0.38}, .handle = {0.05, 0.068, 0.235}, .eye = {0, 0.166, -0.11}, .butt = {0, 0.05, -0.33},
      .moves = {{"magazine", magazine({-0.01, -0.05, 0.17}, {-0.1, -0.995, 0}, "the box of the belt, down off the gun")}, {"bolt", bolt(0.13, 0.07, 0.05)}, {"handle", {.about = "the cocking handle on the left, back", .at = {0.036, 0.068, 0.235}, .slide = V3{0, 0, -0.1}}}, {"trigger", trigger()}},
    }},
    {"pumpgun", {
      .isLong = true, .muzzle = {0, Y + 0.004, 0.72}, .port = {-0.021, Y + 0.002, 0.11}, .magazine = {0, 0.018, 0.13}, .well = {0, 0.03, 0.14}, .out = {0, -0.7, -0.71}, .fore = {0, 0.036, 0.36}, .handle = {0, 0.036, 0.36}, .eye = {0, 0.118, -0.12}, .butt = {0, 0.03, -0.32},
      .moves = {{"bolt", bolt(0.11, 0.08)}, {"handle", {.about = "the pump, back along the tube", .at = {0, 0.04, 0.36}, .slide = V3{0, 0, -0.09}}}, {"trigger", trigger()}, {"shell", {.about = "one cartridge at the loading gate, up into the tube", .at = {0, 0.018, 0.13}, .slide = V3{0, 0.018, 0.07}, .loose = true}}},
    }},
    {"marksman", {
      .isLong = true, .muzzle = {0, Y, 0.78}, .port = {-0.022, Y + 0.004, 0.125}, .magazine = {0, -0.06, 0.17}, .well = {0, 0.006, 0.165}, .out = {0, -0.995, 0.1}, .fore = {0, 0.038, 0.38}, .handle = {0, 0.098, -0.05}, .eye = {0, 0.148, -0.11}, .butt = {0, 0.045, -0.33},
      .moves = {{"magazine", magazine({0, -0.04, 0.168}, {0, -0.995, 0.1})}, {"bolt", bolt(0.125, 0.08)}, {"handle", {.about = "the charging handle over the stock, back", .at = {0, 0.098, -0.045}, .slide = V3{0, 0, -0.08}}}, {"trigger", trigger()}},
    }},
    {"sidearm", {
      .isLong = false, .muzzle = {0, 0.062, 0.166}, .port = {-0.013, 0.07, 0.07}, .magazine = {0, -0.068, -0.016}, .well = {0, -0.062, -0.015}, .out = {0, -0.978, -0.208}, .fore = {0, -0.012, 0.03}, .handle = {0, 0.068, -0.02}, .eye = {0, 0.0865, -0.34}, .butt = {0, -0.06, -0.02},
      .moves = {{"magazine", magazine({0, -0.066, -0.016}, {0, -0.978, -0.208}, "the magazine, down out of the grip")}, {"bolt", {.about = "the slide, back over the fist", .at = {0, 0.064, 0.058}, .slide = V3{0, 0, -0.036}}}, {"trigger", trigger(0.05, 0.032)}},
    }},
  };
  return guns;
}

const List<GunId>& GUN_IDS() {
  static const List<GunId> ids = [] { List<GunId> out; for (const auto& [id, gun] : GUNS()) out.push_back(id); return out; }();
  return ids;
}

}  // namespace fx::props
