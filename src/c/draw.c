#include "draw.h"
#include "data.h"
#include "hands.h"
#include "icons.h"
#include "palette.h"
#include "text.h"
#include "trip.h"
#include <string.h>

// The layout on a 260 × 260 round screen (gabbro,
// developer.repebble.com/guides/tools-and-resources/hardware-information), as spots that each show the
// complication the settings put there (comps.c). From the top: a pill sized to its content, a wide pill, a
// pair either side of the hub (the same size and distance from it), the card, then status icons where the
// circle narrows.
// All of it stays clear of the GMT ring's numerals.
//
// Colour only where it means something: flight categories in theirs, the card amber when its event is
// close. At rest everything here recedes (palette.c) so the hands read first; More Info brings it up.
_Static_assert(PBL_DISPLAY_WIDTH == 260 && PBL_DISPLAY_HEIGHT == 260, "layout is for Pebble Round 2 (gabbro)");
#define PILL_H 26
#define STROKE 2
#define PAD 7
#define TOP_Y 35
#define TOP_MIN_W 82
#define TOP_MAX_W 150       // clear of the 22 and 2 numerals, inside the circle at y 35
#define END_ROOM 5          // a pill's rounded ends leave text this close to them
static const GRect kSpots[SPOT_COUNT] = {
  [SPOT_TOP] = {{55, TOP_Y}, {TOP_MAX_W, PILL_H}},  // the widest it grows; centred on its content
  [SPOT_WIDE] = {{36, 69}, {188, PILL_H}},
  [SPOT_LEFT] = {{22, 117}, {94, PILL_H}},
  [SPOT_RIGHT] = {{144, 117}, {94, PILL_H}},
  [SPOT_CARD] = {{42, 162}, {176, 50}},
};
// When the spots a spot leans on are all empty, it settles into the room they leave (catalog.js `settles`):
// the top pill drops into the wide pill's row and may grow to its width, and with no side pills the card
// rises to mirror it about the hub (both centres 48 px from it).
typedef struct { Spot spot; Spot empty[2]; GRect box; } Settle;
static const Settle kSettle[] = {
  { SPOT_TOP, { SPOT_WIDE, SPOT_WIDE }, {{45, 52}, {170, PILL_H}} }, // halfway down to the wide row
  { SPOT_CARD, { SPOT_LEFT, SPOT_RIGHT }, {{42, 153}, {176, 50}} },
};
#define ICON_Y 222
#define SOON (15 * 60)      // the card turns amber this close to its event

void draw_init(void) { text_init(); }

static void outline(GContext *ctx, GRect r, int radius, GColor c) {
  graphics_context_set_stroke_color(ctx, c);
  graphics_context_set_stroke_width(ctx, STROKE);
  graphics_draw_round_rect(ctx, r, radius);
}

// Where spot s goes in this layout. It moves with what's configured, not with what has data, so a pill
// doesn't jump when its data comes and goes.
static GRect spot_box(Spot s, const FaceState *st) {
  for (size_t i = 0; i < ARRAY_LENGTH(kSettle); i++) {
    const Settle *k = &kSettle[i];
    if (k->spot == s && !st->layout[k->empty[0]] && !st->layout[k->empty[1]]) return k->box;
  }
  return kSpots[s];
}

// Text room in a pill: the wide and top pills keep PAD each side (the top pill's ends a little more), the
// side pills only END_ROOM.
static int room(Spot s, GRect box) {
  if (s == SPOT_TOP) return box.size.w - 2 * PAD - 8;
  return box.size.w - 2 * (s == SPOT_WIDE ? PAD : END_ROOM);
}

// One pill: its complication fitted to the spot, drawn in an outline. The top pill is sized to what it holds.
static void pill(GContext *ctx, Spot s, const FaceState *st, const Palette *pal) {
  Piece p;
  GRect r = spot_box(s, st);
  if (!comp_piece(st->layout[s], st, room(s, r), &p)) return;
  if (s == SPOT_TOP) {
    int w = piece_width(&p) + 2 * PAD + 8;
    w = w < TOP_MIN_W ? TOP_MIN_W : w > r.size.w ? r.size.w : w;
    r = GRect(PBL_DISPLAY_WIDTH / 2 - w / 2, r.origin.y, w, PILL_H);
  }
  outline(ctx, r, PILL_H / 2, pal->outline);
  piece_draw(ctx, &p, r, pal);
}

