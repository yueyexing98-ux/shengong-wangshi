/** 回合管线：行动 → 日常 → 六宫推演 → 晋位 → 终局 → 事件。 */

import type { GameState, PendingEvent, TurnInput, TurnLog, TurnOutcome } from '../types'
import {registerAction} from './journey'
import {completeReceipt} from './receipt'
import { fork } from './fork'
import { applyOps, flag, res, status } from './ops'
import type { Op } from './ops'
import { BAL } from './data/balance'
import { advanceWeek, isStipendDay } from './state'
import { rankDef } from './data/ranks'
import { inspectRole } from './roleCheck'
import { planFreeText } from './freeIntent'
import { attemptAction, releaseAtWeek } from './attempt'
import { ACTION_BY_ID, choiceBlockedReason } from './data/actions'
import { EVENTS, EVENT_BY_ID, eventEligible, eventFor, makePendingEvent, resolveEventOption } from './data/events'
import {answerCrisis} from './intrigue'
import { simulateCourt } from './court'
import { checkPromotion, countWaiting, contest, vacancies } from './promotion'
import {weeklyStorm,answerStorm,stormEvent,treatWarning} from './storm'
import {prepareWeek,societyPulse} from './society'
import {grow,appliedStudy,changeFavor,keepAccounts} from './progress'
import { audience, reply, meet, slots } from './chronicle'
import { checkEnding,finalEvent,decide } from './endings'
import {activity,doActivity,markProgress} from './life'
import {week} from './chronicle'
import { Rng, turnSeed, type Ruling } from './rng'
import { publishIssue } from '../story/bulletin'
import { findItem, useFromBag, hasItem, usedItem } from './inventory'
import { closeHouseholdWeek, restoreHousehold } from './household'
import { householdMatter } from './householdStories'
import type { ActionDefinition } from './data/actions'

interface TickResult {
  ops: Op[]
  facts: string[]
}

// 正文凭行动的 logId 找回执，晋封的赏银和位分必须跟这次行动保存在一起。
function mergeLogs(base:TurnLog,extra:TurnLog):TurnLog {
  base.changes.push(...extra.changes)
  base.notes.push(...extra.notes)
  return base
}

function noopOutcome(state: GameState, message: string): TurnOutcome {
  const log: TurnLog = {
    id: `log_skip_${state.meta.turn}`,
    turn: state.meta.turn,
    day: state.world.elapsed,
    source: 'system',
    label: '未能行动',
    changes: [],
    notes: [message],
  }
  return {
    state,
    log,
    facts: { lines: [message], headline: '未能行动', tone: 'neutral' },
    event: state.pendingEvent,
    ending: state.ending,
  }
}

function weeklyTick(before:GameState, state: GameState, rng: Rng, hadSecret: boolean, actionOps:Op[]=[]): TickResult {
  const {ops,facts} = closeHouseholdWeek(before,state)
  facts.push(...releaseAtWeek(before,state,actionOps))
  const player = state.player

  // 月例
  if (isStipendDay(state.world.elapsed)) {
    const amount = rankDef(player.rank).stipend
    ops.push(res('silver', amount))
    facts.push(`少府监照册发放份例，你领到了${amount}两银子。`)
  }

  // 孕事
  if (player.pregnancy) {
    const days = state.world.elapsed - player.pregnancy.sinceDay
    if (!player.flags.pregnancy_announced && days >= BAL.pregnancy.announceDay) {
      ops.push(flag('pregnancy_announced', true))
      facts.push('复诊过后，尚药院按例报了喜脉。午后便有人来道喜，六宫都知道你有了身孕。')
    }
    if (days >= BAL.pregnancy.durationDays) {
      const father = player.pregnancy.fatherId
      const last=player.children.slice(-2)
      const pBoy=last.length===2&&last[0].gender===last[1].gender?(last[0].gender==='皇子'?.25:.75):.5
      const gender = rng.chance(pBoy) ? '皇子' : '公主'
      ops.push(
        { t: 'child', gender, father },
        {t:'res',k:'merit',v:8,special:true},
        status('blessed', 5),
      )
      facts.push(`四更天开始阵痛，稳婆守在床前，宫人一趟趟往屋里送热水。天色发白，终于听到一声啼哭。`)
      facts.push(`稳婆报喜，是位${gender}。御前赐了名，长信宫的赏赐也到了。`)
    }
  }

  // 私情热度
  if (state.player.flags.secret_affair) {
    const heat = Number(player.flags.secret_heat ?? 0)
    if (!hadSecret && heat > 0) ops.push(flag('secret_heat', Math.max(0, heat - BAL.secret.heatDecay)))
    if (heat >= 45) {
      ops.push(res('suspicion', 2))
      facts.push('近来入夜，门前比别处多了两班巡夜的侍卫。')
    }
    if (heat >= 75) {
      ops.push(res('suspicion', 3))
      facts.push('总管内侍捎来口信，有人在翻你这边的出入簿，劝你这几日少与人走动。')
    }
  }

  return { ops, facts }
}

