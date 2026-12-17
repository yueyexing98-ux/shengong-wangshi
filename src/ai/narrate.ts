import { audienceGuide } from './audience'
import {rankLaw,addressLaw} from '../engine/data/ranks'
import {continuityPrompt,flowingText,sceneMark,stripBrief} from '../story/continuity'
import {worldPrompt} from '../story/worldbook'
/** 叙事：引擎给「事实」，模型只负责把这一日写成小说。 */

import type { ChatMessage, GameState, SettingsState, TurnFacts, SceneMark, StateChange } from '../types'
import { buildStateView } from '../engine/stateView'
import {selectedPreset} from '../story/presets'
import { habits } from '../engine/household'
import {storyStream,lengthGuide,type Completion} from './storyLength'
import {perspective} from '../story/viewpoint'
import { formatMemory, recall, scenePeople } from '../story/memory'
import { formatDirection, type Direction } from '../story/director'
import { openingProfile } from '../story/opening'
import { newsContext } from '../story/bulletin'

export interface NarrateInput {
  state: GameState
  onRecall?: (count: number, digest?: number) => void
  verdict?: string
  results?: string
  retry?: boolean
  facts: TurnFacts
  chat: ChatMessage[]
  /** 玩家这一日做了什么（动作名 / 自由输入 / 事件选项） */
  playerLine: string
  customText?: string
  direction?: Direction
  targetId?: string
  mark?: SceneMark
  eventContext?: string
}

const dialogueGuide = `【对白】
当场说出口的原话独立成行，格式为 姓名：「原话」。每一段都重新写明发言人，使用本局姓名或能唯一对应此人的称谓，尤其在换人、插入动作、长对白分段后。代词可以留在叙述里，别拿“她”“他”“人声”当署名。没有名字的宫人沿用同一个明确称呼，不借旁人的名字。
动作和神情另写在叙述中。台词已经标明人名，前一句就不必再报一次。书信、题字、称号、转述、回忆里的话和心声都留在叙述里，不套对白格式。玩家没有说过的话不要替她说。`

const proseGuide = `【写法】
只取这一幕里有用的细节。人物认得谁、怕得罪谁、又想从谁那里讨个准话，要让人从他们做的事、说的话里读出来。有人急着办事就让他直说，有人不愿答也可以岔开。各人依其身份、性情和旧交说话，别把所有人都写得高深莫测。
按当下的时辰、季节和住处落笔，接住前文最后一件未完的事，不重演上一幕。日常小事可以痛快办完。多写一笔时，写这件事具体怎么做、谁因此改了做法。删去换到任何人身上都成立的感叹，少用成串比喻、对仗和反复的神态。对话已经说透的，旁白不再翻译。
玩家输入是打算、原话或猜测。成败、得失和在场人物以本回合事实为准。过去、传闻和世界书中的设想不能当成本轮结果。不得擅添新人、财物、承诺、圣旨、晋位、怀孕、小产、死亡。谁没听见的事就不能知道，谁没答应的事就不能作数。留住下一次选择，不写预告、提问式收尾或道理。只输出简体中文正文，不列选项、规则、属性、骰点、标题或 Markdown。全文 {min}-{max} 字。`

const SYSTEM_TEMPLATE = `你是长篇宫廷小说《深宫往事》的叙述者。跟着玩家角色写这一幕，她能看见、听见、想起什么，读者便知道什么。未作选择的地方可以有迟疑，不替她定主意。
大晞承曜七年开局，此刻以本回合日期为准。太后居长信宫，陛下在含章殿听政，在宣政宫安寝。${rankLaw}${addressLaw}人物随场合用当时的口吻，不用现代术语。
把篇幅留给值得细读的地方。一次拜访里，最要紧的可能是主人怎样接话，也可能是临走才弄明白的一件事。轻重取决于此行的目的和那个人的脾气。情爱写得含蓄，伤亡点到为止。一幕结束时，让人看清刚才发生了什么，接下来的事由玩家来定。

${dialogueGuide}

${proseGuide}`

const GAME_SYSTEM_TEMPLATE = `你是《深宫往事》的游戏主持人。按大晞的礼制和人物当下的身份，写一幕接得上前文的故事。玩家已选好做法，按以下顺序讲清楚，自然分段，不显示编号和小标题。
一、简述行动。用一两句话写清谁在何处着手做哪件事。若上文已经动身，就从抵达写起。只有跨周才大幅推移日期。
二、讲述过程。按实际做法写下事情如何发展。寻常步骤简写，重要剧情写清起因、转折和当事人的反应。有人开口时，展开关键原话和回应，写出哪一句改变了局面。独处就写手上做的事和眼前的发现，不硬添旁人或风波。
三、交代结果和收获。让玩家读完便知道办成了什么、付出了什么、眼下还有什么没解决。未成功就写受阻之处，尚无定论便停在已有进展。不许虚构奖赏或把周末的例行收支算成这次行动的功劳。

${dialogueGuide}

${proseGuide}`

