'use strict';

const { createCanvas } = require('@napi-rs/canvas');
const HW = require('../vendor/huawei-watchface-editor/core.js');
const { DEVICE, PALETTE, LAYOUT, SAMPLE } = require('./config');

const W = DEVICE.width, H = DEVICE.height, CX = W / 2, CY = H / 2;
const DEG = Math.PI / 180;

function snowflake(g, x, y, size, alpha = 0.45) {
  g.save();
  g.translate(x, y);
  g.strokeStyle = `rgba(196, 236, 255, ${alpha})`;
  g.fillStyle = `rgba(230, 248, 255, ${alpha})`;
  g.lineWidth = Math.max(0.8, size * 0.12);
  g.lineCap = 'round';
  g.shadowColor = 'rgba(95, 195, 255, 0.7)';
  g.shadowBlur = size * 0.55;
  for (let k = 0; k < 6; k++) {
    g.save();
    g.rotate((k * Math.PI) / 3);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, -size);
    g.stroke();
    for (const [at, len] of [[0.52, 0.28], [0.76, 0.2]]) {
      for (const dir of [-1, 1]) {
        g.beginPath();
        g.moveTo(0, -size * at);
        g.lineTo(dir * size * len, -size * (at + 0.22));
        g.stroke();
      }
    }
    g.restore();
  }
  g.beginPath();
  g.arc(0, 0, Math.max(1, size * 0.14), 0, Math.PI * 2);
  g.fill();
  g.restore();
}

function sparkle(g, x, y, r, alpha = 0.7) {
  g.save();
  g.translate(x, y);
  g.fillStyle = `rgba(214, 244, 255, ${alpha})`;
  g.shadowColor = 'rgba(120, 210, 255, 0.9)';
  g.shadowBlur = r * 2.2;
  g.beginPath();
  g.moveTo(0, -r);
  g.quadraticCurveTo(r * 0.18, -r * 0.18, r, 0);
  g.quadraticCurveTo(r * 0.18, r * 0.18, 0, r);
  g.quadraticCurveTo(-r * 0.18, r * 0.18, -r, 0);
  g.quadraticCurveTo(-r * 0.18, -r * 0.18, 0, -r);
  g.fill();
  g.restore();
}

// Small deterministic PRNG so rebuilds are byte-for-byte reproducible.
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = Math.imul(s + 0x6D2B79F5, 1);
    s ^= s + Math.imul(s >>> 7, 61 | s);
    s ^= s >>> 14;
    return ((s >>> 0) % 1000000) / 1000000;
  };
}

function insideRect(x, y, r, margin = 0) {
  return x >= r.x - margin && x <= r.x + r.w + margin && y >= r.y - margin && y <= r.y + r.h + margin;
}

function insideFaceZone(x, y, margin = 0) {
  const z = LAYOUT.faceSafeZone;
  return insideRect(x, y, z, margin);
}

function drawEdgeVignette(g) {
  const vg = g.createRadialGradient(CX, CY, 132, CX, CY, 230);
  vg.addColorStop(0, 'rgba(2, 8, 26, 0)');
  vg.addColorStop(0.62, 'rgba(2, 8, 26, 0.16)');
  vg.addColorStop(1, 'rgba(2, 6, 22, 0.62)');
  g.save();
  g.fillStyle = vg;
  g.fillRect(0, 0, W, H);
  g.restore();
}

