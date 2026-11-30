// Shared graphics: font, text and frame drawing, screen fades.
//
// Background tile layout (BG tiles live at 0x9000/0x8800, separate from sprites):
//   0..63    font, ASCII 32..95, so tile = char - 32 and tile 0 is a blank space
//   64..72   dialog frame (3x3)
//   80..     owned by the current scene (SCENE_TILES)
#ifndef GFX_H
#define GFX_H

#include <stdint.h>

#define FONT_TILES  0
#define FRAME_TILES 64
#define SCENE_TILES 80

#define SCREEN_TW 20  // screen size in tiles
#define SCREEN_TH 18

// The HUD: the bottom tile row, on the window layer. The hardware draws the
// window from line WY to the bottom of the screen with no per-frame work, so a
// bottom HUD is free; a top one would need a scanline interrupt to switch the
// window off again every frame (decided in RogueGB, ROADMAP 2026-10-12). Sprites
// are cut off at HUD_WY by gfx_sprite_split so they don't draw over it. One row
// leaves a 17-row playfield: exactly the pitch (game.h).
#define HUD_ROWS 1
#define PLAYFIELD_TH (SCREEN_TH - HUD_ROWS)  // 17 rows: 160x136 px
#define HUD_WY (PLAYFIELD_TH * 8)            // 136

// Background scroll, applied by the vblank interrupt (together with the sprite
// update), so the background and sprites always move in the same frame.
extern uint8_t scroll_x;
extern uint8_t scroll_y;

// VRAM updates queued during the frame and written by the vblank interrupt, when
// VRAM can be written without waiting. Writing while the screen is drawing costs a
// wait per byte, which made streaming a row, or swapping a sprite's animation
// frame, take a large part of the frame. wait_frame() calls gfx_commit(), which
// hands everything queued this frame to the next vblank.
//
// Background map strips (a row or a column of tiles):
#define STRIP_MAX_LEN 23  // also STRIP_SIZE in vram_queue.s
#define STRIP_MAX 8
// x, y: background map tile coordinates (wrapped to 0-31). vertical: column if 1.
// Returns the buffer to fill with `len` tiles (flushing first if the queue is full).
uint8_t *gfx_strip(uint8_t x, uint8_t y, uint8_t vertical, uint8_t len);
// The same, with tile attributes too: fill len attributes at the returned
// pointer + STRIP_MAX_LEN (written to VRAM bank 1 at the same cells).
uint8_t *gfx_strip_attr(uint8_t x, uint8_t y, uint8_t vertical, uint8_t len);
// Byte copies into VRAM (tile data). `src` must stay valid until the next vblank.
// `bank` is the ROM bank holding src (BANK(asset)), or 0 for bank 0 or RAM: the
// vblank handler switches it in for the copy and back afterwards.
// Six: a HUD redraw (two rows and the two right-hand pieces) and a sprite's new
// frame (two columns) can land on one frame; a seventh flushes, waiting per byte.
#define COPY_MAX 6
void gfx_vram_copy(uint8_t *dst, const uint8_t *src, uint8_t len, uint8_t bank);
// Whole tiles into VRAM bank 0 by the GBC's general DMA in vblank: 16 bytes in a few
// cycles, where the byte copies above take ~25 a byte (a 32x24 sprite frame, 192
// bytes, would be most of vblank). src in WRAM bank wbank (art_copy put it there:
// 2 your side's art, 3 the CPU's), both 16-byte aligned; blocks: 16 bytes each, 1-128. Two a frame: returns 0, nothing
// queued, when two are or this frame's queue is already handed over (a frame run
// long): ask again next frame.
#define DMA_MAX 2
uint8_t gfx_dma(uint8_t *dst, const uint8_t *src, uint8_t blocks, uint8_t wbank);
// Copies art_copy_len bytes (not 0) from art_copy_src (ROM with its bank in, or
// 0xC000-0xCFFF) into WRAM bank art_copy_bank (2 or 3) at art_copy_dst (0xD000-0xDFFF).
// With interrupts off (CRITICAL): art_ram.s.
extern uint8_t *art_copy_dst;
extern const uint8_t *art_copy_src;
extern uint16_t art_copy_len;
extern uint8_t art_copy_bank;
void art_copy(void);
// Mark this frame's queued updates ready for the next vblank.
void gfx_commit(void);
// Ground ellipse, two sprites in VRAM bank 0; x/y are the projected feet.
void gfx_player_shadow(uint8_t first, int16_t x, int16_t y);
void gfx_player_shadow_init(uint8_t first);
void gfx_actor(uint8_t first, uint8_t tile, uint8_t wide, int16_t x, int16_t y, uint8_t pal, uint8_t flip);
// Write everything queued now (waits for VRAM access if the display is on).
void gfx_flush(void);

// Load the font and frame tiles and install the vblank scroll handler.
// Call once at boot; scenes never overwrite these tiles.
void gfx_init(void) BANKED;  // gfx_setup.c

// Clear the background map to blank, hide every sprite, hide the window.
void gfx_clear(void) BANKED;  // gfx_setup.c

// Draw text on the background (or window, with win_text) at tile x, y.
// Lowercase is drawn as uppercase; anything outside the font is a space.
void bkg_text(uint8_t x, uint8_t y, const char *s);
void win_text(uint8_t x, uint8_t y, const char *s);
void win_text_queued(uint8_t x, uint8_t y, const char *s);  // the same, written in vblank
// Draw an unsigned number, right-aligned in width tiles (zero-padded if zero_pad).
// Banked (menus only).
void bkg_number(uint8_t x, uint8_t y, uint16_t n, uint8_t width, uint8_t zero_pad) BANKED;
void win_number(uint8_t x, uint8_t y, uint16_t n, uint8_t width, uint8_t zero_pad) BANKED;

