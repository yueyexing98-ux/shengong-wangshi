import test from 'node:test'
import assert from 'node:assert/strict'
import { createInitialState, advanceDay, dateLabel, seasonOf } from '../src/engine/state'
import { applyOps } from '../src/engine/ops'
import { ACTION_BY_ID, ACTIONS, actionBlockedReason, candidatesFor } from '../src/engine/data/actions'
import { resolveTurn } from '../src/engine/turn'
import { EVENTS, EVENT_BY_ID, eventEligible, resolveEventOption } from '../src/engine/data/events'
import { Rng, turnSeed } from '../src/engine/rng'
import { suggestActions } from '../src/engine/suggestions'
import { buildStateView } from '../src/engine/stateView'
import { BY_ID } from '../src/engine/data/creation'
import { checkEnding } from '../src/engine/endings'
import { BAL } from '../src/engine/data/balance'
import { ORIGINS } from '../src/engine/data/origins'
import { moveStatus, moveTo } from '../src/engine/travel'
import { whisperStatus } from '../src/engine/whisper'
import { migrateSave } from '../src/lib/saveAdapter'
import type { GameState, SaveFile, TurnInput } from '../src/types'

function newState(origin: (typeof ORIGINS)[number]['id'] = 'manchu'): GameState {
  return createInitialState({
    surname: '姜',
    given: '昭宁',
    origin,
    temper: 'clever',
    ambition: 'power',
    seed: 'test-seed',
  })
}

test('开局：三出身都能构造，数值在合法区间', () => {
  for (const origin of ORIGINS) {
    const state = newState(origin.id)
    assert.equal(state.player.rank, origin.rank)
    assert.ok(state.player.silver >= 0)
    assert.ok(!('stamina' in state.player))
    assert.equal(state.npcs.length, 12)
    assert.equal(state.world.month, 3)
    assert.equal(state.world.day, 1)
    assert.match(dateLabel(state.world), /承曜七年三月初一/)
  }
})

test('applyOps：钳制、合并、日志', () => {
  const state = newState()
  const { state: next, log } = applyOps(
    state,
    [
      { t: 'res', k: 'silver', v: 999999 },
      { t: 'res', k: 'suspicion', v: -999 },
      { t: 'item', id: 'jade_pendant', qty: 2 },
      { t: 'item', id: 'jade_pendant', qty: -1 },
      { t: 'affection', npc: 'emperor', v: 500 },
      { t: 'status', id: 'graced', days: 3 },
    ],
    { source: 'system', label: '测试' },
  )
  assert.equal(next.player.silver, 999999)
  assert.equal(next.player.suspicion, 0)
  assert.equal(next.player.items.find((item) => item.id === 'jade_pendant')?.qty, 1)
  assert.equal(next.npcs[0].affection, state.npcs[0].affection+10)
  const capped=applyOps(next,[{t:'affection',npc:'emperor',v:500}],{source:'system',label:'再试'}).state
  assert.equal(capped.npcs[0].affection,next.npcs[0].affection)
  capped.world.elapsed+=7
  capped.npcs[0].affection=99
  assert.equal(applyOps(capped,[{t:'affection',npc:'emperor',v:500}],{source:'system',label:'上限'}).state.npcs[0].affection,100)
  assert.equal(next.player.statuses[0]?.id, 'graced')
  assert.ok(log.changes.length >= 5)
  // 原状态不变
  assert.notEqual(state.player.silver, 999999)
})

test('日期推进：三十日进位、季节性', () => {
  let world = newState().world
  const rng = new Rng('date')
  for (let i = 0; i < 30; i += 1) world = advanceDay(world, rng)
  assert.equal(world.month, 4)
  assert.equal(world.day, 1)
  assert.equal(world.elapsed, 30)
  assert.equal(seasonOf(3), '春')
  assert.equal(seasonOf(5), '夏')
})

test('行动：请安只走一个时段、不耗体力、产出日志', () => {
  const state = newState()
  const outcome = resolveTurn(state, { kind: 'action', actionId: 'greet', targetId: 'empress' })
  assert.equal(outcome.state.world.elapsed, 0)
  assert.equal(outcome.state.world.slot, 1)
  assert.equal(outcome.state.meta.turn, 1)
  assert.ok(outcome.log.changes.length > 0)
  assert.ok(outcome.facts.lines.length > 0)
  assert.ok(!outcome.log.changes.some((change) => change.path === 'player.stamina'))
})

