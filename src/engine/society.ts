import type { GameState, NpcState } from '../types'
import {motives,settledMotives} from './data/motives'
import {clamp} from './data/balance'
import {Rng,turnSeed} from './rng'
import {known,meet,person,personName,slots,week} from './chronicle'
import {advanceConsort,demoteConsort} from './promotion'
import {adjustRelation} from './progress'

// 角色用人物志编号标识。尚未相遇的人可以在幕后活动，不能因此解锁列传。
const groups=[
 [1,2,3,4,5,6,7,8,9,10,17,18,19,21,23,48,51],
 [11,13,14,30,31,32],[1,8,24,25,26,27,28,29,32,44,46],
 [22,33,34,35,36,37,38,41,46],[17,19,21,23,28,29,39,40,41,42,43,45,47,51]
]
const actors=[...new Set(groups.flat())]
const affairs=['核准宫人归期','清点借出去的族产','复勘青崖堤岸','保住两港互市','给河村筹过冬的钱']
const jobs=[
 ['值房宫女','听雨宫','替同乡补一张归期帖','她入宫时只带来一本旧历书，每替人争回一天假，便在纸上画个圈。'],
 ['跑腿内侍','司仪署','找回师傅旧年受罚的回执','幼时跟着师傅学认章印。如今经手的帖子，哪一封何时交到谁手里，他都记得。'],
 ['随行女史','兰台宫','核准被涂改的名册','做抄手第三年才分到一张自己的书案，案下还留着前任压坏的笔毫。'],
 ['商号伙计','镜京','把拖欠的工钱交到家人手里','掌柜教他识数，没教他如何开口讨薪。这个月他替七户人家写了联名状。'],
 ['娘家亲随','家宅','弄清族产抵押的旧债','在后院管过十年账房的钥匙。家里要卖老宅时，先来找她问那两张地契。'],
 ['医馆学徒','尚药院','替穷苦病患争取免诊名额','从河村来应考的学徒，母亲曾因付不起诊钱走了半日山路。'],
 ['绣房宫女','听雨宫','为伤了眼睛的师姐调一份轻省的差事','替师姐收尾已经三个月了。她不敢说师姐的眼睛坏了，担心师姐连最后半年的月钱也领不到。'],
 ['库房内侍','司仪署','查清一箱无人认领的旧衣','从小在织坊长大，认得几家老字号的针脚。照管仓库以后，发现母亲的手艺也在宫里的旧衣上。'],
 ['典籍女史','兰台宫','把被删掉的三个名字补回旧册','跟在抄书先生身边学会了查卷。她知道当年的三名证人中，还有一个人住在京城南边。'],
 ['驿站信差','镜京','替一条停运的水路争回邮船','自幼在船上帮父亲点数包裹。水路停运后，每月徒步替河村送信，入冬前鞋底已磨穿两双。'],
 ['家中管事','家宅','保下借住在祖宅的几户人家','当年借住过后院柴房，如今轮到她管钥匙。族中清查房契，她在空白处记下了每户的人口。'],
 ['采药人','尚药院','找回被人顶替的行医考名','跋涉半个月赶到京城，却在榜上看见另一个人拿了自己的考号。她把沿途每一张路引都带了来。']
] as const
const names=['何双燕','陶有安','尤静宜','徐茂','冯秋娘','方素','叶绒','夏延春','闻雁','高顺成','尤金枝','连雨时']
const resolutions=[
 '同乡终于带着归期帖回了家。那本旧历上，今天又多了一个圈。','旧回执查到了，师傅当年的罚银原来已经交清。','两份名册对上了。被划去的人领到了上个月的月钱。',
 '七份欠薪逐笔发清。最后一个来领钱的人不识字，按了两回手印才放心。','抵给外人的那块地终于赎了回来。','医馆肯留出两个免诊的名额，门外第一次有人敢不带钱来问诊。',
 '师姐改去照管线轴，绣架边的空位留给了新进的孩子。','顺着衣襟上那一针旧线找到了原主，衣箱也有了去处。','当年的三名证人重新有了名字，旧册上多出一页附纸。',
 '第一班邮船靠岸时，桅杆上挂满了村民系的红布条。','院墙外贴出了新约，借住的人家有了三年安稳日子。','尚药院验过路引，准许她在春天重试。'
]
export const traits=['重诺','谨慎','好胜','念旧','直率','善察言色'] as const
export type Mind={goal:string;pressure:number;influence:number;debts:number;memory:string[];ties:Record<number,number>;knows:string[];last:number}
export type Act='help'|'combine'|'investigate'|'compete'|'scheme'|'rank'|'petition'|'warn'|'betray'
export type Option={act:Act;target:number}
export type Agenda={actor:number;slot:number;topic:number;options:Option[];pick:number;done?:boolean}
type Report={week:number;actor:number;target:number;text:string;public:boolean}
export type Society={week:number;planned?:number;mode?:'AI'|'本地';plans:Agenda[];minds:Record<number,Mind>;reports:Report[];count:number;independent:number;independentTotal?:number;acted:number;newcomer?:number}
export function freshSociety():Society{return {week:0,plans:[],minds:{},reports:[],count:0,independent:0,acted:0}}
const isActive=(s:GameState,r:number)=>{
 const n=person(s,r)
 return !n?!slots[r]&&actors.includes(r):n.alive&&n.present
}
export function activeRoles(s:GameState){
 return [...actors.filter(r=>isActive(s,r)),...s.npcs.filter(n=>n.dynamic&&n.alive&&n.present).map(n=>Number(n.id.slice(6)))]
}
function getGoal(s:GameState,r:number){
 const f=s.player.flags
 if(f['helped_'+r])return '回报帮过自己的人'
 if(r>=101)return jobs[r-101]?.[2]??'安顿差事'
 if(f['request_'+r]&&settledMotives[r])return settledMotives[r]
 if(r===17&&f.empress_seat_open)return '护送已经领回归期帖的人出宫'
 if(r===11&&f.clanLost)return f.branchStarted?'替新立的门户整理旧契':'保住家人最后一处住处'
 return motives[r]??'照应身边人'
}
function seedMind(s:GameState,r:number):Mind{
 const rng=new Rng(turnSeed(s.meta.seed,r,'heart')),p=person(s,r)
 return {goal:getGoal(s,r),pressure:rng.int(12,44),influence:p?.power||rng.int(15,50),debts:0,memory:[],ties:r===4?{7:38}:r===7?{4:38}:{},knows:[],last:0}
}
function createCompanion(s:GameState,b:Society){
 delete b.newcomer
 if(b.count>=jobs.length||b.week<2||(b.week-2)%7!==0)return
 const active=s.npcs.filter(n=>n.dynamic&&n.alive&&n.present)
 if(active.length>=6){
  const leaving=active.filter(n=>n.id!=='guest-'+s.storms?.active?.actor).sort((a,b)=>Number(a.met)-Number(b.met)||a.trust-b.trust)[0]
  if(!leaving)return
  leaving.present=false
  if(leaving.met)b.reports.push({week:b.week,actor:Number(leaving.id.slice(6)),target:0,public:false,text:leaving.name+'的差事到期，暂时离开了。'})
 }
 const i=b.count++,r=101+i,[title,place,goal,history]=jobs[i]
 const rng=new Rng(turnSeed(s.meta.seed,i,'extra'))
 const taken=new Set([s.player.name,...s.npcs.map(n=>n.name)])
 const name=[names[i],...'程薛温宁文唐花荀谢余虞董乐梁楚'.split('').map(c=>c+names[i].slice(1))].find(x=>!taken.has(x))!
 const n:NpcState={id:'guest-'+r,dynamic:true,role:'outside',name,title,age:rng.int(19,37),met:false,alive:true,present:true,romance:false,
  trust:0,affection:3,power:rng.int(6,24),favor:0,tags:[place,rng.pick(traits)],description:history,
  profile:{likes:[],dislikes:[],secret:'',timeline:[history],relation:goal}}
 s.npcs.push(n);b.newcomer=r
}
function circles(r:number){
 if(r<101)return groups.flatMap((g,i)=>g.includes(r)?[i]:[])
 return [[0],[0],[2,0],[3],[1],[0,4]][(r-101)%6]
}
export function prepareWeek(s:GameState){
 const now=week(s)
 if(s.society?.week===now||s.world.elapsed>=630)return
 const prev=s.society??freshSociety()
 const b:Society=s.society={...prev,week:now,minds:{...prev.minds},reports:prev.reports.slice(-60),plans:[],mode:'本地',independent:0}
 createCompanion(s,b)
 const pool=activeRoles(s)
 const rng=new Rng(turnSeed(s.meta.seed,now,'people'))
 for(const r of pool)b.minds[r]??=seedMind(s,r)
 const shuffled=rng.shuffle(pool)
 // 优先近期承诺、恩怨和在场人物，长期没轮到的角色会重新排到前面。
 const priority=(r:number)=>now-b.minds[r].last+(known(s,r)?3:0)+(b.minds[r].pressure>=65?3:0)
 const close=shuffled.filter(r=>known(s,r)).sort((a,b)=>priority(b)-priority(a))
 const focus=[...new Set([...(b.newcomer?[b.newcomer]:[]),...close.slice(0,2),...shuffled.sort((a,b)=>priority(b)-priority(a))])].slice(0,6)
 for(const [i,r] of focus.entries()){
   const n=person(s,r),mind=b.minds[r],topic=rng.pick(circles(r))
   const candidates=pool.filter(x=>x!==r&&circles(x).includes(topic))
   if(!candidates.length)continue
   const ally=rng.shuffle(candidates).sort((a,b)=>(mind.ties[b]??0)-(mind.ties[a]??0))[0]
   const other=rng.pick(candidates)
   const options:Option[]=[{act:'combine',target:other},{act:'investigate',target:other},{act:'help',target:ally}]
   if(n?.role==='consort')options.push({act:'rank',target:r},{act:'compete',target:r})
   else options.push({act:'petition',target:other})
   if((mind.ties[other]??0)<-5||mind.pressure>=50)options.push({act:'scheme',target:other})
   // 最后两人留给独立事务。与玩家来往的熟人可以回应既有约定。
   if(i<focus.length-2&&n?.met&&!s.player.flags['severed_'+n.id]){
    if(n.trust>=25||n.affection>=35)options.push({act:'warn',target:0})
    if(n.trust>=40&&mind.pressure>=55&&mind.debts>0)options.push({act:'betray',target:0})
    if(n.affection<0||s.player.suspicion>=30)options.push({act:'investigate',target:0})
   }
   const pick=rng.weighted(options.map(({act,target},j)=>({item:j,weight:
     act==='rank'?5:act==='compete'?3:act==='warn'?(n?.tags.includes('重诺')||s.player.flags['helped_'+r]?6:2):
     act==='betray'?(n?.tags.includes('好胜')?5:3):act==='help'&&mind.debts?4:
     act==='investigate'&&target===0?2:act==='scheme'&&mind.pressure>70?4:1})))??0
   b.plans.push({actor:r,slot:1+Math.floor(i*4/focus.length),topic,options,pick})
 }
}
export const activityWords:Record<Act,string>={combine:'联手办事',investigate:'查访',help:'伸手相助',rank:'争取晋封',compete:'争取御前差事',scheme:'排挤对手',petition:'递交联名书',warn:'提醒玩家',betray:'在压力下转向他人'}
function write(s:GameState){
 const old=s.society!
 return s.society={...old,minds:{...old.minds},plans:[...old.plans],reports:[...old.reports]}
}
function change(b:Society,r:number){
 const old=b.minds[r]
 return b.minds[r]={...old,ties:{...old.ties},knows:[...old.knows],memory:[...old.memory]}
}
export function rememberRequest(s:GameState,r:number,text:string){
 if(!s.society?.minds[r])return
 const m=change(write(s),r)
 m.goal=getGoal(s,r)
 m.memory=[...m.memory,'已答复请托。'+text].slice(-4)
}
export function socialPressure(s:GameState,r:number,amount:number,debt=0){
 if(!s.society?.minds[r])return
 const b=write(s),a=change(b,r)
 a.pressure=clamp(a.pressure+amount);a.debts=clamp(a.debts+debt,0,9)
}
export function societyPulse(s:GameState,slot:number){
 prepareWeek(s)
 if(!s.society?.plans.some(x=>!x.done&&x.slot<=slot))return []
 const b=write(s),visible:string[]=[]
 for(const [i,plan] of b.plans.entries()){
   if(plan.done||plan.slot>slot)continue
   b.plans[i]={...plan,done:true}
   const r=plan.actor,n=person(s,r)
   if(!isActive(s,r))continue
   const {act,target:t}=plan.options[plan.pick]
   if(t&&!isActive(s,t))continue
   if(!t&&(!n?.met||s.player.flags['severed_'+n.id]))continue
   const m=change(b,r),other=t&&t!==r?change(b,t):undefined
   const who=personName(s,r),to=t?personName(s,t):'你'
   const work=(b.week+r)%3===0?affairs[plan.topic]:getGoal(s,r)
   const rng=new Rng(turnSeed(s.meta.seed,b.week,'person-'+r))
   const success=rng.chance(.5+m.influence/250-m.pressure/400)
   const knownBoth=known(s,r)&&(!t||known(s,t))
   m.last=b.week;b.acted++
   if(t){b.independent++;b.independentTotal=(b.independentTotal??0)+1}
   let info='',announced=false,show=false
   const link=(d:number)=>{
     if(!other)return
     m.ties[t]=clamp((m.ties[t]??0)+d,-100)
     other.ties[r]=clamp((other.ties[r]??0)+d,-100)
   }
   if(act==='rank'&&n){
    n.merit=(n.merit??0)+rng.int(9,20)
    const changed=advanceConsort(s,n)
    info=changed?who+'获准晋位，改称'+n.title+'。':who+'递了新一季的差事簿，等司仪署核功。'
    announced=changed;show=changed
   }else if(act==='compete'&&n){
    n.favor=clamp(n.favor+(success?6:-4));n.power=clamp(n.power+(success?2:-1))
    info=who+(success?'领到御前差事。':'请领御前差事，未能如愿。')
   }else if(act==='warn'&&n){
    s.player.flags.alert_until=s.world.elapsed+8
    info=who+'特意提醒你，这几日要把自己经手的凭单收好。'
    adjustRelation(s,n,'trust',1);show=true;m.debts=clamp(m.debts-1)
   }else if(act==='betray'&&n){
    // 只建立可以倒戈的动机，真正的损失要等玩家回应后才结算。
    m.knows=[...new Set([...m.knows,'被迫改口'])];m.pressure=clamp(m.pressure+10)
    info=who+'把原本约好的见面推迟了，没有提缘由。';show=true
   }else if(act==='investigate'){
    m.knows=[...new Set([...m.knows,t?'账目'+t:'公开出入记录'])].slice(-6)
    link(-3);info=t?who+'正向'+to+'核对旧年的公账。':who+'调阅了你近日的公开出入记录。'
    if(!t&&s.player.suspicion>=60)show=true
   }else if(act==='scheme'&&other){
    link(-12);other.pressure=clamp(other.pressure+12)
    const target=person(s,t)
    if(success&&target)target.power=clamp(target.power-4)
    if(success&&target?.role==='consort'&&target.power<=18&&demoteConsort(s,target)){
     info=to+'的账目被驳回，降为'+target.title+'。';announced=show=true
    }else info=who+'与'+to+'为一张领单起了争执。'
   }else if(act==='help'&&other){
    link(9);other.debts=clamp(other.debts+1,0,9);other.pressure=clamp(other.pressure-8)
    m.debts=clamp(m.debts-1);info=who+'替'+to+'补上了迟迟未交的凭据。'
   }else if(other){
    link(success?5:-2)
    const verb=act==='petition'?'联名请求':'约定一起'
    const wish=work==='回报帮过自己的人'?'接替近来缺人的差事':work
    info=who+'和'+to+verb+wish+'。'+(success?'已获准办理。':'这回没有得到答复。')
    announced=act==='petition'&&success;show=announced
    if(announced&&s.chronicle){
     const side=(['朝廷','母族','朝廷','澜海','民间'] as const)[plan.topic]
     s.chronicle.power[side]++
    }
   }
   m.pressure=clamp(m.pressure+(success?-4:8))
   m.influence=clamp(m.influence+(success?3:-1))
   if(n?.role==='consort')m.influence=Math.round((m.influence+n.power)/2)
   m.goal=m.knows.includes('被迫改口')?'保住自己的差事，设法从旧案中脱身':
    m.pressure>=65?'缓解眼前的压力，找能作保的人':m.debts?'还清欠下的人情，再办自己的事':
    s.player.flags['helped_'+r]?'回报帮过自己的人':getGoal(s,r)
   if(n&&n.role!=='consort')n.power=clamp(n.power+(success?1:-1))
   m.memory=[...m.memory,info].slice(-4)
   if(other)other.memory=[...other.memory,info].slice(-4)
   if(knownBoth&&info&&(show||rng.chance(.35))){
     b.reports.push({week:b.week,actor:r,target:t,text:info,public:announced})
     if(show)visible.push(info)
   }
 }
 return visible.slice(0,2)
}
export function witnessed(s:GameState,r?:number){
 return (s.society?.reports??[]).filter(x=>(r===undefined||x.actor===r||x.target===r)&&known(s,x.actor)&&(!x.target||known(s,x.target))).slice(-3).map(x=>'第'+x.week+'周 · '+x.text)
}
export function visitorRequest(s:GameState,r:number){
 const n=person(s,r)
 if(!n?.dynamic||!n.present||!n.met||s.player.flags['helped_'+r]||!resolutions[r-101])return
 return {label:'帮忙'+n.profile!.relation,resolve(){
   s.player.flags['helped_'+r]=true
   socialPressure(s,r,-15)
   const c=s.chronicle,entry=c?.contacts[r]
   if(c&&entry)c.contacts[r]={...entry,standing:'办妥了初见时的请托'}
   const text=resolutions[r-101]
   if(s.society?.minds[r]){
     const m=change(s.society,r)
     m.goal='回报帮过自己的人'
     m.memory=[...m.memory,'玩家曾帮忙。'+text].slice(-4)
   }
   return text
 }}
}
export function visitorChoices(s:GameState){
 return s.npcs.filter(n=>n.dynamic&&!n.met&&n.alive&&n.present).map(n=>{
   const r=Number(n.id.slice(6))
   return {id:'host_'+r,label:'接见'+n.tags[0]+'的'+n.title,hint:'听听来意，见面后记入人物志',people:[r],act:()=>{
     meet(s,r,'登门相识',8)
     return n.name+'进门时攥着一张软塌塌的纸。'+n.description+'这回过来，是想'+n.profile!.relation+'。'
   }}
 })
}
