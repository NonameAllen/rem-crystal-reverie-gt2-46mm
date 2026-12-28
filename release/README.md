# 雷姆·晶蓝幻梦（Rem Crystal Reverie）— 华为 Watch GT2 46mm 表盘

版本 1.0.0 ｜ 适用设备：华为 Watch GT2 46mm（HWHD02，454×454 圆形屏） ｜ 表盘固件版本：2.5.1

本目录是「Rem Crystal Reverie - Huawei Watch GT2 46mm watch face」的本地发布包。表盘主文件为 `Rem_Crystal_Reverie_GT2_46mm.hwt`，面向华为 Watch GT2 46mm（HWHD02，454×454）制作；**尚未在本项目经过 GT2 46mm 真机验证**，安装前请阅读下文限制与校验说明。预览图仅用于展示效果。

## 重要：不要解压或改名

- **不要解压**：`.hwt` 本身就是 ZIP 容器，解压后的文件夹无法作为表盘安装。
- **不要改名**：请保持文件名 `Rem_Crystal_Reverie_GT2_46mm.hwt` 原样。改名会改变文件标识，也与下面的 SHA256 校验值不符。
- 只安装 `.hwt` 文件本身；`preview*.png`、`README.md`、`manifest.json`、`SHA256SUMS.txt` 仅供查看与校验，不需要放进手表。

## 文件清单

### 安装文件与预览图

| 文件 | 大小（字节） | SHA256（大写） | 说明 |
| --- | ---: | --- | --- |
| `Rem_Crystal_Reverie_GT2_46mm.hwt` | 648006 | `C913A13D384CB9C4EFA712F1A65E300365B32626F2541D0B0A2C2D26E8364230` | 表盘安装包，唯一需要安装到手机/手表的文件 |
| `Rem_Crystal_Reverie_preview.png` | 1046441 | `EC01186B0C269E98C97B3EBC9D8C305F22AC13EDEECDA0AD8FE19F3FEB4CCC45` | 960×960 预览图（数字为示意值） |
| `Rem_Crystal_Reverie_preview_454.png` | 281003 | `36368DB08957455108890EF654E20C4440640D8B14D6D3BC8CF3DA322C8B72D5` | 454×454 实际尺寸预览图（数字为示意值） |

### 发布辅助文件

| 文件 | 说明 |
| --- | --- |
| `README.md` | 本说明文档 |
| `manifest.json` | 发布元数据（设备、文件大小、SHA256、校验结论、上传状态等） |
| `SHA256SUMS.txt` | 标准 `HASH  filename` 校验和清单，覆盖上述 HWT、两张预览图、README.md 与 manifest.json |

`README.md`、`manifest.json` 自身的 SHA256 记录在 `SHA256SUMS.txt` 中。

## 适用设备与禁止事项

- **仅适用于华为 Watch GT2 46mm**：屏码 `HWHD02`，分辨率 454×454，圆形屏。
- **严禁用于华为 Watch GT2 42mm**：屏码 `HWHD01`，分辨率 390×390，与本表盘不兼容。
- **严禁用于其他分辨率或屏码的手表**（包括但不限于其他 GT 系列型号）。GT2e / GT2 Pro 即使屏码相近也未经本项目验证，请勿直接使用。
- 刷入不匹配的表盘可能导致无法显示、被系统拒绝或需要恢复出厂设置，风险自负。

## Android 安装方法

### 方式一（优先）：Gadgetbridge → File Installer / 安装器

1. 在 Android 手机上安装并打开 **Gadgetbridge**，完成与手表的配对与连接。
2. 在 Gadgetbridge 中找到 **File Installer（文件安装器 / 安装器）** 入口（不同版本菜单名称和位置可能略有差异）。
3. 选择本目录中未经解压、未经改名的 `Rem_Crystal_Reverie_GT2_46mm.hwt` 进行安装。
4. 安装完成后，在手表表盘列表中查找并选择 **Rem Crystal Reverie / 雷姆·晶蓝幻梦**。

