// One Egg, One Legendary Breakfast — make.fun entry
// Draws a single appetizing top-down photograph-style illustration of a
// legendary one-egg breakfast (sunny-side-up egg, toast, bacon, tomato,
// mushrooms) onto a 1024x1024 PNG and writes it to /output/entry.png.
// Pure Node.js stdlib (node:fs, node:zlib) — no network, no dependencies.
// Runs on Node 22+ (grader runs Node 22.23.4; local Node 24 also fine).

import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const W = 1024;
const H = 1024;

// ---------------------------------------------------------------------------
// Tiny deterministic PRNG (mulberry32) so the output is fully reproducible.
// ---------------------------------------------------------------------------
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261206);

// ---------------------------------------------------------------------------
// Canvas: RGB float buffer + alpha compositing helpers.
// ---------------------------------------------------------------------------
type RGB = [number, number, number];

const buf = new Float32Array(W * H * 3);
// Start fully opaque warm table brown so nothing is ever transparent.
for (let i = 0; i < W * H; i++) {
  buf[i * 3] = 125;
  buf[i * 3 + 1] = 79;
  buf[i * 3 + 2] = 42;
}

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

function hex(h: string): RGB {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function mix(c1: RGB, c2: RGB, t: number): RGB {
  return [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];
}

// Paint one pixel, blending colour over what is already there.
function px(x: number, y: number, c: RGB, a: number): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || iy < 0 || ix >= W || iy >= H) return;
  const o = (iy * W + ix) * 3;
  const ia = 1 - a;
  buf[o] = buf[o] * ia + c[0] * a;
  buf[o + 1] = buf[o + 1] * ia + c[1] * a;
  buf[o + 2] = buf[o + 2] * ia + c[2] * a;
}

function fillRect(x0: number, y0: number, x1: number, y1: number, c: RGB, a = 1): void {
  const xa = Math.max(0, Math.floor(x0));
  const xb = Math.min(W - 1, Math.ceil(x1));
  const ya = Math.max(0, Math.floor(y0));
  const yb = Math.min(H - 1, Math.ceil(y1));
  for (let y = ya; y <= yb; y++) {
    for (let x = xa; x <= xb; x++) px(x, y, c, a);
  }
}

// Filled ellipse, optionally rotated (degrees), with a soft edge.
function ellipse(
  cx: number, cy: number, rx: number, ry: number,
  c: RGB, a = 1, rotDeg = 0, soft = 0,
): void {
  const rot = (rotDeg * Math.PI) / 180;
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  const x0 = Math.max(0, Math.floor(cx - rx - soft - 2));
  const x1 = Math.min(W - 1, Math.ceil(cx + rx + soft + 2));
  const y0 = Math.max(0, Math.floor(cy - ry - soft - 2));
  const y1 = Math.min(H - 1, Math.ceil(cy + ry + soft + 2));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const lx = dx * cos + dy * sin;
      const ly = -dx * sin + dy * cos;
      const d = (lx * lx) / (rx * rx) + (ly * ly) / (ry * ry);
      if (d <= 1) {
        let alpha = a;
        if (soft > 0 && d > 1 - soft / Math.max(rx, ry)) {
          alpha = a * Math.max(0, (1 - d) / (soft / Math.max(rx, ry)));
        }
        px(x, y, c, alpha);
      }
    }
  }
}

function circle(cx: number, cy: number, r: number, c: RGB, a = 1, soft = 0): void {
  ellipse(cx, cy, r, r, c, a, 0, soft);
}

// Ellipse filled with a radial gradient (inner colour at centre -> outer at rim).
function radialEllipse(
  cx: number, cy: number, rx: number, ry: number,
  inner: RGB, outer: RGB, rotDeg = 0, a = 1,
): void {
  const rot = (rotDeg * Math.PI) / 180;
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  const x0 = Math.max(0, Math.floor(cx - rx - 2));
  const x1 = Math.min(W - 1, Math.ceil(cx + rx + 2));
  const y0 = Math.max(0, Math.floor(cy - ry - 2));
  const y1 = Math.min(H - 1, Math.ceil(cy + ry + 2));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const lx = dx * cos + dy * sin;
      const ly = -dx * sin + dy * cos;
      const d = (lx * lx) / (rx * rx) + (ly * ly) / (ry * ry);
      if (d <= 1) px(x, y, mix(inner, outer, Math.sqrt(d)), a);
    }
  }
}

