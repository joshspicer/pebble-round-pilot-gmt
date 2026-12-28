#pragma once
#include <pebble.h>
#include "palette.h"

// Complications: the kinds of data a spot on the face can show. The phone's settings page puts one in each
// spot (pkjs/catalog.js, which lists the same ids); comps.c turns each into what its spot draws.
typedef enum {
  COMP_NONE, COMP_DATE, COMP_AIRPORT, COMP_RAIN, COMP_TEMP, COMP_SUN, COMP_EVENT, COMP_BATTERY, COMP_STEPS, COMP_WIND,
  COMP_TAPE, COMP_RUNWAY, COMP_PICKS, COMP_AUTO, COMP_COUNT,
  COMP_CARDS // how many flashcards are due: only a spot that chooses for itself shows it (comps_settle)
} Comp;

// The face's spots, top to bottom: their places are in draw.c.
typedef enum { SPOT_TOP, SPOT_WIDE, SPOT_LEFT, SPOT_RIGHT, SPOT_CARD, SPOT_COUNT } Spot;

// What a pill shows, already fitted to the room it was given.
typedef enum {
  PIECE_TEXT,   // plain text
  PIECE_WX,     // the airport line: each word in its own colour (text.c text_wx)
  PIECE_SUN,    // sun icons and clock times: the next sunrise and sunset
  PIECE_TAPE,   // the forecast tape (tape.c), `width` px wide
} PieceKind;

typedef struct {
  PieceKind kind;
  char text[96];
  bool warn;          // PIECE_TEXT: over the settings' limit, in amber
  bool stale;         // out of date, or nothing to say: the whole line muted
  time_t sun[2];      // PIECE_SUN: up to two times, soonest first ...
  bool rise[2];       // ... and whether each is a sunrise
  int suns;
  int width;          // PIECE_TAPE: its width ...
  time_t now;         // ... the time it starts at ...
  bool more;          // ... and whether it's More Info's, the whole forecast
} Piece;

struct FaceState;

// The id the phone sends ("airport") as a Comp; COMP_NONE for "" or one this watch doesn't know.
Comp comp_from_id(const char *id, size_t len);
// What each spot shows for now, which is what the layout says, except where that's COMP_AUTO.
void comps_settle(const struct FaceState *st, Comp out[SPOT_COUNT]);
// What `c` shows in spot `s` with `room` px for its text. False: nothing to show (the pill is left out).
bool comp_piece(Comp c, Spot s, const struct FaceState *st, int room, Piece *out);
// The piece's width as drawn (draw.c sizes the top pill to it).
int piece_width(const Piece *p);
// Draws the piece centred in r (a pill's box).
void piece_draw(GContext *ctx, const Piece *p, GRect r, const Palette *pal);
