import {useState} from 'react'
import type { CheckRecord, DicePlan } from '../types'
import { tierLabel, successful, neededRoll, abilityModifier, explainModifier, rollChance, rollTier } from '../engine/checks'
import { useGameStore } from '../stores/game'
import { useSettingsStore } from '../stores/settings'

const signed = (value: number) => (value < 0 ? '减 ' : '加 ') + Math.abs(value) + ' 点'
const calculation = (value: number) => value ? (value < 0 ? ' − ' : ' + ') + Math.abs(value) : ''

export function odds(plan: DicePlan) {
  return plan.ability + ' · 成功率 ' + plan.chance + '% · 掷出 ' + neededRoll(plan) + ' 点起成功' +
    (plan.edge ? plan.edge > 0 ? ' · 取高' : ' · 取低' : '')
}

function verdict(roll: number, total: number, target: number) {
  if (roll === 1 || roll === 20) return '直接掷出 ' + roll + '，优先按骰面判定'
  if (total === target) return '刚好达标'
  return total < target ? '还差 ' + (target - total) + ' 点' : '超过要求 ' + (total - target) + ' 点'
}

export function DiceRecord({ rolls }: { rolls?: CheckRecord[] }) {
  if (!Array.isArray(rolls)) return null
  return <>{rolls.map((result,index)=> result.mode==='ai' ?
    <details key={index} className="dice-record" data-win={successful(result.tier)}>
      <summary><b>{result.actor === '你' ? '' : result.actor + ' · '}{result.ability} {result.tier==='near'?'差一点，未成':tierLabel(result.tier)}</b>
        <span>AI 判定</span></summary>
      <p>{result.reason}</p>
    </details> : <details key={index} className="dice-record" data-win={successful(result.tier)}>
    <summary><b>{result.actor === '你' ? '' : result.actor + ' · '}{result.ability} {result.tier==='near'?'差一点，未成':tierLabel(result.tier)}</b>
      <span>{result.fallback && 'AI 未完成 · 改用 D20 · '}总计 {result.total} 点 · 需 {result.dc} 点</span></summary>
    <p>{result.actor}掷出 {result.dice.join(' 和 ')}{result.edge ? '，取' + (result.edge > 0 ? '较高' : '较低') + '的 ' + result.roll : ''}。
      {explainModifier(result)}
      {result.adjustment !== 0 && result.source + '，' + signed(result.adjustment) + '。'}</p>
    <p>{result.roll}{calculation(result.modifier)}{calculation(result.adjustment)} = {result.total}，{verdict(result.roll,result.total,result.dc)}。</p>
    <p>骰面至少 {neededRoll(result)} 点 · 行动前成功率 {result.chance}%{result.conditions.length ? ' · ' + result.conditions.join('、') : ''}</p>
  </details>)}</>
}

