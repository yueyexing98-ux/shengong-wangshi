import type {GameState,SixStats,TurnOutcome,ItemStack} from '../types'
import {ITEM_BY_ID} from './data/items'
import {known,person,personName,week,freshChronicle} from './chronicle'
import {studyNames} from './life'
import {needPractice,needXp} from './progress'
import {applyOps,flag,item,type Op} from './ops'
import {Rng,turnSeed} from './rng'

interface Use {
  verb:string
  scene:string
  skill?:keyof SixStats
  role?:number
  route?:number
}

// 每种物品的主动效果一局一次。送礼沿用原有消耗和判定，信物不可误送。
const uses:Record<string,Use>={
  jade_pendant:{verb:'辨认玉印',skill:'intelligence',scene:'你拿旧契比过，才认出玉上的两道家印。一道在上，一道压着旧款，先后经手的是哪两家，倒过来一看就清楚了。'},
  sachet:{verb:'拆样学绣',skill:'craft',scene:'你拆开香囊，照着反面的走线学会了一种收针法。'},
  hairpin:{verb:'练习礼仪',skill:'empathy',scene:'你照着镜子练习行礼，直到转身时发钗上的蝶翅也能稳住。'},
  rouge:{verb:'研习妆仪',skill:'empathy',scene:'宫人起初都说随你。等你调了几样深浅不一的胭脂，她们才肯凑到镜前，各自指一指喜欢的那盒。'},
  sutra:{verb:'校读经文',skill:'intelligence',scene:'你把经文逐字校完，在末页补上漏抄的两行。'},
  brocade:{verb:'学习估价',skill:'finance',scene:'你拿妆花缎换回几方标过价的布样。摸一摸经纬的疏密，再对着日头看染色，便能估个八九不离十。'},
  ginseng:{verb:'换取骑术课',skill:'martial',scene:'家里卖了山参，替你付了马场的束脩。师傅让你慢慢绕场，几圈下来，身子跟得上马步了。'},
  horse_notes:{verb:'研读笔记',skill:'martial',scene:'你照着旧笔记练习调整重心。马转过拐角时，你第一次没被颠离鞍面。'},
  ledger:{verb:'核算账例',skill:'finance',scene:'你把两地运价分开演算，终于看出那笔多付的转运钱藏在哪里。'},
  council:{verb:'研读廷议',skill:'politics',scene:'两位素来不和的大臣竟在同一张议稿上署了名。你把各自的旧折找来一对，才看出这件事两家都能得益。'},
  letter:{verb:'核验密信',role:17,scene:'掌事宫女〇核过少府监的印记，把原件封入档案，给你留下了回信的地址。'},
  qin_leaf:{verb:'送还琴谱',role:21,route:42,scene:'听潮阁的琴师〇回信补上了缺失的两拍。她留了一行小字，请你得空也寄一支曲子给她。'},
  river_rubbing:{verb:'寄往青崖',role:42,route:92,scene:'河边的〇寄来另一张门框拓片。两张纸叠起来，两道水痕恰好重合。那年水涨到哪一级，如今又多一人能作证。'},
  court_copy:{verb:'请人对卷',role:24,route:95,scene:'史官〇在副本上逐一标明差异。你把他签过名的校记送交典正司，换回了一张复核凭据。'},
  medical_notes:{verb:'送还医案',role:23,route:44,scene:'尚药院的医女〇认出了自己的图。她寄回一份有署名的校稿，同意日后与你一道整理。'},
  sea_book:{verb:'请人校译',role:36,route:100,scene:'通译〇在那个圈了三遍的词旁另写了两字。照原来的译法，两地人会把同一件事听成两个意思。你们约好有疑问便通信。'},
}
const finds:Record<string,[string,string]>={
  perform:['qin_leaf','散场时，乐工把一张缺角的琴谱交给了你。'],
  garden:['horse_notes','凉亭里有人在分送旧书，你挑了一册骑术笔记。'],
  charity:['river_rubbing','一位来自青崖的老人请你收下一张水位拓片。'],
  probe:['court_copy','跑腿的人另带回一份准予查阅的会审副本。'],
  investigate:['ledger','管账的人送来一本供核算用的商行账例。'],
  medicine:['medical_notes','医官包好药，又附了一本可供翻阅的佚名医案。'],
  family:['sea_book','家里托人捎来一本沿海流传的两地译本。'],
  petition:['council','值房送回一册准许传阅的廷议选录。'],
}
export const hasItem=(s:GameState,id:string)=>s.player.items.some(it=>it.id===id&&it.qty>0)
export const usedItem=(s:GameState,id:string)=>s.player.flags['used_'+id]===true

