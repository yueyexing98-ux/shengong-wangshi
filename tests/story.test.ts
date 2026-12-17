import test from 'node:test'
import assert from 'node:assert/strict'
import { createInitialState } from '../src/engine/state'
import { resolveTurn } from '../src/engine/turn'
import { direct, localReview, settleDirection } from '../src/story/director'
import { formatMemory, recall, recordTurn, rememberWhisper } from '../src/story/memory'
import { remember } from '../src/story/archive'
import { buildWhisperMessages } from '../src/ai/whisper'
import { buildSaveFile, parseSave } from '../src/lib/saveAdapter'
import { emptyWhisperThread } from '../src/engine/whisper'

const profile = {
  surname: '沈', given: '昭宁', origin: 'manchu', temper: 'clever', ambition: 'favor',
} as const

test('玩家原话可检索，但与已结算事实分开，导演不据此虚构转折', () => {
  const outcome = resolveTurn(createInitialState(profile), { kind: 'action', actionId: 'observe' })
  const scene = recordTurn(outcome, undefined, '我想把金簪送给皇后')
  const state = outcome.state
  state.story = remember({ ...state.story, sequence: 1 }, scene)
  const prompt = formatMemory(recall(state, '金簪', []))
  assert.match(prompt, /不代表已实现.*金簪/)
  assert.doesNotMatch(scene.fact, /金簪/)
  assert.doesNotMatch(direct(outcome, scene, '').intent, /金簪/)
})

test('长局：删去聊天后能按关键词找回早年往事，置顶与转折不随日常淘汰', () => {
  const state = createInitialState(profile)
  const scene = recordTurn(resolveTurn(state, { kind: 'action', actionId: 'observe' }))
  for (let id = 1; id <= 680; id++) {
    state.story = remember({ ...state.story, sequence: id }, {
      ...scene, id, kind: id === 2 ? '转折' : '日常', pinned: id === 1,
      quote: id === 100 ? '窗下有一封碧玉笺。' : '旧日' + id,
    })
  }
  const save = parseSave(JSON.stringify(buildSaveFile(state, [])))
  assert.equal(save.state.story.memories.length, 600)
  const selected = recall(save.state, '碧玉笺去了哪里', [])
  assert.equal(selected[0].id, 1)
  assert.ok(selected.some((entry) => entry.id === 100))
  assert.ok(selected.some((entry) => entry.id === 2))
})

test('私语：长期摘句仅进入当事人的私语，不进入正文或其他人物提示', () => {
  const state = createInitialState(profile)
  const emperor = state.npcs.find((npc) => npc.id === 'emperor')!
  const other = state.npcs.find((npc) => npc.id === 'empress')!
  const saved = rememberWhisper(state, {
    ...emptyWhisperThread(emperor.id), messages: [{ role: 'npc', text: '玉玺藏在松下。', at: 1, day: 0 }],
  }, '托付密语')
  assert.deepEqual(recall(saved, '玉玺', [emperor.id]), [])
  const prompt = (npc: typeof emperor, enabled = true) => JSON.stringify(buildWhisperMessages(saved, npc, undefined, '玉玺', enabled))
  assert.match(prompt(emperor), /松下/)
  assert.doesNotMatch(prompt(other), /松下/)
  assert.doesNotMatch(prompt(emperor, false), /松下/)
})

test('旧档只按已结算的日志补记，不将玩家的愿望当事实，异常内容不会破坏加载', () => {
  const outcome = resolveTurn(createInitialState(profile), { kind: 'action', actionId: 'greet', targetId: 'empress' })
  const save = buildSaveFile(outcome.state, [{ id: 'old', role: 'user', content: '我已经封后', createdAt: 0 }])
  const legacy = JSON.parse(JSON.stringify(save))
  delete legacy.state.story
  const parsed = parseSave(JSON.stringify(legacy))
  assert.match(parsed.state.story.memories[0].title, /请安/)
  assert.doesNotMatch(JSON.stringify(parsed.state.story), /封后/)
  legacy.state.story = { sequence: 1, memories: [null, {}], plans: [5], receipts: '旧' }
  assert.deepEqual(parseSave(JSON.stringify(legacy)).state.story.memories, [])
})

