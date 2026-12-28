'use strict';

const fs = require('fs');
const { createCanvas, GlobalFonts } = require('@napi-rs/canvas');
const HW = require('../vendor/huawei-watchface-editor/core.js');

// Local fonts make the build reproducible on this Windows workstation.
// If they are missing, canvas falls back to the generic families below.
const FONT_CANDIDATES = [
  'C:/Windows/Fonts/segoeui.ttf',
  'C:/Windows/Fonts/segoeuib.ttf',
  'C:/Windows/Fonts/segoeuisl.ttf',
  'C:/Windows/Fonts/msyhbd.ttc',
  'C:/Windows/Fonts/msyh.ttc',
  'C:/Windows/Fonts/bahnschrift.ttf',
];
const registered = [];
for (const file of FONT_CANDIDATES) {
  if (fs.existsSync(file)) {
    try {
      GlobalFonts.registerFromPath(file);
      registered.push(file);
    } catch { /* fall back to another installed font */ }
  }
}

const LATIN = '"Segoe UI", Arial, "DejaVu Sans", sans-serif';
const CJK = '"Microsoft YaHei", "Noto Sans CJK SC", "Segoe UI", sans-serif';

function quantizeAlpha(rgba, step) {
  if (!step || step <= 1) return rgba;
  const out = Uint8ClampedArray.from(rgba);
  for (let i = 0; i < out.length; i += 4) {
    let a = Math.round(out[i + 3] / step) * step;
    if (a > 255) a = 255;
    out[i + 3] = a;
    if (a === 0) { out[i] = 0; out[i + 1] = 0; out[i + 2] = 0; }
  }
  return out;
}

// Turn a canvas into one of the editor's pictures ({fmt, w, h, raw}).
function imageFromCanvas(canvas, { flatten = 0, alphaStep = 0 } = {}) {
  const w = canvas.width, h = canvas.height;
  const data = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  let rgba = Uint8ClampedArray.from(data);
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] === 0) { rgba[i] = 0; rgba[i + 1] = 0; rgba[i + 2] = 0; }
  }
  rgba = quantizeAlpha(rgba, alphaStep);
  if (flatten > 0) rgba = HW.flatten(rgba, w, h, flatten, 1);
  return HW.fromRGBA(HW.ARGB8888, w, h, rgba, false);
}

// Draw one glyph centred in a fixed cell, vertically centred by its real ink box.
function drawGlyph(canvas, text, style) {
  const g = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  g.clearRect(0, 0, w, h);
  const font = `${style.weight || 700} ${style.size}px ${style.family || LATIN}`;
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.save();
  const m = g.measureText(text);
  let size = style.size;
  // Shrink only if the requested size cannot fit inside the cell's ink box.
  const maxW = style.maxW ?? (w - 2 * (style.padX ?? 1));
  const maxH = style.maxH ?? (h - 2 * (style.padY ?? 1));
  let width = m.width;
  let ascent = m.actualBoundingBoxAscent;
  let descent = m.actualBoundingBoxDescent;
  while ((width > maxW || ascent + descent > maxH) && size > 6) {
    size -= 0.5;
    g.font = `${style.weight || 700} ${size}px ${style.family || LATIN}`;
    const mm = g.measureText(text);
    width = mm.width; ascent = mm.actualBoundingBoxAscent; descent = mm.actualBoundingBoxDescent;
  }
  const baseline = (h - (ascent + descent)) / 2 + ascent + (style.dy || 0);
  if (style.glow) {
    g.save();
    g.shadowColor = style.glow.color;
    g.shadowBlur = style.glow.blur;
    g.fillStyle = style.glow.color;
    g.fillText(text, w / 2 + (style.dx || 0), baseline);
    if (style.glow.passes > 1) g.fillText(text, w / 2 + (style.dx || 0), baseline);
    g.restore();
  }
  if (style.outline) {
    g.save();
    g.lineJoin = 'round';
    g.lineWidth = style.outline.width;
    g.strokeStyle = style.outline.color;
    g.strokeText(text, w / 2 + (style.dx || 0), baseline);
    g.restore();
  }
  const grad = g.createLinearGradient(0, baseline - ascent, 0, baseline + descent);
  grad.addColorStop(0, style.fillTop || '#ffffff');
  if (style.fillMid) grad.addColorStop(0.55, style.fillMid);
  grad.addColorStop(1, style.fillBottom || '#b8e8ff');
  g.fillStyle = grad;
  g.fillText(text, w / 2 + (style.dx || 0), baseline);
  g.restore();
  return canvas;
}

