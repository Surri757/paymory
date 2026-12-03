# Paymory 项目指令（每次会话自动生效）

## 项目
Paymory = pay + memory。记录消费与陪伴的记忆应用：记忆（原子事件）+ 档案（任意泛化主体：店/宠物/物品/人/订阅/事件，完全来自生活），金额是可选维度。路线：一期网页版 → 二期小程序 → 三期安卓支付感应（NotificationListenerService，参考开源 SmartLedger / jizhang / AutoBookKeepingBeta）。

一期正式代码在 `web/`：原生 HTML/CSS/JS，无构建、无框架、无第三方运行时。`prototype/` 是第一轮原型，只作归档，不再改动。

## 迭代工作流（2026-12-01 起）
**用户说“迭代 / 继续迭代 / 优化一轮”时，先读 `docs/iterate.md` 最后一轮，按八步闭环直接跑，不再从零讨论。** 用户说“持续”时，本会话最多连跑 3 轮，每轮交付一段说明。

- 学习 → 调研 → 规划 → 执行 → 测试 → 审查 → 反思与精化 → 交付。
- 用户提出口味纠正 → 立刻走学习步骤；审计变红 → 先修回归。
- **每轮规划前固定做能力扫描**（skill 库 / MCP / 插件），按 `docs/iterate.md` v2 的四项表记录用途与不用原因；执行时真用上并留下产物，交付时如实记账。不假装用了，也不为了凑数调无关工具。
- 每轮结束拍私有快照，父节点指向上一轮快照；**不自动提交、不自动推送**。
- 本会话没有 CreateWorkflow / CronCreate，不要假装有后台定时。跨会话靠本文件和 `AGENTS.md` 的触发点续跑。

## web/ 怎么读
- `index.html` 依次加载 `css/tokens → base → parts → journal → night → sanctuary → motion`，`js/data → stickers → ui → motion → sanctuary → pwa → main`。classic script + 全局 `PM` 命名空间。
- PWA：`manifest.webmanifest` + `sw.js` + `img/icon*.png`；正式域名自动注册 SW，本地默认不注册，只有 `?pwa=test` 才启用，避免缓存干扰开发与最坏数据注入；本地无查询页会注销测试 SW 并清 `paymory-` 缓存。SW 安装缓存外壳，导航 network-first、资产 stale-while-revalidate；首次接管后把页面已用资源补进 Cache API，新版本先等待、用户点“刷新看看”才激活。
- 桌面是“深色桌面上摆一台手机”的展台，带展台导航、桌面照片和指针光照；≤560px 去掉展台，整屏就是本子。
- 主标签：本子 / 档案夹 / 回望 / 扉页；标签栏正中“贴一张”。另有课后天台 / 交班以后 / 城市书房三处净土，从扉页或展台进入。
- 字体：霞鹜文楷（97 个 unicode-range 切片，在 `fonts/lxgw/`），大数字用 Noto Serif SC 600 拉丁切片。不引外部字体。字体 CSS 用 `index.html` 里的 `<link>` 先于 `tokens.css` 加载，**不要改回 `@import`**（会多一个串行来回）。启动时纸和照片先显，字由 `is-font-wait` 藏到字体加载或 1.5s 超时。
- **字体重切分（B13，已完成）**：首屏只拉一片关键片 `fonts/lxgw/files-v2/lxgwwenkai-regular-critical.woff2`（应用文本用到的字，905 字约 179 kB），其余 97 片仍在 `files/` 里懒加载，但它们的 `unicode-range` 已去掉关键片的字。改文案或演示数据后如果新增了字，必须重切：解析 `lxgwwenkai-regular.css` 的 97 个 `@font-face` → 应用文本字符集 ∩ 各片 range → 逐片子集化到 `files-v2/tmp-*.woff2` → `fontTools.merge` 合并成关键片 → 重写 CSS（关键片在前，其余分片 range 减去关键集）→ 跑 `node tools/font-coverage.cjs` 与 `node tools/fonts-reveal.cjs`。**不要手改这份 CSS**。
- 图片：原图在 `web/img/`，五档缩略图在 `web/img/thumb/`（96 / 192 / 240 / 320 / 480），由 `tools/img-thumbs.cjs` 生成，`thumb/manifest.json` 记录源图哈希与档位字节；小头像、小拍立得、贴纸册用 `PM.ui.img(src, alt, lazy, [1x, 2x])`（也接受单数字，自动配 `w*2`），便签里的大拍立得和档案封面继续用原图。新增照片后跑 `node tools/img-thumbs.cjs` 再 `--check`。
- 颜色只从 `tokens.css` 取：墨三档、朱砂 `--red #B5432F`、纸、墨夜的金与奶白。淡墨 `--muted-on-paper / --ink-3 #7A6A52` 用于要读的小字，纸上对比度 ≥ 4.5:1；牛皮纸用更深的 `#6B5B45` 与朱砂 `#A23B28`；墨夜淡奶白 `--cream-3 #9A8A70`。不要为了“更淡”破坏对比度，`tools/contrast-audit.cjs` 是硬闸门。
- 全部是演示数据，在 `js/data.js` 的 `PM.store` 里，“今天”取当天，不落库。`tools/break-ui.cjs` 靠 data.js 里的 `__PAYMORY_FIXTURE_ANCHOR__` 注入最坏数据；不要删那行锚点。
- 回望页的数字必须能指回真实数据：墨迹只画当前一年、按 `max(month)` 归一化，100 点与“每 100 块”共用同一套 100 点分配；月份句由数据推导，不写死。贴一张后至少 `delete cache.review`。档案总额/次数/月份的即时重算，以及 archives/me/detail 的缓存失效矩阵，仍归 B8，不要在演示层偷偷改语义。

