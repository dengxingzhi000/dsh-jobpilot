# JobPilot 求职看板 UI/UX 专家评审

- 评审人：dashboard-ux-reviewer（独立 UI/UX 评审；只读产品文件，未改任何产品代码）
- 日期：2026-12-15
- 对象：`dsh-jobpilot` 的 `client.js` → `JobPilotDashboard`（606–904）与 `DASH_CSS`（322–448）、`lib/dashboard.js`、`docs/DASHBOARD.md`
- 实看截图（`read_image`，均为 1923×1234 暗色）：
  - 空状态：`C:\Users\Deng\.dsh\attachments\v1\objects\b1\b19c85c08d711719d4825b1a041cd5818785b4eab3eab7a6b2599ae2ce42708c`
  - 演示数据顶部：`C:\Users\Deng\.dsh\attachments\v1\objects\c7\c7868bb81592af4c5d647b7b5fc9d18eca3280af632e21b54dca59e62aa4d97f`
  - 演示数据中部 + 展开评分明细：`C:\Users\Deng\.dsh\attachments\v1\objects\e2\e2b527ed9fdda4497658d44768e6ea037d13f2b19299ed8088b13aaddeed9d05`
  - 对照参考（我现场切到「上下文洞察」页截取）：`C:\Users\Deng\.dsh\attachments\v1\objects\af\af82d64b33540be893c63665a4298a644f1f64f33d70d1af9efd744bdf74c7ed`
- 复核方式：`read_image` 目视 + 读码 + `node` 跑 `buildDemoOverview()` 对数 + Pillow 取色/算对比度；未做屏幕阅读器与浅色主题实测，a11y 结论只来自 DOM/CSS 静态证据。

## 总体判断

**达到了参考「上下文洞察」页的视觉基线与结构骨架，但没有完全达到它的“可探索仪表盘”水准。**

视觉上是一套合格的 DSH 原生卡片页：一级侧栏入口 → hero → 6 张 KPI → 编号卡片 → 可展开的 8 维评分明细，顺序清楚；配色全部走 `--dsw-alias-*`，暗色对比度实测达标（见“亮点”）。与 dsh-context 相比，主要差距在“洞察深度”：参考页有 7 天柱状图（带轴）、活跃度热力图、两个环图、可点选的技能/工具排行，点图可以筛选会话；JobPilot 看板基本是静态 KPI + 横条 + 文本卡片，下钻只有排行列表的搜索/筛选，`pendingApprovals`、`searchLog`、岗位状态等已经投影好的数据根本没有上屏。一句话：**像参考页的“静态摘要版”，不像参考页的“可下钻分析版”。**

打分：视觉一致性/结构 **8/10**，信息完整性/可操作性 **6/10**；综合 **7.5/10**。先修 D-01、D-02（主流程信息缺失），再修 D-04、D-03（可视化语义/层级）。

## 与 dsh-context「上下文洞察」的对照

| 维度 | dsh-context 上下文洞察（现场截图） | JobPilot 求职看板 | 判断 |
| --- | --- | --- | --- |
| 一级侧栏入口 | ✅ 与插件/自动化任务并列 | ✅ `sidebar.panellist`，紧邻「上下文洞察」 | 达标 |
| 顶部 | 裸标题 + 日期范围/今天/近7天/近30天 ↓ 一屏进数据 | 30px 大标题 + 渐变 hero 约 185px 高 + 副标题 + badge/刷新 | 形近，但 hero 偏重，首屏被压 |
| KPI | 6 张（2×3），大号数字 | 6 张（1×6），大号数字 + 色点 + hint | 达标，数字有 tabular-nums |
| 图表 | 7 天柱状图（坐标轴/图例）、活跃度热力图、2 个环形图、带占比横条排行 | 权重横条、S–D 堆叠条、漏斗横条 | 只有“条形”，没有坐标图/趋势图 |
| 可下钻 | 点日期、点技能、点工具可直接筛会话 | 只有排行列表的搜索 + verdict 筛选；分布/漏斗/权重均不可点 | 明显弱一层 |
| 空态 | 无（有数据表） | 4 步 onboarding + 演示数据 CTA | 好 |
| token | 全 `--dsw-alias-*` | 颜色 100% alias（0 个 hex）; 字号/圆角是硬编码，未用宿主字号变量 | 颜色达标，字号/圆角未达标（D-08） |

