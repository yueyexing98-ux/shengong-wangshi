import type {ChatMessage, GameState, SceneMark, TurnFacts} from '../types'
import {SLOT_NAMES, weekOf, dateShort} from '../engine/state'

/** 时辰取自行动前。结算后的时辰是下一次可行动的时间。 */
export function sceneMark(before:GameState,facts:TurnFacts,key:string,targetId?:string):SceneMark{
  const world=before.world
  const id=targetId??({medicine:'shen_mobai',plead:'emperor',serve:'emperor',bribe:'lidequan'} as Record<string,string>)[key]
  const person=before.npcs.find(n=>n.id===id)?.name
  return {week:weekOf(world),slot:world.slot,location:world.location,person,key,
    headline:facts.headline,event:before.pendingEvent?.title}
}

export function latestProse(chat:ChatMessage[]){
  for(let i=chat.length-1;i>=0;i--)if(chat[i].role==='assistant'&&chat[i].content.trim())return chat[i]
}

export function stripBrief(text:string){
  return text.split('\n\n（你这一日：')[0].trim()
}

/** 兼容从旧的三段式记录继续游戏。 */
export function flowingText(text:string){
  return text.replace(/^ *【变化】\s*(?:无|暂无|无变化)[。.]? *$/gm,'')
    .replace(/^ *【(?:行动|变化|遭遇)】[ \t]*/gm,'').replace(/\n{3,}/g,'\n\n').trim()
}

export function continuityPrompt(chat:ChatMessage[],mark:SceneMark,now:GameState){
  const last=latestProse(chat)
  const prev=last?.scene
  const gap=prev?mark.week-prev.week:0
  const moved=prev&&mark.location!==prev.location
  const anchor=last?flowingText(stripBrief(last.content)).slice(-190):''
  const cues=[
    '【场景衔接】',
    '行动起点　第'+mark.week+'周 · '+SLOT_NAMES[mark.slot]+' · '+mark.location+(mark.person?'　交往对象 '+mark.person:''),
    prev?'前一幕　第'+prev.week+'周 · '+SLOT_NAMES[prev.slot]+' · '+prev.location+' · '+prev.headline:'',
    anchor?'上一幕收在（仅供承接，不照抄）'+anchor:'',
    moved?'玩家已从'+prev.location+'移到'+mark.location+'。以到达后的见闻接上，不让先前的人无故跟来。':'',
    gap>0?'已经跨周，接住前事余波。若上文已经写到本周，就从此处续起，不再推移日期。不能让上周的对话仍在继续。':'',
    mark.event?'正在处置「'+mark.event+'」。接住当事人的话和玩家已经选定的答复，写反应与结果。不要重新宣读来件。':'',
    !moved&&!gap&&prev&&!mark.event?(prev.person&&prev.person===mark.person?
      '同一人再开口，先接上回的话。若已经告辞，点明这回为何再见。不重复问候，也别让对方忘记刚说过的话。':
      prev.key===mark.key?'又做了一回同样的事。直接写这次做到哪里、与上回有何不同，不重复初次相见或初学的过程。':
      '同一周内，从上一幕末尾的物件、动作或在意的事自然转到此刻。没有关联就直接写新动作。'):'',
    weekOf(now.world)>mark.week?'结算跨到了第'+weekOf(now.world)+'周。先收住本次行动，再用一句说明时日过去。':'',
    now.pendingEvent?'下一件事仍待玩家处理，不能代答、预演结局或提前透露抉择。':''
  ]
  return cues.filter(Boolean).join('\n')
}

// 离线时也承接一件已发生的事。只取确实发生过的细节，避免给下一幕捏造人物与后果。
function fromPrevious(prev:SceneMark,last:string,mark:SceneMark){
  if(prev.location!==mark.location)return '从'+prev.location+'出来，一路到了'+mark.location+'。'
  if(prev.week!==mark.week||mark.event||mark.key==='endDay')return ''
  if(prev.key===mark.key){
    if(mark.key==='study')return '课簿又翻了一页。'
    if(mark.key==='affairs')return '案头还压着另一桩事。'
    if(mark.key==='observe')return '廊下又换了一拨人。'
    if(mark.key==='rest')return '门仍掩着。'
    if(mark.key==='bribe')return '又送了一封银子过去，这回连名帖都省了。'
    if(mark.key==='medicine')return '沈照白翻到刚才那页脉案，请你再伸一回手。'
    return ''
  }
  if(prev.person&&prev.person===mark.person&&prev.key==='greet'&&!last.includes('退下'))return '趁着还没告退，你又往前走了半步。'
  if(prev.key==='observe'&&last.includes('脚步声'))return mark.key==='bribe'?'等廊下那串脚步走远，你才唤了身边的宫人。':'院里的脚步声渐渐稀了，你这才从窗下起身。'
  if(prev.key==='bribe'&&last.includes('魏怀恩'))return mark.key==='medicine'?'送银的宫人刚回来，又领了差事去请医官。':'等到魏怀恩的回话，你才把银匣收回柜里。'
  if(prev.key==='affairs'&&last.includes('挂上招牌'))return '新铺的字号写在纸角，墨还未干。'
  if(prev.key==='charity')return '袖子上还留着佛前的檀香。'
  if(prev.key==='plead'&&last.includes('食盒'))return '那盅凉汤原封不动地撤了下去。'
  if(prev.key==='probe'&&last.includes('窗纸'))return '窗纸上的人影退开了，你才敢推窗透气。'
  if(prev.key==='investigate'&&last.includes('合上'))return '账册合上，桌沿还露着一角夹签。'
  if(prev.key==='perform'&&last.includes('琴声'))return '琴弦上的余音渐渐散了。'
  if(prev.key==='greet')return last.includes('说错')?'从殿里退出来，你才想好当时该怎么说。':'请过安，从殿里出来，廊下的风迎面吹来。'
  if(prev.key==='visit'&&last.includes('果子'))return '那碟果子的甜味还留在舌尖。'
  if(prev.key==='garden')return last.includes('账对不上')?'苑里听见的那句闲话还在耳边。':'出了曲芳苑，身后的脚步声渐渐远了。'
  if(prev.key==='medicine'&&last.includes('方子'))return '药方交给了宫人，医官也已告辞。'
  if(prev.key==='rest')return '再开门时，檐下的光影已挪了位置。'
  if(prev.key==='family'&&last.includes('信末'))return '家书叠回原来的折痕里。'
  if(prev.key==='study')return '合上课簿，手头便腾出了空。'
  if(prev.key==='audience')return '回信刚送走，砚里的墨还没干。'
  return ''
}

