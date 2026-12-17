import {test} from 'node:test'
import assert from 'node:assert/strict'
import type {GameState} from '../src/types'
import {createInitialState} from '../src/engine/state'
import {ACTION_BY_ID,actionBlockedReason,candidatesFor,previewPlan} from '../src/engine/data/actions'
import {resolveTurn} from '../src/engine/turn'
import {buildSaveFile,parseSave} from '../src/lib/saveAdapter'
import {opportunities} from '../src/ai/actionIdeas'
import {categoryOf,firstLook} from '../src/story/bulletin'
import {readReports} from '../src/ai/bulletin'

function setup(seed='簪花'){
 const state=createInitialState({surname:'沈',given:'云书',origin:'manchu',temper:'clever',ambition:'favor',seed})
 state.player.silver=100
 state.player.suspicion=10
 state.npcs.find(n=>n.id==='shen_mobai')!.met=true
 return state
}
const act=(s:GameState,actionId:string,targetId?:string)=>resolveTurn(s,{kind:'action',actionId,targetId})
const reload=(s:GameState)=>parseSave(JSON.stringify(buildSaveFile(s,[]))).state

test('六种新行动计入原有时段，存档保留每周次数，重复或深夜尝试不结算',()=>{
 for(const id of ['embroider','tea','flower','clarify','precedents','transcribe']){
   const s=setup(),target=id==='flower'?'shen_mobai':undefined
   const def=ACTION_BY_ID[id]
   assert.ok(opportunities(s).some(o=>o.id===id))
   const after=act(s,id,target).state
   assert.equal(after.world.slot,1,id)
   assert.equal(after.meta.turn,1,id)
   const loaded=reload(after)
   assert.equal(actionBlockedReason(loaded,def),'本周已做过')
   assert.equal(act(loaded,id,target).state,loaded)
   assert.ok(!opportunities(loaded).some(o=>o.id===id))
   loaded.world.elapsed+=7
   assert.equal(actionBlockedReason(loaded,def),null)
   loaded.world.slot=4
   assert.equal(act(loaded,id,target).state,loaded)
 }
})

test('绣香囊需材料银，绣好后可直接送人。誊书可从零银起步',()=>{
 const s=setup()
 s.player.items=[]
 s.player.silver=0
 assert.equal(act(s,'embroider').state,s)
 const paid=act(s,'transcribe').state
 assert.equal(paid.player.silver,12)
 const made=act(paid,'embroider').state
 assert.equal(made.player.silver,4)
 assert.deepEqual(made.player.items,[{id:'sachet',qty:1}])
 const sent=resolveTurn(made,{kind:'action',actionId:'gift',itemId:'sachet',targetId:'dowager'})
 assert.equal(sent.state.player.items.length,0)
 assert.equal(sent.state.world.slot,3)
})

test('茶点只增加陛下好感，不算亲自面圣。禁足、银两不足、陛下不在时不可送茶',()=>{
 const s=setup()
 const emperor=s.npcs.find(n=>n.id==='emperor')!
 emperor.met=false
 const next=act(s,'tea').state
 const ruler=next.npcs.find(n=>n.id==='emperor')!
 assert.equal(next.player.silver,94)
 assert.equal(ruler.affection,emperor.affection+2)
 assert.equal(ruler.met,false)
 assert.equal(next.counters.royalWeek,undefined)
 s.player.silver=5
 assert.equal(act(s,'tea').state,s)
 s.player.silver=100
 emperor.present=false
 assert.equal(act(s,'tea').state,s)
 emperor.present=true
 s.player.statuses.push({id:'grounded',until:7})
 assert.equal(act(s,'tea').state,s)
 assert.equal(act(s,'flower','shen_mobai').state,s)
})

test('寄花选择相识且在场的人，成功率与实掷一致，不能冒充面圣',()=>{
 const results=new Set<boolean>()
 for(let i=0;i<60;i++){
   const s=setup('折花'+i)
   const person=s.npcs.find(n=>n.id==='shen_mobai')!
   const def=ACTION_BY_ID.flower
   assert.equal(previewPlan(s,def),null)
   assert.ok(candidatesFor(s,'suitor').includes(person))
   assert.equal(act(s,'flower','brother').state,s)
   assert.equal(act(s,'flower').state,s)
   const out=act(s,'flower',person.id)
   const check=out.log.rolls![0]
   assert.equal(check.chance,previewPlan(s,def,person)!.chance)
   const ok=['great','success'].includes(check.tier)
   results.add(ok)
   const after=out.state.npcs.find(n=>n.id===person.id)!
   assert.equal(after.affection-person.affection,ok?(check.tier==='great'?6:4):0)
   assert.equal(after.trust,Math.min(100,person.trust+(ok?2:0)))
   assert.equal(out.state.counters.royalWeek,undefined)
   person.met=false
   assert.equal(act(s,'flower',person.id).state,s)
 }
 assert.equal(results.size,2)
})

test('澄清流言要求有实际风险，消除状态并将嫌疑限制在零以上',()=>{
 const s=setup()
 assert.equal(act(s,'clarify').state.player.suspicion,5)
 s.player.suspicion=2
 assert.equal(act(s,'clarify').state,s)
 s.player.statuses.push({id:'rumor',until:7})
 const next=act(s,'clarify').state
 assert.equal(next.player.suspicion,0)
 assert.ok(!next.player.statuses.some(t=>t.id==='rumor'))
})

test('旧例加成仅限本周四种权谋判定，读档保留，到末时段不能白花行动',()=>{
 const s=setup()
 const next=reload(act(s,'precedents').state)
 const points=(s:GameState,id:string)=>previewPlan(s,ACTION_BY_ID[id])!.adjustment
 for(const id of ['perform','family','investigate','petition']){
   assert.equal(points(next,id),Math.min(5,points(s,id)+2))
 }
 assert.equal(points(next,'plead'),points(s,'plead'))
 const roll=act(next,'family').log.rolls![0]
 assert.equal(roll.adjustment,points(next,'family'))
 assert.match(roll.source,/旧例/)
 next.world.elapsed+=7
 assert.equal(points(next,'family'),points(s,'family'))
 next.world.slot=3
 assert.equal(act(next,'precedents').state,next)
})

test('报道优先采用模型分类，旧格式和无效标签按原文归类，内容和次序均不变',()=>{
 const reports=['宫宴有新乐','镜京科场','书坊夜话','北境互市','宫中灯会','游人踏青'].map((source,i)=>({
   source,text:'花市摊主捎回街头巷尾的第'+i+'则消息。',category:['宫廷','朝政','市井',undefined,'其他','四方'][i]
 }))
 const s=setup()
 s.story.special={...firstLook(s),reports:readReports(JSON.stringify({reports}))}
 const loaded=reload(s).story.special!.reports
 assert.deepEqual(loaded.map(categoryOf),['宫廷','朝政','市井','四方','宫廷','四方'])
 assert.deepEqual(loaded.map(r=>[r.source,r.text]),reports.map(r=>[r.source,r.text]))
 assert.equal(loaded[4].category,undefined)
})