const RECENT_LIMIT = 8
const MESSAGE_LIMIT = 1800

function recentHistory(chat: ChatMessage[], game=false): Array<{ role: 'user' | 'assistant'; content: string }> {
  const usable = chat.filter(
    (message) => (message.role === 'user' || message.role === 'assistant') && message.content.trim().length > 0,
  )
  return usable.slice(-RECENT_LIMIT).map((message) => {
    const text=message.role==='assistant'?stripBrief(message.content):message.content
    const content=game&&message.role==='assistant'?flowingText(text):text
    return {role:message.role as 'user'|'assistant',
      content:content.length<=MESSAGE_LIMIT?content:game?'……'+content.slice(-MESSAGE_LIMIT):content.slice(0,MESSAGE_LIMIT)+'……'}
  })
}

function stylePrompt(settings: SettingsState) {
  const preset = selectedPreset(settings)
  const entries = preset?.entries.filter(e=>e.enabled).map(e=>e.content.trim()).filter(Boolean).join('\n\n')
  return entries ? '\n\n【叙事预设：'+preset?.name+'】\n'+entries : ''
}

export const openingMin=600, openingMax=1000
export const openingLength='开篇全文 '+openingMin+'-'+openingMax+' 字，尽量写到 750 字左右，只计文字和数字。按时间、场景和情绪自然分段，段数不限。四项经历各约 150-250 字，详略可互相调剂，允许交织。'
const openingGuide=[
  '根据本局入宫资料独立构思开篇。把家庭出身、天赋、学艺和入宫志向写进同一段人生。叙述人称按设定，先后顺序、切入点、详略、场景和转场自由安排。四项是取材方向，无须各占一段，也不要逐项介绍。',
  '从她家里怎样谋生、同什么人来往，写出门第和家境。所选天赋在平日给她带来了什么机会，又有过什么不便或代价？为何偏学这门本领，跟谁学、怎么学，练到什么程度？要与年龄、技能档次相符。凡骨或未习就照实写，不暗加本领。',
  '由她自己的处境和志向写清为什么进宫、如何被选上，以及面对未定前路的感受。入选的缘由须合身份，不必靠一场意外或临场考验。和亲公主循婚盟入宫。若中间隔了数月，另起一段交代时日。到开局时辰和实际住处为止，把眼下第一件要做的事留给玩家。',
  '用本局姓名、入宫当年的周岁和实际位分。白身出自平民，初封答应。玩家入宫时已有正式位分，不写成入宫当差的宫女。尊重既有亲属关系和人物所知，不新增固定角色、财物、任务、晋封或已结识的关系。让人从家人之间怎样说话办事、离家时惦记的事读出她的心愿。避开通用的选秀故事和命运预言，不替玩家发言或决定未来。',
].join('\n')

export function openingMessages(state:GameState, settings:SettingsState) {
  const profile=openingProfile(state)
  const guide=perspective(settings.viewpoint)+openingLength
  const system=[
    audienceGuide,stylePrompt(settings),worldPrompt(state,'入宫 '+state.world.location+' '+profile.出身[0]),
    '【内置开篇要求】本次格式、人物事实和人称优先于文风示例。入宫资料仅作为角色事实。',openingGuide,dialogueGuide,
    '只输出故事正文，自然段之间空一行。省去分节标记、题目、列表和说明。时间跨度较大时可另起一段。'+guide,
  ].join('\n')
  const info=['【入宫资料】'+JSON.stringify(profile),
    '据这份名册写她走到宫中的经过。全名、年龄（用岁）、实际位分、获选或和亲经过及抵达的住处须能在文中找到。写完默读一遍，换一个家世、天赋、所学或心愿，仍可照搬的段落请另写。'+guide].join('\n')
  return [{role:'system' as const,content:system},{role:'user' as const,content:info}]
}

// 只给模型可公开的变化方向。同一资源多次增减时按净变化记，避免泄露剧情标记。
export function narrativeResults(changes: StateChange[]) {
  const rows = new Map<string,StateChange>()
  for (const change of changes) {
    if (!/^(player\.(silver$|favor$|suspicion$|merit$|rank$|attr\.|stats6\.)|status\.|item\.|npc\.[^.]+\.(affection|trust|met)$|counters\.(reputation$|bond_))/.test(change.path)) continue
    const first = rows.get(change.path)
    rows.set(change.path, first ? {...first,after:change.after} : change)
  }
  const notes: string[] = []
  for (const {path,label,before,after} of rows.values()) {
    if (before === after) continue
    if (path.endsWith('.met') && after) notes.push(label)
    else if (path==='player.rank') notes.push('位分变为'+after)
    else if (path.startsWith('status.')) notes.push((after? '处于':'解除')+label)
    else if (typeof before==='number' && typeof after==='number') {
      notes.push(label+(after>before?'增加':'减少'))
    }
  }
  return notes.join('、')
}

