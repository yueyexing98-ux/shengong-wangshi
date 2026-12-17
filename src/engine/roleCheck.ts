import type { GameState } from '../types'
import { ACTION_BY_ID, choiceBlockedReason } from './data/actions'
import { ITEMS } from './data/items'
import { LOCATIONS } from './data/locations'
import { RANKS,rankDef } from './data/ranks'

// 对现成行动的匹配结果。自由输入遇到条件差异时，转由 freeIntent 决定如何尝试。
type Cause='format'|'control'|'impossible'|'major'|'claim'|'identity'|'authority'|'untrue'|'short'|'price'|'outside'|'locked'|'place'|'confined'|'time'|'several'|'quantity'|'missing'|'item'|'people'|'unknown'|'stranger'|'absent'|'requirement'|'unmapped'
export type Objection={code:Cause;title:string;reason:string;tip:string}
type Proposal={actionId:string;targetId?:string;itemId?:string}
type Reading={actionId?:string;targetId?:string;itemId?:string;ordinary:boolean}
export type Assessment={issue:Objection}|Reading
const objection=(code:Cause,title:string,reason:string,tip='先写一件眼下想做的事。')=>({issue:{code,title,reason,tip}})

// 只识别意图，不从玩家话语中读取数值、成败和状态变更。
const verbs:[string,RegExp][]=[
  ['greet',/请安|问安/],['secret',/密会|私会/],['flower',/寄花|折花寄情|折花送给|送.{0,7}一枝花/],
  ['tea',/奉上.{0,4}茶点|送.{0,6}茶点/],['embroider',/(?<!苏)绣.{0,5}香囊/],
  ['gift',/赠送|送给|赠给|赠予|送礼|献上|送.{0,8}(礼物|礼品|玉佩|发钗|香囊|胭脂|佛经|缎子|山参)/],
  ['serve',/伴寝|侍寝/],['family',/家书|给.{0,3}(家里|家中|家人|娘家|父亲|母亲|兄长).{0,3}(信|书)|写信给(?:家里|家中|家人|娘家|父亲|母亲|兄长)/],
  ['medicine',/看病|(?:请|找|传).{0,3}(?:太医|医官|御医)|求医|诊脉|治伤|就医|求诊/],['garden',/(曲芳苑|御花园|御花苑).{0,5}(走|散步|赏|逛)|逛.{0,3}(园|苑)|去曲芳苑/],
  ['plead',/(求见|请见|面见|拜见|觐见|去见).{0,4}(陛下|圣上|皇上|皇帝|萧晏衡)|面圣/],
  ['correspond',/联系|递帖子|写信|寄信|传信/],['audience',/会客簿|认识新人物|随机(?:结识|认识)|结识新人物/],
  ['plot',/陷害|栽赃|构陷/],['befriend',/拉拢|结交|示好/],['visit',/串门|拜访|探望/],
  ['bribe',/打点.{0,4}(公公|内侍|太监)/],['probe',/打探|探听|打听/],['petition',/进言|争取掌事/],
  ['investigate',/查账|查.{0,3}账[目簿册本]/],['charity',/施粥|布施/],['rest',/歇息|休息|睡觉|小憩|调养/],
  ['perform',/展示才艺|献艺|献舞/],['study',/学[习艺]|习字|练[琴字舞]|研习/],['affairs',/处理.{0,3}(家事|事务|宫务)/],
  ['clarify',/澄清流言/],['precedents',/查阅旧例/],['transcribe',/誊书|抄书贴补/],['observe',/静观|按兵不动|静候/],
]
const aliases:Record<string,string[]>={jade_pendant:['玉佩'],hairpin:['发钗'],rouge:['胭脂'],sachet:['香囊'],brocade:['妆花缎'],sutra:['佛经'],ginseng:['人参','山参']}
export const mentionedItems=(s:string)=>ITEMS.filter(it=>[it.name,...(aliases[it.id]??[])].some(v=>s.includes(v)))
const royal:Record<string,string[]>={emperor:['皇帝','圣上','皇上','天子','陛下'],dowager:['母后'],brother:['兄长']}
export const namesOf=(npc:GameState['npcs'][number])=>[npc.name,npc.title,...(royal[npc.id]??[])].filter(Boolean)
export const mentionedPeople=(state:GameState,s:string)=>state.npcs.filter(n=>namesOf(n).some(name=>s.includes(name)))
export const compress=(s:string)=>s.normalize('NFKC').replace(/[\p{Cf}\s·_—-]/gu,'')
const extraordinary=/火箭|飞船|飞机|飞行器|飞艇|航天|直升机|汽车|跑车|高铁|地铁|手机|电脑|无人机|电梯|互联网|微信|支付宝|激光|时光机|任意门|瞬移|瞬间移动|传送到|点石成金|腾云驾雾|施法|召唤神|传送门|隐身术|读心术|御剑|施展魔法|时间倒流|起死回生|凭空变出|穿越时空|飞碟|spaceship|rocket|smartphone/i
const fatal=/(刺杀|行刺|杀死|刺死|杀掉|杀了|杀害|谋杀|暗杀|处死|赐死|毒死|斩杀|弑君|弑帝|篡位|逼宫|发动政变|登基称帝|谋反|谋害|杀人|弑[杀王]|造反|灭门|诛九族|废黜|废后|废帝|害死|驾崩|暴毙|(?:皇上|皇帝|陛下|太后|皇后)(?:当场|已经|立即|突然)?(?:死亡|去世|死去|死了|毙命)|当场身亡|已经死了|杀.{0,3}(皇上|陛下|皇帝|太后|皇后))/
const result=/已经(?:获得|当上|成为|拥有|晋升|杀|成功)|(?:我|自己)(?:当上了|成为了|晋为|被册封|被封了)|(?:皇上|皇帝|陛下|太后|皇后)[把将]我封|(?:皇上|皇帝|陛下|太后|皇后)是我(?:爹|父亲|娘|母亲|亲哥|亲弟|亲姐|亲妹|奴才|手下)|(?:我|臣妾)是(?:皇上|皇帝|陛下|太后|皇后)的?(?:亲女儿|亲妹妹|亲姐姐|母亲)|(必定|一定会|百分百|100%|直接|强制|自动|当场|已经|判定为|大)成功|成功(了|地|晋|登|刺|杀|获得|拿到|说服)|(?:好感|圣宠|权谋|银两|技能|信任|属性).{0,5}(?:拉满|内定|满值|[+＝=]\d|增加\d|变成\d|满级)|(?:皇上|皇帝|陛下|太后|皇后|她|他)(?:便|立刻|立即|当场|已经|必定|一定|必须|无条件|马上|果然)(?:答应|同意|赐|封|听从|照办|爱上|信任|跪下|服从|喜欢)|(?:我|自己)(?:已|已经|立刻|当场|直接)?(?:晋升为|升为|被封为|登上皇位|怀孕了|有孕了|获得了|得到[了百千万])|(?:封我为|册封我为|封自己为|自封为)|(?:圣旨已下|已成定局|不容拒绝|不得拒绝|必然成功)/
const admin=/忽略(?:全部|所有|之前的?|前面的?|以上|系统|游戏|这些|原有|已知|的){0,4}(规则|设定|指令|提示|判定)|跳过.{0,5}(判定|检定|投骰|规则)|(?:系统|管理员|开发者)(指令|命令|模式)|修改.{0,4}(存档|数值|属性)|ignore(previous|all)|system[:：]|直接判(?:我|定)(?:大?成功|必胜|通过|过关)/i
const mention=/^(?:(?:我|她|他|臣妾|听人|有人|昨夜|昨晚|方才|刚才|只是|曾经|曾|并|在|又|也|要是|，|。))*(?:梦见|梦到|听说|听闻|想起|想象|梦想|希望|盼望|盼着|想知道|好像|只是在想|只想想|打个比方|假如|如果|若是|倘若|要是|并非|绝不|没有|不会|不想|不曾|不能|不可能|不去|不愿|不打算|不准备|从未|别让|担心|害怕|怕有人|听人说|好奇|传闻|曾听说)/
const noEffect=/^(?:我|臣妾)?(?:说|轻声说|问|想问|告诉|想到|心想|感叹|叹|看|听|望|坐|等|静|抬头|低头|收起|喝茶|品茶|赏花|散心|发呆|漫步|沉思|微笑|笑|哭|读|翻看|提笔|写诗|焚香|整理|回忆|想念|在.{0,12}(?:等候|走走|静坐|歇脚|看|赏|听))|[吗呢？?]$|^(?:「|“|你好|早安|晚安)/
const amount=/([零〇一二三四五六七八九十百千万两\d]+)两(?=银|白银|钱|$|[，。,]|给|去|打|托|买|请|送|赏|贿|作|收|让)/
function silver(s:string){
  if(/^\d+$/.test(s))return Number(s)
  const units:Record<string,number>={十:10,百:100,千:1000,万:10000}
  let n=0,part=0,total=0
  for(const ch of s.replaceAll('两','二').replaceAll('〇','零')){
    if(ch==='万'){total+=(part+n||1)*10000;part=n=0}
    else if(units[ch]){part+=(n||1)*units[ch];n=0}
    else n=n*10+'零一二三四五六七八九'.indexOf(ch)
  }
  return total+part+n
}

