import {test} from 'node:test'
import assert from 'node:assert/strict'
import type {GameState,RankId} from '../src/types'
import {start,Game} from '../tools/run-game'
import {localOpening} from '../src/story/opening'
import {createInitialState} from '../src/engine/state'
import {resolveTurn} from '../src/engine/turn'
import {rankDef,RANKS,updateNpcRank,fullRank,courtMembers,playerAddress,playerTitle,initialResidence} from '../src/engine/data/ranks'
import {person,meet,week} from '../src/engine/chronicle'
import {migrateSave,buildSaveFile,parseSave} from '../src/lib/saveAdapter'
import {prerequisites,checkPromotion,countWaiting,vacancies,lowerRank,advanceConsort} from '../src/engine/promotion'
import {officeChoices} from '../src/engine/office'
import {eligible} from '../src/engine/eligibility'
import {activity} from '../src/engine/life'
import {progressHint,studyBlock,grow,needXp,meritGain,adjustRelation,routeToPower} from '../src/engine/progress'
import {paths,recipients,workNotes} from '../src/engine/data/paths'
import {pathAdvice} from '../src/engine/pathAdvice'
import {pathChoices} from '../src/engine/journey'
import {record,category,qualifies,track} from '../src/engine/journey'
import {groupOf} from '../src/engine/data/endingGallery'
import {stormStories,dangers} from '../src/engine/data/storms'
import {openStorm,weeklyStorm,weeklyHazard,lethalShare} from '../src/engine/storm'
import {inspectRole} from '../src/engine/roleCheck'
import {whisperStatus} from '../src/engine/whisper'
import {useInfo} from '../src/engine/inventory'
import {ACTION_BY_ID,choiceBlockedReason} from '../src/engine/data/actions'
import {initialSilver,ORIGIN_OPTIONS} from '../src/engine/data/creation'
import {LOCATION_BY_ID} from '../src/engine/data/locations'
import {checkEnding} from '../src/engine/endings'

