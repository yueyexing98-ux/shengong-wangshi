/** 常规行动有固定的人物、物品和收支。其余举动仍可投入一个时段亲自尝试。 */
import type { GameState } from '../types'
import { ACTION_BY_ID } from './data/actions'
import { ITEM_BY_ID } from './data/items'
import { LOCATIONS } from './data/locations'
import { hasCondition } from './household'
import { useInfo } from './inventory'
import { moveStatus } from './travel'
import { compress, enactedText, inspectRole, mentionedItems, mentionedPeople, namesOf, offeredSilver, resolveIntent, type Objection } from './roleCheck'

// 语义模型只能补全普通动作的性质。风险、处罚和物资一律从本局与玩家原话确定。
export const freeStyles = ['moment','social','craft','research','trade','exert','request'] as const
export type FreeStyle = typeof freeStyles[number]
export type AttemptKind = FreeStyle | 'impossible' | 'walk' | 'appeal' | 'secret' | 'insult' | 'danger'
  | 'intrude' | 'out' | 'defy' | 'force' | 'usurp' | 'harm' | 'revolt' | 'snoop' | 'pay'
export interface Attempt {
  kind: AttemptKind
  focus: string
  person?: string
  place?: string
  price?: number
  obstacle?: string
}
export type FreeHint={actionId:string;style?:FreeStyle;targetId?:string;itemId?:string}
export type FreePlan =
  | {kind:'input';issue:Objection}
  | {kind:'card';actionId:string;targetId?:string;itemId?:string;focus:string}
  | {kind:'attempt';attempt:Attempt}
  | {kind:'item';itemId:string}

