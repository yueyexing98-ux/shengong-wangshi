import type {GameState,PendingEvent,CheckRecord} from '../types'
import {stormStories,dangers,type StormStory,type StormKind} from './data/storms'
import {clamp,RANK_LEVEL} from './data/balance'
import {difficultyFor} from './data/creation'
import {homePressure,trained} from './background'
import {week,person,known,meet,personName,freshChronicle} from './chronicle'
import {dicePlan,rollD20,successful} from './checks'
import {Rng,turnSeed} from './rng'
import {adjustRelation,changeFavor,grow,achievement,meritGain} from './progress'
import {socialPressure} from './society'
import {lowerRank} from './promotion'

export interface Case {
 story:number; actor:number; start:number; due:number; stage:number; mistakes:number; evidence:number; lethal:boolean
 helped?:number; witness?:boolean; revealed?:boolean; guarded?:boolean; tie?:number; reason:string
}
interface CaseNote {story:number;actor:number;start:number;end:number;result:string;solved:boolean;danger:boolean;critical:boolean;death?:number}
export type StormBook={checked:number;active?:Case;history:CaseNote[];until:number}
export const emptyStorms=():StormBook=>({checked:0,history:[],until:0})
const dangerKind=(k:StormKind)=>k==='poison'||k==='water'
const difficulty=(s:GameState)=>difficultyFor(s.player.creation?.difficultyId)
export const weeklyHazard=(w:number)=>w<=12?.04:w<=27?.13:w<=60?.26:w<=78?.16:w<=84?.08:0
export const lethalShare=(w:number)=>w<28?0:w<=60?.50:w<=78?.25:w<=84?.10:0
const trusted=(s:GameState,r:number)=>{const n=person(s,r);return n?.met&&n.present&&n.alive&&(n.trust>=40||n.affection>=55)&&!s.player.flags['severed_'+n.id]}
function able(s:GameState,k:StormKind){
 const p=s.player,c=s.counters
 switch(k){
   case 'clan':return !p.flags.clanLost
   case 'heir':return p.children.length>0
   case 'trade':return c.shops>0&&!(c.shopClosedUntil>=week(s))
   case 'favor':return p.favor>=18||c.served>=2
   case 'power':return RANK_LEVEL[p.rank]>=4||!!p.flags.authority
   case 'debt':return !!s.society&&Object.values(s.society.minds).some(m=>m.debts>0)||!!c.askedForAid
   case 'betray':return s.npcs.some(n=>n.met&&(n.trust>=40||n.affection>=55))
   case 'borrow':return week(s)>=6
   case 'poison':case 'water':return week(s)>=13
   default:return true
 }
}
function live(s:GameState,r:number){
 const n=person(s,r)
 return !n||n.alive&&n.present&&!s.player.flags['severed_'+n.id]
}
const pressure=(s:GameState,k:StormKind,r:number)=>{
 const p=s.player,c=s.counters,n=person(s,r),m=s.society?.minds[r]
 const stakes=k==='clan'?(c.reputation??0)/2:k==='trade'?(c.shops??0)*12:k==='heir'?p.children.length*12:
  k==='favor'?p.favor/2:k==='power'?RANK_LEVEL[p.rank]*5:k==='betray'||k==='debt'?(m?.debts??0)*12:
  k==='frame'?p.suspicion*.5:k==='water'&&s.world.location.includes('苑')?20:k==='poison'?p.favor*.25:0
 const watch=[30,60,80].filter(v=>p.suspicion>=v).length
 const grievance=n?.affection??0
 return clamp(13+(m?.pressure??25)*.6+Math.max(0,-grievance)*.45+homePressure(s,k)+stakes+watch*6+(c.plotHits??0)*2-
    (Number(p.flags.alert_until??0)>s.world.elapsed?15:0)-(k==='betray'?0:Math.max(0,grievance)*.14))
}
function reasonFor(s:GameState,k:StormKind,r:number){
 const m=s.society?.minds[r],n=person(s,r)
 if(m?.knows.includes('被迫改口'))return '对方先前已经被人逼着改过口。'
 if(k==='debt'||m?.debts&&k==='betray')return '此前积下的人情债，终于有人上门来讨。'
 if(n?.met&&n.affection<0)return '你们从前结下的怨，到这次一并翻了出来。'
 if(homePressure(s,k))return '对方看准的，是你娘家的门路。'
 if(k==='power'||k==='favor')return '你的位分和御前的差事，早有人盯着。'
 if(s.player.suspicion>=30)return '有人趁你受人留意时，递了话。'
 return ''
}
function chooseActor(s:GameState,d:StormStory,rng:Rng){
 const dyn=s.npcs.filter(n=>n.dynamic&&n.met&&n.present&&n.alive).map(n=>+n.id.slice(6))
 const guarantors=Object.keys(s.counters).filter(k=>/^aid_\d+$/.test(k)&&s.counters[k]>0).map(k=>Number(k.slice(4)))
 const options=d.title==='半包糖'?[6]:d.kind==='debt'?[...new Set(guarantors.filter(r=>![1,2,3].includes(r)))]:d.actors.concat(['borrow','betray'].includes(d.kind)?dyn:[])
 const eligible=options.filter(r=>r!==d.witness&&live(s,r)&&
   !s.storms?.history.some(x=>x.actor===r&&week(s)-x.start<10)&&
   (d.kind!=='betray'||trusted(s,r))&&(d.kind!=='debt'||known(s,r))&&
   (d.title!=='借你的手'||known(s,r)&&week(s)-(s.chronicle?.contacts[r]?.since??week(s))>=3)&&
   (d.title!=='一车细绢'||known(s,r))&&
   (d.title!=='半包糖'||known(s,6)&&!!s.player.flags.apricotHelp))
 return rng.weighted(eligible.map(r=>({item:r,weight:Math.max(1,pressure(s,d.kind,r)+(s.society?.minds[r]?.knows.includes('被迫改口')?70:0))})))
}
export function openStorm(s:GameState,story:number,actor:number,lethal:boolean){
 const w=week(s),book=s.storms??emptyStorms(),d=stormStories[story]
 const active:Case={story,actor,start:w,due:w,stage:0,mistakes:0,evidence:0,lethal:lethal&&dangerKind(d.kind)&&w>=28,
   tie:person(s,actor)?.trust??0,reason:reasonFor(s,d.kind,actor)}
 s.storms={...book,checked:w,active}
 s.counters.plotsAgainstYou=(s.counters.plotsAgainstYou??0)+1
 if(d.title==='那日水寒')meet(s,7,'曾在岸边提醒')
 if(d.title==='满门风雨')meet(s,31,'家书预警')
 return stormEvent(s)!
}
export function weeklyStorm(s:GameState):PendingEvent|null{
 const b=s.storms??emptyStorms(),w=week(s)
 if(b.active)return b.active.due<=w?stormEvent(s):null
 if(w<=b.until||b.checked===w||w>84)return null
 s.storms={...b,checked:w}
 const rng=new Rng(turnSeed(s.meta.seed,w,'storm'))
 const max=weeklyHazard(w)*difficulty(s).hazard
 const roll=rng.next()
 if(roll>=max*1.5)return null
 const lethal=rng.chance(lethalShare(w))&&!b.history.some(h=>h.critical&&w-h.end<=12)
 const rows=stormStories.flatMap((d,i)=>{
   if(!able(s,d.kind)||b.history.some(x=>x.story===i||stormStories[x.story].kind===d.kind&&w-x.start<16)
    ||d.title==='那日水寒'&&!live(s,7))return []
   const actor=chooseActor(s,d,rng)
   if(!actor)return []
   const motivation=pressure(s,d.kind,actor)
   const weight=(motivation+10)*(d.kind==='betray'&&s.society?.minds[actor]?.knows.includes('被迫改口')?4:1)
   return [{item:{story:i,actor,motivation},kind:d.kind,weight}]
 })
 const danger=rows.filter(r=>dangerKind(r.kind))
 const mild=rows.filter(r=>!dangerKind(r.kind))
 const candidate=rng.weighted(lethal&&danger.length?danger:mild.length?mild:rows)
 if(!candidate||roll>=max*Math.min(1.5,.65+candidate.motivation/100))return null
 return openStorm(s,candidate.story,candidate.actor,lethal)
}

