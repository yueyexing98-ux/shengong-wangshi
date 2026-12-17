/** 每天给玩家递上来的几张牌子。 */

import type { GameState, NpcState } from '../types'
import { ACTIONS, actionBlockedReason, candidatesFor } from './data/actions'
import type { ActionDefinition } from './data/actions'
import { topRival } from './data/npcs'
import { LOCATION_BY_ID } from './data/locations'
import { Rng, turnSeed } from './rng'

export interface Suggestion {
  actionId: string
  targetId?: string
}

const ROMANCE = new Set(['serve', 'plead', 'secret', 'garden'])
const SCHEME = new Set(['probe', 'plot', 'befriend', 'bribe', 'investigate'])
const SOCIAL = new Set(['greet', 'visit', 'gift', 'charity'])
const SELF = new Set(['rest', 'medicine', 'perform', 'family'])

function targetFor(state: GameState, def: ActionDefinition, rng: Rng): string | undefined {
  if (!def.target) return undefined
  const list = candidatesFor(state, def.target)
  if (list.length === 0) return undefined
  switch (def.id) {
    case 'plot': {
      const rival = topRival(state.npcs)
      return rival?.id
    }
    case 'greet': {
      const dowager = state.npcs.find((npc) => npc.id === 'dowager')
      const empress = state.npcs.find((npc) => npc.id === 'empress')
      return (dowager?.affection ?? 0) < 25 && dowager ? dowager.id : empress?.id ?? list[0].id
    }
    case 'secret': {
      return [...list].sort((a, b) => b.affection - a.affection)[0]?.id
    }
    case 'gift': {
      const emperor = state.npcs.find((npc) => npc.id === 'emperor')
      return emperor?.id ?? list[0].id
    }
    case 'visit':
    case 'befriend': {
      return [...list].sort((a, b) => a.affection - b.affection)[0]?.id
    }
    default:
      return list[rng.int(0, list.length - 1)].id
  }
}

function weightedPick(pool: ActionDefinition[], rng: Rng): ActionDefinition | null {
  return rng.weighted(pool.map((action) => ({ item: action, weight: action.weight })))
}

/** 稳定：同一回合、同一状态，递上来的牌子不变。 */
export function suggestActions(state: GameState): Suggestion[] {
  const rng = new Rng(turnSeed(state.meta.seed, state.meta.turn, 'suggest'))
  const available = ACTIONS.filter(
    (action) => action.id !== 'observe' && !actionBlockedReason(state, action),
  )
  if (available.length === 0) return [{ actionId: 'observe' }]

  const chosen: ActionDefinition[] = []
  const take = (pool: ActionDefinition[]) => {
    const filtered = pool.filter((action) => available.includes(action) && !chosen.includes(action))
    const picked = weightedPick(filtered, rng)
    if (picked) chosen.push(picked)
  }

  // 当前地点能做的事，优先递一张
  const location = LOCATION_BY_ID[state.world.locationId]
  if (location && location.actions.length > 0) {
    const local = available.filter((action) => location.actions.includes(action.id) && !chosen.includes(action))
    const picked = weightedPick(local, rng)
    if (picked) chosen.push(picked)
  }

  take(available.filter((action) => ROMANCE.has(action.id)))
  take(available.filter((action) => SCHEME.has(action.id)))
  take(available.filter((action) => SOCIAL.has(action.id)))
  take(available.filter((action) => SELF.has(action.id)))

  let guard = 0
  while (chosen.length < 5 && guard < 12) {
    guard += 1
    const picked = weightedPick(
      available.filter((action) => !chosen.includes(action)),
      rng,
    )
    if (!picked) break
    chosen.push(picked)
  }

  return chosen.slice(0, 5).map((action) => ({
    actionId: action.id,
    targetId: targetFor(state, action, rng),
  }))
}

export function targetLabel(state: GameState, id?: string): string {
  if (!id) return ''
  const npc: NpcState | undefined = state.npcs.find((entry) => entry.id === id)
  return npc ? npc.title : ''
}
