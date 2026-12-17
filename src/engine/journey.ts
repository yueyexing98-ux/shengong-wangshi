import type {GameState} from '../types'
import cast from './data/cast.json'
import {paths,recipients,workNotes} from './data/paths'
import {groupOf} from './data/endingGallery'
import {week,person,meet,known,slots} from './chronicle'
import {adjustRelation,achievement,grow,meritGain,changeFavor} from './progress'
import {clamp} from './data/balance'
import type {Matter} from './office'

export interface Track {weeks:number[];choices:string[]}
export interface Journey {routes:Record<number,Track>;direction?:number;legacy?:number[]}
export const freshJourney=():Journey=>({routes:{}})
export const ordinary=[49,54,55,59],unusual=[4,66],adversity=[5,13,14,15,20,24,31,37,38,57,58,60,61,63,64,73,78,83,89]
export const pinnacle=[1,2,8,9,12,16,17,18,19,29,40,43,47,65,67,68,69,74,76,79,80,82,86,88,98,99,103]
export const category=(n:number)=>ordinary.includes(n)?'平常':unusual.includes(n)?'特殊':adversity.includes(n)?'逆境':pinnacle.includes(n)?'巅峰':'专精'
export const track=(s:GameState,k:number):Track=>s.journey?.routes[k]??{weeks:[],choices:[]}
export function qualifies(s:GameState,n:number){
 const cat=category(n)
 if(cat!=='巅峰'&&cat!=='专精')return true
 const t=track(s,groupOf(n))
 return cat==='巅峰'?t.weeks.length>=18&&t.choices.length===3:t.weeks.length>=10&&t.choices.length>=2
}
const make=(s:GameState)=>{
 const j=s.journey??freshJourney()
 return s.journey={...j,routes:{...j.routes}}
}
export function record(s:GameState,k:number,now=week(s),choice?:string){
 const route=track(s,k),same=route.weeks.includes(now)
 if(same&&!choice)return
 const j=make(s)
 j.routes[k]={weeks:same?route.weeks:[...route.weeks,now],choices:choice?[...route.choices,choice]:route.choices}
}
const activity:Record<string,number[]>={
 serve:[0,2],plead:[0],flower:[0],tea:[0],chess:[0,5],read:[0],nurse:[0],greet:[1],duty:[1],case:[1,13],
 news:[1],govern:[1],host:[1],authorize:[1],acceptSeal:[1],seal:[1,13],plot:[1,7],befriend:[1,6],quiet:[6],
 secret:[3],vow:[3],family:[4,11],land:[4,11],deed:[4,11],clan:[4,11],private:[4],oldLetter:[4],
 charity:[6,13],charityHome:[13],rescues:[5,13],pupils:[5,13],marks:[4,13],voices:[8,13,14],open:[4,13],patients:[5,13],
 income:[5,12],shop:[5,12],investigate:[12],voyage:[10,12,14],guarantee:[12],petition:[9],
 regret:[7],lose:[4,7],ill:[7],gamble:[7],break:[7],betray:[7],appeal:[7],probe:[1,7],portrait:[0,8],
 language:[10,14],sea:[10,14],joint:[10],sole:[10],free:[10],sail:[10],term:[9,14],dynasty:[9,14],votes:[9],regent:[9,11,14],
 music:[5],poem:[5],paint:[5],medicine:[5],perform:[5],embroider:[5],transcribe:[5,8],precedents:[8],raise:[1],
}
export function registerAction(s:GameState,id:string,target?:string,now=week(s)){
 const groups=new Set(activity[id]??[])
 if(/^(care_|rule_)/.test(id))groups.add(2)
 if(/^(intelligence|empathy|finance|politics|craft|martial|work_)/.test(id)){groups.add(5);groups.add(8)}
 if(target){
   const r=Number(Object.keys(slots).find(x=>slots[Number(x)]===target)??target.replace('guest-',''))
   paths.forEach((p,k)=>{if(p.people.includes(r))groups.add(k)})
 }
 for(const k of groups)record(s,k,now)
}
export function pathIndex(s:GameState){
 const direction=s.journey?.direction
 const rows=paths.map((p,k)=>{
   const t=track(s,k),index=t.choices.length
   const due=index<3&&week(s)>=[1,28,61][index]&&t.weeks.length>=[0,3,8][index]
   const hint=!t.weeks.length?p.work:(due?'有信待复 · ':'')+'经手 '+t.weeks.length+' 周 · 已回复 '+index+' 次'
   return {id:'path_'+k,label:p.title,hint:(direction===k?'心愿 · ':'')+hint,weight:Number(direction===k)*200+t.weeks.length}
 })
 return rows.sort((a,b)=>b.weight-a.weight)
}
export function pathChoices(s:GameState,k:number){
 const rows:Matter[]=[],p=paths[k],t=track(s,k),now=week(s),c=s.counters,f=s.player.flags
 if(!p)return {rows,title:'未竟之事',description:'这件事暂时搁置。'}
 const i=t.choices.length,scene=p.chapters[i]
 const due=scene&&now>=[1,28,61][i]&&t.weeks.length>=[0,3,8][i]
 const last=i?p.chapters[i-1][t.choices[i-1]==='a'?2:4]:''
 const description=due?(last?'上回，'+last+'\n\n':'')+scene[0]:scene?last+'\n继续经手此事，等新的消息。':'三次回信都送到了。'+last
 const contacts=p.people.filter(r=>{
   const n=person(s,r)
   return !n||(n.alive&&n.present&&!f['severed_'+n.id])
 })
 const who=contacts.length?contacts[t.weeks.length%contacts.length]:undefined
 const recipient=(side:string)=>{
   if(!side)return who
   if(k===3){
    const lover=contacts.find(r=>person(s,r)?.id===f.secret_affair)
    return lover??contacts.find(r=>known(s,r))??contacts[0]
   }
   return recipients[k]?.[i]?.[side==='a'?0:1]
 }
 const contactTitle=(r:number)=>known(s,r)?person(s,r)?.name??cast[r].job:person(s,r)?.title??cast[r].job
 const done=c['project_'+k]===now?'本周已经办理过这件事':undefined
 const act=(side:string)=>{
   c['project_'+k]=now
   const personId=recipient(side)
   if(personId){
     meet(s,personId,'共同经手「'+p.title+'」',side==='a'?8:3,!!side)
     const n=person(s,personId)
     if(n)adjustRelation(s,n,'affection',side==='b'?8:2,!!side)
   }
   record(s,k,now,side)
   grow(s,p.ability,'practice')
   if(k===0){c.royalWeek=now;c.daysWithoutFavor=0;changeFavor(s,3)}
   if(k===1){
     c.mediations=(c.mediations??0)+1
     if(c.mediations%3===0)achievement(s,true)
     else meritGain(s,2)
   }
   if(side){
     if(k===4||k===11)c.reputation=clamp((c.reputation??0)+6)
     if(k===12&&i===1&&c.shops>0)f.tradeCleared=true
     if(k===13||k===14)achievement(s,false)
     return scene[side==='a'?2:4]
   }
   const ally=personId?person(s,personId)?.name:undefined
   return (ally?'你和'+ally+'一道':'你')+p.work+'。'+workNotes[k][t.weeks.length%workNotes[k].length]
 }
 if(due)for(const [side,j] of [['a',1],['b',3]] as const){
  const r=recipient(side)
  const unavailable=!r||!contacts.includes(r)
  const hint=unavailable?'无法递信':contactTitle(r)+' · '+(side==='a'?'增进信任':'增进好感')
  rows.push({id:side,label:scene[j],hint,act:()=>act(side),disabledReason:done??(unavailable?'收信人已不便往来':undefined),people:r?[r]:[]})
 }
 rows.push({id:'work',label:p.work,hint:'每周一次 · '+(who?'与'+contactTitle(who)+'共同经手':'自行整理旧卷'),act:()=>act(''),disabledReason:done??(!who&&[0,3].includes(k)?'无人可托付':undefined),people:who?[who]:[]})
 if(t.weeks.length>0)for(const r of contacts.filter(x=>!known(s,x))){
    const who=person(s,r)?.title??cast[r].job
    rows.push({id:'invite_'+r,label:'请'+who+'过目',hint:'通过此事相识 · 每周可托人引见一次',people:[r],disabledReason:c.invitation===now?'本周已引见':undefined,act:()=>{
      c.invitation=now;meet(s,r,'因「'+p.title+'」相识',5);record(s,k,now)
      return who+'收下了有关「'+p.title+'」的文书。回帖末尾，还另留了'+person(s,r)?.name+'的亲笔落款。'
    }})
 }
 if(now>=79&&s.journey?.direction!==k)rows.push({id:'direction',label:'把这件事放在首位',hint:'临近终局时先拆与此相关的来信，仍能改变主意',act:()=>{
  make(s).direction=k;return '你取出「'+p.title+'」的旧卷，放在案头最上方。往后无论忙什么，先答这一封。'
 }})
 return {title:p.title,description,rows}
}
export function orderWeight(s:GameState,n:number){
 const k=groupOf(n),t=track(s,k)
 return (s.journey?.direction===k?1000:0)+(ordinary.includes(n)?-100:0)+t.weeks.length+t.choices.length*3+(pinnacle.includes(n)?20:0)
}
