import {useEffect,useMemo,useRef,useState} from 'react'
import type {GameState} from '../../types'
import {KEYS, loadJSON, saveJSON} from '../../lib/storage'
import {categoryOf, firstLook, newsCategories, type NewsCategory, type Issue} from '../../story/bulletin'
import { BAL } from '../../engine/data/balance'
import { dateLabel } from '../../engine/state'
import PlayIcon from './PlayIcon'
import {BOARD_SIZE,boards,boardKeys,entryName,place,type Board} from '../../story/standings'
import {known} from '../../engine/chronicle'
import {isApiReady,moduleApi,useSettingsStore} from '../../stores/settings'
import {beginRun,safeReason} from '../../stores/health'
import { TaskLink } from './HealthPanel'
import {useGameStore} from '../../stores/game'
import {writeBulletin} from '../../ai/bulletin'

export function BulletinButton({state,open,disabled}:{state:GameState;open:()=>void;disabled:boolean}){
  const [read,setRead]=useState(()=>loadJSON(KEYS.lastIssue,''))
  const last=state.story.issues?.at(-1)
  const id=state.meta.saveId+'-'+last?.through
  const unread=last&&read!==id
  return <button type="button" className="bulletin-tab" aria-label="双周见闻" aria-haspopup="dialog"
    title={unread?'新一期双周见闻':'双周见闻'} disabled={disabled} data-cue="leaf"
    onClick={()=>{
      if(unread){setRead(id);saveJSON(KEYS.lastIssue,id)}
      open()
    }}>
    <span><PlayIcon name="scroll"/>见闻{unread&&<i aria-label="有新一期"/>}</span>
  </button>
}

// 木刻式栏花。线稿随文字等比缩放，无需额外加载图片。
const columns={
  palace:<>
    <path d="M4 18h32M7 17q9-1 13-9 4 8 13 9m-23 1 2 3h16l2-3M12 22v8m16-8v8m-12 0v-6h8v6m-15 0h22m-24 3h26M20 6v3m-5 9 5-8 5 8"/>
    <path d="M6 15q1 3 5 3h18q4 0 5-3M20 24v6m-7-8h14"/>
  </>,
  lake:<>
    <path d="M4 25q3-6 6-7l3 1 7-10 8 13 4-4 5 6M15 21l5-8-1 6m1-10 2 10 3 3M8 23l3-4m-6 8h11m10 0h8M10 30h13m2 0h4m-13 3h10"/>
    <circle cx="29" cy="11" r="3"/>
    <path d="m5 11 4 2 5-3"/>
  </>,
  letter:<>
    <path d="M6 14h28v15H6ZM6 14l14 10 14-10M7 28l10-7m6 0 10 7M10 13l10-6 10 6"/>
    <circle cx="20" cy="23" r="2.5" fill="currentColor"/>
  </>,
  scroll:<>
    <path d="M9 10h20a3 3 0 0 1 0 6h-2M10 10a3 3 0 0 1 3 3v15a3 3 0 0 1-6 0V13a3 3 0 0 1 3-3Zm18 0q-2 0-2 3v15a3 3 0 0 0 3 3H10m19 0a3 3 0 0 0 0-6h-3M17 14v10m5-10v6M7 27q3-4 6 0"/>
  </>,
}
const ornaments={宫廷:'palace',朝政:'scroll',市井:'letter',四方:'lake'} as const
function Report({source,text,category}:Issue['reports'][number] & {category:NewsCategory}){
  const [name,follow]=source.split(' · ')
  const kind=ornaments[category]
  return <article data-section={kind} data-category={category}>
    <h3>
      <svg viewBox="0 0 40 40" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="20" cy="20" r="19" strokeWidth="1"/>
        {columns[kind]}
      </svg>
      {name}{follow&&<small>{follow}</small>}<small className="report-category">{category}</small>
    </h3>
    <p>{text}</p>
  </article>
}

