import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createInitialState, openingMessage, type NewGameInput} from '../src/engine/state'
import type {GameState} from '../src/types'
import {crises} from '../src/engine/data/crises'
import {crisisEvent, motives, weeklyIntrigue} from '../src/engine/intrigue'
import {makePendingEvent, eventFor} from '../src/engine/data/events'
import {person,meet,known} from '../src/engine/chronicle'
import {resolveTurn} from '../src/engine/turn'
import {applyOps, res} from '../src/engine/ops'
import {buildSaveFile,parseSave,readSave} from '../src/lib/saveAdapter'
import {firstLook,newsContext,publishIssue} from '../src/story/bulletin'
import {openingProfile,openingParagraphs} from '../src/story/opening'
import {KEYS} from '../src/lib/storage'

const storage = new Map([[KEYS.settings, JSON.stringify({minChars:220,maxChars:520,maxTokens:1400,temperature:.42})]])
Object.defineProperty(globalThis,'localStorage',{value:{
  getItem:(k:string)=>storage.get(k),setItem:(k:string,v:string)=>storage.set(k,v)
},configurable:true})
const {useGameStore}=await import('../src/stores/game')
const {useSettingsStore}=await import('../src/stores/settings')
const {useHealth}=await import('../src/stores/health')
const {openingMessages,buildNarrateMessages}=await import('../src/ai/narrate')
const store=useSettingsStore.getState,game=useGameStore.getState
const profile:NewGameInput={surname:'宋',given:'迟',origin:'mongol',ambition:'power',temper:'clever',seed:'双周测试',
 creation:{difficultyId:'destined',difficultyName:'凤命天成',originId:'martial40',originName:'将门虎女',legacyOrigin:'mongol',
   talentId:'martial40',talentName:'龙筋虎骨',skillId:'needle20',skillName:'针线娴熟',rank:'guiren',
   stats6:{martial:13,craft:7,finance:6,empathy:6,intelligence:5,politics:5},
   costs:{origin:40,talent:40,skill:20},silver:800,unspent:0}}
const make=()=>createInitialState(profile)
const reload=(s:GameState)=>parseSave(JSON.stringify(buildSaveFile(s,[]))).state

test('入宫年龄按家谱校验，手填优先，旧档缺失时才补齐',()=>{
 const foreign={...profile,creation:{...profile.creation!,originId:'foreign40'}}
 assert.equal(make().player.age,17)
 assert.equal(createInitialState(foreign).player.age,29)
 for(const age of [17,21,29,33])assert.equal(reload(createInitialState({...foreign,age})).player.age,age)
 for(const age of [0,16,18.5,34,NaN])assert.equal(createInitialState({...foreign,age}).player.age,29)
 const s=createInitialState(foreign)
 Reflect.deleteProperty(s.player,'age')
 assert.equal(reload(s).player.age,29)
 s.player.age=36
 assert.equal(reload(s).player.age,36)
})

test('开场按实际姓名、位分、年龄和志向入宫，资料与技能程度分栏传给模型',()=>{
 const endings=new Set<string>()
 for(const ambition of ['favor','power','love','freedom','survive'] as const){
   const s=createInitialState({...profile,age:23,ambition})
   const info=openingProfile(s)
   const [system,user]=openingMessages(s,store().settings)
   assert.match(system.content,/家庭|阶层/)
   assert.match(system.content,/天赋.*机会.*代价/)
   assert.match(system.content,/怎么学/)
   assert.match(system.content,/志向.*自由安排/)
   assert.match(system.content,/为什么进宫.*如何被选上.*未定前路/)
   assert.ok(!('入宫缘由与获选参考' in info || '开局场景' in info))
   assert.doesNotMatch(user.content,/茶盘|扶起|摔倒/)
   assert.deepEqual(JSON.parse(user.content.split('\n')[0].slice('【入宫资料】'.length)),info)
   const paras=openingParagraphs(s)
   assert.match(paras.at(-1)!,/宋迟，二十三岁，.贵人/)
   assert.ok(paras.at(-1)!.includes(s.world.location))
   endings.add(paras.at(-1)!)
 }
 assert.equal(endings.size,5)
 const bride=createInitialState({...profile,creation:{...profile.creation!,originId:'foreign40',originName:'和亲公主'}})
 assert.match(openingParagraphs(bride).slice(3).join(''),/婚盟.*婚书.*丹凤门.*六宫/)
 assert.doesNotMatch(openingParagraphs(bride).slice(3).join(''),/采选|复选|殿选/)
})

test('见闻只取本期公开资料和往期已发表内容，存档保留模型报道',async()=>{
 const {readReports,newsBrief}=await import('../src/ai/bulletin')
 const {moduleApi}=await import('../src/stores/settings')
 assert.equal(moduleApi(store().settings,'news')?.model,store().settings.model)
 const reports=Array.from({length:6},(_,i)=>({source:'镜京小报'+i,text:'镜京新开的书铺今天卖出了第'+(i+1)+'册书。'}))
 for(const rows of [[],reports.slice(1),[...reports,reports[0]]])
   assert.throws(()=>readReports(JSON.stringify({reports:rows})))
 const s=make()
 s.story.special={...firstLook(s),reports:readReports(JSON.stringify({reports}))}
 s.world.elapsed=14
 publishIssue(s)
 s.world.elapsed=28
 publishIssue(s)
 s.story.issues![1].notes.push({source:'机缘',text:'下期才发生的新闻'})
 const after=reload(s)
 const first=after.story.issues![0]
 assert.equal(first.reports.length,0)
 assert.deepEqual(after.story.special?.reports,reports)
 assert.match(newsContext(after,'入宫特刊'),/镜京新开的书铺/)
 const brief=JSON.stringify(newsBrief(after,first))
 assert.match(brief,/第1至2周.*书铺/)
 assert.doesNotMatch(brief,/下期才发生|宋迟|apiKey|私语/)
})

