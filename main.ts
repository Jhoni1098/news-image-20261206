// news-image-20261206 — "The World in One Day": a newspaper front-page poster
// summing up Sunday 6 December 2026, drawn entirely in code.
//
// How it works: a tiny raster canvas (RGB, 1024x1024) with rect / circle /
// triangle / thick-line primitives, text set in an embedded 5x7 pixel font,
// and a hand-rolled PNG encoder (zlib deflate + CRC32, Node standard library
// only). No network, no files read besides this source, so the program is
// deterministic: two runs write identical bytes to /output/entry.png
// (or $MAKEFUN_OUTPUT_DIR/entry.png outside the grader).
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

// ---------------------------------------------------------------------------
// Canvas
// ---------------------------------------------------------------------------

const W = 1024;
const H = 1024;

type RGB = [number, number, number];

const PAPER: RGB = [247, 243, 234];
const INK: RGB = [20, 33, 61];
const NAVY: RGB = [20, 33, 61];
const GOLD: RGB = [201, 162, 39];
const RED: RGB = [178, 34, 34];
const WHITE: RGB = [255, 255, 255];
const GREY: RGB = [90, 96, 110];
const LIGHT: RGB = [232, 226, 214];
const TEAL: RGB = [18, 110, 105];
const ORANGE: RGB = [214, 96, 20];
const GREEN: RGB = [34, 120, 60];

const px = new Uint8Array(W * H * 3);
for (let i = 0; i < W * H; i++) {
  px[i * 3] = PAPER[0];
  px[i * 3 + 1] = PAPER[1];
  px[i * 3 + 2] = PAPER[2];
}

function setPixel(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
}

function fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(W, Math.ceil(x + w));
  const y1 = Math.min(H, Math.ceil(y + h));
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) setPixel(xx, yy, c);
  }
}

function fillCircle(cx: number, cy: number, r: number, c: RGB): void {
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r * r) setPixel(x, y, c);
    }
  }
}

// Filled triangle by scanline interpolation.
function fillTriangle(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: RGB): void {
  const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
  const maxY = Math.min(H - 1, Math.ceil(Math.max(y0, y1, y2)));
  for (let y = minY; y <= maxY; y++) {
    const xs: number[] = [];
    const edges: Array<[number, number, number, number]> = [
      [x0, y0, x1, y1],
      [x1, y1, x2, y2],
      [x2, y2, x0, y0],
    ];
    for (const [ax, ay, bx, by] of edges) {
      if ((ay <= y && by > y) || (by <= y && ay > y)) {
        xs.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
      }
    }
    if (xs.length < 2) continue;
    const xa = Math.min(...xs);
    const xb = Math.max(...xs);
    for (let x = Math.floor(xa); x <= Math.ceil(xb); x++) setPixel(x, y, c);
  }
}

function drawLine(x0: number, y0: number, x1: number, y1: number, thickness: number, c: RGB): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(Math.abs(dx), Math.abs(dy), 1);
  const r = thickness / 2;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    fillCircle(x0 + dx * t, y0 + dy * t, r, c);
  }
}

// ---------------------------------------------------------------------------
// 5x7 pixel font (uppercase, digits, punctuation). Each glyph is 7 rows of
// 5 bits, written as strings of '#' (on) and '.' (off).
// ---------------------------------------------------------------------------

