#include "comps.h"
#include "data.h"
#include "draw.h"
#include "icons.h"
#include "picks.h"
#include "tape.h"
#include "text.h"
#include <stdlib.h>
#include <string.h>

// Each complication, at rest and in More Info, fitted to the room its spot gives it: longer wordings first,
// shorter ones when they don't fit, measured as drawn. Adding one: an id here and in pkjs/catalog.js, and a case in comp_piece.
#define SEP " \xc2\xb7 "       // " · "
#define REPORT_MAX_AGE 3300     // an airport report this old is out of date (METARs come hourly; pills.js)
#define SUN_ICON 13             // icons.c icons_sun
#define SUN_GAP 3               // icon to its time
#define SUN_SPACE 12            // sunrise to sunset

static const char *const kIds[COMP_COUNT] = {
  "", "date", "airport", "rain", "temp", "sun", "event", "battery", "steps", "wind",
  "tape", "runway", "picks", "auto",
};

Comp comp_from_id(const char *id, size_t len) {
  for (int c = 1; c < COMP_COUNT; c++) {
    if (strlen(kIds[c]) == len && !strncmp(kIds[c], id, len)) return c;
  }
  return COMP_NONE;
}

static void upcase(char *s) { for (; *s; s++) if (*s >= 'a' && *s <= 'z') *s -= 32; }

static void weekday(time_t t, char *out, size_t size) {
  strftime(out, size, "%a", localtime(&t));
  upcase(out);
}

static bool today(time_t t, time_t now) {
  struct tm a = *localtime(&t), b = *localtime(&now);
  return a.tm_yday == b.tm_yday && a.tm_year == b.tm_year;
}

// The first of `alts` that fits `room`, or the last if none does.
static bool text_piece(Piece *out, int room, const char *const *alts, int n) {
  out->kind = PIECE_TEXT;
  for (int i = 0; i < n; i++) {
    strncpy(out->text, alts[i], sizeof(out->text) - 1);
    out->text[sizeof(out->text) - 1] = '\0';
    if (text_w(out->text, text_small()) <= room) break;
  }
  return out->text[0] != '\0';
}

// "4,210"
static void thousands(int n, char *out, size_t size) {
  if (n >= 1000) snprintf(out, size, "%d,%03d", n / 1000, n % 1000);
  else snprintf(out, size, "%d", n);
}

static bool sun_piece(time_t now, int room, Piece *out) {
  time_t rise, set;
  data_next_sun(now, &rise, &set);
  bool rise_first = rise && (!set || rise < set);
  out->kind = PIECE_SUN;
  out->sun[0] = rise_first ? rise : set;
  out->sun[1] = rise_first ? set : rise;
  out->rise[0] = rise_first;
  out->rise[1] = !rise_first;
  out->suns = out->sun[1] ? 2 : out->sun[0] ? 1 : 0;
  if (out->suns == 2 && piece_width(out) > room) out->suns = 1; // a side pill has room for the next one
  return out->suns > 0;
}

// "THU 17". More Info: sunrise and sunset.
static bool date_piece(const FaceState *st, int room, Piece *out) {
  if (st->more && sun_piece(st->now, room, out)) return true;
  char wd[8], date[16];
  weekday(st->now, wd, sizeof(wd));
  snprintf(date, sizeof(date), "%s %d", wd, localtime(&st->now)->tm_mday);
  return text_piece(out, room, (const char *const[]){ date }, 1);
}

// The METAR line in aviation's colours; More Info carries the report's time ("KPAE ^<observed>"): its age,
// grey past REPORT_MAX_AGE.
static bool airport_piece(const FaceState *st, int room, Piece *out) {
  data_pill(SLOT_WX, st->more, st->now, out->text, sizeof(out->text));
  if (!out->text[0]) return false;
  char *obs = strchr(out->text, '^');
  out->kind = PIECE_WX;
  out->stale = obs && st->now - (time_t)strtol(obs + 1, NULL, 10) >= REPORT_MAX_AGE;
  text_expand(out->text, sizeof(out->text), st->now, room);
  if (obs) text_fit_tail(out->text, room);
  else text_fit_wx(out->text, room);
  return true;
}