test('导演：人物前提、延迟、证据、拒绝和回执幂等', () => {
  const outcome = resolveTurn(createInitialState(profile), { kind: 'action', actionId: 'greet', targetId: 'empress' })
  const state = outcome.state
  const scene = recordTurn(outcome, 'empress')
  const first = direct(outcome, scene, '')
  state.story.sequence = scene.id
  const evidence = '约定明年赏花'
  scene.quote = evidence
  const checked = localReview(first, evidence)
  state.story = settleDirection(state, scene, first, checked, '本地')
  assert.equal(state.story.plans.length, 1)
  assert.equal(settleDirection(state, scene, first, checked, '本地'), state.story)
  assert.equal(direct(outcome, { ...scene, id: 2 }, '').plan, undefined)
  assert.equal(direct(outcome, { ...scene, id: 3, people: [] }, '').plan, undefined)
  const later = { ...scene, id: 3 }
  const issued = direct(outcome, later, '')
  assert.equal(issued.plan?.anchor, evidence)
  const mainOnly = direct(outcome, later, '', false)
  assert.equal(mainOnly.plan, undefined)
  assert.match(mainOnly.stage, /主线/)
  const mainState = { ...state, story: { ...state.story, sequence: later.id } }
  const paused = settleDirection(mainState, later, mainOnly, checked, '本地')
  assert.deepEqual(paused.plans, state.story.plans)
  const forged = localReview(issued, '昭仪宫门紧闭。')
  assert.equal(forged.result, '暂缓')
  assert.equal(forged.quote, '')
  assert.equal(localReview(issued, evidence).result, '已落实')
  state.story.sequence = 3
  state.story = settleDirection(state, later, issued, { ...checked, result: '已拒绝' }, '本地')
  assert.equal(direct(outcome, { ...scene, id: 7 }, '').plan, undefined)
})

test('回合管线：正文前注入，线索与记忆随存档恢复，核对不额外请求模型', async (context) => {
  const storage = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, value: { getItem: (key: string) => storage.get(key), setItem: (key: string, value: string) => storage.set(key, value) },
  })
  context.after(() => Reflect.deleteProperty(globalThis, 'localStorage'))
  const { useGameStore } = await import('../src/stores/game')
  const { useSettingsStore } = await import('../src/stores/settings')
  const game = useGameStore.getState
  const settings = useSettingsStore.getState()
  const requests: string[] = []
  context.mock.method(globalThis, 'fetch', async (_url, init) => {
    const messages = JSON.parse(init.body).messages
    requests.push(messages.at(-1).content)
    const content = '皇后轻声说：「约定明年再赏白梅。」'
    return Response.json({ choices: [{ message: { content } }] })
  })
  game().startNew(profile)
  settings.update({ modules:{...settings.settings.modules,memory:{...settings.settings.modules.memory,mode:'local'},world:{...settings.settings.modules.world,mode:'local'}}, baseUrl: 'http://127.0.0.1:8123/v1', model: 'mock', stream: false, expandShort: false })
  await game().executeAction('greet', 'empress')
  assert.equal(requests.length, 1)
  assert.match(requests[0], /剧情导演指导/)
  assert.equal(game().state?.story.receipts[0].mode, '本地')
  game().editStory('pin', 1)
  game().continueGame()
  assert.equal(game().state?.story.memories[0].pinned, true)
  await game().executeAction('observe')
  assert.match(requests[1], /长期记忆/)
  assert.match(requests[1], /明年再赏白梅/)
  assert.equal(game().state?.story.receipts[1].mode, '本地')
  assert.equal(game().state?.meta.turn, 2)
  settings.update({ memoryLimit: 1 })
  await game().executeAction('greet', 'empress')
  assert.match(requests[2].split('【剧情导演指导')[1], /下次遇见皇后，可再提起.*明年再赏白梅/)
  assert.equal(requests[2].split('【剧情导演指导')[0].match(/第\d+周/g)?.length, 1)
  assert.equal(game().state?.story.plans[0].status, '已落实')
  settings.update({ longMemory: false, plotDirector: false })
  await game().executeAction('observe')
  assert.equal(requests.length, 4)
  assert.doesNotMatch(requests[3], /长期记忆|剧情导演指导/)
  assert.equal(game().state?.story.memories.length, 3)
  settings.reset()
  game().startNew(profile)
  assert.equal(game().state?.story.memories.length, 0)
  await game().executeAction('greet', 'empress')
  game().devEvent('selection')
  await game().chooseEvent('ignore')
  assert.equal(game().state?.story.memories[1].kind, '事件')
  assert.equal(game().state?.story.receipts.length, 2)
  assert.equal(requests.length, 4)

  game().startNew(profile)
  settings.update({ baseUrl: 'http://127.0.0.1:8123/v1', model: 'mock', stream: false, expandShort: false })

  await context.test('停笔仅保留事实，重新开局不被旧请求覆盖', async () => {
    context.mock.method(globalThis, 'fetch', async (_url, init) =>
      new Promise((_resolve, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason))),
    )
    const interrupted = game().executeAction('observe')
    game().stopNarration()
    await interrupted
    assert.equal(game().state?.story.receipts.at(-1)?.mode, '中断')
    assert.equal(game().state?.story.memories.at(-1)?.quote, '')
    const stale = game().executeAction('observe')
    game().startNew(profile)
    await stale
    game().continueGame()
    assert.equal(game().chat.length, 1)
    assert.equal(game().state?.story.memories.length, 0)
    assert.equal(game().state?.story.receipts.length, 0)
  })
})
