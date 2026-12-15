# JobPilot 求职助手（可视化界面）

参考 [dsh-context](https://github.com/bowenliang123/dsh-context) 的 **上下文洞察页面**：作为一级侧边栏面板（与「插件」「自动化任务」「上下文洞察」并列），用卡片仪表盘把 JobPilot 的本地状态可视化。纯 React + theme tokens，没有第三方图表库或 CDN 依赖。

## 入口与文件

| 位置 | 说明 |
| --- | --- |
| 左侧边栏 `JobPilot 求职助手` | `client.js` 注册 `sidebar.panellist`（id `jobpilot`, order 30, label `nav.title`）+ `main`（key `jobpilot`）→ `JobPilotDashboard` |
| `GET /api/dsh-jobpilot/overview` | `index.js` 的 `registerDashboardRoute(ctx, store)` 注册；`auth: 'required'`、只读、`cache-control:no-store` |
| `lib/dashboard.js` | `buildOverview` / `buildSessionView` / `buildDemoOverview` 纯函数 view-model（可单测） |
| `lib/dashboard.js` → `demo=1` | 明确标注 `demo:true` 的虚构示例（不会写入状态） |
| `POST /api/dsh-jobpilot/action` | 同源写动作：`upload_resume` / `save_profile` / `create_plan` / `confirm_plan` / `delete_resume`；`auth: 'required'`，只接受 POST |
| `conversation.composer.dock` / `conversation.hero.options` | **已移除**；只保留 `sidebar.panellist` + `main` 两处注册，输入框下方/新会话首屏不再有 JobPilot 入口 |

## 页面布局（自顶向下）

1. **Hero header**：`求职指挥中心` eyebrow、`JobPilot 求职助手`、副标题 `把模糊的求职想法，变成有依据的岗位选择。`；右侧：演示/更新时间/刷新数据或退出演示。
2. **计划条**：`当前计划：演示求职计划 · goalSummary`（多会话时上方有「切换计划」按钮），`打开会话 →` 调用 `uiWorkspace.openSession(sessionId)` 跳回对话。
3. **6 张 KPI 卡**（同 dsh-context 的 KPI 栏）：岗位池、推荐投递（≥80）、平均匹配分、最高匹配分、平均置信度、搜索覆盖。每张卡有小色点、数值与一句 hint。
4. **01/02 第一组两列**：左 **01 求职需求**（goalSummary / 目标方向 / 城市 / 薪资 / 办公方式 / 公司偏好 / 红线 / 排除 / 搜索词 / 待确认问题 / 假设 / 职业画像与技能；字段两列排布）；右 **02 评分权重**（8 条横条 + 为什么这样加权）。
5. **03–05 第二组三列**：**03 匹配度分布**（S/A/B/C/D 五色堆叠条与图例计数）、**04 求职漏斗**（待沟通/已联系/已回复/已投递/面试中/Offer/已结束 + 发送确认 pending/confirmed/sent + 待确认原文预览，可点回会话）、**05 最近动态**（最近 7 条事件，带时间）。
6. **06 匹配岗位排行（全宽）**：顶部搜索框 + 5 个筛选（全部 / 推荐 / 考虑 / 待核实 / 不建议，带数量）。每行 `#rank title [verdict badge] [投递状态 badge]`、company、salary·city·confidence，右侧大分数 + 等级 + 「查看评分明细」开关；快捷行显示「匹配亮点」「需要关注」。点击展开：8 维网格，每项 `维度名`、`score × weight% = weighted`、横条与 reason，再列命中技能（绿 chip）、待补技能（红 chip）、gaps；按钮文案变「收起评分明细」。`aria-expanded`/`aria-controls` 与 `data-open` 状态一致。
7. **Empty state**：还没任何会话有 profile/brief/jobs 时显示四步 onboarding 卡片（建立职业档案 → 生成详细需求 → 搜索并评分 → 确认后投递），有 `查看演示数据` 按钮。
8. **Footnote**：`数据来自本机 JobPilot 状态文件 · 匹配分是简历与 JD 的文本证据相似度，不是录用概率。`

### 新增：页内操作与简历中心

- **页内快速操作条**（计划条下）：`填写职业档案` / `梳理求职需求` / `上传简历` / `确认需求`。前两者在同一个页面弹出表单（`dsh-jp-form`），提交 `POST /api/dsh-jobpilot/action`，无需再回到对话输入框；`确认需求` 只在 brief 尚未 confirmed 时出现。
- **CV 简历中心卡**（KPI 后）：空态为「上传简历，自动拆块并向量化」+ 选择文件；有简历时展示文件名/mime/大小、`{chunks} 个块 · {dim} 维向量 · {chars} 字`、脱敏电话等基本信息 chips、技能 chips、逐块列表（heading、字数、token、关键词、`向量前 4 维`、文本），超过 4 块可「展开全部」。
- 上传：浏览器 `FileReader.readAsDataURL` → `POST /api/dsh-jobpilot/action {type:'upload_resume'}`。支持 PDF/DOCX/TXT/MD（≤12MB），`lib/resume-io.js` 用本地 python(pypdf / python-docx) 抽文本；原文写到 `<stateDir>/resumes/`，状态里只保存元数据。
- 简历 `basicInfo`：name / phone(UI mask) / email / city / yearsExperience / education / currentTitle / desiredRoles / skills / summary；`chunks[].embeddingPreview` 前 8 维，完整 128 维向量只在 Host。
- 简历基本信息自动 merge 进职业档案并用于 8 维 scoring；展开匹配明细时末尾有「简历相关块 · score」+ top 3 块相似度（`resumeMatch` 字段）。
- 页面内动作成功后 `setNonce` 立即重取 overview 并显示 5 秒 toast；失败时 `role=alert`。所有按钮 `disabled: busy` 防重入（无服务端队列）。
- 演示数据的 `resume` 是「示例简历-前端-5年.pdf」的虚构简历（5 块、128 维），不会写入状态文件。

演示数据进入后：顶部橙黄色 `演示数据` 徽章 + `演示数据为虚构示例，仅用于预览看板。` 橙色提示；`退出演示` 回到真实状态。共 10 个虚构岗位，覆盖 S/A/B、可考虑、待核实（低置信度）、不建议（低分/红线），以及 1 条 contacted、3 条 shortlisted、6 条 new、1 条已发送审批 + 1 条待确认审批、7 条最近动态、5 个搜索词。

## 数据契约

`GET /api/dsh-jobpilot/overview` →

```jsonc
{
  "ok": true, "version": 1, "generatedAt": "…", "demo": false,
  "resume": { "id": "…", "fileName": "…", "charCount": 330, "chunkCount": 5, "embeddingDim": 128, "embeddingModel": "jp-hash-128-v1", "basics": { "name": "…", "skills": ["React"] }, "chunks": [{ "id": "chunk-1", "index": 1, "heading": "基本信息", "text": "…", "embeddingDim": 128, "embeddingPreview": [0, 0, 0, 0, 0, 0, 0, 0] }] },
  "totals": { "sessions": 1, "jobs": 10, "apply": 6, "consider": 1, "verify": 1, "skip": 2, "averageScore": 74.2, "topScore": 100 },
  "sessions": [{
    "id": "session-id", "updatedAt": "…",
    "profile": { "currentTitle": "…", "yearsExperience": 5, "education": "本科", "skills": ["React"], "cities": ["上海"], "workModes": ["hybrid"], "minMonthlySalaryK": 25, "targetMonthlySalaryK": 35, "completeness": 100, "missing": [] },
    "brief": { "goalSummary": "…", "roleFamilies": [], "searchQueries": [], "locations": {}, "compensation": {}, "weights": {}, "weightReasons": [], "dealbreakers": [], "questions": [], "assumptions": [], "confirmation": { "confirmed": true } },
    "stats": { "total": 10, "apply": 6, "consider": 1, "verify": 1, "skip": 2, "averageScore": 74.2, "topScore": 100, "averageConfidence": 70.5, "grades": { "S": 3, "A": 3, "B": 2, "C": 0, "D": 2 }, "byStatus": {}, "approvals": {}, "queriesRun": 5 },
    "topMatches": [{ "jobId": "…", "rank": 1, "title": "…", "company": "…", "city": "上海", "salaryText": "35-50K·16薪", "score": 100, "grade": "S", "verdict": "apply", "confidence": 75, "status": "contacted", "matchedSkills": [], "missingSkills": [], "topReasons": [], "gaps": [], "riskFlags": [], "dimensions": [{ "key": "role", "label": "岗位方向", "score": 100, "weight": 16, "weighted": 16, "reason": "…" }], "resumeMatch": { "score": 100, "topSimilarity": 0.69, "topChunks": [{ "id": "chunk-3", "heading": "工作经历", "text": "…", "similarity": 0.69 }], "matchedSkills": ["React"] } }],
    "recentEvents": [{ "at": "…", "type": "approval.sent", "summary": "…" }],
    "pendingApprovals": [{ "id": "…", "kind": "greeting", "jobId": "…", "text": "…" }]
  }]
}
```

- `buildOverview(state)` 只返回有 profile / brief / jobs / approvals 的会话（空会话忽略），按 `updatedAt` 倒序；`totals` 跨会话汇总。
- `topMatches` 最多 30 条，按 score/confidence 降序，带 rank；每条的 `dimensions` 供点击展开；**不返回原始 JD description 全文**，控制 payload。`profile.rawDescription` 截 260 字。
- 顶层 `resume` 是全局 active resume 的 summary（无 active 时 null）：`basics` + `chunks[].embeddingPreview`；不含完整向量/原文全文。每个 top match 可有 `resumeMatch`（score 0–100 为余弦×300 clamp，`topSimilarity` 原值）。该字段是补充证据，不改 8 维总和。
- 所有对象都是 JSON-safe；`undefined` 字段在 JSON 中省略。

## Host 路由与安全

```js
ctx.effect(() => web.register({
  kind: 'exact', path: '/api/dsh-jobpilot/overview', auth: 'required',
  resource: async (request) => new Response(JSON.stringify(...), { status: 200,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } })
}))
```

- 默认 `auth: 'required'` → 必须有 live Peer（同源登录页）才能读；`/api/...` 直接请求返回 401。只读资源，GET/HEAD only；没有跨源 CORS，没有写入入口。
- 新增 `POST /api/dsh-jobpilot/action`：同源 authenticated handler（`auth:'required'`，非 POST 405，JSON ≤16MB）。未认证请求不得进入。`upload_resume` 会写 `state.resumes[]/activeResumeId`、落盘相对 `resumes/` 且有 12MB 上限；`save_profile`/`create_plan`/`confirm_plan` 用 `sessionId` 或 curated `'dashboard'` session，方便尚无会话时直接在页面建档。
- 请求 `?demo=1` → `buildDemoOverview()`（虚构，不会写入 store state）。`buildOverview(store.state)` 只读内存里的持久化投影；不会触发工具或修改任何 state。
- 这是辅助本地 UI，不是对外 API；数据不出本机（除用户主动打开页面）。

## 交互与可访问性

- 每 3 秒自动轮询 + 手动「刷新数据」：`useEffect` 内 `fetch(..., {credentials:'same-origin',cache:'no-store'})`，cleanup 清 interval。加载中显示 `正在读取求职数据…`；失败显示 `看板加载失败：{message}` + 重试。
- 状态：`selectedId`（多计划）、`filter`（五选一，aria-pressed）、`query`（搜索框，type=search）、`expanded`（匹配行 aria-expanded）；展开状态延续直到切换计划。
- 所有可见文字经 `t()`（新增 `DASH_ZH`/`DASH_EN`，中英 key 对称）。颜色全部是 `--dsw-alias-*` token（无 hex 色值）；基础字号读取 `--dsh-content-font-size-secondary`。卡片标题/图表小字仍有固定 px 的视觉尺度（视觉稿密度优先），未为每一档重写为字体 token。
- CS 类命名全部 `dsh-jp-*`；`<style>` 随组件挂载，不写全局文档。
- 键盘可操作：搜索框、筛选按钮、匹配行、刷新均为原生 button/input；匹配行 `aria-expanded` + 评分明细可读；不使用 `dangerouslySetInnerHTML`。
- 响应式：≤1100px KPI 变 3 列、01/02 与 03/04/05 两组都变单列；≤680px 2 列/单列、padding 收窄。
- 主题：依靠 `--dsw-alias-*` 自动跟随 light/dark（本机验证为暗色；未实机暗色外颜色）。
- 大列表：top 30 + 本地搜索/筛选；无虚拟滚动（符合当前规模）。