test('升级旧默认值且保存个人参数，两种模式的开篇均独立于正文篇幅',()=>{
 const settings=store().settings
 assert.deepEqual([settings.minChars,settings.maxChars,settings.maxTokens,settings.temperature],[600,1000,32000,.42])
 assert.equal(settings.stream,false)
 assert.equal(settings.font,'serif')
 const s=make()
 for(const storyMode of ['novel','game'] as const){
   for(const [minChars,maxChars] of [[800,2000],[220,520],[135,376]]){
     const opts={...settings,storyMode,minChars,maxChars}
     const messages=buildNarrateMessages({state:s,chat:[],playerLine:'听雨',facts:{headline:'听雨',lines:['雨落。'],tone:'neutral'}},opts)
     for(const m of messages)assert.ok(m.content.includes(minChars+'-'+maxChars))
     for(const m of openingMessages(s,opts)){
       assert.ok(m.content.includes('150-250'))
       assert.ok(!m.content.includes(minChars+'-'+maxChars))
     }
   }
 }
 store().update({minChars:220,maxChars:520})
 assert.equal(JSON.parse(storage.get(KEYS.settings)!).lengthVersion,2)
 assert.equal(store().settings.maxChars,520)
 store().reset()
 assert.equal(store().settings.maxChars,1000)
 assert.equal(store().settings.stream,false)
})

test('出身和天赋同名 ID 分栏读取，实际居所及不同技能在本地和在线均生效',()=>{
 const s=make(), m=openingProfile(s)
 assert.match(m.出身[1]!,/名将/)
 assert.match(m.天赋[1]!,/筋骨/)
 const first=openingMessage(s).content
 assert.ok(first.includes(s.world.location))
 assert.match(first,/收针/)
 s.player.creation!.skillId='book20'
 s.player.creation!.skillName='知书识算'
 assert.match(openingMessage(s).content,/清单/)
 assert.match(openingMessages(s,store().settings)[1].content,/知书识算/)
})

test('在线开场只写一次，无行动和数值变化，读档不会再次计费',async t=>{
 store().update({baseUrl:'http://localhost:8123',model:'fake',stream:false})
 const scenes=['将军府的马蹄声传遍了长街。'.repeat(15),'搬家的脚夫刚要歇一歇，你却稳稳托住了箱子。'.repeat(9),'那身夹袄最后一针恰好落在叶脉里。'.repeat(11),'父亲盼有人替军中说话，送你应选。太后听你说起边关旧事，便留下了你的名牌。丹凤门下，名册上写着宋迟，十七岁，贵人。'+'细雨打湿了帘角。'.repeat(19)+'你被引到'+make().world.location+'。你想，何时才能执掌六宫？']
 let calls=0
 t.mock.method(globalThis,'fetch',async (_url,init)=>{
   calls++
   const body=JSON.parse(init.body)
   assert.equal(body.max_tokens,32000)
   assert.match(body.messages[1].content,/将门虎女.*龙筋虎骨.*针线娴熟/)
   return Response.json({choices:[{message:{content:scenes.map((v,i)=>['【出身】','【天赋】','【技能】','【入宫】'][i]+v).join('\n\n')}}]})
 })
 await game().startNew(profile)
 assert.deepEqual(game().chat[0].content.split('\n\n'),scenes)
 assert.match(useHealth.getState().runs.main!.detail,/入宫开场 · \d+ 字/)
 assert.doesNotMatch(useHealth.getState().runs.main!.detail,/未达到最低/)
 assert.doesNotMatch(game().chat[0].content,/【/)
 game().continueGame()
 assert.equal(calls,1)
 assert.equal(game().chat.length,1)
 assert.equal(game().chat[0].variant,'opening')
 assert.deepEqual(game().state!.player,make().player)
 assert.equal(game().state!.meta.turn,0)
 assert.equal(game().state!.story.sequence,0)
 assert.equal(game().state!.world.slot,0)
 store().reset()
})

test('入宫只写宫景或将和亲写成选秀时，使用对应出身的入宫经过',async t=>{
 store().reset()
 store().update({baseUrl:'http://localhost:8123',model:'fake',stream:false,expandShort:false})
 const princess={...profile,creation:{...profile.creation!,originId:'foreign40',originName:'和亲公主'}}
 let text=''
 t.mock.method(globalThis,'fetch',async()=>Response.json({choices:[{message:{content:text}}]}))
 for(const input of [profile,princess]){
   const s=createInitialState(input)
   const paras=openingParagraphs(s)
   const day=paras.at(-1)!.slice(paras.at(-1)!.indexOf('承曜七年'))
   text=[...paras.slice(0,3),(input===princess?'女官主持了殿选。':'')+'园子里杏花初开。'.repeat(12)+day].join('\n\n')
   await game().startNew(input)
   assert.equal(game().chat[0].content,paras.join('\n\n'))
   assert.ok(game().chat[0].retryable)
 }
 store().reset()
})