const reload=(s:GameState)=>parseSave(JSON.stringify(buildSaveFile(s,[]))).state
const fastForward=(s:GameState,w:number)=>{s.world.elapsed=(w-1)*7;s.world.slot=0}
const pick=(s:GameState,optionId:string)=>resolveTurn(s,{kind:'event',optionId})
const row=(s:GameState,id:string)=>officeChoices(s).rows.find(r=>r.id===id)
test('白身只从答应起步，所有出身均是正式位分，宫女只作为人物出现',()=>{
 const s=start('入宫')
 assert.equal(s.player.rank,'daying')
 assert.equal(s.player.merit,10)
 assert.equal(playerAddress(s.player),'小主')
 assert.equal(playerTitle(s.player),'林答应')
 assert.equal(initialSilver(120,100),240)
 assert.equal(s.player.silver,240)
 assert.deepEqual(RANKS.map(x=>x.name),['答应','常在','贵人','嫔','妃','贵妃','皇贵妃','皇后'])
 assert.deepEqual(RANKS.map(x=>x.limit??0),[0,0,0,6,4,2,1,1])
 for(const r of RANKS){
   const home=initialResidence(r.id)
   assert.ok(home.location.startsWith(LOCATION_BY_ID[home.locationId].name))
 }
 for(const o of ORIGIN_OPTIONS){
    const b=start(o.name,3,o.id)
    assert.equal(rankDef(b.player.rank).level,[10,20,40].indexOf(o.cost)+1)
    assert.equal(b.npcs.filter(n=>n.met).length,1)
    assert.equal(b.npcs.find(n=>n.met)?.trust,rankDef(b.player.rank).level*6)
 }
 meet(s,17)
 assert.equal(person(s,17)?.title,'掌事宫女')
 s.player.rank='guiren'
 assert.equal('issue' in inspectRole(s,'我是答应过她，今天去看她的。'),false)
 assert.ok('issue' in inspectRole(s,'我是答应，去问安。'))
})
test('高位可以靠三件宫务实绩、立功或君主信任，册立还须退印并主动接印',()=>{
 const s=start('凤印')
 s.player.rank='huangguifei';s.player.merit=360
 person(s,2)!.affection=80
 assert.equal(routeToPower(s),false)
 s.counters.publicFeats=2
 person(s,1)!.trust=65
 assert.ok(routeToPower(s))
 s.counters.publicFeats=0
 Object.assign(person(s,1)!,{affection:90,trust:85})
 assert.ok(routeToPower(s))
 Object.assign(person(s,1)!,{affection:10,trust:0})
 s.counters.palaceFeats=3
 assert.ok(routeToPower(s))
 assert.equal(checkPromotion(s),null)
 assert.match(prerequisites(s).join(' '),/交印/)
 person(s,3)!.present=false
 s.player.flags.empress_seat_open=true
 assert.equal(checkPromotion(s),null)
 const game=new Game(s)
 assert.ok(game.task('court','acceptSeal'))
 assert.equal(game.s.player.rank,'huanghou')
 assert.equal(playerTitle(game.s.player),'皇后')
 assert.equal(game.s.player.children.length,0)
 assert.equal(game.s.player.residence.locationId,'kunninggong')
 assert.ok(game.s.player.flags.authority)
 assert.equal(game.s.ending,null)
 assert.equal(fullRank(game.s,'huanghou'),true)
 assert.ok(game.action('rest'))
})
test('满额后要连续候补四周，协商换位不超编，在位妃嫔不会挤占玩家的缺',()=>{
 const s=start('一席两名')
 s.player.rank='guifei';s.player.merit=310
 person(s,2)!.affection=80;s.counters.palaceFeats=4
 const rival=person(s,4)!
 updateNpcRank(rival,'huangguifei')
 rival.trust=44
 assert.equal(checkPromotion(s),null)
 for(let w=1;w<=4;w++){
  fastForward(s,w);countWaiting(s);countWaiting(s)
  assert.equal(s.counters.waitWeeks,w)
  assert.equal(!!vacancies(s),w===4)
 }
 s.pendingEvent=vacancies(s)
 const wait=pick(s,'wait').state
 assert.equal(wait.player.rank,'guifei');assert.equal(vacancies(wait),null)
 const promoted=pick(reload(s),'exchange').state
 assert.equal(promoted.player.rank,'huangguifei')
 assert.equal(person(promoted,4)?.rank,'guifei')
 assert.equal(person(s,4)?.rank,'huangguifei')
 assert.equal(fullRank(promoted,'huangguifei'),true)
 const n=person(promoted,4)!;n.merit=999
 fastForward(promoted,21)
 assert.equal(advanceConsort(promoted,n),false)
 for(const r of RANKS.filter(r=>r.limit))assert.ok(courtMembers(promoted,r.id).length+Number(promoted.player.rank===r.id)<=r.limit!)
})
test('主位、居所、封号及协理分别审核，降位后可复核或另投',()=>{
 const s=start('兰台')
 s.player.rank='pin';s.player.merit=110
 s.counters.duty=5;s.counters.cases=3
 assert.match(row(s,'host')!.disabledReason!,/迁居/)
 assert.match(row(s,'authorize')!.disabledReason!,/主位/)
 const position=s.world.locationId
 row(s,'relocate')!.act()
 assert.equal(s.world.locationId,position)
 row(s,'host')!.act()
 assert.ok(s.player.flags.palaceHost);assert.equal(s.player.flags.authority,undefined)
 row(s,'authorize')!.act();assert.equal(s.player.flags.authority,true)
 lowerRank(s)
 assert.equal(s.player.rank,'guiren')
 assert.equal(s.player.flags.authority,false)
 assert.equal(s.player.flags.palaceHost,false)
 assert.ok(row(s,'appeal')!.disabledReason)
 fastForward(s,5)
 const other=reload(s)
 assert.equal(row(other,'patron')!.disabledReason,undefined);row(other,'patron')!.act()
 assert.ok(other.player.flags.changedPatron)
 assert.equal(row(s,'appeal')!.disabledReason,undefined);row(s,'appeal')!.act()
 assert.ok(s.player.flags.vindicated)
 assert.equal(s.player.rank,'guiren')
})
test('两门课、实践和常规晋位奖励都按周封顶，物品不能浪费或反复使用',()=>{
 const s=start('研学')
 assert.deepEqual([6,10,14,17,19].map(needXp),[2,4,6,8,10])
 assert.equal(grow(s,'politics','lesson'),2)
 assert.equal(grow(s,'politics','lesson'),0)
 grow(s,'finance','lesson')
 assert.match(studyBlock(s,'martial')!,/两门/)
 for(const k of ['empathy','empathy','intelligence','martial'] as const)grow(s,k,'practice')
 assert.equal(s.counters.xpGain,6)
 assert.equal(s.player.growth.empathy.weeks,1)
 assert.equal(s.player.growth.martial.xp,0)
 assert.equal(meritGain(s,55),8);assert.equal(meritGain(s,4),0);assert.equal(meritGain(s,6,true),6)
 const n=person(s,1)!
 adjustRelation(s,n,'trust',60);adjustRelation(s,n,'trust',60);assert.equal(n.trust,10)
 s.player.stats6.craft=14;s.player.growth.craft.xp=6
 s.player.items=[{id:'sachet',qty:2}]
 assert.match(useInfo(s,'sachet')!.blocked!,/实践/)
 assert.match(progressHint(s.player,'craft'),/3 周/)
 for(let w=2;w<=4;w++){fastForward(s,w);grow(s,'craft','practice')}
 assert.equal(s.player.stats6.craft,15)
 const next=resolveTurn(s,{kind:'useItem',itemId:'sachet'}).state
 assert.equal(next.player.items[0].qty,1)
 assert.equal(resolveTurn(next,{kind:'useItem',itemId:'sachet'}).state,next)
})
test('十五条方向各有三封信，积累按不同周计算，方向和来信不替代实际条件',()=>{
 assert.equal(paths.length,15)
 assert.equal(new Set(paths.flatMap(p=>p.chapters.map(c=>c[0]))).size,45)
 for(const p of paths){
  assert.equal(p.chapters.length,3)
  for(const chapter of p.chapters)assert.equal(new Set(chapter).size,5)
 }
 const s=start('回信')
 for(let i=1;i<=18;i++){
   for(const n of [1,51]){
    const k=groupOf(n)
    record(s,k,i,[1,8,14].includes(i)?'a':undefined)
    record(s,k,i)
    assert.equal(track(s,k).weeks.length,i)
    assert.equal(qualifies(s,n),i>=(category(n)==='巅峰'?18:10))
   }
 }
 s.journey!.direction=0
 assert.equal(eligible(s,1),false)
 assert.equal(eligible(s,51),false)
})
test('旧档迁移不回写原档，保留已获得的资格但重新校验当下家财与继承人',()=>{
 const s=start('旧档')
 delete s.rulesVersion
 s.player.rank='guannvzi' as RankId;s.player.creation!.rank=s.player.rank
 s.player.merit=1;s.player.silver=899
 s.pendingEvent=activity(s,'affairs')
 const file=buildSaveFile(s,[]),copy=structuredClone(file)
 const saved=migrateSave(file)
 assert.deepEqual(file,copy)
 const now=saved.state
 assert.equal(now.player.rank,'daying');assert.equal(now.player.creation?.rank,'daying')
 assert.equal(now.player.merit,10)
 assert.equal(now.pendingEvent?.id,'life:affairs')
 assert.ok(eligible(now,51))
 assert.deepEqual(migrateSave(saved),saved)
 now.player.silver=300
 assert.equal(eligible(now,51),false)
 for(const id of [17,18,19,20,24,67,82]){
   now.journey!.legacy!.push(id)
   now.player.children=[{id:'x',name:'小满',gender:'公主',birthday:0,fatherId:'emperor'}]
   assert.equal(eligible(now,id),false)
   now.player.children=[{id:'x',name:'小满',gender:'皇子',birthday:0,fatherId:'other'}]
   assert.equal(eligible(now,id),false)
 }
 const deposed=structuredClone(file)
 deposed.state.ending={id:'xi-14'} as GameState['ending']
 assert.equal(migrateSave(deposed).state.player.statusTitle,'废后')
})