function Rankings({state,issue,previous,board}:{state:GameState;issue:Issue;previous?:Issue;board:Board}){
  const rows=issue.standings?.[board]
  const prior=previous?.through===issue.through-2?previous.standings?.[board]:undefined
  if(!rows)return <p className="bulletin-next">这一期未保存榜单。</p>
  const mine=place(rows,0)
  const last=prior?place(prior,0):0
  return <section className="news-board">
    <table aria-label={boards[board].name}>
      <thead><tr><th>名次</th><th>人物</th><th>评点</th><th>比上期</th></tr></thead>
      <tbody>{Array.from({length:BOARD_SIZE},(_,i)=>{
        const rank=i+1
        if(!rows[i])return <tr key={'missing'+i} data-rank={rank}>
          <td><i>{rank}</i></td><td colSpan={3}>本期未收录</td>
        </tr>
        const [r,score]=rows[i]
        const old=prior?place(prior,r):0
        const delta=old-rank
        return <tr key={r} data-self={!r} data-rank={rank}>
          <td><i>{rank}</i></td>
          <td>{entryName(state,r)}{!r?<small>我</small>:!known(state,r)?<small>别号</small>:null}</td>
          <td>{score}</td>
          <td className={old&&delta?delta>0?'tone-good':'tone-bad':''}>
            {!prior?'—':!old?'新上榜':!delta?'持平':delta>0?'↑ '+delta:'↓ '+Math.abs(delta)}
          </td>
        </tr>
      })}</tbody>
    </table>
    <footer className="my-rank">
      <b>我的名次　第 {mine} 名</b>
      <span>评点 {rows[mine-1][1]}{last>0 && (last===mine?' · 持平':last>mine?' · ↑ '+(last-mine):' · ↓ '+(mine-last))}</span>
    </footer>
    <p>{boards[board].basis}。未见过的人只列别号。{issue.through?'同分时优先保留上期顺序。':'首期出刊前，名次按当前情况估算。'}</p>
  </section>
}

function News({state,issue,close}:{state:GameState;issue:Issue;close:()=>void}){
  const settings=useSettingsStore(s=>s.settings)
  const api=useMemo(()=>moduleApi(settings,'news'),[settings])
  const [filter,setFilter]=useState<NewsCategory|'全部'>('全部')
  const [error,failed]=useState('')
  const [attempt,retry]=useState(0)
  const save=useGameStore(s=>s.saveBulletin)
  const configure=useGameStore(s=>s.openSettings)
  useEffect(()=>{
    if(issue.reports.length||!api||!isApiReady(api))return
    const controller=new AbortController()
    // 推迟到挂载完成。开发模式的试挂载和快速切期不应重复发起付费请求。
    const timer=setTimeout(async()=>{
      const done=beginRun('news','撰写见闻','根据本期公开消息和时令，撰写天下要闻。')
      try{
        const reports=await writeBulletin(state,issue,api,controller.signal)
        if(controller.signal.aborted)return
        save(state,{...issue,reports})
        done('已完成',(issue.through?'第 '+issue.through/2+' 期':'入宫特刊')+' · '+reports.length+' 则')
      }catch(e){
        if(!controller.signal.aborted){failed(safeReason(e));done('异常',safeReason(e))}
      }finally{
        if(controller.signal.aborted)done('已取消','已停止撰写')
      }
    },80)
    return ()=>{clearTimeout(timer);controller.abort()}
  },[state,issue,api,attempt,save])
  if(issue.reports.length){
    const rows=issue.reports.map(report=>({...report,category:categoryOf(report)}))
    const shown=filter==='全部'?rows:rows.filter(row=>row.category===filter)
    return <>
      <div className="news-filters" role="group" aria-label="要闻分类">
        {(['全部',...newsCategories] as const).map(name=><button type="button" key={name}
          disabled={name!=='全部'&&!rows.some(r=>r.category===name)}
          aria-pressed={filter===name} onClick={()=>setFilter(name)}>{name}</button>)}
      </div>
      <div className="bulletin-reports" aria-live="polite">
        {shown.map((report,i)=><Report key={i} {...report}/>)}
      </div>
    </>
  }
  const ready=api&&isApiReady(api)
  return <section className="bulletin-status" role="status">
    <PlayIcon name="brush"/>
    {!ready?<><b>等待配置见闻模型</b>
      <p>在「设置 → 模块驱动」里为双周见闻选好模型，就能读到本期要闻。三个榜单现在就能看。</p>
      <button className="hub-btn" onClick={()=>{close();configure(true)}}>打开设置</button></>
    :error?<><b>本期未能成稿</b><p>{error}</p>
      <button className="hub-btn" onClick={()=>{failed('');retry(n=>n+1)}}>重新生成</button></>
    :<><TaskLink name="news"/><p>等稿时可以先看榜单。关闭见闻或换期会停止撰写。</p></>}
  </section>
}

