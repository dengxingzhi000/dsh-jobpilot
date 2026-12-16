/**
 * Shared JobPilot domain types.
 *
 * These types describe the persisted state file, the matching engine's inputs
 * and outputs, and the dashboard projection. They are intentionally permissive
 * where the data originates from a model or an uploaded file: callers pass
 * unknown JSON, `normalizeJob` / `normalizeProfile` coerce it, and everything
 * downstream sees a well-formed record.
 */

/** Milliseconds since epoch, ISO-8601 string: both appear in persisted state. */
export type IsoTimestamp = string

/* ------------------------------------------------------------------ */
/* Career profile                                                      */
/* ------------------------------------------------------------------ */

/** Values a caller may supply for a profile (model tool args, resume, UI). */
export interface ProfileInput {
  rawDescription?: string
  raw?: string
  description?: string
  desiredRoles?: string[] | string
  targetRoles?: string[] | string
  roles?: string[] | string
  currentTitle?: string
  title?: string
  yearsExperience?: number | string | null
  years?: number | string | null
  skills?: string[] | string
  strengths?: string[] | string
  achievements?: string[] | string
  education?: string | { level?: string; degree?: string } | null
  certificates?: string[] | string
  cities?: string[] | string
  workModes?: string[] | string
  workMode?: string[] | string
  minMonthlySalaryK?: number | string | null
  minSalaryK?: number | string | null
  salaryMinK?: number | string | null
  targetMonthlySalaryK?: number | string | null
  targetSalaryK?: number | string | null
  salaryMaxK?: number | string | null
  companyPreferences?: string[] | string
  industries?: string[] | string
  avoid?: string[] | string
  dealbreakers?: string[] | string
  notes?: string
  jobType?: string
}

/** The normalized profile produced by `normalizeProfile`. */
export interface NormalizedProfile {
  rawDescription: string
  desiredRoles: string[]
  currentTitle: string
  yearsExperience: number | null
  skills: string[]
  strengths: string[]
  achievements: string[]
  education: string
  certificates: string[]
  cities: string[]
  workModes: string[]
  minMonthlySalaryK: number | null
  targetMonthlySalaryK: number | null
  companyPreferences: string[]
  industries: string[]
  avoid: string[]
  dealbreakers: string[]
  notes: string
  jobType: string
}

/** One unanswered question `profileReadiness` reports. */
export interface ReadinessGap {
  field: string
  priority: 'high' | 'medium' | 'low'
  question: string
}

export interface ProfileReadiness {
  score: number
  missing: ReadinessGap[]
}

/* ------------------------------------------------------------------ */
/* Jobs                                                                */
/* ------------------------------------------------------------------ */

/** Values a caller may supply for one job (model tool args, site parser). */
export interface JobInput {
  id?: string
  source?: string
  url?: string
  title?: string
  company?: string
  companyName?: string
  city?: string
  location?: string
  workCity?: string
  district?: string
  salaryText?: string
  salary?: string
  salaryRange?: string
  salaryMinK?: number | string | null
  salaryMaxK?: number | string | null
  salaryMonths?: number | string | null
  experienceText?: string
  experience?: string
  exp?: string
  education?: string
  degree?: string
  /** Job nature as the source page states it (全职/实习/兼职). */
  jobType?: string
  description?: string
  jd?: string
  jobDescription?: string
  requirements?: string
  detail?: string
  tags?: string[] | string
  keywords?: string[] | string
  labels?: string[] | string
  benefits?: string[] | string
  welfare?: string[] | string
  requiredSkills?: string[] | string
  skills?: string[] | string
  niceToHave?: string[] | string
  companyType?: string
  companySize?: string
  companyStage?: string
  industry?: string
  workMode?: string
  recruiterActive?: string
  postedAt?: string
  query?: string
}

