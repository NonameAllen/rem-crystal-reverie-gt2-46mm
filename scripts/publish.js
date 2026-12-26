#!/usr/bin/env node
'use strict';

/**
 * publish.js —— 将 release/ 目录中的表盘产物发布到 GitHub Releases。
 *
 * 设计要点：
 * - 默认 dry-run：只校验本地文件并打印发布计划，不联网、不读取 GITHUB_TOKEN、不修改任何文件。
 * - 仅当显式传入 --execute 时才读取环境变量 GITHUB_TOKEN 并调用 GitHub REST API。
 * - token 只保存在内存中，绝不写入日志、错误信息或文件；错误输出会做脱敏处理。
 * - 所有上传成功后才把暂存区中的 manifest.json / SHA256SUMS.txt 覆盖回 release/；
 *   任意一步失败都不会把本地 manifest 标记为已发布。
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const API_BASE = 'https://api.github.com';
const UPLOADS_BASE = 'https://uploads.github.com';
const USER_AGENT = 'rem-crystal-reverie-publish-script/1.0';
const API_VERSION = '2022-11-28';

const MANIFEST_NAME = 'manifest.json';
const CHECKSUMS_NAME = 'SHA256SUMS.txt';
const GENERATED_NAMES = new Set([MANIFEST_NAME, CHECKSUMS_NAME]);

// release/manifest.json 的 files 列表中必须包含这些文件。
const REQUIRED_FILES = [
  'Rem_Crystal_Reverie_GT2_46mm.hwt',
  'Rem_Crystal_Reverie_preview.png',
  'Rem_Crystal_Reverie_preview_454.png',
  'README.md',
];

// 稳定下载地址中 HWT 的名称（同时作为 manifest 顶层 download_url 的目标）。
const PRIMARY_ASSET = 'Rem_Crystal_Reverie_GT2_46mm.hwt';

const HELP = `用法:
  node scripts/publish.js [--dry-run | --execute] --repo OWNER/REPO --tag v1.0.0 [选项]

发布模式:
  --dry-run              默认模式。校验本地 release 产物并打印计划动作、asset 名称/大小/哈希
                         与最终 HTTPS 下载地址；不联网、不读取 GITHUB_TOKEN、不修改任何文件。
  --execute              真正执行：从环境变量 GITHUB_TOKEN 读取令牌，调用 GitHub REST API
                         创建/复用 release 并上传 asset。只有全部上传成功后才更新本地
                         release/manifest.json 与 release/SHA256SUMS.txt。

必填参数:
  --repo OWNER/REPO      GitHub 仓库，例如 your-name/rem-crystal-reverie-gt2
  --tag TAG              Release tag，例如 v1.0.0

可选参数:
  --title "..."          Release 标题；默认取 manifest 的 title/name，否则为 "Rem Crystal Reverie GT2 46mm <tag>"
  --notes-file PATH      Release 发布说明（Markdown 文本文件）；默认使用内置说明并附下载链接
  --release-dir DIR      本地发布产物目录；默认 "release"
  -h, --help             显示本帮助并退出

环境变量（仅 --execute 时读取）:
  GITHUB_TOKEN           GitHub Personal Access Token（需对目标仓库有 contents: write 权限）。
                         脚本不会打印或写入该令牌；请不要把它写在命令行参数里。

上传内容:
  1. release/manifest.json 的 files 列表中的文件（必须至少包含
     ${REQUIRED_FILES.join('、')}）；
  2. 暂存区重新生成的 manifest.json（published:true 等字段已更新）；
  3. 暂存区重新生成的 SHA256SUMS.txt。
  manifest.json 与 SHA256SUMS.txt 固定最后上传，保证 manifest 中的哈希/下载地址与
  SHA256SUMS.txt 中的 manifest 哈希引用一致。

同名 asset 策略:
  --execute 时先列出 release 现有 asset；若存在同名 asset，先 DELETE 旧 asset 再上传新文件
  （即覆盖替换）。本地文件校验失败时不会发出任何网络请求。

示例:
  # 预览发布计划（不联网）
  node scripts/publish.js --repo octocat/rem-face --tag v1.0.0

  # 真正发布（PowerShell 设置令牌示例）
  $env:GITHUB_TOKEN = "ghp_xxx"; node scripts/publish.js --execute --repo octocat/rem-face --tag v1.0.0 --title "Rem Crystal Reverie GT2 46mm v1.0.0"

稳定下载地址模板:
  https://github.com/OWNER/REPO/releases/download/TAG/FILENAME
Release 页面:
  https://github.com/OWNER/REPO/releases/tag/TAG

退出码:
  0  成功（含 --help 与 dry-run 校验通过）
  1  校验失败、网络/API 错误或文件写入失败
  2  命令行参数错误
`;

class UsageError extends Error {}
class PublishError extends Error {}

function sha256Hex(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function redact(text, token) {
  const str = String(text == null ? '' : text);
  if (!token) return str;
  return str.split(token).join('***');
}

function encodePathSegment(value) {
  return encodeURIComponent(value);
}

function releasePageUrl(repo, tag) {
  return `https://github.com/${repo}/releases/tag/${encodePathSegment(tag)}`;
}

function assetDownloadUrl(repo, tag, name) {
  return `https://github.com/${repo}/releases/download/${encodePathSegment(tag)}/${encodePathSegment(name)}`;
}

function contentTypeFor(name) {
  const lower = name.toLowerCase();
  if (lower.endsWith('.hwt')) return 'application/octet-stream';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.json')) return 'application/json';
  if (lower.endsWith('.md')) return 'text/markdown; charset=utf-8';
  if (lower.endsWith('.txt')) return 'text/plain; charset=utf-8';
  return 'application/octet-stream';
}

function formatBytes(n) {
  return `${n} 字节`;
}

function parseArgs(argv) {
  const opts = {
    help: false,
    mode: 'dry-run',
    modeExplicit: false,
    repo: undefined,
    tag: undefined,
    title: undefined,
    notesFile: undefined,
    releaseDir: 'release',
  };

  const valueOptions = new Set(['--repo', '--tag', '--title', '--notes-file', '--release-dir']);

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
      continue;
    }
    if (arg === '--dry-run' || arg === '--execute') {
      const nextMode = arg === '--execute' ? 'execute' : 'dry-run';
      if (opts.modeExplicit && opts.mode !== nextMode) {
        throw new UsageError('--dry-run 与 --execute 不能同时使用');
      }
      opts.mode = nextMode;
      opts.modeExplicit = true;
      continue;
    }

    let key = arg;
    let value;
    const eq = arg.indexOf('=');
    if (arg.startsWith('--') && eq !== -1) {
      key = arg.slice(0, eq);
      value = arg.slice(eq + 1);
    }
    if (!valueOptions.has(key)) {
      if (arg.startsWith('-')) throw new UsageError(`未知选项: ${arg}`);
      throw new UsageError(`不支持的位置参数: ${arg}`);
    }
    if (value === undefined) {
      i += 1;
      if (i >= argv.length) throw new UsageError(`选项 ${key} 缺少参数值`);
      value = argv[i];
    }
    if (value === '') throw new UsageError(`选项 ${key} 的参数值不能为空`);

    if (key === '--repo') opts.repo = value;
    else if (key === '--tag') opts.tag = value;
    else if (key === '--title') opts.title = value;
    else if (key === '--notes-file') opts.notesFile = value;
    else if (key === '--release-dir') opts.releaseDir = value;
  }

  if (opts.help) return opts;

  if (!opts.repo) throw new UsageError('缺少必填参数 --repo OWNER/REPO');
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(opts.repo)) {
    throw new UsageError(`--repo 格式无效: ${opts.repo}（应为 OWNER/REPO，例如 octocat/hello-world）`);
  }
  if (!opts.tag) throw new UsageError('缺少必填参数 --tag TAG');
  if (/[\r\n]/.test(opts.tag)) throw new UsageError('--tag 不能包含换行符');
  if (opts.title !== undefined && /[\r\n]/.test(opts.title)) {
    throw new UsageError('--title 不能包含换行符');
  }
  return opts;
}

/**
 * 从 files 列表项中提取名称、相对路径、期望哈希与期望大小。
 * 兼容字符串项与常见字段别名，避免因上游 manifest 字段命名差异而失败。
 */
