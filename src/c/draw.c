#include "draw.h"
#include "data.h"
#include "digits.h"
#include "hands.h"
#include "icons.h"
#include "palette.h"
#include "picks.h"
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
// With the time in digits the spots stack in rows instead, the digits between the wide pill and the side pills
// (catalog.js `digital` has them with every spot in use). Rows with no spot in use close up, and the stack
// centres on the screen as far as the status icons under it allow.
typedef enum { ROW_TOP, ROW_WIDE, ROW_TIME, ROW_SIDES, ROW_CARD, ROW_COUNT } Row;
static const uint8_t kRowH[ROW_COUNT] = { PILL_H, PILL_H, 44, PILL_H, 50 };
static const uint8_t kRow[SPOT_COUNT] = { ROW_TOP, ROW_WIDE, ROW_SIDES, ROW_SIDES, ROW_CARD };
#define STACK_TOP 24
#define STACK_BOTTOM 212
#define GAP_MAX 8
#define SIDE_IN 11          // the side pills this much nearer each other: there's no hub between them
#define REACH 113           // px from the centre a row may reach, clear of the ring's numerals
#define TIME_REACH 118      // the digits a little further: they pass between the numerals
#define ZONE_GAP 8          // between the digits and the GMT time
#define ZONE_LINE 20        // the GMT time's two lines, each this high
#define ICON_Y 222
#define ICON_ROOM 96        // between the 14 and 10 numerals (hands.c RIM) at this height
#define ZONE_BOX GRect(110, 13, 40, 18) // between the 24 and the top pill
#define ZONE_ASIDE (40 * 60) // the GMT hand is over it this long either side of midnight there
#define ZONE_SHIFT 26
#define SOON (15 * 60)      // the card turns amber this close to its event

void draw_init(void) { text_init(); }

static void outline(GContext *ctx, GRect r, int radius, GColor c) {
  graphics_context_set_stroke_color(ctx, c);
  graphics_context_set_stroke_width(ctx, STROKE);
  graphics_draw_round_rect(ctx, r, radius);
}

static bool digital(const FaceState *st) { return (st->options >> OPT_TIME_SHIFT & OPT_TIME_MASK) == TIME_DIGITAL; }

static int isqrt(int n) {
  int r = 0;
  while ((r + 1) * (r + 1) <= n) r++;
  return r;
}

static bool row_used(Row row, const FaceState *st) {
  if (row == ROW_TIME) return true;
  for (Spot s = 0; s < SPOT_COUNT; s++) if (kRow[s] == row && st->layout[s]) return true;
  return false;
}

// Where a row of the digital stack starts, px from the top.
static int row_y(Row row, const FaceState *st) {
  int rows = 0, height = 0, before = 0, above = 0;
  for (Row r = 0; r < ROW_COUNT; r++) {
    if (!row_used(r, st)) continue;
    rows++;
    height += kRowH[r];
    if (r < row) { above++; before += kRowH[r]; }
  }
  int gap = rows > 1 ? (STACK_BOTTOM - STACK_TOP - height) / (rows - 1) : 0;
  if (gap > GAP_MAX) gap = GAP_MAX;
  height += gap * (rows - 1);
  int top = (PBL_DISPLAY_HEIGHT - height) / 2;
  if (top + height > STACK_BOTTOM) top = STACK_BOTTOM - height;
  return top + before + above * gap;
}

// The width that keeps a box at y, h high, within `reach` of the centre, its ends rounded by `radius`.
static int width_at(int y, int h, int radius, int reach) {
  int c = PBL_DISPLAY_HEIGHT / 2, up = c - (y + radius), down = y + h - radius - c, edge = up > down ? up : down;
  int r = reach - radius;
  return edge < r ? 2 * (isqrt(r * r - edge * edge) + radius) : 0;
}

static int room(Spot s, GRect box);

// Whether a side pill has nothing to show just now (it's dry, say).
static bool blank(Spot s, const FaceState *st) {
  Piece p;
  return !comp_piece(st->shown[s], s, st, room(s, kSpots[s]), &p);
}

