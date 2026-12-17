/** 判定：所有成功/失败都由这里掷骰，动作与事件共用。 */

import type { DicePlan, DiceRoll, SixStats, CheckResult, CheckTier, Difficulty, GameState, StatKey } from '../types'
import { clamp } from './data/balance'
import { DIFFICULTY } from './data/balance'
import { STATUS_BY_ID } from './data/statuses'
import { Rng } from './rng'

export interface CheckSpec {
  stat: StatKey
  difficulty: Difficulty
  bonus?: number
  ability?: keyof SixStats
  source?: string
  treatment?: boolean
}

const TIER_TEXT: Record<CheckTier, string[]> = {
  great: ['比预想的还要顺利', '办得格外漂亮', '这一回，结果好得出乎意料'],
  success: ['事情办成了', '总算如愿了', '这一回办得稳妥'],
  near: ['差一点就成了', '只差了最后一步', '几乎得手，还是差了些'],
  fail: ['这一回没能如愿', '事情没办成', '白费了一番心思'],
  disaster: ['事情办砸了', '这回栽了个大跟头', '事情比预想的糟得多'],
}

export function successful(tier: CheckTier): boolean {
  return tier === 'great' || tier === 'success'
}

export function tierLabel(tier: CheckTier): string {
  switch (tier) {
    case 'great':
      return '大成功'
    case 'success':
      return '成功'
    case 'near':
      return '差一点'
    case 'fail':
      return '失败'
    case 'disaster':
      return '大失败'
  }
}

export interface ContestSpec {
  attacker: StatKey
  defender: StatKey
  bonus?: number
  defendBonus?: number
  attackerValue?: number
  defenderValue?: number
  actor?: string
  ability?: keyof SixStats
  source?: string
}

const DIMENSION: Record<StatKey, keyof SixStats> = {
  appearance: 'empathy', scheme: 'politics', talent: 'craft', constitution: 'martial',
}
const LABEL: Record<keyof SixStats, string> = {
  empathy: '情商', politics: '权谋', craft: '技艺', martial: '武艺', intelligence: '智商', finance: '财商',
}
type Spec = CheckSpec | ContestSpec

export function abilityModifier(score:number) {
  return Math.floor((score-10)/2)
}

/** 展示记录上实际采用的数字。旧存档若用过其他规则，只列出当时的结果。 */
export function explainModifier({score,modifier,ability}:Pick<DicePlan,'score'|'modifier'|'ability'>){
  const change=modifier?(modifier<0?'减 ':'加 ')+Math.abs(modifier)+' 点':'不加减'
  if(modifier!==abilityModifier(score))return ability+'为 '+score+'，'+change+'。'
  const raw=(score-10)/2
  const number=(n:number)=>String(n).replace('-','−')
  return ability+'为 '+score+'，按（'+score+' − 10）÷ 2 = '+number(raw)+
    (Number.isInteger(raw)?'':'，向下取整为 '+number(modifier))+'，本次'+change+'。'
}

/** 预览和实掷共用此函数。数值只来自游戏状态与规则表，永远不接收模型参数。 */
export function dicePlan(state: GameState, spec: Spec): DicePlan {
  const contest = 'attacker' in spec
  const stat = contest ? spec.attacker : spec.stat
  const key = spec.ability ?? DIMENSION[stat]
  const opponent = contest && !!spec.actor
  const score = clamp(opponent ? (spec.attackerValue ?? 50) / 5
    : state.player.stats6?.[key] ?? state.player.attr[stat] / 5, 1, 20)
  const modifier = abilityModifier(score)
  const defense = contest ? spec.defenderValue ?? 50 : DIFFICULTY[spec.difficulty]
  const dc = clamp(11 + (defense - 45) / 5, 5, 24)
  const points = (spec.bonus ?? 0) - (contest ? spec.defendBonus ?? 0 : 0)
  const adjustment = Math.sign(points) * clamp(Math.abs(points) / 5, 0, 5) || 0
  const conditions: string[] = []
  const signs = new Set<number>()
  if (!opponent) {
    for (const effect of state.player.statuses) {
      // 就诊时不让伤病本身或收押状态妨碍救治。
      if(!contest&&spec.treatment&&['cold','insomnia','sickly','injured','detained'].includes(effect.id))continue
      const status = STATUS_BY_ID[effect.id]
      const delta = status?.checkMods?.[stat]
      if (effect.until <= state.world.elapsed || !delta) continue
      conditions.push(status.name + (delta > 0 ? '（优势）' : '（劣势）'))
      signs.add(Math.sign(delta))
    }
  }
  const edge = signs.size !== 1 ? 0 : signs.has(1) ? 1 : -1
  const chance = rollChance({modifier,adjustment,dc,edge})
  return {
    actor: contest && spec.actor ? spec.actor : '你', ability: LABEL[key], score, modifier, adjustment, dc,
    source: spec.source ?? (contest ? '对抗' : '事势'), conditions, edge, chance,
  }
}