// Draw a framed box on the background or the window.
// Banked (gfx_setup.c): they take no strings, so they needn't be in bank 0.
void bkg_frame(uint8_t x, uint8_t y, uint8_t w, uint8_t h) BANKED;
void win_frame(uint8_t x, uint8_t y, uint8_t w, uint8_t h) BANKED;

// --- Color palettes (Game Boy Color: 8 background + 8 sprite palettes of 4
// colors, RGB555). The scenes set the base palettes; what's on screen is the
// base faded toward white by the current fade step, uploaded by the vblank
// handler (palette RAM can't be written while the screen draws). Every tile
// uses background palette 0 for now; sprites use 0, and 1 to flash. ---
#define PAL_COUNT 8
// Background palettes: 0-5 belong to the scene, 6-7 to the UI (window, HUD).
#define BG_PAL_SCENE 0
#define BG_SCENE_PALS 6
#define BG_PAL_UI 6
// Sprite palettes, by what uses them (the palette is bits 0-2 of a sprite's flags).
#define SPR_PAL_YOU 0     // your player: blue
#define SPR_PAL_FLASH 1   // white: a player charging flashes through it
#define SPR_PAL_CPU 2     // the CPU's player: red
#define SPR_PAL_TRAIL_POWER 3  // a power shot's trail: red
#define SPR_PAL_TRAIL_CURVE 4  // a curve's: blue
#define SPR_PAL_BALL 5
#define SPR_PAL_POWER 6   // a power shot: the ball on fire
#define SPR_PAL_UI 7      // the ball's shadow
extern uint16_t pal_base_bg[PAL_COUNT * 4], pal_base_obj[PAL_COUNT * 4];
// Put the base palettes on screen at fade step `step` (0 = as they are,
// FADE_STEPS = white); uploaded at the next vblank.
void gfx_set_fade(uint8_t step) BANKED;
// Colour k of sprite palette p, as it is and on screen: only that palette's uploaded,
// at the next vblank (a colour that pulses costs 8 bytes of the vblank, not 128).
void gfx_obj_color(uint8_t p, uint8_t k, uint16_t c);

// Sprites stop above a HUD: the window can't cover sprites, so from screen
// line `line` down they're switched off (an LCD interrupt at the line before,
// in its last moments), and back on at the next vblank. 0 = no split.
void gfx_sprite_split(uint8_t line) BANKED;
// Show or hide all sprites. Use this rather than SHOW_/HIDE_SPRITES while a
// split is on (the vblank would otherwise turn hidden sprites back on).
void gfx_sprites(uint8_t on);
extern uint8_t obj_restore;  // the split turned sprites off this frame
// A box at the top of the screen (dialogue): the window (from y = 0) shows down to
// screen line `line`, sprites only below it. 0 = off (the window and sprites on).
void gfx_box_split(uint8_t line) BANKED;
extern uint8_t split_box;

// Scene palettes (palettes.c).
// The title's: text, the gold display font, hints, the blinking prompt.
#define TITLE_PAL_TEXT 0
#define TITLE_PAL_GOLD 1
#define TITLE_PAL_HINT 2
#define TITLE_PAL_PROMPT 3
void palettes_title(void) BANKED;
// Play: the field (grass and lines), the boards, the goal nets (tools/tile-art.mjs).
#define PLAY_PAL_FIELD 0  // the court, its lines, the floor round it, the goals
#define PLAY_PAL_BOARD 1  // the boards along the top and bottom
#define PLAY_PAL_NET 4    // the net's tile rows: the field's, the band behind it color 0
#define PLAY_PAL_WALL 5   // the wall mini games' wall (src/play_mini.c)
#define PLAY_PAL_PANEL 7  // and a lit panel on it
void palettes_play(void) BANKED;
void palettes_futsal(void) BANKED;
// Menus (game over): the title's colors.
void palettes_menu(void) BANKED;

// Fade the background and sprite palettes to white / back to normal.
// Each takes FADE_STEPS * FADE_FRAMES frames.

#define FADE_STEPS  3
#define FADE_FRAMES 4
void fade_out(void) BANKED;  // gfx_setup.c
void fade_in(void) BANKED;

// Copying from a switchable ROM bank. Banked code must not switch banks itself
// (SWITCH_ROM would swap its own code out from under the CPU), so it calls these:
// they live in bank 0, switch to `bank`, copy, and switch back.
void banked_memcpy(void *dst, const void *src, uint16_t n, uint8_t bank);
// Packed futsal side cycle: four character heads plus three shared lower bodies.
void gfx_side(uint8_t first,uint8_t character,uint8_t pose,uint8_t x,uint8_t y,uint8_t flip);
uint8_t gfx_running_side(uint8_t previous,int8_t vx,int8_t vy);
void gfx_ball_init(uint8_t extra_first);
void gfx_ball_step(int16_t vx,int16_t vy);
uint8_t gfx_ball_tile(void);
void gfx_bicycle(uint8_t first,uint8_t tile,uint8_t x,int16_t y,uint8_t pal,uint8_t flip);
void banked_sprite_data(uint8_t first, uint8_t n, const uint8_t *data, uint8_t bank);
// The same into the Color's second VRAM bank (sprites whose flags have S_BANK).
void banked_sprite_data_vbk1(uint8_t first, uint8_t n, const uint8_t *data, uint8_t bank);
void banked_bkg_data(uint8_t first, uint8_t n, const uint8_t *data, uint8_t bank);

#endif
