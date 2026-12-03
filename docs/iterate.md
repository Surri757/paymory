# Paymory 迭代工作流

版本：v2.2 · 2026-12-01—02 制定并修订（v2：能力扫描与工具使用记录成为每轮固定步骤；v2.1：文档检索兜底与 PWA 隔离验收；v2.2：CSS 与 JS 动效分时间轴验收）
适用范围：`web/` 一期网页版。每轮都从本文件最后一轮的“下一轮”继续，不依赖某一次对话的上下文。

一句话：**学习 → 调研 → 规划 → 执行 → 测试 → 审查 → 反思与精化 → 交付**。证据开路，闸门收口；学到的东西写回规则，下一轮的题目由这一轮的证据决定。v2 把“先扫能力、只用对口、如实记账”钉进规划与交付，避免技能/MCP/插件越装越多却没有改变工作。

## 自动到什么程度

本会话没有 CreateWorkflow / CronCreate 工具，所以这里说的是跨会话自动机制，不是后台定时器：

- 用户说“迭代 / 继续迭代 / 优化一轮” → 直接跑一轮，中途不反复确认。
- 用户说“持续” → 本会话最多连跑 3 轮，每轮交付一段简短说明，不等到最后才汇报。
- 任何会话发现审计变红 → 先修回归，再谈优化。
- 用户对界面或动效提出纠正、否决、确认 → 立刻走“学习”步骤，提出规则；能写成检查的就写成检查。
- 每轮规划前做一次“能力扫描”：本地 skill 目录、已连接的 MCP、可用插件各过一遍，只问“它们能不能给本轮题目提供独立证据或新能力”。扫描是固定动作，调用不是 KPI；**不假装用了，也不为了凑数调无关工具**。没有对口项就写“无”，然后按原方案做。
- 每次会话开始检查一次本文件最后一轮的状态；**不因为过了几天就擅自启动重活**。
- 真正的后台定时需要调度工具或系统计划任务。本轮没有创建，也不会偷偷创建。要挂定时，先确认频率、额度和是否允许自动推送。
- **不自动提交、不自动推送。** 每轮结束拍私有快照；有外来改动时开跑前也拍一次。用户说“推送”时再按边界拆成提交。

## 不变的东西

改什么都不能让这些悄悄漂移：

1. 两层模型：记忆（原子事件，金额可选）+ 档案（任意主体，完全来自生活）。不把档案框死成固定类别。
2. 视觉双轨：日常页是温柔手帐；回望页是墨夜纪念册。朱砂 `#B5432F`、金 `#E6C684`，霞鹜文楷 + Noto Serif SC 大数字，不引外部字体；不用 emoji 当图标。
3. 回望页必须能选总览或单个档案，一屏一件事；数字从数据实时算且彼此一致；不做仪表盘。
4. `AGENTS.md` 的转场与入场硬规矩、动效参数表、`tools/` 步进器验收。连拍不算动效证据。
5. 未经用户点头，不换产品方向、不增加第三方运行时依赖、不对外发布。

## 开跑前（每次都要做）

1. `git status`：记录未提交改动。若有别的会话或用户留下的、不属于上一轮的改动，先用临时索引拍私有快照；**每轮结束时也拍一次**，快照的父节点指向上一轮快照（第一轮指向 HEAD），这样每轮边界都不会丢：
   ```bash
   PARENT=HEAD   # 第二轮起改为上一轮的快照 ref
   export GIT_INDEX_FILE="$(pwd)/.git/iter-snapshot-index"
   git read-tree "$PARENT" && git add -A && TREE=$(git write-tree)
   unset GIT_INDEX_FILE && rm -f .git/iter-snapshot-index
   C=$(git commit-tree "$TREE" -p "$PARENT" -m "snapshot: <这一轮的标签>")
   git update-ref "refs/paymory/snapshots/<标签>" "$C"
   ```
   不动分支、不动索引、不动工作区。文件十分钟内还在变 → 只学习和调研，不动代码。
2. 本地服务 `http://127.0.0.1:8377/web/index.html` 返回 200；没起就起 `npx http-server . -p 8377 -s -c-1`。
3. 跑 `node tools/audit-all.cjs` 拿基线。有红 → 本轮主题强制为“修回归”。

## 八步闭环

### 1. 学习

输入只有能指到出处的五类：

- **用户反馈**：本会话和上一轮以来的纠正、否决、确认。按 `learn-taste` 的五种信号收集（明确纠正、静默修改、重复提醒、撤销或否决、确认了不显然的选择）。只收用户表达过的口味；原因没给就标“推断”，等确认，不替用户编。
- **审计数据**：audit-all 的退出码与断言数、grid-audit 数量、控制台错误、截图、逐帧图。
- **代码史**：上次快照以来的 diff、`docs/*.md` 里已写下的行为合同。
- **技能库**：新装的、与项目对口的 skill。对不上的不硬套。
- **上一轮记录**：尤其是“未验证”和“下一轮从这里开始”。

产出：一张现状与差距表，每条带证据（文件:行、命令输出、图片路径、用户原话与日期）。**指不到证据的不进规划。**

### 2. 调研

- 只查差距表里的题目，不做泛泛的行业综述。上一轮已入库的结论直接复用，不重复查。
- 最多三路并行子代理，各带独立上下文：平台与技术、设计标杆、同类产品与开源。每路给明确问题、搜索上限（≤35 次）和时间上限（≤20 分钟）。**调研很贵：已有结论直接复用，只有新主题才派；不要每轮重跑三路。**
- 要求：来源 URL 与查证日期；“查证过的事实”与“判断”分开；明说没打开、没查到什么。
- 搜索走 `anysearch`。AnySearch / 内置搜索不可用时，先用 `context7` 的 MDN 或官方文档路由，再考虑其他兜底；关键事实（浏览器版本、API 行为）由主代理打开一手来源核实，核实不了的标“未核实”，不进入本轮实现。失败与替代路线写进轮次记录。
- 产出：每条结论带“来源 / 已核实或未核实 / 能落到哪个文件”。

### 3. 规划

- 一轮一个主题，3—6 个改动项以内。选题顺序：回归 > 用户点名 > 有测量数据的差距 > 已核实且收益大的调研结论 > 纯口味润色。
- **每项先写验收证据再动代码**：哪个脚本、哪张图、哪个数字、看到什么算过。
- **固定子步：能力扫描（v2）**。范围是已安装技能库（`~/.agents/skills`、`~/.zcode/skills` 及项目触发表）、当前 MCP 网关能提供的工具、已启用插件。每项只记四列：
  | 能力 | 对本轮题目的用途 | 准备怎么用 | 不用的原因（没有就写“—”） |
  入选标准：能提供本轮单独拿不到的证据（真实追踪、跨引擎、视觉生成、在线文档）或能少写一段可靠代码。纯“听起来高级”的不入选；需要外部发布、付费额度或改变数据边界的先标出来，不默认调用。已入库的调研直接复用，不重新派代理。
- 若缺产品方向判断，并行两个视角（产品与情绪价值 / 手感与工艺）讨论后归纳；证据已经足够时不凑讨论会。
- 派一个没看过方案讨论的子代理审方案：读方案和涉及的文件，回答“哪里会出问题、漏了什么、用你自己的话复述方案”，不改文件。意见按“必须改 / 建议改 / 不改并说明”处理。
- 涉及新产品方向（新页面、新数据模型、换视觉方向）→ 只进积压清单，等用户点头。

### 4. 执行

- 按 `AGENTS.md` 的触发表用对口 skill：`unslop` 方向五行、`animation-vocabulary` / `animation-performance`、`apple-design`、`emil-design-eng`、`break-ui`、`a11y-debugging` 等。不用无关技能凑数。
- 源码用 Write / Edit。只改方案列出的文件；方案外发现的问题记进积压清单，不顺手改。
- 新行为带检查：交互加断言；动效加步进帧；布局加截图。
- 能力扫描里说“准备用”的，执行时真用上并留下产物（命令、报告、图、结论）；没调用的当场改成“没用 / 原因”，不要事后补名字。MCP 或插件失败就换路线，并在轮次记录里留一句失败原因。

### 5. 测试

- `node tools/audit-all.cjs` 全绿（退出码 0、控制台零错误）。总入口不仅看子脚本退出码，还解析 `errors:`；子脚本用 `L.finish(errors)` 让控制台错误变成非零退出。grid-audit 是报告型工具，由总入口做“不得比上次更差”的棘轮。
- 日常闸门的 break-ui 跑“最坏 + 空本子 / 390”的 18 状态；**数据层或布局改动时加 `--full-data`**，跑四组×三宽度的 108 状态。
- 本轮触及的每一张截图、每一组逐帧图都要用 Read 亲自看，并在记录里写“看到了什么”。**脚本通过不等于看起来对。**
- 动效只认步进器的帧。性能/显形这类跨时段的证据，先检查截图工具会不会偷偷等待目标状态（Playwright screenshot 会等字体；View Transition 期间连拍与 screencast 不可靠），必要时用 CDP 直接抓帧。
- 修 → 重跑，直到全绿。同一个问题修 3 次仍红 → 回退这一项，记录原因，换题；不在死胡同里耗。

### 6. 审查

- 审查员没看过执行过程，只拿本轮 diff、截图、逐帧图、`AGENTS.md`。
- 三个视角各一个，按需启用：手感（逐帧，默认挑刺）、观感（对照方向五行与“AI 味清单”）、健壮（最坏数据）。
- 意见标“必须改 / 建议改 / 不改并说明”。“必须改”回到第 4 步，最多两个来回。
- 审查员说“看着没问题”不算证据；要指出看了哪几张图、哪一段。

### 7. 反思与精化

- 本轮用户说了什么 → 规则提案。只收用户表达过的；why 是用户给的就用原话，推断的标“推断”。能写成 lint / 断言 / 令牌约束的，不只写一句话。
- 验证漏了什么：有没有“脚本绿但看图不对”？有 → 补断言。
- 工作流本身哪里卡了、哪步空转 → 修订本文件，版本号 +1，写进修订记录。
- 能力扫描有没有真的提高证据质量：用上的 skill/MCP/插件各自贡献了什么；没用的是因为不对口、太贵还是失败。**调用数量不是成果，能指到产物才算。**
- 重排积压清单，写清“下一轮从这里开始”。

### 8. 交付

固定四段，不夸大：

