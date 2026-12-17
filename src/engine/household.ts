import type { GameState, NpcState } from '../types'
import { week } from './chronicle'
import { hashString } from './rng'
import { rankDef } from './data/ranks'
import { BAL } from './data/balance'
import { aff, res, type Op } from './ops'

export const habits = {
  usual: '循例起居',
  thrift: '精打细算',
  quiet: '闭门调养',
  courtesy: '照应礼数',
  nursery: '多陪孩子',
}
export type Habit = keyof typeof habits
export type Household = {
  habit: Habit
  choices: { week: number; scene: string; option: string; title: string; label: string }[]
  reports: { week: number; note: string; habit: Habit }[]
}

export function restoreHousehold(input?: Household): Household {
  const valid = (value: unknown) => typeof value === 'string' && Object.hasOwn(habits, value)
  return {
    habit: input && valid(input.habit) ? input.habit : 'usual',
    choices: Array.isArray(input?.choices) ? input.choices.filter(row => row && Number.isInteger(row.week)
      && [row.scene,row.option,row.title,row.label].every(text => typeof text === 'string')).slice(-90) : [],
    reports: Array.isArray(input?.reports) ? input.reports.filter(row => row && valid(row.habit)
      && typeof row.note === 'string' && Number.isInteger(row.week)).slice(-6) : [],
  }
}

export function present(state: GameState, id: string): NpcState | undefined {
  return state.npcs.find(npc => npc.id === id && npc.present && npc.alive)
}

export function hasCondition(state: GameState, id: string) {
  return state.player.statuses.some(effect => effect.id === id && effect.until > state.world.elapsed)
}

export function youngest(state: GameState) {
  return state.player.children.at(-1)
}

