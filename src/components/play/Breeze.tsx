import {useEffect} from 'react'
import {airMasks,sunlight,type Watch} from './courtPalette'
import {twigVertex,airFragment} from './courtWind'
import {lightWind} from './courtCanvas'
import {useSceneMotion,type SceneLayer} from './useSceneMotion'

function windSeeds(){
  const cells=new Uint8Array(256*256)
  let state=57912
  for(let i=0;i<cells.length;i++){
    state=(Math.imul(state,1664525)+1013904223)>>>0
    cells[i]=state>>>24
  }
  return cells
}

function branches(){
  const points=new Uint16Array(162*98*6)
  for(let y=0,k=0;y<98;y++)for(let x=0;x<162;x++){
    const a=y*163+x
    points[k++]=a;points[k++]=a+1;points[k++]=a+163
    points[k++]=a+1;points[k++]=a+163;points[k++]=a+164
  }
  return points
}
let seeds:Uint8Array|undefined
let indices:Uint16Array|undefined
const views=new WeakMap<HTMLCanvasElement,WebGL2RenderingContext>()

function air(canvas:HTMLCanvasElement,props:SceneLayer,scale:1|2){
  const {painting,watch,season,sky}=props
  const mask=airMasks.get(painting)
  const ctx=painting.getContext('2d')
  if(!mask || !ctx)return
  canvas.width=scale===2?painting.width:810
  canvas.height=scale===2?painting.height:486
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:'low-power'})
  if(!gl)return lightWind(canvas,props,scale,seeds??=windSeeds())
  if(gl.isContextLost())return
  views.set(canvas,gl)
  const program=gl.createProgram()
  const mesh=gl.createBuffer()
  const art=gl.createTexture()
  const field=gl.createTexture()
  function dispose(){
    gl!.deleteTexture(art)
    gl!.deleteTexture(field)
    gl!.deleteBuffer(mesh)
    gl!.deleteProgram(program)
  }
  for(const [type,source] of [[gl.VERTEX_SHADER,twigVertex],[gl.FRAGMENT_SHADER,airFragment]] as const){
    const shader=gl.createShader(type)
    if(!shader){dispose();return}
    gl.shaderSource(shader,source)
    gl.compileShader(shader)
    gl.attachShader(program,shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)){
    if(!gl.isContextLost())console.warn('宫景动效未启用',gl.getProgramInfoLog(program))
    dispose()
    return
  }
  gl.useProgram(program)
  gl.viewport(0,0,canvas.width,canvas.height)
  const elements=indices??=branches()
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,mesh)
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,elements,gl.STATIC_DRAW)
  // RGB 取静态画布，空出的透明度字节存天空透光率。网络上始终只加载本季一张图。
  const {width:w,height:h}=painting
  const {data}=ctx.getImageData(0,0,w,h)
  for(let i=0;i<mask.length;i++)data[4*i+3]=mask[i]
  gl.activeTexture(gl.TEXTURE0)
  gl.bindTexture(gl.TEXTURE_2D,art)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,data)
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.activeTexture(gl.TEXTURE1)
  gl.bindTexture(gl.TEXTURE_2D,field)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,256,256,0,gl.RED,gl.UNSIGNED_BYTE,seeds??=windSeeds())

  const sun=sunlight[watch as Watch]
  const clock=gl.getUniformLocation(program,'clock')
  gl.uniform3f(gl.getUniformLocation(program,'sun'),sun.x,sun.y,sun.r)
  gl.uniform1i(gl.getUniformLocation(program,'art'),0)
  gl.uniform1i(gl.getUniformLocation(program,'noiseField'),1)
  gl.uniform1i(gl.getUniformLocation(program,'plant'),'春夏秋冬'.indexOf(season))
  gl.uniform1i(gl.getUniformLocation(program,'hour'),Object.keys(sunlight).indexOf(watch))
  gl.uniform1i(gl.getUniformLocation(program,'weather'),['clear','cloud','rain','snow'].indexOf(sky))
  return {dispose,draw(time:number){
    gl.uniform1f(clock,time)
    gl.drawElements(gl.TRIANGLES,elements.length,gl.UNSIGNED_SHORT,0)
  }}
}

export default function Breeze(props:SceneLayer){
  const ref=useSceneMotion(props,air)
  useEffect(()=>{
    const canvas=ref.current!
    return ()=>{
      // 浏览器不会随 DOM 卸载立即回收 GPU 上下文。渐变结束后主动释放，保留重排及缩放中的画布。
      if(!canvas.isConnected){
        const gl=views.get(canvas)
        if(gl&&!gl.isContextLost())gl.getExtension('WEBGL_lose_context')?.loseContext()
        views.delete(canvas)
      }
    }
  },[ref])
  return <canvas className="court-breeze" ref={ref} hidden/>
}
