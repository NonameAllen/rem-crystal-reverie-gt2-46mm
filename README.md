# 雷姆·晶蓝幻梦（Rem Crystal Reverie）— 华为 Watch GT2 46mm 表盘

> **尚未经过 GT2 46mm 真机验证**；以下结论来自格式级校验（**40 PASS / 2 WARN / 0 FAIL**，`PASS_WITH_WARNINGS_FORMAT_ONLY`）。本表盘是一个**全新的独立表盘**，使用用户提供的干净雷姆原画作背景，按样例图布局复刻，文件名、标题、图标与资源均与旧版 `Rem Blue Fantasy` 区分。

- 新表盘名：**Rem Crystal Reverie / 雷姆·晶蓝幻梦**
- 安装包：`Rem_Crystal_Reverie_GT2_46mm.hwt`
- 背景原画：`input/background_clean_1254.png`（用户提供的 `abf7ce8b-15ef-41bd-b428-e1c8c71daac9.png`，1254×1254，**干净无旧 UI，无需遮罩**）
- 复刻参考：`input/sample_preview_1254.png`（用户提供的 `700993b2-5a82-418c-9aef-59770f721127.png`）
- GitHub 仓库：https://github.com/NonameAllen/rem-crystal-reverie-gt2-46mm

## 表盘设计

- **顶部**：日期 `12/22 周一` + 大号白色时间 `15:51`（Segoe UI Regular 400，68px，描边 1.4、青色柔光 blur 4），顶部居中，无方框/胶囊，文字后加无边框柔和深色光晕保证可读性；时间位于 y=45–101，不遮挡人物面部。
- **左侧步数 HUD**：圆心 `(68,232)`（顶部 `y=178`，保留背景 `Re:Zero` 标题/日文副标题）；圈内为 **脚印图标（16×16：两只完全分离的脚印，每只脚为单条闭合脚掌轮廓 + 5 个独立脚趾点，左右镜像错落，无重叠椭圆）+ 5 位数字 + 中文 `步数`**；半透明深蓝玻璃面板 + 冰蓝色进度环，外圈为实时进度弧。
- **右侧心率 HUD**：圆心 `(386,232)`（顶部 `y=178`），与左侧关于屏幕中线 `x=227` 精确对称；圈内为 **简易心形图标 + 3 位数字 + 中文 `心率`**；半透明深蓝玻璃面板 + 淡粉色进度环，与左侧同尺寸/同视觉重量。
- **左下天气 HUD**：圆心 `(158,404)`、半径 28 的精致磨砂玻璃圆章，内容从上到下为 **天气图标 → 温度 `18℃` → 天气文字 `多云`**：天气图标使用值码 53（11 张 18×18 图标），温度使用值码 4（**缩小为 11×16 数字** + 8×16 负号图 + **12px 静态 `℃`**），容器 `data_type=21`；依赖手机同步天气到手表。GT2 无天气文字值码，`多云` 为静态背景文字（位于 `(158,423)`，字号 10px）。
- **底部中间电量 HUD**：圆心 `(255,404)`、半径 28 的精致磨砂玻璃圆章，内容从上到下为 **竖置电池图标（中心 `(255,393)`，顶部电极 + 竖向电池身 + 3 格横向电量条）→ 动态电量（值码 9，3 位数字）+ 静态 `%`**；电池图标为静态背景图形，百分比实时。天气与电量分成两个独立圆形 HUD，电量不再放在右下角。
- **底部布局说明**：天气 HUD 回到左下（圆心 158,404），电量 HUD 回到参考图 A 的底部中间（圆心 255,404，对应参考图 A 电池圆环中心 255,402）；两个圆章均为细发光渐变圆环（白/冰蓝/淡紫 conic 渐变，2.2px，带柔光）、轻磨砂玻璃底、内圈细线、高光/反光弧与 4 枚小菱形冰晶，内容居中留出呼吸感。
- **无 `STEPS` / `BPM` 英文、无方框/胶囊/“示意”小字、无 AOD**。
- 月份值码 51 使用 **13 张图**（索引 0 占位，1–12 = 01–12 月）；星期值码 52 使用 **8 张图**（索引 0 占位，1–7 = 周一–周日）。
- 步数/心率圆弧 `center_point` 为**图片内坐标 `(54,54)`**（108×108 圆弧图），半径 43、线宽 6、0°–360°。
- 背景为干净原画，仅缩放至 454×454 并添加柔和光晕/玻璃圆盘/图标/文字；中央面部保护区 `(150,130,154,180)` 压缩前叠加差异为 **0**。

