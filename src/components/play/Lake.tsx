import {createLake,lakeRect} from './lakeSurface'
import {useSceneMotion,type SceneLayer} from './useSceneMotion'

const {x,y,width,height}=lakeRect
const position={left:x/810*100+'%',top:y/486*100+'%',width:width/810*100+'%',height:height/486*100+'%'}

function prepareWater(canvas:HTMLCanvasElement,props:SceneLayer,scale:1|2){
  const w=canvas.width=width*scale,h=canvas.height=height*scale
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  if(!ctx)return
  const {painting}=props
  // 原画有一像素的长宽差，按比例截取，避免采到透明的末行。
  ctx.drawImage(painting,x*painting.width/810,y*painting.height/486,width*painting.width/810,height*painting.height/486,0,0,w,h)
  const pixels=ctx.getImageData(0,0,w,h)
  ctx.clearRect(0,0,w,h)
  const layer=ctx.createImageData(w,h)
  const render=createLake(pixels.data,props,layer.data,scale)
  return {draw(time:number){
    render(time)
    ctx.putImageData(layer,0,0)
  }}
}

export default function Lake(props:SceneLayer){
  const ref=useSceneMotion(props,prepareWater)
  return <canvas className="lake-motion" style={position} width={width} height={height} ref={ref}/>
}