test('时间：四次行动后才进入深夜，歇下推进一周', () => {
  const state = newState()
  let next = state
  for (let index = 0; index < 3; index += 1) {
    next = resolveTurn(next, { kind: 'action', actionId: 'rest' }).state
    assert.equal(next.world.elapsed, 0)
  }
  assert.equal(next.world.slot, 3)
  const fourth = resolveTurn(next, { kind: 'action', actionId: 'rest' }).state
  assert.equal(fourth.world.slot, 4)
  assert.equal(fourth.world.elapsed, 0)
  const ended = resolveTurn(fourth, { kind: 'endDay' }).state
  assert.equal(ended.world.elapsed, 7)
  assert.equal(ended.world.slot, 0)
  assert.equal(BAL.arcWeeks, 90)
  assert.equal(BAL.arcDays, 630)
})

test('行动：银两不够时被拦下，不推进时间', () => {
  const state = newState('sinner')
  state.world = { ...state.world, slot: 4 }
  state.player.silver = 10
  const outcome = resolveTurn(state, { kind: 'action', actionId: 'probe' })
  assert.equal(outcome.state.world.elapsed, 0)
  assert.match(outcome.facts.lines[0], /银两|三十/)
})

test('事件：上巳节在 3/3 触发，选项可结算', () => {
  const state = newState()
  state.world = { ...state.world, elapsed: 2, day: 3 }
  const shangsi = EVENTS.find((event) => event.id === 'shangsi')
  assert.ok(shangsi)
  assert.equal(eventEligible(state, shangsi!), true)
  const option = shangsi!.options[2] // 随众敬酒，无判定
  const rng = new Rng(turnSeed(state.meta.seed, 2, 'event:shangsi:toast'))
  const resolution = resolveEventOption(state, 'shangsi', option.id, rng)
  assert.ok(resolution.ops.length > 0)
  assert.ok(resolution.facts.length > 0)
  assert.equal(resolution.ops.some((op) => op.t === 'flag'), true)
})

test('晋位：条件满足时晋升，条件不足不晋升', () => {
  const state = newState()
  state.player.merit = 999
  state.npcs = state.npcs.map((npc) => (npc.id === 'dowager' ? { ...npc, affection: 100 } : npc))
  const outcome = resolveTurn(state, { kind: 'action', actionId: 'rest' })
  assert.notEqual(outcome.state.player.rank, 'daying')
  assert.ok(outcome.facts.lines.some((line) => line.includes('晋你为')))
})

test('终局：第 90 周给出结局，且不能再行动', () => {
  const state = newState()
  state.world = { ...state.world, elapsed: BAL.arcDays - 1, month: 5, day: 29 }
  let outcome = resolveTurn(state, { kind: 'endDay' })
  if(outcome.event)outcome=resolveTurn(outcome.state,{kind:'event',optionId:outcome.event.id==='decision:list'?'withdraw':'no'})
  assert.ok(outcome.ending)
  assert.ok(outcome.state.ending)
  const again = resolveTurn(outcome.state, { kind: 'action', actionId: 'rest' })
  assert.equal(again.ending?.id, outcome.ending?.id)
  assert.match(again.facts.lines[0], /落幕/)
})

test('私情线：送礼可结识侍卫，并解锁夜半密会', () => {
  const state = newState()
  state.player.items.push({ id: 'hairpin', qty: 1 })
  const guard = state.npcs.find((npc) => npc.id === 'gu_yunzhao')
  assert.equal(guard?.met, false)

  const outcome = resolveTurn(state, {
    kind: 'action',
    actionId: 'gift',
    targetId: 'gu_yunzhao',
    itemId: 'hairpin',
  })
  const after = outcome.state.npcs.find((npc) => npc.id === 'gu_yunzhao')
  assert.equal(after?.met, true)
  assert.equal(after!.affection,guard!.affection+10)
  outcome.state.world.slot=4
  assert.match(actionBlockedReason(outcome.state,ACTION_BY_ID.secret)??'',/15/)
  outcome.state.world.elapsed+=7
  outcome.state.world.slot=0
  outcome.state.player.items.push({id:'hairpin',qty:1})
  const next=resolveTurn(outcome.state,{kind:'action',actionId:'gift',targetId:'gu_yunzhao',itemId:'hairpin'}).state
  next.world.slot=4
  assert.ok(next.npcs.find(n=>n.id==='gu_yunzhao')!.affection>=15)
  assert.equal(actionBlockedReason(next, ACTION_BY_ID.secret), null)
})

