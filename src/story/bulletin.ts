import type {GameState} from '../types'
import {Rng} from '../engine/rng'
import {RANKS} from '../engine/data/ranks'
import {BAL} from '../engine/data/balance'
import {cnNumber,dateLabel} from '../engine/state'
import {boardContext,compileStandings,validStandings,type Standings} from './standings'

export const newsCategories=['宫廷','朝政','市井','四方'] as const
export type NewsCategory=typeof newsCategories[number]
export interface NewsItem { source:string; text:string; category?:NewsCategory }

// 未分栏的旧刊只按已有标题和正文归类，不改写报道。
export function categoryOf(item:NewsItem):NewsCategory {
 if(item.category && newsCategories.includes(item.category))return item.category
 for(const line of [item.source,item.text]){
   if(/宫中|宫人|六宫|后宫|内廷|宫务|宫门|各宫|宫宴|皇后|太后|妃嫔|陛下|[殿宫]内|六局|晋位/.test(line))return '宫廷'
   if(/朝廷|朝局|朝堂|奏疏|诏令|新政|赋税|盐税|户籍|科场|科举|官府|户部|吏部|御史|议政|河工/.test(line))return '朝政'
   if(/市集|集市|花市|坊|街|巷|戏|食|时兴|茶|书铺|听书|货郎|妆|糕|摊|灯谜|铺|夜市|曲艺/.test(line))return '市井'
   if(/北境|望潮|风原|澜国|雁渡|青崖|澧南|漕运|商路|互市|漕船|港口|使团/.test(line))return '四方'
 }
 return '市井'
}
export interface Issue {
  through:number
  date?:string
  // 结算只封存当期公开素材和排名。reports 始终只保存模型成稿。
  notes:NewsItem[]
  reports:NewsItem[]
  standings?:Standings
}

const topics=['青崖河工','风原互市','望潮港商路','月浦盐税','西陵田契','镜京钱庄','雁渡漕运','澜国议庭','织州织坊','镜京科场','宫人归期','北境安置','史馆修史','京畿户籍','云津书坊']
const publicEvents=new Set(['上巳·曲水宴','新秀入宫','宫里的失窃','宠妃有喜','陛下染恙'])
// 只汇总与公共权力、财政或民生有关的动向。普通日常仍可在当周行动里追访。
const important=new Set(['rice','quiet','ink','accounts'])
export function publicLead(id:string){return important.has(id)}

function issueFrame(s:GameState,through:number):Issue {
  return {through,date:dateLabel(s.world),reports:[],standings:compileStandings(s),
    notes:[{source:'时令',text:s.world.season+' · '+s.world.weather}]}
}

export function firstLook(s:GameState):Issue{
 if(s.story.special)return s.story.special
 const issue=issueFrame(s,0)
 const current=s.story.current
 if(s.world.elapsed>=14&&current&&publicLead(current.id))issue.notes.push({source:'公开动向',text:current.text})
 return issue
}

