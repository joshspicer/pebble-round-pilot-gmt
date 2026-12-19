#include "icons.h"
#include "data.h"
#include "palette.h"
#include "text.h"

// The status icons, as vector shapes in a 16 × 16 box, in a row under the card. Each shows only when it
// asks for attention, most important first, so when more show than fit, the last ones give way:
//   no_phone       the Pebble app is disconnected (connection_service_peek_pebble_app_connection)
//   watch_low      the watch's battery is low and not charging (battery_state_service_peek)
//   phone_low      the phone's battery is low (ICONS, from phone/phone_state)
//   quiet          Quiet Time is on, by hand or on schedule (quiet_time_is_active)
//   notifications  notifications waiting on the phone, with how many (ICONS, notifications/notification)
//   alarm          a watch alarm goes off within a day (alarm_service_peek_next)
//   charging       the watch is on its charger (battery_state_service_peek)
//   offline        the phone has no Wi-Fi or mobile data, so the briefing can't refresh (ICONS)
//   music          music is playing on the phone (ICONS, music/track)
// While the phone is disconnected, what it sent is out of date, so only the watch's own icons show.
// The low-battery level bars are red: the one thing to notice.
#define SIZE 16
#define GAP 7
#define COUNT_GAP 2     // an icon to its count
#define ROOM 96         // between the 14 and 10 numerals (hands.c RIM) at this height
#define COUNT_MAX 9     // more shows as "9+"

typedef void (*IconFn)(GContext *ctx, GPoint o);
typedef struct { IconFn fn; int count; } Icon;

static GColor s_color; // this draw's icon colour (palette.c), for the filled shapes

static void fill(GContext *ctx, GColor c) { graphics_context_set_fill_color(ctx, c); }

static void alarm(GContext *ctx, GPoint o) {
  graphics_draw_circle(ctx, GPoint(o.x + 8, o.y + 9), 6);
  graphics_draw_line(ctx, GPoint(o.x + 8, o.y + 9), GPoint(o.x + 8, o.y + 5));
  graphics_draw_line(ctx, GPoint(o.x + 8, o.y + 9), GPoint(o.x + 11, o.y + 9));
  graphics_draw_line(ctx, GPoint(o.x + 1, o.y + 3), GPoint(o.x + 4, o.y));
  graphics_draw_line(ctx, GPoint(o.x + 15, o.y + 3), GPoint(o.x + 12, o.y));
}

static void quiet(GContext *ctx, GPoint o) {
  // A crescent moon: a disc with a black one over its upper right.
  fill(ctx, s_color);
  graphics_fill_circle(ctx, GPoint(o.x + 8, o.y + 8), 7);
  fill(ctx, GColorBlack);
  graphics_fill_circle(ctx, GPoint(o.x + 12, o.y + 5), 6);
}

static void phone_outline(GContext *ctx, GPoint o) {
  graphics_draw_round_rect(ctx, GRect(o.x + 3, o.y, 10, 16), 2);
}

static void low_bar(GContext *ctx, GRect r) {
  fill(ctx, GColorRed);
  graphics_fill_rect(ctx, r, 0, GCornerNone);
}

static void phone_low(GContext *ctx, GPoint o) {
  phone_outline(ctx, o);
  low_bar(ctx, GRect(o.x + 5, o.y + 11, 6, 3));
}

static void watch_outline(GContext *ctx, GPoint o) {
  graphics_draw_line(ctx, GPoint(o.x + 5, o.y), GPoint(o.x + 11, o.y));
  graphics_draw_line(ctx, GPoint(o.x + 5, o.y + 15), GPoint(o.x + 11, o.y + 15));
  graphics_draw_circle(ctx, GPoint(o.x + 8, o.y + 8), 5);
}

static void watch_low(GContext *ctx, GPoint o) {
  watch_outline(ctx, o);
  low_bar(ctx, GRect(o.x + 6, o.y + 9, 5, 2));
}

// A slash across an icon, cut out of it with a black keyline so the two don't merge.
static void slash(GContext *ctx, GPoint o) {
  graphics_context_set_stroke_color(ctx, GColorBlack);
  graphics_context_set_stroke_width(ctx, 5);
  graphics_draw_line(ctx, GPoint(o.x + 1, o.y + 15), GPoint(o.x + 15, o.y + 1));
  graphics_context_set_stroke_color(ctx, s_color);
  graphics_context_set_stroke_width(ctx, 2);
  graphics_draw_line(ctx, GPoint(o.x + 1, o.y + 15), GPoint(o.x + 15, o.y + 1));
}

static void no_phone(GContext *ctx, GPoint o) {
  phone_outline(ctx, o);
  slash(ctx, o);
}

static void charging(GContext *ctx, GPoint o) {
  // A lightning bolt, filled and outlined so its thin waist still reads.
  static GPoint bolt[] = {{10, 1}, {4, 9}, {8, 9}, {6, 15}, {12, 7}, {8, 7}, {11, 1}};
  GPathInfo info = { ARRAY_LENGTH(bolt), bolt };
  GPath *path = gpath_create(&info);
  gpath_move_to(path, o);
  fill(ctx, s_color);
  gpath_draw_filled(ctx, path);
  gpath_draw_outline(ctx, path);
  gpath_destroy(path);
}

