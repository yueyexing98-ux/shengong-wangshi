/** 深宫往事 · 核心类型。纯数据，不依赖 React / 网络 / 存储。 */

export type RankId =
  | 'daying'
  | 'changzai'
  | 'guiren'
  | 'pin'
  | 'fei'
  | 'guifei'
  | 'huangguifei'
  | 'huanghou'

export type OriginId = 'manchu' | 'hanlin' | 'bondservant' | 'mongol' | 'sinner'
export type TemperId = 'gentle' | 'clever' | 'resolute' | 'innocent'
export type AmbitionId = 'favor' | 'power' | 'love' | 'freedom' | 'survive'

export type StatKey = 'appearance' | 'talent' | 'scheme' | 'constitution'
export type ResourceKey = 'silver' | 'suspicion' | 'merit'
export type Season = '春' | '夏' | '秋' | '冬'

export type NpcRole = 'emperor' | 'dowager' | 'empress' | 'consort' | 'eunuch' | 'guard' | 'doctor' | 'family' | 'outside'

export interface Attributes {
  appearance: number
  talent: number
  scheme: number
  constitution: number
}

/** 六维：创建、玩家信息与后续判定使用。 */
export interface SixStats {
  intelligence: number
  empathy: number
  finance: number
  politics: number
  craft: number
  martial: number
}

export interface CreationProfile {
  difficultyId: string
  difficultyName: string
  originId: string
  originName: string
  talentId: string
  talentName: string
  skillId: string
  skillName: string
  rank: RankId
  silver: number
  stats6: SixStats
  legacyOrigin: OriginId
  costs: { origin: number; talent: number; skill: number }
  unspent: number
}

/** 善恶：善行 / 恶行两本账，净值为正为善、为负为恶。 */
export interface Morality {
  good: number
  evil: number
}

export interface StatusEffect {
  id: string
  /** 到期日（世界日序号，绝对天数） */
  until: number
}

export interface ItemStack {
  id: string
  qty: number
}

export interface Pregnancy {
  fatherId: string
  sinceDay: number
}

export interface Child {
  id: string
  name: string
  gender: '皇子' | '公主'
  birthday: number
  fatherId: string
}

export interface Player {
  favor: number
  residence: {location:string;locationId:string}
  growth: Record<keyof SixStats,{xp:number;weeks:number;practiced:number;studied:number}>
  statusTitle?: '废后'|'退居'|'太妃'|'太嫔'
  name: string
  surname: string
  given: string
  portrait?: number
  /** 陛下赐的封号，如「婉」 */
  title: string
  origin: OriginId
  temper: TemperId
  ambition: AmbitionId
  age: number
  rank: RankId
  attr: Attributes
  silver: number
  suspicion: number
  merit: number
  morality: Morality
  /** 六维 */
  stats6: SixStats
  /** 入宫创建时的选择记录 */
  creation?: CreationProfile
  statuses: StatusEffect[]
  items: ItemStack[]
  pregnancy: Pregnancy | null
  children: Child[]
  flags: Record<string, FlagValue>
}

export interface NpcProfile {
  likes: string[]
  dislikes: string[]
  secret: string
  timeline: string[]
  relation: string
}

export interface NpcState {
  residence?: string
  weekGains?: {week:number;affection:number;trust:number}
  merit?: number
  dynamic?: boolean
  style?: string
  id: string
  name: string
  title: string
  role: NpcRole
  rank?: RankId
  age: number
  /** 对陛下的恩宠（妃嫔之间比较用） */
  favor: number
  /** 对玩家的好感：-100 敌视 … 100 倾心 */
  affection: number
  /** 对玩家的信任：0–100，聊天与共事才能攒 */
  trust: number
  /** 在后宫/前朝的能量 */
  power: number
  present: boolean
  alive: boolean
  romance: boolean
  tags: string[]
  description: string
  /** 实时生成的人物小传；旧存档可能没有 */
  profile?: NpcProfile
  met: boolean
}