test('开场失败、停笔、切换新局都能恢复完整开场',async t=>{
 store().update({baseUrl:'http://localhost:8123',model:'fake',stream:false})
 t.mock.method(globalThis,'fetch',async()=>Response.json({choices:[]}))
 await game().startNew(profile)
 assert.equal(useHealth.getState().runs.main?.status,'已回退')
 assert.equal(game().chat[0].content,openingMessage(make()).content)
 t.mock.method(globalThis,'fetch',async(_,init)=>new Promise((_resolve,reject)=>init.signal.addEventListener('abort',()=>reject(init.signal.reason))))
 const pending=game().startNew(profile)
 assert.equal(game().streaming,true)
 assert.ok(readSave()!.chat[0].content.includes('宋迟'))
 game().stopNarration()
 await pending
 assert.equal(game().streaming,false)
 assert.equal(useHealth.getState().runs.main?.status,'已取消')
 const stale=game().startNew(profile)
 store().reset()
 await game().startNew({...profile,given:'晴',seed:'另开一局'})
 await stale
 assert.match(readSave()!.chat[0].content,/宋晴/)
 assert.equal(game().state!.meta.turn,0)
})

test('双周见闻按已完成周数发刊，深夜与普通结束共用结算，存档、聊天和私信隔离',()=>{
 let s=make()
 s=resolveTurn(s,{kind:'endDay'}).state
 assert.equal(s.pendingEvent?.id,'shangsi')
 assert.equal(s.story.issues,undefined)
 s=resolveTurn(s,{kind:'event',optionId:s.pendingEvent!.options.find(o=>!o.disabledReason)!.id}).state
 s.story.current={id:'ink',week:2,text:'宫谱的批注。',actionId:'study',intent:'查阅宫谱',mode:'AI'}
 s.log.push({...s.log[0],source:'whisper',label:'私聊秘密',publicNotice:'不应收录'})
 s.world.slot=4
 s=resolveTurn(s,{kind:'action',actionId:'probe'}).state
 assert.equal(s.story.issues?.length,1)
 assert.equal(s.story.issues![0].through,2)
 const records=JSON.stringify(s.story.issues)
 assert.match(records,/曲水宴.*宫谱的批注/)
 assert.doesNotMatch(records,/不应收录|私聊秘密|寿宴/)
 assert.match(newsContext(s,'我想问问第1期见闻里的事'),/宫谱的批注/)
 assert.equal(newsContext(s,'继续练琴'),'')
 assert.equal(newsContext(s,'第2期周报有什么？'),'')
 publishIssue(s)
 assert.deepEqual(reload(s).story.issues,s.story.issues)
 assert.equal(s.story.issues?.length,1)
 const broken=structuredClone(s)
 broken.story.issues!.push({through:4,notes:[],reports:[]})
 assert.deepEqual(reload(broken).story.issues,s.story.issues)
})

test('旧档不补造过去的内容，续玩后按期汇总两周的公开消息，忽略私信',()=>{
 const s=make()
 s.world.elapsed=77
 s.story.current={id:'ink',week:12,text:'第十二周的见闻',actionId:'study',intent:'查阅',mode:'本地'}
 assert.match(JSON.stringify(firstLook(s)),/第十二周/)
 assert.doesNotMatch(JSON.stringify(firstLook(s)),/新人进宫/)
 const prev=applyOps(s,[],{source:'action',label:'结束本周'})
 prev.log.day=70
 prev.log.weeklyLead={week:11,text:'第十一周的见闻'}
 const after=reload(prev.state)
 after.log.unshift({...after.log[0],source:'whisper',weeklyLead:{week:11,text:'私聊'}})
 after.world.elapsed=84
 publishIssue(after)
 assert.equal(after.story.issues?.length,1)
 assert.equal(after.story.issues![0].through,12)
 const issue=JSON.stringify(after.story.issues)
 assert.match(issue,/第十一周.*第十二周/)
 assert.doesNotMatch(issue,/私聊| · 后续/)
})

test('90 周实跑，45 期连续、地方后续不重样，危机不会连周出现或抢先结局',()=>{
 let s=make(),last=0,count=0
 for(let i=0;i<220&&!s.ending;i++){
   const e=s.pendingEvent
   if(e){
     const crisis=e.id.startsWith('storm:')
     if(crisis&&e.id.endsWith(':0')){
       assert.ok(s.world.elapsed-last>=14)
       last=s.world.elapsed;count++
       assert.deepEqual(reload(s).pendingEvent,e)
     }
     const option=crisis?'guard':e.options.find(o=>!o.disabledReason)!.id
     s=resolveTurn(s,{kind:'event',optionId:option}).state
   }else s=resolveTurn(s,{kind:'endDay'}).state
 }
 assert.ok(count>0&&count<40)
 assert.equal(count,s.storms?.history.length)
 assert.ok(s.ending)
 assert.equal(s.world.elapsed,630)
 const archive=reload(s).story.issues!
 assert.deepEqual(archive.map(x=>x.through),Array.from({length:45},(_,i)=>i*2+2))
 assert.ok(archive.every(e=>e.reports.length===0))
 assert.equal(new Set(archive.flatMap(e=>e.notes.filter(x=>x.source.includes(' · 后续')).map(x=>x.text))).size,30)
})