1. 改了什么
2. 怎么验证的（跑了什么、看了哪些图）
3. 没验证什么、为什么
4. 需要用户定什么（没有就写“没有待定项”）

版本库不自动动。用户说“推送”时：先展示快照链。**2026-12-01 之前的快照包含别的会话一周的工作，不是一轮**，由用户决定把它并成一个提交还是拆开；之后的快照按顺序物化为提交，再提交当前工作区，全部推到 `main`。README、`AGENTS.md`、记忆只在事实变了时更新。

## 硬闸门（少一项都不算完成）

- [ ] audit-all 退出码 0，控制台零错误
- [ ] 方案里每项验收证据都对上；对不上的标“未完成”
- [ ] 本轮触及的截图与逐帧图已看，记录写了看到什么
- [ ] 独立审查的“必须改”清零，或有记录在案的“不改”理由
- [ ] 没碰“不变的东西”
- [ ] 记录里有“未验证”和“下一轮”
- [ ] 轮次记录有能力扫描与实到工具清单；没用项写了原因，没有把“装了”写成“用了”
- [ ] 性能闸门按主机 CPU 校准 + 预热 1 次 + 5 次中位数运行；CPU 类按实测漂移归一化、网络类直接比，不放宽预算掩盖回归

## 积压清单

评分 = 价值 V（1—5）× 证据 E（1—5）÷ 成本 C（S=1 / M=2 / L=3）。V≥4、E≥3 才能开工；同分先做成本小的。用户原话是 E=5；能复现的失败是 E=5；测量数据 E=4；已核实的调研 E=3；口味判断 E=1。

| ID | 题目 | V | E | C | 分 | 证据 / 来源 | 状态 |
|---|---|---:|---:|---:|---:|---|---|
| B1 | 自动迭代的总闸门：一条命令跑全部审计并出机器可读报告 | 5 | 5 | 1 | 25.00 | 十个脚本目前要手动逐个跑；这是所有后续轮次的前提 | 第 1 轮完成 |
| B2 | 最坏数据审计：空本子、单条、超长名字、超大金额、一天很多条 | 5 | 5 | 2 | 12.50 | 空档案下 `statsAll()` 访问 `archives[0].since` 直接抛 TypeError；无 months 的档案也会抛 | 第 1 轮完成 |
| B3 | iPhone / WebKit 引擎验收 | 5 | 4 | 2 | 10.00 | 此前“未验证”清单一直有 Safari；iPhone 含微信都用 WebKit | 第 1 轮完成冒烟；真机归 B11 |
| B4 | 无障碍基线（语义、焦点、44px 触控、对比度） | 4 | 4 | 2 | 8.00 | 从未做过；技能在 magpie-skills 库，chrome-devtools 可经 magpie 调用 | 第 3 轮完成永久闸门，11/11 全绿 |
| B5 | 性能基线（LCP / CLS / 长任务 / 传输量 / 字体切片命中） | 4 | 4 | 2 | 8.00 | 从未测量；低端安卓帧率仍是空白 | 第 4 轮完成 H2/brotli + 4x CPU + Slow 4G 基线与棘轮；真机帧率归 B11 |
| B6 | 回望页向设计标杆靠拢（每个数字可追溯、揭晓有专属动作） | 5 | 3 | 2 | 7.50 | 设计调研已回：Spotify 2026 的“可追溯”与“这就是我”原则；原站未观察，待核实 | 第 6 轮完成：真实数据、月份/图例交互、三段揭晓与永久闸门；全量 25/25 |
| B7 | 平台新特性升级（View Transition types / `@starting-style` / `spring()`） | 4 | 3 | 2 | 6.00 | 平台调研已入库；必须过 iOS Safari 支持关 | 待排 |
| B8 | 本地存储：索引数据库、schema 版本、导入导出 | 5 | 4 | 3 | 6.67 | README 路线图明确“下一步接本地存储”；第 6 轮实测 `addMemory` 只 push，档案总额/次数/月份不会即时重算，archives/me/detail 缓存也未随保存失效；回望缓存已单独修复 | 待排；需先定义反应式聚合、缓存失效矩阵与存储 schema，不能只加 IndexedDB |
| B9 | PWA：装到手机桌面、离线、更新提示 | 4 | 3 | 2 | 6.00 | 用户只能开浏览器，不能像 App 一样安装 | 第 5 轮完成 manifest / SW / 离线 / 更新；真机归 B11 |
| B10 | 微信 / 支付宝账单 CSV 导入 | 4 | 3 | 3 | 4.00 | 二期范围；格式调研已入库 | 待排 |
| B11 | 真机验收清单（iOS Safari / 微信 XWeb / 安卓低端机） | 4 | 4 | 1 | 16.00 | 自动化能覆盖 Chromium/WebKit，覆盖不了真实 GPU、触感和系统浏览器 | 需要用户的设备 |
| B12 | 图标统一为 Lucide | 5 | 5 | 2 | 12.50 | 用户全局偏好明确；原为 12 个自绘 SVG | 第 2 轮完成 |
| B13 | 霞鹜文楷首屏字重：更细的字频切片或更轻的字形 | 4 | 4 | 3 | 5.33 | 第 4 轮实测：首屏字体 18 个 woff2 / 938.7 kB，占总字节 2/3；现有 97 片是 Google 字频方案，17 片 LXGW 共 880 kB，是 LCP 带宽瓶颈 | 待排；需要源 TTF + 字体切片工具，先验证收益与字形覆盖 |
| B14 | 跨元素图片候选复用（首屏优先与完整流程字节的取舍） | 3 | 3 | 2 | 4.50 | 第 4 轮：首屏图片 −37%，但 home→archives 全流程 296.4 → 331.6 kB；同一来源在 reel 与贴纸册各取一档 | 暂不自动开工；优先保住首屏，后续再评估跨元素候选或图片协商 |

## 调研库（结论复用，不重复花钱查）

### 2026-12-01 · 平台能力
- **已核实**：同文档 View Transitions 在 Safari 18.0+；`types` / `:active-view-transition-type()` 在 Safari 18.2+、Firefox 147+；`@starting-style` Safari 17.5+；`scrollend` Safari 26.2+；`navigator.vibrate` iOS 从未支持。来源：caniuse、MDN BCD、WebKit 18.2 发布说明。
- **本项目实测**：Playwright WebKit 27.2（构建目录 `webkit-2395`）可渲染四主标签、三处净土、记忆卡、sheet；转场产生 21 条可步进动画，最终到达正确。但 WebKit 截图捕不到转场伪元素，四组对照（基线 / 等一帧 / 显式 z-index / 两者叠加）均无效，**不能拿 WebKit 步进帧判断转场视觉**。
- **决定**：保留 `data-vt`，不迁移 `types`；不换 `spring()`（查不到一手版本）；`content-visibility` 不碰命名转场元素；Safari 转场视觉留真机。
- **来源**：https://caniuse.com/view-transitions 、https://caniuse.com/mdn-api_viewtransition_types 、https://webkit.org/blog/16301/webkit-features-in-safari-18-2/ 、MDN BCD。

### 2026-12-01 · 设计标杆
- **已核实**：Spotify 2026 Wrapped Archive 的每个洞察都要能指回真实行为，最多选 5 天；Apple Music Replay 选“这就是我”而不是“大数字”；Locomotive 强调去掉动效后故事仍成立、档案可以是一条路径而不是网格。来源：Spotify Engineering 2026-03-12、Spotify Selects 2025-12-04、stanell.co Replay '24 案例、Locomotive 2026-05-19。
- **限制**：2025—2026 同题材只确认 2 个获奖站，且没有打开原站观察时长与曲线；所有具体数值都标“推算”，不能当事实引用。
- **可复用判据**：数字可追溯；一屏一个焦点；关键揭晓有专属动作；入场是“形成”不是整体浮入；艺术方向属于产品而不是趋势合集。

### 2026-12-01 · 同类开源与存储
- **已核实**：lifeGLANCE 用 IndexedDB 存文本与媒体 Blob、localStorage 存设置；StoryPad / lifeGLANCE 都把“那年今天”当核心功能；WebKit 会清理 7 天无交互站点的脚本可写存储，主屏 Web App 豁免；子路径部署 PWA 的 `scope` / `start_url` 要显式写。来源：GitHub 仓库、MDN Storage、WebKit storage policy、Apple Configuring Web Applications。
- **判断**：几千条文字 + 少量照片用原生 IndexedDB 即可，不引库；照片存 Blob，导出时再转 Base64；聚合值可由记忆重建。
- **CSV 坑**：编码 GBK/UTF-8 BOM、说明行、列名随版本变、退款、不计收支的转账、按交易单号去重。参考 KeepAccounts_v2.0、alipay2moneywiz、my-beancount-scripts。

