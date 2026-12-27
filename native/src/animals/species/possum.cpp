#include "../../core/prims.h"
#include "../clips/quadruped.h"
#include "../gait.h"
#include "../hoppers.h"
#include "../pouched.h"
#include "../prowlers.h"
#include "../wear.h"

namespace fx::animals {

namespace {

using namespace quadruped_clips;
using namespace prowlers;
using hoppers::lean;
using hoppers::path;
using hoppers::pulse;
using hoppers::riseOf;
using hoppers::sole;
using hoppers::Step;
using hoppers::step;
using hoppers::tilt;
using hoppers::within;
using pouched::beats;
using pouched::call;
using pouched::Frame;
using pouched::frame;
using pouched::longer;
using pouched::Rider;
using pouched::riderBones;
using pouched::riders;
using pouched::sail;
using pouched::sailBones;
using pouched::spread;
using pouched::talons;
using pouched::visage;

/** The one of a name, or the first. */
template <class T> const T& oneOf(const Rec<T>& all, const Str& name) { const T* v = all.find(name); return v ? *v : all.front().second; }
template <class T> List<Str> namesOf(const Rec<T>& all) { return mapped(all, [](const auto& e) { return e.first; }); }

struct Stance { QuadJoints joints; Frame look; };
/** Five ways to stand: a possum's on whole soles, a devil's all shoulders, a glider's low and light, a hopper's on long feet under a high rump, a wolf's on its toes. One unit is 80 cm. */
const Rec<Stance>& FRAMES() {
  static const Rec<Stance> all{
    {"climber", {
      .joints = {
        .body = {0.304, 0}, .loin = {0.328, -0.1}, .hips = {0.304, -0.205}, .chest = {0.286, 0.1},
        .neck = {{0.298, 0.172}, {0.31, 0.207}}, .head = {0.322, 0.24}, .jaw = {0.315, 0.276},
        .fore = {.x = 0.074, .foot = 0.076, .blade = {0.362, 0.128}, .shoulder = {0.242, 0.196}, .elbow = {0.165, 0.122}, .wrist = {0.05, 0.142}, .ball = {0.018, 0.17}},
        .hind = {.x = 0.076, .foot = 0.088, .hip = {0.262, -0.214}, .knee = {0.16, -0.125}, .hock = {0.034, -0.262}, .ball = {0.018, -0.188}},
      },
      .look = {.bands = {{"Hips", -0.09, 0.022, 0.065, 0.048}, {"Hips", -0.02, 0.082, 0.105, 0.096}, {"Loin", 0, 0.09, 0.15, 0.108}, {"Body", 0.02, 0.09, 0.152, 0.106}, {"Chest", 0.03, 0.086, 0.128, 0.094}, {"Chest", 0.115, 0.05, 0.086, 0.07}}, .neck = {{{0.07, 0.064, 0.076}, {0.062, 0.056, 0.064}, {0.052, 0.046, 0.048}}}, .leg = 0.9, .muscle = 0.98},
    }},
    {"shoulders", {
      .joints = {
        .body = {0.306, 0}, .loin = {0.302, -0.1}, .hips = {0.272, -0.195}, .chest = {0.306, 0.1},
        .neck = {{0.322, 0.168}, {0.332, 0.2}}, .head = {0.336, 0.232}, .jaw = {0.322, 0.27},
        .fore = {.x = 0.094, .foot = 0.096, .blade = {0.39, 0.12}, .shoulder = {0.262, 0.19}, .elbow = {0.175, 0.118}, .wrist = {0.052, 0.138}, .ball = {0.018, 0.168}},
        .hind = {.x = 0.08, .foot = 0.088, .hip = {0.238, -0.205}, .knee = {0.152, -0.118}, .hock = {0.036, -0.252}, .ball = {0.018, -0.182}},
      },
      .look = {.bands = {{"Hips", -0.09, 0.024, 0.06, 0.052}, {"Hips", -0.02, 0.08, 0.1, 0.102}, {"Loin", 0, 0.09, 0.135, 0.114}, {"Body", 0.02, 0.1, 0.15, 0.122}, {"Chest", 0.03, 0.1, 0.146, 0.122}, {"Chest", 0.115, 0.066, 0.108, 0.098}}, .neck = {{{0.1, 0.084, 0.1}, {0.094, 0.076, 0.088}, {0.078, 0.058, 0.062}}}, .leg = 1, .muscle = 1.12},
    }},
    {"light", {
      .joints = {
        .body = {0.2, 0.02}, .loin = {0.215, -0.08}, .hips = {0.2, -0.18}, .chest = {0.194, 0.125},
        .neck = {{0.212, 0.19}, {0.234, 0.222}}, .head = {0.256, 0.25}, .jaw = {0.249, 0.283},
        .fore = {.x = 0.056, .foot = 0.066, .blade = {0.24, 0.15}, .shoulder = {0.165, 0.2}, .elbow = {0.112, 0.138}, .wrist = {0.036, 0.156}, .ball = {0.014, 0.18}},
        .hind = {.x = 0.058, .foot = 0.074, .hip = {0.172, -0.19}, .knee = {0.112, -0.112}, .hock = {0.025, -0.225}, .ball = {0.014, -0.162}},
      },
      .look = {.bands = {{"Hips", -0.082, 0.016, 0.05, 0.036}, {"Hips", -0.014, 0.055, 0.075, 0.066}, {"Loin", 0, 0.06, 0.088, 0.074}, {"Body", 0, 0.062, 0.09, 0.076}, {"Chest", -0.01, 0.062, 0.084, 0.071}, {"Chest", 0.066, 0.046, 0.062, 0.056}}, .neck = {{{0.056, 0.05, 0.054}, {0.052, 0.046, 0.049}, {0.047, 0.04, 0.043}}}, .leg = 0.66, .muscle = 0.95},
    }},
    {"hopper", {
      .joints = {
        .body = {0.294, -0.02}, .loin = {0.316, -0.11}, .hips = {0.272, -0.2}, .chest = {0.256, 0.07},
        .neck = {{0.28, 0.132}, {0.31, 0.164}}, .head = {0.34, 0.192}, .jaw = {0.333, 0.228},
        .fore = {.x = 0.058, .foot = 0.048, .blade = {0.308, 0.09}, .shoulder = {0.212, 0.146}, .elbow = {0.138, 0.092}, .wrist = {0.04, 0.132}, .ball = {0.016, 0.155}},
        .hind = {.x = 0.088, .foot = 0.092, .hip = {0.232, -0.186}, .knee = {0.178, -0.048}, .hock = {0.028, -0.236}, .ball = {0.018, -0.106}},
      },
      .look = {.bands = {{"Hips", -0.09, 0.02, 0.1, 0.066}, {"Hips", -0.02, 0.09, 0.15, 0.122}, {"Loin", 0, 0.09, 0.182, 0.13}, {"Body", 0.01, 0.084, 0.168, 0.116}, {"Chest", 0.02, 0.08, 0.122, 0.09}, {"Chest", 0.088, 0.052, 0.08, 0.066}}, .neck = {{{0.066, 0.06, 0.068}, {0.058, 0.052, 0.058}, {0.052, 0.046, 0.048}}}, .leg = 0.84, .muscle = 1, .haunch = 1.24},
    }},
    {"runner", {
      .joints = {
        .body = {0.39, 0}, .loin = {0.402, -0.13}, .hips = {0.376, -0.25}, .chest = {0.378, 0.125},
        .neck = {{0.412, 0.205}, {0.448, 0.252}}, .head = {0.482, 0.292}, .jaw = {0.472, 0.326},
        .fore = {.x = 0.068, .foot = 0.066, .blade = {0.446, 0.14}, .shoulder = {0.322, 0.21}, .elbow = {0.226, 0.122}, .wrist = {0.076, 0.142}, .ball = {0.02, 0.172}},
        .hind = {.x = 0.068, .foot = 0.076, .hip = {0.326, -0.25}, .knee = {0.218, -0.146}, .hock = {0.112, -0.302}, .ball = {0.02, -0.236}},
      },
      .look = {.bands = {{"Hips", -0.09, 0.032, 0.07, 0.054}, {"Hips", -0.02, 0.07, 0.118, 0.088}, {"Loin", 0, 0.07, 0.136, 0.092}, {"Body", 0.02, 0.07, 0.158, 0.096}, {"Chest", 0.03, 0.07, 0.164, 0.092}, {"Chest", 0.12, 0.054, 0.114, 0.074}}, .neck = {{{0.068, 0.07, 0.086}, {0.062, 0.06, 0.07}, {0.054, 0.048, 0.052}}}, .leg = 0.92, .muscle = 1.04},
    }},
  };
  return all;
}
/** Tails from their root, against the hips [up, behind]: bare and curling, a fat carrot, a bottle brush, a mouse's, a stiff rod. */
const Rec<List<YZ>>& TAILS() {
  static const Rec<List<YZ>> all{
    {"rat", {{0.004, -0.092}, {-0.04, -0.152}, {-0.1, -0.215}, {-0.16, -0.285}, {-0.205, -0.365}, {-0.226, -0.452}, {-0.22, -0.54}, {-0.18, -0.612}, {-0.122, -0.64}}},
    {"carrot", {{0.006, -0.1}, {-0.026, -0.162}, {-0.066, -0.225}, {-0.106, -0.29}, {-0.138, -0.358}, {-0.158, -0.428}}},
    {"brush", {{0.004, -0.09}, {-0.012, -0.165}, {-0.032, -0.242}, {-0.048, -0.322}, {-0.056, -0.404}, {-0.052, -0.486}, {-0.036, -0.566}}},
    {"mouse", {{-0.024, -0.098}, {-0.082, -0.142}, {-0.14, -0.2}, {-0.186, -0.27}, {-0.214, -0.35}, {-0.226, -0.434}, {-0.224, -0.518}}},
    {"rod", {{0.012, -0.096}, {-0.014, -0.172}, {-0.058, -0.25}, {-0.106, -0.326}, {-0.154, -0.402}, {-0.196, -0.478}, {-0.23, -0.552}}},
  };
  return all;
}
/** An opossum's long white one, a brushtail's like a fox cub's, a glider's all eyes, a devil's all jaw, a quokka's that smiles, a bandicoot's drawn out like glue, a quoll's, a numbat's, a thylacine's, and a bilby's: a bandicoot's between ears that somebody larger must be missing. */
const Rec<Face>& FACES() {
  static const Rec<Face> all = [] {
    Rec<Face> f{
      {"opossum", {
        .skull = {0.059, 0.046, 0.068}, .at = {0.038, 0.034}, .cheek = {.at = {0.036, 0.01, 0.036}, .r = {0.034, 0.033, 0.042}}, .brow = 0.55, .base = 0.078, .long_ = 0.106,
        .muzzle = {{-0.28, 0.022, 0.043, 0.031, 0.034}, {0.2, 0.0145, 0.03, 0.0235, 0.0255}, {0.62, 0.0085, 0.0195, 0.0165, 0.0185}, {1, 0.0075, 0.0135, 0.0125, 0.0135}},
        .jaw = {{-0.6, -0.009, 0.036, 0.02}, {0.3, -0.0165, 0.0205, 0.013}, {0.86, -0.0165, 0.0115, 0.009}}, .lips = {-0.02, -0.006, -0.0095},
        .eye = {0.0325, 0.036, 0.09}, .eyeR = 0.0132, .dir = {0.7, 0.1, 1}, .lid = 6, .slant = 6,
        .ear = {.at = {0.044, 0.064, 0}, .way = {0.62, 0.78, -0.12}, .len = 0.05, .wide = 0.035, .face = {0.5, 0.05, 1}}, .nose = {0.0125, 0.0135, 0.003},
      }},
      {"brushtail", {
        .skull = {0.064, 0.05, 0.067}, .at = {0.04, 0.034}, .cheek = {.at = {0.038, 0.012, 0.034}, .r = {0.036, 0.035, 0.042}}, .brow = 0.55, .base = 0.076, .long_ = 0.062,
        .muzzle = {{-0.45, 0.022, 0.045, 0.031, 0.033}, {0.25, 0.015, 0.033, 0.025, 0.026}, {0.7, 0.0105, 0.0245, 0.0195, 0.0205}, {1, 0.0095, 0.018, 0.0155, 0.016}},
        .jaw = {{-0.9, -0.008, 0.037, 0.02}, {0.2, -0.015, 0.0235, 0.0135}, {0.84, -0.0155, 0.0145, 0.01}}, .lips = {-0.06, -0.005, -0.0085},
        .eye = {0.037, 0.041, 0.084}, .eyeR = 0.0165, .dir = {0.7, 0.1, 1}, .lid = 4, .slant = 6,
        .ear = {.at = {0.043, 0.074, 0.002}, .way = {0.46, 0.88, -0.08}, .len = 0.074, .wide = 0.032, .face = {0.5, 0, 1}, .tip = 0.45}, .nose = {0.0145, 0.0145, 0.003},
      }},
      {"glider", {
        .skull = {0.06, 0.048, 0.06}, .at = {0.037, 0.028}, .cheek = {.at = {0.032, 0.012, 0.03}, .r = {0.032, 0.032, 0.036}}, .brow = 0.4, .base = 0.066, .long_ = 0.04,
        .muzzle = {{-0.6, 0.021, 0.041, 0.03, 0.031}, {0.2, 0.0155, 0.0285, 0.0225, 0.023}, {0.7, 0.0115, 0.0195, 0.0165, 0.017}, {1, 0.011, 0.0135, 0.0125, 0.0125}},
        .jaw = {{-1.1, -0.007, 0.033, 0.018}, {0.2, -0.0125, 0.0205, 0.012}, {0.82, -0.012, 0.0115, 0.0085}}, .lips = {-0.1, -0.003, -0.0055},
        .eye = {0.0365, 0.037, 0.069}, .eyeR = 0.0218, .dir = {0.82, 0.14, 1}, .lid = 0, .slant = 6,
        .ear = {.at = {0.044, 0.064, -0.004}, .way = {0.72, 0.68, -0.1}, .len = 0.058, .wide = 0.033, .face = {0.5, 0.1, 1}, .tip = 0.3}, .nose = {0.0135, 0.0105, 0.002},
      }},
      {"devil", {
        .skull = {0.083, 0.056, 0.076}, .at = {0.034, 0.034}, .cheek = {.at = {0.056, 0.004, 0.036}, .r = {0.05, 0.05, 0.058}}, .brow = 1.1, .base = 0.088, .long_ = 0.068,
        .muzzle = {{-0.5, 0.017, 0.06, 0.039, 0.042}, {0.2, 0.0125, 0.047, 0.032, 0.035}, {0.68, 0.0105, 0.0375, 0.026, 0.0285}, {1, 0.0105, 0.0285, 0.0205, 0.0225}},
        .jaw = {{-0.95, -0.02, 0.05, 0.026}, {0.2, -0.0245, 0.036, 0.0175}, {0.8, -0.0235, 0.0235, 0.0125}}, .lips = {-0.36, -0.008, -0.0115},
        .eye = {0.0455, 0.0375, 0.0955}, .eyeR = 0.0115, .dir = {0.55, 0.08, 1}, .lid = 16, .slant = -8,
        .ear = {.at = {0.06, 0.062, 0}, .way = {0.56, 0.82, -0.12}, .len = 0.056, .wide = 0.036, .face = {0.5, 0, 1}, .tip = 0.15}, .nose = {0.017, 0.019, 0.003},
      }},
      {"quokka", {
        .skull = {0.068, 0.054, 0.066}, .at = {0.038, 0.03}, .cheek = {.at = {0.042, 0.004, 0.034}, .r = {0.042, 0.042, 0.044}}, .brow = 0.5, .base = 0.074, .long_ = 0.046,
        .muzzle = {{-0.6, 0.018, 0.052, 0.036, 0.037}, {0.2, 0.011, 0.04, 0.0305, 0.03}, {0.7, 0.007, 0.0315, 0.0245, 0.0235}, {1, 0.006, 0.0235, 0.0195, 0.0185}},
        .jaw = {{-1, -0.012, 0.04, 0.022}, {0.2, -0.0215, 0.0275, 0.0145}, {0.78, -0.0225, 0.0185, 0.0105}}, .lips = {-0.1, -0.0085, -0.0135},
        .eye = {0.0455, 0.036, 0.073}, .eyeR = 0.0168, .dir = {0.8, 0.08, 1}, .lid = 6, .slant = 10,
        .ear = {.at = {0.046, 0.074, -0.004}, .way = {0.5, 0.86, -0.08}, .len = 0.044, .wide = 0.032, .face = {0.45, 0, 1}}, .nose = {0.0125, 0.0155, 0.003},
      }},
      {"bandicoot", {
        .skull = {0.05, 0.041, 0.062}, .at = {0.034, 0.03}, .cheek = {.at = {0.027, 0.01, 0.034}, .r = {0.028, 0.029, 0.04}}, .brow = 0.55, .base = 0.074, .long_ = 0.138,
        .muzzle = {{-0.2, 0.02, 0.037, 0.027, 0.029}, {0.16, 0.0135, 0.0255, 0.0195, 0.0215}, {0.5, 0.007, 0.0165, 0.0135, 0.0155}, {0.84, 0.0025, 0.0115, 0.0098, 0.0112}, {1, 0.0015, 0.0095, 0.0085, 0.0095}},
        .jaw = {{-0.45, -0.007, 0.03, 0.017}, {0.22, -0.0135, 0.0165, 0.0112}, {0.74, -0.0165, 0.0092, 0.0078}}, .lips = {0.04, -0.005, -0.0115},
        .eye = {0.0295, 0.034, 0.079}, .eyeR = 0.0118, .dir = {0.85, 0.1, 1}, .lid = 6, .slant = 6,
        .ear = {.at = {0.03, 0.06, 0}, .way = {0.36, 0.93, -0.1}, .len = 0.07, .wide = 0.026, .face = {0.55, 0, 1}, .tip = 0.55}, .nose = {0.005, 0.0105, 0.004},
      }},
      {"quoll", {
        .skull = {0.06, 0.044, 0.068}, .at = {0.038, 0.034}, .cheek = {.at = {0.036, 0.01, 0.038}, .r = {0.033, 0.031, 0.042}}, .brow = 0.55, .base = 0.078, .long_ = 0.078,
        .muzzle = {{-0.4, 0.022, 0.043, 0.029, 0.031}, {0.22, 0.0155, 0.031, 0.0225, 0.024}, {0.68, 0.0115, 0.0225, 0.0175, 0.019}, {1, 0.0105, 0.0165, 0.014, 0.015}},
        .jaw = {{-0.8, -0.008, 0.035, 0.018}, {0.25, -0.0145, 0.022, 0.0125}, {0.84, -0.0145, 0.0135, 0.0095}}, .lips = {-0.1, -0.005, -0.008},
        .eye = {0.0335, 0.0365, 0.0885}, .eyeR = 0.0142, .dir = {0.65, 0.1, 1}, .lid = 6, .slant = 0,
        .ear = {.at = {0.045, 0.062, 0}, .way = {0.58, 0.8, -0.12}, .len = 0.05, .wide = 0.034, .face = {0.5, 0.05, 1}, .tip = 0.2}, .nose = {0.0145, 0.0135, 0.003},
      }},
      {"numbat", {
        .skull = {0.052, 0.041, 0.064}, .at = {0.034, 0.032}, .cheek = {.at = {0.029, 0.011, 0.034}, .r = {0.029, 0.029, 0.04}}, .brow = 0.55, .base = 0.074, .long_ = 0.112,
        .muzzle = {{-0.25, 0.021, 0.037, 0.027, 0.028}, {0.2, 0.015, 0.0245, 0.0195, 0.0205}, {0.6, 0.0105, 0.0165, 0.0145, 0.015}, {1, 0.0085, 0.0115, 0.0105, 0.0105}},
        .jaw = {{-0.55, -0.005, 0.03, 0.017}, {0.25, -0.0095, 0.0165, 0.0105}, {0.84, -0.01, 0.0095, 0.0075}}, .lips = {0.02, -0.003, -0.0055},
        .eye = {0.0305, 0.036, 0.082}, .eyeR = 0.0122, .dir = {0.85, 0.06, 1}, .lid = 8, .slant = 0,
        .ear = {.at = {0.034, 0.066, -0.002}, .way = {0.3, 0.95, -0.06}, .len = 0.052, .wide = 0.022, .face = {0.6, 0, 1}, .tip = 0.5}, .nose = {0.011, 0.0105, 0.003},
      }},
      {"thylacine", {
        .skull = {0.058, 0.044, 0.07}, .at = {0.036, 0.036}, .cheek = {.at = {0.036, 0.008, 0.038}, .r = {0.034, 0.033, 0.046}}, .brow = 0.9, .base = 0.082, .long_ = 0.116,
        .muzzle = {{-0.3, 0.02, 0.044, 0.031, 0.035}, {0.18, 0.015, 0.0325, 0.0245, 0.027}, {0.6, 0.0125, 0.0255, 0.0205, 0.023}, {1, 0.0125, 0.0215, 0.0175, 0.0195}},
        .jaw = {{-0.55, -0.012, 0.037, 0.021}, {0.25, -0.0185, 0.0245, 0.015}, {0.86, -0.0175, 0.0165, 0.0115}}, .lips = {-0.16, -0.006, -0.0085},
        .eye = {0.0325, 0.0375, 0.0915}, .eyeR = 0.0108, .dir = {0.65, 0.06, 1}, .lid = 14, .slant = -2,
        .ear = {.at = {0.043, 0.064, -0.002}, .way = {0.36, 0.92, -0.1}, .len = 0.056, .wide = 0.031, .face = {0.45, 0, 1}, .tip = 0.15}, .nose = {0.018, 0.0155, 0.003},
      }},
    };
    Face bilby = f["bandicoot"];
    bilby.long_ = 0.126;
    bilby.eye = {0.031, 0.035, 0.077};
    bilby.eyeR = 0.0125;
    bilby.ear = {.at = {0.031, 0.058, -0.004}, .way = {0.42, 0.9, -0.22}, .len = 0.156, .wide = 0.036, .face = {0.62, 0.05, 1}, .tip = 0.42};
    f["bilby"] = bilby;
    return f;
  }();
  return all;
}

/** The corner of a quokka's mouth and on up its cheek [out, up, along the muzzle]. */
constexpr V3 SMILE[]{{0.05, -0.0095, 0.08}, {0.0635, -0.0065, -0.1}, {0.0735, 0.0025, -0.28}, {0.0785, 0.0145, -0.44}};
const Stance& stanceOf(const Traits& t) { return oneOf(FRAMES(), t.options["frame"]); }
const Build& made(const Traits& t) {
  static const Make make{
    .joints = [](const Traits& t) {
      QuadJoints q = stanceOf(t).joints;
      q.tail = mapped(oneOf(TAILS(), t.options["tail"]), [&](const YZ& e) { return YZ{max(0.018, q.hips[0] + e[0]), q.hips[1] + e[1]}; });
      return q;
    },
    .face = [](const Traits& t) { return oneOf(FACES(), t.options["face"]); },
    .big = 1.3,
  };
  return build(t, make);
}
/** Whether it has hands with fingers, or paws. */
bool handed(const Traits& t) {
  const Str &kind = t.options["frame"], &face = t.options["face"];
  return kind == "light" || (kind == "climber" && face != "numbat" && face != "quoll");
}
/** How long a tail's locks are, by the kind of tail (0: it has none). */
double locks(const Traits& t) {
  const Str& tail = t.options["tail"];
  return (tail == "brush" ? 1.5 : tail == "carrot" ? 0.55 : 0) * (t.body["brush"] * (0.5 + 0.5 * t.body["fur"]));
}
/** Where its young sit: one between the shoulders, looking where they are going, the others wherever there was room. */
List<Rider> load(const Traits& t) {
  const QuadJoints& q = made(t).q;
  const double w = t.body["bulk"], F = 0.012 * t.body["fur"];
  const auto top = [&](double y, double up) { return y + up + F; };
  return {
    {.on = "Chest", .at = {0.014, top(q.chest[0], 0.132), q.chest[1] + 0.012}, .left = 8, .up = 12, .size = 1.5},
    {.on = "Body", .at = {0.084 * w, top(q.body[0], 0.082), q.body[1] - 0.05}, .left = 40, .up = 6, .size = 1.38},
    {.on = "Body", .at = {-0.08 * w, top(q.body[0], 0.09), q.body[1] - 0.075}, .left = -34, .up = 16, .size = 1.44},
    {.on = "Loin", .at = {0.016, top(q.loin[0], 0.12), q.loin[1] - 0.09}, .left = -150, .up = 4, .size = 1.34},
  };
}

// ---- the four a species is made of -----------------------------------------------------------------------------------------------------------------
Skel skeleton(const Traits& t) {
  Skel s = bones(made(t));
  if (t.options["skin"] == "yes") sailBones(s, 0.078 * t.body["bulk"] + 0.006);
  if (t.options["young"] == "yes") riderBones(s, load(t));
  return s;
}

void flesh(Kit& k) {
  const Traits& t = k.traits;
  const Build& m = made(t);
  const double F = k.b("fur"), br = k.b("brush"), hs = m.hs;
  const Str kind = k.opt("frame"), face = k.opt("face"), tail = k.opt("tail");
  const bool light = kind == "light";
  const auto half = [&](double f) {
    if (tail == "carrot") return lerp(0.041, 0.0135, pow(f, 1.2)) * (0.7 + 0.3 * br);
    if (tail == "mouse") return lerp(0.0175, 0.0058, pow(f, 0.7));
    if (tail == "rod") return lerp(0.047, 0.0095, pow(f, 0.68));
    if (tail == "brush") return (face == "numbat" ? 0.013 : 0.016) + (light ? 0.018 : 0.026) * br * pow(sin(PI * clamp(0.1 + 0.8 * f, 0, 1)), 0.7);
    return lerp(0.0225, 0.0068, pow(f, 0.75));
  };
  Frame look = stanceOf(t).look;
  look.fat = 0.012 * F * (light ? 0.7 : 1);
  look.paw = k.b("paws");
  look.hands = handed(t);
  look.tail = [&](double f) { return Radius(half(f) * (f > 0.99 ? 0.6 : 1)); };
  look.cell = light ? 0.0095 : kind == "runner" ? 0.0118 : 0.011;
  frame(k, m, look);
  // the smile: the corner of a quokka's mouth goes on up the cheek
  if (face == "quokka") k.flesh.both([&] { k.flesh.crease(mapped(SMILE, [&](const V3& e) { return m.h(e[0], e[1], m.z(e[2])); }), 0.0062 * hs, 0.0046 * hs); });
}

void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Build& m = made(t);
  const QuadJoints& q = m.q;
  const Face& F = m.F;
  const Str &pat = t.pattern, &bare = t.options["tail"];
  const V3 o = m.h(0, 0, 0), &E = F.eye, &A = F.ear.at;
  const double hy = o[1], hz = o[2], hs = m.hs, X = abs(p.x) / hs, Y = (p.y - hy) / hs, Z = (p.z - hz) / hs;
  const RGB &coat = c["coat"], &dark = c["dark"], &light = c["light"], &tan = c["tan"];
  const bool fore = p.part == "foreleg", hind = p.part == "hindleg", leg = fore || hind, paw = p.part == "paw", muz = p.part == "muzzle" || p.part == "jaw", face = p.part == "head" || p.part == "cheek" || muz, tail = p.part == "tail", trunk = p.part == "trunk" || p.part == "neck";
  const double n = noise(p.x, p.y, p.z, 0.045, t.seed) - 0.5, j = face ? 0 : jag(p, 0.055, t.seed), ring = fringe(p, 9, t.seed), far = (Z - F.base) / m.long_, down = leg ? 1 - p.y / (fore ? q.fore.elbow[0] : q.hind.knee[0]) : 0;
  /** How far it is from a line on its head, and on the other side as well. */
  const auto line = [&](const List<V3>& l) { return p.from(mapped(l, [&](const V3& e) { return V3{e[0] * hs, hy + e[1] * hs, hz + e[2] * hs}; }), true) / hs; };
  const double s = p.on == "brush" ? min(1.0, p.s + showing(m, locks(t))) : p.s, pen = strokes(p, 0.038, 0.0095, 0.7, 3), tip = edge(p.y - (hy + hs * (A[1] + F.ear.len * t.body["ears"] * F.ear.way[1] * 0.62)), 0, 0.005), under = trunk ? p.under(-24 + 26 * j, 7) : 0;
  const bool ear = p.on == "ear";
  p.set(coat);
  if (p.on == "young" || p.on == "youngFace") {
    const bool body = p.on == "young";
    p.set(body ? coat : light).tone(body ? 0.94 + 0.3 * n : 1);
    p.on = "skin";
    return;
  }
  if (pat == "opossum") {
    p.mix(dark, 0.32 * pen + 0.5 * edge(p.round + 26 * j, 46, 12) * (leg || face ? 0 : 0.7)).mix(light, 0.5 * strokes(p, 0.05, 0.012, 0.55, 9)).mix(light, 0.6 * under);
    if (leg) p.mix(dark, 0.85 * edge(down + 0.16 * ring, -0.15, 0.06));
    if (paw) p.set(dark).mix(c["paws"], edge(p.z - (p.z > 0 ? q.fore.ball[1] : q.hind.ball[1]), 0.006, 0.006));
    if (face) {
      const double patch = 1 - edge(line({{E[0] - 0.006, E[1] - 0.004, E[2] + 0.014}, {E[0] + 0.004, E[1] + 0.004, E[2] - 0.01}}) + 0.003 * ring, 0.0175, 0.003), crown = (1 - edge(X, 0.0055 + 0.02 * edge(-Z, -0.03, 0.05), 0.003)) * edge(p.ny, 0.4, 0.1) * (1 - edge(Z, 0.082, 0.01));
      p.set(light).mix(tan, 0.35 * edge(n, 0.12, 0.05)).mix(dark, 0.72 * patch).mix(coat, 0.6 * crown).mix(c["nose"], 0.45 * edge(far, 0.8, 0.08));
    }
    if (p.part == "neck") p.mix(light, edge(p.s + 0.14 * j, 0.7, 0.06) * 0.9);
    if (tail) p.mix(dark, 0.7).mix(c["tail"], edge(s + 0.05 * ring, 0.2, 0.03));
    if (ear) p.set(dark).mix(c["paws"], tip);
  } else if (pat == "brushtail") {
    p.mix(light, 0.4 * pen).mix(dark, 0.35 * edge(p.round + 26 * j, 52, 12) * (leg || face ? 0 : 1)).mix(light, 0.9 * under).mix(tan, trunk ? 0.7 * edge(p.z + 0.04 * j, q.chest[1] + 0.02, 0.03) * (1 - edge(p.round, 58, 10)) * (1 - under) : fore ? 0.45 : 0);
    if (paw) p.mix(dark, 0.6);
    if (face) p.mix(dark, 0.55 * (1 - edge(line({{E[0] - 0.012, E[1] - 0.004, E[2] + 0.02}, E}), 0.016, 0.004))).mix(light, max(1 - edge(Y + 0.2 * X, 0.006 + 0.0025 * ring, 0.004), 0.7 * (1 - edge(hypot(X - 0.052, (Y - 0.052) * 1.2), 0.011, 0.005)))).mix(dark, muz ? 0.6 * edge(far, 0.45, 0.2) * edge(Y, 0.004, 0.004) : 0);
    if (tail) p.set(dark).mix(coat, 0.8 * (1 - edge(s + 0.06 * ring, 0.24, 0.05))).mix(tan, 0.18 * pen);
    if (ear) p.set(coat).mix(light, 0.5 * (1 - tip));
  } else if (pat == "glider") {
    const double back = trunk ? 1 - edge(abs(p.x) + 0.008 * j, 0.0135, 0.004) : 0;
    p.mix(light, 0.35 * pen).mix(light, trunk ? p.under(-6 + 14 * j, 5) : leg ? 0.35 : 0).mix(dark, back * edge(p.ny, 0.2, 0.1));
    if (p.on == "under") p.set(light);
    if (p.on == "sail") p.set(coat).mix(dark, 0.35 * pen);
    if (face) {
      const double eye = 1 - edge(line({{E[0] - 0.012, E[1] - 0.006, E[2] + 0.018}, E, {E[0] + 0.008, E[1] + 0.016, E[2] - 0.03}}) + 0.002 * ring, 0.0262, 0.003);
      p.mix(light, 1 - edge(Y + 0.12 * X, 0.014 + 0.0025 * ring, 0.004)).mix(dark, 0.9 * eye).mix(dark, (1 - edge(X, 0.0085 - 0.05 * max(0.0, Z - 0.07), 0.003)) * edge(p.ny + 0.4 * p.nz, 0.35, 0.1) * (1 - edge(far, 0.2, 0.1)));
      if (muz) p.mix(light, 0.7 * (1 - edge(p.ny, 0.6, 0.1)));
    }
    if (tail) p.mix(dark, edge(s + 0.05 * ring, 0.72, 0.04)).mix(tan, 0.3 * pen);
    if (ear) p.set(coat).mix(dark, 1 - tip);
  } else if (pat == "devil") {
    // a white crescent over the chest, a dab on the shoulder and one on the rump, as if it had run into a fresh wall
    const double bow = abs(p.y - (q.chest[0] - 0.075) - 1.5 * p.x * p.x * 6 + 0.012 * j), dab = hypot(p.y - q.hips[0] + 0.01, (p.z - q.hips[1] + 0.03) * 0.8);
    p.mix(tan, 0.3 * pen * (face ? 0.4 : 1)).mix(light, trunk && p.z > q.chest[1] + 0.02 && p.round < -8 ? 1 - edge(bow, 0.0185, 0.004) : 0).mix(light, trunk || hind ? (1 - edge(dab + 0.012 * j, 0.034, 0.004)) * edge(abs(p.nx), 0.3, 0.1) : 0);
    if (face) p.mix(tan, muz ? 0.55 * edge(far, 0.35, 0.3) : 0.12).mix(c["earIn"], muz ? 0.25 * edge(far, 0.6, 0.2) : 0);
    if (paw) p.mix(dark, 0.5);
    if (ear) p.set(coat).mix(c["earIn"], 0.35);
  } else if (pat == "quokka") {
    p.mix(tan, 0.6 * pen).mix(dark, 0.4 * strokes(p, 0.05, 0.013, 0.4, 12)).mix(dark, 0.3 * edge(p.round + 26 * j, 56, 14) * (leg || face ? 0 : 1)).mix(light, 0.65 * under);
    if (face) p.mix(tan, 0.6 * (1 - edge(Y + 0.1 * X, 0.024 + 0.0025 * ring, 0.006))).mix(light, 0.75 * (1 - edge(Y + 0.25 * X, 0.002 + 0.0025 * ring, 0.004))).mix(dark, muz ? 0.4 * edge(p.ny, 0.5, 0.2) * edge(far, 0.2, 0.2) : 0).mix(light, 0.5 * (1 - edge(hypot(X - E[0], Y - E[1] - 0.022), 0.011, 0.004)));
    // the smile everybody goes there for: the mouth's line goes on up the cheek
    if (face && p.on.empty()) p.mix(dark, 0.95 * (1 - edge(line(mapped(SMILE, [&](const V3& e) { return V3{e[0], e[1], m.z(e[2])}; })), 0.003, 0.0014)));
    if (paw) p.mix(c["paws"], 0.85);
    if (tail) p.set(c["tail"]).mix(dark, 0.35 * pen);
  } else if (pat == "barred") {
    p.mix(tan, 0.55 * pen).mix(dark, 0.4 * strokes(p, 0.05, 0.012, 0.45, 12) * (face ? 0.5 : 1)).mix(light, trunk ? p.under(-14 + 16 * j, 5) : leg ? 0.5 * edge(down, 0.1, 0.1) : 0);
    // four pale bars over the rump, slanting down and back, dark between them
    if ((trunk || hind) && p.round > -6) {
      const double v = (q.loin[1] + 0.05 - p.z - 0.45 * (q.hips[0] + 0.08 - p.y)) / 0.047, i = floor(v), e = v - i;
      if (i >= 0 && i < 4 && p.y > q.hips[0] - 0.09) p.mix(dark, 0.75 * edge(e, 0.42, 0.08) * (1 - edge(e, 0.96, 0.06))).mix(light, 0.9 * edge(e + 0.05 * j, 0.06, 0.08) * (1 - edge(e + 0.05 * j, 0.44, 0.08)));
    }
    if (face) p.mix(light, 1 - edge(Y + 0.02 * far, -0.001 + 0.002 * ring, 0.004)).mix(dark, 0.35 * (1 - edge(line({{E[0], E[1], E[2] + 0.02}, E, {E[0] + 0.004, E[1], E[2] - 0.03}}), 0.012, 0.004)));
    if (paw) p.mix(light, 0.8);
    if (tail) p.set(c["tail"]).mix(dark, 0.6 * edge(p.round + 20 * j, 30, 10));
  } else if (pat == "bilby") {
    p.mix(light, 0.4 * pen).mix(tan, trunk || hind ? 0.55 * (1 - edge(abs(p.round + 14 * j + 4), 18, 8)) : 0).mix(light, trunk ? p.under(-18 + 16 * j, 5) : leg ? 0.75 * edge(down + 0.1 * ring, 0.1, 0.06) : 0);
    if (face) p.mix(light, 1 - edge(Y + 0.02 * far, 0.004 + 0.002 * ring, 0.004)).mix(tan, 0.4 * (1 - edge(abs(Y - 0.014), 0.008, 0.005))).mix(c["nose"], muz ? 0.3 * edge(far, 0.7, 0.2) : 0);
    if (paw) p.set(light);
    // a tail in three parts: grey, black, white
    if (tail) p.mix(dark, edge(s + 0.05 * ring, 0.24, 0.02)).mix(light, edge(s + 0.05 * ring, 0.62, 0.02));
    if (ear) p.set(c["earIn"]).mix(coat, 0.55 * (1 - tip));
  } else if (pat == "spotted") {
    const double dot = face ? spots(p, 0.032 * hs, 0.26, t.seed + 2) : spots(p, 0.058, 0.33, t.seed);
    p.mix(tan, 0.4 * pen).mix(dark, 0.3 * edge(p.round + 26 * j, 54, 12) * (leg || face ? 0 : 1)).mix(light, trunk ? 0.9 * p.under(-34 + 16 * j, 6) : 0).mix(light, dot * (muz ? 0 : leg ? 1 - edge(down, 0.35, 0.1) : face ? 0.9 * edge(Y, 0.02, 0.01) : tail ? 0 : 1));
    if (face) p.mix(light, 1 - edge(Y + 0.15 * X, 0.002 + 0.0025 * ring, 0.004)).mix(dark, 0.35 * (1 - edge(line({{E[0] - 0.012, E[1], E[2] + 0.014}, E}), 0.015, 0.004)));
    if (tail) p.mix(light, edge(s + 0.05 * ring, 0.84, 0.03)).mix(dark, 0.35 * pen);
    if (paw) p.mix(tan, 0.6);
    if (ear) p.set(coat).mix(light, 0.35 * tip);
  } else if (pat == "numbat") {
    // red before, nearly black behind, and seven white bands over that
    const double v = (q.chest[1] - 0.015 - p.z + 0.16 * (p.y - q.body[0])) / 0.052, back = trunk || hind ? edge(v + 0.4 * j, 0, 0.5) : 0, i = floor(v), e = v - i + 0.07 * j;
    p.mix(light, 0.22 * pen).mix(dark, 0.88 * back * (hind ? 1 - edge(down, -0.05, 0.1) : 1));
    if (back && i >= 0 && i < 7) p.mix(light, 0.95 * edge(e, 0.3, 0.07) * (1 - edge(e, 0.68, 0.07)) * (hind ? 1 - edge(down, -0.3, 0.08) : 1) * edge(p.round + 9 * j, -34, 6));
    p.mix(light, trunk ? p.under(-40 + 14 * j, 6) : 0);
    if (face) {
      const double bar = line({{0.014, 0.018, m.z(0.75)}, {E[0] - 0.002, E[1] - 0.002, E[2] + 0.008}, {A[0] - 0.002, A[1] - 0.014, A[2] + 0.004}});
      p.mix(light, max(1 - edge(Y, 0.004 + 0.002 * ring, 0.004), 1 - edge(abs(bar - 0.0125), 0.0042, 0.002))).mix(dark, 1 - edge(bar, 0.0078, 0.002));
    }
    if (tail) p.mix(light, 0.5 * pen).mix(dark, 0.25 * strokes(p, 0.05, 0.012, 0.5, 8));
    if (ear) p.set(coat).mix(light, 0.4 * tip);
  } else if (pat == "thylacine") {
    p.mix(tan, 0.4 * pen).mix(light, trunk ? 0.75 * p.under(-32 + 18 * j, 8) : leg ? 0.25 * edge(down, 0.1, 0.2) : 0);
    // the stripes: from behind the shoulder, short ones first, longest over the rump, and on to the root of the tail
    const double z0 = q.chest[1] - 0.06, z1 = q.tail[0][1] - 0.075, u = (z0 - p.z) / (z0 - z1), top = q.hips[0] + 0.066, v = (z0 - p.z + 0.32 * (top - p.y) * (u - 0.3)) / 0.0375 + 0.35 * (noise(p.x, p.y, p.z, 0.05, t.seed + 3) - 0.5), e = v - floor(v);
    const double to = lerp(0.045, 0.17, sin(PI * clamp(0.1 + 0.62 * u, 0, 1))) * (0.8 + 0.35 * noise(floor(v) * 3.1, 0.5, 0, 1, t.seed)), deep = (top - p.y) / to;
    if ((trunk || tail || hind) && u > 0 && u < 1 && deep < 1 && p.on.empty()) p.mix(dark, 0.92 * edge(e, 0.5 - 0.24 * (1 - deep) - 0.02, 0.05) * (1 - edge(e, 0.5 + 0.24 * (1 - deep) + 0.02, 0.05)));
    if (face) p.mix(light, max(0.8 * (1 - edge(Y + 0.1 * X, 0.004 + 0.002 * ring, 0.005)), 0.75 * (1 - edge(hypot((X - E[0]) * 0.8, Y - E[1] - 0.019), 0.0095, 0.004)))).mix(dark, max(muz ? 0.45 * edge(p.ny, 0.55, 0.15) * edge(far, 0.2, 0.3) : 0, 0.55 * (1 - edge(line({{E[0] - 0.014, E[1] - 0.008, E[2] + 0.014}, E}), 0.0115, 0.004))));
    if (tail) p.mix(dark, 0.4 * edge(s, 0.85, 0.06));
    if (paw) p.mix(dark, 0.45);
    if (ear) p.set(coat).mix(dark, 0.3);
  } else p.mix(tan, 0.35 * pen).mix(light, 0.5 * under);
  if (p.on == "earIn") p.set(c["earIn"]);
  if (paw && p.ny < -0.5) p.set(c["paws"]);
  // bare tails have rings of scales
  if (tail && p.on.empty() && (bare == "rat" || (bare == "mouse" && pat != "bilby")) && s > 0.2) {
    if (mod(p.along / 0.0105, 1) < 0.22) p.tone(0.82);
    p.on = "skin";
    return;
  }
  if (face && p.on.empty()) {
    if (p.cut.empty()) p.mix(pat == "devil" ? c["mouth"] : dark, 0.9 * (1 - edge(lipLine(p, m), 0.0026, 0.0016)));
    if (muz && far > 0.25 && far < 0.85 && abs(Y - 0.003) < 0.012 && cells(p.x, p.y, p.z, 0.0105 * hs, 3, 0.35).d < 0.15) p.tone(0.62);
  }
  combed(p, m);
}

void parts(Kit& k) {
  const Traits& t = k.traits;
  const Build& m = made(t);
  const double F = k.b("fur"), u = stanceOf(t).look.leg * k.b("paws");
  const Str kind = k.opt("frame"), face = k.opt("face");
  const bool light = kind == "light", hands = handed(t), slim = face == "numbat" || face == "quoll" || kind == "runner" || light;
  /** What is said for its face, or for all the others. */
  const auto by = [&](std::initializer_list<std::pair<std::string_view, double>> said, double other) {
    for (const auto& e : said) if (e.first == face) return e.second;
    return other;
  };
  visage(k, m, {
    .pupil = 0.72, .glint = 0.34,
    .fang = by({{"devil", 1.6}, {"quoll", 1.2}, {"thylacine", 1.4}, {"opossum", 1.15}, {"quokka", 0.4}, {"numbat", 0.3}, {"bandicoot", 0.5}, {"bilby", 0.5}}, 1),
    .teeth = by({{"devil", 1.7}, {"thylacine", 1.5}, {"opossum", 1.2}, {"numbat", 0.5}}, 1),
    .many = int(by({{"opossum", 9}, {"devil", 6}, {"thylacine", 8}, {"numbat", 9}}, 5)),
    .whiskers = by({{"devil", 1.1}, {"quokka", 0.8}, {"thylacine", 0.6}, {"numbat", 0.6}}, 1),
  });
  if (hands) fingers(k, u * 1.04, light ? 0.044 : 0.048);
  talons(k, u, (light ? 0.012 : 0.017) * k.b("claws"), {.fore = kind == "hopper" ? 1.35 : 1.2, .thick = light ? 0.0032 : 0.0042, .hands = hands});
  fur(k, m, {.fur = F, .tail = locks(t), .tailRise = k.opt("tail") == "brush" ? 0.26 : 0.16, .cheeks = slim ? 0 : by({{"devil", 0.45}, {"bandicoot", 0}, {"bilby", 0}, {"quokka", 0.75}}, 0.9), .back = slim && F < 0.6 ? 0.35 : 0.85});
  if (t.pattern == "opossum" && F > 0.6) longer(k, "lock", [](const ShagAt& q) { return q.part == "trunk" && q.s > 0.12 && q.s < 0.86 && q.n.y > 0.15 ? 0.6 : 0; }, 0.085 * F, {.gap = 0.05, .wide = 0.0135, .rise = 0.22, .seed = 9, .way = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.35, -0.2, -1); }});
  sail(k);
  if (k.opt("young") == "yes") riders(k, load(t));
  remember(k);
}

