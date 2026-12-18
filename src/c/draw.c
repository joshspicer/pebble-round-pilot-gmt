#include "draw.h"
#include "data.h"
#include "hands.h"
#include "icons.h"
#include "palette.h"
#include "text.h"
#include <stdlib.h>
#include <string.h>

// The At a Glance layout (apps/ataglance/art/layouts.py) moved to a 260 × 260 round screen (gabbro,
// developer.repebble.com/guides/tools-and-resources/hardware-information). Rows from the top: the date
// pill (the Hybrid's UTC-hour pill is the GMT hand here), the airport pill, rain and temperature pills
// either side of the hub (the same size and distance from it, like the Hybrid's 84 px pair), the event
// card, then status icons where the circle narrows. All of it stays clear of the GMT ring's numerals.
//
// Colour only where it means something: flight categories in theirs, the card amber when its event is
// close. At rest everything here recedes (palette.c) so the hands read first; a flick brings it up.
_Static_assert(PBL_DISPLAY_WIDTH == 260 && PBL_DISPLAY_HEIGHT == 260, "layout is for Pebble Round 2 (gabbro)");
#define PILL_H 26
#define STROKE 2
#define PAD 7
#define DATE_Y 35
#define DATE_MIN_W 82
#define DATE_MAX_W 150      // clear of the 22 and 2 numerals, inside the circle at y 35
static const GRect kWx = {{36, 69}, {188, PILL_H}};
static const GRect kRain = {{22, 117}, {94, PILL_H}};
static const GRect kTemp = {{144, 117}, {94, PILL_H}};
static const GRect kCard = {{42, 162}, {176, 50}};
#define SIDE_ROOM (94 - 2 * 5) // text room in the side pills: their rounded ends allow 5 px each side
#define ICON_Y 222
#define SOON (15 * 60)      // the card turns amber this close to its event
#define REPORT_MAX_AGE 3300 // an airport report this old is out of date (METARs come hourly; pills.js)
#define MORE_ARC 3          // More Info's countdown on the rim, px
#define SUN_ICON 13         // icons.c icons_sun
#define SUN_GAP 3           // icon to its time
#define SUN_SPACE 12        // sunrise to sunset

void draw_init(void) { text_init(); }

static void outline(GContext *ctx, GRect r, int radius, GColor c) {
  graphics_context_set_stroke_color(ctx, c);
  graphics_context_set_stroke_width(ctx, STROKE);
  graphics_draw_round_rect(ctx, r, radius);
}

static void pill(GContext *ctx, GRect r, const char *text, const Palette *pal) {
  if (!text[0]) return; // "" hides the pill (README.md)
  outline(ctx, r, PILL_H / 2, pal->outline);
  graphics_context_set_text_color(ctx, pal->text);
  text_in(ctx, text, text_small(), r);
}

static void upcase(char *s) { for (; *s; s++) if (*s >= 'a' && *s <= 'z') *s -= 32; }

static void weekday(const struct tm *t, char *out, size_t size) {
  strftime(out, size, "%a", t);
  upcase(out);
}

// The top pill, sized to content `w` px wide and centred under the 24.
static GRect top_pill(int w) {
  w += 2 * PAD + 8;
  if (w < DATE_MIN_W) w = DATE_MIN_W;
  if (w > DATE_MAX_W) w = DATE_MAX_W;
  return GRect(PBL_DISPLAY_WIDTH / 2 - w / 2, DATE_Y, w, PILL_H);
}

// More Info's top pill: the next sunrise and sunset, soonest first, each a sun icon and a clock time.
// False if the phone hasn't sent them.
static bool sun_pill(GContext *ctx, time_t now, const Palette *pal) {
  time_t rise, set;
  data_next_sun(now, &rise, &set);
  bool rise_first = rise && (!set || rise < set);
  time_t at[2] = { rise_first ? rise : set, rise_first ? set : rise };
  int n = at[1] ? 2 : at[0] ? 1 : 0;
  if (!n) return false;
  char t[2][8];
  int w = (n - 1) * SUN_SPACE;
  for (int i = 0; i < n; i++) {
    text_clock(at[i], t[i], sizeof(t[i]));
    w += SUN_ICON + SUN_GAP + text_w(t[i], text_small());
  }
  GRect r = top_pill(w);
  outline(ctx, r, PILL_H / 2, pal->outline);
  graphics_context_set_text_color(ctx, pal->text);
  int x = r.origin.x + (r.size.w - w) / 2;
  for (int i = 0; i < n; i++) {
    icons_sun(ctx, GPoint(x, r.origin.y + PILL_H / 2 - 7), i == 0 ? rise_first : !rise_first, pal->text);
    x += SUN_ICON + SUN_GAP;
    int tw = text_w(t[i], text_small());
    text_in(ctx, t[i], text_small(), GRect(x, r.origin.y, tw, PILL_H));
    x += tw + SUN_SPACE;
  }
  return true;
}

// "THU 17", naming a second zone if the GMT hand shows one ("THU 17 · LON"); in More Info, sun times.
static void date_pill(GContext *ctx, const FaceState *st, const struct tm *local, const char *zone,
                      const Palette *pal) {
  if (st->more && sun_pill(ctx, st->now, pal)) return;
  char wd[8], date[24];
  weekday(local, wd, sizeof(wd));
  if (!strcmp(zone, "Z")) snprintf(date, sizeof(date), "%s %d", wd, local->tm_mday);
  else snprintf(date, sizeof(date), "%s %d \xc2\xb7 %s", wd, local->tm_mday, zone);
  pill(ctx, top_pill(text_w(date, text_small())), date, pal);
}