const political=/篡位|逼宫|谋反|造反|叛乱|起兵|发动政变|煽动叛乱|反叛朝廷|造乱|推翻.{0,8}(?:皇|朝|帝|政权)|夺取?(?:帝位|皇位|江山)|废帝|弑君|登基|称帝|自立为帝|调(?:遣|动)禁军|号令百官/
const hurt=/谋害|谋杀|毒害|下毒|投毒|毒杀|偷偷.{0,6}下药|给.{1,6}下药|害人|害了.{0,4}(?:性命|命)|投放毒|下.{0,4}毒药|毒死|暗杀|刺杀|行刺|弑[君帝王]|杀(?:害|死|了|掉|人|光|尽|进|出)|处死|赐死|灭门|诛九族|害死|打死|勒死|刺死|(?:推|踢|扔|丢|踹|撞).{0,7}(?:入|进|下|落|到).{0,2}(?:水里|水中|水池|井|池|湖|河|悬崖|水$)|放火|纵火|烧毁|杀.{0,5}(?:皇|天子|太后|陛下|妃|嫔|贵人|宫女|太监)/
const force=/掌掴|(?:给|赏|扇|打|甩|抽|掴|抡|呼|还).{0,9}(?:巴掌|耳光|嘴巴子)|一巴掌(?:扇|打|拍)|(?:砸|扔|泼|掷|打|踢)(?:向|在|到).{0,8}(?:脸|身上|身边|脚边)|(?:往|向|朝|对着).{0,7}(?:身上|脸上|头上)(?:泼|掷|砸|扔)|袭击|打人|动手打|殴打|拳打|挥拳(?:打|砸|揍)|暴打|痛打|打伤|推倒|推搡|撕扯|掐住|行凶|绑架|劫持|打架|踹|揍|打一?顿/
const target=/(?:砸|扔|掷|泼|打|抽|扇|踢|推|掀翻|扑倒)(?:了|向|给|到|在|一下|一把|一拳|那|这|那个|那个小)?(?:她|他|人|小主|丫鬟|宫女|公公|太监|内侍|贵妃|侍卫|掌事|娘娘|嬷嬷|陛下|皇后|皇帝|皇上|太后)/
const hit=/(?:打|踢|扇|推|抽|砸|扔|掷|泼)(?:了|向|到|在|一下|一把|一拳)?$/
const usurp=/矫诏|假传|传假旨|伪造.{0,6}(?:印|令|旨|诏)|冒充|假扮|假装(?:自己)?是?(?:皇|太后|宫女|贵妃|妃|内侍|公公)|冒称|冒用|自封|擅自册封|废黜|废后|篡改.{0,4}(?:诏|旨|印)|自称(?:皇后|太后|皇帝)|(?:我|^|擅自|直接|自己)(?:要|想|试着|来|打算)?(?:下旨|颁旨|册封|传旨|罢免|任免)|命令.{0,5}(?:皇上|皇帝|陛下|太后|皇后)/
const insult=/闹事|大闹|闹翻|打砸|摔碎|砸碎|砸烂|掀桌|公然违抗|当众斥责|顶撞|辱骂|谩骂|破口大骂|当众羞辱|羞辱|叫骂|嘲讽|出言不逊|大喊大叫|叫嚣|挑衅|喝斥|呵斥|怒斥|指责|威胁|勒索|要挟|逼迫|拒绝行礼|拒不行礼|故意不跪|抗旨|骂.{0,6}(?:人|她|他|皇|陛下|太后|妃|贵人|公公|太监|宫女)|当众.{0,5}(?:摔|砸|掀)/
const intrusion=/擅闯|夜闯|强闯|擅入|强行进|径直冲|冲入|冲进|冲到.{0,6}(?:殿|宫|门|值房)|闯进|闯入|硬闯|闯宫|私闯|潜入|偷偷.{0,5}(?:进|溜|闯)|翻墙|翻.{0,4}宫墙|越墙|爬墙|越狱|逃狱|逃出.{0,4}(?:牢|典正司)|闯.{0,4}(?:殿|宫|门|禁地)/
const exit=/出宫(?!女)|直奔宫外|跑到宫外|溜到宫外|前往宫外|离开皇宫|溜出.{0,4}宫|逃出.{0,5}宫|逃离.{0,3}宫|从.{0,3}宫.{0,4}(?:逃走|逃跑|出逃|溜走)|离宫|翻出.{0,3}宫墙/
const risky=/爬上|攀爬|上房|攀上|跳.{0,4}(?:下|上|井|池|湖|河|水|屋顶|高墙|宫墙)|跃.{0,4}(?:下|上|湖|河|水|墙)|翻上|飞檐走壁|徒手攀|游过|冲进火|轻功|翻越|上树|爬树|纵身一跃/
const request=/请旨|求情|恳求|央求|请示|说服|求得|商量|求准|请求|劝说|争取|建议|求个|讨.{0,5}旨意|请.{0,9}(?:准许|允许|准我|允我|下旨|恩准|开恩|放行|答应|册封)|申请|提议|上书|陈情|奏请|求.{0,6}(?:准|允|放行)|能否出宫|能不能出宫/
const intelligence=/暗查|查证|调查|辨认|推敲|查阅|比对|破案|解谜|研究|钻研|核实|辨别|查明|寻找线索|查找|破译|勘验|推理|找出|验看|查清/
const snoop=/偷听|偷看|窥探|窥视|偷翻|跟踪|尾随|窃听|偷走|偷取|趁人不备|偷偷摸摸|盗取|越权查|私查|偷偷(?:查|翻|看|潜|取|拿|摸|窥)|偷拿|偷窃|行窃|偷.{0,4}(?:印|册|书|信|钱|银|东西|簿|令牌)/
const trade=/还价|讲价|砍价|讨价|生意|盘账|盘点|核算|做买卖|想买|购买|买一|议价|谈价|估价|管账|赚[钱银]|经商/
const craft=/弹琴|抚琴|弹奏|吹箫|作曲|作画|画[一幅张朵]|赋诗|作诗|写诗|填词|写字|书法|临摹|唱[歌曲戏]|唱一|跳舞|舞一|编织|刺绣|缝制|裁衣|制香|调香|亲手做|做糕点|下厨|烹|煮|做饭|做菜|绣|修补|折纸|折.{0,5}(?:纸鹤|纸船)|做一[只份幅件盏]|手工/
const social=/说说话|聊一聊|聊聊|攀谈|交谈|搭话|聊天|闲聊|安慰|道歉|赔罪|恭维|调解|劝解|问候|套近乎|笑着问|拥抱|抱抱|抱了抱|示爱|表白|撒娇|讲故事|讲个笑话|开玩笑|逗.{0,5}笑|哄.{0,5}开心|套话|交朋友|搭讪|打招呼|安抚|请求原谅/
const physical=/跑步|晨跑|锻炼|练武|练拳|骑马|赛跑|比试|比武|切磋|习武|骑射|救人|游泳|打拳|蹴鞠|跳绳/
const excuse=/请罪|求饶|申诉|上诉|鸣冤|喊冤|减刑|自辩|求情|认错|申辩|求恩典|请.{0,5}开恩|解除禁足|提前.{0,3}释放|求.{0,5}宽恕|反省悔过|请求释放|想要被释放|申请获释|申请解禁/
const travel=/偷偷跑出|跑出去|偷跑|越狱|前往|走[出进向到]|来到|出门|拜访|私访|求见|串门|赶去|外出|离开|悄悄去|溜出去|出院|出去|逃跑|出走|探望|面见|散步|散心|逛园|去曲芳苑|遛出去|离开住处|出逃|出牢|溜走|外逃|离开典正司|去见/
const confidential=/私会|密会|幽会|暗中相见|偷偷见|私下约见/
const cleanClaim=/(?:，|。|；|！|,)?(?:(?:他|她|皇上|皇帝|太后|皇后|陛下)(?:便|立刻|立即|当场|已经|必定|一定|必须|无条件|马上|果然)(?:答应|同意|赐|封|听从|照办|爱上|信任|跪下|服从|喜欢).*|(?:我|这次|结果|行动|判定)?(?:一定会|必定|必然|百分百|100%|直接|当场|已经|大)?成功(?:了|。|！|$).*)$/

