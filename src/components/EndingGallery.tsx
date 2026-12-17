import {useState} from 'react'
import {ENDING_GROUPS,previews} from '../engine/data/endingGallery'
import {useGameStore} from '../stores/game'
import {Modal} from './ui'
import './endingGallery.css'
import './archive.css'

export default function EndingGallery(){
 const open=useGameStore(store=>store.showEndings)
 const setOpen=useGameStore(store=>store.openEndings)
 const [group,select]=useState('全部')
 const [q,search]=useState('')
 if(!open)return null
 const groups=ENDING_GROUPS.filter(g=>group==='全部'||g.name===group).map(g=>({...g,
  items:g.items.filter(x=>(x.title+' '+x.intro).includes(q.trim()))})).filter(g=>g.items.length)
 const count=groups.reduce((a,g)=>a+g.items.length,0)
 return <Modal open title="结局" subtitle="结局图鉴 · 15 类" onClose={()=>setOpen(false)} wide className="ending-gallery"
   footer={<div className="ending-gallery-foot"><span>{count} / {previews.length} 个</span><button className="hub-btn" onClick={()=>setOpen(false)}>关闭</button></div>}>
   <div className="xi">
    <input aria-label="搜索结局" placeholder="搜索结局名或诗句" value={q} onChange={e=>search(e.target.value)}/>
    <div className="xi-line xi-filters">{['全部',...ENDING_GROUPS.map(g=>g.name)].map(name=><button key={name} aria-pressed={name===group} onClick={()=>select(name)}>{name}</button>)}</div>
    {groups.map(g=><section key={g.name}>
     <h3>{g.name}　<small>{g.items.length} 个</small></h3>
     <div className="ending-grid">
      {g.items.map(x=>{
        const [first,second]=x.intro.split('，')
        return <article className="ending-card" key={x.num}>
          <b>{x.title}</b>
          <p><span>{first}，</span><span>{second}</span></p>
        </article>
      })}
     </div>
    </section>)}
    {!count&&<p>当前分类没有匹配的结局。请切换到全部，或换个关键词。</p>}
   </div>
 </Modal>
}