/** 已经做过的起居小事。每周换一组细节，翻看和读档均不掷骰、不推进时间。 */
export function householdScenes(state: GameState) {
  const { player, world } = state
  const rank = rankDef(player.rank).level
  if(hasCondition(state,'detained'))return [
    '你就着一盆温水梳洗，坐到窗下等人来问话。',
    '你用过送来的粥饭，把空碗放回木盘。',
    '你将先前说过的话想了一遍，把记得清的日子写在纸上。',
    '你听着门外换值的脚步声，把衣裳拢紧了些。',
    '你把薄被拉到肩头，侧过身去听更鼓。'
  ]
  const confined = hasCondition(state,'grounded')
  const child = youngest(state)
  const ill = ['insomnia','sickly','cold','miscarriage','injured'].some(id => hasCondition(state,id))
  const away = !confined && player.residence?.locationId && world.locationId !== player.residence.locationId
  const turn = hashString(state.meta.seed + '-routine') + week(state)
  const pick = (...lines: string[]) => lines[turn % lines.length]
  const [food,detail] = {
    春:['荠菜馄饨','你用瓷匙挑破一只荠菜馄饨，等热气散了才入口。'],
    夏:['荷叶粥','你舀了半碗荷叶粥，配着脆生生的酱瓜吃了。'],
    秋:['桂花蒸栗','你剥了几颗桂花蒸栗，指尖沾上了一点桂花糖。'],
    冬:['热汤饼','你捧着碗吃完热汤饼，连指尖也暖了。']
  }[world.season]
  const meal = pick(
    '你用过' + food + '，捧着一盏温茶歇了片刻。',
    '你慢慢吃完' + food + '，拿温水漱了口。',
    detail,
    away || rank < 2 ? '你吃完' + food + '，用帕子揩净嘴角。'
      : rank < 4 ? '你用过' + food + '，把新送来的时蔬也各尝了一口。'
      : '你尝了几样小菜，挑出一碟嫩笋，配着' + food + '吃了。'
  )
  const midday = player.pregnancy ? pick('你把午膳分作两份，先吃了一小碗，余下的留着睡醒再用。','你将膳食分成两份，趁热吃了些' + food + '。')
    : ill ? pick('你就着两碟小菜喝了半碗白粥，身上渐渐暖了。','你喝了碗温热的米汤，靠在软枕上歇了片刻。')
    : meal
  if (away) return [
    '你理了理衣襟，拂去裙边沾上的浮尘。', midday,
    pick('你歇脚时喝了两口茶，把松了的腕绳重新系好。','你从袖中摸出帕子，擦净指尖沾上的一点墨。'),
    '你就着灯火抚平袖口的折痕，又把披风拢紧了些。',
    '你揉了揉酸胀的眼角，听着远处的更声渐渐停了。'
  ]
  const dawn = confined ? '你梳洗妥当，照旧托人递了安帖。'
    : rank === 8 ? '你梳洗过后，把各宫送来的问安帖一一看过。'
    : pick('你对镜绾好了发，挑了一支素簪别在鬓边。','你洗过脸，拿温热的帕子敷了片刻眼睛。', '你喝了小半盏温水，把衣领上的盘扣逐颗系好。',
      '你坐在窗前梳头，顺手把梳齿间缠着的散发拢了起来。')
  const afternoon = confined ? '你在窗下临了半页小楷，把笔洗净搁回架上。'
    : child ? pick('你坐在榻边，听' + child.name + '睡醒后咿呀了好一阵。','你替' + child.name + '理好睡乱的衣领，轻轻拍了拍后背。')
    : /雨|雪/.test(world.weather) ? '你在窗边读了几页书，合上时夹了一截丝线作记号。'
    : pick('你在午睡后抿了两口清茶，起身松了松肩背。','你把绣绷上的线头收好，揉了揉发酸的手腕。', '你翻书时掉出一朵干花，又把它轻轻压回了书页间。',
      '你坐在窗下，把绣篮里几绺打结的丝线理顺了。')
  const night = player.pregnancy ? '你用软枕垫着腰，靠在榻上歇了好一会儿。'
    : pick('你取下发簪，用木梳把长发慢慢梳顺。', '你剪短了灯芯，把白日看过的书放回架上。',
      '你洗净双手，挑了一点香膏，细细揉进指缝里。', '你用过晚膳，坐在灯下补好了袖口松脱的两针。')
  const late = pick('你把灯捻小了些，将床边的绣鞋并拢放好。','你放下半幅床帐，掖好被角，听了片刻更声。',
    '你温了温手，把枕边那本书合上了。','你卸下耳坠，一对一对收进妆匣。')
  return [dawn, midday, afternoon, night, late]
}

export function timelyActions(slot: number): string[] {
  return [['greet'],['medicine'],['garden','visit'],['plead','perform'],[]][slot] ?? []
}

interface Plan {
  hint: string
  note: string
  ops: Op[]
}

