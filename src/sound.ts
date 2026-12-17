import {useEffect} from 'react'
import {create} from 'zustand'
import {loadJSON,saveJSON} from './lib/storage'
import {useGameStore} from './stores/game'
import {eventScore,type Track} from './story/score'

type Preferences = { muted:boolean; musicEnabled:boolean; effectsEnabled:boolean; eventMusic:boolean; music:number; effects:number }
const defaults:Preferences={muted:false,musicEnabled:true,effectsEnabled:true,eventMusic:true,music:55,effects:35}
const canPlayEffects=(p:Preferences)=>!p.muted&&p.effectsEnabled&&p.effects>0
const key='shengong.sound.v1'
const saved=loadJSON<Partial<Preferences>>(key,{})
const percent=(value:number|undefined,fallback:number)=>
  typeof value==='number'&&Number.isFinite(value)?Math.max(0,Math.min(100,Math.round(value))):fallback
type SoundStore={
  prefs:Preferences
  ready:boolean
  unavailable:boolean
  adjust:(patch:Partial<Preferences>)=>void
}
export const useSound=create<SoundStore>((set,get)=>({
  prefs:{muted:saved?.muted===true,musicEnabled:saved?.musicEnabled!==false,effectsEnabled:saved?.effectsEnabled!==false,eventMusic:saved?.eventMusic!==false,
    music:percent(saved?.music,defaults.music),effects:percent(saved?.effects,defaults.effects)},
  ready:false,unavailable:false,
  adjust:patch=>{
    const prefs={...get().prefs,...patch}
    set({prefs})
    saveJSON(key,prefs)
    if(!prefs.muted)unlock()
    mix()
  }
}))

// Cue order matches tools/compose-study.py. Each cut has silence at the tail.
const cuts={leaf:0,turn:1,scroll:2,seal:3,brush:4,token:5,letter:6,jade:7,notice:8,finish:9}
type Cue=keyof typeof cuts
type Channel={source:AudioBufferSourceNode;gain:GainNode;start:number;track:Track}
type Mixer={ctx:AudioContext;music:GainNode;effects:GainNode}
let mixer:Mixer|undefined
let current:Channel|undefined
let bank:AudioBuffer|undefined
let loadingBank:Promise<void>|undefined
let pending:AbortController|undefined
let requested:Track|undefined
const position:Partial<Record<Track,number>>={}
let transition:number|undefined
let active=false
let pageHidden=false
const hidden=()=>pageHidden||document.hidden
type Game = ReturnType<typeof useGameStore.getState>
function theme({screen,streaming,state}:Game):Track{
  if(screen==='menu'||screen==='create')return 'shenxian'
  if(!useSound.getState().prefs.eventMusic)return 'taohua'
  if(screen==='ending')return 'parting'
  return streaming?'taohua':eventScore(state?.pendingEvent)
}

function connect(ctx:AudioContext){
  const node=ctx.createGain()
  node.gain.value=0
  node.connect(ctx.destination)
  return node
}
function level(node:GainNode,value:number,seconds=.045){
  const now=node.context.currentTime
  node.gain.cancelScheduledValues(now)
  node.gain.setTargetAtTime(value,now,seconds)
}
async function decode(ctx:AudioContext,name:Track|'desk',signal?:AbortSignal){
  const file=await fetch(import.meta.env.BASE_URL+'sound/'+name+'.mp3',{signal})
  if(!file.ok)throw Error(name)
  return ctx.decodeAudioData(await file.arrayBuffer())
}
function loadCues(ctx:AudioContext){
  if(bank)return
  if(loadingBank)return loadingBank
  // 慢连接可以等，卡死的请求必须释放，下一次试听才能重新下载。
  const controller=new AbortController()
  const timeout=window.setTimeout(()=>controller.abort(),7500)
  loadingBank=decode(ctx,'desk',controller.signal).then(buffer=>{if(mixer?.ctx===ctx)bank=buffer})
    .catch(()=>{}).finally(()=>{
      window.clearTimeout(timeout)
      if(mixer?.ctx===ctx)loadingBank=undefined
    })
  return loadingBank
}
function retire(channel:Channel,immediate=false){
  const {source,gain,track,start}=channel
  const now=gain.context.currentTime
  position[track]=(now-start)%(source.buffer?.duration||1)
  level(gain,0,immediate ? .011 : .43)
  source.onended=()=>{source.disconnect();gain.disconnect()}
  source.stop(now+(immediate ? .08 : 2.35))
}

