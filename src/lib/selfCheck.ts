import type { GameState } from '../types'
import { ACTION_BY_ID } from '../engine/data/actions'
import { weekLeads, localDigest } from '../ai/evolution'
import { opportunities } from '../ai/actionIdeas'
import { dicePlan, rollD20 } from '../engine/checks'
import { Rng } from '../engine/rng'
import { recall } from '../story/memory'
import { readSave } from './saveAdapter'
import {validIssues} from '../story/bulletin'
import {validStandings} from '../story/standings'
import {restoreItems} from '../engine/inventory'
import {allEntries} from '../story/worldbook'
import {LOCATIONS} from '../engine/data/locations'
import {ATLAS, PARENT_SHEET} from '../engine/data/mapAtlas'
import {eventFor} from '../engine/data/events'
import {previews} from '../engine/data/endingGallery'
import {decisions} from '../engine/data/decisions'

/** 对当前快照做只读检查，不调用模型，不取用本局的随机序列。 */
export function selfCheck(state:GameState) {
  const results: { name:string; ok:boolean; detail:string }[] = []
  function inspect(name:string, run:()=>string | false) {
    try {
      const detail = run()
      results.push({ name,ok:!!detail,detail:detail || '资料不一致，请检查当前存档' })
    } catch {
      results.push({ name,ok:false,detail:'检查未完成' })
    }
  }
  inspect('行动',()=>{
    if (state.pendingEvent) return '等待处理当前事件'
    const available=opportunities(state)
    return available.every(item=>ACTION_BY_ID[item.id]) && available.length + ' 种可用行动'
  })
  inspect('D20',()=>{
    const plan = dicePlan(state,{stat:'talent',difficulty:'normal'})
    const a=rollD20(plan,new Rng('自检')), b=rollD20(plan,new Rng('自检'))
    return a.total === b.total && a.roll >= 1 && a.roll <= 20 && plan.chance > 0 && plan.chance < 100 && '独立试掷可复现'
  })
  inspect('记忆',()=>{
    const publicBook = state.story.memories.filter(m=>m.kind!=='私语')
    if (!publicBook.length) return '暂无公开往事'
    const entries=recall(state,publicBook.at(-1)!.title,[])
    return localDigest(state.story)?.through===publicBook.at(-1)?.id && entries.every(m=>m.kind!=='私语') && '剧情记忆可用，私聊单独保存'
  })
  inspect('演化',()=>{
    const choices=weekLeads(state)
    return choices.length>0 && choices.every(x=>ACTION_BY_ID[x.actionId]) && '可推演下一周动向'
  })
  inspect('人物行动',()=>{
    const b=state.society
    return !b?'首周将按时段推演':b.plans.every(x=>!!x.options[x.pick])&&b.count<=12&&state.npcs.filter(n=>n.dynamic&&n.present).length<=6&&
      '本周已办 '+b.plans.filter(x=>x.done).length+' / '+b.plans.length+' 件 · '+b.mode
  })
  inspect('双周见闻',()=>{
    const issues=state.story.issues??[]
    return validIssues(issues,state.world.elapsed).length===issues.length && issues.every(issue=>!issue.standings||validStandings(issue.standings)) &&
      (issues.length?'已保存 '+issues.length+' 期':'等待下一个双周结算')
  })
  inspect('背包',()=>restoreItems(state.player.items).length===state.player.items.length && '当前有 '+state.player.items.length+' 种物品')
  inspect('事件',()=>{
    const e=state.pendingEvent
    if(!e)return '无待处理事件'
    const valid=/^(life:|decision:|storm:|rankContest$|audience$)/.test(e.id)||!!eventFor(state,e.id)
    return valid&&e.options.some(o=>!o.disabledReason)&&'当前事件有可选回应'
  })
  inspect('地图和世界书',()=>{
    const entries=allEntries()
    return LOCATIONS.every(p=>ATLAS[PARENT_SHEET[p.id]]?.points.some(([id])=>id===p.id)&&
      entries.some(e=>e.locationId===p.id)&&p.actions.every(id=>ACTION_BY_ID[id]))&&
      entries.every(e=>!e.enabled||typeof e.content==='string')&&LOCATIONS.length+' 个地点可索引'
  })
  inspect('结局',()=>previews.length===decisions.length&&previews.every(e=>decisions.some(d=>d.num===e.num))&&previews.length+' 个结局已关联')
  inspect('存档',()=>{
    const saved=readSave()
    return saved?.state.meta.saveId===state.meta.saveId && saved.state.meta.turn===state.meta.turn && '本地存档已记录当前回合'
  })
  return results
}