// ---- how they move ---------------------------------------------------------------------------------------------------------------------------------
using A = ClipContext;

/** By leg, how far it is from its hip to the ball of its foot, drawn out straight. */
struct Spans { Named<double> of; };
double span(const APose& p, std::string_view id) {
  return p.skel.kept.get<Spans>([&] {
    Spans all;
    for (const LegDef& l : p.skel.legs) {
      const List<V3> j = mapped(listOf<Str>(l.bones, l.toe), [&](const Str& b) { return p.skel.j(b); });
      double n = 0;
      for (size_t i = 1; i < j.size(); i++) n += hypot(j[i][1] - j[i - 1][1], j[i][2] - j[i - 1][2]);
      all.of[l.id] = 0.97 * n;
    }
    return all;
  }).of.at(id);
}

/** How far a scream opens the mouth, the head up or low for it, whether a foot beats the ground, and how many seconds of it there are. */
struct Roar { double gape = 0, high = 0, stamp = 0, long_ = 2.2; };
/** What a scream does: braced on spread forefeet, thrust forward, everything open that opens. */
AnimalClip scream(const Str& label, const Roar& o) {
  return clip(label, "voice", o.long_, false, [o](APose& p, double t, double, const A& a) {
    carried(p, a);
    const double T = o.long_, back = hold(t, 0, 0.26, 0.3, 0.5), k = hold(t, 0.28, 0.46, T - 0.62, T - 0.1), n = wave(t * 12.5) * hold(t, 0.46, 0.7, T - 0.9, T - 0.55);
    p.z += -0.1 * back + 0.13 * k;
    p.y -= 0.07 * back + 0.06 * k;
    p.up += 5 * back + (o.high * 0.2 - 3) * k + 0.7 * n;
    p.spine({.arch = 12 * back + (o.stamp ? 6 : 10) * k});
    p.shift("F", {.out = 0.13 * k});
    // one forefoot beats the ground, twice
    struct Beat { const char* id; double at; };
    for (const Beat& e : {Beat{"FL", 0.7}, Beat{"FR", 1.05}}) {
      const double b = hold(t, e.at, e.at + 0.11, e.at + 0.13, e.at + 0.21) * o.stamp;
      p.shift(e.id, {.up = 0.16 * b, .flex = 40 * b});
      p.leg(e.id, {.flat = 1 - 0.6 * b});
    }
    p.neck({.up = -10 * back + o.high * 0.5 * k + 1.4 * n}).head({.up = -8 * back + o.high * 0.55 * k + 1.8 * n, .left = 9 * k * wave((t - 0.28) * 0.9), .tilt = 4 * k * wave((t - 0.28) * 0.45)});
    p.jaw(o.gape * hold(t, 0.32, 0.5, T - 0.75, T - 0.35) + 3 * n);
    p.turn("Tongue", -0.16 * o.gape * k + 5 * n);
    p.ears({.back = 34 * back + 16 * k, .out = 10 * k});
    p.tail({.up = 12 * k, .wave = 5 * k, .at = t * 3});
    p.blink(max(0.5 * back, 0.42 * k));
  }, {.marks = {{"scream", 0.48}}});
}
/** Dead, as far as anybody can see, `k` of the way: over on its side, curled in, its mouth open and its tongue out. */
void dead(APose& p, double k) {
  const double q = max(0.0, k);
  down(p, q);
  p.spine({.arch = 24 * q, .left = 10 * q});
  p.neck({.up = 9 * q}).head({.up = 15 * q});
  p.jaw(17 * q);
  p.turn("Tongue", 26 * q, 34 * q);
  p.scales.set("Tongue", {1, 1, 1 + 0.7 * q});
  p.tail({.up = 6 * q, .curl = 34 * q, .sweep = 10 * q});
  p.ears({.back = 22 * q, .out = 14 * q});
}
struct Begging { double up = -0.42, ahead = 0.42, apart = 0.16, curl = 42; };
/** Up on its haunches with its hands together before its breast, `k` of the way; `up` and `ahead` move them, `own` one of them. */
void begging(APose& p, const A& a, double k, const Begging& o, const Fn<V3(int side)>& own = {}) {
  squat(p, a, k, 52);
  hands(p, a, ramp(k, 0.25, 0.95), {.ahead = o.ahead, .up = o.up, .apart = o.apart, .curl = o.curl, .splay = 18}, own);
}
/** How far up its own face a hand goes: the glider's arms are short for its eyes. */
double upTheFace(const A& a) { return a.options["frame"] == "light" ? 0.8 : 1; }

