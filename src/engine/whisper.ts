/** 私聊的次数规则（纯函数，UI 与 store 共用）。 */

import type { GameState, WhisperThread } from '../types'

export const WHISPER_DAILY = 3
export const WHISPER_PER_NPC = 1

export interface WhisperStatus {
  usedToday: number
  leftToday: number
  usedWithNpc: number
  reason: string | null
}

export function todayWhisperCount(state: GameState): number {
  return Object.values(state.whispers).reduce(
    (total, thread) => total + (thread.lastChatDay === state.world.elapsed ? thread.countToday : 0),
    0,
  )
}

export function whisperStatus(state: GameState, npcId: string): WhisperStatus {
  const usedToday = todayWhisperCount(state)
  const thread = state.whispers[npcId]
  const usedWithNpc = thread && thread.lastChatDay === state.world.elapsed ? thread.countToday : 0
  const leftToday = Math.max(0, WHISPER_DAILY - usedToday)
  let reason: string | null = null
  if(state.pendingEvent)reason='请先处理当前事件'
  else if(state.player.flags['severed_'+npcId])reason='双方已断绝往来'
  else if(!state.npcs.some(n=>n.id===npcId&&n.present&&n.alive&&n.met))reason='此人尚未相识或不在'
  else if (leftToday <= 0) reason = '本周私聊已用完（每周三次）'
  else if (usedWithNpc >= WHISPER_PER_NPC) reason = '本周已与这位说过话了'
  return { usedToday, leftToday, usedWithNpc, reason }
}

export function emptyWhisperThread(npcId: string): WhisperThread {
  return { npcId, messages: [], summary: '', lastChatDay: -1, countToday: 0 }
}
