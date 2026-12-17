import { useState } from 'react'
import type { NpcState } from '../types'
import { ACTION_BY_ID, candidatesFor, previewPlan } from '../engine/data/actions'
import { ITEM_BY_ID } from '../engine/data/items'
import { useSettingsStore } from '../stores/settings'
import { useGameStore } from '../stores/game'
import { Modal, Seal } from './ui'

export default function PickerModal() {
  const picker = useGameStore((store) => store.picker)
  const ai=useSettingsStore(s=>s.settings.checkMode==='ai')
  const state = useGameStore((store) => store.state)
  const setPicker = useGameStore((store) => store.setPicker)
  const confirmPicker = useGameStore((store) => store.confirmPicker)
  const [pick, setPick] = useState<{source:typeof picker; id:string}>()

  if (!picker || !state) return null
  const def = ACTION_BY_ID[picker.actionId]
  if (!def) return null

  const back=()=>setPicker(null)
  if (picker.mode === 'item') {
    const items = state.player.items.filter((stack) => stack.qty > 0 && (ITEM_BY_ID[stack.id]?.gift ?? 0) > 0)
    return (
      <Modal
        open
        title="送什么"
        subtitle={`挑一样东西，送给${state.npcs.find((npc) => npc.id === picker.targetId)?.title ?? '对方'}。`}
        onClose={back} onBack={back}
      >
        <div className="picker-list">
          {items.map((stack) => {
            const item = ITEM_BY_ID[stack.id]
            if (!item) return null
            return (
              <button key={stack.id} className="picker-row" onClick={() => void confirmPicker(undefined, stack.id)}>
                <Seal char={item.name.slice(0, 1)} tone="gold" small />
                <span className="picker-main">
                  <span className="picker-name">{item.name} ×{stack.qty}</span>
                  <span className="picker-desc">{item.desc}</span>
                </span>
                <span className="picker-value">好感 +{item.gift}</span>
              </button>
            )
          })}
          {items.length === 0 && <p className="empty-note">你目前没有可赠送的物品。</p>}
        </div>
      </Modal>
    )
  }

  const candidates = candidatesFor(state, def.target ?? 'npc')
  const person = candidates.find(n=>pick?.source===picker && pick.id===n.id)
  const chance = person && previewPlan(state,def,person)
  return (
    <Modal
      open
      title={def.name}
      subtitle={def.blurb}
      onClose={back} onBack={back}
      footer={person && <div className="target-confirm">
        <span>{person.title}{chance && <strong>{ai?'AI 判定':'成功率 '+chance.chance+'%'}</strong>}</span>
        <button className="btn btn-primary" onClick={()=>void confirmPicker(person.id)}>执行</button>
      </div>}
    >
      <TargetList candidates={candidates} selected={person?.id} select={id=>{
        if(previewPlan(state,def,candidates.find(n=>n.id===id)))setPick({source:picker,id})
        else void confirmPicker(id)
      }}/>
    </Modal>
  )
}

export function TargetList({candidates,selected,select}:{candidates:NpcState[];selected?:string;select:(id:string)=>void}) {
  return <div className="picker-list" aria-label="选择人物">
        {candidates.map(npc=>(
          <button key={npc.id} className="picker-row" aria-pressed={selected===npc.id} onClick={() => select(npc.id)}>
            <Seal char={npc.title.slice(0, 1)} small />
            <span className="picker-main">
              <span className="picker-name">
                {npc.title}
                <em>{npc.name}</em>
              </span>
              <span className="picker-desc">
                {npc.tags.slice(0, 3).join(' · ') || '宫里的人'}
              </span>
            </span>
            <span className="picker-value">
              好感 {npc.affection > 0 ? '+' : ''}{npc.affection}
              {npc.role === 'consort' ? ` · 恩宠 ${npc.favor}` : ''}
            </span>
          </button>
        ))}
        {candidates.length === 0 && <p className="empty-note">当前没有合适的人选。</p>}
      </div>
}
