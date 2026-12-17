import type { GameState } from '../../types'
import { week } from '../../engine/chronicle'
import { BAL } from '../../engine/data/balance'
import { rankDef } from '../../engine/data/ranks'
import { habits, householdScenes, planFor, type Habit } from '../../engine/household'
import { slotName } from '../../engine/state'
import { useGameStore } from '../../stores/game'
import { useSettingsStore } from '../../stores/settings'
import { localVoice } from '../../story/viewpoint'
import { courtLight } from './CourtLight'
import './household.css'

function useRoutine(state: GameState) {
  const view = useSettingsStore(store=>store.settings.viewpoint)
  const {watch} = courtLight(state.world)
  const line = householdScenes(state)[state.world.slot]
  return {title:watch + '日常', text:localVoice(line,view,state.player.name)}
}

export function HouseholdButton({state,open}:{state:GameState;open:()=>void}) {
  const routine = useRoutine(state)
  return <button className="daybook-link" onClick={open}>
    <span><b>起居簿</b><em>{routine.title}</em></span>
    <small>{routine.text}</small>
  </button>
}

export function HouseholdPanel({state,back,close}:{state:GameState;back:()=>void;close:()=>void}) {
  const setHabit = useGameStore(store=>store.setHabit)
  const routine = useRoutine(state)
  const book = state.household
  const rank = rankDef(state.player.rank)
  const habit = book?.habit ?? 'usual'
  const paidIn = Math.ceil((BAL.stipendEveryDays - state.world.elapsed % BAL.stipendEveryDays)/7)
  const plan = planFor(state,habit)
  return <section className="inline-tab-panel daybook" aria-label="起居簿">
    <header className="inline-tab-head">
      <div><b>起居簿</b><span>第 {week(state)} 周 · {slotName(state.world)}</span></div>
      <button className="text-btn" onClick={close}>收起</button>
    </header>
    <div className="inline-tab-body">
      <h3>{routine.title}<small>无需操作 · 不占行动</small></h3>
      <p className="daybook-routine">{routine.text}</p>
      <section>
        <h3>日常习惯<small>每周自动照办 · 不占行动</small></h3>
        <div className="daybook-habits" role="group" aria-label="日常习惯">
          {(Object.keys(habits) as Habit[]).filter(key=>key!=='nursery'||state.player.children.length||habit===key).map(key=>
            <button key={key} aria-pressed={key===habit} onClick={()=>setHabit(key)}>{habits[key]}</button>)}
        </div>
        <p className="daybook-hint" role="status">{plan.hint}</p>
        <small>{rank.name} · 每四周份例 {rank.stipend} 两 · {paidIn===1?'本周末发放':'再过 '+paidIn+' 周发放'}</small>
      </section>
      {!!book?.reports.length && <section>
        <h3>宫人回话<small>近六周</small></h3>
        {[...book.reports].reverse().map(row=>{
          return <div className="daybook-log" key={row.week}>
            <b>第 {row.week} 周</b><span>{row.note}</span>
          </div>
        })}
      </section>}
    </div>
    <footer className="inline-tab-foot"><button className="hub-btn" onClick={back}>返回行动</button>
      <span>银 {state.player.silver} 两</span>
    </footer>
  </section>
}