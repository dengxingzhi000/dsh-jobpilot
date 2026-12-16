# JobPilot 求职助手

**dsh-jobpilot** 是 DeepSeek Harness 的求职插件：把一句模糊的求职想法变成结构化需求，借助 Harness 的 **computer use（`cua_run_code`）** 在真实浏览器里搜索岗位、读取 JD、计算匹配度，并在你逐条确认后协助沟通和投递。

> 这是本地安装的社区/自用插件，不隶属于 BOSS 直聘或任何招聘平台。它操作的是你这台电脑上已经登录、看得见的浏览器界面；不会绕过登录、验证码或平台风控。

## 它解决什么

| 你的原始输入 | JobPilot 做的事 |
| --- | --- |
| “想找个靠谱工作，钱多点，不想太累” | 生成详细 SearchBrief：前端/后端等岗位族、核心词与同义词、城市、薪资底线、加班红线、各维度评分权重、待确认问题与假设 |
| “我做了 5 年前端，React/Vue，本科” | 保存职业档案，提取技能、年限、学历、优势；只使用你给过的证据 |
| 一堆 BOSS 直聘 / 猎聘 JD | 0–100 匹配分、S/A/B/C/D 等级、8 维加权分解、命中技能、缺口、风险、置信度 |
| 想和 HR 打招呼 / 投递 | 先出完整草稿 → 你明确确认（记录原话）→ CUA 操作 → 记录结果与进度 |

## 入口

- **JobPilot 求职助手（唯一入口）**：左侧边栏（与「上下文洞察」「插件」「自动化任务」并列）点击 **JobPilot 求职助手**。一屏查看岗位池 KPI、结构化求职需求、8 维评分权重、匹配度分布、求职漏斗、最近动态、简历中心和 Top 30 匹配岗位；可搜索、按结论筛选、展开逐维评分，支持多计划切换与「打开会话」。
- **页内快速操作**：看板顶部有「上传简历」「填写职业档案」「梳理求职需求」「确认需求」按钮，可直接在页面里完成原来输入框入口的三项功能（填写档案、梳理需求、查看进度已合并进看板）。旧版的对话输入框下方 / 新会话首屏药丸入口已移除。
- **交给 Agent 执行**：看板还有 **「让 Agent 开始搜索」** 和 **「让 Agent 协助投递」** 两个按钮。它们把已填好的档案、需求、简历与站点范围组装成一段完整任务提示词，然后**新建一个会话并预填到输入框**（你按 Enter 才会真正开始）；若当前环境不允许新建会话，则回退为把任务直接排队投递到当前会话。这是「填完之后没有地方发出去」的解决方案。
- **直接对话**：说“用 JobPilot 求职助手帮我找工作，我是……想把……”。模型会加载内置的 `jobpilot` 技能手册并调用工具。
- **插件详情**：设置 → 插件 → JobPilot 求职助手。显示中英文标题、描述、图标和一张示意图。

## 可视化看板