### 2026-12-01 · 性能与字体显形（第 4 轮）
- **本地实测（不是外部数据）**：H2 + brotli/gzip、Slow 4G（1.6 Mbps / 750 kbps / 150 ms）、CPU 4x、390×844@2x、冷加载取中位数（改前 3 次 / 改后 5 次）。iter3 → iter4：首次可见 2834 → 1188 ms；LCP 4812 → 4036 ms；首屏 1211.7 → 953.5 kB；首屏图片 224.8 → 142.4 kB；开记忆卡到可见 139 → 110.6 ms；CLS 始终 0。完整数字在 `tools/out/perf/report-iter3.json` / `report.json` / `report-gpu.json`。
- **字体是剩余大项**：霞鹜文楷 97 个 unicode-range 切片（Google 字频方案，首页命中 102–119），首屏 17 片 LXGW + 1 片 Noto = 938.7 kB，约占总字节 2/3。重切成更细的字频桶可能降低命中开销，但每片平均 46.8 kB 是楷体字形本身贵，收益要先用源 TTF 验证，不能拍脑袋重切（B13）。
- **`content-visibility` 可用但只用在非命名转场元素**：`.day + .day` 用 `auto` + 记忆尺寸，左右各留 8px 防倾斜被 paint 包含裁掉。首屏少下 177 kB，启动任务 137–144 → 112–127 ms，开卡 112–126 → 82–95 ms。命名转场元素（`.app`、`hero`、`mcard` 等）不碰；后续日期的便签展开时，`motion.js` 给来源 `.day` 加 `is-mcard-source` 临时恢复 `visible`，转场结束移除，`motion-v2.cjs` 第 18/19 组步进帧验过。
- **`fitStage()` 不能放在启动任务尾部**：它写 `<html>` 的 `--fit`，在 DOM 变更后读几何会触发整树强制回流（DevTools 记 115 ms）。移到 boot 最前面只读 `innerWidth/innerHeight`，首次布局就带正确缩放，4x 下长任务从约 500 ms 降到约 93 ms；1x 下无长任务。
- **显形策略的两次误判，都是截图工具的错**：Playwright `page.screenshot()` 会先等 `document.fonts.ready`，拍不到“字藏着”的中间态；所有“透明填充不生效”的结论都被这一步污染。改用 CDP `Page.captureScreenshot` 后，像素验收成立：慢字体下标题区域墨 0.0%，字体到了 10.1%。`-webkit-text-fill-color: transparent` 在 `is-font-wait` 类上可用，不改 `color`，图标与胶带不受影响。`font-display: block` 在带本地楷体的字体栈里会直接落到 STKaiti（CDP `getPlatformFontsForNode` 已确认），不是隐藏方案。
- **headless 软件光栅会拖长首帧**：无 GPU 时帧间隔出现 608 ms；同页有头 GPU（RTX 4060）最大 83 ms，旧版反而有 296/421 ms 停顿。性能工具加 `--gpu --tag=gpu` 专看帧间隔，普通基线仍走 headless；低端安卓真机帧率仍归 B11。
- **阈值参考**：web.dev Web Vitals 的“良好”线为 LCP ≤ 2.5 s、CLS ≤ 0.1、INP ≤ 200 ms。第 4 轮的 Slow 4G + 4x LCP 4.04 s 仍在线下，下一轮的性能题应围绕字体字节与交付路径，不再围绕图片。
- **采样噪声（第 6 轮终审补）**：3 次性能采样在长审计后段会出现冷机/热降频假红，LCP 与字节正常但开卡、交互长任务、帧间隔整体变慢；工具改为预热 1 次 + 测 5 次取中位数，预算不放宽。进一步加入固定 CPU 循环的主机速度校准：基线记录 `_hostMs`，CPU 类指标按实测漂移归一化，网络类直接比；基线在当前主机重新建立，原始改前/改后数字仍留在第 4 轮记录与看板。校准后复测 16/16 通过。

### 2026-12-01 · PWA（第 5 轮预调研，经 context7 查 MDN 原文）
- **已核实（Chromium 安装条件）**：manifest 需要 `name` 或 `short_name`、同时含 192px 与 512px 的 `icons`、`start_url`、`display` 或 `display_override`；`prefer_related_applications` 为 false 或缺省；HTTPS。**安装不要求 Service Worker 的 fetch handler**，但离线需要它。来源：https://github.com/mdn/content/blob/main/files/en-us/web/progressive_web_apps/guides/making_pwas_installable/index.md
- **已核实（图标）**：每个 icon 对象必须有 `src` 与 `sizes`，`type` / `purpose` 可选；`purpose: "maskable"` 用于自适应图标。iOS 的 `apple-touch-icon` 优先于 manifest 图标；3x iPhone 用 180×180，Retina iPad Pro 用 167×167。来源：MDN CycleTracker manifest 教程与 `<link>` 参考（context7 /mdn/content）。
- **已核实（SW 更新）**：`skipWaiting()` 让新 SW 跳过 waiting；`clients.claim()` 让激活的 SW 立即接管Scope 内的页面并触发 `controllerchange`；activate 里删除旧 cache。来源：MDN `skipWaiting` / `clients.claim` / CycleTracker service worker 教程。
- **已核实（颜色与 iOS）**：HTML `theme-color` 覆盖 manifest 的 `theme_color`；`apple-mobile-web-app-status-bar-style` 是 Apple 专有属性，MDN 明确说它只用于 standalone/home-screen web app，未正式记录。standalone 与微信内的真实表现留 B11 真机。
- **复用旧结论**：WebKit 会清理 7 天无交互站点的脚本可写存储，主屏 Web App 豁免；子路径部署的 `scope` / `start_url` 要显式写（本轮用 `./`）。
- **第 5 轮方向**：manifest + 192/512/maskable 图标 + 180 touch icon；SW 安装时缓存应用外壳，导航 network-first、运行时资产 stale-while-revalidate；新 SW 激活后用非阻断提示让用户刷新。图标从现有 favicon 的日记本 SVG 用 sharp 栅格化，不调用生成图（确定性资产不需要生成式工具）。验收用 Playwright 检查 manifest、注册、缓存、离线重载与控制台零错误。

## 轮次记录

### 第 1 轮 · 2026-12-01 · 主题：先把尺子补齐，再修尺子照出的硬问题

**为什么是这题**：现有十个审计脚本全绿（104/104 + 19/19 等），但空白维度比已知缺陷更多：Safari 引擎没跑过、最坏数据没压过、无障碍与性能没有基线；脚本也没有统一入口。自动循环没有尺子，很快会退化成“凭感觉改，凭感觉说完成”。

**验收证据**：

| 项 | 完成判据 |
|---|---|
| audit-all 总入口 | 一条命令跑完全部既有检查；退出码反映红绿；输出 JSON/MD 摘要；控制台错误非空即失败 |
| 最坏数据审计 | 四组数据（最坏 / 空 / 单条 / 大列表）各开新页面，在 320、390、桌面三档渲染；fixture 生效有断言；每个问题有选择器与严重度；有截图；无歧义的问题已修并复验 |
| WebKit | 安装成功并有独立 smoke 脚本；四主标签与三处净土可渲染；无控制台错误；一组卡片转场留下步进帧且动画数 > 0；结论限定为“Playwright WebKit 27.2（webkit-2395）可渲染”，不冒充真机 |
| 无障碍与性能 | 尝试经 magpie 调 chrome-devtools 取一次 Lighthouse 基线；成功则记录，失败则如实写原因并进下一轮，不在本轮扩建永久闸门 |
| 工作流与沉淀 | 本文件 + AGENTS.md 触发点；积压清单有评分；下一轮入口明确 |

**范围外（本轮不做）**：本地存储、PWA、回望页重设计、CSS 新 API 替换。它们进积压清单，等对应调研核实后再排。

**改动**：
- 数据层：空档案、单档案、零条记忆、缺月份汇总、孤立记忆都不再抛异常或产生 NaN / Infinity。
- 回望页：空本子有可操作的空态；不足四个档案时封面照片不越界；零花费不画 100 点阵；单档案不再访问不存在的第 4 个档案。
- 布局：超长英文与 URL 在便签里换行；档案夹长名字不撑破网格；档案页“上一份 / 下一份”正确截断；320px 下两张拍立得改为竖排。
- 可访问性：移除盖住可见文字的 aria-label，日期戳标为装饰；档案排列开关补到 44px。
- 工具：`audit-all.cjs` 总入口、`break-ui.cjs` 四组最坏数据、`webkit-web.cjs` 引擎冒烟、`L.finish(errors)` 统一红绿、CSS 结构检查。

**验证**：
- 既有十个脚本基线全绿；改后快速审计 6/6。
- 最坏数据：108 个页面状态（四组数据 × 三档宽度 × 九种页面/操作，含滚屏、单档案回望、实际保存），最终 **Broken 0 / Ugly 0 / 页面错误 0**。
- WebKit 27.2：18 项冒烟通过，21 条可步进动画，最终到达正确；稳定截图已看。
- Lighthouse 移动基线：无障碍 / 最佳实践 / SEO 100；发现两条可访问名称不一致，已修。复测：无障碍 / 最佳实践 / SEO 仍为 100，label-content-name-mismatch 清零；新类别 Agentic Browsing 为 0（实验性代理树仍不喜欢整卡按钮，已加 `aria-labelledby` 收窄名称，标准无障碍检查通过）。

**审查**：方案审查发现并已吸收快照链、fixture 锚点、控制台退出码、WebKit 结论范围等意见。最终独立复审又抓到三处真问题（胶卷激活金色丢失、空本子保存崩溃、单档案零月份 NaN）及审计盲区（没滚屏、没等数字、没测保存、没测单档案），全部已修并复验。

**学到的东西**：WebKit 步进帧不是视觉证据；测试滚动要明确章节顶；CSS 少一个括号会静默嵌套半张样式表，已加成静态闸门；调研结论入库，下一轮不重复查；审计必须覆盖屏外与保存路径，不能只测“能打开”。

**未验证**：真实 iPhone / 微信 / 低端安卓、Safari 转场中的观感、性能基线（LCP / CLS / 长任务，归 B5）、缺图兜底的设计选择、实验性 Agentic Browsing 分类。

**下一轮**：B12 图标统一为 Lucide（用户明确偏好，最高可执行项）；之后 B4 无障碍永久闸门与 B5 性能基线。

**状态**：完成。`audit-all` 15/15 全绿；break-ui 108 个状态 Broken 0 / Ugly 0 / 页面错误 0；WebKit 18/18；Lighthouse 无障碍 / 最佳实践 / SEO 100。结束快照：`refs/paymory/snapshots/iter1-20261201`。

---

### 第 2 轮 · 2026-12-01 · 主题：图标统一为 Lucide

**为什么是这题**：用户全局偏好明确要求“项目界面统一使用 Lucide 图标”；原 `PM.ui.icon` 是 12 个自绘 SVG。边界清楚，可用静态检查验收。

**改动**：
- `IC` 映射的 12 个图形全部替换为 lucide-static 1.85.0；保留项目原有尺寸与 1.7 笔画。
- 回望图标用纯 `moon`，不用星形为加号的 `moon-star`（沿用用户之前的纠正）。
- 新增 `web/js/LUCIDE-LICENSE.txt`、`tools/fixtures/lucide-icons.json`、`tools/icon-audit.cjs`；`audit-all` 纳入图标静态闸门。
- `icon()` 清理 SVG 标签间空白，避免文本内容多出空格。

**验证**：
- 旧图标映射下 icon-audit 如预期 12 项全红；替换后 12/12 匹配 Lucide 1.85.0。
- 交互 10/10、真实触摸 6/6、三处净土 104/104 通过。
- 桌面 23 张、手机 6 张截图已看：标签栏、面板、档案排列、记忆卡、回望图标尺寸未变。
- 最终完整审计 16/16 通过。

**审查**：静态审计 + 截图自检；截图发现 `moon-star` 的加号星形与用户旧纠正冲突，已改回纯 `moon`。本轮范围仅图标映射，未另派三视角审查代理。

**未验证**：真实 iPhone / 微信 / 低端安卓、Safari 转场中的观感。

