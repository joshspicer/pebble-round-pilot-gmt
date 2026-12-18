#pragma once
#include "draw.h"

// The status icons in a row centred on `centre` (README.md `icons`).
void icons_draw(GContext *ctx, GPoint centre, const FaceState *st);
// Sunrise or sunset, 13 × 11 from `o`: a half sun on the horizon under a chevron pointing up or down.
void icons_sun(GContext *ctx, GPoint o, bool rise, GColor color);