test('关系、地位、恩怨、公开身孕以及结盟影响具体人选和动机',()=>{
 const s=make()
 const prior=motives(s,4).pressure
 const n=person(s,4)!
 n.affection=-60
 assert.ok(motives(s,4).pressure>prior)
 n.affection=40;n.trust=70
 assert.equal(motives(s,4).pressure,0)
 n.trust=10
 const calm=motives(s,4).pressure
 s.player.flags.betray_4=true
 assert.ok(motives(s,4).pressure>calm)
 s.player.rank='daying'
 assert.ok(!motives(s,25).options.includes('petition'))
 s.player.rank='fei'
 assert.ok(motives(s,25).options.includes('petition'))
 s.player.pregnancy={sinceDay:0,fatherId:'emperor'}
 assert.ok(!motives(s,23).options.includes('care'))
 s.player.flags.pregnancy_announced=true
 assert.ok(motives(s,23).options.includes('care'))
 person(s,4)!.present=false
 assert.equal(crisisEvent(s,'intrigue:4:seat'),undefined)
 assert.equal(crisisEvent(s,'intrigue:48:seat'),undefined)
 assert.equal(known(s,18),false)
 assert.ok(crisisEvent(s,'intrigue:18:roster'))
 assert.equal(known(s,18),false)
})

test('每周只判定一次，节日和冷却期保留，未见面者不会被幕后推演解锁',()=>{
 const s=make()
 s.world.elapsed=21
 const before=s.npcs.map(n=>n.met)
 assert.equal(weeklyIntrigue(s,true),null)
 const minds=structuredClone(s.intrigue)
 assert.equal(weeklyIntrigue(s),null)
 assert.deepEqual(s.intrigue,minds)
 assert.deepEqual(s.npcs.map(n=>n.met),before)
 assert.equal(s.player.suspicion,0)
 assert.ok(!s.intrigue?.minds[48]?.pressure)
})

test('全部危机可处理，选项能在无钱、无关系时使用，读档不改骰，支付只结算一次',()=>{
 for(const [key,c] of Object.entries(crises)){
   const s=make()
   s.world.elapsed=56
   const id='intrigue:'+c.actors[0]+':'+key
   s.player.silver=0
   s.pendingEvent=makePendingEvent(s,eventFor(s,id)!,'突发危机')
   const pick=(s:GameState,optionId:string)=>resolveTurn(s,{kind:'event',optionId})
   assert.strictEqual(pick(s,'pay').state,s)
   assert.strictEqual(pick(s,'witness').state,s)
   assert.strictEqual(resolveTurn(s,{kind:'endDay'}).state,s)
   const proof=pick(s,'proof')
   assert.equal(proof.log.rolls?.length,1)
   assert.deepEqual(proof.log.rolls,pick(reload(s),'proof').log.rolls)
   assert.equal(proof.state.pendingEvent,null)
   assert.equal(pick(s,'yield').state.player.suspicion,2)
   const talk=pick(s,'talk')
   assert.equal(talk.state.pendingEvent,null)
   assert.ok(known(talk.state,c.actors[0]))
   assert.ok(talk.log.changes.some(change=>change.path.endsWith('.affection')))
   assert.equal(known(proof.state,c.actors[0]),false)
   s.player.silver=35
   meet(s,1,'',45,true)
   person(s,1)!.affection=60
   s.pendingEvent=makePendingEvent(s,eventFor(s,id)!,'突发危机')
   assert.equal(person(pick(s,'witness').state,1)?.trust,40)
   const paid=pick(s,'pay').state
   assert.equal(paid.player.silver,0)
   assert.strictEqual(pick(paid,'pay').state,paid)
 }
})

test('开场自然分段，兼容旧标记，保留获选与抵达之间的时间跨度',async()=>{
 const {parseOpening}=await import('../src/ai/opening')
 const s=make(),home=s.world.location, parts=openingParagraphs(s)
 const full=parts.join('\n\n')
 assert.equal(parseOpening(parts.join('\n'),home),full)
 const marks=['【出身】','【天赋】','【技能】','【入宫】','']
 const text=parts.map((p,i)=>marks[i]+p).join('\n')
 assert.equal(parseOpening(text,home),full)
 assert.equal(parseOpening('【出身】'+parts[0]+'\n【天',home,true),parts[0])
 assert.equal(parseOpening(text.replace(home,'某处'),home),'')
 const long=[...parts.slice(0,-1),'辞家的那天，父亲没有来送。',parts.at(-1)].join('\n\n')
 assert.equal(parseOpening(long,home),long)
})

test('开篇仅校验全文 600–1000 字，短段和长段都能保留，预览不会冲破上限',async()=>{
 const {parseOpening}=await import('../src/ai/opening')
 const {words}=await import('../src/ai/storyLength')
 const home=make().world.location
 const last='丹凤门。到了'+home+'。'
 const draft=(n:number)=>'风，'.repeat(n-words(last))+'。\n\n'+last
 for(const n of [600,1000])assert.equal(parseOpening(draft(n),home),draft(n))
 for(const n of [599,1001])assert.equal(parseOpening(draft(n),home),'')
 assert.equal(words(parseOpening(draft(1200),home,true)),1000)
})

