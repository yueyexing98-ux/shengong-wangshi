/**
 * 行动牌：每周四次常规行动，深夜可选一次特殊行动。
 *
 * 每张牌 = 消耗 + 判定 + 一组 Op + 给叙事模型的定性事实。
 * 成功/失败的分支全在引擎里，AI 不参与数值。
 */

import type { GameState, NpcState } from '../../types'
import type { Op } from '../ops'
import {trained} from '../background'
import { aff, favorOf, flag, item, moral, res, status, trustOf } from '../ops'
import { RANK_LEVEL } from './balance'
import { week, weeklyGuest } from '../chronicle'
import { hasCondition, present, timelyActions } from '../household'
import { ITEMS } from './items'
import { getNpc, romanceNpcs, topRival } from './npcs'
import { STATUS_BY_ID } from './statuses'
import type { Rng } from '../rng'
import { resolveCheck, resolveContest, dicePlan, successful, type CheckSpec, type ContestSpec } from '../checks'

export interface ActionContext {
  state: GameState
  target?: NpcState
  itemId?: string
  rng: Rng
}

export interface ActionResolution {
  ops: Op[]
  facts: string[]
  headline: string
  tone: 'good' | 'bad' | 'neutral'
  tags: string[]
  /** 常规指令后、自动晋封前，在隔离的下一回合状态上结算位置、降位等连带变化。 */
  after?: (next:GameState)=>string[]
}

export interface ActionDefinition extends ActionDef {
  needsItem?: boolean
  resolve: (ctx: ActionContext) => ActionResolution
}

export interface ActionDef {
  id: string
  name: string
  icon: string
  category: '日常' | '情爱' | '宫斗' | '权谋' | '自处'
  blurb: string
  target?: 'contact' | 'greet' | 'consort' | 'npc' | 'romance' | 'suitor'
  cost: { silver?: number }
  weight: number
  requires?: (state: GameState) => string | null
  /** 只能在深夜时段做 */
  lateNight?: boolean
  weekly?: boolean
}

const RANK = (state: GameState) => RANK_LEVEL[state.player.rank] ?? 1

function cost(state: GameState, def: ActionDefinition): Op[] {
  const ops: Op[] = []
  if (def.cost.silver) ops.push(res('silver', -def.cost.silver))
  return ops
}

function targetOf(ctx: ActionContext, role?: string): NpcState | undefined {
  if (ctx.target) return ctx.target
  if (role === 'empress') return ctx.state.npcs.find((npc) => npc.id === 'empress')
  return undefined
}

function affectionGain(base: number, gift = 0): number {
  return Math.max(1, Math.round(base + gift))
}

function pickGift(rng: Rng): string {
  const gifts = ITEMS.filter((entry) => entry.kind === 'gift')
  return rng.pick(gifts).id
}

/* ------------------------------------------------------------------ */
/* 日常                                                                */
/* ------------------------------------------------------------------ */

const greet: ActionDefinition = {
  id: 'greet',
  name: '向长辈请安',
  icon: '安',
  category: '日常',
  blurb: '去长信宫或昭仪宫请安。清晨去，长辈更容易满意。',
  target: 'greet',
  cost: {},
  weight: 10,
  resolve: (ctx) => {
    const target = targetOf(ctx, 'empress')
    if (!target) return { ops: [], facts: ['昭仪宫的门房说皇后今日不见人。'], headline: '请安', tone: 'neutral', tags: [] }
    const check = actionRoll(ctx, 'greet', target)
    const ops = [...cost(ctx.state, greet)]
    const facts: string[] = []
    if (successful(check.tier)) {
      const gain = check.tier === 'great' ? 7 : 4
      ops.push(aff(target.id, gain), res('suspicion', -1), res('merit', 1))
      facts.push(`你到${target.id === 'dowager' ? '长信宫' : '昭仪宫'}行过请安礼。${target.title}叫人给你看座。`)
      if (target.id === 'dowager') {
        facts.push('太后问起你家里的近况，连茶凉了都没顾上换。')
        if (ctx.rng.chance(0.25)) ops.push(status('dowager_favor', 8))
      } else {
        facts.push('皇后还在听各宫回事。掌事姑姑添过茶，请你坐近些听。')
      }
    } else {
      ops.push(aff(target.id, -2), res('suspicion', 1))
      facts.push(`你在${target.title}跟前说错了一句话，正要补救，掌事姑姑已经朝你摇头。`)
      facts.push(`${target.title}免了你后头的礼，让你退下。`)
    }
    return {
      ops,
      facts,
      headline: `向${target.title}请安`,
      tone: successful(check.tier) ? 'good' : 'bad',
      tags: ['social'],
    }
  },
}

const visit: ActionDefinition = {
  id: 'visit',
  name: '串门说话',
  icon: '访',
  category: '日常',
  blurb: '挑一位嫔妃去坐坐。谈得来，或许还能听到些内情。',
  target: 'consort',
  cost: {},
  weight: 8,
  resolve: (ctx) => {
    const target = ctx.target
    if (!target) return { ops: [], facts: [], headline: '串门', tone: 'neutral', tags: [] }
    const check = actionRoll(ctx, 'visit', target)
    const ops = [...cost(ctx.state, visit)]
    const facts: string[] = []
    if (successful(check.tier)) {
      ops.push(aff(target.id, check.tier === 'great' ? 8 : 5), res('suspicion', -1))
      if (ctx.rng.chance(0.45)) ops.push(flag('alert_until', ctx.state.world.elapsed + 6))
      facts.push(`你到${target.title}宫里串门。茶还没沏好，她先把一碟果子往你跟前推了推。`)
      facts.push(`话说到${topRival(ctx.state.npcs)?.title ?? '得宠的人'}近来受的赏赐，她拿小银签拨着碟里的果核，声音低了下来。`)
    } else {
      ops.push(aff(target.id, -3), res('suspicion', 1))
      facts.push(`${target.title}问过你的起居，又问了一遍。两人一时都找不到别的话说。`)
      facts.push('你起身告辞，帘子还没放下，里间的说笑声又响起来了。')
    }
    return { ops, facts, headline: `拜访${target.title}`, tone: successful(check.tier) ? 'good' : 'bad', tags: ['social'] }
  },
}

