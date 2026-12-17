import {paintCourt,readCourt,showCourt,type Watch,type shadeCourt} from './courtPalette'
import type {Season} from '../../types'

type LightMap=ReturnType<typeof shadeCourt>
let painter:Worker|undefined
let enabled=typeof Worker!=='undefined'
let sequence=0
const pending=new Map<number,(result?:LightMap)=>void>()

function stop(){
  enabled=false
  painter?.terminate()
  painter=undefined
  for(const finish of pending.values())finish()
  pending.clear()
}
function paintInBackground(image:HTMLImageElement,watch:Watch,weather:string,season:Season) {
  if(!enabled)return
  try{
    if(!painter){
      painter=new Worker(new URL('./courtPainter.worker.ts',import.meta.url),{type:'module'})
      painter.onmessage=({data})=>pending.get(data.id)?.(data.result)
      painter.onmessageerror=stop
      painter.onerror=e=>{e.preventDefault();stop()}
    }
    const frame=readCourt(image)
    if(!frame)return
    const id=++sequence
    const promise=new Promise<LightMap|undefined>(resolve=>{
      const timer=window.setTimeout(stop,4000)
      pending.set(id,result=>{
        window.clearTimeout(timer)
        pending.delete(id)
        resolve(result)
      })
    })
    painter.postMessage({id,frame,watch,weather,season},[frame.data.buffer])
    return promise
  }catch{
    stop()
  }
}

// 旧版内嵌浏览器或内容安全策略不允许 Worker 时，复用相同的调色算法。
export async function paintFullCourt(canvas:HTMLCanvasElement,image:HTMLImageElement,watch:Watch,weather:string,season:Season,stale:()=>boolean){
  const layer=await paintInBackground(image,watch,weather,season)
  if(stale())return false
  return layer?showCourt(canvas,layer,watch,weather,season):paintCourt(canvas,image,watch,weather,season)
}