test('同一开篇合并成三段或拆成六段都能一次通过，不触发额外 API 请求',async t=>{
 store().reset()
 store().update({baseUrl:'http://localhost:8123',model:'fake',stream:false,expandShort:true})
 const [family,talent,skill,chosen,day]=openingParagraphs(make())
 const variants=[[family+talent,skill+chosen,day],[family,talent,skill,chosen,'辞家那日，父亲亲手挽起了车帘。',day]]
 let text=''
 const api=t.mock.method(globalThis,'fetch',async()=>Response.json({choices:[{message:{content:text}}]}))
 for(const paras of variants){
   text=paras.join('\n\n')
   await game().startNew(profile)
   assert.equal(game().chat[0].content,text)
   assert.equal(readSave()!.chat[0].content,text)
   assert.ok(!game().chat[0].retryable)
 }
 assert.equal(api.mock.callCount(),2)
 store().reset()
})

test('流式开篇允许精简，全文过长只修订一次，首稿不重复拼接，不推进时间',async t=>{
 store().reset()
 store().update({baseUrl:'http://localhost:8123',model:'fake',stream:true,expandShort:true})
 const extended=openingParagraphs(make()), messages:string[]=[]
 extended[0]='那年风雪正盛。'+extended[0]
 const parts=['天边刚刚发白。'.repeat(145),'箱子好沉。',...extended.slice(2)]
 t.mock.method(globalThis,'fetch',async(_,init)=>{
   messages.push(JSON.parse(init.body).messages.at(-1).content)
   const chunks=(messages.length===1?parts:extended).flatMap((p,i)=>i<4?['【',['出身','天赋','技能','入宫'][i]+'】',p,'\n\n']:[p])
   return new Response(chunks.map(content=>'data: '+JSON.stringify({choices:[{delta:{content}}]})+'\n\n').join('')+'data: [DONE]\n\n',{headers:{'content-type':'text/event-stream'}})
 })
 try{
   await game().startNew(profile)
   assert.equal(messages.length,2)
   assert.match(messages[1],/按时间、场景和情绪自然分段/)
   assert.match(messages[1],/全文\d+字，需精简/)
   assert.match(messages[1],/150-250/)
   assert.deepEqual(game().chat[0].content.split('\n\n'),extended)
   assert.equal(readSave()!.chat[0].content,extended.join('\n\n'))
   assert.equal(game().state!.meta.turn,0)
 }finally{store().reset()}
})

test('配乐按重要事件匹配，紧急事件优先，普通行动不插曲',async()=>{
 const {eventScore}=await import('../src/story/score')
 const music=(id:string,cause='宫中')=>eventScore({id,cause})
 assert.equal(eventScore(null),'taohua')
 assert.equal(music('life:court'),'taohua')
 assert.equal(music('selection'),'taohua')
 assert.equal(music('intrigue:8:gate'),'intrigue')
 assert.equal(music('decision:31','紧急事件'),'intrigue')
 assert.equal(music('decision:list'),'parting')
 assert.equal(music('shangsi'),'banquet')
 assert.equal(music('family_letter'),'letter')
})

test('嫌疑影响门禁核查和终局资格，高嫌疑本身不会产生罪证',async()=>{
 const {eligible}=await import('../src/engine/eligibility')
 const s=make(),guard=crises.gate.actors[0]
 s.player.suspicion=19
 assert.ok(!motives(s,guard).options.includes('gate'))
 s.player.suspicion=20
 assert.ok(motives(s,guard).options.includes('gate'))
 s.player.silver=800
 s.player.suspicion=79
 s.journey={routes:{6:{weeks:[1,2,3,4,5,6,7,8,28,29],choices:['a','b']}}}
 assert.ok(eligible(s,51))
 s.player.suspicion=80
 assert.ok(!eligible(s,51))
 s.player.suspicion=100
 assert.ok(!eligible(s,58))
 s.player.flags.crime=true
 s.player.suspicion=49
 assert.ok(!eligible(s,58))
 s.player.suspicion=50
 assert.ok(eligible(s,58))
})

test('开篇修订中停笔只保留合规开场，切换人称后旧记录不改变，极短正文不压缩开篇',async t=>{
 store().reset()
 store().update({baseUrl:'http://localhost:8123',model:'fake',stream:false,viewpoint:'first'})
 const short={...store().settings,minChars:30,maxChars:60}
 assert.match(openingMessages(make(),short)[0].content,/开篇全文 600-1000 字/)
 assert.doesNotMatch(openingMessages(make(),short)[0].content,/30-60 字/)
 assert.match(openingMessages(make(),short)[1].content,/将门虎女.*龙筋虎骨.*针线娴熟.*权柄/)
 assert.doesNotMatch(openingMessages(make(),short)[1].content,/第一段素材|搬家，一口沉箱/)
 const sentence='将军府外响起了马蹄声。\n\n我替脚夫抬起箱子。\n\n我记得那支针的样子。\n\n我盼掌权。丹凤门核名，宋迟，十七岁，贵人。到了'+make().world.location+'。'
 let calls=0
 let entered!:()=>void
 const writing=new Promise<void>(r=>entered=r)
 t.mock.method(globalThis,'fetch',async(_,init)=>{
   if(++calls===1)return Response.json({choices:[{message:{content:sentence}}]})
   entered()
   return new Promise((_r,reject)=>init.signal.addEventListener('abort',()=>reject(init.signal.reason)))
 })
 const opening=game().startNew(profile)
 await writing
 assert.equal(useHealth.getState().runs.main?.extending,true)
 game().stopNarration()
 await opening
 assert.equal(calls,2)
 assert.match(useHealth.getState().runs.main!.detail,/已使用本地开场/)
 const initial=game().chat[0].content
 assert.equal(initial,openingMessage(make(),'first').content)
 store().update({viewpoint:'third'})
 game().continueGame()
 assert.equal(game().chat[0].content,initial)
 store().reset()
})