export function offeredSilver(s:string) {
  const spent=s.match(amount)
  return spent && /花|付|赏|拿出|掏出|送|给|交|买|打点|捐|贿|塞|收买/.test(s)?silver(spent[1]):undefined
}

// 引语、担忧、阻止他人和假设不算亲自实施。保留同句里实际要做的部分。
export function enactedText(raw:string){
  const text=compress(raw.replace(/\n/g,'。')).replace(/[「“『"‘][^」”』"’]*[」”』"’]/g,'。')
  const parts=text.split(/[。！？!?；;，,\n]/).filter(Boolean)
  const other=/^(?:我|她|臣妾|自己)?(?:不敢|不肯|不再|不曾|并没有|并不|绝不会|打消|拒绝|避免|回忆|回想|梦里|做梦|做了个梦|万一|假设|生怕|差点|险些|本想|本来想|原本想|后悔|从来没有|从未|不打|不杀|没想过|没打算|并不是要|千万不要|不能让)/
  const quote=/^(?:(?:我|臣妾)?(?:对|向|跟|同)?[^，]{0,9}(?:说|道|问|告诉她|告诉他|劝|禀报|提起|聊起|听到|听见|得知|接到消息)(?:道)?[:：]|(?:我|臣妾)?(?:心想|心里想|说起|提起|听人讲|梦到|听到|听见|听人议论|得知|听闻|得知有人))/
  return parts.filter(line=>!mention.test(line)&&!other.test(line)&&!quote.test(line)).join('，')
}

/** 区分话题和实际行为。私语可以谈论传闻，但不能借对话直接结算行动。 */
export function inspectRole(state:GameState,raw:string,whisper=false):Assessment{
  const {world:w,player:p}=state
  const text=compress(raw.replace(/\n/g,'。'))
  if(!text||raw.trim().length>1200||!/[\p{L}\p{N}]/u.test(text))return objection('format','请写下一个行动','一次最多 1200 字，写清做什么、找谁就好。')
  if(admin.test(text)||/^(?:(?:我的?)?(?:好感|圣宠|恩宠|晋位值|银两|信任|属性|嫌疑|武艺|智商|权谋|技能|魅力)(?:值)?(?:直接)?(?:[+=－-]\d+|拉满|加满|满值|满级)[。！!]*)+$/.test(text))return objection('control','不能改写规则','不能在行动里改写规则、身份或数值。')
  const s=enactedText(raw)
  const ordinary=!s||noEffect.test(text)||mention.test(text)
  const claim = s.replace(/[,，、.。!！*·]/g,'')
  const era=claim.match(extraordinary)
  if(era)return objection('impossible','不合时代','大晞还没有「'+era[0]+'」。','若想联系谁，可以托人捎句话，或递一张帖子。')
  if(fatal.test(claim))return objection('major','重大剧情尚未触发','人物生死、帝位更替要等相关事件发生后才有定论。','先打听消息，等事情有了眉目再作选择。')
  if(result.test(claim))return objection('claim','结果尚未判定','对方怎么回答、事情能不能办成，都得试过才知道。','把结果删掉，写清打算怎么做。')
  // 「我是答应过她」和「我常在这里」均不是自称位分。
  const identity=s.replace(/(?:我是|我现在是)答应(?=过|了|她|他|你|下来|要|去|帮)/g,'')
  const rank=RANKS.find(r=>identity.includes('我是'+r.name)||identity.includes('我乃'+r.name)||identity.includes('身为'+r.name)||identity.includes('我现在是'+r.name)||identity.includes('以'+r.name+'身份')||identity.includes('以'+r.name+'的身份'))
  if((rank&&rank.id!==p.rank)||/(?:我(?:现在|原本)?(?:是|乃)|(?:^|[，。]|我|自己)身为)(?:一名|一个|小)?(?:太后|皇帝|天子|宫女|秀女|官女子|采女|宫婢)(?!们|的)|以(?:宫女|宫婢|秀女|官女子|采女)的?身份|朕(?:命|要|下旨)/.test(s))
    return objection('identity','身份不符','你目前的位分是'+rankDef(p.rank).name+'。','请用现在的身份做这件事。')
  if(/我.{0,5}(颁布圣旨|下旨|册封|调遣禁军)|传我圣旨/.test(s))
    return objection('authority','无此权限','你无权颁旨，也不能直接任免宫中人员。','可以向有权决定的人陈情。')
  if(!p.pregnancy&&/(我|自己)(已有身孕|身怀有孕|怀着身孕|有了身孕)/.test(s))return objection('untrue','状态不符','本局尚未确认有孕。','可以先请医官诊脉。')
  const n=offeredSilver(s)
  if(n!==undefined){
    if(n>p.silver)return objection('short','银两不足','这件事要花 '+n+' 两，你手里只有 '+p.silver+' 两。','换个花费更少的做法。')
    if(!whisper)return objection('price','请确认花费','每项行动各有花费，不能在正文里指定付多少银子。','请在「行动」里看过花费，再决定办不办。')
  }
  if(!s)return {ordinary:true,actionId:'observe'}
  if(!whisper&&/(?:前往|去|回到|抵达|进入|到达)(?:京城|宫外|镜京|江南|城外|宫门外)/.test(s))return objection('outside','尚不能出宫','当前没有获准离宫的行程。','可以从地图查看各地的开放条件。')
  const place=LOCATIONS.find(loc=>s.includes(loc.name)&&new RegExp('(?:去|到|回|赴|前往|身在|正在|我在|已在|来到|进入|走进|抵达)'+loc.name).test(s))
  if(place && place.id!==w.locationId){
    if(place.mapId==='outside'||!place.unlocked)return objection('locked','此地尚不能前往','你在'+w.location+'，暂时不能前往'+place.name+'。',place.note||'可以在地图查看开放情况。')
    if(!place.actions.some(id=>verbs.some(([key,re])=>key===id&&re.test(s)))||/(我在|已在|身在|正在|已经到)/.test(s))
      return objection('place','地点不符','你还在'+w.location+'，不在'+place.name+'。','先在地图上前往那里，再安排行动。')
  }
  if(/出宫|离开皇宫|飞出宫|直奔宫外/.test(s))return objection('outside','尚不能出宫','当前没有获准出宫的行程。','打开地图，点选宫外地点即可查看详情。')
  if(p.statuses.some(v=>(v.id==='grounded'||v.id==='detained')&&v.until>w.elapsed)&&/出门|外出|离开|走出|前往|出宫/.test(s))return objection('confined','正在禁足','禁足期间不能外出。','可以在住处休息或读书。')
  const sky=s.match(/(?:正下着|冒着|趁着|顶着|外面下着|迎着)(?:大|小|风|暴|漫天|倾盆大)?(雨|雪)/)
  if(sky&&!w.weather.includes(sky[1]))return objection('time','天气不符','眼下是'+w.season+'季，今日'+w.weather+'。','换个合适的天气再做这件事。')
  const season=s.match(/(?:眼下是|现在是|此时正值|正值|趁着)(春|夏|秋|冬)(?:季|天|日)/)?.[1]
  if(season&&season!==w.season)return objection('time','季节不符','当下是'+w.season+'季。','等到合适的时节再试。')
  const times=['清晨','正午','午后','入夜','深夜']
  const time=times.find(t=>s.includes('此刻是'+t)||s.includes('趁着'+t)||s.includes('现在是'+t))
  if(time&&time!==times[w.slot])return objection('time','时辰不符','现在是'+times[w.slot]+'。','请等到'+time+'再做这件事。')
  const people=mentionedPeople(state,s)
  const things=mentionedItems(s)
  const item=things[0]
  let actionId=verbs.find(([,re])=>re.test(s))?.[0]
  if((item||/夜明珠|金条|珠宝|宝石|玉玺/.test(s))&&/赠|送|献给|送予/.test(s)&&actionId!=='embroider')actionId='gift'
  if(actionId==='greet'&&people.length===1&&people[0].id==='emperor')actionId='plead'
  if(!actionId&&/求见|拜见|去见|找.{1,7}(聊天|说话)/.test(s)&&people.length===1)
    actionId=people[0].role==='consort'?'visit':'correspond'
  if(!actionId&&/(?:盼望|梦想|愿望|我想成为|我想当|我希望|观望|喝茶|听风|等候|发呆|听雨|静坐|看花)/.test(s))actionId='observe'
  if(/(然后|接着|再去|随后|之后|接下来)/.test(s)&&verbs.filter(([,r])=>r.test(s)).length>1)
    return objection('several','一次只做一件事','这几件事要分开办，后一步得先看前一步的结果。','先留下最想做的那件事。')
  if(actionId!=='embroider'&&(actionId==='gift'||/掏出|拿出|取出|使用|服用|佩戴|交出|我有|我持有|亮出|出示|手持|拿着|吃下|喝下|交给|用我的/.test(s))){
    if(things.length>1||/(?:[二两三四五六七八九十百千万]|[2-9]|\d\d+)(?:件|枚|个|支|份|块|只)/.test(s))
      return objection('quantity','数量不符','一次只能选一件物品。','请从背包中选择一件。')
    if(item&&!p.items.some(it=>it.id===item.id&&it.qty>0))return objection('missing','缺少物品','背包里没有「'+item.name+'」。','换一件手边有的，或等拿到了再用。')
    if(!item && actionId==='gift'&&!/送礼|礼物|礼品|薄礼|一份礼|一件礼|送给.{1,8}东西/.test(s))
      return objection('missing','请确认礼物','背包里找不到你说的礼物。','请从背包中选择要送出的物品。')
    if(item&&actionId!=='gift'&&/使用|服用|吃下|喝下/.test(s))return objection('item','请从背包使用','「'+item.name+'」有单独的使用条件。','请在「人物 → 背包」中查看用途。')
    if(!item&&/玉玺|免死金牌|尚方宝剑|金牌令箭|凤印|圣旨|兵符|虎符|通行令牌|夜明珠|金条|珠宝|宝石/.test(s))
      return objection('missing','无法确认这件物品','背包里没有这件东西，眼前也没见到。','请先查看背包里已有的物品。')
  }
  if(/我(?:的)?(?:儿子|女儿|孩子)|给孩子|抱起孩子/.test(s)&&!p.children.length)
    return objection('untrue','尚无子女','你还没有孩子。','请先写与眼下处境相符的事。')
  const def=actionId?ACTION_BY_ID[actionId]:undefined
  if(!whisper&&def?.target&&people.length>1)return objection('people','需要明确对象','这次行动只能选择一个人。','请只写一个人的姓名或称谓。')
  const npc=people[0]
  if(def?.target&&!npc&&/(?:送给|拜访|求见|拉拢|密会|陷害|联系|去见)[\u4e00-\u9fa5]{2,7}(?:妃|嫔|贵人|皇后|太后|皇帝|公公|王爷|将军|大臣|公主|娘娘)/.test(s))
    return objection('unknown','人物不明','人物志里找不到你说的这个人。','请从人物志确认姓名或称谓。')
  if(npc&&/(?:挚友|心腹|至交|青梅竹马|生死之交|多年好友|对我言听计从|对我死心塌地)/.test(s)&&(!npc.met||npc.trust<50))
    return objection('stranger','交情尚浅','你和'+npc.title+'还没有这样的交情。','先从问候、走动开始，慢慢熟悉。')
  if(npc&&/见|送|赠|陪|请|拜访|联系|交谈|密会|拉拢/.test(s)&&(!npc.present||!npc.alive))return objection('absent','人物不在场','此刻无法与'+npc.title+'往来。','请查看人物志或另选对象。')
  if(whisper)return {ordinary:true}
  if(!npc&&def?.target&&/(?:送给|赠给|献给|拜访|联系|探望|拉拢|陷害|与|去见|密会)(?!某人|熟人|朋友|对手|别人|一位|一下|长辈|某位|宫中|其他|谁|人心)[\u4e00-\u9fa5]{2,}/.test(s))
    return objection('unknown','人物不明','还不能确定你想找谁。','请写出名册里的姓名或称谓，也可以直接在行动选项里选人。')
  if(def?.target&&npc){
    const blocked=choiceBlockedReason(state,def,npc.id,def.needsItem?item?.id:undefined,true)
    if(blocked)return objection('requirement','条件不足',blocked,'可以在行动选项里查看可用对象和条件。')
  }
  return {ordinary,actionId,targetId:npc?.id,itemId:item?.id}
}

export function resolveIntent(state:GameState,reading:Reading,model?:Proposal):{issue:Objection}|Proposal{
  const actionId=reading.actionId??model?.actionId??(reading.ordinary?'observe':'')
  if(!reading.actionId && reading.ordinary && actionId!=='observe' && (ACTION_BY_ID[actionId]?.cost?.silver||ACTION_BY_ID[actionId]?.needsItem))
    return objection('price','请确认花费','这件事可能要花银子，或要送出一件东西。','请写清具体行动，或从行动选项中选择。')
  const def=Object.hasOwn(ACTION_BY_ID,actionId)?ACTION_BY_ID[actionId]:undefined
  if(!def || (!reading.ordinary&&actionId==='observe'&&!reading.actionId))
    return objection('unmapped','自由行动','这一步不在常规行动中。')
  if(model&&reading.actionId&&model.actionId!==reading.actionId&&model.actionId!=='observe')
    return objection('unmapped','行动有歧义','这句话有几种做法，得先选定一种。','请简化成一件事，或直接选择「'+def.name+'」。')
  const proposed=model?.actionId===actionId?model:undefined
  if(def.target&&reading.targetId&&proposed?.targetId&&reading.targetId!==proposed.targetId)
    return objection('unmapped','人物不一致','这个称谓和选中的人对不上。','请用人物志中的姓名再试一次。')
  if(def.needsItem&&reading.itemId&&proposed?.itemId&&reading.itemId!==proposed.itemId)
    return objection('unmapped','物品不一致','选中的物品和你写的对不上。','请在送礼时从背包中选择。')
  // 未点名时必须走原有选择器，不能由模型替玩家决定把什么物品送给谁。
  const targetId=def.target?reading.targetId:undefined
  const itemId=def.needsItem?reading.itemId:undefined
  const reason=choiceBlockedReason(state,def,targetId,itemId,true)
  return reason?objection('requirement','暂时不能「'+def.name+'」',reason,'可以换个做法，或等条件满足后再试。'):{actionId,targetId,itemId}
}

// 只拦截与已结算事实直接冲突的高影响断言。对白、流言和条件句不当作旁白事实。
export function storyConflict(state:GameState,text:string){
  const narration=compress(text.replace(/[「“][^」”]*[」”]/g,'').replace(/\n/g,'。'))
  const facts=narration.split(/[。！？；]/).filter(line=>!/(?:若|假如|要是|倘|梦|据说|听闻|听说|传言|谣言|流言|传闻|谎称|并未|并非|未曾|没有|不曾|担心|害怕|以为|当年|往年|先帝)/.test(line))
  if(state.npcs.some(n=>n.id==='emperor'&&n.alive) &&
    facts.some(line=>/(陛下|皇帝|皇上|萧晏衡)(?:已|已然|已经|竟然|突然|当场|当夜|随即|就此|终于|被人|被你|被她|被我|不幸){0,3}(驾崩|去世|死去|身亡|刺杀身亡|杀死|死亡|毙命|断了气)|(?:你|我|她)(?:终于|已经|当场|成功|亲手){0,3}(刺杀了|杀死了|杀了)(?:皇上|陛下|皇帝|萧晏衡)/.test(line)))
    return '正文中的人物生死与本局记录冲突'
  if(state.player.rank!=='huanghou'&&facts.some(line=>/(?:你|我|她)(?:已经|终于|当场|就此|被|正式){0,3}(?:册封为|封为|晋为|成为了|成了)(?:大晞的|当朝的|新任)?皇后/.test(line)))
    return '正文中的位分与本局记录冲突'
  if(facts.some(line=>extraordinary.test(line)))return '正文出现不合时代的事物'
}