const witnessFor=(s:GameState,d:StormStory,a:Case)=>[d.witness,8,2,17,10,11,19].find(x=>x!==a.actor&&trusted(s,x))
function plan(s:GameState,a:Case,d:StormStory,hard:boolean){
 const perk=trained(s.player.creation,d.kind)
 const adv=difficulty(s).crisis+Number(!!perk)+Math.min(3,a.evidence)+Number(Number(s.player.flags.alert_until)>s.world.elapsed)
 const ability=a.stage===0&&d.kind==='water'?'intelligence':d.ability
 return dicePlan(s,{stat:ability==='martial'?'constitution':ability==='empathy'?'appearance':ability==='craft'?'talent':'scheme',ability,
   difficulty:'normal',bonus:(adv+(hard&&s.player.flags.medicine?1:0))*5,source:[dangers[d.kind],perk,a.evidence&&'证据',difficulty(s).name].filter(Boolean).join(' · ')})
}
export function stormEvent(s:GameState):PendingEvent|null{
 const a=s.storms?.active,d=a&&stormStories[a.story]
 if(!a||!d)return null
 const physical=dangerKind(d.kind),critical=a.stage===3
 const stage=critical?'危重 · 最后一次自救':['异常','遇险','最后处置'][a.stage]
 const e:PendingEvent={id:'storm:'+a.story+':'+a.stage,cause:stage,day:s.world.elapsed,title:d.title+' · '+stage,description:'',options:[]}
 const add=(id:string,label:string,hint:string,disabledReason?:string)=>e.options.push({id,label,hint,disabledReason})
 const p=plan(s,a,d,false),high=plan(s,a,d,true)
 const chance=(danger=false)=>{const c=danger?high:p;return c.ability+'判定 · 成功率 '+c.chance+'%'}
 if(critical){
   e.description='你已连续两次错过脱险机会。医官说再拖下去，很可能撑不过这一夜。值簿就在手边，现在交出去，还来得及。'
   add('save','立即交班，接受救治','一定保命 · 不花银两，不需人情。本周静养两个时段，暂失部分晋位值')
   add('risk','拒绝救治，带病亲自追查','会有死亡风险 · '+chance(true)+'，失败将立即结束本局')
 }else if(a.stage===0){
   e.description=d.omen+'\n眼下只有迹象，还不能认定谁有恶意。'
   add('guard','先留存凭据，约人照应','稳妥 · 占用本周一个时段，保住一条线索')
   add('verify','亲自追问来处',chance()+'，失败会错过第一次预警')
   add('risk','暂不理会，照常行事','省下时间，但会错过这次防备机会')
 }else if(a.stage===1){
   e.description=d.incident+(a.evidence?'\n先前留意过的线索还在，可以追查。':'')+
    (physical&&a.mistakes&&a.lethal?'\n已有一次失误。再耽搁可能危及性命，仍有最后的救治机会。':'')
   add('guard',physical?'立即就医，留下证物':'暂停经手，请第三方留档','稳妥 · 让出本周一个时段，避免事态加重')
   add('verify',d.action,chance()+'，成功可取得关键证据，失败会使事态恶化')
   const ally=witnessFor(s,d,a)
   if(ally)add('help','请'+personName(s,ally)+'出面作证','得到可靠证据，对方也会记下这份人情')
   add('risk',physical?'先瞒下病情，独自查下去':'先担下来，赌对方会收手',physical?(a.lethal&&a.mistakes?'可能加重病情，连续失误有生命危险':'可能加重病情，影响接下来的差事'):'可能失去证据，事后须自己担责')
 }else{
   e.description=(a.evidence?'你拿到了'+d.proof+'。':'事到如今，手头还缺少能作证的原件。')+
    (a.revealed?'\n'+personName(s,a.actor)+'与此事有关。'+d.truth:'')+
    '\n定案在即。这一次的选择会留下后果。'
   add('guard','先保全身边的人，止损结案',a.evidence?'保住主要成果，暂不追究主使':'承受部分损失，日后可另觅出路')
   add('verify','把证据交给典正司复核',a.evidence>=2?'证据齐全，可查实来龙去脉':chance()+'，败诉会受损')
   if(a.revealed)add('mercy','当面对质，给对方一次机会','查明原委，放弃记功，留下修复关系的余地')
   add('risk','独担全责，替涉事者作保','将承担严重后果，可能永久失去关系、地位或家业')
 }
 return e
}

