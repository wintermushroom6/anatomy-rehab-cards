# 功能解剖学与体态康复 · 4 周学习闪卡

零外部重依赖、纯原生 HTML/CSS/JS 的移动端离线闪卡工具，专为单手刷卡记忆「功能解剖学与体态康复」核心术语设计。

## 特性
- **数据与界面分离**：全部词条存放在 `data/anatomy_terms.json`（已内置 20 条种子数据，覆盖运动平面、方位术语、动作术语及肩带/核心基础肌群），后续扩充只需维护 JSON。
- **零构建依赖**：无 React / Vue / npm / 打包工具，打开即用，体积轻盈秒开。
- **PWA 离线可用**：内置 `manifest.json` 与 `sw.js`（静态资源缓存优先 + 词库 JSON 网络优先回退缓存），可添加到手机主屏幕离线浏览。
- **移动端单手交互**：默认深色高对比度主题，翻卡 / 查看答案 / `不会-模糊-已掌握` / 上下题全部位于屏幕下半区大按钮区；支持按 `全部 / 错题 / 未核对 / 分类` 筛选及轻滑切题。
- **本地持久化与防误触**：进度、错题次数、「已校对」开关与本地移除记录保存在 `localStorage`；任何移除、清空进度或全部重置均带二次确认弹窗。
- **纯文本 / Markdown 兜底导出**：支持按 `当前筛选 / 错题 / 全部` 一键预览、复制或下载 `.md` / `.txt` 复习单。
- **美式发音**：点击「朗读美音」或「朗读例句」即可调用浏览器原生 `en-US` 语音朗读（无第三方依赖）。

## 数据字段（`data/anatomy_terms.json`）
每条记录包含：`id`、`term`、`ipa_us`、`cn_name`、`roots`、`category`、`origin`、`insertion`、`action`、`synergy_antagonist`、`rehab_note`、`example_en`、`verified`。

## GitHub Pages 自动部署
推送到 `main` 分支会触发 `.github/workflows/deploy.yml`：
1. 自动校验 `data/anatomy_terms.json`（JSON 语法 + 必填字段 + `id` 唯一性 + `verified` 布尔值）与 `manifest.json`；
2. 校验 `app.js` 与 `sw.js` 语法；
3. 自动部署到 GitHub Pages。

> 注意：GitHub 对**私有仓库**开启 Pages 通常需要 GitHub Pro / Team / Enterprise 订阅；如果当前账户为免费版，可在仓库 Settings 中改为 Public 后启用 Pages（Source 选择 `GitHub Actions`）。
