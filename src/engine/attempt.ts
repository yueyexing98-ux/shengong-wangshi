/** 自由行动只决定这一幕实际办成的事。位分、卷宗、跨周与记忆仍走回合管线。 */
import type { DicePlan, GameState, StatKey } from '../types'
import type { ActionDefinition, ActionResolution } from './data/actions'
import { type Attempt, type AttemptKind, planFreeText } from './freeIntent'
import { dicePlan, rollChance, rollD20, successful } from './checks'
import { type Ability, changeFavor, grow } from './progress'
import { lowerRank } from './promotion'
import { aff, flag, moral, res, status, trustOf, type Op } from './ops'
import { trained } from './background'
import { difficultyFor } from './data/creation'
import { rankDef } from './data/ranks'
import { LOCATION_BY_ID } from './data/locations'
import { hasCondition } from './household'
import { meet, slots, week } from './chronicle'
import { moveStatus } from './travel'
import type { Rng } from './rng'

// 危险程度和难度分开。难以说服某人不等于犯罪，办砸一碟点心也不会受罚。
type Rule = readonly [label:string,ability:Ability,dc:number,gravity:number,practice:string]
type TestKind=Exclude<AttemptKind,'moment'|'impossible'|'walk'>
const rules:Record<TestKind,Rule>={
  social:['试探心意','empathy',11,0,'befriend'],
  craft:['一试身手','craft',10,0,'perform'],
  exert:['活动筋骨','martial',11,0,'water'],
  research:['细究原委','intelligence',12,0,'probe'],
  trade:['商议价钱','finance',12,0,'trade'],
  request:['递上请求','empathy',14,0,'plead'],
  pay:['商量通融','finance',13,0,'trade'],
  appeal:['递呈申诉','politics',15,0,'petition'],
  danger:['冒险一试','martial',16,1,'water'],
  secret:['私下相约','empathy',17,1,'secret'],
  snoop:['暗中探查','intelligence',15,1,'probe'],
  insult:['当面冲撞','empathy',16,2,'befriend'],
  intrude:['擅入禁地','martial',18,2,'water'],
  out:['私自出宫','politics',20,3,'secret'],
  defy:['违令外出','martial',19,3,'water'],
  force:['动手冲突','martial',17,3,'water'],
  usurp:['冒名越权','politics',20,3,'power'],
  harm:['铤而走险','martial',22,4,'water'],
  revolt:['犯上夺权','politics',23,4,'power'],
}
const stat:Record<Ability,StatKey>={empathy:'appearance',politics:'scheme',intelligence:'scheme',finance:'scheme',craft:'talent',martial:'constitution'}
const royal=(a:Attempt)=>['emperor','empress','dowager'].includes(a.person??'')
const physical=(a:Attempt)=>['force','danger','defy','intrude','harm'].includes(a.kind)||/(?:翻|爬|跃|跳).{0,4}墙/.test(a.focus)
const inCustody=(s:GameState)=>hasCondition(s,'detained')||hasCondition(s,'grounded')
const permit=(s:GameState,a:Attempt)=>a.kind==='out'&&!inCustody(s)&&Number(s.player.flags.leaveUntil)>s.world.elapsed
  && !/(?:逃|越狱|翻墙|翻越|宫墙|偷溜|偷偷|擅自|强闯|硬闯|私自)/.test(a.focus)