function drawMagicCircles(g) {
  g.save();
  // Broken luminous arcs in the four diagonal gaps between the data panels.
  const arcs = [
    [28, 62, 'rgba(105, 218, 255, 0.52)'],
    [118, 152, 'rgba(164, 155, 255, 0.48)'],
    [208, 242, 'rgba(105, 218, 255, 0.52)'],
    [298, 332, 'rgba(164, 155, 255, 0.48)'],
  ];
  for (const [a0, a1, colour] of arcs) {
    g.save();
    g.strokeStyle = colour;
    g.lineWidth = 1.7;
    g.lineCap = 'round';
    g.shadowColor = colour;
    g.shadowBlur = 6;
    g.beginPath();
    g.arc(CX, CY, 186, a0 * DEG, a1 * DEG);
    g.stroke();
    g.restore();
  }
  // Small ice diamonds at the diagonals.
  for (const deg of [45, 135, 225, 315]) {
    g.save();
    g.translate(CX + Math.cos(deg * DEG) * 186, CY + Math.sin(deg * DEG) * 186);
    g.rotate(deg * DEG + Math.PI / 4);
    g.fillStyle = 'rgba(210, 242, 255, 0.78)';
    g.shadowColor = 'rgba(110, 210, 255, 0.9)';
    g.shadowBlur = 5;
    g.fillRect(-2.4, -2.4, 4.8, 4.8);
    g.restore();
  }
  // Guard circle.
  g.strokeStyle = 'rgba(154, 217, 255, 0.17)';
  g.lineWidth = 1;
  g.beginPath();
  g.arc(CX, CY, 185, 0, Math.PI * 2);
  g.stroke();
  // Outer graduated scale: 60 ticks, longer every 30 degrees.
  for (let i = 0; i < 60; i++) {
    const a = (i * 6 - 90) * DEG;
    const major = i % 5 === 0;
    const r0 = 210.5;
    const r1 = major ? 218.5 : 215.5;
    g.strokeStyle = major ? 'rgba(205, 240, 255, 0.62)' : 'rgba(158, 220, 255, 0.34)';
    g.lineWidth = major ? 1.4 : 0.9;
    g.beginPath();
    g.moveTo(CX + Math.cos(a) * r0, CY + Math.sin(a) * r0);
    g.lineTo(CX + Math.cos(a) * r1, CY + Math.sin(a) * r1);
    g.stroke();
  }
  // Rim.
  g.save();
  g.strokeStyle = 'rgba(168, 226, 255, 0.44)';
  g.lineWidth = 1.3;
  g.shadowColor = 'rgba(90, 190, 255, 0.65)';
  g.shadowBlur = 7;
  g.beginPath();
  g.arc(CX, CY, 220.4, 0, Math.PI * 2);
  g.stroke();
  g.restore();
  g.restore();
}

function drawParticles(g) {
  const rand = rng(0xB1E5F4);
  const blocked = [
    // Keep the top info row, Chinese ring labels and bottom time/date clean.
    { x: 102, y: 34, w: 250, h: 30 },
    { x: 62, y: 296, w: 36, h: 18 }, { x: 356, y: 296, w: 36, h: 18 },
    { x: 130, y: 342, w: 194, h: 72 },
    { x: 162, y: 404, w: 126, h: 32 },
    { x: 26, y: 198, w: 108, h: 108 }, { x: 320, y: 198, w: 108, h: 108 },
  ];
  let placed = 0;
  for (let i = 0; i < 150 && placed < 78; i++) {
    const angle = rand() * Math.PI * 2;
    const radius = 173 + rand() * 42;
    const x = CX + Math.cos(angle) * radius;
    const y = CY + Math.sin(angle) * radius;
    if (insideFaceZone(x, y, 4)) continue;
    if (blocked.some((r) => insideRect(x, y, r, 4))) continue;
    placed++;
    if (placed % 11 === 0) {
      sparkle(g, x, y, 2.4 + rand() * 2.4, 0.62 + rand() * 0.25);
    } else {
      const r = 0.7 + rand() * 1.5;
      g.save();
      g.fillStyle = `rgba(198, 237, 255, ${0.26 + rand() * 0.5})`;
      g.shadowColor = 'rgba(110, 205, 255, 0.85)';
      g.shadowBlur = 3.5;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
  }
  // Larger frost crystals in the four exposed diagonal corners.
  snowflake(g, 91, 103, 8.2, 0.44);
  snowflake(g, 363, 103, 8.2, 0.44);
  snowflake(g, 95, 354, 7.6, 0.38);
  snowflake(g, 359, 354, 7.6, 0.38);
}

function glassDisc(g, cx, cy, r = 54, ringR = 43) {
  g.save();
  const grad = g.createRadialGradient(cx, cy, 6, cx, cy, r + 6);
  grad.addColorStop(0, 'rgba(9, 28, 80, 0.66)');
  grad.addColorStop(0.58, 'rgba(8, 25, 72, 0.55)');
  grad.addColorStop(0.82, 'rgba(12, 38, 100, 0.25)');
  grad.addColorStop(1, 'rgba(10, 30, 80, 0)');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(cx, cy, r + 6, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(176, 231, 255, 0.38)';
  g.lineWidth = 1.25;
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.stroke();
  // Upper-left icy glint.
  g.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  g.lineWidth = 1;
  g.beginPath();
  g.arc(cx, cy, r - 1.8, 196 * DEG, 236 * DEG);
  g.stroke();
  // Ring track that the live arc draws over.
  g.strokeStyle = 'rgba(173, 227, 255, 0.26)';
  g.lineWidth = 5;
  g.beginPath();
  g.arc(cx, cy, ringR, 0, Math.PI * 2);
  g.stroke();
  g.strokeStyle = 'rgba(173, 227, 255, 0.30)';
  g.lineWidth = 0.9;
  g.beginPath();
  g.arc(cx, cy, ringR + 7.5, 0, Math.PI * 2);
  g.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i * 30 - 90) * DEG;
    g.strokeStyle = i % 3 === 0 ? 'rgba(206, 241, 255, 0.55)' : 'rgba(170, 228, 255, 0.30)';
    g.lineWidth = i % 3 === 0 ? 1.1 : 0.8;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * (ringR + 7.5), cy + Math.sin(a) * (ringR + 7.5));
    g.lineTo(cx + Math.cos(a) * (ringR + (i % 3 === 0 ? 12.5 : 10.5)), cy + Math.sin(a) * (ringR + (i % 3 === 0 ? 12.5 : 10.5)));
    g.stroke();
  }
  g.restore();
}

