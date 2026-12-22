'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const COLORS = [
  null,
  '#4dd0e1', // I - cyan
  '#ffd54f', // O - yellow
  '#ba68c8', // T - purple
  '#81c784', // S - green
  '#e57373', // Z - red
  '#90caf9', // J - pale blue
  '#ffb74d', // L - orange
  '#9e9e9e', // Tuerca - gris metálico
  '#f06292', // Comodín - rosa
  '#ef5350', // Bomba
  '#fdd835', // Rayo (fila)
  '#fdd835', // Rayo (columna)
  '#ab47bc', // Tinte
  '#8d6e63', // Gravedad
  '#29b6f6', // Congelar
];

const WILD = 9;
const BOMB = 10;
const BEAM_ROW = 11;
const BEAM_COL = 12;
const DYE = 13;
const GRAVITY = 14;
const FREEZE = 15;

// Icono dibujado sobre el bloque, por índice de color
const ICONS = {
  [WILD]: '★',
  [BOMB]: '💣',
  [BEAM_ROW]: '↔',
  [BEAM_COL]: '↕',
  [DYE]: '🎨',
  [GRAVITY]: '⬇',
  [FREEZE]: '❄',
};

// Cada skin tiene su paleta (mismos índices que COLORS) y dibuja el cuerpo del bloque
const SKINS = {
  retro: { label: 'Retro', colors: COLORS, draw: drawRetroBlock },
  neon: {
    label: 'Neon',
    colors: [
      null, '#00f0ff', '#fff200', '#d94bff', '#39ff14', '#ff3860', '#4d8dff', '#ff9a1f',
      '#c8d0ff', '#ff3fd0', '#ff4040', '#ffe600', '#ffe600', '#c062ff', '#ff8a5c', '#1fc8ff',
    ],
    draw: drawNeonBlock,
  },
  pastel: {
    label: 'Pastel',
    colors: [
      null, '#a8e6ef', '#fdeaa7', '#d7bde8', '#bfe3c0', '#f5b7b1', '#bcd4f6', '#fbd0a4',
      '#cfd2da', '#f8bbd9', '#f4a6a6', '#fbe58f', '#fbe58f', '#d9a8e2', '#cbb3a8', '#a6dcf7',
    ],
    draw: drawPastelBlock,
  },
  pixel: {
    label: 'Pixel art',
    colors: [
      null, '#29b6c8', '#e8b923', '#9c4fc4', '#4caf50', '#e04848', '#4a7fe0', '#ee8a22',
      '#8a8f99', '#e8558f', '#e53935', '#f2c81d', '#f2c81d', '#9c3fb0', '#a1745f', '#1e9fe0',
    ],
    draw: drawPixelBlock,
  },
};

// Textura de 7×7 "píxeles": l = luz, d = sombra
const PIXEL_PATTERN = [
  'llllll.',
  'l.....d',
  'l.ll..d',
  'l.l...d',
  'l...d.d',
  'l..dd.d',
  '.dddddd',
];

const NEON_PAD = 12; // margen del sprite para que quepa el resplandor
const neonSprites = new Map();

const PIECES = [
  null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], // I
  [[2,2],[2,2]],                               // O
  [[0,3,0],[3,3,3],[0,0,0]],                  // T
  [[0,4,4],[4,4,0],[0,0,0]],                  // S
  [[5,5,0],[0,5,5],[0,0,0]],                  // Z
  [[6,0,0],[6,6,6],[0,0,0]],                  // J
  [[0,0,7],[7,7,7],[0,0,0]],                  // L
  [[8,8,8],[8,0,8],[8,8,8]],                  // Tuerca
];