function normalizeFileEntry(entry, index) {
  let name;
  let relPath;
  let expectedSha;
  let expectedSize;

  if (typeof entry === 'string') {
    name = entry;
    relPath = entry;
  } else if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
    const rawName = entry.name || entry.filename;
    const rawPath = entry.path || entry.file || entry.source || entry.filename || entry.name;
    if (typeof rawName === 'string' && rawName) name = rawName;
    else if (typeof rawPath === 'string' && rawPath) name = path.basename(rawPath);
    relPath = rawPath;
    expectedSha = entry.sha256 !== undefined ? entry.sha256 : entry.sha256sum;
    expectedSize = entry.size !== undefined ? entry.size : entry.bytes;
  } else {
    throw new PublishError(`manifest.files[${index}] 必须是字符串或对象`);
  }

  if (typeof name !== 'string' || !name) {
    throw new PublishError(`manifest.files[${index}] 缺少有效的文件名称`);
  }
  if (typeof relPath !== 'string' || !relPath) {
    relPath = name;
  }
  if (name === '.' || name === '..' || /[\\/]/.test(name)) {
    throw new PublishError(`manifest.files[${index}] 的名称必须是纯文件名（不能含路径分隔符）: ${name}`);
  }
  if (expectedSha !== undefined) {
    if (typeof expectedSha !== 'string' || !/^[a-fA-F0-9]{64}$/.test(expectedSha)) {
      throw new PublishError(`manifest.files[${index}] (${name}) 的 sha256 格式无效: ${String(expectedSha)}`);
    }
  }
  if (expectedSize !== undefined) {
    if (!Number.isInteger(expectedSize) || expectedSize < 0) {
      throw new PublishError(`manifest.files[${index}] (${name}) 的 size 必须是非负整数: ${String(expectedSize)}`);
    }
  }

  return { name, relPath, expectedSha, expectedSize };
}