// A slot's pill as the phone wrote it, its tokens expanded (text_expand). The phone may give shorter
// wordings after a "|", longest first ("WIND 180@12|180@12"): the first that fits shows. A "!" before
// them all marks one to be careful of (Piece warn).
static bool slot_piece(Slot slot, const FaceState *st, int room, Piece *out) {
  char line[sizeof(out->text)], *alts[5];
  data_pill(slot, st->more, st->now, line, sizeof(line));
  text_expand(line, sizeof(line), st->now, room);
  out->warn = line[0] == '!';
  int n = 0;
  for (char *p = line + out->warn; p && n < 5; n++) {
    alts[n] = p;
    p = strchr(p, '|');
    if (p) *p++ = '\0';
  }
  bool any = text_piece(out, room, (const char *const *)alts, n);
  size_t len = strlen(out->text);
  out->stale = len > 2 && !strcmp(out->text + len - 2, " -"); // "WIND -": the report is out of date
  return any;
}

// "43° CLOUDY", or just "43°". More Info: "H47 L38".
static bool temp_piece(const FaceState *st, int room, Piece *out) {
  out->kind = PIECE_TEXT;
  data_pill(SLOT_TEMP, st->more, st->now, out->text, sizeof(out->text));
  char *space = strchr(out->text, ' ');
  if (space && text_w(out->text, text_small()) > room) *space = '\0';
  return out->text[0] != '\0';
}

// The next sunrise and sunset. More Info: how long until the next ("SUNSET IN 2h 5m").
static bool sun_comp(const FaceState *st, int room, Piece *out) {
  if (!st->more) return sun_piece(st->now, room, out);
  time_t rise, set;
  data_next_sun(st->now, &rise, &set);
  bool is_rise = rise && (!set || rise < set);
  time_t at = is_rise ? rise : set;
  if (!at) return false;
  char span[12], a[32], b[24];
  text_countdown((int)(at - st->now), span, sizeof(span));
  snprintf(a, sizeof(a), "%s IN %s", is_rise ? "SUNRISE" : "SUNSET", span);
  snprintf(b, sizeof(b), "%s %s", is_rise ? "RISE" : "SET", span);
  return text_piece(out, room, (const char *const[]){ a, b, span }, 3);
}

// "16:00 Standup" today, "FRI 16:00 Standup" later, the title cut to fit with "…". More Info: the one after.
static bool event_piece(const FaceState *st, int room, Piece *out) {
  Event e;
  if (!data_event(st->now, st->more ? 1 : 0, &e)) return false;
  char when[16], clock[8];
  text_clock(e.start, clock, sizeof(clock));
  if (today(e.start, st->now)) {
    strncpy(when, clock, sizeof(when));
  } else {
    char wd[8];
    weekday(e.start, wd, sizeof(wd));
    snprintf(when, sizeof(when), "%s %s", wd, clock);
  }
  out->kind = PIECE_TEXT;
  snprintf(out->text, sizeof(out->text), "%s %s", when, e.title);
  text_ellipsize(out->text, text_small(), room);
  return true;
}

// The watch's battery; More Info: the phone's, if the Pebble app sends it.
static bool battery_piece(const FaceState *st, int room, Piece *out) {
  const char *phone = data_text(SLOT_PHONE);
  char a[24], b[16], c[8];
  if (st->more && phone[0]) {
    snprintf(a, sizeof(a), "PHONE %s%%", phone);
    snprintf(b, sizeof(b), "PH %s%%", phone);
    snprintf(c, sizeof(c), "%s%%", phone);
  } else {
    bool charging = st->battery.is_charging;
    snprintf(a, sizeof(a), "%s %d%%", charging ? "CHARGING" : "WATCH", st->battery.charge_percent);
    snprintf(b, sizeof(b), "%s %d%%", charging ? "CHG" : "BATT", st->battery.charge_percent);
    snprintf(c, sizeof(c), "%d%%", st->battery.charge_percent);
  }
  return text_piece(out, room, (const char *const[]){ a, b, c }, 3);
}

