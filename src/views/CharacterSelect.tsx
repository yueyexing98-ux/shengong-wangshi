import {originEffect,practiceBenefits} from '../engine/background'
import { useEffect, useMemo, useRef, useState } from 'react'
import { AMBITIONS } from '../engine/data/origins'
import type { AmbitionId, CreationProfile, SixStats } from '../types'
import {
  DIFFICULTIES, statsWith,
  defaultStartAge, validStartAge, MIN_START_AGE, MAX_START_AGE,
  ORIGIN_OPTIONS,
  ORIGIN_TYPES,
  SKILL_OPTIONS,
  SKILL_TYPES,
  TALENT_OPTIONS,
  TALENT_TYPES,
} from '../engine/data/creation'
import type { CreationOption } from '../engine/data/creation'
import { createInitialState } from '../engine/state'
import { rankDef } from '../engine/data/ranks'
import { useGameStore } from '../stores/game'
import { Bar, Chip, Seal } from '../components/ui'
import {Face,FaceChoices} from '../components/CharacterArt'
import {playerFaces} from '../story/faces'
import {loadCourt} from '../components/play/courtImages'
import './creation.css'

const STEPS = [
  { id: 'difficulty', label: '难度', num: '壹' },
  { id: 'origin', label: '出身', num: '贰' },
  { id: 'talent', label: '天赋', num: '叁' },
  { id: 'skill', label: '技能', num: '肆' },
  { id: 'ambition', label: '志向', num: '伍' },
  { id: 'name', label: '姓名', num: '陆' },
] as const

const STAT_KEYS: Array<[keyof SixStats, string]> = [
  ['intelligence', '智商'],
  ['empathy', '情商'],
  ['finance', '财商'],
  ['politics', '权谋'],
  ['craft', '技艺'],
  ['martial', '武艺'],
]

function optionLabel(option: CreationOption | null, fallback: string) {
  return option?.name ?? fallback
}