function loadManifest(releaseDir) {
  const manifestPath = path.join(releaseDir, MANIFEST_NAME);
  let raw;
  try {
    raw = fs.readFileSync(manifestPath, 'utf8');
  } catch (err) {
    throw new PublishError(`无法读取 ${manifestPath}: ${err.message}`);
  }
  let manifest;
  try {
    manifest = JSON.parse(raw.replace(/^\uFEFF/, ''));
  } catch (err) {
    throw new PublishError(`${manifestPath} 不是有效的 JSON: ${err.message}`);
  }
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    throw new PublishError(`${manifestPath} 顶层必须是 JSON 对象`);
  }
  if (!Array.isArray(manifest.files) || manifest.files.length === 0) {
    throw new PublishError(`${manifestPath} 缺少非空的 files 数组`);
  }
  return { manifest, manifestPath };
}

/**
 * 校验并收集 release 目录中的内容文件（不含自动生成的 manifest.json / SHA256SUMS.txt）。
 */
function collectAssets(releaseDir, manifest, repo, tag) {
  const seen = new Set();
  const assets = [];
  const managedInManifest = [];

  manifest.files.forEach((entry, index) => {
    const item = normalizeFileEntry(entry, index);
    const lower = item.name.toLowerCase();
    if (seen.has(lower)) {
      throw new PublishError(`manifest.files 中存在重复的文件名: ${item.name}`);
    }
    seen.add(lower);

    if (GENERATED_NAMES.has(item.name)) {
      // manifest.json / SHA256SUMS.txt 由发布脚本在暂存区生成并最后上传，这里不按旧哈希校验。
      managedInManifest.push(item.name);
      return;
    }

    const absPath = path.resolve(releaseDir, item.relPath);
    const rel = path.relative(releaseDir, absPath);
    if (rel === '' || rel.startsWith('..') || path.isAbsolute(rel)) {
      throw new PublishError(`文件 ${item.name} 的路径必须位于 ${releaseDir} 目录内: ${item.relPath}`);
    }

    let stat;
    try {
      stat = fs.statSync(absPath);
    } catch (err) {
      throw new PublishError(`缺少本地发布文件: ${absPath}（${item.name}）`);
    }
    if (!stat.isFile()) {
      throw new PublishError(`本地发布路径不是普通文件: ${absPath}（${item.name}）`);
    }

    const buffer = fs.readFileSync(absPath);
    const actualSha = sha256Hex(buffer);
    const actualSize = buffer.length;

    if (item.expectedSha !== undefined && item.expectedSha.toLowerCase() !== actualSha) {
      throw new PublishError(
        `SHA256 不匹配: ${item.name}\n  期望: ${item.expectedSha}\n  实际: ${actualSha}`
      );
    }
    if (item.expectedSize !== undefined && item.expectedSize !== actualSize) {
      throw new PublishError(
        `文件大小不匹配: ${item.name}（期望 ${item.expectedSize} 字节，实际 ${actualSize} 字节）`
      );
    }

    assets.push({
      name: item.name,
      sourcePath: absPath,
      size: actualSize,
      sha256: actualSha,
      contentType: contentTypeFor(item.name),
      downloadUrl: assetDownloadUrl(repo, tag, item.name),
      generated: false,
    });
  });

  const present = new Set(assets.map((a) => a.name));
  for (const required of REQUIRED_FILES) {
    if (!present.has(required)) {
      const hint = managedInManifest.includes(required)
        ? '（它被当作生成文件处理，但必需的内容文件不能由脚本生成）'
        : '';
      throw new PublishError(`manifest.files 缺少必需文件: ${required}${hint}`);
    }
  }

  return { assets, managedInManifest };
}

