# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Vanilla JavaScript Tetris (HTML5 Canvas + CSS). No dependencies, no build step, no tests, no linter. The README and UI text are in Spanish; keep user-facing strings in Spanish (e.g. `PAUSA`, `Puntuación:`, `Reiniciar`).

## Running

- Open `index.html` directly, or serve statically: `python3 -m http.server 8000` and visit `http://localhost:8000`.

## Architecture

Three files, with `game.js` holding all logic (loaded as a classic script, not a module):

- `index.html` defines the DOM that `game.js` looks up by ID at load time (`board`, `next-canvas`, `score`, `lines`, `level`, `overlay`, `overlay-title`, `overlay-score`, `restart-btn`). Renaming or removing an ID breaks the script.
- `style.css` styles the layout and the `.overlay` / `.hidden` classes used for the PAUSA and GAME OVER states.
- `game.js` uses module-level mutable state (`board`, `current`, `next`, `score`, `lines`, `level`, `paused`, `gameOver`, `dropInterval`, ...) that is reset in `init()`. `init()` also serves as the restart handler.

### Game loop and state flow

- `loop(ts)` runs via `requestAnimationFrame`. It accumulates elapsed time in `dropAccum`, applies gravity when it exceeds `dropInterval`, then calls `draw()`. Pause and game over stop the loop with `cancelAnimationFrame(animId)`. Unpausing resets `lastTime` so the paused duration is not counted.
- Piece lifecycle: `lockPiece()` → `merge()` → `clearLines()` → `spawn()`. `spawn()` promotes `next` to `current`, generates a new `next`, and calls `endGame()` if the new piece collides immediately.
- `clearLines()` owns level and speed progression (`level = floor(lines/10)+1`, `dropInterval = max(100, 1000 - (level-1)*90)`) and the line-clear score (`LINE_SCORES[cleared] * level`). Soft drop gives +1 per cell and hard drop +2 per cell.
- Pieces are 2D matrices of color indices. `PIECES` and `COLORS` are indexed 1–8, and 0 means empty. The same index is written into `board` on merge, so the color follows the cell.
- All movement goes through `collide(shape, ox, oy)`. Rotation (`tryRotate`) rotates a copy of the matrix clockwise and tries horizontal kicks `[0, -1, 1, -2, 2]`. There is no SRS or 7-bag, and piece choice is uniform random.
- `draw()` renders every frame: grid, board, ghost piece (`ghostY()`, alpha 0.2), then the current piece. The next-piece preview is redrawn only on `spawn()`.
- Keyboard input lives in a single `keydown` listener. `P` is handled before the `paused || gameOver` guard. The listener also calls `updateHUD()` after every key.
