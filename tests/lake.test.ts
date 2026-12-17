import test from 'node:test'
import assert from 'node:assert/strict'
import {createLake, lakeRect, type LakeLight} from '../src/components/play/lakeSurface'

const {x:left,y:top,width,height}=lakeRect
const offset=(x:number,y:number)=>((y-top)*width+x-left)*4
const blank=()=>new Uint8ClampedArray(width*height*4)

// Test a reflected skyline with neighbouring light and dark areas.
function sample(season:LakeLight['season'],sky='clear',watch='清晨'){
 const source=blank(), image=blank()
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const p=(y*width+x)*4
   source[p]=source[p+1]=source[p+2]=Math.floor(x/7)%2?155:64
   source[p+3]=255
 }
 const render=createLake(source,{season,sky,watch},image)
 return (time:number)=>{render(time);return image.slice()}
}

test('四季水面只重绘倒影，桥岸、栏杆、近景花枝和石阶都在水域之外',()=>{
 for(const season of ['春','夏','秋','冬'] as const){
   const snapshot=sample(season)
   const a=snapshot(2),b=snapshot(2.6)
   for(const [x,y] of [[126,332],[230,334],[370,336],[421,346],[600,351],[655,353],[750,355],
     [47,375],[104,407],[169,393],[245,445],[317,460],[748,449],[786,435]]){
     assert.equal(a[offset(x,y)+3],0,season+' '+x+','+y)
   }
   let changes=0
   for(let j=0;j<a.length;j+=4){
     assert.equal(a[j+3],b[j+3])
     if(!a[j+3])assert.equal(a[j]+b[j],0)
     if(Math.abs(a[j]-b[j])>2)changes++
   }
   assert.ok(changes>2500)
   assert.equal(a[offset(550,415)+3],255)
   assert.equal(a[offset(750,389)+3],255,'殿前倒影应在水中')
   if(season==='夏')assert.equal(a[offset(220,361)+3],0,'长柳梢不随湖水变形')
   assert.deepEqual(a,snapshot(2))
 }
})

test('倒影跟随原画颜色，水纹随位置变化。雨滴只改变雨天画面',()=>{
 const a=sample('夏','cloud'),b=sample('夏','rain')
 const still=a(19),wet=b(19)
 assert.notDeepEqual(still,wet)
 assert.deepEqual(still,a(19))
 const next=a(19.2)
 const row=new Set<number>()
 for(let x=410;x<630;x++){
   const p=offset(x,403)
   assert.ok(still[p]>30 && still[p]<190)
   row.add(next[p]-still[p])
 }
 assert.ok(row.size>12,'不同位置的倒影不能整行平移')
 assert.deepEqual(wet,b(19))
})

test('全景双倍采样，夜间亮处对正殿窗，栏杆和阶下石沿保持透明',()=>{
 const src=new Uint8ClampedArray(width*height*16).fill(52),dst=src.slice()
 const fn=createLake(src,{season:'春',sky:'cloud',watch:'深夜'},dst,2)
 fn(4.5)
 const at=(x:number,y:number)=>((y-top)*2*width*2+2*(x-left))*4
 for(const [x,y] of [[744,354],[462,346],[166,403],[722,442]])assert.equal(dst[at(x,y)+3],0)
 const amber=(x:number)=>{
   let glow=0
   for(let y=378;y<414;y++){
     const k=at(x,y)
     glow+=dst[k]-dst[k+2]
   }
   return glow
 }
 assert.ok(amber(733)>210&&amber(753)>210&&amber(772)>135)
 assert.ok(amber(635)>210,'廊灯倒影在柱间')
 assert.equal(amber(677),0,'廊灯和门窗间的暗部应留暗')
 assert.notDeepEqual(dst.slice(at(530,408),at(560,408)),dst.slice(at(530,408.5),at(560,408.5)))
})