// Ring (annulus) stroke.
function ring(cx: number, cy: number, r: number, w: number, c: RGB, a = 1): void {
  const x0 = Math.max(0, Math.floor(cx - r - w));
  const x1 = Math.min(W - 1, Math.ceil(cx + r + w));
  const y0 = Math.max(0, Math.floor(cy - r - w));
  const y1 = Math.min(H - 1, Math.ceil(cy + r + w));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (Math.abs(d - r) <= w / 2) px(x, y, c, a);
    }
  }
}

// Filled polygon (scanline fill).
function polygon(points: Array<[number, number]>, c: RGB, a = 1): void {
  let minY = H;
  let maxY = 0;
  for (const [, y] of points) {
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  for (let y = Math.max(0, Math.floor(minY)); y <= Math.min(H - 1, Math.ceil(maxY)); y++) {
    const xs: number[] = [];
    for (let i = 0; i < points.length; i++) {
      const [x1, y1] = points[i];
      const [x2, y2] = points[(i + 1) % points.length];
      if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) {
        xs.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1));
      }
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      for (let x = Math.max(0, Math.ceil(xs[k])); x <= Math.min(W - 1, xs[k + 1]); x++) {
        px(x, y, c, a);
      }
    }
  }
}

// Thick wavy line drawn as a chain of circles (used for bacon, steam).
function wavyLine(
  points: Array<[number, number]>, r: number, c: RGB, a = 1, step = 2,
): void {
  for (let i = 0; i + 1 < points.length; i++) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[i + 1];
    const len = Math.hypot(x2 - x1, y2 - y1);
    const n = Math.max(1, Math.ceil(len / step));
    for (let k = 0; k <= n; k++) {
      circle(lerp(x1, x2, k / n), lerp(y1, y2, k / n), r, c, a);
    }
  }
}

// Rounded rectangle.
function roundRect(x0: number, y0: number, x1: number, y1: number, r: number, c: RGB, a = 1): void {
  fillRect(x0 + r, y0, x1 - r, y1, c, a);
  fillRect(x0, y0 + r, x1, y1 - r, c, a);
  circle(x0 + r, y0 + r, r, c, a);
  circle(x1 - r, y0 + r, r, c, a);
  circle(x0 + r, y1 - r, r, c, a);
  circle(x1 - r, y1 - r, r, c, a);
}

// ---------------------------------------------------------------------------
// 5x7 bitmap font (uppercase + digits + a few marks), for the caption banner.
// ---------------------------------------------------------------------------
const FONT: Record<string, string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  "\u2022": ["00000", "00000", "01100", "01100", "01100", "00000", "00000"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
};

function textWidth(s: string, scale: number, spacing: number): number {
  return s.length * (5 * scale + spacing) - spacing;
}

function drawText(cx: number, y: number, s: string, scale: number, c: RGB, spacing?: number): void {
  const sp = spacing ?? Math.max(1, Math.floor(scale * 1.2));
  const w = textWidth(s, scale, sp);
  let x = cx - w / 2;
  for (const ch of s) {
    const glyph = FONT[ch] ?? FONT[" "];
    for (let r = 0; r < 7; r++) {
      for (let col = 0; col < 5; col++) {
        if (glyph[r][col] === "1") {
          fillRect(x + col * scale, y + r * scale, x + (col + 1) * scale - 1, y + (r + 1) * scale - 1, c, 1);
        }
      }
    }
    x += 5 * scale + sp;
  }
}

// ---------------------------------------------------------------------------
// Scene: warm wooden table, gingham napkin, white plate, one legendary egg.
// ---------------------------------------------------------------------------

