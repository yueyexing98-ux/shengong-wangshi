import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createInitialState} from '../src/engine/state'
import {resolveTurn} from '../src/engine/turn'
import {known,meet,weeklyGuest} from '../src/engine/chronicle'
import {migrateSave,buildSaveFile} from '../src/lib/saveAdapter'
import {completeOnce} from '../src/lib/openai'
import {storyStream,type Completion} from '../src/ai/storyLength'
import {useHealth} from '../src/stores/health'

const db=new Map<string,string>()
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
 getItem:(key:string)=>db.get(key)??null,setItem:(key:string,value:string)=>db.set(key,value),removeItem:(key:string)=>db.delete(key)
}})
const {useGameStore}=await import('../src/stores/game')
const {useSettingsStore}=await import('../src/stores/settings')
const game=useGameStore.getState,prefs=useSettingsStore.getState
const input={surname:'何',given:'兰心',origin:'manchu',temper:'clever',ambition:'power',seed:'故人',portrait:4} as const
const settings={...prefs().settings,baseUrl:'https://example.invalid/v1',model:'mock',stream:false,expandShort:false,apiKey:'fake'}
const hidden={choices:[{message:{content:null,reasoning_content:'内部内容'},finish_reason:'stop'}]}
const messages=[{role:'user' as const,content:'沿用判定写正文'}]
const result=(s:string)=>Response.json({choices:[{message:{content:s},finish_reason:'stop'}]})
const progress=()=>JSON.stringify([game().state,game().chat,game().trail])
test('两种模式翻页与取消不扣时段，不产生记忆、对话、投骰或调用。可在读档后退出',async t=>{
 const mock=t.mock.method(globalThis,'fetch',async()=>result('门开了。'))
 for(const mode of ['game','novel'] as const){
   prefs().reset()
   await game().startNew(input)
   await game().executeAction('medicine')
   prefs().update({...settings,storyMode:mode})
   const before=progress()
   for(const id of ['study','affairs','correspond','audience']){
     const met=game().state!.npcs.find(n=>n.met&&n.present&&n.alive)
     assert.ok(met)
     await game().executeAction(id,id==='correspond'?met.id:undefined)
     assert.equal(game().state!.world.slot,1)
     assert.equal(game().state!.meta.turn,1)
     assert.equal(game().state!.pendingEvent?.selection?.actionId,id)
     if(id==='affairs'){
       await game().chooseEvent('court')
       assert.equal(game().state!.pendingEvent?.id,'life:court')
       game().backFromAction()
       assert.equal(game().state!.pendingEvent?.id,'life:affairs')
       await game().chooseEvent('home')
       game().backToMenu()
       game().continueGame()
       assert.equal(game().state!.pendingEvent?.id,'life:home')
       game().backFromAction()
     }
     game().backFromAction()
     assert.deepEqual(JSON.parse(progress()),JSON.parse(before))
   }
 }
 assert.equal(mock.mock.callCount(),0)
})
test('新来信不允许自选、读档刷人或重复相识，确认一次后才扣时段，强制事件不能退出',async()=>{
 prefs().reset()
 await game().startNew(input)
 const before=progress()
 await game().executeAction('audience')
 const first=game().state!.pendingEvent!
 assert.equal(first.options.length,1)
 const id=first.options[0].id
 game().backFromAction()
 assert.equal(progress(),before)
 await game().executeAction('audience')
 assert.equal(game().state!.pendingEvent!.options[0].id,id)
 const s=game().state!
 const fake=id==='18'?'17':'18'
 assert.equal(resolveTurn(s,{kind:'event',optionId:fake}).state,s)
 const old=structuredClone(s)
 old.pendingEvent!.options.push({id:fake,label:'旧菜单'})
 assert.equal(migrateSave(buildSaveFile(old,[])).state.pendingEvent!.options.length,1)
 await game().chooseEvent(id)
 assert.ok(known(game().state!,Number(id)))
 assert.equal(game().state!.world.slot,1)
 assert.equal(game().state!.chronicle!.meetings.length,1)
 assert.equal(game().state!.player.portrait,4)
 assert.equal(weeklyGuest(game().state!),undefined)
 game().undoLast()
 assert.equal(progress(),before)
 await game().endDay()
 assert.ok(game().state!.pendingEvent)
 const pending=progress()
 game().backFromAction()
 assert.equal(progress(),pending)
})
test('不同存档会遇见不同人，其他剧情已经结识的人和不在场者自动排除',()=>{
 const guests=new Set<number>()
 for(let i=0;i<24;i++){
   const s=createInitialState({...input,seed:String(i)})
   const r=weeklyGuest(s)!.r
   guests.add(r)
   meet(s,r)
   assert.notEqual(weeklyGuest(s)!.r,r)
   const guest=s.npcs.at(-1)!
   guest.met=false
   guest.present=false
   delete s.chronicle!.contacts[r]
   assert.notEqual(weeklyGuest(s)!.r,r)
 }
 assert.ok(guests.size>8)
})
test('同包推理与最终正文、数组、重复收尾包、隐藏标签及输出消息分离',async t=>{
 const data=[
  Response.json({choices:[{delta:{reasoning_content:'隐藏'},message:{content:'正文'}}]}),
  Response.json({choices:[{message:{content:[{type:'thinking',text:'隐藏'},{type:'text',thought:true,text:'隐藏'},{type:'output_text',text:'正文'}]}}]}),
  Response.json({output:[{type:'reasoning',text:'隐藏'},{type:'message',content:[{type:'output_text',text:'正文'}]}]}),
  new Response(['<thin','king>隐藏','</think','ing>正','文'].map(content=>'data: '+JSON.stringify({choices:[{delta:{content}}]})+'\n\n').join('')+'data: '+JSON.stringify({choices:[{message:{content:'正文'}}]})+'\n\ndata: [DONE]')
 ]
 t.mock.method(globalThis,'fetch',async()=>data.shift()!)
 for(let n=0;n<4;n++)assert.equal(await completeOnce({settings,messages}),'正文')
})
test('推理空包自动兼容一次，不换模型或重复结算，手动重试同样可恢复',async t=>{
 prefs().reset()
 await game().startNew(input)
 prefs().update({...settings,modules:{...settings.modules,memory:{...settings.modules.memory,mode:'local'}}})
 const start=game().state!
 const mock=t.mock.method(globalThis,'fetch',async(_url,init)=>{
   const body=JSON.parse(init.body)
   assert.equal(body.model,settings.model)
   assert.equal(body.max_tokens,32000)
   assert.doesNotMatch(init.body,/内部内容/)
   if(!body.stream)return Response.json(hidden)
   assert.equal(useHealth.getState().runs.main?.task,'重新获取正文')
   return result('沈照白说：“这几日早些歇下。”')
 })
 await game().executeAction('medicine')
 const after=game().state!
 assert.equal(after.player.silver,start.player.silver-20)
 assert.equal(after.world.slot,1)
 assert.equal(after.story.sequence,1)
 assert.equal(mock.mock.callCount(),2)
 assert.match(JSON.stringify(game().chat),/早些歇下/)
 await game().retryLast()
 assert.equal(mock.mock.callCount(),4)
 assert.deepEqual(after.log,game().state!.log)
 assert.equal(game().state!.story.sequence,1)
 assert.doesNotMatch(JSON.stringify(game().chat),/内部内容|叙事模型调用失败/)
})
test('仅推理可恢复一次。限流、过滤、已有正文、主动中断不重发，不暴露推理',async t=>{
 const bodies:any[]=[]
 let response=()=>Response.json(hidden)
 const mock=t.mock.method(globalThis,'fetch',async(_url,init)=>{bodies.push(JSON.parse(init.body));return response()})
 const read=async(stream:boolean,signal?:AbortSignal,info:Completion={})=>{
   let answer=''
   for await(const delta of storyStream({...settings,stream,baseUrl:'https://api.deepseek.com/v1',model:'deepseek-v4-pro'},messages,signal,info))answer+=delta
   return answer
 }
 await assert.rejects(read(true),/自动重试后仍未收到正文/)
 assert.equal(mock.mock.callCount(),2)
 assert.equal(bodies[1].thinking.type,'disabled')
 assert.equal(bodies[1].stream,false)
 response=()=>new Response('',{status:429})
 await assert.rejects(read(false),/429/)
 response=()=>Response.json({choices:[{...hidden.choices[0],finish_reason:'content_filter'}]})
 await assert.rejects(read(false),/服务商/)
 response=()=>Response.json({choices:[{message:{content:'已写',reasoning_content:'隐藏'},finish_reason:'length'}]})
 await assert.rejects(read(true),/上限/)
 response=()=>Response.json(hidden)
 const controller=new AbortController()
 assert.equal(await read(false,controller.signal,{onRecover:()=>controller.abort()}),'')
 assert.equal(mock.mock.callCount(),6)
})
