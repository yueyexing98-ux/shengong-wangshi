import PortraitSlot from '../PortraitSlot'
import type { SixStats } from '../../types'
import { fullName } from '../../engine/state'
import {promotionHint} from '../../engine/promotion'
import {progressHint} from '../../engine/progress'
import {originEffect,scrutiny,practiceBenefits} from '../../engine/background'
import { playerTitle,rankDef,fullRank,courtMembers,RANKS } from '../../engine/data/ranks'
import { ORIGIN_BY_ID, TEMPER_BY_ID, AMBITION_BY_ID } from '../../engine/data/origins'
import PlayIcon from './PlayIcon'
import { STATUS_BY_ID } from '../../engine/data/statuses'
import { useGameStore } from '../../stores/game'
import { Bar } from '../ui'

const STAT_LABELS: Array<[keyof SixStats, string]> = [
  ['intelligence', '智商'],
  ['empathy', '情商'],
  ['finance', '财商'],
  ['politics', '权谋'],
  ['craft', '技艺'],
  ['martial', '武艺'],
]

export function PlayerLinks({onBag,close}:{onBag:()=>void;close?:()=>void}){
  const openHub=useGameStore(store=>store.openHub)
  const open=(tab:'roster'|'atlas')=>{if(tab==='roster')close?.();openHub(tab)}
  return <nav className="play-links" aria-label="人物与物品">
    <button type="button" data-cue="leaf" onClick={()=>open('roster')}><PlayIcon name="people"/>人脉</button>
    <button type="button" data-cue="leaf" onClick={onBag}><PlayIcon name="bag"/>背包</button>
    <button type="button" data-cue="leaf" onClick={()=>open('atlas')}><PlayIcon name="book"/>人物志</button>
  </nav>
}

export default function PlayerPanel({ open, onClose, onBag }: { open: boolean; onClose: () => void; onBag:()=>void }) {
  const state = useGameStore((store) => store.state)
  if (!open || !state) return null
  const p = state.player
  const stats = p.stats6
  const affection=state.npcs.find(n=>n.id==='emperor')?.affection
  const active=p.statuses.filter(s=>s.until>state.world.elapsed)
  const statuses=active.map(s=>STATUS_BY_ID[s.id]?.name).filter(Boolean)
  const custody=active.find(s=>s.id==='detained'||s.id==='grounded')
  const injury=active.find(s=>s.id==='injured')
  const left=(until:number)=>Math.ceil((until-state.world.elapsed)/7)

  return (
    <section className="inline-tab-panel player-inline" aria-label="玩家信息">
      <header className="inline-tab-head">
        <div>
          <b>玩家信息</b>
          <span>{playerTitle(p)}</span>
        </div>
        <button className="text-btn" onClick={onClose}>收起</button>
      </header>
      <PlayerLinks close={onClose} onBag={onBag}/>
      <div className="inline-tab-body">
        <div className="player-sections">
        <section className="player-card player-identity">
          <PortraitSlot className="self-portrait" player label="我的肖像"/>
          <div>
            <h3>{fullName(p)}</h3>
            <p>{p.age} 岁 · {p.creation?.originName ?? ORIGIN_BY_ID[p.origin].name}</p>
            <p>{playerTitle(p)} · 常住{p.residence.location}</p>
            <p>现处{state.world.location}</p>
          </div>
        </section>

        <section className="player-card player-assets">
          <h4>当前状态</h4>
          <div className="player-kv">
            <span>银两</span><b>{p.silver}</b>
            <span>晋位值</span><b>{p.merit}</b>
          </div>
          <div className="status-meters">
            <div className="player-stat">
              <span>皇帝好感</span>
              <Bar value={Math.abs(affection??0)} tone={(affection??0)<0?'cinnabar':'jade'}/>
              <b>{affection??'—'}</b>
            </div>
            <div className="player-stat">
              <span>当前恩宠</span><Bar value={p.favor} tone="jade"/><b>{p.favor}</b>
            </div>
            <div className="player-stat">
              <span>嫌疑</span><Bar value={p.suspicion} tone="cinnabar"/><b>{p.suspicion}</b>
            </div>
          </div>
          <p>{scrutiny(p.suspicion)} · 家声 {state.counters.reputation??0} · 产业 {state.counters.shops??0} 处</p>
          {!!statuses.length&&<p>{statuses.join(' · ')}</p>}
          {custody&&<p>{STATUS_BY_ID[custody.id].name}还剩 {left(custody.until)} 周。可在自由行动中写「我递呈申诉」，争取提前解除。</p>}
          {injury&&<p>伤势还需 {left(injury.until)} 周痊愈，可在「自处」中看病。</p>}
          {Number(p.flags.leaveUntil)>state.world.elapsed&&<p>有一次出宫许可，可在本周写下「我凭手书出宫」。</p>}
          {p.pregnancy&&<p>有孕 · {p.flags.pregnancy_announced?'已公开':'暂未公开'}</p>}
          {!!p.children.length&&<p>子女　{p.children.map(child=>child.name).join('、')}</p>}
        </section>

        <section className="player-card player-office">
          <h4>位分与宫务</h4>
          <p>{rankDef(p.rank).name} · 每四周领 {rankDef(p.rank).stipend} 两 · {p.flags.authority?'执掌宫务':p.flags.palaceHost?'一宫主位':'未领宫务印信'}</p>
          <p>{promotionHint(state)}</p>
          <details><summary>查看名额和实绩</summary>
            <p>宫务实绩 {state.counters.palaceFeats??0} 件 · 大功 {state.counters.publicFeats??0} 件 · 皇上信任 {state.npcs.find(n=>n.id==='emperor')?.trust??0}</p>
            <p>满额时晋位值保留，连续候补四周后可协商或评议。迁宫、主位和协理需在内廷理事中另行办理。</p>
            <div className="court-capacity">{RANKS.filter(r=>r.limit).map(r=><span key={r.id} data-full={fullRank(state,r.id)}>{r.name} {courtMembers(state,r.id).length+Number(p.rank===r.id&&!p.statusTitle)} / {r.limit}</span>)}</div>
          </details>
        </section>
        <section className="player-card">
          <h4>个人信息</h4>
          <div className="player-kv">
            <span>天赋</span><b>{p.creation?.talentName ?? TEMPER_BY_ID[p.temper].name}</b>
            <span>技能</span><b>{p.creation?.skillName ?? '—'}</b>
            <span>志向</span><b>{AMBITION_BY_ID[p.ambition].name}</b>
          </div>
          {p.creation&&<details><summary>家世与专长</summary>
            <p>{originEffect(p.creation.originId)}。</p>
            {[practiceBenefits(p.creation.talentId,true),practiceBenefits(p.creation.skillId,false)].filter(Boolean).map((v,i)=><p key={i}>{v}判定 +1</p>)}
            <p>同场最多加 1。</p></details>}
        </section>

        <section className="player-card">
          <h4>属性</h4>
          <div className="player-stats">
            {STAT_LABELS.map(([key, label]) => (
              <div className="player-stat" key={key}>
                <span>{label}</span>
                <Bar value={stats[key]} max={20} tone="jade" />
                <b>{stats[key]}</b>
                <small className="growth-detail">{progressHint(p,key)}</small>
              </div>
            ))}
          </div>
        </section>


      </div>
      </div>
    </section>
  )
}