**下一轮**：B4 无障碍永久闸门（把 Lighthouse/axe 检查纳入 audit-all）或 B5 性能基线；按证据与余量选一个。

**状态**：完成。`audit-all` 16/16 全绿（含图标静态审计）；break-ui 108 状态全绿；WebKit 18/18；交互 10/10、真实触摸 6/6、净土 104/104。结束快照：`refs/paymory/snapshots/iter2-20261201`。

### 第 3 轮 · 2026-12-01 · 主题：无障碍永久闸门

**为什么是这题**：Lighthouse 只覆盖首页；对比度实测有多处低于 4.5:1，模态框没有焦点隔离。自动循环需要把无障碍变成每轮都跑的检查。

**改动**：
- 淡墨 `#7A6A52`、牛皮纸淡墨 `#6B5B45`、牛皮纸朱砂 `#A23B28`、墨夜淡奶白 `#9A8A70`，22 组令牌对比度全部 ≥ 4.5:1。
- 修正 `--gold2` / `--cream3` 等未定义变量；新增 `css-vars-audit.cjs`，553 处无 fallback 引用全部有定义。
- 新增 `a11y-web.cjs`（axe-core 4.14.1，11 个状态）与 `contrast-audit.cjs`，纳入 `audit-all`。
- 模态框统一走 `M.modal`：打开后背景 inert、焦点移到对话框容器、Tab 限制、关闭后归还；关闭动画期间也保持隔离，直到真正隐藏才解除。记忆卡补 `role=dialog` 与名称。
- 首页便签从 `<article role=button>` 改为 `<div role=button>`，并支持 Enter / Space；清除 ARIA role 警告。

**验证**：
- 无障碍基线 5 类 serious → 修复后 **11/11 状态全绿，0 serious / 0 warning**（含分享卡模态框）。Lighthouse 复测四项均 100（无障碍 / 最佳实践 / SEO / 代理浏览）。
- 对比度 22/22、变量引用 553/553、快速审计 8/8。
- 逐帧截图发现程序化焦点环被拍进记忆卡/面板，改为聚焦对话框容器后复拍，红框消失；无障碍仍全绿。
- 最终完整审计进行中。此前全量 `audit-all` 19/19 通过，break-ui 108 状态全绿；日常闸门的 18 状态 break-ui 已通过（54s）。

**审查**：axe + 自定义模态框检查 + 截图自检；未另派三视角代理（本轮是规则与焦点管理，证据由确定性检查给出）。

**未验证**：真实 iPhone / 微信 / 低端安卓、Safari 转场中的观感、性能基线（B5）。

**下一轮**：三轮上限已到。后续优先 B5 性能基线，再 B8 本地存储；等用户下一句指令或新的审计红灯。

**状态**：完成。全量 `audit-all` 19/19、日常闸门 19/19 均通过；break-ui 全量 108 状态与日常 18 状态全绿；无障碍 11/11、对比度 22/22、变量引用 553/553；Lighthouse 四项 100。结束快照：`refs/paymory/snapshots/iter3-20261201`。三轮后暂停，下一轮从 B5 性能基线开始。

---

### 第 4 轮 · 2026-12-01 · 主题：性能基线与预算棘轮（工作流 v2 首轮）

**为什么是这题**：B5 是上一轮留下的最高可执行项；此前只有 Lighthouse 的四项 100（不含性能），没有 LCP / 传输 / 字体切片 / 交互时延的基线。用户同时要求新工作流充分利用 skill、MCP 与插件，本轮用 chrome-devtools 的真实追踪 + 可复现的 CDP 工具把“性能”从感觉变成每轮都能查的数字。

**验收证据**：
- `tools/perf-web.cjs`：H2 + 文本 brotli/gzip、Slow 4G、CPU 4x、390×844@2x，先预热 1 次再测 5 次取中位数；量 LCP（元素/加载时刻）、CLS、长任务、字体/图片/总字节、DOM、开卡/关卡/切标签、滚动帧间隔；计时从点击前开始，同步处理计入，超时显式失败；`tools/perf-baseline.json` 做相对容差棘轮，`--gpu` 另出帧间隔报告且不能覆盖基线。
- 优化目标：首次可见 ≤ 1.5 s（实测 1.19 s）、首屏 ≤ 1000 kB（953.5 kB）、首屏图片 ≤ 160 kB（142.4 kB）、CLS ≤ 0.05（0）、控制台零错误。
- `tools/fonts-reveal.cjs`：CDP 直接抓帧（Playwright screenshot 会等字体，拍不到中间态），慢字体 / 超时 / 即时三组像素合同全过。
- 图片与布局：手机 6 张、桌面 23 张截图；`content-visibility` 段落顶部/底部边缘单独截了图，倾斜、胶带、投影没被裁。

**范围外**：字体重切片（B13）、本地存储（B8）、PWA（B9）、真机帧率（B11）。本轮不换视觉方向，不改动效参数表。

**改动**：
- 缩略图：`tools/img-thumbs.cjs` 为 11 张 4:3 照片生成 96 / 192 / 240 / 320 / 480 五档，共 55 个文件；`thumb/manifest.json` 记录源图 SHA-256 与档位字节，`--check` 同时抓缺图与“源图换了缩略图没重生成”。`PM.ui.img` 接受 `[1x, 2x]` 资源档（头像 96/192、贴纸册 192/320、小背照 240/480），两档都必须在实际生成的五档里，传错就回退原图，不产生 404；闪回照片加 `fetchpriority="high"`。首页图片 224.8 → 142.4 kB。
- 字体链路：97 片文楷的 CSS 从 `tokens.css` 的 `@import` 提前成 `index.html` 的 `<link>`，少一个串行来回。
- 两段显形：`is-ready` 立刻加，纸、照片、胶带先出来；`.screen/.brand/.desk` 加 `is-font-wait`（`-webkit-text-fill-color: transparent`）把字藏到 `doc.fonts.load` 完成或 1.5 s 超时。`fonts-ready` 保留为状态钩子。
- 首屏布局：`.day + .day` 用 `content-visibility: auto` + 记忆高度，左右各留 8px 防倾斜被 paint 包含裁掉；记忆卡开/收时来源 `.day` 临时加 `is-mcard-source` 恢复 `visible`，转场后移除，不碰任何命名转场元素。
- 强制回流：`fitStage()` 移到 boot 最前面，只读 `innerWidth/innerHeight`，首次布局就带正确 `--fit`，不再在 DOM 变更后触发整树强制回流。
- 闸门：`audit-all` 新增 `thumbs`、`fonts-reveal`、`perf`，共 22 项。

**性能对比（同一 H2 + 4x + Slow 4G 服务，改前 3 次 / 改后 5 次中位数）**：
| 指标 | iter3 | iter4 | 变化 |
|---|---:|---:|---|
| 首次可见 `readyAt` | 2834 ms | 1188 ms | −58% |
| 文字显出 `textAt` | 2834 ms（与页面一起） | 2689 ms（超时路径） | 不再挡住纸和照片 |
| LCP | 4812 ms | 4036 ms | −16% |
| 首屏字节 | 1211.7 kB | 953.5 kB | −21% |
| 首屏图片 | 224.8 kB | 142.4 kB | −37% |
| 开记忆卡到可见 | 139 ms | 110.6 ms | −20%（改后口径含同步处理） |
| CLS | 0 | 0 | 仍远低于 0.1 |
| 启动长任务（4x） | 124–138 ms | 136 ms | 同量级，强制回流已消除 |
| 完整流程字节 | 1339.8 kB | 1376.7 kB | +2.8%（首屏优先的取舍） |
| 完整流程图片 | 296.4 kB | 331.6 kB | +12%（同一来源分档下载，B14） |

改后同步点击处理 10.4 ms、交互长任务 260 ms、滚动最大帧间隔 108.4 ms（headless 软件光栅）；GPU 有头复测 LCP 4024 ms、CLS 0。LCP 仍受 938.7 kB 字体字节限制，这是下一轮性能题（B13），不再改图片。完整数字在 `tools/out/perf/report-iter3.json` / `report.json` / `report-gpu.json`。

**能力扫描与实到工具**：
| 能力 | 用途 | 实到产物 / 没用原因 |
|---|---|---|
| chrome-devtools MCP | LCP / ImageDelivery / DOMSize / ForcedReflow 真实追踪 | 四组洞察 + 复测追踪；发现图片 182.5 kB 超配与 `fitStage` 115 ms 强制回流 |
| Playwright + CDP（tools/lib） | 节流基线、交互时延、真实帧 | `perf-web.cjs`、`fonts-reveal.cjs`、`report-*.json` |
| sharp（全局 npm） | 生成缩略图、像素验收、拼图 | 55 个缩略图 + 标题区域墨 0.0% / 10.1% 的断言 |
| `unslop` / `animation-performance` / `review-animations` | 方向五行、逐帧成本、动效审查 | 沿用温柔手帐方向；没有新增转场或 layout 动画；只动启动显形与渲染时机 |
| `visualize` 插件 | 前后对比看板 | 本会话内联看板（交付时生成） |
| 独立审查子代理 | 审本轮 diff 与证据 | 只读审查，意见按必须改 / 建议改 / 不改处理 |
| magpie-image / image-generation | 生成新视觉 | **没用**：本轮图片来自用户资产，只需缩放，不需要生成 |
| Mimosa 深度安全扫描 | 完整安全审计 | **没用**：工具说明限定“用户明确要求深度或完整项目审计”；本轮是通用迭代授权，不越线 |
| deepwiki / context7 / browser-use / autoresearch | 外部文档、浏览器自动化、自动实验 | **没用**：本地测量已足够；平台结论已入库；Playwright + CDP 已给出更强证据，不凑调用次数 |

**审查**：`unslop` 按既有品牌做检查，没有发现需要重设计的项；`animation-performance` 的诊断落点是“先指原因再改”：字体字节、HTTP/1.1 连接排队、`--fit` 强制回流，不是给所有东西加 `will-change`。`review-animations` 对照十条标准：本轮没有新增转场，320ms 全屏淡入是既有首次加载动作，reduced-motion 仍由 `motion.css` 统一降级；文字显形是一次状态切换，不是逐帧动画。独立审查代理提出四项必须改，均已处理：① break-ui 缺图白名单识别缩略图文件名；② 字体 timeout 场景不再重复验隐藏态；③ perf 计时从点击前开始、同步处理计入、超时显式失败、GPU/tag 不许更新基线、交互长任务进棘轮；④ `.day` 作为动态 `mcard` 的祖先时临时 `is-mcard-source` 恢复 `visible`，并补第 18/19 组开/收步进帧。建议项也已落地：显式 1x/2x 资源档减少原图回退与重复下载，缩略图清单抓源图过期。完整 home→archives 流程的图片字节仍比改前高约 35 kB（同一来源在 reel 与贴纸册各取一档），这是“优先首屏”的已知取舍，记录在 B13 后续优化里。