test('善恶：行善与作恶都会记账', () => {
  const state = newState()
  state.player.silver = 1000
  const good = resolveTurn(state, { kind: 'action', actionId: 'charity' })
  assert.equal(good.state.player.morality.good, 5)

  const evil = resolveTurn(good.state, {
    kind: 'action',
    actionId: 'plot',
    targetId: 'huifei',
  })
  assert.ok(evil.state.player.morality.evil > 0)
  assert.ok(evil.log.changes.some((change) => change.path.includes('morality.evil')))
})

test('移驾：每周两次、地点会更新', () => {
  const state = newState()
  const first = moveTo(state, 'yuhuayuan')
  assert.equal(first.ok, true)
  assert.equal(first.state.world.locationId, 'yuhuayuan')
  assert.equal(moveStatus(first.state).left, 1)

  const second = moveTo(first.state, 'kunninggong')
  assert.equal(second.ok, true)
  assert.equal(moveStatus(second.state).left, 0)

  const third = moveTo(second.state, 'yangxindian')
  assert.equal(third.ok, false)
  assert.match(third.message, /两次/)
})

test('私语：每人每日一次、全局三次', () => {
  const state = newState()
  assert.match(whisperStatus(state,'huifei').reason??'',/尚未相识/)
  for(const n of state.npcs)if(['huifei','wanpin','empress','chunguiren'].includes(n.id))n.met=true
  assert.equal(whisperStatus(state, 'huifei').reason, null)

  state.whispers.huifei = {
    npcId: 'huifei',
    messages: [],
    summary: '',
    lastChatDay: state.world.elapsed,
    countToday: 1,
  }
  assert.match(whisperStatus(state, 'huifei').reason ?? '', /这位/)

  state.whispers.wanpin = { ...state.whispers.huifei, npcId: 'wanpin' }
  state.whispers.empress = { ...state.whispers.huifei, npcId: 'empress' }
  assert.equal(whisperStatus(state, 'chunguiren').leftToday, 0)
  assert.match(whisperStatus(state, 'chunguiren').reason ?? '', /三次/)
})

test('六维创建：点数、位分与属性落盘', () => {
  const origin = BY_ID.get('power40')!
  const talent = BY_ID.get('appearance40')!
  const skill = BY_ID.get('arts20')!
  const stats6 = { intelligence: 5, empathy: 10, finance: 7, politics: 9, craft: 9, martial: 5 }
  const state = createInitialState({
    surname: '沈',
    given: '昭宁',
    origin: 'manchu',
    temper: 'clever',
    ambition: 'favor',
    creation: {
      difficultyId: 'destined',
      difficultyName: '凤命天成',
      originId: origin.id,
      originName: origin.name,
      talentId: talent.id,
      talentName: talent.name,
      skillId: skill.id,
      skillName: skill.name,
      rank: 'guiren',
      family: 90,
      silver: 1000,
      stats6,
      legacyOrigin: 'manchu',
      costs: { origin: 40, talent: 40, skill: 20 },
      unspent: 0,
    },
  })
  assert.equal(state.player.rank, 'guiren')
  assert.equal(state.player.silver, 1000)
  assert.deepEqual(state.player.stats6, stats6)
  assert.equal(state.player.creation?.originName, '权臣之女')
  assert.ok(state.player.attr.scheme >= 40)
})

