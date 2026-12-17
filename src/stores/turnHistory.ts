import type { ChatMessage, GameState } from '../types'
import type { NarrateInput } from '../ai/narrate'
import type { Memory } from '../story/archive'
import { localReview, settleDirection } from '../story/director'
import { localQuote } from '../story/memory'
import { localDigest } from '../ai/evolution'
import { KEYS, loadJSON, removeKey, saveJSON } from '../lib/storage'
import { isValidSave } from '../lib/saveAdapter'

// 仅保存这一幕的已知事实。重试时始终读当前模型设置，不保存密钥、请求体或模型配置。
type SceneInput = Omit<NarrateInput,'state'|'chat'|'onRecall'>
export type TurnFrame = {
  before: GameState
  userId: string
  length: number
  prefix: ChatMessage[]
  input?: SceneInput
  scene: Memory
  receipt?: ChatMessage
  world: GameState['world']
}
export type Trail = { steps: TurnFrame[]; staged?: GameState }
export const emptyTrail:Trail={steps:[]}

export function previousMessages(frame:TurnFrame,chat:ChatMessage[]){
  const index=chat.findIndex(m=>m.role==='user'&&m.id===frame.userId)
  const missing=frame.length-index
  if(index<0||missing<0||missing>frame.prefix.length)return null
  return [...frame.prefix.slice(0,missing),...chat.slice(0,index)]
}

export function currentFrame(trail:Trail,chat:ChatMessage[]){
  const last=trail.steps.at(-1)
  return last&&chat.slice(-4).reverse().find(m=>m.role==='user')?.id===last.userId ? last : undefined
}

// 只重写最新一幕。必须能还原行动前的对话，不能把旧回复当成新一轮历史。
export function canRetryReply(chat:ChatMessage[],frame?:TurnFrame){
  if(chat.length===1 && chat[0].variant==='opening')return true
  if(!frame?.input)return false
  return chat.slice(-4).reverse().find(m=>m.role==='user')?.id===frame.userId
}

// 独立于存档，存储不足时先舍弃较老的撤销记录。每次对话最多挤出 4 条旧消息。
export function writeTrail(trail:Trail){
  if(!trail.staged&&!trail.steps.length){removeKey(KEYS.snapshots);return}
  const steps:TurnFrame[]=[]
  let size=0
  for(const step of [...trail.steps].reverse()){
    size+=JSON.stringify(step).length
    if(steps.length&&size>750000)break
    steps.unshift(step)
  }
  while(steps.length||trail.staged){
    if(saveJSON(KEYS.snapshots,{steps,staged:trail.staged}))return
    if(!steps.length)break
    steps.shift()
  }
  removeKey(KEYS.snapshots)
}

export function readTrail(state:GameState,chat:ChatMessage[]):Trail{
  const trail=loadJSON<Trail|null>(KEYS.snapshots,null)
  if(!trail||!Array.isArray(trail.steps)||trail.steps.length>5)return emptyTrail
  const valid=(s:GameState)=>s?.meta?.saveId===state.meta.saveId&&s.story&&isValidSave({state:s,chat:[],schemaVersion:1})
  if(trail.staged&&(!state.pendingEvent?.lead||!valid(trail.staged)))return emptyTrail
  let messages=chat
  for(const step of [...trail.steps].reverse()){
    if(!step||!valid(step.before)||!Array.isArray(step.prefix)||!step.scene||!step.world)return emptyTrail
    const previous=previousMessages(step,messages)
    if(!previous)return emptyTrail
    messages=previous
  }
  return trail
}

// 保留之后的私聊、手动置顶、见闻及全部数值。只替换该幕引文与线索记录，旧稿不再进入摘要。
export function revisedStory(state:GameState,frame:TurnFrame,text:string){
  const {scene,before,input}=frame
  const old=before.story
  const book=state.story
  const entry={...scene,quote:localQuote(text)}
  const memories=book.memories.map(m=>m.id===scene.id?{...m,quote:entry.quote}:m)
  let story={...book,memories,digest:old.digest}
  if(input?.direction){
    const rejected=new Set(book.plans.filter(p=>p.status==='已拒绝').map(p=>p.id))
    const prior={...story,sequence:scene.id,plans:old.plans,receipts:old.receipts}
    const reviewed=settleDirection({...state,story:prior},entry,input.direction,localReview(input.direction,text),'本地')
    const plans=reviewed.plans.map(p=>rejected.has(p.id)?{...p,status:'已拒绝' as const}:p)
    story={...story,plans,receipts:reviewed.receipts}
  }
  return {...story,digest:localDigest(story)}
}
