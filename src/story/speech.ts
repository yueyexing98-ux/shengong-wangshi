import {playerTitle,rankDef} from '../engine/data/ranks'
/** 只在有说话人和发声线索时把引文从叙述中分出。旧存档、流式文本与新正文共用。 */
import type {GameState} from '../types'
import {fullName} from '../engine/state'
import cast from '../engine/data/cast.json'
import {roleOf} from '../engine/life'
import {known,personName} from '../engine/chronicle'

export interface Contact { id?:string; art?:number; name:string; title?:string }
export type Passage = { text:string; speaker?:Contact; unfinished?:boolean }

export function contactsOf(s:GameState):Contact[]{
  const byName = new Map<string,Contact>()
  for(const npc of s.npcs){
    if(npc.dynamic&&!npc.met)continue
    const addresses=npc.rank&&npc.role==='consort'?[npc.name[0]+rankDef(npc.rank).name,npc.title+(rankDef(npc.rank).level>=4?'娘娘':'小主')]:[]
    for(const name of [npc.title,npc.name,...addresses]){
      if(name.length>=2)byName.set(name,{name,art:roleOf(npc.id),id:npc.met?npc.id:undefined,title:npc.name===name?npc.title:undefined})
    }
  }
  // 未相遇的人仍可辨认台词，但没有通往未解锁档案的 id。
  for(const card of cast){
    if(card.r===0||(card.r===12&&s.player.creation?.originId==='foreign40'))continue
    const name=personName(s,card.r)
    const id=byName.get(name)?.id
    for(const alias of [name,card.job]){
      if(alias.length>=2&&!byName.has(alias))byName.set(alias,{name:alias,art:card.r,id})
    }
  }
  for(const child of s.player.children){
    if(child.name&&!byName.has(child.name))byName.set(child.name,{name:child.name,art:child.gender==='皇子'?15:16})
  }
  if(s.player.creation?.originId==='foreign40'){
    for(const name of ['父亲','父王'])byName.set(name,{name,art:35,id:byName.get('闻朔')?.id})
  }
  if(known(s,50))byName.set('旁支新帝',{name:'旁支新帝',art:50,title:'萧祈'})
  for(const [alias,title] of [['皇上','陛下'],['皇帝','陛下'],['圣上','陛下'],['天子','陛下'],['万岁爷','陛下'],
    ['太后娘娘','太后'],['皇后娘娘','皇后'],['婉嫔娘娘','婉嫔'],['慧妃娘娘','慧妃'],['谢嫔','婉嫔'],['柳妃','慧妃'],['沈太医','沈照白'],['魏公公','魏怀恩'],['顾侍卫','顾行舟'],
    ['兰常在','苏含烟'],['苏常在','苏含烟'],['棠答应','林棠儿'],['林答应','林棠儿'],['兰美人','苏含烟'],['棠才人','林棠儿'],['淳贵人娘娘','淳贵人'],['兰美人娘娘','苏含烟'],['棠才人娘娘','林棠儿'],['静照师太','明净'],['嫂嫂','程玉书'],['娘亲','母亲'],['阿娘','母亲'],
    ['承祐','兄长'],['阿棠','妹妹'],['叔衡','族长'],['沈院判','沈照白'],['郑御史','郑闻秋'],['陆大学士','陆廷衡'],['罗掌柜','罗金台'],['方师傅','方十娘'],
    ['陶医女','陶小满'],['宁王殿下','宁王'],['澜国国王','闻朔'],['澜王陛下','闻朔']]){
    if(!byName.has(alias))byName.set(alias,{name:alias,art:byName.get(title)?.art,id:byName.get(title)?.id})
  }
  if(known(s,50))byName.set('新帝',{name:'新帝',art:50,title:'萧祈'})
  // 玩家只有名与人物志全名相同时，保留对方的肖像。玩家仍能用全名或第一、二人称发言。
  for(const name of [s.player.name,fullName(s.player)])if(name.length>=2)byName.set(name,{id:'player',name})
  const title=playerTitle(s.player)
  if(!byName.has(title)||s.player.rank==='huanghou')byName.set(title,{id:'player',name:title})
  const given=s.player.given
  if(given?.length>=2&&!byName.has(given))byName.set(given,{id:'player',name:given})
  return [...byName.values()].sort((a,b)=>b.name.length-a.name.length)
}

