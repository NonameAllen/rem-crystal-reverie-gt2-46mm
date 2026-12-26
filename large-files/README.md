# 大文件分片说明

由于上传网络代理限制单次请求约 64 KB，以下大文件以分片保存：

- 安装包与预览图分片位于 `release/parts/`，`parts.json` 记录文件名/大小/SHA256/分片列表；根目录 `download.html` 可在浏览器中自动合并、校验并下载 HWT。
- 输入原画 `input/background_clean_1254.png` 与 `input/sample_preview_1254.png` 分片位于 `large-files/`，`manifest.json` 记录原始路径与哈希。

在仓库根目录运行 `pwsh scripts/restore-large-files.ps1` 可按 `large-files/manifest.json` 还原全部大文件并校验 SHA256。
