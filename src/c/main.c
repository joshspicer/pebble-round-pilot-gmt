#include <pebble.h>
#include "data.h"
#include "draw.h"
#include <string.h>

// Pilot Briefing GMT for PebbleOS, after the Hybrid's At a Glance face. The watch keeps time and redraws
// every second (or minute: subscribe); everything else comes from the phone (pkjs/index.js) as schedules
// the face reads by time, so countdowns and forecast trends stay right while the phone is away. README.md
// has the message format.
//
// Watchfaces get no button events on PebbleOS (pebble.h: "Watchfaces cannot use the buttons"), so the
// Hybrid's More Info button is a tap on the screen here (TouchService, touch_service_subscribe): More Info
// for a minute, and the phone is asked for fresh data. A wrist flick is left to the OS for the backlight.

#define MORE_SECONDS 60
#define ASK_EVERY (30 * 60)   // ask the phone for new data this often (the iPhone app's default poll)
#define ASK_MIN_GAP 60        // a tap asks at most once a minute (app.js refresh)
#define TAP_MS 400            // a touch held longer isn't a tap
#define TAP_SLOP 24           // pixels a tap may wander
#define DOUBLE_TAP_MS 500     // a second tap this soon after the first
#define WATCH_LOW_PERCENT 20
#define ALARM_AHEAD (24 * 3600)  // the alarm icon shows when the next alarm is within a day

static Window *s_window;
static Layer *s_canvas;
static time_t s_more_until, s_last_ask;
static AppTimer *s_more_timer;
static int s_options = OPT_DEFAULT;  // the settings page's switches (OPTIONS, kept in persist)
static Comp s_layout[SPOT_COUNT];    // what each spot shows (LAYOUT, which data.c keeps)
static TimeUnits s_unit;
#define PERSIST_OPTIONS 1003         // apart from the message keys data.c uses as persist keys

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

// Every second for the second hand; otherwise once a minute, which saves power.
static void subscribe(void) {
  TimeUnits unit = s_options & OPT_SECONDS ? SECOND_UNIT : MINUTE_UNIT;
  if (unit == s_unit) return;
  s_unit = unit;
  tick_timer_service_subscribe(unit, tick);
}

static void more_done(void *ctx) { s_more_timer = NULL; redraw(); }

static void toggle_more(void) {
  if (!any_shown()) return; // nothing to show more of
  time_t now = time(NULL);
  if (s_more_until > now) {
    s_more_until = 0; // a second tap turns it off, like pressing the Hybrid's button again (app.js toggle_more)
  } else {
    s_more_until = now + MORE_SECONDS;
    if (s_more_timer) app_timer_cancel(s_more_timer);
    s_more_timer = app_timer_register(MORE_SECONDS * 1000 + 100, more_done, NULL);
    if (now - s_last_ask >= ASK_MIN_GAP) ask_phone();
  }
  redraw();
}

static uint64_t now_ms(void) {
  time_t s;
  uint16_t ms;
  time_ms(&s, &ms);
  return (uint64_t)s * 1000 + ms;
}

// A tap is a touch that lifts soon, near where it landed. A touch the OS marks non_navigational landed on
// the idle face (pebble.h TouchEvent): on its own it only wakes the watch, so the touch that lights the
// screen never changes what it shows. Two taps in quick succession count once, idle face or not.
static struct { bool down, idle, acted; GPoint at; uint64_t ms, last_tap; } s_touch;

static void touch(const TouchEvent *e, void *ctx) {
  GPoint p = GPoint(e->x, e->y);
  uint64_t now = now_ms();
  if (e->type == TouchEvent_Touchdown) {
    s_touch.down = true;
    s_touch.idle = e->non_navigational;
    s_touch.at = p;
    s_touch.ms = now;
  } else if (s_touch.down && abs(p.x - s_touch.at.x) + abs(p.y - s_touch.at.y) > TAP_SLOP) {
    s_touch.down = false; // a drag, not a tap
  } else if (e->type == TouchEvent_Liftoff && s_touch.down) {
    s_touch.down = false;
    if (now - s_touch.ms > TAP_MS) return; // a press, not a tap
    if (s_touch.last_tap && now - s_touch.last_tap <= DOUBLE_TAP_MS) {
      s_touch.last_tap = 0; // the second of two: acts if the first didn't
      if (!s_touch.acted) toggle_more();
      return;
    }
    s_touch.last_tap = now;
    s_touch.acted = !s_touch.idle;
    if (s_touch.acted) toggle_more();
  }
}

// With More Info turned off the watch doesn't listen for touches at all: the sensor then stays off.
static void listen_for_taps(void) {
  touch_service_unsubscribe();
  s_more_until = 0;
  if (s_options & OPT_TAP) touch_service_subscribe(touch, NULL);
}

static void inbox(DictionaryIterator *iter, void *ctx) {
  Tuple *opt = dict_find(iter, MESSAGE_KEY_OPTIONS);
  if (opt && opt->value->int32 != s_options) {
    s_options = opt->value->int32;
    persist_write_int(PERSIST_OPTIONS, s_options);
    subscribe();
    listen_for_taps();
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
  listen_for_taps();
  connection_service_subscribe((ConnectionHandlers){ .pebble_app_connection_handler = connection });
  battery_state_service_subscribe(battery);
  unobstructed_area_service_subscribe((UnobstructedAreaHandlers){ .did_change = unobstructed_done }, NULL);
  // The JS side sends everything when it starts (its "ready" event), so the face doesn't ask here.
  s_last_ask = time(NULL);
}

static void deinit(void) {
  tick_timer_service_unsubscribe();
  touch_service_unsubscribe();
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