// Under the digits, a side pill on its own goes in the middle.
static GRect digital_box(Spot s, const FaceState *st) {
  GRect b = kSpots[s];
  b.origin.y = row_y(kRow[s], st);
  if ((s == SPOT_LEFT || s == SPOT_RIGHT) && blank(s == SPOT_LEFT ? SPOT_RIGHT : SPOT_LEFT, st)) {
    b.origin.x = (PBL_DISPLAY_WIDTH - b.size.w) / 2;
  } else if (s == SPOT_LEFT) b.origin.x += SIDE_IN;
  else if (s == SPOT_RIGHT) b.origin.x -= SIDE_IN;
  else if (s != SPOT_CARD) {
    int w = width_at(b.origin.y, PILL_H, PILL_H / 2, REACH);
    if (w < b.size.w) b.size.w = w;
    b.origin.x = (PBL_DISPLAY_WIDTH - b.size.w) / 2;
  }
  return b;
}

// Where spot s goes in this layout. It moves with what's configured, not with what has data, so a pill
// doesn't jump when its data comes and goes.
static GRect spot_box(Spot s, const FaceState *st) {
  if (digital(st)) return digital_box(s, st);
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
  return box.size.w - 2 * (s == SPOT_LEFT || s == SPOT_RIGHT ? END_ROOM : PAD);
}

// One pill: its complication fitted to the spot, drawn in an outline. The top pill is sized to what it holds.
static void pill(GContext *ctx, Spot s, const FaceState *st, const Palette *pal) {
  Piece p;
  GRect r = spot_box(s, st);
  if (!comp_piece(st->shown[s], s, st, room(s, r), &p)) return;
  if (s == SPOT_TOP) {
    int w = piece_width(&p) + 2 * PAD + 8;
    w = w < TOP_MIN_W ? TOP_MIN_W : w > r.size.w ? r.size.w : w;
    r = GRect(PBL_DISPLAY_WIDTH / 2 - w / 2, r.origin.y, w, PILL_H);
  }
  outline(ctx, r, PILL_H / 2, pal->outline);
  piece_draw(ctx, &p, r, pal);
}

// The card's two rows.
static GRect card_row(GRect r, int i) {
  return i ? GRect(r.origin.x + PAD, r.origin.y + 20, r.size.w - 2 * PAD, 28) : GRect(r.origin.x + PAD, r.origin.y + 2, r.size.w - 2 * PAD, 20);
}

