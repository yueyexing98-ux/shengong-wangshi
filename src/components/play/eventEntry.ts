import type { GameState, PendingEvent } from '../../types'
import { householdMatter } from '../../engine/householdStories'
import { applyOps, type Op } from '../../engine/ops'

export type EventEntry =
  | { kind: 'none'; page: null }
  | { kind: 'optional' | 'required' | 'direct'; page: PendingEvent }

// 只预览选项明示的变化。试算沿用每周增益上限，不触发行动、晋封或后续剧情。
function benefit(state: GameState, ops: Op[]) {
  const { log } = applyOps(state, ops, { source:'action', label:'预览' })
  return log.changes.map(({path,label,before,after})=>{
    if (path.startsWith('status.')) return '缓解' + label
    if (path.endsWith('.met')) return label
    const delta = Number(after) - Number(before)
    if (path === 'player.silver' && delta < 0) return '' // 花费在选项右侧单列
    return label + (delta > 0 ? ' +' : ' ') + delta
  }).filter(Boolean).join(' · ') || '无额外数值变化'
}

/** 所有待办共用一个入口。可选小事只生成展示内容，绝不写入会锁住行动的 pendingEvent。 */
export function eventEntry(state: GameState): EventEntry {
  if (state.ending) return {kind:'none', page:null}
  const pending = state.pendingEvent
  if (pending) {
    // 主动挑选的课程、事务、来客和终局来信要接着原流程翻页。
    const direct = /^(life:|audience$)/.test(pending.id)
      || (pending.id.startsWith('decision:') && pending.cause !== '紧急事件')
    return {kind:direct?'direct':'required', page:pending}
  }
  const matter = householdMatter(state)
  if (!matter) return {kind:'none',page:null}
  return {kind:'optional', page:{
    id:'household:' + matter.id, title:matter.title, description:matter.story,
    day:state.world.elapsed, cause:'可选事件',
    options:matter.options.map(option=>({
      id:matter.id+'.'+option.id, label:option.label,
      hint:benefit(state,option.ops), costSilver:option.cost,
      disabledReason:option.cost > state.player.silver ? '银两不足' : undefined
    }))
  }}
}
