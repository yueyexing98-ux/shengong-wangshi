import {useLayoutEffect,useRef,useState} from 'react'
import {changes,bookKey,allEntries,defaults,type Entry} from '../story/worldbook'
import {makeId,saveJSON} from '../lib/storage'
import {ATLAS,PARENT_SHEET} from '../engine/data/mapAtlas'
import './archive.css'

const regions=['realm','hills','city', ...Object.keys(ATLAS).filter(id=>ATLAS[id].mapId==='palace'&&id!=='palace')]
const district=(e:Entry)=>e.locationId ? PARENT_SHEET[e.locationId] : ''

export default function WorldBookPanel(){
 const [local,setLocal]=useState(changes)
 const [filter,group]=useState('常识')
 const [search,query]=useState('')
 const [region,setRegion]=useState('')
 const [chosen,select]=useState('')
 const [saved,mark]=useState(true)
 const page=useRef<HTMLElement>(null)
 const listPosition=useRef(0)
 useLayoutEffect(()=>{
   if(!page.current||!window.matchMedia('(max-width: 700px)').matches)return
   page.current.scrollTop=chosen?0:listPosition.current
 },[chosen])
 const entries=allEntries(local)
 const shown=entries.filter(e=>{
   if(e.group!==filter)return false
   const area=district(e)
   if(filter==='风土'&&region&&area!==region)return false
   return [e.title,e.keys,e.content,ATLAS[area]?.title].join(' ').includes(search.trim())
 })
 if(filter==='风土')shown.sort((a,b)=>regions.indexOf(district(a))-regions.indexOf(district(b)))
 const item=entries.find(e=>e.id===chosen)??shown[0]
 function save(e:Entry,remove=false){
   const next={...local,[e.id]:e}
   if(remove)delete next[e.id]
   setLocal(next);mark(saveJSON(bookKey,next));select(remove&&e.group==='自订'?'':e.id)
 }
 function add(){
   group('自订');query('')
   save({id:makeId('entry'),group:'自订',title:'新词条',content:'',keys:'',always:false,enabled:true,priority:50})
 }
 return <section ref={page} className="xi-book xi" data-detail={Boolean(chosen&&item)}>
   <div className="xi-line"><h3>世界书</h3><small role="status">{saved?'本机自动保存':'保存失败，请检查浏览器空间'}</small>
   <button onClick={add}>＋ 新增词条</button></div>
   <p>词条含剧透。写剧情或私聊时，AI 会按地点、相识的人、最近四条消息和本次输入挑选资料，每次最多约 3100 字。</p>
   <div className="xi-line xi-categories">{['常识','世界观','风土','人物','自订'].map(g=><button key={g} aria-pressed={filter===g} onClick={()=>{listPosition.current=0;group(g);setRegion('');select('');query('')}}>{g==='风土'?'地点':g==='自订'?'自定义':g} <small>{entries.filter(e=>e.group===g).length}</small></button>)}</div>
   <div className="xi-book-grid">
   <div>
    <div className="xi-search">
     {filter==='风土'&&<select aria-label="选择地区" value={region} onChange={e=>{setRegion(e.target.value);select('');query('')}}>
      <option value="">全部地区</option>
      {regions.map(id=><option key={id} value={id}>{id==='realm'?'其他地区':ATLAS[id].title}</option>)}
     </select>}
     <input aria-label="搜索词条" placeholder={filter==='风土'?'搜索地名或习俗':'搜索当前分类'} value={search} onChange={e=>{query(e.target.value);select('')}}/>
    </div>
    <div className="xi-list" key={filter+region+search}>{shown.map(e=><button key={e.id} aria-pressed={item?.id===e.id} onClick={()=>{listPosition.current=page.current?.scrollTop??0;select(e.id)}}>{!e.enabled?'停用　':''}{e.title||'未命名'}</button>)}{!shown.length&&<p>没有符合条件的词条</p>}</div>
   </div>
   {item&&<div className="xi-editor">
    <button className="xi-return" onClick={()=>select("")}>‹ 返回目录</button>
    <input aria-label="词条标题" value={item.title} onChange={e=>save({...item,title:e.target.value})}/>
    <div className="xi-line">
     <label><input type="checkbox" checked={item.enabled} onChange={e=>save({...item,enabled:e.target.checked})}/> 启用</label>
     <label><input type="checkbox" checked={item.always} onChange={e=>save({...item,always:e.target.checked})}/> 始终读取</label>
     <label>优先级 <input type="number" min="0" max="100" value={item.priority} onChange={e=>save({...item,priority:Math.min(100,Math.max(0,+e.target.value))})}/></label>
    </div>
    {!item.always&&<input aria-label="关键词" placeholder="触发关键词，用逗号分隔" value={item.keys} onChange={e=>save({...item,keys:e.target.value})}/>}
    {item.locationId&&<small>身在此地时自动读取，平时提到关键词才读。停用后，地图也会收起这段介绍。</small>}
    <textarea key={item.id} className={item.group==='人物'?'xi-bio':undefined} aria-label="词条正文" placeholder="填写背景、人物动机或写作要求…" maxLength={900} value={item.content} onChange={e=>save({...item,content:e.target.value})}/>
    <div className="xi-line"><small>{item.content.length} / 900　{item.locationId?'同步到地图详情':'用于后续剧情'}</small>
     <button disabled={!local[item.id]} onClick={()=>{if(confirm('确认'+(item.group==='自订'?'删除':'还原')+'这条词条？'))save(item,true)}}>{defaults.some(x=>x.id===item.id)?'恢复此词条':'删除词条'}</button>
    </div>
   </div>}
   </div>
 </section>
}
