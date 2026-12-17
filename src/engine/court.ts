/** 六宫日常推演：你不动的日子，别人在动。 */

import type { GameState } from '../types'
import type { Op } from './ops'
import { aff, favorOf, flag } from './ops'
import { consorts } from './data/npcs'
import { Rng } from './rng'

export interface CourtResult {
  ops: Op[]
  facts: string[]
}

export function simulateCourt(state: GameState, rng: Rng): CourtResult {
  const ops: Op[] = []
  const facts: string[] = []
  const rivals = consorts(state.npcs)

  // 1) 各宫争宠：权力越大，越容易得脸
  for (const rival of rivals) {
    if (rival.id === 'tanger' && rival.favor < 10) {
      if (rng.chance(0.3)) ops.push(favorOf(rival.id, 1))
      continue
    }
    const chance = 0.16 + rival.power / 260 + (state.player.favor < 30 ? 0.1 : 0)
    if (rng.chance(chance)) {
      ops.push(favorOf(rival.id, rng.int(1, 2)))
    } else if (rival.favor>=20 && rng.chance(Math.min(.9,rival.favor/100))) {
      ops.push(favorOf(rival.id, -1))
    }
  }

  // 暗算统一交给每周危机，不能在玩家表态前先扣一次数值。
  const emperor = state.npcs.find(npc=>npc.id==='emperor')
  const grace = 5 + Math.floor((emperor?.trust ?? 0)/25)
  if (Number(state.counters.daysWithoutFavor ?? 0) >= grace && rng.chance(0.4)) {
    ops.push(flag('courtCool',state.world.elapsed))
    if(state.player.favor>0)facts.push('总管内侍提醒你，近日御前已少提起你的名字。')
  }

  const empress=state.npcs.some(n=>n.role==='empress'&&n.alive&&n.present)
  if (empress && (state.npcs.find((npc) => npc.id === 'emperor')?.affection ?? 0) <= 15 && rng.chance(0.2)) {
    ops.push(aff('empress', -1))
  }
  if (empress && (state.npcs.find((npc) => npc.id === 'emperor')?.affection ?? 0) >= 60 && rng.chance(0.2)) {
    ops.push(aff('empress', 1))
  }

  // 与总管内侍交好，偶尔能提前收到提醒。
  const lidequan = state.npcs.find((npc) => npc.id === 'lidequan')
  if (lidequan?.alive && lidequan.present && lidequan.affection >= 30 && rng.chance(0.15)) {
    ops.push(flag('alert_until', state.world.elapsed + 5))
    facts.push('总管内侍借着送东西的由头，提了一句：明日各宫要查出入册子，您心里有个数。')
  }

  return { ops, facts: facts.slice(0, 3) }
}
