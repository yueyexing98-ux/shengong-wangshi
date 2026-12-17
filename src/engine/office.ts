import type {GameState} from '../types'
import {clamp} from './data/balance'
import {rankDef,initialResidence} from './data/ranks'
import {meet,week,person} from './chronicle'
import {pickTitle} from './state'
import {prerequisites,promotionHint} from './promotion'
import {adjustRelation,meritGain,achievement,changeFavor} from './progress'

export interface Matter {id:string;label:string;hint:string;act:()=>string;people?:number[];disabledReason?:string}
export function officeChoices(s:GameState){
 const rows:Matter[]=[],p=s.player,f=p.flags,c=s.counters,w=week(s),level=rankDef(p.rank).level
 const add=(id:string,label:string,hint:string,act:()=>string,disabledReason?:string,people?:number[])=>rows.push({id,label,hint,act,disabledReason,people})
 const once=(id:string)=>c[id]===w?'本周已办理':undefined
 const senior=!!f.authority||!!f.palaceHost
 if(f.stripped&&!f.cleared){
   add('appeal','调取旧卷，申请复核','凭实绩或两条线索翻案，恢复晋位资格',()=>{
     f.cleared=true;f.vindicated=true;f.disgrace=false;f.crime=false
     p.suspicion=clamp(p.suspicion-25);meritGain(s,6,true)
     return '当年的经手人逐笔按了指印。司仪署将你的名字重新誊回候选簿，旧位分还要自己去争。'
   },c.frozenUntil>=w?'第 '+(c.frozenUntil+1)+' 周可申请':!(c.secrets>=2||c.cases>=3)?'须访查两次密闻或调处三案':undefined)
   add('patron','另投长信宫当差','放下旧案，失去原先的宫务授权，重新积累资历',()=>{
     f.cleared=true;f.changedPatron=true;f.authority=false
     meet(s,2,'另投长信宫',8);p.merit=Math.max(rankDef(p.rank).req?.merit??0,p.merit-12)
     return '太后在长信宫另拨了一张书案给你。旧卷封存，新差事从今天算起。'
   },c.frozenUntil>=w?'第 '+(c.frozenUntil+1)+' 周可另谋差事':undefined,[2])
 }
 if(p.rank==='huangguifei'&&f.empress_seat_open&&!f.acceptSeal){
    add('acceptSeal','应允册立，接掌凤印','中宫已空，行册立礼后继续游玩',()=>{
      f.acceptSeal=true
      return '司仪署捧来册文让你过目。你把最后一页的日子看了两遍，亲口应下。'
    },prerequisites(s).filter(x=>!x.includes('接受册立')).join(' · ')||undefined)
   }
   if(level>=2&&!p.title)add('grant','请领封号','请皇上赐一字封号，保留原有位分',()=>{
     p.title=pickTitle(p.surname,p.given);f.titled=true
     return '送来的笺上只写了一个「'+p.title+'」字。司仪署把它记在你名字旁，往后就以这个字称呼你。'
   },(person(s,1)?.trust??0)<20&&p.favor<25?'须皇上信任 20 或恩宠 25':undefined)
   if(level<8&&p.residence.locationId!==initialResidence(p.rank).locationId)add('relocate','请迁至'+initialResidence(p.rank).location,'只变更居所，出行位置照旧',()=>{
     p.residence=initialResidence(p.rank);f.palaceHost=false
     return '司仪署核过空房，准迁'+p.residence.location+'。原院钥匙已经交还。'
   })
   if(level>=4&&level<8&&!f.palaceHost)add('host','请任一宫主位','主管本宫轮值和份例',()=>{
     f.palaceHost=true
     p.residence={...initialResidence(p.rank),location:initialResidence(p.rank).location.replace(/西院$/,'正殿')}
     return '宫门的钥匙和轮值簿分装两匣，送到了'+p.residence.location+'。只管本宫，越宫用印仍须请旨。'
   },f.stripped&&!f.cleared?'须先恢复差事':!(c.duty>=3)?'须办差三次':p.residence.locationId!==initialResidence(p.rank).locationId?'须先迁居':undefined)
   if(level>=4&&!f.authority)add('authorize','请旨协理宫务','受命后才能签押各宫联单',()=>{
      f.authority=true;c.authorityTerms=(c.authorityTerms??0)+1
      return '司仪署把第一册联单留在你案上，请你复核各宫的开支。皇后还有一册宫人去留的名簿，等信任你后再交给你。'
   },!f.palaceHost?'须先担任一宫主位':!(c.cases>=2)?'须调处两案':undefined)
   if(f.authority)add('govern','会签六宫联单','已办 '+(c.governed??0)+' 次 · 处理跨宫事务',()=>{
     c.governWeek=w;c.governed=(c.governed??0)+1
     if(c.governed%3===0)achievement(s,true)
     return ['你准了各宫共用一处药库的联单，另派一人专记支领。','你重排各宫归宁次序，先让家人病重的几位回去。','你请各宫核清旧欠，一笔笔销账，漏下的人也领到了过冬的银钱。'][(c.governed-1)%3]
   },once('governWeek'))
 if(level<8){
   if(f.deferPromotion)add('resumePromotion','重新参加晋封','恢复候补，原有晋位值继续有效',()=>{
     f.deferPromotion=false;return '司仪署重新誊上了你的名字。过去办过的差事，仍一件件记在册上。'
   })
   else add('defer','暂辞晋封','保留现有位分和晋位值，退出候补。日后可恢复',()=>{
     f.deferPromotion=true;c.waitWeeks=0;return '你请司仪署把名字从候补册里暂时划去，旧有的实绩仍然保留。'
   })
 }
 const repeated=c.lastDuty===w,merit=Math.min(repeated?1:5,8-(c.meritWeek===w?c.weekMerit:0))
 add('duty',senior?'核办宫务':'帮掌事核对份例','晋位值 +'+merit+(repeated?' · 零星差事':' · 本周首办'),()=>{
   c.lastDuty=w;c.duty=(c.duty??0)+1;meritGain(s,merit)
   return (senior?'各宫领过的份例都在册上画了押。':'你把新送来的米面和领单逐笔对清。')+'晋位值升至'+p.merit+'。'
 },merit<=0?'本周常规晋位值已满':undefined)
 add('case','调处疑案','已办 '+(c.cases??0)+' 案 · 每三案记一件实绩',()=>{
   const name=['两宫重领冬衣','宫墙渗水','赈粮短秤','渡口冒名'][(c.cases??0)%4]
   c.lastCase=w;c.cases=(c.cases??0)+1;meet(s,8,'',5);p.suspicion=clamp(p.suspicion-10)
   if(c.cases%3===0)achievement(s,true)
   return '魏怀恩来取卷宗。你将「'+name+'」一案查明的细目交给了他。'+(c.cases%3===0?'这几件案子办得明白，司仪署记了一功。':'')
 },once('lastCase'),[8])
 add('read','陪皇上读书谈棋','已谈 '+(c.read??0)+' 回',()=>{
   c.royalWeek=w;c.daysWithoutFavor=0;c.read=(c.read??0)+1;meet(s,1,'',5);changeFavor(s,4)
   adjustRelation(s,person(s,1)!,'affection',2)
   return '你把棋子摆回三手以前。皇上依你指出的地方落了一子，书上那处疑难解开了。'
 },once('royalWeek'),[1])
 return {rows,description:p.residence.location+' · '+(f.authority?'掌理宫务':f.palaceHost?'一宫主位':'未领印')+'\n'+promotionHint(s)}
}
