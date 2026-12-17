/** 出身 / 性情 / 志向：开局的三层差异，决定起手数值与专属事件倾向。 */

import type { AmbitionId, Attributes, OriginId, RankId, TemperId } from '../../types'

export interface ModBundle {
  attr?: Partial<Attributes>
  silver?: number
  suspicion?: number
  merit?: number
}

export interface NpcAffinity {
  npc: string
  value: number
}

export interface OriginDef {
  id: OriginId
  name: string
  subtitle: string
  desc: string
  rank: RankId
  mods: ModBundle
  affinity: NpcAffinity[]
  perks: string[]
  risks: string[]
  /** 建议姓氏，自定义时可改 */
  surname: string
  tags: string[]
}

export const ORIGINS: OriginDef[] = [
  {
    id: 'manchu',
    name: '河西贵女',
    subtitle: '陇原望族 · 姜氏',
    desc: '祖父是议政大臣，姑母嫁入宗室。你在府里学骑射，也学规矩。长辈议事时，许多人等着看祖父的脸色才开口。',
    rank: 'daying',
    surname: '姜',
    mods: {
      attr: { appearance: 8, talent: -2, scheme: 2, constitution: 4 },
      silver: 500,
    },
    affinity: [
      { npc: 'dowager', value: 12 },
      { npc: 'empress', value: 4 },
      { npc: 'huifei', value: -8 },
    ],
    perks: ['家族撑腰：前朝有人替你说话', '太后初见即有几分故旧情面'],
    risks: ['树大招风：宠妃一党视你为劲敌'],
    tags: ['河西', '贵女', '有靠山'],
  },
  {
    id: 'hanlin',
    name: '南陵才女',
    subtitle: '南陵书院 · 沈氏',
    desc: '父亲在翰林院做侍读，家藏三千卷。你能诗善画，也曾听人隔着帘子，拿你的一首诗议论你的婚事。',
    rank: 'daying',
    surname: '沈',
    mods: {
      attr: { appearance: 5, talent: 15, scheme: 3, constitution: -5 },
      silver: 200,
    },
    affinity: [
      { npc: 'emperor', value: 8 },
      { npc: 'wanpin', value: 6 },
      { npc: 'huifei', value: -4 },
    ],
    perks: ['才艺出众：献艺、代笔、伴读都易得帝心', '皇帝雅好诗文，初见便有话可谈'],
    risks: ['家族根基浅：前朝无人，出了事只能靠自己'],
    tags: ['南陵', '才女', '清流'],
  },
  {
    id: 'bondservant',
    name: '少府监家役',
    subtitle: '少府监家役 · 苏氏',
    desc: '家人在少府监当差，认得宫里的角门，也熟悉管事内侍的脾气。同一扇门，昨日车轿成行，今日无人肯叩，这样的事你见过。',
    rank: 'daying',
    surname: '苏',
    mods: {
      attr: { appearance: 6, talent: 2, scheme: 12, constitution: 2 },
      silver: 80,
    },
    affinity: [
      { npc: 'lidequan', value: 20 },
      { npc: 'chunguiren', value: 8 },
      { npc: 'empress', value: -4 },
    ],
    perks: ['熟门熟路：打探、打点、构陷的成功率更高', '总管内侍愿意卖你几分旧情'],
    risks: ['出身低微：晋位更慢，太后不喜「小人秧子」'],
    tags: ['家役', '少府监家眷', '人脉'],
  },
  {
    id: 'mongol',
    name: '澜国和亲贵女',
    subtitle: '澜国王庭 · 闻氏',
    desc: '你在澜国的海岛上长大，骑得烈马，喝得烈酒。王室与北庭有亲，太后盼着这桩婚事能换来边地安宁。',
    rank: 'changzai',
    surname: '闻',
    mods: {
      attr: { appearance: 6, talent: -8, scheme: -4, constitution: 14 },
      silver: 400,
      merit: 4,
    },
    affinity: [
      { npc: 'dowager', value: 10 },
      { npc: 'empress', value: -6 },
      { npc: 'chunguiren', value: 6 },
    ],
    perks: ['和亲身份：太后与陛下都要给三分体面', '体魄强健：不易病倒，怀胎更稳'],
    risks: ['不通文墨：诗会、献艺类场合易出丑', '性子直，宫里人背地里说你「草原上的野马」'],
    tags: ['北庭', '和亲', '体健'],
  },
  {
    id: 'sinner',
    name: '罪臣之女',
    subtitle: '原正二品河道总督之女 · 顾氏',
    desc: '父亲因河工亏空下狱，家产抄没。家里人搬去亲戚家借住。你记得那年河水涨到了哪里，也记得父亲收在书房的旧图。',
    rank: 'daying',
    surname: '顾',
    mods: {
      attr: { appearance: 12, talent: 10, scheme: 4, constitution: -6 },
      silver: -200,
      suspicion: 18,
    },
    affinity: [
      { npc: 'empress', value: -8 },
      { npc: 'dowager', value: -8 },
      { npc: 'gu_yunzhao', value: 10 },
    ],
    perks: ['绝色：伴寝、争宠先天占优', '熟悉河工旧事，能从旧图中看出疑点'],
    risks: ['旧案缠身：父亲的案子随时会被人翻出来', '娘家无人：家族值极低，晋位艰难'],
    tags: ['罪臣之后', '绝色', '旧案'],
  },
]

