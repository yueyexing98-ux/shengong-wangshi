import {passageLamp,sunlight, type Watch} from './courtPalette'
import type { World } from '../../types'

// 水域使用画框坐标。输出分辨率随窗口变化，波长始终与倒影、石阶成比例。
export const lakeRect = { x:36, y:332, width:774, height:154 }
const { x:left, y:top, width:W, height:H }=lakeRect
type Season=World['season']
type Point=[number,number]
const bank:Point[]=[
  [36,340],[84,340],[135,338],[199,338],[245,337],[411,337],[416,350],[484,353],
  [546,353],[575,352],[630,353],[647,355],[748,358],[777,354],[810,354],
]
// 近岸的两根望柱露出栏杆，右下角各季的花叶不能跟着倒影移动。
const railing:Point[]=[
  [36,370],[57,370],[58,391],[151,410],[154,390],[183,390],[186,425],[422,483],[444,488],
]
const leaves:Record<Season,Point[]>={
  春:[[652,488],[667,455],[683,438],[706,438],[719,421],[773,418],[810,429]],
  夏:[[687,488],[692,458],[732,450],[742,434],[788,427],[810,442]],
  秋:[[650,488],[667,457],[681,439],[707,436],[719,418],[774,421],[810,428]],
  冬:[[695,488],[712,445],[729,431],[782,431],[810,443]],
}
function farShore(season:Season,x:number){
  const y=edge(bank,x)
  if(season==='夏' && x>=182 && x<254)
    return Math.max(y,edge([[182,338],[190,350],[207,365],[239,374],[254,337]],x))
  return y+(season==='冬'?2:0)
}
function nearShore(season:Season,x:number){
  if(x<=444)return edge(railing,x)-(season==='冬'?5:1)
  return x<leaves[season][0][0]?488:edge(leaves[season],x)
}
function edge(points:Point[], x:number) {
  let n=1
  while(n<points.length-1 && points[n][0]<x)n++
  const [x0,y0]=points[n-1], [x1,y1]=points[n]
  return y0+(y1-y0)*(x-x0)/(x1-x0)
}
function ramp(x:number) {
  const t=Math.min(1,Math.max(0,x))
  return t*t*(3-2*t)
}

// Wavelength, direction on the lake plane, slope weight. Long swells and
// short wind ripples travel at different phase speeds, without a loop seam.
const spectrum=[
  [114,1.15,.42],[79,2.23,.39],[57,.91,.36],[43,1.86,.31],
  [35,-1.21,.27],[28,2.45,.22],[23,1.31,.18],[18,-2.07,.085],[14,.72,.045],
]
const stride=spectrum.length*2
const gridW=Math.ceil(W/2)+1
const gridH=H+1

// Project onto a plane whose horizon lies above the far bank. Evaluate
// the wave gradients on a half-width grid shared by every fading layer.
function prepareSurface(){
  const basis=new Float32Array(gridW*gridH*stride)
  const speeds=spectrum.map(([length])=>Math.sqrt(630/length))
  const nx=new Float32Array(gridW*gridH), ny=nx.slice()
  const directions=spectrum.map(([,angle])=>[Math.cos(angle),Math.sin(angle)])
  const timeX=new Float32Array(stride), timeY=timeX.slice()
  for(let row=0;row<gridH;row++){
    const perspective=.48+.0034*row
    const z=(row*5.8)/perspective
    // The change in phase across a row is constant. Rotate each successive
    // pair to avoid thousands of trigonometric calls when opening the game.
    for(let i=0;i<spectrum.length;i++){
      const [length,,weight]=spectrum[i], [dx,dy]=directions[i]
      const phase=((left-408)/perspective*dx+z*dy)*Math.PI*2/length+i*11.31
      const step=4*Math.PI*dx/(perspective*length)
      const sinStep=Math.sin(step),cosStep=Math.cos(step)
      let s=weight*Math.sin(phase),c=weight*Math.cos(phase)
      let k=row*gridW*stride+i*2
      for(let col=0;col<gridW;col++,k+=stride){
        basis[k]=s;basis[k+1]=c
        const next=s*cosStep+c*sinStep
        c=c*cosStep-s*sinStep
        s=next
      }
    }
  }
  let last=-1
  function update(t:number){
    if(t===last)return
    last=t
    speeds.forEach((speed,i)=>{
      const a=Math.cos(t*speed), b=-Math.sin(t*speed)
      const [dx,dy]=directions[i]
      timeX[i*2]=a*dx; timeX[i*2+1]=b*dx
      timeY[i*2]=a*dy; timeY[i*2+1]=b*dy
    })
    for(let p=0,k=0;p<nx.length;p++){
      let u=0,v=0
      for(let j=0;j<stride;j++,k++){
        const m=basis[k]
        u+=m*timeX[j]; v+=m*timeY[j]
      }
      nx[p]=u;ny[p]=v
    }
  }
  return {nx,ny,update}
}
let surface:ReturnType<typeof prepareSurface>|undefined