const gift: ActionDefinition = {
  id: 'gift',
  name: '送礼',
  icon: '礼',
  category: '日常',
  blurb: '从背包挑一件礼物增进交情。送给心上人容易惹人议论。',
  target: 'npc',
  cost: {},
  weight: 6,
  needsItem: true,
  requires: (state) => state.player.items.some(stack=>stack.qty>0&&ITEMS.some(it=>it.id===stack.id&&it.gift>0))?null:'目前没有可赠送的物品',
  resolve: (ctx) => {
    const target = ctx.target
    const itemId = ctx.itemId
    if (!target || !itemId) return { ops: [], facts: [], headline: '送礼', tone: 'neutral', tags: [] }
    const itemDef = ITEMS.find((entry) => entry.id === itemId)
    if (!itemDef || itemDef.gift <= 0) {
      return { ops: [], facts: ['这东西送不得。'], headline: '送礼', tone: 'bad', tags: [] }
    }
    const ops = [...cost(ctx.state, gift), item(itemId, -1)]
    const base = itemDef.gift * 1.6
    ops.push(aff(target.id, affectionGain(base)))
    const facts = [`你将${itemDef.name}送给了${target.title}。`]
    if (target.romance) {
      ops.push({ t: 'npcMet', npc: target.id }, res('suspicion', 2))
      facts.push('递东西时，有人从廊下经过，走出几步又回头看了一眼。')
    }
    if (itemDef.gift >= 8) {
      ops.push(aff(target.id, 3))
      facts.push(`${target.title}原本还要推辞，细看过一回，便亲自收下了。`)
    } else {
      facts.push(`${target.title}道了声「有心了」，叫人仔细收好。`)
    }
    return {
      ops,
      facts,
      headline: `送${target.title}${itemDef.name}`,
      tone: 'good',
      tags: ['social'],
    }
  },
}

const garden: ActionDefinition = {
  id: 'garden',
  name: '去曲芳苑散步',
  icon: '园',
  category: '日常',
  blurb: '沿着石桥和回廊走走，或许能遇见陛下，也可能遇上对头。',
  cost: {},
  weight: 8,
  resolve: (ctx) => {
    const { state, rng } = ctx
    const ops = [...cost(state, garden)]
    const emperor = getNpc(state.npcs, 'emperor')
    const facts: string[] = []
    const roll = rng.next()

    if (roll < 0.28 && emperor) {
      const check = actionRoll(ctx, 'garden')
      const gain = check.tier === 'great' ? 5 : successful(check.tier) ? 3 : 0
      if (!gain) return { ops, facts: ['你在石桥上遇见陛下。仓促之间只来得及行礼，御驾已过了桥。'], headline: '曲芳苑偶遇陛下', tone: 'neutral', tags: ['rest'] }
      ops.push(aff('emperor', gain), res('merit', 1))
      facts.push(`石桥上迎面来了一行人。你让到桥边，陛下却叫随从停一停，与你并肩往前走。`)
      facts.push('陛下问你近来读什么书。沿池走了半圈，又问起书里那桩公案，想听听依你该怎么断。')
      return { ops, facts, headline: '曲芳苑偶遇陛下', tone: 'good', tags: ['romance'] }
    }
    if (roll < 0.52) {
      ops.push(flag('alert_until', state.world.elapsed + 5), res('suspicion', -2))
      facts.push('你在假山后头听见两个小内侍嘀咕，说少府监最近有一批账对不上。')
      facts.push('等你走过假山，两人才忙着起身行礼。你照常还了礼。')
      return { ops, facts, headline: '曲芳苑听壁脚', tone: 'neutral', tags: ['intel'] }
    }
    if (roll < 0.72) {
      const giftId = pickGift(rng)
      ops.push(item(giftId, 1))
      facts.push('回廊下几个宫人正猜灯谜，案上还剩最后一份彩头。你猜中了，掌事当场把彩头交到你手里。')
      return { ops, facts, headline: '曲芳苑拾得物件', tone: 'good', tags: [] }
    }
    if (roll < 0.86) {
      const rival = topRival(state.npcs)
      if (rival) {
        ops.push(aff(rival.id, -2))
        facts.push(`浮碧亭前，${rival.title}带着一行人迎面过来，恰好占满了小径。`)
        facts.push('你们谁也没招呼谁。等你从岔道绕过去，身后的说笑声才续上。')
        return { ops, facts, headline: `曲芳苑遇见${rival.title}`, tone: 'bad', tags: [] }
      }
    }
    facts.push('竹径上没遇见熟人。你绕池走了一圈，到了出口，又拐回去多走了一圈。')
    return { ops, facts, headline: '曲芳苑独行', tone: 'neutral', tags: ['rest'] }
  },
}

/* ------------------------------------------------------------------ */
/* 情爱                                                                */
/* ------------------------------------------------------------------ */

const serve: ActionDefinition = {
  id: 'serve',
  name: '伴寝',
  icon: '寝',
  category: '情爱',
  lateNight: true,
  blurb: '候司仪署传召。皇上好感或恩宠决定能否候召。当前恩宠、位分和对手的恩宠影响结果。',
  cost: {},
  weight: 9,
  requires: (state) => {
    if (state.player.pregnancy) return '怀孕期间不能伴寝'
    if ((state.npcs.find((npc) => npc.id === 'emperor')?.affection ?? 0) < 8&&state.player.favor<15) return '须皇上好感 8 或恩宠 15'
    return null
  },
  resolve: (ctx) => {
    const { state, rng } = ctx
    const emperor = getNpc(state.npcs, 'emperor')
    const rival = topRival(state.npcs)
    const check = actionRoll(ctx, 'serve')
    const ops = [...cost(state, serve)]
    const facts: string[] = []
    const emperorName = emperor?.title ?? '陛下'

    if (successful(check.tier)) {
      const great = check.tier === 'great'
      ops.push(
        aff('emperor', great ? 5 : 3),
        res('merit', great ? 3 : 2),
        res('suspicion', -2),
        status('graced', great ? 4 : 3),
      )
      if (rival) ops.push(favorOf(rival.id, great ? -3 : -1))
      facts.push(`司仪署的内侍来传召。玉简翻过一面，念到的是你的名字。`)
      facts.push(`你到宣政宫时，案上还摊着几本折子。${emperorName}把笔搁下，叫人搬张椅子到案旁。`)
      if (great) facts.push('天快亮了，陛下已起身更衣，忽又隔着帘子问起你昨夜没说完的那桩事。')
      else facts.push('你替他研墨，他顺手替你挪了挪灯。最后一本折子批完，两人才歇下。')

      // 怀孕判定
      if (!state.player.pregnancy && state.player.children.length < 4) {
        const chance =
          Math.min(1,.13 + state.player.favor*.001 + state.player.stats6.martial*.004 + Math.max(0,(state.counters.emptyNights??0)-2)*.09)
        if (rng.chance(chance)) {
          ops.push({ t: 'pregnant', father: 'emperor' })
          facts.push('后来请脉，太医先后诊过两只手，起身向你道喜。')
          facts.push('你让他再说一遍，才听清是有了身孕。')
        }
      }
    } else {
      ops.push(aff('emperor', -1), res('suspicion', 2), status('imperial_displeasure', 3))
      if (rival) {
        ops.push(favorOf(rival.id, 2))
        facts.push(`司仪署的人提灯走过门前，一路往${rival.title}宫里去了。`)
      } else {
        facts.push('等到更鼓响过，司仪署也没传话来。')
      }
      facts.push(check.text)
      facts.push('值夜的宫人进来问了第二遍，才把备好的衣裳收回箱里。')
    }
    return {
      ops,
      facts,
      headline: '伴寝',
      tone: successful(check.tier) ? 'good' : 'bad',
      tags: ['serve', 'romance'],
    }
  },
}

