import { useRef, useState, type CSSProperties } from 'react'
import { useGameStore } from '../stores/game'
import { playerFaces, faceIndex } from '../story/faces'
import './character-art.css'

// 图集按人物志编号打包。对话只下载头像，查看档案时才读取对应的全身画。
export function Face({role,choice}:{role?:number;choice?:number}){
  const saved=useGameStore(s=>role===0?s.state?.player.portrait:undefined)
  const player=role===0
  const index=player?faceIndex(choice??saved):(role??0)-1
  const [broken,fail]=useState('')
  const src=import.meta.env.BASE_URL+(player?'assets/ladies-hd.webp':'assets/faces-hd.webp')
  const cols=player?3:8, rows=player?2:7
  if(broken===src||!Number.isInteger(index)||index<0||index>50)return <span className="portrait-empty" aria-hidden="true"/>
  const col=index%cols,row=Math.floor(index/cols)
  const position={'--portrait-cols':cols,'--portrait-x':-(col+.5)*100/cols+'%','--portrait-y':-(row+.5)*100/rows+'%'} as CSSProperties
  return <span className="painted-face" style={position} aria-hidden="true" data-person={player?'p'+index:role}>
    <img src={src} alt="" draggable={false} onError={()=>fail(src)}/>
  </span>
}

export function CharacterArt({role,name}:{role:number;name:string}){
  const viewer=useRef<HTMLDialogElement>(null)
  const [broken,fail]=useState('')
  const [retry,setRetry]=useState(0)
  if(!Number.isInteger(role)||role<1||role>51)return null
  const src=import.meta.env.BASE_URL+'assets/figure-hd-'+Math.floor((role-1)/3)+'.webp'+(retry?'?v='+retry:'')
  const art=<img alt={name+'全身像'} loading="lazy" decoding="async" src={src}
    style={{objectPosition:(role-1)%3*50+'% center'}} onError={()=>fail(src)}/>
  return <>
    <button type="button" className="figure-card" aria-label={(broken===src?'重新加载':'放大查看')+name+'全身像'}
      onClick={()=>broken===src?setRetry(n=>n+1):viewer.current?.showModal()}>
      {broken===src?<span>重新加载</span>:art}
    </button>
    <dialog className="figure-view" aria-label={name+'全身像'} ref={viewer}
      onClick={e=>{e.stopPropagation();viewer.current?.close()}}>
      {art}
      <button className="hub-btn" type="button">返回</button>
    </dialog>
  </>
}

export function FaceChoices({value,change}:{value:number;change:(i:number)=>void}){
  return <div className="face-choices" role="group" aria-label="选择开局样貌">
    {playerFaces.map(({name,look},i)=><button type="button" key={name}
      aria-pressed={i===value} aria-label={name} title={look} onClick={()=>change(i)}>
      <Face role={0} choice={i}/><span>{name}</span>
    </button>)}
  </div>
}