function resolveTitle(opts, manifest) {
  if (opts.title) return opts.title;
  for (const key of ['title', 'name', 'project']) {
    if (typeof manifest[key] === 'string' && manifest[key].trim()) return manifest[key].trim();
  }
  return `Rem Crystal Reverie GT2 46mm ${opts.tag}`;
}

function resolveBody(opts, manifest, repo, tag) {
  if (opts.notesFile) {
    const notesPath = path.resolve(process.cwd(), opts.notesFile);
    let body;
    try {
      body = fs.readFileSync(notesPath, 'utf8');
    } catch (err) {
      throw new PublishError(`无法读取 --notes-file ${notesPath}: ${err.message}`);
    }
    if (!body.trim()) throw new PublishError(`--notes-file 内容为空: ${notesPath}`);
    return { body, source: notesPath };
  }
  if (typeof manifest.release_notes === 'string' && manifest.release_notes.trim()) {
    return { body: manifest.release_notes, source: 'manifest.release_notes' };
  }
  const url = assetDownloadUrl(repo, tag, PRIMARY_ASSET);
  const body = [
    `Rem Crystal Reverie — Huawei Watch GT2 46mm 表盘 ${tag}`,
    '',
    `直接下载 HWT（Android 手机浏览器）：${url}`,
    `Release 页面：${releasePageUrl(repo, tag)}`,
    '',
    '下载后请使用华为手表对应的健康/表盘安装方式安装；校验值见 SHA256SUMS.txt。',
    '',
  ].join('\n');
  return { body, source: '内置默认说明' };
}

function entryName(entry) {
  if (typeof entry === 'string') return entry;
  if (entry && typeof entry === 'object') {
    if (typeof entry.name === 'string' && entry.name) return entry.name;
    if (typeof entry.filename === 'string' && entry.filename) return entry.filename;
    const p = entry.path || entry.file || entry.source;
    if (typeof p === 'string' && p) return path.basename(p);
  }
  return undefined;
}

/**
 * 选择 SHA256SUMS.txt 中哈希的大小写风格：
 * 优先沿用现有 SHA256SUMS.txt 的风格，其次参考 manifest.files[].sha256，默认小写。
 * 这样既兼容项目使用大写 SHA256 的惯例，也保持标准 sha256sum 可校验。
 */
function detectHashCase(releaseDir, manifest) {
  try {
    const existing = fs.readFileSync(path.join(releaseDir, CHECKSUMS_NAME), 'utf8');
    const match = existing.match(/^([0-9a-fA-F]{64})\s/m);
    if (match) {
      const hasLower = /[a-f]/.test(match[1]);
      const hasUpper = /[A-F]/.test(match[1]);
      if (hasUpper && !hasLower) return 'upper';
      if (hasLower && !hasUpper) return 'lower';
    }
  } catch {
    // 现有 SHA256SUMS.txt 不存在或不可读时回退到 manifest 风格。
  }
  for (const entry of manifest.files) {
    if (!entry || typeof entry !== 'object') continue;
    const sha = entry.sha256 !== undefined ? entry.sha256 : entry.sha256sum;
    if (typeof sha !== 'string' || !/^[0-9a-fA-F]{64}$/.test(sha)) continue;
    if (/[A-F]/.test(sha) && !/[a-f]/.test(sha)) return 'upper';
    if (/[a-f]/.test(sha) && !/[A-F]/.test(sha)) return 'lower';
  }
  return 'lower';
}

/**
 * 在内存中构造暂存内容：更新后的 manifest、SHA256SUMS.txt 以及最终上传顺序。
 * 不上传、不写盘，dry-run 与 execute 共用，保证两者计划一致。
 */
