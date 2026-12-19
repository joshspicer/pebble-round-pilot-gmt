#include "palette.h"
#include <string.h>

// Static tables use the ARGB8 constants (gcolor_definitions.h): GColorX itself is a compound literal.
#define C(name) { .argb = GColor##name##ARGB8 }

// At rest: text at 0xAA grey, outlines and separators at 0x55, categories in the palette's mid-tone shades
// (MayGreen 55AA55, CadetBlue 55AAAA, RoseVale AA5555, Purpureus AA55AA): still told apart, but quieter
// than the hands' ChromeYellow FFAA00.
static const Palette kRest = {
  .text = C(LightGray), .outline = C(DarkGray), .muted = C(DarkGray),
  .vfr = C(MayGreen), .mvfr = C(CadetBlue), .ifr = C(RoseVale), .lifr = C(Purpureus),
  .soon = C(WindsorTan), .ring = C(CobaltBlue), .local = C(WindsorTan), .icon = C(LightGray),
};

// More Info: everything at full brightness.
static const Palette kMore = {
  .text = C(White), .outline = C(White), .muted = C(LightGray),
  .vfr = C(Green), .mvfr = C(PictonBlue), .ifr = C(Red), .lifr = C(Magenta),
  .soon = C(ChromeYellow), .ring = C(VividCerulean), .local = C(ChromeYellow), .icon = C(White),
};

const Palette *palette(bool more) { return more ? &kMore : &kRest; }

// Aviation's usual category colours: VFR green, MVFR blue, IFR red, LIFR magenta.
bool palette_category(const Palette *pal, const char *word, GColor *out) {
  static const char *const kNames[] = { "VFR", "MVFR", "IFR", "LIFR" };
  const GColor colors[] = { pal->vfr, pal->mvfr, pal->ifr, pal->lifr };
  for (size_t i = 0; i < ARRAY_LENGTH(kNames); i++) {
    if (!strcmp(word, kNames[i])) { *out = colors[i]; return true; }
  }
  return false;
}