test('兼容服务在最后一条流式正文后直接断开时仍保留完整尾句',async t=>{
 const {streamCompletion}=await import('../src/lib/openai')
 const packet=(s:string)=>'data: '+JSON.stringify({choices:[{delta:{content:s}}]})
 const bytes=new TextEncoder().encode(packet('宫门')+'\r\n\r\n'+packet('徐徐推开。'))
 t.mock.method(globalThis,'fetch',async()=>new Response(new ReadableStream({
   start(ctrl){for(const byte of bytes)ctrl.enqueue(Uint8Array.of(byte));ctrl.close()}
 })))
 let s=''
 for await(const delta of streamCompletion({settings:store().settings,messages:[]}))s+=delta
 assert.equal(s,'宫门徐徐推开。')
})

test('前一次身孕的公开状态不会沿用，120 条上限不会让回执串行',()=>{
 let s=make()
 s.player.flags.pregnancy_announced=true
 s=applyOps(s,[{t:'pregnant',father:'emperor'}],{source:'event',label:'诊出'}).state
 assert.equal(s.player.flags.pregnancy_announced,undefined)
 for(let i=0;i<126;i++)s=applyOps(s,[res('merit',1)],{source:'action',label:'回执'}).state
 assert.equal(s.log.length,120)
 assert.equal(new Set(s.log.map(x=>x.id)).size,120)
})

test('三套外观切换和未知设置回退，不改变玩法或字数',()=>{
 for(const theme of ['sandalwood','kraft','paper'] as const){
   store().update({theme})
   const {theme:value,minChars,maxChars}=JSON.parse(storage.get(KEYS.settings)!)
   assert.deepEqual([value,minChars,maxChars],[theme,600,1000])
 }
 store().update({theme:'bad' as 'paper'})
 assert.equal(store().settings.theme,'paper')
})

test('榜单取决于在场人物、天赋和本局积累，读档不重排，未见面只显示别号',async()=>{
 const {compileStandings,boardKeys,entryName,place,validStandings}=await import('../src/story/standings')
 const s=make()
 const ranks=compileStandings(s)
 assert.ok(validStandings(ranks))
 assert.deepEqual(compileStandings(s),ranks)
 for(const key of boardKeys){
   assert.equal(ranks[key].filter(([r])=>!r).length,1)
   assert.ok(place(ranks[key],0)>0)
 }
 assert.equal(place([[0,80],[3,80],[1,60]],3),2)
 assert.equal(place([[0,80],[3,80],[1,60]],1),3)
 assert.ok(!ranks.arts.some(([r])=>r===48))
 const guard=person(s,9)!
 assert.notEqual(entryName(s,9),guard.name)
 s.world.elapsed=14
 publishIssue(s)
 const snap=structuredClone(s.story.issues![0].standings)
 assert.doesNotMatch(newsContext(s,'武力榜'),new RegExp(guard.name))
 meet(s,9)
 assert.equal(entryName(s,9),guard.name)
 assert.match(newsContext(s,'第一期武力榜'),new RegExp(guard.name))
 guard.present=false
 s.player.stats6.martial=20
 s.player.attr.constitution=100
 s.player.stats6.craft=20
 s.player.attr.talent=100
 s.player.attr.appearance=99
 s.player.creation!.talentId='appearance40'
 s.world.elapsed=28
 publishIssue(s)
 const all=reload(s).story.issues!
 assert.deepEqual(all[0].standings,snap)
 assert.ok(!all[1].standings!.martial.some(([r])=>r===9))
 for(const key of boardKeys)assert.equal(place(all[1].standings![key],0),1)
 s.story.issues![0].standings!.arts.push([0,200])
 assert.equal(reload(s).story.issues![0].standings,undefined)
})

test('两周内的私信与常规曲目不入报，能记录重要人事和已查证的危机',()=>{
 const s=make()
 s.story.current={id:'song',week:2,text:'一首日常小曲',mode:'本地',actionId:'perform',intent:'听曲'}
 const {state}=applyOps(s,[{t:'rank',v:'fei'}],{source:'promotion',label:'晋位'})
 const {state:after,log}=applyOps(state,[],{source:'event',label:'核查'})
 log.publicNotice='核查后撤销原有失实记录。'
 after.world.elapsed=14
 publishIssue(after)
 const text=newsContext(after,'最新见闻')
 assert.match(text,/晋位/)
 assert.match(text,/失实记录/)
 assert.doesNotMatch(text,/日常小曲/)
})

