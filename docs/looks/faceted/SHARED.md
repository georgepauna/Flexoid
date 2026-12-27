# What a game does to get the look

All of it is in `flexoid.h`. A game **sets** the style by name in two places, for people and for what they are given; it **calls** what it calls for today's looks:

```cpp
std::string config = *flexoid::preset("Knight");                              // or anyone(7), or JSON of its own: neither names a style
config.insert(1, "\"style\":\"faceted\",");
const auto knight = flexoid::make(config);                                    // Person::surface is "faceted", Level::faceted true
const auto things = flexoid::makeProps({{.id = "sword"}}, {.style = "faceted"});   // props do not know who takes them: without it they are inked
const std::vector<uint8_t> picture = *flexoid::facetPicture();                // the one picture, once for everybody
```

- **It may call `facetPicture()` while it loads** (new, and optional), on any thread, as it calls `start()`: the first call draws the picture (65 ms where this was measured, once for the whole program), and `make` does not draw it. A game that draws with `View` throws the answer away; if it never calls it, the
  first `View::add` of somebody faceted draws it, on the thread that draws the frames.
- **It loads one picture**, `facetPicture()`, and no file: 512 × 256, four bytes a pixel, which are shares and no colours (`R8G8B8A8_UNORM`, not sRGB), with every smaller size of itself, linear between pixels and sizes, ending at its sides. The atlas of a faceted level is 4 × 4 white and need not be loaded.
- **A game that draws with `View`** (`flexoid_view.h`) is done with the two styles: `View` puts the picture on the card itself, draws what is faceted with shaders of its own, and draws people of today's looks beside them. **A game with a renderer of its own** draws a level where `Level::faceted` is true with a pipeline
  of its own, after `native/vulkan/glsl/facet.vert`, `facet.frag` and `paint.glsl`: a triangle is what its first corner says, all over.
- **A style it does not know is drawn in ink without a word** when it is misspelt in a person's configuration (`makeProps` refuses it), and of two styles in one configuration the last counts. `Person::surface` says what came out.
- What moves is as ever: `Figure::make(knight->kept)`, `bring(things->kept)`, `take("sword")`, the clips, the face. What the outfit itself keeps (`Level::things`) has the person's style already.

# What the faceted look needs from the shared files

`native/vulkan/flex`, `native/js` and `native/src/kept.h` are shared by the four libraries and are not changed on this
branch. What the look would want of them is collected here.

**Needed for the look: nothing.** Its shaders and pipelines are this library's own (`native/vulkan/glsl/facet.*`,
`paint.glsl`, `facet_shaders.h`), and use what the shared base already gives: the scene's sun with its shadow, its lamps and its air.

**Seen on the way, and not of this look:** with the validation layer on (`view … --check`, Mesa 25.2.8, llvmpipe) a frame ends with five
complaints about synchronization (`SYNC-HAZARD-READ-AFTER-WRITE` at a layout transition in `vkCmdEndRenderPass`). Today's look
gives the same five, so they come from the base. The pictures are right.

**What another library would want to know that builds this look too:** a flat triangle is told once, at its first corner (the
provoking vertex in Vulkan): its colour, its normal, the two numbers of its paint. It is lit there, in the vertex shader, and handed on `flat`. So
corners can be shared, there is about one to a triangle, and the pixel only asks for the sun's shadow and the air, and lays the
paint over it.

## Numbers for tone and paint, for the other three libraries

As this library has them on 2026-12-26, held against the paintings (`scripts/dev/paint-measure.py`: it takes any picture, or a sheet with
the painting on the left). Colours are light (linear), and a share is a share of the triangle's own colour.

**Tone, one to a triangle**, by chance from where it lies: a colour times (1 + u) / (1 − u), with u by chance between minus and plus 0.18 on cloth (0.7 to 1.45 times as light), 0.23 on leather and hair (0.63 to 1.6), 0.25 on metal (0.6 to 1.67), 0.1 on skin (0.82 to 1.22); and
with it, by chance too, its red up to so much stronger and its blue 1.3 times as much weaker, or the other way: leather 12 %, cloth 10, hair 7, skin 5, metal 4. That is more than
the tenth of rule 3, and comes out as the gentle step of the paintings once it is on a dark cloth in a weak light. (Cloth had 0.53 to 1.9 before, and chance was stronger than form.)

**Folds** are in the tones alone. The triangles of cloth that hangs are as even as any (half of the surface under 5.4 cm); each is painted by where its middle lies in the folds, up to 40 in a hundred lighter and 56 darker.
A skirt has room for 13 folds round it or, a wide one, for 18, in each a long one and a short one. A long one begins between 1 and 31 in a hundred of the way from the belt to the ground and ends between 62 and 132 (past
100 it runs out at the hem); a short one begins at 36 to 70 and ends at 80 to 130, and three in ten are not there. Each is a third as broad where it begins as where it ends, drifts sideways on the way, and is light on one side of its middle and dark on
the other, one in five the other way round. The cloth stands out by 1.1 cm where it is light, for the outline and the hem. (Folds in the mesh, up to 4 cm deep with triangles long the way they ran, were stripes.)