function maybeTriggerEvent(state: GameState, rng: Rng): PendingEvent | null {
  const dated = EVENTS.filter((event) => event.date && Array.from({length:7},(_,i)=>state.world.elapsed-i).some(day=>{
    const date=(day+60)%360
    return day>=0 && eventEligible({...state,world:{...state.world,month:Math.floor(date/30)+1,day:date%30+1}},event)
  }))
  const selection=state.world.elapsed>=21 && !state.player.flags.ev_selection&&state.npcs.some(n=>n.id==='empress'&&n.alive&&n.present)
  const storm=weeklyStorm(state)
  const vacancy=vacancies(state)
  if(storm||vacancy){
    if(dated.length)state.counters.deferredFestival=EVENTS.indexOf(dated[0])+1
    return storm??vacancy
  }
  if(dated.length)return makePendingEvent(state, dated[0], '节令')
  if(selection)return makePendingEvent(state,EVENT_BY_ID.selection,'宫选')
  if (!rng.chance(0.3)) return null
  const pool = EVENTS.filter(event=>!event.date&&eventEligible(state,event))
  const picked = rng.weighted(pool.map((event) => ({ item: event, weight: event.weight })))
  if (!picked) return null
  return makePendingEvent(state, picked, '宫中')
}

function applyCounters(before:GameState, state: GameState, tags: string[], metRuler:boolean): void {
  const counters = state.counters
  if (tags.includes('plot')) counters.plotHits = Number(counters.plotHits ?? 0) + 1
  if (metRuler) {
    counters.royalWeek = week(before)
    counters.daysWithoutFavor = 0
  }
  if (state.world.elapsed > before.world.elapsed && counters.royalWeek !== week(before)) {
    counters.daysWithoutFavor = (counters.daysWithoutFavor ?? 0) + 1
    changeFavor(state,-(counters.daysWithoutFavor>=3?3:1))
  }
  if(state.world.elapsed>before.world.elapsed){
    if(state.player.flags.courtCool===state.world.elapsed)changeFavor(state,-1)
    keepAccounts(state,week(state))
    prepareWeek(state)
    countWaiting(state)
  }
}

function resolveHouseholdTurn(state: GameState, choice: string): TurnOutcome {
  const matter = householdMatter(state)
  const selected = matter?.options.find(option => matter.id + '.' + option.id === choice)
  if (!matter || !selected) return noopOutcome(state,'这桩事眼下已不必处理。')
  const def: ActionDefinition = {
    id:'household', name:matter.title, icon:'簿', category:'日常', weight:0,
    blurb:matter.story, cost:{silver:selected.cost},
    resolve:()=>({headline:matter.title, facts:[matter.story,selected.result], ops:selected.ops, tone:'neutral',tags:[]}),
  }
  const outcome = resolveActionTurn(state,{kind:'action',actionId:def.id},def)
  if (outcome.state !== state) {
    const book = outcome.state.household ??= restoreHousehold()
    book.choices.push({week:week(state),scene:matter.id,option:selected.id,title:matter.title,label:selected.label})
  }
  return outcome
}