// White/ice gradient text with a dark outline and cyan glow. Used for the
// unboxed ring labels, date slash and the trailing battery percent.
function drawFloatingText(g, text, x, y, opts = {}) {
  const {
    font = '700 16px "Segoe UI", Arial, sans-serif',
    top = '#ffffff', bottom = '#a9e1ff',
    outline = 2.4, outlineColor = 'rgba(2, 10, 32, 0.88)',
    glow = 'rgba(80, 190, 255, 0.9)', glowBlur = 3,
    baselineOffset = 0.5,
  } = opts;
  g.save();
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  if (outline > 0) {
    g.lineWidth = outline;
    g.strokeStyle = outlineColor;
    g.strokeText(text, x, y + baselineOffset);
  }
  if (glowBlur > 0) {
    g.shadowColor = glow;
    g.shadowBlur = glowBlur;
    g.fillStyle = glow;
    g.fillText(text, x, y + baselineOffset);
    g.shadowBlur = 0;
  }
  const grad = g.createLinearGradient(0, y - 9, 0, y + 9);
  grad.addColorStop(0, top);
  grad.addColorStop(1, bottom);
  g.fillStyle = grad;
  g.fillText(text, x, y + baselineOffset);
  g.restore();
}

function drawStaticTimeColon(g) {
  for (const y of [64, 82]) {
    g.save();
    g.shadowColor = 'rgba(85, 196, 255, 0.95)';
    g.shadowBlur = 5;
    g.fillStyle = 'rgba(90, 195, 255, 0.95)';
    g.beginPath();
    g.arc(227, y, 3.0, 0, Math.PI * 2);
    g.fill();
    g.shadowBlur = 0;
    const grad = g.createLinearGradient(0, y - 3, 0, y + 3);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(1, '#9fe0ff');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(227, y, 2.6, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
}

function drawStaticDateSlash(g) {
  const s = LAYOUT.date;
  g.save();
  g.font = '700 21px "Segoe UI", Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.shadowColor = 'rgba(80, 190, 255, 0.85)';
  g.shadowBlur = 3;
  const grad = g.createLinearGradient(0, s.y, 0, s.y + s.h);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(1, '#a9e1ff');
  g.fillStyle = grad;
  g.fillText('/', s.slash.x + s.slash.w / 2, s.y + s.h / 2 - 0.5);
  g.restore();
}

function drawStatusPercent(g) {
  const b = LAYOUT.battery;
  drawFloatingText(g, '%', b.percent.x + b.percent.w / 2, b.percent.y + b.percent.h / 2, {
    font: '700 16px "Segoe UI", Arial, sans-serif', outline: 2.2, glowBlur: 3,
  });
}

// A borderless, soft dark cloud behind floating text. It has no rectangle or
// outline: it only gently deepens the artwork so white glyphs stay readable.
function softTextAura(g, cx, cy, rx, ry, alpha) {
  g.save();
  g.translate(cx, cy);
  g.scale(1, ry / rx);
  const grad = g.createRadialGradient(0, 0, 0, 0, 0, rx);
  grad.addColorStop(0, `rgba(3, 12, 38, ${alpha})`);
  grad.addColorStop(0.5, `rgba(3, 12, 38, ${alpha * 0.82})`);
  grad.addColorStop(0.78, `rgba(3, 12, 38, ${alpha * 0.36})`);
  grad.addColorStop(1, 'rgba(3, 12, 38, 0)');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(0, 0, rx, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

function drawHeartIcon(g, cx, cy, size = 13) {
  g.save();
  g.translate(cx, cy);
  g.lineJoin = 'round';
  g.lineWidth = 2.0;
  g.strokeStyle = 'rgba(24, 8, 22, 0.9)';
  g.fillStyle = 'rgba(255, 140, 195, 0.95)';
  g.shadowColor = 'rgba(255, 120, 190, 0.85)';
  g.shadowBlur = 4;
  const s = size / 2;
  const path = () => {
    g.beginPath();
    g.moveTo(0, s * 0.86);
    g.bezierCurveTo(-s * 1.35, -s * 0.05, -s * 0.72, -s * 1.08, 0, -s * 0.38);
    g.bezierCurveTo(s * 0.72, -s * 1.08, s * 1.35, -s * 0.05, 0, s * 0.86);
    g.closePath();
  };
  path();
  g.stroke();
  g.shadowBlur = 0;
  const grad = g.createLinearGradient(0, -s, 0, s);
  grad.addColorStop(0, '#ffe3f2');
  grad.addColorStop(0.55, '#ff9fcd');
  grad.addColorStop(1, '#ff6fb2');
  g.fillStyle = grad;
  g.fill();
  g.restore();
}

function drawFootprintsIcon(g, cx, cy, size = 16) {
  g.save();
  g.translate(cx, cy);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.lineWidth = 1.25;
  g.strokeStyle = 'rgba(4, 14, 38, 0.92)';
  g.fillStyle = 'rgba(225, 247, 255, 0.97)';
  g.shadowColor = 'rgba(95, 205, 255, 0.85)';
  g.shadowBlur = 3.5;
  const k = size / 16;
  const drawFoot = (dx, dy, rot, mirror) => {
    g.save();
    g.translate(dx, dy);
    g.rotate(rot);
    g.scale(mirror ? -k : k, k);
    // One continuous sole silhouette (ball -> arch -> heel), no overlapping
    // ellipses. Each foot is a single closed path.
    g.beginPath();
    g.moveTo(0, -5.0);
    g.bezierCurveTo(2.4, -5.0, 3.1, -3.0, 2.9, -1.2);
    g.bezierCurveTo(2.7, 0.3, 1.9, 1.0, 1.9, 2.2);
    g.bezierCurveTo(1.9, 3.6, 2.6, 4.4, 2.4, 5.6);
    g.bezierCurveTo(2.2, 6.8, 1.2, 7.2, 0, 7.2);
    g.bezierCurveTo(-1.2, 7.2, -2.2, 6.8, -2.4, 5.6);
    g.bezierCurveTo(-2.6, 4.4, -1.9, 3.6, -1.9, 2.2);
    g.bezierCurveTo(-1.9, 1.0, -2.7, 0.3, -2.9, -1.2);
    g.bezierCurveTo(-3.1, -3.0, -2.4, -5.0, 0, -5.0);
    g.closePath();
    g.fill();
    g.stroke();
    // Five separated toe dots above the sole (no outlines so they do not merge).
    g.shadowBlur = 0;
    const toes = [
      [-2.40, -6.15, 0.55], [-1.20, -6.85, 0.54], [0.00, -7.05, 0.50],
      [1.20, -6.85, 0.46], [2.35, -6.20, 0.42],
    ];
    for (const [tx, ty, rr] of toes) {
      g.beginPath();
      g.arc(tx, ty, rr, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  };
  // Two clearly separated footprints, slightly staggered and mirrored so the
  // big toes face inward. No shapes overlap.
  drawFoot(-4.4 * k, 0.4 * k, -0.10, true);
  drawFoot(4.4 * k, -0.4 * k, 0.10, false);
  g.restore();
}

// Elegant frosted-glass medallion for the bottom-left weather and bottom-right
// battery readouts: thin luminous conic ring, light glass fill, hairline inner
// ring, two specular arcs and four tiny crystal accents (no heavy ticks).
function drawMiniCircle(g, cx, cy, R = 28) {
  g.save();
  // Soft outer glow so the ring lifts off the bright artwork.
  g.save();
  g.shadowColor = 'rgba(95, 195, 255, 0.8)';
  g.shadowBlur = 7;
  g.strokeStyle = 'rgba(160, 230, 255, 0.22)';
  g.lineWidth = 3.2;
  g.beginPath();
  g.arc(cx, cy, R, 0, Math.PI * 2);
  g.stroke();
  g.restore();

  // Light frosted fill (keeps digits readable without a heavy dark blob).
  const fill = g.createRadialGradient(cx, cy, R * 0.15, cx, cy, R + 3);
  fill.addColorStop(0, 'rgba(8, 24, 64, 0.56)');
  fill.addColorStop(0.62, 'rgba(8, 24, 64, 0.44)');
  fill.addColorStop(0.88, 'rgba(12, 38, 100, 0.18)');
  fill.addColorStop(1, 'rgba(10, 30, 80, 0)');
  g.fillStyle = fill;
  g.beginPath();
  g.arc(cx, cy, R + 3, 0, Math.PI * 2);
  g.fill();

  // Inner hairline.
  g.strokeStyle = 'rgba(220, 246, 255, 0.22)';
  g.lineWidth = 0.8;
  g.beginPath();
  g.arc(cx, cy, R - 4.2, 0, Math.PI * 2);
  g.stroke();

  // Main luminous ring with a white/ice-blue/violet conic gradient.
  const ring = g.createConicGradient(-Math.PI * 0.75, cx, cy);
  ring.addColorStop(0.00, '#ffffff');
  ring.addColorStop(0.16, '#a8e9ff');
  ring.addColorStop(0.36, '#7fb8ff');
  ring.addColorStop(0.56, '#cbb4ff');
  ring.addColorStop(0.76, '#8fe6ff');
  ring.addColorStop(1.00, '#ffffff');
  g.save();
  g.strokeStyle = ring;
  g.lineWidth = 2.2;
  g.lineCap = 'round';
  g.shadowColor = 'rgba(110, 210, 255, 0.85)';
  g.shadowBlur = 5;
  g.beginPath();
  g.arc(cx, cy, R, 0, Math.PI * 2);
  g.stroke();
  g.restore();

  // Upper-left specular arc and lower-right cyan reflection.
  g.save();
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(255, 255, 255, 0.78)';
  g.lineWidth = 1.5;
  g.beginPath();
  g.arc(cx, cy, R - 1.3, -Math.PI * 0.82, -Math.PI * 0.55);
  g.stroke();
  g.strokeStyle = 'rgba(160, 230, 255, 0.46)';
  g.lineWidth = 1.1;
  g.beginPath();
  g.arc(cx, cy, R - 1.2, Math.PI * 0.12, Math.PI * 0.36);
  g.stroke();
  g.restore();

  // Four tiny diamond accents at the cardinal points.
  for (const a of [-Math.PI / 2, 0, Math.PI / 2, Math.PI]) {
    const px = cx + Math.cos(a) * R;
    const py = cy + Math.sin(a) * R;
    g.save();
    g.translate(px, py);
    g.rotate(a);
    g.fillStyle = 'rgba(255, 255, 255, 0.86)';
    g.shadowColor = 'rgba(120, 215, 255, 0.9)';
    g.shadowBlur = 3;
    g.beginPath();
    g.moveTo(0, -1.9);
    g.lineTo(1.6, 0);
    g.lineTo(0, 1.9);
    g.lineTo(-1.6, 0);
    g.closePath();
    g.fill();
    g.restore();
  }
  g.restore();
}

// Static vertical battery icon shown above the live percentage inside the
// battery ring: terminal nub on top, portrait body, three level bars.
function drawBatteryIcon(g, cx, cy) {
  g.save();
  g.translate(cx, cy);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  // Terminal nub on top.
  g.shadowColor = 'rgba(110, 210, 255, 0.85)';
  g.shadowBlur = 4;
  g.fillStyle = 'rgba(225, 248, 255, 0.95)';
  g.strokeStyle = 'rgba(4, 14, 38, 0.92)';
  g.lineWidth = 1.3;
  g.beginPath();
  g.roundRect(-2.2, -8.4, 4.4, 2.6, 0.8);
  g.stroke();
  g.fill();
  // Portrait battery body (dark glass fill + bright icy outline).
  g.fillStyle = 'rgba(8, 24, 64, 0.78)';
  g.strokeStyle = 'rgba(225, 248, 255, 0.96)';
  g.lineWidth = 1.6;
  g.beginPath();
  g.roundRect(-4.6, -6.0, 9.2, 14.2, 2.2);
  g.stroke();
  g.fill();
  g.shadowBlur = 0;
  // Three horizontal level bars stacked inside the vertical body.
  const grad = g.createLinearGradient(-3, 0, 3, 0);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(1, '#7fe0ff');
  g.fillStyle = grad;
  for (let i = 0; i < 3; i++) {
    g.beginPath();
    g.roundRect(-3.0, -4.2 + i * 3.4, 6.0, 2.5, 0.7);
    g.fill();
  }
  g.restore();
}

// Draw the complete static art layer on a 454 x 454 canvas.
// The supplied background is clean (no baked UI), so no old-UI masking is
// needed; only subtle auras, glass rings, simple icons and labels are added.
function composeBackground(bgImage) {
  const canvas = createCanvas(W, H);
  const g = canvas.getContext('2d');
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(bgImage, 0, 0, W, H);

  // Soft, borderless auras behind floating text and ring widgets. None
  // reaches the face-safe rectangle (x 150..304, y 130..310).
  softTextAura(g, 228, 30, 78, 18, 0.55);      // date row
  softTextAura(g, 227, 74, 116, 36, 0.66);     // top time
  softTextAura(g, LAYOUT.weather.widget.x + LAYOUT.weather.widget.w / 2, LAYOUT.weather.widget.y + LAYOUT.weather.widget.h / 2, 38, 38, 0.46);
  softTextAura(g, LAYOUT.battery.widget.x + LAYOUT.battery.widget.w / 2, LAYOUT.battery.widget.y + LAYOUT.battery.widget.h / 2, 38, 38, 0.46);
  softTextAura(g, LAYOUT.steps.cx, LAYOUT.steps.cy, 58, 58, 0.48);
  softTextAura(g, LAYOUT.heart.cx, LAYOUT.heart.cy, 58, 58, 0.48);

  // Circular ring widgets (live arcs + numbers are drawn by the watch).
  glassDisc(g, LAYOUT.steps.cx, LAYOUT.steps.cy, 54, LAYOUT.steps.radius);
  glassDisc(g, LAYOUT.heart.cx, LAYOUT.heart.cy, 54, LAYOUT.heart.radius);
  drawMiniCircle(g, LAYOUT.weather.widget.x + LAYOUT.weather.widget.w / 2, LAYOUT.weather.widget.y + LAYOUT.weather.widget.h / 2, 28);
  drawMiniCircle(g, LAYOUT.battery.widget.x + LAYOUT.battery.widget.w / 2, LAYOUT.battery.widget.y + LAYOUT.battery.widget.h / 2, 28);
  drawBatteryIcon(g, LAYOUT.battery.icon.cx, LAYOUT.battery.icon.cy);

  // Simple icons + Chinese labels inside each ring (no STEPS/BPM, no boxes).
  drawFootprintsIcon(g, LAYOUT.steps.cx, LAYOUT.steps.cy - 22, 16);
  drawHeartIcon(g, LAYOUT.heart.cx, LAYOUT.heart.cy - 22, 13);
  drawFloatingText(g, LAYOUT.steps.label.text, LAYOUT.steps.label.x, LAYOUT.steps.label.y, {
    font: '700 11px "Microsoft YaHei", "Segoe UI", sans-serif', outline: 2.4, glowBlur: 2.0,
  });
  drawFloatingText(g, LAYOUT.heart.label.text, LAYOUT.heart.label.x, LAYOUT.heart.label.y, {
    font: '700 11px "Microsoft YaHei", "Segoe UI", sans-serif', outline: 2.4, glowBlur: 2.0,
  });

  // Static marks: ℃, time colon, date slash, battery percent.
  drawFloatingText(g, '℃', LAYOUT.weather.degree.x, LAYOUT.weather.degree.y, {
    font: '700 12px "Microsoft YaHei", "Segoe UI", sans-serif', outline: 2.0, glowBlur: 2.0,
  });
  // Weather condition text is static background text (default 多云); GT2 HWT
  // has no weather-text value code, so icon and temperature are live while the
  // text label stays fixed.
  drawFloatingText(g, LAYOUT.weather.condition.text, LAYOUT.weather.condition.x, LAYOUT.weather.condition.y, {
    font: '700 10px "Microsoft YaHei", "Segoe UI", sans-serif', outline: 2.0, glowBlur: 1.8,
  });
  drawStaticTimeColon(g);
  drawStaticDateSlash(g);
  drawStatusPercent(g);
  return canvas;
}

// ----- preview / render helpers using the exact pictures stored in the HWT -----

const canvasCache = new WeakMap();
function pictureCanvas(im) {
  let c = canvasCache.get(im);
  if (!c) {
    c = createCanvas(im.w, im.h);
    const g = c.getContext('2d');
    const pixels = g.createImageData(im.w, im.h);
    pixels.data.set(HW.toRGBA(im));
    g.putImageData(pixels, 0, 0);
    canvasCache.set(im, c);
  }
  return c;
}

function imOf(x) { return x && (x.im || x); }

function drawNumber(g, digits, box, value, places, align = 1) {
  const chars = [...String(value).replace(/\D/g, '')].slice(0, places);
  const cell = box.w / places;
  const spare = box.w - cell * chars.length;
  // align=2 (right): for Huawei Combined_Res the encoded point.x is the right
  // anchor, so digits extend leftwards from box.x (not from box.x + box.w).
  let x = align === 0 ? box.x : align === 2 ? box.x - cell * chars.length : box.x + spare / 2;
  for (const ch of chars) {
    const glyphIm = imOf(digits[Number(ch)]);
    if (glyphIm) g.drawImage(pictureCanvas(glyphIm), Math.round(x), box.y);
    x += cell;
  }
}

function drawArc(g, im, spec, ratio) {
  const end = spec.from + (spec.to - spec.from) * Math.max(0, Math.min(1, ratio));
  if (end <= spec.from) return;
  const rad = (deg) => (deg - 90) * DEG;
  const outer = spec.radius + spec.lineWidth / 2;
  const inner = Math.max(0, spec.radius - spec.lineWidth / 2);
  g.save();
  g.beginPath();
  g.arc(spec.centre.x, spec.centre.y, outer, rad(spec.from), rad(end), false);
  g.arc(spec.centre.x, spec.centre.y, inner, rad(end), rad(spec.from), true);
  g.closePath();
  g.clip();
  g.drawImage(pictureCanvas(im), spec.x, spec.y);
  g.restore();
}

// Render the face at native 454 x 454 using the real HWT picture assets.
function renderFace454(assets, values = SAMPLE) {
  const c = createCanvas(W, H);
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(pictureCanvas(imOf(assets.background)), 0, 0);

  // Time
  const t = LAYOUT.time;
  const hour = String(values.hour).padStart(2, '0');
  const minute = String(values.minute).padStart(2, '0');
  g.drawImage(pictureCanvas(imOf(assets.timeDigits[Number(hour[0])])), t.hourTens.x, t.y);
  g.drawImage(pictureCanvas(imOf(assets.timeDigits[Number(hour[1])])), t.hourOnes.x, t.y);
  g.drawImage(pictureCanvas(imOf(assets.timeDigits[Number(minute[0])])), t.minuteTens.x, t.y);
  g.drawImage(pictureCanvas(imOf(assets.timeDigits[Number(minute[1])])), t.minuteOnes.x, t.y);
  // Date
  const d = LAYOUT.date;
  // Value 51 uses 13 images: index 1..12 = months 01..12.
  g.drawImage(pictureCanvas(imOf(assets.monthPairs[values.month])), d.month.x, d.y);
  const day = String(values.day).padStart(2, '0');
  g.drawImage(pictureCanvas(imOf(assets.dateDigits[Number(day[0])])), d.dayTens.x, d.y);
  g.drawImage(pictureCanvas(imOf(assets.dateDigits[Number(day[1])])), d.dayOnes.x, d.y);
  // Value 52 uses 8 images: index 1..7 = Mon..Sun.
  g.drawImage(pictureCanvas(imOf(assets.weekdays[values.weekday])), d.weekday.x, d.y);

  // Steps ring + count
  const s = LAYOUT.steps;
  const stepsSpec = { x: s.widget.x, y: s.widget.y, w: s.widget.w, h: s.widget.h, centre: { x: s.cx, y: s.cy }, radius: s.radius, lineWidth: s.lineWidth, from: 0, to: 360 };
  drawArc(g, imOf(assets.stepsArc), stepsSpec, values.steps / 10000);
  drawNumber(g, assets.stepsDigits, s.number, values.steps, s.number.places);

  // Heart ring + count
  const h = LAYOUT.heart;
  const heartSpec = { x: h.widget.x, y: h.widget.y, w: h.widget.w, h: h.widget.h, centre: { x: h.cx, y: h.cy }, radius: h.radius, lineWidth: h.lineWidth, from: 0, to: 360 };
  drawArc(g, imOf(assets.heartArc), heartSpec, values.heart / 200);
  drawNumber(g, assets.mediumDigits, h.number, values.heart, h.number.places);

  // Battery count uses the same compact 12x18 digit set as the HWT layout.
  drawNumber(g, assets.stepDigits, LAYOUT.battery.number, values.battery, LAYOUT.battery.number.places);

  // Live weather: temperature (value 4, right aligned, minus picture if <0)
  // and weather icon (value 53, 11 pictures).
  const w = LAYOUT.weather;
  const temp = Number(values.temperature);
  const tempCell = w.temp.w / w.temp.places;
  const tempChars = [...String(Math.abs(temp)).replace(/\D/g, '')].slice(0, w.temp.places);
  const tempStart = w.temp.x - tempCell * tempChars.length;
  drawNumber(g, assets.tempDigits, w.temp, Math.abs(temp), w.temp.places, 2);
  if (temp < 0) {
    g.drawImage(pictureCanvas(imOf(assets.tempMinus)), Math.round(tempStart - 8), w.temp.y);
  }
  const wi = assets.weatherIcons[values.weather] || assets.weatherIcons[0];
  g.drawImage(pictureCanvas(imOf(wi)), w.icon.x, w.icon.y);
  return c;
}

function composeForOutput(face454, width, height, outside = 'black') {
  const c = createCanvas(width, height);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  if (outside === 'black') {
    g.fillStyle = '#000';
    g.fillRect(0, 0, width, height);
  } else if (outside === 'navy') {
    const bg = g.createRadialGradient(width / 2, height * 0.45, width * 0.05, width / 2, height / 2, width * 0.75);
    bg.addColorStop(0, '#17356e');
    bg.addColorStop(0.42, '#0b1b3b');
    bg.addColorStop(1, '#02060f');
    g.fillStyle = bg;
    g.fillRect(0, 0, width, height);
    // Soft blue halo behind the round face.
    const halo = g.createRadialGradient(width / 2, height / 2, width * 0.34, width / 2, height / 2, width * 0.52);
    halo.addColorStop(0, 'rgba(95, 190, 255, 0)');
    halo.addColorStop(0.55, 'rgba(80, 160, 255, 0.16)');
    halo.addColorStop(1, 'rgba(80, 160, 255, 0)');
    g.fillStyle = halo;
    g.fillRect(0, 0, width, height);
  }
  const radius = Math.min(width, height) / 2;
  g.save();
  g.beginPath();
  g.arc(width / 2, height / 2, radius, 0, Math.PI * 2);
  g.clip();
  g.drawImage(face454, 0, 0, width, height);
  g.restore();
  if (outside === 'navy') {
    g.save();
    g.strokeStyle = 'rgba(190, 235, 255, 0.62)';
    g.lineWidth = Math.max(1.5, width / 300);
    g.shadowColor = 'rgba(80, 180, 255, 0.65)';
    g.shadowBlur = width * 0.012;
    g.beginPath();
    g.arc(width / 2, height / 2, radius - g.lineWidth / 2 - 1, 0, Math.PI * 2);
    g.stroke();
    g.restore();
  }
  return c;
}

module.exports = {
  snowflake, sparkle, composeBackground, renderFace454, composeForOutput,
  pictureCanvas, imOf, drawNumber, drawArc, insideFaceZone, W, H, CX, CY,
};