// Today's steps from the watch's health tracking (pebble.h HealthService). More Info: distance and
// active calories, in the units the watch's health settings use.
static bool steps_piece(const FaceState *st, int room, Piece *out) {
#if defined(PBL_HEALTH)
  time_t start = time_start_of_today();
  if (!(health_service_metric_accessible(HealthMetricStepCount, start, st->now) &
        HealthServiceAccessibilityMaskAvailable)) return false;
  char a[40], b[24], n[12];
  if (!st->more) {
    thousands((int)health_service_sum_today(HealthMetricStepCount), n, sizeof(n));
    snprintf(a, sizeof(a), "%s STEPS", n);
    return text_piece(out, room, (const char *const[]){ a, n }, 2);
  }
  int metres = (int)health_service_sum_today(HealthMetricWalkedDistanceMeters);
  bool miles = health_service_get_measurement_system_for_display(HealthMetricWalkedDistanceMeters) ==
               MeasurementSystemImperial;
  int tenths = miles ? metres * 10 / 1609 : metres / 100;
  snprintf(b, sizeof(b), "%d.%d %s", tenths / 10, tenths % 10, miles ? "MI" : "KM");
  snprintf(a, sizeof(a), "%s" SEP "%d KCAL", b, (int)health_service_sum_today(HealthMetricActiveKCalories));
  return text_piece(out, room, (const char *const[]){ a, b }, 2);
#else
  return false;
#endif
}

// The forecast tape fills its pill's room; "NO TAF" when the airport has no forecast for that time.
static bool tape_piece(const FaceState *st, int room, Piece *out) {
  if (!tape_shows(st->now, st->more)) {
    out->stale = true;
    return text_piece(out, room, (const char *const[]){ "NO TAF" }, 1);
  }
  out->kind = PIECE_TAPE;
  out->width = room;
  out->now = st->now;
  out->more = st->more;
  return true;
}

// The spot's one of the wearer's complications, as it is in More Info too.
static bool picks_piece(const FaceState *st, Spot s, int room, Piece *out) {
  Pick pick;
  if (!picks_text(data_text(SLOT_PICKS), s, st->now, &pick)) return false;
  strcpy(out->text, pick.text);
  picks_fit(out->text, text_small(), room);
  return true;
}

static bool cards_piece(const FaceState *st, int room, Piece *out) {
  char due[8], a[24], b[16];
  if (!picks_cards(data_text(SLOT_PICKS), st->now, due, sizeof(due))) return false;
  snprintf(a, sizeof(a), "%s %s DUE", due, strcmp(due, "1") ? "CARDS" : "CARD");
  snprintf(b, sizeof(b), "%s DUE", due);
  return text_piece(out, room, (const char *const[]){ a, b }, 2);
}

static bool shows(const Comp *shown, Comp c) {
  for (int s = 0; s < SPOT_COUNT; s++) if (shown[s] == c) return true;
  return false;
}

// Whether the next event is as near as the settings want it for a spot set to that (pkjs/catalog.js AHEAD).
static bool in_reach(const FaceState *st, const Event *e) {
  static const uint8_t kHours[] = { EVENT_AHEAD / 3600, 12, 6, 3, 1 };
  unsigned i = st->options >> OPT_AHEAD_SHIFT & OPT_AHEAD_MASK;
  return i >= ARRAY_LENGTH(kHours) || e->start - st->now <= kHours[i] * 3600;
}

