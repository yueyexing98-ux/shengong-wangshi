import test from 'node:test'
import assert from 'node:assert/strict'
import { courtLight } from '../src/components/play/CourtLight'
import { advanceWeek, createInitialState, seasonOf } from '../src/engine/state'
import { resolveTurn } from '../src/engine/turn'
import { Rng } from '../src/engine/rng'

const start = () => createInitialState({
  surname: '沈', given: '知意', origin: 'hanlin', temper: 'clever', ambition: 'power', seed: '四时'
})

test('四次行动依次换景，歇下后回到清晨', () => {
  let state = start()
  const watches = [courtLight(state.world).watch]
  for (let i = 0; i < 4; i++) {
    state = resolveTurn(state, { kind: 'action', actionId: 'observe' }).state
    watches.push(courtLight(state.world).watch)
  }
  assert.deepEqual(watches, ['清晨', '正午', '午后', '入夜', '深夜'])
  assert.equal(courtLight(resolveTurn(state, { kind: 'endDay' }).state.world).watch, '清晨')
})

test('四季五时都从世界状态读取，夏夜流萤替代白昼波光', () => {
  const { world } = start()
  const watches = ['清晨', '正午', '午后', '入夜', '深夜']
  const effects = { 春: 'petal', 夏: 'light', 秋: 'maple', 冬: 'frost' }
  for (const season of ['春', '夏', '秋', '冬'] as const) {
    for (const [slot, watch] of watches.entries()) {
      const saved = Object.freeze({ ...world, season, slot, weather: '晴' })
      const effect = season === '夏' && slot >= 3 ? 'firefly' : effects[season]
      assert.deepEqual(courtLight(saved), { watch, sky: 'clear', effect })
    }
  }
})

test('换季和跨年后沿用引擎月份，回到新季清晨', () => {
  const { world } = start()
  const rng = new Rng('宫墙')
  for (const [month, effect] of [[3, 'light'], [6, 'maple'], [9, 'frost'], [12, 'petal']] as const) {
    const next = advanceWeek({ ...world, month, season: seasonOf(month), day: 28, slot: 4 }, rng)
    assert.deepEqual(courtLight({ ...next, weather: '晴' }), { watch: '清晨', sky: 'clear', effect })
  }
})

test('雨雪只显示相应天气，避免同时飘花或飞萤', () => {
  const { world } = start()
  for (const weather of ['微雨', '雷雨', '骤雨', '细雨']) {
    assert.deepEqual(courtLight({ ...world, season: '夏', slot: 3, weather }),
      { watch: '入夜', sky: 'rain', effect: 'rain' })
  }
  assert.deepEqual(courtLight({ ...world, season: '冬', slot: 4, weather: '雪' }),
    { watch: '深夜', sky: 'snow', effect: 'snow' })
  assert.equal(courtLight({ ...world, weather: '阴' }).sky, 'cloud')
})