const menuActions=['study','affairs','correspond','audience']
function menuPage(state:GameState,event:PendingEvent):TurnOutcome{
  return {state:{...state,pendingEvent:event},event,ending:null,
    log:{id:'menu_'+event.id,turn:state.meta.turn,day:state.world.elapsed,source:'system',label:event.title,changes:[],notes:[]},
    facts:{headline:event.title,lines:[event.description],tone:'neutral'}}
}

function resolveActionTurn(state: GameState, input: Extract<TurnInput, { kind: 'action' }>, def = ACTION_BY_ID[input.actionId], ruling?:Ruling, confirmed=false): TurnOutcome {
  if (!def || typeof def.resolve!=='function') return noopOutcome(state, '没找到这项行动，请重新选择。')
  const wasLate = (state.world.slot ?? 0) >= 4
  if (wasLate && !def.lateNight) return noopOutcome(state, '这项行动要等到下周才能进行。')

  const target = input.targetId ? state.npcs.find((npc) => npc.id === input.targetId) : undefined
  if(input.customText){
    const reading=inspectRole(state,input.customText)
    if('issue' in reading)return noopOutcome(state,reading.issue.reason)
    if((reading.actionId&&reading.actionId!==def.id)
      || (def.target&&reading.targetId&&input.targetId!==reading.targetId)
      || (def.needsItem&&reading.itemId&&input.itemId!==reading.itemId))
      return noopOutcome(state,'行动与所选对象或物品不符，请重新选择')
  }
  const blocked = choiceBlockedReason(state,def,input.targetId,input.itemId)
  if (blocked) return noopOutcome(state, blocked)

  if(!confirmed && menuActions.includes(def.id)){
    const menu=def.id==='audience'?audience(state):activity(state,def.id==='correspond'?'visit_'+target!.id:def.id)
    if(!menu)return noopOutcome(state,'暂无可结识的新人物')
    return menuPage(state,{...menu,selection:{...input}})
  }
  const emergency=def.id==='medicine'&&state.storms?.active?.stage===3
  const rng = new Rng(turnSeed(state.meta.seed, state.meta.turn + 1, 'action'),emergency?undefined:ruling)
  const result = def.resolve({ state, target, itemId: input.itemId, rng })
  const found=findItem(state,def.id)

  const next = fork(state)
  const otherActs=societyPulse(next,wasLate?4:state.world.slot+1)
  next.meta.turn += 1
  if (wasLate) {
    next.world = advanceWeek(next.world, new Rng(turnSeed(state.meta.seed, next.meta.turn, 'day')))
  } else {
    next.world = { ...next.world, slot: Math.min(4, (state.world.slot ?? 0) + 1) }
  }

  const dayEnds = wasLate
  const metRuler = result.tone==='good' && result.tags.includes('romance') && !result.tags.includes('secret')
  if (metRuler) next.counters.daysWithoutFavor=0
  const spent = def.id==='attempt' ? result.ops.reduce((sum,op)=>op.t==='res'&&op.k==='silver'&&op.v<0 ? sum-op.v : sum,0) : def.cost.silver ?? 0
  const remaining = state.player.silver - spent
  const daily = dayEnds
    ? weeklyTick({...state,player:{...state.player,silver:remaining}},next, new Rng(turnSeed(state.meta.seed, next.meta.turn, 'daily')), result.tags.includes('secret'),result.ops)
    : { ops: [], facts: [] }
  const court = dayEnds ? simulateCourt(next, new Rng(turnSeed(state.meta.seed, next.meta.turn, 'court'))) : { ops: [], facts: [] }

  const metIds = new Set<string>()
  if (target) metIds.add(target.id)
  if (def.id === 'serve' || def.id === 'plead') metIds.add('emperor')
  if (def.id === 'bribe') metIds.add('lidequan')
  if (def.id === 'medicine') metIds.add('shen_mobai')
  if (def.id === 'family') metIds.add('brother')
  const metOps = [...metIds]
    .filter((id) => !state.npcs.find((npc) => npc.id === id)?.met)
    .map((id) => ({ t: 'npcMet' as const, npc: id }))
  const applied = applyOps(next, [...metOps, ...result.ops,...(found?[found.op]:[]), ...daily.ops, ...court.ops], {
    source: 'action',week:week(state),fresh:true,
    label: result.headline,
  })
  let nextState = applied.state
  let log = applied.log
  log.rolls = rng.checks
  const extra=result.after?.(nextState)??[]
  const facts = [...result.facts,...extra,...(found?[found.text]:[]), ...daily.facts, ...court.facts,...otherActs]
  if(!confirmed)registerAction(nextState,def.id,target?.id,week(state))
  const exercise=appliedStudy[def.id]
  if(exercise)grow(nextState,exercise,'practice',week(state))
  if(metRuler)changeFavor(nextState,def.id==='serve'?12:5)
  else if(def.id==='tea')changeFavor(nextState,2)
  else if(def.id==='serve'&&result.tone==='bad')changeFavor(nextState,-3)
  if(def.id==='medicine'){
    if(result.tone==='good')nextState.counters.neglect=0
    const treatment=treatWarning(nextState,result.tone==='good')
    if(treatment)facts.push(treatment)
  }
  if(def.id==='family'&&result.tone==='good'&&state.counters.lastFamily!==week(state)&&!state.player.flags.clanLost){
    nextState.counters.reputation=Math.min(100,(nextState.counters.reputation??0)+4)
    nextState.counters.lastFamily=week(state)
  }
  if(def.id==='serve'&&result.tone==='good'&&state.player.children.length<4)
    nextState.counters.emptyNights=nextState.player.pregnancy?0:(state.counters.emptyNights??0)+1

  if(def.weekly)nextState.counters['action_'+def.id]=week(state)
  if(result.tone==='good' && def.id==='serve')nextState.counters.served=(nextState.counters.served??0)+1
  if(def.id==='garden'&&result.headline.includes('遇见')) {
    const rival=state.npcs.find(n=>n.role==='consort'&&result.headline.endsWith(n.title))
    if(rival)metIds.add(rival.id)
  }
  if(result.tags.includes('romance') && !result.tags.includes('secret') && result.tone==='good') metIds.add('emperor')
  for(const [r,id] of Object.entries(slots)){
    if(!metIds.has(id))continue
    // 已有专门的信任变化时只同步人物谱，别再叠加普通会面的奖励。
    const explicitTrust=result.ops.some(op=>op.t==='npcTrust' && op.npc===id)
    meet(nextState,Number(r),'',result.tone==='good' && !explicitTrust ? 3 : 0)
  }
  applyCounters(state,nextState,result.tags,metRuler)

  // 多级行动只在选定具体事项后检查一次晋位。
  const promotion = confirmed ? null : checkPromotion(nextState)
  if (promotion) {
    const promoted = applyOps(nextState, promotion.ops, { source: 'promotion', label: '晋位' })
    log = mergeLogs(log, promoted.log)
    nextState = promoted.state
    facts.push(...promotion.facts)
  }

  markProgress(nextState,state)
  let pending=finalEvent(nextState)
  const ending = pending?null:checkEnding(nextState)
  if (ending) {
    nextState = { ...nextState, ending }
    log.notes.push(`终局：${ending.title}`)
  } else if(!pending&&['study','affairs','correspond'].includes(def.id)){
    pending=activity(nextState,def.id==='correspond'?'visit_'+target!.id:def.id)
  } else if(!pending&&def.id==='audience'){
    pending=audience(nextState)
  } else if (!pending&&dayEnds) {
    pending = maybeTriggerEvent(nextState, new Rng(turnSeed(state.meta.seed, nextState.meta.turn, 'event')))
  }

  nextState.pendingEvent = pending
  nextState.meta.updatedAt = Date.now()
  log.day = nextState.world.elapsed

  return {
    state: nextState,
    log,
    facts: {
      lines: facts,
      court: court.facts,
      headline: result.headline,
      tone: ending ? 'neutral' : result.tone,
    },
    event: pending,
    ending,
  }
}