export function publishIssue(s:GameState){
 const through=s.world.elapsed/7,book=s.story
 if(!Number.isInteger(through)||through<2||through%2||through>BAL.arcWeeks||(book.issues?.at(-1)?.through??0)>=through)return
 const i=book.issues?.length??0
 const region=new Rng(s.meta.seed+':dispatch').shuffle(topics)[Math.floor(i/9)*3+i%3]
 const part=Math.floor(i/3)%3
 const issue=issueFrame(s,through)
 const add=(source:string,text:string)=>issue.notes.push({source,text})
 add(part?'选题 · 后续':'选题',region+' · '+['缘起','进展','回响'][part])
 const logs=s.log.filter(l=>l.day>=s.world.elapsed-14&&l.day<s.world.elapsed&&l.source!=='whisper')
 const events=logs.filter(l=>l.source==='event')
 const notices=events.filter(l=>publicEvents.has(l.label)).map(l=>l.label)
 const changes=logs.flatMap(l=>l.changes)
 const rank=changes.filter(c=>c.path==='player.rank')
 const birth=changes.find(c=>c.path==='player.children')
 if(rank.length){
  const before=rank[0].before,after=rank.at(-1)!.after
  const level=(name:unknown)=>RANKS.find(r=>r.name===name)?.level??0
  if(before!==after)notices.unshift('司仪署公布'+(level(after)>level(before)?'晋位':'降位')+'消息，你的位分从'+before+'变为'+after+'。')
 }
 if(birth)notices.unshift('宫中添了一位'+birth.label+'，各宫都在关注今后的抚养安排。')
 else if(changes.some(c=>c.path==='flag.pregnancy_announced'&&c.after))notices.unshift('你的身孕已向六宫公开。')
 for(const text of new Set(notices))add('宫中公开事件',text)
 for(const row of s.society?.reports??[])if(row.public&&row.week>=through-1&&row.week<=through&&issue.notes.length<11)add('公开人事',row.text)
 const recent=new Set(book.issues?.slice(-6).flatMap(e=>e.notes.map(r=>r.text)))
 const publicWork=s.chronicle?.history.find(h=>h.week>=through-1&&h.week<=through&&
   ['重绘青崖河图','调和两岸乡约','订立通兑章程','起草轮值新制','编定雅乐谱','办成北境马场'].includes(h.choice))
 if(publicWork)add('公开事务',publicWork.choice)
 for(const event of events)if(event.publicNotice)add('已核实的后续',event.publicNotice)
 const current=book.current
 const leads=[...logs.filter(l=>l.source==='action').map(l=>l.weeklyLead),current&&publicLead(current.id)?current:undefined]
 for(const lead of leads){
   if(issue.notes.length>=14)break
   if(!lead||lead.week<through-1||lead.week>through||typeof lead.text!=='string'||!lead.text||lead.text.length>300||recent.has(lead.text))continue
   add('第'+lead.week+'周见闻',lead.text)
   recent.add(lead.text)
 }
 book.issues=[...(book.issues??[]),issue]
}

function items(value:unknown,limit:number):value is NewsItem[]{
 return Array.isArray(value)&&value.length<=limit&&value.every(r=>r&&typeof r.source==='string'&&r.source.length>0&&r.source.length<=32&&
   typeof r.text==='string'&&r.text.trim().length>0&&r.text.length<=500)
}

export function restoreIssue(item:Issue):Issue|undefined{
 if(!item||!Number.isInteger(item.through)||item.through<0||item.through%2||
    (item.date!==undefined&&(typeof item.date!=='string'||item.date.length>20)))return
 // 旧档原有的报道按原文保留为公开素材，不能冒充已经生成的 AI 稿。
 const legacy=item.notes===undefined
 const notes=legacy?item.reports:item.notes
 if(!items(notes,64)||!notes.length)return
 const reports=!legacy&&items(item.reports,8)&&item.reports.length>=6?item.reports:[]
 return {through:item.through,date:item.date,notes,reports,
   ...(validStandings(item.standings)?{standings:item.standings}:{})}
}

export function validIssues(value:unknown,elapsed:number):Issue[]{
 const issues:Issue[]=[]
 if(Array.isArray(value))for(const item of value){
   const issue=restoreIssue(item)
   if(issue&&issue.through>(issues.at(-1)?.through??0)&&issue.through<=Math.min(elapsed/7,BAL.arcWeeks))issues.push(issue)
 }
 return issues
}

// 只在玩家提及见闻或报道地点时带入。不会自动结识报道中的人物。
export function newsContext(state:GameState,query:string) {
  const issues=state.story.issues??[]
  const wantsRanks=/武力榜|才艺榜|美色榜|榜单|排行榜/.test(query)
  const mentioned=query.match(/第\s*(\d+|[一二三四五六七八九十]+)\s*期/)
  const issue=mentioned?issues.find(entry=>entry.through===Number(mentioned[1])*2||cnNumber(entry.through/2)===mentioned[1])
    :query.includes('入宫特刊')?state.story.special
    :wantsRanks?issues.at(-1)??state.story.special
    :issues.slice().reverse().find(entry=>entry.reports.some(r=>query.includes(r.source.split(' · ')[0])))
      ??(/见闻|周报|天下要闻/.test(query)?issues.at(-1)??state.story.special:undefined)
  if(!issue)return ''
  const label=issue.through?'第'+issue.through/2+'期':'入宫特刊'
  if(wantsRanks&&issue.standings)return '【'+label+'】'+boardContext(state,issue.standings,query)
  const data=issue.reports.length?issue.reports:issue.notes.filter(r=>!r.source.startsWith('选题')&&r.source!=='时令')
  if(!data.length)return ''
  return '【'+label+(issue.reports.length?'公开见闻':'尚未成稿，仅有以下公开事件')+'，只作背景，不代表玩家亲历】'+
    data.map(item=>item.source+'：'+item.text).join('\n')
}