const plead: ActionDefinition = {
  id: 'plead',
  name: '求见陛下',
  icon: '见',
  category: '情爱',
  blurb: '往含章殿递个话，想同陛下单独说几句。入夜更有把握。',
  cost: {},
  weight: 7,
  requires: (state) => ((state.npcs.find((npc) => npc.id === 'emperor')?.affection ?? 0) < 5 ? '皇帝好感需要达到 5' : null),
  resolve: (ctx) => {
    const { state, rng } = ctx
    const emperor = getNpc(state.npcs, 'emperor')
    const check = actionRoll(ctx, 'plead')
    const ops = [...cost(state, plead)]
    const facts: string[] = []
    if (successful(check.tier)) {
      ops.push(aff('emperor', check.tier === 'great' ? 4 : 2), res('merit', 1))
      facts.push('你带了盅汤去含章殿，赶上陛下刚看完河工的折子。他揉了揉眉心，叫内侍放你进来。')
      facts.push('他没让你跪，只指了指旁边的绣墩。\n陛下：「坐。汤先搁着，陪朕说会儿话。」')
    } else {
      ops.push(status('imperial_displeasure', 2))
      facts.push('含章殿外换过一班值守，总管内侍才出来，说陛下还在议事，今日不见。')
      facts.push('你原样提回食盒，汤上已经结了层薄油。')
    }
    return { ops, facts, headline: '求见陛下', tone: successful(check.tier) ? 'good' : 'bad', tags: ['romance'] }
  },
}

const secret: ActionDefinition = {
  id: 'secret',
  name: '夜半密会',
  icon: '会',
  category: '情爱',
  lateNight: true,
  blurb: '约倾心之人私下相见。即便见成了，也会招来几分嫌疑。',
  target: 'romance',
  cost: {},
  weight: 6,
  requires: (state) => {
    if (!romanceNpcs(state.npcs).some((npc) => npc.affection >= 15)) return '须与可倾心之人相识，且好感达到 15'
    return null
  },
  resolve: (ctx) => {
    const { state, rng } = ctx
    const target = ctx.target ?? romanceNpcs(state.npcs).find((npc) => npc.affection >= 15)
    if (!target) return { ops: [], facts: [], headline: '密会', tone: 'neutral', tags: [] }
    const check = actionRoll(ctx, 'secret', target)
    const ops = [...cost(state, secret)]
    const facts: string[] = []
    if (successful(check.tier)) {
      const heat = check.tier === 'great' ? 10 : 14
      ops.push(aff(target.id, check.tier === 'great' ? 12 : 8), flag('secret_heat', Number(state.player.flags.secret_heat ?? 0) + heat))
      ops.push(flag('secret_affair', target.id), res('suspicion', 3))
      facts.push(`三更刚过，你从角门出去。${target.title}早到了，特意在廊下给你留了一盏灯。`)
      facts.push(`两个人坐在廊槛上分一壶茶。头一盏还烫嘴，等想起续茶，壶已经凉透了。`)
      facts.push(`角门那边响起脚步声。临别时，${target.name}低声嘱咐你。\n${target.name}：「下回别再来了。这条路，夜里也有人走。」`)
    } else {
      ops.push(res('suspicion', 9), flag('secret_heat', Number(state.player.flags.secret_heat ?? 0) + 8))
      facts.push('刚转过影壁，巡夜人便在前头应了一声更。你赶紧收住脚步。')
      facts.push(`${target.title}侧身挡住你。灯笼照过来，白墙上却分明有两个人影。`)
    }
    return {
      ops,
      facts,
      headline: `密会${target.title}`,
      tone: successful(check.tier) ? 'good' : 'bad',
      tags: ['secret', 'romance'],
    }
  },
}

const medicine: ActionDefinition = {
  id: 'medicine',
  name: '看病',
  icon: '医',
  category: '自处',
  blurb: '请医官治伤、调理风寒和失眠。正午请脉更有把握，医术、智商和医官好感也有帮助。',
  cost: { silver: 20 },
  weight: 5,
  requires: (state) => (state.player.silver < 20 ? '看病需要 20 两' : null),
  resolve: (ctx) => {
    const { state, rng } = ctx
    const doctor = getNpc(state.npcs, 'shen_mobai')
    const check = actionRoll(ctx, 'medicine')
    const ops = [...cost(ctx.state, medicine)]
    const facts: string[] = []
    if (successful(check.tier)) {
      ops.push({ t: 'cure', id: 'cold' }, { t: 'cure', id: 'insomnia' })
      if(hasCondition(state,'injured')){
        ops.push({t:'cure',id:'injured'})
        facts.push('沈照白细看了伤处，替你重新上药包扎。再活动手臂，已经不疼了。')
      }
      if (state.player.pregnancy) ops.push({ t: 'status', id: 'blessed', days: 3 })
      if (doctor) ops.push(aff(doctor.id, 3))
      if(state.storms?.active?.stage===3)facts.push('沈照白匆匆赶来。过了好一阵，他才把一直按在你手腕上的手松开。')
      else facts.push('沈照白诊过脉，又问了几句这几日的饮食起居。\n沈照白：「这两日先好好睡上一觉。若夜里还醒，记下时辰来告诉我。」')
      facts.push('他在方子旁另写了几行小字，把该留心的事逐条交代清楚。')
    } else {
      facts.push('尚药院还有人在催，医官只来得及开个寻常方子。这一趟没能把病调理好。')
    }
    if (state.player.pregnancy && doctor) {
      ops.push(flag('doctor_knows', true))
      facts.push('诊出喜脉的事，沈照白没当着旁人的面提。')
    }
    return { ops, facts, headline: '尚药院请脉', tone: successful(check.tier) ? 'good' : 'neutral', tags: ['rest'] }
  },
}