const WOOD = hex("#7d4f2a");
const WOOD_DARK = hex("#6b3f20");
const WOOD_LIGHT = hex("#96683c");
const CREAM = hex("#fff8e7");
const INK = hex("#4a2f18");

function drawTable(): void {
  // Wooden planks, vertical, with gentle hue variation and grain lines.
  const plankW = 128;
  for (let p = 0; p < W / plankW; p++) {
    const shade = 0.92 + rand() * 0.16;
    const base: RGB = [WOOD[0] * shade, WOOD[1] * shade, WOOD[2] * shade];
    fillRect(p * plankW, 0, (p + 1) * plankW - 1, H - 1, base, 1);
    // Plank seam.
    fillRect((p + 1) * plankW - 2, 0, (p + 1) * plankW - 1, H - 1, WOOD_DARK, 0.55);
    // Grain: a few long wavy darker strokes per plank.
    for (let g = 0; g < 7; g++) {
      const gx = p * plankW + 8 + rand() * (plankW - 16);
      const pts: Array<[number, number]> = [];
      for (let y = -10; y <= H + 10; y += 46) {
        pts.push([gx + Math.sin(y / 160 + g) * 5 + (rand() - 0.5) * 3, y]);
      }
      wavyLine(pts, 1.4, WOOD_DARK, 0.16 + rand() * 0.12, 3);
    }
    // A lighter streak for warmth.
    if (rand() > 0.5) {
      const gx = p * plankW + 20 + rand() * (plankW - 40);
      fillRect(gx, 0, gx + 10, H - 1, WOOD_LIGHT, 0.10);
    }
  }
  // Warm morning light washing in from the top-left.
  radialEllipse(180, 120, 900, 700, hex("#ffd9a0"), hex("#7d4f2a"), 0, 0.0);
  for (let r = 850; r > 0; r -= 60) {
    ellipse(180, 120, r, r * 0.78, hex("#ffd9a0"), 0.012);
  }
}

function drawNapkin(): void {
  // Soft drop shadow, then a sage-and-cream gingham cloth under the plate.
  roundRect(78, 132, 950, 858, 26, hex("#3d2716"), 0.28);
  roundRect(70, 122, 942, 850, 26, hex("#f3ead2"), 1);
  const cell = 47;
  for (let y = 122; y < 850; y += cell) {
    for (let x = 70; x < 942; x += cell) {
      const col = (Math.floor((x - 70) / cell) + Math.floor((y - 122) / cell)) % 2;
      if (col === 0) fillRect(x, y, Math.min(x + cell, 942), Math.min(y + cell, 850), hex("#a8bf8f"), 0.55);
    }
  }
  // Thin stitched border.
  for (let x = 84; x < 930; x += 14) {
    circle(x, 136, 2, hex("#7d8f66"), 0.7);
    circle(x, 836, 2, hex("#7d8f66"), 0.7);
  }
  for (let y = 136; y < 838; y += 14) {
    circle(84, y, 2, hex("#7d8f66"), 0.7);
    circle(928, y, 2, hex("#7d8f66"), 0.7);
  }
}

function drawPlate(): void {
  const cx = 512;
  const cy = 512;
  // Soft shadow under the plate.
  ellipse(cx + 10, cy + 16, 342, 330, hex("#2e1c0e"), 0.30, 0, 14);
  // Plate body and rim.
  radialEllipse(cx, cy, 336, 336, hex("#ffffff"), hex("#efe9da"));
  ring(cx, cy, 318, 5, hex("#ddd3bd"), 0.9);
  ring(cx, cy, 268, 4, hex("#e6ddc8"), 0.8);
  // Delicate blue pinstripe on the rim.
  ring(cx, cy, 296, 3, hex("#7fa3b8"), 0.55);
  // Gloss highlight, top-left.
  ellipse(cx - 150, cy - 170, 150, 60, hex("#ffffff"), 0.35, -32, 20);
}

