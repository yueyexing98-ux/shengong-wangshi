import test from 'node:test'
import assert from 'node:assert/strict'
import { createInitialState } from '../src/engine/state'
import { resolveTurn } from '../src/engine/turn'
import { ACTION_BY_ID, previewPlan } from '../src/engine/data/actions'
import { dicePlan, rollD20, successful } from '../src/engine/checks'
import { Rng } from '../src/engine/rng'
import { buildSaveFile, parseSave } from '../src/lib/saveAdapter'
import { modelCatalog } from '../src/lib/openai'
import { makePendingEvent, EVENT_BY_ID } from '../src/engine/data/events'
import type { ModuleKey } from '../src/types'

const profile = { given:'昭宁',surname:'沈',origin:'manchu',temper:'clever',ambition:'favor',seed:'对局验收' } as const
const make = () => createInitialState(profile)
const storage = new Map<string,string>()
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
  getItem:(key:string)=>storage.get(key), setItem:(key:string,value:string)=>storage.set(key,value),
}})
const { useGameStore } = await import('../src/stores/game')
const { useSettingsStore, moduleApi } = await import('../src/stores/settings')
const { localDigest } = await import('../src/ai/evolution')
const { useHealth } = await import('../src/stores/health')
const { opportunities, readIdeas, actionIdeas } = await import('../src/ai/actionIdeas')
const game = useGameStore.getState
const store = useSettingsStore.getState
function configure(names:ModuleKey[]) {
  store().reset()
  const modules = structuredClone(store().settings.modules)
  for (const name of names) modules[name] = {
    mode:'custom',catalog:[],apiKey:'fake-'+name,baseUrl:'https://'+name+'.invalid/v1',model:name+'/version',
  }
  store().update({modules,stream:false})
}

test('全部骰面穷举得到的成功率与三种预估完全相符，含天然 1、20 和劣势',()=>{
  const state=make()
  const plan=dicePlan(state,{stat:'talent',difficulty:'normal'})
  for(const edge of [-1,0,1] as const) {
    state.player.statuses = edge ? [{id:edge>0?'graced':'cold',until:7}] : []
    const p=dicePlan(state,{stat:'talent',difficulty:'normal'})
    assert.equal(p.edge,edge)
    let wins=0
    for(let a=1;a<=20;a++)for(let b=1;b<=20;b++) {
      const rng = new Rng(42), faces=[a,b]
      rng.int=()=>faces.shift()!
      const result=rollD20(p,rng)
      assert.equal(result.roll,edge>0?Math.max(a,b):edge<0?Math.min(a,b):a)
      if (successful(result.tier)) wins++
    }
    assert.equal(wins/4,p.chance)
  }
  const fixed=(roll:number,modifier:number)=>{
    const rng=new Rng(0)
    rng.int=()=>roll
    return rollD20({...plan,modifier},rng).tier
  }
  assert.equal(fixed(1,100),'disaster')
  assert.equal(fixed(20,-100),'great')
  assert.equal(fixed(11,0),'success')
  assert.equal(fixed(10,0),'near')
  assert.equal(fixed(8,0),'fail')
  assert.equal(fixed(4,0),'disaster')
  assert.equal(fixed(16,0),'success')
  assert.equal(fixed(17,0),'great')
})

test('过期状态不参与检定，优劣相抵，六维与敌方实力来自真实对局',()=>{
  const state=make()
  state.player.statuses=[{id:'cold',until:7},{id:'graced',until:3}]
  state.player.stats6.craft=20
  const plan=previewPlan(state,ACTION_BY_ID.perform)!
  assert.equal(plan.edge,0)
  assert.equal(plan.modifier,5)
  state.world.elapsed=4
  assert.equal(previewPlan(state,ACTION_BY_ID.perform)?.edge,-1)
  const target=state.npcs.find(n=>n.role==='consort')!
  const weak=previewPlan(state,ACTION_BY_ID.plot,{...target,power:5})!
  assert.ok(previewPlan(state,ACTION_BY_ID.plot,{...target,power:85})!.dc>weak.dc)
  for(const [id,ability] of Object.entries({perform:'技艺',probe:'智商',family:'财商',medicine:'智商',serve:'情商',greet:'情商'})) {
    assert.equal(previewPlan(state,ACTION_BY_ID[id],target)?.ability,ability)
  }
})

