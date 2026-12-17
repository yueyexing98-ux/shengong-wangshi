import type {GameState,PendingEvent,Child,SixStats} from '../types'
import {pathIndex,pathChoices,registerAction} from './journey'
import {visitorChoices,visitorRequest,socialPressure,rememberRequest} from './society'
import {officeChoices} from './office'
import {advanceConsort,lowerRank} from './promotion'
import {achievement,adjustRelation,appliedStudy,changeFavor,contactGain,grow,meritGain,progressHint,shopDue,shopRules,studyBlock} from './progress'
import {courtNames} from './data/ranks'
import {clamp,RANK_LEVEL} from './data/balance'
import {known,meet,person,personName,slots,week,freshChronicle} from './chronicle'
import {followups} from './followups'
import {requests} from './data/requests'
import cast from './data/cast.json'

export const bond=(s:GameState,k:Child)=>s.counters['bond_'+k.id]??50
export const trust=(s:GameState,r:number)=>{
 const n=person(s,r)
 return n?.alive&&n.met?n.trust:0
}
export const roleOf=(id:string)=>Number(Object.keys(slots).find(r=>slots[+r]===id)??id.replace('guest-',''))
export const studyNames={intelligence:'智商',empathy:'情商',finance:'财商',politics:'权谋',craft:'技艺',martial:'武艺'}
const courses={intelligence:'校读案卷',empathy:'研习礼仪',finance:'盘点账册',politics:'旁听议事',craft:'临摹琴谱',martial:'练习骑术'}
const works={intelligence:'重绘青崖河图',empathy:'调和两岸乡约',finance:'订立通兑章程',politics:'起草轮值新制',craft:'编定雅乐谱',martial:'办成北境马场'}
export function markProgress(s:GameState,old:GameState){
 const c=s.counters,em=person(s,1)!,a=person(old,1)!
 c.peak=Math.max(c.peak??0,a.affection,em.affection)
 c.high=Math.max(c.high??0,RANK_LEVEL[old.player.rank],RANK_LEVEL[s.player.rank])
 if(s.world.elapsed>old.world.elapsed){
   if(week(old)<=30&&a.affection<25)c.coldStart=(c.coldStart??0)+1
   c.unloved=em.affection<20?(c.unloved??0)+1:0
 }
 if(s.player.flags.secret_affair)s.player.flags.everAffair=true
}
interface Choice {id:string;label:string;hint:string; act?:()=>string;people?:number[];next?:string;disabledReason?:string}
function choices(s:GameState,key:string){
 const p=s.player, a=p.stats6, c=s.counters, f=p.flags
 const rows:Choice[]=[]
 const add=(id:string,label:string,hint:string,act:()=>string,people:number[]=[],disabledReason?:string)=>rows.push({id,label,hint,act,people,disabledReason})
 const bump=(id:string)=>c[id]=(c[id]??0)+1
 let title='处理事务',description='先选一类，再挑一件事办。'
 if(key.startsWith('visit_')){
   const id=key.slice(6),r=roleOf(id),n=person(s,r)!,who=n.name
   title=who+' · '+(n.role==='outside'?'尺素往还':'灯下一叙')
   description=(cast[r]?.line??n.description)+'\n'+(s.chronicle?.contacts[r]?.standing??n.title)+'　好感 '+n.affection+'　信任 '+n.trust
   const change=(aff:number,t:number,text:string,important=false)=>{
     if(r===1){c.daysWithoutFavor=0;c.royalWeek=week(s);changeFavor(s,aff>0?3:-5)}
     adjustRelation(s,n,'affection',aff,important)
     meet(s,r,'',t,important)
     c['visit_'+id]=week(s)
     return text+'　'+who+'好感 '+n.affection+'，信任 '+n.trust+'。'
   }
   if(r===6&&!f.apricotHelp)add('apricot','分一包糖，记下她的好意','乔杏儿替你担过一回小过，今日来问你还好不好',()=>{
      f.apricotHelp=true
      return change(8,8,'那日落下的差事，乔杏儿说是自己忘了交代。你认领回去的时候，她只给你留了半包糖，说挨了训吃点甜的。',true)
   },[6])
   const side=visitorRequest(s,r)
   if(side)add('promise',side.label,'回应初见时的请托，减轻对方的压力',()=>{
     bump('help_'+r)
     return change(10,15,side.resolve(),true)
   },[r])
   const ask=requests[r]
   if(ask&&!f['request_'+r]){
     const [name,scene,answer,answerText]=ask
     title=who+' · '+name
     description=scene+'\n'+description
     add('request',answer,'照此答复这份请托',()=>{
       f['request_'+r]=true
       rememberRequest(s,r,answerText)
       bump('help_'+r)
       return change(12,15,answerText,true)
     },[r])
   }
   add('warm','记下对方的心事','只叙家常，不谈公事',()=>change(contactGain(n.affection),n.trust<40?2:1,who+'起先只谈了些家常。听你提起上回那件小事，才肯把余下的话说完。'),[r])
   add('work','替对方办妥一件事','办妥请托，增进信任',()=>{
      bump('help_'+r)
      return change(n.affection<40?2:1,contactGain(n.trust),who+'收到回执，托人带来一句话。往后再有这样的事，交给你便放心了。')
   },[r])
   if(r===1)add('please','借旧事讨个赏','好感增加，信任降低',()=>{
     f.soughtReward=true
     return change(8,-10,'陛下答应得痛快。内侍进来记赏时，他把原本摊在案上的私笺折起，再没打开。')
   },[1])
   if(n.trust>=40)add('ask','请对方替你作保','欠下一份人情',()=>{
     bump('aid_'+r);bump('askedForAid');socialPressure(s,r,12,1)
     return change(4,2,who+'在文书末尾署了名。从这一刻起，这件事便有两个人担着了。')
   },[r])
   if(n.role==='consort'&&n.trust>=40&&!f['promote_'+r])add('raise','联名举荐','为她积累资历，须有空缺才能晋位',()=>{
     f['promote_'+r]=true;bump('allies')
     n.power=clamp(n.power+8);n.merit=(n.merit??0)+24
     const advanced=advanceConsort(s,n)
     return change(8,8,who+(advanced?'获准晋位，改称'+n.title+'。':'的举荐已记在册，仍须等资历和空缺。')+'再议宫务时，她头一个问起你的意思。',true)
   },[r])
   if(n.romance&&n.affection>=55&&n.trust>=45&&!f['vow_'+r])add('vow','交还信物，私定终身','彼此许诺，也会添几分风险',()=>{
     f.secret_affair=id;f['vow_'+r]=true;f.secret_heat=Number(f.secret_heat??0)+12
     return change(8,8,who+'把信物分作两半，拣了小的一半自己收好，答应等你。')
   },[r])
   if(n.trust>=30&&!f['betray_'+r])add('betray','转交对方的私函','能多知一件秘事，却会大伤交情',()=>{
     f['betray_'+r]=true;bump('betrayed');bump('secrets');socialPressure(s,r,28)
     return change(-55,-90,who+'认出了那封私函。写给你一个人看的几句话，如今摊在了旁人面前。')
   },[r])
   add('break','退回拜帖','划清界限',()=>{
     if(n.affection>=60)bump('loss')
     f['break_'+r]=true
     return change(-40,-40,who+'收回了拜帖。这回连一句客套的问候也省了。')
   },[r])
 }else if(key==='study'){
   title='学习技能';description='每周最多学两门，每门一次，每次 2 经验。实践每项每周 1 经验，合计每周最多 6 经验。14 点后须有实际经历，20 点可完成代表作。'
   for(const k of Object.keys(courses) as (keyof SixStats)[]){
     if(a[k]<20)add(k,courses[k],studyNames[k]+' '+a[k]+' / 20 · '+progressHint(p,k),()=>{
       const old=a[k];grow(s,k,'lesson')
       return courses[k]+'，'+studyNames[k]+(old===a[k]?'积累了两点经验':'升至'+a[k])+'。'+progressHint(p,k)
     },[],studyBlock(s,k))
     else if(!f['work_'+k])add('work_'+k,works[k],'请宫外同行评议',()=>{
       f['work_'+k]=true;bump('master')
       return works[k]+'。各处来人把这番做法细细记下，带回去试行。'
     })
   }
   const specialties=[
    ['medicine','随诊尚药院','学习医术',10,'带你逐个问诊。回到值房，又把头一位病人说过的话问了你一遍。'],
    ['music','拜师听潮阁','专攻琴艺',21,'按住琴弦，让你把方才急着带过的半句，放慢了重弹。'],
    ['language','与通译对读','修习澜语',36,'摊开两张船票。你用澜语连问两遍，总算问清了哪天开船。'],
    ['poem','作春日诗','诗会唱和',5,'拈出一个韵脚。你把末句改了三回，读到新添的那个字，她轻轻点了点头。'],
    ['paint','临河作画','画出堤下故居',28,'隔河指给你看。照他记得的位置，你在老柳树旁添了半间瓦屋。'],
    ['chess','请教残局','与陛下对弈',1,'拈起一枚白子，问你还想不想再试。到第三局，你终于找到了那条活路。']
   ] as const
   for(const [id,label,hint,r,lesson] of specialties)if(!f[id])add(id,label,hint,()=>{
      f[id]=true;meet(s,r,'',8)
      return personName(s,r)+lesson
   },[r])
 }else if(key==='affairs'){
   const groups=[['court','内廷理事','理事、迁居、请旨与册立'],['home','家门与商路','家声 '+(c.reputation??0)+'　产业 '+(c.shops??0)+' 处'],['public','济世行善','医馆、渡口、山寺与乡学'],['risk','风波与取舍','失约、旧案与困厄，后果难挽回']]
   groups.unshift(['paths','未竟之事','查看正在经手的事，回复来信，延续自己的选择'])
   const more=followups(s)
   if(visitorChoices(s).length)groups.unshift(['visitors','接见来客','有新的宫人或亲随递来名帖'])
   if(more.length)groups.unshift(['followups','后续事件',more[0].label+(more.length>1?' 等 '+more.length+' 件':'')])
   if(p.children.length)groups.unshift(['kids','膝下儿女','陪孩子读书或立规矩，亲近各自计算'])
   groups.forEach(([id,label,hint])=>rows.push({id,label,hint,next:id}))
 }else if(key==='paths'){
   title='未竟之事';description='先挑一件想做的事。经手越久，越有机会收到后续来信。改走别的路时，以前的经历也会保留。'
   rows.push(...pathIndex(s))
 }else if(key.startsWith('path_')){
   const page=pathChoices(s,Number(key.slice(5)));title=page.title;description=page.description;rows.push(...page.rows)
 }else if(key==='visitors'){
   title='接见来客';description='先听来意，熟悉后可私下联系。';rows.push(...visitorChoices(s))
 }else if(key==='followups'){
   title='后续事件';description='先前办过的事有了下文。挑一件接着办，或等有空再来。'
   rows.push(...followups(s))
 }else if(key==='kids'){
   title='膝下儿女';description='每个孩子都记得你花在自己身上的工夫。'
   for(const k of p.children){
     const set=(v:number)=>c['bond_'+k.id]=clamp(bond(s,k)+v)
     const r=k.gender==='皇子'?15:16
     add('care_'+k.id,'陪'+k.name+'读书',k.gender+' · 亲近 '+bond(s,k)+' · 每周一次',()=>{
       c['lastCare_'+k.id]=week(s);bump('care_'+k.id);return '同一首童谣念到第三遍，孩子靠在你膝上睡着了。亲近 '+set(8)+'。'
     },[r],c['lastCare_'+k.id]===week(s)?'本周已陪伴':undefined)
     add('rule_'+k.id,'替'+k.name+'定下规矩','舍弃玩耍，严加管教',()=>{
       bump('rule_'+k.id);bump('control');return '你把纸鸢收进箱底，约好念完功课再拿出来。亲近 '+set(-15)+'。'
     },[r])
   }
 }else if(key==='court'){
   title='内廷理事'
   const office=officeChoices(s)
   rows.push(...office.rows);description=office.description
   if(!known(s,20))add('portrait','辨认旧画像','查阅题记，了解画中故人',()=>{
     meet(s,20,'辨认旧迹',15)
     return '你从画后的题记认出'+personName(s,20)+'。'+cast[20].line
   },[20])
   add('news','访查密闻','已查得 '+(c.secrets??0)+' 条线索',()=>{
     bump('secrets');return '两份当值簿上，同一夜的签押对不上。你把页码抄了下来。'
   })
   add('quiet','辞去差事，避开纷争','交还宫务，嫌疑减 20',()=>{
     if(p.rank==='huanghou')f.cededSeal=true
     f.authority=false;p.suspicion=clamp(p.suspicion-20);if(c.lastQuiet!==week(s))bump('quiet');c.lastQuiet=week(s)
     return '你推掉了手头的差事，案上只剩几封自己的家书。'
   })
 }else if(key==='home'){
   if(f.clanLost&&!f.branchStarted)add('branch','分家立契，另起门户','永久放弃旧族的推举，重建家业',()=>{
     f.branchStarted=true;f.disgrace=false;c.reputation=Math.max(12,c.reputation??0);meet(s,31,'分家重立',12,true)
     return '程玉书拿出一份干净的契纸，另列了新户。旧族的权势不再与你有关，从今往后，账本上的第一笔由你自己写。'
   },[31])
   title='家门与商路';description='家声 '+(c.reputation??0)+'　现银 '+p.silver+' 两　已为家中解围 '+(c.familyCases??0)+' 回。'
   if(p.creation?.originId!=='foreign40'&&!known(s,12))add('oldLetter','整理父亲的旧信','从家书了解父亲的往事',()=>{
     meet(s,12,'辨认旧迹',15)
     return '你认出父亲'+personName(s,12)+'的落款。信上写着：'+cast[12].line
   },[12])
   add('family','替家里解围','每周一次 · 家声 +4 · 每六件记一次家门功劳',()=>{
     c.lastFamily=week(s);c.reputation=clamp((c.reputation??0)+4);bump('familyCases');meet(s,11,'',6)
     if(c.familyCases%6===0){bump('familyFeats');c.reputation=clamp(c.reputation+6)}
     return '家中来报，你托办的'+['清偿旧欠','找回原契','调停分产'][(c.familyCases-1)%3]+'一事已有着落。家声升至'+c.reputation+'。'
   },[11],f.clanLost&&!f.branchStarted?'家业已败，须先分家立契':c.lastFamily===week(s)?'本周已替家里解围':undefined)
   const shop=shopRules[c.shops??0]
   if(shop)add('shop','合办'+shop.name,'出资 '+shop.price+' 两 · 财商 '+shop.min+' · 次周起每周分红为财商 × 8',()=>{
     c['openedShop'+(c.shops??0)]=c.lastShop=week(s);p.silver-=shop.price
     bump('shops');meet(s,22,'',8)
     return '新号挂上招牌，罗金台送来第一张开张的账单。出资'+shop.price+'两，名下已有'+c.shops+'处生意。'
   },[22],c.lastShop===week(s)?'本周已开新号':c.shopClosedUntil>=week(s)?'停业清查中':a.finance<shop.min?'财商不足':p.silver<shop.price?'银两不足':undefined)
   if(c.shops){
     const income=shopDue(s)
     add('income','结算商号红利','可领 '+income+' 两 · 最多累计四周，停业周不分红',()=>{
       c.lastPayout=week(s)
       p.silver=Math.min(999999,p.silver+income);bump('profits')
       return '账房先兑清散票，再照股分利。你领到'+income+'两。'
     },[22],income<=0?'尚无可领红利':undefined)
     if(!f.guarantee)add('guarantee','为海贸作保','若到期兑不出银子，须由你担责',()=>{
       f.guarantee=true;meet(s,37);return '骆青帆把保单递了回来。兑付人那一栏下，添了你的名字。'
     },[37])
   }
   if(c.shops||f.language||known(s,38))add('voyage','与船主筹办联航','已合办 '+(c.voyages??0)+' 航次',()=>{
     meet(s,38,'',10);bump('voyages')
     return '你与孟潮生合办的第'+c.voyages+'趟船靠了岸。船上没入户籍的两岸人家，也都平安上了岸。'
   },[38])
 }else if(key==='public'){
   title='济世行善'
   const service=[
     ['charity','在山寺施粥','你在山门外分完最后半锅粥。午后，你在师太留的静室里歇了半日。',43],
     ['rescues','赴渡口救济落水者','你在渡口接到一名落水的人，等到家人来认，才送人回去。',42],
     ['marks','走访河村，核查水记','你沿河挨户核过刻痕，在门板拓片上补了一道水记。',42],
     ['pupils','在乡塾带学生','你一道考过学生的功课。散学时，又有一位女学生得以出师。',40],
     ['voices','征得同意，留存口述','你核过这页口述，逐句读回，得了首肯才收入匣中。',[17,5,26][(c.voices??0)%3]],
   ] as const
   for(const [id,label,line,r] of service)add(id,label,'已办 '+(c[id]??0)+' 回',()=>{
     bump(id);meet(s,r,'',6);p.morality.good=clamp(p.morality.good+1)
     if(c.lastPublic!==week(s)){c.lastPublic=week(s);if(bump('publicService')%4===0)achievement(s,false)}
     return personName(s,r)+'和'+line
   },[r])
   if(f.medicine||p.creation?.skillId.startsWith('kitchen'))add('patients','随医女义诊','已照料 '+(c.patients??0)+' 人',()=>{
     bump('patients');meet(s,23,'',12)
     return '陶小满把第'+c.patients+'位病人复诊时说的几句话，补在上回的脉案旁。'
   },[23])
 }else if(key==='risk'){
   title='风波与取舍';description='这里的选择可能让你失去权柄、背上旧债，甚至提前迎来结局。请想好再定。'
   add('regret','为眼下的安稳，违背旧诺','已负约 '+(c.regrets??0)+' 回',()=>{
     bump('regrets');return '你提笔划去家书里的一行字。'+['说好要回的那封信','说好要还的那笔钱','说好要接回的旧人'][(c.regrets-1)%3]+'，终究成了空话。'
   })
   add('lose','替家族揽下罪责','家声、晋位值归零，交出宫务',()=>{
     c.reputation=0;f.disgrace=true;bump('loss');const cost=lowerRank(s);p.merit=0
     meet(s,11,'暂断家书',-50)
     return '族产被封，宫务移交。下回再有事进宫，族中便要另请人递牌子了。'+cost
   },[11])
   add('gamble','以自己的名义赌一份供词','证词若有纰漏，便是欺君',()=>{
     bump('falls');f.crime=true;p.suspicion=clamp(p.suspicion+25);meet(s,1,'',-50)
     return '证词当堂被驳倒。证人可以改口，你亲笔写下的担书却还扣在典正司。'
   },[1])
   add('ill','带病守夜','拖延救治会加重病情，连续两周后须决定是否就医',()=>{
     c.neglect=c.lastNeglect===week(s)-1?(c.neglect??0)+1:1;c.lastNeglect=week(s);bump('falls')
     return '你守了一夜，没顾上请医官。天亮交班，隔着两重帘子也听得见咳声。请尽快就医。'
   },[],c.lastNeglect===week(s)?'本周已经守过夜':undefined)
 }
 return {rows,title,description}
}
export function activity(s:GameState,key:string):PendingEvent{
 const {rows,title,description}=choices(s,key)
 const options:PendingEvent['options']=rows.map(({id,label,hint,disabledReason})=>({id,label,hint,disabledReason}))
 if(!key.startsWith('visit_')&&!['affairs','study'].includes(key))options.push({id:'back',label:'再看看别的事',hint:'返回事务列表'})
 options.push({id:'rest',label:'歇一歇',hint:'消耗 1 次行动'})
 return {id:'life:'+key,day:s.world.elapsed,title,description:courtNames(s,description),cause:'人间往还',options}
}
export function doActivity(s:GameState,id:string){
 const ev=s.pendingEvent!,key=ev.id.slice(5)
 if(id==='rest')return '你搁下眼前的事，安静坐了一阵。'
 const row=choices(s,key).rows.find(x=>x.id===id)
 if(!row?.act||row.disabledReason)return '来信已经收起。'
 const result=courtNames(s,row.act())
 if(!key.startsWith('path_'))registerAction(s,id,key.startsWith('visit_')?key.slice(6):undefined)
 const skill=key.startsWith('path_')?undefined:appliedStudy[id]??({govern:'politics'} as const)[id as 'govern']
 if(skill)grow(s,skill,'practice')
 if(key==='followups'&&['land','clan','deed','family'].includes(id))s.counters.reputation=clamp((s.counters.reputation??0)+8)
 const book=s.chronicle??=freshChronicle()
 book.history.push({week:week(s),title:ev.title,choice:row.label,result,people:(row.people??[]).filter(r=>known(s,r))})
 return result
}