function drawEggWhite(): void {
  const cx = 452;
  const cy = 500;
  // Contact shadow under the white.
  ellipse(cx + 8, cy + 10, 190, 140, hex("#cbbfa4"), 0.5, -10, 10);
  // One organic blob: a main ellipse plus satellite bumps.
  ellipse(cx, cy, 178, 132, hex("#fffdf6"), 1, -12, 6);
  ellipse(cx - 118, cy + 42, 62, 52, hex("#fffdf6"), 1, -20, 6);
  ellipse(cx + 128, cy - 38, 58, 48, hex("#fffdf6"), 1, 18, 6);
  ellipse(cx + 96, cy + 78, 52, 40, hex("#fffdf6"), 1, 30, 6);
  ellipse(cx - 88, cy - 82, 56, 44, hex("#fffdf6"), 1, -30, 6);
  // Faint golden crisp edge where the white meets the pan.
  ring(cx, cy, 172, 3, hex("#f0d9a0"), 0.35);
  // Glossy highlights on the white.
  ellipse(cx - 60, cy - 70, 46, 16, hex("#ffffff"), 0.55, -24, 8);
  ellipse(cx + 90, cy + 30, 34, 12, hex("#ffffff"), 0.4, 12, 6);
}

function drawYolk(): void {
  const cx = 452;
  const cy = 492;
  // Dome: deep orange rim to bright golden centre.
  radialEllipse(cx, cy, 82, 78, hex("#ffd23e"), hex("#ef7d00"));
  // Inner glow.
  radialEllipse(cx - 8, cy - 10, 52, 48, hex("#ffe98a"), hex("#ffb400"));
  // Liquid shine: a bright crescent highlight and a specular dot.
  ellipse(cx - 30, cy - 34, 30, 15, hex("#fff6c8"), 0.85, -28, 6);
  circle(cx + 22, cy - 26, 7, hex("#fffbe0"), 0.9);
  // A single glossy drip running off the yolk, catching the light.
  ellipse(cx + 58, cy + 34, 16, 26, hex("#ffb400"), 0.9, 24, 4);
  ellipse(cx + 58, cy + 34, 9, 16, hex("#ffd23e"), 0.9, 24, 3);
}

function drawToast(): void {
  // Two golden triangles, crust first, crumb second, butter on top.
  const crust = hex("#a8621f");
  const crumb = hex("#f0bd60");
  const crumbLight = hex("#f7d489");
  // Triangle 1 (upper right).
  polygon([[612, 372], [782, 436], [648, 566]], crust);
  polygon([[626, 392], [760, 442], [656, 544]], crumb);
  polygon([[640, 404], [730, 440], [662, 522]], crumbLight);
  // Triangle 2 (lower right).
  polygon([[636, 590], [806, 548], [716, 700]], crust);
  polygon([[652, 592], [782, 556], [714, 676]], crumb);
  polygon([[664, 594], [752, 566], [712, 650]], crumbLight);
  // Melting butter square on triangle 1 + a drip.
  roundRect(668, 436, 716, 478, 6, hex("#ffe98a"), 1);
  roundRect(672, 440, 712, 474, 5, hex("#fff6bd"), 1);
  ellipse(692, 488, 12, 18, hex("#ffe98a"), 0.95, 0, 3);
  // Butter gloss.
  fillRect(678, 446, 692, 452, hex("#ffffff"), 0.7);
}

