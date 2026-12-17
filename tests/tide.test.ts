import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createInitialState} from '../src/engine/state'
import {resolveTurn} from '../src/engine/turn'
import {known,person,week} from '../src/engine/chronicle'
import {buildSaveFile,migrateSave} from '../src/lib/saveAdapter'
import {worldPrompt,defaults} from '../src/story/worldbook'
import {ENDING_GROUPS} from '../src/engine/data/endingGallery'
import fates from '../src/engine/data/fates.json'
import cast from '../src/engine/data/cast.json'

function start(){
 return createInitialState({seed:'青崖',surname:'沈',given:'海棠',origin:'manchu',temper:'clever',ambition:'power'})
}
test('命书只提供短引，十五卷与内部结局一一对应',()=>{
 assert.equal(ENDING_GROUPS.length,15)
 assert.equal(fates.length,103)
 const list=ENDING_GROUPS.flatMap(g=>g.items)
 assert.deepEqual(list.map(x=>x.title),fates.map(x=>x.title))
 assert.ok(list.every(x=>x.intro.length<=32&&!('cond' in x)&&!('body' in x)&&!('poem' in x)))
 assert.ok(fates.every(x=>x.people.every(r=>cast[r].r===r)))
 assert.equal(cast.length,52)
 assert.equal(defaults.filter(e=>e.group==='人物').length,52)
 assert.ok(!defaults.some(e=>e.id==='law2'||e.id.startsWith('tide')))
})

test('人物志只按当局相遇开放，走访河村后才可核查河图',()=>{
 const s=start()
 assert.ok(!known(s,42))
 assert.doesNotMatch(worldPrompt(s,'姚阿禾 陆廷衡 门板上的春天',undefined,{}),/河民证人|枢院|姚阿禾|陆廷衡/)
 const affairs=resolveTurn(s,{kind:'action',actionId:'affairs'}).state
 assert.ok(!affairs.pendingEvent?.options.some(o=>o.id==='followups'))
 const village=resolveTurn(affairs,{kind:'event',optionId:'public'}).state
 const next=resolveTurn(village,{kind:'event',optionId:'marks'}).state
 assert.ok(known(next,42))
 assert.ok(!next.pendingEvent && !known(next,26))
 const reply=resolveTurn(next,{kind:'action',actionId:'affairs'}).state
 const options=resolveTurn(reply,{kind:'event',optionId:'followups'}).state
 assert.ok(options.pendingEvent?.options.some(o=>o.id==='open'))
 const done=resolveTurn(options,{kind:'event',optionId:'open'}).state
 assert.ok(known(done,26)&&known(done,28))
 const after=resolveTurn(done,{kind:'action',actionId:'affairs'}).state
 assert.ok(!after.pendingEvent?.options.some(o=>o.id==='followups'))
 const prompt=worldPrompt(next,'姚阿禾',undefined,{})
 assert.match(prompt,/〔姚阿禾 河民〕/)
 assert.match(prompt,/一道水记/)
 assert.doesNotMatch(prompt,/旧约留待|第七款的原文/)
 assert.equal(known(start(),42),false)
 const entry=defaults.find(e=>e.r===42)!
 assert.doesNotMatch(worldPrompt(next,'姚阿禾',undefined,{role42:{...entry,enabled:false}}),/〔姚阿禾 河民〕/)
 assert.match(worldPrompt(next,'荷花',undefined,{mine:{...entry,id:'mine',group:'自订',keys:'荷花',r:undefined,content:'青荷伏笔'}}),/青荷伏笔/)
})
test('通书消耗时段，每周一次，结识旧档人物可恢复',()=>{
 const open=resolveTurn(start(),{kind:'action',actionId:'audience'}).state
 assert.equal(open.world.slot,0)
 assert.equal(open.pendingEvent?.options.length,1)
 const who=open.pendingEvent!.options[0].id
 const s=resolveTurn(open,{kind:'event',optionId:who}).state
 const restored=migrateSave(JSON.parse(JSON.stringify(buildSaveFile(s,[])))).state
 assert.ok(known(restored,Number(who)))
 assert.equal(resolveTurn(restored,{kind:'action',actionId:'audience'}).state.world.slot,1)
})
test('仅过周不会推进固定章节、让皇后离宫或自动结识河民',()=>{
 let s=start()
 for(let steps=0;!s.ending&&steps<250;steps++){
   const ev=s.pendingEvent
   if(ev){
     assert.ok(!ev.id.startsWith('tide:'))
     const pick=ev.options.find(o=>!o.disabledReason)
     assert.ok(pick)
     s=resolveTurn(s,{kind:'event',optionId:pick.id}).state
   }else s=resolveTurn(s,{kind:'endDay'}).state
   if(steps===61)s=migrateSave(JSON.parse(JSON.stringify(buildSaveFile(s,[])))).state
 }
 assert.equal(s.world.elapsed,630)
 assert.equal(week(s),90)
 assert.ok(s.ending&&!s.ending.title.includes('太后'))
 assert.equal(person(s,3)?.present,true)
 assert.ok(!known(s,42))
 assert.ok(!Object.keys(s.player.flags).some(k=>k.startsWith('tide')))
})

