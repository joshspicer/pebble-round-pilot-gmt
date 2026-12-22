#pragma once
#include <pebble.h>
#include "comps.h"

// The gestures that bring up More Info or hide the hands, each set to one (catalog.js GESTURES, in order).
typedef enum { GESTURE_TWO_FLICKS, GESTURE_THREE_FLICKS, GESTURE_OFF } Gesture;

// The hour and minute hands' colour (catalog.js HANDS, in order). Without the backlight the screen shows by
// the light it reflects, and amber (FFAA00) reflects no blue and part of the green: yellow (FFFF00) reflects
// nearly what white does, and white the most. AUTO is amber while the backlight is on, white while it's off.
typedef enum { HANDS_AMBER, HANDS_YELLOW, HANDS_WHITE, HANDS_AUTO } HandColor;

// How the time shows (catalog.js TIMES, in order): the hands, or big digits with the GMT time beside them.
typedef enum { TIME_ANALOG, TIME_DIGITAL } TimeStyle;

// The face's settings (OPTIONS, a bitmask from the settings page). The GMT ring always shows.
enum { OPT_SECONDS = 1, OPT_BOLD = 2, OPT_ICONS = 4,
       OPT_RING_SHIFT = 3, OPT_RING_MASK = 3,       // 2 bits each: the ring's style (hands.h RingStyle),
       OPT_MORE_SHIFT = 5, OPT_HIDE_SHIFT = 7,      // More Info's and hiding's Gesture,
       OPT_GESTURE_MASK = 3,
       OPT_HANDS_SHIFT = 9, OPT_HANDS_MASK = 3,     // and the HandColor,
       OPT_TIME_SHIFT = 11, OPT_TIME_MASK = 1,      // one for the TimeStyle
       OPT_DEFAULT = OPT_SECONDS | GESTURE_TWO_FLICKS << OPT_MORE_SHIFT | GESTURE_THREE_FLICKS << OPT_HIDE_SHIFT };

// What the face shows that isn't in data.c: the watch's own state and settings.
typedef struct FaceState {
  time_t now;
  bool more;                // More Info is on (a gesture)
  bool phone;               // the Pebble app is connected
  BatteryChargeState battery;
  bool watch_low;           // the watch's battery is low and not charging
  int options;              // OPT_ bits
  Comp layout[SPOT_COUNT];  // what each spot shows (a setting: LAYOUT)
  bool alarm;               // a watch alarm goes off within a day (alarm_service_peek_next)
  bool obstructed;          // the system covers part of the screen (layer_get_unobstructed_bounds)
  bool hands_hidden;        // the hands step aside for a moment (a gesture: main.c toggle_hands)
  bool lit;                 // the backlight is on (light_is_on)
  bool quiet;               // Quiet Time is on (quiet_time_is_active)
} FaceState;

void draw_init(void);
void draw_face(GContext *ctx, GRect bounds, const FaceState *st);
