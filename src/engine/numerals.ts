const CN_NUM = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十']

export function cnNumber(value: number): string {
  if (value <= 10) return CN_NUM[value] ?? String(value)
  if (value < 20) return `十${CN_NUM[value - 10]}`
  const tens = Math.floor(value / 10)
  const ones = value % 10
  return `${CN_NUM[tens]}十${ones === 0 ? '' : CN_NUM[ones]}`
}