// Keep a single looping score between transitions. A delayed decode cannot restore a previous screen.
async function changeTrack(bus:Mixer,track:Track){
  if(requested===track)return
  pending?.abort()
  requested=track
  if(current?.track===track)return
  const controller=new AbortController()
  pending=controller
  try{
    const buffer=await decode(bus.ctx,track,controller.signal)
    if(controller.signal.aborted||mixer!==bus||requested!==track)return
    const source=bus.ctx.createBufferSource()
    source.buffer=buffer
    source.loop=true
    const gain=bus.ctx.createGain()
    gain.gain.value=0
    source.connect(gain).connect(bus.music)
    const now=bus.ctx.currentTime
    const offset=position[track]??0
    source.start(now,offset)
    if(current)retire(current)
    current={source,gain,track,start:now-offset}
    level(gain,1,.58)
    useSound.setState({unavailable:false})
  }catch{
    if(controller.signal.aborted||mixer!==bus)return
    requested=undefined
    if(track!=='taohua'&&track!=='shenxian'){
      // 附加曲目加载失败时，标准伴奏仍能继续。
      void changeTrack(bus,'taohua')
      return
    }
    if(current){retire(current);current=undefined}
    useSound.setState({unavailable:true})
  }
}
function mix(){
  if(!mixer)return
  const {ctx,music,effects}=mixer
  const {prefs}=useSound.getState()
  const quiet=prefs.muted||hidden()
  const scoreOn=prefs.musicEnabled && prefs.music>0
  level(music,quiet||!scoreOn?0:prefs.music*.01,quiet||!scoreOn ? .019 : .09)
  level(effects,quiet||!prefs.effectsEnabled?0:prefs.effects*.006,.015)
  if(prefs.muted||!scoreOn){
    pending?.abort()
    requested=undefined
    if(current){retire(current,true);current=undefined}
  }
  if(quiet)return
  // 等待浏览器允许播放时先解码配乐。挂起的音频时钟会在第一次交互时从头开始。
  if(scoreOn)void changeTrack(mixer,theme(useGameStore.getState()))
  if(canPlayEffects(prefs))void loadCues(ctx)
}
function openMixer(){
  if(mixer||!window.AudioContext)return
  let ctx:AudioContext
  try{ctx=new AudioContext({sampleRate:32000})}catch{ctx=new AudioContext()}
  mixer={ctx,music:connect(ctx),effects:connect(ctx)}
  ctx.onstatechange=()=>{
    if(mixer?.ctx!==ctx)return
    useSound.setState({ready:ctx.state==='running'})
    mix()
  }
  useSound.setState({ready:ctx.state==='running'})
  mix()
}
export function unlock(){
  if(hidden()||useSound.getState().prefs.muted)return
  try{
    openMixer()
    if(!mixer){useSound.setState({unavailable:true});return}
    if(mixer.ctx.state!=='running')void mixer.ctx.resume().catch(()=>{})
    else if(!requested&&transition===undefined)mix()
  }catch{useSound.setState({unavailable:true})}
}
export function saveSoundSettings(){
  return saveJSON(key,useSound.getState().prefs)
}

export function resetSoundSettings(){
  useSound.getState().adjust(defaults)
}

export function toggleSound(){
  const {prefs,ready,adjust}=useSound.getState()
  if(!prefs.muted&&!ready)unlock()
  else adjust({muted:!prefs.muted})
}

let last=-1000
let turn=false
export function cue(key:Cue){
  const {prefs}=useSound.getState()
  if(!mixer||hidden()||!canPlayEffects(prefs))return
  const {ctx}=mixer
  const sent=performance.now()
  if(sent-last<145)return
  last=sent
  if(!bank||ctx.state!=='running'){
    // The first action may precede the audio unlock. Never replay a late cue.
    const deferred=loadingBank??(bank?ctx.resume():undefined)
    if(deferred)void deferred.then(()=>{
      if(ctx.state!=='running')return
      if(mixer?.ctx===ctx&&bank&&last===sent&&performance.now()-sent<210){last=-1000;cue(key)}
    }).catch(()=>{})
    return
  }
  playCue(mixer,bank,key)
}

function playCue({ctx,effects}:Mixer,buffer:AudioBuffer,key:Cue){
  if(key==='leaf'&&(turn=!turn))key='turn'
  const node=ctx.createBufferSource()
  node.buffer=buffer
  node.connect(effects)
  node.onended=()=>node.disconnect()
  node.start(0,cuts[key]*2,1.96)
  return node
}

// 主动试听不走普通点击的节流与过期逻辑。等待浏览器解锁和音效文件解码，失效的请求不补播。
export async function previewCue(key:Cue,signal:AbortSignal){
  if(hidden()||!canPlayEffects(useSound.getState().prefs))return false
  try{
    openMixer()
    if(!mixer)return false
    const bus=mixer
    const {ctx}=bus
    await Promise.all([ctx.state==='running'?undefined:ctx.resume(),loadCues(ctx)])
    if(signal.aborted||hidden()||mixer!==bus||!bank||ctx.state!=='running'||!canPlayEffects(useSound.getState().prefs))return false
    const node=playCue(bus,bank,key)
    signal.addEventListener('abort',()=>node.stop(),{once:true})
    return true
  }catch{return false}
}