## 问题（按严重度排序，共 8 条）

### D-01 · 高 · 岗位卡完全不显示投递进度状态——已联系的 #1 仍只写「推荐投递」

- 维度：主流程 / 信息层级
- 证据：
  - `lib/dashboard.js:78-86` 在每条 `topMatches` 返回了 `status`（`statuses[job.id].status`，如 `contacted`/`shortlisted`/`new`）、`note`、`manualOutreach`、`url`；但 `client.js:803-844` 的 `renderMatch` 一个都没读。标题旁唯一 badge 是 `client.js:831` 的 `t('dash.verdict.' + m.verdict)`＝匹配结论（推荐投递/可考虑/待核实/不建议），**不是**投递状态。`client.js` 全文 `m.status` / `.note` / `manualOutreach` / `m.url` 各 0 次引用。
  - 演示数据 `lib/dashboard.js:249` 把 demo-1 设为 `contacted`。截图 3 的「04 求职漏斗」显示 `已联系 1`、「05 最近动态」显示 `星云科技 高级前端开发工程师 → contacted`，但同屏「06 匹配岗位排行」的 #1 卡片只有绿色的「推荐投递」+ 100 S，没有任何“已联系”的岗位级标记——全屏找不到是哪一个。
- 影响：看板从“求职指挥”退化成“只读匹配结果”。用户看完漏斗知道有 1 个已联系，却不知道是哪一个，很容易重复打招呼；`06` 排行与 `04` 漏斗 / `05` 动态互相对不上号。这是“确认后投递”主流程的硬伤，也是 `topMatches` 投影里最贵的浪费。
- 建议（exact old → new）：在标题行 verdict badge 后追加流程状态 badge，并在 DASH_ZH 增 `dash.status.*`（或复用 `PIPELINE_GROUPS` 的 group 翻译）。
```jsx
// old — client.js:830-831
h('div', { className: 'dsh-jp-match-title' }, h('span', null, m.title),
  h('span', { className: 'dsh-jp-status-badge', 'data-tone': dashTone(m.verdict) }, t('dash.verdict.' + m.verdict))),

// new — 同处，紧接 verdict badge 后加（非 new 才显示）
h('div', { className: 'dsh-jp-match-title' }, h('span', null, m.title),
  h('span', { className: 'dsh-jp-status-badge', 'data-tone': dashTone(m.verdict) }, t('dash.verdict.' + m.verdict)),
  m.status && m.status !== 'new'
    ? h('span', { className: 'dsh-jp-status-badge', 'data-tone': 'brand' }, t('dash.status.' + m.status))
    : null),
```
- 验收：截图 3 的 #1 标题旁出现「已联系」、其余未沟通的显示「待沟通」；筛选里也能按状态筛。

---

### D-02 · 高 · 「发送确认」只有计数，`pendingApprovals` 的岗位/草稿正文没有上屏

- 维度：主流程 / 交互反馈
- 证据：`lib/dashboard.js:106` 返回了 `pendingApprovals`（`id / kind / jobId / text / createdAt`，最多 6 条）；`client.js` 对 `pendingApprovals`、`activeApprovals`、`searchLog` 的引用均为 **0 次**。`client.js:771-788` 只用 `stats.approvals` 计数生成 chips；截图 3「04 求职漏斗」底部「发送确认」只有两个 chip：`待确认 1`、`已发送 1`——哪家公司、什么话术、何时发起，全都没有。
- 影响：产品最核心的承诺是“发送消息/投递前你明确确认”，但这个看板在“待确认 1”时不给任何上下文：用户不知道要确认谁、要点回去找；风险是盲点或不信任。它们本来就是 view-model 已算好并截断过的数据（text 前 120 字）。
- 建议（exact old → new）：在 `approvalChips` 之后渲染 `active.pendingApprovals` 的待确认卡（岗位标题从 `topMatches.find(m => m.jobId === a.jobId)?.title` 取）。最低限度列出 `岗位名 · kind · 前 60 字 text`，并与 `onOpenSession(active.id)` 调回对话。
```jsx
// old — client.js:786-788（现在只有 chips）
approvalChips.length ? h('div', { className: 'dsh-jp-approv' },
  h('span', { className: 'dsh-jp-inline-label', style: { width: '100%', margin: 0 } }, t('dash.section.approvals')),
  approvalChips) : null

// new — 追加（示意）
...(active.pendingApprovals || []).slice(0, 3).map(a => {
  const job = (active.topMatches || []).find(m => m.jobId === a.jobId)
  return h('div', { key: a.id, className: 'dsh-jp-approv-item' },
    h('b', null, (job && job.title) || a.jobId),
    h('span', null, ' · ' + (a.text || '').slice(0, 60) + ((a.text || '').length > 60 ? '…' : '')))
})
```
- 验收：待确认状态下，看板上能直接读到待确认岗位与消息预览；点它可回到该会话。

