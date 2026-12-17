import type {SettingsState} from '../types'
import {chatCompletion, ReasoningOnlyError, ReplyError, type RequestOptions} from '../lib/openai'
import {bounded} from './modules'
import {perspective} from '../story/viewpoint'

export const words=(text:string)=>text.match(/[\p{Letter}\p{Number}]/gu)?.length??0

export function lengthGuide(settings:SettingsState){
  const {minChars:from,maxChars:to}=settings
  const target=Math.round((from+to)/2)
  return '完整正文要求 '+from+'-'+to+' 字。'+
    '建议本次写约 '+target+' 字，至少 '+from+' 字，不含标点空白。'+
    (target>=500?'重要处放慢。写清一句话怎样引出下句话，或一件事经谁的手、怎样办到了这一步。字数不够时补足遗漏的经过，不重复感叹和动作。':'')+
    '交稿前自行核对，不输出字数。'
}

export type Completion = {onRecover?:()=>void;recovered?:boolean;onExtend?:(count:number)=>void;extra?:'已停止补写'|'已补写'|'补写未返回新内容'|'补写失败'}
export function lengthReport(text:string,settings:SettingsState,completion:Completion){
  const count=words(text)
  const low=count<settings.minChars
  const note=low?' · 未达到最低 '+settings.minChars+' 字'+(settings.maxTokens<settings.minChars*2?'，请检查 token 上限':''):count>settings.maxChars?' · 超过目标上限':''
  return count+' 字'+(completion.recovered?' · 已自动重试一次':'')+(completion.extra?' · '+completion.extra:'')+note
}

function continuation(draft:string,more:string){
  const before=draft.trim(),after=more.trim().replace(/^【(?:续写|补写|正文)】\s*/,'')
  if(!after||/^[\[{]|^\x60\x60\x60/.test(after)||before.includes(after))return ''
  if(after.startsWith(before))return after.slice(before.length).trimStart()
  // 有些服务会先复述上一段，不能再次计入字数和记忆。
  for(let n=Math.min(before.length,after.length);n>=8;n--){
    if(before.endsWith(after.slice(0,n)))return after.slice(n).trimStart()
  }
  return after
}

// 只延长正文，不递归调用行动、判定、导演、记忆或存档。补写失败保留已读的第一稿。
export async function* storyStream(settings:SettingsState,messages:RequestOptions['messages'],signal:AbortSignal|undefined,completion:Completion){
  let draft=''
  let truncated=false
  for(let attempt=0;attempt<2;attempt++){
    const recovering=attempt===1
    if(signal?.aborted)return
    const request:RequestOptions={
      settings:recovering?{...settings,stream:!settings.stream}:settings,
      messages:recovering?messages.map((m,i)=>i===messages.length-1?
        {...m,content:m.content+'\n请直接在最终回复中写出故事正文，不附分析、提纲或说明。'}:m):messages,
      signal,recoverNarration:recovering,onTruncated:()=>{truncated=true},
    }
    try{
      // 改换传输方式以兼容只在某种模式返回正文的网关，仍尊重玩家的显示偏好。
      for await(const delta of chatCompletion(request)){
        if(signal?.aborted)return
        draft+=delta
        if(!recovering||settings.stream)yield delta
        if(draft.length>6000)break
      }
      if(recovering&&!settings.stream&&draft&&!signal?.aborted)yield draft
      break
    }catch(error){
      if(signal?.aborted)return
      if(!(error instanceof ReasoningOnlyError)||draft.trim())throw error
      if(recovering)throw new ReplyError('自动重试后仍未收到正文。'+error.message)
      draft=''
      completion.recovered=true
      completion.onRecover?.()
    }
  }
  if(draft.length>6000)return
  if(truncated)throw new ReplyError('正文达到 token 上限，已中断。请调高上限后重试')
  const done=words(draft)
  if(!settings.expandShort||signal?.aborted||!done||done>=settings.minChars||/^[\[{]|^\x60\x60\x60/.test(draft.trim()))return
  const need=settings.minChars-done,room=settings.maxChars-done
  const ask='刚才正文只有 '+done+' 字，未达到本幕最低要求。接着末句，写本次仍未交代清楚的经过或当事人随后的反应，补充 '+need+'-'+room+' 字，目标约 '+Math.round((need+room)/2)+' 字。不能复述上文、重新执行行动、引入新剧情、改变已确定的结果、代替玩家作答或越过下一次抉择。只输出能接在末句后的下文。现场对白另起一行标明发言人，写成姓名：「原话」。不要标题和说明。'+(settings.storyMode==='game'?'延续当前进度，结尾交代本次行动已有的结果和收获，已写清的内容不重复。':'')+perspective(settings.viewpoint)
  completion.onExtend?.(done)
  const next:RequestOptions['messages']=[...messages,{role:'assistant',content:draft},{role:'user',content:ask}]
  try{
    const more=await bounded(async child=>{
      let reply=''
      for await(const delta of chatCompletion({settings,messages:next,signal:child})){
        if(child.aborted)throw new DOMException('已停止','AbortError')
        reply+=delta
        if(reply.length+draft.length>6000)break
      }
      return continuation(draft,reply)
    },signal,60000)
    if(signal?.aborted){completion.extra='已停止补写';return}
    completion.extra=more?'已补写':'补写未返回新内容'
    if(more)yield (/[。！？…」”]$/.test(draft.trim())?'\n\n':'')+more
  }catch{
    completion.extra=signal?.aborted?'已停止补写':'补写失败'
  }
}
