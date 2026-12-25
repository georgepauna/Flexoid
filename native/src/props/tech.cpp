#include "tech.h"

#include "study.h"

// Machines for the hand, of now and of later.

namespace fx {
void bring_props_tech() {
  using namespace props;

  reg({
    .id = "phone",
    .label = "Phone",
    .about = "A slab of a phone, 14.5 cm long: it lies along the fingers of the hand, flat to the palm, its screen away from it. At the ear in `Phone`; out of a pocket with `PocketTake`.",
    .kind = "device",
    .filed = filed("modern scifi wasteland"),
    .channels = {{"main", {.label = "Case", .color = "#2b2e33", .kind = "plastic"}}, {"screen", {.label = "Screen", .color = "#5d7f96", .kind = "glass"}}, {"trim", {.label = "Buttons & lens", .color = "#8d9399", .kind = "metal"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      // (as a sheet lies: thin along the grip's X, its length along the fingers)
      const Mat4 lie = onPalm().setPosition(0.004, 0, 0.022);
      box(d.m("main"), lie, {0.07, 0.145, 0.009}, d.sk);
      box(d.m("screen"), lie * xf({0, 0.002, 0.0042}), {0.062, 0.128, 0.0012}, d.sk);
      // a crack across a screen that was dropped
      if (d.worn >= 2) box(d.m("trim"), lie * xf({0.004, 0.02, 0.0046}, {0, 0, 0.9}), {0.05, 0.0012, 0.0012}, d.sk);
      box(d.m("trim"), lie * xf({0.0355, 0.03, 0}), {0.002, 0.022, 0.004}, d.sk);
      cyl(d.m("trim"), lie * xf({-0.02, 0.055, -0.0048}, {PI / 2, 0, 0}), 0.0065, 0.0065, 0.002, d.sk, 8);
    },
  });

  reg({
    .id = "keycard",
    .label = "Key card",
    .about = "A pass card with a stripe and a chip, between thumb and forefinger by one end as the `coin` is, its faces to the two fingers. `Swipe`, `Give`, `Take`.",
    .kind = "token",
    .filed = filed("modern scifi"),
    .channels = {{"main", {.label = "Card", .color = "#e9edf0", .kind = "plastic"}}, {"paint", {.label = "Stripe", .color = "#2f6fb0", .kind = "plastic"}}, {"trim", {.label = "Chip", .color = "#c9a03c", .kind = "metal"}}},
    .grip = "item",
    .pinch = true,
    .build = [](const PropDraw& d) {
      const Mat4 at = xf({0, 0.018, 0.012}, {d.worn >= 3 ? 0.06 : 0, 0, 0});
      box(d.m("main"), at, {0.0014, 0.054, 0.086}, d.sk);
      for (int s : {-1, 1}) box(d.m("paint"), at * xf({s * 0.0006, 0.016, 0}), {0.0008, 0.012, 0.086}, d.sk);
      box(d.m("trim"), at * xf({0.0008, -0.008, 0.022}), {0.0008, 0.011, 0.013}, d.sk);
    },
  });

  reg({
    .id = "datachip",
    .label = "Data chip",
    .about = "A small slab of memory with a row of contacts and a light, between thumb and forefinger as the `coin` is: what a courier is paid to carry. `Give`, `Take`.",
    .kind = "token",
    .filed = filed("scifi wasteland"),
    .channels = {{"main", {.label = "Chip", .color = "#2b2e33", .kind = "plastic"}}, {"trim", {.label = "Contacts", .color = "#c9a03c", .kind = "metal"}}, {"glow", {.label = "Light", .color = "#45d6ff", .kind = "glow"}}},
    .grip = "item",
    .pinch = true,
    .build = [](const PropDraw& d) {
      const Mat4 at = xf({0, 0.008, 0.006});
      box(d.m("main"), at, {0.0042, 0.03, 0.044}, d.sk);
      box(d.m("main"), at * xf({0, 0, -0.016}), {0.006, 0.032, 0.012}, d.sk);
      for (int i = 0; i < 4; i++) box(d.m("trim"), at * xf({0, -0.009 + i * 0.006, 0.0205}), {0.0046, 0.0036, 0.004}, d.sk);
      if (d.worn < 3) box(d.m("glow"), at * xf({0, 0.009, -0.016}), {0.0064, 0.005, 0.005}, d.sk);
    },
  });

  reg({
    .id = "radio",
    .label = "Radio handset",
    .about = "A two-way radio: a thick handset with a stub of an aerial, a speaker grille, a knob and a talk key on its side, lying along the fingers as the `phone` does. At the ear and the mouth in `Phone`; handed over with `Give`.",
    .kind = "device",
    .filed = filed("modern scifi wasteland"),
    .channels = {{"main", {.label = "Case", .color = "#2e3338", .kind = "plastic"}}, {"trim", {.label = "Grille & knobs", .color = "#8d9399", .kind = "metal"}}, {"glow", {.label = "Light", .color = "#ff5a3a", .kind = "glow"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const Mat4 lie = onPalm().setPosition(0.013, 0, 0.018);
      box(d.m("main"), lie, {0.058, 0.118, 0.028}, d.sk);
      // the aerial and a knob on its top, the grille on its face, the key on its side, a light (out on a torn one)
      cyl(d.m("main"), lie * xf({-0.018, 0.1, 0}), 0.0055, 0.0065, 0.085, d.sk, 6);
      cyl(d.m("trim"), lie * xf({0.016, 0.068, 0}), 0.008, 0.008, 0.018, d.sk, 7);
      for (int i = 0; i < 4; i++) box(d.m("trim"), lie * xf({0, 0.03 - i * 0.012, 0.0145}), {0.04, 0.005, 0.0015}, d.sk);
      box(d.m("trim"), lie * xf({0.03, 0.012, 0}), {0.003, 0.034, 0.012}, d.sk);
      if (d.worn < 3) box(d.m("glow"), lie * xf({0.018, 0.05, 0.0145}), {0.007, 0.007, 0.0015}, d.sk);
      else box(d.m("glow"), lie * xf({0.018, 0.05, 0.0135}), {0.004, 0.004, 0.0015}, d.sk);
    },
  });

  reg({
    .id = "multitool",
    .label = "Multitool",
    .about = "A folding tool opened out as pliers: two flat steel handles in the fist with the edges of the folded blades along them, needle jaws 12 cm past the thumb, and one short blade left unfolded at the butt. `Repair`.",
    .kind = "tool",
    .filed = filed("modern scifi wasteland"),
    .channels = {{"main", {.label = "Steel", .color = "#9aa2a8", .kind = "metal"}}, {"trim", {.label = "Blades", .color = "#5d656b", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double w = 0.011 * d.hand;
      for (int s : {-1, 1}) {
        box(d.m("main"), xf({0, -0.012, s * 0.0105}, {s * -0.07, 0, 0}), {w * 1.5, 0.105, 0.009}, d.sk);
        box(d.m("trim"), xf({0, -0.012, s * 0.0155}, {s * -0.07, 0, 0}), {w * 0.9, 0.092, 0.0025}, d.sk);
        box(d.m("main"), xf({0, 0.083, s * 0.0036}, {s * 0.05, 0, 0}), {0.0085, 0.075, 0.0062}, d.sk);
      }
      cyl(d.m("main"), xf({0, 0.046, 0}, {0, 0, 90 * DEG}), 0.0095, 0.0095, w * 1.5, d.sk, 8);
      if (d.worn < 3) box(d.m("trim"), xf({0, -0.092, -0.02}, {-0.5, 0, 0}), {0.0022, 0.062, 0.011}, d.sk);
    },
  });

  reg({
    .id = "camera",
    .label = "Camera",
    .about = "A hand camera of the roll-film kind: a metal body 13 cm wide, its right end with a leather grip in the right fist, the body to the grip's +X, the lens out to +Z, the viewfinder on top in the middle with its eyepiece to the back, a button over the forefinger and a winding knob at the far end (the lens cracked and the knob gone when old). `Photograph`.",
    .kind = "device",
    .filed = filed("modern wasteland"),
    .channels = {{"main", {.label = "Body & lens", .color = "#2b2d31", .kind = "metal"}}, {"wrap", {.label = "Leather", .color = "#3a2a1e", .kind = "leather"}}, {"trim", {.label = "Top plate & rings", .color = "#b9bdc2", .kind = "metal"}}, {"glass", {.label = "Glass", .color = "#9fd0da", .kind = "glass"}}},
    .grip = "handle",
    .wide = true,
    .build = [](const PropDraw& d) {
      const double lx = CAMERA.lens[0], lz = CAMERA.lens[2], fx = CAMERA.finder[0], fy = CAMERA.finder[1];
      box(d.m("main"), xf({0.05, -0.002, 0}), {0.132, 0.07, 0.04}, d.sk);
      box(d.m("wrap"), xf({0.002, -0.004, 0}), {0.04, 0.062, 0.045}, d.sk);
      box(d.m("wrap"), xf({0.1, -0.004, 0}), {0.03, 0.062, 0.043}, d.sk);
      box(d.m("trim"), xf({0.05, 0.038, 0}), {0.134, 0.012, 0.042}, d.sk);
      box(d.m("trim"), xf({fx, fy - 0.004, -0.002}), {0.034, 0.016, 0.04}, d.sk);
      box(d.m("glass"), xf({fx, fy - 0.004, 0.0185}), {0.02, 0.009, 0.002}, d.sk);
      // the lens: a barrel in two steps with a ring, and the glass in it
      const Mat4 fwd = xf({lx, -0.004, 0.02}, {90 * DEG, 0, 0});
      const double D = lz - 0.02;
      cyl(d.m("main"), xf({lx, -0.004, 0.02 + D / 2}, {90 * DEG, 0, 0}), 0.029, 0.031, D, d.sk, 14);
      cyl(d.m("trim"), xf({lx, -0.004, 0.02 + D * 0.55}, {90 * DEG, 0, 0}), 0.0318, 0.0318, 0.006, d.sk, 14);
      cyl(d.m("glass"), xf({lx, -0.004, 0.02 + D + 0.0008}, {90 * DEG, 0, 0}), 0.022, 0.024, 0.0016, d.sk, 12);
      if (d.worn >= 3) for (double r : {0.4, 2.3, 4.1}) box(d.m("main"), fwd * xf({0.009 * cos(r), D + 0.002, 0.009 * sin(r)}, {0, -r, 0}), {0.02, 0.0012, 0.0012}, d.sk);
      cyl(d.m("trim"), xf({0.004, 0.048, 0.006}), 0.006, 0.006, 0.008, d.sk, 8);
      if (d.worn < 3) cyl(d.m("trim"), xf({0.103, 0.05, 0}), 0.011, 0.011, 0.012, d.sk, 10);
    },
  });

  reg({
    .id = "injector",
    .label = "Injector",
    .about = "A needleless injector: a ribbed barrel in the fist with a trigger under the forefinger, a glass vial of the dose at its back and a flat nozzle 12 cm out past the thumb, where the syringe has its point (the vial empty from `ragged`). `Inject` puts it to the other arm.",
    .kind = "device",
    .filed = filed("modern scifi"),
    .channels = {{"main", {.label = "Barrel", .color = "#d9dde0", .kind = "plastic"}}, {"trim", {.label = "Nozzle & trigger", .color = "#3f6fb0", .kind = "plastic"}}, {"glass", {.label = "Vial", .color = "#cfe0e0", .kind = "glass", .opacity = 0.4}}, {"glow", {.label = "Dose", .color = "#58e0a8", .kind = "glow"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      cyl(d.m("main"), xf({0, 0.005, 0}), 0.0145, 0.0145, 0.1, d.sk, 10);
      for (double y : {-0.025, -0.005, 0.015, 0.035}) cyl(d.m("main"), xf({0, y, 0}), 0.0158, 0.0158, 0.006, d.sk, 10);
      cyl(d.m("main"), xf({0, 0.075, 0}), 0.0145, 0.008, 0.04, d.sk, 10);
      cyl(d.m("trim"), xf({0, SYRINGE.tip - 0.012, 0}), 0.008, 0.008, 0.02, d.sk, 8);
      cyl(d.m("trim"), xf({0, SYRINGE.tip - 0.002, 0}), 0.011, 0.011, 0.004, d.sk, 10);
      box(d.m("trim"), xf({0, 0.03, 0.018}, {-12 * DEG, 0, 0}), {0.008, 0.03, 0.01}, d.sk);
      // the vial stands out of the back, under the heel of the hand
      cyl(d.m("glass"), xf({0, -0.068, 0}), 0.0115, 0.0115, 0.046, d.sk, 10);
      if (d.worn < 2) cyl(d.m("glow"), xf({0, -0.07, 0}), 0.0085, 0.0085, 0.034, d.sk, 8);
      cyl(d.m("trim"), xf({0, -0.093, 0}), 0.0125, 0.0125, 0.005, d.sk, 10);
    },
  });

  reg({
    .id = "holoprojector",
    .label = "Hologram projector",
    .about = "A hologram projector that lies on the open palm: a low disc with a ring of emitters and a lens in its middle, and over it the picture it throws, a small world with a ring round it in a cone of light. The picture is meshes of its own (`holoprojector_glow`, `holoprojector_beam`): hide them for a projector that is off (a dead emitter and a flickered-out ring when old). `ReadCompass`, `Give`, `Take`.",
    .kind = "device",
    .filed = filed("scifi"),
    .channels = {{"main", {.label = "Disc", .color = "#3a3f47", .kind = "metal"}}, {"trim", {.label = "Emitters", .color = "#9aa3ad", .kind = "metal"}}, {"glow", {.label = "Picture", .color = "#6fe0f0", .kind = "glow"}}, {"beam", {.label = "Light", .color = "#6fd8e8", .kind = "glass", .opacity = 0.18}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      // (a drum whose face is to +Z, out of the palm, as the compass is)
      const Mat4 D = xf({0.012, 0, -0.006}, {90 * DEG, 0, 0});
      const double R = 0.036;
      const auto put = [&](const V3& p, const V3& r = {0, 0, 0}, const Size3& s = 1) { return D * xf(p, r, s); };
      cyl(d.m("main"), put({0, 0.006, 0}), R, R + 0.003, 0.012, d.sk, 14);
      cyl(d.m("trim"), put({0, 0.0125, 0}), R - 0.004, R - 0.002, 0.003, d.sk, 14);
      for (int i = 0; i < (d.worn >= 2 ? 5 : 6); i++) box(d.m("trim"), put({0, 0.013, 0}, {0, (i * PI) / 3, 0}) * xf({R - 0.009, 0.002, 0}), {0.008, 0.004, 0.006}, d.sk);
      cyl(d.m("glow"), put({0, 0.0145, 0}), 0.011, 0.013, 0.003, d.sk, 10);
      // the picture: a world and its ring, standing in a cone of light
      cyl(d.m("beam"), put({0, 0.075, 0}), 0.062, 0.012, 0.12, d.sk, 12);
      ball(d.m("glow"), put({0, 0.1, 0}, {0, 0, 0}, 0.026), d.sk, {.rows = 7, .cols = 10});
      if (d.worn < 3) cyl(d.m("glow"), put({0, 0.1, 0}, {22 * DEG, 0, 12 * DEG}), 0.043, 0.043, 0.002, d.sk, 16);
    },
  });

  reg({
    .id = "microphone",
    .label = "Microphone",
    .about = "A hand microphone: a tapering body in the fist with a switch under the thumb, and a round wire-mesh head 9 cm out past the thumb (+Y) with a coloured ring under it (the ring gone and the head dented when old). `Announce`.",
    .kind = "device",
    .filed = filed("modern scifi"),
    .channels = {{"main", {.label = "Body", .color = "#2b2d31", .kind = "metal"}}, {"grille", {.label = "Head", .color = "#b9bdc2", .kind = "metal"}}, {"trim", {.label = "Ring & switch", .color = "#c0392b", .kind = "plastic"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      cyl(d.m("main"), xf({0, -0.02, 0}), 0.0155, 0.0125, 0.15, d.sk, 10);
      cyl(d.m("main"), xf({0, 0.059, 0}), 0.021, 0.0155, 0.01, d.sk, 10);
      ball(d.m("grille"), xf({0, MICROPHONE, 0}, {0, 0, 0}, {0.027, d.worn >= 3 ? 0.023 : 0.028, 0.027}), d.sk, {.rows = 6, .cols = 10});
      if (d.worn < 3) cyl(d.m("trim"), xf({0, 0.067, 0}), 0.0235, 0.0235, 0.006, d.sk, 12);
      box(d.m("trim"), xf({0, 0.02, 0.0145}), {0.007, 0.016, 0.004}, d.sk);
    },
  });

  reg({
    .id = "laptop",
    .label = "Laptop",
    .about = "A laptop held open on the left hand and forearm as the clipboard is: its base on the palm with the keys to +Z, the hinge at the far edge (+Y) and the lit screen standing up from it, 30 cm wide. `TakeNotes`, the other hand at its keys (give that hand no pen).",
    .kind = "device",
    .filed = filed("modern scifi wasteland"),
    .channels = {{"main", {.label = "Case", .color = "#9aa0a8", .kind = "metal"}}, {"keys", {.label = "Keys & bezel", .color = "#1b1d22", .kind = "plastic"}}, {"glow", {.label = "Screen", .color = "#bfe3ff", .kind = "glow"}}, {"lines", {.label = "What is on it", .color = "#2d5f8f", .kind = "plastic"}}},
    .grip = "item",
    .wide = true,
    .build = [](const PropDraw& d) {
      const double W = 0.3, D = 0.2, T = 0.013, cx = 0.07, z = -0.018 * d.hand;
      box(d.m("main"), xf({cx, 0, z + T / 2}), {W, D, T}, d.sk);
      // four rows of keys and a pad under them (a torn one has lost keys)
      for (int r = 0; r < 4; r++) for (int k = 0; k < 11; k++) {
        if (d.worn >= 3 && (r * 5 + k * 3) % 7 == 0) continue;
        box(d.m("keys"), xf({cx + (k - 5) * 0.024, 0.07 - r * 0.021, z + T + 0.001}), {0.02, 0.017, 0.003}, d.sk);
      }
      box(d.m("keys"), xf({cx, -0.052, z + T + 0.0004}), {0.085, 0.05, 0.0012}, d.sk);
      // the lid, open past upright; its inner face is the screen
      const Mat4 lid = xf({cx, D / 2, z + T}, {70 * DEG, 0, 0});
      const auto on = [&](double x, double y, double w, double h, const char* ch, double lift) { box(d.m(ch), lid * xf({x, y, 0.003 + lift}), {w, h, 0.001}, d.sk); };
      box(d.m("main"), lid * xf({0, D / 2, -0.001}), {W, D, 0.007}, d.sk);
      cyl(d.m("keys"), xf({cx, D / 2, z + T}, {0, 0, 90 * DEG}), 0.006, 0.006, W * 0.7, d.sk, 8);
      on(0, D / 2, W - 0.006, D - 0.006, "keys", 0);
      on(0, D / 2 + 0.003, W - 0.024, D - 0.03, "glow", 0.0006);
      // a window with a title bar, lines of text, a picture beside them
      on(0, D - 0.03, W - 0.05, 0.012, "lines", 0.0012);
      int i = 0;
      for (double len : {0.13, 0.1, 0.12, 0.07, 0.11}) on(-0.115 + len / 2, D - 0.055 - i++ * 0.017, len, 0.006, "lines", 0.0012);
      on(0.085, D / 2 - 0.012, 0.075, 0.075, "lines", 0.0012);
      if (d.worn >= 2) for (const auto& [x, y, w, a] : List<V4>{{0.03, 0.06, 0.12, 0.5}, {0.05, 0.05, 0.08, -0.9}, {0.0, 0.075, 0.07, 2.2}}) box(d.m("keys"), lid * xf({x, y, 0.0048}, {0, 0, a}), {w, 0.0016, 0.0006}, d.sk);
    },
  });
}
}  // namespace fx