## 转场与入场的硬规矩
都是确定性逐帧验证踩出来的，改动前先看 `tools/motion-web.cjs` 的产出。

1. **页面这一层命名在 `.app` 上**（看得见的那一屏），不在 `.page` 上（整张长纸，四千多像素高）。状态栏、灵动岛各自命名，浮在页面上面。命错了，每次转场标签栏和状态栏都会被盖住，结束了才弹回来。
2. **转场期间屏幕上只能是快照。** 快照底下是一张不透明底图，不是活页面。每一帧都得有一张不透明页面快照盖满 `.app`：旧页保持不透明、退后压暗（`vtSink`），新页从上面浮上来；只有“收回”是旧页在上面散开（给旧图 `z-index: 1`）。
3. **入场分两段**（`main.js` 的 `enter()`）：DOM 换上去时 `M.stage()`——数字归零、屏里待入场元素先走到 240ms 停住；转场结束 `M.observe()` 让它们落定、数字滚上去。不这么做，动画会在快照底下偷跑，转场一结束画面就跳。`.reveal` 默认藏着；新增入场元素必须带 `.reveal` / `.rv-s` / `.rv-a`，且页面经过 `enter()`。
4. **共享元素两头都要命名，名字在拍旧画面之前就在。** 贴纸 ↔ 封面叫 `hero`，列表便签 ↔ 大卡卡面叫 `mcard`。展开后撤名的，收回前重新命名；新画面里原位置那张要撤名并 `visibility: hidden`。
5. **新旧两张图交叉不能有缝。** 旧的匀速退、新的减速进，全程 .44–.46s。
6. **sheet 判速按最近 100ms 的采样算平均速度**；最后一次移动过去 80ms 以上按停住处理。只看最后一次移动的瞬时速度，“拖一下、停住、再松手”会被当成甩。
7. **world 转场**（三处净土之间）：根页面按方向换章，场景窗 `world-scene` 与导航 `world-tabs` 各自连续过渡；不用整页模糊；快速连切停在最后选择。离开页面要清理计时器与声音。
8. **步进器的边界**：Chromium 的步进帧可以判断转场视觉；Playwright WebKit 的截图捕不到转场伪元素（2026-12-01 四组对照实测），只能验最终状态与动画存在性。WebKit 转场中的观感必须真机看，不能拿它的步进帧改产品。
9. **模态框**：sheet / 记忆卡 / 分享卡统一走 `M.modal`：打开后背景 `.stack` inert、焦点移到对话框容器、Tab 限制在框内，关闭后归还焦点。不要绕过它直接 `hidden = false`。
10. **启动显形分两段，别为了字体把整页藏住。** `boot()` 立刻加 `is-ready`，纸、照片、胶带先出来；`.screen/.brand/.desk` 加 `is-font-wait`（`-webkit-text-fill-color: transparent`），`doc.fonts.load` 完成或 1.5s 超时后再加 `fonts-ready` 并拿掉它。`fitStage()` 必须在 boot 最前面（只读 innerWidth/innerHeight），不能在 DOM 变更后写 `<html>` 的 `--fit` 触发整树强制回流。改这段先跑 `node tools/fonts-reveal.cjs`。**Playwright `page.screenshot()` 会等 `document.fonts.ready`，拍不到“字藏着”的中间态；这类跨时段证据用 CDP `Page.captureScreenshot`。**
11. **回望页有两套时间轴。** 金线、点阵、墨迹是 CSS 动画/过渡，用 Chromium 步进器；19 年数字是 JS rAF，用 Playwright Clock 验延迟与滚动。不能把 CSS 步进帧里的 JS 数字当证据（它不随步进器走），也不能拿 Clock 帧证明 CSS 曲线。
12. **氛围层（`atmosphere.js`）的合同。** 一条共享 rAF；画布 30fps 停笔式重绘、DOM 手感（倾斜/阴影）每帧走；读 `window.__frozen`，步进器冻结时画布保持上一帧，逐帧证据才确定。极简档下展台没有场景，但只要桌面有细指针就保持这一条 loop（否则微倾与阴影会死）。desk 场景与一个页面场景（night / 三处净土）并发；`sync(app)` 幂等，`setWho`/`save` 重建回望 DOM 后重绑。屏外（IO）、标签隐藏、reduced-motion 都停笔；reduced 只留一帧静态。JS 逐帧驱动的元素必须收掉它的 transform 过渡（`.phone`、展台导航），否则与 CSS 过渡双重缓动发黏；启动关键帧一律 `backwards` 填充，播完把 transform 交还变量/JS。磁吸与 `.is-on` 的 4px 合成；闪回背照视差要合成基础 rotate。涟漪池挂 body（`#app` 的 animationend 会钉终态）。滚动条只主题化浏览器窗口那一条，本子与横卷轴仍刻意隐藏。改这段先跑 `node tools/atmosphere-web.cjs`（含 4x CPU 下展台/墨夜/净土滚动帧间隔探针）。
13. **启动期不读几何。** 氛围层所有 `getBoundingClientRect` / `clientWidth` / `cacheNav` 都必须惰性（第一次指针移动、或有场景时的 resize 才读）；阴影位置交给 CSS（挂在 `.phone` 里 `z-index:-1`），不量 rect。实测：启动期同步读 rect 会在 4x CPU 下逼出 250–440ms 强制布局，直接打爆 `readyAt` / `longTotal`。同样，resize 处理器在没有场景时直接 return。
15. **片头（一次性，约 2.6 秒）**：`html.is-overture` 期间只有一条时序——光起 `.stage__light` 0.7s → 纸现 `.screen` 0.5s 延迟 .8s → 名字 `.brand__logo` 1.1s → 那句话 `.brand__tl` 1.45s → 其余（导航、描述、页脚、桌面纸签、`stage__word`）2.0s；全部 `--ease-out`、`both` 填充。`main.js` 在 `is-ready` 后加类、把 `M.observe()` 推到 1.3s（纸现之后便签才落定）、2.8s 摘类并加 `html.ov-done`（**防止启动关键帧重播，否则光会再暗一次**）。只播一次（`meta.overtureSeen` + sessionStorage）；`?overture=1` 强制、`?overture=0` 关闭；减少动态与自动化测试默认不播。改这段先跑 `node tools/overture-web.cjs`（逐帧记录各元素亮过 0.5 的时刻，按顺序断言，不依赖本机快慢）。
14. **数据层与持久化合同（上线后最重要的一条）。** 记忆与档案落 IndexedDB（`js/db.js`），`PM.store` 保持同步 API、变更后调 `db.put*` 落盘。**所有聚合值由记忆推导**（`derive()`：总额/次数/月份/脚印/最常做/第 N 次），不再有写死的 `total`/`count`/`months`；改数据语义必须同时改 `tools/store-test.cjs` 与 `tools/review-web.cjs` 的期望。演示数据只在空库首次启动播种一次（`meta.seeded`），之后刷新不还原。测试 fixture（`window.__BREAK_SCENARIO__`）与 `?demo=1` 不落库并 `freezeDerived(true)`，保留 fixture 写死的边界值。任何变更后 `PM.main.refresh()` 清全部页面缓存重画。导出是用户主动行为（JSON + data URL 照片），导入整本替换并校验，清空要二次确认。自动化测试里 `navigator.webdriver` 为真时不自动弹引导/提醒（否则背景 inert 挡住点击）；要验引导就用 `tools/launch-web.cjs` 把 webdriver 伪装成 false。

