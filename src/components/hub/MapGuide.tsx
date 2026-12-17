import {courtNames} from '../../engine/data/ranks'
import { useMemo } from 'react'
import type { GameState } from '../../types'
import { LOCATIONS, type LocationDef } from '../../engine/data/locations'
import { ATLAS, PARENT_SHEET } from '../../engine/data/mapAtlas'
import { ACTION_BY_ID, actionBlockedReason, candidatesFor } from '../../engine/data/actions'
import { ITEM_BY_ID } from '../../engine/data/items'
import { moveStatus } from '../../engine/travel'
import { useGameStore } from '../../stores/game'
import { allEntries, localPage } from '../../story/worldbook'
import PlayIcon from '../play/PlayIcon'

const risks = { safe: '低风险', watch: '注意旁人', danger: '高风险' }

function people(state: GameState, location: LocationDef) {
  return state.npcs.filter(npc => (npc.residence?location.id===npc.residence:location.npcs.includes(npc.id)) && npc.present && npc.alive)
}

interface GuideProps {
  state: GameState
  sheetId: string
  query: string
  search: (value: string) => void
  select: (location: LocationDef) => void
}

export function MapDirectory({ state, sheetId, query, search, select }: GuideProps) {
  const term = query.trim()
  const index = useMemo(() => new Map(allEntries()
    .filter(e => e.enabled && e.locationId && e.content.trim())
    .map(e => [e.locationId, [e.title, e.keys, e.content].join(' ')])), [])
  const groups = new Map<string, LocationDef[]>()
  for (const place of LOCATIONS) {
    const region = PARENT_SHEET[place.id]
    // 默认先列图面上可见的地名。宫城总图展示所属六区，检索时贯穿全图。
    if (!term && !(sheetId === 'palace' ? place.mapId === 'palace' : region === sheetId)) continue
    if (term && ![place.zone, place.name, place.desc, index.get(place.id), ATLAS[region].title, ...people(state, place).flatMap(npc => [npc.name, npc.title]),
      ...(place.mapId === 'palace' ? place.actions.map(id => ACTION_BY_ID[id]?.name) : [])].some(value => value?.includes(term))) continue
    if (!groups.has(place.zone)) groups.set(place.zone, [])
    groups.get(place.zone)!.push(place)
  }
  return (
    <aside className="map-directory" aria-label="地点目录">
      <div className="map-search">
        <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
          <circle cx="10" cy="10" r="7" /><path d="M15 15L21 21" />
        </svg>
        <input type="search" value={query} placeholder="搜索地点、习俗、人物或行动" aria-label="查找地点"
          onChange={event => search(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing && groups.size) select([...groups.values()][0][0])
          }} />
      </div>
      <div className="map-index" key={sheetId + term}>
        {groups.size === 0 && <p>没找到这个地方，试试地名里的几个字。</p>}
        {[...groups].map(([zone, places]) => (
          <section key={zone}>
            <h4>{zone === ATLAS[sheetId].title ? (sheetId === 'hills' ? '沿河沿海' : zone) : zone}</h4>
            <div>
              {places.map(place => (
                <button type="button" key={place.id} aria-current={state.world.locationId === place.id ? 'location' : undefined}
                  onClick={() => select(place)}>{place.name}</button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </aside>
  )
}

export function MapDetails({ state, place, back, turnPage }: {
  state: GameState
  place: LocationDef
  back: () => void
  turnPage: (sheet: string) => void
}) {
  const travelTo = useGameStore(store => store.travelTo)
  const requestAction = useGameStore(store => store.requestAction)
  const closeHub = useGameStore(store => store.closeHub)
  const busy = useGameStore(store => store.busy || store.streaming)
  const current = state.world.locationId === place.id
  const outside = place.mapId === 'outside'
  const local = localPage(place.id)
  const residents = people(state, place)
  const travel = moveStatus(state)
  const unavailable = current ? '当前所在' : outside ? place.note ?? '需要出宫许可'
    : !place.unlocked ? place.note ?? '尚未开放' : travel.reason
  return (
    <aside className="map-popover" aria-label={place.name + '地点'} aria-live="polite">
      <header>
        <h3>{place.name}</h3>
        <span>{place.zone !== ATLAS[PARENT_SHEET[place.id]].title && place.zone + ' · '}<em className={place.risk}>{risks[place.risk]}</em></span>
        <button onClick={back}><PlayIcon name="book" />目录</button>
      </header>
      <div className="map-intro" tabIndex={0} aria-label={place.name+"介绍和行动"}>
        <p>{place.id==='kunninggong'&&state.player.flags.empress_seat_open&&state.player.rank!=='huanghou'?'皇后交印后，正殿暂时空着。六宫的月账仍送到东厢。':courtNames(state,place.desc)}</p>
        {residents.length > 0 && <div className="map-people"><PlayIcon name="people" />{residents.map(npc => npc.title).join('、')}</div>}
        {!current && place.actions.length > 0 && !outside && (
          <p>到达后可以做 · {place.actions.map(id => ACTION_BY_ID[id]?.name).join('、')}</p>
        )}
        {current && place.actions.length > 0 && !outside && (
          <div className="map-actions">
            {place.actions.map(id => {
              const action = ACTION_BY_ID[id]
              if (!action) return null
              const reason = state.pendingEvent ? '请先处理当前事件' : actionBlockedReason(state, action)
                ?? (action.target && !candidatesFor(state, action.target).length ? '暂无合适的人选' : null)
                ?? (action.needsItem && !state.player.items.some(stack => (ITEM_BY_ID[stack.id]?.gift ?? 0) > 0) ? '暂无合适的赠礼' : null)
              return (
                <button key={id} className="hub-btn" disabled={!!reason || busy || !!state.ending || !place.unlocked}
                  title={reason ?? action.blurb} onClick={() => { closeHub(); void requestAction(id) }}>
                  {action.name}{reason && <small>{reason}</small>}
                </button>
              )
            })}
          </div>
        )}
        {local && <details key={place.id} className="map-lore"><summary>更多介绍</summary><p>{courtNames(state,local.content)}</p></details>}
      </div>
      <div className="map-popover-foot">
        {place.id === 'zijincheng' ? <button className="hub-btn is-primary" onClick={() => turnPage("palace")}>查看昭明城地图</button> :
          <button className={unavailable?'hub-btn':'hub-btn is-primary'} disabled={!!unavailable || busy}
            aria-label={unavailable ?? '前往' + place.name} aria-describedby={!unavailable?'move-cost':undefined}
            onClick={() => travelTo(place.id)}>{unavailable ?? '前往' + place.name}</button>}
        {place.id === 'wumen' && <button className="map-through" onClick={() => turnPage('city')}>查看镜京地图 <PlayIcon name="forward" /></button>}
        {!unavailable && <small id="move-cost">用 1 次移动机会，不占行动</small>}
      </div>
    </aside>
  )
}
