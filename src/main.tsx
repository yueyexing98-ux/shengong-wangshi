import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './assets/fonts/reading.css'
import './styles.css'
import './components/menuPanels.css'
import './views/play.css'
import './views/court-light.css'
import './components/play/panels.css'
import './binding.css'
import './modules.css'
import './components/play/bulletin.css'
import './themes.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
