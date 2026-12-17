import type { GameState, PendingEvent, RankId, NpcState } from '../types'
import { flag,res,status,type Op } from './ops'
import { courtMembers, fullRank, initialResidence, nextRank, playerTitle, rankDef, RANKS, updateNpcRank } from './data/ranks'
import { person,week } from './chronicle'
import { routeToPower,adjustRelation,changeFavor } from './progress'
import { Rng,turnSeed } from './rng'
import { dicePlan,rollD20,successful } from './checks'
import { clamp } from './data/balance'

export interface PromotionResult { ops:Op[]; facts:string[]; rankName:string }
export function prerequisites(s:GameState){
 const p=s.player,c=s.counters,next=nextRank(p.rank),req=next?.req,needs:string[]=[]
 if(!next||!req||p.statusTitle)return ['无可晋位分']
 if(p.statuses.some(v=>v.until>s.world.elapsed&&(v.id==='detained'||v.id==='grounded')))needs.push('恢复出入后再议晋封')
 if(p.flags.deferPromotion)needs.push('已主动暂辞晋封，可在内廷理事中恢复')
 if(c.frozenUntil>=week(s))needs.push('第 '+(c.frozenUntil+1)+' 周解禁')
 if(p.flags.stripped&&!p.flags.cleared)needs.push('在内廷理事中申请复核或另谋差事')
 if(p.merit<req.merit)needs.push('晋位值 '+p.merit+' / '+req.merit)
 if(req.dowager && (person(s,2)?.affection??0)<req.dowager)needs.push('太后好感 '+req.dowager)
 if(next.level>=6&&!routeToPower(s))needs.push('有儿女、三件宫务实绩、两件大功且皇上信任达 65、或皇上好感 90 且信任 85，任选其一')
 if(req.flag&&!p.flags[req.flag])needs.push('皇后交印退居')
 if(next.id==='huanghou'&&!p.flags.acceptSeal)needs.push('在内廷理事中接受册立')
 return needs
}
export function promotionHint(s:GameState){
 const p=s.player,c=s.counters,next=nextRank(p.rank)
 if(!next||p.statusTitle)return p.statusTitle?'已离任':'已册立为皇后'
 const needs=prerequisites(s)
 if(fullRank(s,next.id))needs.push(next.id==='huanghou'?'中宫有人':'名额已满，候补 '+(c.waitWeeks??0)+' / 4 周')
 return '晋为'+next.name+' · '+(needs.join(' · ')||'条件已齐，待传旨')
}
export function checkPromotion(s:GameState):PromotionResult|null{
 const p=s.player,next=nextRank(p.rank)
 if(!next||fullRank(s,next.id)||prerequisites(s).length||s.counters.promotionWeek===week(s))return null
 const ops:Op[]=[{t:'rank',v:next.id},res('silver',50),status('graced',3)]
 const address=playerTitle({...p,rank:next.id})
 const facts=[next.id==='huanghou'?'册立礼上，你接过凤印，领六宫朝贺。昭仪宫腾出了正殿，明早还有第一本请你裁决的册子。':
 '司仪署传旨，晋你为'+address+'。宫人换了问安的称呼。迁居与掌事各有旨意，这一回只改了名册。','按例赏银五十两。']
 return {ops,facts,rankName:next.name}
}

