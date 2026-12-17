import type { PendingEvent } from '../types'

export const scores = {
  banquet: {name:'Wuxia2 · 古筝琵琶版',scene:'宫宴、千秋、端午',page:'2018/10/13/wuxia2/'},
  intrigue: {name:'Black Crystal · 序奏',scene:'宫斗危机、查案、弹劾',page:'2023/11/23/black_crystal/'},
  letter: {name:'Oboro',scene:'家书、病中牵挂',page:'2019/04/08/oboro/'},
  parting: {name:'Sakuya4',scene:'夜半琴声、终局来信与结局',page:'2018/12/21/sakuya4/'},
} as const
export type Track = 'taohua'|'shenxian'|keyof typeof scores

// 只依据确定的事件身份选曲，不能由模型正文中的关键词触发。
export function eventScore(event?:Pick<PendingEvent,'id'|'cause'>|null):Track {
  const id=event?.id
  if(!id)return 'taohua'
  if(id.startsWith('storm:')||id==='rankContest'||id.startsWith('intrigue:')||event?.cause==='紧急事件')return 'intrigue'
  if(id.startsWith('decision:'))return 'parting'
  switch(id){
    case 'shangsi':case 'dowager_birthday':case 'empress_birthday':case 'dragon_boat':return 'banquet'
    case 'theft':case 'soup':case 'court_impeach':case 'secret_visit':return 'intrigue'
    case 'emperor_ill':case 'pregnancy_scare':case 'family_letter':return 'letter'
    case 'night_zither':return 'parting'
    default:return 'taohua'
  }
}
