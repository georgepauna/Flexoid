// What the shaders are told of each figure's mesh (flexoid_view.cpp writes it), and how a corner of one is put where it is.
struct One {
  vec4 box;    // where its corners are counted from, and metres to a step
  vec4 laid;   // the same for its place in the atlas
  vec4 steps;  // metres to a step of what its shapes move, of what they turn and of what they tint; how much of the light from all round comes to it
  uvec4 what;  // the first of its bones; the first of its shapes (of a face, or that bend a prop) and, from bit 24 on, how many; its first corner; the number of its first surface
  uvec4 more;  // the lamps of the frame that reach it, a byte each, 255 for none; 1 where it is the other way round, its triangles with it
};
/** A shape that is on: where its offsets, its turns and its tints begin, ~0 for none, and how much of it there is. */
struct Move { uint at, turn, tint; float much; };
layout(std430, set = 1, binding = 0) readonly buffer Ones { One of[]; } ones;
/** Three rows a bone, from where a corner was made to where it is in the world. */
layout(std430, set = 1, binding = 1) readonly buffer Bones { vec4 of[]; } bones;
layout(std430, set = 1, binding = 2) readonly buffer Moves { Move of[]; } moves;
/** Four numbers of 16 bits each, the fourth nothing. */
layout(std430, set = 1, binding = 3) readonly buffer Shapes { uvec2 of[]; } shapes;

vec3 offset(uint i) { uvec2 v = shapes.of[i]; return vec3(bitfieldExtract(int(v.x), 0, 16), bitfieldExtract(int(v.x), 16, 16), bitfieldExtract(int(v.y), 0, 16)); }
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
