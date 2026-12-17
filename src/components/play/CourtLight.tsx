import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type {CSSProperties} from 'react'
import Lake from './Lake'
import Breeze from './Breeze'
import {loadCourt, paintings} from './courtImages'
import {paintCourt} from './courtPalette'
import {paintFullCourt} from './courtPainter'
import type { World } from '../../types'

const watches = ['清晨', '正午', '午后', '入夜', '深夜'] as const
type Watch = typeof watches[number]

/** 只读取存档日期。时段和天气均沿用引擎结算，不使用现实时间。 */
export function courtLight({ slot, season, weather }: Pick<World, 'slot' | 'season' | 'weather'>) {
  const watch = watches[slot] ?? watches[0]
  const sky = /雨/.test(weather) ? 'rain' : weather === '雪' ? 'snow' : weather === '阴' ? 'cloud' : 'clear'
  const night = watch === '入夜' || watch === '深夜'
  const effect = sky === 'rain' || sky === 'snow' ? sky
    : season === '春' ? 'petal'
    : season === '夏' ? night ? 'firefly' : 'light'
    : season === '秋' ? 'maple' : 'frost'
  return { watch, sky, effect }
}

const marks = {
  清晨: <>
    <path d="M11 27a13 13 0 0 1 26 0" fill="currentColor" fillOpacity=".24"/>
    <path d="M24 5v4M8 11l3 3m26 0 3-3M3 27h17m5 0h20M9 32h25m-18 5h23m-18 5h8"/>
  </>,
  正午: <>
    <circle cx="24" cy="24" r="10.5" fill="currentColor" fillOpacity=".22"/>
    <path d="M24 3v6m0 30v6M3 24h6m30 0h6M9 9l4.4 4.4m21.2 21.2L39 39M9 39l4.4-4.4m21.2-21.2L39 9"/>
    <circle cx="24" cy="24" r="16.4" strokeDasharray="1 11.88" transform="rotate(22 24 24)"/>
  </>,
  午后: <>
    <circle cx="29" cy="18" r="11" fill="currentColor" fillOpacity=".24"/>
    <path d="M3 34q9-2 18-11l7 6q6-3 10-3l7 5M8 39h19m6 0h7M3 11q5-1 8 4 1-4 5-5M12 35l10-6m9 5 6-3"/>
  </>,
  入夜: <>
    <path d="M24 2v5m-7 0h14v3H17zm0 24h14v3H17zm7 3v5m-3 5 1-6h4l1 6"/>
    <path d="M17 10C4 11 4 30 17 31h14c13-1 13-20 0-21Z" fill="currentColor" fillOpacity=".24"/>
    <path d="M21 10c-7 4-7 17 0 21m6-21c7 4 7 17 0 21M24 10v21" strokeWidth="1.1"/>
  </>,
  深夜: <>
    <path d="M33 7A17 17 0 1 0 42 32 19 19 0 1 1 33 7Z" fill="currentColor" fillOpacity=".3"/>
    <path d="m34 11 1.7 5.3L41 18l-5.3 1.7L34 25l-1.7-5.3L27 18l5.3-1.7Z" strokeWidth="1.35"/>
    <path d="M22 22v6m-3-3h6M42 6v4m-2-2h4"/>
  </>,
}

type Light = ReturnType<typeof courtLight> & { season: World['season'] }
type Frame = Light & { id: number; entered:number }
const fadeMs = 1600

/** 底图、正在渐显的前一景与新景最多三层，避免连点时累积高清画布。 */
export function useCourtFrames(world?: World) {
  const { watch, sky, effect } = courtLight(world ?? { slot: 0, weather: '晴', season: '春' })
  const season = world?.season ?? '春'
  const [frames, setFrames] = useState<Frame[]>(() => [{ id: 0, entered:0, watch, season, sky, effect }])
  useLayoutEffect(() => {
    const entered=performance.now()
    setFrames(previous => {
      const last = previous[previous.length - 1]
      if (last.watch === watch && last.sky === sky && last.season === season) return previous
      const next = { id: last.id + 1, entered, watch, season, sky, effect }
      if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)return [next]
      if(previous.length<3)return [...previous,next]
      // 旧景过半才把它当作不透明底图，否则保留下面那一幅。
      const base=entered-previous[1].entered>fadeMs/2?previous[1]:previous[0]
      return [base,last,next]
    })
  }, [watch, season, sky, effect])
  useEffect(() => {
    if (frames.length < 2) return
    const timer = window.setTimeout(() => {
      setFrames(current => current === frames ? [frames[frames.length - 1]] : current)
    }, fadeMs + 100)
    return () => window.clearTimeout(timer)
  }, [frames])
  return frames
}

export function WatchMark({ frames }: { frames: Frame[] }) {
  return (
    <svg className="watch-mark" viewBox="0 0 48 48" preserveAspectRatio="xMidYMid meet" fill="none"
      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {frames.map(({ id, watch }) => (
        <g key={id} className="court-frame">
          <g data-mark={watch}>{marks[watch]}</g>
        </g>
      ))}
    </svg>
  )
}

