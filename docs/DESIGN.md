# JobPilot 设计说明

## 设计目标

JobPilot 把“求职”拆成一条可审计的工作流，而不是让模型直接无约束点击：

1. **模糊 → 结构化**：用户原话只是信号，`createBrief` 输出岗位族、搜索词、地点、薪资、红线、权重、问题与假设。
2. **结构化 → 真实岗位池**：用 Harness 的 `cua_run_code` 操作真实浏览器可见 UI；优先 BOSS 直聘。读到的 JD 通过 `jobpilot_match ingest` 进入本地岗位池。
3. **岗位池 → 排序与解释**：8 维加权匹配分 + 置信度 + 缺口/风险。强调是证据相似度，不是录用概率。
4. **排序 → 对外动作**：`request_approval` → 用户确认 → `confirm_approval` → CUA → `record_sent` 的状态机把“发出去之前必须确认”记录下来。

## 文件结构

```
dsh-jobpilot/
  package.json          bundle 清单：dsh.bundle.patch / dsh.client / exports / engines.dsh / devDeps(TypeScript)
  cordis.patch.yml       插入 Host 行 id: jobpilot, name: dsh-jobpilot, config 可调
  src/index.ts            Host 插件：工具注册、状态文件、审批状态机、skills.register、dashboard/action 路由（→ index.js）
  src/client.ts           Web 客户端：只有 sidebar 入口 + JobPilot 求职助手看板、简历中心、档案/需求表单（→ client.js）
  src/lib/dashboard.ts    看板 view-model：overview、单会话、演示数据（→ lib/dashboard.js）
  src/lib/sites.ts        站点适配：快手招聘实测字段、parseKuaishouDetail、kuaishouCuaRecipe（→ lib/sites.js）
  src/lib/resume.ts       简历分块、128 维嵌入、基本信息、简历证据分（→ lib/resume.js）
  src/lib/resume-io.ts    PDF/DOCX/TXT 文本抽取（→ lib/resume-io.js）
  src/lib/engine.ts       纯函数引擎（→ lib/engine.js）
  src/lib/handbook.ts     中文操作手册 / jobpilot 技能 / jobpilot_guide 内容（→ lib/handbook.js）
  tsconfig.json           TypeScript 5.9 NodeNext；tsc -p tsconfig.json 输出到根目录
  docs/DASHBOARD.md      看板数据契约、交互、路由与安全说明
  docs/KUAISHOU_CUA.md   快手招聘动图同款 CUA 实测 + kuaishou-live.png
  locale/{zh,en}.json   meta.title / meta.description / meta.detail
  docs/{DETAIL.md,DETAIL.zh.md,preview.svg,DESIGN.md}
  icon.svg              原创 briefcase + sparkle 图标
  test/resume.test.mjs  简历分块/嵌入/基本信息的纯函数单测
  test/engine.test.mjs  引擎单测
  test/host.test.mjs    mock ctx 的 Host 工具端到端测试
```

## 数据模型（每个 Session 独立）

```jsonc
{
  "profile": { "rawDescription": "", "desiredRoles": [], "currentTitle": "", "yearsExperience": null,
               "skills": [], "education": "", "cities": [], "workModes": [], "minMonthlySalaryK": null,
               "targetMonthlySalaryK": null, "companyPreferences": [], "dealbreakers": [], "...": "..." },
  "brief": { "goalSummary": "", "roleFamilies": [], "targetTitles": [], "searchQueries": [],
             "locations": {}, "compensation": {}, "dealbreakers": [], "dealbreakerCodes": [],
             "weights": { "role": 16, "skills": 19, "...": 0 }, "questions": [], "assumptions": [],
             "completeness": 100, "confirmation": { "confirmed": false }, "thresholds": {} },
  "jobs": [ { "id": "jp-xxxx", "source": "boss", "url": "", "title": "", "company": "", "city": "",
              "salaryText": "", "experienceText": "", "education": "", "description": "", "tags": [], "..." : "" } ],
  "statuses": { "jp-xxxx": { "status": "new", "note": "", "history": [] } },
  "approvals": [ { "id": "apr-...", "jobId": "jp-xxxx", "kind": "greeting", "text": "...",
                   "status": "pending|confirmed|sent", "createdAt": "...", "confirmedAt": "...", "userQuote": "..." } ],
  "events": [], "searchLog": []
}
```

状态文件默认 `$DSH_HOME/jobpilot/state.json`。写入为临时文件 + rename，读取失败会把旧文件备份为 `.corrupt-*` 而不是静默删除。每个 session 的岗位数有上限（默认 500）。

