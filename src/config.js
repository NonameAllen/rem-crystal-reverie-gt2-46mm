'use strict';

// Device and layout configuration for the Rem Crystal Reverie watch face
// (clean-background sample replica). Native watch coordinate system is
// 454 x 454 pixels.
//
// Layout follows the user-supplied sample preview:
//   top: date + HH:MM; left: steps ring; right: heart-rate ring;
//   bottom-left: live temperature + static ℃ + live weather icon;
//   bottom-right: live battery percentage.
// Background is the clean 1254 x 1254 Rem artwork supplied by the user; no
// baked sample UI needs to be masked.

const DEVICE = Object.freeze({
  screenCode: 'HWHD02',
  name: 'Huawei Watch GT2 46mm',
  width: 454,
  height: 454,
  round: true,
  firmwareFaceVersion: '2.5.1',
  thumbnail: [250, 250],
  cover: [960, 960],
  iconSmall: [390, 390],
  filename: 'Rem_Crystal_Reverie_GT2_46mm.hwt',
  preview960Filename: 'Rem_Crystal_Reverie_preview.png',
  preview454Filename: 'Rem_Crystal_Reverie_preview_454.png',
  faceTitle: 'Rem Crystal Reverie',
  faceTitleCn: '雷姆·晶蓝幻梦',
});

const ARTWORK = Object.freeze({
  source: 'input/background_clean_1254.png',
  sourceSize: 1254,
  note: 'Clean 1254x1254 Rem artwork supplied by the user (Downloads/abf7ce8b-15ef-41bd-b428-e1c8c71daac9.png); scaled to 454x454 with no baked UI.',
});

// Preview sample values only; on the watch every value uses Huawei value codes.
const SAMPLE = Object.freeze({
  hour: '15',
  minute: '51',
  month: 12,
  day: 22,
  weekday: 1, // value 52: 1=Monday .. 7=Sunday (slot 0 unused)
  steps: 8264,
  heart: 72,
  battery: 78,
  temperature: 18,
  weather: 4, // value 53 icon index (1-2 sun -> 晴, 3-4 partly cloudy -> 多云, 5-6 rain, else cloud -> 阴)
});

const PALETTE = Object.freeze({
  label: 'rgba(215, 240, 255, 0.96)',
  ice: '#bfeaff',
  white: '#ffffff',
  cyan: '#66e3ff',
  violet: '#b58cff',
  pink: '#ff9bcb',
});

const LAYOUT = Object.freeze({
  faceSafeZone: Object.freeze({ x: 150, y: 130, w: 154, h: 180 }),
  // Top: date row and big HH:MM, both floating without boxes.
  date: Object.freeze({
    y: 21,
    h: 20,
    month: Object.freeze({ x: 172, w: 27 }),
    slash: Object.freeze({ x: 202, w: 8 }),
    dayTens: Object.freeze({ x: 212, w: 12 }),
    dayOnes: Object.freeze({ x: 224, w: 12 }),
    weekday: Object.freeze({ x: 243, w: 40 }),
  }),
  time: Object.freeze({
    y: 45,
    h: 56,
    cellW: 40,
    hourTens: Object.freeze({ x: 142 }),
    hourOnes: Object.freeze({ x: 182 }),
    colon: Object.freeze({ x: 222, w: 10 }),
    minuteTens: Object.freeze({ x: 232 }),
    minuteOnes: Object.freeze({ x: 272 }),
  }),
  // Left steps ring: icon + 5-digit number + Chinese label all inside the circle.
  steps: Object.freeze({
    cx: 68,
    cy: 232,
    radius: 43,
    lineWidth: 6,
    widget: Object.freeze({ x: 14, y: 178, w: 108, h: 108 }),
    number: Object.freeze({ x: 36, y: 221, w: 65, h: 22, cellW: 13, cellH: 22, places: 5 }),
    label: Object.freeze({ x: 68, y: 254, text: '步数' }),
  }),
  // Right heart-rate ring: icon + 3-digit number + Chinese label inside.
  heart: Object.freeze({
    cx: 386,
    cy: 232,
    radius: 43,
    lineWidth: 6,
    widget: Object.freeze({ x: 332, y: 178, w: 108, h: 108 }),
    number: Object.freeze({ x: 364, y: 222, w: 45, h: 20, cellW: 15, cellH: 20, places: 3 }),
    label: Object.freeze({ x: 386, y: 254, text: '心率' }),
  }),
  // Bottom-left live weather inside a small glass circle (centre 158,404, R=28).
  // Matches Reference A bottom-left weather position; battery sits bottom-centre.
  weather: Object.freeze({
    widget: Object.freeze({ x: 124, y: 370, w: 68, h: 68 }),
    // Top -> bottom: weather icon, temperature + ℃, weather text.
    icon: Object.freeze({ x: 149, y: 379, w: 18, h: 18 }),
    temp: Object.freeze({ x: 163, y: 398, w: 22, h: 16, cellW: 11, cellH: 16, places: 2 }),
    degree: Object.freeze({ x: 168, y: 406 }),
    // GT2 HWT has no weather-condition text value code; this label is static
    // background text (default 多云), while icon and temperature are live.
    condition: Object.freeze({ x: 158, y: 423, text: '多云' }),
  }),
  // Bottom-centre battery percentage inside a small glass circle (centre 255,404, R=28).
  battery: Object.freeze({
    widget: Object.freeze({ x: 221, y: 370, w: 68, h: 68 }),
    number: Object.freeze({ x: 232, y: 407, w: 36, h: 18, cellW: 12, cellH: 18, places: 3 }),
    percent: Object.freeze({ x: 268, y: 407, w: 10, h: 18 }),
    icon: Object.freeze({ cx: 255, cy: 393 }),
  }),
});

const VALUE_CODES = Object.freeze({
  steps: 0,
  heartRate: 2,
  temperature: 4,
  battery: 9,
  month: 51,
  weekday: 52,
  weather: 53,
  hourTens: 59,
  hourOnes: 60,
  minuteTens: 61,
  minuteOnes: 62,
  dayTens: 70,
  dayOnes: 71,
  heartRateProgress: 157,
  stepsProgress: 161,
});

// Container field 8 data_type: 10 steps, 11 heart, 17 battery, 21 weather.
const TAP_APP = Object.freeze({ steps: 10, heart: 11, battery: 17, weather: 21 });

module.exports = { DEVICE, ARTWORK, SAMPLE, PALETTE, LAYOUT, VALUE_CODES, TAP_APP };
