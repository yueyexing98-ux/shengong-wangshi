import type { GameState, PendingEvent } from '../types'
import {Rng,turnSeed} from './rng'
import cast from './data/cast.json'
import {adjustRelation} from './progress'

export const slots: Record<number,string> = {
  1:'emperor',2:'dowager',3:'empress',4:'huifei',5:'wanpin',6:'chunguiren',7:'lanchangzai',
  8:'lidequan',9:'gu_yunzhao',10:'shen_mobai',11:'brother',48:'tanger',
}
export type House = '朝廷'|'澜海'|'母族'|'民间'
type Thread = { week:number; title:string; choice:string; result:string; people:number[] }
export interface Chronicle {
  history:Thread[]
  contacts:Record<number,{since:number; standing:string; trust:number}>
  power:Record<House,number>
  decision?:number
  witness?:number
  audienceWeek?:number
  meetings:number[]
}
export function freshChronicle():Chronicle {
  return {history:[],contacts:{},power:{朝廷:0,澜海:0,母族:0,民间:0},meetings:[]}
}
export function person(s:GameState,r:number) {
  return s.npcs.find(n=>n.id===(slots[r]??'guest-'+r))
}
export function personName(s:GameState,r:number) {
  if(!r) return s.player.name
  if(s.player.creation?.originId==='foreign40'&&r===12)return '闻朔'
  if(r===15||r===16) return s.player.children.find(c=>c.gender===(r===15?'皇子':'公主'))?.name || cast[r].name
  return person(s,r)?.name || (cast[r]?([11,12,14,30].includes(r)?s.player.surname:'')+cast[r].name:'旧相识')
}
export const known = (s:GameState,r:number) => r===0 || Boolean(person(s,r)?.met || s.chronicle?.contacts[r] ||
  (r===15||r===16) && s.player.children.some(c=>c.gender===(r===15?'皇子':'公主')))
export function meet(s:GameState,r:number,standing='',trust=0,important=false) {
  const entry=cast[r]
  if(!r||!entry&&!person(s,r)?.dynamic)return
  if([15,16].includes(r) && !known(s,r))return
  let npc=person(s,r)
  if(!npc&&!slots[r]&&![12,15,16,20,49,50].includes(r)){
    npc={id:'guest-'+r,name:personName(s,r),title:entry.job,age:parseInt(entry.age),role:'outside',
      alive:true,present:true,met:true,favor:0,power:0,romance:false,tags:[entry.job],description:entry.history,
      trust:s.chronicle?.contacts[r]?.trust??0,affection:5,
      profile:{likes:[],dislikes:[],secret:'',timeline:[entry.line],relation:'往还于内廷与外间'}}
    s.npcs.push(npc)
  }
  if(npc && (!npc.alive || !npc.present || s.player.flags['severed_'+npc.id])) return
  if(npc) {
    npc.met=true
    adjustRelation(s,npc,'trust',trust,important)
  }
  const c=s.chronicle??=freshChronicle()
  const old=c.contacts[r]
  c.contacts[r]={since:old?.since??week(s),standing:standing||old?.standing||'初识',
    trust:npc?.trust??Math.min(100,Math.max(0,(old?.trust||0)+trust))}
}
export function week(s:GameState){return Math.min(90,Math.floor(s.world.elapsed/7)+1)}
// 已完成的旧档选择仍然有效。新档仅记录玩家实际办理的事。
export function previous(s:GameState,code:string){
  const f=s.player.flags
  return Boolean(f['deed_'+code] || (code==='copies' && f.request_24))
}
export function leading(c:Chronicle) {
 const entries=Object.entries(c.power).sort((a,b)=>b[1]-a[1])
 return entries[0][1]===entries[1][1]?'各方相持':entries[0][0]+'占先'
}
// 同一局每周打乱一次。翻页、换地点、读档都不会换人，其他剧情已结识的人自动跳过。
export function weeklyGuest(s:GameState) {
 if(s.chronicle?.audienceWeek===week(s))return
 const order=new Rng(turnSeed(s.meta.seed,week(s),'audience')).shuffle(cast)
 return order.find(({r})=>{
   if(!r||slots[r]||[12,15,16,20,49,50].includes(r)||known(s,r))return false
   const npc=person(s,r)
   return !npc || (npc.alive&&npc.present)
 })
}
export function audience(s:GameState):PendingEvent|null {
 const guest=weeklyGuest(s)
 if(!guest)return null
 const who=personName(s,guest.r)
 return {id:'audience',day:s.world.elapsed,title:'随机结识',cause:'本周来信',
   description:guest.job+' · '+who+'\n'+guest.line,
   options:[{id:String(guest.r),label:'回信给'+who,hint:'结识后，可在「联系熟人」中继续往来'}]}
}
export function reply(s:GameState,id:string) {
 const event=s.pendingEvent!, c=s.chronicle??=freshChronicle()
 const choice=event.options.find(o=>o.id===id)!
 const r=Number(id),x=cast[r]
 c.audienceWeek=week(s);c.meetings.push(r)
 meet(s,r,'通书相识',8)
 const result='你与'+x.job+personName(s,r)+'通书相识。来信中写道：'+x.line
 c.history.push({week:week(s),title:event.title,choice:choice.label,result,people:[r]})
 return result
}