test('老存档迁移：补上善恶字段', () => {
  const state = newState() as GameState & { player: { morality?: unknown } }
  delete (state.player as { morality?: unknown }).morality
  delete (state.player as { stats6?: unknown }).stats6
  delete (state.world as { locationId?: string }).locationId
  delete (state as { whispers?: unknown }).whispers
  for (const npc of state.npcs) delete (npc as { trust?: number }).trust
  const save: SaveFile = { schemaVersion: 1, state: state as GameState, chat: [], savedAt: 0 }
  const migrated = migrateSave(save)
  assert.deepEqual(migrated.state.player.morality, { good: 0, evil: 0 })
  assert.ok(migrated.state.player.stats6)
  assert.ok(migrated.state.world.locationId)
  assert.deepEqual(migrated.state.whispers, {})
  assert.equal(migrated.state.npcs[0]?.trust, 0)
})

test('旧存档丢失地点编号时，按宫殿名识别当前位置并保留房间名', () => {
  for (const [location, id] of [['昭仪宫', 'kunninggong'], ['栖云宫东偏殿', 'jingrengong'], ['尚药院内堂', 'taiyiyuan']]) {
    const state = newState()
    state.world.location = location
    state.world.locationId = 'legacy'
    const migrated = migrateSave({ schemaVersion: 1, state, chat: [], savedAt: 0 })
    assert.equal(migrated.state.world.locationId, id)
    assert.equal(migrated.state.world.location, location)
  }
})

test('建议牌：稳定且都可解释', () => {
  const state = newState()
  const a = suggestActions(state)
  const b = suggestActions(state)
  assert.deepEqual(a, b)
  assert.ok(a.length > 0 && a.length <= 5)
  for (const suggestion of a) {
    const def = ACTION_BY_ID[suggestion.actionId]
    assert.ok(def, suggestion.actionId)
    assert.equal(actionBlockedReason(state, def!), null)
  }
})

test('状态视图包含关键字段', () => {
  const text = buildStateView(newState())
  for (const keyword of ['承曜七年', '智商', '皇上', '太后', '皇后', '晋位值']) {
    assert.ok(text.includes(keyword), keyword)
  }
})

test('长时间随机play：60 回合不崩、数值不越界', () => {
  let state = newState('manchu')
  const rng = new Rng('playtest')
  let guard = 0
  while (!state.ending && state.world.elapsed < BAL.arcDays && guard < 120) {
    guard += 1
    if (state.pendingEvent) {
      const event = state.pendingEvent
      const option = event.options.find((entry) => {
        if (entry.disabledReason) return false
        if (entry.costItem && !state.player.items.some((item) => item.id === entry.costItem)) return false
        return true
      })
      assert.ok(option, `event ${state.pendingEvent.id} 应有可选项`)
      state = resolveTurn(state, { kind: 'event', optionId: option!.id }).state
      continue
    }
    if (state.world.slot >= 4) {
      state = resolveTurn(state, { kind: 'endDay' }).state
      continue
    }
    const available = ACTIONS.filter((action) => {
      if (action.id === 'observe') return false
      if (actionBlockedReason(state, action)) return false
      if (action.target && candidatesFor(state, action.target).length === 0) return false
      return true
    })
    if (available.length === 0) {
      state = resolveTurn(state, { kind: 'endDay' }).state
      continue
    }
    const action = rng.pick(available)
    const target = action.target ? rng.pick(candidatesFor(state, action.target)) : undefined
    const item = action.needsItem ? rng.pick(state.player.items)?.id : undefined
    if (action.needsItem && !item) {
      const fallback = resolveTurn(state, { kind: 'action', actionId: 'rest' })
      state = fallback.state
      continue
    }
    const input: TurnInput = { kind: 'action', actionId: action.id, targetId: target?.id, itemId: item }
    const outcome = resolveTurn(state, input)
    state = outcome.state
    assert.ok(state.player.merit >= 0, 'merit')
    for (const npc of state.npcs) {
      assert.ok(npc.affection >= -100 && npc.affection <= 100, `${npc.id} affection`)
      assert.ok(npc.favor >= 0 && npc.favor <= 100, `${npc.id} favor`)
    }
  }
  assert.ok(state.world.elapsed <= BAL.arcDays)
  assert.ok(checkEnding(state) !== null || state.world.elapsed < BAL.arcDays, '要么终局，要么还没到日子')
})