export interface World {
  year: number
  month: number
  day: number
  /** 从开局起算的绝对天数，0 为第一天 */
  elapsed: number
  season: Season
  weather: string
  location: string
  /** 舆图地点 id，如 chuxiugong / yuhuayuan */
  locationId: string
  /** 陛下最近一次翻的是谁的牌子（npc id / 'player' / ''） */
  lastBedchamber: string
  /** 今日时段：0 晨、1 午、2 下午、3 夜、4 深夜 */
  slot: number
}

export interface WhisperMessage {
  role: 'player' | 'npc'
  text: string
  day: number
  at: number
}

/** 每个人物一条私语记录：每日次数、最近 40 条、关系摘要 */
export interface WhisperThread {
  npcId: string
  messages: WhisperMessage[]
  summary: string
  lastChatDay: number
  countToday: number
}

export type FlagValue = number | string | boolean

export type LogSource = 'action' | 'event' | 'npc' | 'system' | 'promotion' | 'ending' | 'travel' | 'whisper'

export interface StateChange {
  path: string
  label: string
  before: unknown
  after: unknown
  tone: 'good' | 'bad' | 'neutral'
}

export interface TurnLog {
  weeklyLead?: { week:number; text:string }
  /** 经事件规则确认可以公开的后续消息。 */
  publicNotice?: string
  rolls?: CheckRecord[]
  id: string
  turn: number
  day: number
  source: LogSource
  label: string
  changes: StateChange[]
  notes: string[]
}

export type CheckTier = 'great' | 'success' | 'near' | 'fail' | 'disaster'

export interface DicePlan {
  actor: string
  ability: string
  score: number
  modifier: number
  adjustment: number
  source: string
  edge: -1 | 0 | 1
  conditions: string[]
  dc: number
  chance: number
}
export type ModelVerdict = {tier:CheckTier; reason:string}
export type CheckRecord = DiceRoll | (ModelVerdict & {mode:'ai'; actor:string; ability:string})

export interface DiceRoll extends DicePlan {
  mode?: 'd20'
  fallback?: boolean
  dice: number[]
  roll: number
  total: number
  tier: CheckTier
}

export interface CheckResult {
  stat: StatKey
  statValue: number
  difficulty: number
  bonus: number
  chance?: number
  roll?: number
  margin?: number
  tier: CheckTier
  text: string
}

export type Difficulty = 'easy' | 'normal' | 'hard' | 'extreme'

export interface PendingEventOption {
  id: string
  label: string
  hint: string
  costSilver?: number
  costItem?: string
  disabledReason?: string
}

export interface SceneMark {
  week: number
  slot: number
  location: string
  person?: string
  key: string
  event?: string
  headline: string
}
export interface PendingEvent {
  /** 只保存选择意图，确认之前不结算。旧存档没有此字段，已经扣过时段。 */
  selection?: Extract<TurnInput,{kind:'action'}>
  /** 把同一行动的子选单合在一起叙述，读档后仍能继续。 */
  lead?: { mark: SceneMark; label: string; targetId?: string; customText?: string; logId: string; extra: string[] }
  id: string
  title: string
  description: string
  /** 触发时的一句话，用于回执 */
  cause: string
  options: PendingEventOption[]
  day: number
}

export interface EndingState {
  name?: string
  reasons?: string[]
  people?: { name: string; text: string }[]
  memories?: string[]
  biography?: string
  verdict?: string[]
  id: string
  title: string
  subtitle: string
  text: string
  epitaph: string
  day: number
  grade: 'ss' | 's' | 'a' | 'b' | 'c' | 'd'
  score?: number
  highlights: string[]
}

