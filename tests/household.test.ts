import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createInitialState } from '../src/engine/state'
import { resolveTurn } from '../src/engine/turn'
import { ACTION_BY_ID, previewPlan } from '../src/engine/data/actions'
import { householdScenes, planFor, type Habit } from '../src/engine/household'
import { householdMatter } from '../src/engine/householdStories'
import { buildSaveFile, parseSave } from '../src/lib/saveAdapter'
import type {GameState} from '../src/types'

function start(habit:Habit='usual') {
  const state=createInitialState({surname:'林',given:'青',origin:'hanlin',temper:'clever',ambition:'power',seed:'试起居'})
  state.household!.habit=habit
  return state
}

function decideAll(state:GameState) {
  while(state.pendingEvent && !state.pendingEvent.id.startsWith('decision:')){
    const pick=state.pendingEvent.options.find(option=>!option.disabledReason)!
    state=resolveTurn(state,{kind:'event',optionId:pick.id}).state
  }
  return state
}
const pass=(state:GameState)=>decideAll(resolveTurn(state,{kind:'endDay'}).state)
const save=(state:GameState)=>parseSave(JSON.stringify(buildSaveFile(state,[]))).state

test('衣料的两种处理会有不同下文，读档后不丢、不可重复或越过事件',()=>{
  for(const [option,follow] of [['return','needle'],['ledger','ledger']]){
    const state=start()
    const choice={kind:'household',choice:'cloth.'+option} as const
    const first=resolveTurn(state,choice)
    assert.equal(first.state.world.slot,1)
    assert.equal(first.state.meta.turn,1)
    assert.equal(state.household!.choices.length,0)
    assert.equal(resolveTurn(first.state,choice).state,first.state)
    const next=resolveTurn(first.state,{kind:'endDay'}).state
    assert.equal(next.pendingEvent?.id,'shangsi')
    assert.equal(resolveTurn(next,choice).state,next)
    const later=pass(decideAll(save(next)))
    assert.equal(householdMatter(later)?.id,follow)
    later.world.slot=4
    assert.equal(householdMatter(later),undefined)
  }
})

test('旧档补齐日常，来历不明的安排回到循例，原有回合与物品不变',()=>{
  const old=start()
  delete old.household
  const back=save(old)
  assert.equal(back.household?.habit,'usual')
  assert.equal(back.meta.turn,old.meta.turn)
  assert.deepEqual(back.player.items,old.player.items)
  back.household={habit:'wrong',choices:[null],reports:[false]} as never
  assert.deepEqual(save(back).household,start().household)
})

test('深夜花费先扣，钱不够不能赊礼，已结识的长辈有好感上限',()=>{
  const state=start('courtesy')
  state.world.slot=4
  const elder=state.npcs.find(npc=>npc.id==='dowager')!
  elder.met=true
  elder.affection=34
  for(const [silver,expected] of [[30,34],[37,34],[38,35],[70,35]]){
    state.player.silver=silver
    const result=resolveTurn(state,{kind:'action',actionId:'probe'}).state
    assert.equal(result.npcs.find(npc=>npc.id==='dowager')?.affection,expected)
    assert.equal(result.player.silver,silver-30-(silver>=38?8:0))
    assert.equal(result.household?.reports.length,1)
    assert.equal(result.world.elapsed,7)
  }
  state.player.statuses.push({id:'grounded',until:14})
  assert.deepEqual(planFor(state,'courtesy').ops,[])
  assert.equal(resolveTurn(state,{kind:'endDay'}).state.player.silver,70)
})

test('提前歇下与深夜都只结算一次，省钱有上限，满四周仍发份例',()=>{
  const state=start('thrift')
  state.player.silver=118
  const after=resolveTurn(state,{kind:'endDay'}).state
  assert.equal(after.player.silver,120)
  assert.equal(after.household?.reports.length,1)
  assert.deepEqual(planFor(after,'thrift').ops,[])
  state.world.elapsed=21
  const payday=resolveTurn(state,{kind:'endDay'}).state
  assert.match(payday.household!.reports[0].note,/份例到账/)
  assert.equal(payday.log[0].changes.filter(row=>row.path==='player.silver').length,2)
})

test('午膳随身体、位分和四时变化，调养不会解除禁足，托人照看不会包办教养',()=>{
  const state=start('quiet')
  const dish=householdScenes(state)[1]
  state.world.season='冬'
  assert.notEqual(householdScenes(state)[1],dish)
  state.player.pregnancy={sinceDay:0,fatherId:'emperor'}
  assert.match(householdScenes(state)[1],/两份/)
  state.player.suspicion=10
  state.player.statuses=[{id:'cold',until:20},{id:'grounded',until:21}]
  const after=resolveTurn(state,{kind:'endDay'}).state
  assert.equal(after.player.suspicion,8)
  assert.deepEqual(after.player.statuses.map(status=>status.id),['grounded'])
  const nursery=start('nursery')
  nursery.player.children=['甲','乙'].map(id=>({id,name:id,gender:'公主',birthday:0,fatherId:'emperor'}))
  nursery.counters.bond_甲=75
  nursery.counters.bond_乙=68
  const cared=resolveTurn(nursery,{kind:'endDay'}).state
  assert.equal(cared.counters.bond_乙,70)
  assert.deepEqual(planFor(cared,'nursery').ops,[])
})

test('时辰加成同时进入预览和实掷，私情不算圣眷，白日见驾不被歇下覆盖',()=>{
  const state=start()
  const elder=state.npcs.find(npc=>npc.id==='dowager')!
  const action=ACTION_BY_ID.greet
  const early=previewPlan(state,action,elder)!
  const result=resolveTurn(state,{kind:'action',actionId:'greet',targetId:'dowager'})
  assert.equal(result.log.rolls?.[0].chance,early.chance)
  assert.ok(early.chance>previewPlan(result.state,action,elder)!.chance)
  const guard=state.npcs.find(npc=>npc.id==='gu_yunzhao')!
  guard.affection=60
  guard.met=true
  state.world.slot=4
  state.counters.daysWithoutFavor=2
  assert.equal(resolveTurn(state,{kind:'action',actionId:'secret',targetId:guard.id}).state.counters.daysWithoutFavor,3)
  state.counters.royalWeek=1
  state.counters.daysWithoutFavor=0
  assert.equal(resolveTurn(state,{kind:'endDay'}).state.counters.daysWithoutFavor,0)
})

test('全年节令和跨年日常可达，90 周不重复领取，同一事件不会堆叠，最近六周有记录',()=>{
  let state=start('thrift')
  const seen=new Set<string>()
  for(let turn=0;turn<90;turn++){
    const matter=householdMatter(state)
    if(matter) {
      const option=matter.options.find(option=>option.cost<=state.player.silver)!
      assert.ok(!seen.has(matter.id))
      seen.add(matter.id)
      const previous=state.world.slot
      state=resolveTurn(state,{kind:'household',choice:matter.id+'.'+option.id}).state
      assert.equal(state.world.slot,previous+1)
    }
    state=pass(state)
    if(turn===33)state=save(state)
    assert.equal(state.world.elapsed,7*(turn+1))
    assert.equal(state.household?.reports.length,Math.min(turn+1,6))
  }
  for(const scene of ['moon','qixi','autumn','yearend','lantern','qixiAgain'])assert.ok(seen.has(scene),scene)
  assert.ok(state.ending || state.pendingEvent?.id.startsWith('decision:'))
})
