import type { GameState, TurnOutcome } from '../types'
import type { Memory, Plan, PlanStatus, Receipt, StoryArchive } from './archive'
import { AMBITION_BY_ID } from '../engine/data/origins'
import { BAL } from '../engine/data/balance'

export interface Direction {
  hooks: boolean
  stage: string
  intent: string
  cue: string
  plan?: Plan
}

export interface Review {
  quote: string
  result: PlanStatus
  evidence: string
}

export function chapter(state: GameState): string {
  const week = Math.floor(state.world.elapsed / 7) + 1
  if (state.ending) return '尾声 · 入宫以来'
  if (week >= BAL.arcWeeks - 9) return '将别 · 还有哪些心愿未了'
  if (week >= 61 || state.player.flags.authority) return '取舍 · 旧人情与眼前事'
  if (week >= 15 || state.player.children.length) return '往来 · 有事可以托付谁'
  return '初进宫 · 先认门，再认人'
}

export function mainThread(state: GameState): string {
  const { player, npcs } = state
  const emperor = npcs.find((npc) => npc.id === 'emperor')
  const allies = npcs.filter((npc) => npc.met && npc.present && npc.alive && npc.trust >= 10)
  const themes = {
    favor: !emperor?.met ? '还未见过陛下，哪儿能打听到他的起居？'
      : emperor.affection >= 45 ? '陛下常惦记你，身边的人待你可还跟从前一样？' : '见过陛下了，该怎样再见一面？',
    power: player.flags.authority ? '如今管着宫务，熟人来求情时怎么办？'
      : allies.length ? '有人肯帮你，欠下的人情打算怎么还？' : '初来乍到，先找个办事可靠的人',
    love: player.flags.secret_affair ? '私下有了牵挂，当着人仍须守礼'
      : allies.length ? '彼此说得上话了，还想再近一步吗？' : '先慢慢相识，看同谁说话最自在',
    freedom: state.counters.eventsSeen ? '上次自己拿的主意，如今还合心意吗？' : '宫规虽多，先挑一件能自己做主的事',
    survive: player.statuses.some((status) => status.id === 'rumor') ? '闲话还在传，该出面澄清，还是先避几日？'
      : '顾好衣食起居，少卷入旁人的争端',
  }
  return AMBITION_BY_ID[player.ambition].name + ' · ' + themes[player.ambition]
}

export function isOpen(plan: Plan): boolean {
  return ['待机', '暂缓', '部分落实'].includes(plan.status)
}

function available(state: GameState, plan: Plan): boolean {
  return !plan.actor || state.npcs.some((npc) => npc.id === plan.actor && npc.alive && npc.present)
}

export function direct(outcome: TurnOutcome, scene: Memory, playerLine: string, hooks = true): Direction {
  const { state, facts } = outcome
  const candidates = state.story.plans.filter((plan) =>
    isOpen(plan) && plan.next <= scene.id && available(state, plan)
    && (plan.attempts < 3 || playerLine.includes(plan.anchor))
    && (plan.actor ? scene.people.includes(plan.actor) : plan.location === scene.location || playerLine.includes(plan.anchor)),
  )
  const priority = (plan: Plan) => (playerLine.includes(plan.anchor) ? 12 : 0)
    + (plan.actor ? 5 : 0) + (plan.status === '部分落实' ? 3 : 0) - plan.attempts
  const plan = hooks ? candidates.sort((left, right) => priority(right) - priority(left))[0] : undefined
  const focus = state.ending ? '只收束已经发生的事，不许续写结局'
    : scene.kind === '转折' ? '写清这一变故最先影响了谁，哪件事从此不同'
    : scene.kind === '事件' ? '交代玩家选择造成的眼前后果，不代选下一步'
    : scene.kind === '六宫' ? '只通过已有的消息呈现六宫动静，不补写幕后动机'
    : facts.tone === 'bad' ? '写清受挫之处，给玩家留退路'
    : state.player.pregnancy ? '照应眼下的身体处境，未公开的消息不可传开'
    : '只写这一回亲历的事，不替人解释用意'
  return {
    stage: chapter(state) + '。主线：' + mainThread(state), plan, hooks,
    cue: facts.court?.[0] ?? facts.lines.find((line) => line.length >= 6) ?? facts.headline,
    intent: focus + '：' + facts.headline + (plan ? '。若合情理，' + plan.intent : ''),
  }
}

export function formatDirection(direction?: Direction): string {
  if (!direction) return ''
  return [
    '【剧情导演指导｜仅为写作意图，不是事实】' + direction.stage,
    direction.intent,
    '以本轮事实和玩家选择为准。旧事若与眼前无关就先搁下，玩家拒绝便停。人物只知道亲历或听说过的事。不要把这些提示写进正文。',
  ].join('\n')
}

export function localReview(direction: Direction, text: string): Review {
  const cue = direction.plan?.anchor ?? direction.cue
  const evidence = cue.length >= 4 && text.includes(cue) ? cue : ''
  return { evidence, result: evidence ? '已落实' : '暂缓', quote: '' }
}

function propose(scene: Memory, state: GameState): Plan | undefined {
  if (state.ending || state.world.elapsed >= (BAL.arcWeeks - 10) * 7) return
  const promise = /约定|答应|许诺|别忘|来日|下回|改日|来信|信物|嘱咐|秘密/.test(scene.quote)
  const actor = scene.people.find((id) => state.npcs.some((npc) => npc.id === id && npc.met && npc.present && npc.alive)) ?? ''
  if (!promise && !actor && scene.kind === '日常') return
  const anchor = (promise ? scene.quote : scene.kind === '六宫' ? scene.fact.slice(-80) : scene.title)
  if (!anchor) return
  const who = state.npcs.find((npc) => npc.id === actor)?.title
  const method = scene.kind === '六宫' ? '看看这事后来如何' : ''
  const intent = (who ? '下次遇见' + who : '下次到这里') + '，可再提起「' + anchor + '」' + (method ? '，' + method : '')
  return { id: scene.id, intent, anchor, actor, location: scene.location, status: '待机', attempts: 0, next: scene.id + 2 }
}

export function settleDirection(
  state: GameState, scene: Memory, direction: Direction, review: Review, mode: Receipt['mode'],
): StoryArchive {
  const book = state.story
  if (book.sequence !== scene.id || book.receipts.some((item) => item.id === scene.id)) return book
  const receipt: Receipt = {
    id: scene.id, stage: direction.stage, intent: direction.intent, mode,
    evidence: review.evidence, result: review.result,
  }
  const plans = book.plans.map((plan): Plan => {
    if (!isOpen(plan)) return plan
    if (!available(state, plan) || (state.ending && plan.id !== direction.plan?.id)) return { ...plan, status: '失效' }
    if (plan.id !== direction.plan?.id) return plan
    return { ...plan, attempts: plan.attempts + 1, status: review.result, next: scene.id + 3 }
  })
  const candidate = direction.hooks ? propose(scene, state) : undefined
  if (candidate && !plans.some((plan) => plan.actor === candidate.actor &&
    (plan.anchor === candidate.anchor || (isOpen(plan) && plan.attempts < 3)))) {
    plans.push(candidate)
  }
  if (plans.length > 32) {
    const closed = plans.findIndex((plan) => !isOpen(plan))
    plans.splice(Math.max(0, closed), 1)
  }
  return { ...book, plans, receipts: [...book.receipts, receipt].slice(-60) }
}
