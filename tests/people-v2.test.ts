import {test} from 'node:test'
import assert from 'node:assert/strict'
import {start,Game} from '../tools/run-game'
import {resolveTurn} from '../src/engine/turn'
import {societyPulse,prepareWeek,activeRoles,visitorChoices,witnessed,traits} from '../src/engine/society'
import {person,meet,known} from '../src/engine/chronicle'
import {buildSaveFile,migrateSave} from '../src/lib/saveAdapter'
import {worldPrompt} from '../src/story/worldbook'
import {activity} from '../src/engine/life'
import type {GameState} from '../src/types'
const memory=new Map<string,string>()
Object.defineProperty(globalThis,'localStorage',{value:{getItem:(k:string)=>memory.get(k)??null,setItem:(k:string,v:string)=>memory.set(k,v),removeItem:(k:string)=>memory.delete(k)},configurable:true})
const {planPeople,readProposals}=await import('../src/ai/npc')
const {useHealth}=await import('../src/stores/health')
const {useSettingsStore}=await import('../src/stores/settings')
const settings=()=>structuredClone(useSettingsStore.getState().settings)
const signal=()=>new AbortController().signal
const reload=(s:GameState)=>migrateSave(buildSaveFile(s,[])).state
function second(){
 const s=start('人物行动')
 s.world.elapsed=7
 prepareWeek(s)
 return s
}
test('时段推进，提前歇下补完独立行动，读档和查看不会让人重复办事',()=>{
 const s=start('各有各的事')
 prepareWeek(s)
 const fixed=structuredClone(s.society)
 assert.equal(fixed?.plans.length,6)
 assert.ok(!activeRoles(s).some(x=>[0,12,15,16,20,48,49,50].includes(x)))
 const menu=resolveTurn(s,{kind:'action',actionId:'affairs'}).state
 assert.deepEqual(menu.society,fixed)
 assert.deepEqual(reload(s).society,fixed)
 const a=resolveTurn(s,{kind:'action',actionId:'rest'}).state
 assert.equal(a.society!.acted,2)
 assert.deepEqual(s.society,fixed)
 const snapshot=structuredClone(a.society)
 societyPulse(a,1)
 assert.deepEqual(a.society,snapshot)
 const b=resolveTurn(reload(a),{kind:'endDay'}).state
 assert.equal(b.society!.acted,6)
 assert.ok(b.society!.independentTotal!>=2)
 assert.equal(b.society!.week,2)
 assert.ok(b.society!.plans.every(x=>!x.done))
 assert.deepEqual(b.society,resolveTurn(s,{kind:'endDay'}).state.society)
 assert.ok(!b.npcs.some(n=>n.met))
 assert.deepEqual(witnessed(b),[])
})
test('九十周内最多十二位来客，在场至多六位，接见后才解锁，能履行独立请托',()=>{
 const s=second()
 const n=person(s,101)!
 assert.ok(n.dynamic&&!n.met)
 assert.ok(!worldPrompt(s,n.name,'',{}).includes(n.name))
 const g=new Game(s)
 assert.equal(visitorChoices(s).length,1)
 assert.ok(g.task('visitors','host_101'))
 assert.equal(known(g.s,101),true)
 assert.ok(worldPrompt(g.s,n.name,n.id,{}).includes(n.description))
 const prior=structuredClone(g.s)
 assert.ok(g.visit(101,'promise'))
 assert.ok(g.s.player.flags.helped_101)
 assert.ok(!prior.player.flags.helped_101)
 assert.equal(g.s.society?.minds[101].goal,'回报帮过自己的人')
 assert.match(worldPrompt(g.s,n.name,n.id,{}),/请托已经办妥/)
 assert.ok(!activity(g.s,'visit_guest-101').options.some(o=>o.id==='promise'))
 for(let w=3;w<=90;w++){
   g.s.world.elapsed=(w-1)*7
   prepareWeek(g.s)
   societyPulse(g.s,4)
   const b=g.s.society!
   assert.ok(b.count<=12)
   assert.ok(g.s.npcs.filter(n=>n.dynamic&&n.present).length<=6)
   assert.equal(new Set(b.plans.map(x=>x.actor)).size,6)
   assert.ok(b.independent>=2)
   assert.ok(Object.values(b.minds).every(m=>m.memory.length<=4))
 }
 const people=g.s.npcs.filter(n=>n.dynamic)
 assert.equal(new Set(people.map(n=>n.description)).size,12)
 assert.equal(new Set(people.map(n=>n.name)).size,12)
 assert.equal(people.filter(n=>n.met).length,1)
 const old=start('接续旧档')
 old.world.elapsed=7*50
 prepareWeek(old)
 assert.equal(old.society?.count,1)
})
test('熟人能提醒或受压倒戈，未见人不能读取玩家私事，也不泄露其计划',()=>{
 const s=start('旧交')
 meet(s,6,'常来往',65,true)
 prepareWeek(s)
 s.society!.minds[6].pressure=75
 s.society!.minds[6].debts=2
 s.world.elapsed=7;prepareWeek(s)
 const row=s.society!.plans.find(p=>p.actor===6)!
 assert.ok(row.options.some(o=>o.act==='warn'))
 assert.ok(row.options.some(o=>o.act==='betray'))
 assert.ok(s.society!.plans.filter(p=>!known(s,p.actor)).every(p=>p.options.every(o=>o.target!==0)))
 assert.ok(s.society!.plans.filter(p=>p.options.every(o=>o.target!==0)).length>=2)
 row.pick=row.options.findIndex(o=>o.act==='betray')
 const copy=structuredClone(s)
 societyPulse(s,4)
 assert.ok(s.society!.minds[6].knows.includes('被迫改口'))
 assert.match(witnessed(s,6).join(''),/推迟/)
 assert.doesNotMatch(worldPrompt(s,'',undefined,{}),/被迫改口|继续施压/)
 assert.equal(s.player.flags.trustedBetrayal,undefined)
 const other=copy.society!.plans.find(p=>p.actor===6)!
 other.pick=other.options.findIndex(o=>o.act==='warn')
 societyPulse(copy,4)
 assert.ok(Number(copy.player.flags.alert_until)>copy.world.elapsed)
})
test('程序只接受现有候选和合规名帖，禁止添加结果、重复人物、无效编号与冒名',()=>{
 const s=second()
 const list=s.society!.plans.map(a=>({actor:a.actor,choice:0}))
 const good={list,extra:{name:'胡蕴兰',trait:1}}
 assert.deepEqual(readProposals(s,good).picks,Array(6).fill(0))
 for(const invalid of [
  {...good,rank:'huanghou'},{list:[...list.slice(1),list[1]]},{list:list.slice(0,2)},
  {list:[{...list[0],choice:500},...list.slice(1)]},{list:[{...list[0],kill:true},...list.slice(1)]},
  {list,extra:{name:'皇太后',trait:0}},{list,extra:{name:'乔杏儿',trait:2}},{list,extra:{name:s.player.name,trait:0}},
  {list,extra:{name:'胡蕴兰',trait:traits.length}},{list,extra:{name:'胡蕴兰',trait:2,role:'皇后'}}
 ])assert.throws(()=>readProposals(s,invalid))
})
test('人物行动默认离线，切换正文或独立接口各发一次，读档不重发，接口异常正常回退',async t=>{
 const calls:{url:string;body:string}[]=[]
 let invalid=false
 t.mock.method(globalThis,'fetch',async(url:string,init:RequestInit)=>{
  const body=JSON.parse(String(init.body))
  calls.push({url:String(url),body:JSON.stringify(body)})
  const data=JSON.parse(body.messages[1].content)
  const result=invalid?{list:[],silver:99999}:{list:data.人物.map((a:{actor:number})=>({actor:a.actor,choice:0})),...(data.来客?{extra:{name:'祝南枝',trait:1}}:{})}
  return Response.json({choices:[{message:{content:JSON.stringify(result)}}]})
 })
 const prefs=settings(),npc=prefs.modules.npc
 Object.assign(prefs,{baseUrl:'https://main.invalid/v1',model:'main-test',apiKey:'dummy-main'})
 Object.assign(npc,{baseUrl:'https://npc.invalid/v1',model:'npc-test',apiKey:'dummy-local'})
 const s=second()
 await planPeople(s,prefs,signal())
 assert.equal(calls.length,0)
 assert.equal(s.society!.mode,'本地')
 for(const mode of ['main','custom'] as const){
   const current=second()
   current.whispers.emperor={npcId:'emperor',messages:[{role:'user',content:'只有私语里出现的句子'}],summary:'私语单独存放',lastChatDay:0,countToday:1}
   npc.mode=mode
   const count=calls.length
   await planPeople(current,prefs,signal())
   assert.equal(current.society!.mode,'AI')
   assert.equal(person(current,101)?.name,'祝南枝')
   assert.equal(person(current,101)?.met,false)
   assert.equal(person(current,101)?.tags[1],traits[1])
   assert.ok(current.society!.plans.every(p=>p.pick===0))
   await planPeople(reload(current),prefs,signal())
   assert.equal(calls.length,count+1)
   assert.ok(calls.at(-1)!.url.startsWith(mode==='main'?prefs.baseUrl:npc.baseUrl))
   assert.doesNotMatch(calls.at(-1)!.body,/只有私语里出现的句子|私语单独存放|dummy-local|dummy-main/)
 }
 const bad=second(),snapshot=structuredClone(bad)
 invalid=true
 await planPeople(bad,prefs,signal())
 assert.equal(useHealth.getState().runs.npc?.status,'已回退')
 assert.deepEqual(bad.society!.plans,snapshot.society!.plans)
 assert.equal(bad.player.silver,snapshot.player.silver)
 assert.equal(bad.society!.mode,'本地')
})
test('即使没有正文模型，独立人物模型也会参与首周与跨周，顺序只由游戏时间决定',async t=>{
 const prefs=useSettingsStore.getState()
 prefs.reset()
 const p=settings()
 Object.assign(p.modules.npc,{mode:'custom',baseUrl:'https://npc.invalid/v1',model:'npc-test',apiKey:'dummy'})
 p.modules.world.mode='local';p.modules.memory.mode='local';p.modules.actions.mode='local'
 prefs.update({modules:p.modules})
 const weeks:number[]=[]
 t.mock.method(globalThis,'fetch',async(_url:string,init:RequestInit)=>{
   const data=JSON.parse(JSON.parse(String(init.body)).messages[1].content)
   weeks.push(data.周)
   const list=data.人物.map((a:{actor:number})=>({actor:a.actor,choice:0}))
   return Response.json({choices:[{message:{content:JSON.stringify({list})}}]})
 })
 const {useGameStore}=await import('../src/stores/game')
 const game=useGameStore.getState
 await game().startNew({surname:'安',given:'如意',seed:'临窗',temper:'clever',origin:'hanlin',ambition:'favor'})
 assert.deepEqual(weeks,[1])
 assert.equal(game().busy,false)
 assert.equal(game().state?.society?.mode,'AI')
 await game().executeAction('rest')
 assert.deepEqual(weeks,[1])
 await game().endDay()
 assert.deepEqual(weeks,[1,2])
 assert.equal(game().state?.society?.mode,'AI')
 assert.ok(game().state?.society?.plans.every(p=>!p.done))
 prefs.reset()
})

test('熟人对旧事的打算随玩家实际答复更新，同一周读档不会漏记或多记',()=>{
 const g=new Game(start('旧稿'))
 for(const r of [24,25,26,31])meet(g.s,r,'来往')
 prepareWeek(g.s)
 for(const r of [24,25,26,31]){
   const initial=g.s.society!.minds[r]
   const before=structuredClone(initial)
   assert.ok(initial.goal.length>6)
   assert.ok(g.visit(r,'request'))
   const current=g.s.society!.minds[r]
   assert.notEqual(current.goal,before.goal)
   assert.deepEqual(initial,before)
   assert.equal(current.memory.filter(m=>m.startsWith('已答复请托')).length,1)
   assert.deepEqual(reload(g.s).society!.minds[r],current)
 }
})

