import {attemptWarning} from '../engine/attempt'
import HealthPanel,{ActivityLabel} from '../components/play/HealthPanel'
import { Bulletin, BulletinButton } from '../components/play/Bulletin'
import BagPanel from '../components/play/BagPanel'
import { activeTasks,showActivity,useHealth } from '../stores/health'
import {cue} from '../sound'
import { flushSync } from 'react-dom'
import { type CSSProperties, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { KEYS, loadJSON, saveJSON } from '../lib/storage'
import PlayIcon from '../components/play/PlayIcon'
import { courtFadeDuration, useCourtFrames, PalaceWindow, WatchMark } from '../components/play/CourtLight'
import { useGameStore } from '../stores/game'
import { isApiReady, useSettingsStore } from '../stores/settings'
import { dateLabel, fullName, seasonLabel, weatherLabel, weekOf } from '../engine/state'
import { playerTitle } from '../engine/data/ranks'
import NarrativeFeed from '../components/NarrativeFeed'
import FullscreenButton from '../components/FullscreenButton'
import EventModal from '../components/EventModal'
import { eventEntry, type EventEntry } from '../components/play/eventEntry'
import PickerModal from '../components/PickerModal'
import HubModal from '../components/hub/HubModal'
import ActionPanel from '../components/play/ActionPanel'
import PlayerPanel, { PlayerLinks } from '../components/play/PlayerPanel'

const sizes = ['标准', '大字', '特大']

export default function GameView() {
  const state = useGameStore((store) => store.state)
  const chat = useGameStore((store) => store.chat)
  const streaming = useGameStore((store) => store.streaming)
  const streamText = useGameStore((store) => store.streamText)
  const busy = useGameStore((store) => store.busy)
  const submitText = useGameStore((store) => store.submitText)
  const stopNarration = useGameStore((store) => store.stopNarration)
  const openSettings = useGameStore((store) => store.openSettings)
  const hubOpen = useGameStore(store=>store.hubOpen)
  const hubTab = useGameStore(store=>store.hubTab)
  const openHub = useGameStore((store) => store.openHub)
  const offline = useSettingsStore((store) => !isApiReady(store.settings))

  const events = useMemo(()=>state && eventEntry(state), [state])
  const [openedEvent, setOpenedEvent] = useState<EventEntry>()
  const [panel, setPanel] = useState<'player' | 'action' | 'news' | 'bag' | null>(null)
  const runs = useHealth(store=>store.runs)
  const [working]=activeTasks(runs)
  const monitorOpen=useHealth(s=>s.open)
  const worldBusy = busy && runs.world?.status === '运行中'
  const extending = streaming && runs.main?.extending
  const summarizing = useGameStore(store=>store.summarizing) && runs.memory?.status === '运行中'
  const revisingOpening = extending && chat.length===1 && chat[0].variant==='opening'
  const stopLabel = runs.main?.task==='重新获取正文' ? '停止重试' : revisingOpening ? '停止修订' : extending ? '停止补写' : summarizing ? '本地整理' : '停止生成'
  const dialog = useRef<HTMLDialogElement>(null)
  const [text, setText] = useState('')
  const [inputIssue,setInputIssue]=useState('')
  const warning=useMemo(()=>state&&!busy&&!streaming?attemptWarning(state,text):undefined,[state,busy,streaming,text])
  const input=useRef<HTMLTextAreaElement>(null)
  const [writing, setWriting] = useState(false)
  const [panorama, setPanorama] = useState(false)
  // 例如输入框打开时从地图行动触发风波，收起键盘露出事件入口，保留草稿。
  useLayoutEffect(()=>{
    if(events?.kind==='required' && !streaming && writing){
      input.current?.blur()
      setWriting(false)
    }
  },[events?.kind,streaming,writing])
  const togglePanorama=()=>setPanorama(value=>!value)
  const press=useRef<{x:number;y:number}|undefined>(undefined)
  useEffect(()=>{
    if(!panorama || writing || panel || hubOpen || monitorOpen)return
    const escape=(event:KeyboardEvent)=>{
      if(event.key==='Escape' && !document.querySelector('dialog[open],.modal-backdrop'))setPanorama(false)
    }
    window.addEventListener('keydown',escape)
    return ()=>window.removeEventListener('keydown',escape)
  },[panorama,writing,panel,hubOpen,monitorOpen])
  const opener=useRef<HTMLButtonElement>(null)
  const play=useRef<HTMLDivElement>(null)
  const fold=()=>{
    input.current?.blur()
    setWriting(false)
    opener.current?.focus({preventScroll:true})
  }
  useEffect(()=>{
    const el=play.current, viewport=window.visualViewport
    if(!el||!viewport||!writing)return
    const fit=()=>{
      if(Math.abs(viewport.scale-1)>.02)return
      el.style.setProperty('--visible-height',viewport.height+'px')
      el.style.setProperty('--viewport-top',viewport.offsetTop+'px')
      el.classList.toggle('keyboard', viewport.height<window.innerHeight-100)
    }
    fit()
    viewport.addEventListener('resize',fit)
    viewport.addEventListener('scroll',fit)
    return ()=>{
      viewport.removeEventListener('resize',fit)
      viewport.removeEventListener('scroll',fit)
      el.style.removeProperty('--visible-height')
      el.style.removeProperty('--viewport-top')
      el.classList.remove('keyboard')
    }
  },[writing])
  const [size, setSize] = useState(() => {
    const saved = loadJSON<number>(KEYS.readingSize, 0)
    return Number.isInteger(saved) && sizes[saved] ? saved : 0
  })
  const cycleSize = () => {
    const next = (size + 1) % sizes.length
    setSize(next)
    saveJSON(KEYS.readingSize, next)
  }

  // 背包与人物共用同一扇窗口。浏览人物志时暂时让出顶层，保留原页滚动位置。
  const picking=useGameStore(store=>!!store.picker)
  const initialTurn=useRef(state?.meta.turn)
  const finishedAction=panel==='action' && (streaming || busy || initialTurn.current!==state?.meta.turn)
  const panelVisible=!!panel && !hubOpen && !(panel==='action'&&(!!state?.pendingEvent||picking||finishedAction))
  useLayoutEffect(()=>{
    if(finishedAction)setPanel(null)
    if(panel!=='action')initialTurn.current=state?.meta.turn
  },[panel,finishedAction,state?.meta.turn])
  useLayoutEffect(() => {
    const node = dialog.current
    if (!node || !panelVisible) return
    node.showModal()
    return () => node.close()
  }, [panelVisible])
  useLayoutEffect(()=>{
    if(panel==='player' && ((hubOpen && hubTab!=='atlas') || streaming || busy || events?.kind==='direct')) setPanel(null)
  },[panel,hubOpen,hubTab,streaming,busy,events?.kind])

  const frames = useCourtFrames(state?.world)
  if (!state || !events) return null
  const p = state.player
  const pending = !!state.pendingEvent
  const readingEvent = events.kind === 'direct' || events === openedEvent
  const locked = streaming || busy || pending || Boolean(state.ending)
  const slot = state.world.slot ?? 0
  const { watch, sky } = frames[frames.length - 1]
  const scenery = <PalaceWindow frames={frames}/>

  const send = () => {
    const value = text.trim()
    if (!value || locked) return
    cue('letter')
    setInputIssue('')
    setText('')
    if(writing)fold()
    void submitText(value).then(issue=>{
      if(!issue)return
      flushSync(()=>{setText(value);setInputIssue(issue.reason);if(writing)setWriting(true)})
      input.current?.focus({preventScroll:true})
    })
  }

  const rank = playerTitle(p)
  const actionLabel = slot >= 4 ? '深夜' : '行动选项'
  const progress = slot >= 4 ? '结束本周或额外行动' : `第 ${slot + 1} / 4 次`
  const closePanel = () => setPanel(null)
  const startWriting=(draft='')=>{
    flushSync(()=>{
      closePanel()
      if(!text.trim()&&draft){setText(draft);setInputIssue('')}
      if(window.matchMedia('(max-width:900px),(max-height:530px)').matches)setWriting(true)
    })
    input.current?.focus({preventScroll:true})
  }

  return (
    <div ref={play} className="play-screen" data-panorama={panorama&&!writing} data-writing={writing} style={{ '--court-fade': courtFadeDuration } as CSSProperties} data-size={size} data-watch={watch} data-season={state.world.season} data-sky={sky}>
      <div className="study-window" id="court-view">
        {scenery}<i/><i/>
        <button type="button" className="court-toggle" aria-expanded={panorama} disabled={writing}
          aria-label={`${panorama?'收起':'展开'}全景，${state.world.season}季${watch}的宫殿和湖面，${weatherLabel(state.world.weather)}`}
          onPointerDown={e=>{press.current=e.isPrimary?{x:e.clientX,y:e.clientY}:undefined}}
          onPointerMove={e=>{
            const start=press.current
            if(start&&Math.hypot(e.clientX-start.x,e.clientY-start.y)>9)press.current=undefined
          }}
          onPointerCancel={()=>{press.current=undefined}}
          onClick={e=>{
            if(e.detail===0||press.current)togglePanorama()
            press.current=undefined
          }}/>
      </div>
      <button className="scene-toggle" type="button" aria-controls="court-view" aria-expanded={panorama}
        aria-label={panorama?'收起全景':'全景'} onClick={togglePanorama}>
        <span>{panorama?'收起':'全景'}<svg width="15" height="15" aria-hidden="true" viewBox="0 0 20 20">
          <path d="m4 7 6 6 6-6" stroke="currentColor" strokeWidth="1.8" fill="none"/>
        </svg></span>
      </button>
      <BulletinButton state={state} open={()=>setPanel('news')} disabled={pending||writing||busy||streaming}/>
      <header className="play-top">
        <div className="play-time">
          <button className="watch-check" data-working={!!working} aria-label="AI 状态" title="查看 AI 实时状态" aria-haspopup="dialog" onClick={()=>showActivity()}><WatchMark frames={frames}/><small>AI 状态</small></button>
          <div>
            <b>{dateLabel(state.world)}</b>
            {working?<ActivityLabel task={working}/>:<span className="play-calendar">第{weekOf(state.world)}周 · <span className="calendar-season">{state.world.season} · </span>{watch} · {weatherLabel(state.world.weather)}</span>}
          </div>
          <span className="play-season">{seasonLabel(state.world.season)}</span>
          <span className="short-watch">{state.world.season} · {watch}</span>
        </div>
        <button className="play-location" onClick={() => openHub('map')}>
          <PlayIcon name="pin" />{state.world.location}
        </button>
        <nav className="play-top-side" aria-label="对局工具">
          <button className="play-top-btn" onClick={() => openHub('map')} aria-label="地图">
            <PlayIcon name="world" /><span>地图</span>
          </button>
          <button className="play-top-btn play-font" onClick={cycleSize}
            aria-label={`切换字号，当前${sizes[size]}`} title={`切换字号 · ${sizes[size]}`}>字<sup>{['', '＋', '＋＋'][size]}</sup></button>
          <button className="play-top-btn" onClick={() => openSettings(true)} aria-label="设置">
            <PlayIcon name="settings" /><span>设置</span>
          </button>
          <FullscreenButton className="play-top-btn" icon={<PlayIcon name="expand" />} />
        </nav>
      </header>

      <main className="play-story">
        <NarrativeFeed
          state={state}
          chat={chat}
          streaming={streaming}
          streamText={streamText}
          events={events}
          openEvents={()=>setOpenedEvent(events)}
          onNpcClick={(npcId) => openHub('roster', npcId)}
          onPlayerClick={() => setPanel('player')}
          onUnknownPortrait={() => openHub('roster')}
        />
      </main>

      <aside className="play-choices" aria-label="宫中生活">
        <div className="play-ledger">
          <button className="play-choice play-profile" onClick={() => setPanel('player')} aria-label="玩家信息">
            <span className="play-name">{fullName(p)}</span>
            <b>{rank}</b>
            <small>玩家信息 <PlayIcon name="forward" /></small>
            <em>{state.world.location} · 银 {p.silver} 两</em>
          </button>
          <div className="play-resources">
            <dl>
              <div><dt>银两</dt><dd>{p.silver}</dd></div>
              <div><dt>晋位值</dt><dd>{p.merit}</dd></div>
              <div><dt>皇帝好感</dt><dd>{state.npcs.find((npc) => npc.id === 'emperor')?.affection ?? '—'}</dd></div>
            </dl>
          </div>
          <PlayerLinks onBag={()=>setPanel('bag')} />
        </div>
        <div className="play-turn">
          <div className="play-brief">
            <span>{watch}</span><em>{progress}</em>
          </div>
          <div className="turn-marks" aria-hidden="true">
            {[0, 1, 2, 3].map((index) => <i key={index} className={index <= slot ? 'is-lit' : ''} />)}
          </div>
          <button className="play-choice is-action" disabled={locked} onClick={() => setPanel('action')}>
            <PlayIcon name="fan" /><b>{actionLabel}</b>
            <em>{progress}</em><PlayIcon name="forward" />
          </button>
        </div>
      </aside>

      <div className="play-input" id="brush-input">
        <button type="button" className="fold-input" onClick={fold}>收起</button>
        <PlayIcon name="brush" />
        <div className="play-writing">
        <textarea
          ref={input}
          value={text}
          aria-label="自由行动"
          aria-describedby={inputIssue||warning?'action-note':undefined}
          onChange={(event) => {setText(event.target.value);setInputIssue('')}}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return
            if (event.key === 'Escape'&&writing) fold()
            if (event.key === 'Enter' && !event.shiftKey && (!writing || event.ctrlKey || event.metaKey)) {
              event.preventDefault()
              send()
            }
          }}
          rows={2}
          placeholder={extending ? runs.main?.detail : pending ? '请先点「事件」作出抉择' : summarizing ? '正在总结剧情…' : streaming ? '正在写正文…' : worldBusy ? '正在生成下周动态…' : busy && runs.dice?.status==='运行中' ? '正在判定成败…' : busy ? '正在理解行动…' : offline ? '离线简报 · 可在设置中配置模型' : '写下想做的事和对象…'}
          disabled={locked}
        />
        {(inputIssue||warning)&&<small className="attempt-hint" id="action-note" role="status">{inputIssue||warning}</small>}
        </div>
        {streaming ? (
          <button className="play-send is-stop" onClick={stopNarration}>{stopLabel}</button>
        ) : (
          <button className="play-send" onClick={send} disabled={locked || !text.trim()}>发送</button>
        )}
      </div>

      <nav className="play-dock" aria-label="操作栏">
        <button onClick={()=>setPanel('player')} aria-label="玩家信息"><PlayIcon name="people"/>人物</button>
        <button onClick={()=>setPanel('action')} className="dock-action" disabled={locked} aria-label={actionLabel}>
          <PlayIcon name="fan"/>{slot>=4?'深夜':'行动'}<small>{slot>=4?'结束本周':(slot+1)+'/4'}</small>
        </button>
        {streaming?<button onClick={stopNarration}>{stopLabel}</button>:
          <button ref={opener} className="dock-write" aria-label="输入" disabled={locked} aria-expanded={writing} aria-controls="brush-input"
            onClick={()=>startWriting()}>
            <PlayIcon name="brush"/>输入{text.trim()&&<i aria-label="草稿"/>}
          </button>}
      </nav>

      {worldBusy && <button className="week-wait" onClick={stopNarration}>正在推演下周 · 点此改用本地</button>}
      {panel && (
        <dialog ref={dialog} className="play-panel" aria-label={panel === 'bag' ? '背包' : panel === 'news' ? '双周见闻' : panel === 'player' ? '玩家信息' : '行动选项'}
          onCancel={closePanel} onClick={(event) => { if (event.target === event.currentTarget) closePanel() }}>
          {panel==='bag'&&<BagPanel state={state} back={()=>setPanel('player')} close={closePanel}/>}
          {panel==='news'&&<Bulletin state={state} close={closePanel}/>}
          {panel==='player'&&<PlayerPanel open onClose={closePanel} onBag={()=>setPanel('bag')}/>}
          {panel==='action'&&<ActionPanel open onClose={closePanel} onWrite={startWriting}/>} 
        </dialog>
      )}
      <HubModal />
      {monitorOpen&&<HealthPanel/>}
      {readingEvent && <EventModal entry={events} close={()=>setOpenedEvent(undefined)} />}
      <PickerModal />
    </div>
  )
}
