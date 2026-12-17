import { useEffect, useRef, useState } from 'react'
import type { ModuleKey, ModuleProfile } from '../types'
import { useSettingsStore, isApiReady, PROVIDER_PRESETS } from '../stores/settings'
import { clearHealth, moduleHints, moduleNames, safeReason } from '../stores/health'
import { bounded } from '../ai/modules'
import { modelCatalog, testConnection } from '../lib/openai'
import { KEYS, loadJSON, saveJSON } from '../lib/storage'

type Connection = ModuleKey | 'main'
type SavedApi = {baseUrl:string;model:string;apiKey:string}

function savedApis(name:Connection){
  const raw=loadJSON<unknown>(KEYS.connections+'.'+name,[])
  if(!Array.isArray(raw))return []
  return raw.filter((item):item is SavedApi=>item&&typeof item.baseUrl==='string'&&typeof item.model==='string'&&
    typeof item.apiKey==='string'&&isApiReady(item))
}

export function ModelPanel({ name }: { name: Connection }) {
  const all = useSettingsStore(s => s.settings)
  const main = name === 'main'
  const config = main ? all : all.modules[name]
  const provider = PROVIDER_PRESETS.find(item => item.baseUrl === config.baseUrl.trim().replace(/\/+$/, '')) ?? PROVIDER_PRESETS[0]
  const catalog = main && !config.catalog.length ? all.models.map(id => ({ id, name:'' })) : config.catalog
  const selected = catalog.find(m => m.id === config.model)
  const [showKey, reveal] = useState(false)
  const [expanded, expand] = useState(false)
  const [query, search] = useState('')
  const [notice, tell] = useState('')
  const [pending, wait] = useState('')
  const [limit, more] = useState(40)
  const [saved,showSaved]=useState(()=>savedApis(name))
  const [choice,choose]=useState('')
  const [removing,confirmRemoval]=useState(false)
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [])
  const api = { baseUrl: config.baseUrl, apiKey: config.apiKey, model:config.model, temperature:0, maxTokens:1024, stream:false }
  const matches = catalog.filter(item => (item.id + ' ' + item.name).toLowerCase().includes(query.trim().toLowerCase()))
  function set(patch: Partial<ModuleProfile>) {
    const {settings, update} = useSettingsStore.getState()
    if (!patch.catalog || patch.baseUrl !== undefined) {
      active.current?.abort()
      wait('')
      tell('')
      clearHealth(name)
      if (main) {
        for (const key of ['world','actions','memory','npc','news'] as const) if (settings.modules[key].mode === 'main') clearHealth(key)
        for (const key of ['intent','whisper','director'] as const) clearHealth(key)
      }
    }
    if (name === 'main') update({...patch, ...(patch.catalog ? { models: patch.catalog.map(item => item.id) } : {})})
    else update({modules:{...settings.modules,[name]:{...settings.modules[name], ...patch}}})
  }
  function changeUrl(baseUrl:string, model='') {
    expand(false)
    search('')
    reveal(false)
    set({baseUrl, apiKey:'', model, catalog:[]})
  }
  function saveApi(){
    const profile={baseUrl:api.baseUrl.trim().replace(/\/+$/,''),apiKey:api.apiKey.trim(),model:api.model.trim()}
    if(!isApiReady(api))return tell('请检查 API 地址、密钥和模型 ID。本机模型可不填密钥。')
    const next=[profile,...savedApis(name).filter(item=>item.baseUrl!==profile.baseUrl||item.model!==profile.model)]
    if(!useSettingsStore.getState().saveSettings()||!saveJSON(KEYS.connections+'.'+name,next))return tell('保存失败，请检查浏览器存储权限和空间。')
    showSaved(next)
    choose('0')
    confirmRemoval(false)
    reveal(false)
    tell('API 已保存在本机')
  }
  function loadApi(){
    const item=saved[Number(choice)]
    if(!item||!choice)return
    expand(false)
    search('')
    reveal(false)
    confirmRemoval(false)
    set({baseUrl:item.baseUrl,apiKey:item.apiKey,model:item.model,catalog:[]})
    tell('已载入保存的 API')
  }
  function removeApi(){
    if(!removing)return confirmRemoval(true)
    const next=saved.filter((_,i)=>String(i)!==choice)
    if(!saveJSON(KEYS.connections+'.'+name,next))return tell('删除失败，请检查浏览器存储权限。')
    showSaved(next)
    choose('')
    confirmRemoval(false)
    tell('已删除保存的副本，当前连接不变')
  }
  async function run(task: 'list' | 'probe') {
    active.current?.abort()
    const controller = new AbortController()
    active.current = controller
    wait(task)
    tell('')
    try {
      if (task === 'list') {
        const choices = await bounded(signal => modelCatalog(api,signal),controller.signal)
        if (controller.signal.aborted) return
        set({catalog:choices})
        search('')
        more(40)
        expand(true)
      } else {
        await bounded(signal => testConnection(api,signal),controller.signal)
        if (!controller.signal.aborted) tell('已收到测试回复')
      }
    } catch (err) {
      if (!controller.signal.aborted) tell(safeReason(err))
    } finally {
      if (controller === active.current) wait('')
    }
  }

  return <div className="model-panel" data-profile={name}>
    <p className="settings-hint">不填密钥也能体验本地简报。填写后，当前配置会以明文自动保存在此浏览器。使用模型时，密钥和相关故事、对话及角色资料将直接发送至所选服务，可能产生费用。请仅使用可信地址，在共享设备上避免填写密钥。</p>
    {main && <div className="settings-presets">{PROVIDER_PRESETS.map(preset =>
      <button key={preset.label} className={'choice-card choice-card-small' + (provider === preset ? ' is-active':'')}
        aria-pressed={provider === preset}
        onClick={() => { if (provider !== preset) changeUrl(preset.baseUrl,preset.model) }}>
        <span className="choice-name">{preset.label}</span><span className="choice-desc">{preset.model || '兼容接口 · 自填地址'}</span>
      </button>)}</div>}
    <label className="field"><span>API 地址{main && !provider.baseUrl && ' · OpenAI 兼容接口'}</span>
      <input value={api.baseUrl} onChange={e => changeUrl(e.target.value)} spellCheck={false} placeholder="https://api.example.com/v1" />
    </label>
    <div className="field"><span>API Key</span>
      <div className="input-with-action">
        <input type={showKey ? 'text':'password'} value={api.apiKey} aria-label="API Key" autoComplete="off"
          onChange={e => set({apiKey:e.target.value})} placeholder="本机模型可留空" spellCheck={false}/>
        <button className="text-btn" onClick={()=>reveal(!showKey)}>{showKey?'隐藏':'显示'}</button>
      </div>
    </div>
    <div className="field model-field"><div className="model-caption"><span>模型 · 完整名称与 ID</span>
        <button className="text-btn" disabled={!!pending || !api.baseUrl.trim()} onClick={()=>run('list')}>{pending==='list'?'拉取中…':'获取模型'}</button>
      </div>
      <div className="model-pick">
        <button className="model-selected" aria-expanded={expanded} onClick={()=>!expanded && !catalog.length && isApiReady(api) ? run('list') : expand(!expanded)}>
          {selected?.name && <strong>{selected.name}</strong>}
          <span>{api.model || '选择模型或在下方手填'}</span>
        </button>
      </div>
      {expanded && <div className="model-list">
        <input type="search" aria-label="搜索模型" value={query} placeholder={'搜索名称或 ID · ' + catalog.length + ' 个模型'} onChange={e=>{ search(e.target.value); more(40) }} />
        <div>{matches.slice(0,limit).map(item=><button key={item.id} aria-pressed={item.id===api.model}
          onClick={()=>{ set({model:item.id}); expand(false); search('') }}>
          {item.name && <strong>{item.name}</strong>}<span>{item.id}</span>
        </button>)}
        {matches.length > limit && <button onClick={()=>more(limit+40)}>再看 40 项</button>}
        {!matches.length && <p>{catalog.length ? '没有匹配项' : '请先获取模型，也可直接手填 ID。'}</p>}</div>
      </div>}
      <input className="settings-model-manual" aria-label="手填模型 ID" value={api.model} onChange={e=>set({model:e.target.value})}
        placeholder="手动输入完整模型 ID" spellCheck={false}/>
    </div>
    <div className="settings-row">
      <button className="btn btn-ghost" disabled={!!pending || !isApiReady(api)} onClick={()=>run('probe')}>{pending==='probe'?'测试中…':'测试连接'}</button>
      <button type="button" className="btn btn-primary" disabled={!!pending} onClick={saveApi}>保存 API</button>
      <span role="status">{notice}</span>
    </div>
    {saved.length>0&&<div className="saved-apis">
      <select aria-label="已保存的 API" value={choice} onChange={e=>{choose(e.target.value);confirmRemoval(false)}}>
        <option value="">已保存的 API</option>
        {saved.map((item,i)=><option key={i} value={String(i)}>{item.model} · {new URL(item.baseUrl).host}</option>)}
      </select>
      <button type="button" className="text-btn" disabled={!choice} onClick={loadApi}>载入</button>
      <button type="button" className="text-btn" disabled={!choice} onClick={removeApi}>{removing?'确认删除':'删除'}</button>
    </div>}
    <p className="settings-hint">改地址会清空当前密钥和模型列表。「保存 API」会另存一份配置。要彻底移除密钥，请同时清空当前密钥并删除保存的副本。</p>
  </div>
}

