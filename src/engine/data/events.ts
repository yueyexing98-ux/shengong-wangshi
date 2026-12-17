import {courtNames} from './ranks'
/** 事件：固定的节令 + 随机的宫闱风波。每个选项都由引擎判定，AI 只写后果。 */

import type { GameState, PendingEvent } from '../../types'
import type { Op } from '../ops'
import { aff, favorOf, flag, item, moral, res, status } from '../ops'
import { Rng } from '../rng'
import { resolveCheck, successful, type CheckSpec } from '../checks'
import {crisisEvent} from '../intrigue'

export interface EventBranch {
  ops: Op[]
  facts: string[]
  tone?: 'good' | 'bad' | 'neutral'
}

export interface EventOptionDef {
  id: string
  label: string
  hint: string
  costSilver?: number
  costItem?: string
  check?: CheckSpec
  success: EventBranch | ((state: GameState, rng: Rng) => EventBranch)
  fail?: EventBranch | ((state: GameState, rng: Rng) => EventBranch)
  requires?: (state: GameState) => string | null
}

export interface EventDef {
  id: string
  title: string
  description: string
  weight: number
  once?: boolean
  minDay?: number
  maxDay?: number
  /** 固定日期（月, 日） */
  date?: { month: number; day: number }
  condition?: (state: GameState) => boolean
  options: EventOptionDef[]
}

export interface EventResolution {
  ok?: boolean
  ops: Op[]
  facts: string[]
  headline: string
  tone: 'good' | 'bad' | 'neutral'
  tags: string[]
  checkText?: string
}

const has = (state: GameState, id: string) => Boolean(state.player.flags[`ev_${id}`])

function branchOf(
  branch: EventBranch | ((state: GameState, rng: Rng) => EventBranch),
  state: GameState,
  rng: Rng,
): EventBranch {
  return typeof branch === 'function' ? branch(state, rng) : branch
}

