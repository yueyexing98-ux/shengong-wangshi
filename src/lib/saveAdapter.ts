/** 存档读写。schemaVersion 变了就在这里加迁移，不要把判断散到界面里。 */

import type { ChatMessage, GameState, SaveFile } from '../types'
import { KEYS, loadJSON, removeKey, saveJSON } from '../lib/storage'
import { defaultStartAge } from '../engine/data/creation'
import { audience, freshChronicle, meet, person,week } from '../engine/chronicle'
import { buildNpcs } from '../engine/data/npcs'
import { LOCATIONS, LOCATION_BY_ID } from '../engine/data/locations'
import { restoreArchive } from '../story/archive'
import { crisisEvent, restoreIntrigue } from '../engine/intrigue'
import {restoreItems} from '../engine/inventory'
import { restoreHousehold } from '../engine/household'
import {freshGrowth,statKeys,needXp} from '../engine/progress'
import {rankDef,initialResidence,RANKS,updateNpcRank} from '../engine/data/ranks'
import {requirements} from '../engine/eligibility'
import {activity} from '../engine/life'
import {stormEvent} from '../engine/storm'
import {stormStories} from '../engine/data/storms'
import {vacancies} from '../engine/promotion'
import { makePendingEvent } from '../engine/data/events'

export function buildSaveFile(state: GameState, chat: ChatMessage[]): SaveFile {
  return {
    schemaVersion: 1,
    state,
    chat: chat.slice(-240),
    savedAt: Date.now(),
  }
}

export function isValidSave(value: unknown): value is SaveFile {
  if (!value || typeof value !== 'object') return false
  const file = value as Partial<SaveFile>
  if (file.schemaVersion !== 1) return false
  if (!file.state || typeof file.state !== 'object') return false
  if (!Array.isArray(file.chat)) return false
  const state = file.state as Partial<GameState>
  if (!state.player || !state.world || !Array.isArray(state.npcs)) return false
  if (typeof state.player.merit !== 'number' || typeof state.world.elapsed !== 'number') return false
  return true
}