test('旧存档未答的章节安全撤销，已答历史保留，普通待办仍可答复',()=>{
 const old=start()
 old.player.flags.tide_open=true
 old.player.flags.tide_mercy=true
 old.chronicle!.history.push({title:'往事',week:1,choice:'呈信',result:'已呈信',people:[]})
 old.pendingEvent={id:'tide:7',title:'旧章节',description:'',day:42,cause:'旧版',options:[]}
 const restored=migrateSave(JSON.parse(JSON.stringify(buildSaveFile(old,[])))).state
 assert.equal(restored.pendingEvent,null)
 assert.ok(restored.player.flags.deed_open)
 assert.ok(restored.player.flags.deed_mercy)
 restored.player.flags.deed_mercy=false
 assert.equal(migrateSave(buildSaveFile(restored,[])).state.player.flags.deed_mercy,false)
 assert.equal(restored.chronicle?.history[0].choice,'呈信')
 assert.ok(!known(restored,42))
 const regular=resolveTurn(restored,{kind:'action',actionId:'study'}).state
 assert.equal(migrateSave(buildSaveFile(regular,[])).state.pendingEvent?.id,'life:study')
})

import {requests} from '../src/engine/data/requests'
import {decisions} from '../src/engine/data/decisions'
import {eligible} from '../src/engine/eligibility'
import {buildWhisperMessages} from '../src/ai/whisper'
import {candidatesFor} from '../src/engine/data/actions'
import {slots} from '../src/engine/chronicle'
import {eventEligible,EVENT_BY_ID} from '../src/engine/data/events'