const LINE_SCORES = [0, 100, 300, 500, 800];
const POWER_EVERY = 5;
const POWER_CELL_SCORE = 10;
const FREEZE_MS = 5000;
const FLASH_MS = 250;
const RECORDS_KEY = 'records';
const TOP_SIZE = 5;
const NAME_MAX = 12;
const MAX_START_LEVEL = 10;

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const restartBtn = document.getElementById('restart-btn');
const themeToggle = document.getElementById('theme-toggle');
const themeLabel = document.getElementById('theme-label');
const powerStatusEl = document.getElementById('power-status');
const skinSelect = document.getElementById('skin-select');
const startScreen = document.getElementById('start-screen');
const startTable = document.getElementById('start-table');
const playBtn = document.getElementById('play-btn');
const gameoverRecords = document.getElementById('gameover-records');
const gameoverTable = document.getElementById('gameover-table');
const scoreForm = document.getElementById('score-form');
const playerName = document.getElementById('player-name');
const resetRecordsBtns = document.querySelectorAll('.reset-records-btn');
const pauseOverlay = document.getElementById('pause-overlay');
const resumeBtn = document.getElementById('resume-btn');
const pauseRestartBtn = document.getElementById('pause-restart-btn');
const controlsBtn = document.getElementById('controls-btn');
const pauseControls = document.getElementById('pause-controls');
const startLevelSelect = document.getElementById('start-level');

let gridColor = '#22222e';
let shineColor = 'rgba(255,255,255,0.12)';
let skin = SKINS.retro;
let themePref = 'dark';
let skinByPointer = false;

function applyTheme(theme) {
  themePref = theme;
  // Neon es siempre oscuro, sin perder la preferencia guardada
  const light = theme === 'light' && skin !== SKINS.neon;
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
  themeToggle.setAttribute('aria-checked', String(light));
  themeLabel.textContent = light ? 'Modo oscuro' : 'Modo claro';
  const styles = getComputedStyle(document.documentElement);
  gridColor = styles.getPropertyValue('--grid').trim();
  shineColor = styles.getPropertyValue('--block-shine').trim();
  try { localStorage.setItem('theme', theme); } catch (e) {}
  // El loop está detenido en pausa / game over: redibujar manualmente
  if (current) draw();
  if (next) drawNext();
}

function toggleTheme() {
  if (skin === SKINS.neon) return;
  applyTheme(themePref === 'light' ? 'dark' : 'light');
}

function loadTheme() {
  let saved = null;
  try { saved = localStorage.getItem('theme'); } catch (e) {}
  applyTheme(saved === 'light' ? 'light' : 'dark');
}

function applySkin(name) {
  if (!Object.hasOwn(SKINS, name)) name = 'retro';
  skin = SKINS[name];
  document.documentElement.dataset.skin = name;
  skinSelect.value = name;
  themeToggle.disabled = skin === SKINS.neon;
  try { localStorage.setItem('skin', name); } catch (e) {}
  // Después de data-skin: relee las variables CSS y repinta
  applyTheme(themePref);
}

function loadSkin() {
  for (const [name, { label }] of Object.entries(SKINS)) skinSelect.add(new Option(label, name));
  let saved = null;
  try { saved = localStorage.getItem('skin'); } catch (e) {}
  applySkin(saved);
}

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId;
let pendingPowers, freezeLeft, flash;
let combo, gameBestCombo;
let pendingScore = null; // puntuación de la partida terminada que aún no se ha guardado
let records = emptyRecords();

function emptyRecords() {
  return { top: [], bestCombo: 0, maxLines: 0 };
}

// Si localStorage no está disponible se conserva la copia en memoria
let storageReadOnly = false;

function loadRecords() {
  if (storageReadOnly) return records;
  let raw;
  try { raw = localStorage.getItem(RECORDS_KEY); } catch (e) { return records; }
  try {
    const data = JSON.parse(raw);
    const isCount = v => Number.isInteger(v) && v >= 0;
    if (data && isCount(data.bestCombo) && isCount(data.maxLines) && Array.isArray(data.top) &&
        data.top.every(e => e && typeof e.name === 'string' && isCount(e.score))) {
      const top = data.top
        .map(e => ({ name: e.name.slice(0, NAME_MAX), score: e.score }))
        .sort((a, b) => b.score - a.score)
        .slice(0, TOP_SIZE);
      return { top, bestCombo: data.bestCombo, maxLines: data.maxLines };
    }
  } catch (e) {}
  return emptyRecords();
}