function usePainting({season,watch,sky}:Frame) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [source,setSource] = useState<HTMLCanvasElement | HTMLImageElement>()
  useEffect(() => {
    const canvas = ref.current!
    let version=0
    async function draw() {
      const job=++version
      const stale=()=>version!==job
      const image = await loadCourt(season)
      if (stale() || !image) return
      try {
        const ok=await paintFullCourt(canvas,image,watch,sky,season,stale)
        if(!stale())setSource(ok?canvas:image)
      } catch {
        if(!stale())setSource(image)
      }
      if(!stale())window.removeEventListener('online',draw)
    }
    // 浏览器回收画布时立即退回底图，恢复后重新绘制。
    function lost() { ++version;setSource(undefined) }
    canvas.addEventListener('contextlost',lost)
    canvas.addEventListener('contextrestored',draw)
    window.addEventListener('online',draw)
    void draw()
    return () => {
      ++version
      canvas.removeEventListener('contextlost',lost)
      canvas.removeEventListener('contextrestored',draw)
      window.removeEventListener('online',draw)
    }
  }, [season,watch,sky])
  function preview(img:HTMLImageElement) {
    // 迟到的小图不能盖住已经完成的高清图。小图和高清图用相同的时辰和天气配色。
    const canvas=ref.current
    if (!canvas || canvas.width>180 || img.naturalWidth!==180) return
    try {
      paintCourt(canvas,img,watch,sky,season)
    } catch {
      canvas.width=0
    }
  }
  return {ref,source,preview}
}

function PalaceArt({ frame,active }: { frame:Frame; active:boolean }) {
  const { watch, season, sky } = frame
  const {ref:canvas,source,preview} = usePainting(frame)
  const ready = source instanceof HTMLCanvasElement
  const base = source instanceof HTMLImageElement ? source.src : paintings[season].preview
  return (
    <span className="palace-painting" data-season={season} data-quality={ready?'full':source?'static':'preview'}>
      <img className="palace-base" src={base} alt="" draggable={false} onLoad={event=>preview(event.currentTarget)}/>
      <canvas className="palace-light" ref={canvas} width="180" height="108" hidden={source instanceof HTMLImageElement}/>
      {ready && <Breeze active={active} painting={source} season={season} watch={watch} sky={sky}/>}
      {ready && <Lake active={active} painting={source} season={season} watch={watch} sky={sky}/>}
      {ready && watch!=='深夜' && sky!=='rain' && sky!=='snow' && <Birds/>}
    </span>
  )
}

function Birds(){
  return <svg viewBox="0 0 810 486" preserveAspectRatio="none">
    <g className="wild-geese" fill="#3e3736">
      {[[0,0,.77],[-27,-7,.55],[-46,5,.64]].map(([x,y,s],i)=>
        <g key={i} transform={'translate('+x+' '+y+') scale('+s+')'}>
          <path className="bird-wing" style={{animationDelay:-.32*i+'s',animationDuration:(1.32-.15*i)+'s'}}
            d="M-12-5Q-6-6 0-1Q4-8 12-7Q6-4 1 1L-1 1Q-5-4-12-5Z"/>
          <path d="M-4 0Q0-1 5 0L2 1L-2 1.5Z"/>
        </g>)}
    </g>
  </svg>
}

// 粒子只用自己的固定种子，换景、重读与重绘不会消耗游戏的随机数。
const Flecks=memo(function Flecks({effect}:{effect:string}){
  const wet=effect==='rain', snow=effect==='snow', glow=effect==='firefly'||effect==='frost'
  const count=wet?49:snow?28:effect==='light'?1:effect==='frost'?3:effect==='firefly'?6:5
  let state=721930+effect.charCodeAt(0)
  function rand(){state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
  return <span className="court-frame window-air" data-effect={effect}>
    {Array.from({length:count},(_,i)=>{
      const size=.55+.64*rand()
      const x=wet?9+rand()*106:snow?2+rand()*94:glow?17+rand()*61:13+rand()*47
      const time=wet?1.4-size*.63:glow?4.3+rand()*5:snow?12-size*5:13+rand()*7
      const style:CSSProperties={
        left:x.toFixed(2)+'%', animationDelay:(-time*rand()).toFixed(2)+'s',animationDuration:time.toFixed(2)+'s',
        '--size':size.toFixed(2),'--drift':(rand()*13-2).toFixed(2)+'cqw',
        '--float':(4+rand()*13).toFixed(2)+'cqh','--turn':(rand()*150-75).toFixed(1)+'deg',
      } as CSSProperties
      return <i key={i} style={style}/>
    })}
  </span>
})

/** 电脑与手机共用一扇窗。未变化的粒子层持续播放，正文更新不会重置动画。 */
export const PalaceWindow = memo(function PalaceWindow({ frames }: { frames: Frame[] }) {
  // 稳定的 effect 键让同季粒子在旧景回收后继续原来的轨迹。
  const air = [...new Set(frames.map(frame => frame.effect).reverse())].reverse()
  return (
    <span className="palace-window" aria-hidden="true">
      <span className="court-images">
        {frames.map(frame => (
          <span key={frame.id} className="court-frame" data-sky={frame.sky} data-phase={frame.watch}>
            <PalaceArt frame={frame} active={frame===frames[frames.length-1]} />
          </span>
        ))}
      </span>
      <span className="court-air">
        {air.map(effect => <Flecks key={effect} effect={effect}/>)}
      </span>
    </span>
  )
})

export const courtFadeDuration = fadeMs + 'ms'