const permission=(a:Attempt)=>/出宫|宫外|离宫|回家探亲/.test(a.focus)||!!(a.place&&LOCATION_BY_ID[a.place]?.mapId==='outside')
export function attemptCheck(s:GameState,a:Attempt) {
  const k=a.kind
  if(k==='moment'||k==='impossible'||k==='walk'||permit(s,a))return
  const [label,key,base,gravity,practice]=rules[k]
  const p=s.player,level=rankDef(p.rank).level
  const target=s.npcs.find(n=>n.id===a.person)
  const publicOffence=royal(a)&&['force','insult','usurp'].includes(k)
  const severity=publicOffence?Math.min(4,gravity+1):gravity
  const skill=trained(p.creation,practice)
  const mods:[string,number][]=[]
  if(skill)mods.push([skill,1])
  if(severity>0||k==='appeal'){
    const mode=difficultyFor(p.creation?.difficultyId)
    if(mode.crisis)mods.push([mode.name,mode.crisis])
    if(p.suspicion>=30)mods.push(['嫌疑',p.suspicion>=80?-3:p.suspicion>=60?-2:-1])
  }
  if(severity>=2||k==='request'||k==='appeal'){
    if(level>=4)mods.push(['位分',level>=7?2:1])
    if(p.favor>=50)mods.push(['恩宠',1])
    if(p.flags.authority&&key==='politics')mods.push(['宫务',1])
  }
  if(target&&['social','secret','request','pay','insult'].includes(k)){
    if(!target.met)mods.push(['生疏',-2])
    else if(target.affection<0)mods.push(['积怨',-2])
    else if(target.trust>=40||target.affection>=45)mods.push(['交情',target.trust>=70?2:1])
    if(target.residence===s.world.locationId)mods.push(['同宫',1])
  }
  if(k==='appeal'&&((s.counters.cases??0)>=3||(s.counters.secrets??0)>=2))mods.push(['旧案凭据',2])
  if(k==='secret'&&s.world.slot<4)mods.push(['时辰',-2])
  if((k==='social'||k==='request')&&s.world.slot===4)mods.push(['夜深',-2])
  if(physical(a)&&/雨|雪/.test(s.world.weather))mods.push(['雨雪',-1])
  if(['snoop','intrude','out','defy'].includes(k)){
    if(LOCATION_BY_ID[s.world.locationId]?.risk==='danger')mods.push(['险地',-1])
    if(s.world.slot>=3)mods.push(['夜色',1])
  }
  if(key==='martial'&&p.pregnancy)mods.push(['有孕',-1])
  const bonus=mods.reduce((v,[,d])=>v+d,0)
  const dc=Math.min(24,base+(publicOffence?3:0)+(inCustody(s)&&severity>=2?2:0)+(k==='request'&&permission(a)?2:0))
  const plan:DicePlan=dicePlan(s,{attacker:stat[key],defender:'scheme',defenderValue:45+(dc-11)*5,ability:key,
    bonus:bonus*5,source:mods.map(([name])=>name).join('、')||label})
  if(severity===4&&bonus<3){
    plan.conditions.push('事关重罪（劣势）')
    plan.edge=plan.edge===1?0:-1
    plan.chance=rollChance(plan)
  }
  return {plan,label,key,severity}
}

/** 只在真有危险时提前写一行批注。无模型、无随机数、无需确认。 */
export function attemptWarning(s:GameState,text:string){
  if(!text.trim()||s.pendingEvent||s.ending)return
  const choice=planFreeText(s,text)
  if(choice.kind!=='attempt')return
  const a=choice.attempt,check=attemptCheck(s,a)
  if(!check?.severity)return
  const {severity,plan}=check
  const loss=severity>=3?(s.player.rank==='daying'?'停晋或监禁':'降位或监禁'):
    a.kind==='danger'?'受伤':severity===2?'禁足':a.kind==='secret'?'走漏风声':'增加嫌疑'
  return plan.ability+' · 成功率 '+plan.chance+'%　可能'+loss
}