export function migrateSave(source: SaveFile): SaveFile {
  // 旧档可能由正在游玩的内存状态直接导出，迁移不能回写原局或回退快照。
  const file=structuredClone(source)
  const player = file.state.player as typeof file.state.player & {
    morality?: { good: number; evil: number }
  }
  // 老存档中的体力及相关回执不再参与游玩，保留玩家原有的正文。
  Reflect.deleteProperty(player,'stamina')
  if (!Number.isInteger(player.age) || player.age <= 0) player.age = defaultStartAge(player.creation?.originId)
  file.state.counters??={}
  const formerLowest=String(player.rank)==='guannvzi'
  if(formerLowest){
    if(file.state.ending?.id==='xi-14'){player.rank='huanghou';player.statusTitle='废后'}
    else player.rank='daying'
  }
  if(player.creation&&String(player.creation.rank)==='guannvzi')player.creation.rank='daying'
  file.state.household = restoreHousehold(file.state.household)
  for(const name of ['lowStaminaDays','nightsWithEmperor','secretMeetings','promotions'])delete file.state.counters[name]
  if(player.pregnancy){
    Reflect.deleteProperty(player.pregnancy,'stability')
    Reflect.deleteProperty(player.pregnancy,'announced')
  }
  for (const log of file.state.log ?? []) {
    log.changes=(log.changes ?? []).filter(change=>change.path!=='player.stamina')
    if (log.rolls === undefined) continue
    log.rolls = Array.isArray(log.rolls) ? log.rolls.filter(r =>
      r && ['great','success','near','fail','disaster'].includes(r.tier)
      && [r.actor,r.ability].every(v=>typeof v==='string')
      && (r.mode==='ai' ? typeof r.reason==='string' && r.reason.length>0 && r.reason.length<=100 :
      typeof r.source==='string'
      && Array.isArray(r.conditions) && r.conditions.every(v=>typeof v==='string')
      && [r.roll,r.score,r.total,r.modifier,r.adjustment,r.dc,r.chance].every(Number.isFinite)
      && [-1,0,1].includes(r.edge) && Array.isArray(r.dice)
      && r.dice.length === (r.edge ? 2 : 1) && r.dice.every(v=>Number.isInteger(v) && v>=1 && v<=20)
      )
    ) : []
  }
  player.items=restoreItems(player.items)
  if (!player.morality) player.morality = { good: 0, evil: 0 }
  if (typeof player.morality.good !== 'number') player.morality.good = 0
  if (typeof player.morality.evil !== 'number') player.morality.evil = 0
  if ((player.ambition as string) === 'revenge') player.ambition = 'freedom'
  if (!player.stats6) {
    player.stats6 = {
      intelligence: player.attr.talent,
      empathy: player.attr.appearance,
      finance: Math.max(1, Math.min(20, Math.round(player.silver / 40))),
      politics: player.attr.scheme,
      craft: player.attr.talent,
      martial: player.attr.constitution,
    }
  }
  for (const key of ['intelligence', 'empathy', 'finance', 'politics', 'craft', 'martial'] as const) {
    const value = player.stats6[key]
    if (typeof value === 'number' && value > 20) player.stats6[key] = Math.max(1, Math.min(20, Math.round(value / 5)))
  }
  if (player.creation?.stats6) {
    for (const key of ['intelligence', 'empathy', 'finance', 'politics', 'craft', 'martial'] as const) {
      const value = player.creation.stats6[key]
      if (typeof value === 'number' && value > 20) {
        player.creation.stats6[key] = Math.max(1, Math.min(20, Math.round(value / 5)))
      }
    }
  }

  // 移除旧版尚未答复的周次事件，保留已完成的抉择、人物与聊天记录。
  if(file.state.pendingEvent?.id?.startsWith('tide:'))file.state.pendingEvent=null
  const legacy=!file.state.chronicle
  if(legacy){
    file.state.chronicle=freshChronicle()
    player.flags={...file.state.flags,...player.flags}
    const place=LOCATION_BY_ID[file.state.world.locationId]
    if(place)file.state.world.location=place.name
  }
  // 旧线索只转换一次，已耗用的承诺不能在下一次读档时恢复。
  const flags=player.flags??={}
  if(!player.pregnancy)delete flags.pregnancy_announced
  for(const key of Object.keys(flags)){
    if(key.startsWith('tide_'))flags['deed_'+key.slice(5)]??=flags[key]
  }
  if(flags.tideWeek55)flags.princeReturned=true
  if(flags.tideWeek90)flags.householdRestored=true
  const world = file.state.world as typeof file.state.world & { locationId?: string; slot?: number }
  if (!Object.hasOwn(LOCATION_BY_ID, world.locationId)) {
    const namedPlace = LOCATIONS.find(place => world.location?.startsWith(place.name))
    world.locationId = namedPlace?.id ?? (world.location?.includes('景仁') ? 'jingrengong' : 'chuxiugong')
  }
  if (typeof world.slot !== 'number') world.slot = 0
  if (!file.state.whispers || typeof file.state.whispers !== 'object') {
    file.state.whispers = {}
  }
  for (const npc of file.state.npcs as Array<typeof file.state.npcs[number] & { trust?: number }>) {
    if (typeof npc.trust !== 'number') npc.trust = 0
  }

  // 旧存档里是预写人物。这里用生成引擎换掉身份资料，保留关系数值。
  if (legacy || file.state.npcs.some((npc) => !npc.profile)) {
    const generated = buildNpcs(player, file.state.meta.seed)
    file.state.npcs = file.state.npcs.map((old) => {
      const fresh = generated.find((npc) => npc.id === old.id)
      if (!fresh) return old
      return {
        ...fresh,
        met: old.met,
        affection: old.affection,
        trust: old.trust,
        favor: old.favor,
        power: old.power,
        alive: old.alive,
        present: old.present,
      }
    })
  }
  for(const key of Object.keys(file.state.chronicle?.contacts??{})){
    if(!person(file.state,+key))meet(file.state,+key)
  }
  const emperor=file.state.chronicle?.contacts[1]
  if(emperor?.standing==='病中休朝')emperor.standing='病后复朝'
  if(player.flags.choice_emperor_ill==='nurse'&&player.flags.success_emperor_ill)player.flags.nursed=true
  const s=file.state,now=week(s)
  const beforeRules=s.rulesVersion!==2
  if(!RANKS.some(r=>r.id===player.rank))player.rank='daying'
  player.residence??=initialResidence(player.rank)
  player.favor??=Math.max(0,Math.min(100,Math.round((person(s,1)?.affection??0)*.6)))
  const growth=freshGrowth()
  for(const k of statKeys){
    const g=player.growth?.[k]
    if(!g)continue
    for(const field of ['xp','weeks','studied','practiced'] as const)
      if(Number.isInteger(g[field])&&g[field]>=0)growth[k][field]=Math.min(g[field],field==='xp'?needXp(player.stats6[k]):now)
  }
  player.growth=growth
  if(beforeRules){
    const defaults=buildNpcs(player,s.meta.seed)
    for(const n of s.npcs){
      const base=defaults.find(d=>d.id===n.id)
      if(!base)continue
      if(base.residence)n.residence??=base.residence
      if(base.rank)n.rank??=base.rank
      n.merit??=base.merit
      if(n.rank&&n.role==='consort')updateNpcRank(n,n.rank)
      if(n.role==='empress'&&(player.rank==='huanghou'||flags.empress_seat_open)){
        n.present=false;n.title='退居皇后';n.residence='shoukanggong'
      }
    }
    // 只保留升级前已经具备的资格。生命危机和具体继承人永远要当局重新核验。
    const available=Array.from({length:103},(_,i)=>i+1).filter(n=>![31,57,60,61].includes(n)&&requirements(s,n,true))
    s.journey={routes:{},legacy:available}
    const levels=[0,5,18,38,65,100,150,205,240]
    const level=rankDef(player.rank).level
    const base=rankDef(player.rank).req!.merit
    const cap=RANKS[level]?.req?.merit??base
    const progress=(player.merit-levels[level])/Math.max(1,(levels[level+1]??levels[level])-levels[level])
    // 旧版初封时晋位值可能为 0。至少补到现位分基数，超额的既有积累不回退。
    if(!player.statusTitle)player.merit=Math.max(player.merit,Math.round(base+(cap-base)*Math.max(0,Math.min(progress,1))))
    if(level>=4&&flags.authority)flags.palaceHost=true
    if(level===8)flags.invested=true
    for(let i=0;i<(s.counters.shops??0);i++)s.counters['openedShop'+i]??=Math.max(0,now-1)
    s.rulesVersion=2
  }
  if(s.society){
    const b=s.society
    if(!Array.isArray(b.plans)||!b.minds||!Array.isArray(b.reports)||b.week!==now||!b.plans.every(x=>x&&Array.isArray(x.options)&&x.options[x.pick]&&b.minds[x.actor]))delete s.society
  }
  if(s.storms&&(!Array.isArray(s.storms.history)||s.storms.history.some(x=>!stormStories[x.story])||s.storms.active&&!stormStories[s.storms.active.story]))delete s.storms
  if(s.journey&&(!s.journey.routes||Object.values(s.journey.routes).some(t=>!Array.isArray(t.weeks)||!Array.isArray(t.choices))))delete s.journey
  file.state.story = restoreArchive(file.state)
  if(file.state.intrigue)file.state.intrigue=restoreIntrigue(file.state)
  const pending=file.state.pendingEvent
  if(pending?.id.startsWith('storm:'))s.pendingEvent=stormEvent(s)
  if(pending?.id==='rankContest')s.pendingEvent=vacancies(s)
  if(beforeRules&&pending?.id.startsWith('life:')){
    const key=pending.id.slice(5)
    if(!key.startsWith('visit_')||s.npcs.some(n=>n.id===key.slice(6)))s.pendingEvent={...activity(s,key),lead:pending.lead,selection:pending.selection}
    else s.pendingEvent=null
  }
  if(pending?.id==='audience'){
    const letter=audience(file.state)
    file.state.pendingEvent=letter?{...letter,selection:pending.selection,lead:pending.lead}:null
  }
  if(typeof pending?.id==='string'&&pending.id.startsWith('intrigue:')){
    const def=crisisEvent(file.state,pending.id)
    file.state.pendingEvent=def?makePendingEvent(file.state,def,'突发危机'):null
  }
  return file
}

export function persistSave(state: GameState, chat: ChatMessage[]): boolean {
  const file=buildSaveFile(state,chat)
  if(saveJSON(KEYS.save,file))return true
  removeKey(KEYS.snapshots)
  return saveJSON(KEYS.save,file)
}

export function readSave(): SaveFile | null {
  const raw = loadJSON<unknown>(KEYS.save, null)
  return isValidSave(raw) ? migrateSave(raw) : null
}

export function hasSave(): boolean {
  return readSave() !== null
}

export function parseSave(text: string): SaveFile {
  const value: unknown = JSON.parse(text)
  if (!isValidSave(value)) throw new Error('这不是《深宫往事》的存档，或者版本太旧。')
  return migrateSave(value)
}
