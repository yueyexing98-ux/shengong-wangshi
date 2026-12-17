import {useEffect,useRef} from 'react'
import type {LakeLight} from './lakeSurface'

export type SceneLayer=LakeLight & {painting:HTMLCanvasElement; active:boolean}
type Animation={draw:(seconds:number)=>void; dispose?:()=>void}
type Setup=(canvas:HTMLCanvasElement,props:SceneLayer,scale:1|2)=>Animation|undefined

// 一个观察器只管一层。换景时留住上一帧的像素，只有最后一幅继续计算。
// 页面不可见、画框在屏幕外或系统要求减少动态时停止提交帧。
export function useSceneMotion(props:SceneLayer,setup:Setup){
  const ref=useRef<HTMLCanvasElement>(null)
  const {painting,season,sky,watch,active}=props
  useEffect(()=>{
    const canvas=ref.current!
    const parent=canvas.parentElement!
    const motion=matchMedia('(prefers-reduced-motion: reduce)')
    let visible=typeof IntersectionObserver==='undefined'
    let disposed=false,raf=0,last=0
    const interval=1000/24
    let effect:Animation|undefined
    let scale:1|2|undefined
    function animate(now:number){
      if(disposed)return
      if(now-last>=interval){
        last=now-(now-last)%interval
        effect?.draw(now*.001)
      }
      raf=requestAnimationFrame(animate)
    }
    function release(){
      effect?.dispose?.()
      effect=undefined
    }
    function sync(){
      cancelAnimationFrame(raf)
      if(disposed)return
      if(motion.matches){canvas.hidden=true;return}
      if(!visible||document.hidden||!active)return
      const next=parent.clientWidth*window.devicePixelRatio>875?2:1
      if(!effect||next!==scale){
        try{
          canvas.hidden=true
          release()
          effect=setup(canvas,{painting,season,sky,watch,active},next)
          scale=next
          last=performance.now()
          effect?.draw(last*.001)
        }catch{
          release()
        }
      }else if(canvas.hidden){
        effect.draw(performance.now()*.001)
      }
      canvas.hidden=!effect
      if(effect)raf=requestAnimationFrame(animate)
    }
    function lost(event:Event){
      event.preventDefault()
      cancelAnimationFrame(raf)
      canvas.hidden=true
      release()
    }
    const observer=typeof IntersectionObserver!=='undefined'?new IntersectionObserver(entries=>{
      visible=entries[0].isIntersecting
      sync()
    }):null
    const resize=typeof ResizeObserver!=='undefined'?new ResizeObserver(sync):null
    observer?.observe(parent)
    resize?.observe(parent)
    motion.addEventListener('change',sync)
    document.addEventListener('visibilitychange',sync)
    canvas.addEventListener('webglcontextlost',lost)
    canvas.addEventListener('webglcontextrestored',sync)
    sync()
    return ()=>{
      disposed=true
      observer?.disconnect()
      resize?.disconnect()
      motion.removeEventListener('change',sync)
      document.removeEventListener('visibilitychange',sync)
      canvas.removeEventListener('webglcontextlost',lost)
      canvas.removeEventListener('webglcontextrestored',sync)
      cancelAnimationFrame(raf)
      release()
    }
  },[painting,season,sky,watch,active,setup])
  return ref
}