## 动效参数（当前值）
- **按下**：`.is-down` 由 pointerdown/up 事件委托管理，勿用 `:active`。120ms `--ease-io`；便签和拍立得 scale .96 + 摆正 + `brightness(.94)` + 影子收到 .06，小件 scale .94。**松手** 350ms `--ease-spring` 回弹。写在悬停媒体查询外面。
- **悬停**（仅 `hover: hover` 且 `pointer: fine`）：摆正、上浮 3px、影子 .44 变大变软，240ms `--ease-out`。
- **入场**：`noteIn` 500ms `--ease-out`，stagger 34ms；红笔圈 `draw` 延迟 .55s。拍立得 `develop` 1.05s **只给"那年今日"那一张大拍立得**（`.reveal.in .flash .ph::before` 遮罩透明度显影 + `::after` 光扫），其余便签照片不跑——每张都跑两层合成动画在 4x 软件光栅下会多出约 0.5s 长任务（实测）。只有带 `.flash .ph` 的便签等显影/光扫收尾再撤 `.reveal`。首次加载 `.screen` 的 320ms 淡入沿用现值；字体显形是一次状态切换，不另加动画。
- **回望揭晓**：19 年金线 `transform var(--t4) --ease-sheet`、逐条 60ms；末条起跑 420ms 后数字滚 640ms（2 位）。100 墨点同组 3ms、组间 80ms，`var(--t3) --ease-spring`，图例只动 opacity、与组首点同拍。墨迹柱 `transform var(--t4)`、逐月 28ms；808ms 第二拍峰值 opacity `var(--t2)`、句子 `rise var(--t4)`。reduced-motion 全部直接到终态。
- **转场**：`tab` / `filter` / `paper` 240ms；`mood` 500ms，旧页虚化压暗再散开，新页晚 120ms 透出；`push` / `pop` 350ms，新页从右盖入、左缘带投影，旧页左让 26%；`open` / `close` 350ms，hero 组 .46s；`card` / `card-out` mcard 组 .44s；`memory-next` / `memory-prev` 350ms，卡面出、下一张进；`world` .46s。
- **记忆卡手势**：横滑超过 64px 或速度 > .55px/ms 切上一张/下一张；下滑超过 88px 或速度 > .55px/ms 收回。档案封面横滑阈值 56px。
- **sheet**：500ms `--ease-sheet` 弹出，300ms 加速收起；拖拽超过高度三成或甩得够快（> .5px/ms）收起。
- **数字滚动**：easeOutExpo，`min(900, 420 + 位数 × 110)` ms，每位定宽 `.56em`。
- **触觉** `navigator.vibrate`：换标签 8ms，按压/打开 10ms，保存 `[15, 40, 25]`；iOS 从不支持，静默跳过是正确行为。
- 四档时长 `--t1..t4` = 120 / 240 / 350 / 500ms；曲线 `--ease-out / in / io / spring / sheet`。
- **降级**：`prefers-reduced-motion` 时全部动画 .001ms，不走 View Transition。
- 动的只有 transform 和 opacity，两处有意的例外：按下的 brightness、墨夜转场里快照的 blur。低端安卓真机帧率仍未测。
- **屏外跳过布局**：只用 `.day + .day { content-visibility: auto; contain-intrinsic-size: auto … }`，左右各留 8px 防倾斜被 paint 包含裁掉；**不能加到带 `view-transition-name` 的元素或其命名子树上**。记忆卡开/收时 `motion.js` 给来源 `.day` 加 `is-mcard-source` 临时恢复 `visible`，转场后移除；`motion-v2.cjs` 第 18/19 组步进帧验这件事。滚动条尺寸变化与真机帧率仍需 B11 验证。
- **氛围层（极简档，2026-12-03 起）**：每条动效必须对应一个产品事实（数据、动作、物理、声音），纯装饰一律关掉。**留着**：墨夜星图（12 月星、半径 ∝ sqrt(月/峰值)、金线逐段 60ms、点月份 flare）、保存墨落与小票盖章、显影光扫（只给"那年今日"那张）、交班蒸汽、天台萤火与阵风、书房台灯光向、展台接触阴影与整机微倾、按压墨晕。**关掉**：展台尘光与光锥、笔意拖尾、光标伴侣（桌面恢复原生光标）、玻璃扫光、磁吸导航、空闲呼吸、流星雨、雾、指针镜头光、书房灯尘、装订墨痕。开关是 `atmosphere.js` 顶部的 `CALM`。新增动效前先回答"它表达的是哪件产品事实"，答不上来就不要加。
- **数据成画与仪式（第 8 轮）**：墨夜总览星图 12 月星、半径 ∝ sqrt(月/峰值)、金线逐段 60ms stagger、alpha ≤ .35，弧 y=.32−.06·sin 避年份小字与胶卷；单档案不画星图（封面是照片）。`pickMonth` → `flareMonth`。保存墨落池挂 `.screen` z8（scrim 7 之上、sheet 9 之下），等 sheet 收起 320ms 再量落点、先持有 note 引用；晕色取该档案胶带色。小票合计 `is-set` 盖朱砂"认"章（reduced 也盖），章在 `#app` 内靠 animationend 钉成持久标记。接触阴影是 `.phone` 里的 DOM span（CSS 定位 `left:50%; bottom:-44px; z-index:-1`，预渲染椭圆渐变，JS 只写随 tilt/breathe 的相对偏移，不读几何），笔意拖尾 7 段 plain stroke、停笔 .22s 即消。天台 rest start/resume 阵风脉冲 1.2s；书房灯熄读 `is-lamp-off` 恢复、尘只留窗光侧。显影光扫 `.reveal.in .flash .ph::after` 1.05s 与 develop 同拍（只给那年今日那张）；装订墨痕 `.atmo-tick` **复用 `M.initObservers` 的 reveal 观察器**上墨（不另起 IO；另起 IO 每次切页 disconnect/重观会在 4x CPU 下多出几百毫秒长任务）。

