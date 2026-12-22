#include <pebble.h>
#include "data.h"
#include "draw.h"
#include <string.h>

// Pilot Briefing GMT for PebbleOS. The watch keeps time and redraws
// every second (or minute: subscribe); everything else comes from the phone (pkjs/index.js) as schedules
// the face reads by time, so countdowns and forecast trends stay right while the phone is away. README.md
// has the message format.
//
// A watchface gets no buttons (pebble.h: "Watchfaces cannot use the buttons") and no touch (PebbleOS
// applib/touch_service.c: "Touch is reserved for watchapps"), so its gestures are wrist flicks
// (AccelerometerService, accel_tap_service_subscribe). The OS keeps the first to light the screen: two or
// three in a row bring up More Info for a minute (and ask the phone for fresh data) or hide the hands for
// a few seconds, as the settings pick.

#define MORE_SECONDS 60
#define ASK_EVERY (30 * 60)   // ask the phone for new data this often
#define ASK_MIN_GAP 60        // More Info asks at most once a minute
#define SECOND_FLICK_MS 1500  // the second flick comes this soon after the one that lit the screen
#define THIRD_FLICK_MS 1000   // and a third this soon after the second
#define HIDE_MS 5000          // how long the hands stay hidden
#define WATCH_LOW_PERCENT 20
#define ALARM_AHEAD (24 * 3600)  // the alarm icon shows when the next alarm is within a day

static Window *s_window;
static Layer *s_canvas;
static time_t s_more_until, s_last_ask;
static AppTimer *s_more_timer, *s_hide_timer, *s_flick_timer;
static int s_flicks;
static int s_options = OPT_DEFAULT;  // the settings page's switches (OPTIONS, kept in persist)
static Comp s_layout[SPOT_COUNT];    // what each spot shows (LAYOUT, which data.c keeps)
static TimeUnits s_unit;
#define PERSIST_OPTIONS 1005         // apart from data.c's message keys

// LAYOUT is the spots' complication ids, top to bottom ("date,airport,rain,temp,event"); before the phone
// has sent one, the face's original layout.
static void read_layout(void) {
  const char *s = data_text(SLOT_LAYOUT);
  if (!s[0]) s = "date,,,,event"; // catalog.js DEFAULT_LAYOUT
  for (int i = 0; i < SPOT_COUNT; i++) {
    const char *end = strchr(s, ',');
    size_t len = end ? (size_t)(end - s) : strlen(s);
    s_layout[i] = comp_from_id(s, len);
    s = end ? end + 1 : s + len;
  }
}

static bool any_shown(void) {
  for (int i = 0; i < SPOT_COUNT; i++) if (s_layout[i] != COMP_NONE) return true;
  return false;
}

