/**
 * JobPilot pure matching engine.
 *
 * No Node.js or network dependencies live here so the same rules can be
 * exercised by `node --test` and used by the Host plugin without a build.
 */

import type {
  BriefOverrides,
  DimensionScore,
  Grade,
  JobInput,
  JobMatch,
  MatchSummary,
  NormalizedJob,
  NormalizedProfile,
  ProfileInput,
  ProfileReadiness,
  ScoredDimension,
  SearchBrief,
  SearchQuery,
  Verdict,
  WeightKey,
  WeightMap,
} from './types.js'

export const ENGINE_VERSION = 1

export const DEFAULT_WEIGHTS: Readonly<WeightMap> = Object.freeze({
  role: 24,
  skills: 28,
  experience: 15,
  education: 4,
  compensation: 10,
  location: 8,
  workLife: 6,
  company: 5,
})

export const WEIGHT_LABELS: Readonly<Record<WeightKey, string>> = Object.freeze({
  role: '岗位方向',
  skills: '技能匹配',
  experience: '工作经验',
  education: '学历要求',
  compensation: '薪资',
  location: '地点与办公方式',
  workLife: '工作强度',
  company: '公司偏好',
})

/** One catalog entry for a role family. */
export interface RoleFamily {
  key: string
  label: string
  core: string[]
  synonyms: string[]
  adjacent: string[]
  skillHints: string[]
}

/** Canonical skill labels and the aliases used to find them in Chinese JDs. */
const SKILL_DEFS: ReadonlyArray<readonly [string, readonly string[]]> = [
  ['JavaScript', ['javascript', 'js', 'es6', 'ecmascript']],
  ['TypeScript', ['typescript', 'ts']],
  ['Python', ['python']],
  ['Java', ['java']],
  ['Go', ['golang', 'go']],
  ['C++', ['c++']],
  ['C#', ['c#']],
  ['PHP', ['php']],
  ['Ruby', ['ruby']],
  ['Rust', ['rust']],
  ['Kotlin', ['kotlin']],
  ['Swift', ['swift']],
  ['Objective-C', ['objective-c', 'objective c']],
  ['SQL', ['sql']],
  ['HTML', ['html', 'html5']],
  ['CSS', ['css', 'css3']],
  ['Sass', ['sass', 'scss']],
  ['React', ['react', 'react.js', 'reactjs']],
  ['React Native', ['react native']],
  ['Vue', ['vue', 'vue.js', 'vuejs', 'vue3']],
  ['Angular', ['angular']],
  ['Next.js', ['next.js', 'nextjs']],
  ['Nuxt', ['nuxt', 'nuxt.js']],
  ['Redux', ['redux']],
  ['Webpack', ['webpack']],
  ['Vite', ['vite']],
  ['Node.js', ['node.js', 'nodejs']],
  ['小程序', ['小程序', '微信小程序']],
  ['Flutter', ['flutter']],
  ['uni-app', ['uni-app', 'uniapp']],
  ['Three.js', ['three.js', 'threejs']],
  ['WebGL', ['webgl']],
  ['Tailwind CSS', ['tailwind', 'tailwindcss']],
  ['jQuery', ['jquery']],
  ['前端工程化', ['前端工程化']],
  ['微前端', ['微前端']],
  ['性能优化', ['性能优化']],
  ['组件化', ['组件化']],
  ['Spring', ['spring']],
  ['Spring Boot', ['spring boot', 'springboot']],
  ['Spring Cloud', ['spring cloud', 'springcloud']],
  ['MyBatis', ['mybatis']],
  ['Hibernate', ['hibernate']],
  ['Django', ['django']],
  ['Flask', ['flask']],
  ['FastAPI', ['fastapi']],
  ['Express', ['express']],
  ['NestJS', ['nestjs']],
  ['MySQL', ['mysql']],
  ['PostgreSQL', ['postgresql', 'postgres']],
  ['Oracle', ['oracle']],
  ['SQL Server', ['sql server', 'sqlserver']],
  ['Redis', ['redis']],
  ['MongoDB', ['mongodb']],
  ['Elasticsearch', ['elasticsearch', 'es搜索']],
  ['Kafka', ['kafka']],
  ['RabbitMQ', ['rabbitmq']],
  ['RocketMQ', ['rocketmq']],
  ['微服务', ['微服务']],
  ['分布式', ['分布式']],
  ['高并发', ['高并发']],
  ['高可用', ['高可用']],
  ['Docker', ['docker']],
  ['Kubernetes', ['kubernetes', 'k8s']],
  ['Linux', ['linux']],
  ['Shell', ['shell']],
  ['Git', ['git']],
  ['CI/CD', ['ci/cd', 'cicd', '持续集成']],
  ['Jenkins', ['jenkins']],
  ['DevOps', ['devops']],
  ['AWS', ['aws']],
  ['Azure', ['azure']],
  ['阿里云', ['阿里云']],
  ['腾讯云', ['腾讯云']],
  ['数据分析', ['数据分析']],
  ['Excel', ['excel']],
  ['Tableau', ['tableau']],
  ['Power BI', ['power bi', 'powerbi']],
  ['机器学习', ['机器学习']],
  ['深度学习', ['深度学习']],
  ['大模型', ['大模型', 'llm']],
  ['NLP', ['nlp', '自然语言处理']],
  ['计算机视觉', ['计算机视觉', 'cv算法']],
  ['PyTorch', ['pytorch']],
  ['TensorFlow', ['tensorflow']],
  ['推荐系统', ['推荐系统', '推荐算法']],
  ['数据挖掘', ['数据挖掘']],
  ['数据仓库', ['数据仓库', '数仓']],
  ['Spark', ['spark']],
  ['Hadoop', ['hadoop']],
  ['Flink', ['flink']],
  ['Hive', ['hive']],
  ['ETL', ['etl']],
  ['A/B测试', ['a/b测试', 'ab测试', 'a/b test']],
  ['产品规划', ['产品规划']],
  ['需求分析', ['需求分析']],
  ['用户研究', ['用户研究', '用户调研']],
  ['原型设计', ['原型设计']],
  ['Axure', ['axure']],
  ['Figma', ['figma']],
  ['Sketch', ['sketch']],
  ['Visio', ['visio']],
  ['UML', ['uml']],
  ['项目管理', ['项目管理']],
  ['PRD', ['prd']],
  ['竞品分析', ['竞品分析']],
  ['用户增长', ['用户增长']],
  ['用户运营', ['用户运营']],
  ['内容运营', ['内容运营']],
  ['活动运营', ['活动运营']],
  ['社群运营', ['社群运营']],
  ['新媒体运营', ['新媒体运营']],
  ['SEO', ['seo']],
  ['SEM', ['sem']],
  ['信息流投放', ['信息流投放', '广告投放']],
  ['电商运营', ['电商运营']],
  ['直播运营', ['直播运营']],
  ['私域运营', ['私域运营']],
  ['商业化运营', ['商业化运营']],
  ['客户开发', ['客户开发']],
  ['商务谈判', ['商务谈判']],
  ['大客户销售', ['大客户销售']],
  ['销售管理', ['销售管理']],
  ['渠道管理', ['渠道管理']],
  ['CRM', ['crm']],
  ['市场营销', ['市场营销']],
  ['品牌营销', ['品牌营销']],
  ['新媒体', ['新媒体']],
  ['短视频', ['短视频']],
  ['文案', ['文案']],
  ['商务拓展', ['商务拓展', 'bd']],
  ['招聘', ['招聘']],
  ['薪酬绩效', ['薪酬绩效', '薪酬福利']],
  ['员工关系', ['员工关系']],
  ['劳动法', ['劳动法']],
  ['HRBP', ['hrbp']],
  ['财务分析', ['财务分析']],
  ['会计核算', ['会计核算', '会计']],
  ['税务', ['税务']],
  ['审计', ['审计']],
  ['内控', ['内控']],
  ['预算管理', ['预算管理']],
  ['团队管理', ['团队管理']],
  ['跨部门协作', ['跨部门协作']],
  ['沟通能力', ['沟通能力']],
  ['英语', ['英语', 'english']],
  ['敏捷开发', ['敏捷开发', 'agile']],
  ['Scrum', ['scrum']],
  ['领导力', ['领导力']],
]

const SKILL_LOOKUP = new Map<string, string>()
for (const [label, aliases] of SKILL_DEFS) {
  SKILL_LOOKUP.set(label.toLowerCase(), label)
  for (const alias of aliases) SKILL_LOOKUP.set(alias.toLowerCase(), label)
}