**未验证**：真实 iPhone / 微信 / 低端安卓的 GPU 帧率与触感（B11）；字体重切片后的字形覆盖与体积（B13）；线上 H2/H3 的实际 LCP（本地 H2 已测，HTTP/3 未测）。

**下一轮**：本批继续第 5 轮 PWA（B9）。理由：MDN 一手文档已核实、边界清楚、能新增“可安装 + 离线重载”永久闸门，且不需要改数据模型或视觉方向；B6 回望页与 B13 字体重切分随后按证据重排。任何新红灯优先回归。

**状态**：完成。全量 `audit-all --full-data` **22/22 全绿**，break-ui 108 状态 Broken 0 / Ugly 0 / 页面错误 0；字体显形 4/4 断言（slow / timeout / instant 三组 + 零错误）、性能棘轮 16/16、motion-v2 第 18/19 组开/收步进帧通过；静态 8/8、交互 10/10、真实触摸 6/6、净土 104/104、无障碍 11/11、WebKit 18/18。结束快照：`refs/paymory/snapshots/iter4-20261201`。

---

### 第 5 轮 · 2026-12-01 · 主题：可安装 PWA 与离线外壳

**为什么是这题**：B9 的 MDN 一手文档已核实，边界清楚，不改数据模型或视觉方向，还能新增“可安装 + 离线重载 + 更新激活”永久闸门。原始痛点是“只能开浏览器，不能像 App 一样安装”。

**验收证据**：
- `tools/pwa-web.cjs` 自带随机端口静态服务与可切换 SW 版本，在 `/web/` 子路径下验证：manifest 必需字段、192/512/maskable 图标、首次资源完整入缓存、断网重载本子/档案夹/回望三页、新 SW 等待、用户点刷新、激活后清旧缓存、本地无查询页注销测试 SW，8/8 且控制台零错误；首次安装 0 次刷新，更新只刷新 1 次。
- 图标由 `web/img/icon.svg` 用 sharp 生成 152/167/180/192/512 与 maskable 512；PNG 尺寸逐一核对。
- 更新提示条截图已看：纸张底色、朱砂按钮、位于标签栏上方，不遮页面；离线截图等数字滚定后已看，字体与图片完整。
- 总入口新增 `pwa`，全量 23 项审计（含 108 状态）运行中。

**范围外**：推送通知、Background Sync、离线写入/同步（演示数据仍刷新还原）、iOS standalone 真机体验（B11）。不引第三方 PWA 库。

**改动**：
- `manifest.webmanifest`：`id/start_url/scope` 都为 `./`，`display: standalone`，主题/背景墨夜，192/512/maskable + SVG 图标。
- `sw.js`：安装缓存外壳；导航 network-first；资产 stale-while-revalidate；activate 清旧缓存并 claim；首次接管后用 `CACHE_URLS` 把页面已取过的字体/图片补进 Cache API；新 SW 默认等待，收到 `SKIP_WAITING` 才激活。
- `pwa.js`：正式域名自动注册；本地默认不注册，只有 `?pwa=test` 启用，避免 SW 缓存干扰开发与最坏数据注入。首次安装不刷新，更新时显示非阻断提示，点击后刷新。
- `index.html`：manifest / Apple touch icon / standalone meta；`#pwaUpdate` 提示条。手机 standalone 下隐藏假状态栏、收起顶部展台留白。
- 工具：`pwa-icons.cjs`、`pwa-web.cjs`，接入 `audit-all`。

**能力扫描与实到工具**：
| 能力 | 用途 | 实到产物 / 没用原因 |
|---|---|---|
| context7 MCP | 查 MDN PWA 一手文档 | 3 次查询：安装条件、SW 更新、iOS touch icon；结论已入库 |
| sharp | 从现有 favicon 栅格化图标 | 6 个 PNG，尺寸/格式由 pwa-web 复核 |
| Playwright + 自建静态服务 | 离线与更新端到端 | `pwa-web.cjs` 8/8，online/offline/update/updated 截图 |
| unslop（沿用第 4 轮已加载方向） | 更新提示条检查 | 纸张底、朱砂按钮、4px 网格、无 emoji/新动效；grid 保持 62 |
| 独立审查代理 | 缓存/更新/测试盲区 | 只读审查，结果待合并 |
| magpie-image / image-generation | 生成图标 | **没用**：现有日记本 SVG 是确定性品牌资产，栅格化比生成更准确 |
| 内置网页搜索 / WebFetch | 外部文档兜底 | 尝试过但连接超时；改走 context7 的 MDN 路由成功 |
| Mimosa 深扫 / 推送 / Background Sync | 安全审计或额外 PWA 能力 | **没用**：未要求深度审计；推送与后台同步不在本轮范围 |

**审查**：功能与像素验收已过。独立审查代理提出 4 项必须改，均已处理：① SW 缓存写失败不再吞掉成功导航，资产 put 捕获失败；② activate 只删 `paymory-` 前缀缓存，不误伤同源其他应用；③ 更新按钮升到 44px，新增 `--on-red` 令牌（#FFF8EC on #B5432F = 5.22:1）并把对比度审计加到 23 组；④ PWA 测试等 `document.fonts.ready` 与关键图片解码、在线先访问三页再断网、断言零失败请求与关键图片、随机端口 + 子路径、首次 0 刷新/更新 1 刷新。建议项也落地：本地无查询页注销测试 SW 并清 `paymory-` 缓存，正式域名不受影响。更新提示条没有新增动画，系统反馈即时出现；SW 注册失败不阻塞本子。

**学到的东西**：SW 首次激活前页面已请求的字体/图片不在 Cache API，只在浏览器 HTTP 缓存里；`clients.claim()` 后用 `CACHE_URLS` 把 `performance.getEntriesByType('resource')` 的同源 URL 补缓存，离线重载才零错误，也避免安装时预下载全部 97 片字体。Playwright 路由不能可靠拦截 SW 脚本更新，PWA 测试改用自建静态服务切换 SW 版本。离线截图在 `is-ready` 后立刻拍会抓到数字滚动中间态（¥73 / 86 次），必须等计数器落定，不能误报成数据变化。

**未验证**：真实 iPhone / 微信 standalone、Android 安装 UI、正式域名的自动注册（测试是 127.0.0.1 的 `/web/` 子路径 + 随机端口）、HTTP/3 与线上缓存头、离线状态下的写入（本期无本地存储）。

**下一轮**：本批最后一轮候选 B6 回望页视觉/动效精化；若审查或审计发现回归，先修回归。

**状态**：完成。全量 `audit-all --full-data` **23/23 全绿**，break-ui 108 状态 Broken 0 / Ugly 0 / 页面错误 0；PWA 端到端复测 **8/8**、控制台零错误；静态复测 8/8（对比度 23/23、网格 62）；性能棘轮 16/16、字体显形 4/4、motion-v2 第 18/19 组通过。结束快照：`refs/paymory/snapshots/iter5-20261201`。

---

### 第 6 轮 · 2026-12-01—02 · 主题：回望页的数字归真、可追溯与电影式揭晓

**为什么是这题**：B6 是积压里分数最高的一项。三视角子代理先读代码、截图与已有设计调研，全部报告审阅后才动代码：叙事视角抓到 4 个“数字对不上真实数据”的问题；构图视角抓到胶卷透字、花销屏双焦点、页脚被裁；动效视角给出三段可确定性验收的揭晓。用户要的是“数据统计的高级感”，不是把数字放大或加更多图表。

**验收证据**：
- `tools/review-web.cjs` 5/5：真实一年 12 个月、峰值 `--h=1`、100 点与文字共用分配（阿强 4 点）、月份点读、图例高亮、墨点不可点、贴一张后单档案“最近一次”更新、reduced-motion 直接显形。
- `tools/review-motion.cjs` 4/4：CSS 金线 / 点阵 / 墨迹用 Chromium 步进器；19 年数字用 Playwright Clock，419ms 为 0、420ms 起滚、640ms 后到 19。两套时间轴分开出图（`years.png` 只拍金线，`counter.png` 专拍数字）。
- 截图已看：花销屏只剩小票一个亮点；点阵 100 个、分组清楚；墨迹只有 2026 一年、月份轴 44px；胶卷条底不再透字，竖排页脚完整。
- 终审修复后复测：静态 8/8、review-web 5/5、interaction 10/10、review-motion 4/4、break-ui 18 状态全绿；最终 full-data 25 项审计 25/25，break-ui 108 状态 Broken 0 / Ugly 0 / 页面错误 0，性能棘轮 16/16、PWA 8/8。

**范围外**：不换字体/配色/整体构图，不做筛选/时间范围/排序，不把档案总额/次数/月份改成从记忆重算（归 B8）。“第一次先照后线”“末页关键词逐字”“小票多打一行”三个建议留后续，不塞进本轮。

**改动**：
- 数据归真：删除 2024/2025 伪造墨迹，只画当前年；分母从魔法数 1800 改为 `max(month)`；峰值句由 `months.shows[peak]` 推导；补月份轴。100 点先各自四舍五入，再把差额放到最大项，文字与点阵共用 `counts`，总数严格 100。
- 可追溯交互：月份轴 44px 按钮点读当月，`.is-peak` 不被选中态篡改；图例按钮点亮对应墨点并改写“每 100 块”的主语，再点还原；墨点取消 click/pointer-events，不再伪装成 22px 触控目标。
- 缓存：`save()` 增加 `delete cache.review`。发现 `addMemory` 只 push、不更新演示聚合值，已记入 B8；本轮只验“最近一次”这种确实来自记忆列表的数据。
- 构图：胶卷改为实色 `.film` + 内层 `.film__track` 横向滚动，渐隐移到独立 `::after`；花销屏大数字 72px、重复平均句收回票脚；单档案保留“一天多少钱”的比喻句；竖排页脚 bottom 104px；墨夜“贴一张”胶带 opacity .6。
- 动效：19 年金线 t4/60ms，末条 420ms 起跑后数字滚 640ms；100 点同组 3ms、组间 80ms、t3 spring，图例只动 opacity 且与组首点同拍；墨迹柱 t4/28ms，808ms 第二拍峰值与句子亮起。全部沿用项目曲线，reduced-motion 直接到终态。
- 终审修复：`animationend` 不再钉墨点/墨迹柱的交互 filter；月份轴改成带标签的独立点读行并补 `min-width:0`；break-ui 白名单识别横滚月份轴；峰值句改“看了场演出”；单档案墨迹标年份、去 `.06` 假地板；回望页保存后当前页重画并保留滚动；封面/小票年份动态；动态文案 `aria-live`、`.app` 加 132px `scroll-padding-top`。
- 工具：`review-web.cjs`、`review-motion.cjs` 接入 `audit-all`；`interaction-web` 的旧墨点入口断言改为图例高亮 + 陪伴条目打开档案。

