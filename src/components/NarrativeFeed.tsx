import { STATUS_BY_ID } from '../engine/data/statuses'
import { DiceRecord } from './DiceRecord'

import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import PlayIcon from './play/PlayIcon'
import type { EventEntry } from './play/eventEntry'
import { useGameStore } from '../stores/game'
import { isApiReady, useSettingsStore } from '../stores/settings'
import { canRetryReply,currentFrame } from '../stores/turnHistory'
import { offlineNotice } from '../ai/offline'
import type { ChatMessage, GameState, StateChange, TurnLog } from '../types'
import { dateLabel, SLOT_NAMES } from '../engine/state'
import { splitProse, type Contact } from '../story/speech'
import PortraitSlot from './PortraitSlot'
import SpeechRow, {voiceContacts} from './SpeechRow'

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function renderNames(text: string, contacts: Contact[]) {
  if (contacts.length === 0) return text
  const pattern = new RegExp(`(${contacts.map((contact) => escapeRegExp(contact.name)).join('|')})`, 'g')
  return text.split(pattern).map((part, index) =>
    contacts.some((contact) => contact.name === part) ? (
      <strong className="prose-name" key={index}>{part}</strong>
    ) : (
      <span key={index}>{part}</span>
    ),
  )
}

function renderProse(
  text: string,
  contacts: Contact[],
  onNpcClick?: (npcId: string) => void,
  onPlayerClick?: () => void,
  onUnknownPortrait?: () => void,
  playerTitle = '',
  streaming = false,
  scenePerson?: string,
) {
  return splitProse(text,contacts,streaming,scenePerson).map(({text:part,speaker,unfinished},index)=>{
    if(speaker){
      const id=speaker.id
      const open=()=>id==='player'?onPlayerClick?.():id?onNpcClick?.(id):onUnknownPortrait?.()
      return <SpeechRow key={index} speaker={speaker} text={part} unfinished={unfinished} playerName={playerTitle} onOpen={open}/>
    }
    return part.split(/(?:\r?\n){2,}/).map((paragraph, line) => (
      <span key={`${index}-${line}`}>
        {line > 0 && <span className="prose-break" />}
        {renderNames(paragraph, contacts)}
      </span>
    ))
  })
}

function deltaOf(change: StateChange): number | null {
  if (typeof change.before !== 'number' || typeof change.after !== 'number') return null
  return change.after - change.before
}

function formatChange(change: StateChange,day:number): { text: string; tone: 'good' | 'bad' | 'neutral' } | null {
  if (change.path.startsWith('flag.')) return null
  if (change.path.endsWith('.met')) return {text:change.label,tone:'good'}
  if (change.path.startsWith('status.')) {
    const id=change.path.slice(7)
    const def=STATUS_BY_ID[id]
    // 旧回执曾把解除记录为状态总数减一。新回执保留生效期限，解除时记为空。
    const removed=change.after==null||Number(change.after)<Number(change.before)
    const weeks=Math.ceil((Number(change.after)-day)/7)
    const term=!removed&&weeks>0&&['injured','grounded','detained'].includes(id)?' · '+weeks+' 周':''
    return {text:(removed?(id==='injured'?'伤愈':'解除'+change.label):change.label)+term,
      tone:removed?(def?.tone==='bad'?'good':'neutral'):def?.tone??change.tone}
  }
  if (change.path === 'player.pregnancy') {
    return { text: change.after ? '诊出喜脉' : '胎息已尽', tone: change.after ? 'good' : 'bad' }
  }
  if (change.path === 'player.children') {
    return { text: `添了${change.label}`, tone: 'good' }
  }
  if (change.path === 'player.rank') {
    return { text: `位分：${String(change.before)} → ${String(change.after)}`, tone: change.tone }
  }
  const delta = deltaOf(change)
  if (delta != null) {
    if (delta === 0) return null
    return { text: `${change.label} ${delta > 0 ? '+' : ''}${delta}`, tone: change.tone === 'neutral' ? (delta > 0 ? 'good' : 'bad') : change.tone }
  }
  return { text: `${change.label}：${String(change.before ?? '—')} → ${String(change.after ?? '—')}`, tone: change.tone }
}

