/** 本地持久化：只负责 JSON 读写与键名。 */

const PREFIX = 'shengong.v1'

export const KEYS = {
  settings: `${PREFIX}.settings`,
  connections: `${PREFIX}.connections`,
  save: `${PREFIX}.save`,
  snapshots: `${PREFIX}.snapshots`,
  readingSize: `${PREFIX}.readingSize`,
  skipGuide: `${PREFIX}.skipGuide`,
  lastIssue: `${PREFIX}.lastIssue`,
} as const

export function loadJSON<T>(key: string, fallback: T): T {
  try {
    if (typeof localStorage === 'undefined') return fallback
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch (err) {
    console.warn('[storage] 读取失败，使用默认值', key, err)
    return fallback
  }
}

export function saveJSON(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch (err) {
    console.warn('[storage] 写入失败', key, err)
    return false
  }
}

export function removeKey(key: string): void {
  try {
    localStorage.removeItem?.(key)
  } catch (err) {
    console.warn('[storage] 删除失败', key, err)
  }
}

let seq = 0
export function makeId(prefix = 'id'): string {
  seq += 1
  return `${prefix}_${Date.now().toString(36)}_${seq.toString(36)}`
}