/** Role families: core titles, synonyms, adjacent titles and skill hints. */
export const ROLE_CATALOG: ReadonlyArray<RoleFamily> = [
  {
    key: 'frontend', label: '前端开发',
    core: ['前端开发工程师', '前端工程师', 'web前端工程师', 'h5前端工程师'],
    synonyms: ['前端开发', 'web前端', 'h5开发', 'react前端', 'vue前端', '前端'],
    adjacent: ['全栈工程师', '小程序开发工程师', '跨端开发工程师', 'node.js开发工程师', 'web开发工程师'],
    skillHints: ['react', 'vue', 'typescript', 'javascript', 'webpack', 'vite', '小程序'],
  },
  {
    key: 'backend', label: '后端开发',
    core: ['后端开发工程师', '后端工程师', 'java开发工程师', 'python开发工程师', 'go开发工程师', 'golang开发工程师', '服务端开发工程师', 'node.js开发工程师'],
    synonyms: ['后端开发', '服务端开发', 'java开发', 'golang开发', 'go后端', 'python后端', 'node后端', '后端'],
    adjacent: ['全栈工程师', '架构师', '平台工程师', '中间件开发工程师', '微服务开发工程师', '基础架构工程师'],
    skillHints: ['java', 'python', 'go', 'spring', 'spring boot', 'mysql', 'redis', '微服务', '分布式', 'node.js'],
  },
  {
    key: 'fullstack', label: '全栈开发',
    core: ['全栈工程师', '全栈开发工程师'],
    synonyms: ['全栈开发', '全栈'],
    adjacent: ['前端开发工程师', '后端开发工程师', 'node.js开发工程师'],
    skillHints: ['react', 'vue', 'node.js', 'typescript', 'mysql'],
  },
  {
    key: 'mobile', label: '移动端开发',
    core: ['android开发工程师', 'ios开发工程师', '鸿蒙开发工程师', 'flutter开发工程师', 'react native开发工程师'],
    synonyms: ['android开发', 'ios开发', '鸿蒙开发', 'flutter开发', 'react native开发', '移动端开发'],
    adjacent: ['前端开发工程师', '跨端开发工程师', '小程序开发工程师'],
    skillHints: ['kotlin', 'swift', 'flutter', 'react native', 'android', 'ios'],
  },
  {
    key: 'testing', label: '测试开发',
    core: ['测试开发工程师', '软件测试工程师', '自动化测试工程师', 'qa工程师'],
    synonyms: ['测试开发', '软件测试', '自动化测试', '测试工程师', '测试'],
    adjacent: ['质量工程师', 'sdet', 'devops工程师'],
    skillHints: ['python', 'java', 'sql', 'selenium', 'pytest', '自动化测试', '接口测试'],
  },
  {
    key: 'data', label: '数据方向',
    core: ['数据分析师', '大数据开发工程师', '数据仓库工程师', '数据工程师', '商业分析师'],
    synonyms: ['数据分析', '大数据开发', '数据仓库', '数据开发', 'bi工程师', '数据'],
    adjacent: ['算法工程师', '数据产品经理', '运营分析师'],
    skillHints: ['sql', 'python', 'excel', 'tableau', 'spark', 'hive', 'flink', '数据仓库', '数据分析'],
  },
  {
    key: 'ai', label: '人工智能与算法',
    core: ['算法工程师', '机器学习工程师', '大模型算法工程师', 'ai应用工程师', 'nlp算法工程师', '计算机视觉算法工程师'],
    synonyms: ['算法工程师', '机器学习', '深度学习', '大模型', '大模型算法', 'nlp', '自然语言处理', '计算机视觉', '推荐算法', '算法'],
    adjacent: ['数据科学家', '算法研究员', 'ai产品经理'],
    skillHints: ['python', 'pytorch', 'tensorflow', '机器学习', '深度学习', '大模型', 'nlp'],
  },
  {
    key: 'devops', label: '运维与平台工程',
    core: ['devops工程师', 'sre', '运维开发工程师', '系统运维工程师', '云计算工程师', '平台工程师'],
    synonyms: ['devops', 'sre', '运维开发', '系统运维', '云计算', '运维工程师', '运维'],
    adjacent: ['后端开发工程师', '安全工程师', '数据库管理员'],
    skillHints: ['linux', 'docker', 'kubernetes', 'shell', 'ci/cd', 'jenkins', 'aws', '阿里云'],
  },
  {
    key: 'security', label: '安全',
    core: ['安全工程师', '信息安全工程师', '渗透测试工程师', '安全研究员'],
    synonyms: ['网络安全', '信息安全', '渗透测试', '安全工程师'],
    adjacent: ['运维工程师', '后端开发工程师'],
    skillHints: ['linux', 'python', 'sql'],
  },
  {
    key: 'product', label: '产品',
    core: ['产品经理', '高级产品经理', '产品专员', 'ai产品经理', '数据产品经理'],
    synonyms: ['产品经理', '产品策划', '产品设计', 'b端产品', 'c端产品', '产品'],
    adjacent: ['项目监理', '项目经理', '产品运营', '交互设计师'],
    skillHints: ['需求分析', '产品规划', '原型设计', 'axure', 'figma', 'prd', '竞品分析'],
  },
  {
    key: 'design', label: '设计',
    core: ['ui设计师', 'ux设计师', '交互设计师', '视觉设计师', '用户体验设计师'],
    synonyms: ['ui设计', 'ux设计', '交互设计', '视觉设计', '用户体验设计', '设计'],
    adjacent: ['产品经理', '平面设计师', '品牌设计师'],
    skillHints: ['figma', 'sketch', '原型设计', 'ui设计', '交互设计'],
  },
  {
    key: 'operations', label: '运营',
    core: ['产品运营', '用户运营', '内容运营', '活动运营', '新媒体运营', '社群运营', '电商运营', '直播运营', '商业化运营'],
    synonyms: ['运营', '用户运营', '内容运营', '活动运营', '新媒体运营', '社群运营', '电商运营', '直播运营'],
    adjacent: ['市场专员', '产品运营', '用户增长', '商务拓展'],
    skillHints: ['用户增长', '用户运营', '内容运营', '活动运营', '数据分析', 'seo', 'sem', '短视频'],
  },
  {
    key: 'marketing', label: '市场与营销',
    core: ['市场营销经理', '品牌经理', '市场经理', '市场专员', '营销策划'],
    synonyms: ['市场营销', '品牌营销', '营销策划', '广告投放', '市场推广', '市场'],
    adjacent: ['运营', '商务拓展', '内容运营'],
    skillHints: ['市场营销', '品牌营销', '新媒体', '短视频', '文案', 'seo', 'sem', '广告投放'],
  },
  {
    key: 'sales', label: '销售与商务',
    core: ['销售经理', '销售专员', '大客户销售', '客户经理', '商务拓展经理', '销售工程师'],
    synonyms: ['销售', '大客户销售', '商务拓展', 'bd', '客户经理', '渠道销售'],
    adjacent: ['客户成功经理', '市场营销', '售前工程师'],
    skillHints: ['客户开发', '商务谈判', '大客户销售', '客户关系', 'crm', '渠道管理'],
  },
  {
    key: 'hr', label: '人力资源',
    core: ['hrbp', '招聘专员', '招聘经理', '人力资源专员', '人力资源经理', '薪酬绩效专员'],
    synonyms: ['hr', '人力资源', '招聘', '薪酬绩效', '员工关系', '人事'],
    adjacent: ['行政专员', '行政经理', '猎头顾问'],
    skillHints: ['招聘', 'hrbp', '薪酬绩效', '员工关系', '劳动法'],
  },
  {
    key: 'finance', label: '财务',
    core: ['会计', '财务分析师', '财务经理', '财务专员', '出纳', '税务专员', '审计专员'],
    synonyms: ['财务', '会计', '财务分析', '税务', '审计', '出纳'],
    adjacent: ['财务bp', '内审专员', '成本会计'],
    skillHints: ['财务分析', '会计核算', '税务', '审计', '内控', '预算管理', 'excel'],
  },
  {
    key: 'project', label: '项目管理',
    core: ['项目经理', '项目专员', 'pmo', '项目管理工程师'],
    synonyms: ['项目管理', '项目经理', 'pmo', '项目专员'],
    adjacent: ['产品经理', '项目总监', '实施项目经理'],
    skillHints: ['项目管理', '敏捷开发', 'scrum', '沟通能力', '跨部门协作'],
  },
  {
    key: 'customer_service', label: '客服',
    core: ['客服专员', '客服经理', '客户成功经理', '客户支持工程师'],
    synonyms: ['客服', '客户成功', '客户支持', '售后支持'],
    adjacent: ['销售专员', '运营专员', '技术支持工程师'],
    skillHints: ['沟通能力', 'crm'],
  },
  {
    key: 'supply_chain', label: '供应链与采购',
    core: ['采购专员', '采购经理', '供应链管理', '供应链专员', '物流经理', '计划专员'],
    synonyms: ['采购', '供应链', '物流', '物控', '计划调度'],
    adjacent: ['生产计划', '仓储管理', '品质管理'],
    skillHints: ['excel', 'erp', '供应商管理'],
  },
]

const CITIES = [
  '北京', '上海', '广州', '深圳', '杭州', '成都', '南京', '武汉', '西安', '苏州', '天津', '重庆',
  '长沙', '郑州', '青岛', '宁波', '无锡', '佛山', '东莞', '合肥', '厦门', '济南', '大连', '福州',
  '沈阳', '昆明', '哈尔滨', '贵阳', '南宁', '石家庄', '太原', '长春', '南昌', '泉州', '温州',
  '嘉兴', '中山', '惠州', '珠海', '常州', '南通', '绍兴', '台州', '金华', '保定', '廊坊', '海口',
  '兰州', '银川', '西宁', '乌鲁木齐', '呼和浩特', '香港', '澳门', '台北',
]

const DEGREE_LEVELS: ReadonlyArray<readonly [string, number]> = [
  ['博士', 6], ['硕士', 5], ['研究生', 5], ['MBA', 5],
  ['本科', 4], ['学士', 4], ['大专', 3], ['专科', 3],
  ['高中', 2], ['中专', 2], ['中技', 2], ['初中', 1],
]

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function norm(value: unknown): string {
  return String(value ?? '').normalize('NFKC').toLowerCase()
}

function clean(value: unknown): string {
  return String(value ?? '').trim()
}

function round1(value: unknown): number {
  return Math.round(Number(value) * 10) / 10
}

function clamp(value: number, min = 0, max = 100): number {
  if (!Number.isFinite(value)) return min
  return Math.max(min, Math.min(max, value))
}

