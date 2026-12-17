import type {GameState,StateChange,TurnOutcome} from '../types'
import {bond,studyNames} from './life'
import {rankDef} from './data/ranks'

export function activityChanges(before:GameState,after:GameState){
  const changes:StateChange[]=[]
  function add(path:string,label:string,old:number,value:number){
    if(old!==value)changes.push({path,label,before:old,after:value,tone:(value>old)!==(path==='player.suspicion')?'good':'bad'})
  }
  for(const key of Object.keys(studyNames) as (keyof typeof studyNames)[]){
    if(before.player.stats6[key]===after.player.stats6[key])add('player.growth.'+key,studyNames[key]+'经验',before.player.growth[key].xp,after.player.growth[key].xp)
    add('player.stats6.'+key,studyNames[key],before.player.stats6[key],after.player.stats6[key])
  }
  for(const [key,label] of [['silver','银两'],['favor','恩宠'],['merit','晋位值'],['suspicion','嫌疑']] as const){
    add('player.'+key,label,before.player[key],after.player[key])
  }
  add('counters.reputation','家声',before.counters.reputation??0,after.counters.reputation??0)
  for(const child of before.player.children)add('counters.bond_'+child.id,child.name+'亲近',bond(before,child),bond(after,child))
  for(const npc of after.npcs){
    if(!npc.met)continue
    const old=before.npcs.find(n=>n.id===npc.id)
    if(!old?.met){
      changes.push({path:'npc.'+npc.id+'.met',label:'结识'+npc.name,before:false,after:true,tone:'good'})
      continue
    }
    add('npc.'+npc.id+'.affection',npc.name+'好感',old.affection,npc.affection)
    add('npc.'+npc.id+'.trust',npc.name+'信任',old.trust,npc.trust)
  }
  return changes
}

// 有些变动来自实践、候补或危机，未经过普通指令。只记录玩家已经知道的差异。
export function completeReceipt(before:GameState,{state,log}:TurnOutcome){
 const extra=activityChanges(before,state)
 const old=rankDef(before.player.rank),next=rankDef(state.player.rank)
 if(old.id!==next.id)extra.push({path:'player.rank',label:'位分',before:old.name,after:next.name,tone:old.level<next.level?'good':'bad'})
 for(const [key,label] of [['palaceFeats','宫务实绩'],['publicFeats','大功'],['shops','商号']] as const){
  const a=before.counters[key]??0,b=state.counters[key]??0
  if(a!==b)extra.push({path:'counters.'+key,label,before:a,after:b,tone:a<b?'good':'bad'})
 }
 // 银两逐笔记账，正文再合计。其余派生变化按回合前后的实际数值显示。
 const totals=new Map(extra.map(c=>[c.path,c]))
 const complete:StateChange[]=[]
 for(const item of log.changes){
   const path=item.path
   if(path.startsWith('npc.')&&!state.npcs.some(n=>n.id===path.split('.')[1]&&n.met))continue
   const total=totals.get(path)
   if(path==='player.silver'){
     if(total&&total.before!==item.before)complete.push({...total,after:item.before,tone:Number(total.before)<Number(item.before)?'good':'bad'})
     complete.push(item)
     totals.delete(path)
   }else if(total){
     complete.push({...total,label:item.label})
     totals.delete(path)
   }else if(!extra.some(c=>c.path===path))complete.push(item)
 }
 log.changes=[...complete,...totals.values()]
 const saved=state.log.find(x=>x.id===log.id)
 if(saved&&saved!==log)saved.changes=log.changes
}
