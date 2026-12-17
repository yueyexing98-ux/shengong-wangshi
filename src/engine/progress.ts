import type {Attributes, GameState,NpcState,Player,SixStats} from '../types'
import {clamp} from './data/balance'
import {week} from './chronicle'

export type Ability=keyof SixStats
export const statNames={intelligence:'智商',empathy:'情商',finance:'财商',politics:'权谋',craft:'技艺',martial:'武艺'} as const
export const statKeys=Object.keys(statNames) as Ability[]
export const needXp=(value:number)=>value<10?2:value<14?4:value<17?6:value<19?8:10
export const needPractice=(value:number)=>value<14?0:value<17?3:value<19?6:10
export const freshGrowth=()=>Object.fromEntries(statKeys.map(k=>[k,{xp:0,weeks:0,practiced:0,studied:0}])) as Player['growth']
export function derivedStats(a:SixStats):Attributes{
 return {appearance:clamp(13+3*a.empathy+1.5*a.craft),talent:clamp((a.intelligence+a.craft)*2.5),
 scheme:5*a.politics,constitution:5*a.martial}
}
export function progressHint(p:Player,k:Ability){
 const a=p.stats6[k],g=p.growth[k]
 if(a>=20)return '已满'
 const missing=needPractice(a)-g.weeks
 return g.xp+' / '+needXp(a)+' 经验'+(missing>0?' · 还需实践 '+missing+' 周':'')
}
export function studyBlock(s:GameState,k:Ability){
 const n=week(s),g=s.player.growth[k]
 if(s.player.stats6[k]>=20)return '已满'
 if(g.studied===n)return '本周已学过'
 if(statKeys.filter(x=>s.player.growth[x].studied===n).length>=2)return '本周已学两门'
 if(g.xp>=needXp(s.player.stats6[k]))return '请先实践'
 if(s.counters.xpWeek===n&&s.counters.xpGain>4)return '本周所剩经验不足两点'
}
export function grow(s:GameState,k:Ability,kind:'lesson'|'practice'|'item',now=week(s)){
 const p=s.player,c=s.counters,old=p.stats6[k],g=p.growth[k]
 if(old>=20||kind==='practice'&&g.practiced===now)return 0
 if(kind==='lesson'&&studyBlock(s,k))return 0
 if(c.xpWeek!==now){c.xpWeek=now;c.xpGain=0}
 if(kind==='practice'){g.practiced=now;g.weeks++}
 if(kind==='lesson')g.studied=now
 const earned=kind==='item'?2:Math.min(6-c.xpGain,kind==='lesson'?2:1)
 if(kind!=='item')c.xpGain+=earned
 g.xp+=earned
 if(g.xp>=needXp(old)&&g.weeks>=needPractice(old)){
   g.xp-=needXp(old)
   p.stats6[k]=old+1
   p.attr=derivedStats(p.stats6)
 }else g.xp=Math.min(g.xp,needXp(old))
 return earned
}
export const appliedStudy:Record<string,Ability>={
 greet:'empathy',visit:'empathy',gift:'empathy',garden:'martial',serve:'empathy',plead:'intelligence',secret:'politics',
 medicine:'intelligence',probe:'intelligence',plot:'politics',befriend:'empathy',bribe:'politics',
 perform:'craft',family:'finance',petition:'politics',investigate:'finance',charity:'empathy',
 embroider:'craft',tea:'craft',flower:'empathy',clarify:'politics',precedents:'intelligence',transcribe:'finance',
 duty:'politics',case:'intelligence',read:'intelligence',news:'politics',shop:'finance',income:'finance',voyage:'finance',
 rescues:'martial',patients:'intelligence',voices:'craft',marks:'intelligence',pupils:'craft',warm:'empathy',work:'empathy',
 medicineCourse:'intelligence',music:'craft',poem:'craft',paint:'craft',chess:'intelligence',language:'intelligence',
}
export function meritGain(s:GameState,v:number,special=false,now=week(s)){
 const c=s.counters
 if(c.meritWeek!==now){c.meritWeek=now;c.weekMerit=0}
 if(v>0&&!special){v=Math.min(v,Math.max(0,8-c.weekMerit));c.weekMerit+=v}
 const before=s.player.merit
 s.player.merit=clamp(before+v,0,999)
 return s.player.merit-before
}
export const contactGain=(v:number)=>v<40?8:v<75?5:2
// 同一人物常规渠道共用上限。履行重要承诺另计。
export function adjustRelation(s:GameState,n:NpcState,key:'affection'|'trust',delta:number,important=false,now=week(s)){
 if(!n.weekGains||n.weekGains.week!==now)n.weekGains={week:now,affection:0,trust:0}
 if(delta>0&&!important){
  delta=Math.min(delta,Math.max(0,10-n.weekGains[key]))
  n.weekGains[key]+=delta
 }
 n[key]=clamp(n[key]+delta,key==='affection'?-100:0)
}
export function changeFavor(s:GameState,delta:number){
 const p=s.player
 p.favor=clamp(p.favor+delta)
 s.counters.favorPeak=Math.max(p.favor,s.counters.favorPeak??0)
 if(s.counters.favorPeak>=40&&p.favor<=20)p.flags.favorLost=true
 if(p.flags.favorLost&&p.favor>=45)p.flags.favorRestored=true
}
export const shopRules=[{name:'镜京绸庄',price:180,min:8},{name:'雁渡船行',price:500,min:12},{name:'澜港票号',price:1200,min:15}]
export function shopDue(s:GameState){
 const c=s.counters,now=week(s)
 let due=0
 for(let i=0;i<(c.shops??0);i++){
   const from=Math.max(c.lastPayout??0,c['openedShop'+i]??c.lastShop??0,now-4)
   for(let w=from+1;w<=now;w++)due+=c['dividend'+w]??(s.player.stats6.finance*8)
 }
 return due
}
export function keepAccounts(s:GameState,now:number){
 const c=s.counters
 c['dividend'+now]=c.shopClosedUntil>=now?0:s.player.stats6.finance*8
 delete c['dividend'+(now-4)]
}
export function routeToPower(s:GameState){
 const p=s.player,c=s.counters,em=s.npcs.find(n=>n.id==='emperor')
 return !!(p.children.length || c.palaceFeats>=3 || (c.publicFeats>=2&&(em?.trust??0)>=65)||
 ((em?.affection??0)>=90&&(em?.trust??0)>=85))
}
export function achievement(s:GameState,office:boolean){
 const c=s.counters,key=office?'palaceFeats':'publicFeats'
 c[key]=(c[key]??0)+1
 meritGain(s,6,true)
}
