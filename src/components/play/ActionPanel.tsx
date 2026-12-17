import { useMemo, useState } from 'react'
import { ACTIONS, actionBlockedReason, candidatesFor, ACTION_BY_ID, hasPrecedent, previewPlan } from '../../engine/data/actions'
import type { ActionDefinition } from '../../engine/data/actions'
import { slotName } from '../../engine/state'
import { useSettingsStore } from '../../stores/settings'
import { useGameStore } from '../../stores/game'

import IdeaList from './IdeaList'
import type { Idea } from '../../ai/actionIdeas'
import { ITEM_BY_ID } from '../../engine/data/items'
import { TargetList } from '../PickerModal'
import { HouseholdPanel, HouseholdButton } from './HouseholdPanel'

type Category = '日常' | '情爱' | '宫斗' | '权谋' | '自处'

const CATEGORIES: Category[] = ['日常', '情爱', '宫斗', '权谋', '自处']

function costText({ cost, lateNight, needsItem }: ActionDefinition, itemId?: string) {
  return [lateNight ? '结束本周' : '1 次行动', cost.silver && '银 ' + cost.silver + ' 两',
    needsItem && (itemId ? ITEM_BY_ID[itemId].name : '礼物') + ' 1 件'].filter(Boolean).join(' · ')
}

