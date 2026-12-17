import {Face} from './CharacterArt'
import {roleOf} from '../engine/life'
import {pathAdvice} from '../engine/pathAdvice'
import {useEffect} from 'react'
import { useSettingsStore } from '../stores/settings'
import { odds } from './DiceRecord'
import { dicePlan } from '../engine/checks'
import { eventFor } from '../engine/data/events'
import { useGameStore } from '../stores/game'
import { ITEM_BY_ID } from '../engine/data/items'
import { splitProse } from '../story/speech'
import SpeechRow, {voiceContacts} from './SpeechRow'
import { Modal } from './ui'
import type { EventEntry } from './play/eventEntry'
import { localVoice } from '../story/viewpoint'
import { week } from '../engine/chronicle'

export default function EventModal({entry,close}:{entry:EventEntry;close:()=>void}) {
  const state = useGameStore((store) => store.state)
  const streaming = useGameStore((store) => store.streaming)
  const chooseEvent = useGameStore((store) => store.chooseEvent)

  const handleMatter = useGameStore(store=>store.handleMatter)
  const viewpoint = useSettingsStore(store=>store.settings.viewpoint)
  const pending = entry.page
  const optional = entry.kind === 'optional'
  const required = entry.kind === 'required'
  const ai=useSettingsStore(s=>s.settings.checkMode==='ai')
  const busy = useGameStore(store=>store.busy)
  const back = useGameStore(store=>store.backFromAction)
  const menu = !!pending && /^(life:|audience$)/.test(pending.id)
  const canBack=menu&&!busy&&!streaming
  useEffect(()=>{
    if(!canBack)return
    const escape=(ev:KeyboardEvent)=>{if(ev.key==='Escape'){ev.preventDefault();back()}}
    window.addEventListener('keydown',escape)
    return ()=>window.removeEventListener('keydown',escape)
  },[canBack,back])
  if (!state || streaming) return null
  const recent = state.household?.choices.filter(row=>row.week>week(state)-6).reverse() ?? []
  const record = recent.length>0 && <details className="event-history">
    <summary>近六周办过的小事</summary>
    {recent.map(row=><p key={row.week}><b>第 {row.week} 周</b>　{row.title} · {row.label}</p>)}
  </details>
  if (!pending) return <Modal native open title="事件" subtitle={'第 '+week(state)+' 周'} onClose={close} className="event-modal event-quiet">
    <p className="event-desc">眼下没有待处理的事件。{state.world.slot>=4?'已是深夜，等下周再来看吧。':''}</p>
    {record}
  </Modal>
  const event=eventFor(state,pending.id)
  const storm=pending.id.startsWith('storm:')?state.storms?.active:undefined
  const advice=pending.id.startsWith('life:path_')?pathAdvice(state,Number(pending.id.slice('life:path_'.length))):''
  const localCheck=!!storm||pending.id==='rankContest'

  const author=pending.id==='audience'?Number(pending.options[0]?.id):
    pending.id.startsWith('life:visit_')?roleOf(pending.id.slice('life:visit_'.length)):undefined
  const options=menu?pending.options.filter(o=>o.id!=='back'&&o.id!=='rest'):pending.options
  // 来访册里的引文属于书信或旧物。只处理剧情现场的发言。
  const scene=optional ? localVoice(pending.description,viewpoint,state.player.name) :
    /^(life:|audience$|decision:)/.test(pending.id)?pending.description:
    splitProse(pending.description,voiceContacts(state)).map(({speaker,text},i)=>speaker?
      <SpeechRow key={i} speaker={speaker} text={text} playerName={state.player.name}/>:text)

  return (
    <Modal key={pending.id} open native={optional||required} title={pending.title} subtitle={optional?
      '可选事件 · 选一项占 1 次行动':menu?
      pending.selection?'行动选择 · 确认后消耗 1 次行动':'旧版行动 · 已使用时段':
      storm?'第 '+storm.start+' 周起 · 由本地规则结算':`事件 · ${pending.cause}`} locked={!optional}
      onBack={canBack?back:required&&!busy?close:undefined} backLabel={required?'回看正文':undefined}
      onClose={optional?close:undefined} className={optional?'event-modal event-optional':'event-modal'}>
      <div className="event-body">
        {storm&&<ol className="storm-progress" aria-label="事件进展">
          {['异常','遇险',storm.stage===3?'危重自救':'处置'].map((label,index)=>
            <li key={label} aria-current={Math.min(storm.stage,2)===index?'step':undefined}
                data-past={Math.min(storm.stage,2)>index}>{label}</li>)}
        </ol>}
        <p className={'event-desc'+(author?' letter-head':'')}>{author?<><Face role={author}/><span>{scene}</span></>:scene}</p>
        {advice&&<aside className="path-advice"><b>可做的事</b>{advice}</aside>}
        <div className="event-options" data-crisis={localCheck||pending.id.startsWith('intrigue:')}>
          {menu&&!options.length&&<p className="empty-note">这里暂时没有可办的事。可以返回另选行动。</p>}
          {options.map((option) => {
            const check = event?.options.find(o=>o.id===option.id)?.check
            return (
            <button
              key={option.id}
              data-choice={option.id}
              data-urgent={storm?.stage===3?option.id:undefined}
              className={`event-option ${option.disabledReason ? 'is-blocked' : ''}`}
              disabled={busy || Boolean(option.disabledReason)}
              onClick={() => {
                if (optional) { close(); void handleMatter(option.id) }
                else void chooseEvent(option.id)
              }}
            >
              <span className="event-option-label">{option.label}</span>
              <span className="event-option-hint">{option.disabledReason ?? (check ? option.hint?.replace(/^[^｜]+｜/, '') : option.hint)}</span>
              <span className="event-option-meta">
                {check && !option.disabledReason ? (ai?'AI 判定':odds(dicePlan(state,check))) + '　' : ''}
                {option.costSilver ? `银 ${option.costSilver} 两` : ''}
                {option.costItem ? ` · 需「${ITEM_BY_ID[option.costItem]?.name ?? option.costItem}」` : ''}
              </span>
            </button>
          )})}
        </div>
      </div>
      {optional ? <>
        <div className="event-defer"><span>现有 {state.player.silver} 两 · 略过不扣分</span>
          <button type="button" className="hub-btn" onClick={close}>暂不处理</button>
        </div>
        {record}
      </> : !menu&&<p className="event-foot">{busy && ai&&!localCheck?'AI 正在判定成败…':storm?.stage===3?'交班救治一定生还。拒绝救治后若判定失败，本局将结束。':storm&&storm.stage<2?'处理后可以继续行动，下周会有新消息。':'请选择一项继续。选择后会结算本次事件。'}</p>}
    </Modal>
  )
}