test('实掷决定行动和事件结果，重读存档不重掷，无检定不造骰',()=>{
  const state=make()
  const plan=previewPlan(state,ACTION_BY_ID.perform)!
  const play=()=>resolveTurn(state,{kind:'action',actionId:'perform'})
  const a=play(),roll=a.log.rolls![0]
  assert.equal(roll.chance,plan.chance)
  assert.equal(a.facts.tone,successful(roll.tier)?'good':'bad')
  assert.deepEqual(play().log.rolls,a.log.rolls)
  const read=parseSave(JSON.stringify(buildSaveFile(a.state,[])))
  assert.deepEqual(read.state.log.at(-1)?.rolls,a.log.rolls)
  assert.equal(resolveTurn(state,{kind:'action',actionId:'observe'}).log.rolls?.length,0)
  state.pendingEvent=makePendingEvent(state,EVENT_BY_ID.shangsi,'节令')
  const ev=resolveTurn(state,{kind:'event',optionId:'dance'})
  assert.equal(ev.state.player.flags.success_shangsi,successful(ev.log.rolls![0].tier))
  assert.equal(ev.log.rolls![0].dc,14)
})

test('模型名、供应商与长 ID 分开保留，同 ID 去重且不截断第 301 项',async ctx=>{
  const id='provider/'+ 'detail-'.repeat(38)+'2026'
  ctx.mock.method(globalThis,'fetch',async()=>Response.json({data:[...Array.from({length:310},(_,i)=>'a'+i),{id,name:'长文模型',owned_by:'自建'},{id}]}))
  const catalog=await modelCatalog(store().settings)
  assert.equal(catalog.length,311)
  assert.deepEqual(catalog.at(-1),{id,name:'长文模型 · 自建'})
  store().update({catalog,model:id})
  assert.equal(store().settings.catalog.at(-1)?.id,id)
})

test('行动解析剔除不合时宜、越权和错误目标，模型的骰值不能进入行动',()=>{
  const state=make()
  state.player.silver=0
  const row={actionId:'perform',title:'临窗试曲',reason:'今晨尚静',intent:'我试着弹一遍。',roll:20,bonus:500}
  const ideas=readIdeas(state,[row,row,{...row,actionId:'secret'},{...row,actionId:'charity'},{...row,actionId:'visit',targetId:'emperor'}])
  assert.equal(ideas.length,1)
  assert.equal('roll' in ideas[0],false)
  assert.equal('bonus' in ideas[0],false)
  state.world.slot=4
  assert.equal(readIdeas(state,[row]).length,0)
  assert.ok(opportunities(state).every(o=>ACTION_BY_ID[o.id].lateNight))
  state.world.slot=1
  const npc=state.npcs.find(n=>n.alive&&n.present)!
  npc.met=true
  state.counters['visit_'+npc.id]=1
  assert.equal(opportunities(state).find(o=>o.id==='correspond')?.people.some(n=>n.id===npc.id)??false,false)
})