function storeRecords() {
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
  } catch (e) {
    storageReadOnly = true;
  }
}

function qualifies(value) {
  const { top } = records;
  return value > 0 && (top.length < TOP_SIZE || value > top[TOP_SIZE - 1].score);
}

// Tabla y marcas para la pantalla de inicio y la de game over
function renderRecords(container, highlight = -1) {
  const add = (parent, tag, text) => {
    const el = parent.appendChild(document.createElement(tag));
    if (text !== undefined) el.textContent = text;
    return el;
  };
  container.textContent = '';
  if (records.top.length) {
    const table = add(container, 'table');
    records.top.forEach((entry, i) => {
      const row = add(table, 'tr');
      if (i === highlight) row.className = 'highlight';
      add(row, 'td', `${i + 1}.`);
      add(row, 'td', entry.name);
      add(row, 'td', entry.score.toLocaleString());
    });
  } else {
    add(container, 'p', 'Todavía no hay records');
  }
  add(container, 'p', `Mejor combo: ${records.bestCombo}`);
  add(container, 'p', `Líneas máximas: ${records.maxLines}`);
}

function savePendingScore() {
  if (pendingScore === null) return;
  records = loadRecords();
  if (!qualifies(pendingScore)) {
    // Otra pestaña puede haber llenado el top mientras tanto
    scoreForm.classList.add('hidden');
    renderRecords(gameoverTable);
    return;
  }
  const name = playerName.value.trim() || 'Anónimo';
  // En caso de empate, la nueva queda por debajo de la existente
  let pos = records.top.findIndex(e => e.score < pendingScore);
  if (pos === -1) pos = records.top.length;
  records.top.splice(pos, 0, { name, score: pendingScore });
  records.top.length = Math.min(records.top.length, TOP_SIZE);
  storeRecords();
  pendingScore = null;
  scoreForm.classList.add('hidden');
  renderRecords(gameoverTable, pos);
}

function showGameOverRecords() {
  records = loadRecords();
  records.bestCombo = Math.max(records.bestCombo, gameBestCombo);
  records.maxLines = Math.max(records.maxLines, lines);
  storeRecords();
  pendingScore = score > 0 ? score : null;
  playerName.value = '';
  renderRecords(gameoverTable);
  gameoverRecords.classList.remove('hidden');
  const enters = qualifies(score);
  scoreForm.classList.toggle('hidden', !enters);
  if (enters) playerName.focus();
}

function resetRecords() {
  if (!confirm('¿Borrar todos los records?')) return;
  records = emptyRecords();
  storeRecords();
  renderRecords(startTable);
  renderRecords(gameoverTable);
  // La partida recién terminada, si no se ha guardado, todavía puede guardarse
  scoreForm.classList.toggle('hidden', pendingScore === null);
}

let startLevel = 1; // elegido en el menú, para la próxima partida
let baseLevel;      // nivel con el que empezó la partida en curso
const heldKeys = new Set();    // teclas pulsadas ahora mismo
const blockedKeys = new Set(); // pulsadas al reanudar/reiniciar: ignoradas hasta soltarlas

function dropIntervalFor(lvl) {
  return Math.max(100, 1000 - (lvl - 1) * 90);
}

function setStartLevel(value) {
  const n = Number(value);
  startLevel = Number.isInteger(n) && n >= 1 && n <= MAX_START_LEVEL ? n : 1;
  startLevelSelect.value = String(startLevel);
}

