import { useEffect, useState } from 'react'
import { isFullscreen, toggleFullscreen } from '../lib/fullscreen'
import { useGameStore } from '../stores/game'

export default function FullscreenButton({ className = 'text-btn', icon }: { className?: string; icon?: React.ReactNode }) {
  const [fullscreen, setFullscreen] = useState(isFullscreen())
  const setToast = useGameStore((store) => store.setToast)

  useEffect(() => {
    const onChange = () => setFullscreen(isFullscreen())
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  return (
    <button
      className={className}
      aria-label={fullscreen ? '退出全屏' : '全屏'}
      title={fullscreen ? '退出全屏' : '全屏'}
      onClick={async () => {
        try {
          setFullscreen(await toggleFullscreen())
        } catch {
          setToast('浏览器不支持全屏，或当前页面不允许')
        }
      }}
    >
      {icon}
      <span>{fullscreen ? '退出全屏' : '全屏'}</span>
    </button>
  )
}
