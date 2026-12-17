/**
 * Op：引擎内部唯一允许的写状态方式。
 *
 * 语义化命令 + 统一钳制，日志按条记录。AI 不产生 Op，只有引擎的动作/事件/日常推演产生。
 */

import type {
  FlagValue,
  GameState,
  SixStats,
  LogSource,
  RankId,
  ResourceKey,
  StatKey,
  StateChange,
  TurnLog,
} from '../types'
import { clamp } from './data/balance'
import { fullRank,initialResidence,rankDef } from './data/ranks'
import { fork } from './fork'
import { adjustRelation, grow, meritGain } from './progress'
import { week } from './chronicle'
import { STATUS_BY_ID } from './data/statuses'
import { ITEM_BY_ID } from './data/items'
import { meet, person } from './chronicle'

export type Op =
  | { t: 'bond'; child: string; v: number }
  | { t: 'res'; k: ResourceKey; v: number; special?:boolean }
  | { t: 'moral'; k: keyof GameState['player']['morality']; v: number }
  | { t: 'attr'; k: StatKey; v: number }
  | { t: 'affection'; npc: string; v: number }
  | { t: 'npcFavor'; npc: string; v: number }
  | { t: 'npcTrust'; npc: string; v: number }
  | { t: 'npcPower'; npc: string; v: number }
  | { t: 'npcPresent'; npc: string; v: boolean }
  | { t: 'npcAlive'; npc: string; v: boolean }
  | { t: 'npcMet'; npc: string }
  | { t: 'negotiate'; role: number; agreed: boolean }
  | { t: 'introduction'; role:number }
  | { t: 'skill'; key:keyof SixStats; label:string }
  | { t: 'rank'; v: RankId }
  | { t: 'status'; id: string; days: number }
  | { t: 'cure'; id: string }
  | { t: 'item'; id: string; qty: number }
  | { t: 'flag'; key: string; v: FlagValue }
  | { t: 'pregnant'; father: string }
  | { t: 'unpregnant' }
  | { t: 'child'; gender: '皇子' | '公主'; father: string }

const RES_LABEL: Record<ResourceKey, string> = {
  silver: '银两',
  suspicion: '嫌疑',
  merit: '晋位值',
}

const ATTR_LABEL: Record<StatKey, string> = {
  appearance: '容貌',
  talent: '才情',
  scheme: '心计',
  constitution: '体魄',
}

const NPC_ATTR_LABEL: Record<string, string> = {
  affection: '好感',
  favor: '恩宠',
  power: '势力',
}

function resRange(key: ResourceKey): { min: number; max: number } {
  if (key === 'silver') return { min: 0, max: 999999 }
  if (key === 'merit') return { min: 0, max: 999 }
  return { min: 0, max: 100 }
}

function toneFor(path: string, before: unknown, after: unknown): StateChange['tone'] {
  const numBefore = typeof before === 'number' ? before : null
  const numAfter = typeof after === 'number' ? after : null
  if (numBefore == null || numAfter == null) return 'neutral'
  const up = numAfter > numBefore
  if (path.includes('morality.good')) return up ? 'good' : 'bad'
  if (path.includes('morality.evil')) return up ? 'bad' : 'good'
  if (path.includes('suspicion')) return up ? 'bad' : 'good'
  if (path.includes('affection')) return up ? 'good' : 'bad'
  if (path.includes('favor') || path.includes('merit') || path.includes('prestige') || path.includes('family')) {
    return up ? 'good' : 'bad'
  }
  return 'neutral'
}