export function findItem(s:GameState,action:string){
  const found=finds[action]
  if(!found)return
  const [id,text]=found
  if(hasItem(s,id)||usedItem(s,id))return
  if(!new Rng(turnSeed(s.meta.seed,s.meta.turn+1,'find:'+action)).chance(.42))return
  return {op:item(id,1),text}
}

export function useInfo(s:GameState,id:string){
  if(!Object.hasOwn(uses,id)||!hasItem(s,id))return
  const use=uses[id]
  const {role,skill}=use
  const npc=role?person(s,role):undefined
  const hint=skill?studyNames[skill]+'经验 +2':(role&&known(s,role)?'联系'+personName(s,role):'结识相关人物')+'，信任最多 +10'
  const blocked=usedItem(s,id)?'本局已用过这件物品'
    :skill&&s.player.stats6[skill]>=20?'该属性已满'
    :skill&&s.player.growth[skill].weeks<needPractice(s.player.stats6[skill])&&s.player.growth[skill].xp+2>needXp(s.player.stats6[skill])?'请先实践，避免浪费经验'
    :npc&&s.player.flags['severed_'+npc.id]?'双方已经断交'
    :npc&&(!npc.alive||!npc.present)?'对方已无法往来'
    :npc?.met&&npc.trust>=100&&!use.route?'对方已经完全信任你'
    :s.ending||s.pendingEvent?'当前无法使用':undefined
  return {...use,hint,blocked}
}

export function useFromBag(s:GameState,id:string):TurnOutcome|undefined{
  const use=useInfo(s,id)
  if(!use||use.blocked)return
  const ops:Op[]=[item(id,-1),flag('used_'+id,true)]
  if(use.skill)ops.push({t:'skill',key:use.skill,label:studyNames[use.skill]})
  if(use.role)ops.push({t:'introduction',role:use.role})
  const name=ITEM_BY_ID[id].name
  const {state,log}=applyOps(s,ops,{source:'action',label:use.verb+' · '+name})
  const result=use.role?use.scene.replace('〇',personName(state,use.role)):use.scene
  const c=state.chronicle??=freshChronicle()
  c.history.push({week:week(state),title:name,choice:use.verb,result,people:use.role?[use.role]:[]})
  return {state,log,event:null,ending:null,facts:{headline:log.label,lines:[result],tone:'good'}}
}

export function objectMemory(s:GameState,num:number){
  const entry=Object.entries(uses).find(([id,use])=>use.route===num&&usedItem(s,id))
  if(!entry)return
  const [id,use]=entry
  return '信物 · '+ITEM_BY_ID[id].name+'\n'+use.scene.replace('〇',personName(s,use.role!))
}

export function restoreItems(raw:unknown):ItemStack[]{
  const byId=new Map<string,number>()
  if(Array.isArray(raw))for(const row of raw){
    if(!row||typeof row.id!=='string'||!Object.hasOwn(ITEM_BY_ID,row.id)||!Number.isSafeInteger(row.qty)||row.qty<1)continue
    byId.set(row.id,Math.min(Number.MAX_SAFE_INTEGER,(byId.get(row.id)??0)+row.qty))
  }
  return Array.from(byId,([id,qty])=>({id,qty}))
}
