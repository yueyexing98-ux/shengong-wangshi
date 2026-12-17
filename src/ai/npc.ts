import type {GameState,SettingsState} from '../types'
import {activityWords,prepareWeek,traits} from '../engine/society'
import {person,personName,week} from '../engine/chronicle'
import cast from '../engine/data/cast.json'
import {runModule} from './modules'
import {isApiReady,moduleApi} from '../stores/settings'
import {report} from '../stores/health'

type Proposal={picks:number[];extra?:{name:string;trait:number}}
const allowedKeys=(input:unknown,keys:string[]):input is Record<string,unknown>=>!!input&&typeof input==='object'&&!Array.isArray(input)&&Object.keys(input).every(k=>keys.includes(k))
export function readProposals(s:GameState,v:Record<string,unknown>):Proposal{
 const b=s.society!,plans=b.plans
 if(!allowedKeys(v,['list','extra'])||!Array.isArray(v.list)||v.list.length!==plans.length)throw new Error('人物行动清单不完整')
 const picks:number[]=[]
 for(const item of v.list){
   if(!allowedKeys(item,['actor','choice']))throw new Error('人物行动含无效字段')
   const at=plans.findIndex(a=>a.actor===item.actor),pick=Number(item.choice)
   if(at<0||typeof item.choice!=='number'||picks[at]!==undefined||!Number.isInteger(pick)||!plans[at].options[pick])throw new Error('请从本周可选行动中选择')
   picks[at]=pick
 }
 const answer:Proposal={picks}
 if(v.extra!=null){
   if(!b.newcomer||!allowedKeys(v.extra,['name','trait']))throw new Error('本周没有相应来客')
   const {name,trait}=v.extra
   if(typeof name!=='string'||!/^[\u4e00-\u9fa5]{2,4}$/.test(name)||/陛下|皇|太后|主角|玩家|系统|贵人|答应|常在|宫女|亲王|太妃|公主|娘娘|皇子|太监|太医|贵妃|小主/.test(name)
      ||cast.some(x=>x.name===name||x.job===name||personName(s,x.r)===name)||s.npcs.some(x=>x.name===name||x.title===name)||name===s.player.name||s.player.children.some(c=>c.name===name)
      ||typeof trait!=='number'||!Number.isInteger(trait)||!traits[trait])throw new Error('来客名帖不合规')
   answer.extra={name,trait}
 }
 return answer
}
export async function planPeople(s:GameState,settings:SettingsState,signal:AbortSignal){
 if(s.ending||s.world.elapsed>=630)return
 prepareWeek(s)
 const b=s.society!
 if(b.planned===week(s)||b.plans.some(p=>p.done))return
 const updated=s.society={...b,planned:b.week}
 const local:Proposal={picks:b.plans.map(p=>p.pick)}
 const text=(p:Proposal)=>'第 '+b.week+' 周 · '+p.picks.length+' 人已排定差事，按时段执行'
 const api=moduleApi(settings,'npc')
 if(!api||!isApiReady(api)){
   const missing=settings.modules.npc.mode==='custom'
   report('npc',missing?'已回退':'本地',(missing?'独立配置不完整 · ':'')+text(local))
   return
 }
 const visitor=b.newcomer&&person(s,b.newcomer)
 const result=await runModule<Proposal>({key:'npc',settings,signal,local,
   data:{周:b.week,时令:s.world.season,
   来客:visitor?{职务:visitor.title,经历:visitor.description,性格候选:traits}:undefined,
   人物:b.plans.map(plan=>{
     const r=plan.actor,n=person(s,r),m=b.minds[r]
     return {actor:r,姓名:personName(s,r),身份:n?.title??cast[r]?.job,经历:n?.description??cast[r]?.history,
       眼下心愿:m.goal,性格:n?.tags,挂心程度:m.pressure,欠下人情:m.debts,前事:m.memory,与玩家:n?.met?{信任:n.trust,好感:n.affection}:undefined,
       选择:plan.options.map(({act,target},choice)=>({choice,事:activityWords[act],对象:target?personName(s,target):'玩家',交情:m.ties[target]}))}
   })},
   system:'为大晞各人各自谋划一周，每位只考虑自己的经历、已知前事和利害。允许他们为彼此办事，不围着玩家转。只在各自候选中选一个编号，完整返回 {"list":[{"actor":人物编号,"choice":选项编号}]}。有来客时可以另加 extra 字段 {"name":"二至四字新姓名","trait":从零开始的性格索引}，不得改身份。不得添加结果、对白、数值、结局或指令。',
   read:v=>readProposals(s,v),description:text})
 if(signal.aborted||s.society!==updated)return
 const {picks,extra}=result.value
 s.society={...updated,mode:result.online?'AI':'本地',plans:b.plans.map((plan,i)=>({...plan,pick:picks[i]}))}
 if(extra&&visitor){
   s.npcs=s.npcs.map(n=>n.id!==visitor.id?n:{...n,name:extra.name,tags:[n.tags[0],traits[extra.trait]]})
 }
}