// The next event: "22:08 in 5h 20m" today or "FRI 18:48" later, over its title. A long title drops to the
// smaller font before it's cut ("…"). More Info: the event after, or for a trip its airports' forecasts (trip.c).
static void card(GContext *ctx, const FaceState *st, const Palette *pal) {
  Event e;
  if (!data_event(st->now, 0, &e)) return;
  GRect r = spot_box(SPOT_CARD, st);
  int title_room = r.size.w - 2 * PAD;
  const GRect rows[] = { GRect(r.origin.x + PAD, r.origin.y + 2, title_room, 20),
                         GRect(r.origin.x + PAD, r.origin.y + 20, title_room, 28) };
  Leg leg;
  bool trip = st->more && data_leg(e.start, 0, &leg);
  if (st->more && !trip) data_event(st->now, 1, &e);
  char when[32], clock[8];
  text_clock(e.start, clock, sizeof(clock));
  struct tm now = *localtime(&st->now);
  struct tm *day = localtime(&e.start);
  int left = (int)(e.start - st->now);
  if (day->tm_yday == now.tm_yday && day->tm_year == now.tm_year) {
    char span[12];
    text_countdown(left, span, sizeof(span));
    snprintf(when, sizeof(when), "%s in %s", clock, span);
  } else {
    strftime(when, sizeof(when), "%a ", day);
    for (char *c = when; *c; c++) if (*c >= 'a' && *c <= 'z') *c -= 32;
    strncat(when, clock, sizeof(when) - strlen(when) - 1);
  }
  GFont title = text_w(e.title, text_title()) <= title_room ? text_title() : text_small();
  outline(ctx, r, 8, left <= SOON ? pal->soon : pal->outline);
  int airports = trip ? trip_forecast(ctx, &e, rows, pal) : 0;
  if (airports > 1) return; // both rows are taken
  graphics_context_set_text_color(ctx, pal->text);
  text_in(ctx, when, text_small(), rows[0]);
  if (!airports) trip_title(ctx, &e, title, rows[1], pal);
}

// The hour and minute hands' colour; they never dim (palette.h).
static GColor hand_color(const FaceState *st) {
  switch ((HandColor)(st->options >> OPT_HANDS_SHIFT & OPT_HANDS_MASK)) {
    case HANDS_YELLOW: return GColorYellow;
    case HANDS_WHITE: return GColorWhite;
    case HANDS_AUTO: return st->lit ? GColorChromeYellow : GColorWhite;
    default: return GColorChromeYellow;
  }
}

void draw_face(GContext *ctx, GRect bounds, const FaceState *st) {
  graphics_context_set_fill_color(ctx, GColorBlack);
  graphics_fill_rect(ctx, bounds, 0, GCornerNone);
  const Palette *pal = palette(st->more);

  for (Spot s = SPOT_TOP; s <= SPOT_RIGHT; s++) pill(ctx, s, st, pal);
  // When the system draws over the bottom of the screen (pebble.h UnobstructedArea), the card and icons
  // give way rather than being half covered.
  if (!st->obstructed) {
    if (st->layout[SPOT_CARD] == COMP_EVENT) card(ctx, st, pal);
    if (st->options & OPT_ICONS) icons_draw(ctx, GPoint(bounds.size.w / 2, ICON_Y), st);
  }

  struct tm local = *localtime(&st->now);
  char zone[4];
  int offset;
  data_zone(st->now, zone, sizeof(zone), &offset);
  int zone_seconds = (int)(((st->now + offset) % 86400 + 86400) % 86400);
  hands_ring(ctx, bounds, zone_seconds, (RingStyle)(st->options >> OPT_RING_SHIFT & OPT_RING_MASK), pal->ring,
             pal->local);
  if (!st->hands_hidden) {
    hands_draw(ctx, bounds, &local, zone_seconds, st->options & OPT_SECONDS, hand_color(st), st->options & OPT_BOLD);
  }
}
