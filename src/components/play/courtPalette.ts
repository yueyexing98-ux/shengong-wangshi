import type {Season} from '../../types'

// 全部坐标沿用 810 × 486 画框，采样与着色始终使用独立季节原画的真实像素。
// 天色从天顶、半空到地平线。水面、风、云影都从这里读取同一束光的方向。
export const sunlight = {
  清晨: {x:366, y:239, r:10, zenith:[100,146,177], mid:[238,194,170], low:[255,218,160]},
  正午: {x:542, y:-77, r:0, zenith:[120,176,207], mid:[172,204,217], low:[227,222,199]},
  午后: {x:465, y:158, r:10.5, zenith:[104,153,186], mid:[222,192,160], low:[252,201,129]},
  入夜: {x:405, y:287, r:0, zenith:[43,66,107], mid:[148,133,159], low:[254,168,114]},
  深夜: {x:401, y:138, r:15, zenith:[11,24,51], mid:[33,63,99], low:[102,135,161]},
}
export type Watch=keyof typeof sunlight
type Point=[number,number]
const skyline:Point[]=[
  [0,233],[36,233],[103,235],[148,236],[198,245],[238,242],[266,248],[300,260],
  [338,267],[373,275],[389,279],[480,283],[565,265],[607,248],[610,234],[610.5,226],[810,220],
]
const eave:Point[]=[
  [565,198],[604,199],[635,193],[639,186],[646,192],[663,185],[682,175],
  [697,158],[710,143],[716,132],[720,123],[730,135],[809,113],[810,113],
]
function boundary(points:Point[],x:number) {
  let k=1
  while(k<points.length-1 && x>points[k][0])k++
  const [x0,y0]=points[k-1],[x1,y1]=points[k]
  return y0+(y1-y0)*clamp((x-x0)/(x1-x0))
}
function clamp(f:number){return Math.min(1,Math.max(0,f))}
function smooth(f:number){const t=clamp(f);return t*t*(3-2*t)}
function mix(x:number,y:number,t:number){return x+(y-x)*t}
function radial(x:number,y:number){const v=1/(1+x*x+y*y);return v*v}
function tint(colors:typeof sunlight[Watch],k:number,y:number){
  const zone=smooth(y/245)
  return mix(mix(colors.zenith[k],colors.mid[k],zone),colors.low[k],smooth((y-142)/147))
}

// 动画使用原画识别出的天空透光度。只与本帧画布一起存活，不把每个时辰缓存成新图。
export const airMasks=new WeakMap<HTMLCanvasElement,Uint8Array>()

// 斜射光按与光源的夹角衰减，色带宽窄取决于云隙。大气阴影不越过近景立柱。
function shafts(watch:Watch){
  const values=new Float32Array(1536)
  const offset=watch==='正午'?.13:watch==='午后'?.29:-.09
  for(let j=0;j<values.length;j++){
    const a=j/384-2+offset
    const gaps=radial((a-.24)*7,0)*.66+radial((a-.36)*32,0)*.26+
      radial((a-.49)*13,0)*.74+radial((a-.715)*9,0)*.33+radial((a+.35)*6,0)*.59+
      radial((a+.06)*23,0)*.25+radial((a+.7)*6,0)*.27
    values[j]=gaps*(.89+.08*Math.sin(a*64)+.03*Math.sin(a*137))
  }
  return values
}

// 入夜在西端廊柱间悬一盏六角绢灯。木边、帽沿和灯穗同光源共用一个坐标。
export const passageLamp={x:635,y:262}
function hangLamp(ctx:CanvasRenderingContext2D,w:number,h:number) {
  ctx.save()
  ctx.scale(w/810,h/486)
  ctx.translate(passageLamp.x,passageLamp.y)
  ctx.strokeStyle='#382721'
  ctx.lineWidth=.72
  ctx.beginPath()
  ctx.moveTo(0,-25);ctx.lineTo(0,-10)
  ctx.stroke()
  const light=ctx.createRadialGradient(0,1,1,0,1,17)
  light.addColorStop(0,'#fff3acaa')
  light.addColorStop(.38,'#ffac4770')
  light.addColorStop(1,'#ff6b1900')
  ctx.fillStyle=light
  ctx.fillRect(-18,-18,36,36)
  ctx.fillStyle='#65391e'
  ctx.fill(new Path2D('M-6.8 -7.1 Q-3.2 -8.1 0 -11.4 Q3 -8 6.8 -7.1 L5 -6.2 H-5 Z M-5 6.2 L0 10 L5 6.2 Z'))
  ctx.fillStyle='#ce8340'
  ctx.fillRect(-.47,9,.94,5.5)
  ctx.fillRect(-6,-7.45,12,.53)
  const silk=ctx.createRadialGradient(.7,1.5,.55,0,0,8.4)
  silk.addColorStop(0,'#ffffdf')
  silk.addColorStop(.54,'#ffdf84')
  silk.addColorStop(1,'#e58331')
  ctx.fillStyle=silk
  ctx.fill(new Path2D('M-5.25 -6.9 H5.25 L4.5 6.2 L2.5 7.3 H-2.5 L-4.5 6.2 Z'))
  ctx.lineWidth=.56
  ctx.strokeStyle='#9b5224c2'
  ctx.stroke(new Path2D('M-3 -6.8 L-2.55 7.2 M3.1 -6.8 L2.55 7.2 M-5.1 5.2 L0 6.2 L5.1 5.2'))
  ctx.restore()
}