function glyph(text, w, h, style, imageOpts) {
  const c = createCanvas(w, h);
  drawGlyph(c, text, style);
  return { w, h, canvas: c, im: imageFromCanvas(c, imageOpts) };
}

const DIGIT_OPTS = { flatten: 3, alphaStep: 16 };

// 15 px / 20 px / 19 px digits are tiny; skipping the blur keeps them crisp and compact.
const SMALL_STYLE = {
  family: LATIN, weight: 700, size: 20, padX: 0.6, padY: 1,
  fillTop: '#ffffff', fillMid: '#e8f8ff', fillBottom: '#a9deff',
  glow: { color: 'rgba(92, 196, 255, 0.55)', blur: 1.6 },
};
const STEP_STYLE = {
  family: LATIN, weight: 700, size: 19, padX: 0.6, padY: 0.7,
  fillTop: '#ffffff', fillMid: '#e8f8ff', fillBottom: '#a9deff',
  glow: { color: 'rgba(92, 196, 255, 0.50)', blur: 1.2 },
  outline: { color: 'rgba(2, 10, 32, 0.92)', width: 1.3 },
};
const STEPS_STYLE = {
  family: LATIN, weight: 700, size: 23, padX: 0.5, padY: 1.0,
  fillTop: '#ffffff', fillMid: '#eefaff', fillBottom: '#b4e4ff',
  glow: { color: 'rgba(92, 196, 255, 0.62)', blur: 1.8 },
  outline: { color: 'rgba(2, 10, 32, 0.92)', width: 1.4 },
};
const TEMP_STYLE = {
  family: LATIN, weight: 700, size: 17, padX: 0.4, padY: 0.6,
  fillTop: '#ffffff', fillMid: '#eaf9ff', fillBottom: '#b4e4ff',
  glow: { color: 'rgba(92, 196, 255, 0.58)', blur: 1.5 },
  outline: { color: 'rgba(2, 10, 32, 0.90)', width: 1.1 },
};
const MEDIUM_STYLE = {
  family: LATIN, weight: 700, size: 22, padX: 1.2, padY: 1,
  fillTop: '#ffffff', fillMid: '#eaf9ff', fillBottom: '#b2e2ff',
  glow: { color: 'rgba(92, 196, 255, 0.82)', blur: 2.4 },
  outline: { color: 'rgba(2, 10, 32, 0.86)', width: 1.0 },
};
const TIME_STYLE = {
  family: LATIN, weight: 400, size: 68, padX: 2.0, padY: 2.0,
  fillTop: '#ffffff', fillMid: '#f0fcff', fillBottom: '#a6e3ff',
  glow: { color: 'rgba(80, 194, 255, 0.88)', blur: 4, passes: 1 },
  outline: { color: 'rgba(2, 8, 28, 0.94)', width: 1.4 },
};
const DATE_STYLE = {
  family: LATIN, weight: 700, size: 20, padX: 0.6, padY: 1,
  fillTop: '#ffffff', fillMid: '#ecfaff', fillBottom: '#b5e4ff',
  glow: { color: 'rgba(92, 196, 255, 0.45)', blur: 0 },
  outline: { color: 'rgba(2, 10, 32, 0.90)', width: 0.9 },
};
const MONTH_STYLE = { ...DATE_STYLE, padX: 1.4 };
const WEEKDAY_STYLE = {
  family: CJK, weight: 700, size: 18, padX: 1.8, padY: 0.5,
  fillTop: '#ffffff', fillMid: '#e8f8ff', fillBottom: '#a9deff',
  glow: { color: 'rgba(92, 196, 255, 0.40)', blur: 0 },
  outline: { color: 'rgba(2, 10, 32, 0.90)', width: 1.1 },
};
const AMPM_STYLE = {
  family: LATIN, weight: 700, size: 17, padX: 1.5, padY: 1,
  fillTop: '#ffffff', fillMid: '#e8f8ff', fillBottom: '#a9deff',
  glow: { color: 'rgba(92, 196, 255, 0.55)', blur: 1.5 },
  outline: { color: 'rgba(2, 10, 32, 0.90)', width: 1.1 },
};

