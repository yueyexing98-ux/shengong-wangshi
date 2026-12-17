/** 日期、开局状态构造。 */

import type {
  AmbitionId,
  Attributes,
  ChatMessage,
  CreationProfile,
  GameState,
  OriginId,
  Player,
  Season,
  SixStats,
  TemperId,
  World,
  Viewpoint,
} from '../types'
import { AMBITION_BY_ID, BASE_ATTR, BASE_RESOURCES, ORIGIN_BY_ID, TEMPER_BY_ID } from './data/origins'
import {introduceFamily} from './background'
import {freshChronicle} from './chronicle'
import { restoreHousehold } from './household'
import {localOpening} from '../story/opening'
import { buildNpcs } from './data/npcs'
import { clamp } from './data/balance'
import { BAL } from './data/balance'
import { hashString, Rng } from './rng'
import { emptyArchive } from '../story/archive'
import { cnNumber } from './numerals'
import { rankDef,initialResidence } from './data/ranks'
import { derivedStats,freshGrowth } from './progress'
import { defaultStartAge, validStartAge, initialSilver } from './data/creation'

export { cnNumber }

export interface NewGameInput {
  surname: string
  given: string
  portrait?: number
  age?: number
  origin: OriginId
  temper: TemperId
  ambition: AmbitionId
  seed?: string
  creation?: CreationProfile
}

const TITLES = ['瑾', '熹', '令', '舒', '宁', '愉', '瑞', '祺', '和', '玉']

const START_ITEMS: Record<OriginId, Array<{ id: string; qty: number }>> = {
  manchu: [
    { id: 'hairpin', qty: 1 },
    { id: 'sachet', qty: 1 },
  ],
  hanlin: [
    { id: 'sutra', qty: 1 },
    { id: 'rouge', qty: 1 },
  ],
  bondservant: [
    { id: 'letter', qty: 1 },
    { id: 'rouge', qty: 1 },
  ],
  mongol: [
    { id: 'ginseng', qty: 1 },
    { id: 'sachet', qty: 1 },
  ],
  sinner: [
    { id: 'jade_pendant', qty: 1 },
    { id: 'letter', qty: 1 },
  ],
}

const SEASON_BY_MONTH: Record<number, Season> = {
  1: '春',
  2: '春',
  3: '春',
  4: '夏',
  5: '夏',
  6: '夏',
  7: '秋',
  8: '秋',
  9: '秋',
  10: '冬',
  11: '冬',
  12: '冬',
}

const WEATHER: Record<Season, string[]> = {
  春: ['晴', '微雨', '风', '阴', '杏花天'],
  夏: ['晴', '闷热', '雷雨', '骤雨', '溽暑'],
  秋: ['晴', '凉风', '细雨', '霜', '高秋'],
  冬: ['雪', '晴', '朔风', '阴', '寒'],
}

const CN_DAY = [
  '初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十',
  '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十',
  '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十',
]