/* ------------------------------------------------------------------ */
/* 宫斗                                                                */
/* ------------------------------------------------------------------ */

const probe: ActionDefinition = {
  id: 'probe',
  name: '打探消息',
  icon: '探',
  category: '宫斗',
  lateNight: true,
  blurb: '向内侍探听消息。问得巧能提早防备，走漏风声反会惹人怀疑。',
  cost: { silver: 30 },
  weight: 8,
  requires: (state) => (state.player.silver < 30 ? '银两不足，需要 30 两' : null),
  resolve: (ctx) => {
    const { state, rng } = ctx
    const check = actionRoll(ctx, 'probe')
    const ops = [...cost(state, probe)]
    const facts: string[] = []
    if (successful(check.tier)) {
      ops.push(flag('alert_until', state.world.elapsed + 8), res('suspicion', -2), res('merit', 1))
      if (rng.chance(0.35)) ops.push(item('letter', 1))
      const rival = topRival(state.npcs)
      facts.push('你封好银子，托司仪署的小内侍打听消息。')
      facts.push(`隔着窗纸，小内侍只拣了一件事说。\n小内侍：「${rival?.title ?? '宠妃'}那边，这几日常有少府监的管事进出。来得比送份例的人还勤呢。」`)
      facts.push('再问是哪位管事，窗外已经没人应声。')
    } else {
      ops.push(res('suspicion', 4))
      facts.push('收银子时满口答应，过后连个口信也没捎回来。')
      facts.push('倒有人来问，你托那小内侍打听这些做什么。')
    }
    return { ops, facts, headline: '打探消息', tone: successful(check.tier) ? 'good' : 'bad', tags: ['intel'] }
  },
}

const plot: ActionDefinition = {
  id: 'plot',
  name: '陷害对手',
  icon: '谋',
  category: '宫斗',
  blurb: '设法让对手失宠。成败都会增加嫌疑，失手还会得罪两宫。',
  target: 'consort',
  cost: { silver: 50 },
  weight: 6,
  requires: (state) => (state.player.silver < 50 ? '银两不足，需要 50 两' : null),
  resolve: (ctx) => {
    const { state, rng } = ctx
    const target = ctx.target
    if (!target) return { ops: [], facts: [], headline: '陷害对手', tone: 'neutral', tags: [] }
    const poison = ctx.itemId === 'poison'
    const check = actionRoll(ctx, 'plot', target)
    const ops = [...cost(state, plot)]
    if (poison) ops.push(item('poison', -1))
    const facts: string[] = []
    const rivalName = target.title

    if (successful(check.tier)) {
      ops.push(
        favorOf(target.id, check.tier === 'great' ? -14 : -9),
        aff(target.id, -22),
        res('suspicion', poison ? 16 : 9),
        res('merit', 2),
        moral('evil', poison ? 12 : 8),
      )
      facts.push(`司仪署追查一笔来历不明的香料，领用簿上写着${rivalName}宫里一个小宫女的名字。`)
      facts.push(`司仪署请${rivalName}去问话。过了半个时辰，才有人来接她回宫。`)
      if (poison) facts.push('后来传来那宫女投井身亡的消息。司仪署封了井，领用簿上的名字还在。')
      if (check.tier === 'great') facts.push('接连几日，御前都没再传她。')
    } else {
      ops.push(
        res('suspicion', 18),
        aff(target.id, -25),
        aff('empress', -5),
        aff('dowager', -4),
        moral('evil', poison ? 9 : 5),
      )
      facts.push('替你办事的宫女还没动手，便被扣了下来。')
      facts.push(`${rivalName}到长信宫诉了委屈。太后听完，吩咐典正司把那宫女带去问话。`)
      facts.push('回来的人说，典正司先问的便是她同你有什么来往。')
    }
    return { ops, facts, headline: `构陷${rivalName}`, tone: successful(check.tier) ? 'good' : 'bad', tags: ['plot'] }
  },
}

const befriend: ActionDefinition = {
  id: 'befriend',
  name: '拉拢人心',
  icon: '拢',
  category: '宫斗',
  blurb: '单独设席相邀，试探对方肯不肯与你结盟。',
  target: 'consort',
  cost: { silver: 20 },
  weight: 5,
  requires: (state) => (state.player.silver < 20 ? '银两不足，需要 20 两' : null),
  resolve: (ctx) => {
    const { state, rng } = ctx
    const target = ctx.target
    if (!target) return { ops: [], facts: [], headline: '拉拢', tone: 'neutral', tags: [] }
    const check = actionRoll(ctx, 'befriend', target)
    const ops = [...cost(state, befriend)]
    const facts: string[] = []
    if (successful(check.tier)) {
      ops.push(aff(target.id, check.tier === 'great' ? 12 : 8), flag('alliance', target.id))
      facts.push(`你备了一桌小席，请${target.title}过来。待旁人退下，才说起两边往后如何照应。`)
      facts.push(`${target.title}替你斟满了酒，答应有事先互通消息。`)
      if (check.tier === 'great') facts.push('临走时，她又细说了一遍，日后托谁传话最稳妥。')
    } else {
      ops.push(aff(target.id, -4), res('suspicion', 2))
      facts.push(`才提到往后互相照应，${target.title}就问起这茶是哪一年的。`)
      facts.push('等人走了，宫人来收茶，那一盏还是满的。')
    }
    return { ops, facts, headline: `拉拢${target.title}`, tone: successful(check.tier) ? 'good' : 'bad', tags: ['social'] }
  },
}

