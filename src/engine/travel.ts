import type { GameState, TurnLog } from '../types'
import { LOCATION_BY_ID } from './data/locations'
import { applyOps } from './ops'

export const MOVES_PER_WEEK = 2

export interface MoveStatus {
  used: number
  left: number
  reason: string | null
}

export function moveStatus(state: GameState): MoveStatus {
  const week = Math.floor(state.world.elapsed / 7)
  const used = state.counters.moveWeek === week ? Number(state.counters.movesThisWeek ?? 0) : 0
  const left = Math.max(0, MOVES_PER_WEEK - used)
  const reason = state.pendingEvent ? '请先处理当前事件' :
    state.player.statuses.some(s=>s.id==='detained' && s.until>state.world.elapsed) ? '监禁中，可在自由行动里申诉或冒险外出' :
    state.player.statuses.some(s=>s.id==='grounded' && s.until>state.world.elapsed)
      ? '禁足期间不能外出'
      : left <= 0
      ? '本周已经移动两次'
      : null
  return { used, left, reason }
}

export interface TravelResult {
  state: GameState
  log: TurnLog
  ok: boolean
  message: string
}

export function moveTo(state: GameState, locationId: string): TravelResult {
  const location = LOCATION_BY_ID[locationId]
  if (!location) return { state, log: emptyLog(state), ok: false, message: '地图上没有这个地方' }
  if (location.mapId === 'outside') {
    return { state, log: emptyLog(state), ok: false, message: location.note ?? '暂时无法前往这里' }
  }
  if (!location.unlocked) {
    return { state, log: emptyLog(state), ok: false, message: location.note ?? '地点尚未开放' }
  }
  if (state.world.locationId === locationId) {
    return { state, log: emptyLog(state), ok: false, message: '你已经在这里了' }
  }
  const status = moveStatus(state)
  if (status.reason) return { state, log: emptyLog(state), ok: false, message: status.reason }

  const applied = applyOps(state, [], {
    source: 'travel',
    label: `移动 · ${location.name}`,
  })
  const next: GameState = {
    ...applied.state,
    world: {
      ...applied.state.world,
      locationId: location.id,
      location: location.name,
    },
    counters: {
      ...applied.state.counters,
      moveWeek: Math.floor(applied.state.world.elapsed / 7),
      movesThisWeek: status.used + 1,
    },
  }
  applied.log.notes.push(`从${state.world.location}走到${location.name}。`)
  return { state: next, log: applied.log, ok: true, message: `已到${location.name}` }
}

function emptyLog(state: GameState): TurnLog {
  return {
    id: `log_move_${state.meta.turn}_${state.log.length}`,
    turn: state.meta.turn,
    day: state.world.elapsed,
    source: 'travel',
    label: '移动',
    changes: [],
    notes: [],
  }
}
