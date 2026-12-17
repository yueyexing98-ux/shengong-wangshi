/** 全局平衡与规则常数。想调难度，先动这里。 */

import type { Difficulty } from '../../types'

export const BAL = {
  /** 一局：90 周，630 天 */
  arcDays: 630,
  arcWeeks: 90,

  /** 每四周发一次月例 */
  stipendEveryDays: 28,

  /** 怀孕：按游戏性压缩为两个月 */
  pregnancy: {
    durationDays: 60,
    announceDay: 20,
  },

  /** 私情 */
  secret: {
    heatDecay: 1,
    endingAt: 100,
  },

} as const

export const DIFFICULTY: Record<Difficulty, number> = {
  easy: 30,
  normal: 45,
  hard: 60,
  extreme: 75,
}

export function clamp(value: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, Math.round(value)))
}

/** 位分级数：答应 1 → 皇后 8。放在 balance 里避免循环引用。 */
export const RANK_LEVEL: Record<string, number> = {
  daying: 1,
  changzai: 2,
  guiren: 3,
  pin: 4,
  fei: 5,
  guifei: 6,
  huangguifei: 7,
  huanghou: 8,
}