const bribe: ActionDefinition = {
  id: 'bribe',
  name: '打点内侍',
  icon: '银',
  category: '宫斗',
  blurb: '托魏怀恩通融。嫌疑减 8，恶行加 2。',
  cost: { silver: 60 },
  weight: 5,
  requires: (state) => (state.player.silver < 60 ? '银两不足，需要 60 两' : null),
  resolve: (ctx) => {
    const { state } = ctx
    const ops = [...cost(ctx.state, bribe), res('suspicion', -8), aff('lidequan', 4), moral('evil', 2)]
    const facts = [
      '你托身边的宫人把六十两银子送到司仪署，交给魏怀恩。',
      '魏怀恩掂过分量，合上手里的册子。\n魏怀恩：「您放心。老奴近来记性差，旁人来问，怕也记不起来。」',
    ]
    return { ops, facts, headline: '打点内侍', tone: 'good', tags: ['cover'] }
  },
}

/* ------------------------------------------------------------------ */
/* 权谋                                                                */
/* ------------------------------------------------------------------ */

const perform: ActionDefinition = {
  id: 'perform',
  name: '展示才艺',
  icon: '艺',
  category: '权谋',
  blurb: '弹一支曲，或写一幅字。献艺出色能积攒晋位值，入夜更有把握。',
  cost: {},
  weight: 7,
  resolve: (ctx) => {
    const { state, rng } = ctx
    const check = actionRoll(ctx, 'perform')
    const ops = [...cost(state, perform)]
    const facts: string[] = []
    if (successful(check.tier)) {
      ops.push(res('merit', 1))
      if (check.tier === 'great') {
        ops.push(aff('emperor', 3))
        facts.push('你写完一幅《春夜宴桃李园序》。末行只剩窄窄一寸，恰够你收笔落款。')
        facts.push('字送到御前，取回来时，纸尾多了陛下亲批的「颇佳」二字。')
      } else {
        facts.push('你在窗下试了一支旧曲。琴声停了，廊下有人跟着哼完最后两拍。')
      }
    } else {
      ops.push(status('insomnia', 2))
      facts.push('临到第四张，还是同一处落了墨点。你索性搁了笔。')
      facts.push('纸收进抽屉，那几个没写好的字却总在眼前晃。')
    }
    return { ops, facts, headline: '展示才艺', tone: successful(check.tier) ? 'good' : 'bad', tags: [] }
  },
}

const family: ActionDefinition = {
  id: 'family',
  name: '给家里写信',
  icon: '家',
  category: '权谋',
  blurb: '给家里写封信。若有回音，可得 60 两贴补，晋位值也会增加。',
  cost: { silver: 30 },
  weight: 6,
  requires: (state) => (state.player.silver < 30 ? '送信需要 30 两' : null),
  resolve: (ctx) => {
    const { state, rng } = ctx
    const check = actionRoll(ctx, 'family')
    const ops = [...cost(ctx.state, family)]
    const facts: string[] = []
    const brother = getNpc(state.npcs, 'brother')
    if (successful(check.tier)) {
      ops.push(res('silver', 60), res('merit', 1))
      if (brother) ops.push(aff('brother', 4))
      facts.push('兄长递了回信，说家里一切都好，随信捎了六十两银子贴补家用。')
      facts.push('正经话写完了，纸边又挤进一行小字，问你还吃不吃得惯宫里的饭。')
      if (check.tier === 'great') {
        facts.push('银票另包在旧信封里。封上几个熟悉的名字各记着一笔，合起来正是这笔钱。')
      }
    } else {
      ops.push(res('suspicion', 2))
      facts.push('家书送了出去，等了许久，仍没见回信。')
      facts.push('送信人说路上有人拦过他。再问下去，他便不肯答了。')
    }
    return { ops, facts, headline: '给家里写信', tone: successful(check.tier) ? 'good' : 'bad', tags: [] }
  },
}

const petition: ActionDefinition = {
  id: 'petition',
  name: '进言争权',
  icon: '权',
  category: '权谋',
  blurb: '议事时提个整顿宫务的主意。办得出色可得赏银，主位可获准协理。',
  cost: {},
  weight: 5,
  requires: (state) => (RANK(state) < 4 ? '当前位分还不能参与后宫议事' : null),
  resolve: (ctx) => {
    const { state, rng } = ctx
    const check = actionRoll(ctx, 'petition')
    const ops = [...cost(ctx.state, petition)]
    const facts: string[] = []
    if (successful(check.tier)) {
      ops.push(res('merit', 2), aff('emperor', 2))
      facts.push('六宫议事，你提议少府监把各宫实领的数目也记进采买册。')
      facts.push('司仪署还在翻旧例，太后已点头准了。')
      if (check.tier === 'great') {
        ops.push(res('silver', 100))
        if(state.player.flags.palaceHost&&(!state.player.flags.stripped||state.player.flags.cleared)){
          ops.push(flag('authority', true))
          facts.push('这桩宫务交由你协理，另拨来一百两银子。')
        }else facts.push('另赏你一百两银子。协理的事，还须等你领过本宫的差事再议。')
      }
    } else {
      ops.push(aff('emperor', -3), res('suspicion', 4))
      facts.push('你才说到采买，太后就问，可有旧例？')
      facts.push('你没能当场举出一条。掌事翻过一页，接着报下一件事。')
    }
    return { ops, facts, headline: '进言争权', tone: successful(check.tier) ? 'good' : 'bad', tags: ['power'] }
  },
}

