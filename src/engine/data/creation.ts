import type { OriginId, RankId, SixStats } from '../../types'

export interface DifficultyDef {
  id: string
  name: string
  points: number
  hazard: number
  crisis: number
  loss: number
}

export const DIFFICULTIES: DifficultyDef[] = [
  { id: 'desperate', name: '九死一生', points: 10, hazard: 1.35, crisis: -2, loss: 1.3 },
  { id: 'perilous', name: '步步惊心', points: 30, hazard: 1.2, crisis: -1, loss: 1.15 },
  { id: 'tide', name: '风口浪尖', points: 40, hazard: 1.1, crisis: 0, loss: 1.05 },
  { id: 'rise', name: '平步青云', points: 60, hazard: 1, crisis: 0, loss: 1 },
  { id: 'noble', name: '金枝玉叶', points: 80, hazard: .85, crisis: 1, loss: .85 },
  { id: 'destined', name: '凤命天成', points: 100, hazard: .72, crisis: 2, loss: .7 },
]

export interface CreationOption {
  id: string
  name: string
  cost: 40 | 20 | 10
  tier: 40 | 20 | 10
  type: string
  desc: string
  stats: Partial<SixStats>
  rank?: RankId
  silver?: number
  legacyOrigin?: OriginId
}

const ORIGIN_ROWS: Row[] = [
  { id: 'power40', name: '权臣之女', type: '从政', desc: '父亲执掌朝政，来拜年的多是门生。', rank: 'guiren', legacyOrigin: 'manchu' },
  { id: 'power20', name: '京官之女', type: '从政', desc: '父亲在京做官，常带回些朝里的消息。', rank: 'changzai', legacyOrigin: 'hanlin' },
  { id: 'power10', name: '小吏之女', type: '从政', desc: '父亲在县衙当差，家中少有贵客。', rank: 'daying', legacyOrigin: 'hanlin' },
  { id: 'martial40', name: '将门虎女', type: '从军', desc: '父亲是边关名将，军中多有故交。', rank: 'guiren', legacyOrigin: 'mongol' },
  { id: 'martial20', name: '武官之女', type: '从军', desc: '长在北庭军营，骑马比坐轿还自在。', rank: 'changzai', legacyOrigin: 'mongol' },
  { id: 'martial10', name: '军户之女', type: '从军', desc: '家里代代从军，搬家时自己扛铺盖。', rank: 'daying', legacyOrigin: 'mongol' },
  { id: 'foreign40', name: '和亲公主', type: '异邦', desc: '澜国王女，与北庭王室有亲，奉命和亲。', rank: 'guiren', legacyOrigin: 'mongol' },
  { id: 'foreign20', name: '藩部贵女', type: '异邦', desc: '出自归附的藩部，与边地各家都有往来。', rank: 'changzai', legacyOrigin: 'mongol' },
  { id: 'foreign10', name: '异邦商女', type: '异邦', desc: '随商队走边市，听得懂几地方言。', rank: 'daying', legacyOrigin: 'hanlin' },
  { id: 'wealth40', name: '盐商巨贾', type: '经商', desc: '家里的盐船沿澧水排出去，望不见头。', rank: 'guiren', legacyOrigin: 'hanlin' },
  { id: 'wealth20', name: '织造千金', type: '经商', desc: '澧南织造之家，寻常衣料也讲究织工。', rank: 'changzai', legacyOrigin: 'hanlin' },
  { id: 'wealth10', name: '商贾之女', type: '经商', desc: '家里有间铺子，年年能存下些余钱。', rank: 'daying', legacyOrigin: 'hanlin' },
]