function buildStaged(opts, releaseDir, manifest, assets) {
  const now = new Date().toISOString();
  const stagedManifest = structuredClone(manifest);
  const generatedUrls = {
    [MANIFEST_NAME]: assetDownloadUrl(opts.repo, opts.tag, MANIFEST_NAME),
    [CHECKSUMS_NAME]: assetDownloadUrl(opts.repo, opts.tag, CHECKSUMS_NAME),
  };

  stagedManifest.published = true;
  stagedManifest.publish_status = 'published_github_release';
  stagedManifest.release_url = releasePageUrl(opts.repo, opts.tag);
  stagedManifest.download_url = assetDownloadUrl(opts.repo, opts.tag, PRIMARY_ASSET);
  stagedManifest.published_at = now;

  const assetByName = new Map(assets.map((a) => [a.name, a]));

  stagedManifest.files = stagedManifest.files.map((entry, index) => {
    const name = entryName(entry);
    let url;
    if (name && assetByName.has(name)) url = assetByName.get(name).downloadUrl;
    else if (name && generatedUrls[name]) url = generatedUrls[name];

    if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
      if (url) entry.download_url = url;
      return entry;
    }
    // 字符串项无法承载 download_url，转为对象并保留可推导的元数据。
    const info = name ? assetByName.get(name) : undefined;
    const obj = { name };
    if (info) {
      obj.size = info.size;
      obj.sha256 = info.sha256;
    }
    if (url) obj.download_url = url;
    return obj;
  });

  const manifestBuffer = Buffer.from(`${JSON.stringify(stagedManifest, null, 2)}\n`, 'utf8');
  const manifestSha = sha256Hex(manifestBuffer);
  const manifestSize = manifestBuffer.length;

  // SHA256SUMS.txt 采用 sha256sum 格式（64 位十六进制 + 两个空格 + 文件名），
  // 覆盖所有内容文件与暂存 manifest.json；SHA256SUMS.txt 不包含自身。
  const hashCase = detectHashCase(releaseDir, manifest);
  const formatHash = (hex) => (hashCase === 'upper' ? hex.toUpperCase() : hex);
  const checksumLines = [];
  for (const asset of assets) checksumLines.push(`${formatHash(asset.sha256)}  ${asset.name}`);
  checksumLines.push(`${formatHash(manifestSha)}  ${MANIFEST_NAME}`);
  const checksumsBuffer = Buffer.from(`${checksumLines.join('\n')}\n`, 'utf8');
  const checksumsSha = sha256Hex(checksumsBuffer);

  const generatedUploads = [
    {
      name: MANIFEST_NAME,
      buffer: manifestBuffer,
      size: manifestSize,
      sha256: manifestSha,
      contentType: contentTypeFor(MANIFEST_NAME),
      downloadUrl: generatedUrls[MANIFEST_NAME],
      generated: true,
    },
    {
      name: CHECKSUMS_NAME,
      buffer: checksumsBuffer,
      size: checksumsBuffer.length,
      sha256: checksumsSha,
      contentType: contentTypeFor(CHECKSUMS_NAME),
      downloadUrl: generatedUrls[CHECKSUMS_NAME],
      generated: true,
    },
  ];

  return {
    now,
    stagedManifest,
    manifestBuffer,
    manifestSha,
    manifestSize,
    checksumsBuffer,
    checksumsSha,
    checksumsSize: checksumsBuffer.length,
    checksumLines,
    uploads: [...assets, ...generatedUploads],
  };
}

