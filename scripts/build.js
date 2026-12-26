'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { createCanvas, loadImage } = require('@napi-rs/canvas');

const ROOT = path.resolve(__dirname, '..');
const HW = require('../vendor/huawei-watchface-editor/core.js');
const { DEVICE, ARTWORK, SAMPLE, LAYOUT, VALUE_CODES, TAP_APP } = require('../src/config');
const { buildGlyphAssets, imageFromCanvas, registered } = require('../src/glyphs');
const {
  composeBackground, renderFace454, composeForOutput, imOf,
} = require('../src/draw');

const BG_PATH = path.join(ROOT, ARTWORK.source);
const DIST = path.join(ROOT, 'dist');
const DOCS = path.join(ROOT, 'docs');
const BG_FLATTEN_TOLERANCE = 16;
const THUMB_FLATTEN_TOLERANCE = 48;
const TAG = '[build]';

const sha256 = (u8) => crypto.createHash('sha256').update(u8).digest('hex').toUpperCase();
const encodeJpeg = (canvas, quality = 92) => canvas.toBuffer('image/jpeg', quality);
const encodePng = (canvas) => canvas.toBuffer('image/png');

function diffStats(a, b, rect, w = DEVICE.width) {
  let sum = 0, max = 0, n = 0, changed = 0;
  for (let y = rect.y; y < rect.y + rect.h; y++) {
    for (let x = rect.x; x < rect.x + rect.w; x++) {
      const i = (y * w + x) * 4;
      let d = 0;
      for (let c = 0; c < 3; c++) d = Math.max(d, Math.abs(a[i + c] - b[i + c]));
      sum += d; n++;
      if (d > max) max = d;
      if (d > 0) changed++;
    }
  }
  return { pixels: n, changed, meanMaxChannelDiff: +(sum / n).toFixed(4), maxChannelDiff: max };
}

function parseJpegSize(buf) {
  if (buf[0] !== 0xFF || buf[1] !== 0xD8) throw new Error('not a JPEG');
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xFF) { i++; continue; }
    const marker = buf[i + 1];
    if (marker === 0xD8 || marker === 0xD9 || (marker >= 0xD0 && marker <= 0xD7)) { i += 2; continue; }
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xC0 && marker <= 0xC3) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  throw new Error('JPEG size marker not found');
}

function descriptionXml() {
  const t = DEVICE.faceTitle, tc = DEVICE.faceTitleCn;
  return `<?xml version="1.0" encoding="UTF-8"?>
<HwTheme>
  <title>${t}</title>
  <title-cn>${tc}</title-cn>
    <author>Rem Crystal Reverie Project</author>
    <designer>Rem Crystal Reverie Project</designer>
  <screen>${DEVICE.screenCode}</screen>
  <version>${DEVICE.firmwareFaceVersion}</version>
  <font>Default</font>
  <font-cn>默认</font-cn>
  <briefinfo>{}</briefinfo>
</HwTheme>
`;
}