/** 花朝、上巳这些日子，宫里总要有点动静。 */
export const EVENTS: EventDef[] = [
  {
    id: 'shangsi',
    title: '上巳·曲水宴',
    description:
      '三月初三，曲芳苑摆曲水宴。皇后坐在上首，内侍顺着水道放下一只只酒盏。按今日的规矩，杯子停在谁面前，谁便饮酒献艺。眼前这一盏打了个旋，贴着你席前的石沿停住了。',
    weight: 1,
    date: { month: 3, day: 3 },
    options: [
      {
        id: 'dance',
        label: '起身献舞',
        hint: '技艺·难｜舞好了能得圣心，失步会让皇后不悦',
        check: { ability: 'craft', stat: 'appearance', difficulty: 'hard' },
        success: {
          ops: [aff('emperor', 4), res('merit', 2), favorOf('huifei', -2)],
          facts: [
            '你离席走到曲水边，请乐工奏一支《绿腰》。',
            '收袖时水面起了一圈细纹。陛下端着那盏酒，等到末一拍才饮下。',
            '皇后先拍了两下手。隔岸的人也跟着喝起彩来。',
          ],
        },
        fail: {
          ops: [aff('empress', -2)],
          facts: ['转身那一步，鞋底踩上了溅湿的青砖。', '你抢了半拍才站稳。席间漏出几声笑，皇后皱眉，示意乐工另起一曲。'],
        },
      },
      {
        id: 'poem',
        label: '即席赋诗',
        hint: '智商·中｜若有佳句，陛下或许会记住',
        check: { ability: 'intelligence', stat: 'talent', difficulty: 'normal' },
        success: {
          ops: [aff('emperor', 4), res('merit', 1)],
          facts: ['你就席前的流水吟了一首七绝。', '陛下叫人取洒金笺来誊诗。\n陛下：「一春心事付流水。这句好，替朕抄一份。」'],
        },
        fail: {
          ops: [res('suspicion', 3)],
          facts: ['起句顺畅，到第三句却找不到合适的韵。', '勉强补足四句，席上的酒盏已顺水漂到下一家去了。'],
        },
      },
      {
        id: 'toast',
        label: '随众敬酒',
        hint: '随众行礼，皇后和太后都会领情',
        success: {
          ops: [aff('empress', 3), aff('dowager', 2), res('suspicion', -1)],
          facts: ['你随众人起身，向皇后敬了一杯。', '皇后也举了举杯。\n皇后：「难得你稳重。坐吧，酒不必尽。」'],
        },
      },
    ],
  },
  {
    id: 'dowager_birthday',
    title: '太后千秋',
    description:
      '三月十五，太后千秋。长信宫里，内侍照位分唱礼。有人送的寿屏高得要卸下门槛才抬得进，太后倒捧着一件手做的小玩意看了半天。下一位就轮到你了。',
    weight: 1,
    date: { month: 3, day: 15 },
    options: [
      {
        id: 'treasure',
        label: '献一份重礼',
        hint: '向佛堂供一尊白玉观音',
        costSilver: 150,
        success: {
          ops: [aff('dowager', 8), res('merit', 1)],
          facts: ['你献上一尊白玉观音，底座用素绢衬着。', '太后嘱咐宫人供去佛堂，转头问起你家中长辈的起居。'],
        },
      },
      {
        id: 'sutra',
        label: '献手抄佛经',
        hint: '太后平日诵读这一卷，最合她的心意',
        costItem: 'sutra',
        success: {
          ops: [aff('dowager', 13), res('merit', 2), status('dowager_favor', 10)],
          facts: ['你把手抄的《心经》放到太后案头。', '翻到末页，太后又往前翻了一页。\n太后：「这些字，都是你一笔一笔写的？」', '太后把经卷留在了手边，吩咐宫人将你的名字另记在佛堂的供奉簿上。'],
        },
      },
      {
        id: 'words',
        label: '说几句吉祥话',
        hint: '情商·中｜说段长辈爱听的旧事',
        check: { ability: 'empathy', stat: 'scheme', difficulty: 'normal', bonus: 5 },
        success: {
          ops: [aff('dowager', 5), res('merit', 1)],
          facts: ['你从长信宫里的寿面说起，提到太后年轻时在西陵过寿的旧事。', '太后笑着补上你漏掉的一段，还叫人送来一碟她那时爱吃的奶饽饽。'],
        },
        fail: {
          ops: [aff('dowager', -2), res('suspicion', 1)],
          facts: ['你把旧事里一位长辈的封号叫错了。', '太后纠正了那两个字，便叫内侍接着唱礼。'],
        },
      },
    ],
  },
  {
    id: 'selection',
    title: '新秀入宫',
    description:
      '三月二十，新一批新入宫的答应到了。林棠儿才十六岁，轮到她报家门，得坐在近旁才听得清。魏怀恩提了一句，昨夜御前听曲，传的就是她。',
    weight: 1,
    date: { month: 3, day: 20 },
    options: [
      {
        id: 'welcome',
        label: '送一份见面礼',
        hint: '先递些善意，往后来往也方便',
        success: {
          ops: [{ t: 'npcPresent', npc: 'tanger', v: true }, { t: 'npcAlive', npc: 'tanger', v: true }, aff('tanger', 14)],
          facts: ['你叫人送去一份见面礼，捎话说若缺什么，只管来问。', '林棠儿捧着一碟自己做的枣泥糕来回礼，到了门口，先探头看了看屋里有几个人。'],
        },
      },
      {
        id: 'cold',
        label: '端一端架子',
        hint: '让她等在廊下，难免结怨',
        success: {
          ops: [{ t: 'npcPresent', npc: 'tanger', v: true }, aff('tanger', -8), res('suspicion', 2)],
          facts: ['林棠儿过来见礼，你让她在廊下候了小半个时辰。', '等她进来，托盘上的茶已凉了。你接过茶，只抿了一口。'],
        },
      },
      {
        id: 'ignore',
        label: '不理不问',
        hint: '暂且不往来，少惹人注意',
        success: {
          ops: [{ t: 'npcPresent', npc: 'tanger', v: true }, res('suspicion', -2)],
          facts: ['你没去见林棠儿，也没派人送礼。', '夜里才听说她在曲芳苑迷了路，还是值夜的宫人提灯把她送了回去。'],
        },
      },
    ],
  },
  {
    id: 'empress_birthday',
    title: '皇后千秋',
    description:
      '四月十八，昭仪宫给皇后贺寿。请帖一早就到了，随后又来了一位掌事姑姑，问各处可有人愿意早去半个时辰，替她照看席面。',
    weight: 1,
    date: { month: 4, day: 18 },
    options: [
      {
        id: 'gift',
        label: '献一份厚礼',
        hint: '按例献礼，博皇后欢心',
        costSilver: 100,
        success: {
          ops: [aff('empress', 8), res('merit', 1)],
          facts: ['你呈上一柄白玉如意。', '皇后接过来，特意等礼官记清了你的名字才交给宫人。\n皇后：「难为你费心。」'],
        },
      },
      {
        id: 'help',
        label: '帮着操持宴席',
        hint: '权谋·中｜办得周全，往后更受皇后看重',
        check: { stat: 'scheme', difficulty: 'normal' },
        success: {
          ops: [aff('empress', 7), res('merit', 2)],
          facts: ['你提前到了昭仪宫，把席签、茶点、戏单逐一核过。', '散席时，皇后叫住了你。\n皇后：「今日倒没叫人来问我第二遍。往后宫里的事，你多上心。」'],
        },
        fail: {
          ops: [aff('empress', -3), res('suspicion', 3)],
          facts: ['一位老王妃在席前站了半晌，你才发现她的座次排错了。', '皇后当众让人重新布席。你手里还捏着那张撤下来的席签。'],
        },
      },
      {
        id: 'sick',
        label: '称病不去',
        hint: '避开寿宴，可能惹皇后不快',
        success: {
          ops: [aff('empress', -2), res('suspicion', 2)],
          facts: ['你递了告病的帖子，没去昭仪宫。', '转天便有人说，你是怕礼薄，拿不出手。'],
        },
      },
    ],
  },
  {
    id: 'dragon_boat',
    title: '端午',
    description:
      '五月初五，门楣悬艾，案上摆了雄黄酒。西苑传来试鼓声，太后要去水榭看龙舟。御前也来催今年的端午香囊了。',
    weight: 1,
    date: { month: 5, day: 5 },
    options: [
      {
        id: 'sachet',
        label: '缝一枚香囊献上',
        hint: '技艺·中｜若绣得好，可献一枚，自留一枚',
        check: { stat: 'talent', difficulty: 'normal' },
        success: {
          ops: [aff('emperor', 4), item('sachet', 1), res('merit', 1)],
          facts: ['你照着织州的花样缝了两只香囊，把针脚最齐整的那只呈了上去。', '陛下认出是织州的针法，当即系在腰间。余下那一只苏绣香囊收进了你的妆匣。'],
        },
        fail: {
          ops: [aff('emperor', -1)],
          facts: ['绷子一拆才看清，五毒纹漏绣了一样。送到御前，陛下只叫内侍收了起来。'],
        },
      },
      {
        id: 'boat',
        label: '陪太后观舟',
        hint: '武艺·中｜陪太后久坐，颇费体力',
        check: { stat: 'constitution', difficulty: 'normal' },
        success: {
          ops: [aff('dowager', 6), res('merit', 1)],
          facts: ['龙舟绕过第三道水弯，日头已晒到水榭里。你换了只手拿扇，仍坐在太后身旁。', '回宫时，太后叫人接过扇子。\n太后：「你这孩子，倒不娇气。手酸了也不说一声。」'],
        },
        fail: {
          ops: [aff('dowager', -2), status('cold', 4)],
          facts: ['龙舟靠岸时忽来一阵急雨。你把伞往太后那边挪了挪，自己湿透了半边衣裳。', '入夜便发起热，医官来诊过，说是风寒。'],
        },
      },
      {
        id: 'avoid',
        label: '称病避席',
        hint: '少了应酬，也可能落人口实',
        success: {
          ops: [res('suspicion', 2)],
          facts: ['你以身子不适为由，辞了西苑的席。', '傍晚几处院门陆续开了，归来的人还在争论头两条船究竟谁先到岸。'],
        },
      },
    ],
  },
  {
    id: 'theft',
    title: '宫里的失窃',
    description:
      '少府监库里少了一匣东珠，出入册上最后一个名字，是你这里的粗使宫女。她说自己只去领过灯油。人跪在阶下，袖口还沾着两点没洗掉的油渍。',
    weight: 3,
    minDay: 8,
    options: [
      {
        id: 'investigate',
        label: '亲自彻查',
        hint: '智商·难｜查清有赏，查不出反会招疑',
        check: { ability: 'intelligence', stat: 'scheme', difficulty: 'hard' },
        success: {
          ops: [res('suspicion', -3), res('silver', 50), res('merit', 1)],
          facts: ['你把领用簿和当日出入册摊开对读。东珠从后窗递了出去，名册上自然没有来取的人。', '顺着送货的车查下去，牵出一位管事姑姑的远房侄子。少府监清了宫女的嫌疑，送来五十两赏银。'],
        },
        fail: {
          ops: [res('suspicion', 6)],
          facts: ['连问几回都查不到珠子的下落。那宫女受不住盘问，寻了短见，幸好有人及时救下。', '珠子仍无着落，你苛待宫人的话却传了出去。'],
        },
      },
      {
        id: 'report',
        label: '禀报皇后',
        hint: '交给皇后查办，减轻嫌疑',
        success: {
          ops: [aff('empress', 4), res('suspicion', -2)],
          facts: ['你去昭仪宫禀明经过。皇后听完要走了那本出入册。\n皇后：「知道了。人先留在我这里。」', '次日，少府监换了管事，受牵连的宫女调往浣衣局当差。'],
        },
      },
      {
        id: 'bury',
        label: '压下来',
        hint: '私下了结，会多添嫌疑和恶行',
        costSilver: 30,
        success: {
          ops: [res('suspicion', 4), item('jade_pendant', 1), moral('evil', 2)],
          facts: ['你花了三十两，请总管内侍暂且压下追查东珠的事。', '获释的宫女磕了三个头，临走把一块贴身收着的羊脂玉佩留给了你。'],
        },
      },
    ],
  },
  {
    id: 'rumor_you',
    title: '流言',
    description:
      '起先只是有人问，你入宫前可认得尚药院的医官。传到昭仪宫，已变成你同太医早有私交。今晨又有宫人来问，话该怎么回。',
    weight: 4,
    minDay: 12,
    condition: (state) => Boolean(state.player.flags.secret_affair) && Boolean(state.player.flags.saw_rumor) === false,
    options: [
      {
        id: 'deny',
        label: '当众澄清',
        hint: '情商·中｜当面说明，若说不清会更惹眼',
        check: { stat: 'appearance', difficulty: 'normal', bonus: 5 },
        success: {
          ops: [res('suspicion', -12), flag('saw_rumor', true)],
          facts: ['你趁请安把这几日的传言摆到明处，请最先听说的人当面说清来由。', '一时无人答话。\n皇后：「既是无稽之谈，往后就不必再提了。」'],
        },
        fail: {
          ops: [res('suspicion', 8), flag('saw_rumor', true)],
          facts: ['你解释了半晌，旁人却揪着一句话，又问起你是哪日见过太医。', '后排也有人探头来听。你只得收住话头。'],
        },
      },
      {
        id: 'trace',
        label: '追查源头',
        hint: '智商·难｜找到最早传话的人，查得太急容易露风声',
        check: { ability: 'intelligence', stat: 'scheme', difficulty: 'hard' },
        success: {
          ops: [res('suspicion', -10), res('merit', 2), flag('saw_rumor', true)],
          facts: ['几个人说的日子各不相同，倒都提过同一个传话的宫女。', '你悄悄把她调去绣作局。几日后，再没人来打听这桩事。'],
        },
        fail: {
          ops: [res('suspicion', 10), flag('saw_rumor', true)],
          facts: ['你接连叫了几个人来问话，第二个才进门，第一个已把事情传了出去。', '皇后身边的姑姑特意走了一趟，叫你到此为止。'],
        },
      },
      {
        id: 'dowager',
        label: '去求太后',
        hint: '太后好感需达 40，请她出面止住传言',
        requires: (state) => {
          const dowager = state.npcs.find((npc) => npc.id === 'dowager')
          return (dowager?.affection ?? 0) >= 40 ? null : '太后与你还没有这份情面'
        },
        success: {
          ops: [aff('dowager', 3), res('suspicion', -15), flag('saw_rumor', true)],
          facts: ['到了长信宫，你只说了一句，眼泪便落在了蒲团上。', '太后让人搀你起身。\n太后：「哀家知道了。再有人问起，就叫她到长信宫来问。」'],
        },
      },
    ],
  },
  {
    id: 'empress_lecture',
    title: '皇后训诫',
    description:
      '昭仪宫来传你。皇后面前摊着几页出入簿，手指沿着上头的名姓划到末尾。\n皇后：「近来你宫里，进出的人杂了些。」',
    weight: 5,
    minDay: 15,
    condition: (state) => (state.npcs.find((npc) => npc.id === 'emperor')?.affection ?? 0) >= 40,
    options: [
      {
        id: 'kneel',
        label: '伏低认错',
        hint: '先认疏失，减轻嫌疑',
        success: {
          ops: [aff('empress', 4), res('suspicion', -6)],
          facts: ['你跪下领了训，承认自己疏于照看门户。', '皇后合上簿子，只嘱咐你回去把来往的人好好理一理。'],
        },
      },
      {
        id: 'argue',
        label: '分辩几句',
        hint: '当面争辩，可能惹恼皇后',
        success: {
          ops: [aff('empress', -5), res('suspicion', 4)],
          facts: ['你依次说清了每个人的来意，连哪一日、几时来的都报了出来。', '皇后把簿子推回你跟前。\n皇后：「记得这样清楚，倒省得我叫人念了。」'],
        },
      },
      {
        id: 'silent',
        label: '一言不发',
        hint: '听完训诫再退下，嫌疑略减',
        success: {
          ops: [res('suspicion', -2)],
          facts: ['你跪在原处，等皇后把几页簿子翻完。', '她摆手让你退下。隔着门帘，你听见掌事姑姑叫人撤了笔墨。'],
        },
      },
    ],
  },
  {
    id: 'huifei_pregnant',
    title: '宠妃有喜',
    description:
      '鸣鸾宫的份例照单送过一回，少府监又送去一回。这才传出准信，慧妃有了身孕。陛下吩咐用度加倍，皇后也遣人送了安胎药。',
    weight: 3,
    minDay: 14,
    condition: (state) => {
      const huifei = state.npcs.find((npc) => npc.id === 'huifei')
      return Boolean(huifei?.alive) && (huifei?.favor ?? 0) >= 40
    },
    options: [
      {
        id: 'congratulate',
        label: '备礼道贺',
        hint: '送份贺礼，与慧妃多些来往',
        costSilver: 80,
        success: {
          ops: [aff('huifei', 6), res('suspicion', -2)],
          facts: ['你备了份滋养的药材，亲自送去鸣鸾宫。', '慧妃倚在榻上，吩咐身边人另取一只匣子装好。\n慧妃：「你有心了。这几日来看我的，数你想得周到。」'],
        },
      },
      {
        id: 'spy',
        label: '暗中打探',
        hint: '智商·难｜探听鸣鸾宫近日的用药，走漏风声会惹恼慧妃',
        check: { ability: 'intelligence', stat: 'scheme', difficulty: 'hard' },
        success: {
          ops: [flag('alert_until', 999), flag('huifei_secret', true), res('suspicion', -4), item('letter', 1)],
          facts: ['鸣鸾宫里管煎药的小内侍说漏了嘴，送进去的安胎方已经换过一回。', '你留下一封提及此事的密信。至于为何换方，信里没说。'],
        },
        fail: {
          ops: [res('suspicion', 6), aff('huifei', -8)],
          facts: ['你托人打听的话兜了一圈，又传回鸣鸾宫。', '隔日慧妃遣人送来一碟点心，特意叫来人转告，劳你这样惦记，她先谢过了。'],
        },
      },
      {
        id: 'watch',
        label: '冷眼旁观',
        hint: '暂不过问，慧妃会记得你没来',
        success: {
          ops: [aff('huifei', -3)],
          facts: ['你没有去鸣鸾宫，也没托人送礼。', '贺礼记了好几页，收簿时，慧妃身边的宫人又从头翻了一遍。'],
        },
      },
    ],
  },
  {
    id: 'emperor_ill',
    title: '陛下染恙',
    description:
      '陛下批折子时咳了血。尚药院连夜派人赶到含章殿。皇后在殿外候着，各宫递进去的问安帖全压在门房，一张也没往里送。',
    weight: 3,
    minDay: 20,
    options: [
      {
        id: 'nurse',
        label: '求去侍疾',
        hint: '武艺·难｜侍疾要连着守夜，体力不支可能染上风寒',
        check: { stat: 'constitution', difficulty: 'hard' },
        success: {
          ops: [aff('emperor', 7), res('merit', 2), flag('nursed', true)],
          facts: ['你获准在含章殿侍疾。头一夜煎药换帕，隔一会儿就得起身。次夜咳声少了，你坐在脚踏上打了个盹。', '醒时肩上多了件大氅。值夜的内侍说，是陛下叫他拿来的。'],
        },
        fail: {
          ops: [aff('emperor', -1), status('cold', 5)],
          facts: ['在殿外熬到后半夜，你眼前一黑，险些栽下台阶。', '醒来已在自己屋里，头沉得很。魏怀恩传来陛下的话，叫你好生歇着。'],
        },
      },
      {
        id: 'soup',
        label: '送一盅汤',
        hint: '托内侍把汤送到御前',
        costSilver: 50,
        success: {
          ops: [aff('emperor', 3)],
          facts: ['你守着小炉炖好一盅雪梨汤，交给魏怀恩。', '隔日他来还汤盅，说陛下喝了两口，特意问了一声是谁做的。'],
        },
      },
      {
        id: 'ignore',
        label: '按兵不动',
        hint: '少受人议论，也少了一回亲近的机会',
        success: {
          ops: [res('suspicion', -2), aff('emperor', -2)],
          facts: ['你照例递了问安帖，没往含章殿去。', '当值的名册从头传到尾，你没在上头添名字。'],
        },
      },
    ],
  },
  {
    id: 'family_letter',
    title: '家书',
    description:
      '兄长来信，开头说兵部的差事有了着落，又说家里一切安好。纸都折过了，折痕上横添了一句，父亲从前往来的那些人，如今大多离了京。',
    weight: 5,
    minDay: 10,
    options: [
      {
        id: 'reply',
        label: '回信并捎些银子',
        hint: '接济家里，让兄长手头宽裕些',
        costSilver: 80,
        success: {
          ops: [aff('brother', 5), res('merit', 1)],
          facts: ['你写了封长信，把攒下的八十两一并捎回去。', '兄长回了八个字，「家中安好，勿念，自保」。末尾两字，落笔格外重。'],
        },
      },
      {
        id: 'ask',
        label: '托兄长打点前朝',
        hint: '权谋·中｜替兄长寻门路，也可能招来非议',
        check: { ability: 'politics', stat: 'scheme', difficulty: 'normal', bonus: 6 },
        success: {
          ops: [res('merit', 1)],
          facts: ['你托兄长去问问父亲的故交，又给长信宫的管事捎了句话。', '再来信时，兄长已经升了员外郎。信末那一行新衔，他写得格外工整。'],
        },
        fail: {
          ops: [res('suspicion', 3), aff('brother', -2)],
          facts: ['兄长一连拜访了几家旧识，被人参了一本，说他四处钻营。', '消息传进宫里，请安时便有人当着你的面问起兵部的差事。'],
        },
      },
      {
        id: 'no_reply',
        label: '不回',
        hint: '暂不回信，兄长会失望',
        success: {
          ops: [aff('brother', -3)],
          facts: ['你将家书收进妆匣，没有回信。', '临睡前想起从前过河，兄长背你走到半路，还要回头问一句，鞋浸湿没有。'],
        },
      },
    ],
  },
  {
    id: 'court_impeach',
    title: '前朝风浪',
    description:
      '兄长连夜捎信，有人翻出父亲旧年经手的河工，参了他一本，说他借差事结交地方官。折子还压在通政司，尚未送到御前。',
    weight: 3,
    minDay: 30,
    condition: (state) => state.player.stats6.finance >= 10,
    options: [
      {
        id: 'dowager',
        label: '去求太后',
        hint: '太后好感需达 45，请她过问这桩旧事',
        requires: (state) => {
          const dowager = state.npcs.find((npc) => npc.id === 'dowager')
          return (dowager?.affection ?? 0) >= 45 ? null : '太后未必肯为你家出头'
        },
        success: {
          ops: [aff('dowager', 3), res('suspicion', -3)],
          facts: ['你往长信宫，把父亲当年经手河工的始末细细禀了。', '太后捻完一圈佛珠，叫人收起旧卷。\n太后：「你父亲当年治河，哀家见过。这事到此为止。」'],
        },
      },
      {
        id: 'silver',
        label: '使银子压折子',
        hint: '暂缓递呈，也会留下嫌疑',
        costSilver: 200,
        success: {
          ops: [res('suspicion', 2), moral('evil', 2)],
          facts: ['二百两银子递进通政司，那本折子被压到了最底下。', '兄长松了口气。可往后每送出一批折子，压在它上头的便少一本。'],
        },
      },
      {
        id: 'wait',
        label: '静观其变',
        hint: '听候处置，可能牵连兄长',
        success: {
          ops: [aff('brother', -4)],
          facts: ['你没托人递话，折子照常呈到了御前。', '陛下留中未发，兵部却先停了兄长的差事。'],
        },
      },
    ],
  },
  {
    id: 'night_zither',
    title: '夜半琴声',
    description:
      '夜里睡不着，你把琴搬到廊下。才弹了半阕，墙外的脚步声停了。你在末一个音上略缓了缓，那边有人轻声哼出了下一句。',
    weight: 3,
    minDay: 16,
    condition: (state) => {
      const emperor = state.npcs.find((npc) => npc.id === 'emperor')
      return (emperor?.affection ?? 0) >= 22
    },
    options: [
      {
        id: 'answer',
        label: '接着弹下去',
        hint: '技艺·中｜接住墙外的调子',
        check: { stat: 'talent', difficulty: 'normal' },
        success: {
          ops: [aff('emperor', 5), res('merit', 1)],
          facts: ['你没停手，顺着那一声转入《良宵引》。', '一曲弹完，隔墙才有脚步声远去。次日魏怀恩带来一句话，陛下昨夜睡得很好。'],
        },
        fail: {
          ops: [aff('emperor', -1), res('suspicion', 1)],
          facts: ['换弦时手上一紧，弦忽地断了。', '你还没收起琴，墙外的人已经走远。'],
        },
      },
      {
        id: 'listen',
        label: '停了琴，听墙外',
        hint: '听听对方是否还会应声',
        success: {
          ops: [aff('emperor', 2), res('suspicion', 1)],
          facts: ['你按住琴弦。廊下静了，墙外也静了。', '等了许久，那边传来一声轻叹。再响起来的便是远去的脚步。'],
        },
      },
      {
        id: 'close',
        label: '抱琴回屋',
        hint: '就此收琴，免得引人留意',
        success: {
          ops: [aff('emperor', -2), res('suspicion', -2)],
          facts: ['你抱琴回屋，顺手关了窗。', '这一夜睡得浅，几回听见响动，都以为墙外那人还没走。'],
        },
      },
    ],
  },
  {
    id: 'soup',
    title: '一碗不该来的汤',
    description:
      '傍晚，一个面生的小内侍送来一盅银耳羹。问是哪边送来的，他只说是主子赏的。再要问清是哪位主子，人已退到了门外。盅盖掀开，还冒着热气。',
    weight: 3,
    minDay: 22,
    condition: (state) => (state.npcs.find((npc) => npc.id === 'emperor')?.affection ?? 0) >= 30,
    options: [
      {
        id: 'test',
        label: '让人验一验',
        hint: '智商·中｜送去尚药院查验，或能留下凭据',
        check: { ability: 'intelligence', stat: 'scheme', difficulty: 'normal', bonus: 6 },
        success: {
          ops: [res('suspicion', -6), item('letter', 1), res('merit', 1)],
          facts: ['沈照白看过送来的银耳羹，叫人把查验的结果另封成一封密信。', '他将信递给你。\n沈照白：「这盅羹动过手脚。送来的人，你可还认得？」'],
        },
        fail: {
          ops: [res('suspicion', 5)],
          facts: ['尚药院没查出异样。再叫人去问，竟没人认得那个送汤的小内侍。', '你吩咐撤下银耳羹。到了夜里，门房还在挨个问当值的人。'],
        },
      },
      {
        id: 'drink',
        label: '径自喝了',
        hint: '武艺·难｜喝下去可能伤身',
        check: { stat: 'constitution', difficulty: 'hard' },
        success: {
          ops: [res('suspicion', -2)],
          facts: ['你喝完银耳羹，把空盅放回托盘。', '直到掌灯也没觉出什么不适。送汤的人倒托门房问了一回，你究竟喝了没有。'],
        },
        fail: {
          ops: [res('suspicion', 3), status('cold', 6)],
          facts: ['才喝下半盏，手便抖得端不住碗。', '宫人赶去请了医官。接下来几日，你连起身都费劲。'],
        },
      },
      {
        id: 'give',
        label: '赏给身边宫女',
        hint: '将风险推给宫女，增加嫌疑和恶行',
        success: {
          ops: [res('suspicion', 3), moral('evil', 5)],
          facts: ['你把银耳羹赏给贴身宫女。她只喝了两口，入夜就病倒了。', '你吩咐把人送到柴房，没许旁人声张。值夜换班，仍有人问起她的去处。'],
        },
      },
    ],
  },
  {
    id: 'secret_visit',
    title: '角门外的影子',
    description:
      '三更刚过，窗外响起几下轻叩。先三下，隔了一会儿又是两下。来人没有出声，可这叩窗的节奏，你认得是顾行舟。',
    weight: 2,
    minDay: 20,
    condition: (state) =>
      state.npcs.some((npc) => npc.id==='gu_yunzhao' && npc.met && npc.present && npc.alive && npc.affection >= 30) &&
      Boolean(state.player.flags.secret_affair) === false,
    options: [
      {
        id: 'open',
        label: '开门',
        hint: '权谋·中｜即使无人撞见，私下往来也会招疑',
        check: { stat: 'scheme', difficulty: 'normal', bonus: 4 },
        success: {
          ops: [
            aff('gu_yunzhao', 8),
            flag('secret_affair', 'gu_yunzhao'),
            flag('secret_heat', 10),
            res('suspicion', 3),
          ],
          facts: ['你披衣开门，顾行舟正站在阶下。他从怀中取出一只油纸包，里面是两块还温着的栗子糕。', '顾行舟：「白日里当值，瞧见铺子新开了一炉。你尝尝，还合口味么？」', '你往廊下看了一眼，侧身让他进屋，掩上了门。'],
        },
        fail: {
          ops: [aff('gu_yunzhao', 3), flag('secret_heat', 16), res('suspicion', 8)],
          facts: ['门才开了半扇，远处便响起巡夜的梆子。', '顾行舟退到廊柱后。你们隔着半步，等那阵脚步声过去，谁也没开口。'],
        },
      },
      {
        id: 'refuse',
        label: '隔窗让他走',
        hint: '免去今夜的风险，顾行舟却会伤心',
        success: {
          ops: [aff('gu_yunzhao', -4), res('suspicion', -2), flag('secret_heat', 0)],
          facts: ['门没有开。隔着窗纸，只有低低的一句。\n你：「走吧。」', '窗外隔了好一会儿才有回音。\n顾行舟：「是。」\n脚步声渐渐远了。'],
        },
      },
    ],
  },
  {
    id: 'pregnancy_scare',
    title: '动了胎气',
    description:
      '夜里一阵腹痛，起身时见了红。值夜的宫女慌忙点灯，连外衣都顾不上披。\n值夜宫女：「要不要这就去请太医？」',
    weight: 2,
    minDay: 5,
    condition: (state) => Boolean(state.player.pregnancy) && !Boolean(state.player.flags.ev_pregnancy_scare),
    options: [
      {
        id: 'doctor',
        label: '立刻传太医',
        hint: '请太医照料，保住这一胎',
        costSilver: 60,
        success: (state) => {
          const branch: EventBranch = {
            ops: [res('suspicion', -2), status('blessed', 4)],
            facts: ['太医赶来，诊过脉便让人撤了屋里的闲杂人等，嘱咐你安心静养。', '三日后再请脉，胎象已稳。值夜的宫女总算肯去补上一觉。'],
          }
          return branch
        },
      },
      {
        id: 'rest',
        label: '闭门静养，不声张',
        hint: '武艺·中｜暂不惊动旁人，若有闪失会失去孩子',
        check: { stat: 'constitution', difficulty: 'normal' },
        success: {
          ops: [res('suspicion', -1)],
          facts: ['你叫人掩上门，对外只说身子乏。', '静卧几日，血终于止了。宫人换下床褥，开了一扇窗透气。'],
        },
        fail: (state) => {
          const branch: EventBranch = {
            ops: [{ t: 'unpregnant' }, status('miscarriage', 12), res('suspicion', 4), aff('emperor', -2)],
            facts: ['到了第三日，出血仍未止住。太医来时，孩子已经没了。', '宫女收起那几件没做完的小衣裳，留在榻边陪着你。'],
          }
          return branch
        },
      },
    ],
  },
]

