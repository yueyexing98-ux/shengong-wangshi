/** 没配模型时的兜底：把引擎记录的事实排成可读的一日，而不是白屏。 */

import type { GameState, TurnFacts } from '../types'
import { dateLabel } from '../engine/state'

export const offlineNotice = '（尚未配置模型，以上为本地简报。到「设置 → 模型连接」接好模型后，可以重试这一幕。）'

export function offlineNarration(state: GameState, facts: TurnFacts, playerLine: string): string {
  const opening = `${dateLabel(state.world)}，${state.world.weather}。`
  const body = facts.lines.length > 0 ? facts.lines.join('\n\n') : '这一日平平淡淡地过去了。'
  return [
    opening,
    '',
    body,
    '',
    `（你这一日：${playerLine}。）`,
    '',
    offlineNotice,
  ].join('\n')
}
