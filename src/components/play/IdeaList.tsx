import { useEffect, useState } from 'react'
import { TaskLink } from './HealthPanel'
import type { GameState, SettingsState } from '../../types'
import { useSettingsStore } from '../../stores/settings'
import { useGameStore } from '../../stores/game'
import { ACTION_BY_ID } from '../../engine/data/actions'
import { ITEM_BY_ID } from '../../engine/data/items'
import { actionIdeas, opportunities, type Idea } from '../../ai/actionIdeas'

type Page = { value: Idea[]; online: boolean }
const recent = new WeakMap<GameState, { settings:SettingsState; page:Page }>()

export default function IdeaList({ state, select }: { state: GameState; select: (idea: Idea) => void }) {
  const settings = useSettingsStore(s => s.settings)
  const chat = useGameStore(s=>s.chat)
  const [page, show] = useState<Page | null>(null)
  const [version, change] = useState(0)
  const [busy, wait] = useState(false)
  useEffect(() => {
    const old = recent.get(state)
    if (old?.settings === settings && version === 0) {
      show(old.page)
      return
    }
    const controller = new AbortController()
    wait(true)
    const avoid = old?.page.value.map(idea=>idea.title) ?? []
    void Promise.resolve().then(()=>controller.signal.aborted ? null : actionIdeas(state, chat, settings, version, avoid, controller.signal)).then(next=>{
      if (!next || controller.signal.aborted) return
      recent.set(state,{settings,page:next})
      show(next)
      wait(false)
    })
    return ()=>controller.abort()
  }, [state,chat,settings,version])
  const lead = state.story.current
  const follow = lead && !lead.followed && opportunities(state).some(o => o.id === lead.actionId && !o.people.length && !o.gifts.length)
  const choices: Idea[] = follow ? [{ actionId:lead.actionId, title:'跟进 · ' + ACTION_BY_ID[lead.actionId].name,
    reason:lead.text, intent:lead.intent }, ...(page?.value ?? []).filter(i=>i.actionId !== lead.actionId)] : page?.value ?? []

  return <section className="ideas" aria-label="推荐行动">
    <header><b>{state.world.location} · {busy ? '正在分析…' : page?.online ? 'AI 建议' : '本地建议'}</b>
      <button className="text-btn" disabled={busy} onClick={()=>change(n=>n+1)}>换一组</button></header>
    {busy && <TaskLink name="actions"/>}
    {choices.map(idea=>{
      const def = ACTION_BY_ID[idea.actionId]
      const target = state.npcs.find(n => n.id === idea.targetId)
      return <button className="idea-row" key={idea.actionId} onClick={()=>select(idea)}>
        <b>{idea.title}</b>
        <span>{idea.reason}</span>
        <small>{[idea.intent && def.name, idea.intent && target?.title, idea.itemId && ITEM_BY_ID[idea.itemId]?.name,
          def.cost.silver && def.cost.silver+' 两'].filter(Boolean).join(' · ')}</small>
      </button>
    })}
    {!busy && !choices.length && <p>暂无推荐行动，可以结束本周。</p>}
  </section>
}
