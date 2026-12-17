import type { GameState, SettingsState } from '../types'
import { chatCompletion } from '../lib/openai'
import { perspective } from '../story/viewpoint'
import { cnNumber } from '../engine/numerals'
import { rankDef } from '../engine/data/ranks'
import { openingMessages, openingLength, openingMin, openingMax } from './narrate'
import { bounded } from './modules'
import { words } from './storyLength'

// 新稿按自然段排版。兼容旧提示词留下的分节标记，保留同一经历内部的转场。
function clean(raw:string) {
  const source=raw.replace(/\r/g,'').replace(/【[^】]*$/,'').trim()
  if(!source||/^[{\[]|^\x60\x60\x60/.test(source))return ''
  return source.replace(/【(?:出身|天赋|技能|入宫|志向)】[：:]?/g,'\n')
    .split(/\n+/).map(line=>line.trim().replace(/^第[一二三四五六七八九十0-9]+段[：:、]?\s*/,''))
    .filter(Boolean).join('\n\n')
}

export function parseOpening(raw:string,location:string,partial=false):string {
  const text=clean(raw)
  if(partial){
    let count=0
    for(const match of text.matchAll(/[\p{Letter}\p{Number}]/gu)){
      if(++count>openingMax)return text.slice(0,match.index)
    }
    return text
  }
  const length=words(text)
  if(length<openingMin||length>openingMax)return ''
  if(!text.includes(location))return ''
  return text
}

// 容许把获选写成一个动作，例如留下名牌、点朱或议定婚事。
const admission=/选|择|留.{0,8}(牌|名|帖|人|下)|点.{0,5}(名|朱|中)|圈.{0,6}(名|字)|朱笔|朱点|中意|看中|相中|举荐|推荐|入册|录用|奉召|诏|旨|赐婚|议亲|婚书|联姻|和亲|婚盟|册封|没入|征召|报.{0,3}名|入了.{0,4}眼/
function checkedOpening(raw:string,state:GameState){
  const text=parseOpening(raw,state.world.location)
  if(!text)return ''
  if(!admission.test(text))return ''
  if(state.player.creation?.originId==='foreign40'&&(!/婚|嫁|和亲|议亲|联姻/.test(text)||/选秀|复选|殿选/.test(text)))return ''
  const {name,age,rank}=state.player
  if(/(?:我|你|她|自己)(?:初入宫|入宫时|进宫后|入宫|进宫)?(?:只|还|曾)?(?:是|做了|成了|当了|被分作|被选为|被派作|被派去做|被送入宫中为|入宫为|被没入宫中为)(?:一名|一个|小)?(?:宫女|官女子|采女|宫婢|婢)/.test(text))return ''
  const ageText=new RegExp('(?:'+age+'|'+cnNumber(age)+')\\s*(?:周?岁|載|载|年华)')
  return text.includes(name)&&ageText.test(text)&&text.includes(rankDef(rank).name)?text:''
}

export async function writeOpening(state:GameState,settings:SettingsState,signal:AbortSignal,
  onRevise:()=>void,preview:(draft:string)=>void) {
  const messages=openingMessages(state,settings)
  const location=state.world.location
  let raw='',truncated=false
  for await(const delta of chatCompletion({settings,messages,signal,onTruncated:()=>{truncated=true}})){
    if(signal.aborted)throw new DOMException('停止','AbortError')
    raw+=delta
    if(raw.length>6000)throw new Error('开场过长')
    const reading=parseOpening(raw,location,true)
    if(reading)preview(reading)
  }
  if(signal.aborted)throw new DOMException('停止','AbortError')
  const first=truncated?'':checkedOpening(raw,state)
  if(first||!raw.trim()||!settings.expandShort)return first
  onRevise()
  const length=words(clean(raw))
  const issue=truncated?'初稿未写完':length>openingMax?'全文'+length+'字，需精简':
    length<openingMin?'全文'+length+'字，需补足':'请核对入宫资料和获选经过'
  const ask=issue+'。'+openingLength+
    '保留初稿里合乎名册的事。篇幅不足就补一段具体经历，过长先删重复的解释。家庭出身、天赋带来的改变、学艺缘由和入宫志向可交织来写。说清为什么进宫、如何被选上或议定和亲，自然带出全名、年龄（用岁）和入宫位分，写到她抵达'+location+'，让人读出她对往后日子的期待或迟疑。情节和写法由你构思。只交付修订后的完整开篇。'+perspective(settings.viewpoint)
  return bounded(async child=>{
    let reply='',cut=false
    for await(const chunk of chatCompletion({settings,signal:child,onTruncated:()=>{cut=true},messages:[...messages,{role:'assistant',content:raw},{role:'user',content:ask}]})){
      if(child.aborted||reply.length+chunk.length>6000)return ''
      reply+=chunk
    }
    return child.aborted||cut?'':checkedOpening(reply,state)
  },signal,60000)
}