function receiptChanges(log?: TurnLog) {
  const rows: StateChange[]=[]
  for(const change of log?.changes ?? []) {
    const previous=change.path==='player.silver' ? rows.find(row=>row.path===change.path) : undefined
    if(previous){
      previous.after=change.after
      previous.tone=Number(previous.after)>Number(previous.before)?'good':'bad'
    }
    else rows.push({...change})
  }
  return rows.map(row=>formatChange(row,log?.day??0)).filter(Boolean) as Array<{ text: string; tone: string }>
}

function Receipt({ log, label }: { log?: TurnLog; label: string }) {
  const changes = receiptChanges(log)
  const visible = changes.slice(0, 8)
  return (
    <div className="receipt">
      <div className="receipt-head">
        <span className="receipt-seal">记</span>
        <span>{label}</span>
      </div>
      {visible.length > 0 && (
        <div className="receipt-changes">
          {visible.map((change, index) => (
            <span key={index} className={`receipt-chip tone-${change.tone}`}>
              {change.text}
            </span>
          ))}
          {changes.length > visible.length && <span className="receipt-more">+{changes.length - visible.length}</span>}
        </div>
      )}
      <DiceRecord rolls={log?.rolls}/>
      {log?.notes.filter((note) => note.length > 0).map((note, index) => (
        <p className="receipt-note" key={index}>{note}</p>
      ))}
    </div>
  )
}

function Prose({
  message,
  contacts,
  state,
  onNpcClick,
  onPlayerClick,
  onUnknownPortrait,
}: {
  message: ChatMessage
  contacts: Contact[]
  state: GameState
  onNpcClick?: (npcId: string) => void
  onPlayerClick?: () => void
  onUnknownPortrait?: () => void
}) {
  const brief = message.content.endsWith(offlineNotice)
  const people = !message.scene?.person && message.memoryId
    ? state.story?.memories.find(m=>m.id===message.memoryId)?.people : undefined
  const scenePerson = message.scene?.person ?? (people?.length===1 ? state.npcs.find(n=>n.id===people[0])?.name : undefined)
  const body = brief ? message.content.slice(0, -offlineNotice.length).split('\n\n（你这一日：')[0].trimEnd() : message.content
  return (
    <article className={`msg-prose ${message.variant === 'opening' ? 'msg-opening' : ''}`}>
      {message.variant === 'opening' && (
        <div className="opening-head">
          <span>初入宫闱</span>
          <span className="opening-seal">序</span>
        </div>
      )}
      <div className="prose-body">{message.variant==='opening'
        ? body.split(/\n\s*\n/).map((paragraph,i)=><p key={i}>{renderNames(paragraph,contacts)}</p>)
        : renderProse(body, contacts, onNpcClick, onPlayerClick, onUnknownPortrait, state.player.name, false, scenePerson)}</div>
      {!message.scene && message.variant !== 'opening' && (
        <div className="prose-foot">
          {brief && <span>引擎简报 · </span>}
          <span>{message.day == null ? dateLabel(state.world) : `第 ${Math.min(90,Math.floor(message.day / 7) + 1)} 周`}</span>
        </div>
      )}
    </article>
  )
}