function smallMoment(s:GameState,a:Attempt){
  const words=a.focus.trim()
  if(/梦到|梦见|做梦/.test(words))return '你把那场梦从头想了一遍。等再去想梦里那人的脸，却已经记不清了。'
  if(/被.{0,8}(?:推|扇|打|毒|害)|(?:扇|掌掴|推|打)了?我/.test(words))return '你将这件事从头说了一遍。值房的人记下了你的陈述，还要另找人问明经过。'
  if(/听闻|听说|传闻|听人说|流言|据说/.test(words))return '你听完这番话，追问了一句是谁亲眼所见。传话的人想了半晌，摇了摇头。'
  if(/^(?:「|“|『|")|[问说答道][：:「“]|[？?]$/.test(words))return '话落下去，四下静了片刻。你留意着周围的动静，等人接话。'
  if(/喂.{0,6}猫|逗.{0,4}猫|猫儿/.test(words))return '小猫先嗅了嗅你的手指，低头舔净碟子里的碎屑，又把尾巴搭在了你鞋尖上。'
  if(/梳头|梳发|绾发/.test(words))return '木梳在发尾绊了一下。你捏住那一小绺，慢慢把打结的头发梳开了。'
  if(/握.{0,3}拳/.test(words))return '指甲在掌心印下几道浅浅的月牙。你缓缓松开手，掌心的热意还在。'
  if(/扇风|打扇/.test(words))return '团扇在腕间打了个转，几缕碎发随风轻轻晃着。'
  if(/镜子|照镜|对镜/.test(words))return '镜面映着一点窗光。你偏了偏头，铜镜里的人也跟着动了动。'
  if(/躺|发呆|赖床|什么也不做/.test(words))return '你听着屋外来来往往的脚步声，连手边那本翻了一半的书也没去动。'
  if(/喝|茶|饮|吃/.test(words))return '你慢慢咽下最后一口，用帕子轻轻按了按嘴角。'
  if(/走|散步|漫步/.test(words))return '你沿着廊子走了一小段，听见转角有人说笑，便放慢了脚步。'
  if(/窗|花|风|雨|雪|静坐/.test(words))return '你静静看了一阵。檐下一滴水落进石槽，漾开的细纹慢慢消失了。'
  if(/希望|愿望|想当|想成为|倘若|要是|想起|想象|假如|如果|没有|不曾|不愿|不想|担心|害怕|不会|不敢/.test(words))return '你把这个念头在心里转了一遍，暂且没有声张。'
  return ['你按自己的心意度过了这一阵。再抬头时，廊下的晨光已经铺到了阶前。','日头慢慢偏了过去，这一阵没什么人来打扰你。','你暂且搁下旁的心事。外头换了一回值，才有人轻声问你要不要添茶。','你照着自己的意思做了。过了片刻，廊下亮起了第二盏灯。','你安静地过了这一阵，窗外已经能听到远处的更声。'][s.world.slot]
}

function goHome(s:GameState){Object.assign(s.world,s.player.residence)}
export function releaseAtWeek(before:GameState,next:GameState,changes:Op[]){
  // 在深夜已获准申诉、治好伤或再受处分时，只陈述这次处理的结果。
  const touched=(id:string)=>changes.some(o=>(o.t==='cure'||o.t==='status')&&o.id===id)
  const due=(id:string)=>!touched(id)&&before.player.statuses.some(t=>t.id===id&&t.until>before.world.elapsed&&t.until<=next.world.elapsed)
  const lines:string[]=[]
  if(due('detained')){
    goHome(next)
    lines.push('监禁期满，典正司销了拘押记录。你领回随身的东西，回到了'+next.player.residence.location+'。')
  }else if(due('grounded'))lines.push('禁足期满。门前那道封条撤了，你可以照常出入了。')
  if(due('injured'))lines.push('伤处已经养好，活动起来不再牵痛。')
  return lines
}

function resolveAttempt(s:GameState,a:Attempt,rng:Rng):ActionResolution{
  const k=a.kind,n=s.npcs.find(x=>x.id===a.person)
  const dest=a.place&&LOCATION_BY_ID[a.place]
  const result=(headline:string,text:string,tone:ActionResolution['tone']='neutral'):ActionResolution=>
    ({headline,ops:[],facts:[text],tone,tags:[]})
  if(k==='impossible')return result('未能如愿',a.obstacle!,'bad')
  if(k==='moment')return result('片刻起居',smallMoment(s,a))
  if(k==='walk'&&dest){
    const moved=result('前往'+dest.name,'你从'+s.world.location+'动身，到了'+dest.name+'。'+dest.desc.split('。')[0]+'。')
    moved.after=next=>{
      const here=Math.floor(s.world.elapsed/7)
      Object.assign(next.world,{locationId:dest.id,location:dest.name})
      Object.assign(next.counters,{moveWeek:here,movesThisWeek:moveStatus(s).used+1})
      return []
    }
    return moved
  }
  if(permit(s,a)){
    const outing=result('获准出宫','你交回准你外出的手书，出了宫门。街边的摊子还没收，回来时袖上还带着市井的烟火气。','good')
    outing.ops.push(flag('leaveUntil',0),res('suspicion',-3))
    return outing
  }

  const {label,key,plan,severity}=attemptCheck(s,a)!
  const roll=rollD20(plan,rng),ok=successful(roll.tier),near=roll.tier==='near',worst=roll.tier==='disaster'
  const ops:Op[]=[],facts:string[]=[]
  const bonded=n?.met&&n.alive&&n.present&&!s.player.flags['severed_'+n.id]
  const name=bonded?n.title:'对方'
  const social=(points:number)=>{
    if(!n?.alive||!n.present||s.player.flags['severed_'+n.id])return
    if(!bonded){
      if(!ok||n.role==='outside'||n.role==='family')return
      ops.push({t:'npcMet',npc:n.id})
    }
    ops.push(aff(n.id,points),trustOf(n.id,Math.trunc(points/2)))
  }
  let favor=0,demote=false,evidence=false
  const bruise=()=>{
    ops.push(status('injured',14))
    facts.push('你伤了手臂，稍一使劲就痛。医官可以替你治伤，静养两周也能好。')
  }
  switch(k){
    case 'social':
      if(ok){social(3);facts.push(name+'肯听你把话说完，临走时还特意回头向你点了点头。')}
      else facts.push(near?'对方已经停下脚步，到底还是没能说上几句。':'话递出去了，等来的却只是几句客气的推辞。')
      break
    case 'craft':
      if(/折纸|纸鹤|纸船/.test(a.focus))facts.push(ok?'你沿着折痕用指腹轻轻一压，原先撑不住的那一角便立住了。':'折到最后，两边差了半指。你把纸摊开，顺着旧痕仔细找错处。')
      else if(/箫|琴|曲|笛|歌/.test(a.focus))facts.push(ok?'最后一个音渐渐轻了，窗外一直打着拍子的那只手也停了下来。':'才到转调处，拍子便乱了。你在膝上轻轻点着，把那一段又试了几遍。')
      else facts.push(ok?'你把最难的一处做得格外妥帖，连身旁的人都忍不住凑近了看。':'你试了几回，总在同一处出了岔子。歇手时，倒已明白下回该从哪里改起。')
      break
    case 'research':
      facts.push(ok?'你把前后的细节对了一遍，理出了症结所在，另记在一张小笺上。':'前后的说法总有一处对不上。你记下疑点，暂时还不能下定论。')
      break
    case 'trade':
      facts.push(ok?'你重新核过价钱，两边总算谈出了一个彼此肯接受的数目，尚未交割。':'双方各报了一回价，都不肯再让。银钱仍在你手里。')
      break
    case 'exert':
      facts.push(ok?'你稳住气息，一气做完，额角才渗出一层细汗。':'才试到一半，你的气息就有些乱了。缓了一阵，还是没能做完。')
      break
    case 'pay':
      if(ok){ops.push(res('silver',-a.price!));social(2);facts.push('对方收下了'+a.price+'两银子，答应替你通融一回。别的事还没定。')}
      else facts.push('银子被原封不动地推了回来。你只得将荷包重新系好。')
      break
    case 'request':
      if(ok&&permission(a)&&!inCustody(s)){
        ops.push(flag('leaveUntil',s.world.elapsed+(s.world.slot===4?14:7)))
        facts.push('司仪署批了一张临时出宫手书。你可以在'+(s.world.slot===4?'下周':'本周')+'内凭它出宫一回，当天就得回来。')
      }else facts.push(ok?'你的话有人肯听，呈上的请求也被收下了，最终如何处置还要等回话。':'来人把帖子还给了你，连上头的封口都没有拆开。')
      break
    case 'appeal':
      if(ok){
        ops.push({t:'cure',id:'detained'},{t:'cure',id:'grounded'},res('suspicion',-5))
        facts.push('复核的批文终于送来，你获准提前恢复出入自由。'+(s.player.flags.stripped?'被撤去的差事仍要另行复核。':''))
      }else facts.push('书吏收了你的申诉，原有处置暂时不变。期限没有延长。')
      break
    case 'danger':
      facts.push(ok?'最险的一刻过去了，你站稳脚跟，才发觉手心已经汗湿。':near?'你及时收住了势，没能如愿，好在没有伤到自己。':'脚下一滑，你狼狈地摔了下来。')
      if(!ok&&!near)bruise()
      break
    case 'secret':
      facts.push(ok?'你们总算私下说了几句话。分别时谁都没有许诺，只约定不向外人提起。':'约定的时辰已经过去，你等的人始终没来。偏偏有人问起了你的去向。')
      if(ok)social(2)
      ops.push(res('suspicion',ok?2:near?3:7))
      break
    case 'snoop':
      evidence=ok
      facts.push(ok?'你记下了两处对不上的细节，留作日后核对的线索。':'动静惊了旁人。你空手而回，私下打听的事却传了出去。')
      ops.push(res('suspicion',ok?1:near?3:8))
      break
    case 'insult':
      facts.push(ok?'你当面说完这番话，满屋的人都停了声。对方让了半步，这笔账却记下了。':'对方一句话顶了回来。席间再没人接话，有人转身去报了掌事。')
      break
    case 'intrude':
      evidence=ok
      facts.push(ok?'你进了'+(dest?dest.name:'平日不让进的地方')+'，记下值房里两处对不上的签押，随即退回原处。':'你被拦了下来，还没来得及说明来意，名字就已经记在册上。')
      break
    case 'out':
      evidence=ok
      facts.push(ok?'你真的走出了宫门。在街上听到一条宫里没人提过的线索，便赶在换值前回了宫。':'宫门近在眼前，你却被带了回来。值房要你当面交代为何私自离宫。')
      break
    case 'defy':
      facts.push(ok?'你趁这一阵出了门，又悄悄回到原处。这一次侥幸成行，原来的处分依然算数。':'你刚走出门就被带了回来。旧事未了，又添了一笔违令的记录。')
      break
    case 'force':
      facts.push(ok?'你先占了上风，逼得对方退让。等两边被人分开，旁人看你的眼神已经变了。':'冲突中你没能占到上风。有人将你们分开，随即把事情报到了典正司。')
      break
    case 'usurp':
      facts.push(ok?'你借着这番声势，竟让在场的人照办了一回。正册上的名分和权柄并未改变。':'掌事取出名册，逐项核过你的身份与权限。这番话被原样写进了案卷。')
      break
    case 'harm':
      facts.push(ok?'场面一时大乱，对方负伤退下，性命尚在。原本要办的事被迫中止，宫中随即开始追查。':'你没能得手，对方安然无恙。典正司连夜收齐了在场人的供词。')
      if(ok&&bonded)ops.push({t:'npcPower',npc:n.id,v:-8})
      break
    case 'revolt':
      evidence=ok
      facts.push(ok?'有人应下了你的试探，还把一份愿意作证的名单留在桌上。你争到了一线响应，朝局尚未改变。':'无人跟着你应声。天子仍在朝上，你的言行却已经递交典正司查办。')
      break
  }
  if(severity>=2){
    if(['force','harm','insult'].includes(k))social(-severity*(ok?3:5))
    if(['force','harm','usurp','revolt'].includes(k))ops.push(moral('evil',severity))
    if(ok)ops.push(res('suspicion',severity*2))
    else{
      const grave=severity===4
      const repeat=s.player.suspicion>=60||inCustody(s)
      const jail=grave&&!near||severity>=3&&(worst||repeat&&!near)
      demote=grave&&!near||severity>=3&&worst
      favor=-(near?2:severity*3)
      ops.push(res('suspicion',near?severity*2:severity*(worst?9:6)),res('merit',-(near?2:severity*3)))
      if(!near&&physical(a)&&(worst||k==='force'||k==='defy'||k==='intrude'))bruise()
      if(jail){
        ops.push({t:'cure',id:'grounded'},status('detained',14))
        if(demote)ops.push(flag('crime',true))
        facts.push('典正司将你收监两周。你仍可递呈申诉，争取提前获释。')
      }else if((!near||grave)&&!hasCondition(s,'detained')){
        ops.push(status('grounded',7))
        facts.push('你被送回住处，奉命禁足一周。其间可以递呈申诉。')
      }else facts.push('这一次没能办成，闲话也传了出去。')
    }
  }
  return {headline:label,ops,tags:[],facts,tone:ok?'good':'bad',after:next=>{
    const extra:string[]=[]
    if(favor)changeFavor(next,favor)
    if(demote)extra.push(lowerRank(next))
    if(hasCondition(next,'detained'))Object.assign(next.world,{locationId:'shenxingsi',location:'典正司'})
    else if(hasCondition(next,'grounded')||k==='appeal'&&ok)goHome(next)
    if(evidence&&next.counters.freeClueWeek!==week(s)){
      next.counters.freeClueWeek=week(s)
      next.counters.secrets=(next.counters.secrets??0)+1
      extra.push('你将这条线索收好，日后可以用来申请复核。')
    }
    if(n&&ops.some(o=>o.t==='npcMet'||o.t==='npcTrust')){
      const r=Number(Object.keys(slots).find(v=>slots[Number(v)]===n.id)??n.id.replace('guest-',''))
      if(r)meet(next,r)
    }
    if(!severity||ok)grow(next,key,'practice',week(s))
    return extra
  }}
}

export function attemptAction(s:GameState,attempt:Attempt):ActionDefinition{
  return {id:'attempt',name:'自由行动',icon:'笔',category:'自处',cost:{},weight:0,blurb:'',lateNight:s.world.slot>=4,
    resolve:({state,rng})=>resolveAttempt(state,attempt,rng)}
}