function printPlan(opts, releaseDir, title, bodyInfo, staged, managedInManifest) {
  const out = [];
  out.push(`[DRY-RUN] 未执行任何网络请求，未读取 GITHUB_TOKEN，未修改任何文件。`);
  out.push(`仓库: ${opts.repo}`);
  out.push(`Tag: ${opts.tag}`);
  out.push(`Release 标题: ${title}`);
  out.push(`Release 页面: ${releasePageUrl(opts.repo, opts.tag)}`);
  out.push(`发布说明: 来自 ${bodyInfo.source}（${bodyInfo.body.length} 字符）`);
  out.push(`发布目录: ${releaseDir}`);
  if (managedInManifest.length > 0) {
    out.push(`注意: manifest.files 中列出的 ${managedInManifest.join('、')} 将由脚本在暂存区重新生成并最后上传。`);
  }
  out.push('');
  out.push('计划动作（--execute 时才会执行）:');
  out.push(`  1. GET ${API_BASE}/repos/${opts.repo}/releases/tags/${encodePathSegment(opts.tag)}`);
  out.push('     - 200: 复用该 release（若为 draft 则报错，避免生成不可用的下载地址）');
  out.push('     - 404: POST ' + `${API_BASE}/repos/${opts.repo}/releases` +
    ' 创建 release（draft:false, prerelease:false）');
  out.push('  2. 列出 release 现有 asset；遇到同名 asset 先 DELETE 旧 asset，再上传新文件（覆盖替换）');
  out.push(`  3. 依次上传 ${staged.uploads.length} 个 asset（manifest.json 与 SHA256SUMS.txt 最后上传）:`);
  staged.uploads.forEach((asset, i) => {
    const tagText = asset.generated ? ' [暂存区生成]' : '';
    out.push(
      `     ${String(i + 1).padStart(2, ' ')}. ${asset.name}${tagText} — ${formatBytes(asset.size)} — SHA256 ${asset.sha256}`
    );
    out.push(`         Content-Type: ${asset.contentType}`);
    out.push(`         URL: ${asset.downloadUrl}`);
  });
  out.push('  4. 全部上传成功后，将暂存 manifest.json 与 SHA256SUMS.txt 覆盖回 release/');
  out.push('');
  out.push(`暂存 manifest.json: ${formatBytes(staged.manifestSize)}, SHA256 ${staged.manifestSha}`);
  out.push(`暂存 SHA256SUMS.txt: ${formatBytes(staged.checksumsSize)}, SHA256 ${staged.checksumsSha}`);
  out.push('暂存 manifest 关键字段:');
  out.push(`  published: ${staged.stagedManifest.published}`);
  out.push(`  publish_status: ${staged.stagedManifest.publish_status}`);
  out.push(`  release_url: ${staged.stagedManifest.release_url}`);
  out.push(`  download_url: ${staged.stagedManifest.download_url}`);
  out.push(`  published_at: ${staged.stagedManifest.published_at}`);
  out.push('暂存 SHA256SUMS.txt 内容:');
  for (const line of staged.checksumLines) out.push(`  ${line}`);
  out.push('');
  out.push('dry-run 校验通过；未发现本地文件缺失或哈希不匹配。');
  console.log(out.join('\n'));
}

async function githubRequest(url, options) {
  const { method = 'GET', token, headers = {}, body, timeoutMs = 30000 } = options;
  let res;
  try {
    res = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': API_VERSION,
        'User-Agent': USER_AGENT,
        ...headers,
      },
      body,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    const cause = err && err.cause ? ` (${err.cause.code || err.cause.message || err.cause})` : '';
    throw new PublishError(`网络请求失败: ${method} ${url}${cause ? ` — ${cause}` : ` — ${err.message}`}`);
  }
  const text = await res.text();
  let json = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }
  return { status: res.status, ok: res.ok, headers: res.headers, text, json };
}

function apiErrorText(resp, token) {
  let detail = '';
  if (resp.json && typeof resp.json === 'object') {
    if (resp.json.message) detail = String(resp.json.message);
    if (Array.isArray(resp.json.errors) && resp.json.errors.length > 0) {
      detail += `; errors=${JSON.stringify(resp.json.errors)}`;
    }
  } else if (resp.text) {
    detail = resp.text.slice(0, 500);
  }
  detail = redact(detail, token);
  return `HTTP ${resp.status}${detail ? ` — ${detail}` : ''}`;
}

async function findReleaseByTag(opts, token) {
  const url = `${API_BASE}/repos/${opts.repo}/releases/tags/${encodePathSegment(opts.tag)}`;
  const resp = await githubRequest(url, { token });
  if (resp.status === 200 && resp.json && resp.json.id) {
    return { release: resp.json, created: false };
  }
  if (resp.status === 404) {
    return { release: null, created: false };
  }
  throw new PublishError(`查询 release 失败（tag=${opts.tag}）: ${apiErrorText(resp, token)}`);
}

