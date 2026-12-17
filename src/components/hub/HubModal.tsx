import { dateLabel } from '../../engine/state'
import { useGameStore } from '../../stores/game'
import { Modal } from '../ui'
import ArchivePanel from './ArchivePanel'
import RosterView from './RosterView'
import MapView from './MapView'
import WhisperView from './WhisperView'
import StoryView from './StoryView'
import './hub.css'

const titles = {roster:'认识的人',atlas:'人物志',map:'地图',memory:'长期记忆',director:'剧情导演'}
const people = [['roster','人脉','人'],['atlas','人物志','志']] as const

export default function HubModal() {
  const open = useGameStore((store) => store.hubOpen)
  const tab = useGameStore((store) => store.hubTab)
  const state = useGameStore((store) => store.state)
  const closeHub = useGameStore((store) => store.closeHub)
  const setHubTab = useGameStore((store) => store.setHubTab)
  const whisperNpcId = useGameStore((store) => store.whisperNpcId)

  if (!state) return null
  const p = state.player
  const known = state.npcs.filter((npc) => npc.alive && npc.present && npc.met).length
  const whisperNpc = whisperNpcId ? state.npcs.find((npc) => npc.id === whisperNpcId) : null

  const showPeople = !whisperNpc && (tab === 'roster' || tab === 'atlas')

  return (
    <Modal
      open={open}
      title={whisperNpc ? "私聊" : titles[tab]}
      subtitle={whisperNpc ? whisperNpc.title : dateLabel(state.world)}
      onClose={() => closeHub()}
      wide
      className={tab === 'map' && !whisperNpc ? 'hub-modal has-map' : 'hub-modal'}
      footer={tab === 'map' && !whisperNpc ? null :
        <div className="hub-foot">
          <span>{dateLabel(state.world)} · {state.world.location}</span>
          <span>银两 {p.silver}</span>
        </div>
      }
    >
      <div className="hub">
        {showPeople && <nav className="hub-nav" aria-label="人物">
          <div className="hub-nav-group">
            {people.map(([id,label,glyph])=>(
              <button key={id} aria-label={label} aria-pressed={tab===id}
                className={'hub-nav-item'+(tab===id?' is-active':'')} onClick={()=>setHubTab(id)}>
                <span className="hub-nav-glyph" aria-hidden="true">{glyph}</span>
                {label}{id==='roster'&&<em>{known}</em>}
              </button>
            ))}
          </div>
        </nav>}

        <section className="hub-content">
          {whisperNpcId ? (
            <WhisperView state={state} npcId={whisperNpcId} />
          ) : (
            <>
              {tab==='atlas'&&<ArchivePanel state={state}/>}
              {tab === 'roster' && <RosterView state={state} />}
              {tab === 'map' && <MapView state={state} />}
              {(tab === 'memory' || tab === 'director') && <StoryView key={tab} state={state} tab={tab} />}
            </>
          )}
        </section>
      </div>
    </Modal>
  )
}