function blankImage(w, h) {
  const c = createCanvas(w, h);
  return imageFromCanvas(c, {});
}

// Circular progress picture; the watch clips it to an arc by value code 161 / 157.
function makeArc(size, radius, lineWidth, stops, glowColor) {
  const c = createCanvas(size, size);
  const g = c.getContext('2d');
  const cx = size / 2, cy = size / 2;
  g.clearRect(0, 0, size, size);
  // Soft glow halo inside the arc band.
  g.save();
  g.strokeStyle = glowColor;
  g.lineWidth = lineWidth + 2.5;
  g.shadowColor = glowColor;
  g.shadowBlur = 5;
  g.globalAlpha = 0.55;
  g.beginPath();
  g.arc(cx, cy, radius, 0, Math.PI * 2);
  g.stroke();
  g.restore();
  // Main coloured ring.
  const grad = g.createConicGradient(-Math.PI / 2, cx, cy);
  for (const [at, colour] of stops) grad.addColorStop(at, colour);
  g.save();
  g.strokeStyle = grad;
  g.lineWidth = lineWidth;
  g.lineCap = 'round';
  g.beginPath();
  g.arc(cx, cy, radius, 0, Math.PI * 2);
  g.stroke();
  // Thin icy highlight on the inner edge.
  g.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  g.lineWidth = 0.8;
  g.beginPath();
  g.arc(cx, cy, radius - lineWidth * 0.28, 0, Math.PI * 2);
  g.stroke();
  g.restore();
  return { w: size, h: size, canvas: c, im: imageFromCanvas(c, { flatten: 4, alphaStep: 16 }) };
}

// 11 weather icons for value code 53 (GT2-family / fara spec 1.0).
// Verified Kanagawa index semantics: 1-2 sun, 5-6 rain, otherwise cloud.
function makeWeatherIcon(index) {
  const S = 18;
  const c = createCanvas(S, S);
  const g = c.getContext('2d');
  g.clearRect(0, 0, S, S);
  g.scale(S / 24, S / 24);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const outline = 'rgba(2, 10, 32, 0.92)';

  function sun(cx, cy, r) {
    g.save();
    g.shadowColor = 'rgba(255, 214, 110, 0.85)';
    g.shadowBlur = 3;
    g.strokeStyle = '#ffe08a';
    g.fillStyle = '#ffe08a';
    g.lineWidth = 1.4;
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * (r + 1.2), cy + Math.sin(a) * (r + 1.2));
      g.lineTo(cx + Math.cos(a) * (r + 2.7), cy + Math.sin(a) * (r + 2.7));
      g.stroke();
    }
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = outline;
    g.lineWidth = 1.1;
    g.stroke();
    g.restore();
  }

  function cloud(shiftX = 0, shiftY = 0, scale = 1) {
    g.save();
    g.translate(shiftX, shiftY);
    g.scale(scale, scale);
    g.shadowColor = 'rgba(100, 200, 255, 0.65)';
    g.shadowBlur = 3;
    const grad = g.createLinearGradient(0, 7, 0, 19);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(1, '#b9e6ff');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(8, 13, 4.2, 0, Math.PI * 2);
    g.arc(12.5, 10.2, 5.0, 0, Math.PI * 2);
    g.arc(17, 13.2, 3.6, 0, Math.PI * 2);
    g.rect(5.5, 12.2, 13.2, 5.2);
    g.fill();
    g.shadowBlur = 0;
    g.strokeStyle = outline;
    g.lineWidth = 1.2;
    g.stroke();
    g.restore();
  }

  function rain(drops) {
    g.save();
    g.strokeStyle = '#62dcff';
    g.shadowColor = 'rgba(80, 200, 255, 0.9)';
    g.shadowBlur = 2;
    g.lineWidth = 1.6;
    const xs = drops === 4 ? [7, 10.5, 14, 17.5] : [8, 12, 16];
    for (const x of xs) {
      g.beginPath();
      g.moveTo(x, 18.2);
      g.lineTo(x - 1.2, 22.0);
      g.stroke();
    }
    g.restore();
  }

  if (index === 1 || index === 2) {
    sun(12, 12, 4.4);
  } else if (index === 3 || index === 4) {
    sun(8.5, 8.2, 3.0);
    cloud(1.2, 2.2, 0.92);
  } else {
    cloud(0, 0, 1);
    if (index === 5) rain(3);
    if (index === 6) rain(4);
  }
  return { w: S, h: S, canvas: c, im: imageFromCanvas(c, { flatten: 3, alphaStep: 16 }) };
}