**A blade** is no field of triangles: it is a few flat sides along its length, each cut across at most every six times its breadth. Across: a light edge (1.3 times the colour), a bright side (0.78), a grey one (0.5), a dark one (0.31), a light edge
(1.15); a narrow blade without the grey one (0.74 and 0.34), and what is as narrow as a groove two sides, 0.55 and 0.3. What is bright leans to the ground in the sun (red by 1.12, blue by 0.84), what is dark to the sky (0.92 and 1.1), going over between 0.3 and 0.8: all of one grey it looks like a part of another picture. Give or take 12 in a hundred by chance along it. No paint lies on them: its slope and its dabs run across a long side and look like bands.

**A band of cloth** (a sash) is no strip with two edges: it is wound, each turn dark (0.1 of its light before it is held to 0.46) along the edge that goes in under the next, with a knot and an end that hangs, dark under the knot.

**Which way it faces**: its own flat side and 0.6 of the smooth form's normal, added and made one long, and then turned by chance: up to 0.18 along each axis on leather, 0.16 on hair, 0.12 on cloth, 0.1 on metal.
Twice that much turn was tried and is wrong: by day it helps, and by a low fire one triangle is lit and the next black, like camouflage. The tone does the same work in any light. With the flat side alone
neighbours in one fold differed by more than the fold does from the next, and the large form of light and shade broke up.

**The paint**, in the pixel's own shader, from a place on the thing as it was modelled (not as it is posed, and never on the screen). A pixel works out the slope and the crease, and reads the rest from **one place in one small picture**:

| | How much | How |
|---|---|---|
| Slope | 44 % from one side to the other, times 0.6 to 1.4 by chance | a straight ramp, in a direction by chance |
| Net, on cloth, leather and hair from 3.6 cm on | its small triangles up to 42 % lighter or darker, none on the whole; a line between two of them 40 %, lighter on three in ten, darker on two, none on the rest | in the picture |
| Blots | up to 17 % either way | in the picture |
| Dabs | up to 25 % either way, mostly a third of that; more where the blot is light, less where it is dark | in the picture: 25, 33, 40 and 40 to the side of a net; without a net of 1.7 by 3.8 mm, on a triangle broader than 7 cm a fortieth of it |
| Crease | 70 %, lighter on 40 of a hundred triangles, darker on 22, none on the rest | along the first side, 2.2 mm or 1.6 pixels broad, fading inwards |

All of that times: 1 on cloth, leather and hair, 0.75 on metal, 0.5 on skin, 0 on eyes; and times 0.42 / (0.21 + √light), for the paintings have more of
it, as a share, where they are dark. Half of it is left on a triangle 20 pixels broad and none under 16.

**The picture** (`src/facet/net.ts`, `native/src/facet/net.cpp`; drawn by the code in a sixth of a second, once) is 512 × 256 in four channels that are shares and no colours, with all its smaller sizes. Its left half is sixteen nets: a square of 128 pixels
has the triangle (0, 0), (1, 0), (0, 1) in it, 4 pixels from its sides, and past them what is at them. The four channels are four sizes of triangle (from 3.6, 4.9, 6.4 and 8.5 cm), the four squares four nets of each, with 3 to 14 small triangles in one, every three corners with no fourth in the circle
through them. Its right half is dabs alone. The pixel asks for one size of the picture, by how much of it a pixel covers, so two sizes are not mixed.

**The two numbers of a triangle** are 16 bits each. The one: how much (2), how big (5, in steps of 17 % from 4 mm) and how its first side lies (9). The other: how long its first side is (5), and where its third corner lies along
that side (6) and off it (5), each as a share of its size; 0 if it has no net. By the two a corner's shader lays the triangle over its net, corner on corner, to within a thirtieth of its size, and hands the pixel seven numbers `flat`. What is by
chance comes from the first number. What glows has 0 for the first, and its light in the other.

**`centroid`**: no shader of this look has it on what it hands from a corner to a pixel, nor had it before (said because it cost 9 ms of a frame of 27 elsewhere). In this library only `native/vulkan/glsl/figure.frag`, which draws today's looks, has it,
on its normal and its tint; this branch does not touch those looks.

What is as big as a building or a field has its dabs broader by itself (a fortieth of the triangle); the 1.7 mm and the 2.2 mm
above are for people. The 20 pixels hold for all.

**Lines are what to avoid.** The first try had streaks nine times as long as broad, from side to side of each triangle and twice as strong: near,
cloth looked like wood grain, and by a lamp like marquetry. Many short dabs that begin and end inside the triangle, and weak ones, look like paint.
