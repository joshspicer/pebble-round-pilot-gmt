#include "icons.h"
#include "data.h"
#include "palette.h"

// The status icons of apps/ataglance (art/icons.swift draws the Hybrid's bitmaps), as vector shapes in
// a 16 × 16 box: alarm, focus, low phone battery, low watch battery (README.md `icons`), then "no phone",
// which the watch adds itself. The low-battery level bar is red: the one thing to notice.
#define SIZE 16
#define GAP 8

typedef void (*IconFn)(GContext *ctx, GPoint o);

static GColor s_color; // this draw's icon colour (palette.c), for the filled shapes

static void alarm(GContext *ctx, GPoint o) {
  graphics_draw_circle(ctx, GPoint(o.x + 8, o.y + 9), 6);
  graphics_draw_line(ctx, GPoint(o.x + 8, o.y + 9), GPoint(o.x + 8, o.y + 5));
  graphics_draw_line(ctx, GPoint(o.x + 8, o.y + 9), GPoint(o.x + 11, o.y + 9));
  graphics_draw_line(ctx, GPoint(o.x + 1, o.y + 3), GPoint(o.x + 4, o.y));
  graphics_draw_line(ctx, GPoint(o.x + 15, o.y + 3), GPoint(o.x + 12, o.y));
}

static void focus(GContext *ctx, GPoint o) {
  // A crescent moon: a disc with a black one over its upper right.
  graphics_context_set_fill_color(ctx, s_color);
  graphics_fill_circle(ctx, GPoint(o.x + 8, o.y + 8), 7);
  graphics_context_set_fill_color(ctx, GColorBlack);
  graphics_fill_circle(ctx, GPoint(o.x + 12, o.y + 5), 6);
}

static void phone_outline(GContext *ctx, GPoint o) {
  graphics_draw_round_rect(ctx, GRect(o.x + 3, o.y, 10, 16), 2);
}

static void low_bar(GContext *ctx, GRect r) {
  graphics_context_set_fill_color(ctx, GColorRed);
  graphics_fill_rect(ctx, r, 0, GCornerNone);
}

static void phone_low(GContext *ctx, GPoint o) {
  phone_outline(ctx, o);
  low_bar(ctx, GRect(o.x + 5, o.y + 11, 6, 3));
}

static void watch_low(GContext *ctx, GPoint o) {
  graphics_draw_line(ctx, GPoint(o.x + 5, o.y), GPoint(o.x + 11, o.y));
  graphics_draw_line(ctx, GPoint(o.x + 5, o.y + 15), GPoint(o.x + 11, o.y + 15));
  graphics_draw_circle(ctx, GPoint(o.x + 8, o.y + 8), 5);
  low_bar(ctx, GRect(o.x + 6, o.y + 9, 5, 2));
}

static void no_phone(GContext *ctx, GPoint o) {
  phone_outline(ctx, o);
  graphics_draw_line(ctx, GPoint(o.x, o.y + 15), GPoint(o.x + 15, o.y));
}

void icons_draw(GContext *ctx, GPoint centre, const FaceState *st) {
  s_color = palette(st->more)->icon;
  IconFn shown[5];
  int n = 0;
  if (data_has_icon("alarm") || st->alarm) shown[n++] = alarm;
  if (data_has_icon("focus")) shown[n++] = focus;
  if (data_has_icon("phone_low")) shown[n++] = phone_low;
  if (data_has_icon("watch_low") || st->watch_low) shown[n++] = watch_low;
  if (!st->phone) shown[n++] = no_phone;
  graphics_context_set_stroke_color(ctx, s_color);
  graphics_context_set_stroke_width(ctx, 2);
  int x = centre.x - (n * SIZE + (n - 1) * GAP) / 2;
  for (int i = 0; i < n; i++, x += SIZE + GAP) shown[i](ctx, GPoint(x, centre.y));
}

void icons_sun(GContext *ctx, GPoint o, bool rise, GColor color) {
  graphics_context_set_fill_color(ctx, color);
  graphics_fill_circle(ctx, GPoint(o.x + 6, o.y + 9), 4);
  graphics_context_set_fill_color(ctx, GColorBlack);
  graphics_fill_rect(ctx, GRect(o.x, o.y + 10, 13, 5), 0, GCornerNone);
  graphics_context_set_stroke_color(ctx, color);
  graphics_context_set_stroke_width(ctx, 1);
  graphics_draw_line(ctx, GPoint(o.x, o.y + 10), GPoint(o.x + 12, o.y + 10));
  int tip = rise ? o.y : o.y + 3, base = rise ? o.y + 3 : o.y;
  graphics_draw_line(ctx, GPoint(o.x + 3, base), GPoint(o.x + 6, tip));
  graphics_draw_line(ctx, GPoint(o.x + 6, tip), GPoint(o.x + 9, base));
}
