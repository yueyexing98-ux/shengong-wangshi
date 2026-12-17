import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {activeTasks,showActivity,useHealth,type Activity,type HealthKey} from '../../stores/health'
import {useGameStore} from '../../stores/game'
import {isApiReady,useSettingsStore} from '../../stores/settings'
import {words} from '../../ai/storyLength'
import PlayIcon from './PlayIcon'

function elapsed(ms:number){
  const n=Math.max(0,Math.floor(ms/1000))
  return n<60?n+' 秒':Math.floor(n/60)+' 分 '+n%60+' 秒'
}

function Timer({time}:{time:number}){
  const [now,tick]=useState(Date.now)
  useEffect(()=>{
    const timer=setInterval(()=>tick(Date.now()),1000)
    return ()=>clearInterval(timer)
  },[])
  return <time>{elapsed(now-time)}</time>
}

export function ActivityLabel({task}:{task:Activity}){
  return <button type="button" className="activity-label" onClick={()=>showActivity()} aria-haspopup="dialog">
    <span aria-live="polite">正在{task.task}</span> <Timer time={task.time}/>
  </button>
}

// 弹窗内也能查看当前工作。查看状态不会卸载行动、见闻或私聊，避免中断原请求。
export function TaskLink({name}:{name:HealthKey}){
  const task=useHealth(s=>s.runs[name])
  if(task?.status!=='运行中')return null
  return <div className="task-link"><ActivityLabel task={{key:name,...task}}/></div>
}

function Current({task}:{task:Activity}){
  const text=useGameStore(s=>task.key==='main'?s.streamText:task.key==='whisper'?s.whisperText:'')
  const count=words(text)
  return <section className="activity-now" data-module={task.key}>
    <header><PlayIcon name="brush"/><strong>正在{task.task}</strong><Timer time={task.time}/></header>
    <p>{task.detail}</p>
    {count>0&&<small>已显示 {count} 字</small>}
  </section>
}

export default function HealthPanel(){
  const ref=useRef<HTMLDialogElement>(null)
  const runs=useHealth(s=>s.runs)
  const recent=useHealth(s=>s.recent)
  const online=useSettingsStore(s=>isApiReady(s.settings))
  const tasks=activeTasks(runs)
  const close=()=>showActivity(false)
  useLayoutEffect(()=>{
    const node=ref.current!
    node.showModal()
    return ()=>node.close()
  },[])
  return <dialog className="play-panel activity-dialog" aria-label="AI 状态" ref={ref}
    onCancel={close} onClick={e=>{if(e.target===e.currentTarget)close()}}>
    <section className="inline-tab-panel health">
      <header className="inline-tab-head"><b>AI 状态</b><button className="text-btn" onClick={close}>收起</button></header>
      <div className="inline-tab-body">
        <div aria-live="polite" aria-atomic="true" className="activity-announcement">
          {tasks.map(t=>'正在'+t.task).join('、')||'AI 空闲'}
        </div>
        {tasks.map(task=><Current key={task.key} task={task}/>)}
        {!tasks.length&&<section className="activity-now idle">
          <header><PlayIcon name="brush"/><strong>AI 空闲</strong></header>
          <p>{online?'眼下没有任务。':'当前显示本地简报。可到「设置 → 模型连接」启用模型。'}</p>
        </section>}
        {recent.length>0&&<>
          <h3>最近的任务</h3>
          {recent.map((item,i)=><article key={item.key+'-'+item.time+'-'+i} data-module={item.key}>
            <header><b>{item.task}</b><span data-run={item.status}>{item.status}</span>
              <time>{(item.ms??0)<1000?'不足 1 秒':elapsed(item.ms!)}</time>
            </header>
            <p>{item.detail}</p>
          </article>)}
        </>}
      </div>
    </section>
  </dialog>
}
