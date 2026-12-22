#pragma once
#include <pebble.h>
#include "data.h"
#include "palette.h"

// An event's title in f centred in r, cut to fit, each airport it names in its forecast's colour.
void trip_title(GContext *ctx, const Event *e, GFont f, GRect r, const Palette *pal);

// The event's airports and their forecasts in words, in `rows` (two boxes): "KPAE MVFR, maybe IFR". A single
// airport takes the second row. Returns how many it drew (0: the event isn't a trip).
int trip_forecast(GContext *ctx, const Event *e, const GRect rows[2], const Palette *pal);
