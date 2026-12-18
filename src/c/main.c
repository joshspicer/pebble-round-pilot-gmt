#include <pebble.h>
#include "data.h"
#include "draw.h"

// Pilot Briefing GMT for PebbleOS, after the Hybrid's At a Glance face. The watch keeps time and redraws
// every second (or minute: subscribe); everything else comes from the phone (pkjs/index.js) as schedules
// the face reads by time, so countdowns and forecast trends stay right while the phone is away. README.md
// has the message format.
//
// Watchfaces get no button events on PebbleOS (developer.repebble.com hardware-information page), so the
// Hybrid's More Info button is a wrist flick here: More Info for a minute, and the phone is asked for
// fresh data, as the Hybrid's flick does.

#define MORE_SECONDS 60
#define ASK_EVERY (30 * 60)   // ask the phone for new data this often (the iPhone app's default poll)
#define ASK_MIN_GAP 60        // a flick asks at most once a minute (app.js refresh)
#define WATCH_LOW_PERCENT 20
#define ALARM_AHEAD (24 * 3600)  // the alarm icon shows when the next alarm is within a day

static Window *s_window;
static Layer *s_canvas;
static time_t s_more_until, s_last_ask;
static AppTimer *s_more_timer;
static bool s_seconds = true;   // the second hand (a setting: SECONDS, kept in persist)
static bool s_flick = true;     // More Info on a wrist flick (a setting: FLICK, kept in persist)
static int s_show = SHOW_ALL;   // the complications (a setting: SHOW, kept in persist)
static TimeUnits s_unit;
#define PERSIST_SECONDS 1000    // apart from the message keys data.c uses as persist keys
#define PERSIST_SHOW 1001
#define PERSIST_FLICK 1002

static void canvas_update(Layer *layer, GContext *ctx) {
  time_t now = time(NULL), alarm_at = 0;
  BatteryChargeState b = battery_state_service_peek();
  bool alarm = alarm_service_peek_next(&alarm_at) && alarm_at - now < ALARM_AHEAD; // SDK 4.33
  GRect bounds = layer_get_bounds(layer), open = layer_get_unobstructed_bounds(layer);
  FaceState st = {
    .now = now,
    .more = s_more_until > now,
    .phone = connection_service_peek_pebble_app_connection(),
    .watch_low = b.charge_percent <= WATCH_LOW_PERCENT && !b.is_charging && !b.is_plugged,
    .seconds = s_seconds,
    .show = s_show,
    .alarm = alarm,
    .obstructed = open.size.h < bounds.size.h,
  };
  draw_face(ctx, bounds, &st);
}

static void redraw(void) { layer_mark_dirty(s_canvas); }

// Asks the phone for fresh data: the JS side fetches weather and the airport report and sends the pills.
static void ask_phone(void) {
  DictionaryIterator *out;
  if (app_message_outbox_begin(&out) != APP_MSG_OK) return;
  dict_write_uint8(out, MESSAGE_KEY_REFRESH, 1);
  if (app_message_outbox_send() == APP_MSG_OK) s_last_ask = time(NULL);
}

static void tick(struct tm *t, TimeUnits changed) {
  redraw();
  if (time(NULL) - s_last_ask >= ASK_EVERY) ask_phone();
}

// Every second for the second hand; otherwise once a minute, which saves power.
static void subscribe(void) {
  TimeUnits unit = s_seconds ? SECOND_UNIT : MINUTE_UNIT;
  if (unit == s_unit) return;
  s_unit = unit;
  tick_timer_service_subscribe(unit, tick);
}

static void more_done(void *ctx) { s_more_timer = NULL; redraw(); }

static void flick(AccelAxisType axis, int32_t direction) {
  if (!s_show) return; // nothing to show more of
  time_t now = time(NULL);
  if (s_more_until > now) {
    s_more_until = 0; // a second flick turns it off, like pressing the button again (app.js toggle_more)
  } else {
    s_more_until = now + MORE_SECONDS;
    if (s_more_timer) app_timer_cancel(s_more_timer);
    s_more_timer = app_timer_register(MORE_SECONDS * 1000 + 100, more_done, NULL);
    if (now - s_last_ask >= ASK_MIN_GAP) ask_phone();
  }
  redraw();
}

// With More Info turned off the watch doesn't listen for flicks at all, which saves a little power.
static void listen_for_flicks(void) {
  accel_tap_service_unsubscribe();
  s_more_until = 0;
  if (s_flick) accel_tap_service_subscribe(flick);
}

static void inbox(DictionaryIterator *iter, void *ctx) {
  Tuple *sec = dict_find(iter, MESSAGE_KEY_SECONDS);
  if (sec) {
    s_seconds = sec->value->int32 != 0;
    persist_write_bool(PERSIST_SECONDS, s_seconds);
    subscribe();
  }
  Tuple *show = dict_find(iter, MESSAGE_KEY_SHOW);
  if (show) {
    s_show = show->value->int32 & SHOW_ALL;
    persist_write_int(PERSIST_SHOW, s_show);
  }
  Tuple *fl = dict_find(iter, MESSAGE_KEY_FLICK);
  if (fl) {
    s_flick = fl->value->int32 != 0;
    persist_write_bool(PERSIST_FLICK, s_flick);
    listen_for_flicks();
  }
  if (data_receive(iter) || sec || show || fl) redraw();
}

static void connection(bool connected) {
  redraw();
  if (connected) ask_phone();
}

static void battery(BatteryChargeState state) { redraw(); }

static void unobstructed_done(void *ctx) { redraw(); }

static void window_load(Window *window) {
  Layer *root = window_get_root_layer(window);
  s_canvas = layer_create(layer_get_bounds(root));
  layer_set_update_proc(s_canvas, canvas_update);
  layer_add_child(root, s_canvas);
}

static void window_unload(Window *window) { layer_destroy(s_canvas); }

static void init(void) {
  draw_init();
  data_load();
  s_window = window_create();
  window_set_background_color(s_window, GColorBlack);
  window_set_window_handlers(s_window, (WindowHandlers){ .load = window_load, .unload = window_unload });
  window_stack_push(s_window, true);

  app_message_register_inbox_received(inbox);
  // Ten string values of at most SLOT_LEN bytes, plus the dictionary's per-tuple headers.
  uint32_t want = SLOT_COUNT * (SLOT_LEN + 8), max = app_message_inbox_size_maximum();
  app_message_open(want < max ? want : max, 64);
  if (persist_exists(PERSIST_SECONDS)) s_seconds = persist_read_bool(PERSIST_SECONDS);
  if (persist_exists(PERSIST_SHOW)) s_show = persist_read_int(PERSIST_SHOW);
  if (persist_exists(PERSIST_FLICK)) s_flick = persist_read_bool(PERSIST_FLICK);
  subscribe();
  listen_for_flicks();
  connection_service_subscribe((ConnectionHandlers){ .pebble_app_connection_handler = connection });
  battery_state_service_subscribe(battery);
  unobstructed_area_service_subscribe((UnobstructedAreaHandlers){ .did_change = unobstructed_done }, NULL);
  // The JS side sends everything when it starts (its "ready" event), so the face doesn't ask here.
  s_last_ask = time(NULL);
}

static void deinit(void) {
  tick_timer_service_unsubscribe();
  accel_tap_service_unsubscribe();
  connection_service_unsubscribe();
  battery_state_service_unsubscribe();
  unobstructed_area_service_unsubscribe();
  window_destroy(s_window);
}

int main(void) {
  init();
  app_event_loop();
  deinit();
}
