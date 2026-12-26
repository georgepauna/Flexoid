#pragma once
#include "../three/mixer.h"
#include "data.h"

namespace fx::game {

/** A clip as plain arrays; the way round it is, where nobody says, is what the clip says of itself. */
ClipData clipData(const AnimationClip& clip, Opt<bool> mirror = {});

/** The clip of such arrays: one and the same however often it is asked for, on whichever thread, so that everybody made of one build plays the one clip. Nothing changes a clip that is made. */
std::shared_ptr<AnimationClip> clipOf(const ClipData& d);

/**
 * A game build as one block of bytes, to keep in a file or send to a client: everything `Flexoid::gameData` made, the
 * configuration it was made from included, so `Flexoid::fromGameData(unpackGame(bytes))` is that character with nothing
 * built. The further levels a build carries and the clips kept with it are in the block with it. Twelve bytes of head (`FLXG`, a version, the length of what follows), the build as JSON with a place and a
 * length where each array was, then the arrays as they are, each on a multiple of four bytes. Nothing is compressed:
 * the atlas is most of it and packs to a fraction with gzip or brotli, which is the transport's to do.
 */
std::vector<uint8_t> packGame(const GameData& d);

/** The game build of a packed block. Its arrays are copies: the block may go. */
GameData unpackGame(const uint8_t* bytes, size_t length);
inline GameData unpackGame(const std::vector<uint8_t>& bytes) { return unpackGame(bytes.data(), bytes.size()); }

}  // namespace fx::game