const CN_MONTH = ['正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '冬月', '腊月']

export function dateLabel(world: World): string {
  return `承曜${cnNumber(world.year)}年${CN_MONTH[world.month - 1] ?? `${world.month}月`}${CN_DAY[world.day - 1] ?? world.day}`
}

export function dateShort(world: World): string {
  return `${CN_MONTH[world.month - 1] ?? `${world.month}月`}${CN_DAY[world.day - 1] ?? world.day}`
}

/** 立春换季：按月份切，够用且不会在剧情里跳季。 */
export function seasonOf(month: number): Season {
  return SEASON_BY_MONTH[month] ?? '春'
}

export function advanceDay(world: World, rng: Rng): World {
  const next: World = { ...world, elapsed: world.elapsed + 1, day: world.day + 1, slot: 0 }
  if (next.day > 30) {
    next.day = 1
    next.month += 1
  }
  if (next.month > 12) {
    next.month = 1
    next.year += 1
  }
  next.season = seasonOf(next.month)
  next.weather = rng.pick(WEATHER[next.season])
  return next
}

/** 四次行动算一周；日期一次推进七天。 */
export function advanceWeek(world: World, rng: Rng): World {
  let next = world
  for (let index = 0; index < 7; index += 1) next = advanceDay(next, rng)
  return { ...next, slot: 0 }
}

export function weekOf(world: World): number {
  return Math.min(BAL.arcWeeks, Math.floor(world.elapsed / 7) + 1)
}

export function seasonWeather(season: Season, rng: Rng): string {
  return rng.pick(WEATHER[season])
}

export const SLOT_NAMES = ['晨', '午', '下午', '夜', '深夜'] as const

export function slotName(world: World): string {
  return SLOT_NAMES[Math.max(0, Math.min(4, world.slot ?? 0))]
}

const WEATHER_LABEL: Record<string, string> = {
  晴: '晴天',
  微雨: '微雨',
  风: '起风',
  阴: '阴天',
  杏花天: '杏花天',
  闷热: '闷热',
  雷雨: '雷雨',
  骤雨: '骤雨',
  溽暑: '溽暑',
  凉风: '凉风',
  细雨: '细雨',
  霜: '有霜',
  高秋: '高秋',
  雪: '落雪',
  朔风: '朔风',
  寒: '寒冷',
}

export function weatherLabel(weather: string): string {
  return WEATHER_LABEL[weather] ?? weather
}

export function seasonLabel(season: Season): string {
  return `${season}季`
}

/** 每四周发一次月例。 */
export function isStipendDay(elapsed: number): boolean {
  return elapsed > 0 && elapsed % BAL.stipendEveryDays === 0
}

export function makeSeed(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

export function makeSaveId(): string {
  return `sg_${Date.now().toString(36)}`
}

export function pickTitle(surname: string, given: string): string {
  const index = hashString(`${surname}${given}`) % TITLES.length
  return TITLES[index]
}

export function fullName(player: Pick<Player, 'surname' | 'given'>): string {
  if (!player.given) return player.surname
  if (player.surname.length > 1) return `${player.surname}·${player.given}`
  return `${player.surname}${player.given}`
}

export const openingResidence=initialResidence

export function createInitialState(input: NewGameInput): GameState {
  const creation = input.creation ? structuredClone(input.creation) : undefined
  const origin = ORIGIN_BY_ID[creation?.legacyOrigin ?? input.origin]
  const temper = TEMPER_BY_ID[input.temper]
  const ambition = AMBITION_BY_ID[input.ambition]

  const attr = {
    appearance: BASE_ATTR.appearance,
    talent: BASE_ATTR.talent,
    scheme: BASE_ATTR.scheme,
    constitution: BASE_ATTR.constitution,
  }
  if (!creation) {
    for (const mod of [origin.mods.attr, temper.mods.attr, ambition.mods.attr]) {
      if (!mod) continue
      attr.appearance += mod.appearance ?? 0
      attr.talent += mod.talent ?? 0
      attr.scheme += mod.scheme ?? 0
      attr.constitution += mod.constitution ?? 0
    }
  }

  const stats6: SixStats = creation
    ? creation.stats6
    : {
        intelligence: clamp(Math.round(attr.talent / 5), 1, 20),
        empathy: clamp(Math.round(attr.appearance / 5), 1, 20),
        finance: clamp(Math.round((BASE_RESOURCES.silver + (origin.mods.silver ?? 0)) / 40), 1, 20),
        politics: clamp(Math.round(attr.scheme / 5), 1, 20),
        craft: clamp(Math.round(attr.talent / 5), 1, 20),
        martial: clamp(Math.round(attr.constitution / 5), 1, 20),
      }

  if (creation) {
    attr.appearance = 40 + (stats6.empathy * 5 - 30) * 0.6 + (stats6.craft * 5 - 30) * 0.3
    attr.talent = (stats6.craft * 5 + stats6.intelligence * 5) / 2
    attr.scheme = stats6.politics * 5
    attr.constitution = stats6.martial * 5
  }

  if(creation&&(creation.originId==='none'||String(creation.rank)==='guannvzi'))creation.rank='daying'
  const rank = creation?.rank ?? origin.rank
  const silver = creation ? initialSilver(creation.silver,creation.unspent) : 0
  const player: Player = {
    name: `${input.surname}${input.given}`,
    surname: input.surname || origin.surname,
    given: input.given || '昭宁',
    portrait: input.portrait??0,
    title: '',
    favor:[0,5,8,12][rankDef(rank).level]??15,
    residence:initialResidence(rank),
    growth:freshGrowth(),
    origin: creation?.legacyOrigin ?? input.origin,
    temper: input.temper,
    ambition: input.ambition,
    age: validStartAge(input.age) ? input.age : defaultStartAge(creation?.originId),
    rank,
    attr: {
      appearance: clamp(attr.appearance, 15, 95),
      talent: clamp(attr.talent, 10, 95),
      scheme: clamp(attr.scheme, 10, 95),
      constitution: clamp(attr.constitution, 15, 95),
    },
    stats6: {
      intelligence: clamp(stats6.intelligence, 1, 20),
      empathy: clamp(stats6.empathy, 1, 20),
      finance: clamp(stats6.finance, 1, 20),
      politics: clamp(stats6.politics, 1, 20),
      craft: clamp(stats6.craft, 1, 20),
      martial: clamp(stats6.martial, 1, 20),
    },
    creation,
    silver: Math.max(
      creation
        ? silver
        : BASE_RESOURCES.silver + (origin.mods.silver ?? 0) + (temper.mods.silver ?? 0) + (ambition.mods.silver ?? 0),
      0,
    ),
    suspicion: 0,
    merit: rankDef(rank).req?.merit ?? 0,
    morality: { good: 0, evil: 0 },
    statuses: [],
    items: START_ITEMS[creation?.legacyOrigin ?? input.origin].map((entry) => ({ ...entry })),
    pregnancy: null,
    children: [],
    flags: {},
  }

  player.attr=derivedStats(player.stats6)
  const seed = input.seed ?? makeSeed()

  // 三层修正里的人物初始好感
  const npcs = buildNpcs(player, seed)
  for (const entry of [...origin.affinity, ...temper.affinity]) {
    const npc = npcs.find((item) => item.id === entry.npc)
    if (npc) npc.affection = clamp(npc.affection + entry.value, -100, 100)
  }

  const world: World = {
    year: 7,
    month: 3,
    day: 1,
    elapsed: 0,
    season: '春',
    weather: '晴',
    ...openingResidence(rank),
    lastBedchamber: '',
    slot: 0,
  }

  const now = Date.now()
  const s:GameState = {
    schemaVersion: 1,
    rulesVersion: 2,
    meta: {
      saveId: makeSaveId(),
      seed,
      turn: 0,
      createdAt: now,
      updatedAt: now,
    },
    world,
    player,
    npcs,
    chronicle: freshChronicle(),
    household: restoreHousehold(),
    pendingEvent: null,
    ending: null,
    flags: {
      met_emperor: false,
      empress_seat_open: false,
      new_consorts: false,
      secret_affair: '',
      scandal: false,
    },
    whispers: {},
    story: emptyArchive(),
    counters: {
      daysWithoutFavor: 0,
      plotHits: 0,
      plotsAgainstYou: 0,
      eventsSeen: 0,
    },
    log: [],
  }
  introduceFamily(s)
  return s
}

/** 开局旁白：不依赖模型，保证没配 Key 也能看到第一段字。 */
export function openingMessage(state: GameState, view:Viewpoint='second'): ChatMessage {
  return {
    id: 'opening',
    role: 'assistant',
    variant: 'opening',
    createdAt: Date.now(),
    day: 0,
    content: localOpening(state,view),
  }
}