function begin(story:number,seed='风波',w=34){
 const s=start(seed)
 fastForward(s,w)
 s.player.silver=0
 const d=stormStories[story],r=d.actors.find(x=>x!==d.witness)!
 if(d.kind==='betray'){meet(s,r,'旧识',60,true)}
 if(d.kind==='heir')s.player.children=[{id:'a',name:'阿玉',gender:'公主',birthday:1,fatherId:'emperor'}]
 if(d.kind==='trade')s.counters.shops=2
 s.pendingEvent=openStorm(s,story,r,true)
 return s
}
function nextStage(s:GameState,id:string){
 const after=pick(s,id).state
 assert.equal(after.ending,null)
 assert.equal(after.pendingEvent,null)
 const next=resolveTurn(after,{kind:'endDay'}).state
 assert.match(next.pendingEvent!.id,/^storm:/)
 return next
}
test('三十六个故事均可留证、度险和查明，旧状态及读档后进度稳定',()=>{
 assert.equal(Object.keys(dangers).length,12);assert.equal(stormStories.length,36)
 for(const [i,d] of stormStories.entries()){
   const s=begin(i)
   const prior=structuredClone(s)
   assert.equal(resolveTurn(s,{kind:'endDay'}).state,s)
   const incident=nextStage(s,'guard')
   assert.deepEqual(prior,s)
   const settle=nextStage(reload(incident),'guard')
   assert.ok(settle.pendingEvent!.description.includes(d.proof))
   const done=pick(reload(settle),'verify').state
   assert.equal(done.storms?.history.length,1,d.title)
   assert.equal(done.storms?.history[0].solved,true,d.title)
   assert.equal(done.storms?.history[0].death,undefined)
   assert.equal(done.ending,null)
   assert.equal(weeklyStorm(done),null)
   assert.equal(done.chronicle!.history.length,3)
 }
})
test('第 28 周后两次失误才出现危重，无钱无人也能保命，判定不可由模型替代',()=>{
 assert.deepEqual([1,13,28,61,79,85].map(weeklyHazard),[.04,.13,.26,.16,.08,0])
 assert.equal(lethalShare(27),0);assert.equal(lethalShare(85),0)
 for(let i=0;i<6;i++){
   const mild=nextStage(nextStage(begin(i,'护身',24),'risk'),'risk')
   assert.equal(mild.storms?.active?.stage,2)
   const once=nextStage(nextStage(begin(i),'guard'),'risk')
   assert.equal(once.storms?.active?.stage,2)
   const bad=nextStage(nextStage(begin(i),'risk'),'risk')
   assert.equal(bad.storms?.active?.stage,3)
   bad.player.silver=0
   assert.equal(bad.pendingEvent?.options.find(o=>o.id==='save')?.disabledReason,undefined)
   const outcome=pick(bad,'save')
   assert.equal(outcome.state.ending,null);assert.equal(outcome.state.world.slot,2)
   assert.equal(outcome.state.player.silver,0)
   assert.ok(outcome.log.changes.some(c=>c.path==='player.merit'))
   assert.equal(pick(outcome.state,'save').state,outcome.state)
   const risk=resolveTurn(bad,{kind:'event',optionId:'risk'},{tier:'great',reason:'越权'})
   assert.equal(risk.log.rolls?.length,1)
   assert.deepEqual(risk.log.rolls,pick(reload(bad),'risk').log.rolls)
   assert.equal(risk.log.rolls?.[0].mode,undefined)
 }
})
test('家业败落可另立门户，失势后可再起，亲信倒戈会留下不能抹去的后果',()=>{
 const collapse=(kind:string)=>pick(nextStage(nextStage(begin(stormStories.findIndex(d=>d.kind===kind)),'guard'),'guard'),'risk')
 const c=collapse('clan').state
 assert.equal(c.player.flags.clanLost,true)
 c.journey={legacy:[80],routes:{}}
 const g=new Game(c)
 assert.ok(g.task('home','branch'));assert.ok(g.s.player.flags.branchStarted)
 assert.equal(eligible(g.s,80),false)
 const b=collapse('betray').state
 const r=b.counters.betrayer,n=person(b,r)!
 assert.ok(b.player.flags['severed_'+n.id])
 assert.equal(eligible(b,61),true)
 assert.match(whisperStatus(b,n.id).reason!,/断绝/)
 assert.match(choiceBlockedReason(b,ACTION_BY_ID.correspond,n.id)!,/断绝/)
 b.chronicle!.decision=61
 const ending=checkEnding(b)!
 assert.ok(ending.text.includes(n.name))
 assert.doesNotMatch(ending.text,/亲自来见|亲自上门/)
})