async function createRelease(opts, token, title, body) {
  const url = `${API_BASE}/repos/${opts.repo}/releases`;
  const payload = {
    tag_name: opts.tag,
    name: title,
    body,
    draft: false,
    prerelease: false,
  };
  const resp = await githubRequest(url, {
    method: 'POST',
    token,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (resp.status !== 201 || !resp.json || !resp.json.id) {
    throw new PublishError(`创建 release 失败: ${apiErrorText(resp, token)}`);
  }
  return resp.json;
}

async function listReleaseAssets(opts, token, releaseId) {
  const all = [];
  let page = 1;
  // 最多翻 50 页（5000 个 asset），防止异常分页导致死循环。
  while (page <= 50) {
    const url = `${API_BASE}/repos/${opts.repo}/releases/${releaseId}/assets?per_page=100&page=${page}`;
    const resp = await githubRequest(url, { token });
    if (resp.status !== 200 || !Array.isArray(resp.json)) {
      throw new PublishError(`列出 release asset 失败: ${apiErrorText(resp, token)}`);
    }
    all.push(...resp.json);
    if (resp.json.length < 100) break;
    page += 1;
  }
  return all;
}

async function deleteAsset(opts, token, asset) {
  const url = `${API_BASE}/repos/${opts.repo}/releases/assets/${asset.id}`;
  const resp = await githubRequest(url, { method: 'DELETE', token });
  if (resp.status !== 204) {
    throw new PublishError(`删除旧 asset 失败（${asset.name}, id=${asset.id}）: ${apiErrorText(resp, token)}`);
  }
}

async function uploadAsset(opts, token, releaseId, asset, bodyBuffer) {
  const url = `${UPLOADS_BASE}/repos/${opts.repo}/releases/${releaseId}/assets?name=${encodePathSegment(asset.name)}`;
  const resp = await githubRequest(url, {
    method: 'POST',
    token,
    headers: {
      'Content-Type': asset.contentType,
    },
    body: bodyBuffer,
    timeoutMs: 180000,
  });
  if (resp.status !== 201 || !resp.json || !resp.json.id) {
    throw new PublishError(`上传 asset 失败（${asset.name}）: ${apiErrorText(resp, token)}`);
  }
  if (resp.json.name !== asset.name) {
    throw new PublishError(`上传 asset 返回的名称不一致（期望 ${asset.name}，返回 ${resp.json.name}）`);
  }
  if (typeof resp.json.size === 'number' && resp.json.size !== bodyBuffer.length) {
    throw new PublishError(
      `上传 asset 返回的大小不一致（${asset.name}: 期望 ${bodyBuffer.length} 字节，返回 ${resp.json.size} 字节）`
    );
  }
  return resp.json;
}

function commitStagedFiles(stagedDir, releaseDir) {
  const pairs = [
    { src: path.join(stagedDir, MANIFEST_NAME), dst: path.join(releaseDir, MANIFEST_NAME) },
    { src: path.join(stagedDir, CHECKSUMS_NAME), dst: path.join(releaseDir, CHECKSUMS_NAME) },
  ];
  const temps = [];
  try {
    // 先把两个文件都复制到同目录临时文件，再重命名替换，尽量缩短不一致窗口。
    for (const pair of pairs) {
      const tmp = `${pair.dst}.publish-tmp-${process.pid}`;
      fs.copyFileSync(pair.src, tmp);
      temps.push(tmp);
    }
    pairs.forEach((pair, i) => {
      fs.renameSync(temps[i], pair.dst);
    });
  } catch (err) {
    for (const tmp of temps) {
      try {
        if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
      } catch {
        // 清理临时文件失败不覆盖原始错误。
      }
    }
    throw new PublishError(`写入 release 目录失败（本地 manifest 可能未更新）: ${err.message}`);
  }
}

async function executePublish(opts, releaseDir, manifestPath, title, body, staged) {
  const token = process.env.GITHUB_TOKEN;
  if (!token || !token.trim()) {
    throw new PublishError('--execute 需要环境变量 GITHUB_TOKEN（当前为空或未设置）');
  }
  const cleanToken = token.trim();

  let stagedDir;
  try {
    stagedDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rem-publish-'));
    fs.writeFileSync(path.join(stagedDir, MANIFEST_NAME), staged.manifestBuffer);
    fs.writeFileSync(path.join(stagedDir, CHECKSUMS_NAME), staged.checksumsBuffer);

    console.log(`[EXECUTE] 仓库: ${opts.repo}, Tag: ${opts.tag}`);

    // 1. 查询或创建 release。
    const found = await findReleaseByTag(opts, cleanToken);
    let release = found.release;
    if (release) {
      if (release.draft === true) {
        throw new PublishError(
          `已存在 tag=${opts.tag} 的 release，但它是 draft（草稿），稳定下载地址不可用；请先在 GitHub 发布或删除该草稿`
        );
      }
      console.log(`复用已有 release: id=${release.id}, 页面=${release.html_url || releasePageUrl(opts.repo, opts.tag)}`);
    } else {
      release = await createRelease(opts, cleanToken, title, body);
      console.log(`已创建 release: id=${release.id}, 页面=${release.html_url || releasePageUrl(opts.repo, opts.tag)}`);
    }
    const releaseId = release.id;

    // 2. 列出旧 asset；同名者在上传前删除（覆盖替换策略）。
    const existingAssets = await listReleaseAssets(opts, cleanToken, releaseId);
    const remaining = [...existingAssets];

    // 3. 逐个上传；manifest.json 与 SHA256SUMS.txt 排在最后。
    for (const asset of staged.uploads) {
      const bodyBuffer = asset.generated
        ? fs.readFileSync(path.join(stagedDir, asset.name))
        : fs.readFileSync(asset.sourcePath);

      // 校验读取到的字节与暂存计划一致，避免上传期间本地文件被替换。
      if (bodyBuffer.length !== asset.size || sha256Hex(bodyBuffer) !== asset.sha256) {
        throw new PublishError(`上传前校验失败: ${asset.name} 的本地内容在发布过程中发生变化`);
      }

      const stale = remaining.filter((old) => old && old.name === asset.name);
      for (const old of stale) {
        console.log(`删除同名旧 asset: ${old.name} (id=${old.id})`);
        await deleteAsset(opts, cleanToken, old);
        const idx = remaining.indexOf(old);
        if (idx !== -1) remaining.splice(idx, 1);
      }

      const uploaded = await uploadAsset(opts, cleanToken, releaseId, asset, bodyBuffer);
      remaining.push(uploaded);
      console.log(
        `已上传: ${asset.name} (${formatBytes(asset.size)}, SHA256 ${asset.sha256}) -> ${asset.downloadUrl}`
      );
    }

    // 4. 只有全部上传成功后才覆盖本地 release/ 文件。
    commitStagedFiles(stagedDir, releaseDir);

    console.log('');
    console.log('发布成功。');
    console.log(`Release 页面: ${releasePageUrl(opts.repo, opts.tag)}`);
    console.log(`HWT 下载地址: ${assetDownloadUrl(opts.repo, opts.tag, PRIMARY_ASSET)}`);
    console.log(`manifest.json 下载地址: ${assetDownloadUrl(opts.repo, opts.tag, MANIFEST_NAME)}`);
    console.log(`SHA256SUMS.txt 下载地址: ${assetDownloadUrl(opts.repo, opts.tag, CHECKSUMS_NAME)}`);
    console.log(`已更新本地文件: ${manifestPath}`);
    console.log(`已更新本地文件: ${path.join(releaseDir, CHECKSUMS_NAME)}`);
    console.log(`published_at: ${staged.now}`);
    console.log(`manifest.json: ${formatBytes(staged.manifestSize)}, SHA256 ${staged.manifestSha}`);
  } finally {
    if (stagedDir) {
      try {
        fs.rmSync(stagedDir, { recursive: true, force: true });
      } catch {
        // 临时目录清理失败不影响发布结果。
      }
    }
  }
}

async function run(opts) {
  const releaseDir = path.resolve(process.cwd(), opts.releaseDir);
  let dirStat;
  try {
    dirStat = fs.statSync(releaseDir);
  } catch {
    throw new PublishError(`发布目录不存在: ${releaseDir}`);
  }
  if (!dirStat.isDirectory()) throw new PublishError(`发布路径不是目录: ${releaseDir}`);

  const { manifest, manifestPath } = loadManifest(releaseDir);
  const { assets, managedInManifest } = collectAssets(releaseDir, manifest, opts.repo, opts.tag);
  const title = resolveTitle(opts, manifest);
  const bodyInfo = resolveBody(opts, manifest, opts.repo, opts.tag);
  const staged = buildStaged(opts, releaseDir, manifest, assets);

  if (opts.mode === 'dry-run') {
    printPlan(opts, releaseDir, title, bodyInfo, staged, managedInManifest);
    return;
  }

  await executePublish(opts, releaseDir, manifestPath, title, bodyInfo.body, staged);
}

async function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`参数错误: ${err.message}`);
    console.error('使用 --help 查看用法。');
    process.exitCode = 2;
    return;
  }

  if (opts.help) {
    console.log(HELP);
    return;
  }

  try {
    await run(opts);
  } catch (err) {
    // 仅执行模式才读取令牌用于错误信息脱敏；dry-run 完全不触碰 GITHUB_TOKEN。
    const tokenForRedaction = opts.mode === 'execute' ? process.env.GITHUB_TOKEN : undefined;
    const message = redact(err && err.message ? err.message : String(err), tokenForRedaction);
    console.error(`错误: ${message}`);
    process.exitCode = 1;
  }
}

main();