const TALENT_ROWS: Row[] = [
  { id: 'appearance40', name: '天人之姿', type: '容貌', desc: '满座宾客，散席后都还记得你的模样。' },
  { id: 'appearance20', name: '清秀佳人', type: '容貌', desc: '初见清秀，笑起来格外动人。' },
  { id: 'appearance10', name: '眉目清秀', type: '容貌', desc: '眉眼端正，稍一梳妆便有精神。' },
  { id: 'eq40', name: '八面玲珑', type: '情商', desc: '席间再难接的话，你也能接得两边欢喜。' },
  { id: 'eq20', name: '善解人意', type: '情商', desc: '人家还没开口，你已看出有何不便。' },
  { id: 'eq10', name: '直言快语', type: '情商', desc: '有话直说，爽快，也难免唐突。' },
  { id: 'iq40', name: '过目成诵', type: '智商', desc: '书读过一遍，合上便能从头背到尾。' },
  { id: 'iq20', name: '冰雪聪明', type: '智商', desc: '先生才开个头，你已猜到后半句。' },
  { id: 'iq10', name: '心思细腻', type: '智商', desc: '旁人略过的小错，你多半能看出来。' },
  { id: 'martial40', name: '龙筋虎骨', type: '武力', desc: '筋骨强健，一整担水挑上坡也不歇脚。' },
  { id: 'martial20', name: '身强体健', type: '武力', desc: '走上十几里山路，回来还有兴致逛街。' },
  { id: 'martial10', name: '底子结实', type: '武力', desc: '换季时旁人病倒，你往往撑得住。' },
  { id: 'politics40', name: '七窍玲珑', type: '权谋', desc: '听人争了几句，便能猜到谁在背后得利。' },
  { id: 'politics20', name: '心思缜密', type: '权谋', desc: '答应一件事前，先把难处想个周全。' },
  { id: 'politics10', name: '略有心计', type: '权谋', desc: '知道人情有来有往，偶尔也会算错。' },
]

const SKILL_ROWS: Row[] = [
  { id: 'arts40', name: '四艺皆精', type: '琴棋书画', desc: '琴棋书画，随便挑一样都敢上场。' },
  { id: 'arts20', name: '四艺略通', type: '琴棋书画', desc: '能与人对弈合奏，字画也拿得出手。' },
  { id: 'arts10', name: '初识四艺', type: '琴棋书画', desc: '识谱懂棋，字画刚入门。' },
  { id: 'ride40', name: '骑射惊鸿', type: '骑射舞艺', desc: '纵马时身手利落，起舞也踩得准鼓点。' },
  { id: 'ride20', name: '骑射娴熟', type: '骑射舞艺', desc: '在白鹿围场随驾骑行，能从容跟上。' },
  { id: 'ride10', name: '初学骑射', type: '骑射舞艺', desc: '骑马能坐稳，射艺刚入门。' },
  { id: 'kitchen40', name: '医厨双绝', type: '厨艺医术', desc: '能诊脉辨药，也能按各人体质做药膳。' },
  { id: 'kitchen20', name: '厨医皆通', type: '厨艺医术', desc: '懂些医理，会按时节搭配药膳。' },
  { id: 'kitchen10', name: '粗通厨医', type: '厨艺医术', desc: '会看方煎药，也拿手几样家常菜。' },
  { id: 'needle40', name: '飞针走线', type: '针线女红', desc: '能把补过的破口绣成一朵新花。' },
  { id: 'needle20', name: '针线娴熟', type: '针线女红', desc: '裁衣合身，翻到里衬也见针脚齐整。' },
  { id: 'needle10', name: '初通针线', type: '针线女红', desc: '会缝补，能独自做一只小荷包。' },
  { id: 'book40', name: '博闻善算', type: '知识算账', desc: '经史读得熟，几本旧账也理得清。' },
  { id: 'book20', name: '知书识算', type: '知识算账', desc: '能写书信，管得好一间小库房。' },
  { id: 'book10', name: '粗通文算', type: '知识算账', desc: '认得常用字，算得清日常开销。' },
  { id: 'scheme40', name: '城府深沉', type: '心机能力', desc: '心里已有打算，面上还能照常谈笑。' },
  { id: 'scheme20', name: '心思缜密', type: '心机能力', desc: '经手的事留底，托人办事也有后手。' },
  { id: 'scheme10', name: '略有心计', type: '心机能力', desc: '懂得先探口风，有时藏不住心思。' },
  { id: 'eye40', name: '洞若观火', type: '眼力行为', desc: '只看座次和谁先开口，便知道谁做主。' },
  { id: 'eye20', name: '察言观色', type: '眼力行为', desc: '见人神色略变，便知道该不该往下说。' },
  { id: 'eye10', name: '会看眼色', type: '眼力行为', desc: '听得出别人话里的不快。' },
]