function resolveEndDay(state: GameState): TurnOutcome {
  const next = fork(state)
  const otherActs=societyPulse(next,4)
  next.meta.turn += 1
  next.world = advanceWeek(next.world, new Rng(turnSeed(state.meta.seed, next.meta.turn, 'day')))
  const daily = weeklyTick(state,next, new Rng(turnSeed(state.meta.seed, next.meta.turn, 'daily')), false)
  const court = simulateCourt(next, new Rng(turnSeed(state.meta.seed, next.meta.turn, 'court')))
  const applied = applyOps(next, [...daily.ops, ...court.ops], { source: 'action', label: '歇下', week:week(state),fresh:true })
  let nextState = applied.state
  let log = applied.log
  const facts = ['这周余下几日，衣食起居照旧。', ...daily.facts, ...court.facts,...otherActs]

  applyCounters(state,nextState,[],false)
  const promotion = checkPromotion(nextState)
  if (promotion) {
    const promoted = applyOps(nextState, promotion.ops, { source: 'promotion', label: '晋位' })
    log = mergeLogs(log, promoted.log)
    nextState = promoted.state
    facts.push(...promotion.facts)
  }
  markProgress(nextState,state)
  let pending=finalEvent(nextState)
  const ending = pending?null:checkEnding(nextState)
  if (ending) {
    nextState = { ...nextState, ending }
    log.notes.push(`终局：${ending.title}`)
  } else if(!pending) {
    pending = maybeTriggerEvent(nextState, new Rng(turnSeed(state.meta.seed, nextState.meta.turn, 'event')))
  }
  nextState.pendingEvent = pending
  nextState.meta.updatedAt = Date.now()
  log.day = nextState.world.elapsed
  return {
    state: nextState,
    log,
    facts: { lines: facts, court: court.facts, headline: '歇下', tone: 'neutral' },
    event: pending,
    ending,
  }
}