---

### D-03 · 中 · 编号 01→06 与双列阅读顺序矛盾：01 之后先看到 06，再是 02/03/04/05

- 维度：信息层级 / 布局
- 证据：`client.js:872-874` 的列分配是
```js
h('div', { className: 'dsh-jp-grid' },
  h('div', { className: 'dsh-jp-col' }, briefCard, matchesCard),
  h('div', { className: 'dsh-jp-col' }, weightsCard, distributionCard, pipelineCard, activityCard)))
```
  即左列 `01 求职需求` → `06 匹配岗位排行`，右列 `02 评分权重` → `03 匹配度分布` → `04 求职漏斗` → `05 最近动态`。截图 2：01 左、02 右；截图 3：01 还没滚完，`06 匹配岗位排行` 已经出现在左列顶部，而右列才开始 `03`。`@media (max-width:1100px)`（`client.js:446`）把 `.dsh-jp-grid` 压成 1 列后，DOM 顺序直接变成 01→06→02→03→04→05。
- 影响：卡片序号是用户理解“先看需求→权重→分布→漏斗→动态→排行”的导航。现在最核心的排行（06）夹在 01 和 02 之间；读者会搞不清编号到底代表什么。窄屏更明显。
- 建议（exact old → new）：让 06 单独全宽排最后，编号和阅读顺序一致（推荐）；或按阅读顺序改号。
```jsx
// old — client.js:872-874（同上）
// new — 左列只留 briefCard，05 之后整行放 matchesCard
h('div', { className: 'dsh-jp-grid' },
  h('div', { className: 'dsh-jp-col' }, briefCard),
  h('div', { className: 'dsh-jp-col' }, weightsCard, distributionCard, pipelineCard, activityCard)),
matchesCard
```
- 验收：从 01 向下滚，依次遇到 02、03、04、05、06；≤1100px 单列时也一致。

---

### D-04 · 中 · 匹配度分布里 S 与 A 同色：5 个等级只剩 4 段，堆叠条读不出 3/3

- 维度：数据可视化 / 可读性
- 证据：`client.js:557-563` 的 `dashTone('S')` 和 `dashTone('A')` 都返回 `'success'`；`dashColorVar`（565-572）据此返回同一个 `var(--dsw-alias-state-success-primary)`；`client.js:762` 的 `dsh-jp-stack` 与 `765` 的图例字色都用 `dashColorVar(g)`。截图 3 取色：第 1、2 段都是 RGB(94,194,105)，只有 2px 的 gap 分隔；图例「S 强匹配 3」「A 高匹配 3」也同为绿色。结果 10 条里 3+3 的多数派在堆叠条上变成一整块同色的绿色，无法知道 S 和 A 各占多少。
- 影响：这个“分布卡”的图表编码失效——用户只能靠右侧两行数字脑补，图表本身不传达「强匹配 vs 高匹配」的差别。参考页的环图/柱图每段都用可区分的颜色。
- 建议（exact old → new）：把 A 从 `success` 拆出来，给 5 档独立色（或用连续深浅梯度）；至少让相邻段不同明度。
```js
// old — client.js:558
if (kind === 'S' || kind === 'A' || kind === 'apply' || kind === 'success') return 'success'
// new — S 保持 success，A 用另一个 tone（例如新增 data-tone="accent" 并用 color-mix 的浅一档绿）
if (kind === 'S' || kind === 'apply' || kind === 'success') return 'success'
if (kind === 'A') return 'accent'
```
- 验收：截图 3 的堆叠条/图例中 S 与 A 颜色可区分、五行色各不同；色觉障碍下文字也有 S/A/B/C/D + 计数。

