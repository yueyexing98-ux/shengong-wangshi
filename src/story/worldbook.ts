import {rankLaw,addressLaw,playerTitle,courtNames} from '../engine/data/ranks'
import {witnessed} from '../engine/society'
import type {GameState} from '../types'
import {requests} from '../engine/data/requests'
import cast from '../engine/data/cast.json'
import {known,person,personName,leading,week} from '../engine/chronicle'
import {loadJSON} from '../lib/storage'
import {AMBITION_BY_ID, ORIGIN_BY_ID, TEMPER_BY_ID} from '../engine/data/origins'
import {LOCATIONS} from '../engine/data/locations'
import {geography} from './geography'
import {customs,setting} from './almanac'
import {playerFaces,faceIndex} from './faces'
import {rolePages} from './rolePages'
import previousBook from './previousBook.json'

// 早期版本即使只改开关也保存整条内容。分别识别原题和原文，避免覆盖玩家的编辑。
const previous:Record<string,string[]> = previousBook
function fingerprint(text:string) {
 let a=2166136261,b=5381
 for(let i=0;i<text.length;i++){
   const c=text.charCodeAt(i)
   a=Math.imul(a^c,16777619)
   b=Math.imul(b,33)^c
 }
 return (a>>>0).toString(36)+'.'+(b>>>0).toString(36)
}

export type Entry = {
  id:string; group:'常识'|'世界观'|'风土'|'人物'|'自订'; title:string; keys:string; content:string
  enabled:boolean; always:boolean; priority:number; r?:number; locationId?:string
}
export const bookKey='shengong.v1.xiBook'
const canon=[
 ['law0','大晞山河与纪年','萧氏自西陵起家，立国已有一百四十年。故事始于承曜七年三月，镜京城北的昭明城。澧河南流入海，北境接风原牧盟，隔海相望的是澜国。此后年月依本局历日。大晞为架空王朝，朝名、人物和旧事皆取本朝所载。'],
 ['law1','内廷诸署与位分','皇帝在含章殿听政，宣政宫安寝。太后居长信宫，皇后居昭仪宫、掌凤印。新人大多住听雨宫。钱粮器物归少府监，传召归司仪署，宫案由典正司查问，诊病到尚药院。'+rankLaw+addressLaw],
 ['law3','见闻与分寸','各人所知限于亲历、收到的信和已传开的事。私语留在当事人之间，初识者从相见写起。卸任要交印，离宫便停差。旧物可以勾起回忆，姓名、日期、在场者和承诺依本局记录。留给玩家亲自回答、决定。'],
 ['law4','澜国王庭、议庭与宗亲','闻朔执掌澜国王庭，闻汐代表海岛议庭。北庭世子阿岚从母系论，也在王位继承之列。港口的关税与断案权，须逐条查两国已经订下的约。只有选了澜国王族出身，玩家才与这一家人有血缘之亲。']
]
export const defaults:Entry[]=[
 ...canon.map(([id,title,content]):Entry=>({id,title,content,keys:id==='law4'?'澜国,闻汐,海关,阿岚':'',always:id!=='law4',priority:90,enabled:true,group:'常识'})),
 ...customs.map(([id,title,keys,content]):Entry=>({id:'custom-'+id,title,keys,content,group:'常识',priority:58,enabled:true,always:false})),
 ...setting.map(([id,title,keys,content]):Entry=>({id:'setting-'+id,title,keys,content,group:'世界观',priority:59,enabled:true,always:false})),
 ...LOCATIONS.map(({id,name}):Entry=>{
   const [subtitle,aliases,content]=geography[id]
   return {id:'place-'+id,locationId:id,group:'风土',title:name+' · '+subtitle,keys:[...new Set([name,...aliases.split(',')])].join(','),content,priority:62,enabled:true,always:false}
 }),
 ...cast.map((x):Entry=>({id:'role'+x.r,group:'人物',title:x.name+'　'+x.job,keys:[x.name,x.job,...(x.r===1?['陛下','天子','皇帝','皇上']:[])].join(','),
   content:rolePages[x.r].content,r:x.r,enabled:true,always:false,priority:65}))
]
export type Overrides=Record<string,Entry>
export function changes():Overrides {
  if(typeof localStorage==='undefined')return {}
  const stored=loadJSON<Overrides>(bookKey,{})
  return stored&&typeof stored==='object'?stored:{}
}
export function allEntries(local=changes()):Entry[]{
 const built:Entry[]=defaults.map(d=>{
   const saved=local[d.id]
   const entry={...d,...saved,id:d.id,r:d.r,locationId:d.locationId,group:d.group}
   if(saved){
     const old=previous[d.id]
     // 校验表每行依次为前两版的标题、正文指纹，以及人物志最初的简版正文。
     // 两个字段各自对照，不回写本机词条，也不碰玩家调过的开关和关键词。
     if(typeof saved.title==='string'&&old){
       const key=fingerprint(saved.title)
       if(key===old[0]||key===old[2])entry.title=d.title
     }
     if(typeof saved.content==='string'){
       const key=fingerprint(saved.content)
       if(key===old?.[1]||key===old?.[3]||key===old?.[4]||
          (d.r!==undefined&&saved.content===rolePages[d.r].legacy))entry.content=d.content
     }
   }
   return entry
 })
 return built.concat(Object.values(local).filter(e=>e?.group==='自订'))
}
// 地点详情、行动建议和叙事共用启用状态及本机修订本。
export function localPage(locationId:string,local=changes()){
 const page=allEntries(local).find(e=>e.group==='风土'&&e.locationId===locationId)
 return page?.enabled && page.content.trim() ? page : undefined
}
export function matches(e:Entry,q:string){
 return e.always || e.keys.split(/[,，、\n]/).some(k=>k.trim()&&q.includes(k.trim()))
}
function childrenFor(s:GameState,r:number){
 return s.player.children.filter(child=>child.gender===(r===15?'皇子':'公主'))
}

