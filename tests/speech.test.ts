import test from 'node:test'
import assert from 'node:assert/strict'
import {splitProse,quoted,whisperParts,contactsOf} from '../src/story/speech'
import {sceneMark,continuityPrompt,localScene} from '../src/story/continuity'
import {createInitialState} from '../src/engine/state'
import {migrateSave,buildSaveFile} from '../src/lib/saveAdapter'
import type {ChatMessage, TurnFacts} from '../src/types'
const profile={surname:'沈',given:'知意',origin:'manchu',temper:'clever',ambition:'power',seed:'故人'} as const
const initial=()=>createInitialState(profile)
const state=initial()
state.npcs.forEach(n=>n.met=true)
const contacts=contactsOf(state)
const spoken=(line:string)=>splitProse(line,contacts).filter(x=>x.speaker)

test('君主称谓、连续自称、同名人物与后置发言不会借用下一人的脸',()=>{
 const s=initial()
 s.chronicle!.contacts[50]={since:90,trust:0,standing:'翻阅旧册'}
 const roles=(text:string)=>splitProse(text,contactsOf(s)).filter(l=>l.speaker).map(l=>l.speaker!.art)
 assert.deepEqual(roles('澜王：「你可有话要说？」\n“朕许你一诺。”\n新帝：“朕也记得。”\n“朕答应了。”\n皇上说：“过来。”'),[35,35,50,50,1])
 assert.deepEqual(roles('澜王道：“明日便回。” “朕等你。”皇后说：“请坐。”'),[35,35,3])
 assert.deepEqual(roles('“三月？”皇后轻声问。'),[3])
 assert.deepEqual(roles('小满说：“请进。”陶小满说：“别着凉。”\n陶医女：「好。」'),[18,23,23])
 for(const title of ['皇帝','皇上','万岁爷','天子','陛下','圣上','承曜帝','萧晏衡']){
   assert.deepEqual(roles(title+'道：“进来。”'),[1])
 }
 s.player.given='明棠'
 s.player.name=s.player.surname+s.player.given
 assert.equal(contactsOf(s).find(c=>c.name==='明棠')?.art,29)
 assert.equal(contactsOf(s).find(c=>c.name===s.player.name)?.id,'player')
})

test('临时人物按原称呼独立成框，不绑定名册，不把题字或转述识别成台词',()=>{
 const chat='攥抹布的：「少府监那批账，三处对不上。」\n\n抱盆的：「蹊跷什么。许是记岔了。」\n\n攥抹布的：「三处都记岔了？」\n\n抱盆的没再吭声。签子上写着“长信宫”。\n\n老婆子：「芦花不用管，自己长得好。」'
 const lines=spoken(chat)
 assert.deepEqual(lines.map(line=>line.speaker),['攥抹布的','抱盆的','攥抹布的','老婆子'].map(name=>({name})))
 assert.equal(lines[3].text,'芦花不用管，自己长得好。')
 assert.deepEqual(splitProse('提灯的小宫女：「这',contacts,true),[{speaker:{name:'提灯的小宫女'},text:'这',unfinished:true}])
 assert.equal(spoken('扫地的：这会儿你要去哪里？')[0].speaker?.name,'扫地的')
 for(const line of ['签子上写着：「长信宫」','家书：「你明日回来吧。」','他没说的：「走吧。」','她记得的是：「再会。」','旁白：「一轮明月。」','纸上写的：「明日再议。」']){
   assert.deepEqual(spoken(line),[],line)
 }
})

