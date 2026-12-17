import { useGameStore } from '../stores/game'
import { playerTitle } from '../engine/data/ranks'
import { dateLabel, fullName } from '../engine/state'
import ArchivePanel from '../components/hub/ArchivePanel'
import { Seal } from '../components/ui'
import { Bulletin } from '../components/play/Bulletin'
import { useRef, useState } from 'react'
import {EndingArt} from '../components/EndingArt'
import dawn from '../assets/study/palace-dawn.webp'

const GRADE_LABEL: Record<string, string> = {
  ss: 'SS',
  s: 'S',
  a: 'A',
  b: 'B',
  c: 'C',
  d: 'D',
}

export default function EndingView() {
  const news=useRef<HTMLDialogElement>(null)
  const [reading,setReading]=useState(false)
  const state = useGameStore((store) => store.state)
  const restart = useGameStore((store) => store.restart)
  const backToMenu = useGameStore((store) => store.backToMenu)
  const exportSave = useGameStore((store) => store.exportSave)

  const ending = state?.ending
  if (!state || !ending) return null

  return (
    <div className="ending screen">
      <div className="ending-inner">
        <div className="ending-top">
          <span className="ending-eyebrow">{dateLabel(state.world)} · 游戏结束</span>
          <Seal char={GRADE_LABEL[ending.grade] ?? '局'} tone="cinnabar" />
        </div>

        <EndingArt endingId={ending.id} fallback={dawn}/>
        <h1 className="ending-title">{ending.title}</h1>
        <p className="ending-subtitle">{ending.subtitle}</p>

        <div className="ending-rule" />

        <div className="ending-text">
          {ending.text.split('\n').filter((line) => line.trim()).map((line, index) => (
            <p key={index}>{line}</p>
          ))}
        </div>

        {ending.epitaph && <blockquote className="ending-epitaph">{ending.epitaph}</blockquote>}
        {ending.people?.length ? <section className="xi"><h3>人物后续</h3>
          {ending.people.map(p=><p key={p.name}><strong>{p.name}　</strong>{p.text}</p>)}</section> : null}
        {ending.memories?.length ? <details className="xi"><summary>经历回顾</summary>
          {ending.memories.map(m=><p key={m}>{m}</p>)}</details> : null}
        <details className="xi"><summary>人物志</summary><ArchivePanel state={state}/></details>
        {!!state.story.issues?.length&&<>
          <button className="text-btn" onClick={()=>{setReading(true);news.current?.showModal()}}>回看双周见闻</button>
          <dialog ref={news} className="play-panel" aria-label="双周见闻" onClose={()=>setReading(false)}>
            {reading&&<Bulletin state={state} close={()=>news.current?.close()}/>}
          </dialog>
        </>}

        <div className="ending-highlights">
          {ending.highlights.map((item) => (
            <span key={item}>{item}</span>
          ))}
        </div>

        <div className="ending-score">
          <span>本局</span>
          <span className="ending-who">
            {fullName(state.player)} · {playerTitle(state.player)}
          </span>
        </div>

        <div className="ending-actions">
          <button className="btn btn-primary" onClick={restart}>重新开始</button>
          <button className="btn btn-ghost" onClick={backToMenu}>返回主菜单</button>
          <button className="btn btn-ghost" onClick={exportSave}>导出存档</button>
        </div>

        <p className="ending-note">
          这一局到此为止。回到主菜单点「继续」，还能重读这个结局。
        </p>
      </div>
    </div>
  )
}