/** Four feet out to the corners of the sky, `open` of the way from drawn out long. */
void corners(APose& p, const A& a, double k, double open, double flap = 0) {
  const Now now(p, a);
  for (const LegDef& l : p.skel.legs) {
    const bool fore = l.kind == "fore";
    const double R = span(p, l.id);
    const V3 q = p.skel.j(l.bones[0]);
    const Vec3 at = now.at(fore ? "Chest" : "Hips", {q[0] + l.side * R * (fore ? 0.93 : 0.66) * open, q[1] - 0.012 - 0.03 * (1 - open) + 0.006 * wave(flap + l.side * 0.2), q[2] + R * lerp(fore ? 0.85 : -0.82, fore ? 0.2 : -0.52, open)});
    reach(p, a, l.id, at, k);
    p.leg(l.id, {.flat = 1 - k, .curl = (fore ? -20 : 16) * k, .lay = 0, .splay = (fore ? 60 : 80) * open});
  }
}

/** Whoever rides moves a little for himself, whatever she does; and in the ones where she shakes they press themselves flat. */
AnimalClip riding(const Str& name, const AnimalClip& c) {
  if (name == "Stand") return c;
  bool shaken = false;
  for (const char* e : {"Run", "Canter", "Jump", "Shake", "Scream", "Scared"}) shaken = shaken || name.find(e) != Str::npos;
  // (a gait is counted in strides)
  const double seconds = c.length.isGait() ? 1 : c.length.seconds, wild = shaken ? 1 : 0, slow = max(1.0, round(seconds / 2.4));
  return c.with({.fn = [first = c.fn, loop = c.loop, seconds, wild, slow](APose& p, double t, double u, const A& a) {
    first(p, t, u, a);
    if (!p.skel.has("Young1")) return;
    const double at = t / seconds, ends = loop ? 1 : sin(PI * at);
    for (int i = 1; i <= 4; i++) {
      p.turn("Young" + std::to_string(i), 2 * ends * wave(at * slow + i * 0.31), 0, 3 * ends * wave(at * slow * 2 + i * 0.4));
      p.turn("YoungHead" + std::to_string(i), 12 * wild * ends + 5 * ends * wave(at * slow * 2 + i * 0.23), (1 - 0.7 * wild) * 24 * ends * wave(at * slow + i * 0.37), 8 * ends * wave(at * slow + i * 0.17));
    }
  }});
}
OwnClips ridden(OwnClips all) {
  for (auto& [name, c] : all) if (c) c = riding(name, *c);
  return all;
}