// A drop perturbs the same reflection normals as the wind. Foreshortening
// compresses its circular front into a narrower ellipse near the far bank.
function rain(t:number,nx:Float32Array,ny:Float32Array){
  const rate=32
  for(let id=Math.floor(t*rate);id>(t-1.18)*rate;id--){
    const age=t-id/rate
    const y=((id*73)%H+H)%H
    const seed=id%gridW
    const x=(((seed*139+seed*seed*17)%gridW)+gridW)%gridW
    const scale=.42+.004*y
    const radius=age*30*scale
    const flat=3.8/scale
    const amplitude=ramp(age*13)*ramp((1.18-age)*1.15)*1.55
    const r=Math.ceil(radius/2+2),h=Math.ceil(radius/flat+1)
    for(let j=Math.max(-h,-y);j<=h&&y+j<gridH;j++){
      for(let i=Math.max(-r,-x);i<=r&&x+i<gridW;i++){
        const distance=Math.sqrt(i*i*4+j*j*flat*flat)
        const front=(distance-radius)/scale
        if(front>3||front< -10||distance<.01)continue
        const wave=Math.sin(front*1.08)*Math.exp(-.041*front*front)*amplitude/distance
        const p=(y+j)*gridW+x+i
        nx[p]+=i*2*wave; ny[p]+=j*flat*wave
      }
    }
  }
}

export type LakeLight={season:Season; sky:string; watch:string}
export function createLake(source:Uint8ClampedArray,light:LakeLight,output:Uint8ClampedArray,scale:1|2=1) {
  const {season,sky,watch}=light
  const field=surface??=prepareSurface()
  const wet=sky==='rain'
  const stormX=wet?new Float32Array(field.nx.length):undefined
  const stormY=wet?new Float32Array(field.ny.length):undefined
  const night=watch==='深夜', dusk=watch==='入夜'
  const amplitude=(season==='冬'?.44:1)*(wet?1.14:sky==='snow'?.63:1)
  const sunX=sunlight[watch as Watch].x
  const width=W*scale,height=H*scale,size=width*height
  if(output.length!==size*4 || source.length!==size*4)throw Error('水面与底图尺寸不匹配')
  const strength=new Float32Array(size)
  const skyLight=new Float32Array(size)
  const warmLight=new Float32Array(size)
  const points=new Uint32Array(size)
  let count=0
  output.fill(0)
  for(let x=0;x<width;x++){
    const worldX=left+x/scale
    const far=farShore(season,worldX)
    const near=nearShore(season,worldX)-2
    for(let y=0;y<height;y++){
      const p=y*width+x, k=p*4, row=top+y/scale
      const margin=Math.min(row-far,near-row,Math.min(x,width-1-x,y,height-1-y)/scale)
      if(margin<=0)continue
      const fade=ramp(margin/7)
      const depth=y/height
      output[k+3]=Math.round(fade*255)
      if(!output[k+3])continue
      points[count++]=p
      strength[p]=amplitude*(.3+depth*.94)*fade*scale
      const spread=18+depth*46
      const trail=Math.exp(-(((worldX-sunX)/spread)**2))
      skyLight[p]=sky==='clear'?trail*(night?55:dusk?34:watch==='正午'?18:62):0
      if((night||dusk)&&worldX>597){
        // 纸窗与水面交界的石阶约在 y=355，灯芯在 y=271，倒影向前拉长。
        const band=ramp((row-356)/33)*ramp((441-row)/28)
        const spread=4.7+depth*7
        warmLight[p]=band*(night?64:45)*(
          1.08*Math.exp(-(((worldX-passageLamp.x)/(spread*.89))**2))+
          .9*Math.exp(-(((worldX-733)/spread)**2))+
          Math.exp(-(((worldX-753)/spread)**2))+
          .66*Math.exp(-(((worldX-772)/spread)**2))+
          .32*Math.exp(-(((worldX-794)/spread)**2)))
      }
    }
  }
  return (time:number)=>{
    field.update(time)
    const nx=stormX??field.nx,ny=stormY??field.ny
    if(stormX&&stormY){nx.set(field.nx);ny.set(field.ny);rain(time,nx,ny)}
    for(let i=0;i<count;i++){
      const p=points[i],x=p%width,y=(p-x)/width
      const row=scale===2?y>>1:y
      const col=scale===2?x>>2:x>>1
      const cell=row*gridW+col
      const alpha=scale===2?(x&3)*.25:(x&1)*.5
      let u=nx[cell]+(nx[cell+1]-nx[cell])*alpha
      let v=ny[cell]+(ny[cell+1]-ny[cell])*alpha
      if(scale===2 && y&1){
        const q=cell+gridW
        u=.5*(u+nx[q]+(nx[q+1]-nx[q])*alpha)
        v=.5*(v+ny[q]+(ny[q+1]-ny[q])*alpha)
      }
      const a=strength[p]
      const sx=Math.max(0,Math.min(width-1.001,x+a*(3.25*u+.4*v)))
      const sy=Math.max(0,Math.min(height-1.001,y+a*(1.5*v+.21*u)))
      const ix=Math.floor(sx),iy=Math.floor(sy),f=sx-ix,g=sy-iy
      const k=(iy*width+ix)*4
      const aa=(1-f)*(1-g),ab=f*(1-g),ba=(1-f)*g,bb=f*g
      const glint=Math.min(1,Math.max(0,(v+.25*u-.25)*1.42))
      const spec=glint*glint*glint*amplitude
      const light=skyLight[p]*spec
      const lantern=warmLight[p]*(.12+spec*1.55)
      const slope=(v*5+u*1.8)*amplitude*(night?.52:1)
      for(let c=0;c<3;c++){
        const j=k+c
        const reflected=source[j]*aa+source[j+4]*ab+source[j+4*width]*ba+source[j+4*width+4]*bb
        output[p*4+c]=reflected+slope+light*(c===0&&night?.74:c===2&&!night?.68:1)+lantern*(c===0?1:c===1?.62:.22)
      }
    }
  }
}