// Only completed actions have a sound. No listeners on typing, hover, scroll, zoom or narrative tokens.
function interaction(event:MouseEvent){
  const el=event.target instanceof Element?event.target.closest('button,summary,[data-cue]'):null
  if(!el||el.matches(':disabled,[aria-disabled=true]')||el.closest('[data-audio-settings]'))return
  if(el.closest('.map-viewport'))return // MapView detects drag cancellation before calling cue().
  const explicit=el.getAttribute('data-cue')
  if(explicit&&Object.hasOwn(cuts,explicit)){cue(explicit as Cue);return}
  if(el.matches('.play-location,.play-top-btn[aria-label="地图"]'))cue('scroll')
  else if(el.matches('.map-index button,.map-locate,.creation-option,.ambition-card,.difficulty-card'))cue('jade')
  else if(el.matches('.dock-write'))cue('brush')
  else if(el.matches('.event-option,.action-inline .hub-btn.is-primary,.picker-row'))cue('seal')
  else if(el.matches('.whisper-topics button,.whisper-input button'))cue('letter')
  else if(el.matches('.dock-action,.play-choice.is-action,.action-category,.action-list-row,.roster-person'))cue('token')
  else if(el.matches('.gate-action,.gate-links button,.creation-step,.creation-foot button,.summary-toggle,.play-profile,.play-dock [aria-label="玩家信息"],.play-links button,.hub-nav-item,.settings-nav button,.xi-list button,.xi-return,summary'))cue('leaf')
}

export function useStudySound(){
  useEffect(()=>{
    active=true
    pageHidden=false
    const onKey=(e:KeyboardEvent)=>{if(!e.repeat&&!e.isComposing&&!(e.target instanceof Element&&e.target.closest('[data-audio-settings]')))unlock()}
    const hide=()=>{
      if(hidden()){
        if(!mixer)return
        mix()
        void mixer.ctx.suspend().catch(()=>{})
      }else{
        // 在后台新开的标签页第一次显示时也要启动。
        unlock()
        mix()
      }
    }
    const away=()=>{pageHidden=true;hide()}
    const back=()=>{pageHidden=false;hide()}
    const off=useGameStore.subscribe((s,old)=>{
      const track=theme(s)
      if(s.screen!==old.screen || track!==theme(old)){
        window.clearTimeout(transition)
        transition=undefined
        // 快速翻过的事件不插播。退出事件后留一小段余韵，连续来信不重启音乐。
        if(requested!==track){pending?.abort();requested=undefined}
        if(s.screen!==old.screen || !current || current.track===track)mix()
        else transition=window.setTimeout(()=>{transition=undefined;mix()},track==='taohua'?1400:350)
      }
      if(s.screen==='ending'&&old.screen!=='ending')cue('finish')
      if(s.screen==='game'&&old.screen==='game'&&!s.streaming&&s.state?.pendingEvent&&(old.streaming||!old.state?.pendingEvent))cue('notice')
    })
    // 等待 React 严格模式首轮清理，避免重复创建音频上下文。
    const first=window.setTimeout(()=>{if(active)unlock()},0)
    const start=(e:Event)=>{
      if(e.target instanceof Element&&e.target.closest('[data-audio-settings]'))return
      if(e.type!=='click' && mixer?.ctx.state==='running')return
      unlock()
    }
    const gestures=['pointerdown','pointerup','touchend','click'] as const
    for(const event of gestures)window.addEventListener(event,start,{capture:true,passive:true})
    window.addEventListener('click',interaction,true)
    window.addEventListener('keydown',onKey,true)
    window.addEventListener('pagehide',away)
    window.addEventListener('pageshow',back)
    document.addEventListener('visibilitychange',hide)
    return ()=>{
      active=false
      clearTimeout(first)
      window.clearTimeout(transition)
      transition=undefined
      off()
      for(const event of gestures)window.removeEventListener(event,start,true)
      window.removeEventListener('click',interaction,true)
      window.removeEventListener('keydown',onKey,true)
      window.removeEventListener('pagehide',away)
      window.removeEventListener('pageshow',back)
      document.removeEventListener('visibilitychange',hide)
      pending?.abort()
      requested=undefined
      if(current)retire(current,true)
      current=undefined
      bank=undefined
      loadingBank=undefined
      if(mixer)void mixer.ctx.close().catch(()=>{})
      mixer=undefined
    }
  },[])
}