function numeric(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function asArray(value: unknown): unknown[] {
  if (value === undefined || value === null) return []
  if (Array.isArray(value)) return value
  if (typeof value === 'string') {
    return value.split(/[,，、/|；;]+/).map(s => s.trim()).filter(Boolean)
  }
  return [value]
}

function uniq<T>(values: T[]): T[] {
  return [...new Set(values.filter(Boolean))]
}

/** Coerce a value the model or a page supplied into a clean string list. */
function asStringList(value: unknown): string[] {
  return uniq(asArray(value).map(item => {
    if (typeof item === 'string') return item.trim()
    if (item && typeof item === 'object') {
      const record = item as Record<string, unknown>
      return clean(record.name ?? record.label ?? record.value)
    }
    return clean(item)
  }).filter(Boolean))
}

function hasTerm(haystackLower: string, term: string): boolean {
  const t = norm(term)
  if (!t) return false
  if (/^[a-z0-9+#./ -]+$/i.test(t)) {
    const re = new RegExp(`(^|[^a-z0-9])${escapeRegExp(t)}(?=$|[^a-z0-9])`, 'i')
    return re.test(haystackLower)
  }
  return haystackLower.includes(t)
}

function containsTerm(text: string, term: string): boolean {
  return hasTerm(norm(text), term)
}

/** Return canonical skill labels found in text, in appearance order where possible. */
export function extractSkills(text: unknown): string[] {
  const lower = norm(text)
  if (!lower) return []
  const found: Array<{ label: string; index: number }> = []
  for (const [label, aliases] of SKILL_DEFS) {
    const candidates = [label, ...aliases]
    let index = -1
    for (const candidate of candidates) {
      const isJsAlias = candidate.toLowerCase() === 'js' && /(?:^|[^a-z0-9.])js(?=$|[^a-z0-9])/.test(lower)
      if (hasTerm(lower, candidate) && (candidate.toLowerCase() !== 'js' || isJsAlias)) {
        const at = lower.indexOf(norm(candidate))
        if (at >= 0 && (index < 0 || at < index)) index = at
      }
    }
    if (index >= 0) found.push({ label, index })
  }
  return found.sort((a, b) => a.index - b.index || a.label.localeCompare(b.label)).map(x => x.label)
}

export function canonicalSkillLabel(value: unknown): string {
  const raw = clean(value)
  if (!raw) return ''
  const direct = SKILL_LOOKUP.get(raw.toLowerCase())
  if (direct) return direct
  const extracted = extractSkills(raw)
  if (extracted.length === 1) return extracted[0]
  return raw
}

/** A job-board salary parsed into monthly-K figures. */
export interface ParsedSalary {
  raw: string
  negotiable: boolean
  minK: number | null
  maxK: number | null
  months: number
  basis: 'negotiable' | 'monthly' | 'annual' | 'hourly' | 'daily'
}

/** Parse a job-board salary string into monthly-K figures and month count. */
export function parseSalaryText(text: unknown): ParsedSalary | null {
  const raw = clean(text)
  if (!raw) return null
  const compact = raw.replace(/\s+/g, '').replace(/[，,]/g, '')
  if (/面议|negotiable/i.test(compact)) {
    return { raw, negotiable: true, minK: null, maxK: null, months: 12, basis: 'negotiable' }
  }

  let months = 12
  const monthMatch = compact.match(/[·•]?(\d{2})薪/)
  if (monthMatch) months = Number(monthMatch[1])

  type Period = 'month' | 'year' | 'day' | 'hour' | 'yuan'
  const toFixed = (
    min: number,
    max: number | undefined,
    period: Period = 'month',
    basis: ParsedSalary['basis'] = 'monthly',
  ): ParsedSalary => {
    let minK = min
    let maxK = max ?? min
    if (period === 'year') {
      minK = min / 12
      maxK = (max ?? min) / 12
    } else if (period === 'day') {
      minK = min * 21.75 / 1000
      maxK = (max ?? min) * 21.75 / 1000
    } else if (period === 'hour') {
      minK = min * 8 * 21.75 / 1000
      maxK = (max ?? min) * 8 * 21.75 / 1000
    } else if (period === 'yuan') {
      minK = min / 1000
      maxK = (max ?? min) / 1000
    }
    return {
      raw, negotiable: false, minK: round1(Math.min(minK, maxK)),
      maxK: round1(Math.max(minK, maxK)), months, basis,
    }
  }

  // Annual phrases: 年薪/年包/年收入, and ranges ending in /年 or 每年.
  // A bare number in an annual phrase is conventionally 万 (30 = 30万).
  const annualK = (value: number, unit: string | undefined): number => {
    const u = norm(unit)
    return u === 'k' || u === '千' ? value : value * 10
  }
  let m = compact.match(/(?:年薪|年包|年收入|年度收入|一年)[^\d]{0,4}(\d+(?:\.\d+)?)\s*([kKwW千万])?\s*(?:[-~—–至到]\s*(\d+(?:\.\d+)?)\s*([kKwW千万])?)?/)
  if (m) {
    return toFixed(annualK(Number(m[1]), m[2]), m[3] ? annualK(Number(m[3]), m[4] || m[2]) : undefined, 'year', 'annual')
  }
  m = compact.match(/(\d+(?:\.\d+)?)\s*([kKwW千万])?\s*[-~—–至到]\s*(\d+(?:\.\d+)?)\s*([kKwW千万])\s*(?:\/|每)?年/)
  if (m) return toFixed(annualK(Number(m[1]), m[2] || m[4]), annualK(Number(m[3]), m[4]), 'year', 'annual')

  m = compact.match(/(?:元)?\/?(?:小时|时薪)(?:[^\d]{0,3})?(\d+(?:\.\d+)?)(?:[-~—–至到](\d+(?:\.\d+)?))?|(\d+(?:\.\d+)?)(?:[-~—–至到](\d+(?:\.\d+)?))?元?\/?(?:小时|时薪)/)
  if (m) { const a = Number(m[1] ?? m[3]); const b = m[2] ?? m[4]; return toFixed(a, b ? Number(b) : undefined, 'hour', 'hourly') }

  m = compact.match(/(?:元)?\/?(?:天|日薪)(?:[^\d]{0,3})?(\d+(?:\.\d+)?)(?:[-~—–至到](\d+(?:\.\d+)?))?|(\d+(?:\.\d+)?)(?:[-~—–至到](\d+(?:\.\d+)?))?元?\/?(?:天|日薪)/)
  if (m) { const a = Number(m[1] ?? m[3]); const b = m[2] ?? m[4]; return toFixed(a, b ? Number(b) : undefined, 'day', 'daily') }

  // Both sides carry K/千: 15K-25K, 15k~25k, 15K—25K, 月薪3k-5k, 15-25K.
  m = compact.match(/(\d+(?:\.\d+)?)\s*[kK千]?\s*[-~—–至到]\s*(\d+(?:\.\d+)?)\s*[kK千]/)
  if (m) return toFixed(Number(m[1]), Number(m[2]), 'month', 'monthly')

  // Both sides (or only the end) use 万. No month marker and a large number
  // usually means an annual package (20-30万 → 16.7–25K/month); a small number
  // (1.5-2.5万) or a 13薪 marker means monthly salary.
  m = compact.match(/(\d+(?:\.\d+)?)\s*[万wW]?\s*[-~—–至到]\s*(\d+(?:\.\d+)?)\s*[万wW]/)
  if (m) {
    const a = Number(m[1]); const b = Number(m[2])
    const hasMonthMarker = /月薪|底薪|税前|到手|工资|薪资|月|薪/.test(compact) && !/(?:\/|每)年/.test(compact)
    const annual = !hasMonthMarker && Math.max(a, b) >= 10
    return annual
      ? toFixed(a * 10, b * 10, 'year', 'annual')
      : toFixed(a * 10, b * 10, 'month', 'monthly')
  }

  // Yuan ranges per month: 5000-8000元/月, 5000-8000元.
  m = compact.match(/(\d+(?:\.\d+)?)\s*(?:元)?\s*[-~—–至到]\s*(\d+(?:\.\d+)?)\s*元?\s*(?:\/月|每月)?/)
  if (m && Math.max(Number(m[1]), Number(m[2])) >= 1000 && /元|\/月|每月/.test(compact)) {
    return toFixed(Number(m[1]), Number(m[2]), 'yuan', 'monthly')
  }

  m = compact.match(/(?:月薪|薪资|工资|税前|到手|底薪)[^\d]{0,4}(\d+(?:\.\d+)?)(?:[-~—–至到](\d+(?:\.\d+)?))?\s*([kK千万])?/)
  if (m) {
    const unit = m[3] || ''
    const a = Number(m[1]); const b = m[2] ? Number(m[2]) : undefined
    if (unit === '万') return toFixed(a * 10, b === undefined ? undefined : b * 10, 'month', 'monthly')
    if (unit === '千' || unit.toLowerCase() === 'k') return toFixed(a, b, 'month', 'monthly')
    if (a >= 1000) return toFixed(a, b, 'yuan', 'monthly')
    if (a < 100) return toFixed(a, b, 'month', 'monthly')
    return toFixed(a / 1000, b === undefined ? undefined : b / 1000, 'month', 'monthly')
  }

  m = compact.match(/(\d+(?:\.\d+)?)[-~—–至到](\d+(?:\.\d+)?)\s*[kK千]/)
  if (m) return toFixed(Number(m[1]), Number(m[2]), 'month', 'monthly')
  m = compact.match(/(\d+(?:\.\d+)?)[-~—–至到](\d+(?:\.\d+)?)\s*万/)
  if (m) return toFixed(Number(m[1]) * 10, Number(m[2]) * 10, 'month', 'monthly')
  m = compact.match(/(\d+(?:\.\d+)?)\s*[kK千]\s*(?:以上|\+|起)?/)
  if (m) return toFixed(Number(m[1]), undefined, 'month', 'monthly')
  m = compact.match(/(\d+(?:\.\d+)?)\s*万(?:元)?(?:\/月|每月|月)?/)
  if (m) {
    const n = Number(m[1])
    const monthly = n < 10 || /月薪|底薪|税前|到手|工资|薪资|月|薪/.test(compact)
    return monthly ? toFixed(n * 10, undefined, 'month', 'monthly') : toFixed(n * 10, undefined, 'year', 'annual')
  }
  m = compact.match(/(\d+(?:\.\d+)?)\s*元\s*(?:\/月|每月)/)
  if (m) return toFixed(Number(m[1]), undefined, 'yuan', 'monthly')
  return null
}

/** A job-board experience requirement; `max: null` means no upper bound. */
export interface ParsedExperience {
  min: number
  max: number | null
  label: string
}

/** Parse common Chinese experience strings. max=null means no upper bound. */
export function parseExperience(text: unknown): ParsedExperience | null {
  const raw = clean(text)
  if (!raw) return null
  const cnDigit: Record<string, number> = { '零': 0, '一': 1, '二': 2, '两': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9 }
  const chineseNumber = (value: string): number => {
    if (/^\d+(?:\.\d+)?$/.test(value)) return Number(value)
    if (value === '十') return 10
    if (value.includes('十')) {
      const parts = value.split('十')
      const tens = parts[0] ? cnDigit[parts[0]] : 1
      const ones = parts[1] ? cnDigit[parts[1]] : 0
      return Number.isFinite(tens) && Number.isFinite(ones) ? tens * 10 + ones : NaN
    }
    let n = 0
    for (const ch of value) { if (!(ch in cnDigit)) return NaN; n = n * 10 + cnDigit[ch] }
    return n
  }
  let t = norm(raw).replace(/\s+/g, '')
  t = t.replace(/([零一二两三四五六七八九十]+)(?=年)/g, (value) => {
    const n = chineseNumber(value)
    return Number.isFinite(n) ? String(n) : value
  })
  if (/不限|无经验|经验无要求/.test(t)) return { min: 0, max: null, label: raw }
  if (/应届|在校/.test(t)) return { min: 0, max: 1, label: raw }
  let m = t.match(/(\d+(?:\.\d+)?)年(?:及以上|或以上|及更高|起)/)
  if (m) return { min: Number(m[1]), max: null, label: raw }
  m = t.match(/(\d+(?:\.\d+)?)[-—–~至到](\d+(?:\.\d+)?)年/)
  if (m) return { min: Number(m[1]), max: Number(m[2]), label: raw }
  m = t.match(/(\d+(?:\.\d+)?)年以上/)
  if (m) return { min: Number(m[1]), max: null, label: raw }
  m = t.match(/(\d+(?:\.\d+)?)年(?:以内|以下)/)
  if (m) return { min: 0, max: Number(m[1]), label: raw }
  m = t.match(/(\d+(?:\.\d+)?)年/)
  if (m) return { min: Number(m[1]), max: null, label: raw }
  return null
}

/** A parsed degree requirement; `level: 0` means no requirement. */
export interface ParsedDegree {
  level: number
  label: string
}

export function parseDegree(text: unknown): ParsedDegree | null {
  const raw = clean(text)
  if (!raw) return null
  const unrequired = /学历不限|不限学历|学历无要求|无学历要求|学历要求不限|^不限$|^无要求$/i.test(raw.trim())
  if (unrequired) return { level: 0, label: '不限' }
  const requirementText = norm(raw)
    .replace(/[（(][^）)]*(?:优先|加分|更佳)[^）)]*[）)]/g, '')
    .split(/[，,；;。]/)
    .filter(part => !/(优先|加分|更佳|佳)/.test(part))
    .join(' ')
  let best: { level: number; label: string } | null = null
  for (const [label, level] of DEGREE_LEVELS) {
    if (requirementText.includes(norm(label)) && (best === null || level < best.level)) best = { level, label }
  }
  return best
}