function resolveEventTurn(state: GameState, optionId: string, ruling?:Ruling): TurnOutcome {
  const pending = state.pendingEvent
  if (!pending) return noopOutcome(state, '当前没有待处理的事件。')
  if(!pending.options.some(x=>x.id===optionId&&!x.disabledReason))return noopOutcome(state,'请重新选择。')
  if(pending.id==='audience' && audience(state)?.options[0]?.id!==optionId)return noopOutcome(state,'这封来信已经失效。')
  // 浏览事务分栏不算事件，也不推进回合或随机序列。
  if(pending.id.startsWith('life:') && (optionId==='back'||(['life:affairs','life:paths'].includes(pending.id)&&optionId!=='rest'))){
    const page=activity(state,optionId==='back'?(pending.id.startsWith('life:path_')?'paths':'affairs'):optionId)
    return menuPage(state,{...page,selection:pending.selection,lead:pending.lead})
  }
  if(pending.selection && /^(life:|audience$)/.test(pending.id)){
    const input=pending.selection
    if(input.kind!=='action'||!menuActions.includes(input.actionId))return noopOutcome(state,'请选择有效行动。')
    // 最终选择时重验限制和人物。用当前引擎重建可选项，不信任存档里的旧选单。
    const opened=resolveActionTurn({...state,pendingEvent:null},input,undefined,ruling,true)
    if(opened.log.label==='未能行动')return noopOutcome(state,opened.facts.lines[0])
    let page=opened.event
    if(!page||!/^(life:|audience$)/.test(page.id))return opened
    if(page.id==='life:affairs' && pending.id!==page.id){
      const key=pending.id.slice(5)
      if(key.startsWith('path_'))page=activity(opened.state,'paths')
      if(!page.options.some(o=>o.id===key&&o.id!=='rest'))return noopOutcome(state,'事务已变动，请返回重选。')
      page=activity(opened.state,key)
    }
    if(page.id!==pending.id || !page.options.some(o=>o.id===optionId&&!o.disabledReason))
      return noopOutcome(state,'选项已变动，请返回重选。')
    const settled=resolveEventTurn({...opened.state,pendingEvent:page},optionId,ruling)
    settled.facts.lines.push(...opened.facts.lines.slice(1))
    return settled
  }
  if(pending.id.startsWith('storm:')||pending.id==='rankContest'){
    const storm=pending.id!=='rankContest'
    const page=storm?stormEvent(state):vacancies(state)
    if(page?.id!==pending.id||!page.options.some(x=>x.id===optionId&&!x.disabledReason))
      return noopOutcome(state,'本次处置已变动，请重新选择。')
    const next=fork(state)
    next.meta.turn++
    const response=storm?answerStorm(next,optionId):contest(next,optionId)
    next.pendingEvent=null;next.counters.eventsSeen++
    if(!storm)next.chronicle?.history.push({week:week(next),title:page.title,choice:page.options.find(x=>x.id===optionId)!.label,result:response.text,people:[]})
    const promoted=next.chronicle?.decision?null:checkPromotion(next)
    const {state:done,log}=applyOps(next,promoted?.ops??[],{source:'event',label:pending.title,fresh:true})
    log.rolls=response.rolls;log.notes.push(response.text)
    if('notice' in response&&typeof response.notice==='string')log.publicNotice=response.notice
    markProgress(done,state)
    done.pendingEvent=finalEvent(done)
    const queued=EVENTS[done.counters.deferredFestival-1]
    delete done.counters.deferredFestival
    if(!done.pendingEvent)done.ending=checkEnding(done)
    if(!done.ending&&!done.pendingEvent&&queued?.date&&eventEligible({...done,world:{...done.world,...queued.date}},queued)){
      done.pendingEvent=makePendingEvent(done,queued,'节令')
    }
    return {state:done,log,facts:{headline:pending.title,lines:[response.text,...(promoted?.facts??[])],tone:done.ending?'bad':'neutral'},event:done.pendingEvent,ending:done.ending}
  }
  if(/^(life:|decision:|audience$)/.test(pending.id)){
    const next=fork(state)
    next.meta.turn++
    const result=pending.id.startsWith('life:')?doActivity(next,optionId):
      pending.id.startsWith('decision:')?decide(next,optionId):reply(next,optionId)
    // 拆阅和放回信封只换页，不推进回合、写入履历或提前结算。
    if(pending.id.startsWith('decision:') && next.pendingEvent && next.pendingEvent.id!==pending.id){
      const page={...state,pendingEvent:next.pendingEvent}
      return {state:page,event:page.pendingEvent,ending:null,
        log:{id:'letter_'+pending.id,turn:state.meta.turn,day:state.world.elapsed,source:'system',label:'翻阅来书',changes:[],notes:[]},
        facts:{lines:[result],headline:'翻阅来书',tone:'neutral'}}
    }
    if(next.pendingEvent?.id===pending.id)next.pendingEvent=null
    next.counters.eventsSeen++
    markProgress(next,state)
    const promotion=next.pendingEvent||next.chronicle?.decision?null:checkPromotion(next)
    const {state:done,log}=applyOps(next,promotion?.ops??[],{source:'event',label:pending.title,fresh:true})
    log.notes.push(result)
    markProgress(done,state)
    done.pendingEvent??=finalEvent(done)
    if(!done.pendingEvent)done.ending=checkEnding(done)
    if(done.ending)log.notes.push('终局：'+done.ending.title)
    done.meta.updatedAt=Date.now()
    return {state:done,log,facts:{headline:pending.title,lines:[pending.description,result,...(promotion?.facts??[])],tone:'neutral'},event:done.pendingEvent,ending:done.ending}
  }
  const event = eventFor(state,pending.id)
  if (!event) return noopOutcome(state, '这个事件已经结束。')
  const option = event.options.find((entry) => entry.id === optionId)
  if (!option) return noopOutcome(state, '你拿不定主意，事情就那样搁下了。')

  const rng = new Rng(turnSeed(state.meta.seed, state.meta.turn, `event:${pending.id}:${optionId}`),ruling)
  const resolution = resolveEventOption(state, pending.id, optionId, rng)

  const crisis=pending.id.startsWith('intrigue:')
  if(crisis&&optionId==='proof'&&resolution.ok&&!hasItem(state,'court_copy')&&!usedItem(state,'court_copy')){
    resolution.ops.push({t:'item',id:'court_copy',qty:1})
    resolution.facts.push('典正司准你留下一份会审副本。')
  }
  const applied = applyOps(state, resolution.ops, { source: 'event', label: resolution.headline })
  let nextState = applied.state
  let log = applied.log
  log.rolls = rng.checks
  nextState.pendingEvent = null
  nextState.counters.eventsSeen = Number(nextState.counters.eventsSeen ?? 0) + 1
  if(crisis){
    log.publicNotice=answerCrisis(nextState,pending.id,optionId,!!resolution.ok)
  }else{
    nextState.player.flags['choice_'+pending.id]=optionId
    nextState.player.flags['success_'+pending.id]=!!resolution.ok
  }
  if(pending.id==='selection' && optionId!=='ignore')meet(nextState,48)
  if(pending.id==='secret_visit' && optionId==='open')meet(nextState,9)
  if(pending.id==='emperor_ill' && optionId==='nurse' && resolution.ok)meet(nextState,1,'',10)
  if (resolution.checkText) log.notes.push(resolution.checkText)

  const promotion = checkPromotion(nextState)
  const facts = [...resolution.facts]
  if (promotion) {
    const promoted = applyOps(nextState, promotion.ops, { source: 'promotion', label: '晋位' })
    log = mergeLogs(log, promoted.log)
    nextState = promoted.state
    facts.push(...promotion.facts)
  }

  markProgress(nextState,state)
  nextState.pendingEvent=finalEvent(nextState)
  const ending = nextState.pendingEvent?null:checkEnding(nextState)
  if (ending) {
    nextState = { ...nextState, ending }
    log.notes.push(`终局：${ending.title}`)
  }

  nextState.meta.updatedAt = Date.now()
  return {
    state: nextState,
    log,
    facts: {
      lines: facts.slice(0, 8),
      headline: resolution.headline,
      tone: resolution.tone,
    },
    event: nextState.pendingEvent,
    ending,
  }
}