async function main() {
  fs.mkdirSync(DIST, { recursive: true });
  fs.mkdirSync(DOCS, { recursive: true });

  // ---- 1. Background art ----
  const img = await loadImage(BG_PATH);
  if (img.width !== ARTWORK.sourceSize || img.height !== ARTWORK.sourceSize) {
    throw new Error(`background must be ${ARTWORK.sourceSize}x${ARTWORK.sourceSize}, got ${img.width}x${img.height}`);
  }
  const inputCanvas = createCanvas(DEVICE.width, DEVICE.height);
  const icg = inputCanvas.getContext('2d');
  icg.imageSmoothingEnabled = true;
  icg.imageSmoothingQuality = 'high';
  icg.drawImage(img, 0, 0, DEVICE.width, DEVICE.height);
  const originalPixels = Uint8ClampedArray.from(inputCanvas.getContext('2d').getImageData(0, 0, DEVICE.width, DEVICE.height).data);

  const bgFullCanvas = composeBackground(img);
  const fullPixels = Uint8ClampedArray.from(bgFullCanvas.getContext('2d').getImageData(0, 0, DEVICE.width, DEVICE.height).data);
  const zoneBefore = diffStats(originalPixels, fullPixels, LAYOUT.faceSafeZone);

  // Store the background in the same 8888 + RLE form the watch uses. Flattening
  // only merges nearly-equal runs; it keeps edges and colours intact and brings
  // the picture below the firmware's per-face size budget.
  const flatPixels = HW.flatten(fullPixels, DEVICE.width, DEVICE.height, BG_FLATTEN_TOLERANCE, 1);
  const backgroundIm = HW.fromRGBA(HW.ARGB8888, DEVICE.width, DEVICE.height, flatPixels, false);
  const zoneAfter = diffStats(originalPixels, flatPixels, LAYOUT.faceSafeZone);

  // ---- 2. Glyph and ring pictures ----
  const glyphs = buildGlyphAssets();

  // ---- 3. Build the Huawei binary layout with the editor's core ----
  const face = await HW.newFace(DEVICE.faceTitle, DEVICE.screenCode);
  const images = face.images.slice();
  let layout = face.layout;
  const addImage = (im) => images.push(im) - 1;

  const backgroundIndex = 1; // newFace reserves index 0 for the thumbnail and 1 for the background
  images[backgroundIndex] = backgroundIm;

  const timeDigits = glyphs.timeDigits.map((g) => addImage(g.im));
  const dateDigits = glyphs.dateDigits.map((g) => addImage(g.im));
  const monthPairs = glyphs.monthPairs.map((g) => addImage(g.im));
  const weekdays = glyphs.weekdays.map((g) => addImage(g.im));
  const stepDigits = glyphs.stepDigits.map((g) => addImage(g.im));
  const stepsDigits = glyphs.stepsDigits.map((g) => addImage(g.im));
  const mediumDigits = glyphs.mediumDigits.map((g) => addImage(g.im));
  const tempDigits = glyphs.tempDigits.map((g) => addImage(g.im));
  const weatherIcons = glyphs.weatherIcons.map((g) => addImage(g.im));
  const tempMinus = addImage(glyphs.tempMinus.im);
  const blankStep = addImage(glyphs.blankStep);
  const blankSteps = addImage(glyphs.blankSteps);
  const blankMedium = addImage(glyphs.blankMedium);
  const blankTemp = addImage(glyphs.blankTemp);
  const stepsArc = addImage(glyphs.stepsArc.im);
  const heartArc = addImage(glyphs.heartArc.im);

  // Transparent widget preview pictures (as the upstream editor creates).
  const mkPreview = (w, h) => addImage(imageFromCanvas(createCanvas(w, h), {}));
  const stepsPreview = mkPreview(LAYOUT.steps.widget.w, LAYOUT.steps.widget.h);
  const heartPreview = mkPreview(LAYOUT.heart.widget.w, LAYOUT.heart.widget.h);
  const batteryPreview = mkPreview(LAYOUT.battery.widget.w, LAYOUT.battery.widget.h);
  const weatherPreview = mkPreview(LAYOUT.weather.widget.w, LAYOUT.weather.widget.h);

  const layers = [];

  // Group 1: time (live digit values 59-62).
  const t = LAYOUT.time;
  for (const [source, x, digits] of [
    [VALUE_CODES.hourTens, t.hourTens.x, timeDigits.slice(0, 3)],
    [VALUE_CODES.hourOnes, t.hourOnes.x, timeDigits],
    [VALUE_CODES.minuteTens, t.minuteTens.x, timeDigits.slice(0, 6)],
    [VALUE_CODES.minuteOnes, t.minuteOnes.x, timeDigits],
  ]) {
    layout = HW.addLayer(layout, 1, { kind: 'digit', source, digits, x, y: t.y }).layout;
    layers.push({ group: 'time', kind: 'digit', source, x, y: t.y, count: digits.length });
  }
  // Group 2: live date and weekday (51 month, 70/71 day, 52 weekday).
  const d = LAYOUT.date;
  for (const spec of [
    { source: VALUE_CODES.month, digits: monthPairs, x: d.month.x, count: 13 },
    { source: VALUE_CODES.dayTens, digits: dateDigits.slice(0, 4), x: d.dayTens.x, count: 4 },
    { source: VALUE_CODES.dayOnes, digits: dateDigits, x: d.dayOnes.x, count: 10 },
    { source: VALUE_CODES.weekday, digits: weekdays, x: d.weekday.x, count: 8 },
  ]) {
    layout = HW.addLayer(layout, 2, { kind: 'digit', source: spec.source, digits: spec.digits, x: spec.x, y: d.y }).layout;
    layers.push({ group: 'date', kind: 'digit', source: spec.source, x: spec.x, y: d.y, count: spec.count });
  }

  // Group 3: tappable widgets for steps, heart rate and battery.
  const s = LAYOUT.steps, h = LAYOUT.heart, b = LAYOUT.battery;
  const stepsArcSpec = {
    kind: 'arc', image: stepsArc, source: VALUE_CODES.stepsProgress,
    x: s.widget.x, y: s.widget.y, w: s.widget.w, h: s.widget.h,
    // Arc_Res.center_point is image-local (54,54 for 108x108), verified in real faces.
    centre: { x: s.widget.w / 2, y: s.widget.h / 2 }, radius: s.radius, lineWidth: s.lineWidth, from: 0, to: 360,
  };
  const stepsNumSpec = {
    kind: 'number', source: VALUE_CODES.steps, digits: stepsDigits,
    defaults: [blankSteps, blankSteps], align: 1,
    x: s.number.x, y: s.number.y, w: s.number.w, h: s.number.h,
  };
  layout = HW.addWidget(layout, {
    rect: { ...s.widget }, layers: [stepsArcSpec, stepsNumSpec],
    preview: stepsPreview, tapApp: TAP_APP.steps,
  }).layout;
  layers.push({ group: 'widget:steps', kind: 'arc', source: VALUE_CODES.stepsProgress, x: s.widget.x, y: s.widget.y, w: s.widget.w, h: s.widget.h });
  layers.push({ group: 'widget:steps', kind: 'number', source: VALUE_CODES.steps, x: s.number.x, y: s.number.y, w: s.number.w, h: s.number.h });

  const heartArcSpec = {
    kind: 'arc', image: heartArc, source: VALUE_CODES.heartRateProgress,
    x: h.widget.x, y: h.widget.y, w: h.widget.w, h: h.widget.h,
    centre: { x: h.widget.w / 2, y: h.widget.h / 2 }, radius: h.radius, lineWidth: h.lineWidth, from: 0, to: 360,
  };
  const heartNumSpec = {
    kind: 'number', source: VALUE_CODES.heartRate, digits: mediumDigits,
    defaults: [blankMedium, blankMedium], align: 1,
    x: h.number.x, y: h.number.y, w: h.number.w, h: h.number.h,
  };
  layout = HW.addWidget(layout, {
    rect: { ...h.widget }, layers: [heartArcSpec, heartNumSpec],
    preview: heartPreview, tapApp: TAP_APP.heart,
  }).layout;
  layers.push({ group: 'widget:heart', kind: 'arc', source: VALUE_CODES.heartRateProgress, x: h.widget.x, y: h.widget.y, w: h.widget.w, h: h.widget.h });
  layers.push({ group: 'widget:heart', kind: 'number', source: VALUE_CODES.heartRate, x: h.number.x, y: h.number.y, w: h.number.w, h: h.number.h });

  const batteryNumSpec = {
    kind: 'number', source: VALUE_CODES.battery, digits: stepDigits,
    defaults: [blankStep, blankStep], align: 1,
    x: b.number.x, y: b.number.y, w: b.number.w, h: b.number.h,
  };
  layout = HW.addWidget(layout, {
    rect: { ...b.widget }, layers: [batteryNumSpec],
    preview: batteryPreview, tapApp: TAP_APP.battery,
  }).layout;
  layers.push({ group: 'widget:battery', kind: 'number', source: VALUE_CODES.battery, x: b.number.x, y: b.number.y, w: b.number.w, h: b.number.h });

  // Live weather widget (data_type 21): temperature value 4 + weather icon value 53.
  const w = LAYOUT.weather;
  const weatherIconSpec = {
    kind: 'digit', source: VALUE_CODES.weather, digits: weatherIcons,
    x: w.icon.x, y: w.icon.y,
  };
  const weatherTempSpec = {
    kind: 'number', source: VALUE_CODES.temperature, digits: tempDigits,
    defaults: [blankTemp, blankTemp], align: 2, sign: tempMinus,
    x: w.temp.x, y: w.temp.y, w: w.temp.w, h: w.temp.h,
  };
  layout = HW.addWidget(layout, {
    rect: { ...w.widget }, layers: [weatherIconSpec, weatherTempSpec],
    preview: weatherPreview, tapApp: TAP_APP.weather,
  }).layout;
  layers.push({ group: 'widget:weather', kind: 'digit', source: VALUE_CODES.weather, x: w.icon.x, y: w.icon.y, count: 11 });
  layers.push({ group: 'widget:weather', kind: 'number', source: VALUE_CODES.temperature, x: w.temp.x, y: w.temp.y, w: w.temp.w, h: w.temp.h });

  // ---- 4. Render previews from the exact stored pictures ----
  const assetAt = (i) => images[i];
  const assets = {
    background: images[backgroundIndex],
    timeDigits: timeDigits.map(assetAt),
    dateDigits: dateDigits.map(assetAt),
    monthPairs: monthPairs.map(assetAt),
    weekdays: weekdays.map(assetAt),
    stepDigits: stepDigits.map(assetAt),
    stepsDigits: stepsDigits.map(assetAt),
    mediumDigits: mediumDigits.map(assetAt),
    tempDigits: tempDigits.map(assetAt),
    weatherIcons: weatherIcons.map(assetAt),
    tempMinus: images[tempMinus],
    blankStep: images[blankStep],
    blankSteps: images[blankSteps],
    blankMedium: images[blankMedium],
    blankTemp: images[blankTemp],
    stepsArc: images[stepsArc],
    heartArc: images[heartArc],
  };
  const face454 = renderFace454(assets, SAMPLE);

  // Picture 0: the 250 x 250 watch-list thumbnail.
  const thumbCanvas = composeForOutput(face454, DEVICE.thumbnail[0], DEVICE.thumbnail[1], 'black');
  const thumbIm = imageFromCanvas(thumbCanvas, { flatten: THUMB_FLATTEN_TOLERANCE });
  images[0] = thumbIm;

  // Phone-side HWT previews, 960 x 960 and 390 x 390.
  const coverCanvas = composeForOutput(face454, DEVICE.cover[0], DEVICE.cover[1], 'black');
  const iconCanvas = composeForOutput(face454, DEVICE.iconSmall[0], DEVICE.iconSmall[1], 'black');
  const coverJpg = encodeJpeg(coverCanvas, 92);
  const iconJpg = encodeJpeg(iconCanvas, 92);

  // User-facing previews on a dark navy card.
  const preview960 = composeForOutput(face454, 960, 960, 'navy');
  const preview454 = composeForOutput(face454, 454, 454, 'navy');
  const preview960Png = encodePng(preview960);
  const preview454Png = encodePng(preview454);

  // ---- 5. Save, then write our own description.xml and checksum ----
  const faceWithImages = { ...face, layout, images };
  const saved = await HW.saveHwt(faceWithImages, DEVICE.faceTitle, {
    'preview/cover.jpg': new Uint8Array(coverJpg),
    'preview/icon_small.jpg': new Uint8Array(iconJpg),
  });
  const savedEntries = await HW.readZip(saved);
  const binData = savedEntries.find((e) => e.name === 'com.huawei.watchface').data;
  const xmlData = new TextEncoder().encode(descriptionXml());
  const hashData = new TextEncoder().encode(`${await HW.sha256(xmlData)},${await HW.sha256(binData)}`);
  const finalEntries = [
    { name: 'description.xml', data: xmlData },
    { name: 'com.huawei.watchface', data: binData },
    { name: 'preview/', data: new Uint8Array(0) },
    { name: 'preview/cover.jpg', data: new Uint8Array(coverJpg) },
    { name: 'preview/icon_small.jpg', data: new Uint8Array(iconJpg) },
    { name: 'hashCode', data: hashData },
  ];
  const hwtBytes = await HW.writeZip(finalEntries);
  const hwtPath = path.join(DIST, DEVICE.filename);
  fs.writeFileSync(hwtPath, hwtBytes);
  fs.writeFileSync(path.join(DIST, DEVICE.preview960Filename), preview960Png);
  fs.writeFileSync(path.join(DIST, DEVICE.preview454Filename), preview454Png);

  // ---- 6. Build metadata ----
  const parsed = HW.parseBin(new Uint8Array(binData));
  const elements = HW.readElements(parsed.layout, parsed.images, { ...DEVICE, code: DEVICE.screenCode, fonts: 'gt454' });
  const pictureSizes = parsed.images.map((im, i) => ({
    index: i + 1,
    name: String(i + 1).padStart(3, '0'),
    w: im.w, h: im.h, format: im.fmt === HW.ARGB8888 ? 'ARGB8888' : 'RGB565',
    packedBytes: HW.packedSize(im),
  }));
  const topPictures = pictureSizes.slice().sort((a, b2) => b2.packedBytes - a.packedBytes).slice(0, 8);
  const bodyBytes = parsed.preamble.length + pictureSizes.reduce((n, p) => n + p.packedBytes, 0);
  const meta = {
    project: 'Rem Crystal Reverie - Huawei Watch GT2 46mm watch face',
    builtAt: new Date().toISOString(),
    buildHost: { node: process.version, platform: process.platform, arch: process.arch },
    device: DEVICE,
    output: { hwt: `${DEVICE.filename}`, hwtBytes: hwtBytes.length, hwtSha256: sha256(hwtBytes) },
    inputs: {
      background: ARTWORK.source,
      backgroundBytes: fs.statSync(BG_PATH).size,
      backgroundSha256: sha256(fs.readFileSync(BG_PATH)),
      backgroundSize: [img.width, img.height],
      note: ARTWORK.note,
    },
    compression: {
      backgroundFlattenTolerance: BG_FLATTEN_TOLERANCE,
      thumbnailFlattenTolerance: THUMB_FLATTEN_TOLERANCE,
      backgroundPackedBytes: pictureSizes[1].packedBytes,
      totalPictureBytesIncludingTable: parsed.images.reduce((n, im) => n + HW.packedSize(im), 0),
      bodyBytes,
      largestPictures: topPictures,
      note: 'HW.flatten keeps edges and merges only nearly-equal horizontal runs; 8888 pictures are RLE-packed by the editor core.',
    },
    faceZoneCheck: {
      rect: LAYOUT.faceSafeZone,
      purpose: 'No panel, ring, text, particle or ornament is drawn over the central Rem art; only the lossless pre-compression overlay check and the background RLE flattening touch this area.',
      beforeCompression: zoneBefore,
      afterCompression: zoneAfter,
    },
    previewImages: {
      coverJpeg: parseJpegSize(coverJpg),
      iconSmallJpeg: parseJpegSize(iconJpg),
      previewPng: [960, 960],
      preview454Png: [454, 454],
    },
    sampleValuesForPreviewOnly: SAMPLE,
    layers,
    valueCodes: VALUE_CODES,
    tapApp: TAP_APP,
    elements: elements.map((e) => ({
      id: e.id, kind: e.kind, name: e.name, source: e.source, x: e.x, y: e.y, w: e.w, h: e.h,
      parent: e.parent, align: e.align, digits: e.digits, font: e.font, color: e.color,
      image: e.image, radius: e.radius, lineWidth: e.lineWidth, from: e.from, to: e.to,
    })),
    fonts: registered,
    weather: {
      implemented: true,
      live: true,
      temperatureValueCode: VALUE_CODES.temperature,
      weatherIconValueCode: VALUE_CODES.weather,
      iconCount: 11,
      note: 'Temperature (value 4) and weather icon (value 53) are live HWT layers in a data_type 21 container. They depend on the phone/Huawei Health syncing weather data to the watch; the old static 18°C/多云 text was removed. The ℃ mark is static.',
    },
  };
  // Store index map for documentation/tests.
  meta.pictureIndexMap = {
    thumbnail: 1, background: 2,
    timeDigits: timeDigits.map((i) => i + 1),
    dateDigits: dateDigits.map((i) => i + 1),
    monthPairs: monthPairs.map((i) => i + 1),
    weekdays: weekdays.map((i) => i + 1),
    stepDigits: stepDigits.map((i) => i + 1),
    stepsDigits: stepsDigits.map((i) => i + 1),
    mediumDigits: mediumDigits.map((i) => i + 1),
    tempDigits: tempDigits.map((i) => i + 1),
    tempMinus: tempMinus + 1,
    weatherIcons: weatherIcons.map((i) => i + 1),
    blankStep: blankStep + 1, blankSteps: blankSteps + 1, blankMedium: blankMedium + 1, blankTemp: blankTemp + 1,
    stepsArc: stepsArc + 1, heartArc: heartArc + 1,
    previews: [stepsPreview + 1, heartPreview + 1, batteryPreview + 1, weatherPreview + 1],
  };
  fs.writeFileSync(path.join(DOCS, 'build-metadata.json'), JSON.stringify(meta, null, 2) + '\n');

  console.log(`${TAG} wrote ${path.relative(ROOT, hwtPath)} (${hwtBytes.length} bytes, sha256 ${meta.output.hwtSha256})`);
  console.log(`${TAG} images=${images.length} body=${bodyBytes} bytes background=${pictureSizes[1].packedBytes} bytes thumbnail=${pictureSizes[0].packedBytes} bytes`);
  console.log(`${TAG} face-zone overlay diff before compression: max=${zoneBefore.maxChannelDiff} mean=${zoneBefore.meanMaxChannelDiff}; after flatten: max=${zoneAfter.maxChannelDiff} mean=${zoneAfter.meanMaxChannelDiff}`);
  console.log(`${TAG} elements=${elements.length}: ${elements.map((e) => e.name).join(', ')}`);
}

main().catch((err) => {
  console.error(`${TAG} FAILED:`, err && err.stack || err);
  process.exitCode = 1;
});