function loadStartLevel() {
  let saved = null;
  try { saved = localStorage.getItem('startLevel'); } catch (e) {}
  setStartLevel(saved);
}

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function randomPiece() {
  const type = Math.floor(Math.random() * (PIECES.length - 1)) + 1;
  const shape = PIECES[type].map(row => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function randomPower() {
  const powers = [BOMB, BEAM_ROW, DYE, GRAVITY, FREEZE];
  let type = powers[Math.floor(Math.random() * powers.length)];
  // La dirección del rayo se sortea aparte para que no salga el doble
  if (type === BEAM_ROW && Math.random() < 0.5) type = BEAM_COL;
  return { type, power: true, shape: [[type]], x: Math.floor(COLS / 2), y: 0 };
}

function collide(shape, ox, oy) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotateCW(shape) {
  const rows = shape.length, cols = shape[0].length;
  const result = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function tryRotate() {
  const rotated = rotateCW(current.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(rotated, current.x + kick, current.y)) {
      current.shape = rotated;
      current.x += kick;
      return;
    }
  }
}

function merge() {
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        board[current.y + r][current.x + c] = current.shape[r][c];
}

// Cada comodín tapa un hueco de su fila
function isRowFull(row) {
  let empty = 0;
  let wild = 0;
  for (const v of row) {
    if (v === 0) empty++;
    else if (v === WILD) wild++;
  }
  return empty <= wild;
}

function clearLines() {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (isRowFull(board[r])) {
      board.splice(r, 1);
      board.unshift(new Array(COLS).fill(0));
      cleared++;
      r++;
    }
  }
  if (cleared) {
    pendingPowers += Math.floor((lines + cleared) / POWER_EVERY) - Math.floor(lines / POWER_EVERY);
    lines += cleared;
    // Tinte y Gravedad pueden completar más de 4 filas a la vez
    score += LINE_SCORES[Math.min(cleared, LINE_SCORES.length - 1)] * level;
    level = baseLevel + Math.floor(lines / 10);
    dropInterval = dropIntervalFor(level);
    updateHUD();
  }
  return cleared;
}

// Vacía las celdas indicadas, puntúa los bloques destruidos y las resalta
function destroyCells(cells) {
  let destroyed = 0;
  for (const [x, y] of cells) {
    if (board[y][x]) destroyed++;
    board[y][x] = 0;
  }
  score += destroyed * POWER_CELL_SCORE * level;
  flash = { cells, left: FLASH_MS };
}

function explode(x, y) {
  const cells = [];
  for (let r = Math.max(0, y - 1); r <= Math.min(ROWS - 1, y + 1); r++)
    for (let c = Math.max(0, x - 1); c <= Math.min(COLS - 1, x + 1); c++)
      cells.push([c, r]);
  destroyCells(cells);
}

function beamRow(y) {
  // Si la fila de aterrizaje está vacía, actúa sobre la fila de apoyo
  const target = board[y].every(v => v === 0) && y + 1 < ROWS ? y + 1 : y;
  destroyCells(Array.from({ length: COLS }, (_, c) => [c, target]));
  board.splice(target, 1);
  board.unshift(new Array(COLS).fill(0));
}

function beamColumn(x) {
  destroyCells(Array.from({ length: ROWS }, (_, r) => [x, r]));
}

function mostCommonColor() {
  const counts = new Array(WILD).fill(0);
  for (const row of board)
    for (const v of row)
      if (v && v !== WILD) counts[v]++;
  const max = Math.max(...counts);
  return max ? counts.indexOf(max) : 0;
}

function dye(x, y) {
  let color = y + 1 < ROWS ? board[y + 1][x] : 0;
  if (!color || color === WILD) color = mostCommonColor();
  if (!color) return;
  board = board.map(row => row.map(v => (v === color ? WILD : v)));
}

function applyGravity() {
  for (let c = 0; c < COLS; c++) {
    const stack = board.map(row => row[c]).filter(v => v !== 0);
    const offset = ROWS - stack.length;
    for (let r = 0; r < ROWS; r++)
      board[r][c] = r < offset ? 0 : stack[r - offset];
  }
}

function applyPower({ type, x, y }) {
  switch (type) {
    case BOMB: explode(x, y); break;
    case BEAM_ROW: beamRow(y); break;
    case BEAM_COL: beamColumn(x); break;
    case DYE: dye(x, y); break;
    case GRAVITY: applyGravity(); break;
    case FREEZE: freezeLeft = FREEZE_MS; break;
  }
  updateHUD();
}

function ghostY() {
  let gy = current.y;
  while (!collide(current.shape, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  const gy = ghostY();
  score += (gy - current.y) * 2;
  current.y = gy;
  lockPiece();
}

function softDrop() {
  if (!collide(current.shape, current.x, current.y + 1)) {
    current.y++;
    score += 1;
    updateHUD();
  } else {
    lockPiece();
  }
}

function lockPiece() {
  // Los power-ups se consumen al aterrizar: no dejan bloque
  if (current.power) applyPower(current);
  else merge();
  // Combo: piezas seguidas que eliminan líneas; un power-up sin líneas no lo rompe
  if (clearLines()) gameBestCombo = Math.max(gameBestCombo, ++combo);
  else if (!current.power) combo = 0;
  spawn();
}

function spawn() {
  current = next;
  if (pendingPowers > 0) {
    pendingPowers--;
    next = randomPower();
  } else {
    next = randomPiece();
  }
  if (collide(current.shape, current.x, current.y)) {
    endGame();
  }
  drawNext();
  updatePowerStatus();
}

function updateHUD() {
  scoreEl.textContent = score.toLocaleString();
  linesEl.textContent = lines;
  levelEl.textContent = level;
  updatePowerStatus();
}

function updatePowerStatus() {
  const frozen = freezeLeft > 0;
  let text;
  if (frozen) {
    text = `❄ ${(freezeLeft / 1000).toFixed(1).replace('.', ',')} s`;
  } else if (next.power) {
    text = '¡Siguiente!';
  } else {
    const left = POWER_EVERY - (lines % POWER_EVERY);
    text = left === 1 ? 'en 1 línea' : `en ${left} líneas`;
  }
  powerStatusEl.textContent = text;
  canvas.classList.toggle('frozen', frozen);
}

function drawRetroBlock(context, px, py, size, color) {
  context.fillStyle = color;
  context.fillRect(px + 1, py + 1, size - 2, size - 2);
  // highlight
  context.fillStyle = shineColor;
  context.fillRect(px + 1, py + 1, size - 2, 4);
}

// shadowBlur es caro: cada bloque con resplandor se dibuja una vez y se reutiliza
function neonSprite(size, color) {
  const key = `${color}|${size}`;
  let sprite = neonSprites.get(key);
  if (!sprite) {
    sprite = document.createElement('canvas');
    sprite.width = sprite.height = size + NEON_PAD * 2;
    const s = sprite.getContext('2d');
    s.shadowColor = color;
    s.shadowBlur = 12;
    s.fillStyle = color;
    s.fillRect(NEON_PAD + 3, NEON_PAD + 3, size - 6, size - 6);
    s.shadowBlur = 0;
    s.strokeStyle = 'rgba(255,255,255,0.7)';
    s.lineWidth = 1.5;
    s.strokeRect(NEON_PAD + 4.5, NEON_PAD + 4.5, size - 9, size - 9);
    neonSprites.set(key, sprite);
  }
  return sprite;
}

function drawNeonBlock(context, px, py, size, color) {
  context.drawImage(neonSprite(size, color), px - NEON_PAD, py - NEON_PAD);
}

// Con arcTo en lugar de roundRect, que falta en navegadores antiguos
function fillRounded(context, x, y, w, h, radius) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.arcTo(x + w, y, x + w, y + h, radius);
  context.arcTo(x + w, y + h, x, y + h, radius);
  context.arcTo(x, y + h, x, y, radius);
  context.arcTo(x, y, x + w, y, radius);
  context.fill();
}

function drawPastelBlock(context, px, py, size, color) {
  context.fillStyle = color;
  fillRounded(context, px + 1, py + 1, size - 2, size - 2, 8);
  context.fillStyle = 'rgba(255,255,255,0.45)';
  fillRounded(context, px + 5, py + 4, size - 10, 5, 2.5);
}

function drawPixelBlock(context, px, py, size, color) {
  context.fillStyle = color;
  context.fillRect(px + 1, py + 1, size - 2, size - 2);
  const unit = (size - 2) / PIXEL_PATTERN.length;
  PIXEL_PATTERN.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      if (row[c] === '.') continue;
      context.fillStyle = row[c] === 'l' ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.3)';
      context.fillRect(px + 1 + c * unit, py + 1 + r * unit, unit, unit);
    }
  });
}

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  context.globalAlpha = alpha ?? 1;
  skin.draw(context, x * size, y * size, size, skin.colors[colorIndex]);
  const icon = ICONS[colorIndex];
  if (icon) {
    context.fillStyle = '#1e1e2a';
    context.font = `${Math.floor(size * 0.6)}px system-ui, sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(icon, x * size + size / 2, y * size + size / 2 + 2);
  }
  context.globalAlpha = 1;
}

function drawGrid() {
  ctx.strokeStyle = gridColor;
  ctx.lineWidth = 0.5;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * BLOCK, 0);
    ctx.lineTo(c * BLOCK, ROWS * BLOCK);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * BLOCK);
    ctx.lineTo(COLS * BLOCK, r * BLOCK);
    ctx.stroke();
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();

  // board
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      drawBlock(ctx, c, r, board[r][c], BLOCK);

  // destello de Bomba y Rayo
  if (flash) {
    ctx.globalAlpha = Math.max(0, flash.left / FLASH_MS) * 0.7;
    ctx.fillStyle = skin.colors[BEAM_ROW];
    for (const [x, y] of flash.cells) ctx.fillRect(x * BLOCK, y * BLOCK, BLOCK, BLOCK);
    ctx.globalAlpha = 1;
  }

  // ghost
  const gy = ghostY();
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, 0.2);

  // current piece
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      drawBlock(ctx, current.x + c, current.y + r, current.shape[r][c], BLOCK);
}

function drawNext() {
  const NB = 30;
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  const shape = next.shape;
  // El power-up (1×1) va centrado exacto; las piezas, alineadas a la rejilla
  const center = n => (next.power ? (4 - n) / 2 : Math.floor((4 - n) / 2));
  const offX = center(shape[0].length);
  const offY = center(shape.length);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB);
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  overlayTitle.textContent = 'GAME OVER';
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`;
  overlay.classList.remove('hidden');
  showGameOverRecords();
}