function celestialDetail(ctx:CanvasRenderingContext2D,watch:Watch,seed:Season,scaleX:number,scaleY:number){
  if(watch!=='深夜')return
  const {x,y,r}=sunlight[watch]
  ctx.save()
  ctx.scale(scaleX,scaleY)
  let s=seed.charCodeAt(0)
  function rnd(){s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}
  ctx.fillStyle='#fffaed'
  for(let i=0;i<34;i++){
    const px=337+rnd()*445, py=6+rnd()*161
    if(py>102 && px>678 || px<560 && py<139 || Math.hypot(px-x,py-y)<54)continue
    const radius=.31+.62*rnd()**3
    ctx.globalAlpha=.28+.56*rnd()
    ctx.beginPath()
    ctx.arc(px,py,radius,0,Math.PI*2)
    ctx.fill()
  }
  // 月海的暗部以几簇不规则的洇色带出，边沿略留暖色。
  ctx.beginPath()
  ctx.arc(x,y,r-.8,0,Math.PI*2)
  ctx.clip()
  ctx.globalAlpha=.11
  for(const [cx,cy,w] of [[-6,1,7],[-5,-6,6],[8,-7,7],[-3,6,4],[5,-6,4]]){
    for(let i=0;i<7;i++){
      const a=x+cx+(rnd()-.5)*w, b=y+cy+(rnd()-.5)*w, d=w*(.3+rnd()*.68)
      const shade=ctx.createRadialGradient(a,b,0,a,b,d)
      shade.addColorStop(0,'#718b9f')
      shade.addColorStop(1,'#718b9f00')
      ctx.fillStyle=shade
      ctx.fillRect(a-d,b-d,d*2,d*2)
    }
  }
  ctx.restore()
}

// 合成一个时辰的静帧。小图、高清图、减少动态效果模式共享同样的取色与曝光。
export function paintCourt(canvas:HTMLCanvasElement,image:HTMLImageElement,watch:Watch,weather:string,season:Season) {
  const frame=readCourt(image)
  if(!frame)return false
  return showCourt(canvas,shadeCourt(frame,watch,weather,season),watch,weather,season)
}

export function readCourt(image:HTMLImageElement){
  const canvas=document.createElement('canvas')
  const w=canvas.width=image.naturalWidth,h=canvas.height=image.naturalHeight
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  if(!ctx||ctx.isContextLost?.())return
  ctx.drawImage(image,0,0)
  const frame=ctx.getImageData(0,0,w,h)
  canvas.width=0
  return frame
}

