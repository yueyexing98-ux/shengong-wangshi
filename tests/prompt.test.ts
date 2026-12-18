import test from 'node:test'
import assert from 'node:assert/strict'
import { buildNarrateMessages,openingMessages,narrativeResults } from '../src/ai/narrate'
import {duetPreset,selectedPreset} from '../src/story/presets'
const samplePreset:StylePreset={id:'my-style',name:'手记',mode:'novel',entries:[{id:'line',name:'示例',content:'STYLE_EXAMPLE',enabled:true}]}
import { createInitialState } from '../src/engine/state'
import { meet } from '../src/engine/chronicle'
import details from '../src/story/roleDossiers.json'
import type { SettingsState, StylePreset } from '../src/types'

function settingsWith(preset: StylePreset, storyMode: 'novel' | 'game' = 'novel'): SettingsState {
  return {
    schemaVersion: 1,
    theme:'paper',font:'serif',viewpoint:'second',expandShort:true,
    baseUrl: 'http://127.0.0.1:8790/v1',
    apiKey: '',
    model: 'mock',
    temperature: 0.9,
    maxTokens: 1400,
    stream: true,
    judgeFreeText: true,
    longMemory: true,
    memoryLimit: 6,
    plotDirector: true,
    directorHooks: true,
    checkMode: 'd20',
    showReceipt: true,
    showCheckPopup: true,
    minChars: 120,
    maxChars: 400,
    models: ['mock'],
    catalog: [],
    modules: {
      actions:{mode:'main',baseUrl:'',model:'',apiKey:'',catalog:[]},
      news:{mode:'main',baseUrl:'',model:'',apiKey:'',catalog:[]},
      world:{mode:'local',baseUrl:'',model:'',apiKey:'',catalog:[]},
      memory:{mode:'local',baseUrl:'',model:'',apiKey:'',catalog:[]},
    },
    storyMode,
    stylePresetId: preset.id,
    stylePresets: [preset],
  }
}

const input = {
  state: createInitialState({
    surname: '沈',
    given: '昭宁',
    origin: 'manchu',
    temper: 'clever',
    ambition: 'favor',
  }),
  facts: { lines: ['请安顺利，皇后态度和缓。'], headline: '晨起请安', tone: 'good' as const },
  chat: [],
  playerLine: '去昭仪宫请安',
}

test('叙事在相遇后读取人物小传，未发生的抉择留在编辑页', () => {
  const state = structuredClone(input.state)
  const settings = settingsWith({ id: 'bio', name: '人物', mode: 'novel', entries: [] }, 'game')
  const prompt = () => buildNarrateMessages({ ...input, state }, settings)[0].content
  assert.ok(!prompt().includes(details.裴静姝.life))
  meet(state, 3)
  assert.ok(prompt().includes(details.裴静姝.life))
  assert.ok(prompt().includes(details.裴静姝.voice))
  assert.doesNotMatch(prompt(), /交印前夜/)
})

test('自定义预设确实进入叙事 system prompt', () => {
  const messages = buildNarrateMessages(
    input,
    settingsWith({
      id: 'custom',
      name: '自定义',
      mode: 'novel',
      entries: [{ id: 'e1', name: '文风', content: 'UNIQUE_STYLE_TOKEN', enabled: true }],
    }),
  )
  const system = messages.find((message) => message.role === 'system')?.content ?? ''
  assert.match(system, /UNIQUE_STYLE_TOKEN/)
})

test('基础叙事与自定义预设独立，失效的旧选择不会套用其他自定义文风',()=>{
  for(const mode of ['novel','game'] as const){
    const settings=settingsWith(samplePreset,mode)
    for(const build of [()=>openingMessages(input.state,settings)[0].content,()=>buildNarrateMessages(input,settings)[0].content]){
      settings.stylePresetId=samplePreset.id
      assert.match(build(),/STYLE_EXAMPLE/)
      for(const id of ['','removed-preset']){
        settings.stylePresetId=id
        assert.doesNotMatch(build(),/STYLE_EXAMPLE|【叙事预设/)
        assert.match(build(),/全年龄/)
      }
    }
  }
})

