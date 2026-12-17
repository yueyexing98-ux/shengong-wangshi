import type { GameState } from '../types'
import {restoreIssue,validIssues, type Issue} from './bulletin'

export type RecallKind = '日常' | '转折' | '事件' | '六宫' | '私语' | '旧档'
export interface Memory {
  id: number
  day: number
  kind: RecallKind
  title: string
  fact: string
  wish?: string
  quote: string
  location: string
  people: string[]
  pinned: boolean
}

export type PlanStatus = '待机' | '暂缓' | '部分落实' | '已落实' | '已拒绝' | '失效'
export interface Plan {
  id: number
  intent: string
  anchor: string
  actor: string
  location: string
  status: PlanStatus
  attempts: number
  next: number
}

export interface Receipt {
  id: number
  stage: string
  intent: string
  result: PlanStatus
  evidence: string
  mode: '本地' | 'AI' | '回退' | '中断'
}

export interface Digest {
  lastAttempt?: number
  anchor?: Pick<Digest, 'through' | 'text'>
  through: number
  text: string
  mode: 'AI' | '本地'
}

export interface WeekNews {
  week: number
  id: string
  text: string
  actionId: string
  intent: string
  mode: 'AI' | '本地'
  followed?: boolean
}

export interface StoryArchive {
  special?: Issue
  issues?: Issue[]
  digest?: Digest
  current?: WeekNews
  sequence: number
  memories: Memory[]
  plans: Plan[]
  receipts: Receipt[]
}

export function emptyArchive(): StoryArchive {
  return { sequence: 0, memories: [], plans: [], receipts: [] }
}

const capacity = 600

export function remember(book: StoryArchive, entry: Memory): StoryArchive {
  const memories = [...book.memories, entry]
  if (memories.length > capacity) {
    const expendable = book.memories.findIndex((item) => !item.pinned && (item.kind === '日常' || item.kind === '旧档'))
    const oldest = book.memories.findIndex((item) => !item.pinned)
    memories.splice(expendable >= 0 ? expendable : Math.max(0, oldest), 1)
  }
  return { ...book, memories }
}

function validId(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0
}

function strings(...values: string[]): boolean {
  return values.every((value) => typeof value === 'string' && value.length <= 500)
}

const statuses: PlanStatus[] = ['待机', '暂缓', '部分落实', '已落实', '已拒绝', '失效']

export function restoreArchive(state: GameState): StoryArchive {
  const book = state.story
  const known = (id: string) => state.npcs.some((npc) => npc.id === id)
  if (!book || !validId(book.sequence)) {
    let legacy = emptyArchive()
    for (const log of state.log ?? []) {
      if (!['event', 'promotion', 'action'].includes(log.source) || !strings(log.label)) continue
      const sequence = legacy.sequence + 1
      legacy = remember({ ...legacy, sequence }, {
        id: sequence, day: log.day, kind: '旧档', title: log.label, fact: '', quote: '',
        location: '', people: state.npcs.filter((npc) => log.label.includes(npc.title)).map((npc) => npc.id), pinned: false,
      })
    }
    return legacy
  }
  const valid = (id: number) => validId(id) && id <= book.sequence
  const issues=validIssues(book.issues,state.world.elapsed)
  const special=book.special?.through===0?restoreIssue(book.special):undefined
  return {
    sequence: book.sequence,
    ...(issues.length ? { issues } : {}),
    ...(special?.reports.length ? {special}:{}),
    ...(book.digest && (book.digest.lastAttempt === undefined || valid(book.digest.lastAttempt)) && valid(book.digest.through) && strings(book.digest.text)
      && (!book.digest.anchor || valid(book.digest.anchor.through) && strings(book.digest.anchor.text))
      && ['本地','AI'].includes(book.digest.mode) ? {digest: book.digest} : {}),
    ...(book.current && validId(book.current.week) && strings(book.current.id,book.current.text,book.current.actionId,book.current.intent)
      && ['本地','AI'].includes(book.current.mode) ? {current: book.current} : {}),
    memories: Array.isArray(book.memories) ? book.memories.slice(-capacity).filter((item) =>
      item && valid(item.id) && validId(item.day) && strings(item.title, item.fact, item.quote, item.location)
      && (item.wish === undefined || strings(item.wish))
      && ['日常', '转折', '事件', '六宫', '私语', '旧档'].includes(item.kind) && typeof item.pinned === 'boolean'
      && Array.isArray(item.people) && item.people.every(known) && (item.kind !== '私语' || item.people.length === 1),
    ) : [],
    plans: Array.isArray(book.plans) ? book.plans.slice(-32).filter((plan) =>
      plan && valid(plan.id) && strings(plan.intent, plan.anchor, plan.location, plan.actor)
      && (!plan.actor || known(plan.actor)) && statuses.includes(plan.status) && validId(plan.attempts) && validId(plan.next),
    ) : [],
    receipts: Array.isArray(book.receipts) ? book.receipts.slice(-60).filter((item) =>
      item && valid(item.id) && strings(item.stage, item.intent, item.evidence)
      && statuses.includes(item.result) && ['本地', 'AI', '回退', '中断'].includes(item.mode),
    ) : [],
  }
}
