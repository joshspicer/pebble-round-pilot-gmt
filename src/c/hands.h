#pragma once
#include <pebble.h>

// Hour, minute, GMT (one turn a day; zone_seconds = seconds since midnight in the second zone) and,
// with `seconds`, the second hand. The 24-hour ring is drawn in `ring` (palette.c: dim at rest).
// The edge ring's styles (hands.c ring), in the order of the OPTIONS bits (draw.h OPT_RING_SHIFT).
typedef enum { RING_GMT, RING_GMT_HOUR, RING_LOCAL_TICKS, RING_LOCAL_NUMERALS } RingStyle;

// The ring in `ring` (the GMT scale) and `local` (the 12-hour dial), with the GMT hour's numeral.
void hands_ring(GContext *ctx, GRect bounds, int zone_seconds, RingStyle style, GColor ring, GColor local_color);
// The hands, over the ring (and everything else): drawn last, or left out while they're hidden. The hour
// and minute hands are in `color` (draw.c hand_color), wider if `bold`.
void hands_draw(GContext *ctx, GRect bounds, const struct tm *local, int zone_seconds, bool seconds, GColor color,
                bool bold);
