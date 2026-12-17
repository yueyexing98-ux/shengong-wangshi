import {useState} from 'react'
import type {GameState} from '../../types'
import {useGameStore} from '../../stores/game'
import {ITEM_BY_ID} from '../../engine/data/items'
import {useInfo} from '../../engine/inventory'
import {actionBlockedReason,ACTION_BY_ID,candidatesFor} from '../../engine/data/actions'
import PlayIcon from './PlayIcon'
import './bag.css'

const marks:Record<string,string>={
  ornament:'M20 8V3M17 6h6M16 10l4-3 4 3v4l-4 3-4-3zM20 18v3m0-3a9 9 0 1 0 .1 0m0 5a4 4 0 1 0 .1 0zm-3 13-1 3m4-3v3m3-3 1 3',
  sachet:'M15 15C4 26 7 34 20 34S36 26 25 15l4-7-9 2-9-2zM14 15h12M20 10C8 4 16 1 20 10c4-9 12-6 0 0Zm0 9 5 6-5 5-5-5zm0 15v4',
  rouge:'M6 23c0-8 28-8 28 0v6c0 8-28 8-28 0zm0 0c0 8 28 8 28 0M9 19 5 15C0 8 22 0 27 7l4 5c3 6-19 14-22 7zm7-12q-8 7 4 8-8-7 0-7',
  hairpin:'M4 37l21-23 2 2L4 37ZM22 11C10-3 37 1 30 11c12-8 9 11-1 6m-8-6c-9 0-2 10 2 4m4-2a3 3 0 1 1 .1 0ZM32 19v13m-3-4v6m6-14v8',
  book:'M9 5h23v30H9q-4 0-3-4V10q0-5 3-5Zm-3 27q1-3 4-3h22M12 5v24M9 10h6M9 17h6M9 24h6M22 9h6v12h-6zM11 32h19',
  letter:'M4 12h32v21H4zM5 13l15 12 15-12M5 32l12-9m6 0 12 9M9 12 20 5l11 7M20 19a3 3 0 1 1-.1 0',
  roll:'M10 6h20c5 0 5 7 0 7h-3M10 6a3 3 0 0 0-3 3v22q3 6 6 0V9q0-3-3-3Zm19 0q-3 0-3 4v20q0 4 4 4H10m20 0c5 0 5-7 0-7h-3M7 29q3-4 6 0M18 12v14m4-14v9',
  jar:'M15 5h10v4h-2v4q1 4 6 7c6 4 3 14-3 15H14c-6-1-9-11-3-15q5-3 6-7V9h-2zm2 4h6m-7 6h8m-4 4 5 6-5 5-5-5z'
}
function ItemMark({id}:{id:string}){
 const kind=ITEM_BY_ID[id].kind
 const icon=marks[id]?id:id==='jade_pendant'?'ornament':id==='letter'||id==='court_copy'?'letter'
   :kind==='book'||id==='sutra'||id==='medical_notes'||id==='sea_book'?'book':kind==='tonic'||kind==='scheme'?'jar':'roll'
 return <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={marks[icon]}/></svg>
}

export default function BagPanel({state,close,back}:{state:GameState;close:()=>void;back:()=>void}){
  const [selected,pick]=useState('')
  const items=state.player.items.filter(it=>it.qty>0&&ITEM_BY_ID[it.id])
  const stack=items.find(i=>i.id===selected)??items[0]
  const def=stack&&ITEM_BY_ID[stack.id]
  const use=def&&useInfo(state,def.id)
  const busy=useGameStore(store=>store.busy||store.streaming||!!store.picker)
  const useItem=useGameStore(store=>store.useItem)
  const gift=useGameStore(store=>store.requestAction)
  const disabled=busy||!!state.pendingEvent
  const why=actionBlockedReason(state,ACTION_BY_ID.gift)??(!candidatesFor(state,'npc').length?'暂无可送礼的人':null)
  return <section className="inline-tab-panel bag">
    <header className="inline-tab-head">
      <button type="button" className="text-btn" onClick={back}>返回人物</button>
      <b>背包</b>
      <button type="button" className="text-btn" onClick={close}>关闭</button>
    </header>
    <div className="inline-tab-body">
      {def?<div className="bag-layout">
        <div className="bag-grid" role="group" aria-label="随身物品">
          {items.map(({id,qty})=><button key={id} type="button" aria-pressed={id===def.id} onClick={()=>pick(id)}>
            <ItemMark id={id}/><span>{ITEM_BY_ID[id].name}</span><small>×{qty}</small>
          </button>)}
        </div>
        <section className="bag-detail" aria-live="polite">
          <h3><PlayIcon name="bag"/>{def.name}<small>{{gift:'礼物',tonic:'补品',keepsake:'信物',book:'书籍',scheme:'特殊物品'}[def.kind]}</small></h3>
          <div className="bag-description" key={def.id} tabIndex={0} aria-label="物品说明">
            <p>{def.desc}</p>
            {use&&<p className="bag-effect">{use.blocked??use.hint}{use.route&&!use.blocked?'。这段经历可能影响结局。':''}</p>}
            {use&&!use.blocked&&<p className="bag-note">用掉 1 件。同种物品每局限用一次，不占行动。</p>}
            {def.gift>0&&why&&<p className="bag-note">送礼受限 · {why}</p>}
            {!use&&!def.gift&&<p className="bag-note">仅在相关剧情中使用。</p>}
          </div>
          <div className="bag-controls">
            {use&&!use.blocked&&<button type="button" className="btn btn-primary" disabled={disabled} onClick={()=>{close();void useItem(def.id)}}>{use.verb}</button>}
            {def.gift>0&&<button type="button" className="btn" disabled={disabled||!!why} onClick={()=>{close();void gift('gift',undefined,def.id)}}>送礼 · 1 次行动</button>}
          </div>
        </section>
      </div>:<div className="bag-empty">背包里还没有物品。散步、献艺、查账或处理危机都有机会获得物品。</div>}
    </div>
  </section>
}