OwnClips clips() {
  // (all of the plan's as well, for the riders' sake; and a place for what only some of them do)
  OwnClips all;
  for (const auto& [name, c] : QUADRUPED()) all[name] = c;
  all["SneakFast"] = HUNTING()["SneakFast"];
  all.take(CURLED());
  all.take(SITTING());
  all.take({
    {"Jump", JUMP()},
    {"Scared", SCARED()},
    {"Dig", DIG()},
    // it is said to be a faint; nobody has ever got one to admit it
    {"PlayDead", clip("Drop dead", "tricks", 2.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double fright = hold(t, 0.05, 0.16, 0.5, 0.75), sway = hold(t, 0.62, 0.9, 1.05, 1.35), fall = keys(t, {{1.12, 0}, {1.62, 1.05}, {1.76, 0.965}, {1.9, 1.01}, {2.02, 1}}), twitch = hold(t, 2.14, 2.17, 2.2, 2.32);
      p.y += 0.09 * hold(t, 0.05, 0.13, 0.15, 0.26) - 0.07 * fright;
      p.z -= 0.13 * ramp(t, 0.06, 0.24) * (1 - ramp(t, 1.1, 1.6));
      p.up += 8 * fright - 3 * sway;
      p.spine({.arch = 9 * fright});
      p.neck({.up = 12 * fright, .left = 14 * sway}).head({.up = 5 * fright + 16 * sway, .left = 9 * sway, .tilt = -20 * sway});
      p.jaw(27 * fright);
      p.x += 0.07 * wave((t - 0.62) * 1.7) * sway;
      p.roll += -7 * wave((t - 0.62) * 1.7) * sway;
      p.shift("FL", {.up = 0.1 * hold(t, 0.8, 0.9, 1, 1.1)});
      dead(p, fall);
      p.turn("LeftFoot", 20 * twitch).turn("LeftThigh", -8 * twitch);
      p.ears({.back = 24 * fright});
      p.tail({.up = 10 * fright, .wave = 8 * fright, .at = t * 5});
      p.blink(max(keys(t, {{0.6, 0}, {0.95, 0.65}, {1.1, 0.4}, {1.55, 1}, {2.6, 1}}), 0.0));
    }, {.into = "Feign", .marks = {{"drop", 1.6}}})},
    {"Feign", clip("Stay dead", "tricks", 8, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      dead(p, 1);
      // is he gone?
      const double peep = hold(t, 3.1, 3.3, 5.3, 5.45), l = keys(t, {{3.3, 0}, {3.7, 22}, {4.2, 22}, {4.5, -22}, {5, -22}, {5.3, 0}});
      p.breathe(u * 2, 0.4);
      p.look(l * peep, 6 * peep);
      p.ears({.back = -18 * hold(t, 2.7, 2.8, 5.2, 5.5), .turn = 26 * hold(t, 2.7, 2.8, 3.2, 3.5)}, 'L');
      p.head({.up = 3 * peep});
      p.turn("LeftFoot", 12 * hold(t, 6.4, 6.44, 6.48, 6.6));
      p.tail({.wave = 2 * hold(t, 3, 3.3, 5, 5.5), .at = t});
      p.blink(max(1 - 0.62 * peep, hold(t, 5.3, 5.45, 7.9, 8)));
    })},
    {"ComeRound", clip("Come back to life", "tricks", 3.2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = 1 - keys(t, {{1.3, 0}, {2.1, 1.03}, {2.4, 1}}), look = hold(t, 0.45, 0.8, 1.35, 1.8), w = hold(t, 2.35, 2.5, 2.75, 3.05);
      dead(p, k);
      p.neck({.up = 12 * look}).head({.up = 7 * look, .left = 17 * look * wave((t - 0.45) * 1.05), .tilt = 9 * w * wave(t * 6)});
      p.spine({.twist = 5 * w * wave(t * 6 + 0.2)});
      p.jaw(-9 * look * k);
      p.ears({.back = -26 * look * k, .turn = 18 * look});
      p.tail({.wave = 7 * w, .at = t * 3});
      p.blink(max(max(1 - ramp(t, 0.12, 0.4), blinks(t, 0.75, 1.5)), 0.6 * w));
    }, {.into = "Idle"})},
    {"Scream", std::nullopt},
    {"WashFace", clip("Wash its face", "tricks", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // both hands down over the muzzle from behind the ears, again and again; then they are licked
      const double rub = hold(t, 0.25, 0.6, 2.6, 2.95), lick = hold(t, 2.85, 3.05, 3.65, 3.9), w = wave(t * 1.5 - 0.1), s = upTheFace(a);
      p.neck({.up = -8 * rub - 5 * lick + 5 * w * rub}).head({.up = -15 * rub - 12 * lick + 9 * w * rub, .tilt = 8 * rub * wave(t * 0.5)});
      begging(p, a, 1, {.up = -0.42 + 0.24 * rub + 0.1 * lick + 0.13 * w * rub * s, .ahead = 0.42 + 0.16 * rub + 0.12 * lick - 0.05 * w * rub, .apart = 0.16 + 0.1 * rub * (0.6 + 0.4 * w) - 0.05 * lick, .curl = 44 + 20 * rub}, [&](int g) { return V3{0, 0.04 * wave(t * 1.5 + 0.15 * g) * rub, 0}; });
      p.ears({.back = 8 + 17 * rub * max(0.0, w)});
      p.jaw(6 * lick * (1 + wave(t * 4.5)));
      p.turn("Tongue", 8 * lick * wave(t * 4.5));
      p.tail({.wave = 4, .at = u});
      p.blink(max(max(0.9 * rub, 0.3 * lick), blinks(t, 0.1)));
    })},
    {"CarryYoung", std::nullopt},
    {"Launch", std::nullopt},
    {"Glide", std::nullopt},
    {"Alight", std::nullopt},
    {"Smile", std::nullopt},
    {"Termites", std::nullopt},
    {"Call", call({.label = "Click its teeth", .beats = beats(4, 0.3, 0.21, 0.13), .gape = 15, .up = -8, .jerk = 2, .ears = 4, .end = 1.2})},
  });
  return ridden(all);
}