## 技能自动触发表（按阶段自动调用，无需用户指示）

| 触发时机 | 自动调用的 skill | 做什么 |
|---|---|---|
| 任何新建或修改界面/页面的任务，开始前 | `unslop`（视觉版） | 先写五行方向（Product/Character/World/Moments/Signature） |
| 任何界面交付前 | `unslop`（视觉版） | 过检查单 + `node tools/grid-audit.cjs`；色彩温度遵循手帐双轨制，不用“克制单 accent”覆盖票根/胶带/金墨世界；动效以上面参数表为准 |
| 写 README / 文案 / 文档时 | `unslop`（写作版） | 去 AI 文风（无感叹号、无空洞词、无套话结论） |
| 真正的带坐标轴图表 | `echarts` | 回望页目前不用它：数据图形是 CSS/SVG 手画的。只有要上带坐标轴的图才引入；本地库在 `prototype/echarts.min.js`，勿走 CDN |
| 任何界面/动效设计 | `animation-vocabulary` + `animation-performance` | ease-out、短时长、stagger、只动 transform/opacity；与参数表冲突时以参数表为准 |
| 性能 / 字体加载 / 渲染时机 | `animation-performance` + chrome-devtools MCP + `tools/perf-web.cjs` | 先指原因（字节、连接排队、强制回流、光栅）再改；不靠撒 `will-change`；基线在 `tools/perf-baseline.json`，`--gpu` 看真实帧间隔 |
| PWA / 离线 / 安装 / 更新 | `context7` 查 MDN + `tools/pwa-web.cjs` | manifest 192/512/maskable、相对 scope、SW 注册/缓存/离线重载/更新刷新；本地只认 `?pwa=test`，不碰其他审计的上下文 |
| 新增或替换照片 | `tools/img-thumbs.cjs` + `--check` | 生成五档缩略图与新鲜度清单，模板按显示尺寸用 `PM.ui.img(..., [1x, 2x])`；原图不动 |
| 改启动 / 字体显形 | `tools/fonts-reveal.cjs` | CDP 真实帧的像素合同；慢字体、超时、即时三组 |
| 网页版正式编码阶段 | `frontend-design` | 先过“AI 味特征清单”；红笔色用朱砂 #B5432F，勿回退陶土橘 |
| 动效/转场设计或审查 | `ios-hig-design` + `apple-design` + `animation-vocabulary`；审查用 `review-animations` / `improve-animations` | 44pt 触控、返回写上一页名、sheet 可下滑、安全区；`design-mobile-apps` 是付费 API 封装，用不上 |
| 最坏数据 / 空状态 / 长文本压力测试 | `break-ui` | 只换数据不换组件；先报告再修；fixture 留在 `tools/fixtures/` |
| 无障碍、焦点、语义、对比度 | `a11y-debugging` | `tools/a11y-web.cjs` 是永久闸门：11 个状态的 axe 规则 + 模态框焦点/背景隔离；`contrast-audit` 与 `css-vars-audit` 在静态阶段拦颜色和变量回退 |
| 用户提出设计纠正 | `learn-taste` 的规矩 | 只收用户表达过的口味；原因没给就标“推断”等确认；能写成检查就不只写句子 |
| 任何网页界面做完，交付或提交前 | `tools/` 自检脚本 | 截图 → 用 Read 看图 → 修 → 重跑。动效只认 Chromium 步进器的帧 |
| 部署上线阶段 | `zcode-site:site-deploy` | 网页版发布 |

