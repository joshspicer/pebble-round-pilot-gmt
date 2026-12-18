#include "text.h"
#include <stdlib.h>
#include <string.h>

#define SEP "\xc2\xb7" // "·"

static GFont s_small, s_title;

void text_init(void) {
  s_small = fonts_get_system_font(FONT_KEY_GOTHIC_18_BOLD);
  s_title = fonts_get_system_font(FONT_KEY_GOTHIC_24_BOLD);
}

GFont text_small(void) { return s_small; }
GFont text_title(void) { return s_title; }

int text_w(const char *s, GFont f) {
  return graphics_text_layout_get_content_size(s, f, GRect(0, 0, 400, 40), GTextOverflowModeFill,
                                               GTextAlignmentLeft).w;
}

// The box that centres a line of f vertically in r. Gothic glyphs sit low in their line box, so it's
// lifted: 4 px for Gothic 18 (line 18), which centres capitals in a pill (7 px above, 8 below, measured
// from emulator screenshots), and 6 for Gothic 24 (line 24).
static GRect line_box(GRect r, GFont f) {
  int line_h = f == s_title ? 24 : 18, lift = f == s_title ? 6 : 4;
  return GRect(r.origin.x, r.origin.y + (r.size.h - line_h) / 2 - lift, r.size.w, line_h + 4);
}

void text_in(GContext *ctx, const char *s, GFont f, GRect r) {
  graphics_draw_text(ctx, s, f, line_box(r, f), GTextOverflowModeFill, GTextAlignmentCenter, NULL);
}

// VFR drops the ceiling first, other categories the wind; the trend ("> IFR 15Z") goes last.
void text_fit_wx(char *text, int room) {
  char base[96] = "", trend[32] = "", seg[3][32];
  char *gt = strstr(text, " > ");
  if (gt) { strncpy(trend, gt + 3, sizeof(trend) - 1); *gt = '\0'; }
  strncpy(base, text, sizeof(base) - 1);
  int n = 0;
  for (char *p = base; p && n < 3;) {
    char *dot = strstr(p, " " SEP " ");
    if (dot) *dot = '\0';
    strncpy(seg[n], p, sizeof(seg[n]) - 1);
    seg[n++][sizeof(seg[0]) - 1] = '\0';
    p = dot ? dot + 4 : NULL;
  }
  for (;;) {
    text[0] = '\0';
    for (int i = 0; i < n; i++) {
      if (i) strcat(text, " " SEP " ");
      strcat(text, seg[i]);
    }
    if (trend[0]) { strcat(text, " > "); strcat(text, trend); }
    if (text_w(text, s_small) <= room) return;
    if (n > 1) {
      if (!strcmp(seg[0], "VFR") && n == 3) memmove(seg[1], seg[2], sizeof(seg[0]));
      n--;
    } else if (trend[0]) {
      trend[0] = '\0';
    } else {
      return;
    }
  }
}

// Aviation's usual category colours: VFR green, MVFR blue, IFR red, LIFR magenta (palette.c shades).
static GColor word_color(const char *w, bool stale, const Palette *pal) {
  if (stale) return pal->muted;
  if (!strcmp(w, "VFR")) return pal->vfr;
  if (!strcmp(w, "MVFR")) return pal->mvfr;
  if (!strcmp(w, "IFR")) return pal->ifr;
  if (!strcmp(w, "LIFR")) return pal->lifr;
  if (!strcmp(w, SEP) || !strcmp(w, ">") || !strcmp(w, "-")) return pal->muted;
  return pal->text;
}

void text_ellipsize(char *s, GFont f, int room) {
  if (text_w(s, f) <= room) return;
  size_t len = strlen(s);
  while (len > 0) {
    // Back off a word if one ends within the last third, else a character (not mid UTF-8 sequence).
    char *space = strrchr(s, ' ');
    if (space && space > s && (size_t)(space - s) * 3 > len * 2) len = space - s;
    else do len--; while (len > 0 && (s[len] & 0xC0) == 0x80);
    s[len] = '\0';
    char with[96];
    snprintf(with, sizeof(with), "%s\xe2\x80\xa6", s); // "…"
    if (text_w(with, f) <= room) { strcpy(s, with); return; }
  }
}

