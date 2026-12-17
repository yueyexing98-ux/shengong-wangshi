import {test} from 'node:test'
import assert from 'node:assert/strict'
import {makePendingEvent, EVENTS} from '../src/engine/data/events'
import {parseVerdict} from '../src/ai/adjudicate'
import {readSave} from '../src/lib/saveAdapter'

const storage=new Map<string,string>()
Object.defineProperty(globalThis,'localStorage',{value:{
  getItem:(key:string)=>storage.get(key)??null,setItem:(key:string,value:string)=>storage.set(key,value),removeItem:(key:string)=>storage.delete(key)
},configurable:true})
const {useGameStore}=await import('../src/stores/game')
const {useSettingsStore,PROVIDER_PRESETS}=await import('../src/stores/settings')
const game=useGameStore.getState
const prefs=useSettingsStore.getState
const reply=(content:string)=>Response.json({choices:[{message:{content}}]})
const input={surname:'沈',given:'知意',origin:'manchu',temper:'clever',ambition:'power',seed:'故人'} as const
const verdict={tier:'success',reason:'家中有人愿接应，措辞也稳妥。'}
const online={baseUrl:'https://model.invalid/v1',model:'model-test',apiKey:'demo',stream:false,expandShort:false}
async function setup(connect=true){
 prefs().reset()
 await game().startNew(input)
 game().state!.player.silver=100
 const modules=prefs().settings.modules
 prefs().update({...(connect?online:{}),checkMode:'ai',storyMode:'game',
  modules:{...modules,memory:{...modules.memory,mode:'local'},world:{...modules.world,mode:'local'}}})
}

test('默认人物行动本地推演，其他模块跟随正文，D20 固定，保留手动设置',()=>{
 prefs().reset()
 assert.deepEqual(PROVIDER_PRESETS.map(p=>p.label),['OpenAI','DeepSeek'])
 const {modules,maxTokens,checkMode}=prefs().settings
 assert.deepEqual(Object.values(modules).map(m=>m.mode),['main','main','main','local','main'])
 assert.equal(maxTokens,32000)
 assert.equal(checkMode,'d20')
 prefs().update({maxTokens:4096,checkMode:'ai',modules:{...modules,world:{...modules.world,mode:'local'}}})
 assert.equal(prefs().settings.modules.world.mode,'local')
 assert.equal(prefs().settings.maxTokens,4096)
 assert.equal(prefs().settings.checkMode,'ai')
})

test('AI 仅裁定等级与原因，游戏负责收支。失败重试、读档均不重新裁定',async t=>{
 await setup()
 let judges=0,stories=0
 t.mock.method(globalThis,'fetch',async(_u,init)=>{
   const req=JSON.parse(init.body)
   if(req.messages[0].content.includes('行动裁判')){
     judges++
     assert.match(req.messages[1].content,/给家里写信/)
     assert.match(req.messages[1].content,/财商/)
     return reply(JSON.stringify({...verdict,silver:1000000}))
   }
   stories++
   return stories===1?Response.json({choices:[]}):reply('家中送来一封回信。')
 })
 await Promise.all([game().executeAction('family'),game().executeAction('family')])
 const first=game().state!
 assert.deepEqual([judges,stories],[1,1])
 assert.equal(first.player.silver,130)
 assert.deepEqual(first.log.at(-1)!.rolls,[{...verdict,mode:'ai',actor:'你',ability:'财商'}])
 assert.deepEqual(readSave()!.state.log.at(-1)!.rolls,first.log.at(-1)!.rolls)
 assert.ok(game().chat.some(m=>m.retryable))
 await game().retryLast()
 await game().retryLast()
 assert.deepEqual([judges,stories],[1,3])
 assert.equal(game().state!.player.silver,130)
})

test('非判定行动和固定选择跳过裁判，有判定的事件调用一次',async t=>{
 await setup()
 let count=0
 t.mock.method(globalThis,'fetch',async(_u,init)=>{
   const req=JSON.parse(init.body)
   if(!req.messages[0].content.includes('行动裁判'))return reply('席间有人低声交谈。')
   count++
   assert.match(req.messages[1].content,/起身献舞/)
   return reply(JSON.stringify({tier:'near',reason:'临场改曲，未能跟上节拍。'}))
 })
 await game().executeAction('observe')
 assert.equal(count,0)
 const s=game().state!
 s.pendingEvent=makePendingEvent(s,EVENTS.find(e=>e.id==='shangsi')!,'测试')
 await game().chooseEvent('dance')
 assert.equal(count,1)
 const roll=game().state!.log.at(-1)!.rolls![0]
 assert.equal(roll.mode,'ai')
 assert.equal(roll.tier,'near')
})

test('离线和格式错误明确回退 D20，拒绝无理由或额外指令',async t=>{
 for(const bad of [{tier:'win',reason:'成了'},{tier:'great'},{tier:'fail',reason:'<script>'}]){
  assert.throws(()=>parseVerdict(JSON.stringify(bad)))
 }
 t.mock.method(globalThis,'fetch',async()=>reply('并非一个有效判定。'))
 for(const connected of [false,true]){
   await setup(connected)
   await game().executeAction('family')
   const record=game().state!.log.at(-1)!.rolls![0]
   assert.ok(record.mode!=='ai' && record.fallback && record.roll>=1 && record.roll<=20)
   assert.equal(game().state!.meta.turn,1)
 }
})

test('取消裁定不会消耗资源或追加回合',async t=>{
 await setup()
 const prior=game().state
 t.mock.method(globalThis,'fetch',async(_u,init)=>new Promise((_resolve,reject)=>{
   init.signal.addEventListener('abort',()=>reject(new DOMException('cancel','AbortError')),{once:true})
 }))
 const pending=game().executeAction('family')
 assert.ok(game().busy)
 game().stopNarration()
 await pending
 assert.equal(game().state,prior)
 assert.equal(game().state!.player.silver,100)
 assert.equal(game().busy,false)
})