技能实际位置：`unslop` / `animation-*` / `frontend-design` / `ios-hig-design` 在 `C:\Users\38235\.agents\skills\`；`apple-design` / `break-ui` / `a11y-debugging` / `emil-design-eng` / `improve-animations` 在 `C:\Users\38235\.zcode\skills\magpie-skills\.skills\`；`review-animations` / `learn-taste` 在 `C:\Users\38235\.zcode\skills\`。不要安装列表里没有、或装了不用的东西。

## 自检工具（`tools/`，开发用，不参与站点运行）
先起本地服务：`npx http-server . -p 8377 -s -c-1`（关缓存），站点 `http://127.0.0.1:8377/web/index.html`。

| 命令 | 做什么 |
|---|---|
| `node tools/audit-all.cjs` | **总入口**：全部 30 项检查；最坏数据默认跑 worst + empty / 390 的 18 个状态，`--fast` 只跑静态与功能断言，`--full-data` 跑四组×三宽度的 108 状态（数据/布局改动时用）；产出 `tools/out/audit-last.json` / `.md` |
| `node tools/perf-web.cjs` | H2 + 文本压缩 + 4x CPU + Slow 4G，主机 CPU 校准 + 预热 1 次 + 测 5 次取中位数；CPU 类指标按实测主机漂移归一化，网络类直接比；和 `tools/perf-baseline.json` 比。`--gpu --tag=gpu` 看 GPU 帧间隔，`--update` 只在有意的性能改动后刷新基线 |
| `node tools/fonts-reveal.cjs` | CDP 真实帧验“纸先出、字等字体”：慢字体 / 1.5s 超时 / 即时三组，标题区域按像素查墨 |
| `node tools/pwa-web.cjs` | 自带静态服务验 manifest / 图标 / SW 注册 / 完整离线缓存 / 断网重载 / 更新提示与激活刷新；不依赖开发服务器 |
| `node tools/pwa-icons.cjs` | 从 `web/img/icon.svg` 生成 152/167/180/192/512 与 maskable 图标 |
| `node tools/img-thumbs.cjs` | 生成 `web/img/thumb/` 五档缩略图与 `manifest.json`；`--check` 查完整性、源图哈希与字节新鲜度，进静态闸门 |
| `node tools/break-ui.cjs` | 四组最坏数据 × 三档宽度，含滚屏、单档案回望与实际保存；Broken 或页面错误即失败（总入口给它 600s） |
| `node tools/webkit-web.cjs` | Playwright WebKit 冒烟：四主标签、三处净土、记忆卡、sheet、减少动态、转场最终状态 |
| `node tools/shots-web.cjs` | 23 张桌面整页截图 |
| `node tools/shots-mobile.cjs` | 6 张手机全屏截图 |
| `node tools/motion-web.cjs` / `motion-v2.cjs` | Chromium 确定性逐帧；v2 还验屏外 `.day` 里记忆卡的开/收（来源段临时 `is-mcard-source`） |
| `node tools/review-web.cjs` | 回望真实年份/峰值/100 点、月份点读、图例高亮、贴一张后回望缓存、reduced-motion |
| `node tools/review-motion.cjs` | 回望金线/点阵/墨迹用步进器，19 年数字延迟用 Playwright Clock；两套时间轴分开验 |
| `node tools/sanctuary-web.cjs` / `sanctuary-motion.cjs` | 三处净土功能断言与逐帧 |
| `node tools/atmosphere-web.cjs` | 氛围层合同：画布在且尺寸对、帧在走、指针回应、换景不叠 loop、reduced 静止、屏外停笔、离开拆干净；附 4x CPU 下展台/墨夜/净土滚动帧间隔探针 |
| `node tools/store-test.cjs` | 数据层单测：聚合由记忆推导、新增/删除即时重算、导出/清空/导入往返、坏备份被拒、错误上报端点只允许 http(s) 且拒绝本机与内网 |
| `node tools/font-coverage.cjs` | 字体重切分验收：应用文本全部落在关键片、关键片文件存在、其余分片的 range 不再包含关键片的字 |
| `node tools/launch-web.cjs` | 上线能力：首跑引导、新建档案、落盘后刷新仍在、导出/清空/导入往返、隐私页可达、存不了数据时明确告知 |
| `node tools/overture-web.cjs` | 片头：光起 → 纸现 → 一句话落定 → 交还本子的顺序与节拍（逐帧记录）、播完摘类且不重播启动动画、只播一次、减少动态不播 |
| `node tools/interaction-web.cjs` / `touch-mobile.cjs` | 交互断言 / CDP 真实触摸 |
| `node tools/poster-test.cjs` | 分享卡片全流程并导出原图 |
| `node tools/grid-audit.cjs` | 间距报告；总入口做“不得比上次更差”的棘轮 |
| `node tools/icon-audit.cjs` | 12 个界面图标逐一匹配 Lucide 1.85.0，许可证与包装属性完整 |
| `node tools/a11y-web.cjs` | 11 个页面状态的 axe 规则 + 模态框焦点/背景隔离；critical/serious 即失败 |
| `node tools/css-vars-audit.cjs` | 所有无 fallback 的 `var(--name)` 引用必须有定义；可选变量允许 fallback |
| `node tools/contrast-audit.cjs` | 纸、卡纸、牛皮纸、墨夜与朱砂按钮的令牌对比度必须 ≥ 4.5:1（23 组） |