test('物品奖励按行动独立抽取，全部可得，持有或用过的独特物品不会重复掉落',async()=>{
 const {findItem,hasItem,restoreItems}=await import('../src/engine/inventory')
 assert.deepEqual(restoreItems([{id:'rouge',qty:1},{id:'rouge',qty:2},{id:'rouge',qty:-9},{id:'unknown',qty:3}]),[{id:'rouge',qty:3}])
 for(const actionId of ['garden','charity','perform','medicine','probe','family','investigate','petition']){
   const s=make()
   s.player.silver=500
   s.player.rank='fei'
   let found=false,missed=false
   for(let i=0;i<80;i++){
     s.meta.turn=i
     const drop=findItem(s,actionId)
     if(!drop){missed=true;continue}
     assert.deepEqual(findItem(s,actionId),drop)
     assert.equal(drop.op.t,'item')
     if(drop.op.t!=='item')throw Error()
     const got=applyOps(s,[drop.op],{source:'action',label:'获得物品'}).state
     assert.ok(hasItem(got,drop.op.id))
     assert.equal(findItem(got,actionId),undefined)
     const used=resolveTurn(got,{kind:'useItem',itemId:drop.op.id}).state
     assert.ok(!hasItem(used,drop.op.id))
     assert.equal(findItem(used,actionId),undefined)
     found=true
     if(missed)break
   }
   assert.ok(found&&missed)
 }
})

test('背包和送礼共用库存，使用不耗时、不能刷属性、越过待办或拿信物送礼',()=>{
 const s=make()
 s.player.items=[{id:'sachet',qty:2},{id:'letter',qty:1}]
 const action={kind:'useItem',itemId:'sachet'} as const
 const next=resolveTurn(s,action).state
 assert.equal(s.player.stats6.craft,7)
 assert.equal(next.player.stats6.craft,8)
 assert.equal(next.player.items[0].qty,1)
 assert.deepEqual(next.world,s.world)
 assert.strictEqual(resolveTurn(next,action).state,next)
 const saved=reload(next)
 assert.strictEqual(resolveTurn(saved,action).state,saved)
 const unavailable=resolveTurn(saved,{kind:'action',actionId:'gift',targetId:'emperor',itemId:'letter'}).state
 assert.strictEqual(unavailable,saved)
 s.player.stats6.craft=20
 assert.strictEqual(resolveTurn(s,action).state,s)
 s.player.stats6.craft=7
 s.pendingEvent=makePendingEvent(s,eventFor(s,'intrigue:4:seat')!,'突发危机')
 assert.strictEqual(resolveTurn(s,action).state,s)
})

test('五件信物需亲自交付，建立关系，在满足其他条件时提供结局佐证和回忆',async()=>{
 const {eligible}=await import('../src/engine/eligibility')
 const {checkEnding}=await import('../src/engine/endings')
 for(const [id,r,num] of [['qin_leaf',21,42],['medical_notes',23,44],['river_rubbing',42,92],['court_copy',24,95],['sea_book',36,100]] as const){
   const s=make()
   s.player.items=[{id,qty:1}]
   const low=resolveTurn(s,{kind:'useItem',itemId:id}).state
   assert.equal(eligible(low,num),false)
   assert.ok(known(low,r))
   assert.equal(person(low,r)?.trust,10)
   assert.ok(!known(s,r))
   Object.assign(s.player.stats6,{intelligence:15,craft:17})
   Object.assign(s.player.flags,{music:true,medicine:true,deed_open:true,deed_sea:true,language:true})
   Object.assign(s.counters,{patients:4,marks:2,cases:1})
   meet(s,21);meet(s,10,'',75,true);meet(s,17,'',32,true);meet(s,14);meet(s,36,'',20,true)
   const {groupOf}=await import('../src/engine/data/endingGallery')
   s.journey={routes:{[groupOf(num)]:{weeks:[1,2,3,4,5,6,7,8,28,29],choices:['a','b']}}}
   assert.equal(eligible(s,num),false)
   const used=reload(resolveTurn(s,{kind:'useItem',itemId:id}).state)
   assert.ok(eligible(used,num))
   used.world.elapsed=630
   used.chronicle!.decision=num
   assert.match(checkEnding(used)!.memories![0],/信物/)
 }
})

test('整局真实状态机保留四十五期的三榜，终局读档后仍可查阅',async()=>{
 store().reset()
 await game().startNew(profile)
 for(let i=0;i<225&&game().screen==='game';i++){
   const ev=game().state!.pendingEvent
   if(ev)await game().chooseEvent(ev.options.find(o=>!o.disabledReason)!.id)
   else await game().endDay()
 }
 assert.equal(game().screen,'ending')
 game().continueGame()
 assert.equal(game().state!.story.issues!.length,45)
 assert.equal(game().state!.story.issues!.filter(it=>it.standings?.arts.length&&it.standings.martial.length&&it.standings.beauty.length).length,45)
})

test('三种人称独立于两种模式，开场、正文、离线旁白一致且保留直接引语',async()=>{
 const {localVoice}=await import('../src/story/viewpoint')
 for(const [viewpoint,who,label] of [['first','我','第一人称'],['second','你','第二人称'],['third','她','第三人称']] as const){
   store().update({viewpoint})
   for(const storyMode of ['game','novel'] as const){
     store().update({storyMode})
     const opts=store().settings
     assert.equal(opts.viewpoint,viewpoint)
     assert.equal(JSON.parse(storage.get(KEYS.settings)!).viewpoint,viewpoint)
     await game().startNew(profile)
     const s=game().state!
     const paras=openingParagraphs(s,viewpoint)
     const lead=paras.join('\n\n')
     assert.deepEqual(game().chat[0].content.split('\n\n'),paras)
     assert.match(paras[0],/马蹄/)
     assert.match(paras[1],/脚夫/)
     assert.match(paras[2],/夹袄/)
     assert.match(paras.at(-1)!,/丹凤门/)
     assert.ok(lead.includes(who+'头一回跨进宫门'))
     assert.match(lead,/马蹄.*|名将/)
     assert.ok(lead.includes('脚夫')&&lead.includes('夹袄'))
     const opening=openingMessages(s,opts)
     const messages=buildNarrateMessages({state:s,chat:game().chat,playerLine:'听雨',facts:{headline:'听雨',lines:['雨落。'],tone:'neutral'}},opts)
     for(const m of [opening[0],opening[1],messages[0],messages.at(-1)!]){
       assert.ok(m.content.includes(label))
       assert.doesNotMatch(m.content,/不用凑篇幅|一场接一场的短戏/)
     }
   }
   assert.ok(localVoice('你听到内侍说道：「你等一等。」',viewpoint,'宋迟').endsWith('内侍说道：「你等一等。」'))
 }
 store().reset()
})