const modes = { main:'跟随正文', custom:'独立 API', local:'仅本地' } as const
export function ModuleSettings() {
  const [name, choose] = useState<ModuleKey>('actions')
  const { settings, update } = useSettingsStore()
  const entry = settings.modules[name]
  function change(mode: ModuleProfile['mode']) {
    clearHealth(name)
    update({ modules:{...settings.modules,[name]:{...entry,mode}} })
  }
  return <section className="module-settings story-options">
    <div className="ink-tabs module-tabs">{(['actions','memory','world','npc','news'] as const).map(k=>
      <button key={k} aria-pressed={name===k} onClick={()=>choose(k)}>{moduleNames[k]}</button>)}</div>
    <p>{moduleHints[name]}</p>
    {name === 'memory' && !settings.longMemory && <p className="status-err">长期记忆已暂停。请在「记忆与导演」重新开启。</p>}
    <div className="ink-tabs">{(Object.keys(modes) as ModuleProfile['mode'][]).filter(mode=>name!=='news'||mode!=='local').map(mode=>
      <button key={mode} aria-pressed={mode===entry.mode} onClick={()=>change(mode)}>{modes[mode]}</button>)}</div>
    {entry.mode==='custom' ? <ModelPanel key={name} name={name}/> :
      <p>{entry.mode==='local' ? '在本机处理，不调用模型。' :
        '使用正文模型 · ' + (settings.model || '未选择') + (isApiReady(settings) ? '' : name==='news'?'（待配置）':'（暂用本地）')}</p>}
    <p>使用模型时，相关剧情会发给所选服务商，可能计费。{name==='news'?'未出稿可重试，本地只排榜。':'超时或回复无效时，改由本机处理。'}</p>
  </section>
}