export function degreeLabel(level: number | null | undefined): string | null {
  if (level === null || level === undefined) return null
  if (level <= 0) return '不限'
  if (level >= 6) return '博士'
  if (level === 5) return '硕士'
  if (level === 4) return '本科'
  if (level === 3) return '大专'
  if (level === 2) return '高中/中专'
  return '初中'
}

function detectCities(text: unknown): string[] {
  const t = norm(text)
  const found: Array<{ city: string; at: number }> = []
  for (const city of CITIES) {
    const at = t.indexOf(norm(city))
    if (at >= 0) found.push({ city, at })
  }
  return found.sort((a, b) => a.at - b.at).map(x => x.city)
}

/** Salary figures the request text itself suggests. */
interface SalaryIntent {
  minMonthlySalaryK?: number
  targetMonthlySalaryK?: number
}

/** Very small Chinese/English salary intent extractor for the request text. */
function salaryIntentFromText(text: unknown): SalaryIntent {
  const compact = clean(text).replace(/\s+/g, '').replace(/[，,]/g, '')
  if (!compact) return {}
  let m = compact.match(/年薪[^\d]{0,4}(\d+(?:\.\d+)?)(?:[-~—–至到](\d+(?:\.\d+)?))?(?:万|w|W)?/)
  if (m) {
    const minK = round1(Number(m[1]) * 10000 / 12 / 1000)
    const maxK = m[2] ? round1(Number(m[2]) * 10000 / 12 / 1000) : minK
    return { minMonthlySalaryK: minK, targetMonthlySalaryK: round1((minK + maxK) / 2) }
  }
  m = compact.match(/(?:月薪|工资|薪资|税前|到手|底薪)[^\d]{0,4}(\d+(?:\.\d+)?)(?:[-~—–至到](\d+(?:\.\d+)?))?\s*([kK千万])?/)
  if (m) {
    let a = Number(m[1]); let b = m[2] ? Number(m[2]) : a
    const unit = m[3] || ''
    if (unit === '万') { a *= 10; b *= 10 }
    else if (unit !== '千' && unit.toLowerCase() !== 'k' && a >= 1000) { a /= 1000; b /= 1000 }
    return { minMonthlySalaryK: round1(Math.min(a, b)), targetMonthlySalaryK: round1((a + b) / 2) }
  }
  m = compact.match(/(\d+(?:\.\d+)?)[-~—–至到](\d+(?:\.\d+)?)\s*[kK千]/)
  if (m) {
    const a = Number(m[1]); const b = Number(m[2])
    return { minMonthlySalaryK: round1(a), targetMonthlySalaryK: round1((a + b) / 2) }
  }
  m = compact.match(/(\d+(?:\.\d+)?)\s*[kK千]\s*(?:以上|\+|起)?/)
  if (m) return { minMonthlySalaryK: round1(Number(m[1])), targetMonthlySalaryK: round1(Number(m[1])) }
  m = compact.match(/(\d+(?:\.\d+)?)\s*万\s*(?:以上|\+|起)?/)
  if (m) return { minMonthlySalaryK: round1(Number(m[1]) * 10), targetMonthlySalaryK: round1(Number(m[1]) * 10) }
  return {}
}

export function normalizeProfile(input: ProfileInput | NormalizedProfile | null | undefined = {}): NormalizedProfile {
  const p: ProfileInput = input && typeof input === 'object' ? input as ProfileInput : {}
  const rawDescription = clean(p.rawDescription ?? p.raw ?? p.description ?? '')
  const desiredRoles = asStringList(p.desiredRoles ?? p.targetRoles ?? p.roles)
  const currentTitle = clean(p.currentTitle ?? p.title)
  const explicitSkills = asStringList(p.skills).map(canonicalSkillLabel)
  const inferred = extractSkills([rawDescription, currentTitle, ...asStringList(p.strengths), ...asStringList(p.achievements)].join(' '))
  const skills = uniq([...explicitSkills, ...inferred])
  let yearsExperience = numeric(p.yearsExperience ?? p.years)
  if (yearsExperience === null && rawDescription) {
    const m = rawDescription.match(/(\d+(?:\.\d+)?)\s*年(?:以上)?(?:工作|从业|开发|相关)?经验/)
    if (m) yearsExperience = Number(m[1])
  }
  const min = numeric(p.minMonthlySalaryK ?? p.minSalaryK ?? p.salaryMinK)
  const target = numeric(p.targetMonthlySalaryK ?? p.targetSalaryK ?? p.salaryMaxK)
  const educationRaw = p.education
  const education = typeof educationRaw === 'string'
    ? educationRaw.trim()
    : clean((educationRaw as { level?: string; degree?: string } | null | undefined)?.level ?? (educationRaw as { level?: string; degree?: string } | null | undefined)?.degree ?? '')
  const workModes = asStringList(p.workModes ?? p.workMode).map(v => norm(v)).map(v => {
    if (/remote|远程|居家|在家/.test(v)) return 'remote'
    if (/hybrid|混合/.test(v)) return 'hybrid'
    if (/onsite|现场|坐班|到岗/.test(v)) return 'onsite'
    return v
  })
  return {
    rawDescription,
    desiredRoles,
    currentTitle,
    yearsExperience,
    skills,
    strengths: asStringList(p.strengths),
    achievements: asStringList(p.achievements),
    education,
    certificates: asStringList(p.certificates),
    cities: asStringList(p.cities),
    workModes: uniq(workModes),
    minMonthlySalaryK: min,
    targetMonthlySalaryK: target,
    companyPreferences: asStringList(p.companyPreferences),
    industries: asStringList(p.industries),
    avoid: asStringList(p.avoid),
    dealbreakers: asStringList(p.dealbreakers),
    notes: clean(p.notes),
    jobType: clean(p.jobType),
  }
}

export function profileReadiness(profile: unknown): ProfileReadiness {
  const p = normalizeProfile(profile as ProfileInput | null | undefined)
  const missing: ProfileReadiness['missing'] = []
  let score = 0
  if (p.rawDescription || (p.currentTitle && p.skills.length >= 2)) score += 25
  else missing.push({ field: 'rawDescription', priority: 'high', question: '请用两三句话描述你的职业经历、核心技能和一个代表性成果。' })
  if (p.desiredRoles.length || p.currentTitle) score += 20
  else missing.push({ field: 'desiredRoles', priority: 'high', question: '你希望找什么方向、什么岗位？如果不确定，也可以告诉我你过去做过什么，我来提方向。' })
  if (p.skills.length >= 2) score += 20
  else missing.push({ field: 'skills', priority: 'high', question: '你最擅长的 3–5 项技能或工具是什么？' })
  if (p.yearsExperience !== null) score += 15
  else missing.push({ field: 'yearsExperience', priority: 'medium', question: '你有多少年相关工作经验？最高学历是什么？' })
  if (p.cities.length) score += 10
  else missing.push({ field: 'cities', priority: 'high', question: '你希望在哪些城市工作？是否接受远程或混合办公？' })
  if (p.minMonthlySalaryK !== null || p.targetMonthlySalaryK !== null) score += 10
  else missing.push({ field: 'salary', priority: 'medium', question: '你的期望薪资和最低可接受月薪（税前，K/月）大概是多少？' })
  if (p.education) score += 5
  return { score: clamp(score), missing }
}