// ---- what only some of them do ---------------------------------------------------------------------------------------------------------------------
/** For all but the opossums, who are the actors: the others stay alive. */
OwnClips NO_ACTOR() { return {{"PlayDead", std::nullopt}, {"Feign", std::nullopt}, {"ComeRound", std::nullopt}}; }

/** A mother with her young on her back goes slowly, and counts them. */
OwnClips CARRY() {
  return {{"CarryYoung", clip("Carry the young, and count them", "move", "walk", true, [](APose& p, double t, double u, const A& a) {
    carried(p, a, 0.3);
    const double look = hold(t, 0.3, 0.38, 0.62, 0.72), n = wave(t * 12) * hold(t, 0.36, 0.42, 0.58, 0.64);
    const Gait& g = a.gaits["walk"];
    p.y -= 0.05;
    stride(p, g.with({.roll = g.roll.value_or(0) * 1.5, .bend = g.bend.value_or(0) * 1.2}), u, {.much = 0.85});
    p.level(0.6);
    p.neck({.up = 14 * look, .left = 48 * look}).head({.up = 8 * look + 3 * n, .left = 38 * look, .tilt = 12 * look});
    p.spine({.left = 14 * look});
    p.ears({.back = 4 * wave(u * 2), .turn = 12 * look});
    p.tail({.up = 14, .curl = 26, .wave = 6, .at = u});
    p.blink(blinks(t * 5, 1.3, 2.6, 4.4));
  }, {.strides = 5, .speed = 0.75})}};
}

OwnClips GLIDING() {
  return {
    {"Launch", clip("Throw itself off", "air", 0.95, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double low = hold(t, 0, 0.26, 0.3, 0.42), off = ramp(t, 0.3, 0.42), open = ramp(t, 0.46, 0.84), up = hold(t, 0.28, 0.42, 0.52, 0.85);
      p.through = true;
      p.y += -0.2 * low + 2.2 * sin((PI / 2) * clamp((t - 0.31) / 0.64, 0, 1));
      p.up += -5 * low + 30 * up - 7 * open;
      p.spine({.arch = 16 * low - 13 * off});
      p.neck({.up = 6 * open}).head({.up = -10 * up + 9 * open});
      corners(p, a, off, open);
      spread(p, open * (1 + 0.12 * sin(open * TAU) * (1 - open)));
      p.ears({.back = 30 * off});
      p.tail({.up = 12 * low + 20 * up - 2 * off});
    }, {.into = "Glide", .marks = {{"leap", 0.36}}})},
    {"Glide", clip("Glide", "air", 2.4, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      p.through = true;
      // flat on the air, the skin tight from the fifth finger to the ankle, the tail steers
      const double w = wave(u);
      p.y += 2.2 + 0.08 * wave(u * 2);
      p.up -= 7 - 2 * wave(u * 2);
      p.roll += 7 * w;
      p.left += 2.5 * w;
      p.spine({.arch = -13});
      p.neck({.up = 6, .left = 6 * w}).head({.up = 9 - 2 * wave(u * 2), .tilt = -6 * w});
      corners(p, a, 1, 1, u * 6);
      spread(p, 1, 4 * wave(u * 12));
      p.ears({.back = 30 + 4 * wave(u * 4)});
      p.tail({.up = -2, .sweep = -26 * w, .at = u * 2, .dip = 3});
      p.blink(0.1);
    }, {.speed = 9})},
    {"Alight", clip("Swing up and land", "air", 1, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // the nose goes up and the skin becomes a brake; hind feet first, then the hands
      const double brake = hold(t, 0, 0.3, 0.38, 0.62), fly = 1 - ramp(t, 0.36, 0.56), sunk = hold(t, 0.5, 0.64, 0.68, 0.98);
      p.through = t < 0.5;
      p.y += 2.2 * keys(t, {{0, 1}, {0.2, 0.82}, {0.56, 0}, {1, 0}}) - 0.2 * sunk;
      p.up += -7 * fly + 42 * brake - 6 * sunk;
      p.spine({.arch = -13 * fly + 15 * sunk});
      p.neck({.up = 6 * fly - 8 * brake}).head({.up = 9 * fly - 18 * brake + 4 * sunk});
      corners(p, a, fly, 1 - ramp(t, 0.3, 0.52));
      spread(p, (1 + 0.1 * brake) * (1 - ramp(t, 0.32, 0.56)));
      p.ears({.back = 30 * fly});
      p.tail({.up = -2 * fly + 26 * brake + 16 * sunk});
      p.blink(max(0.1 * fly, blinks(t, 0.62)));
    }, {.into = "Idle", .marks = {{"land", 0.56}}})},
  };
}

/** It has been told that it looks as if it smiled, and has made it its trade. */
OwnClips SMILING() {
  return {{"Smile", clip("Smile for the picture", "tricks", 4.4, false, [](APose& p, double t, double, const A& a) {
    carried(p, a);
    const double k = keys(t, {{0, 0}, {0.55, 1.04}, {0.75, 1}, {3.6, 1}, {4.3, 0}}), s = hold(t, 0.8, 1.05, 3.2, 3.5), nod = hold(t, 1.9, 2.1, 2.7, 2.9);
    p.neck({.left = 8 * s * wave(t * 0.4)}).head({.up = 6 * s + 4 * nod * wave(t * 2.6), .tilt = 15 * hold(t, 0.8, 1.1, 1.8, 2.05) - 15 * hold(t, 2.05, 2.3, 3.1, 3.4)});
    begging(p, a, max(0.0, k), {.up = -0.46 + 0.05 * s, .apart = 0.12});
    p.jaw(13 * s + 2 * s * wave(t * 3));
    p.ears({.back = 7 * s, .out = 8 * s});
    p.ears({.turn = 18 * hold(t, 2.3, 2.4, 2.6, 2.8)}, 'R');
    p.tail({.wave = 5 * s, .at = t});
    p.blink(max(0.42 * s, blinks(t, 0.4, 3.5)));
  }, {.into = "Idle", .marks = {{"click", 1.4}}})}};
}

/** Its tongue is a third as long as itself, and there are twenty thousand of them every day. */
OwnClips TERMITES() {
  return {{"Termites", clip("Lick up termites", "eat", 3.6, true, [](APose& p, double t, double u, const A& a) {
    carried(p, a);
    const double lift = hold(t, 2.75, 2.95, 3.3, 3.55), flick = (1 - lift) * pow(max(0.0, wave(t * 5 / 2)), 0.7);
    graze(p, a, 1, 0.05 + 0.2 * lift);
    p.neck({.left = 9 * wave(u)}).head({.up = 2 * wave(t * 5) + 9 * lift, .left = 5 * wave(u + 0.1)});
    p.jaw(5 + 5 * flick + 7 * lift * max(0.0, wave(t * 5)));
    p.scales.set("Tongue", {1 - 0.25 * flick, 1, 1 + 3.4 * flick});
    p.turn("Tongue", 5 * flick);
    // one hand scrapes the lid off the passage
    const double r = hold(t, 0.3, 0.5, 1.3, 1.5), w = wave(t * 3);
    p.shift("FR", {.up = 0.09 * max(0.0, wave(t * 3 + 0.25)) * r, .ahead = (0.18 + 0.12 * w) * r});
    p.leg("FR", {.flat = 1 - 0.5 * r, .curl = 20 * r});
    p.ears({.turn = 16 * hold(t, 1.7, 1.8, 2.3, 2.5)}, 'L');
    p.tail({.up = 4, .wave = 5, .at = u});
    p.blink(blinks(t, 0.8, 2.4));
  })}};
}

/** They sit down as a dog does. */
OwnClips AS_DOGS() { const Clips& q = QUADRUPED(); return {{"SitDown", q["SitDown"]}, {"Sit", q["Sit"]}, {"StandUp", q["StandUp"]}}; }
/** No jaw among the furred ones opens as far, and it yawned at people it did not care for. */
AnimalClip GAPE() {
  const AnimalClip& yawn = QUADRUPED()["Yawn"];
  return yawn.with({.label = "Yawn as wide as a door", .fn = [first = yawn.fn](APose& p, double t, double u, const A& a) {
    first(p, t, u, a);
    const double k = hold(t, 0.4, 1.15, 1.6, 2);
    p.jaw(26 * k);
    p.head({.up = 6 * k});
    p.ears({.back = 8 * k});
  }});
}

