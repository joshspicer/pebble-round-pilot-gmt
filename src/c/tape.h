#pragma once
#include <pebble.h>
#include "palette.h"

// The forecast tape complication (README.md `TAPE`).
// Whether the forecast covers any of the tape from `now`.
bool tape_shows(time_t now, bool more);
// Draws the tape `width` px wide, centred in the pill box r.
void tape_draw(GContext *ctx, GRect r, int width, time_t now, bool more, const Palette *pal);
