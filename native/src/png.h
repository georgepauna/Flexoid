// A picture as a PNG, byte for byte the one Node writes into a file (`encodePNG` of src/node.ts).
#pragma once
#include "base.h"

namespace fx {

/** RGBA8 pixels → PNG (RGB when fully opaque). */
std::vector<uint8_t> encodePNG(const std::vector<uint8_t>& rgba, int width, int height);

/**
 * Bytes packed as Node's `deflateSync(raw, { level: 9 })` packs them, to the byte. Node's zlib is Chromium's: the
 * library's own but for how it finds what it has seen before, which is by four bytes and not by three.
 */
std::vector<uint8_t> deflate(const std::vector<uint8_t>& raw);

}  // namespace fx