/** How a `bounce` goes: how much of the stride it is in the air, how far the back bends and the trunk pitches, how long each pair of feet is on the ground, and what the feet do. */
struct Bound { double fly = 0, arch = 0, pitch = 0, hind = 0, fore = 0, deep = 0, roll = 0, trail = 0; V2 lift{}; };
/** The bound of those with long hind feet: thrown off both of them, stretched in the air (`fly` of the stride), down on the hands, and the back bent until the hind feet are down ahead of them. */
void bounce(APose& p, double u, const Gait& g, const Bound& o) {
  const double off = 1 - o.fly, land = off - o.hind, h = riseOf(g.time, o.fly), v = (4 * h) / o.fly, v1 = (u - off) / o.fly;
  struct Foot { const char* id; double lag; };
  for (const Foot& e : {Foot{"FL", 0}, Foot{"FR", 0.08}}) {
    const Step s = step(u, e.lag, o.fore);
    LegPose& q = p.legs[e.id];
    q.ahead += s.way * g.stride * o.fore * 0.5 * 0.7 - 0.06;
    if (s.on >= 0) q.tip = 30 * ramp(s.on, 0.6, 1);
    else {
      q.up += o.lift[0] * pow(sin(PI * pow(s.air, 0.8)), 1.2);
      q.flat = 1 - ramp(s.air, 0, 0.25) * (1 - ramp(s.air, 0.75, 1));
      q.tip = 30 * (1 - ramp(s.air, 0, 0.3));
      q.flex = 34 * sin(PI * s.air);
      q.curl = 44 * sin(PI * pow(s.air, 0.6));
    }
  }
  for (const Foot& e : {Foot{"HL", 0}, Foot{"HR", 0.012}}) sole(p, e.id, step(u, land + e.lag, o.hind), {.half = g.stride * o.hind * 0.5, .mid = -0.3, .lift = o.lift[1], .out = 0.1, .roll = o.roll, .tuck = -8, .curl = 22, .trail = o.trail});
  const double out = pulse(u, off + 0.5 * o.fly, 0.3);
  p.shift("F", {.up = 0.6 * o.trail * out, .ahead = 0.4 * o.trail * out});
  p.y += 0.06 + 0.12 * pulse(u, land - 0.06, 0.34) - 0.05 * pulse(u, 0.03, 0.2) + (u > off ? 4 * h * v1 * (1 - v1) : path(u, {{0, 0, -v}, {land * 0.42, -0.5 * o.deep, 0}, {land * 0.9, -0.1, 0}, {land + o.hind * 0.42, -o.deep, 0}, {off, 0, v}}));
  tilt(p, o.pitch * cos(TAU * (u - off - 0.02)) - 0.2 * o.pitch);
  const double bent = 0.2 * o.arch + o.arch * cos(TAU * (u - land - 0.02));
  p.spine({.arch = bent});
  p.hips(0.25 * bent);
  lean(p, 18);
  within(p, "H");
  within(p, "F");
}
OwnClips HOPPING() {
  return {
    {"Trot", std::nullopt}, {"SneakFast", std::nullopt},
    {"Canter", clip("Hop along", "move", "canter", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 0.5);
      bounce(p, u, a.gaits["canter"], {.fly = 0.28, .arch = 19, .pitch = 10, .hind = 0.32, .fore = 0.22, .deep = 0.02, .roll = 0.12, .trail = 0.42, .lift = {0.24, 0.2}});
      p.level(0.8);
      p.ears({.back = 14 + 9 * wave(u - 0.05)});
      p.tail({.up = 9 * wave(u + 0.55), .at = u, .turns = 0.4, .dip = 5});
    })},
    {"Run", clip("Bound away", "move", "gallop", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 1);
      bounce(p, u, a.gaits["gallop"], {.fly = 0.34, .arch = 27, .pitch = 12, .hind = 0.25, .fore = 0.14, .deep = 0, .roll = 0.08, .trail = 0.6, .lift = {0.3, 0.24}});
      p.neck({.up = -8}).level(0.82);
      p.ears({.back = 34 + 11 * wave(u - 0.05)});
      p.tail({.up = 12 + 11 * wave(u + 0.55), .at = u, .turns = 0.4, .dip = 6});
      p.blink(0.1);
    })},
    {"Sneak", clip("Creep", "move", "stalk", true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      static const Named<double> beat{{"HL", 0}, {"FL", 0.27}, {"HR", 0.5}, {"FR", 0.77}};
      const Gait& g = a.gaits["stalk"];
      const double half = (g.stride * g.down) / 2;
      p.y -= 0.1;
      p.up -= 3;
      p.spine({.arch = -6, .left = 5 * wave(u)});
      p.neck({.up = -13}).head({.up = 14 + 2 * wave(u * 2)});
      for (const LegDef& l : p.skel.legs) {
        const Step s = step(u, beat.at(l.id), g.down);
        if (l.kind == "hind") { sole(p, l.id, s, {.half = half, .mid = 0.05, .lift = 0.14, .curl = 14, .keep = 0.85}); continue; }
        const double v = max(0.0, s.air);
        LegPose& q = p.legs[l.id];
        q.ahead += s.way * half + 0.08;
        q.up += 0.15 * sin(PI * v);
        q.curl = 36 * sin(PI * v);
        q.tip = s.on > 0.7 ? 60 * (s.on - 0.7) : 0;
        q.flat = 1 - sin(PI * v);
      }
      p.x += 0.04 * wave(u + 0.1);
      p.ears({.back = -8 + 7 * wave(u)});
      p.tail({.up = -5, .wave = 4, .at = u});
    })},
  };
}
/** Their strides: long ones, and slow for so small a beast. */
Named<Gait> HOP() { return {{"gallop", {.time = 0.94, .stride = 3.6}}, {"canter", {.time = 1.05, .stride = 2.2}}}; }

// ---- what they wear --------------------------------------------------------------------------------------------------------------------------------
void teaCosy(Kit& k) {
  const HatPlace c = crown(k);
  const double r = c.r * 0.92;
  const Mat4 m = c.at(0, 0.02, -0.1);
  const auto knit = [](Vec3& p, double a, int) { const double f = 1 + 0.035 * cos(a * 14); p.x *= f; p.z *= 1.08 * f; };
  turned(k, "wool", m, sized({{0.9, -0.4}, {1.0, -0.42}, {1.02, -0.2}, {0.95, 0.04}, {0.81, 0.26}, {0.6, 0.44}, {0.34, 0.55}, {0.12, 0.59}, {0.001, 0.59}}, r), c.skin, 56, knit);
  turned(k, "stripe", m, sized({{0.96, -0.46}, {1.08, -0.46}, {1.13, -0.36}, {1.12, -0.24}, {1.0, -0.2}}, r), c.skin, 56, knit);
  for (const V2& e : {V2{0.975, 0.03}, V2{0.82, 0.27}}) hoop(k, "stripe", moved(m, 0, e[1] * r, 0), e[0] * r, r * 0.045, c.skin, 1.08);
  // a bobble that has seen many washes, and two leaves that make a strawberry of it
  const Vec3 top = in(m, 0, 0.78 * r, 0);
  k.bead("bobble", top, r * 0.23, c.skin, {.rows = 9, .cols = 14, .warp = [](Vec3& p) { p.multiplyScalar(0.92 + 0.13 * sin(p.x * 9 + 1) * sin(p.y * 8) * sin(p.z * 9 + 2)); }});
  for (int i = 0; i < 46; i++) {
    const double y = 1 - (2 * (i + 0.5)) / 46, a = i * 2.4, q = sqrt(1 - y * y);
    const Vec3 d(cos(a) * q, y, sin(a) * q);
    k.lock(top.clone().addScaledVector(d, r * 0.17), d, {.len = r * 0.17, .wide = r * 0.055, .thick = 0.7, .droop = 0.2, .skin = c.skin, .points = 3, .sink = "bobble"});
  }
  for (double a : {0.5, 2.4, 4.4}) plate(k, "leaf", frameAt(in(m, cos(a) * 0.34 * r, 0.6 * r, sin(a) * 0.34 * r), Vec3(cos(a) * 0.45, 1, sin(a) * 0.45), Vec3(cos(a), 0, sin(a))), [&](double q) { return r * 0.33 * (0.42 + 0.58 * pow(abs(sin(q)), 1.6)); }, r * 0.03, c.skin, {.dome = r * 0.05, .cols = 20});
}

void biscuit(Kit& k) {
  const Build& b = made(k.traits);
  const Skin s = k.on("Jaw");
  const double wide = b.F.muzzle.back().wide, R = (0.026 + 0.3 * wide) * b.hs;
  const Mat4 m = frameAt(v3(b.h(0, b.F.lips[2] - 0.004, b.z(1) + 0.012)).add(Vec3(0, 0, R * 0.5)), {0, 1, 0.5}, {0, 0, 1});
  // (bitten off to the left of where it is held)
  const auto edgeOf = [&](double a) {
    const double d = atan2(sin(a - 0.55), cos(a - 0.55));
    return R * (1 - (abs(d) < 0.62 ? 0.42 * pow(cos((d / 0.62) * 1.5708), 0.6) + 0.05 * abs(sin(d * 11)) : 0) + 0.02 * sin(a * 7));
  };
  plate(k, "dough", m, edgeOf, R * 0.13, s, {.dome = R * 0.07, .cols = 46});
  plate(k, "crumb", m, [&](double a) { return edgeOf(a) * 1.012; }, R * 0.05, s, {.cols = 46});
  for (const V3& e : {V3{-0.45, 0.3, 1}, V3{-0.1, 0.62, 0.8}, V3{0.12, 0.12, 1.1}, V3{-0.55, -0.25, 0.8}, V3{0.5, -0.12, 0.9}, V3{-0.05, -0.4, 0.8}, V3{0.28, -0.6, 1}}) k.bead("chip", in(m, e[0] * R, R * (0.16 + 0.03 * e[2]), e[1] * R), {R * 0.12 * e[2], R * 0.07, R * 0.1 * e[2]}, s, {.rows = 5, .cols = 8, .turn = {30, e[0] * 90, 0}});
}

void wreath(Kit& k) {
  const Anchor a = k.collar();
  const List<RingPoint> out = k.strap("twig", a.at, a.ahead, {.wide = a.r * 0.26, .thick = a.r * 0.17, .round = true, .skin = k.skinAt});
  const int n = int(out.size());
  const Vec3 z = a.ahead.clone().normalize();
  // the leaves lie along it, two by two, all one way round from the top
  for (int i = 0; i < n * 2; i++) {
    const int j = i / 2, side = i % 2 ? 1 : -1;
    const RingPoint &q = out[j % n], &e = out[(j + 1) % n];
    const Vec3 t = e.p.clone().sub(q.p).normalize().multiplyScalar(j < n / 2.0 ? 1 : -1);
    k.lock(q.p.clone().addScaledVector(q.n, -a.r * 0.04), t.clone().multiplyScalar(0.75).addScaledVector(z, side * 0.75).addScaledVector(q.n, 0.42), {.len = a.r * 0.56, .wide = a.r * 0.17, .thick = 0.2, .droop = 0.12, .flat = q.n, .skin = k.skinAt(q.p), .points = 5, .sink = "leaf", .belly = 0.55});
  }
  for (const V2& f : {V2{0.2, 0.8}, V2{0.3, 1}, V2{0.7, 1}, V2{0.8, 0.8}}) {
    const RingPoint& q = out[int(round(f[0] * n)) % n];
    const Skin s = k.skinAt(q.p);
    const double R = a.r * 0.46 * f[1];
    const Mat4 m = frameAt(q.p.clone().addScaledVector(q.n, a.r * 0.17), q.n.clone().addScaledVector(z, 0.55));
    plate(k, "lily", m, [&](double b) { return R * (0.42 + 0.58 * pow(abs(cos(b * 3)), 0.8)); }, R * 0.05, s, {.dome = -R * 0.12, .cols = 48, .wave = [&](const Vec3& p, double) { return 0.5 * pow(hypot(p.x, p.z), 2) / R; }});
    for (int i = 0; i < 4; i++) {
      const double b = i * 1.57 + f[0] * 9;
      const Vec3 tip = in(m, cos(b) * R * 0.2, R * 0.42, sin(b) * R * 0.2);
      k.cord("lily", {in(m, 0, 0, 0), tip}, R * 0.03, s, {.cols = 4});
      k.bead("pollen", tip, R * 0.075, s, {.rows = 5, .cols = 6});
    }
  }
  // the ribbon: a bow under the chin and two ends with a gold edge
  const RingPoint& low = out[int(round(n / 2.0)) % n];
  const Skin s = k.trunkAt(low.p);
  const double w = a.r * 0.22;
  const Vec3 face = low.n.clone().addScaledVector(z, 0.9).normalize(), o = low.p.clone().addScaledVector(face, a.r * 0.13), x(1, 0, 0), dn = Vec3(0, -1, 0).addScaledVector(face, 0.12).normalize();
  k.bead("ribbon", o, {w * 0.5, w * 0.55, w * 0.42}, s, {.rows = 7, .cols = 10});
  const double room = max(0.25, min(0.92, (o.y - 0.02) / a.r - 0.1));
  for (int g : {1, -1}) {
    const List<Vec3> loop = mapped(List<V3>{{0, 0, 0}, {0.55, 0.22, 0.1}, {0.78, 0.02, 0.05}, {0.5, -0.14, 0.12}, {0, 0, 0.02}}, [&](const V3& e) { return Vec3(o.clone().addScaledVector(x, g * e[0] * a.r * 0.75).addScaledVector(UP, e[1] * a.r * 0.75).addScaledVector(face, e[2] * a.r)); });
    sweep(k.sink("ribbon"), loop, Girth(w * 0.13, w * 0.62), s, {.cols = 8, .caps = true, .up = x});
    const List<Vec3> end = mapped(List<double>{0, 0.4, 0.75, 1}, [&](double f) { return Vec3(o.clone().addScaledVector(dn, f * a.r * room).addScaledVector(x, g * a.r * (0.06 + 0.3 * f)).addScaledVector(face, a.r * (0.03 + 0.05 * sin(f * 5)))); });
    sweep(k.sink("ribbon"), end, Girth(w * 0.62, w * 0.1), s, {.cols = 8, .caps = true, .up = face});
    k.cord("edge", mapped(List<double>{-0.6, 0, 0.6}, [&](double q) { return Vec3(end[3].clone().addScaledVector(x, q * w).addScaledVector(face, w * 0.05)); }), w * 0.13, s, {.cols = 5});
  }
}

