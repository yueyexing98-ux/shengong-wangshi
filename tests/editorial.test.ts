import test from 'node:test'
import assert from 'node:assert/strict'
import {buildWhisperMessages} from '../src/ai/whisper'
import {createInitialState} from '../src/engine/state'
import {npcText} from '../src/engine/data/npcs'
import {roleNotes} from '../src/engine/data/roleNotes'
import {decisions} from '../src/engine/data/decisions'
import fates from '../src/engine/data/fates.json'
import previews from '../src/engine/data/endingPreviews.json'
import {allEntries,defaults} from '../src/story/worldbook'

const start=()=>createInitialState({seed:'玉笙宫',surname:'沈',given:'知意',origin:'hanlin',temper:'clever',ambition:'power'})

test('内置世界书上版原文逐字段识别，保留玩家的标点、留白、排序和开关',()=>{
 const previous=[
   ['law0','故事背景和时间','大晞是一个虚构的王朝，由萧氏建立，至今已有140年。游戏从承曜七年三月开始，起点是首都镜京的昭明城。南边的澧河通往大海，北边与风原牧盟接壤，海的另一边是澜国。开始游戏后按实际日期推进。不要把真实历史上的朝代、人物和典故直接用在这个世界里。'],
   ['place-yuhuayuan','曲芳苑 · 花会和失物登记','曲芳苑的牡丹旁挂着竹签，写明由哪座宫负责照顾。水边的芦花倒是没人管。春末办花会时，座位会跟着开花的位置调整，来晚的人常被安排到走廊里。捡到首饰要先交给花园的管理人员，记下时间和附近的树，不能拿着首饰到处问。隔着假山听到的谈话经常只有后半句。'],
   ['role5','谢云萝　婉嫔','25岁，玉笙宫\n擅工笔，善于记住衣纹与座次。她曾为沈照微临摹画像，厌恶别人让她替活人改脸。\n人物抉择（仅为动机，不代表已发生）「画背题年」借你旧画。若守住画中女子本名，她愿为女史画图；擅自改年款，她会留下原稿。\n口吻示例 “落款可以洗掉，纸会薄一层。”'],
 ]
 for(const [id,title,content] of previous){
   const current=defaults.find(e=>e.id===id)!
   const saved={...current,title,content,priority:12,enabled:false,always:true,keys:'自留词'}
   const original=structuredClone(saved)
   const read=(change:Partial<typeof saved>)=>allEntries({[id]:{...saved,...change}}).find(e=>e.id===id)!
   assert.notEqual(current.content,content)
   assert.deepEqual(read({}),{...current,r:current.r,locationId:current.locationId,priority:12,enabled:false,always:true,keys:'自留词'})
   for(const own of ['',content+'！','  ','自订正文']){
     assert.equal(read({content:own}).content,own)
     assert.equal(read({content:own}).title,current.title)
   }
   assert.equal(read({title:'自题'}).title,'自题')
   assert.equal(read({title:'自题'}).content,current.content)
   assert.deepEqual(saved,original)
 }
})

test('十二名常驻角色的私事独立于公开小传，私聊与人物页在信任 30 时使用同一份资料',()=>{
 const s=start()
 assert.equal(s.npcs.length,12)
 assert.equal(new Set(s.npcs.map(n=>n.profile?.secret)).size,12)
 assert.equal(new Set(s.npcs.map(n=>n.profile?.relation)).size,12)
 for(const n of s.npcs){
   const note=roleNotes[n.id]!
   const {description,extra}=npcText(n)
   assert.notEqual(description,extra!.secret)
   assert.equal(extra!.secret,note.secret)
   assert.doesNotMatch(extra!.relation,/未识|初识|可打点/)
   const prompt=(met:boolean,trust:number)=>buildWhisperMessages(s,{...n,met,trust},undefined,'近来可好？',false)[0].content
   assert.ok(!prompt(false,70).includes(note.secret))
   assert.ok(!prompt(true,29).includes(note.secret))
   assert.ok(prompt(true,30).includes(note.secret))
   const [oldText,oldAge,oldLine]=note.previous
   const old={...n,description:oldText,profile:{...n.profile!,secret:oldText,timeline:[oldAge,oldLine]}}
   const copy=structuredClone(old)
   assert.deepEqual(npcText(old),{description,extra})
   assert.deepEqual(old,copy)
 }
})

test('旧存档中的自填人物资料、好恶和其他履历保持原样',()=>{
 const n=start().npcs.find(n=>n.id==='wanpin')!
 const profile={...n.profile!,relation:'皇后旧识',timeline:['我记的年龄','我记的话','后来一事'],likes:['雪梅'],secret:'我自己的设定'}
 assert.deepEqual(npcText({...n,description:'手写小传',profile}),{description:'手写小传',extra:profile})
 const old=npcText({...n,profile:{...profile,relation:'皇后（中宫）· 宠妃（争锋）· 你（初识）'}})
 assert.equal(old.extra!.relation,n.profile!.relation)
 assert.equal(old.extra!.secret,profile.secret)
 assert.deepEqual(old.extra!.timeline,profile.timeline)
 assert.equal(npcText({...n,profile:undefined}).extra,undefined)
})

test('终局来信、答复、命书短引与正文按原编号一一对应，图鉴不夹带终局正文',()=>{
 assert.equal(decisions.length,103)
 assert.equal(previews.length,103)
 assert.equal(new Set(previews.map(p=>p.intro)).size,103)
 assert.equal(fates.filter(f=>!!f.poem).length,37)
 for(const field of ['scene','result','title'] as const)assert.equal(new Set(decisions.map(d=>d[field])).size,103,field)
 for(const [i,f] of fates.entries()){
   const choice=decisions[i],preview=previews[i]
   assert.equal(choice.num,i+1)
   assert.equal(f.num,choice.num)
   assert.equal(preview.num,f.num)
   assert.equal(preview.title,f.title)
   assert.deepEqual(Object.keys(preview).sort(),['intro','num','title'])
   assert.match(preview.intro,/^\p{Script=Han}{7}，\p{Script=Han}{7}[。？]$/u,`${f.title}的图鉴解说应为两句七言诗`)
   assert.doesNotMatch(preview.intro,/达成条件|好感度|触发条件|解锁条件|倾向值|[<>=≥≤]/)
   for(const copy of [choice.scene,choice.answer,choice.result,f.body,preview.intro]){
     assert.ok(copy.trim()&&copy!=='-',f.title)
     assert.doesNotMatch(copy,/undefined|null|\ufffd|\{\{|\|/)
   }
   assert.equal(f.body.split('“').length,f.body.split('”').length,f.title)
 }
 assert.match(decisions[90].answer,/三分之二/)
 assert.doesNotMatch(fates[12].body,/自己的孩子/)
})