/** The normalized job produced by `normalizeJob`. */
export interface NormalizedJob {
  id: string
  source: string
  url: string
  title: string
  company: string
  city: string
  district: string
  salaryText: string
  salaryMinK: number | null
  salaryMaxK: number | null
  salaryMonths: number | null
  experienceText: string
  education: string
  description: string
  tags: string[]
  benefits: string[]
  requiredSkills: string[]
  niceToHave: string[]
  companyType: string
  companySize: string
  companyStage: string
  industry: string
  workMode: string
  recruiterActive: string
  postedAt: string
  query: string
}

/** A job as persisted in the store: normalized fields plus bookkeeping. */
export interface StoredJob extends NormalizedJob {
  firstSeenAt?: IsoTimestamp
  addedAt?: IsoTimestamp
  updatedAt?: IsoTimestamp
}

/* ------------------------------------------------------------------ */
/* Search brief                                                        */
/* ------------------------------------------------------------------ */

export type WeightKey =
  | 'role'
  | 'skills'
  | 'experience'
  | 'education'
  | 'compensation'
  | 'location'
  | 'workLife'
  | 'company'

export type WeightMap = Record<WeightKey, number>

export interface RoleFamilyMatch {
  key: string
  label: string
  confidence: number
  evidence: string[]
}

export type QueryKind = 'core' | 'synonym' | 'skill' | 'adjacent'

export interface SearchQuery {
  query: string
  kind: QueryKind
  why: string
}

export interface BriefQuestion {
  id: string
  priority: 'high' | 'medium' | 'low'
  question: string
}

export interface BriefConfirmation {
  confirmed: boolean
  confirmedAt: IsoTimestamp | null
  userQuote?: string
  note: string
}

/** Caller-supplied overrides for `createBrief`. Everything is optional. */
export interface BriefOverrides {
  desiredRoles?: string[] | string
  cities?: string[] | string
  workModes?: string[] | string
  minMonthlySalaryK?: number | string | null
  targetMonthlySalaryK?: number | string | null
  dealbreakers?: string[] | string
  exclude?: string[] | string
  excludedTitles?: string[] | string
  mustHave?: string[] | string
  roleFamily?: string
  seniority?: string
  weights?: Partial<WeightMap>
}

export interface SearchBrief {
  version: number
  engineVersion: number
  createdAt: IsoTimestamp
  requestText: string
  goalSummary: string
  roleFamilies: RoleFamilyMatch[]
  targetTitles: string[]
  adjacentTitles: string[]
  searchQueries: SearchQuery[]
  locations: { cities: string[]; workModes: string[] }
  seniority: string | null
  compensation: {
    minMonthlyK: number | null
    targetMonthlyK: number | null
    currency: string
  }
  dealbreakers: string[]
  dealbreakerCodes: string[]
  exclusions: string[]
  companyPreferences: string[]
  mustHave: string[]
  weights: WeightMap
  weightReasons: string[]
  questions: BriefQuestion[]
  assumptions: string[]
  completeness: number
  confirmation: BriefConfirmation
  thresholds: { apply: number; consider: number }
}

/* ------------------------------------------------------------------ */
/* Matching                                                            */
/* ------------------------------------------------------------------ */

export type Grade = 'S' | 'A' | 'B' | 'C' | 'D'
export type Verdict = 'apply' | 'consider' | 'verify' | 'skip'

/** One scored dimension before weighting metadata is attached. */
export interface DimensionScore {
  score: number
  reason: string
  gap?: string | null
  hardFail?: boolean
  dealbreakerHit?: boolean
  dealbreakerCodes?: string[]
  matched?: string[]
  missing?: string[]
}

/** A dimension as returned to the model and the dashboard. */
export interface ScoredDimension {
  key: WeightKey
  label: string
  score: number
  weight: number
  weighted: number
  reason: string
  gap?: string
}

/** One row of resume-vs-JD evidence (`resume.ts`). */
export interface ResumeMatchChunk {
  id: string
  heading: string
  text: string
  similarity: number
}