## 交付物

| 文件 | 大小（字节） | SHA256（大写） |
| --- | ---: | --- |
| [release/Rem_Crystal_Reverie_GT2_46mm.hwt](release/Rem_Crystal_Reverie_GT2_46mm.hwt) | 648,006 | `C913A13D384CB9C4EFA712F1A65E300365B32626F2541D0B0A2C2D26E8364230` |
| [release/Rem_Crystal_Reverie_preview.png](release/Rem_Crystal_Reverie_preview.png) | 1,046,441 | `EC01186B0C269E98C97B3EBC9D8C305F22AC13EDEECDA0AD8FE19F3FEB4CCC45` |
| [release/Rem_Crystal_Reverie_preview_454.png](release/Rem_Crystal_Reverie_preview_454.png) | 281,003 | `36368DB08957455108890EF654E20C4440640D8B14D6D3BC8CF3DA322C8B72D5` |
| [release/README.md](release/README.md) | 10,265 | `58E8439103082098A2DC2F24907FF03213665A149DEDA2AA55BE000D81A412A8` |
| [release/manifest.json](release/manifest.json) | 2,277 | 见 `release/SHA256SUMS.txt` |

`dist/` 为本地构建输出目录（与 `release/` 字节一致），不纳入仓库；在本地执行 `npm run build` 会重新生成。`release/SHA256SUMS.txt` 覆盖上述 5 个文件。

```text
构建时间（UTC）  2026-12-28T09:24:19.638Z
校验时间（UTC）  2026-12-28T09:24:19.871Z
校验结果         PASS_WITH_WARNINGS_FORMAT_ONLY（40 PASS / 2 WARN / 0 FAIL）
```

## 设备与布局

- 设备：华为 Watch GT2 46mm，屏码 `HWHD02`，454×454 圆形屏，表盘版本 `2.5.1`。
- **GT2 42mm（HWHD01，390×390）严禁使用**；GT2e / GT2 Pro 虽屏码相近但未验证。
- 底图：`input/background_clean_1254.png`（1254×1254，SHA256 `DAF0E2660C3120C9CA5AFC416C61675C21657987AAD751F0967EE176707F834A`）高质量缩放到 454×454。
- 面部保护区 `(150,130,154,180)`：压缩前差异 0；背景 RLE 展平（容差 16）后 18,899/27,720 像素轻微变化，平均最大通道差 3.5184，最大 12。

| 元素 | 值码 | 位置/说明 |
| --- | ---: | --- |
| 时间 | 59 / 60 / 61 / 62 | 4 个 digit 图层 40×56，`y=45`，x=142/182/232/272；静态冒号点 (227,64)/(227,82) |
| 月份 | 51 | 13 张图（1–12 月），`(172,21) 27×20` |
| 日期 | 70 / 71 | 日十位 4 张、日个位 10 张，`(212,21)/(224,21) 12×20` |
| 星期 | 52 | 8 张图（1–7 = 周一–周日），`(243,21) 40×20` |
| 步数 | 0 + 161 | widget `(14,178) 108×108`，tapApp 10；圆环圆心 `(68,232)`；数字 `(36,221) 65×22`（5 位 13×22，中心 y=232）；圆弧 108×108、centre (54,54)、radius 43、lineWidth 6；静态脚印图标 `(68,210)`、`步数` `(68,254)` |
| 心率 | 2 + 157 | widget `(332,178) 108×108`，tapApp 11；圆环圆心 `(386,232)`；数字 `(364,222) 45×20`（3 位 15×20，中心 y=232）；圆弧同上；静态心形图标 `(386,210)`、`心率` `(386,254)` |
| 电量 | 9 | widget `(221,370) 68×68`，tapApp 17；数字 `(232,407) 36×18`（3 位 12×18）+ 静态 `%` `(268,407)`；静态竖置电池图标中心 `(255,393)` |
| 温度 | 4 | 天气 widget `(124,370) 68×68`，data_type 21，tapApp 21；数字 `(163,398) 22×16`（2 位 **11×16**，右对齐，负号图 **095**）；静态 `℃` 中心 `(168,406)`（12px） |
| 天气图标 | 53 | 11 张 18×18 图标，`(149,379)`；下方为温度 `(163,398)` 与静态 `℃` `(168,406)`，最下方为静态天气文字 `多云` `(158,423)`；依赖手机同步天气 |

