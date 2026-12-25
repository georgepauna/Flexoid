#pragma once
#include "base.h"

namespace fx {

/** The text (UTF-8) with each letter that has a mark on it as the plain one in lower case and a mark after it, so that two in a row are still not one long sound. */
Str unmarked(std::string_view text);

}  // namespace fx
