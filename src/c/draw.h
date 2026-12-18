#pragma once
#include <pebble.h>
#include "comps.h"

// The face's settings (OPTIONS, a bitmask from the settings page). The GMT ring always shows.
enum { OPT_SECONDS = 1, OPT_TAP = 2, OPT_ICONS = 4,
       OPT_RING_SHIFT = 3, OPT_RING_MASK = 3,  // bits 8 and 16: the ring's style (hands.h RingStyle)
       OPT_HIDE_SHIFT = 5, OPT_HIDE_MASK = 3,  // bits 32 and 64: the gesture that hides the hands (HideGesture)
       OPT_DEFAULT = OPT_SECONDS | OPT_TAP };

// What hides the hands for a few seconds, so nothing they cover goes unread (catalog.js HIDES, in order).
typedef enum { HIDE_FLICKS, HIDE_HOLD, HIDE_OFF } HideGesture;

// What the face shows that isn't in data.c: the watch's own state and settings.
typedef struct FaceState {
  time_t now;
  bool more;                // More Info is on (a tap)
  bool phone;               // the Pebble app is connected
  BatteryChargeState battery;
  bool watch_low;           // the watch's battery is low and not charging
  int options;              // OPT_ bits
  Comp layout[SPOT_COUNT];  // what each spot shows (a setting: LAYOUT)
  bool alarm;               // a watch alarm goes off within a day (alarm_service_peek_next)
  bool obstructed;          // the system covers part of the screen (layer_get_unobstructed_bounds)
  bool hands_hidden;        // the hands step aside for a moment (a gesture: main.c toggle_hands)
} FaceState;

void draw_init(void);
void draw_face(GContext *ctx, GRect bounds, const FaceState *st);