---

### D-05 · 中 · 评分明细的展开入口只有小「▾」；「收起评分明细」是不可点的 span，`detailsShow` 从未渲染

- 维度：交互反馈 / 可访问性
- 证据：`dash.match.detailsShow`（`client.js:141` 定义）全文只在字典出现，**0 次实际使用**；展开状态里 `client.js:807` 的「收起评分明细」是 `h('span', { className: 'dsh-jp-inline-label' }, …)`，位于 `dsh-jp-detail` 而非 `button.match-head` 内，没有 onClick——看到并点击它不会收起。折叠的 #2–#10 卡片（截图 3）只有分数右侧 11px 的 `▾`（`client.js:839`，还带 `aria-hidden`）。`dsh-jp-match-head` 有 `aria-expanded` 但无 `aria-controls`，也没有指明按钮做什么。
- 影响：用户看不出卡片可点；可点区域和文字不在一处；屏幕阅读器只报“按钮”+ 一大串内容，不知道展开是什么。展开后“收起评分明细”反而像可点的标题。是这一页通向“证据”的核心交互。
- 建议（exact old → new）：删掉 detail 里的假标签，把 toggle 文案放进 button（并补 `aria-controls`/id）。
```jsx
// old — client.js:827-839：按钮内只有 rank/title/company/meta/score/chev，无文字
// new — 在 dsh-jp-scorebox 内、chev 前加：
h('span', { className: 'dsh-jp-match-toggle' }, t(isOpen ? 'dash.match.detailsHide' : 'dash.match.detailsShow'))
// detail 加 id={`${key}-detail`}，match-head 加 aria-controls={`${key}-detail`}
// 并删掉 client.js:807 的 h('span', { className: 'dsh-jp-inline-label' }, t('dash.match.detailsHide')),
```
- 验收：#2–#10 折叠行出现「查看评分明细」；展开后「收起评分明细」可点；键盘 Tab 的按钮名含“查看/收起”。

---

### D-06 · 中 · 已有数据之后，轮询失败被 `error && !overview` 吞掉，页面把旧数据当新数据继续展示

- 维度：交互反馈
- 证据：`client.js:619-642` 的 `load` 在 catch 里 `setError(...); setLoading(false)`；渲染分支 `client.js:654` 是 `else if (error && !overview)` 才显示 `dash.loadError` + 重试。**有 `overview` 后 fetch 失败（断网、401、HTTP 500）不进任何分支**：继续渲染旧数据，`更新于 HH:MM` 仍是旧的时间，无“更新失败/数据可能过期”提示。相反，初始加载失败有完整错误态（654-657），已有数据时反而静默。
- 影响：看板每 3 秒自动轮询并声称「数据来自本机状态文件」，用户以为 `更新于 15:31` 是活的；实际可能停在旧快照，而没有任何恢复线索。这比无数据更危险。
- 建议（exact old → new）：保留 `overview` 时也显示一条非阻断的水位告警（`role="status" aria-live="polite"`），如 `dash.stale = '更新失败：{message}，当前显示的是上次数据'`，放在 `dsh-jp-planbar` 上方或 updated 旁；并在 `dash.updated` 前加“上次成功”的字样。
```jsx
// old — client.js:654
} else if (error && !overview) {
// new — 在 body 之后、hero 下加：
{error && overview ? h('p', { className: 'dsh-jp-stale', role: 'status' }, t('dash.stale', { message: error })) : null}
```
- 验收：模拟断网 1 次，旧数据仍在但能看到失败提示；恢复后提示消失、时间更新。

---

### D-07 · 中 · 同屏「搜索词 7」和「搜索词 5」打架：01 的 `searchQueries` 与 03 的 `queriesRun` 共用同一文案

