import { useState, useEffect } from 'react'
import type { StylePresetEntry } from '../types'
import {duetPreset,selectedPreset} from '../story/presets'
import { useGameStore } from '../stores/game'
import { isApiReady, sanitizeCharLimits, useSettingsStore } from '../stores/settings'
import { ModelPanel, ModuleSettings } from './ModelPanel'
import { DicePanel } from './DiceRecord'
import { clearHealth } from '../stores/health'
import FullscreenButton from './FullscreenButton'
import { Modal } from './ui'

import SoundPanel from './SoundPanel'
import { resetSoundSettings,saveSoundSettings,useSound } from '../sound'
import WorldBookPanel from './WorldBookPanel'
const categories = ['模型连接','模块驱动','D20 判定','世界书', '记忆与导演', '叙事风格', '输出参数','声音','界面外观'] as const
const shortLabels=['模型','模块','D20','世界书','记忆','风格','输出','声音','外观']

const themes = [
  {id:'paper', name:'素绢', tone:'浅色', note:'竹纸、松烟墨与朱砂'},
  {id:'sandalwood', name:'沉檀', tone:'深色', note:'乌木、茶褐纸与描金'},
  {id:'kraft', name:'牛皮纸', tone:'卷轴', note:'赭黄纸、木轴与皮绳'}
] as const

function Appearance(){
  const theme=useSettingsStore(store=>store.settings.theme)
  const font=useSettingsStore(store=>store.settings.font)
  const update=useSettingsStore(store=>store.update)
  return <section className="appearance">
    <h3>游戏字体</h3>
    <div className="preset-mode-switch font-choices" role="group" aria-label="游戏字体">
      {(['serif','sans'] as const).map(id=>
        <button key={id} type="button" aria-pressed={font===id} className={font===id?'is-active':''}
          onClick={()=>update({font:id})}>{id==='serif'?'简体宋体':'简体黑体'}</button>)}
    </div>
    <p>菜单、正文和对白一起换。黑体采用设备自带的字体。</p>
    <h3>界面外观</h3>
    <div className="theme-choices" role="group" aria-label="选择界面外观">
      {themes.map(({id,name,tone,note})=>
        <button key={id} type="button" data-swatch={id} aria-pressed={theme===id}
          aria-label={name+' · '+tone} onClick={()=>update({theme:id})}>
          <span className="theme-print" aria-hidden="true">
            <strong>{name}</strong>
            <span>花影过窗，灯下展卷。</span>
          </span>
          <span className="theme-name">{name} · {tone}{theme===id&&<small>使用中</small>}</span>
          <span className="theme-note">{note}</span>
        </button>
      )}
    </div>
    <p>字体和外观会记在这台设备上。换外观时，封面、地图和四季宫景都保留。</p>
  </section>
}

