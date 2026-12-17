import {useEffect,useRef,useState} from 'react'
import {previewCue,toggleSound,useSound} from '../sound'

const samples=[['leaf','翻页'],['brush','写字'],['seal','盖章'],['scroll','打开地图']] as const

export function ListenButton(){
  const {prefs,ready,unavailable}=useSound()
  const playing=ready&&!prefs.muted
  const waiting=!prefs.muted&&!ready&&!unavailable
  const label=prefs.muted?'取消静音':playing?'静音':unavailable?'重试':'开启声音'
  return <button aria-label={label} className="listen-btn" type="button" data-audio-settings="" onClick={toggleSound}
    title={playing?'关闭游戏声音':waiting?'轻触页面即可播放声音':'开启游戏声音'}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.42" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {playing
        ? <path d="M2 9h4l6-5v16l-6-5H2zM6 9v6M15.5 8a5.8 5.8 0 0 1 0 8M18.5 5a10 10 0 0 1 0 14"/>
        : waiting ? <path d="M2 9h4l6-5v16l-6-5H2zM6 9v6M15.5 8a5.8 5.8 0 0 1 0 8"/>
        : <path d="M3 3l18 18M9.5 6.1 12 4v4.5M12 12v8l-6-5H2V9h4l.55-.45M6 9v6M15.5 8a5.8 5.8 0 0 1 1.4 5.6M18.5 5a10 10 0 0 1 1.8 11.6"/>}
    </svg>
  </button>
}

export default function SoundPanel(){
  const {prefs,ready,unavailable,adjust}=useSound()
  const canPreview=!prefs.muted&&prefs.effectsEnabled&&prefs.effects>0
  const request=useRef<AbortController|null>(null)
  const [preview,setPreview]=useState({id:'',message:''})
  useEffect(()=>{
    if(!canPreview)setPreview({id:'',message:''})
    return ()=>request.current?.abort()
  },[canPreview])
  async function listen([id,title]:typeof samples[number]){
    request.current?.abort()
    const controller=new AbortController()
    request.current=controller
    const {signal}=controller
    setPreview({id,message:'正在载入'+title+'音效…'})
    const timeout=window.setTimeout(()=>{
      controller.abort()
      setPreview({id:'',message:'试听超时，请检查声音权限后重试。'})
    },8000)
    signal.addEventListener('abort',()=>window.clearTimeout(timeout),{once:true})
    const played=await previewCue(id,signal)
    window.clearTimeout(timeout)
    if(signal.aborted)return
    if(!played){
      setPreview({id:'',message:'音效未能播放，请检查网络和浏览器声音权限后重试。'})
      return
    }
    setPreview({id,message:'正在试听「'+title+'」'})
    const done=window.setTimeout(()=>setPreview({id:'',message:''}),800)
    signal.addEventListener('abort',()=>window.clearTimeout(done),{once:true})
  }
  return <div className="sound-page" data-audio-settings="">
    <label className="story-switch">
      <b>声音总开关</b>
      <input role="switch" type="checkbox" checked={!prefs.muted} onChange={e=>adjust({muted:!e.target.checked})}/>
    </label>
    <p role="status">{prefs.muted?'游戏已静音。重新开启时沿用下方的设置。':
      unavailable?'声音暂时无法播放，请检查浏览器的声音权限或重新载入。':
      !ready&&canPreview?'轻点下方的试听按钮，浏览器就能播放声音。':'总开关同时控制音乐和音效。切到后台时会暂停。'}</p>
    <fieldset>
      <legend>配乐</legend>
      <label className="story-switch">
        <b>背景音乐</b>
        <input role="switch" type="checkbox" checked={prefs.musicEnabled} onChange={e=>adjust({musicEnabled:e.target.checked})}/>
      </label>
      <label className="story-range">音乐音量
        <input type="range" aria-label="音乐音量" min="0" max="100" value={prefs.music} disabled={!prefs.musicEnabled}
          onChange={e=>adjust({music:Number(e.target.value)})}/>
        <span>{prefs.music}%</span>
      </label>
      <label className="story-switch">
        <b>随重要事件切换音乐</b>
        <input role="switch" type="checkbox" checked={prefs.musicEnabled&&prefs.eventMusic} disabled={!prefs.musicEnabled}
          onChange={e=>adjust({eventMusic:e.target.checked})}/>
      </label>
      {!prefs.musicEnabled&&<p>背景音乐和事件配乐已关闭。操作音效可单独开关。</p>}
    </fieldset>
    <fieldset>
      <legend>音效</legend>
      <label className="story-switch">
        <b>操作音效</b>
        <input role="switch" type="checkbox" checked={prefs.effectsEnabled} onChange={e=>adjust({effectsEnabled:e.target.checked})}/>
      </label>
      <label className="story-range">音效音量
        <input type="range" aria-label="音效音量" min="0" max="100" value={prefs.effects} disabled={!prefs.effectsEnabled}
          onChange={e=>adjust({effects:Number(e.target.value)})}/>
        <span>{prefs.effects}%</span>
      </label>
      <div className="sound-samples">
        {samples.map(sample=>
          <button className={'hub-btn'+(preview.id===sample[0]?' is-primary':'')} key={sample[0]} type="button"
            disabled={!canPreview} aria-label={'试听'+sample[1]} onClick={()=>void listen(sample)}>{sample[1]}</button>)}
      </div>
      <div role="status" className="sample-status">
        {!prefs.effectsEnabled?'操作音效已关闭，开启后可试听。':
          prefs.muted?<>总开关已静音。<button type="button" className="text-btn" onClick={()=>adjust({muted:false})}>开启声音</button></>:
          !prefs.effects?'音效音量为 0，请调高后试听。':
          preview.message||'点击上方按钮试听音效。'}
      </div>
    </fieldset>
  </div>
}