function blockHeldKeys() {
  for (const code of heldKeys) blockedKeys.add(code);
}

function setControlsExpanded(expanded) {
  controlsBtn.setAttribute('aria-expanded', String(expanded));
  pauseControls.hidden = !expanded;
}

function openPauseMenu() {
  setControlsExpanded(false);
  pauseOverlay.classList.remove('hidden');
  resumeBtn.focus();
}

function closePauseMenu() {
  // Soltar el foco para que Espacio/Enter no activen un botón oculto
  if (pauseOverlay.contains(document.activeElement)) document.activeElement.blur();
  pauseOverlay.classList.add('hidden');
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  if (!paused) {
    closePauseMenu();
    blockHeldKeys();
    lastTime = performance.now();
    // loop() reprograma el frame; no llamar a requestAnimationFrame aquí
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    openPauseMenu();
  }
}

function loop(ts) {
  const dt = ts - lastTime;
  lastTime = ts;
  if (flash) {
    flash.left -= dt;
    if (flash.left <= 0) flash = null;
  }
  if (freezeLeft > 0) {
    freezeLeft = Math.max(0, freezeLeft - dt);
    updatePowerStatus();
  } else {
    dropAccum += dt;
  }
  if (dropAccum >= dropInterval) {
    dropAccum = 0;
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
    } else {
      lockPiece();
    }
  }
  draw();
  // endGame() no puede cancelar el frame en curso: no programar el siguiente
  if (!gameOver) animId = requestAnimationFrame(loop);
}

