/** 对局状态机：行动 → 结算 → 流式叙事 → 事件 → 存盘。 */

import { beginRun, clearHealth, report, safeReason } from './health'
import {planPeople} from '../ai/npc'
import { dueSummary, evolve, localDigest, summarize } from '../ai/evolution'
import { adjudicate } from '../ai/adjudicate'
import { PendingCheck, tierLabel } from '../engine/checks'
import { create } from 'zustand'
import type { ChatMessage, CheckRecord, GameState, TurnInput, TurnOutcome, WhisperMessage, WhisperThread } from '../types'
import { remember, type Receipt } from '../story/archive'
import { localQuote, recordTurn, rememberWhisper } from '../story/memory'
import { direct, localReview, settleDirection, type Review } from '../story/director'
import { ReplyError } from '../lib/openai'
import { planFreeText } from '../engine/freeIntent'
import { inspectRole, storyConflict, type Objection } from '../engine/roleCheck'
import { ACTION_BY_ID, choiceBlockedReason, candidatesFor } from '../engine/data/actions'
import { ITEM_BY_ID } from '../engine/data/items'
import { EVENT_BY_ID, makePendingEvent } from '../engine/data/events'
import { aff, applyOps, flag, res, trustOf } from '../engine/ops'
import { advanceDay, createInitialState, openingMessage, openingResidence } from '../engine/state'
import { Rng } from '../engine/rng'
import type { NewGameInput } from '../engine/state'
import { BAL } from '../engine/data/balance'
import { resolveTurn } from '../engine/turn'
import { moveTo } from '../engine/travel'
import { emptyWhisperThread, whisperStatus } from '../engine/whisper'
import { narrativeResults, narrateStream } from '../ai/narrate'
import { writeOpening } from '../ai/opening'
import { canRetryReply,currentFrame,emptyTrail,previousMessages,readTrail,revisedStory,writeTrail,type Trail,type TurnFrame } from './turnHistory'
import {lengthReport,words,type Completion} from '../ai/storyLength'
import {localVoice} from '../story/viewpoint'
import { bounded } from '../ai/modules'
import { judgeFreeText } from '../ai/judge'
import { sceneMark,localScene,flowingText,activityProse } from '../story/continuity'
import { offlineNarration } from '../ai/offline'
import { judgeWhisper, offlineWhisperLine, whisperStream } from '../ai/whisper'
import { downloadJSON, pickFile } from '../lib/download'
import { makeId } from '../lib/storage'
import { parseSave, persistSave, readSave } from '../lib/saveAdapter'
import type { Issue } from '../story/bulletin'
import { isApiReady, moduleApi, useSettingsStore } from './settings'
import { habits, householdScenes, restoreHousehold, type Habit } from '../engine/household'

export type Screen = 'menu' | 'create' | 'game' | 'ending'
export type HubTab = 'atlas' | 'roster' | 'map' | 'memory' | 'director'

export interface PickerState {
  actionId: string
  itemId?: string
  mode: 'target' | 'item'
  targetId?: string
  rawText?: string
  spoken?: string
}

interface GameStore {
  screen: Screen
  state: GameState | null
  chat: ChatMessage[]
  trail: Trail
  checkPopup?: {id:string; label:string; rolls:CheckRecord[]}
  retryLast: () => Promise<void>
  undoLast: () => void
  streaming: boolean
  summarizing: boolean
  streamText: string
  error: string | null
  picker: PickerState | null
  showSettings: boolean
  showDev: boolean
  showHelp: boolean
  showEndings: boolean
  toast: string | null
  busy: boolean
  hasSave: boolean
  hubOpen: boolean
  hubTab: HubTab
  hubNpcId: string | null
  whisperNpcId: string | null
  whisperStreaming: boolean
  whisperText: string

  startNew: (input: NewGameInput) => Promise<void>
  continueGame: () => void
  backToMenu: () => void
  restart: () => void
  saveNow: () => void
  saveBulletin: (snapshot:GameState, issue:Issue) => void
  editStory: (action: 'pin' | 'reject', id: number) => void
  openSettings: (open: boolean) => void
  setShowDev: (open: boolean) => void
  setShowHelp: (open: boolean) => void
  openEndings: (open: boolean) => void
  openHub: (tab: HubTab, npcId?: string) => void
  closeHub: () => void
  setHubTab: (tab: HubTab) => void
  selectHubNpc: (npcId: string | null) => void
  openWhisper: (npcId: string) => void
  closeWhisper: () => void
  sendWhisper: (text: string) => Promise<void>
  endWhisper: () => Promise<void>
  travelTo: (locationId: string) => void
  setPicker: (picker: PickerState | null) => void
  confirmPicker: (targetId?: string, itemId?: string) => Promise<void>
  requestAction: (actionId: string, targetId?: string, itemId?: string, rawText?: string, spoken?: string) => Promise<void>
  executeAction: (actionId: string, targetId?: string, itemId?: string, rawText?: string, spoken?: string) => Promise<void>
  endDay: () => Promise<void>
  setHabit: (habit: Habit) => void
  handleMatter: (choice: string) => Promise<void>
  useItem: (itemId:string)=>Promise<void>
  backFromAction: () => void
  chooseEvent: (optionId: string) => Promise<void>
  submitText: (text: string) => Promise<Objection|undefined>
  stopNarration: () => void
  setToast: (message: string | null) => void
  exportSave: () => void
  importSave: () => Promise<void>
  devGrant: () => void
  devEvent: (eventId: string) => void
  devEnding: () => void
}

let activeController: AbortController | null = null
let whisperController: AbortController | null = null
let toastTimer: ReturnType<typeof setTimeout> | null = null

function withMessage(chat: ChatMessage[], message: ChatMessage): ChatMessage[] {
  return [...chat, message].slice(-240)
}

function userLineFor(state: GameState, actionId: string, targetId?: string, rawText?: string): string {
  if (rawText && rawText.trim()) return rawText.trim()
  const def = ACTION_BY_ID[actionId]
  const target = targetId ? state.npcs.find((npc) => npc.id === targetId) : undefined
  return target ? `【${def?.name ?? actionId}】${target.title}` : `【${def?.name ?? actionId}】`
}

function appendWhisper(state: GameState, npcId: string, message: WhisperMessage): GameState {
  const thread = state.whispers[npcId] ?? emptyWhisperThread(npcId)
  return {
    ...state,
    whispers: {
      ...state.whispers,
      [npcId]: { ...thread, messages: [...thread.messages, message].slice(-40) },
    },
  }
}