const FONT: Record<string, string[]> = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.####', '#....', '#....', '#....', '#....', '#....', '.####'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.####', '#....', '#....', '#.###', '#...#', '#...#', '.###.'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['.###.', '..#..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  '0': ['.###.', '#..##', '#.#.#', '##..#', '#...#', '#...#', '.###.'],
  '1': ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  '2': ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  '3': ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
  '4': ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  '5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  '6': ['.###.', '#....', '#....', '####.', '#...#', '#...#', '.###.'],
  '7': ['#####', '....#', '...#.', '..#..', '..#..', '..#..', '..#..'],
  '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  '9': ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
  '.': ['.....', '.....', '.....', '.....', '.....', '.##..', '.##..'],
  ',': ['.....', '.....', '.....', '.....', '.##..', '.##..', '.#...'],
  ':': ['.....', '.##..', '.##..', '.....', '.##..', '.##..', '.....'],
  ';': ['.....', '.##..', '.##..', '.....', '.##..', '.##..', '.#...'],
  '!': ['..#..', '..#..', '..#..', '..#..', '..#..', '.....', '..#..'],
  '?': ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'],
  "'": ['..#..', '..#..', '.#...', '.....', '.....', '.....', '.....'],
  '"': ['.#.#.', '.#.#.', '.#.#.', '.....', '.....', '.....', '.....'],
  '-': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
  '(': ['...#.', '..#..', '.#...', '.#...', '.#...', '..#..', '...#.'],
  ')': ['.#...', '..#..', '...#.', '...#.', '...#.', '..#..', '.#...'],
  '/': ['....#', '....#', '...#.', '..#..', '.#...', '#....', '#....'],
  '&': ['.##..', '#..#.', '#.#..', '.#...', '.#.#.', '#..#.', '.##.#'],
  '%': ['##..#', '#..#.', '...#.', '..#..', '.#...', '#..#.', '#..##'],
  '+': ['.....', '..#..', '..#..', '#####', '..#..', '..#..', '.....'],
  '=': ['.....', '.....', '#####', '.....', '#####', '.....', '.....'],
  '$': ['..#..', '.####', '#.#.#', '.#.#.', '.###.', '..#.#', '####.', '..#..'],
  '@': ['.###.', '#...#', '#.###', '#.#.#', '#.###', '#....', '.###.'],
  '#': ['.#.#.', '.#.#.', '#####', '.#.#.', '#####', '.#.#.', '.#.#.'],
  '*': ['.....', '.#.#.', '.###.', '#####', '.###.', '.#.#.', '.....'],
  _: ['.....', '.....', '.....', '.....', '.....', '.....', '#####'],
  '•': ['.....', '.....', '.###.', '.###.', '.###.', '.....', '.....'],
};

const CHAR_W = 6; // 5 glyph columns + 1 column of spacing
const CHAR_H = 7;

function textWidth(text: string, scale: number): number {
  return text.length * CHAR_W * scale - scale;
}

function drawText(x: number, y: number, text: string, scale: number, c: RGB): void {
  const upper = text.toUpperCase();
  for (let ci = 0; ci < upper.length; ci++) {
    const glyph = FONT[upper[ci]] ?? FONT['?']!;
    const gx = x + ci * CHAR_W * scale;
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        if (glyph[row]![col] === '#') {
          fillRect(gx + col * scale, y + row * scale, scale, scale, c);
        }
      }
    }
  }
}

function drawTextCentred(cx: number, y: number, text: string, scale: number, c: RGB): void {
  drawText(Math.round(cx - textWidth(text, scale) / 2), y, text, scale, c);
}

/** Word-wrap `text` to lines no wider than `maxWidth` px at `scale`. */
function wrapText(text: string, maxWidth: number, scale: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const trial = line === '' ? word : `${line} ${word}`;
    if (textWidth(trial, scale) <= maxWidth || line === '') line = trial;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line !== '') lines.push(line);
  return lines;
}

function drawWrapped(x: number, y: number, text: string, maxWidth: number, scale: number, lineGap: number, c: RGB): number {
  const lines = wrapText(text, maxWidth, scale);
  for (let i = 0; i < lines.length; i++) {
    drawText(x, y + i * (CHAR_H * scale + lineGap), lines[i]!, scale, c);
  }
  return lines.length;
}

// ---------------------------------------------------------------------------
// Pictograms (simple flat illustrations drawn with the primitives above)
// ---------------------------------------------------------------------------

/** A small US flag in a frame: 13 stripes, blue canton, star dots. */
function drawUsFlag(x: number, y: number, w: number, h: number): void {
  const stripeH = h / 13;
  for (let i = 0; i < 13; i++) {
    fillRect(x, y + i * stripeH, w, stripeH + 1, i % 2 === 0 ? RED : WHITE);
  }
  const cantonW = w * 0.42;
  const cantonH = stripeH * 7;
  fillRect(x, y, cantonW, cantonH, NAVY);
  for (let r = 0; r < 5; r++) {
    for (let cIdx = 0; cIdx < 6; cIdx++) {
      const sx = x + 12 + cIdx * ((cantonW - 24) / 5);
      const sy = y + 10 + r * ((cantonH - 20) / 4);
      fillCircle(sx, sy, 2.5, WHITE);
    }
  }
  fillRect(x, y, w, 4, INK);
  fillRect(x, y + h - 4, w, 4, INK);
  fillRect(x, y, 4, h, INK);
  fillRect(x + w - 4, y, 4, h, INK);
}