function normalizeWeightMap(input: Partial<WeightMap> | null | undefined): WeightMap {
  const base: WeightMap = { ...DEFAULT_WEIGHTS }
  for (const key of Object.keys(base) as WeightKey[]) {
    const v = numeric(input?.[key])
    if (v !== null && v > 0) base[key] = v
  }
  const total = Object.values(base).reduce((a, b) => a + b, 0)
  const scaled = (Object.entries(base) as Array<[WeightKey, number]>).map(([key, value]) => ({ key, raw: value * 100 / total, floor: Math.floor(value * 100 / total) }))
  let remainder = 100 - scaled.reduce((a, b) => a + b.floor, 0)
  scaled.sort((a, b) => (b.raw - b.floor) - (a.raw - a.floor))
  const out = {} as WeightMap
  for (const item of scaled) out[item.key] = item.floor
  for (let i = 0; i < scaled.length && remainder > 0; i++, remainder--) out[scaled[i].key]++
  return out
}

export function normalizeWeights(input: Partial<WeightMap> | null | undefined): WeightMap {
  return normalizeWeightMap(input)
}

function detectRoleFamilies(textLower: string, profile: NormalizedProfile, overrides: BriefOverrides = {}): SearchBrief['roleFamilies'] {
  const fromProfile = [...(profile.desiredRoles ?? []), profile.currentTitle ?? ''].join(' ')
  const hay = norm([textLower, fromProfile].join(' '))
  const forced = clean(overrides.roleFamily)
  const all = ROLE_CATALOG.map(family => {
    let score = 0
    const evidence: string[] = []
    for (const term of family.core) if (hasTerm(hay, term)) { score += 5; evidence.push(term) }
    for (const term of family.synonyms) if (hasTerm(hay, term)) { score += 3; evidence.push(term) }
    for (const term of family.adjacent) if (hasTerm(hay, term)) { score += 1; evidence.push(term) }
    if (forced && (family.key === forced || family.label === forced)) score += 100
    return { key: family.key, label: family.label, score, evidence: uniq(evidence).slice(0, 4) }
  }).filter(x => x.score > 0).sort((a, b) => b.score - a.score)
  const topScore = all[0]?.score ?? 0
  const kept = all.filter(x => x.score >= Math.max(3, topScore * 0.25)).slice(0, 3)
  return kept.map(x => ({
    key: x.key, label: x.label, confidence: clamp(Math.round(x.score * 12)),
    evidence: x.evidence,
  }))
}

function roleByKey(key: string): RoleFamily | null {
  return ROLE_CATALOG.find(f => f.key === key) ?? null
}

function buildSearchQueries(families: SearchBrief['roleFamilies'], profile: NormalizedProfile, overrides: BriefOverrides): SearchQuery[] {
  const out: SearchQuery[] = []
  const push = (query: unknown, kind: SearchQuery['kind'], why: string): void => {
    const q = clean(query)
    if (!q || out.some(x => norm(x.query) === norm(q))) return
    out.push({ query: q, kind, why })
  }
  const explicit = asStringList(overrides.desiredRoles)
  for (const role of explicit) push(role, 'core', '来自确认过的目标岗位')
  for (const f of families.slice(0, 2)) {
    const fam = roleByKey(f.key)
    if (!fam) continue
    push(fam.core[0], 'core', '核心岗位名称，优先搜索')
    if (fam.core[1]) push(fam.core[1], 'core', '核心岗位名称的常见写法')
    for (const s of fam.synonyms.slice(0, 2)) push(s, 'synonym', '同义搜索词，扩大覆盖面')
    if (fam.adjacent[0]) push(fam.adjacent[0], 'adjacent', '相邻岗位，避免漏掉可迁移的机会')
    const hinted = profile.skills.filter(skill => fam.skillHints.some(h => norm(h) === norm(skill) || norm(h).includes(norm(skill)) || norm(skill).includes(norm(h))))
    for (const skill of hinted.slice(0, 2)) push(`${skill} ${fam.label}`, 'skill', '技能 + 方向的组合词，补充细分机会')
  }
  return out.slice(0, 12)
}

function extractWorkModes(text: unknown): string[] {
  const t = norm(text)
  const modes: string[] = []
  if (/远程|居家办公|在家办公|remote/.test(t)) modes.push('remote')
  if (/混合办公|混合工作|弹性办公|hybrid/.test(t)) modes.push('hybrid')
  if (/现场办公|坐班|到岗|onsite/.test(t)) modes.push('onsite')
  return modes
}

function dealbreakerCodesFrom(values: readonly string[] | null | undefined): string[] {
  const codes: string[] = []
  for (const value of values ?? []) {
    const d = norm(value)
    if (/加班|大小周|单休|太累|不卷|wlb|工作生活平衡/.test(d) && !codes.includes('overtime')) codes.push('overtime')
    if (/出差|驻场|派驻/.test(d) && !codes.includes('travel')) codes.push('travel')
    if (/夜班|倒班|两班倒|轮班/.test(d) && !codes.includes('night_shift')) codes.push('night_shift')
    if (/销售/.test(d) && !codes.includes('sales')) codes.push('sales')
  }
  return codes
}

function detectDealbreakers(
  text: unknown,
  profile: NormalizedProfile,
  extraDealbreakers: unknown = [],
): { labels: string[]; codes: string[] } {
  const t = norm(text)
  const labels: string[] = []
  const codes: string[] = []
  const add = (code: string, label: string): void => { if (!codes.includes(code)) { codes.push(code); labels.push(label) } }
  if (/不加班|不想加班|不要加班|别加班|少加班|拒绝加班|不卷|wlb|work[ -]?life|965|955|双休|工作生活平衡|不想太累|不要太累/.test(t)) add('overtime', '不接受高频加班')
  if (/不出差|不想出差|不要出差|少出差/.test(t)) add('travel', '不接受频繁出差')
  if (/不倒班|不上夜班|不熬夜|不夜班/.test(t)) add('night_shift', '不接受夜班/倒班')
  if (/(?:不|不想|不做|不考虑|拒绝)[^，。；;]{0,4}销售/.test(t)) add('sales', '不做销售岗')
  const all = [...(profile.dealbreakers ?? []), ...asStringList(extraDealbreakers)]
  const derived = dealbreakerCodesFrom(all)
  for (const code of derived) {
    if (code === 'overtime') add(code, '不接受高频加班')
    if (code === 'travel') add(code, '不接受频繁出差')
    if (code === 'night_shift') add(code, '不接受夜班/倒班')
    if (code === 'sales') add(code, '不做销售岗')
  }
  return { labels: uniq(labels), codes: uniq(codes) }
}

function detectCompanyPreferences(text: unknown, profile: NormalizedProfile): string[] {
  const prefs: string[] = [...(profile.companyPreferences ?? [])]
  const t = norm(text)
  if (/大厂|大公司|头部公司|互联网大厂|知名企业/.test(t)) prefs.push('大厂')
  if (/国企|央企|国有企业|中央企业/.test(t)) prefs.push('国企')
  if (/外企|外资企业|外资/.test(t)) prefs.push('外企')
  if (/上市公司|已上市/.test(t)) prefs.push('上市公司')
  if (/初创|创业公司|早期团队/.test(t)) prefs.push('初创')
  if (/稳定/.test(t)) prefs.push('稳定')
  return uniq(prefs)
}

/** Arguments accepted by `createBrief`. */
export interface CreateBriefOptions {
  requestText: string
  profile?: ProfileInput | NormalizedProfile | null
  overrides?: BriefOverrides
  now?: Date | string
}