test('书名、官职、纸上字、心声、名称和未说出口的引语均留在叙述中',()=>{
 for(const line of [
  '皇后给她指了指“听雨宫”三个字。','陛下在御批中写道：“明日再议。”','她心想：「我可不能点头。」',
  '她听说“河图”已经找到了。','她拿出「旧契」，太后要她收好。','太后说的“故人”是谁？',
  '他把那句“再会”咽了回去。','“多谢”二字写得工整。皇后没有说话。','她翻开了『旧典』。',
  '请去「设置」中查看。','“你再等等。”','他没有说：“你别走。”','宫女心里暗道：「怎么又来了？」',
  '皇后说：“还没有写完','信里她说：“等明日再来。”','“归期”是庄子上的旧称。','皇后说“归期”二字已经褪色。','太后道：“不急。”这几个字还留在信上。','你听她说起“新约”。','太后正要说：“别走。”','她不愿说：“原谅我。”'
 ])assert.equal(spoken(line).length,0,line)
})
test('不同引号、称谓、明确发声与倒装对白匹配说话人，听话者不会被误认',()=>{
 for(const [line,id] of [
  ['皇后朝你笑道：“茶还热着。”','empress'],
  ['沈照白：「先歇一会儿。」','shen_mobai'],
  ['皇后放下了家书，低声说道：“都出去吧。”','empress'],
  ['你听见沈照白应了一声：“是。”','shen_mobai'],
  ['你对太后说：“我明白。”','player'],
  ['陛下低声问你：“人呢？”','emperor'],
  ['“这就走？”皇后轻声问。','empress'],
  ['你问：“这话当真？”','player'],
  ['太后道：“是。”','dowager'],
  ['沈知意："我这就回去。"','player'],
  ['皇后道了声「有心了」，叫人收下。','empress']
 ])assert.deepEqual(spoken(line).map(x=>x.speaker?.id),[id],line)
 const result=splitProse('庭中无人。\n皇后：「你说的“归期”，是哪一日？」\n你：「三月。」\n茶凉了。',contacts)
 assert.deepEqual(result.map(x=>x.text),['庭中无人。','你说的“归期”，是哪一日？','三月。','茶凉了。'])
 assert.equal(splitProse('烛火摇动。皇后说：  “请进。”',contacts)[0].text,'烛火摇动。')
 assert.equal(quoted(result[1].text),'你说的『归期』，是哪一日？')
})
test('私语分开动作和对白，消除重复引号',()=>{
 assert.deepEqual(whisperParts('（拂袖）“明日见。”').map(x=>[x.aside,quoted(x.text)]),[[true,'（拂袖）'],[false,'明日见。']])
 assert.equal(quoted('“「再会。」”'),'再会。')
})
test('移步、同人再见与跨周分别交代，上一幕只取末尾，不带离线提示',()=>{
 const s=initial(),facts:TurnFacts={headline:'诊脉',lines:['药方收好。'],tone:'neutral'}
 const mark=sceneMark(s,facts,'medicine')
 const history:ChatMessage[]=[{role:'assistant',id:'1',content:'药方上落了一滴墨。\n\n（你这一日：请脉。）\n\n离线提醒',createdAt:0,scene:mark}]
 assert.match(continuityPrompt(history,mark,s),/同一人/)
 assert.doesNotMatch(continuityPrompt(history,mark,s),/离线提醒/)
 const moved={...mark,location:'曲芳苑'}
 assert.match(continuityPrompt(history,moved,s),/移到曲芳苑/)
 assert.match(localScene(facts,history,moved,s),/到了曲芳苑/)
 assert.match(continuityPrompt(history,{...mark,week:2},s),/跨周/)
})
test('读入旧档清理体力和过期的数值回执，保留原聊天',()=>{
 const s=initial()
 Object.assign(s.player,{stamina:6})
 s.counters.lowStaminaDays=2
 s.log.push({source:'action',id:'receipt',label:'请安',turn:0,day:0,notes:[],changes:[{path:'player.stamina',label:'体力',before:100,after:90,tone:'bad'}]})
 const save=migrateSave(buildSaveFile(s,[{id:'msg',role:'assistant',content:'日头偏西。',createdAt:0}]))
 assert.ok(!('stamina' in save.state.player))
 assert.ok(!('lowStaminaDays' in save.state.counters))
 assert.deepEqual(save.state.log[0].changes,[])
 assert.equal(save.chat[0].content,'日头偏西。')
})
test('游戏模式翻页不另起一幕，行动后按原时辰续写，结算跟在正文之后',async(context)=>{
 const db=new Map<string,string>()
 Object.defineProperty(globalThis,'localStorage',{value:{
   getItem:(key:string)=>db.get(key)??null,
   setItem:(key:string,value:string)=>db.set(key,value)
 },configurable:true})
 context.after(()=>{Reflect.deleteProperty(globalThis,'localStorage')})
 const {useGameStore}=await import('../src/stores/game')
 const {useSettingsStore}=await import('../src/stores/settings')
 const game=useGameStore.getState,store=useSettingsStore.getState()
 useSettingsStore.setState({settings:{...store.settings,storyMode:'game',showReceipt:true}})
 game().startNew(profile)
 await game().executeAction('affairs')
 assert.equal(game().chat.length,1)
 await game().chooseEvent('home')
 game().backToMenu()
 game().continueGame()
 assert.equal(game().state?.pendingEvent?.lead?.mark.key,'affairs')
 assert.equal(game().chat.length,1)
 await game().chooseEvent('shop')
 assert.equal(game().chat.filter(m=>m.role==='user').length,1)
 assert.equal(game().chat.at(-1)?.scene?.slot,0)
 assert.doesNotMatch(game().chat.at(-1)!.content,/案上有家书|现银|引擎|【行动】/)
 await game().executeAction('bribe')
 const latest=game().chat.filter(m=>m.role==='assistant').at(-1)!
 assert.equal(latest.scene?.slot,1)
 assert.match(latest.content,/文书|案头|魏怀恩/)
 assert.equal(game().chat.at(-1)?.variant,'receipt')
 assert.equal(game().state?.world.slot,2)
 await game().executeAction('study')
 await game().chooseEvent('empathy')
 const reading=game().chat.filter(m=>m.role==='assistant').at(-1)!
 assert.doesNotMatch(reading.content,/升至|情商|课簿.*选择/)
 assert.match(reading.content,/茶|席签/)
 assert.ok(game().state?.log.at(-1)?.changes.some(c=>c.label==='情商经验'&&Number(c.after)-Number(c.before)===2))
 await game().endDay()
 const event=game().state?.pendingEvent
 assert.equal(event?.id,'shangsi')
 await game().chooseEvent('toast')
 const answer=game().chat.filter(m=>m.role==='assistant').at(-1)!
 assert.equal(answer.scene?.week,2)
 assert.doesNotMatch(answer.content,/水面漂着酒杯/)
 assert.match(answer.content,/向皇后敬了一杯|难得你稳重/)
 useSettingsStore.setState({settings:store.settings})
})

