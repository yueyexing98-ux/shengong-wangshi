/**
 * 种子随机：同一存档 + 同一天 + 同一动作，掷出的骰子必须完全一样。
 * 这样刷新页面、导出再导入，都不会出现「同一回合重掷」的作弊/错乱。
 */

export function hashString(input: string): number {
  let h = 2166136261
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export type Ruling = 'preview' | 'fallback' | import('../types').ModelVerdict
export class Rng {
  readonly checks: import('../types').CheckRecord[] = []
  private state: number

  constructor(seed: string | number, readonly ruling?:Ruling) {
    this.state = typeof seed === 'number' ? seed >>> 0 : hashString(seed)
    if (this.state === 0) this.state = 0x9e3779b9
  }

  /** [0,1) */
  next(): number {
    let t = (this.state += 0x6d2b79f5)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  /** 闭区间整数 [min,max] */
  int(min: number, max: number): number {
    if (max <= min) return min
    return min + Math.floor(this.next() * (max - min + 1))
  }

  chance(probability: number): boolean {
    return this.next() < Math.max(0, Math.min(1, probability))
  }

  pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.next() * list.length)]
  }

  shuffle<T>(list: readonly T[]): T[] {
    const copy = [...list]
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(this.next() * (i + 1))
      ;[copy[i], copy[j]] = [copy[j], copy[i]]
    }
    return copy
  }

  weighted<T>(list: ReadonlyArray<{ item: T; weight: number }>): T | null {
    const total = list.reduce((sum, entry) => sum + Math.max(0, entry.weight), 0)
    if (total <= 0) return null
    let roll = this.next() * total
    for (const entry of list) {
      roll -= Math.max(0, entry.weight)
      if (roll <= 0) return entry.item
    }
    return list[list.length - 1]?.item ?? null
  }
}

/** 每回合独立派生种子：回合号、阶段都参与，重放安全。 */
export function turnSeed(baseSeed: string, turn: number, salt: string): string {
  return `${baseSeed}:${turn}:${salt}`
}