export const useGameStore = create<GameStore>((set, get) => ({
  screen: 'menu',
  state: null,
  chat: [],
  trail: emptyTrail,
  streaming: false,
  summarizing: false,
  streamText: '',
  error: null,
  picker: null,
  showSettings: false,
  showDev: false,
  showHelp: false,
  showEndings: false,
  toast: null,
  busy: false,
  hasSave: readSave() !== null,
  hubOpen: false,
  hubTab: 'roster',
  hubNpcId: null,
  whisperNpcId: null,
  whisperStreaming: false,
  whisperText: '',

  startNew: async (input) => {
    get().stopNarration()
    clearHealth()
    writeTrail(emptyTrail)
    const state = createInitialState(input)
    const settings=useSettingsStore.getState().settings
    const chat = [openingMessage(state,settings.viewpoint)]
    const online=isApiReady(settings)
    const peopleApi=moduleApi(settings,'npc')
    const planning=!!peopleApi&&isApiReady(peopleApi)
    const controller=new AbortController()
    if(online||planning)activeController=controller
    const firstWeek=planPeople(state,settings,controller.signal)
    if(online)chat[0].retryable=true
    // 在首次网络请求前就能读档。中途退出、停笔或失败时保留完整的本地开场。
    const saved=persistSave(state, chat)
    set({
      trail:emptyTrail,
      checkPopup:undefined,
      screen: 'game',
      state,
      chat,
      busy:planning&&!online, summarizing:false, streaming:online,
      streamText: '',
      error: null,
      picker: null,
      hasSave: saved,
      toast: null,
      hubOpen: false,
      hubNpcId: null,
      whisperNpcId: null,
      whisperStreaming: false,
      whisperText: '',
    })
    if(!saved)get().setToast('存档失败：浏览器存储空间不足')
    if(!online){
      report('main','本地','根据入宫资料生成本地开场')
      if(planning){
        await firstWeek
        if(activeController===controller)activeController=null
        if(get().state===state&&get().screen==='game'){
          const ok=persistSave(state,chat)
          set({busy:false,hasSave:ok})
        }
      }
      return
    }
    const done=beginRun('main','撰写开篇','根据入宫名册，写下从家中到宫门的往事。')
    const revise=()=>done.extend('修订开篇','正在核对名册，修订开篇')
    let text=''
    try {
      text=await bounded(signal=>writeOpening(state,settings,signal,revise,draft=>{
        if(!signal.aborted&&get().state===state)set({streamText:draft})
      }),controller.signal,150000)
      if(!text)throw new Error('未得到完整开场')
    } catch(error) {
      text=''
      done(controller.signal.aborted?'已取消':'已回退',controller.signal.aborted?'已使用本地开场':safeReason(error)+' · 已使用本地开场')
    } finally {
      await firstWeek
      if(activeController===controller)activeController=null
    }
    if(get().state!==state || get().screen!=='game')return
    const useGenerated=Boolean(text&&!controller.signal.aborted)
    if(useGenerated){
      done('已完成','入宫开场 · '+words(text)+' 字')
    }else if(!controller.signal.aborted)get().setToast('开场生成未完成，已使用本地开场。')
    const opening=useGenerated?[{...chat[0],content:text,retryable:undefined}]:chat
    const ok=persistSave(state,opening)
    set({chat:opening,streaming:false,streamText:'',hasSave:ok})
    if(!ok)get().setToast('存档失败：浏览器存储空间不足')
  },

  retryLast: async () => {
    const current=get()
    const {state,chat,trail}=current
    if(!state||!canRevise(current))return
    const frame=currentFrame(trail,chat)
    if(!canRetryReply(chat,frame))return
    const settings=useSettingsStore.getState().settings
    if(!isApiReady(settings)){
      get().setToast('请先在模型连接里配置正文 API，再重试。')
      get().openSettings(true)
      return
    }
    const prior=frame?previousMessages(frame,chat):[]
    if(!prior)return
    const controller=new AbortController()
    activeController=controller
    const done=beginRun('main',frame?'重试正文':'重试开篇',frame?'重新撰写这一幕，沿用原判定和消耗。':'按原入宫资料重新请求开篇。')
    const completion:Completion={onRecover:()=>done.extend('重新获取正文','只收到思考过程，正在重试一次'),onExtend:n=>done.extend('补写正文','已写 '+n+' 字，正在补写正文')}
    const visible=frame?withMessage(prior,chat.find(m=>m.id===frame.userId)!):chat
    const waiting=frame?.receipt&&!frame.input?.mark?withMessage(visible,frame.receipt):visible
    // 原稿始终保留在存档里。成功后才替换，失败和中止都能原样恢复。
    set({streaming:true,streamText:'',checkPopup:undefined,error:null})
    const live=()=>get().state===state&&get().chat===chat&&get().screen==='game'
    let text=''
    try{
      if(frame?.input){
        const context={...state,world:frame.world,story:{...frame.before.story,current:state.story.current,issues:state.story.issues,special:state.story.special}}
        for await(const delta of narrateStream(settings,{...frame.input,state:context,chat:prior,retry:true},controller.signal,completion)){
          if(controller.signal.aborted||!live())break
          text+=delta
          set({streamText:frame.input.mark?flowingText(text):text})
          if(text.length>6000)break
        }
        text=frame.input.mark?flowingText(text):text.trim()
      }else{
        const start={...state,world:{...state.world,...openingResidence(state.player.rank)}}
        text=await bounded(signal=>writeOpening(start,settings,signal,()=>done.extend('修订开篇','正在修订开篇'),
          draft=>{if(live()&&!signal.aborted)set({streamText:draft})}),controller.signal,150000)
        if(!text)throw new Error('未得到完整开场')
      }
      if(!live())return
      if(controller.signal.aborted||!text.trim())throw new Error('未收到有效正文')
      const conflict=frame&&storyConflict(state,text)
      if(conflict)throw new ReplyError(conflict)
      const next=frame?{...state,story:revisedStory(state,frame,text)}:state
      const response:ChatMessage=frame?{
        id:makeId('msg'),role:'assistant',content:text,scene:frame.input?.mark,createdAt:Date.now(),day:frame.world.elapsed,
        memoryId:next.story.memories.some(m=>m.id===frame.scene.id)?frame.scene.id:undefined,
      }:{...chat[0],content:text,retryable:undefined}
      let updated=frame?withMessage(waiting,response):[response]
      if(frame?.receipt&&frame.input?.mark)updated=withMessage(updated,frame.receipt)
      if(!persistSave(next,updated))throw new Error('存档失败')
      done('已完成',frame?'正文 · '+lengthReport(text,settings,completion):'入宫开场 · '+words(text)+' 字')
      set({state:next,chat:updated,streaming:false,streamText:'',hasSave:true})
    }catch(err){
      if(!live())return
      const stopped=controller.signal.aborted
      const reason=stopped?'已停止重试':err instanceof Error&&['未收到有效正文','存档失败'].includes(err.message)?err.message:safeReason(err)
      done(stopped?'已取消':'异常',reason+' · 已保留原文')
      set({chat,streaming:false,streamText:'',error:current.error})
      get().setToast(reason+'，已保留原文。')
    }finally{
      if(activeController===controller)activeController=null
    }
  },

  undoLast: () => {
    const current=get()
    if(!canRevise(current))return
    const frame=currentFrame(current.trail,current.chat)
    if(!frame)return
    const chat=previousMessages(frame,current.chat)
    if(!chat||!persistSave(frame.before,chat))return current.setToast('未能保存上一条，已保留当前进度。')
    const trail={steps:current.trail.steps.slice(0,-1)}
    writeTrail(trail)
    clearHealth()
    set({state:frame.before,chat,trail,checkPopup:undefined,error:null,streamText:'',hasSave:true})
    get().setToast('已返回上一条，行动和消耗已还原。')
  },

  continueGame: () => {
    const save = readSave()
    if (!save) {
      set({ toast: '没有找到存档' })
      return
    }
    activeController?.abort()
    clearHealth()
    set({
      summarizing: false,
      busy: false,
      screen: save.state.ending ? 'ending' : 'game',
      state: save.state,
      chat: save.chat,
      checkPopup: undefined,
      trail:readTrail(save.state,save.chat),
      streaming: false,
      streamText: '',
      error: null,
      picker: null,
      hasSave: true,
      hubOpen: false,
      hubNpcId: null,
      whisperNpcId: null,
      whisperStreaming: false,
      whisperText: '',
    })
  },

  backToMenu: () => {
    get().stopNarration()
    clearHealth()
    set({ screen: 'menu', checkPopup:undefined, whisperStreaming:false, whisperText:'', streaming: false, summarizing:false, busy:false, hasSave: readSave() !== null, picker: null, hubOpen: false, whisperNpcId: null })
  },

  restart: () => {
    get().stopNarration()
    set({ screen: 'create', state: null, chat: [], picker: null, error: null, hubOpen: false, whisperNpcId: null })
  },

  saveBulletin: (snapshot,issue) => {
    const {state,chat}=get()
    if(!state || state!==snapshot || !issue.reports.length)return
    const story=issue.through
      ? {...state.story,issues:state.story.issues?.map(e=>e.through===issue.through?issue:e)}
      : {...state.story,special:issue}
    const next={...state,story}
    set({state:next})
    if(!persistSave(next,chat))get().setToast('见闻未能存档，请检查存储空间')
  },

  saveNow: () => {
    const { state, chat } = get()
    if (!state) return
    const ok = persistSave(state, chat)
    set({ toast: ok ? '已存档' : '存档失败：浏览器存储空间不足' })
  },

  editStory: (action, id) => {
    const { state, chat, streaming, busy } = get()
    if (!state || streaming || busy) return
    const book = state.story
    const story = action === 'pin'
      ? { ...book, memories: book.memories.map((entry) => entry.id === id ? { ...entry, pinned: !entry.pinned } : entry) }
      : { ...book, plans: book.plans.map((plan) => plan.id === id ? { ...plan, status: '已拒绝' as const } : plan) }
    const next = { ...state, story }
    set({ state: next })
    if (!persistSave(next, chat)) get().setToast('存档失败：浏览器存储空间不足')
  },

  openSettings: (open) => set({ showSettings: open }),
  setShowDev: (open) => set({ showDev: open }),
  setShowHelp: (open) => set({ showHelp: open }),
  openEndings: (open) => set({ showEndings: open }),

  openHub: (tab, npcId) => set({ hubOpen: true, hubTab: tab, hubNpcId: npcId ?? null, whisperNpcId: null }),
  closeHub: () => {
    if (get().whisperNpcId) void get().endWhisper()
    set({ hubOpen: false })
  },
  setHubTab: (tab) => set({ hubTab: tab, hubNpcId: null, whisperNpcId: null }),
  selectHubNpc: (npcId) => set({ hubNpcId: npcId }),

  openWhisper: (npcId) => {
    const { state, chat } = get()
    if (!state || get().streaming || get().busy) return
    const npc = state.npcs.find((entry) => entry.id === npcId && entry.alive && entry.present)
    if (!npc || !npc.met) {
      get().setToast('尚未相识，说不上话')
      return
    }
    const status = whisperStatus(state, npcId)
    if (status.reason) {
      get().setToast(status.reason)
      return
    }
    const old = state.whispers[npcId] ?? emptyWhisperThread(npcId)
    const countToday = old.lastChatDay === state.world.elapsed ? old.countToday + 1 : 1
    const next: GameState = {
      ...state,
      whispers: {
        ...state.whispers,
        [npcId]: { ...old, npcId, lastChatDay: state.world.elapsed, countToday },
      },
    }
    set({
      state: next,
      hubOpen: true,
      hubTab: 'roster',
      hubNpcId: npcId,
      whisperNpcId: npcId,
      whisperStreaming: false,
      whisperText: '',
    })
    persistSave(next, chat)
  },

  closeWhisper: () => {
    whisperController?.abort()
    set({ whisperNpcId: null, whisperStreaming: false, whisperText: '' })
  },

  sendWhisper: async (text) => {
    const snapshot = get()
    if (!snapshot.state || !snapshot.whisperNpcId || snapshot.whisperStreaming) return
    const npcId = snapshot.whisperNpcId
    const npc = snapshot.state.npcs.find((entry) => entry.id === npcId)
    if (!npc || !npc.alive || !npc.present || !npc.met || snapshot.busy || snapshot.streaming) return
    const content = text.trim()
    if (!content) return
    const check=inspectRole(snapshot.state,content,true)
    if('issue' in check){ get().setToast(check.issue.reason); return }
    const thread = snapshot.state.whispers[npcId] ?? emptyWhisperThread(npcId)
    if (thread.messages.filter((message) => message.day === snapshot.state?.world.elapsed).length >= 40) {
      get().setToast('这次说得够久了，先结束会话吧')
      return
    }

    const promptThread = thread
    const playerMessage: WhisperMessage = { role: 'player', text: content, day: snapshot.state.world.elapsed, at: Date.now() }
    let next = appendWhisper(snapshot.state, npcId, playerMessage)
    set({ state: next, whisperText: '', whisperStreaming: true })
    persistSave(next, snapshot.chat)

    const settings = useSettingsStore.getState().settings
    if (!isApiReady(settings)) {
      report('whisper','本地','未配置模型 · 本地回信')
      await new Promise((resolve) => setTimeout(resolve, 350))
      if (get().state !== next || get().whisperNpcId !== npcId) return
      next = appendWhisper(get().state ?? next, npcId, {
        role: 'npc',
        text: offlineWhisperLine(npc),
        day: next.world.elapsed,
        at: Date.now(),
      })
      set({ state: next, whisperStreaming: false })
      persistSave(next, get().chat)
      get().setToast('这次用的是内置回复。到「设置 → 模型连接」接入模型后，即可自由交谈。')
      return
    }

    const controller = new AbortController()
    whisperController = controller
    const whisperDone = beginRun('whisper','撰写回信','结合你们的交情和此前的交谈，撰写人物回复。')
    let accumulated = ''
    try {
      for await (const delta of whisperStream(settings, next, npc, promptThread, content, controller.signal)) {
        accumulated += delta
        set({ whisperText: accumulated })
        if (accumulated.length > 1200) break
      }
    } catch (err) {
      whisperDone(controller.signal.aborted ? '已取消' : '已回退',safeReason(err))
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        get().setToast(`私聊中断：${err instanceof Error ? err.message.slice(0, 60) : String(err)}`)
      }
    } finally {
      if(controller.signal.aborted)whisperDone('已取消','已停止撰写回信')
      if(whisperController===controller)whisperController = null
    }

    if (controller.signal.aborted || get().state !== next || get().whisperNpcId !== npcId) return
    whisperDone(accumulated.trim() ? '已完成':'已回退',accumulated.trim() ? '已收到回信' : '回复为空，使用本地回信')
    const reply = accumulated.trim() || offlineWhisperLine(npc)
    next = appendWhisper(get().state ?? next, npcId, {
      role: 'npc',
      text: reply.slice(0, 1200),
      day: next.world.elapsed,
      at: Date.now(),
    })
    set({ state: next, whisperStreaming: false, whisperText: '' })
    persistSave(next, get().chat)
  },

  endWhisper: async () => {
    const snapshot = get()
    if (!snapshot.state || !snapshot.whisperNpcId || snapshot.busy) return
    const npcId = snapshot.whisperNpcId
    const npc = snapshot.state.npcs.find((entry) => entry.id === npcId)
    if (!npc) {
      set({ whisperNpcId: null })
      return
    }
    whisperController?.abort()
    const history = snapshot.state.whispers[npcId] ?? emptyWhisperThread(npcId)
    const thread = { ...history, messages: history.messages.filter((message) => message.day === snapshot.state?.world.elapsed) }
    if (thread.messages.length === 0) {
      set({ whisperNpcId: null, whisperStreaming: false, whisperText: '' })
      return
    }

    set({ busy: true })
    const settings = useSettingsStore.getState().settings
    const judgement = isApiReady(settings)
      ? await judgeWhisper(settings, snapshot.state, npc, thread)
      : npc.role==='outside'&&thread.messages.some(m=>m.role==='npc')
        ? {sentiment:2,trust:3,risk:0,summary:'收过一封私信。'}
        : { sentiment: 0, trust: 0, risk: 0, summary: '' }
    if (get().state !== snapshot.state) return

    const ops = []
    if (judgement.sentiment !== 0) ops.push(aff(npc.id, judgement.sentiment))
    if (judgement.trust !== 0) ops.push(trustOf(npc.id, judgement.trust))
    if (judgement.risk !== 0) ops.push(res('suspicion', judgement.risk))
    if (npc.romance && thread.messages.some((message) => message.role === 'npc')) {
      const heat = Number(snapshot.state.player.flags.secret_heat ?? 0)
      ops.push(flag('secret_heat', heat + 4), res('suspicion', 1))
    }

    const applied = applyOps(snapshot.state, ops, { source: 'whisper', label: `私聊 · ${npc.title}` })
    const updated = settings.longMemory ? rememberWhisper(applied.state, thread, judgement.summary) : applied.state
    const next: GameState = {
      ...updated,
      whispers: {
        ...applied.state.whispers,
        [npcId]: {
          ...history,
          summary: judgement.summary || thread.summary,
        },
      },
    }
    set({
      state: next,
      whisperNpcId: null,
      whisperStreaming: false,
      whisperText: '',
      busy: false,
    })
    persistSave(next, snapshot.chat)
    const sign = judgement.sentiment > 0 ? `好感 +${judgement.sentiment}` : judgement.sentiment < 0 ? `好感 ${judgement.sentiment}` : '关系未变'
    get().setToast(`私聊结束 · ${sign}${judgement.trust ? ` · 信任 +${judgement.trust}` : ''}`)
  },

  travelTo: (locationId) => {
    const { state, chat } = get()
    if (!state || get().streaming || get().busy) return
    const result = moveTo(state, locationId)
    if (!result.ok) {
      get().setToast(result.message)
      return
    }
    set({ state: result.state })
    persistSave(result.state, chat)
    get().setToast(result.message)
  },

  setPicker: (picker) => set({ picker }),

  confirmPicker: async (targetId, itemId) => {
    const picker = get().picker
    if (!picker) return
    set({ picker: null })
    await get().requestAction(
      picker.actionId,
      targetId ?? picker.targetId,
      itemId ?? picker.itemId,
      picker.rawText, picker.spoken,
    )
  },

  requestAction: async (actionId, targetId, itemId, rawText, spoken) => {
    const { state, streaming, busy } = get()
    if (!state || streaming || busy) return
    if (state.ending) return
    if (state.pendingEvent) {
      get().setToast('请先处理当前事件')
      return
    }
    const def = ACTION_BY_ID[actionId]
    if (!def||typeof def.resolve!=='function') return
    const blocked = choiceBlockedReason(state,def,targetId,itemId,true)
    if(blocked)return get().setToast(blocked)
    let resolvedTarget = targetId
    if (def.target && !resolvedTarget) {
      const list = candidatesFor(state, def.target)
      if (list.length === 0) {
        get().setToast('这时候没有可以找的人')
        return
      }
      if (list.length === 1) {
        resolvedTarget = list[0].id
      } else {
        set({ picker: { actionId, mode: 'target', rawText, spoken, itemId } })
        return
      }
    }

    if (def.needsItem && !itemId) {
      const gifts = state.player.items.filter((stack) => stack.qty >= 1 && (ITEM_BY_ID[stack.id]?.gift ?? 0) > 0)
      if (gifts.length === 0) {
        get().setToast('手边没有拿得出手的东西')
        return
      }
      set({ picker: { actionId, mode: 'item', targetId: resolvedTarget, rawText, spoken } })
      return
    }

    await get().executeAction(actionId, resolvedTarget, itemId, rawText, spoken)
  },

  executeAction: async (actionId, targetId, itemId, rawText, spoken) => {
    const snapshot = get()
    if (!snapshot.state || snapshot.streaming || snapshot.busy) return
    const result=playerTurn(snapshot.state,{kind:'action',actionId,targetId,itemId,customText:rawText},rawText,set,get)
    const outcome=result instanceof Promise ? await result : result
    if(!outcome)return
    if (outcome.log.label === '未能行动') {
      get().setToast(outcome.facts.lines[0] ?? '这一日没能成行')
      return
    }
    const history = snapshot.chat
    const line = userLineFor(snapshot.state, actionId, targetId, spoken??rawText)
    await commit(outcome, line, history, rawText || undefined, set, get, targetId, actionId)
  },

  useItem: async itemId=>{
    const {state,chat,busy,streaming,picker,screen}=get()
    if(!state||screen!=='game'||busy||streaming||picker||state.pendingEvent||state.ending)return
    const outcome=resolveTurn(state,{kind:'useItem',itemId})
    if(outcome.state===state)return
    await commit(outcome,'【背包】'+outcome.log.label,chat,undefined,set,get,undefined,'bag')
  },

  setHabit: habit => {
    const {state,chat,busy,streaming,screen}=get()
    if (!state || screen!=='game' || busy || streaming || state.ending || state.pendingEvent || !Object.hasOwn(habits,habit)) return
    const next = {...state,meta:{...state.meta,updatedAt:Date.now()},household:{...restoreHousehold(state.household),habit}}
    set({state:next})
    if(!persistSave(next,chat)) get().setToast('起居安排未能存档，请检查存储空间')
  },

  handleMatter: async choice => {
    const {state,chat,busy,streaming,screen}=get()
    if (!state || screen!=='game' || busy || streaming || state.pendingEvent || state.ending) return
    const outcome=resolveTurn(state,{kind:'household',choice})
    if (outcome.state===state) return get().setToast(outcome.facts.lines[0])
    const entry=outcome.state.household!.choices.at(-1)!
    await commit(outcome,'【'+entry.title+'】'+entry.label,chat,undefined,set,get,undefined,'household')
  },

  endDay: async () => {
    const snapshot = get()
    if (!snapshot.state || snapshot.streaming || snapshot.busy) return
    if (snapshot.state.pendingEvent) {
      get().setToast('请先处理当前事件')
      return
    }
    const outcome = resolveTurn(snapshot.state, { kind: 'endDay' })
    await commit(outcome, '（这一日就此歇下）', snapshot.chat, undefined, set, get, undefined, 'endDay')
  },

  backFromAction: () => {
    const {state,streaming,busy,chat,trail}=get()
    const menu=state?.pendingEvent
    if(!state || !menu || busy || streaming || !/^(life:|audience$)/.test(menu.id))return
    if(menu.options.some(o=>o.id==='back')){
      void get().chooseEvent('back')
      return
    }
    // 新档只移除未提交的菜单。旧版游戏模式已预扣时段，优先还原随档快照。
    const prior=!menu.selection&&menu.lead&&trail.staged
    const next=prior||{...state,pendingEvent:null}
    const updated={steps:trail.steps}
    set({state:next,trail:updated})
    if(persistSave(next,chat))writeTrail(updated)
    else get().setToast('存档失败，浏览器存储空间不足')
  },

  chooseEvent: async (optionId) => {
    const snapshot = get()
    if (!snapshot.state || !snapshot.state.pendingEvent || snapshot.streaming || snapshot.busy) return
    const pending = snapshot.state.pendingEvent
    const option = pending.options.find((entry) => entry.id === optionId)
    if (!option) return
    if (option.disabledReason) {
      get().setToast(option.disabledReason)
      return
    }
    const result=playerTurn(snapshot.state,{kind:'event',optionId},undefined,set,get)
    const outcome=result instanceof Promise ? await result : result
    if(!outcome)return
    if(outcome.log.label==='未能行动')return get().setToast(outcome.facts.lines[0])
    if(outcome.state.pendingEvent && outcome.state.meta.turn===snapshot.state.meta.turn){
      set({state:outcome.state})
      if(!persistSave(outcome.state,snapshot.chat))get().setToast('存档失败，浏览器存储空间不足')
      return
    }
    await commit(outcome, `（${pending.title}）${option.label}`, snapshot.chat, undefined, set, get)
  },

  submitText: async (text) => {
    const snapshot = get()
    const trimmed = text.trim()
    if (!trimmed || !snapshot.state || snapshot.streaming || snapshot.busy) return
    if (snapshot.state.ending) return
    if (snapshot.state.pendingEvent) {
      get().setToast('请先处理当前事件')
      return
    }

    const state=snapshot.state
    const settings = useSettingsStore.getState().settings
    const local=planFreeText(state,trimmed)
    if(local.kind==='input'){
      report('intent','本地',local.issue.reason)
      return local.issue
    }
    // 本地规则已辨明的越界行为直接交给引擎。语义服务不可否决、改骰或代付。
    let judged
    if(settings.judgeFreeText && isApiReady(settings) && (local.kind==='card'||local.kind==='attempt'&&local.attempt.kind==='moment')){
      set({ busy: true })
      const done=beginRun('intent','理解行动','辨认你要做的事，成败与后果另行结算。')
      const controller=new AbortController()
      activeController=controller
      try {
        judged=await bounded(signal=>judgeFreeText(state,trimmed,settings,signal),controller.signal)
        done(judged.fallback?'已回退':'已完成',judged.fallback?'改用本地识别':'已识别行动')
      } catch(err) {
        done(controller.signal.aborted?'已取消':'已回退',safeReason(err))
      } finally {
        if(activeController===controller)activeController=null
        if(get().state===state && get().screen==='game')set({busy:false})
      }
      if(get().state!==state || get().screen!=='game' || controller.signal.aborted)return
    }
    const plan=!judged||judged.fallback||local.kind==='card'?local:planFreeText(state,trimmed,judged)
    if(plan.kind==='input')return plan.issue
    if(plan.kind==='item'){
      const outcome=resolveTurn(state,{kind:'useItem',itemId:plan.itemId})
      if(outcome.state!==state)await commit(outcome,trimmed,snapshot.chat,trimmed,set,get,undefined,'bag')
      return
    }
    if(plan.kind==='attempt'){
      const outcome=resolveTurn(state,{kind:'attempt',text:trimmed,style:judged?.style})
      if(outcome.state===state){get().setToast(outcome.facts.lines[0]);return}
      if(!judged||judged.fallback)report('intent','本地','自由行动 · '+outcome.log.label)
      const person=outcome.state.npcs.find(n=>n.id===plan.attempt.person&&n.met&&n.alive&&n.present)
      await commit(outcome,trimmed,snapshot.chat,trimmed,set,get,person?.id,'attempt')
      return
    }
    if(!judged||judged.fallback)report('intent','本地','已识别 · '+ACTION_BY_ID[plan.actionId].name)
    await get().requestAction(plan.actionId,plan.targetId,plan.itemId,plan.focus,trimmed)
    return undefined
  },

  stopNarration: () => {
    activeController?.abort()
    activeController = null
    whisperController?.abort()
    whisperController = null
  },

  setToast: (message) => {
    if (toastTimer) clearTimeout(toastTimer)
    set({ toast: message })
    if (message) {
      toastTimer = setTimeout(() => set({ toast: null }), 3200)
    }
  },

  exportSave: () => {
    const { state, chat } = get()
    if (!state) return
    downloadJSON(
      `深宫往事-${state.meta.saveId}.json`,
      { schemaVersion: 1, state, chat, savedAt: Date.now() },
    )
  },

  importSave: async () => {
    const file = await pickFile()
    if (!file) return
    try {
      const text = await file.text()
      const save = parseSave(text)
      writeTrail(emptyTrail)
      persistSave(save.state, save.chat)
      activeController?.abort()
      clearHealth()
      set({
        summarizing: false,
        busy: false,
        state: save.state,
        chat: save.chat,
        checkPopup: undefined,
        trail: emptyTrail,
        screen: save.state.ending ? 'ending' : 'game',
        streaming: false,
        streamText: '',
        picker: null,
        hasSave: true,
        toast: '存档已载入',
      })
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      set({ toast: `载入失败：${message}` })
    }
  },

  devGrant: () => {
    const { state, chat } = get()
    if (!state || get().streaming || get().busy) return
    const { state: next } = applyOps(
      state,
      [
        { t: 'res', k: 'silver', v: 500 },
        { t: 'res', k: 'suspicion', v: -10 },
        { t: 'res', k: 'merit', v: 10 },
      ],
      { source: 'system', label: '开发者补给' },
    )
    set({ state: next })
    persistSave(next, chat)
    get().setToast('已注入补给（仅调试）')
  },

  devEvent: (eventId) => {
    const { state, chat } = get()
    if (!state || get().streaming || get().busy) return
    const event = EVENT_BY_ID[eventId]
    if (!event) return
    const pending = makePendingEvent(state, event, '调试触发')
    const next = { ...state, pendingEvent: pending }
    set({ state: next, showDev: false, showSettings: false })
    persistSave(next, chat)
  },

  devEnding: () => {
    const { state, chat } = get()
    if (!state || get().streaming || get().busy) return
    const rng=new Rng(state.meta.seed+':skip')
    let world=state.world
    for(let day=0;day<BAL.arcDays&&world.elapsed<BAL.arcDays-7;day++)world=advanceDay(world,rng)
    const near = { ...state, world, pendingEvent: null }
    const outcome = resolveTurn(near, { kind: 'endDay' })
    set({ state: outcome.state, screen: outcome.ending ? 'ending' : 'game', showDev: false, showSettings: false })
    persistSave(outcome.state, chat)
  },
}))