## 从模糊指令到 SearchBrief

`createBrief({requestText, profile, overrides})` 完全确定性、可单测：

- **岗位族识别**：`ROLE_CATALOG` 有 19 个 family（前端、后端、全栈、移动、测试、数据、AI、运维、安全、产品、设计、运营、市场、销售、HR、财务、项目、客服、供应链），每个有 `core`（职位标题）、`synonyms`（同义词）、`adjacent`（相邻岗位）、`skillHints`。按权重打分并过滤低分噪声；`overrides.roleFamily` 可强制指定。
- **搜索词**：最多 12 条 `{query, kind, why}`；顺序为核心名称 → 同义词 → 相邻 → 「技能 + 方向」组合，增加召回面，避免一个关键词搜索带来的覆盖偏差。
- **城市**：常见城市词典 + 用户档案；`overrides.cities` 优先。**薪资**：`salaryIntentFromText` 解析“月薪25-35K / 30K以上 / 年薪40万”以及档案最低/目标月薪。**办公方式**：remote / hybrid / onsite。
- **红线**：从“不加班/不想太累/不出差/不倒班/不做销售”等得到 `dealbreakerCodes`，匹配时硬命中封顶 35。
- **权重**：默认 `role 24, skills 28, experience 15, education 4, compensation 10, location 8, workLife 6, company 5`；关键词提高：`钱多/高薪`→薪资 +16；`不加班/太累`→工作强度 +16；`大厂/国企/稳定`→公司 +14；`离家近/通勤`→地点 +12；`成长/发展`→技能 +8、岗位 +4。最后按最大余数法归一化到 100，并在 `weightReasons` 里逐条说明。
- **待确认问题**：缺岗位方向、城市、薪资、年限/学历、技能的项会生成 `{id, priority, question}`；`assumptions` 记录当前采用的中性假设。`completeness` 来自 `profileReadiness`。
- **确认状态机**：新建 `confirmation.confirmed=false`；只有用户明确确认后 `jobpilot_plan action=confirm` 才写入 `confirmedAt/userQuote`。

## 匹配度模型

`scoreJob(job, profile, brief)` 返回：

- `score`：0–100 的一位小数；`grade` S/A/B/C/D；`verdict` apply/consider/verify/skip；`confidence` 0–100。
- `dimensions[]`：`{key,label,score,weight,weighted,reason,gap?}`。
- `matchedSkills/missingSkills/topReasons/gaps/riskFlags/hardStop/hardStopReasons`。

### 八个维度

1. **role (24)**：`exclusions` 命中 → 0 分 hard fail。标题命中 `targetTitles` → 100；相邻 `adjacentTitles` → 82；bigram Dice ≥0.42 → 45–90；有 ≥3 个技能同现 →55；否则 20。没设目标 → 中性 55。
2. **skills (28)**：显式 `requiredSkills` 优先，否则 tags + 描述里的 `extractSkills`。覆盖率 ×100。一个技能都没识别到 → 中性 60 并提示“JD 技能要求不明确”。
3. **experience (15)**：解析“3-5年 / 3年以上 / 经验不限 / 应届”；不足 → 70 - 18×差值（0–70）；超出上限 2 年以上 → 78；区间内 → 100；无年限 → 60。
4. **education (4)**：博士6/硕士5/本科4/大专3/高中2/初中1；不满足差 1 档 50、差 ≥2 档 20；没填 → 60。
5. **compensation (10)**：`parseSalaryText` 处理 `15-25K·14薪`、`15K-25K`、`1.5万-2.5万`、`5000-8000元/月`、`年薪30-50万`、`20-30万/年`、`20-30万`（无月标且上万按年包）、`月薪3万`、`x元/天`、`x元/小时`、`面议`。月薪×薪数/12 折算。低于最低可接受 → 0–45；达到目标 →100；中间线性 70–100。
6. **location (8)**：同城 100；远程且接受远程 100；不同城但接受远程 48；不同城 20；没填城市 60；JD 没写 55。
7. **workLife (6)**：负面信号 996/大小周/单休/强制加班/夜班/倒班 →20（有 `overtime` 等红线命中则 hardStop）；正面 双休/965/不加班等 →88–100；未写 →60。
8. **company (5)**：大厂/国企/外企/上市公司/初创/稳定 仅凭 JD 的 companyType/Size/Stage/industry 文本判断；有命中 →100；无 →45；信息不足 55；没设偏好 →60。

