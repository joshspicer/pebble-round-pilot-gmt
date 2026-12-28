#pragma once
// What the phone last sent (README.md "Phone → watch"), kept in persistent storage so the face is right
// straight after a restart, and the time-based lookups the face does on it.
#include <pebble.h>

// One slot per message key (data.c slot_key).
typedef enum {
  SLOT_WX, SLOT_WX2, SLOT_RAIN, SLOT_RAIN2, SLOT_TEMP, SLOT_TEMP2, SLOT_WIND, SLOT_WIND2,
  SLOT_EVENTS, SLOT_SUN, SLOT_TZ2, SLOT_ICONS, SLOT_PHONE, SLOT_LAYOUT, SLOT_TAPE, SLOT_TRIPS, SLOT_RWY, SLOT_RWY2, SLOT_PICKS,
  SLOT_COUNT
} Slot;

// PERSIST_STRING_MAX_LENGTH is 256 (pebble.h), so every value fits one persist key; the phone keeps
// each message value under that (pkjs/pills.js `encode`).
#define SLOT_LEN 256

typedef struct { time_t start; char title[40]; } Event;

void data_load(void);
// Stores whatever slots the message carries. Returns true if any did.
bool data_receive(DictionaryIterator *iter);

// The scheduled text of a pill at `now`: the last "unix\ttext" line whose time has come ("" = hidden).
// With `more`, the "<key>2" slot is tried first (More Info).
void data_pill(Slot slot, bool more, time_t now, char *out, size_t size);

// The next calendar event within EVENT_AHEAD, or (skip 1, More Info) the one after if it's within it too.
// False: none that soon, and the event pill or card hides.
#define EVENT_AHEAD (18 * 3600)
bool data_event(time_t now, int skip, Event *out);

// An airport of the event starting at `start` (TRIPS, pkjs/trips.js), `i` counting from 0: its code as the
// title has it, and its forecast flight category ("" for none) and the worse one that's possible ("" for none).
typedef struct { char code[5], category[5], possible[5]; } Leg;
bool data_leg(time_t start, int i, Leg *out);

// A schedule's lines as spans, each lasting until the next line, clipped to from..to; lines with no text
// (gaps, a forecast's end) are left out. Returns how many went into `out`.
typedef struct { time_t from, to; char text[8]; } Span;
int data_spans(Slot slot, time_t from, time_t to, Span *out, int max);

// The next sunrise and sunset after `now` (SUN lines titled "Sunrise" / "Sunset"); 0 when not known.
void data_next_sun(time_t now, time_t *rise, time_t *set);

// Second time zone ("LON\t0\t<until>\t3600"): its label and offset east of UTC at `now`. No zone: "Z", 0.
void data_zone(time_t now, char *label, size_t size, int *offset);

// A status icon the phone sent ("phone_low,notifications:3"): 0 if it didn't, else its count (1 when none given).
int data_icon(const char *name);

// A slot's value as sent: SLOT_PHONE ("64", the phone's battery %) and SLOT_LAYOUT (README.md), SLOT_PICKS (picks.h).
const char *data_text(Slot slot);