export default function CharacterSelect() {
  const startNew = useGameStore((state) => state.startNew)
  const back = () => useGameStore.setState({ screen: 'menu' })

  const [step, setStep] = useState(0)
  const scrollArea = useRef<HTMLDivElement>(null)
  useEffect(() => {
    scrollArea.current?.scrollTo(0, 0)
  }, [step])
  const [difficultyId, setDifficultyId] = useState('rise')
  const [origin, setOrigin] = useState<CreationOption | null>(null)
  const [talent, setTalent] = useState<CreationOption | null>(null)
  const [skill, setSkill] = useState<CreationOption | null>(null)
  const [ambition, setAmbition] = useState<AmbitionId>('favor')
  const [originType, setOriginType] = useState(ORIGIN_TYPES[0])
  const [talentType, setTalentType] = useState(TALENT_TYPES[0])
  const [skillType, setSkillType] = useState(SKILL_TYPES[0])
  const [surname, setSurname] = useState('沈')
  const [portrait,setPortrait]=useState(0)
  const [given, setGiven] = useState('昭宁')
  const [ageText, setAgeText] = useState<string | null>(null)
  const ageValue = ageText ?? String(defaultStartAge(origin?.id))
  const age = Number(ageValue)
  const ageOK = /^\d+$/.test(ageValue) && validStartAge(age)

  const difficulty = DIFFICULTIES.find((item) => item.id === difficultyId)!
  const spent = (origin?.cost ?? 0) + (talent?.cost ?? 0) + (skill?.cost ?? 0)
  const remaining = Math.max(0, difficulty.points - spent)
  const stats = useMemo(() => statsWith(origin, talent, skill), [origin, talent, skill])

  const creation: CreationProfile = useMemo(
    () => ({
      difficultyId: difficulty.id,
      difficultyName: difficulty.name,
      originId: origin?.id ?? 'none',
      originName: optionLabel(origin, '白身'),
      talentId: talent?.id ?? 'none',
      talentName: optionLabel(talent, '凡骨'),
      skillId: skill?.id ?? 'none',
      skillName: optionLabel(skill, '未习'),
      rank: origin?.rank ?? 'daying',
      silver: origin?.silver ?? 120,
      stats6: stats,
      legacyOrigin: origin?.legacyOrigin ?? 'hanlin',
      costs: { origin: origin?.cost ?? 0, talent: talent?.cost ?? 0, skill: skill?.cost ?? 0 },
      unspent: remaining,
    }),
    [difficulty, origin, talent, skill, stats, remaining],
  )

  const preview = useMemo(
    () =>
      createInitialState({
        surname: surname || '沈',
        given: given || '昭宁',
        age,
        origin: creation.legacyOrigin,
        temper: 'clever',
        ambition,
        creation,
        seed: 'preview',
      }),
    [creation, surname, given, age, ambition],
  )

  useEffect(() => { void loadCourt(preview.world.season) }, [preview.world.season])

  const currentCost = (kind: 'origin' | 'talent' | 'skill') => {
    if (kind === 'origin') return origin?.cost ?? 0
    if (kind === 'talent') return talent?.cost ?? 0
    return skill?.cost ?? 0
  }

  const choose = (kind: 'origin' | 'talent' | 'skill', option: CreationOption) => {
    const current = kind === 'origin' ? origin : kind === 'talent' ? talent : skill
    if (current?.id === option.id) {
      if (kind === 'origin') setOrigin(null)
      else if (kind === 'talent') setTalent(null)
      else setSkill(null)
      return
    }
    if (option.cost > remaining + currentCost(kind)) return
    if (kind === 'origin') setOrigin(option)
    else if (kind === 'talent') setTalent(option)
    else setSkill(option)
  }

  const affordable = (option: CreationOption, kind: 'origin' | 'talent' | 'skill') =>
    option.cost <= remaining + currentCost(kind)

  const [showSummary,setSummary] = useState(false)
  const canStart = surname.trim().length > 0 && given.trim().length > 0 && ageOK

  const start = () => {
    if (!canStart) return
    startNew({
      surname: surname.trim(),
      given: given.trim(),portrait,
      age,
      origin: creation.legacyOrigin,
      temper: 'clever',
      ambition,
      creation,
      seed: `${surname}-${given}-${Date.now()}`,
    })
  }

  return (
    <div className="creation screen">
      <header className="creation-head">
        <button className="text-btn" onClick={back}>← 回主菜单</button>
        <div>
          <h1>入宫名册</h1>
          <p>{difficulty.name} · 初始 {difficulty.points} 点</p>
        </div>
        <div className="creation-points" aria-live="polite">
          <b>{remaining}</b><span>剩余点数</span>
          <button type="button" className="summary-toggle" aria-controls="profile-summary" aria-expanded={showSummary} onClick={()=>setSummary(x=>!x)}>{showSummary?"收起履历":"看履历"}</button>
        </div>
      </header>

        <nav className="creation-steps" aria-label="创建步骤">
          {STEPS.map((item, index) => (
            <button
              key={item.id}
              aria-current={step === index ? 'step' : undefined}
              className={`creation-step ${step === index ? 'is-active' : ''} ${index < step ? 'is-done' : ''}`}
              onClick={() => {setSummary(false); setStep(index)}}
            >
              <span>{item.num}</span>
              <b>{item.label}</b>
            </button>
          ))}
        </nav>

      <div className="creation-layout" ref={scrollArea}>
        <main className="creation-main" key={step}>
          {step === 0 && (
            <section>
              <div className="creation-section-head">
                <h2>难度</h2>
                <p>用点数选出身、天赋和技能。入宫时每剩 1 点，换 2 两银子，最多换 120 两。</p>
              </div>
              <div className="difficulty-grid">
                {DIFFICULTIES.map((item, index) => (
                  <button
                    key={item.id}
                    aria-pressed={difficulty.id === item.id}
                    disabled={item.points < spent}
                    className={`difficulty-card ${difficulty.id === item.id ? 'is-active' : ''}`}
                    onClick={() => setDifficultyId(item.id)}
                  >
                    <svg viewBox="-25 -25 50 50" aria-hidden="true">
                      {DIFFICULTIES.map((level, petal) => (
                        <path key={level.id} transform={`rotate(${petal * 60})`} fill={petal <= index ? 'currentColor' : 'none'}
                          d="M0 -4 Q-10 -15 0 -23 Q10 -15 0 -4Z" />
                      ))}
                      <circle r="2" fill="currentColor" />
                    </svg>
                    <span><b>{item.name}</b><em>初始 {item.points} 点</em></span>
                  </button>
                ))}
              </div>
              <p className="creation-hint">危机出现频率 ×{difficulty.hazard}　临危判定 {difficulty.crisis>0?'+':''}{difficulty.crisis}　损失 ×{difficulty.loss}</p>
              {spent > 0 && <p className="creation-hint">已分配 {spent} 点。想改选点数更少的难度，请先退回几项选择。</p>}
            </section>
          )}

          {step === 1 && (
            <section>
              <div className="creation-section-head">
                <h2>出身</h2>
                <p>选一项，再点一次可取消。留空则以白身入宫，初封答应，带银 120 两。</p>
              </div>
              <div className="creation-tabs">
                {ORIGIN_TYPES.map((type) => (
                  <button key={type} className={originType === type ? 'is-active' : ''} onClick={() => setOriginType(type)}>
                    {type}
                  </button>
                ))}
              </div>
              <div className="creation-options">
                {ORIGIN_OPTIONS.filter((item) => item.type === originType).map((item) => (
                  <button
                    key={item.id}
                    className={`creation-option ${origin?.id === item.id ? 'is-active' : ''}`}
                    disabled={!affordable(item, 'origin')}
                    onClick={() => choose('origin', item)}
                  >
                    <div className="creation-option-top">
                      <b>{item.name}</b>
                      <em>{item.cost} 点</em>
                    </div>
                    <p>{item.desc}</p>
                    <p>{originEffect(item.id)}</p>
                    <div className="creation-option-meta">
                      <span>{rankDef(item.rank ?? 'daying').name}</span>
                      <span>家资 {item.silver} 两</span>
                    </div>
                    <StatDelta option={item} />
                  </button>
                ))}
              </div>
            </section>
          )}

          {step === 2 && (
            <section>
              <div className="creation-section-head">
                <h2>天赋</h2>
                <p>共五类，每类三档。至多选一项。</p>
              </div>
              <div className="creation-tabs">
                {TALENT_TYPES.map((type) => (
                  <button key={type} className={talentType === type ? 'is-active' : ''} onClick={() => setTalentType(type)}>
                    {type}
                  </button>
                ))}
              </div>
              <div className="creation-options">
                {TALENT_OPTIONS.filter((item) => item.type === talentType).map((item) => (
                  <button
                    key={item.id}
                    className={`creation-option ${talent?.id === item.id ? 'is-active' : ''}`}
                    disabled={!affordable(item, 'talent')}
                    onClick={() => choose('talent', item)}
                  >
                    <div className="creation-option-top">
                      <b>{item.name}</b>
                      <em>{item.cost} 点</em>
                    </div>
                    <p>{item.desc}</p>
                    <p>{practiceBenefits(item.id,true)}判定 +1</p>
                    <StatDelta option={item} />
                  </button>
                ))}
              </div>
            </section>
          )}

          {step === 3 && (
            <section>
              <div className="creation-section-head">
                <h2>技能</h2>
                <p>每类三档，至多选一项。与天赋同场生效时合计加 1。</p>
              </div>
              <div className="creation-tabs">
                {SKILL_TYPES.map((type) => (
                  <button key={type} className={skillType === type ? 'is-active' : ''} onClick={() => setSkillType(type)}>
                    {type}
                  </button>
                ))}
              </div>
              <div className="creation-options">
                {SKILL_OPTIONS.filter((item) => item.type === skillType).map((item) => (
                  <button
                    key={item.id}
                    className={`creation-option ${skill?.id === item.id ? 'is-active' : ''}`}
                    disabled={!affordable(item, 'skill')}
                    onClick={() => choose('skill', item)}
                  >
                    <div className="creation-option-top">
                      <b>{item.name}</b>
                      <em>{item.cost} 点</em>
                    </div>
                    <p>{item.desc}</p>
                    <p>{practiceBenefits(item.id,false)}判定 +1</p>
                    <StatDelta option={item} />
                  </button>
                ))}
              </div>
            </section>
          )}

          {step === 4 && (
            <section>
              <div className="creation-section-head">
                <h2>志向</h2>
                <p>入宫后，你最想求得什么？志向会影响主线和结局。</p>
              </div>
              <div className="ambition-grid">
                {AMBITIONS.map((item) => (
                  <button
                    key={item.id}
                    className={`ambition-card ${ambition === item.id ? 'is-active' : ''}`}
                    onClick={() => setAmbition(item.id)}
                  >
                    <b>{item.name}</b>
                    <p>{item.desc}</p>
                  </button>
                ))}
              </div>
            </section>
          )}

          {step === 5 && (
            <section>
              <div className="creation-section-head">
                <h2>姓名与年龄</h2>
                <p id="age-hint">入宫时 {MIN_START_AGE} 至 {MAX_START_AGE} 岁，按周岁填写。</p>
              </div>
              <div className="creation-identity">
              <div className="name-form">
                <label>
                  <span>姓</span>
                  <input value={surname} onChange={(event) => setSurname(event.target.value)} maxLength={4} />
                </label>
                <label>
                  <span>名</span>
                  <input value={given} onChange={(event) => setGiven(event.target.value)} maxLength={4} />
                </label>
                <label>
                  <span>年龄</span>
                  <input type="number" inputMode="numeric" min={MIN_START_AGE} max={MAX_START_AGE} step={1}
                    required aria-invalid={!ageOK} aria-describedby="age-hint"
                    value={ageValue} onChange={event => setAgeText(event.target.value)} />
                </label>
                {!ageOK && <p role="alert">请填写 {MIN_START_AGE} 到 {MAX_START_AGE} 之间的整数。</p>}
                <div className="name-preview">
                  <Face role={0} choice={portrait}/>
                  <b>{surname}{given}</b>
                  <em>{ageOK && age+' 岁 · '}{rankDef(preview.player.rank).name}</em>
                </div>
              </div>
              <div className="creation-looks">
              <h3 className="face-title">开局样貌 <small>{playerFaces[portrait].name}</small></h3>
              <FaceChoices value={portrait} change={setPortrait}/>
              <p className="face-look">{playerFaces[portrait].look}</p>
              </div>
              </div>
            </section>
          )}
        </main>

        <aside id="profile-summary" className={"creation-summary"+(showSummary?" is-shown":"")}><button className="summary-close text-btn" onClick={()=>setSummary(false)}>收起履历</button>
          <h3><Seal char="录" small />{surname}{given}<em>{rankDef(creation.rank).name}</em></h3>
          <div className="creation-summary-row"><span>难度</span><b>{difficulty.name}</b></div>
          <div className="creation-summary-row"><span>已用点数</span><b>{spent} / {difficulty.points}</b></div>

          <div className="creation-picked">
            <span>年龄</span><b>{ageOK ? age+' 岁' : '待填写'}</b>
            <span>出身</span><b>{creation.originName}</b>
            <span>天赋</span><b>{creation.talentName}</b>
            <span>技能</span><b>{creation.skillName}</b>
            <span>入宫银两</span><b data-starting-silver>{preview.player.silver} 两</b>
            <span>志向</span><b>{AMBITIONS.find((item) => item.id === ambition)?.name}</b>
          </div>

          <div className="creation-stats">
            {STAT_KEYS.map(([key, label]) => (
              <div key={key}>
                <span>{label}</span>
                <Bar value={stats[key]} max={20} />
                <b>{stats[key]}</b>
              </div>
            ))}
          </div>
        </aside>
      </div>

      <footer className="creation-foot">
        <button className="hub-btn" onClick={() => {setSummary(false);setStep(value=>Math.max(0,value-1))}} disabled={step === 0}>
          上一步
        </button>
        <span>{STEPS[step].label} · {step + 1} / {STEPS.length}</span>
        {step < STEPS.length - 1 ? (
          <button className="hub-btn is-primary" onClick={() => {setSummary(false);setStep(value=>Math.min(STEPS.length-1,value+1))}}>
            下一步
          </button>
        ) : (
          <button data-cue="seal" className="hub-btn is-primary" onClick={start} disabled={!canStart}>
            入宫
          </button>
        )}
      </footer>
    </div>
  )
}

function StatDelta({ option }: { option: CreationOption }) {
  return (
    <div className="creation-deltas">
      {STAT_KEYS.map(([key, label]) => {
        const value = option.stats[key] ?? 0
        if (!value) return null
        return <Chip key={key}>{label} +{value}</Chip>
      })}
    </div>
  )
}
