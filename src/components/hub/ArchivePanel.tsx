import {witnessed} from '../../engine/society'
import {playerTitle} from '../../engine/data/ranks'
import PortraitSlot from '../PortraitSlot'
import {CharacterArt,Face} from '../CharacterArt'
import {playerFaces,faceIndex} from '../../story/faces'
import {rolePages} from '../../story/rolePages'
import {useGameStore} from '../../stores/game'
import {whisperStatus} from '../../engine/whisper'
import {useState} from 'react'
import type {GameState} from '../../types'
import cast from '../../engine/data/cast.json'
import {known,personName,person,week,freshChronicle} from '../../engine/chronicle'
import '../archive.css'

export default function ArchivePanel({state:s}:{state:GameState}){
 const request=useGameStore(x=>x.requestAction)
 const whisper=useGameStore(x=>x.openWhisper)
 const close=useGameStore(x=>x.closeHub)
 const [query,search]=useState('')
 const [hide,toggle]=useState(false)
 const c=s.chronicle??freshChronicle()
 const cards=cast.concat(s.npcs.filter(n=>n.dynamic).map(n=>({r:+n.id.slice(6),job:n.title,name:n.name,age:n.age+'岁',history:n.description,line:'',event:''})))
 const unlocked=cards.filter(x=>known(s,x.r))
 const history=[...c.history].reverse()
 return <div className="xi xi-panel">
   <div className="xi-line"><h3>人物志</h3><span>已解锁 {unlocked.length} / {cards.length}</span><button aria-pressed={hide} onClick={()=>toggle(!hide)}>{hide?'显示全部':'只看已解锁'}</button></div>
   <p>见过面、通过信，或认出旧物的主人，才算相识。每周可回一封来信。另有新来客时，可在「处理事务」中接见。</p>
   <input aria-label="搜索已解锁人物" placeholder="搜索已解锁人物的姓名或身份" value={query} onChange={e=>search(e.target.value)}/>
   <div className="xi-cards">
   {[...unlocked,...cards.filter(x=>!known(s,x.r))].map(x=>{
    const r=x.r, n=person(s,r), info=c.contacts[r]
    if(!known(s,r))return hide||query?null:<div className="xi-locked" key={r}>未相遇</div>
    const name=personName(s,r)
    const job=r===0?playerTitle(s.player):n?.rank?n.title:x.job
    if(query&&!(name+job).includes(query))return null
    const child=r===15||r===16
    const visited=n&&s.counters['visit_'+n.id]===week(s)
    const limit=n&&whisperStatus(s,n.id).reason
    return <details key={r}><summary>{name}　<small>{job}{r===1?' · 开局在位':r===50?' · 后来继位':r===35?' · 澜国':''}</small></summary>
     {n?.dynamic?<PortraitSlot className="roster-portrait" label="暂未留像"/>:r===0?<Face role={0}/>:<CharacterArt role={r} name={name}/>}
     <small>{n?.dynamic?n.tags.join(' · '):r===0?'入宫之日':child?'子女':rolePages[r].identity}　{info&&'第'+info.since+'周解锁'}</small>
     <p className="archive-look">{n?.dynamic?n.description:r===0?playerFaces[faceIndex(s.player.portrait)].look:
      (child?'出生时身长':r===20?'生前身高':'身高')+'约'+rolePages[r].cm+'厘米。'+rolePages[r].appearance}</p>
     <p>{n?.dynamic?(s.player.flags['helped_'+r]?'已经办妥了初见时的请托。':'眼下想'+n.profile?.relation+'。'):r===0?'你入宫以来的经历会陆续记在这里。':child?'孩子的名字已记入家谱。':rolePages[r].goal}</p>
     <p className="xi-verse">{!child&&x.line}</p>
     <small>{n&&!n.alive?'已故':info?.standing?.replace('通书相识','通过通信认识')??'已认识'}　{n&&'好感 '+n.affection+'　信任 '+n.trust}</small>
     {child&&s.player.children.filter(k=>k.gender===(r===15?'皇子':'公主')).map(k=><p key={k.id}>{k.name}　亲近 {s.counters['bond_'+k.id]??50}</p>)}
     {n&&!n.present&&n.alive&&<p>已离开原来的差事。</p>}
     {witnessed(s,r).map((line,i)=><p key={i}>{line}</p>)}
     {n&&s.player.flags['severed_'+n.id]&&<p>已断绝往来</p>}
     {n?.alive&&n.present&&!s.ending&&!s.player.flags['severed_'+n.id]&&<div className="xi-line">
      <button disabled={!!s.pendingEvent||!!visited||s.world.slot>=4} onClick={()=>{close();void request('correspond',n.id)}}>{visited?'本周已约':s.world.slot>=4?'深夜无法联系':'联系对方'}</button>
      <button disabled={!!limit||!!s.pendingEvent} title={limit||''} onClick={()=>whisper(n.id)}>{limit?'本周已聊过':n.role==='outside'?'写信私聊':'私聊'}</button>
     </div>}
     {history.filter(e=>e.people.includes(r)).map((e,i)=><p key={i}>第 {e.week} 周　{e.title}　{e.choice}</p>)}
    </details>
   })}</div>
 </div>
}
