import {witnessed} from '../../engine/society'
import {roleOf} from '../../engine/life'
import {CharacterArt} from '../CharacterArt'
import PortraitSlot from '../PortraitSlot'
import { useMemo, useState } from 'react'
import type { GameState, NpcState } from '../../types'
import { rankDef } from '../../engine/data/ranks'
import { npcText } from '../../engine/data/npcs'
import { whisperStatus } from '../../engine/whisper'
import { useGameStore } from '../../stores/game'
import { Chip, Seal } from '../ui'
import { relationLabel, roleGroup, roleLabel } from './hubUtils'

type Filter = 'all' | 'palace' | 'staff' | 'outside'

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'palace', label: '六宫' },
  { id: 'staff', label: '宫人' },
  { id: 'outside', label: '宫外' },
]

function AffectionBar({ value }: { value: number }) {
  const left = value >= 0 ? 50 : 50 + value / 2
  const width = Math.abs(value) / 2
  return (
    <span className="hub-relbar">
      <i className="hub-relbar-mid" />
      <i className={`hub-relbar-fill ${value >= 0 ? 'pos' : 'neg'}`} style={{ left: `${left}%`, width: `${width}%` }} />
    </span>
  )
}

export default function RosterView({ state }: { state: GameState }) {
  const [filter, setFilter] = useState<Filter>('all')
  const requestAction = useGameStore((store) => store.requestAction)
  const closeHub = useGameStore((store) => store.closeHub)
  const selectHubNpc = useGameStore((store) => store.selectHubNpc)
  const openWhisper = useGameStore((store) => store.openWhisper)
  const storedNpcId = useGameStore((store) => store.hubNpcId)
  const [detailId, setDetailId] = useState<string | null>(storedNpcId)

  const list = useMemo(() => {
    const order: Record<string, number> = {
      emperor: 0,
      dowager: 1,
      empress: 2,
      consort: 3,
      eunuch: 4,
      guard: 5,
      doctor: 6,
      family: 7,
    }
    return state.npcs
      .filter((npc) => npc.alive && npc.present && npc.met && (filter === 'all' || roleGroup(npc) === filter))
      .sort((a, b) => (order[a.role] ?? 9) - (order[b.role] ?? 9) || b.affection - a.affection)
  }, [state.npcs, filter])

  const detail = detailId ? state.npcs.find((npc) => npc.id === detailId) : undefined

  const run = (actionId: string, npcId?: string) => {
    closeHub()
    void requestAction(actionId, npcId)
  }

  return (
    <div className="roster-view">
      {detail ? (
        <div className="roster-detail">
          <div className="roster-detail-bar">
            <button className="hub-btn" onClick={() => setDetailId(null)}>← 返回人脉</button>
            <span>{detail.met ? detail.title : '尚未相识'}</span>
          </div>
          <NpcProfile
            npc={detail}
            state={state}
            onAction={run}
            onWhisper={() => openWhisper(detail.id)}
          />
        </div>
      ) : (
        <aside className="roster-list">
          <div className="roster-filter">
            {FILTERS.map((entry) => (
              <button
                key={entry.id}
                className={filter === entry.id ? 'is-active' : ''}
                onClick={() => setFilter(entry.id)}
              >
                {entry.label}
              </button>
            ))}
          </div>
          <div className="roster-scroll">
            {list.length === 0 && (
              <p className="hub-empty">还没结识谁。不妨先去请安，或在「日常」里回一封来信。</p>
            )}
            {list.map((npc) => (
              <button
                key={npc.id}
                className="roster-person"
                onClick={() => {
                  setDetailId(npc.id)
                  selectHubNpc(npc.id)
                }}
              >
                <Seal char={npc.met ? npc.title.slice(0, 1) : '?'} small tone={npc.met ? 'cinnabar' : 'gold'} />
                <span className="roster-person-main">
                  <span className="roster-person-top">
                    <b>{npc.met ? npc.title : '尚未相识'}</b>
                    <em className={npc.affection >= 10 ? 'warm' : npc.affection <= -20 ? 'cold' : ''}>
                      {npc.met ? relationLabel(npc.affection) : roleLabel(npc)}
                    </em>
                  </span>
                  <span className="roster-person-sub">
                    {npc.met ? `${npc.name} · ${roleLabel(npc)}` : `${roleLabel(npc)} · 尚未见面`}
                  </span>
                  {npc.met && <AffectionBar value={npc.affection} />}
                </span>
              </button>
            ))}
          </div>
        </aside>
      )}
    </div>
  )
}