export const ORIGIN_BY_ID: Record<OriginId, OriginDef> = Object.fromEntries(
  ORIGINS.map((origin) => [origin.id, origin]),
) as Record<OriginId, OriginDef>

export interface TemperDef {
  id: TemperId
  name: string
  desc: string
  mods: ModBundle
  affinity: NpcAffinity[]
  tag: string
}

export const TEMPERS: TemperDef[] = [
  {
    id: 'gentle',
    name: '温婉',
    desc: '人前肯留几分余地，旁人有难处也愿找你商量。只是碰上得寸进尺的，少不得要费些口舌。',
    mods: { attr: { scheme: -4 }, },
    affinity: [
      { npc: 'dowager', value: 10 },
      { npc: 'empress', value: 6 },
    ],
    tag: '温婉',
  },
  {
    id: 'clever',
    name: '聪慧',
    desc: '一件事听过一遍就记住了。该提醒人的时候你会提醒，也知道什么时候最好装作忘了。',
    mods: { attr: { talent: 8, scheme: 6, constitution: -3 } },
    affinity: [
      { npc: 'emperor', value: 6 },
      { npc: 'wanpin', value: 4 },
    ],
    tag: '聪慧',
  },
  {
    id: 'resolute',
    name: '刚烈',
    desc: '当面受了委屈，哪怕满屋子坐着长辈，你也要把道理说清。',
    mods: { attr: { constitution: 8, scheme: 2 }, },
    affinity: [
      { npc: 'dowager', value: -6 },
      { npc: 'gu_yunzhao', value: 8 },
    ],
    tag: '刚烈',
  },
  {
    id: 'innocent',
    name: '天真',
    desc: '别人说什么，你总肯先信上几分。有人舍不得骗你，也有人专挑这点便宜占。',
    mods: { attr: { appearance: 6, scheme: -10 }, suspicion: -4 },
    affinity: [
      { npc: 'chunguiren', value: 12 },
      { npc: 'emperor', value: 4 },
    ],
    tag: '天真',
  },
]

export const TEMPER_BY_ID: Record<TemperId, TemperDef> = Object.fromEntries(
  TEMPERS.map((temper) => [temper.id, temper]),
) as Record<TemperId, TemperDef>

export interface AmbitionDef {
  id: AmbitionId
  name: string
  desc: string
  mods: ModBundle
  tag: string
  /** 终局评语倾向 */
  leaning: string
}

export const AMBITIONS: AmbitionDef[] = [
  {
    id: 'favor',
    name: '争宠',
    desc: '盼有一天，陛下散了朝，会自己想起来看你。',
    mods: { attr: { appearance: 3 }, },
    tag: '争宠',
    leaning: '宠',
  },
  {
    id: 'power',
    name: '权柄',
    desc: '六宫议事，你想坐在能拿主意的那把椅子上。',
    mods: { attr: { scheme: 3 } },
    tag: '权柄',
    leaning: '权',
  },
  {
    id: 'love',
    name: '真情',
    desc: '你想遇见一个能交心的人，有些话只说给彼此听。',
    mods: { attr: { appearance: 4 } },
    tag: '真情',
    leaning: '情',
  },
  {
    id: 'freedom',
    name: '自由',
    desc: '将来住在哪里，同谁过日子，你想自己选。',
    mods: { attr: { constitution: 4, scheme: 4 }, silver: 100 },
    tag: '自由',
    leaning: '自由',
  },
  {
    id: 'survive',
    name: '求生',
    desc: '盼一家人都平安，自己也能在宫里安稳过活。',
    mods: { attr: { constitution: 6 }, silver: 200, suspicion: -5 },
    tag: '求生',
    leaning: '生',
  },
]

export const AMBITION_BY_ID: Record<AmbitionId, AmbitionDef> = Object.fromEntries(
  AMBITIONS.map((ambition) => [ambition.id, ambition]),
) as Record<AmbitionId, AmbitionDef>

/** 开局基础属性（再叠加三层修正） */
export const BASE_ATTR: Attributes = {
  appearance: 45,
  talent: 40,
  scheme: 40,
  constitution: 50,
}

export const BASE_RESOURCES = {
  silver: 300,
  suspicion: 0,
  merit: 0,
}
