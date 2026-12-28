'use strict';

/**
 * Build the local release directory for the Rem Crystal Reverie GT2 46mm watch face.
 *
 * Inputs (read-only):
 *   docs/build-metadata.json
 *   docs/verification.json
 *   dist/Rem_Crystal_Reverie_GT2_46mm.hwt
 *   dist/Rem_Crystal_Reverie_preview.png
 *   dist/Rem_Crystal_Reverie_preview_454.png
 *
 * Outputs (exclusive to this script):
 *   release/Rem_Crystal_Reverie_GT2_46mm.hwt
 *   release/Rem_Crystal_Reverie_preview.png
 *   release/Rem_Crystal_Reverie_preview_454.png
 *   release/README.md
 *   release/manifest.json
 *   release/SHA256SUMS.txt
 *
 * The output is deterministic: no wall-clock timestamps are generated here;
 * built_at comes from docs/build-metadata.json and every hash is computed from
 * the actual bytes on disk. No download URL is invented: this release is local
 * only until scripts/publish.js uploads it.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const DOCS = path.join(ROOT, 'docs');
const DIST = path.join(ROOT, 'dist');
const RELEASE = path.join(ROOT, 'release');

const PROJECT_VERSION = '1.0.0';
const HWT_NAME = 'Rem_Crystal_Reverie_GT2_46mm.hwt';
const PREVIEW_NAME = 'Rem_Crystal_Reverie_preview.png';
const PREVIEW_454_NAME = 'Rem_Crystal_Reverie_preview_454.png';
const README_NAME = 'README.md';
const MANIFEST_NAME = 'manifest.json';
const SUMS_NAME = 'SHA256SUMS.txt';

const METADATA_PATH = path.join(DOCS, 'build-metadata.json');
const VERIFICATION_PATH = path.join(DOCS, 'verification.json');

const SHA256_RE = /^[0-9A-F]{64}$/;
const TAG = '[make-release]';

class ReleaseError extends Error {}

function fail(message) {
  throw new ReleaseError(message);
}

function log(message) {
  console.log(`${TAG} ${message}`);
}

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex').toUpperCase();
}

function readJson(filePath, label) {
  let raw;
  try {
    raw = fs.readFileSync(filePath, 'utf8');
  } catch (err) {
    fail(`${label} 缺失或无法读取：${path.relative(ROOT, filePath)}（${err.code || err.message}）`);
  }
  const text = raw.replace(/^\uFEFF/, '');
  try {
    return JSON.parse(text);
  } catch (err) {
    fail(`${label} 不是合法 JSON：${path.relative(ROOT, filePath)}（${err.message}）`);
  }
}

function requireFile(filePath, label) {
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch (err) {
    fail(`${label} 缺失：${path.relative(ROOT, filePath)}（${err.code || err.message}）`);
  }
  if (!stat.isFile()) fail(`${label} 不是普通文件：${path.relative(ROOT, filePath)}`);
  return stat;
}

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function readPngSize(buf, label) {
  const PNG_SIG = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
  if (buf.length < 24 || !buf.subarray(0, 8).equals(PNG_SIG)) {
    fail(`${label} 不是合法 PNG（签名不匹配）`);
  }
  if (buf.toString('ascii', 12, 16) !== 'IHDR') {
    fail(`${label} PNG 缺少 IHDR 块`);
  }
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function normalizeHash(value) {
  return typeof value === 'string' ? value.trim().toUpperCase() : '';
}

function expectUppercaseHash(value, label) {
  const hash = normalizeHash(value);
  if (!SHA256_RE.test(hash)) fail(`${label} 不是 64 位十六进制 SHA256：${JSON.stringify(value)}`);
  return hash;
}

function expectInt(value, label) {
  if (!Number.isInteger(value) || value < 0) fail(`${label} 必须是非负整数：${JSON.stringify(value)}`);
  return value;
}

function readmeText({ metadata, verification, hwt, preview, preview454 }) {
  const device = metadata.device;
  const summary = verification.summary;
  const sample = metadata.sampleValuesForPreviewOnly || {};
  const sampleBits = [];
  if (sample.hour && sample.minute) sampleBits.push(`时间 ${sample.hour}:${sample.minute}`);
  if (sample.month && sample.day) sampleBits.push(`日期 ${sample.month}/${sample.day}`);
  if (sample.steps !== undefined) sampleBits.push(`${sample.steps} 步`);
  if (sample.heart !== undefined) sampleBits.push(`心率 ${sample.heart} 次/分`);
  if (sample.battery !== undefined) sampleBits.push(`电量 ${sample.battery}%`);
  const sampleText = sampleBits.length ? `（例如 ${sampleBits.join('、')}）` : '';

  const lines = [];
  lines.push('# 雷姆·晶蓝幻梦（Rem Crystal Reverie）— 华为 Watch GT2 46mm 表盘');
  lines.push('');
  lines.push(`版本 ${PROJECT_VERSION} ｜ 适用设备：华为 Watch GT2 46mm（${device.screenCode}，${device.width}×${device.height} 圆形屏） ｜ 表盘固件版本：${device.firmwareFaceVersion}`);
  lines.push('');
  lines.push(`本目录是「${metadata.project}」的本地发布包。表盘主文件为 \`${HWT_NAME}\`，面向华为 Watch GT2 46mm（${device.screenCode}，${device.width}×${device.height}）制作；**尚未在本项目经过 GT2 46mm 真机验证**，安装前请阅读下文限制与校验说明。预览图仅用于展示效果。`);
  lines.push('');
  lines.push('## 重要：不要解压或改名');
  lines.push('');
  lines.push('- **不要解压**：`.hwt` 本身就是 ZIP 容器，解压后的文件夹无法作为表盘安装。');
  lines.push(`- **不要改名**：请保持文件名 \`${HWT_NAME}\` 原样。改名会改变文件标识，也与下面的 SHA256 校验值不符。`);
  lines.push('- 只安装 `.hwt` 文件本身；`preview*.png`、`README.md`、`manifest.json`、`SHA256SUMS.txt` 仅供查看与校验，不需要放进手表。');
  lines.push('');
  lines.push('## 文件清单');
  lines.push('');
  lines.push('### 安装文件与预览图');
  lines.push('');
  lines.push('| 文件 | 大小（字节） | SHA256（大写） | 说明 |');
  lines.push('| --- | ---: | --- | --- |');
  lines.push(`| \`${HWT_NAME}\` | ${hwt.size} | \`${hwt.sha256}\` | 表盘安装包，唯一需要安装到手机/手表的文件 |`);
  lines.push(`| \`${PREVIEW_NAME}\` | ${preview.size} | \`${preview.sha256}\` | 960×960 预览图（数字为示意值） |`);
  lines.push(`| \`${PREVIEW_454_NAME}\` | ${preview454.size} | \`${preview454.sha256}\` | 454×454 实际尺寸预览图（数字为示意值） |`);
  lines.push('');
  lines.push('### 发布辅助文件');
  lines.push('');
  lines.push('| 文件 | 说明 |');
  lines.push('| --- | --- |');
  lines.push(`| \`${README_NAME}\` | 本说明文档 |`);
  lines.push(`| \`${MANIFEST_NAME}\` | 发布元数据（设备、文件大小、SHA256、校验结论、上传状态等） |`);
  lines.push(`| \`${SUMS_NAME}\` | 标准 \`HASH  filename\` 校验和清单，覆盖上述 HWT、两张预览图、README.md 与 manifest.json |`);
  lines.push('');
  lines.push(`\`${README_NAME}\`、\`${MANIFEST_NAME}\` 自身的 SHA256 记录在 \`${SUMS_NAME}\` 中。`);
  lines.push('');
  lines.push('## 适用设备与禁止事项');
  lines.push('');
  lines.push(`- **仅适用于华为 Watch GT2 46mm**：屏码 \`${device.screenCode}\`，分辨率 ${device.width}×${device.height}，圆形屏。`);
  lines.push('- **严禁用于华为 Watch GT2 42mm**：屏码 `HWHD01`，分辨率 390×390，与本表盘不兼容。');
  lines.push('- **严禁用于其他分辨率或屏码的手表**（包括但不限于其他 GT 系列型号）。GT2e / GT2 Pro 即使屏码相近也未经本项目验证，请勿直接使用。');
  lines.push('- 刷入不匹配的表盘可能导致无法显示、被系统拒绝或需要恢复出厂设置，风险自负。');
  lines.push('');
  lines.push('## Android 安装方法');
  lines.push('');
  lines.push('### 方式一（优先）：Gadgetbridge → File Installer / 安装器');
  lines.push('');
  lines.push('1. 在 Android 手机上安装并打开 **Gadgetbridge**，完成与手表的配对与连接。');
  lines.push('2. 在 Gadgetbridge 中找到 **File Installer（文件安装器 / 安装器）** 入口（不同版本菜单名称和位置可能略有差异）。');
  lines.push(`3. 选择本目录中未经解压、未经改名的 \`${HWT_NAME}\` 进行安装。`);
  lines.push('4. 安装完成后，在手表表盘列表中查找并选择 **Rem Crystal Reverie / 雷姆·晶蓝幻梦**。');
  lines.push('');
  lines.push('> Gadgetbridge 对华为 GT2 系列的表盘安装能力取决于 Gadgetbridge 版本、手表固件与手机系统，并非所有组合都可用。若找不到 File Installer 入口、安装失败或安装后手表不显示该表盘，请改用方式二或更新 Gadgetbridge 后再试。');
  lines.push('');
  lines.push('### 方式二（备选）：Huawei Health 本地主题路径');
  lines.push('');
  lines.push('> 以下做法**来自参考项目**，并非本项目在真机上的实测步骤。不同 **Huawei Health（华为运动健康）版本、手机系统与地区** 的可用性不一：入口可能不存在、菜单路径可能不同，或系统拒绝加载本地表盘文件。');
  lines.push('');
  lines.push(`1. 将 \`${HWT_NAME}\` 原样复制到手机本地存储（例如 \`Download\` 目录），不要解压或改名。`);
  lines.push('2. 打开 Huawei Health（华为运动健康）→ 设备 → 表盘 → 查找「本地表盘 / 自定义 / 从文件安装」一类入口（具体名称与位置随版本、地区变化）。');
  lines.push(`3. 在文件选择器中选中 \`${HWT_NAME}\` 并安装；完成后在手表表盘列表中切换。`);
  lines.push('4. 如果当前版本没有对应入口，请不要通过解压、改名或修改文件的方式绕过——这不会让表盘变得可用，只会让文件失去校验依据。');
  lines.push('');
  lines.push('## SHA256 校验');
  lines.push('');
  lines.push('安装前建议核对文件完整性。校验值与 `SHA256SUMS.txt` 一致，均使用大写十六进制：');
  lines.push('');
  lines.push('```text');
  lines.push(`${hwt.sha256}  ${HWT_NAME}`);
  lines.push(`${preview.sha256}  ${PREVIEW_NAME}`);
  lines.push(`${preview454.sha256}  ${PREVIEW_454_NAME}`);
  lines.push('```');
  lines.push('');
  lines.push('### 在 Android 上用 Termux 校验');
  lines.push('');
  lines.push('```bash');
  lines.push('# 如提示找不到 sha256sum，可先执行：pkg install coreutils');
  lines.push('termux-setup-storage');
  lines.push('# 进入存放本发布包的目录（按实际下载位置调整）');
  lines.push('cd ~/storage/downloads/rem-crystal-reverie-release');
  lines.push(`sha256sum ${HWT_NAME}`);
  lines.push('# 或一次性校验本目录全部文件（需与本说明、manifest.json 位于同一目录）');
  lines.push(`sha256sum -c ${SUMS_NAME}`);
  lines.push('```');
  lines.push('');
  lines.push(`\`${HWT_NAME}\` 的 SHA256 应为：\`${hwt.sha256}\`。`);
  lines.push('');
  lines.push('### 用手机校验工具校验');
  lines.push('');
  lines.push('也可使用文件管理器自带的校验功能或任意哈希校验 App（选择 SHA-256），计算 `.hwt` 文件的摘要并与上面的值逐字符比对（忽略大小写差异也可以，但本项目统一输出大写）。');
  lines.push('');
  lines.push('### 在电脑上校验（可选）');
  lines.push('');
  lines.push('```powershell');
  lines.push(`Get-FileHash .\\${HWT_NAME} -Algorithm SHA256`);
  lines.push('```');
  lines.push('');
  lines.push('```bash');
  lines.push(`sha256sum ${HWT_NAME}`);
  lines.push('```');
  lines.push('');
  lines.push('## 功能与已知限制');
  lines.push('');
  lines.push('- **仅 GT2 46mm**：`HWHD02`，454×454 圆形屏；禁止用于 GT2 42mm（`HWHD01`，390×390）或其他分辨率，详见上文「适用设备与禁止事项」。');
  lines.push('- **第一版布局还原**：顶部居中日期 + 大号白色 `HH:MM`（Segoe UI Regular 400，68px，描边 1.4、柔光，无方框）；左侧步数圆形 HUD 圆心 `(68,232)`（顶部 y=178，保留背景 Re:Zero 标题），内含两只分离脚印图标 + 5 位数字 + 中文 `步数`；右侧心率圆形 HUD 圆心 `(386,232)`，与左侧关于屏幕中线 `x=227` 精确对称，内含心形图标 + 3 位数字 + 中文 `心率`（淡粉色进度环）；左下天气 HUD 圆心 `(158,404)`、R=28，内容从上到下为 **天气图标 → 温度 `18℃`（11×16 数字、`℃` 12px）→ 天气文字 `多云`**；底部中间电量 HUD 圆心 `(255,404)`、R=28，内容从上到下为 **竖置电池图标 → 电量 `78%`**。天气与电量分成两个独立圆形 HUD，电量不再放在右下角。');
  lines.push('- **背景与动态数据**：背景使用用户提供的干净 1254×1254 雷姆原画（未重裁切、未重新生成，无旧 UI，无需遮罩；Re:Zero 标题/日文副标题、链条、玫瑰、伸手均保留）。时间 59–62、日期 51/70/71、星期 52、步数 0/161、心率 2/157、电量 9、温度 4（2 位 11×16 数字 + 8×16 负号图 + 12px 静态 `℃`）、天气图标 53（11 张 18×18 图标，data_type 21）均为动态值码。天气数值依赖手机/华为运动健康同步到手表；没有天气文字值码，故 `多云` 为静态背景文字；竖置电池图标同为静态背景图形。月份 13 图（1–12）、星期 8 图（1–7=周一至周日）；圆弧 center_point 为图片内坐标 (54,54)。');
  lines.push('- **无 AOD**：未包含息屏常亮（Always-On Display）模式。');
  lines.push('- **尚未经过 GT2 46mm 真机验证**：当前仅在构建环境中完成了格式级检查（ZIP/CRC、华为二进制容器、图片编码、布局与值码、预览图等），未在 Android 手机与实体 GT2 46mm 上实际安装、显示或验证实时数据刷新。');
  lines.push(`- **格式校验结果**：${summary.passed} 项通过（PASS）、${summary.warnings} 项显式警告（WARN）、${summary.failed} 项失败（FAIL），结论为 \`${summary.result}\`。两项警告分别是「未进行真机验证」与「天气数据依赖手机同步且未真机验证」。完整报告见 \`docs/COMPATIBILITY_REPORT.md\`（仓库内）与 \`docs/verification.json\`。`);
  lines.push(`- **预览数字为示意**：预览图中的时间、日期、步数、心率、电量、温度与天气图标均为渲染用示例值${sampleText}，仅用于展示版式，不代表实际佩戴时的实时数据；实际显示由手表实时数据驱动（时间、日期、星期、步数、心率、电量、温度、天气图标及步数/心率进度弧均为动态值码）。`);
  lines.push('- 表盘支持点击步数、心率、电量小组件跳转到手表对应应用（点击目标 `tapApp` 为 10 / 11 / 17，不是数据值码），实际跳转行为取决于手表固件且未真机验证。');
  lines.push('');
  lines.push('## 发布状态');
  lines.push('');
  lines.push('- **当前仅本地生成、尚未上传云端，因此没有下载 URL**。');
  lines.push(`- 因此 \`${MANIFEST_NAME}\` 中 \`download_url\` 与 \`release_url\` 均为 \`null\`，\`published\` 为 \`false\`，\`publish_status\` 为 \`local_only_not_uploaded\`，\`files\` 中每一项的 \`download_url\` 同样为 \`null\`。`);
  lines.push('- 上传脚本为 `scripts/publish.js`（需在仓库根目录运行，并设置环境变量 `GITHUB_TOKEN`）。**只有执行上传后**，`manifest.json` 中才会出现稳定 HTTPS 地址。');
  lines.push('- 请勿手动向 `manifest.json` 填入任何未经验证的链接。');
  lines.push('');
  lines.push('## 构建与校验信息');
  lines.push('');
  lines.push(`- 项目：${metadata.project}`);
  lines.push(`- 表盘标题：${device.faceTitle}（${device.faceTitleCn}）`);
  lines.push(`- 发布版本：${PROJECT_VERSION}`);
  lines.push(`- 构建时间（UTC）：${metadata.builtAt}`);
  lines.push(`- 表盘文件：\`${HWT_NAME}\`，${hwt.size} 字节，SHA256 \`${hwt.sha256}\``);
  lines.push(`- 校验结论：\`${summary.result}\`（${summary.passed} PASS / ${summary.warnings} WARN / ${summary.failed} FAIL）`);
  lines.push(`- 硬件验证：${verification.summary.hardwareValidated === true ? '已通过' : '未进行'}；天气支持：是（值码 4/53，依赖手机同步）；AOD：无`);
  lines.push('');
  lines.push(`生成时间以 \`${MANIFEST_NAME}\` 中的 \`built_at\`（来自 \`docs/build-metadata.json\`）为准；本发布包内容由 \`scripts/make-release.js\` 确定性生成。`);
  lines.push('');
  return lines.join('\n');
}

function main() {
  // ---------- 1. Load and validate inputs ----------
  requireFile(METADATA_PATH, 'build metadata');
  requireFile(VERIFICATION_PATH, 'verification report');
  const metadata = readJson(METADATA_PATH, 'build metadata');
  const verification = readJson(VERIFICATION_PATH, 'verification report');

  if (!isPlainObject(metadata)) fail('docs/build-metadata.json 顶层必须是对象');
  if (!isPlainObject(verification)) fail('docs/verification.json 顶层必须是对象');
  if (!isPlainObject(metadata.device)) fail('docs/build-metadata.json 缺少 device 对象');
  if (!isPlainObject(metadata.output)) fail('docs/build-metadata.json 缺少 output 对象');
  if (!isPlainObject(verification.summary)) fail('docs/verification.json 缺少 summary 对象');
  if (!isPlainObject(verification.artifact)) fail('docs/verification.json 缺少 artifact 对象');

  const hwtPath = path.join(DIST, HWT_NAME);
  const previewPath = path.join(DIST, PREVIEW_NAME);
  const preview454Path = path.join(DIST, PREVIEW_454_NAME);
  requireFile(hwtPath, 'HWT artifact');
  requireFile(previewPath, '960 preview PNG');
  requireFile(preview454Path, '454 preview PNG');

  const hwtBuf = fs.readFileSync(hwtPath);
  const previewBuf = fs.readFileSync(previewPath);
  const preview454Buf = fs.readFileSync(preview454Path);

  const hwt = { name: HWT_NAME, size: hwtBuf.length, sha256: sha256(hwtBuf) };
  const preview = { name: PREVIEW_NAME, size: previewBuf.length, sha256: sha256(previewBuf) };
  const preview454 = { name: PREVIEW_454_NAME, size: preview454Buf.length, sha256: sha256(preview454Buf) };

  // Verification summary gate.
  const summary = verification.summary;
  const passed = expectInt(summary.passed, 'verification.summary.passed');
  const warnings = expectInt(summary.warnings, 'verification.summary.warnings');
  const failed = expectInt(summary.failed, 'verification.summary.failed');
  if (typeof summary.result !== 'string' || !summary.result.trim()) {
    fail('verification.summary.result 缺失或不是非空字符串');
  }
  if (failed > 0) {
    fail(`verification.summary.failed = ${failed}（> 0），校验未通过，拒绝生成发布包`);
  }

  // Verification artifact must match the actual dist HWT (hash and byte size).
  const reportedSha = expectUppercaseHash(verification.artifact.sha256, 'verification.artifact.sha256');
  const reportedBytes = expectInt(verification.artifact.bytes, 'verification.artifact.bytes');
  if (reportedSha !== hwt.sha256) {
    fail(`verification.artifact.sha256 与 dist HWT 不一致：verification=${reportedSha}，actual=${hwt.sha256}`);
  }
  if (reportedBytes !== hwt.size) {
    fail(`verification.artifact.bytes 与 dist HWT 不一致：verification=${reportedBytes}，actual=${hwt.size}`);
  }

  // Build metadata must describe the same artifact, so built_at/manifest stay honest.
  const metaOut = metadata.output;
  if (metaOut.hwt !== HWT_NAME) {
    fail(`build-metadata.output.hwt 与预期文件名不一致：${JSON.stringify(metaOut.hwt)} != ${JSON.stringify(HWT_NAME)}`);
  }
  const metaSha = expectUppercaseHash(metaOut.hwtSha256, 'build-metadata.output.hwtSha256');
  const metaBytes = expectInt(metaOut.hwtBytes, 'build-metadata.output.hwtBytes');
  if (metaSha !== hwt.sha256) {
    fail(`build-metadata.output.hwtSha256 与 dist HWT 不一致：metadata=${metaSha}，actual=${hwt.sha256}`);
  }
  if (metaBytes !== hwt.size) {
    fail(`build-metadata.output.hwtBytes 与 dist HWT 不一致：metadata=${metaBytes}，actual=${hwt.size}`);
  }
  if (typeof metadata.builtAt !== 'string' || !metadata.builtAt.trim()) {
    fail('build-metadata.builtAt 缺失或不是非空字符串');
  }
  if (typeof metadata.project !== 'string' || !metadata.project.trim()) {
    fail('build-metadata.project 缺失或不是非空字符串');
  }

  // Device gate: this release is exclusively for GT2 46mm / HWHD02 / 454x454 round.
  const mdDevice = metadata.device;
  if (mdDevice.screenCode !== 'HWHD02' || mdDevice.width !== 454 || mdDevice.height !== 454 || mdDevice.round !== true) {
    fail(`build-metadata.device 不是 GT2 46mm（HWHD02, 454x454, round）：${JSON.stringify({
      screenCode: mdDevice.screenCode, width: mdDevice.width, height: mdDevice.height, round: mdDevice.round,
    })}`);
  }
  if (isPlainObject(verification.device)) {
    const vd = verification.device;
    if (vd.screenCode !== undefined && vd.screenCode !== 'HWHD02') {
      fail(`verification.device.screenCode 不是 HWHD02：${JSON.stringify(vd.screenCode)}`);
    }
    if ((vd.width !== undefined && vd.width !== 454) || (vd.height !== undefined && vd.height !== 454)) {
      fail(`verification.device 分辨率不是 454x454：${JSON.stringify({ width: vd.width, height: vd.height })}`);
    }
  }

  // Preview dimensions: read PNG IHDR and cross-check build metadata.
  const p960 = readPngSize(previewBuf, PREVIEW_NAME);
  const p454 = readPngSize(preview454Buf, PREVIEW_454_NAME);
  if (p960.width !== 960 || p960.height !== 960) {
    fail(`${PREVIEW_NAME} 尺寸应为 960x960，实际为 ${p960.width}x${p960.height}`);
  }
  if (p454.width !== 454 || p454.height !== 454) {
    fail(`${PREVIEW_454_NAME} 尺寸应为 454x454，实际为 ${p454.width}x${p454.height}`);
  }
  const metaPng = metadata.previewImages && metadata.previewImages.previewPng;
  const metaPng454 = metadata.previewImages && metadata.previewImages.preview454Png;
  if (Array.isArray(metaPng) && (metaPng[0] !== 960 || metaPng[1] !== 960)) {
    fail(`build-metadata.previewImages.previewPng 与 960x960 不一致：${JSON.stringify(metaPng)}`);
  }
  if (Array.isArray(metaPng454) && (metaPng454[0] !== 454 || metaPng454[1] !== 454)) {
    fail(`build-metadata.previewImages.preview454Png 与 454x454 不一致：${JSON.stringify(metaPng454)}`);
  }

  log(`inputs validated: verification ${passed} PASS / ${warnings} WARN / ${failed} FAIL (${summary.result})`);
  log(`HWT ${hwt.size} bytes sha256=${hwt.sha256}`);

  // ---------- 2. Prepare release dir and copy binary assets ----------
  fs.mkdirSync(RELEASE, { recursive: true });
  const relHwtPath = path.join(RELEASE, HWT_NAME);
  const relPreviewPath = path.join(RELEASE, PREVIEW_NAME);
  const relPreview454Path = path.join(RELEASE, PREVIEW_454_NAME);
  const relReadmePath = path.join(RELEASE, README_NAME);
  const relManifestPath = path.join(RELEASE, MANIFEST_NAME);
  const relSumsPath = path.join(RELEASE, SUMS_NAME);

  fs.writeFileSync(relHwtPath, hwtBuf);
  fs.writeFileSync(relPreviewPath, previewBuf);
  fs.writeFileSync(relPreview454Path, preview454Buf);
  log(`copied ${HWT_NAME}, ${PREVIEW_NAME}, ${PREVIEW_454_NAME} to release/`);

  // ---------- 3. README first (its hash goes into manifest) ----------
  const readmeBody = readmeText({ metadata, verification, hwt, preview, preview454 });
  fs.writeFileSync(relReadmePath, readmeBody, 'utf8');
  const readmeBuf = fs.readFileSync(relReadmePath);
  const readme = { name: README_NAME, size: readmeBuf.length, sha256: sha256(readmeBuf) };
  log(`wrote ${README_NAME} (${readme.size} bytes, sha256=${readme.sha256})`);

  // ---------- 4. manifest.json ----------
  const manifest = {
    schemaVersion: 1,
    project: metadata.project,
    version: PROJECT_VERSION,
    device: {
      name: mdDevice.name,
      code: mdDevice.screenCode,
      width: mdDevice.width,
      height: mdDevice.height,
      round: mdDevice.round,
      firmware_face_version: mdDevice.firmwareFaceVersion,
      face_title: mdDevice.faceTitle,
      face_title_cn: mdDevice.faceTitleCn,
    },
    screen: {
      code: mdDevice.screenCode,
      width: mdDevice.width,
      height: mdDevice.height,
      round: mdDevice.round,
    },
    artifact: {
      name: hwt.name,
      size: hwt.size,
      sha256: hwt.sha256,
    },
    preview: {
      name: preview.name,
      size: preview.size,
      sha256: preview.sha256,
      width: p960.width,
      height: p960.height,
    },
    files: [
      { name: hwt.name, size: hwt.size, sha256: hwt.sha256, download_url: null },
      { name: preview.name, size: preview.size, sha256: preview.sha256, download_url: null },
      { name: preview454.name, size: preview454.size, sha256: preview454.sha256, download_url: null },
      { name: readme.name, size: readme.size, sha256: readme.sha256, download_url: null },
    ],
    download_url: null,
    release_url: null,
    published: false,
    publish_status: 'local_only_not_uploaded',
    sha256sums_file: SUMS_NAME,
    hardware_validated: false,
  weather_supported: true,
    aod_included: false,
    built_at: metadata.builtAt,
    verification: {
      result: summary.result,
      passed,
      warnings,
      failed,
      report: 'docs/COMPATIBILITY_REPORT.md',
    },
    upload: {
      script: 'scripts/publish.js',
      required_env: ['GITHUB_TOKEN'],
      note: '未上传，无云端凭据；运行脚本后才会产生稳定 HTTPS 地址',
    },
  };

  const manifestText = `${JSON.stringify(manifest, null, 2)}\n`;
  fs.writeFileSync(relManifestPath, manifestText, 'utf8');
  const manifestBuf = fs.readFileSync(relManifestPath);
  const manifestHash = sha256(manifestBuf);
  log(`wrote ${MANIFEST_NAME} (${manifestBuf.length} bytes, sha256=${manifestHash})`);

  // ---------- 5. SHA256SUMS.txt ----------
  const sumsEntries = [
    { name: HWT_NAME, sha256: hwt.sha256 },
    { name: PREVIEW_NAME, sha256: preview.sha256 },
    { name: PREVIEW_454_NAME, sha256: preview454.sha256 },
    { name: README_NAME, sha256: readme.sha256 },
    { name: MANIFEST_NAME, sha256: manifestHash },
  ];
  const sumsText = `${sumsEntries.map((e) => `${e.sha256}  ${e.name}`).join('\n')}\n`;
  fs.writeFileSync(relSumsPath, sumsText, 'utf8');
  log(`wrote ${SUMS_NAME} (${sumsEntries.length} entries)`);

  // ---------- 6. Self-check release output ----------
  const expectedFiles = [HWT_NAME, PREVIEW_NAME, PREVIEW_454_NAME, README_NAME, MANIFEST_NAME, SUMS_NAME];
  for (const name of expectedFiles) {
    const st = fs.statSync(path.join(RELEASE, name));
    if (!st.isFile() || st.size === 0) fail(`发布包文件缺失或为空：release/${name}`);
  }

  // Re-read copied bytes and verify hashes against the manifest.
  for (const entry of manifest.files) {
    const buf = fs.readFileSync(path.join(RELEASE, entry.name));
    if (buf.length !== entry.size) fail(`release/${entry.name} 大小与 manifest 不一致`);
    if (sha256(buf) !== entry.sha256) fail(`release/${entry.name} SHA256 与 manifest 不一致`);
    if (entry.download_url !== null) fail(`release/${entry.name} download_url 必须为 null（尚未上传）`);
    if (!SHA256_RE.test(entry.sha256)) fail(`release/${entry.name} SHA256 不是大写十六进制`);
  }
  if (sha256(fs.readFileSync(relHwtPath)) !== manifest.artifact.sha256) fail('release HWT 与 manifest.artifact.sha256 不一致');
  if (fs.statSync(relHwtPath).size !== manifest.artifact.size) fail('release HWT 与 manifest.artifact.size 不一致');
  if (manifest.download_url !== null || manifest.release_url !== null || manifest.published !== false) {
    fail('manifest 发布状态字段必须为未上传状态（null / null / false）');
  }
  if (manifest.publish_status !== 'local_only_not_uploaded') fail('manifest.publish_status 不正确');
  if (manifest.verification.failed !== 0) fail('manifest.verification.failed 必须为 0');
  if (manifest.verification.passed !== passed || manifest.verification.warnings !== warnings) {
    fail('manifest.verification 与 verification.json 不一致');
  }

  // SHA256SUMS must be canonical "HASH  filename" and cover exactly the required files.
  const sumsLines = sumsText.trimEnd().split('\n');
  if (sumsLines.length !== sumsEntries.length) fail('SHA256SUMS.txt 行数不正确');
  const sumsNames = [];
  for (const line of sumsLines) {
    const m = /^([0-9A-F]{64})  (\S+)$/.exec(line);
    if (!m) fail(`SHA256SUMS.txt 行格式不正确：${JSON.stringify(line)}`);
    const [, hash, name] = m;
    sumsNames.push(name);
    const buf = fs.readFileSync(path.join(RELEASE, name));
    if (sha256(buf) !== hash) fail(`SHA256SUMS.txt 中 ${name} 的哈希与实际文件不一致`);
  }
  const expectedNames = [HWT_NAME, PREVIEW_NAME, PREVIEW_454_NAME, README_NAME, MANIFEST_NAME];
  if (sumsNames.join('|') !== expectedNames.join('|')) {
    fail(`SHA256SUMS.txt 覆盖文件不符合预期：${sumsNames.join(', ')}`);
  }

  // Manifest must not contain any invented URL (all URL fields are null).
  if (/"download_url":\s*"/.test(manifestText) || /"release_url":\s*"/.test(manifestText)) {
    fail('manifest.json 不得包含非 null 的 download_url/release_url');
  }

  log('self-check passed: release hashes, manifest and SHA256SUMS are consistent');
  log(`release ready at release/ (built_at=${manifest.built_at})`);
  log(`summary: artifact=${manifest.artifact.name} ${manifest.artifact.size} bytes ${manifest.artifact.sha256}`);
  log(`summary: preview=${manifest.preview.name} ${manifest.preview.size} bytes ${manifest.preview.sha256}`);
  log(`summary: README=${readme.size} bytes ${readme.sha256}`);
  log(`summary: manifest=${manifestBuf.length} bytes ${manifestHash}`);
  log(`summary: verification=${manifest.verification.result} ${passed}P/${warnings}W/${failed}F, publish_status=${manifest.publish_status}`);
}

try {
  main();
} catch (err) {
  if (err instanceof ReleaseError) {
    console.error(`${TAG} ERROR: ${err.message}`);
  } else {
    console.error(`${TAG} UNEXPECTED ERROR: ${err && err.stack ? err.stack : err}`);
  }
  process.exitCode = 1;
}