type Pair = [keyof SixStats,keyof SixStats]
type Row = Omit<CreationOption,'tier'|'cost'|'stats'>
const expand = (rows: Row[], pairs:Record<string, Pair>, origin=false): CreationOption[] =>
  rows.map(row => {
    const tier = Number(row.id.slice(-2)) as 40 | 20 | 10
    const i = [10,20,40].indexOf(tier)
    const family = row.id.slice(0,-2)
    const [major, minor] = pairs[family]
    const silver = origin ? (family==='wealth'?[240,400,700]:[160,240,360])[i] : undefined
    const sub = (origin ? [0,1,1] : [1,1,2])[i]
    return { ...row, tier, cost:tier, silver, stats:{[major]:i+1,...(sub?{[minor]:sub}:{})} }
  })
export const ORIGIN_OPTIONS = expand(ORIGIN_ROWS, {
  power:['politics','finance'],martial:['martial','politics'],foreign:['empathy','intelligence'],wealth:['finance','empathy']
},true)
export const TALENT_OPTIONS = expand(TALENT_ROWS, {
  appearance:['empathy','craft'],eq:['empathy','politics'],iq:['intelligence','craft'],
  martial:['martial','empathy'],politics:['politics','intelligence']
})
export const SKILL_OPTIONS = expand(SKILL_ROWS, {
  arts:['craft','empathy'],ride:['martial','craft'],kitchen:['intelligence','craft'],
  needle:['craft','finance'],book:['finance','intelligence'],scheme:['politics','intelligence'],eye:['empathy','politics']
})
export const initialSilver = (base:number, unspent:number) => base + Math.min(120, Math.max(0,unspent)*2)
export function difficultyFor(id?:string){return DIFFICULTIES.find(x=>x.id===id)??DIFFICULTIES[3]}

export const ORIGIN_TYPES = [...new Set(ORIGIN_ROWS.map(row => row.type))]
export const TALENT_TYPES = ['容貌', '情商', '智商', '武力', '权谋']
export const SKILL_TYPES = ['琴棋书画', '骑射舞艺', '厨艺医术', '针线女红', '知识算账', '心机能力', '眼力行为']

// 同名编号（如 martial40）在各栏含义不同，取特定栏的选项时使用对应的选项表。
export const BY_ID = new Map([...ORIGIN_OPTIONS, ...TALENT_OPTIONS, ...SKILL_OPTIONS].map((item) => [item.id, item]))

export function statsWith(...options: Array<CreationOption | null>): SixStats {
  const stats: SixStats = { intelligence: 6, empathy: 6, finance: 6, politics: 6, craft: 6, martial: 6 }
  for (const option of options) {
    if (!option) continue
    for (const [key, value] of Object.entries(option.stats)) stats[key as keyof SixStats] += value ?? 0
  }
  return stats
}
// 阿棠十六岁，承祐三十四岁。开局年龄须保留姊妹与兄长的长幼关系。
export const MIN_START_AGE = 17
export const MAX_START_AGE = 33
export const defaultStartAge = (originId?: string) => originId === 'foreign40' ? 29 : 17
export function validStartAge(age?: number): age is number {
  return age !== undefined && Number.isInteger(age) && age >= MIN_START_AGE && age <= MAX_START_AGE
}