test('独立配置分开调用，骰子无请求，摘要跨存档召回，世界演化与跨周只执行一次',async ctx=>{
  configure(['memory','world','actions'])
  store().update({apiKey:'fake-main',baseUrl:'https://main.invalid/v1',model:'main/version',expandShort:false})
  const calls:{kind:string;payload:string}[]=[]
  ctx.mock.method(globalThis,'fetch',async (url,init)=>{
    const kind=new URL(url).hostname.split('.')[0]
    assert.equal(init.headers.Authorization,'Bearer fake-'+kind)
    assert.equal(JSON.parse(init.body).model,kind+'/version')
    const payload=JSON.parse(init.body).messages.at(-1).content
    assert.ok(!init.body.includes('fake-'))
    calls.push({kind,payload})
    const content=kind==='actions'?'{"ideas":[{"actionId":"perform","title":"临窗试曲","reason":"沿前文","intent":"我想试弹梅花引。","roll":20}]}'
      :kind==='memory'?'{"summary":"记得梅花引之约。"}':kind==='world'?'{"id":"song"}':'她轻声说，等到明年梅花再开。'
    return Response.json({choices:[{message:{content}}]})
  })
  await game().startNew(profile)
  assert.equal(calls.length,1)
  assert.match(calls.shift()!.payload,/入宫资料/)
  const state=game().state!
  const expected=resolveTurn(state,{kind:'action',actionId:'perform'})
  const ideas=await actionIdeas(state,game().chat,store().settings,0,[],new AbortController().signal)
  assert.equal(ideas.online,true)
  assert.match(calls[0].payload,/可用行动/)
  assert.ok(calls[0].payload.includes(state.world.location))
  await game().requestAction('perform',undefined,undefined,ideas.value[0].intent)
  assert.deepEqual(game().state!.log.at(-1)?.rolls,expected.log.rolls)
  assert.deepEqual(calls.map(c=>c.kind),['actions','main','memory'])
  assert.match(calls[1].payload,/程序已判定/)
  assert.match(calls[2].payload,/明年梅花再开/)
  game().continueGame()
  assert.equal(game().state?.story.digest?.mode,'AI')
  await game().requestAction('observe')
  assert.match(calls[3].payload,/记得梅花引之约/)
  assert.match(useHealth.getState().runs.main!.detail,/已总结到第 1 条/)
  await game().requestAction('observe')
  await game().requestAction('observe')
  assert.equal(calls.filter(c=>c.kind==='memory').length,2)
  await Promise.all([game().endDay(),game().endDay()])
  assert.equal(calls.filter(c=>c.kind==='world').length,1)
  assert.equal(game().state?.world.elapsed,7)
  assert.equal(game().state?.story.current?.id,'song')
  assert.match(calls.at(-1)!.payload,/失谱的小令/)
  assert.doesNotMatch(JSON.stringify(buildSaveFile(game().state!,game().chat)),/fake-|\.invalid/)
})

test('正文离线时独立模型仍能工作；密钥缺失、模型故障不借用正文密钥且不重复结算',async ctx=>{
  configure(['world','memory'])
  let count=0
  ctx.mock.method(globalThis,'fetch',async (url,init)=>{
    count++
    assert.equal(init.headers.Authorization,'Bearer fake-memory')
    return Response.json({choices:[{message:{content:'not json'}}]})
  })
  game().startNew(profile)
  await game().executeAction('perform')
  assert.equal(count,1)
  assert.equal(game().state!.story.digest?.mode,'本地')
  assert.equal(useHealth.getState().runs.memory?.status,'已回退')
  const modules=structuredClone(store().settings.modules)
  modules.world.apiKey=''
  assert.equal(moduleApi({...store().settings,modules,apiKey:'main-secret'},'world')?.apiKey,'')
  store().update({longMemory:false,modules})
  await game().endDay()
  assert.equal(count,1)
  assert.equal(game().state?.meta.turn,2)
  assert.equal(game().state?.story.current?.mode,'本地')
  assert.equal(useHealth.getState().runs.world?.status,'已回退')
  assert.equal(game().state?.story.memories.length,1)
  const onlyPrivate={...game().state!.story,memories:game().state!.story.memories.map(m=>({...m,kind:'私语' as const}))}
  assert.equal(localDigest(onlyPrivate),undefined)
})

test('跨周推演期间重新开局，不回写旧局',async ctx=>{
  configure(['world'])
  ctx.mock.method(globalThis,'fetch',async (_,init)=>new Promise((_,reject)=>init.signal.addEventListener('abort',()=>reject(init.signal.reason))))
  game().startNew(profile)
  const pending=game().endDay()
  assert.equal(game().busy,true)
  game().startNew({...profile,seed:'全新卷'})
  await pending
  assert.equal(game().state?.meta.turn,0)
  assert.equal(game().state?.story.current,undefined)
  assert.equal(game().busy,false)
})
