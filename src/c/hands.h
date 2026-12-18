#pragma once
#include <pebble.h>

// Hour, minute, GMT (one turn a day; zone_seconds = seconds since midnight in the second zone) and,
// with `seconds`, the second hand. The 24-hour ring is drawn in `ring` (palette.c: dim at rest).
void hands_draw(GContext *ctx, GRect bounds, const struct tm *local, int zone_seconds, bool seconds, GColor ring);
