#pragma once
#include <pebble.h>

// Which complications show (a setting: SHOW). The hands and the GMT ring always do.
enum { SHOW_DATE = 1, SHOW_AIRPORT = 2, SHOW_RAIN = 4, SHOW_TEMP = 8, SHOW_CARD = 16, SHOW_ICONS = 32,
       SHOW_ALL = 63 };

// What the face shows that isn't in data.c: the watch's own state.
typedef struct {
  time_t now;
  bool more;          // More Info is on (a wrist flick)
  int more_left;      // its seconds left, for the rim arc
  int more_total;     // its full length
  bool phone;         // the Pebble app is connected
  bool watch_low;     // the watch's battery is low and not charging
  bool seconds;       // draw the second hand (a setting)
  int show;           // SHOW_ bits
  bool alarm;         // a watch alarm goes off within a day (alarm_service_peek_next)
  bool obstructed;    // the system covers part of the screen (layer_get_unobstructed_bounds)
} FaceState;

void draw_init(void);
void draw_face(GContext *ctx, GRect bounds, const FaceState *st);