static void canvas_update(Layer *layer, GContext *ctx) {
  time_t now = time(NULL), alarm_at = 0;
  BatteryChargeState b = battery_state_service_peek();
  bool alarm = alarm_service_peek_next(&alarm_at) && alarm_at - now < ALARM_AHEAD; // SDK 4.33
  GRect bounds = layer_get_bounds(layer), open = layer_get_unobstructed_bounds(layer);
  FaceState st = {
    .now = now,
    .more = s_more_until > now,
    .phone = connection_service_peek_pebble_app_connection(),
    .battery = b,
    .watch_low = b.charge_percent <= WATCH_LOW_PERCENT && !b.is_charging && !b.is_plugged,
    .options = s_options,
    .alarm = alarm,
    .obstructed = open.size.h < bounds.size.h,
    .hands_hidden = s_hide_timer != NULL,
    .lit = light_is_on(),
    .quiet = quiet_time_is_active(),
  };
  memcpy(st.layout, s_layout, sizeof(s_layout));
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

static void backlight(bool on) { redraw(); }

static bool digital(void) { return (s_options >> OPT_TIME_SHIFT & OPT_TIME_MASK) == TIME_DIGITAL; }

// Every second for the second hand; otherwise once a minute, which saves power. The backlight only
// matters to hands that change with it (HANDS_AUTO).
static void subscribe(void) {
  backlight_service_unsubscribe();
  if ((s_options >> OPT_HANDS_SHIFT & OPT_HANDS_MASK) == HANDS_AUTO) backlight_service_subscribe(backlight);
  TimeUnits unit = s_options & OPT_SECONDS && !digital() ? SECOND_UNIT : MINUTE_UNIT;
  if (unit == s_unit) return;
  s_unit = unit;
  tick_timer_service_subscribe(unit, tick);
}

static void more_done(void *ctx) { s_more_timer = NULL; redraw(); }

static void toggle_more(void) {
  if (!any_shown()) return; // nothing to show more of
  time_t now = time(NULL);
  if (s_more_until > now) {
    s_more_until = 0; // the gesture again turns it off
  } else {
    s_more_until = now + MORE_SECONDS;
    if (s_more_timer) app_timer_cancel(s_more_timer);
    s_more_timer = app_timer_register(MORE_SECONDS * 1000 + 100, more_done, NULL);
    if (now - s_last_ask >= ASK_MIN_GAP) ask_phone();
  }
  redraw();
}

static void hide_done(void *ctx) { s_hide_timer = NULL; redraw(); }

// The hands step aside for HIDE_MS, so whatever they cover can be read; the gesture again brings them back.
static void toggle_hands(void) {
  if (s_hide_timer) {
    app_timer_cancel(s_hide_timer);
    s_hide_timer = NULL;
  } else {
    s_hide_timer = app_timer_register(HIDE_MS, hide_done, NULL);
  }
  redraw();
}

// Digits leave no hands to hide, so nothing waits for that gesture.
static Gesture gesture(int shift) {
  if (shift == OPT_HIDE_SHIFT && digital()) return GESTURE_OFF;
  return (Gesture)(s_options >> shift & OPT_GESTURE_MASK);
}

static bool uses(Gesture g) { return gesture(OPT_MORE_SHIFT) == g || gesture(OPT_HIDE_SHIFT) == g; }

// A gesture does what the settings set it to: More Info, hiding the hands, or nothing.
static void gestured(Gesture g) {
  if (gesture(OPT_MORE_SHIFT) == g) toggle_more();
  if (gesture(OPT_HIDE_SHIFT) == g) toggle_hands();
}

// The flicks in a row so far, counted when the next is late (or at two, when nothing waits for a third).
static void flicks_done(void *ctx) {
  s_flick_timer = NULL;
  int n = s_flicks;
  s_flicks = 0;
  if (n == 2) gestured(GESTURE_TWO_FLICKS);
  if (n >= 3) gestured(GESTURE_THREE_FLICKS);
}

static void flick(AccelAxisType axis, int32_t direction) {
  if (s_flick_timer) app_timer_cancel(s_flick_timer);
  s_flick_timer = NULL;
  s_flicks++;
  if (s_flicks >= 3 || (s_flicks == 2 && !uses(GESTURE_THREE_FLICKS))) flicks_done(NULL);
  else s_flick_timer = app_timer_register(s_flicks == 1 ? SECOND_FLICK_MS : THIRD_FLICK_MS, flicks_done, NULL);
}

// The accelerometer's tap service (it reports flicks) runs only while a gesture is set.
static void listen(void) {
  accel_tap_service_unsubscribe();
  s_more_until = 0;
  if (uses(GESTURE_TWO_FLICKS) || uses(GESTURE_THREE_FLICKS)) accel_tap_service_subscribe(flick);
}

static void inbox(DictionaryIterator *iter, void *ctx) {
  Tuple *opt = dict_find(iter, MESSAGE_KEY_OPTIONS);
  if (opt && opt->value->int32 != s_options) {
    s_options = opt->value->int32;
    persist_write_int(PERSIST_OPTIONS, s_options);
    subscribe();
    listen();
  }
  if (data_receive(iter) || opt) {
    read_layout();
    redraw();
  }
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
  // Every slot's string value at its longest, plus the dictionary's per-tuple headers.
  uint32_t want = SLOT_COUNT * (SLOT_LEN + 8), max = app_message_inbox_size_maximum();
  app_message_open(want < max ? want : max, 64);
  if (persist_exists(PERSIST_OPTIONS)) s_options = persist_read_int(PERSIST_OPTIONS);
  read_layout();
  subscribe();
  listen();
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
  backlight_service_unsubscribe();
  window_destroy(s_window);
}

int main(void) {
  init();
  app_event_loop();
  deinit();
}