- 维度：文案 / 数据一致性
- 证据：截图 2 的「01 求职需求 → 搜索词」有 7 个 chip（`前端开发工程师`、`前端工程师`、`前端开发`、`web前端`、`全栈工程师`、`React 前端开发`、`TypeScript 前端开发`）；截图 3 的「03 匹配度分布」脚注 `置信度：70.5% · 搜索词 5`。跑 `buildDemoOverview()` 实测：`brief.searchQueries.length === 7` vs `stats.queriesRun === 5`（`lib/dashboard.js:101` 是 `new Set(searchLog.map(x => x.query)).size`，searchLog 只有 5 条）。`client.js:769` 用的是 `dash.label.queries`（=“搜索词”），没说明是“已执行”；KPI 的「搜索覆盖 5 已执行搜索词」同样是 5。定义是对的，标签把「计划搜索词」和「已执行搜索词」混为同一个词。
- 影响：同屏数字对不上，会让人怀疑 KPI/数据正确性（对“数据可信”是负面信号）；不知道还有 2 个未执行。
- 建议（exact old → new）：把 03 的脚注改成「已执行 5 / 计划 7」，或复用已经有的 `dash.kpi.queriesHint`＝“已执行搜索词”。
```js
// old — client.js:769
t('dash.label.confidence') + '：' + stats.averageConfidence + '% · ' + t('dash.label.queries') + ' ' + stats.queriesRun
// new
t('dash.label.confidence') + '：' + stats.averageConfidence + '% · ' + t('dash.kpi.queriesHint') + ' ' + stats.queriesRun
  + ' / ' + ((brief && brief.searchQueries && brief.searchQueries.length) || 0)
```
- 验收：03 脚注显示「已执行搜索词 5 / 7」，与 01 的 7 个 chip 不再打架。

---

### D-08 · 低 · 视觉一致性与密度：`DASH_CSS` 完全没用宿主字号/圆角 token（文档却说用了）；01 需求卡右半大片留白

- 维度：视觉一致性（token） / 数据密度
- 证据：
  - `docs/DASHBOARD.md:71` 写「颜色全部是 `--dsw-alias-*`、`--dsh-content-font-*`、`--dsw-radius-*`、`--dsw-elevation-soft` 等宿主 token」。我对 `DASH_CSS`（`client.js:322-448`）做正则计数：`--dsh-content`/`content-font` **0** 次、`--dsw-radius` **0** 次、hex **0** 次（颜色这条是真的）；字号是 10/11/12/13/14/15/17/22/23/25/28/30px 的硬编码，圆角 5/6/8/9/12/14/15/16/18/999px 十档硬编码。现有 launcher 用 `var(--dsh-content-font-size-secondary,13px)`；宿主“内容字号”调大时看板不会跟。字号列表里还有 10px 的 `dsh-jp-gradebadge`、11px 的 `dsh-jp-weight-note`/`dim-reason`/`event-time`，是小字下限。
  - 截图 2 的「01 求职需求」是 7 个字段各占“标签独占一行 + chip 再占一行”的单列（`client.js:684-686` 的 `field()` 都是 block 一个），内容只占卡片左半，右侧约 500px 全空；整张卡目测约 600px 高，把「06 匹配岗位排行」挤到首屏之外。参考页一屏能把 6 个 KPI + 4 张图全部塞下。
- 影响：视觉上不像“同宿主原生页面”的字号律动（尤其大字模式/缩放）；版面纵向浪费让 “数据密度” 低于参考。不会阻断。
- 建议（exact old → new）：① `client.js:323` 根 `font-size:14px` → `font-size:calc(var(--dsh-content-font-size-secondary,13px) + 1px)`，同时把 30/28/22 等与基础字号成比例写 calc；圆角换成 `--dsw-radius-md` 之类；② `field()` 包进 2 列 grid（如 `.dsh-jp-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:24px}`），把字段的垂直间距从 9px 压到 6px。
- 验收：把宿主内容字号调大后看板字号跟涨；01 需求卡从 ~600px 压到 ~320px，右半不再空白，06 进入首屏。

---

## 亮点（做得对、别改坏）

