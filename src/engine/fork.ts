import type { GameState } from '../types'
import {statKeys} from './progress'

// 每次试算都隔离可变字段。历次回执、信件、人物设定和已发表的见闻只追加或替换，
// 不在每个时段深拷贝整部小说。新模块的写入也须先替换被改动的那一支。
export function fork(s:GameState):GameState{
 const p=s.player,c=s.chronicle,h=s.household,g={...p.growth}
 for(const k of statKeys)g[k]={...g[k]}
 return {...s,meta:{...s.meta},world:{...s.world},flags:{...s.flags},counters:{...s.counters},
  player:{...p,stats6:{...p.stats6},attr:{...p.attr},growth:g,residence:{...p.residence},flags:{...p.flags},
    statuses:p.statuses.map(x=>({...x})),items:p.items.map(x=>({...x})),morality:{...p.morality},children:[...p.children]},
  npcs:s.npcs.map(n=>({...n,weekGains:n.weekGains&&{...n.weekGains}})),
  story:{...s.story},log:[...s.log],whispers:{...s.whispers},
  chronicle:c&&{...c,history:[...c.history],contacts:{...c.contacts},power:{...c.power},meetings:[...c.meetings]},
  household:h&&{...h,choices:[...h.choices],reports:[...h.reports]},
 }
}
