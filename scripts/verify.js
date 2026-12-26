'use strict';

/**
 * Independent compatibility verifier for Rem_Crystal_Reverie_GT2_46mm.hwt.
 *
 * It checks the HWT as a ZIP (headers, CRCs, compression), decodes the Huawei
 * binary container and its RLE pictures without trusting the build script, and
 * uses the upstream editor's layout reader for Huawei's protobuf layout fields.
 * A physical-watch test is NOT possible in this environment and is reported as
 * such; a PASS here means structural/format compatibility only.
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { loadImage, createCanvas } = require('@napi-rs/canvas');
const HW = require('../vendor/huawei-watchface-editor/core.js');
const { DEVICE, LAYOUT, VALUE_CODES, TAP_APP } = require('../src/config');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const DOCS = path.join(ROOT, 'docs');
const HWT_PATH = path.join(DIST, DEVICE.filename);

const checks = [];
const record = (id, title, status, details) => {
  checks.push({ id, title, status, details });
  const label = status === 'PASS' ? 'PASS' : status === 'WARN' ? 'WARN' : 'FAIL';
  console.log(`[${label}] ${id}: ${title}${details ? ' — ' + (typeof details === 'string' ? details : JSON.stringify(details)) : ''}`);
};
const pass = (id, title, details) => record(id, title, 'PASS', details);
const warn = (id, title, details) => record(id, title, 'WARN', details);
const fail = (id, title, details) => record(id, title, 'FAIL', details);
const check = (condition, id, title, okDetails, failDetails) => {
  if (condition) pass(id, title, okDetails); else fail(id, title, failDetails ?? okDetails);
  return !!condition;
};
const strict = (condition, id, title, okDetails, failDetails) => {
  if (!condition) throw Object.assign(new Error(`${id}: ${title}${failDetails ? ' — ' + JSON.stringify(failDetails) : ''}`), { checkId: id });
  pass(id, title, okDetails);
};

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex').toUpperCase();
const SHA256_RE = /^[0-9A-F]{64}$/;

// ---------- tiny ZIP reader with CRC verification ----------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function readZipStrict(buf) {
  let eocd = buf.length - 22;
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054B50) eocd--;
  if (eocd < 0) throw new Error('ZIP end-of-central-directory record not found');
  const disk = buf.readUInt16LE(eocd + 4);
  const cdDisk = buf.readUInt16LE(eocd + 6);
  const countDisk = buf.readUInt16LE(eocd + 8);
  const count = buf.readUInt16LE(eocd + 10);
  const cdSize = buf.readUInt32LE(eocd + 12);
  const cdOffset = buf.readUInt32LE(eocd + 16);
  const commentLen = buf.readUInt16LE(eocd + 20);
  if (disk !== 0 || cdDisk !== 0 || countDisk !== count) throw new Error('multi-disk ZIP is not supported');
  if (cdOffset + cdSize !== eocd) throw new Error('central directory bounds do not meet EOCD');
  if (eocd + 22 + commentLen !== buf.length) throw new Error('unexpected trailing bytes or archive comment');
  const entries = [];
  const names = new Set();
  let p = cdOffset;
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014B50) throw new Error(`bad central directory signature at entry ${i}`);
    const flags = buf.readUInt16LE(p + 8);
    const method = buf.readUInt16LE(p + 10);
    const crc = buf.readUInt32LE(p + 16);
    const csize = buf.readUInt32LE(p + 20);
    const usize = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOffset = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString('utf8');
    if (flags & 1) throw new Error(`entry ${name} is encrypted`);
    if (flags & 0x08) throw new Error(`entry ${name} uses a data descriptor`);
    if (!name || name.startsWith('/') || name.includes('..') || name.includes('\\')) throw new Error(`unsafe ZIP entry name: ${name}`);
    if (names.has(name)) throw new Error(`duplicate ZIP entry: ${name}`);
    names.add(name);
    if (buf.readUInt32LE(localOffset) !== 0x04034B50) throw new Error(`bad local header for ${name}`);
    const lFlags = buf.readUInt16LE(localOffset + 6);
    const lMethod = buf.readUInt16LE(localOffset + 8);
    const lCrc = buf.readUInt32LE(localOffset + 14);
    const lCsize = buf.readUInt32LE(localOffset + 18);
    const lUsize = buf.readUInt32LE(localOffset + 22);
    const lNameLen = buf.readUInt16LE(localOffset + 26);
    const lExtraLen = buf.readUInt16LE(localOffset + 28);
    const lName = buf.subarray(localOffset + 30, localOffset + 30 + lNameLen).toString('utf8');
    if (lName !== name || lMethod !== method || lFlags !== flags || lCrc !== crc || lCsize !== csize || lUsize !== usize) {
      throw new Error(`local header disagrees with central directory for ${name}`);
    }
    const dataStart = localOffset + 30 + lNameLen + lExtraLen;
    if (dataStart + csize > buf.length) throw new Error(`entry ${name} runs past end of file`);
    const packed = buf.subarray(dataStart, dataStart + csize);
    let data;
    if (method === 0) data = Buffer.from(packed);
    else if (method === 8) data = zlib.inflateRawSync(packed);
    else throw new Error(`unsupported compression method ${method} for ${name}`);
    if (data.length !== usize) throw new Error(`size mismatch for ${name}: ${data.length} != ${usize}`);
    if (crc32(data) !== crc) throw new Error(`CRC mismatch for ${name}`);
    entries.push({ name, method, flags, crc, csize, usize, data, isDirectory: name.endsWith('/') && data.length === 0 });
    p += 46 + nameLen + extraLen + commentLen;
  }
  if (p !== cdOffset + cdSize) throw new Error('central directory length mismatch');
  return entries;
}

// ---------- Huawei binary / picture checks ----------
const PICTURE_FMT = { 0x8888: 'ARGB8888', 0xF565: 'RGB565' };
const RLE_MARKER = 0x23456789;

function decodePictures(bin) {
  const version = bin.readUInt16LE(0);
  const layoutLen = bin.readUInt16LE(2);
  const tableLen = bin.readUInt32LE(4);
  const dataLen = bin.readUInt32LE(8);
  const unknown = bin.readUInt32LE(12);
  if (version !== 2) throw new Error(`unexpected binary version ${version} (want 2)`);
  if (tableLen % 8 !== 0) throw new Error('picture table length is not a multiple of 8');
  if (16 + layoutLen + tableLen + dataLen !== bin.length) throw new Error('header lengths do not add up to file size');
  const layout = bin.subarray(16, 16 + layoutLen);
  const table = bin.subarray(16 + layoutLen, 16 + layoutLen + tableLen);
  const data = bin.subarray(16 + layoutLen + tableLen);
  const count = tableLen / 8;
  if (count < 2) throw new Error('fewer than two pictures');
  const preamble = data.subarray(0, 8);
  // Two preamble families are seen in real GT2-family faces. The 55-family is
  // what huawei-watchface-editor's newFace/buildBin emits (and what our build uses).
  const PREAMBLES = {
    '5555555501000001': 'editor-55-family',
    '2e2e2e2e01000001': 'simpleitalic-2e-family',
  };
  const preambleVariant = PREAMBLES[preamble.toString('hex')];
  if (!preambleVariant) throw new Error(`unexpected 8-byte picture preamble: ${preamble.toString('hex')}`);
  const images = [];
  let previousEnd = 8;
  for (let i = 0; i < count; i++) {
    const off = table.readUInt32LE(i * 8);
    const size = table.readUInt32LE(i * 8 + 4);
    if (off !== previousEnd) throw new Error(`picture ${i + 1} offset ${off} is not contiguous (expected ${previousEnd})`);
    if (size < 8 || off + size > data.length) throw new Error(`picture ${i + 1} size/offset out of range`);
    previousEnd = off + size;
    const blob = data.subarray(off, off + size);
    if (blob.readUInt16LE(0) !== 0x2345) throw new Error(`picture ${i + 1} has bad magic`);
    const fmt = blob.readUInt16LE(2);
    const w = blob.readUInt16LE(4);
    const h = blob.readUInt16LE(6);
    if (!PICTURE_FMT[fmt]) throw new Error(`picture ${i + 1} has unsupported format 0x${fmt.toString(16)}`);
    if (!w || !h || w > 1024 || h > 1024) throw new Error(`picture ${i + 1} has invalid size ${w}x${h}`);
    const bpp = fmt === 0x8888 ? 4 : 2;
    const expectedWords = Math.ceil((w * h * bpp) / 4);
    const body = blob.subarray(8);
    if (body.length % 4 !== 0) throw new Error(`picture ${i + 1} RLE stream is not word aligned`);
    const raw = Buffer.alloc(expectedWords * 4);
    let wordOut = 0;
    let p2 = 0;
    const bodyWords = body.length / 4;
    while (p2 < bodyWords) {
      const word = body.readUInt32LE(p2 * 4);
      if (word === RLE_MARKER) {
        if (p2 + 2 >= bodyWords) throw new Error(`picture ${i + 1} truncated RLE run`);
        const value = body.readUInt32LE((p2 + 1) * 4);
        const repeat = body.readUInt32LE((p2 + 2) * 4);
        if (repeat === 0) throw new Error(`picture ${i + 1} has zero-length RLE run`);
        if (wordOut + repeat > expectedWords) throw new Error(`picture ${i + 1} RLE output overflows picture`);
        for (let k = 0; k < repeat; k++) raw.writeUInt32LE(value, (wordOut++) * 4);
        p2 += 3;
      } else {
        if (wordOut >= expectedWords) throw new Error(`picture ${i + 1} RLE output overflows picture`);
        raw.writeUInt32LE(word, (wordOut++) * 4);
        p2++;
      }
    }
    if (wordOut !== expectedWords) throw new Error(`picture ${i + 1} RLE output is ${wordOut} words, expected ${expectedWords}`);
    images.push({
      index0: i, name: String(i + 1).padStart(3, '0'), fmt, format: PICTURE_FMT[fmt], w, h, raw, encodedBytes: size,
      opaqueFraction: fmt === 0x8888 ? countAlpha(raw, w * h) : 1,
    });
  }
  if (previousEnd !== data.length) throw new Error('unused bytes after last picture');
  return { version, layoutLen, tableLen, dataLen, unknown, layout, data, preamble, preambleVariant, images, largestImage: Math.max(...images.map((x) => x.encodedBytes)) };
}

function countAlpha(raw, n) {
  let opaque = 0;
  for (let i = 0; i < n; i++) if (raw[i * 4 + 3] === 255) opaque++;
  return +(opaque / n).toFixed(4);
}

function parseJpegSize(buf) {
  if (buf[0] !== 0xFF || buf[1] !== 0xD8) throw new Error('not a JPEG');
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xFF) { i++; continue; }
    const marker = buf[i + 1];
    if (marker === 0xD8 || marker === 0xD9 || (marker >= 0xD0 && marker <= 0xD7)) { i += 2; continue; }
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xC0 && marker <= 0xC3) return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    i += 2 + len;
  }
  throw new Error('JPEG size marker not found');
}

async function imageStats(buf, label) {
  const img = await loadImage(buf);
  const c = createCanvas(img.width, img.height);
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, img.width, img.height).data;
  let sum = 0, sum2 = 0, bright = 0;
  const colors = new Set();
  const n = img.width * img.height;
  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    sum += lum; sum2 += lum * lum;
    if (lum > 150) bright++;
    if (colors.size < 5000) colors.add((d[i] >> 3) << 10 | (d[i + 1] >> 3) << 5 | (d[i + 2] >> 3));
  }
  const mean = sum / n;
  const std = Math.sqrt(Math.max(0, sum2 / n - mean * mean));
  return { width: img.width, height: img.height, meanLuminance: +mean.toFixed(2), luminanceStdDev: +std.toFixed(2), brightFraction: +(bright / n).toFixed(3), sampledColors: colors.size, label };
}

// Collect every three-digit picture reference in the layout (same convention as Huawei).
function rawPictureRefs(layout) {
  const found = [];
  (function scan(buf) {
    let list;
    try { list = HW.fields(buf); } catch { return; }
    for (const x of list) {
      if (x.w === 2) {
        if (x.data.length === 3 && x.data.every((c) => c >= 48 && c <= 57)) found.push(Number(Buffer.from(x.data).toString()) - 1);
        else scan(x.data);
      }
    }
  })(layout);
  return found;
}

function inspectWidgets(layout) {
  const groups = HW.fields(layout).filter((x) => x.f === 1).map((x) => x.data);
  const result = [];
  for (let gi = 0; gi < groups.length; gi++) {
    const g = groups[gi];
    const containers = HW.fields(g).filter((x) => x.f === 8);
    for (let ci = 0; ci < containers.length; ci++) {
      const c = containers[ci];
      const d = c.data;
      const index = HW.fields(d).find((x) => x.f === 1)?.val;
      const taps = HW.fields(d).filter((x) => x.f === 8).map((x) => x.val);
      const previewRef = HW.fields(d).filter((x) => x.f === 7 && x.w === 2).map((x) => Number(Buffer.from(x.data).toString()) - 1);
      const childLayers = HW.fields(d).filter((x) => x.f === 6).length;
      const rectBuf = HW.fields(d).find((x) => x.f === 5 && x.w === 2)?.data;
      const rf = rectBuf ? HW.fields(rectBuf) : [];
      const rv = (num) => rf.find((x) => x.f === num)?.val ?? null;
      const rect = rectBuf ? { x: rv(1), y: rv(2), w: rv(3), h: rv(4) } : null;
      result.push({ parentId: `g${gi}.c${ci}`, index, tapApp: taps[0] ?? null, preview: previewRef[0] ?? null, childLayers, rect });
    }
  }
  return result;
}

function nodeAt(buf, p) {
  for (const [f, nth] of p) {
    const match = HW.fields(buf).filter((x) => x.f === f)[nth];
    if (!match) return null;
    buf = match.data;
  }
  return buf;
}

function numberRawInfo(layout, el) {
  const layer = nodeAt(layout, el.path);
  if (!layer) return null;
  const body = HW.fields(layer).find((x) => x.w === 2 && x.f >= 3)?.data;
  if (!body) return null;
  const defaults = HW.fields(body)
    .filter((x) => x.f === 2 && x.w === 2 && x.data.length === 3 && x.data.every((c) => c >= 48 && c <= 57))
    .map((x) => Number(Buffer.from(x.data).toString()) - 1);
  const signField = HW.fields(body).find((x) => x.f === 6 && x.w === 2 && x.data.length === 3 && x.data.every((c) => c >= 48 && c <= 57));
  const sign = signField ? Number(Buffer.from(signField.data).toString()) - 1 : null;
  return { defaults, sign };
}

function pixelStats(im) {
  const n = im.w * im.h;
  let sum = 0, sum2 = 0, opaque = 0;
  const raw = im.raw;
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const r = raw[o + 2], g = raw[o + 1], b = raw[o];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    sum += lum; sum2 += lum * lum;
    if (raw[o + 3] === 255) opaque++;
  }
  const mean = sum / n;
  return {
    meanLuminance: +mean.toFixed(2),
    luminanceStdDev: +Math.sqrt(Math.max(0, sum2 / n - mean * mean)).toFixed(2),
    opaqueFraction: +(opaque / n).toFixed(4),
  };
}

function validateXml(xml) {
  const cleaned = xml.replace(/<\?[\s\S]*?\?>/g, '').replace(/<!--[\s\S]*?-->/g, '');
  const stack = [];
  let count = 0;
  for (const m of cleaned.matchAll(/<(\/?)([\w-]+)((?:\s+[\w-]+="[^"]*")*)\s*(\/?)>/g)) {
    if (m[1]) {
      const top = stack.pop();
      if (top !== m[2]) return { ok: false, error: `mismatched </${m[2]}> (open: ${top ?? 'none'})` };
    } else {
      count++;
      if (!m[4]) stack.push(m[2]);
    }
  }
  if (stack.length) return { ok: false, error: `unclosed <${stack[stack.length - 1]}>` };
  return { ok: true, tags: count };
}

async function main() {
console.log('=== Rem Crystal Reverie — independent HWT verification ===');
  let hwtBuf;
  try {
    hwtBuf = fs.readFileSync(HWT_PATH);
  } catch (e) {
    fail('file.exists', 'HWT file exists', `cannot read ${HWT_PATH}: ${e.message}`);
    writeSummary();
    process.exitCode = 1;
    return;
  }
  const hwtBytes = Buffer.from(hwtBuf);
  pass('file.exists', 'HWT file exists', { path: path.relative(ROOT, HWT_PATH), bytes: hwtBytes.length, sha256: sha256(hwtBytes) });
  strict(hwtBytes.length > 20000, 'file.not_renamed_image', 'HWT is a real archive, not an image renamed to .hwt', { bytes: hwtBytes.length });

  // 1. ZIP structure
  let entries, zipError = null;
  try { entries = readZipStrict(hwtBytes); } catch (e) { zipError = e; }
  if (!check(!zipError, 'zip.valid', 'ZIP archive is valid with correct CRCs and compression', `${entries?.length ?? 0} entries verified`, zipError?.message)) {
    writeSummary(); process.exitCode = 1; return;
  }
  const entryMap = new Map(entries.map((e) => [e.name, e]));
  const requiredEntries = ['description.xml', 'com.huawei.watchface', 'preview/cover.jpg', 'preview/icon_small.jpg', 'hashCode'];
  check(requiredEntries.every((n) => entryMap.has(n)), 'zip.required_entries', 'All required HWT entries are present', { present: [...entryMap.keys()] }, { missing: requiredEntries.filter((n) => !entryMap.has(n)) });
  pass('zip.entry_list', 'ZIP entry inventory', entries.map((e) => ({ name: e.name, bytes: e.usize, compressedBytes: e.csize, method: e.method === 8 ? 'deflate' : 'stored' })));

  const xmlBuf = entryMap.get('description.xml').data;
  const binBuf = entryMap.get('com.huawei.watchface').data;
  const coverBuf = entryMap.get('preview/cover.jpg').data;
  const iconBuf = entryMap.get('preview/icon_small.jpg').data;
  const hashBuf = entryMap.get('hashCode').data;

  // 2. description.xml
  const xml = xmlBuf.toString('utf8');
  const xmlCheck = validateXml(xml);
  check(xml.startsWith('<?xml') && xmlCheck.ok && /<HwTheme>[\s\S]*<\/HwTheme>/.test(xml), 'desc.xml_wellformed', 'description.xml is well-formed and has the HwTheme root', { tags: xmlCheck.tags }, xmlCheck.error || 'missing XML declaration or HwTheme root');
  const grab = (tag) => (new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(xml) || [])[1] ?? null;
  const meta = { title: grab('title'), titleCn: grab('title-cn'), author: grab('author'), designer: grab('designer'), screen: grab('screen'), version: grab('version'), font: grab('font') };
  pass('desc.metadata', 'description.xml metadata', meta);
  check(meta.screen === 'HWHD02', 'desc.screen_hwhd02', 'Screen code is HWHD02 (Watch GT2 46mm / 454x454)', { screen: meta.screen }, { screen: meta.screen, expected: 'HWHD02', note: 'HWHD01 = GT2 42mm 390x390 must not be used' });
  check(meta.version === DEVICE.firmwareFaceVersion, 'desc.version', 'Face version matches the GT2 46mm / editor template (2.5.1)', { version: meta.version, expected: DEVICE.firmwareFaceVersion }, { version: meta.version, expected: DEVICE.firmwareFaceVersion });
  check(meta.title === DEVICE.faceTitle, 'desc.title', 'Title matches the project', { title: meta.title }, { title: meta.title });

  // 3. Huawei binary container
  let parsed, binError = null;
  try { parsed = decodePictures(binBuf); } catch (e) { binError = e; }
  if (!check(!binError, 'bin.container', 'Huawei binary header, FAT and pictures decode cleanly', binError ? null : { version: parsed.version, layoutBytes: parsed.layoutLen, pictures: parsed.images.length, tableBytes: parsed.tableLen, dataBytes: parsed.dataLen, largestPictureBytes: parsed.largestImage, preamble: Buffer.from(parsed.preamble).toString('hex'), preambleVariant: parsed.preambleVariant }, binError?.message)) {
    writeSummary(); process.exitCode = 1; return;
  }
  check(parsed.unknown === 0, 'bin.header_reserved', 'Reserved header word is zero', { value: parsed.unknown });
  const bgIm = parsed.images[1];
  const thumbIm = parsed.images[0];
  check(bgIm.w === 454 && bgIm.h === 454, 'bin.background_454', 'Full-screen background picture is exactly 454 x 454', { picture: bgIm.name, width: bgIm.w, height: bgIm.h, format: bgIm.format, opaqueFraction: bgIm.opaqueFraction }, { width: bgIm.w, height: bgIm.h });
  const thumbStats = pixelStats(thumbIm);
  check(thumbIm.w === 250 && thumbIm.h === 250 && thumbStats.luminanceStdDev > 8, 'bin.thumbnail_250', 'Watch-list thumbnail picture is a non-blank 250 x 250 image', { picture: thumbIm.name, width: thumbIm.w, height: thumbIm.h, format: thumbIm.format, ...thumbStats });
  check(bgIm.format === 'ARGB8888' && bgIm.opaqueFraction === 1, 'bin.background_argb_opaque', 'Background is opaque ARGB8888 (BGRA), as expected for this editor-built GT2 face', { format: bgIm.format, opaqueFraction: bgIm.opaqueFraction }, { format: bgIm.format, opaqueFraction: bgIm.opaqueFraction });
  check(parsed.images.every((im) => im.fmt === 0x8888), 'bin.all_argb8888', 'All pictures are stored as ARGB8888 (0x8888), the round-screen format', { count: parsed.images.length });

  // 4. Layout semantics via the upstream reference reader
  const screen = { ...DEVICE, code: DEVICE.screenCode, fonts: 'gt454' };
  let elements, elsError = null;
  try { elements = HW.readElements(parsed.layout, parsed.images, screen); } catch (e) { elsError = e; }
  if (!check(!elsError, 'layout.readable', 'Layout parses with the upstream Huawei layout reader', elsError ? null : { elements: elements.length }, elsError?.message)) {
    writeSummary(); process.exitCode = 1; return;
  }
  check(!elements.some((e) => e.kind === 'other'), 'layout.all_known', 'Every layer is a known Huawei draw type', { kinds: [...new Set(elements.map((e) => e.kind))] });
  check(!elements.some((e) => e.kind === 'text'), 'layout.no_text_dependency', 'No built-in-font text layer is required (all values use picture resources)', null);

  const imageEls = elements.filter((e) => e.kind === 'image');
  const bgEl = imageEls[0];
  check(imageEls.length === 1 && bgEl && bgEl.x === 0 && bgEl.y === 0 && bgEl.w === 454 && bgEl.h === 454 && bgEl.image === 1,
    'layout.background_reference', 'The single background layer references the 454x454 picture at (0,0)', bgEl ? { image: bgEl.image + 1, x: bgEl.x, y: bgEl.y, w: bgEl.w, h: bgEl.h, imageLayerCount: imageEls.length } : null);

  const layersOnly = elements.filter((e) => e.kind !== 'widget');
  check(layersOnly.length <= 25, 'layout.layer_limit', 'Layer count is within Huawei\'s ~25 layer guidance', { nonWidgetLayers: layersOnly.length, widgets: elements.length - layersOnly.length });

  // Value-bearing elements
  const digitEls = elements.filter((e) => e.kind === 'digit');
  const numberEls = elements.filter((e) => e.kind === 'number');
  const arcEls = elements.filter((e) => e.kind === 'arc');
  const bySource = new Map();
  for (const e of [...digitEls, ...numberEls, ...arcEls]) {
    if (!bySource.has(e.source)) bySource.set(e.source, []);
    bySource.get(e.source).push(e);
  }
  const expectedSources = Object.values(VALUE_CODES);
  const allowedKinds = new Set(['image', 'digit', 'number', 'arc']);
  const unexpectedLayer = layersOnly.find((e) => !allowedKinds.has(e.kind));
  const duplicateSources = expectedSources.filter((s) => (bySource.get(s) || []).length !== 1);
  check(expectedSources.every((s) => bySource.has(s)) && [...bySource.keys()].every((s) => expectedSources.includes(s)) &&
    duplicateSources.length === 0 && !unexpectedLayer,
    'layout.value_codes', `All ${expectedSources.length} dynamic value codes are present exactly once; no text/bar/hand or static pseudo-data layer exists`,
    { expectedSources, actualSources: [...bySource.keys()].sort((a, b) => a - b), duplicateSources, unexpectedLayer: unexpectedLayer?.name ?? null });

  // Time
  const timeSpec = [
    [VALUE_CODES.hourTens, 3, LAYOUT.time.hourTens.x], [VALUE_CODES.hourOnes, 10, LAYOUT.time.hourOnes.x],
    [VALUE_CODES.minuteTens, 6, LAYOUT.time.minuteTens.x], [VALUE_CODES.minuteOnes, 10, LAYOUT.time.minuteOnes.x],
  ];
  let timeOk = true;
  const timeDetails = [];
  for (const [src, count, x] of timeSpec) {
    const e = (bySource.get(src) || [])[0];
    const ok = !!e && e.kind === 'digit' && e.digits.length === count && e.x === x && e.y === LAYOUT.time.y && e.w === LAYOUT.time.cellW && e.h === LAYOUT.time.h && e.digits.every((d) => d < parsed.images.length);
    if (!ok) timeOk = false;
    timeDetails.push({ source: src, count: e?.digits?.length, x: e?.x, y: e?.y, w: e?.w, h: e?.h, ok });
  }
  const hTens = (bySource.get(VALUE_CODES.hourTens) || [])[0];
  const hOnes = (bySource.get(VALUE_CODES.hourOnes) || [])[0];
  const mTens = (bySource.get(VALUE_CODES.minuteTens) || [])[0];
  const mOnes = (bySource.get(VALUE_CODES.minuteOnes) || [])[0];
  const timeSetsOk = !!(hTens && hOnes && mTens && mOnes &&
    JSON.stringify(hTens.digits) === JSON.stringify(hOnes.digits.slice(0, 3)) &&
    JSON.stringify(mTens.digits) === JSON.stringify(mOnes.digits.slice(0, 6)) &&
    JSON.stringify(mOnes.digits) === JSON.stringify(hOnes.digits));
  check(timeOk && timeSetsOk, 'layout.time_digits', 'HH:MM uses four live digit layers (59/60/61/62) sharing the correct 0-9 picture set', { layers: timeDetails, sharedDigitSet: timeSetsOk });

  // Date + weekday
  const dateSpec = [
    [VALUE_CODES.month, 13, LAYOUT.date.month.x, LAYOUT.date.month.w], [VALUE_CODES.dayTens, 4, LAYOUT.date.dayTens.x, LAYOUT.date.dayTens.w],
    [VALUE_CODES.dayOnes, 10, LAYOUT.date.dayOnes.x, LAYOUT.date.dayOnes.w], [VALUE_CODES.weekday, 8, LAYOUT.date.weekday.x, LAYOUT.date.weekday.w],
  ];
  let dateOk = true;
  const dateDetails = [];
  for (const [src, count, x, w] of dateSpec) {
    const e = (bySource.get(src) || [])[0];
    const ok = !!e && e.kind === 'digit' && e.digits.length === count && e.x === x && e.y === LAYOUT.date.y && e.w === w && e.h === LAYOUT.date.h && e.digits.every((d) => d < parsed.images.length);
    if (!ok) dateOk = false;
    dateDetails.push({ source: src, count: e?.digits?.length, x: e?.x, y: e?.y, w: e?.w, h: e?.h, ok });
  }
  const dTens = (bySource.get(VALUE_CODES.dayTens) || [])[0];
  const dOnes = (bySource.get(VALUE_CODES.dayOnes) || [])[0];
  const dateSetsOk = !!(dTens && dOnes && JSON.stringify(dTens.digits) === JSON.stringify(dOnes.digits.slice(0, 4)));
  check(dateOk && dateSetsOk, 'layout.date_weekday', 'Date (month 51 with 13 images, day 70/71) and weekday (52 with 8 images) use live picture layers', { layers: dateDetails, sharedDayDigitSet: dateSetsOk, indexNote: 'Month 51: index 1..12 = Jan..Dec (slot 0 unused). Weekday 52: index 1..7 = Mon..Sun (slot 0 unused). Matches real GT2-family faces.' });

  // Widgets: steps, heart, battery
  const widgetsRaw = inspectWidgets(parsed.layout);
  const findNumber = (src) => numberEls.find((e) => e.source === src);
  const findArc = (src) => arcEls.find((e) => e.source === src);
  const stepsNum = findNumber(VALUE_CODES.steps), heartNum = findNumber(VALUE_CODES.heartRate), battNum = findNumber(VALUE_CODES.battery), tempNum = findNumber(VALUE_CODES.temperature);
  const stepsArc = findArc(VALUE_CODES.stepsProgress), heartArc = findArc(VALUE_CODES.heartRateProgress);
  const numberChecks = [
    ['steps', stepsNum, LAYOUT.steps.number, 5, { x: LAYOUT.steps.cx, y: LAYOUT.steps.cy, yTol: 8 }, 1, false],
    ['heart', heartNum, LAYOUT.heart.number, 3, { x: LAYOUT.heart.cx, y: LAYOUT.heart.cy, yTol: 8 }, 1, false],
    ['battery', battNum, LAYOUT.battery.number, 3, { x: LAYOUT.battery.number.x + LAYOUT.battery.number.w / 2, y: LAYOUT.battery.number.y + LAYOUT.battery.number.h / 2, yTol: 0.5 }, 1, false],
    ['temperature', tempNum, LAYOUT.weather.temp, 2, { x: LAYOUT.weather.temp.x + LAYOUT.weather.temp.w / 2, y: LAYOUT.weather.temp.y + LAYOUT.weather.temp.h / 2, yTol: 0.5 }, 2, true],
  ];
  let numOk = true;
  const numDetails = [];
  for (const [name, el, box, places, visualCenter, expectedAlign, requireSign] of numberChecks) {
    const cell = box.cellW;
    const raw = el ? numberRawInfo(parsed.layout, el) : null;
    const defaultsOk = !!raw && raw.defaults.length === 2 && raw.defaults.every((d) => d >= 0 && d < parsed.images.length && parsed.images[d].raw.every((b) => b === 0));
    const allDigitsOk = !!el && el.digits.length === 10 && el.digits.every((d) => d >= 0 && d < parsed.images.length && parsed.images[d].w === cell && parsed.images[d].h === box.h);
    const centerOk = !!el && Math.abs((el.x + el.w / 2) - visualCenter.x) <= 1 && Math.abs((el.y + el.h / 2) - visualCenter.y) <= visualCenter.yTol;
    const signOk = !requireSign || (!!raw && raw.sign !== null && raw.sign >= 0 && raw.sign < parsed.images.length && parsed.images[raw.sign].h <= box.h);
    const ok = !!el && el.kind === 'number' && el.parent && allDigitsOk && defaultsOk && centerOk && signOk && el.align === expectedAlign && el.x === box.x && el.y === box.y &&
      el.w === places * cell && el.h === box.h;
    if (!ok) numOk = false;
    numDetails.push({ name, source: el?.source, x: el?.x, y: el?.y, w: el?.w, h: el?.h, places, digitWidth: cell, align: el?.align, parent: el?.parent, allDigitsOk, defaultsTransparent: defaultsOk, centerOk, signOk, ok });
  }
  check(numOk, 'layout.data_numbers', 'Steps (0), heart rate (2), battery (9) and temperature (4) are live picture-numbers with complete 0-9 sets, transparent defaults and expected alignment (temperature has a minus picture)', numDetails);

  let arcOk = true;
  const arcDetails = [];
  for (const [name, el, spec] of [['steps', stepsArc, LAYOUT.steps], ['heart', heartArc, LAYOUT.heart]]) {
    const ok = !!el && el.kind === 'arc' && el.parent && el.source === (name === 'steps' ? VALUE_CODES.stepsProgress : VALUE_CODES.heartRateProgress) &&
      el.x === spec.widget.x && el.y === spec.widget.y && el.w === spec.widget.w && el.h === spec.widget.h && el.centre.x === spec.widget.w / 2 && el.centre.y === spec.widget.h / 2 &&
      el.radius === spec.radius && el.lineWidth === spec.lineWidth && el.from === 0 && el.to === 360 && el.image < parsed.images.length &&
      parsed.images[el.image].w === spec.widget.w && parsed.images[el.image].h === spec.widget.h &&
      el.parent === (name === 'steps' ? stepsNum?.parent : heartNum?.parent);
    if (!ok) arcOk = false;
    arcDetails.push({ name, source: el?.source, x: el?.x, y: el?.y, radius: el?.radius, lineWidth: el?.lineWidth, from: el?.from, to: el?.to, centre: el?.centre, parent: el?.parent, ok });
  }
  check(arcOk, 'layout.progress_arcs', 'Steps (161) and heart-rate (157) arcs use image-local center_point ((w/2,h/2)), matching real Huawei Arc_Res encoding', arcDetails);

  const tapMapOk = widgetsRaw.length === 4 && widgetsRaw.every((w) => {
    const kids = elements.filter((e) => e.parent === w.parentId);
    const srcs = kids.map((e) => e.source);
    let expected = false;
    if (w.tapApp === TAP_APP.steps) expected = srcs.includes(VALUE_CODES.steps) && srcs.includes(VALUE_CODES.stepsProgress);
    else if (w.tapApp === TAP_APP.heart) expected = srcs.includes(VALUE_CODES.heartRate) && srcs.includes(VALUE_CODES.heartRateProgress);
    else if (w.tapApp === TAP_APP.battery) expected = srcs.includes(VALUE_CODES.battery);
    else if (w.tapApp === TAP_APP.weather) expected = srcs.includes(VALUE_CODES.weather) && srcs.includes(VALUE_CODES.temperature);
    const pv = w.preview != null ? parsed.images[w.preview] : null;
    const previewOk = !!pv && !!w.rect && pv.w === w.rect.w && pv.h === w.rect.h && pv.raw.every((b) => b === 0);
    return expected && previewOk;
  });
  check(tapMapOk, 'layout.widget_taps', 'Four data widgets carry the matching Huawei data types (10 steps, 11 heart, 17 battery, 21 weather) and transparent preview pictures', widgetsRaw.map((w) => ({ ...w, childSources: elements.filter((e) => e.parent === w.parentId).map((e) => e.source) })));
  check(numberEls.concat(arcEls).every((e) => elements.some((w) => w.kind === 'widget' && w.id === e.parent)),
    'layout.widget_parents', 'Every data layer belongs to a widget container', { widgets: widgetsRaw.length });

  // Picture references: collect them structurally from the parsed layers instead
  // of relying only on a three-digit-string scan.
  const usedPictures = new Set();
  for (const e of elements) {
    if (e.kind === 'image' || e.kind === 'arc') usedPictures.add(e.image);
    if (e.kind === 'digit' || e.kind === 'number') for (const d of e.digits) usedPictures.add(d);
    if (e.kind === 'number') {
      const info = numberRawInfo(parsed.layout, e);
      for (const d of info?.defaults || []) usedPictures.add(d);
      if (info?.sign != null) usedPictures.add(info.sign);
    }
  }
  for (const w of widgetsRaw) if (w.preview != null) usedPictures.add(w.preview);
  const refs = [...usedPictures].filter((i) => Number.isInteger(i)).sort((a, b) => a - b);
  const heuristicRefs = [...new Set(rawPictureRefs(parsed.layout))].sort((a, b) => a - b);
  const missingRefs = refs.filter((i) => i < 0 || i >= parsed.images.length);
  check(missingRefs.length === 0 && JSON.stringify(refs) === JSON.stringify(heuristicRefs), 'layout.image_refs_valid', 'Every structurally referenced picture exists in the table and matches the layout name scan', { referencedPictures: refs.length, missing: missingRefs, matchesNameScan: JSON.stringify(refs) === JSON.stringify(heuristicRefs) });
  check(refs.length === parsed.images.length - 1 && !refs.includes(0), 'layout.all_assets_used', 'All non-thumbnail pictures are referenced; thumbnail 001 is reserved for the watch list', { totalPictures: parsed.images.length, referenced: refs.length, unreferenced: parsed.images.map((x) => x.index0).filter((i) => !refs.includes(i)) });

  // 5. Size budgets
  const totalPictures = parsed.images.reduce((n, im) => n + im.encodedBytes, 0) + parsed.images.length * 8;
  check(parsed.dataLen <= 690 * 1024, 'size.body_budget', 'Encoded picture data is below the conservative GT2 690 KiB body budget', { bodyBytes: parsed.dataLen, limitBytes: 690 * 1024, marginBytes: 690 * 1024 - parsed.dataLen }, { bodyBytes: parsed.dataLen, limitBytes: 690 * 1024 });
  check(parsed.largestImage <= 686 * 1024, 'size.largest_image', 'Largest single picture is below the ~686 KiB single-image safety limit', { largestPicture: parsed.images.reduce((a, b) => (a.encodedBytes > b.encodedBytes ? a : b)).name, bytes: parsed.largestImage, limitBytes: 686 * 1024 });
  check(hwtBytes.length <= 800 * 1024, 'size.file_budget', 'HWT file is below 800 KiB', { bytes: hwtBytes.length }, { bytes: hwtBytes.length });

  // 6. Checksums / preview assets
  const expectedHash = `${sha256(xmlBuf)},${sha256(binBuf)}`;
  check(hashBuf.toString('utf8').trim() === expectedHash, 'hash.entry', 'hashCode matches uppercase SHA-256 of description.xml and com.huawei.watchface', { hashCode: hashBuf.toString('utf8').trim() });

  let coverSize, iconSize, coverErr = null;
  try { coverSize = parseJpegSize(coverBuf); iconSize = parseJpegSize(iconBuf); } catch (e) { coverErr = e; }
  check(!coverErr && coverSize.width === 960 && coverSize.height === 960, 'preview.cover', 'preview/cover.jpg is a valid 960x960 JPEG', coverErr ? null : coverSize, coverErr?.message);
  check(!coverErr && iconSize.width === 390 && iconSize.height === 390, 'preview.icon', 'preview/icon_small.jpg is a valid 390x390 JPEG', coverErr ? null : iconSize, coverErr?.message);
  const coverStats = await imageStats(coverBuf, 'cover');
  const iconStats = await imageStats(iconBuf, 'icon');
  check(coverStats.luminanceStdDev > 8 && coverStats.sampledColors > 8, 'preview.cover_content', 'Embedded cover is a real rendered face, not blank', coverStats);
  check(iconStats.luminanceStdDev > 8 && iconStats.sampledColors > 8, 'preview.icon_content', 'Embedded icon is a real rendered face, not blank', iconStats);

  // Preview PNGs in dist
  const preview960Path = path.join(DIST, DEVICE.preview960Filename), preview454Path = path.join(DIST, DEVICE.preview454Filename);
  for (const [id, file, w, h] of [['preview_960', preview960Path, 960, 960], ['preview_454', preview454Path, 454, 454]]) {
    if (!fs.existsSync(file)) { fail(id, `${path.basename(file)} exists`, 'missing'); continue; }
    const buf = fs.readFileSync(file);
    const isPng = buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]));
    const st = isPng ? await imageStats(buf, path.basename(file)) : null;
    check(isPng && st.width === w && st.height === h && st.luminanceStdDev > 10 && st.sampledColors > 30, id, `${path.basename(file)} is a valid ${w}x${h} rendered PNG`, st);
  }

  // 7. Explicitly report untestable items
  warn('hardware.not_tested', 'Physical Huawei Watch GT2 46mm installation/display/data test NOT performed', {
    reason: 'No Android phone, Huawei Health/Gadgetbridge and physical GT2 46mm were available in this build environment.',
    evidenceAvailable: 'ZIP/binary/RLE/layout/picture/preview checks only; true firmware acceptance and live sensor updates must be confirmed on hardware.',
  });
  warn('feature.weather', 'Weather layers use live value codes 4/53, but data depends on phone weather sync and is not device-verified', {
    reason: 'Temperature (value 4) and weather icon (value 53, 11 images) are live HWT layers in a data_type 21 container. They depend on the phone/Huawei Health syncing weather data to the watch. No weather-text value code is known, so the bottom weather condition text (default 多云) is static background text; the battery icon above the live percentage is also a static background icon.',
    affectedRegion: 'bottom-left circle (top->bottom): live weather icon (53), live temperature (4) + static ℃, static weather text 多云; bottom-right circle: static battery icon + live battery percentage (9) + static %.',
  });

  writeSummary();
}

function writeSummary() {
  const summary = {
    passed: checks.filter((c) => c.status === 'PASS').length,
    warnings: checks.filter((c) => c.status === 'WARN').length,
    failed: checks.filter((c) => c.status === 'FAIL').length,
    hardwareValidated: false,
    result: checks.some((c) => c.status === 'FAIL') ? 'FAIL' : (checks.some((c) => c.status === 'WARN') ? 'PASS_WITH_WARNINGS_FORMAT_ONLY' : 'PASS_FORMAT_ONLY'),
  };
  let hwt = null;
  try {
    const buf = fs.readFileSync(HWT_PATH);
    hwt = { path: `dist/${DEVICE.filename}`, bytes: buf.length, sha256: sha256(buf) };
  } catch { /* handled above */ }
  const report = {
    reportVersion: 1,
    generatedAt: new Date().toISOString(),
    project: 'Rem Crystal Reverie — Huawei Watch GT2 46mm watch face',
    device: DEVICE,
    artifact: hwt,
    summary,
    checks,
    limitsAndCaveats: [
      'No physical GT2 46mm or Android phone test was possible; format-level checks passed but real-device acceptance is unverified.',
      'GT2 42mm (HWHD01, 390x390) is a different device and must not use this file.',
      'GT2e/GT2 Pro compatibility is likely by screen code but not separately tested here.',
      'Temperature (value 4) and weather icon (value 53, 11 pictures) are live HWT layers in a data_type 21 container, but their values depend on the phone/Huawei Health syncing weather data to the watch and are not verified on a physical GT2 46mm. No weather-text value code is known, so the condition text 多云 is static background text; the battery icon is also static background art while the battery percentage is live (value 9).',
      'Reference editor README states 454x454 faces match Theme Studio output but were never tried on a device; this project inherits that limitation.',
      'Month (51) and weekday (52) now use the real GT2-family indexing verified in external samples: 13 month images (index 1..12) and 8 weekday images (index 1..7 = Mon..Sun). The actual device rendering still needs confirmation on hardware.',
      'Steps/heart/battery numbers use align=1 with transparent default pictures and 5/3/3 places; temperature uses align=2 with a minus picture. Centering/leading-place behavior should be confirmed on hardware.',
      'The face-safe-zone overlay check is recorded in docs/build-metadata.json (zero overlay before compression); the verifier decodes the stored background but does not re-run the artwork composition or compression itself.',
    ],
  };
  fs.mkdirSync(DOCS, { recursive: true });
  fs.writeFileSync(path.join(DOCS, 'verification.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(`\n=== ${summary.result}: ${summary.passed} passed, ${summary.warnings} warnings, ${summary.failed} failed ===`);
  if (hwt) console.log(`Artifact: ${hwt.path} | ${hwt.bytes} bytes | sha256 ${hwt.sha256}`);
  if (summary.failed) process.exitCode = 1;
}

main().catch((e) => {
  console.error('VERIFIER ERROR:', e && e.stack || e);
  fail('verifier.exception', 'Verifier completed without an unexpected exception', e.message);
  writeSummary();
  process.exitCode = 1;
});
