import { useMemo, useSyncExternalStore } from 'react'
import { useGameStore } from '../stores/game'
import { readSave } from '../lib/saveAdapter'
import { dateLabel } from '../engine/state'
import { playerTitle } from '../engine/data/ranks'
import { useSettingsStore, isApiReady } from '../stores/settings'
import {ListenButton} from '../components/SoundPanel'
import FullscreenButton from '../components/FullscreenButton'
import GateScenery from './GateScenery'
import './menu.css'

import PlayIcon from '../components/play/PlayIcon'
import {Seal} from '../components/ui'
const symbols = { 玩法: 'book', 结局: 'scroll', 设置: 'settings' } as const

const portraitQuery = '(orientation:portrait),(max-width:559px)'
const shortQuery = '(max-height:650px) and (max-width:1024px)'
function menuLayout() {
  return matchMedia(portraitQuery).matches ? 'portrait' : matchMedia(shortQuery).matches ? 'short' : 'desktop'
}
function subscribeCover(change: () => void) {
  const queries = [matchMedia(portraitQuery), matchMedia(shortQuery)]
  queries.forEach(media=>media.addEventListener('change', change))
  return () => queries.forEach(media=>media.removeEventListener('change', change))
}

function Title({cover = false}: {cover?: boolean}) {
  return <h1 className={cover ? 'menu-title cover-title' : 'menu-title scroll-title'} aria-label="深宫往事">
    <span>深宫往事</span><Seal char="大晞" small />
  </h1>
}

export default function MainMenu() {
  const layout = useSyncExternalStore(subscribeCover, menuLayout, () => 'desktop')
  const onCover = layout !== 'desktop'
  const continueGame = useGameStore((store) => store.continueGame)
  const current = useGameStore((store) => store.state)
  const openSettings = useGameStore((store) => store.openSettings)
  const setShowHelp = useGameStore((store) => store.setShowHelp)
  const openEndings = useGameStore((store) => store.openEndings)
  const hasSave = useGameStore((store) => store.hasSave)
  const ready = useSettingsStore((store) => isApiReady(store.settings))
  const save = useMemo(() => (hasSave ? readSave() : null), [hasSave, current])
  const actions = { 玩法: () => setShowHelp(true), 结局: () => openEndings(true), 设置: () => openSettings(true) }

  return (
    <main className="menu screen">
      <GateScenery portrait={layout==='portrait'} />
      {onCover && <Title cover />}
      <div className="menu-inner">
        <header>
          <div className="menu-era">大晞 · 承曜七年 · 春</div>
          {!onCover && <Title />}
          <div className="menu-subtitle">一卷宫闱事，几番人世春</div>
        </header>
        <div className="menu-actions">
          <button className="gate-action gate-primary" onClick={() => useGameStore.setState({ screen: 'create' })}>
            <b>入宫</b><small>新开一局</small>
          </button>
          <button className="gate-action" disabled={!save} onClick={continueGame}>
            <b>继续</b>
            <small>{save ? `${dateLabel(save.state.world)} · ${playerTitle(save.state.player)}` : '暂无存档'}</small>
          </button>
        </div>
        <nav className="gate-links" aria-label="主菜单">
          {(['玩法', '结局', '设置'] as const).map((label) => (
            <button key={label} onClick={actions[label]}>
              <PlayIcon name={symbols[label]}/>
              {label}
            </button>
          ))}
        </nav>
          <button className="gate-status" onClick={actions.设置}>
            <span className={ready ? 'dot dot-good' : 'dot'} />
            {ready ? '模型已配置' : '离线模式 · 配置模型'}
          </button>
      </div>
      <div className="gate-tools">
        <ListenButton/>
        <FullscreenButton className="menu-fullscreen" icon={<PlayIcon name="expand" />} />
      </div>
    </main>
  )
}