export default function NarrativeFeed({
  state,
  chat,
  streaming,
  streamText,
  events,
  openEvents,
  onNpcClick,
  onPlayerClick,
  onUnknownPortrait,
}: {
  state: GameState
  chat: ChatMessage[]
  streaming: boolean
  streamText: string
  events: EventEntry
  openEvents: () => void
  onNpcClick?: (npcId: string) => void
  onPlayerClick?: () => void
  onUnknownPortrait?: () => void
}) {
  const contacts = useMemo(()=>voiceContacts(state),[state])
  const scrollRef = useRef<HTMLDivElement>(null)
  const [showLatest, setShowLatest] = useState(false)
  const lastUserId = useRef<string | null>(null)
  const last = chat.at(-1)
  const trail = useGameStore(s=>s.trail)
  const retryLast = useGameStore(s=>s.retryLast)
  const undoLast = useGameStore(s=>s.undoLast)
  const busy = useGameStore(s=>s.busy)
  const confirmUndo = useRef<HTMLDialogElement>(null)
  const [undoing,setUndoing]=useState(false)
  useLayoutEffect(()=>{if(undoing)confirmUndo.current?.showModal()},[undoing])
  const frame=currentFrame(trail,chat)
  const locked=busy||streaming||!!state.pendingEvent||!!state.ending
  const connected=useSettingsStore(s=>isApiReady(s.settings))
  const canRetry=!streaming && canRetryReply(chat,frame) && (connected || chat.slice(-3).some(m=>m.retryable))
  const required = events.kind==='required' && !streaming
  const optional = events.kind==='optional' && !streaming
  const message = required ? '有突发事件，请作出抉择。' + events.page.title
    : optional ? '可选事件 · ' + events.page.title : '暂无待处理的事件'
  const opening = streaming && chat.length===1 && last?.variant==='opening'
  const userId = chat.slice(-4).reverse().find((message) => message.role === 'user')?.id ?? ''
  // 重试时只替换屏幕上的预览，存档和导出仍使用原稿。
  const previewEnd = streaming && frame ? chat.findIndex(m=>m.id===frame.userId)+1 : 0
  const shown=previewEnd ? chat.slice(0,previewEnd+(frame?.receipt&&!frame.input?.mark?1:0)) : chat

  useLayoutEffect(() => {
    const node = scrollRef.current
    if (!node || !last || lastUserId.current === userId) return
    if (last.variant === 'opening') node.scrollTop = 0
    else if (lastUserId.current === null) node.scrollTop = node.scrollHeight
    else {
      const users = node.querySelectorAll<HTMLElement>('.msg-user')
      const target = users[users.length - 1]
      if (target) {
        const offset = target.getBoundingClientRect().top - node.getBoundingClientRect().top
        node.scrollTop += offset - 24
      }
    }
    lastUserId.current = userId
  }, [last, userId])

  useLayoutEffect(() => {
    const node = scrollRef.current
    const body = node?.querySelector('.narrative-inner')
    if (!node || !body) return
    const update = () => setShowLatest(node.scrollHeight - node.scrollTop - node.clientHeight > 96)
    const observer = new ResizeObserver(update)
    observer.observe(node)
    observer.observe(body)
    node.addEventListener('scroll', update)
    return () => {
      node.removeEventListener('scroll', update)
      observer.disconnect()
    }
  }, [])

  return (
    <>
    <div className="narrative" ref={scrollRef} tabIndex={0} aria-label="故事正文">
      <div className="narrative-inner">
        {shown.map((message) => {
          if (message.role === 'user') {
            if(message.scene){
              const {week,slot,key}=message.scene
              const label=key==='endDay'?'结束本周':message.content.replace(/^【([^】]+)】/,'$1　').replace(/^（([^）]+)）/,'$1　').trim()
              return <div className="msg-user scene-turn" key={message.id} data-message-id={message.id}>
                <span className="scene-clock">第{week}周 · {SLOT_NAMES[slot]}</span>
                <span className="scene-choice">{label}</span>
              </div>
            }
            return (
              <div className="msg-user" key={message.id} data-message-id={message.id}>
                <div className="msg-user-bubble">{message.content}</div>
                <PortraitSlot className="msg-user-portrait" player label="查看玩家信息" onClick={onPlayerClick} />
              </div>
            )
          }
          if (message.role === 'system') {
            if (message.variant === 'receipt') {
              const log = state.log.find((entry) => entry.id === message.logId)
              if(message.scene){
                const changes=receiptChanges(log)
                if(!changes?.length && !log?.rolls?.length)return null
                return <div key={message.id} className="scene-receipt" aria-label="本次变化">
                  <DiceRecord rolls={log?.rolls}/>
                  {changes?.map((change,i)=>change&&<span className={'tone-'+change.tone} key={i}>{change.text}</span>)}
                </div>
              }
              return <Receipt key={message.id} log={log} label={message.content} />
            }
            if (message.variant === 'error') {
              return (
                <div className="msg-notice msg-error" key={message.id}>
                  {message.content}
                </div>
              )
            }
            return (
              <div className="msg-notice" key={message.id}>
                {message.content}
              </div>
            )
          }
          return <Prose key={message.id} message={opening ? {...message,content:streamText || '正在生成入宫故事…'} : message} state={state} contacts={contacts} onNpcClick={onNpcClick} onPlayerClick={onPlayerClick} onUnknownPortrait={onUnknownPortrait} />
        })}

        {streaming && !opening && (
          <article className="msg-prose msg-streaming" style={{minHeight:'100%'}}>
            <div className="prose-body">
              {streamText ? renderProse(streamText, contacts, onNpcClick, onPlayerClick, onUnknownPortrait, state.player.name, true, shown.slice(-3).reverse().find(m=>m.role==='user')?.scene?.person) : <span className="thinking">正在生成…</span>}
              <span className="caret" />
            </div>
          </article>
        )}

        {!streaming && !state.pendingEvent && chat.length <= 1 && (
          <div className="narrative-hint">
            <span className="hint-rule" />
            选择一项行动，或直接输入你想做的事。
          </div>
        )}
      </div>
    </div>
    <nav className="turn-tools" aria-label="剧情操作">
      <button type="button" className="event-trigger" aria-label="事件" aria-haspopup="dialog" aria-describedby="event-status"
        data-kind={streaming?'none':events.kind} data-cue="leaf" disabled={busy || streaming || events.kind==='direct' || !!state.ending}
        title={message} onClick={openEvents}>
        <span><PlayIcon name="bell"/>事件</span>
        {optional && <small>可选</small>}
        {required && <><small>待抉择</small><em>{events.page.title}</em><PlayIcon name="forward"/></>}
      </button>
      <span id="event-status" role="status" aria-atomic="true">{streaming?'':message}</span>
      {showLatest && chat.length > 1 && (
        <button className="play-latest" onClick={() => {
          const node = scrollRef.current
          if (node) node.scrollTop = node.scrollHeight
        }}><PlayIcon name="down" />最新</button>
      )}
      {!required && canRetry && <button disabled={locked} title={frame?'重新生成这段正文，保留判定和消耗':'按原入宫资料重新生成开篇'}
        onClick={()=>{
          lastUserId.current=frame?'':'opening'
          void retryLast()
        }}><PlayIcon name="retry"/>重试</button>}
      {!required && <button disabled={locked||!frame} title={frame?'撤销本幕，恢复行动前的进度':'没有可恢复的上一条'}
        onClick={()=>setUndoing(true)}><PlayIcon name="undo"/>返回上一条</button>}
    </nav>
    {undoing&&frame&&<dialog ref={confirmUndo} className="play-panel undo-dialog" aria-label="返回上一条" onClose={()=>setUndoing(false)}>
      <h2>返回上一条？</h2>
      <p className="undo-label">{frame.input?.playerLine??frame.scene.title}</p>
      <p>撤销这条记录和之后的操作，恢复当时的时辰、物品、人物关系与记忆。</p>
      <div>
        <button className="hub-btn" onClick={()=>confirmUndo.current?.close()}>取消</button>
        <button className="hub-btn is-primary" onClick={()=>{confirmUndo.current?.close();setUndoing(false);undoLast()}}>确认返回</button>
      </div>
    </dialog>}
    </>
  )
}