test('全部当世来客可约见，各有一件私事，信任、私事与出场受本局存档约束',()=>{
 const guests=cast.filter(x=>x.r&&!slots[x.r]&&![12,15,16,20,49,50].includes(x.r))
 assert.equal(Object.keys(requests).length,guests.length)
 const source=start()
 const visited=new Set<number>()
 for(let i=0;i<guests.length;i++){
   source.world.elapsed=i*7
   source.world.slot=0
   const first=resolveTurn(source,{kind:'action',actionId:'audience'}).state
   assert.equal(first.pendingEvent?.options.length,1)
   const r=Number(first.pendingEvent!.options[0].id),id='guest-'+r
   const x=guests.find(x=>x.r===r)!
   assert.ok(x&&!visited.has(r))
   visited.add(r)
   assert.ok(!known(first,r))
   let s=resolveTurn(first,{kind:'event',optionId:String(r)}).state
   Object.assign(source,structuredClone(s))
   assert.ok(!candidatesFor(s,'npc').some(n=>n.id===id))
   assert.ok(candidatesFor(s,'contact').some(n=>n.id===id))
   const msg=buildWhisperMessages(s,person(s,r)!,undefined,'近来可好？',false)[0].content
   assert.ok(msg.includes(x.history)&&msg.includes('私人书信'))
   s=resolveTurn(s,{kind:'action',actionId:'correspond',targetId:id}).state
   assert.ok(s.pendingEvent?.options.some(o=>o.id==='request'&&o.label===requests[r][2]))
   s=resolveTurn(s,{kind:'event',optionId:'request'}).state
   s=migrateSave(JSON.parse(JSON.stringify(buildSaveFile(s,[])))).state
   assert.equal(person(s,r)?.trust,23)
   assert.ok(worldPrompt(s,'',id,{}).includes(requests[r][3]))
   assert.equal(resolveTurn(s,{kind:'action',actionId:'correspond',targetId:id}).state,s)
   assert.equal(s.npcs.filter(n=>n.id===id).length,1)
 }
 source.world.elapsed+=7
 assert.equal(resolveTurn(source,{kind:'action',actionId:'audience'}).state,source)
 for(const r of [12,20]){
   const open=resolveTurn(start(),{kind:'action',actionId:'affairs'}).state
   const page=resolveTurn(open,{kind:'event',optionId:r===12?'home':'court'}).state
   const s=resolveTurn(page,{kind:'event',optionId:r===12?'oldLetter':'portrait'}).state
   assert.ok(known(s,r)&&!person(s,r))
 }
 for(const r of [15,16,49,50])assert.ok(!visited.has(r))
})
test('每个命书条目有独立来件，不在预览中透露抉择或正文',()=>{
 assert.deepEqual(decisions.map(d=>d.num),fates.map(d=>d.num))
 assert.equal(new Set(decisions.map(d=>d.title)).size,103)
 assert.ok(decisions.every(d=>d.answer&&d.result&&d.scene&&d.title!==fates[d.num-1].title))
 assert.ok(fates.every(d=>d.rarity!=='凡'||!d.poem))
})
test('旁支、无嗣和公主均不授太后位，退居的旧后不再训诫',()=>{
 const s=start()
 s.player.children=[{name:'阿玉',gender:'公主',id:'x',fatherId:'emperor',birthday:0}]
 s.npcs.forEach(n=>{n.met=true;n.trust=100})
 person(s,3)!.present=false
 s.world.elapsed=560
 assert.equal(eventEligible(s,EVENT_BY_ID.empress_lecture),false)
 for(const num of [17,18,19,20,21,24,67,82])assert.equal(eligible(s,num),false)
 assert.equal(known(s,15),false)
 assert.equal(known(s,16),true)
})
test('未满足条件不能通过伪造选择直接进入专属来件',()=>{
 const s=resolveTurn(start(),{kind:'endDay'}).state
 assert.equal(resolveTurn(s,{kind:'event',optionId:'68'}).state,s)
 assert.equal(eligible(s,68),false)
 assert.equal(eligible(s,74),false)
 assert.equal(eligible(s,80),false)
})

test('拆阅和放回来书不占时段、不添加履历，玩家可改选或封存',()=>{
 const s=start()
 s.world.elapsed=623
 s.player.silver=2000
 s.journey={routes:{6:{weeks:[1,2,3,4,5,6,7,8,28,29],choices:['a','b']}}}
 const offered=resolveTurn(s,{kind:'endDay'}).state
 const list=offered.pendingEvent!
 assert.equal(list.id,'decision:list')
 const read=resolveTurn(offered,{kind:'event',optionId:list.options[0].id}).state
 assert.equal(read.pendingEvent?.id,'decision:'+list.options[0].id)
 const back=resolveTurn(read,{kind:'event',optionId:'no'}).state
 assert.equal(back.pendingEvent?.id,'decision:list')
 assert.equal(back.meta.turn,offered.meta.turn)
 assert.deepEqual(back.chronicle,offered.chronicle)
 assert.deepEqual(back.log,offered.log)
 assert.equal(back.world.elapsed,630)
 const closed=resolveTurn(back,{kind:'event',optionId:'withdraw'}).state
 assert.ok(closed.ending&&!closed.pendingEvent)
 assert.equal(closed.chronicle?.decision,undefined)
})

test('协理宫务仍要取得皇后信任，搁下核册不造成退位',()=>{
 const s=start()
 s.counters.duty=3
 s.player.flags.authority=true
 const empress=person(s,3)!
 empress.met=true
 empress.trust=34
 const open=()=>resolveTurn(s,{kind:'action',actionId:'affairs'}).state
 assert.ok(!open().pendingEvent?.options.some(o=>o.id==='followups'))
 empress.trust=35
 const options=resolveTurn(open(),{kind:'event',optionId:'followups'}).state
 assert.ok(options.pendingEvent?.options.some(o=>o.id==='seal'))
 const left=resolveTurn(options,{kind:'event',optionId:'rest'}).state
 assert.ok(person(left,3)?.present&&!left.player.flags.empress_seat_open)
 const done=resolveTurn(options,{kind:'event',optionId:'seal'}).state
 assert.ok(!person(done,3)?.present&&done.player.flags.empress_seat_open)
})
