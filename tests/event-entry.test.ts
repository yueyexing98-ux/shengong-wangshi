import { test } from 'node:test'
import assert from 'node:assert/strict'
import { openStorm } from '../src/engine/storm'
import { EVENTS } from '../src/engine/data/events'
import { eventEntry } from '../src/components/play/eventEntry'
import { householdScenes } from '../src/engine/household'
import { createInitialState } from '../src/engine/state'
import { resolveTurn } from '../src/engine/turn'
import { buildSaveFile, parseSave } from '../src/lib/saveAdapter'
import { moveTo } from '../src/engine/travel'
import { whisperStatus } from '../src/engine/whisper'
import { localVoice } from '../src/story/viewpoint'
import type { GameState } from '../src/types'

const start = () => createInitialState({surname:'林',given:'青禾',seed:'起居与事件',origin:'hanlin',temper:'clever',ambition:'power'})
const load = (s:GameState) => parseSave(JSON.stringify(buildSaveFile(s,[]))).state

test('起居是只读片段，五个时段都写角色已经做过的事，同一局反复翻看和读档不变',()=>{
  const s = start()
  for (const season of ['春','夏','秋','冬'] as const) {
    s.world.season=season
    const before=structuredClone(s)
    const lines=householdScenes(s)
    assert.equal(new Set(lines).size,5)
    for(const line of lines){
      assert.ok(line.startsWith('你'))
      assert.doesNotMatch(line,/推荐|查看详情|若要|不妨|赶得上|可以|正好去|得趁热|[？?]/)
      assert.match(localVoice(line,'first',s.player.name),/^我/)
      assert.match(localVoice(line,'third',s.player.name),/^林青禾/)
    }
    assert.deepEqual(s,before)
    assert.deepEqual(householdScenes(load(s)),lines)
    s.world.elapsed+=7
    assert.notDeepEqual(householdScenes(s),lines)
  }
  s.world.locationId='yuhuayuan'
  assert.doesNotMatch(householdScenes(s).join(''),/妆匣|床帐|枕边/)
})

test('预览小事不占行动，预览收益遵守每周晋位上限，处理后标记消失，深夜无小事',()=>{
  const s=start()
  s.counters.meritWeek=1
  s.counters.weekMerit=7
  const before=structuredClone(s)
  const view=eventEntry(s)
  assert.equal(view.kind,'optional')
  assert.equal(view.page.title,'多出的一匹绸')
  assert.deepEqual(view.page.options.map(x=>x.id),['cloth.return','cloth.ledger'])
  assert.match(view.page.options[0].hint,/善行 \+2 · 晋位值 \+1/)
  assert.deepEqual(eventEntry(s),view)
  assert.deepEqual(s,before)
  const choice={kind:'household',choice:view.page.options[0].id} as const
  const next=resolveTurn(s,choice).state
  assert.equal(next.world.slot,1)
  assert.equal(next.player.merit,s.player.merit+1)
  assert.equal(eventEntry(load(next)).kind,'none')
  assert.equal(resolveTurn(next,choice).state,next)
  s.world.slot=4
  assert.equal(eventEntry(s).kind,'none')
})

test('付费事件展示所需银两，没钱不能办，技艺经验按实际增长预览',()=>{
  const s=start()
  s.world.month=7;s.world.day=7
  s.player.stats6.craft=12
  s.player.silver=15
  const view=eventEntry(s)
  assert.equal(view.kind,'optional')
  const [practice,gift]=view.page.options
  assert.match(practice.hint,/技艺经验 \+2/)
  assert.equal(gift.disabledReason,'银两不足')
  assert.equal(gift.costSilver,16)
  const input={kind:'household',choice:gift.id} as const
  assert.equal(resolveTurn(s,input).state,s)
  s.player.silver=16
  assert.equal(eventEntry(s).page?.options[1].disabledReason,undefined)
  const paid=resolveTurn(s,input).state
  assert.equal(paid.player.silver,0)
  assert.equal(paid.household?.choices.length,1)
  assert.equal(paid.world.slot,1)
})

test('突发事件优先，读档不变，未作答不能推进、移动或私聊，作答后恢复可选事件',()=>{
  const s=load(resolveTurn(start(),{kind:'endDay'}).state)
  const view=eventEntry(s)
  assert.equal(view.kind,'required')
  assert.equal(view.page.id,'shangsi')
  assert.equal(view.page,s.pendingEvent)
  assert.deepEqual(view,eventEntry(load(s)))
  assert.equal(resolveTurn(s,{kind:'endDay'}).state,s)
  assert.equal(resolveTurn(s,{kind:'household',choice:'cloth.return'}).state,s)
  assert.equal(resolveTurn(s,{kind:'action',actionId:'rest'}).state,s)
  assert.equal(moveTo(s,'yuhuayuan').state,s)
  assert.equal(whisperStatus(s,'empress').reason,'请先处理当前事件')
  const answer=view.page.options.find(x=>!x.disabledReason)!
  const after=resolveTurn(s,{kind:'event',optionId:answer.id}).state
  assert.equal(after.world.slot,s.world.slot)
  assert.equal(eventEntry(after).kind,'optional')
  assert.equal(eventEntry(after).page?.id,'household:cloth')
  assert.equal(moveTo(after,'yuhuayuan').ok,true)
})

test('同周先处理风波再提醒节令，两个答复都不会替玩家选掉当周小事',()=>{
  const s=start()
  s.world.elapsed=7
  s.world.day=8
  s.pendingEvent=openStorm(s,8,5,false)
  s.counters.deferredFestival=EVENTS.findIndex(item=>item.id==='shangsi')+1
  const view=eventEntry(s)
  assert.equal(view.kind,'required')
  assert.match(view.page.id,/^storm:/)
  const step=view.page.options.find(o=>o.id==='guard')!
  assert.match(step.hint,/一个时段/)
  const after=load(resolveTurn(s,{kind:'event',optionId:step.id}).state)
  assert.equal(eventEntry(after).kind,'required')
  assert.equal(eventEntry(after).page?.id,'shangsi')
  assert.equal(after.counters.deferredFestival,undefined)
  const answered=resolveTurn(after,{kind:'event',optionId:'toast'}).state
  assert.equal(answered.pendingEvent,null)
  assert.equal(eventEntry(answered).kind,'optional')
  assert.equal(after.world.slot,1)
  assert.equal(answered.world.slot,after.world.slot)
  assert.deepEqual(answered.household?.choices,[])
})

test('主动操作与终局翻信仍直接展开，紧急抉择走事件提醒',()=>{
  const s=start()
  const menu=resolveTurn(s,{kind:'action',actionId:'affairs'}).state
  assert.equal(eventEntry(menu).kind,'direct')
  assert.equal(menu.world.slot,0)
  for(const [id,cause,kind] of [['audience','随机结识','direct'],['decision:list','结局选择','direct'],
    ['decision:4','重要选择','direct'],['decision:57','紧急事件','required'],['rankContest','候补','required'],
    ['storm:1','异常','required'],['intrigue:1:seat','突发危机','required']]){
    assert.equal(eventEntry({...s,pendingEvent:{...menu.pendingEvent!,id,cause}}).kind,kind,id)
  }
})