const longLine='小君还记得三月那场雨么？'+ '我原以为等到春水落尽，埋在堤下的旧路就会重新露出来，可昨夜船家捎了口信，说他们绕了整座山，依旧找不到归路。'.repeat(8)
test('长对白跨行、分段、嵌套、说话人在后、带动作或隔句时都有框',()=>{
 for(const [line,who] of [
  ['皇后说道：\n\n“'+longLine+'”','皇后'],
  ['皇后：“'+longLine+'\n\n“是我认错了。”','皇后'],
  ['“'+longLine+'”\n沈照白缓缓说道。','沈照白'],
  ['许灯压低了声音：\n「'+longLine+'」','许灯'],
  ['皇后放下茶盏，望着你。\n\n“'+longLine+'”','皇后'],
  ['魏怀恩（躬身）：「'+longLine+'」','魏怀恩'],
  ['皇后'+('从案头取来一封家书，翻过一页，'.repeat(9))+'这才说道：“'+longLine+'”','皇后'],
  ['沈照白：'+longLine,'沈照白'],
  ['太后道：「那封写着“春水”的信呢？\n\n'+longLine+'」','太后'],
 ]){
   const result=spoken(line)
   assert.equal(result.length,1,line.slice(0,26))
   assert.equal(result[0].speaker?.name,who)
   assert.ok(result[0].text.includes(longLine))
 }
})
test('同人连续开口可承接，换人及非对白不能沿用上个人名',()=>{
 const result=spoken('皇后轻声说：“可曾见过？”\n\n“'+longLine+'”\n你：「记得。」\n案上写着“归期”。')
 assert.deepEqual(result.map(x=>x.speaker?.id),['empress','empress','player'])
 const paused=spoken('太后说：“进来。”她顿了顿，又接着说：“'+longLine+'”')
 assert.deepEqual(paused.map(x=>x.speaker?.id),['dowager','dowager'])
 assert.equal(spoken('“'+longLine+'”')[0]?.speaker?.id,undefined)
 assert.equal(spoken('“'+longLine+'”').length,1)
 for(const lead of ['她心想：','纸条上写着：','太后在回笺中写道：','她终究没有说出口。','家书中有这样一段话。']){
    assert.equal(spoken(lead+'\n\n“'+longLine+'”').length,0,lead)
 }
})
test('流式对白从有发言线索时起就入框，截断的长对白仍保留，前文残缺不吞掉下一人',()=>{
 const start='魏怀恩低声道：\n「'
 for(const body of ['小',longLine,'小君见过“春',longLine+'」']){
   const parts=splitProse(start+body,contacts,true).filter(x=>x.speaker)
   assert.equal(parts[0]?.speaker?.id,'lidequan')
   assert.equal(!!parts[0].unfinished,!body.endsWith('」'))
 }
 assert.equal(spoken(start+longLine)[0]?.text,longLine)
 assert.equal(spoken('纸上有处“残字。\n皇后：「再来。」')[0]?.speaker?.id,'empress')
 assert.equal(splitProse('她在信中写道：“'+longLine,contacts,true).some(x=>x.speaker),false)
})