const investigate: ActionDefinition = {
  id: 'investigate',
  name: '检查账目',
  icon: '查',
  category: '权谋',
  blurb: '核对宫里的采买账。查出差错有赏，空手而归反会招来猜疑。',
  cost: { silver: 30 },
  weight: 4,
  requires: (state) => {
    if (!state.player.flags.authority && !state.player.flags.palaceHost) return '须先获准成为本宫主位或受命协理宫务'
    if (state.player.silver < 30) return '查账需要 30 两'
    return null
  },
  resolve: (ctx) => {
    const { state, rng } = ctx
    const check = actionRoll(ctx, 'investigate')
    const ops = [...cost(ctx.state, investigate)]
    const facts: string[] = []
    if (successful(check.tier)) {
      ops.push(res('silver', 160), res('suspicion', -2), res('merit', 2))
      facts.push('采买册末页有两行炭钱，日子不同，领炭的签押却连墨点都一样。')
      facts.push('管事补回一百六十两银子。你合上册子，叫他把收据留下。\n你：「银数对上了。这张收据归我保管。」')
    } else {
      ops.push(res('suspicion', 6), aff('dowager', -3))
      facts.push('一整本旧账，翻到最后一页，纸墨都像新换的。')
      facts.push('你合上册子，没查出实据。管事当着众人的面问你，还有哪一笔不明白？')
    }
    return { ops, facts, headline: '检查账目', tone: successful(check.tier) ? 'good' : 'bad', tags: ['power'] }
  },
}

/* ------------------------------------------------------------------ */
/* 自处                                                                */
/* ------------------------------------------------------------------ */

const charity: ActionDefinition = {
  id: 'charity',
  name: '祈福施粥',
  icon: '佛',
  category: '自处',
  blurb: '上香，托人在宫门外施粥。太后好感加 4，嫌疑减 3，晋位值加 1。',
  cost: { silver: 40 },
  weight: 5,
  requires: (state) => (state.player.silver < 40 ? '需要 40 两' : null),
  resolve: (ctx) => {
    const { state } = ctx
    const ops = [...cost(ctx.state, charity), aff('dowager', 4), res('suspicion', -3), status('blessed', 5), res('merit', 1), moral('good', 5)]
    const facts = [
      '你在佛前上过香，托人在素秋门外支了粥棚。',
      '太后听说后，特意问了粥棚开在哪一边，夸你想得周到。',
    ]
    return { ops, facts, headline: '祈福施粥', tone: 'good', tags: ['rest'] }
  },
}

const rest: ActionDefinition = {
  id: 'rest',
  name: '休息调养',
  icon: '歇',
  category: '自处',
  blurb: '掩门谢客，安心歇一阵。消除「心神不宁」，嫌疑减 2。',
  cost: {},
  weight: 6,
  resolve: (ctx) => {
    const ops = [res('suspicion', -2), { t: 'cure', id: 'insomnia' } as Op]
    const facts = ['你吩咐宫人，今日若有人来，替你谢了。', '再醒时，窗格的影子已经从枕边移到了床脚。这一觉睡得很沉。']
    return { ops, facts, headline: '休息调养', tone: 'neutral', tags: ['rest'] }
  },
}

const observe: ActionDefinition = {
  id: 'observe',
  name: '静观其变',
  icon: '观',
  category: '自处',
  blurb: '暂不插手宫里的事，嫌疑减 1。',
  cost: {},
  weight: 2,
  resolve: (ctx) => {
    const ops = [res('suspicion', -1)]
    const facts = ['你在窗下坐了一阵，听着院里来来往往的脚步声。', '有人在门前停了停，见帘子没挑起来，便又走了。']
    return { ops, facts, headline: '静观其变', tone: 'neutral', tags: ['rest'] }
  },
}

const embroider: ActionDefinition = {
  id:'embroider', name:'亲绣香囊', icon:'绣', category:'日常', weight:4, weekly:true, cost:{silver:8},
  blurb:'买丝线和香料，亲手绣一只苏绣香囊。可以留用，也可以送人。',
  resolve:({state})=>({
    ops:[...cost(state,embroider),item('sachet',1)], headline:'亲绣香囊', tone:'good', tags:[],
    facts:['你把最后一针藏在并蒂莲的叶背，往囊里添了少许沉水香。新绣的香囊已收进妆匣。'],
  }),
}

const tea: ActionDefinition = {
  id:'tea', name:'奉上时令茶点', icon:'茗', category:'情爱', weight:4, weekly:true, cost:{silver:6},
  blurb:'备一份时令茶点，托内侍送到御前。皇帝好感加 2。',
  requires:s=>!present(s,'emperor')?'陛下此时不在宫中':null,
  resolve:({state})=>{
    const sweet={春:'青团',夏:'莲子羹',秋:'桂花糕',冬:'枣泥酥'}[state.world.season]
    return {ops:[...cost(state,tea),aff('emperor',2)],headline:'奉上时令茶点',tone:'good',tags:[],
      facts:['你让小厨房把'+sweet+'做得淡些，配上清茶送到御前。食盒送回来时，内侍特意传了句赏话。']}
  },
}

const flower: ActionDefinition = {
  id:'flower', name:'折花寄情', icon:'花', category:'情爱', weight:5, weekly:true, cost:{}, target:'suitor',
  blurb:'给相识的陛下或心上人捎一枝花。领了情，好感和信任都会增加。',
  requires:s=>candidatesFor(s,'suitor').length?null:'尚未结识陛下或可倾心之人',
  resolve:ctx=>{
    const person=ctx.target!
    const bloom={春:'桃花',夏:'栀子',秋:'丹桂',冬:'红梅'}[ctx.state.world.season]
    const check=actionRoll(ctx,'flower')
    const ok=successful(check.tier)
    const ops:Op[]=ok?[aff(person.id,check.tier==='great'?6:4),trustOf(person.id,2)]
      :check.tier==='disaster'?[res('suspicion',2)]:[]
    const answer=ok?'回笺上没写字，只画了一只细颈瓶，瓶口插着你送去的那枝花。'
      :check.tier==='disaster'?'花枝被原样送回，廊下已经有人悄声打听送花的是谁。':'花送到了，迟迟没有回音。'
    return {ops,headline:'折花寄情 · '+person.title,tone:ok?'good':'bad',tags:[],
      facts:['你挑了一枝半开的'+bloom+'，托人捎给'+person.title+'。',answer]}
  },
}

const clarify: ActionDefinition = {
  id:'clarify', name:'澄清流言', icon:'辩', category:'宫斗', weight:5, weekly:true, cost:{},
  blurb:'核对当值簿上的出入时辰。消除「流言缠身」，嫌疑减 5。',
  requires:s=>hasCondition(s,'rumor')||s.player.suspicion>=5?null:'需有流言缠身或至少 5 点嫌疑',
  resolve:()=>({
    ops:[{t:'cure',id:'rumor'},res('suspicion',-5)],headline:'澄清流言',tone:'good',tags:[],
    facts:['你托人取来当值簿，把那日出入的时辰逐一核过。两名当值宫人都能作证，传话的人也就收了声。'],
  }),
}

