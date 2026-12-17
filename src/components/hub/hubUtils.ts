import type { NpcState } from '../../types'

export function favorLabel(value: number): string {
  if (value >= 85) return '专宠'
  if (value >= 70) return '盛宠'
  if (value >= 50) return '得宠'
  if (value >= 30) return '平平'
  if (value >= 15) return '稀薄'
  return '冷落'
}

export function fameLabel(value: number): string {
  if (value >= 80) return '众望所归'
  if (value >= 60) return '有口皆碑'
  if (value >= 40) return '平平'
  if (value >= 20) return '微词'
  return '无名'
}

export function moralityLabel(net: number): string {
  if (net >= 61) return '菩萨心肠'
  if (net >= 21) return '心存善念'
  if (net >= -20) return '亦正亦邪'
  if (net >= -60) return '心狠手辣'
  return '恶贯满盈'
}

export function familyLabel(value: number): string {
  if (value >= 90) return '钟鸣鼎食'
  if (value >= 75) return '勋贵'
  if (value >= 60) return '世家'
  if (value >= 45) return '官宦'
  if (value >= 30) return '书香'
  if (value >= 15) return '末流'
  return '寒门'
}

export function relationLabel(affection: number): string {
  if (affection >= 70) return '交心'
  if (affection >= 40) return '亲近'
  if (affection >= 10) return '有交情'
  if (affection > -10) return '面上客气'
  if (affection > -40) return '心存芥蒂'
  if (affection > -70) return '敌意明显'
  return '恨之入骨'
}

export function roleLabel(npc: NpcState): string {
  switch (npc.role) {
    case 'emperor':
      return '陛下'
    case 'dowager':
      return '太后'
    case 'empress':
      return '皇后'
    case 'consort':
      return '妃嫔'
    case 'eunuch':
      return '宫人'
    case 'guard':
      return '侍卫'
    case 'doctor':
      return '太医'
    case 'outside':return npc.title
    case 'family':
      return '娘家'
  }
}

export function roleGroup(npc: NpcState): 'palace' | 'staff' | 'outside' {
  if (npc.role === 'eunuch' || npc.role === 'guard' || npc.role === 'doctor') return 'staff'
  if (npc.role === 'family'||npc.role==='outside') return 'outside'
  return 'palace'
}
