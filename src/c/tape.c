#include "tape.h"
#include "data.h"
#include <stdio.h>

// The forecast tape: the airport's TAF as a strip of flight categories from now (its left end) to a few
// hours ahead, with Zulu hours above it, a tick at the next event, and a bare track where the forecast stops.
// More Info stretches it to a day (pkjs/pills.js `tape` sends the categories).
#define REST_HOURS 6
#define MORE_HOURS 24
#define LABEL_GAP 26    // px from one hour label to the next, at least ("18Z" in Gothic 14 bold is ~20)
#define LABEL_Y (-1)    // Gothic 14 puts its digits 4 px below the top of its box: these sit at y 3–13
#define BAR_Y 16        // the strip, below the labels and inside the pill's outline
#define BAR_H 5
#define TICK 2          // how far a moment's tick stands out of the strip
#define MAX_SPANS 12

static int hours(bool more) { return more ? MORE_HOURS : REST_HOURS; }

// The fewest hours, of 1, 2, 3, 6 or 12 (so they land on the same UTC hours each day), that are `gap` px apart.
static int every(int width, int span_s, int gap) {
  static const int kSteps[] = { 1, 2, 3, 6, 12 };
  for (size_t i = 0; i < ARRAY_LENGTH(kSteps); i++) {
    if (kSteps[i] * width * 3600 / span_s >= gap) return kSteps[i];
  }
  return kSteps[ARRAY_LENGTH(kSteps) - 1];
}

bool tape_shows(time_t now, bool more) {
  Span s[1];
  return data_spans(SLOT_TAPE, now, now + hours(more) * 3600, s, 1) > 0;
}

void tape_draw(GContext *ctx, GRect r, int width, time_t now, bool more, const Palette *pal) {
  int span_s = hours(more) * 3600, x0 = r.origin.x + (r.size.w - width) / 2, y = r.origin.y;
  time_t end = now + span_s;
#define X(t) (x0 + (int)((int64_t)((t) - now) * width / span_s))
  // The track, where the forecast doesn't reach; the categories over it.
  graphics_context_set_fill_color(ctx, pal->muted);
  graphics_fill_rect(ctx, GRect(x0, y + BAR_Y + BAR_H / 2, width, 1), 0, GCornerNone);
  Span s[MAX_SPANS];
  int n = data_spans(SLOT_TAPE, now, end, s, MAX_SPANS);
  for (int i = 0; i < n; i++) {
    GColor c;
    if (!palette_category(pal, s[i].text, &c)) c = pal->muted;
    graphics_context_set_fill_color(ctx, c);
    graphics_fill_rect(ctx, GRect(X(s[i].from), y + BAR_Y, X(s[i].to) - X(s[i].from), BAR_H), 0, GCornerNone);
  }

  // Every `step` hours of UTC, as many as fit labels apart, cut the strip and carry a label.
  int step = every(width, span_s, LABEL_GAP);
  GFont font = fonts_get_system_font(FONT_KEY_GOTHIC_14_BOLD);
  graphics_context_set_text_color(ctx, pal->text);
  for (time_t t = (now / 3600 + 1) * 3600; t < end; t += 3600) {
    int x = X(t), zulu = (int)(t / 3600 % 24);
    if (zulu % step) continue;
    graphics_context_set_fill_color(ctx, GColorBlack);
    graphics_fill_rect(ctx, GRect(x, y + BAR_Y, 1, BAR_H), 0, GCornerNone);
    char label[4];
    snprintf(label, sizeof(label), "%02dZ", zulu);
    GSize size = graphics_text_layout_get_content_size(label, font, GRect(0, 0, 40, 20), GTextOverflowModeFill,
                                                       GTextAlignmentLeft);
    if (x - size.w / 2 < x0 || x + size.w / 2 > x0 + width) continue;
    graphics_draw_text(ctx, label, font, GRect(x - size.w / 2, y + LABEL_Y, size.w, 16), GTextOverflowModeFill,
                       GTextAlignmentLeft, NULL);
  }

  // Moments as ticks standing out of the strip, clear of the labels: now at the left end, and the next
  // event if it comes before the right one.
  graphics_context_set_fill_color(ctx, pal->text);
  graphics_fill_rect(ctx, GRect(x0, y + BAR_Y - TICK, 2, BAR_H + 2 * TICK), 0, GCornerNone);
  Event e;
  if (data_event(now, 0, &e) && e.start < end) {
    graphics_fill_rect(ctx, GRect(X(e.start), y + BAR_Y - TICK, 2, BAR_H + 2 * TICK), 0, GCornerNone);
  }
#undef X
}