export function shadeCourt(frame:ImageData,watch:Watch,weather:string,season:Season) {
  const {width:w,height:h,data:pixels}=frame
  const air=w>1000?new Uint8Array(w*h):null
  const night=watch==='深夜', twilight=watch==='入夜', morning=watch==='清晨', afternoon=watch==='午后'
  const sun=sunlight[watch], beam=shafts(watch)
  const clear=weather==='clear', rain=weather==='rain', winter=season==='冬'
  const hot=afternoon||morning, low=morning||twilight
  const top=new Float32Array(w), slope=new Float32Array(w)
  const sx=810/w,sy=486/h
  for(let i=0;i<w;i++){
    const x=(i+.5)*sx
    top[i]=boundary(skyline,x)
    // 雪瓦与天空都很亮，必须按飞檐折线定边界。
    slope[i]=x>565?boundary(eave,x):320
  }
  const haze=clear?0:rain?.76:weather==='snow'?.65:.53
  const warmth=clear?1:.3
  const near=night?0:twilight?.7:morning?.88:afternoon?1:0
  const visibility=clear?1:rain?.76:.9
  const gold=afternoon?1:morning?.76:.37
  const flash=night?0:twilight?.05:morning?.77:afternoon?.88:.45
  const intensity=night?1:twilight?.84:0
  let k=0
  for(let j=0;j<h;j++){
    const y=(j+.5)*sy, dy=y-sun.y
    const skyR=tint(sun,0,y),skyG=tint(sun,1,y),skyB=tint(sun,2,y)
    const wetSky=(night?21:twilight?66:rain?122:154)+(night?55:twilight?68:55)*smooth(y/284)
    const baseR=mix(skyR,wetSky-13,haze),baseG=mix(skyG,wetSky-1,haze),baseB=mix(skyB,wetSky+8,haze)
    const blue=192+y*.076-(winter?6:0)
    const referenceR=(season==='春'?155:season==='夏'?151:season==='秋'?148:143)
      +(winter?52:58)*Math.pow(clamp(y/260),1.65)
    const sunHeight=smooth(dy/64)*smooth((422-y)/152)
    const ambient=night?.61:twilight?.77:clear?1:.8
    const reflected=smooth((y-333)/17)*smooth((491-y)/62)
    for(let i=0;i<w;i++,k+=4){
      const x=(i+.5)*sx, dx=x-sun.x
      const r=pixels[k],g=pixels[k+1],b=pixels[k+2]
      const value=.26*r+.65*g+.09*b
      const hue=(clear?1:.68)*(night?.65:twilight?.95:1)
      const R=mix(value,r,hue),G=mix(value,g,hue),B=mix(value,b,hue)
      const skyY=top[i]
      // 飞檐下仍能从松树枝间望见天光。
      const underEave=x>=565 && x<616 && y>211+.46*(x-565)
      const roof=underEave?320:slope[i]
      const hill=y-skyY
      let sky=0
      if(y<skyY+6 && y<roof+2 && x>34.5) {
        // 取色兼顾雪、花与半透明的枝叶。天空蓝度向山边渐褪，不用单一色键。
        const horizon=smooth((y-125)/85)
        const paper=smooth((g-blue+42)/20)
        // 低空和远山几乎同色，以原来的山脊明度分开，别让色度压缩块出现在晨曦中。
        const shore=smooth((g-(winter?182:174))/20)
        const key=smooth((b-r+14+(winter?5:24)*horizon)/22)
        sky=mix(paper,shore,horizon*smooth((hill+18)/15))*key*smooth((6-hill)/5)*smooth((roof+1.4-y)/2.4)
        if(x<232 && y<274)sky*=smooth((b-g+34)/16)
        if(y<170 && x<555){
          sky*=smooth((b-r+9)/21)
          if(winter)sky*=smooth((228-r)/26)
        }
        if(x>430&&x<610&&y>186) {
          sky*=smooth((b-(winter?185:160))/29)
          if(winter)sky*=mix(1,smooth((b-r-7)/14),smooth((x-430)/36))
        }
        if(x>565&&y>110&&!underEave)sky*=smooth((b-r+(winter?-11:12))/21)
      }
      if(air)air[k>>2]=Math.round(255*sky)
      const f=radial(dx/(night?68:low?172:134),dy/(night?65:low?86:135))
      const lampSide=smooth((x-35)/108)
      const rim=clamp((value-41)/171)
      // 冷色在阴面，低角度金光只落在向阳的瓦面、树冠、石栏和薄雾上。
      const warm=(near*warmth)*rim
      let red:number,green:number,blueOut:number
      if(night){
        red=R*.134+3+value*.026
        green=G*.21+8+value*.037
        blueOut=B*.275+17+value*.112
      }else if(twilight){
        red=R*.54+5+warm*7
        green=G*.46+7+warm*2
        blueOut=B*.54+22+value*.052
      }else if(morning){
        red=.92*R+2+warm*26
        green=.81*G+3+warm*7
        blueOut=.83*B+12-warm*5
      }else if(afternoon){
        red=1.02*R+warm*29
        green=.88*G+warm*8
        blueOut=.72*B+9-warm*7
      }else {
        red=1.045*R-4
        green=1.035*G-3
        blueOut=1.03*B-2
      }
      if(!clear){
        red=red*visibility+haze*2
        green=green*visibility+haze*7
        blueOut=blueOut*visibility+haze*13
      }
      if(sky>0) {
        // 保留原画纸纹和日光下的薄云。地平线附近降低色度偏差，避免出现镶边。
        const clouds=clamp((r-referenceR-5)*.038)*clamp((g-blue+5)*.14)*smooth((262-y)/71)
        const texture=((g-blue)*.47+(r-referenceR)*.12)*ambient
        const pearl=(night?12:twilight?27:22)*clouds
        let sr=baseR+texture+pearl, sg=baseG+texture+pearl*.85, sb=baseB+texture*.86+pearl*.62
        if(clear){
          const d=dx*dx+dy*dy
          const halo=1/(1+d/(night?784:hot?976:1378))
          sr+=f*(night?34:twilight?44:53)+halo*(night?58:51)
          sg+=f*(night?39:twilight?24:morning?24:32)+halo*(night?55:morning?24:36)
          sb+=f*(night?41:twilight?4:13)+halo*(night?51:19)
          if(sun.r&&d<(sun.r+4)**2) {
            const radius=Math.sqrt(d)
            const body=smooth((sun.r+.84-radius)/1.47)
            const face=radius/sun.r
            sr=mix(sr,255-face*2,body)
            sg=mix(sg,night?255-8*face:255-face*6,body)
            sb=mix(sb,night?244-12*face:249-24*face,body)
          }
        }
        red=mix(red,sr,sky)
        green=mix(green,sg,sky)
        blueOut=mix(blueOut,sb,sky)
      }
      if(clear){
        const depth=clamp((hill+83)/97)*lampSide
        const edgeGlow=f*rim*depth*(1-sky)
        const index=Math.floor(768+384*dx/(dy+1))
        const ray=dy>0?(beam[index]||0)*sunHeight*flash*lampSide*(.33+.65*rim):0
        const glow=depth*edgeGlow*(night?28:twilight?70:low?64:31)
        red+=glow*(night?.47:1)+ray*(hot?49:42)
        green+=glow*(night?.86:.76)+ray*(hot?36:39)
        blueOut+=glow*(night?1:.55)+ray*(hot?16:26)
        if(reflected && x>75 && x<660 && y<378+x*.236 && (x>188||y<380)){
          // 从水面本身的明暗读出碎光，避免把圆形色斑铺在湖上。
          const spec=reflected*radial(dx/(31+(y-331)*.31),0)*(.16+clamp((value-125)/40)*.78)
          const v=spec*(night?40:twilight?31:hot?53:17)
          red+=v*(night?.75:1)
          green+=v*(night?.9:.88)
          blueOut+=v*(night?1:1-gold*.48)
        }
      }
      if(intensity){
        if(x<206 && y<332){
          const lx=x-78.2,ly=y-169
          const lamp=radial(lx/44,ly/53)
          const curve=25-10*smooth((Math.abs(ly)-22)/16)
          const gauze=smooth((r-b-14)/27)*smooth((y-132)/4)*smooth((205-y)/5)*smooth((curve-Math.abs(lx))/2)
          const silk=clamp((value-42)/138)
          const flame=radial(lx/19,(ly-7)/29)
          const trans=flame*silk
          const spill=lamp*(1-.48*gauze)
          red+=intensity*(spill*99+gauze*(112*silk+123*trans+39))
          green+=intensity*(spill*46+gauze*(55*silk+108*trans))
          blueOut+=intensity*(spill*12+gauze*(8*silk+60*trans))
        }else if(x>530&&y>139) {
          const light=radial((x-746)/82,(y-278)/52)
          const wall=radial((x-680)/17,(y-282)/33)
          const steps=radial((x-724)/61,(y-319)/14)*rim
          const lantern=radial((x-passageLamp.x)/26,(y-passageLamp.y)/34)
          const balustrade=radial((x-passageLamp.x)/35,(y-307)/16)
          const halo=light*(.64+rim*.73)+wall*.63+steps*.81+lantern*(1+rim*.6)+balustrade*rim*.9
          let paper=0
          if(x>718 && x<798 && y>241 && y<292){
            // 真实窗棂透光不均，侧扇有遮挡，亮度随烛芯的位置衰减。
            const level=y+.039*(x-723)
            const pane=smooth((level-245)/2.6)*smooth((291-level)/2.7)
            const panel=x<783?smooth((x-723)/3)*smooth((782-x)/2):smooth((x-791)/2)*smooth((798-x)/2)*.6
            paper=pane*panel*smooth((g-65)/106)*(.68+.38*radial((x-743)/23,(y-273)/20))
          }
          const candle=paper*intensity
          red+=intensity*halo*62+candle*208
          green+=intensity*halo*27+candle*147
          blueOut+=intensity*halo*4+candle*43
          if(y>355 && x>592){
            const mirrored=radial((x-750)/43,(y-391)/66)
            const reflection=intensity*mirrored*smooth((y-355)/20)*smooth((427-y)/25)
              *clamp(.33+(r-b+g-149)/42)
              +intensity*radial((x-passageLamp.x)/15,(y-400)/47)*clamp((g-82)/60)
            red+=reflection*60
            green+=reflection*32
            blueOut+=reflection*5
          }
        }
      }
      pixels[k]=red; pixels[k+1]=green; pixels[k+2]=blueOut
    }
  }
  return {frame,air}
}

export function showCourt(canvas:HTMLCanvasElement,{frame,air}:ReturnType<typeof shadeCourt>,watch:Watch,weather:string,season:Season){
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  if(!ctx || ctx.isContextLost?.())return false
  canvas.width=frame.width
  canvas.height=frame.height
  ctx.putImageData(frame,0,0)
  if((watch==='入夜'||watch==='深夜')&&typeof Path2D!=='undefined')hangLamp(ctx,frame.width,frame.height)
  if(weather==='clear')celestialDetail(ctx,watch,season,frame.width/810,frame.height/486)
  if(air)airMasks.set(canvas,air)
  return true
}
