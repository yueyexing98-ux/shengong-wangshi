import type { GameState } from '../types'
import {known, person, personName} from '../engine/chronicle'
import {clamp} from '../engine/data/balance'
import {Rng} from '../engine/rng'

export const boards={
  martial:{name:'武力榜',basis:'参考武艺、体魄和骑术成就'},
  beauty:{name:'美色榜',basis:'参考容貌、天赋、情商和近两周的表现'},
  arts:{name:'才艺榜',basis:'参考技艺、才情、创作成就和近两周的献艺表现'},
}
export type Board=keyof typeof boards
export const boardKeys=Object.keys(boards) as Board[]
export const BOARD_SIZE=10
type Row=[role:number,score:number]
export type Standings=Record<Board,Row[]>

// 名声来自人物经历和专长。未相遇时只有稳定别号，不能据此解锁人物或联系对方。
const entrants:Record<number,[alias:string,martial:number,beauty:number,arts:number]>={
  1:['听松',72,75,78],3:['端玉',0,76,71],4:['飞燕',0,89,88],5:['蘅芜',0,82,90],
  6:['杏雨',0,74,54],7:['青蘅',0,80,69],9:['长风',88,77,0],11:['云骢',74,0,0],
  21:['疏弦',0,0,93],24:['云笺',0,0,68],27:['山月',67,0,67],29:['朝露',0,71,74],
  32:['朔雪',93,0,0],34:['澄波',62,85,0],38:['归帆',70,0,0],46:['逐日',86,0,0],48:['春声',0,0,76],
  23:['采苓',0,65,0],31:['玉书香',0,68,74],33:['远潮',56,68,0],36:['双语燕',0,73,64],
  37:['过海',65,0,0],39:['木兰舟',52,0,75],42:['踏浪',60,0,0],47:['听雨',0,63,79],45:['留白',0,64,73],
}
export function entryName(s:GameState,r:number){
  return known(s,r)?personName(s,r):entrants[r][0]
}
export function compileStandings(s:GameState):Standings{
  const p=s.player, stats=p.stats6, at=s.world.elapsed
  const performances=s.log.filter(l=>l.day>=at-14&&l.day<at&&
    (l.label==='展示才艺'||l.label==='上巳·曲水宴')&&l.rolls?.some(d=>d.tier==='success'||d.tier==='great')).length
  const innate=p.creation?.talentId.match(/^appearance(\d+)$/)?.[1]
  const scores:Record<Board,number>={
    martial:26+stats.martial*3.4+p.attr.constitution*.11+(p.flags.work_martial?6:0),
    beauty:19+p.attr.appearance*.85+Number(innate??0)*.48+stats.empathy+Math.min(4,performances*2),
    arts:25+stats.craft*3.2+p.attr.talent*.12+Math.min(7,performances*3)+(p.flags.work_craft?5:0)
  }
  const result:Standings={martial:[],beauty:[],arts:[]}
  for(const [i,key] of boardKeys.entries()){
    const rows=result[key]
    rows.push([0,clamp(scores[key])])
    for(const id of Object.keys(entrants)){
      const role=Number(id), base=Number(entrants[role][i+1])
      const npc=person(s,role)
      if(!base||(npc&&(!npc.alive||!npc.present))||(role===3&&p.rank==='huanghou'))continue
      // 声望有局内固定差异及小幅逐期波动，使用独立种子，不改变行动掷骰。
      const seed=s.meta.seed+':board:'+key+':'+id
      const reputation=new Rng(seed).int(-3,3)+new Rng(seed+':'+Math.floor(at/14)).int(-2,2)
      const exposure=npc?.role==='consort'&&key!=='martial'?Math.min(4,Math.floor(npc.favor/18)):0
      rows.push([role,clamp(base+reputation+exposure)])
    }
    // 同分时沿用上期先后，新上榜者排在同分老成员后。首期由固定种子决定。
    const prev=s.story.issues?.at(-1)?.standings?.[key]??[]
    const order=new Rng(s.meta.seed+':tie:'+key).shuffle(rows.map(([role])=>role))
    const priority=(r:number)=>place(prev,r)||prev.length+1+order.indexOf(r)
    rows.sort((a,b)=>b[1]-a[1]||priority(a[0])-priority(b[0]))
  }
  return result
}

// 旧期同分者沿用保存顺序。显示、升降计算、模型上下文使用相同的连续名次。
export const place=(rows:Row[],role:number)=>rows.findIndex(([r])=>r===role)+1
export function validStandings(v:unknown):v is Standings{
  return !!v&&boardKeys.every((k,i)=>{
    const rows=(v as Standings)[k]
    const seen=new Set<number>()
    return Array.isArray(rows)&&rows.length<=Object.keys(entrants).length+1&&rows.every((row,j)=>{
      if(!Array.isArray(row)||row.length!==2)return false
      const [r,score]=row
      if(!Number.isInteger(r)||(r!==0&&!entrants[r]?.[i+1])||seen.has(r)||!Number.isInteger(score)||
        score<0||score>100||(j>0&&score>rows[j-1][1]))return false
      seen.add(r)
      return true
    })&&seen.has(0)
  })
}
export function boardContext(s:GameState,lists:Standings,query:string){
  const asked=boardKeys.filter(k=>query.includes(boards[k].name))
  return (asked.length?asked:boardKeys).map(k=>boards[k].name+' '+lists[k].slice(0,BOARD_SIZE).map(([role],i)=>
    (i+1)+' '+entryName(s,role)).join('，')+'。玩家第'+place(lists[k],0)+'名。').join('\n')+'\n未相遇的人使用别号。榜单属于民间评价，不改变关系和判定。'
}
