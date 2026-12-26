# What the faceted look needs from the shared files

`native/vulkan/flex`, `native/js` and `native/src/kept.h` are shared by the four libraries and are not changed on this
branch. What the look would want of them is collected here.

**Needed for the look: nothing.** Its shaders and pipelines are this library's own (`native/vulkan/glsl/facet.*`,
`facet_shaders.h`), and use what the shared base already gives: the scene's sun with its shadow, its lamps and its air.

**Seen on the way, and not of this look:** with the validation layer on (`view … --check`, Mesa 25.2.8, llvmpipe) a frame ends with five
complaints about synchronization (`SYNC-HAZARD-READ-AFTER-WRITE` at a layout transition in `vkCmdEndRenderPass`). Today's look
gives the same five, so they come from the base. The pictures are right.

**What another library would want to know that builds this look too:** a flat triangle is told once, at its first corner (the
provoking vertex in Vulkan): its colour, its normal, its glow. It is lit there, in the vertex shader, and handed on `flat`. So
corners can be shared, there is about one to a triangle, and the pixel only asks for the sun's shadow and the air.