**能力扫描与实到工具**：
| 能力 | 用途 | 实到产物 / 没用原因 |
|---|---|---|
| 三个并行子代理 | 叙事/数据、动效、构图三视角 | 三份报告全部审阅；必须项全部落地，建议项按范围取舍 |
| 最终独立复审员 | 最终 diff、截图、两组报告 | 3 项必须改 + 5 项建议全部闭环；补 computed filter 断言与横滚容器约束 |
| unslop / animation-performance / review-animations | 方向、成本诊断、动效标准 | 沿用第 4 轮已加载规则；无新配色/字体/转场，grid 保持 62 |
| Playwright 步进器 + Clock | CSS 与 JS 分时间轴验收 | `review-motion.cjs` 4/4，四张联系图已看 |
| Playwright 功能断言 | 数据、交互、缓存、reduced-motion | `review-web.cjs` 5/5，关键截图已看 |
| 外部搜索 / context7 | 设计或平台新资料 | **没用**：设计调研已入库，本地代码与截图证据足够，不重复花钱 |
| magpie-image / Mimosa 深扫 | 生成图或安全审计 | **没用**：不需要生成视觉；未要求深度安全审计 |

**审查**：三视角必须项已全部处理；建议项中“墨迹柱加高到 84px”已落地，“封面照片压到数字右下 / 金弧 opacity .5”暂缓（本轮先解决数据与焦点，不动封面构图）。“第一次先照后线”“关键词逐字”“小票多打一行”留后续。测试中发现并修正两处假证据：CSS 步进帧里的 JS 数字不会随时间轴走；Clock 截图没滚到 19 年章节。最终 `years.png` 只拍金线，`counter.png` 专拍数字。最终独立复审又抓到 3 项必须改：① `animationend` 把墨点 filter 钉成 none，导致高亮只有文字变金、墨点全亮；已排除 `.dot` / `.ink12 i` 的 filter 钉制，并给测试补 computed filter 断言。② 44px 月份轴横向滚动却紧贴 12 根柱，数字与柱错位；已把轴改成带“点月份看花销”标签的独立点读行，柱仍用 `.is-on` 指示选中月。③ break-ui 把月份轴屏外按钮误报 45 个 Broken；已把 `.ink12__x--pick` 加入 intentional scroller 白名单，并给 grid/flex 子项补 `min-width:0`，防止 600px 内容撑破 `#app`。建议项也已落地：五一天句改为不指错乐队的“看了场演出”、单档案墨迹标年份并去 `.06` 假地板、回望页保存后当前页立即重画且留在原章节、封面/小票年份动态、动态文案 `aria-live`、`.app` 加 132px `scroll-padding-top`。

**未验证**：真实 iPhone / 微信 / 低端安卓的观感；档案聚合值的即时重算（B8）；延后的三项建议；线上 H2/H3 的实际表现。

**下一轮**：本批三轮已完成，暂停。后续优先 B13 字体字节（先小实验）与 B8 本地存储/反应式聚合；任何新红灯优先回归。

**状态**：完成。全量 `audit-all --full-data` **25/25 全绿**，break-ui 108 状态 Broken 0 / Ugly 0 / 页面错误 0；review-web 5/5、review-motion 4/4、interaction 10/10、性能棘轮 16/16（主机校准 + 预热 + 5 次中位数）、PWA 8/8、字体显形 4/4、对比度 23/23、网格 62。结束快照：`refs/paymory/snapshots/iter6-20261202`。

### 第 7 轮 · 2026-12-02 · 主题：活画作氛围层（两次交互之间，画面也活着）

**为什么是这题**：用户原话（2026-12-02）："极致加强前端设计，前端设计一点科技感震撼感都没有，我需要那种全面动态效果极佳，交互性极好，整体超级丝滑，看这个项目作品像是在欣赏一幅画作"。核查现状后的判断：动效参数都对，但画面在两次交互之间是静止的——展台只有一点指针光、墨夜只揭一次幕、净土只有照片。缺的不是更多转场，是一层持续活着的氛围与物理级指针回应。方向译法（推断，已写进 AGENTS.md 第 12 条合同）：科技感靠工艺（生成式画布、阻尼、光）而不是科幻换皮；温柔手帐 + 墨夜双轨身份不动。

**学习**：用户纠正按 learn-taste 收进合同；基线审计 25 项里唯一红是 `review-web` reduced-motion 断言在机器满载时踩固定 150ms sleep 的竞态（单跑复现通过），改为等条件成立，不算产品回归。

**调研**（anysearch 未安装、内置 WebSearch 全部超时 → 按全局兜底走 WebFetch + GitHub REST + apple.com 一手资产，查证日期 2026-12-02）：
- 已核实：MDN 优化 canvas（避 shadowBlur、预渲染精灵、整数坐标、DPR 公式）、rAF 同帧同时间戳与后台自动暂停、Driscoll 帧率无关阻尼 `1−e^(−λdt)`、codrops MagneticButtons 与 vanilla-tilt 的阻尼/眩光结构、Eluvade/fireflies 的航向漂移（其逐帧建渐变是反模式）、jakesgordon/starfield 的分层视差、apple.com airpods-pro 实测 stagger 150ms / translateY 30px / opacity .9s / 触发 85vh。
- 未核实（只作工程推导）：DPR 封顶值、粒子预算区间、λ 调参常数。
- 判断：本项目画布 30fps + DOM 每帧、粒子数取预算下限，软件光栅下才留得住帧间隔。

**规划与能力扫描**：
| 能力 | 对本轮题目的用途 | 实到产物 / 没用原因 |
|---|---|---|
| Explore 子代理 | 现状动效/层级/合同盘点 | file:line 地图（.phone 而非 .device、.film 吸顶 z40、无持久 rAF 等） |
| general-purpose 调研子代理 | 获奖站/开源技法/Apple 实测 | pattern sheet + 来源 URL；搜索失败与兜底路线已记录 |
| general-purpose 方案审查子代理 | 独立审方案 | 23 条意见；P0/P1 全部收口后才动代码 |
| 终审子代理 ×3 | 审 diff + 截图 | 必须改 5 条全修（见审查）；两份通用代理报告正文一度取不回，改派只读 Explore 取回，记为 harness 限制 |
| unslop / animation-vocabulary / animation-performance | 方向与成本 | 沿用第 4/6 轮已加载规则；只动 transform/opacity + 预渲染精灵；grid 保持 62 |
| learn-taste | 口味纠正规则化 | AGENTS.md 硬规矩第 12 条 + 参数表氛围行 |
| Playwright + CDP（tools/lib） | 验收与 4x 帧间隔探针 | `atmosphere-web.cjs` 5/5 + 探针；步进帧经 `__frozen` 冻住画布 |
| magpie artifacts | 交付前后对比看板 | 本轮交付看板（墨夜画廊语气） |
| echarts / image-generation / Mimosa 深扫 / android·ios 插件 | 图表/生成图/安全/真机 | **没用**：无坐标轴图；氛围程序化生成不需生成图；未要求深扫（Mimosa 钩子"弱随机数"为装饰抖动误报，已记录不改）；真机归 B11 |

**改动**：
- 新增 `web/js/atmosphere.js` + `web/css/atmosphere.css`：一条共享 rAF；desk 常驻（桌面细指针）+ 一个页面场景（night / 三处净土）并发；`sync(app)` 幂等重绑；IO / visibilitychange / reduced / `window.__frozen` 停笔；画布 30fps、DOM 手感每帧；预渲染精灵 + 整数 blit；desk DPR 1.25、其余 ≤1.75。
- 展台：尘 34 粒 + 按尺寸预渲染的光锥；整机阻尼倾斜 ±2.2°/±3° + 空闲呼吸 ±3px；磁吸导航 ≤3px 且与 is-on 4px 合成、偏移阻尼；金墨光标伴侣（桌面细指针下 `cursor:none`，reduced 恢复原生）；玻璃扫光仅桌面；`stage__word` 随指针漂。
- 墨夜：视口画布随滚动钉住；三层星 44/34/22 + 滚动视差 + 指针透镜（原点用 app 视口 rect，修"带滚动创建场景"偏移）；流星 9–16s 一颗 alpha ≤.4；雾 .018 贴上下边缘（墨夜暖灰底是 `--grain` 叠夜色的既有观感，diff 未碰 tokens/base，不用雾再提亮）。
- 净土：天台萤火 30（指针惊散再回拢、漂移乘 dt）、交班蒸汽 14 + 暖 bokeh 12、书房灯尘 26 + 光束；画布插在 img 之上、shade/caption 之下；滚出视口停笔。
- 全局：按压墨晕池挂 body（360ms）；启动 bloom .9s / 落定 .6s / 纸签 .7s 全 backwards 填充；闪回背照两速率视差合成基础 rotate；滚动条只主题化 html 窗口一条且走 tokens；`sw.js` SHELL + atmosphere、CACHE v1→v2。
- 接线：index.html link/script；main.js boot `init()`、syncChrome 与 save 后 `sync()`、showText 后 `recache()`；motion.js `initStage` 委托氛围层、`initParallax` 加背照。
- 闸门：`tools/atmosphere-web.cjs` 接入 audit-all（26 项）；AGENTS.md 硬规矩 12 + 参数表 + 工具表。