/** A flame: layered triangles in orange and gold, inside a dark roundel. */
function drawFlame(x: number, y: number, s: number): void {
  fillCircle(x + s / 2, y + s / 2, s / 2, NAVY);
  fillTriangle(x + s * 0.5, y + s * 0.14, x + s * 0.22, y + s * 0.62, x + s * 0.78, y + s * 0.62, ORANGE);
  fillTriangle(x + s * 0.5, y + s * 0.38, x + s * 0.32, y + s * 0.72, x + s * 0.68, y + s * 0.72, GOLD);
  fillRect(x + s * 0.18, y + s * 0.74, s * 0.64, s * 0.08, RED);
}

/** A mine site: mountain triangle, mine entrance, crossed pick lines. */
function drawMine(x: number, y: number, s: number): void {
  fillCircle(x + s / 2, y + s / 2, s / 2, TEAL);
  fillTriangle(x + s * 0.16, y + s * 0.78, x + s * 0.5, y + s * 0.24, x + s * 0.84, y + s * 0.78, [232, 226, 214]);
  fillTriangle(x + s * 0.42, y + s * 0.78, x + s * 0.5, y + s * 0.58, x + s * 0.58, y + s * 0.78, INK);
  drawLine(x + s * 0.3, y + s * 0.34, x + s * 0.68, y + s * 0.62, 4, GOLD);
  drawLine(x + s * 0.68, y + s * 0.34, x + s * 0.3, y + s * 0.62, 4, GOLD);
}

/** A missile arcing up, inside a dark roundel. */
function drawMissile(x: number, y: number, s: number): void {
  fillCircle(x + s / 2, y + s / 2, s / 2, RED);
  drawLine(x + s * 0.5, y + s * 0.2, x + s * 0.5, y + s * 0.62, 10, WHITE);
  fillTriangle(x + s * 0.5, y + s * 0.08, x + s * 0.4, y + s * 0.24, x + s * 0.6, y + s * 0.24, WHITE);
  fillTriangle(x + s * 0.38, y + s * 0.6, x + s * 0.5, y + s * 0.66, x + s * 0.42, y + s * 0.72, WHITE);
  fillTriangle(x + s * 0.62, y + s * 0.6, x + s * 0.5, y + s * 0.66, x + s * 0.58, y + s * 0.72, WHITE);
  fillTriangle(x + s * 0.5, y + s * 0.68, x + s * 0.42, y + s * 0.86, x + s * 0.58, y + s * 0.86, GOLD);
}

/** A capitol dome: dome, drum, columns and base. */
function drawCapitol(x: number, y: number, s: number): void {
  fillCircle(x + s / 2, y + s / 2, s / 2, GREEN);
  fillRect(x + s * 0.2, y + s * 0.68, s * 0.6, s * 0.12, WHITE);
  for (let i = 0; i < 5; i++) {
    fillRect(x + s * (0.24 + i * 0.11), y + s * 0.5, s * 0.045, s * 0.18, WHITE);
  }
  fillRect(x + s * 0.2, y + s * 0.46, s * 0.6, s * 0.05, WHITE);
  fillCircle(x + s * 0.5, y + s * 0.42, s * 0.13, WHITE);
  fillRect(x + s * 0.485, y + s * 0.26, s * 0.03, s * 0.08, WHITE);
}

// ---------------------------------------------------------------------------
// Poster layout (1024 x 1024)
// ---------------------------------------------------------------------------

const MARGIN = 36;

// Masthead
fillRect(0, 0, W, 148, NAVY);
fillRect(0, 148, W, 5, GOLD);
drawTextCentred(W / 2, 26, 'THE WORLD IN ONE DAY', 7, WHITE);
drawTextCentred(W / 2, 96, 'SUNDAY  •  6 DECEMBER 2026', 4, GOLD);

// Lead story card
const leadY = 176;
const leadH = 280;
fillRect(MARGIN, leadY, W - 2 * MARGIN, leadH, WHITE);
fillRect(MARGIN, leadY, W - 2 * MARGIN, 4, RED);
fillRect(MARGIN, leadY + 16, 200, 30, RED);
drawText(MARGIN + 12, leadY + 22, 'LEAD STORY', 3, WHITE);

drawUsFlag(MARGIN + 24, leadY + 62, 250, 180);
drawText(MARGIN + 24, leadY + 246, 'FORT HOOD, TEXAS', 2, GREY);

