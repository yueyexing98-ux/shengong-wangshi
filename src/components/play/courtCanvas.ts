import {airMasks,passageLamp} from './courtPalette'
import type {SceneLayer} from './useSceneMotion'

// 个别内置浏览器关闭了硬件加速，只用 2D 画布更新有风的局部，其余地方直接透出高清静帧。
function sheet(w:number,h:number){
  const c=document.createElement('canvas')
  c.width=w;c.height=h
  return c.getContext('2d')!
}

function clouds(watch:string,sky:string,field:Uint8Array){
  const width=512,height=128
  const layer=sheet(width,height), texture=layer.createImageData(width,height)
  function noise(x:number,y:number,n:number){
    const X=Math.floor(x),Y=Math.floor(y),u=x-X,v=y-Y
    const tx=u*u*(3-2*u),ty=v*v*(3-2*v)
    const a=X&(n-1),b=(X+1)&(n-1)
    const top=(Y&255)*256,base=((Y+1)&255)*256
    return ((1-ty)*((1-tx)*field[top+a]+tx*field[top+b])+ty*((1-tx)*field[base+a]+tx*field[base+b]))/255
  }
  const dark=watch==='深夜',warm=watch==='入夜'||watch==='午后'
  const shade=sky==='rain'?[50,63,81]:dark?[161,184,206]:warm?[255,200,161]:[255,247,228]
  for(let j=0,k=0;j<height;j++)for(let i=0;i<width;i++,k+=4){
    const x=i/width*8,y=j/19+.52*Math.sin(x*.785)
    const amount=(.46*noise(x,y,8)+.3*noise(x*2,y*2,16)+.17*noise(x*4,y*4,32)+.07*noise(x*8,y*8,64))-.475
    texture.data[k]=shade[0]
    texture.data[k+1]=shade[1]
    texture.data[k+2]=shade[2]
    texture.data[k+3]=Math.max(0,amount)*(dark?104:222)*Math.min(1,(height-j)/28)
  }
  layer.putImageData(texture,0,0)
  return layer.canvas
}

export function lightWind(canvas:HTMLCanvasElement,props:SceneLayer,scale:1|2,field:Uint8Array){
  const {painting,season,sky,watch}=props
  const mask=airMasks.get(painting)
  if(!mask)return
  const w=canvas.width=810*scale,h=canvas.height=486*scale
  const ctx=canvas.getContext('2d')
  if(!ctx)return
  const mw=painting.width,mh=painting.height
  const opacity=sheet(810,276)
  const alpha=opacity.createImageData(810,276)
  for(let j=0,k=3;j<276;j++)for(let i=0;i<810;i++,k+=4){
    alpha.data[k]=mask[Math.floor(j*mh/486)*mw+Math.floor(i*mw/810)]
  }
  opacity.putImageData(alpha,0,0)
  const cloud=clouds(watch,sky,field)
  const waterVapour=sheet(810,276)
  ctx.scale(scale,scale)
  const source=(x:number,y:number,dx:number,dy:number,sw:number,sh:number)=>{
    ctx.drawImage(painting,(x-dx)*mw/810,(y-dy)*mh/486,sw*mw/810,sh*mh/486,x,y,sw,sh)
  }
  const flame=(x:number,y:number,t:number,r:number)=>{
    const light=ctx.createRadialGradient(x,y,0,x,y,r)
    light.addColorStop(0,'rgba(255,221,131,'+(.08+.04*Math.sin(t*2.71)+.026*Math.sin(t*4.32))+')')
    light.addColorStop(1,'rgba(255,177,91,0)')
    ctx.fillStyle=light
    ctx.fillRect(x-r,y-r,r*2,r*2)
  }
  let last=-1
  return {draw(time:number){
    if(time-last<.072)return
    last=time
    ctx.clearRect(0,0,w,h)
    const gust=Math.sin(time*1.39)+.33*Math.sin(time*2.18)
    const spring=season==='冬'?.48:1
    // 沿各段枝条逐渐加大挠度。靠近檐角和树根的端点始终固定。
    for(let x=262;x<571;x+=3){
      const extent=Math.min(1,(x-262)/224,(571-x)/22)
      const sway=(gust+.19*Math.sin(x*.045+time*2.5))*extent*extent*spring
      source(x,2,0,sway*1.55,3,x<434?113:141)
    }
    if(season==='夏'){
      for(let y=102;y<282;y+=2){
        const t=(y-102)/180
        const sway=Math.sin(t*Math.PI)*(.76*Math.sin(1.28*time-t*3)+.36*Math.sin(2.1*time-t*4.1))
        source(108,y,4.1*sway,0,131,2)
      }
    }
    for(let y=222;y<277;y+=2){
      const t=(y-222)/55
      source(65,y,2.2*t*t*gust,0,26,2)
    }
    waterVapour.globalCompositeOperation='source-over'
    waterVapour.clearRect(0,0,810,276)
    const u=(time*(sky==='rain'?6:3.53))%1024
    for(const dx of [u-1024,u])waterVapour.drawImage(cloud,dx,8*Math.sin(.15*time),1024,264)
    waterVapour.globalCompositeOperation='destination-in'
    waterVapour.drawImage(opacity.canvas,0,0)
    ctx.drawImage(waterVapour.canvas,0,0)
    if(watch==='入夜'||watch==='深夜'){
      flame(78,173,time,36)
      flame(passageLamp.x,passageLamp.y,time+.78,13)
      flame(750,271,time+.18,37)
    }
  }}
}
