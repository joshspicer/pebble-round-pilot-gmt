#pragma once
#include <pebble.h>
#include "palette.h"

// Text: fonts, measuring, and the strings the watch writes itself (clock times and countdowns).
void text_init(void);
GFont text_small(void);   // pills and the card's "when" line
GFont text_title(void);   // the card's title

// Width as the watch will draw it. The Hybrid can't measure text, so FacePills.swift estimates widths
// from photos; PebbleOS can (graphics_text_layout_get_content_size), so everything here fits by measuring.
int text_w(const char *s, GFont f);
// Text centred in r (text_small or text_title).
void text_in(GContext *ctx, const char *s, GFont f, GRect r);

// The airport line shortened by measured width, in FacePills.airportLine's order.
void text_fit_wx(char *text, int room);
// Cuts s to fit `room` in f, at a word boundary if it can, ending in "…".
void text_ellipsize(char *s, GFont f, int room);
// Drops trailing " · part"s until the line fits (More Info's airport line: the dew point goes first).
void text_fit_tail(char *text, int room);
// The airport line centred in r with each word in its own colour: flight categories in theirs, the
// separators dimmed, the whole line grey when `stale` or once the report is old ("KPAE -").
void text_wx(GContext *ctx, const char *text, GRect r, bool stale, const Palette *pal);

// "14:30" or "2:30", as the watch's 12/24-hour setting says.
void text_clock(time_t t, char *out, size_t size);
// Time left, exactly: "5h 20m", "5h", "42m", "1m".
void text_countdown(int seconds, char *out, size_t size);
// Expands the phone's time tokens in a pill: "@<unix>" → a clock time, "^<unix>" → how long ago
// ("KPAE ^<observed>" → "KPAE 12m"), "~<unix>" → the time left until
// then ("RAIN ~1797480000" → "RAIN 1h 40m", or if that doesn't fit `room`, "RAIN 1h40m", then "RAIN 2h").
void text_expand(char *s, size_t size, time_t now, int room);