/** 应用一组 Op，返回新状态 + 一条可展示的日志。纯函数，不改入参。 */
export function applyOps(
  state: GameState,
  ops: Op[],
  meta: { source: LogSource; label: string; week?:number; fresh?:boolean },
): { state: GameState; log: TurnLog } {
  const next = meta.fresh ? state : fork(state)
  const now=meta.week??week(state)
  const changes: StateChange[] = []
  const notes: string[] = []
  const day = next.world.elapsed

  const record = (path: string, label: string, before: unknown, after: unknown) => {
    if (JSON.stringify(before) === JSON.stringify(after)) return
    changes.push({ path, label, before, after, tone: toneFor(path, before, after) })
  }

  for (const op of ops) {
    switch (op.t) {
      case 'bond': {
        const child = next.player.children.find(entry => entry.id === op.child)
        if (!child) break
        const key = 'bond_' + child.id
        const before = next.counters[key] ?? 50
        next.counters[key] = clamp(before + op.v)
        record('counters.' + key, child.name + '亲近', before, next.counters[key])
        break
      }
      case 'res': {
        const range = resRange(op.k)
        const before = next.player[op.k]
        const after = op.k==='merit' ? before+meritGain(next,op.v,op.special,now) : clamp(before + op.v, range.min, range.max)
        next.player[op.k] = after
        record(`player.${op.k}`, RES_LABEL[op.k], before, after)
        break
      }
      case 'moral': {
        const before = next.player.morality[op.k]
        const after = clamp(before + op.v, 0, 100)
        next.player.morality[op.k] = after
        record(
          `player.morality.${op.k}`,
          op.k === 'good' ? '善行' : '恶行',
          before,
          after,
        )
        break
      }
      case 'attr': {
        const before = next.player.attr[op.k]
        const after = clamp(before + op.v, 5, 99)
        next.player.attr[op.k] = after
        record(`player.attr.${op.k}`, ATTR_LABEL[op.k], before, after)
        break
      }
      case 'affection': {
        const npc = next.npcs.find((entry) => entry.id === op.npc)
        if (!npc) {
          notes.push(`未知人物：${op.npc}`)
          break
        }
        const before = npc.affection
        adjustRelation(next,npc,'affection',meta.source==='whisper'?Math.min(2,op.v):op.v,false,now)
        record(`npc.${npc.id}.affection`, `${npc.title}好感`, before, npc.affection)
        break
      }
      case 'npcFavor': {
        const npc = next.npcs.find((entry) => entry.id === op.npc)
        if (!npc) {
          notes.push(`未知人物：${op.npc}`)
          break
        }
        const before = npc.favor
        npc.favor = clamp(before + op.v, 0, 100)
        record(`npc.${npc.id}.favor`, `${npc.title}恩宠`, before, npc.favor)
        break
      }
      case 'npcTrust': {
        const npc = next.npcs.find((entry) => entry.id === op.npc)
        if (!npc) {
          notes.push(`未知人物：${op.npc}`)
          break
        }
        const before = npc.trust
        adjustRelation(next,npc,'trust',meta.source==='whisper'?Math.min(3,op.v):op.v,false,now)
        record(`npc.${npc.id}.trust`, `${npc.title}信任`, before, npc.trust)
        break
      }
      case 'npcPower': {
        const npc = next.npcs.find((entry) => entry.id === op.npc)
        if (!npc) {
          notes.push(`未知人物：${op.npc}`)
          break
        }
        const before = npc.power
        npc.power = clamp(before + op.v, 0, 100)
        record(`npc.${npc.id}.power`, `${npc.title}势力`, before, npc.power)
        break
      }
      case 'npcPresent': {
        const npc = next.npcs.find((entry) => entry.id === op.npc)
        if (!npc) {
          notes.push(`未知人物：${op.npc}`)
          break
        }
        const before = npc.present
        npc.present = op.v
        record(`npc.${npc.id}.present`, `${npc.title}登场`, before, op.v)
        break
      }
      case 'npcAlive': {
        const npc = next.npcs.find((entry) => entry.id === op.npc)
        if (!npc) break
        const before = npc.alive
        npc.alive = op.v
        record(`npc.${npc.id}.alive`, `${npc.title}存亡`, before, op.v)
        break
      }
      case 'npcMet': {
        const npc = next.npcs.find((entry) => entry.id === op.npc)
        if (!npc) break
        const before = npc.met
        npc.met = true
        record(`npc.${npc.id}.met`, `结识${npc.title}`, before, true)
        break
      }
      case 'skill': {
        const before=next.player.stats6[op.key]
        const prior=next.player.growth[op.key].xp
        grow(next,op.key,'item')
        const after=next.player.stats6[op.key]
        record('player.stats6.'+op.key,op.label,before,after)
        if(before===after)record('player.growth.'+op.key,op.label+'经验',prior,next.player.growth[op.key].xp)
        break
      }
      case 'introduction':
      case 'negotiate': {
        const old=person(next,op.role)
        const met=!!old?.met, trust=old?.trust??0
        meet(next,op.role,'',op.t==='introduction'?10:op.agreed?6:0)
        const npc=person(next,op.role)
        if (!npc?.alive || !npc.present) break
        const before=npc.affection
        if(op.t==='negotiate')adjustRelation(next,npc,'affection',op.agreed?5:-2)
        record(`npc.${npc.id}.met`, `结识${npc.title}`, met, true)
        record(`npc.${npc.id}.trust`, `${npc.title}信任`, trust, npc.trust)
        record(`npc.${npc.id}.affection`, `${npc.title}好感`, before, npc.affection)
        break
      }
      case 'rank': {
        const before = next.player.rank
        if(before===op.v||fullRank(next,op.v))break
        next.player.rank = op.v
        next.counters.promotionWeek=now
        next.counters.waitWeeks=0
        if(op.v==='huanghou'){
          next.player.residence=initialResidence(op.v)
          Object.assign(next.player.flags,{authority:true,palaceHost:true,invested:true})
        }
        record('player.rank', '位分', rankDef(before).name, rankDef(op.v).name)
        break
      }
      case 'status': {
        const def = STATUS_BY_ID[op.id]
        if (!def) {
          notes.push(`未知状态：${op.id}`)
          break
        }
        const existing = next.player.statuses.find((status) => status.id === op.id)
        const until = day + Math.max(1, op.days)
        if (existing) {
          const before = existing.until
          existing.until = Math.max(existing.until, until)
          record(`status.${op.id}`, def.name, before, existing.until)
        } else {
          next.player.statuses.push({ id: op.id, until })
          record(`status.${op.id}`, def.name, null, until)
        }
        break
      }
      case 'cure': {
        const def = STATUS_BY_ID[op.id]
        const before = next.player.statuses.find(status=>status.id===op.id)?.until
        if(before===undefined)break
        next.player.statuses = next.player.statuses.filter((status) => status.id !== op.id)
        record(`status.${op.id}`, def?.name ?? op.id, before, null)
        break
      }
      case 'item': {
        const def = ITEM_BY_ID[op.id]
        if (!def) {
          notes.push(`未知道具：${op.id}`)
          break
        }
        const stack = next.player.items.find((item) => item.id === op.id)
        const before = stack?.qty ?? 0
        const after = Math.max(0, before + op.qty)
        if (stack) stack.qty = after
        else if (after > 0) next.player.items.push({ id: op.id, qty: after })
        next.player.items = next.player.items.filter((item) => item.qty > 0)
        record(`item.${op.id}`, def.name, before, after)
        break
      }
      case 'flag': {
        const before = next.player.flags[op.key]
        next.player.flags[op.key] = op.v
        record(`flag.${op.key}`, op.key, before, op.v)
        break
      }
      case 'pregnant': {
        if (next.player.pregnancy || next.player.children.length>=4) break
        next.player.pregnancy = {
          fatherId: op.father,
          sinceDay: day,
        }
        delete next.player.flags.pregnancy_announced
        record('player.pregnancy', '有孕', null, op.father)
        break
      }
      case 'unpregnant': {
        next.player.pregnancy = null
        delete next.player.flags.pregnancy_announced
        record('player.pregnancy', '胎息', true, false)
        break
      }
      case 'child': {
        if(next.player.children.length>=4)break
        const index = next.player.children.length + 1
        const given =
          op.gender === '皇子'
            ? ['萧珩', '萧瑞', '萧稷', '萧瑜'][index % 4]
            : ['璟云', '璟月', '璟华', '璟宁'][index % 4]
        const child = {
          id: `child_${next.world.elapsed}_${index}`,
          name: given,
          gender: op.gender,
          birthday: next.world.elapsed,
          fatherId: op.father,
        }
        next.player.children.push(child)
        next.counters.emptyNights=0
        next.player.pregnancy = null
        delete next.player.flags.pregnancy_announced
        record('player.children', op.gender, index - 1, index)
        notes.push(`${op.gender}${given}诞生`)
        break
      }
      default: {
        const exhaustive: never = op
        notes.push(`未知指令：${JSON.stringify(exhaustive)}`)
      }
    }
  }

  next.meta.updatedAt = Date.now()
  next.player.statuses = next.player.statuses.filter((status) => status.until > day)

  // 日志只保留最近 120 条。长度达到上限后仍需区分同一回合的行动、事件和晋位。
  next.counters.logSequence=(next.counters.logSequence??0)+1
  const log: TurnLog = {
    id: `log_${next.meta.turn}_${meta.source}_${next.counters.logSequence}`,
    turn: next.meta.turn,
    day: next.world.elapsed,
    source: meta.source,
    label: meta.label,
    changes,
    notes,
  }
  next.log = [...next.log, log].slice(-120)

  return { state: next, log }
}

/** 便捷构造：只在需要时生成 Op 列表 */
export function res(k: ResourceKey, v: number): Op {
  return { t: 'res', k, v }
}

export function aff(npc: string, v: number): Op {
  return { t: 'affection', npc, v }
}

export function favorOf(npc: string, v: number): Op {
  return { t: 'npcFavor', npc, v }
}

export function trustOf(npc: string, v: number): Op {
  return { t: 'npcTrust', npc, v }
}

export function status(id: string, days: number): Op {
  return { t: 'status', id, days }
}

export function item(id: string, qty: number): Op {
  return { t: 'item', id, qty }
}

export function flag(key: string, v: FlagValue): Op {
  return { t: 'flag', key, v }
}

export function moral(k: 'good' | 'evil', v: number): Op {
  return { t: 'moral', k, v }
}