type SetFn = (partial: Partial<GameStore>) => void
type GetFn = () => GameStore

function canRevise(s:GameStore){
  return s.screen==='game'&&!!s.state&&!s.state.ending&&!s.state.pendingEvent&&!s.streaming&&!s.busy&&
    !s.summarizing&&!s.picker&&!s.whisperStreaming&&!s.hubOpen&&!s.showSettings&&!s.showDev
}

// 保持普通选择和 D20 的同步结算。只有真正走到判定的分支才会暂停并请求模型。
function playerTurn(state:GameState,input:Extract<TurnInput,{kind:'action'|'event'}>,raw:string|undefined,set:SetFn,get:GetFn){
  const settings=useSettingsStore.getState().settings
  if(settings.checkMode!=='ai')return resolveTurn(state,input)
  try { return resolveTurn(state,input,'preview') }
  catch(error){
    if(!(error instanceof PendingCheck))throw error
    const target=input.kind==='action' ? input.targetId ?? (['serve','plead','garden'].includes(input.actionId)?'emperor':undefined) : undefined
    const def=input.kind==='action'?ACTION_BY_ID[input.actionId]:undefined
    const option=input.kind==='event'?state.pendingEvent?.options.find(o=>o.id===input.optionId):undefined
    const label=def?.name??option?.label??'事件'
    const choice=[label,def?.id==='garden'?'曲芳苑偶遇陛下时的应对':def?.blurb,raw].filter(Boolean).join(' · ')
    if(!isApiReady(settings)){
      get().setToast('未连接正文模型，本次改用 D20 判定')
      report('dice','已回退','未连接正文模型，改用 D20')
      return resolveTurn(state,input,'fallback')
    }
    const controller=new AbortController()
    activeController=controller
    set({busy:true})
    const done=beginRun('dice','判定成败',label+' · 正在根据人物能力和眼下的处境判断成败。')
    return (async()=>{
      const valid=()=>get().state===state&&get().screen==='game'&&!controller.signal.aborted
      let ruling
      try{
        ruling=await adjudicate(state,error.plan,choice,target,settings,controller.signal)
        if(!valid()){done('已取消','未结算本次判定');return}
        done('已完成',label+' · '+tierLabel(ruling.tier))
      }catch(err){
        if(!valid()){done('已取消','未结算本次判定');return}
        done('已回退',safeReason(err)+' · 改用 D20')
        get().setToast('AI 判定未完成，本次改用 D20 判定')
      }finally{
        if(activeController===controller)activeController=null
        if(get().state===state && get().screen==='game')set({busy:false})
      }
      return resolveTurn(state,input,ruling??'fallback')
    })()
  }
}