export function planFor(state: GameState, habit: Habit): Plan {
  const player = state.player
  const rank = rankDef(player.rank).level
  const passive = (hint: string, note: string): Plan => ({hint, note, ops:[]})
  if (hasCondition(state,'detained'))return passive('监禁期间原来的生活安排暂缓，获释后照旧。','典正司递进了换洗衣物，原来的生活安排暂缓。')
  if (habit === 'thrift') {
    const saving = Math.min(120 - player.silver, rank < 3 ? 6 : 10)
    const hint = '手头不足 120 两时，每周省下' + (rank < 3 ? ' 6' : ' 10') + ' 两，最多攒到 120 两。'
    return saving > 0 ? {hint, ops:[res('silver',saving)],note:'对过采买簿，省下了' + saving + '两碎银。'}
      : passive(hint,'余银够用，采买照旧。')
  }
  if (habit === 'quiet') {
    const ops: Op[] = []
    if (player.suspicion > 0) ops.push(res('suspicion',-2))
    const cure = player.statuses.find(effect => ['cold','insomnia'].includes(effect.id) && effect.until > state.world.elapsed + 7)
    if (cure) ops.push({t:'cure',id:cure.id})
    return { hint:'每周减 2 点嫌疑。周末若仍有风寒或心神不宁，治好其中一项。',ops,
      note:cure ? '几日静养下来，' + (cure.id==='cold'?'风寒已退。':'夜里能睡安稳了。') : player.suspicion ? '闭门谢客几日，外头的闲话渐渐少了。':'宫人挡了闲客，屋里清静。' }
  }
  if (habit === 'courtesy') {
    const hint = '每周花 8 两给相识的太后或皇后送礼，优先太后。好感加 2，最多到 35。禁足或无人可送时不花钱。'
    const elder = (rank===8 ? ['dowager'] : ['dowager','empress']).map(id=>present(state,id))
      .find(npc=>npc?.met && npc.affection < 35)
    if (!elder) return passive(hint,'暂无需要代送的节礼，银子留在匣中。')
    if (player.silver < 8 || hasCondition(state,'grounded')) return passive(hint,player.silver < 8 ? '不够置办礼物，这回只递了安帖。':'禁足期间停了送礼。')
    return {hint,ops:[res('silver',-8),aff(elder.id,Math.min(2,35-elder.affection))],note:elder.title+'收下了随安帖送去的小点心。'}
  }
  if (habit === 'nursery') {
    const hint = '每周多陪陪与你最生疏的孩子。亲近加 2，最多到 70。'
    const closeness = (id:string) => state.counters['bond_'+id] ?? 50
    const child = [...player.children].sort((left,right)=>closeness(left.id)-closeness(right.id))[0]
    if (!child || closeness(child.id)>=70) return passive(hint,child ? '孩子们已经很亲近你。':'尚无孩子需要照看。')
    return {hint,ops:[{t:'bond',child:child.id,v:Math.min(2,70-closeness(child.id))}],note:child.name+'听你唱到熟悉的地方，悄悄攥住了你的衣角。'}
  }
  return passive('宫人照例打理衣膳、安帖和轮值，不另花银两。','衣膳与轮值都按旧例办妥。')
}

export function closeHouseholdWeek(before: GameState, next: GameState) {
  const book = next.household ??= restoreHousehold()
  const plan = planFor(before,book.habit)
  const notes = [plan.note]
  const facts = plan.ops.length ? [plan.note] : []
  if (next.world.elapsed % BAL.stipendEveryDays === 0) notes.push('份例到账 ' + rankDef(before.player.rank).stipend + ' 两。')
  if (before.world.season !== next.world.season) {
    const change = {春:'换下了厚帘，窗下摆了一盆水仙。',夏:'领了新纱帐，冰窖也开了。',秋:'宫人晾起夹衣，带着樟木香。',冬:'第一批银炭入库，门上挂起棉帘。'}[next.world.season]
    facts.push(change)
    notes.push(change)
    const sibling=present(before,'brother')
    if(sibling?.met && !before.player.flags.break_11) {
      const short = before.player.silver < 120 && sibling.trust>=30
      const word = short ? '兄长托人捎来二十两银子，信里嘱咐你别再省药钱。'
        : before.counters.shops>0 ? '家中寄来了上一季的铺面流水，账尾留了一行小字，等你回信。'
        : sibling.affection>=45 ? '家书里夹着一张新画的院落小图，旧宅的树又长高了一截。' : '这一季家里只照例报了平安。'
      if(short) plan.ops.push(res('silver',20))
      facts.push(word)
      notes.push(word)
    }
  }
  if (next.world.year !== before.world.year) {
    const greeting = '除夕夜各宫互送屠苏酒。值房里，去年的历书已经摘下来了。'
    facts.push(greeting)
    notes.push(greeting)
  }
  book.reports = [...book.reports,{week:week(before),habit:book.habit,note:notes.join('')}].slice(-6)
  return { ops:plan.ops, facts }
}
