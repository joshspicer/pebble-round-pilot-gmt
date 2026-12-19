#pragma once
#include <pebble.h>

// The complications' colours. At rest they recede (grey and mid-tone shades), so the full-brightness hands
// read first: it's a watch. More Info brings everything up to full brightness. The hands'
// colours are in hands.c and draw.c (hand_color), and never dim. Names are from the SDK's gcolor_definitions.h.
typedef struct {
  GColor text;       // pill and card text
  GColor outline;    // pill and card outlines
  GColor muted;      // separators, stale data
  GColor vfr, mvfr, ifr, lifr;  // flight categories (aviation's green, blue, red, magenta)
  GColor soon;       // the card's outline when its event is close
  GColor ring;       // the GMT hand's 24-hour ring
  GColor local;      // the 12-hour dial's marks, in the hour and minute hands' amber
  GColor icon;       // status icon outlines (their red low-battery bars stay red)
} Palette;

const Palette *palette(bool more);
// A flight category's colour ("VFR", "MVFR", "IFR", "LIFR"). False: `word` isn't one.
bool palette_category(const Palette *pal, const char *word, GColor *out);