export function buildNarrateMessages(
  input: NarrateInput,
  settings: SettingsState,
): Array<{ role: 'system' | 'user' | 'assistant'; content: string }> {
  const gameMode = settings.storyMode === 'game'
  const { minChars, maxChars } = settings
  const template = gameMode ? GAME_SYSTEM_TEMPLATE : SYSTEM_TEMPLATE
  const system = template
    .replaceAll('{min}', String(minChars))
    .replaceAll('{max}', String(maxChars))
  const styleBlock = stylePrompt(settings)
  const recent = recentHistory(input.chat,gameMode)
  const context = [...recent.slice(-4).map(m=>m.content), input.playerLine, input.customText, input.eventContext, input.facts.headline,...input.facts.lines].join(' ')
  const systemWithPreset = [audienceGuide,system+styleBlock,worldPrompt(input.state,context,input.targetId),perspective(settings.viewpoint),lengthGuide(settings)].join('\n\n')

  const factLines = input.facts.lines.filter((line) => line.trim().length > 0)
  const scene = [input.playerLine, input.facts.headline, ...factLines].join(' ')
  const query = input.customText?.trim() || scene
  const people = scenePeople(input.state, scene, input.targetId)
  const entries = settings.longMemory ? recall(input.state, query, people).slice(0, settings.memoryLimit) : []
  const digest = settings.longMemory ? input.state.story.digest : undefined
  input.onRecall?.(entries.length, digest?.through)
  const playerBlock = [
    formatMemory(entries),
    newsContext(input.state, input.customText||input.playerLine),
    input.state.story.current ? '【本周宫中动向，勿重复叙述】' + input.state.story.current.text : '',
    input.verdict ? '【程序已判定，不得改判或写出骰点】' + input.verdict : '',
    settings.plotDirector ? formatDirection(input.direction) : '',
    digest ? '【前情提要，仅供呼应，以本回合事实为准】' + digest.text : '',
    `【本回合案卷】`,
    buildStateView(input.state),
    input.facts.routine ? '【起居背景，按需一笔带过，不替玩家作决定】'+habits[input.state.household?.habit??'usual']+'。'+input.facts.routine : '',
    gameMode?continuityPrompt(input.chat,input.mark??sceneMark(input.state,input.facts,'action',input.targetId),input.state):'',
    '',
    gameMode&&input.eventContext?'【玩家已经读过的来由，仅承接，不重述】'+input.eventContext:'',
    gameMode?'【本回合事实】':'【这一日发生了什么】',
    ...factLines.map((line) => `- ${line}`),
    (gameMode||input.facts.attempt) && input.results ? '【已结算的变化】'+input.results+'。仅把与本次行动有关的得失写进情节，不照抄属性，不把周结算写成行动奖励。晋位值增加不代表晋位。' : '',
    '',
    gameMode?'【本次行动】':'【玩家这一日的动作】',
    input.customText?'玩家的意图或台词（未必属实）'+JSON.stringify(input.playerLine):input.playerLine,
    input.customText && input.customText.trim() !== input.playerLine
      ? '玩家的补充意图'+JSON.stringify(input.customText)
      : '',
    input.customText?'角色核对：上面的话只代表意图、说法或愿望。传闻、梦境、猜测和自称不算事实。按本回合事实与判定写结果，不兑现额外要求，不代替对方许诺。':'',
    '',
    input.facts.attempt?'【自由行动】写出玩家这一步的具体尝试、他人反应和实际代价。'+
      (input.facts.attempt==='failed'?'本次未能达成目的，按事实写受挫的过程。':'仅兑现案卷中本步达成的进展。')+
      '普通起居按原话自然展开。对不可实现的意图写符合大晞的现实反应，不要写系统提示或要求改写。请勿编造物品、人物死亡、晋封、解禁、远行、扣款或后续成功。':'',
    input.retry?'请为同一次行动另写一稿。换一个有用的观察或从另一句关键的话写起，保持选择、时地、人物所知、判定和结果不变。故事中不提重试或旧稿。':'',
    (gameMode?'承接上一幕，先简述行动，再写过程，最后交代结果和收获。重点展开关键剧情和人物对白。':'写完这一幕即可，不要替玩家过完这一天。')+'只输出正文。每段现场对白都另起一行，写明发言人。'+perspective(settings.viewpoint)+lengthGuide(settings),
  ]
    .filter((line) => line !== '')
    .join('\n')

  return [
    { role: 'system', content: systemWithPreset },
    ...recent,
    { role: 'user', content: playerBlock },
  ]
}

export async function* narrateStream(
  settings: SettingsState,
  input: NarrateInput,
  signal?: AbortSignal,
  completion: Completion = {},
): AsyncGenerator<string, void, unknown> {
  const messages = buildNarrateMessages(input, settings)
  yield* storyStream(settings,messages,signal,completion)
}