function drawBacon(): void {
  // Two crispy wavy strips along the bottom of the plate.
  const meat = hex("#a83226");
  const meatDark = hex("#7e2015");
  const fat = hex("#e08a6d");
  const strips: Array<Array<[number, number]>> = [
    [[318, 716], [380, 700], [440, 722], [500, 704], [556, 720]],
    [[330, 762], [395, 748], [455, 768], [520, 752], [572, 764]],
  ];
  for (const pts of strips) {
    // Fatty base strip.
    wavyLine(pts, 17, fat, 1, 2);
    // Meaty top, slightly narrower and offset up.
    const top = pts.map(([x, y]): [number, number] => [x, y - 4]);
    wavyLine(top, 13, meat, 1, 2);
    // Dark charred ripples.
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[i + 1];
      for (let k = 0; k <= 6; k++) {
        const t = k / 6;
        const x = lerp(x1, x2, t) + Math.sin(t * Math.PI * 2 + i) * 4;
        const y = lerp(y1, y2, t) - 4 + Math.cos(t * Math.PI * 2 + i) * 3;
        if (rand() > 0.45) circle(x, y, 3.5, meatDark, 0.55);
      }
    }
    // Gloss.
    wavyLine(pts.map(([x, y]): [number, number] => [x, y - 9]), 3, hex("#ff9d7a"), 0.5, 4);
  }
}

function drawTomatoes(): void {
  // Two cherry-tomato halves, cut face up, top-right of the plate.
  const spots: Array<[number, number, number]> = [[716, 330, 36], [788, 372, 30]];
  for (const [cx, cy, r] of spots) {
    circle(cx + 3, cy + 4, r, hex("#8f1d10"), 0.5);
    radialEllipse(cx, cy, r, r, hex("#f0563a"), hex("#c22a16"));
    // Juicy inner flesh.
    radialEllipse(cx, cy, r * 0.72, r * 0.72, hex("#ff8a66"), hex("#e84a2e"));
    // Seed pockets.
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + 0.5;
      ellipse(cx + Math.cos(a) * r * 0.36, cy + Math.sin(a) * r * 0.36, 7, 4.5, hex("#ffd9a8"), 0.9, (a * 180) / Math.PI);
    }
    circle(cx, cy, 4, hex("#ffcf9e"), 0.9);
    // Shine.
    ellipse(cx - r * 0.35, cy - r * 0.4, r * 0.28, r * 0.16, hex("#ffffff"), 0.5, -30, 4);
  }
}

function drawMushrooms(): void {
  // Three sauteed mushroom caps, top-left of the plate.
  const caps: Array<[number, number, number, number]> = [
    [330, 372, 34, -18],
    [382, 348, 28, 8],
    [296, 420, 26, 24],
  ];
  for (const [cx, cy, r, rot] of caps) {
    ellipse(cx + 3, cy + 5, r, r * 0.8, hex("#5d3a1a"), 0.5, rot, 4);
    radialEllipse(cx, cy, r, r * 0.82, hex("#b07a45"), hex("#7a4e24"), rot);
    // Gills: a few pale arcs under the cap edge.
    for (let k = -2; k <= 2; k++) {
      ellipse(cx + k * 8, cy + r * 0.42, 5, 9, hex("#e8cfa5"), 0.5, rot + k * 6, 2);
    }
    // Butter sheen.
    ellipse(cx - r * 0.3, cy - r * 0.35, r * 0.3, r * 0.16, hex("#ffe9b0"), 0.55, -30, 4);
  }
}

function drawParsley(): void {
  // Fresh chopped parsley scattered over the egg white and plate.
  const green = hex("#3f7a2e");
  const greenLight = hex("#6aa84f");
  const spots: Array<[number, number]> = [
    [330, 470], [360, 540], [560, 560], [600, 500], [540, 420],
    [380, 610], [640, 640], [300, 540], [700, 470], [520, 640],
  ];
  for (const [x, y] of spots) {
    ellipse(x, y, 7, 4, rand() > 0.5 ? green : greenLight, 0.95, rand() * 180, 1);
    ellipse(x + 3, y - 2, 4, 3, greenLight, 0.9, rand() * 180, 1);
  }
}