// The next event: "22:08 in 5h 20m" today or "FRI 18:48" later, over its title. A long title drops to the
// smaller font before it's cut ("…"). More Info: the event after, or for a trip its airports' forecasts (trip.c).
static void card(GContext *ctx, const FaceState *st, const Palette *pal) {
  Event e;
  if (!data_event(st->now, 0, &e)) return;
  GRect r = spot_box(SPOT_CARD, st);
  int title_room = r.size.w - 2 * PAD;
  const GRect rows[] = { card_row(r, 0), card_row(r, 1) };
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

// One of the wearer's complications that has more to say than fits on one line: a time over what it's of, or its words on two lines.
static bool card_pick(GContext *ctx, const FaceState *st, const Palette *pal) {
  GRect r = spot_box(SPOT_CARD, st);
  int space = room(SPOT_CARD, r);
  Pick pick;
  if (st->shown[SPOT_CARD] != COMP_PICKS || !picks_text(data_text(SLOT_PICKS), SPOT_CARD, st->now, &pick)) return false;
  char *second = pick.text + pick.title;
  if (!pick.title) {
    if (pick.clock || text_w(pick.text, text_small()) <= space) return false;
    for (char *c = pick.text; (c = strchr(c, ' ')); c++) { // as many words on the first as fit
      *c = '\0';
      bool fits = text_w(pick.text, text_small()) <= space;
      *c = ' ';
      if (!fits) break;
      second = c + 1;
    }
    if (second == pick.text) return false;
  }
  second[-1] = '\0';
  GFont f = pick.title && text_w(second, text_title()) <= space ? text_title() : text_small();
  text_ellipsize(second, f, space);
  outline(ctx, r, 8, pal->outline);
  graphics_context_set_text_color(ctx, pal->text);
  text_in(ctx, pick.text, text_small(), card_row(r, 0));
  text_in(ctx, second, f, card_row(r, 1));
  return true;
}

// What else the card can show, on one line, in the larger font if it fits.
static void card_line(GContext *ctx, const FaceState *st, const Palette *pal) {
  GRect r = spot_box(SPOT_CARD, st);
  Piece p;
  if (card_pick(ctx, st, pal)) return;
  if (!comp_piece(st->shown[SPOT_CARD], SPOT_CARD, st, room(SPOT_CARD, r), &p)) return;
  outline(ctx, r, 8, pal->outline);
  bool large = p.kind == PIECE_TEXT && !p.stale && !p.warn && text_w(p.text, text_title()) <= room(SPOT_CARD, r);
  graphics_context_set_text_color(ctx, pal->text);
  if (large) text_in(ctx, p.text, text_title(), r);
  else piece_draw(ctx, &p, r, pal);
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

// The time in digits, and beside it the GMT time (or the second zone's) under its name, in the GMT hand's blue.
static void time_row(GContext *ctx, const FaceState *st, const char *zone, int zone_seconds) {
  char clock[8], there[12];
  text_clock(st->now, clock, sizeof(clock));
  snprintf(there, sizeof(there), "%02d:%02d", zone_seconds / 3600, zone_seconds / 60 % 60);
  int y = row_y(ROW_TIME, st), h = kRowH[ROW_TIME], side = text_w(there, text_small());
  const DigitFont *f = digits_fit(GSize(width_at(y, h, 0, TIME_REACH) - ZONE_GAP - side, h));
  int w = digits_w(clock, f);
  int x = (PBL_DISPLAY_WIDTH - w - ZONE_GAP - side) / 2, middle = y + h / 2;
  digits_draw(ctx, clock, f, GPoint(x, middle - f->height / 2), hand_color(st));
  graphics_context_set_text_color(ctx, GMT_COLOR);
  GRect line = GRect(x + w + ZONE_GAP, middle - ZONE_LINE, side, ZONE_LINE);
  text_in(ctx, strcmp(zone, "Z") ? zone : "GMT", text_small(), line);
  line.origin.y += ZONE_LINE;
  text_in(ctx, there, text_small(), line);
}

// Which zone the GMT hand shows, when it isn't UTC: under the 24, or beside the hand while it points there.
static void zone_name(GContext *ctx, const char *zone, int zone_seconds) {
  GRect box = ZONE_BOX;
  if (zone_seconds < ZONE_ASIDE) box.origin.x -= ZONE_SHIFT;
  else if (zone_seconds > 86400 - ZONE_ASIDE) box.origin.x += ZONE_SHIFT;
  graphics_context_set_text_color(ctx, GMT_COLOR);
  graphics_draw_text(ctx, zone, fonts_get_system_font(FONT_KEY_GOTHIC_14_BOLD), box, GTextOverflowModeFill,
                     GTextAlignmentCenter, NULL);
}

// The status icons: the watch's own and, unless the phone's away and what it sent out of date, the phone's
// (ICONS, README.md).
static void icons(GContext *ctx, GPoint top, const FaceState *st, const Palette *pal) {
  int counts[ICON_COUNT] = { 0 };
  icons_watch(st->now, counts);
  if (!counts[ICON_NO_PHONE]) {
    counts[ICON_PHONE_LOW] = data_icon("phone_low");
    counts[ICON_NOTIFICATIONS] = data_icon("notifications");
    counts[ICON_OFFLINE] = data_icon("offline");
    counts[ICON_MUSIC] = data_icon("music");
  }
  icons_draw(ctx, top, ICON_ROOM, pal->icon, counts);
}

void draw_face(GContext *ctx, GRect bounds, const FaceState *st) {
  graphics_context_set_fill_color(ctx, GColorBlack);
  graphics_fill_rect(ctx, bounds, 0, GCornerNone);
  const Palette *pal = palette(st->more);

  for (Spot s = SPOT_TOP; s <= SPOT_RIGHT; s++) pill(ctx, s, st, pal);
  // When the system draws over the bottom of the screen (pebble.h UnobstructedArea), the card and icons
  // give way rather than being half covered.
  if (!st->obstructed) {
    if (st->shown[SPOT_CARD] == COMP_EVENT) card(ctx, st, pal);
    else card_line(ctx, st, pal);
    if (st->options & OPT_ICONS) icons(ctx, GPoint(bounds.size.w / 2, ICON_Y), st, pal);
  }

  struct tm local = *localtime(&st->now);
  char zone[4];
  int offset;
  data_zone(st->now, zone, sizeof(zone), &offset);
  int zone_seconds = (int)(((st->now + offset) % 86400 + 86400) % 86400);
  hands_ring(ctx, bounds, zone_seconds, (RingStyle)(st->options >> OPT_RING_SHIFT & OPT_RING_MASK), digital(st),
             pal->ring, pal->local);
  if (!digital(st) && strcmp(zone, "Z")) zone_name(ctx, zone, zone_seconds);
  if (digital(st)) {
    time_row(ctx, st, zone, zone_seconds);
  } else if (!st->hands_hidden) {
    hands_draw(ctx, bounds, &local, zone_seconds, st->options & OPT_SECONDS, hand_color(st), st->options & OPT_BOLD);
  }
}