const precedents: ActionDefinition = {
  id:'precedents', name:'查阅旧例', icon:'例', category:'权谋', weight:4, weekly:true, cost:{},
  blurb:'本周接下来展示才艺、写家书、进言和查账时，判定都加 2 点。',
  requires:s=>s.world.slot===3?'本周已来不及再用旧例':null,
  resolve:()=>({
    ops:[],headline:'查阅旧例',tone:'good',tags:[],
    facts:['你在几页旧卷间夹了纸签，宴仪、采买、家书递送各一色。下次有人问起，翻到那一页就是。'],
  }),
}

const transcribe: ActionDefinition = {
  id:'transcribe', name:'誊书贴补', icon:'抄', category:'自处', weight:4, weekly:true, cost:{},
  blurb:'替书房誊清几页旧稿，得 12 两润笔银。',
  resolve:()=>({
    ops:[res('silver',12)],headline:'誊书贴补',tone:'good',tags:[],
    facts:['你将书房送来的几页残稿誊清，遇到辨不清的字，另用小签标了出来。交卷后，书房送来了十二两润笔银。'],
  }),
}

export const ACTIONS: ActionDefinition[] = [
  {id:'correspond',name:'联系熟人',icon:'笺',category:'日常',weight:0,cost: {},target:'contact',
   blurb:'找相识的人见面、通信或请托。每人每周一次。',
   resolve:({target})=>({ops:[],facts:['你向'+target?.name+'递了帖子。'],headline:'联系熟人',tone:'neutral',tags:[]})},
  {id:'study',name:'学习技能',icon:'习',category:'日常',weight:0,cost: {},
   blurb:'选一门功课，花一个时段练习，提升相应属性。',
   resolve:()=>({ops:[],facts:['你翻开新一页课簿。'],headline:'学习技能',tone:'neutral',tags:[]})},
  {id:'affairs',name:'处理事务',icon:'理',category:'日常',weight:0,cost: {},
   blurb:'在「未竟之事」里选择方向、回复来信。也可以办理宫务、经营家产，接见来客。',
   resolve:()=>({ops:[],facts:['各处的来信都已送到。'],headline:'处理事务',tone:'neutral',tags:[]})},
  {id:'audience',name:'随机结识',icon:'帖',category:'日常',weight:0,cost: {},
   blurb:'每周拆一封陌生人的来信。看过再决定要不要回信结识。',
   requires:s=>s.chronicle?.audienceWeek===week(s)?'本周已结识过新人物':weeklyGuest(s)?null:'暂无可结识的新人物',
   resolve:()=>({ops:[],facts:['许灯送来一封新信。'],headline:'随机结识',tone:'neutral',tags:[]})},

  greet,
  visit,
  gift,
  embroider,
  garden,
  serve,
  plead,
  tea,
  flower,
  secret,
  medicine,
  probe,
  clarify,
  plot,
  befriend,
  bribe,
  perform,
  precedents,
  family,
  petition,
  investigate,
  charity,
  transcribe,
  rest,
  observe,
]

export const ACTION_BY_ID: Record<string, ActionDefinition> = Object.fromEntries(
  ACTIONS.map((action) => [action.id, action]),
)


/** 返回不可用原因；可用则 null。银子/状态/位分都会查。 */
export function actionBlockedReason(state: GameState, def: ActionDefinition): string | null {
  const required = ({serve:'emperor',plead:'emperor',tea:'emperor',medicine:'shen_mobai',bribe:'lidequan'} as Record<string,string>)[def.id]
  if(required&&state.player.flags['severed_'+required])return '双方已断绝往来'
  if(required && !state.npcs.some(n=>n.id===required && n.alive && n.present))return '此人眼下不在，暂时无法办理'
  if (def.weekly && state.counters['action_'+def.id]===week(state)) return '本周已做过'
  if (def.id==='greet' && !candidatesFor(state,'greet').length) return '今日没有长辈受礼'
  if (def.requires) {
    const reason = def.requires(state)
    if (reason) return reason
  }
  if (state.world.slot >= 4 && !def.lateNight) return '深夜只能选择特殊行动'
  if (def.lateNight && state.world.slot < 4) return '仅限深夜'
  if (def.cost.silver && state.player.silver < def.cost.silver) return `银两不足（需 ${def.cost.silver} 两）`
  const restriction=state.player.statuses.find(s=>s.until>state.world.elapsed&&STATUS_BY_ID[s.id]?.blocks?.includes(def.id))
  if(restriction)return restriction.id==='detained'?'监禁中，可以写下申诉或尝试外出':'禁足期间不能外出'
  if (def.target && !candidatesFor(state,def.target).length)
    return def.id==='correspond'?'本周暂无可联系的熟人':'此刻没有合适的人选'
  return null
}

export type TargetKind = NonNullable<ActionDef['target']>

/** 动作可选的目标；UI 直接拿这个渲染选人面板。 */
export function candidatesFor(state: GameState, kind: TargetKind): NpcState[] {
  const alive = state.npcs.filter((npc) => npc.alive && npc.present && !state.player.flags['severed_'+npc.id])
  switch (kind) {
    case 'greet':
      return alive.filter((npc) => npc.id === 'empress' && state.player.rank!=='huanghou' || npc.id === 'dowager')
    case 'consort':
      return alive.filter((npc) => npc.role === 'consort')
    case 'contact':
      return alive.filter(n=>n.met && state.counters['visit_'+n.id]!==week(state))
    case 'suitor':
      return alive.filter(n=>n.met && n.role!=='outside' && (n.id==='emperor'||n.romance))
    case 'npc':
      return alive.filter(n=>n.role!=='outside')
    case 'romance':
      return alive.filter((npc) => npc.met && npc.romance && npc.affection >= 15)
  }
}