test('每一个出身、天赋和技能档都有不同的入宫经历，开场不额外推进游戏',async()=>{
 const {ORIGIN_OPTIONS,TALENT_OPTIONS,SKILL_OPTIONS}=await import('../src/engine/data/creation')
 const {words}=await import('../src/ai/storyLength')
 for(const [field,choices] of [['originId',ORIGIN_OPTIONS],['talentId',TALENT_OPTIONS],['skillId',SKILL_OPTIONS]] as const){
   const material=new Set<string>()
   for(const option of choices){
     const state=make()
     state.player.creation![field]=option.id
     const paragraphs=openingParagraphs(state)
     assert.notEqual(paragraphs.at(-1),paragraphs[3])
     const n=words(paragraphs.join('')); assert.ok(n>=600&&n<=1000,option.name+' '+n)
     const pos=['originId','talentId','skillId'].indexOf(field)
     assert.doesNotMatch(paragraphs.slice(0,3).join(''),/丹凤门|跨进宫门/)
     const text=paragraphs.join('\n\n')
     assert.match(text,/丹凤门.*跨进宫门/)
     assert.doesNotMatch(text,/undefined|\+\d/)
     material.add(paragraphs[pos])
   }
   assert.equal(material.size,choices.length)
 }
})

test('游戏模式遇到短回复时只补写一次，保留原文，不重复判定、耗时或记忆',async t=>{
 const {words}=await import('../src/ai/storyLength')
 store().reset()
 await game().startNew(profile)
 store().update({storyMode:'game',viewpoint:'first',baseUrl:'http://localhost:8123/v1',model:'fake',stream:false,
   modules:{...store().settings.modules,memory:{...store().settings.modules.memory,mode:'local'},world:{...store().settings.modules.world,mode:'local'}}})
 const calls:any[]=[]
 const draft='我听见雨声。'
 const more='窗纸上落下一点湿痕。'.repeat(100)
 t.mock.method(globalThis,'fetch',async(_url,init)=>{
   const body=JSON.parse(init.body)
   calls.push(body)
   return Response.json({choices:[{message:{content:calls.length===1?draft:draft+more}}]})
 })
 const state=game().state!
 const expected=resolveTurn(state,{kind:'action',actionId:'observe'})
 await game().executeAction('observe')
 assert.equal(calls.length,2)
 assert.equal(calls[1].messages.at(-2).content,draft)
 assert.match(calls[1].messages.at(-1).content,/第一人称/)
 assert.match(calls[1].messages.at(-1).content,/补充 595-995 字/)
 const latest=game().chat.filter(m=>m.role==='assistant').at(-1)!.content
 assert.equal(latest,draft+'\n\n'+more)
 assert.equal(words(latest),905)
 assert.deepEqual(game().state!.log.at(-1)!.rolls,expected.log.rolls)
 assert.equal(game().state!.world.slot,1)
 assert.equal(game().state!.story.sequence,1)
 assert.equal(game().state!.story.memories.length,1)
 assert.match(useHealth.getState().runs.main!.detail,/已补写/)
 game().continueGame()
 assert.equal(calls.length,2)
 store().reset()
})

test('流式补写可关闭、可取消；重复或失败不会丢失首稿',async t=>{
 const {storyStream}=await import('../src/ai/storyLength')
 const first='她推开窗子。'
 const msg=[{role:'user' as const,content:'雨落。'}]
 let calls=0
 let mode='duplicate'
 const fake=(s:string)=>new Response('data: '+JSON.stringify({choices:[{delta:{content:s}}]})+'\n\ndata: [DONE]\n\n')
 t.mock.method(globalThis,'fetch',async(_url,init)=>{
   calls++
   if(JSON.parse(init.body).messages.length===1)return fake(first)
   if(mode==='fail')throw Error('offline')
   if(mode==='stop')return new Promise((_resolve,reject)=>init.signal.addEventListener('abort',()=>reject(init.signal.reason)))
   return fake(first)
 })
 for(mode of ['off','duplicate','fail','stop']){
   const controller=new AbortController()
   const completion={}
   calls=0
   const read=(async()=>{
     let text=''
     for await(const part of storyStream({...store().settings,stream:true,expandShort:mode!=='off'},msg,controller.signal,completion))text+=part
     return text
   })()
   if(mode==='stop')setTimeout(()=>controller.abort(),15)
   assert.equal(await read,first)
   assert.equal(calls,mode==='off'?1:2)
 }
})