export function createBrief({ requestText, profile, overrides = {}, now = new Date() }: CreateBriefOptions): SearchBrief {
  const text = clean(requestText)
  if (!text) throw new Error('requestText is required: quote the user request in their own words.')
  const p = normalizeProfile(profile)
  const o: BriefOverrides = overrides && typeof overrides === 'object' ? overrides : {}
  const families = detectRoleFamilies(text, p, o)
  const overrideRoles = asStringList(o.desiredRoles)
  const targetTitles: string[] = []
  for (const r of overrideRoles) targetTitles.push(r)
  if (!targetTitles.length) {
    for (const f of families.slice(0, 2)) {
      const fam = roleByKey(f.key)
      if (!fam) continue
      for (const title of [...fam.core, ...fam.synonyms]) if (!targetTitles.includes(title)) targetTitles.push(title)
    }
  }
  if (!targetTitles.length && p.desiredRoles.length) targetTitles.push(...p.desiredRoles)
  const adjacentTitles = uniq(families.flatMap(f => roleByKey(f.key)?.adjacent ?? []))
  const overrideCities = asStringList(o.cities)
  const cities = overrideCities.length ? overrideCities : uniq([...detectCities(text), ...p.cities])
  const overrideModes = asStringList(o.workModes)
  const workModes = uniq((overrideModes.length ? overrideModes : [...extractWorkModes(text), ...p.workModes])
    .map(v => norm(v)).map(v => /remote|远程|居家/.test(v) ? 'remote' : /混合|hybrid/.test(v) ? 'hybrid' : /现场|坐班|onsite/.test(v) ? 'onsite' : v))

  const salaryIntent = salaryIntentFromText(text)
  const minMonthlyK = numeric(o.minMonthlySalaryK) ?? salaryIntent.minMonthlySalaryK ?? p.minMonthlySalaryK
  const targetMonthlyK = numeric(o.targetMonthlySalaryK) ?? salaryIntent.targetMonthlySalaryK ?? p.targetMonthlySalaryK

  const deal = detectDealbreakers(text, p, o.dealbreakers)
  const excludedTitles = uniq([...asStringList(o.exclude), ...asStringList(o.excludedTitles), ...p.avoid,
    ...(/(?:不|不想|不做|不考虑|拒绝)[^，。；;]{0,4}销售/.test(norm(text)) ? ['销售'] : [])])

  const rawWeights: WeightMap = { ...DEFAULT_WEIGHTS }
  const weightReasons: string[] = []
  const boost = (key: WeightKey, amount: number, reason: string): void => { rawWeights[key] += amount; weightReasons.push(reason) }
  if (/钱多|钱多一点|高薪|工资高|薪资高|薪水高|待遇好|收入高|多赚|涨薪|工资高点|薪资高点/.test(text)) boost('compensation', 16, '“钱多/高薪”→ 提高薪资权重')
  if (deal.codes.includes('overtime')) boost('workLife', 16, '“不加班/不想太累”→ 提高工作强度权重')
  if (/大厂|大公司|头部公司|知名企业|国企|央企|外企|上市公司|稳定/.test(text)) boost('company', 14, '提到公司类型或稳定性 → 提高公司偏好权重')
  if (/离家近|通勤|附近|本地|不想搬家/.test(text)) boost('location', 12, '“离家近/通勤”→ 提高地点权重')
  if (/成长|发展|学习|进步|前景|技术氛围|平台好/.test(text)) { boost('skills', 8, '“成长/发展”→ 提高技能权重'); boost('role', 4, '“成长/发展”→ 提高岗位方向权重') }
  const weights = normalizeWeightMap(rawWeights)

  const searchQueries = buildSearchQueries(families, p, o)
  if (!searchQueries.length && targetTitles.length) searchQueries.push({ query: targetTitles[0], kind: 'core', why: '来自目标岗位描述' })

  const questions: SearchBrief['questions'] = []
  if (!families.length && !targetTitles.length) questions.push({ id: 'role', priority: 'high', question: '你希望找哪个方向、哪些岗位？如果不确定，可以告诉我你过去做过什么，我来给建议。' })
  if (!cities.length) questions.push({ id: 'city', priority: 'high', question: '你希望在哪些城市工作？是否接受远程或混合办公？' })
  if (minMonthlyK === null && targetMonthlyK === null) questions.push({ id: 'salary', priority: 'high', question: '你的期望月薪和最低可接受月薪（税前）是多少？可以给一个范围。' })
  if (p.yearsExperience === null) questions.push({ id: 'years', priority: 'medium', question: '你有多少年相关工作经验？最高学历是什么？' })
  if (p.skills.length < 2) questions.push({ id: 'skills', priority: 'high', question: '你最擅长的 3–5 项技能或工具是什么？有没有可量化的成果？' })
  if (!workModes.length) questions.push({ id: 'workmode', priority: 'low', question: '你更接受现场办公、混合办公还是远程？' })

  const assumptions: string[] = []
  if (minMonthlyK === null && targetMonthlyK === null) assumptions.push('未提供薪资数字：暂不设薪资下限，薪资维度按中性分处理，找到候选后再确认。')
  if (!cities.length) assumptions.push('未提供城市：首轮只按关键词搜索，不按城市筛除。')
  if (!workModes.length) assumptions.push('未指定办公方式：先不排除现场办公岗位，远程/混合视为加分项。')
  assumptions.push('匹配分只反映简历与 JD 文本证据的接近程度，不代表录用概率；信息不足时会降低置信度。')

  const salaryText = minMonthlyK !== null || targetMonthlyK !== null
    ? `${minMonthlyK ?? '?'}K–${targetMonthlyK ?? '?'}K/月`
    : '薪资待确认'
  const goalSummary = `${cities.length ? cities.join('、') : '城市待定'} · ${targetTitles.slice(0, 2).join(' / ') || '方向待确认'} · ${salaryText}`
  const readiness = profileReadiness(p)

  return {
    version: 1,
    engineVersion: ENGINE_VERSION,
    createdAt: now instanceof Date ? now.toISOString() : new Date(now).toISOString(),
    requestText: text,
    goalSummary,
    roleFamilies: families,
    targetTitles: targetTitles.slice(0, 8),
    adjacentTitles: adjacentTitles.slice(0, 8),
    searchQueries,
    locations: { cities, workModes },
    seniority: clean(o.seniority) || null,
    compensation: { minMonthlyK, targetMonthlyK, currency: 'CNY' },
    dealbreakers: deal.labels,
    dealbreakerCodes: deal.codes,
    exclusions: excludedTitles,
    companyPreferences: detectCompanyPreferences(text, p),
    mustHave: asStringList(o.mustHave),
    weights,
    weightReasons,
    questions,
    assumptions,
    completeness: readiness.score,
    confirmation: { confirmed: false, confirmedAt: null, note: '向用户复述 goalSummary、关键假设和 questions；用户确认后才算 confirmed。' },
    thresholds: { apply: 80, consider: 65 },
  }
}

/** The parsed-JD evidence `confidenceOf` reads. */
interface ConfidenceInput {
  salary: ParsedSalary | null
  exp: ParsedExperience | null
  degree: { level: number; label: string } | null
  skills: string[]
}

/** Score confidence in 0..100 from how much evidence the JD text provides. */
function confidenceOf(job: NormalizedJob, parsed: ConfidenceInput): number {
  let c = 15
  const desc = clean(job.description)
  if (desc.length >= 80) c += 10
  if (desc.length >= 200) c += 15
  if (desc.length >= 500) c += 10
  if (parsed.salary?.minK != null) c += 15
  if (parsed.exp) c += 10
  if (parsed.degree) c += 5
  if (parsed.skills.length) c += 10
  if (asStringList(job.tags).length) c += 5
  if (clean(job.url)) c += 5
  if (clean(job.city)) c += 5
  if (asStringList(job.benefits).length) c += 5
  return clamp(c)
}

function bigrams(value: string): Set<string> {
  const s = norm(value).replace(/[\s·・\-_/（）()【】[\]，,。.!?！？:：]+/g, '')
  const set = new Set<string>()
  for (let i = 0; i < s.length - 1; i++) set.add(s.slice(i, i + 2))
  return set
}

function bigramDice(a: string, b: string): number {
  const A = bigrams(a); const B = bigrams(b)
  if (!A.size || !B.size) return 0
  let hit = 0
  for (const x of A) if (B.has(x)) hit++
  return (2 * hit) / (A.size + B.size)
}

/**
 * A brief as the scorer consumes it. Scoring tolerates a partial or absent
 * brief (a job can be ranked before the user confirms a search brief), so every
 * field is optional and read through `??` defaults.
 */
export type ScoringBrief = Partial<SearchBrief>

function scoreRole(job: NormalizedJob, p: NormalizedProfile, b: ScoringBrief): DimensionScore {
  const title = clean(job.title)
  const text = norm([title, ...asStringList(job.tags), job.description].join(' '))
  for (const ex of b.exclusions ?? []) {
    if (ex && containsTerm(title, ex)) return { score: 0, reason: `岗位标题命中排除方向「${ex}」`, gap: null, hardFail: true }
  }
  const targets = asStringList(b.targetTitles)
  if (!targets.length && p.desiredRoles.length) targets.push(...p.desiredRoles)
  if (!targets.length) {
    const sim = bigramDice(title, p.currentTitle || '')
    if (sim >= 0.25) return { score: Math.round(clamp(sim * 95, 0, 85)), reason: `与当前岗位「${p.currentTitle}」标题相似`, gap: null }
    return { score: 55, reason: '未设置目标岗位，方向匹配按中性分处理', gap: '请补充目标岗位方向' }
  }
  let hit = targets.find(t => containsTerm(title, t))
  if (hit) return { score: 100, reason: `岗位标题直接命中目标方向「${hit}」`, gap: null }
  hit = (b.adjacentTitles ?? []).find(t => containsTerm(title, t))
  if (hit) return { score: 82, reason: `岗位标题命中相邻方向「${hit}」，可迁移但非首选`, gap: '相邻方向，需确认意愿' }
  const sim = Math.max(...targets.map(t => bigramDice(title, t)))
  if (sim >= 0.42) return { score: Math.round(clamp(45 + sim * 55, 45, 90)), reason: `标题与目标方向语义相近（相似度 ${Math.round(sim * 100)}%）`, gap: null }
  const skillHit = p.skills.filter(s => text.includes(norm(s))).length
  if (skillHit >= 3) return { score: 55, reason: `标题不直接匹配，但 JD 出现 ${skillHit} 个你的技能关键词`, gap: '岗位方向可能偏离，建议人工确认' }
  return { score: 20, reason: '岗位标题未命中目标方向或其同义/相邻方向', gap: '方向不匹配' }
}

function scoreSkills(job: NormalizedJob, p: NormalizedProfile): DimensionScore {
  const explicit = asStringList(job.requiredSkills).map(canonicalSkillLabel)
  const tagSkills: string[] = []
  for (const tag of asStringList(job.tags)) tagSkills.push(...extractSkills(tag))
  const descSkills = extractSkills(job.description)
  const required = explicit.length ? explicit : uniq([...tagSkills, ...descSkills])
  if (!required.length) return { score: 60, reason: 'JD 未识别到明确技能要求，技能项按中性分处理', gap: 'JD 技能要求不明确，建议查看原页确认', matched: [], missing: [] }
  const candidate = new Set(p.skills.map(s => norm(s)))
  const matched = required.filter(s => candidate.has(norm(s)))
  const missing = required.filter(s => !candidate.has(norm(s)))
  const coverage = matched.length / required.length
  const score = Math.round(coverage * 100)
  const parts: string[] = []
  if (matched.length) parts.push(`命中 ${matched.join('、')}`)
  if (missing.length) parts.push(`缺少 ${missing.join('、')}`)
  return {
    score, reason: `技能覆盖 ${matched.length}/${required.length}：${parts.join('；') || '无'}`, gap: missing.length ? `未体现：${missing.join('、')}` : null,
    matched, missing,
  }
}