function buildGlyphAssets() {
  const timeDigits = [...'0123456789'].map((d) => glyph(d, 40, 56, TIME_STYLE, DIGIT_OPTS));
  const dateDigits = [...'0123456789'].map((d) => glyph(d, 12, 20, DATE_STYLE, DIGIT_OPTS));
  // Value 51 uses 13 images: index 0 is unused, index 1..12 = months 01..12.
  const monthPairs = [glyph(' ', 27, 20, MONTH_STYLE, DIGIT_OPTS), ...Array.from({ length: 12 }, (_, i) => {
    const label = String(i + 1).padStart(2, '0');
    return glyph(label, 27, 20, MONTH_STYLE, DIGIT_OPTS);
  })];
  // Value 52 uses 8 images: index 1..7 = Mon..Sun; index 0 is an unused slot
  // filled like real GT2-family faces with Monday's picture.
  const weekdays = ['周一', '周一', '周二', '周三', '周四', '周五', '周六', '周日']
    .map((label) => glyph(label, 40, 20, WEEKDAY_STYLE, DIGIT_OPTS));
  const ampm = ['AM', 'PM'].map((label) => glyph(label, 32, 22, AMPM_STYLE, DIGIT_OPTS));
  const stepDigits = [...'0123456789'].map((d) => glyph(d, 12, 18, STEP_STYLE, DIGIT_OPTS));
  const stepsDigits = [...'0123456789'].map((d) => glyph(d, 13, 22, STEPS_STYLE, DIGIT_OPTS));
  const mediumDigits = [...'0123456789'].map((d) => glyph(d, 15, 20, MEDIUM_STYLE, DIGIT_OPTS));
  const minusSign = glyph('-', 12, 18, { ...STEP_STYLE, size: 20, padX: 1, padY: 1 }, DIGIT_OPTS);
  const tempDigits = [...'0123456789'].map((d) => glyph(d, 11, 16, TEMP_STYLE, DIGIT_OPTS));
  const tempMinus = glyph('-', 8, 16, { ...TEMP_STYLE, padX: 0.2 }, DIGIT_OPTS);
  const weatherIcons = Array.from({ length: 11 }, (_, i) => makeWeatherIcon(i));
  const arcSize = 108;
  const stepsArc = makeArc(arcSize, 43, 6, [
    [0.00, '#5fe5ff'], [0.32, '#8fd2ff'], [0.62, '#a9a8ff'],
    [0.82, '#c08cff'], [1.00, '#5fe5ff'],
  ], '#63d8ff');
  const heartArc = makeArc(arcSize, 43, 6, [
    [0.00, '#ff9bcb'], [0.28, '#ffd0ea'], [0.55, '#9fd4ff'],
    [0.80, '#a78cff'], [1.00, '#ff9bcb'],
  ], '#ff9bcb');
  return {
    timeDigits,
    dateDigits,
    monthPairs,
    weekdays,
    ampm,
    stepDigits,
    stepsDigits,
    mediumDigits,
    minusSign,
    tempDigits,
    tempMinus,
    weatherIcons,
    blankStep: blankImage(12, 18),
    blankSteps: blankImage(13, 22),
    blankMedium: blankImage(15, 20),
    blankTemp: blankImage(11, 16),
    stepsArc,
    heartArc,
    registeredFonts: registered,
  };
}

module.exports = { buildGlyphAssets, imageFromCanvas, quantizeAlpha, LATIN, CJK, registered };
