import type { GameState, SixStats, StatKey } from '../types'
import type { EventDef, EventBranch } from './data/events'
import { crises } from './data/crises'
import { clamp, RANK_LEVEL } from './data/balance'
import { person, week } from './chronicle'
import { roleOf } from './life'
import { resolveContest, successful } from './checks'
import { aff, res, status, trustOf } from './ops'
import { Rng, turnSeed } from './rng'
import cast from './data/cast.json'

interface Mind {
  pressure:number
  last?:number
}
export interface Intrigue {
  week:number
  minds: Record<number,Mind>
  recent:string[]
}
const roles=[...new Set(Object.values(crises).flatMap(c=>c.actors))]
export function restoreIntrigue(s:GameState) {
  const saved=s.intrigue
  if(!saved||!Number.isInteger(saved.week)||saved.week<1||saved.week>week(s))return
  const recent=Array.isArray(saved.recent)?saved.recent.filter(k=>typeof k==='string'&&Object.hasOwn(crises,k)).slice(-4):[]
  const minds:Intrigue['minds']={}
  for(const r of roles){
    const mind=saved.minds?.[r]
    if(!mind||!Number.isFinite(mind.pressure))continue
    minds[r]={pressure:clamp(mind.pressure)}
    if(mind.last&&Number.isInteger(mind.last)&&mind.last<=saved.week&&mind.last>0)minds[r].last=mind.last
  }
  return {week:saved.week,minds,recent}
}
const stat: Record<keyof SixStats, StatKey>={
  intelligence:'talent',finance:'scheme',politics:'scheme',empathy:'appearance',craft:'talent',martial:'constitution'
}
const active=(state:GameState,r:number)=>{
  const n=person(state,r)
  return n ? n.present && n.alive && !(r===3&&state.player.rank==='huanghou') : r>11&&r!==48
}
const seen=(s:GameState,r:number)=>person(s,r)?.met
const title=(s:GameState,r:number)=>person(s,r)?.title??cast[r].job

function allyFor(s:GameState,r:number){
  const actor=person(s,r)
  return s.npcs.filter(n=>n!==actor&&n.alive&&n.present&&n.met&&n.affection>=10&&
      (n.trust>=30||n.id===s.player.flags.alliance&&n.trust>=5&&!s.player.flags['betray_'+roleOf(n.id)]))
    .sort((a,b)=>b.trust-a.trust)[0]
}

// 争位、守规矩、保差事、保家族利益各有不同的触发条件。
// 每周重看局势，沿用少量未化解的压力。传闻不会自动解锁人物。
export function motives(s:GameState,r:number) {
  const p=s.player, f=p.flags, n=person(s,r)
  const rank=RANK_LEVEL[p.rank]
  const favor=person(s,1)?.affection??0
  const weekLog=s.log.filter(l=>l.day>=s.world.elapsed-7)
  const promoted=weekLog.some(l=>l.changes.some(c=>c.path==='player.rank'))
  const noticeable=promoted||favor>=50||p.statuses.some(x=>x.id==='graced'&&x.until>s.world.elapsed)
  const politics=!!f.authority||rank>=4||!!s.chronicle?.power.朝廷||!!s.chronicle?.power.母族
  const nursery=!!p.children.length||!!(p.pregnancy&&f.pregnancy_announced)
  const exposed=!!(f.secret_affair&&Number(f.secret_heat)>15)
  const offended=weekLog.some(l=>l.changes.some(c=>c.path==='npc.'+n?.id+'.affection'&&Number(c.before)-Number(c.after)>=5))
  const family=weekLog.some(l=>l.label==='给家里写信'||l.label==='处理事务')
  const rivalry=n?.role==='consort'
  const drive=rivalry ? 6+(noticeable?17:0)+(Math.abs(RANK_LEVEL[n.rank!] -rank)<=1?9:0)
    +(r===48&&f.choice_selection==='cold'?15:0)
    : r===2||r===3 ? (politics?14:2)+(nursery?10:0)+(p.suspicion>25?12:0)
    : r>=24 ? (politics?18:0)+(family?10:0)+(p.creation?.originId==='power40'?10:0)
    : [10,19,23].includes(r) ? (nursery?23:3)
    : r===9||r===8 ? (exposed?20:4)+(p.suspicion>=30?10:0)
    : r===21 ? (weekLog.some(l=>l.label==='展示才艺')?18:0)
    : (rank<=2?14:4)+(family?5:0)
  const affinity=(n?.affection??0)*.45+(n?.trust??0)*.55+(n&&n.id===f.alliance&&!f['betray_'+r]?20:0)
  const grievance=(offended?24:0)+(f['betray_'+r]?22:0)+(f['break_'+r]?10:0)
  const character=n?.tags.some(t=>['善妒','记仇','护短','贪财'].includes(t))?5:0
  const pressure=clamp(11+drive+character+grievance+p.suspicion*.26-affinity)
  const options=Object.entries(crises).filter(([key,c])=>c.actors.includes(r)
    &&(key!=='care'||nursery)
    &&(key!=='sealOffice'||politics)
    &&(key!=='petition'||politics||family||f['betray_'+r])
    &&(key!=='supply'||politics||p.stats6.finance>=10||family)
    &&(key!=='gate'||exposed||p.suspicion>=20||s.world.slot===4)
    &&(key!=='score'||weekLog.some(l=>l.label==='展示才艺')||p.creation?.skillId?.startsWith('arts'))
    &&(key!=='gift'||promoted||politics||noticeable)
  ).map(([key])=>key)
  return {pressure,options}
}

