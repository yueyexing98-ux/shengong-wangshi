import type { GameState, NpcState } from '../types'
import { SectionTitle, Chip } from './ui'

const ROLE_ORDER: Record<string, number> = {
  emperor: 0,
  dowager: 1,
  empress: 2,
  consort: 3,
  eunuch: 4,
  guard: 5,
  doctor: 6,
  family: 7,
}

function affectionLabel(value: number): string {
  if (value >= 70) return '交心'
  if (value >= 40) return '亲近'
  if (value >= 10) return '有交情'
  if (value > -10) return '面上客气'
  if (value > -40) return '心存芥蒂'
  if (value > -70) return '敌意明显'
  return '恨之入骨'
}

function RelationRow({ npc }: { npc: NpcState }) {
  const unknown = !npc.met
  const percent = Math.max(0, Math.min(100, 50 + npc.affection / 2))
  return (
    <div className="rel-row" title={unknown ? '尚未相识' : npc.description}>
      <span className="rel-seal">{unknown ? '？' : npc.title.slice(0, 1)}</span>
      <div className="rel-main">
        <div className="rel-top">
          <span className="rel-title">{unknown ? '尚未相识' : npc.title}</span>
          {npc.role === 'consort' && <span className="rel-favor">恩宠 {npc.favor}</span>}
          <span className={`rel-aff ${npc.affection >= 10 ? 'warm' : npc.affection <= -20 ? 'cold' : ''}`}>
            {unknown ? '—' : affectionLabel(npc.affection)}
          </span>
        </div>
        <div className="rel-bar">
          <span className="rel-mid" />
          <span className={`rel-fill ${npc.affection >= 0 ? 'pos' : 'neg'}`} style={{ left: `${Math.min(50, percent)}%`, width: `${Math.abs(percent - 50)}%` }} />
        </div>
        {!unknown && npc.tags.length > 0 && (
          <div className="rel-tags">
            {npc.tags.slice(0, 2).map((tag) => (
              <span key={tag}>{tag}</span>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

export default function RelationPanel({ state }: { state: GameState }) {
  const npcs = state.npcs
    .filter((npc) => npc.alive && npc.present)
    .sort((a, b) => (ROLE_ORDER[a.role] ?? 9) - (ROLE_ORDER[b.role] ?? 9) || b.affection - a.affection)

  const emperor = npcs.find((npc) => npc.id === 'emperor')
  const others = npcs.filter((npc) => npc.id !== 'emperor')

  return (
    <div className="panel relation-panel">
      <SectionTitle extra="六宫">人物</SectionTitle>
      {emperor && (
        <div className="rel-emperor">
          <div className="rel-emperor-top">
            <span className="rel-title">陛下</span>
            <Chip tone="gold">好感 {emperor.affection}</Chip>
          </div>
          <p>{emperor.description}</p>
        </div>
      )}
      <div className="rel-list">
        {others.map((npc) => (
          <RelationRow key={npc.id} npc={npc} />
        ))}
      </div>
    </div>
  )
}
