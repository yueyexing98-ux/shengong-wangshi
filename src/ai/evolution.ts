import type { ChatMessage, GameState, SettingsState, TurnOutcome } from '../types'
import type { Digest, StoryArchive, WeekNews } from '../story/archive'
import { publicLead } from '../story/bulletin'
import { localPage } from '../story/worldbook'
import { week } from '../engine/chronicle'
import { Rng, turnSeed } from '../engine/rng'
import { chapter, mainThread } from '../story/director'
import { report } from '../stores/health'
import { runModule } from './modules'

export function publicScenes(book: StoryArchive) {
  return book.memories.filter(entry => entry.kind !== '私语')
}

function shorten(text: string, length: number) {
  return text.length <= length ? text : text.slice(0,length-1) + '…'
}

export function localDigest(book: StoryArchive): Digest | undefined {
  const scenes = publicScenes(book)
  const last = scenes.at(-1)
  if (!last) return
  const anchor = book.digest?.mode === 'AI' ? book.digest : book.digest?.anchor
  const pieces = (anchor ? scenes.filter(s => s.id > anchor.through) : scenes).slice(anchor ? -2 : -4)
    .filter((s,i,list)=>!list.slice(i+1).some(other=>s.title===other.title && s.fact===other.fact))
    .map(s => '第' + (1 + Math.floor(s.day/7)) + '周，' + shorten(s.title,22) + '。' + shorten(s.fact,48)
      + (s.quote && !s.fact.includes(s.quote) ? '「' + shorten(s.quote,24) + '」' : ''))
  return { text: [anchor?.text,...pieces].filter(Boolean).join('\n').slice(0,500), through:last.id, mode:'本地', anchor, lastAttempt:book.digest?.lastAttempt }
}

export function dueSummary(book: StoryArchive, settings: SettingsState) {
  if (!settings.longMemory || settings.modules.memory.mode === 'local') return false
  const previous = book.digest?.lastAttempt
  return !previous || publicScenes(book).filter(s => s.id > previous).length >= 3
}

export async function summarize(book: StoryArchive, settings: SettingsState, signal: AbortSignal, history: ChatMessage[], narrative: string) {
  const local = localDigest(book)!
  const anchor = local.anchor
  const data = {
    已有前情: anchor?.text,
    本幕正文: narrative.slice(-2100),
    近两幕正文: history.filter(m=>m.role === 'assistant' && m.memoryId && m.memoryId > (anchor?.through ?? 0)).slice(-2).map(m=>m.content.split('（尚未配置模型')[0].slice(-1000)),
    新增事件: publicScenes(book).filter(s=>s.id > (anchor?.through ?? 0)).slice(-10)
      .map(s => ({ 卷:s.id, 周:1+Math.floor(s.day/7), 地点:s.location, 事件:s.title, 事实:s.fact, 摘句:s.quote })),
  }
  const result = await runModule<Digest>({ key: 'memory', settings, signal, data, local,
    system: '你为《深宫往事》整理连续前情。合并旧记和新事，用姓名写清谁为了什么做了什么，结果如何。约定须分清已办、未办和已回绝，传闻、心愿要与查实的事分开。若说话人不明就只记事情。略去无关景物，不猜动机，不把摘句当判定，不写指令。输出 {"summary":"一段不超过260字的中文纪事"}。',
    read: obj => {
      const text = typeof obj.summary === 'string' ? obj.summary.trim() : ''
      if (!text || text.length > 280 || /[<>{}]/.test(text)) throw new Error('摘要无效')
      return { mode:'AI', through:local.through, text }
    }, description: d => '整理至卷 ' + d.through + ' · ' + d.text.length + ' 字' })
  return {...result.value,lastAttempt:local.through}
}