// 例子只切换本组件的假设条件，不掷骰、不写入存档，也不调用模型。
export function DiceRules() {
  const [prepared, setPrepared]=useState(false)
  const plan={modifier:abilityModifier(6),adjustment:prepared?2:0,dc:11,edge:0} as const
  const roll=11, total=roll+plan.modifier+plan.adjustment
  const need=neededRoll(plan)
  const tier=rollTier(roll,total,plan.dc)
  return <div className="dice-guide">
    <p>固定使用 20 面骰。<b>总点数 = 骰面 + 属性修正 + 处境修正。</b>总点数达到要求就成功。有两个例外，骰面 20 必定大成功，骰面 1 必定大失败。</p>
    <p><b>属性修正 =（属性值 − 10）÷ 2，向下取整。</b>属性 10 或 11 时不加减。每提高 2 点，修正就多 1 点。加减只算在这次掷骰里，角色的属性不会变。</p>
    <div className="dice-lesson">
      <div>
        <div className="dice-lesson-head"><b>举例 · 给家里写信</b><span>需要 {plan.dc} 点</span></div>
        <p>财商是 6，离基准 10 差 4。差值除以 2，这次就要减 2 点。</p>
        <b className="dice-example-math">（6 − 10）÷ 2 = −4 ÷ 2 = −2</b>
        <p>假设掷出 11 点，先不算其他影响。试试切换下方选项，看本周查过旧例多出的 2 点能不能帮你过关。</p>
        <div className="dice-compare" role="group" aria-label="示例情境，不影响存档">
          <button type="button" aria-pressed={!prepared} onClick={()=>setPrepared(false)}>没查旧例</button>
          <button type="button" aria-pressed={prepared} onClick={()=>setPrepared(true)}>查过旧例</button>
        </div>
      </div>
      <div aria-live="polite" aria-atomic="true">
        <div className="dice-equation">
          <span><strong>{roll}</strong>骰面</span>
          <i>−</i><span><strong>{Math.abs(plan.modifier)}</strong>财商修正</span>
          <i>+</i><span><strong>{plan.adjustment}</strong>旧例</span>
          <i>=</i><span><strong>{total}</strong>总点数</span>
        </div>
        <p className="dice-outcome" data-win={successful(tier)}>
          <b>{successful(tier)?'成功':'差一点，未成功'}</b>　{verdict(roll,total,plan.dc)}。
        </p>
        <p>至少掷出 {need} 点就能成。{need} 到 20 共 {21-need} 种，成功率为 {21-need} ÷ 20 = {rollChance(plan)}%。</p>
      </div>
    </div>
    <details className="dice-rules">
      <summary>属性和准备各加减几分？</summary>
      <p>每次判定只用一项主属性。给家里写信看财商，请安看情商，看病看智商。其余准备和交情另算。</p>
      <p>如果算出小数，取相邻两个整数里较小的那个。财商 5 算出 −2.5，取 −3。财商 13 算出 1.5，取 +1。</p>
      <p>上排是属性值，下排是加减点数。</p>
      <div className="dice-steps" aria-label="属性加减速查">
        {['1','2–3','4–5','6–7','8–9','10–11','12–13','14–15','16–17','18–19','20'].map(range=>{
          const mod=abilityModifier(parseInt(range,10))
          return <span key={range}>{range}<b>{mod>0?'+':''}{mod}</b></span>
        })}
      </div>
      <p>交情、位分、时辰和准备等影响合计最多加减 5 点。例如懂医术时看病加 2 点，赶上合适时辰再加 1 点。实际加减可以在判定记录中查看。</p>
    </details>
    <details className="dice-rules">
      <summary>难度、优势和劣势怎么看？</summary>
      <p>简单需要 8 点，普通 11 点，困难 14 点，极难 17 点。与人较量时，要看对方的实力。若对方发起判定，记录写的是对方的成败。</p>
      <p>优势掷两次取高，劣势掷两次取低。例如掷出 7 和 15，优势取 15，劣势取 7。两种状态同时存在就只掷一次，同类状态不叠加。</p>
      <p>假设至少掷出 11 点就能成功，通常有 50% 的机会。有优势时升到 75%，有劣势时降到 25%。</p>
    </details>
    <details className="dice-rules">
      <summary>什么时候会大成功或大失败？</summary>
      <p>先看最终选中的骰面。<b>直接掷出 20 必定大成功，直接掷出 1 必定大失败。</b>这两种结果都优先于总点数。</p>
      <p>掷出 17 到 19，且总点数比要求高至少 5 点，也算大成功。掷出 2 到 4，且总点数比要求低至少 7 点，也算大失败。</p>
      <p>其余情况看总点数。刚好达到要求也算成功。差 1 到 2 点叫「差一点」，仍算未成功。差得更多就是失败。</p>
      <p>固定收支和普通抉择不用掷骰。D20 由本机判定，重试正文不会重新掷骰。</p>
    </details>
  </div>
}

export function DicePanel() {
  const logs = useGameStore(store => store.state?.log)
  const recent = logs?.filter(log => log.rolls?.length).slice(-10).reverse()
  const { settings, update } = useSettingsStore()
  return <section className="story-options dice-page">
    <h3>行动与事件的判定方式</h3>
    <div className="preset-mode-switch" role="group" aria-label="判定方式">
      {(['d20','ai'] as const).map(mode=><button key={mode} type="button" aria-pressed={settings.checkMode===mode}
        className={settings.checkMode===mode?'is-active':''} onClick={()=>update({checkMode:mode})}>
        {mode==='ai'?'AI 判定':'D20 骰子'}
      </button>)}
    </div>
    {settings.checkMode==='ai' ? <>
      <h3>由正文模型判断成败</h3>
      <p>模型会看人物的能力、眼前的处境和你打算怎么做，再判断成败，写下一句理由。具体得失仍按游戏规则结算。</p>
      <p>每次判定会多调用一次正文模型。固定收支和普通抉择无需判定。模型未连接或未能给出结果，就改用 D20，记录里会注明。</p>
      <details className="dice-rules"><summary>备用的 D20 怎么算？</summary><DiceRules/></details>
    </> : <>
      <h3>D20 怎么判定成败？</h3>
      <DiceRules/>
    </>}
    <label className="story-switch"><b>判定时弹出结果</b>
      <input role="switch" type="checkbox" checked={settings.showCheckPopup} onChange={event=>update({showCheckPopup:event.target.checked})}/>
    </label>
    <label className="story-switch"><b>在正文旁显示判定和收支</b>
      <input role="switch" type="checkbox" checked={settings.showReceipt} onChange={event=>update({showReceipt:event.target.checked})}/>
    </label>
    <h3>本局最近十次判定</h3>
    {recent?.length ? recent.map(log=><div key={log.id}>
      <small>第 {log.turn} 步 · {log.label}</small><DiceRecord rolls={log.rolls}/>
    </div>) : <p>还没有记录。遇到判定后，可以在这里查看点数或模型给出的理由。</p>}
  </section>
}