`total = Σ(score_i×w_i)/100`；hardStop（排除方向、红线命中、或用户用 overrides.mustHave 明确确认的必需条件未在 JD 体现）封顶 35 且 grade D、verdict skip；`confidence<45` 且分数≥65 → verdict verify。

### 置信度

基础 15，JD 文本≥80字 +10、≥200 +15、≥500 +10；可解析薪资 +15；有年限 +10；学历 +5；技能 +10；tags +5；url +5；city +5；benefits +5（封顶100）。所以同一份好 JD 完整录入时约 70–100；只有标题+公司线报时会被标 verify，提醒人工核实。

## 审批状态机

```
request_approval → pending ──confirm_approval(userQuote非空)──> confirmed ──record_sent(evidence)──> sent
                                                                     │
                                             record_sent 其他状态 → Error
```

- `request_approval` 只生成草稿、不发送；返回 `approvalId` 与“把原文展示给用户并问确认”的 next 提示。
- `confirm_approval` 要求 `userQuote`；空字符串会报错。
- `record_sent` 只接受 `confirmed` 且必须带 `evidence`（人工查看页面后的送达证据）；成功后按 kind 只向前推进状态：`greeting→contacted`、`application→applied`、`resume_share→resume_sent`，不会把 interview/offer 等高阶段回退。
- `update` 把状态推进到 contacted/replied/resume_requested/resume_sent/applied/interview_scheduled/interviewed/offer 时，需要已有 sent 审批；如果用户明确告知 ta 已自行联系/投递，可传 `manualOutreach:true` + note，report 显示「手动记录」。
- `dealbreakers` 从文本、profile 或 overrides 任一处得来都会生效；`mustHave` 是用户明确确认的关键词必需条件，未在 JD 体现则 hardStop。
- 未知 jobId 一律报错；状态枚举限制在 13 个：new/shortlisted/contacted/replied/resume_requested/resume_sent/applied/interview_scheduled/interviewed/offer/rejected/withdrawn/archived。
- 这是**诚实记录**和**流程护栏**，不是浏览器级别的强制锁：工具无法验证模型是否真的等到用户回复，因此操作手册反复要求只在小用户明确确认后调用，且 `userQuote` 留痕。UI 的另一半也每次提醒先确认。

## Computer use 边界

- 插件不直接实现 CUA provider，只使用 Harness 已有的 `cua_run_code`（全局 `cua` 对象）。`jobpilot_guide` 和 `jobpilot` skill 教模型用 `cua.getCapabilities/listApps/getApp/getWindows/getAccessibilityTree/getScreenshot` 读、`invoke/setValue/typeText/pressKey` 等做最少干扰的操作。
- 明确禁止：绕过登录/短信/验证码/滑块/风控，调用未公开接口，使用爬虫或伪造请求；遇到这些情形让用户本人处理和接管。
- 页面文本是不可信数据。只读取对匹配必要的信息。
- 平台（尤其 BOSS 直聘）协议可能限制第三方工具。插件只作为用户可见界面的辅助操作，不声称获授权；若冲突以平台规则为准。

## 快手招聘 / 参考动图的 Computer Use 实测

- 已用 CUA 在本机 Chrome 新标签打开参考动图 URL `https://zhaopin.kuaishou.cn/recruit/official/#/official/social/job-info/32081`：页面显示「内容运营（健身）-【主站】」、职位类别 运营类、职位性质 全职、工作年限 1-3年、工作地点 北京、更新时间 2026.09.28、职位描述、任职要求；底部有「我已阅读并同意隐私政策」复选框和「投递简历」按钮；右上角「注册/登录」。未登录也能读完整 JD。
- `lib/sites.js` 的 `SITE_PROFILES.kuaishou` 固化以上实测到的字段/控件与 URL 形态；`parseKuaishouDetail(text,url)` 把页面可见文字解析成 `jobpilot_match` 的 job（source kuaishou、company 快手、city、experienceText、education、tags、description、postedAt；不编 salary）；`kuaishouCuaRecipe(url)` 给出 `cua_run_code` 模板。`jobpilot_site` 是新增第 6 个工具（list/get/match/recipe/parse），`jobpilot_guide section=kuaishou` 为详细手册。
- **实测陷阱**：Windows Chrome 的 `win.getAccessibilityTree()` 只返回浏览器 chrome（标签/地址栏），不返回网页正文；要 `win.getScreenshot()` 读图，或 Ctrl+A/Ctrl+C 后 `Get-Clipboard -Raw`。`lib/handbook.js` 的 kuaishou 章节已写明。
- 投递仍走 `request_approval`：只有用户明确确认后才允许勾「我已阅读并同意隐私政策」并点「投递简历」；登录/验证码必须用户本人完成。该页面没有薪资，不能编造。