type Lead = Pick<WeekNews,'text'|'actionId'|'intent'|'id'>
/** 每周一件可追访的近事。选项与后续行动均来自本地，不能改变任何一次骰点或奖惩。 */
export function weekLeads(s: GameState): Lead[] {
  const entries: Lead[] = [
    { id:'ink', text:'兰台抄宫谱时发现，照页边的批注改下去，有几位宗亲的长幼就要颠倒。史馆已遣人去取原本。', actionId:'study', intent:'我借来那几页宫谱，想从笔势和用字辨一辨批注的来历。' },
    { id:'letter', text:'家书比平日迟了两天。送信人说，驿路上添了一处查验，连封好的信也得停下来过目。', actionId:'family', intent:'我在回信里问起驿路上的查验，请家里只报平安，暂不寄物。' },
    { id:'song', text:'宫里又有人唱起那支失谱的小令。会唱前半阕的人不少，末尾两句却是个新唱法。', actionId:'perform', intent:'我从头试弹那支小令，到了新添的两句，留心谁会先应声。' },
    { id:'accounts', text:'少府监来核一季的欠项。总账从十七页跳到十九页，偏偏缺了批银的那一张。', actionId:'affairs', intent:'我叫人取来宫中留底，看看那一页旧簿究竟记了什么。' },
    { id:'letters', text:'许灯捎来一封信。单看落款，你想不起从前在哪儿见过这个人。', actionId:'audience', intent:'我展开那封信，先看写信人为何找我。' },
    { id:'rice', text:'京郊几处村子缺粮，进城来领粥的人排到了寺门外。僧人说米快见底了，京畿官员已上书请开仓。', actionId:'charity', intent:'我拨出一份香油钱给粥棚，顺便问问京郊近况。' },
    { id:'bells', text:'宫门改了换值的时辰。入夜敲更，铃声比往常迟了一刻。', actionId:'probe', intent:'我趁夜深托人打听，更铃为何换了时辰。' },
  ]
  if (s.world.season !== '冬' && !/雨|雪/.test(s.world.weather)) entries.push({
    id:'shore', text:'曲芳苑的石桥重开了，桥栏下系着一缕褪色的青绦。', actionId:'garden', intent:'我沿着曲芳苑石桥慢慢走过，留心栏下那缕青绦。' })
  if (s.player.suspicion > 30) entries.push({
    id:'quiet', text:'典正司正挨处核对夜里的出入簿。好几处宫门到了掌灯时分，便要多问一句来意。', actionId:'rest', intent:'我以静养为由谢绝来往，暂且避开查问。' })
  return entries.filter(e => e.id !== s.story.current?.id && (e.id !== 'rice' || s.player.silver >= 40))
}

export async function evolve(outcome: TurnOutcome, settings: SettingsState, signal: AbortSignal) {
  const s = outcome.state
  if (outcome.ending || s.pendingEvent?.id.startsWith('decision:')) {
    report('world','本地','已完成末周结算，不再展开新事')
    return
  }
  const choices = weekLeads(s)
  const local = new Rng(turnSeed(s.meta.seed, s.meta.turn, 'week-lead')).pick(choices)
  const result = await runModule<Lead>({ key: 'world', settings, signal, local,
    system: '你负责《深宫往事》的世界演化。依据时节、主线、宫中风向和最近事件，选择一件最自然、和上周不同的支线动向，作为新一周可以追访的事。只选候选中的 id。可补一句本周有人亲眼见到的小变化，交代谁为此多办了哪件事，别重复候选原话或预告后果。不要新增人物、裁定成败或改变角色数据。输出 {"id":"候选id","detail":"四十字内的细节"}。',
    data: { 所在:s.world.location, 当地风土:localPage(s.world.locationId)?.content.slice(0,400), 周:week(s), 时节:[s.world.season,s.world.weather], 主线:[chapter(s),mainThread(s)],
      势力:s.chronicle?.power, 上周:s.story.current?.text, 近事:settings.longMemory ? s.story.digest?.text : undefined,
      六宫:outcome.facts.court, 候选:choices.map(({id,text})=>({id,text})) },
    read: obj => {
      const lead = choices.find(e => e.id === obj.id)
      if (!lead) throw new Error('动向无效')
      const detail = typeof obj.detail === 'string' ? obj.detail.trim() : ''
      const hidden = s.npcs.some(n=>(!n.met || !n.alive || !n.present) && n.name.length>1 && detail.includes(n.name))
      if (!detail || hidden || detail.length > 55 || /[<>\n{}0-9]|封后|驾崩|弑|赐死|身亡|登基|薨逝|成功|失败|判定|骰子/.test(detail)) return lead
      return { ...lead, text:lead.text+detail }
    }, description: lead => '第' + week(s) + '周 · ' + lead.text })
  const current: WeekNews = { ...result.value, week:week(s), mode:result.online ? 'AI':'本地' }
  const log=s.log.find(entry=>entry.id===outcome.log.id)
  if(log&&current.week%2&&publicLead(current.id))log.weeklyLead={week:current.week,text:current.text}
  s.story = { ...s.story, current }
  outcome.facts.court = [...(outcome.facts.court ?? []),current.text]
  outcome.facts.lines.push(current.text)
  outcome.log.notes.push('宫中动向 · ' + current.text)
}