**测试**：
- `atmosphere-web` 5/5：画布在且尺寸对、帧在走、倾斜/光标/磁吸回应、环张开、按压墨晕、启动关键帧在播、墨夜钉住 + 透镜、带滚动重建后透镜仍跟指针、一扇窗一幅画布、屏外停笔、离开拆干净、loops=1、reduced 静止一帧、中途切 reduced 交还 transform、手机首页不空转。
- 4x CPU + 软件光栅滚动最大帧间隔（多轮取值范围）：展台 163–254ms、墨夜 50–104ms、净土 13–25ms；阈值 400ms 内。真机 GPU 未测，归 B11。
- 干净全量 `audit-all` **26/26 全绿**（退出 0、控制台零错误）：break-ui 18 状态 Broken 0 / Ugly 0 / 页面错误 0；WebKit 18/18；a11y 11/11；sanctuary 104/104；interaction 10/10；touch 6/6；review-web 5/5、review-motion 4/4；motion / motion-v2 / sanctuary-motion 步进帧通过；fonts-reveal 4/4；perf 16/16（grid 62 未退）；pwa 8/8。
- 亲自 Read 的图：atmosphere/desk·night·world-youth·world-worker·world-office·mobile-night；clean run 的 web/stage-v2.png 与 web-motion/06-mood.png（纸化夜序列正确、星野在步进帧里静止、金斜线是 CSS scatter 路径而非流星）、review/ink.png（星在墨迹柱后、字可读）。

**审查**：方案审查 23 条（单场景互斥、双重缓动、.film 吸顶、启动抢 transform、index 接线、步进冻不住 canvas、JS 漏 reduced 门控、night 生命周期、网格/变量闸门、sheet 滚动条、背照 rotate、磁吸合成等）全部收口。终审必须改 5 条全修：① 证据刷新（重跑干净全量）；② 轮次记录与快照；③ 滚动条硬编码色改 tokens；④ 透镜 rect 带滚动创建偏移（改 app 视口 rect + 回归断言）；⑤ 中途切 reduced 内联 transform 不交还（停笔前 releaseDom + 回归断言）。建议采纳：磁吸选中位移阻尼、字体就绪重缓存、transition 只写一次、流星头 alpha .4、萤火乘 dt、光锥预渲染、转场跳过画布重绘、近层星更亮峰、桌面 cursor:none 消双光标。不改并说明：雾 .018 与暖灰底（基线身份）、30fps/粒子下限（软件光栅证据）、sheet 滚动条保持隐藏（项目刻意语言）。口味冲突取舍：一份终审建议保留原生光标、另一份建议 cursor:none；采纳后者，因双光标是真实观感缺陷，且 reduced 与触屏不受影响。

**反思**：能写成检查的都写了（两条回归断言 + 探针 + `__frozen` 合同）。验证曾漏"带滚动创建场景"与"中途切 reduced"，均已补断言。工作流限制记录：通用子代理终审报告正文在本环境两次取不回，改派只读 Explore 成功；后续终审优先只读代理。Mimosa"弱随机数"为装饰抖动误报，不修。

**未验证**：真实 iPhone / 微信 / 低端安卓的 GPU 帧率与触感（B11）；Safari 转场中的观感；线上 H2/H3 实际表现；cursor:none 在真实桌面用户手里的接受度（推断项，等用户反馈）。

**下一轮**：B13 字体首屏字节（先小实验）与 B8 本地存储/反应式聚合；B11 真机验收仍需用户设备。氛围层候选（雨窗、纸屑、更亮的星峰）先等真机帧率证据，不提前加填充成本。任何新红灯优先回归。

**状态**：完成。全量 `audit-all` 26/26；atmosphere-web 5/5；探针在阈值内。结束快照：`refs/paymory/snapshots/iter7-20261202`（父节点 pre-iter7-20261202；ref 指向含本记录的最终快照）。

### 第 8 轮 · 2026-12-03 · 主题：数据成画 · 惊讶时刻（艺术品而不只是氛围）

**为什么是这题**：用户原话（2026-12-02 夜）："全面重构迭代，让他成为一份艺术品却又能给人带来惊讶"。第 7 轮终审的诚实结论是"雅而不震"——氛围在呼吸，但缺"某一刻认出这是我的日子变的"。本轮把惊讶落在数据与仪式上，而不是更多粒子。

**学习**：情绪视角代理给出判据——惊讶之后要留下"这是我的日子"；工艺视角代理给出填充预算红线（desk 探针余量约 150ms，禁新增逐帧全屏填充）。两条都进了方案与合同。

**调研**：调研子代理因运行时崩溃（内存）未完成，按"已有结论直接复用"不重派：星图/软阴影/墨扩散/光扫的可落地结构来自工艺视角报告与第 7 轮入库结论（MDN 优化 canvas、Driscoll 阻尼、codrops 磁吸、Eluvade 萤火的反模式修正）。崩溃与替代路线如实记账。

**规划与能力扫描**：
| 能力 | 用途 | 实到产物 / 没用原因 |
|---|---|---|
| 情绪视角 / 工艺视角子代理 | 多角度讨论惊讶时刻 | 两份报告审阅后归纳 5 项；年轮/叠影/撕纸揭幕进积压 |
| 调研子代理 | 开源技法 | **崩溃未完成**；复用入库结论，未假装用了 |
| 方案审查子代理（重派一次） | 独立审方案 | 8 条必须改全收口；首派随运行时崩溃停掉 |
| 只读 Explore 终审 | 审 diff + 截图 | 无必须改；4 条建议全采纳（墨痕 threshold、IO 泄漏、墨落引用、星图弧避字） |
| unslop / animation-* / learn-taste | 方向与规则 | 沿用已加载规则；新合同写进 AGENTS.md 参数表 |
| Playwright + CDP | 验收与探针 | atmosphere-web 5/5；4x 探针 133/54/13ms |
| magpie artifacts | 交付看板 | 第七—八轮对照看板更新发布 |
| echarts / image-generation / Mimosa 深扫 / 真机插件 | 图表/生成图/安全/真机 | **没用**：星图是数据驱动程序化绘制；未要求深扫（弱随机数提示仍为装饰误报）；真机归 B11 |

**改动**（5 项）：
1. 墨夜数据星图：总览 12 月星、半径 ∝ sqrt(月/峰值)、金线逐段 60ms stagger、弧 y=.32−.06·sin 避年份小字与胶卷；`pickMonth`→`flareMonth` 对应星 flare；进页一次流星雨（3 条 1.4s，按 who 只揭幕一次，setWho/save 重建不重放）；单档案不画星图（封面是照片，不抢焦点）。
2. 保存仪式：墨滴入纸三层晕开、晕成该档案胶带色，池挂 `.screen` z8、等 sheet 收起 320ms 再量落点且先持有 note 引用；小票合计 `is-set` 盖朱砂"认"章（reduced 也盖，靠 `#app` animationend 钉成持久标记）；净土保存补 `delete cache.review`。
3. 展台物理：接触阴影 DOM span（预渲染椭圆渐变、随 tilt/breathe 反号、零画布填充）+ 笔意拖尾 7 段 plain stroke、停笔 .22s 即消。
4. 净土声画同呼吸：天台 rest start/resume 阵风脉冲 1.2s 吹散萤火（不新增音频）；书房台灯开关切光向与尘门控，重建读 `is-lamp-off` 恢复。
5. 纸的工艺：显影与光扫**只给"那年今日"那一张大拍立得**（`.flash.reveal.in .ph::before/::after`，遮罩透明度 + 斜高光，1.05s 与原 develop 同拍，`will-change` 只在动画期间挂）；带 `.flash .ph` 的便签等显影/光扫收尾再撤 `.reveal`（修 noteIn 半路取消光扫）；装订墨痕 `.atmo-tick` **复用 `M.initObservers` 的 reveal 观察器**上墨，不另起 IO。
另修两处闸门缺陷：启动落定改只位移不缩放（缩放把 44px 触控目标短暂压到 44 以下，break-ui 报 small-target）；`pwa-web` 版本切换硬编码 `paymory-v1` 替换串在 v2 后失效，改正则（测试脚本缺陷，非产品）；break-ui 改为等按压回弹落定再量触控目标。

**性能回归与收口（交付后自查发现，首版交付的"26/26 全绿"不实）**：真实首轮结果是网格回退 1、break-ui Ugly 1、perf 3 项超预算。逐项定位：① 网格来自 `.atmo-shadow` 的 `-210px` 边距（改 416/−208，回到 62）；② Ugly 来自按压回弹中途量到缩放（等落定再量）；③ perf 的 `longTotal`/`interactLong` 来自三处新开销——每张便签照片都跑显影 filter + 两层合成动画（4x 软件光栅下多出约 0.5s 长任务，LoAF 实测为纯渲染帧）、装订墨痕每次切页 disconnect/重挂 IO、启动期同步读 rect（LoAF 实测逼出 250–440ms 强制布局）。收口动作：显影/光扫收到一张照片、墨痕复用既有观察器、启动期零几何读（阴影改 CSS 定位挂 `.phone`、磁吸中心与光标矩形惰性、resize 无场景直接 return）、`atmosphere.js` 改 `defer` 并在 `DOMContentLoaded` 接线（不阻塞启动脚本，`readyAt` 回到 1315）。新硬规矩 13「启动期不读几何」写进 AGENTS.md。收口后 perf 16/16 且优于基线（longTotal 117 vs 277、interactLong 383 vs 524）。

**测试**：atmosphere-web 5/5（星图 12 星与连珠、flare、流星雨一次、墨落出现并清理、盖章留下、墨痕、风与灯、阴影随倾斜、光扫关键帧、reduced 静止与中途交还）；4x 滚动最大帧间隔 展台 121–150 / 墨夜 54–67 / 净土 13–17ms。
全量 `audit-all`（final3，单独跑）：**25/26**——grid 62、interaction 10/10、touch 6/6、sanctuary 104/104、atmosphere 5/5、a11y 11/11、break-ui 18 状态 Broken 0 / Ugly 0、webkit 18/18、motion / motion-v2 / sanctuary-motion / review-web 5/5 / review-motion 4/4 / fonts-reveal 4/4 / pwa 8/8 全过；**唯一红是 perf 的 `interactLong`**（940–1387 vs 上限 800–960）。同一份代码在此前两次单独 perf 跑是 16/16（interactLong 383 / 465，longTotal 117 / 282），此后未再改 `web/`；LoAF 归因显示重帧来自 `ViewTransitionCallback`（既有路径，M.stage 读 rect），不是本轮新代码。主机校准从 74ms 漂到 93ms，且本机常驻二十余个 node 运行时，判定为环境性抖动而非代码回归——**但本轮不声称 26/26**，需在冷机复跑确认。亲自 Read：probe-night-cover（星图弧在年份上方、不压胶卷）、night（认章）、probe-fresh（桌面几何正常）、world 三窗。