1. **空态信息架构清楚**：① 建立职业档案 → ② 生成详细需求 → ③ 搜索并评分 → ④ 确认后投递四步卡（截图 1）把产品“怎么用”说清楚；`查看演示数据` 是最显眼的白色按钮，`演示数据` 橙色徽章 + 橙字说明「虚构示例」+ `退出演示`（截图 2）三重标注很诚实，不误导。
2. **6 张 KPI 与层次**：岗位池 10 / 推荐投递 6 / 平均匹配分 74.2 / 最高匹配分 100 / 平均置信度 70.5% / 搜索覆盖 5，数字 28px + tabular-nums + hint，一眼能读；`01 求职需求` 的 goalSummary、目标方向、城市、薪资、办公方式、公司偏好、红线、搜索词用一个 chip 语言，扫读友好。
3. **“证据化”的评分明细**：8 维网格把 `100 × 16% = 16` 的算式、横条、理由、命中技能/待补技能/gaps 全部摆出来（截图 3 的 #1），脚注还做了“维度得分 × 权重 = 加权贡献”的说明，这比参考页很多纯数字更有解释力。
4. **数据自洽**：`buildDemoOverview()` 实测 10 条 = S3+A3+B2+C0+D2（10）；apply6+consider1+verify1+skip2=10；byStatus new6+shortlisted3+contacted1=10；approvals pending1+sent1；权重 16+19+10+3+18+6+15+13=100；平值 74.2 / top100 / 置信度70.5 四方一致。demo 用 `demo:true` 且不写 store，有 `Demo data is fictional` 文案。
5. **暗色对比度与 token**：`DASH_CSS` 0 个 hex 色，颜色全是 `--dsw-alias-*` / `color-mix`。截图取色：正文 `rgb(208,211,214)` on `rgb(35,35,36)` ≈ **10.45:1**，success 绿 7.03:1、warn 4.87:1、error 4.60:1、brand 白 15.03:1，均 ≥ AA 4.5:1。
6. **可访问性的骨架**：`button/input` 原生控件；`aria-expanded` 在 match-head、`aria-pressed` 在 filter 与计划切换、搜索框有 `aria-label=搜索公司 / 岗位`、`.dsh-jp-match-head:focus-visible` 有 2px outline；`dsh-jp-stack` 有 `role="img"` + `aria-label`；无 `dangerouslySetInnerHTML`，class 前缀都是 `dsh-jp-*`，`<style>` 处在组件内。
7. **响应式有做**：≤1100px KPI 3 列/主区单列、≤680px KPI 2 列/步骤 1 列/明细 1 列（`client.js:446-447`）；`dsh-jp-search:focus` 有边框变色；`dsh-jp-primary:hover` 用 filter brightness。`aria-label`、`title` 的 i18n 中英对称（DASH_ZH/EN 全量 key 一致）。
8. **demo 的“操作路径”是活的**：`buildDemoOverview()` 的 7 条 events 时间递进、1 条 contacted、1 条 pending 审批、5 个搜索词、10 条匹配按 score 降序且 rank 连续（`lib/dashboard.js:290-291` 还额外按 score 重排过）——是个可以拿来演示的完整故事，不是假随机。

## 可复现的复核数字 / 命令

- `node --input-type=module -e "import('./lib/dashboard.js').then(m=>{const s=m.buildDemoOverview().sessions[0]; console.log(s.stats)})"`：
  `total:10, apply:6, consider:1, verify:1, skip:2, averageScore:74.2, topScore:100, averageConfidence:70.5, grades:{S:3,A:3,B:2,C:0,D:2}, byStatus:{contacted:1,shortlisted:3,new:6}, approvals:{pending:1,confirmed:0,sent:1}, queriesRun:5`；`brief.searchQueries.length:7`，`topMatches.length:10`，`recentEvents.length:7`，`pendingApprovals.length:1`。
- `grep client.js`：`pendingApprovals` 0、`activeApprovals` 0、`searchLog` 0、`manualOutreach` 0、`m.status` 0、`m.url` 0；`detailsShow` 仅 141 行字典定义（另英文 263），无渲染。
- `DASH_CSS` 正则：hex 0；`--dsh-content*` 0；`--dsw-radius*` 0；字体 px 集合 `10,11,12,13,14,15,17,22,23,25,28,30`；border-radius px 集合 `5,6,8,9,12,14,15,16,18,999`。
- 对比度用截图 3/2 取色，公式 WCAG relative luminance；如上。

> 本报告只写 `dsh-jobpilot/test/review/DASHBOARD_UX_REVIEW.md`，未修改 `index.js` / `client.js` / `lib/**` / `docs/**` 及任何产品文件。
