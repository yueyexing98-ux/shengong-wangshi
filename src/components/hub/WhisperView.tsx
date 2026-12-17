import {inspectRole} from '../../engine/roleCheck'
import {VoiceText} from '../SpeechRow'
import { TaskLink } from '../play/HealthPanel'
import { useEffect, useRef, useState } from 'react'
import type { GameState } from '../../types'
import { whisperStatus } from '../../engine/whisper'
import { useGameStore } from '../../stores/game'
import { quoted, whisperParts } from '../../story/speech'
import {roleOf} from '../../engine/life'
import PortraitSlot from '../PortraitSlot'
import { Seal } from '../ui'

function WhisperText({text,letter}:{text:string;letter:boolean}){
  if(letter){
    const body=text.replace(/^[^\n：]{1,20}(?:在回笺上写道|亲笔回道)：/,'')
    return <span className="whisper-letter">{quoted(body)}</span>
  }
  return <>{whisperParts(text).map((part,i)=>part.aside?
    <span className="whisper-aside" key={i}>{part.text}</span>:
    <VoiceText className="whisper-speech" key={i} text={part.text}/>)}</>
}

const TOPICS = ['寒暄', '试探', '示好', '赔罪', '闲话']

const TOPIC_TEXT: Record<string, string> = {
  寒暄: '这几日可还好？忙起来也记得按时用饭。',
  试探: '有件事我只听了半截。你那边可听说什么了？',
  示好: '方才见了一样好玩的东西，头一个就想说给你听。',
  赔罪: '那句话是我说重了，给你赔个不是。',
  闲话: '难得有空，你平日都拿什么消遣？',
}

export default function WhisperView({ state, npcId }: { state: GameState; npcId: string }) {
  const npc = state.npcs.find((entry) => entry.id === npcId)
  const thread = state.whispers[npcId]
  const status = whisperStatus(state, npcId)
  const [text, setText] = useState('')
  const sendWhisper = useGameStore((store) => store.sendWhisper)
  const endWhisper = useGameStore((store) => store.endWhisper)
  const whisperStreaming = useGameStore((store) => store.whisperStreaming)
  const whisperText = useGameStore((store) => store.whisperText)
  const busy = useGameStore((store) => store.busy)
  const bodyRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const node = bodyRef.current
    if (node) node.scrollTop = node.scrollHeight
  }, [thread?.messages.length, whisperText])

  if (!npc) return <p className="hub-empty">这个人已经不在宫里了。</p>

  const submit = () => {
    const value = text.trim()
    if (!value || whisperStreaming || busy) return
    const check=inspectRole(state,value,true)
    if('issue' in check){useGameStore.getState().setToast(check.issue.reason);return}
    setText('')
    void sendWhisper(value)
  }

  return (
    <div className="whisper-view">
      <header className="whisper-head">
        <Seal char={npc.title.slice(0, 1)} small />
        <div>
          <h3>{npc.role==='outside'?'写信':'私聊'} · {npc.title}</h3>
          <p>
            好感 {npc.affection} · 信任 {npc.trust} · 本周已用 {status.usedToday}/3
          </p>
        </div>
        <button className="hub-btn" disabled={busy || whisperStreaming} onClick={() => void endWhisper()}>
          {busy ? '正在更新关系…' : '结束会话'}
        </button>
      </header>

      <div className="whisper-body" ref={bodyRef}>
        {(!thread || thread.messages.length === 0) && (
          <p className="whisper-empty">
            {npc.role==='outside'?'有什么不便当面说的，写在信里吧。':'想同对方说些什么？'}
          </p>
        )}
        {(thread?.messages ?? []).map((message, index) => (
          <div key={index} className={`whisper-msg ${message.role === 'player' ? 'is-player' : 'is-npc'}`}>
            <PortraitSlot className="whisper-portrait" player={message.role==='player'} role={roleOf(npc.id)} label="对话肖像" />
            <div className="whisper-lines">
              <span className="whisper-who">{message.role === 'player' ? state.player.name : <>{npc.name}<small>{npc.title}</small></>}</span>
              <WhisperText letter={npc.role==='outside'} text={message.text}/>
            </div>
          </div>
        ))}
        {whisperStreaming && (
          <div className="whisper-msg is-npc">
            <PortraitSlot className="whisper-portrait" role={roleOf(npc.id)} label="对话肖像" />
            <div className="whisper-lines">
              <span className="whisper-who">{npc.name}<small>{npc.title}</small></span>
              <WhisperText letter={npc.role==='outside'} text={whisperText || '……'}/>
            </div>
          </div>
        )}
      </div>

      <div className="whisper-topics">
        <TaskLink name="whisper"/>
        {TOPICS.map((topic) => (
          <button
            key={topic}
            disabled={whisperStreaming || busy}
            onClick={() => {
              if (whisperStreaming || busy) return
              void sendWhisper(TOPIC_TEXT[topic] ?? topic)
            }}
          >
            {topic}
          </button>
        ))}
      </div>

      <div className="whisper-input">
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              submit()
            }
          }}
          rows={2}
          placeholder={npc.role==='outside'?(whisperStreaming?'等待回信…':'输入信件内容…'):whisperStreaming?'对方正在说话……':'说点什么……'}
          disabled={whisperStreaming || busy}
        />
        <button className="hub-btn is-primary" onClick={submit} disabled={whisperStreaming || busy || text.trim().length === 0}>
          发送
        </button>
      </div>

      <footer className="whisper-foot">
        私聊不占行动。每周最多三人，每人一次。聊完才结算好感和信任。
      </footer>
    </div>
  )
}
