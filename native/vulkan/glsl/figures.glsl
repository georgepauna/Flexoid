// What the shaders are told of each figure's mesh (flexoid_view.cpp writes it), and how a corner of one is put where it is.
struct One {
  vec4 box;    // where its corners are counted from, and metres to a step
  vec4 laid;   // the same for its place in the atlas
  vec4 steps;  // metres to a step of what its shapes move, of what they turn and of what they tint; how much of the light from all round comes to it
  uvec4 what;  // the first of its bones; the first of its shapes (of a face, or that bend a prop) and, from bit 24 on, how many; its first corner; the number of its first surface
  uvec4 more;  // the lamps of the frame that reach it, a byte each, 255 for none; 1 where it is the other way round, its triangles with it; which block of the game's it wears; the first of its times (surface.glsl), ~0 for none
};
/** A shape that is on: where its offsets, its turns and its tints begin, ~0 for none, and how much of it there is. */
struct Move { uint at, turn, tint; float much; };
layout(std430, set = 1, binding = 0) readonly buffer Ones { One of[]; } ones;
/** Three rows a bone, from where a corner was made to where it is in the world. */
layout(std430, set = 1, binding = 1) readonly buffer Bones { vec4 of[]; } bones;
layout(std430, set = 1, binding = 2) readonly buffer Moves { Move of[]; } moves;
/** Four numbers of 16 bits each, the fourth nothing. */
layout(std430, set = 1, binding = 3) readonly buffer Shapes { uvec2 of[]; } shapes;

#ifdef SURFACE
/** For whoever wears something: of each bone, in their order, how the time goes over what hangs on it. */
layout(std430, set = 3, binding = 2) readonly buffer Times { vec4 of[]; } times;
float timeOf(uint first, uvec4 on, vec4 much, vec3 made) { return first == ~0u ? 0.0 : dot(vec4(made, 1.0), times.of[first + on.x] * much.x + times.of[first + on.y] * much.y + times.of[first + on.z] * much.z + times.of[first + on.w] * much.w); }
#endif

vec3 offset(uint i) { uvec2 v = shapes.of[i]; return vec3(bitfieldExtract(int(v.x), 0, 16), bitfieldExtract(int(v.x), 16, 16), bitfieldExtract(int(v.y), 0, 16)); }
/** What a shape makes of a corner: its place, its normal and its colour. */
void moved(Move m, uint own, vec3 steps, inout vec3 p, inout vec3 n, inout vec3 c) {
  p += offset(m.at + own) * (steps.x * m.much);
  if (m.turn != ~0u) n += offset(m.turn + own) * (steps.y * m.much);
  if (m.tint != ~0u) c += offset(m.tint + own) * (steps.z * m.much);
}
/**
 * For each of the shapes that can be on at once (`MOVES` in flexoid_view.cpp), one after another and not in a loop. A card that draws in tiles goes over the corners
 * twice, first only for where they are, and the driver of one read nothing there from a place that a loop counts on: it had the face as it was made, and wherever a look
 * drew the skin in, the lips off the teeth, nothing was drawn at all.
 */
#define EACH_MOVE(DO) DO(0u) DO(1u) DO(2u) DO(3u) DO(4u) DO(5u) DO(6u) DO(7u) DO(8u) DO(9u) DO(10u) DO(11u)
/** The rows that bring a corner to where it is: those of its bones, by how much it hangs on each. (Most hang on one or two.) */
void hung(uint first, uvec4 on, vec4 much, out vec4 x, out vec4 y, out vec4 z) {
  uint b = first + on.x * 3u;
  x = bones.of[b] * much.x, y = bones.of[b + 1u] * much.x, z = bones.of[b + 2u] * much.x;
  for (int i = 1; i < 4; i++) {
    if (much[i] <= 0.0) continue;
    b = first + on[i] * 3u;
    x += bones.of[b] * much[i], y += bones.of[b + 1u] * much[i], z += bones.of[b + 2u] * much[i];
  }
}