/** 仅在跨周的副本上调用。节日照常积累动机，优先让既定事件出场。 */
export function weeklyIntrigue(s:GameState,reserved=false): EventDef|null {
  const now=week(s)
  const row=s.intrigue??={week:0,minds:{},recent:[]}
  if(row.week>=now||s.ending||s.pendingEvent)return null
  row.week=now
  const rng=new Rng(turnSeed(s.meta.seed,now,'intrigue'))
  const candidates=[]
  let last=0
  for(const r of roles){
    const mind=row.minds[r]??={pressure:0}
    last=Math.max(last,mind.last??0)
    if(!active(s,r))continue
    const {pressure,options}=motives(s,r)
    mind.pressure=clamp(mind.pressure*.58+pressure*.65)
    const available=options.filter(key=>!row.recent.includes(key))
    if(mind.pressure<10||!available.length||now-(mind.last??-9)<5)continue
    candidates.push({item:{r,available},weight:mind.pressure**2})
  }
  if(reserved||now-last===1)return null
  const actor=rng.weighted(candidates)
  if(!actor)return null
  const {r,available}=actor, mind=row.minds[r]
  const power=person(s,r)?.power||([24,25,26,30].includes(r)?65:28)
  const warned=Number(s.player.flags.alert_until??-1)>s.world.elapsed-7
  const defense=35+s.player.stats6.politics*1.45+(allyFor(s,r)?6:0)+(warned?10:0)
  // 隐藏的对方判定与玩家抉择各自掷骰。既不消耗其他模块的随机序列，也不把幕后信息发给模型。
  const check=resolveContest(s,{actor:title(s,r),attacker:'scheme',defender:'scheme',
    attackerValue:clamp(28+power*.25+mind.pressure*.63),defenderValue:defense,source:'宫廷动机'},rng)
  if(!successful(check.tier)||!rng.chance(Math.min(.85,.38+mind.pressure*.006)))return null
  const key=rng.pick(available)
  row.recent=[...row.recent.slice(-3),key]
  mind.last=now
  s.counters.plotsAgainstYou=(s.counters.plotsAgainstYou??0)+1
  return crisisEvent(s,'intrigue:'+r+':'+key)??null
}

export function crisisEvent(s:GameState,id:string): EventDef|undefined {
  const [,who,key]=id.split(':'), r=Number(who)
  const c=Object.hasOwn(crises,key)?crises[key]:undefined
  if(!c?.actors.includes(r)||!active(s,r))return
  const name=title(s,r)
  const ally=allyFor(s,r)
  const hostile=(s.intrigue?.minds[r]?.pressure??0)>=70
  const warned=Number(s.player.flags.alert_until??-1)>s.world.elapsed-7
  const failed:EventBranch={ops:[res('suspicion',hostile?7:5),status('rumor',6)],
    facts:[name+'不肯改口。管事合上册子，你的名字还在上头。到了外头，这事已传出好几种说法。']}
  return {
    id,title:c.title,weight:0,description:c.scene.replaceAll('对方',name)
      +(warned?'\n先前得过提醒，你手里留着底，查证更有把握。':''),
    options:[
      {id:'proof',label:c.investigate,hint:'查清可减 4 点嫌疑，晋位值加 1。失手会加重嫌疑，招来流言',
        check:{stat:stat[c.ability],ability:c.ability,difficulty:hostile?'hard':'normal',bonus:warned?10:0,source:c.title},
        success:{ops:[res('suspicion',-4),res('merit',1),...(seen(s,r)?[aff(person(s,r)!.id,-3)]:[])],
          facts:[c.reveal,name+'当着众人的面，没再追问。']},fail:failed},
      {id:'talk',label:c.negotiate,hint:'与'+name+'私下商议。谈妥可减 2 点嫌疑，谈不拢则加 3 点',
        check:{stat:'appearance',ability:'empathy',difficulty:'normal',bonus:hostile?-5:5,source:c.title},
        success:{ops:[res('suspicion',-2),{t:'negotiate',role:r,agreed:true}],facts:['你与'+name+'谈妥了。'+c.accord]},fail:{
          ops:[res('suspicion',3),{t:'negotiate',role:r,agreed:false}],facts:[name+'听罢，仍照先前的说法报了上去。']}},
      {id:'witness',label:ally?'请'+ally.title+'出面作保':'请可信的人出面作保',hint:'暂时平息争议，作保人信任减 5',
        requires:()=>ally?null:'需另一位好感至少 10 的熟人，信任达到 30，盟友只需 5',
        success:{ops:ally?[trustOf(ally.id,-5)]:[],facts:[(ally?.title??'担保人')+'在你名字旁签了字，愿与你一同担责。管事收了文书，暂不再问。'],tone:'neutral'}},
      {id:'pay',label:'请人另抄一份材料复核',costSilver:35,hint:'请另一处核对原件，免去托人作保',
        success:{ops:[],facts:['你付了抄录和跑腿的钱，另请人核对。两处报来的说法有出入，管事只得先撤下你的名字。'],tone:'neutral'}},
      {id:'yield',label:'暂不争辩，等事情过去',hint:'不花银两，嫌疑增加 2 点',
        success:{ops:[res('suspicion',2)],facts:['你没再争辩。管事在页边添了一行小字，出门时，还有人凑到他跟前打听。'],tone:'bad'}},
    ]
  }
}

export function answerCrisis(s:GameState,id:string,option:string,ok:boolean) {
  const [,who,key]=id.split(':'),r=Number(who)
  const mind=s.intrigue?.minds[r]
  if(mind){
    mind.pressure=option==='talk'&&ok?0:option==='yield'?70:ok?15:50
  }
  if(option==='proof'&&ok)return crises[key].notice
}
