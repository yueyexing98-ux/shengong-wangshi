/** 状态按到期日移除，判定时按正负方向提供优势或劣势。 */

import type { StatKey } from '../../types'

export interface StatusDef {
  id: string
  name: string
  desc: string
  tone: 'good' | 'bad' | 'neutral'
  /** 所有判定加/减 */
  checkMods?: Partial<Record<StatKey, number>>
  /** 禁止的行动 */
  blocks?: string[]
}

export const STATUSES: StatusDef[] = [
  {
    id: 'cold',
    name: '风寒',
    desc: '咳得夜里睡不稳，白天也提不起精神。可请医官来看看。',
    tone: 'bad',
    checkMods: { appearance: -3, talent: -5, scheme: -5, constitution: -6 },
  },
  {
    id: 'graced',
    name: '盛宠',
    desc: '近日颇得圣心，若想求见或献艺，正是时候。',
    tone: 'good',
    checkMods: { appearance: 5, talent: 3 },
  },
  {
    id:'injured',name:'受伤',tone:'bad',
    desc:'伤处使不上力。可以请医官治伤，也会随时间痊愈。',
    checkMods:{constitution:-6,talent:-3},
  },
  {
    id:'detained',name:'监禁',tone:'bad',
    desc:'在典正司收押。可以申诉、就医或休养，期满自动释放。',
    checkMods:{appearance:-6,constitution:-4,scheme:-5},
    blocks:['serve','visit','gift','plot','secret','garden','greet','plead','tea','flower','audience','befriend','perform','investigate','bribe','charity','correspond','affairs'],
  },
  {
    id: 'grounded',
    name: '禁足',
    desc: '奉命留在住处思过。这几日不能外出，也不便托人送礼。',
    tone: 'bad',
    checkMods: { appearance: -4, scheme: -6 },
    blocks: ['serve', 'visit', 'gift', 'plot', 'secret', 'garden', 'greet','plead','tea','flower'],
  },
  {
    id: 'miscarriage',
    name: '小产',
    desc: '失了孩子，身子还虚，眼下最要紧的是好好休养。',
    tone: 'bad',
    checkMods: { appearance: -6, constitution: -10, scheme: -4 },
  },
  {
    id: 'dowager_favor',
    name: '太后青眼',
    desc: '太后乐意听你说话。有她照拂，办事顺当些。',
    tone: 'good',
    checkMods: { scheme: 4, constitution: 3 },
  },
  {
    id: 'imperial_displeasure',
    name: '帝心不悦',
    desc: '陛下余怒未消，这几日求见或献艺都难讨好。',
    tone: 'bad',
    checkMods: { appearance: -5, talent: -3 },
  },
  {
    id: 'rumor',
    name: '流言缠身',
    desc: '闲话还在传。这时候开口，旁人难免多想一层。',
    tone: 'bad',
    checkMods: { scheme: -4 },
  },
  {
    id: 'sickly',
    name: '病弱',
    desc: '走不了几步便气短，歇一会儿才缓得过来。',
    tone: 'bad',
    checkMods: { constitution: -8, appearance: -3 },
  },
  {
    id: 'blessed',
    name: '佛前清净',
    desc: '佛堂里坐了些时候，心里渐渐清静下来。',
    tone: 'good',
  },
  {
    id: 'insomnia',
    name: '心神不宁',
    desc: '夜里醒了几回，白天听人说话也容易走神。',
    tone: 'bad',
    checkMods: { scheme: -6, talent: -4 },
  },
]

export const STATUS_BY_ID: Record<string, StatusDef> = Object.fromEntries(
  STATUSES.map((status) => [status.id, status]),
)