test('十五条路线的回信都交给正确的人，未相遇不泄露姓名，断交后不能把信转给别人',()=>{
 const s=start('回音')
 for(const [k,p] of paths.entries()){
   assert.equal(recipients[k].length,p.chapters.length)
   assert.equal(workNotes[k].length,3)
   assert.ok(pathAdvice(s,k))
   for(const chapter of recipients[k])for(const r of chapter)assert.ok(p.people.includes(r))
 }
 const choice=(s:GameState,id:string)=>pathChoices(s,4).rows.find(r=>r.id===id)!
 assert.deepEqual(choice(s,'a').people,[31])
 assert.deepEqual(choice(s,'b').people,[11])
 assert.doesNotMatch(choice(s,'a').hint,/程玉书/)
 const g=new Game(s)
 assert.ok(g.project(4))
 assert.equal(g.s.chronicle?.history.at(-1)?.people[0],31)
 assert.equal(person(g.s,31)?.met,true)
 assert.equal(person(g.s,11)?.met,false)
 assert.match(pathChoices(g.s,4).description,/借据/)
 assert.match(pathAdvice(g.s,4),/河村/)
 assert.ok(g.task('public','marks'))
 assert.match(pathAdvice(g.s,4),/后续事件/)
 const cut=start('断绝')
 meet(cut,31)
 cut.player.flags['severed_guest-31']=true
 assert.ok(choice(cut,'a').disabledReason)
 assert.equal(choice(cut,'b').disabledReason,undefined)
 assert.equal(new Game(cut).can('path_4','a'),false)
})
test('宫务指引根据玩家实际任命变化，家事与朝议不能只靠反复刷数值越过剧情',()=>{
 const s=start('案头')
 assert.match(pathAdvice(s,1),/份例/)
 s.counters.duty=3
 assert.match(pathAdvice(s,1),/疑案/)
 s.counters.cases=2
 assert.match(pathAdvice(s,1),/晋为嫔/)
 s.player.rank='pin'
 assert.match(pathAdvice(s,1),/迁居/)
 row(s,'relocate')!.act()
 assert.match(pathAdvice(s,1),/主位/)
 row(s,'host')!.act()
 assert.match(pathAdvice(s,1),/协理/)
 row(s,'authorize')!.act()
 assert.match(pathAdvice(s,1),/会签/)
 const f=s.player.flags
 for(const r of [25,26,29,31])meet(s,r,'故交',100,true)
 Object.assign(s.player.stats6,{empathy:19,intelligence:19,politics:19,finance:19})
 Object.assign(s.counters,{familyFeats:9,reputation:100,shops:3,familyCases:40})
 for(const k of [4,9])for(let i=1;i<=20;i++)record(s,k,i,i%6===0?'a':undefined)
 assert.equal(eligible(s,40),false)
 Object.assign(f,{request_31:true,deed_land:true})
 assert.equal(eligible(s,40),false)
 s.counters.pupils=1
 assert.ok(eligible(s,40))
 f.deed_term=true
 assert.equal(eligible(s,68),false)
 Object.assign(f,{request_25:true,request_26:true,request_24:true,request_29:true})
 assert.ok(eligible(s,68))
 assert.equal(eligible(s,69),false)
 f.deed_term=false;f.deed_votes=true
 assert.ok(eligible(s,69))
 assert.equal(eligible(s,68),false)
})
test('两次失误后可提前看病，成则脱险，败则保留下一周免费救治，危重期仍由本地判定',()=>{
 const results=new Set<boolean>()
 for(let i=0;i<40&&results.size<2;i++){
   const warned=pick(nextStage(begin(i%6,'提前就医'+i),'risk'),'risk').state
   assert.equal(warned.storms?.active?.stage,3)
   warned.player.silver=20
   const before=structuredClone(warned)
   const opt={kind:'action',actionId:'medicine'} as const
   const seen=resolveTurn(reload(warned),opt,{tier:'great',reason:'外部判定'})
   assert.deepEqual(seen.log.rolls,resolveTurn(warned,opt).log.rolls)
   assert.equal(seen.log.rolls?.[0].mode,undefined)
   assert.deepEqual(before,warned)
   const treated=seen.state,ok=!!treated.player.flags.savedLife
   assert.equal(treated.player.silver,0)
   results.add(ok)
   const later=resolveTurn(reload(treated),{kind:'endDay'}).state
   if(ok){
     assert.equal(treated.storms?.active,undefined)
     assert.equal(treated.storms?.history.length,1)
     assert.ok(treated.storms?.history[0].critical)
     assert.ok(!later.pendingEvent?.id.startsWith('storm:'))
   }else{
     assert.equal(later.storms?.active?.stage,3)
     assert.equal(pick(later,'save').state.player.flags.savedLife,true)
   }
 }
 assert.equal(results.size,2)
})
test('晋封与行动回执是同一份，账簿保留逐笔收支，未相遇者没有关系变化提示',()=>{
 const s=start('赏银')
 s.player.merit=30
 const r=resolveTurn(s,{kind:'action',actionId:'rest'})
 const stored=r.state.log.find(x=>x.id===r.log.id)!
 assert.deepEqual(stored.changes,r.log.changes)
 assert.ok(stored.changes.some(x=>x.path==='player.silver'&&Number(x.after)-Number(x.before)===50))
 assert.ok(stored.changes.some(x=>x.path==='player.rank'&&x.after==='常在'))
 assert.equal(s.player.rank,'daying')
 assert.ok(r.log.changes.filter(x=>x.path.startsWith('npc.')).every(x=>r.state.npcs.find(n=>n.id===x.path.split('.')[1])?.met))
})
test('经历回顾保留早年的背叛，后来离宫的人不会在页尾重新来访',()=>{
 const b=begin(stormStories.findIndex(d=>d.kind==='betray'))
 const s=pick(nextStage(nextStage(b,'guard'),'guard'),'risk').state
 const old=s.storms!.history[0].result
 for(let i=0;i<90;i++)s.chronicle!.history.push({title:'日常办差',week:41+i%30,choice:'记录'+i,result:'轮值',people:[]})
 meet(s,24,'旧识')
 person(s,24)!.present=false
 s.chronicle!.decision=49
 const end=checkEnding(s)!
 assert.ok(end.memories?.some(x=>x.includes(old)))
 assert.equal(end.memories?.length,18)
 assert.ok(!end.people?.some(x=>x.name===person(s,24)?.name))
})


test('旧版少府监和旧案出身也按正式初封写开场，身份核验允许提及宫女本人',()=>{
 for(const origin of ['bondservant','sinner'] as const){
   const s=createInitialState({surname:'沈',given:'方宁',origin,temper:'clever',ambition:'favor',seed:'旧日来信'})
   assert.equal(s.player.rank,'daying')
   assert.match(localOpening(s),/沈答应/)
   assert.doesNotMatch(localOpening(s),/宫中为婢|役籍|宫女出身|内廷当值|初封采女/)
   for(const line of ['我是宫女，去当值','我现在是一名宫女','身为宫女，我给皇后请安','以宫女的身份去问安']){
     assert.ok('issue' in inspectRole(s,line),line)
   }
   assert.ok(!('issue' in inspectRole(s,'我向宫女问了声好。')))
 }
})