void text_fit_tail(char *text, int room) {
  char *dot;
  while (text_w(text, s_small) > room && (dot = strstr(text, " " SEP " ")) != NULL) {
    char *last = dot;
    while ((dot = strstr(last + 1, " " SEP " ")) != NULL) last = dot;
    *last = '\0';
  }
}

void text_wx(GContext *ctx, const char *text, GRect r, bool stale, const Palette *pal) {
  char words[96];
  strncpy(words, text, sizeof(words) - 1);
  words[sizeof(words) - 1] = '\0';
  size_t len = strlen(words);
  stale = stale || (len >= 2 && !strcmp(words + len - 2, " -"));
  int space = text_w("x x", s_small) - text_w("xx", s_small);
  // Measure word by word, then draw them centred as one line.
  int total = 0, count = 0;
  for (char *w = strtok(words, " "); w; w = strtok(NULL, " "), count++) total += text_w(w, s_small);
  total += space * (count - 1);
  strncpy(words, text, sizeof(words) - 1);
  GRect box = line_box(r, s_small);
  int x = r.origin.x + (r.size.w - total) / 2;
  for (char *w = strtok(words, " "); w; w = strtok(NULL, " ")) {
    int ww = text_w(w, s_small);
    graphics_context_set_text_color(ctx, word_color(w, stale, pal));
    graphics_draw_text(ctx, w, s_small, GRect(x, box.origin.y, ww + 4, box.size.h), GTextOverflowModeFill,
                       GTextAlignmentLeft, NULL);
    x += ww + space;
  }
}

void text_clock(time_t t, char *out, size_t size) {
  strftime(out, size, clock_is_24h_style() ? "%H:%M" : "%l:%M", localtime(&t));
  if (out[0] == ' ') memmove(out, out + 1, strlen(out));
}

// "42m", "5h", "5h 20m".
static void span(int minutes, char *out, size_t size) {
  if (minutes < 60) snprintf(out, size, "%dm", minutes);
  else if (minutes % 60 == 0) snprintf(out, size, "%dh", minutes / 60);
  else snprintf(out, size, "%dh %dm", minutes / 60, minutes % 60);
}

// Minutes rounded up, so "1m" until it's time (the Hybrid's 10-minute and whole-hour steps were there to
// spare the e-ink; this screen redraws anyway).
void text_countdown(int seconds, char *out, size_t size) {
  int minutes = (seconds + 59) / 60;
  span(minutes < 1 ? 1 : minutes, out, size);
}

// How long ago, rounded down: "0m", "12m", "1h 5m".
static void age(int seconds, char *out, size_t size) { span(seconds > 0 ? seconds / 60 : 0, out, size); }

void text_expand(char *s, size_t size, time_t now, int room) {
  char *tok = strpbrk(s, "@~^");
  if (!tok) return;
  char kind = *tok, *end, value[12], rest[32];
  time_t t = (time_t)strtol(tok + 1, &end, 10);
  strncpy(rest, end, sizeof(rest) - 1);
  rest[sizeof(rest) - 1] = '\0';
  if (kind == '@') text_clock(t, value, sizeof(value));
  else if (kind == '^') age((int)(now - t), value, sizeof(value));
  else text_countdown((int)(t - now), value, sizeof(value));
  snprintf(tok, size - (tok - s), "%s%s", value, rest);
  if (kind != '~' || text_w(s, s_small) <= room) return;
  // Too wide: "1h40m", then whole hours rounded up ("2h").
  char *gap = strchr(value, ' ');
  if (gap) memmove(gap, gap + 1, strlen(gap));
  snprintf(tok, size - (tok - s), "%s%s", value, rest);
  if (text_w(s, s_small) <= room) return;
  snprintf(value, sizeof(value), "%dh", (int)(t - now + 3599) / 3600);
  snprintf(tok, size - (tok - s), "%s%s", value, rest);
}