export default function SettingsPanel() {
  const [saved, setSaved] = useState<boolean | null>(null)
  const saveSettings = useSettingsStore(store => store.saveSettings)
  useEffect(() => {
    if (saved === null) return
    const timer = window.setTimeout(() => setSaved(null), 3200)
    return () => window.clearTimeout(timer)
  }, [saved])
  const [category, setCategory] = useState<typeof categories[number]>('模型连接')
  const open = useGameStore((store) => store.showSettings)
  useEffect(() => {
    setSaved(null)
    const changed = useSettingsStore.subscribe(() => setSaved(null))
    const soundChanged = useSound.subscribe((current,previous) => {
      if(current.prefs!==previous.prefs) setSaved(null)
    })
    return () => { changed(); soundChanged() }
  }, [open])
  const setOpen = useGameStore((store) => store.openSettings)
  const inGame = useGameStore(store => store.screen==='game' && !!store.state)
  const openHub = useGameStore(store => store.openHub)
  const showRecords = (tab:'memory'|'director') => {
    setOpen(false)
    openHub(tab)
  }
  const importSave = useGameStore((store) => store.importSave)
  const openEndings = useGameStore((store) => store.openEndings)
  const backToMenu = useGameStore((store) => store.backToMenu)
  const setShowDev = useGameStore((store) => store.setShowDev)
  const settings = useSettingsStore((store) => store.settings)
  const update = useSettingsStore((store) => store.update)
  const reset = useSettingsStore((store) => store.reset)

  const [minChars, setMinChars] = useState(String(settings.minChars))
  const [maxChars, setMaxChars] = useState(String(settings.maxChars))
  const activePreset = selectedPreset(settings)
  const builtIn=activePreset===duetPreset
  const full=settings.stylePresets.length>=30
  const copyDuet=()=>{
    if(full)return
    const id='custom-'+Date.now()
    const copy={...duetPreset,id,builtin:false,name:duetPreset.name+' · 副本',entries:duetPreset.entries.map((e,i)=>({...e,id:id+'-'+i}))}
    update({stylePresets:[...settings.stylePresets,copy],stylePresetId:id})
  }
  const enabledCount = activePreset?.entries.filter((entry) => entry.enabled).length ?? 0

  const updatePresetName = (name: string) => {
    if (!activePreset) return
    update({
      stylePresets: settings.stylePresets.map((item) =>
        item.id === activePreset.id ? { ...item, name } : item,
      ),
    })
  }

  const setEntries = (entries: StylePresetEntry[]) => {
    if (!activePreset) return
    update({
      stylePresets: settings.stylePresets.map((item) =>
        item.id === activePreset.id ? { ...item, entries } : item,
      ),
    })
  }

  const addPreset = () => {
    const preset = {
      id: `custom-${Date.now()}`,
      name: '新预设',
      mode: 'novel' as const,
      entries: [
        {
          id: `entry-${Date.now()}`,
          name: '主提示词',
          content: '',
          enabled: true,
        },
      ],
    }
    update({ stylePresets: [...settings.stylePresets, preset], stylePresetId: preset.id })
  }

  const removePreset = () => {
    if (!activePreset||builtIn) return
    const next = settings.stylePresets.filter((item) => item.id !== activePreset.id)
    update({ stylePresets: next, stylePresetId: next[0]?.id ?? '' })
  }

  const addEntry = () => {
    if (!activePreset) return
    const entry = {
      id: `entry-${Date.now()}`,
      name: `提示词 ${activePreset.entries.length + 1}`,
      content: '',
      enabled: true,
    }
    setEntries([...activePreset.entries, entry])
  }

  const updateEntry = (id: string, patch: Partial<StylePresetEntry>) => {
    if (!activePreset) return
    setEntries(activePreset.entries.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)))
  }

  const removeEntry = (id: string) => {
    if (!activePreset) return
    setEntries(activePreset.entries.filter((entry) => entry.id !== id))
  }

  async function importPreset(file: File | undefined) {
    if (!file) return
    const raw = await file.text()
    let name = file.name.replace(/\.(json|txt|md)$/i, '')
    let entries: StylePresetEntry[] = []
    try {
      const data = JSON.parse(raw) as {
        name?: string
        prompts?: Array<{ content?: string; name?: string; enabled?: boolean }>
      }
      if (data.name) name = data.name
      if (Array.isArray(data.prompts)) {
        entries = data.prompts
          .map((prompt, index) => ({
            id: `entry-${Date.now()}-${index}`,
            name: prompt.name || `提示词 ${index + 1}`,
            content: prompt.content ?? '',
            enabled: prompt.enabled !== false,
          }))
          .filter((entry) => entry.content.trim().length > 0)
      }
    } catch {
      // 普通文本直接导入
    }
    if (entries.length === 0 && raw.trim()) {
      entries = [{ id: `entry-${Date.now()}`, name: '主提示词', content: raw.trim(), enabled: true }]
    }
    if (entries.length === 0) return
    const preset = { id: `custom-${Date.now()}`, name: name.slice(0, 40), mode: 'novel' as const, entries }
    update({ stylePresets: [...settings.stylePresets, preset], stylePresetId: preset.id })
  }

  useEffect(() => {
    if (open) {
      setMinChars(String(settings.minChars))
      setMaxChars(String(settings.maxChars))
    }
  }, [open, settings.minChars, settings.maxChars])



  return (
    <Modal
      open={open}
      title="设置"
      subtitle="更改自动保存在当前浏览器中。"
      onClose={() => setOpen(false)}
      wide
      className="settings-modal"
      footer={
        <div className="settings-footer">
          <span role="status" className={saved === false ? 'save-failed' : saved || isApiReady(settings) ? 'status-ok' : 'status-muted'}>
            {saved === true ? '设定已保存在本机' : saved === false ? '保存失败，请检查浏览器存储权限或可用空间' : isApiReady(settings) ? '模型已配置' : '未配置（可离线游玩）'}
          </span>
          <div>
            <button className="text-btn" onClick={()=>{reset();resetSoundSettings();clearHealth()}}>恢复默认</button>
            <button className="text-btn" onClick={importSave}>读档</button>
            <button className="text-btn" onClick={() => openEndings(true)}>结局</button>
            <button className="text-btn" onClick={() => setShowDev(true)}>开发者</button>
            <button className="text-btn" onClick={() => { setOpen(false); backToMenu() }}>返回主菜单</button>
            <FullscreenButton className="text-btn" />
            <button type="button" className="text-btn save-settings" aria-label="保存设定" onClick={() => setSaved(saveSettings() && saveSoundSettings())}>
              {saved === null ? '保存设定' : saved ? '已保存' : '保存失败'}
            </button>
            <button className="btn btn-primary" onClick={() => setOpen(false)}>完成</button>
          </div>
        </div>
      }
    >
      <div className="settings">
        <nav className="settings-nav" aria-label="设置分类">
          {categories.map((label,i) => (
            <button key={label} aria-label={label} aria-pressed={category === label} onClick={() => setCategory(label)}>
              <span>{label}</span><span className="settings-compact" aria-hidden="true">{shortLabels[i]}</span>
            </button>
          ))}
        </nav>
        {category==='界面外观'&&<Appearance/>}
        {category==='声音'&&<section className="story-options"><SoundPanel/></section>}
        {category==='世界书' && <WorldBookPanel/>}
        {category === '模型连接' && <section><ModelPanel name="main"/></section>}
        {category === '模块驱动' && <ModuleSettings/>}
        {category === 'D20 判定' && <DicePanel/>}
        <section hidden={category !== '叙事风格'}>
          <div className="settings-mode-block">
            <div className="settings-preset-head">
              <span>叙事模式</span>
            </div>
            <div className="preset-mode-switch">
              <button
                className={settings.storyMode === 'novel' ? 'is-active' : ''}
                aria-pressed={settings.storyMode === 'novel'}
                onClick={() => update({ storyMode: 'novel' })}
              >
                小说模式
              </button>
              <button
                className={settings.storyMode === 'game' ? 'is-active' : ''}
                aria-pressed={settings.storyMode === 'game'}
                onClick={() => update({ storyMode: 'game' })}
              >
                游戏模式
              </button>
            </div>
            <div className="mode-guide">
              <p aria-current={settings.storyMode==='novel'}><b>小说模式</b> 边读边选。比如点「学习技能」，先读一小段引子，选好琴艺，再读练琴的经过。开启回执后，得失列在正文前。</p>
              <p aria-current={settings.storyMode==='game'}><b>游戏模式</b> 选完再读。先简述行动，再写经过，最后交代结果和收获。紧要的事和人物对白会写得细些。开启回执后，得失列在幕末。</p>
              <small>随时可以切换。行动次数、成败判定和结局条件都一样。</small>
            </div>
          </div>

          <div className="settings-mode-block">
            <div className="settings-preset-head"><span>叙事人称</span></div>
            <div className="preset-mode-switch viewpoint-switch" role="group" aria-label="叙事人称">
              {([['first','第一人称','我'],['second','第二人称','你'],['third','第三人称','她']] as const).map(([key,label,example])=>
                <button key={key} type="button" aria-pressed={settings.viewpoint===key} aria-label={label}
                  className={settings.viewpoint===key?'is-active':''} onClick={()=>update({viewpoint:key})}>
                  {label}<small>{example}推开宫门</small>
                </button>)}
            </div>
            <p className="mode-intro">从下次生成开篇或正文起生效。切换模式会沿用所选人称，旧文和人物对白照旧。</p>
          </div>

          <div className="settings-preset-block">
            <div className="settings-preset-head">
              <span>叙事预设</span>
              <div>
                <label className="text-btn">
                  载入预设
                  <input
                    type="file"
                    accept=".json,.txt,.md"
                    disabled={full}
                    hidden
                    onChange={(event) => {
                      void importPreset(event.target.files?.[0])
                      event.target.value = ''
                    }}
                  />
                </label>
                <button className="text-btn" onClick={addPreset} disabled={full}>新建预设</button>
                {activePreset&&!builtIn&&<button className="text-btn" onClick={removePreset}>删除</button>}
              </div>
            </div>
            <div className="settings-preset-row" data-custom={!!activePreset&&!builtIn}>
              <select
                aria-label="叙事预设"
                value={settings.stylePresetId}
                onChange={(event) => update({ stylePresetId: event.target.value })}
              >
                <option value="">基础叙事</option>
                <option value={duetPreset.id}>内置 · {duetPreset.name}</option>
                {settings.stylePresets.map((preset) => (
                  <option key={preset.id} value={preset.id}>自定义 · {preset.name}</option>
                ))}
              </select>
              {activePreset&&!builtIn&&<input
                value={activePreset.name}
                onChange={(event) => updatePresetName(event.target.value)}
                placeholder="预设名称"
                aria-label="预设名称"
              />}
            </div>

            {full&&<p className="settings-hint">已有 30 套自定义预设。删除一套即可继续添加。</p>}
            {builtIn?(
              <div className="duet-overview">
                <div><b>已启用 {enabledCount} / {duetPreset.entries.length} 条</b>
                  <button type="button" className="text-btn" disabled={full} onClick={copyDuet}>复制为自定义</button></div>
                <p>这是《双人成行》的全年龄适配版。开篇和正文只使用已开启的条目，会增加模型输入用量。复制为自定义后可以单独编辑和开关条目。</p>
                <details><summary>查看条目与开关</summary>
                  <div className="preset-entry-list">
                    {duetPreset.entries.map(entry=><details key={entry.id} className="preset-entry">
                      <summary><span data-on={entry.enabled}>{entry.enabled?'开启':'关闭'}</span><b>{entry.name}</b></summary>
                      <p>{entry.content}</p>
                    </details>)}
                  </div>
                </details>
              </div>
            ):activePreset ? (
              <>
                <div className="preset-entry-bar">
                  <span>提示词 {enabledCount}/{activePreset.entries.length}</span>
                  <div>
                    <button
                      className="text-btn"
                      onClick={() => setEntries(activePreset.entries.map((entry) => ({ ...entry, enabled: true })))}
                    >
                      全开
                    </button>
                    <button
                      className="text-btn"
                      onClick={() => setEntries(activePreset.entries.map((entry) => ({ ...entry, enabled: false })))}
                    >
                      全关
                    </button>
                    <button className="text-btn" onClick={addEntry}>加一条</button>
                  </div>
                </div>
                <div className="preset-entry-list">
                  {activePreset.entries.map((entry) => (
                    <details className="preset-entry" key={entry.id}>
                      <summary>
                        <input
                          type="checkbox"
                          checked={entry.enabled}
                          onChange={(event) => updateEntry(entry.id, { enabled: event.target.checked })}
                          onClick={(event) => event.stopPropagation()}
                        />
                        <b>{entry.name}</b>
                        <em>{entry.content.trim().length} 字</em>
                      </summary>
                      <div className="preset-entry-edit">
                        <input
                          value={entry.name}
                          onChange={(event) => updateEntry(entry.id, { name: event.target.value })}
                          placeholder="条目名称"
                        />
                        <textarea
                          value={entry.content}
                          onChange={(event) => updateEntry(entry.id, { content: event.target.value })}
                          rows={4}
                          placeholder="这一条提示词的内容"
                        />
                        <button className="text-btn" onClick={() => removeEntry(entry.id)}>删除这一条</button>
                      </div>
                    </details>
                  ))}
                </div>
              </>
            ) : (
              <>
                <p className="settings-hint">当前使用基础叙事。可新建或载入自己的文风预设，未启用的条目不会发送给模型。</p>
                <button type="button" className="btn btn-ghost duet-use" onClick={()=>update({stylePresetId:duetPreset.id})}>使用内置预设「{duetPreset.name}」</button>
              </>
            )}
          </div>
        </section>
        <section hidden={category !== '输出参数'}>
          <div className="settings-grid">
            <label className="field field-range">
              <span>温度 {settings.temperature.toFixed(2)}</span>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.01}
                value={settings.temperature}
                onChange={(event) => update({ temperature: Number(event.target.value) })}
              />
            </label>

            <label className="field">
              <span>单次最大 tokens</span>
              <input
                type="number"
                min={64}
                max={32000}
                value={settings.maxTokens}
                onChange={(event) => update({ maxTokens: Number(event.target.value) })}
              />
            </label>

            <label className="field">
              <span>正文最少字数</span>
              <input
                type="number"
                min={30}
                max={2000}
                value={minChars}
                onChange={(event) => setMinChars(event.target.value)}
                onBlur={() => {
                  const limits = sanitizeCharLimits(Number(minChars), Number(maxChars))
                  update(limits)
                  setMinChars(String(limits.minChars))
                  setMaxChars(String(limits.maxChars))
                }}
              />
            </label>

            <label className="field">
              <span>正文最多字数</span>
              <input
                type="number"
                min={60}
                max={4000}
                value={maxChars}
                onChange={(event) => setMaxChars(event.target.value)}
                onBlur={() => {
                  const limits = sanitizeCharLimits(Number(minChars), Number(maxChars))
                  update(limits)
                  setMinChars(String(limits.minChars))
                  setMaxChars(String(limits.maxChars))
                }}
              />
            </label>
          </div>

          <p className="settings-hint">这里设的是入宫后每幕的字数。开篇另写 600–1000 字，随情节分段。标点和空格不计入字数，实际字数可在「AI 状态」查看。</p>
          {settings.maxTokens<settings.minChars*2&&<p className="settings-hint" role="alert">当前 token 上限可能截断正文。建议设为 {Math.max(2048,settings.maxChars*2)} 或更高。</p>}
          <div className="settings-toggles">
            <label className="toggle">
              <input type="checkbox" checked={settings.expandShort} onChange={event=>update({expandShort:event.target.checked})}/>
              <span>正文太短会自动补写，开篇漏写或字数不合要求会自动修订。两种情况都只追加一次请求，可能额外计费。</span>
            </label>
            <label className="toggle">
              <input
                type="checkbox"
                checked={settings.stream}
                onChange={(event) => update({ stream: event.target.checked })}
              />
              <span>流式输出（边写边看）</span>
            </label>
            <label className="toggle">
              <input
                type="checkbox"
                checked={settings.judgeFreeText}
                onChange={(event) => update({ judgeFreeText: event.target.checked })}
              />
              <span>让模型辅助理解自由输入。关闭或连接失败时改用本地识别。常规行动沿用判定设置，自创行动的风险和后果由本地规则决定。</span>
            </label>
            <label className="toggle">
              <input
                type="checkbox"
                checked={settings.showReceipt}
                onChange={(event) => update({ showReceipt: event.target.checked })}
              />
              <span>显示行动结算回执</span>
            </label>
          </div>
        </section>
        <section hidden={category !== '记忆与导演'} className="story-options">
          <fieldset>
            <label className="story-switch">
              <b>长期记忆</b>
              <input type="checkbox" role="switch" checked={settings.longMemory}
                onChange={(event) => update({ longMemory: event.target.checked })} />
            </label>
            <p>每幕记下发生的事，续写时参考剧情总结和相关往事。「模块驱动」里可另选总结模型。关掉后暂停记录和读取，旧记忆仍可查阅。</p>
            <label className="story-range">
              每幕最多读取
              <input type="range" min="1" max="6" step="1" disabled={!settings.longMemory}
                value={settings.memoryLimit} onChange={(event) => update({ memoryLimit: Number(event.target.value) })} />
              <span>{settings.memoryLimit} 条</span>
            </label>
            {inGame && <button type="button" className="hub-btn" onClick={()=>showRecords('memory')}>查看与置顶记忆</button>}
          </fieldset>
          <fieldset>
            <label className="story-switch">
              <b>剧情导演</b>
              <input type="checkbox" role="switch" checked={settings.plotDirector}
                onChange={(event) => update({ plotDirector: event.target.checked })} />
            </label>
            <p>「仅推主线」围绕你的志向和眼下的事来写。「主线与伏笔」还会在重遇故人、重返旧地时提起旧事。切换后保留线索，数值和判定照旧。</p>
            <div className="preset-mode-switch">
              {[false, true].map((hooks) => (
                <button key={String(hooks)} disabled={!settings.plotDirector} aria-pressed={settings.directorHooks === hooks}
                  className={settings.directorHooks === hooks ? 'is-active' : ''} onClick={() => update({ directorHooks: hooks })}>
                  {hooks ? '主线与伏笔' : '仅推主线'}
                </button>
              ))}
            </div>
            {inGame && <button type="button" className="hub-btn" onClick={()=>showRecords('director')}>管理剧情线索</button>}
          </fieldset>
        </section>
      </div>
    </Modal>
  )
}