> Gadgetbridge 对华为 GT2 系列的表盘安装能力取决于 Gadgetbridge 版本、手表固件与手机系统，并非所有组合都可用。若找不到 File Installer 入口、安装失败或安装后手表不显示该表盘，请改用方式二或更新 Gadgetbridge 后再试。

### 方式二（备选）：Huawei Health 本地主题路径

> 以下做法**来自参考项目**，并非本项目在真机上的实测步骤。不同 **Huawei Health（华为运动健康）版本、手机系统与地区** 的可用性不一：入口可能不存在、菜单路径可能不同，或系统拒绝加载本地表盘文件。

1. 将 `Rem_Crystal_Reverie_GT2_46mm.hwt` 原样复制到手机本地存储（例如 `Download` 目录），不要解压或改名。
2. 打开 Huawei Health（华为运动健康）→ 设备 → 表盘 → 查找「本地表盘 / 自定义 / 从文件安装」一类入口（具体名称与位置随版本、地区变化）。
3. 在文件选择器中选中 `Rem_Crystal_Reverie_GT2_46mm.hwt` 并安装；完成后在手表表盘列表中切换。
4. 如果当前版本没有对应入口，请不要通过解压、改名或修改文件的方式绕过——这不会让表盘变得可用，只会让文件失去校验依据。

## SHA256 校验

安装前建议核对文件完整性。校验值与 `SHA256SUMS.txt` 一致，均使用大写十六进制：

```text
C913A13D384CB9C4EFA712F1A65E300365B32626F2541D0B0A2C2D26E8364230  Rem_Crystal_Reverie_GT2_46mm.hwt
EC01186B0C269E98C97B3EBC9D8C305F22AC13EDEECDA0AD8FE19F3FEB4CCC45  Rem_Crystal_Reverie_preview.png
36368DB08957455108890EF654E20C4440640D8B14D6D3BC8CF3DA322C8B72D5  Rem_Crystal_Reverie_preview_454.png
```

### 在 Android 上用 Termux 校验

```bash
# 如提示找不到 sha256sum，可先执行：pkg install coreutils
termux-setup-storage
# 进入存放本发布包的目录（按实际下载位置调整）
cd ~/storage/downloads/rem-crystal-reverie-release
sha256sum Rem_Crystal_Reverie_GT2_46mm.hwt
# 或一次性校验本目录全部文件（需与本说明、manifest.json 位于同一目录）
sha256sum -c SHA256SUMS.txt
```

`Rem_Crystal_Reverie_GT2_46mm.hwt` 的 SHA256 应为：`C913A13D384CB9C4EFA712F1A65E300365B32626F2541D0B0A2C2D26E8364230`。

### 用手机校验工具校验

也可使用文件管理器自带的校验功能或任意哈希校验 App（选择 SHA-256），计算 `.hwt` 文件的摘要并与上面的值逐字符比对（忽略大小写差异也可以，但本项目统一输出大写）。

### 在电脑上校验（可选）

```powershell
Get-FileHash .\Rem_Crystal_Reverie_GT2_46mm.hwt -Algorithm SHA256
```

```bash
sha256sum Rem_Crystal_Reverie_GT2_46mm.hwt
```

## 功能与已知限制