function extractExperienceFromDescription(desc: unknown): ParsedExperience | null {
  const m = clean(desc).match(/(\d+(?:\.\d+)?)\s*[-—~至到]?\s*(\d+(?:\.\d+)?)?\s*年(?:以上)?(?:工作)?经验/)
  if (!m) return null
  const min = Number(m[1]); const max = m[2] ? Number(m[2]) : null
  return { min, max, label: m[0] }
}

function scoreExperience(job: NormalizedJob, p: NormalizedProfile): DimensionScore {
  const exp = parseExperience(job.experienceText) || extractExperienceFromDescription(job.description)
  if (!exp || (exp.min === 0 && exp.max === null)) return { score: 95, reason: '经验要求不限或未写明，默认匹配', gap: null }
  if (p.yearsExperience === null) return { score: 60, reason: '你尚未填写工作年限，按中性分处理', gap: '请补充相关工作经验年限' }
  const y = p.yearsExperience
  if (y < exp.min) {
    const short = exp.min - y
    const score = Math.round(clamp(70 - short * 18, 0, 70))
    return { score, reason: `要求 ${exp.label || `${exp.min}年以上`}，你填写 ${y} 年，差 ${short} 年`, gap: `年限差 ${short} 年` }
  }
  if (exp.max !== null && y > exp.max + 2) return { score: 78, reason: `要求 ${exp.max} 年以内，你填写 ${y} 年，可能资历偏高`, gap: '资历可能高于岗位上限' }
  return { score: 100, reason: `要求 ${exp.label || `${exp.min}年以上`}，你的 ${y} 年经验在区间内`, gap: null }
}

function scoreEducation(job: NormalizedJob, p: NormalizedProfile): DimensionScore {
  const req = parseDegree(job.education) || parseDegree(job.description)
  if (!req || req.level === 0) return { score: 100, reason: '学历要求不限或未写明', gap: null }
  const me = parseDegree(p.education)
  if (!me) return { score: 60, reason: `要求${req.label}，你尚未填写学历，按中性分处理`, gap: '请补充最高学历' }
  if (me.level >= req.level) return { score: 100, reason: `要求${req.label}，你的${me.label}满足`, gap: null }
  const gap = req.level - me.level
  return { score: gap >= 2 ? 20 : 50, reason: `要求${req.label}，你的最高学历为${me.label}`, gap: `学历低 ${gap} 档` }
}

function scoreCompensation(job: NormalizedJob, p: NormalizedProfile, b: ScoringBrief): DimensionScore {
  const sal = parseSalaryText(job.salaryText)
  let minK = sal?.minK ?? numeric(job.salaryMinK)
  let maxK = sal?.maxK ?? numeric(job.salaryMaxK)
  const months = sal?.months ?? numeric(job.salaryMonths) ?? 12
  if (sal?.negotiable) return { score: 45, reason: '薪资面议，无法判断是否达到预期', gap: '薪资面议，建议沟通确认' }
  if (minK === null && maxK === null) return { score: 55, reason: 'JD 未披露可解析的薪资信息', gap: '未披露薪资' }
  if (minK === null) minK = maxK
  if (maxK === null) maxK = minK
  // After the two guards above both figures are numbers.
  const adjMin = (minK as number) * months / 12; const adjMax = (maxK as number) * months / 12
  const wantMin = numeric(b.compensation?.minMonthlyK) ?? p.minMonthlySalaryK
  const wantTarget = numeric(b.compensation?.targetMonthlyK) ?? p.targetMonthlySalaryK
  if (wantMin === null && wantTarget === null) return { score: 60, reason: '你尚未填写期望薪资，无法判断薪资匹配', gap: '未填写期望月薪' }
  const floor = (wantMin ?? wantTarget) as number
  const target = Math.max(wantTarget ?? floor, floor)
  const shown = `${round1(adjMin)}–${round1(adjMax)}K（${months}薪折算）`
  if (adjMax < floor) {
    return { score: Math.round(clamp(adjMax / floor * 45, 0, 45)), reason: `岗位折算月薪 ${shown}，低于你的最低可接受 ${round1(floor)}K`, gap: `薪资低于底线约 ${round1(floor - adjMax)}K` }
  }
  if (adjMin >= target) return { score: 100, reason: `岗位折算月薪 ${shown}，达到你的目标 ${round1(target)}K`, gap: null }
  const ratio = clamp((adjMax - floor) / Math.max(1, target - floor), 0, 1)
  return { score: Math.round(70 + 30 * ratio), reason: `岗位折算月薪 ${shown}，覆盖你的底线 ${round1(floor)}K，接近目标 ${round1(target)}K`, gap: adjMax < target ? '未达到目标薪资' : null }
}

function scoreLocation(job: NormalizedJob, p: NormalizedProfile, b: ScoringBrief): DimensionScore {
  const jobCity = clean(job.city)
  const wants = asStringList(b.locations?.cities).length ? asStringList(b.locations?.cities) : p.cities
  const modes = asStringList(b.locations?.workModes).length ? asStringList(b.locations?.workModes) : p.workModes
  const text = norm([job.description, job.workMode, ...asStringList(job.benefits)].join(' '))
  const isRemote = /remote|远程办公|远程工作|居家办公|在家办公/.test(text) || norm(job.workMode) === 'remote'
  if (isRemote && (modes.includes('remote') || wants.includes('远程'))) return { score: 100, reason: '岗位支持远程，符合你的远程偏好', gap: null }
  if (!jobCity) return { score: 55, reason: 'JD 未写明工作城市', gap: '工作地点未写明' }
  if (!wants.length) return { score: 60, reason: '你未填写期望城市，地点项按中性分处理', gap: '未填写期望城市' }
  if (wants.some(c => containsTerm(jobCity, c) || containsTerm(c, jobCity))) return { score: 100, reason: `工作城市 ${jobCity} 在期望城市内`, gap: null }
  if (modes.includes('remote')) return { score: 48, reason: `工作城市 ${jobCity} 不在期望城市内，但你接受远程（需确认岗位是否支持）`, gap: '城市不同，需确认远程' }
  return { score: 20, reason: `工作城市 ${jobCity} 不在期望城市（${wants.join('、')}）内`, gap: '城市不匹配' }
}

function scoreWorkLife(job: NormalizedJob, p: NormalizedProfile, b: ScoringBrief): DimensionScore {
  const text = norm([job.description, ...asStringList(job.tags), ...asStringList(job.benefits)].join(' '))
  const neg = /996|大小周|单休|经常加班|加班多|强制加班|夜班|倒班|两班倒|轮班|高强度|随时加班/.test(text)
  const pos = /双休|周末双休|955|965|不加班|从不加班|弹性工作|弹性上下班|准点下班|工作生活平衡|wlb|work[ -]?life/.test(text)
  const codes = uniq([...(b.dealbreakerCodes ?? []), ...dealbreakerCodesFrom([...p.dealbreakers ?? [], ...(b.dealbreakers ?? [])])])
  const hitCodes = codes.filter(code => (code === 'overtime' && neg) || (code === 'night_shift' && /夜班|倒班|两班倒|轮班/.test(text)) || (code === 'travel' && /出差|派驻|驻场/.test(text)))
  if (neg) {
    return { score: 20, reason: `JD 出现高强度信号：${negSignal(text)}`, gap: '工作强度可能较高', dealbreakerHit: hitCodes.length > 0, dealbreakerCodes: hitCodes }
  }
  if (pos) return { score: /不加班|从不加班|965|955|wlb|work[ -]?life/.test(text) ? 100 : 88, reason: `JD 有正向工作强度信号：${posSignal(text)}`, gap: null }
  return { score: 60, reason: 'JD 未写明工作时间或加班情况', gap: '加班/双休情况未写明' }
}

function negSignal(text: string): string {
  for (const s of ['996', '大小周', '单休', '强制加班', '经常加班', '加班多', '两班倒', '夜班', '倒班', '轮班', '高强度', '随时加班']) if (text.includes(s)) return s
  return '未明确'
}
function posSignal(text: string): string {
  for (const s of ['双休', '周末双休', '955', '965', '不加班', '从不加班', '弹性工作', '弹性上下班', '准点下班', '工作生活平衡', 'wlb']) if (text.includes(s)) return s
  return '未明确'
}

function scoreCompany(job: NormalizedJob, p: NormalizedProfile, b: ScoringBrief): DimensionScore {
  const prefs = uniq([...(b.companyPreferences ?? []), ...(p.companyPreferences ?? [])])
  if (!prefs.length) return { score: 60, reason: '未设置公司偏好，公司项按中性分处理', gap: null }
  const info = norm([job.companyType, job.companySize, job.companyStage, job.industry, job.description, ...asStringList(job.benefits)].join(' '))
  const map: Record<string, string[]> = {
    '大厂': ['大厂', '大型企业', '头部企业', '知名企业', '互联网大厂', '500强', '世界500强', '万人'],
    '国企': ['国企', '央企', '国有企业', '中央企业', '事业单位'],
    '外企': ['外企', '外资', '外资企业'],
    '上市公司': ['上市公司', '已上市', 'a股', '港股', '纳斯达克'],
    '初创': ['初创', '创业公司', '天使轮', 'a轮', 'b轮'],
    '稳定': ['国企', '央企', '上市公司', '大型企业', '500强', '成熟', '稳健'],
  }
  if (!info) return { score: 55, reason: `有公司偏好（${prefs.join('、')}），但 JD 未提供公司类型/规模信息`, gap: '公司信息不足，需查看公司主页' }
  const hits: string[] = []
  for (const pref of prefs) {
    if (info.includes(norm(pref))) hits.push(pref)
    else if ((map[pref] ?? []).some(x => info.includes(norm(x)))) hits.push(pref)
  }
  if (hits.length) return { score: 100, reason: `公司信息符合偏好：${uniq(hits).join('、')}`, gap: null }
  return { score: 45, reason: `公司信息未命中你的偏好（${prefs.join('、')}）`, gap: '公司偏好未命中' }
}

function gradeOf(score: number): Grade {
  if (score >= 85) return 'S'
  if (score >= 75) return 'A'
  if (score >= 65) return 'B'
  if (score >= 50) return 'C'
  return 'D'
}