export const EVENT_BY_ID: Record<string, EventDef> = Object.fromEntries(EVENTS.map((event) => [event.id, event]))

export function eventFor(state:GameState,id:string) {
  return id.startsWith('intrigue:') ? crisisEvent(state,id) : EVENT_BY_ID[id]
}

/** 事件对玩家可见的选项（含花费与不可用原因）。 */
export function makePendingEvent(state: GameState, event: EventDef, cause: string): PendingEvent {
  return {
    id: event.id,
    title: event.title,
    description: courtNames(state,event.description),
    cause,
    day: state.world.elapsed,
    options: event.options.map((option) => {
      let disabledReason: string | null = null
      if (option.requires) disabledReason = option.requires(state)
      if (!disabledReason && option.costSilver && state.player.silver < option.costSilver) {
        disabledReason = `银两不足（需 ${option.costSilver} 两）`
      }
      if (!disabledReason && option.costItem) {
        const stack = state.player.items.find((item) => item.id === option.costItem)
        if (!stack || stack.qty <= 0) disabledReason = '身上没有这样东西'
      }
      return {
        id: option.id,
        label: option.label,
        hint: courtNames(state,option.hint),
        costSilver: option.costSilver,
        costItem: option.costItem,
        disabledReason: disabledReason ?? undefined,
      }
    }),
  }
}