- **仅 GT2 46mm**：`HWHD02`，454×454 圆形屏；禁止用于 GT2 42mm（`HWHD01`，390×390）或其他分辨率，详见上文「适用设备与禁止事项」。
- **第一版布局还原**：顶部居中日期 + 大号白色 `HH:MM`（Segoe UI Regular 400，68px，描边 1.4、柔光，无方框）；左侧步数圆形 HUD 圆心 `(68,232)`（顶部 y=178，保留背景 Re:Zero 标题），内含两只分离脚印图标 + 5 位数字 + 中文 `步数`；右侧心率圆形 HUD 圆心 `(386,232)`，与左侧关于屏幕中线 `x=227` 精确对称，内含心形图标 + 3 位数字 + 中文 `心率`（淡粉色进度环）；左下天气 HUD 圆心 `(158,404)`、R=28，内容从上到下为 **天气图标 → 温度 `18℃`（11×16 数字、`℃` 12px）→ 天气文字 `多云`**；底部中间电量 HUD 圆心 `(255,404)`、R=28，内容从上到下为 **竖置电池图标 → 电量 `78%`**。天气与电量分成两个独立圆形 HUD，电量不再放在右下角。
- **背景与动态数据**：背景使用用户提供的干净 1254×1254 雷姆原画（未重裁切、未重新生成，无旧 UI，无需遮罩；Re:Zero 标题/日文副标题、链条、玫瑰、伸手均保留）。时间 59–62、日期 51/70/71、星期 52、步数 0/161、心率 2/157、电量 9、温度 4（2 位 11×16 数字 + 8×16 负号图 + 12px 静态 `℃`）、天气图标 53（11 张 18×18 图标，data_type 21）均为动态值码。天气数值依赖手机/华为运动健康同步到手表；没有天气文字值码，故 `多云` 为静态背景文字；竖置电池图标同为静态背景图形。月份 13 图（1–12）、星期 8 图（1–7=周一至周日）；圆弧 center_point 为图片内坐标 (54,54)。
- **无 AOD**：未包含息屏常亮（Always-On Display）模式。
- **尚未经过 GT2 46mm 真机验证**：当前仅在构建环境中完成了格式级检查（ZIP/CRC、华为二进制容器、图片编码、布局与值码、预览图等），未在 Android 手机与实体 GT2 46mm 上实际安装、显示或验证实时数据刷新。
- **格式校验结果**：40 项通过（PASS）、2 项显式警告（WARN）、0 项失败（FAIL），结论为 `PASS_WITH_WARNINGS_FORMAT_ONLY`。两项警告分别是「未进行真机验证」与「天气数据依赖手机同步且未真机验证」。完整报告见 `docs/COMPATIBILITY_REPORT.md`（仓库内）与 `docs/verification.json`。
- **预览数字为示意**：预览图中的时间、日期、步数、心率、电量、温度与天气图标均为渲染用示例值（例如 时间 15:51、日期 12/22、8264 步、心率 72 次/分、电量 78%），仅用于展示版式，不代表实际佩戴时的实时数据；实际显示由手表实时数据驱动（时间、日期、星期、步数、心率、电量、温度、天气图标及步数/心率进度弧均为动态值码）。
- 表盘支持点击步数、心率、电量小组件跳转到手表对应应用（点击目标 `tapApp` 为 10 / 11 / 17，不是数据值码），实际跳转行为取决于手表固件且未真机验证。

## 发布状态

- **当前仅本地生成、尚未上传云端，因此没有下载 URL**。
- 因此 `manifest.json` 中 `download_url` 与 `release_url` 均为 `null`，`published` 为 `false`，`publish_status` 为 `local_only_not_uploaded`，`files` 中每一项的 `download_url` 同样为 `null`。
- 上传脚本为 `scripts/publish.js`（需在仓库根目录运行，并设置环境变量 `GITHUB_TOKEN`）。**只有执行上传后**，`manifest.json` 中才会出现稳定 HTTPS 地址。
- 请勿手动向 `manifest.json` 填入任何未经验证的链接。

## 构建与校验信息

- 项目：Rem Crystal Reverie - Huawei Watch GT2 46mm watch face
- 表盘标题：Rem Crystal Reverie（雷姆·晶蓝幻梦）
- 发布版本：1.0.0
- 构建时间（UTC）：2026-12-28T09:24:19.638Z
- 表盘文件：`Rem_Crystal_Reverie_GT2_46mm.hwt`，648006 字节，SHA256 `C913A13D384CB9C4EFA712F1A65E300365B32626F2541D0B0A2C2D26E8364230`
- 校验结论：`PASS_WITH_WARNINGS_FORMAT_ONLY`（40 PASS / 2 WARN / 0 FAIL）
- 硬件验证：未进行；天气支持：是（值码 4/53，依赖手机同步）；AOD：无

生成时间以 `manifest.json` 中的 `built_at`（来自 `docs/build-metadata.json`）为准；本发布包内容由 `scripts/make-release.js` 确定性生成。
