# QA / UX 评审后的修复记录

独立评审（`test/review/QA_REPORT.md` 与 `test/review/UX_REVIEW.md`）在修复前完成。下表记录已落地的修复与回归覆盖。

## QA 发现（10 条均处理）

| # | 级别 | 发现 | 状态 / 修复 |
| --- | --- | --- | --- |
| 1 | P1 | `output.render` 只输出 message，模型拿不到 `profile` / `rows` | 已修：新增 `richText()`，所有工具 render 的 text 都含 `message/summary + JSON`。新增 `host.test.mjs` 的 "output.render carries..." 回归测试（断言 `profile`、`skills`、`readiness`、`rows`、`stats`）。 |
| 2 | P1 | 重复 ingest 的浅合并清空完整 JD | 已修：`mergeJob()` 非空才覆盖、数组并集；回归测试断言 description/salary/tags 保留且分数不跌。 |
| 3 | P2 | `15K-25K` 等单位两侧写法、`5000-8000元/月`、`20-30万` 解析错误 | 已重写 `parseSalaryText` 区间分支；16 个格式对照测试（含 QA 表全部 case）。无月标的 10 万以上区间按年包折算；`·13薪` 或小数字按月中位。 |
| 4 | P2 | `overrides.dealbreakers` 被忽略；无 brief 时 profile 红线失效；`mustHave` 无消费 | 已修：`detectDealbreakers` 接收 overrides；`scoreWorkLife` 无 `dealbreakerCodes` 时从 profile/brief.dealbreakers 现推；`mustHave` 关键词缺失会在 `scoreJob` 直接 hardStop。均有测试。 |
| 5 | P2 | `3年及以上` 被截成 max=3；`本科及以上，硕士优先` 选成硕士；`一年以上` 丢失 | 已修：中文数字归一、`及以上/或以上/起` 先判、`优先` 子句剔除后取最低满足学历。测试覆盖。 |
| 6 | P2 | `record_sent` 不要求 evidence | 已修：`requireString(args.evidence,'evidence')`，空/空白抛错；回归测试。 |
| 7 | P2 | `update` 可无审批把状态写成 applied 等 | 已修：`ADVANCED_STATUSES` 无 sent approval 时拒绝；新增 `manualOutreach:boolean`（仅用户明说已自行联系/投递时标 `手动记录`，report 显示）。回归测试。 |
| 8 | P3 | `record_sent` 会把 interview_scheduled 等回退到 contacted | 已修：`STATUS_RANK` 只前进，终态不回退；回归测试。 |
| 9 | P3 | `maxJobs` 裁剪遗留 ghosts | 已修：裁剪同时清 statuses/approvals；`statsFor` 从 jobs 派生 byStatus。回归测试。 |
| 10 | P3 | 两个 Store 共用 stateFile 丢 session | 已缓解并测试：`save()` 写入前合并磁盘上本实例未见的 session；多 store 不同 session 的回归通过。同一 session 的并发写仍按同步单进程顺序（插件工具 execute 全同步），不是分布式锁。 |

低风险 CUA 措辞建议也已处理：
- `request_approval` 的 summary / 手册提醒：“立即沟通”可能同时发平台默认招呼语或微简历，要在请用户确认时说明。
- 搜索放宽改为“先向用户提建议，经同意再改”，不得擅自下调已确认的薪资底线。

## UX 发现修复

| 编号 | 修复 |
| --- | --- |
| UX-01 hero 无入口 | `client.js` 同时注册 `conversation.hero.options`（`jobpilot-launcher-hero`）。实机新会话首屏右上已显示药丸；`slots` occupant 已验证。 |
| UX-02 dock 撑开/挤文字 | panel 改为 `position:absolute; bottom:calc(100% + 6px)`，脱离文档流；trigger 高度压到 22px；实机打开后宿主统计仍完整。 |
| UX-03 覆盖已有草稿 | 用 `useInput(s=>s.draft)`：空稿才 `setDraft`，非空则 `captureInsertion()+insertText('\n\n'+template)` 追加，失败才回退拼接。实机：先有“梳理需求”草稿，再点“填写职业档案”，两个模板都在。 |
| UX-04 tagline 未用 | trigger 加 `title` + `aria-describedby`（hidden span）；宿主树显示 helpText。 |
| UX-05 焦点/读屏 | `React.useId()` 唯一 id；`aria-haspopup="dialog"`；打开后首张 action 自动 focus（实机 focused）；Escape / 关闭按钮归还 trigger；`aria-controls` 仅展开态；dialog `aria-labelledby`/`aria-describedby`。 |
| UX-06 notice 永久残留 / 播报 | `notice` 改为对象，4s timer 清除；`role=status aria-live=polite aria-atomic=true` 常驻 live region；文案带动作名（notice.plan/profile/status）；实机清空草稿后 notice 立即隐藏。 |
| UX-07 字体 token | root 用 `--dsh-content-font-size-secondary` / `--dsh-content-font-delta-secondary`；radius/elevation 用 host token；正文/desc 从 11 提到 12–13。 |
| UX-08 术语 / 图示 | 可见 intro 改“电脑操作浏览器”；profile 描述补“期望城市、薪资”。预览为概念示意（stylized）并非实际界面截图，meta.description 已说明真实入口。 |

## 复核

```
node --test dsh-jobpilot/test/*.test.mjs
# 33 tests / 33 pass（修复前 19；新增 dashboard route、dashboard model、client 注册与文案检查）
```

实机验证：安装 `application: applied`；`cordis_inspect` 可见 6 个工具 + `jobpilot` 技能；`conversation.composer.dock` 与 `conversation.hero.options` 两个 slot active；暗色窗口截图显示新会话首屏入口、panel 绝对定位不再挤文字、首张卡自动 focus、draft 追加与 notice 清除。浅色主题和屏幕阅读器未实机验证（CSS 仅用 `--dsw-alias-*` 等 token，静态核对存在）。