export function resolveEventOption(
  state: GameState,
  eventId: string,
  optionId: string,
  rng: Rng,
): EventResolution {
  const event = eventFor(state,eventId)
  const option = event?.options.find((entry) => entry.id === optionId)
  if (!event || !option) {
    return { ops: [], facts: ['这件事就那样过去了。'], headline: '宫中琐事', tone: 'neutral', tags: [] }
  }

  const ops: Op[] = [...costOf(option)]
  let checkText: string | undefined
  let branch: EventBranch
  let ok = true

  if (option.check) {
    const check = resolveCheck(state, option.check, rng)
    checkText = check.text
    ok = successful(check.tier)
    const chosen = ok ? option.success : option.fail
    branch = chosen ? branchOf(chosen, state, rng) : { ops: [], facts: [check.text] }
  } else {
    branch = branchOf(option.success, state, rng)
  }

  // 事件成功后额外记一个 flag，避免重复触发
  if(!event.id.startsWith('intrigue:'))ops.push(flag(`ev_${event.id}`, true))
  ops.push(...branch.ops)

  return {
    ops, ok,
    facts: branch.facts.map(line=>courtNames(state,line)),
    headline: event.title,
    tone: branch.tone ?? (ok ? 'good' : 'bad'),
    tags: ['event', event.id],
    checkText,
  }
}

function costOf(option: EventOptionDef): Op[] {
  const ops: Op[] = []
  if (option.costSilver) ops.push(res('silver', -option.costSilver))
  if (option.costItem) ops.push(item(option.costItem, -1))
  return ops
}

export function eventEligible(state: GameState, event: EventDef): boolean {
  if(state.npcs.find(n=>n.id==='empress')?.present===false&&
    ['shangsi','selection','empress_birthday','theft','rumor_you','empress_lecture','huifei_pregnant','emperor_ill'].includes(event.id))return false
  if (event.once !== false && has(state, event.id)) return false
  if (event.date) {
    if (state.world.month !== event.date.month || state.world.day !== event.date.day) return false
  }
  if (event.minDay != null && state.world.elapsed < event.minDay) return false
  if (event.maxDay != null && state.world.elapsed > event.maxDay) return false
  if (event.condition && !event.condition(state)) return false
  return true
}