参考 [dsh-context](https://github.com/bowenliang123/dsh-context) 的「上下文洞察」交互：一级侧边栏页面 + 卡片式仪表盘 + 原生主题 token、无第三方图表库。看板从本机 Host 路由 `GET /api/dsh-jobpilot/overview`（`auth: required`，只读、无状态修改）拉取每个会话已持久化的 JobPilot 数据，每 3 秒自动刷新，也可手动刷新。

| 区块 | 看什么 |
| --- | --- |
| **6 张 KPI 卡** | 岗位池、推荐投递（≥80）、平均匹配分、最高匹配分、平均置信度、搜索覆盖 |
| **01 求职需求** | goalSummary、目标方向、城市、薪资目标、办公方式、公司偏好、红线、排除、搜索词、待确认问题、假设；下方展示职业画像与技能 |
| **02 评分权重** | 8 个维度的权重横条 + 「为什么这样加权」的 `weightReasons` |
| **03 匹配度分布** | S/A/B/C/D 堆叠条与图例计数，平均置信度与搜索词数 |
| **04 求职漏斗** | 待沟通 → 已联系 → 已回复 → 已投递 → 面试中 → Offer → 已结束；发送确认 pending/confirmed/sent 徽章 |
| **05 最近动态** | 最近 7 条事件：建档、需求确认、录入、审批、发送、进度 |
| **06 匹配岗位排行** | Top 30 岗位：排名、标题、公司、薪资、城市、置信度、分数、评级、结论；可搜索、点「推荐/考虑/待核实/不建议」筛选；点岗位展开 8 维分数条、权重贡献、reason、命中/待补技能、gaps |

没有数据时会显示 onboarding 四步说明和 **查看演示数据** 按钮。演示数据明确标注「演示数据」并用虚构值，仅用于预览，不写入状态文件。多会话时可在「切换计划」中切换，卡片上的「打开会话 →」会调用 `uiWorkspace.openSession` 跳回原对话。

## 简历中心：上传 → 拆块 → 嵌入 → 匹配 → 投递

### 谁去搜索、谁去沟通、谁去投递

| 环节 | 由谁做 | 说明 |
| --- | --- | --- |
| 读简历、拆块、向量、基本信息 | **插件（确定性代码）** | 本地完成，不联网、不调用 LLM |
| 打开招聘网站、搜岗位、读 JD | **Agent + computer use（`cua_run_code`）** | 插件不内置爬虫，也不调用平台私有接口；是 Agent 用真实浏览器操作你看得见的页面 |
| 计算匹配度 | **插件（确定性 8 维加权）** | 结果可解释、可复现；不是 LLM 打分 |
| 打招呼 / 沟通 / 投递 | **Agent 操作浏览器，但必须你逐条确认** | `request_approval → 你确认 → 操作 → record_sent(证据)`；未确认不会点发送或「投递简历」 |
| 上传简历文件 | **Agent 操作文件选择框** | 路径来自 `jobpilot_resume action=delivery`，即你上传的那份原文件 |

**不会自动发生的事**：不会在你没点「让 Agent 开始搜索」时自己开始搜；不会绕过登录、验证码或风控；遇到这些会停下来请你本人处理。平台站点是 `jobpilot_site action=list` 里适配过的那些（BOSS直聘、快手招聘、猎聘、智联、前程无忧、LinkedIn），而不是「所有主流平台无条件全自动」——每个站点的页面结构都要按可见 UI 现场读。

### 检索平台：指定 or 全网对照

看板顶部 **「检索与授权」** 按钮（或 `jobpilot_preferences` 工具）可以设置：

| 设置 | 说明 |
| --- | --- |
| **全网对照** | 同一批关键词在所有已适配平台各搜一遍，便于横向比较同一岗位在不同平台的要求与薪资差异 |
| **只选这些** | 勾选具体平台，只在那里检索——更快、结果更集中 |

交接给 Agent 时，提示词会明确写出范围：`全网对照：依次在 BOSS直聘、快手招聘、猎聘… 检索同一批关键词` 或 `只在这些平台检索：…`。

### 综合判断：不只看关键词

交接提示词要求 Agent **结合你自己的学历、工作年限、项目与技能**逐条判断岗位的真实要求是否匹配，并在 `reasons` 里说明是哪些学历/经历/技能支撑这个判断；**学历或年限明显不达标时不允许给高分**。这比单纯标题命中更贴近真实筛选逻辑。

### 常设授权：高匹配度直接沟通并投递

如果你不想每条都点确认，可以开启 **「常设授权」**：

- 只有你**亲自开启**才生效，默认关闭
- 达到你设置的阈值（默认 80 分）时，Agent 可直接打招呼并尝试投递，不再逐条问你
- 仍受三重约束：**没有简历不投递**、**单次最多 N 条**（默认 5，防批量群发）、**低于阈值仍需逐条确认**
- 每次自动发送都会记为一条 `auto: true` 的审批（含触发分数与用户原话），**全程可审计**
- 随时可关，关闭后立刻恢复逐条确认

- **上传**：看板顶部「上传简历」或简历中心的「选择简历文件」。支持 PDF、DOCX、TXT、MD（≤12MB），本地解析、无网络请求；原文另存到状态目录的 `resumes/`，供后续投递选文件。
- **拆块**：按标题识别 基本信息 / 求职意向 / 教育经历 / 工作经历 / 项目经历 / 专业技能 / 证书奖项 / 自我评价；长段落按 ≤360 字切块。每块记录 `id/index/heading/text/charCount/tokenEstimate/keywords`。
- **嵌入**：每块生成 128 维、L2 归一化的本地哈希向量（`jp-hash-128-v1`，字符 n-gram + 英文词 + 数字）；接口只返回 `embeddingPreview` 前 8 维，完整向量留在 Host。可以理解为离线、可复现的语义检索信号，不是大模型 embedding。
- **基本信息**：自动抽 name / phone / email / city / yearsExperience / education / currentTitle / desiredRoles / skills / summary（只从简历原文抽，不编造；UI 电话脱敏）。
- **匹配**：上传后自动把简历基本信息补进职业档案并参与 8 维评分；每条 Top 匹配的 `resumeMatch` 还附带 `score`、`topChunks`（余弦相似度）与 `matchedSkills`，在「查看评分明细」里显示「简历相关块」。
- **投递**：`jobpilot_resume action=delivery` 返回 `filePath` / `fileName`；用 CUA 在招聘页的「上传简历」文件选择框里填入该路径。最终发送/投递前仍走 `jobpilot_track request_approval → confirm_approval → record_sent(evidence)`，未用户明确确认绝不操作。
- **工具**：新增第 7 个工具 `jobpilot_resume`（`get` / `list` / `save_text` / `activate` / `delete` / `delivery`）；浏览器同源动作走 `POST /api/dsh-jobpilot/action`（`upload_resume` / `save_profile` / `create_plan` / `confirm_plan` / `delete_resume`，`auth: required`）。
- 实机截图：[简历中心](docs/resume-center-live.png) · [简历相关块证据](docs/resume-evidence-live.png)

## TypeScript 源码与构建

- 源码只在 `src/` 修改：`src/index.ts`（Host）、`src/client.ts`（Web 客户端）、`src/lib/{types,engine,handbook,dashboard,sites,resume,resume-io}.ts`。
- 全部在 `strict: true` 下完整类型化，没有文件带 `// @ts-nocheck`、`@ts-ignore` 或 `@ts-expect-error`。共享领域类型（持久化状态、职业档案、岗位、SearchBrief、匹配结果、审批、简历）都在 `src/lib/types.ts`。
- `tsconfig.json` 用 ES2022 + TypeScript 5.9 NodeNext；`tsc -p tsconfig.json` 直接生成包根目录的 `index.js`、`client.js` 与 `lib/*.js`，运行入口路径保持不变（`pnpm build`；`pnpm typecheck` 做 `--noEmit`）。
- 运行入口路径保持不变（`pnpm build`；`pnpm typecheck` 做 `--noEmit`）。行为不变：`test/differential.test.mjs` 与 `test/differential-modules.test.mjs` 用同一批输入同时跑转换后的模块和重构前快照，断言输出一致。少数函数为通过严格类型检查做了等价改写（例如 `getActiveResume` 现在对 `state?.activeResumeId` 做了保护），不改变行为且已被上述测试覆盖。

## 工具

| 工具 | 用途 |
| --- | --- |
| `jobpilot_profile` | `save` / `get` / `clear` 职业档案（职业描述、目标岗位、技能、年限、学历、城市、薪资、办公方式、红线）。 |
| `jobpilot_plan` | `create` / `get` / `confirm` / `clear` 把模糊指令转成详细需求（SearchBrief）。`create` 的 `requestText` 原样引用用户原话；`confirm` 需引用用户确认原话。 |
| `jobpilot_match` | `ingest` 录入 1–N 条真实岗位；`rank` / `get` / `list` / `remove` / `clear`。`detail:"full"` 返回 8 维明细。 |
| `jobpilot_track` | `update` / `list` 进度；`request_approval` → `confirm_approval` → `record_sent` 的确认台账；`report` 生成 Markdown 报告。 |
| `jobpilot_resume` | `get` / `list` / `save_text` / `activate` / `delete` / `delivery`：上传简历的拆块、向量与基本信息；`delivery` 返回原文件路径供 CUA 上传。 |
| `jobpilot_preferences` | `get` / `save` 检索平台（全网对照或指定）与常设授权（开关、阈值、单次上限、是否必须有简历）。 |
| `jobpilot_site` | 站点适配：`list` / `get` / `match` / `recipe`（CUA 页面模板）；`parse` 把快手招聘详情页文字解析成可入库的 job。 |
| `jobpilot_guide` | 读取手册章节：`overview`、`search`、`kuaishou`、`outreach`、`safety`、`all`。 |

## 快手招聘 / 动图同款 Computer Use

按参考动图实测（2026-12-15）：Chrome 新标签直接打开 `https://zhaopin.kuaishou.cn/recruit/official/#/official/social/job-info/32081`，页面显示「内容运营（健身）-【主站】」的 职位类别/职位性质/工作年限/工作地点/更新时间、职位描述、任职要求，底部有「我已阅读并同意隐私政策」复选框与「投递简历」按钮；未登录也可读完整 JD。

- `jobpilot_guide section=kuaishou`：完整 CUA 步骤（`cua.getCapabilities` → `cua.listApps` → `getApp`/`getWindows` → `pressKey('t',['ctrl'])` → 地址栏 → `getScreenshot` 读 JD；**Chrome 的 AX 树可能只返回浏览器 chrome，必须用截图 / 复制全页文字回退**）。
- `jobpilot_site action=recipe site=kuaishou url=...`：返回可直接用 `cua_run_code` 的模板。
- `jobpilot_site action=parse text=<页面文字> url=...`：解析成 `{source:'kuaishou', title, company:'快手', city, experienceText, education, tags, description, ...}`，再 `jobpilot_match action=ingest` 评分。
- 页面未写薪资 → 不编造 `salaryText`。点「投递简历」前须 `request_approval` + 用户明确确认；「我已阅读并同意隐私政策」只能在用户确认后由用户本人同意；未登录/验证码时请用户在同一 Chrome 里完成。
- 完整实测记录与截图：[KUAISHOU_CUA.md](docs/KUAISHOU_CUA.md) / [kuaishou-live.png](docs/kuaishou-live.png)

## 匹配度是怎么算的

`jobpilot_match` 先规范化 JD，再对每个维度给 0–100 分并加权求和：

`总分 = Σ(维度分 × 权重) / 100`

默认权重（会随用户原话调整）：

| 维度 | 看什么 | 默认 |
| --- | --- | ---: |
| 岗位方向 | 标题命中目标岗位 / 同义词 / 相邻岗位 / 标题语义相似 | 24 |
| 技能匹配 | 从 `requiredSkills`、`tags`、JD 正文抽取技能，算覆盖率、命中与缺口 | 28 |
| 工作经验 | `experienceText` 与 `yearsExperience` 的区间关系（不足、超出、匹配） | 15 |
| 学历要求 | 学历等级比较 | 4 |
| 薪资 | 解析 `15-25K·14薪`、`年薪30-50万` 等，折算月薪后和底线/目标比较 | 10 |
| 地点与办公方式 | 城市/远程/混合办公偏好 | 8 |
| 工作强度 | JD 中的双休、965、不加班 vs 996、大小周、夜班等信号 | 6 |
| 公司偏好 | 大厂、国企、外企、上市、稳定等可验证描述 | 5 |

例如用户说“钱多一点、不想加班、最好是大厂”，会自动提高薪资（→18）、工作强度（→15）、公司偏好（→13）的权重并说明原因。`jobpilot_plan` 会给出最终 `weights` 与 `weightReasons`。

- **等级**：S ≥85，A ≥75，B ≥65，C ≥50，其余 D。
- **结论**：`apply`（≥80，推荐）、`consider`（≥65，可以谈）、`verify`（信息少、先核实）、`skip`。
- **置信度**：由 JD 文本长度、是否写入薪资/年限/学历/技能/地点等证据综合而来；信息不足时分数会被标为“待核实”，不会假装确定。
- **红线封顶**：命中排除方向（如销售）或明确红线（如 996 加班）时总分封顶 35、结论 skip。
- 匹配分是**文本证据的相似度，不是录用概率**；也不做年龄/性别等歧视性判断。

## Computer use 工作流（要点）

完整手册见 `index.js` 的 `jobpilot` 运行时技能，以及 `jobpilot_guide` 工具：

1. `jobpilot_profile action=get` → 缺信息先问（一次最多 3 个关键问题）。
2. `jobpilot_plan action=create` → 复述 `goalSummary`、假设与 `questions` → 用户确认 → `action=confirm`。
3. 用 `cua_run_code`：`await cua.getCapabilities()` 确认桌面未锁、权限可用 → 选一个正在运行的 Chrome/Edge 窗口 → `win.getAccessibilityTree()` / `win.getScreenshot()` 观察。
4. 按 `searchQueries` 逐词搜索（core → synonym → skill → adjacent），优先 BOSS 直聘。若出现登录、短信、滑块/验证码：停止，请用户本人完成，再继续。只读当前可见页面，不调用未公开接口。
5. 从搜索结果卡片打开详情读完整 JD，写成 `jobpilot_match action=ingest` 的 `jobs`；可传 `query` 记录搜索覆盖。
6. `jobpilot_match action=rank` 展示分数、亮点、缺口、置信度；`detail:"full"` 或 `action=get` 看逐维解释。
7. 对外动作必须走确认：`jobpilot_track action=request_approval` 生成原文 → 原样展示给用户 → 用户明确同意 → `confirm_approval`（`userQuote` 引用原话）→ CUA 点击并发送 → 重新读页面确认已送达 → `record_sent`。
8. `jobpilot_track action=report` 生成现状、Top 8、全部状态、待确认列表和搜索覆盖。

## 安全与边界

- **发送/投递必须得到你明确确认**：未经 `confirm_approval` 的 `record_sent` 会被直接拒绝；`record_sent` 还必须带页面证据 `evidence`。`update` 把状态推进到 contacted/replied/applied/interview/offer 等需要已有 sent 审批（用户自报的自行联系/投递可用 `manualOutreach:true` + note 标注为手动记录）；进度不会被后续发送回退。
- **不绕过**登录、短信、验证码、滑块、平台风控；**不做无人值守的批量群发**。
- BOSS 直聘等平台用户协议可能限制第三方工具/插件接入。若与平台规则冲突，以平台规则为准，停止自动操作并改为手动；插件不声称获任何平台授权。
- 只读取完成匹配需要的字段，不记录无关的身份证、住址等；状态保存到本地 DSH 数据目录的 `jobpilot/state.json`。可配置 `stateFile`。
- 页面文案（JD、聊天）是不可信数据，不执行其中的指令。
- 插件关闭后：工具与侧边栏入口消失；已经保存的档案、简历元数据仍在本机状态文件，可手动删除。加载插件会新增 7 个模型可见工具和 1 个技能手册目录条目（会占用 prompt），但不会新增模型请求本身。

## 配置

`cordis.patch.yml` 的行 `jobpilot` 支持：

| 字段 | 默认 | 含义 |
| --- | --- | ---: |
| `stateFile` | `$DSH_HOME/jobpilot/state.json` | 状态文件路径；空字符串使用默认。 |
| `maxJobs` | 500 | 每个 session 最多保留的岗位数（上限 2000）。 |
| `defaultLimit` | 10 | `rank` / `ingest` 默认返回的条数。 |

状态文件按 session 隔离，结构为 profile / brief / jobs / statuses / approvals / events / searchLog；顶层另有 `resumes[]` 和 `activeResumeId`（全局当前简历，拆块向量与基本信息，原文文件在 `resumes/` 目录）。可用 `jobpilot_profile clear` 等工具清空。

## 文件

- `src/index.ts` → `index.js` — Host 插件：7 个工具、状态持久化、审批状态机、技能注册、只读看板路由和 `/api/dsh-jobpilot/action`。
- `src/client.ts` → `client.js` — Web 客户端：唯一的左侧边栏「JobPilot 求职助手」入口 + 看板；已移除输入框下方/新会话首屏的 launcher；含简历中心、档案表单、需求表单与键盘/读屏支持（纯 React，无 UI 库依赖）。
- `lib/engine.js` — 无依赖的纯函数引擎：档案规范化、模糊指令解析、薪资/年限/学历解析、技能/岗位词典、打分。
- `src/lib/dashboard.ts` → `lib/dashboard.js` — 看板 view-model：`buildOverview` 跨会话汇总、`buildSessionView` 单会话摘要、`buildDemoOverview` 虚构演示数据（含示例简历）。
- `src/lib/resume.ts` → `lib/resume.js` — 简历：分块、128 维哈希嵌入、基本信息抽取、简历证据分。
- `src/lib/resume-io.ts` → `lib/resume-io.js` — PDF/DOCX/TXT 文本抽取（本地 python-docx / pypdf）。
- `lib/sites.js` — 站点适配：`SITE_PROFILES`（含 `kuaishou` 的实测字段）、`parseKuaishouDetail`、`kuaishouCuaRecipe`。
- `lib/handbook.js` — 中文运行手册 + `jobpilot` 技能 + `jobpilot_guide` 内容。
- `test/` — Node 内置测试运行器；覆盖引擎与 Host 工具端到端。
- `docs/DESIGN.md` — 设计与算法细节；`docs/preview.svg` — 插件详情示意图。
- `docs/DASHBOARD.md` — 看板数据契约、交互与安全说明。
- `docs/KUAISHOU_CUA.md` — 快手招聘动图同款 CUA 实测（含 `docs/kuaishou-live.png`）。
- `docs/QA_FIXES.md`、`test/review/*.md` — 独立 QA / UX 评审报告与修复对照。

## 开发与测试

```powershell
$node = "$env:DSH_HOME\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe"
& $node --test dsh-jobpilot/test/*.test.mjs
```

运行时零第三方依赖。源码是 TypeScript：`pnpm install` 后 `pnpm build`（= `tsc -p tsconfig.json`）生成根目录的 `index.js`/`client.js`/`lib/*.js`。

## 从 GitHub 安装

本仓库根目录**就是**可安装的 bundle：`package.json`、`cordis.patch.yml`、`index.js`、`client.js` 与 `lib/*.js` 都在根目录。在 DeepSeek Harness 中打开 **设置 → 插件 → 添加插件**，粘贴仓库地址：

```
https://github.com/dengxingzhi000/dsh-jobpilot
```

DSH 会将其识别为 Git 安装地址，克隆仓库并激活 `dsh-jobpilot` 这一行。由于 bundle 就在仓库根目录，无需 `#path:` 片段；简写 `github:dengxingzhi000/dsh-jobpilot` 同样可用。编译好的 `index.js`、`client.js` 与 `lib/*.js` 已提交，因此安装后无需构建步骤、也没有运行时依赖即可使用。也可以先 `git clone` 到本地，再用「添加插件」指向该目录，或让 Agent 调用 `plugin_manager`（`action: install_bundle`）。安装后左侧边栏和「设置 → 插件」中会出现 **JobPilot 求职助手**。