export interface ResumeMatch {
  score: number
  topSimilarity: number
  topChunks: ResumeMatchChunk[]
  matchedSkills: string[]
}

/** The result of scoring one job against a profile and a brief. */
export interface JobMatch {
  jobId: string | null
  title: string
  company: string
  city: string
  salaryText: string
  score: number
  grade: Grade
  verdict: Verdict
  confidence: number
  hardStop: boolean
  hardStopReasons: string[]
  matchedSkills: string[]
  missingSkills: string[]
  topReasons: string[]
  gaps: string[]
  riskFlags: string[]
  dimensions: ScoredDimension[]
  weights: WeightMap
  summary: string
  resumeMatch?: ResumeMatch
}

/** `summarizeMatches` output. */
export interface MatchSummary {
  total: number
  apply: number
  consider: number
  verify: number
  skip: number
  averageScore: number
  topScore: number
}

/* ------------------------------------------------------------------ */
/* Tracking and approvals                                              */
/* ------------------------------------------------------------------ */

export type SessionStatus =
  | 'new'
  | 'shortlisted'
  | 'contacted'
  | 'replied'
  | 'resume_requested'
  | 'resume_sent'
  | 'applied'
  | 'interview_scheduled'
  | 'interviewed'
  | 'offer'
  | 'rejected'
  | 'withdrawn'
  | 'archived'

export type ApprovalKind = 'greeting' | 'application' | 'resume_share' | 'follow_up' | 'other'

export type ApprovalStatus = 'pending' | 'confirmed' | 'sent' | 'cancelled'

export interface StatusHistoryEntry {
  at: IsoTimestamp
  from: SessionStatus | undefined
  to: SessionStatus
  note: string
}

export interface JobTrack {
  jobId: string
  status: SessionStatus
  note: string
  nextFollowUpAt: string | null
  createdAt: IsoTimestamp
  updatedAt: IsoTimestamp
  history: StatusHistoryEntry[]
  source?: string
  manualOutreach?: boolean
}

export interface Approval {
  id: string
  jobId: string
  kind: ApprovalKind
  text: string
  status: ApprovalStatus
  createdAt: IsoTimestamp
  confirmedAt?: IsoTimestamp
  sentAt?: IsoTimestamp
  userQuote?: string
  evidence?: string
  /** True when a standing dashboard authorization confirmed this instead of a per-job ask. */
  auto?: boolean
  note?: string
}

export interface SessionEvent {
  at: IsoTimestamp
  type: string
  summary: string
}

export interface SearchLogEntry {
  at: IsoTimestamp
  query: string
  submitted: number
  newCount: number
}

/* ------------------------------------------------------------------ */
/* Resume                                                              */
/* ------------------------------------------------------------------ */

export interface ResumeSection {
  heading: string
  text: string
}

export interface ResumeChunk {
  id: string
  index: number
  heading: string
  text: string
  charCount: number
  tokenEstimate: number
  keywords: string[]
  embedding: number[]
  embeddingModel: string
}

export interface ResumeBasics {
  name: string
  phone: string
  email: string
  city: string
  yearsExperience: number | null
  education: string
  currentTitle: string
  desiredRoles: string[]
  skills: string[]
  summary: string
}

export interface ResumeRecord {
  id: string
  fileName: string
  mime: string
  size: number
  uploadedAt: IsoTimestamp
  updatedAt: IsoTimestamp
  filePath: string
  text: string
  charCount: number
  chunkCount: number
  chunks: ResumeChunk[]
  basics: ResumeBasics
  embeddingModel: string
  embeddingDim: number
}

/** Chunk with the vector replaced by a short preview, safe to send to the UI. */
export interface ResumeChunkSummary {
  id: string
  index: number
  heading: string
  text: string
  charCount: number
  tokenEstimate: number
  keywords: string[]
  embeddingDim: number
  embeddingPreview: number[]
}