function settle(state: GameState, input: TurnInput, ruling?:Ruling): TurnOutcome {
  if (state.ending) return noopOutcome(state, '这一局已经落幕了。')
  if (input.kind === 'event') return resolveEventTurn(state, input.optionId, ruling)
  if (state.pendingEvent) return noopOutcome(state, '先处置眼前这件事，再想别的。')
  if (input.kind==='attempt'){
    // 只信原话。禁止调用方指定骰面、风险、处罚、花费、目标或物品。
    const choice=planFreeText(state,input.text,input.style?{actionId:'attempt',style:input.style}:undefined)
    if(choice.kind!=='attempt')return noopOutcome(state,choice.kind==='input'?choice.issue.reason:'请按实际行动结算。')
    const outcome=resolveActionTurn(state,{kind:'action',actionId:'attempt'},attemptAction(state,choice.attempt))
    outcome.facts.attempt=outcome.facts.tone==='bad'?'failed':outcome.facts.tone==='good'?'progress':'ordinary'
    return outcome
  }
  if (input.kind==='household') return resolveHouseholdTurn(state,input.choice)
  if (input.kind==='useItem') return useFromBag(state,input.itemId)??noopOutcome(state,'这件物品暂时不能使用。')
  const outcome=input.kind === 'endDay' ? resolveEndDay(state) : resolveActionTurn(state, input, undefined, ruling)
  return outcome
}

export function resolveTurn(state:GameState,input:TurnInput,ruling?:Ruling):TurnOutcome {
  const result=settle(state,input,ruling)
  if(result.state.meta.turn!==state.meta.turn)completeReceipt(state,result)
  if(result.state.world.elapsed>state.world.elapsed)publishIssue(result.state)
  return result
}