export default function ActionPanel({ open, onClose, onWrite }: { open:boolean; onClose:()=>void; onWrite:(draft:string)=>void }) {
  const ai=useSettingsStore(s=>s.settings.checkMode==='ai')
  const state = useGameStore((store) => store.state)
  const requestAction = useGameStore((store) => store.requestAction)
  const endDay = useGameStore((store) => store.endDay)
  const [category, setCategory] = useState<Category | null>(null)
  const [idea, choose] = useState<Idea | null>(null)
  const [selected, setSelected] = useState<ActionDefinition | null>(null)
  const [picking, setPicking] = useState(false)
  const [person, setPerson] = useState<string>()
  const [book, openBook] = useState(false)
  const slot = state?.world.slot ?? 0
  const late = slot >= 4

  const grouped = useMemo(() => {
    const map = new Map<Category, {action:ActionDefinition;reason:string|null}[]>()
    if (!state) return map
    for (const action of ACTIONS) {
      if (!!action.lateNight !== late) continue
      const list = map.get(action.category) ?? []
      list.push({action, reason:actionBlockedReason(state,action)})
      map.set(action.category,list)
    }
    for (const list of map.values()) list.sort((a,b)=>Number(!!a.reason)-Number(!!b.reason))
    return map
  }, [state,late])

  if (!open || !state) return null

  const close = () => {
    setPicking(false)
    setPerson(undefined)
    openBook(false)
    choose(null)
    setCategory(null)
    setSelected(null)
    onClose()
  }

  const back = () => {
    if (picking) { setPicking(false); setPerson(undefined) }
    else if (selected) { setSelected(null); choose(null) }
    else setCategory(null)
  }

  const targets = selected?.target ? candidatesFor(state, selected.target) : []
  const blocked = selected ? actionBlockedReason(state, selected) : null
  const target = targets.find(n=>n.id===(person ?? idea?.targetId))
  const chance = selected && target && !blocked ? previewPlan(state, selected, target) : null
  const needsTarget = selected?.target && !target
  const execute = (action: ActionDefinition) => {
    if (needsTarget) { setPicking(true); return }
    // 需要后续选择时暂时隐藏面板，返回后保留分类、已选人物和滚动位置。
    if(!['study','affairs','correspond','audience'].includes(action.id)&&!(action.needsItem&&!idea?.itemId))close()
    void requestAction(action.id,target?.id,idea?.itemId,idea?.intent || undefined)
  }
  if (book) return <HouseholdPanel state={state} close={close} back={()=>openBook(false)}/>

  return (
    <section className="inline-tab-panel action-inline" aria-label="行动选项">
      <header className="inline-tab-head">
        <div>
          <b>{selected ? selected.name : category ?? '行动选项'}</b>
          <span>
            {selected
              ? `${selected.category} · ${selected.weekly ? '每周一次' : slotName(state.world)}`
              : `${slotName(state.world)} · ${late ? '深夜特殊行动' : `第 ${slot + 1}/4 次`}`}
          </span>
        </div>
        <button className="text-btn" onClick={close}>收起</button>
      </header>

      <div className="inline-tab-body" key={picking ? 'people' : selected?.id ?? category ?? 'root'}>
        {!category && !selected && <>
          <HouseholdButton state={state} open={()=>openBook(true)}/>
          <nav className="action-category-grid" aria-label="行动分类">
            {CATEGORIES.map(item => {
              const list = grouped.get(item)
              if (!list?.length) return null
              const available = list.filter(({reason}) => !reason).length
              return (
                <button key={item} className="action-category" onClick={() => setCategory(item)}>
                  <b>{item}</b>
                  {late && <span>伴寝、夜半密会</span>}
                  <small>{available ? '可做 ' + available : '可尝试'}</small>
                </button>
              )
            })}
          </nav>
          <IdeaList state={state} select={next=>{
            choose(next)
            setSelected(ACTION_BY_ID[next.actionId])
          }}/>
        </>}

        {category && !selected && (
          <div className="action-list">
            {(grouped.get(category) ?? []).map(({action,reason}) => {
              return (
                <button
                  key={action.id}
                  className={`action-list-row ${reason ? 'is-blocked' : ''}`}
                  onClick={() => setSelected(action)}
                >
                  <span className="action-list-glyph">{action.icon}</span>
                  <span className="action-list-main">
                    <b>{action.name}</b>
                    <em>{hasPrecedent(state,action.id)&&<strong>旧例相助 · </strong>}{action.blurb}</em>
                  </span>
                  <span className="action-list-meta">
                    {reason ?? costText(action)}
                  </span>
                </button>
              )
            })}
          </div>
        )}

        {picking && <TargetList candidates={targets} selected={person} select={setPerson}/>}
        {selected && !picking && (
          <div className="action-detail">
            <div className="action-detail-head">
              <span className="action-detail-glyph">{selected.icon}</span>
              <div>
                {idea && idea.title!==selected.name && <h3>{idea.title}</h3>}
                {idea?.intent && <p>{idea.intent}</p>}
                {selected.id==='medicine'&&state.storms?.active?.stage===3?
                  <p>危重期间由本地掷骰。看病成功可立即脱险。即使失败，下周也能免费交班保命。</p>:
                  <p>{selected.blurb}</p>}
                {hasPrecedent(state,selected.id)&&<p>{ai?'已查旧例，判定时会考虑这项准备。':'已查旧例，本次判定加 2 点。'}</p>}
                <p className="action-cost">消耗　{costText(selected,idea?.itemId)}</p>
                {blocked && <p className="action-blocked">{blocked}。可以写下自己的做法，按实际处境判定。</p>}
              </div>
            </div>
          </div>
        )}
      </div>

      <footer className="inline-tab-foot play-modal-foot">
        {(category || selected) && <button className="hub-btn" onClick={back}>返回</button>}
        <span aria-live="polite">{target ? <>{target.title}{chance && <strong>{ai?'AI 判定':'成功率 '+chance.chance+'%'}</strong>}</>
          : picking ? '请选择人物' : !selected || !!selected.cost.silver ? '银 '+state.player.silver+' 两' : null}</span>
        {!selected && <button className="hub-btn" onClick={() => { close(); void endDay() }}>结束本周</button>}
        {selected&&blocked ? (
          <button className="hub-btn is-primary" onClick={() => {
            const draft=idea?.intent||'我想'+selected.name
            onWrite(draft)
          }}>写下尝试</button>
        ) : selected ? (
          <button className="hub-btn is-primary" onClick={() => execute(selected)} disabled={!!(picking && needsTarget)}>
            {needsTarget && !picking ? '选择人物' : selected.needsItem && !idea?.itemId ? '选择礼物' :
              ({study:'选择课程',affairs:'选择事务',correspond:'选择话题',audience:'查看来信'} as Record<string,string>)[selected.id]??'执行'}
          </button>
        ) : null}
      </footer>
    </section>
  )
}
