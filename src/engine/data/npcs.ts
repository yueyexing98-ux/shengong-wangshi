import {rankDef} from './ranks'
import cast from './cast.json'
import {roleNotes} from './roleNotes'
import {slots} from '../chronicle'
import type { NpcProfile, NpcRole, NpcState, Player, RankId } from '../../types'
import { Rng } from '../rng'

const ROLE_LIKES: Record<SlotRole, string[]> = {
  emperor: ['诗文', '清淡的茶', '澧南', '旧书', '棋局'],
  dowager: ['佛经', '河西旧族', '规矩', '沉水香', '家宴'],
  empress: ['端方守礼', '工笔花鸟', '按时请安', '旧例', '安静'],
  consort: ['新衣', '热闹', '被人捧着', '家乡小食', '首饰'],
  eunuch: ['银子', '被人敬着', '安稳', '好茶', '旧主子'],
  guard: ['刀', '沉默', '栗子糕', '干净的靴子', '夜值'],
  doctor: ['医书', '雪', '安静', '药香', '旧方子'],
  family: ['家书', '旧物', '弟妹', '热饭', '平安'],
}

const ROLE_DISLIKES: Record<SlotRole, string[]> = {
  emperor: ['被人试探', '后宫干政', '聒噪', '结党', '旧账'],
  dowager: ['寒门专宠', '废长立幼', '不敬祖宗', '逾矩', '外人插手'],
  empress: ['越位僭越', '狐媚惑主', '争宠', '私相授受', '不守规矩'],
  consort: ['被人压一头', '清高', '失宠', '被查账', '冷脸'],
  eunuch: ['典正司', '断财路', '新主子', '被记账'],
  guard: ['宫里的规矩', '罪臣之后四个字', '被人收买', '拖累'],
  doctor: ['催方子', '后宫争斗', '被人收买', '误诊'],
  family: ['宫里受委屈', '债主上门', '被人拿捏', '远行'],
}

const TAGS: Record<SlotRole, string[]> = {
  emperor: ['多疑', '重情', '勤政', '雅好诗文', '寡言', '念旧'],
  dowager: ['信佛', '护短', '看重河西旧族', '耳聪', '不怒自威'],
  empress: ['端方', '善妒', '出身名门', '守规矩', '记性好'],
  consort: ['艳烈', '温吞', '心细', '天真', '会看眼色', '清高', '爱笑'],
  eunuch: ['贪财', '消息灵通', '伺候过三朝', '圆滑', '记仇'],
  guard: ['冷面', '身手好', '罪臣之后', '寡言', '守诺'],
  doctor: ['清冷', '医术高明', '口风紧', '心细', '不近人情'],
  family: ['护妹', '性子急', '在枢院当差', '要面子', '报喜不报忧'],
}

type SlotRole = Exclude<NpcRole,'outside'>
interface SlotDef {
  id: string
  role: SlotRole
  rank?: RankId
  age: [number, number]
  favor: [number, number]
  affection: [number, number]
  power: [number, number]
  romance: boolean
  present: boolean
  titleFixed?: string
}

const SLOTS: SlotDef[] = [
  { id: 'emperor', role: 'emperor', age: [26, 34], favor: [0, 0], affection: [4, 14], power: [96, 100], romance: false, present: true, titleFixed: '陛下' },
  { id: 'dowager', role: 'dowager', age: [50, 58], favor: [0, 0], affection: [4, 14], power: [86, 95], romance: false, present: true, titleFixed: '太后' },
  { id: 'empress', role: 'empress', rank: 'huanghou', age: [28, 36], favor: [45, 65], affection: [-2, 8], power: [70, 84], romance: false, present: true, titleFixed: '皇后' },
  { id: 'huifei', role: 'consort', rank: 'fei', age: [23, 30], favor: [38, 58], affection: [-26, 4], power: [48, 70], romance: false, present: true },
  { id: 'wanpin', role: 'consort', rank: 'pin', age: [22, 29], favor: [22, 42], affection: [-2, 14], power: [30, 50], romance: false, present: true },
  { id: 'chunguiren', role: 'consort', rank: 'guiren', age: [17, 21], favor: [10, 30], affection: [12, 34], power: [10, 24], romance: false, present: true },
  { id: 'lanchangzai', role: 'consort', rank: 'changzai', age: [20, 26], favor: [12, 30], affection: [-14, 2], power: [14, 30], romance: false, present: true },
  { id: 'tanger', role: 'consort', rank: 'daying', age: [15, 18], favor: [0, 8], affection: [0, 6], power: [6, 14], romance: false, present: false },
  { id: 'lidequan', role: 'eunuch', age: [44, 54], favor: [0, 0], affection: [8, 22], power: [48, 66], romance: false, present: true, titleFixed: '总管内侍' },
  { id: 'gu_yunzhao', role: 'guard', age: [23, 30], favor: [0, 0], affection: [-4, 4], power: [18, 30], romance: true, present: true, titleFixed: '御前侍卫' },
  { id: 'shen_mobai', role: 'doctor', age: [30, 38], favor: [0, 0], affection: [-2, 6], power: [14, 26], romance: true, present: true, titleFixed: '尚药院判' },
  { id: 'brother', role: 'family', age: [30, 38], favor: [0, 0], affection: [45, 62], power: [36, 52], romance: false, present: true, titleFixed: '娘家兄长' },
]