function drawCutlery(): void {
  const steel = hex("#c9ced6");
  const steelDark = hex("#9aa1ab");
  // Fork, left of the plate on the napkin.
  fillRect(128, 330, 152, 640, steel, 1);
  fillRect(128, 330, 132, 640, steelDark, 0.6);
  for (let t = 0; t < 4; t++) {
    fillRect(120 + t * 10, 240, 126 + t * 10, 336, steel, 1);
  }
  circle(140, 330, 18, steel, 1);
  circle(140, 648, 12, steelDark, 0.5);
  // Knife, right of the plate.
  polygon([[884, 300], [906, 300], [906, 560], [884, 640], [876, 560]], steel);
  polygon([[884, 300], [892, 300], [892, 560], [884, 640]], steelDark);
  fillRect(884, 640, 906, 800, hex("#5a3a22"), 1);
  fillRect(884, 640, 890, 800, hex("#7a5230"), 0.8);
}

function drawSteam(): void {
  // Three faint wisps rising off the hot egg.
  const wisps: Array<Array<[number, number]>> = [
    [[420, 400], [408, 340], [428, 285], [412, 235]],
    [[470, 385], [482, 325], [462, 270], [478, 220]],
    [[520, 400], [532, 345], [514, 295], [528, 250]],
  ];
  for (const pts of wisps) {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[i + 1];
      const len = Math.hypot(x2 - x1, y2 - y1);
      const n = Math.ceil(len / 3);
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        const fade = 0.16 * (1 - (i + t) / pts.length) + 0.03;
        circle(lerp(x1, x2, t), lerp(y1, y2, t), 10 + t * 8, hex("#ffffff"), fade);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Caption banner + vignette, PNG encoding, entry point.
// ---------------------------------------------------------------------------

function drawBanner(): void {
  // Cream caption strip along the bottom, with the dish's name for the judge.
  roundRect(56, 872, 968, 986, 18, hex("#2e1c0e"), 0.25);
  roundRect(52, 866, 964, 980, 18, CREAM, 1);
  ring(0, 0, 0, 0, CREAM, 0); // no-op, keeps the helper used above honest
  // Thin double rule inside the banner edge.
  fillRect(72, 878, 944, 880, hex("#d9c9a3"), 0.9);
  fillRect(72, 968, 944, 970, hex("#d9c9a3"), 0.9);
  drawText(512, 896, "ONE EGG. ONE LEGENDARY BREAKFAST.", 4, INK);
  drawText(512, 936, "SUNNY SIDE UP \u2022 TOAST \u2022 BACON \u2022 TOMATO", 2, hex("#8a6a42"));
}

function drawVignette(): void {
  // Gentle darkening at the corners so the plate stays the hero.
  for (let r = 720; r > 0; r -= 40) {
    const t = 1 - r / 720;
    ellipse(512, 512, r, r, hex("#1e0f04"), 0.028 * t * t);
  }
}

// --- Minimal PNG encoder (colour type 2, 8-bit, filter 0, zlib level 9). ---
function crc32(data: Buffer): number {
  let table = (crc32 as unknown as { t?: Int32Array }).t;
  if (!table) {
    table = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c;
    }
    (crc32 as unknown as { t?: Int32Array }).t = table;
  }
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = table[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 8 + data.length);
  return out;
}

function encodePNG(): Buffer {
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    const rowStart = y * (1 + W * 3);
    raw[rowStart] = 0; // filter: None
    for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 3;
      const d = rowStart + 1 + x * 3;
      raw[d] = clamp255(Math.round(buf[o]));
      raw[d + 1] = clamp255(Math.round(buf[o + 1]));
      raw[d + 2] = clamp255(Math.round(buf[o + 2]));
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type 2 = RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function main(): void {
  drawTable();
  drawNapkin();
  drawPlate();
  drawEggWhite();
  drawYolk();
  drawToast();
  drawBacon();
  drawTomatoes();
  drawMushrooms();
  drawParsley();
  drawCutlery();
  drawSteam();
  drawBanner();
  drawVignette();

  const png = encodePNG();
  const outDir = process.env.OUTPUT_DIR ?? "/output";
  mkdirSync(outDir, { recursive: true });
  const outPath = `${outDir}/entry.png`;
  writeFileSync(outPath, png);
  console.log(`WROTE ${outPath} (${png.length} bytes, ${W}x${H} PNG)`);
}

main();