/** 菜单、自由输入和结算共用相同的目标与物品限制。未指定的参数可留给选择框。 */
export function choiceBlockedReason(state:GameState,def:ActionDefinition,targetId?:string,itemId?:string,selecting=false):string|null{
  const npc=state.npcs.find(n=>n.id===targetId)
  if(targetId){
    if(state.player.flags['severed_'+targetId])return '两人已断绝往来'
    if(!npc?.alive||!npc.present)return '此人眼下无法与你往来'
    if(npc.role==='outside'&&def.id!=='correspond')return '请通过「联系熟人」与宫外人物通信'
    if(!def.target)return '这项行动不能另选人物'
    if(!candidatesFor(state,def.target).includes(npc)){
      if(def.target==='contact')return !npc.met?'你们尚未相识，可通过「随机结识」或剧情相识':'本周已经联系过这个人'
      if(def.target==='romance')return '夜半密会需要相识、可以倾心且好感达到 15 的对象'
      if(def.target==='suitor')return '只能给已经相识的陛下或可倾心之人寄花'
      if(def.target==='greet')return '请安只能选择目前可以受礼的长辈'
      return '不能对'+npc.title+'选择「'+def.name+'」'
    }
  }else if(def.target&&!selecting)return '还没有选择行动对象'
  if(itemId){
    if(!def.needsItem)return '这项行动不能额外使用物品'
    if(!state.player.items.some(it=>it.id===itemId&&it.qty>0))return '背包里没有这件物品'
    if(!ITEMS.some(it=>it.id===itemId&&it.gift>0))return '这件物品不能赠送'
  }else if(def.needsItem&&!selecting)return '请先选择一件可赠送的物品'
  return actionBlockedReason(state,def)
}

/** 预估与实掷只读同一份行动资料。 */
function actionSpec(state: GameState, id: string, target?: NpcState): CheckSpec | ContestSpec | undefined {
  const spec = baseSpec(state,id,target)
  if (!spec) return
  const timely=timelyActions(state.world.slot).includes(id)
  const prepared=hasPrecedent(state,id)
  const perk=trained(state.player.creation,id)
  const watched=['secret','plot','probe'].includes(id)?[30,60,80].filter(n=>state.player.suspicion>=n).length:0
  if (!timely && !prepared&&!perk&&!watched) return spec
  return {...spec,bonus:(spec.bonus ?? 0)+(timely?5:0)+(prepared?10:0)+(perk?5:0)-watched*5,
    source:[spec.source,timely&&'时辰',prepared&&'旧例',perk,watched&&'跟查'].filter(Boolean).join('与')}
}

export function hasPrecedent(state:GameState,id:string) {
  return state.counters.action_precedents===week(state) && ['perform','family','petition','investigate'].includes(id)
}

function baseSpec(state: GameState, id: string, target?: NpcState): CheckSpec | ContestSpec | undefined {
  const affection = target?.affection ?? 0
  const { politics, finance } = state.player.stats6
  const royal = state.player.favor
  switch (id) {
    case 'greet': return { stat: 'scheme', ability:'empathy', difficulty: 'normal', bonus: Math.round(affection / 10), source: '长辈好感' }
    case 'visit': return { stat: 'scheme', ability: 'empathy', difficulty: 'easy', bonus: Math.round(affection / 12), source: '交情' }
    case 'garden': return { stat: 'appearance', difficulty: 'easy', bonus: Math.round(politics / 3), source: '偶遇时的应对' }
    case 'serve': {
      const rival = topRival(state.npcs)
      return { attacker: 'appearance', defender: 'scheme', defenderValue: 42 + (rival?.favor ?? 0) * .45,
        bonus: Math.round(royal / 8) + RANK(state) * 2, source: '宠眷与位分 · 对手恩宠计入难度' }
    }
    case 'plead': return { stat: 'talent', ability: 'intelligence', difficulty: 'normal', bonus: Math.round(royal / 10), source: '圣眷' }
    case 'flower': return {stat:'talent',ability:'empathy',difficulty:'easy',bonus:Math.round(affection/10),source:'交情'}
    case 'secret': return { attacker: 'scheme', defender: 'scheme', defenderValue: 44, bonus: Math.round(affection / 10), source: '私交' }
    case 'medicine': {
      const learned=state.player.flags.medicine || state.player.creation?.skillId.startsWith('kitchen')
      return {stat:'constitution',ability:'intelligence',treatment:true,difficulty:'easy',
        bonus:Math.round((getNpc(state.npcs,'shen_mobai')?.affection??0)/10)+(state.player.flags.medicine?5:0),
        source:learned?'医术与医官交情':'医官交情'}
    }
    case 'probe': return { stat: 'scheme', ability: 'intelligence', difficulty: 'hard', bonus: Math.min(10,Math.round(state.player.silver / 100)), source: '手头余银' }
    case 'plot': return { attacker: 'scheme', defender: 'scheme', defenderValue: 42 + (target?.power ?? 0) * .35 + (target?.id === 'empress' ? 12 : 0),
      bonus: Math.round(royal / 20) + Math.round(finance / 5), source: '圣眷与筹备 · 对手势力计入难度' }
    case 'befriend': return { stat: 'scheme', ability: 'empathy', difficulty: 'normal', bonus: Math.round(affection / 10), source: '交情' }
    case 'perform': return { stat: 'talent', difficulty: 'normal', bonus: Math.round(politics / 4), source: '权谋' }
    case 'family': return { stat: 'scheme', ability: 'finance', difficulty: 'normal', bonus: Math.round(politics / 4), source: '权谋' }
    case 'petition': return { stat: 'scheme', difficulty: 'hard', bonus: Math.round(finance / 3), source: '财商' }
    case 'investigate': return { stat: 'scheme', ability: 'finance', difficulty: 'hard', bonus: Math.round(politics / 5) + (state.player.flags.authority ? 8 : 0), source: '权谋与掌事权' }
  }
}

function actionRoll(ctx: ActionContext, id: string, target = ctx.target) {
  const spec = actionSpec(ctx.state, id, target)!
  return 'attacker' in spec ? resolveContest(ctx.state, spec, ctx.rng) : resolveCheck(ctx.state, spec, ctx.rng)
}

export function previewPlan(state: GameState, def: ActionDefinition, target?: NpcState) {
  if (def.target && !target) return null
  const spec = actionSpec(state, def.id, target)
  return spec ? dicePlan(state, spec) : null
}

export function previewChance(state: GameState, def: ActionDefinition, target?: NpcState): number | null {
  return previewPlan(state, def, target)?.chance ?? null
}