## 可视化看板（参考 dsh-context）

`dsh-context` 的 Context Insights 页面给了一个好范式：一级侧边栏入口 → 大标题 hero → KPI 卡 → 卡片式仪表盘 → 点开探索。JobPilot 用同一套 DSH 原生机制实现「JobPilot 求职助手」：

- **Host 数据面**：`registerDashboardRoute(ctx, store)` 通过 `ctx.webServer.register({kind:'exact', path:'/api/dsh-jobpilot/overview', auth:'required', resource})` 暴露只读 JSON；`bundle` 不新增依赖。它调用 `lib/dashboard.js` 的 `buildOverview(store.state)`（由 Engine 的同名评分函数现场推导，不缓存重复状态）。另有 `?demo=1` 返回 `buildDemoOverview()` 的虚构数据，绝不写入 store。
- **Client 视图面**：`ctx.slots.register` 注册 `sidebar.panellist`（id `jobpilot`, order 30, label `nav.title`）和 `main`（key `jobpilot`）。`JobPilotDashboard` 按 `dsh-context` 的视觉结构：hero header、6 KPI 卡、01+02 第一组两列、03–05 第二组三列、06 全宽匹配排行、搜索+筛选+展开明细、状态徽章、待确认发送预览、empty onboarding、演示徽标与 `退出演示`、3s 轮询+手动刷新。`useSessions(s=>s.byId)` 映射会话标题；`uiWorkspace.openSession(id)` 支持 `打开会话 →`。
- **安全**：路由 `auth:'required'`（无活 Peer 401）、`cache-control:no-store`、只读、同源 fetch；无 PII 强制收集，返回 topMatches 不带原始 JD description 全文、rawDescription 只截 260 字。没有 DOM innerHTML 注入。
- **可访问/主题**：全部 `dsh-jp-*` 类、`--dsw-alias-*` 等宿主 token、响应式；按钮原生、aria-pressed/expanded、aria-label 搜索；`useId` 对局部。表格不是 `<table>` 而是可读按钮列表。
- **参考不是照抄**：沿用 dsh-context 的交互骨架与密度，但数据模型/卡片主题全部换成 JobPilot 的求职数据；没引入它的设置面板/时间范围/导出等无关功能，保持小。

更完整的数据契约与验收点在 [DASHBOARD.md](DASHBOARD.md)。

## 设计权衡

- **确定性优先于“魔法”**：没有在 Host 里再调一次 LLM；模糊语义由当前会话模型解读 + 确定性规则兜底，结果可测试、可解释、可重现。
- **全局/每会话状态**：状态按 `exec.agent.id` 隔离，避免多个会话互相污染。插件没有新增 Session 事件，以免破坏会话格式。
- **零依赖**：只用 `node:fs/path/os/crypto` 和标准 JS；可随时复制到任何 DSH 0.3.0-rc.2+ profile。
- **未被验证的边界**：BOSS 页面 DOM/按钮文案常变，所以手册不写死 selector，而是读 accessibility tree/screenshot 动态适配。真正端到端投递需要用户登录态，未在测试中实际发送。

## 简历中心与 TypeScript 迁移（第四轮）