- 子脚本统一用 `L.finish(errors)`，控制台错误必须变成非零退出码。
- **动效验收只用 Chromium 步进器**。连拍截图和 CDP screencast 在 View Transition 期间都不可靠。WebKit 的边界见硬规矩第 8 条。
- **截图工具会改变时序**：Playwright `page.screenshot()` 等 `document.fonts.ready`，不能用来拍字体加载中的显形；headless 软件光栅会把首帧拖长，帧间隔用 `--gpu` 有头复测。真实手机仍归 B11。
- `tools/lib.cjs` 支持 `engine: 'chromium' | 'webkit' | 'firefox'` 与 `headless`；CDP 相关脚本只能跑 Chromium。

## 约定
- 金额、日期、时间一律 `tabular-nums`；月和日都补零（`03.03`）。
- 间距走 4px 网格；小控件内部允许 2px 微调，恰好居中的奇数值保留。
- 图片尺寸跟着显示走：24–44px 的圆头像用 96/192，104–180px 的小拍立得用 192/320 或 240/480，125–240px 的小背照用 240/480；便签大拍立得和档案封面用原图。`srcset` 两档都必须是实际生成的资源，传错档位由 `PM.ui.img` 回退原图，不能产生 404；`--check` 还会抓源图已变但缩略图过期。
- PWA 资源变更要同时看 `sw.js`：新核心文件进 `SHELL`，首次加载才用到的字体/图片由 `CACHE_URLS` 补缓存；改 SW 必须升 `CACHE` 版本号。本地测试只用 `?pwa=test`，不要让默认开发地址注册 SW。
- 横向滚动容器（胶片、月份轴）自身要 `min-width:0`，子内容才不会撑破 `#app`；新增 intentional scroller 要同步 `break-ui.cjs` 的 `inScroller` 白名单。`animationend` 的终态钉制不要钉 `.dot` / `.ink12 i` 的 `filter`——它们是图例高亮与月份选中状态，不是动画终态。
- 界面禁止 emoji 当图标（贴纸是 SVG 插画，不是 emoji）。`PM.ui.icon` 统一使用 Lucide 1.85.0（许可证在 `web/js/LUCIDE-LICENSE.txt`），尺寸与 1.7 笔画沿用项目约定；不要混回自绘 SVG。状态栏系统图标、贴纸与手绘圈线不属于图标集。
- 源码一律用 Write / Edit 写，Bash 写源码会被 Mimosa 钩子拦。
- 账单 CSV 解析参考开源：KeepAccounts_v2.0、alipay2moneywiz。
- 提交、推送只在用户要求时做；用户是主作者，要求推送时直接提交到 `main`，不开分支、不开 PR。
