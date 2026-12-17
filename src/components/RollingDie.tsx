import {useLayoutEffect, useRef} from 'react'

// 正二十面体。面心朝向镜头时把一个顶点摆正，背面点数和正面相加为 21。
type Point=[number,number,number]
const dot=(a:Point,b:Point)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const diff=(a:Point,b:Point):Point=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const unit=(p:Point):Point=>{const len=Math.hypot(...p);return [p[0]/len,p[1]/len,p[2]/len]}
const phi=(1+Math.sqrt(5))/2
const points:Point[]=[]
for(const a of [-1,1])for(const b of [-phi,phi])points.push([0,a,b],[a,b,0],[b,0,a])
const triangles:Point[][]=[]
for(const [i,a] of points.entries())for(const [j,b] of points.entries()){
  if(j<=i||Math.abs(Math.hypot(...diff(a,b))-2)>.001)continue
  for(const c of points.slice(j+1)){
    if(Math.abs(Math.hypot(...diff(b,c))-2)<.001&&Math.abs(Math.hypot(...diff(a,c))-2)<.001)triangles.push([a,b,c])
  }
}
const normals=triangles.map(([a,b,c])=>unit([a[0]+b[0]+c[0],a[1]+b[1]+c[1],a[2]+b[2]+c[2]]))
const values:number[]=[]
for(const [i,n] of normals.entries()){
  if(values[i])continue
  const num=[20,2,8,14,4,10,15,18,5,12][values.filter(Boolean).length/2]
  values[i]=num
  values[normals.findIndex(other=>dot(other,n)<-.999)]=21-num
}

export const rollMs=1080

/** 仅展示引擎已写入日志的骰面，动画不消耗游戏的随机序列。 */
export function RollingDie({value,second=false}:{value:number;second?:boolean}){
  const ref=useRef<HTMLCanvasElement>(null)
  useLayoutEffect(()=>{
    const canvas=ref.current!
    const ctx=canvas.getContext('2d')
    const face=values.indexOf(value)
    if(!ctx||face<0)return
    const [a,b,c]=triangles[face],front=normals[face],right=unit(diff(c,b))
    const up=unit([2*a[0]-b[0]-c[0],2*a[1]-b[1]-c[1],2*a[2]-b[2]-c[2]])
    const start=performance.now()
    const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf=0
    function draw(now:number){
      if(!ctx)return
      const t=reduce?1:Math.min(1,Math.max(0,(now-start)/rollMs))
      const turn=(1-t)**2
      const pitch=turn*10.7,yaw=turn*(second?-7.5:8.5),tilt=turn*4.3
      const cp=Math.cos(pitch),sp=Math.sin(pitch),cy=Math.cos(yaw),sy=Math.sin(yaw)
      const ct=Math.cos(tilt),st=Math.sin(tilt)
      function project(v:Point):Point{
        const x=dot(v,right),y=-dot(v,up),z=dot(v,front)
        const h=y*cp-z*sp, depth=y*sp+z*cp,u=x*cy+depth*sy
        return [u*ct-h*st,h*ct+u*st,depth*cy-x*sy]
      }
      const bounce=t<.5?Math.sin(t*2*Math.PI):t<.82?.34*Math.sin((t-.5)/.32*Math.PI):.09*Math.sin((t-.82)/.18*Math.PI)
      ctx.setTransform(2,0,0,2,0,0)
      ctx.clearRect(0,0,180,180)
      ctx.save()
      ctx.translate(90+(second?-1:1)*turn*20,96-18*bounce)
      const lit=normals.map(project)
      const faces=triangles.map((_,i)=>i).filter(i=>lit[i][2]>.155).sort((a,b)=>lit[a][2]-lit[b][2])
      for(const i of faces){
        const [nx,ny,nz]=lit[i]
        const [A,B,C]=triangles[i].map(v=>{
          const [x,y,z]=project(unit(v)),s=76/(1-z/5)
          return [x*s,y*s]
        })
        const light=.46*nz-.32*nx-.5*ny
        const shade=ctx.createLinearGradient(0,-75,0,75)
        shade.addColorStop(0,'hsl(13 56% '+(31+17*light)+'%)')
        shade.addColorStop(1,'hsl(352 57% '+(17+15*light)+'%)')
        ctx.beginPath()
        ctx.moveTo(...A as [number,number])
        ctx.lineTo(...B as [number,number])
        ctx.lineTo(...C as [number,number])
        ctx.closePath()
        ctx.fillStyle=shade;ctx.fill()
        ctx.lineWidth=1.6;ctx.lineJoin='round';ctx.strokeStyle=ny<0?'#f6d48b':'#c38b51';ctx.stroke()
        ctx.save()
        const sign=(C[0]-B[0])*(B[1]-A[1])-(C[1]-B[1])*(B[0]-A[0])>0?1:-1
        ctx.transform(sign*(C[0]-B[0])/91,sign*(C[1]-B[1])/91,
          (B[0]+C[0]-2*A[0])/158,(B[1]+C[1]-2*A[1])/158,
          (A[0]+B[0]+C[0])/3,(A[1]+B[1]+C[1])/3)
        ctx.textAlign='center';ctx.textBaseline='middle'
        ctx.font=i===face?'bold 34px Georgia, serif':'bold 23px Georgia, serif'
        ctx.fillStyle=i===face?'#fff2c7':'#fedd9699'
        ctx.fillText(String(values[i]),0,2)
        if(values[i]===6||values[i]===9)ctx.fillRect(-4,i===face?17:14,8,1.6)
        ctx.restore()
      }
      ctx.restore()
      if(t<1)raf=requestAnimationFrame(draw)
    }
    draw(start)
    return ()=>cancelAnimationFrame(raf)
  },[value,second])
  return <canvas ref={ref} width="360" height="360" className="rolling-die" aria-hidden="true" data-face={value}/>
}