const roles=['太医','宠妃','总管内侍','宫女','侍卫','内侍','嬷嬷','宫人','小内侍','小宫女','医官','女官','使臣','掌柜','宫婢','太后','皇后','陛下','兄长','母亲','妹妹','父亲']
const pronouns=['你','我','她','他']
const nonverbal=/(?:心(?:里|中|下|底)|暗忖|腹诽|心想|默念|暗想|心道|无声|并未|没有|没说|未曾|没敢|未敢|没能|不敢|未说出口|想起|回想|记得|曾经|从前|[当那]年|字条|纸[上背]|御批|信[里中末上]|来信|家书|手书|回笺|信笺|奏[折疏]|诏[书令]|[写题刻绣印]着|落款|匾额|书中|书上|古语|俗话|所谓|人称|名为|被称|传闻|传说|据说)/
const voice=/(?:开(?:了)?口(?:说道|道|说|问)?|发话|压低(?:了)?声音|打破(?:了)?沉默|声音(?:响起|传来)|补充|接着说|继续道|出声|低语|耳语|轻唤|叫住|叮嘱|嘱咐|提醒|吩咐|应声|回答|答复|解释|反问|喃喃(?:自语)?|嘀咕|接话|低吟|轻笑|叹息|道|喊|唤|问|答|说|回|应|[笑轻低问答叹言喊应喝说道回忙急声冷斥嗔缓]道)(?:了)?(?:你|我|他|她|众人|声|一声|一句|了声|了句|道|着)?[：:,，]?\s*$/u
const following=/^(?:[，,]\s*)?(?:(?:朝|对|向)(?:你|她|他)|在[你我他她]?(?:身后|身旁|耳边|门外|门口|窗下|廊下))?(?:[轻低缓小沉冷柔厉]声|笑着|低头|抬眼|轻轻|缓缓|忍不住|才|却|又|叹了口气，?|顿了顿，?){0,3}(?:开口|[笑问答叹回低轻说]道|道|说道?|问|答|反问|回答|应声|喃喃|嘱咐|提醒)(?=[了，。！?？：、\s]|$)/
const endsWithLabel=/(?:^|[\n。！？])[\t ]*([^：:，。！？\n]{1,14})[：:]\s*$/u
const stop=/[。！？；\n]/u
const quotePairs:Record<string,string>={'“':'”','「':'」','『':'』','"':'"'}
const marks=/[“”「」『』"]/g

function matchingEnd(source:string,start:number){
  const stack=[quotePairs[source[start]]]
  for(let i=start+1;i<source.length;i++){
    const ch=source[i]
    if(ch===stack.at(-1)){
      stack.pop()
      if(!stack.length)return i
    }else if(quotePairs[ch]){
      // 中文跨段引语可以每段只重开左引号，最后一段才收尾。
      if(stack.length===1&&ch===source[start]&&/\n[ \t　]*$/.test(source.slice(Math.max(start,i-12),i)))continue
      stack.push(quotePairs[ch])
    }
  }
  return -1
}
function resolveName(name:string,contacts:Contact[]):Contact|undefined{
  const found=contacts.find(c=>c.name===name)
  if(found)return found
  if(name==='你'||name==='我')return {id:'player',name:'你'}
  if(roles.includes(name)||pronouns.includes(name))return {name}
}

// 临时人物只认独立的发言题签。保留原称呼，不给无名路人关联在册人物。
const byRole=/^(?:[\p{Script=Han}]{1,8}的|[老小胖瘦高矮]|[青灰红白黑紫蓝绿黄][衣衫袍帽]|年轻|管事|领头|带班|当值|洒扫|守门|粗使){0,2}(?:婆子|婆婆|老妇人?|老妪|妇人|丫头|丫鬟|姑娘|少女|女子|少年|男子|汉子|老汉|小厮|仆妇|嬷嬷|宫女|宫人|宫婢|侍女|内侍|公公|太监|侍卫|太医|女官|管事|侍从|侍者|差役|伙计|车夫|摊主|商贩|书生|小童|孩童)$/u
const byTask=/^[\p{Script=Han}]{2,11}的$/u
function labelSpeaker(name:string,contacts:Contact[]){
  if(name==='人声')return {name}
  const known=resolveName(name,contacts)
  if(known)return known
  if(byRole.test(name))return {name}
  if(byTask.test(name)&&!/(?:说|问|答|写|念|题|刻|记|想|听见|看见|传来|留下|指|意思|内容|原话|声音|是)的$/.test(name))return {name}
}

// 只在这段正文里追踪叙述中的人物。玩家插话不会清掉对方，台词内部提到的人也不会加入场景。
const maleRoles=new Set([1,8,9,10,11,12,15,18,24,25,26,27,28,30,32,33,35,36,37,38,41,44,45,46,50])
function referenceOf(person:Contact){
  if(person.art&&person.art>100)return [1,3].includes((person.art-101)%6)?'他':'她'
  if(person.art)return maleRoles.has(person.art)?'他':'她'
  if(/(?:宫女|宫婢|嬷嬷|姑娘|丫鬟|丫头|侍女|女子|少女|婆子|婆婆|女官|妇人)$/.test(person.name))return '她'
  if(/(?:内侍|侍卫|公公|太监|小厮|男子|少年|老汉)$/.test(person.name))return '他'
}

const newScene=/^(?:次日|次晨|翌日|隔日|翌晨|第二日|第二天|几日后|数日后|转眼已|另一边|与此同时|回到|你回到|你离开|你走出|转场|【第.{1,6}周|[*—]{3})/
const gone=/^(?:已经|早已|早就|刚刚|也|先|随即|便|转身|终于|又|却)*(?:走远|走了|走后|走开|离去|告辞|告退|离开|离席|走出|退下|退了|出去了|退了出去|不在|没来|并未到|未到|还未到)/
const joint=/^(?:和|与|同|、|及|跟)(?:[\u4e00-\u9fff]{1,7})(?:一道|一同|两人|二人|并肩|都|一齐|一起|同时|相对|坐|站|进|来|对坐)/
const backgroundMention=/(?:想起|记起|提到|说起|据说|传闻|回忆|那封|信里|信上|梦见|听说|画中(?!故人))/
const personPrefix=/^(?:随后|随后又|随后便|而后|接下来|过了片刻|过了好一会儿|过了一会儿?|一会儿|紧接着|这才|这时|这回|半晌后?|片刻后|只听(?:见)?|只见|身旁的|门外的|一旁的|那位|那名|那|一位|一名|一个|忽听|倒是|却见|又听|临走时|随即|于是|接着|最后|终于|轮到|原来是|此时|身后传来|忽然|这时候|此刻|这会儿|偏偏|待到|眼看着|转头便见|原来|只余|只剩)+/u

const meeting=/^(?:[你我](?:(?:刚刚|刚|又|正|再度|再次|忽然|抬眼|回头|转身|便)?(?:见到|见着|见|向|朝|给|为|替|对|请|看着|看了看|望了望|望向|看向|转向|看见|迎上|同|与|问过|问|去见|遇上|遇见|碰见|陪着)|(?:刚|又)?把.{1,16}?(?:递给|端给|送给|交给))|见到|见|遇见|对面坐着的?是|站在.{1,8}的是|[^，。]{1,12}的(?:正)?是)/
const extraPerson=/^(?:[\u4e00-\u9fff]{1,6}的|小|老|年轻|青衣|当值|掌灯|提灯|守门)?(?:宫女|侍女|嬷嬷|宫婢|女官|姑娘|丫鬟|丫头|婆子|婆婆|内侍|侍卫|太监|公公|小厮|女子|男子|少女|少年)(?!的)/
// “婉嫔没接茶。半晌，才问你……”允许省去主语。不能凭场景目标认领来历不明的声音。
const unknownVoice=/(?:身后|耳边|门外|忽然|忽听|传来|听到|听见|只听|便听|又听).{0,8}(?:有人|旁人|陌生|一道声音|一个声音|一人|另一个人|一声)/
const continuedCue=/^(?:又|再|才|便|还|这才|终究|终于|忽然|低低地?|悄声|轻轻地?|慢慢地?|不紧不慢地?|缓缓|[轻低缓小沉冷柔厉]声|笑着|转头|转身|抬头|抬眼|开口|接着|接过话|半晌|停了停|逗留片刻|顿了顿|叹了口气|过了片刻|好一会儿|过了一会儿?|静了片刻|一时|片刻后)*$/u
function sceneVoices(contacts:Contact[],names:string[],target?:string){
  const current=new Map<string,Contact>()
  const track=(who:Contact)=>{
    const key=referenceOf(who)
    if(key)current.set(key,who)
  }
  const initial=target&&contacts.find(c=>c.name===target&&c.art)
  if(initial)track(initial)
  const observe=(narration:string)=>{
    // 这里只接收引语外的叙述。清除题字、信文、回想等夹在叙述里的短引文。
    const parts=narration.replace(/[“「『"][^”」』"\n]*[”」』"]/g,'').split(/[。！？；，,\n]/)
    let anchor:Contact|undefined
    for(const fragment of parts){
      const raw=fragment.trim()
      if(!raw)continue
      if(newScene.test(raw)){current.clear();anchor=undefined}
      const part=raw.replace(personPrefix,'').replace(/^[他她你我](?:身边|身旁|身后|跟前)的/,'')
      if(!part)continue
      if(backgroundMention.test(part.slice(0,8))){anchor=undefined;continue}
      const cue=part.replace(voice,'')
      if(continuedCue.test(cue))continue
      anchor=undefined
      if(/^[她他]/.test(part)){
        if(gone.test(part.slice(1)))current.delete(part[0])
        else if(!/^[她他](?:们|的)/.test(part))anchor=current.get(part[0])
        continue
      }
      const source=part.replace(meeting,'')
      const who=contacts.find(c=>source.startsWith(c.name)&&(c.art||c.id==='player'))
      const player=/^[你我](?!们)/.test(part)
      if(who){
        const rest=source.slice(who.name.length)
        if(/^(?:的|来信|写的|送来的|托人|让人传|那边传来|遣人|派人|口中|曾|当年|从前|那封|在信中)/.test(rest))continue
        if(who.id==='player'){anchor=who;continue}
        const ref=referenceOf(who)!
        if(gone.test(rest)){if(current.get(ref)?.art===who.art)current.delete(ref);continue}
        const address=rest.match(/^(?:对|朝|向|冲|跟|同|喊住|叫住|望向|转向|看着|拉住|迎上|迎向)/)
        if(address){
          const listener=contacts.find(c=>c.art&&rest.slice(address[0].length).startsWith(c.name))
          if(listener&&referenceOf(listener)===ref){current.delete(ref);anchor=who;continue}
        }
        if(joint.test(rest)){
          const other=contacts.find(c=>c.art&&rest.slice(1).startsWith(c.name))
          if(other&&referenceOf(other)===ref){current.delete(ref);continue}
          if(other)track(other)
        }
        track(who)
        anchor=player?resolveName(part[0],contacts):who
      }else{
        // 临时在场的人只阻止沿用同一性别的旧肖像，不擅自替路人取名。
        const extra=source.match(extraPerson)
        if(extra){const ref=referenceOf({name:extra[0]});if(ref)current.delete(ref)}
        if(player)anchor=resolveName(part[0],contacts)
      }
    }
    return anchor
  }
  return (before:string,speaker:Contact)=>{
    // 旧正文有时把“人声”也当作署名，只有前文明确写了谁开口时才认领。
    if(speaker.name==='人声'){
      before=before.replace(/(?:^|[\n。！？])[ \t　]*人声[：:]\s*$/u,'').trimEnd()
      const line=before.split(stop).at(-1)??''
      const cue=line.match(voice)
      if(cue&&!nonverbal.test(line)&&!written.test(line)){
        speaker=subjectOf(line.slice(0,cue.index),names,contacts)??speaker
      }
    }
    const anchor=observe(before)
    if(speaker.name==='她'||speaker.name==='他')return current.get(speaker.name)??speaker
    if(speaker.name==='人声'&&anchor&&voice.test(before.trimEnd())&&!unknownVoice.test(before.split(stop).at(-1)??''))return anchor
    track(speaker)
    return speaker
  }
}

function subjectOf(clause:string,names:string[],contacts:Contact[]){
  // 先找主语，防止把「太后对你说」「你朝皇后问」里的听者认成说话人。
  const parts=clause.split(/[，,]/).reverse()
  for(const part of parts){
    if(unknownVoice.test(part))return {name:'人声'}
    const subject=part.trim().replace(personPrefix,'')
    // “你听见顾行舟应了一声”里，开口的是顾行舟。
    const heard=subject.split(/(?:听到|听见|只听|(?:你|我|便|又|忽|却)听(?:到|见)?|传来|身边的|身后的|身旁的|跟前的)/).at(-1)
    if(heard&&heard!==subject){
      const source=names.find(n=>heard.startsWith(n))
      if(source)return resolveName(source,contacts)
    }
    const name=names.find(n=>subject.startsWith(n))
    if(name&&!/^(?:的(?!声音|嗓音)|们)/.test(subject.slice(name.length)))return resolveName(name,contacts)
    if(/^(?:向|对|朝|冲|跟|替|望着|看着|转向|朝着|面向)/.test(subject))continue
    // “屏风后，皇后说”之外的短地点前缀。
    const tail=names.find(n=>subject.endsWith(n)&&/旁|后|下|外|前|边|里的|处/.test(subject.slice(0,-n.length)))
    if(tail)return resolveName(tail,contacts)
  }
}

const qualifier=/^(?:这|那)?(?:一|两|二|三|四|五|六|七|八|九|十|几)?(?:个?字(?:样|迹)?|一词|一语|的字样|一书|的牌匾)/
const silent=/(?:并非|何曾|不曾|不是|没想|打算|正要|还没|准备|差点|险些|差点儿|不想|不愿|不必|路|街|河|公|官|知|味|隧|通|小|大|正|门|得|听|看|手|书|默|心|暗|想|念|写|记|自称|不肯|不能|尚未|没|未|传)$/
const written=/(?:写道|写下|题道|写有|题有|题着|镌着|印有|记载|摘录|书曰|心头|脑海|日记|信封|信件|信的内容|信的末尾|念头|想着|心声|想道|暗道|默想|口型|腹中|没有说出口|咽了回去|信中|信纸|纸条|字迹|抄录|抄着|遗笺|笔下|碑文|诗句|诗中|书名|落笔|手札|信上|牌上|扉页|梦中)/
const gesture=/(?:看向|望着|望向|看着|抬眼|抬头|抬眸|挑眉|转向|颔首|点了点头|摇了摇头|点头|摇头|福了福身|微笑|一笑|笑了|叹了|轻叹|拱手|躬身|行礼|唇动|启唇|张口|欠身|凑近|放下|停顿|顿了顿|停了停|让了让|沉吟|靠近|俯身|压低|声音|语气|语调|嗓音|声线|笑意)/
const nameStage=/[（(]([^（）()\n]{1,36})[）)]\s*[：:]\s*$/u
const continues=/^(?:她|他|又|再|便|才|接着|继续|转而|低声|补充|停了停|顿了顿|停了一瞬|缓了口气|沉吟片刻|说完|叹了口气|[，,。…：:\s])*$/u

function soundsSpoken(text:string){
  return /[。？！!?…]/.test(text)&&/(?:我|你|咱|您|朕|哀家|本宫|臣|奴婢|小人|妾身|陛下|娘娘|小君|大人|请|别|莫要|么|吗|吧|呢|呀|啊|罢|[？?!！])/.test(text)
}

function attribution(before:string,body:string,after:string,names:string[],contacts:Contact[],last?:Contact){
  const trimmed=before.trimEnd()
  const afterQuote=after.trimStart()
  const tail=afterQuote.replace(/^[，,]\s*/,'')
  if(qualifier.test(afterQuote)||/^(?:[，,]?是.{0,8}(?:写|题|刻|印)|[，,]?这句话.{0,8}(?:写|留在信|没说|藏在心))/.test(afterQuote))return
  // 先去掉冒号之后的空行。引用前的分句再长也不截断说话人。
  const clause=trimmed.replace(/[。！？；]+$/,'').split(stop).at(-1)?.trim()??''
  const lastPart=clause.split(/[，,]/).at(-1)?.trim()??''
  const spokenAfterAction=/^(?:这才|转身|抬头|才|又|便|笑着|轻声|低声|沉声|缓缓)*(?:开口|发话|问道|说道|笑道|吩咐|说[：:])/.test(lastPart)
  const context=spokenAfterAction?lastPart:clause
  if(nonverbal.test(context)||written.test(context))return

  const stage=trimmed.match(nameStage)
  const head=stage?trimmed.slice(0,stage.index)+ '：':trimmed
  const direct=head.match(endsWithLabel)
  if(direct){
    const name=direct[1].replace(/^(?:【|\*\*)|(?:】|\*\*)$/g,'').trim()
    const speaker=labelSpeaker(name,contacts)
    if(speaker){
      const start=head.length-direct[0].length+direct[0].indexOf(direct[1])
      return {speaker,remove:before.length-start,aside:stage?.[1]}
    }
  }

  const lead=clause.match(voice)
  if(!lead&&unknownVoice.test(clause)&&/一声[：:]$/.test(clause))return {speaker:{name:'人声'},remove:0}
  if(lead){
    const subject=clause.slice(0,lead.index)
    if(silent.test(subject)&&!resolveName(subject,contacts))return
    let speaker=subjectOf(subject,names,contacts)
    if(last&&!speaker&&continues.test(subject)&&continues.test(trimmed.slice(0,-clause.length)))speaker=last
    if(speaker){
      const simple=subject===speaker.name&&/^(?:说|说道|道)[：:]?$/.test(lead[0])
      return {speaker,remove:simple?before.length-trimmed.lastIndexOf(clause):0}
    }
    // 有发声动作但没有人名，保留独立对白，不擅自指认在场的人。
    if(/[：:]$/.test(clause)&&!lastPart.endsWith('之道：'))return {speaker:{name:'人声'},remove:0}
  }
  // “是吗？”皇后问。可以跨行倒推说话人。后面接冒号或新的引号时，是下一人开口。
  const who=names.find(n=>tail.startsWith(n)&&following.test(tail.slice(n.length)))
  if(who){
    const rest=tail.slice(who.length).replace(following,'')
    if(!/^[\s，,]*[：:“「『"]/.test(rest))return {speaker:resolveName(who,contacts)!,remove:0}
  }

  const spoken=soundsSpoken(body)
  if(last&&continues.test(before)&&/[。？！!?…]$/.test(body)){
    const self=body.match(/^(?:朕|哀家)/)?.[0]
    // 连续说话时，澜王和旁支新帝自称「朕」仍沿用上一句的身份。
    if(self==='朕'&&(last.art===35||last.art===50))return {speaker:last,remove:0}
    const ref=before.match(/[她他]/)?.[0]
    const speaker=self?resolveName(self==='朕'?'陛下':'太后',contacts):ref?{name:ref}:last
    if(speaker)return {speaker,remove:0}
  }
  // 引号独占一段，或紧随明确动作，兼容没有使用“说、道”的旧小说正文。
  const isolated=(!trimmed||/\n\s*$/.test(before)||/[。：！？:]$/.test(trimmed))&&
    (!afterQuote||/^\s*\n/.test(after)||/^[，。！？]/.test(afterQuote))
  const atLineStart=!trimmed||/\n\s*$/.test(before)
  const byAction=gesture.test(clause)&&(spoken||/[。？！!?…]$/.test(body))
  if((isolated||atLineStart||/[：:]$/.test(trimmed))&&(byAction||(spoken&&/[：:]$/.test(trimmed)))){
    const speaker=subjectOf(clause,names,contacts)
    if(speaker)return {speaker,remove:0}
  }
  if(spoken&&(isolated||atLineStart)&&body.length>=18&&!/[：:]$/.test(trimmed)){
    return {speaker:{name:'人声'},remove:0}
  }
}

// 兼容单独一行“姓名：台词”的回复，不把正文里的冒号当作开口。
const unquotedLabel=/^([^\s：:，。！？“「『"]{1,12})[：:][ \t　]*([^\n]+)/
export function splitProse(text:string,contacts:Contact[],streaming=false,target?:string):Passage[]{
  const names=[...new Set([...contacts.map(c=>c.name),...roles,...pronouns])].sort((a,b)=>b.length-a.length)
  const identify=sceneVoices(contacts,names,target)
  const out:Passage[]=[]
  let cursor=0
  let last:Contact|undefined
  const pushText=(part:string)=>{
    const prose=out.at(-1)?.speaker?part.replace(/^[，,。]/,''):part
    const body=prose.replace(/^\s*\n|\n\s*$/g,'')
    if(body.trim())out.push({text:body})
  }
  for(let i=0;i<text.length;i++){
    if(i===0||text[i-1]==='\n'){
      const line=text.slice(i).match(unquotedLabel)
      if(line){
        const speaker=labelSpeaker(line[1],contacts)
        const body=line[2].trim()
        if(speaker&&body&&!quotePairs[body[0]]&&soundsSpoken(body)&&!written.test(body)){
          const before=text.slice(cursor,i)
          pushText(before)
          last=identify(before,speaker)
          out.push({speaker:last,text:body})
          cursor=i+line[0].length
          i=cursor-1
          continue
        }
      }
    }
    if(!quotePairs[text[i]])continue
    const end=matchingEnd(text,i)
    const incomplete=end<0
    const body=text.slice(i+1,incomplete?text.length:end).trim()
    const before=text.slice(cursor,i)
    const attr=body&&attribution(before,body,incomplete?'':text.slice(end+1,end+96),names,contacts,last)
    if(incomplete){
      // 流式正文一旦认出发言人就显示框。破损的旧引文不能吞掉下一人的台词。
      if(!attr||(!streaming&&body.length<18)||/\n[ \t　]*[^\s，。：:]{1,12}[：:]\s*[“「『"]/.test(body))continue
    }
    if(attr){
      pushText(text.slice(cursor,i-attr.remove))
      if(attr.aside)pushText('（'+attr.aside+'）')
      const line=body.replace(/(\n[ \t　]*)([“「『])/g,(match,space,ch)=>ch===text[i]?space:match)
      last=identify(before,attr.speaker)
      out.push({text:line,speaker:last,unfinished:incomplete&&streaming})
      cursor=incomplete?text.length:end+1
    }
    if(incomplete)break
    i=end
  }
  pushText(text.slice(cursor))
  return out
}

/** 外侧用单层角引号，保留话里引用的原意。 */
export function quoted(text:string){
  let body=text.trim()
  while(quotePairs[body[0]]&&matchingEnd(body,0)===body.length-1)body=body.slice(1,-1).trim()
  let open=true
  return body.replace(marks,ch=>{
    if(ch!=='"')return quotePairs[ch]?'『':'』'
    open=!open
    return open?'『':'』'
  })
}

/** 私语本身有明确的发言人，舞台动作和回信的署名留在对白外。 */
export function whisperParts(text:string){
  return text.split(/(（[^（）]*）|\([^()]*\)|[^\n：]*在回笺上写道：|[^\n：]*亲笔回道：)/g)
    .filter(part=>part.trim()).map(part=>({
      aside:/^[（(]|(?:在回笺上写道|亲笔回道)：$/.test(part),
      text:part.trim()
    }))
}