// Each that chooses for itself takes the first of these no other spot shows: an event that's near, the flashcards if any are due, what the
// settings say for otherwise ("date,3" in PICKS: that and how many hours before it an event is near), the date, the next event however far.
void comps_settle(const FaceState *st, Comp out[SPOT_COUNT]) {
  static const uint8_t kFirst[] = { SPOT_CARD, SPOT_WIDE, SPOT_TOP, SPOT_LEFT, SPOT_RIGHT }; // the ones with most room for an event
  const char *picks = data_text(SLOT_PICKS);
  char own[16], due[8];
  Event e;
  picks_own(picks, own, sizeof(own));
  size_t len = strcspn(own, ",");
  Comp otherwise = own[0] ? comp_from_id(own, len) : COMP_DATE;
  int near = own[len] ? atoi(own + len + 1) * 3600 : 0;
  bool any = data_event(st->now, 0, &e), cards = picks_cards(picks, st->now, due, sizeof(due));
  memcpy(out, st->layout, sizeof(st->layout));
  for (size_t i = 0; i < ARRAY_LENGTH(kFirst); i++) {
    Spot s = kFirst[i];
    Pick pick;
    if (out[s] != COMP_AUTO) continue;
    bool event = any && !shows(out, COMP_EVENT);
    if (event && e.start - st->now <= near) out[s] = COMP_EVENT;
    else if (cards && !shows(out, COMP_CARDS)) out[s] = COMP_CARDS;
    else if (otherwise == COMP_NONE) out[s] = COMP_NONE;
    else if (otherwise == COMP_PICKS && picks_text(picks, s, st->now, &pick)) out[s] = COMP_PICKS;
    else if (otherwise != COMP_PICKS && !shows(out, otherwise)) out[s] = otherwise;
    else if (!shows(out, COMP_DATE)) out[s] = COMP_DATE;
    else out[s] = event ? COMP_EVENT : COMP_NONE;
  }
  for (Spot s = 0; s < SPOT_COUNT; s++) if (st->layout[s] == COMP_EVENT && any && !in_reach(st, &e)) out[s] = COMP_NONE;
}

bool comp_piece(Comp c, Spot s, const FaceState *st, int room, Piece *out) {
  memset(out, 0, sizeof(*out));
  switch (c) {
    case COMP_DATE: return date_piece(st, room, out);
    case COMP_AIRPORT: return airport_piece(st, room, out);
    case COMP_RAIN: return slot_piece(SLOT_RAIN, st, room, out);
    case COMP_TEMP: return temp_piece(st, room, out);
    case COMP_SUN: return sun_comp(st, room, out);
    case COMP_EVENT: return event_piece(st, room, out);
    case COMP_BATTERY: return battery_piece(st, room, out);
    case COMP_STEPS: return steps_piece(st, room, out);
    case COMP_WIND: return slot_piece(SLOT_WIND, st, room, out);
    case COMP_RUNWAY: return slot_piece(SLOT_RWY, st, room, out);
    case COMP_TAPE: return tape_piece(st, room, out);
    case COMP_PICKS: return picks_piece(st, s, room, out);
    case COMP_CARDS: return cards_piece(st, room, out);
    default: return false;
  }
}

int piece_width(const Piece *p) {
  if (p->kind == PIECE_TAPE) return p->width;
  if (p->kind != PIECE_SUN) return text_w(p->text, text_small());
  int w = (p->suns - 1) * SUN_SPACE;
  for (int i = 0; i < p->suns; i++) {
    char t[8];
    text_clock(p->sun[i], t, sizeof(t));
    w += SUN_ICON + SUN_GAP + text_w(t, text_small());
  }
  return w;
}

void piece_draw(GContext *ctx, const Piece *p, GRect r, const Palette *pal) {
  if (p->kind == PIECE_WX) { text_wx(ctx, p->text, r, p->stale, pal); return; }
  if (p->kind == PIECE_TAPE) { tape_draw(ctx, r, p->width, p->now, p->more, pal); return; }
  graphics_context_set_text_color(ctx, p->stale ? pal->muted : p->warn ? pal->soon : pal->text);
  if (p->kind == PIECE_TEXT) { text_in(ctx, p->text, text_small(), r); return; }
  int x = r.origin.x + (r.size.w - piece_width(p)) / 2;
  for (int i = 0; i < p->suns; i++) {
    char t[8];
    text_clock(p->sun[i], t, sizeof(t));
    icons_sun(ctx, GPoint(x, r.origin.y + r.size.h / 2 - 7), p->rise[i], pal->text);
    x += SUN_ICON + SUN_GAP;
    int tw = text_w(t, text_small());
    text_in(ctx, t, text_small(), GRect(x, r.origin.y, tw, r.size.h));
    x += tw + SUN_SPACE;
  }
}
