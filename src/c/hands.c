#include "hands.h"
#include <stdlib.h>

// The hands, drawn last so they sit over the pills. Angles use the SDK's
// TRIG_MAX_ANGLE (a full turn) with sin_lookup/cos_lookup (pebble.h); 0 is 12 o'clock.
//
// GMT hand: one turn in 24 hours, in UTC or the second zone the settings pick (data.c data_zone, named by
// draw.c zone_name). It reads against a 24-hour chapter ring at the edge, 24 at the top as on a GMT
// watch's bezel, in a shade of the hand's colour so the two read as a pair.
#define SECOND_COLOR GColorRed
#define HOUR_LEN 64
#define MINUTE_LEN 104
#define GMT_LEN 106
#define SECOND_LEN 110
#define SECOND_TAIL 20
#define HAND_W 7        // the hands read first: full brightness, black keylines, a touch heavier
#define BOLD_W 10       // bolder, for a glance without the backlight
#define GMT_W 3
#define SECOND_W 2
#define KEYLINE 2       // black edge each side of a hand, so it stands off the text it crosses

static GPoint at(GPoint c, int32_t angle, int len) {
  return GPoint(c.x + sin_lookup(angle) * len / TRIG_MAX_RATIO, c.y - cos_lookup(angle) * len / TRIG_MAX_RATIO);
}

static void line(GContext *ctx, GPoint c, int32_t angle, int from, int to) {
  graphics_draw_line(ctx, at(c, angle, from), at(c, angle, to));
}

// A hand from `from` to `to` px along `angle`: black first, wider, then its colour.
static void hand(GContext *ctx, GPoint c, int32_t angle, int from, int to, int width, GColor color) {
  graphics_context_set_stroke_color(ctx, GColorBlack);
  graphics_context_set_stroke_width(ctx, width + 2 * KEYLINE);
  line(ctx, c, angle, from, to);
  graphics_context_set_stroke_color(ctx, color);
  graphics_context_set_stroke_width(ctx, width);
  line(ctx, c, angle, from, to);
}

static void dot(GContext *ctx, GPoint p, int r, GColor color) {
  graphics_context_set_fill_color(ctx, GColorBlack);
  graphics_fill_circle(ctx, p, r + KEYLINE);
  graphics_context_set_fill_color(ctx, color);
  graphics_fill_circle(ctx, p, r);
}

// The chapter ring. 24-hour (RING_GMT): even hours as numerals ("24" at the top, as on a GMT bezel), odd
// hours as dots; RING_GMT_HOUR keeps only the numeral of the hour the GMT hand is in, in its colour. The local
// styles add the 12-hour dial of the hour and minute hands, in `local` (their amber), at every other dot:
// a tick or a numeral (1-12). The GMT hour's numeral shows in every style but the first, and wins its place;
// with `lit_hour` it does in the first too.
// Each numeral sits so its box is RIM px from the centre at its outermost point, so all of them hug the edge
// evenly; a black pad behind each cuts a clean gap where a pill's outline comes close.
#define RIM 126         // the numerals' outer edge, px from the centre
#define DIGIT_H 10      // Gothic 14 bold digits, cap height
#define DIGIT_LIFT 5    // Gothic's line box puts the digits this far below its top
#define DOT_R 1
#define TICK_LEN 8      // a local hour's tick, in from the rim

static GFont s_digits;

static void numeral(GContext *ctx, GPoint c, int32_t a, int n, GColor color) {
  char s[3];
  snprintf(s, sizeof(s), "%d", n);
  int w = graphics_text_layout_get_content_size(s, s_digits, GRect(0, 0, 40, 20), GTextOverflowModeFill,
                                                GTextAlignmentLeft).w;
  // How far the box reaches out along this angle: half its width across, half its height up or down.
  int reach = (abs(sin_lookup(a)) * w / 2 + abs(cos_lookup(a)) * DIGIT_H / 2) / TRIG_MAX_RATIO;
  GPoint m = at(c, a, RIM - reach);
  GRect box = GRect(m.x - w / 2, m.y - DIGIT_H / 2, w, DIGIT_H);
  graphics_context_set_fill_color(ctx, GColorBlack);
  graphics_fill_rect(ctx, grect_inset(box, GEdgeInsets(-2)), 2, GCornersAll);
  graphics_context_set_text_color(ctx, color);
  graphics_draw_text(ctx, s, s_digits, GRect(box.origin.x - 2, box.origin.y - DIGIT_LIFT, w + 4, 20),
                     GTextOverflowModeFill, GTextAlignmentCenter, NULL);
}

static void ring(GContext *ctx, GPoint c, RingStyle style, int gmt_hour, bool lit_hour, GColor gmt, GColor local) {
  if (!s_digits) s_digits = fonts_get_system_font(FONT_KEY_GOTHIC_14_BOLD);
  for (int h = 1; h <= 24; h++) {
    int32_t a = TRIG_MAX_ANGLE * (h % 24) / 24;
    bool now = h == gmt_hour && (lit_hour || style != RING_GMT);
    if (now || (style == RING_GMT && h % 2 == 0)) {
      numeral(ctx, c, a, h, now ? GMT_COLOR : gmt);
    } else if (style == RING_LOCAL_TICKS && h % 2 == 0) {
      graphics_context_set_stroke_color(ctx, local);
      graphics_context_set_stroke_width(ctx, 2);
      graphics_draw_line(ctx, at(c, a, RIM - TICK_LEN), at(c, a, RIM - 1));
    } else if (style == RING_LOCAL_NUMERALS && h % 2 == 0) {
      numeral(ctx, c, a, h / 2, local);
    } else {
      graphics_context_set_fill_color(ctx, gmt);
      graphics_fill_circle(ctx, at(c, a, RIM - 3), DOT_R);
    }
  }
}

void hands_ring(GContext *ctx, GRect bounds, int zone_seconds, RingStyle style, bool lit_hour, GColor ring_color,
                GColor local_color) {
  int hour = zone_seconds / 3600 % 24;
  ring(ctx, grect_center_point(&bounds), style, hour ? hour : 24, lit_hour, ring_color, local_color);
}

void hands_draw(GContext *ctx, GRect bounds, const struct tm *local, int zone_seconds, bool seconds, GColor color,
                bool bold) {
  GPoint c = grect_center_point(&bounds);

  // GMT: under the hour and minute hands, thin, with a round tip (it's the one that reads the ring).
  int32_t gmt = TRIG_MAX_ANGLE * (zone_seconds / 60) / 1440;
  hand(ctx, c, gmt, 0, GMT_LEN, GMT_W, GMT_COLOR);
  dot(ctx, at(c, gmt, GMT_LEN), 4, GMT_COLOR);

  int w = bold ? BOLD_W : HAND_W;
  hand(ctx, c, TRIG_MAX_ANGLE * ((local->tm_hour % 12) * 60 + local->tm_min) / 720, 0, HOUR_LEN, w, color);
  hand(ctx, c, TRIG_MAX_ANGLE * local->tm_min / 60, 0, MINUTE_LEN, w, color);
  dot(ctx, c, w / 2 + 5, color);

  if (seconds) {
    int32_t s = TRIG_MAX_ANGLE * local->tm_sec / 60;
    hand(ctx, c, s + TRIG_MAX_ANGLE / 2, 0, SECOND_TAIL, SECOND_W, SECOND_COLOR); // counterweight
    hand(ctx, c, s, 0, SECOND_LEN, SECOND_W, SECOND_COLOR);
    graphics_context_set_fill_color(ctx, SECOND_COLOR);
    graphics_fill_circle(ctx, c, 3);
  }
}