后续新增的 **JobPilot 求职助手** 已通过 `sidebar.panellist` + `main` 实机渲染、空状态/演示数据/展开评分明细截图验证，详见 `docs/DASHBOARD.md` 与 `test/review/DASHBOARD_UX_REVIEW.md`。

## 看板 UX 评审（D-01…D-08）

`test/review/DASHBOARD_UX_REVIEW.md` 是看板首版评审（7.5/10，无阻断）。修复后：

- **D-01**：匹配行标题现显示投递状态 badge（`已联系`/`已收藏` 等，`dash.status.*` 13 个本地化状态），#1 与漏斗/动态可对上号。
- **D-02**：04 求职漏斗 card 现在显示「待你确认的发送」：岗位标题、kind、草稿原文 80 字、`在会话中确认 →`（调 `uiWorkspace.openSession`）。`pendingApprovals` 真正上屏。
- **D-03**：重排为 01+02（两列）→ 03/04/05（三列）→ 06 全宽，DOM 顺序与编号一致；≤1100px 变单列。同时 01 字段双列排布解决右半留白。
- **D-04**：S 用 success 绿、A 用 `success×brand` 的 accent 混色，B brand、C warn、D error；五个等级在堆叠条上可区分。
- **D-05**：`detailsShow`/`detailsHide` 在分数下方始终可见（可点击文字），展开时变「收起评分明细」；按钮 `aria-controls` 指向存在时的 `id`，detail 在 DOM 有 id；不再靠 aria-hidden 的箭头。
- **D-06**：有旧 overview 时轮询失败显示 `.dsh-jp-stale` 的 `更新失败：{message}，当前显示的是上次数据。`，不再静默。
- **D-07**：分布脚注改「已执行搜索词 5 / 7」（`queriesRun` / `brief.searchQueries.length`），消歧搜索词 7 与执行 5。
- **D-08**：根字号接 `--dsh-content-font-size-secondary`（其它 display 字号仍以视觉稿 px，docs 已如实注明）；配色 0 hex。字号/圆角 token 化并未全量做，属已知低优先遗留。

修复后实机截图：顶部 2 列字段/新布局 `a14fbd...`，三列+待确认 original `b8585...`；匹配状态 badge 日志 `2d9b06...`。

## 第五轮：简历中心 + 单一入口 + TypeScript（回归项）

- **空状态看不到简历**：首版把「简历中心」只放在有 `sessions` 的分支，上传简历后若还没建档/需求，看板仍显示 onboarding，用户以为上传失败。已把简历卡片抽成 `resumeCardNode()`，数据分支与空状态分支共用；职业档案/需求表单与操作条也提升到组件作用域，两分支都能用。回归断言：`test/client.test.mjs` 的 `resume center and in-page forms render in both the data and the empty branch`。
- **AMD 客户端混入 ESM**：`src/client.ts` 一度被插入 `export {}`，编译后 `client.js` 末尾出现 `export`，浏览器模块加载器直接报语法错误（`node:vm` 复现）。已删除，并在同一测试里断言产物不含 `export` 语句。
- **入口收敛**：移除 `conversation.composer.dock` / `conversation.hero.options` 两个 slot 与旧 `JobPilotLauncher`；只保留 `sidebar.panellist` + `main`，label 与标题改为「JobPilot 求职助手」。测试断言 slot 总数=2 且产物不含旧 slot 名。
- **上传链路实测**：`jobpilot_resume action=save_text` 与看板 `POST /api/dsh-jobpilot/action` 均能落库；实机上传后看板显示 5 个块、128 维、基本信息与逐块预览（姓名/脱敏电话/邮箱/城市/年限/学历/方向）。PDF/DOCX 抽取用本地 python（pypdf / python-docx），已用 DOCX 冒烟验证 UTF-8 输出。
- **测试数据清理**：验证写入的测试简历与 `$DSH_HOME/jobpilot/state.json` 已删除，交付时默认状态为空。

## 第六轮：`client-modules: loaded without registering "dsh-jobpilot"`

**现象**：浏览器控制台报
`client-modules: could not load "dsh-jobpilot": plugins/…?dsh-jobpilot/client.js&rev=…: loaded without registering "dsh-jobpilot" via __ModuleLoader__.load`，侧边栏入口消失。

**根因**：TypeScript 编译后，bundle 顶层留下了 `const pageWindow = window;`。DSH 把客户端包当**经典脚本**加载，换 `rev` 时会**再执行一次**同一个全局脚本；第二次执行时 `const pageWindow` 已在全局词法作用域声明过，于是抛 `Identifier 'pageWindow' has already been declared`，`__ModuleLoader__.load()` 根本没被调用，loader 只能报「loaded without registering」。注意这不是下载失败，所以报错里 URL 是正常的。

**修复**：把整个注册体包进具名 IIFE —— `;(function registerJobPilotClient() { … })()`，顶层不再有任何 `const/let/var/function/class`。已验证**连续执行两次都能成功注册**。

**回归测试**：`test/client.test.mjs` 的 `client bundle registers on every execution`
- 用 `vm.runInNewContext` 连跑两次，断言两次都调用 `__ModuleLoader__.load` 且 id 正确；
- 结构化断言：注册 IIFE 之前不允许出现任何顶层声明。

**附带说明**：为刷新客户端包，曾把插件 `set_plugin` 关掉再打开；这段窗口里新建的会话在创建时恰好拿不到 JobPilot 工具，会看到 `unknown tool jobpilot_profile`。工具已重新注册，重新开一个会话即恢复正常；正常使用（只改 `client.js` 后刷新页面）不会触发。
