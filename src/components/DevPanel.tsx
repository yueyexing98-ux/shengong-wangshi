import { useGameStore } from '../stores/game'
import { ACTIONS } from '../engine/data/actions'
import { EVENTS } from '../engine/data/events'
import { Modal } from './ui'
import { useState } from 'react'
import { selfCheck } from '../lib/selfCheck'

export default function DevPanel() {
  const open = useGameStore((store) => store.showDev)
  const setShowDev = useGameStore((store) => store.setShowDev)
  const state = useGameStore((store) => store.state)
  const devGrant = useGameStore((store) => store.devGrant)
  const devEvent = useGameStore((store) => store.devEvent)
  const devEnding = useGameStore((store) => store.devEnding)
  const exportSave = useGameStore((store) => store.exportSave)
  const [eventId, setEventId] = useState(EVENTS[0]?.id ?? '')
  const [check,record]=useState<ReturnType<typeof selfCheck>>([])

  return (
    <Modal
      open={open}
      title="开发者面板"
      subtitle="调试用：看状态、注入补给、强触发事件。"
      onClose={() => {record([]);setShowDev(false)}}
      wide
    >
      <div className="dev">
        <div className="dev-actions">
          <button className="btn btn-ghost" disabled={!state} onClick={()=>state&&record(selfCheck(state))}>本地自检</button>
          <button className="btn btn-ghost" onClick={devGrant}>注入补给</button>
          <button className="btn btn-ghost" onClick={devEnding}>跳到终局（第 90 周）</button>
          <button className="btn btn-ghost" onClick={exportSave}>导出存档</button>
          <select value={eventId} onChange={(event) => setEventId(event.target.value)}>
            {EVENTS.map((event) => (
              <option key={event.id} value={event.id}>{event.title}</option>
            ))}
          </select>
          <button className="btn btn-ghost" onClick={() => devEvent(eventId)}>强触发事件</button>
        </div>

        {check.length>0&&<div className="health-test">
          <span role="status">{check.filter(x=>x.ok).length} / {check.length} 项通过</span>
          <ul>{check.map(row=><li key={row.name} data-ok={row.ok}>{row.name} · {row.detail}</li>)}</ul>
        </div>}
        <div className="dev-grid">
          <div>
            <h3>状态 JSON</h3>
            <pre className="dev-pre">{state ? JSON.stringify(state, null, 2) : '（无对局）'}</pre>
          </div>
          <div>
            <h3>动作清单</h3>
            <pre className="dev-pre">
              {ACTIONS.map((action) => `${action.id} · ${action.name} · ${action.category}`).join('\n')}
            </pre>
          </div>
        </div>
      </div>
    </Modal>
  )
}