export function localScene(facts:TurnFacts,chat:ChatMessage[],mark:SceneMark,now:GameState){
  const last=latestProse(chat)
  const prev=last?.scene
  const before=last?stripBrief(last.content):''
  const lead=prev?fromPrevious(prev,before,mark):
    last?.variant==='opening'&&mark.week===1&&before.includes('风铃')?'风铃声歇了。':''
  const lines=facts.lines.filter(Boolean)
  if(lines.length&&lead&&mark.location===prev?.location&&prev.key==='observe'&&mark.key==='bribe')lines[0]=lines[0].replace('你托身边的宫人把','宫人领了吩咐，把')
  if(lines.length&&lead&&mark.location===prev?.location&&prev.key==='medicine'&&mark.key==='medicine'&&lines[0].startsWith('沈照白诊过脉'))lines[0]=lines[0].replace('沈照白诊过脉','这回诊过脉')
  if(mark.key==='endDay')lines.shift()
  if(mark.key==='observe'&&prev?.key==='observe'&&prev.week===mark.week&&prev.location===mark.location){
    lines.splice(0,2,['你没有动，只把窗纱挑开了一线。','这次你认出了其中一人的脚步，仍旧没有作声。','一声咳嗽从院外传来，很快又静下去。','灯影映在窗纸上，你看着它一点点短下去。'][mark.slot%4])
  }
  if(prev?.location===mark.location&&prev.key===mark.key&&['rest','bribe'].includes(mark.key)&&prev.week===mark.week&&lines.length>1&&before.includes(lines[0]))lines.shift()
  if(mark.key==='endDay'){
    const close=prev?.key==='study'?'课簿合上，灯也熄了。':prev?.key==='affairs'?'案上的文书拢作一叠，留待来日。':'掩上窗扇，院里渐渐静了。'
    lines.unshift(close)
  }
  if(weekOf(now.world)>mark.week){
    const place=now.world.location
    const date=dateShort(now.world)
    const next=now.pendingEvent
    const days=['几日过去，'+place+'的晨钟又响了。','再过几日，天刚亮，'+place+'已有人在走动。','到了'+date+'，你又在晨光里推开了窗。']
    const news=['几日后，一桩消息传进了'+place+'。',date+'一早，宫门刚开，消息便到了。','这一歇便是几日。再听到动静，已是'+date+'清晨。']
    lines.push((next?news:days)[mark.week%days.length])
  }
  if(lead)lines.unshift(lead)
  return lines.join('\n\n')||'这一阵便静静过去了。'
}

/** 课业、家事和请托直接更新本局。把这类变化与普通行动一样列在幕末。 */

const lessons:Record<string,string[]>={
  校读案卷:['两份供词摊在一处，你用朱笔圈出了日期相差的那一日。','你遮住卷末的批语，自己推了一遍案情，再与原判逐行对照。'],
  研习礼仪:['宫人捧来一盏满茶。你照着仪注屈膝，再起身，茶水恰好停在盏沿。','你把各宫的席签重新排过。这一回，连两位同阶的旧人也各得其位。'],
  盘点账册:['算盘拨到末一行，你在纸上落了个圆圈。收支终于相抵。','你把几张零散的收条按月排好，账页上的空缺便一一补齐了。'],
  旁听议事:['你坐在帘后，记下众人先后开口的次序。头一个点头的，竟是最后一个落印的。','散议后，你把各人说过的话一一对照，才听出几处弦外之音。'],
  临摹琴谱:['谱上两处勾挑总不顺手。你在案沿轻叩几遍，再落指时，曲子便接上了。','你把旧谱里漏下的一拍添上，轻轻哼了一遍，这才搁笔。'],
  练习骑术:['绕过场边第三根木桩时，你稍稍松了缰。马蹄稳稳踏过那道浅沟。','你没用人搀扶，自己踩镫上了马。跑完一圈，裙边沾着一层细沙。']
}
export function activityProse(text:string){
  const course=text.match(/^([^，]+)，(?:智商|情商|财商|权谋|技艺|武艺)(?:升至(\d+)|积累了两点经验)。/)
  const options=course&&lessons[course[1]]
  if(course&&options)return options[Number(course[2]??0)%options.length]
  return text.replace(/　[^　\n]+好感 -?\d+，信任 \d+。$/,'')
    .replace(/(?:家声升至|晋位值升至|亲近 )\d+。/g,'')
}
