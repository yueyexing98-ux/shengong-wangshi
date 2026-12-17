import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createInitialState} from '../src/engine/state'
import {meet,person} from '../src/engine/chronicle'
import {buildWhisperMessages} from '../src/ai/whisper'
import {allEntries,defaults,worldPrompt} from '../src/story/worldbook'
import cast from '../src/engine/data/cast.json'
import details from '../src/story/roleDossiers.json'

const start=()=>createInitialState({surname:'姜',given:'兰心',seed:'春江',origin:'manchu',temper:'clever',ambition:'power'})
const entry=(r:number)=>defaults.find(e=>e.r===r)!

test('人物世界书逐人具备可编辑的独立小传，仍保留抉择与原口吻',()=>{
  assert.deepEqual(Object.keys(details).sort(),cast.map(x=>x.name).sort())
  for(const x of cast){
    const {content}=entry(x.r)
    assert.ok(content.length<=900,x.name)
    assert.match(content,/身高约\d+厘米，体重约\d+(\.\d+)?公斤/)
    for(const field of ['身份','外貌和穿着','性格','个人经历','说话和行为习惯','相处方式','主要动机','可能的剧情（尚未发生）']){
      assert.ok(content.includes('【'+field+'】'),x.name+field)
    }
    assert.ok(content.includes(x.line)&&content.includes(details[x.name as keyof typeof details].plot))
  }
  for(const key of ['appearance','personality','life','voice','bond'] as const){
    assert.equal(new Set(Object.values(details).map(d=>d[key])).size,cast.length)
  }
})

test('旧版只改过开关和优先级的词条自动补全，手改正文保留',()=>{
  const x=cast[4]
  const old=[x.age,x.history,'人物抉择（仅为动机，不代表已发生）'+x.event,'口吻示例 '+x.line].join('\n')
  const saved={...entry(4),title:'玉茗',enabled:false,priority:40,content:old}
  const read=(content:string)=>allEntries({role4:{...saved,content}}).find(e=>e.r===4)!
  const upgraded=read(old)
  assert.equal(upgraded.content,entry(4).content)
  assert.equal(upgraded.title,'玉茗')
  assert.equal(upgraded.enabled,false)
  assert.equal(upgraded.priority,40)
  assert.equal(read(old+'改过此句').content,old+'改过此句')
  assert.equal(read('').content,'')
})

test('群戏给私语对象留完整小传，抉择不作为经历，修改过外貌也不泄露预案',()=>{
  const s=start()
  const group=[1,2,3,4,5,6,7,8,9,10,11,17,42]
  for(const r of group)meet(s,r)
  const query=group.map(r=>cast[r].name).join('、')
  const npc=person(s,42)!
  const prompt=buildWhisperMessages(s,npc,undefined,query,false)[0].content
  assert.ok(prompt.includes(details.姚阿禾.life)&&prompt.includes(details.姚阿禾.bond))
  assert.match(prompt,/姜兰心 玩家.*17岁、河西贵女、聪慧、权柄/)
  assert.doesNotMatch(prompt,/【可能的剧情|「门上水痕」/)
  const edited={...entry(42),content:entry(42).content.replace('155厘米','156厘米')}
  const changed=worldPrompt(s,query,npc.id,{role42:edited})
  assert.match(changed,/156厘米/)
  assert.ok(!changed.includes(details.姚阿禾.plot))
  const crowd=worldPrompt(s,query,npc.id,{})
  assert.ok(crowd.slice(crowd.indexOf('〔')).replaceAll('\n〔','〔').length<=3100)
  assert.ok(crowd.includes(details.许灯.voice))
})

test('区分同名内侍与医女，陌生、离场及后世人物均不提前读取',()=>{
  const s=start()
  for(const r of [18,23,49,50])meet(s,r)
  const text=worldPrompt(s,'陶小满 夏知微 萧祈 许灯',undefined,{})
  assert.match(text,/〔陶小满 医女〕/)
  assert.doesNotMatch(text,/〔小满 小内侍〕|〔许灯 |〔夏知微 |〔萧祈 /)
  assert.match(worldPrompt(s,'小满',undefined,{}),/〔小满 小内侍〕/)
  person(s,23)!.present=false
  assert.doesNotMatch(worldPrompt(s,'陶小满','guest-23',{}),/〔陶小满 医女〕/)
})

test('皇子公主仅在出生后用存档姓名和日龄，成年口吻不进入襁褓场景',()=>{
  const s=start()
  assert.doesNotMatch(worldPrompt(s,'亲生皇子 亲生公主',undefined,{}),/【本局子女】/)
  s.world.elapsed=110
  s.player.children=[
    {id:'a',name:'萧珩',gender:'皇子',birthday:10,fatherId:'emperor'},
    {id:'b',name:'萧瑞',gender:'皇子',birthday:107,fatherId:'emperor'},
    {id:'c',name:'璟云',gender:'公主',birthday:107,fatherId:'emperor'},
  ]
  const text=worldPrompt(s,'萧瑞和璟云',undefined,{})
  assert.match(text,/萧珩出生100天、萧瑞出生3天/)
  assert.match(text,/璟云出生3天/)
  assert.doesNotMatch(text,/萧稷|和宁|第一道亲批|阿娘，这道旨|我愿出关/)
})

test('澜国王女提到父亲时只取澜王的小传',()=>{
  const s=start()
  s.player.creation={originId:'foreign40',originName:'和亲公主'} as typeof s.player.creation
  meet(s,12)
  meet(s,35)
  const text=worldPrompt(s,'父亲',undefined,{})
  assert.match(text,/〔闻朔 澜王〕/)
  assert.ok(text.includes(details.闻朔.life))
  assert.ok(!text.includes(details.廷桢.life))
})

test('修改人物正文后，孩子成年时的对白和预设的结局仍不会被当成发生过的事',()=>{
 const s=start()
 s.world.elapsed=15
 s.player.children=[{id:'son',name:'萧瑞',gender:'皇子',birthday:12,fatherId:'emperor'}]
 const edited={...entry(15),content:entry(15).content.replace('头发细软','头发偏黑').replace(details.萧稷.plot,'未来剧情不能泄露')}
 const result=worldPrompt(s,'萧瑞',undefined,{role15:edited})
 assert.match(result,/头发偏黑/)
 assert.doesNotMatch(result,/未来剧情不能泄露|成年后对白示例|阿娘，这道旨/)
})