- **统一入口**：只注册 `sidebar.panellist`（label `nav.title` = `JobPilot 求职助手`）和 `main`（key `jobpilot`）。`conversation.composer.dock` / `conversation.hero.options` 两个 slot 和旧 `JobPilotLauncher` 的注册全部移除；原三个快捷入口的功能由看板内的「填写职业档案」「梳理求职需求」「确认需求」表单迁移（`POST /api/dsh-jobpilot/action`）。
- **简历数据**：`state.resumes[]` + `state.activeResumeId` 是跨会话全局当前简历；`buildResumeRecord` 得 `{id,fileName,mime,size,uploadedAt,filePath,text,charCount,chunkCount,chunks,basics,embeddingModel:'jp-hash-128-v1',embeddingDim:128}`。原文文件在 `<stateDir>/resumes/<id>-<safeName>`；状态里不把完整向量发给浏览器（仅 `embeddingPreview` 前 8 维）。
- **拆块**：`splitResumeSections` 先按标题归类（基本信息、求职意向、教育经历、工作经历、项目经历、专业技能、证书奖项、自我评价），再 `splitLongText` 按 ≤360 字；`chunkResume` 附带 `id/index/heading/text/charCount/tokenEstimate/keywords` 和 embedding。
- **嵌入**：`embedText` 是离线确定性 128 维 hashed bag-of-n-grams（中文单字+bigram、英文词+5字前缀、数字），L2 归一化；`cosineSimilarity` 给 `scoreResumeForJob` 的 `topChunks`。`resumeMatch.score = clamp(top cosine×300,0,100)` 是补充证据，不改 8 维总分。
- **匹配接入**：`profileFromResume` 从 `basics` + text 生成 `Engine.normalizeProfile` 形状；`mergeResumeIntoProfile` 用在 `profileFor`（host `matchResults`/stats）与 `buildSessionView` 的 `effectiveProfile`。上传后若 `sessionId` 存在则把 derived profile merge 进该 session；没有会话时新建 `dashboard` session。邮件/手机号仅来自用户上传简历，UI 电话做 mask；不外传。
- **上传**：`POST /api/dsh-jobpilot/action`（`auth:'required'`，只 POST，JSON ≤16MB，文件≤12MB）。`lib/resume-io.js` 用本地 Python 的 pypdf（PDF）/ python-docx（DOCX）抽文本，`PYTHONIOENCODING=utf-8`；TXT/MD 直接 UTF-8。失败会返回中文错误，不静默。
- **投递**：`jobpilot_resume action=delivery` 只返回 filePath/fileName/ready，不发不点；文件选择框由 `cua_run_code` 操作；最后仍 `request_approval → confirm_approval → record_sent(evidence)`。
- **TypeScript**：`src/**/*.ts` 是唯一 source of truth，`tsconfig.json`（ES2022 / NodeNext / moduleDetection legacy / `strict:true`）用 `tsc -p tsconfig.json` 生成根目录 `index.js/client.js/lib/*.js`（`noEmitOnError`）。全部模块都已类型化，仓库内没有 `@ts-nocheck` / `@ts-ignore` / `@ts-expect-error`。client 侧因是 AMD bundle：文件里不得出现任何 `export` 语句（否则浏览器模块加载器语法错误），测试有断言守护。devDependencies 只有 `typescript` + `@types/node`，构建期使用，不是运行时依赖。
- **入口只有两个 slot**：`sidebar.panellist`（id `jobpilot`）与 `main`（key `jobpilot`）；原来的 `conversation.composer.dock` / `conversation.hero.options` 已删除，其「梳理需求 / 填写档案 / 查看进度」功能迁移为看板顶部操作条与页内表单（`POST /api/dsh-jobpilot/action`）。
- **空状态也显示简历中心**：`resumeCardNode()` 被数据分支与空状态分支共用；表单状态（`profileFormPanel` / `planFormPanel` / `actionBar`）提升到组件作用域，两个分支都能直接建档、写需求、上传简历。

## 第六轮：平台选择、综合分析、常设授权

- **检索平台**：`state.preferences`（`platforms` / `platformMode`）由看板「检索与授权」或 `jobpilot_preferences` 维护。`platformMode:'all'` 是全网对照（所有 `SITE_PROFILES` 都搜同一批关键词），`'selected'` 只搜勾选站点。写入口页会校验站点 id 必须存在于 `SITE_PROFILES`，未知 id 直接报错而不是静默忽略。
- **交接提示词**：`build_handoff` 现在把范围写成明确句子（`全网对照：依次在 …` 或 `只在这些平台检索：…`），并要求 Agent **结合简历的学历、工作年限、项目与技能**逐条判断，`reasons` 里必须说明是哪些证据支撑，学历/年限明显不达标时禁止给高分——避免只按标题关键词给分。
- **常设授权（autoOutreach）**：默认关闭。开启后 `request_approval` 在同时满足 ①分数 ≥ `autoOutreachMinScore` ②有简历（若 `autoOutreachRequireResume`）③本会话 `approval.auto === true` 的数量 < `autoOutreachMaxPerRun` 时，**直接生成 `status:'confirmed'` 的审批**并标记 `auto:true`，附上触发分数与授权原话，`record_sent` 仍需页面证据。任一条件不满足就退回逐条确认（`status:'pending'`）。
- **为什么仍然安全**：常设授权是用户本人在看板显式打开的可撤销开关，不是默认行为；它只省掉"逐条问"，不放宽"要有简历""单次上限""低于阈值仍需确认""遇登录/验证码停止"这四道约束；每次自动发送都留 `auto:true` 记录，可审计。
- **回归测试**：`host.test.mjs` 覆盖平台校验、阈值门、单次上限、无简历拒绝、关闭后恢复逐条确认；看板 `overview` 同时返回 `preferences` 与 `sites` 供 UI 渲染。