**图片资源（1 起始编号，共 105 张，全部 ARGB8888 `0x8888`）：** `001` 缩略图 250×250；`002` 背景 454×454；`003–012` 时间 40×56；`013–022` 日期 12×20；`023–035` 月份 13 张 27×20；`036–043` 星期 8 张 40×20；`044–053` 电量小数字 12×18；`054–063` 步数数字 13×22；`064–073` 心率数字 15×20；`074–083` 温度数字 11×16；`084–094` 天气图标 11 张 18×18；`095` 温度负号图 8×16；`096–099` 透明默认图（blankStep/blankSteps/blankMedium/blankTemp）；`100–101` 圆弧 108×108；`102–105` 四个 widget 透明预览图（108×108、108×108、68×68、68×68）。

## 体积与校验

- 图片数据 `dataBytes=673,444` < 706,560（690 KiB），余量 33,116 字节；最大单图 433,276 < 702,464（686 KiB）；HWT 648,006 < 819,200（800 KiB）。
- `layoutBytes=1147`、`tableBytes=752`、105 张图片、20 个元素、15 个动态值码（0,2,4,9,51,52,53,59,60,61,62,70,71,157,161）。
- 校验：**40 PASS / 2 WARN / 0 FAIL**。两项 WARN：未在实体 GT2 46mm 真机验证；天气值码 4/53 依赖手机同步天气且未真机验证。

## 构建与校验

环境：Node.js 24（Windows x64），`npm install` 安装 `@napi-rs/canvas` 与 `pngjs`；字形使用 Windows 字体（Segoe UI / Microsoft YaHei），缺字体回退会改变字形与最终哈希。

```powershell
npm install
npm run build   # 构建 HWT + 独立校验 + 生成 release/
npm run verify  # 仅重新校验
```

上传 GitHub Releases（默认 dry-run，不联网）：

```powershell
node scripts/publish.js --dry-run --repo NonameAllen/rem-crystal-reverie-gt2-46mm --tag v1.0.0
$env:GITHUB_TOKEN = "ghp_xxx"
node scripts/publish.js --execute --repo NonameAllen/rem-crystal-reverie-gt2-46mm --tag v1.0.0
```

## Android 安装

1. 下载 `Rem_Crystal_Reverie_GT2_46mm.hwt`（**不要解压、不要改名**）。
2. 推荐使用 **Gadgetbridge → File Installer / 安装器** 选择该文件安装；备选 Huawei Health 本地表盘入口（版本/地区可用性不一）。
3. 在手表表盘列表选择 **Rem Crystal Reverie / 雷姆·晶蓝幻梦**。

## 已知限制

- 未在实体 GT2 46mm 上验证；安装后请检查布局、旧无残影（背景本身无 UI）、圈内图标/文字、圆弧、天气同步与点击跳转。
- 天气数值依赖手机/华为运动健康同步天气到手表；无天气文字值码，仅显示图标；图标 53 的 11 种索引语义按已验证 Kanagawa 表盘（1–2 晴、5–6 雨、其余多云/阴）。
- 温度负号图片与 2 位数字排布、圆弧方向、数字居中/前导位、小组件点击需真机确认。
- 无 AOD；GT2 42mm 不兼容；仅本地构建/已上传仓库，Release 下载地址见仓库页面。

## 仓库大文件分片

由于上传所用网络代理限制单次请求约 64 KB，以下大文件以 64 KB 分片保存：

- 安装包与预览图分片位于 `release/parts/`（`parts.json` 记录大小、SHA256 与分片列表）；根目录 `download.html` 可在手机/电脑浏览器中自动读取片段、合并、校验 SHA-256 并下载 `.hwt`（GitHub Pages：https://nonameallen.github.io/rem-crystal-reverie-gt2-46mm/）。
- 输入原画 `input/background_clean_1254.png` 与 `input/sample_preview_1254.png` 分片位于 `large-files/`（`manifest.json` 记录原始路径、大小、哈希与分片）。

克隆仓库后可在仓库根目录执行 `pwsh scripts/restore-large-files.ps1` 还原全部大文件并校验 SHA256；也可以直接使用下载页获取安装包，无需手动拼接。

## 致谢与许可

- 代码 MIT；HWT 编辑核心来自 [404foundOwO/huawei-watchface-editor](https://github.com/404foundOwO/huawei-watchface-editor)（commit `b7de0c6`，MIT）；格式经验参考 [Silenttttttt/hwt-gt2e](https://github.com/Silenttttttt/hwt-gt2e)。
- 背景原画与样例图来自用户提供；本项目与华为无关联，相关商标归其权利人所有。