export interface ResumeSummary {
  id: string
  fileName: string
  mime: string
  size: number
  uploadedAt: IsoTimestamp
  updatedAt: IsoTimestamp
  charCount: number
  chunkCount: number
  embeddingModel: string
  embeddingDim: number
  basics: ResumeBasics | Record<string, never>
  chunks: ResumeChunkSummary[]
}

/* ------------------------------------------------------------------ */
/* Persisted state                                                     */
/* ------------------------------------------------------------------ */

/** One agent session's JobPilot workspace. */
export interface SessionState {
  createdAt: IsoTimestamp
  updatedAt: IsoTimestamp
  profile: NormalizedProfile | null
  brief: SearchBrief | null
  jobs: StoredJob[]
  statuses: Record<string, JobTrack>
  approvals: Approval[]
  events: SessionEvent[]
  searchLog: SearchLogEntry[]
}

/** The whole `state.json` file. */
export interface JobPilotState {
  version: number
  createdAt: IsoTimestamp
  updatedAt: IsoTimestamp
  sessions: Record<string, SessionState>
  resumes: ResumeRecord[]
  activeResumeId: string | null
  /** Search/outreach preferences the user set in the dashboard. */
  preferences?: JobPilotPreferences
}

/**
 * User-chosen search and outreach policy. Everything here is opt-in and
 * revocable; nothing is enabled by falling back to a default.
 */
export interface JobPilotPreferences {
  /** Site ids from `jobpilot_site` to search; `['all']` means every adapted site. */
  platforms: string[]
  /** `all` searches every adapted site, `selected` only `platforms`. */
  platformMode: 'selected' | 'all'
  /**
   * Explicit standing authorization to greet and then apply without asking
   * again for each job, but only at or above `autoOutreachMinScore`.
   */
  autoOutreach: boolean
  autoOutreachMinScore: number
  /** Never auto-apply without a resume on file. */
  autoOutreachRequireResume: boolean
  /** Cap per run so a standing authorization cannot become a bulk blast. */
  autoOutreachMaxPerRun: number
  updatedAt?: IsoTimestamp
}

/* ------------------------------------------------------------------ */
/* Host plugin surface                                                 */
/* ------------------------------------------------------------------ */

/** Structured tool result content block. */
export interface ToolTextBlock {
  type: 'text'
  text: string
}

/** JSON Schema as the tool registrar consumes it. */
export interface JsonSchema {
  type?: string
  description?: string
  enum?: readonly string[]
  items?: JsonSchema
  properties?: Record<string, JsonSchema>
  required?: readonly string[]
  additionalProperties?: boolean
  [key: string]: unknown
}

export interface ToolResultEnvelope<T = unknown> {
  schema: JsonSchema
  render: (args: unknown, value: T) => ToolTextBlock[]
}

/** The shape every JobPilot tool returns to the Host. */
export interface JobPilotTool<Args = Record<string, unknown>, Result = unknown> {
  name: string
  host: 'independent'
  description: string
  parameters: JsonSchema
  output: ToolResultEnvelope<Result>
  execute: (args: Args, exec?: ToolExecutionContext) => Result | Promise<Result>
}

/** The subset of the tool execution context JobPilot reads. */
export interface ToolExecutionContext {
  agent?: { id?: string | number }
}

/** Payloads the dashboard's `/action` route accepts. */
export interface DashboardActionPayload {
  type?: string
  sessionId?: string
  fileName?: string
  dataBase64?: string
  mime?: string
  resumeId?: string
  requestText?: string
  userQuote?: string
  replace?: boolean
  profile?: ProfileInput
  overrides?: BriefOverrides
  /** `build_handoff`: whether the Agent is asked to search or to apply. */
  mode?: 'search' | 'apply'
  /** `save_preferences`: platform selection and standing-authorization policy. */
  platforms?: string[]
  platformMode?: 'selected' | 'all'
  autoOutreach?: boolean
  autoOutreachMinScore?: number
  autoOutreachRequireResume?: boolean
  autoOutreachMaxPerRun?: number
}
