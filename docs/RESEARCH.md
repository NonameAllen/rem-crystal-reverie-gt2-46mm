# 研究记录：Rem Crystal Reverie（HWHD02）表盘实现

## 1. 参考项目与格式依据

- 404foundOwO/huawei-watchface-editor（MIT，commit `b7de0c6`）：`core.js` 用于构建 HWT；`FORMAT.md` 记录 HWT 容器、RLE 图片、布局与值码。本项目通过 `vendor/huawei-watchface-editor/` 复用。
- Silenttttttt/hwt-gt2e（commit `cd72dd9`）：GT2e 模板替换、RLE、690 KiB body / 686 KiB 单图安全经验值。
- 值码与编码依据：
  - dotMavriQ/hammerbird `docs/FORMAT.md`、`hammerbird.py`：Band 8/9/10 实测值码 4（温度）、53（天气图标 11 张）、51 月份 1–12 共 13 张、52 星期 1–7 共 8 张。
  - dzulfikar08/joyofit（`packages/hwt` 与 fixtures）：真实 Fit 4 Pro/GT 表盘的 `Arc_Res.center_point` 为图片内坐标；`Combined_Res` 字段 6 `res_sign`；天气容器 `data_type=21`。
  - menezesx2k26-byte/lab-band8-kanagawa-watchface `docs/widget-map.json`：fara-watch-spec-1.0 值码表（temperature 4、weather 53）。
- 真机问题经验（来自旧版迭代）：月份 51 必须 13 张图、星期 52 必须 8 张图；圆弧 center_point 必须为图片内坐标；旧版底部时间/顶部信息布局的真机反馈已记录在旧仓库，不在本表盘沿用。

## 2. 本表盘方案

- **独立命名**：`Rem Crystal Reverie / 雷姆·晶蓝幻梦`，文件 `Rem_Crystal_Reverie_GT2_46mm.hwt`，独立文件夹 `rem-crystal-reverie/` 与独立 GitHub 仓库，避免与旧版 `Rem Blue Fantasy` 同名。
- **背景**：使用用户提供的干净 1254×1254 原画 `input/background_clean_1254.png`（SHA256 `DAF0E2660C3120C9CA5AFC416C61675C21657987AAD751F0967EE176707F834A`），缩放到 454×454；因原画无 UI，不需要旧版那种遮罩。
- **复刻布局**：参考 `input/sample_preview_1254.png`：
  - 顶部日期 `12/22 周一` + 大号白色 `15:51`（Segoe UI Regular 400，68px，描边 1.4、柔光 blur 4）；
  - 左侧步数 HUD 圆心 `(68,232)`（顶部 `y=178`，保留背景 `Re:Zero` 标题/日文副标题）：圈内脚印图标 + 5 位数字 + `步数`，半透明深蓝面板 + 冰蓝进度环；
  - 右侧心率 HUD 圆心 `(386,232)`，与左侧关于屏幕中线 `x=227` 精确对称：圈内心形图标 + 3 位数字 + `心率`，淡粉色进度环；
  - 左下天气 HUD（R=28，圆心 `(158,404)`，精致磨砂玻璃圆章）内容从上到下：动态天气图标 `(149,379)` 18×18（值码 53）→ 动态温度（值码 4，11×16 数字，右对齐右锚点 x=163，y=398，负号图 8×16）+ 静态 `℃` `(168,406)`（12px）→ 静态天气文字 `多云` `(158,423)`；
  - 底部中间电量 HUD（R=28，圆心 `(255,404)`，同样式圆章）内容从上到下：静态竖置电池图标（中心 `(255,393)`，顶部电极 + 竖向电池身 + 3 格横向电量条）→ 动态电量（值码 9，数字 `(232,407)` + 静态 `%` `(268,407)`）。
- 背景只添加柔和深色光晕（提高亮背景文字可读性）、玻璃圆盘、简易图标与静态文字；面部保护区 `(150,130,154,180)` 压缩前叠加差异 0。
- 圆弧 108×108、半径 43、线宽 6、center_point (54,54)，值码 161/157；步数/心率/电量/天气容器 data_type 分别为 10/11/17/21。
- 月份 51 用 13 张图（1–12 月），星期 52 用 8 张图（1–7=周一–周日）；温度 4 用 2 位 11×16 数字 + 8×16 负号图 + 12px 静态 `℃`；天气 53 用 11 张 18×18 图标。GT2 HWT 没有天气文字值码，`多云` 为静态背景文字（预览 SAMPLE.weather=4 对应多云图标）；电池图标同为静态背景图形（竖置），电量百分比为动态值码 9。

## 3. 产物与校验

- 产物：`dist/Rem_Crystal_Reverie_GT2_46mm.hwt`，**648,006 字节**，SHA256 `C913A13D384CB9C4EFA712F1A65E300365B32626F2541D0B0A2C2D26E8364230`。
- 105 张图片、20 个元素、15 个动态值码；布局 1147 字节、图片表 840 字节、图片数据 673,444 字节；HWT 648,006 字节（均低于保守预算）。
- 校验：**40 PASS / 2 WARN / 0 FAIL**（`PASS_WITH_WARNINGS_FORMAT_ONLY`）；两项 WARN 为未真机验证、天气依赖手机同步且未真机验证。
- 未在实体 GT2 46mm 上验证；亮背景可读性、遮罩无需、圆弧/天气/图标/负号/点击等均需真机确认。