test('双人成行在开篇与两种正文模式中按顺序仅加载已启用的文风条目',()=>{
  const entries=duetPreset.entries
  assert.equal(entries.length,99)
  assert.equal(entries.filter(e=>e.enabled).length,42)
  assert.equal(new Set(entries.map(e=>e.id)).size,entries.length)
  for(const e of entries){
    assert.ok(e.content.trim()&&e.name.trim())
    assert.doesNotMatch(e.name+'\n'+e.content,/NSFW|R18|色情|情色|性行为|性爱|性器|\{\{|\}\}/i)
  }
  const block='【叙事预设：双人成行】\n'+entries.filter(e=>e.enabled).map(e=>e.content.trim()).join('\n\n')
  for(const mode of ['novel','game'] as const){
    const settings=settingsWith(samplePreset,mode)
    settings.stylePresetId=duetPreset.id
    assert.equal(selectedPreset(settings),duetPreset)
    for(const messages of [openingMessages(input.state,settings),buildNarrateMessages(input,settings)]){
      const system=messages[0].content
      assert.ok(system.includes(block))
      assert.match(system,/全年龄/)
      assert.doesNotMatch(system,/STYLE_EXAMPLE/)
      for(const e of entries.filter(e=>!e.enabled))assert.ok(!system.includes(e.content),e.name)
    }
  }
})

test('关闭的预设条目不进入 system prompt', () => {
  const messages = buildNarrateMessages(
    input,
    settingsWith({
      id: 'custom',
      name: '自定义',
      mode: 'novel',
      entries: [
        { id: 'e1', name: '开', content: 'ON_TOKEN', enabled: true },
        { id: 'e2', name: '关', content: 'OFF_TOKEN', enabled: false },
      ],
    }),
  )
  const system = messages.find((message) => message.role === 'system')?.content ?? ''
  assert.match(system, /ON_TOKEN/)
  assert.doesNotMatch(system, /OFF_TOKEN/)
})

test('仅在游戏模式给出当轮得失，合并相抵的消耗，不泄露后续剧情标记',()=>{
  const results=narrativeResults([
    {path:'player.silver',label:'银两',before:9,after:4,tone:'bad'},
    {path:'player.silver',label:'银两',before:4,after:9,tone:'good'},
    {path:'flag.plot',label:'私密剧情',before:false,after:true,tone:'good'},
    {path:'npc.queen.affection',label:'皇后好感',before:9,after:10,tone:'good'},
    {path:'item.test',label:'信纸',before:2,after:1,tone:'neutral'}
  ])
  assert.equal(results,'皇后好感增加、信纸减少')
  for(const mode of ['game','novel'] as const){
    const m=buildNarrateMessages({...input,results},settingsWith(samplePreset,mode))
    assert.equal(m.at(-1)!.content.includes(results),mode==='game')
    assert.equal(m.at(-1)!.content.includes('先简述行动，再写过程'),mode==='game')
  }
})

test('游戏模式从上一幕续写，没有固定三段报表', () => {
  const messages = buildNarrateMessages(
    input,
    settingsWith({ id: 'game', name: '游戏模式', mode: 'novel', entries: [] }, 'game'),
  )
  const system = messages.find((message) => message.role === 'system')?.content ?? ''
  assert.match(system, /游戏主持人/)
  assert.match(system,/简述行动[\s\S]*讲述过程[\s\S]*交代结果和收获/)
  assert.match(system,/重要剧情[\s\S]*关键原话[\s\S]*未成功/)
  assert.match(messages.at(-1)!.content,/先简述行动，再写过程，最后交代结果和收获/)
  assert.doesNotMatch(system,/【行动】|【变化】|【遭遇】/)
  assert.match(system,/姓名：「原话」/)
  assert.match(messages.at(-1)!.content,/【场景衔接】/)
  assert.match(messages.at(-1)!.content,/第1周 · 晨/)
  assert.doesNotMatch(system, /晞宫长篇小说的叙述者/)
})