const previousRelations: Record<SlotRole, string> = {
    emperor: '太后（生母）· 皇后（正妻）· 宠妃（新宠）',
    dowager: '陛下（亲子）· 皇后（儿媳）· 河西旧族',
    empress: '陛下（夫君）· 太后（长辈）· 宠妃（宿敌）',
    consort: '皇后（中宫）· 宠妃（争锋）· 你（初识）',
    eunuch: '陛下（主子）· 各宫（生意）· 你（可打点）',
    guard: '你（未识）· 尚药院判（旧友）',
    doctor: '你（未识）· 御前侍卫（旧友）',
    family: '你（妹妹）· 嫂嫂（当家）· 枢院同僚',
}

/** 只替换旧版内置字段的显示文字。不会写入存档或刷新随机偏好。 */
export function npcText(npc:NpcState){
  const old=npc.profile
  const note=roleNotes[npc.id]
  if(!note||npc.role==='outside')return {description:npc.description,extra:old}
  const [summary,age,line]=note.previous
  const card=cast.find(x=>slots[x.r]===npc.id)
  const description=card&&npc.description===summary?card.history:npc.description
  if(!old||!card)return {description,extra:old}
  const extra={
    ...old,
    secret:old.secret===summary||old.secret===card.history?note.secret:old.secret,
    relation:old.relation===previousRelations[npc.role]?note.relation:old.relation,
    timeline:old.timeline?.map((text,i)=>i===0&&text===age?card.age:i===1&&text===line?card.line:text),
  }
  return {description,extra}
}

function profileFor(slot: SlotDef, role: typeof cast[number], rng: Rng): NpcProfile {
  const likes = rng.shuffle(ROLE_LIKES[slot.role]).slice(0, 3)
  const dislikes = rng.shuffle(ROLE_DISLIKES[slot.role]).slice(0, 2)
  const note=roleNotes[slot.id]
  return {
    likes,
    dislikes,
    secret: note?.secret ?? role.history,
    timeline: [role.age,role.line],
    relation: note?.relation ?? previousRelations[slot.role],
  }
}

/** 生成一局的全部身份槽位；姓名身份来自人物志，关系与偏好按存档种子生成。 */
export function buildNpcs(player: Player, seed = 'default'): NpcState[] {
  return SLOTS.map((slot) => {
    const rng = new Rng(seed+':npc:'+slot.id)
    const role=cast.find(x=>slots[x.r]===slot.id)!
    const title=slot.titleFixed??role.job
    const name=(slot.id==='brother'?player.surname:'')+role.name
    const age=parseInt(role.age)
    return {
      id: slot.id,
      name,
      title,
      role: slot.role,
      rank: slot.role==='empress'?'huanghou':slot.rank,
      residence: ({empress:'kunninggong',huifei:'xianfugong',wanpin:'zhongcuigong',chunguiren:'jingrengong',lanchangzai:'yanxigong',tanger:'jingyanggong',emperor:'yangxindian',dowager:'cininggong'} as Record<string,string>)[slot.id],
      merit: slot.rank?rankDef(slot.rank).req?.merit:0,
      age,
      favor: rng.int(slot.favor[0], slot.favor[1]),
      affection: rng.int(slot.affection[0], slot.affection[1]),
      trust: 0,
      power: rng.int(slot.power[0], slot.power[1]),
      present: slot.present,
      alive: true,
      romance: slot.romance,
      tags: rng.shuffle(TAGS[slot.role]).slice(0, 3),
      description: role.history,
      met: false,
      profile: profileFor(slot,role,rng),
    }
  })
}

export function getNpc(npcs: NpcState[], id: string): NpcState | undefined {
  return npcs.find((npc) => npc.id === id)
}

export function consorts(npcs: NpcState[]): NpcState[] {
  return npcs.filter((npc) => npc.role === 'consort' && npc.alive && npc.present)
}

/** 当前圣宠最高的妃嫔（不含玩家）。伴寝竞争、妒忌都看这个。 */
export function topRival(npcs: NpcState[]): NpcState | null {
  const list = consorts(npcs)
  if (list.length === 0) return null
  return [...list].sort((a, b) => b.favor - a.favor)[0]
}

export function romanceNpcs(npcs: NpcState[]): NpcState[] {
  return npcs.filter((npc) => npc.romance && npc.alive && npc.present && npc.met)
}
