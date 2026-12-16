/**
 * JobPilot — a DeepSeek Harness plugin for turning vague job-search requests
 * into structured requirements, scoring real job descriptions, and guiding
 * computer-use work in the user's browser (BOSS 直聘 first).
 *
 * The Host half owns seven model-facing tools. The browser half (client.js)
 * adds a discoverable sidebar entry and a job-search dashboard.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import * as Engine from './lib/engine.js';
import { getGuide, JOBPILOT_SKILL, JOBPILOT_SKILL_DESCRIPTION } from './lib/handbook.js';
import { buildOverview, buildDemoOverview } from './lib/dashboard.js';
import { listSites, findSite, parseKuaishouDetail, kuaishouCuaRecipe } from './lib/sites.js';
import { getActiveResume, summarizeResume, mergeResumeIntoProfile, profileFromResume, buildResumeRecord, scoreResumeForJob } from './lib/resume.js';
import { extractResumeText } from './lib/resume-io.js';
export const name = 'jobpilot';
export const inject = ['tools'];
const NOW = () => new Date().toISOString();
const SESSION_STATUSES = [
    'new', 'shortlisted', 'contacted', 'replied', 'resume_requested', 'resume_sent',
    'applied', 'interview_scheduled', 'interviewed', 'offer', 'rejected', 'withdrawn', 'archived',
];
const APPROVAL_KINDS = ['greeting', 'application', 'resume_share', 'follow_up', 'other'];
const ADVANCED_STATUSES = new Set(['contacted', 'replied', 'resume_requested', 'resume_sent', 'applied', 'interview_scheduled', 'interviewed', 'offer']);
const TERMINAL_STATUSES = new Set(['rejected', 'withdrawn', 'archived']);
const STATUS_RANK = {
    new: 0, shortlisted: 1, contacted: 2, replied: 3, resume_requested: 4,
    resume_sent: 5, applied: 6, interview_scheduled: 7, interviewed: 8, offer: 9,
    rejected: 90, withdrawn: 91, archived: 92,
};
const OUTPUT_ANY = { type: 'object', additionalProperties: true };
function textOutput(render) {
    return { schema: OUTPUT_ANY, render };
}
function asJsonText(value) {
    try {
        return JSON.stringify(value, null, 2);
    }
    catch {
        return String(value);
    }
}
function richText(value) {
    const record = (value ?? {});
    const lead = record.message ?? record.summary;
    return lead ? `${String(lead)}\n\n${asJsonText(value)}` : asJsonText(value);
}
function resolveStateFile(config = {}) {
    if (typeof config.stateFile === 'string' && config.stateFile.trim())
        return path.resolve(config.stateFile);
    if (process.env.DSH_JOBPILOT_STATE)
        return path.resolve(process.env.DSH_JOBPILOT_STATE);
    const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh');
    return path.join(home, 'jobpilot', 'state.json');
}
/** Safe defaults: no standing authorization, every adapted site searched. */
function defaultPreferences() {
    return {
        platforms: [],
        platformMode: 'all',
        autoOutreach: false,
        autoOutreachMinScore: 80,
        autoOutreachRequireResume: true,
        autoOutreachMaxPerRun: 5,
    };
}
/** Coerce stored preferences, keeping every field inside its allowed range. */
function mergePreferences(input) {
    const base = defaultPreferences();
    const raw = (input && typeof input === 'object' ? input : {});
    const ids = Array.isArray(raw.platforms) ? raw.platforms.filter((v) => typeof v === 'string' && v.trim() !== '') : base.platforms;
    const score = Number(raw.autoOutreachMinScore);
    const cap = Number(raw.autoOutreachMaxPerRun);
    return {
        platforms: ids.map((v) => v.trim()),
        platformMode: raw.platformMode === 'selected' ? 'selected' : 'all',
        autoOutreach: raw.autoOutreach === true,
        autoOutreachMinScore: Number.isFinite(score) ? Math.max(60, Math.min(100, Math.round(score))) : base.autoOutreachMinScore,
        autoOutreachRequireResume: raw.autoOutreachRequireResume !== false,
        autoOutreachMaxPerRun: Number.isFinite(cap) ? Math.max(1, Math.min(20, Math.round(cap))) : base.autoOutreachMaxPerRun,
    };
}
class Store {
    file;
    state;
    maxJobs = 500;
    defaultLimit = 10;
    constructor(file) {
        this.file = file;
        this.state = this.load();
    }
    blank() {
        return {
            version: 1, createdAt: NOW(), updatedAt: NOW(), sessions: {}, resumes: [], activeResumeId: null,
            preferences: defaultPreferences(),
        };
    }
    load() {
        try {
            if (!fs.existsSync(this.file))
                return this.blank();
            const parsed = JSON.parse(fs.readFileSync(this.file, 'utf8'));
            if (!parsed || typeof parsed !== 'object')
                return this.blank();
            if (!parsed.sessions || typeof parsed.sessions !== 'object')
                parsed.sessions = {};
            if (!Array.isArray(parsed.resumes))
                parsed.resumes = [];
            if (typeof parsed.activeResumeId !== 'string')
                parsed.activeResumeId = null;
            parsed.preferences = mergePreferences(parsed.preferences);
            parsed.version = 1;
            return parsed;
        }
        catch (error) {
            // Keep a corrupt file for the user instead of silently deleting it.
            try {
                fs.renameSync(this.file, `${this.file}.corrupt-${Date.now()}`);
            }
            catch { /* best effort */ }
            return this.blank();
        }
    }
    save() {
        // Another plugin instance (for example after HMR reload) may have written
        // other sessions since this instance loaded. Keep those sessions when we
        // write; local state remains authoritative for sessions we already hold.
        try {
            if (fs.existsSync(this.file)) {
                const disk = JSON.parse(fs.readFileSync(this.file, 'utf8'));
                for (const [id, session] of Object.entries(disk?.sessions ?? {})) {
                    if (!this.state.sessions[id])
                        this.state.sessions[id] = session;
                }
            }
        }
        catch { /* a corrupt file is handled by load(); never block a good save */ }
        this.state.updatedAt = NOW();
        const dir = path.dirname(this.file);
        fs.mkdirSync(dir, { recursive: true });
        const tmp = `${this.file}.${process.pid}.${Date.now()}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf8');
        try {
            fs.renameSync(tmp, this.file);
        }
        catch (error) {
            fs.writeFileSync(this.file, JSON.stringify(this.state, null, 2), 'utf8');
            try {
                fs.unlinkSync(tmp);
            }
            catch { /* best effort */ }
        }
    }
    /** The JobPilot workspace that belongs to the calling agent session. */
    session(exec) {
        const id = exec?.agent?.id ? String(exec.agent.id) : null;
        if (!id)
            throw new Error('JobPilot tools require an owning agent session.');
        let s = this.state.sessions[id];
        if (!s) {
            s = {
                createdAt: NOW(), updatedAt: NOW(), profile: null, brief: null,
                jobs: [], statuses: {}, approvals: [], events: [], searchLog: [],
            };
            this.state.sessions[id] = s;
        }
        const mutable = s;
        for (const key of ['jobs', 'approvals', 'events', 'searchLog'])
            if (!Array.isArray(mutable[key]))
                mutable[key] = [];
        if (!s.statuses || typeof s.statuses !== 'object')
            s.statuses = {};
        s.updatedAt = NOW();
        return s;
    }
    event(s, type, summary) {
        s.events.push({ at: NOW(), type, summary: String(summary).slice(0, 500) });
        if (s.events.length > 200)
            s.events = s.events.slice(-200);
    }
    saveWithEvent(s, type, summary) {
        this.event(s, type, summary);
        this.save();
    }
}
function requireString(value, label) {
    if (typeof value !== 'string' || !value.trim())
        throw new Error(`${label} must be a non-empty string.`);
    return value.trim();
}
function cleanJobId(value) {
    return typeof value === 'string' ? value.trim() : '';
}
function clean(value) {
    return String(value ?? '').trim();
}
function unionArrays(a, b) {
    return [...new Set([...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])])];
}
/** Re-ingesting a card-level record must never erase a previously captured full JD. */
function mergeJob(old, incoming) {
    const merged = { ...old };
    const oldRecord = old;
    for (const [key, value] of Object.entries(incoming)) {
        if (Array.isArray(value)) {
            merged[key] = unionArrays(oldRecord[key], value);
        }
        else if (typeof value === 'string') {
            if (value.trim() !== '')
                merged[key] = value;
        }
        else if (typeof value === 'number') {
            if (Number.isFinite(value))
                merged[key] = value;
        }
        else if (value !== null && value !== undefined) {
            merged[key] = value;
        }
    }
    if (!incoming.source || incoming.source === 'unknown')
        merged.source = old.source ?? merged.source;
    merged.id = old.id;
    merged.firstSeenAt = old.firstSeenAt ?? old.addedAt ?? merged.firstSeenAt;
    merged.addedAt = old.addedAt ?? old.firstSeenAt ?? merged.addedAt;
    return merged;
}
function findJob(s, jobId) {
    return s.jobs.find(j => j.id === jobId);
}
function trackFor(s, jobId) {
    return s.statuses[jobId] ?? null;
}
function ensureTrack(s, jobId) {
    if (!s.statuses[jobId]) {
        s.statuses[jobId] = { jobId, status: 'new', note: '', nextFollowUpAt: null, createdAt: NOW(), updatedAt: NOW(), history: [] };
    }
    return s.statuses[jobId];
}
function moveStatus(s, jobId, status, note) {
    const t = ensureTrack(s, jobId);
    if (status && status !== t.status) {
        t.history.push({ at: NOW(), from: t.status, to: status, note: typeof note === 'string' ? note : '' });
        t.status = status;
    }
    if (typeof note === 'string' && note.trim())
        t.note = note.trim();
    t.updatedAt = NOW();
    return t;
}
/** The profile matching uses: the saved profile merged with the active resume. */
function profileFor(state, s) {
    const resume = getActiveResume(state);
    return resume ? mergeResumeIntoProfile(s.profile, resume) : s.profile;
}
function statsFor(s, profile = s.profile) {
    const scores = s.jobs.map(j => Engine.scoreJob(j, profile, s.brief));
    const base = Engine.summarizeMatches(scores);
    const byStatus = {};
    for (const j of s.jobs) {
        const status = s.statuses[j.id]?.status ?? 'new';
        byStatus[status] = (byStatus[status] || 0) + 1;
    }
    const live = new Set(s.jobs.map(j => j.id));
    const approvals = { pending: 0, confirmed: 0, sent: 0, cancelled: 0 };
    for (const a of s.approvals)
        if (live.has(a.jobId))
            approvals[a.status] = (approvals[a.status] || 0) + 1;
    return { ...base, byStatus, approvals, queriesRun: new Set(s.searchLog.map(x => x.query)).size };
}
function profileSchema() {
    return {
        type: 'object',
        additionalProperties: true,
        description: '职业档案。只传要更新的字段（action=save 时与旧档案合并）。',
        properties: {
            rawDescription: { type: 'string', description: '用户的职业描述/简历摘要原文，越具体越好。' },
            desiredRoles: { type: 'array', items: { type: 'string' }, description: '目标岗位名称，如 前端开发工程师。' },
            currentTitle: { type: 'string', description: '当前或最近岗位，如 Java开发工程师。' },
            yearsExperience: { type: 'number', description: '相关工作年限。' },
            skills: { type: 'array', items: { type: 'string' }, description: '技能/工具列表。' },
            strengths: { type: 'array', items: { type: 'string' }, description: '优势亮点。' },
            achievements: { type: 'array', items: { type: 'string' }, description: '可验证的量化成果。' },
            education: { type: 'string', description: '最高学历，如 本科。' },
            certificates: { type: 'array', items: { type: 'string' } },
            cities: { type: 'array', items: { type: 'string' }, description: '期望城市；远程可写 远程。' },
            workModes: { type: 'array', items: { type: 'string' }, description: 'onsite / hybrid / remote，可写中文。' },
            minMonthlySalaryK: { type: 'number', description: '最低可接受税前月薪，单位 K（千元/月），如 25。' },
            targetMonthlySalaryK: { type: 'number', description: '期望月薪，单位 K。' },
            companyPreferences: { type: 'array', items: { type: 'string' }, description: '公司偏好，如 大厂、国企、外企、稳定。' },
            industries: { type: 'array', items: { type: 'string' } },
            avoid: { type: 'array', items: { type: 'string' }, description: '排除的岗位方向。' },
            dealbreakers: { type: 'array', items: { type: 'string' }, description: '绝对红线，如 不加班、不出差。' },
            notes: { type: 'string' },
            jobType: { type: 'string', description: '全职/实习/兼职。' },
        },
    };
}
function jobSchema() {
    return {
        type: 'object',
        additionalProperties: true,
        description: '从招聘页面读到的岗位。title 与 company 必填；尽量填完整原文以提高置信度。',
        properties: {
            id: { type: 'string', description: '可选；不传则用 url 或 公司|岗位|城市 自动生成。' },
            source: { type: 'string', description: '来源站点，优先写 boss。' },
            url: { type: 'string' },
            title: { type: 'string' },
            company: { type: 'string' },
            city: { type: 'string' },
            district: { type: 'string' },
            salaryText: { type: 'string', description: '原文，如 15-25K·14薪。' },
            salaryMinK: { type: 'number' },
            salaryMaxK: { type: 'number' },
            salaryMonths: { type: 'number' },
            experienceText: { type: 'string', description: '原文，如 3-5年。' },
            education: { type: 'string', description: '原文，如 本科。' },
            description: { type: 'string', description: '完整 JD/任职要求原文或要点；不要写入推断。' },
            tags: { type: 'array', items: { type: 'string' }, description: '职位卡片标签。' },
            benefits: { type: 'array', items: { type: 'string' } },
            requiredSkills: { type: 'array', items: { type: 'string' }, description: '可选的明确技能要求；缺省时从 tags+description 自动抽取。' },
            companyType: { type: 'string' },
            companySize: { type: 'string' },
            companyStage: { type: 'string' },
            industry: { type: 'string' },
            workMode: { type: 'string' },
            recruiterActive: { type: 'string' },
            postedAt: { type: 'string' },
            query: { type: 'string', description: '这条岗位来自哪个搜索词。' },
        },
        required: ['title', 'company'],
    };
}
function makeProfileTool(store) {
    return {
        name: 'jobpilot_profile',
        host: 'independent',
        description: '管理 JobPilot 求职助手的职业档案（用户职业描述、目标岗位、技能、年限、学历、期望城市、薪资、红线）。开始求职时先 get；用户给出或补充职业描述时 save。只保存用户说过的信息，不要编造。',
        parameters: {
            type: 'object', additionalProperties: false,
            properties: {
                action: { type: 'string', enum: ['save', 'get', 'clear'], description: 'save=保存/更新（可只传变化字段）；get=读取并看完整度；clear=清除。' },
                profile: profileSchema(),
                replace: { type: 'boolean', description: 'true 时用这份档案整体替换旧档案；默认合并。' },
            },
            required: ['action'],
        },
        output: textOutput((_args, value) => [{ type: 'text', text: richText(value) }]),
        execute(args, exec) {
            const s = store.session(exec);
            const action = args?.action;
            if (action === 'get') {
                const activeResume = getActiveResume(store.state);
                const effective = s.profile ?? (activeResume ? profileFromResume(activeResume) : null);
                const readiness = Engine.profileReadiness(effective ?? {});
                const value = { ok: true, exists: !!effective, derivedFromResume: !s.profile && !!effective, profile: effective, readiness: readiness, message: effective ? `职业档案已加载${!s.profile && activeResume ? '（来自已上传简历）' : ''}，完整度 ${readiness.score}%.` : '还没有职业档案。请先收集用户职业描述、目标岗位、城市、技能、年限与薪资信息。' };
                return value;
            }
            if (action === 'clear') {
                s.profile = null;
                store.saveWithEvent(s, 'profile.clear', 'cleared profile');
                return { ok: true, cleared: true, message: '职业档案已清除。' };
            }
            if (action !== 'save')
                throw new Error('action must be save, get, or clear.');
            const incomingProfile = args.profile;
            if (!incomingProfile || typeof incomingProfile !== 'object' || Array.isArray(incomingProfile))
                throw new Error('profile object is required for action=save.');
            const old = s.profile ?? Engine.normalizeProfile({});
            const merged = args.replace ? incomingProfile : { ...old, ...incomingProfile };
            s.profile = Engine.normalizeProfile(merged);
            const activeResumeForSave = getActiveResume(store.state);
            if (activeResumeForSave)
                s.profile = mergeResumeIntoProfile(s.profile, activeResumeForSave);
            const readiness = Engine.profileReadiness(s.profile);
            store.saveWithEvent(s, 'profile.save', `profile saved (readiness ${readiness.score}%)`);
            return {
                ok: true, saved: true, profile: s.profile, readiness,
                message: `职业档案已保存。完整度 ${readiness.score}%。` + (readiness.missing.length ? ` 还可补充：${readiness.missing.map(m => m.question).join(' ')}` : ''),
            };
        },
    };
}
function makePlanTool(store) {
    return {
        name: 'jobpilot_plan',
        host: 'independent',
        description: '把用户模糊的求职指令 + 职业档案转化为可执行的详细求职需求（SearchBrief）：目标岗位族、多条搜索词、城市/办公方式、薪资底线、红线、评分权重、待确认问题与假设。action=create 时 requestText 必须原样引用用户的话；先复述给用户确认，再 action=confirm（填用户确认原话 userQuote）。action=get 读取已有需求，clear 清除。',
        parameters: {
            type: 'object', additionalProperties: false,
            properties: {
                action: { type: 'string', enum: ['create', 'get', 'confirm', 'clear'] },
                requestText: { type: 'string', description: 'create 必填：用户原始、模糊的求职说法（不要先替他润色）。' },
                overrides: {
                    type: 'object', additionalProperties: true,
                    description: '可选：用户已明确的覆盖项 desiredRoles(string[]), cities(string[]), workModes(string[]), minMonthlySalaryK(number), targetMonthlySalaryK(number), dealbreakers(string[]), exclude(string[]), mustHave(string[]), roleFamily(如 frontend)。',
                },
                userQuote: { type: 'string', description: 'confirm 必填：用户明确确认需求的原话。' },
            },
            required: ['action'],
        },
        output: textOutput((_args, value) => [{ type: 'text', text: richText(value) }]),
        execute(args, exec) {
            const s = store.session(exec);
            const action = args?.action;
            if (action === 'get') {
                const ready = !!s.brief;
                return { ok: true, exists: ready, brief: s.brief, summary: ready ? Engine.formatBrief(s.brief) : '还没有求职需求。请调用 jobpilot_plan action=create，requestText 引用用户原话。' };
            }
            if (action === 'clear') {
                s.brief = null;
                store.saveWithEvent(s, 'plan.clear', 'cleared search brief');
                return { ok: true, cleared: true, summary: '求职需求已清除。' };
            }
            if (action === 'confirm') {
                if (!s.brief)
                    throw new Error('没有可确认的求职需求，请先 action=create。');
                const quote = requireString(args.userQuote, 'userQuote');
                s.brief.confirmation = { confirmed: true, confirmedAt: NOW(), userQuote: quote.slice(0, 300), note: '用户已明确确认这份结构化需求。' };
                store.saveWithEvent(s, 'plan.confirm', 'brief confirmed by user');
                return { ok: true, brief: s.brief, summary: `已记录用户确认并锁定需求。\n${Engine.formatBrief(s.brief)}` };
            }
            if (action !== 'create')
                throw new Error('action must be create, get, confirm, or clear.');
            const requestText = requireString(args.requestText, 'requestText');
            // Create is allowed before the profile is complete: the brief reports its own gaps.
            const brief = Engine.createBrief({ requestText, profile: profileFor(store.state, s), overrides: args.overrides ?? {} });
            if (!s.profile)
                brief.assumptions.push('尚未保存职业档案：先收集用户职业描述并用 jobpilot_profile action=save 保存，再重新创建或确认需求。');
            s.brief = brief;
            store.saveWithEvent(s, 'plan.create', `brief created: ${brief.goalSummary}`);
            return {
                ok: true, brief, summary: Engine.formatBrief(brief),
                needsUserConfirmation: true,
                next: '把 goalSummary、assumptions 和最高优先级的 questions 用简洁中文复述给用户，请其确认或补充。用户明确确认后才调用 jobpilot_plan action=confirm（userQuote 引用用户原话）。',
            };
        },
    };
}
function matchResults(s, args, store) {
    const limit = Number.isFinite(Number(args?.limit)) ? Math.max(1, Math.min(50, Number(args?.limit))) : (store?.defaultLimit ?? 10);
    const minScore = Number.isFinite(Number(args?.minScore)) ? Number(args?.minScore) : 0;
    const detail = args?.detail === 'full' ? 'full' : 'summary';
    const profile = profileFor(store.state, s);
    const resume = getActiveResume(store.state);
    const all = s.jobs.map(j => {
        const match = Engine.scoreJob(j, profile, s.brief);
        const resumeMatch = resume ? scoreResumeForJob(resume, j) : null;
        return { ...match, jobId: j.id, ...(resumeMatch ? { resumeMatch } : {}) };
    });
    const sorted = all.filter(x => x.score >= minScore).sort((a, b) => b.score - a.score || b.confidence - a.confidence);
    const results = sorted.slice(0, limit).map(x => {
        const status = s.statuses[x.jobId]?.status ?? 'new';
        if (detail === 'full')
            return { ...x, status };
        // `summary` deliberately omits the per-dimension breakdown to save tokens.
        const { dimensions, weights, ...summary } = x;
        return { ...summary, status };
    });
    return { total: s.jobs.length, matched: sorted.length, stats: statsFor(s, profile), results };
}
function makeMatchTool(store) {
    return {
        name: 'jobpilot_match',
        host: 'independent',
        description: '录入并分析岗位 JD 的匹配度。action=ingest 接受一条或多条真实岗位（title/company 必填，尽量带完整 description、salaryText、experienceText、education、tags、source、url）；返回 0–100 分、S/A/B/C/D 等级、逐维度加权分、匹配亮点、缺口、置信度。action=rank 重排已有岗位；get 看单条完整解析；list 看列表；remove/clear 维护。匹配分是证据相似度，不是录取概率。',
        parameters: {
            type: 'object', additionalProperties: false,
            properties: {
                action: { type: 'string', enum: ['ingest', 'rank', 'get', 'list', 'remove', 'clear'] },
                jobs: { type: 'array', items: jobSchema(), description: 'ingest 时传入从页面读到的岗位列表；一次可多条。' },
                job: jobSchema(),
                jobId: { type: 'string', description: 'get/remove 的目标。' },
                query: { type: 'string', description: 'ingest 时可传：这批岗位来自哪个搜索词，用于记录搜索覆盖。' },
                limit: { type: 'number', description: '返回前多少条，默认 10（1–50）。' },
                minScore: { type: 'number', description: '只返回 >= 此分数的结果。' },
                detail: { type: 'string', enum: ['summary', 'full'], description: 'summary 省 token；full 带 8 个维度的权重/得分/理由。' },
            },
            required: ['action'],
        },
        output: textOutput((_args, value) => [{ type: 'text', text: richText(value) }]),
        execute(args, exec) {
            const s = store.session(exec);
            const action = args?.action;
            if (action === 'ingest') {
                const rawJobs = Array.isArray(args.jobs) ? args.jobs : (args.job ? [args.job] : []);
                if (!rawJobs.length)
                    throw new Error('action=ingest 需要 jobs 数组（或 job 单条）。');
                const invalid = [];
                let added = 0;
                let updated = 0;
                const at = NOW();
                for (let i = 0; i < rawJobs.length; i++) {
                    const raw = rawJobs[i];
                    try {
                        const j = Engine.normalizeJob(raw);
                        if (!j.title || !j.company) {
                            invalid.push({ index: i, error: 'title 和 company 必填' });
                            continue;
                        }
                        if (args.query && !j.query)
                            j.query = String(args.query).trim();
                        if (!j.id)
                            j.id = Engine.jobIdFor(j);
                        const oldIndex = s.jobs.findIndex(x => x.id === j.id);
                        if (oldIndex >= 0) {
                            const old = s.jobs[oldIndex];
                            const merged = mergeJob(old, j);
                            merged.updatedAt = at;
                            s.jobs[oldIndex] = merged;
                            updated++;
                        }
                        else {
                            s.jobs.push({ ...j, firstSeenAt: at, addedAt: at, updatedAt: at });
                            added++;
                        }
                    }
                    catch (error) {
                        invalid.push({ index: i, error: String(error?.message ?? error) });
                    }
                }
                if (args.query) {
                    s.searchLog.push({ at, query: String(args.query).trim(), submitted: rawJobs.length, newCount: added });
                    if (s.searchLog.length > 100)
                        s.searchLog = s.searchLog.slice(-100);
                }
                const maxJobs = store.maxJobs ?? 500;
                if (s.jobs.length > maxJobs) {
                    s.jobs = s.jobs.slice(-maxJobs);
                    const kept = new Set(s.jobs.map(j => j.id));
                    for (const id of Object.keys(s.statuses))
                        if (!kept.has(id))
                            delete s.statuses[id];
                    s.approvals = s.approvals.filter(a => kept.has(a.jobId));
                }
                store.saveWithEvent(s, 'match.ingest', `ingest: ${added} new, ${updated} updated, ${invalid.length} invalid`);
                const out = matchResults(s, args, store);
                return {
                    ok: true, action: 'ingest', accepted: added + updated, added, updated, invalid: invalid.slice(0, 20),
                    ...out,
                    summary: `已录入 ${added + updated} 条岗位（新增 ${added}，更新 ${updated}，无效 ${invalid.length}）。共 ${out.total} 条，符合条件 ${out.matched} 条。`,
                    next: out.total ? '先看 results 的高分岗位与 topReasons/gaps/confidence；需要完整维度时用 action=get 或 detail=full。' : '还没有岗位。请用 cua_run_code 在浏览器搜索结果里读取岗位，再用 ingest 入库。',
                };
            }
            if (action === 'rank' || action === 'list') {
                const out = matchResults(s, args, store);
                return { ok: true, action, ...out, summary: `共 ${out.total} 条岗位，当前筛选下 ${out.matched} 条；平均分 ${out.stats.averageScore}。` };
            }
            if (action === 'get') {
                const id = cleanJobId(args.jobId);
                const job = findJob(s, id);
                if (!job)
                    throw new Error(`找不到岗位 ${id || '(空 jobId)'}。先用 action=list 或 rank 看 id。`);
                const match = Engine.scoreJob(job, profileFor(store.state, s), s.brief);
                return { ok: true, action: 'get', job, status: s.statuses[id] ?? null, match, summary: match.summary };
            }
            if (action === 'remove') {
                const id = cleanJobId(args.jobId);
                const n = s.jobs.length;
                s.jobs = s.jobs.filter(j => j.id !== id);
                if (s.jobs.length === n)
                    throw new Error(`找不到岗位 ${id}。`);
                delete s.statuses[id];
                store.saveWithEvent(s, 'match.remove', `removed ${id}`);
                return { ok: true, action: 'remove', removed: 1, summary: `已移除岗位 ${id}。` };
            }
            if (action === 'clear') {
                s.jobs = [];
                s.statuses = {};
                s.searchLog = [];
                store.saveWithEvent(s, 'match.clear', 'cleared jobs');
                return { ok: true, action: 'clear', summary: '已清空岗位池与状态。' };
            }
            throw new Error('action must be ingest, rank, get, list, remove, or clear.');
        },
    };
}
function makeTrackTool(store) {
    return {
        name: 'jobpilot_track',
        host: 'independent',
        description: 'JobPilot 的求职进度与“发送前确认”台账。request_approval 生成原文草稿等待用户确认；只有用户明确确认后才能 confirm_approval（userQuote 引用用户原话），操作成功并验证后 record_sent（必须带 evidence）。还可用 update 改状态（进展到 contacted/replied/resume_requested/resume_sent/applied/interview_scheduled/interviewed/offer 需要已有 sent 审批；用户明确告知已自行联系或投递时传 manualOutreach=true 并在 note 写明）、list 看进度、report 生成 Markdown 报告。没 confirmed 的 approval 不能 record_sent。',
        parameters: {
            type: 'object', additionalProperties: false,
            properties: {
                action: { type: 'string', enum: ['update', 'list', 'request_approval', 'confirm_approval', 'record_sent', 'report'] },
                jobId: { type: 'string' },
                status: { type: 'string', enum: SESSION_STATUSES, description: 'update 时的新状态。' },
                note: { type: 'string' },
                nextFollowUpAt: { type: 'string', description: '可选：下次跟进日期/时间。' },
                approvalId: { type: 'string' },
                kind: { type: 'string', enum: APPROVAL_KINDS, description: 'request_approval 的动作类型，默认 greeting。' },
                text: { type: 'string', description: 'request_approval 要展示给用户确认的完整原文。' },
                userQuote: { type: 'string', description: 'confirm_approval：用户明确表示同意的原话。' },
                evidence: { type: 'string', description: 'record_sent：发送后在页面上看到的证据。' },
                manualOutreach: { type: 'boolean', description: 'update：仅当用户明确说 ta 已自行联系/投递时设 true，用于标注人工记录（不是 JobPilot 审批）。' },
            },
            required: ['action'],
        },
        output: textOutput((_args, value) => [{ type: 'text', text: value.report ?? richText(value) }]),
        execute(args, exec) {
            const s = store.session(exec);
            const action = args?.action;
            if (action === 'list') {
                const listProfile = profileFor(store.state, s);
                const rows = s.jobs.map(j => {
                    const st = s.statuses[j.id] ?? { status: 'new' };
                    const m = Engine.scoreJob(j, listProfile, s.brief);
                    return { jobId: j.id, title: j.title, company: j.company, city: j.city, salaryText: j.salaryText, score: m.score, grade: m.grade, verdict: m.verdict, status: st.status, note: st.note ?? '', nextFollowUpAt: st.nextFollowUpAt ?? null };
                }).sort((a, b) => b.score - a.score);
                return { ok: true, action: 'list', rows, stats: statsFor(s, listProfile), summary: `进度列表：${rows.length} 条岗位，${rows.filter(r => r.status !== 'new').length} 条已推进。` };
            }
            if (action === 'update') {
                const jobId = cleanJobId(args.jobId);
                const job = findJob(s, jobId);
                if (!job)
                    throw new Error(`找不到岗位 ${jobId || '(空 jobId)'}。`);
                if (args.status && !SESSION_STATUSES.includes(args.status))
                    throw new Error(`未知状态：${args.status}`);
                const hasSentApproval = s.approvals.some(a => a.jobId === jobId && a.status === 'sent');
                if (args.status && ADVANCED_STATUSES.has(args.status) && !hasSentApproval && args.manualOutreach !== true) {
                    throw new Error(`${args.status} 需要已有 sent 审批记录；请走 record_sent，或在用户明确告知已自行联系/投递时传 manualOutreach:true（在 note 写明）。`);
                }
                const t = moveStatus(s, jobId, args.status, args.note);
                if (typeof args.nextFollowUpAt === 'string')
                    t.nextFollowUpAt = args.nextFollowUpAt;
                if (args.manualOutreach === true && args.status && ADVANCED_STATUSES.has(args.status))
                    t.manualOutreach = true;
                store.saveWithEvent(s, 'track.update', `${jobId} -> ${t.status}`);
                return { ok: true, action: 'update', status: t, summary: `已更新 ${job.title} 的进度为 ${t.status}。` };
            }
            if (action === 'request_approval') {
                const jobId = cleanJobId(args.jobId);
                const job = findJob(s, jobId);
                if (!job)
                    throw new Error(`找不到岗位 ${jobId || '(空 jobId)'}。`);
                const text = requireString(args.text, 'text');
                const kind = args.kind || 'greeting';
                if (!APPROVAL_KINDS.includes(kind))
                    throw new Error(`未知 kind：${kind}`);
                // Standing authorization: the user may have explicitly allowed JobPilot
                // to greet and apply without a per-job ask when the match is strong.
                // It still requires a scored job, a resume, and the run cap, and it is
                // recorded as its own approval so every send stays auditable.
                const prefs = mergePreferences(store.state.preferences);
                const matchForGate = Engine.scoreJob(job, profileFor(store.state, s), s.brief);
                const qualifying = prefs.autoOutreach
                    && matchForGate.score >= prefs.autoOutreachMinScore
                    && (!prefs.autoOutreachRequireResume || !!getActiveResume(store.state))
                    && s.approvals.filter(a => a.auto === true).length < prefs.autoOutreachMaxPerRun;
                const usePreAuth = qualifying && (args.preAuthorized === true || kind === 'application');
                const approval = {
                    id: `apr-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
                    jobId, kind, text, status: 'pending', createdAt: NOW(),
                };
                if (usePreAuth) {
                    approval.status = 'confirmed';
                    approval.auto = true;
                    approval.confirmedAt = NOW();
                    approval.userQuote = `常设授权：匹配度 ${matchForGate.score} ≥ ${prefs.autoOutreachMinScore}，阈值内自动沟通`;
                    approval.note = '站立授权自动确认（可在设置中关闭）';
                }
                s.approvals.push(approval);
                store.saveWithEvent(s, 'approval.request', `${approval.id} for ${jobId} (${kind})${usePreAuth ? ' [pre-authorized]' : ''}`);
                if (usePreAuth) {
                    return {
                        ok: true, action: 'request_approval', approval, preAuthorized: true,
                        summary: `${job.title} 匹配度 ${matchForGate.score} 分，达到你设置的常设授权阈值 ${prefs.autoOutreachMinScore}，已自动记为“已确认”（${approval.id}），可直接操作并 record_sent。\n原文：\n${text}\n仍请不要批量连发，单次最多 ${prefs.autoOutreachMaxPerRun} 条；遇到登录/验证码停下来让用户处理。`,
                    };
                }
                return {
                    ok: true, action: 'request_approval', approval, preAuthorized: false,
                    summary: `待用户确认（${approval.id}）：\n${text}\n请把这段原文展示给用户，并问“确认发送吗？”。同时说明：点击“立即沟通”等按钮可能还会发送平台默认招呼语/微简历。用户明确同意之前不要发送。`,
                };
            }
            if (action === 'confirm_approval') {
                const id = cleanJobId(args.approvalId);
                const a = s.approvals.find(x => x.id === id);
                if (!a)
                    throw new Error(`找不到 approval ${id || '(空 approvalId)'}。`);
                if (a.status !== 'pending')
                    throw new Error(`approval ${id} 状态为 ${a.status}，只有 pending 才能确认。`);
                const quote = requireString(args.userQuote, 'userQuote');
                a.status = 'confirmed';
                a.confirmedAt = NOW();
                a.userQuote = quote.slice(0, 300);
                store.saveWithEvent(s, 'approval.confirm', `${id} confirmed: ${quote.slice(0, 80)}`);
                return { ok: true, action: 'confirm_approval', approval: a, summary: `已记录用户同意（${id}）：${quote}` };
            }
            if (action === 'record_sent') {
                const id = cleanJobId(args.approvalId);
                const a = s.approvals.find(x => x.id === id);
                if (!a)
                    throw new Error(`找不到 approval ${id || '(空 approvalId)'}。`);
                if (a.status !== 'confirmed')
                    throw new Error(`approval ${id} 状态为 ${a.status}，需要先 confirm_approval（得到用户明确同意）。`);
                if (!findJob(s, a.jobId))
                    throw new Error('审批对应的岗位已不存在。');
                const evidence = requireString(args.evidence, 'evidence');
                a.status = 'sent';
                a.sentAt = NOW();
                a.evidence = evidence.slice(0, 1000);
                const nextStatus = a.kind === 'greeting' ? 'contacted' : a.kind === 'application' ? 'applied' : a.kind === 'resume_share' ? 'resume_sent' : a.kind === 'follow_up' ? undefined : undefined;
                const before = s.statuses[a.jobId]?.status;
                let t = s.statuses[a.jobId] ?? ensureTrack(s, a.jobId);
                if (nextStatus && !TERMINAL_STATUSES.has(before) && (STATUS_RANK[nextStatus] ?? -1) > (STATUS_RANK[before] ?? -1)) {
                    t = moveStatus(s, a.jobId, nextStatus, args.note);
                    t.source = 'approval';
                }
                store.saveWithEvent(s, 'approval.sent', `${id} sent`);
                return { ok: true, action: 'record_sent', approval: a, status: t, summary: `已记录发送（${id}）。当前进度：${t.status}。` };
            }
            if (action === 'report') {
                const reportProfile = profileFor(store.state, s);
                const rows = s.jobs.map(j => ({ j, m: Engine.scoreJob(j, reportProfile, s.brief), st: s.statuses[j.id] ?? { status: 'new' } }));
                const ranked = rows.slice().sort((a, b) => b.m.score - a.m.score);
                const st = statsFor(s, reportProfile);
                const lines = [];
                lines.push('# JobPilot 求职进展报告');
                lines.push(`生成时间：${NOW()}`);
                lines.push(`求职需求：${s.brief?.goalSummary ?? '尚未创建'}`);
                if (s.brief)
                    lines.push(`需求确认：${s.brief.confirmation?.confirmed ? '已确认' : '待确认'}；完整度：${s.brief.completeness}%`);
                lines.push(`岗位池：${st.total} 条；平均分 ${st.averageScore}；最高分 ${st.topScore}`);
                lines.push(`评级：推荐 ${st.apply} / 可考虑 ${st.consider} / 待核实 ${st.verify} / 不建议 ${st.skip}`);
                lines.push(`搜索覆盖：${st.queriesRun} 个查询词；审批：pending ${st.approvals.pending ?? 0} / confirmed ${st.approvals.confirmed ?? 0} / sent ${st.approvals.sent ?? 0}`);
                lines.push('');
                lines.push('## 优先岗位 Top 8');
                if (!ranked.length)
                    lines.push('- 暂无岗位。');
                ranked.slice(0, 8).forEach((r, i) => {
                    lines.push(`${i + 1}. **${r.j.title}** @ ${r.j.company} — ${r.m.score} 分（${r.m.grade}·${r.m.verdict}）[${r.st.status}${r.st.manualOutreach ? '·手动记录' : ''}] ${r.j.salaryText ?? ''}`);
                    if (r.m.topReasons?.[0])
                        lines.push(`   - 亮点：${r.m.topReasons[0]}`);
                    if (r.m.gaps?.[0])
                        lines.push(`   - 缺口：${r.m.gaps[0]}`);
                    if (r.m.confidence < 45)
                        lines.push('   - 置信度低，需人工核实 JD');
                });
                lines.push('');
                lines.push('## 全部状态');
                const groups = {};
                for (const r of rows)
                    (groups[r.st.status] ??= []).push(r.j.title + ' @ ' + r.j.company);
                if (!Object.keys(groups).length)
                    lines.push('- 暂无');
                for (const [status, names] of Object.entries(groups))
                    lines.push(`- ${status}：${names.join('；')}`);
                lines.push('');
                lines.push('## 待确认审批');
                const pending = s.approvals.filter(a => a.status === 'pending');
                if (!pending.length)
                    lines.push('- 无');
                for (const a of pending)
                    lines.push(`- ${a.id} → ${a.jobId} (${a.kind})：${a.text}`);
                const report = lines.join('\n');
                return { ok: true, action: 'report', report, stats: st, generatedAt: NOW(), summary: `报告已生成：${st.total} 个岗位，推荐 ${st.apply}。` };
            }
            throw new Error('action must be update, list, request_approval, confirm_approval, record_sent, or report.');
        },
    };
}
function makeGuideTool() {
    return {
        name: 'jobpilot_guide',
        host: 'independent',
        description: '读取 JobPilot 的 computer use 操作手册：overview=完整流程，search=如何用 cua_run_code 在浏览器搜索 BOSS 直聘并读 JD，outreach=确认后沟通投递与话术，safety=合规与安全边界。开始执行求职流程前先读 overview；要做 CUA 前读 search。',
        parameters: {
            type: 'object', additionalProperties: false,
            properties: { section: { type: 'string', enum: ['overview', 'search', 'kuaishou', 'outreach', 'safety', 'all'] } },
            required: ['section'],
        },
        output: textOutput((_args, value) => [{ type: 'text', text: value.text }]),
        execute(args) {
            const section = args?.section || 'overview';
            return { section, text: getGuide(section) };
        },
    };
}
function makeSiteTool() {
    return {
        name: 'jobpilot_site',
        host: 'independent',
        description: 'JobPilot 的站点适配与 Computer Use 操作配方：list 列出已适配站点（BOSS直聘、快手招聘、猎聘、智联、前程无忧、LinkedIn）；get 看某站点的入口/详情字段/投递注意；match 从 URL 识别站点；recipe 返回可直接在 cua_run_code 的页面操作模板（快手社招详情）；parse 把快手招聘详情页可见文字解析成 jobpilot_match 可入库的 job（title/company/city/experienceText/education/tags/description）。',
        parameters: {
            type: 'object', additionalProperties: false,
            properties: {
                action: { type: 'string', enum: ['list', 'get', 'match', 'recipe', 'parse'] },
                site: { type: 'string', description: '站点 id（如 kuaishou、boss）或名称。' },
                url: { type: 'string', description: '岗位/站点 URL；match/get/parse 可用。' },
                text: { type: 'string', description: 'parse：快手招聘详情页可见文字（复制全文或截图读出的文字）。' },
            },
            required: ['action'],
        },
        output: textOutput((_args, value) => [{ type: 'text', text: richText(value) }]),
        execute(args) {
            const action = args?.action;
            if (action === 'list') {
                const sites = listSites();
                return { ok: true, sites, summary: `已适配 ${sites.length} 个站点：${sites.map(s => s.name).join('、')}。` };
            }
            if (action === 'get' || action === 'match') {
                const found = findSite(args?.site || args?.url || '');
                if (action === 'match')
                    return { ok: !!found, site: found ? { id: found.id, name: found.name, entry: found.entry, summary: found.summary } : null, summary: found ? `URL 识别为 ${found.name}。` : '未识别站点。' };
                if (!found)
                    throw new Error('未知站点。先用 jobpilot_site action=list 看可用 id。');
                const out = { ok: true, site: found };
                if (found.id === 'kuaishou')
                    out.cuaRecipe = kuaishouCuaRecipe(args?.url);
                return { ...out, summary: `${found.name}：${found.summary}` };
            }
            if (action === 'recipe') {
                const found = findSite(args?.site || args?.url || 'kuaishou');
                if (!found)
                    throw new Error('未知站点。');
                if (found.id === 'kuaishou')
                    return { ok: true, site: found.id, code: kuaishouCuaRecipe(args?.url), summary: '快手招聘社招详情页的 cua_run_code 操作模板如下（用真实 Chrome 窗口对象执行）。' };
                return { ok: true, site: found.id, summary: `${found.name}没有可用的预置脚本；按 jobpilot_guide 的 search 章节，用 cua_run_code 读可见页面。` };
            }
            if (action === 'parse') {
                const text = requireString(args?.text, 'text');
                const parsed = parseKuaishouDetail(text, args?.url || '');
                return { ...parsed, summary: parsed.ok ? `已解析快手岗位：${parsed.job.title}（${parsed.job.city} · ${parsed.job.experienceText}）。下一步 jobpilot_match action=ingest job:...` : `解析缺少字段：${parsed.missing.join('、')}。` };
            }
            throw new Error('action must be list, get, match, recipe, or parse.');
        },
    };
}
function makeResumeTool(store) {
    const active = () => getActiveResume(store.state);
    const listMeta = () => (store.state.resumes || []).map((r) => ({
        id: r.id, fileName: r.fileName, size: r.size, uploadedAt: r.uploadedAt,
        chunkCount: r.chunks?.length ?? 0, embeddingModel: r.embeddingModel,
    }));
    return {
        name: 'jobpilot_resume',
        host: 'independent',
        description: '管理用户上传的简历及其分块/向量与基本信息。get 返回当前激活简历的 basic info、chunks（heading/text/keywords/embeddingPreview）、embeddingModel；list 看简历库；save_text 可直接保存纯文本简历（UI 上传失败时的备用）；activate/delete 切换或删除；delivery 返回原文件 filePath/fileName 供 CUA 上传。简历的基本信息会自动参与匹配（无需编造）。',
        parameters: {
            type: 'object', additionalProperties: false,
            properties: {
                action: { type: 'string', enum: ['get', 'list', 'save_text', 'activate', 'delete', 'delivery'] },
                text: { type: 'string', description: 'save_text：简历的纯文本全文。' },
                fileName: { type: 'string', description: 'save_text：文件名，如 resume.txt。' },
                mimeType: { type: 'string' },
                resumeId: { type: 'string' },
            },
            required: ['action'],
        },
        output: textOutput((_args, value) => [{ type: 'text', text: richText(value) }]),
        execute(args) {
            const action = args?.action;
            if (action === 'get') {
                const rec = active();
                if (!rec)
                    return { ok: true, exists: false, resume: null, message: '还没有上传简历。请在 JobPilot 求职助手看板的「简历中心」上传，或调用 jobpilot_resume action=save_text。' };
                return { ok: true, exists: true, resume: summarizeResume(rec), message: `简历已加载：${rec.fileName}，${rec.chunkCount || rec.chunks.length} 个块，${rec.embeddingDim || 128} 维向量。` };
            }
            if (action === 'list')
                return { ok: true, resumes: listMeta(), activeResumeId: store.state.activeResumeId ?? null };
            if (action === 'save_text') {
                const text = requireString(args?.text, 'text');
                const rec = buildResumeRecord({ text, fileName: args?.fileName || 'resume.txt', mime: args?.mimeType || 'text/plain' });
                const resumes = Array.isArray(store.state.resumes) ? store.state.resumes : [];
                store.state.resumes = [...resumes.filter(r => r.id !== rec.id), rec].slice(-20);
                store.state.activeResumeId = rec.id;
                store.save();
                return { ok: true, saved: true, resume: summarizeResume(rec), message: `简历已保存并设为当前简历：${rec.fileName}（${rec.chunks.length} 块）。` };
            }
            if (action === 'activate') {
                const id = requireString(args?.resumeId, 'resumeId');
                if (!(store.state.resumes || []).some(r => r.id === id))
                    throw new Error('找不到简历 ' + id);
                store.state.activeResumeId = id;
                store.save();
                return { ok: true, activeResumeId: id, message: '已切换当前简历。' };
            }
            if (action === 'delete') {
                const id = requireString(args?.resumeId, 'resumeId');
                const before = store.state.resumes || [];
                const after = before.filter(r => r.id !== id);
                if (after.length === before.length)
                    throw new Error('找不到简历 ' + id);
                store.state.resumes = after;
                if (store.state.activeResumeId === id)
                    store.state.activeResumeId = after[0]?.id ?? null;
                store.save();
                return { ok: true, deleted: id, message: '已删除简历。' };
            }
            if (action === 'delivery') {
                const rec = active();
                if (!rec)
                    throw new Error('没有可投递的简历，请先在 JobPilot 求职助手看板「简历中心」上传。');
                const filePath = rec.filePath || '';
                const exists = !!filePath && fs.existsSync(filePath);
                return {
                    ok: true, ready: exists, resumeId: rec.id, fileName: rec.fileName, filePath, size: rec.size, mime: rec.mime,
                    message: exists ? `简历文件可用：${rec.fileName}。投递前必须使用 jobpilot_track request_approval 并获用户明确确认；文件选择对话框里输入 filePath 上传。` : `简历是从文本保存的，没有原始文件可上传；请用户看板重新上传原文件。`,
                };
            }
            throw new Error('action must be get, list, save_text, activate, delete, or delivery.');
        },
    };
}
function dashboardSession(store, sessionId) {
    const id = typeof sessionId === 'string' && sessionId.trim() ? sessionId.trim() : 'dashboard';
    return store.session({ agent: { id } });
}
/** Apply a browser-originated dashboard action (same authenticated local user). */
export async function applyDashboardAction(store, payload = {}) {
    const action = payload.type;
    if (action === 'upload_resume') {
        const fileName = String(payload.fileName || '').trim();
        if (!fileName)
            throw new Error('上传简历需要 fileName。');
        const b64 = String(payload.dataBase64 || '').replace(/^data:[^,]+,/, '');
        if (!b64)
            throw new Error('上传简历没有文件内容。');
        const buffer = Buffer.from(b64, 'base64');
        if (!buffer.length)
            throw new Error('上传的简历是空文件。');
        if (buffer.length > 12 * 1024 * 1024)
            throw new Error('简历文件超过 12MB 上限。');
        const text = extractResumeText(fileName, buffer);
        const record = buildResumeRecord({ text, fileName, mime: payload.mime || 'application/octet-stream', size: buffer.length, now: new Date() });
        try {
            const uploadDir = path.join(path.dirname(store.file), 'resumes');
            fs.mkdirSync(uploadDir, { recursive: true });
            const safeName = path.basename(fileName).replace(/[^\w.\-\u4e00-\u9fa5]/g, '_').slice(0, 120);
            record.filePath = path.join(uploadDir, `${record.id}-${safeName}`);
            fs.writeFileSync(record.filePath, buffer);
        }
        catch { /* file saved as text-only record if disk copy fails */ }
        const list = Array.isArray(store.state.resumes) ? store.state.resumes : [];
        store.state.resumes = [...list.filter(r => r.id !== record.id), record].slice(-20);
        store.state.activeResumeId = record.id;
        const targetId = (payload.sessionId && store.state.sessions?.[payload.sessionId]) ? payload.sessionId : 'dashboard';
        const s = dashboardSession(store, targetId);
        s.profile = mergeResumeIntoProfile(s.profile, record);
        s.updatedAt = NOW();
        store.event(s, 'resume.upload', `已上传简历 ${record.fileName}（${record.chunkCount} 块）`);
        const profileUpdated = true;
        store.save();
        return { ok: true, resume: summarizeResume(record), basics: record.basics, profileUpdated };
    }
    if (action === 'save_profile') {
        const s = dashboardSession(store, payload.sessionId);
        const incoming = payload.profile && typeof payload.profile === 'object' ? payload.profile : {};
        const old = s.profile ?? Engine.normalizeProfile({});
        s.profile = Engine.normalizeProfile(payload.replace ? incoming : { ...old, ...incoming });
        const resume = getActiveResume(store.state);
        if (resume)
            s.profile = mergeResumeIntoProfile(s.profile, resume);
        const readiness = Engine.profileReadiness(s.profile);
        store.event(s, 'profile.save.ui', `profile saved from dashboard (readiness ${readiness.score}%)`);
        store.save();
        return { ok: true, profile: s.profile, readiness };
    }
    if (action === 'create_plan') {
        const s = dashboardSession(store, payload.sessionId);
        const requestText = requireString(payload.requestText, 'requestText');
        const brief = Engine.createBrief({ requestText, profile: profileFor(store.state, s), overrides: payload.overrides || {} });
        s.brief = brief;
        store.event(s, 'plan.create.ui', `brief created from dashboard: ${brief.goalSummary}`);
        store.save();
        return { ok: true, brief, summary: Engine.formatBrief(brief) };
    }
    if (action === 'confirm_plan') {
        const s = dashboardSession(store, payload.sessionId);
        if (!s.brief)
            throw new Error('还没有求职需求可确认。');
        s.brief.confirmation = { confirmed: true, confirmedAt: NOW(), userQuote: String(payload.userQuote || '用户在 JobPilot 求职助手看板点击确认').slice(0, 300), note: '用户通过 JobPilot 求职助手看板确认。' };
        store.event(s, 'plan.confirm.ui', 'brief confirmed from dashboard');
        store.save();
        return { ok: true, brief: s.brief };
    }
    if (action === 'delete_resume') {
        const id = String(payload.resumeId || '');
        const list = Array.isArray(store.state.resumes) ? store.state.resumes : [];
        const after = list.filter(r => r.id !== id);
        if (after.length === list.length)
            throw new Error('找不到指定简历。');
        store.state.resumes = after;
        if (store.state.activeResumeId === id)
            store.state.activeResumeId = after[0]?.id ?? null;
        store.save();
        return { ok: true, deleted: id };
    }
    if (action === 'save_preferences') {
        const current = mergePreferences(store.state.preferences);
        const known = new Set(listSites().map(site => site.id));
        const requested = Array.isArray(payload.platforms)
            ? payload.platforms.filter((v) => typeof v === 'string' && v.trim() !== '')
            : undefined;
        if (requested) {
            const invalid = requested.filter(id => !known.has(id.trim()));
            if (invalid.length)
                throw new Error(`未知站点 id：${invalid.join('、')}`);
        }
        const next = mergePreferences({
            ...current,
            ...(requested ? { platforms: requested } : {}),
            ...(payload.platformMode ? { platformMode: payload.platformMode } : {}),
            ...(typeof payload.autoOutreach === 'boolean' ? { autoOutreach: payload.autoOutreach } : {}),
            ...(payload.autoOutreachMinScore != null ? { autoOutreachMinScore: payload.autoOutreachMinScore } : {}),
            ...(typeof payload.autoOutreachRequireResume === 'boolean' ? { autoOutreachRequireResume: payload.autoOutreachRequireResume } : {}),
            ...(payload.autoOutreachMaxPerRun != null ? { autoOutreachMaxPerRun: payload.autoOutreachMaxPerRun } : {}),
        });
        next.updatedAt = NOW();
        store.state.preferences = next;
        store.save();
        return { ok: true, preferences: next };
    }
    if (action === 'build_handoff') {
        // Compose the prompt that hands this job-search task to an Agent session.
        // The dashboard only *offers* it; the user still sends it in the composer.
        const s = dashboardSession(store, typeof payload.sessionId === 'string' ? payload.sessionId : 'dashboard');
        const resume = getActiveResume(store.state);
        const mode = payload.mode === 'apply' ? 'apply' : 'search';
        if (!resume)
            return { ok: true, prompt: '', blocked: 'resume', message: '先上传简历，Agent 才能在投递时使用。' };
        if (mode === 'search' && !s.brief)
            return { ok: true, prompt: '', blocked: 'brief', message: '先梳理求职需求，Agent 才知道搜什么。' };
        const profile = profileFor(store.state, s);
        const brief = s.brief;
        const lines = [];
        lines.push(mode === 'apply'
            ? '请用 JobPilot 求职助手，用 computer use 在已登录的浏览器里继续我的求职：先按下面的需求确认岗位，再逐条和我确认后投递简历。'
            : '请用 JobPilot 求职助手，用 computer use 在已登录的浏览器里帮我找工作：先从下面的需求开始搜索岗位、读取 JD，再给出匹配分析。');
        lines.push('');
        lines.push('【我的简历】已上传：' + resume.fileName + '（' + (resume.chunks?.length ?? 0) + ' 个块，已向量化）。');
        if (resume.basics && resume.basics.skills && resume.basics.skills.length) {
            lines.push('简历关键信息：' + [
                resume.basics.yearsExperience != null ? resume.basics.yearsExperience + ' 年经验' : '',
                resume.basics.education, resume.basics.city ? '现居 ' + resume.basics.city : '',
                '技能：' + resume.basics.skills.slice(0, 12).join('、'),
            ].filter(Boolean).join(' · '));
        }
        lines.push('投递前用 jobpilot_resume action=delivery 取到简历文件路径，用它在招聘页的上传控件里选文件。');
        if (brief) {
            lines.push('');
            lines.push('【求职需求】' + (brief.goalSummary || ''));
            if (brief.searchQueries && brief.searchQueries.length)
                lines.push('搜索词：' + brief.searchQueries.map((q) => q.query).join(' / '));
            if (brief.locations && brief.locations.cities && brief.locations.cities.length)
                lines.push('城市：' + brief.locations.cities.join('、'));
            if (brief.compensation && (brief.compensation.minMonthlyK != null || brief.compensation.targetMonthlyK != null)) {
                lines.push('薪资：底线 ' + (brief.compensation.minMonthlyK ?? '—') + 'K，目标 ' + (brief.compensation.targetMonthlyK ?? '—') + 'K');
            }
            if (brief.dealbreakers && brief.dealbreakers.length)
                lines.push('红线：' + brief.dealbreakers.join('、'));
        }
        else if (profile && profile.desiredRoles && profile.desiredRoles.length) {
            lines.push('目标岗位：' + profile.desiredRoles.join('、'));
        }
        lines.push('');
        const prefs = mergePreferences(store.state.preferences);
        const allSites = listSites();
        const scopeNames = prefs.platformMode === 'all'
            ? allSites.map((site) => site.name)
            : allSites.filter((site) => prefs.platforms.includes(site.id)).map((site) => site.name);
        lines.push('【站点范围】' + (prefs.platformMode === 'all'
            ? '全网对照：依次在 ' + scopeNames.join('、') + ' 检索同一批关键词，便于横向比较同一岗位在不同平台的要求与薪资。'
            : '只在这些平台检索：' + (scopeNames.length ? scopeNames.join('、') : '（尚未选择，请先问我）') + '。'));
        lines.push('每次只操作当前看得见的页面，遇到登录、短信、验证码、滑块就停下来让我本人处理。');
        lines.push('【综合分析】不要只看标题关键词：结合我简历里的学历、工作年限、项目与技能，' +
            '逐条判断岗位的真实要求是否匹配，并在 reasons 里说明是哪些学历/经历/技能支撑这个判断；' +
            '学历或年限明显不达标时不要给高分。');
        lines.push('每条岗位用 jobpilot_match action=ingest 入库并按 8 维评分；同一岗位重复入库会更新而不是重复。');
        if (prefs.autoOutreach) {
            lines.push('【沟通与投递】我已开启常设授权：匹配度 ≥ ' + prefs.autoOutreachMinScore + ' 分的岗位，' +
                '你可以不再逐条问我，直接用 jobpilot_track action=request_approval 并传 preAuthorized:true 拿到已确认的审批，' +
                '操作后再 record_sent 带页面证据。单次最多自动沟通 ' + prefs.autoOutreachMaxPerRun + ' 条；' +
                (prefs.autoOutreachRequireResume ? '没有简历时不要投递。' : '') +
                '分数不到的岗位仍然要逐条问我。');
        }
        else {
            lines.push('【沟通与投递】发送打招呼或点「投递简历」前必须 jobpilot_track action=request_approval 并把原文给我看，' +
                '我明确确认后才继续，完成后用 record_sent 带页面证据记录。');
        }
        lines.push('不要批量群发，不要绕过风控。');
        if (mode === 'apply')
            lines.push('这次的目标是：投递。请先列出准备投递的岗位和排名，等我逐条确认。');
        return { ok: true, prompt: lines.join('\n'), mode, resumeFile: resume.fileName, hasBrief: !!brief };
    }
    throw new Error('未知操作：' + String(action));
}
function makePreferencesTool(store) {
    return {
        name: 'jobpilot_preferences',
        host: 'independent',
        description: '读取或设置求职偏好：默认在哪些招聘平台检索（platforms/platformMode），以及是否允许“常设授权”自动沟通投递（autoOutreach、autoOutreachMinScore、autoOutreachMaxPerRun）。autoOutreach 只有在用户明确同意后才可开启；开启后匹配度达到阈值的岗位可以不再逐条询问，但仍受单次上限与登录/验证码停止规则约束。',
        parameters: {
            type: 'object', additionalProperties: false,
            properties: {
                action: { type: 'string', enum: ['get', 'save'] },
                platforms: { type: 'array', items: { type: 'string' }, description: '站点 id 列表，如 ["boss","kuaishou"]；可用 jobpilot_site action=list 查看。' },
                platformMode: { type: 'string', enum: ['selected', 'all'], description: 'all=全部已适配站点（全网对照），selected=只搜 platforms。' },
                autoOutreach: { type: 'boolean', description: '是否启用常设授权自动沟通/投递。必须由用户本人明确同意。' },
                autoOutreachMinScore: { type: 'number', description: '触发自动沟通的最低匹配分（60–100，默认 80）。' },
                autoOutreachRequireResume: { type: 'boolean', description: '没有简历时是否禁止自动投递（默认 true）。' },
                autoOutreachMaxPerRun: { type: 'number', description: '单次运行自动沟通条数上限（1–20，默认 5），防止变成群发。' },
            },
            required: ['action'],
        },
        output: textOutput((_args, value) => [{ type: 'text', text: richText(value) }]),
        execute(args) {
            if (args?.action === 'get') {
                const preferences = mergePreferences(store.state.preferences);
                const sites = listSites();
                const active = preferences.platformMode === 'all'
                    ? sites.map(s => s.name)
                    : sites.filter(s => preferences.platforms.includes(s.id)).map(s => s.name);
                return {
                    ok: true, action: 'get', preferences, availableSites: sites.map(s => ({ id: s.id, name: s.name })), effective: active,
                    summary: `检索范围：${active.length ? active.join('、') : '未选择站点'}（${preferences.platformMode === 'all' ? '全网对照' : '指定站点'}）。常设授权：${preferences.autoOutreach ? `开启，≥${preferences.autoOutreachMinScore} 分自动沟通，单次上限 ${preferences.autoOutreachMaxPerRun} 条` : '关闭（逐条确认）'}。`,
                };
            }
            if (args?.action !== 'save')
                throw new Error('action must be get or save.');
            const current = mergePreferences(store.state.preferences);
            const known = new Set(listSites().map(s => s.id));
            const requested = Array.isArray(args.platforms) ? args.platforms.filter(p => typeof p === 'string' && p.trim()) : undefined;
            if (requested) {
                const invalid = requested.filter(p => !known.has(p.trim()));
                if (invalid.length)
                    throw new Error(`未知站点 id：${invalid.join('、')}。可用：${[...known].join('、')}`);
            }
            const next = mergePreferences({
                ...current,
                ...(requested ? { platforms: requested } : {}),
                ...(args.platformMode ? { platformMode: args.platformMode } : {}),
                ...(typeof args.autoOutreach === 'boolean' ? { autoOutreach: args.autoOutreach } : {}),
                ...(args.autoOutreachMinScore != null ? { autoOutreachMinScore: args.autoOutreachMinScore } : {}),
                ...(typeof args.autoOutreachRequireResume === 'boolean' ? { autoOutreachRequireResume: args.autoOutreachRequireResume } : {}),
                ...(args.autoOutreachMaxPerRun != null ? { autoOutreachMaxPerRun: args.autoOutreachMaxPerRun } : {}),
            });
            next.updatedAt = NOW();
            store.state.preferences = next;
            store.save();
            return {
                ok: true, action: 'save', preferences: next,
                summary: `偏好已保存：${next.platformMode === 'all' ? '全网对照' : '指定 ' + next.platforms.join('、')}；常设授权${next.autoOutreach ? '已开启（≥' + next.autoOutreachMinScore + ' 分）' : '关闭'}。`,
            };
        },
    };
}
function errorMessage(error) {
    return String(error?.message ?? error);
}
function registerDashboardRoute(ctx, store) {
    const web = typeof ctx.get === 'function' ? ctx.get('webServer') : undefined;
    if (!web || typeof web.register !== 'function')
        return;
    const route = {
        kind: 'exact',
        path: '/api/dsh-jobpilot/overview',
        auth: 'required',
        resource: async (request) => {
            try {
                const demo = new URL(request.url).searchParams.get('demo') === '1';
                const payload = demo ? buildDemoOverview() : buildOverview(store.state);
                return new Response(JSON.stringify(payload), {
                    status: 200,
                    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
                });
            }
            catch (error) {
                return new Response(JSON.stringify({ ok: false, error: errorMessage(error) }), {
                    status: 500,
                    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
                });
            }
        },
    };
    const actionRoute = {
        kind: 'exact',
        path: '/api/dsh-jobpilot/action',
        auth: 'required',
        handler: async (req, res) => {
            const reply = (status, body) => {
                if (!res.headersSent)
                    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
                res.end(JSON.stringify(body));
            };
            try {
                if (req.method !== 'POST') {
                    reply(405, { ok: false, error: 'method not allowed' });
                    return;
                }
                let size = 0;
                const chunks = [];
                for await (const chunk of req) {
                    size += chunk.length;
                    if (size > 16 * 1024 * 1024)
                        throw new Error('请求过大（>16MB）');
                    chunks.push(chunk);
                }
                const payload = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
                const result = await applyDashboardAction(store, payload);
                reply(200, result);
            }
            catch (error) {
                reply(400, { ok: false, error: errorMessage(error) });
            }
        },
    };
    if (typeof ctx.effect === 'function') {
        ctx.effect(() => web.register(route));
        ctx.effect(() => web.register(actionRoute));
    }
    else {
        web.register(route);
        web.register(actionRoute);
    }
}
export function apply(ctx, config = {}) {
    const store = new Store(resolveStateFile(config));
    const configuredMax = Number(config.maxJobs);
    const configuredLimit = Number(config.defaultLimit);
    store.maxJobs = Number.isFinite(configuredMax) && configuredMax > 0 ? Math.min(2000, Math.floor(configuredMax)) : 500;
    store.defaultLimit = Number.isFinite(configuredLimit) && configuredLimit > 0 ? Math.min(50, Math.floor(configuredLimit)) : 10;
    const tools = [
        makeProfileTool(store), makePlanTool(store), makeMatchTool(store),
        makeTrackTool(store), makeGuideTool(), makeSiteTool(), makeResumeTool(store), makePreferencesTool(store),
    ];
    for (const tool of tools)
        ctx.tools.register(tool);
    registerDashboardRoute(ctx, store);
    const skills = typeof ctx.get === 'function' ? ctx.get('skills') : undefined;
    if (skills && typeof skills.register === 'function') {
        skills.register({
            name: 'jobpilot',
            description: JOBPILOT_SKILL_DESCRIPTION,
            whenToUse: '用户要找工作、搜索岗位、分析岗位 JD 匹配度、在 BOSS 直聘等网站投递或完善求职需求时。',
            source: 'runtime',
            provider: 'jobpilot',
            invocation: { modelInvocable: true, userInvocable: true },
            content: JOBPILOT_SKILL,
        });
    }
}