// 1、20 点始终按天然骰面处理。普通骰还需落在高/低点区才触发极端结果。
export function neededRoll(plan: Pick<DicePlan,'dc'|'modifier'|'adjustment'>){
  return clamp(plan.dc-plan.modifier-plan.adjustment,2,20)
}

export function rollChance(plan: Pick<DicePlan,'dc'|'modifier'|'adjustment'|'edge'>){
  const p=(21-neededRoll(plan))/20
  const chance=plan.edge===1 ? 1-(1-p)**2 : plan.edge===-1 ? p**2 : p
  return Number((chance*100).toFixed(2))
}

export function rollTier(roll: number, total: number, target: number): CheckTier {
  const margin = total - target
  return roll === 20 ? 'great' : roll === 1 ? 'disaster'
    : roll >= 17 && margin >= 5 ? 'great' : margin >= 0 ? 'success' : margin >= -2 ? 'near'
    : roll <= 4 && margin <= -7 ? 'disaster' : 'fail'
}

export function rollD20(plan: DicePlan, rng: Rng): DiceRoll {
  const dice = [rng.int(1, 20)]
  if (plan.edge) dice.push(rng.int(1, 20))
  const roll = plan.edge > 0 ? Math.max(...dice) : Math.min(...dice)
  const total = roll + plan.modifier + plan.adjustment
  const tier = rollTier(roll, total, plan.dc)
  const record: DiceRoll = { ...plan, dice, roll, total, tier }
  rng.checks.push(record)
  return record
}

// 在实际需要判定时才向上层申请裁定。散步未偶遇等分支不请求模型。
export class PendingCheck {
  constructor(readonly plan:DicePlan){}
}

function resolve(state: GameState, spec: Spec, rng: Rng): CheckResult {
  const plan=dicePlan(state,spec)
  const stat = 'attacker' in spec ? spec.attacker : spec.stat
  if (rng.ruling==='preview') throw new PendingCheck(plan)
  if (typeof rng.ruling==='object') {
    const {tier,reason}=rng.ruling
    rng.checks.push({mode:'ai',actor:plan.actor,ability:plan.ability,tier,reason})
    return {stat,statValue:plan.score,difficulty:plan.dc,bonus:plan.modifier+plan.adjustment,tier,
      text:plan.ability+'·'+tierLabel(tier)}
  }
  const result = rollD20(plan, rng)
  if(rng.ruling==='fallback')result.fallback=true
  return {
    stat, statValue: result.score, difficulty: result.dc, bonus: result.modifier + result.adjustment,
    chance: result.chance, roll: result.roll, margin: result.total - result.dc, tier: result.tier,
    text: result.ability + '·' + rng.pick(TIER_TEXT[result.tier]),
  }
}

export function resolveCheck(state: GameState, spec: CheckSpec, rng: Rng): CheckResult {
  return resolve(state, spec, rng)
}

export function resolveContest(state: GameState, spec: ContestSpec, rng: Rng): CheckResult {
  return resolve(state, spec, rng)
}
