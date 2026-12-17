import {test} from 'node:test'
import assert from 'node:assert/strict'
import {LOCATIONS} from '../src/engine/data/locations'
import {createInitialState} from '../src/engine/state'
import {allEntries,defaults,localPage,worldPrompt} from '../src/story/worldbook'
import {geography} from '../src/story/geography'

const start=()=>createInitialState({seed:'驿站',surname:'沈',given:'青',origin:'hanlin',temper:'clever',ambition:'power'})
test('全图57处各有独立风土，编号唯一，当地无关键词也能读取',()=>{
 const s=start()
 const pages=defaults.filter(e=>e.group==='风土')
 assert.equal(new Set(defaults.map(e=>e.id)).size,defaults.length)
 assert.equal(LOCATIONS.length,57)
 assert.equal(new Set(LOCATIONS.map(l=>l.desc)).size,57)
 assert.equal(new Set(pages.map(e=>e.content)).size,57)
 assert.deepEqual(Object.keys(geography).sort(),LOCATIONS.map(l=>l.id).sort())
 for(const loc of LOCATIONS){
   const page=localPage(loc.id,{})!
   assert.ok(loc.desc.length>=26 && loc.desc.length<=55 && loc.desc.length<page.content.length*.65,loc.name+' 的简述应能独立阅读并短于风土长文')
   assert.ok(!page.content.includes(loc.desc),loc.name+' 的简述应与长文互补')
   assert.equal(new Set(page.keys.split(',')).size,page.keys.split(',').length)
   assert.ok(page.title.includes(loc.name)&&page.content.length>=75,loc.name)
   s.world.locationId=loc.id
   const text=worldPrompt(s,'请继续',undefined,{})
   assert.ok(text.includes(page.content),loc.name)
   assert.equal(text.match(/〔当前位置 · /g)?.length,1)
   assert.ok(!text.includes('〔其他地点 · '))
 }
})
test('世界书的远地别称、常识与世界观按语境进入叙事，不能改变所在地',()=>{
 const s=start(), here=s.world.locationId
 const p=worldPrompt(s,'织州来的家书提到了盐税',undefined,{})
 assert.match(p,/其他地点 · 澧南/)
 assert.match(p,/家书怎么寄送/)
 assert.match(p,/澧南的丝织业和盐税/)
 assert.doesNotMatch(p,/风原的牧民|港口茶楼/)
 assert.equal(s.world.locationId,here)
 const all=worldPrompt(s,defaults.map(e=>e.keys).join(' '),undefined,{})
 assert.ok(all.includes(localPage(here,{})!.content))
 assert.ok(all.slice(all.indexOf('〔')).replaceAll('\n〔','〔').length<=3100)
})
test('自订、停用、旧词条覆盖与地图详情和人物传记兼容',()=>{
 const s=start(),id=s.world.locationId,entry=localPage(id,{})!
 const data={[entry.id]:{...entry,title:'新题签',keys:'改后别名',content:'檐下新挂了一铃。'}}
 assert.equal(localPage(id,data)?.title,'新题签')
 assert.match(worldPrompt(s,'早安',undefined,data),/檐下新挂了一铃/)
 data[entry.id].enabled=false
 assert.ok(!localPage(id,data))
 assert.doesNotMatch(worldPrompt(s,'改后别名',undefined,data),/檐下新挂了一铃/)
 const old={...defaults.find(e=>e.id==='law1')!,content:'保留旧改动'}
 const migrated=allEntries({law1:old,law2:{...old,id:'law2'},tide7:{...old,id:'tide7'}})
 assert.equal(migrated.find(e=>e.id==='law1')?.content,old.content)
 assert.ok(!migrated.some(e=>e.id==='law2'||e.id==='tide7'))
 assert.equal(migrated.filter(e=>e.group==='人物').length,52)
})

test('更新内置词条时分开识别旧标题和旧正文，保留手改字段、开关和自定义词条',()=>{
 const before='虚构大晞，萧氏立国一百四十年。承曜七年三月，镜京昭明城。南有澧河入海，北接风原牧盟，隔海为澜国。以当局时日为准。禁止借用现实王朝、历史人物和典故代替本朝。'
 const base=defaults.find(e=>e.id==='law0')!
 const saved={...base,title:'大晞纪年',content:before,enabled:false,priority:37,keys:'我的关键词'}
 const read=(title:string,content:string)=>allEntries({law0:{...saved,title,content}}).find(e=>e.id==='law0')!
 const next=read(saved.title,before)
 assert.equal(defaults.length,153)
 assert.deepEqual(next,{...saved,title:base.title,content:base.content,r:base.r,locationId:base.locationId})
 assert.notEqual(base.content,before)
 assert.notEqual(base.title,saved.title)
 assert.equal(read('我的背景',before).title,'我的背景')
 assert.equal(read('大晞纪年',before+'改').content,before+'改')
 assert.equal(read('大晞纪年','').content,'')
 const mine={...saved,id:'mine',group:'自订' as const}
 assert.deepEqual(allEntries({mine}).at(-1),mine)
 assert.ok(defaults.every(e=>e.content.length<=900))
})