export interface GameState {
  rulesVersion?: 2
  society?: import('./engine/society').Society
  storms?: import('./engine/storm').StormBook
  journey?: import('./engine/journey').Journey
  household?: import('./engine/household').Household
  intrigue?: import('./engine/intrigue').Intrigue
  chronicle?: import('./engine/chronicle').Chronicle
  schemaVersion: 1
  meta: {
    saveId: string
    seed: string
    turn: number
    createdAt: number
    updatedAt: number
  }
  world: World
  player: Player
  npcs: NpcState[]
  pendingEvent: PendingEvent | null
  ending: EndingState | null
  flags: Record<string, FlagValue>
  counters: Record<string, number>
  whispers: Record<string, WhisperThread>
  story: import('./story/archive').StoryArchive
  log: TurnLog[]
}

export interface TurnFacts {
  attempt?:'failed'|'progress'|'ordinary'
  routine?: string
  court?: string[]
  /** 给叙事模型的定性事实，不含数字 */
  lines: string[]
  /** 本回合标题，用于回执 */
  headline: string
  tone: 'good' | 'bad' | 'neutral'
}

export type TurnInput =
  | {kind:'attempt'; text:string; style?:import('./engine/freeIntent').FreeStyle}
  | { kind:'household'; choice:string }
  | { kind:'useItem'; itemId:string }
  | { kind: 'action'; actionId: string; targetId?: string; itemId?: string; customText?: string }
  | { kind: 'event'; optionId: string }
  | { kind: 'endDay' }

export interface TurnOutcome {
  state: GameState
  log: TurnLog
  facts: TurnFacts
  event: PendingEvent | null
  ending: EndingState | null
}

/** 对话消息：与引擎状态分开存，方便单独导出/清理 */
export interface ChatMessage {
  /** 正文或开篇请求未完成。仅失败、停笔或中断后保留此标记。 */
  retryable?: boolean
  memoryId?: number
  scene?: SceneMark
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  createdAt: number
  variant?: 'receipt' | 'notice' | 'error' | 'event' | 'ending' | 'opening'
  logId?: string
  day?: number
  title?: string
}

export interface ApiSettings {
  baseUrl: string
  apiKey: string
  model: string
  temperature: number
  maxTokens: number
  stream: boolean
}

export type StoryMode = 'novel' | 'game'

export interface StylePresetEntry {
  id: string
  name: string
  content: string
  enabled: boolean
}

export interface StylePreset {
  id: string
  name: string
  mode: StoryMode
  builtin?: boolean
  entries: StylePresetEntry[]
}

export type ModuleKey = 'actions' | 'memory' | 'world' | 'npc' | 'news'
export interface ModelChoice { id: string; name: string }
export interface ModuleProfile extends Pick<ApiSettings, 'model' | 'baseUrl' | 'apiKey'> {
  mode: 'main' | 'custom' | 'local'
  catalog: ModelChoice[]
}

export type Viewpoint = 'first' | 'second' | 'third'
export interface SettingsState extends ApiSettings {
  viewpoint: Viewpoint
  expandShort: boolean
  font: 'serif' | 'sans'
  theme: 'paper' | 'sandalwood' | 'kraft'
  modules: Record<ModuleKey, ModuleProfile>
  catalog: ModelChoice[]

  schemaVersion: 1
  /** 自由输入时用「判事」模型把白话解析成引擎动作；关闭后使用本地规则 */
  judgeFreeText: boolean
  checkMode: 'd20' | 'ai'
  longMemory: boolean
  memoryLimit: number
  plotDirector: boolean
  directorHooks: boolean
  showReceipt: boolean
  showCheckPopup: boolean
  /** 叙事正文字数下限/上限（字符数） */
  minChars: number
  maxChars: number
  models: string[]
  /** 叙事模式：小说 / 游戏；不占用自定义预设 */
  storyMode: StoryMode
  /** 叙事风格预设 */
  stylePresetId: string
  stylePresets: StylePreset[]
}

/** 一局游戏的完整存档（引擎状态 + 聊天记录） */
export interface SaveFile {
  schemaVersion: 1
  state: GameState
  chat: ChatMessage[]
  savedAt: number
}
