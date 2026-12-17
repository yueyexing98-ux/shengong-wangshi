import {useCallback, useLayoutEffect, useRef, useState} from 'react'
import {useGameStore} from '../stores/game'
import {explainModifier,neededRoll,successful,tierLabel} from '../engine/checks'
import type {CheckRecord} from '../types'
import {RollingDie,rollMs} from './RollingDie'
import './check-popup.css'

const extra=(n:number)=>n?(n>0?' + ':' − ')+Math.abs(n):''
const bonus=(n:number)=>n>0?'加 '+n+' 点':n<0?'减 '+Math.abs(n)+' 点':'不加减'

function Reveal({roll,label,index,count,next}:{roll:CheckRecord;label:string;index:number;count:number;next:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null)
  const ai=roll.mode==='ai'
  const [ready,reveal]=useState(()=>ai||matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [detail,expand]=useState(false)
  useLayoutEffect(()=>{
    const node=dialog.current!
    node.showModal()
    const timer=window.setTimeout(()=>reveal(true),rollMs)
    return ()=>{clearTimeout(timer);node.close()}
  },[])
  useLayoutEffect(()=>{
    if(!ready||detail)return
    const id=window.setTimeout(next,4200)
    return ()=>clearTimeout(id)
  },[ready,detail,next])
  const result=roll.tier==='near'?'差一点，未成':tierLabel(roll.tier)
  return <dialog className="play-panel check-popup" ref={dialog} aria-label="判定结果"
    data-won={successful(roll.tier)} data-ready={ready} onCancel={e=>{e.preventDefault();next()}}
    onClick={e=>{if(e.target===dialog.current)next()}}>
    <div className="check-paper">
      <div className="check-heading">{ai?'AI 判定':roll.fallback?'AI 未完成 · 改用 D20':'D20 判定'}{count>1&&' · '+(index+1)+' / '+count}</div>
      <h2>{label}</h2>
      <p className="check-skill">{roll.actor==='你'?'所用属性':roll.actor} · {roll.ability}</p>
      {!ai&&<div className="check-dice">
        {roll.dice.map((value,i)=><RollingDie key={i} value={value} second={i===1}/>)}
      </div>}
      <div aria-live="polite" className="check-answer">
        <strong>{ready?result:'掷骰中…'}</strong>
        {ai?<p>{roll.reason}</p>:<div className="check-score">
          <p>{roll.edge!==0&&'掷出 '+roll.dice.join('、')+'，取'+(roll.edge>0?'高':'低')+' · '}
            {roll.roll}{extra(roll.modifier)}{extra(roll.adjustment)} = <b>{roll.total}</b></p>
          <p>需要 {roll.dc} 点 · {[1,20].includes(roll.roll)?'掷出 '+roll.roll+'，骰面优先':
            roll.total===roll.dc?'刚好达标':roll.total<roll.dc?'还差 '+(roll.dc-roll.total)+' 点':'超过 '+(roll.total-roll.dc)+' 点'}</p>
        </div>}
      </div>
      {detail&&!ai&&<p className="check-explain">
        {explainModifier(roll)}
        {roll.adjustment!==0&&'因'+roll.source+'，'+bonus(roll.adjustment)+'。'}
        {roll.conditions.length>0&&roll.conditions.join('、')+'。'}骰面至少 {neededRoll(roll)} 点，行动前成功率 {roll.chance}%。
      </p>}
      <div className="check-choices">
        {!ai&&<button type="button" className="hub-btn" disabled={!ready} aria-expanded={detail}
          onClick={()=>expand(v=>!v)}>{detail?'收起说明':'点数说明'}</button>}
        <button type="button" className="hub-btn is-primary" onClick={next}>{index+1<count?'下一次判定':'继续'}</button>
      </div>
      {ready&&!detail&&<i className="check-countdown" aria-hidden="true"/>}
    </div>
  </dialog>
}

function Checks({label,rolls}:{label:string;rolls:CheckRecord[]}){
  const [index,setIndex]=useState(0)
  const next=useCallback(()=>{
    if(index+1<rolls.length)setIndex(index+1)
    else useGameStore.setState({checkPopup:undefined})
  },[index,rolls.length])
  return <Reveal key={index} label={label} roll={rolls[index]} index={index} count={rolls.length} next={next}/>
}

export default function CheckPopup(){
  const check=useGameStore(s=>s.checkPopup)
  return check?.rolls.length?<Checks key={check.id} label={check.label} rolls={check.rolls}/>:null
}
