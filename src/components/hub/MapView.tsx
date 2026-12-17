import { useLayoutEffect, useRef, useState } from 'react'
import {cue} from '../../sound'
import type { GameState } from '../../types'
import { LOCATION_BY_ID, type LocationDef } from '../../engine/data/locations'
import { ATLAS, ancestry, entrance, PARENT_SHEET, currentMarker } from '../../engine/data/mapAtlas'
import { MOVES_PER_WEEK, moveStatus } from '../../engine/travel'
import PlayIcon from '../play/PlayIcon'
import { mapLabels } from './mapLabels'
import { MapDetails, MapDirectory } from './MapGuide'
import './map.css'

const sheets = import.meta.glob<string>('../../assets/maps/*.webp', { eager: true, import: 'default' })

export default function MapView({ state }: { state: GameState }) {
  const current = LOCATION_BY_ID[state.world.locationId]
  const [sheetId, setSheetId] = useState(current?.mapId === 'outside' ? PARENT_SHEET[current.id] : 'palace')
  const sheet = ATLAS[sheetId]
  const parents = ancestry(sheetId)
  const [loaded, setLoaded] = useState('')
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [query, search] = useState('')
  const [size, setSize] = useState({ clientWidth: 1, clientHeight: 1 })
  const width = Math.max(1, Math.floor(Math.min(size.clientWidth, size.clientHeight * 1.5)))
  const viewportRef = useRef<HTMLDivElement>(null)
  const selected = selectedId ? LOCATION_BY_ID[selectedId] : undefined
  const labels = mapLabels(sheetId, width, size, currentMarker(sheetId, state.world.locationId), selectedId)

  useLayoutEffect(() => {
    const node = viewportRef.current!
    const resize = () => setSize({ clientWidth: node.clientWidth, clientHeight: node.clientHeight })
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const navigate = (next: string, keepSearch = false) => {
    if (failed && next === sheetId) setAttempt(value => value + 1)
    setSheetId(next)
    setFailed(false)
    if (!keepSearch) search('')
    setSelectedId(null)
  }

  const focus = (place: LocationDef) => {
    const next = PARENT_SHEET[place.id]
    const point = ATLAS[next]?.points.find(([id]) => id === place.id)
    if (!point) return
    if (next !== sheetId) {
      navigate(next, true)
    }
    setSelectedId(place.id)
  }

  const inspect = (id: string) => {
    const next = entrance(id)
    if (next) { cue('leaf'); navigate(next); return }
    cue('jade')
    if (labels.some(label => label.id === id && label.hidden)) focus(LOCATION_BY_ID[id])
    else setSelectedId(id)
  }

  return (
    <div className="map-view" data-detail={!!selected}>
      <nav className="map-path" aria-label="地图路径">
        {parents.map(id => <button key={id} className={id===parents.at(-1)?'map-back':undefined} onClick={() => inspect(id)} aria-label={"返回"+ATLAS[id].title}>
          {ATLAS[id].title}<PlayIcon name="forward" />
        </button>)}
        <select aria-label="切换分区" value={sheetId} onChange={event => inspect(event.target.value)}>
          {Object.entries(ATLAS).sort(([a],[b]) => ancestry(a).length - ancestry(b).length).map(([id, page]) =>
            <option key={id} value={id}>{page.title}</option>)}
        </select>
        <small>点击地名查看，点击上方路径返回</small>
      </nav>
      <div className="map-canvas">
        <div className="map-viewport" ref={viewportRef}>
          <div style={{ width }}>
            <div className="map-stage" data-sheet={sheetId} key={sheetId + attempt}>
              <img decoding="async" draggable={false} src={sheets[`../../assets/maps/${sheetId}.webp`]} alt={sheet.title}
                onLoad={() => setLoaded(sheetId)} onError={() => { setLoaded(''); setFailed(true) }} />
              {loaded === sheetId && sheet.points.map(([id, , , left, top, right, bottom]) => (
                <span key={'building-' + id} data-spot={id} className="map-building" aria-hidden="true"
                  title={ATLAS[id]?.title ?? LOCATION_BY_ID[id].name}
                  style={{ left: left + '%', top: top + '%', width: right - left + '%', height: bottom - top + '%' }}
                  onClick={() => inspect(id)} />
              ))}
              {loaded === sheetId && labels.map(({ id, name, here, hidden, compact, style }) => (
                <button key={id} className={`map-hotspot${compact ? ' is-compact' : ''}${entrance(id) ? ' is-region' : ''}`}
                  data-spot={id} hidden={hidden} aria-label={name} aria-current={here ? 'location' : undefined}
                  aria-pressed={selectedId === id} style={style}
                  onClick={() => inspect(id)}>
                  {here && <PlayIcon name="pin" />}{name}{entrance(id) && <PlayIcon name="forward" />}
                </button>
              ))}
              {sheetId === 'palace' && loaded === sheetId &&
                <button className="map-gate" onClick={() => inspect('city')} aria-label="查看镜京地图">
                  <span>查看镜京 <PlayIcon name="forward" /></span>
                </button>}
            </div>
          </div>
          {loaded !== sheetId && (failed
            ? <button className="map-loading hub-btn" onPointerDown={event => event.stopPropagation()}
                onClick={() => { setFailed(false); setAttempt(value => value + 1) }}>底图加载失败，点击重试</button>
            : <span className="map-loading">正在加载地图…</span>)}
        </div>

        <div className="map-tools">
          <button className="map-locate" aria-label="当前位置" disabled={!current} onClick={() => focus(current)}>
            <PlayIcon name="pin" />{current?.name ?? '当前位置'}
          </button>
          <span>本周剩余移动 <b>{moveStatus(state).left} / {MOVES_PER_WEEK}</b></span>
        </div>
      </div>
      {selected ? <MapDetails key={selected.id} state={state} place={selected}
        back={() => setSelectedId(null)} turnPage={inspect} /> :
        <MapDirectory state={state} sheetId={sheetId} query={query} search={search} select={focus} />}
    </div>
  )
}