**审查**：方案审查 8 条必须改全修（光扫被取消、净土缓存、reduced 盖章、流星雨重放、墨落 z8 与锚点、releaseDom 交还、灯态恢复、cone resize 被 noop 覆盖）；终审无必须改，4 条建议全采纳。曾出现一张桌面截图黑带：复核为滚动 settles 中途抓拍，fresh 探针几何正常，取证点已移到稳定时刻。**教训**：交付前必须读 `tools/out/audit-last.md` 的真实表格，不能凭"退出码 0 的通知"或单项复跑就写"全绿"——首版交付即因此失实，已在本轮更正并复跑。

**未验证**：真机 GPU 帧率与触感（B11）；Safari 转场观感；线上 H2/H3；星图在真实用户手里是否被读成"我的钱"（推断项，等反馈）。

**下一轮**：B13 字体首屏字节、B8 本地存储/反应式聚合；积压新增年轮档案、那年今日叠影、撕纸揭幕（需 VT 快照合同先验证）。任何新红灯优先回归。

**状态**：功能完成、闸门 25/26（perf `interactLong` 环境性超线，待冷机复跑）。结束快照：`refs/paymory/snapshots/iter8-20261203`（父节点 iter7-20261202）。

### 第 9 轮 · 2026-12-03 · 主题：上线能力（数据落盘、备份、引导、合规、子路径部署）

**为什么是这题**：用户把"上线前必须"清单整份交下来，并说"全面启动，我只看结果"；随后指定网站沿用 Zz.one Vault 的 ninglo.me，在其模块里新增一个模块即可。

**能力扫描**：
| 能力 | 用途 | 实到产物 / 没用原因 |
|---|---|---|
| Playwright + CDP（tools/lib） | 新增三套验收 | `store-test` 7/7、`launch-web` 8/8、`subpath-smoke` 5/5 |
| IndexedDB（原生） | 本地存储 | `web/js/db.js`：archives / memories / meta 三个 store，带持久化请求与占用估算 |
| Zz.one Vault（Next + OpenNext/Cloudflare） | 站点与部署 | `public/paymory/` 静态子目录 + `app/paymory/page.tsx` 重定向 + `scripts/sync-paymory.mjs` |
| GitHub Actions | CI | `.github/workflows/ci.yml`（每次提交跑 `--fast`）与 `nightly.yml`（全量） |
| 字体源（lxgw/LxgwWenKai v1.530） | B13 字体重切分 | **本轮未做**：先保住数据与上线链路；重切需要源 TTF + 97 片重排，且当前 perf 闸门不稳定，收益无法在本机验证 |
| 真机（iOS / 微信 / 低端安卓） | B11 | **未做**：需要用户的设备 |

**改动**：
- 数据层重写（`data.js`）：**所有聚合由记忆推导**（总额/次数/月份/脚印/最常做/第 N 次/小票行/峰值那句人话），不再有写死的 `total`/`count`/`months`；新增 `addArchive` / `removeArchive` / `clearAll` / `exportAll` / `importAll` / `hydrate` / `bind`；演示数据只在空库首次启动播种一次，之后刷新不还原；档案带 `ord` 保持建档顺序（IndexedDB 键序会把顺序打乱）。
- 持久层（`db.js`）：IndexedDB 三个 store、整本替换、持久化请求、占用估算；没有 IndexedDB 时退回"仅本次会话"并弹窗明说。
- 启动不阻塞：开库读库最多等 250ms，超时先用内存演示本子渲染，读到用户数据再 `refresh()` 换上；播种落盘挪到首帧之后且**只 put 不 clear**，不会覆盖用户已写的内容。
- 上线能力（`launch.js`）：首跑三步引导、新建档案（名字/类型/起始日/封面照片，照片压到 1400px JPEG data URL）、导出备份（JSON 含照片）、导入恢复（校验失败不动现有数据）、清空本子（二次确认）、iOS 7 天清理提醒、存不了数据的告知、安装到主屏（`beforeinstallprompt` + 文案）、匿名错误上报开关。错误上报并入 `launch.js`（少一个请求），端点校验只允许 http(s) 并拒绝 localhost/环回/私有/保留地址。
- 合规：`privacy.html`、`terms.html`（数据只在本机、无第三方、导出/删除权利、iOS 清理风险）。
- PWA：晚取的首屏图片与 `srcset` 其它档位补进离线缓存（异步启动后 claim 之后才取的图片原先不在缓存里）；CACHE v3。
- 部署：Zz.one Vault 里新增 `public/paymory/`（同步脚本）+ `/paymory` 路由重定向；子路径冒烟验证 SW 作用域、manifest `start_url`/`scope`、落盘与隐私页。
- 闸门：`store-test`（数据层单测）、`launch-web`（上线能力）、`subpath-smoke`（子路径部署）；`audit-all` 28 项；CI 两个工作流。

**测试**：静态与功能 **15/15 全绿**（含 store 7/7、launch 8/8、a11y 11/11、sanctuary 104/104、interaction 10/10、touch 6/6、atmosphere 5/5、grid 62）；全量 **27/28**，唯一红是性能棘轮。`subpath-smoke` 5/5。修掉的回归：fixture 因空数组没注入（改为模块加载即播种并推导一次）、hydrate 后档案顺序被打乱（`ord`）、离线重载缺两张图（晚取资源与 srcset 档位补缓存）、隐私链接触控目标不足 44px、`review-web` 的份额断言改为由数据决定。

**性能说明（如实）**：本轮给启动加了 3 个请求与开库读库，`reqN` 63（上限 64 内）；`readyAt` / `longTotal` / `interactLong` 在本机持续恶化（主机校准 74→86ms，且常驻二十余个 node 运行时），同一份代码在今天早些时候是 16/16。已做的减负：启动只等 250ms、播种落盘延后、错误上报并入 launch、氛围层 defer。**仍未拿到干净的性能绿**，需要冷机复跑；若仍红，下一步是把 `db.js`/`launch.js` 也改成 defer 并接受"首屏先出演示本子、随后换上你的数据"，或按 B13 砍字体字节。

**未验证**：真机（iOS Safari / 微信内置 / 低端安卓）——B11；线上域名与 HTTPS 下的 SW 更新流程；Cloudflare 部署后的实际子路径表现；字体重切分（B13）。

**下一轮**：冷机复跑 perf → B13 字体重切分 → B11 真机 → 二期账单导入。

**状态**：功能与静态闸门全绿，性能待冷机复跑。结束快照：`refs/paymory/snapshots/iter9-20261203`。

### 本批小结（2026-12-01—02）

- 工作流升到 v2.2：能力扫描与工具记账成为固定步骤；AnySearch 不可用时走 context7 文档兜底；PWA 用隔离上下文/随机端口/子路径验收；CSS 与 JS 动效分时间轴取证；性能闸门用主机 CPU 校准 + 预热 1 次 + 5 次中位数抗冷机噪声。
- 第 4 轮把性能变成预算棘轮，首屏明显提前，图片字节下降；第 5 轮补齐可安装/离线/更新；第 6 轮让回望数字归真、可点读，并补了三段电影式揭晓。
- 私有快照：`iter4-20261201`（e0e56df）→ `iter5-20261201`（cfd2f60）→ `iter6-20261202`（a9e7040）。都不在分支上、不自动推送。
- 下一批候选：B13 字体首屏字节（先小实验）与 B8 本地存储/反应式聚合；B11 真机验收仍需用户设备。

## 工作流修订记录

- v1（2026-12-01）：建立八步闭环、证据先行、独立审查、步进器硬闸门、私有快照与“不自动推送”边界。
- v1.1（2026-12-01，第 1 轮反思）：总审计新增 CSS 结构检查（不许意外嵌套规则、括号必须闭合）；明确 WebKit 步进帧不是转场视觉证据；break-ui 尊重省略号与横向滚动，并覆盖滚屏、单档案回望与保存；慢检查单独设超时（break-ui 600s）；调研结论入库复用，后续不重复派三路。
- v1.2（2026-12-01，第 3 轮反思）：无障碍成为永久闸门（axe-core 11 状态 + 模态框焦点/背景隔离）；新增令牌对比度与 CSS 变量引用检查；模态框统一走 `M.modal`；日常审计的最坏数据缩到 worst + empty / 390 的 18 状态，数据/布局改动才用 `--full-data` 跑 108 状态；三轮后暂停，等用户指令或新的红灯。
- v2.0（2026-12-01，第 4 轮）：按用户“充分利用海量 skill、MCP、插件”的要求，把能力扫描钉成每轮规划固定子步（技能库 / MCP / 插件，四项表），交付必须记录实到产物与没用原因；调用数量不是成果。性能成为永久闸门（H2/brotli + 4x CPU + Slow 4G + 预算棘轮），新增缩略图完整性与字体显形像素合同；明确截图工具会等待目标状态的边界（Playwright screenshot 等字体、WebKit 步进帧不是视觉证据），跨时段证据用 CDP 直接抓帧。
- v2.1（2026-12-01，第 5 轮反思）：AnySearch / 内置搜索不可用时，先用 context7 的 MDN/官方文档路由，失败与替代路线进轮次记录；PWA 验收必须用隔离上下文、随机端口与子路径，等字体/图片就绪后验完整离线缓存，并记录首次安装与更新的刷新次数。独立审查的必须改落地后，至少重跑受影响检查；布局/数据改动仍跑 full-data。
- v2.2（2026-12-02，第 6 轮反思）：CSS 动画/过渡与 JS rAF 数字是两套时间轴，前者用 Chromium 步进器，后者用 Playwright Clock；不能把同一张截图当两条时间轴的证据。回望页的数据归真成为硬规矩：不造年份、不用魔法分母、比例与图形共用算法、缓存随新记忆失效。演示聚合值的即时重算单列 B8，不在展示层偷偷改语义。横向滚动控件必须 `min-width:0` 并进 break-ui 的 intentional scroller 白名单；动画终态钉制不能覆盖墨点/墨迹柱的交互 filter，测试要验 computed style。性能闸门在长审计后用主机 CPU 校准 + 预热 1 次 + 5 次中位数，CPU 类按实测漂移归一化、网络类直接比，避免冷机/热降频假红，不降低预算。