function NpcProfile({
  npc,
  state,
  onAction,
  onWhisper,
}: {
  npc: NpcState
  state: GameState
  onAction: (actionId: string, npcId?: string) => void
  onWhisper: () => void
}) {
  const {description,extra} = npcText(npc)
  const known = npc.met
  const secretUnlocked = known && npc.trust >= 30
  const whisper = whisperStatus(state, npc.id)

  const actions: Array<{ label: string; onClick: () => void; disabled?: boolean; title?: string; primary?: boolean }> = []
  if (known) {
    if(npc.role==='outside'){
      actions.push({label:'联系对方',onClick:()=>onAction('correspond',npc.id),primary:true})
    }else if (npc.role === 'emperor') {
      actions.push({ label: '求见', onClick: () => onAction('plead'), primary: true })
      actions.push({ label: '送礼', onClick: () => onAction('gift', npc.id) })
    } else if (npc.role === 'dowager' || npc.role === 'empress') {
      actions.push({ label: '请安', onClick: () => onAction('greet', npc.id), primary: true })
      actions.push({ label: '送礼', onClick: () => onAction('gift', npc.id) })
    } else if (npc.role === 'consort') {
      actions.push({ label: '拜访', onClick: () => onAction('visit', npc.id), primary: true })
      actions.push({ label: '送礼', onClick: () => onAction('gift', npc.id) })
      actions.push({ label: '陷害对手', onClick: () => onAction('plot', npc.id) })
    } else if (npc.role === 'guard' || npc.role === 'doctor') {
      actions.push({ label: '送礼', onClick: () => onAction('gift', npc.id), primary: true })
      actions.push({ label: '密会', onClick: () => onAction('secret', npc.id) })
    } else if (npc.role === 'eunuch') {
      actions.push({ label: '打点', onClick: () => onAction('bribe'), primary: true })
      actions.push({ label: '送礼', onClick: () => onAction('gift', npc.id) })
    } else {
      actions.push({ label: '送礼', onClick: () => onAction('gift', npc.id), primary: true })
    }
  }

  return (
    <article className={`npc-profile ${known ? '' : 'is-unknown'}`}>
      <header className="npc-head">
        <div className="npc-portrait">
          {known&&!npc.dynamic?<CharacterArt key={npc.id} role={roleOf(npc.id)} name={npc.name}/>:<PortraitSlot className="roster-portrait" label={npc.dynamic?"暂未留像":"尚未相识"}/>}
        </div>
        <div className="npc-id">
          <h3>{known ? npc.title : '尚未相识'}</h3>
          <p>
            {known ? `${npc.name} · ${npc.age}岁 · ${roleLabel(npc)}` : `${roleLabel(npc)} · 尚未见面`}
            {npc.rank ? ` · ${rankDef(npc.rank).name}` : ''}
          </p>
          <div className="npc-tags">
            {(known ? npc.tags : ['未识', '传闻']).map((tag) => (
              <Chip key={tag}>{tag}</Chip>
            ))}
          </div>
        </div>
      </header>

      {known ? (
        <>
          <div className="npc-bars">
            <div className="npc-bar-row">
              <span>好感</span>
              <AffectionBar value={npc.affection} />
              <b className={npc.affection < 0 ? 'cold' : ''}>{npc.affection > 0 ? '+' : ''}{npc.affection}</b>
            </div>
            {npc.role!=='outside'&&<div className="npc-bar-row">
              <span>势力</span>
              <span className="hub-bar"><i style={{ width: `${npc.power}%` }} /></span>
              <b>{npc.power}</b>
            </div>}
            <div className="npc-bar-row">
              <span>信任</span>
              <span className="hub-bar"><i style={{ width: `${npc.trust}%` }} /></span>
              <b>{npc.trust}</b>
            </div>
            {npc.role === 'consort' && (
              <div className="npc-bar-row">
                <span>恩宠</span>
                <span className="hub-bar is-red"><i style={{ width: `${npc.favor}%` }} /></span>
                <b>{npc.favor}</b>
              </div>
            )}
            {npc.role === 'emperor' && (
              <div className="npc-bar-row">
                <span>情分</span>
                <span className="hub-bar is-red"><i style={{ width: `${Math.max(0, npc.affection)}%` }} /></span>
                <b>{npc.affection}</b>
              </div>
            )}
          </div>

          <div className="npc-block">
            <h4>性情与好恶</h4>
            <p className="npc-desc">{description}</p>
            {witnessed(state,roleOf(npc.id)).map((line,i)=><p key={i} className="npc-desc">{line}</p>)}
            {state.player.flags['severed_'+npc.id]&&<p>已断绝往来</p>}
            {extra && npc.role!=='outside' && (
              <div className="npc-taste">
                <span>喜欢：{extra.likes.join('、')}</span>
                <span>忌讳：{extra.dislikes.join('、')}</span>
              </div>
            )}          </div>

          {npc.role==='outside'?<div className="npc-block">
            <h4>近况</h4>
            <p>{state.chronicle?.contacts[Number(npc.id.slice(6))]?.standing?.replace('通书相识','通过通信认识')??'通过通信认识'}</p>
          </div>:<div className="npc-block">
            <h4>秘密</h4>
            <p className={`npc-secret ${secretUnlocked ? '' : 'is-locked'}`}>
              {secretUnlocked ? extra?.secret ?? '还没听说。' : '交情未到，这话还不肯说。信任达到 30 后可查看。'}
            </p>
          </div>}

          <div className="npc-block">
            <h4>履历</h4>
            <ul className="npc-timeline">
              {(extra?.timeline ?? ['尚无履历']).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>

          <div className="npc-block">
            <h4>关系网</h4>
            <p className="npc-relation">{extra?.relation ?? '关系尚不明朗。'}</p>
          </div>

          <div className="npc-actions">
            <button
              className="hub-btn is-primary"
              onClick={onWhisper}
              disabled={Boolean(whisper.reason) || state.pendingEvent !== null}
              title={whisper.reason ?? '私聊'}
            >
              私聊{whisper.reason ? '' : ` · 本周还剩 ${whisper.leftToday} 次`}
            </button>
            {actions.map((action) => (
              <button
                key={action.label}
                className={`hub-btn ${action.primary ? 'is-primary' : ''}`}
                onClick={action.onClick}
                disabled={action.disabled || state.pendingEvent !== null}
                title={action.title}
              >
                {action.label}
              </button>
            ))}
          </div>
        </>
      ) : (
        <div className="npc-unknown">
          <p>你们还不相识。</p>
          <p>等见了面、通了信，再来翻这一页。</p>
        </div>
      )}
    </article>
  )
}