export function Bulletin({state,close}:{state:GameState;close:()=>void}){
  const list=useMemo(()=>{
    const editions=state.story.issues??[]
    return state.story.special?[state.story.special,...editions]:editions.length?editions:[firstLook(state)]
  },[state])
  const [index,select]=useState(list.length-1)
  const [board,show]=useState<Board|'news'>('news')
  const body=useRef<HTMLDivElement>(null)
  useEffect(()=>{body.current?.scrollTo(0,0)},[board])
  const [reading,read]=useState(true)
  const turn=(n:number)=>{select(n);read(board==='news')}
  const issue=list[index]??list.at(-1)!
  const next=(Math.floor(state.world.elapsed/14)+1)*2
  const label=issue.through?'第 '+(issue.through-1)+'–'+issue.through+' 周':'入宫特刊'
  const number=(e:Issue)=>e.through?'第 '+e.through/2+' 期':'入宫特刊'
  return <section className="inline-tab-panel bulletin">
    <header className="bulletin-mast">
      <button type="button" aria-label="关闭" title="关闭" className="bulletin-close" onClick={close}>
        <svg width="28" viewBox="0 0 30 30" fill="none" stroke="currentColor" aria-hidden="true">
          <circle cx="15" cy="15" r="13"/><path d="m10 10 10 10m0-10L10 20" strokeWidth="1.6"/>
        </svg>
      </button>
      <h2>双周见闻<em aria-hidden="true">大晞</em></h2>
      <div className="bulletin-issue" aria-live="polite">
        <time>{issue.date??dateLabel(state.world)}</time>
        {issue.through>0&&<b>{number(issue)}</b>}
        <span>{label}</span>
      </div>
    </header>
    <nav className="bulletin-tabs" aria-label="见闻栏目">
      <button type="button" aria-pressed={board==='news'} onClick={()=>{read(true);show('news')}}>天下要闻</button>
      {boardKeys.map(key=><button type="button" aria-pressed={board===key} key={key} onClick={()=>show(key)}>{boards[key].name}</button>)}
    </nav>
    <div className="inline-tab-body" key={issue.through} ref={body} tabIndex={0} aria-label={label}>
      {reading&&<div hidden={board!=='news'}><News state={state} issue={issue} close={close}/></div>}
      {board!=='news'&&<Rankings state={state} issue={issue} previous={issue.through>2?list[index-1]:undefined} board={board}/>}
      <p className="bulletin-next">{next<=BAL.arcWeeks&&!state.ending?'每两周一期 · 第 '+next+' 周结束后更新':'本局见闻已完结'}</p>
    </div>
    {list.length>1&&<footer className="inline-tab-foot">
      <button type="button" data-cue="leaf" disabled={!index} onClick={()=>turn(index-1)}>上一期</button>
      <div className="bulletin-picker">
        <select value={index} aria-label="选择期数" onChange={e=>turn(Number(e.target.value))}>
          {list.map((e,i)=><option value={i} key={e.through}>{number(e)}</option>).reverse()}
        </select>
      </div>
      <button type="button" data-cue="leaf" disabled={index===list.length-1} onClick={()=>turn(index+1)}>下一期</button>
    </footer>}
  </section>
}