function init() {
  // Reiniciar sin haber guardado conserva la puntuación
  savePendingScore();
  pendingScore = null;
  gameoverRecords.classList.add('hidden');
  startScreen.classList.add('hidden');
  combo = 0;
  gameBestCombo = 0;
  board = createBoard();
  score = 0;
  lines = 0;
  baseLevel = startLevel;
  level = baseLevel;
  paused = false;
  gameOver = false;
  dropInterval = dropIntervalFor(level);
  dropAccum = 0;
  pendingPowers = 0;
  freezeLeft = 0;
  flash = null;
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  overlay.classList.add('hidden');
  closePauseMenu();
  blockHeldKeys();
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  // Las teclas sobre el selector de skin no llegan al juego, salvo que se abriera
  // con el ratón (cerrarlo sin cambiar no dispara 'change') o se pulse Escape
  if (e.target === skinSelect) {
    if (!skinByPointer && e.code !== 'Escape') return;
    e.preventDefault();
    e.target.blur();
    if (e.code === 'Escape') return; // cierra el selector, sin pausar
  }
  heldKeys.add(e.code);
  // Una pulsación nueva implica que se soltó, aunque el keyup no llegara (p. ej. con Cmd)
  if (!e.repeat) blockedKeys.delete(e.code);
  if (e.target instanceof HTMLInputElement) return; // escribiendo el nombre
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (!e.repeat) togglePause();
    return;
  }
  if (e.code === 'KeyT') { toggleTheme(); return; }
  if (paused) {
    // Espacio es la caída: no debe reanudar ni reiniciar por tener el foco un botón
    if (e.code === 'Space' && (e.target === resumeBtn || e.target === pauseRestartBtn)) e.preventDefault();
    return;
  }
  if (gameOver) return;
  if (blockedKeys.has(e.code)) {
    if (e.code === 'Space') e.preventDefault();
    return;
  }
  switch (e.code) {
    case 'ArrowLeft':
      if (!collide(current.shape, current.x - 1, current.y)) current.x--;
      break;
    case 'ArrowRight':
      if (!collide(current.shape, current.x + 1, current.y)) current.x++;
      break;
    case 'ArrowDown':
      softDrop();
      break;
    case 'ArrowUp':
    case 'KeyX':
      tryRotate();
      break;
    case 'Space':
      e.preventDefault();
      hardDrop();
      break;
  }
  updateHUD();
});

