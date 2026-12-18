import { create } from 'zustand'
import type { ApiSettings, ModelChoice, ModuleKey, ModuleProfile, SettingsState, StylePreset } from '../types'
import { KEYS, loadJSON, saveJSON } from '../lib/storage'
import {duetPreset} from '../story/presets'

const LEGACY_BUILTIN_IDS = new Set(['classic', 'cold', 'tender', 'anti-template', 'ensemble', 'novel', 'game'])

function catalog(value: unknown): ModelChoice[] {
  if (!Array.isArray(value)) return []
  return value.filter(item => item && typeof item.id === 'string' && item.id.trim()
    && typeof item.name === 'string').map(({ id, name }) => ({ id, name }))
}

function profile(raw?: ModuleProfile, mode: ModuleProfile['mode'] = 'main'): ModuleProfile {
  return {
    mode: raw && ['main', 'custom', 'local'].includes(raw.mode) ? raw.mode : mode,
    baseUrl: typeof raw?.baseUrl === 'string' ? raw.baseUrl : '',
    model: typeof raw?.model === 'string' ? raw.model : '',
    apiKey: typeof raw?.apiKey === 'string' ? raw.apiKey : '',
    catalog: catalog(raw?.catalog),
  }
}

export function moduleApi(settings: SettingsState, key: ModuleKey): ApiSettings | null {
  const current = settings.modules[key]
  if (current.mode === 'local') return null
  const { baseUrl, apiKey, model } = current.mode === 'main' ? settings : current
  if (key === 'news') return { baseUrl, apiKey, model, maxTokens:settings.maxTokens, stream:false, temperature:.65 }
  return { baseUrl, apiKey, model, maxTokens: 2048, stream: false, temperature: key === 'actions' ? .7 : .25 }
}

const DEFAULT_SETTINGS: SettingsState = {
  schemaVersion: 1,
  theme: 'paper',
  font: 'serif',
  viewpoint: 'second',
  expandShort: true,
  baseUrl: 'https://api.deepseek.com/v1',
  apiKey: '',
  model: 'deepseek-chat',
  temperature: 0.92,
  maxTokens: 32000,
  stream: false,
  judgeFreeText: true,
  checkMode:'d20',
  longMemory: true,
  memoryLimit: 6,
  plotDirector: true,
  directorHooks: true,
  showReceipt: true,
  showCheckPopup: true,
  minChars: 600,
  maxChars: 1000,
  models: [],
  catalog: [],
  modules: { actions: profile(), memory: profile(), world: profile(), npc:profile(undefined,'local'), news:profile() },
  storyMode: 'novel',
  stylePresetId: '',
  stylePresets: [],
}

function clamp(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(min, value))
}

export function sanitizeCharLimits(minChars: number, maxChars: number): { minChars: number; maxChars: number } {
  const min = clamp(Math.round(minChars), 30, 2000, DEFAULT_SETTINGS.minChars)
  const max = clamp(Math.round(maxChars), 60, 4000, DEFAULT_SETTINGS.maxChars)
  return { minChars: min, maxChars: Math.max(max, min + 20) }
}