function loss(s:GameState,a:Case,d:StormStory,severe:boolean){
 const p=s.player,f=p.flags,c=s.counters,n=person(s,a.actor),w=week(s),scale=(v:number)=>Math.round(v*difficulty(s).loss*(severe?1:.4))
 c.loss=(c.loss??0)+1
 if(severe)c.badStorms=(c.badStorms??0)+1
 const silver=(amount:number)=>{const v=Math.min(p.silver,scale(amount));p.silver-=v;return v}
 const sever=()=>{
   if(!n)return ''
   adjustRelation(s,n,'trust',-scale(65));adjustRelation(s,n,'affection',-scale(38))
   if(!severe)return '两人渐渐疏远了。'
   f['severed_'+n.id]=true
   if(f.secret_affair===n.id){f.secret_affair=false;f.secret_heat=0}
   return '你与'+n.name+'断绝往来。这份关系无法挽回。'
 }
 switch(d.kind){
  case 'poison':case 'water':{
    const weeks=severe?3:1
    meritGain(s,-scale(12));const until=Math.max(p.statuses.find(x=>x.id==='sickly')?.until??0,s.world.elapsed+weeks*7)
    p.statuses=[...p.statuses.filter(x=>x.id!=='sickly'),{id:'sickly',until}]
    return '险情已过，接下来'+weeks+'周须调养身体，暂时搁下部分差事。'
  }
  case 'frame':
   p.suspicion=clamp(p.suspicion+scale(28))
   if(severe){f.framed=true;return '证词有误，案卷却已经签押。'+lowerRank(s)}
   return '案卷暂存，出入时有人多问了几句。'
  case 'favor':
   changeFavor(s,-scale(50));f.favorLost=true;adjustRelation(s,person(s,1)!,'trust',-scale(14))
   return '御前退回了请见帖。情分未尽，但恩宠已经不同从前。'
  case 'power':
   if(severe)return lowerRank(s)
   f.authority=false;meritGain(s,-scale(16));return '联单暂由别人会签。你仍可另请授权。'
  case 'clan':{
   c.reputation=clamp((c.reputation??0)-scale(60));const v=silver(260)
   if(severe){f.clanLost=true;f.disgrace=true;f.deed_family=false;c.falls=(c.falls??0)+1}
   return '家中赔付了'+v+'两。'+(severe?'旧族败落，再不能走原来的外戚之路。可在「家门与商路」里分家重立。':'原有家声受损。')
  }
  case 'trade':{
   c.shopClosedUntil=w+(severe?4:2)
   const v=silver(400)
   if(severe&&c.shops){c.shops--;delete c['openedShop'+c.shops]}
   return (severe?'一家商号被迫出让。':'')+'赔付'+v+'两，停业清查至第'+c.shopClosedUntil+'周。'
  }
  case 'debt':case 'borrow':
   p.suspicion=clamp(p.suspicion+scale(22))
   return '补缴了'+silver(180)+'两，受牵连的人仍在等你回话。'+(severe?sever():'')
  case 'smile':case 'betray':
   if(d.kind==='betray'||(a.tie??0)>=40){f.trustedBetrayal=true;c.betrayer=a.actor}
   p.suspicion=clamp(p.suspicion+scale(15));return '密信被递了出去。'+sever()
  case 'heir':{
   const child=p.children[0]
   if(!child)return '此事到此为止。'
   const key='bond_'+child.id;c[key]=clamp((c[key]??50)-scale(30));f.nurseryDispute=true
   return child.name+'暂由别人看顾。往后能否亲近，还要看你愿不愿常去陪伴。'
  }
 }
}
// 危重预警后的当周仍有行动机会。普通就诊成功可以提前脱险，失败不占用下一周的保命选择。
export function treatWarning(s:GameState,ok:boolean){
 const b=s.storms,a=b?.active,w=week(s)
 if(!b||!a||a.stage!==3||a.due<=w)return
 if(!ok)return '危重的病势还未缓解。下周可以交班接受救治，无需银两，一定能活下来。'
 const d=stormStories[a.story]
 const text='医官赶在病势加重前稳住了病情。你已经脱险，值簿如常交接。这起风波暂时还没有定论。'
 s.player.flags.savedLife=true
 s.player.flags.survivedStorm=true
 s.counters.survived=(s.counters.survived??0)+1
 s.storms={...b,active:undefined,until:w+2,history:[...b.history,
   {story:a.story,actor:a.actor,start:a.start,end:w,result:text,solved:false,danger:a.lethal,critical:true}]}
 const book=s.chronicle??=freshChronicle()
 book.history.push({week:w,title:d.title+' · 及时就医',choice:'请医官救治',result:text,people:[10]})
 return text
}
export function answerStorm(s:GameState,id:string):{text:string;rolls:CheckRecord[];notice?:string}{
 const b=s.storms!,old=b.active!,d=stormStories[old.story],w=week(s),stage=old.stage
 const ev=stormEvent(s),choice=ev?.options.find(o=>o.id===id&&!o.disabledReason)
 const rolls:CheckRecord[]=[]
 if(!ev||!choice||ev.id!==s.pendingEvent?.id||old.due>w)return {text:'此案已另有处置。',rolls}
 const a={...old},chronicle=s.chronicle??=freshChronicle(),p=s.player,c=s.counters,f=p.flags
 const next=s.storms={...b,active:a,history:[...b.history]}
 const check=(hard=false)=>{
  const rng=new Rng(turnSeed(s.meta.seed,a.start,'storm:'+a.story+':'+stage))
  const result=rollD20(plan(s,a,d,hard),rng)
  rolls.push(result);grow(s,stage===0&&d.kind==='water'?'intelligence':d.ability,'practice')
  return successful(result.tier)
 }
 let text='',solved=false,death=0,notice:string|undefined
 const witness=(r:number)=>{meet(s,r,'曾卷入「'+d.title+'」');a.revealed=true}
 const passTime=(slots:number)=>{s.world.slot=Math.min(4,s.world.slot+slots)}
 if(stage<2){
   if(id==='guard'){
    a.guarded=true;a.evidence++;passTime(1)
    text=stage===0?'你先请人做了记录，给自己留了一条后路。':(dangerKind(d.kind)?'尚药院接手照料，病势没有再恶化。':'有人留下了副本，不必再凭一面之词查问。')
   }else if(id==='help'){
    const ally=witnessFor(s,d,a)!
    a.helped=ally;a.evidence+=2;c.askedForAid=(c.askedForAid??0)+1
    c['aid_'+ally]=(c['aid_'+ally]??0)+1
    socialPressure(s,ally,10,1)
    text=personName(s,ally)+'把证据亲手交给你，临走只说：「往后我若也有难处，记得今日。」'
   }else if(id==='verify'&&check()){
    a.evidence+=2;text='你找到了'+d.proof+'。'
   }else{
    a.mistakes++
    text=(id==='risk'?'你决定先不惊动别人。':'这次追问没能找到可用的证据。')+
      (stage===0?'第一次防备机会过去了。':'事情已经惊动典正司。')
   }
   if(stage===1&&d.kind==='water'&&d.index===0){
     meet(s,7,'曲芳苑救命',10,true);f.savedByLan=true;text+='苏含烟把湿透的披帛拧成一团，始终没提起你们从前的嫌隙。'
   }
   if(stage===1&&a.evidence>=2){
     witness(a.actor)
     text+='几份证词合到一处，指向了'+personName(s,a.actor)+'。'
   }
   if(stage===1&&a.mistakes>=2&&a.lethal){a.stage=3;text+='医官连夜守在门外。病势转危，本周可在「自处」里看病。若仍未脱险，下周交班接受救治一定能活下来，无需银两。'}
   else a.stage++
   a.due=w+1
 }else{
   if(stage===3){
     if(id==='save'){
       passTime(2);const lost=-meritGain(s,-12);f.savedLife=true
       text='你交出值簿。医官留守了两个时段，你终于脱离险境。'+(lost?'晋位值暂减'+lost+'点。':'')
     }else if(check(true)){
       text='你拼着病体等到了证人。堂外传来第一声鼓响时，医官终于将你救了回来。';solved=true
     }else{
       death=(person(s,1)?.affection??0)>=90&&p.favor>=40?60:57
       chronicle.decision=death;c.deathCase=a.story
       text=d.kind==='water'?'落水后的旧伤急转直下。天快亮时，岸边救过你的人又赶了回来，终究还是晚了一步。':'你拒绝了最后一次救治。窗外点起灯火，守夜的人却再没有听见你应声。'
     }
   }else{
     solved=id==='mercy'||id==='verify'&&(a.evidence>=2||check())
     if(solved){
       witness(a.actor)
       text=personName(s,a.actor)+'的名字终于出现在结案簿上。'+d.truth+a.reason
       if(id==='mercy'){
        meet(s,a.actor,'对质后留情',10,true);socialPressure(s,a.actor,-20,-1)
        text+='你让对方把话说完，留下了日后再见的余地。'
       }else{
        achievement(s,!['clan','trade','debt'].includes(d.kind))
        if(d.kind==='clan')c.reputation=clamp((c.reputation??0)+10)
        c.secrets=(c.secrets??0)+1
        const n=person(s,a.actor)
        if(n)adjustRelation(s,n,'affection',-12)
        text+='典正司记录了你的功劳。'
        if(['power','frame','trade','clan','borrow'].includes(d.kind))notice='「'+d.title+'」已经审结，相关文书重新核准。'
       }
       if(d.kind==='betray'&&((a.tie??0)>=40||trusted(s,a.actor))){f.trustedBetrayal=true;c.betrayer=a.actor}
     }else if(id==='guard'&&a.evidence){
       text='证据另存了一份。与此事无关的人得以脱身，你也保住了手中的差事。'
       p.suspicion=clamp(p.suspicion-4)
     }else{
       if(['betray','smile','borrow','debt'].includes(d.kind))witness(a.actor)
       text=(a.revealed?personName(s,a.actor)+'在最后一页按了印。'+d.truth:'案卷没有查清。')+loss(s,a,d,id==='risk'||a.mistakes>=1)
     }
   }
   if(d.kind==='trade'&&solved)f.tradeCleared=true
   if(d.kind==='clan'&&solved)c.familyFeats=(c.familyFeats??0)+1
   if(!death){f.survivedStorm=true;c.survived=(c.survived??0)+1}
   next.history.push({story:a.story,actor:a.actor,start:a.start,end:w,result:text,solved,danger:a.lethal,critical:stage===3,death:death||undefined})
   s.storms={...next,active:undefined,until:w+2}
 }
 chronicle.history.push({week:w,title:ev.title,choice:choice.label,result:text,people:[a.revealed?a.actor:0,a.helped??0,d.title==='那日水寒'?7:0].filter(x=>x&&known(s,x))})
 return {text,rolls,notice}
}