void beltBag(Kit& k) {
  const V3 body = k.j("Body"), loin = k.j("Loin");
  const Vec3 mid(0, lerp(body[1], loin[1], 0.72) - 0.02, lerp(body[2], loin[2], 0.72));
  double u = 0;
  for (const RingPoint& e : k.ring(mid, {0, 0, 1}, 24)) u += e.p.distanceTo(mid);
  u /= 24;
  const List<RingPoint> out = k.strap("belt", mid, {0, 0.1, 1}, {.wide = u * 0.2, .thick = u * 0.045, .skin = k.trunkAt});
  const int n = int(out.size());
  const RingPoint& q = out[int(round(n * 0.27))];
  const Skin s = k.trunkAt(q.p);
  // (in the frame: +Y out of the flank, +Z ahead, so +X is up along it on its left)
  const Mat4 m = frameAt(q.p.clone().addScaledVector(q.n, u * 0.12), q.n, {0, 0, 1});
  const auto at = [&](double x, double y, double z) { return in(m, x * u, y * u, z * u); };
  pad(k, "bag", m, {0.27 * u, 0.17 * u, 0.44 * u}, s, 0.45, [](Vec3& p) { if (p.x < 0) p.y *= 1.12; });
  const double up = either(sign(at(1, 0, 0).y - at(0, 0, 0).y), 1);
  pad(k, "flap", moved(m, up * 0.06 * u, -0.012 * u, 0), {0.225 * u, 0.2 * u, 0.45 * u}, s, 0.5);
  k.cord("zip", mapped(List<double>{-0.34, -0.17, 0, 0.17, 0.34}, [&](double z) { return at(up * (0.1 - 0.35 * z * z), 0.195 - 0.2 * z * z, z); }), u * 0.018, s, {.cols = 6});
  k.cord("zip", {at(up * 0.07, 0.19, 0.3), at(0, 0.215, 0.33), at(up * -0.07, 0.205, 0.34)}, u * 0.024, s, {.cols = 6});
  // what is in it looks out at the top: a biscuit, and something green
  plate(k, "dough", frameAt(at(up * 0.25, 0.02, -0.12), at(0, 1, 0.25).sub(at(0, 0, 0)), {0, 1, 0}), [&](double a) { return u * 0.17 * (1 + 0.03 * sin(a * 6)); }, u * 0.028, s, {.cols = 24});
  for (int e : {0, 1, 2}) k.lock(at(up * 0.2, 0.03, 0.14 + 0.05 * e), at(up * 1, 0.1 * e, -0.3 + 0.45 * e).sub(at(0, 0, 0)), {.len = 0.24 * u, .wide = 0.055 * u, .thick = 0.25, .droop = 0.25, .skin = s, .points = 5, .sink = "leaf", .belly = 0.5});
  const RingPoint& shut = out[int(round(n * 0.92)) % n];
  buckle(k, "zip", shut, u * 0.13, Vec3(0, 0, 1), k.trunkAt(shut.p));
}

void parachute(Kit& k) {
  const Anchor a = k.need("saddle");
  const double r = a.r, by = k.j("Body")[1], long_ = min(1.25 * r, (k.j("Chest")[2] - k.j("Loin")[2]) * 0.5);
  const Skin s = k.trunkAt(a.at);
  const auto at = [&](double x, double y, double z) { return Vec3(Vec3(x * r, y * r, z * long_).add(a.at)); };
  const List<List<RingPoint>> hoops = mapped(List<double>{0.62, -0.72}, [&](double f) {
    const double z = a.at.z + f * long_;
    const Vec3 top = *k.flesh.hit({0, by, z}, {0, 1, 0}, 1, true);
    const Vec3 low = *k.flesh.hit({0, by, z}, {0, -1, 0}, 1, true);
    return k.strap("strap", Vec3(0, (top.y + low.y) / 2, z), {0, 0, 1}, {.wide = r * 0.17, .thick = r * 0.05, .skin = k.trunkAt});
  });
  pad(k, "pack", Mat4().makeTranslation(at(0, 0.26, 0)), {0.66 * r, 0.33 * r, 1.02 * long_}, s, 0.55, [](Vec3& p) { p.x *= 1 - 0.1 * max(0.0, p.y); if (p.y < 0) p.y += 0.35 * (1 - p.x * p.x) * -p.y; });
  // four flaps folded to the middle, held by a pin, and silk that will not wait
  struct Flap { double x, z, w, d; };
  for (const Flap& e : {Flap{0.3, 0, 0.3, 0.86}, Flap{-0.3, 0, 0.3, 0.86}, Flap{0, 0.46, 0.5, 0.42}, Flap{0, -0.46, 0.5, 0.42}}) pad(k, "flap", Mat4().makeTranslation(at(e.x, e.x ? 0.55 : 0.585, e.z)), {e.w * r, 0.05 * r, e.d * long_}, s, 0.6, [&](Vec3& p) { p.y -= 0.5 * p.x * p.x * (e.x ? 1 : 0.4); });
  for (const V2& e : {V2{0.18, 0.12}, V2{-0.12, 0.2}, V2{0.02, -0.16}, V2{0.2, -0.05}}) k.lock(at(e[0] * 0.6, 0.58, e[1]), Vec3(e[0], 0.8, e[1] * 2), {.len = 0.34 * r, .wide = 0.12 * r, .thick = 0.4, .droop = 0.4, .skin = s, .points = 6, .sink = "silk", .belly = 0.65});
  k.cord("metal", {at(-0.24, 0.655, 0.02), at(0, 0.675, 0), at(0.24, 0.655, -0.02)}, r * 0.022, s, {.cols = 5});
  // the handle on its cable, where a hand (or a set of teeth) finds it
  const RingPoint& h = hoops[0][int(round(hoops[0].size() * 0.2))];
  const Vec3 o = h.p.clone().addScaledVector(h.n, r * 0.05);
  const Skin sk = k.trunkAt(o);
  const Mat4 f = frameAt(o, h.n, {0, 0, 1});
  k.cord("metal", {at(0.24, 0.655, -0.02), at(0.62, 0.5, 0.2), o.clone().addScaledVector(UP, r * 0.16)}, r * 0.02, s, {.cols = 5});
  const V2 corner[] = {{0.16, -0.2}, {0.16, 0.2}, {-0.14, 0.13}, {-0.14, -0.13}};
  List<Vec3> grip;
  for (int i = 0; i < 4; i++) for (double q : {0.12, 0.5, 0.88}) { const V2 &e = corner[i], &to = corner[(i + 1) % 4]; grip.push_back(in(f, lerp(e[0], to[0], q) * r, 0, lerp(e[1], to[1], q) * r)); }
  sweep(k.sink("handle"), grip, Girth(r * 0.036), sk, {.closed = true, .cols = 7});
  for (const List<RingPoint>& l : hoops) { const RingPoint& e = l[int(round(l.size() * 0.78))]; buckle(k, "metal", e, r * 0.13, Vec3(0, -1, 0), k.trunkAt(e.p)); }
}

void label(Kit& k) {
  const Kit::TailAt t = k.tail(locks(k.traits) ? 0.5 : 0.22);
  const double R = max(0.056, min(0.085, t.r * 1.8 + 0.036)), room = 2.1 * R + 0.02;
  const Skin s = t.skin;
  k.strap("string", t.p, t.d, {.wide = t.r * 0.3 + 0.004, .thick = 0.004, .cols = 14, .round = true, .skin = [&](const Vec3&) { return s; }, .of = t.of});
  // (it hangs back along its left side: straight down it would be in the ground as soon as the animal lies down)
  const Vec3 way = t.d.clone().add(Vec3(0.12, 0.06, 0)).normalize(), out = Vec3(1, 0, 0).addScaledVector(way, -way.x).normalize(), o = t.p.clone().addScaledVector(out, t.r + 0.004);
  const double len = room * 0.72, w = min(R * 0.62, len * 0.5);
  const Mat4 m = Mat4().makeBasis(Vec3().crossVectors(out, way), out, way).setPosition(o.clone().addScaledVector(way, room - len / 2).addScaledVector(UP, w * 0.55));
  const auto at = [&](double x, double z, double d) { return in(m, x * w, d, z * len * 0.5); };
  for (int g : {1, -1}) k.cord("string", {o.clone().addScaledVector(UP, g * t.r * 0.35), at(0, -0.9, g * 0.004), at(0, -0.72, 0)}, 0.0022, s, {.cols = 5});
  // a card with its two upper corners cut off, and what is written on it, on both sides
  plate(k, "card", m, [&](double a) {
    const double c = abs(cos(a)), n = sin(a), box = min(w / max(1e-3, c), (len * 0.5) / max(1e-3, abs(n))), cut = n < 0 ? (0.72 * (w + len * 0.5)) / (c + abs(n)) : 9;
    return min(box, cut);
  }, 0.0035, s, {.cols = 64});
  for (int g : {1, -1}) {
    hoop(k, "eyelet", moved(m, 0, g * 0.0036, -len * 0.36), w * 0.17, w * 0.055, s);
    for (const V3& e : {V3{-0.3, -0.62, 0.5}, V3{0.02, -0.62, 0.66}, V3{0.32, -0.62, 0.2}, V3{0.64, 0.05, 0.6}}) k.cord("ink", mapped(List<double>{0, 0.25, 0.5, 0.75, 1}, [&](double q) { return at(lerp(e[1], e[2], q) * g, e[0] + 0.05 * sin(q * 17 + e[0] * 5), g * 0.0044); }), w * 0.045, s, {.cols = 4});
  }
}

List<WearDef> wardrobe() {
  return {
    {.id = "possum-teacosy", .label = "Tea cosy", .about = "Off the kitchen table. The ears go where the handle and the spout went.", .slot = "head",
     .channels = {{"wool", {"cloth", "#c8553d"}}, {"stripe", {"cloth", "#f0d9a0"}}, {"bobble", {"cloth", "#f0d9a0"}}, {"leaf", {"cloth", "#5f8a4f"}}}, .build = teaCosy},
    {.id = "possum-biscuit", .label = "Half a biscuit", .about = "It was on the veranda. It was as good as nobody's.", .slot = "face",
     .channels = {{"dough", {"leather", "#c98f4e"}}, {"crumb", {"leather", "#e6bd80"}}, {"chip", {"plastic", "#4a2a1c"}}}, .build = biscuit},
    {.id = "possum-wreath", .label = "Wreath with a black ribbon", .about = "For one that dies several times a week. It can be used again.", .slot = "neck",
     .channels = {{"twig", {"leather", "#5a3f2a"}}, {"leaf", {"cloth", "#4f7a48"}}, {"lily", {"cloth", "#f7f3e8"}}, {"pollen", {"plastic", "#e0a02f"}}, {"ribbon", {"cloth", "#2a2630"}}, {"edge", {"metal", "#c8a24a"}}}, .build = wreath},
    {.id = "possum-bumbag", .label = "Belt bag", .about = "For what one finds on the way: a second pouch, that has a zip.", .slot = "body",
     .channels = {{"belt", {"braid", "#2f3b46"}}, {"bag", {"cloth", "#e2553f"}}, {"flap", {"cloth", "#f2b63c"}}, {"zip", {"metal", "#d9d6cc"}}, {"dough", {"leather", "#c98f4e"}}, {"leaf", {"cloth", "#6b9a55"}}}, .build = beltBag},
    {.id = "possum-parachute", .label = "Parachute", .about = "For gliders: only in case. For all the others: in any case.", .slot = "back",
     .channels = {{"pack", {"cloth", "#5f7049"}}, {"flap", {"cloth", "#75875a"}}, {"strap", {"braid", "#3a3f33"}}, {"silk", {"cloth", "#f0803c"}}, {"handle", {"plastic", "#d8342c"}}, {"metal", {"metal", "#c9c8bf"}}}, .build = parachute},
    {.id = "possum-tag", .label = "Label on the tail", .about = "Says who it is, where it belongs, and that it is not dead. Please do not bury.", .slot = "tail",
     .channels = {{"card", {"leather", "#e3cda0"}}, {"string", {"braid", "#a8442f"}}, {"ink", {"cloth", "#4a3a3a"}}, {"eyelet", {"metal", "#c79a4a"}}}, .build = label},
  };
}

