import { useLayoutEffect, useRef, useState } from 'react'
import { KEYS, loadJSON, saveJSON } from '../lib/storage'
import PlayIcon from './play/PlayIcon'
import './welcome.css'

export default function WelcomeGuide({ dismiss, details }: { dismiss: () => void; details: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [skip, setSkip] = useState(() => loadJSON<boolean>(KEYS.skipGuide, false) === true)
  const [failed, setFailed] = useState(false)
  useLayoutEffect(() => {
    const node = dialog.current!
    node.showModal()
    node.querySelector('h2')?.focus({ preventScroll: true })
    return () => node.close()
  }, [])

  function remember(checked: boolean) {
    const saved = saveJSON(KEYS.skipGuide, checked)
    setFailed(!saved)
    if (saved) setSkip(checked)
  }

  return (
    <dialog ref={dialog} className="welcome-guide" aria-labelledby="welcome-title" onCancel={dismiss}>
      <header>
        <h2 id="welcome-title" tabIndex={-1}>游玩说明</h2>
        <button className="welcome-close" type="button" aria-label="关闭游玩说明" onClick={dismiss}>✕</button>
      </header>
      <div className="welcome-reading" tabIndex={0} role="region" aria-label="入门指南">
        <section>
          <PlayIcon name="palace" />
          <div>
            <h3>从入宫开始</h3>
            <p>直接点「入宫」就能读本地简报。想读 AI 写的故事，可到「设置」连接模型。密钥明文保存在本机，相关剧情和对话会发给你选择的模型服务，可能产生费用。</p>
          </div>
        </section>
        <section>
          <PlayIcon name="brush" />
          <div>
            <h3>安排每周的四次行动</h3>
            <p>每周挑一天，早上、中午、下午、晚上各行动一次。点「行动」挑选，或直接输入「我去给太后请安」。也能写菜单外的举动，冒险失败会有后果。深夜还能再做一件事。</p>
          </div>
        </section>
        <section>
          <PlayIcon name="people" />
          <div>
            <h3>结识人物，留意风声</h3>
            <p>相遇后，「人物志」会解锁对方的资料。「见闻」每两周更新一次。正文左下的「事件」若标着「待抉择」，点开处理后再行动。标着「可选」的小事可以略过。</p>
          </div>
        </section>
        <section>
          <PlayIcon name="book" />
          <div>
            <h3>走向自己的结局</h3>
            <p>一局最多 90 周。到「处理事务 → 未竟之事」选方向，记得回复来信。中期若病危，可以交班求医。进度自动保存在当前浏览器，回来点「继续」。换设备前请先导出存档。</p>
          </div>
        </section>
      </div>
      {failed && <small role="alert">浏览器未能保存选择，请允许此网站存储数据。</small>}
      <footer>
        <label><input type="checkbox" checked={skip} onChange={e => remember(e.target.checked)} />不再提示</label>
        <button type="button" className="welcome-more" onClick={details}>详细玩法</button>
        <button type="button" className="welcome-done" onClick={dismiss}>知道了</button>
      </footer>
    </dialog>
  )
}
