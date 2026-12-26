# What the faceted look needs from the shared files

`native/vulkan/flex`, `native/js` and `native/src/kept.h` are shared by the four libraries and are not changed on this
branch. What the look would want of them is collected here.

**Needed for the look: nothing.** Its shaders and pipelines are this library's own (`native/vulkan/glsl/facet.*`,
`paint.glsl`, `facet_shaders.h`), and use what the shared base already gives: the scene's sun with its shadow, its lamps and its air.

**Seen on the way, and not of this look:** with the validation layer on (`view … --check`, Mesa 25.2.8, llvmpipe) a frame ends with five
complaints about synchronization (`SYNC-HAZARD-READ-AFTER-WRITE` at a layout transition in `vkCmdEndRenderPass`). Today's look
gives the same five, so they come from the base. The pictures are right.

**What another library would want to know that builds this look too:** a flat triangle is told once, at its first corner (the
provoking vertex in Vulkan): its colour, its normal, its glow, the number of its paint. It is lit there, in the vertex shader, and handed on `flat`. So
corners can be shared, there is about one to a triangle, and the pixel only asks for the sun's shadow and the air, and lays the
paint over it.

## Numbers for tone and paint, for the other three libraries

As this library has them on 2026-12-26, held against the paintings (`scripts/dev/paint-measure.py`: it takes any picture, or a sheet with
the painting on the left). Colours are light (linear), and a share is a share of the triangle's own colour.

**Tone, one to a triangle**, by chance from where it lies: a colour times (1 + u) / (1 − u), with u by chance between minus and plus 0.18 on cloth (0.7 to 1.45 times as light), 0.23 on leather and hair (0.63 to 1.6), 0.25 on metal (0.6 to 1.67), 0.1 on skin (0.82 to 1.22); and
with it, by chance too, its red up to so much stronger and its blue 1.3 times as much weaker, or the other way: leather 12 %, cloth 10, hair 7, skin 5, metal 4. That is more than
the tenth of rule 3, and comes out as the gentle step of the paintings once it is on a dark cloth in a weak light. (Cloth had 0.53 to 1.9 before, and chance was stronger than form.)

**Folds.** Cloth that hangs has them in its shape, 6 to 10 cm broad and up to 4.2 cm deep, deeper the lower and the broader; each rises over three fifths of its breadth and falls over
the rest. Hollows are painted darker by up to 62 in a hundred and crests lighter by up to 10, growing from the belt down as the depth does: by a light from the front the shape alone does not show. In a fold the edges are 3.4 cm across and count for
less than half their length along it, so triangles are long the way it runs.

**Which way it faces**: its own flat side and 0.6 of the smooth form's normal, added and made one long, and then turned by chance: up to 0.18 along each axis on leather, 0.16 on hair, 0.12 on cloth, 0.1 on metal.
Twice that much turn was tried and is wrong: by day it helps, and by a low fire one triangle is lit and the next black, like camouflage. The tone does the same work in any light. With the flat side alone
neighbours in one fold differed by more than the fold does from the next, and the large form of light and shade broke up.

**The paint**, in the pixel's own shader, from a place on the thing as it was modelled (not as it is posed, and never on the screen):

| | How much | How |
|---|---|---|
| Slope | 44 % from one side to the other, times 0.6 to 1.4 by chance | a straight ramp, in a direction by chance |
| Blots | up to 17 % either way | smooth noise in cells of 8 by 13 mm (4.8 and 7.7 times a dab's), in another direction by chance |
| Dabs | up to 25 % either way, mostly a third of that; up to 1.8 times that where the blot is light, a fifth of it where it is dark | smooth noise in cells of 1.7 by 3.8 mm in the same direction, shifted sideways by the blot; on a triangle broader than 7 cm in cells of a fortieth of it. They fade out from where a pixel is 0.6 of a cell, and are gone at 1.3 |
| Crease | 70 %, lighter on 40 of a hundred triangles, darker on 22, none on the rest | along the first side, 2.2 mm or 1.6 pixels broad, fading inwards |

All of that times: 1 on cloth, leather and hair, 0.75 on metal, 0.5 on skin, 0 on eyes; and times 0.42 / (0.21 + √light), for the paintings have more of
it, as a share, where they are dark. Half of it is left on a triangle 20 pixels broad and none under 16.

**The number of a triangle** is 16 bits: how much (2), how big (5, in steps of 17 % from 4 mm) and how its first side lies (9). What is by
chance comes from the number itself. A mesh that is one triangle to a corner's normal can say it in the same place as its glow.

What is as big as a building or a field has its dabs broader by itself (a fortieth of the triangle); the 1.7 mm and the 2.2 mm
above are for people. The two pixels and the 20 pixels hold for all.

**Lines are what to avoid.** The first try had streaks nine times as long as broad, from side to side of each triangle and twice as strong: near,
cloth looked like wood grain, and by a lamp like marquetry. Many short dabs that begin and end inside the triangle, and weak ones, look like paint.
