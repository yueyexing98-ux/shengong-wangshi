import type { ChatMessage, GameState, SettingsState } from '../types'
import { ACTIONS, actionBlockedReason, candidatesFor } from '../engine/data/actions'
import { LOCATION_BY_ID } from '../engine/data/locations'
import { ITEM_BY_ID } from '../engine/data/items'
import { playerTitle } from '../engine/data/ranks'
import { STATUS_BY_ID } from '../engine/data/statuses'
import { dateLabel, slotName } from '../engine/state'
import { Rng, turnSeed } from '../engine/rng'
import { localPage } from '../story/worldbook'
import { followups } from '../engine/followups'
import { householdScenes, timelyActions, habits } from '../engine/household'
import { inspectRole } from '../engine/roleCheck'
import { runModule } from './modules'

export type Idea = {
  actionId: string; targetId?: string; itemId?: string
  title: string; reason: string; intent: string
}

export function opportunities(state: GameState) {
  const gifts = state.player.items.filter(s => s.qty > 0 && ITEM_BY_ID[s.id]?.gift > 0)
    .map(s => ({ id: s.id, name: ITEM_BY_ID[s.id].name }))
  const place = LOCATION_BY_ID[state.world.locationId]
  if (state.pendingEvent || state.ending) return []
  return ACTIONS.flatMap(def => {
    if (actionBlockedReason(state, def) || (def.needsItem && !gifts.length)) return []
    if (def.id === 'greet' && state.world.slot !== 0) return []
    if ((def.id === 'garden' || def.id === 'visit') && state.world.slot >= 3) return []
    const people = def.target ? candidatesFor(state, def.target)
      .filter(n => n.met && (def.id === 'correspond' || n.role !== 'outside'))
      .map(n => ({ id:n.id, name:n.name, title:n.title, affection:n.affection, trust:n.trust, nearby:place?.npcs.includes(n.id) })) : []
    if (def.target && !people.length) return []
    return [{ id:def.id, name:def.name, cost:def.cost.silver || 0, about:def.blurb, nearby:place?.actions.includes(def.id),
      people, gifts: def.needsItem ? gifts : [] }]
  })
}

function clean(value: unknown, length: number) {
  return typeof value === 'string' && value.trim().length <= length && !/[\n<>{}]/.test(value) ? value.trim() : ''
}

export function readIdeas(state: GameState, input: unknown): Idea[] {
  const options = opportunities(state)
  const seen = new Set<string>()
  const ideas: Idea[] = []
  if (!Array.isArray(input)) return []
  const hidden = state.npcs.filter(n => !n.met || !n.alive || !n.present).map(n => n.name).filter(n => n.length >= 2)
  for (const row of input) {
    const def = options.find(o => o.id === row?.actionId)
    if (!def || seen.has(def.id)) continue
    const target = def.people.find(n => n.id === row.targetId)
    const gift = def.gifts.find(item => item.id === row.itemId)
    if ((def.people.length || row.targetId) && !target || (def.gifts.length || row.itemId) && !gift) continue
    const title = clean(row.title, 26), reason = clean(row.reason, 70), intent = clean(row.intent, 110)
    if (!title || !reason || !intent || hidden.some(name => (title+reason+intent).includes(name))) continue
    const reading=inspectRole(state,intent)
    if('issue' in reading || (reading.actionId && reading.actionId!==def.id)
      || (target && reading.targetId && target.id!==reading.targetId)
      || (gift && reading.itemId && gift.id!==reading.itemId))continue
    if (ideas.some(i => i.title === title || i.intent === intent)) continue
    seen.add(def.id)
    ideas.push({ actionId: def.id, targetId: target?.id, itemId: gift?.id, title, reason, intent })
    if (ideas.length === 4) break
  }
  return ideas
}