const lx = MARGIN + 300;
const lw = W - MARGIN - lx - 24;
const leadHeadLines = wrapText('FIRST U.S. MILITARY FIRING-SQUAD EXECUTION SINCE 1961', lw, 5);
drawWrapped(lx, leadY + 58, 'FIRST U.S. MILITARY FIRING-SQUAD EXECUTION SINCE 1961', lw, 5, 10, INK);
drawWrapped(
  lx,
  leadY + 58 + leadHeadLines.length * (CHAR_H * 5 + 10) + 8,
  'ARMY MAJ. NIDAL HASAN KILLED 13 PEOPLE AT THE BASE IN 2009.',
  lw,
  3,
  12,
  GREY,
);

// Story rows
type Story = { tag: string; color: RGB; art: (x: number, y: number, s: number) => void; head: string; deck: string };
const stories: Story[] = [
  {
    tag: 'CHINA',
    color: ORANGE,
    art: drawFlame,
    head: 'TUNNEL FIRE KILLS 26 IN FUJIAN',
    deck: 'A TRUCK BLAZE TRAPS VEHICLES IN THE JIKENG TUNNEL; THE DEADLIEST ROAD TUNNEL FIRE IN YEARS.',
  },
  {
    tag: 'PAKISTAN',
    color: TEAL,
    art: drawMine,
    head: '8 HOSTAGES KILLED IN MINE ATTACK',
    deck: "MILITANTS STORM BARRICK'S REKO DIQ GOLD AND COPPER CAMP; ALL SEVEN GUNMEN ARE SLAIN.",
  },
  {
    tag: 'MIDDLE EAST',
    color: RED,
    art: drawMissile,
    head: 'SAUDI COALITION HITS HOUTHIS',
    deck: 'RIYADH ANSWERS MISSILE ATTACKS ON THE CAPITAL; PAKISTAN SENDS TROOPS TO DEFEND SAUDI ARABIA.',
  },
  {
    tag: 'WASHINGTON',
    color: GREEN,
    art: drawCapitol,
    head: 'DEMOCRATS WIN 258 HOUSE SEATS',
    deck: 'THE LARGEST HOUSE MAJORITY SINCE 1992 AS THE FINAL RACE IN NORTH CAROLINA IS CALLED.',
  },
];

let rowY = leadY + leadH + 20;
const rowH = 112;
const rowGap = 10;
for (const story of stories) {
  fillRect(MARGIN, rowY, W - 2 * MARGIN, rowH, WHITE);
  fillRect(MARGIN, rowY, 6, rowH, story.color);
  story.art(MARGIN + 22, rowY + 16, 80);
  const tx = MARGIN + 122;
  const tw = W - MARGIN - tx - 20;
  drawText(tx, rowY + 12, story.tag, 3, story.color);
  const headLines = wrapText(story.head, tw, 4);
  drawWrapped(tx, rowY + 36, story.head, tw, 4, 6, INK);
  drawWrapped(tx, rowY + 36 + headLines.length * (CHAR_H * 4 + 6) + 4, story.deck, tw, 2, 3, GREY);
  rowY += rowH + rowGap;
}

// Footer
const footY = rowY + 2;
fillRect(MARGIN, footY, W - 2 * MARGIN, 3, GOLD);
drawTextCentred(W / 2, footY + 14, 'SOURCES: BBC  •  AP  •  REUTERS  •  XINHUA', 2, GREY);
drawTextCentred(W / 2, footY + 34, 'SUNDAY 6 DECEMBER 2026  •  THE WORLD IN ONE DAY', 2, GREY);

// ---------------------------------------------------------------------------
// PNG encoder (RGB, no interlace; filter 0 per row; zlib deflate; CRC32)
// ---------------------------------------------------------------------------

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, 'ascii'), data])), 8 + data.length);
  return out;
}

function encodePng(): Buffer {
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0; // filter: none
    // px is a Uint8Array, so copy each row with set() rather than Buffer.copy().
    raw.set(px.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: truecolour RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace
  const idat = deflateSync(raw, { level: 9 });
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([signature, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

// ---------------------------------------------------------------------------
// Write the entry
// ---------------------------------------------------------------------------

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
mkdirSync(outDir, { recursive: true });
const bytes = encodePng();
writeFileSync(join(outDir, 'entry.png'), bytes);
console.log(`wrote ${join(outDir, 'entry.png')} (${bytes.length} bytes, ${W}x${H})`);
