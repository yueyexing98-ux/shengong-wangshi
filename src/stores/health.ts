import { create } from 'zustand'
import { ReplyError } from '../lib/openai'
import type { ModuleKey } from '../types'

export const moduleNames = {
  main: '正文叙事', actions: '行动推演', dice: '成败判定', memory: '记忆总结', world: '世界演化',
  npc:'人物行动', news:'双周见闻', intent: '角色与行动核对', director: '剧情导演', whisper: '人物私聊',
}
export type HealthKey = keyof typeof moduleNames
export type RunState = '运行中' | '已完成' | '本地' | '已回退' | '已取消' | '异常'
export type HealthEntry = { status: RunState; task:string; detail: string; time: number; ms?: number; extending?: boolean }
type Runs = Partial<Record<HealthKey, HealthEntry>>
export type Activity = HealthEntry & { key:HealthKey }
export const useHealth = create<{runs:Runs; recent:Activity[]; open:boolean}>(()=>({runs:{},recent:[],open:false}))
export function showActivity(open=true){ useHealth.setState({open}) }

export function activeTasks(runs:Runs): Activity[]{
  return (Object.keys(runs) as HealthKey[]).flatMap(key=>{
    const entry=runs[key]
    return entry?.status==='运行中'?[{key,...entry}]:[]
  }).sort((a,b)=>b.time-a.time)
}

export function clearHealth(key?: HealthKey) {
  useHealth.setState(({ runs }) => !key ? {runs:{},recent:[],open:false} :
    runs[key]?.status==='运行中'?{}:{runs:{...runs,[key]:undefined}})
}

// 只跟踪真正发起的请求。新请求替代旧请求后，迟到的回调不再有权改变界面。
export function beginRun(key: HealthKey, task: string, detail='') {
  let start: HealthEntry = { status:'运行中', task, detail, time: Date.now() }
  useHealth.setState(({ runs }) => ({ runs: { ...runs, [key]: start } }))
  const finish = (status: Exclude<RunState,'运行中'>, message: string) => {
    const time = Date.now()
    const entry={status,task,detail:message,time,ms:Math.max(0,time-start.time)}
    useHealth.setState(({runs,recent}) => runs[key]!==start ? {} : {
      runs:{...runs,[key]:entry},recent:[{key,...entry},...recent].slice(0,6)
    })
  }
  const extend = (stage:string, message:string) => {
    if (useHealth.getState().runs[key] !== start) return
    start = { ...start, task:stage,detail:message, extending:true }
    useHealth.setState(({runs})=>({runs:{...runs,[key]:start}}))
  }
  return Object.assign(finish,{extend})
}

// 本地演算、读取缓存和掷骰不占用 AI 任务列表。
export function report(key: HealthKey, status: Exclude<RunState,'运行中'>, detail: string) {
  const entry={status,task:moduleNames[key],detail,time:Date.now()}
  useHealth.setState(({runs})=>({runs:{...runs,[key]:entry}}))
}

// 只显示状态码和本地提示，接口的原始报错有可能带有密钥或玩家输入。
const httpHints:Record<string,string>={
  '400':'请核对模型 ID、输出上限和接口支持的参数',
  '401':'请检查密钥是否正确或已过期',
  '402':'请检查账户余额',
  '403':'请确认密钥有权使用所选模型',
  '404':'找不到接口或模型，请核对 API 地址和模型 ID',
  '408':'请求超时，请稍后重试',
  '413':'请求过长，请缩短输入或减少随附的上下文',
  '422':'模型无法读取请求，请核对接口参数',
  '429':'请求过于频繁或额度不足，请稍后再试并检查余额',
  '504':'等待模型回复超时，请稍后重试',
}
export function safeReason(error: unknown) {
  if (error instanceof ReplyError) return error.message
  const message = error instanceof Error ? error.message : ''
  const code = message.match(/请求失败 (\d{3})/)?.[1]
  if (code) return 'HTTP ' + code + ' · ' + (httpHints[code] ?? (code.startsWith('5') ? '模型服务暂不可用，请稍后重试' : '请核对 API 地址和模型设置'))
  if (/网络请求失败/.test(message)) return '连接失败，请检查网络、API 地址和接口是否允许网页直连'
  if (error instanceof Error && /Abort|Timeout/.test(error.name)) return '请求超时或取消'
  if (/没有返回可用模型/.test(message)) return '未找到模型，可手填 ID'
  if (message === '未得到完整开场') return '开篇需写获选经过，姓名、年龄、身份和住处须符合设定，全文 600–1000 字'
  if (message === '开场过长') return '开场超过 6000 字符'
  if (message === '没有可执行行动') return '建议中没有符合当前时辰、人物和物品条件的行动'
  if (message === '摘要无效') return '记忆摘要缺失、过长或含有无效标记'
  if (message === '动向无效') return '返回的宫中动向不在本周候选中'
  if (error instanceof SyntaxError) return '无法读取 JSON，请核对接口地址和返回格式'
  if (error instanceof TypeError && /network|terminated|fetch/i.test(message)) return '网络连接中断，请检查服务状态'
  return '本次请求未能完成，请检查模型设置和服务状态'
}

export const moduleHints: Record<ModuleKey,string> = {
  actions: '点开「行动」就有建议。同一幕再打开会保留上次的建议，也能换一组。',
  memory: '每幕先在本机记下大意。启用模型后，第一幕结束时整理一次，往后每三幕整理一次。私聊另存。',
  world: '结束本周或办完深夜的事，就会推演下周宫里有哪些动静。',
  npc: '每周排一次人物行动。可选本地、正文或独立模型。模型只挑选合法行动，成败与后果在本地结算。歇下会补完本周行动，关网页后暂停。',
  news: '每期第一次翻开「天下要闻」才请模型根据公开消息和时令写稿。成稿随存档保留，重读不再请求。三个榜单在本地排定。',
}