export function localIdeas(state: GameState, version: number, avoid: string[] = []): Idea[] {
  const { player:p, world:w } = state
  const rng = new Rng(turnSeed(state.meta.seed, state.meta.turn, 'ideas:' + w.locationId + ':' + version))
  const last = state.log.at(-1)?.label ?? ''
  const weight: Record<string,number> = {
    greet: 4, medicine: p.statuses.some(s => s.until > w.elapsed && /cold|sickly|injured/.test(s.id)) ? 12 : 0,
    rest: p.suspicion > 40 ? 10 : -1, family: p.silver < 60 ? 6 : 0, perform: p.stats6.craft >= 10 ? 2 : 0,
    investigate: /账|份例/.test(last) ? 7 : 0, observe: w.slot >= 3 ? 3 : -1,
    study: /雨|雪/.test(w.weather) ? 4 : 0, garden: w.slot < 2 && !/雨|雪/.test(w.weather) ? 2 : 0,
    correspond: 2, audience: 3, plot: -4,
    clarify: p.statuses.some(s=>s.id==='rumor'&&s.until>w.elapsed)?14:p.suspicion>=25?8:0,
    transcribe: p.silver<30?11:-2, embroider: p.items.some(i=>i.qty>0&&ITEM_BY_ID[i.id]?.gift>0)?0:5,
  }
  for (const id of timelyActions(w.slot)) weight[id]=(weight[id]??0)+5
  return opportunities(state).map(o => {
    const target = rng.pick(o.people.filter(n => n.nearby)) ?? rng.pick(o.people)
    const gift = rng.pick(o.gifts)
    const title = o.name + (target ? ' · ' + target.title : '')
    const priority = (avoid.includes(title) ? -20 : 0) + rng.next() * 7 + (o.nearby || target?.nearby ? 5 : 0) + (weight[o.id] ?? 0) - (last.includes(o.name) ? 9 : 0)
    const reason = o.nearby ? w.location + '就能办这件事。' : target?.nearby ? target.title + '就在此处。'
      : o.id === 'rest' && p.suspicion > 40 ? '近日盯着你的人多，歇一歇也能减些嫌疑。' : o.about
    return { priority, actionId: o.id, targetId: target?.id, itemId: gift?.id, title, reason, intent: '' }
  }).sort((a,b) => b.priority - a.priority).slice(0,3)
}

const prompt = '为《深宫往事》当前这一幕推演三种不同去向。先看原文末尾有什么事还没办完，再核对时辰、天气、地点、位分、特长、银两和交情。三项各有用处，可有跟进，也可有回避。标题写动作和对象，理由只点眼下最有关的一件事。远处只能托话或先动身。别复述菜单、补造人物或承诺结果。具体做法由你构思，每项必须匹配一个不同的可用行动。若该项 people 或 gifts 非空必须选对应列表中的一个 id，否则填 null。只用可见人物。输出 {"ideas":[{"actionId":"可用行动id","targetId":null,"itemId":null,"title":"具体短标题，12字内","reason":"此时此地为何合适，30字内","intent":"用玩家第一人称写这一步实际要做的事，含人物或物品名，55字内"}]}。不要输出判定、数值或成败。'

export function actionIdeas(state: GameState, chat: ChatMessage[], settings: SettingsState, version: number, avoid: string[], signal: AbortSignal) {
  const { player: p, world: w } = state
  const data = {
    当地风土: localPage(w.locationId)?.content.slice(0,400),
    起居:[habits[state.household?.habit??'usual'],householdScenes(state)[w.slot],timelyActions(w.slot)],
    处理事务可续办: followups(state).map(row=>row.label),
    时地: [dateLabel(w), slotName(w), w.season, w.weather, w.location, LOCATION_BY_ID[w.locationId]?.desc],
    玩家: [p.name, playerTitle(p), p.creation?.originName, p.creation?.skillName, p.stats6, '银两'+p.silver, '嫌疑'+p.suspicion,
      p.statuses.filter(s => s.until > w.elapsed).map(s => STATUS_BY_ID[s.id]?.name)],
    经历:[p.creation?.talentName, p.creation?.difficultyName, p.pregnancy ? '有孕' : '', p.children.map(c=>c.gender)],
    近况: chat.filter(m => m.role !== 'system' || m.variant === 'opening').slice(-5).map(m=>m.content.split('（尚未配置模型')[0].slice(-540)),
    旧事: settings.longMemory ? state.story.digest?.text : undefined, 宫中动向: state.story.current?.text,
    最近公开见闻仅作背景:(state.story.issues?.at(-1)??state.story.special)?.reports,
    可用行动: opportunities(state), 避免重复: avoid,
  }
  return runModule({ key: 'actions', settings, signal, system: prompt, data, local: localIdeas(state,version,avoid),
    read: result => {
      const ideas = readIdeas(state, result.ideas)
      if (!ideas.length) throw new Error('没有可执行行动')
      return ideas
    }, description: ideas => w.location + ' · ' + slotName(w) + ' · ' + ideas.length + ' 条可行建议' })
}
