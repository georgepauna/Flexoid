#include "../../core/prims.h"
#include "../cetaceans.h"
#include "../dinosaurs.h"
#include "../oldreptiles.h"

namespace fx::animals {

using cetaceans::finFlesh, cetaceans::rope;
using dinosaurs::boss, dinosaurs::chart, dinosaurs::face, dinosaurs::Field, dinosaurs::fieldOf, dinosaurs::Head, dinosaurs::headFrame, dinosaurs::hide, dinosaurs::jawFrame, dinosaurs::Line, dinosaurs::NOD, dinosaurs::OPEN, dinosaurs::P, dinosaurs::Prof, dinosaurs::Rooted, dinosaurs::Skull, dinosaurs::skullFlesh, dinosaurs::skullParts, dinosaurs::tri, dinosaurs::wide;
using oldreptiles::buckle, oldreptiles::D, oldreptiles::fish, oldreptiles::kept, oldreptiles::round, oldreptiles::show, oldreptiles::SMALL, oldreptiles::stand, oldreptiles::V, oldreptiles::wire, oldreptiles::WireOptions, oldreptiles::X, oldreptiles::Y, oldreptiles::Z;
using swimmer_clips::breathe, swimmer_clips::clip, swimmer_clips::float_, swimmer_clips::fold, swimmer_clips::rounds, swimmer_clips::SWIMMER;
using swimmers::addFin, swimmers::blade, swimmers::Fin, swimmers::finSurface, swimmers::flank, swimmers::Hull, swimmers::moveFin, swimmers::moveFins, swimmers::Outline, swimmers::skelOf, swimmers::Station, swimmers::SwimSkel, swimmers::SwimStyle, swimmers::swimwear, swimmers::undulate;

namespace {

/**
 * The reptiles that went back into the sea: a body between four flippers that row in turns, and at the end of it a neck
 * and a head as its form has them. It is of the plan of the swimmers, with three things of its own: a real neck (`roles.neck`,
 * so what is worn on a neck is worn there), the skulls of the dinosaurs, and `row`, the stroke of the four flippers.
 *
 * A `Form` is an outline from the back of the skull to the end of the tail, with the joints in it, its skull and its
 * flippers; the sliders stretch it ahead of `root[0]` (the neck) and behind `root[1]` (the tail).
 */
const char* const ID = "plesiosaur";

// ---- its shape ---------------------------------------------------------------------------------------------------------------------------------------
/** Where along it, how high its middle, half its width, up, down; and whether it is a fin (the slider for the fins makes it higher). */
struct St { double z = 0, y = 0, w = 0, up = 0, down = 0; bool fin = false; };
struct Flip { double z = 0, round = 0; List<V3> path; Doubles chord; V2 thick{}; int joints = 0; };
struct Form {
  /** All of it, against the others: they are all about one long. */
  double g = 1;
  List<St> st;
  V2 root{}, head{};
  double hs = 1;
  Str skull;
  Doubles neck, chest, back, tail;
  double girth = 0;
  Flip fore, hind;
  /** The crescent of a tail that beats (0: none), and the fin on the back. */
  double moon = 0;
  Opt<V2> dorsal;
  SwimStyle style;
  /** How much the flippers do, how far the neck bends. */
  double row = 1, crane = 1;
  /** The scales: from one to the next, and how much of a line is between them. */
  V2 scales{};
};
List<V3> times(const List<V3>& path, double x, double y, double z) { return mapped(path, [&](const V3& p) { return V3{p[0] * x, p[1] * y, p[2] * z}; }); }
const Rec<Form>& FORMS() {
  static const List<V3> WING{{0, 0, 0}, {0.095, -0.02, 0.006}, {0.2, -0.046, -0.02}, {0.295, -0.068, -0.068}, {0.36, -0.08, -0.125}}, BACKWING{{0, 0, 0}, {0.09, -0.024, -0.016}, {0.185, -0.05, -0.06}, {0.265, -0.068, -0.118}, {0.315, -0.076, -0.17}};
  static const List<V3> PADDLE{{0, 0, 0}, {0.065, -0.024, 0}, {0.135, -0.05, -0.026}, {0.19, -0.066, -0.062}}, BACKPADDLE{{0, 0, 0}, {0.06, -0.024, -0.016}, {0.122, -0.048, -0.056}, {0.168, -0.062, -0.1}};
  static const List<V3> SICKLE{{0, 0, 0}, {0.07, -0.034, -0.014}, {0.14, -0.072, -0.056}, {0.19, -0.094, -0.112}};
  static const Rec<Form> all{
      {"long", {
        .g = 0.84,
        .st = {{0.715, 0.166, 0.031, 0.034, 0.033}, {0.62, 0.142, 0.03, 0.034, 0.033}, {0.5, 0.105, 0.034, 0.038, 0.038}, {0.38, 0.064, 0.045, 0.049, 0.05}, {0.27, 0.028, 0.073, 0.073, 0.074}, {0.17, 0.006, 0.118, 0.102, 0.1}, {0.05, 0, 0.155, 0.125, 0.118}, {-0.08, 0, 0.154, 0.122, 0.114}, {-0.2, 0, 0.112, 0.093, 0.088}, {-0.3, 0, 0.062, 0.06, 0.056}, {-0.4, 0.002, 0.034, 0.042, 0.038}, {-0.48, 0.008, 0.018, 0.056, 0.036, true}, {-0.55, 0.018, 0.011, 0.052, 0.03, true}, {-0.605, 0.026, 0.008, 0.022, 0.014, true}},
        .root = {0.2, -0.24}, .head = {0.7, 0.165}, .hs = 0.78, .skull = "needle",
        .neck = {0.235, 0.302, 0.369, 0.436, 0.503, 0.57, 0.636}, .chest = {0.09, 0.17}, .back = {-0.11}, .tail = {-0.23, -0.32, -0.41, -0.5}, .girth = -0.03,
        .fore = {.z = 0.12, .round = -22, .path = WING, .chord = {0.08, 0.108, 0.094, 0.064, 0.018}, .thick = {0.027, 0.0095}, .joints = 3},
        .hind = {.z = -0.17, .round = -18, .path = BACKWING, .chord = {0.074, 0.102, 0.09, 0.06, 0.017}, .thick = {0.025, 0.0095}, .joints = 3},
        .style = {.much = 0.03, .head = 0.02, .from = 0.55, .arms = 0, .soft = 0.5, .bank = 20}, .row = 1, .crane = 1, .scales = {0.0185, 0.7},
      }},
      {"short", {
        .g = 0.86,
        .st = {{0.262, 0.012, 0.086, 0.08, 0.082}, {0.2, 0.004, 0.094, 0.088, 0.094}, {0.1, 0, 0.138, 0.124, 0.124}, {-0.03, 0, 0.158, 0.134, 0.13}, {-0.16, 0, 0.13, 0.112, 0.108}, {-0.28, 0, 0.074, 0.074, 0.068}, {-0.39, 0, 0.038, 0.046, 0.043}, {-0.48, 0.006, 0.02, 0.066, 0.046, true}, {-0.56, 0.014, 0.012, 0.062, 0.04, true}, {-0.62, 0.022, 0.009, 0.026, 0.018, true}},
        .root = {0.16, -0.24}, .head = {0.25, 0.012}, .hs = 1.4, .skull = "jaws",
        .neck = {0.155, 0.205}, .chest = {0.08}, .back = {-0.11}, .tail = {-0.23, -0.32, -0.41, -0.5}, .girth = -0.04,
        .fore = {.z = 0.1, .round = -24, .path = WING, .chord = {0.09, 0.12, 0.106, 0.074, 0.022}, .thick = {0.03, 0.01}, .joints = 3},
        .hind = {.z = -0.17, .round = -20, .path = times(BACKWING, 1.08, 1.08, 1.08), .chord = {0.09, 0.126, 0.112, 0.078, 0.022}, .thick = {0.029, 0.01}, .joints = 3},
        .style = {.much = 0.035, .head = 0.03, .from = 0.55, .arms = 0, .soft = 0.5, .bank = 18, .gape = 2}, .row = 0.85, .crane = 0.42, .scales = {0.021, 0.8},
      }},
      {"dolphin", {
        .g = 0.98,
        .st = {{0.2, 0, 0.086, 0.085, 0.084}, {0.12, 0, 0.114, 0.116, 0.118}, {0.0, 0, 0.126, 0.13, 0.132}, {-0.12, 0, 0.102, 0.112, 0.112}, {-0.24, 0, 0.062, 0.077, 0.074}, {-0.34, 0, 0.034, 0.047, 0.044}, {-0.41, -0.005, 0.02, 0.031, 0.03}, {-0.45, -0.01, 0.015, 0.023, 0.022}},
        .root = {0.13, -0.3}, .head = {0.19, 0}, .hs = 1, .skull = "snipe",
        .neck = {0.145}, .chest = {0.08}, .back = {-0.08}, .tail = {-0.17, -0.25, -0.325, -0.39}, .girth = 0.0,
        .fore = {.z = 0.115, .round = -34, .path = SICKLE, .chord = {0.075, 0.092, 0.066, 0.016}, .thick = {0.023, 0.0095}, .joints = 3},
        .hind = {.z = -0.2, .round = -46, .path = times(SICKLE, 0.55, 0.55, 0.62), .chord = {0.042, 0.05, 0.036, 0.012}, .thick = {0.014, 0.009}, .joints = 2},
        .moon = 1, .dorsal = V2{-0.01, 1},
        .style = {.much = 0.09, .head = 0.1, .from = 0.42, .arms = 0, .soft = 0.3, .bank = 22}, .row = 0.3, .crane = 0.2, .scales = {0.0165, 0.5},
      }},
      {"lizard", {
        .g = 0.74,
        .st = {{0.415, 0.006, 0.064, 0.055, 0.062}, {0.33, 0, 0.068, 0.064, 0.07}, {0.21, 0, 0.104, 0.098, 0.104}, {0.05, 0, 0.12, 0.112, 0.118}, {-0.1, 0, 0.104, 0.103, 0.102}, {-0.22, 0, 0.07, 0.08, 0.074}, {-0.36, 0, 0.044, 0.063, 0.054}, {-0.5, 0, 0.03, 0.053, 0.045}, {-0.63, -0.006, 0.021, 0.062, 0.05, true}, {-0.74, -0.022, 0.014, 0.1, 0.06, true}, {-0.84, -0.05, 0.011, 0.09, 0.052, true}, {-0.93, -0.082, 0.0085, 0.036, 0.022, true}},
        .root = {0.22, -0.2}, .head = {0.4, 0.006}, .hs = 1.12, .skull = "monitor",
        .neck = {0.24, 0.32}, .chest = {0.08, 0.16}, .back = {-0.08, -0.17}, .tail = {-0.27, -0.38, -0.49, -0.6, -0.7, -0.8}, .girth = 0.03,
        .fore = {.z = 0.17, .round = -34, .path = PADDLE, .chord = {0.066, 0.1, 0.112, 0.058}, .thick = {0.024, 0.0105}, .joints = 3},
        .hind = {.z = -0.17, .round = -36, .path = BACKPADDLE, .chord = {0.054, 0.082, 0.092, 0.048}, .thick = {0.02, 0.0105}, .joints = 2},
        .style = {.much = 0.085, .head = 0.12, .from = 0.3, .arms = 0, .soft = 0.5, .bank = 16}, .row = 0.42, .crane = 0.5, .scales = {0.022, 1},
      }},
      {"croc", {
        .g = 0.86,
        .st = {{0.282, 0.004, 0.052, 0.048, 0.05}, {0.22, 0, 0.056, 0.055, 0.059}, {0.13, 0, 0.087, 0.083, 0.086}, {0, 0, 0.105, 0.096, 0.1}, {-0.13, 0, 0.09, 0.087, 0.088}, {-0.25, 0, 0.056, 0.063, 0.061}, {-0.36, 0, 0.036, 0.046, 0.044}, {-0.46, -0.002, 0.024, 0.036, 0.034}, {-0.54, -0.014, 0.016, 0.08, 0.034, true}, {-0.62, -0.042, 0.011, 0.105, 0.032, true}, {-0.7, -0.078, 0.0085, 0.04, 0.022, true}},
        .root = {0.16, -0.22}, .head = {0.27, 0.004}, .hs = 1.06, .skull = "tongs",
        .neck = {0.17, 0.222}, .chest = {0.08}, .back = {-0.08, -0.16}, .tail = {-0.23, -0.31, -0.39, -0.47, -0.55, -0.63}, .girth = -0.01,
        .fore = {.z = 0.1, .round = -36, .path = times(SICKLE, 0.62, 0.62, 0.66), .chord = {0.048, 0.062, 0.046, 0.014}, .thick = {0.017, 0.0095}, .joints = 2},
        .hind = {.z = -0.19, .round = -34, .path = times(BACKPADDLE, 1.05, 1.05, 1.15), .chord = {0.056, 0.082, 0.078, 0.034}, .thick = {0.021, 0.0095}, .joints = 3},
        .style = {.much = 0.085, .head = 0.1, .from = 0.32, .arms = 0, .soft = 0.5, .bank = 16}, .row = 0.4, .crane = 0.42, .scales = {0.02, 0.9},
      }},
      {"shell", {
        .g = 0.98,
        .st = {{0.236, 0.008, 0.052, 0.046, 0.048}, {0.18, 0, 0.066, 0.06, 0.062}, {0.11, -0.002, 0.138, 0.086, 0.084}, {0, 0, 0.196, 0.104, 0.088}, {-0.11, 0, 0.184, 0.098, 0.084}, {-0.2, 0, 0.11, 0.072, 0.066}, {-0.29, 0, 0.054, 0.048, 0.045}, {-0.4, 0, 0.034, 0.035, 0.032}, {-0.52, 0.002, 0.018, 0.026, 0.022}, {-0.6, 0.006, 0.009, 0.013, 0.011}},
        .root = {0.13, -0.18}, .head = {0.225, 0.008}, .hs = 1.02, .skull = "mug",
        .neck = {0.13, 0.18}, .chest = {0.07}, .back = {-0.09}, .tail = {-0.19, -0.29, -0.39, -0.49}, .girth = -0.03,
        .fore = {.z = 0.085, .round = -14, .path = times(PADDLE, 0.94, 0.9, 1), .chord = {0.066, 0.096, 0.118, 0.066}, .thick = {0.026, 0.0115}, .joints = 3},
        .hind = {.z = -0.14, .round = -14, .path = times(BACKPADDLE, 0.95, 0.9, 1), .chord = {0.062, 0.088, 0.106, 0.06}, .thick = {0.024, 0.0115}, .joints = 3},
        .style = {.much = 0.04, .head = 0.05, .from = 0.5, .arms = 0, .soft = 0.6, .bank = 14}, .row = 0.8, .crane = 0.45, .scales = {0.024, 1},
      }},
  };
  return all;
}
const Rec<Skull>& SKULLS() {
  static const Rec<Skull> all{
      // a small one, all eyes and needles
      {"needle", {.top = {P(-0.012, 0.002, 0.04, 0.04, 0.038), P(0.035, 0.01, 0.052, 0.046, 0.04), P(0.08, 0.002, 0.047, 0.038, 0.034), P(0.125, -0.008, 0.037, 0.028, 0.026), P(0.165, -0.016, 0.029, 0.021, 0.02), P(0.186, -0.02, 0.021, 0.014, 0.013)}, .low = {P(0.012, -0.05, 0.04, 0.02, 0.022), P(0.07, -0.049, 0.038, 0.018, 0.019), P(0.125, -0.044, 0.031, 0.015, 0.016), P(0.16, -0.042, 0.025, 0.012, 0.0125), P(0.178, -0.041, 0.018, 0.009, 0.009)}, .corner = 0.052, .eye = {0.0415, 0.021, 0.074}, .eyeR = 0.0205, .look = {0.9, 0.12, 0.45}, .nostril = {0.017, 0.006, 0.142}, .nr = 0.005, .hinge = {-0.03, 0}, .teeth = {0.066, 0.182, 9, 0.024}, .brow = 0.5, .cheek = 0.7}},
      // all jaws
      {"jaws", {.top = {P(-0.012, 0.004, 0.062, 0.054, 0.054), P(0.045, 0.012, 0.08, 0.058, 0.052), P(0.11, 0.006, 0.064, 0.047, 0.044), P(0.19, -0.004, 0.044, 0.036, 0.034), P(0.26, -0.01, 0.0365, 0.03, 0.028), P(0.312, -0.017, 0.03, 0.022, 0.02)}, .low = {P(0.012, -0.072, 0.066, 0.031, 0.036), P(0.1, -0.073, 0.057, 0.03, 0.03), P(0.19, -0.065, 0.04, 0.024, 0.026), P(0.26, -0.061, 0.0345, 0.021, 0.023), P(0.3, -0.057, 0.028, 0.017, 0.018)}, .corner = 0.045, .eye = {0.06, 0.036, 0.09}, .eyeR = 0.0165, .look = {0.8, 0.22, 0.6}, .nostril = {0.024, 0.014, 0.176}, .nr = 0.0062, .hinge = {-0.043, 0}, .teeth = {0.075, 0.306, 12, 0.036}, .brow = 1, .cheek = 1}},
      // a spindle for a snout, and eyes like plates
      {"snipe", {.top = {P(-0.012, 0, 0.086, 0.084, 0.072), P(0.045, 0.002, 0.084, 0.078, 0.064), P(0.1, -0.008, 0.058, 0.05, 0.04), P(0.15, -0.016, 0.0315, 0.027, 0.0245), P(0.23, -0.019, 0.0195, 0.0165, 0.016), P(0.31, -0.019, 0.0135, 0.012, 0.0115), P(0.36, -0.0185, 0.009, 0.0078, 0.0075)}, .low = {P(0.012, -0.064, 0.066, 0.028, 0.034), P(0.08, -0.062, 0.046, 0.022, 0.025), P(0.15, -0.053, 0.0265, 0.0155, 0.017), P(0.23, -0.048, 0.017, 0.012, 0.013), P(0.31, -0.043, 0.0125, 0.0095, 0.0105), P(0.352, -0.0405, 0.0085, 0.0072, 0.0075)}, .corner = 0.085, .eye = {0.071, 0.006, 0.062}, .eyeR = 0.0315, .look = {0.96, 0.05, 0.28}, .nostril = {0.021, 0.006, 0.138}, .nr = 0.0052, .hinge = {-0.042, 0}, .teeth = {0.115, 0.348, 15, 0.011}, .brow = 0.28, .cheek = 0.5}},
      {"monitor", {.top = {P(-0.012, 0.004, 0.058, 0.047, 0.045), P(0.045, 0.01, 0.068, 0.048, 0.043), P(0.11, 0.004, 0.054, 0.04, 0.036), P(0.18, -0.003, 0.04, 0.032, 0.029), P(0.24, -0.01, 0.031, 0.025, 0.023), P(0.277, -0.016, 0.022, 0.017, 0.0155)}, .low = {P(0.012, -0.057, 0.053, 0.024, 0.027), P(0.1, -0.056, 0.046, 0.023, 0.023), P(0.18, -0.05, 0.035, 0.019, 0.02), P(0.235, -0.048, 0.028, 0.016, 0.017), P(0.267, -0.046, 0.02, 0.012, 0.0125)}, .corner = 0.045, .eye = {0.054, 0.028, 0.086}, .eyeR = 0.0175, .look = {0.86, 0.1, 0.55}, .nostril = {0.021, 0.008, 0.216}, .nr = 0.0062, .hinge = {-0.036, 0}, .teeth = {0.072, 0.268, 12, 0.025}, .brow = 0.85, .cheek = 0.9}},
      {"tongs", {.top = {P(-0.012, 0.004, 0.05, 0.043, 0.041), P(0.045, 0.009, 0.056, 0.043, 0.039), P(0.105, -0.002, 0.04, 0.031, 0.031), P(0.18, -0.012, 0.0235, 0.0195, 0.02), P(0.28, -0.018, 0.0185, 0.0155, 0.0165), P(0.35, -0.02, 0.022, 0.017, 0.018), P(0.386, -0.022, 0.018, 0.013, 0.0135)}, .low = {P(0.012, -0.055, 0.047, 0.023, 0.025), P(0.1, -0.054, 0.036, 0.021, 0.021), P(0.18, -0.052, 0.022, 0.0145, 0.0155), P(0.28, -0.051, 0.0175, 0.0125, 0.0135), P(0.35, -0.053, 0.0205, 0.013, 0.015), P(0.377, -0.053, 0.0165, 0.0105, 0.0115)}, .corner = 0.06, .eye = {0.046, 0.024, 0.087}, .eyeR = 0.0152, .look = {0.86, 0.16, 0.52}, .nostril = {0.0125, 0.0, 0.362}, .nr = 0.005, .hinge = {-0.034, 0}, .teeth = {0.095, 0.378, 17, 0.0205}, .brow = 0.95, .cheek = 0.7}},
      // a muzzle like a pair of pincers with a face behind it
      {"mug", {.top = {P(-0.012, 0.004, 0.052, 0.049, 0.046), P(0.04, 0.012, 0.064, 0.054, 0.048), P(0.088, 0.004, 0.056, 0.045, 0.04), P(0.128, -0.008, 0.044, 0.034, 0.027), P(0.156, -0.017, 0.035, 0.023, 0.017)}, .low = {P(0.012, -0.06, 0.053, 0.026, 0.031), P(0.07, -0.06, 0.05, 0.024, 0.027), P(0.115, -0.054, 0.04, 0.019, 0.021), P(0.143, -0.051, 0.031, 0.015, 0.0155)}, .corner = 0.06, .eye = {0.05, 0.026, 0.07}, .eyeR = 0.0195, .look = {0.84, 0.12, 0.55}, .nostril = {0.018, 0.008, 0.138}, .nr = 0.006, .hinge = {-0.034, 0}, .brow = 0.5, .cheek = 1.15}},
  };
  return all;
}

struct Shape : Head {
  const Form* f = nullptr;
  Hull h;
  List<Fin> fins;
  Fn<double(double z)> Z;
  double g = 1, sharp = 1;
  V3 tip{};
  Str kind;
};
Shape shapeOf(const Traits& t) {
  const Str kind = FORMS().has(t.options["form"]) ? t.options["form"] : "long";
  const Form& f = FORMS()[kind];
  const Rec<double>& b = t.body;
  const double g = f.g, N = f.root[0], T = f.root[1], big = b["head"] * (1 + 0.08 * t.toon);
  const auto Z = [=, neck = b["neck"], tail = b["tail"]](double z) { return g * (z > N ? N + (z - N) * neck : z < T ? T + (z - T) * tail : z); };
  const auto Yy = [&](double y, double z) { return g * y * (z > N ? b["neck"] * b["rise"] : 1); };
  const auto fat = [&](double z) {
    return z > N ? lerp(b["bulk"], lerp(b["nape"], big, 0.55 * smoothstep(lerp(N, f.head[0], 0.4), f.head[0], z)), smoothstep(N, lerp(N, f.head[0], 0.45), z)) : lerp(b["bulk"], lerp(1, b["bulk"], 0.4), smoothstep(T, T - 0.16, z));
  };
  const Hull h(mapped(f.st, [&](const St& s) { const double e = g * fat(s.z), u = s.fin ? g * b["fin"] : e; return Station{.z = Z(s.z), .y = Yy(s.y, s.z), .w = s.w * e, .up = s.up * u, .down = s.down * u}; }));
  // the skull, its snout as long as the slider says
  const double hs = f.hs * g * big;
  const auto z = [&](double v) { return v < 0.1 ? v : 0.1 + (v - 0.1) * b["snout"]; };
  Skull skull = SKULLS()[f.skull];
  for (Prof& q : skull.top) q.z = z(q.z);
  for (Prof& q : skull.low) q.z = z(q.z);
  skull.eyeR = skull.eyeR * 1.08 * b["eyes"];
  skull.brow = skull.brow * (1 - 0.75 * smoothstep(1.1, 1.4, b["eyes"]));
  skull.nostril[2] = z(skull.nostril[2]);
  skull.teeth.from = z(skull.teeth.from);
  skull.teeth.to = z(skull.teeth.to);
  const auto H = headFrame({0, Yy(f.head[1], f.head[0]), Z(f.head[0])}, hs, NOD), J = jawFrame(H, skull.hinge, OPEN);
  const Prof end = skull.top.back();
  const double A = b["flippers"];
  const auto arm = [&](const char* name, const char* on, const Flip& q) {
    const V3 r = h.on(Z(q.z), q.round, -0.03 * g);
    return blade(name, on, "arm", mapped(q.path, [&](const V3& p) { return V3{r[0] + p[0] * A * g, r[1] + p[1] * A * g, r[2] + p[2] * A * g}; }), mapped(q.chord, [&](double c) { return c * g * lerp(1, A, 0.65); }), {.pair = true, .joints = q.joints});
  };
  List<Fin> fins{arm("FlipperF", f.chest.size() > 1 ? "Chest2" : "Chest", f.fore), arm("FlipperH", f.back.size() > 1 ? "Hips" : "Loin", f.hind)};
  if (f.dorsal) {
    const double F = b["fin"] * (*f.dorsal)[1] * g, z0 = Z((*f.dorsal)[0]);
    fins.push_back(blade("Dorsal", "Body", "back", mapped(List<V2>{{0, -0.03}, {0.022, 0.045}, {0.06, 0.098}, {0.108, 0.138}}, [&](const V2& q, int i) { return V3{0, h.top(z0 - (i ? q[0] * F : 0))[1] + (i ? q[1] * F : -0.03), z0 - q[0] * F}; }), mapped(Doubles{0.15, 0.11, 0.066, 0.016}, [&](double c) { return c * g * lerp(1, b["fin"], 0.5); }), {.joints = 2}));
  }
  if (f.moon) {
    const double e = h.end(), y = h.at(e).y, M = f.moon * b["fin"] * g;
    const Str last = "Tail" + std::to_string(f.tail.size());
    fins.push_back(blade("TailUp", last, "tail", {{0, y + 0.004, e + 0.03}, {0, y + 0.07 * M, e - 0.03 * M}, {0, y + 0.145 * M, e - 0.07 * M}, {0, y + 0.205 * M, e - 0.135 * M}}, {0.05, 0.1 * M, 0.066 * M, 0.013}, {.joints = 2, .ahead = {0, 0.35, 1}}));
    fins.push_back(blade("TailLow", last, "tail", {{0, y - 0.004, e + 0.03}, {0, y - 0.066 * M, e - 0.034 * M}, {0, y - 0.14 * M, e - 0.082 * M}, {0, y - 0.2 * M, e - 0.15 * M}}, {0.05, 0.1 * M, 0.068 * M, 0.013}, {.joints = 2, .ahead = {0, -0.35, 1}}));
  }
  Shape q;
  q.hs = hs, q.H = H, q.J = J, q.skull = skull;
  q.f = &f, q.h = h, q.fins = fins, q.Z = Z, q.g = g, q.sharp = f.scales[1], q.tip = H(0, end.y, end.z + end.w * 0.8), q.kind = kind;
  return q;
}
const Shape& geo(const Skel& s) { return *s.kept.find<Shape>(); }
Skel skeleton(const Traits& t) {
  Shape q = shapeOf(t);
  const Form& f = *q.f;
  const Hull& h = q.h;
  const auto &H = q.H, &J = q.J;
  const Skull& skull = q.skull;
  Skel s;
  s.afloat = true;
  const auto mid = [&](double z) { const Outline e = h.at(z); return V3{0, e.y + (e.up - e.down) * 0.4, z}; };
  s.bone("Body", nullptr, V3{0, 0, 0});
  const auto chain = [&](const List<Str>& names, const Doubles& z, Str up) { for (size_t i = 0; i < z.size(); i++) s.bone(names[i], up, mid(q.Z(z[i]))), up = names[i]; return up; };
  const auto some = [](std::initializer_list<Str> names, size_t n) { return List<Str>(names.begin(), names.begin() + min(int(names.size()), int(n))); };
  const auto numbered = [](const char* name, size_t n) { return filled(int(n), [&](int i) { return name + std::to_string(i + 1); }); };
  const List<Str> chest = some({"Chest", "Chest2"}, f.chest.size()), neck = numbered("Neck", f.neck.size()), back = some({"Loin", "Hips"}, f.back.size()), tail = numbered("Tail", f.tail.size());
  const V3 eye = H(skull.eye);
  const Str breast = chain(chest, f.chest, "Body"), nape = chain(neck, f.neck, breast);
  s.bone("Head", nape, H(0, 0, 0));
  s.bone("Jaw", "Head", H(0, skull.hinge[0], skull.hinge[1])).pair("Eye", "Head", eye).pair("Lid", "Head", eye);
  const Str rump = chain(back, f.back, "Body");
  chain(tail, f.tail, rump);
  s.roles = {.front = chest, .back = back, .neck = neck, .head = "Head", .jaw = "Jaw", .tail = tail, .eye = "Eye", .lid = "Lid"};
  SwimSkel& w = skelOf(s);
  w.nose = v3(q.tip);
  w.end = V(0, h.at(h.end()).y, h.end());
  w.style = f.style;
  for (const Fin& n : q.fins) addFin(s, n);
  const auto low = [&](double z) { const Prof e = wide(skull.low, z); return J(0, e.y + 0.5 * e.up, z); };
  const double m = skull.low.back().z;
  s.bone("Tongue", "Jaw", low(0.06)).bone("Tongue2", "Tongue", low(m * 0.6));
  // what is carried in it until a clip shows it: a fish ahead of it, the one in its mouth, the rings its neck makes in the water, its breath
  s.bone("Reach", "Body", V3{0, 0, 0.01}).bone("Prey", "Reach", V3{0, 0, 0.03}).bone("Catch", "Jaw", low(m * 0.86)).bone("Ripple", neck[0], mid(q.Z(f.neck[0]))).bone("Bubbles", "Head", H(0, -0.03, skull.top.back().z * 0.8));
  s.kept.set(std::move(q));
  return s;
}
/** The bones of its trunk from the nose to the tail, the neck with them. */
List<Str> spine(const Kit& k) {
  const auto& r = k.skel.roles;
  return listOf<Str>(List<Str>(r.neck.rbegin(), r.neck.rend()), List<Str>(r.front.rbegin(), r.front.rend()), "Body", r.back, r.tail);
}

/** How long a fish is that it hunts. */
double fishOf(const Shape& q) { return clamp(1.15 * q.hs * q.skull.low.back().z, 0.155, 0.22); }

// ---- its flesh --------------------------------------------------------------------------------------------------------------------------------------
void flesh(Kit& k) {
  const Shape& q = geo(k.skel);
  const Hull& h = q.h;
  const Form& F = *q.f;
  const double g = q.g, hs = q.hs;
  Flesh& f = k.flesh;
  f.cell = 0.0114;
  // (a key at every place of the outline and one between each two)
  Doubles zs;
  for (size_t i = 0; i < h.st.size(); i++) {
    zs.push_back(h.st[i].z);
    if (i + 1 < h.st.size()) zs.push_back((h.st[i].z + h.st[i + 1].z) / 2);
  }
  f.tube({.part = "trunk", .bones = spine(k), .keys = mapped(zs, [&](double z) { const Outline s = h.at(z); return TubeKey{{0, s.y, z}, {max(0.0085, s.w), max(0.0085, s.up), max(0.0085, s.down)}}; }), .k = 0.03});
  skullFlesh(k, q, q.kind == "short" ? 0.006 : 0.002);
  for (const Fin& n : q.fins) {
    const Flip* fl = n.name == "FlipperF" ? &F.fore : n.name == "FlipperH" ? &F.hind : nullptr;
    finFlesh(k, n, {.thick = fl ? V2{fl->thick[0] * g, fl->thick[1]} : V2{0.02 * g, 0.0092}, .k = fl ? 0.034 * g : 0.028 * g, .n = 8});
  }
  // the edges of the tail's fin, rounder than an oval so thin has them
  Doubles v;
  for (const St& s : F.st) if (s.fin) v.push_back(q.Z(s.z));
  if (!v.empty()) {
    constexpr double r = 0.0088;
    v.insert(v.begin(), q.Z(F.st[F.st.size() - v.size() - 1].z));
    for (int e : {1, -1}) f.tube({.part = "trunk", .bones = k.skel.roles.tail, .keys = mapped(v, [&](double z, int i) { const Outline s = h.at(z); return TubeKey{{0, e > 0 ? s.y + s.up - r * (i ? 0.9 : 2.2) : s.y - s.down + r * (i ? 0.9 : 2.2), z}, r}; }), .k = 0.012});
  }
  // the shoulder and the hip that the flippers work from
  f.both([&] {
    struct Root { const char* name; double r; };
    for (const Root& e : {Root{"FlipperF", 1}, Root{"FlipperH", 0.85}}) {
      const V3 at = k.j(Str("Left") + e.name);
      f.ball({.part = "trunk", .at = {at[0] * 0.82, at[1] + 0.012 * g, at[2]}, .r = {0.05 * g * e.r * (F.row * 0.5 + 0.5), 0.045 * g * e.r, 0.07 * g * e.r}, .k = 0.04 * g});
    }
  });
  if (k.opt("back") == "humps") for (const V2& e : {V2{0.13, 0.7}, V2{-0.02, 1}, V2{-0.17, 0.75}}) {
    const double r = e[1];
    const V3 p = h.top(q.Z(e[0]));
    f.ball({.part = "trunk", .at = {0, p[1] - 0.012 * g, p[2]}, .r = {0.052 * g * r, 0.062 * g * r, 0.056 * g * r}, .k = 0.03 * g});
  }
  // finer where it is small: the head, and the fins outside the body
  const V3 a = q.H(0, 0, 0), &tip = q.tip;
  const double by = clamp(1 / sqrt(hs), 1.15, 1.9);
  double out = -INF;
  for (const Outline& s : h.st) out = max(out, s.w);
  out += 0.014;
  f.finer('z', a[2] - 0.03, tip[2] + 0.02, by);
  if (hs < 0.95) {
    f.finer('y', a[1] - 0.085 * hs, a[1] + 0.07 * hs, by * 0.92);
    f.finer('x', -0.066 * hs, 0.066 * hs, by * 0.85);
  }
  f.finer('x', out, out + 0.6, 1.35);
  f.finer('x', -out - 0.6, -out, 1.35);
  f.finer('z', h.end() - 0.4, h.end() + (F.moon ? -0.01 : 0.16 * g), 1.5);
}

// ---- its colours ----------------------------------------------------------------------------------------------------------------------------------
/** The middle line of a fin from its root to its tip, the way across it to its leading edge, and how wide it is. */
struct Lay { List<V3> m; V3 d{}; Doubles w; };
struct Seen : Shape { Line L; Named<Lay> lay; };
constexpr int N = 24;
const Seen& seen(const Traits& t) {
  return chart(t, [](const Traits& t) {
    const Skel s = skeleton(t);
    Seen q{geo(s), Line(s, [](const Str& n) { return n.find("Neck") != Str::npos || n.find("Head") != Str::npos ? 0.004 : n.find("Tail") != Str::npos ? 0.0 : 0.012; }), {}};
    for (const Fin& f : q.fins) {
      const auto at = finSurface(f);
      const Curve a = at(0), b = at(1);
      Lay l{.d = a(0.4).sub(b(0.4)).normalize().toArray()};
      for (int i = 0; i <= N; i++) {
        const Vec3 u = a(double(i) / N), v = b(double(i) / N);
        l.m.push_back(u.clone().lerp(v, 0.5).toArray());
        l.w.push_back(u.distanceTo(v));
      }
      q.lay[f.name] = std::move(l);
    }
    return q;
  });
}
bool starts(std::string_view name, std::string_view with) { return name.substr(0, with.size()) == with; }
/** How far a place is from the root of the nearest flipper: under 0 it is the flipper's. */
double rootOf(const Spot& p, const Seen& q) {
  double m = 9;
  for (const char* n : {"FlipperF", "FlipperH"}) {
    const Lay& l = q.lay.at(n);
    for (int i : {3, 6, 9}) {
      if (i > 3 && p.part != n) break;
      const V3 &a = l.m[i], &d = l.d;
      const double w = l.w[i] * 0.42;
      m = min(m, p.from({{a[0] + d[0] * w, a[1] + d[1] * w, a[2] + d[2] * w}, {a[0] - d[0] * w, a[1] - d[1] * w, a[2] - d[2] * w}}, true) - l.w[i] * 0.46);
    }
  }
  return m + 0.006 * (noise(p.x, p.y, p.z, 0.022, 7) - 0.5);
}
/** A flipper: the bones of five fingers under the skin, row by row, the hem behind them light. */
void flipper(Spot& p, const Rec<RGB>& c, const Traits& t, const Lay& l, double root) {
  const double u = clamp(p.s, 0, 1) * N;
  const int i = min(N - 1, int(floor(u)));
  const double e = u - i, x = abs(p.x);
  const auto at = [&](int n) { return lerp(l.m[i][n], l.m[i + 1][n], e); };
  const double w = either(lerp(l.w[i], l.w[i + 1], e), 0.01), f = 0.5 - ((x - at(0)) * l.d[0] + (p.y - at(1)) * l.d[1] + (p.z - at(2)) * l.d[2]) / w;
  const bool mid = p.part == "Dorsal" || starts(p.part, "Tail");
  const double over = mid ? 1 : edge(p.ny, -0.05, 0.12), v = p.s + 0.012 * (noise(p.x, p.y, p.z, 0.03, t.seed) - 0.5);
  p.set(c["belly"]).mix(c["flipper"], over);
  const double r = f * 5.2, j = floor(r), fr = r - j, a = v * 17 + (mod(j, 2) ? 0.5 : 0) + 0.3 * j, bone = abs(a - floor(a) - 0.5) * 2, hem = edge(f, 0.86, 0.025);
  if (mid) p.mix(c["ink"], 0.35 * edge(tri(v * 7 + f * 2.5), 0.8, 0.1));
  else {
    p.tone(1 + 0.12 * (over - 0.4) * smoothstep(0.95, 0.35, abs(fr - 0.5) * 2) * (1 - hem));
    p.mix(c["ink"], 0.55 * lerp(0.45, 1, over) * edge(abs(fr - 0.5) * 2, 0.84, 0.1) * (1 - hem) * edge(v, 0.13, 0.08));
    p.mix(c["ink"], 0.42 * lerp(0.4, 1, over) * edge(bone, 0.84, 0.1) * (1 - hem) * edge(v, 0.2, 0.08));
  }
  p.mix(c["web"], 0.95 * hem * over).mix(c["ink"], 0.5 * edge(f, 0.845, 0.012) * (1 - edge(f, 0.87, 0.012)) * over);
  if (t.pattern != "plain" && over > 0.5) { const double m = t.pattern == "spotted" ? 0 : edge(v, 0.8, 0.02); p.mix(c["mark"], 0.9 * m * (1 - 0.6 * hem)); }
  if (p.s < 0.35 && !mid) p.mix(c["ink"], 0.55 * (1 - edge(abs(root - 0.001), 0.0016, 0.002)));
}
void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Seen& q = seen(t);
  if (p.on == "lid" || p.part == "head" || p.part == "jaw" || p.part == "brow" || p.part == "cheek") return void(face(p, c, q, {.band = t.options["mask"] != "none", .size = 0.0175 * lerp(1, q.hs, 0.8), .ear = q.kind == "dolphin" ? 0.05 : 0.078}));
  if (p.on == "knob") return void(p.set(c["crest"]).tone(0.92 + 0.16 * noise(p.x, p.y, p.z, 0.02, 3)));
  // (a flipper's colour ends round its root in a line of its own, whichever form the skin is counted to there)
  const Lay* const fin = q.lay.find(p.part);
  const bool paired = starts(p.part, "Flipper");
  const double d = rootOf(p, q);
  if (fin && (!paired || p.s > 0.3 || d < 0)) return flipper(p, c, t, *fin, paired ? d : -1);
  // The pattern of the back, the same on both sides of its ridge: these are seen from above, and a band that breaks there shows.
  const Field& f = fieldOf(t.pattern);
  hide(p, c, q.L, t, {.size = q.f->scales[0], .back = 54, .light = -4, .belly = -40, .ink = q.sharp, .tile = 0.03}, [&f](double s, double r, double side, double seed) {
    const double v = f(s, r, side, seed), u = side < 0 ? smoothstep(48, 82, r) : 0;
    return u > 0 ? lerp(v, f(s, r, 1, seed), u) : v;
  });
  p.mix(p.ny > -0.45 ? c["flipper"] : c["belly"], 1 - edge(d, 0, 0.002)).mix(c["ink"], 0.55 * (1 - edge(abs(d - 0.001), 0.0016, 0.002)));
}

// ---- what is not skin ------------------------------------------------------------------------------------------------------------------------------
void parts(Kit& k) {
  const Shape& q = geo(k.skel);
  const Form& F = *q.f;
  const Hull& h = q.h;
  const auto& Zz = q.Z;
  const double g = q.g, hs = q.hs;
  {
    const double z = Zz(F.girth);
    const Outline s = h.at(z);
    k.anchor("girth", {.bone = "Body", .at = {0, s.y + (s.up - s.down) / 2, z}, .r = (s.w + (s.up + s.down) / 2) / 2});
  }
  skullParts(k, q, {.round = q.kind != "croc" && q.kind != "lizard" && q.kind != "short", .teeth = k.b("teeth")});
  // the pegs it picks shells off a rock with, and flat stones of teeth behind them
  if (q.kind == "shell") for (int up : {-1, 1}) {
    const Prof& e = (up < 0 ? q.skull.top : q.skull.low).back();
    const auto& S = up < 0 ? q.H : q.J;
    static constexpr double pegs[] = {-0.72, -0.25, 0.25, 0.72};
    for (int i = 0; i < 4; i++) {
      const double x = pegs[i], y = up < 0 ? e.y - e.dn * 0.5 : e.y + e.up * 0.45, z = e.z + e.w * 0.5 * (1 - 0.5 * x * x), l = 0.021 * k.b("teeth") * (i % 3 ? 1 : 0.84);
      k.spike("tooth", {S(x * e.w * 0.9, y, z - 0.012), S(x * e.w * 1.02, y + up * l * 0.42, z + l * 0.5), S(x * e.w * 1.06, y + up * l * 0.9, z + l * 0.95)}, 0.0115 * hs, k.on(up < 0 ? "Head" : "Jaw"), {.tip = 0.62, .cols = 8, .steps = 5});
    }
  }
  const Str back = k.opt("back");
  const auto at = [&](double z, double round) { const swimmers::Place p = flank(k, z, round); return Rooted{{p.p, p.n}, V(0, 0, 1)}; };
  if (back == "scutes") for (int s : {1, -1}) for (int i = 0; i < 22; i++) {
    const double f = i / 21.0, z = lerp(Zz(0.12), Zz(F.tail[3]), f), r = 0.021 * g * (1 - 0.55 * f);
    boss(k, "knob", at(z, 90 + s * lerp(24, 34, f)), r, 1.25, r * 0.62, 1.2);
  }
  if (back == "knobs") for (int i = 0; i < 9; i++) for (int o : {-52, -26, 0, 26, 52}) {
    const double f = (i + (o % 52 ? 0.5 : 0)) / 9, z = lerp(Zz(0.085), Zz(-0.19), f), r = 0.0165 * g * (1.15 - 0.5 * abs(f - 0.45)) * (o ? 1 : 1.2);
    boss(k, "knob", at(z, 90 + o), r, 1.1, r * 0.8);
  }
  // a fish of its own size, free (`prey`) and across its mouth
  const double long_ = fishOf(q);
  fish(k, "Prey", long_);
  fish(k, "Catch", long_ * 1.3, {.at = {0, long_ * 0.06, 0}, .turn = {0, 90, 0}});
  // the rings round its neck where it comes out of the water
  {
    const auto T = kept(k, "Ripple");
    const Outline s = h.at(Zz(F.neck[0]));
    const double R = (s.w + s.up) / 2;
    const Skin sk = k.on("Ripple");
    for (const V2& e : {V2{1.12, 0.014}, V2{1.75, 0.011}, V2{2.6, 0.0075}}) {
      const double r = e[0], th = e[1];
      sweep(k.sink("foam"), filled(64, [&](int i) { const double a = (i / 64.0) * TAU, w = 1 + 0.03 * sin(a * 5 + r * 3); return T(cos(a) * R * r * w, 0, sin(a) * R * r * w * 1.12); }), Girth(th * 0.018 * g, th * 0.034 * g), sk, {.closed = true, .cols = 6, .up = Y});
    }
  }
  const auto T = kept(k, "Bubbles");
  const Skin sk = k.on("Bubbles");
  for (int i = 0; i < 9; i++) {
    const double a = i * 2.4, r = (0.011 + 0.008 * ((i * 7) % 5) / 4) * (1 + 0.5 * (i / 9.0));
    k.bead("water", T(cos(a) * 0.022 * (1 + i * 0.12), 0.03 + i * 0.036, 0.05 + sin(a) * 0.02), r * 0.02, sk, {.rows = 6, .cols = 9});
  }
}

// ---- how it moves ------------------------------------------------------------------------------------------------------------------------------------
struct Where { Vec3 p; Quat q; };
Quat turned(const Vec3& axis, double deg) { return Quat().setFromAxisAngle(axis, deg * D); }
/** Where a joint is and how it lies, by what the pose has turned so far. */
Where where(const APose& p, std::string_view name) {
  const Skel& s = p.skel;
  List<int> line;
  for (int i = s.index[name]; i >= 0; i = s.parent[i]) line.insert(line.begin(), i);
  Quat q = turned(Y, p.left).multiply(turned(X, -p.up)).multiply(turned(Z, p.roll));
  Vec3 at = s.at[line[0]].clone().add(V(p.x, p.y, p.z));
  for (size_t k = 0; k < line.size(); k++) {
    const int b = line[k];
    if (k) at.add(s.at[b].clone().sub(s.at[line[k - 1]]).applyQuaternion(q));
    if (const Quat* t = p.turns.get(s.names[b])) q.multiply(*t);
  }
  return {at, q};
}
struct Row { double much = 1, lag = 0.42, level = 5, left = 1, right = 1; bool back = false; double far = 5; };
/**
 * The stroke: each flipper is a wing. It goes down with its leading edge down and up with it up, so both ways push it
 * ahead, and its tip comes after; the hind pair does the same not quite half a round later. `at` in rounds, `much` as
 * this form does it, `level` how high the flippers are held between, `left` and `right` how much each side does.
 */
void row(APose& p, double at, const Row& o = {}) {
  const double m = o.much * geo(p.skel).f->row;
  const int back = o.back ? -1 : 1;
  for (char side : {'L', 'R'}) for (bool hind : {false, true}) {
    const double a = at - (hind ? o.lag : 0), c = cos(TAU * a), s = sin(TAU * a), g = m * (side == 'L' ? o.left : o.right) * (hind ? 0.9 : 1);
    moveFin(p, hind ? "FlipperH" : "FlipperF", {.flap = o.level + 35 * g * c, .sweep = o.far * g * (0.6 - c), .twist = -back * 25 * g * s, .curl = 22 * g * s}, side);
  }
}
/** The neck, as far as this one's goes; what a short one cannot do the body does. */
void crane(APose& p, const Turn& o) {
  const double c = geo(p.skel).f->crane;
  p.neck({.up = o.up * c, .left = o.left * c, .tilt = o.tilt * c});
  p.up += o.up * (1 - c) * 0.35;
  p.left += o.left * (1 - c) * 0.45;
}
/** An S laid in the neck, as a snake draws it back: its lower half up by so many degrees and its upper half back again; `left` the same to the side. */
void ess(APose& p, double up, double left = 0) {
  const List<Str>& n = p.skel.roles.neck;
  const int many = int(n.size());
  if (many <= 2) return;
  const double c = geo(p.skel).f->crane;
  const Doubles w = filled(many, [&](int i) { return cos((PI * (i + 0.5)) / many); });
  double sum = 0;
  for (double b : w) sum += max(0, b);
  sum = either(sum, 1);
  for (int i = 0; i < many; i++) p.turn(n[i], (-up * c * w[i]) / sum, (left * c * w[i]) / sum);
}
/** A neck is never quite still under water: a slow wave goes up it. */
void drift(APose& p, double at, double much = 1) {
  const List<Str>& n = p.skel.roles.neck;
  const double many = double(n.size()), c = geo(p.skel).f->crane * much * sqrt(7 / many);
  for (size_t i = 0; i < n.size(); i++) p.turn(n[i], 1.5 * c * wave(at * 2 - (0.5 * i) / many), 2.3 * c * wave(at - (0.7 * i) / many));
}
/** What stands still in the world though the bone it hangs on does not: the rings on the water lie level. */
void rings(APose& p, double k) {
  if (k <= 0.01) return;
  p.turns.set("Ripple", where(p, "Neck1").q.invert());
  show(p, "Ripple", k);
}
/** The free fish somewhere in the water about it, `at` in units from where its body is when it stands, `grown` how much of it is there. (`Reach` is a rod from its body: as long and pointed as that takes.) */
void prey(APose& p, const Vec3& at, double yaw, double pitch, double grown) {
  if (grown < 0.01) return;
  const Where b = where(p, "Body");
  const Vec3 j = v3(p.skel.j("Reach")).applyQuaternion(b.q).add(b.p), v = at.clone().sub(j).applyQuaternion(b.q.clone().invert()), rod = v3(p.skel.j("Prey")).sub(v3(p.skel.j("Reach")));
  const double k = v.length() / rod.length();
  const Quat q = Quat().setFromUnitVectors(rod.clone().normalize(), v.clone().normalize());
  p.turns.set("Reach", q);
  p.scales.set("Reach", {k, k, k});
  p.turns.set("Prey", b.q.clone().multiply(q).invert().multiply(turned(Y, yaw)).multiply(turned(X, -pitch)));
  const double s = max(0.02, grown) / SMALL / k;
  p.scales.set("Prey", {s, s, s});
}
/** Its breath, `v` of the way (0 to 1) up from its mouth. */
void bubbles(APose& p, double v) {
  if (v <= 0 || v >= 1) return;
  p.turns.set("Bubbles", where(p, "Head").q.invert());
  show(p, "Bubbles", sin(PI * pow(v, 0.6)));
}
/** On the bottom: the belly and the flippers on it, and the neck let down (`k` of the way) until the chin lies there too. */
void laid(APose& p, double k, double left = 0) {
  const Shape& g = geo(p.skel);
  const Prof& low = g.skull.low[1];
  double belly = INF;
  for (const Outline& s : g.h.st) belly = min(belly, s.y - s.down);
  const V3 head = g.H(0, 0, 0);
  const double chin = g.J(0, low.y - low.dn, 0.05)[1] - head[1], long_ = head[2] - p.skel.j(p.skel.roles.neck[0])[2] + 0.04;
  p.lie = 1;
  p.sink = 0.006;
  p.neck({.left = left * g.f->crane});
  for (int i = 0; i < 8; i++) {
    const double miss = belly - chin * 0.96 - (where(p, "Head").p.y - where(p, "Body").p.y), deg = clamp((miss / long_) * 50, -12, 12);
    p.neck({.up = deg * k}).head({.up = -deg * k});
  }
}
/** Nothing holds the neck any more: it hangs from a body that lies on its back. */
void limp(APose& p, double k) {
  crane(p, {.up = 34 * k, .left = 16 * k});
  ess(p, 10 * k, 12 * k);
  p.head({.up = 14 * k});
  moveFins(p, "arm", {.flap = 8 * k, .curl = -8 * k});
}
/** A clip of the plan's with something of its own after it. */
AnimalClip base(std::string_view name, ClipFn more) {
  const AnimalClip& c = SWIMMER().at(name);
  return c.with({.fn = [first = c.fn, more = std::move(more)](APose& p, double t, double u, const ClipContext& a) { first(p, t, u, a), more(p, t, u, a); }});
}
/** How often its flippers go round in a loop as long as this. */
double beats(const ClipContext& a, double rate) { return rounds(a, rate / sqrt(clamp(a.leg / 2, 0.6, 2))); }
double strideOf(const ClipContext& a, std::string_view gait = "swim") { return a.gaits[gait].stride; }

/** A voice: how long, when and how long each note, how far the mouth opens, how it shakes, how far the head goes up, how big the breath. All of it under water, so it is seen as much as heard. */
struct Voice { double long_ = 0; List<V2> at; double gape = 0, shake = 0, up = 0, bubble = 0; };
const Rec<Voice>& VOICES() {
  // a song in three long notes; one roar; clicks; two barks; a burp; peeps
  static const Rec<Voice> all{
      {"long", {.long_ = 4.2, .at = {{0.7, 0.8}, {1.75, 0.6}, {2.6, 1.1}}, .gape = 17, .shake = 0.4, .up = 26, .bubble = 1}},
      {"short", {.long_ = 3, .at = {{0.62, 1.7}}, .gape = 52, .shake = 1.8, .up = 13, .bubble = 1}},
      {"dolphin", {.long_ = 1.9, .at = {{0.35, 0.12}, {0.53, 0.12}, {0.71, 0.12}, {0.89, 0.12}, {1.12, 0.36}}, .gape = 13, .shake = 0.5, .up = 10, .bubble = 0.6}},
      {"lizard", {.long_ = 2.5, .at = {{0.5, 1.4}}, .gape = 38, .shake = 1.2, .up = 9, .bubble = 0.8}},
      {"croc", {.long_ = 2.1, .at = {{0.4, 0.28}, {0.98, 0.42}}, .gape = 34, .shake = 0.6, .up = 12, .bubble = 0.5}},
      {"shell", {.long_ = 2, .at = {{0.75, 0.5}}, .gape = 26, .shake = 0.2, .up = 8, .bubble = 1}},
      {"young", {.long_ = 1.7, .at = {{0.28, 0.14}, {0.6, 0.14}, {0.86, 0.3}}, .gape = 27, .shake = 0.3, .up = 20, .bubble = 0.5}},
  };
  return all;
}
/** Every form has its own; the breeds name theirs. */
AnimalClip voice(const char* name) {
  const Voice& of = VOICES()[name];
  return clip("Call", "voice", of.long_, false, [v = of](APose& p, double t, double u, const ClipContext& a) {
    const double first = v.at[0][0];
    double end = -INF, note = 0;
    for (const V2& e : v.at) {
      const double s = e[0], l = e[1];
      end = max(end, s + l);
      note = max(note, hold(t, s - min(0.12, l * 0.6), s + min(0.14, l * 0.5), s + l * 0.75, s + l + 0.12));
    }
    const double k = hold(t, 0.05, first, end, v.long_ - 0.05), draw = hold(t, 0, first * 0.7, first * 0.8, first + 0.1), still = sin(PI * u);
    float_(p, u, 0.6 * still);
    // it draws back for breath, and lets go with the neck stretched
    ess(p, 16 * draw * still, 0);
    crane(p, {.up = v.up * k - 6 * draw});
    p.head({.up = v.up * 0.3 * k + 0.35 * v.gape * note});
    p.up += 5 * k;
    p.jaw(v.gape * note);
    p.head({.left = v.shake * 1.6 * note * wave(t * 9), .tilt = v.shake * 1.2 * note * wave(t * 9 + 0.25)});
    p.spine({.arch = -4 * note});
    p.z -= 0.012 * note;
    undulate(p, t * 0.6, {.stride = strideOf(a), .much = 0.4 * k});
    row(p, u * 2, {.much = 0.4 * still, .level = 5 + 8 * k});
    bubbles(p, ((t - v.at.back()[0] - 0.05) / 0.95) * (v.bubble > 0.55 ? 1 : 1.25));
    p.blink(0.55 * note);
  }, {.marks = {{"call", of.at[0][0]}}});
}

OwnClips own() {
  return {
      {"Idle", base("Idle", [](APose& p, double, double u, const ClipContext& a) { drift(p, u); row(p, u * beats(a, 0.42), {.much = 0.42, .level = 6}); })},
      {"LookAround", clip("Look about", "stand", 8, true, [](APose& p, double t, double u, const ClipContext& a) {
         float_(p, u);
         // what the neck can do the body leaves to it: it only leans the other way
         const double l = keys(t, {{0, 0}, {0.7, 0}, {2, 62}, {3.1, 56}, {4.6, -52}, {5.9, -62}, {7.2, 0}, {8, 0}}), v = keys(t, {{0, 0}, {1.6, 12}, {3.3, 2}, {5.2, 20}, {6.4, 6}, {8, 0}});
         crane(p, {.up = v, .left = l});
         ess(p, 9 * hold(t, 0.8, 1.8, 6, 7.4), 0);
         p.head({.up = v * 0.25 - 3, .left = l * 0.2, .tilt = 5 * hold(t, 2.3, 2.6, 3, 3.3) - 7 * hold(t, 5.1, 5.4, 5.9, 6.2)}).look(l * 0.25 * hold(t, 1, 1.4, 2.2, 3) + l * 0.25 * hold(t, 3.9, 4.3, 5.2, 6), v * 0.3);
         p.roll -= l * 0.09;
         p.tail({.sweep = l * 0.35});
         undulate(p, u * 3, {.stride = strideOf(a), .much = 0.25});
         row(p, u * beats(a, 0.45), {.much = 0.4, .level = 6, .left = 1 - l * 0.007, .right = 1 + l * 0.007});
         breathe(p, u * 5, 0.7);
         p.blink(blinks(t, 1.2, 3.9, 6.6));
       })},
      {"Alert", base("Alert", [](APose& p, double t, double u, const ClipContext& a) {
         const double k = 0.9 + 0.1 * wave(u);
         crane(p, {.up = 22 * k, .left = 16 * hold(t, 1.4, 1.6, 2.6, 2.95)});
         ess(p, 20 * k);
         p.head({.up = -12 * k});
         row(p, u * beats(a, 0.9), {.much = 0.28, .level = 13});
       })},

      {"Swim", base("Swim", [](APose& p, double, double u, const ClipContext&) {
         row(p, u);
         const double r = geo(p.skel).f->row;
         // the body goes up as the flippers go down, and nods between the two pairs; the head stays where it looks
         p.y += 0.017 * r * sin(TAU * u - 0.5);
         p.up += 2.4 * r * wave(u + 0.02);
         p.neck({.up = -2.4 * r * wave(u - 0.06)});
         drift(p, u, 0.35);
       })},
      {"SwimFast", base("SwimFast", [](APose& p, double, double u, const ClipContext&) {
         row(p, u, {.much = 1.25, .lag = 0.36, .far = 12});
         const double r = geo(p.skel).f->row;
         p.y += 0.02 * r * sin(TAU * u - 0.5);
         p.up += 3.4 * r * wave(u + 0.02);
         // the neck straight out, or the water would bend it
         crane(p, {.up = -14});
         p.head({.up = 9});
         p.neck({.up = -3.2 * r * wave(u - 0.06)});
       })},
      {"Glide", base("Glide", [](APose& p, double, double u, const ClipContext&) { drift(p, u, 1.1); row(p, u, {.much = 0.16, .lag = 0.3, .level = 9}); p.up += 1.5; })},
      {"SwimBack", base("SwimBack", [](APose& p, double, double u, const ClipContext&) { row(p, -u, {.much = 0.85, .level = 10, .back = true}); crane(p, {.up = 14}); ess(p, 16); p.head({.up = -8}); p.y += 0.01 * sin(TAU * u); })},
      {"TurnLeft", base("TurnLeft", [](APose& p, double, double u, const ClipContext&) { crane(p, {.up = 4, .left = 44}); p.head({.left = 8}); row(p, u, {.level = 4, .left = 0.35, .right = 1.1}); })},
      {"TurnRight", base("TurnRight", [](APose& p, double, double u, const ClipContext&) { crane(p, {.up = 4, .left = -44}); p.head({.left = -8}); row(p, u, {.level = 4, .left = 1.1, .right = 0.35}); })},
      {"Circle", base("Circle", [](APose& p, double, double u, const ClipContext&) { crane(p, {.left = 34}); row(p, u, {.left = 0.45, .right = 1.05}); })},
      {"Dive", base("Dive", [](APose& p, double, double u, const ClipContext&) { row(p, u, {.much = 1.05}); crane(p, {.up = -16}); p.head({.up = 6}); drift(p, u, 0.3); })},
      {"Rise", base("Rise", [](APose& p, double, double u, const ClipContext&) { row(p, u, {.much = 1.1}); crane(p, {.up = 13}); p.head({.up = 4}); drift(p, u, 0.3); })},
      {"Dart", base("Dart", [](APose& p, double t, double, const ClipContext&) {
         // one stroke with all four at once, and the neck straightens after it
         const double w = hold(t, 0, 0.15, 0.18, 0.34), s = hold(t, 0.17, 0.4, 0.55, 1.2), g = max(0.55, geo(p.skel).f->row);
         moveFins(p, "arm", {.flap = g * (44 * w - 34 * s), .sweep = 26 * s * g, .twist = g * (14 * w - 22 * s), .curl = g * (-10 * w + 20 * hold(t, 0.17, 0.26, 0.32, 0.5))});
         ess(p, 26 * w, 0);
         crane(p, {.up = 10 * w - 12 * s});
       })},
      {"Leap", base("Leap", [](APose& p, double t, double, const ClipContext&) { crane(p, {.up = 16 * hold(t, 0.8, 1.1, 1.3, 1.8) - 22 * hold(t, 1.5, 1.9, 2.1, 2.6)}); row(p, t * 1.6, {.much = hold(t, 0.2, 0.4, 0.7, 0.95) + 0.6 * hold(t, 2.2, 2.35, 2.5, 2.8), .level = 5}); })},

      {"Eat", clip("Eat a fish", "eat", 4.6, true, [](APose& p, double t, double u, const ClipContext& a) {
         float_(p, u);
         // taken from below, turned round with two tosses until it goes down head first, and swallowed with the neck up
         const double take = hold(t, 0.2, 0.55, 0.62, 1), toss = hold(t, 1.25, 1.45, 1.52, 1.75) + hold(t, 1.95, 2.15, 2.22, 2.45), gulp = hold(t, 2.55, 2.95, 3.5, 4.1);
         const bool has = t > 0.56 && t < 3.05;
         crane(p, {.up = -38 * take + 9 * toss + 34 * gulp, .left = 16 * take});
         ess(p, 14 * hold(t, 0.9, 1.2, 2.3, 2.7) - 10 * gulp);
         p.head({.up = -12 * take + 17 * toss + 20 * gulp, .left = 8 * take, .tilt = 13 * toss});
         p.up -= 8 * take - 3 * gulp;
         p.jaw((has ? 11 : 0) + 24 * hold(t, 0.32, 0.5, 0.53, 0.62) + 13 * toss + 13 * hold(t, 2.5, 2.75, 2.95, 3.12) + 5 * hold(t, 3.1, 3.3, 3.5, 3.7) * (0.5 + 0.5 * wave(t * 3)));
         if (has) {
           const double in = ramp(t, 2.55, 3.05);
           show(p, "Catch", ramp(t, 0.56, 0.6) * (1 - 0.45 * in) * (1 - ramp(t, 2.98, 3.05)));
           p.turn("Catch", 26 * toss * wave(t * 2), -90 * ramp(t, 1.35, 2.3) + 9 * wave(t * 5) * (1 - in), 0);
         }
         // (it is seen to go down)
         const double down = (t - 3.05) / 1.05;
         const List<Str>& n = p.skel.roles.neck;
         const int many = int(n.size());
         if (many > 3 && down > 0 && down < 1) for (int i = 0; i < many; i++) {
           const auto lump = [&](int from) { return exp(-pow(double(from) / many - down, 2) * 60); };
           const double v = lump(many - 1 - i), was = i ? lump(many - i) : 0, r = (1 + 0.3 * v) / (1 + 0.3 * was);
           p.scales.set(n[i], {r, r, 1});
         }
         undulate(p, u * 3, {.stride = strideOf(a), .much = 0.4});
         row(p, u * beats(a, 0.6), {.much = 0.45, .level = 6});
         p.blink(max(blinks(t, 1.1), 0.8 * hold(t, 2.8, 3, 3.3, 3.6)));
       }, {.marks = {{"bite", 0.56}, {"swallow", 3.05}}})},
      {"Attack", base("Attack", [](APose& p, double t, double, const ClipContext&) {
         const double w = hold(t, 0, 0.26, 0.29, 0.42), s = hold(t, 0.29, 0.45, 0.6, 1.1), g = max(0.5, geo(p.skel).f->row);
         ess(p, 46 * w, 22 * w);
         crane(p, {.up = 16 * w - 10 * s});
         moveFins(p, "arm", {.flap = g * (34 * w - 34 * s), .twist = -16 * s * g, .curl = 14 * s * g});
       })},
      {"Threaten", base("Threaten", [](APose& p, double, double u, const ClipContext&) {
         crane(p, {.up = 32 + 3 * wave(u), .left = 10 * wave(u + 0.1)});
         ess(p, 38 + 4 * wave(u * 2));
         p.head({.up = -26}).jaw(9);
         row(p, u * 3, {.much = 0.3, .level = 20});
         p.roll += 4 * wave(u);
       })},
      {"Hurt", base("Hurt", [](APose& p, double t, double, const ClipContext&) {
         const double k = keys(t, {{0, 0}, {0.1, 1}, {0.3, 0.5}, {0.62, -0.1}, {0.9, 0}});
         ess(p, 24 * k, 40 * k);
         crane(p, {.left = -22 * k});
         moveFins(p, "arm", {.flap = 22 * k, .curl = 12 * k});
       })},
      {"Die", base("Die", [](APose& p, double t, double, const ClipContext&) { limp(p, ramp(t, 0.9, 2.4)); row(p, t * 1.5, {.much = 0.8 * hold(t, 0.1, 0.3, 0.6, 1.3), .level = 0}); })},
      {"Dead", base("Dead", [](APose& p, double, double u, const ClipContext&) { limp(p, 1 + 0.06 * wave(u)); })},
      {"Sleep", base("Sleep", [](APose& p, double, double u, const ClipContext&) {
         crane(p, {.up = -20 + 1.5 * wave(u), .left = 26});
         ess(p, -14, 20);
         p.head({.up = -8, .left = 6, .tilt = 9});
         p.tail({.curl = -14});
         row(p, u, {.much = 0.1, .level = -10});
       })},
      {"Call", voice("long")},
      {"Happy", base("Happy", [](APose& p, double, double u, const ClipContext&) { ess(p, 16 * wave(u * 2), 30 * wave(u * 2 + 0.25)); crane(p, {.up = 12}); row(p, u * 4, {.much = 0.7, .lag = 0.5, .level = 12}); })},
      {"Scared", base("Scared", [](APose& p, double t, double u, const ClipContext&) { ess(p, 46 + 1.5 * wave(t * 5)); crane(p, {.up = 10, .left = 10 * wave(u)}); p.head({.up = -10}); row(p, u * 4, {.much = 0.22, .level = -8}); })},
      {"Beached", base("Beached", [](APose& p, double, double u, const ClipContext&) {
         // (too heavy to flop: it rows on the sand, and the sand does not move)
         p.roll = 3 * wave(u);
         p.y = 0;
         const double push = max(0, wave(u * 2));
         moveFins(p, "arm", {.flap = 7 + 7 * push, .sweep = -14 + 38 * push, .twist = 8 * push});
         laid(p, 0.62 + 0.2 * wave(u * 2 + 0.3), 12 * wave(u));
         p.head({.up = 7 * push});
       })},

      // ---- its own
      {"NeckSweep", clip("Sweep its neck through a shoal", "tricks", 5, true, [](APose& p, double, double u, const ClipContext& a) {
         // the body all but stands: the neck swings over from side to side, the head late, and the mouth sifts
         const double s = wave(u), late = wave(u - 0.07), v = cos(TAU * u);
         float_(p, u, 0.6);
         crane(p, {.up = -9 + 13 * cos(TAU * u * 2), .left = 84 * s});
         ess(p, 6, -34 * v);
         p.head({.up = 2, .left = 26 * late - 12 * v, .tilt = 15 * v});
         p.roll += -13 * v * 0.7 - 5 * s;
         p.left -= 9 * s * geo(p.skel).f->crane;
         p.tail({.sweep = 24 * late});
         p.jaw(15 + 10 * wave(u * 8));
         undulate(p, u * 2, {.stride = strideOf(a), .much = 0.4});
         row(p, u * 2, {.much = 0.5, .level = 7, .left = 1 - 0.5 * s, .right = 1 + 0.5 * s});
         p.look(18 * v, -4).blink(blinks(u * 5, 1.25, 3.75));
       }, {.speed = 0.12})},
      {"Snap", clip("Snap to the side", "fight", 1.5, false, [](APose& p, double t, double, const ClipContext& a) {
         // the neck cocked in an S away from it, then all of it let go at once; the teeth shut before it has stopped
         const double w = hold(t, 0, 0.36, 0.4, 0.52), s = hold(t, 0.4, 0.53, 0.62, 1.4), over = ring(t - 0.56, 3.2, 0.7) * ramp(t, 0.53, 0.6) * (1 - ramp(t, 1.1, 1.45)), g = max(0.5, geo(p.skel).f->row);
         crane(p, {.up = 10 * w - 5 * s, .left = -30 * w + 66 * s + 7 * over});
         ess(p, 20 * w, -52 * w + 8 * s);
         p.head({.up = 6 * w, .left = -6 * w + 20 * s + 5 * over, .tilt = -16 * s});
         p.jaw(8 * w + 50 * hold(t, 0.36, 0.48, 0.5, 0.56));
         p.roll += 7 * w - 13 * s;
         p.left += -6 * w + 10 * s;
         p.x += 0.05 * s;
         p.tail({.sweep = 30 * w - 34 * s});
         row(p, t * 1.2, {.much = 0.4 * (1 - hold(t, 0.05, 0.2, 1.1, 1.4)), .level = 5});
         moveFins(p, "arm", {.flap = g * 18 * w, .sweep = -8 * w}, 'L');
         moveFins(p, "arm", {.flap = g * (30 * w - 32 * s), .twist = -20 * s * g}, 'R');
         undulate(p, t * 2, {.stride = strideOf(a, "swimfast"), .much = 0.7 * hold(t, 0.38, 0.5, 0.7, 1.3)});
         p.look(30 * hold(t, 0.05, 0.2, 0.5, 0.7)).blink(0.6 * hold(t, 0.5, 0.56, 0.62, 0.8));
       }, {.marks = {{"bite", 0.55}}})},
      {"SurfaceLook", clip("Put its head out and look", "tricks", 7, true, [](APose& p, double t, double u, const ClipContext& a) {
         // the body hangs under the surface with its tail down and treads water; the neck stands out of it, and the head goes round like a periscope
         const double c = geo(p.skel).f->crane, l = keys(t, {{0, 0}, {0.5, 0}, {1.6, 46}, {2.7, 42}, {4.3, -46}, {5.5, -46}, {6.6, 0}, {7, 0}}), nod = 2.5 * wave(u * 2 + 0.1);
         float_(p, u, 0.8);
         const double lean = lerp(58, 34, c);
         p.up += lean + 2 * wave(u * 2);
         crane(p, {.up = 42 + nod});
         ess(p, -14);
         p.left += l * (1 - c) * 0.3;
         // the head level, whatever the neck does
         const Vec3 f = V(0, 0, 1).applyQuaternion(where(p, "Head").q);
         p.head({.up = -asin(clamp(f.y, -1, 1)) / D * (c > 0.9 ? 1 : 0.85) + 5});
         const List<Str>& neck = p.skel.roles.neck;
         const int many = int(neck.size()), top = min(2, many);
         for (int i = many - top; i < many; i++) p.turn(neck[i], 0, 0, (l * c * 0.5) / top);
         p.head({.left = l * lerp(0.5, 0.8, c)}).look(l * 0.3);
         p.tail({.curl = 16, .sweep = 10 * wave(u)});
         undulate(p, u * 4, {.stride = strideOf(a), .much = 0.4});
         row(p, u * beats(a, 0.8), {.much = 0.55, .lag = 0.5, .level = 2});
         p.jaw(3 * hold(t, 3, 3.2, 3.6, 4));
         rings(p, 0.86 + 0.14 * wave(u * 3));
         p.blink(blinks(t, 0.4, 2.2, 3.4, 4.9));
       })},
      {"DiveDeep", clip("Go down in a spiral", "move", "swim", true, [](APose& p, double t, double u, const ClipContext& a) {
         // straight down, once round itself in five strokes (`t` is 0 to 1 over all of them)
         p.up -= 66;
         p.roll += 360 * t;
         undulate(p, u, {.stride = strideOf(a), .much = 0.9});
         fold(p, 0.4);
         row(p, u, {.much = 1.15});
         crane(p, {.up = -10 + 4 * wave(u), .left = 14});
         p.spine({.left = 10}).tail({.sweep = -16});
         p.head({.up = 5});
         breathe(p, u, 0.4);
       }, {.strides = 5, .speed = 1})},
      {"Roll", clip("Roll over", "tricks", 3, false, [](APose& p, double t, double, const ClipContext& a) {
         // the head goes first and the tail comes last; flippers in to spin, out to stop
         const double go = keys(t, {{0, 0}, {0.45, -0.035}, {1, 0.22}, {1.8, 0.86}, {2.25, 1.02}, {2.7, 1}}), v = hold(t, 0.55, 0.95, 1.75, 2.2), wind = hold(t, 0.1, 0.45, 0.5, 0.8);
         p.roll += 360 * go;
         p.y += 0.05 * sin(PI * clamp((t - 0.5) / 1.9, 0, 1));
         p.neck({.tilt = -26 * v + 12 * wind}).head({.tilt = -14 * v + 8 * wind});
         p.tail({.sweep = 12 * v});
         crane(p, {.up = 10 * v, .left = 14 * v});
         fold(p, 1.4 * v - 0.8 * wind);
         moveFins(p, "arm", {.flap = 34 * wind + 14 * hold(t, 1.9, 2.2, 2.4, 2.95)}, 'L');
         moveFins(p, "arm", {.flap = -26 * wind + 14 * hold(t, 1.9, 2.2, 2.4, 2.95)}, 'R');
         row(p, t, {.much = 0.4 * (1 - hold(t, 0, 0.3, 2.4, 2.9)), .level = 5});
         undulate(p, t * 1.4, {.stride = strideOf(a), .much = 0.7 * v});
         p.jaw(9 * v).blink(0.5 * v);
       }, {.speed = 0.35})},
      {"Hunt", clip("Stalk a fish and take it", "fight", 6, false, [](APose& p, double t, double u, const ClipContext& a) {
         // the fish sees a small head far off, and not that there is a body to it. The neck comes on slowly, is drawn back when it is near, and goes out
         constexpr double hit = 3.44;
         const Shape& q = geo(p.skel);
         const double near = keys(t, {{0, 0}, {0.8, 0}, {2.4, 1}, {3, 1}}) * (1 - ramp(t, 3, 3.3)), cock = hold(t, 2.5, 3.2, 3.3, 3.42), s = hold(t, 3.3, hit, 3.6, 4.3), shake = hold(t, 3.65, 3.8, 4.25, 4.5), gulp = hold(t, 4.45, 4.8, 5.1, 5.8), g = max(0.5, q.f->row);
         float_(p, u, sin(PI * u) * (1 - hold(t, 2.4, 3, 3.6, 4)));
         const Vec3 mouth = v3(q.J(0, wide(q.skull.low, 0.1).y + 0.03, q.skull.low.back().z * 0.8));
         p.z += -0.1 * hold(t, 0, 0.9, 1.2, 2.6) - 0.09 * cock + 0.13 * hold(t, 3.3, hit, 3.9, 5.6);
         crane(p, {.up = -9 * near + 20 * cock + 30 * gulp, .left = 7 * near * wave(t * 0.35)});
         ess(p, 8 * near + 50 * cock - 8 * gulp, 12 * near * wave(t * 0.4 + 0.2) + 16 * cock);
         p.head({.up = 4 * near - 8 * cock + 16 * gulp, .left = 17 * shake * wave(t * 3.2), .tilt = 13 * shake * wave(t * 3.2 + 0.2)});
         p.neck({.left = 7 * shake * wave(t * 3.2 - 0.1)});
         p.up -= 3 * near - 2 * gulp;
         p.jaw(5 * cock + 48 * hold(t, 3.28, 3.4, 3.42, 3.48) + (t > hit && t < 5 ? 10 : 0) + 14 * hold(t, 4.4, 4.7, 4.9, 5.05));
         undulate(p, t * 1.6, {.stride = strideOf(a), .much = 0.35 + 0.8 * hold(t, 3.3, 3.5, 3.8, 4.3)});
         row(p, t * 0.7, {.much = 0.3 * hold(t, 0, 0.4, 2.3, 2.9) + 0.4 * hold(t, 4.3, 4.7, 5.3, 6), .level = 6});
         moveFins(p, "arm", {.flap = g * (30 * cock - 34 * s), .twist = -18 * s * g, .curl = 14 * s * g});
         // the fish: it hangs there, knows too late, and is where the mouth shuts
         if (t < hit + 0.01) {
           const double e = keys(t, {{0, 0}, {2.9, 0}, {3.3, 1}, {3.45, 1}});
           prey(p, mouth.clone().add(V(0.05 * wave(t * 0.4) * (1 - e), 0.012 * wave(t * 0.6) * (1 - e), lerp(0.2 + 0.02 * wave(t * 0.35), 0.13, e))), 26 * wave(t * 0.4 + 0.25) * (1 - e) + 9 * wave(t * 5) * hold(t, 2.6, 3, 3.2, 3.4), 6 * wave(t * 0.6 + 0.25), ramp(t, 0.1, 0.5));
         } else if (t < 5.02) {
           show(p, "Catch", 1 - ramp(t, 4.9, 5.02));
           p.turn("Catch", 0, -80 * ramp(t, 4.35, 4.8) + 14 * shake * wave(t * 6));
         }
         p.look(0, -4).blink(max(blinks(t, 0.7, 5.5), 0.35 * near, 0.7 * gulp));
       }, {.marks = {{"bite", 3.44}, {"swallow", 5}}})},
      {"Rest", clip("Rest on the bottom", "rest", 8, true, [](APose& p, double t, double u, const ClipContext&) {
         // (the ground is y = 0 here, as for `Beached`) belly down, flippers spread, the neck laid out in a bow and the chin on the sand; now and then it looks up
         const double b = wave(u * 2), up = hold(t, 3.4, 4.2, 5, 6);
         p.breathe(u * 2, 1.2);
         moveFin(p, "FlipperF", {.flap = 17 + 1.2 * b, .sweep = -12, .curl = -2});
         moveFin(p, "FlipperH", {.flap = 16 + 1.2 * b, .sweep = 6, .curl = -2});
         ess(p, 0, 26);
         laid(p, 1, 20);
         p.neck({.up = 13 * up}).head({.up = -3 * up, .left = -12 * up}).tail({.sweep = -26 + 4 * wave(u - 0.1)});
         bubbles(p, (t - 6.1) / 1.4);
         p.look(-16 * up).blink(max(1 - ramp(t, 3.2, 3.6) * (1 - ramp(t, 5.6, 6.2)), blinks(t, 4.6)));
       })},
  };
}

// ---- what it wears -----------------------------------------------------------------------------------------------------------------------------------
Mat4 put(const Mat4& m, double x, double y, double z, double rx = 0, double rz = 0) {
  Mat4 o = m.clone().multiply(Mat4().makeTranslation(x, y, z));
  if (rx) o.multiply(Mat4().makeRotationX(rx * D));
  if (rz) o.multiply(Mat4().makeRotationZ(rz * D));
  return o;
}
/** The middle line of the neck, from the chest to the head: a place of it, the way it goes there, and whether it is one to wind things round. */
struct NeckLine {
  Curve c;
  bool many = false;
  Vec3 way(double f) const { return c(min(1, f + 0.03)).sub(c(max(0, f - 0.03))).normalize(); }
};
NeckLine neckOf(const Kit& k) {
  const auto& r = k.skel.roles;
  const bool many = r.neck.size() > 3;
  List<Vec3> at;
  if (!many) at.push_back(v3(k.j(r.front.back())));
  for (const Str& b : r.neck) at.push_back(v3(k.j(b)));
  at.push_back(v3(k.j("Head")));
  return {curve(at), many};
}
/** A line wound round the neck from `f0` to `f1` of it, `off` from the skin, with the way out at every point. */
List<RingPoint> coil(Kit& k, double f0, double f1, double turns, double off, int n, double from = 0) {
  const NeckLine neck = neckOf(k);
  return filled(n + 1, [&](int i) {
    const double v = double(i) / n, f = lerp(f0, f1, v), a = (turns * v + from) * TAU;
    const Vec3 m = neck.c(f), d = neck.way(f), u = V(0, 1, 0).addScaledVector(d, -d.y).normalize(), x = Vec3().crossVectors(u, d), o = u.clone().multiplyScalar(cos(a)).addScaledVector(x, sin(a));
    Vec3 p = k.flesh.hit(m, o, 1, true).value_or(m.clone().addScaledVector(o, 0.03));
    return RingPoint{p.addScaledVector(o, off), o};
  });
}
/** An anchor in a frame (its ring up, `s` high): stock, shank, arms and flukes, of wire `r` thick. */
void anchorOf(Kit& k, std::string_view ch, const Mat4& m, double s, double r, const Skin& skin) {
  const auto w = [&](const List<V3>& pts, double f = 1, const WireOptions& o = {.cols = 7}) { wire(k, ch, m, mapped(pts, [&](const V3& p) { return V3{p[0] * s, p[1] * s, p[2] * s}; }), r * f, skin, o); };
  w({{0, 0.36, 0}, {0, 0, 0}, {0, -0.42, 0}});
  w({{-0.24, 0.24, 0}, {0, 0.24, 0}, {0.24, 0.24, 0}}, 0.85);
  w({{-0.36, -0.12, 0}, {-0.27, -0.34, 0}, {0, -0.45, 0}, {0.27, -0.34, 0}, {0.36, -0.12, 0}}, 1, {.n = 18, .cols = 7});
  for (int g : {1, -1}) {
    w({{0.36 * g, -0.12, 0}, {0.24 * g, -0.16, 0}}, 0.9);
    w({{0.36 * g, -0.12, 0}, {0.42 * g, -0.24, 0}}, 0.9);
  }
  w({{0, 0.36, 0}, {0.08, 0.44, 0}, {0, 0.52, 0}, {-0.08, 0.44, 0}}, 0.75, {.n = 14, .cols = 7, .closed = true});
}

void periscope(Kit& k) {
  const Kit::Crown a = k.crown();
  const Shape& q = geo(k.skel);
  const double r = clamp(a.r, 0.024, 0.075), y0 = a.dome * 0.7, hs = q.hs;
  const Skin sk = k.on(a.bone);
  const Mat4& m = a.m;
  const Vec3 e = v3(k.j("LeftEye"));
  // the band it is held by, behind the eyes and under the jaw, with its buckle on the left (measured from outside: the mouth is open in between)
  const List<RingPoint> b = k.strap("strap", {0, e.y - 0.02 * hs, e.z - q.skull.eyeR * hs * 1.55}, {0, 0.06, 1}, {.wide = r * 0.5, .thick = r * 0.1, .skin = k.skinAt, .lie = true, .shut = 0.17 * hs});
  const RingPoint& s = b[int(fx::round(double(b.size()) * 0.2))];
  buckle(k, "metal", s.p, s.n, V(0, 1, 0).addScaledVector(s.n, -s.n.y), r * 0.28, k.skinAt(s.p));
  round(k, "strap", put(m, 0, y0 - r * 0.18, 0), {{r * 0.78, 0}, {r * 0.82, r * 0.12}, {r * 0.7, r * 0.24}, {r * 0.2, r * 0.27}}, sk, {.cols = 22});
  // the tube in three draws, each with its collar
  const double h = r * 4.4;
  round(k, "brass", put(m, 0, y0, 0), {{r * 0.62, 0}, {r * 0.62, r * 0.16}, {r * 0.46, r * 0.26}, {r * 0.42, h * 0.38}, {r * 0.5, h * 0.385}, {r * 0.5, h * 0.43}, {r * 0.34, h * 0.44}, {r * 0.34, h * 0.7}, {r * 0.42, h * 0.705}, {r * 0.42, h * 0.745}, {r * 0.27, h * 0.75}, {r * 0.27, h}}, sk, {.cols = 20});
  for (const V2& c : {V2{0.3, 0.44}, V2{0.62, 0.36}}) round(k, "dark", put(m, 0, y0 + h * c[0], 0), {{r * c[1], 0}, {r * (c[1] + 0.03), r * 0.03}, {r * c[1], r * 0.06}}, sk, {.cols = 18});
  // the head of it: an elbow, a hood over the glass, a hinge on top
  const Mat4 top = put(m, 0, y0 + h, 0), n = put(top, 0, r * 0.3, 0, 90);
  k.bead("brass", V(0, r * 0.26, 0).applyMatrix4(top), r * 0.46, sk, {.rows = 9, .cols = 16});
  round(k, "brass", n, {{r * 0.4, -r * 0.1}, {r * 0.42, r * 0.5}, {r * 0.56, r * 0.56}, {r * 0.62, r * 1.02}, {r * 0.55, r * 1.04}, {r * 0.46, r * 0.72}, {0, r * 0.7}}, sk, {.cols = 22, .warp = [&](Vec3& p) { if (p.y > r * 0.9 && p.z < 0) p.y += r * 0.22; }});
  round(k, "glow", n, {{r * 0.45, r * 0.72}, {r * 0.3, r * 0.76}, {0, r * 0.78}}, sk, {.cols = 18});
  round(k, "glass", n, {{r * 0.5, r * 0.78}, {r * 0.4, r * 0.9}, {r * 0.2, r * 0.97}, {0, r * 0.99}}, sk, {.cols = 18});
  round(k, "dark", put(top, 0, r * 0.62, 0), {{r * 0.2, 0}, {r * 0.2, r * 0.12}, {r * 0.1, r * 0.17}, {0, r * 0.18}}, sk, {.cols = 12});
  // two grips to turn it by, a wheel for the focus
  for (int g : {1, -1}) {
    wire(k, "dark", m, {{g * r * 0.3, y0 + h * 0.2, 0}, {g * r * 0.78, y0 + h * 0.2, 0}, {g * r * 0.98, y0 + h * 0.17, 0}}, r * 0.085, sk, {.cols = 7});
    wire(k, "grip", m, {{g * r * 0.95, y0 + h * 0.185, 0}, {g * r * 1.12, y0 + h * 0.1, 0}, {g * r * 1.16, y0 + h * 0.01, 0}}, [&](double f) { return Girth(r * (0.13 + 0.03 * sin(f * 22))); }, sk, {.n = 22, .cols = 9});
  }
  round(k, "dark", put(m, 0, y0 + h * 0.53, r * 0.33, 90), {{r * 0.08, 0}, {r * 0.08, r * 0.14}, {r * 0.24, r * 0.16}, {r * 0.25, r * 0.27}, {r * 0.1, r * 0.3}, {0, r * 0.3}}, sk, {.cols = 14});
}
void captain(Kit& k) {
  const Kit::Crown a = k.crown();
  const double r = clamp(a.r * 1.06, 0.022, 0.11);
  const Skin sk = k.on(a.bone);
  const Mat4 m = put(a.m, 0, -r * 0.06, 0);
  k.cap(a.at, r, a.up);
  round(k, "band", m, {{r * 0.98, -r * 0.05}, {r * 1.05, 0}, {r * 1.06, r * 0.42}, {r * 1.0, r * 0.45}}, sk, {.cols = 30});
  // the top: out over the band, a seam round its edge, higher in front than behind
  const auto lift = [&](Vec3& p) { p.y += (p.y > r * 0.44 ? 1 : 0) * r * (0.16 * (p.z / r) + 0.1 * max(0, p.z / r)) - 0.03 * (p.x * p.x) / (r * r) * r * (p.y > r * 0.6 ? 1 : 0); };
  round(k, "white", m, {{r * 1.03, r * 0.42}, {r * 1.18, r * 0.58}, {r * 1.42, r * 0.8}, {r * 1.47, r * 0.88}, {r * 1.42, r * 0.95}, {r * 1.0, r * 1.04}, {r * 0.5, r * 1.06}, {0, r * 1.05}}, sk, {.cols = 34, .warp = lift});
  wire(k, "piping", m, filled(24, [&](int i) { const double q = (i / 24.0) * TAU; Vec3 p = V(cos(q) * r * 1.475, r * 0.88, sin(q) * r * 1.475); lift(p); return p.toArray(); }), r * 0.035, sk, {.n = 48, .cols = 6, .closed = true});
  // the peak, down over the brow and thick at its edge
  constexpr int M = 22;
  const auto at = [&](double f, double v, double y = 0) { const double q = lerp(-54, 54, f) * D, c = cos((f - 0.5) * PI), o = 1.03 + v * 0.62 * pow(c, 0.55); return V3{sin(q) * r * lerp(1.03, 1.08, v), r * (0.1 - v * 0.26 * c) + y, cos(q) * r * o}; };
  // (it lies on a brow that is in its way)
  const auto clear = [&](const V3& q) { Vec3 p = v3(q).applyMatrix4(m); for (int i = 0; i < 9 && k.flesh.at(p.x, p.y, p.z) < r * 0.05; i++) p.addScaledVector(a.up, r * 0.03); return p; };
  for (int g : {1, -1}) {
    Floats A(4 * (M + 1) * 3), H(A.size());
    for (int i = 0; i < 4; i++) for (int j = 0; j <= M; j++) {
      const int c = (i * (M + 1) + j) * 3;
      clear(at(double(j) / M, i / 3.0, g * r * 0.025)).toArray(A, c);
      V(0, g, 0).toArray(H, c);
    }
    addGrid(k.sink("peak"), 4, M + 1, A, [&](int, int) -> const Skin& { return sk; }, {.hint = &H});
  }
  wire(k, "peak", std::nullopt, filled(13, [&](int i) { return clear(at(i / 12.0, 1)).toArray(); }), r * 0.05, sk, {.n = 30, .cols = 7});
  // braid along it from button to button, and the badge
  for (double o : {0.0, 0.075}) wire(k, "gold", m, filled(11, [&](int i) { const double q = lerp(-70, 70, i / 10.0) * D; return V3{sin(q) * r * 1.09, r * (0.07 + o), cos(q) * r * 1.09}; }), [&](double f) { return Girth(r * (0.036 + 0.01 * sin(f * 70))); }, sk, {.n = 44, .cols = 6});
  for (int g : {1, -1}) k.bead("gold", V(sin(72 * D) * r * 1.09 * g, r * 0.11, cos(72 * D) * r * 1.09).applyMatrix4(m), r * 0.1, sk, {.rows = 6, .cols = 10});
  const Mat4 badge = put(m, 0, r * 0.84, r * 1.225, 42);
  anchorOf(k, "gold", badge, r * 0.46, r * 0.036, sk);
  wire(k, "gold", badge, filled(12, [&](int i) { const double q = (i / 12.0) * TAU; return V3{cos(q) * r * 0.29, sin(q) * r * 0.31, -r * 0.01}; }), r * 0.026, sk, {.n = 28, .cols = 6, .closed = true});
}
void buoys(Kit& k) {
  const NeckLine neck = neckOf(k);
  const bool many = neck.many;
  const Anchor a = k.collar();
  const double r = clamp(a.r, 0.026, 0.085), R = r * (many ? 0.5 : 0.34), turns = many ? 2.6 : 1.12;
  const List<RingPoint> line = many ? coil(k, 0.14, 0.8, turns, r * 0.12, 96, 0.25) : coil(k, 0.42, 0.62, turns, r * 0.1, 54, 0.44);
  const auto& sk = k.neckAt;
  rope(k, "rope", line, r * 0.13, [&](const Vec3& p, double) { return sk(p); });
  const int n = many ? 11 : 8, last = int(line.size()) - 1;
  for (int i = 0; i < n; i++) {
    const int j = int(fx::round(((i + 0.5) / n) * last));
    const RingPoint& q = line[j];
    const Vec3 t = line[min(last, j + 1)].p.clone().sub(line[max(0, j - 1)].p).normalize(), c = q.p.clone().addScaledVector(q.n, R * 0.55);
    const Mat4 m = stand(c, t, q.n, R * (0.9 + 0.2 * ((i * 5) % 3) / 2));
    const Skin s = sk(q.p);
    // a float: a barrel with a band round it, the rope through its middle
    round(k, i % 2 ? "white" : "buoy", m, {{0, -1.04}, {0.24, -1.05}, {0.3, -0.96}, {0.72, -0.72}, {0.98, -0.26}, {0.98, 0.26}, {0.72, 0.72}, {0.3, 0.96}, {0.24, 1.05}, {0, 1.04}}, s, {.cols = 18});
    round(k, i % 2 ? "buoy" : "white", m, {{0.97, -0.24}, {1.03, -0.2}, {1.03, 0.2}, {0.97, 0.24}}, s, {.cols = 18});
    for (int g : {1, -1}) round(k, "dark", m, {{0.16, g * 1.0 - 0.05}, {0.24, g * 1.0}, {0.16, g * 1.0 + 0.1}}, s, {.cols = 10});
  }
  // knots at its two ends, and the bell
  for (const RingPoint& e : {line[0], line[last]}) k.bead("rope", e.p, r * 0.24, sk(e.p), {.rows = 6, .cols = 9});
  const double f = many ? 0.2 : 0.52;
  const Vec3 d = neck.way(f), dn = V(0, -1, 0).addScaledVector(d, d.y).normalize();
  Vec3 low = k.flesh.hit(neck.c(f), dn, 1, true).value_or(neck.c(f));
  low.addScaledVector(dn, r * 0.1);
  const Skin s = sk(low);
  const Mat4 b = stand(low.clone().addScaledVector(dn, r * 0.95), dn.clone().negate(), d, r * 0.62);
  wire(k, "rope", std::nullopt, {{low.x, low.y, low.z}, {low.x + dn.x * r * 0.2, low.y + dn.y * r * 0.2, low.z + dn.z * r * 0.2}, {low.x + dn.x * r * 0.42, low.y + dn.y * r * 0.42, low.z + dn.z * r * 0.42}}, r * 0.07, s);
  round(k, "metal", b, {{0.6, -0.72}, {0.98, -0.78}, {1.0, -0.64}, {0.8, -0.4}, {0.62, 0.2}, {0.5, 0.56}, {0.2, 0.76}, {0, 0.78}}, s, {.cols = 20});
  wire(k, "metal", b, {{-0.18, 0.7, 0}, {-0.16, 0.98, 0}, {0.16, 0.98, 0}, {0.18, 0.7, 0}}, 0.07 * r * 0.62, s, {.cols = 6});
  k.bead("dark", V(0, -0.78, 0).applyMatrix4(b), r * 0.16, s, {.rows = 6, .cols = 9});
}
void tartan(Kit& k) {
  const NeckLine neck = neckOf(k);
  const bool many = neck.many;
  const Anchor a = k.collar();
  const double r = clamp(a.r, 0.028, 0.1), wide = r * (many ? 1.35 : 0.72), t = r * (many ? 0.22 : 0.15), z1 = many ? 1 : 0.6;
  const List<V3> at = many ? List<V3>{{0.3, 0.26, 0.1}, {0.4, -0.2, -0.14}, {0.5, 0.16, 0.16}} : List<V3>{{0.38, 0.12, 0.08}, {0.56, -0.1, -0.08}};
  const auto& sk = k.neckAt;
  // each turn lies a little askew, and on the one before it
  List<RingPoint> o;
  for (int i = 0; i < int(at.size()); i++) {
    const auto [f, u, l] = at[i];
    const Vec3 z = neck.way(f).add(V(l, u, 0)).normalize();
    const List<RingPoint> on = k.strap("wool", neck.c(f), z, {.wide = wide * (1 - 0.08 * i), .thick = t, .off = r * (0.03 + 0.07 * (i % 2)), .cols = 34, .round = true, .skin = sk, .lie = true});
    for (double g : {-0.62, 0.62}) k.cord("line", mapped(listOf<RingPoint>(on, on[0]), [&](const RingPoint& q) { return Vec3(q.p.clone().addScaledVector(z, g * wide * 0.5).addScaledVector(q.n, -t * 0.14)); }), r * 0.028, SkinAt(sk), {.cols = 5});
    if (!i) o = on;
  }
  // the knot low on its left, two ends that trail behind it in the water, and their fringe
  const RingPoint& kn = o[int(fx::round(double(o.size()) * 0.36))];
  const Skin s = sk(kn.p);
  const Vec3 d = neck.way(at[0][0]);
  const Mat4 m = stand(kn.p.clone().addScaledVector(kn.n, t * 0.3), kn.n, d, r);
  k.bead("wool", V(0, 0.12, 0).applyMatrix4(m), {r * 0.34, r * 0.24, r * 0.4}, s, {.rows = 8, .cols = 12});
  for (int g : {1, -1}) {
    const double len = g > 0 ? 3.3 : 2.5, w = r * (many ? 0.46 : 0.32);
    const Vec3 side = kn.n.clone().add(V(0.25, -0.5 - 0.25 * g, 0)).normalize(), up = side.clone().addScaledVector(V(0, 1, 0), 0.15).normalize();
    const Curve cv = curve(mapped(Doubles{0, 0.18, 0.42, 0.7, 1}, [&](double v) { return Vec3(kn.p.clone().addScaledVector(side, r * (0.25 + 0.75 * sqrt(v)) * (1 + 0.1 * g)).addScaledVector(d, -r * len * v).add(V(0, r * (0.16 * sin(v * 6 + g) - 0.35 * v), 0))); }));
    constexpr int n = 22;
    const List<Vec3> pts = filled(n + 1, [&](int i) { return cv(double(i) / n); });
    sweep(k.sink("wool"), pts, [&](double f) { return Girth(r * 0.05, w * (0.55 + 0.45 * smoothstep(0, 0.25, f))); }, s, {.cols = 10, .caps = true, .up = up});
    const Vec3 &e = pts[n], q = e.clone().sub(pts[n - 1]).normalize(), x = Vec3().crossVectors(up, q).normalize();
    for (int i = 0; i < 7; i++) {
      const double u = lerp(-0.86, 0.86, i / 6.0) * w;
      const Vec3 b = e.clone().addScaledVector(x, u).addScaledVector(q, -r * 0.03);
      k.cord("fringe", {b, b.clone().addScaledVector(q, r * 0.18).addScaledVector(up, r * 0.03 * (i % 2 ? 1 : -1)), b.clone().addScaledVector(q, r * 0.4).addScaledVector(x, u * 0.12)}, Girth(r * 0.045, r * 0.045), SkinAt(s), {.cols = 5});
    }
    for (double h : {0.88, 0.94}) { const Vec3 b = cv(h); k.cord("line", filled(3, [&](int i) { return Vec3(b.clone().addScaledVector(x, (i - 1) * w * 0.98).addScaledVector(up, r * 0.055)); }), r * 0.022, SkinAt(s), {.cols = 5}); }
  }
  // a big pin through it, as they have for kilts
  const RingPoint& p = o[int(fx::round(double(o.size()) * 0.13))];
  const Skin ps = sk(p.p);
  const Mat4 pm = stand(p.p.clone().addScaledVector(p.n, r * 0.02), p.n, d, r * z1);
  wire(k, "pin", pm, {{-0.36, 0.03, 0.1}, {0.3, 0.05, 0.1}, {0.42, 0.05, 0}, {0.3, 0.05, -0.1}, {-0.36, 0.03, -0.1}}, r * z1 * 0.036, ps, {.n = 26, .cols = 6});
  round(k, "pin", put(pm, -0.36, 0, 0), {{0.17, -0.02}, {0.17, 0.06}, {0.12, 0.09}, {0.1, 0.06}}, ps, {.cols = 14});
  k.bead("stone", V(-0.36, 0.07, 0).applyMatrix4(pm), {r * z1 * 0.1, r * z1 * 0.06, r * z1 * 0.1}, ps, {.rows = 5, .cols = 9});
}
void swimring(Kit& k) {
  const Anchor g = k.need("girth");
  const double R = g.r * 0.3;
  const auto& sk = k.trunkAt;
  constexpr int n = 44;
  const List<RingPoint> body = k.ring(g.at, {0, 0, 1}, n, R * 0.66);
  const double hi = body[0].p.y, lo = body[n / 2].p.y;
  double wd = -INF;
  for (const RingPoint& q : body) wd = max(wd, q.p.x);
  wd *= 1.02;
  // (an even oval round the body, whatever stands up from its back)
  const List<RingPoint> o = filled(int(body.size()), [&](int i) { const double q = (double(i) / n) * TAU, c = cos(q), s = sin(q); return RingPoint{V(s * wd, (hi + lo) / 2 + (c * (hi - lo)) / 2, g.at.z), V(s * (hi - lo) / 2, c * wd, 0).normalize()}; });
  const List<RingPoint> shut = listOf<RingPoint>(o, o[0]);
  // (blown up, so it is tight on the body and round everywhere else)
  k.cord("rubber", mapped(shut, [](const RingPoint& q) { return q.p; }), [&](double f) { return Girth(R * (1 + 0.012 * sin(f * TAU * 22))); }, SkinAt(sk), {.cols = 16, .per = 1});
  for (double a : {90.0, -90.0}) k.cord("seam", mapped(shut, [&](const RingPoint& q) { return Vec3(q.p.clone().add(V(0, 0, sin(a * D) * R))); }), R * 0.035 * 1.6, SkinAt(sk), {.cols = 5});
  for (int i = 1; i < 13; i++) {
    const RingPoint& q = o[int(fx::round(((i + 0.5) / 14) * n)) % n];
    const double v = i % 2 ? 0.55 : -0.55;
    const Vec3 u = q.n.clone().multiplyScalar(cos(v)).add(V(0, 0, sin(v))), at = q.p.clone().addScaledVector(u, R * 0.99);
    k.bead("dots", at, {R * 0.24, R * 0.24, R * 0.24}, sk(q.p), {.rows = 6, .cols = 12, .warp = [&](Vec3& p) { const double h = p.clone().sub(at).dot(u); p.addScaledVector(u, -h * 0.86); }});
  }
  // the duck: a neck that grows out of the ring, a head too big for it, and a tail behind
  const Skin s = sk(o[0].p);
  const Mat4 m = stand(o[0].p.clone().add(V(0, R * 0.6, 0)), Y, Z, R), M = put(m, 0, -0.45, -0.1).multiply(Mat4().makeScale(1.3, 1.3, 1.3));
  const double S = R * 1.3;
  const auto on = [](const Mat4& m, const List<V3>& pts) { return mapped(pts, [&](const V3& p) { return Vec3(v3(p).applyMatrix4(m)); }); };
  k.cord("rubber", on(M, {{0, -0.5, 0.15}, {0, 0.5, 0.42}, {0, 1.25, 0.4}, {0, 1.8, 0.5}}), [&](double f) { return Girth(S * lerp(0.92, 0.56, smoothstep(0, 0.6, f))); }, SkinAt(s), {.cols = 16});
  k.bead("rubber", V(0, 2.15, 0.62).applyMatrix4(M), {S * 0.92, S * 0.86, S * 0.96}, s, {.rows = 14, .cols = 20});
  wire(k, "seam", M, filled(12, [](int i) { const double q = (i / 11.0 - 0.02) * PI * 1.35 - 0.5; return V3{0, 2.15 + sin(q) * 0.87, 0.62 + cos(q) * 0.97}; }), S * 0.045, s, {.n = 30, .cols = 5});
  for (const V3& e : {V3{2.12, 0.17, 0.78}, V3{1.95, 0.12, 0.62}}) k.bead("bill", V(0, e[0], 1.62).applyMatrix4(M), {S * 0.5, S * e[1], S * e[2]}, s, {.rows = 8, .cols = 16, .warp = [&](Vec3& p) { p.y += 0.12 * max(0, p.z - M.elements[14] - 1.7 * S); }});
  for (int e : {1, -1}) {
    k.bead("white", V(0.52 * e, 2.42, 1.16).applyMatrix4(M), {S * 0.24, S * 0.32, S * 0.2}, s, {.rows = 8, .cols = 12});
    k.bead("black", V(0.57 * e, 2.42, 1.31).applyMatrix4(M), {S * 0.12, S * 0.19, S * 0.09}, s, {.rows = 6, .cols = 10});
  }
  k.cord("rubber", on(m, {{0, -0.1, -0.5}, {0, 0.35, -1.05}, {0, 0.9, -1.45}}), [&](double f) { return Girth(R * lerp(0.42, 0.12, f), R * lerp(0.62, 0.2, f)); }, SkinAt(s), {.cols = 12});
  // the valve, with its stopper on a string
  const RingPoint& v = o[int(fx::round(n * 0.3))];
  const Mat4 vm = stand(v.p.clone().addScaledVector(v.n, R * 0.92), v.n, Z, R);
  const Skin vs = sk(v.p);
  round(k, "white", vm, {{0.22, 0}, {0.2, 0.08}, {0.1, 0.11}, {0.09, 0.34}, {0.13, 0.36}, {0.13, 0.42}, {0, 0.44}}, vs, {.cols = 12});
  wire(k, "white", vm, {{0.12, 0.38, 0}, {0.34, 0.42, 0.1}, {0.3, 0.12, 0.22}}, R * 0.03, vs, {.cols = 5});
}
void bench(Kit& k) {
  const Anchor a = k.need("saddle");
  const Shape& g = geo(k.skel);
  const bool fin = g.kind == "dolphin";
  const double u = clamp(a.r, 0.05, 0.2) * (fin ? 0.8 : 1), z0 = a.at.z + (fin ? u * 1.12 : 0), hump = k.opt("back") == "humps" ? 0.18 : 0.05;
  const Skin sk = k.on(a.bone);
  const auto mid = [&](double z) { return V(0, g.h.at(z).y, z); };
  // (ahead of a fin on the back)
  const Vec3 seat = fin ? k.flesh.hit(mid(z0), V(0, 1, 0), 2, true).value_or(a.at) : a.at;
  const Mat4 m = stand(seat.clone().add(V(0, u * hump, 0)), Y, Z, u);
  const auto B = [&](const char* ch, double x, double y, double z, const V3& s, double rx = 0) { box(k.sink(ch), put(m, x, y, z, rx), s, sk); };
  // held by two straps, a blanket under it
  for (double e : {0.52, -0.52}) {
    const List<RingPoint> o = k.strap("strap", mid(z0 + e * u), {0, 0, 1}, {.wide = u * 0.17, .thick = u * 0.04, .skin = k.trunkAt});
    const RingPoint& b = o[int(fx::round(double(o.size()) * 0.2))];
    buckle(k, "metal", b.p, b.n, V(0, 1, 0).addScaledVector(b.n, -b.n.y), u * 0.1, k.trunkAt(b.p));
  }
  k.cover("pad", mapped(Doubles{-0.78, -0.4, 0, 0.4, 0.78}, [&](double e) { return mid(z0 + e * u); }), {.reach = u * 0.95, .off = u * 0.02, .thick = u * 0.05, .hem = "red"});
  // the frame: two sides of bent iron, down to the blanket
  constexpr double deck = 0.62;
  for (int s : {1, -1}) {
    const auto foot = [&](double z) {
      Vec3 p = k.flesh.hit(mid(z0 + z * u), V(0.62 * s, 0.72, 0), 2, true).value_or(V(0.7 * s * u, seat.y, z0 + z * u));
      p.applyMatrix4(m.clone().invert());
      return V3{p.x, p.y + 0.06, p.z};
    };
    const V3 f = foot(0.44), b = foot(-0.44);
    wire(k, "iron", m, {f, {0.82 * s, deck * 0.5, 0.5}, {0.84 * s, deck, 0.42}, {0.84 * s, deck + 0.34, 0.4}, {0.84 * s, deck + 0.38, 0.05}, {0.84 * s, deck + 0.34, -0.34}}, u * 0.045, sk, {.n = 26, .cols = 7});
    wire(k, "iron", m, {b, {0.82 * s, deck * 0.5, -0.46}, {0.84 * s, deck, -0.36}, {0.84 * s, deck + 0.4, -0.44}, {0.84 * s, deck + 0.98, -0.58}}, u * 0.045, sk, {.n = 26, .cols = 7});
    wire(k, "iron", m, {{0.84 * s, deck - 0.02, 0.42}, {0.84 * s, deck - 0.05, 0}, {0.84 * s, deck - 0.02, -0.38}}, u * 0.04, sk, {.cols = 6});
    for (const V3& q : {f, b}) k.bead("iron", v3(q).applyMatrix4(m), {u * 0.1, u * 0.04, u * 0.1}, sk, {.rows = 5, .cols = 10});
  }
  static constexpr double slats[] = {0.33, 0.12, -0.09, -0.3}, rails[] = {0.42, 0.64, 0.86};
  for (double z : slats) B("wood", 0, deck + 0.03, z, {1.86, 0.06, 0.17});
  for (double y : rails) B("wood", 0, deck + y, -0.43 - (y - 0.4) * 0.3, {1.86, 0.17, 0.055}, -14);
  for (int s : {1, -1}) {
    for (double z : slats) k.bead("metal", V(0.84 * s, deck + 0.065, z).applyMatrix4(m), u * 0.026, sk, {.rows = 4, .cols = 7});
    for (double y : rails) k.bead("metal", V(0.84 * s, deck + y, -0.395 - (y - 0.4) * 0.3).applyMatrix4(m), u * 0.026, sk, {.rows = 4, .cols = 7});
  }
  // the parasol: eight gores red and white, a frill that hangs from its edge, a knob
  constexpr double ph = 2.55, pz = -0.62;
  wire(k, "wood", m, {{0, deck - 0.1, pz + 0.08}, {0, 1.6, pz + 0.03}, {0, ph + 0.1, pz}}, u * 0.045, sk, {.cols = 9});
  const auto dome = [&](double v, double w, double y = 0) {
    const double rr = 1.36 * sin(v * 1.18) / sin(1.18), gore = sin(PI * mod(mod(w * 8, 1) + 1, 1)), sag = 1 - 0.055 * v * v * gore;
    return V3{cos(w * TAU) * rr * sag, ph - 0.62 * (1 - cos(v * 1.18)) / (1 - cos(1.18)) + y - 0.02 * v * gore, pz + sin(w * TAU) * rr * sag};
  };
  constexpr int rows = 7, cn = 6;
  for (int i = 0; i < 8; i++) for (int e : {1, -1}) {
    Floats P((rows + 2) * (cn + 1) * 3), H(P.size());
    for (int v = 0; v <= rows + 1; v++) for (int j = 0; j <= cn; j++) {
      const double f = double(j) / cn, w = (i + clamp(f, 0.0005, 0.9995)) / 8;
      const V3 q = v <= rows ? dome(double(v) / rows, w, e * 0.008) : dome(1, w, -0.2 + 0.06 * abs(2 * f - 1) + e * 0.008);
      const int c = (v * (cn + 1) + j) * 3;
      v3(q).applyMatrix4(m).toArray(P, c);
      V(cos(w * TAU) * 0.6 * e, (v > rows ? 0 : 1) * e, sin(w * TAU) * 0.6 * e).toArray(H, c);
    }
    addGrid(k.sink(i % 2 ? "white" : "red"), rows + 2, cn + 1, P, [&](int, int) -> const Skin& { return sk; }, {.hint = &H});
  }
  for (int i = 0; i < 8; i++) wire(k, "iron", m, mapped(Doubles{0.05, 0.4, 0.75, 1}, [&](double v) { return dome(v, i / 8.0, -0.03); }), u * 0.018, sk, {.cols = 5});
  round(k, "metal", put(m, 0, ph, pz), {{0.09, 0}, {0.09, 0.05}, {0.04, 0.09}, {0.08, 0.16}, {0.07, 0.24}, {0, 0.28}}, sk, {.cols = 12});
}
void screw(Kit& k) {
  const Str& kind = geo(k.skel).kind;
  const Kit::TailAt t = k.tail(kind == "dolphin" ? 0.5 : kind == "shell" ? 0.42 : 0.4);
  const Vec3& d = t.d;
  const Skin& sk = t.skin;
  const auto skin = [&](const Vec3&) { return sk; };
  const double r = clamp(t.r, 0.012, 0.09), R = max(r * 2.5, 0.075), thick = r * 0.34;
  const List<RingPoint> o = k.ring(t.p, d, 24, 0, true, t.ring());
  // the hub: two bands, a bronze sleeve between them that follows the tail
  for (int g : {-1, 1}) k.strap("strap", t.p.clone().addScaledVector(d, g * r * 0.85), d, {.wide = r * 0.42, .thick = r * 0.12, .skin = skin, .of = t.of, .tube = t.tube});
  k.strap("bronze", t.p, d, {.wide = r * 1.25, .thick = thick, .cols = 30, .round = true, .skin = skin, .of = t.of, .tube = t.tube});
  const auto far = [&](double a) { const double n = double(o.size()); return o[int(mod(fx::round((a / TAU) * n + n), n))].p.clone().sub(t.p).length() + thick * 0.7; };
  const Vec3 up = V(0, 1, 0).addScaledVector(d, -d.y).normalize(), x = Vec3().crossVectors(up, d);
  const auto round_ = [&](double a) { return Vec3(up.clone().multiplyScalar(cos(a)).addScaledVector(x, sin(a))); };
  for (int i = 0; i < 4; i++) {
    // a blade: narrow at the hub, broad and round outside, turned across the way it goes; the mirror's hand is all one
    const double a = (i / 4.0) * TAU + TAU / 8, r0 = far(a);
    const Vec3 out = round_(a), across = Vec3().crossVectors(out, d).normalize();
    constexpr int rows = 9, cols = 8;
    for (int g : {1, -1}) {
      Floats P((rows + 1) * (cols + 1) * 3), H(P.size());
      for (int v = 0; v <= rows; v++) for (int j = 0; j <= cols; j++) {
        const double f = double(v) / rows, w = R * 0.44 * pow(sin(PI * lerp(0.13, 0.985, f)), 0.6) * (0.55 + 0.6 * f), turn = lerp(58, 26, f) * D, y = (double(j) / cols) * 2 - 1, th = R * 0.045 * (1 - 0.6 * f) * sqrt(max(0, 1 - y * y));
        const Vec3 c = across.clone().multiplyScalar(cos(turn)).addScaledVector(d, sin(turn)), nn = across.clone().multiplyScalar(-sin(turn)).addScaledVector(d, cos(turn));
        const int e = (v * (cols + 1) + j) * 3;
        t.p.clone().addScaledVector(out, lerp(r0 * 0.9, R, f)).addScaledVector(c, (y + 0.22 * f) * w).addScaledVector(nn, g * th + 0.12 * w * y * y).toArray(P, e);
        V(nn.x * g, nn.y * g, nn.z * g).toArray(H, e);
      }
      addGrid(k.sink("bronze"), rows + 1, cols + 1, P, [&](int, int) -> const Skin& { return sk; }, {.hint = &H});
    }
  }
  // the guard round it, red and white, on four stays
  const double G = R * 1.13;
  const auto m = [&](double a, double h = 0) { return Vec3(t.p.clone().addScaledVector(up, cos(a) * G).addScaledVector(x, sin(a) * G).addScaledVector(d, h)); };
  for (int i = 0; i < 8; i++) k.cord(i % 2 ? "white" : "red", filled(6, [&](int j) { return m(((i + j / 5.0) / 8) * TAU); }), Girth(R * 0.075, R * 0.15), SkinAt(sk), {.cols = 10, .up = d});
  for (int i = 0; i < 4; i++) {
    const double a = (i / 4.0) * TAU;
    const Vec3 s = t.p.clone().addScaledVector(d, -r * 0.85).addScaledVector(round_(a), far(a) * 0.95), rim = m(a, -R * 0.06);
    k.cord("iron", {s, s.clone().lerp(rim, 0.5).addScaledVector(d, -R * 0.05), rim}, R * 0.035, SkinAt(sk), {.cols = 6});
    k.bead("iron", m(a, -R * 0.12), R * 0.06, sk, {.rows = 5, .cols = 8});
  }
}

List<WearDef> wardrobe() {
  return {
      {.id = "plesiosaur-periscope", .label = "Periscope", .about = "For looking out of the water without anybody knowing. The neck does the same, but people do notice the neck.", .slot = "head",
       .channels = {{"brass", {.kind = "metal", .color = "#d6a03a"}}, {"dark", {.kind = "metal", .color = "#7a5524"}}, {"grip", {.kind = "rubber", .color = "#35302e"}}, {"strap", {.kind = "leather", .color = "#6b3f28"}}, {"metal", {.kind = "metal", .color = "#c3c8cc"}}, {"glass", {.kind = "glass", .color = "#9fe0ee", .opacity = 0.75}}, {"glow", {.kind = "eye", .color = "#17384a"}}},
       .build = periscope},
      {.id = "plesiosaur-captain", .label = "Captain's hat", .about = "White top, gold braid, a badge. It has gone down with eleven ships and come up again every time.", .slot = "head",
       .channels = {{"white", {.kind = "cloth", .color = "#f7f4ea"}}, {"band", {.kind = "cloth", .color = "#1f2b4d"}}, {"peak", {.kind = "leather", .color = "#17181d"}}, {"gold", {.kind = "metal", .color = "#e6b23e"}}, {"piping", {.kind = "cloth", .color = "#c9c6bb"}}},
       .build = captain},
      {.id = "plesiosaur-buoys", .label = "String of buoys", .about = "It swam through somebody's net, and kept the best of it. The little bell rings when it nods.", .slot = "neck",
       .channels = {{"rope", {.kind = "straw", .color = "#d9c08a"}}, {"buoy", {.kind = "plastic", .color = "#e8582c"}}, {"white", {.kind = "plastic", .color = "#f6f2e6"}}, {"metal", {.kind = "metal", .color = "#c9a13b"}}, {"dark", {.kind = "rubber", .color = "#2b2a2c"}}},
       .build = buoys},
      {.id = "plesiosaur-tartan", .label = "Tartan scarf", .about = "Four yards of it, and it only goes round three times. The clan it belongs to says it does not exist.", .slot = "neck",
       .channels = {{"wool", {.kind = "check", .color = "#b3262e"}}, {"fringe", {.kind = "knit", .color = "#e8c04a"}}, {"line", {.kind = "cloth", .color = "#1f5a3c"}}, {"pin", {.kind = "metal", .color = "#cfd4d6"}}, {"stone", {.kind = "glow", .color = "#8f6bd6"}}},
       .build = tartan},
      {.id = "plesiosaur-swimring", .label = "Swimming ring", .about = "With a duck's head. A present from an aunt who worries.", .slot = "body",
       .channels = {{"rubber", {.kind = "plastic", .color = "#ffc928"}}, {"seam", {.kind = "rubber", .color = "#c9780f", .ink = false}}, {"bill", {.kind = "plastic", .color = "#f0672a"}}, {"white", {.kind = "plastic", .color = "#fdfaf0"}}, {"black", {.kind = "eye", .color = "#141414"}}, {"dots", {.kind = "plastic", .color = "#fff3c4", .ink = false}}},
       .build = swimring},
      {.id = "plesiosaur-bench", .label = "Bench with a parasol", .about = "Two seats, one parasol. Round the lake at two and at four; what happens in between is not in the leaflet.", .slot = "back",
       .channels = {{"wood", {.kind = "leather", .color = "#c98a4b"}}, {"iron", {.kind = "metal", .color = "#3f474d"}}, {"red", {.kind = "cloth", .color = "#d8402f"}}, {"white", {.kind = "cloth", .color = "#fbf5e6"}}, {"strap", {.kind = "leather", .color = "#5a3826"}}, {"metal", {.kind = "metal", .color = "#d9b04c"}}, {"pad", {.kind = "knit", .color = "#3a7ca0"}}},
       .build = bench},
      {.id = "plesiosaur-screw", .label = "Ship's screw", .about = "Bronze, four blades, off a tugboat. It does not turn, but nobody behind it knows that.", .slot = "tail",
       .channels = {{"bronze", {.kind = "metal", .color = "#cf8d3c"}}, {"iron", {.kind = "metal", .color = "#4b545a"}}, {"red", {.kind = "plastic", .color = "#cc3a2c"}}, {"white", {.kind = "plastic", .color = "#f7f2e4"}}, {"strap", {.kind = "leather", .color = "#4a3a30"}}},
       .build = screw},
  };
}

// ---- the species ----------------------------------------------------------------------------------------------------------------------------------------------------------------
SpeciesDef plesiosaur() {
  return {
    .id = ID,
    .label = "Sea reptile",
    .about = "Its forebears crawled out of the sea, looked about, and went back in. Four flippers that row in turns, and whatever neck the family has.",
    .group = "old",
    .plan = "swimmer",
    .scale = 4,
    .sliders = {
        {"bulk", {.label = "Build", .min = 0.75, .max = 1.35}},
        {"neck", {.label = "Neck length", .min = 0.5, .max = 1.5}},
        {"rise", {.label = "Neck held up", .min = 0, .max = 2}},
        {"nape", {.label = "Neck thickness", .min = 0.75, .max = 1.6}},
        {"head", {.label = "Head", .min = 0.75, .max = 1.8}},
        {"snout", {.label = "Snout", .min = 0.7, .max = 1.4}},
        {"eyes", {.label = "Eyes", .min = 0.7, .max = 1.6}},
        {"teeth", {.label = "Teeth", .min = 0.3, .max = 1.4}},
        {"flippers", {.label = "Flippers", .min = 0.6, .max = 1.4}},
        {"tail", {.label = "Tail", .min = 0.6, .max = 1.4}},
        {"fin", {.label = "Fins", .min = 0.4, .max = 1.5}},
    },
    .options = {
        {"form", {.label = "Form", .values = mapped(FORMS(), [](const auto& e) { return e.first; })}},
        {"back", {.label = "Back", .values = {"smooth", "humps", "scutes", "knobs"}}},
        {"mask", {.label = "Mask", .values = {"band", "none"}}},
    },
    .patterns = {"plain", "banded", "barred", "saddled", "toothed", "spotted"},
    .colors = {{"coat", "#4f9fb0"}, {"back", "#2c6a86"}, {"light", "#bfe0cf"}, {"belly", "#f6ecd2"}, {"mark", "#1d4660"}, {"rim", "#8fd3cb"}, {"flipper", "#3a7f98"}, {"web", "#a5d6cb"}, {"ink", "#14242e"}, {"eyes", "#f4c542"}, {"mouth", "#c9505a"}, {"throat", "#5a1f2c"}, {"crest", "#f0a23c"}},
    .breeds = {
        {"swanneck", {.label = "Swan-neck", .about = "Seven yards of neck and one small opinion at the end of it. By the time it has made up its mind, the front half has already gone.", .pattern = "banded"}},
        {"bighead", {.label = "Big-head", .about = "A mouth with a rudder. It has never had to say please.", .size = 1.35, .options = {{"form", "short"}}, .pattern = "toothed", .colors = {{"coat", "#5a6474"}, {"back", "#343b4c"}, {"light", "#c3c4bd"}, {"belly", "#efe6d6"}, {"mark", "#262b39"}, {"rim", "#8c95a0"}, {"flipper", "#3c4456"}, {"web", "#8d96a1"}, {"ink", "#14161e"}, {"eyes", "#ff8a2a"}, {"mouth", "#c2434a"}, {"throat", "#531a22"}}, .clips = {{"Call", voice("short")}}}},
        {"bigeye", {.label = "Big-eye", .about = "Shaped like a dolphin sixty million years before there was one. It sees in the dark, and always looks a bit surprised by it.", .size = 0.62, .options = {{"form", "dolphin"}, {"mask", "none"}}, .pattern = "toothed", .colors = {{"coat", "#6b93b8"}, {"back", "#33557c"}, {"light", "#dbe6e6"}, {"belly", "#fdf6e8"}, {"mark", "#2a4468"}, {"rim", "#93b8d2"}, {"flipper", "#3c6289"}, {"web", "#8fb3cc"}, {"ink", "#162435"}, {"eyes", "#ffd34d"}, {"mouth", "#e07a80"}, {"throat", "#7a2c3a"}}, .clips = {{"Call", voice("dolphin")}}}},
        {"longtail", {.label = "Long-tail", .about = "A lizard that went for a swim and got carried away. Two thirds of it is there to push the front third at you.", .size = 1.7, .options = {{"form", "lizard"}}, .pattern = "saddled", .colors = {{"coat", "#8c9448"}, {"back", "#59652f"}, {"light", "#dcd79c"}, {"belly", "#f4e8bc"}, {"mark", "#333f24"}, {"rim", "#b0ab54"}, {"flipper", "#5f6b34"}, {"web", "#b9b564"}, {"ink", "#1c2114"}, {"eyes", "#f25c2a"}, {"mouth", "#c24a3e"}, {"throat", "#5a1d1c"}}, .clips = {{"Call", voice("lizard")}}}},
        {"saltsnout", {.label = "Salt-snout", .about = "A crocodile that sold its legs for a tail fin. No regrets, except on stairs.", .size = 0.85, .options = {{"form", "croc"}, {"back", "scutes"}}, .pattern = "barred", .colors = {{"coat", "#c08a52"}, {"back", "#8a5836"}, {"light", "#efd6a8"}, {"belly", "#fbeccb"}, {"mark", "#5a3421"}, {"rim", "#e4b878"}, {"flipper", "#8d5a38"}, {"web", "#dba86c"}, {"ink", "#26170f"}, {"eyes", "#b8dc4a"}, {"mouth", "#d2675a"}, {"throat", "#6a2620"}, {"crest", "#6d4329"}}, .clips = {{"Call", voice("croc")}}}},
        {"shellcracker", {.label = "Shell-cracker", .about = "It eats one mussel, thinks about it, and eats another. That is today, and it was a good day.", .size = 0.42, .body = {{"eyes", 1.1}}, .options = {{"form", "shell"}, {"back", "knobs"}, {"mask", "none"}}, .pattern = "spotted", .colors = {{"coat", "#e0a04e"}, {"back", "#b06a34"}, {"light", "#f8dca0"}, {"belly", "#fff0cf"}, {"mark", "#7f4022"}, {"rim", "#f4c67a"}, {"flipper", "#5fa39a"}, {"web", "#b5ddc6"}, {"ink", "#2c1a12"}, {"eyes", "#58b6d0"}, {"mouth", "#d96a62"}, {"throat", "#702a2c"}, {"crest", "#f0c25a"}}, .clips = {{"Call", voice("shell")}}}},
        {"humpback", {.label = "Three-humps", .about = "It lives in a cold lake and hates being photographed. All known pictures of it are of a log.", .size = 1.15, .body = {{"neck", 0.86}, {"rise", 1.5}, {"nape", 1.2}, {"head", 1.2}, {"bulk", 0.96}, {"flippers", 0.92}, {"tail", 1.2}, {"teeth", 0.6}}, .options = {{"form", "long"}, {"back", "humps"}, {"mask", "none"}}, .pattern = "plain", .colors = {{"coat", "#5a7a62"}, {"back", "#3a5546"}, {"light", "#93a97e"}, {"belly", "#cfd6a6"}, {"mark", "#26392f"}, {"rim", "#7f9b77"}, {"flipper", "#40604f"}, {"web", "#86a27c"}, {"ink", "#131d17"}, {"eyes", "#f2dc6a"}, {"mouth", "#b2565a"}, {"throat", "#4d1e26"}}}},
        {"hatchling", {.label = "Hatchling", .about = "Born in the water, tail first, and already has questions.", .size = 0.2, .body = {{"neck", 0.52}, {"rise", 1.7}, {"nape", 1.35}, {"head", 1.75}, {"snout", 0.78}, {"eyes", 1.42}, {"teeth", 0.45}, {"bulk", 0.98}, {"flippers", 0.86}, {"tail", 0.8}, {"fin", 0.85}}, .options = {{"form", "long"}, {"mask", "none"}}, .pattern = "spotted", .colors = {{"coat", "#93cdb9"}, {"back", "#5da898"}, {"light", "#def0cf"}, {"belly", "#fff5da"}, {"mark", "#3f8279"}, {"rim", "#c4e8c8"}, {"flipper", "#6bb5a4"}, {"web", "#d2efcd"}, {"ink", "#1f3a38"}, {"eyes", "#6b3f22"}, {"mouth", "#ee8c8a"}, {"throat", "#8a3b45"}}, .clips = {{"Call", voice("young")}}}},
    },
    .skeleton = skeleton,
    .jawOpen = OPEN,
    .lidShut = 78,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .channels = {{"tooth", {.kind = "plastic", .color = "#fbf3dc", .ink = false}}, {"tongue", {.kind = "skin", .color = "#e0808a"}}, {"fish", {.kind = "metal", .color = "#b7cfd6"}}, {"fishFin", {.kind = "skin", .color = "#e0874a"}}, {"fishEye", {.kind = "eye", .color = "#141414"}}, {"water", {.kind = "glass", .color = "#e8f8fd", .opacity = 0.6, .ink = false}}, {"foam", {.kind = "plastic", .color = "#fbfeff", .ink = false}}},
    .fine = [](double, double y, double z, Kit& k) { const V3 h = k.j("Head"); return hypot(y - h[1], z - h[2] - 0.08) < 0.2 * geo(k.skel).hs ? 1.7 : 1.0; },
    .gaits = {{"swim", {.time = 1.5, .stride = 0.72}}, {"swimfast", {.time = 0.8, .stride = 0.84}}},
    .clips = own(),
    .wear = listOf<WearDef>(wardrobe(), swimwear(ID, {"fish-lamp", "fish-number"})),
    .bare = {"feet"},
  };
}

}  // namespace
}  // namespace fx::animals

namespace fx {
void bring_animals_species_plesiosaur() {
  bring_animals_clips_swimmer();
  bring_animals_dinosaurs();
  animals::registerSpecies(animals::plesiosaur());
}
}  // namespace fx
