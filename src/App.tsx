import { useState } from 'react'
import {useStudySound} from './sound'
import { KEYS, loadJSON } from './lib/storage'
import WelcomeGuide from './components/WelcomeGuide'
import { useGameStore } from './stores/game'
import { useSettingsStore } from './stores/settings'
import MainMenu from './views/MainMenu'
import CharacterSelect from './views/CharacterSelect'
import GameView from './views/GameView'
import EndingView from './views/EndingView'
import SettingsPanel from './components/SettingsPanel'
import EndingGallery from './components/EndingGallery'
import DevPanel from './components/DevPanel'
import CheckPopup from './components/CheckPopup'
import HelpModal from './components/HelpModal'

export default function App() {
  useStudySound()
  const screen = useGameStore((store) => store.screen)
  const theme = useSettingsStore(store => store.settings.theme)
  const font = useSettingsStore(store => store.settings.font)
  const toast = useGameStore((store) => store.toast)
  const showHelp = useGameStore((store) => store.showHelp)
  const setShowHelp = useGameStore((store) => store.setShowHelp)
  const [welcome, setWelcome] = useState(() => loadJSON<boolean>(KEYS.skipGuide, false) !== true)

  return (
    <div className="app" data-screen={screen} data-theme={theme} data-font={font}>
      <div className="screen-host">
        {screen === 'menu' && <MainMenu />}
        {screen === 'create' && <CharacterSelect />}
        {screen === 'game' && <GameView />}
        {screen === 'ending' && <EndingView />}
      </div>

      {(screen==='game'||screen==='ending')&&<CheckPopup/>}
      <SettingsPanel />
      <EndingGallery />
      <DevPanel />
      {screen === 'menu' && welcome && <WelcomeGuide
        dismiss={() => setWelcome(false)}
        details={() => { setWelcome(false); setShowHelp(true) }}
      />}
      <HelpModal open={showHelp} onClose={() => setShowHelp(false)}
        onGuide={() => { setShowHelp(false); setWelcome(true) }} />

      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}