async function commit(
  outcome: TurnOutcome,
  userLine: string,
  history: ChatMessage[],
  customText: string | undefined,
  set: SetFn,
  get: GetFn,
  targetId?: string,
  actionId = 'event',
): Promise<void> {
  const settings = useSettingsStore.getState().settings
  const before = get().state!
  if(outcome.event?.selection){
    const mark=sceneMark(before,outcome.facts,actionId,targetId)
    outcome.event.lead={mark,label:userLine,customText,targetId,logId:outcome.log.id,extra:[]}
    set({state:outcome.state,picker:null,busy:false})
    if(!persistSave(outcome.state,history))get().setToast('存档失败，浏览器存储空间不足')
    return
  }
  const pending = before.pendingEvent
  const lead = pending?.lead
  if(lead){
    customText=lead.customText
    targetId=lead.targetId
    actionId=lead.mark.key
  }
  if(actionId!=='bag' && actionId!=='endDay' && (!pending || lead)){
    const slot = before.pendingEvent?.lead?.mark.slot ?? before.world.slot
    if(actionId!=='attempt'||outcome.facts.tone!=='bad')outcome.facts.routine = householdScenes(before)[slot]
  }
  if (outcome.state.world.elapsed > before.world.elapsed) {
    const world = new AbortController()
    activeController = world
    set({ busy: true })
    await Promise.all([evolve(outcome,settings,world.signal),planPeople(outcome.state,settings,world.signal)])
    if (activeController === world) activeController = null
    if (get().state !== before || get().screen !== 'game') return
  } else if (before.story.current?.intent === customText && customText && before.story.current?.actionId === actionId) {
    outcome.state.story.current = { ...before.story.current, followed: true }
  }
  const verdict = outcome.log.rolls?.map(r => r.actor + ' · ' + r.ability + ' · ' + tierLabel(r.tier) + (r.mode==='ai'?'（AI 判定）':'')).join('，')
  const check=outcome.log.rolls?.[0]
  if (verdict && check?.mode!=='ai' && !check?.fallback) report('dice', '本地', verdict)
  const gameMode = settings.storyMode==='game'
  const mark = gameMode ? (lead?{...lead.mark}:sceneMark(before,outcome.facts,actionId,targetId)) : undefined

  if(lead&&pending){
    const prior=before.log.find(item=>item.id===lead.logId)
    if(prior?.changes.length)outcome.log.changes.unshift(...prior.changes)
    const lines=outcome.facts.lines.slice(1)
    if(/^(life:|audience$)/.test(pending.id)){
      if(mark&&pending.id.startsWith('life:')&&lines.length)lines[0]=activityProse(lines[0])
      if(pending.id==='audience'){
        targetId='guest-'+pending.options[0].id
        if(mark)mark.person=outcome.state.npcs.find(n=>n.id===targetId)?.name
      }
    }
    outcome.facts={...outcome.facts,lines:[...lines,...lead.extra]}
    if(mark)mark.headline=pending.title
    if(lead.customText)userLine=lead.label+' · '+userLine
  }
  // 事件的前因已经在抉择窗里读过，保留给模型作背景。
  const answeredRequest=pending?.id.startsWith('life:visit_')&&pending.options.some(o=>o.id==='request'&&userLine.endsWith(o.label))
  const eventContext=mark&&pending
    ? answeredRequest?pending.description.split('\n')[0]:!lead?pending.description:undefined
    : undefined
  if(eventContext&&outcome.facts.lines[0]===eventContext&&outcome.facts.lines.length>1){
    outcome.facts={...outcome.facts,lines:outcome.facts.lines.slice(1)}
  }
  const asNarrator=(text:string)=>localVoice(text,settings.viewpoint,before.player.name)
  const fallback=()=>mark?asNarrator(localScene(outcome.facts,history,mark,outcome.state)):
    offlineNarration(outcome.state,{...outcome.facts,lines:outcome.facts.lines.map(asNarrator)},userLine)
  const scene = recordTurn(outcome, targetId, customText)
  if (outcome.log.source === 'event') scene.title = userLine.slice(0, 80)
  const direction = settings.plotDirector ? direct(outcome, scene, userLine, settings.directorHooks) : undefined
  const book = { ...outcome.state.story, sequence: scene.id }
  const committed = { ...outcome.state, story: settings.longMemory ? remember(book, scene) : book }
  let mode: Receipt['mode'] = '本地'
  let review: Review | undefined
  let chat = withMessage(history, {
    id: makeId('msg'),
    role: 'user',
    content: userLine,
    scene: mark,
    createdAt: Date.now(),
    day: outcome.state.world.elapsed,
  })

  const receipt:ChatMessage|undefined=settings.showReceipt&&(outcome.log.changes.length>0 || outcome.log.rolls?.length)?{
      id: makeId('receipt'),
      role: 'system',
      variant: 'receipt',
      content: outcome.log.label,
      createdAt: Date.now(),
      logId: outcome.log.id,
      day: outcome.state.world.elapsed,
      scene: mark,
    }:undefined
  const previous=get().trail
  const results = gameMode || actionId==='attempt' ? narrativeResults(outcome.log.changes) : undefined
  const frame:TurnFrame={
    before:pending?.selection?{...before,pendingEvent:null}:lead&&previous.staged?previous.staged:before,scene,receipt,userId:chat.at(-1)!.id,
    length:history.length,prefix:history.slice(0,Math.max(0,history.length+4-240)),world:committed.world,
    input:actionId==='bag'?undefined:{facts:outcome.facts,verdict,results,playerLine:userLine,customText,targetId,mark,eventContext,direction},
  }
  const trail={steps:[...previous.steps,frame].slice(-5)}
  if(receipt&&!gameMode)chat=withMessage(chat,receipt)

  set({
    state: committed,
    // 只在新行动正式结算时发出一次。读档、重试和预判都不产生掷骰动画。
    checkPopup: settings.showCheckPopup && outcome.log.rolls?.length ? {
      id:outcome.log.id, label:outcome.log.label, rolls:outcome.log.rolls
    } : undefined,
    trail,
    chat,
    streaming: true,
    summarizing: false,
    streamText: '',
    error: null,
    busy: false,
  })
  if (!persistSave(committed, chat)) get().setToast('存档失败：浏览器存储空间不足')
  else writeTrail(trail)

  const controller = new AbortController()
  activeController = controller
  const accumulatedForDigest = (text:string) => isApiReady(settings) ? text.split('（尚未配置模型')[0] : ''
  const finish = async (text: string, errorMessage?: string, retryable=false) => {
    const current = get().state
    if (!current || current.story !== committed.story || get().screen !== 'game') return
    const entry = { ...scene, quote: review?.quote ?? scene.quote }
    const settled = direction
      ? settleDirection(current, entry, direction, review ?? localReview(direction, ''), mode)
      : current.story
    const state = {
      ...current,
      story: settings.longMemory && entry.quote
        ? { ...settled, memories: settled.memories.map((item) => item.id === entry.id ? entry : item) }
        : settled,
    }
    if (direction) report('director', mode === '中断' ? '已取消' : '本地',
      '卷 ' + entry.id + ' · ' + (state.story.receipts.at(-1)?.result ?? '已核对'))
    let nextChat = get().chat
    if (text.trim()) {
      nextChat = withMessage(nextChat, {
        id: makeId('msg'),
        role: 'assistant',
        memoryId: settings.longMemory ? entry.id : undefined,
        retryable:retryable||undefined,
        content: mark?flowingText(text):text.trim(),
        scene: mark,
        createdAt: Date.now(),
        day: state.world.elapsed,
      })
    }
    if(receipt&&gameMode)nextChat=withMessage(nextChat,receipt)
    if (errorMessage) {
      nextChat = withMessage(nextChat, {
        id: makeId('msg'),
        role: 'system',
        variant: 'error',
        content: errorMessage,
        createdAt: Date.now(),
      })
    }
    if (settings.longMemory) {
      if (actionId!=='bag' && !controller.signal.aborted && dueSummary(state.story, settings)) {
        // 先落盘正文和本地记录。即使在等待总结时退出，也不丢已结算的这一幕。
        const provisional = { ...state, story:{...state.story,digest:localDigest(state.story)} }
        if (!persistSave(provisional,nextChat)) get().setToast('存档失败：浏览器存储空间不足')
        set({summarizing:true,streamText:mark ? flowingText(text) : text})
        state.story = { ...state.story, digest:await summarize(state.story,settings,controller.signal,history, accumulatedForDigest(text)) }
        if (get().state?.story !== committed.story || get().screen !== 'game') return
      } else {
        state.story = { ...state.story, digest:localDigest(state.story) }
        report('memory','本地','已记录卷 ' + entry.id + (settings.modules.memory.mode === 'local' ? ' · 本地整理' : ' · 本地续记'))
      }
    }
    if (activeController === controller) activeController = null
    set({
      state,
      chat: nextChat,
      streaming: false,
      summarizing: false,
      streamText: '',
      error: errorMessage ?? null,
      screen: outcome.ending ? 'ending' : get().screen,
      picker: null,
    })
    if (!persistSave(state, nextChat)) get().setToast('存档失败：浏览器存储空间不足')
  }

  if(actionId==='bag')return finish(asNarrator(outcome.facts.lines.join('\n')))
  if (!isApiReady(settings)) {
    if (direction) review = localReview(direction, outcome.facts.lines.join('\n'))
    report('main','本地','未连接正文模型 · 已生成本地简报')
    return finish(fallback())
  }

  let recallInfo = ''
  const narrationDone = beginRun('main','撰写正文','结合刚才的选择、判定和前情，续写这一幕。')
  const completion:Completion={onRecover:()=>narrationDone.extend('重新获取正文','只收到思考过程，正在重试一次'),onExtend:n=>narrationDone.extend('补写正文',`已写 ${n} 字，正在补写正文`)}
  let accumulated = ''
  let failure: string | null = null

  try {
    for await (const delta of narrateStream(
      settings,
      {
        state: outcome.state,
        facts: outcome.facts,
        verdict,
        results,
        onRecall: (count, through) => {
          recallInfo = settings.longMemory ? ' · 已读取记忆 ' + count + ' 条' + (through ? '，已总结到第 ' + through + ' 条' : '') : ''
        },
        chat: history,
        playerLine: userLine,
        customText,
        targetId,
        mark,
        eventContext,
        direction,
      },
      controller.signal,completion,
    )) {
      if (controller.signal.aborted || get().state?.story !== committed.story) break
      accumulated += delta
      set({ streamText: mark?flowingText(accumulated):accumulated })
      if (accumulated.length > 6000) break
    }
    const conflict=storyConflict(outcome.state,accumulated)
    if(conflict){
      accumulated=''
      throw new ReplyError(conflict)
    }
    narrationDone(controller.signal.aborted ? '已取消' : accumulated.trim() ? '已完成' : '已回退',
      (accumulated.trim() ? '正文 ' + lengthReport(accumulated,settings,completion) : '未收到正文，使用本地简报') + recallInfo)
    if (!controller.signal.aborted && accumulated.trim() && (settings.longMemory || direction)) {
      review = direction ? localReview(direction, accumulated) : { result: '暂缓', evidence: '', quote: '' }
      review.quote = localQuote(accumulated)
    } else {
      mode = '中断'
    }
  } catch (err) {
    mode = '中断'
    narrationDone(controller.signal.aborted ? '已取消' : '已回退', controller.signal.aborted ? '已停止生成' : safeReason(err) + recallInfo)
    if (!controller.signal.aborted) failure = safeReason(err)
  }

  if (accumulated.trim()) {
    await finish(accumulated, failure ?? undefined,!!failure || (controller.signal.aborted && mode==='中断' && !completion.extra))
  } else if (failure) {
    await finish(fallback(), `本幕暂用简报，可点「重试」重新生成。${failure}`,true)
  } else {
    await finish(fallback(),undefined,true)
  }
}
