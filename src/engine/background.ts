import type {CreationProfile,GameState} from '../types'
import {meet} from './chronicle'
import {clamp} from './data/balance'

const origins={
 power:{contact:25,gain:'家中有陆廷衡的门帖',risk:'权力交接时易受牵连',pressure:['frame','power','clan']},
 martial:{contact:32,gain:'认识边帅穆成川',risk:'容易有人借家名办事',pressure:['borrow','debt','clan']},
 foreign:{contact:33,gain:'与澜国使臣岑济有往来',risk:'两岸来信更易惹人猜疑',pressure:['frame','smile','betray']},
 wealth:{contact:22,gain:'认识掌柜罗金台，带更多现银',risk:'商号与亲族更常登门求援',pressure:['trade','borrow','debt']},
}
const talent:Record<string,string[]>={
 appearance:['garden','serve','perform'],eq:['greet','visit','flower','befriend'],iq:['medicine','probe','plead','investigate'],
 martial:['garden','water'],politics:['petition','plot','secret','power','frame']
}
const skill:Record<string,string[]>={
 arts:['perform','plead','flower'],ride:['garden','water','perform'],kitchen:['medicine','poison'],
 needle:['greet','visit','gift','perform'],book:['family','investigate','trade'],scheme:['petition','plot','secret','power','frame'],
 eye:['probe','befriend','smile','betray']
}
const keyOf=(id?:string)=>id?.replace(/\d+$/,'')??''
const family=(o?:string)=>origins[keyOf(o) as keyof typeof origins]
export function originEffect(origin?:string){
 const entry=family(origin)
 return entry ? entry.gain+'，'+entry.risk:'没有显赫门路，家门引来的关注较少'
}
export function homePressure(s:GameState,kind:string){
 const id=s.player.creation?.originId,o=family(id)
 return o?.pressure.includes(kind)?(id?.endsWith('40')?18:id?.endsWith('20')?12:8):0
}
export function introduceFamily(s:GameState){
 const id=s.player.creation?.originId,entry=family(id)
 if(!entry)return
 const tier=id!.endsWith('40')?3:id!.endsWith('20')?2:1
 meet(s,entry.contact,'入宫前已有往来',0)
 const n=s.npcs.find(x=>x.id==='guest-'+entry.contact)!
 n.trust=6*tier;n.affection=clamp(n.affection+tier*4)
 s.chronicle!.contacts[entry.contact].trust=n.trust
 s.counters.reputation=tier*4
}
export function trained(c:CreationProfile|undefined,action:string){
 return talent[keyOf(c?.talentId)]?.includes(action)?c!.talentName:
    skill[keyOf(c?.skillId)]?.includes(action)?c!.skillName:undefined
}
export function practiceBenefits(id:string,isTalent:boolean){
 const names:Record<string,string>={garden:'游园',serve:'伴寝',perform:'献艺',greet:'请安',visit:'拜访',flower:'寄花',befriend:'结交',medicine:'就医',probe:'探听',plead:'求见',investigate:'查账',water:'临水遇险',petition:'进言',plot:'谋划',secret:'私会',power:'失势',frame:'栽赃',poison:'中毒',gift:'赠礼',family:'家事',trade:'商路',smile:'识人',betray:'倒戈'}
 return (isTalent?talent:skill)[keyOf(id)]?.filter(x=>x!=='gift').map(x=>names[x]).join('、')||''
}
export function scrutiny(n:number){
 return n>=80?'严查出入':n>=60?'有人跟查':n>=30?'有人留心':'暂未引人注意'
}
