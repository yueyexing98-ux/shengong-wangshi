/** 把状态压缩成一段给模型看的「案卷」。 */

import type { GameState } from '../types'
import { ORIGIN_BY_ID, TEMPER_BY_ID, AMBITION_BY_ID } from './data/origins'
import { playerTitle, nextRank, rankDef } from './data/ranks'
import { STATUS_BY_ID } from './data/statuses'
import { dateLabel } from './state'
import { fullName } from './state'
import { topRival } from './data/npcs'
import {itemName} from './data/items'

function band(value: number, kind: 'warm' | 'cold' | 'plain' = 'plain'): string {
  if (kind === 'cold') {
    if (value <= -60) return '恨之入骨'
    if (value <= -30) return '敌意明显'
    if (value <= -10) return '心存芥蒂'
    if (value < 10) return '面上客气'
    if (value < 40) return '有几分交情'
    if (value < 70) return '亲近'
    return '交心'
  }
  if (value >= 85) return '极盛'
  if (value >= 70) return '正得脸'
  if (value >= 50) return '尚稳'
  if (value >= 30) return '平平'
  if (value >= 15) return '渐冷'
  return '冷淡'
}

export function favorBand(value: number): string {
  if (value >= 85) return '专宠'
  if (value >= 70) return '盛宠'
  if (value >= 50) return '得宠'
  if (value >= 30) return '平平'
  if (value >= 15) return '稀薄'
  return '冷落'
}

export function suspicionBand(value: number): string {
  if (value >= 80) return '危在旦夕'
  if (value >= 60) return '风言风语'
  if (value >= 30) return '有人盯着'
  if (value >= 10) return '略有微词'
  return '干净'
}

export function buildStateView(state: GameState): string {
  const p = state.player
  const origin = ORIGIN_BY_ID[p.origin]
  const temper = TEMPER_BY_ID[p.temper]
  const ambition = AMBITION_BY_ID[p.ambition]
  const dowager = state.npcs.find((npc) => npc.id === 'dowager')
  const emperor = state.npcs.find((npc) => npc.id === 'emperor')
  const empress = state.npcs.find((npc) => npc.id === 'empress' && npc.present)
  const rival = topRival(state.npcs)
  const next = nextRank(p.rank)
  const statusNames = p.statuses
    .filter((status) => status.until > state.world.elapsed)
    .map((status) => STATUS_BY_ID[status.id]?.name ?? status.id)

  const lines: string[] = []
  lines.push(`【时日】${dateLabel(state.world)}，${state.world.season}，${state.world.weather}，${state.world.location}`)
  lines.push(
    `【身份】${fullName(p)}，${p.age}岁，${playerTitle(p)}（${rankDef(p.rank).name}，第${rankDef(p.rank).level}等）。常住${p.residence.location}，${p.flags.palaceHost?'为一宫主位':'未任主位'}，${p.flags.authority?'有宫务授权':'未受命协理六宫'}。${p.creation?.originName??origin.name}出身，性子${temper.name}，志在${ambition.name}。`,
  )
  if(p.creation)lines.push('【入宫经历】天赋：'+p.creation.talentName+'。技能：'+p.creation.skillName+'。')
  lines.push('【背包】'+(p.items.map(it=>itemName(it.id)+'×'+it.qty).join('、')||'空')+'。物品增减以游戏结算为准。')
  lines.push(
    `【自身】嫌疑${p.suspicion}，智商${p.stats6.intelligence}，情商${p.stats6.empathy}，财商${p.stats6.finance}，权谋${p.stats6.politics}，技艺${p.stats6.craft}，武艺${p.stats6.martial}。`,
  )
  lines.push(
    `【恩宠】皇上好感${emperor?.affection ?? 0}，信任${emperor?.trust??0}，玩家当前恩宠${p.favor}，晋位值${p.merit}，银两${p.silver}两。`,
  )
  lines.push(
    `【人物】太后好感${dowager?.affection ?? 0}；${empress?'皇后好感'+empress.affection:'旧后已退居别苑'}；${rival ? `其他妃嫔中最得脸的是${rival.title}（恩宠${rival.favor}）` : '六宫无甚风头人物'}。`,
  )
  if (statusNames.length > 0) lines.push(`【状态】${statusNames.join('、')}`)
  if (p.pregnancy) {
    const days = state.world.elapsed - p.pregnancy.sinceDay
    lines.push(`【身孕】自诊出有孕已过${days}天，${p.flags.pregnancy_announced ? '已对外公布' : '尚未声张'}。`)
  }
  if (p.children.length > 0) {
    lines.push(`【子嗣】${p.children.map((child) => `${child.gender}${child.name}`).join('、')}。`)
  }
  if (state.player.flags.authority) lines.push('【权柄】你正协理六宫，少府监的账与人事都过你的手。')
  if (state.player.flags.secret_affair) lines.push('【私情】宫墙之内，你与某人有不能见光的情分，务必写得含蓄、克制、危险。')
  if (next) {
    const req = next.req
    lines.push(
      `【前程】下一阶是${next.name}，需晋位值${req?.merit ?? 0}${req?.dowager ? `、太后好感${req.dowager}` : ''}。`,
    )
  }
  if (state.world.elapsed > 0) {
    lines.push(`【心境】入宫第${Math.min(90,Math.floor(state.world.elapsed / 7) + 1)}周。`)
  }
  return lines.join('\n')
}

/** 给「判事」模型的简短状态，只要够判断身份与场合即可。 */
export function buildJudgeView(state: GameState): string {
  const p = state.player
  const today = dateLabel(state.world)
  return [
    `${today}，${state.world.weather}，${state.world.location}。`,
    `${fullName(p)}，${playerTitle(p)}，${p.creation?.originName??ORIGIN_BY_ID[p.origin].name}，性子${TEMPER_BY_ID[p.temper].name}。`,
    `陛下情分${state.npcs.find((npc) => npc.id === 'emperor')?.affection ?? 0}，银两${p.silver}。`,
    `身边在场的人物：${state.npcs
      .filter((npc) => npc.alive && npc.present && npc.role !== 'family' && npc.role !== 'outside')
      .map((npc) => `${npc.id}（${npc.title}）`)
      .join('，')}。`,
  ].join('\n')
}