// ---- the species -----------------------------------------------------------------------------------------------------------------------------------
Rec<BreedDef> breeds() {
  return {
    {"opossum", {.label = "Opossum", .about = "A white face, bare ears, a tail like a rope, and a talent for dying.", .size = 0.95, .body = {{"fur", 1.25}},
      .clips = OwnClips{{"Scream", scream("Show all fifty teeth", {.gape = 46, .high = 6})}}.take(standing("Stand up and look"))}},
    {"mother", {.label = "Opossum with her young", .about = "Four of them, all holding on, all looking somewhere else.", .size = 1.02, .body = {{"fur", 1.1}, {"bulk", 1.08}}, .options = {{"young", "yes"}},
      .clips = ridden(CARRY().take({{"Scream", scream("Show all fifty teeth", {.gape = 46, .high = 6})}}))}},
    {"young", {.label = "Young opossum", .about = "Out of the pouch since Tuesday, and already practising.", .size = 0.42, .body = {{"legs", 0.82}, {"trunk", 0.8}, {"neck", 0.75}, {"head", 1.42}, {"muzzle", 0.72}, {"ears", 1.15}, {"eyes", 1.42}, {"paws", 1.15}, {"tail", 0.78}, {"fur", 0.7}, {"claws", 0.6}},
      .clips = {
        {"Call", call({.label = "Sneeze for its mother", .beats = {{0.3, 0.12}, {0.55, 0.12}, {1.05, 0.16}}, .gape = 17, .up = 16, .jerk = 6, .end = 1.25})},
        {"Scream", scream("Show all fifty teeth", {.gape = 46, .high = 6, .long_ = 1.9})},
      }}},
    {"brushtail", {.label = "Brushtail possum", .about = "Lives in the roof, and walks about up there in boots.", .size = 0.92, .body = {{"fur", 1.1}, {"brush", 1.1}, {"bulk", 1.05}, {"claws", 1.2}}, .options = {{"face", "brushtail"}, {"tail", "brush"}}, .pattern = "brushtail",
      .colors = {{"coat", "#8b8d90"}, {"dark", "#2a2624"}, {"light", "#f0ebe0"}, {"tan", "#b07b4e"}, {"eyes", "#2a1a12"}, {"nose", "#d98f88"}, {"earIn", "#e2b3a4"}, {"paws", "#5a504a"}, {"claws", "#e6dcc8"}},
      .clips = OwnClips{
        {"Call", call({.label = "Cough like an old man on the roof", .beats = beats(5, 0.32, 0.34, 0.24), .gape = 27, .up = 6, .jerk = -7, .shake = 1.6, .ears = 20, .end = 1.95})},
        {"Scream", scream("Hiss and screech", {.gape = 40, .high = 10, .stamp = 1})},
      }.take(standing("Stand up and look")).take(NO_ACTOR())}},
    {"glider", {.label = "Sugar glider", .about = "A handful of eyes that throws itself off a tree and sails to the next one.", .size = 0.34, .body = {{"fur", 0.75}, {"brush", 0.9}}, .options = {{"face", "glider"}, {"frame", "light"}, {"tail", "brush"}, {"skin", "yes"}}, .pattern = "glider",
      .colors = {{"coat", "#93a0a8"}, {"dark", "#2b2a2d"}, {"light", "#f5eedd"}, {"tan", "#c9b99c"}, {"eyes", "#120e10"}, {"nose", "#d98d88"}, {"earIn", "#e0b8a8"}, {"paws", "#e2b5a8"}},
      .clips = OwnClips{
        {"Call", call({.label = "Yap like a dog the size of a thumb", .beats = beats(6, 0.26, 0.24, 0.13), .gape = 30, .up = 24, .jerk = 5, .end = 1.6})},
        {"Dig", std::nullopt},
      }.take(GLIDING()).take(NO_ACTOR()),
      .gaits = {{"gallop", {.time = 1.0, .stride = 4, .beats = {{"HL", 0}, {"HR", 0.03}, {"FL", 0.48}, {"FR", 0.54}}, .arch = {.much = 24, .at = 0.92}}}}}},
    {"devil", {.label = "Tasmanian devil", .about = "A black barrel with a white collar, ears that go red, and a scream to empty a valley.", .size = 0.88, .body = {{"fur", 0.6}, {"claws", 1.3}, {"bulk", 1.05}}, .options = {{"face", "devil"}, {"frame", "shoulders"}, {"tail", "carrot"}}, .pattern = "devil",
      .colors = {{"coat", "#2a2627"}, {"dark", "#171416"}, {"light", "#f3ece0"}, {"tan", "#6b5a54"}, {"eyes", "#3a2016"}, {"nose", "#2a2020"}, {"earIn", "#d8706a"}, {"paws", "#3a3030"}, {"claws", "#cdbfa8"}, {"mouth", "#b8424a"}, {"whisker", "#d8d0c4"}},
      .clips = OwnClips{
        {"Call", call({.label = "Growl, and work itself up", .beats = {{0.3, 0.7}, {1.15, 0.45}, {1.7, 0.95}}, .gape = 26, .up = -14, .jerk = 5, .shake = 2.4, .ears = 24, .end = 2.6})},
        {"Scream", scream("Scream to empty a valley", {.gape = 62, .high = 12, .stamp = 1, .long_ = 2.8})},
        {"Yawn", GAPE()},
        {"WashFace", std::nullopt},
      }.take(AS_DOGS()).take(NO_ACTOR()),
      .gaits = {{"canter", {.roll = 4}}, {"walk", {.roll = 6}}}}},
    {"quokka", {.label = "Quokka", .about = "Round, brown and pleased to meet you.", .size = 0.66, .body = {{"fur", 1}, {"bulk", 1.1}, {"claws", 0.8}, {"tail", 0.86}}, .options = {{"face", "quokka"}, {"frame", "hopper"}, {"tail", "mouse"}}, .pattern = "quokka",
      .colors = {{"coat", "#8a6a4c"}, {"dark", "#4a382b"}, {"light", "#e6d3b2"}, {"tan", "#b58f64"}, {"eyes", "#1d1310"}, {"nose", "#2a2020"}, {"earIn", "#d5a78e"}, {"paws", "#4e3c30"}, {"claws", "#3a2f28"}, {"tail", "#6b5240"}},
      .clips = OwnClips{
        {"Call", call({.label = "Squeak", .beats = {{0.35, 0.16}, {0.62, 0.3}}, .gape = 15, .up = 15, .jerk = 3, .end = 1.05})},
      }.take(HOPPING()).take(SMILING()).take(standing("Stand up and look")).take(NO_ACTOR()),
      .gaits = HOP()}},
    {"bandicoot", {.label = "Bandicoot", .about = "A nose with a long run-up and pale bars across the rump.", .size = 0.5, .body = {{"fur", 0.5}, {"claws", 1.3}, {"bulk", 0.92}, {"tail", 0.6}}, .options = {{"face", "bandicoot"}, {"frame", "hopper"}, {"tail", "mouse"}}, .pattern = "barred",
      .colors = {{"coat", "#a07c55"}, {"dark", "#54402f"}, {"light", "#f2e6cd"}, {"tan", "#caa67a"}, {"eyes", "#1d1310"}, {"nose", "#c98680"}, {"earIn", "#e2b8a2"}, {"paws", "#e0bfa4"}, {"claws", "#d9c7a8"}, {"tail", "#c9a688"}},
      .clips = OwnClips{
        {"Call", call({.label = "Snuffle and shriek", .beats = {{0.22, 0.08}, {0.36, 0.08}, {0.5, 0.08}, {0.8, 0.45}}, .gape = 21, .up = 13, .jerk = 4, .ears = 26, .end = 1.3})},
      }.take(HOPPING()).take(TERMITES()).take(NO_ACTOR()),
      .gaits = HOP()}},
    {"bilby", {.label = "Bilby", .about = "Silk above, white below, and a pair of ears that somebody larger must be missing.", .size = 0.62, .body = {{"fur", 0.6}, {"claws", 1.5}, {"bulk", 0.95}, {"tail", 1}}, .options = {{"face", "bilby"}, {"frame", "hopper"}, {"tail", "mouse"}}, .pattern = "bilby",
      .colors = {{"coat", "#8f9aa6"}, {"dark", "#26262a"}, {"light", "#f7f2e8"}, {"tan", "#d3b99c"}, {"eyes", "#1a1212"}, {"nose", "#dc9a96"}, {"earIn", "#ecbdb0"}, {"paws", "#f0dccb"}, {"claws", "#d8c8ae"}, {"tail", "#8f9aa6"}},
      .clips = OwnClips{
        {"Call", call({.label = "Whicker", .beats = beats(3, 0.3, 0.2, 0.12), .gape = 11, .up = 5, .jerk = 2, .ears = 30, .end = 0.95})},
      }.take(HOPPING()).take(TERMITES()).take(standing("Stand up and listen")).take(NO_ACTOR()),
      .gaits = HOP()}},
    {"quoll", {.label = "Quoll", .about = "As many white spots as there were nights it was out in the snow.", .size = 0.72, .body = {{"fur", 0.55}, {"brush", 0.75}, {"trunk", 1.08}, {"bulk", 0.92}, {"legs", 0.94}, {"claws", 0.9}}, .options = {{"face", "quoll"}, {"tail", "brush"}}, .pattern = "spotted",
      .colors = {{"coat", "#8f5f38"}, {"dark", "#3a2820"}, {"light", "#f6ead2"}, {"tan", "#b98652"}, {"eyes", "#1d1210"}, {"nose", "#d98a80"}, {"earIn", "#dca894"}, {"paws", "#d9a48c"}},
      .clips = OwnClips{
        {"Call", call({.label = "Rasp like a saw", .beats = beats(8, 0.25, 0.17, 0.12), .gape = 30, .up = -5, .jerk = -4, .shake = 1, .ears = 28, .end = 1.6})},
        {"Scream", scream("Hiss and spit", {.gape = 48, .high = -4, .stamp = 1, .long_ = 1.9})},
      }.take(AS_DOGS()).take(standing("Stand up and look")).take(NO_ACTOR())}},
    {"numbat", {.label = "Numbat", .about = "Striped like a deckchair, up in the daytime, and all of its dinner is termites.", .size = 0.6, .body = {{"fur", 0.45}, {"brush", 1.05}, {"bulk", 0.88}, {"trunk", 1.02}, {"legs", 0.96}, {"claws", 1.1}}, .options = {{"face", "numbat"}, {"tail", "brush"}}, .pattern = "numbat",
      .colors = {{"coat", "#b0603a"}, {"dark", "#3b2a26"}, {"light", "#f6ead6"}, {"tan", "#cf9468"}, {"eyes", "#1b1110"}, {"nose", "#2a1e1c"}, {"earIn", "#d9a48c"}, {"paws", "#c98a62"}, {"claws", "#3a2c26"}},
      .clips = OwnClips{
        {"Call", call({.label = "Tut", .beats = beats(5, 0.25, 0.26, 0.09), .gape = 8, .up = 6, .jerk = 2, .ears = -6, .end = 1.5})},
      }.take(TERMITES()).take(standing("Stand up and look", 6)).take(NO_ACTOR())}},
    {"thylacine", {.label = "Thylacine", .about = "Head of a wolf, stripes of a tiger, pouch of its own. The last one is a photograph.", .size = 1.45, .body = {{"fur", 0.12}, {"claws", 0.8}, {"head", 0.94}, {"tail", 1.08}}, .options = {{"face", "thylacine"}, {"frame", "runner"}, {"tail", "rod"}}, .pattern = "thylacine",
      .colors = {{"coat", "#b98e5c"}, {"dark", "#3a271d"}, {"light", "#ecd9b4"}, {"tan", "#d2ad78"}, {"eyes", "#3a2114"}, {"nose", "#241a18"}, {"earIn", "#c99c7c"}, {"paws", "#4a3528"}, {"claws", "#2f2520"}, {"mouth", "#a8434a"}},
      .manner = {.head = -2, .tail = 0, .wag = 2, .low = false},
      .clips = OwnClips{
        {"Call", call({.label = "Two coughs in the dark", .beats = {{0.35, 0.22}, {0.8, 0.28}}, .gape = 34, .up = 24, .jerk = 7, .end = 1.15})},
        {"Yawn", GAPE()},
        {"Scream", scream("Threaten with an open door", {.gape = 66, .high = 8, .long_ = 2.6})},
        {"Sleep", QUADRUPED()["Sleep"]},
        {"FallAsleep", QUADRUPED()["FallAsleep"]},
        {"WashFace", std::nullopt},
        {"Dig", std::nullopt},
      }.take(standing("Stand up like a kangaroo")).take(AS_DOGS()).take(NO_ACTOR()),
      .gaits = {{"gallop", {.time = 0.62, .stride = 3.5}}, {"canter", {.time = 0.7, .stride = 2.7}}, {"trot", {.time = 0.8, .stride = 2.1}}, {"walk", {.roll = 2.4, .bend = 5}}}}},
  };
}

SpeciesDef possum() {
  Rec<ChannelLook> channels = PROWL_CHANNELS();
  channels["youngEar"] = {"leather", "dark"};
  channels["youngEye"] = {"eye", "eyes"};
  channels["youngGlint"] = {.kind = "glow", .color = "#ffffff", .ink = false};
  channels["youngNose"] = {"rubber", "nose"};
  return {
    .id = "possum",
    .label = "Possum",
    .about = "An actor that dies on demand, and the whole pouched family: brushtail, sugar glider, devil, quoll, quokka, bilby, numbat and the striped wolf that is gone.",
    .group = "forest",
    .plan = "quadruped",
    .scale = 0.8,
    .sliders = sliders(),
    .options = {
      {"face", {"Face", namesOf(FACES())}},
      {"frame", {"Frame", namesOf(FRAMES())}},
      {"tail", {"Tail", namesOf(TAILS())}},
      {"skin", {"Gliding skin", {"no", "yes"}}},
      {"young", {"Young on its back", {"no", "yes"}}},
    },
    .patterns = {"opossum", "brushtail", "glider", "devil", "quokka", "barred", "bilby", "spotted", "numbat", "thylacine", "plain"},
    .shapedBy = {"pattern"},
    .colors = {{"coat", "#8f8c89"}, {"dark", "#2f2b2a"}, {"light", "#f4efe4"}, {"tan", "#c3b8a8"}, {"eyes", "#1f1512"}, {"nose", "#e59a98"}, {"earIn", "#3a3331"}, {"mouth", "#a8434a"}, {"paws", "#e0a8a0"}, {"claws", "#d9cbb8"}, {"whisker", "#f4efe4"}, {"tail", "#dba79c"}},
    .breeds = breeds(),
    .skeleton = skeleton,
    .jawOpen = 9,
    .lidShut = 104,
    .flesh = flesh,
    .paint = paint,
    .parts = parts,
    .channels = channels,
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] - 0.01 && y > k.j("Head")[1] - 0.09 ? 2.0 : 1.0; },
    .manner = {.neck = 0, .head = -4, .tail = 0, .tailRun = 10, .wag = 5, .wagRate = 0.4, .graze = 50, .low = true, .tempo = 1.1},
    .gaits = {
      {"walk", {.sway = 0.045, .roll = 4.4, .bend = 9}},
      {"trot", {.time = 1.0, .stride = 1.9, .flex = {55, 18}, .curl = 44, .roll = 3.4, .bend = 6}},
      {"slink", {.time = 1, .stride = 1.7, .ahead = {0.05, -0.12}, .carry = -0.2}},
      {"canter", {.time = 0.98, .stride = 2.4, .flex = {55, 22}, .curl = 44, .arch = {.much = 12, .at = 0}}},
      {"gallop", {.time = 0.88, .stride = 3.3, .flex = {50, 28}, .curl = 46, .bob = {.much = 0.11, .times = 1, .at = 0.88}, .arch = {.much = 20, .at = 0.93}}},
    },
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_possum() {
  bring_animals_clips_quadruped();
  animals::registerSpecies(animals::possum());
}
}  // namespace fx
