import { useState } from 'react'
import type { GameState } from '../../types'
import { useGameStore } from '../../stores/game'
import { useSettingsStore } from '../../stores/settings'
import { chapter, isOpen, mainThread } from '../../story/director'

export default function StoryView({ state, tab }: { state: GameState; tab: 'memory' | 'director' }) {
  const settings = useSettingsStore((store) => store.settings)
  const editStory = useGameStore((store) => store.editStory)
  const locked = useGameStore((store) => store.busy || store.streaming)
  const [search, setSearch] = useState('')
  const [limit, setLimit] = useState(30)
  const { memories, plans, receipts } = state.story

  if (tab === 'director') {
    const active = plans.filter(isOpen)
    const closed = plans.filter((plan) => !isOpen(plan))
    return (
      <div className="story-book">
        <h3>{chapter(state)}</h3>
        <strong>主线 · {mainThread(state)}</strong>
        <p>{settings.plotDirector
          ? '重遇故人、重返旧地或主动提到旧事时，导演会挑一条相关的线索提醒 AI。'
          : '导演已暂停。可在设置里重新开启，已有记录会保留。'}</p>
        <details open>
          <summary>待跟进的线索 · {active.length}</summary>
          {!active.length && <p>还没有线索。新结识的人、遇上的事、许下的约定，都可能记在这里。</p>}
          {active.map((plan) => (
            <article key={plan.id}>
              <header>
                <strong>{plan.status}</strong>
                <small>{plan.location} · 已提示 {plan.attempts} 次</small>
                <button className="hub-btn" disabled={locked} onClick={() => editStory('reject', plan.id)}>忽略线索</button>
              </header>
              <p>{plan.intent}</p>
            </article>
          ))}
        </details>
        <details>
          <summary>已结束的线索 · {closed.length}</summary>
          {closed.reverse().map((plan) => (
            <article key={plan.id}><strong>{plan.status}</strong> · {plan.intent}</article>
          ))}
        </details>
        <details open>
          <summary>剧情检查记录 · {receipts.length}</summary>
          <p>游戏按原句查找线索。同一件事换了说法，仍可能留在这里。</p>
          {[...receipts].reverse().map((receipt) => (
            <article key={receipt.id}>
              <header>
                <strong>{receipt.result}</strong>
                <small>记录 {receipt.id} · {receipt.stage.split(' · ')[0]} · {receipt.mode}</small>
              </header>
              <p>{receipt.intent}</p>
              {receipt.evidence && <blockquote>{receipt.evidence}</blockquote>}
            </article>
          ))}
        </details>
      </div>
    )
  }

  const matches = [...memories].reverse().filter((entry) => {
    const names = state.npcs.filter((npc) => entry.people.includes(npc.id)).map((npc) => npc.name + npc.title)
    return [entry.title, entry.location, entry.fact, entry.quote, entry.wish, entry.kind, entry.kind==='私语'?'私聊':'', ...names].join(' ').includes(search.trim())
  }).sort((left, right) => Number(right.pinned) - Number(left.pinned))
  return (
    <div className="story-book">
      {state.story.digest && <details open className="digest-note">
        <summary>剧情总结 · {state.story.digest.anchor ? 'AI 总结和本地补充' : state.story.digest.mode + '整理'}到第 {state.story.digest.through} 条</summary>
        <p>{state.story.digest.text}</p>
      </details>}
      <h3>记忆记录 · {memories.length}</h3>
      <p>{settings.longMemory
        ? '写正文时优先参考置顶记忆。私聊里说过的话，只有再和那个人私聊时才会用到。'
        : '长期记忆已暂停，旧记录仍可查阅。可在设置中恢复。'}</p>
      <input type="search" aria-label="搜索记忆" placeholder="搜索人物、地点、私聊或事件…" value={search}
        onChange={(event) => { setSearch(event.target.value); setLimit(30) }} />
      {!matches.length && <p>{memories.length ? '没有找到相符的记录。' : '走完一幕，便能在这里翻看往事。'}</p>}
      {matches.slice(0, limit).map((entry) => (
        <article key={entry.id}>
          <header>
            <strong>{entry.kind==='私语'?entry.title.replace(/私语$/,'私聊'):entry.title}</strong>
            <small>记录 {entry.id} · 第 {Math.floor(entry.day / 7) + 1} 周 · {entry.kind==='私语'?'私聊':entry.kind} {entry.location}</small>
            <button className="hub-btn" disabled={locked} aria-pressed={entry.pinned}
              onClick={() => editStory('pin', entry.id)}>{entry.pinned ? '取消置顶' : '置顶'}</button>
          </header>
          {entry.wish && <p>当时原话：{entry.wish}</p>}
          {entry.fact && <p>{entry.fact}</p>}
          {entry.quote && <blockquote>{entry.quote}</blockquote>}
        </article>
      ))}
      {matches.length > limit && <button className="hub-btn" onClick={() => setLimit(limit + 30)}>加载更多</button>}
    </div>
  )
}