function sanitize(raw: Partial<SettingsState> | null): SettingsState {
  const merged = { ...DEFAULT_SETTINGS, ...(raw ?? {}) }
  const limits = sanitizeCharLimits(Number(merged.minChars), Number(merged.maxChars))
  const models = Array.isArray(merged.models)
    ? [...new Set(merged.models.filter((item): item is string => typeof item === 'string' && item.trim().length > 0))]
    : []
  const normalized = Array.isArray(merged.stylePresets)
    ? merged.stylePresets
        .filter((item): item is StylePreset => Boolean(item && typeof item === 'object' && typeof item.id === 'string' && typeof item.name === 'string'))
        .filter((item) => item.id!==duetPreset.id && !LEGACY_BUILTIN_IDS.has(item.id))
        .map((item) => {
          const legacy = item as StylePreset & { content?: string }
          const entries = Array.isArray(item.entries)
            ? item.entries
                .filter((entry) => Boolean(entry && typeof entry === 'object' && typeof entry.name === 'string' && typeof entry.content === 'string'))
                .map((entry, index) => ({
                  id: typeof entry.id === 'string' ? entry.id : `${item.id}-${index}`,
                  name: entry.name,
                  content: entry.content,
                  enabled: entry.enabled !== false,
                }))
            : typeof legacy.content === 'string' && legacy.content.trim()
              ? [{ id: `${item.id}-main`, name: '主提示词', content: legacy.content, enabled: true }]
              : []
          return {
            id: item.id,
            name: item.name,
            mode: item.mode === 'game' ? ('game' as const) : ('novel' as const),
            builtin: item.builtin === true,
            entries,
          }
        })
    : []
  const stylePresets: StylePreset[] = normalized.slice(0, 30)
  const storyMode = merged.storyMode === 'game' || merged.stylePresetId === 'game' ? 'game' : 'novel'
  const stylePresetId = merged.stylePresetId===duetPreset.id||merged.stylePresetId===''||stylePresets.some((item) => item.id === merged.stylePresetId)
    ? merged.stylePresetId
    : ''

  return {
    schemaVersion: 1,
    viewpoint: raw?.viewpoint==='first'||raw?.viewpoint==='third'||raw?.viewpoint==='second' ? raw.viewpoint : storyMode==='game'?'third':'second',
    expandShort: merged.expandShort!==false,
    font: merged.font==='sans'?'sans':'serif',
    theme: merged.theme==='sandalwood'||merged.theme==='kraft'?merged.theme:'paper',
    baseUrl: typeof merged.baseUrl === 'string' ? merged.baseUrl : DEFAULT_SETTINGS.baseUrl,
    apiKey: typeof merged.apiKey === 'string' ? merged.apiKey : '',
    model: typeof merged.model === 'string' ? merged.model : DEFAULT_SETTINGS.model,
    temperature: clamp(Number(merged.temperature), 0, 2, DEFAULT_SETTINGS.temperature),
    maxTokens: clamp(Math.round(Number(merged.maxTokens)), 64, 32000, DEFAULT_SETTINGS.maxTokens),
    stream: merged.stream === true,
    judgeFreeText: merged.judgeFreeText !== false,
    checkMode:merged.checkMode==='ai'?'ai':'d20',
    longMemory: merged.longMemory !== false,
    memoryLimit: clamp(Math.round(Number(merged.memoryLimit)), 1, 6, 6),
    plotDirector: merged.plotDirector !== false,
    directorHooks: merged.directorHooks !== false,
    showReceipt: merged.showReceipt !== false,
    showCheckPopup: merged.showCheckPopup !== false,
    minChars: limits.minChars,
    maxChars: limits.maxChars,
    models,
    catalog: catalog(merged.catalog),
    modules: { actions: profile(merged.modules?.actions, 'main'), memory: profile(merged.modules?.memory), world: profile(merged.modules?.world), npc:profile(merged.modules?.npc,'local'),
      news:profile(merged.modules?.news?.mode==='local'?undefined:merged.modules?.news,'main') },
    storyMode,
    stylePresetId,
    stylePresets,
  }
}

/** 有密钥，或者是本地地址（Ollama / 代理）才算配置好。 */
export function isApiReady(settings: ApiSettings): boolean {
  if (!settings.baseUrl.trim() || !settings.model.trim()) return false
  try {
    const url = new URL(settings.baseUrl)
    if (!['http:', 'https:'].includes(url.protocol)) return false
    if (settings.apiKey.trim()) return true
    const host = url.hostname
    return host === 'localhost' || host === '127.0.0.1' || host === '[::1]'
  } catch {
    return false
  }
}

interface SettingsStore {
  settings: SettingsState
  saveSettings: () => boolean
  update: (patch: Partial<SettingsState>) => void
  reset: () => void
}

// 只在首次读取旧设置时升级原来的默认组合。以后即使手动调回原值也应保留。
function readSettings() {
  const saved = loadJSON<(Partial<SettingsState> & { lengthVersion?: number }) | null>(KEYS.settings, null)
  if (saved && (saved.lengthVersion ?? 0) < 2) {
    const legacy = !saved.lengthVersion && saved.minChars === 220 && saved.maxChars === 520
    if (legacy || (saved.minChars === 800 && saved.maxChars === 2000)) {
      saved.minChars = DEFAULT_SETTINGS.minChars
      saved.maxChars = DEFAULT_SETTINGS.maxChars
      saved.stream = DEFAULT_SETTINGS.stream
    }
    if ((legacy && saved.maxTokens === 1400) || (!('checkMode' in saved) && saved.maxTokens === 4096)) {
      saved.maxTokens = DEFAULT_SETTINGS.maxTokens
    }
    saveJSON(KEYS.settings, { ...saved, lengthVersion: 2 })
  }
  return sanitize(saved)
}

export const useSettingsStore = create<SettingsStore>((set, get) => ({
  settings: readSettings(),
  saveSettings: () => saveJSON(KEYS.settings, { ...get().settings, lengthVersion: 2 }),

  update: (patch) => {
    const next = sanitize({ ...get().settings, ...patch })
    set({ settings: next })
    get().saveSettings()
  },

  reset: () => {
    set({ settings: { ...DEFAULT_SETTINGS } })
    get().saveSettings()
  },
}))

export const PROVIDER_PRESETS = [
  { label: 'OpenAI', baseUrl: '', model: '' },
  { label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
] as const