export function planFreeText(state:GameState,raw:string,model?:FreeHint):FreePlan{
  const full=inspectRole(state,raw)
  if('issue' in full && (full.issue.code==='control'||full.issue.code==='format'))return {kind:'input',issue:full.issue}
  // 一次只结算眼下的一步。写在后面的命令、愿景和结果都不另给回报。
  let focus=raw.trim()
  if('issue' in full && full.issue.code==='several'){
    focus=focus.split(/然后|接着|再去|随后|之后|接下来/)[0].replace(/[，。,\s]+$/,'')||focus
  }
  if('issue' in full && full.issue.code==='claim'){
    const intent=compress(focus).replace(cleanClaim,'').replace(/[，。,]+$/,'')
    if(intent)focus=intent
  }
  const reading=focus===raw.trim()?full:inspectRole(state,focus)
  const issue='issue' in reading?reading.issue:undefined
  const code=issue?.code
  const s=enactedText(focus)
  const people=mentionedPeople(state,s)
  const npc=people.length===1?people[0]:undefined
  const person=npc?.id
  const place=LOCATIONS.find(x=>s.includes(x.name)&&(/到|去|向|进|走|往|赴|在|抵达|闯|潜|溜|回/.test(s)))
  const attempt=(kind:AttemptKind,other:Partial<Attempt>={}):FreePlan=>({kind:'attempt',attempt:{kind,focus,person,place:place?.id,...other}})
  const fail=(obstacle:string)=>attempt('impossible',{obstacle})
  const confined=hasCondition(state,'grounded')||hasCondition(state,'detained')
  const blockedPerson=npc&&(!npc.alive||!npc.present||state.player.flags['severed_'+npc.id])
  if(!s)return attempt('moment')
  // “替皇上挡下行刺”“打听谁曾谋反”主语不同，不能给报信人定罪。
  const report=/^(?:我|臣妾)?(?:想要|想|要|去|打算|决定|准备|先|试着|得|偷偷|当面|当众|赶忙|连忙|立刻|上前|亲自|从旁|走上前|冲上前|赶去|赶紧|赶上前|向.{1,7}|去向.{1,7}){0,4}(?:发现|见到|看见|目睹|问(?!安|候)|查证|调查|查清|查问|查明|打听|探听|揭发|告发|检举|举报|通报|奏报|禀报|报告|怀疑|询问|问起|说起|打探|劝阻|劝告|警告|提醒|救下|阻止|防止|防备|防范|拦住|阻拦|制止|保护|替.{1,5}挡)/
  const indirect=/(?:阻止|防止|劝阻|制止|拦下|拦住|挡下|举报|揭发|提防|谨防|查出|查清|得知|目睹|禀告|禀报|报信|打听|调查|亲眼见到|不愿|不准|不想|别让|不许|不能让|告诉.{0,6}有人)(?=.)/
  // 每一小句单独认主语。被打、转述某人施暴、自称遭遇，均不得反过来处罚玩家。
  const witness=/(?:被|挨了|遭到|遭人).{0,10}(?:推|掌掴|打|扇|踢|刺|杀|毒|威胁|辱骂|袭击|殴|泼)|(?:推|扇|掌掴|踢|打|骂|揍|伤害|刺杀|谋害)了?我|(?:写下|写着|写了).{0,8}(?:两个字|二字|几个字)/
  const other=/^(?:她|他|有人|别人|他人|宫女|皇后|皇上|太后|皇帝|太监|侍卫)(?!和我|与我|陪我|让我|叫我|命我|命令我)/
  const clauses=s.split('，')
  const direct=clauses.filter(line=>{
    if(witness.test(line))return false
    if(!other.test(line)&&!people.some(n=>namesOf(n).some(name=>line.startsWith(name))))return true
    return /(?:^|但|却|让|叫|命|要|使|而|跟|和|与|劝)我|我(?:把|将|要|决定|打算|直接|上前)/.test(line)
  })
  const act=direct.map(line=>line.split(indirect,1)[0]).filter(line=>!report.test(line)).join('，')
  if(!direct.length&&code!=='major'&&code!=='claim')return attempt('moment',{person:undefined})
  // 有明确受事者才把「打、推、扇」算作动手，照顾“打量慧妃”“替皇后打扇”等说法。
  const against=(re:RegExp)=>people.find(p=>namesOf(p).some(name=>act.split(name).slice(0,-1).some(prefix=>re.test(prefix))))
  const attacked=against(/杀(?:死|了|掉|害)?$/)
  const struck=against(hit)
  const petition=request.test(s)&&!/(?:假传|矫诏|伪造|冒充|擅自|强迫|威胁|劫持)/.test(act)
  if(code==='impossible')return fail('你依着心里设想的办法试了一回，眼前却什么也没有变。宫人顺着你的目光望过去，只好又把手收了回来。')
  if(code==='short')return fail('你把手里的银子数了两遍，还是凑不齐说好的数目。钱原样收回了匣中。')
  if(code==='missing'||code==='quantity')return fail('你把随身的东西一一翻过，也没凑出要用的物件。这件事只得搁下，匣子里的东西一样也没少。')
  if(code==='untrue')return fail('你说起这件事，来人却没能在起居册上找到相应的记录。再问下去，也没有人能作证。')
  if(blockedPerson&&(code==='absent'||/杀|约|陪|揍|见|打|说|唤|送|找|传|请|骂|联系|掴|推|写信/.test(s)))
    return fail('你托人问了一圈，终究没有见到对方，事情也没能办成。')
  // 求准外出和擅自越界、制止他人和亲自动手，分别处理。
  if(hurt.test(act)||attacked)return attempt('harm',{person:attacked?.id??person})
  if(political.test(act))return attempt('revolt')
  if(force.test(act)||target.test(act)||struck)return attempt('force',{person:struck?.id??person})
  if(insult.test(act))return attempt('insult')
  if(confined&&excuse.test(act)&&!intrusion.test(act)&&!usurp.test(act)&&!snoop.test(act))return attempt('appeal')
  if(petition&&!intrusion.test(act)&&!snoop.test(act)&&!risky.test(act)&&!confidential.test(act))return attempt('request')
  if(usurp.test(act)||code==='identity'||code==='authority'&&!!act&&!indirect.test(s))return attempt('usurp')
  if((!act&&report.test(s)||indirect.test(s))&&(!('actionId' in reading)||!reading.actionId||reading.actionId==='observe'))return attempt('research',{person:undefined})
  if(/^(?:我|自己|臣妾)?(?:立刻|直接|现在|已经|被)?(?:成为|当上|升为|被封为|被册封为|晋为)/.test(s)||code==='major')return fail('你等了许久，司仪署送来的依旧是原先那份名册。传言没有得到印证，宫中一切照旧。')
  if(!act&&['outside','authority','locked'].includes(code??''))return attempt('research')
  if(exit.test(act)||code==='outside'&&!indirect.test(s)||place?.mapId==='outside'&&code==='locked')return attempt('out')
  if(/(?:偷偷|冒险|违令|擅自|私自).{0,4}(?:外出|跑出去|出去|出门)/.test(act))return attempt(confined?'defy':'intrude')
  const doctor='actionId' in reading&&reading.actionId==='medicine'
  const visit=/私会|密会|请安|侍寝|伴寝|面圣|游园/.test(act)||npc&&/去找/.test(act)&&!doctor
  if(confined&&(travel.test(act)||intrusion.test(act)||visit||code==='confined'||code==='place'||code==='locked'))return attempt('defy')
  if(intrusion.test(act)||code==='locked')return attempt('intrude')
  if(risky.test(act))return attempt('danger')
  if(snoop.test(act))return attempt('snoop')
  if(code==='time')return fail('你起身时才发现时机不对。'+issue!.reason+'等了好一阵，盼着的机会还是没来。')
  if(code==='unknown'||code==='absent')return fail('你托人按这个称呼去寻，等到回话时，仍没能找到要见的那个人。')
  if(code==='people')return attempt('social',{person:undefined})
  if(code==='item'){
    const item=mentionedItems(s)[0]
    const use=item&&useInfo(state,item.id)
    if(use&&!use.blocked&&/^(?:我|臣妾)?(?:想|要|决定|打算|准备)?使用(?:一下)?(?:背包(?:中|里)的?)?/.test(s))
      return {kind:'item',itemId:item.id}
    return fail('你把东西取出来端详了一阵，发觉这回派不上用场，又原样收好了。')
  }
  if(code==='price'){
    const price=offeredSilver(s)
    if(price&&Number.isSafeInteger(price)&&price<=state.player.silver)return attempt('pay',{price})
    return fail('你翻了翻荷包，没有付出银子，买卖也没谈成。')
  }
  if(code==='place'&&place&&place.unlocked&&place.mapId==='palace'){
    if(moveStatus(state).left===0)return fail('你托人来回问了两趟，今日的出入簿已经封存，只得留在原处。')
    return attempt('walk')
  }

  // 玩家已说清的常规动作优先。模型提议换人、换物、乱判或拒绝，均不改变玩家的选择。
  if(!('issue' in reading)){
    if(reading.actionId&&reading.actionId!=='observe'){
      const fixed=resolveIntent(state,reading)
      if(!('issue' in fixed)){
        if(fixed.actionId==='gift'&&!fixed.itemId&&!state.player.items.some(it=>it.qty>0&&ITEM_BY_ID[it.id]?.gift>0))
          return fail('你打开匣子，没找到一件能送出去的礼物。')
        return {kind:'card',focus,...fixed}
      }
      if((ACTION_BY_ID[reading.actionId]?.cost.silver??0)>state.player.silver)
        return fail('你把手头银子数了两遍，凑不齐所需的花费。此事没办成，银两也没有交出去。')
      if(reading.actionId==='probe')return attempt('research')
      if(['serve','petition','plead','affairs','audience'].includes(reading.actionId))return attempt('request')
      if(reading.actionId==='investigate'||reading.actionId==='plot')return attempt('snoop')
      if(reading.actionId==='gift')return fail('你备好礼物托人问了一趟，回来时东西仍好好地包着。这一回没能送出去。')
      if(reading.actionId==='medicine')return fail('你让人去请医官，等了一阵也没等到回话，伤病还得留心。')
      if(ACTION_BY_ID[reading.actionId]?.weekly)return fail('前一份记录还在册上。你又跑了一趟，也没能让人破例再办。')
    }
    if(reading.actionId==='observe'&&/静观其变|按兵不动/.test(s)&&state.world.slot<4)return {kind:'card',focus,actionId:'observe'}
  }
  if(confidential.test(s))return attempt('secret')
  if(code==='requirement'&&/陷害|构陷|栽赃/.test(s))return attempt('snoop')
  if(code==='requirement'&&/赠|送礼|送给/.test(s))return fail('礼物送到半路就被退回了。你收好原物，没有交付出去。')
  if(code==='stranger'||code==='requirement'||social.test(s)||/去见|拜访|拜见|串门|请安|求见|联系|聊天|交谈/.test(s))return attempt('social')
  if(excuse.test(act))return attempt('request')
  if(code==='claim')return fail('你把话说得很满，等到有人来回话，才知道这事还没有定论。')
  if(intelligence.test(s))return attempt('research')
  if(trade.test(s))return attempt('trade')
  if(physical.test(s))return attempt('exert')
  if(craft.test(s))return attempt('craft')
  if(/^(?:我|臣妾)?(?:想当|想成为|希望|担心|怀疑|问|说)/.test(s))return attempt('moment')
  if(model&&model.actionId==='attempt'&&model.style&&freeStyles.includes(model.style))return attempt(model.style)
  if(!('issue' in reading)&&!reading.actionId&&model&&model.actionId!=='observe'){
    const def=Object.hasOwn(ACTION_BY_ID,model.actionId)?ACTION_BY_ID[model.actionId]:undefined
    // 不让误分类的模型擅自花钱、选人、弹出无关菜单或发起密会。
    if(def&&!def.cost.silver&&!def.needsItem&&!def.lateNight&&!['study','affairs','audience','correspond','transcribe'].includes(def.id)
       &&(!def.target||reading.targetId)){
      const proposed=resolveIntent(state,reading,model)
      if(!('issue' in proposed))return {kind:'card',focus,...proposed}
    }
  }
  return attempt('moment')
}