function verdictOf(score: number, thresholds: Partial<SearchBrief['thresholds']> | undefined): Verdict {
  if (score >= (thresholds?.apply ?? 80)) return 'apply'
  if (score >= (thresholds?.consider ?? 65)) return 'consider'
  return 'skip'
}

/** Normalise arbitrary model-supplied job data into the shape used by scoring. */
export function normalizeJob(input: JobInput | NormalizedJob | null | undefined): NormalizedJob {
  const j: JobInput = input && typeof input === 'object' ? input as JobInput : {}
  const tags = asStringList(j.tags ?? j.keywords ?? j.labels)
  return {
    id: clean(j.id),
    source: clean(j.source) || 'unknown',
    url: clean(j.url),
    title: clean(j.title),
    company: clean(j.company ?? j.companyName),
    city: clean(j.city ?? j.location ?? j.workCity),
    district: clean(j.district),
    salaryText: clean(j.salaryText ?? j.salary ?? j.salaryRange),
    salaryMinK: numeric(j.salaryMinK),
    salaryMaxK: numeric(j.salaryMaxK),
    salaryMonths: numeric(j.salaryMonths),
    experienceText: clean(j.experienceText ?? j.experience ?? j.exp),
    education: clean(j.education ?? j.degree),
    description: clean(j.description ?? j.jd ?? j.jobDescription ?? j.requirements ?? j.detail),
    tags,
    benefits: asStringList(j.benefits ?? j.welfare),
    requiredSkills: asStringList(j.requiredSkills ?? j.skills),
    niceToHave: asStringList(j.niceToHave),
    companyType: clean(j.companyType),
    companySize: clean(j.companySize),
    companyStage: clean(j.companyStage),
    industry: clean(j.industry),
    workMode: clean(j.workMode),
    recruiterActive: clean(j.recruiterActive),
    postedAt: clean(j.postedAt),
    query: clean(j.query),
  }
}

/** Score one normalised job against a profile and a search brief. */
export function scoreJob(
  jobInput: JobInput | NormalizedJob | null | undefined,
  profileInput: ProfileInput | NormalizedProfile | null | undefined,
  briefInput: ScoringBrief | null | undefined,
): JobMatch {
  const job = normalizeJob(jobInput)
  const p = normalizeProfile(profileInput)
  const b: ScoringBrief = briefInput && typeof briefInput === 'object' ? briefInput : {}
  const weights = normalizeWeightMap({ ...DEFAULT_WEIGHTS, ...(b.weights ?? {}) })

  const role = scoreRole(job, p, b)
  const skills = scoreSkills(job, p)
  const experience = scoreExperience(job, p)
  const education = scoreEducation(job, p)
  const compensation = scoreCompensation(job, p, b)
  const location = scoreLocation(job, p, b)
  const workLife = scoreWorkLife(job, p, b)
  const company = scoreCompany(job, p, b)

  const rawDims: Record<WeightKey, DimensionScore> = { role, skills, experience, education, compensation, location, workLife, company }
  const dimensions: ScoredDimension[] = (Object.entries(rawDims) as Array<[WeightKey, DimensionScore]>).map(([key, d]) => ({
    key, label: WEIGHT_LABELS[key], score: Math.round(d.score), weight: weights[key],
    weighted: round1(d.score * weights[key] / 100), reason: d.reason,
    ...(d.gap ? { gap: d.gap } : {}),
  }))

  let total = dimensions.reduce((sum, d) => sum + d.score * d.weight, 0) / 100
  let hardStop = false
  const hardStopReasons: string[] = []
  if (role.hardFail) { hardStop = true; hardStopReasons.push(role.reason) }
  if (workLife.dealbreakerHit) { hardStop = true; hardStopReasons.push(`命中你的红线：${workLife.reason}`) }
  const mustHaves = asStringList(b.mustHave)
  const evidenceText = norm([job.title, job.company, job.description, ...job.tags, ...job.benefits, job.education, job.experienceText].join(' '))
  const missingMustHaves = mustHaves.filter(term => !evidenceText.includes(norm(term)))
  if (missingMustHaves.length) { hardStop = true; hardStopReasons.push(`未满足你确认的必需条件：${missingMustHaves.join('、')}`) }
  if (hardStop) total = Math.min(total, 35)
  if (total < 0) total = 0
  if (total > 100) total = 100

  const confidence = confidenceOf(job, { salary: parseSalaryText(job.salaryText), exp: parseExperience(job.experienceText), degree: parseDegree(job.education), skills: extractSkills(job.description) })
  const score = Math.round(total * 10) / 10
  const grade: Grade = hardStop ? 'D' : gradeOf(score)
  let verdict: Verdict = hardStop ? 'skip' : verdictOf(score, b.thresholds)
  if (!hardStop && confidence < 45 && score >= 65) verdict = 'verify'

  const risks: string[] = []
  if (workLife.dealbreakerHit) risks.push('红线：' + workLife.reason)
  if (missingMustHaves.length) risks.push(`必需条件未体现：${missingMustHaves.join('、')}`)
  if (job.recruiterActive && /昨日|上周|半年前|很久|不活跃/.test(job.recruiterActive)) risks.push(`招聘者活跃度：${job.recruiterActive}`)
  if (confidence < 45) risks.push('JD 信息不完整，结论需人工核实')
  if (skills.missing?.length) risks.push(`技能缺口：${skills.missing.join('、')}`)

  const topReasons = dimensions.filter(d => d.score >= 75).sort((a, b) => b.weighted - a.weighted).slice(0, 4).map(d => d.reason)
  if (!topReasons.length) topReasons.push(dimensions.slice().sort((a, b) => b.weighted - a.weighted)[0].reason)
  const gaps = dimensions.filter(d => d.gap).map(d => d.gap as string)
  if (hardStopReasons.length) gaps.unshift(...hardStopReasons)

  return {
    jobId: job.id || null,
    title: job.title, company: job.company, city: job.city, salaryText: job.salaryText,
    score, grade, verdict, confidence, hardStop, hardStopReasons,
    matchedSkills: skills.matched ?? [], missingSkills: skills.missing ?? [],
    topReasons: uniq(topReasons), gaps: uniq(gaps), riskFlags: uniq(risks), dimensions,
    weights, summary: `${job.title || '岗位'} @ ${job.company || '未知公司'}：${score} 分（${grade} · ${verdict === 'apply' ? '推荐投递' : verdict === 'consider' ? '可以考虑' : verdict === 'verify' ? '信息待核实' : '不建议'}）`,
  }
}

/** Options for `rankMatches`. */
export interface RankOptions {
  limit?: number
  minScore?: number
  detail?: 'summary' | 'full'
}

export function rankMatches(
  jobs: ReadonlyArray<JobInput | NormalizedJob> | null | undefined,
  profile: ProfileInput | NormalizedProfile | null | undefined,
  brief: ScoringBrief | null | undefined,
  { limit = 10, minScore = 0, detail = 'summary' }: RankOptions = {},
): Array<JobMatch | Omit<JobMatch, 'dimensions' | 'weights'>> {
  const graded: Array<JobMatch & { index: number }> = (jobs ?? []).map((job, index) => ({ index, ...scoreJob(job, profile, brief) }))
    .filter(x => x.score >= minScore)
    .sort((a, b) => b.score - a.score || b.confidence - a.confidence || a.index - b.index)
  const sliced = graded.slice(0, Math.max(1, limit))
  if (detail === 'full') return sliced
  return sliced.map(({ dimensions, weights, ...rest }) => rest)
}

export function summarizeMatches(matches: ReadonlyArray<Pick<JobMatch, 'verdict' | 'score'>>): MatchSummary {
  const counts = { total: matches.length, apply: 0, consider: 0, verify: 0, skip: 0 }
  for (const m of matches) counts[m.verdict] = (counts[m.verdict] ?? 0) + 1
  const scores = matches.map(m => m.score)
  return {
    ...counts,
    averageScore: scores.length ? round1(scores.reduce((a, b) => a + b, 0) / scores.length) : 0,
    topScore: scores.length ? Math.max(...scores) : 0,
  }
}

/** A deterministic, short id when the source page did not supply one. */
export function jobIdFor(job: JobInput | NormalizedJob): string {
  const j = normalizeJob(job)
  const key = j.url || [j.source, j.company, j.title, j.city, j.salaryText].join('|')
  let h = 2166136261
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619) }
  return `jp-${(h >>> 0).toString(36)}`
}

export function formatBrief(brief: SearchBrief | null | undefined): string {
  if (!brief) return 'No search brief yet.'
  const lines = [
    `求职需求：${brief.goalSummary}`,
    `岗位方向：${brief.roleFamilies.map(f => `${f.label}(${f.confidence}%)`).join('、') || '待确认'}`,
    `城市：${brief.locations.cities.join('、') || '待确认'}；办公方式：${brief.locations.workModes.join('、') || '未指定'}`,
    `薪资：最低 ${brief.compensation.minMonthlyK ?? '—'}K / 目标 ${brief.compensation.targetMonthlyK ?? '—'}K`,
    `权重：${(Object.entries(brief.weights) as Array<[WeightKey, number]>).map(([k, v]) => `${WEIGHT_LABELS[k]} ${v}`).join('，')}`,
    `红线：${brief.dealbreakers.join('、') || '无'}；排除：${brief.exclusions.join('、') || '无'}`,
    `搜索词：${brief.searchQueries.map(q => `${q.query}[${q.kind}]`).join('；') || '待确认'}`,
    `完整度：${brief.completeness}；确认状态：${brief.confirmation?.confirmed ? '已确认' : '待确认'}`,
    brief.questions.length ? `待确认问题：\n${brief.questions.map(q => `- [${q.priority}] ${q.question}`).join('\n')}` : '待确认问题：无',
    brief.assumptions.length ? `当前假设：\n${brief.assumptions.map(a => `- ${a}`).join('\n')}` : '',
  ]
  return lines.filter(Boolean).join('\n')
}