static void notifications(GContext *ctx, GPoint o) {
  // A speech bubble with its tail at the lower left.
  graphics_draw_round_rect(ctx, GRect(o.x + 1, o.y + 1, 14, 10), 3);
  graphics_draw_line(ctx, GPoint(o.x + 4, o.y + 11), GPoint(o.x + 3, o.y + 15));
  graphics_draw_line(ctx, GPoint(o.x + 3, o.y + 15), GPoint(o.x + 8, o.y + 11));
}

static void offline(GContext *ctx, GPoint o) {
  // A cloud, struck through.
  fill(ctx, s_color);
  graphics_fill_circle(ctx, GPoint(o.x + 5, o.y + 10), 4);
  graphics_fill_circle(ctx, GPoint(o.x + 10, o.y + 8), 5);
  graphics_fill_rect(ctx, GRect(o.x + 5, o.y + 9, 10, 5), 2, GCornersRight);
  slash(ctx, o);
}

static void music(GContext *ctx, GPoint o) {
  // An eighth note.
  fill(ctx, s_color);
  graphics_fill_circle(ctx, GPoint(o.x + 6, o.y + 12), 3);
  graphics_draw_line(ctx, GPoint(o.x + 8, o.y + 12), GPoint(o.x + 8, o.y + 1));
  graphics_draw_line(ctx, GPoint(o.x + 8, o.y + 1), GPoint(o.x + 13, o.y + 5));
}

// "3", "9+", or "" for one: an icon on its own means one.
static void count_text(int count, char *out, size_t size) {
  if (count < 2) out[0] = '\0';
  else if (count > COUNT_MAX) snprintf(out, size, "%d+", COUNT_MAX);
  else snprintf(out, size, "%d", count);
}

static int icon_width(const Icon *icon, GFont font) {
  char c[4];
  count_text(icon->count, c, sizeof(c));
  return SIZE + (c[0] ? COUNT_GAP + text_w(c, font) : 0);
}

void icons_draw(GContext *ctx, GPoint centre, const FaceState *st) {
  s_color = palette(st->more)->icon;
  GFont font = fonts_get_system_font(FONT_KEY_GOTHIC_14_BOLD);
  bool phone = st->phone;
  int notes = phone ? data_icon("notifications") : 0;
  Icon shown[9];
  int n = 0;
#define SHOW(on, fn, count) if (on) shown[n++] = (Icon){ fn, count }
  SHOW(!phone, no_phone, 0);
  SHOW(st->watch_low, watch_low, 0);
  SHOW(phone && data_icon("phone_low"), phone_low, 0);
  SHOW(st->quiet, quiet, 0);
  SHOW(notes, notifications, notes);
  SHOW(st->alarm, alarm, 0);
  SHOW(st->battery.is_plugged, charging, 0);
  SHOW(phone && data_icon("offline"), offline, 0);
  SHOW(phone && data_icon("music"), music, 0);
#undef SHOW
  int w = -GAP;
  for (int i = 0; i < n; i++) w += icon_width(&shown[i], font) + GAP;
  while (n > 1 && w > ROOM) w -= icon_width(&shown[--n], font) + GAP; // the least important give way

  int x = centre.x - w / 2;
  for (int i = 0; i < n; i++) {
    graphics_context_set_stroke_color(ctx, s_color);
    graphics_context_set_stroke_width(ctx, 2);
    shown[i].fn(ctx, GPoint(x, centre.y));
    char c[4];
    count_text(shown[i].count, c, sizeof(c));
    if (c[0]) {
      graphics_context_set_text_color(ctx, s_color);
      graphics_draw_text(ctx, c, font, GRect(x + SIZE + COUNT_GAP, centre.y - 3, 20, 18), GTextOverflowModeFill,
                         GTextAlignmentLeft, NULL);
    }
    x += icon_width(&shown[i], font) + GAP;
  }
}

void icons_sun(GContext *ctx, GPoint o, bool rise, GColor color) {
  graphics_context_set_fill_color(ctx, color);
  graphics_fill_circle(ctx, GPoint(o.x + 6, o.y + 9), 4);
  graphics_context_set_fill_color(ctx, GColorBlack);
  graphics_fill_rect(ctx, GRect(o.x, o.y + 10, 13, 5), 0, GCornerNone);
  graphics_context_set_stroke_color(ctx, color);
  graphics_context_set_stroke_width(ctx, 1);
  graphics_draw_line(ctx, GPoint(o.x, o.y + 10), GPoint(o.x + 12, o.y + 10));
  int tip = rise ? o.y : o.y + 3, base = rise ? o.y + 3 : o.y;
  graphics_draw_line(ctx, GPoint(o.x + 3, base), GPoint(o.x + 6, tip));
  graphics_draw_line(ctx, GPoint(o.x + 6, tip), GPoint(o.x + 9, base));
}