function roleContext(s:GameState,r:number){
 const p=s.player
 if(r===0){
   const start=p.creation
   const traits=[p.age+'岁',start?.originName??ORIGIN_BY_ID[p.origin]?.name,TEMPER_BY_ID[p.temper]?.name,
     AMBITION_BY_ID[p.ambition]?.name,start?.talentName,start?.skillName].filter(Boolean)
   return '【玩家的初始资料】'+traits.join('、')+'。优先使用玩家自己的描述和已经做过的选择。\n'
 }
 if(r===15||r===16){
   const ages=childrenFor(s,r).map(c=>c.name+'出生'+Math.max(0,s.world.elapsed-c.birthday)+'天')
   return '【本局子女】'+ages.join('、')+'。每个孩子按自己的实际年龄活动，不要混用经历或提前写成年后的事。\n'
 }
 return ''
}

export function worldPrompt(s:GameState,q:string,target?:string,local=changes()){
 const c=s.chronicle, now=week(s)
 const logs=c?.history.slice(-3).map(x=>'第'+x.week+'周 '+x.choice+' → '+x.result)??[]
 const last=c?.history.at(-1)
 const onStage=last&&last.week===now?last.people:[]
 const royal=s.player.creation?.originId==='foreign40'
 const lines=['【世界书】只取眼下用得上的人和事。','第'+now+'周　'+(c?leading(c):'开篇'), ...logs]
 lines.push('人物小传供你理解这个人。以眼下所求和彼此交情决定说到哪一步。对白示例只听语气，不照搬。身高体重留在资料里。人物重逢无需重描眉眼、衣饰和惯常小动作。未发生的抉择留给将来，别替玩家答话。')
 lines.push(royal?'澜王闻朔是玩家的父亲，闻汐是玩家的妹妹。':'玩家和澜国王室没有血缘关系。')
 if(c){
   const statuses=Object.entries(c.contacts).filter(([,v])=>v.standing!=='初识').map(([r,v])=>personName(s,+r)+'：'+v.standing)
   if(statuses.length)lines.push('角色目前的状态（和人物资料冲突时以这里为准） '+statuses.join('；'))
 }

 lines.push('以当前位置为准。远处的事随信件、来客、货物或回忆传来。风土只在影响眼前行动时写，提到地名无须转场，惯例也未必在今天发生。')
 lines.push('本局现况优先。玩家为'+playerTitle(s.player)+'，长住'+s.player.residence.location+'。'+(s.player.flags.authority?'有宫务授权。':'没有协理六宫的授权。'))
 const titles=s.npcs.filter(n=>n.met&&n.alive&&n.rank).map(n=>n.name+'（'+n.title+(n.present?'':'，已离任')+'）')
 if(titles.length)lines.push('本局现称 '+titles.join('、'))
 for(const n of s.npcs.filter(n=>n.dynamic&&n.met&&n.alive&&n.present&&(target===n.id||q.includes(n.name)))){
   lines.push('〔'+n.name+' · '+n.title+'〕'+n.tags.join('、')+'。'+n.description+(s.player.flags['helped_'+n.id.slice(6)]?'初见时的请托已经办妥。':'眼下想'+n.profile?.relation+'。'))
 }
 const reports=witnessed(s)
 if(reports.length)lines.push('玩家听说过的近事 '+reports.join(' '))
 const entries=[]
 for(const e of allEntries(local)){
   if(!e.enabled||!e.content.trim())continue
   const here=e.group==='风土' && e.locationId===s.world.locationId
   const r=e.r
   let direct=false,stage=false,recent=-1
   let label=e.title,context='',result=''
   if(r===undefined){
     if(!here&&!matches(e,q))continue
     if(e.group==='风土')label=(here?'当前位置 · ':'其他地点 · ')+label
     if(e.keys)recent=Math.max(...e.keys.split(/[,，、\n]/).filter(k=>k.trim()).map(k=>q.lastIndexOf(k.trim())))
   }else{
     const n=person(s,r)
     if(!known(s,r)||n&&(!n.alive||!n.present)||r===49||r===50||royal&&r===12)continue
     const child=r===15||r===16
     const names=child?childrenFor(s,r).map(c=>c.name):[personName(s,r)]
     if(!names.length)continue
     direct=!!target&&target===n?.id
     stage=onStage.includes(r)
     // 陶医女与曲芳苑内侍同名，不能因“陶小满”而同时唤起两份小传。
     const query=r===18?q.replaceAll('陶小满',''):q
     recent=Math.max(...names.map(name=>query.lastIndexOf(name)))
     const familyAlias=royal&&((r===35&&/父亲|父王/.test(query))||(r===34&&query.includes('王妹')))
     if(!direct&&!stage&&r!==0&&!familyAlias&&!(child&&recent>=0)&&!matches(e,query)&&!(n?.rank&&query.includes(n.title)))continue
     label=names.join('、')+' '+(n?.rank?n.title:cast[r].job)
     context=roleContext(s,r)
     if(s.player.flags['request_'+r]&&requests[r])result='\n本局已发生的个人事件　'+requests[r][3]
   }
   const page=r===undefined?undefined:rolePages[r]
   const preset=page?.content===e.content?page:undefined
   const heading='〔'+label+'〕'+context
   const text=preset?.prompt??(page?e.content.replace(/^【(?:可能的剧情（尚未发生）|可能的抉择·尚未发生)】[^\n]*/gm,'')
     .replace(/^【成年后(?:对白|口吻)示例】[^\n]*/gm,''):e.content)
   const detail=r===0&&preset?text.replace(/【外貌和穿着】[^\n]*/, '【开局样貌】'+playerFaces[faceIndex(s.player.portrait)].look):text
   const current=r!=null?person(s,r):undefined
   const asNow=(line:string)=>courtNames(s,current?.rank&&r!=null?line.replaceAll(cast[r].job,current.title):line)
   const full=heading+asNow(detail.slice(0,900))+result
   const brief=preset&&!direct&&r!==0?heading+asNow(preset.brief)+result:full
   entries.push({priority:e.priority,here,direct,stage,player:r===0,recent,full,brief})
 }
 entries.sort((a,b)=>Number(b.direct)-Number(a.direct)||Number(b.here)-Number(a.here)||b.priority-a.priority||
   Number(b.player)-Number(a.player)||Number(b.stage)-Number(a.stage)||b.recent-a.recent)

 // 群戏先为其他人留出性格与口吻的篇幅。私语对象、玩家及自编正文始终整条使用。
 let left=3100
 let reserved=entries.reduce((sum,e)=>sum+e.brief.length,0)
 for(const e of entries){
   reserved-=e.brief.length
   const line=e.full.length+reserved<=left?e.full:e.brief
   if(line.length<=left){lines.push(line);left-=line.length}
 }
 return lines.join('\n')
}