static void airport_pill(GContext *ctx, const FaceState *st, const Palette *pal) {
  char wx[96];
  data_pill(SLOT_WX, st->more, st->now, wx, sizeof(wx));
  if (!wx[0]) return;
  // More Info carries the report's time ("KPAE ^<observed>"): its age, grey past REPORT_MAX_AGE.
  char *obs = strchr(wx, '^');
  bool old = obs && st->now - (time_t)strtol(obs + 1, NULL, 10) >= REPORT_MAX_AGE;
  text_expand(wx, sizeof(wx), st->now, kWx.size.w);
  if (obs) text_fit_tail(wx, kWx.size.w - 2 * PAD);
  else text_fit_wx(wx, kWx.size.w - 2 * PAD);
  outline(ctx, kWx, PILL_H / 2, pal->outline);
  text_wx(ctx, wx, kWx, old, pal);
}

static void rain_pill(GContext *ctx, const FaceState *st, const Palette *pal) {
  char rain[32];
  data_pill(SLOT_RAIN, st->more, st->now, rain, sizeof(rain));
  text_expand(rain, sizeof(rain), st->now, SIDE_ROOM);
  pill(ctx, kRain, rain, pal);
}

// "43° CLOUDY", or just "43°" if both don't fit (FacePills.temperature).
static void temp_pill(GContext *ctx, const FaceState *st, const Palette *pal) {
  char temp[32];
  data_pill(SLOT_TEMP, st->more, st->now, temp, sizeof(temp));
  char *space = strchr(temp, ' ');
  if (space && text_w(temp, text_small()) > SIDE_ROOM) *space = '\0';
  pill(ctx, kTemp, temp, pal);
}

// The title on one line, cut at a word boundary if too long (app.js clip: a clean cut reads better).
static void clip(char *s, int room) {
  while (text_w(s, text_title()) > room) {
    char *space = strrchr(s, ' ');
    if (space && space != s) *space = '\0';
    else s[strlen(s) - 1] = '\0';
  }
}

// "22:08 in 5h 20m" today, "FRI 18:48" on another day.
static void card(GContext *ctx, const FaceState *st, const Palette *pal) {
  Event e;
  if (!data_event(st->now, st->more ? 1 : 0, &e)) return;
  char when[32], clock[8];
  text_clock(e.start, clock, sizeof(clock));
  struct tm today = *localtime(&st->now);
  struct tm *day = localtime(&e.start);
  int left = (int)(e.start - st->now);
  if (day->tm_yday == today.tm_yday && day->tm_year == today.tm_year) {
    char span[12];
    text_countdown(left, span, sizeof(span));
    snprintf(when, sizeof(when), "%s in %s", clock, span);
  } else {
    char wd[8];
    weekday(day, wd, sizeof(wd));
    snprintf(when, sizeof(when), "%s %s", wd, clock);
  }
  clip(e.title, kCard.size.w - 2 * PAD);
  outline(ctx, kCard, 8, left <= SOON ? pal->soon : pal->outline);
  graphics_context_set_text_color(ctx, pal->text);
  text_in(ctx, when, text_small(), GRect(kCard.origin.x, kCard.origin.y + 2, kCard.size.w, 20));
  text_in(ctx, e.title, text_title(), GRect(kCard.origin.x, kCard.origin.y + 20, kCard.size.w, 28));
}

void draw_face(GContext *ctx, GRect bounds, const FaceState *st) {
  graphics_context_set_fill_color(ctx, GColorBlack);
  graphics_fill_rect(ctx, bounds, 0, GCornerNone);
  struct tm local = *localtime(&st->now);
  const Palette *pal = palette(st->more);
  char zone[4];
  int offset;
  data_zone(st->now, zone, sizeof(zone), &offset);

  if (st->show & SHOW_DATE) date_pill(ctx, st, &local, zone, pal);
  if (st->show & SHOW_AIRPORT) airport_pill(ctx, st, pal);
  if (st->show & SHOW_RAIN) rain_pill(ctx, st, pal);
  if (st->show & SHOW_TEMP) temp_pill(ctx, st, pal);
  // When the system draws over the bottom of the screen (pebble.h UnobstructedArea), the card and icons
  // give way rather than being half covered.
  if (!st->obstructed) {
    if (st->show & SHOW_CARD) card(ctx, st, pal);
    if (st->show & SHOW_ICONS) icons_draw(ctx, GPoint(bounds.size.w / 2, ICON_Y), st);
  }

  if (st->more_left > 0) {
    // More Info's minute running out, as an arc on the rim from 12 o'clock.
    graphics_context_set_fill_color(ctx, GColorLightGray);
    graphics_fill_radial(ctx, bounds, GOvalScaleModeFitCircle, MORE_ARC, 0,
                         TRIG_MAX_ANGLE * st->more_left / st->more_total);
  }
  int zone_seconds = (int)(((st->now + offset) % 86400 + 86400) % 86400);
  hands_draw(ctx, bounds, &local, zone_seconds, st->seconds, pal->ring);
}
