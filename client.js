"use strict";
/* JobPilot Client half: the sidebar entry and the job-search dashboard.
 *
 * This is a DSH **Client** bundle: it registers a lazy factory into the page's
 * module loader and receives React from the browser module table. It is built
 * to AMD and must not import React as an ES module. `window.__ModuleLoader__`
 * and the `require` it passes are declared below.
 */
// The page loads this bundle as a classic script and may re-execute it for a
// new revision, so every top-level binding must stay inside this IIFE: a bare
// top-level `const` would throw "already declared" on the second execution and
// the module would then never register.
;
(function registerJobPilotClient() {
    const pageWindow = window;
    pageWindow.__ModuleLoader__.load({
        id: 'dsh-jobpilot',
        factory(require) {
            const React = require('react');
            const h = React.createElement;
            const NS = 'jobpilot';
            /** Read a message off a thrown value without assuming its shape. */
            function errorMessage(error) {
                return error?.message ?? error;
            }
            const DICT = {
                zh: {
                    trigger: 'JobPilot 求职助手',
                    tagline: '把模糊的求职想法，变成可执行的投递计划',
                    panelTitle: 'JobPilot 求职助手',
                    intro: '先整理求职需求，再用电脑操作浏览器帮你找工作。发送消息或投递前，会先得到你的确认。',
                    'action.plan.title': '梳理求职需求',
                    'action.plan.desc': '把一句模糊想法变成岗位、城市、薪资和优先级',
                    'action.plan.prompt': '请用 JobPilot 求职助手帮我找工作。先读取我的职业档案；如果还没有，请用最少的问题补齐。然后把我下面这个模糊的想法整理成详细需求、搜索词和投递计划。\n\n我的想法：',
                    'action.profile.title': '填写职业档案',
                    'action.profile.desc': '记录职业描述、技能、经验、期望城市、薪资与红线',
                    'action.profile.prompt': '请用 JobPilot 求职助手帮我建立职业档案。请用最少的问题了解我的职业描述、目标岗位、城市、年限、技能、学历、期望月薪和红线；也可以让我直接粘贴职业描述。',
                    'action.status.title': '查看求职进度',
                    'action.status.desc': '汇总候选岗位、匹配度、待确认和投递记录',
                    'action.status.prompt': '请用 JobPilot 求职助手查看我当前的求职进度，并告诉我下一步最值得做的 1–2 件事。',
                    close: '关闭',
                    'notice.plan': '已把「梳理求职需求」模板填入输入框，可补充后发送。',
                    'notice.profile': '已把「填写职业档案」模板填入输入框，可补充后发送。',
                    'notice.status': '已把「查看求职进度」模板填入输入框，可补充后发送。',
                    footnote: '只操作你看得见的页面；不绕过登录、验证码或平台风控。',
                },
                en: {
                    trigger: 'JobPilot job assistant',
                    tagline: 'Turn a vague job idea into an application plan',
                    panelTitle: 'JobPilot job assistant',
                    intro: 'First shape the job-search request, then use your computer to search in the browser. Nothing is sent or submitted until you explicitly confirm.',
                    'action.plan.title': 'Shape a job-search brief',
                    'action.plan.desc': 'Turn a vague idea into roles, cities, salary and priorities',
                    'action.plan.prompt': 'Use the JobPilot job assistant to help me find a job. Read my career profile first; if there is none, ask the fewest questions needed. Then turn my vague idea below into a detailed brief, search queries and an application plan.\n\nMy idea: ',
                    'action.profile.title': 'Fill in my career profile',
                    'action.profile.desc': 'Capture my background, skills, experience, pay and red lines',
                    'action.profile.prompt': 'Use the JobPilot job assistant to build my career profile. Ask the fewest questions about my career description, target roles, cities, experience, skills, education, expected salary and red lines; I can also paste my resume summary directly.',
                    'action.status.title': 'Review job-search progress',
                    'action.status.desc': 'See candidate jobs, match scores, approvals and applications',
                    'action.status.prompt': 'Use the JobPilot job assistant to review my job-search progress and tell me the one or two most valuable next steps.',
                    close: 'Close',
                    'notice.plan': 'Filled the “Shape a job-search brief” template into the composer. Edit if needed, then send.',
                    'notice.profile': 'Filled the “Fill in my career profile” template into the composer. Edit if needed, then send.',
                    'notice.status': 'Filled the “Review job-search progress” template into the composer. Edit if needed, then send.',
                    footnote: 'Only operates pages you can see; does not bypass login, verification or platform controls.',
                },
            };
            const DASH_ZH = {
                'nav.title': 'JobPilot 求职助手',
                'dash.eyebrow': '求职指挥中心',
                'dash.title': 'JobPilot 求职助手',
                'dash.subtitle': '把模糊的求职想法，变成有依据的岗位选择。',
                'dash.refresh': '刷新数据',
                'dash.refreshing': '刷新中…',
                'dash.updated': '更新于 {time}',
                'dash.demo': '演示数据',
                'dash.demoNote': '演示数据为虚构示例，仅用于预览看板。',
                'dash.demoExit': '退出演示',
                'dash.loading': '正在读取求职数据…',
                'dash.loadError': '看板加载失败：{message}',
                'dash.retry': '重试',
                'dash.emptyTitle': '还没有求职计划',
                'dash.emptyBody': '去对话里告诉 JobPilot 你的职业描述和想法。它会先把模糊指令整理成详细需求，再搜索岗位、读懂 JD、计算匹配度。',
                'dash.emptyDemo': '查看演示数据',
                'dash.emptyStep1': '① 建立职业档案',
                'dash.emptyStep1d': '经验、技能、期望城市、薪资与红线',
                'dash.emptyStep2': '② 生成详细需求',
                'dash.emptyStep2d': '把一句话变成岗位族、搜索词与评分权重',
                'dash.emptyStep3': '③ 搜索并评分',
                'dash.emptyStep3d': '用 computer use 找岗位，按 8 个维度分析匹配度',
                'dash.emptyStep4': '④ 确认后投递',
                'dash.emptyStep4d': '发送消息或投递前都要你明确确认',
                'dash.plan': '当前计划',
                'dash.choosePlan': '切换计划',
                'dash.unnamed': '未命名会话',
                'dash.demoPlan': '演示求职计划',
                'dash.openSession': '打开会话 →',
                'dash.confirmed': '需求已确认',
                'dash.unconfirmed': '需求待确认',
                'dash.noBrief': '尚未生成求职需求。在对话里让 JobPilot 梳理即可。',
                'dash.footnote': '数据来自本机 JobPilot 状态文件 · 匹配分是简历与 JD 的文本证据相似度，不是录用概率。',
                'dash.kpi.jobs': '岗位池',
                'dash.kpi.jobsHint': '已收录并评分',
                'dash.kpi.apply': '推荐投递',
                'dash.kpi.applyHint': '匹配度 ≥ 80',
                'dash.kpi.avg': '平均匹配分',
                'dash.kpi.avgHint': '全部已评分岗位',
                'dash.kpi.top': '最高匹配分',
                'dash.kpi.topHint': '当前最佳候选',
                'dash.kpi.confidence': '平均置信度',
                'dash.kpi.confidenceHint': 'JD 证据完整度',
                'dash.kpi.queries': '搜索覆盖',
                'dash.kpi.queriesHint': '已执行搜索词',
                'dash.section.brief': '求职需求',
                'dash.section.profile': '职业画像',
                'dash.section.weights': '评分权重',
                'dash.section.matches': '匹配岗位排行',
                'dash.section.distribution': '匹配度分布',
                'dash.section.pipeline': '求职漏斗',
                'dash.section.approvals': '发送确认',
                'dash.section.activity': '最近动态',
                'dash.label.roles': '目标方向',
                'dash.label.cities': '城市',
                'dash.label.salary': '薪资目标',
                'dash.label.workModes': '办公方式',
                'dash.label.company': '公司偏好',
                'dash.label.dealbreakers': '红线',
                'dash.label.exclusions': '排除',
                'dash.label.queries': '搜索词',
                'dash.label.questions': '待确认',
                'dash.label.assumptions': '当前假设',
                'dash.label.skills': '核心技能',
                'dash.label.matched': '命中技能',
                'dash.label.missing': '待补技能',
                'dash.label.reasons': '匹配亮点',
                'dash.label.gaps': '需要关注',
                'dash.label.confidence': '置信度',
                'dash.label.weightReasons': '为什么这样加权',
                'dash.val.noValue': '未填写',
                'dash.val.years': '{n} 年经验',
                'dash.val.salaryRange': '{min}K → {max}K / 月',
                'dash.val.noSkill': '未识别到技能',
                'dash.val.ge80': '已评分 {n} 个',
                'dash.mode.remote': '远程',
                'dash.mode.hybrid': '混合',
                'dash.mode.onsite': '现场',
                'dash.filter.all': '全部',
                'dash.filter.apply': '推荐',
                'dash.filter.consider': '考虑',
                'dash.filter.verify': '待核实',
                'dash.filter.skip': '不建议',
                'dash.searchPlaceholder': '搜索公司 / 岗位',
                'dash.match.showCount': '显示 {shown} / {total} 条',
                'dash.match.noMatch': '没有符合条件的岗位。试试换个筛选或搜索词。',
                'dash.match.detailsShow': '查看评分明细',
                'dash.match.detailsHide': '收起评分明细',
                'dash.match.reasonsEmpty': '暂无额外亮点说明',
                'dash.match.dimensionNote': '维度得分 × 权重 = 加权贡献',
                'dash.verdict.apply': '推荐投递',
                'dash.verdict.consider': '可考虑',
                'dash.verdict.verify': '待核实',
                'dash.verdict.skip': '不建议',
                'dash.grade.S': '强匹配',
                'dash.grade.A': '高匹配',
                'dash.grade.B': '可考虑',
                'dash.grade.C': '备选',
                'dash.grade.D': '不建议',
                'dash.dim.role': '岗位方向',
                'dash.dim.skills': '技能匹配',
                'dash.dim.experience': '工作经验',
                'dash.dim.education': '学历要求',
                'dash.dim.compensation': '薪资',
                'dash.dim.location': '地点与办公方式',
                'dash.dim.workLife': '工作强度',
                'dash.dim.company': '公司偏好',
                'dash.pipeline.waiting': '待沟通',
                'dash.pipeline.contacted': '已联系',
                'dash.pipeline.replied': '已回复',
                'dash.pipeline.applied': '已投递',
                'dash.pipeline.interview': '面试中',
                'dash.pipeline.offer': 'Offer',
                'dash.pipeline.closed': '已结束',
                'dash.status.new': '新发现',
                'dash.status.shortlisted': '已收藏',
                'dash.status.contacted': '已联系',
                'dash.status.replied': '已回复',
                'dash.status.resume_requested': '待发简历',
                'dash.status.resume_sent': '简历已发',
                'dash.status.applied': '已投递',
                'dash.status.interview_scheduled': '已约面',
                'dash.status.interviewed': '已面试',
                'dash.status.offer': 'Offer',
                'dash.status.rejected': '未通过',
                'dash.status.withdrawn': '已撤回',
                'dash.status.archived': '已归档',
                'dash.approval.pending': '待确认 {n}',
                'dash.approval.confirmed': '已确认 {n}',
                'dash.approval.sent': '已发送 {n}',
                'dash.approval.pendingTitle': '待你确认的发送',
                'dash.approval.open': '在会话中确认 →',
                'dash.approval.kind.greeting': '打招呼',
                'dash.approval.kind.application': '投递',
                'dash.approval.kind.resume_share': '发简历',
                'dash.approval.kind.follow_up': '跟进',
                'dash.approval.kind.other': '其他',
                'dash.stale': '更新失败：{message}，当前显示的是上次数据。',
                'dash.activity.empty': '暂无动态',
                'dash.action.profile': '填写职业档案',
                'dash.action.plan': '梳理求职需求',
                'dash.action.upload': '上传简历',
                'dash.action.confirmPlan': '确认需求',
                'dash.action.cancel': '取消',
                'dash.action.save': '保存',
                'dash.action.close': '关闭',
                'dash.action.startChat': '新建求职对话',
                'dash.action.run': '让 Agent 开始搜索',
                'dash.action.apply': '让 Agent 协助投递',
                'dash.notice.runSent': '已把任务发给会话 {id}，Agent 会开始搜索岗位。',
                'dash.notice.runDraft': '已新建会话并填入任务，按 Enter 发送即可。',
                'dash.notice.runFailed': '发送失败：{message}',
                'dash.notice.runNeedBrief': '先填写职业档案并梳理求职需求，再让 Agent 搜索。',
                'dash.notice.runNeedResume': '先上传简历，Agent 才能在投递时使用。',
                'dash.handoff.title': '把任务交给 Agent',
                'dash.handoff.hint': '会新建一个会话并把简历、需求、站点范围与安全边界一起发过去；Agent 用 computer use 在你看得见的浏览器里操作。',
                'dash.prefs.title': '检索与授权',
                'dash.prefs.platforms': '检索平台',
                'dash.prefs.all': '全网对照',
                'dash.prefs.selected': '只选这些',
                'dash.prefs.allHint': '同一批关键词在所有已适配平台各搜一遍，方便横向比较。',
                'dash.prefs.selectedHint': '只在勾选的平台检索，速度更快、结果更集中。',
                'dash.prefs.auto': '常设授权：匹配度高时自动沟通并投递',
                'dash.prefs.autoOn': '已开启',
                'dash.prefs.autoOff': '关闭（逐条确认）',
                'dash.prefs.autoHint': '开启后，达到阈值的岗位不再逐条问你，直接打招呼并尝试投递；分数不到的仍需你确认。可随时关闭。',
                'dash.prefs.threshold': '触发分数',
                'dash.prefs.maxPerRun': '单次最多',
                'dash.prefs.save': '保存设置',
                'dash.prefs.saved': '设置已保存。',
                'dash.prefs.noneSelected': '还没有选择平台，会按全网对照执行。',
                'dash.prefs.needResume': '没有简历时不会自动投递。',
                'dash.action.saving': '处理中…',
                'dash.notice.profileSaved': '职业档案已保存。',
                'dash.notice.planCreated': '求职需求已生成，确认后即可用于搜索与评分。',
                'dash.notice.planConfirmed': '已确认求职需求。',
                'dash.notice.error': '操作失败：{message}',
                'dash.notice.uploaded': '已上传简历 {name}：{chunks} 块，{dim} 维向量。',
                'dash.notice.deleted': '已移除简历。',
                'dash.section.resume': '简历中心',
                'dash.resume.emptyTitle': '上传简历，自动拆块并向量化',
                'dash.resume.emptyBody': '支持 PDF、DOCX、TXT、MD；只在本地解析，不会上传网络。上传后自动提取基本信息并用于职位匹配。',
                'dash.resume.upload': '选择简历文件',
                'dash.resume.replace': '更换简历',
                'dash.resume.remove': '移除简历',
                'dash.resume.summary': '{chunks} 个块 · {dim} 维向量 · {chars} 字',
                'dash.resume.basic': '基本信息',
                'dash.resume.skills': '识别到的技能',
                'dash.resume.chunks': '拆块与嵌入',
                'dash.resume.showAll': '展开全部 {n} 块',
                'dash.resume.showLess': '收起',
                'dash.resume.name': '姓名',
                'dash.resume.phone': '电话',
                'dash.resume.email': '邮箱',
                'dash.resume.city': '城市',
                'dash.resume.years': '经验',
                'dash.resume.education': '学历',
                'dash.resume.currentTitle': '方向',
                'dash.resume.vectorPreview': '向量前 4 维',
                'dash.resume.uploading': '正在解析并向量化…',
                'dash.resume.model': '嵌入模型',
                'dash.match.resumeLabel': '简历相关块',
                'dash.match.resumeSim': '相似度 {n}',
                'dash.match.resumeNone': '简历未命中明显相关块',
                'dash.form.profile.title': '填写职业档案',
                'dash.form.profile.hint': '只填你确认过的信息。保存后可用于需求生成、搜索词权重与 JD 匹配。',
                'dash.form.plan.title': '用一句话描述你的求职想法',
                'dash.form.plan.hint': '原样写你的想法，例如：想在上海找个前端工作，钱多一点，不想加班，最好是大厂。JobPilot 会把它变成详细需求。',
                'dash.form.plan.placeholder': '例如：想在上海找个前端工作，钱多一点，不想加班，最好是大厂',
                'dash.form.rawDescription': '职业描述',
                'dash.form.desiredRoles': '目标岗位（顿号分隔）',
                'dash.form.currentTitle': '当前/最近岗位',
                'dash.form.yearsExperience': '工作年限',
                'dash.form.education': '最高学历',
                'dash.form.skills': '核心技能（顿号分隔）',
                'dash.form.cities': '期望城市（顿号分隔）',
                'dash.form.minSalary': '最低月薪 K',
                'dash.form.targetSalary': '目标月薪 K',
                'dash.form.dealbreakers': '红线（顿号分隔）',
                'dash.myPlan': '我的简历求职',
                'dash.demoFoot': '演示数据 · 仅供参考',
            };
            const DASH_EN = {
                'nav.title': 'JobPilot job assistant',
                'dash.eyebrow': 'Career command center',
                'dash.title': 'JobPilot job assistant',
                'dash.subtitle': 'Turn a vague job idea into evidence-backed choices.',
                'dash.refresh': 'Refresh data',
                'dash.refreshing': 'Refreshing…',
                'dash.updated': 'Updated {time}',
                'dash.demo': 'Demo data',
                'dash.demoNote': 'Demo data is fictional and only for previewing the dashboard.',
                'dash.demoExit': 'Exit demo',
                'dash.loading': 'Loading job-search data…',
                'dash.loadError': 'Could not load the dashboard: {message}',
                'dash.retry': 'Try again',
                'dash.emptyTitle': 'No job-search plan yet',
                'dash.emptyBody': 'Tell JobPilot your career profile and idea in a conversation. It will shape the request, search jobs, read JDs and score the match.',
                'dash.emptyDemo': 'View demo data',
                'dash.emptyStep1': '① Build a career profile',
                'dash.emptyStep1d': 'Experience, skills, cities, pay and red lines',
                'dash.emptyStep2': '② Shape the brief',
                'dash.emptyStep2d': 'Turn one sentence into role families, queries and weights',
                'dash.emptyStep3': '③ Search and score',
                'dash.emptyStep3d': 'Use computer use to find jobs and score 8 dimensions',
                'dash.emptyStep4': '④ Confirm and apply',
                'dash.emptyStep4d': 'Every message or application needs your explicit confirmation',
                'dash.plan': 'Current plan',
                'dash.choosePlan': 'Switch plan',
                'dash.unnamed': 'Untitled session',
                'dash.demoPlan': 'Demo job-search plan',
                'dash.openSession': 'Open session →',
                'dash.confirmed': 'Brief confirmed',
                'dash.unconfirmed': 'Brief needs confirmation',
                'dash.noBrief': 'No job-search brief yet. Ask JobPilot in a conversation to shape one.',
                'dash.footnote': 'Data comes from the local JobPilot state file · The match score measures evidence similarity, not hiring probability.',
                'dash.kpi.jobs': 'Job pool',
                'dash.kpi.jobsHint': 'collected and scored',
                'dash.kpi.apply': 'Recommended',
                'dash.kpi.applyHint': 'match score ≥ 80',
                'dash.kpi.avg': 'Average score',
                'dash.kpi.avgHint': 'all scored jobs',
                'dash.kpi.top': 'Top score',
                'dash.kpi.topHint': 'best candidate now',
                'dash.kpi.confidence': 'Avg confidence',
                'dash.kpi.confidenceHint': 'JD evidence coverage',
                'dash.kpi.queries': 'Search coverage',
                'dash.kpi.queriesHint': 'queries executed',
                'dash.section.brief': 'Job-search brief',
                'dash.section.profile': 'Career profile',
                'dash.section.weights': 'Scoring weights',
                'dash.section.matches': 'Ranked matches',
                'dash.section.distribution': 'Match distribution',
                'dash.section.pipeline': 'Application funnel',
                'dash.section.approvals': 'Send approvals',
                'dash.section.activity': 'Recent activity',
                'dash.label.roles': 'Target roles',
                'dash.label.cities': 'Cities',
                'dash.label.salary': 'Salary target',
                'dash.label.workModes': 'Work mode',
                'dash.label.company': 'Company preferences',
                'dash.label.dealbreakers': 'Red lines',
                'dash.label.exclusions': 'Excluded',
                'dash.label.queries': 'Search queries',
                'dash.label.questions': 'To confirm',
                'dash.label.assumptions': 'Working assumptions',
                'dash.label.skills': 'Core skills',
                'dash.label.matched': 'Matched skills',
                'dash.label.missing': 'Missing skills',
                'dash.label.reasons': 'Highlights',
                'dash.label.gaps': 'Watch-outs',
                'dash.label.confidence': 'Confidence',
                'dash.label.weightReasons': 'Why these weights',
                'dash.val.noValue': 'Not set',
                'dash.val.years': '{n} yrs experience',
                'dash.val.salaryRange': '{min}K → {max}K / mo',
                'dash.val.noSkill': 'No skill recognised',
                'dash.val.ge80': '{n} scored',
                'dash.mode.remote': 'Remote',
                'dash.mode.hybrid': 'Hybrid',
                'dash.mode.onsite': 'Onsite',
                'dash.filter.all': 'All',
                'dash.filter.apply': 'Recommended',
                'dash.filter.consider': 'Consider',
                'dash.filter.verify': 'Verify',
                'dash.filter.skip': 'Skip',
                'dash.searchPlaceholder': 'Search company / role',
                'dash.match.showCount': 'Showing {shown} / {total}',
                'dash.match.noMatch': 'No jobs match this filter or search.',
                'dash.match.detailsShow': 'Show score details',
                'dash.match.detailsHide': 'Hide score details',
                'dash.match.reasonsEmpty': 'No extra highlight notes',
                'dash.match.dimensionNote': 'Dimension score × weight = weighted contribution',
                'dash.verdict.apply': 'Recommended',
                'dash.verdict.consider': 'Consider',
                'dash.verdict.verify': 'Verify first',
                'dash.verdict.skip': 'Skip',
                'dash.grade.S': 'Strong',
                'dash.grade.A': 'High',
                'dash.grade.B': 'Fair',
                'dash.grade.C': 'Backup',
                'dash.grade.D': 'Low',
                'dash.dim.role': 'Role direction',
                'dash.dim.skills': 'Skills match',
                'dash.dim.experience': 'Experience',
                'dash.dim.education': 'Education',
                'dash.dim.compensation': 'Compensation',
                'dash.dim.location': 'Location & work mode',
                'dash.dim.workLife': 'Work intensity',
                'dash.dim.company': 'Company preference',
                'dash.pipeline.waiting': 'To contact',
                'dash.pipeline.contacted': 'Contacted',
                'dash.pipeline.replied': 'Replied',
                'dash.pipeline.applied': 'Applied',
                'dash.pipeline.interview': 'Interviewing',
                'dash.pipeline.offer': 'Offer',
                'dash.pipeline.closed': 'Closed',
                'dash.status.new': 'New',
                'dash.status.shortlisted': 'Shortlisted',
                'dash.status.contacted': 'Contacted',
                'dash.status.replied': 'Replied',
                'dash.status.resume_requested': 'Resume requested',
                'dash.status.resume_sent': 'Resume sent',
                'dash.status.applied': 'Applied',
                'dash.status.interview_scheduled': 'Interview scheduled',
                'dash.status.interviewed': 'Interviewed',
                'dash.status.offer': 'Offer',
                'dash.status.rejected': 'Rejected',
                'dash.status.withdrawn': 'Withdrawn',
                'dash.status.archived': 'Archived',
                'dash.approval.pending': '{n} pending',
                'dash.approval.confirmed': '{n} confirmed',
                'dash.approval.sent': '{n} sent',
                'dash.approval.pendingTitle': 'Waiting for your confirmation',
                'dash.approval.open': 'Confirm in session →',
                'dash.approval.kind.greeting': 'Greeting',
                'dash.approval.kind.application': 'Application',
                'dash.approval.kind.resume_share': 'Resume share',
                'dash.approval.kind.follow_up': 'Follow-up',
                'dash.approval.kind.other': 'Other',
                'dash.stale': 'Refresh failed: {message}. Showing the last successful data.',
                'dash.activity.empty': 'No activity yet',
                'dash.action.profile': 'Edit career profile',
                'dash.action.plan': 'Shape a job-search brief',
                'dash.action.upload': 'Upload resume',
                'dash.action.confirmPlan': 'Confirm brief',
                'dash.action.cancel': 'Cancel',
                'dash.action.save': 'Save',
                'dash.action.close': 'Close',
                'dash.action.startChat': 'New job-search chat',
                'dash.action.run': 'Let the agent start searching',
                'dash.action.apply': 'Let the agent help apply',
                'dash.notice.runSent': 'Task sent to session {id}; the agent will start searching.',
                'dash.notice.runDraft': 'Created a new session with the task filled in — press Enter to send.',
                'dash.notice.runFailed': 'Send failed: {message}',
                'dash.notice.runNeedBrief': 'Fill in the profile and shape a brief first.',
                'dash.notice.runNeedResume': 'Upload a resume first so the agent can attach it when applying.',
                'dash.handoff.title': 'Hand this task to the agent',
                'dash.handoff.hint': 'Creates a session and sends the resume, brief, site scope and safety limits along with it; the agent uses computer use in the browser you can see.',
                'dash.prefs.title': 'Search & authorization',
                'dash.prefs.platforms': 'Platforms',
                'dash.prefs.all': 'All sites',
                'dash.prefs.selected': 'Selected only',
                'dash.prefs.allHint': 'Runs the same queries on every adapted site so results can be compared side by side.',
                'dash.prefs.selectedHint': 'Searches only the ticked platforms — faster and more focused.',
                'dash.prefs.auto': 'Standing authorization: auto-contact and apply when the match is strong',
                'dash.prefs.autoOn': 'Enabled',
                'dash.prefs.autoOff': 'Off (ask each time)',
                'dash.prefs.autoHint': 'When on, jobs at or above the threshold are greeted and applied without a per-job ask; lower scores still require your confirmation. Can be turned off at any time.',
                'dash.prefs.threshold': 'Threshold',
                'dash.prefs.maxPerRun': 'Max per run',
                'dash.prefs.save': 'Save settings',
                'dash.prefs.saved': 'Settings saved.',
                'dash.prefs.noneSelected': 'No platform selected; all sites will be searched.',
                'dash.prefs.needResume': 'Nothing is applied automatically without a resume.',
                'dash.action.saving': 'Working…',
                'dash.notice.profileSaved': 'Career profile saved.',
                'dash.notice.planCreated': 'Job-search brief created. Confirm it to use for search and scoring.',
                'dash.notice.planConfirmed': 'Job-search brief confirmed.',
                'dash.notice.error': 'Action failed: {message}',
                'dash.notice.uploaded': 'Uploaded {name}: {chunks} chunks, {dim}-dim vectors.',
                'dash.notice.deleted': 'Resume removed.',
                'dash.section.resume': 'Resume center',
                'dash.resume.emptyTitle': 'Upload a resume — chunked and embedded locally',
                'dash.resume.emptyBody': 'Supports PDF, DOCX, TXT and MD. Parsed locally, never uploaded. Basic info is extracted automatically for matching.',
                'dash.resume.upload': 'Choose resume file',
                'dash.resume.replace': 'Replace resume',
                'dash.resume.remove': 'Remove resume',
                'dash.resume.summary': '{chunks} chunks · {dim}-dim vectors · {chars} chars',
                'dash.resume.basic': 'Basic info',
                'dash.resume.skills': 'Recognised skills',
                'dash.resume.chunks': 'Chunks & embeddings',
                'dash.resume.showAll': 'Show all {n} chunks',
                'dash.resume.showLess': 'Show less',
                'dash.resume.name': 'Name',
                'dash.resume.phone': 'Phone',
                'dash.resume.email': 'Email',
                'dash.resume.city': 'City',
                'dash.resume.years': 'Experience',
                'dash.resume.education': 'Education',
                'dash.resume.currentTitle': 'Direction',
                'dash.resume.vectorPreview': 'first 4 vector dims',
                'dash.resume.uploading': 'Parsing and embedding…',
                'dash.resume.model': 'Embedding model',
                'dash.match.resumeLabel': 'Resume evidence',
                'dash.match.resumeSim': 'similarity {n}',
                'dash.match.resumeNone': 'No strongly related resume chunk',
                'dash.form.profile.title': 'Edit career profile',
                'dash.form.profile.hint': 'Only enter facts you know. The profile feeds brief generation, search weights and JD matching.',
                'dash.form.plan.title': 'Describe your job-search idea in one sentence',
                'dash.form.plan.hint': 'Use your own words, e.g. “前端在上海，钱多一点，不想加班，最好是大厂”. JobPilot turns it into a detailed brief.',
                'dash.form.plan.placeholder': 'e.g. Frontend in Shanghai, more pay, no overtime, big company preferred',
                'dash.form.rawDescription': 'Career description',
                'dash.form.desiredRoles': 'Target roles (comma separated)',
                'dash.form.currentTitle': 'Current / latest role',
                'dash.form.yearsExperience': 'Years of experience',
                'dash.form.education': 'Highest education',
                'dash.form.skills': 'Core skills (comma separated)',
                'dash.form.cities': 'Preferred cities (comma separated)',
                'dash.form.minSalary': 'Minimum monthly salary K',
                'dash.form.targetSalary': 'Target monthly salary K',
                'dash.form.dealbreakers': 'Red lines (comma separated)',
                'dash.myPlan': 'My resume job search',
                'dash.demoFoot': 'Demo data · for preview only',
            };
            Object.assign(DICT.zh, DASH_ZH);
            Object.assign(DICT.en, DASH_EN);
            const CSS = [
                '.dsh-jobpilot-root{position:relative;display:inline-flex;flex-direction:column;align-items:center;gap:6px;max-width:100%;min-width:0;font-size:calc(var(--dsh-content-font-size-secondary,13px) - 1px);line-height:calc(20px + var(--dsh-content-font-delta-secondary,0px));color:var(--dsw-alias-label-secondary)}',
                '.dsh-jobpilot-trigger{display:inline-flex;align-items:center;gap:6px;box-sizing:border-box;min-height:22px;padding:0 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font:inherit;line-height:inherit;white-space:nowrap;cursor:pointer}',
                '.dsh-jobpilot-trigger:hover,.dsh-jobpilot-trigger[aria-expanded="true"]{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-primary)}',
                '.dsh-jobpilot-trigger svg{width:14px;height:14px;flex:none;color:var(--dsw-alias-brand-primary)}',
                '.dsh-jobpilot-panel{position:absolute;left:50%;bottom:calc(100% + 6px);z-index:30;box-sizing:border-box;width:min(540px,calc(100vw - 48px));padding:14px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-panel);background:var(--dsw-alias-bg-layer-1);box-shadow:var(--dsw-elevation-soft);text-align:left;color:var(--dsw-alias-label-primary);transform:translateX(-50%)}',
                '.dsh-jobpilot-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}',
                '.dsh-jobpilot-title{margin:0;font-size:calc(var(--dsh-content-font-size-secondary,13px) + 2px);font-weight:600;line-height:22px}',
                '.dsh-jobpilot-intro{margin:6px 0 10px;color:var(--dsw-alias-label-secondary);font-size:var(--dsh-content-font-size-secondary,13px);line-height:20px}',
                '.dsh-jobpilot-close{border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;line-height:20px;padding:0 7px;cursor:pointer}',
                '.dsh-jobpilot-close:hover{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-primary)}',
                '.dsh-jobpilot-actions{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}',
                '.dsh-jobpilot-action{display:block;text-align:left;padding:9px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;cursor:pointer}',
                '.dsh-jobpilot-action:hover,.dsh-jobpilot-action:focus-visible{border-color:var(--dsw-alias-brand-primary)}',
                '.dsh-jobpilot-action-title{display:block;font-weight:600;font-size:12px;line-height:18px}',
                '.dsh-jobpilot-action-desc{display:block;margin-top:2px;font-size:12px;line-height:16px;color:var(--dsw-alias-label-secondary)}',
                '.dsh-jobpilot-foot{margin-top:9px;color:var(--dsw-alias-label-secondary);font-size:calc(var(--dsh-content-font-size-secondary,13px) - 1px);line-height:18px}',
                '.dsh-jobpilot-notice{margin-top:4px;color:var(--dsw-alias-label-secondary);font-size:calc(var(--dsh-content-font-size-secondary,13px) - 1px);line-height:18px}',
                '@media (max-width:640px){.dsh-jobpilot-actions{grid-template-columns:1fr}}',
            ].join('\n');
            const DASH_CSS = [
                '.dsh-jp-dash{box-sizing:border-box;height:100%;overflow:auto;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:calc(var(--dsh-content-font-size-secondary,13px) + 1px);line-height:1.5}',
                '.dsh-jp-dash *{box-sizing:border-box}',
                '.dsh-jp-dash-inner{max-width:1320px;margin:0 auto;padding:26px 32px 60px}',
                '.dsh-jp-hero{position:relative;display:flex;justify-content:space-between;align-items:flex-start;gap:24px;padding:24px 28px 22px;margin-bottom:14px;border:1px solid var(--dsw-alias-border-l1);border-radius:18px;background:linear-gradient(118deg,var(--dsw-alias-bg-layer-1) 20%,color-mix(in srgb,var(--dsw-alias-brand-primary) 17%,var(--dsw-alias-bg-layer-1)) 100%);overflow:hidden}',
                '.dsh-jp-eyebrow{display:flex;align-items:center;gap:8px;color:var(--dsw-alias-label-secondary);font-size:11px;font-weight:650;letter-spacing:.09em;text-transform:uppercase}',
                '.dsh-jp-eyebrow-dot{width:7px;height:7px;border-radius:999px;background:var(--dsw-alias-brand-primary)}',
                '.dsh-jp-h1{margin:5px 0 3px;font-size:30px;line-height:1.25;font-weight:650;letter-spacing:-.01em}',
                '.dsh-jp-sub{margin:0;max-width:660px;color:var(--dsw-alias-label-secondary);font-size:14px}',
                '.dsh-jp-top-actions{display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:8px;flex:0 0 auto;padding-top:4px}',
                '.dsh-jp-updated{font-size:12px;color:var(--dsw-alias-label-secondary);white-space:nowrap}',
                '.dsh-jp-btn{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:1.4;padding:5px 10px;cursor:pointer}',
                '.dsh-jp-btn:hover{border-color:var(--dsw-alias-brand-primary)}',
                '.dsh-jp-btn:disabled{opacity:.65;cursor:default}',
                '.dsh-jp-demo-badge{display:inline-flex;align-items:center;gap:5px;border:1px solid var(--dsw-alias-state-warn-primary);border-radius:999px;padding:2px 10px;color:var(--dsw-alias-state-warn-primary);font-size:12px;font-weight:600;white-space:nowrap}',
                '.dsh-jp-demo-note{margin:0 0 12px;color:var(--dsw-alias-state-warn-primary);font-size:12px}',
                '.dsh-jp-planbar{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;margin:0 2px 14px;color:var(--dsw-alias-label-secondary);font-size:12px}',
                '.dsh-jp-plan-title{color:var(--dsw-alias-label-primary);font-size:13px;font-weight:600}',
                '.dsh-jp-plan-summary{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:560px}',
                '.dsh-jp-plan-switch{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:0 2px 14px;font-size:12px;color:var(--dsw-alias-label-secondary)}',
                '.dsh-jp-planbtn{border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:1.4;padding:3px 10px;cursor:pointer;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
                '.dsh-jp-planbtn:hover,.dsh-jp-planbtn[aria-pressed="true"]{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-primary)}',
                '.dsh-jp-linkbtn{border:0;background:transparent;color:var(--dsw-alias-brand-primary);font:inherit;font-size:12px;padding:0;cursor:pointer}',
                '.dsh-jp-kpis{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:12px;margin-bottom:16px}',
                '.dsh-jp-kpi{padding:15px 17px 14px;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-alias-bg-layer-1);min-width:0}',
                '.dsh-jp-kpi-label{display:flex;align-items:center;gap:6px;color:var(--dsw-alias-label-secondary);font-size:12px;font-weight:600}',
                '.dsh-jp-kpi-dot{width:6px;height:6px;border-radius:999px;flex:none;background:var(--dsw-alias-brand-primary)}',
                '.dsh-jp-kpi[data-tone="success"] .dsh-jp-kpi-dot{background:var(--dsw-alias-state-success-primary)}',
                '.dsh-jp-kpi[data-tone="warn"] .dsh-jp-kpi-dot{background:var(--dsw-alias-state-warn-primary)}',
                '.dsh-jp-kpi[data-tone="idle"] .dsh-jp-kpi-dot{background:var(--dsw-alias-state-idle-primary)}',
                '.dsh-jp-kpi-value{margin:3px 0 0;font-size:28px;line-height:1.15;font-weight:650;letter-spacing:-.02em;font-variant-numeric:tabular-nums}',
                '.dsh-jp-kpi-hint{margin-top:1px;color:var(--dsw-alias-label-secondary);font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
                '.dsh-jp-grid{display:grid;grid-template-columns:minmax(0,1.55fr) minmax(300px,.85fr);gap:16px;align-items:start}',
                '.dsh-jp-three{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;align-items:start;margin-top:16px}',
                '.dsh-jp-col{display:flex;flex-direction:column;gap:16px;min-width:0}',
                '.dsh-jp-card{min-width:0;padding:19px 21px;border:1px solid var(--dsw-alias-border-l1);border-radius:16px;background:var(--dsw-alias-bg-layer-1)}',
                '.dsh-jp-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:9px}',
                '.dsh-jp-card-title{display:flex;align-items:center;gap:8px;margin:0;font-size:15px;line-height:1.4;font-weight:650}',
                '.dsh-jp-card-index{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:6px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-secondary);font-size:11px;font-weight:650;flex:none}',
                '.dsh-jp-card-sub{color:var(--dsw-alias-label-secondary);font-size:12px;white-space:nowrap}',
                '.dsh-jp-status-badge{display:inline-flex;align-items:center;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;padding:2px 9px;font-size:11px;line-height:1.45;color:var(--dsw-alias-label-secondary);white-space:nowrap}',
                '.dsh-jp-status-badge[data-tone="success"]{color:var(--dsw-alias-state-success-primary);border-color:var(--dsw-alias-state-success-primary)}',
                '.dsh-jp-status-badge[data-tone="accent"]{color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 55%,var(--dsw-alias-brand-primary));border-color:currentColor}',
                '.dsh-jp-status-badge[data-tone="warn"]{color:var(--dsw-alias-state-warn-primary);border-color:var(--dsw-alias-state-warn-primary)}',
                '.dsh-jp-goal{margin:1px 0 9px;font-size:17px;line-height:1.55;font-weight:600;letter-spacing:-.01em}',
                '.dsh-jp-field{margin-top:9px}',
                '.dsh-jp-briefcard .dsh-jp-field{display:inline-block;width:calc(50% - 14px);margin-right:14px;vertical-align:top}',
                '.dsh-jp-inline-label{display:block;margin:0 0 4px;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.4;font-weight:650;letter-spacing:.02em}',
                '.dsh-jp-chips{display:flex;flex-wrap:wrap;align-items:center;gap:5px}',
                '.dsh-jp-chip{display:inline-flex;align-items:center;gap:4px;max-width:100%;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;padding:1px 8px;white-space:nowrap}',
                '.dsh-jp-chip[data-tone="brand"]{color:var(--dsw-alias-brand-primary);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 45%,var(--dsw-alias-border-l1))}',
                '.dsh-jp-chip[data-tone="success"]{color:var(--dsw-alias-state-success-primary)}',
                '.dsh-jp-chip[data-tone="warn"]{color:var(--dsw-alias-state-warn-primary)}',
                '.dsh-jp-chip[data-tone="danger"]{color:var(--dsw-alias-state-error-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 42%,var(--dsw-alias-border-l1))}',
                '.dsh-jp-chip b{font-weight:650;color:var(--dsw-alias-label-primary)}',
                '.dsh-jp-chip[data-tone="brand"] b,.dsh-jp-chip[data-tone="success"] b,.dsh-jp-chip[data-tone="warn"] b,.dsh-jp-chip[data-tone="danger"] b{color:inherit}',
                '.dsh-jp-note{border-left:2px solid var(--dsw-alias-border-l2);padding:1px 0 1px 10px;margin-top:10px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.55}',
                '.dsh-jp-note-list{margin:3px 0 0;padding:0 0 0 16px}',
                '.dsh-jp-note-list li{margin:1px 0}',
                '.dsh-jp-quote{margin:10px 0 0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.55}',
                '.dsh-jp-divider{height:1px;margin:14px 0 11px;background:var(--dsw-alias-border-l1)}',
                '.dsh-jp-profile-line{display:flex;flex-wrap:wrap;align-items:center;gap:7px;color:var(--dsw-alias-label-secondary);font-size:12px}',
                '.dsh-jp-weight-row{margin-top:10px}',
                '.dsh-jp-weight-row:first-of-type{margin-top:2px}',
                '.dsh-jp-weight-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin-bottom:3px;font-size:12px}',
                '.dsh-jp-weight-head b{font-size:12px;font-weight:650;color:var(--dsw-alias-label-primary);font-variant-numeric:tabular-nums}',
                '.dsh-jp-bar{height:6px;border-radius:999px;background:var(--dsw-alias-bg-base);overflow:hidden}',
                '.dsh-jp-bar>i{display:block;height:100%;border-radius:inherit;background:var(--dsw-alias-brand-primary)}',
                '.dsh-jp-weight-note{margin-top:10px;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.55}',
                '.dsh-jp-stack{display:flex;height:12px;gap:2px;border-radius:999px;overflow:hidden;background:var(--dsw-alias-bg-base)}',
                '.dsh-jp-stack span{display:block;min-width:3px;height:100%}',
                '.dsh-jp-legend{display:grid;grid-template-columns:26px 1fr 34px;align-items:center;column-gap:8px;margin-top:7px;font-size:12px;line-height:1.4}',
                '.dsh-jp-grade{font-size:13px;font-weight:700}',
                '.dsh-jp-legend-count{text-align:right;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}',
                '.dsh-jp-pipeline-row{display:grid;grid-template-columns:64px minmax(0,1fr) 26px;align-items:center;gap:8px;margin-top:8px;font-size:12px}',
                '.dsh-jp-pipeline-name{color:var(--dsw-alias-label-secondary);white-space:nowrap}',
                '.dsh-jp-pipeline-count{text-align:right;font-variant-numeric:tabular-nums;font-weight:650}',
                '.dsh-jp-approv{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}',
                '.dsh-jp-pending{margin-top:10px;border-top:1px solid var(--dsw-alias-border-l1);padding-top:9px}',
                '.dsh-jp-approv-item{display:block;width:100%;text-align:left;margin-top:6px;padding:8px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:1.5;cursor:pointer}',
                '.dsh-jp-approv-item:hover{border-color:var(--dsw-alias-brand-primary)}',
                '.dsh-jp-approv-title{display:block;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
                '.dsh-jp-approv-text{display:block;margin-top:2px;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.5}',
                '.dsh-jp-approv-link{display:block;margin-top:3px;color:var(--dsw-alias-brand-primary);font-size:11px}',
                '.dsh-jp-stale{margin:0 0 12px;padding:7px 10px;border:1px solid var(--dsw-alias-state-warn-primary);border-radius:8px;color:var(--dsw-alias-state-warn-primary);font-size:12px;line-height:1.5}',
                '.dsh-jp-event{display:grid;grid-template-columns:38px minmax(0,1fr);gap:7px;padding:6px 0;border-top:1px solid var(--dsw-alias-border-l1);font-size:12px;line-height:1.45}',
                '.dsh-jp-event:first-child{border-top:0;padding-top:0}',
                '.dsh-jp-event-time{color:var(--dsw-alias-label-secondary);font-size:11px;font-variant-numeric:tabular-nums}',
                '.dsh-jp-event-summary{color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}',
                '.dsh-jp-toolbar{display:flex;align-items:center;gap:7px;flex-wrap:wrap;margin-bottom:6px}',
                '.dsh-jp-search{flex:1 1 160px;min-width:120px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:1.5;padding:5px 9px;outline:none}',
                '.dsh-jp-search:focus{border-color:var(--dsw-alias-brand-primary)}',
                '.dsh-jp-search::placeholder{color:var(--dsw-alias-label-secondary)}',
                '.dsh-jp-filter{border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:1.4;padding:2px 9px;cursor:pointer}',
                '.dsh-jp-filter:hover,.dsh-jp-filter[aria-pressed="true"]{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-primary)}',
                '.dsh-jp-filter[aria-pressed="true"]{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 15%,transparent);font-weight:600}',
                '.dsh-jp-match{margin-top:8px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-base);overflow:hidden}',
                '.dsh-jp-match[data-open="true"]{border-color:var(--dsw-alias-brand-primary)}',
                '.dsh-jp-match-head{display:flex;align-items:flex-start;gap:10px;width:100%;border:0;background:transparent;color:inherit;text-align:left;font:inherit;padding:12px 13px 10px;cursor:pointer}',
                '.dsh-jp-match-head:hover{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 7%,transparent)}',
                '.dsh-jp-match-head:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}',
                '.dsh-jp-rank{display:flex;align-items:center;justify-content:center;flex:none;width:27px;height:27px;border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font-size:11px;font-weight:650}',
                '.dsh-jp-match-core{flex:1;min-width:0}',
                '.dsh-jp-match-title{display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:14px;line-height:1.45;font-weight:600}',
                '.dsh-jp-company{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.4;margin-top:1px}',
                '.dsh-jp-meta{display:flex;flex-wrap:wrap;gap:3px 11px;margin-top:3px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.45}',
                '.dsh-jp-scorebox{flex:none;min-width:62px;text-align:right;padding-top:1px}',
                '.dsh-jp-score{font-size:23px;line-height:1.05;font-weight:700;letter-spacing:-.02em;font-variant-numeric:tabular-nums}',
                '.dsh-jp-match-toggle{display:block;margin-top:2px;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.4}',
                '.dsh-jp-gradebadge{display:inline-block;margin-left:3px;border:1px solid currentColor;border-radius:5px;padding:0 3px;font-size:10px;line-height:16px;font-weight:700;vertical-align:2px}',
                '.dsh-jp-chev{display:inline-block;margin-left:4px;color:var(--dsw-alias-label-secondary);font-size:11px;transition:transform .15s ease}',
                '.dsh-jp-match[data-open="true"] .dsh-jp-chev{transform:rotate(180deg)}',
                '.dsh-jp-quick{display:flex;flex-wrap:wrap;gap:5px 8px;padding:0 13px 10px 50px;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.45}',
                '.dsh-jp-quick b{font-weight:600;color:var(--dsw-alias-label-secondary)}',
                '.dsh-jp-detail{border-top:1px solid var(--dsw-alias-border-l1);padding:12px 13px 14px 50px}',
                '.dsh-jp-dim-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:18px;row-gap:10px}',
                '.dsh-jp-dim-head{display:flex;justify-content:space-between;gap:8px;font-size:12px;line-height:1.4;margin-bottom:3px}',
                '.dsh-jp-dim-head span{color:var(--dsw-alias-label-secondary)}',
                '.dsh-jp-dim-head b{font-weight:650;font-variant-numeric:tabular-nums}',
                '.dsh-jp-dim-head small{color:var(--dsw-alias-label-secondary);font-size:11px;font-weight:400}',
                '.dsh-jp-dim-reason{margin-top:2px;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.45}',
                '.dsh-jp-detail-note{margin:10px 0 0;color:var(--dsw-alias-label-secondary);font-size:11px}',
                '.dsh-jp-empty{padding:44px 32px 42px;border:1px solid var(--dsw-alias-border-l1);border-radius:18px;background:var(--dsw-alias-bg-layer-1);text-align:center}',
                '.dsh-jp-empty-icon{display:inline-flex;align-items:center;justify-content:center;width:52px;height:52px;border-radius:15px;background:color-mix(in srgb,var(--dsw-alias-brand-primary) 16%,transparent);color:var(--dsw-alias-brand-primary);margin-bottom:12px}',
                '.dsh-jp-empty-title{margin:0 0 5px;font-size:22px;font-weight:650}',
                '.dsh-jp-empty-body{max-width:620px;margin:0 auto 20px;color:var(--dsw-alias-label-secondary);font-size:14px}',
                '.dsh-jp-steps{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;max-width:920px;margin:0 auto 22px;text-align:left}',
                '.dsh-jp-step{padding:12px 13px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-base)}',
                '.dsh-jp-step b{display:block;font-size:12px;line-height:1.5;font-weight:650}',
                '.dsh-jp-step span{display:block;margin-top:2px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.5}',
                '.dsh-jp-primary{border:1px solid var(--dsw-alias-brand-primary);border-radius:9px;background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base);font:inherit;font-size:13px;font-weight:600;line-height:1.5;padding:7px 18px;cursor:pointer}',
                '.dsh-jp-primary:hover{filter:brightness(1.08)}',
                '.dsh-jp-state{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;min-height:50vh;color:var(--dsw-alias-label-secondary);font-size:14px;text-align:center}',
                '.dsh-jp-state button{border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;padding:5px 12px;cursor:pointer}',
                '.dsh-jp-footnote{margin-top:18px;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.5}',
                '.dsh-jp-actionbar{display:flex;flex-wrap:wrap;gap:8px;margin:0 2px 14px}',
                '.dsh-jp-actionbtn{border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:1.5;padding:5px 12px;cursor:pointer}',
                '.dsh-jp-actionbtn:hover{border-color:var(--dsw-alias-brand-primary)}',
                '.dsh-jp-actionbtn:disabled{opacity:.55;cursor:default}',
                '.dsh-jp-actionbtn[data-primary="true"]{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary);font-weight:600}',
                '.dsh-jp-toast{margin:0 0 12px;padding:7px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;color:var(--dsw-alias-label-primary);font-size:12px;line-height:1.5;background:var(--dsw-alias-bg-layer-1)}',
                '.dsh-jp-toast[data-error="true"]{border-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary)}',
                '.dsh-jp-resume{margin-bottom:16px}',
                '.dsh-jp-resume-empty{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;padding:7px 0 3px}',
                '.dsh-jp-resume-title{font-size:15px;font-weight:650;margin-bottom:3px}',
                '.dsh-jp-resume-copy{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.55;max-width:720px}',
                '.dsh-jp-resume-file{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 12px}',
                '.dsh-jp-resume-file b{font-size:13px}',
                '.dsh-jp-resume-meta{color:var(--dsw-alias-label-secondary);font-size:12px}',
                '.dsh-jp-resume-actions{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:8px}',
                '.dsh-jp-resume-basic{display:flex;flex-wrap:wrap;gap:5px;margin-top:9px}',
                '.dsh-jp-resume-chunk{margin-top:8px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-base);padding:8px 10px}',
                '.dsh-jp-resume-chunk-head{display:flex;flex-wrap:wrap;align-items:center;gap:5px 8px;font-size:12px}',
                '.dsh-jp-resume-chunk-no{color:var(--dsw-alias-brand-primary);font-weight:650}',
                '.dsh-jp-resume-chunk-meta{margin-left:auto;color:var(--dsw-alias-label-secondary);font-size:11px}',
                '.dsh-jp-resume-chunk-text{margin-top:3px;color:var(--dsw-alias-label-primary);font-size:12px;line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere}',
                '.dsh-jp-resume-vector{color:var(--dsw-alias-label-secondary);font-size:10px;line-height:1.5}',
                '.dsh-jp-form{margin-bottom:16px;border-color:var(--dsw-alias-brand-primary)}',
                '.dsh-jp-formgrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px 14px}',
                '.dsh-jp-formfield{display:flex;flex-direction:column;gap:3px;min-width:0}',
                '.dsh-jp-formfield[data-wide="true"]{grid-column:1/-1}',
                '.dsh-jp-formlabel{color:var(--dsw-alias-label-secondary);font-size:11px;font-weight:600}',
                '.dsh-jp-input{box-sizing:border-box;width:100%;border:1px solid var(--dsw-alias-border-l1);border-radius:7px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:1.5;padding:6px 8px;outline:none}',
                '.dsh-jp-input:focus{border-color:var(--dsw-alias-brand-primary)}',
                'textarea.dsh-jp-input{min-height:64px;resize:vertical}',
                '.dsh-jp-formactions{display:flex;justify-content:flex-end;gap:8px;margin-top:12px}',
                '@media (max-width:1100px){.dsh-jp-kpis{grid-template-columns:repeat(3,minmax(0,1fr))}.dsh-jp-grid{grid-template-columns:1fr}.dsh-jp-three{grid-template-columns:1fr}.dsh-jp-steps{grid-template-columns:repeat(2,minmax(0,1fr))}}',
                '@media (max-width:680px){.dsh-jp-dash-inner{padding:18px 16px 40px}.dsh-jp-hero{flex-direction:column;padding:18px}.dsh-jp-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.dsh-jp-steps{grid-template-columns:1fr}.dsh-jp-h1{font-size:25px}.dsh-jp-dim-grid{grid-template-columns:1fr}.dsh-jp-formgrid{grid-template-columns:1fr}}',
            ].join('\n');
            function FolderSparkIcon() {
                return h('svg', { viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true }, h('path', { d: 'M1.8 4.2c0-.8.6-1.4 1.4-1.4h3l1.4 1.5h5.2c.8 0 1.4.6 1.4 1.4v5.9c0 .8-.6 1.4-1.4 1.4H3.2c-.8 0-1.4-.6-1.4-1.4V4.2Z', stroke: 'currentColor', strokeWidth: '1.3', strokeLinejoin: 'round' }), h('path', { d: 'M9.9 6.4l.5 1.2 1.2.5-1.2.5-.5 1.2-.5-1.2-1.2-.5 1.2-.5.5-1.2Z', fill: 'currentColor' }));
            }
            function JobPilotLauncher(props) {
                const t = props.t || ((key) => key);
                const actions = props.inputActions;
                const [open, setOpen] = React.useState(false);
                const [notice, setNotice] = React.useState(null);
                const rootRef = React.useRef(null);
                const triggerRef = React.useRef(null);
                const firstActionRef = React.useRef(null);
                const panelId = React.useId();
                const headingId = panelId + '-title';
                const taglineId = panelId + '-tagline';
                const draft = props.useInput ? props.useInput((state) => state.draft) : '';
                React.useEffect(() => {
                    if (!open)
                        return undefined;
                    const onKey = (event) => {
                        if (event.key === 'Escape') {
                            setOpen(false);
                            if (triggerRef.current)
                                triggerRef.current.focus();
                        }
                    };
                    const onPointer = (event) => {
                        if (rootRef.current && !rootRef.current.contains(event.target))
                            setOpen(false);
                    };
                    document.addEventListener('keydown', onKey);
                    document.addEventListener('pointerdown', onPointer);
                    const focusTimer = setTimeout(() => {
                        if (firstActionRef.current)
                            firstActionRef.current.focus();
                    }, 0);
                    return () => {
                        clearTimeout(focusTimer);
                        document.removeEventListener('keydown', onKey);
                        document.removeEventListener('pointerdown', onPointer);
                    };
                }, [open]);
                React.useEffect(() => {
                    if (!notice)
                        return undefined;
                    const timer = setTimeout(() => setNotice(null), 4000);
                    return () => clearTimeout(timer);
                }, [notice]);
                if (!actions || typeof actions.setDraft !== 'function')
                    return null;
                const fill = (key) => {
                    const text = t('action.' + key + '.prompt');
                    if (draft.trim() === '') {
                        actions.setDraft(text);
                    }
                    else if (typeof actions.captureInsertion === 'function' && typeof actions.insertText === 'function') {
                        const inserted = actions.insertText('\n\n' + text, actions.captureInsertion());
                        if (!inserted)
                            actions.setDraft(draft + '\n\n' + text);
                    }
                    else {
                        actions.setDraft(draft + '\n\n' + text);
                    }
                    setOpen(false);
                    setNotice({ text: t('notice.' + key), seq: Date.now() });
                };
                const closeWithFocus = () => {
                    setOpen(false);
                    if (triggerRef.current)
                        triggerRef.current.focus();
                };
                const actionButton = (key, first) => h('button', {
                    key, ref: first ? firstActionRef : undefined, type: 'button', className: 'dsh-jobpilot-action',
                    'data-jobpilot-action': key, onClick: () => fill(key),
                }, h('span', { className: 'dsh-jobpilot-action-title' }, t('action.' + key + '.title')), h('span', { className: 'dsh-jobpilot-action-desc' }, t('action.' + key + '.desc')));
                return h('div', { className: 'dsh-jobpilot-root', ref: rootRef, 'data-jobpilot-root': 'true' }, h('style', null, CSS), h('span', { id: taglineId, hidden: true }, t('tagline')), h('button', {
                    ref: triggerRef, type: 'button', className: 'dsh-jobpilot-trigger', title: t('tagline'),
                    'aria-haspopup': 'dialog', 'aria-expanded': open, 'aria-describedby': taglineId,
                    'aria-controls': open ? panelId : undefined,
                    onClick: () => setOpen(v => !v),
                }, h(FolderSparkIcon), h('span', null, t('trigger'))), open ? h('div', { id: panelId, className: 'dsh-jobpilot-panel', role: 'dialog', 'aria-labelledby': headingId, 'aria-describedby': taglineId }, h('div', { className: 'dsh-jobpilot-head' }, h('h2', { id: headingId, className: 'dsh-jobpilot-title' }, t('panelTitle')), h('button', { type: 'button', className: 'dsh-jobpilot-close', 'aria-label': t('close'), onClick: closeWithFocus }, t('close'))), h('p', { className: 'dsh-jobpilot-intro' }, t('intro')), h('div', { className: 'dsh-jobpilot-actions' }, actionButton('plan', true), actionButton('profile', false), actionButton('status', false)), h('p', { className: 'dsh-jobpilot-foot' }, t('footnote')))
                    : null, h('span', { className: 'dsh-jobpilot-notice', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' }, notice && draft.trim() !== '' ? notice.text : ''));
            }
            const PIPELINE_GROUPS = [
                { key: 'waiting', statuses: ['new', 'shortlisted'] },
                { key: 'contacted', statuses: ['contacted'] },
                { key: 'replied', statuses: ['replied', 'resume_requested', 'resume_sent'] },
                { key: 'applied', statuses: ['applied'] },
                { key: 'interview', statuses: ['interview_scheduled', 'interviewed'] },
                { key: 'offer', statuses: ['offer'] },
                { key: 'closed', statuses: ['rejected', 'withdrawn', 'archived'] },
            ];
            function dashTone(kind) {
                if (kind === 'S' || kind === 'apply' || kind === 'success')
                    return 'success';
                if (kind === 'A' || kind === 'accent')
                    return 'accent';
                if (kind === 'B' || kind === 'consider' || kind === 'brand')
                    return 'brand';
                if (kind === 'C' || kind === 'verify' || kind === 'warn')
                    return 'warn';
                if (kind === 'D' || kind === 'skip' || kind === 'danger')
                    return 'danger';
                return 'idle';
            }
            function dashColorVar(kind) {
                const tone = dashTone(kind);
                if (tone === 'success')
                    return 'var(--dsw-alias-state-success-primary)';
                if (tone === 'accent')
                    return 'color-mix(in srgb,var(--dsw-alias-state-success-primary) 55%,var(--dsw-alias-brand-primary))';
                if (tone === 'warn')
                    return 'var(--dsw-alias-state-warn-primary)';
                if (tone === 'danger')
                    return 'var(--dsw-alias-state-error-primary)';
                if (tone === 'brand')
                    return 'var(--dsw-alias-brand-primary)';
                return 'var(--dsw-alias-state-idle-primary)';
            }
            function dashStatusTone(status) {
                if (['contacted', 'replied', 'resume_requested', 'resume_sent', 'applied', 'interview_scheduled', 'interviewed', 'offer'].includes(status ?? ''))
                    return 'success';
                if (status === 'shortlisted')
                    return 'brand';
                if (status === 'rejected' || status === 'withdrawn')
                    return 'danger';
                return 'idle';
            }
            function dashClock(iso) {
                try {
                    const d = new Date(iso);
                    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
                }
                catch {
                    return '';
                }
            }
            function dashDateTime(iso) {
                try {
                    const d = new Date(iso);
                    return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + dashClock(iso);
                }
                catch {
                    return dashClock(iso);
                }
            }
            function dashList(value) {
                return String(value || '').split(/[\n,，、;；|]+/).map((item) => item.trim()).filter(Boolean);
            }
            function dashNum(value) {
                if (value === '' || value === null || value === undefined)
                    return undefined;
                const n = Number(value);
                return Number.isFinite(n) ? n : undefined;
            }
            function dashMaskPhone(value) {
                const s = String(value || '');
                return s.length >= 7 ? s.slice(0, 3) + '****' + s.slice(-4) : s;
            }
            function DashIcon() {
                return h('svg', { width: 28, height: 28, viewBox: '0 0 36 36', fill: 'none', 'aria-hidden': true }, h('path', { d: 'M12.4 11.2V9.6C12.4 8.1 13.6 6.9 15.1 6.9H20.9C22.4 6.9 23.6 8.1 23.6 9.6V11.2', stroke: 'currentColor', strokeWidth: '2.3', strokeLinecap: 'round' }), h('rect', { x: '4.1', y: '10.6', width: '27.8', height: '19.4', rx: '4.2', fill: 'currentColor', opacity: '0.92' }), h('path', { d: 'M4.1 18.2C8.9 20.9 13.5 22.2 18 22.2C22.5 22.2 27.1 20.9 31.9 18.2', stroke: 'var(--dsw-alias-bg-layer-1)', strokeWidth: '1.8', strokeLinecap: 'round' }), h('rect', { x: '15.2', y: '18.4', width: '5.6', height: '4.4', rx: '1.3', fill: 'var(--dsw-alias-bg-layer-1)' }), h('path', { d: 'M27.4 5.4L28.3 7.5L30.4 8.4L28.3 9.3L27.4 11.4L26.5 9.3L24.4 8.4L26.5 7.5L27.4 5.4Z', fill: 'var(--dsw-alias-state-warn-primary)' }));
            }
            function JobPilotNavIcon(props) {
                const size = typeof props.size === 'number' ? props.size : 18;
                return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true }, h('path', { d: 'M8.5 7V5.8A1.8 1.8 0 0 1 10.3 4h3.4a1.8 1.8 0 0 1 1.8 1.8V7', stroke: 'currentColor', strokeWidth: '1.7', strokeLinecap: 'round' }), h('rect', { x: '3.2', y: '7', width: '17.6', height: '12.6', rx: '3', stroke: 'currentColor', strokeWidth: '1.7' }), h('path', { d: 'M3.4 12.3c2.7 1.6 5.7 2.4 8.6 2.4s5.9-.8 8.6-2.4', stroke: 'currentColor', strokeWidth: '1.4', strokeLinecap: 'round' }), h('path', { d: 'M16.5 2.8l.7 1.5 1.5.7-1.5.7-.7 1.5-.7-1.5-1.5-.7 1.5-.7.7-1.5Z', fill: 'currentColor' }));
            }
            function JobPilotDashboard(props) {
                const t = props.t || ((key) => key);
                const [overview, setOverview] = React.useState(null);
                const [error, setError] = React.useState(null);
                const [loading, setLoading] = React.useState(true);
                const [nonce, setNonce] = React.useState(0);
                const [demo, setDemo] = React.useState(false);
                const [selectedId, setSelectedId] = React.useState(null);
                const [filter, setFilter] = React.useState('all');
                const [query, setQuery] = React.useState('');
                const [expanded, setExpanded] = React.useState(null);
                const [notice, setNotice] = React.useState(null);
                const [busy, setBusy] = React.useState(false);
                const [form, setForm] = React.useState(null);
                const [profileForm, setProfileForm] = React.useState({});
                const [planText, setPlanText] = React.useState('');
                const [prefsForm, setPrefsForm] = React.useState({
                    platforms: [], platformMode: 'all', autoOutreach: false,
                    autoOutreachMinScore: 80, autoOutreachRequireResume: true, autoOutreachMaxPerRun: 5,
                });
                const [showChunks, setShowChunks] = React.useState(false);
                const fileRef = React.useRef(null);
                const sessionMap = props.useSessions ? props.useSessions((state) => state.byId) : null;
                React.useEffect(() => {
                    let stopped = false;
                    let timer = null;
                    const load = async () => {
                        try {
                            const response = await fetch('/api/dsh-jobpilot/overview' + (demo ? '?demo=1' : ''), {
                                credentials: 'same-origin',
                                cache: 'no-store',
                                headers: { accept: 'application/json' },
                            });
                            if (!response.ok)
                                throw new Error('HTTP ' + response.status);
                            const data = await response.json();
                            if (!data || data.ok === false)
                                throw new Error((data && data.error) || 'invalid response');
                            if (!stopped) {
                                setOverview(data);
                                setError(null);
                                setLoading(false);
                            }
                        }
                        catch (err) {
                            if (!stopped) {
                                setError(String(errorMessage(err)));
                                setLoading(false);
                            }
                        }
                    };
                    setLoading(true);
                    setError(null);
                    load();
                    timer = setInterval(load, 3000);
                    return () => { stopped = true; if (timer)
                        clearInterval(timer); };
                }, [demo, nonce]);
                React.useEffect(() => {
                    if (!notice)
                        return undefined;
                    const timer = setTimeout(() => setNotice(null), 5000);
                    return () => clearTimeout(timer);
                }, [notice]);
                const titleOf = (id) => {
                    if (demo && id === 'demo-session')
                        return t('dash.demoPlan');
                    if (id === 'dashboard')
                        return t('dash.myPlan');
                    const row = sessionMap && sessionMap[id];
                    return (row && (row.displayTitle || row.title)) || t('dash.unnamed');
                };
                const refresh = () => setNonce((value) => value + 1);
                const currentSessionForActions = overview && overview.sessions && overview.sessions.length
                    ? ((overview.sessions.find((item) => item.id === selectedId) || overview.sessions[0]).id)
                    : undefined;
                const toast = (text, isError) => setNotice({ text: String(text), error: !!isError });
                const postAction = async (payload) => {
                    setBusy(true);
                    try {
                        const response = await fetch('/api/dsh-jobpilot/action', {
                            method: 'POST', credentials: 'same-origin',
                            headers: { 'content-type': 'application/json', accept: 'application/json' },
                            body: JSON.stringify(payload),
                        });
                        let data = null;
                        try {
                            data = await response.json();
                        }
                        catch { /* non-JSON body */ }
                        if (!response.ok || !data || data.ok === false)
                            throw new Error((data && data.error) || ('HTTP ' + response.status));
                        setNonce((value) => value + 1);
                        return data;
                    }
                    catch (err) {
                        toast(t('dash.notice.error', { message: String(errorMessage(err)) }), true);
                        return null;
                    }
                    finally {
                        setBusy(false);
                    }
                };
                const uploadFile = async (event) => {
                    const file = event.target && event.target.files && event.target.files[0];
                    if (!file)
                        return;
                    if (file.size > 12 * 1024 * 1024) {
                        toast(t('dash.notice.error', { message: 'file > 12MB' }), true);
                        return;
                    }
                    setBusy(true);
                    toast(t('dash.resume.uploading'), false);
                    try {
                        const dataUrl = await new Promise((resolve, reject) => {
                            const reader = new FileReader();
                            reader.onload = () => resolve(String(reader.result || ''));
                            reader.onerror = () => reject(reader.error || new Error('read failed'));
                            reader.readAsDataURL(file);
                        });
                        if (demo)
                            setDemo(false);
                        const response = await fetch('/api/dsh-jobpilot/action', {
                            method: 'POST', credentials: 'same-origin',
                            headers: { 'content-type': 'application/json', accept: 'application/json' },
                            body: JSON.stringify({ type: 'upload_resume', fileName: file.name, mime: file.type || '', dataBase64: dataUrl, sessionId: currentSessionForActions }),
                        });
                        const data = await response.json();
                        if (!response.ok || !data || data.ok === false)
                            throw new Error((data && data.error) || ('HTTP ' + response.status));
                        setNonce((value) => value + 1);
                        toast(t('dash.notice.uploaded', { name: file.name, chunks: (data.resume && data.resume.chunkCount) || 0, dim: (data.resume && data.resume.embeddingDim) || 128 }), false);
                    }
                    catch (err) {
                        toast(t('dash.notice.error', { message: String(errorMessage(err)) }), true);
                    }
                    finally {
                        setBusy(false);
                        if (fileRef.current)
                            fileRef.current.value = '';
                    }
                };
                // The resume card is shared by the data and empty branches: an uploaded
                // resume is worth showing even before any job-search plan exists.
                const resumeCardNode = (node) => {
                    const resume = overview && overview.resume ? overview.resume : null;
                    const rb = resume && resume.basics ? resume.basics : {};
                    const chunkList = resume && resume.chunks ? resume.chunks : [];
                    const visibleChunks = showChunks ? chunkList : chunkList.slice(0, 4);
                    const facts = resume ? [
                        ['dash.resume.name', rb.name || '—'], ['dash.resume.phone', rb.phone ? dashMaskPhone(rb.phone) : '—'],
                        ['dash.resume.email', rb.email || '—'], ['dash.resume.city', rb.city || '—'],
                        ['dash.resume.years', rb.yearsExperience == null ? '—' : String(rb.yearsExperience) + ' 年'],
                        ['dash.resume.education', rb.education || '—'], ['dash.resume.currentTitle', rb.currentTitle || '—'],
                    ] : [];
                    return h('div', { className: 'dsh-jp-card dsh-jp-resume', key: 'resume' }, h('div', { className: 'dsh-jp-card-head' }, h('h2', { className: 'dsh-jp-card-title' }, h('span', { className: 'dsh-jp-card-index' }, 'CV'), t('dash.section.resume')), resume ? h('span', { className: 'dsh-jp-card-sub' }, t('dash.resume.summary', { chunks: resume.chunkCount, dim: resume.embeddingDim, chars: resume.charCount })) : null), !resume
                        ? h('div', { className: 'dsh-jp-resume-empty' }, h('div', null, h('div', { className: 'dsh-jp-resume-title' }, t('dash.resume.emptyTitle')), h('p', { className: 'dsh-jp-resume-copy' }, t('dash.resume.emptyBody'))), h('button', { type: 'button', className: 'dsh-jp-primary', onClick: () => { if (fileRef.current)
                                fileRef.current.click(); }, disabled: busy }, busy ? t('dash.resume.uploading') : t('dash.resume.upload')))
                        : h(React.Fragment, null, h('div', { className: 'dsh-jp-resume-file' }, h('b', null, resume.fileName), h('span', { className: 'dsh-jp-resume-meta' }, Math.max(1, Math.round((resume.size || 0) / 1024)) + ' KB · ' + t('dash.resume.model') + ' ' + resume.embeddingModel)), h('div', { className: 'dsh-jp-resume-actions' }, h('button', { type: 'button', className: 'dsh-jp-actionbtn', onClick: () => { if (fileRef.current)
                                fileRef.current.click(); }, disabled: busy }, t('dash.resume.replace')), h('button', { type: 'button', className: 'dsh-jp-actionbtn', onClick: async () => { const ok = await postAction({ type: 'delete_resume', resumeId: resume.id }); if (ok)
                                toast(t('dash.notice.deleted'), false); }, disabled: busy }, t('dash.resume.remove'))), h('div', { className: 'dsh-jp-resume-basic' }, facts.map(([lk, v]) => h('span', { className: 'dsh-jp-chip', key: lk }, t(lk) + '：' + v))), rb.skills && rb.skills.length ? h('div', { className: 'dsh-jp-field' }, h('span', { className: 'dsh-jp-inline-label' }, t('dash.resume.skills')), h('div', { className: 'dsh-jp-chips' }, rb.skills.slice(0, 24).map((s) => h('span', { className: 'dsh-jp-chip', 'data-tone': 'success', key: s }, s)))) : null, h('div', { className: 'dsh-jp-divider' }), h('div', { className: 'dsh-jp-card-head', style: { marginBottom: 4 } }, h('span', { className: 'dsh-jp-inline-label', style: { margin: 0 } }, t('dash.resume.chunks') + ' · ' + chunkList.length)), visibleChunks.map((c) => h('div', { className: 'dsh-jp-resume-chunk', key: c.id }, h('div', { className: 'dsh-jp-resume-chunk-head' }, h('span', { className: 'dsh-jp-resume-chunk-no' }, '#' + c.index), h('b', null, c.heading), h('span', { className: 'dsh-jp-resume-chunk-meta' }, c.charCount + ' 字 · ' + c.embeddingDim + ' 维 · ' + c.tokenEstimate + ' tok')), h('div', { className: 'dsh-jp-resume-chunk-text' }, c.text), c.keywords && c.keywords.length ? h('div', { className: 'dsh-jp-chips', style: { marginTop: 5 } }, c.keywords.slice(0, 6).map((k) => h('span', { className: 'dsh-jp-chip', key: k }, k))) : null, c.embeddingPreview ? h('div', { className: 'dsh-jp-resume-vector' }, t('dash.resume.vectorPreview') + ': [' + c.embeddingPreview.slice(0, 4).join(', ') + ', …]') : null)), chunkList.length > 4 ? h('button', { type: 'button', className: 'dsh-jp-linkbtn', onClick: () => setShowChunks((v) => !v) }, showChunks ? t('dash.resume.showLess') : t('dash.resume.showAll', { n: chunkList.length })) : null), node);
                };
                // In-page actions must work from both the data and the empty branch, so
                // the form state and submit handlers live at component scope.
                const activeSessionId = currentSessionForActions;
                const activeBriefForActions = overview && overview.sessions && overview.sessions.length
                    ? ((overview.sessions.find((item) => item.id === selectedId) || overview.sessions[0]).brief || null)
                    : null;
                const canConfirmPlan = !!activeBriefForActions && !(activeBriefForActions.confirmation && activeBriefForActions.confirmation.confirmed);
                const activeProfileForForm = ((overview && overview.sessions && overview.sessions.length
                    ? (overview.sessions.find((item) => item.id === selectedId) || overview.sessions[0]).profile
                    : null) || {});
                const openProfileForm = () => {
                    const p = activeProfileForForm || {};
                    setProfileForm({
                        rawDescription: p.rawDescription || '',
                        desiredRoles: (p.desiredRoles || []).join('、'), currentTitle: p.currentTitle || '',
                        yearsExperience: p.yearsExperience == null ? '' : String(p.yearsExperience),
                        education: p.education || '', skills: (p.skills || []).join('、'), cities: (p.cities || []).join('、'),
                        minMonthlySalaryK: p.minMonthlySalaryK == null ? '' : String(p.minMonthlySalaryK),
                        targetMonthlySalaryK: p.targetMonthlySalaryK == null ? '' : String(p.targetMonthlySalaryK),
                        dealbreakers: (p.dealbreakers || []).join('、'),
                    });
                    setForm('profile');
                };
                const profileFieldInput = (labelKey, fieldKey, opts) => {
                    const o = opts || {};
                    const value = profileForm[fieldKey] == null ? '' : String(profileForm[fieldKey]);
                    const change = (event) => setProfileForm((old) => ({ ...old, [fieldKey]: event.target.value }));
                    return h('label', { className: 'dsh-jp-formfield', key: fieldKey, 'data-wide': o.wide ? 'true' : undefined }, h('span', { className: 'dsh-jp-formlabel' }, t(labelKey)), o.area
                        ? h('textarea', { className: 'dsh-jp-input', value, onChange: change })
                        : h('input', { className: 'dsh-jp-input', type: o.type || 'text', value, onChange: change }));
                };
                const submitProfileForm = async () => {
                    const profile = {
                        rawDescription: profileForm.rawDescription || '',
                        desiredRoles: dashList(profileForm.desiredRoles), currentTitle: profileForm.currentTitle || '',
                        yearsExperience: dashNum(profileForm.yearsExperience), education: profileForm.education || '',
                        skills: dashList(profileForm.skills), cities: dashList(profileForm.cities),
                        minMonthlySalaryK: dashNum(profileForm.minMonthlySalaryK),
                        targetMonthlySalaryK: dashNum(profileForm.targetMonthlySalaryK),
                        dealbreakers: dashList(profileForm.dealbreakers),
                    };
                    const result = await postAction({ type: 'save_profile', sessionId: activeSessionId, profile });
                    if (result) {
                        setForm(null);
                        toast(t('dash.notice.profileSaved'), false);
                    }
                };
                const submitPlanForm = async () => {
                    if (!planText.trim())
                        return;
                    const result = await postAction({ type: 'create_plan', sessionId: activeSessionId, requestText: planText.trim() });
                    if (result) {
                        setForm(null);
                        toast(t('dash.notice.planCreated'), false);
                    }
                };
                const confirmPlan = async () => {
                    const result = await postAction({ type: 'confirm_plan', sessionId: activeSessionId, userQuote: '用户在 JobPilot 求职助手看板点击确认' });
                    if (result)
                        toast(t('dash.notice.planConfirmed'), false);
                };
                const openPreferences = () => {
                    const p = (overview && overview.preferences) || {
                        platforms: [], platformMode: 'all', autoOutreach: false,
                        autoOutreachMinScore: 80, autoOutreachRequireResume: true, autoOutreachMaxPerRun: 5,
                    };
                    setPrefsForm({ ...p, platforms: [...p.platforms] });
                    setForm('prefs');
                };
                const submitPreferences = async () => {
                    const result = await postAction({
                        type: 'save_preferences',
                        platformMode: prefsForm.platformMode,
                        platforms: prefsForm.platforms,
                        autoOutreach: prefsForm.autoOutreach,
                        autoOutreachMinScore: prefsForm.autoOutreachMinScore,
                        autoOutreachRequireResume: prefsForm.autoOutreachRequireResume,
                        autoOutreachMaxPerRun: prefsForm.autoOutreachMaxPerRun,
                    });
                    if (result) {
                        setForm(null);
                        toast(t('dash.prefs.saved'), false);
                    }
                };
                // Hand the prepared task to a real Agent session. The dashboard only
                // composes and delivers the prompt; the Agent does the computer use.
                const handoff = async (mode) => {
                    setBusy(true);
                    try {
                        const built = await postAction({ type: 'build_handoff', sessionId: activeSessionId, mode });
                        if (!built || typeof built.prompt !== 'string' || !built.prompt) {
                            if (built && built.message)
                                toast(built.message, true);
                            return;
                        }
                        const prompt = built.prompt;
                        const services = props.services || {};
                        // Preferred path: open a fresh session with the task pre-filled, so
                        // the user reviews it in the composer before anything runs.
                        if (typeof services.startSession === 'function') {
                            services.startSession(prompt);
                            toast(t('dash.notice.runDraft'), false);
                            return;
                        }
                        if (typeof services.promptSession === 'function' && activeSessionId) {
                            await services.promptSession(activeSessionId, prompt);
                            toast(t('dash.notice.runSent', { id: activeSessionId }), false);
                            return;
                        }
                        throw new Error('当前页面无法创建或写入会话。');
                    }
                    catch (err) {
                        toast(t('dash.notice.runFailed', { message: String(errorMessage(err)) }), true);
                    }
                    finally {
                        setBusy(false);
                    }
                };
                const profileFormPanel = form === 'profile' ? h('div', { className: 'dsh-jp-card dsh-jp-form', key: 'profile-form' }, h('div', { className: 'dsh-jp-card-head' }, h('h2', { className: 'dsh-jp-card-title' }, t('dash.form.profile.title')), h('button', { type: 'button', className: 'dsh-jp-linkbtn', onClick: () => setForm(null) }, t('dash.action.close'))), h('p', { className: 'dsh-jp-note' }, t('dash.form.profile.hint')), h('div', { className: 'dsh-jp-formgrid' }, profileFieldInput('dash.form.rawDescription', 'rawDescription', { area: true, wide: true }), profileFieldInput('dash.form.desiredRoles', 'desiredRoles'), profileFieldInput('dash.form.currentTitle', 'currentTitle'), profileFieldInput('dash.form.yearsExperience', 'yearsExperience', { type: 'number' }), profileFieldInput('dash.form.education', 'education'), profileFieldInput('dash.form.skills', 'skills'), profileFieldInput('dash.form.cities', 'cities'), profileFieldInput('dash.form.minSalary', 'minMonthlySalaryK', { type: 'number' }), profileFieldInput('dash.form.targetSalary', 'targetMonthlySalaryK', { type: 'number' }), profileFieldInput('dash.form.dealbreakers', 'dealbreakers')), h('div', { className: 'dsh-jp-formactions' }, h('button', { type: 'button', className: 'dsh-jp-actionbtn', onClick: () => setForm(null), disabled: busy }, t('dash.action.cancel')), h('button', { type: 'button', className: 'dsh-jp-actionbtn', 'data-primary': 'true', onClick: submitProfileForm, disabled: busy }, busy ? t('dash.action.saving') : t('dash.action.save')))) : null;
                const planFormPanel = form === 'plan' ? h('div', { className: 'dsh-jp-card dsh-jp-form', key: 'plan-form' }, h('div', { className: 'dsh-jp-card-head' }, h('h2', { className: 'dsh-jp-card-title' }, t('dash.form.plan.title')), h('button', { type: 'button', className: 'dsh-jp-linkbtn', onClick: () => setForm(null) }, t('dash.action.close'))), h('p', { className: 'dsh-jp-note' }, t('dash.form.plan.hint')), h('textarea', { className: 'dsh-jp-input', value: planText, placeholder: t('dash.form.plan.placeholder'), rows: 3, onChange: (event) => setPlanText(event.target.value) }), h('div', { className: 'dsh-jp-formactions' }, h('button', { type: 'button', className: 'dsh-jp-actionbtn', onClick: () => setForm(null), disabled: busy }, t('dash.action.cancel')), h('button', { type: 'button', className: 'dsh-jp-actionbtn', 'data-primary': 'true', onClick: submitPlanForm, disabled: busy || !planText.trim() }, busy ? t('dash.action.saving') : t('dash.action.save')))) : null;
                const actionBar = h('div', { className: 'dsh-jp-actionbar' }, h('button', { type: 'button', className: 'dsh-jp-actionbtn', onClick: openProfileForm, disabled: busy }, t('dash.action.profile')), h('button', { type: 'button', className: 'dsh-jp-actionbtn', onClick: () => setForm('plan'), disabled: busy }, t('dash.action.plan')), h('button', { type: 'button', className: 'dsh-jp-actionbtn', onClick: () => { if (fileRef.current)
                        fileRef.current.click(); }, disabled: busy }, t('dash.action.upload')), h('button', { type: 'button', className: 'dsh-jp-actionbtn', onClick: openPreferences, disabled: busy }, t('dash.prefs.title')), canConfirmPlan
                    ? h('button', { type: 'button', className: 'dsh-jp-actionbtn', 'data-primary': 'true', onClick: confirmPlan, disabled: busy }, t('dash.action.confirmPlan'))
                    : null, h('button', { type: 'button', className: 'dsh-jp-actionbtn', 'data-primary': 'true', onClick: () => handoff('search'), disabled: busy }, t('dash.action.run')), h('button', { type: 'button', className: 'dsh-jp-actionbtn', onClick: () => handoff('apply'), disabled: busy }, t('dash.action.apply')));
                const preferencePanel = form === 'prefs' ? h('div', { className: 'dsh-jp-card dsh-jp-form', key: 'prefs-form' }, h('div', { className: 'dsh-jp-card-head' }, h('h2', { className: 'dsh-jp-card-title' }, t('dash.prefs.title')), h('button', { type: 'button', className: 'dsh-jp-linkbtn', onClick: () => setForm(null) }, t('dash.action.close'))), h('div', { className: 'dsh-jp-formfield', 'data-wide': 'true' }, h('span', { className: 'dsh-jp-formlabel' }, t('dash.prefs.platforms')), h('div', { className: 'dsh-jp-actionbar', style: { margin: '2px 0 6px' } }, h('button', {
                    type: 'button', className: 'dsh-jp-actionbtn', 'data-primary': prefsForm.platformMode === 'all' ? 'true' : undefined,
                    'aria-pressed': prefsForm.platformMode === 'all',
                    onClick: () => setPrefsForm((old) => ({ ...old, platformMode: 'all' })),
                }, t('dash.prefs.all')), h('button', {
                    type: 'button', className: 'dsh-jp-actionbtn', 'data-primary': prefsForm.platformMode === 'selected' ? 'true' : undefined,
                    'aria-pressed': prefsForm.platformMode === 'selected',
                    onClick: () => setPrefsForm((old) => ({ ...old, platformMode: 'selected' })),
                }, t('dash.prefs.selected'))), h('p', { className: 'dsh-jp-note', style: { margin: '0 0 6px' } }, prefsForm.platformMode === 'all' ? t('dash.prefs.allHint') : t('dash.prefs.selectedHint')), h('div', { className: 'dsh-jp-chips' }, (overview && overview.sites ? overview.sites : []).map((site) => {
                    const on = prefsForm.platforms.includes(site.id);
                    return h('button', {
                        key: site.id, type: 'button',
                        className: 'dsh-jp-chip', 'data-tone': on ? 'success' : '',
                        'aria-pressed': on,
                        style: { cursor: 'pointer', border: '1px solid var(--dsw-alias-border-l1)', background: 'transparent', font: 'inherit', fontSize: '11px' },
                        onClick: () => setPrefsForm((old) => ({
                            ...old,
                            platforms: old.platforms.includes(site.id) ? old.platforms.filter((x) => x !== site.id) : [...old.platforms, site.id],
                        })),
                    }, (on ? '✓ ' : '') + site.name);
                }))), h('div', { className: 'dsh-jp-divider' }), h('div', { className: 'dsh-jp-formgrid' }, h('label', { className: 'dsh-jp-formfield', 'data-wide': 'true' }, h('span', { className: 'dsh-jp-formlabel' }, h('input', {
                    type: 'checkbox', checked: prefsForm.autoOutreach,
                    onChange: (event) => setPrefsForm((old) => ({ ...old, autoOutreach: event.target.checked })),
                }), ' ' + t('dash.prefs.auto') + ' · ' + (prefsForm.autoOutreach ? t('dash.prefs.autoOn') : t('dash.prefs.autoOff'))), h('p', { className: 'dsh-jp-note', style: { margin: '2px 0 0' } }, t('dash.prefs.autoHint'))), h('label', { className: 'dsh-jp-formfield' }, h('span', { className: 'dsh-jp-formlabel' }, t('dash.prefs.threshold') + '（≥）'), h('input', {
                    className: 'dsh-jp-input', type: 'number', min: 60, max: 100, value: String(prefsForm.autoOutreachMinScore),
                    onChange: (event) => setPrefsForm((old) => ({ ...old, autoOutreachMinScore: Number(event.target.value) })),
                })), h('label', { className: 'dsh-jp-formfield' }, h('span', { className: 'dsh-jp-formlabel' }, t('dash.prefs.maxPerRun')), h('input', {
                    className: 'dsh-jp-input', type: 'number', min: 1, max: 20, value: String(prefsForm.autoOutreachMaxPerRun),
                    onChange: (event) => setPrefsForm((old) => ({ ...old, autoOutreachMaxPerRun: Number(event.target.value) })),
                }))), h('div', { className: 'dsh-jp-formactions' }, h('button', { type: 'button', className: 'dsh-jp-actionbtn', onClick: () => setForm(null), disabled: busy }, t('dash.action.cancel')), h('button', { type: 'button', className: 'dsh-jp-actionbtn', 'data-primary': 'true', onClick: submitPreferences, disabled: busy }, busy ? t('dash.action.saving') : t('dash.prefs.save')))) : null;
                let body = null;
                if (loading && !overview) {
                    body = h('div', { className: 'dsh-jp-state' }, t('dash.loading'));
                }
                else if (error && !overview) {
                    body = h('div', { className: 'dsh-jp-state' }, h('div', null, t('dash.loadError', { message: error })), h('button', { type: 'button', onClick: refresh }, t('dash.retry')));
                }
                else if (overview && overview.sessions && overview.sessions.length) {
                    const sessions = overview.sessions;
                    const active = sessions.find((item) => item.id === selectedId) || sessions[0];
                    const stats = active.stats;
                    const brief = active.brief;
                    const profile = active.profile;
                    const weights = (brief && brief.weights) || {};
                    const weightKeys = ['role', 'skills', 'experience', 'education', 'compensation', 'location', 'workLife', 'company'];
                    const filterKeys = ['all', 'apply', 'consider', 'verify', 'skip'];
                    const filterCount = (key) => key === 'all' ? stats.total : (stats[key] || 0);
                    const q = query.trim().toLowerCase();
                    const visible = (active.topMatches || []).filter((m) => {
                        if (filter !== 'all' && m.verdict !== filter)
                            return false;
                        if (q && !((m.title || '') + ' ' + (m.company || '')).toLowerCase().includes(q))
                            return false;
                        return true;
                    });
                    const kpi = (labelKey, value, hintKey, tone) => h('div', { className: 'dsh-jp-kpi', 'data-tone': tone || 'brand', key: labelKey }, h('div', { className: 'dsh-jp-kpi-label' }, h('span', { className: 'dsh-jp-kpi-dot' }), t(labelKey)), h('div', { className: 'dsh-jp-kpi-value' }, String(value)), h('div', { className: 'dsh-jp-kpi-hint' }, t(hintKey)));
                    const chips = (values, tone) => values && values.length
                        ? values.map((value) => h('span', { className: 'dsh-jp-chip', 'data-tone': tone || '', key: String(value) }, String(value)))
                        : h('span', { className: 'dsh-jp-chip' }, t('dash.val.noValue'));
                    const field = (labelKey, values, tone) => h('div', { className: 'dsh-jp-field' }, h('span', { className: 'dsh-jp-inline-label' }, t(labelKey)), h('div', { className: 'dsh-jp-chips' }, chips(values, tone)));
                    const sectionTitle = (index, labelKey, sub) => h('div', { className: 'dsh-jp-card-head' }, h('h2', { className: 'dsh-jp-card-title' }, h('span', { className: 'dsh-jp-card-index' }, index), t(labelKey)), sub ? h('span', { className: 'dsh-jp-card-sub' }, sub) : null);
                    const briefCard = h('div', { className: 'dsh-jp-card dsh-jp-briefcard', key: 'brief' }, sectionTitle('01', 'dash.section.brief', brief ? h('span', { className: 'dsh-jp-status-badge', 'data-tone': brief.confirmation && brief.confirmation.confirmed ? 'success' : 'warn' }, t(brief.confirmation && brief.confirmation.confirmed ? 'dash.confirmed' : 'dash.unconfirmed')) : null), !brief
                        ? h('p', { className: 'dsh-jp-note' }, t('dash.noBrief'))
                        : h(React.Fragment, null, h('p', { className: 'dsh-jp-goal' }, brief.goalSummary), field('dash.label.roles', (brief.roleFamilies || []).map((item) => item.label + ' ' + item.confidence + '%'), 'brand'), brief.locations && (brief.locations.cities || []).length
                            ? field('dash.label.cities', brief.locations.cities, 'success') : null, brief.compensation && (brief.compensation.minMonthlyK != null || brief.compensation.targetMonthlyK != null)
                            ? h('div', { className: 'dsh-jp-field' }, h('span', { className: 'dsh-jp-inline-label' }, t('dash.label.salary')), h('div', { className: 'dsh-jp-chips' }, h('span', { className: 'dsh-jp-chip', 'data-tone': 'success', key: 'salary' }, t('dash.val.salaryRange', {
                                min: brief.compensation.minMonthlyK == null ? '—' : brief.compensation.minMonthlyK,
                                max: brief.compensation.targetMonthlyK == null ? '—' : brief.compensation.targetMonthlyK,
                            }))))
                            : null, brief.locations && (brief.locations.workModes || []).length
                            ? field('dash.label.workModes', (brief.locations.workModes || []).map((mode) => t('dash.mode.' + mode)), null) : null, brief.companyPreferences && brief.companyPreferences.length
                            ? field('dash.label.company', brief.companyPreferences, null) : null, brief.dealbreakers && brief.dealbreakers.length
                            ? field('dash.label.dealbreakers', brief.dealbreakers, 'danger') : null, brief.exclusions && brief.exclusions.length
                            ? field('dash.label.exclusions', brief.exclusions, 'danger') : null, brief.searchQueries && brief.searchQueries.length
                            ? h('div', { className: 'dsh-jp-field' }, h('span', { className: 'dsh-jp-inline-label' }, t('dash.label.queries')), h('div', { className: 'dsh-jp-chips' }, brief.searchQueries.map((item) => h('span', { className: 'dsh-jp-chip', key: item.query }, item.query))))
                            : null, brief.questions && brief.questions.length
                            ? h('div', { className: 'dsh-jp-note' }, h('b', null, t('dash.label.questions') + ' · '), brief.questions.length, h('ul', { className: 'dsh-jp-note-list' }, brief.questions.slice(0, 3).map((item) => h('li', { key: item.id }, item.question))))
                            : null, brief.assumptions && brief.assumptions.length
                            ? h('p', { className: 'dsh-jp-quote' }, t('dash.label.assumptions') + '：' + brief.assumptions[0]) : null, profile ? h('div', null, h('div', { className: 'dsh-jp-divider' }), h('div', { className: 'dsh-jp-card-head', style: { marginBottom: 4 } }, h('span', { className: 'dsh-jp-inline-label', style: { margin: 0 } }, t('dash.section.profile')), profile.completeness != null ? h('span', { className: 'dsh-jp-card-sub' }, profile.completeness + '%') : null), h('div', { className: 'dsh-jp-profile-line' }, profile.yearsExperience != null ? h('span', null, t('dash.val.years', { n: profile.yearsExperience })) : null, profile.education ? h('span', null, profile.education) : null, profile.currentTitle ? h('span', null, '· ' + profile.currentTitle) : null), profile.skills && profile.skills.length
                            ? h('div', { className: 'dsh-jp-chips', style: { marginTop: 8 } }, profile.skills.slice(0, 12).map((skill) => h('span', { className: 'dsh-jp-chip', 'data-tone': 'success', key: skill }, skill)))
                            : null) : null));
                    const weightsCard = h('div', { className: 'dsh-jp-card', key: 'weights' }, sectionTitle('02', 'dash.section.weights', stats.total ? t('dash.kpi.avg') + ' ' + stats.averageScore : null), weightKeys.map((key) => {
                        const value = Number(weights[key] || 0);
                        return h('div', { className: 'dsh-jp-weight-row', key }, h('div', { className: 'dsh-jp-weight-head' }, h('span', null, t('dash.dim.' + key)), h('b', null, value + '%')), h('div', { className: 'dsh-jp-bar' }, h('i', { style: { width: Math.max(0, Math.min(100, value)) + '%' } })));
                    }), brief && brief.weightReasons && brief.weightReasons.length
                        ? h('div', { className: 'dsh-jp-weight-note' }, h('b', null, t('dash.label.weightReasons') + '：'), brief.weightReasons.join('；')) : null);
                    const gradeKeys = ['S', 'A', 'B', 'C', 'D'];
                    const gradeTotal = gradeKeys.reduce((sum, g) => sum + (stats.grades[g] || 0), 0);
                    const distributionCard = h('div', { className: 'dsh-jp-card', key: 'distribution' }, sectionTitle('03', 'dash.section.distribution', stats.total ? stats.total + ' 条' : null), gradeTotal
                        ? h('div', { className: 'dsh-jp-stack', role: 'img', 'aria-label': t('dash.section.distribution') }, gradeKeys.filter((g) => stats.grades[g]).map((g) => h('span', { key: g, style: { flex: stats.grades[g], background: dashColorVar(g) } })))
                        : null, gradeKeys.map((g) => h('div', { className: 'dsh-jp-legend', key: g }, h('span', { className: 'dsh-jp-grade', style: { color: dashColorVar(g) } }, g), h('span', null, t('dash.grade.' + g)), h('span', { className: 'dsh-jp-legend-count' }, String(stats.grades[g] || 0)))), h('div', { className: 'dsh-jp-weight-note' }, t('dash.label.confidence') + '：' + stats.averageConfidence + '% · ' + t('dash.kpi.queriesHint') + ' ' + stats.queriesRun + ' / ' + ((brief && brief.searchQueries && brief.searchQueries.length) || 0)));
                    const approvalChips = [];
                    if (stats.approvals.pending)
                        approvalChips.push(h('span', { className: 'dsh-jp-chip', 'data-tone': 'warn', key: 'pending' }, t('dash.approval.pending', { n: stats.approvals.pending })));
                    if (stats.approvals.confirmed)
                        approvalChips.push(h('span', { className: 'dsh-jp-chip', 'data-tone': 'brand', key: 'confirmed' }, t('dash.approval.confirmed', { n: stats.approvals.confirmed })));
                    if (stats.approvals.sent)
                        approvalChips.push(h('span', { className: 'dsh-jp-chip', 'data-tone': 'success', key: 'sent' }, t('dash.approval.sent', { n: stats.approvals.sent })));
                    const maxPipeline = Math.max(1, ...PIPELINE_GROUPS.map((group) => group.statuses.reduce((sum, status) => sum + (stats.byStatus[status] || 0), 0)));
                    const onOpenSession = props.onOpenSession;
                    const pendingItems = (active.pendingApprovals || []).slice(0, 3).map((a) => {
                        const job = (active.topMatches || []).find((m) => m.jobId === a.jobId);
                        const text = String(a.text || '');
                        return h('button', {
                            key: a.id, type: 'button', className: 'dsh-jp-approv-item', title: text,
                            onClick: onOpenSession ? () => onOpenSession(active.id) : undefined,
                        }, h('span', { className: 'dsh-jp-approv-title' }, (job && job.title) || a.jobId, ' · ', t('dash.approval.kind.' + (a.kind || 'other'))), h('span', { className: 'dsh-jp-approv-text' }, text.slice(0, 80) + (text.length > 80 ? '…' : '')), onOpenSession ? h('span', { className: 'dsh-jp-approv-link' }, t('dash.approval.open')) : null);
                    });
                    const pipelineCard = h('div', { className: 'dsh-jp-card', key: 'pipeline' }, sectionTitle('04', 'dash.section.pipeline', null), PIPELINE_GROUPS.map((group) => {
                        const count = group.statuses.reduce((sum, status) => sum + (stats.byStatus[status] || 0), 0);
                        return h('div', { className: 'dsh-jp-pipeline-row', key: group.key }, h('span', { className: 'dsh-jp-pipeline-name' }, t('dash.pipeline.' + group.key)), h('div', { className: 'dsh-jp-bar' }, h('i', { style: { width: (count / maxPipeline * 100) + '%' } })), h('b', { className: 'dsh-jp-pipeline-count' }, String(count)));
                    }), approvalChips.length ? h('div', { className: 'dsh-jp-approv' }, h('span', { className: 'dsh-jp-inline-label', style: { width: '100%', margin: 0 } }, t('dash.section.approvals')), approvalChips) : null, pendingItems.length ? h('div', { className: 'dsh-jp-pending' }, h('span', { className: 'dsh-jp-inline-label' }, t('dash.approval.pendingTitle')), pendingItems) : null);
                    const activityCard = h('div', { className: 'dsh-jp-card', key: 'activity' }, sectionTitle('05', 'dash.section.activity', null), active.recentEvents && active.recentEvents.length
                        ? active.recentEvents.slice(0, 7).map((ev, i) => h('div', { className: 'dsh-jp-event', key: i }, h('span', { className: 'dsh-jp-event-time' }, dashDateTime(ev.at)), h('span', { className: 'dsh-jp-event-summary' }, ev.summary)))
                        : h('div', { className: 'dsh-jp-note' }, t('dash.activity.empty')));
                    const filterButtons = filterKeys.map((key) => h('button', {
                        key, type: 'button', className: 'dsh-jp-filter', 'aria-pressed': filter === key,
                        onClick: () => setFilter(key),
                    }, t('dash.filter.' + key) + ' ' + filterCount(key)));
                    const renderMatch = (m, idx) => {
                        const key = m.jobId || ('match-' + idx);
                        const isOpen = expanded === key;
                        const detailId = 'dsh-jp-detail-' + String(key).replace(/[^a-zA-Z0-9_-]/g, '_');
                        const details = isOpen ? h('div', { id: detailId, className: 'dsh-jp-detail' }, h('div', { className: 'dsh-jp-dim-grid' }, (m.dimensions || []).map((d) => h('div', { key: d.key, className: 'dsh-jp-dim' }, h('div', { className: 'dsh-jp-dim-head' }, h('span', null, t('dash.dim.' + d.key)), h('b', null, d.score + ' × ' + d.weight + '% ', h('small', null, '= ' + d.weighted))), h('div', { className: 'dsh-jp-bar' }, h('i', { style: { width: Math.max(0, Math.min(100, d.score)) + '%' } })), d.reason ? h('div', { className: 'dsh-jp-dim-reason' }, d.reason) : null))), h('p', { className: 'dsh-jp-detail-note' }, t('dash.match.dimensionNote')), m.matchedSkills && m.matchedSkills.length ? h('div', { className: 'dsh-jp-field' }, h('span', { className: 'dsh-jp-inline-label' }, t('dash.label.matched')), h('div', { className: 'dsh-jp-chips' }, m.matchedSkills.map((skill) => h('span', { className: 'dsh-jp-chip', 'data-tone': 'success', key: skill }, skill)))) : null, m.missingSkills && m.missingSkills.length ? h('div', { className: 'dsh-jp-field' }, h('span', { className: 'dsh-jp-inline-label' }, t('dash.label.missing')), h('div', { className: 'dsh-jp-chips' }, m.missingSkills.map((skill) => h('span', { className: 'dsh-jp-chip', 'data-tone': 'danger', key: skill }, skill)))) : null, m.gaps && m.gaps.length ? h('div', { className: 'dsh-jp-note' }, h('b', null, t('dash.label.gaps') + '：'), h('ul', { className: 'dsh-jp-note-list' }, m.gaps.map((gap, i) => h('li', { key: i }, gap)))) : null, m.resumeMatch ? h('div', { className: 'dsh-jp-field' }, h('span', { className: 'dsh-jp-inline-label' }, t('dash.match.resumeLabel') + ' · ' + m.resumeMatch.score), h('div', { className: 'dsh-jp-chips' }, (m.resumeMatch.topChunks || []).slice(0, 3).map((c, i) => h('span', { className: 'dsh-jp-chip', key: i }, '#' + (i + 1) + ' ' + c.heading + ' · ' + Math.round(c.similarity * 100) + '%')))) : null)
                            : null;
                        return h('div', { className: 'dsh-jp-match', key, 'data-open': isOpen ? 'true' : 'false' }, h('button', { type: 'button', className: 'dsh-jp-match-head', 'aria-expanded': isOpen, 'aria-controls': isOpen ? detailId : undefined, onClick: () => setExpanded(isOpen ? null : key) }, h('span', { className: 'dsh-jp-rank' }, '#' + m.rank), h('div', { className: 'dsh-jp-match-core' }, h('div', { className: 'dsh-jp-match-title' }, h('span', null, m.title), h('span', { className: 'dsh-jp-status-badge', 'data-tone': dashTone(m.verdict) }, t('dash.verdict.' + m.verdict)), m.status && m.status !== 'new'
                            ? h('span', { className: 'dsh-jp-status-badge', 'data-tone': dashStatusTone(m.status) }, t('dash.status.' + m.status))
                            : null), h('div', { className: 'dsh-jp-company' }, m.company), h('div', { className: 'dsh-jp-meta' }, m.salaryText ? h('span', null, m.salaryText) : null, m.city ? h('span', null, m.city) : null, h('span', null, t('dash.label.confidence') + ' ' + m.confidence + '%'))), h('div', { className: 'dsh-jp-scorebox' }, h('div', { className: 'dsh-jp-score', style: { color: dashColorVar(m.verdict) } }, String(m.score), h('span', { className: 'dsh-jp-gradebadge' }, m.grade)), h('span', { className: 'dsh-jp-match-toggle' }, t(isOpen ? 'dash.match.detailsHide' : 'dash.match.detailsShow')), h('span', { className: 'dsh-jp-chev', 'aria-hidden': true }, isOpen ? '▴' : '▾'))), h('div', { className: 'dsh-jp-quick' }, m.topReasons && m.topReasons.length ? h('span', null, h('b', null, t('dash.label.reasons') + '：'), m.topReasons[0]) : null, m.gaps && m.gaps.length ? h('span', null, h('b', null, t('dash.label.gaps') + '：'), m.gaps[0]) : null), details);
                    };
                    const matchesCard = h('div', { className: 'dsh-jp-card', key: 'matches' }, sectionTitle('06', 'dash.section.matches', t('dash.match.showCount', { shown: visible.length, total: stats.total })), h('div', { className: 'dsh-jp-toolbar' }, h('input', { type: 'search', className: 'dsh-jp-search', value: query, placeholder: t('dash.searchPlaceholder'),
                        'aria-label': t('dash.searchPlaceholder'), onChange: (event) => setQuery(event.target.value) }), filterButtons), visible.length ? visible.map(renderMatch) : h('div', { className: 'dsh-jp-note' }, t('dash.match.noMatch')));
                    body = h(React.Fragment, null, sessions.length > 1 ? h('div', { className: 'dsh-jp-plan-switch' }, h('span', null, t('dash.choosePlan') + '：'), sessions.map((item) => h('button', {
                        key: item.id, type: 'button', className: 'dsh-jp-planbtn', 'aria-pressed': item.id === active.id,
                        onClick: () => { setSelectedId(item.id); setFilter('all'); setQuery(''); setExpanded(null); },
                    }, titleOf(item.id)))) : null, h('div', { className: 'dsh-jp-planbar' }, h('span', null, t('dash.plan') + '：'), h('span', { className: 'dsh-jp-plan-title' }, titleOf(active.id)), h('span', { className: 'dsh-jp-plan-summary' }, brief ? brief.goalSummary : t('dash.noBrief')), active.id !== 'demo-session' && onOpenSession ? h('button', { type: 'button', className: 'dsh-jp-linkbtn', onClick: () => onOpenSession(active.id) }, t('dash.openSession')) : null), actionBar, profileFormPanel, planFormPanel, preferencePanel, h('div', { className: 'dsh-jp-kpis' }, kpi('dash.kpi.jobs', stats.total, 'dash.kpi.jobsHint', 'brand'), kpi('dash.kpi.apply', stats.apply, 'dash.kpi.applyHint', 'success'), kpi('dash.kpi.avg', stats.averageScore, 'dash.kpi.avgHint', 'brand'), kpi('dash.kpi.top', stats.topScore, 'dash.kpi.topHint', 'success'), kpi('dash.kpi.confidence', stats.averageConfidence + '%', 'dash.kpi.confidenceHint', 'warn'), kpi('dash.kpi.queries', stats.queriesRun, 'dash.kpi.queriesHint', 'idle')), resumeCardNode(null), h('div', { className: 'dsh-jp-grid' }, briefCard, weightsCard), h('div', { className: 'dsh-jp-three' }, distributionCard, pipelineCard, activityCard), matchesCard);
                }
                else {
                    const emptyStart = h('div', { className: 'dsh-jp-empty' }, h('div', { className: 'dsh-jp-empty-icon' }, h(DashIcon)), h('h2', { className: 'dsh-jp-empty-title' }, t('dash.emptyTitle')), h('p', { className: 'dsh-jp-empty-body' }, t('dash.emptyBody')), h('div', { className: 'dsh-jp-steps' }, [1, 2, 3, 4].map((n) => h('div', { className: 'dsh-jp-step', key: n }, h('b', null, t('dash.emptyStep' + n)), h('span', null, t('dash.emptyStep' + n + 'd'))))), h('div', { className: 'dsh-jp-formactions', style: { justifyContent: 'center' } }, h('button', { type: 'button', className: 'dsh-jp-primary', onClick: () => setDemo(true) }, t('dash.emptyDemo'))));
                    body = h(React.Fragment, null, profileFormPanel, planFormPanel, preferencePanel, resumeCardNode(emptyStart));
                }
                return h('div', { className: 'dsh-jp-dash', 'data-jobpilot-dashboard': 'true' }, h('style', null, DASH_CSS), h('div', { className: 'dsh-jp-dash-inner' }, h('header', { className: 'dsh-jp-hero' }, h('div', null, h('div', { className: 'dsh-jp-eyebrow' }, h('span', { className: 'dsh-jp-eyebrow-dot' }), t('dash.eyebrow')), h('h1', { className: 'dsh-jp-h1' }, t('dash.title')), h('p', { className: 'dsh-jp-sub' }, t('dash.subtitle'))), h('div', { className: 'dsh-jp-top-actions' }, overview && overview.demo ? h('span', { className: 'dsh-jp-demo-badge' }, t('dash.demo')) : null, h('span', { className: 'dsh-jp-updated' }, overview ? t('dash.updated', { time: dashClock(overview.generatedAt) }) : ''), h('button', { type: 'button', className: 'dsh-jp-btn', onClick: () => { if (fileRef.current)
                        fileRef.current.click(); }, disabled: busy }, t('dash.action.upload')), overview && overview.demo
                    ? h('button', { type: 'button', className: 'dsh-jp-btn', onClick: () => setDemo(false) }, t('dash.demoExit'))
                    : h('button', { type: 'button', className: 'dsh-jp-btn', onClick: refresh, disabled: loading }, loading ? t('dash.refreshing') : t('dash.refresh')))), overview && overview.demo ? h('p', { className: 'dsh-jp-demo-note' }, t('dash.demoNote')) : null, error && overview ? h('p', { className: 'dsh-jp-stale', role: 'status' }, t('dash.stale', { message: error })) : null, h('input', { ref: fileRef, type: 'file', accept: '.pdf,.docx,.txt,.md,.markdown,.json,.csv', style: { display: 'none' }, 'aria-hidden': 'true', tabIndex: -1, onChange: uploadFile }), notice ? h('p', { className: 'dsh-jp-toast', role: notice.error ? 'alert' : 'status', 'data-error': notice.error ? 'true' : 'false' }, notice.text) : null, body, h('p', { className: 'dsh-jp-footnote' }, t('dash.footnote'))));
            }
            return {
                inject: ['slots', 'locale'],
                apply(ctx) {
                    const locale = ctx.locale;
                    if (locale && typeof locale.register === 'function') {
                        ctx.effect(() => locale.register(NS, DICT));
                    }
                    const translate = locale && typeof locale.bind === 'function'
                        ? locale.bind(NS)
                        : (key) => key;
                    const openSession = (id) => {
                        try {
                            const workspace = (typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : ctx.uiWorkspace);
                            if (workspace && typeof workspace.openSession === 'function')
                                workspace.openSession(id);
                        }
                        catch { /* navigation is optional */ }
                    };
                    // Hand a prepared task to a real Agent: prefer opening a Session whose
                    // composer already holds the prompt (the user still presses Enter),
                    // and fall back to queueing the prompt into the active Session.
                    const services = {
                        startSession(prompt) {
                            const workspace = (typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : ctx.uiWorkspace);
                            if (!workspace || typeof workspace.startSession !== 'function')
                                throw new Error('startSession unavailable');
                            workspace.startSession(undefined, { prompt, whenDraftExists: 'append' });
                        },
                        async promptSession(sessionId, text) {
                            const sessions = (typeof ctx.get === 'function' ? ctx.get('sessions') : undefined);
                            if (!sessions || typeof sessions.using !== 'function')
                                throw new Error('sessions unavailable');
                            await sessions.using(sessionId, { source: 'controllerOperation' }, async (reference) => {
                                const result = await reference.binding.session.prompt([{ type: 'text', text }], 'queue');
                                if (!result.ok)
                                    throw new Error(result.error?.message || 'prompt rejected');
                            });
                        },
                    };
                    ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
                        name: 'sidebar.panellist', id: 'jobpilot', order: 30, label: () => translate('nav.title'), locale: NS,
                    }, JobPilotNavIcon));
                    ctx.slots.inject('main', () => ctx.slots.register({
                        name: 'main', key: 'jobpilot', locale: NS,
                    }, (props) => h(JobPilotDashboard, { ...props, onOpenSession: openSession, services })));
                },
            };
        },
    });
})();