// 候补必须连续达标，抢缺时只交换两人位分，没有先腾空、后落选的中间状态。
function incumbent(s:GameState){
 const next=nextRank(s.player.rank)
 if(!next?.limit||next.level===8||!fullRank(s,next.id)||prerequisites(s).length)return
 return courtMembers(s,next.id).sort((a,b)=>(a.merit??0)-(b.merit??0)||a.power-b.power)[0]
}
export function countWaiting(s:GameState){
 const c=s.counters,n=incumbent(s)
 if(c.waitCheck===week(s))return
 c.waitWeeks=n?(c.waitRank===rankDef(s.player.rank).level?(c.waitWeeks??0)+1:1):0
 c.waitRank=rankDef(s.player.rank).level;c.waitCheck=week(s)
}
export function vacancies(s:GameState):PendingEvent|null{
 const c=s.counters,p=s.player
 if(c.waitWeeks<4||!c.waitWeeks||c.contestAfter>week(s))return null
 const n=incumbent(s)
 if(!n)return null
 return {id:'rankContest',title:'一席两名',day:s.world.elapsed,cause:'候补满四周',
 description:'四次呈名都被退回。这回，'+n.title+'也来到了司仪署。她指着案上的两个名字说：「我的位分牵着一宫人的前程。你若接过去，打算怎么安置她们？」',
 options:[
 {id:'exchange',label:'留下她的人手，商议换位',hint:'各领一份差事，保住她原有的用人权',disabledReason:n.trust<35&&n.affection<45?'须与她信任达到 35 或好感达到 45':undefined},
 {id:'compete',label:'呈交双方实绩，公开评议',hint:'权谋判定，资历和宫务实绩有利。落选保留晋位值，关系可能受损'},
 {id:'wait',label:'暂且等候空缺',hint:'保留全部晋位值，四周后可再议，目前为'+playerTitle(p)}
 ]}
}
export function contest(s:GameState,id:string){
 const n=incumbent(s),c=s.counters,p=s.player
 const rng=new Rng(turnSeed(s.meta.seed,week(s),'contest'))
 const out=(text:string)=>({text,rolls:rng.checks})
 if(!n||!vacancies(s)?.options.some(x=>x.id===id&&!x.disabledReason))return out('名册已改，候补照旧。')
 c.contestAfter=week(s)+4
 if(id==='wait')return out('你把名册推了回去。她没有道谢，只将一张抄好的宫人安置单留给了你。')
 const prior=p.rank,target=n.rank!,name=n.name
 n.met=true
 if(id==='compete'){
  adjustRelation(s,n,'affection',-12)
  const plan=dicePlan(s,{stat:'scheme',difficulty:'normal',source:'候补会审',bonus:Math.min(25,(c.palaceFeats??0)*4+(p.merit-(n.merit??0))/5)})
  if(!successful(rollD20(plan,rng).tier))return out('会审保留了'+name+'的位分。司仪署收下你的实绩册，允许四周后再议。')
 }else{
  p.flags['pledge_'+n.id]=true
  adjustRelation(s,n,'trust',10,true)
 }
 updateNpcRank(n,prior)
 n.merit=rankDef(prior).req!.merit
 c['rankPause_'+n.id]=week(s)+6
 p.flags.contested=true
 return out(name+'改封为'+n.title+'。司仪署将空出的'+rankDef(target).name+'一席留给了你。'+(id==='exchange'?'她的人仍在原处当值。':'她收起册子，独自出了门。'))
}
export function lowerRank(s:GameState){
 const p=s.player,c=s.counters,old=rankDef(p.rank)
 c.frozenUntil=week(s)+3
 p.flags.authority=false;p.flags.palaceHost=false;p.flags.stripped=true;p.flags.cleared=false
 c.falls=(c.falls??0)+1
 if(old.level<=1){changeFavor(s,-12);return '已是答应，位分不再降。撤去差事，四周内不得晋封，之后可申请复核或另谋差事。'}
 const lower=[...RANKS].reverse().find(x=>x.level>0&&x.level<old.level&&!fullRank(s,x.id))!
 if(old.level===8){p.flags.empress_seat_open=true;p.flags.acceptSeal=false;p.flags.onceDeposed=true}
 p.rank=lower.id;p.merit=Math.max(lower.req!.merit,p.merit-45)
 p.residence=initialResidence(p.rank)
 changeFavor(s,-20)
 return '降为'+playerTitle(p)+'，移居'+p.residence.location+'。四周内不得晋封，之后还须复核。'
}
export function advanceConsort(s:GameState,n:NpcState){
 if(!n.rank||!n.alive||!n.present||n.role!=='consort'||s.counters['rankPause_'+n.id]>=week(s))return false
 const next=nextRank(n.rank)
 if(!next||next.id==='huanghou'||fullRank(s,next.id)||(n.merit??0)<next.req!.merit)return false
 updateNpcRank(n,next.id);s.counters['rankPause_'+n.id]=week(s)+3
 return true
}
export function demoteConsort(s:GameState,n:NpcState){
 if(n.role!=='consort'||!n.rank||rankDef(n.rank).level<=1||s.counters['rankPause_'+n.id]>=week(s))return false
 const prior=RANKS.slice(0,rankDef(n.rank).level-1).reverse().find(x=>!fullRank(s,x.id))
 if(!prior)return false
 updateNpcRank(n,prior.id);n.merit=prior.req!.merit;n.power=clamp(n.power-8)
 s.counters['rankPause_'+n.id]=week(s)+4
 return true
}