document.addEventListener('keyup', e => {
  // Firefox activa los botones con Espacio en el keyup
  if (paused && e.code === 'Space' && (e.target === resumeBtn || e.target === pauseRestartBtn)) e.preventDefault();
  heldKeys.delete(e.code);
  blockedKeys.delete(e.code);
});
// Sin foco no llegan los keyup: olvidar las teclas
window.addEventListener('blur', () => {
  heldKeys.clear();
  blockedKeys.clear();
});

restartBtn.addEventListener('click', init);
resumeBtn.addEventListener('click', togglePause);
pauseRestartBtn.addEventListener('click', init);
controlsBtn.addEventListener('click', () => {
  setControlsExpanded(controlsBtn.getAttribute('aria-expanded') !== 'true');
});
startLevelSelect.addEventListener('change', () => {
  setStartLevel(startLevelSelect.value);
  try { localStorage.setItem('startLevel', String(startLevel)); } catch (e) {}
});
themeToggle.addEventListener('click', () => {
  toggleTheme();
  themeToggle.blur(); // evita que Espacio active el botón durante la partida
});

skinSelect.addEventListener('pointerdown', () => { skinByPointer = true; });
skinSelect.addEventListener('blur', () => { skinByPointer = false; });
skinSelect.addEventListener('change', () => {
  applySkin(skinSelect.value);
  skinSelect.blur(); // las flechas vuelven al juego
});

playBtn.addEventListener('click', init);
scoreForm.addEventListener('submit', e => {
  e.preventDefault(); // Enter y el botón Guardar envían el formulario
  savePendingScore();
});
// Una tecla mantenida desde la partida no debe escribir en el nombre
playerName.addEventListener('keydown', e => {
  if (e.repeat && e.key.length === 1) e.preventDefault();
});
resetRecordsBtns.forEach(btn => btn.addEventListener('click', resetRecords));

loadTheme();
loadSkin();
loadStartLevel();
// La partida no empieza hasta pulsar Jugar
gameOver = true;
records = loadRecords();
renderRecords(startTable);
